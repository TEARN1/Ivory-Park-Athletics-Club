import { qrSvg } from "./join";
import { loadCoachAlarm, saveCoachAlarm, saveAthleteCheckIn, type CoachAlarm } from "./alarms";
import { loadClubSchedule, saveClubSchedule, type ClubScheduleDay } from "./schedule";
import { standings, fmtTime, fmtPace, type Session } from "./session";
import { memberResults, personalBests, type Member } from "./club";
import type { AthleteProfile } from "./auth";
import {
  loadClubAiConfig,
  saveClubAiConfig,
  getProfileAiShare,
  consumeProfileAiShare,
  type ProfileAiShare,
  type ClubAiConfig,
} from "./aiQuota";

import { processLocalCoachQuery, parseActionFromText } from "./offlineCoach";
export type CoachActionType =
  | "set_alarm"
  | "schedule_activity"
  | "generate_qr"
  | "post_community_notice"
  | "reserve_seat"
  | "analyze_squad"
  | "recommend_route"
  | "shoe_scan"
  | "weather_pace"
  | "gpx_route"
  | "readiness_score"
  | "race_prediction"
  | "relay_selector"
  | "hr_zones"
  | "nutrition_guide"
  | "injury_triage"
  | "pacing_card"
  | "audio_cue"
  | "cadence_metronome"
  | "trophy_room"
  | "periodization_plan"
  | "workout_sync"
  | "transport_manifest";

export interface CoachAction {
  type: CoachActionType;
  payload: any;
  description: string;
}

export interface RunnerStatCard {
  name: string;
  bib?: string;
  distanceKm?: number;
  timeStr: string;
  paceStr: string;
  status: "pb" | "drop" | "steady" | "warning";
  statusLabel: string;
  details?: string;
  shoeInfo?: string;
}

export interface CoachStructuredReport {
  title: string;
  subtitle?: string;
  type: "results" | "pace_drop" | "squad_audit";
  items: RunnerStatCard[];
  summaryNote?: string;
}

export interface CoachMessage {
  id: string;
  role: "user" | "coach";
  text: string;
  action?: CoachAction;
  report?: CoachStructuredReport;
  timestamp: string;
  imageUrl?: string;
  source?: "cloud" | "local";
  modelUsed?: string;
  cloudError?: string;
  quotaShare?: ProfileAiShare;
}

export interface ExecuteCommandResult {
  success: boolean;
  message: string;
  actionType: CoachActionType;
  data?: any;
}

const STORAGE_KEY_GEMINI_KEY = "ipac_gemini_api_key";

export function loadGeminiApiKey(): string {
  try {
    const clubConfig = loadClubAiConfig();
    if (clubConfig.apiKey || clubConfig.apiUrl) {
      return clubConfig.apiKey || clubConfig.apiUrl || "";
    }
    if (typeof localStorage === "undefined") return "";
    return localStorage.getItem(STORAGE_KEY_GEMINI_KEY) || "";
  } catch {
    return "";
  }
}

