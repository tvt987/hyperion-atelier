using ForgeK8s.Api.Models;

namespace ForgeK8s.Api.Engine;

public sealed class KubeSchedulerEngine
{
    private const double WeightResourcesFit = 0.45;
    private const double WeightNvLinkLocality = 0.25;
    private const double WeightTopologySpread = 0.15;
    private const double WeightMigPacking = 0.15;

    private sealed class MutableGpuSlot
    {
        public int SlotIndex { get; init; }
        public string Mode { get; set; } = "Idle";
        public int UsedSlices { get; set; }
        public int MaxSlices { get; set; } = 1;
        public List<string> PodIds { get; } = [];

        public MutableGpuSlot Clone()
        {
            var copy = new MutableGpuSlot
            {
                SlotIndex = SlotIndex,
                Mode = Mode,
                UsedSlices = UsedSlices,
                MaxSlices = MaxSlices
            };
            copy.PodIds.AddRange(PodIds);
            return copy;
        }
    }

    private sealed class MutableNodeState
    {
        public ClusterNodeSpec Spec { get; }
        public CapacityType CapacityType { get; set; }
        public NodePowerState PowerState { get; set; } = NodePowerState.Active;
        public int UsedCpuCores { get; set; }
        public int UsedRamGiB { get; set; }
        public List<string> AssignedPodIds { get; } = [];
        public List<WorkloadPodSpec> AssignedPods { get; } = [];
        public List<MutableGpuSlot> GpuSlots { get; }

        public MutableNodeState(ClusterNodeSpec spec)
        {
            Spec = spec;
            CapacityType = spec.CapacityType;
            GpuSlots = Enumerable.Range(0, spec.TotalGpus)
                .Select(i => new MutableGpuSlot { SlotIndex = i })
                .ToList();
        }

        public MutableNodeState Clone()
        {
            var copy = new MutableNodeState(Spec)
            {
                CapacityType = CapacityType,
                PowerState = PowerState,
                UsedCpuCores = UsedCpuCores,
                UsedRamGiB = UsedRamGiB
            };
            copy.AssignedPodIds.AddRange(AssignedPodIds);
            copy.AssignedPods.AddRange(AssignedPods);
            copy.GpuSlots.Clear();
            foreach (var slot in GpuSlots)
            {
                copy.GpuSlots.Add(slot.Clone());
            }
            return copy;
        }

        public double EffectiveUsedGpus()
        {
            double total = 0.0;
            foreach (var slot in GpuSlots)
            {
                if (slot.Mode == "Idle") continue;
                total += slot.Mode switch
                {
                    "FullGpu" => 1.0,
                    "Mig1g10gb" => slot.UsedSlices / 7.0,
                    "Mig3g40gb" => slot.UsedSlices * (3.0 / 7.0),
                    _ => 0.0
                };
            }
            return Math.Round(total, 4);
        }

        public int AllocatedPhysicalGpus() => GpuSlots.Count(s => s.Mode != "Idle");

        public double CurrentHourlyCost()
        {
            if (PowerState == NodePowerState.PoweredDown)
            {
                return 0.0;
            }
            return CapacityType == CapacityType.Spot ? Spec.SpotHourlyUsd : Spec.OnDemandHourlyUsd;
        }
    }

    public ScheduleWorkloadResponse Schedule(ScheduleWorkloadRequest request)
    {
        var scenarioId = string.IsNullOrWhiteSpace(request.ScenarioId)
            ? GpuClusterTemplates.DefaultScenarioId
            : request.ScenarioId.Trim().ToLowerInvariant();

        var nodeSpecs = request.CustomNodes is { Count: > 0 }
            ? request.CustomNodes
            : GpuClusterTemplates.CreateDefaultClusterNodes();

        var pods = request.CustomPods is { Count: > 0 }
            ? request.CustomPods
            : GpuClusterTemplates.CreateScenarioWorkloads(scenarioId);

        var states = nodeSpecs.Select(n => new MutableNodeState(n)).ToList();
        var decisions = new List<PodPlacementDecision>();

        if (request.EnableGangScheduling)
        {
            ScheduleWithAtomicGangs(states, pods, request, decisions);
        }
        else
        {
            SchedulePodByPod(states, pods, request, decisions);
        }

        return BuildResponse(scenarioId, request, states, decisions);
    }

