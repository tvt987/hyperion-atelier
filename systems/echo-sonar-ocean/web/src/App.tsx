import {
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  PROVINCE_CONFIGS,
  compareOceanProvinces,
  seabedDepthM,
  type OceanProvince,
  type SitePreset,
  type SpreadingMode,
} from "./engine/sonarAcoustics";
import {
  detectInitialApiMode,
  echoSonarClient,
  type RuntimeApiMode,
} from "./engine/apiClient";
import type {
  AbyssalSceneSyncState,
  CameraPreset,
  DeployedBeaconState,
  LightingVisualMode,
  StageClickMode,
  StageOverlaysState,
} from "./engine/abyssalSceneEngine";
import type { AbyssalActivityPhase } from "./engine/abyssalActivityDirector";
import type { GuidedTourStopId } from "./engine/abyssalGuidedTour";
import type { WorkbenchTabId } from "./components/AcousticsWorkbenchDrawer";
import { TRANSLATIONS, type Language } from "./i18n/translations";

const BathymetryCanvas3D = lazy(() => import("./components/BathymetryCanvas3D"));
const AcousticsWorkbenchDrawer = lazy(
  () => import("./components/AcousticsWorkbenchDrawer")
);
const ProjectDocsDrawer = lazy(() => import("./components/ProjectDocsDrawer"));

const INITIAL_BEACON: DeployedBeaconState = {
  worldX: -2.6,
  worldZ: 1.9,
  seabedDepthM: Math.round(seabedDepthM(-2.6 * (1200 / 26), 1.9 * (1200 / 26), "MARIANA_HYDROTHERMAL")),
  targetRangeKm: 18.0,
  targetDepthM: 1020,
};

