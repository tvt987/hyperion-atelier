using ChronoBft.Api.Models;

namespace ChronoBft.Api.Engine;

public sealed class BftConsensusEngine
{
    public const int MinValidators = 4;
    public const int MaxValidators = 22;
    public const double MinSlashPercent = 5.0;
    public const double MaxSlashPercent = 33.0;
    public const double PacemakerBackoffFactor = 1.5;

    private static readonly string[] Monikers =
    [
        "Aegis Custody",
        "Meridian Vault",
        "Chronos Core",
        "Helios Quorum",
        "Bastion Nodes",
        "Obsidian Stake",
        "Solaris Ledger",
        "Apex Finality",
        "Veridian Relay",
        "Sentinel Mesh",
        "Citadel BLS",
        "Sovereign Ops",
        "Valiant Proof",
        "Keystone BFT",
        "Vanguard Sign",
        "Polaris Stake",
        "Nexus Commit",
        "Halcyon Vault",
        "Zenith Guard",
        "Quantum Epoch",
        "Solstice Node",
        "Atlas Quorum"
    ];

    public static int ComputeMaxFaults(int validatorCount) => (validatorCount - 1) / 3;

    public static int ComputeQuorumThreshold(int validatorCount) => 2 * ComputeMaxFaults(validatorCount) + 1;

    public static long ComputeStakeQuorumThreshold(long totalEpochStake) => (2L * totalEpochStake) / 3L + 1L;

    public static double ComputeCorrelatedSlashPercent(int equivocatingCount, int maxFaultsF)
    {
        if (equivocatingCount <= 0)
        {
            return 0.0;
        }
        if (equivocatingCount == 1)
        {
            return MinSlashPercent;
        }

        double ratio = Math.Min(1.0, (equivocatingCount - 1.0) / Math.Max(1.0, (double)maxFaultsF));
        double raw = MinSlashPercent + (MaxSlashPercent - MinSlashPercent) * ratio;
        return Math.Round(Math.Clamp(raw, MinSlashPercent, MaxSlashPercent), 2);
    }

    public static int ComputeHotStuffMessages(int validatorCount) => 4 * validatorCount;

    public static int ComputePbftMessages(int validatorCount) => 2 * validatorCount * validatorCount + validatorCount;

    public static IReadOnlyList<ValidatorState> CreateGenesisValidators(int validatorCount, int seed = 42)
    {
        ValidateValidatorCount(validatorCount);

        long[] stakes = new long[validatorCount];
        long totalStake = 0;
        for (int i = 0; i < validatorCount; i++)
        {
            // Bounded institutional weights [10_000..11_000] guarantee that every 2f+1 subset holds >2/3 stake
            int tier = ((i + Math.Abs(seed)) % 5);
            stakes[i] = 10_000L + tier * 250L;
            totalStake += stakes[i];
        }

        List<ValidatorState> validators = new(validatorCount);
        for (int i = 0; i < validatorCount; i++)
        {
            string id = $"VLD-{i + 1:D2}";
            string moniker = Monikers[i % Monikers.Length];
            double share = Math.Round((stakes[i] * 100.0) / totalStake, 2);

            validators.Add(new ValidatorState(
                ValidatorId: id,
                Moniker: moniker,
                Index: i,
                BlsPublicKey: BftCryptography.DeriveBlsPublicKey(i, seed),
                InitialStake: stakes[i],
                CurrentStake: stakes[i],
                SlashedAmount: 0,
                SlashPercent: 0.0,
                StakeSharePct: share,
                Status: "HONEST",
                LastPhaseVoted: "NONE",
                PartialSignature: string.Empty,
                IsLeader: false,
                IsQuarantined: false
            ));
        }

        return validators;
    }

