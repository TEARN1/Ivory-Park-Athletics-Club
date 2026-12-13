// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { AddressInfo } from "node:net";
import { createApp } from "./app";

let app: ReturnType<typeof createApp>, base = "", wsBase = "";
beforeAll(async () => { app = createApp({ coachToken: "secret" }); await new Promise<void>((r) => app.server.listen(0, r)); const p = (app.server.address() as AddressInfo).port; base = `http://127.0.0.1:${p}`; wsBase = `ws://127.0.0.1:${p}/live`; });
afterAll(() => app.close());
const auth = { authorization: "Bearer secret", "content-type": "application/json" };
const open = (q: string) => new Promise<{ ws: WebSocket; msgs: any[] }>((ok, bad) => { const ws = new WebSocket(`${wsBase}?${q}`), msgs: any[] = []; ws.on("message", (d) => msgs.push(JSON.parse(String(d)))); ws.on("open", () => ok({ ws, msgs })); ws.on("error", bad); });
const until = async (f: () => boolean) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 10)); expect(f()).toBe(true); };

describe("http", () => {
  it("guards coach endpoints", async () => {
    expect((await fetch(`${base}/sessions`)).status).toBe(401);
    expect((await fetch(`${base}/sessions`, { headers: { authorization: "Bearer nope" } })).status).toBe(401);
    expect((await fetch(`${base}/sessions`, { headers: auth })).status).toBe(200);
  });
  it("syncs a session and rejects junk", async () => {
    expect((await fetch(`${base}/sync`, { method: "POST", headers: auth, body: JSON.stringify({ id: "a", runners: [] }) })).status).toBe(200);
    expect((await fetch(`${base}/sync`, { method: "POST", headers: auth, body: "{}" })).status).toBe(400);
    expect(((await (await fetch(`${base}/sessions`, { headers: auth })).json()) as any[]).length).toBe(1);
  });
  it("guests need consent; notices are public to read, coach to write", async () => {
    const post = (b: unknown) => fetch(`${base}/guests`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
    expect((await post({ name: "Visitor", contact: "x" })).status).toBe(400);
    expect((await post({ name: "Visitor", contact: "x", consent: true })).status).toBe(201);
    expect((await fetch(`${base}/notices`, { method: "POST", body: JSON.stringify({ text: "Time trial Sat" }) })).status).toBe(401);
    expect((await fetch(`${base}/notices`, { method: "POST", headers: auth, body: JSON.stringify({ text: "Time trial Sat" }) })).status).toBe(201);
    expect(((await (await fetch(`${base}/notices`)).json()) as any[])[0].text).toBe("Time trial Sat");
    const guests = (await (await fetch(`${base}/guests`, { headers: auth })).json()) as any[];
    expect((await fetch(`${base}/guests/${guests[0].id}`, { method: "DELETE", headers: auth })).status).toBe(200);
  });
  it("manages club AI configuration catering for everyone", async () => {
    expect((await fetch(`${base}/club/ai-config`)).status).toBe(200);
    expect(await (await fetch(`${base}/club/ai-config`)).json()).toBe(null);

    // POST requires coach authorization
    expect((await fetch(`${base}/club/ai-config`, { method: "POST", body: JSON.stringify({ apiKey: "AIzaTest" }) })).status).toBe(401);

    const postRes = await fetch(`${base}/club/ai-config`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        apiKey: "AIzaTestClubWideKey",
        defaultDailyLimit: 25,
        updatedBy: "Coach Siyavuya Thomas",
      }),
    });
    expect(postRes.status).toBe(200);
    const body = (await postRes.json()) as any;
    expect(body.ok).toBe(true);
    expect(body.config.apiKey).toBeUndefined();
    expect(body.config.hasKey).toBe(true);
    expect(body.config.defaultDailyLimit).toBe(25);

    const getRes = await fetch(`${base}/club/ai-config`);
    expect(getRes.status).toBe(200);
    const config = (await getRes.json()) as any;
    expect(config.apiKey).toBeUndefined(); // the key never leaves the server
    expect(JSON.stringify(config)).not.toContain("AIza");
  });
});

