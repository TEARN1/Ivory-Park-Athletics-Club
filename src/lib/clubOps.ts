/**
 * Club operations kept on the coach's phone: fees, kit, volunteers, monthly challenges,
 * injury check-ins, runner of the month, season progress, data erasure and full export.
 * Pure functions so they are easy to test; the Club Tools screen stores the result with kvSet("ops").
 */
import type { ClubData, Member } from "./club";
import type { Session } from "./session";

export interface FeePayment { id: string; memberId: string; period: string; amountRand: number; paidAt: number; note?: string }
export interface KitItem { id: string; name: string; size: string; stock: number }
export interface KitLoan { id: string; itemId: string; memberId: string; at: number; returnedAt?: number }
export interface VolunteerShift { id: string; date: string; role: string; name: string }
export interface Challenge { id: string; month: string; title: string; targetKm: number }
export interface InjuryCheck { id: string; memberId: string; date: string; area: string; level: 0 | 1 | 2 | 3; note?: string }
export interface SponsorStat { sponsorName: string; month: string; pageViews: number; athletesSupported: number }

export interface ClubOps {
  feeAmountRand: number;
  fees: FeePayment[];
  kit: KitItem[];
  loans: KitLoan[];
  shifts: VolunteerShift[];
  challenges: Challenge[];
  injuries: InjuryCheck[];
  sponsorStats: SponsorStat[];
  privacyAcceptedAt?: number;
}

export const emptyOps = (): ClubOps => ({ feeAmountRand: 50, fees: [], kit: [], loans: [], shifts: [], challenges: [], injuries: [], sponsorStats: [] });

const uid = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
export const monthOf = (date: string) => date.slice(0, 7); // "2026-12-11" -> "2026-12"

/* ---------- fees ---------- */
export function recordFee(ops: ClubOps, memberId: string, period: string, amountRand = ops.feeAmountRand, now = Date.now()): ClubOps {
  if (!/^\d{4}-\d{2}$/.test(period)) throw new Error("Write the month as YYYY-MM, like 2026-12");
  if (!(amountRand > 0)) throw new Error("Amount must be more than R0");
  return { ...ops, fees: [...ops.fees.filter((f) => !(f.memberId === memberId && f.period === period)), { id: uid(), memberId, period, amountRand, paidAt: now }] };
}
/** Active members who have not paid for this month. */
export function unpaid(ops: ClubOps, members: Member[], period: string): Member[] {
  const paid = new Set(ops.fees.filter((f) => f.period === period).map((f) => f.memberId));
  return members.filter((m) => m.active && !paid.has(m.id));
}
export function feeReminderText(m: Member, period: string, amountRand: number): string {
  return `Hi ${m.name.split(/\s+/)[0]}, a friendly reminder from Ivory Park Athletics Club: the club fee of R${amountRand} for ${period} is still open. Thank you!`;
}

