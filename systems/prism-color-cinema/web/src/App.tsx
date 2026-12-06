import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { DiTheaterViewport, DiViewportHandle } from "./components/DiTheaterViewport";
import { ActiveWheelId, GradingConsole } from "./components/GradingConsole";
import { LiveScopesDock } from "./components/LiveScopesDock";
import {
  CINEMA_LOOK_PRESETS,
  computeGamutCoverage,
  GradeParameters,
  runGradePipeline,
  TargetDisplayId,
} from "./engine/colorScience";
import {
  CINEMA_ACTIVITY_PHASES,
  CinemaActivityPhaseId,
  getCinemaPhaseSpec,
  getNextCinemaPhase,
} from "./engines/cinemaActivityDirector";
import { DiCameraPresetId, DiLayerVisibility } from "./graphics/buildDiTheaterScene";
import { DarkroomLightingMode } from "./graphics/darkroomPmrem";
import { Lang, TRANSLATIONS } from "./i18n/translations";

// Rule 5 & TCP-burst safeguard: ONE single below-the-fold lazy chunk, deferred after hero paint
const WorkbenchDeep = lazy(() => import("./components/WorkbenchDeep"));
// On-demand lazy chunk loaded strictly when user opens Docs & Tech drawer (0 bytes at T=0)
const ProjectDocsDrawer = lazy(() => import("./components/ProjectDocsDrawer"));

