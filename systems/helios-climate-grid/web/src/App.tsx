import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { COPY, type Locale } from "./data/i18n";
import {
  DEFAULT_ATMOSPHERE_PARAMS,
  DEFAULT_GRID_PARAMS,
  DEFAULT_WAKE_PARAMS,
  balanceGrid,
  simulateAtmosphere,
  simulateWakeArray,
  type AtmosphereParams,
  type GridBalanceParams,
  type WakeArrayParams,
} from "./engine/climatePhysics";
import type { CameraPreset } from "./components/AtmosphereScene3D";
import {
  DataExportIcon,
  GlobeJetIcon,
  GridBatteryIcon,
  KeyboardIcon,
  PauseIcon,
  PlayIcon,
  ResetIcon,
  TurbineIcon,
} from "./components/Icons";

const AtmosphereScene3D = lazy(() => import("./components/AtmosphereScene3D"));
const AtmosphereControlsTab = lazy(() => import("./components/AtmosphereControlsTab"));
const WakePhysicsTab = lazy(() => import("./components/WakePhysicsTab"));
const DispatchGridTab = lazy(() => import("./components/DispatchGridTab"));
const ExportForecastTab = lazy(() => import("./components/ExportForecastTab"));
const ShortcutsModal = lazy(() => import("./components/ShortcutsModal"));

