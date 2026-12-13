# Ivory Park Athletics Club

> The current plan, rules and decisions are in [docs/PLAN.md](docs/PLAN.md).

Offline-first session timer, live relay and route planner for the club. Works without data and without personal phones.

## What it does
- **Today (runners):** join today's run by link, QR or from the list; say "I'm coming" to time trials and long runs.
- **Session (coach):** race, laps or interval reps with rest; pace groups; check in club runners (under-18s need guardian consent);
  countdown, big finish tiles or bib keypad with undo; voice and beeps you can turn down; safety alerts with emergency contacts;
  results, share-as-image (first name + initial only), CSV, next session with the same runners.
- **Runners:** profiles with personal bests, progress chart, age group, age-adjusted times (club estimate, not WMA tables),
  attendance, week streaks and badges, training plan, coach notes; club league and records.
- **Map:** street map (MapLibre + OpenFreeMap tiles, CARTO fallback, offline drawing when there is no signal; the same approach as The Gruvs' LiveMap and The Resident's VibeMap), live map of every runner sharing GPS (flags stopped or silent runners), Pass Over / Take relay, shared timing for
  several timekeepers (earliest time wins, disagreements shown); route planner with loops, Reroute, Follow roads (OpenStreetMap)
  and a "checked and safe" tick.
- **Club:** day/night and colour themes, distance shortcuts, sound settings, events, news with photos, sponsors,
  a public club page at `<server>/club`, backup and restore (combine data from two phones).

## Run it
```
npm install
npm run dev                              # client
COACH_TOKEN=choose-a-long-secret npm run server   # server on :8787 (data in data/db.json)
npm run verify                           # unit tests + type-check + build
npm run build && npx vite preview --port 4173   # then, with the server running with COACH_TOKEN=secret:
node scripts/smoke.cjs <dir>                  # full flow: relay, joining, shared timing, events, club page, backup
node scripts/session-modes-smoke.cjs <dir>    # countdown, laps, intervals, results image
node scripts/runners-smoke.cjs <dir>          # club runners, consent, league
node scripts/track-mode-smoke.cjs             # learn a track, automatic laps, board taps (about 4 min)
```
In the app: Club tab → enter the server address and (coaches only) the token.

Server environment: `COACH_TOKEN` (required for sync, guest list, notices and for opening rooms), `GEMINI_API_KEY` (AI coach), `GEMINI_MODELS`, `PORT`, `DATA_FILE`, `ALLOWED_ORIGIN`.

`COACH_TOKENS="Sipho:secret-1,Thandi:secret-2"` gives each coach their own token (at least 8 characters). To remove one coach, delete their entry and restart; the others keep working. `GET /audit` (coach only) shows which coach changed what.

**Backups:** a coach's phone sends a full copy of the club to the server a minute after changes, and to the `ipac_backups` table when a coach is signed in to Supabase. Club → Club tools → Restore from server backup puts it on a new phone. If the free server restarts and forgets its data, the coach's phone puts parent links and the backup back the next time it opens.
Browsers only allow GPS and install on HTTPS, so host the client and server behind HTTPS (a `wss://` address is used automatically).

## GPS accuracy (read this before promising anything)
Each phone GPS position is good to about 3–5 m in the open (worse between buildings), never centimetres.
`src/lib/tracker.ts` gets the most out of it: drops fixes worse than 25 m, fuses positions with the phone's
Doppler speed and heading in a Kalman filter, smooths the whole run forwards and backwards (RTS), and adds no
distance while the runner stands still. Distance is shown in whole metres.

