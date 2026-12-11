import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { timingSafeEqual, randomUUID, randomInt, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { initialRelay, relayReduce, type RelayState } from "../src/lib/relay";
import { emptyTiming, timingReduce, type SharedTiming } from "../src/lib/timing";
import { renderClubPage, renderResultsPage, sanitizeBundle, type PublicBundle } from "../src/lib/publicSite";
import { renderParentPage, sanitizeParentSummary, type ParentSummary } from "../src/lib/parentView";

/** coachTokens: one token per coach, as { name: token }, so one coach's access can be removed without changing everyone's. */
export interface Options { coachToken?: string; coachTokens?: Record<string, string>; dataFile?: string; allowedOrigin?: string; geminiApiKey?: string; geminiModels?: string[]; fetchImpl?: typeof fetch }

/** Current Gemini models, newest alias first. The old 1.5 / 2.0 names are retired by Google, so they are not tried. */
export const DEFAULT_GEMINI_MODELS = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-2.5-flash-lite"];
interface Joiner { id: string; deviceId: string; name: string; bib: string | null; at: number }
interface Program { code: string; date: string; distanceKm: number; open: boolean; createdAt: number; joiners: Joiner[] }
interface Db {
  public?: PublicBundle;
  rsvps: Record<string, Rsvp[]>;
  programs: Program[];
  sessions: any[];
  guests: { id: string; name: string; contact: string; consentAt: number }[];
  notices: { id: string; text: string; at: number }[];
  audit?: { at: number; who: string; what: string }[];
  backup?: { at: number; by: string; data: string };
  parentLinks?: Record<string, { memberId: string; summary: ParentSummary; createdAt: number }>;
  aiConfig?: { apiKey?: string; apiUrl?: string; defaultDailyLimit?: number; updatedAt: number; updatedBy?: string };
}
interface Client { ws: WebSocket; room: string; runnerId?: string; coach: boolean; deviceTag: string }
interface Pos { runnerId: string; lat: number; lon: number; at: number }
interface Room { relay: RelayState; startedAt?: number; clients: Set<Client>; beacon?: Pos; positions: Map<string, Pos>; timing: SharedTiming; origins?: Map<string, Pos>; claims: Map<string, string> }

/** Runners stay hidden on the live map until they are this far from where they first shared GPS (often home). */
export const PRIVACY_RADIUS_M = 200;
const metres = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const R = 6_371_000, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
interface Rsvp { deviceId: string; name: string; coming: boolean; at: number }

const MAX_BODY = 1_000_000;
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export function createApp(opts: Options): { server: Server; close: () => Promise<void> } {
  const origin = opts.allowedOrigin ?? "*";
  let db: Db = { rsvps: {}, programs: [], sessions: [], guests: [], notices: [] };
  if (opts.dataFile && existsSync(opts.dataFile)) { try { db = { ...db, ...JSON.parse(readFileSync(opts.dataFile, "utf8")) }; } catch { /* start empty */ } }
  const persist = () => {
    if (!opts.dataFile) return;
    mkdirSync(dirname(opts.dataFile), { recursive: true });
    writeFileSync(opts.dataFile + ".tmp", JSON.stringify(db)); renameSync(opts.dataFile + ".tmp", opts.dataFile);
  };
  const tokens: [string, string][] = [
    ...(opts.coachToken ? [["Head coach", opts.coachToken] as [string, string]] : []),
    ...Object.entries(opts.coachTokens ?? {}).filter(([, t]) => t && t.length >= 8),
  ];
  /** The coach's name for a token, or null. */
  const coachName = (tok?: string | null): string | null => (tok ? tokens.find(([, t]) => same(tok, t))?.[0] ?? null : null);
  const isCoach = (tok?: string | null) => coachName(tok) !== null;
  const rooms = new Map<string, Room>();
  const doFetch = opts.fetchImpl ?? fetch;
  const geminiKey = () => (opts.geminiApiKey || db.aiConfig?.apiKey || "").trim();
  const models = opts.geminiModels?.length ? opts.geminiModels : DEFAULT_GEMINI_MODELS;
  // A small per-address limit so one phone cannot use up the club's free Gemini quota.
  const aiHits = new Map<string, number[]>();
  const aiAllowed = (ip: string) => {
    const now = Date.now(), recent = (aiHits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
    if (recent.length >= 30) { aiHits.set(ip, recent); return false; }
    recent.push(now); aiHits.set(ip, recent); return true;
  };
  // Never send the key itself to phones: they only learn that the club coach is ready.
  const publicAiConfig = () => ({
    hasKey: !!geminiKey(),
    defaultDailyLimit: db.aiConfig?.defaultDailyLimit ?? 20,
    updatedAt: db.aiConfig?.updatedAt ?? 0,
    updatedBy: db.aiConfig?.updatedBy ?? "Club Admin",
  });
  async function coachChat(req: IncomingMessage, res: ServerResponse) {
    const key = geminiKey();
    if (!key) return reply(res, 503, { error: "The club AI coach is not set up yet. Ask a coach to add the Gemini key on the server." });
    const ip = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() || req.socket.remoteAddress || "?";
    if (!aiAllowed(ip)) return reply(res, 429, { error: "Too many questions in a short time. Wait a few minutes and try again." });
    const b = await readJson(req, 6_000_000);
    if (!Array.isArray(b.contents) || !b.contents.length) return reply(res, 400, { error: "No question was sent" });
    const body = JSON.stringify({
      ...(b.systemInstruction ? { systemInstruction: b.systemInstruction } : {}),
      contents: b.contents.slice(-30),
      generationConfig: { temperature: 0.7, maxOutputTokens: 1024 },
    });
    let lastErr = "The AI service did not answer";
    for (const model of models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 45_000);
        try {
          const r = await doFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body, signal: ctrl.signal,
          });
          const data: any = await r.json().catch(() => null);
          if (r.ok) {
            const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p?.text ?? "").join("").trim();
            if (text) return reply(res, 200, { text, model, candidates: [{ content: { role: "model", parts: [{ text }] } }] });
            const why = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason;
            lastErr = why ? `The AI would not answer that (${why}). Try asking another way.` : "The AI sent an empty answer";
            break;
          }
          lastErr = data?.error?.message || `HTTP ${r.status}`;
          if (r.status === 400 && /api key/i.test(lastErr)) return reply(res, 502, { error: "The club's Gemini key is not valid. A coach needs to replace it." });
          if (r.status === 429 || r.status >= 500) { await new Promise((ok) => setTimeout(ok, 800 * (attempt + 1))); continue; }
          break; // 404 (model not available) or other: try the next model
        } catch (e) {
          lastErr = (e as Error).name === "AbortError" ? "The AI took too long to answer" : (e as Error).message;
        } finally { clearTimeout(timer); }
      }
    }
    return reply(res, 502, { error: lastErr });
  }
  const send = (ws: WebSocket, m: unknown) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  const roomState = (r: Room) => ({ type: "state", serverNow: Date.now(), relay: r.relay, startedAt: r.startedAt, beacon: r.beacon, positions: [...r.positions.values()].slice(-200), timing: r.timing, runners: [...r.clients].map((c) => c.runnerId).filter(Boolean) });
  const broadcast = (r: Room, m: unknown) => r.clients.forEach((c) => send(c.ws, m));

  const reply = (res: ServerResponse, code: number, body: unknown) => {
    res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": origin, "access-control-allow-headers": "content-type,authorization", "access-control-allow-methods": "GET,POST,DELETE,OPTIONS" });
    res.end(JSON.stringify(body));
  };
  const readJson = (req: IncomingMessage, limit = MAX_BODY) => new Promise<any>((ok, bad) => {
    let n = 0; const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => { n += c.length; if (n > limit) { bad(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { ok(JSON.parse(Buffer.concat(chunks).toString() || "{}")); } catch { bad(new Error("bad json")); } });
  });

  const rsvpCounts = () => Object.fromEntries(Object.entries(db.rsvps).map(([k, v]) => [k, v.filter((r) => r.coming).length]));
  const html = (res: ServerResponse, code: number, body: string) => {
    res.writeHead(code, { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'", "x-content-type-options": "nosniff" });
    res.end(body);
  };
  const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L: easy to read out loud
  const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, n);
  async function programs(req: IncomingMessage, res: ServerResponse, pm: RegExpMatchArray, url: URL) {
    const [, code, sub] = pm; const get = req.method === "GET", post = req.method === "POST";
    if (!code) {
      if (get) {
        const day = url.searchParams.get("date") ?? "";
        return reply(res, 200, db.programs.filter((p) => p.open && p.date === day).map(({ code, date, distanceKm }) => ({ code, date, distanceKm })));
      }
      if (post) {
        const b = await readJson(req), date = String(b.date ?? ""), km = Number(b.distanceKm);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(km >= 0.1 && km <= 200)) return reply(res, 400, { error: "Need a date and a distance" });
        let c = ""; do { c = Array.from({ length: 5 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join(""); } while (db.programs.some((p) => p.code === c));
        db.programs = [...db.programs, { code: c, date, distanceKm: km, open: true, createdAt: Date.now(), joiners: [] }].slice(-200); persist();
        return reply(res, 201, { code: c });
      }
      return reply(res, 405, { error: "Method not allowed" });
    }
    const prog = db.programs.find((p) => p.code === code);
    if (!prog) return reply(res, 404, { error: "Program not found" });
    if (!sub && get) return reply(res, 200, { code, date: prog.date, distanceKm: prog.distanceKm, open: prog.open });
    if (sub === "close" && post) { prog.open = false; persist(); return reply(res, 200, { ok: true }); }
    if (sub === "joiners" && get) return reply(res, 200, prog.joiners);
    if (sub === "assign" && post) {
      const a = (await readJson(req)).assignments ?? {};
      for (const [id, bib] of Object.entries(a)) { const j = prog.joiners.find((x) => x.id === id); if (j && /^[0-9A-Za-z]{1,6}$/.test(String(bib))) j.bib = String(bib); }
      persist(); return reply(res, 200, { ok: true });
    }
    if (sub === "join" && post) {
      if (!prog.open) return reply(res, 403, { error: "Joining is closed for this run" });
      const b = await readJson(req), name = clean(b.name, 60), deviceId = clean(b.deviceId, 64);
      if (!name) return reply(res, 400, { error: "Please enter your name" });
      if (deviceId.length < 8) return reply(res, 400, { error: "Missing device id" });
      let j = prog.joiners.find((x) => x.deviceId === deviceId);
      if (j) j.name = name; // joining twice from one phone updates the same entry
      else {
        if (prog.joiners.length >= 300) return reply(res, 409, { error: "This run is full" });
        j = { id: randomUUID(), deviceId, name, bib: null, at: Date.now() }; prog.joiners.push(j);
      }
      persist(); return reply(res, 200, { joinerId: j.id, bib: j.bib });
    }
    if (sub === "me" && get) {
      const j = prog.joiners.find((x) => x.id === url.searchParams.get("joinerId"));
      return j ? reply(res, 200, { name: j.name, bib: j.bib, open: prog.open }) : reply(res, 404, { error: "Not joined" });
    }
    return reply(res, 404, { error: "Not found" });
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://x"); const path = url.pathname;
    const who = coachName((req.headers.authorization ?? "").replace(/^Bearer /, "")), coach = who !== null;
    // Change log: which coach changed what (kept to the last 500 entries).
    if (coach && req.method !== "GET" && req.method !== "OPTIONS") { db.audit = [...(db.audit ?? []), { at: Date.now(), who: who!, what: `${req.method} ${path}` }].slice(-500); }
    if (req.method === "OPTIONS") return reply(res, 204, {});
    try {
      if (path === "/health") return reply(res, 200, { ok: true });
      if (req.method === "GET" && (path === "/club" || path === "/club/")) return html(res, 200, renderClubPage(db.public, rsvpCounts()));
      const rm = path.match(/^\/club\/results\/([\w-]{1,60})$/);
      if (req.method === "GET" && rm) { const h = renderResultsPage(db.public, rm[1]); return h ? html(res, 200, h) : html(res, 404, renderClubPage(db.public, rsvpCounts())); }
      const pv = path.match(/^\/parent\/([A-Za-z0-9_-]{24,64})$/);
      if (req.method === "GET" && pv) { const l = db.parentLinks?.[pv[1]]; return l ? html(res, 200, renderParentPage(l.summary)) : html(res, 404, "<!doctype html><p>This link has been turned off. Ask the coach for a new one.</p>"); }
      if (req.method === "GET" && path === "/public.json") return reply(res, 200, { bundle: db.public ?? null, counts: rsvpCounts() });
      const em = path.match(/^\/events\/([\w-]{1,60})\/(rsvp|rsvps)$/);
      if (em && em[2] === "rsvp" && req.method === "POST") {
        const ev = db.public?.events.find((e) => e.id === em[1]); if (!ev) return reply(res, 404, { error: "That event is not on the club calendar" });
        const b = await readJson(req), name = clean(b.name, 60), deviceId = clean(b.deviceId, 64);
        if (!name || deviceId.length < 8) return reply(res, 400, { error: "Please enter your name" });
        const list = (db.rsvps[ev.id] ?? []).filter((r) => r.deviceId !== deviceId);
        if (list.length >= 500) return reply(res, 409, { error: "This event is full" });
        db.rsvps[ev.id] = [...list, { deviceId, name, coming: b.coming !== false, at: Date.now() }]; persist();
        return reply(res, 200, { ok: true, coming: rsvpCounts()[ev.id] ?? 0 });
      }
      if (path === "/notices" && req.method === "GET") return reply(res, 200, db.notices.slice(-20));
      const pm = path.match(/^\/programs(?:\/([A-Z0-9]{4,8}))?(?:\/([a-z]+))?$/);
      const programCoach = !!pm && ((req.method === "POST" && (!pm[1] || pm[2] === "close" || pm[2] === "assign")) || pm[2] === "joiners");
      const needCoach = programCoach || (path === "/public" && req.method === "POST") || (path === "/club/ai-config" && req.method === "POST") || (!!em && em[2] === "rsvps") || ["/sync", "/sessions"].includes(path) || (path === "/notices" && req.method === "POST") || path.startsWith("/parent-links") || path === "/backup" || (path === "/guests" && req.method === "GET") || path.startsWith("/guests/");
      if (path === "/audit" && req.method === "GET") { if (!coach) return reply(res, 401, { error: "Coach token required" }); return reply(res, 200, (db.audit ?? []).slice(-100).reverse()); }
      if (needCoach && !tokens.length) return reply(res, 503, { error: "Coach token not configured on the server" });
      if (needCoach && !coach) return reply(res, 401, { error: "Coach token required" });

      if (pm) return await programs(req, res, pm, url);
      if (path === "/public" && req.method === "POST") { db.public = sanitizeBundle(await readJson(req, 4_000_000)); persist(); return reply(res, 200, { ok: true }); }
      if (em && em[2] === "rsvps" && req.method === "GET") return reply(res, 200, (db.rsvps[em[1]] ?? []).map(({ name, coming, at }) => ({ name, coming, at })));
      if (path === "/sync" && req.method === "POST") {
        const s = await readJson(req);
        if (typeof s.id !== "string" || !Array.isArray(s.runners)) return reply(res, 400, { error: "Not a session" });
        db.sessions = [...db.sessions.filter((x) => x.id !== s.id), s].slice(-500); persist(); return reply(res, 200, { ok: true });
      }
      if (path === "/sessions" && req.method === "GET") return reply(res, 200, db.sessions);
      if (path === "/guests" && req.method === "POST") {
        const g = await readJson(req);
        if (g.consent !== true) return reply(res, 400, { error: "Guest must agree to be contacted" });
        const name = String(g.name ?? "").trim().slice(0, 80), contact = String(g.contact ?? "").trim().slice(0, 120);
        if (!name) return reply(res, 400, { error: "Name required" });
        db.guests.push({ id: randomUUID(), name, contact, consentAt: Date.now() }); persist(); return reply(res, 201, { ok: true });
      }
      if (path === "/guests" && req.method === "GET") return reply(res, 200, db.guests);
      if (path.startsWith("/guests/") && req.method === "DELETE") { db.guests = db.guests.filter((g) => g.id !== path.slice(8)); persist(); return reply(res, 200, { ok: true }); }
      if (path === "/notices" && req.method === "POST") {
        const text = String((await readJson(req)).text ?? "").trim().slice(0, 280);
        if (!text) return reply(res, 400, { error: "Notice text required" });
        const n = { id: randomUUID(), text, at: Date.now() }; db.notices.push(n); db.notices = db.notices.slice(-100); persist();
        rooms.forEach((r) => broadcast(r, { type: "notice", notice: n })); wss.clients.forEach((c) => send(c, { type: "notice", notice: n }));
        return reply(res, 201, n);
      }
      if (path === "/backup" && req.method === "POST") {
        const b = await readJson(req, 8_000_000);
        if (b?.app !== "ivory-park-athletics-club" || b?.kind !== "full-export" || !b.club) return reply(res, 400, { error: "Not a club backup" });
        db.backup = { at: Date.now(), by: who!, data: JSON.stringify(b) }; persist();
        return reply(res, 200, { ok: true, at: db.backup.at });
      }
      if (path === "/backup" && req.method === "GET") return db.backup ? reply(res, 200, { at: db.backup.at, by: db.backup.by, backup: JSON.parse(db.backup.data) }) : reply(res, 404, { error: "No backup on the server yet" });
      if (path === "/parent-links" && req.method === "POST") {
        const b = await readJson(req), memberId = clean(b.memberId, 80), summary = sanitizeParentSummary(b.summary);
        if (!memberId || !summary) return reply(res, 400, { error: "Pick an athlete" });
        db.parentLinks ??= {};
        // One link per athlete: refreshing keeps the same link, so parents do not need a new one.
        let token = Object.entries(db.parentLinks).find(([, v]) => v.memberId === memberId)?.[0];
        // After a server restart the coach's phone sends the old link back, so parents' links keep working.
        const want = typeof b.token === "string" && /^[A-Za-z0-9_-]{24,64}$/.test(b.token) ? b.token : undefined;
        if (!token && want && !db.parentLinks[want]) token = want;
        if (!token) token = randomBytes(24).toString("base64url");
        db.parentLinks[token] = { memberId, summary, createdAt: db.parentLinks[token]?.createdAt ?? Date.now() };
        persist(); return reply(res, 200, { token });
      }
      if (path === "/parent-links" && req.method === "GET") return reply(res, 200, Object.entries(db.parentLinks ?? {}).map(([token, v]) => ({ token, memberId: v.memberId, createdAt: v.createdAt })));
      const pl = path.match(/^\/parent-links\/([A-Za-z0-9_-]{24,64})$/);
      if (pl && req.method === "DELETE") { if (db.parentLinks) delete db.parentLinks[pl[1]]; persist(); return reply(res, 200, { ok: true }); }
      if (path === "/club/ai-config" && req.method === "GET") return reply(res, 200, db.aiConfig || opts.geminiApiKey ? publicAiConfig() : null);
      if (path === "/coach/chat" && req.method === "POST") return await coachChat(req, res);
      if (path === "/club/ai-config" && req.method === "POST") {
        const b = await readJson(req);
        db.aiConfig = {
          apiKey: clean(b.apiKey, 200),
          apiUrl: clean(b.apiUrl, 300),
          defaultDailyLimit: Number(b.defaultDailyLimit) || 20,
          updatedAt: Date.now(),
          updatedBy: clean(b.updatedBy, 100) || "Club Admin",
        };
        persist();
        return reply(res, 200, { ok: true, config: publicAiConfig() });
      }
      reply(res, 404, { error: "Not found" });
    } catch (e) { reply(res, 400, { error: (e as Error).message }); }
  });

  const wss = new WebSocketServer({ server, path: "/live", maxPayload: 16_000 });
  wss.on("connection", (ws, req) => {
    const url = new URL(req.url ?? "", "http://x"); const code = (url.searchParams.get("room") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    if (!code) { ws.close(1008, "room required"); return; }
    const c: Client = { ws, room: code, coach: isCoach(url.searchParams.get("token")), runnerId: url.searchParams.get("runner") || undefined, deviceTag: randomUUID() };
    if (!rooms.has(code)) { if (!c.coach) { send(ws, { type: "error", error: "Room not open. Ask your coach to start it." }); ws.close(1008); return; } rooms.set(code, { relay: initialRelay(), clients: new Set(), positions: new Map(), timing: emptyTiming(), claims: new Map() }); }
    const room = rooms.get(code)!;
    // A runner name belongs to the first phone that used it in this room, so nobody can pretend to be another runner.
    if (c.runnerId && !c.coach) {
      const dev = (url.searchParams.get("device") ?? "").slice(0, 64), owner = room.claims.get(c.runnerId);
      if (owner && owner !== dev) { send(ws, { type: "error", error: `${c.runnerId} is already in use on another phone. Ask your coach to release it.` }); ws.close(1008); return; }
      if (dev) room.claims.set(c.runnerId, dev);
    }
    room.clients.add(c); send(ws, roomState(room)); broadcast(room, roomState(room));
    let windowStart = Date.now(), inWindow = 0;
    ws.on("message", (raw) => {
      // At most 20 messages a second from one phone; a phone that floods the room is disconnected.
      if (Date.now() - windowStart > 1000) { windowStart = Date.now(); inWindow = 0; }
      if (++inWindow > 20) { ws.close(1008, "too many messages"); return; }
      let m: any; try { m = JSON.parse(String(raw)); } catch { return; }
      const now = Date.now();
      if (m.type === "release" && c.coach && typeof m.runnerId === "string") { room.claims.delete(m.runnerId); return; }
      if (m.type === "start" && c.coach) room.startedAt ??= now;
      else if (m.type === "setLead" && c.coach && typeof m.runnerId === "string") room.relay = relayReduce(room.relay, { type: "setLead", runnerId: m.runnerId, at: now });
      else if (m.type === "pass" && c.runnerId) room.relay = relayReduce(room.relay, { type: "pass", runnerId: c.runnerId });
      else if (m.type === "take" && c.runnerId) room.relay = relayReduce(room.relay, { type: "take", runnerId: c.runnerId, at: now });
      else if (m.type === "pos" && c.runnerId && Number.isFinite(m.lat) && Number.isFinite(m.lon) && Math.abs(m.lat) <= 90 && Math.abs(m.lon) <= 180) {
        const p = { runnerId: c.runnerId, lat: m.lat, lon: m.lon, at: now };
        room.origins ??= new Map();
        const home = room.origins.get(c.runnerId);
        if (!home) { room.origins.set(c.runnerId, p); return; }
        if (!room.positions.has(c.runnerId) && metres(home, p) < PRIVACY_RADIUS_M) return; // still near the start: keep private
        room.positions.set(c.runnerId, p); if (room.relay.leadId === c.runnerId) room.beacon = p;
      }
      else if (m.type === "timing" && c.coach && m.action && typeof m.action === "object") {
        const a = m.action; // the server stamps who and when; phones send times relative to the shared start
        if (a.type === "start") room.timing = timingReduce(room.timing, { type: "start", at: now - Math.max(0, Math.min(10_000, Number(a.lagMs) || 0)) });
        else if (a.type === "finish") room.timing = timingReduce(room.timing, { type: "finish", bib: String(a.bib ?? ""), ms: Number(a.ms), by: c.deviceTag, at: now });
        else if (a.type === "undo") room.timing = timingReduce(room.timing, { type: "undo", bib: String(a.bib ?? "") });
        else if (a.type === "reset") room.timing = timingReduce(room.timing, { type: "reset" });
        else return;
      }
      else return;
      broadcast(room, roomState(room));
    });
    ws.on("close", () => { room.clients.delete(c); if (!room.clients.size) rooms.delete(code); else broadcast(room, roomState(room)); });
  });
  return { server, close: () => new Promise((ok) => { wss.clients.forEach((c) => c.terminate()); wss.close(); server.close(() => ok()); }) };
}
