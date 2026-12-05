using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using AegisIam.Api.Models;

namespace AegisIam.Api.Engine;

public sealed partial class SpiffeAuthEngine
{
    [GeneratedRegex(@"^spiffe://([a-z0-9.-]+)/ns/([a-z0-9-]+)/sa/([a-z0-9-]+)$", RegexOptions.CultureInvariant)]
    private static partial Regex SpiffeUriPattern();
    public static IReadOnlyList<AuthMethodPhishingScore> AuthMethods { get; } =
    [
        new(
            "fido2-hardware-passkey",
            "FIDO2 / WebAuthn Hardware Passkey",
            "NIST AAL3",
            99.4,
            99.8,
            100.0,
            100.0,
            true,
            "ECDSA P-256 hardware-bound private key signing TLS origin challenge"),
        new(
            "platform-passkey",
            "Platform Passkey (TPM / Secure Enclave)",
            "NIST AAL3",
            97.2,
            99.5,
            100.0,
            100.0,
            true,
            "OS TPM / Secure Enclave resident WebAuthn credential with origin binding"),
        new(
            "spiffe-svid",
            "SPIFFE X.509 SVID (mTLS Attested)",
            "Workload AAL3",
            99.7,
            99.9,
            100.0,
            100.0,
            true,
            "Short-lived 15m X.509 workload identity certificate rotated by SPIRE Agent"),
        new(
            "totp",
            "Authenticator App TOTP (RFC 6238)",
            "NIST AAL2",
            46.0,
            12.0,
            88.0,
            95.0,
            false,
            "Shared HMAC-SHA1 6-digit code vulnerable to Evilginx2 AiTM real-time relay"),
        new(
            "sms-otp",
            "SMS OTP + Password",
            "NIST AAL1",
            18.5,
            5.0,
            40.0,
            22.0,
            false,
            "Carrier-routed plaintext OTP vulnerable to AiTM phishing and SS7/SIM swap"),
        new(
            "static-api-key",
            "Static 90d API Key / Bearer Secret",
            "Legacy",
            4.0,
            0.0,
            8.0,
            100.0,
            false,
            "Long-lived static bearer string with zero origin binding or auto-rotation"),
    ];

    public static AuthMethodPhishingScore GetAuthMethodScore(string methodId) =>
        AuthMethods.FirstOrDefault(m => string.Equals(m.MethodId, methodId, StringComparison.OrdinalIgnoreCase))
        ?? AuthMethods.First(m => m.MethodId == "sms-otp");

