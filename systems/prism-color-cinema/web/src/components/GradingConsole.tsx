import React from "react";
import {
  CINEMA_LOOK_PRESETS,
  ColorSpaceId,
  DEFAULT_GRADE,
  GradeParameters,
  GradePipelineResult,
  rgbToCssHex,
  SPACE_ORDER,
  TargetDisplayId,
} from "../engine/colorScience";
import { Lang, TranslationStrings } from "../i18n/translations";

export type ActiveWheelId = "lift" | "gamma" | "gain";

interface GradingConsoleProps {
  grade: GradeParameters;
  pipeline: GradePipelineResult;
  activePresetId: string;
  activeWheel: ActiveWheelId;
  wipeX: number;
  halation: number;
  filmGrain: number;
  selectedPatchIdx: number;
  lang: Lang;
  t: TranslationStrings;
  onChange: (next: GradeParameters, presetId?: string) => void;
  onWheelChange: (wheel: ActiveWheelId) => void;
  onWipeChange: (nextWipeX: number) => void;
  onHalationChange: (v: number) => void;
  onFilmGrainChange: (v: number) => void;
}

const TARGET_OPTIONS: readonly TargetDisplayId[] = ["SDR_100", "HDR_PQ_1000", "HDR_PQ_4000"];

const WHEEL_CONFIG: Record<ActiveWheelId, { min: number; max: number; step: number; neutral: number }> = {
  lift: { min: -0.25, max: 0.25, step: 0.01, neutral: 0.0 },
  gamma: { min: 0.55, max: 1.65, step: 0.01, neutral: 1.0 },
  gain: { min: 0.5, max: 1.8, step: 0.01, neutral: 1.0 },
};