    public RoundExecutionResult RunRound(RunRoundRequest request)
    {
        ValidateValidatorCount(request.ValidatorCount);
        if (request.View < 1 || request.View > 100_000)
        {
            throw new ArgumentOutOfRangeException(nameof(request), "View must be between 1 and 100000.");
        }
        if (request.Height < 1 || request.Height > 100_000)
        {
            throw new ArgumentOutOfRangeException(nameof(request), "Height must be between 1 and 100000.");
        }
        if (request.NetworkDelayMs < 10 || request.NetworkDelayMs > 5000)
        {
            throw new ArgumentOutOfRangeException(nameof(request), "NetworkDelayMs must be between 10 and 5000.");
        }
        if (request.ByzantineCount < 0 || request.ByzantineCount > request.ValidatorCount)
        {
            throw new ArgumentOutOfRangeException(nameof(request), "ByzantineCount must be between 0 and ValidatorCount.");
        }

        int n = request.ValidatorCount;
        int f = ComputeMaxFaults(n);
        int quorumThreshold = ComputeQuorumThreshold(n);
        IReadOnlyList<ValidatorState> genesis = CreateGenesisValidators(n, request.Seed);
        long totalEpochStake = genesis.Sum(v => v.InitialStake);
        long stakeQuorumThreshold = ComputeStakeQuorumThreshold(totalEpochStake);

        HashSet<string> slashedIds = new(request.SlashedValidatorIds ?? [], StringComparer.OrdinalIgnoreCase);

        int originalLeaderIdx = (request.View - 1) % n;
        string originalLeaderId = genesis[originalLeaderIdx].ValidatorId;
        bool leaderIsSlashed = slashedIds.Contains(originalLeaderId);
        bool pacemakerTriggered = request.SilentLeader || leaderIsSlashed;

        int effectiveView = request.View;
        int activeLeaderIdx = originalLeaderIdx;

        // Deterministic fault assignment for non-slashed Byzantine faults
        HashSet<string> byzantineIds = new(slashedIds, StringComparer.OrdinalIgnoreCase);
        int additionalByzantineNeeded = Math.Max(0, request.ByzantineCount - byzantineIds.Count);
        if (additionalByzantineNeeded > 0)
        {
            int stride = n > 5 ? 3 : 1;
            int cursor = (originalLeaderIdx + 1) % n;
            int safetyGuard = 0;
            while (additionalByzantineNeeded > 0 && safetyGuard < n * 2)
            {
                string candidateId = genesis[cursor].ValidatorId;
                if (!byzantineIds.Contains(candidateId) && (candidateId != originalLeaderId || !pacemakerTriggered))
                {
                    byzantineIds.Add(candidateId);
                    additionalByzantineNeeded--;
                }
                cursor = (cursor + stride) % n;
                safetyGuard++;
            }
        }

        // If pacemaker triggers, advance view to next non-tombstoned validator
        int consecutiveTimeouts = pacemakerTriggered ? Math.Max(1, request.ConsecutiveTimeouts + 1) : 0;
        int baseTimeoutMs = request.NetworkDelayMs * 3;
        int pacemakerTimeoutMs = pacemakerTriggered
            ? (int)Math.Round(baseTimeoutMs * Math.Pow(PacemakerBackoffFactor, Math.Min(6, consecutiveTimeouts - 1)), MidpointRounding.AwayFromZero)
            : 0;

        if (pacemakerTriggered)
        {
            int hops = 1;
            while (hops < n)
            {
                int candidateIdx = (originalLeaderIdx + hops) % n;
                string candidateId = genesis[candidateIdx].ValidatorId;
                if (!slashedIds.Contains(candidateId))
                {
                    activeLeaderIdx = candidateIdx;
                    effectiveView = request.View + hops;
                    break;
                }
                hops++;
            }
        }

        string activeLeaderId = genesis[activeLeaderIdx].ValidatorId;
        string parentHash = string.IsNullOrWhiteSpace(request.ParentHash)
            ? BftCryptography.ComputeBlockHash(Math.Max(0, request.Height - 1), Math.Max(0, effectiveView - 1), "0xgenesis_0000000000000000", "VLD-01", "GENESIS_PARENT")
            : request.ParentHash;

        string proposalBlockHash = BftCryptography.ComputeBlockHash(
            request.Height,
            effectiveView,
            parentHash,
            activeLeaderId,
            $"TX_BATCH_{request.Seed}_{effectiveView}"
        );

        List<ConsensusEvent> events = [];
        int step = 1;
        double elapsedMs = 0.0;

        // Honest responsive validators that participate in NEW_VIEW & 3-chain voting
        List<ValidatorState> honestVoters = [];
        foreach (ValidatorState v in genesis)
        {
            if (slashedIds.Contains(v.ValidatorId))
            {
                continue;
            }
            if (byzantineIds.Contains(v.ValidatorId))
            {
                continue;
            }
            if (request.SilentLeader && v.ValidatorId == originalLeaderId)
            {
                continue;
            }
            honestVoters.Add(v);
        }

        // Pacemaker view-change phase if triggered
        int newViewVotes = pacemakerTriggered ? honestVoters.Count : 0;
        bool pacemakerRecovered = !pacemakerTriggered || (newViewVotes >= quorumThreshold && honestVoters.Sum(v => v.InitialStake) >= stakeQuorumThreshold);
        string tcHash = string.Empty;

        if (pacemakerTriggered)
        {
            elapsedMs += pacemakerTimeoutMs;
            events.Add(new ConsensusEvent(
                Step: step++,
                ElapsedMs: Math.Round(elapsedMs, 1),
                Phase: "PACEMAKER",
                ActorId: originalLeaderId,
                Action: leaderIsSlashed
                    ? $"Tombstoned leader {originalLeaderId} skipped; Pacemaker escalating view {request.View} -> {effectiveView}"
                    : $"Silent leader {originalLeaderId} exceeded timeout ({pacemakerTimeoutMs}ms); broadcasting NEW_VIEW",
                Digest: $"timeout:{pacemakerTimeoutMs}ms",
                Severity: "WARN"
            ));

            tcHash = BftCryptography.ComputeTimeoutCertificateHash(
                request.View,
                effectiveView,
                honestVoters.Select(v => v.ValidatorId),
                parentHash
            );

            elapsedMs += request.NetworkDelayMs * 0.6;
            events.Add(new ConsensusEvent(
                Step: step++,
                ElapsedMs: Math.Round(elapsedMs, 1),
                Phase: "NEW_VIEW",
                ActorId: activeLeaderId,
                Action: pacemakerRecovered
                    ? $"Aggregated TimeoutCertificate ({newViewVotes}/{quorumThreshold} NEW_VIEW votes); elected leader {activeLeaderId}"
                    : $"Insufficient NEW_VIEW votes ({newViewVotes}/{quorumThreshold}); liveness stalled safely",
                Digest: tcHash,
                Severity: pacemakerRecovered ? "INFO" : "CRITICAL"
            ));
        }

        // Check if active leader is honest and Pacemaker recovered
        bool canPropose = pacemakerRecovered && !byzantineIds.Contains(activeLeaderId);
        List<QuorumCertificate> phases = [];
        string[] phaseNames = ["PREPARE", "PRE_COMMIT", "COMMIT", "DECIDE"];
        double[] phaseDelayMultipliers = [1.0, 0.95, 0.95, 0.55];

        Dictionary<string, (string Phase, string Sig)> lastVoteByValidator = new(StringComparer.Ordinal);
        bool allPhasesCommitted = canPropose;
        string lockedQcHash = parentHash;
        string highQcHash = parentHash;

        for (int p = 0; p < phaseNames.Length; p++)
        {
            string phase = phaseNames[p];
            double phaseLatency = Math.Round(request.NetworkDelayMs * phaseDelayMultipliers[p] + (n * 0.85), 2);
            elapsedMs += phaseLatency;

            List<string> signerIds = [];
            HashSet<int> signerIndices = [];
            List<string> partialSigs = [];
            long signedStake = 0;

            if (allPhasesCommitted)
            {
                foreach (ValidatorState voter in honestVoters)
                {
                    string sig = BftCryptography.SignPartialBls(voter.ValidatorId, phase, request.Height, effectiveView, proposalBlockHash);
                    signerIds.Add(voter.ValidatorId);
                    signerIndices.Add(voter.Index);
                    partialSigs.Add(sig);
                    signedStake += voter.InitialStake;
                    lastVoteByValidator[voter.ValidatorId] = (phase, sig);
                }
            }

            bool quorumMet = allPhasesCommitted && signerIds.Count >= quorumThreshold && signedStake >= stakeQuorumThreshold;
            if (!quorumMet)
            {
                allPhasesCommitted = false;
            }

            string aggSig = quorumMet
                ? BftCryptography.AggregateBlsSignature(partialSigs, phase, effectiveView, proposalBlockHash)
                : "0xagg_quorum_unmet";

            if (quorumMet)
            {
                highQcHash = aggSig;
                if (phase == "PRE_COMMIT")
                {
                    lockedQcHash = aggSig;
                }
            }

            // Linear HotStuff communication complexity: leader -> n replicas + n-1 votes -> leader (~n messages per phase, 4n total)
            int phaseMessages = n;

            phases.Add(new QuorumCertificate(
                Phase: phase,
                View: effectiveView,
                Height: request.Height,
                BlockHash: proposalBlockHash,
                SignerIds: signerIds,
                SignerCount: signerIds.Count,
                SignedStake: signedStake,
                RequiredCount: quorumThreshold,
                RequiredStake: stakeQuorumThreshold,
                QuorumMet: quorumMet,
                BlsAggregateSignature: aggSig,
                SignerBitmask: BftCryptography.BuildSignerBitmask(n, signerIndices),
                MessageCount: phaseMessages,
                PhaseLatencyMs: phaseLatency
            ));

            events.Add(new ConsensusEvent(
                Step: step++,
                ElapsedMs: Math.Round(elapsedMs, 1),
                Phase: phase,
                ActorId: activeLeaderId,
                Action: quorumMet
                    ? $"{phase} QC verified ({signerIds.Count}/{n} validators, {signedStake:N0}/{stakeQuorumThreshold:N0} stake)"
                    : $"{phase} QC failed ({signerIds.Count}/{quorumThreshold} required); SafeNode prevents unsafe commit",
                Digest: aggSig,
                Severity: quorumMet ? "SUCCESS" : "CRITICAL"
            ));
        }

        // Build updated validator state array
        double correlatedSlash = slashedIds.Count > 0 ? ComputeCorrelatedSlashPercent(slashedIds.Count, f) : 0.0;
        long totalCurrentStake = 0;
        List<ValidatorState> rawValidators = new(n);

        foreach (ValidatorState v in genesis)
        {
            bool isTombstoned = slashedIds.Contains(v.ValidatorId);
            bool isByz = byzantineIds.Contains(v.ValidatorId) && !isTombstoned;
            bool isSilent = request.SilentLeader && v.ValidatorId == originalLeaderId && !isTombstoned;
            bool isActiveLeader = v.ValidatorId == activeLeaderId && !isTombstoned;

            long slashedAmt = isTombstoned ? (long)Math.Round(v.InitialStake * (correlatedSlash / 100.0), MidpointRounding.AwayFromZero) : 0L;
            long currentStake = v.InitialStake - slashedAmt;
            totalCurrentStake += currentStake;

            string status = isTombstoned
                ? "TOMBSTONED"
                : isByz
                    ? "BYZANTINE"
                    : isSilent
                        ? "SILENT"
                        : isActiveLeader
                            ? "LEADER"
                            : "HONEST";

            (string lastPhase, string sig) = lastVoteByValidator.TryGetValue(v.ValidatorId, out var voteInfo)
                ? voteInfo
                : ("NONE", string.Empty);

            rawValidators.Add(v with
            {
                CurrentStake = currentStake,
                SlashedAmount = slashedAmt,
                SlashPercent = isTombstoned ? correlatedSlash : 0.0,
                Status = status,
                LastPhaseVoted = lastPhase,
                PartialSignature = sig,
                IsLeader = isActiveLeader,
                IsQuarantined = isTombstoned || isByz
            });
        }

        List<ValidatorState> finalValidators = rawValidators
            .Select(v => v with
            {
                StakeSharePct = totalCurrentStake > 0
                    ? Math.Round((v.CurrentStake * 100.0) / totalCurrentStake, 2)
                    : 0.0
            })
            .ToList();

        int effectiveFaulty = byzantineIds.Count + (request.SilentLeader && !byzantineIds.Contains(originalLeaderId) ? 1 : 0);
        double byzantineFraction = Math.Round(byzantineIds.Count / (double)n, 4);
        bool safetyProven = byzantineIds.Count <= f;
        bool livenessPossible = effectiveFaulty <= f && honestVoters.Count >= quorumThreshold;

        ProtocolInvariant invariant = new(
            ValidatorCount: n,
            MaxFaultsF: f,
            QuorumThreshold: quorumThreshold,
            TotalActiveStake: totalCurrentStake,
            StakeQuorumThreshold: stakeQuorumThreshold,
            ActiveValidatorCount: honestVoters.Count,
            ByzantineCount: byzantineIds.Count,
            ByzantineFraction: byzantineFraction,
            SafetyProven: safetyProven,
            LivenessPossible: livenessPossible,
            InvariantSummary: $"n={n} >= 3f+1 (f={f}), QC >= {quorumThreshold} ({stakeQuorumThreshold:N0} CHR)"
        );

        // Build 3-chain pipeline lineage (3 historical pipelined blocks + current block)
        List<ThreeChainBlockNode> threeChain = BuildThreeChainLineage(
            request.Height,
            effectiveView,
            parentHash,
            proposalBlockHash,
            activeLeaderId,
            highQcHash,
            allPhasesCommitted,
            genesis
        );

        int hotStuffMessages = ComputeHotStuffMessages(n);
        int pbftMessages = ComputePbftMessages(n);
        double speedup = Math.Round(pbftMessages / (double)hotStuffMessages, 2);
        double pbftLatency = Math.Round(request.NetworkDelayMs * 3.0 + (n * n * 0.65) + (n * 2.2), 2);

        RoundMetrics metrics = new(
            HotStuffMessages: hotStuffMessages,
            PbftMessages: pbftMessages,
            MessageSpeedupRatio: speedup,
            FinalityLatencyMs: Math.Round(elapsedMs, 2),
            PbftEstimatedLatencyMs: pbftLatency,
            SafeNodeVerified: safetyProven,
            Committed: allPhasesCommitted,
            CommittedBlockHash: allPhasesCommitted ? proposalBlockHash : string.Empty,
            LockedQcHash: lockedQcHash,
            HighQcHash: highQcHash
        );

        return new RoundExecutionResult(
            ProtocolInvariant: invariant,
            Validators: finalValidators,
            Pacemaker: new PacemakerState(
                Triggered: pacemakerTriggered,
                OriginalLeaderId: originalLeaderId,
                ActiveLeaderId: activeLeaderId,
                OriginalView: request.View,
                EffectiveView: effectiveView,
                TimeoutMs: pacemakerTimeoutMs,
                BackoffFactor: PacemakerBackoffFactor,
                ConsecutiveTimeouts: consecutiveTimeouts,
                NewViewVotesCount: newViewVotes,
                RequiredThreshold: quorumThreshold,
                TimeoutCertificateHash: tcHash,
                Recovered: pacemakerRecovered
            ),
            Phases: phases,
            ThreeChain: threeChain,
            Metrics: metrics,
            Events: events
        );
    }

