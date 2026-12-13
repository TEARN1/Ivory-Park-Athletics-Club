import { describe, expect, it } from "vitest";
import * as O from "./clubOps";
import { newMember } from "./club";
import type { Session } from "./session";

const a = newMember("Sipho Dlamini", { id: "a" }), b = newMember("Thandi Mokoena", { id: "b" }), c = newMember("Neo Maseko", { id: "c", active: false });
const members = [a, b, c];
const sess = (id: string, date: string, km: number, times: Record<string, number>): Session =>
  ({ id, date, distanceKm: km, runners: Object.keys(times).map((m) => ({ id: "r" + m, name: m, bib: m, memberId: m })), finishes: Object.fromEntries(Object.entries(times).map(([m, t]) => ["r" + m, t])) }) as Session;
const history = [sess("s1", "2026-11-02", 5, { a: 1_500_000, b: 1_400_000 }), sess("s2", "2026-12-01", 5, { a: 1_450_000 }), sess("s3", "2026-12-08", 10, { a: 3_000_000, b: 2_900_000 })];

describe("club operations", () => {
  it("tracks fees and who still owes", () => {
    let ops = O.recordFee(O.emptyOps(), "a", "2026-12");
    expect(O.unpaid(ops, members, "2026-12").map((m) => m.id)).toEqual(["b"]); // c is inactive
    ops = O.recordFee(ops, "a", "2026-12", 60); // paying twice replaces, not doubles
    expect(ops.fees.length).toBe(1);
    expect(() => O.recordFee(ops, "a", "Dec")).toThrow(/YYYY-MM/);
    expect(O.feeReminderText(b, "2026-12", 50)).toContain("Hi Thandi");
  });
  it("makes WhatsApp links with SA numbers", () => {
    expect(O.whatsappLink("Hi there", "082 123 4567")).toBe("https://wa.me/27821234567?text=Hi%20there");
    expect(O.whatsappLink("Hi")).toBe("https://wa.me/?text=Hi");
  });
  it("lends and returns kit, never below zero", () => {
    let ops = O.addKit(O.emptyOps(), "Club vest", "M", 1);
    const id = ops.kit[0].id;
    ops = O.lendKit(ops, id, "a");
    expect(ops.kit[0].stock).toBe(0);
    expect(() => O.lendKit(ops, id, "b")).toThrow(/left/);
    ops = O.returnKit(ops, ops.loans[0].id);
    expect(ops.kit[0].stock).toBe(1);
    expect(O.returnKit(ops, ops.loans[0].id).kit[0].stock).toBe(1); // returning twice does nothing
  });
  it("shows open volunteer roles", () => {
    const ops = O.addShift(O.emptyOps(), "2026-12-20", "Marshal", "Bongani");
    expect(O.openRoles(ops, "2026-12-20")).not.toContain("Marshal");
    expect(O.openRoles(ops, "2026-12-20")).toContain("Timekeeper");
  });
  it("adds up a monthly challenge", () => {
    const p = O.challengeProgress({ id: "x", month: "2026-12", title: "Run 50 km", targetKm: 50 }, history, members);
    expect(p.totalKm).toBe(25);
    expect(p.percent).toBe(50);
    expect(p.top[0]).toMatchObject({ memberId: "a", km: 15 });
  });
  it("picks runner of the month by attendance", () => {
    expect(O.runnerOfTheMonth(history, members, "2026-12")?.member.id).toBe("a");
    expect(O.runnerOfTheMonth(history, members, "2026-01")).toBeNull();
  });
  it("shows season pace by month", () => {
    const s = O.seasonPaceByMonth(history, "a");
    expect(s.map((x) => x.month)).toEqual(["2026-11", "2026-12"]);
    expect(s[0].paceSec).toBe(300);
  });
  it("finds new personal bests", () => {
    const pbs = O.newPersonalBests(history[1], history);
    expect(pbs).toEqual([{ runnerId: "ra", name: "a", ms: 1_450_000, previousMs: 1_500_000 }]);
  });
  it("flags sore runners", () => {
    let ops = O.addInjuryCheck(O.emptyOps(), "a", "2026-12-10", "Knee", 2);
    ops = O.addInjuryCheck(ops, "b", "2026-12-10", "Nothing sore", 3);
    const f = O.injuryFlags(ops, members, "2026-12-11");
    expect(f.map((x) => x.member.id)).toEqual(["a"]);
    expect(O.injuryFlags(ops, members, "2027-02-01")).toEqual([]); // old check-ins expire
  });
  it("erases a person but keeps anonymous results", () => {
    const ops = O.recordFee(O.emptyOps(), "a", "2026-12");
    const out = O.eraseMember({ members, events: [], news: [], sponsors: [] }, history, ops, "a");
    expect(out.club.members.map((m) => m.id)).toEqual(["b", "c"]);
    expect(out.ops.fees).toEqual([]);
    expect(JSON.stringify(out.history)).not.toContain('"memberId":"a"');
    expect(out.history[0].runners[0].name).toBe("Former member");
  });
  it("exports everything as one file", () => {
    const j = JSON.parse(O.exportAll({ members, events: [], news: [], sponsors: [] }, history, O.emptyOps(), 0));
    expect(j.kind).toBe("full-export");
    expect(j.history.length).toBe(3);
  });
});
