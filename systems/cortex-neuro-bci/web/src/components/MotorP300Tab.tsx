import React, { useState } from "react";
import type { MotorImageryResult, P300SpellerResult } from "../engine/neuroDsp";
import type { Translations } from "../i18n/translations";
import { P300ErpCurveSvg } from "./EegCharts";

interface MotorP300TabProps {
  miResult: MotorImageryResult;
  intendedClass: "left_hand" | "right_hand" | "rest";
  onChangeIntendedClass: (cls: "left_hand" | "right_hand" | "rest") => void;
  trialDurationSec: number;
  onChangeTrialDuration: (sec: number) => void;
  p300Result: P300SpellerResult;
  targetSymbol: string;
  onChangeTargetSymbol: (sym: string) => void;
  flashRepetitions: number;
  onChangeFlashReps: (k: number) => void;
  stimulusSoaMs: number;
  onChangeSoaMs: (ms: number) => void;
  t: Translations;
}

const MotorP300Tab: React.FC<MotorP300TabProps> = ({
  miResult,
  intendedClass,
  onChangeIntendedClass,
  trialDurationSec,
  onChangeTrialDuration,
  p300Result,
  targetSymbol,
  onChangeTargetSymbol,
  flashRepetitions,
  onChangeFlashReps,
  stimulusSoaMs,
  onChangeSoaMs,
  t,
}) => {
  const [spelledStream, setSpelledStream] = useState<string>("CORTEX_");

  const classLabel = (cls: "left_hand" | "right_hand" | "rest") => {
    if (cls === "left_hand") return t.states.left_hand;
    if (cls === "right_hand") return t.states.right_hand;
    return t.states.rest;
  };

  return (
    <div className="grid-two-col">
      {/* Left: Motor Imagery CSP Decoder */}
      <div className="lab-card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">{t.decoders.cspTitle}</h2>
            <p className="card-subtitle">{t.decoders.cspSubtitle}</p>
          </div>
          <span className={`badge ${miResult.is_correct ? "badge--teal" : "badge--coral"}`}>
            {miResult.is_correct ? t.decoders.matchPass : t.decoders.matchMiss}
          </span>
        </div>

        <div>
          <div className="field-label">
            <span>{t.decoders.intendedTask}</span>
            <span className="mono-val">{classLabel(miResult.predicted_class)}</span>
          </div>
          <div className="btn-row">
            {(["left_hand", "right_hand", "rest"] as const).map((cls) => (
              <button
                key={cls}
                type="button"
                className={`state-btn ${intendedClass === cls ? "active" : ""}`}
                style={{ flex: "1 1 110px", textAlign: "center" }}
                onClick={() => onChangeIntendedClass(cls)}
              >
                {classLabel(cls)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="field-label">
            <span>{t.decoders.trialDuration}</span>
            <span className="mono-val">{trialDurationSec.toFixed(1)} s</span>
          </div>
          <input
            type="range"
            className="range-input"
            min={1.5}
            max={8.0}
            step={0.5}
            value={trialDurationSec}
            onChange={(e) => onChangeTrialDuration(parseFloat(e.target.value))}
          />
        </div>

        <div className="mini-stat-grid mini-stat-grid--3">
          <div className="mini-stat">
            <div className="mini-stat-label">{t.decoders.c3Erd}</div>
            <div
              className="mini-stat-val"
              style={{ color: miResult.c3_mu_erd_pct < -20 ? "var(--accent-coral)" : "var(--ink-primary)" }}
            >
              {miResult.c3_mu_erd_pct > 0 ? `+${miResult.c3_mu_erd_pct}` : miResult.c3_mu_erd_pct}%
            </div>
          </div>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.decoders.c4Erd}</div>
            <div
              className="mini-stat-val"
              style={{ color: miResult.c4_mu_erd_pct < -20 ? "var(--accent-coral)" : "var(--ink-primary)" }}
            >
              {miResult.c4_mu_erd_pct > 0 ? `+${miResult.c4_mu_erd_pct}` : miResult.c4_mu_erd_pct}%
            </div>
          </div>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.decoders.lateralityIndex}</div>
            <div className="mini-stat-val" style={{ color: "var(--accent-violet)" }}>
              {miResult.laterality_index > 0 ? `+${miResult.laterality_index.toFixed(2)}` : miResult.laterality_index.toFixed(2)}
            </div>
          </div>
        </div>

        <div className="mini-stat-grid">
          <div className="mini-stat">
            <div className="mini-stat-label">{t.kpis.decoderAccuracy}</div>
            <div className="mini-stat-val">{(miResult.estimated_accuracy * 100).toFixed(1)}%</div>
          </div>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.decoders.wolpawItr}</div>
            <div className="mini-stat-val" style={{ color: "var(--accent-teal)" }}>
              {miResult.itr_bits_per_min.toFixed(2)} bits/min
            </div>
          </div>
        </div>

        <div>
          <div className="field-label">
            <span>{t.decoders.classProbabilities}</span>
          </div>
          <div className="band-list">
            {(["left_hand", "right_hand", "rest"] as const).map((cls) => {
              const prob = miResult.probabilities[cls] * 100;
              const color = cls === "left_hand" ? "#6d28d9" : cls === "right_hand" ? "#e11d48" : "#0d9488";
              return (
                <div className="band-row" key={cls}>
                  <div className="band-row-top">
                    <span>{classLabel(cls)}</span>
                    <strong>{prob.toFixed(1)}%</strong>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${Math.max(1, prob)}%`, background: color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <div className="field-label">
            <span>{t.decoders.cspWeightsTitle}</span>
          </div>
          <div className="table-scroll">
            <table className="clinical-table">
              <thead>
                <tr>
                  <th>{t.spectral.colChannel}</th>
                  <th>{t.decoders.colWeightLeft}</th>
                  <th>{t.decoders.colWeightRight}</th>
                  <th>{t.spectral.colErd}</th>
                </tr>
              </thead>
              <tbody>
                {miResult.csp_weights.map((w) => (
                  <tr key={w.channel}>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {w.channel}
                    </td>
                    <td className="mono">{w.weight_left_mi.toFixed(3)}</td>
                    <td className="mono">{w.weight_right_mi.toFixed(3)}</td>
                    <td className="mono">{w.erd_pct > 0 ? `+${w.erd_pct.toFixed(1)}` : w.erd_pct.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right: Farwell-Donchin P300 6x6 Oddball Speller & ERP Curve */}
      <div className="lab-card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">{t.decoders.p300Title}</h2>
            <p className="card-subtitle">{t.decoders.p300Subtitle}</p>
          </div>
          <span className="badge badge--coral">
            {t.decoders.decodedChar}: {p300Result.decoded_symbol} ({(p300Result.confidence * 100).toFixed(1)}%)
          </span>
        </div>

        <div className="p300-matrix" role="grid" aria-label={t.decoders.p300Title}>
          {p300Result.matrix.map((row, rIdx) =>
            row.map((cell, cIdx) => {
              const isDecoded = rIdx === p300Result.decoded_row && cIdx === p300Result.decoded_col;
              const isFlashAxis = rIdx === p300Result.decoded_row || cIdx === p300Result.decoded_col;
              return (
                <button
                  key={`${rIdx}-${cIdx}`}
                  type="button"
                  className={`p300-cell ${isDecoded ? "decoded" : isFlashAxis ? "flash-axis" : ""}`}
                  aria-pressed={cell === targetSymbol}
                  onClick={() => onChangeTargetSymbol(cell)}
                >
                  {cell}
                </button>
              );
            }),
          )}
        </div>
        <div style={{ fontSize: "11px", color: "var(--ink-muted)" }}>{t.decoders.matrixHint}</div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <div
            style={{
              flex: 1,
              minWidth: "150px",
              padding: "6px 10px",
              borderRadius: "7px",
              border: "1px solid var(--border-hairline)",
              background: "var(--bg-canvas)",
              fontFamily: "var(--font-mono)",
              fontSize: "13px",
              fontWeight: 700,
              letterSpacing: "0.08em",
            }}
          >
            {spelledStream || "_"}
          </div>
          <button
            type="button"
            className="action-btn action-btn--primary"
            onClick={() => setSpelledStream((prev) => `${prev}${p300Result.decoded_symbol}`)}
          >
            {t.decoders.appendDecoded} ({p300Result.decoded_symbol})
          </button>
          <button type="button" className="action-btn" onClick={() => setSpelledStream("")}>
            {t.decoders.clearBuffer}
          </button>
        </div>

        <div className="grid-two-col" style={{ gap: "10px" }}>
          <div>
            <div className="field-label">
              <span>{t.decoders.flashReps}</span>
              <span className="mono-val">{flashRepetitions}x</span>
            </div>
            <input
              type="range"
              className="range-input"
              min={1}
              max={15}
              step={1}
              value={flashRepetitions}
              onChange={(e) => onChangeFlashReps(parseInt(e.target.value, 10))}
            />
          </div>
          <div>
            <div className="field-label">
              <span>{t.decoders.soaMs}</span>
              <span className="mono-val">{stimulusSoaMs} ms</span>
            </div>
            <input
              type="range"
              className="range-input"
              min={100}
              max={300}
              step={25}
              value={stimulusSoaMs}
              onChange={(e) => onChangeSoaMs(parseInt(e.target.value, 10))}
            />
          </div>
        </div>

        <div className="mini-stat-grid mini-stat-grid--3">
          <div className="mini-stat">
            <div className="mini-stat-label">{t.decoders.peakLatency}</div>
            <div className="mini-stat-val" style={{ color: "var(--accent-coral)" }}>
              +{p300Result.peak_latency_ms.toFixed(0)} ms
            </div>
          </div>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.decoders.peakAmplitude}</div>
            <div className="mini-stat-val">+{p300Result.peak_amplitude_uv.toFixed(2)} uV</div>
          </div>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.decoders.snrLabel}</div>
            <div className="mini-stat-val" style={{ color: "var(--accent-teal)" }}>
              {p300Result.snr_db.toFixed(1)} dB
            </div>
          </div>
        </div>

        <div className="mini-stat-grid">
          <div className="mini-stat">
            <div className="mini-stat-label">{t.decoders.selectionTime}</div>
            <div className="mini-stat-val">{p300Result.selection_time_sec.toFixed(2)} s</div>
          </div>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.decoders.wolpawItr} (36-Class)</div>
            <div className="mini-stat-val" style={{ color: "var(--accent-violet)" }}>
              {p300Result.itr_bits_per_min.toFixed(2)} bits/min
            </div>
          </div>
        </div>

        <div>
          <div className="field-label">
            <span>{t.decoders.erpChartTitle}</span>
            <span style={{ fontSize: "11px", color: "var(--ink-muted)" }}>{t.decoders.erpChartSubtitle}</span>
          </div>
          <P300ErpCurveSvg
            waveform={p300Result.erp_waveform}
            peakLatencyMs={p300Result.peak_latency_ms}
            peakAmplitudeUv={p300Result.peak_amplitude_uv}
            t={t}
          />
        </div>
      </div>
    </div>
  );
};

export default MotorP300Tab;
