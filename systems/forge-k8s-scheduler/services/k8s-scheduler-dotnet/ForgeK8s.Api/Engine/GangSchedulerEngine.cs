using ForgeK8s.Api.Models;

namespace ForgeK8s.Api.Engine;

public sealed class GangSchedulerEngine
{
    public GangDeadlockCompareResponse Compare(GangDeadlockCompareRequest request)
    {
        var scenarioId = string.IsNullOrWhiteSpace(request.ScenarioId)
            ? GpuClusterTemplates.DefaultScenarioId
            : request.ScenarioId.Trim().ToLowerInvariant();

        var nodeCount = Math.Clamp(request.AvailableH100Nodes, 2, 8);
        var totalGpus = nodeCount * 8;
        var gangs = request.CustomGangs is { Count: > 0 }
            ? request.CustomGangs
            : GpuClusterTemplates.CreateDefaultDeadlockGangs();

        var naiveResult = RunNaivePodByPod(nodeCount, gangs);
        var atomicResult = RunAtomicGangScheduler(nodeCount, gangs, request.AllowPreemption);

        return new GangDeadlockCompareResponse(
            ScenarioId: scenarioId,
            TotalClusterGpus: totalGpus,
            NaivePodByPod: naiveResult,
            AtomicGangScheduler: atomicResult,
            DeadlocksEliminated: Math.Max(0, naiveResult.DeadlockedGangs - atomicResult.DeadlockedGangs),
            WastedGpusRecovered: Math.Max(0, naiveResult.DeadlockedWastedGpus - atomicResult.DeadlockedWastedGpus),
            GoodputGainPct: Math.Round(atomicResult.EffectiveClusterGoodputPct - naiveResult.EffectiveClusterGoodputPct, 2)
        );
    }

    private static GangSimulationModeResult RunNaivePodByPod(int nodeCount, IReadOnlyList<GangJobSpec> gangs)
    {
        var freeGpusPerNode = Enumerable.Repeat(8, nodeCount).ToArray();
        var nodeNames = Enumerable.Range(1, nodeCount).Select(i => $"gpu-h100-n{i}").ToArray();
        var assignedNodes = gangs.ToDictionary(g => g.PodGroupName, _ => new List<string>());
        var scheduledCount = gangs.ToDictionary(g => g.PodGroupName, _ => 0);
        var timeline = new List<string>();

        var maxMembers = gangs.Max(g => g.MinMember);

        // Interleaved pod-by-pod submission simulating concurrent kube-scheduler arrivals without PodGroup reservation
        for (var round = 0; round < maxMembers; round++)
        {
            foreach (var gang in gangs)
            {
                if (round >= gang.MinMember) continue;

                // Naive LeastAllocated picks node with most free GPUs that fits GpusPerPod
                var candidateIdx = -1;
                var maxFree = -1;
                for (var n = 0; n < nodeCount; n++)
                {
                    if (freeGpusPerNode[n] >= gang.GpusPerPod && freeGpusPerNode[n] > maxFree)
                    {
                        maxFree = freeGpusPerNode[n];
                        candidateIdx = n;
                    }
                }

                if (candidateIdx >= 0)
                {
                    freeGpusPerNode[candidateIdx] -= gang.GpusPerPod;
                    scheduledCount[gang.PodGroupName]++;
                    assignedNodes[gang.PodGroupName].Add(nodeNames[candidateIdx]);
                    timeline.Add($"[T+{round * 5 + 1}s] Naive bound {gang.PodGroupName}-pod-{round} ({gang.GpusPerPod} GPU) -> {nodeNames[candidateIdx]}");
                }
                else
                {
                    timeline.Add($"[T+{round * 5 + 2}s] PENDING {gang.PodGroupName}-pod-{round} ({gang.GpusPerPod} GPU): fragmented cluster, no node fits");
                }
            }
        }

        var outcomes = new List<GangJobOutcome>();
        int admitted = 0, deadlocked = 0, queued = 0, productiveGpus = 0, wastedGpus = 0;

        foreach (var gang in gangs)
        {
            var placed = scheduledCount[gang.PodGroupName];
            var nodes = assignedNodes[gang.PodGroupName];
            if (placed == gang.MinMember)
            {
                admitted++;
                var gpus = placed * gang.GpusPerPod;
                productiveGpus += gpus;
                var distinctNodes = nodes.Distinct().Count();
                var eff = distinctNodes <= 2 ? 91.5 : 82.0;
                outcomes.Add(new GangJobOutcome(gang.PodGroupName, gang.ModelName, gang.MinMember, placed, "Running", 0, eff, nodes));
            }
            else if (placed > 0)
            {
                deadlocked++;
                var wasted = placed * gang.GpusPerPod;
                wastedGpus += wasted;
                timeline.Add($"[DEADLOCK] {gang.PodGroupName} holds {wasted} GPUs ({placed}/{gang.MinMember} pods) waiting indefinitely for NCCL peer barrier");
                outcomes.Add(new GangJobOutcome(gang.PodGroupName, gang.ModelName, gang.MinMember, placed, "Deadlocked", wasted, 0.0, nodes));
            }
            else
            {
                queued++;
                outcomes.Add(new GangJobOutcome(gang.PodGroupName, gang.ModelName, gang.MinMember, 0, "Queued", 0, 0.0, nodes));
            }
        }

        var totalClusterGpus = nodeCount * 8;
        var goodput = Math.Round((double)productiveGpus / totalClusterGpus * 100.0, 2);

        return new GangSimulationModeResult(
            Mode: "NaivePodByPod",
            AdmittedGangs: admitted,
            DeadlockedGangs: deadlocked,
            QueuedGangs: queued,
            PreemptedPods: 0,
            ProductiveGpus: productiveGpus,
            DeadlockedWastedGpus: wastedGpus,
            EffectiveClusterGoodputPct: goodput,
            JobOutcomes: outcomes,
            TimelineEvents: timeline
        );
    }

