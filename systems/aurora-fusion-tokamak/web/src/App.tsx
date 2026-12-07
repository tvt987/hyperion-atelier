import React, {
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  REACTOR_PRESETS,
  mitigateDisruption,
  simulatePlasma,
  type MitigationMode,
  type PlasmaSimulationParams,
  type ReactorPresetId,
} from "./engine/tokamakPhysics";
import { TRANSLATIONS, type Locale } from "./i18n/translations";
import {
  TOKAMAK_ACTIVITY_PHASES,
  getPhaseSpec,
  type TokamakActivityPhaseId,
} from "./engines/tokamakActivityDirector";
import { TokamakAudioFoley } from "./engines/tokamakAudioFoley";
import type { TokamakTourStopId } from "./engines/tokamakGuidedTour";
import type {
  CameraPreset,
  HallLightingPreset,
  PickableComponentId,
  VisualPhysicsMode,
} from "./components/TokamakScene3D";
import type { DeepModuleId } from "./components/DeepWorkbench";
import { PoloidalFluxSvg } from "./components/PoloidalFluxSvg";

const TokamakScene3D = lazy(() => import("./components/TokamakScene3D"));
const DeepWorkbench = lazy(() => import("./components/DeepWorkbench"));
let projectDocsPromise: Promise<typeof import("./components/ProjectDocsDrawer")> | null = null;
const loadProjectDocs = () => {
  if (!projectDocsPromise) {
    projectDocsPromise = import("./components/ProjectDocsDrawer");
  }
  return projectDocsPromise;
};
const ProjectDocsDrawer = lazy(loadProjectDocs);

const PRESET_ORDER: readonly ReactorPresetId[] = [
  "ITER_Q10",
  "SPARC_HF",
  "JET_DTE2",
  "DEMO_IGNITION",
  "ITER_MHD_FAULT",
];

const CAMERA_ORDER: readonly CameraPreset[] = ["HERO", "POLOIDAL", "DIVERTOR", "NBI_TOP"];
const LIGHTING_ORDER: readonly HallLightingPreset[] = [
  "CADARACHE_BURN",
  "HALL_INSPECTION",
  "CRYO_QUENCH",
];
const VISUAL_MODE_ORDER: readonly VisualPhysicsMode[] = [
  "BURN",
  "FLUX_SURFACES",
  "ELM_INSTABILITY",
  "MGI_QUENCH",
];
const QUICK_MODES: readonly MitigationMode[] = [
  "NONE",
  "MAGNETIC_FEEDBACK",
  "MGI_SHATTERED_PELLET",
  "HYBRID_AI_MGI",
];

function formatSciShort(val: number): string {
  const exp = Math.floor(Math.log10(Math.max(1e-30, val)));
  const mant = val / Math.pow(10, exp);
  return `${mant.toFixed(2)}e${exp}`;
}

