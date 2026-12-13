/**
 * Parent view: a private, read-only page for one athlete's guardian.
 * The coach's phone builds a small summary (first name only, attendance, recent results, bests)
 * and the club server keeps it behind a long random link. Revoking the link deletes it.
 */
import { attendance, memberResults, personalBests, type Member } from "./club";
import { esc } from "./publicSite";
import type { Session } from "./session";

export interface ParentSummary {
  firstName: string;
  updatedAt: number;
  sessionsThisMonth: number;
  lastAttended?: string;
  recent: { date: string; distanceKm: number; time: string; place: string }[];
  bests: { distanceKm: number; time: string; date: string }[];
}

const fmt = (ms: number) => { const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };

export function buildParentSummary(m: Member, history: Session[], today: string, now = Date.now()): ParentSummary {
  const dates = attendance(history, m.id), month = today.slice(0, 7), res = memberResults(history, m.id);
  return {
    firstName: m.name.trim().split(/\s+/)[0] || "Athlete",
    updatedAt: now,
    sessionsThisMonth: dates.filter((d) => d.startsWith(month)).length,
    lastAttended: dates[dates.length - 1],
    recent: [...res].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8).map((r) => ({ date: r.date, distanceKm: r.distanceKm, time: fmt(r.ms), place: `${r.rank} of ${r.of}` })),
    bests: personalBests(res).map((p) => ({ distanceKm: p.distanceKm, time: fmt(p.ms), date: p.date })),
  };
}

/** Accepts only the fields above, so the server never stores anything else a phone might send. */
export function sanitizeParentSummary(x: any): ParentSummary | null {
  if (!x || typeof x !== "object") return null;
  const str = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, "").slice(0, n);
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const arr = (v: unknown) => (Array.isArray(v) ? v.slice(0, 20) : []);
  return {
    firstName: str(x.firstName, 40) || "Athlete",
    updatedAt: num(x.updatedAt),
    sessionsThisMonth: num(x.sessionsThisMonth),
    lastAttended: x.lastAttended ? str(x.lastAttended, 10) : undefined,
    recent: arr(x.recent).map((r: any) => ({ date: str(r?.date, 10), distanceKm: num(r?.distanceKm), time: str(r?.time, 12), place: str(r?.place, 20) })),
    bests: arr(x.bests).map((r: any) => ({ distanceKm: num(r?.distanceKm), time: str(r?.time, 12), date: str(r?.date, 10) })),
  };
}

export function renderParentPage(p: ParentSummary): string {
  const rows = (xs: string[][]) => xs.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(p.firstName)} · Ivory Park Athletics Club</title>
<style>body{font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:16px;background:#0b1220;color:#e5e7eb}h1{font-size:1.4rem}.card{background:#111a2e;border-radius:14px;padding:14px;margin:12px 0}table{width:100%;border-collapse:collapse}td,th{padding:6px;border-bottom:1px solid #1f2a44;text-align:left}.big{font-size:2rem;font-weight:800;color:#39d353}small{color:#94a3b8}</style></head><body>
<h1>${esc(p.firstName)} at Ivory Park Athletics Club</h1>
<div class="card"><div class="big">${p.sessionsThisMonth}</div>sessions this month${p.lastAttended ? `<br><small>Last training: ${esc(p.lastAttended)}</small>` : ""}</div>
<div class="card"><h2>Personal bests</h2>${p.bests.length ? `<table><tr><th>Distance</th><th>Time</th><th>Date</th></tr>${rows(p.bests.map((b) => [`${b.distanceKm} km`, b.time, b.date]))}</table>` : "<p>No timed runs yet.</p>"}</div>
<div class="card"><h2>Recent runs</h2>${p.recent.length ? `<table><tr><th>Date</th><th>Distance</th><th>Time</th><th>Place</th></tr>${rows(p.recent.map((r) => [r.date, `${r.distanceKm} km`, r.time, r.place]))}</table>` : "<p>No timed runs yet.</p>"}</div>
<p><small>Read-only page for this athlete's parent or guardian. Updated ${esc(new Date(p.updatedAt).toISOString().slice(0, 10))}. Ask the coach to turn this link off at any time.</small></p>
</body></html>`;
}
