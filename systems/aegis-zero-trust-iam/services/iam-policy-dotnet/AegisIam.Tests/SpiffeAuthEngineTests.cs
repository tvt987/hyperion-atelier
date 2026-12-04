using AegisIam.Api.Engine;
using AegisIam.Api.Models;
using Xunit;

namespace AegisIam.Tests;

public sealed class SpiffeAuthEngineTests
{
    private readonly SpiffeAuthEngine _engine = new();

    [Fact]
    public void Svid15mVsStatic90d_ComputesExact8640xReductionFactor()
    {
        var result = _engine.EvaluateRotation(new SvidRotationRequest(
            ActiveSvidTtlMinutes: 15,
            StaticKeyTtlDays: 90,
            AttackerMedianPivotMinutes: 45.0));

        Assert.Equal(8640.0, result.ActiveReductionFactorVsStatic);
        Assert.True(result.ActiveExposureReductionPercent > 99.98);
        Assert.True(result.ActiveExploitationProbabilityPercent < 15.0);
        Assert.Equal(100.0, result.StaticExploitationProbabilityPercent);
    }

    [Fact]
    public void ExposureProfiles_ContainStandard15m60m24h90dBenchmarks()
    {
        var result = _engine.EvaluateRotation(new SvidRotationRequest());

        Assert.Equal(4, result.ExposureProfiles.Count);
        Assert.Contains(result.ExposureProfiles, p => p.TtlMinutes == 15 && p.RiskTier == "ZERO-TRUST-OPTIMAL");
        Assert.Contains(result.ExposureProfiles, p => p.TtlMinutes == 60 && p.RiskTier == "LOW-EXPOSURE");
        Assert.Contains(result.ExposureProfiles, p => p.TtlMinutes == 1440 && p.RiskTier == "ELEVATED");
        Assert.Contains(result.ExposureProfiles, p => p.TtlMinutes == 129_600 && p.RiskTier == "CRITICAL-STATIC");
    }

    [Fact]
    public void CustomSvidTtl_PrependsCustomProfileForComparison()
    {
        var result = _engine.EvaluateRotation(new SvidRotationRequest(ActiveSvidTtlMinutes: 5));

        Assert.Equal(5, result.ExposureProfiles.Count);
        Assert.Equal("custom-active", result.ExposureProfiles[0].ProfileId);
        Assert.Equal(5, result.ExposureProfiles[0].TtlMinutes);
        Assert.Equal(288.0, result.ExposureProfiles[0].RotationsPerDay);
    }

    [Fact]
    public void SampleSvidMetadata_BuildsValidSpiffeUriAndRenewalAtHalfTtl()
    {
        var result = _engine.EvaluateRotation(new SvidRotationRequest(
            ActiveSvidTtlMinutes: 15,
            TrustDomain: "vault.swiss.bank",
            WorkloadNamespace: "payments",
            ServiceAccount: "settlement-api"));

        Assert.Equal("spiffe://vault.swiss.bank/ns/payments/sa/settlement-api", result.SampleSvid.SpiffeId);
        Assert.Equal(900, result.SampleSvid.X509TtlSeconds);
        Assert.Equal(450, result.SampleSvid.RenewalTriggerSeconds);
        Assert.Equal(300, result.SampleSvid.JwtSvidTtlSeconds);
        Assert.Equal("ECDSA-P384-SHA384", result.SampleSvid.SignatureAlgorithm);
        Assert.Equal(23, result.SampleSvid.SerialFingerprint.Length); // 8 hex bytes with 7 colons
    }

    [Fact]
    public void SerialFingerprint_IsDeterministicAcrossCalls()
    {
        var a = _engine.EvaluateRotation(new SvidRotationRequest(ActiveSvidTtlMinutes: 15));
        var b = _engine.EvaluateRotation(new SvidRotationRequest(ActiveSvidTtlMinutes: 15));

        Assert.Equal(a.SampleSvid.SerialFingerprint, b.SampleSvid.SerialFingerprint);
    }

    [Fact]
    public void ExploitationProbability_IncreasesMonotonicallyWithTtl()
    {
        var result = _engine.EvaluateRotation(new SvidRotationRequest());
        var ordered = result.ExposureProfiles.OrderBy(p => p.TtlMinutes).ToList();

        for (var i = 1; i < ordered.Count; i++)
        {
            Assert.True(ordered[i].ExploitationProbabilityPercent >= ordered[i - 1].ExploitationProbabilityPercent);
            Assert.True(ordered[i].MeanRemainingExposureMinutes > ordered[i - 1].MeanRemainingExposureMinutes);
        }
    }

    [Fact]
    public void AuthMethods_Fido2HardwarePasskeyOutscoresTotpAndSmsOtp()
    {
        var fido2 = SpiffeAuthEngine.GetAuthMethodScore("fido2-hardware-passkey");
        var platform = SpiffeAuthEngine.GetAuthMethodScore("platform-passkey");
        var totp = SpiffeAuthEngine.GetAuthMethodScore("totp");
        var sms = SpiffeAuthEngine.GetAuthMethodScore("sms-otp");
        var staticKey = SpiffeAuthEngine.GetAuthMethodScore("static-api-key");

        Assert.True(fido2.CryptographicOriginBound);
        Assert.True(platform.CryptographicOriginBound);
        Assert.False(totp.CryptographicOriginBound);
        Assert.False(sms.CryptographicOriginBound);
        Assert.False(staticKey.CryptographicOriginBound);

        Assert.True(fido2.PhishingResistanceScore > platform.PhishingResistanceScore);
        Assert.True(platform.PhishingResistanceScore > totp.PhishingResistanceScore);
        Assert.True(totp.PhishingResistanceScore > sms.PhishingResistanceScore);
        Assert.True(sms.PhishingResistanceScore > staticKey.PhishingResistanceScore);
    }

    [Theory]
    [InlineData("fido2-hardware-passkey", "NIST AAL3", 99.4)]
    [InlineData("platform-passkey", "NIST AAL3", 97.2)]
    [InlineData("totp", "NIST AAL2", 46.0)]
    [InlineData("sms-otp", "NIST AAL1", 18.5)]
    [InlineData("static-api-key", "Legacy", 4.0)]
    public void AuthMethodLookup_ReturnsExpectedNistScores(string methodId, string expectedAal, double expectedScore)
    {
        var method = SpiffeAuthEngine.GetAuthMethodScore(methodId);

        Assert.Equal(expectedAal, method.NistAalLevel);
        Assert.Equal(expectedScore, method.PhishingResistanceScore);
    }

    [Fact]
    public void UnknownAuthMethod_FallsBackSafelyToSmsOtp()
    {
        var fallback = SpiffeAuthEngine.GetAuthMethodScore("unknown-legacy-scheme");

        Assert.Equal("sms-otp", fallback.MethodId);
    }

    [Theory]
    [InlineData(-10, 0, -5)]
    [InlineData(0, -1, 0)]
    public void NonPositiveInputs_ClampToSafeDefaults(int ttl, int staticDays, double pivot)
    {
        var result = _engine.EvaluateRotation(new SvidRotationRequest(ttl, staticDays, pivot));

        Assert.Equal(15, result.ActiveSvidTtlMinutes);
        Assert.Equal(8640.0, result.ActiveReductionFactorVsStatic);
    }
}