export const App: React.FC = () => {
  const [locale, setLocale] = useState<Locale>("en");
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("HERO");
  const [visualMode, setVisualMode] = useState<VisualPhysicsMode>("BURN");
  const [lightingPreset, setLightingPreset] = useState<HallLightingPreset>("CADARACHE_BURN");
  const [cryostatCutaway, setCryostatCutaway] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [resetCameraToken, setResetCameraToken] = useState<number>(0);
  const [zoomStepToken, setZoomStepToken] = useState<number>(0);
  const [zoomStepDir, setZoomStepDir] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);
  const [deepModule, setDeepModule] = useState<DeepModuleId>("lawson");
  const [deepDrawerOpen, setDeepDrawerOpen] = useState<boolean>(false);
  const [deepChunkArmed, setDeepChunkArmed] = useState<boolean>(false);
  const [activityPhase, setActivityPhase] = useState<TokamakActivityPhaseId>("coil_charge");
  const [autoCycle, setAutoCycle] = useState<boolean>(true);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourStopId, setTourStopId] = useState<TokamakTourStopId>("rh_boom");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [soundUnavailable, setSoundUnavailable] = useState<boolean>(false);
  const [lastPickNote, setLastPickNote] = useState<string>("Cadarache Sector 270 Active");

  const fpsRef = useRef<HTMLSpanElement | null>(null);
  const computeBadgeRef = useRef<HTMLSpanElement | null>(null);
  const deepSentinelRef = useRef<HTMLDivElement | null>(null);
  const audioFoleyRef = useRef<TokamakAudioFoley | null>(null);

  const [params, setParams] = useState<PlasmaSimulationParams>(() => ({
    ...REACTOR_PRESETS.ITER_Q10.params,
  }));
  const [mgiNeonKpaM3, setMgiNeonKpaM3] = useState<number>(4.5);
  const [saddleCoilCurrentKa, setSaddleCoilCurrentKa] = useState<number>(48.0);
  const [responseLatencyMs, setResponseLatencyMs] = useState<number>(8.5);

  // Dispose procedural Web Audio foley cleanly on unmount
  useEffect(() => {
    return () => {
      audioFoleyRef.current?.dispose();
      audioFoleyRef.current = null;
    };
  }, []);

  // Belt-and-suspenders silence when Docs modal opens or simulation pauses
  useEffect(() => {
    audioFoleyRef.current?.setExternalPaused(docsOpen || !isPlaying);
  }, [docsOpen, isPlaying]);

  const handleToggleSound = useCallback(() => {
    if (!audioFoleyRef.current) {
      audioFoleyRef.current = new TokamakAudioFoley();
    }
    const next = !soundEnabled;
    const active = audioFoleyRef.current.setEnabled(next);
    if (next && !active && audioFoleyRef.current.status === "unavailable") {
      setSoundUnavailable(true);
      setSoundEnabled(false);
      return;
    }
    setSoundUnavailable(false);
    setSoundEnabled(active);
    setLastPickNote(active ? "Web Audio Fusion Foley: ON" : "Web Audio Fusion Foley: OFF");
  }, [soundEnabled]);

  const handleToggleTour = useCallback(() => {
    setTourActive((prev) => {
      const next = !prev;
      if (next) {
        setCryostatCutaway(true);
        setIsPlaying(true);
        setLastPickNote("Guided Cinematic Tour: RH Boom -> Pellet & NBI -> TF D-Coils -> Full Hall");
      } else {
        setLastPickNote("Guided Tour Paused · Manual Orbit Active");
      }
      return next;
    });
  }, []);

  const handleResetCamera = useCallback(() => {
    setTourActive(false);
    setCameraPreset("HERO");
    setCryostatCutaway(true);
    setResetCameraToken((n) => n + 1);
  }, []);

  // Arm single lazy workbench-deep chunk cleanly when scrolled near below-the-fold (keeps T=0 <= 4 chunks!)
  useEffect(() => {
    if (deepChunkArmed) return;
    const node = deepSentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setDeepChunkArmed(true);
          obs.disconnect();
        }
      },
      { rootMargin: "0px" },
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [deepChunkArmed]);

  // Warm lazy ProjectDocsDrawer chunk after initial T=0 paint so opening Docs is <16ms instant
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProjectDocs();
    }, 1100);
    return () => window.clearTimeout(timer);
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
        setDeepDrawerOpen(false);
        setDocsOpen(false);
        return;
      }
      if (docsOpen) {
        return;
      }
      if (e.key === "?" || (e.key === "/" && e.shiftKey)) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
        setTourActive(false);
        setCameraPreset(CAMERA_ORDER[Number(e.key) - 1]);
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
      if (e.key === "t" || e.key === "T") {
        handleToggleTour();
        return;
      }
      if (e.key === "m" || e.key === "M") {
        handleToggleSound();
        return;
      }
      if (e.key === "l" || e.key === "L") {
        setLocale((prev) => (prev === "en" ? "vi" : "en"));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleResetCamera, handleToggleTour, handleToggleSound, docsOpen]);

  const t = TRANSLATIONS[locale];
  // Wave 19A: useDeferredValue decouples heavy secondary charts/IMAS analytics from 60 FPS slider drags
  const deferredParams = useDeferredValue(params);
  const simResult = useMemo(() => simulatePlasma(params), [params]);
  const deferredSimResult = useMemo(() => simulatePlasma(deferredParams), [deferredParams]);

  const mitigationResult = useMemo(
    () =>
      mitigateDisruption({
        plasma: deferredParams,
        mgiNeonKpaM3,
        saddleCoilCurrentKa,
        responseLatencyMs,
      }),
    [deferredParams, mgiNeonKpaM3, saddleCoilCurrentKa, responseLatencyMs],
  );

  const handleSelectPreset = (id: ReactorPresetId) => {
    startTransition(() => {
      setParams({ ...REACTOR_PRESETS[id].params });
      if (id === "ITER_MHD_FAULT") {
        setVisualMode("ELM_INSTABILITY");
        setLightingPreset("CADARACHE_BURN");
        setLastPickNote("2/1 Helical Kink & Greenwald Fault Injected");
      } else {
        setVisualMode("BURN");
        setLastPickNote(`Loaded ${REACTOR_PRESETS[id].shortName} Equilibrium`);
      }
    });
  };

  const handleUpdateParams = useCallback((patch: Partial<PlasmaSimulationParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectActivityPhase = useCallback((phaseId: TokamakActivityPhaseId) => {
    const spec = getPhaseSpec(phaseId);
    setActivityPhase(phaseId);
    setAutoCycle(false);
    startTransition(() => {
      setParams((prev) => ({ ...prev, ...spec.recommendedPatch }));
      setVisualMode(spec.visualModeHint);
      setLightingPreset((prev) => (prev === "CRYO_QUENCH" ? "CADARACHE_BURN" : prev));
      setLastPickNote(spec.consoleTagEn);
    });
  }, []);

  const handleInjectFault = useCallback(() => {
    setParams({ ...REACTOR_PRESETS.ITER_MHD_FAULT.params });
    setVisualMode("ELM_INSTABILITY");
    setLightingPreset("CADARACHE_BURN");
    setLastPickNote("3D Core Click: m/n=2/1 Kink Instability Active");
  }, []);

  const handleEngageHybrid = useCallback(() => {
    setSaddleCoilCurrentKa(60);
    setMgiNeonKpaM3(6.5);
    setResponseLatencyMs(7.5);
    setParams((prev) => ({ ...prev, mitigationMode: "HYBRID_AI_MGI" }));
    setVisualMode("MGI_QUENCH");
    setLightingPreset("CRYO_QUENCH");
    setLastPickNote("Neon MGI/SPI Fired: Radiative Quench Engaged");
  }, []);

  const handlePick3D = useCallback(
    (id: PickableComponentId) => {
      if (id === "plasma") {
        handleInjectFault();
      } else if (id === "mgi_valve") {
        handleEngageHybrid();
      } else if (id === "divertor") {
        setCameraPreset("DIVERTOR");
        setLastPickNote("Inspecting 54x Tungsten Divertor Cassettes");
      } else if (id === "nbi_port") {
        setParams((prev) => ({
          ...prev,
          preset: null,
          auxHeatingMw: Math.min(120, Math.round(prev.auxHeatingMw + 15)),
        }));
        setLastPickNote("NBI Port Pulse: +15 MW 1 MeV D0 Boost");
      } else if (id === "tf_coils") {
        setVisualMode("FLUX_SURFACES");
        setLastPickNote("18x Nb3Sn TF Coils: Helical Flux Mode");
      }
    },
    [handleInjectFault, handleEngageHybrid],
  );

  const handleOpenDeepLab = (mod?: DeepModuleId) => {
    if (mod) setDeepModule(mod);
    setDeepChunkArmed(true);
    setDeepDrawerOpen((prev) => (mod ? true : !prev));
    setLastPickNote(`Workbench Module: ${(mod ?? deepModule).toUpperCase()}`);
  };

  const regimeBadgeClass =
    simResult.ignitionRegime === "IGNITION" || simResult.ignitionRegime === "BURNING_PLASMA"
      ? "status-burning"
      : simResult.ignitionRegime === "HIGH_GAIN" || simResult.ignitionRegime === "BREAKEVEN"
        ? "status-cyan"
        : "status-muted";

  const stabilityBadgeClass =
    simResult.mhdStabilityStatus === "DISRUPTION_IMMINENT"
      ? "status-danger"
      : simResult.mhdStabilityStatus === "WARNING"
        ? "status-orange"
        : simResult.mhdStabilityStatus === "MARGINAL"
          ? "status-violet"
          : "status-cyan";

  const lightingLabel =
    lightingPreset === "HALL_INSPECTION"
      ? t.lighting.inspection
      : lightingPreset === "CRYO_QUENCH"
        ? t.lighting.cryoQuench
        : t.lighting.burn;

  const camLabel = tourActive
    ? `${t.stageTools.tourOff}: ${t.stageTools.tourStops[tourStopId]}`
    : cameraPreset === "POLOIDAL"
      ? t.camera.poloidal
      : cameraPreset === "DIVERTOR"
        ? t.camera.divertor
        : cameraPreset === "NBI_TOP"
          ? t.camera.nbiTop
          : t.camera.hero;

  const visualModeLabel =
    visualMode === "FLUX_SURFACES"
      ? t.visualModes.flux
      : visualMode === "ELM_INSTABILITY"
        ? t.visualModes.elm
        : visualMode === "MGI_QUENCH"
          ? t.visualModes.quench
          : t.visualModes.burn;

  return (
    <div className="cadarache-shell">
      {/* Compact <=52px Cadarache Plasma Control-Room Masthead */}
      <header className="masthead">
        <div className="masthead-inner">
          <div className="brand-block">
            <div className="brand-emblem" aria-hidden="true">
              <svg viewBox="0 0 36 36" width="30" height="30">
                <rect x="2" y="2" width="32" height="32" rx="8" fill="#171128" stroke="#9b6dff" strokeWidth="1.4" />
                <ellipse cx="18" cy="18" rx="11" ry="6.8" fill="none" stroke="#c084fc" strokeWidth="2.4" />
                <ellipse cx="18" cy="18" rx="5" ry="3" fill="none" stroke="#ff8c38" strokeWidth="1.6" />
                <circle cx="18" cy="11.2" r="1.8" fill="#26d9e8" />
                <circle cx="18" cy="24.8" r="1.8" fill="#ff8c38" />
              </svg>
            </div>
            <div className="brand-copy">
              <h1>{t.brandTitle}</h1>
              <span className="version-tag">{t.badgeVersion}</span>
            </div>
          </div>

          <div className="masthead-status">
            <span className={`status-chip ${regimeBadgeClass}`}>
              Q={simResult.energyGainQ.toFixed(2)} · {t.regimes[simResult.ignitionRegime]}
            </span>
            <span className={`status-chip ${stabilityBadgeClass}`}>
              {t.stability[simResult.mhdStabilityStatus]}
            </span>
            <span className="status-chip status-plum mono" data-testid="stage-mode-pill">
              {camLabel} · {lightingLabel} · {visualModeLabel}
            </span>
            <span className="status-chip status-cyan mono" ref={computeBadgeRef}>
              WebGL2 · Fallback
            </span>
            <span className="status-chip status-muted mono">
              <span className={`telemetry-dot ${isPlaying ? "live" : "paused"}`} />
              <span ref={fpsRef}>{isPlaying ? "60 FPS · 2.0ms | SW" : "0 FPS · PAUSED"}</span>
            </span>
          </div>

          <div className="masthead-actions">
            <span className="twin-pill">{t.twinModeBadge}</span>
            <button
              type="button"
              className={`docs-launcher-btn ${docsOpen ? "active" : ""}`}
              data-testid="project-docs-launcher"
              onPointerEnter={() => {
                void loadProjectDocs();
              }}
              onPointerDown={() => {
                void loadProjectDocs();
              }}
              onFocus={() => {
                void loadProjectDocs();
              }}
              onClick={() => {
                void loadProjectDocs();
                window.dispatchEvent(
                  new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: true } }),
                );
                setDocsOpen(true);
              }}
              aria-haspopup="dialog"
              aria-expanded={docsOpen}
              title={locale === "vi" ? "Mở Hồ Sơ Tài Liệu Kỹ Thuật (4 tệp .md)" : "Open Engineering Documentation Dossier (4 .md docs)"}
            >
              <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                <path
                  d="M3.2 2.2h6.4l3.2 3.2v8.4H3.2z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <path
                  d="M9.4 2.2v3.4h3.4M5.4 8.2h5.2M5.4 10.8h4.2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </svg>
              <span>{locale === "vi" ? "Tài Liệu" : "Docs & Tech"}</span>
            </button>
            <button
              type="button"
              className={`shortcut-trigger ${showShortcuts ? "active" : ""}`}
              onClick={() => setShowShortcuts((v) => !v)}
              aria-expanded={showShortcuts}
              title={`${t.shortcuts.title} (?)`}
            >
              <kbd>?</kbd>
              <span>{t.shortcuts.buttonLabel}</span>
            </button>
            <div className="lang-toggle" role="group" aria-label="Language switch">
              <button
                type="button"
                className={locale === "en" ? "lang-btn lang-btn-active" : "lang-btn"}
                onClick={() => setLocale("en")}
              >
                EN
              </button>
              <button
                type="button"
                className={locale === "vi" ? "lang-btn lang-btn-active" : "lang-btn"}
                onClick={() => setLocale("vi")}
              >
                VI
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Persistent Archetype A2 Single-Stage Workbench */}
      <main className="studio-main">
        <section className="hero-stage-grid">
          {/* LEFT: Persistent 3D Cadarache ITER Bioshield Viewport (>=66% width x >=620px height) */}
          <div className="viewport-card">
            <div className="viewport-toolbar">
              <div className="toolbar-cluster">
                <div className="seg-group" role="group" aria-label="Camera presets">
                  {CAMERA_ORDER.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={!tourActive && cameraPreset === preset ? "seg-btn seg-btn-active" : "seg-btn"}
                      onClick={() => {
                        setTourActive(false);
                        setCameraPreset(preset);
                        setLastPickNote(`Camera: ${preset}`);
                      }}
                    >
                      {preset === "HERO"
                        ? t.camera.hero
                        : preset === "POLOIDAL"
                          ? t.camera.poloidal
                          : preset === "DIVERTOR"
                            ? t.camera.divertor
                            : t.camera.nbiTop}
                    </button>
                  ))}
                </div>

                <div className="seg-group" role="group" aria-label="Hall lighting atmosphere">
                  {LIGHTING_ORDER.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={lightingPreset === preset ? "seg-btn seg-btn-orange" : "seg-btn"}
                      onClick={() => {
                        setLightingPreset(preset);
                        if (preset === "CRYO_QUENCH") setVisualMode("MGI_QUENCH");
                        else if (visualMode === "MGI_QUENCH") setVisualMode("BURN");
                        setLastPickNote(`Lighting: ${preset.replace(/_/g, " ")}`);
                      }}
                    >
                      {preset === "CADARACHE_BURN"
                        ? t.lighting.burn
                        : preset === "HALL_INSPECTION"
                          ? t.lighting.inspection
                          : t.lighting.cryoQuench}
                    </button>
                  ))}
                </div>
              </div>

              <div className="toolbar-cluster">
                <button
                  type="button"
                  className={cryostatCutaway ? "btn btn-xs btn-violet" : "btn btn-xs btn-ghost"}
                  onClick={() => {
                    setCryostatCutaway((v) => !v);
                    setLastPickNote(cryostatCutaway ? "Cryostat 360 Sealed" : "Cryostat 270 Cutaway");
                  }}
                >
                  {cryostatCutaway ? t.actions.cutawayOn : t.actions.cutawayOff}
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  onClick={() => setIsPlaying((v) => !v)}
                  aria-pressed={!isPlaying}
                >
                  {isPlaying ? t.actions.pauseSim : t.actions.playSim}
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  aria-label="Zoom out"
                  title="Zoom out (Ctrl+Wheel)"
                  onClick={() => {
                    setZoomStepDir(-1);
                    setZoomStepToken((n) => n + 1);
                  }}
                >
                  -
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  aria-label="Zoom in"
                  title="Zoom in (Ctrl+Wheel)"
                  onClick={() => {
                    setZoomStepDir(1);
                    setZoomStepToken((n) => n + 1);
                  }}
                >
                  +
                </button>
                <button type="button" className="btn btn-xs btn-ghost" onClick={handleResetCamera}>
                  {t.actions.resetCam}
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${deepDrawerOpen ? "btn-cyan" : "btn-orange"}`}
                  data-testid="deep-lab-toggle"
                  onClick={() => handleOpenDeepLab()}
                >
                  {t.actions.deepLab}
                </button>
              </div>
            </div>

            {/* Compact Wave 18 Living World 4-Phase Activity Director Bar (Zero blur, Zero emojis) */}
            <div
              className="activity-director-bar"
              role="region"
              aria-label={t.activityDirector.barLabel}
            >
              <span className="director-badge">
                <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                  <circle cx="6" cy="6" r="4.5" fill="currentColor" />
                </svg>
                <span>{t.activityDirector.barLabel}</span>
              </span>

              <div className="director-phase-group" role="group" aria-label="Activity phases">
                {TOKAMAK_ACTIVITY_PHASES.map((phase) => {
                  const isActive = activityPhase === phase.id;
                  return (
                    <button
                      key={phase.id}
                      type="button"
                      className={`director-phase-btn director-phase-${phase.id} ${
                        isActive ? "director-phase-active" : ""
                      }`}
                      aria-pressed={isActive}
                      onClick={() => handleSelectActivityPhase(phase.id)}
                    >
                      <span className="director-phase-dot" aria-hidden="true" />
                      <span>{t.activityDirector.phases[phase.id]}</span>
                    </button>
                  );
                })}
              </div>

              <div className="director-tools-cluster">
                <button
                  type="button"
                  data-testid="guided-tour-toggle"
                  className={`director-tool-btn director-tour-btn ${
                    tourActive ? "director-tour-active" : ""
                  }`}
                  aria-pressed={tourActive}
                  title={
                    tourActive
                      ? `${t.stageTools.tourOn} (${t.stageTools.tourStops[tourStopId]})`
                      : t.stageTools.tourOff
                  }
                  onClick={handleToggleTour}
                >
                  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                    <circle
                      cx="8"
                      cy="8"
                      r="5.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                    <polygon points="6.6,5.4 11.2,8 6.6,10.6" fill="currentColor" />
                  </svg>
                  <span>
                    {tourActive
                      ? `${t.stageTools.tourOff}: ${t.stageTools.tourStops[tourStopId]}`
                      : t.stageTools.tourOff}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="sound-foley-toggle"
                  className={`director-tool-btn director-sound-btn ${
                    soundEnabled ? "director-sound-active" : ""
                  }`}
                  aria-pressed={soundEnabled}
                  disabled={soundUnavailable}
                  onClick={handleToggleSound}
                >
                  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                    <path
                      d="M2.6 6.2h2.6l3.3-2.8v9.2L5.2 9.8H2.6z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinejoin="round"
                    />
                    {soundEnabled ? (
                      <path
                        d="M10.8 5.6a3.4 3.4 0 0 1 0 4.8M12.6 3.9a5.8 5.8 0 0 1 0 8.2"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    ) : (
                      <path
                        d="M10.6 6.1l3.2 3.8M13.8 6.1l-3.2 3.8"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    )}
                  </svg>
                  <span>
                    {soundUnavailable
                      ? t.stageTools.soundUnavailable
                      : soundEnabled
                        ? t.stageTools.soundOn
                        : t.stageTools.soundOff}
                  </span>
                </button>

                <button
                  type="button"
                  className={`director-auto-btn ${autoCycle ? "director-auto-active" : ""}`}
                  aria-pressed={autoCycle}
                  onClick={() => setAutoCycle((prev) => !prev)}
                >
                  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                    <path
                      d="M12.5 5.5A5 5 0 0 0 3.7 4.2M3.5 10.5a5 5 0 0 0 8.8 1.3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                    <polyline
                      points="10.2,5.5 12.8,5.5 12.8,2.9"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <polyline
                      points="5.8,10.5 3.2,10.5 3.2,13.1"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>
                    {autoCycle ? t.activityDirector.autoCycleOn : t.activityDirector.autoCycleOff}
                  </span>
                </button>
              </div>
            </div>

            <div className="viewport-body">
              <Suspense
                fallback={
                  <div className="scene-loading">
                    Initializing Cadarache ITER Bioshield 3D Stage...
                  </div>
                }
              >
                <TokamakScene3D
                  params={params}
                  result={simResult}
                  cameraPreset={cameraPreset}
                  visualMode={visualMode}
                  lightingPreset={lightingPreset}
                  cryostatCutaway={cryostatCutaway}
                  isPlaying={isPlaying}
                  resetCameraToken={resetCameraToken}
                  zoomStepToken={zoomStepToken}
                  zoomStepDir={zoomStepDir}
                  activityPhase={activityPhase}
                  autoCycle={autoCycle}
                  tourActive={tourActive}
                  locale={locale}
                  onActivityPhaseChange={setActivityPhase}
                  onTourActiveChange={setTourActive}
                  onTourStopChange={setTourStopId}
                  audioFoleyRef={audioFoleyRef}
                  fpsRef={fpsRef}
                  computeBadgeRef={computeBadgeRef}
                  onPickComponent={handlePick3D}
                  t={t}
                />
              </Suspense>
            </div>

            {/* Compact 6-Metric Fusion Telemetry Ribbon directly beneath 3D stage */}
            <div className="kpi-ribbon">
              <div className="kpi-cell">
                <span className="kpi-label">{t.kpi.fusionPower}</span>
                <strong className="kpi-val text-magenta">
                  {simResult.fusionPowerMw.toFixed(1)} <small>MW</small>
                </strong>
              </div>
              <div className="kpi-cell">
                <span className="kpi-label">{t.kpi.energyGain}</span>
                <strong className="kpi-val text-violet">Q = {simResult.energyGainQ.toFixed(2)}</strong>
              </div>
              <div className="kpi-cell">
                <span className="kpi-label">{t.kpi.lawsonTriple}</span>
                <strong className="kpi-val text-cyan">
                  {formatSciShort(simResult.lawsonTripleProductKevSM3)}
                </strong>
              </div>
              <div className="kpi-cell">
                <span className="kpi-label">{t.kpi.safetyFactor}</span>
                <strong
                  className={`kpi-val ${simResult.safetyFactorQ95 < 2.4 ? "text-danger" : "text-cyan"}`}
                >
                  {simResult.safetyFactorQ95.toFixed(2)}
                </strong>
              </div>
              <div className="kpi-cell">
                <span className="kpi-label">{t.kpi.greenwaldFrac}</span>
                <strong
                  className={`kpi-val ${
                    simResult.greenwaldFraction >= 0.95 ? "text-danger" : "text-violet"
                  }`}
                >
                  {simResult.greenwaldFraction.toFixed(3)}
                </strong>
              </div>
              <div className="kpi-cell">
                <span className="kpi-label">{t.kpi.divertorHeat}</span>
                <strong
                  className={`kpi-val ${
                    simResult.divertorHeatLoadMwM2 > 10 ? "text-danger" : "text-orange"
                  }`}
                >
                  {simResult.divertorHeatLoadMwM2.toFixed(2)} <small>MW/m^2</small>
                </strong>
              </div>
            </div>
          </div>

          {/* RIGHT: Zero-Ellipsis Control & Diagnostics Rail (or Slide-Over Deep Lab Drawer) */}
          <aside className="control-deck" aria-label="Tokamak control deck">
            {deepDrawerOpen ? (
              <div className="drawer-panel">
                <div className="deck-head">
                  <div>
                    <h2>{t.tabs[deepModule]}</h2>
                    <p>{lastPickNote}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost"
                    onClick={() => setDeepDrawerOpen(false)}
                  >
                    {t.actions.closeDrawer}
                  </button>
                </div>

                <div className="drawer-tabs">
                  {(
                    [
                      ["lawson", t.tabs.lawson],
                      ["compare", t.tabs.compare],
                      ["mhd", t.tabs.mhd],
                      ["imas", t.tabs.imas],
                    ] as Array<[DeepModuleId, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={deepModule === id ? "mode-btn mode-btn-active" : "mode-btn"}
                      onClick={() => setDeepModule(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="drawer-summary-grid">
                  <div className="sub-kpi">
                    <span>{t.kpi.confinementTime}</span>
                    <strong className="text-cyan">{simResult.tauEIpb98S.toFixed(3)} s</strong>
                  </div>
                  <div className="sub-kpi">
                    <span>{t.kpi.normalizedBeta}</span>
                    <strong className="text-magenta">
                      {simResult.normalizedBetaN.toFixed(2)} / {simResult.troyonLimitBetaN.toFixed(2)}
                    </strong>
                  </div>
                  <div className="sub-kpi">
                    <span>{t.mhdSection.riskReduction}</span>
                    <strong className="text-cyan">-{mitigationResult.riskReductionPct.toFixed(1)}%</strong>
                  </div>
                  <div className="sub-kpi">
                    <span>{t.mhdSection.haloForce}</span>
                    <strong className="text-orange">
                      {mitigationResult.mitigatedHaloForceMn.toFixed(1)} MN
                    </strong>
                  </div>
                </div>

                <div className="drawer-actions-row">
                  <button type="button" className="btn btn-sm btn-orange" onClick={handleInjectFault}>
                    {t.actions.injectFault}
                  </button>
                  <button type="button" className="btn btn-sm btn-cyan" onClick={handleEngageHybrid}>
                    {t.actions.engageHybrid}
                  </button>
                </div>

                <div className="compact-poloidal">
                  <PoloidalFluxSvg params={deferredParams} result={deferredSimResult} t={t} compact />
                </div>

                <a className="btn btn-sm btn-violet drawer-jump-link" href="#deep-workbench">
                  {t.actions.printReport} / Full Analytics Below
                </a>
              </div>
            ) : (
              <>
                <div className="deck-head">
                  <div>
                    <h2>{t.controls.deckTitle}</h2>
                    <p>{lastPickNote}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost"
                    onClick={() => handleSelectPreset("ITER_Q10")}
                  >
                    {t.actions.resetIter}
                  </button>
                </div>

                {/* 5 Reactor Baseline Presets */}
                <div className="preset-grid" role="group" aria-label={t.presetsLabel}>
                  {PRESET_ORDER.map((id) => {
                    const def = REACTOR_PRESETS[id];
                    const isFault = id === "ITER_MHD_FAULT";
                    const isActive = params.preset === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        className={`preset-pill ${
                          isActive
                            ? isFault
                              ? "preset-pill-fault-active"
                              : "preset-pill-active"
                            : isFault
                              ? "preset-pill-fault"
                              : ""
                        }`}
                        onClick={() => handleSelectPreset(id)}
                      >
                        {def.shortName}
                      </button>
                    );
                  })}
                </div>

                {/* Live 3D Plasma Physics Overlay Modes */}
                <div className="mitigation-block">
                  <span className="block-label">{t.controls.visualModeLabel}</span>
                  <div className="mode-grid-compact">
                    {VISUAL_MODE_ORDER.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`mode-btn ${visualMode === mode ? "mode-btn-violet" : ""}`}
                        onClick={() => {
                          setVisualMode(mode);
                          if (mode === "ELM_INSTABILITY") {
                            handleUpdateParams({ kinkPerturbation: 0.78 });
                          } else if (mode === "MGI_QUENCH") {
                            handleUpdateParams({ mitigationMode: "HYBRID_AI_MGI" });
                          }
                          setLastPickNote(`Physics Overlay: ${mode.replace(/_/g, " ")}`);
                        }}
                      >
                        {mode === "BURN"
                          ? t.visualModes.burn
                          : mode === "FLUX_SURFACES"
                            ? t.visualModes.flux
                            : mode === "ELM_INSTABILITY"
                              ? t.visualModes.elm
                              : t.visualModes.quench}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Direct Fault & MGI Quench Triggers */}
                <div className="direct-action-row">
                  <button type="button" className="btn btn-sm btn-orange" onClick={handleInjectFault}>
                    {t.actions.injectFault}
                  </button>
                  <button type="button" className="btn btn-sm btn-cyan" onClick={handleEngageHybrid}>
                    {t.actions.engageHybrid}
                  </button>
                </div>

                {/* 6 Core Kinetic & Magnetic Sliders */}
                <div className="slider-stack">
                  <label className="slider-item">
                    <div className="slider-head">
                      <span>{t.controls.toroidalField}</span>
                      <strong className="mono text-cyan">{params.toroidalFieldT.toFixed(2)} T</strong>
                    </div>
                    <input
                      type="range"
                      min={2.0}
                      max={14.0}
                      step={0.1}
                      value={params.toroidalFieldT}
                      onChange={(e) =>
                        handleUpdateParams({ preset: null, toroidalFieldT: Number(e.target.value) })
                      }
                    />
                  </label>

                  <label className="slider-item">
                    <div className="slider-head">
                      <span>{t.controls.plasmaCurrent}</span>
                      <strong className="mono text-violet">{params.plasmaCurrentMa.toFixed(1)} MA</strong>
                    </div>
                    <input
                      type="range"
                      min={2.0}
                      max={22.0}
                      step={0.2}
                      value={params.plasmaCurrentMa}
                      onChange={(e) =>
                        handleUpdateParams({ preset: null, plasmaCurrentMa: Number(e.target.value) })
                      }
                    />
                  </label>

                  <label className="slider-item">
                    <div className="slider-head">
                      <span>{t.controls.coreTemp}</span>
                      <strong className="mono text-magenta">{params.coreTempKev.toFixed(1)} keV</strong>
                    </div>
                    <input
                      type="range"
                      min={4.0}
                      max={40.0}
                      step={0.2}
                      value={params.coreTempKev}
                      onChange={(e) =>
                        handleUpdateParams({ preset: null, coreTempKev: Number(e.target.value) })
                      }
                    />
                  </label>

                  <label className="slider-item">
                    <div className="slider-head">
                      <span>{t.controls.electronDensity}</span>
                      <strong className="mono text-cyan">
                        {params.electronDensity1e20.toFixed(2)} x10^20
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={3.6}
                      step={0.02}
                      value={params.electronDensity1e20}
                      onChange={(e) =>
                        handleUpdateParams({
                          preset: null,
                          electronDensity1e20: Number(e.target.value),
                        })
                      }
                    />
                  </label>

                  <label className="slider-item">
                    <div className="slider-head">
                      <span>{t.controls.auxHeating}</span>
                      <strong className="mono text-orange">{params.auxHeatingMw.toFixed(1)} MW</strong>
                    </div>
                    <input
                      type="range"
                      min={5.0}
                      max={120.0}
                      step={1.0}
                      value={params.auxHeatingMw}
                      onChange={(e) =>
                        handleUpdateParams({ preset: null, auxHeatingMw: Number(e.target.value) })
                      }
                    />
                  </label>

                  <label className="slider-item">
                    <div className="slider-head">
                      <span>{t.controls.zEff}</span>
                      <strong className="mono">{params.zEff.toFixed(2)}</strong>
                    </div>
                    <input
                      type="range"
                      min={1.0}
                      max={3.0}
                      step={0.05}
                      value={params.zEff}
                      onChange={(e) =>
                        handleUpdateParams({ preset: null, zEff: Number(e.target.value) })
                      }
                    />
                  </label>
                </div>

                {/* MHD Mitigation Controls */}
                <div className="mitigation-block">
                  <span className="block-label">{t.controls.mitigationMode}</span>
                  <div className="mode-grid-compact">
                    {QUICK_MODES.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`mode-btn ${
                          params.mitigationMode === mode ? "mode-btn-active" : ""
                        }`}
                        onClick={() => handleUpdateParams({ mitigationMode: mode })}
                      >
                        {t.mitigationModes[mode]}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </aside>
        </section>

        {/* Below-the-Fold Unified Lazy Deep Workbench (ONE workbench-deep chunk!) */}
        <div ref={deepSentinelRef} className="deep-sentinel">
          {deepChunkArmed ? (
            <Suspense
              fallback={
                <div className="scene-loading">Loading Deep Tokamak Physics Workbench...</div>
              }
            >
              <DeepWorkbench
                activeModule={deepModule}
                onSelectModule={setDeepModule}
                params={deferredParams}
                result={deferredSimResult}
                mitigation={mitigationResult}
                mgiNeonKpaM3={mgiNeonKpaM3}
                saddleCoilCurrentKa={saddleCoilCurrentKa}
                responseLatencyMs={responseLatencyMs}
                onSelectPreset={handleSelectPreset}
                onUpdateParams={handleUpdateParams}
                onChangeMgi={setMgiNeonKpaM3}
                onChangeSaddleCoil={setSaddleCoilCurrentKa}
                onChangeLatency={setResponseLatencyMs}
                onInjectFault={handleInjectFault}
                onEngageHybrid={handleEngageHybrid}
                t={t}
              />
            </Suspense>
          ) : (
            <div className="deep-teaser-bar">
              <span>
                {t.tabs.lawson} · {t.tabs.compare} · {t.tabs.mhd} · {t.tabs.imas}
              </span>
              <button
                type="button"
                className="btn btn-sm btn-violet"
                onClick={() => setDeepChunkArmed(true)}
              >
                {t.actions.deepLab}
              </button>
            </div>
          )}
        </div>
      </main>

      <footer className="cadarache-footer">
        <span>{t.footer}</span>
        <span className="mono">
          tau_E={simResult.tauEIpb98S.toFixed(2)}s · beta_N={simResult.normalizedBetaN.toFixed(2)} ·
          q_div={simResult.divertorHeatLoadMwM2.toFixed(2)} MW/m^2
        </span>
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

      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            open={docsOpen}
            onClose={() => {
              setDocsOpen(false);
              window.dispatchEvent(
                new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }),
              );
            }}
            locale={locale}
          />
        </Suspense>
      )}
    </div>
  );
};

export default App;