export const GradingConsole: React.FC<GradingConsoleProps> = ({
  grade,
  pipeline,
  activePresetId,
  activeWheel,
  wipeX,
  halation,
  filmGrain,
  selectedPatchIdx,
  lang,
  t,
  onChange,
  onWheelChange,
  onWipeChange,
  onHalationChange,
  onFilmGrainChange,
}) => {
  const updateField = <K extends keyof GradeParameters>(key: K, value: GradeParameters[K]) => {
    onChange({ ...grade, [key]: value }, "custom");
  };

  const updateChannel = (group: ActiveWheelId, channelIdx: 0 | 1 | 2, value: number) => {
    const nextTuple: [number, number, number] = [...grade[group]];
    nextTuple[channelIdx] = value;
    onChange({ ...grade, [group]: nextTuple }, "custom");
  };

  const formatTarget = (id: TargetDisplayId) => {
    if (id === "SDR_100") return t.targetSdr100;
    if (id === "HDR_PQ_1000") return t.targetHdr1000;
    return t.targetHdr4000;
  };

  const wheelCfg = WHEEL_CONFIG[activeWheel];
  const wheelVals = grade[activeWheel];
  // Compute 2D color wheel dot indicator offset from RGB deltas around neutral
  const dr = wheelVals[0] - wheelCfg.neutral;
  const dg = wheelVals[1] - wheelCfg.neutral;
  const db = wheelVals[2] - wheelCfg.neutral;
  const wheelScale = activeWheel === "lift" ? 130 : 48;
  const dotX = Math.max(-24, Math.min(24, (dr - 0.5 * dg - 0.5 * db) * wheelScale));
  const dotY = Math.max(-24, Math.min(24, (0.866 * (db - dg)) * wheelScale));

  const selectedPatch = pipeline.patches[selectedPatchIdx] ?? pipeline.patches[0];

  return (
    <aside className="console-panel" aria-label={t.consoleTitle}>
      <div className="console-header">
        <div>
          <h2 className="console-title">{t.consoleTitle}</h2>
          <p className="console-sub">ACEScg AP1 · ASC-CDL v1.2</p>
        </div>
        <button
          type="button"
          className="btn-reset"
          onClick={() => {
            onChange(
              { ...DEFAULT_GRADE, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1] },
              "aces-neutral",
            );
            onWipeChange(0.44);
          }}
        >
          {t.consoleReset}
        </button>
      </div>

      {/* 5 Curated Hollywood Cinema Look Presets */}
      <div className="console-section">
        <span className="section-label">{t.consolePresets}</span>
        <div className="preset-grid">
          {CINEMA_LOOK_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`preset-chip ${activePresetId === preset.id ? "active" : ""}`}
              onClick={() =>
                onChange(
                  {
                    ...preset.grade,
                    lift: [...preset.grade.lift],
                    gamma: [...preset.grade.gamma],
                    gain: [...preset.grade.gain],
                  },
                  preset.id,
                )
              }
            >
              {lang === "en" ? preset.labelEn.replace(" Blockbuster", "").replace(" Print Film", "").replace(" Noir", "").replace(" Specular Master", "") : preset.labelVi.replace("Dien anh ", "").replace("Phim nhua ", "").replace(" Tuong phan cao", "")}
            </button>
          ))}
        </div>
      </div>

      {/* Single-Pass Split-Screen Wipe + Optical Film Pipeline */}
      <div className="console-section optics-box">
        <label className="slider-row">
          <div className="slider-meta">
            <span>{t.wipeLabel}</span>
            <span className="mono-val accent-gold">{Math.round(wipeX * 100)}%</span>
          </div>
          <input
            type="range"
            aria-label={t.wipeLabel}
            min={0.05}
            max={0.95}
            step={0.01}
            value={wipeX}
            onChange={(e) => onWipeChange(parseFloat(e.target.value))}
          />
        </label>
        <div className="two-col-sliders">
          <label className="slider-row">
            <div className="slider-meta">
              <span>{t.halationLabel}</span>
              <span className="mono-val">{Math.round(halation * 100)}%</span>
            </div>
            <input
              type="range"
              aria-label={t.halationLabel}
              min={0}
              max={1}
              step={0.02}
              value={halation}
              onChange={(e) => onHalationChange(parseFloat(e.target.value))}
            />
          </label>
          <label className="slider-row">
            <div className="slider-meta">
              <span>{t.grainLabel}</span>
              <span className="mono-val">{Math.round(filmGrain * 100)}%</span>
            </div>
            <input
              type="range"
              aria-label={t.grainLabel}
              min={0}
              max={1}
              step={0.02}
              value={filmGrain}
              onChange={(e) => onFilmGrainChange(parseFloat(e.target.value))}
            />
          </label>
        </div>
      </div>

      {/* Working Gamut & Display Target */}
      <div className="console-section two-col-selects">
        <label className="field-block">
          <span className="field-label">{t.workingSpaceLabel}</span>
          <select
            className="studio-select"
            value={grade.workingSpace}
            onChange={(e) => updateField("workingSpace", e.target.value as ColorSpaceId)}
          >
            {SPACE_ORDER.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>
        </label>

        <label className="field-block">
          <span className="field-label">{t.targetDisplayLabel}</span>
          <select
            className="studio-select"
            value={grade.targetDisplay}
            onChange={(e) => updateField("targetDisplay", e.target.value as TargetDisplayId)}
          >
            {TARGET_OPTIONS.map((tg) => (
              <option key={tg} value={tg}>
                {formatTarget(tg)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Primary Continuous Grading Sliders */}
      <div className="console-section slider-stack">
        <label className="slider-row">
          <div className="slider-meta">
            <span>{t.exposureLabel}</span>
            <span className="mono-val">
              {grade.exposureEv >= 0 ? "+" : ""}
              {grade.exposureEv.toFixed(2)} EV
            </span>
          </div>
          <input
            type="range"
            min={-2.5}
            max={2.5}
            step={0.05}
            value={grade.exposureEv}
            onChange={(e) => updateField("exposureEv", parseFloat(e.target.value))}
          />
        </label>

        <label className="slider-row">
          <div className="slider-meta">
            <span>{t.temperatureLabel}</span>
            <span className="mono-val">{Math.round(grade.temperatureK)} K</span>
          </div>
          <input
            type="range"
            min={3000}
            max={10000}
            step={50}
            value={grade.temperatureK}
            onChange={(e) => updateField("temperatureK", parseFloat(e.target.value))}
          />
        </label>

        <div className="two-col-sliders">
          <label className="slider-row">
            <div className="slider-meta">
              <span>{t.contrastLabel}</span>
              <span className="mono-val">{grade.contrast.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.8}
              step={0.02}
              value={grade.contrast}
              onChange={(e) => updateField("contrast", parseFloat(e.target.value))}
            />
          </label>
          <label className="slider-row">
            <div className="slider-meta">
              <span>{t.saturationLabel}</span>
              <span className="mono-val">{Math.round(grade.saturation * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={2.2}
              step={0.02}
              value={grade.saturation}
              onChange={(e) => updateField("saturation", parseFloat(e.target.value))}
            />
          </label>
        </div>
      </div>

      {/* Interactive DaVinci Trackball Wheel Deck (Synced with 3D Console Trackballs!) */}
      <div className="console-section wheel-box">
        <div className="wheel-tab-row" role="tablist" aria-label="Trackball wheels">
          {(
            [
              { id: "lift" as const, label: t.liftTitle },
              { id: "gamma" as const, label: t.gammaTitle },
              { id: "gain" as const, label: t.gainTitle },
            ] as const
          ).map((w) => (
            <button
              key={w.id}
              type="button"
              role="tab"
              aria-selected={activeWheel === w.id}
              className={`wheel-tab ${activeWheel === w.id ? "active" : ""}`}
              onClick={() => onWheelChange(w.id)}
            >
              {w.label}
            </button>
          ))}
        </div>

        <div className="wheel-body">
          <svg viewBox="0 0 68 68" className="trackball-svg" aria-hidden="true">
            <circle cx="34" cy="34" r="30" fill="#101114" stroke="#313641" strokeWidth="1.2" />
            <circle cx="34" cy="34" r="18" fill="none" stroke="#232730" strokeDasharray="2 2" />
            <line x1="8" y1="34" x2="60" y2="34" stroke="#232730" strokeWidth="0.9" />
            <line x1="34" y1="8" x2="34" y2="60" stroke="#232730" strokeWidth="0.9" />
            <line x1="34" y1="34" x2={34 + dotX} y2={34 + dotY} stroke="#f59e0b" strokeWidth="1.2" />
            <circle cx={34 + dotX} cy={34 + dotY} r="4.2" fill="#f59e0b" stroke="#101114" strokeWidth="1.2" />
          </svg>

          <div className="wheel-sliders">
            {(
              [
                { label: "R", idx: 0 as const, cls: "ch-r" },
                { label: "G", idx: 1 as const, cls: "ch-g" },
                { label: "B", idx: 2 as const, cls: "ch-b" },
              ] as const
            ).map((ch) => (
              <label key={ch.label} className="lgg-row">
                <span className={`ch-tag ${ch.cls}`}>{ch.label}</span>
                <input
                  type="range"
                  min={wheelCfg.min}
                  max={wheelCfg.max}
                  step={wheelCfg.step}
                  value={wheelVals[ch.idx]}
                  onChange={(e) => updateChannel(activeWheel, ch.idx, parseFloat(e.target.value))}
                />
                <span className="lgg-val">{wheelVals[ch.idx].toFixed(2)}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Live ASC-CDL + Selected MacBeth Patch Audit */}
      <div className="console-section cdl-box">
        <div className="cdl-rows">
          <div className="cdl-line">
            <span>{t.cdlSlope}</span>
            <span className="mono-val">{pipeline.cdlSlope.map((v) => v.toFixed(2)).join(" ")}</span>
          </div>
          <div className="cdl-line">
            <span>{t.cdlOffset}</span>
            <span className="mono-val">{pipeline.cdlOffset.map((v) => v.toFixed(2)).join(" ")}</span>
          </div>
          <div className="cdl-line">
            <span>{t.cdlPower}</span>
            <span className="mono-val">{pipeline.cdlPower.map((v) => v.toFixed(2)).join(" ")}</span>
          </div>
        </div>
        <div className="patch-mini-bar">
          <div className="patch-mini-swatches">
            <span style={{ backgroundColor: rgbToCssHex(selectedPatch.referenceSrgb) }} />
            <span style={{ backgroundColor: rgbToCssHex(selectedPatch.gradedSrgb) }} />
          </div>
          <div className="patch-mini-text">
            <strong>
              #{String(selectedPatch.index).padStart(2, "0")} {selectedPatch.name}
            </strong>
            <span className="mono-val accent-gold">dE00 {selectedPatch.deltaE2000.toFixed(2)}</span>
          </div>
        </div>
      </div>
    </aside>
  );
};
