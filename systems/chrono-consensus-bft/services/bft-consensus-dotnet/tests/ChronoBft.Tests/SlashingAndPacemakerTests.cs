using ChronoBft.Api.Engine;
using ChronoBft.Api.Models;
using Xunit;

namespace ChronoBft.Tests;

public sealed class SlashingAndPacemakerTests
{
    private readonly BftConsensusEngine _engine = new();

    [Fact]
    public void Pacemaker_SilentLeaderTriggersViewChangeAndRecovers()
    {
        RoundExecutionResult result = _engine.RunRound(new RunRoundRequest(
            ValidatorCount: 13,
            View: 3,
            Height: 110,
            NetworkDelayMs: 120,
            SilentLeader: true
        ));

        Assert.True(result.Pacemaker.Triggered);
        Assert.True(result.Pacemaker.Recovered);
        Assert.Equal("VLD-03", result.Pacemaker.OriginalLeaderId);
        Assert.Equal("VLD-04", result.Pacemaker.ActiveLeaderId);
        Assert.Equal(4, result.Pacemaker.EffectiveView);
        Assert.Equal(360, result.Pacemaker.TimeoutMs);
        Assert.StartsWith("0xtc_", result.Pacemaker.TimeoutCertificateHash);
        Assert.True(result.Metrics.Committed);
        Assert.Equal("SILENT", result.Validators[2].Status);
        Assert.Equal("LEADER", result.Validators[3].Status);
    }

    [Theory]
    [InlineData(0, 360)]
    [InlineData(1, 540)]
    [InlineData(2, 810)]
    [InlineData(3, 1215)]
    public void Pacemaker_ExponentialBackoffScalesWithConsecutiveTimeouts(int prevTimeouts, int expectedTimeoutMs)
    {
        RoundExecutionResult result = _engine.RunRound(new RunRoundRequest(
            ValidatorCount: 10,
            View: 2,
            NetworkDelayMs: 120,
            SilentLeader: true,
            ConsecutiveTimeouts: prevTimeouts
        ));

        Assert.Equal(expectedTimeoutMs, result.Pacemaker.TimeoutMs);
        Assert.Equal(prevTimeouts + 1, result.Pacemaker.ConsecutiveTimeouts);
    }

    [Fact]
    public void Pacemaker_SilentLeaderPlusFByzantineStallsSafely()
    {
        // n=7, f=2; 2 Byzantine + 1 silent leader = 3 unavailable -> only 4 honest < 5 quorum
        RoundExecutionResult result = _engine.RunRound(new RunRoundRequest(
            ValidatorCount: 7,
            View: 1,
            SilentLeader: true,
            ByzantineCount: 2
        ));

        Assert.True(result.Pacemaker.Triggered);
        Assert.False(result.Pacemaker.Recovered);
        Assert.False(result.Metrics.Committed);
        Assert.True(result.ProtocolInvariant.SafetyProven);
    }

    [Theory]
    [InlineData(1, 4, 5.0)]
    [InlineData(2, 4, 12.0)]
    [InlineData(3, 4, 19.0)]
    [InlineData(4, 4, 26.0)]
    [InlineData(5, 4, 33.0)]
    [InlineData(8, 4, 33.0)]
    public void CorrelatedSlashing_ScalesStrictlyWithin5To33Percent(int equivocators, int f, double expectedSlashPct)
    {
        double slash = BftConsensusEngine.ComputeCorrelatedSlashPercent(equivocators, f);
        Assert.Equal(expectedSlashPct, slash);
        Assert.InRange(slash, 5.0, 33.0);
    }

    [Fact]
    public void InjectByzantine_SingleEquivocatorSlashesFivePercentAndTombstones()
    {
        ByzantineInjectionResult res = _engine.InjectByzantine(new InjectByzantineRequest(
            ValidatorCount: 13,
            View: 4,
            Height: 150,
            EquivocatingCount: 1,
            TargetLeader: true,
            AttackType: "EQUIVOCATION"
        ));

        EquivocationFraudProof proof = Assert.Single(res.FraudProofs);
        Assert.Equal("VLD-04", proof.ValidatorId);
        Assert.True(proof.VerifiedConflict);
        Assert.NotEqual(proof.VoteA.BlockHash, proof.VoteB.BlockHash);
        Assert.Equal(proof.VoteA.Height, proof.VoteB.Height);
        Assert.Equal(proof.VoteA.View, proof.VoteB.View);
        Assert.Equal(proof.VoteA.Phase, proof.VoteB.Phase);
        Assert.Equal(5.0, proof.SlashPercent);
        Assert.Equal(proof.PreSlashStake - proof.SlashedStake, proof.PostSlashStake);
        Assert.True(proof.Tombstoned);
        Assert.True(res.SlashingSummary.SafetyPreserved);
        Assert.False(res.SlashingSummary.ForkRiskDetected);
        Assert.True(res.PostAttackRound.Pacemaker.Triggered);
        Assert.Equal("VLD-05", res.PostAttackRound.Pacemaker.ActiveLeaderId);
        Assert.True(res.PostAttackRound.Metrics.Committed);
    }