    internal (IReadOnlyList<NodeAllocationSnapshot> Nodes, IReadOnlyList<PodPlacementDecision> EvictionDecisions)
        RescheduleEvictedPods(
            IReadOnlyList<ClusterNodeSpec> nodeSpecs,
            IReadOnlyList<WorkloadPodSpec> allPods,
            ScheduleWorkloadResponse currentSchedule,
            string drainingNodeId,
            ScheduleWorkloadRequest request)
    {
        var podLookup = allPods.ToDictionary(p => p.PodId, StringComparer.Ordinal);
        var states = nodeSpecs.Select(n => new MutableNodeState(n)).ToList();
        var stateLookup = states.ToDictionary(s => s.Spec.NodeId, StringComparer.Ordinal);

        // Rebuild exact pre-drain state for all non-draining nodes; mark drainingNodeId as Draining
        foreach (var snap in currentSchedule.Nodes)
        {
            if (!stateLookup.TryGetValue(snap.NodeId, out var st)) continue;
            st.CapacityType = snap.CapacityType;
            if (string.Equals(snap.NodeId, drainingNodeId, StringComparison.OrdinalIgnoreCase))
            {
                st.PowerState = NodePowerState.Draining;
                continue;
            }
            st.PowerState = snap.PowerState;
            st.UsedCpuCores = snap.UsedCpuCores;
            st.UsedRamGiB = snap.UsedRamGiB;
            st.AssignedPodIds.AddRange(snap.AssignedPodIds);
            foreach (var pid in snap.AssignedPodIds)
            {
                if (podLookup.TryGetValue(pid, out var pSpec))
                {
                    st.AssignedPods.Add(pSpec);
                }
            }
            for (var i = 0; i < Math.Min(st.GpuSlots.Count, snap.GpuSlots.Count); i++)
            {
                st.GpuSlots[i].Mode = snap.GpuSlots[i].Mode;
                st.GpuSlots[i].UsedSlices = snap.GpuSlots[i].UsedSlices;
                st.GpuSlots[i].MaxSlices = snap.GpuSlots[i].MaxSlices;
                st.GpuSlots[i].PodIds.AddRange(snap.GpuSlots[i].PodIds);
            }
        }

        var targetSnap = currentSchedule.Nodes.FirstOrDefault(n =>
            string.Equals(n.NodeId, drainingNodeId, StringComparison.OrdinalIgnoreCase));
        var evictedPods = (targetSnap?.AssignedPodIds ?? [])
            .Where(pid => podLookup.ContainsKey(pid))
            .Select(pid => podLookup[pid])
            .OrderByDescending(p => p.Priority)
            .ThenBy(p => p.PodId, StringComparer.Ordinal)
            .ToList();

        var evictionDecisions = new List<PodPlacementDecision>();
        foreach (var pod in evictedPods)
        {
            var dec = TryScheduleSinglePod(states, pod, request, preferredNvLinkDomain: null);
            evictionDecisions.Add(dec);
        }

        return (states.Select(ToSnapshot).ToList(), evictionDecisions);
    }

    public static int MaxSlicesForMig(MigProfile profile) => profile switch
    {
        MigProfile.Mig1g10gb => 7,
        MigProfile.Mig3g40gb => 2,
        _ => 1
    };

    public static string ModeNameForMig(MigProfile profile) => profile switch
    {
        MigProfile.Mig1g10gb => "Mig1g10gb",
        MigProfile.Mig3g40gb => "Mig3g40gb",
        _ => "FullGpu"
    };

    public static double EffectiveGpuDemand(WorkloadPodSpec pod) => pod.MigProfile switch
    {
        MigProfile.Mig1g10gb => pod.GpuCount / 7.0,
        MigProfile.Mig3g40gb => pod.GpuCount * (3.0 / 7.0),
        _ => pod.GpuCount
    };

    private static void SchedulePodByPod(
        List<MutableNodeState> states,
        IReadOnlyList<WorkloadPodSpec> pods,
        ScheduleWorkloadRequest request,
        List<PodPlacementDecision> decisions)
    {
        foreach (var pod in pods)
        {
            var decision = TryScheduleSinglePod(states, pod, request, preferredNvLinkDomain: null);
            decisions.Add(decision);
        }
    }