export function saveGeminiApiKey(key: string, adminProfile?: AthleteProfile | null): void {
  try {
    const clean = key.trim().replace(/^["']|["']$/g, "");
    if (!clean) {
      saveClubAiConfig({ apiKey: "", apiUrl: "" }, adminProfile);
    } else if (/^https?:\/\//i.test(clean)) {
      saveClubAiConfig({ apiUrl: clean, apiKey: "" }, adminProfile);
    } else {
      saveClubAiConfig({ apiKey: clean, apiUrl: "" }, adminProfile);
    }
    if (typeof localStorage !== "undefined") {
      if (clean) {
        localStorage.setItem(STORAGE_KEY_GEMINI_KEY, clean);
      } else {
        localStorage.removeItem(STORAGE_KEY_GEMINI_KEY);
      }
    }
  } catch {}
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 30000): Promise<Response> {
  if (typeof AbortController === "undefined") {
    return fetch(url, init);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error("The AI took too long to answer (30s). Check your signal and try again.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Current Gemini models, newest alias first. The 1.5 and 2.0 models are retired by Google. */
export const GEMINI_MODELS = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-2.5-flash-lite"];

/** All text parts of the first answer joined (Gemini can split one answer into several parts). */
export function geminiText(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  return Array.isArray(parts) ? parts.map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("") : "";
}

/** Replace each full name in text with first name + initial ("Sipho Dlamini" -> "Sipho D."). */
export function privacyNames(text: string, names: string[]): string {
  const full = [...new Set(names.map((n) => n.trim()).filter((n) => n.includes(" ")))].sort((a, b) => b.length - a.length);
  let out = text;
  for (const n of full) {
    const parts = n.split(/\s+/);
    const short = `${parts[0]} ${parts[parts.length - 1][0]}.`;
    out = out.split(n).join(short);
  }
  return out;
}

export interface KeyValidationResult {
  valid: boolean;
  model?: string;
  error?: string;
}

/**
 * Validates a Gemini API key or custom API link.
 * Returns human-readable error if invalid or blocked.
 */
export async function validateGeminiApiKey(apiKeyOrUrl: string): Promise<KeyValidationResult> {
  const clean = apiKeyOrUrl.trim().replace(/^["']|["']$/g, "");
  if (!clean) {
    return { valid: false, error: "Please enter an API key or API endpoint link." };
  }

  // If input is a URL (starts with http:// or https://)
  if (/^https?:\/\//i.test(clean)) {
    try {
      const res = await fetchWithTimeout(clean, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: "ping" }],
            },
          ],
        }),
      });

      if (res.ok) {
        return { valid: true, model: "Custom AI Link / Gateway" };
      }

      if (res.status === 405) {
        const getRes = await fetchWithTimeout(clean).catch(() => null);
        if (getRes && getRes.ok) {
          return { valid: true, model: "Custom AI Link / Gateway" };
        }
      }

      const errJson = await res.json().catch(() => null);
      const msg = errJson?.error?.message || res.statusText || `HTTP ${res.status}`;
      return { valid: false, error: `Custom endpoint returned HTTP ${res.status}: ${msg}` };
    } catch (err: any) {
      return { valid: false, error: `Failed to connect to API link: ${err?.message || "Network error"}` };
    }
  }

  const modelsToTry = GEMINI_MODELS;

  let lastError = "Unable to connect to Google Gemini API.";

  for (const model of modelsToTry) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetchWithTimeout(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": clean },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: "ping" }],
            },
          ],
        }),
      });

      if (res.ok) {
        return { valid: true, model };
      }

      const errJson = await res.json().catch(() => null);
      if (errJson?.error?.message) {
        lastError = `Google Error (${res.status}): ${errJson.error.message}`;
      } else {
        lastError = `HTTP ${res.status}: ${res.statusText || "Request rejected"}`;
      }

      // If invalid API key, stop trying other models
      if (res.status === 400 && lastError.toLowerCase().includes("api key not valid")) {
        return { valid: false, error: "API key is not valid. Please verify your key on Google AI Studio." };
      }
    } catch (err: any) {
      lastError = err?.message || "Network error: check internet connection.";
    }
  }

  return { valid: false, error: lastError };
}

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

/**
 * Sanitizes multi-turn chat history for Google Gemini API:
 * 1. Ensures the first turn is ALWAYS role "user" (Gemini returns HTTP 400 if index 0 is model).
 * 2. Strictly alternates between "user" and "model" roles by merging consecutive turns of the same role.
 * 3. Ensures the last turn is ALWAYS role "user" containing the user's latest query/attachment.
 * 4. Extracts base64 inlineData for image attachments safely.
 */
