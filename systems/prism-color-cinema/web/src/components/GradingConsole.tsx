import React from "react";
import {
  CINEMA_LOOK_PRESETS,
  ColorSpaceId,
  DEFAULT_GRADE,
  GradeParameters,
  GradePipelineResult,
  SPACE_ORDER,
  TargetDisplayId,
} from "../engine/colorScience";
import { Lang, TranslationStrings } from "../i18n/translations";

interface GradingConsoleProps {
  grade: GradeParameters;
  pipeline: GradePipelineResult;
  lang: Lang;
  t: TranslationStrings;
  onChange: (next: GradeParameters) => void;
}

const TARGET_OPTIONS: readonly TargetDisplayId[] = ["SDR_100", "HDR_PQ_1000", "HDR_PQ_4000"];

export const GradingConsole: React.FC<GradingConsoleProps> = ({
  grade,
  pipeline,
  lang,
  t,
  onChange,
}) => {
  const updateField = <K extends keyof GradeParameters>(key: K, value: GradeParameters[K]) => {
    onChange({ ...grade, [key]: value });
  };

  const updateChannel = (
    group: "lift" | "gamma" | "gain",
    channelIdx: 0 | 1 | 2,
    value: number,
  ) => {
    const nextTuple: [number, number, number] = [...grade[group]];
    nextTuple[channelIdx] = value;
    onChange({ ...grade, [group]: nextTuple });
  };

  const formatTarget = (id: TargetDisplayId) => {
    if (id === "SDR_100") return t.targetSdr100;
    if (id === "HDR_PQ_1000") return t.targetHdr1000;
    return t.targetHdr4000;
  };

  return (
    <aside className="console-panel" aria-label={t.consoleTitle}>
      <div className="console-header">
        <div>
          <h2 className="console-title">{t.consoleTitle}</h2>
          <p className="console-sub">ACEScg AP1 / ASC-CDL v1.2</p>
        </div>
        <button
          type="button"
          className="btn-reset"
          onClick={() =>
            onChange({
              ...DEFAULT_GRADE,
              lift: [0, 0, 0],
              gamma: [1, 1, 1],
              gain: [1, 1, 1],
            })
          }
        >
          {t.consoleReset}
        </button>
      </div>

      {/* Look Presets */}
      <div className="console-section">
        <span className="section-label">{t.consolePresets}</span>
        <div className="preset-grid">
          {CINEMA_LOOK_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="preset-chip"
              onClick={() =>
                onChange({
                  ...preset.grade,
                  lift: [...preset.grade.lift],
                  gamma: [...preset.grade.gamma],
                  gain: [...preset.grade.gain],
                })
              }
            >
              {lang === "en" ? preset.labelEn : preset.labelVi}
            </button>
          ))}
        </div>
      </div>

      {/* Working Space & Mastering Target */}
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

      {/* Primary Continuous Sliders */}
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
            className="kelvin-slider"
            min={3000}
            max={10000}
            step={50}
            value={grade.temperatureK}
            onChange={(e) => updateField("temperatureK", parseFloat(e.target.value))}
          />
        </label>

        <label className="slider-row">
          <div className="slider-meta">
            <span>{t.tintLabel}</span>
            <span className="mono-val">
              {grade.tint >= 0 ? "+" : ""}
              {grade.tint.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={-0.6}
            max={0.6}
            step={0.02}
            value={grade.tint}
            onChange={(e) => updateField("tint", parseFloat(e.target.value))}
          />
        </label>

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

      {/* DaVinci Lift / Gamma / Gain RGB Wheels */}
      <div className="console-section lgg-grid">
        {(
          [
            { key: "lift", title: t.liftTitle, min: -0.25, max: 0.25, step: 0.01 },
            { key: "gamma", title: t.gammaTitle, min: 0.55, max: 1.65, step: 0.01 },
            { key: "gain", title: t.gainTitle, min: 0.5, max: 1.8, step: 0.01 },
          ] as const
        ).map((grp) => (
          <div key={grp.key} className="lgg-card">
            <div className="lgg-title">{grp.title}</div>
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
                  min={grp.min}
                  max={grp.max}
                  step={grp.step}
                  value={grade[grp.key][ch.idx]}
                  onChange={(e) => updateChannel(grp.key, ch.idx, parseFloat(e.target.value))}
                />
                <span className="lgg-val">{grade[grp.key][ch.idx].toFixed(2)}</span>
              </label>
            ))}
          </div>
        ))}
      </div>

      {/* Live ASC-CDL Readout */}
      <div className="console-section cdl-box">
        <div className="section-label">{t.cdlSummaryTitle}</div>
        <div className="cdl-rows">
          <div className="cdl-line">
            <span>{t.cdlSlope}</span>
            <span className="mono-val">
              {pipeline.cdlSlope.map((v) => v.toFixed(3)).join("  ")}
            </span>
          </div>
          <div className="cdl-line">
            <span>{t.cdlOffset}</span>
            <span className="mono-val">
              {pipeline.cdlOffset.map((v) => v.toFixed(3)).join("  ")}
            </span>
          </div>
          <div className="cdl-line">
            <span>{t.cdlPower}</span>
            <span className="mono-val">
              {pipeline.cdlPower.map((v) => v.toFixed(3)).join("  ")}
            </span>
          </div>
          <div className="cdl-line">
            <span>{t.cdlSat}</span>
            <span className="mono-val">{pipeline.cdlSaturation.toFixed(3)}</span>
          </div>
        </div>
      </div>
    </aside>
  );
};
