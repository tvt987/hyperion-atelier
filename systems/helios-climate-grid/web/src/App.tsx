import { Suspense, lazy, startTransition, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { COPY, type Locale } from "./data/i18n";
import {
  DEFAULT_ATMOSPHERE_PARAMS,
  DEFAULT_GRID_PARAMS,
  DEFAULT_WAKE_PARAMS,
  type AtmosphereParams,
  type GridBalanceParams,
  type WakeArrayParams,
} from "./engine/climatePhysics";
import {
  getInitialApiMode,
  solveAtmosphereTwin,
  solveGridBalanceTwin,
  solveWakeArrayTwin,
} from "./engine/apiClient";
import type {
  CameraPreset,
  LightingPreset,
  PickHitResult,
  TourSyncEvent,
} from "./engines/heliosSceneEngine";
import type { ClimateActivityPhase } from "./engines/climateActivityDirector";
import type { ClimateTourStopId } from "./engines/climateTourDirector";
import type { DrawerTabId } from "./components/AnalyticsDrawer";
import {
  DocsIcon,
  GlobeJetIcon,
  KeyboardIcon,
  PauseIcon,
  PlayIcon,
  ResetIcon,
} from "./components/Icons";

const HeliosClimateStage3D = lazy(() => import("./components/HeliosClimateStage3D"));
const AnalyticsDrawer = lazy(() => import("./components/AnalyticsDrawer"));
const ShortcutsModal = lazy(() => import("./components/ShortcutsModal"));
const ProjectDocsDrawer = lazy(() => import("./components/ProjectDocsDrawer"));

type ScrubberMode = "24h" | "10d";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("offshore");
  // Rule 6: default arrival lighting to crisp Synoptic Daylight / North Sea Clarity ('noon')
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>("noon");
  const [activityPhase, setActivityPhase] = useState<ClimateActivityPhase>("approach");
  const [autoCycle, setAutoCycle] = useState<boolean>(true);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourStopIndex, setTourStopIndex] = useState<number>(0);
  const [tourStopId, setTourStopId] = useState<ClimateTourStopId>("hvdc_crane_sov");
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [scrubberMode, setScrubberMode] = useState<ScrubberMode>("24h");
  const [dispatchHour, setDispatchHour] = useState<number>(12);
  const [forecastDay, setForecastDay] = useState<number>(5);
  const [showWakeDiff, setShowWakeDiff] = useState<boolean>(false);
  const [leftRailOpen, setLeftRailOpen] = useState<boolean>(true);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTabId>("ensemble");
  const [selectedTurbineId, setSelectedTurbineId] = useState<string | null>(null);
  const [selectedOrbitalTarget, setSelectedOrbitalTarget] = useState<
    "cyclone" | "north-sea-hub" | null
  >(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [resetToken, setResetToken] = useState<number>(0);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);
  const [replayVerifiedBadge, setReplayVerifiedBadge] = useState<string | null>(null);
  const [apiMode] = useState(() => getInitialApiMode());

  const [atmosphereParams, setAtmosphereParams] =
    useState<AtmosphereParams>(DEFAULT_ATMOSPHERE_PARAMS);
  const [wakeParams, setWakeParams] = useState<WakeArrayParams>(DEFAULT_WAKE_PARAMS);
  const [gridParams, setGridParams] = useState<GridBalanceParams>(DEFAULT_GRID_PARAMS);

  const deferredAtmosphereParams = useDeferredValue(atmosphereParams);
  const deferredWakeParams = useDeferredValue(wakeParams);
  const deferredGridParams = useDeferredValue(gridParams);
  const deferredDispatchHour = useDeferredValue(dispatchHour);
  const deferredForecastDay = useDeferredValue(forecastDay);

  const copy = COPY[locale];

  const atmosphereResult = useMemo(
    () => solveAtmosphereTwin(deferredAtmosphereParams),
    [deferredAtmosphereParams]
  );
  const wakeResult = useMemo(() => solveWakeArrayTwin(deferredWakeParams), [deferredWakeParams]);
  const gridResult = useMemo(() => solveGridBalanceTwin(deferredGridParams), [deferredGridParams]);

  // Modal WebGL pause guard ('tvt:pause-bg-webgl')
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: shortcutsOpen || docsOpen } })
    );
  }, [shortcutsOpen, docsOpen]);

  // Lazy Wave 13 ?replay= 51-member AI ensemble proof verifier (0 B T=0 delta when absent!)
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("replay");
    if (!token) return;
    let cancelled = false;
    import("./engine/deterministicReplayCodec")
      .then(({ decodeAndVerifyReplayToken }) => decodeAndVerifyReplayToken(token))
      .then((res) => {
        const payload = res.payload;
        if (cancelled || !res.valid || !payload || payload.appId !== "helios-climate-grid") {
          return;
        }
        const p = payload.params;
        startTransition(() => {
          setAtmosphereParams((prev) => ({
            ...prev,
            latitudeDeg: typeof p.lat === "number" ? p.lat : prev.latitudeDeg,
            pressureGradientHpaPer100km:
              typeof p.grad === "number" ? p.grad : prev.pressureGradientHpaPer100km,
            rossbyWavenumber: typeof p.rossbyM === "number" ? Math.round(p.rossbyM) : prev.rossbyWavenumber,
            jetBaseSpeedMs: typeof p.jetU === "number" ? p.jetU : prev.jetBaseSpeedMs,
            cycloneCentralPressureHpa:
              typeof p.cycloneHpa === "number" ? p.cycloneHpa : prev.cycloneCentralPressureHpa,
            ensembleMembers:
              typeof p.members === "number" ? Math.round(p.members) : prev.ensembleMembers,
          }));
          setWakeParams((prev) => ({
            ...prev,
            freestreamWindMs: typeof p.windV0 === "number" ? p.windV0 : prev.freestreamWindMs,
            yawAngleDeg: typeof p.yawDeg === "number" ? p.yawDeg : prev.yawAngleDeg,
            yawSteeringEnabled:
              typeof p.yawOn === "boolean" ? p.yawOn : prev.yawSteeringEnabled,
          }));
          if (typeof p.hour === "number") setDispatchHour(Math.max(0, Math.min(23, Math.round(p.hour))));
          if (typeof p.day === "number") setForecastDay(Math.max(1, Math.min(10, Math.round(p.day))));
          setReplayVerifiedBadge(`REPLAY ${payload.prngCheck}`);
        });
      })
      .catch(() => {
        // Ignore malformed external URL tokens cleanly
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUpdateAtmosphere = useCallback((patch: Partial<AtmosphereParams>) => {
    startTransition(() => {
      setAtmosphereParams((prev) => ({
        ...prev,
        ...patch,
      }));
    });
  }, []);

  const handleUpdateWake = useCallback((next: WakeArrayParams) => {
    startTransition(() => {
      setWakeParams(next);
      const nextWake = solveWakeArrayTwin(next);
      setGridParams((prev) => ({
        ...prev,
        wakeSteeringBoostPct: Math.max(0, nextWake.totalGainVsAlignedPct),
      }));
    });
  }, []);

  const handleOpenDrawerTab = useCallback((tab: DrawerTabId) => {
    startTransition(() => {
      setDrawerTab(tab);
      setDrawerOpen(true);
      if (tab === "wake") {
        setTourActive(false);
        setCameraPreset("offshore");
      } else if (tab === "dispatch") {
        setTourActive(false);
        setCameraPreset("gridflow");
      }
    });
  }, []);

  const handleResetAll = useCallback(() => {
    startTransition(() => {
      setAtmosphereParams(DEFAULT_ATMOSPHERE_PARAMS);
      setWakeParams(DEFAULT_WAKE_PARAMS);
      setGridParams(DEFAULT_GRID_PARAMS);
      setCameraPreset("offshore");
      setLightingPreset("noon");
      setActivityPhase("approach");
      setAutoCycle(true);
      setTourActive(false);
      setTourStopIndex(0);
      setTourStopId("hvdc_crane_sov");
      setDispatchHour(12);
      setForecastDay(5);
      setShowWakeDiff(false);
      setSelectedTurbineId(null);
      setSelectedOrbitalTarget(null);
      setIsPlaying(true);
      setResetToken((n) => n + 1);
    });
  }, []);

  const handleSelectActivityPhase = useCallback((phase: ClimateActivityPhase) => {
    startTransition(() => {
      setTourActive(false);
      setActivityPhase(phase);
      setAutoCycle(false);
      setIsPlaying(true);
      // Frame the Living World hero stage cleanly on each choreography phase!
      if (phase === "touchdown") {
        setCameraPreset("gridflow");
      } else {
        setCameraPreset("offshore");
      }
    });
  }, []);

  const handleToggleAutoCycle = useCallback(() => {
    setAutoCycle((prev) => !prev);
  }, []);

  const handleToggleTour = useCallback(() => {
    startTransition(() => {
      setTourActive((prev) => {
        const next = !prev;
        if (next) {
          setCameraPreset("offshore");
          setActivityPhase("approach");
          setAutoCycle(false);
          setIsPlaying(true);
          setTourStopIndex(0);
          setTourStopId("hvdc_crane_sov");
        }
        return next;
      });
    });
  }, []);

  const handleTourStateChange = useCallback((ev: TourSyncEvent) => {
    startTransition(() => {
      setTourActive(ev.active);
      setTourStopIndex(ev.stopIndex);
      setTourStopId(ev.stopId);
      if (ev.active) {
        setActivityPhase(ev.recommendedPhase);
      }
    });
  }, []);

  const handleAutoPhaseAdvance = useCallback((nextPhase: ClimateActivityPhase) => {
    startTransition(() => {
      setActivityPhase(nextPhase);
    });
  }, []);

  const handlePickHit = useCallback((hit: PickHitResult) => {
    startTransition(() => {
      setTourActive(false);
      if (hit.kind === "cyclone") {
        setSelectedOrbitalTarget("cyclone");
        setAtmosphereParams((prev) => ({
          ...prev,
          cycloneCentralPressureHpa:
            prev.cycloneCentralPressureHpa <= 900 ? 948 : prev.cycloneCentralPressureHpa - 12,
        }));
        setCameraPreset("cyclone");
        setDrawerTab("ensemble");
        setDrawerOpen(true);
      } else if (hit.kind === "north-sea-hub") {
        setSelectedOrbitalTarget("north-sea-hub");
        setCameraPreset("offshore");
        setDrawerTab("wake");
        setDrawerOpen(true);
      } else if (hit.kind === "turbine") {
        setSelectedTurbineId(hit.id);
        setDrawerTab("wake");
        setDrawerOpen(true);
      } else if (hit.kind === "hvdc-substation") {
        setCameraPreset("gridflow");
        setDrawerTab("dispatch");
        setDrawerOpen(true);
      }
    });
  }, []);

  const applyScenarioPreset = useCallback(
    (preset: "nominal" | "cat5" | "retrograde" | "staggered") => {
      if (preset === "nominal") {
        startTransition(() => {
          setTourActive(false);
          setAtmosphereParams(DEFAULT_ATMOSPHERE_PARAMS);
          handleUpdateWake(DEFAULT_WAKE_PARAMS);
          setGridParams(DEFAULT_GRID_PARAMS);
          setCameraPreset("horizon");
          setLightingPreset("noon");
        });
      } else if (preset === "cat5") {
        startTransition(() => {
          setTourActive(false);
          setAtmosphereParams({
            ...DEFAULT_ATMOSPHERE_PARAMS,
            latitudeDeg: 24.0,
            pressureGradientHpaPer100km: 3.1,
            cycloneCentralPressureHpa: 890.0,
            jetBaseSpeedMs: 56.0,
          });
          setSelectedOrbitalTarget("cyclone");
          setCameraPreset("cyclone");
          setDrawerTab("ensemble");
          setDrawerOpen(true);
        });
      } else if (preset === "retrograde") {
        startTransition(() => {
          setTourActive(false);
          setAtmosphereParams({
            ...DEFAULT_ATMOSPHERE_PARAMS,
            latitudeDeg: 45.0,
            rossbyWavenumber: 2,
            meridionalWavenumber: 0.4,
            jetBaseSpeedMs: 16.0,
          });
          setCameraPreset("horizon");
          setDrawerTab("ensemble");
          setDrawerOpen(true);
        });
      } else if (preset === "staggered") {
        startTransition(() => {
          setTourActive(false);
          handleUpdateWake({
            ...DEFAULT_WAKE_PARAMS,
            layout: "staggered",
            yawSteeringEnabled: true,
            yawAngleDeg: 18.5,
          });
          setShowWakeDiff(true);
          setCameraPreset("offshore");
          setDrawerTab("wake");
          setDrawerOpen(true);
        });
      }
    },
    [handleUpdateWake]
  );

  // Input-guarded VIP keyboard shortcuts: 1-4, T, Space, D, R, L, ?, Esc
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Escape") {
        setShortcutsOpen(false);
        setDocsOpen(false);
        setDrawerOpen(false);
        return;
      }
      if (isTypingTarget(event.target)) return;

      if (event.key === "1") {
        startTransition(() => {
          setTourActive(false);
          setCameraPreset("horizon");
        });
      } else if (event.key === "2") {
        startTransition(() => {
          setTourActive(false);
          setCameraPreset("offshore");
        });
      } else if (event.key === "3") {
        startTransition(() => {
          setTourActive(false);
          setCameraPreset("cyclone");
        });
      } else if (event.key === "4") {
        startTransition(() => {
          setTourActive(false);
          setCameraPreset("gridflow");
        });
      } else if (event.key === "t" || event.key === "T") {
        handleToggleTour();
      } else if (event.code === "Space") {
        event.preventDefault();
        setIsPlaying((p) => !p);
      } else if (event.key === "d" || event.key === "D") {
        setShowWakeDiff((p) => !p);
      } else if (event.key === "r" || event.key === "R") {
        handleResetAll();
      } else if (event.key === "l" || event.key === "L") {
        setLocale((prev) => (prev === "en" ? "vi" : "en"));
      } else if (event.key === "?") {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleResetAll, handleToggleTour]);

  return (
    <div className="helios-workbench" data-locale={locale}>
      {/* Compact <= 48px Mission Command Masthead */}
      <header className="cmd-masthead">
        <div className="masthead-brand">
          <div className="brand-mark" aria-hidden="true">
            <GlobeJetIcon className="brand-svg" />
          </div>
          <h1 className="brand-title">{copy.brandTitle}</h1>
          <span className="edition-pill">{copy.editionBadge}</span>
          <span className="api-mode-pill" data-testid="api-mode-pill">
            {apiMode === "live-api" ? copy.actions.liveApiMode : copy.actions.localTwinMode}
          </span>
          {replayVerifiedBadge && (
            <span className="edition-pill" data-testid="replay-verified-pill">
              {replayVerifiedBadge}
            </span>
          )}
        </div>

        {/* Inline Live Mission Telemetry Strip (Desktop) */}
        <div className="masthead-kpis" aria-label="Live Synoptic Telemetry">
          <span className="m-kpi m-kpi-cyan">
            <em>{copy.kpi.geostrophicJet}</em>
            <strong>{atmosphereResult.geostrophicWindMs.toFixed(1)} m/s</strong>
          </span>
          <span className="m-kpi m-kpi-gold">
            <em>{copy.kpi.aiSkillHorizon}</em>
            <strong>{atmosphereResult.aiSkillfulDays.toFixed(2)} d</strong>
          </span>
          <span className="m-kpi m-kpi-teal">
            <em>{copy.kpi.yawSteeringGain}</em>
            <strong>+{wakeResult.yawSteeringAepGainPct.toFixed(2)}%</strong>
          </span>
          <span className="m-kpi m-kpi-coral">
            <em>{copy.kpi.renewableShare}</em>
            <strong>{gridResult.renewablePenetrationPct.toFixed(1)}%</strong>
          </span>
        </div>

        <div className="masthead-actions">
          <button
            type="button"
            className="cmd-btn"
            onClick={() => setLeftRailOpen((p) => !p)}
            data-testid="btn-toggle-left-rail"
          >
            {leftRailOpen ? copy.hud.hideControls : copy.hud.showControls}
          </button>

          <button
            type="button"
            className="cmd-btn"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? copy.actions.pause : copy.actions.play}
            data-testid="btn-play-pause"
          >
            {isPlaying ? <PauseIcon className="btn-svg" /> : <PlayIcon className="btn-svg" />}
            <span>{isPlaying ? copy.actions.pause : copy.actions.play}</span>
          </button>

          <button type="button" className="cmd-btn" onClick={handleResetAll} data-testid="btn-reset">
            <ResetIcon className="btn-svg" />
            <span>{copy.actions.reset}</span>
          </button>

          <button
            type="button"
            className="cmd-btn cmd-btn-docs"
            onClick={() => {
              setShortcutsOpen(false);
              setDocsOpen(true);
            }}
            data-testid="project-docs-launcher"
          >
            <DocsIcon className="btn-svg" />
            <span>{copy.actions.docsLauncher}</span>
          </button>

          <button
            type="button"
            className="cmd-btn cmd-btn-accent"
            onClick={() => setLocale((prev) => (prev === "en" ? "vi" : "en"))}
            data-testid="btn-locale"
          >
            {copy.actions.langToggle}
          </button>

          <button
            type="button"
            className="cmd-btn"
            onClick={() => {
              setDocsOpen(false);
              setShortcutsOpen(true);
            }}
            aria-label={copy.actions.shortcuts}
            data-testid="btn-shortcuts"
          >
            <KeyboardIcon className="btn-svg" />
          </button>
        </div>
      </header>

      {/* Main Persistent A3 Mission Command Theater Workspace */}
      <main className="cmd-workspace">
        {/* Left Collapsible 252px Synoptic & Wake Controls Rail */}
        {leftRailOpen && (
          <aside className="left-control-rail" aria-label="Synoptic and Offshore Controls">
            <section className="rail-section">
              <h2 className="rail-heading">{copy.presets.title}</h2>
              <div className="preset-grid">
                <button
                  type="button"
                  className="preset-chip"
                  data-testid="preset-nominal"
                  onClick={() => applyScenarioPreset("nominal")}
                >
                  {copy.presets.nominal}
                </button>
                <button
                  type="button"
                  className="preset-chip"
                  data-testid="preset-cat5"
                  onClick={() => applyScenarioPreset("cat5")}
                >
                  {copy.presets.cat5}
                </button>
                <button
                  type="button"
                  className="preset-chip"
                  data-testid="preset-retrograde"
                  onClick={() => applyScenarioPreset("retrograde")}
                >
                  {copy.presets.retrograde}
                </button>
                <button
                  type="button"
                  className="preset-chip"
                  data-testid="preset-staggered"
                  onClick={() => applyScenarioPreset("staggered")}
                >
                  {copy.presets.staggered}
                </button>
              </div>
            </section>

            <section className="rail-section">
              <div className="rail-heading-row">
                <h2 className="rail-heading">{copy.controls.atmosphereTitle}</h2>
                <span className="rail-tag">
                  {copy.status.regimes[atmosphereResult.synopticRegime]}
                </span>
              </div>

              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.latitude}</span>
                  <strong>{atmosphereParams.latitudeDeg.toFixed(0)} deg</strong>
                </label>
                <input
                  type="range"
                  min={-65}
                  max={65}
                  step={1}
                  value={atmosphereParams.latitudeDeg}
                  onChange={(e) => handleUpdateAtmosphere({ latitudeDeg: Number(e.target.value) })}
                />
              </div>

              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.pressureGradient}</span>
                  <strong>{atmosphereParams.pressureGradientHpaPer100km.toFixed(1)}</strong>
                </label>
                <input
                  type="range"
                  min={0.6}
                  max={4.8}
                  step={0.1}
                  value={atmosphereParams.pressureGradientHpaPer100km}
                  onChange={(e) =>
                    handleUpdateAtmosphere({
                      pressureGradientHpaPer100km: Number(e.target.value),
                    })
                  }
                />
              </div>

              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.rossbyWave}</span>
                  <strong>m = {atmosphereParams.rossbyWavenumber}</strong>
                </label>
                <input
                  type="range"
                  min={2}
                  max={9}
                  step={1}
                  value={atmosphereParams.rossbyWavenumber}
                  onChange={(e) =>
                    handleUpdateAtmosphere({ rossbyWavenumber: Number(e.target.value) })
                  }
                />
              </div>

              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.jetBaseSpeed}</span>
                  <strong>{atmosphereParams.jetBaseSpeedMs.toFixed(0)} m/s</strong>
                </label>
                <input
                  type="range"
                  min={15}
                  max={85}
                  step={1}
                  value={atmosphereParams.jetBaseSpeedMs}
                  onChange={(e) =>
                    handleUpdateAtmosphere({ jetBaseSpeedMs: Number(e.target.value) })
                  }
                />
              </div>

              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.cyclonePressure}</span>
                  <strong>{atmosphereParams.cycloneCentralPressureHpa.toFixed(0)} hPa</strong>
                </label>
                <input
                  type="range"
                  min={885}
                  max={1008}
                  step={1}
                  value={atmosphereParams.cycloneCentralPressureHpa}
                  onChange={(e) =>
                    handleUpdateAtmosphere({
                      cycloneCentralPressureHpa: Number(e.target.value),
                    })
                  }
                />
              </div>

              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.ensembleMembers}</span>
                  <strong>{atmosphereParams.ensembleMembers}</strong>
                </label>
                <input
                  type="range"
                  min={12}
                  max={150}
                  step={1}
                  value={atmosphereParams.ensembleMembers}
                  onChange={(e) =>
                    handleUpdateAtmosphere({ ensembleMembers: Number(e.target.value) })
                  }
                />
              </div>
            </section>

            <section className="rail-section">
              <div className="rail-heading-row">
                <h2 className="rail-heading">{copy.controls.wakeTitle}</h2>
                <span className="rail-tag rail-tag-teal">
                  {wakeResult.totalPowerMw.toFixed(1)} MW
                </span>
              </div>

              <div className="toggle-pair">
                <button
                  type="button"
                  className={`seg-btn ${wakeParams.layout === "aligned" ? "seg-active" : ""}`}
                  onClick={() => handleUpdateWake({ ...wakeParams, layout: "aligned" })}
                >
                  {copy.controls.layoutAligned}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${wakeParams.layout === "staggered" ? "seg-active" : ""}`}
                  onClick={() => handleUpdateWake({ ...wakeParams, layout: "staggered" })}
                >
                  {copy.controls.layoutStaggered}
                </button>
              </div>

              <div className="toggle-pair">
                <button
                  type="button"
                  className={`seg-btn ${wakeParams.yawSteeringEnabled ? "seg-active-teal" : ""}`}
                  data-testid="btn-yaw-toggle"
                  onClick={() =>
                    handleUpdateWake({
                      ...wakeParams,
                      yawSteeringEnabled: !wakeParams.yawSteeringEnabled,
                    })
                  }
                >
                  {wakeParams.yawSteeringEnabled
                    ? copy.controls.yawSteeringOn
                    : copy.controls.yawSteeringOff}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${showWakeDiff ? "seg-active-gold" : ""}`}
                  data-testid="btn-rail-wake-diff"
                  onClick={() => {
                    setShowWakeDiff((p) => !p);
                    setCameraPreset("offshore");
                  }}
                >
                  {copy.dock.wakeDiff}
                </button>
              </div>

              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.freestreamWind}</span>
                  <strong>{wakeParams.freestreamWindMs.toFixed(1)} m/s</strong>
                </label>
                <input
                  type="range"
                  min={3.5}
                  max={24.0}
                  step={0.1}
                  value={wakeParams.freestreamWindMs}
                  onChange={(e) =>
                    handleUpdateWake({ ...wakeParams, freestreamWindMs: Number(e.target.value) })
                  }
                />
              </div>

              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.yawAngle}</span>
                  <strong>{wakeParams.yawAngleDeg.toFixed(1)} deg</strong>
                </label>
                <input
                  type="range"
                  min={0}
                  max={28}
                  step={0.5}
                  value={wakeParams.yawAngleDeg}
                  onChange={(e) =>
                    handleUpdateWake({ ...wakeParams, yawAngleDeg: Number(e.target.value) })
                  }
                />
              </div>
            </section>
          </aside>
        )}

        {/* Persistent Full-Bleed 3D Theater (ZERO UNMOUNT across ALL modes!) */}
        <section className="center-stage-pane" aria-label="Persistent 3D Spatial Twin">
          <Suspense
            fallback={
              <div className="stage-loading-shell">
                Initializing Helios ISS Orbital &amp; North Sea 3D Theater...
              </div>
            }
          >
            <HeliosClimateStage3D
              cameraPreset={cameraPreset}
              lightingPreset={lightingPreset}
              activityPhase={activityPhase}
              autoCycle={autoCycle}
              tourActive={tourActive}
              tourStopIndex={tourStopIndex}
              tourStopId={tourStopId}
              audioEnabled={audioEnabled}
              audioPaused={shortcutsOpen || docsOpen}
              dispatchHour={deferredDispatchHour}
              forecastDay={deferredForecastDay}
              showWakeDiff={showWakeDiff}
              isPlaying={isPlaying}
              resetToken={resetToken}
              selectedTurbineId={selectedTurbineId}
              selectedOrbitalTarget={selectedOrbitalTarget}
              drawerOpen={drawerOpen}
              atmosphereParams={deferredAtmosphereParams}
              atmosphereResult={atmosphereResult}
              wakeParams={deferredWakeParams}
              wakeResult={wakeResult}
              gridResult={gridResult}
              copy={copy}
              onPickHit={handlePickHit}
              onSelectPhase={handleSelectActivityPhase}
              onToggleAutoCycle={handleToggleAutoCycle}
              onToggleTour={handleToggleTour}
              onAudioEnabledChange={setAudioEnabled}
              onAutoPhaseAdvance={handleAutoPhaseAdvance}
              onTourStateChange={handleTourStateChange}
            />
          </Suspense>

          {/* Compact Floating Right-Edge Analytical Drawer Launcher (When Drawer Closed) */}
          {!drawerOpen && (
            <div className="drawer-launcher-bar" data-testid="drawer-launcher">
              {(["ensemble", "wake", "dispatch", "export"] as const).map((tabId) => (
                <button
                  key={tabId}
                  type="button"
                  className="launcher-pill-btn"
                  data-testid={`open-drawer-${tabId}`}
                  onClick={() => handleOpenDrawerTab(tabId)}
                >
                  {copy.drawerTabs[tabId]}
                </button>
              ))}
            </div>
          )}

          {/* Collapsible 340px Frosted Right Analytical Drawer (1 Single Lazy Chunk!) */}
          {drawerOpen && (
            <Suspense fallback={<div className="drawer-loading">Loading Analytics...</div>}>
              <AnalyticsDrawer
                open={drawerOpen}
                activeTab={drawerTab}
                onSelectTab={setDrawerTab}
                onClose={() => setDrawerOpen(false)}
                forecastDay={forecastDay}
                dispatchHour={dispatchHour}
                selectedTurbineId={selectedTurbineId}
                onSelectTurbine={setSelectedTurbineId}
                onFocusOffshore={() => setCameraPreset("offshore")}
                showWakeDiff={showWakeDiff}
                onToggleWakeDiff={() => setShowWakeDiff((p) => !p)}
                atmosphereParams={atmosphereParams}
                atmosphereResult={atmosphereResult}
                wakeParams={wakeParams}
                wakeResult={wakeResult}
                onChangeWake={handleUpdateWake}
                gridParams={gridParams}
                gridResult={gridResult}
                onChangeGrid={setGridParams}
                copy={copy}
              />
            </Suspense>
          )}
        </section>
      </main>

      {/* Bottom 52px Dual-Scale Camera, 10-Day / 24h Scrubber & Lighting Dock */}
      <footer className="cmd-bottom-dock" aria-label="Camera, Lighting and Forecast Timeline">
        <div className="dock-group" role="group" aria-label="Camera Views">
          {(["horizon", "offshore", "cyclone", "gridflow"] as const).map((cam) => (
            <button
              key={cam}
              type="button"
              data-testid={`cam-${cam}`}
              className={`dock-btn ${cameraPreset === cam && !tourActive ? "dock-btn-active" : ""}`}
              onClick={() =>
                startTransition(() => {
                  setTourActive(false);
                  setCameraPreset(cam);
                })
              }
            >
              {copy.camera[cam]}
            </button>
          ))}
        </div>

        <div className="dock-scrubber-group">
          <div className="scrubber-mode-pills">
            <button
              type="button"
              className={`mini-pill-btn ${scrubberMode === "24h" ? "mini-pill-active" : ""}`}
              onClick={() => setScrubberMode("24h")}
            >
              {copy.dock.mode24h}
            </button>
            <button
              type="button"
              className={`mini-pill-btn ${scrubberMode === "10d" ? "mini-pill-active" : ""}`}
              onClick={() => setScrubberMode("10d")}
            >
              {copy.dock.mode10d}
            </button>
          </div>

          {scrubberMode === "24h" ? (
            <div className="dock-range-wrap">
              <span className="dock-time-val">{String(dispatchHour).padStart(2, "0")}:00</span>
              <input
                type="range"
                aria-label="24-Hour Dispatch Scrubber"
                data-testid="scrubber-24h"
                min={0}
                max={23}
                step={1}
                value={dispatchHour}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  startTransition(() => setDispatchHour(val));
                }}
              />
            </div>
          ) : (
            <div className="dock-range-wrap">
              <span className="dock-time-val">
                {copy.dock.dayPrefix}
                {forecastDay}
              </span>
              <input
                type="range"
                aria-label="10-Day Forecast Scrubber"
                data-testid="scrubber-10d"
                min={1}
                max={10}
                step={1}
                value={forecastDay}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  startTransition(() => setForecastDay(val));
                }}
              />
            </div>
          )}
        </div>

        <div className="dock-group" role="group" aria-label="Lighting Regimes">
          {(["golden", "noon", "night"] as const).map((light) => (
            <button
              key={light}
              type="button"
              data-testid={`light-${light}`}
              className={`dock-btn ${lightingPreset === light ? "dock-btn-gold" : ""}`}
              onClick={() => startTransition(() => setLightingPreset(light))}
            >
              {copy.lighting[light]}
            </button>
          ))}
        </div>
      </footer>

      {shortcutsOpen && (
        <Suspense fallback={null}>
          <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} copy={copy} />
        </Suspense>
      )}

      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer open={docsOpen} onClose={() => setDocsOpen(false)} locale={locale} />
        </Suspense>
      )}
    </div>
  );
}