export function sanitizeTurnsForGemini(
  history: CoachMessage[] = [],
  currentQuery: string,
  attachedImage?: string | null
): GeminiContent[] {
  const rawTurns: GeminiContent[] = [];

  for (const m of history) {
    if (!m.text && !m.imageUrl) continue;
    const role: "user" | "model" = m.role === "coach" ? "model" : "user";
    const parts: GeminiPart[] = [];

    if (m.imageUrl) {
      const match = m.imageUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        parts.push({
          inlineData: {
            mimeType: match[1],
            data: match[2],
          },
        });
      }
    }

    if (m.text && m.text.trim()) {
      parts.push({ text: m.text.trim() });
    }

    if (parts.length > 0) {
      rawTurns.push({ role, parts });
    }
  }

  // Build the current user turn
  const currentParts: GeminiPart[] = [];
  if (attachedImage) {
    const match = attachedImage.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      currentParts.push({
        inlineData: {
          mimeType: match[1],
          data: match[2],
        },
      });
    }
  }

  if (currentQuery && currentQuery.trim()) {
    currentParts.push({ text: currentQuery.trim() });
  }

  if (currentParts.length > 0) {
    rawTurns.push({ role: "user", parts: currentParts });
  }

  // Rule 1: Drop leading "model" turns so turn 0 is always "user"
  while (rawTurns.length > 0 && rawTurns[0].role !== "user") {
    rawTurns.shift();
  }

  // Fallback if empty
  if (rawTurns.length === 0) {
    return [
      {
        role: "user",
        parts: [{ text: currentQuery.trim() || "Sanibonani Coach." }],
      },
    ];
  }

  // Rule 2: Strictly alternate user and model by merging consecutive identical roles
  const alternated: GeminiContent[] = [];
  for (const turn of rawTurns) {
    if (alternated.length === 0) {
      alternated.push(turn);
    } else {
      const last = alternated[alternated.length - 1];
      if (last.role === turn.role) {
        last.parts.push(...turn.parts);
      } else {
        alternated.push(turn);
      }
    }
  }

  // Rule 3: Ensure final turn is "user"
  if (alternated[alternated.length - 1].role !== "user") {
    alternated.push({
      role: "user",
      parts: [{ text: currentQuery.trim() || "Please provide coaching guidance." }],
    });
  }

  // Rule 4: Keep at most recent 12 turns, ensuring turn 0 remains user
  let sliced = alternated.slice(-12);
  while (sliced.length > 0 && sliced[0].role !== "user") {
    sliced.shift();
  }
  if (sliced.length === 0) {
    sliced = [
      {
        role: "user",
        parts: [{ text: currentQuery.trim() || "Sanibonani Coach." }],
      },
    ];
  }

  return sliced;
}

export { DEFAULT_IPAC_MEMBERS, DEFAULT_IPAC_HISTORY, getEffectiveMembers, getEffectiveHistory } from "./coachDemoData";
import { DEFAULT_IPAC_MEMBERS, DEFAULT_IPAC_HISTORY, getEffectiveMembers, getEffectiveHistory } from "./coachDemoData";

export interface SquadPerformanceInsight {
  totalSessions: number;
  recentSessions: string[];
  runnerProfiles: {
    name: string;
    bib?: string;
    pbs: string[];
    recentFinish?: string;
    paceTrend: string;
    shoeWarning?: string;
  }[];
  paceDropAlerts: string[];
}

export function analyzeSquadPerformance(
  members: Member[],
  history: Session[]
): SquadPerformanceInsight {
  const effMembers = getEffectiveMembers(members);
  const effHistory = getEffectiveHistory(history);

  const recentSessions: string[] = [];
  const paceDropAlerts: string[] = [];

  // Recent session summaries
  effHistory.slice(-3).reverse().forEach((sess) => {
    const st = standings(sess);
    if (st.length > 0) {
      const top3 = st
        .slice(0, 3)
        .map((r) => `${r.runner.name} (${fmtTime(r.elapsedMs)} at ${fmtPace(r.paceSecPerKm)})`)
        .join(", ");
      recentSessions.push(`${sess.date} (${sess.distanceKm}km): Top finishers: ${top3}`);
    }
  });

  const runnerProfiles = effMembers.map((m) => {
    const res = memberResults(effHistory, m.id);
    const pbs = personalBests(res).map(
      (pb) => `${pb.distanceKm}km PB: ${fmtTime(pb.ms)} (${fmtPace(pb.ms / 1000 / pb.distanceKm)})`
    );

    let recentFinish: string | undefined;
    let paceTrend = "Consistent conditioning";

    if (res.length >= 1) {
      const latest = res[res.length - 1];
      const pace = latest.ms / 1000 / latest.distanceKm;
      recentFinish = `${latest.date}: ${latest.distanceKm}km in ${fmtTime(latest.ms)} (${fmtPace(pace)})`;

      if (res.length >= 2) {
        const prev = res[res.length - 2];
        if (prev.distanceKm === latest.distanceKm) {
          const diffMs = latest.ms - prev.ms;
          if (diffMs < -5000) {
            paceTrend = `Improving (faster by ${Math.abs(Math.round(diffMs / 1000))}s)`;
          } else if (diffMs > 15000) {
            paceTrend = `Pace dropped by ${Math.round(diffMs / 1000)}s on ${latest.date}`;
            paceDropAlerts.push(`${m.name} slowed by ${Math.round(diffMs / 1000)}s on ${latest.distanceKm}km (${latest.date})`);
          }
        }
      }
    }

    const worn = (m.shoes || []).find((s) => s.km >= 650 && !s.retired);
    const shoeWarning = worn ? `${worn.model} (${worn.km} km - EVA foam compressed)` : undefined;

    return {
      name: m.name,
      bib: m.bib,
      pbs,
      recentFinish,
      paceTrend,
      shoeWarning,
    };
  });

  return {
    totalSessions: effHistory.length,
    recentSessions,
    runnerProfiles,
    paceDropAlerts,
  };
}

