import { describe, expect, it } from "vitest";
import { AUTH_METHOD_SCORES, evaluateSvidRotation, getAuthMethodScore } from "../spiffeAuthTwin";

describe("SpiffeAuthTwin (SVID Rotation & FIDO2 Passkey Scoring)", () => {
  it("computes exact 8640x exposure reduction for 15m SVID vs 90d static API key", () => {
    const res = evaluateSvidRotation({
      activeSvidTtlMinutes: 15,
      staticKeyTtlDays: 90,
      attackerMedianPivotMinutes: 45,
    });
    expect(res.activeReductionFactorVsStatic).toBe(8640);
    expect(res.activeExposureReductionPercent).toBeGreaterThan(99.98);
    expect(res.activeExploitationProbabilityPercent).toBeLessThan(15);
    expect(res.staticExploitationProbabilityPercent).toBe(100);
  });

  it("includes standard 15m, 60m, 24h, and 90d exposure benchmark profiles", () => {
    const res = evaluateSvidRotation();
    expect(res.exposureProfiles).toHaveLength(4);
    expect(res.exposureProfiles.map((p) => p.ttlMinutes)).toEqual([15, 60, 1440, 129_600]);
  });

  it("prepends custom active profile when non-benchmark TTL is requested", () => {
    const res = evaluateSvidRotation({ activeSvidTtlMinutes: 5 });
    expect(res.exposureProfiles).toHaveLength(5);
    expect(res.exposureProfiles[0].profileId).toBe("custom-active");
    expect(res.exposureProfiles[0].rotationsPerDay).toBe(288);
  });

  it("builds valid SPIFFE URI, renewal trigger at 50% TTL, and deterministic fingerprint", () => {
    const a = evaluateSvidRotation({
      activeSvidTtlMinutes: 15,
      trustDomain: "vault.zurich.ch",
      workloadNamespace: "settlement",
      serviceAccount: "ledger",
    });
    const b = evaluateSvidRotation({
      activeSvidTtlMinutes: 15,
      trustDomain: "vault.zurich.ch",
      workloadNamespace: "settlement",
      serviceAccount: "ledger",
    });
    expect(a.sampleSvid.spiffeId).toBe("spiffe://vault.zurich.ch/ns/settlement/sa/ledger");
    expect(a.sampleSvid.x509TtlSeconds).toBe(900);
    expect(a.sampleSvid.renewalTriggerSeconds).toBe(450);
    expect(a.sampleSvid.serialFingerprint).toBe(b.sampleSvid.serialFingerprint);
    expect(a.sampleSvid.serialFingerprint).toMatch(/^([0-9A-F]{2}:){7}[0-9A-F]{2}$/);
  });

  it("enforces monotonic exploitation probability across increasing TTLs", () => {
    const res = evaluateSvidRotation();
    const sorted = [...res.exposureProfiles].sort((x, y) => x.ttlMinutes - y.ttlMinutes);
    for (let i = 1; i < sorted.length; i += 1) {
      expect(sorted[i].exploitationProbabilityPercent).toBeGreaterThanOrEqual(
        sorted[i - 1].exploitationProbabilityPercent
      );
      expect(sorted[i].meanRemainingExposureMinutes).toBeGreaterThan(
        sorted[i - 1].meanRemainingExposureMinutes
      );
    }
  });

  it("ranks FIDO2 Hardware Passkey > Platform Passkey > TOTP > SMS OTP > Static Key", () => {
    const fido2 = getAuthMethodScore("fido2-hardware-passkey");
    const platform = getAuthMethodScore("platform-passkey");
    const totp = getAuthMethodScore("totp");
    const sms = getAuthMethodScore("sms-otp");
    const staticKey = getAuthMethodScore("static-api-key");

    expect(fido2.cryptographicOriginBound).toBe(true);
    expect(platform.cryptographicOriginBound).toBe(true);
    expect(totp.cryptographicOriginBound).toBe(false);
    expect(sms.cryptographicOriginBound).toBe(false);
    expect(fido2.phishingResistanceScore).toBeGreaterThan(platform.phishingResistanceScore);
    expect(platform.phishingResistanceScore).toBeGreaterThan(totp.phishingResistanceScore);
    expect(totp.phishingResistanceScore).toBeGreaterThan(sms.phishingResistanceScore);
    expect(sms.phishingResistanceScore).toBeGreaterThan(staticKey.phishingResistanceScore);
  });

  it.each([
    ["fido2-hardware-passkey", "NIST AAL3", 99.4],
    ["platform-passkey", "NIST AAL3", 97.2],
    ["spiffe-svid", "Workload AAL3", 99.7],
    ["totp", "NIST AAL2", 46.0],
    ["sms-otp", "NIST AAL1", 18.5],
    ["static-api-key", "Legacy", 4.0],
  ])("returns exact NIST score for %s", (id, aal, score) => {
    const method = getAuthMethodScore(id);
    expect(method.nistAalLevel).toBe(aal);
    expect(method.phishingResistanceScore).toBe(score);
  });

  it("falls back safely to sms-otp on unknown method and clamps non-positive inputs", () => {
    expect(getAuthMethodScore("unknown-factor").methodId).toBe("sms-otp");
    expect(AUTH_METHOD_SCORES).toHaveLength(6);
    const clamped = evaluateSvidRotation({ activeSvidTtlMinutes: -5, staticKeyTtlDays: 0 });
    expect(clamped.activeSvidTtlMinutes).toBe(15);
    expect(clamped.activeReductionFactorVsStatic).toBe(8640);
  });
});
