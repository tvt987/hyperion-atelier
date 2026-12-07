import {
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  exportNcclManifest,
  simulateAllReduce,
  simulateFinOpsFrontier,
  simulateParallelismMfu,
  simulatePolicyAbComparison,
  type AllReduceRequest,
  type ExtendedCollectiveAlgo,
  type FinOpsFrontierRequest,
  type ParallelismMfuRequest,
  type StragglerEttrRequest,
} from "./engine/fabricEngine";
import {
  buildNcclFlamegraph,
  DEFAULT_STRAGGLER_BLADE_ID,
  evaluateCollectiveForReplay,
  evaluateStepReplay,
  type BladeFaultType,
} from "./engine/clusterTopologyEngine";
import { probeBackendMode, type ApiRuntimeMode } from "./engine/apiClient";
import type { SuperPodActivityPhase } from "./engine/superpodActivityDirector";
import type {
  CameraPreset,
  HallLightingMode,
  PickedHardwareTarget,
} from "./engine/superpodHall3dEngine";
import { TRANSLATIONS, type Lang } from "./i18n/translations";
import type { InspectorTabId } from "./components/NocInspectorDrawer";

const SuperPodFabric3D = lazy(() => import("./components/SuperPodFabric3D"));
const TopologyHierarchyRail = lazy(() => import("./components/TopologyHierarchyRail"));
const NcclFlamegraphDock = lazy(() => import("./components/NcclFlamegraphDock"));
const NocInspectorDrawer = lazy(() => import("./components/NocInspectorDrawer"));
const ProjectDocsDrawer = lazy(() => import("./components/ProjectDocsDrawer"));

const INSPECTOR_TABS: readonly InspectorTabId[] = [
  "chaos",
  "collectives",
  "policy",
  "finops",
  "export",
];
const LIGHTING_CYCLE: readonly HallLightingMode[] = ["CRYO_OPS", "THERMAL_IR", "SERVICE_BAY"];

