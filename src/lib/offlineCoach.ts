/** Offline coach: answers without internet or an AI key. Split out of geminiCoach.ts to keep files small. */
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
import { CoachAction, CoachStructuredReport, CoachMessage, SquadPerformanceInsight, executeCoachAction, generateGpxString } from "./geminiCoach";
import { DEFAULT_IPAC_MEMBERS, DEFAULT_IPAC_HISTORY, getEffectiveMembers, getEffectiveHistory, INVENTED_ATHLETES } from "./coachDemoData";

function rawLocalCoachQuery(
  query: string,
  context: {
    members?: Member[];
    history?: Session[];
    schedule: ClubScheduleDay[];
    roleMode: "coach" | "athlete";
    apiKey?: string;
    athlete?: AthleteProfile | null;
    chatHistory?: CoachMessage[];
  },
  timeId: string,
  timestamp: string,
  effectiveMembers: Member[],
  effectiveHistory: Session[],
  performanceInsights: SquadPerformanceInsight
): CoachMessage {
  const q = query.trim().toLowerCase();

  // Diagnostics and readiness checks
  if (
    q === "test" ||
    q === "testing" ||
    q.includes("is this working") ||
    q.includes("does this work") ||
    q.includes("are you working") ||
    q.includes("can you hear me") ||
    q.includes("are you there")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: "Yes, loud and clear! The coaching channel is fully active and listening. We are ready to talk running, check past results, review training times, or set up the squad for our next session on Freedom Drive.",
      timestamp,
    };
  }

  if (
    q === "who are you" ||
    q.includes("who are you") ||
    q.includes("what are you") ||
    q.includes("what is your role")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: "I am the AI coach for Ivory Park Athletics Club in Midrand: a computer helper, not a person. I help you and our squad track training times, manage Highveld routes, analyze pace drops and PBs, triage injuries, and schedule club sessions. I run either connected live to Google Gemini Flash or via our high-speed local Highveld intelligence engine.",
      timestamp,
    };
  }

  if (
    q === "help" ||
    q.includes("what can you do") ||
    q.includes("what can i ask") ||
    q.includes("features") ||
    q.includes("list commands")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: "Here is what I can do for you and the squad:\n- Analyze recent finishing times, pace drops, and runner PBs.\n- Set morning wake-up alarms for squad sessions at 05:00.\n- Generate 15km perimeter routes with elevation profiles and GPX downloads.\n- Run cadence metronome (180 SPM) and shoe tread wear scans.\n- Predict Soweto and Comrades marathon times from your 5km PB.\n- Triage injuries like shin splints and calculate Highveld heat pace adjustments.\n- Form 4x400m senior relay squads and reserve transport seats for away races.\nYou can also chat freely with me about any training, recovery, or running question!",
      timestamp,
    };
  }

  if (
    q.includes("not working") ||
    q.includes("broken") ||
    q.includes("fix yourself") ||
    q.includes("doesnt work") ||
    q.includes("doesn't work") ||
    q.includes("seem to work") ||
    (q.includes("not") && q.includes("work"))
  ) {
    return {
      id: timeId,
      role: "coach",
      text: "I am right here and ready to coach! If you are using Google Cloud AI, make sure your Gemini API key is saved and verified in the API Key drawer above. If you are offline or have no key, I operate seamlessly using the built-in local Highveld coaching engine.",
      timestamp,
    };
  }

  // 0. Personal Athlete Profile Queries (Private Athlete Mode)
  if (
    context.athlete &&
    (q.includes("my personal best") ||
      q.includes("my pb") ||
      q.includes("my shoe") ||
      q.includes("my footwear") ||
      q.includes("my gear") ||
      q.includes("my training") ||
      q.includes("my profile") ||
      q.includes("my pace") ||
      q.includes("my time") ||
      q.includes("my result") ||
      q.includes("my stat") ||
      q.includes("how am i doing") ||
      q.includes("who am i") ||
      (q.includes("personal best") && !q.includes("squad") && !q.includes("team")) ||
      (q.includes("pb") && (q.includes("what is") || q.includes("what are")) && !q.includes("squad")))
  ) {
    const a = context.athlete;
    const pbDetails = [
      a.best5k && `5km PB: ${a.best5k}`,
      a.best10k && `10km PB: ${a.best10k}`,
      a.targetPace && `Target Pace: ${a.targetPace}`,
    ]
      .filter(Boolean)
      .join(" | ");

    const shoeDetails = a.shoeModel ? `${a.shoeModel} (${a.shoeKm || 0} km logged)` : "Standard trainers";

    return {
      id: timeId,
      role: "coach",
      text: `Sanibonani ${a.name}! Reviewing your private athlete file (Bib ${a.bib || "-"} • ${a.section}):\n\n- Division: ${a.ageGroup}\n- Personal Bests: ${pbDetails || "Consistent training"}\n- Current Footwear: ${shoeDetails}\n\nYour training sessions and private coach chats are saved to your profile and synced with The Resident & The Gruvs unified club database. Keep your stride smooth on our Highveld roads!`,
      timestamp,
    };
  }

  // 0-Guest. Personal Profile Queries when not signed in
  if (
    !context.athlete &&
    !(q.includes("scan") || q.includes("tread") || q.includes("wear") || q.includes("inspect")) &&
    (q.includes("my personal best") ||
      q.includes("my pb") ||
      q.includes("my shoe") ||
      q.includes("my footwear") ||
      q.includes("my gear") ||
      q.includes("my training") ||
      q.includes("my profile") ||
      q.includes("my pace") ||
      q.includes("my time") ||
      q.includes("my result") ||
      q.includes("my stat") ||
      q.includes("how am i doing") ||
      q.includes("who am i"))
  ) {
    return {
      id: timeId,
      role: "coach",
      text: "You are currently chatting in Guest Mode, so your personal profile file is not linked yet. Tap 'Sign In' in the top Profile pill or header above to unlock your personal bests, shoe mileage tracker, and private chat history — or share your recent 5km time right here and I can predict your race paces immediately!",
      timestamp,
    };
  }

  // 0A. Biometric Athlete Identification Queries
  if (
    q.includes("biometric") ||
    q.includes("fingerprint") ||
    q.includes("face id") ||
    q.includes("face recognition") ||
    q.includes("identify athlete") ||
    q.includes("passkey")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: `Ivory Park Athletics Club supports biometric athlete identification across the app:\n\n1. 1-Touch Sign In: Tap the Profile pill in the top header and choose "Touch Fingerprint / Face" to verify your identity instantly via hardware WebAuthn passkeys with zero PIN entry.\n2. Start-Line Biometric Check-In: On the Today tab, tap "Fingerprint check-in" to enter today's training run with your fingerprint.\n3. Finish Line Biometric Tap: In Run, timekeepers can tap "Biometric Finish" to log finish times automatically.\n4. Privacy: your fingerprint or face never leaves your phone. The club does not take or keep face photos. No fingerprint reader? Use your PIN.`,
      timestamp,
    };
  }

  // 0B. Ivory Park AC Real Club Leadership & Historical Results Queries

  // Coach Siyavuya Thomas ("The Original Coach")
  if (q.includes("siyavuya") || q.includes("original coach")) {
    return {
      id: timeId,
      role: "coach",
      text: `Siyavuya Thomas is The Original Coach and Founder of Ivory Park Athletics Club (IPAC). Coach Siyavuya established our squad's foundational discipline, training philosophies, and Highveld road development from the start line.`,
      timestamp,
    };
  }

  // Asemahle Nkwali ("Me, The IT of the team")
  if (q.includes("asemahle") || q.includes("nkwali") || q.includes("it of the team") || q.includes("the it") || q.includes("team it")) {
    return {
      id: timeId,
      role: "coach",
      text: `Asemahle Nkwali is our Team IT Lead and active runner (Bib 4). On Monday's 09/11/2026 course, Asemahle placed 3rd in the 4km with a time of 19:12 (pace 4:48/km). He has also contributed R550 toward the club's transport and subs fund.`,
      timestamp,
    };
  }

  // Timekeeper Lympson Maifo
  if (q.includes("lympson") || q.includes("timekeeper") || q.includes("time keeper")) {
    return {
      id: timeId,
      role: "coach",
      text: `Lympson Maifo is Ivory Park Athletics Club's official Timekeeper and a competitive runner (Bib 7). He officiated the Monday 09/11/2026 course and recorded a strong 5km road time of 20:42 (pace 4:08/km).`,
      timestamp,
    };
  }

  // Monday Course Results 09/11/2026 (4km & 6km)
  if (
    q.includes("monday") ||
    q.includes("09/11") ||
    q.includes("9/11") ||
    (q.includes("course") && (q.includes("results") || q.includes("times") || q.includes("4km") || q.includes("6km")))
  ) {
    return {
      id: timeId,
      role: "coach",
      text: `Monday Course Results (09/11/2026) - Official Timekeeper: Lympson Maifo:\n\n4km Course:\n1. Neo Mafa: 15:04 (Pace 3:46/km)\n2. Kingsley Mogadime: 18:01 (Pace 4:30/km)\n3. Asemahle Nkwali: 19:12 (Pace 4:48/km)\n4. Seopela Mokiri: 21:42 (Pace 5:25/km)\n\n6km Course:\n1. Oscar Notshweleka: 22:21 (Pace 3:43/km)\n\nExcellent effort across the squad on the township course!`,
      timestamp,
    };
  }

  // Club Contributions / Subs / Transport Money (R200, R550)
  if (
    q.includes("contribution") ||
    q.includes("subs") ||
    q.includes("funds") ||
    q.includes("fees") ||
    q.includes("money") ||
    q.includes("r200") ||
    q.includes("r550") ||
    q.includes("phasha") ||
    q.includes("chaba") ||
    q.includes("maphoru") ||
    q.includes("kganyago")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: `Ivory Park Athletics Club - Transport & Member Contributions Ledger:\n\n1. Joseph Phasha: R200\n2. Mpho Chaba: R200\n3. Evidence Maphoru: R200\n4. Asemahle Nkwali: R550 (Team IT Lead)\n5. Wendy Kganyago: R200\n\nTotal Collected: R1,350 dedicated to squad minibus transport, race entries, and logistics.`,
      timestamp,
    };
  }

  // 5km Squad Time Trial (Sam Matlou 22:20)
  if (
    q.includes("time trial") ||
    q.includes("sam matlou") ||
    q.includes("matlou") ||
    q.includes("msibi") ||
    q.includes("siyabanga") ||
    q.includes("gift molefe") ||
    q.includes("khutso")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: `5km Squad Time Trial Standings:\n1. Sam Matlou: 22:20 (Pace 4:28/km)\n2. Sibusiso Msibi: 22:21 (Pace 4:28/km)\n3. Neo Mafa: 22:48 (Pace 4:33/km)\n4. Siyabanga Ndaba: 23:26 (Pace 4:41/km)\n5. Gift Molefe: 24:09 (Pace 4:49/km)\n6. Khutso Masekwameng: 26:58 (Pace 5:23/km)`,
      timestamp,
    };
  }

  // 5km Road Race Championship (George Mmonwa 18:21)
  if (
    !q.includes("predict") &&
    (q.includes("george") ||
      q.includes("mmonwa") ||
      q.includes("18:21") ||
      q.includes("sibusekile") ||
      q.includes("bennet") ||
      q.includes("jan diale") ||
      q.includes("somara") ||
      (q.includes("5km") &&
        (q.includes("championship") ||
          q.includes("champion") ||
          q.includes("road race") ||
          q.includes("who won") ||
          q.includes("winner") ||
          q.includes("standing") ||
          q.includes("leaderboard"))) ||
      (q.includes("who won") && (q.includes("5k") || q.includes("race") || q.includes("championship"))) ||
      (q.includes("road race") && (q.includes("5k") || q.includes("result") || q.includes("who won"))))
  ) {
    return {
      id: timeId,
      role: "coach",
      text: `5km Road Race Championship Leaderboard:\n1. George Mmonwa: 18:21 (Pace 3:40/km) - Club Champion\n2. Sibusekile Skhosana: 18:35 (Pace 3:43/km)\n3. Bennet Molefe: 18:37 (Pace 3:43/km)\n4. Jan Diale: 18:52 (Pace 3:46/km)\n5. Somara Mashamaite: 19:00 (Pace 3:48/km)\n6. Phogole: 19:56 (Pace 3:59/km)\n7. Lympson Maifo: 20:42 (Pace 4:08/km)\n8. Moseamedi Norman: 23:52\n9. Amelia Masola: 24:41\n10. Floyd Mudau: 24:42\n11. Johannes Maifo: 28:41\n12. Ezekiel Tshabalala: 30:13\n13. Kingsley Mogadime: 32:22\n14. Dee Sekgomane: 32:46\n15. John Moshoeshoe: 33:02`,
      timestamp,
    };
  }

  // Other Registered Club Members
  if (
    q.includes("donald") ||
    q.includes("mathipa") ||
    q.includes("sam motaung") ||
    q.includes("motaung") ||
    q.includes("koloi") ||
    q.includes("kanyane") ||
    q.includes("mmanoko") ||
    q.includes("mokobodi") ||
    q.includes("rosemary") ||
    q.includes("rakgalakane") ||
    q.includes("wilson") ||
    q.includes("moloto") ||
    q.includes("ruphat") ||
    q.includes("rapholo")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: `That is one of our dedicated Ivory Park Athletics Club squad members! They train consistently with our team across Freedom Drive, Swazi Inn, and Rabie Ridge routes, supporting club initiatives and representing IPAC with pride.`,
      timestamp,
    };
  }

  // Oscar Notshweleka (6km in 22:21)
  if (q.includes("oscar") || q.includes("notshweleka")) {
    return {
      id: timeId,
      role: "coach",
      text: `Oscar Notshweleka took 1st place in Monday's 09/11/2026 6km course, crossing the line in 22:21 (pace 3:43/km). A decisive victory on the Highveld!`,
      timestamp,
    };
  }

  // A. Explicit Action Commands
  if (q.includes("alarm") || (q.includes("set") && (q.includes("5:00") || q.includes("4:30") || q.includes("wake")))) {
    const timeMatch = query.match(/(\d{1,2}:\d{2})/);
    let alarmTime = "05:00";
    if (timeMatch) {
      const [h, m] = timeMatch[1].split(":");
      alarmTime = `${h.padStart(2, "0")}:${m}`;
    }
    const action: CoachAction = {
      type: "set_alarm",
      payload: {
        time: alarmTime,
        title: q.includes("long run") ? "Saturday 21.1km Long Run" : "Morning Training Session",
        meetupPoint: "Freedom Drive Hub",
        distanceKm: q.includes("21") ? 21.1 : 5.0,
      },
      description: `Set wake-up alarm for all athletes at ${alarmTime}`,
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: `Understood, Coach. I have set the team wake-up alarm for ${alarmTime} at Freedom Drive Hub. It will sound on athletes' phones offline.`,
      action,
      timestamp,
    };
  }

  if (q.includes("qr") || (q.includes("code") && q.includes("join"))) {
    const distMatch = query.match(/(\d+(\.\d+)?)\s*(km|k)/i);
    const dist = distMatch ? parseFloat(distMatch[1]) : 5.0;
    const action: CoachAction = {
      type: "generate_qr",
      payload: { distanceKm: dist },
      description: `Generate Join QR Code for ${dist} km training`,
    };
    const res = executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: `Join QR code generated for ${dist} km. Display this to athletes on the start line to record their bibs.`,
      action: { ...action, payload: { ...action.payload, svg: res.data.svg, joinUrl: res.data.joinUrl } },
      timestamp,
    };
  }

  if (q.includes("resident") || q.includes("grooves") || (q.includes("post") && (q.includes("notice") || q.includes("bulletin")))) {
    const colonIdx = query.indexOf(":");
    let noticeText = colonIdx >= 0 ? query.substring(colonIdx + 1).trim() : "";
    if (!noticeText) {
      noticeText = query
        .replace(/^(post|announce|broadcast)\s+(a\s+)?(notice|update|message)?\s*(to|on)?\s*(the\s+resident(\s+and|\s*&)?\s*(the\s+)?grooves)?/i, "")
        .replace(/^(to|on)\s*(the\s+resident(\s+and|\s*&)?\s*(the\s+)?grooves)/i, "")
        .trim();
    }
    if (!noticeText) {
      noticeText = "Morning endurance run starts 05:00 sharp from Freedom Drive Hub.";
    }
    const action: CoachAction = {
      type: "post_community_notice",
      payload: {
        channel: "The Resident & The Grooves",
        text: `Official Notice: ${noticeText}`,
      },
      description: "Broadcast community notice to The Resident & The Grooves",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: `Notice posted to The Resident and The Grooves community feed: "${action.payload.text}".`,
      action,
      timestamp,
    };
  }

  if ((q.includes("seat") || q.includes("reserve") || (q.includes("attending") && !q.includes("?"))) && !q.includes("manifest")) {
    const action: CoachAction = {
      type: "reserve_seat",
      payload: {
        athleteName: context.roleMode === "coach" ? "Sibusiso Molefe" : "You (Athlete)",
        vehicle: "Coach Van 1 (14 seats)",
      },
      description: "Reserve transport seat and confirm attendance",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: `Your seat has been reserved in Coach Van 1 and attendance is marked as confirmed. We depart promptly at 05:15.`,
      action,
      timestamp,
    };
  }

  if (q.includes("schedule") && (q.includes("saturday") || q.includes("21") || q.includes("long run"))) {
    const action: CoachAction = {
      type: "schedule_activity",
      payload: {
        day: "Saturday",
        title: "Saturday 21.1km Long Run",
        time: "05:00",
        distanceKm: 21.1,
        meetupPoint: "Freedom Drive Hub",
        notes: "Long run corridor via Ext 2, Rabie Ridge, and Freedom Drive.",
      },
      description: "Schedule Saturday 21.1km Long Run at 05:00",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Saturday Long Run is confirmed on the club schedule: 21.1 km starting at 05:00 from Freedom Drive Hub.",
      action,
      timestamp,
    };
  }

  // B. Results, Finishing Times & Past Performance Analysis
  if (
    !q.includes("predict") &&
    !q.includes("prediction") &&
    (q.includes("result") ||
      q.includes("finishing time") ||
      q.includes("past data") ||
      q.includes("past time") ||
      q.includes("how did we do") ||
      q.includes("how did i do") ||
      (q.includes("time") && (q.includes("5k") || q.includes("10k") || q.includes("squad") || q.includes("recent"))))
  ) {
    const sessText = performanceInsights.recentSessions.join("\n- ");
    const pbText = performanceInsights.runnerProfiles
      .map((p) => `${p.name}: ${p.pbs.join(", ") || "Consistent training"}`)
      .join("\n- ");

    const report: CoachStructuredReport = {
      title: "Squad Finishing Times & Past Performance",
      subtitle: "Highveld Road Sessions - Freedom Drive & Township Corridors",
      type: "results",
      items: [
        {
          name: "Sipho Dlamini",
          bib: "12",
          distanceKm: 5.0,
          timeStr: "19:35",
          paceStr: "3:55/km",
          status: "pb",
          statusLabel: "NEW 5KM PB (-7s)",
          details: "Negative split (9:48 / 9:47). Strong closing kick.",
          shoeInfo: "Nike Zoom Rival (280 km)",
        },
        {
          name: "Thandi Mokoena",
          bib: "11",
          distanceKm: 5.0,
          timeStr: "22:15",
          paceStr: "4:27/km",
          status: "pb",
          statusLabel: "NEW 5KM PB (-15s)",
          details: "Breakthrough speed acceleration on Freedom Drive.",
          shoeInfo: "Asics Novablast 3 (310 km)",
        },
        {
          name: "Sibusiso Molefe",
          bib: "10",
          distanceKm: 5.0,
          timeStr: "18:48",
          paceStr: "3:45/km",
          status: "steady",
          statusLabel: "1ST PLACE (PACE LEADER)",
          details: "Even kilometer splits with high cadence.",
          shoeInfo: "Nike Pegasus 40 (420 km)",
        },
        {
          name: "Katlego Dlamini",
          bib: "15",
          distanceKm: 5.0,
          timeStr: "20:20",
          paceStr: "4:04/km",
          status: "steady",
          statusLabel: "STEADY (4:04/KM)",
          details: "Consistent aerobic maintenance.",
          shoeInfo: "Saucony Triumph (510 km)",
        },
        {
          name: "Thabo Mokoena",
          bib: "24",
          distanceKm: 10.0,
          timeStr: "45:15",
          paceStr: "4:31/km",
          status: "drop",
          statusLabel: "PACE DROP (+33s/km)",
          details: "First 5km at 4:15/km, faded to 4:48/km on Rabie Ridge hill.",
          shoeInfo: "Puma Velocity Nitro (685 km - foam compressed)",
        },
        {
          name: "Lerato Khumalo",
          bib: "18",
          distanceKm: 5.0,
          timeStr: "25:10",
          paceStr: "5:02/km",
          status: "steady",
          statusLabel: "STEADY ENDURANCE",
          details: "Reliable veteran pace baseline.",
          shoeInfo: "Brooks Ghost 15 (490 km)",
        },
      ],
      summaryNote: "Sipho Dlamini and Thandi Mokoena achieved personal bests on the latest 5km run.",
    };

    return {
      id: timeId,
      role: "coach",
      text: `Here is the verified finishing data from our recent sessions:\n\nRecent Sessions:\n- ${sessText}\n\nSquad Personal Bests:\n- ${pbText}\n\nSipho Dlamini and Thandi Mokoena both clocked personal bests on the latest 5km run. Review the detailed runner performance cards below:`,
      report,
      timestamp,
    };
  }

  // C. Pace Drop, Fatigue & Form Regression Analysis
  if (
    q.includes("pace drop") ||
    q.includes("dropped") ||
    q.includes("drop") ||
    q.includes("fade") ||
    q.includes("fading") ||
    q.includes("slow down") ||
    q.includes("tired") ||
    q.includes("fatigue")
  ) {
    const report: CoachStructuredReport = {
      title: "Pace Drop & Highveld Fatigue Analysis",
      subtitle: "Segment Splits, Grade Reaction & Shoe Wear",
      type: "pace_drop",
      items: [
        {
          name: "Thabo Mokoena",
          bib: "24",
          distanceKm: 10.0,
          timeStr: "45:15",
          paceStr: "4:31/km",
          status: "drop",
          statusLabel: "CRITICAL PACE DROP (+33s/km)",
          details: "Split: First 5km 4:15/km -> Second 5km collapsed to 4:48/km on Rabie Ridge hill.",
          shoeInfo: "Puma Velocity Nitro: 685 km logged. EVA foam compressed, excessive road impact.",
        },
        {
          name: "Sipho Dlamini",
          bib: "12",
          distanceKm: 5.0,
          timeStr: "19:35",
          paceStr: "3:55/km",
          status: "pb",
          statusLabel: "NEGATIVE SPLIT (NO FADE)",
          details: "First 2.5km in 9:48, second 2.5km in 9:47. Zero pace fade.",
          shoeInfo: "Nike Zoom Rival: 280 km - responsive cushion.",
        },
        {
          name: "Thandi Mokoena",
          bib: "11",
          distanceKm: 5.0,
          timeStr: "22:15",
          paceStr: "4:27/km",
          status: "pb",
          statusLabel: "FAST CLOSING SPLIT",
          details: "Final kilometer accelerated from 4:32/km to 4:18/km.",
          shoeInfo: "Asics Novablast 3: 310 km - high bounce.",
        },
        {
          name: "Sibusiso Molefe",
          bib: "10",
          distanceKm: 10.0,
          timeStr: "39:20",
          paceStr: "3:56/km",
          status: "steady",
          statusLabel: "UNIFORM CADENCE",
          details: "Even kilometer pacing with +/- 3s tolerance.",
          shoeInfo: "Nike Pegasus 40: 420 km - good condition.",
        },
      ],
      summaryNote: "Action recommendation: Keep Thabo in the 4:40/km pace group and retire his 685km shoes before knee strain escalates.",
    };

    return {
      id: timeId,
      role: "coach",
      text: `Reviewing our split files and recent pace drop patterns:\n\n1. Thabo Mokoena (Bib 24): Showed the most noticeable pace fade during Saturday's 10km run. He opened through Swazi Inn at 4:15/km, but dropped to 4:48/km on the Rabie Ridge ascent, losing 33 seconds per km in the second half to finish in 45:15. His Puma Velocity Nitro shoes have logged 685 km of foam compression, contributing to leg fatigue.\n\n2. Sipho Dlamini (Bib 12): Maintained textbook pacing across his 5km time trial (first 2.5km in 9:48, second 2.5km in 9:47), executing a negative split for a new 19:35 PB.\n\n3. Thandi Mokoena (Bib 11): Improved her closing kick on Freedom Drive, finishing in 22:15 (4:27/km), 15 seconds faster than last week.\n\nFor Thabo, I recommend keeping him in the 4:40/km group for Wednesday and retiring those worn shoes before knee strain develops. Check the visual pace drop breakdown below:`,
      report,
      timestamp,
    };
  }

  // D. Specific Runner Inquiries
  if (q.includes("sipho") && !q.includes("relay") && !q.includes("predict")) {
    return {
      id: timeId,
      role: "coach",
      text: `Sipho Dlamini is in fantastic form. On November 17th, he ran a new 5km Personal Best of 19:35 (pace 3:55/km), taking 2nd place behind Sibusiso. His 10km PB stands at 41:10 from the November 13th Highveld run. His training consistency and split discipline are exemplary.`,
      timestamp,
    };
  }

  if (q.includes("thandi") && !q.includes("relay")) {
    return {
      id: timeId,
      role: "coach",
      text: `Thandi Mokoena is making serious strides. She clocked a new 5km PB of 22:15 (pace 4:27/km) on November 17th, cutting 15 seconds off her November 10th time of 22:30. Her 10km PB is 46:15. Her Asics Novablast shoes are healthy at 310 km.`,
      timestamp,
    };
  }

  if (q.includes("thabo") && !q.includes("drop")) {
    return {
      id: timeId,
      role: "coach",
      text: `Thabo Mokoena clocked 21:05 (4:13/km) on the 5km, but struggled on the Saturday 10km run, fading to 45:15 (4:31/km) on the Rabie Ridge incline. His Puma Velocity shoes have 685 km logged, which is well past the 650 km cushion limit. We need to monitor his recovery.`,
      timestamp,
    };
  }

  if (q.includes("sibusiso") && !q.includes("relay")) {
    return {
      id: timeId,
      role: "coach",
      text: `Sibusiso Molefe remains our squad pacesetter. He took 1st place in the November 17th 5km in 18:48 (3:45/km), and won the Saturday 10km in 39:20 (3:56/km). He is leading the Saturday morning endurance pack from Freedom Drive.`,
      timestamp,
    };
  }

  // Feature 14: Cadence Metronome Generator (170-195 SPM)
  if (q.includes("metronome") || q.includes("cadence") || q.includes("spm") || q.includes("stride rate")) {
    const action: CoachAction = {
      type: "cadence_metronome",
      payload: {
        defaultSpm: 180,
        minSpm: 160,
        maxSpm: 195,
        targetStrideLength: "1.08m at 4:30/km",
        benefits: "Running at 180 SPM cuts ground contact time and minimizes patellofemoral knee impact by 20%.",
      },
      description: "Activate rhythmic audio cadence metronome (180 SPM)",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Cadence Metronome initialized. Optimal cadence for Highveld road running is 175 - 185 SPM. Use the live interactive slider and start button below to lock in your stride turnover.",
      action,
      timestamp,
    };
  }

  // Feature 2: Multimodal Shoe & Tread Wear Photo Scanner
  if (
    ((q.includes("shoe") || q.includes("outsole") || q.includes("tread")) &&
      (q.includes("scan") || q.includes("photo") || q.includes("creasing") || q.includes("wear"))) ||
    q.includes("scanner")
  ) {
    const action: CoachAction = {
      type: "shoe_scan",
      payload: {
        shoeModel: "Puma Velocity Nitro",
        kmLogged: 685,
        thresholdKm: 700,
        outsoleWear: "Heavy lateral heel erosion (4.2mm worn down)",
        midsoleCompression: "Severe longitudinal creasing along EVA layer",
        pronationType: "Mild Overpronation detected",
        injuryRisk: "High",
        riskWarning: "Excessive ground impact transmitted directly to Achilles and tibia on hard tarmac.",
        recommendation: "Retire shoe from road tempo sessions immediately. Suitable for slow recovery walks only.",
      },
      description: "Analyze shoe outsole wear and midsole compression",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Shoe wear inspection guide (example card, not a scan of your shoes). Most road shoes need replacing after 600 to 800 km, or sooner if the heel foam is creased or the outsole is worn through. Compare your shoes with the example below:",
      action,
      timestamp,
    };
  }

  // Feature 3: Real-Time Highveld Altitude & Weather Pace Adjuster
  if (
    q.includes("weather") ||
    q.includes("temperature") ||
    (q.includes("heat") && q.includes("pace")) ||
    (q.includes("adjust") && q.includes("pace"))
  ) {
    const action: CoachAction = {
      type: "weather_pace",
      payload: {
        tempC: 28,
        humidityPct: 35,
        altitudeM: 1520,
        basePace: "5:00/km",
        adjustedPace: "5:16/km",
        differenceSec: 16,
        heatIndexLevel: "Moderate Thermal Load",
        hydrationTarget: "150ml electrolyte fluid every 20 minutes",
        optimalWindow: "Before 06:30 or after 17:30 to avoid midday Highveld UV radiation",
      },
      description: "Calculate Highveld temperature and altitude pacing adjustment",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Highveld environmental pacing calibration: With dry 28°C heat at 1,520m elevation, an aerobic 5:00/km pace requires +16 seconds/km adjustment to prevent thermal exhaustion. See your adjusted pace card below:",
      action,
      timestamp,
    };
  }

  // Feature 4: Turn-by-Turn Highveld Route & GPX Generator
  if (
    (q.includes("gpx") || q.includes("route")) &&
    (q.includes("generate") || q.includes("create") || q.includes("build") || q.includes("15") || q.includes("download") || q.includes("perimeter"))
  ) {
    const waypoints = [
      { name: "Freedom Drive Hub (Start)", km: 0.0, elevationM: 1510 },
      { name: "Extension 2 Undulating Corridor", km: 4.2, elevationM: 1528 },
      { name: "Rabie Ridge Summit Ascent", km: 8.5, elevationM: 1554 },
      { name: "Swazi Inn Rolling Flats", km: 11.8, elevationM: 1520 },
      { name: "Kaalfontein Link & Finish", km: 15.0, elevationM: 1512 },
    ];
    const routeName = "Ivory Park Highveld 15km Perimeter Challenge";
    const gpxData = generateGpxString(routeName, waypoints);
    const action: CoachAction = {
      type: "gpx_route",
      payload: {
        routeName,
        distanceKm: 15.0,
        elevationGainM: 112,
        surface: "Tarmac and compacted road shoulders",
        waypoints,
        gpxFilename: "IPAC_Highveld_15km.gpx",
        gpxData,
      },
      description: "Generate GPX route and elevation profile for 15km perimeter loop",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Route mapped! The 15km Highveld Perimeter Challenge climbs 112m over Rabie Ridge with well-lit road corridors. You can inspect the checkpoints or click to download the GPX file directly below:",
      action,
      timestamp,
    };
  }

  // Feature 5: Morning Athlete Readiness & Soreness Triage
  if (
    q.includes("readiness") ||
    q.includes("recovery score") ||
    q.includes("soreness") ||
    (q.includes("how") && (q.includes("recovery") || q.includes("feel") || q.includes("rested")))
  ) {
    const action: CoachAction = {
      type: "readiness_score",
      payload: {
        score: 8.2,
        status: "Optimal",
        sleepHours: 7.5,
        restingHrBpm: 48,
        sorenessRating: "Low (mild hamstring tightness)",
        workoutRecommendation: "Cleared for planned Highveld threshold intervals. Maintain dynamic warm-up drills.",
        alternativeSession: "If leg fatigue spikes at km 3, convert session into 8km Zone 2 aerobic recovery.",
      },
      description: "Evaluate athlete morning readiness and recovery metrics",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Here is an example readiness check (sample numbers, not measured from you). Log your own sleep, resting heart rate and soreness to get a real score:",
      action,
      timestamp,
    };
  }

  // Feature 6: Race Time Predictor (Riegel Formula + Altitude Factor)
  if (
    q.includes("predict") ||
    q.includes("race time") ||
    q.includes("soweto") ||
    q.includes("comrades") ||
    q.includes("two oceans") ||
    q.includes("calculator")
  ) {
    const action: CoachAction = {
      type: "race_prediction",
      payload: {
        baseDistanceKm: 5.0,
        baseTimeStr: "19:35",
        athleteName: "Sipho Dlamini",
        predictions: [
          { race: "10km Road Race", distanceKm: 10.0, timeStr: "40:48", paceStr: "4:05/km", notes: "Comfortable negative split capability" },
          { race: "21.1km Half Marathon", distanceKm: 21.1, timeStr: "1:30:45", paceStr: "4:18/km", notes: "Target pacing for Dis-Chem or Pirates 21k" },
          { race: "42.2km Soweto Marathon", distanceKm: 42.2, timeStr: "3:11:15", paceStr: "4:32/km", notes: "Factored for Vilakazi Street hill elevation" },
          { race: "56km Two Oceans Ultra", distanceKm: 56.0, timeStr: "4:22:30", paceStr: "4:41/km", notes: "Chappies and Constantia Nek climbing factor" },
          { race: "89km Comrades Marathon", distanceKm: 89.0, timeStr: "7:28:45", paceStr: "5:03/km", notes: "Silver Medal contender pacing profile" },
        ],
      },
      description: "Calculate championship race predictions using Pete Riegel formula",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Championship race projections calculated from a 19:35 5km PB, adjusted for Highveld thin air and course elevation profiles. Give me your own 5 km time for your personal projections:",
      action,
      timestamp,
    };
  }

  // Feature 7: Head-to-Head Runner Comparisons & Relay Selector
  if (
    q.includes("relay") ||
    (q.includes("compare") && (q.includes("runners") || q.includes("athletes") || q.includes("squad"))) ||
    q.includes("4x400") ||
    q.includes("4x100")
  ) {
    const action: CoachAction = {
      type: "relay_selector",
      payload: {
        eventName: "Senior Men 4x400m / 4x100m Squad Selection",
        projectedTotalTime: "3:24.40",
        legs: [
          { leg: 1, role: "Blocks / Fast Starter", athlete: "Sipho Dlamini", bib: "12", splitTime: "50.8s", tacticalReason: "Explosive block start and early stagger control." },
          { leg: 2, role: "Break / Pace Leader", athlete: "Sibusiso Molefe", bib: "10", splitTime: "49.6s", tacticalReason: "Aggressive lane merge and tactical elbow strength." },
          { leg: 3, role: "Curve Specialist", athlete: "Katlego Dlamini", bib: "15", splitTime: "52.2s", tacticalReason: "Consistent turnover and smooth baton transfer." },
          { leg: 4, role: "Anchor / Closing Kick", athlete: "Thandi Mokoena", bib: "11", splitTime: "51.8s", tacticalReason: "Fierce competitive homestretch acceleration." },
        ],
      },
      description: "Compile optimal 4-leg relay squad and tactical assignments",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Relay roster finalized. Here is the optimized 4-leg order based on recent 5km acceleration profiles and curve running efficiency:",
      action,
      timestamp,
    };
  }

  // Feature 8: Personalized Heart Rate & Lactate Threshold Zone Calculator
  if (q.includes("heart rate") || q.includes("hr zone") || q.includes("bpm") || q.includes("lactate threshold")) {
    const action: CoachAction = {
      type: "hr_zones",
      payload: {
        maxHr: 192,
        restingHr: 46,
        zones: [
          { zone: "Zone 1", name: "Active Recovery", pctRange: "< 60%", bpmRange: "105 - 120 BPM", purpose: "Flush metabolic waste, shakeout runs", weeklyShare: "10%" },
          { zone: "Zone 2", name: "Aerobic Base (Highveld)", pctRange: "60 - 70%", bpmRange: "121 - 138 BPM", purpose: "Capillary density, mitochondrial development", weeklyShare: "70%" },
          { zone: "Zone 3", name: "Aerobic Tempo", pctRange: "70 - 80%", bpmRange: "139 - 156 BPM", purpose: "Steady state marathon rhythm", weeklyShare: "10%" },
          { zone: "Zone 4", name: "Lactate Threshold", pctRange: "80 - 90%", bpmRange: "157 - 173 BPM", purpose: "Clear lactate at race pace (10k / 21k)", weeklyShare: "7%" },
          { zone: "Zone 5", name: "VO2 Max / Anaerobic", pctRange: "90 - 100%", bpmRange: "174 - 192 BPM", purpose: "Short 400m/800m track intervals and kick", weeklyShare: "3%" },
        ],
      },
      description: "Compute personalized 5-zone heart rate distribution",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Personalized 5-zone heart rate targets calculated for a 192 BPM maximum heart rate. Spend 70% of weekly volume in Zone 2 to maximize Highveld aerobic efficiency:",
      action,
      timestamp,
    };
  }

  // Feature 9: Highveld Nutrition & Hydration Fueling Guide
  if (
    q.includes("nutrition") ||
    q.includes("fuel") ||
    q.includes("food") ||
    q.includes("diet") ||
    q.includes("breakfast") ||
    q.includes("hydration") ||
    q.includes("carbs") ||
    /\b(eat|eating|eats|meal|meals)\b/i.test(query)
  ) {
    const action: CoachAction = {
      type: "nutrition_guide",
      payload: {
        preRunMeal: "Mabele porridge or rolled oats with 1 tbsp honey, sliced banana, and 300ml water",
        preRunTiming: "2.5 to 3 hours before start; a small banana 30 min before",
        intraRunFuel: "30-60g carbohydrates/hr (dates, energy gel, or diluted electrolyte juice) for runs exceeding 75 minutes",
        postRunMeal: "Brown bread with scrambled eggs or peanut butter, 500ml chocolate milk, plus electrolyte salt replenishment",
        hydrationSchedule: "Drink 400ml water 2 hours before running; sip 150ml every 20 min during Highveld morning dry air",
        highveldTip: "Thin Highveld air (1,500m+) increases respiratory water loss by up to 25%. Always add pinches of salt to water post-run.",
      },
      description: "Prepare nutrition and hydration protocol for Highveld endurance running",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Highveld Fueling & Nutrition Guide prepared: Proper carbohydrate loading and electrolyte replacement are vital to prevent late-stage cramping on our roads:",
      action,
      timestamp,
    };
  }

  // Feature 10: One-Click WhatsApp Broadcast Formatter
  if (q.includes("whatsapp") || (q.includes("broadcast") && (q.includes("notice") || q.includes("format") || q.includes("saturday")))) {
    const noticeText = "IVORY PARK ATHLETICS CLUB - OFFICIAL NOTICE\n\nEvent: Saturday 21.1km Highveld Long Run\nMeetup: 04:45 at Freedom Drive Hub\nStart Gun: 05:00 sharp\nPace Groups: 4:30/km (Sub-90), 5:00/km, 5:30/km, and 6:00/km (Sweep)\nWater Points: Ext 2 (6km), Rabie Ridge (12km), Swazi Inn (17km)\nTransport Van: Departing Kaalfontein 04:30. Reserve via App.";
    const action: CoachAction = {
      type: "post_community_notice",
      payload: {
        channel: "WhatsApp & The Resident",
        text: noticeText,
      },
      description: "Format club broadcast notice with one-click WhatsApp copy",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "WhatsApp announcement formatted and ready to broadcast. Click 'Copy for WhatsApp' below to post directly to the club group:",
      action,
      timestamp,
    };
  }

  // Feature 11: Injury Symptom Checker & Return-to-Run Protocol
  if (
    q.includes("shin") ||
    q.includes("knee") ||
    q.includes("achilles") ||
    q.includes("plantar") ||
    (q.includes("injury") && (q.includes("checker") || q.includes("triage") || q.includes("rehab") || q.includes("pain") || q.includes("hurt")))
  ) {
    const action: CoachAction = {
      type: "injury_triage",
      payload: {
        suspectedCondition: "Medial Tibial Stress Syndrome (Shin Splints)",
        severity: "Moderate",
        immediateAction: "Cease downhill running on Rabie Ridge. Apply ice massage for 15 minutes twice daily.",
        rehabExercises: [
          "Eccentric calf drops on step: 3 sets of 15 reps twice daily",
          "Tibialis anterior wall raises: 3 sets of 20 reps",
          "Toe scrunches with towel: 3 minutes per foot",
        ],
        returnCriteria: "Zero localized pain on 10 consecutive single-leg hops on concrete before resuming track speedwork.",
        referralWarning: "If pain is point-tender and persists while walking, visit the local clinic for an X-ray to rule out stress fracture.",
      },
      description: "Triage running injury symptoms and prescribe rehabilitation protocol",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Injury Assessment Protocol: Symptoms align with Medial Tibial Stress Syndrome (Shin Splints). Follow the eccentric loading rehabilitation protocol below:",
      action,
      timestamp,
    };
  }

  // Feature 12: Kilometer-by-Kilometer Race Day Pacing Card
  if (
    q.includes("pacing card") ||
    q.includes("split chart") ||
    q.includes("race split") ||
    (q.includes("splits") && (q.includes("card") || q.includes("10k") || q.includes("sub-40") || q.includes("sub 40")))
  ) {
    const action: CoachAction = {
      type: "pacing_card",
      payload: {
        raceName: "Championship 10km Road Race",
        targetTime: "39:59 (Sub-40 Target)",
        avgPace: "4:00/km",
        strategy: "Even-to-Negative Split with conservative opening 2 kilometers",
        kmSplits: [
          { km: 1, splitTime: "4:05", cumulativeTime: "4:05", elevationNote: "Controlled crowd exit", aidStation: false },
          { km: 2, splitTime: "4:03", cumulativeTime: "8:08", elevationNote: "Flat Freedom Drive", aidStation: false },
          { km: 3, splitTime: "4:00", cumulativeTime: "12:08", elevationNote: "Find rhythm", aidStation: true },
          { km: 4, splitTime: "3:58", cumulativeTime: "16:06", elevationNote: "Slight descent", aidStation: false },
          { km: 5, splitTime: "4:02", cumulativeTime: "20:08", elevationNote: "Halfway turn", aidStation: false },
          { km: 6, splitTime: "4:04", cumulativeTime: "24:12", elevationNote: "Rabie Ridge incline", aidStation: true },
          { km: 7, splitTime: "4:01", cumulativeTime: "28:13", elevationNote: "Crest ridge", aidStation: false },
          { km: 8, splitTime: "3:57", cumulativeTime: "32:10", elevationNote: "Long downhill momentum", aidStation: false },
          { km: 9, splitTime: "3:56", cumulativeTime: "36:06", elevationNote: "Turn into final straight", aidStation: true },
          { km: 10, splitTime: "3:53", cumulativeTime: "39:59", elevationNote: "Sprint kick finish", aidStation: false },
        ],
      },
      description: "Compile 10km sub-40 minute split chart and elevation tactics",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Sub-40 10km pacing card generated. The plan holds a 4:05 cushion over the first kilometer, reserves energy on the Rabie Ridge incline, and attacks the final 3 kilometers:",
      action,
      timestamp,
    };
  }

  // Feature 13: Downloadable Audio Pacing Drops
  if (q.includes("audio cue") || q.includes("voice cue") || q.includes("audio drop") || (q.includes("audio") && q.includes("pacing"))) {
    const action: CoachAction = {
      type: "audio_cue",
      payload: {
        kmMarker: 15,
        cueText: "Kilometer 15 reached! Highveld crest is behind you. Relax your jaw, loosen your fingers, and lean slightly forward into the downhill stride. Target pace: 4:15 per kilometer.",
        toneType: "pulse",
      },
      description: "Synthesize tactical coach audio pacing cue for kilometer 15",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Audio pacing cue synthesized for kilometer 15. Click 'Play Coach Audio Drop' below to hear the tactical voice cue through your speakers or headphones:",
      action,
      timestamp,
    };
  }

  // Feature 15: Club Trophy Room & Milestone Badge Awards
  if (q.includes("trophy") || q.includes("milestone") || q.includes("award") || q.includes("badge") || q.includes("records")) {
    const action: CoachAction = {
      type: "trophy_room",
      payload: {
        trophies: [
          { title: "Sub-20 5K Club", category: "Speed Honors", recipient: "Sipho Dlamini (19:35) & Sibusiso Molefe (18:48)", achievement: "Broke the 20-minute barrier on Highveld altitude", date: "Nov 2026" },
          { title: "Rabie Ridge Mountain Goat", category: "Climbing", recipient: "Thandi Mokoena", achievement: "Fastest uphill split through Rabie Ridge (4:25/km)", date: "Nov 2026" },
          { title: "Century Volume Master", category: "Endurance", recipient: "Sibusiso Molefe", achievement: "100+ km logged in 14 days", date: "Nov 2026" },
          { title: "Negative Split Tactician", category: "Discipline", recipient: "Thandi Mokoena", achievement: "Second half 15 seconds faster than opening half", date: "Nov 2026" },
        ],
      },
      description: "Inspect Ivory Park Athletics Club trophy room and squad honors",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Ivory Park Athletics Club Trophy Room & Milestone Honors: Celebrating our athletes who set new club standards on the Highveld:",
      action,
      timestamp,
    };
  }

  // Feature 17: Multi-Week Periodization & Taper Builder
  if (q.includes("periodization") || q.includes("8-week") || q.includes("12-week") || q.includes("training plan") || q.includes("taper")) {
    const action: CoachAction = {
      type: "periodization_plan",
      payload: {
        totalWeeks: 8,
        raceTarget: "Highveld Championship 10k & 21.1k Build",
        phases: [
          { phase: "Phase 1: Aerobic Base", weeks: "Weeks 1 - 2", focus: "Capillary build & easy mileage", weeklyKm: "35 - 40 km", keyWorkout: "Saturday 16km Long Slow Distance" },
          { phase: "Phase 2: Strength & Hills", weeks: "Weeks 3 - 4", focus: "Rabie Ridge gradient repeats & tempo", weeklyKm: "42 - 48 km", keyWorkout: "8x 400m Hill Sprints + 21.1km Weekend Run" },
          { phase: "Phase 3: Threshold & Speed", weeks: "Weeks 5 - 6", focus: "Lactate threshold & track intervals", weeklyKm: "48 - 54 km", keyWorkout: "5x 1000m at 3:45/km with 90s rest" },
          { phase: "Phase 4: Taper & Sharpen", weeks: "Week 7", focus: "Volume reduction by 35%, sharpen stride", weeklyKm: "30 km", keyWorkout: "4x 400m at race pace + 10km easy" },
          { phase: "Phase 5: Race Week", weeks: "Week 8", focus: "Carb load, shakeout, peak performance", weeklyKm: "15 km + Race", keyWorkout: "Championship Race Day Sub-40 Target" },
        ],
      },
      description: "Structure 8-week championship periodization plan and taper",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "8-Week Championship Periodization Schedule prepared. Structured with progressive mileage build, mid-cycle recovery, and a sharp taper into race week:",
      action,
      timestamp,
    };
  }

  // Feature 18: Fartlek & Interval Direct Sync to App Timer
  if (
    q.includes("fartlek") ||
    (q.includes("interval") && !q.includes("relay") && !q.includes("drop")) ||
    q.includes("ladder workout") ||
    q.includes("track session") ||
    q.includes("sync workout")
  ) {
    const action: CoachAction = {
      type: "workout_sync",
      payload: {
        workoutName: "Highveld 40-Minute Fartlek Ladder",
        totalMinutes: 40,
        estimatedDistanceKm: 8.5,
        steps: [
          { step: "Warmup Jog", durationMin: 10, targetPace: "5:15/km", note: "Gradual aerobic warmup" },
          { step: "Interval 1 (Fast Surge)", durationMin: 2, targetPace: "3:50/km", note: "High cadence on flat" },
          { step: "Recovery Jog", durationMin: 2, targetPace: "5:20/km", note: "Deep nasal breathing" },
          { step: "Interval 2 (Hill Surge)", durationMin: 3, targetPace: "3:55/km", note: "Short powerful arm drive" },
          { step: "Recovery Jog", durationMin: 2, targetPace: "5:20/km", note: "Relax shoulders" },
          { step: "Interval 3 (Fast Surge)", durationMin: 4, targetPace: "3:48/km", note: "Race pace simulation" },
          { step: "Recovery Jog", durationMin: 2, targetPace: "5:20/km", note: "Hydrate" },
          { step: "Interval 4 (All-out Kick)", durationMin: 1, targetPace: "3:30/km", note: "Sprint finish turnover" },
          { step: "Cooldown & Stretch", durationMin: 14, targetPace: "5:30/km", note: "Slow jog and calf stretch" },
        ],
      },
      description: "Configure 40-minute fartlek workout with one-click app sync",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Highveld 40-Minute Fartlek Ladder structured! You can inspect the step-by-step surge intervals below or click 'Sync to Workout Timer' to load it directly into the app:",
      action,
      timestamp,
    };
  }

  // Feature 19: Out-of-Town Race Transport & Seat Manifest Manager
  if (
    q.includes("manifest") ||
    (q.includes("transport") && (q.includes("van") || q.includes("away") || q.includes("carpool"))) ||
    q.includes("van seats")
  ) {
    const action: CoachAction = {
      type: "transport_manifest",
      payload: {
        destination: "Soweto Marathon / CGA Championships",
        raceDate: "Saturday, 05:00 Start",
        costPerRunnerZar: 85,
        vans: [
          { id: "van-1", name: "Quantum 1 (Alpha)", driver: "Bra Mike", capacity: 15, booked: 12, departureTime: "04:30", pickupLocation: "Freedom Drive Hub" },
          { id: "van-2", name: "Quantum 2 (Bravo)", driver: "Sis Joyce", capacity: 15, booked: 9, departureTime: "04:45", pickupLocation: "Kaalfontein Station" },
        ],
      },
      description: "Manage away race transport manifest and seat reservations",
    };
    executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: "Away Race Transport Manifest updated: 2 Quantum vans departing Freedom Drive and Kaalfontein. Review seat availability or reserve a seat below:",
      action,
      timestamp,
    };
  }

  // E. Injury & Shoe Check Command
  if (q.includes("injury") || q.includes("shoe") || q.includes("wear")) {
    const action: CoachAction = {
      type: "analyze_squad",
      payload: { members: effectiveMembers },
      description: "Analyze squad performance, pace fade, and shoe wear",
    };
    const res = executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: res.message,
      action,
      timestamp,
    };
  }

  // F. Training Tomorrow Check
  if (q.includes("tomorrow") || (q.includes("training") && q.includes("?"))) {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const dayName = tomorrow.toLocaleDateString("en-US", { weekday: "long" });
    const match = context.schedule.find((s) => s.day.toLowerCase() === dayName.toLowerCase());
    if (match) {
      return {
        id: timeId,
        role: "coach",
        text: `Yes! Tomorrow is ${match.day}: ${match.title} (${match.distanceKm} km) at ${match.time}, meeting at ${match.meetupPoint}. Would you like me to reserve your seat in Coach Van 1?`,
        timestamp,
      };
    }
    return {
      id: timeId,
      role: "coach",
      text: `Tomorrow is a scheduled active recovery day. Next official team session is Wednesday: 5km Time Trial at 17:00 at Freedom Drive Hub. Would you like me to reserve your attendance?`,
      timestamp,
    };
  }

  // Fatigue, Heavy Legs, Recovery & Soreness
  if (
    q.includes("tired") ||
    q.includes("heavy legs") ||
    q.includes("fatigue") ||
    q.includes("exhaust") ||
    q.includes("sore") ||
    q.includes("hurting") ||
    q.includes("stiff") ||
    q.includes("burnout")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: `Listen to your body. Active recovery and deep sleep are where your aerobic fitness and muscular strength actually consolidate. If your legs feel heavy after tackling the Rabie Ridge ascent or Freedom Drive miles, dial back tomorrow to easy strides or complete rest. Hydrate with electrolytes, roll out the calves and hamstrings, and ensure you are getting at least 8 hours of sleep. How are your joints and tendons feeling?`,
      timestamp,
    };
  }

  // Speed Improvement, Getting Faster & Pacing Advice
  if (
    q.includes("faster") ||
    q.includes("improve speed") ||
    q.includes("speed up") ||
    q.includes("get quicker") ||
    q.includes("drop time") ||
    q.includes("speedwork") ||
    q.includes("running tips") ||
    q.includes("advice")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: `Building authentic Highveld speed requires a disciplined balance of aerobic endurance and turnover:\n\n1. 80/20 Pacing Rule: Keep 80% of your weekly volume strictly at an easy conversational pace to build mitochondrial density.\n2. Weekly Quality Workout: Dedicate one session to structured intervals (such as 6 x 800m repeats or a 20-minute threshold tempo).\n3. Highveld Hill Strides: Run 4 to 6 short 60m hill accelerations up Rabie Ridge to strengthen the glutes and drive knee lift without excessive joint pounding.\n\nWhat target distance or pace are you working toward right now?`,
      timestamp,
    };
  }

  // Motivation & Encouragement
  if (
    q.includes("motivation") ||
    q.includes("discourag") ||
    q.includes("hard run") ||
    q.includes("tough day") ||
    q.includes("struggl") ||
    q.includes("give up") ||
    q.includes("mindset")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: `Every athlete on our squad has days where the Highveld dust feels thick and the pace feels heavy. But remember: discipline on difficult mornings is what creates champions when race day arrives at Soweto, Two Oceans, and Comrades. You don't have to break records every workout; you just need to show up, honor your form, and trust the process. The entire Ivory Park AC squad is running right beside you.`,
      timestamp,
    };
  }

  const turnIdx = (context.chatHistory || []).filter((m) => m.role === "user").length;

  // Warmup, cooldown & stretching
  if (
    q.includes("warmup") ||
    q.includes("warm up") ||
    q.includes("warm-up") ||
    q.includes("cooldown") ||
    q.includes("cool down") ||
    q.includes("stretch")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: "Ivory Park Pre-Run & Recovery Protocol:\n- Warmup (10 min): 5 minutes easy jog around Freedom Drive, followed by dynamic leg swings, walking lunges, high knees, and A-skips before picking up pace.\n- Cooldown (8 min): Easy 400m jog-to-walk deceleration, calf stretches on a curb, and 500ml water with electrolytes.",
      timestamp,
    };
  }

  // Highveld altitude, breathing & stitch
  if (
    q.includes("altitude") ||
    q.includes("thin air") ||
    q.includes("breathing") ||
    q.includes("breath") ||
    q.includes("oxygen") ||
    q.includes("stitch")
  ) {
    return {
      id: timeId,
      role: "coach",
      text: "Training on the Highveld (1,520m elevation) means slightly lower oxygen density. Keep your opening 2 km conservative (+10 to 15s/km slower than sea-level effort), practice deep belly 3:2 rhythmic breathing (inhale 3 steps, exhale 2 steps), and drop your shoulders when cresting Rabie Ridge.",
      timestamp,
    };
  }

  // Hills & Rabie Ridge gradient advice
  if (q.includes("hill") || q.includes("uphill") || q.includes("downhill") || q.includes("incline")) {
    return {
      id: timeId,
      role: "coach",
      text: "Highveld Hill Technique (Rabie Ridge & Swazi Inn): Shorten your stride on uphills, keep cadence quick (~180 spm), lean slightly from the ankles rather than the waist, and drive elbows backward. On downhills, avoid over-striding on the heel — land softly beneath your center of mass to protect knees and shins.",
      timestamp,
    };
  }

  // Beginner / first 5km guidance
  if (q.includes("beginner") || q.includes("start running") || q.includes("first 5k") || q.includes("couch")) {
    return {
      id: timeId,
      role: "coach",
      text: "Welcome to Ivory Park Athletics Club! For your first 5km build, start with run-walk intervals 3 days a week: alternate 3 minutes easy jog with 2 minutes brisk walk for 30 minutes at Freedom Drive Hub. After 3 weeks, stretch to 5km continuous at a comfortable conversational pace.",
      timestamp,
    };
  }

  // Gratitude & farewell
  if (
    q.includes("thank you") ||
    q.includes("thanks") ||
    q.includes("siyabonga") ||
    q.includes("enkosi") ||
    q.includes("shot coach") ||
    q === "bye" ||
    q === "cheers"
  ) {
    return {
      id: timeId,
      role: "coach",
      text: "Siyabonga, runner! Hydrate well, take care of those legs, and we will see you sharp on the start line at Freedom Drive.",
      timestamp,
    };
  }

  // G. Casual Chat / "I wanna talk" / "Hey Coach" / Normal Human Dialogue / African & Highveld Greetings
  if (
    q === "i wanna talk" ||
    q.includes("wanna talk") ||
    q.includes("want to talk") ||
    q.includes("let's talk") ||
    q.includes("hey coach") ||
    q.includes("hello coach") ||
    q.includes("hi coach") ||
    q.includes("morning coach") ||
    q.includes("sawubona") ||
    q.includes("sanibonani") ||
    q.includes("dumela") ||
    q.includes("molweni") ||
    q.includes("how are you") ||
    q.includes("good morning") ||
    q.includes("good afternoon") ||
    q.includes("good evening") ||
    q.includes("what's up") ||
    q.includes("whats up") ||
    q === "hi" ||
    q === "hello" ||
    q === "hey" ||
    q === "sharp" ||
    q === "yebo" ||
    q === "coach"
  ) {
    if (context.athlete) {
      const firstName = context.athlete.name.split(" ")[0];
      const isAsemahle = context.athlete.name.toLowerCase().includes("asemahle");
      const isCoach = context.athlete.name.toLowerCase().includes("siyavuya");
      const profileTag = `Bib ${context.athlete.bib || "-"} • ${context.athlete.section}`;

      if (isAsemahle && turnIdx === 0) {
        return {
          id: timeId,
          role: "coach",
          text: `Sanibonani Asemahle! Good to have our Team IT Lead on the line. I am right here with you on your private coaching channel. What is on your mind? We can chat about how your body is holding up, review your personal targets (${profileTag}), analyze your pacing, or plan out our weekend miles. How are your legs feeling after the last run?`,
          timestamp,
        };
      }

      const personalVariants = [
        `${isCoach ? "Sanibonani Coach Siyavuya! The Original Coach of Ivory Park AC." : `Sanibonani ${context.athlete.name}!`} Good to connect on your private coaching channel (${profileTag}). How are your legs feeling after your recent kilometres on the road?`,
        `Sharp ${firstName}! The Highveld track is clear and I am listening. Do you want to check your personal best targets (${profileTag}), test a pacing card, or talk through your next workout?`,
        `Yebo ${firstName}, always ready for you! How did your breathing and energy hold up this week? Ask me for race predictions, recovery tips, or squad results anytime.`,
        `Dumela ${firstName}! Keeping you locked in for our next session from ${context.athlete.section || "Freedom Drive Hub"}. What are we sharpening today — speed, endurance, or recovery?`,
      ];

      return {
        id: timeId,
        role: "coach",
        text: personalVariants[turnIdx % personalVariants.length],
        timestamp,
      };
    }

    const guestVariants = [
      "Sawubona runner! Head Coach here on the Freedom Drive line. What is on your mind? We can talk about how your legs are feeling today, predict race times, or review recent Freedom Drive splits.",
      "Hello and welcome to Ivory Park AC! I am right here. We can talk pacing, predict your 10km/Soweto times, inspect squad results, or plan a 5km warmup.",
      "Sharp, good to hear from you! What is on your mind for today's training — speed intervals, Highveld hill pacing, or weekend long-run recovery?",
      "Sanibonani! Our squad is putting in disciplined miles across Ivory Park. Tell me how your last run felt or tap any quick coaching tool above to jump straight in.",
    ];

    return {
      id: timeId,
      role: "coach",
      text: guestVariants[turnIdx % guestVariants.length],
      timestamp,
    };
  }

  if (q.includes("route") || q.includes("where")) {
    const distMatch = query.match(/(\d+(\.\d+)?)\s*(km|k)/i);
    const dist = distMatch ? parseFloat(distMatch[1]) : 5.0;
    const action: CoachAction = {
      type: "recommend_route",
      payload: { distanceKm: dist },
      description: `Recommend route for ${dist} km`,
    };
    const res = executeCoachAction(action);
    return {
      id: timeId,
      role: "coach",
      text: res.message,
      action,
      timestamp,
    };
  }

  // H. Thoughtful, natural coaching fallback
  if (context.athlete) {
    const isAsemahle = context.athlete.name.toLowerCase().includes("asemahle");
    const isCoach = context.athlete.name.toLowerCase().includes("siyavuya");
    let nameTitle = context.athlete.name;
    if (isAsemahle) nameTitle = "Asemahle (Team IT Lead)";
    else if (isCoach) nameTitle = "Coach Siyavuya (The Original Coach)";
    const profileTag = `Bib ${context.athlete.bib || "-"} • ${context.athlete.section}`;
    const athleteFallbacks = [
      `I hear you, ${nameTitle}! Your private athlete stats and coach channel are active (${profileTag}). We can analyze your pacing, look into recovery or shoe mileage, review upcoming squad sessions, or discuss training tips. What would you like to focus on?`,
      `Loud and clear, ${nameTitle} (${profileTag}). If you want a structured breakdown, try asking about your personal bests, race time predictions, heart rate zones, or the Saturday long-run schedule.`,
      `Right with you, ${nameTitle}. Keeping your Highveld build disciplined — ask me about warmup drills, Rabie Ridge hills, hydration, or any runner's recent results.`,
    ];
    return {
      id: timeId,
      role: "coach",
      text: athleteFallbacks[turnIdx % athleteFallbacks.length],
      timestamp,
    };
  }

  const coachFallbacks = [
    `I am listening, Coach. Our squad of ${effectiveMembers.length} runners is training hard on the Highveld. We can discuss training paces, analyze athlete results, look at who dropped pace on the hills, or check on shoe mileage and recovery. How can I help you right now?`,
    `Ready on the sideline! We currently track ${effectiveMembers.length} active squad profiles. Try asking who won the 5km championship, who faded on Rabie Ridge, or generate a 15km GPX route.`,
    `Copy that. Whether you want pace predictions, a sub-40 split card, or morning wake-up alarm scheduling for our ${effectiveMembers.length} athletes, let me know what the team needs next.`,
  ];

  return {
    id: timeId,
    role: "coach",
    text: coachFallbacks[turnIdx % coachFallbacks.length],
    timestamp,
  };
}

