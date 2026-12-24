/**
 * CyPee v13 Adaptive Bot Defense & Human Verification helper — Ivory Park Athletics Club.
 * Evaluates client telemetry against CyPee (/api/v1/shield/bot/evaluate) with an
 * offline local fallback. Triggers Turnstile / self-hosted PoW ONLY on suspected bots (60-84).
 */

export type BotRiskTier = "TRUSTED" | "INVISIBLE_CHECK" | "INTERACTIVE_CHALLENGE" | "LOCKOUT";

export interface IvoryParkBotTelemetry {
  formFillMs?: number;
  pointerEventCount?: number;
  focusTransitions?: number;
  webdriver?: boolean;
  automationGlobals?: string[];
  untrustedEventCount?: number;
  decoyLinkClicked?: boolean;
  decoyButtonClicked?: boolean;
  honeypotValue?: string;
}

export interface IvoryParkBotVerdict {
  score: number;
  tier: BotRiskTier;
  challengeRequired: boolean;
  challengeType: "NONE" | "INVISIBLE_POW" | "TURNSTILE_OR_POW" | "BLOCKED";
  turnstileSiteKey?: string;
  powChallenge?: string;
  reasons: string[];
  source: "cypee" | "local-fallback";
}

export function evaluateIvoryParkLocalSignals(telemetry: IvoryParkBotTelemetry = {}): IvoryParkBotVerdict {
  let score = 0;
  const reasons: string[] = [];

  if (telemetry.honeypotValue && telemetry.honeypotValue.trim().length > 0) {
    score += 70;
    reasons.push("hidden_honeypot_filled");
  }
  if (typeof telemetry.formFillMs === "number" && telemetry.formFillMs >= 0 && telemetry.formFillMs < 800) {
    score += 12;
    reasons.push("form_fill_too_fast");
  }
  if (telemetry.webdriver) {
    score += 40;
    reasons.push("navigator_webdriver");
  }
  if (Array.isArray(telemetry.automationGlobals) && telemetry.automationGlobals.length > 0) {
    score += 42;
    reasons.push("automation_driver_globals");
  }
  if ((telemetry.untrustedEventCount ?? 0) > 0) {
    score += 28;
    reasons.push("untrusted_dom_events");
  }
  if (telemetry.decoyLinkClicked || telemetry.decoyButtonClicked) {
    score += 65;
    reasons.push("decoy_trap_clicked");
  }

  const capped = Math.min(100, score);
  const tier: BotRiskTier =
    capped >= 85 ? "LOCKOUT" : capped >= 60 ? "INTERACTIVE_CHALLENGE" : capped >= 30 ? "INVISIBLE_CHECK" : "TRUSTED";

  return {
    score: capped,
    tier,
    challengeRequired: tier === "INTERACTIVE_CHALLENGE" || tier === "LOCKOUT",
    challengeType: tier === "LOCKOUT" ? "BLOCKED" : tier === "INTERACTIVE_CHALLENGE" ? "TURNSTILE_OR_POW" : "NONE",
    reasons,
    source: "local-fallback",
  };
}

export async function evaluateIvoryParkBotRisk(
  path: string,
  telemetry: IvoryParkBotTelemetry = {},
  options: { cypeeUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<IvoryParkBotVerdict> {
  const local = evaluateIvoryParkLocalSignals(telemetry);
  const cypeeUrl = (options.cypeeUrl ?? "").replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl ?? (typeof fetch === "function" ? fetch : undefined);

  if (!cypeeUrl || !fetchImpl || local.tier === "LOCKOUT") return local;

  try {
    const res = await fetchImpl(`${cypeeUrl}/api/v1/shield/bot/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        appId: "ivory-park",
        path,
        method: "POST",
        website: telemetry.honeypotValue,
        clientTelemetry: telemetry,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      return {
        score: data.score,
        tier: data.tier,
        challengeRequired: Boolean(data.challengeRequired && data.tier !== "TRUSTED"),
        challengeType: data.challengeType ?? "NONE",
        turnstileSiteKey: data.turnstileSiteKey,
        powChallenge: data.powChallenge,
        reasons: (data.triggeredSignals ?? []).map((s: { key: string }) => s.key),
        source: "cypee",
      };
    }
  } catch {
    // CyPee offline: stay protected with local verdict
  }
  return local;
}
