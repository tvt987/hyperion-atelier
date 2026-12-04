import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AVAILABLE_SCENARIOS, DEFAULT_SCENARIO_ID } from "./engine/clusterPresets";
import { compareGangDeadlock, consolidateCluster } from "./engine/gangConsolidatorTwin";
import { scheduleWorkload } from "./engine/schedulerTwin";
import type { ScoringStrategy } from "./engine/types";
import { TRANSLATIONS, type Locale } from "./i18n/translations";
import type { CameraPreset } from "./components/ClusterScene3D";

const ClusterScene3D = lazy(() => import("./components/ClusterScene3D"));
const ClusterChartsSvg = lazy(() => import("./components/ClusterChartsSvg"));
const BinPackingMigTab = lazy(() => import("./components/BinPackingMigTab"));
const GangKarpenterTab = lazy(() => import("./components/GangKarpenterTab"));
const YamlExportTab = lazy(() => import("./components/YamlExportTab"));

type ActiveTab = "rack3d" | "binPacking" | "gangKarpenter" | "yamlExport";
const TAB_ORDER: readonly ActiveTab[] = ["rack3d", "binPacking", "gangKarpenter", "yamlExport"];

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [activeTab, setActiveTab] = useState<ActiveTab>("rack3d");
  const [scenarioId, setScenarioId] = useState<string>(DEFAULT_SCENARIO_ID);

  // Tab 01 mode state: Fragmented vs Karpenter Consolidated
  const [isConsolidatedMode, setIsConsolidatedMode] = useState<boolean>(true);
  const [enableSpotRightSizing, setEnableSpotRightSizing] = useState<boolean>(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("CLUSTER");
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [resetCameraToken, setResetCameraToken] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const fpsRef = useRef<HTMLSpanElement | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string>("gpu-h100-b1");

  const handleResetCamera = useCallback(() => {
    setCameraPreset("CLUSTER");
    setResetCameraToken((n) => n + 1);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable))
      ) {
        return;
      }

      if (e.key === "Escape") {
        setShowShortcuts(false);
        return;
      }
      if (e.key === "?" || (e.key === "/" && e.shiftKey)) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
        setActiveTab(TAB_ORDER[Number(e.key) - 1]);
        return;
      }
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        setIsPlaying((v) => !v);
        return;
      }
      if (e.key === "r" || e.key === "R") {
        handleResetCamera();
        return;
      }
      if (e.key === "l" || e.key === "L") {
        setLocale((prev) => (prev === "en" ? "vi" : "en"));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleResetCamera]);

  // Tab 02 interactive scheduler plugin controls
  const [scoringStrategy, setScoringStrategy] = useState<ScoringStrategy>("MostAllocated");
  const [enableMigPacking, setEnableMigPacking] = useState<boolean>(true);
  const [enableGangScheduling, setEnableGangScheduling] = useState<boolean>(true);
  const [enforceNvLink, setEnforceNvLink] = useState<boolean>(true);

  // Tab 03 gang deadlock controls
  const [gangNodes, setGangNodes] = useState<number>(4);
  const [allowPreemption, setAllowPreemption] = useState<boolean>(true);

  const t = TRANSLATIONS[locale];

  const consolidation = useMemo(
    () =>
      consolidateCluster({
        scenarioId,
        enableSpotRightSizing,
        enforceNvLinkTopology: enforceNvLink,
      }),
    [scenarioId, enableSpotRightSizing, enforceNvLink]
  );

  const activeCluster3D = isConsolidatedMode
    ? consolidation.afterConsolidated
    : consolidation.beforeFragmented;

  const customSchedule = useMemo(
    () =>
      scheduleWorkload({
        scenarioId,
        strategy: scoringStrategy,
        enableGangScheduling,
        enableMigPacking,
        enforceNvLinkTopology: enforceNvLink,
      }),
    [scenarioId, scoringStrategy, enableGangScheduling, enableMigPacking, enforceNvLink]
  );

  const migCompare = useMemo(() => {
    const packed = scheduleWorkload({
      scenarioId,
      strategy: "MostAllocated",
      enableGangScheduling: true,
      enableMigPacking: true,
    });
    const unpacked = scheduleWorkload({
      scenarioId,
      strategy: "LeastAllocated",
      enableGangScheduling: false,
      enableMigPacking: false,
    });
    const packedMigSlots = packed.nodes.reduce(
      (sum, n) => sum + n.gpuSlots.filter((s) => s.mode.startsWith("Mig")).length,
      0
    );
    const unpackedMigSlots = unpacked.nodes.reduce(
      (sum, n) => sum + n.gpuSlots.filter((s) => s.mode.startsWith("Mig")).length,
      0
    );
    return { packedMigSlots, unpackedMigSlots };
  }, [scenarioId]);

  const gangCompare = useMemo(
    () =>
      compareGangDeadlock({
        scenarioId,
        availableH100Nodes: gangNodes,
        allowPreemption,
      }),
    [scenarioId, gangNodes, allowPreemption]
  );

  const inspectedNode =
    activeCluster3D.nodes.find((n) => n.nodeId === selectedNodeId) ??
    activeCluster3D.nodes[0];

  const summary = activeCluster3D.summary;

  return (
    <div className="app-shell">
      {/* Control Plane Top Navigation Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="28" height="28">
              <rect
                x="2"
                y="2"
                width="28"
                height="28"
                rx="6"
                fill="#151B26"
                stroke="#3B82F6"
                strokeWidth="1.8"
              />
              <rect x="7" y="7" width="7" height="7" rx="1.5" fill="#3B82F6" />
              <rect x="18" y="7" width="7" height="7" rx="1.5" fill="#10B981" />
              <rect x="7" y="18" width="7" height="7" rx="1.5" fill="#F59E0B" />
              <rect x="18" y="18" width="7" height="7" rx="1.5" fill="#10B981" />
            </svg>
          </div>
          <div className="brand-copy">
            <div className="brand-title-row">
              <h1 className="brand-title">{t.brandTitle}</h1>
              <span className="milestone-badge">{t.milestoneBadge}</span>
            </div>
            <p className="brand-subtitle">{t.brandSubtitle}</p>
          </div>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className={`shortcut-trigger ${showShortcuts ? "active" : ""}`}
            onClick={() => setShowShortcuts((v) => !v)}
            aria-expanded={showShortcuts}
            aria-label={t.shortcuts.title}
            title={`${t.shortcuts.title} (?)`}
          >
            <kbd>?</kbd>
            <span>{t.shortcuts.buttonLabel}</span>
          </button>
          <div className="lang-toggle" role="group" aria-label="Language switch">
            <button
              type="button"
              className={locale === "en" ? "lang-btn active" : "lang-btn"}
              onClick={() => setLocale("en")}
            >
              EN
            </button>
            <button
              type="button"
              className={locale === "vi" ? "lang-btn active" : "lang-btn"}
              onClick={() => setLocale("vi")}
            >
              VI
            </button>
          </div>
        </div>
      </header>

      {/* Primary 4-Tab Bar */}
      <nav className="tab-nav" aria-label="Primary workbench views">
        <button
          type="button"
          className={activeTab === "rack3d" ? "tab-btn active" : "tab-btn"}
          onClick={() => setActiveTab("rack3d")}
        >
          {t.tabs.rack3d}
        </button>
        <button
          type="button"
          className={activeTab === "binPacking" ? "tab-btn active" : "tab-btn"}
          onClick={() => setActiveTab("binPacking")}
        >
          {t.tabs.binPacking}
        </button>
        <button
          type="button"
          className={activeTab === "gangKarpenter" ? "tab-btn active" : "tab-btn"}
          onClick={() => setActiveTab("gangKarpenter")}
        >
          {t.tabs.gangKarpenter}
        </button>
        <button
          type="button"
          className={activeTab === "yamlExport" ? "tab-btn active" : "tab-btn"}
          onClick={() => setActiveTab("yamlExport")}
        >
          {t.tabs.yamlExport}
        </button>
      </nav>

      {/* Global Scenario & Mode Command Strip */}
      <section className="command-bar">
        <div className="command-group">
          <label htmlFor="scenario-select" className="control-label">
            {t.controls.scenarioLabel}
          </label>
          <select
            id="scenario-select"
            className="select-input"
            value={scenarioId}
            onChange={(e) => setScenarioId(e.target.value)}
          >
            {AVAILABLE_SCENARIOS.map((sc) => (
              <option key={sc} value={sc}>
                {t.scenarios[sc]?.label ?? sc}
              </option>
            ))}
          </select>
        </div>

        <div className="command-group">
          <span className="control-label">{t.controls.clusterModeLabel}</span>
          <div className="segmented-group">
            <button
              type="button"
              className={!isConsolidatedMode ? "seg-btn active warn" : "seg-btn"}
              onClick={() => setIsConsolidatedMode(false)}
            >
              {t.controls.modeFragmented}
            </button>
            <button
              type="button"
              className={isConsolidatedMode ? "seg-btn active emerald" : "seg-btn"}
              onClick={() => setIsConsolidatedMode(true)}
            >
              {t.controls.modeConsolidated}
            </button>
          </div>
        </div>

        <div className="command-group compact">
          <label className="switch-pill">
            <input
              type="checkbox"
              checked={enableSpotRightSizing}
              onChange={(e) => setEnableSpotRightSizing(e.target.checked)}
            />
            <span>{t.controls.spotRightSizing}</span>
          </label>
        </div>
      </section>

      {/* KPI Telemetry Strip */}
      <section className="kpi-grid" aria-label="Cluster KPI summary">
        <div className="kpi-card">
          <span className="kpi-label">{t.kpis.activeNodes}</span>
          <div className="kpi-value-row">
            <strong className="kpi-value mono">
              {summary.activeNodes}/{summary.totalNodes}
            </strong>
            <span className={summary.poweredDownNodes > 0 ? "kpi-tag emerald" : "kpi-tag muted"}>
              {summary.poweredDownNodes} {t.kpis.poweredDown}
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">{t.kpis.gpuPackingUtil}</span>
          <div className="kpi-value-row">
            <strong className="kpi-value mono azure-text">
              {summary.clusterGpuUtilizationPct.toFixed(1)}%
            </strong>
            <span className="kpi-tag azure">
              {summary.scheduledPods} {t.kpis.scheduledPods}
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">{t.kpis.hourlyFinOps}</span>
          <div className="kpi-value-row">
            <strong
              className={`kpi-value mono ${
                isConsolidatedMode ? "emerald-text" : "crimson-text"
              }`}
            >
              ${summary.totalHourlyCostUsd.toFixed(2)}/hr
            </strong>
            {isConsolidatedMode && (
              <span className="kpi-tag emerald">
                -{consolidation.costSavingsPct.toFixed(1)}%
              </span>
            )}
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">{t.kpis.monthlySavings}</span>
          <div className="kpi-value-row">
            <strong className="kpi-value mono emerald-text">
              ${consolidation.monthlySavingsUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}
            </strong>
            <span className="kpi-tag amber">
              {summary.spotNodeCount} {t.kpis.spotNodes}
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">{t.kpis.fragmentation}</span>
          <div className="kpi-value-row">
            <strong
              className={`kpi-value mono ${
                summary.fragmentationIndex > 0.35 ? "crimson-text" : "emerald-text"
              }`}
            >
              {summary.fragmentationIndex.toFixed(3)}
            </strong>
            <span className="kpi-tag muted">
              {summary.fragmentationIndex > 0.35 ? "HIGH" : "PACKED"}
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">{t.kpis.nvLinkLocality}</span>
          <div className="kpi-value-row">
            <strong className="kpi-value mono emerald-text">
              {summary.nvLinkLocalityPct.toFixed(0)}%
            </strong>
            <span className="kpi-tag emerald">900-1800 GB/s</span>
          </div>
        </div>
      </section>

      {/* Active Tab Content */}
      <main className="main-workspace">
        {activeTab === "rack3d" && (
          <div className="tab-stack">
            <div className="rack-main-grid">
              {/* Left: Three.js 3D GPU Cluster Scene */}
              <div className="panel-card scene-panel">
                <div className="scene-topbar">
                  <div>
                    <h2 className="panel-title">{t.scene.title}</h2>
                    <p className="panel-sub">{t.scene.subtitle}</p>
                  </div>
                  <div className="camera-bar">
                    <div className="stage-telemetry-pill" aria-label="WebGL Frame Telemetry">
                      <span className={`telemetry-dot ${isPlaying ? "live" : "paused"}`} />
                      <span ref={fpsRef} className="mono">
                        {isPlaying ? "60 FPS · 16.7ms · LIVE" : "0 FPS · PAUSED"}
                      </span>
                    </div>
                    <div className="segmented-group compact">
                      <button
                        type="button"
                        className={cameraPreset === "CLUSTER" ? "seg-btn active" : "seg-btn"}
                        onClick={() => setCameraPreset("CLUSTER")}
                      >
                        {t.controls.camCluster}
                      </button>
                      <button
                        type="button"
                        className={cameraPreset === "NVLINK" ? "seg-btn active" : "seg-btn"}
                        onClick={() => setCameraPreset("NVLINK")}
                      >
                        {t.controls.camNvLink}
                      </button>
                      <button
                        type="button"
                        className={cameraPreset === "TOPDOWN" ? "seg-btn active" : "seg-btn"}
                        onClick={() => setCameraPreset("TOPDOWN")}
                      >
                        {t.controls.camTopDown}
                      </button>
                    </div>
                    <button
                      type="button"
                      className={autoOrbit ? "orbit-btn active" : "orbit-btn"}
                      onClick={() => setAutoOrbit((v) => !v)}
                    >
                      {t.controls.autoOrbit}
                    </button>
                    <button
                      type="button"
                      className="orbit-btn"
                      onClick={() => setIsPlaying((v) => !v)}
                      aria-pressed={!isPlaying}
                    >
                      {isPlaying ? t.controls.btnPause : t.controls.btnPlay}
                    </button>
                    <button
                      type="button"
                      className="orbit-btn"
                      onClick={handleResetCamera}
                    >
                      {t.controls.btnResetCam}
                    </button>
                  </div>
                </div>

                <div className="viewport-frame">
                  <Suspense
                    fallback={
                      <div className="lazy-loader">Initializing 3D NVLink Cluster Engine...</div>
                    }
                  >
                    <ClusterScene3D
                      nodes={activeCluster3D.nodes}
                      selectedNodeId={selectedNodeId}
                      onSelectNode={setSelectedNodeId}
                      isConsolidatedMode={isConsolidatedMode}
                      cameraPreset={cameraPreset}
                      autoOrbit={autoOrbit}
                      isPlaying={isPlaying}
                      resetCameraToken={resetCameraToken}
                      fpsRef={fpsRef}
                      t={t}
                    />
                  </Suspense>
                </div>

                <div className="scene-legend">
                  <span className="legend-item">
                    <i className="swatch azure" /> {t.scene.legendTraining}
                  </span>
                  <span className="legend-item">
                    <i className="swatch emerald" /> {t.scene.legendNvLink}
                  </span>
                  <span className="legend-item">
                    <i className="swatch amber" /> {t.scene.legendMig}
                  </span>
                  <span className="legend-item">
                    <i className="swatch slate" /> {t.scene.legendIdle}
                  </span>
                  <span className="legend-item">
                    <i className="swatch off" /> {t.scene.legendPoweredDown}
                  </span>
                  <span className="legend-item">
                    <i className="swatch crimson" /> {t.scene.legendFragmented}
                  </span>
                </div>
              </div>

              {/* Right: Node Telemetry & 8-GPU NVSwitch Socket Matrix */}
              <aside className="panel-card inspector-panel">
                <div className="inspector-head">
                  <div>
                    <h3 className="panel-title">{t.scene.inspectorTitle}</h3>
                    <p className="panel-sub">{t.scene.inspectorHint}</p>
                  </div>
                  <span
                    className={
                      inspectedNode.powerState === "PoweredDown"
                        ? "pill-slate"
                        : "pill-emerald"
                    }
                  >
                    {inspectedNode.powerState === "PoweredDown"
                      ? t.scene.nodeStatusOff
                      : t.scene.nodeStatusActive}
                  </span>
                </div>

                {/* Quick 8-Node Selector Grid */}
                <div className="node-selector-grid">
                  {activeCluster3D.nodes.map((node) => {
                    const isOff = node.powerState === "PoweredDown";
                    const isSelected = node.nodeId === inspectedNode.nodeId;
                    return (
                      <button
                        key={node.nodeId}
                        type="button"
                        className={`node-chip ${isSelected ? "selected" : ""} ${isOff ? "off" : ""}`}
                        onClick={() => setSelectedNodeId(node.nodeId)}
                      >
                        <span className="mono">{node.nodeId.replace("gpu-", "")}</span>
                        <span className="mono chip-pct">
                          {isOff ? "OFF" : `${Math.round(node.gpuUtilizationPct)}%`}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Node Metadata */}
                <div className="node-detail-meta">
                  <div className="meta-row">
                    <span>Node / Instance</span>
                    <strong className="mono">
                      {inspectedNode.nodeId} ({inspectedNode.instanceType})
                    </strong>
                  </div>
                  <div className="meta-row">
                    <span>NVLink / Zone</span>
                    <strong className="mono emerald-text">
                      {inspectedNode.nvLinkDomain} · {inspectedNode.zone}
                    </strong>
                  </div>
                  <div className="meta-row">
                    <span>Capacity / Rate</span>
                    <strong
                      className={`mono ${
                        inspectedNode.capacityType === "Spot" ? "amber-text" : "azure-text"
                      }`}
                    >
                      {inspectedNode.capacityType} · ${inspectedNode.hourlyCostUsd.toFixed(2)}/hr
                    </strong>
                  </div>
                  <div className="meta-row">
                    <span>Vector Load</span>
                    <strong className="mono">
                      CPU {inspectedNode.cpuUtilizationPct.toFixed(0)}% · RAM{" "}
                      {inspectedNode.ramUtilizationPct.toFixed(0)}% · GPU{" "}
                      {inspectedNode.gpuUtilizationPct.toFixed(0)}%
                    </strong>
                  </div>
                </div>

                {/* 8-GPU Physical SXM Matrix */}
                <div className="slots-section">
                  <div className="control-label">{t.scene.slotsTitle}</div>
                  <div className="gpu-slot-matrix">
                    {inspectedNode.gpuSlots.map((slot) => {
                      const cls =
                        inspectedNode.powerState === "PoweredDown"
                          ? "slot-cell off"
                          : slot.mode === "Idle"
                            ? "slot-cell idle"
                            : slot.mode === "FullGpu"
                              ? inspectedNode.gpuArch === "B200_192GB"
                                ? "slot-cell emerald"
                                : "slot-cell azure"
                              : "slot-cell amber";
                      return (
                        <div key={slot.slotIndex} className={cls}>
                          <div className="slot-top mono">
                            <span>GPU-{slot.slotIndex}</span>
                            <span>
                              {slot.mode === "Idle"
                                ? "FREE"
                                : slot.mode === "FullGpu"
                                  ? "FULL"
                                  : `${slot.usedSlices}/${slot.maxSlices}`}
                            </span>
                          </div>
                          <div className="slot-pod mono">
                            {slot.podIds.length === 0
                              ? "--"
                              : slot.podIds.length === 1
                                ? slot.podIds[0]
                                : `${slot.podIds.length} MIG pods`}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </aside>
            </div>

            {/* Dual Analytical SVG Charts */}
            <Suspense
              fallback={<div className="lazy-loader">Loading Cluster Telemetry Charts...</div>}
            >
              <ClusterChartsSvg
                activeCluster={activeCluster3D}
                consolidation={consolidation}
                t={t}
              />
            </Suspense>
          </div>
        )}

        {activeTab === "binPacking" && (
          <Suspense fallback={<div className="lazy-loader">Loading Bin-Packing & MIG Inspector...</div>}>
            <BinPackingMigTab
              strategy={scoringStrategy}
              onStrategyChange={setScoringStrategy}
              enableMigPacking={enableMigPacking}
              onMigPackingChange={setEnableMigPacking}
              enableGangScheduling={enableGangScheduling}
              onGangSchedulingChange={setEnableGangScheduling}
              enforceNvLink={enforceNvLink}
              onNvLinkChange={setEnforceNvLink}
              scheduleResult={customSchedule}
              migPackedNodesUsed={migCompare.packedMigSlots}
              migUnpackedNodesUsed={migCompare.unpackedMigSlots}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === "gangKarpenter" && (
          <Suspense fallback={<div className="lazy-loader">Loading Gang Scheduler & Karpenter Ledger...</div>}>
            <GangKarpenterTab
              gangNodes={gangNodes}
              onGangNodesChange={setGangNodes}
              allowPreemption={allowPreemption}
              onAllowPreemptionChange={setAllowPreemption}
              gangCompare={gangCompare}
              consolidation={consolidation}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === "yamlExport" && (
          <Suspense fallback={<div className="lazy-loader">Loading Kubernetes YAML Exporter...</div>}>
            <YamlExportTab
              scenarioId={scenarioId}
              scoringStrategy={scoringStrategy}
              t={t}
            />
          </Suspense>
        )}
      </main>

      <footer className="app-footer">
        <span className="mono">{t.footer.engineNote}</span>
        <span>{t.footer.stackNote}</span>
      </footer>

      {showShortcuts && (
        <aside className="shortcut-popover" role="dialog" aria-label={t.shortcuts.title}>
          <div className="shortcut-popover-head">
            <strong>{t.shortcuts.title}</strong>
            <button
              type="button"
              className="shortcut-close-btn"
              onClick={() => setShowShortcuts(false)}
              aria-label="Close"
            >
              ESC
            </button>
          </div>
          <ul className="shortcut-list">
            <li><kbd>1-4</kbd><span>{t.shortcuts.tabs}</span></li>
            <li><kbd>Space</kbd><span>{t.shortcuts.playPause}</span></li>
            <li><kbd>R</kbd><span>{t.shortcuts.resetCam}</span></li>
            <li><kbd>L</kbd><span>{t.shortcuts.toggleLang}</span></li>
            <li><kbd>?</kbd><span>{t.shortcuts.toggleHelp}</span></li>
          </ul>
          <div className="shortcut-foot">{t.shortcuts.closeHint}</div>
        </aside>
      )}
    </div>
  );
}
