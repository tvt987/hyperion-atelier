import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  REACTOR_PRESETS,
  mitigateDisruption,
  simulatePlasma,
  type MitigationMode,
  type PlasmaSimulationParams,
  type ReactorPresetId,
} from "./engine/tokamakPhysics";
import { TRANSLATIONS, type Locale } from "./i18n/translations";
import type { CameraPreset } from "./components/TokamakScene3D";
import { PoloidalFluxSvg } from "./components/PoloidalFluxSvg";

const TokamakScene3D = lazy(() => import("./components/TokamakScene3D"));
const LawsonAnalyticsTab = lazy(() => import("./components/LawsonAnalyticsTab"));
const MhdControlTab = lazy(() => import("./components/MhdControlTab"));
const ImasExportTab = lazy(() => import("./components/ImasExportTab"));

type ActiveTab = "torus" | "lawson" | "mhd" | "imas";
const TAB_ORDER: readonly ActiveTab[] = ["torus", "lawson", "mhd", "imas"];

const PRESET_ORDER: ReactorPresetId[] = [
  "ITER_Q10",
  "SPARC_HF",
  "JET_DTE2",
  "DEMO_IGNITION",
  "ITER_MHD_FAULT",
];

const CAMERA_PRESETS: CameraPreset[] = ["TORUS", "CUTAWAY", "POLOIDAL"];

function formatSciShort(val: number): string {
  const exp = Math.floor(Math.log10(Math.max(1e-30, val)));
  const mant = val / Math.pow(10, exp);
  return `${mant.toFixed(2)}e${exp}`;
}

