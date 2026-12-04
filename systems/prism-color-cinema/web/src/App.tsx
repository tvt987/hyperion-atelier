import React, { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  computeGamutCoverage,
  GradeParameters,
  runGradePipeline,
  TargetDisplayId,
} from "./engine/colorScience";
import { GradingConsole } from "./components/GradingConsole";
import { Lang, TRANSLATIONS } from "./i18n/translations";
import type { CameraPresetId } from "./components/ThreeGamutViewport";

const GamutLatticeTab = lazy(() => import("./components/GamutLatticeTab"));
const ScopesToneMapTab = lazy(() => import("./components/ScopesToneMapTab"));
const ColorCheckerTab = lazy(() => import("./components/ColorCheckerTab"));
const LutExportTab = lazy(() => import("./components/LutExportTab"));

type TabId = "gamut" | "scopes" | "checker" | "export";

const INITIAL_STUDIO_GRADE: GradeParameters = {
  exposureEv: 0.1,
  temperatureK: 6850,
  tint: -0.02,
  lift: [-0.02, 0.0, 0.02],
  gamma: [1.03, 1.0, 0.96],
  gain: [1.08, 1.01, 0.92],
  saturation: 1.14,
  contrast: 1.1,
  workingSpace: "ACEScg",
  targetDisplay: "SDR_100",
};

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>("en");
  const [activeTab, setActiveTab] = useState<TabId>("gamut");
  const [grade, setGrade] = useState<GradeParameters>(INITIAL_STUDIO_GRADE);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>("GAMUT");
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);

  const t = TRANSLATIONS[lang];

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
        setActiveTab("gamut");
      } else if (event.key === "2") {
        setActiveTab("scopes");
      } else if (event.key === "3") {
        setActiveTab("checker");
      } else if (event.key === "4") {
        setActiveTab("export");
      } else if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (event.key === "r" || event.key === "R") {
        setCameraPreset("GAMUT");
        setCameraResetSignal((n) => n + 1);
      } else if (event.key === "l" || event.key === "L") {
        setLang((prev) => (prev === "en" ? "vi" : "en"));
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

  const gamutCoverage = useMemo(() => computeGamutCoverage(), []);
  const pipeline = useMemo(
    () => runGradePipeline(grade, activeTab === "gamut", 9),
    [grade, activeTab],
  );

  const acesMetrics = gamutCoverage.spaces.find((s) => s.space === "ACEScg");

  const setTargetDisplay = (targetDisplay: TargetDisplayId) => {
    setGrade((prev) => ({ ...prev, targetDisplay }));
  };

  const targetLabel = (id: TargetDisplayId) => {
    if (id === "SDR_100") return t.targetSdr100;
    if (id === "HDR_PQ_1000") return t.targetHdr1000;
    return t.targetHdr4000;
  };

  return (
    <div className="studio-shell">
      {/* Top DaVinci D65 Mastering Transport Bar */}
      <header className="studio-header">
        <div className="brand-cluster">
          <div className="prism-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="28" height="28">
              <polygon
                points="16,3 29,26 3,26"
                fill="none"
                stroke="#F59E0B"
                strokeWidth="2"
              />
              <polygon
                points="16,9 24,23 8,23"
                fill="#06B6D4"
                fillOpacity="0.22"
                stroke="#06B6D4"
                strokeWidth="1.2"
              />
              <circle cx="16" cy="19" r="2.2" fill="#EC4899" />
            </svg>
          </div>
          <div className="brand-text">
            <div className="brand-title-row">
              <h1>{t.brandTitle}</h1>
              <span className="version-badge">v3.0</span>
            </div>
            <p className="brand-sub">{t.brandSubtitle}</p>
          </div>
          <span className="pipeline-pill">{t.pipelineTag}</span>
        </div>

        <div className="header-controls">
          <div className="target-switch" role="group" aria-label={t.targetDisplayLabel}>
            {(["SDR_100", "HDR_PQ_1000", "HDR_PQ_4000"] as const).map((tg) => (
              <button
                key={tg}
                type="button"
                className={`target-btn ${grade.targetDisplay === tg ? "active" : ""}`}
                onClick={() => setTargetDisplay(tg)}
              >
                {targetLabel(tg)}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`shortcut-trigger-btn ${showShortcuts ? "active" : ""}`}
            onClick={() => setShowShortcuts((prev) => !prev)}
            aria-expanded={showShortcuts}
            aria-label={t.shortcutsTitle}
            title={`${t.shortcutsTitle} (?)`}
          >
            ?
          </button>

          <div className="lang-toggle" role="group" aria-label="Language switch">
            <button
              type="button"
              className={`lang-btn ${lang === "en" ? "active" : ""}`}
              onClick={() => setLang("en")}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === "vi" ? "active" : ""}`}
              onClick={() => setLang("vi")}
            >
              VI
            </button>
          </div>
        </div>
      </header>

      {/* Navigation Deck + Live Mastering Telemetry Strip */}
      <nav className="studio-nav" aria-label="Primary studio modules">
        {(
          [
            { id: "gamut" as const, label: t.tabGamut },
            { id: "scopes" as const, label: t.tabScopes },
            { id: "checker" as const, label: t.tabColorChecker },
            { id: "export" as const, label: t.tabExport },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`nav-tab ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <section className="telemetry-ribbon" aria-label="Pipeline telemetry">
        <div className="kpi-cell">
          <span className="kpi-lbl">{t.kpiWorkingSpace}</span>
          <strong className="kpi-val accent-gold">{grade.workingSpace}</strong>
        </div>
        <div className="kpi-cell">
          <span className="kpi-lbl">{t.kpiTargetDisplay}</span>
          <strong className="kpi-val accent-cyan">{targetLabel(grade.targetDisplay)}</strong>
        </div>
        <div className="kpi-cell">
          <span className="kpi-lbl">{t.kpiMeanDe00}</span>
          <strong className="kpi-val">{pipeline.meanDeltaE2000.toFixed(2)}</strong>
        </div>
        <div className="kpi-cell">
          <span className="kpi-lbl">{t.kpiMaxDe00}</span>
          <strong className="kpi-val">
            {pipeline.maxDeltaE2000.toFixed(2)} / {pipeline.p95DeltaE2000.toFixed(2)}
          </strong>
        </div>
        <div className="kpi-cell">
          <span className="kpi-lbl">{t.kpiAcesVolume}</span>
          <strong className="kpi-val">
            {acesMetrics ? `${acesMetrics.oklabVolumeMilli.toFixed(1)} mL³` : "--"}
          </strong>
        </div>
        <div className="kpi-cell">
          <span className="kpi-lbl">{t.kpiClipCrush}</span>
          <strong className="kpi-val">
            {pipeline.highlightClipPct.toFixed(1)}% / {pipeline.shadowCrushPct.toFixed(1)}%
          </strong>
        </div>
        <div className="kpi-cell">
          <span className="kpi-lbl">{t.kpiOogPatches}</span>
          <strong className={`kpi-val ${pipeline.outOfGamutPatchCount > 0 ? "accent-magenta" : ""}`}>
            {pipeline.outOfGamutPatchCount} / 24
          </strong>
        </div>
      </section>

      {/* Main DI Workspace */}
      <main className={`studio-main ${activeTab === "gamut" || activeTab === "scopes" ? "with-console" : "full-width"}`}>
        <div className="workspace-stage">
          <Suspense fallback={<div className="panel-loading">{t.loadingPanel}</div>}>
            {activeTab === "gamut" && (
              <GamutLatticeTab
                pipeline={pipeline}
                gamutCoverage={gamutCoverage}
                cameraPreset={cameraPreset}
                onCameraPresetChange={setCameraPreset}
                cameraResetSignal={cameraResetSignal}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying((prev) => !prev)}
                t={t}
              />
            )}
            {activeTab === "scopes" && (
              <ScopesToneMapTab pipeline={pipeline} gamutCoverage={gamutCoverage} t={t} />
            )}
            {activeTab === "checker" && <ColorCheckerTab pipeline={pipeline} t={t} />}
            {activeTab === "export" && (
              <LutExportTab grade={grade} gamutCoverage={gamutCoverage} t={t} />
            )}
          </Suspense>
        </div>

        {(activeTab === "gamut" || activeTab === "scopes") && (
          <GradingConsole
            grade={grade}
            pipeline={pipeline}
            lang={lang}
            t={t}
            onChange={setGrade}
          />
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

      <footer className="studio-footer">
        <span>{t.footerLine}</span>
        <span className="mono-val">D65 REF #111214 | 33x33x33 IRIDAS .CUBE</span>
      </footer>
    </div>
  );
};

export default App;
