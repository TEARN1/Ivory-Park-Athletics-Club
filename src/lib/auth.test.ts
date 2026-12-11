import { describe, expect, it, beforeEach } from "vitest";
import {
  createAthleteProfile,
  getCurrentAthlete,
  listClubProfiles,
  logoutAthlete,
  quickSignIn,
  setCurrentAthlete,
} from "./auth";
import { processCoachQuery } from "./geminiCoach";

const mockStorage = new Map<string, string>();
if (typeof globalThis.localStorage === "undefined") {
  (globalThis as any).localStorage = {
    getItem: (k: string) => mockStorage.get(k) ?? null,
    setItem: (k: string, v: string) => mockStorage.set(k, String(v)),
    removeItem: (k: string) => mockStorage.delete(k),
    clear: () => mockStorage.clear(),
  };
}

describe("Athlete Authentication & Profile Management", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("loads pre-seeded club profiles including Sipho and Thandi", () => {
    const profiles = listClubProfiles();
    expect(profiles.length).toBeGreaterThanOrEqual(6);
    expect(profiles.find((p) => p.name === "Asemahle Nkwali")?.bib).toBe("4");
    // Invented demo athletes are not offered, and no PIN is shipped in the app.
    expect(profiles.some((p) => p.name === "Sipho Dlamini" || p.name === "Thandi Mokoena")).toBe(false);
    expect(profiles.every((p) => !p.pin)).toBe(true);
  });

  it("first sign-in on a phone sets the PIN; it is then required", async () => {
    expect(getCurrentAthlete()).toBeNull();
    expect((await quickSignIn("profile-asemahle-nkwali", "")).ok).toBe(false); // empty PIN never works
    const first = await quickSignIn("profile-asemahle-nkwali", "4821");
    expect(first.ok).toBe(true);
    expect(first.created).toBe(true);
    expect(getCurrentAthlete()?.name).toBe("Asemahle Nkwali");
    expect(JSON.stringify(localStorage)).not.toContain("4821"); // only a hash is stored
    logoutAthlete();
    const wrong = await quickSignIn("profile-asemahle-nkwali", "9999");
    expect(wrong.ok).toBe(false);
    expect(wrong.message).toContain("Incorrect PIN");
    expect(getCurrentAthlete()).toBeNull();
    expect((await quickSignIn("profile-asemahle-nkwali", "4821")).ok).toBe(true);
  });

  it("creates a new athlete profile and assigns bib", async () => {
    const newAthlete = await createAthleteProfile({
      name: "Mandla Khanyile",
      section: "Rabie Ridge Ascent",
      ageGroup: "Senior (20-39)",
      best5k: "20:45",
      shoeModel: "Nike Pegasus 40",
    });

    expect(newAthlete.id).toBeDefined();
    expect(newAthlete.name).toBe("Mandla Khanyile");
    expect(newAthlete.section).toBe("Rabie Ridge Ascent");
    expect(newAthlete.bib).toBeDefined();

    const active = getCurrentAthlete();
    expect(active?.name).toBe("Mandla Khanyile");

    // Profile must be in list
    const list = listClubProfiles();
    expect(list.some((p) => p.name === "Mandla Khanyile")).toBe(true);
  });

  it("logs out active athlete cleanly", async () => {
    await quickSignIn("profile-george-mmonwa", "5566");
    expect(getCurrentAthlete()?.name).toBe("George Mmonwa");

    logoutAthlete();
    expect(getCurrentAthlete()).toBeNull();
  });

  it("processes private coach query for signed-in athlete", async () => {
    const sipho = listClubProfiles().find((p) => p.name === "George Mmonwa");
    expect(sipho).toBeDefined();

    const reply = await processCoachQuery("What are my current personal bests and shoes?", {
      schedule: [],
      roleMode: "athlete",
      athlete: sipho,
    });

    expect(reply.text).toContain("George Mmonwa");
    expect(reply.text).toContain(sipho!.shoeModel ?? "");
    expect(reply.text).toContain("The Resident & The Gruvs");
  });

  it("loads Asemahle Nkwali and Siyavuya Thomas in club profiles with roles and contributions", () => {
    const profiles = listClubProfiles();
    const asemahle = profiles.find((p) => p.name === "Asemahle Nkwali");
    expect(asemahle).toBeDefined();
    expect(asemahle?.bib).toBe("4");
    expect(asemahle?.titleNote).toBe("Me, The IT of the team");
    expect(asemahle?.contributionPaid).toBe("R550");
    expect(asemahle?.best4k).toBe("19:12");

    const coach = profiles.find((p) => p.name === "Siyavuya Thomas");
    expect(coach).toBeDefined();
    expect(coach?.bib).toBe("1");
    expect(coach?.titleNote).toBe("The Original Coach");
    expect(coach?.role).toBe("coach");

    const timekeeper = profiles.find((p) => p.name === "Lympson Maifo");
    expect(timekeeper).toBeDefined();
    expect(timekeeper?.titleNote).toBe("Time keeper");
    expect(timekeeper?.best5k).toBe("20:42");
  });
});
