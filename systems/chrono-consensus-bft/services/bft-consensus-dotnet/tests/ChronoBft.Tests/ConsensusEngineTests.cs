using ChronoBft.Api.Engine;
using ChronoBft.Api.Models;
using Xunit;

namespace ChronoBft.Tests;

public sealed class ConsensusEngineTests
{
    private readonly BftConsensusEngine _engine = new();

    [Theory]
    [InlineData(4, 1, 3)]
    [InlineData(7, 2, 5)]
    [InlineData(10, 3, 7)]
    [InlineData(13, 4, 9)]
    [InlineData(16, 5, 11)]
    [InlineData(19, 6, 13)]
    [InlineData(22, 7, 15)]
    public void QuorumMath_FollowsThreeFPlusOneInvariant(int n, int expectedF, int expectedQuorum)
    {
        Assert.Equal(expectedF, BftConsensusEngine.ComputeMaxFaults(n));
        Assert.Equal(expectedQuorum, BftConsensusEngine.ComputeQuorumThreshold(n));
        Assert.True(n >= 3 * expectedF + 1);
    }

    [Theory]
    [InlineData(4)]
    [InlineData(7)]
    [InlineData(10)]
    [InlineData(13)]
    [InlineData(16)]
    [InlineData(19)]
    [InlineData(22)]
    public void GenesisValidators_WorstCaseTwoFPlusOneSubsetExceedsTwoThirdsStake(int n)
    {
        IReadOnlyList<ValidatorState> validators = BftConsensusEngine.CreateGenesisValidators(n, seed: 42);
        int q = BftConsensusEngine.ComputeQuorumThreshold(n);
        long totalStake = validators.Sum(v => v.InitialStake);
        long stakeThreshold = BftConsensusEngine.ComputeStakeQuorumThreshold(totalStake);

        long smallestQuorumStake = validators
            .OrderBy(v => v.InitialStake)
            .Take(q)
            .Sum(v => v.InitialStake);

        Assert.Equal(n, validators.Count);
        Assert.True(smallestQuorumStake >= stakeThreshold,
            $"For n={n}, smallest {q}-subset stake {smallestQuorumStake} must be >= {stakeThreshold}");
    }

    [Fact]
    public void RunRound_Nominal13Validators_CommitsAllFourPhases()
    {
        RoundExecutionResult result = _engine.RunRound(new RunRoundRequest(ValidatorCount: 13, View: 1, Height: 100));

        Assert.True(result.Metrics.Committed);
        Assert.True(result.Metrics.SafeNodeVerified);
        Assert.Equal(4, result.Phases.Count);
        Assert.All(result.Phases, phase =>
        {
            Assert.True(phase.QuorumMet);
            Assert.Equal(13, phase.SignerCount);
            Assert.StartsWith("0xagg_", phase.BlsAggregateSignature);
            Assert.Equal("1111111111111", phase.SignerBitmask);
        });
        Assert.NotEmpty(result.Metrics.CommittedBlockHash);
        Assert.Equal(result.Phases[1].BlsAggregateSignature, result.Metrics.LockedQcHash);
        Assert.Equal(result.Phases[3].BlsAggregateSignature, result.Metrics.HighQcHash);
    }

    [Fact]
    public void RunRound_IsDeterministicAcrossIdenticalRequests()
    {
        RunRoundRequest req = new(ValidatorCount: 13, View: 5, Height: 210, NetworkDelayMs: 140, Seed: 77);
        RoundExecutionResult a = _engine.RunRound(req);
        RoundExecutionResult b = _engine.RunRound(req);

        Assert.Equal(a.Metrics.CommittedBlockHash, b.Metrics.CommittedBlockHash);
        Assert.Equal(a.Metrics.LockedQcHash, b.Metrics.LockedQcHash);
        Assert.Equal(a.Phases[0].BlsAggregateSignature, b.Phases[0].BlsAggregateSignature);
        Assert.Equal(a.Validators[0].BlsPublicKey, b.Validators[0].BlsPublicKey);
    }

    [Fact]
    public void RunRound_WithExactlyFByzantineFaults_StillCommitsSafely()
    {
        // n=13 -> f=4, 9 honest nodes remain == 2f+1
        RoundExecutionResult result = _engine.RunRound(new RunRoundRequest(
            ValidatorCount: 13,
            View: 2,
            Height: 105,
            ByzantineCount: 4
        ));

        Assert.True(result.ProtocolInvariant.SafetyProven);
        Assert.True(result.ProtocolInvariant.LivenessPossible);
        Assert.True(result.Metrics.Committed);
        Assert.Equal(9, result.Phases[0].SignerCount);
    }

