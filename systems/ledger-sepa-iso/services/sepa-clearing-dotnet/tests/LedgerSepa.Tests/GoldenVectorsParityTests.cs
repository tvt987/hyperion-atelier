using System.Text.Json;
using LedgerSepa.Api.Domain;
using LedgerSepa.Api.Models;
using Xunit;

namespace LedgerSepa.Tests;

public sealed class GoldenVectorsParityTests
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private static GoldenVectorsPayload LoadGoldenVectors()
    {
        DirectoryInfo? dir = new(AppContext.BaseDirectory);
        while (dir is not null)
        {
            string candidate = Path.Combine(dir.FullName, "tests", "golden_vectors.json");
            if (File.Exists(candidate))
            {
                string raw = File.ReadAllText(candidate).TrimStart('\uFEFF');
                GoldenVectorsPayload? parsed = JsonSerializer.Deserialize<GoldenVectorsPayload>(raw, JsonOpts);
                Assert.NotNull(parsed);
                return parsed;
            }
            dir = dir.Parent;
        }

        throw new FileNotFoundException("Could not locate shared tests/golden_vectors.json from test base directory.");
    }

    [Fact]
    public void GoldenVectors_IbanMod97Across12SepaCountries_ExactParity()
    {
        GoldenVectorsPayload golden = LoadGoldenVectors();
        Assert.Equal(12, golden.IbanVectors.Count(v => v.IsValid));

        foreach (GoldenIbanVector vec in golden.IbanVectors)
        {
            IbanValidationResult res = IbanBicValidator.ValidateIban(vec.Input);
            Assert.Equal(vec.IsValid, res.IsValid);
            Assert.Equal(vec.CountryCode, res.CountryCode);
            Assert.Equal(vec.ExpectedLength, res.ExpectedLength);
            Assert.Equal(vec.Mod97Remainder, res.Mod97Remainder);
            Assert.Equal(vec.ErrorCode, res.ErrorCode);
        }
    }

    [Fact]
    public void GoldenVectors_Bic8AndBic11AndCorridorPavilions_ExactParity()
    {
        GoldenVectorsPayload golden = LoadGoldenVectors();
        Assert.Equal(10, IbanBicValidator.EuroCorridorBanks.Count);

        foreach (GoldenBicVector vec in golden.BicVectors)
        {
            BicValidationResult res = IbanBicValidator.ValidateBic(vec.Input);
            Assert.Equal(vec.IsValid, res.IsValid);
            Assert.Equal(vec.NormalizedBic, res.NormalizedBic);
            Assert.Equal(vec.CountryCode, res.CountryCode);
            Assert.Equal(vec.BranchCode, res.BranchCode);
            Assert.Equal(vec.ResolvedBankName, res.ResolvedBankName);
            Assert.Equal(vec.ErrorCode, res.ErrorCode);
        }
    }

    [Fact]
    public void GoldenVectors_SctInstRulebookGuards_Am02AndTm01_ExactParity()
    {
        GoldenVectorsPayload golden = LoadGoldenVectors();

        foreach (GoldenClearingVector vec in golden.ClearingRulebookVectors)
        {
            ClearPaymentResponse res = SepaClearingEngine.ClearPayment(vec.Request);
            Assert.Equal(vec.Expected.Pacs002Status, res.Pacs002Status);
            Assert.Equal(vec.Expected.IsoReasonCode, res.IsoReasonCode);
            Assert.Equal(vec.Expected.MeetsHardEpcLimit, res.MeetsHardEpcLimit);
            if (vec.Expected.MeetsTargetSla.HasValue)
            {
                Assert.Equal(vec.Expected.MeetsTargetSla.Value, res.MeetsTargetSla);
            }
            if (vec.Expected.IsoReasonCode == "TM01")
            {
                Assert.True(res.TotalLatencyMs > 10_000.0);
            }
        }
    }

    [Fact]
    public void GoldenVectors_MultilateralNettingZeroSumAnd76Point3PctCompression_ExactParity()
    {
        GoldenVectorsPayload golden = LoadGoldenVectors();
        GoldenNettingVector vec = golden.MultilateralNettingVector;

        NetLiquidityResponse res = LiquidityNettingEngine.SolveMultilateralNetting(new NetLiquidityRequest(vec.Obligations));
        Assert.Equal(vec.Expected.ObligationCount, res.ObligationCount);
        Assert.Equal(vec.Expected.ActiveBankCount, res.ActiveBankCount);
        Assert.Equal(vec.Expected.GrossLiquidityRequiredEur, res.GrossLiquidityRequiredEur);
        Assert.Equal(vec.Expected.MultilateralNetLiquidityRequiredEur, res.MultilateralNetLiquidityRequiredEur);
        Assert.Equal(vec.Expected.LiquiditySavedVsGrossEur, res.LiquiditySavedVsGrossEur);
        Assert.Equal(vec.Expected.MultilateralSavingsPct, res.MultilateralSavingsPct);
        Assert.Equal(vec.Expected.ZeroSumInvariantResidualEur, res.ZeroSumInvariantResidualEur);
        Assert.Equal(vec.Expected.ZeroSumVerified, res.ZeroSumVerified);

        decimal sumNet = res.BankPositions.Sum(p => p.MultilateralNetPositionEur);
        Assert.Equal(0.00m, sumNet);
    }

    [Fact]
    public void GoldenVectors_FourHopAmlCycleDetection_Rr04Quarantine_ExactParity()
    {
        GoldenVectorsPayload golden = LoadGoldenVectors();
        GoldenAmlVector vec = golden.Aml4HopCycleVector;

        ScreenAmlResponse res = AmlSanctionsEngine.ScreenGraph(new ScreenAmlRequest(vec.Transfers));
        Assert.Equal(vec.Expected.EvaluatedTransfers, res.EvaluatedTransfers);
        Assert.Equal(vec.Expected.QuarantineActivated, res.QuarantineActivated);
        Assert.Equal(vec.Expected.RiskTier, res.RiskTier);
        Assert.Equal(vec.Expected.IsoReasonCode, res.IsoReasonCode);
        Assert.Equal(vec.Expected.CycleCount, res.LayeringCycles.Count);
        Assert.Equal(vec.Expected.HopCount, res.LayeringCycles[0].HopCount);
        Assert.Equal("RR04", res.LayeringCycles[0].IsoReasonCode);
        Assert.Equal(vec.Expected.CycleVolumeEur, res.LayeringCycles[0].CycleVolumeEur);
        Assert.Equal(vec.Expected.RetentionRatio, res.LayeringCycles[0].RetentionRatio);
        Assert.Equal(vec.Expected.QuarantinedTxIds, res.QuarantinedTxIds);
    }

    private sealed record GoldenVectorsPayload(
        string SchemaVersion,
        string System,
        IReadOnlyList<GoldenIbanVector> IbanVectors,
        IReadOnlyList<GoldenBicVector> BicVectors,
        IReadOnlyList<GoldenClearingVector> ClearingRulebookVectors,
        GoldenNettingVector MultilateralNettingVector,
        GoldenAmlVector Aml4HopCycleVector
    );

    private sealed record GoldenIbanVector(
        string Id,
        string Input,
        string CountryCode,
        int ExpectedLength,
        bool IsValid,
        int Mod97Remainder,
        string? ErrorCode
    );

    private sealed record GoldenBicVector(
        string Id,
        string Input,
        bool IsValid,
        string NormalizedBic,
        string CountryCode,
        string BranchCode,
        string? ResolvedBankName,
        string? ErrorCode
    );

    private sealed record GoldenClearingVector(
        string Id,
        ClearPaymentRequest Request,
        GoldenClearingExpected Expected
    );

    private sealed record GoldenClearingExpected(
        string Pacs002Status,
        string? IsoReasonCode,
        bool? MeetsTargetSla,
        bool MeetsHardEpcLimit
    );

    private sealed record GoldenNettingVector(
        string Id,
        IReadOnlyList<NettingObligation> Obligations,
        GoldenNettingExpected Expected
    );

    private sealed record GoldenNettingExpected(
        int ObligationCount,
        int ActiveBankCount,
        decimal GrossLiquidityRequiredEur,
        decimal MultilateralNetLiquidityRequiredEur,
        decimal LiquiditySavedVsGrossEur,
        double MultilateralSavingsPct,
        decimal ZeroSumInvariantResidualEur,
        bool ZeroSumVerified
    );

    private sealed record GoldenAmlVector(
        string Id,
        IReadOnlyList<GraphTransferEdge> Transfers,
        GoldenAmlExpected Expected
    );

    private sealed record GoldenAmlExpected(
        int EvaluatedTransfers,
        bool QuarantineActivated,
        string RiskTier,
        string IsoReasonCode,
        int CycleCount,
        int HopCount,
        decimal CycleVolumeEur,
        double RetentionRatio,
        IReadOnlyList<string> QuarantinedTxIds
    );
}