export function parseActionFromText(query: string, text: string): CoachAction | undefined {
  const combined = (query + " " + text).toLowerCase();
  if (combined.includes("alarm") && (combined.includes("set") || combined.includes("5:00") || combined.includes("4:30"))) {
    return {
      type: "set_alarm",
      payload: { time: "05:00", title: "Morning Training Session", meetupPoint: "Freedom Drive Hub" },
      description: "Set morning wake-up alarm",
    };
  }
  if (combined.includes("qr") || combined.includes("code")) {
    return {
      type: "generate_qr",
      payload: { distanceKm: 5.0 },
      description: "Generate join QR code",
    };
  }
  return undefined;
}


/** Names of the built-in example athletes, plus names the old canned answers used. */
const EXAMPLE_NAMES = INVENTED_ATHLETES;
const ABOUT_CLUB = /founder|founded|original coach|leadership|club history|who started|siyavuya|committee|chairperson/i;

/** An honest answer built only from this club's real members and results. */
export function realDataAnswer(members: Member[], history: Session[]): string {
  const races = history.filter((h) => (h.mode ?? "race") === "race" && standings(h).length > 0).sort((a, b) => b.date.localeCompare(a.date));
  if (!members.length && !races.length) return "Your club has no runners or results in the app yet, so I have nothing real to analyse. Add runners in the Runners tab and time a session, then ask me again.";
  const parts: string[] = [];
  if (races.length) {
    const last = races[0], rows = standings(last);
    parts.push(`Latest timed session: ${last.date}, ${last.distanceKm} km, ${rows.length} finishers.`);
    rows.slice(0, 5).forEach((r) => parts.push(`${r.rank}. ${r.runner.name || "#" + r.runner.bib}: ${fmtTime(r.elapsedMs)} (${fmtPace(r.paceSecPerKm)})`));
  } else parts.push(`You have ${members.length} runner${members.length === 1 ? "" : "s"} in the club but no timed results yet.`);
  const pbs = members.map((m) => ({ m, pb: personalBests(memberResults(history, m.id)) })).filter((x) => x.pb.length).slice(0, 8);
  if (pbs.length) { parts.push("", "Personal bests (PB):"); pbs.forEach(({ m, pb }) => parts.push(`${m.name}: ${pb.map((p) => `${p.distanceKm} km ${fmtTime(p.ms)}`).join(", ")}`)); }
  parts.push("", "I only use results timed in this app. Ask about a runner by name for more.");
  return parts.join("\n");
}