/* ---------- WhatsApp ---------- */
/** A wa.me link; with a phone number it opens that chat, without one the person picks the chat. */
export function whatsappLink(text: string, phone?: string): string {
  let p = (phone ?? "").replace(/[^\d+]/g, "");
  if (p.startsWith("0")) p = "27" + p.slice(1); // South African local number
  p = p.replace(/^\+/, "");
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

/* ---------- kit ---------- */
export function addKit(ops: ClubOps, name: string, size: string, stock: number): ClubOps {
  if (!name.trim()) throw new Error("Name the item");
  return { ...ops, kit: [...ops.kit, { id: uid(), name: name.trim(), size: size.trim() || "-", stock: Math.max(0, Math.round(stock)) }] };
}
export function lendKit(ops: ClubOps, itemId: string, memberId: string, now = Date.now()): ClubOps {
  const item = ops.kit.find((k) => k.id === itemId);
  if (!item) throw new Error("That item is not in the kit list");
  if (item.stock <= 0) throw new Error(`No ${item.name} (${item.size}) left`);
  return { ...ops, kit: ops.kit.map((k) => (k.id === itemId ? { ...k, stock: k.stock - 1 } : k)), loans: [...ops.loans, { id: uid(), itemId, memberId, at: now }] };
}
export function returnKit(ops: ClubOps, loanId: string, now = Date.now()): ClubOps {
  const loan = ops.loans.find((l) => l.id === loanId && !l.returnedAt);
  if (!loan) return ops;
  return { ...ops, kit: ops.kit.map((k) => (k.id === loan.itemId ? { ...k, stock: k.stock + 1 } : k)), loans: ops.loans.map((l) => (l.id === loanId ? { ...l, returnedAt: now } : l)) };
}

/* ---------- volunteers ---------- */
export const VOLUNTEER_ROLES = ["Timekeeper", "Marshal", "Water table", "First aid", "Registration"];
export function addShift(ops: ClubOps, date: string, role: string, name: string): ClubOps {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Pick a date");
  if (!name.trim()) throw new Error("Who is helping?");
  return { ...ops, shifts: [...ops.shifts, { id: uid(), date, role, name: name.trim() }] };
}
/** Roles still empty on a date. */
export function openRoles(ops: ClubOps, date: string): string[] {
  const filled = new Set(ops.shifts.filter((s) => s.date === date).map((s) => s.role));
  return VOLUNTEER_ROLES.filter((r) => !filled.has(r));
}

/* ---------- distance from history ---------- */
function runnerKm(s: Session, memberId: string): number {
  const r = s.runners.find((x) => x.memberId === memberId);
  if (!r || s.finishes[r.id] === undefined) return 0;
  if (s.mode === "laps" && s.laps) return s.laps.count * s.laps.km;
  if (s.mode === "reps" && s.reps) return s.reps.count * s.reps.km;
  return s.distanceKm;
}

/* ---------- monthly challenge ---------- */
export interface ChallengeProgress { totalKm: number; targetKm: number; percent: number; top: { memberId: string; name: string; km: number }[] }
export function challengeProgress(c: Challenge, history: Session[], members: Member[]): ChallengeProgress {
  const per = new Map<string, number>();
  for (const s of history) if (monthOf(s.date) === c.month) for (const m of members) { const km = runnerKm(s, m.id); if (km) per.set(m.id, (per.get(m.id) ?? 0) + km); }
  const totalKm = Math.round([...per.values()].reduce((a, b) => a + b, 0) * 10) / 10;
  const names = new Map(members.map((m) => [m.id, m.name]));
  const top = [...per.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([memberId, km]) => ({ memberId, name: names.get(memberId) ?? "?", km: Math.round(km * 10) / 10 }));
  return { totalKm, targetKm: c.targetKm, percent: c.targetKm > 0 ? Math.min(100, Math.round((totalKm / c.targetKm) * 100)) : 0, top };
}

/* ---------- runner of the month (attendance, not speed) ---------- */
export function runnerOfTheMonth(history: Session[], members: Member[], month: string): { member: Member; sessions: number } | null {
  let best: { member: Member; sessions: number; first: string } | null = null;
  for (const m of members.filter((x) => x.active)) {
    const dates = history.filter((s) => monthOf(s.date) === month && s.runners.some((r) => r.memberId === m.id)).map((s) => s.date).sort();
    if (!dates.length) continue;
    // Most sessions wins; a tie goes to whoever started showing up first in the month.
    if (!best || dates.length > best.sessions || (dates.length === best.sessions && dates[0] < best.first)) best = { member: m, sessions: dates.length, first: dates[0] };
  }
  return best ? { member: best.member, sessions: best.sessions } : null;
}

/* ---------- season progress ---------- */
/** Average pace (sec/km) per month across the season for one runner; shows the trend, not one race. */
export function seasonPaceByMonth(history: Session[], memberId: string): { month: string; paceSec: number; runs: number }[] {
  const by = new Map<string, { sec: number; km: number; runs: number }>();
  for (const s of history) {
    const r = s.runners.find((x) => x.memberId === memberId); const ms = r ? s.finishes[r.id] : undefined;
    if (!r || ms === undefined || !(s.distanceKm > 0) || (s.mode && s.mode !== "race")) continue;
    const k = monthOf(s.date), v = by.get(k) ?? { sec: 0, km: 0, runs: 0 };
    by.set(k, { sec: v.sec + ms / 1000, km: v.km + s.distanceKm, runs: v.runs + 1 });
  }
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, paceSec: Math.round(v.sec / v.km), runs: v.runs }));
}