Simulated 5 km runs (1 fix/s, independent noise of 3, 5 or 10 m): raw GPS was 1.4–10.8 km too long, the old
smoothing 0.4–0.7 km, the new tracker 6–10 m. Real GPS error drifts slowly instead of being independent each
second, so expect roughly 1% on open roads (about 10 m per km) until this is measured on real phones.
**Track mode** (Map → My run → Track): learn a standard 400 m track once from one lap of GPS; after that distance
comes from the runner's position on the oval (lane lengths per World Athletics: lane 1 400.00 m, lane 2 407.04 m,
lane 8 453.03 m), so the error stays a few metres however many laps; laps count and time themselves.
Simulated with 5 m GPS noise: 4 laps and 10 laps both within 5 m. **Boards** (Road): on a loop with measured
boards, tap as you pass each one; distance snaps to the board and splits between boards are exact.
Hand-tapped times (Laps, Intervals, boards) show tenths; a tap is good to about 0.2 s.
Centimetre accuracy needs RTK GNSS hardware with correction data (for example TrigNet); not built.

## AI coach (Gemini)
The coach chat uses Google Gemini **through the club server**, so the key never reaches phones.
1. Get a free key at https://aistudio.google.com/apikey.
2. Set `GEMINI_API_KEY` on the server (Render: Environment). Optional `GEMINI_MODELS` changes the models
   (default: `gemini-flash-latest`, then `gemini-2.5-flash`, then `gemini-2.5-flash-lite`).
3. Phones that have the server address pick it up by themselves. Nothing to paste on each phone.

The server tries the next model when one is missing, retries when Google is busy, and allows 30 questions per
phone per 10 minutes so one phone cannot use up the free quota. Google sees first name and initial only.
With no key or no signal, the built-in offline coach answers instead.

## Supabase (optional club database)
Run `ipac_schema.sql`, then `supabase/ipac_security.sql`, in the Supabase SQL editor. The security rules:
- the public can read notices, routes and training times only;
- people's data needs a signed-in coach (`ipac_profiles.role = 'coach'` for that Supabase user) or the person themselves;
- nobody can make themselves a coach; every change is written to `ipac_audit_log`;
- `select ipac_erase_athlete('<uuid>')` deletes one person everywhere (POPIA request).

Make the first coach once: Supabase → Authentication → Add user (their email), copy the user id, then run
`insert into ipac_profiles (id, name, role) values ('<user id>', 'Coach name', 'coach');`.
Coaches then sign in from Club tab → Coach sign-in with an emailed link (no password in the app).

The AI key is never stored in Supabase. Phones without a Supabase sign-in keep working from their own storage and the club server.
Nightly backup: add the repository secret `SUPABASE_DB_URL`; the "Nightly Supabase backup" workflow keeps 30 days of dumps
of the `ipac_*` tables as private workflow artifacts. Every push runs the tests and build ("Tests and build" workflow).

## Privacy and safety
- No face photos. Sign-in is a PIN or the phone's own fingerprint / face unlock (passkey); nothing biometric leaves the phone.
- The live map never shows a runner within 200 m of where they started sharing (often home).
- Under-18s need guardian consent. Club tab → Club tools has the privacy notice, delete-a-person and "Export everything".

## Club tools (Club tab; most need the coach token)
Fees (records only, WhatsApp reminders), kit and who has it, volunteer roster with open roles, monthly club challenge,
Runner of the Month (attendance, not speed), "How are your legs?" check-ins that flag sore runners, season pace by month,
sponsor numbers, printable bib sheets with QR codes. Results celebrate new personal bests.

## Known limits (be honest with athletes and coaches)
- The coach's phone holds the club's data. The free server forgets on restart and the app republishes; Supabase is optional. Use Backup or Export everything.
- Follow roads needs the routing service to be reachable (default routing.openstreetmap.de). Walk every route before using it.
- Route loops are straight-line guides from the hub, **not snapped to roads** or checked for safety. No OpenStreetMap tiles or road routing yet.
- Runner identity in a live room is chosen by the runner (practice, not secure). Only coaches (token) can open rooms.
- Notices show inside the app (refreshed every minute, or instantly while in a live room). No SMS or phone push messages.
- GPS needs the screen/app kept open on most phones. Median pace per individual is shown per km split, not yet on the dashboard.
- The coach token is stored on the coach's device. There are no user accounts.

Hosting: on a DigitalOcean droplet run `sudo bash deploy/droplet/setup.sh` (see [docs/deploy.md](docs/deploy.md)).

Plan: [docs/architecture.md](docs/architecture.md)
