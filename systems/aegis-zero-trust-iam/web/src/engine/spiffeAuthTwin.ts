import { DEFAULT_TRUST_DOMAIN } from "./presets";
import type {
  AuthMethodId,
  AuthMethodPhishingScore,
  CredentialExposureProfile,
  SvidChainVerificationRequest,
  SvidChainVerificationResponse,
  SvidRotationRequest,
  SvidRotationResponse,
} from "./types";

export const AUTH_METHOD_SCORES: readonly AuthMethodPhishingScore[] = [
  {
    methodId: "fido2-hardware-passkey",
    label: "FIDO2 / WebAuthn Hardware Passkey",
    nistAalLevel: "NIST AAL3",
    phishingResistanceScore: 99.4,
    aitmProxyResistancePercent: 99.8,
    credentialStuffingResistancePercent: 100.0,
    simSwapResistancePercent: 100.0,
    cryptographicOriginBound: true,
    cryptographicMechanism:
      "ECDSA P-256 hardware-bound private key signing TLS origin challenge",
  },
  {
    methodId: "platform-passkey",
    label: "Platform Passkey (TPM / Secure Enclave)",
    nistAalLevel: "NIST AAL3",
    phishingResistanceScore: 97.2,
    aitmProxyResistancePercent: 99.5,
    credentialStuffingResistancePercent: 100.0,
    simSwapResistancePercent: 100.0,
    cryptographicOriginBound: true,
    cryptographicMechanism:
      "OS TPM / Secure Enclave resident WebAuthn credential with origin binding",
  },
  {
    methodId: "spiffe-svid",
    label: "SPIFFE X.509 SVID (mTLS Attested)",
    nistAalLevel: "Workload AAL3",
    phishingResistanceScore: 99.7,
    aitmProxyResistancePercent: 99.9,
    credentialStuffingResistancePercent: 100.0,
    simSwapResistancePercent: 100.0,
    cryptographicOriginBound: true,
    cryptographicMechanism:
      "Short-lived 15m X.509 workload identity certificate rotated by SPIRE Agent",
  },
  {
    methodId: "totp",
    label: "Authenticator App TOTP (RFC 6238)",
    nistAalLevel: "NIST AAL2",
    phishingResistanceScore: 46.0,
    aitmProxyResistancePercent: 12.0,
    credentialStuffingResistancePercent: 88.0,
    simSwapResistancePercent: 95.0,
    cryptographicOriginBound: false,
    cryptographicMechanism:
      "Shared HMAC-SHA1 6-digit code vulnerable to Evilginx2 AiTM real-time relay",
  },
  {
    methodId: "sms-otp",
    label: "SMS OTP + Password",
    nistAalLevel: "NIST AAL1",
    phishingResistanceScore: 18.5,
    aitmProxyResistancePercent: 5.0,
    credentialStuffingResistancePercent: 40.0,
    simSwapResistancePercent: 22.0,
    cryptographicOriginBound: false,
    cryptographicMechanism:
      "Carrier-routed plaintext OTP vulnerable to AiTM phishing and SS7/SIM swap",
  },
  {
    methodId: "static-api-key",
    label: "Static 90d API Key / Bearer Secret",
    nistAalLevel: "Legacy",
    phishingResistanceScore: 4.0,
    aitmProxyResistancePercent: 0.0,
    credentialStuffingResistancePercent: 8.0,
    simSwapResistancePercent: 100.0,
    cryptographicOriginBound: false,
    cryptographicMechanism:
      "Long-lived static bearer string with zero origin binding or auto-rotation",
  },
];

