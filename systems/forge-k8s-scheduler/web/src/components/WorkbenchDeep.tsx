import { startTransition, useDeferredValue, useMemo, useState } from "react";
import { createDefaultClusterNodes } from "../engine/clusterPresets";
import { compareGangDeadlock } from "../engine/gangConsolidatorTwin";
import { exportKubernetesManifests } from "../engine/manifestExporter";
import { computeStrandingMetrics, evaluateNodeDrain } from "../engine/pdbDrainTwin";
import { scheduleWorkload } from "../engine/schedulerTwin";
import type {
  ConsolidateClusterResponse,
  EvaluateNodeDrainResponse,
  GpuArchitecture,
  MigProfile,
  ScheduleWorkloadResponse,
  ScoringStrategy,
  WorkloadPodSpec,
} from "../engine/types";
import type { Translations } from "../i18n/translations";

export type WorkbenchLabId = "filter" | "mig" | "gangPdb" | "finops" | "yaml";

export interface WorkbenchDeepProps {
  scenarioId: string;
  activeCluster: ScheduleWorkloadResponse;
  consolidation: ConsolidateClusterResponse;
  selectedNodeId: string;
  drainState: EvaluateNodeDrainResponse | null;
  onTriggerNodeDrain: (nodeId: string) => void;
  activeLab: WorkbenchLabId;
  onLabChange: (lab: WorkbenchLabId) => void;
  t: Translations;
}

const PLUGIN_WEIGHTS = [
  { name: "NodeResourcesFit (0.20*CPU + 0.25*RAM + 0.55*GPU)", weight: 45, color: "#1d4ed8" },
  { name: "NVLinkLocalityScore (Switch Domain 900-1800 GB/s)", weight: 25, color: "#059669" },
  { name: "TopologySpreadConstraints (Multi-AZ MaxSkew)", weight: 15, color: "#0284c7" },
  { name: "MigSlicePackingScore (1g.10gb / 3g.40gb Compact)", weight: 15, color: "#d97706" },
] as const;

