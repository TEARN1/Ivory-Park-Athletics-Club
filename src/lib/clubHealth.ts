/**
 * Club health check: turns the app's weaknesses and threats into a list a coach can act on.
 * Each check says what is wrong and what to do, in plain words. Pure functions, so they are tested.
 */
import { isMinor, needsConsent, type ClubData } from "./club";
import type { Route } from "./routes";

export type Level = "ok" | "warn" | "bad";
export interface Check { id: string; level: Level; title: string; fix?: string }

export interface HealthInput {
  club: ClubData;
  routes: Route[];
  year: number;
  now: number;
  lastBackupAt: number;
  server?: { configured: boolean; reachable?: boolean; tokenOk?: boolean; aiKey?: boolean };
  supabase?: { configured: boolean; coachSignedIn?: boolean };
  battery?: { level: number; charging: boolean };
}

const days = (ms: number) => Math.floor(ms / 86_400_000);

export function localChecks(x: HealthInput): Check[] {
  const out: Check[] = [];
  const members = x.club.members.filter((m) => m.active !== false);

  // Children's privacy (POPIA)
  const noConsent = members.filter((m) => needsConsent(m, x.year));
  out.push(noConsent.length
    ? { id: "consent", level: "bad", title: `${noConsent.length} under-18 runner${noConsent.length > 1 ? "s" : ""} without parent consent: ${noConsent.slice(0, 5).map((m) => m.name).join(", ")}${noConsent.length > 5 ? "…" : ""}`, fix: "Runners tab → open the runner → add the parent and tick consent. They cannot be checked in until then." }
    : { id: "consent", level: "ok", title: "Every under-18 runner has parent consent" });
  const minorsNoGuardianPhone = members.filter((m) => isMinor(m, x.year) && !m.guardian?.phone);
  if (minorsNoGuardianPhone.length) out.push({ id: "guardian", level: "warn", title: `${minorsNoGuardianPhone.length} under-18 runner${minorsNoGuardianPhone.length > 1 ? "s have" : " has"} no parent phone number`, fix: "Add a parent phone so you can call them in an emergency." });
  const noBirth = members.filter((m) => !m.birthYear);
  if (noBirth.length) out.push({ id: "age", level: "warn", title: `${noBirth.length} runner${noBirth.length > 1 ? "s have" : " has"} no birth year, so the app cannot tell if they are under 18`, fix: "Add the birth year in the Runners tab." });

  // Safety
  const noEmergency = members.filter((m) => !m.emergency?.phone && !m.guardian?.phone);
  out.push(noEmergency.length
    ? { id: "emergency", level: "warn", title: `${noEmergency.length} runner${noEmergency.length > 1 ? "s have" : " has"} no emergency contact`, fix: "Add one in the Runners tab. It shows on the timer screen if a runner is late." }
    : { id: "emergency", level: "ok", title: "Every runner has an emergency contact" });
  const unchecked = x.routes.filter((r) => !r.checkedAt);
  if (x.routes.length) out.push(unchecked.length
    ? { id: "routes", level: "warn", title: `${unchecked.length} route${unchecked.length > 1 ? "s are" : " is"} not walked and checked yet`, fix: "Walk each route first, then press Checked in Map → Routes. Do not share unchecked routes." }
    : { id: "routes", level: "ok", title: "All saved routes are walked and checked" });

  // Data loss
  if (!x.lastBackupAt) out.push({ id: "backup", level: "bad", title: "This club has never been backed up", fix: "Club tools → Back up now. If this phone is lost, everything goes with it." });
  else if (x.now - x.lastBackupAt > 7 * 86_400_000) out.push({ id: "backup", level: "bad", title: `Last backup was ${days(x.now - x.lastBackupAt)} days ago`, fix: "Club tools → Back up now." });
  else out.push({ id: "backup", level: "ok", title: "Backed up in the last week" });

  // Setup
  const s = x.server;
  if (!s?.configured) out.push({ id: "server", level: "warn", title: "No club server set up: no backups, parent links or live map", fix: "Club tab → add the server address and your coach token." });
  else if (s.reachable === false) out.push({ id: "server", level: "bad", title: "Cannot reach the club server", fix: "Check mobile data. A free server can take up to a minute to wake up; try again." });
  else if (s.tokenOk === false) out.push({ id: "server", level: "bad", title: "The server refused your coach token", fix: "Check the token in the Club tab matches COACH_TOKEN(S) on Render." });
  else if (s.reachable) out.push({ id: "server", level: "ok", title: "Club server working and your coach token is accepted" });
  if (s?.reachable && s.aiKey === false) out.push({ id: "ai", level: "warn", title: "AI coach is offline-only (no Gemini key on the server)", fix: "Set GEMINI_API_KEY on Render. The offline coach still works." });
  if (x.supabase?.configured && !x.supabase.coachSignedIn) out.push({ id: "supabase", level: "warn", title: "Club database set up, but no coach is signed in on this phone", fix: "Club tab → Coach sign-in. Make sure supabase/ipac_security.sql has been run." });

  // Race day phone
  if (x.battery && !x.battery.charging && x.battery.level < 0.5) out.push({ id: "battery", level: x.battery.level < 0.25 ? "bad" : "warn", title: `Phone battery at ${Math.round(x.battery.level * 100)}%`, fix: "Charge before timing, or bring a power bank and a second timing phone." });

  const order: Record<Level, number> = { bad: 0, warn: 1, ok: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

export const healthScore = (checks: Check[]) => (checks.some((c) => c.level === "bad") ? "bad" : checks.some((c) => c.level === "warn") ? "warn" : "ok") as Level;