/* ---------- personal bests in a session ---------- */
/** Runners in this session who beat their best earlier time at the same distance. */
export function newPersonalBests(session: Session, history: Session[]): { runnerId: string; name: string; ms: number; previousMs?: number }[] {
  if (session.mode && session.mode !== "race") return [];
  const out: { runnerId: string; name: string; ms: number; previousMs?: number }[] = [];
  for (const r of session.runners) {
    const ms = session.finishes[r.id]; if (ms === undefined || !r.memberId) continue;
    let prev: number | undefined;
    for (const h of history) {
      if (h.id === session.id || h.distanceKm !== session.distanceKm || (h.mode && h.mode !== "race") || h.date > session.date) continue;
      const hr = h.runners.find((x) => x.memberId === r.memberId); const t = hr ? h.finishes[hr.id] : undefined;
      if (t !== undefined && (prev === undefined || t < prev)) prev = t;
    }
    if (prev === undefined || ms < prev) out.push({ runnerId: r.id, name: r.name, ms, previousMs: prev });
  }
  return out;
}

/* ---------- injuries ---------- */
export const INJURY_AREAS = ["Nothing sore", "Foot / ankle", "Shin", "Knee", "Hamstring", "Calf", "Hip", "Back", "Other"];
export function addInjuryCheck(ops: ClubOps, memberId: string, date: string, area: string, level: 0 | 1 | 2 | 3, note?: string): ClubOps {
  return { ...ops, injuries: [...ops.injuries, { id: uid(), memberId, date, area, level: area === "Nothing sore" ? 0 : level, note: note?.trim() || undefined }].slice(-2000) };
}
/** Runners whose latest check-in (within 14 days) says moderate or bad pain, or sore 3 times in a row. */
export function injuryFlags(ops: ClubOps, members: Member[], today: string): { member: Member; reason: string }[] {
  const out: { member: Member; reason: string }[] = [];
  const cutoff = new Date(new Date(today).getTime() - 14 * 86_400_000).toISOString().slice(0, 10);
  for (const m of members) {
    const mine = ops.injuries.filter((i) => i.memberId === m.id && i.date >= cutoff).sort((a, b) => a.date.localeCompare(b.date));
    const last = mine[mine.length - 1];
    if (!last) continue;
    if (last.level >= 2) out.push({ member: m, reason: `${last.area}: ${last.level === 3 ? "bad pain" : "moderate pain"} on ${last.date}` });
    else if (mine.length >= 3 && mine.slice(-3).every((i) => i.level >= 1)) out.push({ member: m, reason: `Sore three check-ins in a row (${last.area})` });
  }
  return out;
}

/* ---------- POPIA: erase one person ---------- */
export function eraseMember(club: ClubData, history: Session[], ops: ClubOps, memberId: string): { club: ClubData; history: Session[]; ops: ClubOps } {
  return {
    club: { ...club, members: club.members.filter((m) => m.id !== memberId) },
    // Results stay for the club's totals but no longer point to the person.
    history: history.map((s) => ({ ...s, runners: s.runners.map((r) => (r.memberId === memberId ? { ...r, memberId: undefined, name: "Former member" } : r)) })),
    ops: {
      ...ops,
      fees: ops.fees.filter((f) => f.memberId !== memberId),
      loans: ops.loans.filter((l) => l.memberId !== memberId),
      injuries: ops.injuries.filter((i) => i.memberId !== memberId),
    },
  };
}

/* ---------- export everything ---------- */
export function exportAll(club: ClubData, history: Session[], ops: ClubOps, now = Date.now()): string {
  return JSON.stringify({ app: "ivory-park-athletics-club", kind: "full-export", exportedAt: new Date(now).toISOString(), club, history, ops }, null, 2);
}

export const PRIVACY_NOTICE = `Ivory Park Athletics Club: how we use your information (POPIA)

What we keep: name, bib, year of birth, emergency and guardian contacts, training times and attendance, and fees paid.
Why: to run safe training sessions, time races, reach your family in an emergency, and track club fees.
Where: on the coach's phone, the club server and, if the club uses it, a private club database. Never sold or shared with sponsors.
Children: athletes under 18 need a parent or guardian's consent. Shared results show first name and initial only.
Live map: your location is shown only during a live session, and never within 200 m of where you started.
AI coach: questions you type go to Google's Gemini service through the club server. It sees first names and initials, never full names.
Your rights: you can see, correct or have your information deleted at any time. Ask a coach, and it will be deleted from the coach's phone and club database.`;