describe("AI coach proxy", () => {
  it("answers through Gemini without exposing the key, and falls back to the next model", async () => {
    const calls: { url: string; key: string }[] = [];
    const fake = (async (url: string, init: any) => {
      calls.push({ url, key: init.headers["x-goog-api-key"] });
      if (url.includes("gone-model")) return new Response(JSON.stringify({ error: { message: "not found" } }), { status: 404 });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Easy run " }, { text: "today." }] } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const ai = createApp({ geminiApiKey: "AIzaServerOnly", geminiModels: ["gone-model", "gemini-2.5-flash"], fetchImpl: fake });
    await new Promise<void>((r) => ai.server.listen(0, r));
    const url = `http://127.0.0.1:${(ai.server.address() as AddressInfo).port}`;
    const cfg = (await (await fetch(`${url}/club/ai-config`)).json()) as any;
    expect(cfg.hasKey).toBe(true);
    const r = await fetch(`${url}/coach/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "hi" }] }] }) });
    const out = (await r.json()) as any;
    expect(r.status).toBe(200);
    expect(out.text).toBe("Easy run today.");
    expect(out.model).toBe("gemini-2.5-flash");
    expect(calls.every((c) => c.key === "AIzaServerOnly" && !c.url.includes("key="))).toBe(true);
    expect((await fetch(`${url}/coach/chat`, { method: "POST", body: "{}" })).status).toBe(400);
    await ai.close();
  });
  it("says plainly when no key is set", async () => {
    const ai = createApp({});
    await new Promise<void>((r) => ai.server.listen(0, r));
    const r = await fetch(`http://127.0.0.1:${(ai.server.address() as AddressInfo).port}/coach/chat`, { method: "POST", body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "hi" }] }] }) });
    expect(r.status).toBe(503);
    await ai.close();
  });
});
describe("live relay", () => {
  it("runners cannot open a room; Pass Over then Take moves the beacon", async () => {
    const stranger = await open("room=ABCD&runner=a"); await until(() => stranger.msgs.some((m) => m.type === "error")); stranger.ws.close();
    const coach = await open("room=ABCD&token=secret"); const a = await open("room=ABCD&runner=a"); const b = await open("room=ABCD&runner=b");
    coach.ws.send(JSON.stringify({ type: "setLead", runnerId: "a" }));
    b.ws.send(JSON.stringify({ type: "take" })); // no offer yet: ignored
    a.ws.send(JSON.stringify({ type: "pass" }));
    await until(() => b.msgs.at(-1)?.relay?.offeredBy === "a");
    b.ws.send(JSON.stringify({ type: "take" }));
    await until(() => b.msgs.at(-1)?.relay?.leadId === "b");
    a.ws.send(JSON.stringify({ type: "pos", lat: 1, lon: 1 })); // no longer lead: ignored
    b.ws.send(JSON.stringify({ type: "pos", lat: -25.99, lon: 28 })); // start point stays private
    b.ws.send(JSON.stringify({ type: "pos", lat: -26, lon: 28 }));
    await until(() => a.msgs.at(-1)?.beacon?.runnerId === "b");
    expect(a.msgs.at(-1).beacon.lat).toBe(-26);
    [coach, a, b].forEach((x) => x.ws.close());
  });
});

describe("join programs", () => {
  const J = (path: string, body?: unknown, coach = false) => fetch(`${base}${path}`, { method: body === undefined ? "GET" : "POST", headers: coach ? auth : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  it("coach opens a run; runners find it, join once per phone, get a bib from the coach", async () => {
    expect((await J("/programs", { date: "2026-11-11", distanceKm: 5 })).status).toBe(401);
    expect((await J("/programs", { date: "nope", distanceKm: 5 }, true)).status).toBe(400);
    const { code } = (await (await J("/programs", { date: "2026-11-11", distanceKm: 5 }, true)).json()) as any;
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    const today = (await (await J("/programs?date=2026-11-11")).json()) as any[]; expect(today.map((p) => p.code)).toContain(code);
    expect((await (await J("/programs?date=2026-11-12")).json()) as any[]).toEqual([]);
    expect((await J(`/programs/${code}/join`, { name: "  ", deviceId: "device-0001" })).status).toBe(400);
    const a = (await (await J(`/programs/${code}/join`, { name: "Naledi", deviceId: "device-0001" })).json()) as any;
    const again = (await (await J(`/programs/${code}/join`, { name: "Naledi M", deviceId: "device-0001" })).json()) as any;
    expect(again.joinerId).toBe(a.joinerId);
    await J(`/programs/${code}/join`, { name: "Themba", deviceId: "device-0002" });
    expect((await J(`/programs/${code}/joiners`)).status).toBe(401);
    const list = (await (await fetch(`${base}/programs/${code}/joiners`, { headers: auth })).json()) as any[];
    expect(list.map((x) => x.name)).toEqual(["Naledi M", "Themba"]); expect(list[0].bib).toBeNull();
    expect((await J(`/programs/${code}/assign`, { assignments: { [a.joinerId]: "7" } })).status).toBe(401);
    await J(`/programs/${code}/assign`, { assignments: { [a.joinerId]: "7", nobody: "9" } }, true);
    expect(((await (await J(`/programs/${code}/me?joinerId=${a.joinerId}`)).json()) as any).bib).toBe("7");
  });
  it("closing stops new joiners and removes it from today's list", async () => {
    const { code } = (await (await J("/programs", { date: "2026-11-13", distanceKm: 10 }, true)).json()) as any;
    expect((await J(`/programs/${code}/close`, {}, true)).status).toBe(200);
    expect((await J(`/programs/${code}/join`, { name: "Late", deviceId: "device-0003" })).status).toBe(403);
    expect((await (await J("/programs?date=2026-11-13")).json()) as any[]).toEqual([]);
    expect((await J("/programs/ZZZZZ")).status).toBe(404);
  });
});

describe("club page and events", () => {
  const bundle = { events: [{ id: "e1", date: "2099-01-01", time: "06:30", title: "Time trial <b>", distanceKm: 5 }], news: [], sponsors: [],
    results: [{ id: "r1", date: "2026-11-10", distanceKm: 5, rows: [{ place: "1st", name: "Thandi Mokoena", time: "25:00" }] }], at: 1 };
  it("only coaches publish; the page is public, escaped and shows initials", async () => {
    expect((await fetch(`${base}/public`, { method: "POST", body: JSON.stringify(bundle) })).status).toBe(401);
    expect((await fetch(`${base}/public`, { method: "POST", headers: auth, body: JSON.stringify(bundle) })).status).toBe(200);
    const page = await fetch(`${base}/club`); expect(page.headers.get("content-type")).toMatch(/text\/html/); expect(page.headers.get("content-security-policy")).toContain("default-src 'none'");
    const html = await page.text(); expect(html).toContain("Time trial &lt;b&gt;"); expect(html).not.toContain("Mokoena");
    expect(await (await fetch(`${base}/club/results/r1`)).text()).toContain("Thandi M."); expect((await fetch(`${base}/club/results/nope`)).status).toBe(404);
  });
  it("runners say they're coming once per phone; coaches see names", async () => {
    const rsvp = (deviceId: string, name: string, coming = true) => fetch(`${base}/events/e1/rsvp`, { method: "POST", body: JSON.stringify({ deviceId, name, coming }) });
    expect((await rsvp("device-0001", "")).status).toBe(400); expect((await fetch(`${base}/events/nope/rsvp`, { method: "POST", body: "{}" })).status).toBe(404);
    await rsvp("device-0001", "Naledi"); await rsvp("device-0001", "Naledi"); await rsvp("device-0002", "Themba"); await rsvp("device-0003", "Sipho", false);
    expect(((await (await fetch(`${base}/public.json`)).json()) as any).counts.e1).toBe(2);
    expect((await fetch(`${base}/events/e1/rsvps`)).status).toBe(401);
    expect(((await (await fetch(`${base}/events/e1/rsvps`, { headers: auth })).json()) as any[]).map((r) => r.name)).toEqual(["Naledi", "Themba", "Sipho"]);
  });
});
describe("live map and shared timing", () => {
  it("shares every runner's position, and merges two timekeepers", async () => {
    const coach = await open("room=TIME1&token=secret"), tk2 = await open("room=TIME1&token=secret"), r = await open("room=TIME1&runner=7"), viewer = await open("room=TIME1&runner=8");
    r.ws.send(JSON.stringify({ type: "pos", lat: -26.0001, lon: 28.2 })); // first fix: home, hidden
    r.ws.send(JSON.stringify({ type: "pos", lat: -26.0002, lon: 28.2 })); // 11 m away: still hidden
    r.ws.send(JSON.stringify({ type: "pos", lat: -26.01, lon: 28.2 })); // 1 km away: shown
    await until(() => coach.msgs.at(-1)?.positions?.length === 1); expect(coach.msgs.at(-1).positions[0].lat).toBe(-26.01);
    r.ws.send(JSON.stringify({ type: "pos", lat: -26, lon: 28.2 })); viewer.ws.send(JSON.stringify({ type: "pos", lat: 999, lon: 0 }));
    await until(() => coach.msgs.at(-1)?.positions?.length === 1); expect(coach.msgs.at(-1).positions[0].runnerId).toBe("7");
    r.ws.send(JSON.stringify({ type: "timing", action: { type: "start" } }));          // runners cannot drive the clock
    coach.ws.send(JSON.stringify({ type: "timing", action: { type: "start", lagMs: 0 } }));
    await until(() => tk2.msgs.at(-1)?.timing?.startedAt !== undefined);
    coach.ws.send(JSON.stringify({ type: "timing", action: { type: "finish", bib: "7", ms: 600_000 } }));
    tk2.ws.send(JSON.stringify({ type: "timing", action: { type: "finish", bib: "7", ms: 597_000 } }));
    await until(() => coach.msgs.at(-1)?.timing?.conflicts?.length === 1);
    const tm = coach.msgs.at(-1).timing; expect(tm.finishes["7"].ms).toBe(597_000); expect(typeof coach.msgs.at(-1).serverNow).toBe("number");
    [coach, tk2, r, viewer].forEach((x) => x.ws.close());
  });
});

describe("parent view links", () => {
  it("coach makes a private read-only link; it can be turned off", async () => {
    const summary = { firstName: "Lerato", updatedAt: 0, sessionsThisMonth: 3, recent: [{ date: "2026-12-01", distanceKm: 5, time: "24:10", place: "2 of 9" }], bests: [], evil: "<script>" };
    expect((await fetch(`${base}/parent-links`, { method: "POST", body: JSON.stringify({ memberId: "m1", summary }) })).status).toBe(401);
    const { token } = (await (await fetch(`${base}/parent-links`, { method: "POST", headers: auth, body: JSON.stringify({ memberId: "m1", summary }) })).json()) as any;
    expect(token.length).toBeGreaterThanOrEqual(24);
    const again = (await (await fetch(`${base}/parent-links`, { method: "POST", headers: auth, body: JSON.stringify({ memberId: "m1", summary: { ...summary, sessionsThisMonth: 4 } }) })).json()) as any;
    expect(again.token).toBe(token); // refreshing keeps the same link
    const page = await (await fetch(`${base}/parent/${token}`)).text();
    expect(page).toContain("Lerato"); expect(page).toContain("24:10"); expect(page).not.toContain("<script>");
    expect((await fetch(`${base}/parent/${"x".repeat(32)}`)).status).toBe(404);
    expect((await fetch(`${base}/parent-links/${token}`, { method: "DELETE", headers: auth })).status).toBe(200);
    expect((await fetch(`${base}/parent/${token}`)).status).toBe(404);
  });
});

describe("named coach tokens", () => {
  it("each coach has their own token, and the change log shows who did what", async () => {
    const a = createApp({ coachTokens: { Sipho: "sipho-secret-123", Short: "x" } });
    await new Promise<void>((r) => a.server.listen(0, r));
    const u = `http://127.0.0.1:${(a.server.address() as AddressInfo).port}`;
    const h = (t: string) => ({ authorization: `Bearer ${t}`, "content-type": "application/json" });
    expect((await fetch(`${u}/notices`, { method: "POST", headers: h("x"), body: JSON.stringify({ text: "hi" }) })).status).toBe(401); // too short to be safe: ignored
    expect((await fetch(`${u}/notices`, { method: "POST", headers: h("sipho-secret-123"), body: JSON.stringify({ text: "Long run Sunday" }) })).status).toBe(201);
    const log = (await (await fetch(`${u}/audit`, { headers: h("sipho-secret-123") })).json()) as any[];
    expect(log[0]).toMatchObject({ who: "Sipho", what: "POST /notices" });
    expect((await fetch(`${u}/audit`)).status).toBe(401);
    await a.close();
  });
});

describe("club backup on the server", () => {
  it("only coaches can save and fetch it, and only real backups are accepted", async () => {
    const full = { app: "ivory-park-athletics-club", kind: "full-export", club: { members: [{ id: "m" }] }, history: [], ops: {} };
    expect((await fetch(`${base}/backup`, { method: "POST", body: JSON.stringify(full) })).status).toBe(401);
    expect((await fetch(`${base}/backup`, { method: "POST", headers: auth, body: JSON.stringify({ hello: 1 }) })).status).toBe(400);
    expect((await fetch(`${base}/backup`, { method: "POST", headers: auth, body: JSON.stringify(full) })).status).toBe(200);
    const got = (await (await fetch(`${base}/backup`, { headers: auth })).json()) as any;
    expect(got.backup.club.members[0].id).toBe("m");
    expect(got.by).toBe("Head coach");
  });
});

describe("runner names in live rooms", () => {
  it("a second phone cannot take a runner name until the coach releases it", async () => {
    const coach = await open("room=CLAIM1&token=secret");
    const a = await open("room=CLAIM1&runner=Sipho&device=phoneA");
    const b = await open("room=CLAIM1&runner=Sipho&device=phoneB");
    await new Promise((r) => setTimeout(r, 100));
    expect(b.msgs.some((m) => m.type === "error" && /already in use/.test(m.error))).toBe(true);
    const again = await open("room=CLAIM1&runner=Sipho&device=phoneA"); // same phone reconnecting is fine
    await new Promise((r) => setTimeout(r, 100));
    expect(again.msgs.some((m) => m.type === "error")).toBe(false);
    coach.ws.send(JSON.stringify({ type: "release", runnerId: "Sipho" }));
    await new Promise((r) => setTimeout(r, 100));
    const c = await open("room=CLAIM1&runner=Sipho&device=phoneB");
    await new Promise((r) => setTimeout(r, 100));
    expect(c.msgs.some((m) => m.type === "error")).toBe(false);
    for (const x of [coach, a, b, again, c]) x.ws.close();
  });
});