/** Executes real mutations inside application state */
export function executeCoachAction(action: CoachAction): ExecuteCommandResult {
  switch (action.type) {
    case "set_alarm": {
      const cur = loadCoachAlarm();
      const updated: CoachAlarm = {
        ...cur,
        time: action.payload.time || "05:00",
        programTitle: action.payload.title || "Morning Session",
        meetupPoint: action.payload.meetupPoint || "Freedom Drive Hub",
        departureTime: action.payload.departureTime || action.payload.time || "05:00",
        distanceKm: action.payload.distanceKm ? Number(action.payload.distanceKm) : cur.distanceKm,
        enabled: true,
      };
      saveCoachAlarm(updated);
      return {
        success: true,
        actionType: "set_alarm",
        message: `Offline wake-up alarm set for ${updated.time}: ${updated.programTitle} at ${updated.meetupPoint}.`,
        data: updated,
      };
    }

    case "schedule_activity": {
      const schedule = loadClubSchedule();
      const targetDay = (action.payload.day || "Saturday").toLowerCase();
      const validDay = (["Monday", "Wednesday", "Saturday", "Sunday"] as const).find(
        (d) => d.toLowerCase() === targetDay
      ) || "Saturday";

      const newEntry: ClubScheduleDay = {
        day: validDay,
        title: action.payload.title || `${validDay} Long Run`,
        time: action.payload.time || "05:00",
        season: "summer",
        distanceKm: action.payload.distanceKm ? Number(action.payload.distanceKm) : 21.1,
        meetupPoint: action.payload.meetupPoint || "Freedom Drive Hub",
        notes: action.payload.notes || "Scheduled by Head Coach.",
      };

      const existingIdx = schedule.findIndex((s) => s.day.toLowerCase() === validDay.toLowerCase());
      if (existingIdx >= 0) {
        schedule[existingIdx] = newEntry;
      } else {
        schedule.push(newEntry);
      }
      saveClubSchedule(schedule);

      return {
        success: true,
        actionType: "schedule_activity",
        message: `Club activity saved: ${newEntry.day} · ${newEntry.title} (${newEntry.distanceKm} km at ${newEntry.time}).`,
        data: newEntry,
      };
    }

    case "generate_qr": {
      const dist = action.payload.distanceKm || 5.0;
      const code = action.payload.code || `IPAC-${Math.floor(1000 + Math.random() * 9000)}`;
      const base =
        typeof window !== "undefined"
          ? (window.location.origin + window.location.pathname).replace(/\/$/, "") + "/"
          : "https://tearn1.github.io/Ivory-Park-Athletics-Club/";
      const joinUrl = `${base}?join=${encodeURIComponent(code)}&dist=${dist}`;
      const svg = qrSvg(joinUrl);

      return {
        success: true,
        actionType: "generate_qr",
        message: `Generated QR code for ${dist} km training session (Code: ${code}). Athletes can scan to join with their bib numbers.`,
        data: { code, joinUrl, svg, distanceKm: dist },
      };
    }

    case "post_community_notice": {
      const channel = action.payload.channel || "The Resident & The Grooves";
      const text = action.payload.text || "Training session confirmed.";
      try {
        if (typeof localStorage !== "undefined") {
          const raw = localStorage.getItem("ipac_community_notices") || "[]";
          const list = JSON.parse(raw);
          list.push({ id: crypto.randomUUID(), text, channel, at: Date.now() });
          localStorage.setItem("ipac_community_notices", JSON.stringify(list));
        }
      } catch {}

      return {
        success: true,
        actionType: "post_community_notice",
        message: `Announcement published to ${channel}: "${text}". Ready for WhatsApp and bulletin syndication.`,
        data: { text, channel, at: Date.now() },
      };
    }

    case "reserve_seat": {
      const name = action.payload.athleteName || "You (Athlete)";
      const vehicle = action.payload.vehicle || "Coach Van 1 (14 seats)";
      saveAthleteCheckIn({
        athleteId: action.payload.athleteId || "athlete-local",
        athleteName: name,
        bib: action.payload.bib || "ME",
        checkInAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        status: "awake",
        note: `Seat reserved in ${vehicle}`,
      });

      return {
        success: true,
        actionType: "reserve_seat",
        message: `Attendance confirmed and seat reserved in ${vehicle} for ${name}.`,
        data: { athleteName: name, vehicle, status: "confirmed" },
      };
    }

    case "analyze_squad": {
      const members = getEffectiveMembers(action.payload.members);
      const shoeWarnings: string[] = [];
      members.forEach((m) => {
        const worn = (m.shoes || []).filter((s) => s.km >= 650 && !s.retired);
        if (worn.length > 0) {
          shoeWarnings.push(`${m.name}: ${worn.map((w) => `${w.model} (${w.km} km)`).join(", ")}`);
        }
      });

      const report = {
        totalRunners: members.length,
        shoeAlerts: shoeWarnings,
        summary:
          shoeWarnings.length > 0
            ? `Injury Risk Alert: ${shoeWarnings.length} runner(s) logged >650 km on compressed EVA foam shoes (${shoeWarnings.join("; ")}). High risk of shin splints and knee strain.`
            : "Squad status healthy: All active runners have adequate shoe cushioning and balanced training loads.",
      };

      return {
        success: true,
        actionType: "analyze_squad",
        message: report.summary,
        data: report,
      };
    }

    case "recommend_route": {
      const dist = Number(action.payload.distanceKm || 5.0);
      let routeName = "Freedom Drive 5km Circuit";
      let elevationGainM = 18;
      let notes = "Smooth flat asphalt with safety lighting and marshal water points.";

      if (dist >= 18) {
        routeName = "Highveld 21.1km Perimeter Loop";
        elevationGainM = 145;
        notes = "Long run endurance corridor via Ext 2, Rabie Ridge, and Freedom Drive.";
      } else if (dist >= 10) {
        routeName = "Swazi Inn & Rabie Ridge Undulating 10km";
        elevationGainM = 92;
        notes = "Moderate rolling hills building aerobic stamina and Highveld altitude strength.";
      } else if (dist > 5) {
        routeName = "Extension 2 Hill Repeats 8km";
        elevationGainM = 85;
        notes = "Steady gradients ideal for tempo work and quad strengthening.";
      }

      return {
        success: true,
        actionType: "recommend_route",
        message: `Recommended route for ${dist} km: ${routeName} (+${elevationGainM}m elevation). ${notes}`,
        data: { routeName, distanceKm: dist, elevationGainM, notes },
      };
    }

    case "shoe_scan": {
      return {
        success: true,
        actionType: "shoe_scan",
        message: "Shoe outsole wear and midsole compression analysis completed.",
        data: action.payload,
      };
    }

    case "weather_pace": {
      return {
        success: true,
        actionType: "weather_pace",
        message: `Highveld temperature and altitude pacing adjustment computed: Target pace is ${action.payload.adjustedPace}.`,
        data: action.payload,
      };
    }

    case "gpx_route": {
      return {
        success: true,
        actionType: "gpx_route",
        message: `GPX route file ready for ${action.payload.routeName} (${action.payload.distanceKm} km).`,
        data: action.payload,
      };
    }

    case "readiness_score": {
      return {
        success: true,
        actionType: "readiness_score",
        message: `Daily readiness score evaluated: ${action.payload.score}/10 (${action.payload.status}).`,
        data: action.payload,
      };
    }

    case "race_prediction": {
      return {
        success: true,
        actionType: "race_prediction",
        message: `Championship race time projections computed using Pete Riegel formula and Highveld altitude compensation.`,
        data: action.payload,
      };
    }

    case "relay_selector": {
      return {
        success: true,
        actionType: "relay_selector",
        message: `Relay squad selection finalized for ${action.payload.eventName}.`,
        data: action.payload,
      };
    }

    case "hr_zones": {
      return {
        success: true,
        actionType: "hr_zones",
        message: `Personalized 5-zone heart rate splits calibrated.`,
        data: action.payload,
      };
    }

    case "nutrition_guide": {
      return {
        success: true,
        actionType: "nutrition_guide",
        message: `Highveld pre-run, intra-run, and recovery nutrition guidelines prepared.`,
        data: action.payload,
      };
    }

    case "injury_triage": {
      return {
        success: true,
        actionType: "injury_triage",
        message: `Injury assessment and return-to-run rehabilitation protocol generated.`,
        data: action.payload,
      };
    }

    case "pacing_card": {
      return {
        success: true,
        actionType: "pacing_card",
        message: `Kilometer-by-kilometer race day pacing card compiled for ${action.payload.raceName}.`,
        data: action.payload,
      };
    }

    case "audio_cue": {
      return {
        success: true,
        actionType: "audio_cue",
        message: `Tactical audio pacing cue synthesized for kilometer ${action.payload.kmMarker}.`,
        data: action.payload,
      };
    }

    case "cadence_metronome": {
      return {
        success: true,
        actionType: "cadence_metronome",
        message: `Cadence metronome initialized at ${action.payload.defaultSpm} SPM.`,
        data: action.payload,
      };
    }

    case "trophy_room": {
      return {
        success: true,
        actionType: "trophy_room",
        message: `Ivory Park Athletics Club trophy records and milestone awards loaded.`,
        data: action.payload,
      };
    }

    case "periodization_plan": {
      return {
        success: true,
        actionType: "periodization_plan",
        message: `Multi-week periodization training and taper schedule structured.`,
        data: action.payload,
      };
    }

    case "workout_sync": {
      return {
        success: true,
        actionType: "workout_sync",
        message: `Workout structure synchronized and ready for the interval timer.`,
        data: action.payload,
      };
    }

    case "transport_manifest": {
      return {
        success: true,
        actionType: "transport_manifest",
        message: `Away race transport manifest and seat availability updated.`,
        data: action.payload,
      };
    }
  }
}

