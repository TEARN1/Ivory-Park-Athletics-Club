import { getSupabaseClient, IPAC_TABLES } from "./supabase";

export interface AthleteProfile {
  id: string;
  name: string;
  bib: string;
  phone?: string;
  /** Old plain PIN field; no longer stored. Kept only so old saved profiles still load. */
  pin?: string;
  /** Scrambled (hashed) PIN the athlete chose on this phone. The PIN itself is never stored. */
  pinHash?: string;
  role: "athlete" | "coach" | "timekeeper";
  ageGroup: "Junior (under 20)" | "Senior (20-39)" | "Veteran (40-49)" | "Master (50+)";
  gender: "M" | "F" | "X";
  section: string; // Highveld residential section / hub (e.g. "Freedom Drive", "Swazi Inn", "Rabie Ridge", "Kaalfontein", "Ext 2", "Tembisa Border")
  best4k?: string; // e.g. "19:12"
  best5k?: string; // e.g. "18:21"
  best6k?: string; // e.g. "22:21"
  best10k?: string; // e.g. "41:10"
  targetPace?: string; // e.g. "3:55/km"
  shoeModel?: string; // e.g. "Puma Deviate Nitro 2"
  shoeKm?: number;
  titleNote?: string; // e.g. "The Original Coach", "Me, The IT of the team", "Time keeper"
  contributionPaid?: string; // e.g. "R550", "R200"
  emergencyContact?: { name: string; phone: string };
  biometricsEnrolled?: boolean;
  biometricCredentialId?: string;
  facePhotoUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export const SECTIONS_IVORY_PARK = [
  "Freedom Drive Hub",
  "Swazi Inn Corridors",
  "Rabie Ridge Ascent",
  "Kaalfontein Hub",
  "Extension 2 Park",
  "Tembisa Border",
  "Halfway House Route",
] as const;

export const DEFAULT_CLUB_PROFILES: AthleteProfile[] = [
  {
    id: "profile-asemahle-nkwali",
    name: "Asemahle Nkwali",
    bib: "4",
    phone: "078-555-0404",
    role: "athlete",
    titleNote: "Me, The IT of the team",
    contributionPaid: "R550",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Freedom Drive Hub",
    best4k: "19:12",
    best5k: "24:30",
    targetPace: "4:48/km",
    shoeModel: "Nike Pegasus 40",
    shoeKm: 180,
    emergencyContact: { name: "Nkwali Family", phone: "082-555-0404" },
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-siyavuya-thomas",
    name: "Siyavuya Thomas",
    bib: "1",
    phone: "071-555-0101",
    role: "coach",
    titleNote: "The Original Coach",
    ageGroup: "Veteran (40-49)",
    gender: "M",
    section: "Freedom Drive Hub",
    targetPace: "4:15/km",
    emergencyContact: { name: "Thomas Family", phone: "083-555-0101" },
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-lympson-maifo",
    name: "Lympson Maifo",
    bib: "7",
    phone: "073-555-0707",
    role: "timekeeper",
    titleNote: "Time keeper",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Rabie Ridge Ascent",
    best5k: "20:42",
    targetPace: "4:08/km",
    shoeModel: "Adidas Boston 12",
    shoeKm: 210,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-george-mmonwa",
    name: "George Mmonwa",
    bib: "2",
    phone: "072-555-0202",
    role: "athlete",
    titleNote: "Club 5km Champion (18:21)",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Freedom Drive Hub",
    best5k: "18:21",
    targetPace: "3:40/km",
    shoeModel: "Nike Vaporfly 3",
    shoeKm: 140,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-sibusekile-skhosana",
    name: "Sibusekile Skhosana",
    bib: "3",
    phone: "074-555-0303",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Swazi Inn Corridors",
    best5k: "18:35",
    targetPace: "3:43/km",
    shoeModel: "Puma Deviate Nitro 2",
    shoeKm: 160,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-bennet-molefe",
    name: "Bennet Molefe",
    bib: "5",
    phone: "076-555-0505",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Extension 2 Park",
    best5k: "18:37",
    targetPace: "3:43/km",
    shoeModel: "Asics Novablast 4",
    shoeKm: 190,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-jan-diale",
    name: "Jan Diale",
    bib: "6",
    phone: "079-555-0606",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Kaalfontein Hub",
    best5k: "18:52",
    targetPace: "3:46/km",
    shoeModel: "Saucony Endorphin Pro",
    shoeKm: 220,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-somara-mashamaite",
    name: "Somara Mashamaite",
    bib: "8",
    phone: "073-555-0808",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Rabie Ridge Ascent",
    best5k: "19:00",
    targetPace: "3:48/km",
    shoeModel: "Nike Zoom Rival",
    shoeKm: 250,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-neo-mafa",
    name: "Neo Mafa",
    bib: "10",
    phone: "072-555-1010",
    role: "athlete",
    titleNote: "Monday 4km Winner (15:04)",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Freedom Drive Hub",
    best4k: "15:04",
    best5k: "22:48",
    targetPace: "3:46/km",
    shoeModel: "Nike Pegasus 40",
    shoeKm: 210,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-oscar-notshweleka",
    name: "Oscar Notshweleka",
    bib: "13",
    phone: "071-555-1313",
    role: "athlete",
    titleNote: "Monday 6km Winner (22:21)",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Swazi Inn Corridors",
    best6k: "22:21",
    targetPace: "3:43/km",
    shoeModel: "Puma Velocity Nitro",
    shoeKm: 290,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-sam-matlou",
    name: "Sam Matlou",
    bib: "14",
    phone: "074-555-1414",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Kaalfontein Hub",
    best5k: "22:20",
    targetPace: "4:28/km",
    shoeModel: "Saucony Triumph",
    shoeKm: 340,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-sibusiso-msibi",
    name: "Sibusiso Msibi",
    bib: "15",
    phone: "076-555-1515",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Extension 2 Park",
    best5k: "22:21",
    targetPace: "4:28/km",
    shoeModel: "Brooks Ghost 15",
    shoeKm: 320,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-siyabanga-ndaba",
    name: "Siyabanga Ndaba",
    bib: "16",
    phone: "079-555-1616",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Tembisa Border",
    best5k: "23:26",
    targetPace: "4:41/km",
    shoeModel: "Asics Gel-Cumulus",
    shoeKm: 280,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-gift-molefe",
    name: "Gift Molefe",
    bib: "17",
    phone: "072-555-1717",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Freedom Drive Hub",
    best5k: "24:09",
    targetPace: "4:49/km",
    shoeModel: "Nike Pegasus 39",
    shoeKm: 390,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-khutso-masekwameng",
    name: "Khutso Masekwameng",
    bib: "26",
    phone: "078-555-2626",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Rabie Ridge Ascent",
    best5k: "26:58",
    targetPace: "5:23/km",
    shoeModel: "New Balance 1080",
    shoeKm: 420,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-kingsley-mogadime",
    name: "Kingsley Mogadime",
    bib: "19",
    phone: "073-555-1919",
    role: "athlete",
    titleNote: "Monday 4km 2nd (18:01)",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Swazi Inn Corridors",
    best4k: "18:01",
    best5k: "32:22",
    targetPace: "4:30/km",
    shoeModel: "Nike Zoom Fly 5",
    shoeKm: 310,
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-joseph-phasha",
    name: "Joseph Phasha",
    bib: "30",
    phone: "071-555-3030",
    role: "athlete",
    titleNote: "Subs Paid: R200",
    contributionPaid: "R200",
    ageGroup: "Veteran (40-49)",
    gender: "M",
    section: "Kaalfontein Hub",
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-mpho-chaba",
    name: "Mpho Chaba",
    bib: "31",
    phone: "074-555-3131",
    role: "athlete",
    titleNote: "Subs Paid: R200",
    contributionPaid: "R200",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Extension 2 Park",
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-evidence-maphoru",
    name: "Evidence Maphoru",
    bib: "32",
    phone: "076-555-3232",
    role: "athlete",
    titleNote: "Subs Paid: R200",
    contributionPaid: "R200",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Rabie Ridge Ascent",
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-wendy-kganyago",
    name: "Wendy Kganyago",
    bib: "33",
    phone: "079-555-3333",
    role: "athlete",
    titleNote: "Subs Paid: R200",
    contributionPaid: "R200",
    ageGroup: "Senior (20-39)",
    gender: "F",
    section: "Freedom Drive Hub",
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-seopela-mokiri",
    name: "Seopela Mokiri",
    bib: "35",
    phone: "071-555-3535",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Tembisa Border",
    best4k: "21:42",
    targetPace: "5:25/km",
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-amelia-masola",
    name: "Amelia Masola",
    bib: "20",
    phone: "072-555-2020",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "F",
    section: "Freedom Drive Hub",
    best5k: "24:41",
    targetPace: "4:56/km",
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-sipho-dlamini",
    name: "Sipho Dlamini",
    bib: "12",
    phone: "072-555-1212",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Freedom Drive Hub",
    best5k: "19:35",
    best10k: "41:10",
    targetPace: "3:55/km",
    shoeModel: "Puma Deviate Nitro 2",
    shoeKm: 240,
    emergencyContact: { name: "Bongani Dlamini", phone: "082-555-9901" },
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-thandi-mokoena",
    name: "Thandi Mokoena",
    bib: "11",
    phone: "071-555-1111",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "F",
    section: "Swazi Inn Corridors",
    best5k: "22:15",
    best10k: "46:15",
    targetPace: "4:27/km",
    shoeModel: "Asics Novablast 4",
    shoeKm: 310,
    emergencyContact: { name: "Grace Mokoena", phone: "083-555-9902" },
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-sibusiso-molefe",
    name: "Sibusiso Molefe",
    bib: "9",
    phone: "073-555-0707",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Rabie Ridge Ascent",
    best5k: "18:48",
    best10k: "39:20",
    targetPace: "3:46/km",
    shoeModel: "Nike Vaporfly 3",
    shoeKm: 180,
    emergencyContact: { name: "Zodwa Molefe", phone: "084-555-9903" },
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-thabo-mokoena",
    name: "Thabo Mokoena",
    bib: "24",
    phone: "074-555-2424",
    role: "athlete",
    ageGroup: "Veteran (40-49)",
    gender: "M",
    section: "Kaalfontein Hub",
    best5k: "21:05",
    best10k: "45:15",
    targetPace: "4:32/km",
    shoeModel: "Puma Velocity Nitro 2",
    shoeKm: 685,
    emergencyContact: { name: "Joyce Mokoena", phone: "082-555-9904" },
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-lerato-khumalo",
    name: "Lerato Khumalo",
    bib: "18",
    phone: "076-555-1818",
    role: "athlete",
    ageGroup: "Junior (under 20)",
    gender: "F",
    section: "Extension 2 Park",
    best5k: "25:10",
    best10k: "53:00",
    targetPace: "5:02/km",
    shoeModel: "Adidas Boston 12",
    shoeKm: 195,
    emergencyContact: { name: "Themba Khumalo", phone: "083-555-9905" },
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
  {
    id: "profile-katlego-dlamini",
    name: "Katlego Dlamini",
    bib: "21",
    phone: "079-555-0909",
    role: "athlete",
    ageGroup: "Senior (20-39)",
    gender: "M",
    section: "Tembisa Border",
    best5k: "20:15",
    best10k: "42:50",
    targetPace: "4:03/km",
    shoeModel: "Saucony Endorphin Speed 3",
    shoeKm: 275,
    emergencyContact: { name: "Nandi Dlamini", phone: "082-555-9906" },
    createdAt: 1731900000000,
    updatedAt: 1731900000000,
  },
];

const STORAGE_KEY_CURRENT_ATHLETE = "ipac_current_athlete";
const STORAGE_KEY_ALL_PROFILES = "ipac_athlete_profiles_cache";

/** Load all cached athlete profiles, initialized with defaults */
/** Placeholder profiles that were invented for demos; never offered for sign-in. */
const INVENTED_PROFILE_IDS = new Set(["profile-sipho-dlamini", "profile-thandi-mokoena", "profile-sibusiso-molefe", "profile-thabo-mokoena", "profile-lerato-khumalo", "profile-katlego-dlamini"]);
const REAL_DEFAULTS = () => DEFAULT_CLUB_PROFILES.filter((p) => !INVENTED_PROFILE_IDS.has(p.id));

/** Salted SHA-256 of a PIN (sync, small). Good enough to keep a PIN out of plain sight on the phone. */
export async function hashPin(profileId: string, pin: string): Promise<string> {
  const data = new TextEncoder().encode(`ipac-pin:${profileId}:${pin}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function listClubProfiles(): AthleteProfile[] {
  return rawListClubProfiles().filter((p) => !INVENTED_PROFILE_IDS.has(p.id)).map(({ pin: _plain, ...p }) => p);
}

function rawListClubProfiles(): AthleteProfile[] {
  const DEFAULT_CLUB_PROFILES = REAL_DEFAULTS();
  if (typeof localStorage === "undefined") return [...DEFAULT_CLUB_PROFILES];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ALL_PROFILES);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY_ALL_PROFILES, JSON.stringify(DEFAULT_CLUB_PROFILES));
      return [...DEFAULT_CLUB_PROFILES];
    }
    const parsed: AthleteProfile[] = JSON.parse(raw);
    // Ensure all default profiles exist in cache
    const existingIds = new Set(parsed.map((p) => p.id));
    let updated = false;
    for (const def of DEFAULT_CLUB_PROFILES) {
      if (!existingIds.has(def.id)) {
        parsed.push(def);
        updated = true;
      }
    }
    if (updated) {
      localStorage.setItem(STORAGE_KEY_ALL_PROFILES, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return [...DEFAULT_CLUB_PROFILES];
  }
}

/** Save a profile into the local cache */
export function saveProfileToCache(profile: AthleteProfile): void {
  if (typeof localStorage === "undefined") return;
  try {
    const list = listClubProfiles();
    const idx = list.findIndex((p) => p.id === profile.id);
    if (idx >= 0) {
      list[idx] = profile;
    } else {
      list.push(profile);
    }
    localStorage.setItem(STORAGE_KEY_ALL_PROFILES, JSON.stringify(list));
  } catch {}
}

/** Get currently active signed-in athlete */
export function getCurrentAthlete(): AthleteProfile | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CURRENT_ATHLETE);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Set currently active signed-in athlete */
export function setCurrentAthlete(profile: AthleteProfile | null): void {
  if (typeof localStorage === "undefined") return;
  try {
    if (profile) {
      localStorage.setItem(STORAGE_KEY_CURRENT_ATHLETE, JSON.stringify(profile));
      saveProfileToCache(profile);
    } else {
      localStorage.removeItem(STORAGE_KEY_CURRENT_ATHLETE);
    }
  } catch {}
}

/** Sign out currently active athlete */
export function logoutAthlete(): void {
  setCurrentAthlete(null);
}

/** Register a new athlete and store locally & in Supabase database */
export async function createAthleteProfile(
  input: {
    name: string;
    bib?: string;
    phone?: string;
    pin?: string;
    section?: string;
    ageGroup?: AthleteProfile["ageGroup"];
    gender?: "M" | "F" | "X";
    best5k?: string;
    best10k?: string;
    targetPace?: string;
    shoeModel?: string;
    emergencyName?: string;
    emergencyPhone?: string;
  }
): Promise<AthleteProfile> {
  const trimmedName = input.name.trim();
  if (!trimmedName) throw new Error("Athlete full name is required");

  // Determine or assign bib
  const existing = listClubProfiles();
  let assignedBib = (input.bib || "").trim();
  if (!assignedBib) {
    const numericBibs = existing.map((p) => parseInt(p.bib, 10)).filter((n) => !isNaN(n));
    const nextBib = numericBibs.length ? Math.max(...numericBibs) + 1 : 100;
    assignedBib = String(nextBib);
  }

  const newId = "profile-" + (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString());
  const chosenPin = (input.pin || "").trim();
  const newProfile: AthleteProfile = {
    id: newId,
    name: trimmedName,
    bib: assignedBib,
    phone: (input.phone || "").trim(),
    ...(/^\d{4,6}$/.test(chosenPin) ? { pinHash: await hashPin(newId, chosenPin) } : {}),
    role: "athlete",
    ageGroup: input.ageGroup || "Senior (20-39)",
    gender: input.gender || "M",
    section: input.section || "Freedom Drive Hub",
    best5k: input.best5k || "",
    best10k: input.best10k || "",
    targetPace: input.targetPace || "",
    shoeModel: input.shoeModel || "Road Trainers",
    shoeKm: 0,
    emergencyContact:
      input.emergencyName || input.emergencyPhone
        ? { name: (input.emergencyName || "").trim(), phone: (input.emergencyPhone || "").trim() }
        : undefined,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  setCurrentAthlete(newProfile);

  // Background sync to unified Supabase database
  syncProfileToSupabase(newProfile).catch(() => {});

  return newProfile;
}

/** Quick sign-in by selecting existing athlete from roster */
/**
 * Sign in on this phone. A PIN is always required. The first time an athlete signs in on a phone,
 * the PIN they type becomes their PIN here (only a hash is kept).
 */
export async function quickSignIn(profileId: string, pin?: string): Promise<{ ok: boolean; profile?: AthleteProfile; message?: string; created?: boolean }> {
  const profiles = listClubProfiles();
  const found = profiles.find((p) => p.id === profileId || p.bib === profileId || p.name.toLowerCase() === profileId.toLowerCase());
  if (!found) return { ok: false, message: "Athlete not found in club database" };
  const typed = (pin ?? "").trim();
  if (!/^\d{4,6}$/.test(typed)) return { ok: false, message: "Type your 4 to 6 digit PIN. First time on this phone? Choose a PIN now and remember it." };
  const h = await hashPin(found.id, typed);
  if (found.pinHash) {
    if (found.pinHash !== h) return { ok: false, message: "Incorrect PIN for " + found.name };
    setCurrentAthlete(found);
    return { ok: true, profile: found };
  }
  const withPin = { ...found, pinHash: h, updatedAt: Date.now() };
  saveProfileToCache(withPin);
  setCurrentAthlete(withPin);
  return { ok: true, profile: withPin, created: true };
}

/** Sync profile to Supabase database (The Resident & The Gruvs unified ecosystem) */
export async function syncProfileToSupabase(profile: AthleteProfile): Promise<{ ok: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, message: "Supabase not connected. Saved offline to device." };
  }

  try {
    const payload = {
      id: profile.id.startsWith("profile-") ? undefined : profile.id,
      name: profile.name,
      role: profile.role,
      age_group: profile.ageGroup,
      club_bib: profile.bib,
      contact: profile.phone || "",
      best_5k_sec: profile.best5k ? parseTimeToSeconds(profile.best5k) : null,
      best_10k_sec: profile.best10k ? parseTimeToSeconds(profile.best10k) : null,
      updated_at: new Date().toISOString(),
    };

    const { error } = await client.from(IPAC_TABLES.PROFILES).upsert(payload, { onConflict: "id" });
    if (error) {
      return { ok: false, message: error.message };
    }
    return { ok: true, message: "Synced to The Resident & The Gruvs database" };
  } catch (err) {
    return { ok: false, message: (err as Error).message };
  }
}

function parseTimeToSeconds(timeStr: string): number | null {
  const clean = timeStr.trim();
  const parts = clean.split(":").map(Number);
  if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    return parts[0] * 60 + parts[1];
  }
  return null;
}
