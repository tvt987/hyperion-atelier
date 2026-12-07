import {
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_SIMULATION_PARAMS,
  FUEL_MODEL_LIST,
  computeForecastUncertainty,
  dispatchTankers,
  simulateSpread,
  type DispatchStrategy,
  type SpreadSimulationRequest,
} from "./physics/rothermel";
import { detectApiRuntimeMode } from "./physics/apiClient";
import { TRANSLATIONS, type Locale } from "./i18n/translations";
import type {
  TacticalCameraPreset,
  TerrainClickPayload,
  TerrainClickTool,
} from "./engines/sierraCanyonEngine";
import type { WildfireActivityPhaseId } from "./engines/wildfireActivityDirector";
import type { TacticalOverlayMode, TvtStageMetrics } from "./graphics";
import type { DrawerPanelId } from "./components/workbench/IncidentDrawer";
import {
  BookOpenIcon,
  CompassTourIcon,
  CrosshairIcon,
  FlameIcon,
  PauseIcon,
  PlayIcon,
  ShieldIcon,
  VolumeOffIcon,
  VolumeOnIcon,
  WindIcon,
} from "./components/Icons";

const CanyonTheater3D = lazy(() => import("./components/CanyonTheater3D"));
const IncidentDrawer = lazy(() => import("./components/workbench/IncidentDrawer"));
const ProjectDocsDrawer = lazy(() => import("./components/ProjectDocsDrawer"));

