/** Built-in example club (demo athletes and sessions), used only when the real club has no members or results yet. */
import type { Session } from "./session";
import type { Member } from "./club";

/** Default representative athletes of Ivory Park Athletics Club */
export const DEFAULT_IPAC_MEMBERS: Member[] = [
  {
    id: "ipac-mem-siyavuya",
    name: "Siyavuya Thomas",
    bib: "1",
    gender: "M",
    birthYear: 1980,
    licenseNumber: "CGA-2026-1001",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 255,
    notes: [{ id: "n-coach", at: 1704067200000, text: "The Original Coach & Founder of Ivory Park Athletics Club." }],
    plan: [],
  },
  {
    id: "ipac-mem-asemahle",
    name: "Asemahle Nkwali",
    bib: "4",
    gender: "M",
    birthYear: 1998,
    licenseNumber: "CGA-2026-1004",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 288,
    notes: [{ id: "n-it", at: 1704067200000, text: "Me, The IT of the team. R550 subs contributed." }],
    plan: [],
    shoes: [{ id: "sh-asemahle", model: "Nike Pegasus 40", km: 180 }],
  },
  {
    id: "ipac-mem-george",
    name: "George Mmonwa",
    bib: "2",
    gender: "M",
    birthYear: 1993,
    licenseNumber: "CGA-2026-1002",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 220,
    notes: [{ id: "n-gm", at: 1704067200000, text: "Club 5km Champion (18:21, 3:40/km)." }],
    plan: [],
    shoes: [{ id: "sh-george", model: "Nike Vaporfly 3", km: 140 }],
  },
  {
    id: "ipac-mem-sibusekile",
    name: "Sibusekile Skhosana",
    bib: "3",
    gender: "M",
    birthYear: 1995,
    licenseNumber: "CGA-2026-1003",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 223,
    notes: [{ id: "n-ss", at: 1704067200000, text: "5km PB: 18:35 (3:43/km)." }],
    plan: [],
    shoes: [{ id: "sh-sibu", model: "Puma Deviate Nitro 2", km: 160 }],
  },
  {
    id: "ipac-mem-bennet",
    name: "Bennet Molefe",
    bib: "5",
    gender: "M",
    birthYear: 1992,
    licenseNumber: "CGA-2026-1005",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 223,
    notes: [{ id: "n-bm", at: 1704067200000, text: "5km PB: 18:37 (3:43/km)." }],
    plan: [],
    shoes: [{ id: "sh-bennet", model: "Asics Novablast 4", km: 190 }],
  },
  {
    id: "ipac-mem-jan",
    name: "Jan Diale",
    bib: "6",
    gender: "M",
    birthYear: 1990,
    licenseNumber: "CGA-2026-1006",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 226,
    notes: [{ id: "n-jd", at: 1704067200000, text: "5km PB: 18:52 (3:46/km)." }],
    plan: [],
    shoes: [{ id: "sh-jan", model: "Saucony Endorphin Pro", km: 220 }],
  },
  {
    id: "ipac-mem-somara",
    name: "Somara Mashamaite",
    bib: "8",
    gender: "M",
    birthYear: 1991,
    licenseNumber: "CGA-2026-1008",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 228,
    notes: [{ id: "n-sm", at: 1704067200000, text: "5km PB: 19:00 (3:48/km)." }],
    plan: [],
    shoes: [{ id: "sh-somara", model: "Nike Zoom Rival", km: 250 }],
  },
  {
    id: "ipac-mem-lympson",
    name: "Lympson Maifo",
    bib: "7",
    gender: "M",
    birthYear: 1989,
    licenseNumber: "CGA-2026-1007",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 248,
    notes: [{ id: "n-lm", at: 1704067200000, text: "Club Timekeeper and 5km runner (20:42, 4:08/km)." }],
    plan: [],
    shoes: [{ id: "sh-lympson", model: "Adidas Boston 12", km: 210 }],
  },
  {
    id: "ipac-mem-neo",
    name: "Neo Mafa",
    bib: "10",
    gender: "M",
    birthYear: 1997,
    licenseNumber: "CGA-2026-1010",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 226,
    notes: [{ id: "n-nm", at: 1704067200000, text: "Monday 4km Winner (15:04) & 5km (22:48)." }],
    plan: [],
    shoes: [{ id: "sh-neo", model: "Nike Pegasus 40", km: 210 }],
  },
  {
    id: "ipac-mem-oscar",
    name: "Oscar Notshweleka",
    bib: "13",
    gender: "M",
    birthYear: 1994,
    licenseNumber: "CGA-2026-1013",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 223,
    notes: [{ id: "n-on", at: 1704067200000, text: "Monday 6km Winner (22:21, 3:43/km)." }],
    plan: [],
    shoes: [{ id: "sh-oscar", model: "Puma Velocity Nitro", km: 290 }],
  },
  {
    id: "ipac-mem-sam-matlou",
    name: "Sam Matlou",
    bib: "14",
    gender: "M",
    birthYear: 1995,
    licenseNumber: "CGA-2026-1014",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 268,
    notes: [{ id: "n-smat", at: 1704067200000, text: "5km Time Trial 1st Place (22:20)." }],
    plan: [],
    shoes: [{ id: "sh-smat", model: "Saucony Triumph", km: 340 }],
  },
  {
    id: "ipac-mem-sibusiso-msibi",
    name: "Sibusiso Msibi",
    bib: "15",
    gender: "M",
    birthYear: 1996,
    licenseNumber: "CGA-2026-1015",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 268,
    notes: [{ id: "n-smsi", at: 1704067200000, text: "5km Time Trial 2nd Place (22:21)." }],
    plan: [],
    shoes: [{ id: "sh-smsi", model: "Brooks Ghost 15", km: 320 }],
  },
  {
    id: "ipac-mem-siyabanga",
    name: "Siyabanga Ndaba",
    bib: "16",
    gender: "M",
    birthYear: 1997,
    licenseNumber: "CGA-2026-1016",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 281,
    notes: [{ id: "n-snd", at: 1704067200000, text: "5km Time Trial (23:26)." }],
    plan: [],
    shoes: [{ id: "sh-snd", model: "Asics Gel-Cumulus", km: 280 }],
  },
  {
    id: "ipac-mem-gift",
    name: "Gift Molefe",
    bib: "17",
    gender: "M",
    birthYear: 1998,
    licenseNumber: "CGA-2026-1017",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 289,
    notes: [{ id: "n-gm", at: 1704067200000, text: "5km Time Trial (24:09)." }],
    plan: [],
    shoes: [{ id: "sh-gm", model: "Nike Pegasus 39", km: 390 }],
  },
  {
    id: "ipac-mem-khutso",
    name: "Khutso Masekwameng",
    bib: "26",
    gender: "M",
    birthYear: 1994,
    licenseNumber: "CGA-2026-1026",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 323,
    notes: [{ id: "n-km", at: 1704067200000, text: "5km Time Trial (26:58)." }],
    plan: [],
    shoes: [{ id: "sh-km", model: "New Balance 1080", km: 420 }],
  },
  {
    id: "ipac-mem-kingsley",
    name: "Kingsley Mogadime",
    bib: "19",
    gender: "M",
    birthYear: 1991,
    licenseNumber: "CGA-2026-1019",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 270,
    notes: [{ id: "n-kmog", at: 1704067200000, text: "Monday 4km 2nd (18:01) & 5km (32:22)." }],
    plan: [],
    shoes: [{ id: "sh-kmog", model: "Nike Zoom Fly 5", km: 310 }],
  },
  {
    id: "ipac-mem-sibusiso",
    name: "Sibusiso Molefe",
    bib: "9",
    gender: "M",
    birthYear: 1988,
    licenseNumber: "CGA-2026-1009",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 225,
    notes: [],
    plan: [],
    shoes: [{ id: "sh-1", model: "Nike Pegasus 40", km: 420 }],
    medicalNotes: "Minor left Achilles tightness on steep inclines.",
  },
  {
    id: "ipac-mem-thandi",
    name: "Thandi Mokoena",
    bib: "11",
    gender: "F",
    birthYear: 1994,
    licenseNumber: "CGA-2026-1011",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 265,
    notes: [],
    plan: [],
    shoes: [{ id: "sh-2", model: "Asics Novablast 3", km: 310 }],
    medicalNotes: "Fully fit and conditioning well for 10km sub-45.",
  },
  {
    id: "ipac-mem-sipho",
    name: "Sipho Dlamini",
    bib: "12",
    gender: "M",
    birthYear: 2008,
    licenseNumber: "CGA-2026-1012",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 235,
    notes: [],
    plan: [],
    guardian: { name: "Mrs. Dlamini", phone: "082-555-0192" },
    consentAt: 1704067200000,
    shoes: [{ id: "sh-3", model: "Nike Zoom Rival", km: 280 }],
    medicalNotes: "Junior middle-distance talent with excellent recovery.",
  },
  {
    id: "ipac-mem-lerato",
    name: "Lerato Khumalo",
    bib: "18",
    gender: "F",
    birthYear: 1978,
    licenseNumber: "CGA-2026-1018",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 315,
    notes: [],
    plan: [],
    shoes: [{ id: "sh-4", model: "Brooks Ghost 15", km: 490 }],
    medicalNotes: "Consistent veteran pacer with high endurance base.",
  },
  {
    id: "ipac-mem-katlego",
    name: "Katlego Dlamini",
    bib: "21",
    gender: "M",
    birthYear: 1996,
    licenseNumber: "CGA-2026-1021",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 245,
    notes: [],
    plan: [],
    shoes: [{ id: "sh-5", model: "Saucony Triumph", km: 510 }],
    medicalNotes: "Solid road racer focusing on sub-42 10km.",
  },
  {
    id: "ipac-mem-thabo",
    name: "Thabo Mokoena",
    bib: "24",
    gender: "M",
    birthYear: 1992,
    licenseNumber: "CGA-2026-1024",
    active: true,
    joinedAt: 1704067200000,
    targetPaceSec: 255,
    notes: [],
    plan: [],
    shoes: [{ id: "sh-6", model: "Puma Velocity Nitro", km: 685 }],
    medicalNotes: "Showing quad fatigue and shin strain; shoe foam compressed.",
  },
];

