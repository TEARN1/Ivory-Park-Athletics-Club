import { describe, expect, it } from "vitest";
import * as H from "./handicap";
import * as S from "./session";
import { newMember } from "./club";

const fast = newMember("Fast", { id: "f", targetPaceSec: 240 }), slow = newMember("Slow", { id: "s", targetPaceSec: 360 });
const base = (): S.Session => ({ id: "x", date: "2026-12-12", distanceKm: 5, runners: [{ id: "a", name: "Fast", bib: "1", memberId: "f" }, { id: "b", name: "Slow", bib: "2", memberId: "s" }, { id: "c", name: "Guest", bib: "3" }], finishes: {} });

describe("handicap starts", () => {
  it("slowest goes first, others wait by the difference in predicted time", () => {
    const s = H.planHandicap(base(), [fast, slow], 390);
    expect(s.runners.map((r) => r.startOffsetSec)).toEqual([750, 150, 0]); // 6:30 guest 1950 s; slow 1800; fast 1200
    expect(H.startWaves(s).map((w) => w.offsetSec)).toEqual([0, 150, 750]);
  });
  it("tells the starter who goes next", () => {
    const s = { ...H.planHandicap(base(), [fast, slow], 390), startedAt: 0 };
    expect(H.nextWave(s, 10_000)).toMatchObject({ offsetSec: 150, inSec: 140 });
    expect(H.nextWave(s, 800_000)).toBeNull();
  });
  it("ranks by who crosses the line first but shows each runner's own time", () => {
    let s: S.Session = { ...H.planHandicap(base(), [fast, slow], 390), startedAt: 0 };
    s = S.finish(s, "a", 1_950_000); s = S.finish(s, "c", 1_960_000);
    const rows = S.standings(s);
    expect(rows[0].runner.name).toBe("Fast");
    expect(rows[0].elapsedMs).toBe(1_200_000); // 1950 s gun time minus 750 s head start given away
    expect(rows[1].elapsedMs).toBe(1_960_000);
  });
  it("refuses changes after the start", () => {
    expect(() => H.planHandicap({ ...base(), startedAt: 1 }, [])).toThrow(/before the start/);
    expect(H.isHandicap(H.clearHandicap(H.planHandicap(base(), [fast, slow])))).toBe(false);
  });
});

import { parseBibCode } from "../ui/BibScanner";
describe("bib QR codes", () => {
  it("reads printed bib codes and plain numbers", () => {
    expect(parseBibCode("IPAC-BIB:42")).toBe("42");
    expect(parseBibCode(" 7 ")).toBe("7");
    expect(parseBibCode("https://evil.example")).toBeNull();
  });
});

describe("handicap finishes", () => {
  it("cannot finish a runner before their own start", () => {
    const s = { ...H.planHandicap(base(), [fast, slow], 390), startedAt: 0 };
    expect(S.finish(s, "a", 10_000).finishes.a).toBeUndefined();
    expect(() => S.finishByBib(s, "1", 10_000)).toThrow(/not started yet/);
    expect(S.finish(s, "a", 800_000).finishes.a).toBe(800_000);
  });
});

import { safetyAlerts } from "./workout";
describe("handicap safety", () => {
  it("does not raise an alarm for a runner who has not started yet", () => {
    let s: S.Session = { ...H.planHandicap(base(), [fast, slow], 390), startedAt: 0 };
    s = S.finish(s, "c", 600_000); s = S.finish(s, "b", 700_000); // slow (offset 150 s) and guest home
    expect(safetyAlerts(s, 740_000).map((a) => a.runnerId)).toEqual([]); // fast starts at 750 s
  });
});

import { alarmCalendarFile, defaultCoachAlarm } from "./alarms";
describe("wake-up calendar file", () => {
  it("makes a calendar event that rings at the next alarm time", () => {
    const ics = alarmCalendarFile({ ...defaultCoachAlarm(), time: "04:30" }, new Date(2026, 11, 13, 20, 0));
    expect(ics).toContain("DTSTART:20261214T043000"); // tomorrow, because 04:30 has passed
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("TRIGGER:PT0M");
  });
});
