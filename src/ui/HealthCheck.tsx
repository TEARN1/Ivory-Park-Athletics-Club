import { useEffect, useState } from "react";
import type { ClubData } from "../lib/club";
import { localChecks, healthScore, type Check } from "../lib/clubHealth";
import { lastBackupAt } from "../lib/autoBackup";
import { loadRoutes } from "../lib/store";
import { getCoachStatus, getSupabaseClient } from "../lib/supabase";

type BatteryLike = { level: number; charging: boolean };

/** Club health check: what could go wrong, and what to do about it. Runs on this phone; checks the server if one is set. */
export default function HealthCheck({ club, serverUrl, token }: { club: ClubData; serverUrl: string; token: string }) {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    const base = serverUrl?.replace(/\/$/, "");
    let server: { configured: boolean; reachable?: boolean; tokenOk?: boolean; aiKey?: boolean } = { configured: !!(base && token) };
    if (server.configured) {
      const get = (p: string, auth = false) => fetch(base + p, { headers: auth ? { authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(20000) });
      try {
        server.reachable = (await get("/health")).ok;
        server.tokenOk = (await get("/audit", true)).ok;
        const ai = await get("/club/ai-config").then((r) => r.json()).catch(() => null);
        server.aiKey = !!ai?.hasKey;
      } catch { server = { ...server, reachable: false }; }
    }
    const sbClient = getSupabaseClient();
    const supabase = sbClient ? { configured: true, coachSignedIn: (await getCoachStatus().catch(() => ({ isCoach: false }))).isCoach } : undefined;
    let battery: BatteryLike | undefined;
    try { const b = await (navigator as unknown as { getBattery?: () => Promise<BatteryLike> }).getBattery?.(); if (b) battery = { level: b.level, charging: b.charging }; } catch { /* not supported */ }
    setChecks(localChecks({ club, routes: await loadRoutes(), year: new Date().getFullYear(), now: Date.now(), lastBackupAt: lastBackupAt(), server, supabase, battery }));
    setBusy(false);
  };
  useEffect(() => { run(); }, [club.members.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const score = checks ? healthScore(checks) : undefined;
  const label = score === "bad" ? "Needs attention" : score === "warn" ? "A few things to fix" : score === "ok" ? "All good" : "Checking…";
  const colour = score === "bad" ? "var(--color-bad, #dc2626)" : score === "warn" ? "#b45309" : "var(--color-ok, #059669)";
  return (
    <section className="ipac-card" aria-label="Club health check">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>Club health check</h2>
        <b style={{ color: colour }}>{label}</b>
      </div>
      <p className="ipac-hint">Things that could hurt the club (lost data, children's privacy, safety, a dead phone on race day), and what to do. Fix the red ones first.</p>
      {checks && (
        <ul style={{ listStyle: "none", padding: 0, margin: "8px 0", display: "grid", gap: 8 }}>
          {checks.map((c) => (
            <li key={c.id} style={{ borderLeft: `4px solid ${c.level === "bad" ? "#dc2626" : c.level === "warn" ? "#d97706" : "#059669"}`, padding: "4px 10px" }}>
              <b>{c.level === "ok" ? "OK" : c.level === "bad" ? "Fix now" : "Check"}:</b> {c.title}
              {c.fix && <div className="ipac-hint" style={{ margin: "2px 0 0" }}>{c.fix}</div>}
            </li>
          ))}
        </ul>
      )}
      <button className="ipac-btn ipac-btn-quiet" disabled={busy} onClick={run}>{busy ? "Checking…" : "Check again"}</button>
    </section>
  );
}
