import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_SIMULATION_PARAMS,
  FUEL_MODEL_LIST,
  dispatchTankers,
  simulateSpread,
  type DispatchStrategy,
  type SpreadSimulationRequest,
} from "./physics/rothermel";
import { TRANSLATIONS, type Locale } from "./i18n/translations";
import {
  AircraftIcon,
  ChartIcon,
  ExportIcon,
  FlameIcon,
  TerrainIcon,
  WindIcon,
} from "./components/Icons";

const TerrainScene3D = lazy(() => import("./components/TerrainScene3D"));
const PhysicsTab = lazy(() => import("./components/PhysicsTab"));
const TankerTab = lazy(() => import("./components/TankerTab"));
const ExportTab = lazy(() => import("./components/ExportTab"));

type TabId = "terrain" | "physics" | "tankers" | "export";

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [activeTab, setActiveTab] = useState<TabId>("terrain");
  const [params, setParams] = useState<SpreadSimulationRequest>(DEFAULT_SIMULATION_PARAMS);
  const [baseDistanceKm, setBaseDistanceKm] = useState<number>(48);
  const [strategy, setStrategy] = useState<DispatchStrategy>("BALANCED");
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);

  const t = TRANSLATIONS[locale];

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
        setActiveTab("terrain");
      } else if (event.key === "2") {
        setActiveTab("physics");
      } else if (event.key === "3") {
        setActiveTab("tankers");
      } else if (event.key === "4") {
        setActiveTab("export");
      } else if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (event.key === "r" || event.key === "R") {
        setCameraResetSignal((n) => n + 1);
      } else if (event.key === "l" || event.key === "L") {
        setLocale((prev) => (prev === "en" ? "vi" : "en"));
      } else if (event.key === "?" || (event.key === "/" && event.shiftKey)) {
        event.preventDefault();
        setShowShortcuts((prev) => !prev);
      } else if (event.key === "Escape") {
        setShowShortcuts(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const sim = useMemo(() => simulateSpread(params), [params]);

  const dispatch = useMemo(
    () =>
      dispatchTankers({
        fuel_model_id: params.fuel_model_id,
        wind_speed_kmh: params.wind_speed_kmh,
        slope_deg: params.slope_deg,
        fuel_moisture_pct: params.fuel_moisture_pct,
        ambient_temp_c: params.ambient_temp_c,
        relative_humidity_pct: params.relative_humidity_pct,
        retardant_drop_distance_m: params.retardant_drop_distance_m,
        retardant_coverage_level: params.retardant_coverage_level,
        airtanker_base_distance_km: baseDistanceKm,
        strategy,
      }),
    [params, baseDistanceKm, strategy],
  );

  const updateParams = (patch: Partial<SpreadSimulationRequest>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  };

  const applyPreset = (preset: "redflag" | "santaana" | "timber") => {
    if (preset === "redflag") {
      setParams({
        ...DEFAULT_SIMULATION_PARAMS,
        fuel_model_id: "FM4_CHAPARRAL",
        wind_speed_kmh: 24,
        slope_deg: 16,
        fuel_moisture_pct: 7,
        retardant_deployed: true,
        retardant_drop_distance_m: 680,
        retardant_coverage_level: 5,
      });
    } else if (preset === "santaana") {
      setParams({
        ...DEFAULT_SIMULATION_PARAMS,
        fuel_model_id: "FM1_SHORT_GRASS",
        wind_speed_kmh: 52,
        wind_azimuth_deg: 215,
        slope_deg: 24,
        fuel_moisture_pct: 4,
        relative_humidity_pct: 10,
        retardant_deployed: true,
        retardant_drop_distance_m: 1150,
        retardant_coverage_level: 6,
      });
    } else {
      setParams({
        ...DEFAULT_SIMULATION_PARAMS,
        fuel_model_id: "FM8_TIMBER_LITTER",
        wind_speed_kmh: 12,
        wind_azimuth_deg: 30,
        slope_deg: 9,
        fuel_moisture_pct: 12,
        relative_humidity_pct: 38,
        retardant_deployed: true,
        retardant_drop_distance_m: 380,
        retardant_coverage_level: 3,
      });
    }
  };

  return (
    <div className="app-shell">
      {/* Header Command Bar */}
      <header className="topbar">
        <div className="brand-cluster">
          <div className="brand-mark">
            <FlameIcon className="icon-md" />
          </div>
          <div className="brand-copy">
            <div className="brand-title-row">
              <h1>{t.brandTitle}</h1>
              <span className="engine-tag">{t.engineBadge}</span>
            </div>
            <p className="brand-sub">{t.brandSubtitle}</p>
          </div>
        </div>

        <div className="topbar-right">
          <span className={`live-indicator ${sim.extinguished ? "live-extinguished" : "live-active"}`}>
            <span className="live-dot" />
            <span>{sim.extinguished ? t.extinguishedStatus : t.liveTwinStatus}</span>
          </span>

          <button
            type="button"
            className={`shortcut-trigger-btn ${showShortcuts ? "shortcut-trigger-active" : ""}`}
            onClick={() => setShowShortcuts((prev) => !prev)}
            aria-expanded={showShortcuts}
            aria-label={t.shortcutsTitle}
            title={`${t.shortcutsTitle} (?)`}
          >
            ?
          </button>

          <div className="lang-toggle" role="group" aria-label="Language">
            <button
              type="button"
              className={`lang-btn ${locale === "en" ? "lang-btn-active" : ""}`}
              onClick={() => setLocale("en")}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn ${locale === "vi" ? "lang-btn-active" : ""}`}
              onClick={() => setLocale("vi")}
            >
              VI
            </button>
          </div>
        </div>
      </header>

      {/* Primary 4-Tab Bar */}
      <nav className="nav-tabs" aria-label="PyroTwin Tactical Views">
        <button
          type="button"
          className={`nav-tab ${activeTab === "terrain" ? "nav-tab-active" : ""}`}
          onClick={() => setActiveTab("terrain")}
        >
          <TerrainIcon className="icon-sm" />
          <span>{t.tab01}</span>
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === "physics" ? "nav-tab-active" : ""}`}
          onClick={() => setActiveTab("physics")}
        >
          <ChartIcon className="icon-sm" />
          <span>{t.tab02}</span>
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === "tankers" ? "nav-tab-active" : ""}`}
          onClick={() => setActiveTab("tankers")}
        >
          <AircraftIcon className="icon-sm" />
          <span>{t.tab03}</span>
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === "export" ? "nav-tab-active" : ""}`}
          onClick={() => setActiveTab("export")}
        >
          <ExportIcon className="icon-sm" />
          <span>{t.tab04}</span>
        </button>
      </nav>

      {/* Live 6-KPI Telemetry Ribbon */}
      <section className="kpi-ribbon" aria-label="Live Fireline Telemetry">
        <div className="kpi-card kpi-ember">
          <span className="kpi-label">{t.kpiRos}</span>
          <strong className="kpi-value text-ember">{sim.rate_of_spread_m_min.toFixed(1)}</strong>
          <span className="kpi-unit">{`m/min (${sim.rate_of_spread_km_h.toFixed(2)} km/h)`}</span>
        </div>

        <div className="kpi-card kpi-amber">
          <span className="kpi-label">{t.kpiByram}</span>
          <strong className="kpi-value text-amber">{sim.byram_intensity_kw_m.toFixed(0)}</strong>
          <span className="kpi-unit">kW/m</span>
        </div>

        <div className="kpi-card kpi-ember">
          <span className="kpi-label">{t.kpiFlame}</span>
          <strong className="kpi-value">{sim.flame_length_m.toFixed(2)}</strong>
          <span className="kpi-unit">m (Byram 1959)</span>
        </div>

        <div className="kpi-card kpi-amber">
          <span className="kpi-label">{t.kpiSpotting}</span>
          <strong className="kpi-value text-amber">{sim.spotting_distance_m.toFixed(0)}</strong>
          <span className="kpi-unit">{`m (${Math.round(sim.spot_ignition_probability * 100)}% P_ig)`}</span>
        </div>

        <div className="kpi-card kpi-cyan">
          <span className="kpi-label">{t.kpiSaved}</span>
          <strong className="kpi-value text-cyan">{sim.hectares_saved.toFixed(1)}</strong>
          <span className="kpi-unit">{`ha / ${sim.final_area_uncontained_ha.toFixed(0)} ha`}</span>
        </div>

        <div className="kpi-card kpi-sage">
          <span className="kpi-label">{t.kpiContainment}</span>
          <strong className="kpi-value text-sage">{`${sim.containment_effectiveness_pct.toFixed(0)}%`}</strong>
          <span className="kpi-unit">{`Phos-Chek L${params.retardant_coverage_level}`}</span>
        </div>
      </section>

      {/* Active Tab Content */}
      <main>
        {activeTab === "terrain" && (
          <div className="twin-workspace">
            <Suspense fallback={<div className="suspense-box">{t.loadingModule}</div>}>
              <TerrainScene3D
                params={params}
                sim={sim}
                t={t}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying((prev) => !prev)}
                cameraResetSignal={cameraResetSignal}
                onToggleRetardant={() => updateParams({ retardant_deployed: !params.retardant_deployed })}
              />
            </Suspense>

            <aside className="controls-panel" aria-label={t.controlsTitle}>
              <div className="controls-title-row">
                <h2>{t.controlsTitle}</h2>
                <WindIcon className="icon-sm text-cyan" />
              </div>

              <div className="scenario-presets">
                <button type="button" className="preset-chip" onClick={() => applyPreset("redflag")}>
                  {t.presetRedFlag}
                </button>
                <button type="button" className="preset-chip" onClick={() => applyPreset("santaana")}>
                  {t.presetSantaAna}
                </button>
                <button type="button" className="preset-chip" onClick={() => applyPreset("timber")}>
                  {t.presetTimberPrescribed}
                </button>
              </div>

              <div>
                <div className="control-head">
                  <span>{t.fuelModelLabel}</span>
                  <strong className="mono">{`FM${sim.fuel_model.anderson_code}`}</strong>
                </div>
                <div className="fuel-grid">
                  {FUEL_MODEL_LIST.map((fm) => (
                    <button
                      key={fm.id}
                      type="button"
                      className={`fuel-btn ${params.fuel_model_id === fm.id ? "fuel-btn-active" : ""}`}
                      onClick={() => updateParams({ fuel_model_id: fm.id })}
                    >
                      <strong>{locale === "vi" ? fm.name_vi.replace(/^Anderson FM\d+ - /, "") : fm.name_en.replace(/^Anderson FM\d+ - /, "")}</strong>
                      <span>{`FM${fm.anderson_code} | SAV ${fm.sav_ft_inv}`}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="sliders-stack">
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
                    <strong className="mono text-cyan">{`${params.retardant_drop_distance_m} m`}</strong>
                  </div>
                  <input
                    className="range-cyan"
                    type="range"
                    min={200}
                    max={2000}
                    step={20}
                    value={params.retardant_drop_distance_m}
                    onChange={(e) => updateParams({ retardant_drop_distance_m: Number(e.target.value) })}
                  />
                </label>

                <label className="control-item">
                  <div className="control-head">
                    <span>{t.coverageLevelLabel}</span>
                    <strong className="mono text-cyan">{`Level ${params.retardant_coverage_level}`}</strong>
                  </div>
                  <input
                    className="range-cyan"
                    type="range"
                    min={1}
                    max={8}
                    step={1}
                    value={params.retardant_coverage_level}
                    onChange={(e) => updateParams({ retardant_coverage_level: Number(e.target.value) })}
                  />
                </label>

                <label className="control-item">
                  <div className="control-head">
                    <span>{t.durationLabel}</span>
                    <strong className="mono">{`${params.duration_minutes} min`}</strong>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={240}
                    step={15}
                    value={params.duration_minutes}
                    onChange={(e) => updateParams({ duration_minutes: Number(e.target.value) })}
                  />
                </label>
              </div>
            </aside>
          </div>
        )}

        {activeTab === "physics" && (
          <Suspense fallback={<div className="suspense-box">{t.loadingModule}</div>}>
            <PhysicsTab params={params} sim={sim} locale={locale} t={t} />
          </Suspense>
        )}

        {activeTab === "tankers" && (
          <Suspense fallback={<div className="suspense-box">{t.loadingModule}</div>}>
            <TankerTab
              params={params}
              baseDistanceKm={baseDistanceKm}
              strategy={strategy}
              dispatch={dispatch}
              t={t}
              onUpdateParams={updateParams}
              onChangeBaseDistance={setBaseDistanceKm}
              onChangeStrategy={setStrategy}
            />
          </Suspense>
        )}

        {activeTab === "export" && (
          <Suspense fallback={<div className="suspense-box">{t.loadingModule}</div>}>
            <ExportTab params={params} sim={sim} t={t} />
          </Suspense>
        )}
      </main>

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
            <div className="shortcut-item"><kbd>1-4</kbd><span>{t.shortcutTabs}</span></div>
            <div className="shortcut-item"><kbd>Space</kbd><span>{t.shortcutPlayPause}</span></div>
            <div className="shortcut-item"><kbd>R</kbd><span>{t.shortcutResetCam}</span></div>
            <div className="shortcut-item"><kbd>L</kbd><span>{t.shortcutLanguage}</span></div>
            <div className="shortcut-item"><kbd>?</kbd><span>{t.shortcutToggleLegend}</span></div>
          </div>
        </aside>
      )}

      <footer className="app-footer">
        <span>{t.footerLeft}</span>
        <span className="mono">{t.footerRight}</span>
      </footer>
    </div>
  );
}
