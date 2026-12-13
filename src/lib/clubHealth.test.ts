import { describe, expect, it } from "vitest";
import { localChecks, healthScore } from "./clubHealth";
import { emptyClub, newMember } from "./club";

const NOW = new Date(2026, 11, 13).getTime();
const base = { routes: [], year: 2026, now: NOW, lastBackupAt: NOW - 86_400_000 };

describe("club health check", () => {
  it("flags an under-18 runner without parent consent as the top problem", () => {
    const club = { ...emptyClub(), members: [newMember("Neo Mafa", { birthYear: 2012, emergency: { name: "Mom", phone: "0820000000" } }, NOW)] };
    const checks = localChecks({ ...base, club });
    expect(checks[0]).toMatchObject({ id: "consent", level: "bad" });
    expect(healthScore(checks)).toBe("bad");
  });

  it("all green for a well set-up club", () => {
    const m = { ...newMember("George Mmonwa", { birthYear: 1990, emergency: { name: "Wife", phone: "0821111111" } }, NOW) };
    const checks = localChecks({ ...base, club: { ...emptyClub(), members: [m] }, server: { configured: true, reachable: true, tokenOk: true, aiKey: true } });
    expect(healthScore(checks)).toBe("ok");
  });

  it("warns about old backups, unchecked routes, missing server and a low battery", () => {
    const route = { id: "r", name: "Loop", hub: { lat: 0, lon: 0 }, points: [], lengthM: 5000, targetKm: 5, variant: 0 };
    const ids = localChecks({ ...base, club: emptyClub(), routes: [route], lastBackupAt: NOW - 10 * 86_400_000, battery: { level: 0.2, charging: false } }).map((c) => `${c.id}:${c.level}`);
    expect(ids).toEqual(expect.arrayContaining(["backup:bad", "routes:warn", "server:warn", "battery:bad"]));
  });
});

import { scoreGpsTest, phoneName } from "./gpsTest";
import { destination } from "./geo";
describe("GPS accuracy test", () => {
  it("scores a straight 400 m walk as good, and a short one as poor", () => {
    const start = { lat: -26.0, lon: 28.2 };
    const pts = Array.from({ length: 41 }, (_, i) => ({ ...destination(start, 90, i * 10), t: i * 1000, acc: 5 }));
    const good = scoreGpsTest(pts, 400, "Test");
    expect(good.verdict).toBe("good");
    expect(good.avgAccM).toBe(5);
    expect(scoreGpsTest(pts.slice(0, 21), 400, "Test").verdict).toBe("poor"); // only 200 m measured
  });
  it("names Android phones from the browser", () => {
    expect(phoneName("Mozilla/5.0 (Linux; Android 13; SM-A045F) AppleWebKit")).toBe("Android 13 · SM-A045F");
  });
});
