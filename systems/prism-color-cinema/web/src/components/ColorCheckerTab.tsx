import React, { useMemo, useState } from "react";
import {
  GradePipelineResult,
  rgbToCssHex,
  transformColor,
} from "../engine/colorScience";
import { TranslationStrings } from "../i18n/translations";

interface ColorCheckerTabProps {
  pipeline: GradePipelineResult;
  selectedIdx?: number;
  onSelectIdx?: (idx: number) => void;
  t: TranslationStrings;
}

const ColorCheckerTab: React.FC<ColorCheckerTabProps> = ({
  pipeline,
  selectedIdx: controlledIdx,
  onSelectIdx,
  t,
}) => {
  const [internalIdx, setInternalIdx] = useState<number>(1);
  const selectedIdx = controlledIdx ?? internalIdx;
  const setSelectedIdx = (idx: number) => {
    setInternalIdx(idx);
    onSelectIdx?.(idx);
  };

  const selectedPatch = pipeline.patches[selectedIdx] ?? pipeline.patches[0];

  const transformAudit = useMemo(
    () =>
      transformColor(
        selectedPatch.gradedSrgb,
        "sRGB",
        pipeline.grade.workingSpace,
        false,
      ),
    [selectedPatch, pipeline.grade.workingSpace],
  );

  // Per-patch CIEDE2000 SVG bar chart geometry
  const barW = 960;
  const barH = 220;
  const padL = 44;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const pW = barW - padL - padR;
  const pH = barH - padT - padB;
  const maxVal = Math.max(4.0, ...pipeline.patches.map((p) => p.deltaE2000)) * 1.12;
  const valToY = (v: number) => padT + pH - (v / maxVal) * pH;
  const colStep = pW / pipeline.patches.length;

  return (
    <div className="checker-layout">
      {/* Top Grid: 24-Patch ColorChecker Matrix + Deep Inspector */}
      <div className="checker-top-grid">
        <section className="studio-card">
          <div className="card-head-row">
            <div>
              <h2 className="card-title">{t.checkerTitle}</h2>
              <p className="card-sub">{t.checkerSub}</p>
            </div>
            <span className="scope-badge">{t.checkerRefVsGraded}</span>
          </div>

          <div className="macbeth-grid">
            {pipeline.patches.map((p, idx) => {
              const refHex = rgbToCssHex(p.referenceSrgb);
              const grdHex = rgbToCssHex(p.gradedSrgb);
              const isSelected = idx === selectedIdx;
              const deTier =
                p.deltaE2000 <= 1.0 ? "de-pass" : p.deltaE2000 <= 2.5 ? "de-warn" : "de-high";
              return (
                <button
                  key={p.index}
                  type="button"
                  className={`patch-tile ${isSelected ? "selected" : ""}`}
                  onClick={() => setSelectedIdx(idx)}
                >
                  <div className="patch-swatch-split">
                    <span className="swatch-half" style={{ backgroundColor: refHex }} />
                    <span className="swatch-half" style={{ backgroundColor: grdHex }} />
                    {p.outOfGamut && <span className="oog-dot" title={t.outOfGamut} />}
                  </div>
                  <div className="patch-meta">
                    <span className="patch-name">
                      {String(p.index).padStart(2, "0")} {p.name}
                    </span>
                    <span className={`de-pill ${deTier}`}>dE {p.deltaE2000.toFixed(2)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Patch Color Science Inspector */}
        <aside className="studio-card inspector-card">
          <div className="card-head-compact">
            <h2 className="card-title">{t.checkerInspectorTitle}</h2>
            <p className="card-sub">
              #{String(selectedPatch.index).padStart(2, "0")} {selectedPatch.name}
            </p>
          </div>

          <div className="inspector-swatches">
            <div className="big-swatch">
              <div
                className="big-swatch-fill"
                style={{ backgroundColor: rgbToCssHex(selectedPatch.referenceSrgb) }}
              />
              <span className="mono-val">REF {rgbToCssHex(selectedPatch.referenceSrgb)}</span>
            </div>
            <div className="big-swatch">
              <div
                className="big-swatch-fill"
                style={{ backgroundColor: rgbToCssHex(selectedPatch.gradedSrgb) }}
              />
              <span className="mono-val">GRD {rgbToCssHex(selectedPatch.gradedSrgb)}</span>
            </div>
          </div>

          <div className="inspector-metrics">
            <div className="insp-row">
              <span>CIEDE2000 (dE00)</span>
              <strong className="mono-val accent-gold">{selectedPatch.deltaE2000.toFixed(4)}</strong>
            </div>
            <div className="insp-row">
              <span>OKLab DeltaE</span>
              <strong className="mono-val">{selectedPatch.deltaEOklab.toFixed(4)}</strong>
            </div>
            <div className="insp-row">
              <span>CIE xyY (D65)</span>
              <strong className="mono-val">
                {selectedPatch.gradedXyY.map((v) => v.toFixed(4)).join("  ")}
              </strong>
            </div>
            <div className="insp-row">
              <span>OKLCh (L / C / h)</span>
              <strong className="mono-val">
                {selectedPatch.gradedOklch[0].toFixed(3)} / {selectedPatch.gradedOklch[1].toFixed(3)} /{" "}
                {selectedPatch.gradedOklch[2].toFixed(1)} deg
              </strong>
            </div>
            <div className="insp-row">
              <span>CIE XYZ (D65)</span>
              <strong className="mono-val">
                {transformAudit.xyzD65.map((v) => v.toFixed(4)).join("  ")}
              </strong>
            </div>
            <div className="insp-row">
              <span>CIE XYZ (D60 Bradford)</span>
              <strong className="mono-val">
                {transformAudit.xyzD60.map((v) => v.toFixed(4)).join("  ")}
              </strong>
            </div>
          </div>

          <div className="projections-list">
            <div className="section-label">4-SPACE LINEAR RGB PROJECTIONS</div>
            {transformAudit.projections.map((proj) => (
              <div key={proj.space} className="proj-row">
                <span className="proj-space">{proj.space}</span>
                <span className="mono-val">
                  {proj.linearRgb.map((v) => v.toFixed(3)).join("  ")}
                </span>
                <span className={`gamut-pill ${proj.inGamut ? "in" : "out"}`}>
                  {proj.inGamut ? t.inGamut : t.outOfGamut}
                </span>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {/* CIEDE2000 Per-Patch Analytical Bar Chart */}
      <section className="studio-card">
        <div className="card-head-row">
          <h2 className="card-title">{t.checkerBarTitle}</h2>
          <div className="inline-legend-row">
            <span><i className="swatch-dot" style={{ backgroundColor: "#06B6D4" }} /> {t.checkerCinemaLimit}</span>
            <span><i className="swatch-dot" style={{ backgroundColor: "#F59E0B" }} /> {t.checkerBroadcastLimit}</span>
          </div>
        </div>
        <div className="svg-frame">
          <svg viewBox={`0 0 ${barW} ${barH}`} className="scope-svg" role="img" aria-label={t.checkerBarTitle}>
            <rect x="0" y="0" width={barW} height={barH} fill="#0C0D0F" rx="6" />
            {[0, 1, 2, 4, Math.floor(maxVal)].map((tick, idx) => (
              <g key={`tick-${idx}-${tick}`}>
                <line
                  x1={padL}
                  y1={valToY(tick)}
                  x2={barW - padR}
                  y2={valToY(tick)}
                  stroke={tick === 1 ? "#06B6D4" : tick === 2 ? "#F59E0B" : "#1F242C"}
                  strokeDasharray={tick === 1 || tick === 2 ? "5 4" : undefined}
                  strokeOpacity={tick === 1 || tick === 2 ? "0.7" : "1"}
                />
                <text
                  x={padL - 8}
                  y={valToY(tick) + 3}
                  textAnchor="end"
                  fill="#6B7280"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tick.toFixed(1)}
                </text>
              </g>
            ))}

            {pipeline.patches.map((p, idx) => {
              const x = padL + idx * colStep + 5;
              const w = Math.max(colStep - 10, 8);
              const y = valToY(p.deltaE2000);
              const h = Math.max(1, padT + pH - y);
              const fill = rgbToCssHex(p.gradedSrgb);
              return (
                <g key={p.index} onClick={() => setSelectedIdx(idx)} style={{ cursor: "pointer" }}>
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx="2"
                    fill={fill}
                    stroke={idx === selectedIdx ? "#F59E0B" : "#2D333E"}
                    strokeWidth={idx === selectedIdx ? "2" : "1"}
                  />
                  <text
                    x={x + w / 2}
                    y={barH - 12}
                    textAnchor="middle"
                    fill={idx === selectedIdx ? "#F59E0B" : "#9CA3AF"}
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {p.index}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>
    </div>
  );
};

export default ColorCheckerTab;
