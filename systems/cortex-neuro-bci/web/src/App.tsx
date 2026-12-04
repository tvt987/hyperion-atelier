import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  analyzeEeg,
  decodeMotorImagery,
  runP300Speller,
  type BandPowers,
  type MentalState,
  type NotchFreq,
} from "./engine/neuroDsp";
import { TRANSLATIONS, type Lang } from "./i18n/translations";

const CorticalViewport3D = lazy(() => import("./components/CorticalViewport3D"));
const SpectralChannelsTab = lazy(() => import("./components/SpectralChannelsTab"));
const MotorP300Tab = lazy(() => import("./components/MotorP300Tab"));
const CalibrationExportTab = lazy(() => import("./components/CalibrationExportTab"));
const CompactWaveformCard = lazy(() =>
  import("./components/EegCharts").then((m) => ({
    default: m.EegWaveformStripSvg,
  })),
);

type TabId = "cortical" | "spectral" | "decoders" | "calibration";

const BAND_COLORS: Record<keyof BandPowers, string> = {
  delta: "#111827",
  theta: "#0d9488",
  alpha: "#6d28d9",
  beta: "#4f46e5",
  gamma: "#e11d48",
};

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>("en");
  const [activeTab, setActiveTab] = useState<TabId>("cortical");
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);

  // Acquisition & DSP controls
  const [mentalState, setMentalState] = useState<MentalState>("left_hand");
  const [enableFilters, setEnableFilters] = useState<boolean>(true);
  const [notchHz, setNotchHz] = useState<NotchFreq>(50);
  const [bandpassHighHz, setBandpassHighHz] = useState<number>(45);
  const [noiseLevel, setNoiseLevel] = useState<number>(0.35);
  const [lineNoiseUv, setLineNoiseUv] = useState<number>(12);
  const [seed, setSeed] = useState<number>(42);
  const [selectedChannel, setSelectedChannel] = useState<string>("C4");

  // Motor Imagery & P300 Decoder controls
  const [intendedClass, setIntendedClass] = useState<"left_hand" | "right_hand" | "rest">("left_hand");
  const [trialDurationSec, setTrialDurationSec] = useState<number>(4.0);
  const [targetSymbol, setTargetSymbol] = useState<string>("C");
  const [flashRepetitions, setFlashRepetitions] = useState<number>(6);
  const [stimulusSoaMs, setStimulusSoaMs] = useState<number>(175);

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
        setActiveTab("cortical");
      } else if (event.key === "2") {
        setActiveTab("spectral");
      } else if (event.key === "3") {
        setActiveTab("decoders");
      } else if (event.key === "4") {
        setActiveTab("calibration");
      } else if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (event.key === "r" || event.key === "R") {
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

  const handleStateSelect = (next: MentalState) => {
    setMentalState(next);
    if (next === "left_hand") {
      setIntendedClass("left_hand");
      setSelectedChannel("C4");
    } else if (next === "right_hand") {
      setIntendedClass("right_hand");
      setSelectedChannel("C3");
    } else if (next === "p300_target") {
      setSelectedChannel("Pz");
    } else if (next === "focus_gamma") {
      setSelectedChannel("Fz");
    } else {
      setIntendedClass("rest");
      setSelectedChannel("Oz");
    }
  };

  const eeg = useMemo(
    () =>
      analyzeEeg({
        mental_state: mentalState,
        sampling_rate_hz: 256,
        duration_sec: 2.0,
        bandpass_low_hz: 0.5,
        bandpass_high_hz: bandpassHighHz,
        notch_hz: notchHz,
        enable_filters: enableFilters,
        noise_level: noiseLevel,
        line_noise_uv: lineNoiseUv,
        seed,
      }),
    [mentalState, bandpassHighHz, notchHz, enableFilters, noiseLevel, lineNoiseUv, seed],
  );

  const miResult = useMemo(
    () =>
      decodeMotorImagery({
        intended_class: intendedClass,
        trial_duration_sec: trialDurationSec,
        noise_level: noiseLevel,
        bandpass_low_hz: 8.0,
        bandpass_high_hz: 30.0,
        seed: seed + 66,
      }),
    [intendedClass, trialDurationSec, noiseLevel, seed],
  );

  const p300Result = useMemo(
    () =>
      runP300Speller({
        target_symbol: targetSymbol,
        flash_repetitions: flashRepetitions,
        stimulus_soa_ms: stimulusSoaMs,
        noise_level: Math.max(0.2, noiseLevel + 0.1),
        seed: seed + 258,
      }),
    [targetSymbol, flashRepetitions, stimulusSoaMs, noiseLevel, seed],
  );

  const corticalMarkerText = useMemo(() => {
    if (mentalState === "p300_target") {
      return `+${p300Result.peak_amplitude_uv.toFixed(1)} uV (Pz)`;
    }
    const c4 = eeg.channels.find((c) => c.name === "C4");
    const c3 = eeg.channels.find((c) => c.name === "C3");
    if (mentalState === "right_hand" && c3) {
      return `C3 ${c3.erd_pct.toFixed(1)}% ERD`;
    }
    if (mentalState === "left_hand" && c4) {
      return `C4 ${c4.erd_pct.toFixed(1)}% ERD`;
    }
    return `${eeg.global_bandpower_uv2[eeg.dominant_band].toFixed(1)} uV2`;
  }, [mentalState, p300Result.peak_amplitude_uv, eeg]);

  const activeItr = mentalState === "p300_target" ? p300Result.itr_bits_per_min : miResult.itr_bits_per_min;
  const activeAcc = mentalState === "p300_target" ? p300Result.speller_accuracy : miResult.estimated_accuracy;

  return (
    <div className="app-shell">
      <header className="clinical-header">
        <div className="header-inner">
          <div className="brand-group">
            <div className="brand-emblem" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="9.5" stroke="#6D28D9" strokeWidth="1.6" />
                <path
                  d="M4.5 12.5H8L10 7.5L13 16.5L15.5 10.5L17 12.5H19.5"
                  stroke="#0D9488"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="13" cy="16.5" r="1.6" fill="#E11D48" />
              </svg>
            </div>
            <div style={{ minWidth: 0 }}>
              <h1 className="brand-title">{t.appTitle}</h1>
              <p className="brand-sub">{t.appSubtitle}</p>
            </div>
          </div>

          <div className="header-meta">
            <span className="clinical-pill">{t.montageBadge}</span>
            <span className="clinical-pill clinical-pill--live">
              <span className="pulse-dot" />
              {t.dspOnline}
            </span>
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
            <div className="lang-switch" role="group" aria-label="Language Switch">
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

        <nav className="tab-rail-wrap" aria-label="Primary Views">
          <div className="tab-rail">
            {(
              [
                ["cortical", t.tabs.cortical],
                ["spectral", t.tabs.spectral],
                ["decoders", t.tabs.decoders],
                ["calibration", t.tabs.calibration],
              ] as Array<[TabId, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`tab-btn ${activeTab === id ? "active" : ""}`}
                aria-selected={activeTab === id}
                onClick={() => setActiveTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="main-workspace">
        {/* Top Clinical KPI Ribbon */}
        <section className="kpi-grid" aria-label="Clinical Telemetry Summary">
          <div className="kpi-card kpi-card--teal">
            <div className="kpi-label">{t.kpis.signalQuality}</div>
            <div className="kpi-value">{eeg.signal_quality_pct.toFixed(1)}%</div>
            <div className="kpi-sub">
              {t.kpis.notchRejection}: -{eeg.notch_attenuation_db.toFixed(1)} dB ({notchHz} Hz)
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">{t.kpis.dominantRhythm}</div>
            <div className="kpi-value">{eeg.dominant_band.toUpperCase()}</div>
            <div className="kpi-sub">
              {t.kpis.peakAlpha}: {eeg.peak_alpha_freq_hz.toFixed(1)} Hz ({eeg.relative_bandpower_pct.alpha.toFixed(1)}%)
            </div>
          </div>

          <div className="kpi-card kpi-card--coral">
            <div className="kpi-label">{t.kpis.corticalMarker}</div>
            <div className="kpi-value">{corticalMarkerText}</div>
            <div className="kpi-sub">
              {t.kpis.impedanceMean}: {eeg.mean_impedance_kohm.toFixed(2)} kOhm
            </div>
          </div>

          <div className="kpi-card kpi-card--slate">
            <div className="kpi-label">{t.kpis.bciThroughput}</div>
            <div className="kpi-value">{activeItr.toFixed(1)} bits/min</div>
            <div className="kpi-sub">
              {t.kpis.decoderAccuracy}: {(activeAcc * 100).toFixed(1)}%
            </div>
          </div>
        </section>

        {/* Tab 01: 3D Cortical Scalp Topography + Acquisition Console */}
        {activeTab === "cortical" && (
          <>
            <section className="grid-cortical">
              <Suspense fallback={<div className="loading-box">Loading 3D Cortical Scalp Topography...</div>}>
                <CorticalViewport3D
                  channels={eeg.channels}
                  arcs={eeg.neural_arcs}
                  mentalState={mentalState}
                  selectedChannel={selectedChannel}
                  onSelectChannel={setSelectedChannel}
                  isPlaying={isPlaying}
                  onTogglePlay={() => setIsPlaying((prev) => !prev)}
                  cameraResetSignal={cameraResetSignal}
                  t={t}
                />
              </Suspense>

              <aside className="lab-card control-section">
                <div className="card-header" style={{ marginBottom: 0 }}>
                  <div>
                    <h2 className="card-title">{t.controls.paradigmConsole}</h2>
                    <p className="card-subtitle">{t.controls.mentalState}</p>
                  </div>
                  <button
                    type="button"
                    className="action-btn"
                    onClick={() => setSeed((s) => (s % 900) + 17)}
                  >
                    {t.controls.randomizeSeed} #{seed}
                  </button>
                </div>

                <div className="state-grid">
                  {(["left_hand", "right_hand", "p300_target", "rest", "focus_gamma"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`state-btn ${
                        st === "p300_target" ? "state-btn--coral" : st === "rest" ? "state-btn--teal" : ""
                      } ${mentalState === st ? "active" : ""}`}
                      style={st === "focus_gamma" ? { gridColumn: "1 / -1" } : undefined}
                      onClick={() => handleStateSelect(st)}
                    >
                      {t.states[st]}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="field-label">
                    <span>{t.controls.dspFilters}</span>
                    <span className="mono-val">0.5-{bandpassHighHz} Hz</span>
                  </div>
                  <div className="btn-row">
                    <button
                      type="button"
                      className={`action-btn ${enableFilters ? "action-btn--primary" : ""}`}
                      style={{ flex: 1 }}
                      onClick={() => setEnableFilters((prev) => !prev)}
                    >
                      {enableFilters ? t.controls.filtersOn : t.controls.filtersOff}
                    </button>
                    <button
                      type="button"
                      className={`action-btn ${notchHz === 50 ? "action-btn--teal" : ""}`}
                      onClick={() => setNotchHz(50)}
                    >
                      50 Hz
                    </button>
                    <button
                      type="button"
                      className={`action-btn ${notchHz === 60 ? "action-btn--teal" : ""}`}
                      onClick={() => setNotchHz(60)}
                    >
                      60 Hz
                    </button>
                  </div>
                </div>

                <div className="grid-two-col" style={{ gap: "14px" }}>
                  <div>
                    <div className="field-label">
                      <span>{t.controls.bandpassRange}</span>
                      <span className="mono-val">{bandpassHighHz} Hz</span>
                    </div>
                    <input
                      type="range"
                      className="range-input"
                      min={30}
                      max={80}
                      step={5}
                      value={bandpassHighHz}
                      onChange={(e) => setBandpassHighHz(parseInt(e.target.value, 10))}
                    />
                  </div>
                  <div>
                    <div className="field-label">
                      <span>{t.controls.noiseLevel}</span>
                      <span className="mono-val">{noiseLevel.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      className="range-input"
                      min={0.1}
                      max={1.5}
                      step={0.05}
                      value={noiseLevel}
                      onChange={(e) => setNoiseLevel(parseFloat(e.target.value))}
                    />
                  </div>
                </div>

                <div>
                  <div className="field-label">
                    <span>{t.controls.lineNoise}</span>
                    <span className="mono-val">{lineNoiseUv} uV</span>
                  </div>
                  <input
                    type="range"
                    className="range-input"
                    min={0}
                    max={30}
                    step={2}
                    value={lineNoiseUv}
                    onChange={(e) => setLineNoiseUv(parseInt(e.target.value, 10))}
                  />
                </div>

                <div>
                  <div className="field-label">
                    <span>{t.controls.bandSummary}</span>
                  </div>
                  <div className="band-list">
                    {(["delta", "theta", "alpha", "beta", "gamma"] as const).map((band) => (
                      <div className="band-row" key={band}>
                        <div className="band-row-top">
                          <span>{t.bands[band]}</span>
                          <span>{eeg.relative_bandpower_pct[band].toFixed(1)}%</span>
                        </div>
                        <div className="bar-track">
                          <div
                            className="bar-fill"
                            style={{
                              width: `${Math.min(100, Math.max(2, eeg.relative_bandpower_pct[band]))}%`,
                              background: BAND_COLORS[band],
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="field-label">
                    <span>{t.controls.activeArcs}</span>
                    <span className="mono-val">{eeg.neural_arcs.length}</span>
                  </div>
                  <div className="table-scroll">
                    <table className="clinical-table">
                      <thead>
                        <tr>
                          <th>{t.controls.arcRoute}</th>
                          <th>{t.controls.arcBand}</th>
                          <th>{t.controls.arcStrength}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {eeg.neural_arcs.slice(0, 4).map((arc) => (
                          <tr key={`${arc.source}-${arc.target}`}>
                            <td className="mono" style={{ fontWeight: 600 }}>
                              {arc.source} -&gt; {arc.target}
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  arc.band === "p300"
                                    ? "badge--coral"
                                    : arc.band === "mu"
                                      ? "badge--teal"
                                      : "badge--violet"
                                }`}
                              >
                                {arc.band.toUpperCase()}
                              </span>
                            </td>
                            <td className="mono">{(arc.strength * 100).toFixed(0)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </aside>
            </section>

            {/* Compact Live 8-Lead Preview Strip below 3D viewport */}
            <section className="lab-card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">{t.spectral.waveformTitle}</h2>
                  <p className="card-subtitle">{t.spectral.waveformSubtitle}</p>
                </div>
                <span className="badge badge--teal">
                  {enableFilters ? t.controls.filtersOn : t.controls.filtersOff}
                </span>
              </div>
              <Suspense fallback={<div className="loading-box">Rendering 8-Lead EEG Strip...</div>}>
                <CompactWaveformCard
                  leads={eeg.waveform_leads}
                  timeMs={eeg.waveform_time_ms}
                  compact
                  t={t}
                />
              </Suspense>
            </section>
          </>
        )}

        {/* Tab 02: Spectral FFT & 64-Channel Matrix */}
        {activeTab === "spectral" && (
          <Suspense fallback={<div className="loading-box">Loading Spectral FFT &amp; 64-Channel Telemetry...</div>}>
            <SpectralChannelsTab
              eeg={eeg}
              selectedChannel={selectedChannel}
              onSelectChannel={setSelectedChannel}
              enableFilters={enableFilters}
              onToggleFilters={() => setEnableFilters((prev) => !prev)}
              t={t}
            />
          </Suspense>
        )}

        {/* Tab 03: Motor Imagery CSP & P300 Speller */}
        {activeTab === "decoders" && (
          <Suspense fallback={<div className="loading-box">Loading Motor Imagery CSP &amp; P300 Speller...</div>}>
            <MotorP300Tab
              miResult={miResult}
              intendedClass={intendedClass}
              onChangeIntendedClass={(cls) => {
                setIntendedClass(cls);
                setMentalState(cls);
              }}
              trialDurationSec={trialDurationSec}
              onChangeTrialDuration={setTrialDurationSec}
              p300Result={p300Result}
              targetSymbol={targetSymbol}
              onChangeTargetSymbol={(sym) => {
                setTargetSymbol(sym);
                setMentalState("p300_target");
              }}
              flashRepetitions={flashRepetitions}
              onChangeFlashReps={setFlashRepetitions}
              stimulusSoaMs={stimulusSoaMs}
              onChangeSoaMs={setStimulusSoaMs}
              t={t}
            />
          </Suspense>
        )}

        {/* Tab 04: Calibration & BIDS Export */}
        {activeTab === "calibration" && (
          <Suspense fallback={<div className="loading-box">Loading Impedance Audit &amp; BIDS v1.9.0 Exporter...</div>}>
            <CalibrationExportTab
              eeg={eeg}
              selectedChannel={selectedChannel}
              onSelectChannel={setSelectedChannel}
              notchHz={notchHz}
              bandpassHighHz={bandpassHighHz}
              mentalState={mentalState}
              seed={seed}
              t={t}
            />
          </Suspense>
        )}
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

      <footer className="clinical-footer">
        <div className="footer-inner">
          <span>{t.footer.engineNote}</span>
          <span>{t.footer.standardsNote}</span>
        </div>
      </footer>
    </div>
  );
};

export default App;
