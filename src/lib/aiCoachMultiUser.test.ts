import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createAthleteProfile,
  listClubProfiles,
  type AthleteProfile,
} from "./auth";
import {
  buildClubAiShareLink,
  fetchClubAiConfigFromCloud,
  getProfileAiShare,
  importClubAiFromHash,
  isProfileAdmin,
  loadClubAiConfig,
  resetSquadAiShares,
  saveClubAiConfig,
} from "./aiQuota";
import {
  getAthleteChatStorageKey,
  loadAthleteChatHistory,
  saveAthleteChatHistory,
} from "./chatStorage";
import {
  loadGeminiApiKey,
  processCoachQuery,
  saveGeminiApiKey,
  type CoachMessage,
} from "./geminiCoach";
import { loadClubSchedule } from "./schedule";

const mockStorage = new Map<string, string>();
if (typeof globalThis.localStorage === "undefined") {
  (globalThis as any).localStorage = {
    getItem: (k: string) => mockStorage.get(k) ?? null,
    setItem: (k: string, v: string) => mockStorage.set(k, String(v)),
    removeItem: (k: string) => mockStorage.delete(k),
    clear: () => mockStorage.clear(),
  };
}

describe("AI Coach 10-User & Multi-Flow Suite", () => {
  const schedule = loadClubSchedule();
  const profiles = listClubProfiles();
  const asemahle = profiles.find((p) => p.bib === "4")!;
  const siyavuya = profiles.find((p) => p.bib === "1")!;
  const george = profiles.find((p) => p.bib === "2")!;
  const lympson = profiles.find((p) => p.bib === "7")!;
  const femaleAthlete: AthleteProfile =
    profiles.find((p) => p.gender === "F") || {
      id: "profile-amelia-masola",
      name: "Amelia Masola",
      bib: "19",
      role: "athlete",
      ageGroup: "Senior (20-39)",
      gender: "F",
      section: "Freedom Drive Hub",
      best5k: "24:41",
      targetPace: "4:56/km",
      shoeModel: "Asics Novablast 4",
      shoeKm: 120,
      createdAt: 1731900000000,
      updatedAt: 1731900000000,
    };

  beforeEach(() => {
    mockStorage.clear();
  });

  it("Test 1 (Guest User): handles guest mode, track quota under guest, and varies casual greetings", async () => {
    const first = await processCoachQuery("hi", {
      schedule,
      roleMode: "athlete",
      athlete: null,
      chatHistory: [],
    });
    const second = await processCoachQuery("hello", {
      schedule,
      roleMode: "athlete",
      athlete: null,
      chatHistory: [
        { id: "u1", role: "user", text: "hi", timestamp: "05:00" },
        first,
      ],
    });
    const third = await processCoachQuery("how are you", {
      schedule,
      roleMode: "athlete",
      athlete: null,
      chatHistory: [
        { id: "u1", role: "user", text: "hi", timestamp: "05:00" },
        first,
        { id: "u2", role: "user", text: "hello", timestamp: "05:01" },
        second,
      ],
    });

    expect(first.source).toBe("local");
    expect(second.source).toBe("local");
    expect(third.source).toBe("local");
    expect(first.text).not.toBe(second.text);
    expect(second.text).not.toBe(third.text);

    const personalGuest = await processCoachQuery("What is my pace?", {
      schedule,
      roleMode: "athlete",
      athlete: null,
    });
    expect(personalGuest.text).toContain("Guest Mode");
    expect(getProfileAiShare(null).profileId).toBe("guest");
  });

  it("Test 2 (Admin Team IT Lead - Asemahle Nkwali): unlimited share and IT Lead greeting preserved", async () => {
    expect(isProfileAdmin(asemahle)).toBe(true);
    expect(getProfileAiShare(asemahle).unlimited).toBe(true);

    const res = await processCoachQuery("Sawubona coach", {
      schedule,
      roleMode: "athlete",
      athlete: asemahle,
      chatHistory: [],
    });
    expect(res.text).toContain("Sanibonani Asemahle! Good to have our Team IT Lead on the line.");
  });

  it("Test 3 (Admin Head Coach - Siyavuya Thomas): unlimited share, daily limit config, and share reset", () => {
    expect(isProfileAdmin(siyavuya)).toBe(true);
    saveClubAiConfig({ apiKey: "AIzaSyCoachMasterKey123", defaultDailyLimit: 30 }, siyavuya);

    const cfg = loadClubAiConfig();
    expect(cfg.defaultDailyLimit).toBe(30);
    expect(cfg.updatedBy).toContain("Siyavuya Thomas");

    const shareSiyavuya = getProfileAiShare(siyavuya);
    expect(shareSiyavuya.unlimited).toBe(true);

    resetSquadAiShares([george, lympson]);
    expect(getProfileAiShare(george).dailyLimit).toBe(30);
    expect(getProfileAiShare(george).usedToday).toBe(0);
  });

  it("Test 4 (Regular Athlete - George Mmonwa): non-admin role, private PBs, and isolated chat key", async () => {
    expect(isProfileAdmin(george)).toBe(false);
    expect(getAthleteChatStorageKey(george.id)).not.toBe(getAthleteChatStorageKey(asemahle.id));

    const res = await processCoachQuery("What are my personal bests?", {
      schedule,
      roleMode: "athlete",
      athlete: george,
    });
    expect(res.text).toContain("George Mmonwa");
    expect(res.text).toContain("18:21");
    expect(res.text).toContain("Nike Vaporfly 3");
  });

  it("Test 5 (Timekeeper - Lympson Maifo): non-admin role with independent cloud share", async () => {
    expect(isProfileAdmin(lympson)).toBe(false);
    saveClubAiConfig({ apiKey: "AIzaSyClubKeyForLympson", defaultDailyLimit: 10 }, siyavuya);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "Sharp Lympson! Timekeeping splits look clean." }] } }],
      }),
    } as any);

    try {
      const res = await processCoachQuery("How should I time Saturday's 5km splits?", {
        schedule,
        roleMode: "athlete",
        athlete: lympson,
      });
      expect(res.source).toBe("cloud");
      expect(res.text).toContain("Lympson");
      expect(getProfileAiShare(lympson).usedToday).toBe(1);
      expect(getProfileAiShare(george).usedToday).toBe(0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("Test 6 (Female Athlete): handles race prediction, injury triage, warmup, and Highveld altitude topics", async () => {
    const warmup = await processCoachQuery("What warmup should I do before racing?", {
      schedule,
      roleMode: "athlete",
      athlete: femaleAthlete,
    });
    expect(warmup.text).toContain("Warmup");

    const altitude = await processCoachQuery("How do I handle the Highveld altitude and breathing?", {
      schedule,
      roleMode: "athlete",
      athlete: femaleAthlete,
    });
    expect(altitude.text).toContain("1,520m");

    const pred = await processCoachQuery("Predict my Soweto and Comrades race times", {
      schedule,
      roleMode: "athlete",
      athlete: femaleAthlete,
    });
    expect(pred.action?.type).toBe("race_prediction");
  });

  it("Test 7 (Newly Registered Athlete): creates profile, assigns bib, allocates fresh share, isolates chat", async () => {
    const newAthlete = await createAthleteProfile({
      name: "Kgomotso Dube",
      section: "Kaalfontein Hub",
      best5k: "23:10",
      shoeModel: "Brooks Ghost 16",
    });

    expect(isProfileAdmin(newAthlete)).toBe(false);
    expect(Number(newAthlete.bib)).toBeGreaterThan(0);
    expect(getProfileAiShare(newAthlete).usedToday).toBe(0);

    const history = loadAthleteChatHistory(newAthlete);
    expect(history[0].text).toContain("Kgomotso Dube");

    const coachReply = await processCoachQuery("Tell me about my footwear and gear", {
      schedule,
      roleMode: "athlete",
      athlete: newAthlete,
    });
    expect(coachReply.text).toContain("Brooks Ghost 16");
  });

  it("Test 8 (Custom API Link / Gateway): no ?key= URL leakage, no Gemini fallthrough, clean Clear reset", async () => {
    const gatewayUrl = "https://gateway.ipac.test/v1/chat";
    saveGeminiApiKey(gatewayUrl, asemahle);
    expect(loadGeminiApiKey()).toBe(gatewayUrl);

    const originalFetch = globalThis.fetch;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: "Gateway active for George on Freedom Drive." } }],
      }),
    } as any);
    globalThis.fetch = fetchMock;

    try {
      const res = await processCoachQuery("Check my training status", {
        schedule,
        roleMode: "athlete",
        athlete: george,
      });
      expect(res.source).toBe("cloud");
      expect(res.modelUsed).toBe("Custom AI Gateway");
      expect(res.text).toBe("Gateway active for George on Freedom Drive.");

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const calledUrl = String(fetchMock.mock.calls[0][0]);
      expect(calledUrl).toBe(gatewayUrl);
      expect(calledUrl).not.toContain("key=http");
      expect(calledUrl).not.toContain("generativelanguage.googleapis.com");
    } finally {
      globalThis.fetch = originalFetch;
    }

    // Verify clearing removes BOTH apiKey and apiUrl
    saveGeminiApiKey("", asemahle);
    const clearedCfg = loadClubAiConfig();
    expect(clearedCfg.apiKey).toBe("");
    expect(clearedCfg.apiUrl).toBe("");
    expect(loadGeminiApiKey()).toBe("");
  });

  it("Test 9 (Quota Exhaustion Isolation): exhausted athlete falls back cleanly while another athlete still uses Cloud AI", async () => {
    saveClubAiConfig({ apiKey: "AIzaSySharedClubKey999", defaultDailyLimit: 1 }, siyavuya);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "Cloud coach live advice." }] } }],
      }),
    } as any);

    try {
      // George uses his 1 daily cloud inquiry
      const g1 = await processCoachQuery("How should I pace my 10km?", {
        schedule,
        roleMode: "athlete",
        athlete: george,
      });
      expect(g1.source).toBe("cloud");
      expect(g1.quotaShare?.remaining).toBe(0);

      // George's 2nd inquiry routes cleanly to Local Engine without hitting fetch
      const g2 = await processCoachQuery("Set wake-up alarm for 05:00", {
        schedule,
        roleMode: "athlete",
        athlete: george,
      });
      expect(g2.source).toBe("local");
      expect(g2.text).toContain("[Highveld Fair Share Notice]");

      // Lympson still gets his own fresh Cloud AI inquiry
      const l1 = await processCoachQuery("How are my morning splits looking?", {
        schedule,
        roleMode: "athlete",
        athlete: lympson,
      });
      expect(l1.source).toBe("cloud");
      expect(l1.quotaShare?.usedToday).toBe(1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("Test 10 (Server Config Fetch, Share Link #ai=, Timeout Fallback & Chat Isolation)", async () => {
    // 1. Share Link roundtrip
    const shareUrl = buildClubAiShareLink("https://tearn1.github.io/Ivory-Park-Athletics-Club/", {
      apiKey: "AIzaSySharedLinkKey777",
      apiUrl: "",
      defaultDailyLimit: 25,
      updatedAt: Date.now(),
      updatedBy: "Asemahle Nkwali (Bib 4)",
    });
    expect(shareUrl).toContain("#ai=");
    const imported = importClubAiFromHash(new URL(shareUrl).hash);
    expect(imported?.apiKey).toBe("AIzaSySharedLinkKey777");
    expect(imported?.defaultDailyLimit).toBe(25);

    // 2. Club server config fetch updates local config automatically
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        apiKey: "",
        apiUrl: "https://server-synced.ipac.test/ai",
        defaultDailyLimit: 15,
        updatedBy: "Siyavuya Thomas (Bib 1)",
      }),
    } as any);

    try {
      const fetched = await fetchClubAiConfigFromCloud("https://ipac-server.example");
      expect(fetched?.apiUrl).toBe("https://server-synced.ipac.test/ai");
      expect(loadClubAiConfig().defaultDailyLimit).toBe(15);
    } finally {
      globalThis.fetch = originalFetch;
    }

    // 3. Network failure falls back gracefully with cloudError recorded
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("Gateway timeout"));
    try {
      const fallbackRes = await processCoachQuery("Who is Siyavuya Thomas?", {
        schedule,
        roleMode: "athlete",
        athlete: george,
      });
      expect(fallbackRes.source).toBe("local");
      expect(fallbackRes.cloudError).toContain("Gateway timeout");
      expect(fallbackRes.text).toContain("Siyavuya Thomas");
    } finally {
      globalThis.fetch = originalFetch;
    }

    // 4. Chat isolation between George and Lympson
    const georgeChat: CoachMessage[] = [
      { id: "g-msg", role: "user", text: "Secret George pace note", timestamp: "05:10" },
    ];
    const lympsonChat: CoachMessage[] = [
      { id: "l-msg", role: "user", text: "Secret Lympson watch note", timestamp: "05:11" },
    ];
    saveAthleteChatHistory(george, georgeChat);
    saveAthleteChatHistory(lympson, lympsonChat);

    expect(loadAthleteChatHistory(george).some((m) => m.text.includes("Lympson"))).toBe(false);
    expect(loadAthleteChatHistory(lympson).some((m) => m.text.includes("George"))).toBe(false);
  });
});