    public ByzantineInjectionResult InjectByzantine(InjectByzantineRequest request)
    {
        ValidateValidatorCount(request.ValidatorCount);
        if (request.EquivocatingCount < 1 || request.EquivocatingCount > request.ValidatorCount)
        {
            throw new ArgumentOutOfRangeException(nameof(request), "EquivocatingCount must be between 1 and ValidatorCount.");
        }

        string normalizedAttack = string.IsNullOrWhiteSpace(request.AttackType)
            ? "EQUIVOCATION"
            : request.AttackType.Trim().ToUpperInvariant();

        if (normalizedAttack is not ("EQUIVOCATION" or "SILENT_LEADER" or "COMBINED"))
        {
            throw new ArgumentException("AttackType must be EQUIVOCATION, SILENT_LEADER, or COMBINED.", nameof(request));
        }

        int n = request.ValidatorCount;
        int f = ComputeMaxFaults(n);
        IReadOnlyList<ValidatorState> genesis = CreateGenesisValidators(n, request.Seed);
        long genesisTotalStake = genesis.Sum(v => v.InitialStake);

        int leaderIdx = (request.View - 1) % n;
        List<ValidatorState> attackers = [];

        if (request.TargetLeader)
        {
            attackers.Add(genesis[leaderIdx]);
        }

        int stride = n > 5 ? 3 : 1;
        int cursor = (leaderIdx + 1) % n;
        int guard = 0;
        while (attackers.Count < request.EquivocatingCount && guard < n * 2)
        {
            ValidatorState candidate = genesis[cursor];
            if (attackers.All(a => a.ValidatorId != candidate.ValidatorId))
            {
                attackers.Add(candidate);
            }
            cursor = (cursor + stride) % n;
            guard++;
        }

        double slashPercent = normalizedAttack == "SILENT_LEADER"
            ? 0.0
            : ComputeCorrelatedSlashPercent(attackers.Count, f);

        string parentHash = BftCryptography.ComputeBlockHash(
            Math.Max(0, request.Height - 1),
            Math.Max(0, request.View - 1),
            "0xgenesis_0000000000000000",
            "VLD-01",
            "EPOCH_PARENT"
        );

        string blockHashA = BftCryptography.ComputeBlockHash(
            request.Height,
            request.View,
            parentHash,
            genesis[leaderIdx].ValidatorId,
            $"CANONICAL_BRANCH_A_{request.Seed}"
        );

        string blockHashB = BftCryptography.ComputeBlockHash(
            request.Height,
            request.View,
            parentHash,
            genesis[leaderIdx].ValidatorId,
            $"FORKED_BRANCH_B_{request.Seed}"
        );

        List<EquivocationFraudProof> proofs = [];
        long totalBurned = 0;
        List<string> slashedIds = [];

        if (normalizedAttack != "SILENT_LEADER")
        {
            for (int i = 0; i < attackers.Count; i++)
            {
                ValidatorState attacker = attackers[i];
                string phase = i % 2 == 0 ? "PRE_COMMIT" : "PREPARE";
                string sigA = BftCryptography.SignPartialBls(attacker.ValidatorId, phase, request.Height, request.View, blockHashA);
                string sigB = BftCryptography.SignPartialBls(attacker.ValidatorId, phase, request.Height, request.View, blockHashB);
                string evidenceHash = BftCryptography.ComputeEvidenceHash(attacker.ValidatorId, request.Height, request.View, phase, blockHashA, blockHashB);

                long burned = (long)Math.Round(attacker.InitialStake * (slashPercent / 100.0), MidpointRounding.AwayFromZero);
                long postSlash = attacker.InitialStake - burned;
                totalBurned += burned;
                slashedIds.Add(attacker.ValidatorId);

                long baseTimestamp = 1_764_800_000_000L + request.View * 1_000L + i * 35L;
                proofs.Add(new EquivocationFraudProof(
                    EvidenceHash: evidenceHash,
                    ValidatorId: attacker.ValidatorId,
                    Moniker: attacker.Moniker,
                    BlsPublicKey: attacker.BlsPublicKey,
                    Height: request.Height,
                    View: request.View,
                    Phase: phase,
                    VoteA: new SignedVoteRecord(attacker.ValidatorId, phase, request.Height, request.View, blockHashA, sigA, baseTimestamp),
                    VoteB: new SignedVoteRecord(attacker.ValidatorId, phase, request.Height, request.View, blockHashB, sigB, baseTimestamp + 18L),
                    VerifiedConflict: !string.Equals(blockHashA, blockHashB, StringComparison.Ordinal),
                    SlashPercent: slashPercent,
                    PreSlashStake: attacker.InitialStake,
                    SlashedStake: burned,
                    PostSlashStake: postSlash,
                    Tombstoned: true
                ));
            }
        }

        bool silentLeader = normalizedAttack is "SILENT_LEADER" or "COMBINED";
        RoundExecutionResult postAttackRound = RunRound(new RunRoundRequest(
            ValidatorCount: n,
            View: request.View,
            Height: request.Height,
            NetworkDelayMs: request.NetworkDelayMs,
            SilentLeader: silentLeader,
            ByzantineCount: normalizedAttack == "SILENT_LEADER" ? 0 : attackers.Count,
            ConsecutiveTimeouts: silentLeader ? 1 : 0,
            Seed: request.Seed,
            ParentHash: parentHash,
            SlashedValidatorIds: slashedIds
        ));

        int remainingActive = n - slashedIds.Count;
        int postSlashF = remainingActive >= 4 ? ComputeMaxFaults(remainingActive) : 0;
        bool safetyPreserved = attackers.Count <= f;
        bool forkRisk = attackers.Count > f;

        SlashingSummary summary = new(
            TotalEquivocators: proofs.Count,
            CorrelatedSlashPercent: slashPercent,
            TotalBurnedStake: totalBurned,
            BurnedPercentOfGenesis: Math.Round((totalBurned * 100.0) / genesisTotalStake, 2),
            ActiveValidatorsRemaining: remainingActive,
            PostSlashMaxFaultsF: postSlashF,
            SafetyPreserved: safetyPreserved,
            ForkRiskDetected: forkRisk,
            AttackType: normalizedAttack
        );

        return new ByzantineInjectionResult(
            FraudProofs: proofs,
            SlashingSummary: summary,
            PostAttackRound: postAttackRound
        );
    }

