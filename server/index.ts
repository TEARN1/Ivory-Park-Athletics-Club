import { createApp } from "./app";
const port = Number(process.env.PORT ?? 8787);
if (!process.env.COACH_TOKEN && !process.env.COACH_TOKENS) console.warn("COACH_TOKEN is not set: sync, guest list and notices are disabled.");
// COACH_TOKENS="Sipho:long-secret-1,Thandi:long-secret-2" gives each coach their own token.
const coachTokens = Object.fromEntries((process.env.COACH_TOKENS ?? "").split(",").map((x) => x.split(":").map((p) => p.trim())).filter((p) => p.length === 2 && p[0] && p[1]));
createApp({ coachToken: process.env.COACH_TOKEN, coachTokens, dataFile: process.env.DATA_FILE ?? "data/db.json", allowedOrigin: process.env.ALLOWED_ORIGIN,
  geminiApiKey: process.env.GEMINI_API_KEY,
  geminiModels: process.env.GEMINI_MODELS?.split(",").map((m) => m.trim()).filter(Boolean) })
  .server.listen(port, () => console.log(`IPAC server on :${port}`));