    private static void ScheduleWithAtomicGangs(
        List<MutableNodeState> states,
        IReadOnlyList<WorkloadPodSpec> pods,
        ScheduleWorkloadRequest request,
        List<PodPlacementDecision> decisions)
    {
        // Group pods by PodGroupName (non-null) or singleton pod
        var units = new List<(int Priority, double TotalGpuDemand, string? GroupName, List<WorkloadPodSpec> Members)>();
        var grouped = new Dictionary<string, List<WorkloadPodSpec>>(StringComparer.OrdinalIgnoreCase);

        foreach (var pod in pods)
        {
            if (!string.IsNullOrWhiteSpace(pod.PodGroupName))
            {
                if (!grouped.TryGetValue(pod.PodGroupName, out var list))
                {
                    list = [];
                    grouped[pod.PodGroupName] = list;
                    units.Add((pod.Priority, 0, pod.PodGroupName, list));
                }
                list.Add(pod);
            }
            else
            {
                units.Add((pod.Priority, EffectiveGpuDemand(pod), null, [pod]));
            }
        }

        // Recompute gang aggregate priority and GPU demand, then order descending
        var orderedUnits = units
            .Select(u => (
                Priority: u.Members.Max(m => m.Priority),
                TotalGpuDemand: u.Members.Sum(EffectiveGpuDemand),
                u.GroupName,
                u.Members))
            .OrderByDescending(u => u.Priority)
            .ThenByDescending(u => u.TotalGpuDemand)
            .ToList();

        foreach (var unit in orderedUnits)
        {
            if (unit.GroupName is null || unit.Members.Count == 1)
            {
                var decision = TryScheduleSinglePod(states, unit.Members[0], request, preferredNvLinkDomain: null);
                decisions.Add(decision);
                continue;
            }

            // Atomic gang placement with rollback if any member fails
            var snapshot = states.Select(s => s.Clone()).ToList();
            var gangDecisions = new List<PodPlacementDecision>();
            string? lockedNvLinkDomain = PickBestNvLinkDomainForGang(states, unit.Members, request);
            var allScheduled = true;

            foreach (var member in unit.Members)
            {
                var decision = TryScheduleSinglePod(states, member, request, lockedNvLinkDomain);
                gangDecisions.Add(decision);
                if (!decision.Scheduled)
                {
                    allScheduled = false;
                    break;
                }
                lockedNvLinkDomain ??= decision.AssignedNvLinkDomain;
            }

            if (allScheduled)
            {
                decisions.AddRange(gangDecisions);
            }
            else
            {
                // Rollback cluster state atomically
                for (var i = 0; i < states.Count; i++)
                {
                    states[i] = snapshot[i];
                }

                foreach (var member in unit.Members)
                {
                    decisions.Add(new PodPlacementDecision(
                        PodId: member.PodId,
                        WorkloadName: member.WorkloadName,
                        PodGroupName: member.PodGroupName,
                        Scheduled: false,
                        AssignedNodeId: null,
                        AssignedNvLinkDomain: null,
                        AssignedGpuSlots: [],
                        MigProfile: member.MigProfile,
                        WinningScore: 0.0,
                        Reason: $"GangAtomicRollback: PodGroup '{unit.GroupName}' requires {unit.Members.Count} members atomically; rolling back to prevent deadlock.",
                        FilterRejections: [],
                        CandidateScores: []
                    ));
                }
            }
        }
    }

    private static string? PickBestNvLinkDomainForGang(
        List<MutableNodeState> states,
        List<WorkloadPodSpec> members,
        ScheduleWorkloadRequest request)
    {
        if (!request.EnforceNvLinkTopology || !members.Any(m => m.RequireNvLinkDomain))
        {
            return null;
        }

        var requiredArch = members[0].RequiredGpuArch;
        var totalNeededGpus = members.Sum(m => m.GpuCount);

        var domainCandidate = states
            .Where(s => s.PowerState == NodePowerState.Active && s.Spec.GpuArch == requiredArch)
            .GroupBy(s => s.Spec.NvLinkDomain)
            .Select(g => new
            {
                Domain = g.Key,
                FreeGpus = g.Sum(n => n.GpuSlots.Count(slot => slot.Mode == "Idle")),
                ActiveCount = g.Count(n => n.AssignedPodIds.Count > 0)
            })
            .Where(d => d.FreeGpus >= totalNeededGpus)
            .OrderByDescending(d => request.Strategy == ScoringStrategy.MostAllocated ? d.ActiveCount : -d.ActiveCount)
            .ThenBy(d => d.FreeGpus)
            .FirstOrDefault();

        return domainCandidate?.Domain;
    }