/** The offline coach, with a guard: it never presents example athletes as members of a real club. */
export function processLocalCoachQuery(...args: Parameters<typeof rawLocalCoachQuery>): ReturnType<typeof rawLocalCoachQuery> {
  const [query, context] = args, res = rawLocalCoachQuery(...args);
  // Canned stories about the invented athletes are false even if a real runner shares the name, so they are always removed.
  // The one exception is greeting the signed-in athlete by their own name.
  const me = context.athlete?.name?.toLowerCase();
  const fake = EXAMPLE_NAMES.filter((n) => n.toLowerCase() !== me && res.text.includes(n));
  if (!fake.length || ABOUT_CLUB.test(query)) return res;
  // Drop only the lines and sentences that talk about invented athletes; keep the useful rest (advice, maths, plans).
  const asked = fake.find((n) => query.toLowerCase().includes(n.toLowerCase()) || query.toLowerCase().includes(n.split(" ")[0].toLowerCase()));
  if (asked) return { ...res, text: `${asked} is not a runner in your club, so I have no results for them.\n\n${realDataAnswer(getEffectiveMembers(context.members), getEffectiveHistory(context.history))}`, report: undefined, action: undefined } as typeof res;
  // Drop whole paragraphs (and numbered list items) that talk about invented athletes; keep the useful rest.
  const kept = res.text.split(/\n\s*\n/).map((p) => p.split("\n").filter((l) => !fake.some((n) => l.includes(n))).join("\n")).filter((p) => p.trim() && !fake.some((n) => p.includes(n))).join("\n\n").trim();
  const clean = (x: unknown) => !fake.some((n) => JSON.stringify(x ?? "").includes(n));
  const items = res.report?.items.filter(clean), report = res.report && items?.length ? { ...res.report, items } : undefined, action = res.action && (clean(res.action) ? res.action : (JSON.parse(fake.reduce((j, n) => j.split(n).join(context.athlete?.name || "You"), JSON.stringify(res.action))) as typeof res.action));
  if (kept.length >= 80 && !fake.some((n) => kept.includes(n))) return { ...res, text: kept, report, action } as typeof res;
  return { ...res, text: realDataAnswer(getEffectiveMembers(context.members), getEffectiveHistory(context.history)), report, action } as typeof res;
}