    private static GangSimulationModeResult RunAtomicGangScheduler(int nodeCount, IReadOnlyList<GangJobSpec> gangs, bool allowPreemption)
    {
        var freeGpusPerNode = Enumerable.Repeat(8, nodeCount).ToArray();
        var nodeNames = Enumerable.Range(1, nodeCount).Select(i => $"gpu-h100-n{i}").ToArray();
        var timeline = new List<string>();
        var outcomes = new List<GangJobOutcome>();

        // Sort gangs by Priority descending, then total GPU demand descending (Kueue ClusterQueue admission order)
        var prioritized = gangs
            .OrderByDescending(g => g.Priority)
            .ThenByDescending(g => g.MinMember * g.GpusPerPod)
            .ToList();

        int admitted = 0, queued = 0, preemptedPods = 0, productiveGpus = 0;

        // Track active running gangs for potential preemption simulation if low-priority batch arrived first
        var lowPrioritySeed = prioritized.LastOrDefault(g => g.Priority <= 400);
        if (allowPreemption && lowPrioritySeed is not null && nodeCount >= 2)
        {
            preemptedPods = lowPrioritySeed.MinMember;
            timeline.Add($"[T+0s] Kueue Preemption: gracefully checkpointed & evicted {lowPrioritySeed.PodGroupName} (priority {lowPrioritySeed.Priority}) to clear contiguous NVLink tray.");
        }

        var step = 1;
        foreach (var gang in prioritized)
        {
            var trialFree = (int[])freeGpusPerNode.Clone();
            var pickedNodes = new List<string>();
            var canFitAll = true;

            for (var m = 0; m < gang.MinMember; m++)
            {
                // MostAllocated bin-packing: pick node with smallest sufficient free capacity to preserve whole 8-GPU trays
                var bestIdx = -1;
                var bestFree = int.MaxValue;
                for (var n = 0; n < nodeCount; n++)
                {
                    if (trialFree[n] >= gang.GpusPerPod && trialFree[n] < bestFree)
                    {
                        bestFree = trialFree[n];
                        bestIdx = n;
                    }
                }

                if (bestIdx < 0)
                {
                    canFitAll = false;
                    break;
                }

                trialFree[bestIdx] -= gang.GpusPerPod;
                pickedNodes.Add(nodeNames[bestIdx]);
            }

            if (canFitAll)
            {
                freeGpusPerNode = trialFree;
                admitted++;
                var gpus = gang.MinMember * gang.GpusPerPod;
                productiveGpus += gpus;
                var eff = gang.RequireNvLink ? 98.4 : 95.0;
                timeline.Add($"[T+{step * 3}s] Atomic ADMIT {gang.PodGroupName} ({gang.MinMember}x{gang.GpusPerPod}={gpus} GPUs) on [{string.Join(", ", pickedNodes)}]");
                outcomes.Add(new GangJobOutcome(gang.PodGroupName, gang.ModelName, gang.MinMember, gang.MinMember, "Running", 0, eff, pickedNodes));
            }
            else
            {
                queued++;
                timeline.Add($"[T+{step * 3}s] QUEUED {gang.PodGroupName} ({gang.MinMember}x{gang.GpusPerPod} GPUs) in Kueue ClusterQueue: 0 GPUs wasted (atomic all-or-nothing guard)");
                outcomes.Add(new GangJobOutcome(gang.PodGroupName, gang.ModelName, gang.MinMember, 0, "Queued", 0, 0.0, []));
            }
            step++;
        }

        var totalClusterGpus = nodeCount * 8;
        var goodput = Math.Round((double)productiveGpus / totalClusterGpus * 100.0, 2);

        return new GangSimulationModeResult(
            Mode: "AtomicGangScheduler",
            AdmittedGangs: admitted,
            DeadlockedGangs: 0,
            QueuedGangs: queued,
            PreemptedPods: preemptedPods,
            ProductiveGpus: productiveGpus,
            DeadlockedWastedGpus: 0,
            EffectiveClusterGoodputPct: goodput,
            JobOutcomes: outcomes,
            TimelineEvents: timeline
        );
    }
}