    private static PodPlacementDecision TryScheduleSinglePod(
        List<MutableNodeState> states,
        WorkloadPodSpec pod,
        ScheduleWorkloadRequest request,
        string? preferredNvLinkDomain)
    {
        var rejections = new List<FilterRejection>();
        var candidates = new List<(MutableNodeState Node, List<int> SlotIndices)>();

        foreach (var node in states)
        {
            if (node.PowerState != NodePowerState.Active)
            {
                rejections.Add(new FilterRejection(node.Spec.NodeId, "NodeUnschedulable", "Node is powered down or draining."));
                continue;
            }

            if (!CheckTaintToleration(node.Spec, pod, out var taintReason))
            {
                rejections.Add(new FilterRejection(node.Spec.NodeId, "TaintToleration", taintReason));
                continue;
            }

            if (node.Spec.GpuArch != pod.RequiredGpuArch)
            {
                rejections.Add(new FilterRejection(
                    node.Spec.NodeId,
                    "NodeAffinity",
                    $"GPU architecture mismatch: node has {node.Spec.GpuArch}, pod requires {pod.RequiredGpuArch}."));
                continue;
            }

            if (node.UsedCpuCores + pod.CpuCores > node.Spec.TotalCpuCores)
            {
                rejections.Add(new FilterRejection(
                    node.Spec.NodeId,
                    "NodeResourcesFit",
                    $"Insufficient CPU: need {pod.CpuCores} cores, free {node.Spec.TotalCpuCores - node.UsedCpuCores}."));
                continue;
            }

            if (node.UsedRamGiB + pod.RamGiB > node.Spec.TotalRamGiB)
            {
                rejections.Add(new FilterRejection(
                    node.Spec.NodeId,
                    "NodeResourcesFit",
                    $"Insufficient RAM: need {pod.RamGiB} GiB, free {node.Spec.TotalRamGiB - node.UsedRamGiB} GiB."));
                continue;
            }

            var slots = FindAllocatableGpuSlots(node, pod, request.EnableMigPacking);
            if (slots is null)
            {
                rejections.Add(new FilterRejection(
                    node.Spec.NodeId,
                    "NodeResourcesFit",
                    $"Insufficient GPU/MIG slots for {pod.GpuCount}x {pod.MigProfile}."));
                continue;
            }

            if (request.EnforceNvLinkTopology && pod.RequireNvLinkDomain && pod.GpuCount > node.Spec.TotalGpus)
            {
                rejections.Add(new FilterRejection(
                    node.Spec.NodeId,
                    "NVLinkTopologyFilter",
                    $"Pod requires {pod.GpuCount} contiguous NVLink GPUs exceeding tray capacity {node.Spec.TotalGpus}."));
                continue;
            }

            candidates.Add((node, slots));
        }

        if (candidates.Count == 0)
        {
            return new PodPlacementDecision(
                PodId: pod.PodId,
                WorkloadName: pod.WorkloadName,
                PodGroupName: pod.PodGroupName,
                Scheduled: false,
                AssignedNodeId: null,
                AssignedNvLinkDomain: null,
                AssignedGpuSlots: [],
                MigProfile: pod.MigProfile,
                WinningScore: 0.0,
                Reason: "Unschedulable: 0 nodes passed Filter pipeline.",
                FilterRejections: rejections,
                CandidateScores: []
            );
        }

        // Score all surviving candidates
        var scores = new List<(MutableNodeState Node, List<int> Slots, PluginScoreBreakdown Breakdown)>();
        foreach (var (node, slots) in candidates)
        {
            var breakdown = ScoreCandidate(node, states, pod, request, preferredNvLinkDomain);
            scores.Add((node, slots, breakdown));
        }

        var winner = scores
            .OrderByDescending(s => s.Breakdown.WeightedTotalScore)
            .ThenBy(s => s.Node.Spec.NodeId, StringComparer.Ordinal)
            .First();

        CommitPlacement(winner.Node, pod, winner.Slots, request.EnableMigPacking);

        return new PodPlacementDecision(
            PodId: pod.PodId,
            WorkloadName: pod.WorkloadName,
            PodGroupName: pod.PodGroupName,
            Scheduled: true,
            AssignedNodeId: winner.Node.Spec.NodeId,
            AssignedNvLinkDomain: winner.Node.Spec.NvLinkDomain,
            AssignedGpuSlots: winner.Slots,
            MigProfile: pod.MigProfile,
            WinningScore: winner.Breakdown.WeightedTotalScore,
            Reason: $"Bound via {request.Strategy} (Score {winner.Breakdown.WeightedTotalScore:F1}/100, NVLink {winner.Node.Spec.NvLinkDomain}).",
            FilterRejections: rejections,
            CandidateScores: scores.Select(s => s.Breakdown).OrderByDescending(b => b.WeightedTotalScore).ToList()
        );
    }

