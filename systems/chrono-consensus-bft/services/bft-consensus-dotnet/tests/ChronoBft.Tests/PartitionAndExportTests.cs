using ChronoBft.Api.Engine;
using ChronoBft.Api.Models;
using Xunit;

namespace ChronoBft.Tests;

public sealed class PartitionAndExportTests
{
    private readonly PartitionAnalyzer _analyzer = new();
    private readonly EvidenceExporter _exporter = new(new BftConsensusEngine());

    [Theory]
    [InlineData(4, 1, 3, 2, 1)]
    [InlineData(7, 2, 5, 3, 1)]
    [InlineData(10, 3, 7, 4, 1)]
    [InlineData(13, 4, 9, 5, 1)]
    [InlineData(16, 5, 11, 6, 1)]
    [InlineData(19, 6, 13, 7, 1)]
    [InlineData(22, 7, 15, 8, 1)]
    public void PartitionAnalyzer_ProvesQuorumIntersectionHonestOverlap(
        int n,
        int expectedF,
        int expectedQ,
        int expectedMinIntersection,
        int expectedMinHonestOverlap)
    {
        PartitionMatrixResult result = _analyzer.Analyze(new PartitionMatrixRequest(ValidatorCount: n));

        Assert.Equal(expectedF, result.InvariantProof.MaxFaultsF);
        Assert.Equal(expectedQ, result.InvariantProof.QuorumThreshold);
        Assert.Equal(expectedMinIntersection, result.InvariantProof.MinQuorumIntersection);
        Assert.True(result.InvariantProof.HonestOverlapLowerBound >= expectedMinHonestOverlap);
        Assert.True(result.InvariantProof.IntersectionGuaranteed);
    }

    [Fact]
    public void PartitionAnalyzer_LatencyCurveShowsPbftQuadraticDivergenceOverHotStuff()
    {
        PartitionMatrixResult result = _analyzer.Analyze(new PartitionMatrixRequest(
            ValidatorCount: 13,
            NetworkDelayMs: 120,
            MaxValidatorsForCurve: 40
        ));

        Assert.True(result.LatencyCurve.Count >= 10);
        LatencyScalingPoint smallN = result.LatencyCurve.First();
        LatencyScalingPoint largeN = result.LatencyCurve.Last();

        Assert.True(largeN.PbftLatencyMs > largeN.HotStuffLatencyMs);
        Assert.True(largeN.MessageReductionFactor > smallN.MessageReductionFactor);
        Assert.True(largeN.PbftMessages > largeN.HotStuffMessages * 10);
    }

    [Fact]
    public void PartitionAnalyzer_PhaseDiagramClassifiesAllThreeRegimes()
    {
        PartitionMatrixResult result = _analyzer.Analyze(new PartitionMatrixRequest(ValidatorCount: 13));

        Assert.Contains(result.PhaseDiagram, p => p.Regime == "SAFE_AND_LIVE");
        Assert.Contains(result.PhaseDiagram, p => p.Regime == "SAFE_HALTED");
        Assert.Contains(result.PhaseDiagram, p => p.Regime == "SAFETY_BREACH");

        // 50/50 split with 0 Byzantine nodes cannot form 9/13 quorum -> SAFE_HALTED
        SafetyLivenessPoint split50 = result.PhaseDiagram.Single(p => p.ByzantineCount == 0 && p.PartitionMajorPct == 50);
        Assert.Equal("SAFE_HALTED", split50.Regime);
        Assert.True(split50.SafetyHolds);
        Assert.False(split50.LivenessHolds);

        // 0 Byzantine and 100/0 partition -> SAFE_AND_LIVE
        SafetyLivenessPoint healthy = result.PhaseDiagram.Single(p => p.ByzantineCount == 0 && p.PartitionMajorPct == 100);
        Assert.Equal("SAFE_AND_LIVE", healthy.Regime);
        Assert.True(healthy.SafetyHolds);
        Assert.True(healthy.LivenessHolds);

        // 5 Byzantine in n=13 (>f=4) -> SAFETY_BREACH
        SafetyLivenessPoint breach = result.PhaseDiagram.Single(p => p.ByzantineCount == 5 && p.PartitionMajorPct == 100);
        Assert.Equal("SAFETY_BREACH", breach.Regime);
        Assert.False(breach.SafetyHolds);
    }

    [Fact]
    public void PartitionAnalyzer_InvalidDelayThrows()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            _analyzer.Analyze(new PartitionMatrixRequest(ValidatorCount: 13, NetworkDelayMs: 9999)));
    }

    [Fact]
    public void EvidenceExporter_GeneratesValidCometBftGenesisAndSlashingEvidence()
    {
        EvidenceExportBundle bundle = _exporter.Export(new ExportEvidenceRequest(
            ValidatorCount: 13,
            ChainId: "chrono-bft-audit-1",
            View: 6,
            Height: 500,
            EquivocatingCount: 2,
            TargetLeader: true,
            Seed: 42
        ));

        Assert.Equal("cometbft-v0.38-hotstuff-v3.0", bundle.FormatVersion);
        Assert.Equal(64, bundle.BundleChecksumSha256.Length);
        Assert.Equal("chrono-bft-audit-1", bundle.CometBftGenesis.ChainId);
        Assert.Equal("500", bundle.CometBftGenesis.InitialHeight);
        Assert.Equal(13, bundle.CometBftGenesis.Validators.Count);
        Assert.Equal(2, bundle.SlashingEvidenceBundle.Count);
        Assert.All(bundle.SlashingEvidenceBundle, item =>
        {
            Assert.Equal("tendermint/DuplicateVoteEvidence", item.Type);
            Assert.Equal(1200, item.SlashBps);
            Assert.NotEqual(item.VoteA.BlockHash, item.VoteB.BlockHash);
            Assert.True(item.BurnedStake > 0);
        });
    }

    [Fact]
    public void EvidenceExporter_ZeroEquivocatorsExportsCleanGenesisWithoutFraudProofs()
    {
        EvidenceExportBundle bundle = _exporter.Export(new ExportEvidenceRequest(
            ValidatorCount: 7,
            ChainId: "chrono-clean-1",
            EquivocatingCount: 0
        ));

        Assert.Equal(7, bundle.CometBftGenesis.Validators.Count);
        Assert.Empty(bundle.SlashingEvidenceBundle);
        Assert.True(bundle.QuorumInvariant.SafetyProven);
    }

    [Fact]
    public void EvidenceExporter_ChecksumIsDeterministic()
    {
        ExportEvidenceRequest req = new(ValidatorCount: 10, ChainId: "chrono-det-1", View: 3, Height: 250, EquivocatingCount: 1, Seed: 7);
        EvidenceExportBundle first = _exporter.Export(req);
        EvidenceExportBundle second = _exporter.Export(req);

        Assert.Equal(first.BundleChecksumSha256, second.BundleChecksumSha256);
    }
}
