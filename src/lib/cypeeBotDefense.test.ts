import { describe, expect, it } from "vitest";
import { evaluateIvoryParkBotRisk, evaluateIvoryParkLocalSignals } from "./cypeeBotDefense";

describe("Ivory Park CyPee adaptive bot defense", () => {
  it("allows fast human autofill users without triggering a challenge", () => {
    const res = evaluateIvoryParkLocalSignals({
      formFillMs: 600,
      pointerEventCount: 3,
      focusTransitions: 2,
    });
    expect(res.tier).toBe("TRUSTED");
    expect(res.challengeRequired).toBe(false);
  });

  it("challenges headless/webdriver automation and locks out honeypot bots", () => {
    const bot = evaluateIvoryParkLocalSignals({ webdriver: true, untrustedEventCount: 1 });
    expect(bot.challengeRequired).toBe(true);
    expect(bot.tier).toBe("INTERACTIVE_CHALLENGE");

    const trap = evaluateIvoryParkLocalSignals({ honeypotValue: "spam", decoyButtonClicked: true });
    expect(trap.tier).toBe("LOCKOUT");
  });

  it("delegates to central CyPee when configured and falls back cleanly when offline", async () => {
    const central = await evaluateIvoryParkBotRisk(
      "/api/ai-coach",
      { pointerEventCount: 1 },
      {
        cypeeUrl: "https://cypee.example",
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              score: 64,
              tier: "INTERACTIVE_CHALLENGE",
              challengeRequired: true,
              challengeType: "TURNSTILE_OR_POW",
              powChallenge: "salt1234567890ab|4",
              triggeredSignals: [{ key: "ai_instant_long_submission" }],
            }),
            { status: 200 },
          ),
      },
    );
    expect(central.source).toBe("cypee");
    expect(central.tier).toBe("INTERACTIVE_CHALLENGE");
    expect(central.powChallenge).toBe("salt1234567890ab|4");

    const offline = await evaluateIvoryParkBotRisk(
      "/api/ai-coach",
      { pointerEventCount: 2 },
      {
        cypeeUrl: "https://cypee.example",
        fetchImpl: async () => {
          throw new Error("offline");
        },
      },
    );
    expect(offline.source).toBe("local-fallback");
    expect(offline.tier).toBe("TRUSTED");
  });
});
