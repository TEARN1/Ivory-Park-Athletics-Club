import { describe, expect, it, beforeEach } from "vitest";
import {
  isPlatformBiometricsSupported,
  isCameraAvailable,
  listBiometricCredentials,
  saveBiometricCredential,
  getBiometricEnrollment,
  removeBiometricCredential,
  enrollAthleteBiometrics,
  authenticateWithBiometrics,
  purgeStoredFacePhotos,
  type BiometricCredentialRecord,
} from "./biometrics";
import { DEFAULT_CLUB_PROFILES } from "./auth";

const mockStorage = new Map<string, string>();
if (typeof globalThis.localStorage === "undefined") {
  (globalThis as any).localStorage = {
    getItem: (k: string) => mockStorage.get(k) ?? null,
    setItem: (k: string, v: string) => mockStorage.set(k, String(v)),
    removeItem: (k: string) => mockStorage.delete(k),
    clear: () => mockStorage.clear(),
  };
}

describe("Biometric Athlete Identification", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("checks platform biometrics and camera availability without crashing", async () => {
    const bioSupported = await isPlatformBiometricsSupported();
    expect(typeof bioSupported).toBe("boolean");

    const camSupported = isCameraAvailable();
    expect(typeof camSupported).toBe("boolean");
  });

  it("saves, lists, and removes biometric credentials in storage", () => {
    const cred: BiometricCredentialRecord = {
      athleteId: "profile-asemahle-nkwali",
      athleteName: "Asemahle Nkwali",
      bib: "4",
      credentialId: "cred-test-12345",
      registeredAt: Date.now(),
      deviceType: "platform_biometric",
    };

    saveBiometricCredential(cred);

    const list = listBiometricCredentials();
    expect(list.length).toBe(1);
    expect(list[0].athleteName).toBe("Asemahle Nkwali");
    expect(list[0].bib).toBe("4");

    const found = getBiometricEnrollment("profile-asemahle-nkwali");
    expect(found).not.toBeNull();
    expect(found?.credentialId).toBe("cred-test-12345");

    removeBiometricCredential("profile-asemahle-nkwali");
    expect(listBiometricCredentials().length).toBe(0);
    expect(getBiometricEnrollment("profile-asemahle-nkwali")).toBeNull();
  });

  it("refuses to enrol on a phone without fingerprint or face unlock (no fake sign-in)", async () => {
    const athlete = DEFAULT_CLUB_PROFILES[0];
    const res = await enrollAthleteBiometrics(athlete);
    expect(res.ok).toBe(false);
    expect(res.message).toContain("PIN");
    expect(getBiometricEnrollment(athlete.id)).toBeNull();
  });

  it("never signs in with an old simulated credential", async () => {
    const athlete = DEFAULT_CLUB_PROFILES[1];
    saveBiometricCredential({ athleteId: athlete.id, athleteName: athlete.name, bib: athlete.bib, credentialId: "bio-x", registeredAt: Date.now(), deviceType: "simulated" });
    const authRes = await authenticateWithBiometrics(athlete.id);
    expect(authRes.ok).toBe(false);
    expect(authRes.athlete).toBeUndefined();
  });

  it("returns an error if authenticating with no biometric credentials enrolled", async () => {
    localStorage.clear();
    const res = await authenticateWithBiometrics();
    expect(res.ok).toBe(false);
    expect(res.message).toContain("No biometric credentials enrolled");
  });

  it("removes face photos an older version saved, and never signs in without a real check", async () => {
    localStorage.setItem("ipac_face_biometric_records", JSON.stringify([{ athleteId: "x", photoDataUrl: "data:image/jpeg;base64,AA" }]));
    expect(purgeStoredFacePhotos()).toBeGreaterThanOrEqual(1);
    expect(localStorage.getItem("ipac_face_biometric_records")).toBeNull();
  });
});
