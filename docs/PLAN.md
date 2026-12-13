# IPAC app: the plan

This is the single plan for the Ivory Park Athletics Club app. Read it before changing anything, and update it in the same commit as the change. If code and this plan disagree, fix one of them.

Last updated: 2026-12-13

## 1. What the app is for
Run a small township running club from cheap Android phones, with little or no mobile data:
- **Coaches** time sessions (race, laps, intervals), keep the club list, and share results.
- **Athletes** check in, see their bib and results, and get training help.
- **Parents** see their own child's results through a private link.

If a feature does not help one of these three on a Saturday morning at the track, it waits.

## 2. Rules every change must follow
1. **Race day first.** Check-in, start, finish and results must stay simple and fast. Extras go behind "More".
2. **Works offline.** Timing never needs internet. The server and Supabase only add sharing and backup.
3. **No made-up data.** Never show invented athletes, results, check-ins, calls or numbers as if real. Examples must be labelled as examples. (The six invented athletes are listed in `src/lib/coachDemoData.ts` as `INVENTED_ATHLETES`.)
4. **Honest AI.** The AI coach says it is an AI, never claims to be a real person (not Coach Siyavuya), and sends injury or medical questions to a coach, parent or doctor.
5. **Children's privacy (POPIA).** First name and initial in anything shared. Parent consent for under-18s. Live GPS hidden near home (200 m). A member can be deleted completely.
6. **Security.** PIN always required, stored only as a hash. Coach tokens per coach, never in the app code. No API keys in the app; Gemini goes through the server. Never render HTML that arrived in a message.
7. **Plain words.** Labels a tired coach understands at 6 am. No jargon ("AMOLED", "Autonomous", "Ecosystem").
8. **Cheap phones.** Tap targets at least 40 px, works at 360 px wide, small first download.
9. **Prove it.** `npm run verify` passes (tests, types, build) and the change is checked in the browser before it is pushed.

## 3. Decisions (do not undo without asking the owner)
| Date | Decision |
|---|---|
| 2026-12 | No language versions (isiZulu, Sepedi). Owner removed it. |
| 2026-12 | Athlete sign-in needs a PIN; the first sign-in on a phone sets it. Built-in PINs removed (they were public). |
| 2026-12 | Face scan removed; fingerprint uses the phone's own passkey only. |
| 2026-12 | Team calls are not built. The Team tab offers camera/mic tests only; real calls go through WhatsApp. |
| 2026-12 | The authentic IPAC squad stays built in; invented placeholder athletes are never shown. |
| 2026-12 | Simple mode exists for new coaches (Today, Session, Runners, Club only). |
| earlier | No payments in the app. |

## 4. Where things stand
Built and tested (279 automated tests, browser checks): timing (race, laps, intervals, handicap starts, bib scan and keypad), club list, results and PBs, league, parent links, fees/kit/volunteers/injury checks, printable bibs, live rooms with privacy zone, routes and map, AI coach (Gemini through the server, offline coach fallback), backups to server and Supabase, per-coach tokens with a change log, first-time checklist, simple mode.

Not yet proven:
- The calendar wake-up on Android and iPhone calendars.
- Never used at a real track session.
- GPS accuracy on real phones in Ivory Park.
- Live Gemini, Supabase sign-in and rules (need the owner's keys and project).
- Camera QR scanning on a real phone.

## 4b. Safety tools (built 2026-12-13, answer the weaknesses and threats review)
- **Club health check** (Club tools, top): backups, parent consent, birth years, emergency contacts, unchecked routes, server and token, Gemini key, Supabase coach sign-in, battery. Red first, each with what to do. Logic in `src/lib/clubHealth.ts`.
- **Practice run** (Session, tick before start): times never saved to results, PBs or the league. Use it for the mock Saturday.
- **GPS accuracy test** (Map → Demo & GPS test): walk a known 400 m / 1 km / 5 km, see how far off each phone is.
- **Low battery warning** on the timing screen below 30%.
- Still needs people, not code: owner setup on Render and Supabase, a separate Supabase project, a POPIA information officer, walking routes, a second developer with access.

## 5. Next steps, in order
1. **Owner setup:** set `COACH_TOKEN(S)` and `GEMINI_API_KEY` on Render; run `supabase/ipac_security.sql`; merge PR #1.
2. **Mock Saturday:** tick Practice run, time 5 to 10 people with two phones, run the GPS test on each phone, and clear the health check; write down every confusing moment here under "Findings".
3. **Fix the findings** from the mock session before adding anything new.
4. **Real session** with the club; check GPS on 3 different phones.
5. **Only then** consider new features from `docs/backlog.md`.

## 6. Findings from testing
(Add one line per problem found: date, screen, what happened, fixed in which commit.)
- 2026-12-13 · Bottom bar · Empty space with 4 tabs · fixed 74fba8c
- 2026-12-13 · Today card · "Biometrics Active" always shown; unclear how to check in · fixed 74fba8c
- 2026-12-13 · Map · Style buttons, GPS prompt, Export/Expand and live stats covered each other on phones; Find covered the credits · fixed (one wrapping top bar)
- 2026-12-13 · Team tab alarm · Promised to ring "with zero data" but only rings while the app is open · now says so, plus "Add to my phone's calendar" which rings with the app closed
- 2026-12-13 · Team tab · "Dispatch Alarm to Squad" only played a sound on the coach's phone and marked everyone as seen · now "Send wake-up reminder to squad" shares a calendar file; athletes add it and their own phone rings. Table says the coach fills it in
- 2026-12-13 · Map · A moving dot ran along routes and looked like your own GPS position · removed

## 7. How to keep this plan alive
- Every change: does it follow section 2? If it changes a decision in section 3, ask the owner first.
- After a change: update section 4 or 6, and the date at the top.
- New ideas go to `docs/backlog.md`, not straight into code.