/** Default representative sessions with past finishing times and splits */
export const DEFAULT_IPAC_HISTORY: Session[] = [
  {
    id: "ipac-sess-monday-0911",
    date: "2026-11-09",
    distanceKm: 4.0,
    mode: "race",
    runners: [
      { id: "r-neo", name: "Neo Mafa", bib: "10", memberId: "ipac-mem-neo" },
      { id: "r-kingsley", name: "Kingsley Mogadime", bib: "19", memberId: "ipac-mem-kingsley" },
      { id: "r-asemahle", name: "Asemahle Nkwali", bib: "4", memberId: "ipac-mem-asemahle" },
      { id: "r-seopela", name: "Seopela Mokiri", bib: "35", memberId: "ipac-mem-seopela" },
      { id: "r-oscar", name: "Oscar Notshweleka", bib: "13", memberId: "ipac-mem-oscar" },
    ],
    finishes: {
      "r-neo": 15 * 60 * 1000 + 4 * 1000, // 15:04 (3:46/km) - 4km 1st
      "r-kingsley": 18 * 60 * 1000 + 1 * 1000, // 18:01 (4:30/km) - 4km 2nd
      "r-asemahle": 19 * 60 * 1000 + 12 * 1000, // 19:12 (4:48/km) - 4km 3rd (Team IT)
      "r-seopela": 21 * 60 * 1000 + 42 * 1000, // 21:42 (5:25/km) - 4km 4th
      "r-oscar": 22 * 60 * 1000 + 21 * 1000, // 22:21 (3:43/km) - 6km 1st
    },
  },
  {
    id: "ipac-sess-championship-5k",
    date: "2026-11-05",
    distanceKm: 5.0,
    mode: "race",
    runners: [
      { id: "r-george", name: "George Mmonwa", bib: "2", memberId: "ipac-mem-george" },
      { id: "r-sibusekile", name: "Sibusekile Skhosana", bib: "3", memberId: "ipac-mem-sibusekile" },
      { id: "r-bennet", name: "Bennet Molefe", bib: "5", memberId: "ipac-mem-bennet" },
      { id: "r-jan", name: "Jan Diale", bib: "6", memberId: "ipac-mem-jan" },
      { id: "r-somara", name: "Somara Mashamaite", bib: "8", memberId: "ipac-mem-somara" },
      { id: "r-phogole", name: "Phogole", bib: "12", memberId: "ipac-mem-phogole" },
      { id: "r-lympson", name: "Lympson Maifo", bib: "7", memberId: "ipac-mem-lympson" },
      { id: "r-norman", name: "Moseamedi Norman", bib: "23", memberId: "ipac-mem-norman" },
      { id: "r-amelia", name: "Amelia Masola", bib: "25", memberId: "ipac-mem-amelia" },
      { id: "r-floyd", name: "Floyd Mudau", bib: "27", memberId: "ipac-mem-floyd" },
      { id: "r-johannes", name: "Johannes Maifo", bib: "28", memberId: "ipac-mem-johannes" },
      { id: "r-ezekiel", name: "Ezekiel Tshabalala", bib: "29", memberId: "ipac-mem-ezekiel" },
      { id: "r-kingsley-5k", name: "Kingsley Mogadime", bib: "19", memberId: "ipac-mem-kingsley" },
      { id: "r-dee", name: "Dee Sekgomane", bib: "34", memberId: "ipac-mem-dee" },
      { id: "r-john", name: "John Moshoeshoe", bib: "36", memberId: "ipac-mem-john" },
    ],
    finishes: {
      "r-george": 18 * 60 * 1000 + 21 * 1000, // 18:21 (3:40/km)
      "r-sibusekile": 18 * 60 * 1000 + 35 * 1000, // 18:35 (3:43/km)
      "r-bennet": 18 * 60 * 1000 + 37 * 1000, // 18:37 (3:43/km)
      "r-jan": 18 * 60 * 1000 + 52 * 1000, // 18:52 (3:46/km)
      "r-somara": 19 * 60 * 1000, // 19:00 (3:48/km)
      "r-phogole": 19 * 60 * 1000 + 56 * 1000, // 19:56 (3:59/km)
      "r-lympson": 20 * 60 * 1000 + 42 * 1000, // 20:42 (4:08/km)
      "r-norman": 23 * 60 * 1000 + 52 * 1000, // 23:52 (4:46/km)
      "r-amelia": 24 * 60 * 1000 + 41 * 1000, // 24:41 (4:56/km)
      "r-floyd": 24 * 60 * 1000 + 42 * 1000, // 24:42 (4:56/km)
      "r-johannes": 28 * 60 * 1000 + 41 * 1000, // 28:41 (5:44/km)
      "r-ezekiel": 30 * 60 * 1000 + 13 * 1000, // 30:13 (6:02/km)
      "r-kingsley-5k": 32 * 60 * 1000 + 22 * 1000, // 32:22 (6:28/km)
      "r-dee": 32 * 60 * 1000 + 46 * 1000, // 32:46 (6:33/km)
      "r-john": 33 * 60 * 1000 + 2 * 1000, // 33:02 (6:36/km)
    },
  },
  {
    id: "ipac-sess-squad-5k",
    date: "2026-11-02",
    distanceKm: 5.0,
    mode: "race",
    runners: [
      { id: "r-sam-matlou", name: "Sam Matlou", bib: "14", memberId: "ipac-mem-sam-matlou" },
      { id: "r-sibusiso-msibi", name: "Sibusiso Msibi", bib: "15", memberId: "ipac-mem-sibusiso-msibi" },
      { id: "r-neo-5k", name: "Neo Mafa", bib: "10", memberId: "ipac-mem-neo" },
      { id: "r-siyabanga", name: "Siyabanga Ndaba", bib: "16", memberId: "ipac-mem-siyabanga" },
      { id: "r-gift", name: "Gift Molefe", bib: "17", memberId: "ipac-mem-gift" },
      { id: "r-khutso", name: "Khutso Masekwameng", bib: "26", memberId: "ipac-mem-khutso" },
    ],
    finishes: {
      "r-sam-matlou": 22 * 60 * 1000 + 20 * 1000, // 22:20 (4:28/km)
      "r-sibusiso-msibi": 22 * 60 * 1000 + 21 * 1000, // 22:21 (4:28/km)
      "r-neo-5k": 22 * 60 * 1000 + 48 * 1000, // 22:48 (4:33/km)
      "r-siyabanga": 23 * 60 * 1000 + 26 * 1000, // 23:26 (4:41/km)
      "r-gift": 24 * 60 * 1000 + 9 * 1000, // 24:09 (4:49/km)
      "r-khutso": 26 * 60 * 1000 + 58 * 1000, // 26:58 (5:23/km)
    },
  },
  {
    id: "ipac-sess-001",
    date: "2026-11-10",
    distanceKm: 5.0,
    mode: "race",
    runners: [
      { id: "r-sub-1", name: "Sibusiso Molefe", bib: "10", memberId: "ipac-mem-sibusiso" },
      { id: "r-sub-2", name: "Sipho Dlamini", bib: "12", memberId: "ipac-mem-sipho" },
      { id: "r-sub-3", name: "Katlego Dlamini", bib: "15", memberId: "ipac-mem-katlego" },
      { id: "r-sub-4", name: "Thabo Mokoena", bib: "24", memberId: "ipac-mem-thabo" },
      { id: "r-sub-5", name: "Thandi Mokoena", bib: "11", memberId: "ipac-mem-thandi" },
      { id: "r-sub-6", name: "Lerato Khumalo", bib: "18", memberId: "ipac-mem-lerato" },
    ],
    finishes: {
      "r-sub-1": 18 * 60 * 1000 + 55 * 1000, // 18:55 (3:47/km)
      "r-sub-2": 19 * 60 * 1000 + 42 * 1000, // 19:42 (3:56/km)
      "r-sub-3": 20 * 60 * 1000 + 15 * 1000, // 20:15 (4:03/km)
      "r-sub-4": 21 * 60 * 1000 + 5 * 1000, // 21:05 (4:13/km)
      "r-sub-5": 22 * 60 * 1000 + 30 * 1000, // 22:30 (4:30/km)
      "r-sub-6": 25 * 60 * 1000 + 10 * 1000, // 25:10 (5:02/km)
    },
  },
  {
    id: "ipac-sess-002",
    date: "2026-11-13",
    distanceKm: 10.0,
    mode: "race",
    runners: [
      { id: "r-sub-1", name: "Sibusiso Molefe", bib: "10", memberId: "ipac-mem-sibusiso" },
      { id: "r-sub-2", name: "Sipho Dlamini", bib: "12", memberId: "ipac-mem-sipho" },
      { id: "r-sub-3", name: "Katlego Dlamini", bib: "15", memberId: "ipac-mem-katlego" },
      { id: "r-sub-4", name: "Thabo Mokoena", bib: "24", memberId: "ipac-mem-thabo" },
      { id: "r-sub-5", name: "Thandi Mokoena", bib: "11", memberId: "ipac-mem-thandi" },
      { id: "r-sub-6", name: "Lerato Khumalo", bib: "18", memberId: "ipac-mem-lerato" },
    ],
    finishes: {
      "r-sub-1": 39 * 60 * 1000 + 20 * 1000, // 39:20 (3:56/km)
      "r-sub-2": 41 * 60 * 1000 + 10 * 1000, // 41:10 (4:07/km)
      "r-sub-3": 42 * 60 * 1000 + 50 * 1000, // 42:50 (4:17/km)
      "r-sub-4": 45 * 60 * 1000 + 15 * 1000, // 45:15 (4:31/km - faded from 4:15 to 4:48 on Rabie Ridge)
      "r-sub-5": 46 * 60 * 1000 + 15 * 1000, // 46:15 (4:37/km)
      "r-sub-6": 53 * 60 * 1000, // 53:00 (5:18/km)
    },
  },
  {
    id: "ipac-sess-003",
    date: "2026-11-17",
    distanceKm: 5.0,
    mode: "race",
    runners: [
      { id: "r-sub-1", name: "Sibusiso Molefe", bib: "10", memberId: "ipac-mem-sibusiso" },
      { id: "r-sub-2", name: "Sipho Dlamini", bib: "12", memberId: "ipac-mem-sipho" },
      { id: "r-sub-3", name: "Katlego Dlamini", bib: "15", memberId: "ipac-mem-katlego" },
      { id: "r-sub-5", name: "Thandi Mokoena", bib: "11", memberId: "ipac-mem-thandi" },
    ],
    finishes: {
      "r-sub-1": 18 * 60 * 1000 + 48 * 1000, // 18:48 (3:45/km)
      "r-sub-2": 19 * 60 * 1000 + 35 * 1000, // 19:35 (3:55/km) - NEW PB
      "r-sub-3": 20 * 60 * 1000 + 20 * 1000, // 20:20 (4:04/km)
      "r-sub-5": 22 * 60 * 1000 + 15 * 1000, // 22:15 (4:27/km) - NEW PB
    },
  },
];

/** Placeholder athletes that were invented for demos. They are not IPAC members and are never shown as if they were. */
export const INVENTED_ATHLETES = ["Sipho Dlamini", "Thandi Mokoena", "Sibusiso Molefe", "Lerato Khumalo", "Katlego Dlamini", "Thabo Mokoena"];
const invented = (name: string) => INVENTED_ATHLETES.includes(name);

/** The phone's own club list; if empty, the built-in authentic IPAC squad (never the invented placeholders). */
export function getEffectiveMembers(members?: Member[]): Member[] {
  if (members && members.length > 0) return members;
  return DEFAULT_IPAC_MEMBERS.filter((m) => !invented(m.name));
}

export function getEffectiveHistory(history?: Session[]): Session[] {
  if (history && history.length > 0) return history;
  return DEFAULT_IPAC_HISTORY.map((h) => ({ ...h, runners: h.runners.filter((r) => !invented(r.name ?? "")) }));
}