    public SvidRotationResponse EvaluateRotation(SvidRotationRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var activeTtl = Math.Clamp(request.ActiveSvidTtlMinutes <= 0 ? 15 : request.ActiveSvidTtlMinutes, 1, 129_600);
        var staticDays = Math.Clamp(request.StaticKeyTtlDays <= 0 ? 90 : request.StaticKeyTtlDays, 1, 365);
        var staticTtlMinutes = staticDays * 24 * 60;
        var medianPivot = Math.Clamp(request.AttackerMedianPivotMinutes <= 0 ? 45.0 : request.AttackerMedianPivotMinutes, 5.0, 1440.0);
        var trustDomain = string.IsNullOrWhiteSpace(request.TrustDomain) ? EnterpriseTopology.DefaultTrustDomain : request.TrustDomain.Trim();
        var ns = string.IsNullOrWhiteSpace(request.WorkloadNamespace) ? "fin" : request.WorkloadNamespace.Trim();
        var sa = string.IsNullOrWhiteSpace(request.ServiceAccount) ? "ledger-core" : request.ServiceAccount.Trim();

        // Exponential dwell-time hazard rate: P(exploit before expiry) = 1 - exp(-lambda * meanRemainingTTL)
        // where lambda = ln(2) / medianPivot
        var lambda = Math.Log(2.0) / medianPivot;

        var benchmarkSpecs = new (string Id, string Label, int TtlMinutes)[]
        {
            ("spiffe-15m", "SPIFFE X.509 SVID (15m)", 15),
            ("oidc-60m", "Short-Lived OIDC Token (60m)", 60),
            ("iam-24h", "Daily Rotated Cloud IAM (24h)", 1_440),
            ("static-90d", $"Static API Key ({staticDays}d)", staticTtlMinutes),
        };

        var profiles = new List<CredentialExposureProfile>();
        foreach (var (id, label, ttl) in benchmarkSpecs)
        {
            profiles.Add(BuildProfile(id, label, ttl, staticTtlMinutes, lambda));
        }

        if (!benchmarkSpecs.Any(s => s.TtlMinutes == activeTtl))
        {
            profiles.Insert(0, BuildProfile("custom-active", $"Active SPIFFE SVID ({activeTtl}m)", activeTtl, staticTtlMinutes, lambda));
        }

        var activeProfile = BuildProfile("active", $"Active SPIFFE SVID ({activeTtl}m)", activeTtl, staticTtlMinutes, lambda);
        var staticProfile = BuildProfile("static", $"Static API Key ({staticDays}d)", staticTtlMinutes, staticTtlMinutes, lambda);

        var spiffeId = $"spiffe://{trustDomain}/ns/{ns}/sa/{sa}";
        var serialFingerprint = ComputeDeterministicFingerprint($"{spiffeId}|{activeTtl}");

        var sampleSvid = new SvidBundleMetadata(
            SpiffeId: spiffeId,
            TrustDomain: trustDomain,
            SignatureAlgorithm: "ECDSA-P384-SHA384",
            X509TtlSeconds: activeTtl * 60,
            RenewalTriggerSeconds: Math.Max(30, activeTtl * 30),
            JwtSvidTtlSeconds: Math.Min(300, activeTtl * 60),
            AttestationPlugin: "k8s_psat + tpm_devid",
            SerialFingerprint: serialFingerprint);

        return new SvidRotationResponse(
            TrustDomain: trustDomain,
            ActiveSvidTtlMinutes: activeTtl,
            ActiveReductionFactorVsStatic: activeProfile.ReductionFactorVsStatic,
            ActiveExposureReductionPercent: activeProfile.ExposureReductionVsStaticPercent,
            ActiveExploitationProbabilityPercent: activeProfile.ExploitationProbabilityPercent,
            StaticExploitationProbabilityPercent: staticProfile.ExploitationProbabilityPercent,
            SampleSvid: sampleSvid,
            ExposureProfiles: profiles,
            AuthMethodComparison: AuthMethods);
    }

    private static CredentialExposureProfile BuildProfile(
        string id,
        string label,
        int ttlMinutes,
        int staticTtlMinutes,
        double lambda)
    {
        var meanRemaining = Math.Round(ttlMinutes / 2.0, 2);
        var rotationsPerDay = Math.Round(1440.0 / ttlMinutes, 2);
        var exploitProb = Math.Round((1.0 - Math.Exp(-lambda * meanRemaining)) * 100.0, 2);
        var reductionPercent = ttlMinutes >= staticTtlMinutes
            ? 0.0
            : Math.Round((1.0 - ((double)ttlMinutes / staticTtlMinutes)) * 100.0, 3);
        var factor = Math.Round((double)staticTtlMinutes / ttlMinutes, 1);

        var riskTier = ttlMinutes switch
        {
            <= 15 => "ZERO-TRUST-OPTIMAL",
            <= 60 => "LOW-EXPOSURE",
            <= 1_440 => "ELEVATED",
            _ => "CRITICAL-STATIC",
        };

        return new CredentialExposureProfile(
            ProfileId: id,
            Label: label,
            TtlMinutes: ttlMinutes,
            MeanRemainingExposureMinutes: meanRemaining,
            RotationsPerDay: rotationsPerDay,
            ExploitationProbabilityPercent: exploitProb,
            ExposureReductionVsStaticPercent: reductionPercent,
            ReductionFactorVsStatic: factor,
            RiskTier: riskTier);
    }