export default function WorkbenchDeep({
  scenarioId,
  activeCluster,
  consolidation,
  selectedNodeId,
  drainState,
  onTriggerNodeDrain,
  activeLab,
  onLabChange,
  t,
}: WorkbenchDeepProps) {
  // Lab 01: Custom Filter/Score Inspector
  const [strategy, setStrategy] = useState<ScoringStrategy>("MostAllocated");
  const [enableMig, setEnableMig] = useState<boolean>(true);
  const [enableGang, setEnableGang] = useState<boolean>(true);
  const [enforceNvLink, setEnforceNvLink] = useState<boolean>(true);

  // Lab 02: Interactive MIG Compaction Lab
  const [mig1gCount, setMig1gCount] = useState<number>(6);
  const [mig3gCount, setMig3gCount] = useState<number>(2);

  // Lab 03: Gang Deadlock & PDB Quorum
  const [gangNodes, setGangNodes] = useState<number>(4);
  const [allowPreemption, setAllowPreemption] = useState<boolean>(true);

  // Lab 05: YAML Exporter
  const [namespace, setNamespace] = useState("ml-training");
  const [podGroupName, setPodGroupName] = useState("llama3-70b-fsdp-gang");
  const [minMember, setMinMember] = useState(2);
  const [gpusPerPod, setGpusPerPod] = useState(8);
  const [gpuArch, setGpuArch] = useState<GpuArchitecture>("H100_80GB");
  const [migProfile, setMigProfile] = useState<MigProfile>("Mig1g10gb");
  const [consolidateAfter, setConsolidateAfter] = useState(30);
  const [enableSpotYaml, setEnableSpotYaml] = useState(true);
  const [copied, setCopied] = useState(false);

  // Wave 19E: Defer non-urgent workbench solver & YAML synthesis inputs so sliders stay <16ms INP
  const deferredStrategy = useDeferredValue(strategy);
  const deferredEnableMig = useDeferredValue(enableMig);
  const deferredEnableGang = useDeferredValue(enableGang);
  const deferredEnforceNvLink = useDeferredValue(enforceNvLink);
  const deferredMig1gCount = useDeferredValue(mig1gCount);
  const deferredMig3gCount = useDeferredValue(mig3gCount);
  const deferredGangNodes = useDeferredValue(gangNodes);
  const deferredAllowPreemption = useDeferredValue(allowPreemption);
  const deferredNamespace = useDeferredValue(namespace);
  const deferredPodGroupName = useDeferredValue(podGroupName);
  const deferredMinMember = useDeferredValue(minMember);
  const deferredGpusPerPod = useDeferredValue(gpusPerPod);
  const deferredGpuArch = useDeferredValue(gpuArch);
  const deferredMigProfile = useDeferredValue(migProfile);
  const deferredConsolidateAfter = useDeferredValue(consolidateAfter);
  const deferredEnableSpotYaml = useDeferredValue(enableSpotYaml);

  const customSchedule = useMemo(
    () =>
      scheduleWorkload({
        scenarioId,
        strategy: deferredStrategy,
        enableGangScheduling: deferredEnableGang,
        enableMigPacking: deferredEnableMig,
        enforceNvLinkTopology: deferredEnforceNvLink,
      }),
    [scenarioId, deferredStrategy, deferredEnableGang, deferredEnableMig, deferredEnforceNvLink]
  );

  const migLabResult = useMemo(() => {
    const tol = [{ key: "nvidia.com/gpu", value: "h100", operator: "Equal" as const, effect: "NoSchedule" }];
    const pods: WorkloadPodSpec[] = [];
    for (let i = 0; i < deferredMig1gCount; i++) {
      pods.push({
        podId: `mig1g-${i}`,
        workloadName: "bge-m3-embed",
        namespace: "ml-serving",
        podGroupName: null,
        priority: 500,
        cpuCores: 4,
        ramGiB: 32,
        gpuCount: 1,
        migProfile: "Mig1g10gb",
        requiredGpuArch: "H100_80GB",
        requireNvLinkDomain: false,
        spotEligible: true,
        tolerations: tol,
      });
    }
    for (let i = 0; i < deferredMig3gCount; i++) {
      pods.push({
        podId: `mig3g-${i}`,
        workloadName: "qwen2-vl-7b",
        namespace: "ml-serving",
        podGroupName: null,
        priority: 600,
        cpuCores: 12,
        ramGiB: 96,
        gpuCount: 1,
        migProfile: "Mig3g40gb",
        requiredGpuArch: "H100_80GB",
        requireNvLinkDomain: false,
        spotEligible: true,
        tolerations: tol,
      });
    }
    const twoH100 = createDefaultClusterNodes().slice(0, 2);
    const packed = scheduleWorkload({
      scenarioId: "mig-lab-packed",
      strategy: "MostAllocated",
      enableGangScheduling: false,
      enableMigPacking: true,
      enforceNvLinkTopology: false,
      customNodes: twoH100,
      customPods: pods,
    });
    const unpacked = scheduleWorkload({
      scenarioId: "mig-lab-unpacked",
      strategy: "LeastAllocated",
      enableGangScheduling: false,
      enableMigPacking: false,
      enforceNvLinkTopology: false,
      customNodes: twoH100,
      customPods: pods,
    });
    const packedPhys = packed.nodes.reduce((s, n) => s + n.allocatedPhysicalGpus, 0);
    const unpackedPhys = unpacked.nodes.reduce((s, n) => s + n.allocatedPhysicalGpus, 0);
    const savingsPct = unpackedPhys > 0 ? ((unpackedPhys - packedPhys) / unpackedPhys) * 100 : 0;
    const packedStranding = computeStrandingMetrics(packed.nodes);
    const unpackedStranding = computeStrandingMetrics(unpacked.nodes);
    return {
      packed,
      packedPhys,
      unpackedPhys,
      savingsPct,
      packedStranding,
      unpackedStranding,
    };
  }, [deferredMig1gCount, deferredMig3gCount]);

  const gangCompare = useMemo(
    () =>
      compareGangDeadlock({
        scenarioId,
        availableH100Nodes: deferredGangNodes,
        allowPreemption: deferredAllowPreemption,
      }),
    [scenarioId, deferredGangNodes, deferredAllowPreemption]
  );

  const livePdbEval = useMemo(
    () =>
      drainState ??
      evaluateNodeDrain({
        scenarioId,
        targetNodeId: selectedNodeId,
      }),
    [drainState, scenarioId, selectedNodeId]
  );

  const exportedYaml = useMemo(
    () =>
      exportKubernetesManifests({
        scenarioId,
        namespace: deferredNamespace,
        podGroupName: deferredPodGroupName,
        minMember: deferredMinMember,
        gpusPerPod: deferredGpusPerPod,
        gpuArch: deferredGpuArch,
        inferenceMigProfile: deferredMigProfile,
        scoringStrategy: deferredStrategy,
        enableSpotConsolidation: deferredEnableSpotYaml,
        consolidateAfterSeconds: deferredConsolidateAfter,
      }),
    [
      scenarioId,
      deferredNamespace,
      deferredPodGroupName,
      deferredMinMember,
      deferredGpusPerPod,
      deferredGpuArch,
      deferredMigProfile,
      deferredStrategy,
      deferredEnableSpotYaml,
      deferredConsolidateAfter,
    ]
  );

  const wb = t.workbench;

  const handleCopyYaml = async () => {
    try {
      await navigator.clipboard.writeText(exportedYaml.combinedYaml);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadYaml = () => {
    const blob = new Blob([exportedYaml.combinedYaml], { type: "text/yaml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${podGroupName || "forge-k8s"}-manifests.yaml`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintAuditPdf = () => {
    window.print();
  };

  // FinOps 24h cumulative trajectory geometry
  const beforeBurn = consolidation.beforeFragmented.summary.totalHourlyCostUsd;
  const afterBurn = consolidation.afterConsolidated.summary.totalHourlyCostUsd;
  const maxBurn = Math.max(beforeBurn, afterBurn, 100);
  const hours = [0, 6, 12, 18, 24];
  const max24h = Math.max(beforeBurn * 24, 1000);
  const chartW = 460;
  const chartH = 148;
  const padL = 54;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const toX = (h: number) => padL + (h / 24) * plotW;
  const toY = (usd: number) => padT + plotH - (usd / max24h) * plotH;
  const beforePath = hours
    .map((h, i) => `${i === 0 ? "M" : "L"}${toX(h).toFixed(1)},${toY(beforeBurn * h).toFixed(1)}`)
    .join(" ");
  const afterPath = hours
    .map((h, i) => `${i === 0 ? "M" : "L"}${toX(h).toFixed(1)},${toY(afterBurn * h).toFixed(1)}`)
    .join(" ");
  const savingsArea = `${beforePath} L${toX(24).toFixed(1)},${toY(afterBurn * 24).toFixed(1)} L${toX(0).toFixed(1)},${toY(0).toFixed(1)} Z`;

  const allRejections = customSchedule.placements
    .flatMap((p) => p.filterRejections.slice(0, 2).map((r) => ({ podId: p.podId, ...r })))
    .slice(0, 8);

  return (
    <section
      id="engineering-workbench"
      className="wb-section"
      aria-label="Deep Kubernetes Engineering Workbench"
    >
      <div className="wb-header">
        <div>
          <div className="wb-eyebrow mono">{wb.eyebrow}</div>
          <h2 className="wb-title">{wb.title}</h2>
        </div>
        <button type="button" className="btn-outline-dark" onClick={handlePrintAuditPdf}>
          {wb.pdfBtn}
        </button>
      </div>

      {/* 5 Deep Engineering Lab Tabs */}
      <nav className="wb-tabs" role="tablist" aria-label="Engineering Workbench Labs">
        {(
          [
            ["filter", wb.tabFilter],
            ["mig", wb.tabMig],
            ["gangPdb", wb.tabGangPdb],
            ["finops", wb.tabFinOps],
            ["yaml", wb.tabYaml],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeLab === id}
            className={activeLab === id ? "wb-tab active" : "wb-tab"}
            onClick={() => startTransition(() => onLabChange(id))}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* LAB 01: TWO-PHASE FILTER & WEIGHTED SCORE INSPECTOR */}
      {activeLab === "filter" && (
        <div className="wb-panel-stack">
          <div className="wb-card">
            <div className="wb-card-head">
              <div>
                <h3 className="wb-card-title">{wb.filterTitle}</h3>
                <p className="wb-card-sub mono">{wb.filterSub}</p>
              </div>
              <div className="wb-inline-controls">
                <div className="seg-group">
                  <button
                    type="button"
                    className={strategy === "MostAllocated" ? "seg-btn active" : "seg-btn"}
                    onClick={() => setStrategy("MostAllocated")}
                  >
                    {wb.mostAllocated}
                  </button>
                  <button
                    type="button"
                    className={strategy === "LeastAllocated" ? "seg-btn active warn" : "seg-btn"}
                    onClick={() => setStrategy("LeastAllocated")}
                  >
                    {wb.leastAllocated}
                  </button>
                </div>
                <label className="check-pill">
                  <input
                    type="checkbox"
                    checked={enableMig}
                    onChange={(e) => setEnableMig(e.target.checked)}
                  />
                  <span>{wb.migPacking}</span>
                </label>
                <label className="check-pill">
                  <input
                    type="checkbox"
                    checked={enableGang}
                    onChange={(e) => setEnableGang(e.target.checked)}
                  />
                  <span>{wb.gangAtomic}</span>
                </label>
                <label className="check-pill">
                  <input
                    type="checkbox"
                    checked={enforceNvLink}
                    onChange={(e) => setEnforceNvLink(e.target.checked)}
                  />
                  <span>{wb.nvLinkStrict}</span>
                </label>
              </div>
            </div>

            <div className="weight-grid">
              {PLUGIN_WEIGHTS.map((pw) => (
                <div key={pw.name} className="weight-card">
                  <div className="weight-meta">
                    <span>{pw.name}</span>
                    <strong className="mono">{pw.weight}%</strong>
                  </div>
                  <div className="weight-track">
                    <div
                      className="weight-fill"
                      style={{ width: `${pw.weight * 2}%`, backgroundColor: pw.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="wb-card">
            <div className="table-scroll scroll-contain">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{wb.colPod}</th>
                    <th>{wb.colGroup}</th>
                    <th>{wb.colGpuMig}</th>
                    <th>{wb.colNode}</th>
                    <th>{wb.colNvLink}</th>
                    <th>{wb.colScore}</th>
                    <th>{wb.colStatus}</th>
                  </tr>
                </thead>
                <tbody>
                  {customSchedule.placements.map((p) => (
                    <tr key={p.podId}>
                      <td className="mono strong-ink">{p.podId}</td>
                      <td className="mono muted-ink">{p.podGroupName ?? "--"}</td>
                      <td className="mono">
                        {p.migProfile === "None"
                          ? `${p.assignedGpuSlots.length || "-"}x Full`
                          : `1x ${p.migProfile}`}
                      </td>
                      <td className="mono azure-ink">{p.assignedNodeId ?? "UNBOUND"}</td>
                      <td className="mono emerald-ink">{p.assignedNvLinkDomain ?? "--"}</td>
                      <td className="mono">{p.winningScore.toFixed(2)} / 100</td>
                      <td>
                        <span className={p.scheduled ? "badge emerald" : "badge crimson"}>
                          {p.scheduled ? wb.bound : wb.pending}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {allRejections.length > 0 && (
            <div className="wb-card">
              <h4 className="wb-card-title">{wb.rejectionsTitle}</h4>
              <div className="rejection-list">
                {allRejections.map((r, i) => (
                  <div key={`${r.podId}-${r.nodeId}-${i}`} className="rejection-row">
                    <span className="mono azure-ink">{r.podId}</span>
                    <span className="mono muted-ink">{r.nodeId}</span>
                    <span className="badge amber">{r.pluginName}</span>
                    <span className="rejection-reason">{r.reason}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* LAB 02: NVIDIA MIG FRAGMENTATION & COMPACTION LAB */}
      {activeLab === "mig" && (
        <div className="wb-card">
          <div className="wb-card-head">
            <div>
              <h3 className="wb-card-title">{wb.migLabTitle}</h3>
              <p className="wb-card-sub">{wb.migLabSub}</p>
            </div>
            <span className="badge emerald">
              -{migLabResult.savingsPct.toFixed(1)}% {wb.migSavedBadge} ({migLabResult.unpackedPhys} -&gt;{" "}
              {migLabResult.packedPhys} GPUs)
            </span>
          </div>

          <div className="mig-controls-grid">
            <div className="slider-box">
              <label className="slider-label" htmlFor="mig-1g-range">
                <span>{wb.mig1gLabel}</span>
                <strong className="mono azure-ink">{mig1gCount} pods (max 7/GPU)</strong>
              </label>
              <input
                id="mig-1g-range"
                type="range"
                min={0}
                max={14}
                step={1}
                value={mig1gCount}
                onChange={(e) => setMig1gCount(Number(e.target.value))}
              />
            </div>

            <div className="slider-box">
              <label className="slider-label" htmlFor="mig-3g-range">
                <span>{wb.mig3gLabel}</span>
                <strong className="mono emerald-ink">{mig3gCount} pods (max 2/GPU)</strong>
              </label>
              <input
                id="mig-3g-range"
                type="range"
                min={0}
                max={6}
                step={1}
                value={mig3gCount}
                onChange={(e) => setMig3gCount(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="two-col-grid">
            <div className="mig-compare-box emerald-box">
              <div className="mig-box-top">
                <span className="badge emerald">{wb.migPackedCard}</span>
                <strong className="mono emerald-ink">
                  {migLabResult.packedPhys} Physical GPUs
                </strong>
              </div>
              <div className="mig-meta-line mono">
                Effective Demand: {migLabResult.packedStranding.effectiveUsedGpus.toFixed(3)} GPU ·
                MIG Waste: {migLabResult.packedStranding.migPackingWasteGpus.toFixed(3)} GPU
              </div>
              <div className="mig-slot-grid">
                {migLabResult.packed.nodes[0]?.gpuSlots.slice(0, 6).map((slot) => (
                  <div key={slot.slotIndex} className="mig-slot-card">
                    <div className="mig-slot-head mono">
                      <span>GPU-{slot.slotIndex}</span>
                      <span>
                        {slot.mode === "Idle"
                          ? "FREE"
                          : `${slot.mode.replace("Mig", "")} (${slot.usedSlices}/${slot.maxSlices})`}
                      </span>
                    </div>
                    <div className="mig-slice-bar">
                      {Array.from({ length: slot.maxSlices }, (_, k) => (
                        <span
                          key={k}
                          className={
                            slot.mode === "Idle"
                              ? "slice-pip idle"
                              : k < slot.usedSlices
                                ? slot.mode === "Mig3g40gb"
                                  ? "slice-pip cyan"
                                  : "slice-pip amber"
                                : "slice-pip idle"
                          }
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mig-compare-box crimson-box">
              <div className="mig-box-top">
                <span className="badge crimson">{wb.migUnpackedCard}</span>
                <strong className="mono crimson-ink">
                  {migLabResult.unpackedPhys} Physical GPUs
                </strong>
              </div>
              <div className="mig-meta-line mono">
                Effective Demand: {migLabResult.unpackedStranding.effectiveUsedGpus.toFixed(3)} GPU ·
                Stranded Waste: {migLabResult.unpackedStranding.migPackingWasteGpus.toFixed(3)} GPU
              </div>
              <p className="wb-card-sub">
                Without MIG bin-packing, each 1g.10gb or 3g.40gb microservice claims an entire
                80 GB H100 socket, stranding up to 85.7% of physical silicon capacity.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* LAB 03: ATOMIC GANG SCHEDULER & PDB SAFE DRAIN QUORUM */}
      {activeLab === "gangPdb" && (
        <div className="wb-panel-stack">
          <div className="wb-card">
            <div className="wb-card-head">
              <div>
                <h3 className="wb-card-title">{wb.gangTitle}</h3>
                <p className="wb-card-sub">{wb.gangSub}</p>
              </div>
              <span className="badge emerald">+{gangCompare.goodputGainPct.toFixed(1)}% GOODPUT</span>
            </div>

            <div className="mig-controls-grid">
              <div className="slider-box">
                <label className="slider-label" htmlFor="gang-nodes-range">
                  <span>{wb.clusterSize}</span>
                  <strong className="mono azure-ink">
                    {gangNodes} nodes ({gangCompare.totalClusterGpus} H100 GPUs)
                  </strong>
                </label>
                <input
                  id="gang-nodes-range"
                  type="range"
                  min={2}
                  max={6}
                  step={1}
                  value={gangNodes}
                  onChange={(e) => setGangNodes(Number(e.target.value))}
                />
              </div>

              <label className="check-pill">
                <input
                  type="checkbox"
                  checked={allowPreemption}
                  onChange={(e) => setAllowPreemption(e.target.checked)}
                />
                <span>{wb.preemption}</span>
              </label>
            </div>

            <div className="two-col-grid">
              <div className="mig-compare-box crimson-box">
                <div className="mig-box-top">
                  <strong className="wb-subhead">{wb.naiveHeader}</strong>
                  <span className="badge crimson">
                    {gangCompare.naivePodByPod.deadlockedGangs} DEADLOCK
                  </span>
                </div>
                <div className="mini-stat-row mono">
                  <span>{wb.admitted}: {gangCompare.naivePodByPod.admittedGangs}</span>
                  <span>{wb.wastedGpus}: {gangCompare.naivePodByPod.deadlockedWastedGpus}</span>
                  <span>{wb.goodput}: {gangCompare.naivePodByPod.effectiveClusterGoodputPct.toFixed(1)}%</span>
                </div>
                <div className="outcome-stack">
                  {gangCompare.naivePodByPod.jobOutcomes.map((j) => (
                    <div key={j.podGroupName} className="outcome-line">
                      <span className="mono strong-ink">{j.podGroupName}</span>
                      <span className="mono">
                        {j.scheduledMembers}/{j.minMember}
                      </span>
                      <span
                        className={
                          j.status === "Deadlocked"
                            ? "badge crimson"
                            : j.status === "Running"
                              ? "badge emerald"
                              : "badge slate"
                        }
                      >
                        {j.status.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mig-compare-box emerald-box">
                <div className="mig-box-top">
                  <strong className="wb-subhead">{wb.atomicHeader}</strong>
                  <span className="badge emerald">0 DEADLOCKS</span>
                </div>
                <div className="mini-stat-row mono">
                  <span>{wb.admitted}: {gangCompare.atomicGangScheduler.admittedGangs}</span>
                  <span>{wb.wastedGpus}: 0</span>
                  <span>{wb.goodput}: {gangCompare.atomicGangScheduler.effectiveClusterGoodputPct.toFixed(1)}%</span>
                </div>
                <div className="outcome-stack">
                  {gangCompare.atomicGangScheduler.jobOutcomes.map((j) => (
                    <div key={j.podGroupName} className="outcome-line">
                      <span className="mono strong-ink">{j.podGroupName}</span>
                      <span className="mono">
                        {j.scheduledMembers}/{j.minMember}
                      </span>
                      <span className={j.status === "Running" ? "badge emerald" : "badge slate"}>
                        {j.status.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="wb-card">
            <div className="wb-card-head">
              <div>
                <h3 className="wb-card-title">{wb.pdbTitle}</h3>
                <p className="wb-card-sub">{wb.pdbSub}</p>
              </div>
              <span className={livePdbEval.drainAllowed ? "badge emerald" : "badge crimson"}>
                {livePdbEval.targetNodeId}: {livePdbEval.drainAllowed ? "SAFE DRAIN" : "PDB BLOCKED"}
              </span>
            </div>

            <div className="pdb-node-strip">
              {activeCluster.nodes.map((n) => (
                <button
                  key={n.nodeId}
                  type="button"
                  className={
                    livePdbEval.targetNodeId === n.nodeId ? "pdb-node-btn active" : "pdb-node-btn"
                  }
                  onClick={() => onTriggerNodeDrain(n.nodeId)}
                >
                  <span className="mono">{n.nodeId.replace("gpu-", "")}</span>
                  <span className="mono">{n.assignedPodIds.length}p</span>
                </button>
              ))}
            </div>

            <p className="pdb-summary-banner mono">{livePdbEval.summaryReason}</p>

            {livePdbEval.pdbChecks.length > 0 && (
              <div className="table-scroll scroll-contain">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{wb.colPdb}</th>
                      <th>{wb.colWorkload}</th>
                      <th>{wb.colQuorum}</th>
                      <th>{wb.colAllowed}</th>
                      <th>{wb.colResult}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {livePdbEval.pdbChecks.map((c) => (
                      <tr key={c.pdbName}>
                        <td className="mono strong-ink">{c.pdbName}</td>
                        <td className="mono">{c.workloadName}</td>
                        <td className="mono">
                          {c.currentHealthy} -&gt; {c.remainingHealthyAfterDrain} (min{" "}
                          {c.effectiveMinAvailable})
                        </td>
                        <td className="mono">{c.disruptionsAllowed}</td>
                        <td>
                          <span className={c.quorumSatisfied ? "badge emerald" : "badge crimson"}>
                            {c.quorumSatisfied ? "PASS" : "BLOCKED"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LAB 04: FINOPS ANALYTICS SVG CHARTS & KARPENTER LEDGER */}
      {activeLab === "finops" && (
        <div className="wb-panel-stack">
          <div className="two-col-grid">
            <div className="wb-card">
              <h3 className="wb-card-title">{wb.finOpsUtilTitle}</h3>
              <p className="wb-card-sub">{wb.finOpsUtilSub}</p>
              <svg viewBox="0 0 540 220" className="svg-chart" role="img" aria-label={wb.finOpsUtilTitle}>
                {[0, 25, 50, 75, 100].map((pct) => {
                  const y = 178 - (pct / 100) * 148;
                  return (
                    <g key={pct}>
                      <line
                        x1="44"
                        y1={y}
                        x2="524"
                        y2={y}
                        stroke={pct === 75 ? "#059669" : "#dbe3ee"}
                        strokeDasharray={pct === 75 ? "4 4" : undefined}
                        strokeWidth="1"
                      />
                      <text x="38" y={y + 4} textAnchor="end" fill="#475569" fontSize="10" className="mono">
                        {pct}%
                      </text>
                    </g>
                  );
                })}
                {activeCluster.nodes.map((node, idx) => {
                  const xBase = 54 + idx * 58;
                  const isOff = node.powerState === "PoweredDown";
                  const gpuH = isOff ? 0 : Math.max(2, (node.gpuUtilizationPct / 100) * 148);
                  const ramH = isOff ? 0 : Math.max(2, (node.ramUtilizationPct / 100) * 148);
                  const gpuCol = node.gpuArch === "B200_192GB" ? "#059669" : "#1d4ed8";
                  return (
                    <g key={node.nodeId}>
                      {isOff ? (
                        <rect
                          x={xBase}
                          y={154}
                          width="36"
                          height="24"
                          rx="3"
                          fill="#f1f5f9"
                          stroke="#94a3b8"
                          strokeDasharray="3 2"
                        />
                      ) : (
                        <>
                          <rect x={xBase} y={178 - gpuH} width="16" height={gpuH} rx="2" fill={gpuCol} />
                          <rect x={xBase + 19} y={178 - ramH} width="16" height={ramH} rx="2" fill="#d97706" />
                        </>
                      )}
                      <text x={xBase + 18} y="196" textAnchor="middle" fill="#1e293b" fontSize="9.5" className="mono">
                        {node.nodeId.replace("gpu-", "")}
                      </text>
                      <text x={xBase + 18} y="210" textAnchor="middle" fill="#64748b" fontSize="8.5" className="mono">
                        {isOff ? "OFF" : node.capacityType === "Spot" ? "SPOT" : "OD"}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="wb-card">
              <div className="wb-card-head">
                <div>
                  <h3 className="wb-card-title">{wb.finOpsBurnTitle}</h3>
                  <p className="wb-card-sub">{wb.finOpsBurnSub}</p>
                </div>
                <span className="badge emerald">-{consolidation.costSavingsPct.toFixed(1)}%</span>
              </div>

              <div className="burn-bars">
                <div className="burn-row">
                  <span>{wb.beforeLabel}</span>
                  <strong className="mono crimson-ink">${beforeBurn.toFixed(2)}/hr</strong>
                </div>
                <div className="weight-track">
                  <div className="weight-fill crimson-fill" style={{ width: `${(beforeBurn / maxBurn) * 100}%` }} />
                </div>
                <div className="burn-row">
                  <span>{wb.afterLabel}</span>
                  <strong className="mono emerald-ink">${afterBurn.toFixed(2)}/hr</strong>
                </div>
                <div className="weight-track">
                  <div className="weight-fill emerald-fill" style={{ width: `${(afterBurn / maxBurn) * 100}%` }} />
                </div>
              </div>

              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="svg-chart" role="img" aria-label={wb.finOpsBurnTitle}>
                <defs>
                  <linearGradient id="daylightSavingsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#059669" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#059669" stopOpacity="0.04" />
                  </linearGradient>
                </defs>
                <path d={savingsArea} fill="url(#daylightSavingsGrad)" />
                <path d={beforePath} fill="none" stroke="#dc2626" strokeWidth="2.2" strokeDasharray="5 3" />
                <path d={afterPath} fill="none" stroke="#059669" strokeWidth="2.6" />
                {hours.map((h) => (
                  <g key={h}>
                    <circle cx={toX(h)} cy={toY(beforeBurn * h)} r="3" fill="#dc2626" />
                    <circle cx={toX(h)} cy={toY(afterBurn * h)} r="3.2" fill="#059669" />
                    <text x={toX(h)} y={chartH - 6} textAnchor="middle" fill="#475569" fontSize="9.5" className="mono">
                      {h}h
                    </text>
                  </g>
                ))}
              </svg>

              <div className="annual-banner">
                <span>{wb.annualRate}</span>
                <strong className="mono emerald-ink">
                  ${consolidation.annualSavingsUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} / yr
                </strong>
              </div>
            </div>
          </div>

          <div className="wb-card">
            <div className="wb-card-head">
              <h3 className="wb-card-title">{wb.karpenterTitle}</h3>
              <span className="badge emerald">
                -{consolidation.nodesPoweredDown} Nodes · ${consolidation.hourlySavingsUsd.toFixed(2)}/hr
              </span>
            </div>
            <div className="table-scroll scroll-contain">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{wb.colAction}</th>
                    <th>{wb.colTarget}</th>
                    <th>{wb.colMove}</th>
                    <th>{wb.colReason}</th>
                    <th>{wb.colSavings}</th>
                  </tr>
                </thead>
                <tbody>
                  {consolidation.actions.map((act, idx) => (
                    <tr key={`${act.actionType}-${act.targetId}-${idx}`}>
                      <td>
                        <span
                          className={
                            act.actionType === "PowerDownEmptyNode"
                              ? "badge emerald"
                              : act.actionType === "RightSizeToSpot"
                                ? "badge amber"
                                : "badge azure"
                          }
                        >
                          {act.actionType}
                        </span>
                      </td>
                      <td className="mono strong-ink">{act.targetId}</td>
                      <td className="mono muted-ink">
                        {act.fromNodeId ?? "--"} -&gt; {act.toNodeId ?? "TERMINATED"}
                      </td>
                      <td className="reason-cell">{act.reason}</td>
                      <td className="mono emerald-ink">
                        {act.hourlySavingsUsd > 0 ? `+$${act.hourlySavingsUsd.toFixed(2)}` : "--"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* LAB 05: KUBERNETES YAML & A4 FINOPS AUDIT EXPORT */}
      {activeLab === "yaml" && (
        <div className="wb-card">
          <div className="wb-card-head">
            <div>
              <h3 className="wb-card-title">{wb.yamlTitle}</h3>
              <p className="wb-card-sub">{wb.yamlSub}</p>
            </div>
            <div className="yaml-btn-row">
              <button type="button" className="btn-primary-azure" onClick={handleCopyYaml}>
                {copied ? wb.copiedBtn : wb.copyBtn}
              </button>
              <button type="button" className="btn-outline-dark" onClick={handleDownloadYaml}>
                {wb.downloadBtn}
              </button>
              <button type="button" className="btn-outline-dark" onClick={handlePrintAuditPdf}>
                {wb.pdfBtn}
              </button>
            </div>
          </div>

          <div className="yaml-form-grid">
            <label className="form-field">
              <span>{wb.nsLabel}</span>
              <input value={namespace} onChange={(e) => setNamespace(e.target.value)} />
            </label>
            <label className="form-field">
              <span>{wb.pgLabel}</span>
              <input value={podGroupName} onChange={(e) => setPodGroupName(e.target.value)} />
            </label>
            <label className="form-field">
              <span>{wb.minMemberLabel}</span>
              <input
                type="number"
                min={1}
                max={16}
                value={minMember}
                onChange={(e) => setMinMember(Number(e.target.value))}
              />
            </label>
            <label className="form-field">
              <span>{wb.gpusPerPodLabel}</span>
              <input
                type="number"
                min={1}
                max={8}
                value={gpusPerPod}
                onChange={(e) => setGpusPerPod(Number(e.target.value))}
              />
            </label>
            <label className="form-field">
              <span>{wb.archLabel}</span>
              <select
                value={gpuArch}
                onChange={(e) => setGpuArch(e.target.value as GpuArchitecture)}
              >
                <option value="H100_80GB">H100-80GB (p5.48xlarge)</option>
                <option value="B200_192GB">B200-192GB (p6-b200)</option>
              </select>
            </label>
            <label className="form-field">
              <span>{wb.migProfileLabel}</span>
              <select
                value={migProfile}
                onChange={(e) => setMigProfile(e.target.value as MigProfile)}
              >
                <option value="Mig1g10gb">nvidia.com/mig-1g.10gb</option>
                <option value="Mig3g40gb">nvidia.com/mig-3g.40gb</option>
                <option value="None">nvidia.com/gpu</option>
              </select>
            </label>
            <label className="form-field">
              <span>{wb.consolidateAfterLabel}</span>
              <input
                type="number"
                min={10}
                max={600}
                value={consolidateAfter}
                onChange={(e) => setConsolidateAfter(Number(e.target.value))}
              />
            </label>
            <label className="check-pill align-end">
              <input
                type="checkbox"
                checked={enableSpotYaml}
                onChange={(e) => setEnableSpotYaml(e.target.checked)}
              />
              <span>{wb.spotMixLabel}</span>
            </label>
          </div>

          <pre className="yaml-pre scroll-contain">
            <code>{exportedYaml.combinedYaml}</code>
          </pre>
        </div>
      )}
    </section>
  );
}
