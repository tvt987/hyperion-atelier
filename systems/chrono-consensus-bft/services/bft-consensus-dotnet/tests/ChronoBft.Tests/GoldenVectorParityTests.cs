using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ChronoBft.Api.Engine;
using ChronoBft.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace ChronoBft.Tests;

public sealed class GoldenVectorParityTests : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private readonly BftConsensusEngine _engine = new();
    private readonly PartitionAnalyzer _analyzer = new();
    private readonly HybridLogicalClock _hlc = new();
    private readonly HttpClient _client;
    private readonly JsonElement _root;

    public GoldenVectorParityTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
        string goldenPath = LocateGoldenVectorsFile();
        string json = File.ReadAllText(goldenPath);
        _root = JsonDocument.Parse(json).RootElement.Clone();
    }

    private static string LocateGoldenVectorsFile()
    {
        DirectoryInfo? dir = new(AppContext.BaseDirectory);
        while (dir is not null)
        {
            string candidate = Path.Combine(dir.FullName, "tests", "golden_vectors.json");
            if (File.Exists(candidate))
            {
                return candidate;
            }
            dir = dir.Parent;
        }
        throw new FileNotFoundException("Could not locate shared tests/golden_vectors.json in parent directories.");
    }

    [Fact]
    public void GoldenVectors_SchemaVersionMatchesWave11Contract()
    {
        Assert.Equal("wave11-chrono-bft-v1", _root.GetProperty("schemaVersion").GetString());
        Assert.Equal(19, _root.GetProperty("quorumAndIntersection").GetArrayLength());
    }

    [Fact]
    public void GoldenVectors_QuorumAndStakeThreshold_MatchAcrossAllN4To22()
    {
        foreach (JsonElement vec in _root.GetProperty("quorumAndIntersection").EnumerateArray())
        {
            int n = vec.GetProperty("n").GetInt32();
            int f = BftConsensusEngine.ComputeMaxFaults(n);
            int q = BftConsensusEngine.ComputeQuorumThreshold(n);
            IReadOnlyList<ValidatorState> genesis = BftConsensusEngine.CreateGenesisValidators(n, seed: 42);
            long totalStake = genesis.Sum(v => v.InitialStake);
            long stakeThreshold = BftConsensusEngine.ComputeStakeQuorumThreshold(totalStake);
            long smallestQuorumStake = genesis
                .OrderBy(v => v.InitialStake)
                .Take(q)
                .Sum(v => v.InitialStake);
            int minIntersection = (2 * q) - n;

            Assert.Equal(vec.GetProperty("f").GetInt32(), f);
            Assert.Equal(vec.GetProperty("q").GetInt32(), q);
            Assert.Equal(vec.GetProperty("minIntersection").GetInt32(), minIntersection);
            Assert.True(n - (2 * f) >= f + 1);
            if (n == (3 * f) + 1)
            {
                Assert.True(minIntersection >= f + 1);
                Assert.True(minIntersection - f >= 1);
            }
            Assert.Equal(vec.GetProperty("honestOverlapLowerBound").GetInt32(), minIntersection - f);
            Assert.Equal(vec.GetProperty("totalGenesisStake").GetInt64(), totalStake);
            Assert.Equal(vec.GetProperty("stakeQuorumThreshold").GetInt64(), stakeThreshold);
            Assert.Equal(vec.GetProperty("smallestQuorumStake").GetInt64(), smallestQuorumStake);
            Assert.Equal(vec.GetProperty("stakeQuorumSatisfied").GetBoolean(), smallestQuorumStake >= stakeThreshold);
        }
    }

    [Fact]
    public void GoldenVectors_SafetyVsLivenessAndPartitions_MatchIdentically()
    {
        foreach (JsonElement vec in _root.GetProperty("safetyVsLiveness").EnumerateArray())
        {
            int n = vec.GetProperty("n").GetInt32();
            int b = vec.GetProperty("byzantineCount").GetInt32();
            int majorPct = vec.GetProperty("majorPct").GetInt32();

            PartitionMatrixResult matrix = _analyzer.Analyze(new PartitionMatrixRequest(
                ValidatorCount: n,
                NetworkDelayMs: 120,
                MaxValidatorsForCurve: 40
            ));
            SafetyLivenessPoint? pt = matrix.PhaseDiagram.FirstOrDefault(
                p => p.ByzantineCount == b && p.PartitionMajorPct == majorPct
            );

            Assert.NotNull(pt);
            Assert.Equal(vec.GetProperty("expectedSafetyHolds").GetBoolean(), pt.SafetyHolds);
            Assert.Equal(vec.GetProperty("expectedLivenessHolds").GetBoolean(), pt.LivenessHolds);
            Assert.Equal(vec.GetProperty("expectedRegime").GetString(), pt.Regime);

            RoundExecutionResult round = _engine.RunRound(new RunRoundRequest(
                ValidatorCount: n,
                View: 2,
                Height: 105,
                NetworkDelayMs: 120,
                SilentLeader: false,
                ByzantineCount: b,
                ConsecutiveTimeouts: 0,
                Seed: 42
            ));

            Assert.Equal(vec.GetProperty("roundCommitted").GetBoolean(), round.Metrics.Committed);
            Assert.Equal(vec.GetProperty("roundSafetyProven").GetBoolean(), round.ProtocolInvariant.SafetyProven);
        }
    }

    [Fact]
    public void GoldenVectors_ViewChangeAndThreeChain_MatchByteForByteSha256()
    {
        foreach (JsonElement vec in _root.GetProperty("viewChangeAndThreeChain").EnumerateArray())
        {
            RunRoundRequest? req = JsonSerializer.Deserialize<RunRoundRequest>(
                vec.GetProperty("request").GetRawText(),
                JsonOpts
            );
            Assert.NotNull(req);
            RoundExecutionResult res = _engine.RunRound(req);
            JsonElement exp = vec.GetProperty("expected");

            Assert.Equal(exp.GetProperty("originalLeaderId").GetString(), res.Pacemaker.OriginalLeaderId);
            Assert.Equal(exp.GetProperty("activeLeaderId").GetString(), res.Pacemaker.ActiveLeaderId);
            Assert.Equal(exp.GetProperty("effectiveView").GetInt32(), res.Pacemaker.EffectiveView);
            Assert.Equal(exp.GetProperty("pacemakerTriggered").GetBoolean(), res.Pacemaker.Triggered);
            Assert.Equal(exp.GetProperty("pacemakerRecovered").GetBoolean(), res.Pacemaker.Recovered);
            Assert.Equal(exp.GetProperty("timeoutMs").GetInt32(), res.Pacemaker.TimeoutMs);
            Assert.Equal(exp.GetProperty("timeoutCertificateHash").GetString(), res.Pacemaker.TimeoutCertificateHash);
            Assert.Equal(exp.GetProperty("committed").GetBoolean(), res.Metrics.Committed);
            Assert.Equal(exp.GetProperty("safeNodeVerified").GetBoolean(), res.Metrics.SafeNodeVerified);
            Assert.Equal(exp.GetProperty("committedBlockHash").GetString(), res.Metrics.CommittedBlockHash);
            Assert.Equal(exp.GetProperty("lockedQcHash").GetString(), res.Metrics.LockedQcHash);
            Assert.Equal(exp.GetProperty("highQcHash").GetString(), res.Metrics.HighQcHash);
            Assert.Equal(exp.GetProperty("prepareAggSig").GetString(), res.Phases[0].BlsAggregateSignature);
            Assert.Equal(exp.GetProperty("preCommitAggSig").GetString(), res.Phases[1].BlsAggregateSignature);
            Assert.Equal(exp.GetProperty("commitAggSig").GetString(), res.Phases[2].BlsAggregateSignature);
            Assert.Equal(exp.GetProperty("decideAggSig").GetString(), res.Phases[3].BlsAggregateSignature);
            Assert.Equal(exp.GetProperty("prepareSignerBitmask").GetString(), res.Phases[0].SignerBitmask);
        }
    }

    [Fact]
    public void GoldenVectors_HlcLocalTicks_PreserveMonotonicityAndDigests()
    {
        JsonElement hlcRoot = _root.GetProperty("hlcCausality");
        foreach (JsonElement vec in hlcRoot.GetProperty("localTicks").EnumerateArray())
        {
            HlcTimestamp? current = JsonSerializer.Deserialize<HlcTimestamp>(vec.GetProperty("current").GetRawText(), JsonOpts);
            HlcTimestamp? expected = JsonSerializer.Deserialize<HlcTimestamp>(vec.GetProperty("expected").GetRawText(), JsonOpts);
            Assert.NotNull(current);
            Assert.NotNull(expected);

            long wallNow = vec.GetProperty("wallNowMs").GetInt64();
            long maxDrift = vec.GetProperty("maxDriftMs").GetInt64();

            HlcTimestamp next = _hlc.TickLocal(current, wallNow, maxDrift);
            Assert.Equal(expected, next);
            Assert.True(HybridLogicalClock.Compare(next, current) > 0);
            Assert.Equal(vec.GetProperty("expectedCompact").GetString(), HybridLogicalClock.FormatCompact(next));
            Assert.Equal(vec.GetProperty("expectedDigest").GetString(), HybridLogicalClock.ComputeCausalDigest(next));
        }
    }

    [Fact]
    public void GoldenVectors_HlcRemoteMerges_MatchAllKulkarniBranches()
    {
        JsonElement hlcRoot = _root.GetProperty("hlcCausality");
        foreach (JsonElement vec in hlcRoot.GetProperty("remoteMerges").EnumerateArray())
        {
            HlcTimestamp? local = JsonSerializer.Deserialize<HlcTimestamp>(vec.GetProperty("local").GetRawText(), JsonOpts);
            HlcTimestamp? remote = JsonSerializer.Deserialize<HlcTimestamp>(vec.GetProperty("remote").GetRawText(), JsonOpts);
            Assert.NotNull(local);
            Assert.NotNull(remote);

            HlcMergeResult res = _hlc.MergeRemote(new HlcMergeRequest(
                Local: local,
                Remote: remote,
                WallNowMs: vec.GetProperty("wallNowMs").GetInt64(),
                MaxDriftMs: vec.GetProperty("maxDriftMs").GetInt64()
            ));

            JsonElement exp = vec.GetProperty("expected");
            HlcTimestamp? expMerged = JsonSerializer.Deserialize<HlcTimestamp>(exp.GetProperty("merged").GetRawText(), JsonOpts);
            Assert.Equal(expMerged, res.Merged);
            Assert.Equal(exp.GetProperty("compact").GetString(), res.Compact);
            Assert.Equal(exp.GetProperty("causalDigest").GetString(), res.CausalDigest);
            Assert.Equal(exp.GetProperty("branchTaken").GetString(), res.BranchTaken);
            Assert.Equal(exp.GetProperty("driftMs").GetInt64(), res.DriftMs);
            Assert.True(res.StrictlyMonotonicOverLocal);
            Assert.True(res.StrictlyMonotonicOverRemote);
        }
    }

    [Fact]
    public void GoldenVectors_HlcByzantineClockSkew_IsRejected()
    {
        JsonElement hlcRoot = _root.GetProperty("hlcCausality");
        foreach (JsonElement vec in hlcRoot.GetProperty("driftRejections").EnumerateArray())
        {
            HlcTimestamp? local = JsonSerializer.Deserialize<HlcTimestamp>(vec.GetProperty("local").GetRawText(), JsonOpts);
            HlcTimestamp? remote = JsonSerializer.Deserialize<HlcTimestamp>(vec.GetProperty("remote").GetRawText(), JsonOpts);
            Assert.NotNull(local);
            Assert.NotNull(remote);

            Assert.Throws<ArgumentOutOfRangeException>(() =>
                _hlc.MergeRemote(new HlcMergeRequest(
                    Local: local,
                    Remote: remote,
                    WallNowMs: vec.GetProperty("wallNowMs").GetInt64(),
                    MaxDriftMs: vec.GetProperty("maxDriftMs").GetInt64()
                ))
            );
        }
    }

    [Fact]
    public void GoldenVectors_MessageComplexityScaling_MatchesLinearVsQuadratic()
    {
        foreach (JsonElement vec in _root.GetProperty("messageComplexityScaling").EnumerateArray())
        {
            int n = vec.GetProperty("n").GetInt32();
            int hs = BftConsensusEngine.ComputeHotStuffMessages(n);
            int pbft = BftConsensusEngine.ComputePbftMessages(n);
            double ratio = Math.Round(pbft / (double)hs, 2);

            Assert.Equal(vec.GetProperty("hotStuffMessages").GetInt32(), hs);
            Assert.Equal(vec.GetProperty("pbftMessages").GetInt32(), pbft);
            Assert.Equal(vec.GetProperty("messageReductionFactor").GetDouble(), ratio);
            if (n == 13)
            {
                Assert.True(ratio >= 6.0);
            }
            if (n == 16)
            {
                Assert.True(ratio > 8.0);
            }
        }
    }

    [Fact]
    public void GoldenVectors_CorrelatedSlashing_MatchesFraudProofHashes()
    {
        foreach (JsonElement vec in _root.GetProperty("correlatedSlashing").EnumerateArray())
        {
            InjectByzantineRequest? req = JsonSerializer.Deserialize<InjectByzantineRequest>(
                vec.GetProperty("request").GetRawText(),
                JsonOpts
            );
            Assert.NotNull(req);

            ByzantineInjectionResult res = _engine.InjectByzantine(req);
            JsonElement exp = vec.GetProperty("expected");

            Assert.Equal(exp.GetProperty("totalEquivocators").GetInt32(), res.SlashingSummary.TotalEquivocators);
            Assert.Equal(exp.GetProperty("correlatedSlashPercent").GetDouble(), res.SlashingSummary.CorrelatedSlashPercent);
            Assert.Equal(exp.GetProperty("totalBurnedStake").GetInt64(), res.SlashingSummary.TotalBurnedStake);
            Assert.Equal(exp.GetProperty("safetyPreserved").GetBoolean(), res.SlashingSummary.SafetyPreserved);
            Assert.Equal(exp.GetProperty("forkRiskDetected").GetBoolean(), res.SlashingSummary.ForkRiskDetected);
            Assert.Equal(exp.GetProperty("firstEvidenceHash").GetString(), res.FraudProofs[0].EvidenceHash);
            Assert.Equal(exp.GetProperty("postAttackCommitted").GetBoolean(), res.PostAttackRound.Metrics.Committed);
        }
    }

    [Fact]
    public async Task PostHlcMergeEndpoint_ValidRequest_ReturnsMonotonicResult()
    {
        HlcMergeRequest req = new(
            Local: new HlcTimestamp(1_764_800_003_000L, 2, "VLD-04"),
            Remote: new HlcTimestamp(1_764_800_003_450L, 5, "VLD-01"),
            WallNowMs: 1_764_800_003_100L,
            MaxDriftMs: 60_000L
        );

        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/hlc-merge", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        HlcMergeResult? body = await response.Content.ReadFromJsonAsync<HlcMergeResult>();
        Assert.NotNull(body);
        Assert.Equal(1_764_800_003_450L, body.Merged.PhysicalMs);
        Assert.Equal(6, body.Merged.Logical);
        Assert.Equal("REMOTE_CAUSAL_CATCHUP", body.BranchTaken);
        Assert.True(body.StrictlyMonotonicOverLocal);
        Assert.True(body.StrictlyMonotonicOverRemote);
    }

    [Fact]
    public async Task PostHlcMergeEndpoint_ExcessiveByzantineSkew_ReturnsBadRequest()
    {
        HlcMergeRequest req = new(
            Local: new HlcTimestamp(1_764_800_020_000L, 0, "VLD-02"),
            Remote: new HlcTimestamp(1_764_800_095_000L, 1, "VLD-09"),
            WallNowMs: 1_764_800_020_000L,
            MaxDriftMs: 60_000L
        );

        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/hlc-merge", req);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
