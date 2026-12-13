/**
 * GPS accuracy test: walk or run a distance you know (a 400 m track lap, a measured 1 km),
 * and see how far off this phone's GPS is. Results stay on the phone so coaches can compare phones.
 */
import { trackDistanceM, type TrackPoint } from "./geo";

export interface GpsTestResult { at: number; phone: string; knownM: number; measuredM: number; errorPct: number; avgAccM?: number; points: number; verdict: "good" | "ok" | "poor" }

export function scoreGpsTest(points: TrackPoint[], knownM: number, phone: string, at = Date.now()): GpsTestResult {
  const measuredM = Math.round(trackDistanceM(points));
  const errorPct = knownM > 0 ? Math.round((Math.abs(measuredM - knownM) / knownM) * 1000) / 10 : 0;
  const accs = points.map((p) => p.acc).filter((a): a is number => typeof a === "number");
  const avgAccM = accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : undefined;
  const verdict = points.length < 5 ? "poor" : errorPct <= 3 ? "good" : errorPct <= 8 ? "ok" : "poor";
  return { at, phone, knownM, measuredM, errorPct, avgAccM, points: points.length, verdict };
}

export const verdictText = (r: GpsTestResult) =>
  r.verdict === "good" ? "Good: this phone's GPS is fine for distance and pace."
    : r.verdict === "ok" ? "OK: fine for training, but use the stopwatch for official times."
    : "Poor: do not trust this phone's GPS distance. Time with the stopwatch and bibs only.";

/** A short, readable phone name from the browser's user agent (e.g. "Android 13 · SM-A045F"). */
export function phoneName(ua: string): string {
  const android = ua.match(/Android ([\d.]+);\s*([^;)]+)/);
  if (android) return `Android ${android[1]} · ${android[2].trim()}`;
  if (/iPhone/.test(ua)) return "iPhone";
  return /Windows/.test(ua) ? "Windows computer" : /Mac/.test(ua) ? "Mac" : "This device";
}

const KEY = "ipac-gps-tests";
export const loadGpsTests = (): GpsTestResult[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };
export const saveGpsTest = (r: GpsTestResult) => { try { localStorage.setItem(KEY, JSON.stringify([r, ...loadGpsTests()].slice(0, 20))); } catch { /* full */ } };