const INITIAL_STUDIO_GRADE: GradeParameters = {
  exposureEv: 0.15,
  temperatureK: 7100,
  tint: -0.04,
  lift: [-0.03, 0.0, 0.03],
  gamma: [1.04, 1.0, 0.95],
  gain: [1.11, 1.02, 0.89],
  saturation: 1.2,
  contrast: 1.15,
  workingSpace: "ACEScg",
  targetDisplay: "SDR_100",
};

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>("en");
  const [grade, setGrade] = useState<GradeParameters>(INITIAL_STUDIO_GRADE);
  const [activePresetId, setActivePresetId] = useState<string>("teal-amber");
  const [activeWheel, setActiveWheel] = useState<ActiveWheelId>("gamma");
  const [cameraPreset, setCameraPreset] = useState<DiCameraPresetId>("DUAL_HERO");
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [lightingMode, setLightingMode] = useState<DarkroomLightingMode>("d65-mastering");
  const [wipeX, setWipeX] = useState<number>(0.48);
  const [halation, setHalation] = useState<number>(0.36);
  const [filmGrain, setFilmGrain] = useState<number>(0.22);
  const [selectedPatchIdx, setSelectedPatchIdx] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [activityPhase, setActivityPhase] = useState<CinemaActivityPhaseId>("gamut-probe");
  const [autoCycle, setAutoCycle] = useState<boolean>(true);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [showDocs, setShowDocs] = useState<boolean>(false);
  const [compareModeActive, setCompareModeActive] = useState<boolean>(false);
  const [mountWorkbench, setMountWorkbench] = useState<boolean>(false);

  const [layers, setLayers] = useState<DiLayerVisibility>({
    sRGB: true,
    DisplayP3: true,
    Rec2020: true,
    ACEScg: true,
    lattice: true,
    patches: true,
    projectorBeam: true,
  });

  const viewportRef = useRef<DiViewportHandle | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const calloutRef = useRef<HTMLDivElement | null>(null);

  const t = TRANSLATIONS[lang];

  // Defer below-the-fold chunk cleanly by 220ms so T=0 fetches <= 4 JS bundles (Rule 5)
  useEffect(() => {
    const id = window.setTimeout(() => setMountWorkbench(true), 220);
    return () => window.clearTimeout(id);
  }, []);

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
      if (showDocs) {
        if (event.key === "Escape") {
          setShowDocs(false);
        }
        return;
      }

      if (event.key === "1") {
        setCameraPreset("DUAL_HERO");
      } else if (event.key === "2") {
        setCameraPreset("WALL_WIPE");
      } else if (event.key === "3") {
        setCameraPreset("GAMUT_MACRO");
      } else if (event.key === "4") {
        setCameraPreset("LUT_WARP");
      } else if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (event.key === "r" || event.key === "R") {
        setCameraPreset("DUAL_HERO");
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
  }, [showDocs]);

  const gamutCoverage = useMemo(() => computeGamutCoverage(), []);
  const pipeline = useMemo(() => runGradePipeline(grade, true, 9), [grade]);

  const setTargetDisplay = (targetDisplay: TargetDisplayId) => {
    setGrade((prev) => ({ ...prev, targetDisplay }));
  };

  const handleGradeChange = (next: GradeParameters, presetId?: string) => {
    setGrade(next);
    if (presetId) setActivePresetId(presetId);
  };

  const handleToggleLighting = (mode: DarkroomLightingMode) => {
    setLightingMode(mode);
    if (mode === "tungsten-print") {
      const kodak = CINEMA_LOOK_PRESETS.find((p) => p.id === "kodak-2383");
      if (kodak) {
        setGrade({
          ...kodak.grade,
          exposureEv: 0.45,
          temperatureK: 8600,
          lift: [-0.03, 0.0, 0.02],
          gamma: [1.08, 1.0, 0.91],
          gain: [1.18, 1.04, 0.84],
          saturation: 1.32,
          contrast: 1.24,
        });
        setActivePresetId("kodak-2383");
      }
      setWipeX(0.16);
      setHalation(0.82);
    } else {
      setGrade(INITIAL_STUDIO_GRADE);
      setActivePresetId("teal-amber");
      setWipeX(0.44);
      setHalation(0.36);
    }
  };

  const handleSplitCompare = () => {
    const next = !compareModeActive;
    setCompareModeActive(next);
    if (next) {
      const bleach = CINEMA_LOOK_PRESETS.find((p) => p.id === "bleach-bypass");
      if (bleach) {
        setGrade({
          ...bleach.grade,
          lift: [...bleach.grade.lift],
          gamma: [...bleach.grade.gamma],
          gain: [...bleach.grade.gain],
        });
        setActivePresetId("bleach-bypass");
      }
      setWipeX(0.18);
      setCameraPreset("LUT_WARP");
      setFilmGrain(0.55);
    } else {
      setGrade(INITIAL_STUDIO_GRADE);
      setActivePresetId("teal-amber");
      setWipeX(0.44);
      setCameraPreset("DUAL_HERO");
      setFilmGrain(0.22);
    }
  };

  const toggleLayer = (key: keyof DiLayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyActivityPhase = (phase: CinemaActivityPhaseId, disableAuto: boolean) => {
    const spec = getCinemaPhaseSpec(phase);
    setActivityPhase(phase);
    if (disableAuto) {
      setAutoCycle(false);
    }
    setWipeX(spec.recommendedWipeX);
    if (phase === "log-ingest") {
      setActiveWheel("lift");
      setGrade((prev) => ({ ...prev, workingSpace: "ACEScg" }));
    } else if (phase === "gamut-probe") {
      setActiveWheel("gamma");
      setGrade((prev) => ({ ...prev, targetDisplay: "HDR_PQ_1000" }));
    } else if (phase === "color-grade") {
      setActiveWheel("gamma");
      setGrade({
        ...INITIAL_STUDIO_GRADE,
        exposureEv: 0.22,
        temperatureK: 7300,
        lift: [-0.03, 0.0, 0.03],
        gamma: [1.05, 1.0, 0.94],
        gain: [1.14, 1.03, 0.88],
        saturation: 1.24,
        contrast: 1.18,
      });
      setActivePresetId("teal-amber");
      setHalation(0.46);
    } else {
      setActiveWheel("gain");
      setGrade((prev) => ({
        ...prev,
        targetDisplay: "HDR_PQ_1000",
        contrast: 1.16,
        saturation: 1.2,
      }));
      setHalation(0.42);
    }
  };

  useEffect(() => {
    if (!autoCycle || !isPlaying) return;
    const spec = getCinemaPhaseSpec(activityPhase);
    const id = window.setTimeout(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      const next = getNextCinemaPhase(activityPhase);
      applyActivityPhase(next, false);
    }, Math.round(spec.durationSec * 1000));
    return () => window.clearTimeout(id);
  }, [autoCycle, isPlaying, activityPhase]);

  const activePhaseSpec = getCinemaPhaseSpec(activityPhase);

  const targetLabel = (id: TargetDisplayId) => {
    if (id === "SDR_100") return t.targetSdr100;
    if (id === "HDR_PQ_1000") return t.targetHdr1000;
    return t.targetHdr4000;
  };

  return (
    <div className="studio-shell">
      {/* Compact Top DaVinci Neutral-18%-Grey Mastering Header */}
      <header className="studio-header">
        <div className="brand-cluster">
          <div className="prism-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="24" height="24">
              <polygon points="16,3 29,26 3,26" fill="none" stroke="#f59e0b" strokeWidth="2.1" />
              <polygon
                points="16,9 24,23 8,23"
                fill="#38bdf8"
                fillOpacity="0.22"
                stroke="#38bdf8"
                strokeWidth="1.2"
              />
              <circle cx="16" cy="19" r="2.2" fill="#ec4899" />
            </svg>
          </div>
          <div className="brand-text">
            <div className="brand-title-row">
              <h1>{t.brandTitle}</h1>
              <span className="version-badge">v4.0</span>
            </div>
            <p className="brand-sub">{t.brandSubtitle}</p>
          </div>
          <span className="pipeline-pill">{t.pipelineTag}</span>
          <span className="twin-status-pill" data-testid="twin-status">
            {t.twinStatusTag} · {lightingMode === "d65-mastering" ? "6500K" : "3200K"} · {activePresetId.toUpperCase()}
          </span>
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
            className={`docs-launcher-btn ${showDocs ? "active" : ""}`}
            data-testid="project-docs-launcher"
            onClick={() => {
              setShowShortcuts(false);
              setShowDocs((prev) => !prev);
            }}
            aria-haspopup="dialog"
            aria-expanded={showDocs}
            title={t.docsLauncherTitle}
          >
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
              <path
                d="M3 2.5h6.4L13 6.1v7.4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M9.2 2.6V6h3.4M4.8 8.4h6.4M4.8 11h4.6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
            </svg>
            <span>{t.docsLauncherLabel}</span>
          </button>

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

      {/* Main Above-the-Fold Hero Stage (Left ~74% 3D DI Darkroom + Scopes Dock | Right 324px Grading Console) */}
      <main className="hero-di-grid">
        <div className="hero-stage-column">
          {/* Compact Single-Row DI Stage Controls Bar */}
          <div className="stage-control-bar">
            <div className="cam-preset-group" role="group" aria-label="DI 3D Camera Presets">
              {(
                [
                  { id: "DUAL_HERO" as const, label: t.camDualHero },
                  { id: "WALL_WIPE" as const, label: t.camWallWipe },
                  { id: "GAMUT_MACRO" as const, label: t.camGamutMacro },
                  { id: "LUT_WARP" as const, label: t.camLutWarp },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  className={`cam-btn ${cameraPreset === cam.id ? "active" : ""}`}
                  onClick={() => setCameraPreset(cam.id)}
                >
                  {cam.label}
                </button>
              ))}
            </div>

            <div className="stage-action-group">
              <button
                type="button"
                className={`stage-tool-btn ${lightingMode === "tungsten-print" ? "active" : ""}`}
                onClick={() =>
                  handleToggleLighting(
                    lightingMode === "d65-mastering" ? "tungsten-print" : "d65-mastering",
                  )
                }
              >
                {lightingMode === "d65-mastering" ? t.lightTungsten : t.lightD65}
              </button>

              <button
                type="button"
                className={`stage-tool-btn ${compareModeActive ? "active" : ""}`}
                onClick={handleSplitCompare}
              >
                {t.splitCompareBtn}
              </button>

              <div className="zoom-btn-group" role="group" aria-label="3D Camera Zoom">
                <button
                  type="button"
                  className="zoom-btn"
                  aria-label="Zoom out"
                  onClick={() => viewportRef.current?.zoomBy(1.14)}
                >
                  -
                </button>
                <button
                  type="button"
                  className="zoom-btn"
                  aria-label="Zoom in"
                  onClick={() => viewportRef.current?.zoomBy(0.86)}
                >
                  +
                </button>
              </div>

              <button
                type="button"
                className={`stage-tool-btn ${isPlaying ? "active" : ""}`}
                onClick={() => setIsPlaying((prev) => !prev)}
              >
                {isPlaying ? t.pauseTurntable : t.playTurntable}
              </button>

              <span ref={fpsPillRef} className="fps-telemetry-pill" data-testid="fps-pill">
                60 FPS · 4.5ms | SW
              </span>
            </div>
          </div>

          {/* Wave 18 Compact 4-Phase Living World Choreography Bar + Auto-Cycle Toggle */}
          <div className="activity-director-bar" data-testid="activity-director-bar">
            <div className="director-left">
              <span className="director-title-pill">
                <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                  <circle cx="6" cy="6" r="4.5" fill={activePhaseSpec.accentHex} />
                </svg>
                {t.directorLabel}
              </span>
              <div className="director-phase-group" role="group" aria-label={t.directorLabel}>
                {CINEMA_ACTIVITY_PHASES.map((phaseSpec) => {
                  const isActive = activityPhase === phaseSpec.id;
                  return (
                    <button
                      key={phaseSpec.id}
                      type="button"
                      className={`director-phase-btn ${isActive ? "active" : ""}`}
                      aria-pressed={isActive}
                      data-phase={phaseSpec.id}
                      onClick={() => applyActivityPhase(phaseSpec.id, true)}
                    >
                      <i
                        className="swatch-dot"
                        style={{
                          backgroundColor: isActive ? "#101114" : phaseSpec.accentHex,
                        }}
                      />
                      {lang === "en" ? phaseSpec.labelEn : phaseSpec.labelVi}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="director-right">
              <span className="director-status-note">
                {lang === "en" ? activePhaseSpec.statusEn : activePhaseSpec.statusVi}
              </span>
              <button
                type="button"
                className={`director-auto-btn ${autoCycle ? "active" : ""}`}
                aria-pressed={autoCycle}
                onClick={() => setAutoCycle((prev) => !prev)}
              >
                <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                  <circle
                    cx="6"
                    cy="6"
                    r="3.8"
                    fill={autoCycle ? "#34d399" : "none"}
                    stroke={autoCycle ? "#34d399" : "#848c99"}
                    strokeWidth="1.5"
                  />
                </svg>
                {autoCycle ? t.directorAutoOn : t.directorAutoOff}
              </button>
            </div>
          </div>

          {/* Single Persistent Dominant WebGL2 3D DI Theater Canvas */}
          <DiTheaterViewport
            ref={viewportRef}
            pipeline={pipeline}
            cameraPreset={cameraPreset}
            cameraResetSignal={cameraResetSignal}
            lightingMode={lightingMode}
            wipeX={wipeX}
            halation={halation}
            filmGrain={filmGrain}
            selectedPatchIdx={selectedPatchIdx}
            isPlaying={isPlaying}
            activityPhase={activityPhase}
            autoCycle={autoCycle}
            layers={layers}
            fpsPillRef={fpsPillRef}
            calloutRef={calloutRef}
            onWipeChange={setWipeX}
            onSelectPatch={setSelectedPatchIdx}
            onFocusTrackball={setActiveWheel}
            lang={lang}
            t={t}
          />

          {/* Compact Gamut Layer Chips Row */}
          <div className="layer-toggle-bar">
            {(
              [
                { key: "ACEScg" as const, label: t.layerAcescg, color: "#f59e0b" },
                { key: "Rec2020" as const, label: t.layerRec2020, color: "#06b6d4" },
                { key: "DisplayP3" as const, label: t.layerP3, color: "#ec4899" },
                { key: "sRGB" as const, label: t.layerSrgb, color: "#e5e7eb" },
                { key: "lattice" as const, label: t.layerLattice, color: "#38bdf8" },
                { key: "patches" as const, label: t.layerPatches, color: "#fbbf24" },
                { key: "projectorBeam" as const, label: t.layerBeam, color: "#93c5fd" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                className={`layer-chip ${layers[item.key] ? "on" : "off"}`}
                onClick={() => toggleLayer(item.key)}
              >
                <i className="swatch-dot" style={{ backgroundColor: item.color }} />
                {item.label}
              </button>
            ))}
            <span className="lattice-stat-badge">
              729 LUT · {grade.workingSpace} · {targetLabel(grade.targetDisplay)}
            </span>
          </div>

          {/* Live Bottom Scopes Dock (RGB Parade + OKLab Vectorscope + Luma Histogram) */}
          <LiveScopesDock
            pipeline={pipeline}
            selectedPatchIdx={selectedPatchIdx}
            onSelectPatch={setSelectedPatchIdx}
            t={t}
          />
        </div>

        {/* Right Primary DI Grading Console Rail */}
        <GradingConsole
          grade={grade}
          pipeline={pipeline}
          activePresetId={activePresetId}
          activeWheel={activeWheel}
          wipeX={wipeX}
          halation={halation}
          filmGrain={filmGrain}
          selectedPatchIdx={selectedPatchIdx}
          lang={lang}
          t={t}
          onChange={handleGradeChange}
          onWheelChange={setActiveWheel}
          onWipeChange={setWipeX}
          onHalationChange={setHalation}
          onFilmGrainChange={setFilmGrain}
        />
      </main>

      {/* Below-the-Fold Single Lazy Chunk: Scopes, ColorChecker QC, ACEScct Probe & 33x33x33 .cube Export */}
      <div className="workbench-container">
        {mountWorkbench ? (
          <Suspense fallback={<div className="panel-loading">{t.loadingPanel}</div>}>
            <WorkbenchDeep
              grade={grade}
              pipeline={pipeline}
              gamutCoverage={gamutCoverage}
              selectedPatchIdx={selectedPatchIdx}
              onSelectPatch={setSelectedPatchIdx}
              t={t}
            />
          </Suspense>
        ) : (
          <div className="panel-loading">{t.loadingPanel}</div>
        )}
      </div>

      {/* On-Demand Keyboard Shortcuts Modal (inner .scroll-contain allowed per Rule 12) */}
      {showShortcuts && (
        <aside
          className="shortcut-legend-pill scroll-contain"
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
            <div className="shortcut-item"><kbd>1-4</kbd><span>{t.shortcutCameras}</span></div>
            <div className="shortcut-item"><kbd>Space</kbd><span>{t.shortcutPlayPause}</span></div>
            <div className="shortcut-item"><kbd>R</kbd><span>{t.shortcutResetCam}</span></div>
            <div className="shortcut-item"><kbd>L</kbd><span>{t.shortcutLanguage}</span></div>
            <div className="shortcut-item"><kbd>?</kbd><span>{t.shortcutToggleLegend}</span></div>
          </div>
        </aside>
      )}

      {/* On-Demand Lazy Engineering Dossier Reader (0 bytes at T=0; pauses bg WebGL2 when open) */}
      {showDocs && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer isOpen={showDocs} lang={lang} onClose={() => setShowDocs(false)} />
        </Suspense>
      )}

      <footer className="studio-footer">
        <span>{t.footerLine}</span>
        <span className="mono-val">SMPTE RP-166 #161618 · 33x33x33 IRIDAS .CUBE</span>
      </footer>
    </div>
  );
};

export default App;
