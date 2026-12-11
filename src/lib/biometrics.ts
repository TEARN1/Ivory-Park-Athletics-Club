import { listClubProfiles, saveProfileToCache, type AthleteProfile } from "./auth";

export interface BiometricCredentialRecord {
  athleteId: string;
  athleteName: string;
  bib: string;
  credentialId: string;
  publicKeyBase64?: string;
  registeredAt: number;
  lastUsedAt?: number;
  deviceType: "platform_biometric" | "face_id" | "touch_id" | "fingerprint" | "simulated";
}

const STORAGE_KEY_BIOMETRIC_CREDENTIALS = "ipac_biometric_credentials";
const STORAGE_KEY_FACE_RECORDS = "ipac_face_biometric_records";

/** Check if WebAuthn / Platform Authenticator is available in the current browser */
export async function isPlatformBiometricsSupported(): Promise<boolean> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    return false;
  }
  try {
    if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function") {
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
    return true;
  } catch {
    return false;
  }
}

/** Check if camera is available for facial biometrics */
export function isCameraAvailable(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

/** List all enrolled biometric credentials */
export function listBiometricCredentials(): BiometricCredentialRecord[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BIOMETRIC_CREDENTIALS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/** Get biometric enrollment record for a specific athlete */
export function getBiometricEnrollment(athleteId: string): BiometricCredentialRecord | null {
  const all = listBiometricCredentials();
  return all.find((c) => c.athleteId === athleteId) || null;
}

/** Save or update biometric enrollment record */
export function saveBiometricCredential(record: BiometricCredentialRecord): void {
  if (typeof localStorage === "undefined") return;
  try {
    const all = listBiometricCredentials();
    const idx = all.findIndex((c) => c.athleteId === record.athleteId || c.credentialId === record.credentialId);
    if (idx >= 0) {
      all[idx] = record;
    } else {
      all.push(record);
    }
    localStorage.setItem(STORAGE_KEY_BIOMETRIC_CREDENTIALS, JSON.stringify(all));
  } catch {}
}

/** Remove biometric enrollment for an athlete */
export function removeBiometricCredential(athleteId: string): void {
  if (typeof localStorage === "undefined") return;
  try {
    const all = listBiometricCredentials();
    const filtered = all.filter((c) => c.athleteId !== athleteId);
    localStorage.setItem(STORAGE_KEY_BIOMETRIC_CREDENTIALS, JSON.stringify(filtered));

    // Also update athlete profile if cached
    const profiles = listClubProfiles();
    const p = profiles.find((x) => x.id === athleteId);
    if (p) {
      p.biometricsEnrolled = false;
      p.biometricCredentialId = undefined;
      saveProfileToCache(p);
    }
  } catch {}
}

/** Helper: Generate random challenge bytes */
function generateRandomChallenge(): Uint8Array {
  const challenge = new Uint8Array(32);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(challenge);
  } else {
    for (let i = 0; i < 32; i++) {
      challenge[i] = Math.floor(Math.random() * 256);
    }
  }
  return challenge;
}

/** Helper: Convert string to Uint8Array */
/** WebAuthn credential ids are base64url text; the browser needs the original bytes back. */
function base64UrlToBytes(id: string): Uint8Array {
  const b64 = id.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((id.length + 3) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function stringToBuffer(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

/** Helper: Convert ArrayBuffer to base64url */
function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Enroll an athlete with WebAuthn platform biometrics (Touch ID, Face ID, Android fingerprint) */
export async function enrollAthleteBiometrics(
  athlete: AthleteProfile
): Promise<{ ok: boolean; message?: string; credential?: BiometricCredentialRecord }> {
  try {
    const isSupported = await isPlatformBiometricsSupported();

    // Check if navigator.credentials.create is available
    if (isSupported && typeof navigator !== "undefined" && navigator.credentials?.create) {
      const challenge = generateRandomChallenge();
      const userId = stringToBuffer(athlete.id);

      const hostname = typeof window !== "undefined" && window.location.hostname ? window.location.hostname : "localhost";

      const publicKeyCredentialCreationOptions: PublicKeyCredentialCreationOptions = {
        challenge: challenge as any,
        rp: {
          name: "Ivory Park Athletics Club",
          id: hostname.includes("localhost") || hostname.includes("127.0.0.1") ? undefined : hostname,
        },
        user: {
          id: userId as any,
          name: athlete.name.toLowerCase().replace(/\s+/g, "_"),
          displayName: `${athlete.name} (Bib ${athlete.bib})`,
        },
        pubKeyCredParams: [
          { alg: -7, type: "public-key" }, // ES256
          { alg: -257, type: "public-key" }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          requireResidentKey: false,
        },
        timeout: 60000,
        attestation: "none",
      };

      const credential = (await navigator.credentials.create({
        publicKey: publicKeyCredentialCreationOptions,
      })) as PublicKeyCredential | null;

      if (!credential) {
        throw new Error("Biometric enrollment was cancelled by athlete");
      }

      const credentialId = credential.id || bufferToBase64(credential.rawId);

      const record: BiometricCredentialRecord = {
        athleteId: athlete.id,
        athleteName: athlete.name,
        bib: athlete.bib,
        credentialId,
        registeredAt: Date.now(),
        lastUsedAt: Date.now(),
        deviceType: "platform_biometric",
      };

      saveBiometricCredential(record);

      // Update athlete profile
      athlete.biometricsEnrolled = true;
      athlete.biometricCredentialId = credentialId;
      saveProfileToCache(athlete);

      return {
        ok: true,
        message: `Biometrics enrolled successfully for ${athlete.name} (Bib ${athlete.bib}). You can now sign in with your fingerprint or face.`,
        credential: record,
      };
    }
    // No fingerprint or face unlock on this phone: do not pretend. The PIN stays the way in.
    return { ok: false, message: "This phone has no fingerprint or face unlock the app can use. Sign in with your PIN instead." };
  } catch (err) {
    return {
      ok: false,
      message: (err as Error).message || "Biometric sensor registration failed",
    };
  }
}

/** Authenticate and identify an athlete using WebAuthn biometrics */
export async function authenticateWithBiometrics(
  targetAthleteId?: string
): Promise<{ ok: boolean; athlete?: AthleteProfile; message?: string }> {
  const credentials = listBiometricCredentials();
  if (credentials.length === 0) {
    return {
      ok: false,
      message: "No biometric credentials enrolled on this device yet. Please register or sign in with your PIN first.",
    };
  }

  // If target athlete is specified, check their specific enrollment
  let targetRecord = targetAthleteId ? credentials.find((c) => c.athleteId === targetAthleteId) : null;

  try {
    const isSupported = await isPlatformBiometricsSupported();

    if (isSupported && typeof navigator !== "undefined" && navigator.credentials?.get) {
      const challenge = generateRandomChallenge();

      const allowCredentials: PublicKeyCredentialDescriptor[] = (targetRecord ? [targetRecord] : credentials).filter((c) => c.deviceType !== "simulated").map((c) => ({
        id: base64UrlToBytes(c.credentialId) as any,
        type: "public-key" as const,
      }));

      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: challenge as any,
          allowCredentials: allowCredentials.length ? allowCredentials : undefined,
          userVerification: "required",
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!assertion) {
        throw new Error("Biometric scan cancelled or not recognized");
      }

      const matchedCred = credentials.find((c) => c.credentialId === assertion.id && c.deviceType !== "simulated");
      if (!matchedCred) throw new Error("That fingerprint is not linked to an athlete on this phone. Use your PIN.");
      const profiles = listClubProfiles();
      const athlete = profiles.find((p) => p.id === matchedCred.athleteId);

      if (!athlete) {
        throw new Error("Biometrics matched, but athlete record not found in club roster");
      }

      // Update last used timestamp
      matchedCred.lastUsedAt = Date.now();
      saveBiometricCredential(matchedCred);

      return {
        ok: true,
        athlete,
        message: `Biometric verification successful: Identified ${athlete.name} (Bib ${athlete.bib}).`,
      };
    }
    return { ok: false, message: "This phone has no fingerprint or face unlock the app can use. Sign in with your PIN instead." };
  } catch (err) {
    return {
      ok: false,
      message: (err as Error).message || "Biometric verification failed",
    };
  }
}

/**
 * Face photos are no longer used to identify athletes: a photo is sensitive personal data
 * (many athletes are children) and a photo match on a phone is not a safe way to sign in.
 * This removes any face photos an older version saved on this phone.
 */
export function purgeStoredFacePhotos(): number {
  if (typeof localStorage === "undefined") return 0;
  let removed = 0;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_FACE_RECORDS);
    if (raw) { removed = (JSON.parse(raw) as unknown[]).length || 0; localStorage.removeItem(STORAGE_KEY_FACE_RECORDS); }
  } catch { localStorage.removeItem(STORAGE_KEY_FACE_RECORDS); }
  for (const p of listClubProfiles()) {
    if (p.facePhotoUrl) { delete p.facePhotoUrl; saveProfileToCache(p); removed++; }
  }
  return removed;
}