    [Fact]
    public void InjectByzantine_CoalitionOfThreeIn13NodesSlashes19PercentAndRecovers()
    {
        ByzantineInjectionResult res = _engine.InjectByzantine(new InjectByzantineRequest(
            ValidatorCount: 13,
            View: 2,
            Height: 160,
            EquivocatingCount: 3,
            TargetLeader: true
        ));

        Assert.Equal(3, res.FraudProofs.Count);
        Assert.Equal(19.0, res.SlashingSummary.CorrelatedSlashPercent);
        Assert.Equal(10, res.SlashingSummary.ActiveValidatorsRemaining);
        Assert.True(res.SlashingSummary.SafetyPreserved);
        Assert.True(res.PostAttackRound.Metrics.Committed);
        Assert.Equal(3, res.PostAttackRound.Validators.Count(v => v.Status == "TOMBSTONED"));
    }

    [Fact]
    public void InjectByzantine_CoalitionExceedingFTriggers33PercentSlashAndForkRisk()
    {
        // n=13, f=4; 5 equivocators > f
        ByzantineInjectionResult res = _engine.InjectByzantine(new InjectByzantineRequest(
            ValidatorCount: 13,
            View: 1,
            Height: 170,
            EquivocatingCount: 5,
            TargetLeader: true
        ));

        Assert.Equal(5, res.FraudProofs.Count);
        Assert.Equal(33.0, res.SlashingSummary.CorrelatedSlashPercent);
        Assert.False(res.SlashingSummary.SafetyPreserved);
        Assert.True(res.SlashingSummary.ForkRiskDetected);
        Assert.False(res.PostAttackRound.Metrics.Committed);
    }

    [Fact]
    public void InjectByzantine_SilentLeaderModeProducesZeroSlashingAndPacemakerRecovery()
    {
        ByzantineInjectionResult res = _engine.InjectByzantine(new InjectByzantineRequest(
            ValidatorCount: 10,
            View: 5,
            Height: 180,
            EquivocatingCount: 1,
            TargetLeader: true,
            AttackType: "SILENT_LEADER"
        ));

        Assert.Empty(res.FraudProofs);
        Assert.Equal(0.0, res.SlashingSummary.CorrelatedSlashPercent);
        Assert.Equal(0L, res.SlashingSummary.TotalBurnedStake);
        Assert.True(res.PostAttackRound.Pacemaker.Triggered);
        Assert.True(res.PostAttackRound.Pacemaker.Recovered);
        Assert.True(res.PostAttackRound.Metrics.Committed);
    }

    [Fact]
    public void InjectByzantine_CombinedAttackSlashesAndRotatesLeader()
    {
        ByzantineInjectionResult res = _engine.InjectByzantine(new InjectByzantineRequest(
            ValidatorCount: 13,
            View: 3,
            Height: 190,
            EquivocatingCount: 2,
            TargetLeader: true,
            AttackType: "COMBINED"
        ));

        Assert.Equal("COMBINED", res.SlashingSummary.AttackType);
        Assert.Equal(2, res.FraudProofs.Count);
        Assert.Equal(12.0, res.SlashingSummary.CorrelatedSlashPercent);
        Assert.True(res.PostAttackRound.Pacemaker.Triggered);
        Assert.True(res.PostAttackRound.Metrics.Committed);
    }

    [Fact]
    public void InjectByzantine_NonLeaderEquivocationDoesNotTriggerPacemaker()
    {
        ByzantineInjectionResult res = _engine.InjectByzantine(new InjectByzantineRequest(
            ValidatorCount: 13,
            View: 1,
            Height: 200,
            EquivocatingCount: 2,
            TargetLeader: false,
            AttackType: "EQUIVOCATION"
        ));

        Assert.DoesNotContain(res.FraudProofs, p => p.ValidatorId == "VLD-01");
        Assert.False(res.PostAttackRound.Pacemaker.Triggered);
        Assert.Equal("VLD-01", res.PostAttackRound.Pacemaker.ActiveLeaderId);
        Assert.True(res.PostAttackRound.Metrics.Committed);
    }

    [Fact]
    public void InjectByzantine_InvalidAttackTypeOrCount_ThrowsArgumentException()
    {
        Assert.Throws<ArgumentException>(() => _engine.InjectByzantine(new InjectByzantineRequest(
            ValidatorCount: 7,
            EquivocatingCount: 1,
            AttackType: "UNKNOWN_VECTOR"
        )));

        Assert.Throws<ArgumentOutOfRangeException>(() => _engine.InjectByzantine(new InjectByzantineRequest(
            ValidatorCount: 7,
            EquivocatingCount: 0
        )));
    }
}
