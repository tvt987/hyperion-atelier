import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  computeAuvSwathAndBudget,
  computeSoundSpeedProfile,
  exportBathymetryBundle,
  traceAcousticRays,
  type OceanProvince,
  type SitePreset,
  type SpreadingMode,
} from "./engine/sonarAcoustics";
import { TRANSLATIONS, type Language } from "./i18n/translations";
import type { CameraPreset } from "./components/BathymetryCanvas3D";

const Swath3DTab = lazy(() => import("./components/Swath3DTab"));
const SofarRaysTab = lazy(() => import("./components/SofarRaysTab"));
const SonarBudgetTab = lazy(() => import("./components/SonarBudgetTab"));
const MissionExportTab = lazy(() => import("./components/MissionExportTab"));

type TabId = "swath3d" | "sofarRays" | "sonarBudget" | "missionExport";

export default function App() {
  const [lang, setLang] = useState<Language>("en");
  const [activeTab, setActiveTab] = useState<TabId>("swath3d");
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("TRENCH");
  const [cameraResetSignal, setCameraResetSignal] = useState(0);
  const [scanning, setScanning] = useState(true);
  const [showShortcuts, setShowShortcuts] = useState(false);

  // Shared oceanographic & AUV sonar state
  const [sitePreset, setSitePreset] = useState<SitePreset>("MARIANA_HYDROTHERMAL");
  const [auvAltitudeM, setAuvAltitudeM] = useState(125);
  const [swathAngleDeg, setSwathAngleDeg] = useState(122);
  const [auvSpeedMs, setAuvSpeedMs] = useState(2.1);

  // SOFAR & Mackenzie SSP controls
  const [province, setProvince] = useState<OceanProvince>("PACIFIC_TEMPERATE");
  const [sourceDepthM, setSourceDepthM] = useState(980);
  const [fanHalfAngleDeg, setFanHalfAngleDeg] = useState(13);
  const [maxRangeKm, setMaxRangeKm] = useState(40);
  const [surfaceTempC, setSurfaceTempC] = useState(22.0);
  const [mixedLayerDepthM, setMixedLayerDepthM] = useState(85);

  // Active Sonar Budget & Thorp absorption controls
  const [frequencyKhz, setFrequencyKhz] = useState(120);
  const [sourceLevelDb, setSourceLevelDb] = useState(224);
  const [targetStrengthDb, setTargetStrengthDb] = useState(-12);
  const [seaState, setSeaState] = useState(3);
  const [directivityIndexDb, setDirectivityIndexDb] = useState(22);
  const [detectionThresholdDb, setDetectionThresholdDb] = useState(12);
  const [targetRangeM, setTargetRangeM] = useState(520);
  const [spreadingMode, setSpreadingMode] = useState<SpreadingMode>("SPHERICAL");

  // Mission planner & export controls
  const [gridSize, setGridSize] = useState(24);
  const [extentM, setExtentM] = useState(1200);
  const [overlapPct, setOverlapPct] = useState(20);
  const [batteryKwh, setBatteryKwh] = useState(48);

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
        setActiveTab("swath3d");
      } else if (event.key === "2") {
        setActiveTab("sofarRays");
      } else if (event.key === "3") {
        setActiveTab("sonarBudget");
      } else if (event.key === "4") {
        setActiveTab("missionExport");
      } else if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        setScanning((prev) => !prev);
      } else if (event.key === "r" || event.key === "R") {
        setCameraPreset("TRENCH");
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

  const ssp = useMemo(
    () =>
      computeSoundSpeedProfile({
        province,
        maxDepthM: 4000,
        depthStepM: 100,
        surfaceTempC,
        mixedLayerDepthM,
      }),
    [province, surfaceTempC, mixedLayerDepthM]
  );

  const rayTrace = useMemo(
    () =>
      traceAcousticRays({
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

  const auvResult = useMemo(
    () =>
      computeAuvSwathAndBudget({
        sitePreset,
        frequencyKhz,
        sourceLevelDb,
        targetStrengthDb,
        seaState,
        directivityIndexDb,
        detectionThresholdDb,
        targetRangeM,
        spreadingMode,
        auvAltitudeM,
        swathAngleDeg,
        auvSpeedMs,
        overlapPct,
        batteryKwh,
        localSoundSpeedMs: ssp.bottomSpeedMs,
      }),
    [
      sitePreset,
      frequencyKhz,
      sourceLevelDb,
      targetStrengthDb,
      seaState,
      directivityIndexDb,
      detectionThresholdDb,
      targetRangeM,
      spreadingMode,
      auvAltitudeM,
      swathAngleDeg,
      auvSpeedMs,
      overlapPct,
      batteryKwh,
      ssp.bottomSpeedMs,
    ]
  );

  const exportBundle = useMemo(
    () =>
      exportBathymetryBundle({
        sitePreset,
        gridSize,
        extentM,
        auvAltitudeM,
        swathAngleDeg,
        overlapPct,
      }),
    [sitePreset, gridSize, extentM, auvAltitudeM, swathAngleDeg, overlapPct]
  );

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "swath3d", label: t.tabs.swath3d },
    { id: "sofarRays", label: t.tabs.sofarRays },
    { id: "sonarBudget", label: t.tabs.sonarBudget },
    { id: "missionExport", label: t.tabs.missionExport },
  ];

  return (
    <div className="abyss-shell">
      <header className="command-header">
        <div className="header-inner">
          <div className="brand-block">
            <div className="sonar-emblem" aria-hidden="true">
              <svg viewBox="0 0 36 36" width="34" height="34">
                <circle cx="18" cy="18" r="16" fill="none" stroke="#06B6D4" strokeWidth="1.4" opacity="0.45" />
                <circle cx="18" cy="18" r="10.5" fill="none" stroke="#14B8A6" strokeWidth="1.4" opacity="0.7" />
                <circle cx="18" cy="18" r="4.5" fill="none" stroke="#F59E0B" strokeWidth="1.6" />
                <path d="M18 18 L31 9 A16 16 0 0 1 32 23 Z" fill="rgba(6, 182, 212, 0.28)" />
                <circle cx="18" cy="18" r="2.2" fill="#06B6D4" />
              </svg>
            </div>
            <div className="brand-text">
              <div className="brand-row">
                <h1 className="brand-title">{t.brandTitle}</h1>
                <span className="version-badge mono">{t.badgeVersion}</span>
              </div>
              <p className="brand-subtitle">{t.brandSubtitle}</p>
            </div>
          </div>

          <div className="header-right">
            <div className="telemetry-strip mono">
              <div className="tele-cell">
                <span className="tele-label">{t.telemetryDepthLabel}</span>
                <span className="tele-val accent-cyan">
                  {auvResult.swathGeometry.nadirSeabedDepthM.toFixed(0)} m
                </span>
              </div>
              <div className="tele-cell">
                <span className="tele-label">{t.telemetrySofarLabel}</span>
                <span className="tele-val accent-amber">
                  {ssp.sofarAxisDepthM.toFixed(0)} m
                </span>
              </div>
              <div className="tele-cell">
                <span className="tele-label">{t.telemetryFreqLabel}</span>
                <span className="tele-val accent-teal">{frequencyKhz} kHz</span>
              </div>
            </div>

            <button
              type="button"
              className={`shortcut-trigger-btn ${showShortcuts ? "active" : ""}`}
              onClick={() => setShowShortcuts((prev) => !prev)}
              aria-expanded={showShortcuts}
              aria-label={t.shortcuts.title}
              title={`${t.shortcuts.title} (?)`}
            >
              ?
            </button>

            <div className="lang-toggle" role="group" aria-label="Language toggle">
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
        </div>

        <nav className="nav-rail" aria-label="Echo Sonar Modules">
          <div className="nav-inner">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`nav-tab ${activeTab === tab.id ? "active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="main-workspace">
        <Suspense
          fallback={
            <div className="panel loading-panel mono">
              LOADING ACOUSTIC MODULE...
            </div>
          }
        >
          {activeTab === "swath3d" && (
            <Swath3DTab
              sitePreset={sitePreset}
              setSitePreset={setSitePreset}
              auvAltitudeM={auvAltitudeM}
              setAuvAltitudeM={setAuvAltitudeM}
              swathAngleDeg={swathAngleDeg}
              setSwathAngleDeg={setSwathAngleDeg}
              frequencyKhz={frequencyKhz}
              setFrequencyKhz={setFrequencyKhz}
              auvSpeedMs={auvSpeedMs}
              setAuvSpeedMs={setAuvSpeedMs}
              cameraPreset={cameraPreset}
              setCameraPreset={setCameraPreset}
              cameraResetSignal={cameraResetSignal}
              scanning={scanning}
              onToggleScanning={() => setScanning((prev) => !prev)}
              auvResult={auvResult}
              t={t}
            />
          )}

          {activeTab === "sofarRays" && (
            <SofarRaysTab
              province={province}
              setProvince={setProvince}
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
              ssp={ssp}
              rayTrace={rayTrace}
              t={t}
            />
          )}

          {activeTab === "sonarBudget" && (
            <SonarBudgetTab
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
              budget={auvResult.sonarBudget}
              t={t}
            />
          )}

          {activeTab === "missionExport" && (
            <MissionExportTab
              gridSize={gridSize}
              setGridSize={setGridSize}
              extentM={extentM}
              setExtentM={setExtentM}
              overlapPct={overlapPct}
              setOverlapPct={setOverlapPct}
              batteryKwh={batteryKwh}
              setBatteryKwh={setBatteryKwh}
              auvResult={auvResult}
              bundle={exportBundle}
              t={t}
            />
          )}
        </Suspense>
      </main>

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
            <div className="shortcut-item"><kbd>L</kbd><span>{t.shortcuts.language}</span></div>
            <div className="shortcut-item"><kbd>?</kbd><span>{t.shortcuts.toggleLegend}</span></div>
          </div>
        </aside>
      )}

      <footer className="abyss-footer">
        <div className="footer-inner mono">
          <span>{t.footer.physicsNote}</span>
          <span>{t.footer.securityNote}</span>
        </div>
      </footer>
    </div>
  );
}
