/**
 * Handicap (staggered) starts: slower runners set off first so everyone should finish close together.
 * Predicted time comes from the runner's target pace, else their pace group, else a default pace.
 */
import type { Member } from "./club";
import type { Runner, Session } from "./session";

export const DEFAULT_PACE_SEC = 390; // 6:30 per km

export function predictedSec(s: Session, r: Runner, members: Member[], fallbackPaceSec = DEFAULT_PACE_SEC): number {
  const pace = members.find((m) => m.id === r.memberId)?.targetPaceSec ?? s.groups?.find((g) => g.id === r.groupId)?.paceSec ?? fallbackPaceSec;
  return pace * s.distanceKm;
}

/** Give every runner a start offset; the slowest starts at 0. Offsets are rounded to 5 s so they are easy to call out. */
export function planHandicap(s: Session, members: Member[], fallbackPaceSec = DEFAULT_PACE_SEC): Session {
  if (s.startedAt !== undefined) throw new Error("Set handicaps before the start");
  if (!s.runners.length) throw new Error("Add runners first");
  const pred = s.runners.map((r) => predictedSec(s, r, members, fallbackPaceSec));
  const slowest = Math.max(...pred);
  return { ...s, runners: s.runners.map((r, i) => ({ ...r, startOffsetSec: Math.round((slowest - pred[i]) / 5) * 5 })) };
}

export const clearHandicap = (s: Session): Session => ({ ...s, runners: s.runners.map(({ startOffsetSec: _drop, ...r }) => r) });
export const isHandicap = (s: Session) => s.runners.some((r) => (r.startOffsetSec ?? 0) > 0);

export function setOffset(s: Session, runnerId: string, sec: number): Session {
  if (!(sec >= 0 && sec <= 3600)) throw new Error("Start offset must be between 0 and 60 minutes");
  return { ...s, runners: s.runners.map((r) => (r.id === runnerId ? { ...r, startOffsetSec: Math.round(sec) } : r)) };
}

/** Start waves in order: runners who go at the same second are one wave. */
export function startWaves(s: Session): { offsetSec: number; runners: Runner[] }[] {
  const by = new Map<number, Runner[]>();
  for (const r of s.runners) { const o = r.startOffsetSec ?? 0; by.set(o, [...(by.get(o) ?? []), r]); }
  return [...by.entries()].sort(([a], [b]) => a - b).map(([offsetSec, runners]) => ({ offsetSec, runners }));
}

/** The next wave still to go, and seconds until it goes. */
export function nextWave(s: Session, now: number): { offsetSec: number; runners: Runner[]; inSec: number } | null {
  if (s.startedAt === undefined) return null;
  const el = (now - s.startedAt) / 1000;
  const w = startWaves(s).find((x) => x.offsetSec > el - 0.5);
  return w ? { ...w, inSec: Math.max(0, Math.ceil(w.offsetSec - el)) } : null;
}