export default function App() {
  const [lang, setLang] = useState<Lang>("en");
  const [apiMode, setApiMode] = useState<ApiRuntimeMode>("DETERMINISTIC_TWIN");
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);

  // Persistent NOC War-Room Dock State (3D Canvas NEVER unmounts!)
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [rightWide, setRightWide] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTabId>("chaos");

  // 3D Stage & Inspection State
  const [isPlaying, setIsPlaying] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("SUPERPOD");
  const [resetSignal, setResetSignal] = useState(0);
  const [lightingMode, setLightingMode] = useState<HallLightingMode>("CRYO_OPS");
  const [cutawayEnabled, setCutawayEnabled] = useState(false);
  const [activeAlgo, setActiveAlgo] = useState<ExtendedCollectiveAlgo>("RING");
  const [activityPhase, setActivityPhase] = useState<SuperPodActivityPhase>("tensor_train");
  const [autoCycleActivity, setAutoCycleActivity] = useState(true);

  // 72-Blade / Optical Link Selection & Chaos State
  const [selectedBladeId, setSelectedBladeId] = useState<string | null>(DEFAULT_STRAGGLER_BLADE_ID);
  const [selectedRackIndex, setSelectedRackIndex] = useState<number | null>(2);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [injectedFaults, setInjectedFaults] = useState<Record<string, BladeFaultType>>({
    [DEFAULT_STRAGGLER_BLADE_ID]: "THERMAL_THROTTLE_89C",
  });
  const [injectedLinkFlaps, setInjectedLinkFlaps] = useState<Record<string, boolean>>({});

  // Deterministic Training-Step Seed Replay Scrubber (Step 0..1000)
  const [replaySeed, setReplaySeed] = useState(42);
  const [replayStep, setReplayStep] = useState(215);
  const [stepAutoPlay, setStepAutoPlay] = useState(false);

  // Distributed Fabric, 4D Parallelism, Policy A/B, & FinOps Simulation State
  const [allReduceReq, setAllReduceReq] = useState<AllReduceRequest>({
    gpuCount: 512,
    messageSizeMb: 256,
    interconnect: "IB_XDR_800",
    nvlinkDomain: "NVLINK5_NVL72",
    railOptimized: true,
    ecnCongestionRatio: 0.05,
  });

  const [parReq, setParReq] = useState<ParallelismMfuRequest>({
    modelParamsBillions: 405,
    tensorParallel: 8,
    pipelineParallel: 8,
    dataParallel: 8,
    contextParallel: 1,
    moeActiveRatio: 1.0,
    microBatchCount: 64,
    seqLength: 8192,
    globalBatchTokensM: 16,
    interconnect: "IB_XDR_800",
    nvlinkDomain: "NVLINK5_NVL72",
    railOptimized: true,
    fp8Enabled: true,
    overlapCommEnabled: true,
  });

  const [ettrReq, setEttrReq] = useState<StragglerEttrRequest>({
    gpuCount: 1024,
    baseStepTimeMs: 850,
    stragglerSeverityPct: 45,
    opticalFlapRatePerHour: 0.4,
    mtbfHoursPerGpu: 4500,
    checkpointIntervalMin: 30,
    checkpointMode: "ASYNC_IN_MEMORY",
    autoFailoverEnabled: false,
  });

  const [finOpsParams, setFinOpsParams] = useState({
    targetTokensTrillions: 15.0,
    gpuHourlyRateUsd: 3.85,
    powerCostPerKwhUsd: 0.095,
    pue: 1.12,
  });

  const [clusterName, setClusterName] = useState("nexus-nvl72-superpod");

  // Safe Zero-Error Live API Probe (activates ONLY under explicit ?api=live)
  useEffect(() => {
    let active = true;
    void probeBackendMode().then((res) => {
      if (active) setApiMode(res.mode);
    });
    return () => {
      active = false;
    };
  }, []);

  // Optional step scrubber auto-replay timer
  useEffect(() => {
    if (!stepAutoPlay) return;
    const id = window.setInterval(() => {
      setReplayStep((prev) => (prev >= 1000 ? 0 : prev + 10));
    }, 600);
    return () => window.clearInterval(id);
  }, [stepAutoPlay]);

  const t = TRANSLATIONS[lang];

  // Wave 19E: Defer heavy cluster/NVLink/slider/FinOps computations so UI INP stays <16ms
  const deferredParReq = useDeferredValue(parReq);
  const deferredAllReduceReq = useDeferredValue(allReduceReq);
  const deferredEttrReq = useDeferredValue(ettrReq);
  const deferredFinOpsParams = useDeferredValue(finOpsParams);
  const deferredReplaySeed = useDeferredValue(replaySeed);
  const deferredReplayStep = useDeferredValue(replayStep);
  const deferredActiveAlgo = useDeferredValue(activeAlgo);
  const deferredInjectedFaults = useDeferredValue(injectedFaults);
  const deferredInjectedLinkFlaps = useDeferredValue(injectedLinkFlaps);
  const deferredClusterName = useDeferredValue(clusterName);

  const parRes = useMemo(
    () =>
      simulateParallelismMfu({
        ...deferredParReq,
        interconnect: deferredAllReduceReq.interconnect,
        nvlinkDomain: deferredAllReduceReq.nvlinkDomain,
        railOptimized: deferredAllReduceReq.railOptimized,
      }),
    [
      deferredParReq,
      deferredAllReduceReq.interconnect,
      deferredAllReduceReq.nvlinkDomain,
      deferredAllReduceReq.railOptimized,
    ]
  );

  const replaySnap = useMemo(
    () =>
      evaluateStepReplay({
        seed: deferredReplaySeed,
        step: deferredReplayStep,
        baseStepTimeMs: Math.max(120, parRes.stepTimeMs),
        checkpointIntervalSteps: 100,
        autoFailoverEnabled: deferredEttrReq.autoFailoverEnabled,
        collectiveAlgo: deferredActiveAlgo,
        interconnect: deferredAllReduceReq.interconnect,
        nvlinkDomain: deferredAllReduceReq.nvlinkDomain,
        injectedFaults: deferredInjectedFaults,
        injectedLinkFlaps: deferredInjectedLinkFlaps,
      }),
    [
      deferredReplaySeed,
      deferredReplayStep,
      parRes.stepTimeMs,
      deferredEttrReq.autoFailoverEnabled,
      deferredActiveAlgo,
      deferredAllReduceReq.interconnect,
      deferredAllReduceReq.nvlinkDomain,
      deferredInjectedFaults,
      deferredInjectedLinkFlaps,
    ]
  );

  const allReduceRes = useMemo(
    () =>
      replaySnap.activeFlapLinkCount > 0
        ? evaluateCollectiveForReplay(
            deferredAllReduceReq.gpuCount,
            deferredAllReduceReq.messageSizeMb,
            deferredAllReduceReq.interconnect,
            deferredAllReduceReq.nvlinkDomain,
            deferredAllReduceReq.railOptimized,
            deferredAllReduceReq.ecnCongestionRatio,
            replaySnap.activeFlapLinkCount
          )
        : simulateAllReduce(deferredAllReduceReq),
    [deferredAllReduceReq, replaySnap.activeFlapLinkCount]
  );

  const effectiveSeverity = Math.max(
    deferredEttrReq.stragglerSeverityPct,
    replaySnap.effectiveStragglerSeverityPct
  );
  const effectiveFlapRate = Math.max(
    deferredEttrReq.opticalFlapRatePerHour,
    replaySnap.effectiveFlapRatePerHour
  );

  const policyAbRes = useMemo(
    () =>
      simulatePolicyAbComparison({
        ...deferredEttrReq,
        stragglerSeverityPct: effectiveSeverity,
        opticalFlapRatePerHour: effectiveFlapRate,
        gpuHourlyRateUsd: deferredFinOpsParams.gpuHourlyRateUsd,
        nominalMfuPct: parRes.mfuPct,
      }),
    [
      deferredEttrReq,
      effectiveSeverity,
      effectiveFlapRate,
      deferredFinOpsParams.gpuHourlyRateUsd,
      parRes.mfuPct,
    ]
  );

  const activeEttr = deferredEttrReq.autoFailoverEnabled
    ? policyAbRes.autoFailover
    : policyAbRes.staticBarrier;

  const finOpsReq: FinOpsFrontierRequest = useMemo(
    () => ({
      modelParamsBillions: deferredParReq.modelParamsBillions,
      tensorParallel: deferredParReq.tensorParallel,
      pipelineParallel: deferredParReq.pipelineParallel,
      dataParallel: deferredParReq.dataParallel,
      contextParallel: deferredParReq.contextParallel ?? 1,
      moeActiveRatio: deferredParReq.moeActiveRatio ?? 1.0,
      microBatchCount: deferredParReq.microBatchCount,
      seqLength: deferredParReq.seqLength,
      globalBatchTokensM: deferredParReq.globalBatchTokensM,
      targetTokensTrillions: deferredFinOpsParams.targetTokensTrillions,
      gpuHourlyRateUsd: deferredFinOpsParams.gpuHourlyRateUsd,
      powerCostPerKwhUsd: deferredFinOpsParams.powerCostPerKwhUsd,
      pue: deferredFinOpsParams.pue,
      interconnect: deferredAllReduceReq.interconnect,
      nvlinkDomain: deferredAllReduceReq.nvlinkDomain,
      railOptimized: deferredAllReduceReq.railOptimized,
      fp8Enabled: deferredParReq.fp8Enabled,
      overlapCommEnabled: deferredParReq.overlapCommEnabled,
      stragglerSeverityPct: effectiveSeverity,
      opticalFlapRatePerHour: effectiveFlapRate,
      mtbfHoursPerGpu: deferredEttrReq.mtbfHoursPerGpu,
      checkpointIntervalMin: deferredEttrReq.checkpointIntervalMin,
      checkpointMode: deferredEttrReq.checkpointMode,
      autoFailoverEnabled: deferredEttrReq.autoFailoverEnabled,
    }),
    [
      deferredParReq,
      deferredFinOpsParams,
      deferredAllReduceReq,
      effectiveSeverity,
      effectiveFlapRate,
      deferredEttrReq,
    ]
  );

  const finOpsRes = useMemo(() => simulateFinOpsFrontier(finOpsReq), [finOpsReq]);

  const flameSpans = useMemo(
    () =>
      buildNcclFlamegraph(
        allReduceRes,
        parRes,
        replaySnap,
        deferredActiveAlgo,
        deferredEttrReq.autoFailoverEnabled
      ),
    [allReduceRes, parRes, replaySnap, deferredActiveAlgo, deferredEttrReq.autoFailoverEnabled]
  );

  const manifestRes = useMemo(
    () =>
      exportNcclManifest({
        clusterName: deferredClusterName,
        gpuCount: deferredAllReduceReq.gpuCount,
        tensorParallel: deferredParReq.tensorParallel,
        pipelineParallel: deferredParReq.pipelineParallel,
        dataParallel: deferredParReq.dataParallel,
        contextParallel: deferredParReq.contextParallel ?? 1,
        interconnect: deferredAllReduceReq.interconnect,
        nvlinkDomain: deferredAllReduceReq.nvlinkDomain,
        railOptimized: deferredAllReduceReq.railOptimized,
        checkpointMode: deferredEttrReq.checkpointMode,
        autoFailoverEnabled: deferredEttrReq.autoFailoverEnabled,
        messageSizeMb: deferredAllReduceReq.messageSizeMb,
      }),
    [deferredClusterName, deferredAllReduceReq, deferredParReq, deferredEttrReq]
  );

  const handlePickHardware = useCallback((target: PickedHardwareTarget) => {
    startTransition(() => {
      setInspectorTab("chaos");
      if (target.kind === "blade") {
        setSelectedBladeId(target.id);
        setSelectedRackIndex(target.rackIndex ?? null);
        setSelectedLinkId(null);
      } else if (target.kind === "link") {
        setSelectedLinkId(target.id);
      } else if (target.kind === "rack") {
        setSelectedRackIndex(target.rackIndex ?? null);
      }
    });
  }, []);

  const handleInjectBladeFault = useCallback((bladeId: string, fault: BladeFaultType) => {
    startTransition(() => {
      setInjectedFaults((prev) => {
        const next = { ...prev };
        if (fault === "NONE") {
          delete next[bladeId];
        } else {
          next[bladeId] = fault;
        }
        return next;
      });
    });
  }, []);

  const handleToggleLinkFlap = useCallback((linkId: string) => {
    startTransition(() => {
      setInjectedLinkFlaps((prev) => ({ ...prev, [linkId]: !prev[linkId] }));
    });
  }, []);

  const handleResetAllFaults = useCallback(() => {
    startTransition(() => {
      setInjectedFaults({});
      setInjectedLinkFlaps({});
      setReplayStep(60);
    });
  }, []);

  const syncPhaseTelemetry = useCallback((phase: SuperPodActivityPhase) => {
    startTransition(() => {
      if (phase === "tensor_train") {
        setActiveAlgo("RING");
        setEttrReq((prev) => ({ ...prev, autoFailoverEnabled: false }));
      } else if (phase === "ring_allreduce") {
        setActiveAlgo("RING");
      } else if (phase === "hot_spare_swap") {
        setSelectedRackIndex(2);
        setEttrReq((prev) => ({ ...prev, autoFailoverEnabled: true }));
      } else if (phase === "goodput_lock") {
        setActiveAlgo("HIERARCHICAL_NVLS");
        setEttrReq((prev) => ({ ...prev, autoFailoverEnabled: true }));
      }
    });
  }, []);

  const handleSelectActivityPhase = useCallback(
    (phase: SuperPodActivityPhase) => {
      setActivityPhase(phase);
      setAutoCycleActivity(false);
      syncPhaseTelemetry(phase);
    },
    [syncPhaseTelemetry]
  );

  const handleActivityPhaseAutoAdvance = useCallback(
    (phase: SuperPodActivityPhase) => {
      startTransition(() => {
        setActivityPhase(phase);
      });
      syncPhaseTelemetry(phase);
    },
    [syncPhaseTelemetry]
  );

  // NOC War-Room Keyboard Shortcuts (1-5, Space, C, T, R, L, ?, Esc) — input-guarded
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "Escape") {
        setShowShortcuts(false);
        setDocsOpen(false);
        return;
      }
      if (docsOpen) {
        return;
      }
      if (e.key === "?") {
        e.preventDefault();
        setShowShortcuts((p) => !p);
        return;
      }
      if (e.key >= "1" && e.key <= "5") {
        setInspectorTab(INSPECTOR_TABS[Number(e.key) - 1]);
        setRightCollapsed(false);
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setIsPlaying((p) => !p);
        return;
      }
      const lower = e.key.toLowerCase();
      if (lower === "c" || e.key === "c") {
        setCutawayEnabled((p) => !p);
        return;
      }
      if (lower === "t" || e.key === "t") {
        setLightingMode((prev) => {
          const idx = LIGHTING_CYCLE.indexOf(prev);
          return LIGHTING_CYCLE[(idx + 1) % LIGHTING_CYCLE.length];
        });
        return;
      }
      if (lower === "r" || e.key === "r") {
        setCameraPreset("SUPERPOD");
        setResetSignal((n) => n + 1);
        return;
      }
      if (lower === "l" || e.key === "l") {
        setLang((p) => (p === "en" ? "vi" : "en"));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [docsOpen]);

  const activeBusBw =
    activeAlgo === "HIERARCHICAL_NVLS"
      ? allReduceRes.hierarchicalBusBwGbs
      : activeAlgo === "DOUBLE_BINARY_TREE"
        ? allReduceRes.treeBusBwGbs
        : allReduceRes.ringBusBwGbs;

  const activeLatency =
    activeAlgo === "HIERARCHICAL_NVLS"
      ? allReduceRes.hierarchicalTotalLatencyMs
      : activeAlgo === "DOUBLE_BINARY_TREE"
        ? allReduceRes.treeTotalLatencyMs
        : allReduceRes.ringTotalLatencyMs;

  return (
    <div className="noc-warroom-shell">
      {/* Compact 52px Top Cluster Command & Telemetry KPI Strip */}
      <header className="noc-topbar">
        <div className="brand-group">
          <div className="brand-emblem" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="6" height="18" rx="1.5" fill="#F59E0B" />
              <rect x="15" y="3" width="6" height="18" rx="1.5" fill="#06B6D4" />
              <path d="M9 8H15M9 16H15" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </div>
          <div className="brand-copy">
            <div className="brand-title-row">
              <h1 className="brand-title">{t.brandTitle}</h1>
              <span className="version-pill">{t.versionTag}</span>
              <span className={`api-pill ${apiMode === "LIVE_API" ? "live" : "twin"}`}>
                {apiMode === "LIVE_API" ? t.header.liveApiMode : t.header.twinMode}
              </span>
            </div>
          </div>
        </div>

        {/* Inline NOC Live KPI Strip */}
        <div className="topbar-kpis" aria-label="Cluster Live KPIs">
          <div className="top-kpi">
            <span>{t.header.kpiBusBw}</span>
            <strong className="val-copper">{activeBusBw.toFixed(1)} GB/s</strong>
          </div>
          <div className="top-kpi">
            <span>{t.header.kpiStepLat}</span>
            <strong className="val-cyan">{activeLatency.toFixed(2)} ms</strong>
          </div>
          <div className="top-kpi">
            <span>{t.header.kpiEttr}</span>
            <strong className={activeEttr.goodputEttrPct >= 80 ? "val-emerald" : "val-crimson"}>
              {activeEttr.goodputEttrPct.toFixed(1)}%
            </strong>
          </div>
          <div className="top-kpi">
            <span>{t.header.kpiMfu}</span>
            <strong className="val-emerald">{parRes.mfuPct.toFixed(1)}%</strong>
          </div>
          <div className="top-kpi">
            <span>{t.header.kpiCostPerM}</span>
            <strong className="val-copper">${finOpsRes.costPerMillionTokensUsd.toFixed(3)}</strong>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className={`status-badge ${ettrReq.autoFailoverEnabled ? "protected" : "alert"}`}
            onClick={() =>
              setEttrReq((prev) => ({
                ...prev,
                autoFailoverEnabled: !prev.autoFailoverEnabled,
              }))
            }
          >
            <span className="status-dot" />
            {ettrReq.autoFailoverEnabled ? t.header.failoverProtected : t.header.stragglerAlert}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setLang((prev) => (prev === "en" ? "vi" : "en"))}
          >
            {t.header.langToggle}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setShowShortcuts((prev) => !prev)}
          >
            {t.header.shortcutsBtn}
          </button>
          <button
            type="button"
            className="btn-docs-launcher"
            data-testid="project-docs-launcher"
            onClick={() => setDocsOpen(true)}
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3 2.5H10.5L13 5V13.5H3V2.5Z"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M5.5 7.5H10.5M5.5 10.2H9.2"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
            </svg>
            <span>{t.header.docsBtn}</span>
          </button>
        </div>
      </header>

      {/* Main Persistent NOC War-Room 3-Column Topology Workbench */}
      <main
        className={`noc-workbench-grid ${leftCollapsed ? "left-min" : ""} ${
          rightCollapsed ? "right-min" : ""
        }`}
      >
        <Suspense fallback={<aside className="noc-left-rail" />}>
          <TopologyHierarchyRail
            t={t}
            collapsed={leftCollapsed}
            onToggleCollapse={() => setLeftCollapsed((p) => !p)}
            replay={replaySnap}
            selectedBladeId={selectedBladeId}
            selectedRackIndex={selectedRackIndex}
            selectedLinkId={selectedLinkId}
            onSelectBlade={(bladeId, rackIndex) => {
              setSelectedBladeId(bladeId);
              setSelectedRackIndex(rackIndex);
              setSelectedLinkId(null);
              setInspectorTab("chaos");
            }}
            onSelectRack={(rackIndex) => {
              setSelectedRackIndex(rackIndex);
              setSelectedLinkId(null);
            }}
            onSelectLink={(linkId) => {
              setSelectedLinkId(linkId);
              setInspectorTab("chaos");
            }}
          />
        </Suspense>

        {/* Center Column: Persistent Live 3D SuperPOD Stage + Bottom NCCL Flamegraph & Step Scrubber */}
        <div className="noc-center-column">
          <Suspense fallback={<div className="noc-stage-card stage-skeleton">Loading NVL72 SuperPOD 3D Hall...</div>}>
            <SuperPodFabric3D
              t={t}
              lang={lang}
              docsOpen={docsOpen}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              cameraPreset={cameraPreset}
              onSelectPreset={(preset) => {
                startTransition(() => {
                  setCameraPreset(preset);
                  setResetSignal((n) => n + 1);
                });
              }}
              resetSignal={resetSignal}
              lightingMode={lightingMode}
              onLightingModeChange={(mode) => {
                startTransition(() => {
                  setLightingMode(mode);
                });
              }}
              cutawayEnabled={cutawayEnabled}
              onToggleCutaway={() => {
                startTransition(() => {
                  setCutawayEnabled((prev) => {
                    const next = !prev;
                    setCameraPreset(next ? "BLADE-MACRO" : "SUPERPOD");
                    setResetSignal((n) => n + 1);
                    return next;
                  });
                });
              }}
              activeAlgo={activeAlgo}
              autoFailoverEnabled={ettrReq.autoFailoverEnabled}
              selectedBladeId={selectedBladeId}
              selectedRackIndex={selectedRackIndex}
              selectedLinkId={selectedLinkId}
              replay={replaySnap}
              activityPhase={activityPhase}
              autoCycleActivity={autoCycleActivity}
              onSelectActivityPhase={handleSelectActivityPhase}
              onToggleAutoCycle={() => setAutoCycleActivity((p) => !p)}
              onActivityPhaseAutoAdvance={handleActivityPhaseAutoAdvance}
              onPickHardware={handlePickHardware}
            />
          </Suspense>

          <Suspense fallback={<div className="noc-flamegraph-dock" />}>
            <NcclFlamegraphDock
              t={t}
              spans={flameSpans}
              replay={replaySnap}
              activeAlgo={activeAlgo}
              onSelectAlgo={(algo) => startTransition(() => setActiveAlgo(algo))}
              seed={replaySeed}
              onSeedChange={(seed) => startTransition(() => setReplaySeed(seed))}
              step={replayStep}
              onStepChange={setReplayStep}
              stepAutoPlay={stepAutoPlay}
              onToggleStepPlay={() => setStepAutoPlay((p) => !p)}
              selectedRackIndex={selectedRackIndex}
              onSelectRack={(r) => startTransition(() => setSelectedRackIndex(r))}
            />
          </Suspense>
        </div>

        {/* Right Collapsible Deep Inspector Drawer (Chaos / NCCL / Policy A/B / FinOps / Export) */}
        <Suspense fallback={<aside className="noc-right-rail" />}>
          <NocInspectorDrawer
            t={t}
            collapsed={rightCollapsed}
            onToggleCollapse={() => setRightCollapsed((p) => !p)}
            wideMode={rightWide}
            onToggleWideMode={() => setRightWide((p) => !p)}
            activeTab={inspectorTab}
            onTabChange={(tab) => startTransition(() => setInspectorTab(tab))}
            replay={replaySnap}
            selectedBladeId={selectedBladeId}
            selectedLinkId={selectedLinkId}
            onInjectBladeFault={handleInjectBladeFault}
            onToggleLinkFlap={handleToggleLinkFlap}
            onResetAllFaults={handleResetAllFaults}
            onFocusBladeMacro={() => {
              startTransition(() => {
                setCameraPreset("BLADE-MACRO");
                setResetSignal((n) => n + 1);
              });
            }}
            activeAlgo={activeAlgo}
            onSelectAlgo={(algo) => startTransition(() => setActiveAlgo(algo))}
            allReduceReq={allReduceReq}
            allReduceRes={allReduceRes}
            onAllReduceChange={(patch) =>
              startTransition(() => setAllReduceReq((prev) => ({ ...prev, ...patch })))
            }
            parReq={parReq}
            parRes={parRes}
            onParChange={(patch) =>
              startTransition(() => setParReq((prev) => ({ ...prev, ...patch })))
            }
            ettrReq={ettrReq}
            policyAbRes={policyAbRes}
            onEttrChange={(patch) =>
              startTransition(() => setEttrReq((prev) => ({ ...prev, ...patch })))
            }
            finOpsReq={finOpsReq}
            finOpsRes={finOpsRes}
            onFinOpsChange={(patch) =>
              startTransition(() =>
                setFinOpsParams((prev) => ({
                  targetTokensTrillions: patch.targetTokensTrillions ?? prev.targetTokensTrillions,
                  gpuHourlyRateUsd: patch.gpuHourlyRateUsd ?? prev.gpuHourlyRateUsd,
                  powerCostPerKwhUsd: patch.powerCostPerKwhUsd ?? prev.powerCostPerKwhUsd,
                  pue: patch.pue ?? prev.pue,
                }))
              )
            }
            clusterName={clusterName}
            onClusterNameChange={setClusterName}
            manifest={manifestRes}
          />
        </Suspense>
      </main>

      {showShortcuts && (
        <div
          className="shortcut-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t.shortcuts.title}
          onClick={() => setShowShortcuts(false)}
        >
          <div className="shortcut-modal" onClick={(e) => e.stopPropagation()}>
            <div className="control-row-head">
              <h2 className="insp-title">{t.shortcuts.title}</h2>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowShortcuts(false)}
              >
                {t.shortcuts.close}
              </button>
            </div>
            <div className="shortcut-list">
              <div className="shortcut-row"><span>{t.shortcuts.panelsDesc}</span><span className="kbd-chip">1 - 5</span></div>
              <div className="shortcut-row"><span>{t.shortcuts.spaceDesc}</span><span className="kbd-chip">Space</span></div>
              <div className="shortcut-row"><span>{t.shortcuts.cutawayDesc}</span><span className="kbd-chip">C</span></div>
              <div className="shortcut-row"><span>{t.shortcuts.thermalDesc}</span><span className="kbd-chip">T</span></div>
              <div className="shortcut-row"><span>{t.shortcuts.resetDesc}</span><span className="kbd-chip">R</span></div>
              <div className="shortcut-row"><span>{t.shortcuts.langDesc}</span><span className="kbd-chip">L</span></div>
              <div className="shortcut-row"><span>{t.shortcuts.legendDesc}</span><span className="kbd-chip">?</span></div>
              <div className="shortcut-row"><span>{t.shortcuts.escDesc}</span><span className="kbd-chip">Esc</span></div>
            </div>
          </div>
        </div>
      )}

      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            open={docsOpen}
            onClose={() => setDocsOpen(false)}
            lang={lang}
          />
        </Suspense>
      )}
    </div>
  );
}
