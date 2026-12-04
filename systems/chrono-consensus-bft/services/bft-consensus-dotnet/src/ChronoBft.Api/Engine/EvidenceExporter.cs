using System.Text.Json;
using ChronoBft.Api.Models;

namespace ChronoBft.Api.Engine;

public sealed class EvidenceExporter
{
    private readonly BftConsensusEngine _engine;

    public EvidenceExporter(BftConsensusEngine engine)
    {
        _engine = engine;
    }

    public EvidenceExportBundle Export(ExportEvidenceRequest request)
    {
        BftConsensusEngine.ValidateValidatorCount(request.ValidatorCount);
        string chainId = string.IsNullOrWhiteSpace(request.ChainId)
            ? "chrono-bft-mainnet-1"
            : request.ChainId.Trim();

        IReadOnlyList<ValidatorState> genesisValidators = BftConsensusEngine.CreateGenesisValidators(
            request.ValidatorCount,
            request.Seed
        );
        long totalVotingPower = genesisValidators.Sum(v => v.InitialStake);

        List<DuplicateVoteEvidenceExport> evidenceExports = [];
        ProtocolInvariant quorumInvariant;

        if (request.EquivocatingCount > 0)
        {
            ByzantineInjectionResult attack = _engine.InjectByzantine(new InjectByzantineRequest(
                ValidatorCount: request.ValidatorCount,
                View: request.View,
                Height: request.Height,
                EquivocatingCount: Math.Min(request.EquivocatingCount, request.ValidatorCount),
                TargetLeader: request.TargetLeader,
                AttackType: "EQUIVOCATION",
                NetworkDelayMs: 120,
                Seed: request.Seed
            ));

            quorumInvariant = attack.PostAttackRound.ProtocolInvariant;

            foreach (EquivocationFraudProof proof in attack.FraudProofs)
            {
                evidenceExports.Add(new DuplicateVoteEvidenceExport(
                    Type: "tendermint/DuplicateVoteEvidence",
                    EvidenceHash: proof.EvidenceHash,
                    ValidatorId: proof.ValidatorId,
                    ValidatorPower: proof.PreSlashStake,
                    TotalVotingPower: totalVotingPower,
                    SlashBps: (int)Math.Round(proof.SlashPercent * 100.0),
                    BurnedStake: proof.SlashedStake,
                    VoteA: proof.VoteA,
                    VoteB: proof.VoteB
                ));
            }
        }
        else
        {
            RoundExecutionResult cleanRound = _engine.RunRound(new RunRoundRequest(
                ValidatorCount: request.ValidatorCount,
                View: request.View,
                Height: request.Height,
                Seed: request.Seed
            ));
            quorumInvariant = cleanRound.ProtocolInvariant;
        }

        List<CometBftValidatorEntry> cometValidators = genesisValidators
            .Select(v => new CometBftValidatorEntry(
                Address: BftCryptography.DeriveCometAddress(v.Index, request.Seed),
                PubKey: new CometBftPubKey("tendermint/PubKeyBls12_381", v.BlsPublicKey),
                Power: v.InitialStake.ToString(),
                Name: $"{v.ValidatorId} {v.Moniker}"
            ))
            .ToList();

        CometBftGenesis genesis = new(
            GenesisTime: "2026-12-04T00:00:00Z",
            ChainId: chainId,
            InitialHeight: request.Height.ToString(),
            ConsensusParams: new Dictionary<string, object>
            {
                ["block"] = new Dictionary<string, object>
                {
                    ["max_bytes"] = "22020096",
                    ["max_gas"] = "-1"
                },
                ["evidence"] = new Dictionary<string, object>
                {
                    ["max_age_num_blocks"] = "100000",
                    ["max_age_duration"] = "172800000000000",
                    ["max_bytes"] = "1048576"
                },
                ["validator"] = new Dictionary<string, object>
                {
                    ["pub_key_types"] = new[] { "bls12_381", "ed25519" }
                },
                ["hotstuff_bft"] = new Dictionary<string, object>
                {
                    ["pipeline_stages"] = 3,
                    ["quorum_rule"] = "2f+1",
                    ["pacemaker_backoff_factor"] = BftConsensusEngine.PacemakerBackoffFactor
                }
            },
            Validators: cometValidators,
            AppState: new Dictionary<string, object>
            {
                ["slashing"] = new Dictionary<string, object>
                {
                    ["slash_fraction_double_sign_min"] = "0.0500",
                    ["slash_fraction_double_sign_max"] = "0.3300",
                    ["tombstone_on_equivocation"] = true,
                    ["evidence_count"] = evidenceExports.Count
                }
            }
        );

        string canonicalPayload = JsonSerializer.Serialize(new
        {
            chainId,
            request.ValidatorCount,
            request.View,
            request.Height,
            evidenceCount = evidenceExports.Count,
            evidenceHashes = evidenceExports.Select(e => e.EvidenceHash).ToArray()
        });

        string checksum = BftCryptography.Sha256Hex(canonicalPayload);

        return new EvidenceExportBundle(
            FormatVersion: "cometbft-v0.38-hotstuff-v3.0",
            BundleChecksumSha256: checksum,
            CometBftGenesis: genesis,
            SlashingEvidenceBundle: evidenceExports,
            QuorumInvariant: quorumInvariant
        );
    }
}