export function getAuthMethodScore(methodId: AuthMethodId | string): AuthMethodPhishingScore {
  const lower = methodId.toLowerCase();
  return (
    AUTH_METHOD_SCORES.find((m) => m.methodId === lower) ??
    AUTH_METHOD_SCORES.find((m) => m.methodId === "sms-otp")!
  );
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function deterministicFingerprint(seed: string): string {
  // Deterministic 64-bit FNV-1a twin fingerprint formatted as 8 colon-separated hex bytes
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch ^ ((i * 31) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const bytes = [
    (h1 >>> 24) & 0xff,
    (h1 >>> 16) & 0xff,
    (h1 >>> 8) & 0xff,
    h1 & 0xff,
    (h2 >>> 24) & 0xff,
    (h2 >>> 16) & 0xff,
    (h2 >>> 8) & 0xff,
    h2 & 0xff,
  ];
  return bytes.map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(":");
}

function buildProfile(
  profileId: string,
  label: string,
  ttlMinutes: number,
  staticTtlMinutes: number,
  lambda: number
): CredentialExposureProfile {
  const meanRemainingExposureMinutes = roundTo(ttlMinutes / 2, 2);
  const rotationsPerDay = roundTo(1440 / ttlMinutes, 2);
  const exploitationProbabilityPercent = roundTo(
    (1 - Math.exp(-lambda * meanRemainingExposureMinutes)) * 100,
    2
  );
  const exposureReductionVsStaticPercent =
    ttlMinutes >= staticTtlMinutes
      ? 0
      : roundTo((1 - ttlMinutes / staticTtlMinutes) * 100, 3);
  const reductionFactorVsStatic = roundTo(staticTtlMinutes / ttlMinutes, 1);

  const riskTier =
    ttlMinutes <= 15
      ? "ZERO-TRUST-OPTIMAL"
      : ttlMinutes <= 60
        ? "LOW-EXPOSURE"
        : ttlMinutes <= 1440
          ? "ELEVATED"
          : "CRITICAL-STATIC";

  return {
    profileId,
    label,
    ttlMinutes,
    meanRemainingExposureMinutes,
    rotationsPerDay,
    exploitationProbabilityPercent,
    exposureReductionVsStaticPercent,
    reductionFactorVsStatic,
    riskTier,
  };
}

export function evaluateSvidRotation(
  request: SvidRotationRequest = {}
): SvidRotationResponse {
  const activeTtl = Math.min(
    129_600,
    Math.max(1, request.activeSvidTtlMinutes && request.activeSvidTtlMinutes > 0 ? request.activeSvidTtlMinutes : 15)
  );
  const staticDays = Math.min(
    365,
    Math.max(1, request.staticKeyTtlDays && request.staticKeyTtlDays > 0 ? request.staticKeyTtlDays : 90)
  );
  const staticTtlMinutes = staticDays * 24 * 60;
  const medianPivot = Math.min(
    1440,
    Math.max(
      5,
      request.attackerMedianPivotMinutes && request.attackerMedianPivotMinutes > 0
        ? request.attackerMedianPivotMinutes
        : 45
    )
  );
  const trustDomain = (request.trustDomain ?? DEFAULT_TRUST_DOMAIN).trim() || DEFAULT_TRUST_DOMAIN;
  const ns = (request.workloadNamespace ?? "fin").trim() || "fin";
  const sa = (request.serviceAccount ?? "ledger-core").trim() || "ledger-core";

  const lambda = Math.LN2 / medianPivot;

  const specs: Array<{ id: string; label: string; ttl: number }> = [
    { id: "spiffe-15m", label: "SPIFFE X.509 SVID (15m)", ttl: 15 },
    { id: "oidc-60m", label: "Short-Lived OIDC Token (60m)", ttl: 60 },
    { id: "iam-24h", label: "Daily Rotated Cloud IAM (24h)", ttl: 1440 },
    { id: "static-90d", label: `Static API Key (${staticDays}d)`, ttl: staticTtlMinutes },
  ];

  const exposureProfiles = specs.map((s) =>
    buildProfile(s.id, s.label, s.ttl, staticTtlMinutes, lambda)
  );

  if (!specs.some((s) => s.ttl === activeTtl)) {
    exposureProfiles.unshift(
      buildProfile(
        "custom-active",
        `Active SPIFFE SVID (${activeTtl}m)`,
        activeTtl,
        staticTtlMinutes,
        lambda
      )
    );
  }

  const activeProfile = buildProfile(
    "active",
    `Active SPIFFE SVID (${activeTtl}m)`,
    activeTtl,
    staticTtlMinutes,
    lambda
  );
  const staticProfile = buildProfile(
    "static",
    `Static API Key (${staticDays}d)`,
    staticTtlMinutes,
    staticTtlMinutes,
    lambda
  );

  const spiffeId = `spiffe://${trustDomain}/ns/${ns}/sa/${sa}`;

  return {
    trustDomain,
    activeSvidTtlMinutes: activeTtl,
    activeReductionFactorVsStatic: activeProfile.reductionFactorVsStatic,
    activeExposureReductionPercent: activeProfile.exposureReductionVsStaticPercent,
    activeExploitationProbabilityPercent: activeProfile.exploitationProbabilityPercent,
    staticExploitationProbabilityPercent: staticProfile.exploitationProbabilityPercent,
    sampleSvid: {
      spiffeId,
      trustDomain,
      signatureAlgorithm: "ECDSA-P384-SHA384",
      x509TtlSeconds: activeTtl * 60,
      renewalTriggerSeconds: Math.max(30, activeTtl * 30),
      jwtSvidTtlSeconds: Math.min(300, activeTtl * 60),
      attestationPlugin: "k8s_psat + tpm_devid",
      serialFingerprint: deterministicFingerprint(`${spiffeId}|${activeTtl}`),
    },
    exposureProfiles,
    authMethodComparison: [...AUTH_METHOD_SCORES],
  };
}

const SPIFFE_URI_REGEX = /^spiffe:\/\/([a-z0-9.-]+)\/ns\/([a-z0-9-]+)\/sa\/([a-z0-9-]+)$/;

/**
 * Deterministic SPIFFE X.509 SVID & mTLS certificate chain verifier (1:1 parity
 * with .NET 10 SpiffeAuthEngine.VerifySvidChain and tests/golden_vectors.json).
 */
export function verifySvidChain(
  request: SvidChainVerificationRequest
): SvidChainVerificationResponse {
  const uri = (request.spiffeId ?? "").trim();
  const expectedDomain = (request.expectedTrustDomain ?? DEFAULT_TRUST_DOMAIN).trim().toLowerCase();
  const maxAllowedTtl = Math.max(1, request.maxAllowedTtlMinutes ?? 60);
  const chain = request.chainCertTrustAnchors ?? [];
  const revoked = request.revokedSerials ?? [];

  const ttlSeconds = Math.max(0, request.expiresAtEpochSec - request.issuedAtEpochSec);
  const ttlMinutes = roundTo(ttlSeconds / 60, 2);
  const remainingSeconds = Math.max(0, request.expiresAtEpochSec - request.nowEpochSec);
  const needsRotation = ttlSeconds > 0 && remainingSeconds <= ttlSeconds * 0.5;
  const chainDepth = chain.length;

  const match = SPIFFE_URI_REGEX.exec(uri);
  if (!match) {
    return {
      valid: false,
      reasonCode: "INVALID_SPIFFE_URI",
      trustDomain: null,
      workloadNamespace: null,
      serviceAccount: null,
      ttlMinutes,
      remainingSeconds,
      needsRotation: true,
      chainDepth,
    };
  }

  const [, trustDomain, workloadNamespace, serviceAccount] = match;

  if (trustDomain.toLowerCase() !== expectedDomain) {
    return {
      valid: false,
      reasonCode: "TRUST_DOMAIN_MISMATCH",
      trustDomain,
      workloadNamespace,
      serviceAccount,
      ttlMinutes,
      remainingSeconds,
      needsRotation,
      chainDepth,
    };
  }

  if (revoked.some((s) => s.toUpperCase() === request.serialNumber.trim().toUpperCase())) {
    return {
      valid: false,
      reasonCode: "SVID_REVOKED",
      trustDomain,
      workloadNamespace,
      serviceAccount,
      ttlMinutes,
      remainingSeconds,
      needsRotation: true,
      chainDepth,
    };
  }

  if (chainDepth < 2 || chainDepth > 4) {
    return {
      valid: false,
      reasonCode: "INVALID_CHAIN_DEPTH",
      trustDomain,
      workloadNamespace,
      serviceAccount,
      ttlMinutes,
      remainingSeconds,
      needsRotation,
      chainDepth,
    };
  }

  const rootAnchor = chain[chain.length - 1];
  if (rootAnchor !== request.pinnedRootAnchor) {
    return {
      valid: false,
      reasonCode: "UNTRUSTED_ROOT_CA",
      trustDomain,
      workloadNamespace,
      serviceAccount,
      ttlMinutes,
      remainingSeconds,
      needsRotation,
      chainDepth,
    };
  }

  if (request.nowEpochSec < request.issuedAtEpochSec) {
    return {
      valid: false,
      reasonCode: "SVID_NOT_YET_VALID",
      trustDomain,
      workloadNamespace,
      serviceAccount,
      ttlMinutes,
      remainingSeconds,
      needsRotation: false,
      chainDepth,
    };
  }

  if (request.nowEpochSec >= request.expiresAtEpochSec) {
    return {
      valid: false,
      reasonCode: "SVID_EXPIRED",
      trustDomain,
      workloadNamespace,
      serviceAccount,
      ttlMinutes,
      remainingSeconds: 0,
      needsRotation: true,
      chainDepth,
    };
  }

  if (ttlMinutes > maxAllowedTtl) {
    return {
      valid: false,
      reasonCode: "SVID_TTL_CEILING_EXCEEDED",
      trustDomain,
      workloadNamespace,
      serviceAccount,
      ttlMinutes,
      remainingSeconds,
      needsRotation,
      chainDepth,
    };
  }

  return {
    valid: true,
    reasonCode: "MTLS_SVID_VERIFIED",
    trustDomain,
    workloadNamespace,
    serviceAccount,
    ttlMinutes,
    remainingSeconds,
    needsRotation,
    chainDepth,
  };
}