const DEFAULT_IGNITION: readonly [number, number] = [-16.0, 16.0];

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [params, setParams] = useState<SpreadSimulationRequest>(() => ({
    ...DEFAULT_SIMULATION_PARAMS,
    duration_minutes: 240,
  }));
  const [forecastMinute, setForecastMinute] = useState<number>(36);
  const [timeOfDayHours, setTimeOfDayHours] = useState<number>(17.35); // Sierra Ember Sunset Hero
  const [overlayMode, setOverlayMode] = useState<TacticalOverlayMode>("visual");
  const [cameraPreset, setCameraPreset] = useState<TacticalCameraPreset>("hero");
  const [clickTool, setClickTool] = useState<TerrainClickTool>("retardant");
  const [ignitionXZ, setIgnitionXZ] = useState<readonly [number, number]>(DEFAULT_IGNITION);
  const [retardantAnchorXZ, setRetardantAnchorXZ] = useState<readonly [number, number] | null>(null);
  const [baseDistanceKm, setBaseDistanceKm] = useState<number>(48);
  const [strategy, setStrategy] = useState<DispatchStrategy>("BALANCED");
  const [activeDrawer, setActiveDrawer] = useState<DrawerPanelId | null>(null);
  const [railCollapsed, setRailCollapsed] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [activityPhase, setActivityPhase] = useState<WildfireActivityPhaseId>("recon");
  const [autoCycle, setAutoCycle] = useState<boolean>(false);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourStopIndex, setTourStopIndex] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);
  const [lastActionToast, setLastActionToast] = useState<string | null>(null);
  const [stageMetrics, setStageMetrics] = useState<TvtStageMetrics | null>(null);

  const apiMode = useMemo(() => detectApiRuntimeMode(), []);
  const t = TRANSLATIONS[locale];

  // Wave 19E Zero-Lag React 19 concurrent deferral: keep slider inputs instant (<16ms INP)
  // while deferring heavy Rothermel physics & 3D terrain/flame/conifer synchronization.
  const deferredParams = useDeferredValue(params);
  const deferredForecastMinute = useDeferredValue(forecastMinute);
  const deferredBaseDistanceKm = useDeferredValue(baseDistanceKm);

  const sim = useMemo(() => simulateSpread(deferredParams), [deferredParams]);
  const uncertainty = useMemo(() => computeForecastUncertainty(deferredParams), [deferredParams]);
  const dispatch = useMemo(
    () =>
      dispatchTankers({
        fuel_model_id: deferredParams.fuel_model_id,
        wind_speed_kmh: deferredParams.wind_speed_kmh,
        slope_deg: deferredParams.slope_deg,
        fuel_moisture_pct: deferredParams.fuel_moisture_pct,
        ambient_temp_c: deferredParams.ambient_temp_c,
        relative_humidity_pct: deferredParams.relative_humidity_pct,
        retardant_drop_distance_m: deferredParams.retardant_drop_distance_m,
        retardant_coverage_level: deferredParams.retardant_coverage_level,
        airtanker_base_distance_km: deferredBaseDistanceKm,
        strategy,
      }),
    [deferredParams, deferredBaseDistanceKm, strategy],
  );

  const updateParams = useCallback((patch: Partial<SpreadSimulationRequest>) => {
    setParams((prev) => ({ ...prev, ...patch }));
    if (patch.retardant_drop_distance_m !== undefined || patch.wind_azimuth_deg !== undefined) {
      startTransition(() => {
        setRetardantAnchorXZ(null);
      });
    }
  }, []);

  const toggleDrawer = useCallback((panel: DrawerPanelId) => {
    startTransition(() => {
      setActiveDrawer((prev) => (prev === panel ? null : panel));
    });
  }, []);

  const handleSelectActivityPhase = useCallback(
    (phase: WildfireActivityPhaseId, fromAuto = false) => {
      setActivityPhase(phase);
      if (!fromAuto) {
        setAutoCycle(false);
        if (phase === "airtanker") {
          startTransition(() => {
            setParams((prev) => (prev.retardant_deployed ? prev : { ...prev, retardant_deployed: true }));
          });
        }
      }
    },
    [],
  );

  const handleToggleAutoCycle = useCallback(() => {
    setAutoCycle((prev) => {
      const next = !prev;
      if (next) {
        setIsPlaying(true);
      }
      return next;
    });
  }, []);

  const handleToggleTour = useCallback(() => {
    setTourActive((prev) => {
      const next = !prev;
      if (next) {
        setTourStopIndex(0);
        setIsPlaying(true);
      }
      return next;
    });
  }, []);

  const handleTourStateChange = useCallback((active: boolean, stopIndex: number) => {
    setTourActive(active);
    setTourStopIndex(stopIndex);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => !prev);
  }, []);

  const handleSelectCameraPreset = useCallback((preset: TacticalCameraPreset) => {
    setTourActive(false);
    setCameraPreset(preset);
  }, []);

  const handleTerrainClick = useCallback(
    (hit: TerrainClickPayload) => {
      if (clickTool === "retardant") {
        setRetardantAnchorXZ([hit.x, hit.z]);
        setParams((prev) => ({
          ...prev,
          retardant_deployed: true,
          retardant_drop_distance_m: hit.standoffM,
        }));
        setLastActionToast(`${t.toastRetardantDropped} ${hit.standoffM}m`);
      } else if (clickTool === "ignition") {
        setIgnitionXZ([hit.x, hit.z]);
        setRetardantAnchorXZ(null);
        setParams((prev) => ({
          ...prev,
          slope_deg: Math.max(0, Math.min(40, hit.localSlopeDeg)),
        }));
        setLastActionToast(`${t.toastIgnitionMoved} ${hit.localSlopeDeg} deg`);
      } else {
        setRetardantAnchorXZ(null);
        setParams((prev) => ({
          ...prev,
          wind_azimuth_deg: hit.bearingDeg,
        }));
        setLastActionToast(`${t.toastWindShifted} ${hit.bearingDeg} deg`);
      }
    },
    [clickTool, t.toastIgnitionMoved, t.toastRetardantDropped, t.toastWindShifted],
  );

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
        toggleDrawer("physics");
      } else if (event.key === "2") {
        toggleDrawer("tankers");
      } else if (event.key === "3") {
        toggleDrawer("fuels");
      } else if (event.key === "4") {
        toggleDrawer("export");
      } else if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (event.key === "r" || event.key === "R") {
        setTourActive(false);
        setCameraPreset("hero");
        setCameraResetSignal((n) => n + 1);
      } else if (event.key === "t" || event.key === "T") {
        handleToggleTour();
      } else if (event.key === "m" || event.key === "M") {
        handleToggleSound();
      } else if (event.key === "l" || event.key === "L") {
        setLocale((prev) => (prev === "en" ? "vi" : "en"));
      } else if (event.key === "?" || (event.key === "/" && event.shiftKey)) {
        event.preventDefault();
        setShowShortcuts((prev) => !prev);
      } else if (event.key === "Escape") {
        setShowShortcuts(false);
        setActiveDrawer(null);
        setDocsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleDrawer, handleToggleTour, handleToggleSound]);

  const applyPreset = (preset: "redflag" | "santaana" | "timber") => {
    startTransition(() => {
      setRetardantAnchorXZ(null);
      setIgnitionXZ(DEFAULT_IGNITION);
      if (preset === "redflag") {
        setParams({
          ...DEFAULT_SIMULATION_PARAMS,
          duration_minutes: 240,
          fuel_model_id: "FM4_CHAPARRAL",
          wind_speed_kmh: 24,
          wind_azimuth_deg: 45,
          slope_deg: 16,
          fuel_moisture_pct: 7,
          retardant_deployed: true,
          retardant_drop_distance_m: 680,
          retardant_coverage_level: 5,
        });
        setForecastMinute(36);
      } else if (preset === "santaana") {
        setParams({
          ...DEFAULT_SIMULATION_PARAMS,
          duration_minutes: 240,
          fuel_model_id: "FM1_SHORT_GRASS",
          wind_speed_kmh: 52,
          wind_azimuth_deg: 55,
          slope_deg: 24,
          fuel_moisture_pct: 4,
          relative_humidity_pct: 10,
          retardant_deployed: true,
          retardant_drop_distance_m: 1120,
          retardant_coverage_level: 6,
        });
        setForecastMinute(28);
      } else {
        setParams({
          ...DEFAULT_SIMULATION_PARAMS,
          duration_minutes: 240,
          fuel_model_id: "FM8_TIMBER_LITTER",
          wind_speed_kmh: 12,
          wind_azimuth_deg: 35,
          slope_deg: 9,
          fuel_moisture_pct: 12,
          relative_humidity_pct: 38,
          retardant_deployed: true,
          retardant_drop_distance_m: 380,
          retardant_coverage_level: 3,
        });
        setForecastMinute(95);
      }
    });
  };

  return (
    <div className="gis-shell">
      {/* <= 52px Single-Row Incident Command Masthead */}
      <header className="command-masthead">
        <div className="masthead-brand">
          <div className="brand-badge">
            <FlameIcon className="icon-sm" />
          </div>
          <div className="brand-names">
            <h1>{t.brandTitle}</h1>
            <span className="brand-sub-tag">{t.brandTag}</span>
          </div>
          <span className={`status-pill ${sim.extinguished ? "pill-sage" : "pill-ember"}`}>
            <span className="live-dot" />
            <span>{sim.extinguished ? t.extinguishedStatus : t.liveTwinStatus}</span>
          </span>
          <span className="api-mode-pill mono">
            {apiMode === "live" ? t.apiLive : t.apiDeterministic}
          </span>
        </div>

        {/* Multi-Layer Tactical Overlays */}
        <div className="masthead-overlays" role="group" aria-label="Tactical Overlays">
          {(
            [
              ["visual", t.overlayVisual],
              ["flir", t.overlayFlir],
              ["byram", t.overlayByram],
              ["spotting", t.overlaySpotting],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              data-testid={`overlay-${mode}`}
              className={`seg-btn ${overlayMode === mode ? "seg-btn-active" : ""}`}
              onClick={() => startTransition(() => setOverlayMode(mode))}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Collapsible Right Drawer Triggers + Shortcuts + Bilingual Toggle */}
        <div className="masthead-actions">
          <div className="drawer-trigger-group" role="group" aria-label="Analysis Drawers">
            {(
              [
                ["physics", t.drawerPhysics],
                ["tankers", t.drawerTankers],
                ["fuels", t.drawerFuels],
                ["export", t.drawerExport],
              ] as const
            ).map(([panel, label]) => (
              <button
                key={panel}
                type="button"
                data-testid={`open-drawer-${panel}`}
                className={`drawer-pill-btn ${activeDrawer === panel ? "drawer-pill-active" : ""}`}
                onClick={() => toggleDrawer(panel)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="project-docs-launcher"
            className={`docs-launcher-btn ${docsOpen ? "docs-launcher-btn-active" : ""}`}
            onClick={() => setDocsOpen((prev) => !prev)}
            aria-expanded={docsOpen}
            aria-label={t.docsLauncherTitle}
            title={t.docsLauncherTitle}
          >
            <BookOpenIcon className="icon-xs" />
            <span>{t.docsLauncher}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setRailCollapsed((c) => !c)}
            aria-label={t.railToggle}
            title={t.railToggle}
          >
            <WindIcon className="icon-xs" />
          </button>

          <button
            type="button"
            className={`icon-btn ${showShortcuts ? "icon-btn-active" : ""}`}
            onClick={() => setShowShortcuts((prev) => !prev)}
            aria-expanded={showShortcuts}
            aria-label={t.shortcutsTitle}
            title={`${t.shortcutsTitle} (?)`}
          >
            ?
          </button>

          <div className="lang-switch" role="group" aria-label="Language">
            <button
              type="button"
              data-testid="lang-en"
              className={`lang-btn ${locale === "en" ? "lang-active" : ""}`}
              onClick={() => setLocale("en")}
            >
              EN
            </button>
            <button
              type="button"
              data-testid="lang-vi"
              className={`lang-btn ${locale === "vi" ? "lang-active" : ""}`}
              onClick={() => setLocale("vi")}
            >
              VI
            </button>
          </div>
        </div>
      </header>

      {/* Main Persistent Workspace: Left Fuel/Weather Rail + Full-Bleed 3D Theater + Slide-Over Drawer */}
      <main className="gis-workspace">
        {!railCollapsed && (
          <aside className="left-control-rail" aria-label={t.controlsTitle}>
            {/* Direct 3D Canyon Click Mode */}
            <div className="rail-section">
              <div className="rail-section-head">
                <CrosshairIcon className="icon-xs text-magenta" />
                <span>{t.clickToolLabel}</span>
              </div>
              <div className="tool-toggle-grid">
                {(
                  [
                    ["retardant", t.toolRetardant],
                    ["ignition", t.toolIgnition],
                    ["wind", t.toolWind],
                  ] as const
                ).map(([tool, label]) => (
                  <button
                    key={tool}
                    type="button"
                    data-testid={`tool-${tool}`}
                    className={`tool-btn ${clickTool === tool ? "tool-btn-active" : ""}`}
                    onClick={() => setClickTool(tool)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scenario Presets + Retardant Quick Action */}
            <div className="rail-section">
              <div className="preset-row">
                <button type="button" className="chip-btn" onClick={() => applyPreset("redflag")}>
                  {t.presetRedFlag}
                </button>
                <button type="button" className="chip-btn" onClick={() => applyPreset("santaana")}>
                  {t.presetSantaAna}
                </button>
                <button type="button" className="chip-btn" onClick={() => applyPreset("timber")}>
                  {t.presetTimberPrescribed}
                </button>
              </div>
              <button
                type="button"
                data-testid="toggle-retardant-btn"
                className={`retardant-cta ${params.retardant_deployed ? "retardant-on" : ""}`}
                onClick={() => updateParams({ retardant_deployed: !params.retardant_deployed })}
              >
                <ShieldIcon className="icon-xs" />
                <span>{params.retardant_deployed ? t.recallRetardant : t.deployRetardant}</span>
              </button>
            </div>

            {/* 4 Anderson Fuel Models */}
            <div className="rail-section">
              <div className="control-head">
                <span>{t.fuelModelLabel}</span>
                <strong className="mono text-ember">{`FM${sim.fuel_model.anderson_code}`}</strong>
              </div>
              <div className="fuel-pill-grid">
                {FUEL_MODEL_LIST.map((fm) => {
                  const catLabel =
                    fm.id === "FM1_SHORT_GRASS"
                      ? t.fuelCatGrass
                      : fm.id === "FM4_CHAPARRAL"
                        ? t.fuelCatShrub
                        : fm.id === "FM8_TIMBER_LITTER"
                          ? t.fuelCatTimber
                          : t.fuelCatSlash;
                  return (
                    <button
                      key={fm.id}
                      type="button"
                      data-testid={`fuel-${fm.id}`}
                      className={`fuel-pill ${params.fuel_model_id === fm.id ? "fuel-pill-active" : ""}`}
                      onClick={() => updateParams({ fuel_model_id: fm.id })}
                    >
                      <strong>{`FM${fm.anderson_code}`}</strong>
                      <span>{catLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Weather & Retardant Sliders */}
            <div className="rail-section rail-sliders">
              <label className="control-item">
                <div className="control-head">
                  <span>{t.windSpeedLabel}</span>
                  <strong className="mono">{`${params.wind_speed_kmh} km/h`}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={80}
                  step={1}
                  value={params.wind_speed_kmh}
                  onChange={(e) => updateParams({ wind_speed_kmh: Number(e.target.value) })}
                />
              </label>

              <label className="control-item">
                <div className="control-head">
                  <span>{t.windAzimuthLabel}</span>
                  <strong className="mono">{`${params.wind_azimuth_deg} deg`}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={355}
                  step={5}
                  value={params.wind_azimuth_deg}
                  onChange={(e) => updateParams({ wind_azimuth_deg: Number(e.target.value) })}
                />
              </label>

              <label className="control-item">
                <div className="control-head">
                  <span>{t.slopeLabel}</span>
                  <strong className="mono">{`${params.slope_deg} deg`}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={params.slope_deg}
                  onChange={(e) => updateParams({ slope_deg: Number(e.target.value) })}
                />
              </label>

              <label className="control-item">
                <div className="control-head">
                  <span>{t.moistureLabel}</span>
                  <strong className="mono">{`${params.fuel_moisture_pct.toFixed(1)}%`}</strong>
                </div>
                <input
                  type="range"
                  min={2}
                  max={32}
                  step={0.5}
                  value={params.fuel_moisture_pct}
                  onChange={(e) => updateParams({ fuel_moisture_pct: Number(e.target.value) })}
                />
              </label>

              <label className="control-item">
                <div className="control-head">
                  <span>{t.dropDistanceLabel}</span>
                  <strong className="mono text-magenta">{`${params.retardant_drop_distance_m} m`}</strong>
                </div>
                <input
                  className="range-magenta"
                  type="range"
                  min={200}
                  max={2000}
                  step={20}
                  value={params.retardant_drop_distance_m}
                  onChange={(e) =>
                    updateParams({ retardant_drop_distance_m: Number(e.target.value) })
                  }
                />
              </label>

              <label className="control-item">
                <div className="control-head">
                  <span>{t.coverageLevelLabel}</span>
                  <strong className="mono text-magenta">{`L${params.retardant_coverage_level}`}</strong>
                </div>
                <input
                  className="range-magenta"
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={params.retardant_coverage_level}
                  onChange={(e) =>
                    updateParams({ retardant_coverage_level: Number(e.target.value) })
                  }
                />
              </label>
            </div>

            {/* Diurnal Smoke-Haze Lighting Keyframes */}
            <div className="rail-section">
              <div className="control-head">
                <span>{t.atmoLabel}</span>
                <strong className="mono">{`${Math.floor(timeOfDayHours).toString().padStart(2, "0")}:${Math.round((timeOfDayHours % 1) * 60).toString().padStart(2, "0")}`}</strong>
              </div>
              <div className="atmo-grid">
                {(
                  [
                    [6.2, t.atmoDawn, "dawn"],
                    [12.5, t.atmoNoon, "noon"],
                    [17.35, t.atmoSunset, "sunset"],
                    [20.8, t.atmoNight, "night"],
                  ] as const
                ).map(([hr, label, key]) => (
                  <button
                    key={key}
                    type="button"
                    data-testid={`atmo-${key}`}
                    className={`atmo-btn ${Math.abs(timeOfDayHours - hr) < 1.2 ? "atmo-btn-active" : ""}`}
                    onClick={() => {
                      startTransition(() => {
                        setTimeOfDayHours(hr);
                        if (key === "night") {
                          setOverlayMode("flir");
                        } else if (overlayMode === "flir") {
                          setOverlayMode("visual");
                        }
                      });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}

        {/* Persistent Full-Bleed 3D Sierra Nevada Canyon Canvas (NEVER UNMOUNTS!) */}
        <div className="theater-column">
          <Suspense fallback={<div className="theater-loading">{t.loadingModule}</div>}>
            <CanyonTheater3D
              params={deferredParams}
              sim={sim}
              forecastMinute={deferredForecastMinute}
              timeOfDayHours={timeOfDayHours}
              overlayMode={overlayMode}
              cameraPreset={cameraPreset}
              clickTool={clickTool}
              ignitionXZ={ignitionXZ}
              retardantAnchorXZ={retardantAnchorXZ}
              isPlaying={isPlaying}
              activityPhase={activityPhase}
              autoCycle={autoCycle}
              tourActive={tourActive}
              tourStopIndex={tourStopIndex}
              soundEnabled={soundEnabled}
              docsOpen={docsOpen}
              cameraResetSignal={cameraResetSignal}
              lastActionToast={lastActionToast}
              t={t}
              onTerrainClick={handleTerrainClick}
              onSelectActivityPhase={handleSelectActivityPhase}
              onToggleAutoCycle={handleToggleAutoCycle}
              onTourStateChange={handleTourStateChange}
              onMetricsUpdate={setStageMetrics}
            />
          </Suspense>

          {activeDrawer !== null && (
            <Suspense fallback={<div className="drawer-loading">{t.loadingModule}</div>}>
              <IncidentDrawer
                activePanel={activeDrawer}
                params={deferredParams}
                sim={sim}
                uncertainty={uncertainty}
                dispatch={dispatch}
                forecastMinute={deferredForecastMinute}
                baseDistanceKm={baseDistanceKm}
                strategy={strategy}
                locale={locale}
                t={t}
                onSelectPanel={(panel) => startTransition(() => setActiveDrawer(panel))}
                onClose={() => setActiveDrawer(null)}
                onUpdateParams={updateParams}
                onChangeBaseDistance={setBaseDistanceKm}
                onChangeStrategy={(s) => startTransition(() => setStrategy(s))}
              />
            </Suspense>
          )}
        </div>
      </main>

      {/* 52px Bottom 0-240 min Forecast Scrubber & Stage Camera / Tour / Audio Dock */}
      <footer className="timeline-dock">
        <div className="dock-playback">
          <button
            type="button"
            className="play-btn"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? t.pauseSim : t.playSim}
          >
            {isPlaying ? <PauseIcon className="icon-xs" /> : <PlayIcon className="icon-xs" />}
            <span>{isPlaying ? t.pauseSim : t.playSim}</span>
          </button>

          <div className="scrubber-wrap">
            <span className="scrub-lbl">{t.forecastScrubLabel}</span>
            <input
              type="range"
              className="scrub-range"
              data-testid="forecast-scrubber"
              aria-label={t.forecastScrubLabel}
              min={5}
              max={240}
              step={1}
              value={forecastMinute}
              onChange={(e) => setForecastMinute(Number(e.target.value))}
            />
            <strong className="scrub-val mono" data-testid="forecast-minute-readout">
              {`T+${forecastMinute}m`}
            </strong>
            <span className="scrub-unc mono">
              {`${t.uncertaintyRangeLabel}: ${uncertainty.p10_ros_m_min.toFixed(0)}-${uncertainty.p90_ros_m_min.toFixed(0)} m/m`}
            </span>
          </div>
        </div>

        <div className="dock-cameras" role="group" aria-label="Camera Presets">
          {(
            [
              ["hero", t.camHero],
              ["tanker", t.camTanker],
              ["ridge", t.camRidge],
              ["flir", t.camFlir],
            ] as const
          ).map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              data-testid={`cam-${preset}`}
              className={`cam-btn ${!tourActive && cameraPreset === preset ? "cam-btn-active" : ""}`}
              onClick={() => handleSelectCameraPreset(preset)}
            >
              {label}
            </button>
          ))}

          <span className="dock-sep" aria-hidden="true" />

          <button
            type="button"
            data-testid="guided-tour-toggle"
            aria-pressed={tourActive}
            title={t.tourToggleTitle}
            className={`tour-pill-btn ${tourActive ? "tour-pill-active" : ""}`}
            onClick={handleToggleTour}
          >
            <CompassTourIcon className="icon-xs" />
            <span>
              {tourActive ? `${t.tourActivePrefix} ${tourStopIndex + 1}/4` : t.tourIdle}
            </span>
          </button>

          <button
            type="button"
            data-testid="audio-foley-toggle"
            aria-pressed={soundEnabled}
            title={t.soundToggleTitle}
            className={`sound-pill-btn ${soundEnabled ? "sound-pill-active" : ""}`}
            onClick={handleToggleSound}
          >
            {soundEnabled ? (
              <VolumeOnIcon className="icon-xs" />
            ) : (
              <VolumeOffIcon className="icon-xs" />
            )}
            <span>{soundEnabled ? t.soundOn : t.soundOff}</span>
          </button>

          <span className="fps-telemetry-pill mono">
            {stageMetrics
              ? `${Math.round(stageMetrics.fpsRolling)} ${t.fpsLabel} | ${
                  stageMetrics.renderTier === "balanced-swiftshader"
                    ? "SW"
                    : `${stageMetrics.drawCalls} DC`
                }`
              : `60 ${t.fpsLabel}`}
          </span>
        </div>
      </footer>

      {showShortcuts && (
        <aside
          className="shortcut-legend-pill"
          role="dialog"
          aria-label={t.shortcutsTitle}
          data-testid="shortcut-legend"
        >
          <div className="shortcut-legend-head">
            <span>{t.shortcutsTitle}</span>
            <button
              type="button"
              className="shortcut-close-btn"
              onClick={() => setShowShortcuts(false)}
              aria-label={t.shortcutClose}
            >
              ESC
            </button>
          </div>
          <div className="shortcut-legend-grid">
            <div className="shortcut-item"><kbd>1-4</kbd><span>{t.shortcutDrawers}</span></div>
            <div className="shortcut-item"><kbd>Space</kbd><span>{t.shortcutPlayPause}</span></div>
            <div className="shortcut-item"><kbd>R</kbd><span>{t.shortcutResetCam}</span></div>
            <div className="shortcut-item"><kbd>L</kbd><span>{t.shortcutLanguage}</span></div>
            <div className="shortcut-item"><kbd>?</kbd><span>{t.shortcutToggleLegend}</span></div>
          </div>
        </aside>
      )}

      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            open={docsOpen}
            locale={locale}
            onClose={() => setDocsOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
