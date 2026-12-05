import { useState } from "react";
import {
  INTERCONNECT_SPECS,
  MODEL_PRESETS,
  NVLINK_DOMAIN_SPECS,
  type AllReduceRequest,
  type AllReduceResponse,
  type CheckpointMode,
  type ExportNcclResponse,
  type ExtendedCollectiveAlgo,
  type FinOpsFrontierRequest,
  type FinOpsFrontierResponse,
  type InterconnectId,
  type NvlinkDomainId,
  type ParallelismMfuRequest,
  type ParallelismMfuResponse,
  type PolicyAbResponse,
  type StragglerEttrRequest,
} from "../engine/fabricEngine";
import type {
  BladeFaultType,
  StepReplaySnapshot,
} from "../engine/clusterTopologyEngine";
import type { TranslationCatalog } from "../i18n/translations";

export type InspectorTabId = "chaos" | "collectives" | "policy" | "finops" | "export";

interface NocInspectorDrawerProps {
  t: TranslationCatalog;
  collapsed: boolean;
  onToggleCollapse: () => void;
  wideMode: boolean;
  onToggleWideMode: () => void;
  activeTab: InspectorTabId;
  onTabChange: (tab: InspectorTabId) => void;
  replay: StepReplaySnapshot;
  selectedBladeId: string | null;
  selectedLinkId: string | null;
  onInjectBladeFault: (bladeId: string, fault: BladeFaultType) => void;
  onToggleLinkFlap: (linkId: string) => void;
  onResetAllFaults: () => void;
  onFocusBladeMacro: () => void;
  activeAlgo: ExtendedCollectiveAlgo;
  onSelectAlgo: (algo: ExtendedCollectiveAlgo) => void;
  allReduceReq: AllReduceRequest;
  allReduceRes: AllReduceResponse;
  onAllReduceChange: (patch: Partial<AllReduceRequest>) => void;
  parReq: ParallelismMfuRequest;
  parRes: ParallelismMfuResponse;
  onParChange: (patch: Partial<ParallelismMfuRequest>) => void;
  ettrReq: StragglerEttrRequest;
  policyAbRes: PolicyAbResponse;
  onEttrChange: (patch: Partial<StragglerEttrRequest>) => void;
  finOpsReq: FinOpsFrontierRequest;
  finOpsRes: FinOpsFrontierResponse;
  onFinOpsChange: (patch: Partial<FinOpsFrontierRequest>) => void;
  clusterName: string;
  onClusterNameChange: (name: string) => void;
  manifest: ExportNcclResponse;
}

const GPU_OPTIONS = [8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096];
const POW2_TP = [1, 2, 4, 8, 16];
const POW2_PP = [1, 2, 4, 8, 16];
const POW2_DP = [1, 2, 4, 8, 16, 32, 64];
const POW2_CP = [1, 2, 4, 8];

type ExportFileTab = "env" | "slurm" | "volcano" | "json";

