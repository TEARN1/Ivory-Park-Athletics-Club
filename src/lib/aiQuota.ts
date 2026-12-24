import { type AthleteProfile, listClubProfiles } from "./auth";
import { getSupabaseClient, IPAC_TABLES } from "./supabase";

export interface ClubServerOptions {
  serverUrl?: string;
  coachToken?: string;
}

export interface ProfileAiShare {
  profileId: string;
  name: string;
  bib: string;
  usedToday: number;
  dailyLimit: number;
  remaining: number;
  unlimited: boolean;
  lastUsedAt?: number;
}

export interface ClubAiConfig {
  apiKey: string;
  apiUrl?: string;
  defaultDailyLimit: number;
  updatedAt: number;
  updatedBy?: string;
}

const STORAGE_KEY_CLUB_AI_CONFIG = "ipac_club_ai_config";
const STORAGE_KEY_PROFILE_QUOTAS = "ipac_profile_ai_quotas_";
export const DEFAULT_DAILY_SHARE_LIMIT = 20;

/** Get today's date key string (YYYY-MM-DD) */
export function getTodayDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Check if an athlete profile has club admin privileges (Coach or IT Lead) */
export function isProfileAdmin(profile: AthleteProfile | null): boolean {
  if (!profile) return false;
  if (profile.role === "coach") return true;
  const note = (profile.titleNote || "").toLowerCase();
  const name = profile.name.toLowerCase();
  if (note.includes("it") || name.includes("asemahle") || name.includes("siyavuya") || profile.bib === "1" || profile.bib === "4") {
    return true;
  }
  return false;
}

/** Persist club AI config to localStorage without triggering a cloud write */
export function persistClubAiConfigLocally(config: ClubAiConfig): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_CLUB_AI_CONFIG, JSON.stringify(config));
    if (config.apiKey) {
      localStorage.setItem("ipac_gemini_api_key", config.apiKey);
    } else if (config.apiUrl) {
      localStorage.setItem("ipac_gemini_api_key", config.apiUrl);
    } else {
      localStorage.removeItem("ipac_gemini_api_key");
    }
    if (config.apiUrl) {
      localStorage.setItem("ipac_gemini_api_url", config.apiUrl);
    } else {
      localStorage.removeItem("ipac_gemini_api_url");
    }
  } catch {}
}

/** Load global club AI configuration */
export function loadClubAiConfig(): ClubAiConfig {
  const fallbackKey = typeof localStorage !== "undefined" ? localStorage.getItem("ipac_gemini_api_key") || "" : "";
  const fallbackUrl = typeof localStorage !== "undefined" ? localStorage.getItem("ipac_gemini_api_url") || "" : "";

  if (typeof localStorage === "undefined") {
    return { apiKey: fallbackKey, apiUrl: fallbackUrl, defaultDailyLimit: DEFAULT_DAILY_SHARE_LIMIT, updatedAt: 0 };
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY_CLUB_AI_CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        apiKey: parsed.apiKey !== undefined ? parsed.apiKey : fallbackKey,
        apiUrl: parsed.apiUrl !== undefined ? parsed.apiUrl : fallbackUrl,
        defaultDailyLimit: typeof parsed.defaultDailyLimit === "number" ? parsed.defaultDailyLimit : DEFAULT_DAILY_SHARE_LIMIT,
        updatedAt: parsed.updatedAt || 0,
        updatedBy: parsed.updatedBy,
      };
    }
  } catch {}

  const isFallbackUrl = /^https?:\/\//i.test(fallbackKey);
  return {
    apiKey: isFallbackUrl ? "" : fallbackKey,
    apiUrl: fallbackUrl || (isFallbackUrl ? fallbackKey : ""),
    defaultDailyLimit: DEFAULT_DAILY_SHARE_LIMIT,
    updatedAt: 0,
  };
}