    private static string ComputeDeterministicFingerprint(string seed)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(seed));
        var sb = new StringBuilder();
        for (var i = 0; i < 8; i++)
        {
            if (i > 0)
            {
                sb.Append(':');
            }

            sb.Append(bytes[i].ToString("X2", CultureInfo.InvariantCulture));
        }

        return sb.ToString();
    }

    public SvidChainVerificationResponse VerifySvidChain(SvidChainVerificationRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var uri = (request.SpiffeId ?? string.Empty).Trim();
        var expectedDomain = string.IsNullOrWhiteSpace(request.ExpectedTrustDomain)
            ? EnterpriseTopology.DefaultTrustDomain
            : request.ExpectedTrustDomain.Trim().ToLowerInvariant();
        var maxAllowedTtl = Math.Max(1, request.MaxAllowedTtlMinutes <= 0 ? 60 : request.MaxAllowedTtlMinutes);
        var chain = request.ChainCertTrustAnchors ?? [];
        var revoked = request.RevokedSerials ?? [];

        var ttlSeconds = Math.Max(0L, request.ExpiresAtEpochSec - request.IssuedAtEpochSec);
        var ttlMinutes = Math.Round(ttlSeconds / 60.0, 2, MidpointRounding.AwayFromZero);
        var remainingSeconds = Math.Max(0L, request.ExpiresAtEpochSec - request.NowEpochSec);
        var needsRotation = ttlSeconds > 0 && remainingSeconds <= ttlSeconds * 0.5;
        var chainDepth = chain.Count;

        var match = SpiffeUriPattern().Match(uri);
        if (!match.Success)
        {
            return new SvidChainVerificationResponse(
                Valid: false,
                ReasonCode: "INVALID_SPIFFE_URI",
                TrustDomain: null,
                WorkloadNamespace: null,
                ServiceAccount: null,
                TtlMinutes: ttlMinutes,
                RemainingSeconds: remainingSeconds,
                NeedsRotation: true,
                ChainDepth: chainDepth);
        }

        var trustDomain = match.Groups[1].Value;
        var workloadNamespace = match.Groups[2].Value;
        var serviceAccount = match.Groups[3].Value;

        if (!string.Equals(trustDomain, expectedDomain, StringComparison.OrdinalIgnoreCase))
        {
            return new SvidChainVerificationResponse(
                false, "TRUST_DOMAIN_MISMATCH", trustDomain, workloadNamespace, serviceAccount,
                ttlMinutes, remainingSeconds, needsRotation, chainDepth);
        }

        if (revoked.Any(s => string.Equals(s, request.SerialNumber.Trim(), StringComparison.OrdinalIgnoreCase)))
        {
            return new SvidChainVerificationResponse(
                false, "SVID_REVOKED", trustDomain, workloadNamespace, serviceAccount,
                ttlMinutes, remainingSeconds, true, chainDepth);
        }

        if (chainDepth < 2 || chainDepth > 4)
        {
            return new SvidChainVerificationResponse(
                false, "INVALID_CHAIN_DEPTH", trustDomain, workloadNamespace, serviceAccount,
                ttlMinutes, remainingSeconds, needsRotation, chainDepth);
        }

        var rootAnchor = chain[^1];
        if (!string.Equals(rootAnchor, request.PinnedRootAnchor, StringComparison.Ordinal))
        {
            return new SvidChainVerificationResponse(
                false, "UNTRUSTED_ROOT_CA", trustDomain, workloadNamespace, serviceAccount,
                ttlMinutes, remainingSeconds, needsRotation, chainDepth);
        }

        if (request.NowEpochSec < request.IssuedAtEpochSec)
        {
            return new SvidChainVerificationResponse(
                false, "SVID_NOT_YET_VALID", trustDomain, workloadNamespace, serviceAccount,
                ttlMinutes, remainingSeconds, false, chainDepth);
        }

        if (request.NowEpochSec >= request.ExpiresAtEpochSec)
        {
            return new SvidChainVerificationResponse(
                false, "SVID_EXPIRED", trustDomain, workloadNamespace, serviceAccount,
                ttlMinutes, 0, true, chainDepth);
        }

        if (ttlMinutes > maxAllowedTtl)
        {
            return new SvidChainVerificationResponse(
                false, "SVID_TTL_CEILING_EXCEEDED", trustDomain, workloadNamespace, serviceAccount,
                ttlMinutes, remainingSeconds, needsRotation, chainDepth);
        }

        return new SvidChainVerificationResponse(
            Valid: true,
            ReasonCode: "MTLS_SVID_VERIFIED",
            TrustDomain: trustDomain,
            WorkloadNamespace: workloadNamespace,
            ServiceAccount: serviceAccount,
            TtlMinutes: ttlMinutes,
            RemainingSeconds: remainingSeconds,
            NeedsRotation: needsRotation,
            ChainDepth: chainDepth);
    }
}