export default function NocInspectorDrawer({
  t,
  collapsed,
  onToggleCollapse,
  wideMode,
  onToggleWideMode,
  activeTab,
  onTabChange,
  replay,
  selectedBladeId,
  selectedLinkId,
  onInjectBladeFault,
  onToggleLinkFlap,
  onResetAllFaults,
  onFocusBladeMacro,
  activeAlgo,
  onSelectAlgo,
  allReduceReq,
  allReduceRes,
  onAllReduceChange,
  parReq,
  parRes,
  onParChange,
  ettrReq,
  policyAbRes,
  onEttrChange,
  finOpsReq,
  finOpsRes,
  onFinOpsChange,
  clusterName,
  onClusterNameChange,
  manifest,
}: NocInspectorDrawerProps) {
  const [exportTab, setExportTab] = useState<ExportFileTab>("env");
  const [copied, setCopied] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);

  if (collapsed) {
    return (
      <aside className="noc-right-rail collapsed" aria-label="Inspector Rail">
        <button
          type="button"
          className="rail-toggle-btn"
          onClick={onToggleCollapse}
          aria-label={t.header.expandRight}
          title={t.header.expandRight}
        >
          &lt;&lt;
        </button>
        <div className="rail-collapsed-stack">
          {(["chaos", "collectives", "policy", "finops", "export"] as InspectorTabId[]).map(
            (id, idx) => (
              <button
                key={id}
                type="button"
                className={`mini-rack-pill ${activeTab === id ? "selected" : ""}`}
                onClick={() => {
                  onTabChange(id);
                  onToggleCollapse();
                }}
              >
                {idx + 1}
              </button>
            )
          )}
        </div>
      </aside>
    );
  }

  const activeBlade =
    replay.blades.find((b) => b.id === selectedBladeId) ?? replay.blades[47];
  const activeLink =
    replay.opticLinks.find((l) => l.id === selectedLinkId) ?? null;

  const activeFaultBlades = replay.blades.filter((b) => b.fault !== "NONE");
  const activeFlapLinks = replay.opticLinks.filter((l) => l.status !== "NOMINAL");

  const activeExportContent =
    exportTab === "env"
      ? manifest.ncclEnvContent
      : exportTab === "slurm"
        ? manifest.slurmSbatchScript
        : exportTab === "volcano"
          ? manifest.volcanoJobYaml
          : manifest.topologyManifestJson;

  const activeExportFilename =
    exportTab === "env"
      ? `${manifest.sanitizedClusterName}-nccl.env`
      : exportTab === "slurm"
        ? `${manifest.sanitizedClusterName}.sbatch`
        : exportTab === "volcano"
          ? `${manifest.sanitizedClusterName}-volcano.yaml`
          : `${manifest.sanitizedClusterName}-manifest.json`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeExportContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const triggerDownload = (content: string, filename: string, mime = "text/plain;charset=utf-8") => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    const header = "BladeId,Rack,JunctionTempC,CoolantDeltaTC,HbmUsedGb,HbmCapGb,NvlinkLanes,NvlinkGbs,PowerW,Fault,Drained\n";
    const rows = replay.blades
      .map(
        (b) =>
          `${b.id},${b.rackLabel},${b.junctionTempC},${b.coolantDeltaTC},${b.hbmUsedGb},${b.hbmCapacityGb},${b.nvlinkLanesActive},${b.nvlinkBandwidthGbs},${b.powerWatts},${b.fault},${b.isDrained}`
      )
      .join("\n");
    // UTF-8 BOM preserved for clean Excel/Vietnamese inspection
    triggerDownload(`\uFEFF${header}${rows}\n`, `${manifest.sanitizedClusterName}-72blades.csv`, "text/csv;charset=utf-8");
  };

  // AllReduce 3-Curve Mini SVG Chart geometry
  const arCurve = allReduceRes.scaleCurve;
  const arMax = Math.max(
    1,
    ...arCurve.map((p) => Math.max(p.ringLatencyMs, p.treeLatencyMs, p.hierarchicalLatencyMs))
  );

  // Policy A/B Young-Daly ETTR Curve
  const ettrCurve = policyAbRes.autoFailover.ettrCurve;

  // FinOps Frontier Pareto Scatter Chart
  const fPts = finOpsRes.frontierPoints;
  const maxCost = Math.max(0.5, ...fPts.map((p) => p.costPerMillionTokensUsd));
  const minCost = Math.min(...fPts.map((p) => p.costPerMillionTokensUsd)) * 0.85;
  const maxTok = Math.max(1000, ...fPts.map((p) => p.effectiveTokensPerSec));

  return (
    <aside
      className={`noc-right-rail ${wideMode ? "wide-overlay" : ""}`}
      aria-label="NOC Workbench Inspector"
    >
      <div className="rail-header">
        <div className="inspector-tab-strip" role="tablist">
          {(
            [
              ["chaos", t.inspector.tabChaos],
              ["collectives", t.inspector.tabCollectives],
              ["policy", t.inspector.tabPolicy],
              ["finops", t.inspector.tabFinops],
              ["export", t.inspector.tabExport],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              className={`insp-tab-btn ${activeTab === id ? "active" : ""}`}
              onClick={() => onTabChange(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="rail-head-actions">
          <button
            type="button"
            className="rail-toggle-btn"
            onClick={onToggleWideMode}
            title={wideMode ? t.inspector.compactDock : t.inspector.expandWide}
          >
            {wideMode ? "><" : "<>"}
          </button>
          <button
            type="button"
            className="rail-toggle-btn"
            onClick={onToggleCollapse}
            aria-label={t.header.collapseRight}
            title={t.header.collapseRight}
          >
            &gt;&gt;
          </button>
        </div>
      </div>

      <div className="rail-scroll inspector-body">
        {/* ==============================================================
            MODULE 1: 3D CLICK-BLADE / OPTIC-LINK CHAOS INJECTOR
           ============================================================== */}
        {activeTab === "chaos" && (
          <div className="insp-stack">
            <div className="insp-heading-block">
              <h3 className="insp-title">{t.chaos.title}</h3>
              <p className="insp-sub">{t.chaos.subtitle}</p>
            </div>

            <div className="control-card">
              <div className="control-row-head">
                <span>{t.chaos.autoFailoverLabel}</span>
                <span className={ettrReq.autoFailoverEnabled ? "val-emerald" : "val-crimson"}>
                  {ettrReq.autoFailoverEnabled ? "ON" : "OFF"}
                </span>
              </div>
              <button
                type="button"
                className={`toggle-btn ${ettrReq.autoFailoverEnabled ? "on" : "off"}`}
                onClick={() =>
                  onEttrChange({ autoFailoverEnabled: !ettrReq.autoFailoverEnabled })
                }
              >
                {ettrReq.autoFailoverEnabled ? t.chaos.autoFailoverOn : t.chaos.autoFailoverOff}
              </button>
            </div>

            {/* Selected Optical Spine Link Inspector (if link clicked) */}
            {activeLink && (
              <div className="control-card highlight-cyan">
                <div className="control-row-head">
                  <strong>{t.chaos.selectedLink}: {activeLink.id}</strong>
                  <span className={activeLink.status === "FLAPPING" ? "val-crimson" : "val-cyan"}>
                    {activeLink.status}
                  </span>
                </div>
                <div className="kv-grid">
                  <div className="kv-item">
                    <span>{t.chaos.linkRateLabel}</span>
                    <strong>{activeLink.effectiveGbs.toFixed(1)} / {activeLink.lineRateGbs} GB/s</strong>
                  </div>
                  <div className="kv-item">
                    <span>{t.chaos.berLabel}</span>
                    <strong>1e{activeLink.berExponent}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  className={`toggle-btn ${activeLink.status === "FLAPPING" ? "on" : "off"}`}
                  onClick={() => onToggleLinkFlap(activeLink.id)}
                >
                  {activeLink.status === "FLAPPING" ? t.chaos.clearLinkFlap : t.chaos.toggleLinkFlap}
                </button>
              </div>
            )}

            {/* Selected 3D GPU Compute Blade Inspector */}
            <div className="control-card highlight-copper">
              <div className="control-row-head">
                <strong>
                  {t.chaos.selectedBlade}: {activeBlade.id}
                </strong>
                <button
                  type="button"
                  className="mini-action-btn"
                  onClick={onFocusBladeMacro}
                >
                  {t.chaos.focusMacroBtn}
                </button>
              </div>

              <div className="kv-grid">
                <div className="kv-item">
                  <span>{t.chaos.junctionTemp}</span>
                  <strong className={activeBlade.junctionTempC >= 85 ? "val-crimson" : "val-copper"}>
                    {activeBlade.junctionTempC.toFixed(1)} C
                  </strong>
                </div>
                <div className="kv-item">
                  <span>{t.chaos.coolantDelta}</span>
                  <strong className="val-cyan">
                    +{activeBlade.coolantDeltaTC.toFixed(1)} C (In {activeBlade.coolantInletC}C)
                  </strong>
                </div>
                <div className="kv-item">
                  <span>{t.chaos.hbmUsage}</span>
                  <strong>
                    {activeBlade.hbmUsedGb.toFixed(1)} / {activeBlade.hbmCapacityGb.toFixed(0)} GB
                  </strong>
                </div>
                <div className="kv-item">
                  <span>{t.chaos.nvlinkLanes}</span>
                  <strong className="val-emerald">
                    {activeBlade.nvlinkLanesActive}/18 ({activeBlade.nvlinkBandwidthGbs.toFixed(0)} GB/s)
                  </strong>
                </div>
                <div className="kv-item">
                  <span>{t.chaos.bladePower}</span>
                  <strong>{activeBlade.powerWatts} W</strong>
                </div>
                <div className="kv-item">
                  <span>{t.chaos.faultStatus}</span>
                  <strong className={activeBlade.fault !== "NONE" ? "val-crimson" : "val-emerald"} title={activeBlade.fault}>
                    {activeBlade.isDrained
                      ? "DRAINED"
                      : activeBlade.fault === "THERMAL_THROTTLE_89C"
                        ? "THROTTLE 89C"
                        : activeBlade.fault === "OPTIC_LINK_FLAP"
                          ? "OPTIC FLAP"
                          : activeBlade.fault === "HBM_ECC_XID79"
                            ? "ECC XID-79"
                            : "NOMINAL"}
                  </strong>
                </div>
              </div>

              {/* HBM3e Progress Meter */}
              <div className="hbm-bar-track">
                <div
                  className="hbm-bar-fill"
                  style={{
                    width: `${Math.min(100, (activeBlade.hbmUsedGb / Math.max(1, activeBlade.hbmCapacityGb)) * 100)}%`,
                    background: activeBlade.fault === "HBM_ECC_XID79" ? "#f43f5e" : "#06b6d4",
                  }}
                />
              </div>

              {/* Direct Chaos Fault Injection Buttons */}
              <div className="chaos-btn-grid">
                <button
                  type="button"
                  className="chaos-btn warn"
                  onClick={() => onInjectBladeFault(activeBlade.id, "THERMAL_THROTTLE_89C")}
                >
                  {t.chaos.injectThermal}
                </button>
                <button
                  type="button"
                  className="chaos-btn warn"
                  onClick={() => onInjectBladeFault(activeBlade.id, "OPTIC_LINK_FLAP")}
                >
                  {t.chaos.injectOptic}
                </button>
                <button
                  type="button"
                  className="chaos-btn crit"
                  onClick={() => onInjectBladeFault(activeBlade.id, "HBM_ECC_XID79")}
                >
                  {t.chaos.injectXid79}
                </button>
                <button
                  type="button"
                  className="chaos-btn ok"
                  onClick={() => onInjectBladeFault(activeBlade.id, "NONE")}
                >
                  {t.chaos.clearFault}
                </button>
              </div>
            </div>

            {/* Active Fault Registry */}
            <div className="control-card">
              <div className="control-row-head">
                <span>{t.chaos.activeFaultRegistry} ({activeFaultBlades.length + activeFlapLinks.length})</span>
                <button
                  type="button"
                  className="mini-action-btn"
                  onClick={onResetAllFaults}
                >
                  {t.chaos.resetAllFaults}
                </button>
              </div>
              {activeFaultBlades.length === 0 && activeFlapLinks.length === 0 ? (
                <p className="muted-note">{t.chaos.noActiveFaults}</p>
              ) : (
                <div className="fault-chip-list">
                  {activeFaultBlades.map((b) => (
                    <div key={b.id} className="fault-row">
                      <span>{b.id}: {b.fault} ({b.junctionTempC.toFixed(0)} C)</span>
                      <span className={b.isDrained ? "val-emerald" : "val-crimson"}>
                        {b.isDrained ? "DRAINED" : "STALLING"}
                      </span>
                    </div>
                  ))}
                  {activeFlapLinks.map((l) => (
                    <div key={l.id} className="fault-row">
                      <span>{l.id}: {l.status}</span>
                      <span className={l.status === "FLAPPING" ? "val-crimson" : "val-emerald"}>
                        {l.effectiveGbs.toFixed(0)} GB/s
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==============================================================
            MODULE 2: NCCL COLLECTIVE ENGINE (RING vs DB-TREE vs NVLS)
           ============================================================== */}
        {activeTab === "collectives" && (
          <div className="insp-stack">
            <div className="insp-heading-block">
              <h3 className="insp-title">{t.collectives.title}</h3>
              <p className="insp-sub">{t.collectives.subtitle}</p>
            </div>

            <div className="control-card">
              <div className="control-row-head">
                <span>{t.collectives.sync3dAlgo}</span>
                <span className="val-cyan">{activeAlgo}</span>
              </div>
              <div className="segmented-3">
                {(["RING", "DOUBLE_BINARY_TREE", "HIERARCHICAL_NVLS"] as ExtendedCollectiveAlgo[]).map(
                  (algo) => (
                    <button
                      key={algo}
                      type="button"
                      className={`dock-chip-btn ${activeAlgo === algo ? "active" : ""}`}
                      onClick={() => onSelectAlgo(algo)}
                    >
                      {algo === "RING" ? "Ring" : algo === "DOUBLE_BINARY_TREE" ? "DB-Tree" : "NVLS"}
                    </button>
                  )
                )}
              </div>

              <label className="field-block">
                <div className="control-row-head">
                  <span>{t.collectives.gpuCount}</span>
                  <span className="val-copper">{allReduceReq.gpuCount} GPUs</span>
                </div>
                <select
                  className="select-input"
                  value={allReduceReq.gpuCount}
                  onChange={(e) => onAllReduceChange({ gpuCount: Number(e.target.value) })}
                >
                  {GPU_OPTIONS.map((g) => (
                    <option key={g} value={g}>{g.toLocaleString()} GPUs</option>
                  ))}
                </select>
              </label>

              <label className="field-block">
                <div className="control-row-head">
                  <span>{t.collectives.messageSize}</span>
                  <span className="val-copper">{allReduceReq.messageSizeMb} MB</span>
                </div>
                <input
                  className="range-input"
                  type="range"
                  min={8}
                  max={2048}
                  step={8}
                  value={allReduceReq.messageSizeMb}
                  onChange={(e) => onAllReduceChange({ messageSizeMb: Number(e.target.value) })}
                />
              </label>

              <label className="field-block">
                <div className="control-row-head">
                  <span>{t.collectives.interconnect}</span>
                  <span className="val-cyan">{allReduceRes.effectiveInterNodeRailGbs.toFixed(1)} GB/s</span>
                </div>
                <select
                  className="select-input"
                  value={allReduceReq.interconnect}
                  onChange={(e) => onAllReduceChange({ interconnect: e.target.value as InterconnectId })}
                >
                  {(Object.keys(INTERCONNECT_SPECS) as InterconnectId[]).map((id) => (
                    <option key={id} value={id}>{INTERCONNECT_SPECS[id].label}</option>
                  ))}
                </select>
              </label>

              <label className="field-block">
                <div className="control-row-head">
                  <span>{t.collectives.nvlinkDomain}</span>
                  <span className="val-copper">{allReduceRes.nvlinkBidirectionalGbs} GB/s</span>
                </div>
                <select
                  className="select-input"
                  value={allReduceReq.nvlinkDomain}
                  onChange={(e) => onAllReduceChange({ nvlinkDomain: e.target.value as NvlinkDomainId })}
                >
                  {(Object.keys(NVLINK_DOMAIN_SPECS) as NvlinkDomainId[]).map((id) => (
                    <option key={id} value={id}>{NVLINK_DOMAIN_SPECS[id].label}</option>
                  ))}
                </select>
              </label>

              <label className="field-block">
                <div className="control-row-head">
                  <span>{t.collectives.ecnCongestion}</span>
                  <span className="val-crimson">{(allReduceReq.ecnCongestionRatio * 100).toFixed(0)}%</span>
                </div>
                <input
                  className="range-input"
                  type="range"
                  min={0}
                  max={0.45}
                  step={0.01}
                  value={allReduceReq.ecnCongestionRatio}
                  onChange={(e) => onAllReduceChange({ ecnCongestionRatio: Number(e.target.value) })}
                />
              </label>

              <button
                type="button"
                className={`toggle-btn ${allReduceReq.railOptimized ? "on" : "off"}`}
                onClick={() => onAllReduceChange({ railOptimized: !allReduceReq.railOptimized })}
              >
                {allReduceReq.railOptimized ? "NCCL_CROSS_NIC=0 (RAIL-ALIGNED)" : "NCCL_CROSS_NIC=1 (SPINE-CONGESTED)"}
              </button>
            </div>

            <div className="mini-compare-grid">
              <div className="mini-stat-box">
                <span className="mini-stat-lbl">{t.collectives.ringCardTitle}</span>
                <strong className="val-copper">{allReduceRes.ringTotalLatencyMs.toFixed(2)} ms</strong>
                <span>{allReduceRes.ringBusBwGbs.toFixed(1)} GB/s</span>
              </div>
              <div className="mini-stat-box">
                <span className="mini-stat-lbl">{t.collectives.treeCardTitle}</span>
                <strong className="val-cyan">{allReduceRes.treeTotalLatencyMs.toFixed(2)} ms</strong>
                <span>{allReduceRes.treeBusBwGbs.toFixed(1)} GB/s</span>
              </div>
              <div className="mini-stat-box">
                <span className="mini-stat-lbl">{t.collectives.nvlsCardTitle}</span>
                <strong className="val-emerald">{allReduceRes.hierarchicalTotalLatencyMs.toFixed(2)} ms</strong>
                <span>{allReduceRes.hierarchicalBusBwGbs.toFixed(1)} GB/s</span>
              </div>
            </div>

            {/* 3-Curve SVG Crossover Chart */}
            <div className="control-card">
              <div className="control-row-head">
                <span>{t.collectives.chartTitle}</span>
                <span className="val-emerald">+{allReduceRes.speedupPct.toFixed(1)}%</span>
              </div>
              <svg viewBox="0 0 320 132" className="mini-svg-chart" role="img" aria-label={t.collectives.chartTitle}>
                {[0.25, 0.5, 0.75, 1].map((f) => (
                  <line
                    key={f}
                    x1={28}
                    y1={112 - f * 96}
                    x2={310}
                    y2={112 - f * 96}
                    stroke="rgba(148,163,184,0.14)"
                    strokeDasharray="2 3"
                  />
                ))}
                <polyline
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2.2"
                  points={arCurve
                    .map((p, i) => `${(28 + (i / (arCurve.length - 1)) * 282).toFixed(1)},${(112 - (p.ringLatencyMs / arMax) * 96).toFixed(1)}`)
                    .join(" ")}
                />
                <polyline
                  fill="none"
                  stroke="#06b6d4"
                  strokeWidth="2.2"
                  points={arCurve
                    .map((p, i) => `${(28 + (i / (arCurve.length - 1)) * 282).toFixed(1)},${(112 - (p.treeLatencyMs / arMax) * 96).toFixed(1)}`)
                    .join(" ")}
                />
                <polyline
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.2"
                  strokeDasharray="4 2"
                  points={arCurve
                    .map((p, i) => `${(28 + (i / (arCurve.length - 1)) * 282).toFixed(1)},${(112 - (p.hierarchicalLatencyMs / arMax) * 96).toFixed(1)}`)
                    .join(" ")}
                />
                <text x="28" y="126" fill="#94a3b8" fontSize="9" fontFamily="JetBrains Mono, monospace">8</text>
                <text x="168" y="126" fill="#94a3b8" fontSize="9" textAnchor="middle" fontFamily="JetBrains Mono, monospace">256</text>
                <text x="310" y="126" fill="#94a3b8" fontSize="9" textAnchor="end" fontFamily="JetBrains Mono, monospace">4096 GPUs</text>
              </svg>
            </div>
          </div>
        )}

        {/* ==============================================================
            MODULE 4: AUTO-FAILOVER DRAIN vs STATIC BARRIER A/B POLICY LAB
           ============================================================== */}
        {activeTab === "policy" && (
          <div className="insp-stack">
            <div className="insp-heading-block">
              <h3 className="insp-title">{t.policy.title}</h3>
              <p className="insp-sub">{t.policy.subtitle}</p>
            </div>

            <div className="ab-banner">
              <div>
                <span className="mini-stat-lbl">{t.policy.ettrGain}</span>
                <strong className="val-emerald">+{policyAbRes.ettrDeltaPct.toFixed(1)}%</strong>
              </div>
              <div>
                <span className="mini-stat-lbl">{t.policy.mfuDelta}</span>
                <strong className="val-cyan">+{policyAbRes.mfuDeltaPct.toFixed(1)}%</strong>
              </div>
              <div>
                <span className="mini-stat-lbl">{t.policy.savedUsdDay}</span>
                <strong className="val-copper">${policyAbRes.savedUsdPerDay.toLocaleString()}</strong>
              </div>
            </div>

            <div className="ab-columns">
              <div className="control-card highlight-crimson">
                <strong className="val-crimson">{t.policy.staticTitle}</strong>
                <div className="kv-row"><span>{t.policy.goodputEttr}</span><strong>{policyAbRes.staticBarrier.goodputEttrPct.toFixed(1)}%</strong></div>
                <div className="kv-row"><span>{t.policy.tailAmplification}</span><strong>x{policyAbRes.staticBarrier.tailAmplificationRatio.toFixed(2)}</strong></div>
                <div className="kv-row"><span>{t.policy.recoveryTime}</span><strong>{policyAbRes.staticBarrier.recoveryDowntimeMin.toFixed(1)}m</strong></div>
                <button
                  type="button"
                  className="mini-action-btn"
                  onClick={() => onEttrChange({ autoFailoverEnabled: false })}
                >
                  {t.policy.applyStaticBtn}
                </button>
              </div>
              <div className="control-card highlight-emerald">
                <strong className="val-emerald">{t.policy.failoverTitle}</strong>
                <div className="kv-row"><span>{t.policy.goodputEttr}</span><strong>{policyAbRes.autoFailover.goodputEttrPct.toFixed(1)}%</strong></div>
                <div className="kv-row"><span>{t.policy.tailAmplification}</span><strong>x{policyAbRes.autoFailover.tailAmplificationRatio.toFixed(2)}</strong></div>
                <div className="kv-row"><span>{t.policy.recoveryTime}</span><strong>{policyAbRes.autoFailover.recoveryDowntimeMin.toFixed(1)}m</strong></div>
                <button
                  type="button"
                  className="mini-action-btn emerald"
                  onClick={() => onEttrChange({ autoFailoverEnabled: true })}
                >
                  {t.policy.applyFailoverBtn}
                </button>
              </div>
            </div>

            <div className="control-card">
              <label className="field-block">
                <div className="control-row-head">
                  <span>{t.policy.stragglerSlowdown}</span>
                  <span className="val-crimson">+{ettrReq.stragglerSeverityPct}%</span>
                </div>
                <input
                  className="range-input"
                  type="range"
                  min={0}
                  max={180}
                  step={5}
                  value={ettrReq.stragglerSeverityPct}
                  onChange={(e) => onEttrChange({ stragglerSeverityPct: Number(e.target.value) })}
                />
              </label>

              <label className="field-block">
                <div className="control-row-head">
                  <span>{t.policy.opticalFlaps}</span>
                  <span className="val-copper">{ettrReq.opticalFlapRatePerHour.toFixed(1)} / hr</span>
                </div>
                <input
                  className="range-input"
                  type="range"
                  min={0}
                  max={8}
                  step={0.2}
                  value={ettrReq.opticalFlapRatePerHour}
                  onChange={(e) => onEttrChange({ opticalFlapRatePerHour: Number(e.target.value) })}
                />
              </label>

              <label className="field-block">
                <div className="control-row-head">
                  <span>{t.policy.ckptInterval}</span>
                  <span className="val-cyan">{ettrReq.checkpointIntervalMin} min (Opt {policyAbRes.autoFailover.optimalCheckpointMin.toFixed(0)}m)</span>
                </div>
                <input
                  className="range-input"
                  type="range"
                  min={5}
                  max={180}
                  step={5}
                  value={ettrReq.checkpointIntervalMin}
                  onChange={(e) => onEttrChange({ checkpointIntervalMin: Number(e.target.value) })}
                />
              </label>

              <label className="field-block">
                <div className="control-row-head">
                  <span>{t.policy.ckptMode}</span>
                  <span className="val-emerald">x{policyAbRes.recoverySpeedupRatio} MTTR</span>
                </div>
                <select
                  className="select-input"
                  value={ettrReq.checkpointMode}
                  onChange={(e) => onEttrChange({ checkpointMode: e.target.value as CheckpointMode })}
                >
                  <option value="ASYNC_IN_MEMORY">{t.policy.ckptAsync}</option>
                  <option value="SYNC_NFS_STORAGE">{t.policy.ckptSync}</option>
                </select>
              </label>
            </div>

            <div className="control-card">
              <div className="control-row-head">
                <span>{t.policy.curveTitle}</span>
                <span className="val-emerald">{policyAbRes.savedGpuHoursPerDay.toFixed(0)} GPU-h/d</span>
              </div>
              <svg viewBox="0 0 320 120" className="mini-svg-chart" role="img" aria-label={t.policy.curveTitle}>
                <polyline
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.4"
                  points={ettrCurve
                    .map((p, i) => `${(24 + (i / (ettrCurve.length - 1)) * 284).toFixed(1)},${(104 - (p.asyncInMemoryEttrPct / 100) * 90).toFixed(1)}`)
                    .join(" ")}
                />
                <polyline
                  fill="none"
                  stroke="#ec4899"
                  strokeWidth="2.2"
                  strokeDasharray="5 3"
                  points={ettrCurve
                    .map((p, i) => `${(24 + (i / (ettrCurve.length - 1)) * 284).toFixed(1)},${(104 - (p.syncNfsEttrPct / 100) * 90).toFixed(1)}`)
                    .join(" ")}
                />
                <text x="24" y="116" fill="#94a3b8" fontSize="9" fontFamily="JetBrains Mono, monospace">5m</text>
                <text x="166" y="116" fill="#94a3b8" fontSize="9" textAnchor="middle" fontFamily="JetBrains Mono, monospace">30m</text>
                <text x="308" y="116" fill="#94a3b8" fontSize="9" textAnchor="end" fontFamily="JetBrains Mono, monospace">180m</text>
              </svg>
            </div>
          </div>
        )}

        {/* ==============================================================
            MODULE 5: AI TRAINING FINOPS & 4D PARALLELISM (70B/405B/1T MoE)
           ============================================================== */}
        {activeTab === "finops" && (
          <div className="insp-stack">
            <div className="insp-heading-block">
              <h3 className="insp-title">{t.finops.title}</h3>
              <p className="insp-sub">{t.finops.subtitle}</p>
            </div>

            {/* 1-Click Foundation Model Presets (70B / 405B / 1T MoE) */}
            <div className="control-card">
              <div className="control-row-head">
                <span>{t.finops.presetLabel}</span>
                <span className="val-copper">{parRes.totalGpus} GPUs</span>
              </div>
              <div className="segmented-3">
                {MODEL_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`dock-chip-btn ${
                      Math.abs(parReq.modelParamsBillions - preset.modelParamsBillions) < 1 ? "active" : ""
                    }`}
                    onClick={() => {
                      onParChange({
                        modelParamsBillions: preset.modelParamsBillions,
                        moeActiveRatio: preset.moeActiveRatio,
                        tensorParallel: preset.recommendedTp,
                        pipelineParallel: preset.recommendedPp,
                        dataParallel: preset.recommendedDp,
                        contextParallel: preset.recommendedCp,
                        microBatchCount: preset.recommendedMicroBatches,
                        seqLength: preset.recommendedSeqLength,
                        globalBatchTokensM: preset.recommendedGlobalBatchTokensM,
                      });
                      onFinOpsChange({ targetTokensTrillions: preset.defaultTargetTokensT });
                    }}
                  >
                    {preset.id === "LLAMA3_70B" ? "70B" : preset.id === "LLAMA3_405B" ? "405B" : "1T MoE"}
                  </button>
                ))}
              </div>

              <div className="par-4d-grid">
                <label className="field-block">
                  <span>{t.finops.tpLabel}</span>
                  <select className="mini-select" value={parReq.tensorParallel} onChange={(e) => onParChange({ tensorParallel: Number(e.target.value) })}>
                    {POW2_TP.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </label>
                <label className="field-block">
                  <span>{t.finops.ppLabel}</span>
                  <select className="mini-select" value={parReq.pipelineParallel} onChange={(e) => onParChange({ pipelineParallel: Number(e.target.value) })}>
                    {POW2_PP.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </label>
                <label className="field-block">
                  <span>{t.finops.dpLabel}</span>
                  <select className="mini-select" value={parReq.dataParallel} onChange={(e) => onParChange({ dataParallel: Number(e.target.value) })}>
                    {POW2_DP.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </label>
                <label className="field-block">
                  <span>{t.finops.cpLabel}</span>
                  <select className="mini-select" value={parReq.contextParallel ?? 1} onChange={(e) => onParChange({ contextParallel: Number(e.target.value) })}>
                    {POW2_CP.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </label>
              </div>

              <div className="segmented-2">
                <button
                  type="button"
                  className={`dock-chip-btn ${parReq.fp8Enabled ? "active" : ""}`}
                  onClick={() => onParChange({ fp8Enabled: !parReq.fp8Enabled })}
                >
                  {parReq.fp8Enabled ? "FP8 ON" : "BF16"}
                </button>
                <button
                  type="button"
                  className={`dock-chip-btn ${parReq.overlapCommEnabled ? "active" : ""}`}
                  onClick={() => onParChange({ overlapCommEnabled: !parReq.overlapCommEnabled })}
                >
                  {parReq.overlapCommEnabled ? "Overlap ON" : "Serialized"}
                </button>
              </div>

              <label className="field-block">
                <div className="control-row-head">
                  <span>{t.finops.gpuRate}</span>
                  <span className="val-copper">${finOpsReq.gpuHourlyRateUsd.toFixed(2)} / GPU-hr</span>
                </div>
                <input
                  className="range-input"
                  type="range"
                  min={1.25}
                  max={8.0}
                  step={0.05}
                  value={finOpsReq.gpuHourlyRateUsd}
                  onChange={(e) => onFinOpsChange({ gpuHourlyRateUsd: Number(e.target.value) })}
                />
              </label>
            </div>

            <div className="kv-grid">
              <div className="kv-item">
                <span>{t.finops.costPerMillion}</span>
                <strong className="val-emerald">${finOpsRes.costPerMillionTokensUsd.toFixed(3)}</strong>
              </div>
              <div className="kv-item">
                <span>{t.finops.stragglerWasteDay}</span>
                <strong className="val-crimson">${Math.round(finOpsRes.stragglerWasteUsdPerDay).toLocaleString()}</strong>
              </div>
              <div className="kv-item">
                <span>{t.finops.totalRunCost}</span>
                <strong className="val-copper">${(finOpsRes.totalRunCostUsd / 1e6).toFixed(2)}M ({finOpsRes.totalRunDays.toFixed(0)}d)</strong>
              </div>
              <div className="kv-item">
                <span>{t.finops.vramFootprint}</span>
                <strong className={parRes.vramFitsHbm ? "val-cyan" : "val-crimson"}>
                  {parRes.vramPerGpuGb.toFixed(1)} / {parRes.hbmCapacityGb.toFixed(0)} GB
                </strong>
              </div>
            </div>

            <div
              className={`diagnosis-pill ${
                parRes.bottleneckDiagnosis === "COMPUTE_OPTIMAL_BALANCED" ? "ok" : "warn"
              }`}
            >
              {t.finops.diagnoses[parRes.bottleneckDiagnosis]}
            </div>

            {/* Interactive FinOps Pareto Frontier SVG */}
            <div className="control-card">
              <div className="control-row-head">
                <span>{t.finops.frontierTitle}</span>
                <span className="val-cyan">{finOpsRes.clusterPowerKw.toFixed(0)} kW</span>
              </div>
              <svg viewBox="0 0 320 132" className="mini-svg-chart" role="img" aria-label={t.finops.frontierTitle}>
                {[0.25, 0.5, 0.75].map((f) => (
                  <line key={f} x1={32} y1={112 - f * 94} x2={308} y2={112 - f * 94} stroke="rgba(148,163,184,0.14)" strokeDasharray="2 3" />
                ))}
                {fPts.map((pt) => {
                  const cx = 36 + ((pt.effectiveTokensPerSec / maxTok) * 264);
                  const normC = (pt.costPerMillionTokensUsd - minCost) / Math.max(0.01, maxCost - minCost);
                  const cy = 108 - Math.min(1, Math.max(0, normC)) * 88;
                  return (
                    <g key={pt.id}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={pt.isParetoOptimal ? 5.5 : 3.5}
                        fill={!pt.vramFitsHbm ? "#475569" : pt.isParetoOptimal ? "#10b981" : "#f59e0b"}
                        stroke="#090b10"
                        strokeWidth="1"
                      >
                        <title>{`${pt.label}: $${pt.costPerMillionTokensUsd.toFixed(3)}/1M tok | ${(pt.effectiveTokensPerSec / 1000).toFixed(0)}k tok/s`}</title>
                      </circle>
                    </g>
                  );
                })}
                <text x="32" y="126" fill="#94a3b8" fontSize="8.5" fontFamily="JetBrains Mono, monospace">Lower Tok/s</text>
                <text x="308" y="126" fill="#10b981" fontSize="8.5" textAnchor="end" fontFamily="JetBrains Mono, monospace">Higher Goodput Tok/s -&gt;</text>
              </svg>
            </div>
          </div>
        )}

        {/* ==============================================================
            MODULE 6: PRODUCTION MANIFESTS (SLURM, NCCL, VOLCANO, A4 AUDIT)
           ============================================================== */}
        {activeTab === "export" && (
          <div className="insp-stack">
            <div className="insp-heading-block">
              <h3 className="insp-title">{t.exportPanel.title}</h3>
              <p className="insp-sub">{t.exportPanel.subtitle}</p>
            </div>

            <div className="control-card">
              <label className="field-block">
                <div className="control-row-head">
                  <span>{t.exportPanel.clusterNameLabel}</span>
                  <span className="val-copper">{manifest.sanitizedClusterName}</span>
                </div>
                <input
                  type="text"
                  className="text-input"
                  value={clusterName}
                  maxLength={64}
                  onChange={(e) => onClusterNameChange(e.target.value)}
                />
              </label>
              <p className="muted-note">{t.exportPanel.sanitizedNote}</p>

              <div className="export-tab-row">
                {(
                  [
                    ["env", t.exportPanel.fileEnv],
                    ["slurm", t.exportPanel.fileSlurm],
                    ["volcano", t.exportPanel.fileVolcano],
                    ["json", t.exportPanel.fileManifest],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`dock-chip-btn ${exportTab === id ? "active" : ""}`}
                    onClick={() => setExportTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <pre className="code-viewer compact-code">
                <code>{activeExportContent}</code>
              </pre>

              <div className="chaos-btn-grid">
                <button type="button" className="mini-action-btn" onClick={handleCopy}>
                  {copied ? t.exportPanel.copiedBtn : t.exportPanel.copyBtn}
                </button>
                <button
                  type="button"
                  className="mini-action-btn emerald"
                  onClick={() => triggerDownload(activeExportContent, activeExportFilename)}
                >
                  {t.exportPanel.downloadBtn}
                </button>
                <button type="button" className="mini-action-btn" onClick={handleDownloadCsv}>
                  {t.exportPanel.csvBtn}
                </button>
                <button
                  type="button"
                  className="mini-action-btn copper"
                  onClick={() => setShowAuditModal(true)}
                >
                  {t.exportPanel.auditBtn}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Branded A4 Cluster Audit Report Modal (Clean React Print View — 0 SAST) */}
      {showAuditModal && (
        <div
          className="shortcut-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t.exportPanel.auditModalTitle}
          onClick={() => setShowAuditModal(false)}
        >
          <div className="audit-a4-modal" onClick={(e) => e.stopPropagation()}>
            <div className="audit-a4-head">
              <div>
                <h2 className="audit-a4-title">{t.exportPanel.auditModalTitle}</h2>
                <p className="insp-sub">
                  Cluster: {manifest.sanitizedClusterName} | {parRes.totalGpus} GPUs ({manifest.nodeCount} nodes x {manifest.gpusPerNode} GPUs/node)
                </p>
              </div>
              <div className="rail-head-actions">
                <button
                  type="button"
                  className="mini-action-btn copper"
                  onClick={() => window.print()}
                >
                  {t.exportPanel.printPdfBtn}
                </button>
                <button
                  type="button"
                  className="mini-action-btn"
                  onClick={() =>
                    triggerDownload(
                      manifest.auditReportMarkdown,
                      `${manifest.sanitizedClusterName}-audit.md`,
                      "text/markdown;charset=utf-8"
                    )
                  }
                >
                  .MD
                </button>
                <button
                  type="button"
                  className="mini-action-btn"
                  onClick={() => setShowAuditModal(false)}
                >
                  {t.exportPanel.closeBtn}
                </button>
              </div>
            </div>

            <div className="audit-kpi-row">
              <div className="kv-item"><span>Effective BusBW</span><strong className="val-copper">{allReduceRes.hierarchicalBusBwGbs.toFixed(1)} GB/s</strong></div>
              <div className="kv-item"><span>Goodput ETTR</span><strong className="val-emerald">{finOpsRes.goodputEttrPct.toFixed(1)}%</strong></div>
              <div className="kv-item"><span>Cluster MFU</span><strong className="val-cyan">{finOpsRes.mfuPct.toFixed(1)}%</strong></div>
              <div className="kv-item"><span>Cost / 1M Tokens</span><strong className="val-emerald">${finOpsRes.costPerMillionTokensUsd.toFixed(3)}</strong></div>
            </div>

            <pre className="code-viewer">{manifest.auditReportMarkdown}</pre>
          </div>
        </div>
      )}
    </aside>
  );
}