    private static bool CheckTaintToleration(ClusterNodeSpec node, WorkloadPodSpec pod, out string reason)
    {
        foreach (var taint in node.Taints)
        {
            if (!string.Equals(taint.Effect, "NoSchedule", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            var tolerated = pod.Tolerations.Any(tol =>
                string.Equals(tol.Key, taint.Key, StringComparison.OrdinalIgnoreCase) &&
                (string.Equals(tol.Operator, "Exists", StringComparison.OrdinalIgnoreCase) ||
                 string.Equals(tol.Value, taint.Value, StringComparison.OrdinalIgnoreCase)) &&
                (string.IsNullOrWhiteSpace(tol.Effect) ||
                 string.Equals(tol.Effect, taint.Effect, StringComparison.OrdinalIgnoreCase)));

            if (!tolerated)
            {
                reason = $"Pod does not tolerate node taint {taint.Key}={taint.Value}:{taint.Effect}.";
                return false;
            }
        }

        reason = string.Empty;
        return true;
    }

    private static List<int>? FindAllocatableGpuSlots(MutableNodeState node, WorkloadPodSpec pod, bool enableMigPacking)
    {
        if (pod.GpuCount <= 0)
        {
            return [];
        }

        if (pod.MigProfile == MigProfile.None)
        {
            var idleSlots = node.GpuSlots
                .Where(s => s.Mode == "Idle")
                .Take(pod.GpuCount)
                .Select(s => s.SlotIndex)
                .ToList();
            return idleSlots.Count == pod.GpuCount ? idleSlots : null;
        }

        var targetMode = ModeNameForMig(pod.MigProfile);
        var maxSlices = MaxSlicesForMig(pod.MigProfile);

        // If MIG packing is enabled, pack into an existing compatible MIG GPU slot first!
        if (enableMigPacking)
        {
            var existingMigSlot = node.GpuSlots
                .Where(s => s.Mode == targetMode && s.UsedSlices + pod.GpuCount <= s.MaxSlices)
                .OrderByDescending(s => s.UsedSlices)
                .FirstOrDefault();

            if (existingMigSlot is not null)
            {
                return [existingMigSlot.SlotIndex];
            }
        }

        // Otherwise allocate a fresh idle physical GPU and partition it
        if (pod.GpuCount <= maxSlices)
        {
            var idleSlot = node.GpuSlots.FirstOrDefault(s => s.Mode == "Idle");
            if (idleSlot is not null)
            {
                return [idleSlot.SlotIndex];
            }
        }

        return null;
    }

    private static PluginScoreBreakdown ScoreCandidate(
        MutableNodeState node,
        List<MutableNodeState> allNodes,
        WorkloadPodSpec pod,
        ScheduleWorkloadRequest request,
        string? preferredNvLinkDomain)
    {
        // 1. NodeResourcesFit (Multi-dimensional CPU + RAM + GPU vector)
        var postCpuRatio = (double)(node.UsedCpuCores + pod.CpuCores) / node.Spec.TotalCpuCores;
        var postRamRatio = (double)(node.UsedRamGiB + pod.RamGiB) / node.Spec.TotalRamGiB;
        var postGpuRatio = Math.Min(1.0, (node.EffectiveUsedGpus() + EffectiveGpuDemand(pod)) / node.Spec.TotalGpus);

        var vectorUtil = (0.20 * postCpuRatio) + (0.25 * postRamRatio) + (0.55 * postGpuRatio);
        var resourcesFitScore = request.Strategy == ScoringStrategy.MostAllocated
            ? Math.Clamp(vectorUtil * 100.0, 0.0, 100.0)
            : Math.Clamp((1.0 - vectorUtil) * 100.0, 0.0, 100.0);

        // 2. NVLink Locality Score
        double nvLinkScore;
        if (!string.IsNullOrWhiteSpace(preferredNvLinkDomain))
        {
            nvLinkScore = string.Equals(node.Spec.NvLinkDomain, preferredNvLinkDomain, StringComparison.OrdinalIgnoreCase)
                ? 100.0
                : 35.0;
        }
        else if (!string.IsNullOrWhiteSpace(pod.PodGroupName))
        {
            var siblingInSameDomain = allNodes.Any(n =>
                string.Equals(n.Spec.NvLinkDomain, node.Spec.NvLinkDomain, StringComparison.OrdinalIgnoreCase) &&
                n.AssignedPods.Any(p => string.Equals(p.PodGroupName, pod.PodGroupName, StringComparison.OrdinalIgnoreCase)));
            nvLinkScore = siblingInSameDomain ? 100.0 : (pod.RequireNvLinkDomain ? 80.0 : 60.0);
        }
        else
        {
            nvLinkScore = pod.RequireNvLinkDomain ? (node.Spec.NvLinkBandwidthGBps >= 1800 ? 95.0 : 85.0) : 60.0;
        }

        // 3. TopologySpreadConstraints Score
        double topologyScore;
        if (pod.TopologySpread is not null)
        {
            var zoneCounts = allNodes
                .GroupBy(n => n.Spec.Zone)
                .ToDictionary(
                    g => g.Key,
                    g => g.Sum(n => n.AssignedPods.Count(p => string.Equals(p.WorkloadName, pod.WorkloadName, StringComparison.OrdinalIgnoreCase))));

            var minZoneCount = zoneCounts.Values.Min();
            var candidateCountAfter = zoneCounts.GetValueOrDefault(node.Spec.Zone) + 1;
            var skew = Math.Max(0, candidateCountAfter - minZoneCount - 1);
            topologyScore = skew <= pod.TopologySpread.MaxSkew
                ? Math.Clamp(100.0 - (candidateCountAfter - minZoneCount) * 20.0, 20.0, 100.0)
                : Math.Clamp(30.0 - skew * 15.0, 0.0, 30.0);
        }
        else if (request.Strategy == ScoringStrategy.LeastAllocated)
        {
            var podsInZone = allNodes
                .Where(n => n.Spec.Zone == node.Spec.Zone)
                .Sum(n => n.AssignedPodIds.Count);
            topologyScore = Math.Clamp(100.0 - podsInZone * 12.0, 10.0, 100.0);
        }
        else
        {
            topologyScore = node.AssignedPodIds.Count > 0 ? 80.0 : 50.0;
        }

        // 4. MIG Packing Score
        double migScore;
        if (pod.MigProfile != MigProfile.None)
        {
            var targetMode = ModeNameForMig(pod.MigProfile);
            var hasCompatibleMigSlot = node.GpuSlots.Any(s => s.Mode == targetMode && s.UsedSlices + pod.GpuCount <= s.MaxSlices);
            if (request.EnableMigPacking && hasCompatibleMigSlot)
            {
                migScore = 100.0;
            }
            else if (request.Strategy == ScoringStrategy.MostAllocated)
            {
                migScore = node.AssignedPodIds.Count > 0 ? 70.0 : 30.0;
            }
            else
            {
                migScore = node.AssignedPodIds.Count == 0 ? 85.0 : 40.0;
            }
        }
        else
        {
            var hasMigSlots = node.GpuSlots.Any(s => s.Mode.StartsWith("Mig", StringComparison.Ordinal));
            migScore = hasMigSlots ? 40.0 : 70.0;
        }

        var weighted = Math.Round(
            (resourcesFitScore * WeightResourcesFit) +
            (nvLinkScore * WeightNvLinkLocality) +
            (topologyScore * WeightTopologySpread) +
            (migScore * WeightMigPacking),
            2);

        return new PluginScoreBreakdown(
            NodeId: node.Spec.NodeId,
            NodeResourcesFitScore: Math.Round(resourcesFitScore, 2),
            NvLinkLocalityScore: Math.Round(nvLinkScore, 2),
            TopologySpreadScore: Math.Round(topologyScore, 2),
            MigPackingScore: Math.Round(migScore, 2),
            WeightedTotalScore: weighted
        );
    }

    private static void CommitPlacement(MutableNodeState node, WorkloadPodSpec pod, List<int> slotIndices, bool enableMigPacking)
    {
        node.UsedCpuCores += pod.CpuCores;
        node.UsedRamGiB += pod.RamGiB;
        node.AssignedPodIds.Add(pod.PodId);
        node.AssignedPods.Add(pod);

        if (pod.MigProfile == MigProfile.None)
        {
            foreach (var idx in slotIndices)
            {
                var slot = node.GpuSlots[idx];
                slot.Mode = "FullGpu";
                slot.MaxSlices = 1;
                slot.UsedSlices = 1;
                slot.PodIds.Add(pod.PodId);
            }
        }
        else if (slotIndices.Count > 0)
        {
            var slot = node.GpuSlots[slotIndices[0]];
            var mode = ModeNameForMig(pod.MigProfile);
            var maxSlices = enableMigPacking ? MaxSlicesForMig(pod.MigProfile) : 1;
            slot.Mode = mode;
            slot.MaxSlices = maxSlices;
            slot.UsedSlices += enableMigPacking ? pod.GpuCount : 1;
            slot.PodIds.Add(pod.PodId);
        }
    }

    private static ScheduleWorkloadResponse BuildResponse(
        string scenarioId,
        ScheduleWorkloadRequest request,
        List<MutableNodeState> states,
        List<PodPlacementDecision> decisions)
    {
        return BuildResponseFromSnapshots(
            scenarioId,
            request.Strategy,
            request.EnableGangScheduling,
            request.EnableMigPacking,
            states.Select(ToSnapshot).ToList(),
            decisions);
    }

    internal static ScheduleWorkloadResponse BuildResponseFromSnapshots(
        string scenarioId,
        ScoringStrategy strategy,
        bool gangEnabled,
        bool migEnabled,
        IReadOnlyList<NodeAllocationSnapshot> nodeSnapshots,
        IReadOnlyList<PodPlacementDecision> decisions)
    {
        var activeNodes = nodeSnapshots.Where(n => n.PowerState == NodePowerState.Active).ToList();
        var poweredDown = nodeSnapshots.Count(n => n.PowerState == NodePowerState.PoweredDown);

        var totalActiveCpu = Math.Max(1, activeNodes.Sum(n => n.TotalCpuCores));
        var totalActiveRam = Math.Max(1, activeNodes.Sum(n => n.TotalRamGiB));
        var totalActiveGpus = Math.Max(1, activeNodes.Sum(n => n.TotalGpus));

        var usedCpu = activeNodes.Sum(n => n.UsedCpuCores);
        var usedRam = activeNodes.Sum(n => n.UsedRamGiB);
        var usedEffGpus = activeNodes.Sum(n => n.EffectiveUsedGpus);

        var clusterCpuPct = Math.Round((double)usedCpu / totalActiveCpu * 100.0, 2);
        var clusterRamPct = Math.Round((double)usedRam / totalActiveRam * 100.0, 2);
        var clusterGpuPct = Math.Round(usedEffGpus / totalActiveGpus * 100.0, 2);

        // Fragmentation index (0.0 = perfectly packed, 1.0 = severely fragmented):
        // Completely empty 8-GPU trays are clean capacity (ready for 8-GPU gangs or Karpenter PowerDown).
        // Fragmentation measures stranded GPUs on partially-occupied nodes + unpacked MIG physical-GPU waste.
        var occupiedNodes = activeNodes.Where(n => n.AllocatedPhysicalGpus > 0).ToList();
        double fragScore = 0.0;
        if (occupiedNodes.Count > 0)
        {
            var totalOccupiedCapacity = occupiedNodes.Sum(n => n.TotalGpus);
            var strandedOnPartialNodes = occupiedNodes
                .Where(n => n.GpuUtilizationPct < 99.0)
                .Sum(n => Math.Max(0.0, n.TotalGpus - n.EffectiveUsedGpus));
            var partiallyUsedRatio = (double)occupiedNodes.Count(n => n.GpuUtilizationPct < 85.0) / occupiedNodes.Count;
            var migStrandingWaste = occupiedNodes.Sum(n => Math.Max(0.0, n.AllocatedPhysicalGpus - n.EffectiveUsedGpus));
            fragScore = Math.Clamp(
                (strandedOnPartialNodes / totalOccupiedCapacity) * 0.60 +
                partiallyUsedRatio * 0.25 +
                (migStrandingWaste / totalOccupiedCapacity) * 0.15,
                0.0, 1.0);
        }

        // NVLink locality % across scheduled pods belonging to PodGroups or multi-GPU pods
        var scheduled = decisions.Where(d => d.Scheduled).ToList();
        var groupBuckets = scheduled
            .Where(d => !string.IsNullOrWhiteSpace(d.PodGroupName))
            .GroupBy(d => d.PodGroupName!)
            .ToList();

        double nvLinkLocalityPct = 100.0;
        if (groupBuckets.Count > 0)
        {
            var coherentGroups = groupBuckets.Count(g => g.Select(x => x.AssignedNvLinkDomain).Distinct().Count() == 1);
            nvLinkLocalityPct = Math.Round((double)coherentGroups / groupBuckets.Count * 100.0, 2);
        }

        var totalHourly = Math.Round(nodeSnapshots.Sum(n => n.HourlyCostUsd), 2);
        var summary = new ClusterMetricsSummary(
            ActiveNodes: activeNodes.Count,
            PoweredDownNodes: poweredDown,
            TotalNodes: nodeSnapshots.Count,
            ScheduledPods: scheduled.Count,
            PendingPods: decisions.Count - scheduled.Count,
            ClusterCpuUtilizationPct: clusterCpuPct,
            ClusterRamUtilizationPct: clusterRamPct,
            ClusterGpuUtilizationPct: clusterGpuPct,
            FragmentationIndex: Math.Round(fragScore, 3),
            NvLinkLocalityPct: nvLinkLocalityPct,
            TotalHourlyCostUsd: totalHourly,
            ProjectedMonthlyCostUsd: Math.Round(totalHourly * 730.0, 2),
            SpotNodeCount: activeNodes.Count(n => n.CapacityType == CapacityType.Spot),
            OnDemandNodeCount: activeNodes.Count(n => n.CapacityType == CapacityType.OnDemand)
        );

        return new ScheduleWorkloadResponse(
            ScenarioId: scenarioId,
            Strategy: strategy,
            GangSchedulingEnabled: gangEnabled,
            MigPackingEnabled: migEnabled,
            Placements: decisions,
            Nodes: nodeSnapshots,
            Summary: summary
        );
    }

    private static NodeAllocationSnapshot ToSnapshot(MutableNodeState state)
    {
        var effectiveGpus = state.EffectiveUsedGpus();
        var cpuPct = Math.Round((double)state.UsedCpuCores / state.Spec.TotalCpuCores * 100.0, 2);
        var ramPct = Math.Round((double)state.UsedRamGiB / state.Spec.TotalRamGiB * 100.0, 2);
        var gpuPct = Math.Round(effectiveGpus / state.Spec.TotalGpus * 100.0, 2);

        return new NodeAllocationSnapshot(
            NodeId: state.Spec.NodeId,
            RackId: state.Spec.RackId,
            Zone: state.Spec.Zone,
            NvLinkDomain: state.Spec.NvLinkDomain,
            GpuArch: state.Spec.GpuArch,
            InstanceType: state.Spec.InstanceType,
            CapacityType: state.CapacityType,
            PowerState: state.PowerState,
            TotalCpuCores: state.Spec.TotalCpuCores,
            UsedCpuCores: state.UsedCpuCores,
            TotalRamGiB: state.Spec.TotalRamGiB,
            UsedRamGiB: state.UsedRamGiB,
            TotalGpus: state.Spec.TotalGpus,
            EffectiveUsedGpus: effectiveGpus,
            AllocatedPhysicalGpus: state.AllocatedPhysicalGpus(),
            CpuUtilizationPct: cpuPct,
            RamUtilizationPct: ramPct,
            GpuUtilizationPct: gpuPct,
            HourlyCostUsd: Math.Round(state.CurrentHourlyCost(), 2),
            AssignedPodIds: state.AssignedPodIds.ToList(),
            GpuSlots: state.GpuSlots.Select(s => new GpuSlotState(
                s.SlotIndex, s.Mode, s.UsedSlices, s.MaxSlices, s.PodIds.ToList()
            )).ToList()
        );
    }
}