export default function App() {
  const [lang, setLang] = useState<Language>("en");
  const [apiMode] = useState<RuntimeApiMode>(() => detectInitialApiMode());
  const [railOpen, setRailOpen] = useState(true);
  const [activeDrawerTab, setActiveDrawerTab] = useState<WorkbenchTabId | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showPrintReport, setShowPrintReport] = useState(false);
  const [showDocs, setShowDocs] = useState(false);

  // 3D Stage & Camera controls
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("TRENCH");
  const [cameraResetSignal, setCameraResetSignal] = useState(0);
  const [visualMode, setVisualMode] = useState<LightingVisualMode>("ABYSSAL_PELAGIC");
  const [clickMode, setClickMode] = useState<StageClickMode>("TARGET_BEACON");
  const [scanning, setScanning] = useState(true);
  const [missionProgress, setMissionProgress] = useState(0.32);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [activityPhase, setActivityPhase] = useState<AbyssalActivityPhase>("SUB_DIVE");
  const [autoCycleActivity, setAutoCycleActivity] = useState(true);
  const [tourActive, setTourActive] = useState(false);
  const [tourStopId, setTourStopId] = useState<GuidedTourStopId>("BENTHIC_LANDER");
  const [tourStopIndex, setTourStopIndex] = useState(0);
  const [audioEnabled, setAudioEnabled] = useState(false); // Strictly muted by default
  const [overlays, setOverlays] = useState<StageOverlaysState>({
    swathPaint: true,
    contours: true,
    sofarRays: true,
    shadowMask: false,
  });

  // Shared Oceanographic & AUV Multibeam Physics State
  const [sitePreset, setSitePreset] = useState<SitePreset>("MARIANA_HYDROTHERMAL");
  const [auvAltitudeM, setAuvAltitudeM] = useState(125);
  const [swathAngleDeg, setSwathAngleDeg] = useState(124);
  const [auvSpeedMs, setAuvSpeedMs] = useState(2.1);

  // Mackenzie (1981) + Munk (1974) + Snell RK4 SOFAR Controls
  const [province, setProvince] = useState<OceanProvince>("PACIFIC_TEMPERATE");
  const [sourceDepthM, setSourceDepthM] = useState(1020);
  const [fanHalfAngleDeg, setFanHalfAngleDeg] = useState(13);
  const [maxRangeKm, setMaxRangeKm] = useState(40);
  const [surfaceTempC, setSurfaceTempC] = useState(22.0);
  const [mixedLayerDepthM, setMixedLayerDepthM] = useState(85);

  // Deployed Acoustic Target Beacon (3D click placement)
  const [beacon, setBeacon] = useState<DeployedBeaconState>(INITIAL_BEACON);

  // Active Sonar Link Budget & Thorp (1967) Controls
  const [frequencyKhz, setFrequencyKhz] = useState(120);
  const [sourceLevelDb, setSourceLevelDb] = useState(224);
  const [targetStrengthDb, setTargetStrengthDb] = useState(-12);
  const [seaState, setSeaState] = useState(3);
  const [directivityIndexDb, setDirectivityIndexDb] = useState(22);
  const [detectionThresholdDb, setDetectionThresholdDb] = useState(12);
  const [targetRangeM, setTargetRangeM] = useState(520);
  const [spreadingMode, setSpreadingMode] = useState<SpreadingMode>("SPHERICAL");

  // Hydrographic Mission & Export Controls
  const [gridSize, setGridSize] = useState(24);
  const [extentM, setExtentM] = useState(1200);
  const [overlapPct, setOverlapPct] = useState(20);
  const [batteryKwh, setBatteryKwh] = useState(48);

  // Deferred high-frequency slider values so range drags maintain <16ms INP
  const deferredAuvAltitudeM = useDeferredValue(auvAltitudeM);
  const deferredSwathAngleDeg = useDeferredValue(swathAngleDeg);
  const deferredFrequencyKhz = useDeferredValue(frequencyKhz);
  const deferredAuvSpeedMs = useDeferredValue(auvSpeedMs);
  const deferredMissionProgress = useDeferredValue(missionProgress);

  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const t = TRANSLATIONS[lang];

  const handleSelectProvince = useCallback((next: OceanProvince) => {
    startTransition(() => {
      setProvince(next);
      const cfg = PROVINCE_CONFIGS[next];
      setSurfaceTempC(cfg.surfaceTempC);
      setMixedLayerDepthM(cfg.mixedLayerDepthM);
    });
  }, []);

  const handleSelectSitePreset = useCallback((next: SitePreset) => {
    startTransition(() => {
      setSitePreset(next);
    });
  }, []);

  const handleAuvAltitudeChange = useCallback((next: number) => {
    setAuvAltitudeM(next);
  }, []);

  const handleSwathAngleChange = useCallback((next: number) => {
    setSwathAngleDeg(next);
  }, []);

  const handleFrequencyChange = useCallback((next: number) => {
    setFrequencyKhz(next);
  }, []);

  const handleAuvSpeedChange = useCallback((next: number) => {
    setAuvSpeedMs(next);
  }, []);

  const handleTriggerShadowPreset = useCallback(() => {
    handleSelectProvince("EQUATORIAL_TRENCH");
    startTransition(() => {
      setSourceDepthM(170);
      setFanHalfAngleDeg(6);
      setMaxRangeKm(35);
      setOverlays((prev) => ({ ...prev, sofarRays: true, shadowMask: true }));
      setBeacon({
        worldX: -3.2,
        worldZ: -1.4,
        seabedDepthM: Math.round(seabedDepthM(-150, -65, sitePreset)),
        targetRangeKm: 14.0,
        targetDepthM: 300,
      });
      setSelectedAssetId("beacon");
    });
  }, [handleSelectProvince, sitePreset]);

  const handleTriggerSofarHitPreset = useCallback(() => {
    handleSelectProvince("PACIFIC_TEMPERATE");
    startTransition(() => {
      setSourceDepthM(1020);
      setFanHalfAngleDeg(12);
      setMaxRangeKm(40);
      setOverlays((prev) => ({ ...prev, sofarRays: true }));
      setBeacon({
        worldX: 1.6,
        worldZ: 2.1,
        seabedDepthM: Math.round(seabedDepthM(75, 95, sitePreset)),
        targetRangeKm: 18.0,
        targetDepthM: 1020,
      });
      setSelectedAssetId("beacon");
    });
  }, [handleSelectProvince, sitePreset]);

  const toggleOverlay = useCallback((key: keyof StageOverlaysState) => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const toggleDrawerTab = useCallback((tab: WorkbenchTabId) => {
    startTransition(() => {
      setActiveDrawerTab((prev) => (prev === tab ? null : tab));
    });
  }, []);

  const handleSelectActivityPhase = useCallback((next: AbyssalActivityPhase) => {
    startTransition(() => {
      setActivityPhase(next);
      setAutoCycleActivity(false);
    });
  }, []);

  const handleToggleTour = useCallback(() => {
    startTransition(() => {
      setTourActive((prev) => {
        const next = !prev;
        if (next) {
          setTourStopId("BENTHIC_LANDER");
          setTourStopIndex(0);
          setAutoCycleActivity(false);
        }
        return next;
      });
    });
  }, []);

  const handleTourStopChange = useCallback((stopId: GuidedTourStopId, idx: number) => {
    startTransition(() => {
      setTourStopId(stopId);
      setTourStopIndex(idx);
    });
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => !prev);
  }, []);

  // Studio keyboard shortcuts (ignores form controls)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      if (event.key === "1") {
        setActiveDrawerTab("sofar");
      } else if (event.key === "2") {
        setActiveDrawerTab("budget");
      } else if (event.key === "3") {
        setActiveDrawerTab("provinces");
      } else if (event.key === "4") {
        setActiveDrawerTab("export");
      } else if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        setScanning((prev) => !prev);
      } else if (event.key === "r" || event.key === "R") {
        setTourActive(false);
        setCameraPreset("TRENCH");
        setCameraResetSignal((n) => n + 1);
      } else if (event.key === "l" || event.key === "L") {
        setLang((prev) => (prev === "en" ? "vi" : "en"));
      } else if (event.key === "b" || event.key === "B") {
        setVisualMode((prev) =>
          prev === "ABYSSAL_PELAGIC" ? "SONAR_BACKSCATTER" : "ABYSSAL_PELAGIC"
        );
      } else if (event.key === "t" || event.key === "T") {
        handleToggleTour();
      } else if (event.key === "m" || event.key === "M") {
        setAudioEnabled((prev) => !prev);
      } else if (event.key === "?" || (event.key === "/" && event.shiftKey)) {
        event.preventDefault();
        setShowShortcuts((prev) => !prev);
      } else if (event.key === "Escape") {
        setShowShortcuts(false);
        setShowPrintReport(false);
        setShowDocs(false);
        setActiveDrawerTab(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleToggleTour]);

  // Deterministic bit-exact ocean-acoustics calculations (1:1 parity with FastAPI v4.0)
  const ssp = useMemo(
    () =>
      echoSonarClient.computeSoundSpeed({
        province,
        maxDepthM: 4000,
        depthStepM: 100,
        surfaceTempC,
        mixedLayerDepthM,
      }),
    [province, surfaceTempC, mixedLayerDepthM]
  );

  const munk = useMemo(
    () =>
      echoSonarClient.computeMunk({
        province,
        maxDepthM: 4000,
        depthStepM: 100,
      }),
    [province]
  );

  const rayTrace = useMemo(
    () =>
      echoSonarClient.traceRays({
        province,
        sourceDepthM,
        maxDepthM: 4000,
        maxRangeKm,
        fanHalfAngleDeg,
        numRays: 15,
        stepM: 100,
        surfaceTempC,
        mixedLayerDepthM,
      }),
    [province, sourceDepthM, maxRangeKm, fanHalfAngleDeg, surfaceTempC, mixedLayerDepthM]
  );

  const beaconEval = useMemo(
    () =>
      echoSonarClient.evaluateBeacon({
        province,
        sourceDepthM,
        targetRangeKm: beacon.targetRangeKm,
        targetDepthM: beacon.targetDepthM,
        maxDepthM: 4000,
        fanHalfAngleDeg,
        numRays: 15,
        frequencyKhz: 1.5, // Long-range SOFAR transponder frequency (1.5 kHz)
        sourceLevelDb,
        targetStrengthDb,
        seaState,
        directivityIndexDb,
        detectionThresholdDb,
        surfaceTempC,
        mixedLayerDepthM,
      }),
    [
      province,
      sourceDepthM,
      beacon.targetRangeKm,
      beacon.targetDepthM,
      fanHalfAngleDeg,
      sourceLevelDb,
      targetStrengthDb,
      seaState,
      directivityIndexDb,
      detectionThresholdDb,
      surfaceTempC,
      mixedLayerDepthM,
    ]
  );

  const auvResult = useMemo(
    () =>
      echoSonarClient.computeSwathAndBudget({
        sitePreset,
        frequencyKhz: deferredFrequencyKhz,
        sourceLevelDb,
        targetStrengthDb,
        seaState,
        directivityIndexDb,
        detectionThresholdDb,
        targetRangeM,
        spreadingMode,
        auvAltitudeM: deferredAuvAltitudeM,
        swathAngleDeg: deferredSwathAngleDeg,
        auvSpeedMs: deferredAuvSpeedMs,
        overlapPct,
        batteryKwh,
        localSoundSpeedMs: ssp.bottomSpeedMs,
      }),
    [
      sitePreset,
      deferredFrequencyKhz,
      sourceLevelDb,
      targetStrengthDb,
      seaState,
      directivityIndexDb,
      detectionThresholdDb,
      targetRangeM,
      spreadingMode,
      deferredAuvAltitudeM,
      deferredSwathAngleDeg,
      deferredAuvSpeedMs,
      overlapPct,
      batteryKwh,
      ssp.bottomSpeedMs,
    ]
  );

  const needsExportBundle = activeDrawerTab !== null || showPrintReport;
  const exportBundle = useMemo(
    () =>
      needsExportBundle
        ? echoSonarClient.exportBathymetry({
            sitePreset,
            gridSize,
            extentM,
            auvAltitudeM: deferredAuvAltitudeM,
            swathAngleDeg: deferredSwathAngleDeg,
            overlapPct,
          })
        : null,
    [
      needsExportBundle,
      sitePreset,
      gridSize,
      extentM,
      deferredAuvAltitudeM,
      deferredSwathAngleDeg,
      overlapPct,
    ]
  );

  const provinceRows = useMemo(
    () => compareOceanProvinces(sourceDepthM, fanHalfAngleDeg),
    [sourceDepthM, fanHalfAngleDeg]
  );

  const syncState: AbyssalSceneSyncState = useMemo(
    () => ({
      sitePreset,
      province,
      auvAltitudeM: deferredAuvAltitudeM,
      swathAngleDeg: deferredSwathAngleDeg,
      frequencyKhz: deferredFrequencyKhz,
      auvSpeedMs: deferredAuvSpeedMs,
      sourceDepthM,
      sofarAxisDepthM: ssp.sofarAxisDepthM,
      missionProgress: deferredMissionProgress,
      scanning,
      cameraPreset,
      cameraResetSignal,
      visualMode,
      clickMode,
      overlays,
      rayTrace,
      beacon,
      beaconEval,
      selectedAssetId,
      activityPhase,
      autoCycleActivity,
      tourActive,
      audioEnabled,
      lang,
    }),
    [
      sitePreset,
      province,
      deferredAuvAltitudeM,
      deferredSwathAngleDeg,
      deferredFrequencyKhz,
      deferredAuvSpeedMs,
      sourceDepthM,
      ssp.sofarAxisDepthM,
      deferredMissionProgress,
      scanning,
      cameraPreset,
      cameraResetSignal,
      visualMode,
      clickMode,
      overlays,
      rayTrace,
      beacon,
      beaconEval,
      selectedAssetId,
      activityPhase,
      autoCycleActivity,
      tourActive,
      audioEnabled,
      lang,
    ]
  );

  const activeTourCaption =
    tourStopId === "BENTHIC_LANDER"
      ? t.cinema.stopBenthicLander
      : tourStopId === "AUV_SWATH"
      ? t.cinema.stopAuvSwath
      : tourStopId === "MANTA_BIO"
      ? t.cinema.stopMantaBio
      : t.cinema.stopBlackSmokers;

  const activeActivityStatus = tourActive
    ? activeTourCaption
    : activityPhase === "SUB_DIVE"
    ? t.activity.statusSubDive
    : activityPhase === "MULTIBEAM_PING"
    ? t.activity.statusMultibeam
    : activityPhase === "BIO_CONTACT"
    ? t.activity.statusBioContact
    : t.activity.statusSeabedLock;

  const activeClickHint =
    clickMode === "TARGET_BEACON"
      ? t.stage.clickHintBeacon
      : clickMode === "SOFAR_SOURCE"
      ? t.stage.clickHintSource
      : t.stage.clickHintInspect;

  const beaconVerdictText =
    beaconEval.verdict === "SOFAR_DUCT_HIT"
      ? t.rail.verdictHit
      : beaconEval.verdict === "DIRECT_OR_BOUNCE_HIT"
      ? t.rail.verdictDirect
      : t.rail.verdictShadow;

  const beaconVerdictTone =
    beaconEval.verdict === "SOFAR_DUCT_HIT"
      ? "tone-teal"
      : beaconEval.verdict === "DIRECT_OR_BOUNCE_HIT"
      ? "tone-amber"
      : "tone-coral";

  return (
    <div className={`theater-shell mode-${visualMode.toLowerCase()}`}>
      {/* Single-Row Compact 50px Mission Command Masthead */}
      <header className="masthead-bar">
        <div className="masthead-left">
          <div className="sonar-emblem" aria-hidden="true">
            <svg viewBox="0 0 36 36" width="28" height="28">
              <circle cx="18" cy="18" r="15" fill="none" stroke="#22D3EE" strokeWidth="1.4" opacity="0.5" />
              <circle cx="18" cy="18" r="9.5" fill="none" stroke="#14B8A6" strokeWidth="1.4" opacity="0.8" />
              <circle cx="18" cy="18" r="4" fill="none" stroke="#F59E0B" strokeWidth="1.6" />
              <path d="M18 18 L30 9 A15 15 0 0 1 31 22 Z" fill="rgba(34, 211, 238, 0.34)" />
              <circle cx="18" cy="18" r="2.2" fill="#22D3EE" />
            </svg>
          </div>
          <h1 className="brand-title">{t.brandTitle}</h1>
          <span className="badge-pill mono">{t.badgeVersion}</span>
          <span className="runtime-pill mono" data-testid="api-mode-badge">
            {apiMode === "LIVE_API" ? t.runtimeLive : t.runtimeDeterministic}
          </span>
        </div>

        <div className="masthead-right">
          <div className="tele-ribbon mono">
            <span className="tele-item">
              <small>{t.masthead.depth}</small>
              <strong className="accent-cyan">
                {auvResult.swathGeometry.nadirSeabedDepthM.toFixed(0)}m
              </strong>
            </span>
            <span className="tele-item">
              <small>{t.masthead.sofar}</small>
              <strong className="accent-amber">{ssp.sofarAxisDepthM.toFixed(0)}m</strong>
            </span>
            <span className="tele-item">
              <small>{t.masthead.swath}</small>
              <strong className="accent-teal">
                {auvResult.swathGeometry.swathWidthM.toFixed(0)}m
              </strong>
            </span>
            <span className="tele-item">
              <small>{t.masthead.signalExcess}</small>
              <strong
                className={
                  auvResult.sonarBudget.signalExcessDb >= 0 ? "accent-teal" : "accent-coral"
                }
              >
                {auvResult.sonarBudget.signalExcessDb >= 0 ? "+" : ""}
                {auvResult.sonarBudget.signalExcessDb.toFixed(1)}dB
              </strong>
            </span>
          </div>

          <span
            className="fps-telemetry-pill mono"
            data-testid="fps-telemetry-pill"
            aria-label={t.shortcuts.fpsLabel}
          >
            <span className="fps-dot" />
            <span ref={fpsPillRef}>60 FPS | 1.6 ms</span>
          </span>

          <button
            type="button"
            data-testid="btn-visual-mode"
            className={`mode-switch-btn mono ${
              visualMode === "SONAR_BACKSCATTER" ? "active" : ""
            }`}
            onClick={() =>
              setVisualMode((prev) =>
                prev === "ABYSSAL_PELAGIC" ? "SONAR_BACKSCATTER" : "ABYSSAL_PELAGIC"
              )
            }
          >
            {visualMode === "ABYSSAL_PELAGIC"
              ? t.masthead.modePelagic
              : t.masthead.modeBackscatter}
          </button>

          <button
            type="button"
            data-testid="project-docs-launcher"
            className={`docs-launcher-btn mono ${showDocs ? "active" : ""}`}
            onClick={() => setShowDocs((v) => !v)}
            aria-expanded={showDocs}
          >
            <svg
              viewBox="0 0 16 16"
              width="13"
              height="13"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="M3 2.5h6.5L13 6v7.5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1Z" />
              <path d="M9.5 2.5V6H13" />
              <path d="M5 8.5h6M5 11.2h4.2" />
            </svg>
            <span>{t.masthead.docsLauncher}</span>
          </button>

          <button
            type="button"
            className={`icon-btn mono ${showShortcuts ? "active" : ""}`}
            onClick={() => setShowShortcuts((v) => !v)}
            aria-label={t.shortcuts.title}
          >
            ?
          </button>

          <div className="lang-switch" role="group" aria-label="Language">
            <button
              type="button"
              data-testid="btn-lang-en"
              className={`lang-btn ${lang === "en" ? "active" : ""}`}
              onClick={() => setLang("en")}
            >
              EN
            </button>
            <button
              type="button"
              data-testid="btn-lang-vi"
              className={`lang-btn ${lang === "vi" ? "active" : ""}`}
              onClick={() => setLang("vi")}
            >
              VI
            </button>
          </div>
        </div>
      </header>

      {/* Main Persistent A3 Mission Command Theater Body */}
      <div className="theater-workspace">
        {/* Left Collapsible Tactical Mission Rail (248px) */}
        <aside
          className={`left-tactical-rail ${railOpen ? "open" : "collapsed"}`}
          aria-label={t.rail.missionControl}
        >
          <div className="rail-inner">
            <div className="rail-head">
              <span className="rail-title mono">{t.rail.missionControl}</span>
              <button
                type="button"
                data-testid="btn-rail-toggle"
                className="rail-collapse-btn"
                onClick={() => setRailOpen(false)}
              >
                {t.rail.collapseRail}
              </button>
            </div>

            <div className="rail-block">
              <label className="rail-lbl" htmlFor="site-preset-select">
                {t.rail.siteLabel}
              </label>
              <select
                id="site-preset-select"
                data-testid="select-site-preset"
                className="dark-select"
                value={sitePreset}
                onChange={(e) => handleSelectSitePreset(e.target.value as SitePreset)}
              >
                <option value="MARIANA_HYDROTHERMAL">{t.sites.MARIANA_HYDROTHERMAL}</option>
                <option value="MID_ATLANTIC_RIDGE">{t.sites.MID_ATLANTIC_RIDGE}</option>
                <option value="SUBMARINE_CANYON">{t.sites.SUBMARINE_CANYON}</option>
              </select>
            </div>

            <div className="rail-block">
              <span className="rail-lbl">{t.rail.provinceLabel}</span>
              <div className="pill-grid-2">
                {(
                  [
                    "PACIFIC_TEMPERATE",
                    "NORTH_ATLANTIC_DEEP",
                    "EQUATORIAL_TRENCH",
                    "POLAR_ARCTIC_DUCT",
                  ] as const
                ).map((p) => (
                  <button
                    key={p}
                    type="button"
                    data-testid={`prov-${p}`}
                    className={`rail-pill ${province === p ? "active" : ""}`}
                    onClick={() => handleSelectProvince(p)}
                  >
                    {t.provincesShort[p]}
                  </button>
                ))}
              </div>
            </div>

            <div className="rail-block">
              <span className="rail-lbl">{t.rail.clickModeLabel}</span>
              <div className="pill-grid-3">
                {(
                  [
                    ["TARGET_BEACON", t.rail.modeBeacon],
                    ["SOFAR_SOURCE", t.rail.modeSource],
                    ["INSPECT", t.rail.modeInspect],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    data-testid={`click-mode-${mode}`}
                    className={`rail-pill ${clickMode === mode ? "active-amber" : ""}`}
                    onClick={() => setClickMode(mode)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rail-block">
              <span className="rail-lbl">{t.rail.overlaysLabel}</span>
              <div className="pill-grid-2">
                {(
                  [
                    ["swathPaint", t.rail.ovSwath],
                    ["contours", t.rail.ovContours],
                    ["sofarRays", t.rail.ovSofar],
                    ["shadowMask", t.rail.ovShadow],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    data-testid={`ov-${key}`}
                    aria-label={
                      key === "contours"
                        ? lang === "vi"
                          ? "Đường Đẳng Sâu Đáy Biển"
                          : "Bathymetric Isobaths"
                        : undefined
                    }
                    className={`rail-pill ${overlays[key] ? "active-teal" : ""}`}
                    onClick={() => toggleOverlay(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rail-block">
              <span className="rail-lbl">{t.rail.auvParamsLabel}</span>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.rail.altitude}</span>
                  <strong className="mono">{auvAltitudeM}m</strong>
                </div>
                <input
                  type="range"
                  min={40}
                  max={300}
                  step={5}
                  value={auvAltitudeM}
                  onChange={(e) => handleAuvAltitudeChange(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.rail.swathAngle}</span>
                  <strong className="mono">{swathAngleDeg} deg</strong>
                </div>
                <input
                  type="range"
                  min={60}
                  max={150}
                  step={2}
                  value={swathAngleDeg}
                  onChange={(e) => handleSwathAngleChange(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.rail.frequency}</span>
                  <strong className="mono">{frequencyKhz} kHz</strong>
                </div>
                <input
                  type="range"
                  min={12}
                  max={400}
                  step={4}
                  value={frequencyKhz}
                  onChange={(e) => handleFrequencyChange(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.rail.speed}</span>
                  <strong className="mono">{auvSpeedMs.toFixed(1)} m/s</strong>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={4.0}
                  step={0.1}
                  value={auvSpeedMs}
                  onChange={(e) => handleAuvSpeedChange(Number(e.target.value))}
                />
              </label>
            </div>

            <div className={`beacon-verdict-box ${beaconVerdictTone}`} data-testid="beacon-verdict-card">
              <div className="bv-top">
                <span className="bv-title">{t.rail.beaconTitle}</span>
                <div className="bv-presets">
                  <button
                    type="button"
                    data-testid="btn-preset-sofar-hit"
                    className="mini-preset-btn"
                    onClick={handleTriggerSofarHitPreset}
                  >
                    {t.rail.presetHit}
                  </button>
                  <button
                    type="button"
                    data-testid="btn-preset-shadow"
                    className="mini-preset-btn coral"
                    onClick={handleTriggerShadowPreset}
                  >
                    {t.rail.presetShadow}
                  </button>
                </div>
              </div>
              <div className="bv-verdict mono">{beaconVerdictText}</div>
              <div className="bv-stats mono">
                <span>R {beaconEval.targetRangeKm.toFixed(1)} km</span>
                <span>Z {beaconEval.targetDepthM.toFixed(0)}m</span>
                <span>
                  {t.rail.missLabel} {beaconEval.minRayMissM.toFixed(0)}m
                </span>
                <span>
                  {t.rail.arrivalLabel} {beaconEval.arrivalTimeS.toFixed(1)}s
                </span>
              </div>
            </div>
          </div>
        </aside>

        {/* Center Persistent Full-Bleed 3D Abyssal Stage (NEVER unmounts!) */}
        <main className="stage-viewport-main">
          {!railOpen && (
            <button
              type="button"
              data-testid="btn-rail-expand"
              className="floating-rail-expand mono"
              onClick={() => setRailOpen(true)}
            >
              {t.rail.expandRail}
            </button>
          )}

          <Suspense
            fallback={
              <div className="canvas-loading mono">
                INITIALIZING MARIANA ABYSSAL BATHYMETRY &amp; SOFAR SHADERS...
              </div>
            }
          >
            <BathymetryCanvas3D
              syncState={syncState}
              fpsPillRef={fpsPillRef}
              onDeployBeacon={setBeacon}
              onRelocateSourceDepth={setSourceDepthM}
              onSelectAsset={setSelectedAssetId}
              onMissionProgressTick={setMissionProgress}
              onActivityPhaseChange={setActivityPhase}
              onTourStopChange={handleTourStopChange}
              onTourActiveChange={setTourActive}
              t={t}
            />
          </Suspense>

          {/* High-Contrast Top-Left Frosted Stage HUD Pill */}
          <div
            className={`stage-hud-top ${!railOpen ? "shifted-right" : ""}`}
            data-testid="stage-hud-pill"
          >
            <span className="hud-mode-tag mono">
              {visualMode === "ABYSSAL_PELAGIC"
                ? t.masthead.modePelagic.toUpperCase()
                : t.masthead.modeBackscatter.toUpperCase()}
              {" | "}
              {t.provincesShort[province].toUpperCase()}
            </span>
            <span className="hud-hint">{activeClickHint}</span>
          </div>

          {/* Wave 18+19E Interactive 4-Phase Activity Director, 4-Stop Guided Tour & Sonar Foley Toolbar */}
          <section
            className="living-activity-bar"
            role="region"
            aria-label={t.activity.groupLabel}
            data-testid="living-activity-bar"
          >
            <div className="activity-pill-row" role="group" aria-label={t.activity.groupLabel}>
              {(
                [
                  ["SUB_DIVE", t.activity.phaseSubDive],
                  ["MULTIBEAM_PING", t.activity.phaseMultibeam],
                  ["BIO_CONTACT", t.activity.phaseBioContact],
                  ["SEABED_LOCK", t.activity.phaseSeabedLock],
                ] as const
              ).map(([phaseId, label]) => (
                <button
                  key={phaseId}
                  type="button"
                  data-testid={`activity-phase-${phaseId}`}
                  aria-pressed={activityPhase === phaseId}
                  className={`activity-pill-btn mono ${
                    activityPhase === phaseId ? `active phase-${phaseId.toLowerCase()}` : ""
                  }`}
                  onClick={() => handleSelectActivityPhase(phaseId)}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                data-testid="activity-auto-toggle"
                aria-pressed={autoCycleActivity}
                className={`activity-auto-btn mono ${autoCycleActivity ? "active" : ""}`}
                onClick={() => setAutoCycleActivity((v) => !v)}
              >
                <span className="auto-dot" aria-hidden="true" />
                {t.activity.autoCycle}
              </button>
            </div>
            <div className="activity-toolbar-footer">
              <div className="activity-status-line" data-testid="activity-status-line">
                <span
                  className={`activity-status-dot ${
                    tourActive ? "phase-tour" : `phase-${activityPhase.toLowerCase()}`
                  }`}
                  aria-hidden="true"
                />
                <span>{activeActivityStatus}</span>
              </div>
              <div className="stage-utility-pills">
                <button
                  type="button"
                  data-testid="btn-guided-tour"
                  aria-pressed={tourActive}
                  aria-label={t.cinema.tourAria}
                  className={`stage-tool-btn mono ${tourActive ? "active-tour" : ""}`}
                  onClick={handleToggleTour}
                >
                  <svg
                    viewBox="0 0 16 16"
                    width="12"
                    height="12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                  >
                    <circle cx="8" cy="8" r="5.5" />
                    <path d="M6.8 5.6 10.6 8 6.8 10.4Z" fill="currentColor" stroke="none" />
                  </svg>
                  <span>
                    {tourActive ? `${t.cinema.tourPill} ${tourStopIndex + 1}/4` : t.cinema.tourPill}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="btn-sonar-audio"
                  aria-pressed={audioEnabled}
                  aria-label={t.cinema.soundAria}
                  className={`stage-tool-btn mono ${audioEnabled ? "active-sound" : ""}`}
                  onClick={handleToggleAudio}
                >
                  <svg
                    viewBox="0 0 16 16"
                    width="12"
                    height="12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                  >
                    <path d="M2.5 6.2h2.8L8.6 3.5v9L5.3 9.8H2.5Z" />
                    {audioEnabled ? (
                      <>
                        <path d="M11 5.6a3.4 3.4 0 0 1 0 4.8" />
                        <path d="M12.9 3.9a5.8 5.8 0 0 1 0 8.2" />
                      </>
                    ) : (
                      <path d="M11 6l3 4M14 6l-3 4" />
                    )}
                  </svg>
                  <span>{audioEnabled ? t.cinema.soundOn : t.cinema.soundOff}</span>
                </button>
              </div>
            </div>
          </section>

          {/* Compact Bottom-Left Legend Strip (zero overlap!) */}
          <div className="stage-hud-legend" aria-hidden="true">
            <span className="lg-item">
              <i className="sw sw-basalt" />
              {t.stage.legendTrench}
            </span>
            <span className="lg-item">
              <i className="sw sw-vent" />
              {t.stage.legendVent}
            </span>
            <span className="lg-item">
              <i className="sw sw-cyan" />
              {t.stage.legendSwath}
            </span>
            <span className="lg-item">
              <i className="sw sw-amber" />
              {t.stage.legendSofar}
            </span>
            <span className="lg-item">
              <i className="sw sw-teal" />
              {t.stage.legendBeacon}
            </span>
          </div>

          {/* Right Slide-Over Physics Workbench Drawer (1 consolidated lazy chunk) */}
          {activeDrawerTab !== null && exportBundle !== null && (
            <Suspense
              fallback={
                <aside className="workbench-drawer loading-drawer mono">
                  LOADING ACOUSTICS WORKBENCH...
                </aside>
              }
            >
              <AcousticsWorkbenchDrawer
                activeTab={activeDrawerTab}
                onSelectTab={setActiveDrawerTab}
                onClose={() => setActiveDrawerTab(null)}
                province={province}
                onSelectProvince={handleSelectProvince}
                sourceDepthM={sourceDepthM}
                setSourceDepthM={setSourceDepthM}
                fanHalfAngleDeg={fanHalfAngleDeg}
                setFanHalfAngleDeg={setFanHalfAngleDeg}
                maxRangeKm={maxRangeKm}
                setMaxRangeKm={setMaxRangeKm}
                surfaceTempC={surfaceTempC}
                setSurfaceTempC={setSurfaceTempC}
                mixedLayerDepthM={mixedLayerDepthM}
                setMixedLayerDepthM={setMixedLayerDepthM}
                frequencyKhz={frequencyKhz}
                setFrequencyKhz={setFrequencyKhz}
                sourceLevelDb={sourceLevelDb}
                setSourceLevelDb={setSourceLevelDb}
                targetStrengthDb={targetStrengthDb}
                setTargetStrengthDb={setTargetStrengthDb}
                seaState={seaState}
                setSeaState={setSeaState}
                directivityIndexDb={directivityIndexDb}
                setDirectivityIndexDb={setDirectivityIndexDb}
                detectionThresholdDb={detectionThresholdDb}
                setDetectionThresholdDb={setDetectionThresholdDb}
                targetRangeM={targetRangeM}
                setTargetRangeM={setTargetRangeM}
                spreadingMode={spreadingMode}
                setSpreadingMode={setSpreadingMode}
                gridSize={gridSize}
                setGridSize={setGridSize}
                extentM={extentM}
                setExtentM={setExtentM}
                overlapPct={overlapPct}
                setOverlapPct={setOverlapPct}
                batteryKwh={batteryKwh}
                setBatteryKwh={setBatteryKwh}
                ssp={ssp}
                munk={munk}
                rayTrace={rayTrace}
                auvResult={auvResult}
                bundle={exportBundle}
                provinceRows={provinceRows}
                beacon={beacon}
                beaconEval={beaconEval}
                onTriggerShadowPreset={handleTriggerShadowPreset}
                onOpenPrintReport={() => setShowPrintReport(true)}
                t={t}
              />
            </Suspense>
          )}
        </main>

        {/* Right Slim 44px Vertical Physics Lab Launcher Rail */}
        <nav className="right-lab-strip" aria-label="Physics Workbench Tabs">
          {(
            [
              ["sofar", t.drawer.tabSofar],
              ["budget", t.drawer.tabBudget],
              ["provinces", t.drawer.tabProvinces],
              ["export", t.drawer.tabExport],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              data-testid={`btn-lab-${id}`}
              className={`lab-strip-btn mono ${activeDrawerTab === id ? "active" : ""}`}
              onClick={() => toggleDrawerTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>

      {/* Bottom 52px Survey Mission Scrubber & Camera Dock */}
      <footer className="mission-dock">
        <div className="dock-cameras" role="group" aria-label="Camera Presets">
          {(
            [
              ["TRENCH", t.cameras.trench],
              ["AUV_CHASE", t.cameras.auvChase],
              ["CHIMNEY_MACRO", t.cameras.chimney],
              ["SOFAR_PROFILE", t.cameras.sofarProfile],
            ] as const
          ).map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              data-testid={`cam-${preset}`}
              className={`dock-btn ${!tourActive && cameraPreset === preset ? "active" : ""}`}
              onClick={() => {
                setTourActive(false);
                setCameraPreset(preset);
              }}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            data-testid="cam-reset"
            className="dock-btn"
            onClick={() => {
              setTourActive(false);
              setCameraPreset("TRENCH");
              setCameraResetSignal((n) => n + 1);
            }}
          >
            {t.cameras.reset}
          </button>
        </div>

        <div className="dock-scrubber">
          <button
            type="button"
            data-testid="btn-toggle-scan"
            className={`dock-btn amber ${scanning ? "active-amber" : ""}`}
            onClick={() => setScanning((v) => !v)}
          >
            {scanning ? t.cameras.pause : t.cameras.resume}
          </button>
          <span className="scrubber-lbl mono">{t.dock.surveyScrubber}</span>
          <input
            type="range"
            aria-label={t.dock.surveyScrubber}
            data-testid="mission-scrubber"
            min={0}
            max={100}
            step={1}
            value={Math.round(missionProgress * 100)}
            onChange={(e) => {
              const nextVal = Number(e.target.value) / 100;
              setScanning(false);
              setMissionProgress(nextVal);
            }}
          />
          <span className="scrubber-pct mono">{Math.round(missionProgress * 100)}%</span>
        </div>

        <div className="dock-right mono">
          <span className="dock-metric">
            <small>{t.dock.coverage}</small>
            <strong>{auvResult.swathGeometry.areaCoverageRateKm2Hr.toFixed(2)} km2/h</strong>
          </span>
          <span className="dock-metric">
            <small>{t.dock.pingRate}</small>
            <strong>{auvResult.swathGeometry.maxPingRateHz.toFixed(2)} Hz</strong>
          </span>
          <span className="dock-metric">
            <small>{t.dock.endurance}</small>
            <strong>{auvResult.swathGeometry.enduranceHours.toFixed(1)} h</strong>
          </span>
          <button
            type="button"
            data-testid="btn-dock-workbench"
            className={`dock-btn cyan ${activeDrawerTab ? "active" : ""}`}
            onClick={() => setActiveDrawerTab((prev) => (prev ? null : "sofar"))}
          >
            {activeDrawerTab ? t.dock.closeWorkbench : t.dock.openWorkbench}
          </button>
          <button
            type="button"
            data-testid="btn-dock-print"
            className="dock-btn"
            onClick={() => setShowPrintReport(true)}
          >
            {t.dock.printReport}
          </button>
        </div>
      </footer>

      {/* Shortcuts Dialog */}
      {showShortcuts && (
        <aside
          className="shortcut-legend-pill"
          role="dialog"
          aria-label={t.shortcuts.title}
          data-testid="shortcut-legend"
        >
          <div className="shortcut-legend-head">
            <span>{t.shortcuts.title}</span>
            <button
              type="button"
              className="shortcut-close-btn"
              onClick={() => setShowShortcuts(false)}
              aria-label={t.shortcuts.close}
            >
              ESC
            </button>
          </div>
          <div className="shortcut-legend-grid">
            <div className="shortcut-item"><kbd>1-4</kbd><span>{t.shortcuts.tabs}</span></div>
            <div className="shortcut-item"><kbd>Space</kbd><span>{t.shortcuts.playPause}</span></div>
            <div className="shortcut-item"><kbd>R</kbd><span>{t.shortcuts.resetCam}</span></div>
            <div className="shortcut-item"><kbd>T</kbd><span>{t.shortcuts.guidedTour}</span></div>
            <div className="shortcut-item"><kbd>M</kbd><span>{t.shortcuts.toggleAudio}</span></div>
            <div className="shortcut-item"><kbd>B</kbd><span>{t.shortcuts.lighting}</span></div>
            <div className="shortcut-item"><kbd>L</kbd><span>{t.shortcuts.language}</span></div>
            <div className="shortcut-item"><kbd>?</kbd><span>{t.shortcuts.toggleLegend}</span></div>
          </div>
        </aside>
      )}

      {/* Branded A4 Hydrographic Survey Report Print Modal */}
      {showPrintReport && exportBundle !== null && (
        <div className="print-modal-backdrop" role="dialog" aria-label={t.report.title}>
          <div className="print-a4-sheet">
            <div className="print-toolbar no-print">
              <button
                type="button"
                className="exp-btn primary"
                onClick={() => window.print()}
              >
                {t.report.triggerPrint}
              </button>
              <button
                type="button"
                className="exp-btn ghost"
                onClick={() => setShowPrintReport(false)}
              >
                {t.report.closePrint}
              </button>
            </div>
            <header className="a4-header">
              <h2>{t.report.title}</h2>
              <p className="mono">{t.report.subtitle}</p>
            </header>
            <section className="a4-section">
              <h3>{t.report.secSite}</h3>
              <div className="a4-grid mono">
                <div>Site: {t.sites[sitePreset]}</div>
                <div>Nadir Depth: {auvResult.swathGeometry.nadirSeabedDepthM.toFixed(1)} m</div>
                <div>AUV Altitude H: {auvAltitudeM} m</div>
                <div>Swath Width W: {auvResult.swathGeometry.swathWidthM.toFixed(1)} m ({swathAngleDeg} deg)</div>
                <div>Coverage Rate: {auvResult.swathGeometry.areaCoverageRateKm2Hr.toFixed(2)} km2/h</div>
                <div>Endurance: {auvResult.swathGeometry.enduranceHours.toFixed(1)} h ({batteryKwh} kWh)</div>
              </div>
            </section>
            <section className="a4-section">
              <h3>{t.report.secSofar}</h3>
              <div className="a4-grid mono">
                <div>Province: {t.provincesFull[province]}</div>
                <div>SOFAR Axis: {ssp.sofarAxisDepthM.toFixed(0)} m ({ssp.sofarMinSpeedMs.toFixed(2)} m/s)</div>
                <div>Munk (1974) RMS Delta: {munk.rmsDeltaMs.toFixed(2)} m/s</div>
                <div>RK4 Snell Drift: {rayTrace.maxSnellInvariantDrift.toExponential(2)}</div>
                <div>SOFAR Trapped Ratio: {(rayTrace.sofarTrappedRatio * 100).toFixed(1)}%</div>
                <div>Shadow Zone: {rayTrace.shadowZone.detected ? `${(rayTrace.shadowZone.shadowFraction * 100).toFixed(1)}%` : "None"}</div>
              </div>
            </section>
            <section className="a4-section">
              <h3>{t.report.secBudget}</h3>
              <div className="a4-grid mono">
                <div>Carrier Freq: {frequencyKhz} kHz (Thorp {auvResult.sonarBudget.absorptionDbPerKm.toFixed(2)} dB/km)</div>
                <div>Source Level SL: {sourceLevelDb} dB | TS: {targetStrengthDb} dB</div>
                <div>Ambient Noise NL: {auvResult.sonarBudget.ambientNoiseLevelDb.toFixed(1)} dB | DI: {directivityIndexDb} dB</div>
                <div>SNR: {auvResult.sonarBudget.snrDb.toFixed(2)} dB | SE: {auvResult.sonarBudget.signalExcessDb.toFixed(2)} dB</div>
                <div>Max Detection Range: {auvResult.sonarBudget.maxDetectionRangeM.toFixed(1)} m</div>
                <div>CRS / Soundings: {exportBundle.geotiffMetadata.crsEpsg} ({exportBundle.stats.soundingCount} pts)</div>
              </div>
            </section>
            <section className="a4-section">
              <h3>{t.report.secBeacon}</h3>
              <div className="a4-grid mono">
                <div>Verdict: {beaconVerdictText}</div>
                <div>Beacon Coords: R={beaconEval.targetRangeKm.toFixed(1)} km, Z={beaconEval.targetDepthM.toFixed(0)} m</div>
                <div>Closest Ray Miss: {beaconEval.minRayMissM.toFixed(1)} m ({beaconEval.closestRayClass})</div>
                <div>Arrival Time: {beaconEval.arrivalTimeS.toFixed(3)} s | SE: {beaconEval.signalExcessDb.toFixed(2)} dB</div>
              </div>
            </section>
          </div>
        </div>
      )}
      {/* Lazy-Loaded Wave 18 Engineering Dossier & Interactive Docs Reader */}
      {showDocs && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer lang={lang} onClose={() => setShowDocs(false)} />
        </Suspense>
      )}
    </div>
  );
}