export function generateGpxString(
  routeName: string,
  waypoints: { name: string; km: number; elevationM: number }[]
): string {
  const points = waypoints
    .map((w, idx) => {
      const lat = (-26.015 - idx * 0.005).toFixed(6);
      const lon = (28.185 + idx * 0.004).toFixed(6);
      return `    <trkpt lat="${lat}" lon="${lon}">
      <ele>${w.elevationM}</ele>
      <name>${w.name}</name>
    </trkpt>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Ivory Park Athletics Club" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${routeName}</name>
    <desc>Highveld Road Route created by Head Coach</desc>
  </metadata>
  <trk>
    <name>${routeName}</name>
    <trkseg>
${points}
    </trkseg>
  </trk>
</gpx>`;
}

/**
 * Natural language reasoning engine:
 * Evaluates queries using Gemini 2.0/1.5 Flash API when available,
 * or natural conversational on-device pattern intelligence for offline responsiveness.
 */
export async function processCoachQuery(
  query: string,
  context: {
    members?: Member[];
    history?: Session[];
    schedule: ClubScheduleDay[];
    roleMode: "coach" | "athlete";
    apiKey?: string;
    athlete?: AthleteProfile | null;
    chatHistory?: CoachMessage[];
    attachedImage?: string | null;
  }
): Promise<CoachMessage> {
  const timeId = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString();
  const timestamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const effectiveMembers = getEffectiveMembers(context.members);
  const effectiveHistory = getEffectiveHistory(context.history);
  const performanceInsights = analyzeSquadPerformance(effectiveMembers, effectiveHistory);

  const currentAthlete = context.athlete || null;
  const currentShare = getProfileAiShare(currentAthlete);

  // Check fair-share daily quota. If exhausted for this athlete, cleanly route to Offline coach
  if (!currentShare.unlimited && currentShare.remaining <= 0) {
    const localRes = processLocalCoachQuery(
      query,
      context,
      timeId,
      timestamp,
      effectiveMembers,
      effectiveHistory,
      performanceInsights
    );

    const shareNotice = `[Highveld Fair Share Notice] You have completed your daily club cloud AI share of ${currentShare.dailyLimit} inquiries for today. Switched to Offline coach so other squad members receive their fair share. Your quota resets tomorrow at midnight!\n\n`;

    return {
      ...localRes,
      text: shareNotice + localRes.text,
      source: "local",
      modelUsed: "Offline coach (Fair Share Allocated)",
      quotaShare: currentShare,
    };
  }

  let cloudErrorNotice: string | undefined = undefined;

  // 1. Attempt live Cloud AI call using Club Key or Custom Endpoint Link
  const clubConfig = loadClubAiConfig();
  const ctxKey = (context.apiKey || "").trim().replace(/^["']|["']$/g, "");
  let effectiveEndpointUrl = "";
  let effectiveApiKey = "";

  if (ctxKey) {
    if (/^https?:\/\//i.test(ctxKey)) {
      effectiveEndpointUrl = ctxKey;
    } else {
      effectiveApiKey = ctxKey;
    }
  } else {
    const cfgUrl = (clubConfig.apiUrl || "").trim().replace(/^["']|["']$/g, "");
    const cfgKey = (clubConfig.apiKey || "").trim().replace(/^["']|["']$/g, "");
    const storedFallback = loadGeminiApiKey().trim().replace(/^["']|["']$/g, "");

    if (/^https?:\/\//i.test(cfgUrl)) {
      effectiveEndpointUrl = cfgUrl;
      effectiveApiKey = cfgKey && !/^https?:\/\//i.test(cfgKey) ? cfgKey : "";
    } else if (/^https?:\/\//i.test(cfgKey)) {
      effectiveEndpointUrl = cfgKey;
    } else if (cfgKey) {
      effectiveApiKey = cfgKey;
    } else if (/^https?:\/\//i.test(storedFallback)) {
      effectiveEndpointUrl = storedFallback;
    } else {
      effectiveApiKey = storedFallback;
    }
  }

  if (effectiveApiKey || effectiveEndpointUrl) {
    try {
      const activeUserDesc = currentAthlete
        ? `Speaking with: ${currentAthlete.name} (Bib ${currentAthlete.bib || "-"}, ${currentAthlete.ageGroup}, ${currentAthlete.section}${currentAthlete.titleNote ? ", " + currentAthlete.titleNote : ""})`
        : `Speaking with: Guest Athlete / Club Visitor`;

      const matchedMember = currentAthlete
        ? effectiveMembers.find(
            (m) => m.id === currentAthlete.id || m.bib === currentAthlete.bib || m.name.toLowerCase() === currentAthlete.name.toLowerCase()
          )
        : null;

      const profilePersonalStats = matchedMember
        ? (() => {
            const pbs = personalBests(memberResults(effectiveHistory, matchedMember.id));
            const pb5 = pbs.find((p) => p.distanceKm === 5);
            return `Runner Specific Background:
- 5km PB: ${pb5 ? fmtTime(pb5.ms) : "Under development"}
- Target Pace: ${fmtPace(matchedMember.targetPaceSec)}
- Active Footwear: ${matchedMember.shoes?.map((s) => `${s.model} (${s.km} km)`).join(", ") || "Standard trainers"}`;
          })()
        : "";

      const rawSystemPrompt = `You are the AI coach of Ivory Park Athletics Club (IPAC) in Midrand, South Africa. You are an AI helper for the club's real coaches, not a person.
You speak warmly, authentically, and conversationally like a dedicated, wise South African running coach.
${activeUserDesc}
${profilePersonalStats}
You know our squad deeply (${effectiveMembers.map((m) => m.name).join(", ")}).
Our squad trains on Highveld roads (1,520m elevation).
Recent squad results:
${performanceInsights.recentSessions.join("\n")}
Athlete profiles and PBs:
${performanceInsights.runnerProfiles.map((p) => `- ${p.name}: ${p.pbs.join(", ")}; Recent: ${p.recentFinish || "Active"}; Trend: ${p.paceTrend}${p.shoeWarning ? "; Warning: " + p.shoeWarning : ""}`).join("\n")}

Guidelines:
- Talk warmly like a caring running coach, but never claim to be a human or the club's real head coach; if asked, say you are an AI.
- Many athletes are children. For injury, pain, dizziness, chest pain or anything medical, tell them to stop and speak to their coach, a parent or a doctor; never diagnose.
- NEVER list out your capabilities or tools unless the user specifically asks "what can you do?".
- Maintain smooth, continuous conversational flow from previous messages in this chat.
- When the user chats casually ("I wanna talk", "hey coach", "how are you"), engage warmly, ask about their legs, breathing, training, or recovery.
- When asked about results, finishing times, pace drops, or runner progress, cite the real names, finishing times, paces, and dates accurately.
- Keep responses concise, authoritative, disciplined, encouraging, with ZERO emojis.`;

      // Privacy: Google only ever sees first name + initial, never full names of athletes (many are children).
      const systemPrompt = privacyNames(rawSystemPrompt, effectiveMembers.map((m) => m.name).concat(currentAthlete ? [currentAthlete.name] : []));

      const sanitizedContents = sanitizeTurnsForGemini(
        context.chatHistory || [],
        query,
        context.attachedImage
      );

      let candidateText: string | null = null;
      let usedModel: string = "";

      // Path A: Custom API Link / Proxy Endpoint (exclusive when configured)
      if (effectiveEndpointUrl) {
        try {
          const targetUrl =
            effectiveApiKey && !/^https?:\/\//i.test(effectiveApiKey) && !effectiveEndpointUrl.includes("key=")
              ? effectiveEndpointUrl + (effectiveEndpointUrl.includes("?") ? "&" : "?") + `key=${encodeURIComponent(effectiveApiKey)}`
              : effectiveEndpointUrl;

          const res = await fetchWithTimeout(targetUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: `${systemPrompt}\n\nSchedule Context: ${JSON.stringify(context.schedule)}` }],
              },
              contents: sanitizedContents,
              query,
            }),
          });

          if (res.ok) {
            const data = await res.json();
            const textResponse =
              geminiText(data) ||
              data.choices?.[0]?.message?.content ||
              data.text ||
              data.response ||
              data.reply ||
              data.answer ||
              data.message ||
              (typeof data === "string" ? data : "");
            if (textResponse && textResponse.trim()) {
              candidateText = textResponse.trim();
              usedModel = "Custom AI Gateway";
            } else {
              cloudErrorNotice = "Custom AI Link returned an empty response payload.";
            }
          } else {
            const errJson = await res.json().catch(() => null);
            cloudErrorNotice = `Custom Link HTTP ${res.status}: ${errJson?.error?.message || res.statusText || "Request failed"}`;
          }
        } catch (fetchErr: any) {
          cloudErrorNotice = `Custom Link Error: ${fetchErr?.message || "Failed to reach endpoint"}`;
        }
      }

      // Path B: Standard Google AI Studio Flash Models (only when no custom endpoint URL is active)
      if (!candidateText && effectiveApiKey && !effectiveEndpointUrl) {
        const modelsToTry = GEMINI_MODELS;

        for (const model of modelsToTry) {
          try {
            const modelUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
            const res = await fetchWithTimeout(modelUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-goog-api-key": effectiveApiKey },
              body: JSON.stringify({
                systemInstruction: {
                  parts: [{ text: `${systemPrompt}\n\nSchedule Context: ${JSON.stringify(context.schedule)}` }],
                },
                contents: sanitizedContents,
              }),
            });

            if (res.ok) {
              const data = await res.json();
              const textResponse = geminiText(data);
              if (textResponse && textResponse.trim()) {
                candidateText = textResponse.trim();
                usedModel = model;
                break;
              }
              const why = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason;
              cloudErrorNotice = why ? `${model} would not answer (${why})` : `${model} sent an empty answer`;
            } else if (res.status === 429 || res.status === 503) {
              cloudErrorNotice = `${model} is busy (HTTP ${res.status})`;
              await new Promise((ok) => setTimeout(ok, 700));
            } else {
              const errJson = await res.json().catch(() => null);
              const msg = errJson?.error?.message || `HTTP ${res.status}`;
              cloudErrorNotice = `${model}: ${msg}`;
              if (res.status === 400 && msg.toLowerCase().includes("api key not valid")) {
                break;
              }
            }
          } catch (fetchErr: any) {
            cloudErrorNotice = fetchErr?.message || "Network request failed";
          }
        }
      }

      if (candidateText) {
        const action = parseActionFromText(query, candidateText);
        const consumed = consumeProfileAiShare(currentAthlete);
        return {
          id: timeId,
          role: "coach",
          text: candidateText,
          action,
          timestamp,
          source: "cloud",
          modelUsed: usedModel,
          quotaShare: consumed.share,
        };
      }
    } catch (err: any) {
      cloudErrorNotice = err?.message || "Cloud request failed";
    }
  }

  // 2. High-speed local conversational engine (runs 100% offline with zero latency)
  const localRes = processLocalCoachQuery(
    query,
    context,
    timeId,
    timestamp,
    effectiveMembers,
    effectiveHistory,
    performanceInsights
  );

  return {
    ...localRes,
    source: "local",
    modelUsed: "Offline coach",
    cloudError: cloudErrorNotice,
    quotaShare: currentShare,
  };
}