/** Save global club AI configuration (caters for everyone in the club) */
export function saveClubAiConfig(
  config: Partial<ClubAiConfig>,
  adminProfile?: AthleteProfile | null,
  serverOpts?: ClubServerOptions
): ClubAiConfig {
  const current = loadClubAiConfig();
  const updated: ClubAiConfig = {
    apiKey: config.apiKey !== undefined ? config.apiKey.trim().replace(/^["']|["']$/g, "") : current.apiKey,
    apiUrl: config.apiUrl !== undefined ? config.apiUrl.trim().replace(/^["']|["']$/g, "") : current.apiUrl,
    defaultDailyLimit: typeof config.defaultDailyLimit === "number" ? config.defaultDailyLimit : current.defaultDailyLimit,
    updatedAt: Date.now(),
    updatedBy: adminProfile ? `${adminProfile.name} (Bib ${adminProfile.bib})` : current.updatedBy || "Club Admin",
  };

  persistClubAiConfigLocally(updated);

  // Sync to club server and Supabase in background so all other athletes get it automatically
  syncClubAiConfigToCloud(updated, serverOpts).catch(() => {});

  return updated;
}

/** Sync Club AI config to club server and/or Supabase so it caters for all squad members */
export async function syncClubAiConfigToCloud(
  config: ClubAiConfig,
  serverOpts?: ClubServerOptions
): Promise<{ ok: boolean; message?: string }> {
  const successes: string[] = [];
  const errors: string[] = [];

  if (serverOpts?.serverUrl && serverOpts?.coachToken) {
    try {
      const endpoint = serverOpts.serverUrl.replace(/\/$/, "") + "/club/ai-config";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serverOpts.coachToken}`,
        },
        body: JSON.stringify({
          apiKey: config.apiKey || "",
          apiUrl: config.apiUrl || "",
          defaultDailyLimit: config.defaultDailyLimit,
          updatedBy: config.updatedBy || "Club Admin",
        }),
      });
      if (res.ok) {
        successes.push("Club Server");
      } else {
        errors.push(`Club Server HTTP ${res.status}`);
      }
    } catch (err: any) {
      errors.push(err?.message || "Club Server unreachable");
    }
  }

  const client = getSupabaseClient();
  if (client) {
    try {
      const { error } = await client.from(IPAC_TABLES.CLUB_SETTINGS).upsert({
        key: "club_ai_config",
        // Never store the Gemini key in Supabase: anyone with the app could read it.
        value: JSON.stringify({ ...config, apiKey: "" }),
        updated_at: new Date().toISOString(),
      });

      if (!error) {
        successes.push("Supabase");
      } else {
        errors.push(error.message);
      }
    } catch (err: any) {
      errors.push(err?.message || "Supabase sync failed");
    }
  }

  if (successes.length > 0) {
    return { ok: true, message: `Synced to ${successes.join(" & ")}.` };
  }

  return {
    ok: false,
    message:
      errors.length > 0
        ? `Cloud sync note: ${errors.join("; ")}. Saved locally on this device.`
        : "Saved locally. Use 'Copy Club AI Setup Link' to share with athletes' phones, or configure Club Server / Supabase.",
  };
}

/** Pull Club AI config from club server or Supabase to cater for this device */
export async function fetchClubAiConfigFromCloud(serverUrl?: string): Promise<ClubAiConfig | null> {
  if (serverUrl) {
    try {
      const endpoint = serverUrl.replace(/\/$/, "") + "/club/ai-config";
      const res = await fetch(endpoint);
      if (res.ok) {
        const data = await res.json();
        // New servers keep the Gemini key to themselves and answer on /coach/chat.
        if (data && data.hasKey) {
          const remote: ClubAiConfig = {
            apiKey: "",
            apiUrl: serverUrl.replace(/\/$/, "") + "/coach/chat",
            defaultDailyLimit: typeof data.defaultDailyLimit === "number" ? data.defaultDailyLimit : DEFAULT_DAILY_SHARE_LIMIT,
            updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : Date.now(),
            updatedBy: typeof data.updatedBy === "string" ? data.updatedBy : "Club Admin",
          };
          persistClubAiConfigLocally(remote);
          return remote;
        }
        if (data && (data.apiKey || data.apiUrl)) {
          const remote: ClubAiConfig = {
            apiKey: typeof data.apiKey === "string" ? data.apiKey : "",
            apiUrl: typeof data.apiUrl === "string" ? data.apiUrl : "",
            defaultDailyLimit: typeof data.defaultDailyLimit === "number" ? data.defaultDailyLimit : DEFAULT_DAILY_SHARE_LIMIT,
            updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : Date.now(),
            updatedBy: typeof data.updatedBy === "string" ? data.updatedBy : "Club Admin",
          };
          persistClubAiConfigLocally(remote);
          return remote;
        }
      }
    } catch {}
  }

  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data, error } = await client
      .from(IPAC_TABLES.CLUB_SETTINGS)
      .select("value")
      .eq("key", "club_ai_config")
      .maybeSingle();

    if (error || !data?.value) return null;
    const parsed = JSON.parse(data.value);
    if (parsed && (parsed.apiKey || parsed.apiUrl)) {
      const remote: ClubAiConfig = {
        apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
        apiUrl: typeof parsed.apiUrl === "string" ? parsed.apiUrl : "",
        defaultDailyLimit: typeof parsed.defaultDailyLimit === "number" ? parsed.defaultDailyLimit : DEFAULT_DAILY_SHARE_LIMIT,
        updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
        updatedBy: typeof parsed.updatedBy === "string" ? parsed.updatedBy : "Club Admin",
      };
      persistClubAiConfigLocally(remote);
      return remote;
    }
  } catch {}
  return null;
}

function encodeBase64Utf8(str: string): string {
  if (typeof TextEncoder !== "undefined" && typeof btoa === "function") {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  return Buffer.from(str, "utf8").toString("base64");
}

function decodeBase64Utf8(b64: string): string {
  if (typeof TextDecoder !== "undefined" && typeof atob === "function") {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(b64, "base64").toString("utf8");
}

/** Build a 1-tap shareable URL that distributes Club AI config to athlete phones */
export function buildClubAiShareLink(baseUrl: string, config?: ClubAiConfig): string {
  const cfg = config || loadClubAiConfig();
  const payload = JSON.stringify({
    // A server link (/coach/chat) is shared instead of the raw key whenever one is set.
    k: cfg.apiUrl ? "" : cfg.apiKey || "",
    u: cfg.apiUrl || "",
    l: cfg.defaultDailyLimit || DEFAULT_DAILY_SHARE_LIMIT,
    b: cfg.updatedBy || "Club Admin",
  });
  const encoded = encodeURIComponent(encodeBase64Utf8(payload));
  const cleanBase = baseUrl.split("#")[0];
  return `${cleanBase}#ai=${encoded}`;
}

/** Import shared Club AI configuration from URL hash (#ai=...) */
export function importClubAiFromHash(hash: string): ClubAiConfig | null {
  if (!hash) return null;
  const match = hash.match(/(?:^|[#&])ai=([^&]+)/);
  if (!match) return null;
  try {
    const decoded = decodeBase64Utf8(decodeURIComponent(match[1]));
    const parsed = JSON.parse(decoded);
    const apiKey = typeof parsed.k === "string" ? parsed.k.trim() : "";
    const apiUrl = typeof parsed.u === "string" ? parsed.u.trim() : "";
    if (!apiKey && !apiUrl) return null;
    const cfg: ClubAiConfig = {
      apiKey,
      apiUrl,
      defaultDailyLimit: typeof parsed.l === "number" ? parsed.l : DEFAULT_DAILY_SHARE_LIMIT,
      updatedAt: Date.now(),
      updatedBy: typeof parsed.b === "string" ? parsed.b : "Club Admin",
    };
    persistClubAiConfigLocally(cfg);
    return cfg;
  } catch {
    return null;
  }
}

/** Get current athlete's share status for today */
export function getProfileAiShare(athlete: AthleteProfile | null): ProfileAiShare {
  const cfg = loadClubAiConfig();
  const isAdmin = isProfileAdmin(athlete);
  const profileId = athlete?.id || "guest";
  const name = athlete?.name || "Guest Runner";
  const bib = athlete?.bib || "-";
  const dailyLimit = isAdmin ? 999999 : cfg.defaultDailyLimit;
  const unlimited = isAdmin || dailyLimit >= 99999;

  const todayKey = getTodayDateKey();
  const storageKey = `${STORAGE_KEY_PROFILE_QUOTAS}${profileId}_${todayKey}`;

  let usedToday = 0;
  let lastUsedAt: number | undefined;

  if (typeof localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        usedToday = typeof parsed.count === "number" ? parsed.count : 0;
        lastUsedAt = parsed.lastUsedAt;
      }
    } catch {}
  }

  const remaining = unlimited ? 999999 : Math.max(0, dailyLimit - usedToday);

  return {
    profileId,
    name,
    bib,
    usedToday,
    dailyLimit,
    remaining,
    unlimited,
    lastUsedAt,
  };
}

/** Consume 1 inquiry from this profile's daily share. Returns whether allowed. */
export function consumeProfileAiShare(athlete: AthleteProfile | null): {
  allowed: boolean;
  share: ProfileAiShare;
  reason?: string;
} {
  const share = getProfileAiShare(athlete);
  if (!share.unlimited && share.remaining <= 0) {
    return {
      allowed: false,
      share,
      reason: `Daily cloud AI share of ${share.dailyLimit} inquiries reached for today.`,
    };
  }

  const newCount = share.usedToday + 1;
  const todayKey = getTodayDateKey();
  const storageKey = `${STORAGE_KEY_PROFILE_QUOTAS}${share.profileId}_${todayKey}`;

  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ count: newCount, lastUsedAt: Date.now() })
      );
    } catch {}
  }

  const updatedShare: ProfileAiShare = {
    ...share,
    usedToday: newCount,
    remaining: share.unlimited ? 999999 : Math.max(0, share.dailyLimit - newCount),
    lastUsedAt: Date.now(),
  };

  return {
    allowed: true,
    share: updatedShare,
  };
}

/** Get a roster of all squad athlete profiles and their current AI share usage today */
export function getSquadAiShareRoster(athletes?: AthleteProfile[]): ProfileAiShare[] {
  const list = athletes && athletes.length > 0 ? athletes : listClubProfiles();
  return list.map((a) => getProfileAiShare(a));
}

/** Reset all athlete shares for today (Admin action) */
export function resetSquadAiShares(athletes?: AthleteProfile[]): void {
  const list = athletes && athletes.length > 0 ? athletes : listClubProfiles();
  const todayKey = getTodayDateKey();
  if (typeof localStorage === "undefined") return;

  const ids = [...list.map((a) => a.id), "guest"];
  for (const id of ids) {
    try {
      localStorage.removeItem(`${STORAGE_KEY_PROFILE_QUOTAS}${id}_${todayKey}`);
    } catch {}
  }
}

/** Reset a single athlete's share for today */
export function resetSingleAthleteShare(athleteId: string): void {
  const todayKey = getTodayDateKey();
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(`${STORAGE_KEY_PROFILE_QUOTAS}${athleteId}_${todayKey}`);
  } catch {}
}