    [Fact]
    public void RunRound_WithFPlusOneByzantineFaults_FailsQuorumAndFlagsSafety()
    {
        // n=13 -> f=4; 5 Byzantine leaves only 8 honest < 9 quorum
        RoundExecutionResult result = _engine.RunRound(new RunRoundRequest(
            ValidatorCount: 13,
            View: 2,
            Height: 105,
            ByzantineCount: 5
        ));

        Assert.False(result.ProtocolInvariant.SafetyProven);
        Assert.False(result.ProtocolInvariant.LivenessPossible);
        Assert.False(result.Metrics.Committed);
        Assert.Equal(string.Empty, result.Metrics.CommittedBlockHash);
        Assert.All(result.Phases, p => Assert.False(p.QuorumMet));
    }

    [Fact]
    public void RunRound_HotStuffMessagesAreLinearAndStrictlyLessThanPbft()
    {
        RoundExecutionResult result = _engine.RunRound(new RunRoundRequest(ValidatorCount: 16));

        Assert.Equal(64, result.Metrics.HotStuffMessages);
        Assert.Equal(528, result.Metrics.PbftMessages);
        Assert.True(result.Metrics.MessageSpeedupRatio > 8.0);
    }

    [Fact]
    public void RunRound_ThreeChainLineageContainsFourOrderedBlocks()
    {
        RoundExecutionResult result = _engine.RunRound(new RunRoundRequest(ValidatorCount: 10, View: 6, Height: 120));

        Assert.Equal(4, result.ThreeChain.Count);
        Assert.Equal("DECIDED", result.ThreeChain[0].PipelineStage);
        Assert.Equal("COMMITTED", result.ThreeChain[1].PipelineStage);
        Assert.Equal("PRE_COMMITTED", result.ThreeChain[2].PipelineStage);
        Assert.Equal("DECIDED", result.ThreeChain[3].PipelineStage);
        Assert.Equal(result.ThreeChain[2].BlockHash, result.ThreeChain[3].ParentHash);
    }

    [Fact]
    public void RunRound_RotatesLeaderDeterministicallyByView()
    {
        RoundExecutionResult v1 = _engine.RunRound(new RunRoundRequest(ValidatorCount: 7, View: 1));
        RoundExecutionResult v2 = _engine.RunRound(new RunRoundRequest(ValidatorCount: 7, View: 2));
        RoundExecutionResult v8 = _engine.RunRound(new RunRoundRequest(ValidatorCount: 7, View: 8));

        Assert.Equal("VLD-01", v1.Pacemaker.ActiveLeaderId);
        Assert.Equal("VLD-02", v2.Pacemaker.ActiveLeaderId);
        Assert.Equal("VLD-01", v8.Pacemaker.ActiveLeaderId);
    }

    [Theory]
    [InlineData(3)]
    [InlineData(0)]
    [InlineData(23)]
    public void RunRound_InvalidValidatorCount_ThrowsArgumentOutOfRange(int invalidN)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            _engine.RunRound(new RunRoundRequest(ValidatorCount: invalidN)));
    }

    [Fact]
    public void RunRound_InvalidViewOrDelay_ThrowsArgumentOutOfRange()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            _engine.RunRound(new RunRoundRequest(ValidatorCount: 7, View: 0)));
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            _engine.RunRound(new RunRoundRequest(ValidatorCount: 7, NetworkDelayMs: 5)));
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            _engine.RunRound(new RunRoundRequest(ValidatorCount: 7, ByzantineCount: 8)));
    }

    [Fact]
    public void Cryptography_AggregateBlsIsOrderIndependent()
    {
        string sig1 = BftCryptography.SignPartialBls("VLD-01", "PREPARE", 100, 1, "0xabc");
        string sig2 = BftCryptography.SignPartialBls("VLD-02", "PREPARE", 100, 1, "0xabc");

        string aggA = BftCryptography.AggregateBlsSignature([sig1, sig2], "PREPARE", 1, "0xabc");
        string aggB = BftCryptography.AggregateBlsSignature([sig2, sig1], "PREPARE", 1, "0xabc");

        Assert.Equal(aggA, aggB);
        Assert.StartsWith("0xagg_", aggA);
    }

    [Fact]
    public void Cryptography_SignerBitmaskMatchesIndicesExactly()
    {
        string mask = BftCryptography.BuildSignerBitmask(7, new HashSet<int> { 0, 2, 4, 6 });
        Assert.Equal("1010101", mask);
    }

    [Fact]
    public void RunRound_StakeSharesSumCloseTo100Percent()
    {
        RoundExecutionResult result = _engine.RunRound(new RunRoundRequest(ValidatorCount: 19, Seed: 99));
        double totalShare = result.Validators.Sum(v => v.StakeSharePct);
        Assert.InRange(totalShare, 99.8, 100.2);
    }
}