type TabId = "atmosphere" | "wake" | "dispatch" | "export";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [activeTab, setActiveTab] = useState<TabId>("atmosphere");
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("planet");
  const [isPlaying, setIsPlaying] = useState(true);
  const [resetToken, setResetToken] = useState(0);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const [atmosphereParams, setAtmosphereParams] = useState<AtmosphereParams>(DEFAULT_ATMOSPHERE_PARAMS);
  const [wakeParams, setWakeParams] = useState<WakeArrayParams>(DEFAULT_WAKE_PARAMS);
  const [gridParams, setGridParams] = useState<GridBalanceParams>(DEFAULT_GRID_PARAMS);

  const copy = COPY[locale];

  const atmosphereResult = useMemo(() => simulateAtmosphere(atmosphereParams), [atmosphereParams]);
  const wakeResult = useMemo(() => simulateWakeArray(wakeParams), [wakeParams]);
  const gridResult = useMemo(() => balanceGrid(gridParams), [gridParams]);

  const handleSelectTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    if (tab === "wake") {
      setCameraPreset("offshore");
    } else if (tab === "atmosphere") {
      setCameraPreset((prev) => (prev === "offshore" ? "planet" : prev));
    }
  }, []);

  const handleResetAll = useCallback(() => {
    setAtmosphereParams(DEFAULT_ATMOSPHERE_PARAMS);
    setWakeParams(DEFAULT_WAKE_PARAMS);
    setGridParams(DEFAULT_GRID_PARAMS);
    setCameraPreset(activeTab === "wake" ? "offshore" : "planet");
    setIsPlaying(true);
    setResetToken((n) => n + 1);
  }, [activeTab]);

  // Input-guarded VIP keyboard shortcuts: 1-4, Space, R, L, ?, Esc
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Escape") {
        setShortcutsOpen(false);
        return;
      }
      if (isTypingTarget(event.target)) return;

      if (event.key === "1") {
        handleSelectTab("atmosphere");
      } else if (event.key === "2") {
        handleSelectTab("wake");
      } else if (event.key === "3") {
        handleSelectTab("dispatch");
      } else if (event.key === "4") {
        handleSelectTab("export");
      } else if (event.code === "Space") {
        event.preventDefault();
        setIsPlaying((prev) => !prev);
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
  }, [handleResetAll, handleSelectTab]);

  return (
    <div className="app-shell">
      <header className="obs-header">
        <div className="brand-cluster">
          <div className="brand-mark" aria-hidden="true">
            <GlobeJetIcon className="brand-icon-svg" />
          </div>
          <div className="brand-text">
            <div className="brand-row">
              <h1 className="brand-title">{copy.brandTitle}</h1>
              <span className="edition-badge">{copy.editionBadge}</span>
            </div>
            <p className="brand-subtitle">{copy.brandSubtitle}</p>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? copy.actions.pause : copy.actions.play}
          >
            {isPlaying ? <PauseIcon className="btn-svg" /> : <PlayIcon className="btn-svg" />}
            <span>{isPlaying ? copy.actions.pause : copy.actions.play}</span>
          </button>

          <button type="button" className="icon-btn" onClick={handleResetAll}>
            <ResetIcon className="btn-svg" />
            <span>{copy.actions.reset}</span>
          </button>

          <button
            type="button"
            className="icon-btn icon-btn-accent"
            onClick={() => setLocale((prev) => (prev === "en" ? "vi" : "en"))}
            aria-label="Toggle Language"
          >
            <span>{copy.actions.langToggle}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setShortcutsOpen(true)}
            aria-label={copy.actions.shortcuts}
          >
            <KeyboardIcon className="btn-svg" />
            <span>?</span>
          </button>
        </div>
      </header>

      <section className="kpi-ribbon" aria-label="Observatory Headline Telemetry">
        <article className="kpi-card kpi-teal">
          <span className="kpi-label">{copy.kpi.geostrophicJet}</span>
          <strong className="kpi-value">{atmosphereResult.geostrophicWindMs.toFixed(1)} m/s</strong>
          <span className="kpi-sub">
            {atmosphereResult.geostrophicWindKmh.toFixed(0)} km/h |{" "}
            {atmosphereResult.coriolisDeflection === "RIGHT_NORTHERN"
              ? copy.status.hemisphereNorth
              : copy.status.hemisphereSouth}
          </span>
        </article>

        <article className="kpi-card kpi-gold">
          <span className="kpi-label">{copy.kpi.aiSkillHorizon}</span>
          <strong className="kpi-value">{atmosphereResult.aiSkillfulDays.toFixed(2)} d</strong>
          <span className="kpi-sub">
            +{atmosphereResult.skillHorizonGainDays.toFixed(2)} d vs NWP ({atmosphereResult.nwpSkillfulDays.toFixed(2)} d)
          </span>
        </article>

        <article className="kpi-card kpi-cyan">
          <span className="kpi-label">{copy.kpi.yawSteeringGain}</span>
          <strong className="kpi-value">+{wakeResult.yawSteeringAepGainPct.toFixed(2)}%</strong>
          <span className="kpi-sub">
            {wakeResult.totalPowerMw.toFixed(1)} MW | +{wakeResult.aepGainGwh.toFixed(1)} GWh/yr
          </span>
        </article>

        <article className="kpi-card kpi-coral">
          <span className="kpi-label">{copy.kpi.renewableShare}</span>
          <strong className="kpi-value">{gridResult.renewablePenetrationPct.toFixed(1)}%</strong>
          <span className="kpi-sub">
            {gridResult.avoidedCo2Kt.toFixed(1)} kt CO2 | {copy.status.grades[gridResult.gridStabilityGrade]}
          </span>
        </article>
      </section>

      <nav className="obs-tabs" aria-label="Observatory Modules">
        <button
          type="button"
          className={`obs-tab ${activeTab === "atmosphere" ? "obs-tab-active" : ""}`}
          onClick={() => handleSelectTab("atmosphere")}
          aria-current={activeTab === "atmosphere" ? "page" : undefined}
        >
          <GlobeJetIcon className="tab-svg" />
          <span>{copy.tabs.atmosphere}</span>
        </button>

        <button
          type="button"
          className={`obs-tab ${activeTab === "wake" ? "obs-tab-active" : ""}`}
          onClick={() => handleSelectTab("wake")}
          aria-current={activeTab === "wake" ? "page" : undefined}
        >
          <TurbineIcon className="tab-svg" />
          <span>{copy.tabs.wake}</span>
        </button>

        <button
          type="button"
          className={`obs-tab ${activeTab === "dispatch" ? "obs-tab-active" : ""}`}
          onClick={() => handleSelectTab("dispatch")}
          aria-current={activeTab === "dispatch" ? "page" : undefined}
        >
          <GridBatteryIcon className="tab-svg" />
          <span>{copy.tabs.dispatch}</span>
        </button>

        <button
          type="button"
          className={`obs-tab ${activeTab === "export" ? "obs-tab-active" : ""}`}
          onClick={() => handleSelectTab("export")}
          aria-current={activeTab === "export" ? "page" : undefined}
        >
          <DataExportIcon className="tab-svg" />
          <span>{copy.tabs.export}</span>
        </button>
      </nav>

      <main className="obs-main">
        {activeTab === "atmosphere" && (
          <div className="hero-split">
            <Suspense fallback={<div className="stage-loading">Initializing 3D Atmospheric Observatory...</div>}>
              <AtmosphereScene3D
                cameraPreset={cameraPreset}
                onSelectCamera={setCameraPreset}
                isPlaying={isPlaying}
                resetToken={resetToken}
                atmosphereParams={atmosphereParams}
                atmosphereResult={atmosphereResult}
                wakeParams={wakeParams}
                wakeResult={wakeResult}
                copy={copy}
              />
            </Suspense>

            <Suspense fallback={<div className="stage-loading">Loading Ensemble Skill Analytics...</div>}>
              <AtmosphereControlsTab
                params={atmosphereParams}
                result={atmosphereResult}
                onChange={setAtmosphereParams}
                copy={copy}
              />
            </Suspense>
          </div>
        )}

        {activeTab === "wake" && (
          <div className="stacked-module">
            <Suspense fallback={<div className="stage-loading">Loading 3D Offshore Wind Farm Array...</div>}>
              <AtmosphereScene3D
                cameraPreset={cameraPreset}
                onSelectCamera={setCameraPreset}
                isPlaying={isPlaying}
                resetToken={resetToken}
                atmosphereParams={atmosphereParams}
                atmosphereResult={atmosphereResult}
                wakeParams={wakeParams}
                wakeResult={wakeResult}
                copy={copy}
              />
            </Suspense>

            <Suspense fallback={<div className="stage-loading">Loading Jensen Wake Telemetry...</div>}>
              <WakePhysicsTab
                params={wakeParams}
                result={wakeResult}
                onChange={(next) => {
                  setWakeParams(next);
                  const nextWake = simulateWakeArray(next);
                  setGridParams((prev) => ({
                    ...prev,
                    wakeSteeringBoostPct: Math.max(0, nextWake.totalGainVsAlignedPct),
                  }));
                }}
                onFocusOffshore3D={() => setCameraPreset("offshore")}
                copy={copy}
              />
            </Suspense>
          </div>
        )}

        {activeTab === "dispatch" && (
          <Suspense fallback={<div className="stage-loading">Loading 24h Renewable Dispatch Solver...</div>}>
            <DispatchGridTab
              params={gridParams}
              result={gridResult}
              onChange={setGridParams}
              copy={copy}
            />
          </Suspense>
        )}

        {activeTab === "export" && (
          <Suspense fallback={<div className="stage-loading">Preparing NetCDF & GeoJSON Bundle...</div>}>
            <ExportForecastTab
              atmosphereParams={atmosphereParams}
              wakeParams={wakeParams}
              gridParams={gridParams}
              copy={copy}
            />
          </Suspense>
        )}
      </main>

      {shortcutsOpen && (
        <Suspense fallback={null}>
          <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} copy={copy} />
        </Suspense>
      )}
    </div>
  );
}