export const App: React.FC = () => {
  const [locale, setLocale] = useState<Locale>("en");
  const [activeTab, setActiveTab] = useState<ActiveTab>("torus");
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("TORUS");
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [resetCameraToken, setResetCameraToken] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const fpsRef = useRef<HTMLSpanElement | null>(null);
  const [params, setParams] = useState<PlasmaSimulationParams>(() => ({
    ...REACTOR_PRESETS.ITER_Q10.params,
  }));
  const [mgiNeonKpaM3, setMgiNeonKpaM3] = useState<number>(4.5);
  const [saddleCoilCurrentKa, setSaddleCoilCurrentKa] = useState<number>(48.0);
  const [responseLatencyMs, setResponseLatencyMs] = useState<number>(8.5);

  const handleResetCamera = useCallback(() => {
    setCameraPreset("TORUS");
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

  const t = TRANSLATIONS[locale];

  const simResult = useMemo(() => simulatePlasma(params), [params]);

  const mitigationResult = useMemo(
    () =>
      mitigateDisruption({
        plasma: params,
        mgiNeonKpaM3,
        saddleCoilCurrentKa,
        responseLatencyMs,
      }),
    [params, mgiNeonKpaM3, saddleCoilCurrentKa, responseLatencyMs]
  );

  const handleSelectPreset = (id: ReactorPresetId) => {
    setParams({ ...REACTOR_PRESETS[id].params });
  };

  const handleUpdateParams = (patch: Partial<PlasmaSimulationParams>) => {
    setParams((prev) => ({
      ...prev,
      ...patch,
    }));
  };

  const handleInjectFault = () => {
    setParams({ ...REACTOR_PRESETS.ITER_MHD_FAULT.params });
  };

  const handleEngageHybrid = () => {
    setSaddleCoilCurrentKa(60);
    setMgiNeonKpaM3(6.5);
    setResponseLatencyMs(7.5);
    setParams((prev) => ({
      ...prev,
      mitigationMode: "HYBRID_AI_MGI",
    }));
  };

  const regimeBadgeClass =
    simResult.ignitionRegime === "IGNITION" ||
    simResult.ignitionRegime === "BURNING_PLASMA"
      ? "status-burning"
      : simResult.ignitionRegime === "HIGH_GAIN" ||
        simResult.ignitionRegime === "BREAKEVEN"
      ? "status-cyan"
      : "status-muted";

  const stabilityBadgeClass =
    simResult.mhdStabilityStatus === "DISRUPTION_IMMINENT"
      ? "status-danger"
      : simResult.mhdStabilityStatus === "WARNING"
      ? "status-amber"
      : simResult.mhdStabilityStatus === "MARGINAL"
      ? "status-violet"
      : "status-cyan";

  const quickModes: MitigationMode[] = [
    "NONE",
    "MAGNETIC_FEEDBACK",
    "MGI_SHATTERED_PELLET",
    "HYBRID_AI_MGI",
  ];

  return (
    <div className="obsidian-shell">
      {/* Top Plasma Control-Room Header */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-block">
            <div className="brand-emblem" aria-hidden="true">
              <svg viewBox="0 0 40 40" width="36" height="36">
                <defs>
                  <linearGradient id="emblemGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#A855F7" />
                    <stop offset="55%" stopColor="#EC4899" />
                    <stop offset="100%" stopColor="#06B6D4" />
                  </linearGradient>
                </defs>
                <rect x="2" y="2" width="36" height="36" rx="10" fill="#101322" stroke="#2D264A" strokeWidth="1.5" />
                <ellipse cx="20" cy="20" rx="12" ry="7.5" fill="none" stroke="url(#emblemGrad)" strokeWidth="2.8" />
                <ellipse cx="20" cy="20" rx="5.2" ry="3.2" fill="none" stroke="#06B6D4" strokeWidth="1.6" />
                <circle cx="20" cy="12.5" r="2" fill="#EC4899" />
                <circle cx="20" cy="27.5" r="2" fill="#06B6D4" />
              </svg>
            </div>
            <div className="brand-copy">
              <div className="brand-title-row">
                <h1>{t.brandTitle}</h1>
                <span className="version-tag">{t.badgeVersion}</span>
              </div>
              <p>{t.brandSubtitle}</p>
            </div>
          </div>

          <div className="topbar-right">
            <div className="live-status-cluster">
              <span className={`status-chip ${regimeBadgeClass}`}>
                Q = {simResult.energyGainQ.toFixed(2)} | {t.regimes[simResult.ignitionRegime]}
              </span>
              <span className={`status-chip ${stabilityBadgeClass}`}>
                {t.stability[simResult.mhdStabilityStatus]}
              </span>
            </div>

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

        {/* Reactor Preset Strip + 4-Tab Navigation Rail */}
        <div className="control-strip">
          <nav className="tab-rail" aria-label="Primary sections">
            {(
              [
                ["torus", t.tabs.torus],
                ["lawson", t.tabs.lawson],
                ["mhd", t.tabs.mhd],
                ["imas", t.tabs.imas],
              ] as Array<[ActiveTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={activeTab === key ? "tab-btn tab-btn-active" : "tab-btn"}
                onClick={() => setActiveTab(key)}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="preset-strip" role="group" aria-label={t.presetsLabel}>
            <span className="preset-caption">{t.presetsLabel}</span>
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
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="main-stage">
        {activeTab === "torus" && (
          <section className="torus-workspace">
            <div className="hero-grid">
              {/* Left 3D Tokamak Viewport */}
              <div className="viewport-card">
                <div className="viewport-toolbar">
                  <div className="viewport-title-block">
                    <span className="live-dot" data-state={simResult.mhdStabilityStatus} />
                    <strong>{simResult.reactorLabel}</strong>
                    <span className="mono text-muted">
                      R0={params.majorRadiusM.toFixed(2)}m | B_T={params.toroidalFieldT.toFixed(1)}T | I_p={params.plasmaCurrentMa.toFixed(1)}MA
                    </span>
                  </div>

                  <div className="viewport-actions">
                    <div className="stage-telemetry-pill" aria-label="WebGL Frame Telemetry">
                      <span className={`telemetry-dot ${isPlaying ? "live" : "paused"}`} />
                      <span ref={fpsRef} className="mono">
                        {isPlaying ? "60 FPS · 16.7ms · LIVE" : "0 FPS · PAUSED"}
                      </span>
                    </div>

                    <div className="cam-group" role="group" aria-label="Camera presets">
                      {CAMERA_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={
                            cameraPreset === preset
                              ? "cam-btn cam-btn-active"
                              : "cam-btn"
                          }
                          onClick={() => setCameraPreset(preset)}
                        >
                          {preset === "TORUS"
                            ? t.camera.torus
                            : preset === "CUTAWAY"
                            ? t.camera.cutaway
                            : t.camera.poloidal}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setIsPlaying((v) => !v)}
                      aria-pressed={!isPlaying}
                    >
                      {isPlaying ? t.actions.pauseSim : t.actions.playSim}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={handleResetCamera}
                    >
                      {t.actions.resetCam}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-amber"
                      onClick={handleInjectFault}
                    >
                      {t.actions.injectFault}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-cyan"
                      onClick={handleEngageHybrid}
                    >
                      {t.actions.engageHybrid}
                    </button>
                  </div>
                </div>

                <div className="viewport-body">
                  <Suspense
                    fallback={
                      <div className="scene-loading">
                        Initializing 3D Magnetic Confinement Torus...
                      </div>
                    }
                  >
                    <TokamakScene3D
                      params={params}
                      result={simResult}
                      cameraPreset={cameraPreset}
                      isPlaying={isPlaying}
                      resetCameraToken={resetCameraToken}
                      fpsRef={fpsRef}
                      t={t}
                    />
                  </Suspense>
                </div>

                {/* Primary 6-Metric Telemetry Strip directly under 3D Torus */}
                <div className="kpi-ribbon">
                  <div className="kpi-cell">
                    <span className="kpi-label">{t.kpi.fusionPower}</span>
                    <strong className="kpi-val text-magenta">
                      {simResult.fusionPowerMw.toFixed(1)} <small>MW</small>
                    </strong>
                  </div>
                  <div className="kpi-cell">
                    <span className="kpi-label">{t.kpi.energyGain}</span>
                    <strong className="kpi-val text-violet">
                      Q = {simResult.energyGainQ.toFixed(2)}
                    </strong>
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
                      className={`kpi-val ${
                        simResult.safetyFactorQ95 < 2.4 ? "text-danger" : "text-cyan"
                      }`}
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
                    <span className="kpi-label">{t.kpi.disruptionRisk}</span>
                    <strong
                      className={`kpi-val ${
                        simResult.disruptionRiskScore >= 55
                          ? "text-danger"
                          : simResult.disruptionRiskScore >= 25
                          ? "text-amber"
                          : "text-cyan"
                      }`}
                    >
                      {simResult.disruptionRiskScore.toFixed(1)}%
                    </strong>
                  </div>
                </div>
              </div>

              {/* Right Magnetic & Kinetic Control Deck */}
              <aside className="control-deck">
                <div className="deck-head">
                  <div>
                    <h2>{t.controls.deckTitle}</h2>
                    <p>{t.controls.deckHint}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost"
                    onClick={() => handleSelectPreset("ITER_Q10")}
                  >
                    {t.actions.resetIter}
                  </button>
                </div>

                <div className="slider-stack">
                  <label className="slider-item">
                    <div className="slider-head">
                      <span>{t.controls.toroidalField}</span>
                      <strong className="mono text-cyan">
                        {params.toroidalFieldT.toFixed(2)} T
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={2.0}
                      max={14.0}
                      step={0.1}
                      value={params.toroidalFieldT}
                      onChange={(e) =>
                        handleUpdateParams({
                          preset: null,
                          toroidalFieldT: Number(e.target.value),
                        })
                      }
                    />
                  </label>

                  <label className="slider-item">
                    <div className="slider-head">
                      <span>{t.controls.plasmaCurrent}</span>
                      <strong className="mono text-violet">
                        {params.plasmaCurrentMa.toFixed(1)} MA
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={2.0}
                      max={22.0}
                      step={0.2}
                      value={params.plasmaCurrentMa}
                      onChange={(e) =>
                        handleUpdateParams({
                          preset: null,
                          plasmaCurrentMa: Number(e.target.value),
                        })
                      }
                    />
                  </label>

                  <label className="slider-item">
                    <div className="slider-head">
                      <span>{t.controls.coreTemp}</span>
                      <strong className="mono text-magenta">
                        {params.coreTempKev.toFixed(1)} keV
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={4.0}
                      max={40.0}
                      step={0.2}
                      value={params.coreTempKev}
                      onChange={(e) =>
                        handleUpdateParams({
                          preset: null,
                          coreTempKev: Number(e.target.value),
                        })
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
                      <strong className="mono text-amber">
                        {params.auxHeatingMw.toFixed(1)} MW
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={5.0}
                      max={120.0}
                      step={1.0}
                      value={params.auxHeatingMw}
                      onChange={(e) =>
                        handleUpdateParams({
                          preset: null,
                          auxHeatingMw: Number(e.target.value),
                        })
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
                        handleUpdateParams({
                          preset: null,
                          zEff: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                </div>

                <div className="mitigation-block">
                  <span className="block-label">{t.controls.mitigationMode}</span>
                  <div className="mode-grid-compact">
                    {quickModes.map((mode) => (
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

                <div className="compact-poloidal">
                  <PoloidalFluxSvg
                    params={params}
                    result={simResult}
                    t={t}
                    compact
                  />
                </div>
              </aside>
            </div>
          </section>
        )}

        {activeTab === "lawson" && (
          <Suspense fallback={<div className="scene-loading">Loading Lawson Ignition Analytics...</div>}>
            <LawsonAnalyticsTab params={params} result={simResult} t={t} />
          </Suspense>
        )}

        {activeTab === "mhd" && (
          <Suspense fallback={<div className="scene-loading">Loading MHD Disruption Lab...</div>}>
            <MhdControlTab
              params={params}
              result={simResult}
              mitigation={mitigationResult}
              mgiNeonKpaM3={mgiNeonKpaM3}
              saddleCoilCurrentKa={saddleCoilCurrentKa}
              responseLatencyMs={responseLatencyMs}
              onUpdateParams={handleUpdateParams}
              onChangeMgi={setMgiNeonKpaM3}
              onChangeSaddleCoil={setSaddleCoilCurrentKa}
              onChangeLatency={setResponseLatencyMs}
              onInjectFault={handleInjectFault}
              onEngageHybrid={handleEngageHybrid}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === "imas" && (
          <Suspense fallback={<div className="scene-loading">Loading IMAS Discharge Exporter...</div>}>
            <ImasExportTab
              params={params}
              mgiNeonKpaM3={mgiNeonKpaM3}
              saddleCoilCurrentKa={saddleCoilCurrentKa}
              responseLatencyMs={responseLatencyMs}
              t={t}
            />
          </Suspense>
        )}
      </main>

      <footer className="obsidian-footer">
        <span>{t.footer}</span>
        <span className="mono">
          tau_E={simResult.tauEIpb98S.toFixed(2)}s | beta_N={simResult.normalizedBetaN.toFixed(2)} | q_div={simResult.divertorHeatLoadMwM2.toFixed(2)} MW/m^2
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
    </div>
  );
};

export default App;
