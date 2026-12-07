import React, {
  Suspense,
  lazy,
  startTransition,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { WorkbenchModuleId } from "./components/WorkbenchDeep";
import {
  analyzeEeg,
  analyzeSpikeSorting,
  butterworthBandpassResponse,
  decodeKalmanCursor,
  decodeMotorImagery,
  runP300Speller,
  type BandPowers,
  type MentalState,
  type NotchFreq,
} from "./engine/neuroDsp";
import type { NeuroCameraPreset } from "./graphics/buildNeuroCortexScene";
import type { NeuroLightingMode } from "./graphics/proceduralPmrem";
import { TRANSLATIONS, type Lang } from "./i18n/translations";

// Wave 19E: Lazy 3D stage keeps T=0 eager parse-blocking JS lean while mounting cleanly at frame 0
const CorticalViewport3D = lazy(() => import("./components/CorticalViewport3D"));
// Single consolidated lazy chunk for ALL below-the-fold labs (Rule 5: <= 5 T=0 chunks)
const WorkbenchDeep = lazy(() => import("./components/WorkbenchDeep"));
// On-demand lazy Engineering Dossier & Markdown reader (zero T=0 eager fetches)
const ProjectDocsDrawer = lazy(() => import("./components/ProjectDocsDrawer"));

const BAND_COLORS: Record<keyof BandPowers, string> = {
  delta: "#0f172a",
  theta: "#0f766e",
  alpha: "#5b21b6",
  beta: "#4338ca",
  gamma: "#be123c",
};

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>("en");
  const [workbenchModule, setWorkbenchModule] = useState<WorkbenchModuleId>("spectral");
  const [workbenchReady, setWorkbenchReady] = useState<boolean>(false);

  // Persistent 3D Stage controls
  const [lightingMode, setLightingMode] = useState<NeuroLightingMode>("daylight");
  const [cameraPreset, setCameraPreset] = useState<NeuroCameraPreset>("hero");
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [tourToggleSignal, setTourToggleSignal] = useState<number>(0);
  const [soundToggleSignal, setSoundToggleSignal] = useState<number>(0);
  const [tourCancelSignal, setTourCancelSignal] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);
  const [docsMounted, setDocsMounted] = useState<boolean>(false);
  const docsOpenRef = useRef<boolean>(false);
  docsOpenRef.current = docsOpen;

  // Acquisition & DSP controls
  const [mentalState, setMentalState] = useState<MentalState>("left_hand");
  const [enableFilters, setEnableFilters] = useState<boolean>(true);
  const [notchHz, setNotchHz] = useState<NotchFreq>(50);
  const [bandpassHighHz, setBandpassHighHz] = useState<number>(45);
  const [noiseLevel, setNoiseLevel] = useState<number>(0.35);
  const lineNoiseUv = 12;
  const [seed, setSeed] = useState<number>(42);
  const [selectedChannel, setSelectedChannel] = useState<string>("C4");
  const [artifactChannels, setArtifactChannels] = useState<string[]>([]);

  // Motor Imagery, P300 & Kalman Prosthetic Decoder controls
  const [intendedClass, setIntendedClass] = useState<"left_hand" | "right_hand" | "rest">("left_hand");
  const [trialDurationSec, setTrialDurationSec] = useState<number>(4.0);
  const [targetSymbol, setTargetSymbol] = useState<string>("C");
  const [flashRepetitions, setFlashRepetitions] = useState<number>(6);
  const [stimulusSoaMs, setStimulusSoaMs] = useState<number>(175);
  const [targetAngleDeg, setTargetAngleDeg] = useState<number>(45);

  const t = TRANSLATIONS[lang];

  // Wave 19E: Defer mounting below-the-fold WorkbenchDeep cleanly past T=0 hero burst;
  // ProjectDocsDrawer stays 100% on-demand (hover/focus/click) with zero T=0 preload!
  useEffect(() => {
    const timer = window.setTimeout(() => {
      startTransition(() => {
        setWorkbenchReady(true);
      });
    }, 180);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (docsOpenRef.current) return;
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
        startTransition(() => setWorkbenchModule("spectral"));
      } else if (event.key === "2") {
        startTransition(() => setWorkbenchModule("kalman"));
      } else if (event.key === "3") {
        startTransition(() => setWorkbenchModule("decoders"));
      } else if (event.key === "4") {
        startTransition(() => setWorkbenchModule("calibration"));
      } else if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (event.key === "r" || event.key === "R") {
        setCameraResetSignal((n) => n + 1);
      } else if (event.key === "t" || event.key === "T") {
        setTourToggleSignal((n) => n + 1);
      } else if (event.key === "m" || event.key === "M") {
        setSoundToggleSignal((n) => n + 1);
      } else if (event.key === "l" || event.key === "L") {
        setLang((prev) => (prev === "en" ? "vi" : "en"));
      } else if (event.key === "?" || (event.key === "/" && event.shiftKey)) {
        event.preventDefault();
        setShowShortcuts((prev) => !prev);
      } else if (event.key === "Escape") {
        setShowShortcuts(false);
        setTourCancelSignal((n) => n + 1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleStateSelect = (next: MentalState) => {
    startTransition(() => {
      setMentalState(next);
      if (next === "left_hand") {
        setIntendedClass("left_hand");
        setSelectedChannel("C4");
        setTargetAngleDeg(135);
      } else if (next === "right_hand") {
        setIntendedClass("right_hand");
        setSelectedChannel("C3");
        setTargetAngleDeg(45);
      } else if (next === "p300_target") {
        setSelectedChannel("Pz");
        setTargetAngleDeg(90);
      } else if (next === "focus_gamma") {
        setSelectedChannel("Fz");
        setTargetAngleDeg(0);
      } else {
        setIntendedClass("rest");
        setSelectedChannel("Oz");
        setTargetAngleDeg(270);
      }
    });
  };

  const handleToggleArtifact = (channelName: string) => {
    startTransition(() => {
      setArtifactChannels((prev) =>
        prev.includes(channelName) ? prev.filter((c) => c !== channelName) : [...prev, channelName],
      );
    });
  };

  // Wave 19E Concurrent Scheduling: defer heavy DSP, Kalman, Utah/1024-ch Spike & EEG band recomputations
  // so slider drags and button presses paint in <16ms INP without main-thread stutter.
  const deferredMentalState = useDeferredValue(mentalState);
  const deferredBandpassHighHz = useDeferredValue(bandpassHighHz);
  const deferredNotchHz = useDeferredValue(notchHz);
  const deferredEnableFilters = useDeferredValue(enableFilters);
  const deferredNoiseLevel = useDeferredValue(noiseLevel);
  const deferredSeed = useDeferredValue(seed);
  const deferredArtifactChannels = useDeferredValue(artifactChannels);
  const deferredIntendedClass = useDeferredValue(intendedClass);
  const deferredTrialDurationSec = useDeferredValue(trialDurationSec);
  const deferredTargetSymbol = useDeferredValue(targetSymbol);
  const deferredFlashRepetitions = useDeferredValue(flashRepetitions);
  const deferredStimulusSoaMs = useDeferredValue(stimulusSoaMs);
  const deferredTargetAngleDeg = useDeferredValue(targetAngleDeg);

  const eeg = useMemo(
    () =>
      analyzeEeg({
        mental_state: deferredMentalState,
        sampling_rate_hz: 256,
        duration_sec: 2.0,
        bandpass_low_hz: 0.5,
        bandpass_high_hz: deferredBandpassHighHz,
        notch_hz: deferredNotchHz,
        enable_filters: deferredEnableFilters,
        noise_level: deferredNoiseLevel,
        line_noise_uv: lineNoiseUv,
        seed: deferredSeed,
        artifact_channels: deferredArtifactChannels,
      }),
    [
      deferredMentalState,
      deferredBandpassHighHz,
      deferredNotchHz,
      deferredEnableFilters,
      deferredNoiseLevel,
      lineNoiseUv,
      deferredSeed,
      deferredArtifactChannels,
    ],
  );

  const miResult = useMemo(
    () =>
      decodeMotorImagery({
        intended_class: deferredIntendedClass,
        trial_duration_sec: deferredTrialDurationSec,
        noise_level: deferredNoiseLevel,
        bandpass_low_hz: 8.0,
        bandpass_high_hz: 30.0,
        seed: deferredSeed + 66,
      }),
    [deferredIntendedClass, deferredTrialDurationSec, deferredNoiseLevel, deferredSeed],
  );

  const p300Result = useMemo(
    () =>
      runP300Speller({
        target_symbol: deferredTargetSymbol,
        flash_repetitions: deferredFlashRepetitions,
        stimulus_soa_ms: deferredStimulusSoaMs,
        noise_level: Math.max(0.2, deferredNoiseLevel + 0.1),
        seed: deferredSeed + 258,
      }),
    [
      deferredTargetSymbol,
      deferredFlashRepetitions,
      deferredStimulusSoaMs,
      deferredNoiseLevel,
      deferredSeed,
    ],
  );

  const kalmanResult = useMemo(
    () =>
      decodeKalmanCursor({
        target_angle_deg: deferredTargetAngleDeg,
        target_radius_mm: 80.0,
        steps: 40,
        dt_sec: 0.05,
        noise_level: deferredNoiseLevel,
        seed: deferredSeed + 1984,
      }),
    [deferredTargetAngleDeg, deferredNoiseLevel, deferredSeed],
  );

  const spikeResult = useMemo(
    () =>
      analyzeSpikeSorting({
        mental_state: deferredMentalState,
        noise_level: deferredNoiseLevel,
        thread_count: 64,
        sites_per_thread: 16,
        seed: deferredSeed + 982,
      }),
    [deferredMentalState, deferredNoiseLevel, deferredSeed],
  );

  const butterworthResult = useMemo(
    () =>
      butterworthBandpassResponse({
        low_hz: 8.0,
        high_hz: Math.min(deferredBandpassHighHz, 45),
        sampling_rate_hz: 256,
        notch_hz: deferredEnableFilters ? deferredNotchHz : null,
      }),
    [deferredBandpassHighHz, deferredNotchHz, deferredEnableFilters],
  );

  const corticalMarkerText = useMemo(() => {
    if (mentalState === "p300_target") {
      return `+${p300Result.peak_amplitude_uv.toFixed(1)} uV`;
    }
    const c4 = eeg.channels.find((c) => c.name === "C4");
    const c3 = eeg.channels.find((c) => c.name === "C3");
    if (mentalState === "right_hand" && c3) {
      return `C3 ${c3.erd_pct.toFixed(0)}%`;
    }
    if (mentalState === "left_hand" && c4) {
      return `C4 ${c4.erd_pct.toFixed(0)}%`;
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
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="9.5" stroke="#5B21B6" strokeWidth="1.7" />
                <path
                  d="M4.5 12.5H8L10 7.5L13 16.5L15.5 10.5L17 12.5H19.5"
                  stroke="#0F766E"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="13" cy="16.5" r="1.7" fill="#BE123C" />
              </svg>
            </div>
            <div className="brand-copy">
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
              className={`docs-launcher-btn ${docsOpen ? "active" : ""}`}
              data-testid="project-docs-launcher"
              onMouseEnter={() => {
                void import("./components/ProjectDocsDrawer");
              }}
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: true } }),
                );
                setDocsMounted(true);
                setDocsOpen(true);
              }}
              aria-haspopup="dialog"
              aria-expanded={docsOpen}
              title={t.docs.modalTitle}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M6 3.5h8.5L19 8v12.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-16a1 1 0 0 1 1-1Z"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                />
                <path
                  d="M14 3.5V8h5M8.5 12h7M8.5 15.5h7M8.5 19h4.5"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>{t.docs.launcherLabel}</span>
            </button>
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
      </header>

      <main className="main-workspace">
        {/* Persistent Above-the-Fold Hero Split: AAA 3D Cortex (>=66% width x >=610px) + Studio Rail */}
        <section className="hero-studio-grid" aria-label="3D Cortical Neuro-BCI Observatory">
          <Suspense
            fallback={
              <div className="stage-card stage-card--loading">
                <div className="stage-viewport-frame stage-viewport-frame--loading" data-testid="hero-3d-stage">
                  <div className="stage-loading-copy">Initializing 3D Cortical Neuro-BCI Observatory...</div>
                </div>
              </div>
            }
          >
            <CorticalViewport3D
              channels={eeg.channels}
              arcs={eeg.neural_arcs}
              mentalState={mentalState}
              selectedChannel={selectedChannel}
              artifactChannels={artifactChannels}
              onSelectChannel={setSelectedChannel}
              onToggleArtifact={handleToggleArtifact}
              lightingMode={lightingMode}
              onToggleLighting={() =>
                setLightingMode((prev) => (prev === "daylight" ? "darkfield" : "daylight"))
              }
              cameraPreset={cameraPreset}
              onChangeCameraPreset={setCameraPreset}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((prev) => !prev)}
              cameraResetSignal={cameraResetSignal}
              docsOpen={docsOpen}
              tourToggleSignal={tourToggleSignal}
              soundToggleSignal={soundToggleSignal}
              tourCancelSignal={tourCancelSignal}
              t={t}
            />
          </Suspense>

          <aside className="inspector-rail" aria-label={t.controls.paradigmConsole}>
            {/* 1. Paradigm Console */}
            <div className="rail-head">
              <div>
                <h2 className="rail-title">{t.controls.paradigmConsole}</h2>
                <p className="rail-subtitle">{t.controls.mentalState}</p>
              </div>
              <button
                type="button"
                className="action-btn action-btn--compact"
                onClick={() => startTransition(() => setSeed((s) => (s % 900) + 17))}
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

            {/* 2. Compact 4-KPI Clinical Strip */}
            <div className="rail-kpi-grid">
              <div className="rail-kpi rail-kpi--teal">
                <div className="rail-kpi-label">{t.kpis.signalQuality}</div>
                <div className="rail-kpi-value">{eeg.signal_quality_pct.toFixed(1)}%</div>
                <div className="rail-kpi-sub">-{eeg.notch_attenuation_db.toFixed(1)} dB ({notchHz}Hz)</div>
              </div>
              <div className="rail-kpi rail-kpi--coral">
                <div className="rail-kpi-label">{t.kpis.corticalMarker}</div>
                <div className="rail-kpi-value">{corticalMarkerText}</div>
                <div className="rail-kpi-sub">{eeg.mean_impedance_kohm.toFixed(1)} kOhm</div>
              </div>
              <div className="rail-kpi">
                <div className="rail-kpi-label">{t.kpis.dominantRhythm}</div>
                <div className="rail-kpi-value">{eeg.dominant_band.toUpperCase()}</div>
                <div className="rail-kpi-sub">{eeg.peak_alpha_freq_hz.toFixed(1)} Hz Alpha</div>
              </div>
              <div className="rail-kpi rail-kpi--slate">
                <div className="rail-kpi-label">{t.kpis.bciThroughput}</div>
                <div className="rail-kpi-value">{activeItr.toFixed(1)} bpm</div>
                <div className="rail-kpi-sub">{(activeAcc * 100).toFixed(1)}% {t.kpis.decoderAccuracy}</div>
              </div>
            </div>

            {/* 3. Zero-Phase RBJ Biquad Filter Chain */}
            <div className="rail-block">
              <div className="field-label">
                <span>{t.controls.dspFilters}</span>
                <span className="mono-val">0.5-{bandpassHighHz} Hz</span>
              </div>
              <div className="btn-row">
                <button
                  type="button"
                  className={`action-btn action-btn--compact ${enableFilters ? "action-btn--primary" : ""}`}
                  style={{ flex: 1 }}
                  onClick={() => startTransition(() => setEnableFilters((prev) => !prev))}
                >
                  {enableFilters ? t.controls.filtersOn : t.controls.filtersOff}
                </button>
                <button
                  type="button"
                  className={`action-btn action-btn--compact ${notchHz === 50 ? "action-btn--teal" : ""}`}
                  onClick={() => startTransition(() => setNotchHz(50))}
                >
                  50 Hz
                </button>
                <button
                  type="button"
                  className={`action-btn action-btn--compact ${notchHz === 60 ? "action-btn--teal" : ""}`}
                  onClick={() => startTransition(() => setNotchHz(60))}
                >
                  60 Hz
                </button>
              </div>
            </div>

            <div className="rail-slider-pair">
              <div>
                <div className="field-label">
                  <span>{t.controls.bandpassRange}</span>
                  <span className="mono-val">{bandpassHighHz} Hz</span>
                </div>
                <input
                  type="range"
                  className="range-input"
                  aria-label={t.controls.bandpassRange}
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
                  aria-label={t.controls.noiseLevel}
                  min={0.1}
                  max={1.5}
                  step={0.05}
                  value={noiseLevel}
                  onChange={(e) => setNoiseLevel(parseFloat(e.target.value))}
                />
              </div>
            </div>

            {/* 4. Compact Live Kalman Prosthetic Intent Summary */}
            <div className="rail-kalman-card">
              <div className="field-label" style={{ marginBottom: "4px" }}>
                <span>Kalman 2D Intent ({targetAngleDeg} deg)</span>
                <span className="mono-val">K_v {kalmanResult.steady_state_gain_vel.toFixed(3)}</span>
              </div>
              <div className="rail-kalman-metrics">
                <span>MSE {kalmanResult.trajectory_mse_mm2.toFixed(1)} mm2</span>
                <span>SNR {spikeResult.mean_snr_db.toFixed(1)} dB</span>
                <button
                  type="button"
                  className="rail-jump-btn"
                  onClick={() => {
                    startTransition(() => {
                      setWorkbenchModule("kalman");
                      setWorkbenchReady(true);
                    });
                    const el = document.getElementById("clinical-workbench");
                    el?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                >
                  Kalman Lab
                </button>
              </div>
            </div>

            {/* 5. Global Spectral Bandpower Bars */}
            <div className="rail-block">
              <div className="field-label">
                <span>{t.controls.bandSummary}</span>
                <span className="mono-val">256-pt Welch</span>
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
          </aside>
        </section>

        {/* Below-the-Fold Unified Deep Clinical Workbench (single lazy chunk workbench-deep) */}
        {workbenchReady ? (
          <Suspense fallback={<div className="loading-box">Initializing Clinical Neuro-DSP Workbench...</div>}>
            <WorkbenchDeep
              activeModule={workbenchModule}
              onChangeModule={(mod) => startTransition(() => setWorkbenchModule(mod))}
              eeg={eeg}
              selectedChannel={selectedChannel}
              onSelectChannel={(ch) => startTransition(() => setSelectedChannel(ch))}
              enableFilters={enableFilters}
              onToggleFilters={() => startTransition(() => setEnableFilters((prev) => !prev))}
              notchHz={notchHz}
              bandpassHighHz={bandpassHighHz}
              mentalState={mentalState}
              seed={seed}
              miResult={miResult}
              intendedClass={intendedClass}
              onChangeIntendedClass={(cls) => {
                startTransition(() => {
                  setIntendedClass(cls);
                  setMentalState(cls);
                });
              }}
              trialDurationSec={trialDurationSec}
              onChangeTrialDuration={setTrialDurationSec}
              p300Result={p300Result}
              targetSymbol={targetSymbol}
              onChangeTargetSymbol={(sym) => {
                startTransition(() => {
                  setTargetSymbol(sym);
                  setMentalState("p300_target");
                });
              }}
              flashRepetitions={flashRepetitions}
              onChangeFlashReps={setFlashRepetitions}
              stimulusSoaMs={stimulusSoaMs}
              onChangeSoaMs={setStimulusSoaMs}
              kalmanResult={kalmanResult}
              targetAngleDeg={targetAngleDeg}
              onChangeTargetAngle={setTargetAngleDeg}
              spikeResult={spikeResult}
              butterworthResult={butterworthResult}
              t={t}
            />
          </Suspense>
        ) : (
          <div id="clinical-workbench" className="loading-box" style={{ minHeight: "520px" }}>
            Preparing Spectral FFT, Kalman Decoder, CSP &amp; BIDS Clinical Workbench...
          </div>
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
            <div className="shortcut-item"><kbd>T</kbd><span>{t.shortcuts.tour}</span></div>
            <div className="shortcut-item"><kbd>M</kbd><span>{t.shortcuts.sound}</span></div>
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

      {docsMounted && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            isOpen={docsOpen}
            onClose={() => setDocsOpen(false)}
            lang={lang}
            t={t}
          />
        </Suspense>
      )}
    </div>
  );
};

export default App;
