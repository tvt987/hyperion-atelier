import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AVAILABLE_SCENARIOS, DEFAULT_SCENARIO_ID } from "./engine/clusterPresets";
import { consolidateCluster } from "./engine/gangConsolidatorTwin";
import { computeStrandingMetrics, evaluateNodeDrain } from "./engine/pdbDrainTwin";
import type { EvaluateNodeDrainResponse } from "./engine/types";
import {
  CLUSTER_ACTIVITY_PHASES,
  type ClusterActivityPhaseId,
} from "./engines/clusterActivityDirector";
import { TRANSLATIONS, type Locale } from "./i18n/translations";
import type {
  CameraPreset,
  ClusterSceneControlsApi,
} from "./components/ClusterScene3D";
import type { WorkbenchLabId } from "./components/WorkbenchDeep";
import type { StudioLightingPreset } from "./graphics/proceduralPmrem";

const ClusterScene3D = lazy(() => import("./components/ClusterScene3D"));
const WorkbenchDeep = lazy(() => import("./components/WorkbenchDeep"));
const ProjectDocsDrawer = lazy(() => import("./components/ProjectDocsDrawer"));

const CAMERA_KEYS: readonly CameraPreset[] = ["HERO", "SLED", "MIG", "TOPDOWN"];

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [scenarioId, setScenarioId] = useState<string>(DEFAULT_SCENARIO_ID);
  const [isConsolidatedMode, setIsConsolidatedMode] = useState<boolean>(true);
  const [enableSpotRightSizing, setEnableSpotRightSizing] = useState<boolean>(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string>("gpu-h100-b2");
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("HERO");
  const [lightingPreset, setLightingPreset] = useState<StudioLightingPreset>("daylight");
  const [showTaintFields, setShowTaintFields] = useState<boolean>(true);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [activityPhase, setActivityPhase] = useState<ClusterActivityPhaseId>("intake");
  const [activityResetToken, setActivityResetToken] = useState<number>(0);
  const [autoCycleActivity, setAutoCycleActivity] = useState<boolean>(true);
  const [drainState, setDrainState] = useState<EvaluateNodeDrainResponse | null>(null);
  const [activeLab, setActiveLab] = useState<WorkbenchLabId>("filter");
  const [workbenchReady, setWorkbenchReady] = useState<boolean>(false);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);
  const [docsMounted, setDocsMounted] = useState<boolean>(false);

  const fpsRef = useRef<HTMLSpanElement | null>(null);
  const controlsApiRef = useRef<ClusterSceneControlsApi | null>(null);
  const docsOpenRef = useRef<boolean>(false);
  docsOpenRef.current = docsOpen;

  // Rule 5: Defer below-the-fold workbench-deep chunk by +200ms so T=0 <= 4 chunks
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setWorkbenchReady(true);
    }, 200);
    return () => window.clearTimeout(timer);
  }, []);

  const handleResetCamera = useCallback(() => {
    setCameraPreset("HERO");
    controlsApiRef.current?.resetCamera();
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
        setDocsOpen(false);
        return;
      }
      if (docsOpenRef.current) {
        return;
      }
      if (e.key === "?" || (e.key === "/" && e.shiftKey)) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
        setCameraPreset(CAMERA_KEYS[Number(e.key) - 1]);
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

  const t = TRANSLATIONS[locale];

  const consolidation = useMemo(
    () =>
      consolidateCluster({
        scenarioId,
        enableSpotRightSizing,
        enforceNvLinkTopology: true,
      }),
    [scenarioId, enableSpotRightSizing]
  );

  const activeCluster = isConsolidatedMode
    ? consolidation.afterConsolidated
    : consolidation.beforeFragmented;

  const stranding = useMemo(
    () => computeStrandingMetrics(activeCluster.nodes),
    [activeCluster.nodes]
  );

  const inspectedNode =
    activeCluster.nodes.find((n) => n.nodeId === selectedNodeId) ??
    activeCluster.nodes[0];

  const handleSelectNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    setDrainState((prev) => (prev && prev.targetNodeId === nodeId ? prev : null));
  }, []);

  const handleSelectActivityPhase = useCallback((phase: ClusterActivityPhaseId) => {
    setActivityPhase(phase);
    setActivityResetToken((n) => n + 1);
    setAutoCycleActivity(false);
    setIsPlaying(true);
  }, []);

  const handleAutoActivityPhaseChange = useCallback((phase: ClusterActivityPhaseId) => {
    setActivityPhase(phase);
  }, []);

  const handleTriggerNodeDrain = useCallback(
    (nodeId: string) => {
      setSelectedNodeId(nodeId);
      const res = evaluateNodeDrain({
        scenarioId,
        targetNodeId: nodeId,
        strategy: isConsolidatedMode ? "MostAllocated" : "LeastAllocated",
        enableGangScheduling: isConsolidatedMode,
        enableMigPacking: isConsolidatedMode,
        enforceNvLinkTopology: true,
      });
      setDrainState(res);
    },
    [scenarioId, isConsolidatedMode]
  );

  const handleOpenWorkbench = () => {
    setWorkbenchReady(true);
    setActiveLab("gangPdb");
    const el = document.getElementById("engineering-workbench");
    el?.scrollIntoView({ behavior: "smooth" });
  };

  const summary = activeCluster.summary;
  const lightingLabel =
    lightingPreset === "daylight"
      ? t.controls.lightDaylight
      : lightingPreset === "inspection"
        ? t.controls.lightInspection
        : t.controls.lightTwilight;
  const cameraLabel =
    cameraPreset === "HERO"
      ? t.controls.camHero
      : cameraPreset === "SLED"
        ? t.controls.camSled
        : cameraPreset === "MIG"
          ? t.controls.camMig
          : t.controls.camTopDown;

  return (
    <div className="studio-shell">
      {/* Slim Swiss Daylight Architectural Header (50px) */}
      <header className="studio-topbar">
        <div className="brand-cluster">
          <div className="brand-emblem" aria-hidden="true">
            <svg viewBox="0 0 28 28" width="24" height="24">
              <rect x="2" y="2" width="24" height="24" rx="5" fill="#0f172a" />
              <rect x="6" y="6" width="6.5" height="6.5" rx="1.2" fill="#3b82f6" />
              <rect x="15.5" y="6" width="6.5" height="6.5" rx="1.2" fill="#10b981" />
              <rect x="6" y="15.5" width="6.5" height="6.5" rx="1.2" fill="#f59e0b" />
              <rect x="15.5" y="15.5" width="6.5" height="6.5" rx="1.2" fill="#38bdf8" />
            </svg>
          </div>
          <h1 className="brand-name">{t.brandTitle}</h1>
          <span className="brand-sub mono">{t.brandSubtitle}</span>
        </div>

        <div className="topbar-actions">
          <span className="top-pill twin mono">{t.twinBadge}</span>
          <span
            className={
              isConsolidatedMode ? "top-pill emerald mono" : "top-pill crimson mono"
            }
          >
            {isConsolidatedMode
              ? `KARPENTER -${consolidation.costSavingsPct.toFixed(1)}%`
              : `FRAGMENTED ${summary.fragmentationIndex.toFixed(2)}`}
          </span>
          <button
            type="button"
            className="docs-launcher-btn"
            data-testid="project-docs-launcher"
            onClick={() => {
              setDocsMounted(true);
              setDocsOpen(true);
            }}
            aria-haspopup="dialog"
            aria-expanded={docsOpen}
          >
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
              <path
                d="M3 2.5h7.5L13 5v8.5H3V2.5z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M5.5 7h5M5.5 9.8h5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
            <span>{locale === "vi" ? "Tài Liệu Dự Án" : "Docs & Tech"}</span>
          </button>
          <div className="lang-switch" role="group" aria-label="Locale switch">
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
          <button
            type="button"
            className="key-btn mono"
            onClick={() => setShowShortcuts((v) => !v)}
            aria-expanded={showShortcuts}
            aria-label={t.shortcuts.title}
          >
            ?
          </button>
        </div>
      </header>

      {/* Primary Above-the-Fold 3D Daylight Multi-AZ Observatory + Right Control Rail */}
      <main className="hero-stage-grid">
        <section className="stage-viewport-card" aria-label="3D Multi-AZ Kubernetes Sled Observatory">
          {/* Top-Left HUD Overlay: Mode Telemetry + Single Unified FPS Pill */}
          <div className="hud-top-left">
            <span className="hud-pill strong mono">
              {cameraLabel} · {lightingLabel}
            </span>
            <span className="hud-pill fps mono" aria-label="WebGL Frame Telemetry">
              <i className={isPlaying ? "live-dot on" : "live-dot"} />
              <span ref={fpsRef}>60 FPS · 2.4ms | SW</span>
            </span>
          </div>

          {/* Top-Right HUD Controls: Explicit + / - Zoom (Rule 12), Pause, Reset */}
          <div className="hud-top-right">
            <button
              type="button"
              className="hud-btn mono"
              onClick={() => controlsApiRef.current?.zoomStep(0.84)}
              aria-label="Zoom In"
            >
              +
            </button>
            <button
              type="button"
              className="hud-btn mono"
              onClick={() => controlsApiRef.current?.zoomStep(1.18)}
              aria-label="Zoom Out"
            >
              -
            </button>
            <button
              type="button"
              className={autoOrbit ? "hud-btn active" : "hud-btn"}
              onClick={() => setAutoOrbit((v) => !v)}
            >
              {t.controls.orbitBtn}
            </button>
            <button
              type="button"
              className="hud-btn"
              onClick={() => setIsPlaying((v) => !v)}
            >
              {isPlaying ? t.controls.pauseBtn : t.controls.playBtn}
            </button>
            <button type="button" className="hud-btn" onClick={handleResetCamera}>
              {t.controls.resetBtn}
            </button>
          </div>

          {/* Persistent Live WebGL2 3D Canvas */}
          <div className="stage-canvas-box">
            <Suspense
              fallback={
                <div className="stage-loader mono">
                  Initializing ClinicalDaylight Multi-AZ Observatory...
                </div>
              }
            >
              <ClusterScene3D
                nodes={activeCluster.nodes}
                selectedNodeId={selectedNodeId}
                onSelectNode={handleSelectNode}
                isConsolidatedMode={isConsolidatedMode}
                showTaintFields={showTaintFields}
                showHeatmap={showHeatmap}
                drainState={drainState}
                cameraPreset={cameraPreset}
                lightingPreset={lightingPreset}
                autoOrbit={autoOrbit}
                isPlaying={isPlaying}
                activityPhase={activityPhase}
                activityResetToken={activityResetToken}
                autoCycleActivity={autoCycleActivity}
                onActivityPhaseChange={handleAutoActivityPhaseChange}
                fpsRef={fpsRef}
                controlsApiRef={controlsApiRef}
                fallbackTitle={t.hud.fallbackTitle}
              />
            </Suspense>

            {/* Bottom-Inside Canvas Status & Legend Strip (Zero Fixed Bottom Dock!) */}
            <div className="hud-bottom-bar">
              <span className="hud-pill mono">
                {inspectedNode.nodeId} ·{" "}
                {inspectedNode.powerState === "PoweredDown"
                  ? t.hud.standbyGlass
                  : `${t.hud.slidOut} · ${inspectedNode.allocatedPhysicalGpus}/${inspectedNode.totalGpus} GPU`}
              </span>
              <div className="hud-legend-cluster">
                <span className="leg-chip">
                  <i className="sw azure" /> {t.legend.fsdp}
                </span>
                <span className="leg-chip">
                  <i className="sw emerald" /> {t.legend.b200}
                </span>
                <span className="leg-chip">
                  <i className="sw amber" /> {t.legend.mig}
                </span>
                <span className="leg-chip">
                  <i className="sw standby" /> {t.legend.standby}
                </span>
                <span className="leg-hint mono">{t.controls.ctrlZoomHint}</span>
              </div>
            </div>
          </div>

          {/* Wave 18 Compact 4-Phase Interactive Choreography Bar + Auto-Cycle Toggle */}
          <div
            className="activity-director-bar"
            role="toolbar"
            aria-label={t.activity.eyebrow}
          >
            <div className="activity-phase-strip">
              {CLUSTER_ACTIVITY_PHASES.map((phaseId) => {
                const isActive = activityPhase === phaseId;
                const phaseCopy = t.activity.phases[phaseId];
                return (
                  <button
                    key={phaseId}
                    type="button"
                    aria-pressed={isActive}
                    title={phaseCopy.status}
                    className={`activity-phase-btn phase-${phaseId}${isActive ? " active" : ""}`}
                    onClick={() => handleSelectActivityPhase(phaseId)}
                  >
                    <i className={`phase-dot phase-${phaseId}`} aria-hidden="true" />
                    <span>{phaseCopy.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              aria-pressed={autoCycleActivity}
              className={autoCycleActivity ? "activity-auto-btn active mono" : "activity-auto-btn mono"}
              onClick={() => {
                setAutoCycleActivity((v) => !v);
                setIsPlaying(true);
              }}
            >
              <i className={autoCycleActivity ? "live-dot on" : "live-dot"} aria-hidden="true" />
              <span>
                {autoCycleActivity ? t.activity.autoCycleOn : t.activity.autoCycleOff}
              </span>
            </button>
          </div>
        </section>

        {/* Right Swiss Daylight Telemetry & Direct-Mutation Control Rail */}
        <aside className="control-rail" aria-label="Cluster Scheduler Control Rail">
          {/* 4 High-Contrast Telemetry KPI Cards (2x2) */}
          <div className="rail-kpi-grid">
            <div className="rail-kpi">
              <span className="rk-label">{t.kpis.hourlyBurn}</span>
              <strong
                className={`rk-val mono ${isConsolidatedMode ? "emerald-ink" : "crimson-ink"}`}
              >
                ${summary.totalHourlyCostUsd.toFixed(0)}/hr
              </strong>
              <span className="rk-sub mono">
                {isConsolidatedMode
                  ? `-$${(consolidation.monthlySavingsUsd / 1000).toFixed(0)}k/mo`
                  : `${summary.activeNodes}/8 On-Demand`}
              </span>
            </div>

            <div className="rail-kpi">
              <span className="rk-label">{t.kpis.gpuPacking}</span>
              <strong className="rk-val mono azure-ink">
                {summary.clusterGpuUtilizationPct.toFixed(1)}%
              </strong>
              <span className="rk-sub mono">
                {summary.activeNodes}/8 ON · {summary.poweredDownNodes} OFF
              </span>
            </div>

            <div className="rail-kpi">
              <span className="rk-label">{t.kpis.strandingRatio}</span>
              <strong
                className={`rk-val mono ${
                  stranding.strandingRatio > 0.3 ? "crimson-ink" : "emerald-ink"
                }`}
              >
                {stranding.strandingRatio.toFixed(3)}
              </strong>
              <span className="rk-sub mono">
                MIG {isConsolidatedMode ? "8->2 (-75%)" : "8->8 (0%)"}
              </span>
            </div>

            <div className="rail-kpi">
              <span className="rk-label">{t.kpis.nvLinkLocality}</span>
              <strong className="rk-val mono emerald-ink">
                {summary.nvLinkLocalityPct.toFixed(0)}%
              </strong>
              <span className="rk-sub mono">900-1800 GB/s</span>
            </div>
          </div>

          {/* Workload Scenario Selector */}
          <div className="rail-group">
            <label htmlFor="scenario-picker" className="rail-heading">
              {t.controls.scenario}
            </label>
            <select
              id="scenario-picker"
              className="rail-select"
              value={scenarioId}
              onChange={(e) => {
                setScenarioId(e.target.value);
                setDrainState(null);
              }}
            >
              {AVAILABLE_SCENARIOS.map((sc) => (
                <option key={sc} value={sc}>
                  {t.scenarios[sc]?.label ?? sc}
                </option>
              ))}
            </select>
          </div>

          {/* Scheduler Mode Toggle + Spot Right-Sizing */}
          <div className="rail-group">
            <div className="rail-heading-row">
              <span className="rail-heading">{t.controls.schedulerMode}</span>
              <label className="spot-check">
                <input
                  type="checkbox"
                  checked={enableSpotRightSizing}
                  onChange={(e) => setEnableSpotRightSizing(e.target.checked)}
                />
                <span>{t.controls.spotToggle}</span>
              </label>
            </div>
            <div className="rail-btn-grid two">
              <button
                type="button"
                className={isConsolidatedMode ? "rail-btn active emerald" : "rail-btn"}
                onClick={() => {
                  setIsConsolidatedMode(true);
                  setDrainState(null);
                }}
              >
                {t.controls.modeConsolidated}
              </button>
              <button
                type="button"
                className={!isConsolidatedMode ? "rail-btn active crimson" : "rail-btn"}
                onClick={() => {
                  setIsConsolidatedMode(false);
                  setDrainState(null);
                }}
              >
                {t.controls.modeFragmented}
              </button>
            </div>
          </div>

          {/* 4 Camera Cutaways */}
          <div className="rail-group">
            <span className="rail-heading">{t.controls.cameraViews}</span>
            <div className="rail-btn-grid two">
              {(
                [
                  ["HERO", t.controls.camHero],
                  ["SLED", t.controls.camSled],
                  ["MIG", t.controls.camMig],
                  ["TOPDOWN", t.controls.camTopDown],
                ] as const
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  className={cameraPreset === preset ? "rail-btn active azure" : "rail-btn"}
                  onClick={() => setCameraPreset(preset)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 3 Studio Lighting Presets (ClinicalDaylightPMREM default) */}
          <div className="rail-group">
            <span className="rail-heading">{t.controls.lightingTitle}</span>
            <div className="rail-btn-grid three">
              {(
                [
                  ["daylight", t.controls.lightDaylight],
                  ["inspection", t.controls.lightInspection],
                  ["twilight", t.controls.lightTwilight],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={lightingPreset === mode ? "rail-btn active dark" : "rail-btn"}
                  onClick={() => setLightingPreset(mode)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 8 Clickable Sleds + Live Drain (PDB) + Visual Overlays */}
          <div className="rail-group">
            <span className="rail-heading">{t.controls.sledSelect}</span>
            <div className="sled-chip-grid">
              {activeCluster.nodes.map((node) => {
                const isOff = node.powerState === "PoweredDown";
                const isSel = node.nodeId === selectedNodeId;
                return (
                  <button
                    key={node.nodeId}
                    type="button"
                    className={`sled-chip ${isSel ? "selected" : ""} ${isOff ? "off" : ""}`}
                    onClick={() => handleSelectNode(node.nodeId)}
                  >
                    <span className="mono">{node.nodeId.replace("gpu-", "")}</span>
                    <span className="mono chip-load">
                      {isOff ? "OFF" : `${Math.round(node.gpuUtilizationPct)}%`}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rail-btn-grid three mt-xs">
              <button
                type="button"
                className={
                  drainState?.targetNodeId === selectedNodeId
                    ? drainState.drainAllowed
                      ? "rail-btn active emerald"
                      : "rail-btn active crimson"
                    : "rail-btn"
                }
                onClick={() =>
                  drainState?.targetNodeId === selectedNodeId
                    ? setDrainState(null)
                    : handleTriggerNodeDrain(selectedNodeId)
                }
              >
                {drainState?.targetNodeId === selectedNodeId
                  ? t.controls.clearDrainBtn
                  : t.controls.drainNodeBtn}
              </button>
              <button
                type="button"
                className={showTaintFields ? "rail-btn active azure" : "rail-btn"}
                onClick={() => setShowTaintFields((v) => !v)}
              >
                {t.controls.taintFieldsBtn}
              </button>
              <button
                type="button"
                className={showHeatmap ? "rail-btn active amber" : "rail-btn"}
                onClick={() => setShowHeatmap((v) => !v)}
              >
                {t.controls.heatmapBtn}
              </button>
            </div>
          </div>

          {/* Selected Sled Live Inspection Card + Workbench Shortcut */}
          <div className="sled-mini-card">
            <div className="sled-mini-head">
              <strong className="mono">{inspectedNode.nodeId}</strong>
              <span className="mono muted-ink">
                {inspectedNode.zone} · {inspectedNode.capacityType}
              </span>
            </div>
            <div className="slot-mini-strip">
              {inspectedNode.gpuSlots.map((slot) => {
                const cls =
                  inspectedNode.powerState === "PoweredDown"
                    ? "slot-pip off"
                    : slot.mode === "Idle"
                      ? "slot-pip idle"
                      : slot.mode === "FullGpu"
                        ? inspectedNode.gpuArch === "B200_192GB"
                          ? "slot-pip emerald"
                          : "slot-pip azure"
                        : "slot-pip amber";
                return (
                  <span key={slot.slotIndex} className={`${cls} mono`} title={`GPU-${slot.slotIndex}: ${slot.mode}`}>
                    {slot.slotIndex}
                  </span>
                );
              })}
            </div>
            {drainState && (
              <div
                className={`drain-alert mono ${drainState.drainAllowed ? "ok" : "blocked"}`}
              >
                {drainState.drainAllowed
                  ? `${t.hud.pdbApproved}: ${drainState.evictedAndRescheduled} ${locale === "vi" ? "ĐÃ DỜI" : "MIGRATED"}`
                  : `${t.hud.pdbBlocked}: ${drainState.pdbBlockedPods} ${locale === "vi" ? "BẢO VỆ" : "PROTECTED"}`}
              </div>
            )}
            <button
              type="button"
              className="workbench-jump-btn"
              onClick={handleOpenWorkbench}
            >
              {t.controls.workbenchBtn}
            </button>
          </div>
        </aside>
      </main>

      {/* Deferred Below-the-Fold Deep Engineering Workbench (1 Single Chunk @ +200ms) */}
      {workbenchReady ? (
        <Suspense
          fallback={
            <div className="wb-placeholder mono">
              Loading Kubernetes Filter, MIG, Gang/PDB & FinOps Workbench...
            </div>
          }
        >
          <WorkbenchDeep
            scenarioId={scenarioId}
            activeCluster={activeCluster}
            consolidation={consolidation}
            selectedNodeId={selectedNodeId}
            drainState={drainState}
            onTriggerNodeDrain={handleTriggerNodeDrain}
            activeLab={activeLab}
            onLabChange={setActiveLab}
            t={t}
          />
        </Suspense>
      ) : (
        <div className="wb-placeholder mono">Preparing Engineering Workbench...</div>
      )}

      {/* Clean Architectural Footer (Zero Fixed Dock Overlap) */}
      <footer className="studio-footer">
        <span className="mono">{t.footer.engineNote}</span>
        <span>{t.footer.stackNote}</span>
      </footer>

      {showShortcuts && (
        <aside className="shortcut-dialog" role="dialog" aria-label={t.shortcuts.title}>
          <div className="shortcut-head">
            <strong>{t.shortcuts.title}</strong>
            <button
              type="button"
              className="hud-btn mono"
              onClick={() => setShowShortcuts(false)}
            >
              ESC
            </button>
          </div>
          <ul className="shortcut-items">
            <li><kbd>1-4</kbd><span>{t.shortcuts.cameras}</span></li>
            <li><kbd>Space</kbd><span>{t.shortcuts.playPause}</span></li>
            <li><kbd>R</kbd><span>{t.shortcuts.resetCam}</span></li>
            <li><kbd>L</kbd><span>{t.shortcuts.toggleLang}</span></li>
          </ul>
          <div className="shortcut-foot">{t.shortcuts.closeHint}</div>
        </aside>
      )}

      {docsMounted && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            open={docsOpen}
            onClose={() => setDocsOpen(false)}
            locale={locale}
          />
        </Suspense>
      )}
    </div>
  );
}