    private static List<ThreeChainBlockNode> BuildThreeChainLineage(
        int currentHeight,
        int effectiveView,
        string parentHash,
        string currentBlockHash,
        string activeLeaderId,
        string currentQcHash,
        bool currentCommitted,
        IReadOnlyList<ValidatorState> genesis)
    {
        int n = genesis.Count;
        int h0 = Math.Max(1, currentHeight - 3);
        int h1 = Math.Max(1, currentHeight - 2);
        int h2 = Math.Max(1, currentHeight - 1);
        int v0 = Math.Max(1, effectiveView - 3);
        int v1 = Math.Max(1, effectiveView - 2);
        int v2 = Math.Max(1, effectiveView - 1);

        string p0 = genesis[(v0 - 1) % n].ValidatorId;
        string p1 = genesis[(v1 - 1) % n].ValidatorId;
        string p2 = genesis[(v2 - 1) % n].ValidatorId;

        string b0 = BftCryptography.ComputeBlockHash(h0, v0, "0xgenesis_root", p0, "DECIDED_ANCESTOR");
        string b1 = BftCryptography.ComputeBlockHash(h1, v1, b0, p1, "COMMITTED_PARENT");
        string b2 = parentHash;

        return
        [
            new ThreeChainBlockNode(h0, v0, b0, "0xgenesis_root", p0, "DECIDED", $"0xqc_{BftCryptography.Sha256Hex(b0)[..16]}", true),
            new ThreeChainBlockNode(h1, v1, b1, b0, p1, "COMMITTED", $"0xqc_{BftCryptography.Sha256Hex(b1)[..16]}", true),
            new ThreeChainBlockNode(h2, v2, b2, b1, p2, "PRE_COMMITTED", $"0xqc_{BftCryptography.Sha256Hex(b2)[..16]}", currentCommitted),
            new ThreeChainBlockNode(currentHeight, effectiveView, currentBlockHash, b2, activeLeaderId, currentCommitted ? "DECIDED" : "HALTED", currentQcHash, currentCommitted)
        ];
    }

    public static void ValidateValidatorCount(int validatorCount)
    {
        if (validatorCount < MinValidators || validatorCount > MaxValidators)
        {
            throw new ArgumentOutOfRangeException(
                nameof(validatorCount),
                $"ValidatorCount must be between {MinValidators} and {MaxValidators}."
            );
        }
    }
}
