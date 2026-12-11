/**
 * Automatic club backup, so losing the coach's phone does not lose the club.
 * A full export goes to the club server (coach token) and, when a coach is signed in, to the Supabase table ipac_backups.
 */
import type { ClubData } from "./club";
import type { Session } from "./session";
import { emptyOps, exportAll, type ClubOps } from "./clubOps";
import { getSupabaseClient } from "./supabase";

const LAST = "ipac-last-backup-at";
export const BACKUP_STALE_DAYS = 7;

export const lastBackupAt = (): number => { try { return Number(localStorage.getItem(LAST)) || 0; } catch { return 0; } };
export const backupIsStale = (now = Date.now()) => now - lastBackupAt() > BACKUP_STALE_DAYS * 86_400_000;

export async function backupNow(serverUrl: string, token: string, club: ClubData, history: Session[], ops: ClubOps = emptyOps()): Promise<{ ok: boolean; where: string[]; message: string }> {
  const body = exportAll(club, history, ops), where: string[] = [], errors: string[] = [];
  if (serverUrl && token) {
    try {
      const r = await fetch(serverUrl.replace(/\/$/, "") + "/backup", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body });
      if (r.ok) where.push("club server"); else errors.push(`server said ${r.status}`);
    } catch { errors.push("cannot reach the club server"); }
  }
  const sb = getSupabaseClient();
  if (sb) {
    try {
      const { data } = await sb.auth.getSession();
      if (data.session) {
        const { error } = await sb.from("ipac_backups").insert({ data: JSON.parse(body) });
        if (!error) where.push("club database"); else errors.push(error.message);
      }
    } catch { /* not signed in or table missing */ }
  }
  if (where.length) { try { localStorage.setItem(LAST, String(Date.now())); } catch { /* ignore */ } }
  return { ok: where.length > 0, where, message: where.length ? `Backed up to the ${where.join(" and ")}.` : `Backup failed: ${errors.join("; ") || "add the club server and coach token"}.` };
}

export interface RestoredBackup { club: ClubData; history: Session[]; ops: ClubOps; at: number }

export async function fetchServerBackup(serverUrl: string, token: string): Promise<RestoredBackup> {
  const r = await fetch(serverUrl.replace(/\/$/, "") + "/backup", { headers: { authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Server said ${r.status}`);
  const b = j.backup;
  if (!b?.club || !Array.isArray(b.history)) throw new Error("The backup on the server is not complete");
  return { club: b.club, history: b.history, ops: { ...emptyOps(), ...(b.ops ?? {}) }, at: j.at };
}
