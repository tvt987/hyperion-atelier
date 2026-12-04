import React from "react";
import {
  GamutCoverageResult,
  GradePipelineResult,
  SPACE_SPECS,
  SPECTRAL_LOCUS_XY,
  WHITE_D60_XY,
  WHITE_D65_XY,
} from "../engine/colorScience";
import { TranslationStrings } from "../i18n/translations";

interface ScopesToneMapTabProps {
  pipeline: GradePipelineResult;
  gamutCoverage: GamutCoverageResult;
  t: TranslationStrings;
}

const ScopesToneMapTab: React.FC<ScopesToneMapTabProps> = ({
  pipeline,
  gamutCoverage,
  t,
}) => {
  // 1. CIE 1931 Horseshoe geometry helpers (x in [0..0.8], y in [0..0.9])
  const cieW = 500;
  const cieH = 420;
  const padL = 46;
  const padB = 38;
  const padT = 22;
  const padR = 24;
  const plotW = cieW - padL - padR;
  const plotH = cieH - padT - padB;

  const cieX = (x: number) => padL + (x / 0.8) * plotW;
  const cieY = (y: number) => padT + plotH - (y / 0.9) * plotH;

  const locusPoints = SPECTRAL_LOCUS_XY.map(([, x, y]) => `${cieX(x).toFixed(1)},${cieY(y).toFixed(1)}`).join(" ");
  const labeledNm = new Set([450, 480, 500, 520, 540, 560, 580, 600, 620, 700]);

  // 2. ACES 2.0 Filmic S-Curve chart helpers (EV in [-6.5..10.0], Signal in [0..1])
  const scW = 520;
  const scH = 310;
  const scL = 52;
  const scR = 24;
  const scT = 24;
  const scB = 38;
  const scPW = scW - scL - scR;
  const scPH = scH - scT - scB;

  const evToX = (ev: number) => scL + ((ev + 6.5) / 16.5) * scPW;
  const sigToY = (sig: number) => scT + scPH - sig * scPH;

  const sdrPath = pipeline.toneCurve
    .map((pt, i) => `${i === 0 ? "M" : "L"}${evToX(pt.ev).toFixed(1)},${sigToY(pt.sdr100Signal).toFixed(1)}`)
    .join(" ");
  const hdr1000Path = pipeline.toneCurve
    .map((pt, i) => `${i === 0 ? "M" : "L"}${evToX(pt.ev).toFixed(1)},${sigToY(pt.hdr1000Pq).toFixed(1)}`)
    .join(" ");
  const hdr4000Path = pipeline.toneCurve
    .map((pt, i) => `${i === 0 ? "M" : "L"}${evToX(pt.ev).toFixed(1)},${sigToY(pt.hdr4000Pq).toFixed(1)}`)
    .join(" ");

  // Exposure marker on active curve
  const activeEv = pipeline.grade.exposureEv;
  const activeMidX = evToX(activeEv);

  // 3. RGB Parade & Waveform Scope helpers
  const parW = 1040;
  const parH = 260;
  const parL = 44;
  const parR = 18;
  const parT = 20;
  const parB = 30;
  const parPH = parH - parT - parB;
  const bayGap = 16;
  const bayW = (parW - parL - parR - bayGap * 3) / 4;

  const ireToY = (ire: number) => parT + parPH - (Math.max(0, Math.min(105, ire)) / 105) * parPH;

  const buildBayPath = (bayIdx: number, getter: (c: typeof pipeline.paradeScopes[number]) => number) => {
    const x0 = parL + bayIdx * (bayW + bayGap);
    return pipeline.paradeScopes
      .map((col, idx) => {
        const x = x0 + (idx / (pipeline.paradeScopes.length - 1)) * bayW;
        const y = ireToY(getter(col));
        return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  };

  return (
    <div className="scopes-column">
      <div className="scopes-top-grid">
        {/* CIE 1931 Chromaticity Diagram */}
        <section className="studio-card">
          <div className="card-head-compact">
            <h2 className="card-title">{t.cieChartTitle}</h2>
            <p className="card-sub">{t.cieChartSub}</p>
          </div>
          <div className="svg-frame">
            <svg viewBox={`0 0 ${cieW} ${cieH}`} className="scope-svg" role="img" aria-label={t.cieChartTitle}>
              <defs>
                <linearGradient id="cieSpectralGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.24" />
                  <stop offset="48%" stopColor="#10B981" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#EF4444" stopOpacity="0.24" />
                </linearGradient>
              </defs>
              <rect x="0" y="0" width={cieW} height={cieH} fill="#0C0D0F" rx="6" />

              {/* Gridlines */}
              {[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((gx) => (
                <g key={`gx-${gx}`}>
                  <line
                    x1={cieX(gx)}
                    y1={padT}
                    x2={cieX(gx)}
                    y2={padT + plotH}
                    stroke="#1F242C"
                    strokeWidth="1"
                  />
                  <text
                    x={cieX(gx)}
                    y={cieH - 14}
                    textAnchor="middle"
                    fill="#6B7280"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {gx.toFixed(1)}
                  </text>
                </g>
              ))}
              {[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map((gy) => (
                <g key={`gy-${gy}`}>
                  <line
                    x1={padL}
                    y1={cieY(gy)}
                    x2={padL + plotW}
                    y2={cieY(gy)}
                    stroke="#1F242C"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={cieY(gy) + 3}
                    textAnchor="end"
                    fill="#6B7280"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {gy.toFixed(1)}
                  </text>
                </g>
              ))}

              {/* CIE 1931 Horseshoe Spectral Locus + Line of Purples */}
              <polygon
                points={locusPoints}
                fill="url(#cieSpectralGrad)"
                stroke="#4B5563"
                strokeWidth="1.5"
              />

              {/* Wavelength labels */}
              {SPECTRAL_LOCUS_XY.filter(([nm]) => labeledNm.has(nm)).map(([nm, x, y]) => (
                <g key={nm}>
                  <circle cx={cieX(x)} cy={cieY(y)} r="2.2" fill="#9CA3AF" />
                  <text
                    x={cieX(x) + (x < 0.2 ? -18 : 6)}
                    y={cieY(y) + (y > 0.7 ? -6 : 4)}
                    fill="#9CA3AF"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {nm}
                  </text>
                </g>
              ))}

              {/* Overlapping Gamut Triangles */}
              {gamutCoverage.spaces.map((sp) => {
                const { R, G, B } = sp.primariesXy;
                const col = SPACE_SPECS[sp.space].hexColor;
                const pts = `${cieX(R[0]).toFixed(1)},${cieY(R[1]).toFixed(1)} ${cieX(G[0]).toFixed(1)},${cieY(G[1]).toFixed(1)} ${cieX(B[0]).toFixed(1)},${cieY(B[1]).toFixed(1)}`;
                return (
                  <polygon
                    key={sp.space}
                    points={pts}
                    fill={col}
                    fillOpacity="0.06"
                    stroke={col}
                    strokeWidth={sp.space === pipeline.grade.workingSpace ? "2.2" : "1.4"}
                    strokeDasharray={sp.space === "sRGB" ? "4 3" : undefined}
                  />
                );
              })}

              {/* ColorChecker Reference -> Graded Chromaticity Shift Vectors */}
              {pipeline.patches.slice(0, 18).map((p) => (
                <g key={p.index}>
                  <line
                    x1={cieX(p.referenceXyY[0])}
                    y1={cieY(p.referenceXyY[1])}
                    x2={cieX(p.gradedXyY[0])}
                    y2={cieY(p.gradedXyY[1])}
                    stroke="#F59E0B"
                    strokeOpacity="0.65"
                    strokeWidth="1.1"
                  />
                  <circle
                    cx={cieX(p.gradedXyY[0])}
                    cy={cieY(p.gradedXyY[1])}
                    r="2.8"
                    fill={`rgb(${Math.round(p.gradedSrgb[0] * 255)},${Math.round(p.gradedSrgb[1] * 255)},${Math.round(p.gradedSrgb[2] * 255)})`}
                    stroke="#111214"
                    strokeWidth="0.8"
                  />
                </g>
              ))}

              {/* White points D65 & D60 */}
              <circle cx={cieX(WHITE_D65_XY[0])} cy={cieY(WHITE_D65_XY[1])} r="3.6" fill="none" stroke="#E5E7EB" strokeWidth="1.4" />
              <text x={cieX(WHITE_D65_XY[0]) + 6} y={cieY(WHITE_D65_XY[1]) - 5} fill="#E5E7EB" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                D65
              </text>
              <circle cx={cieX(WHITE_D60_XY[0])} cy={cieY(WHITE_D60_XY[1])} r="3.2" fill="#F59E0B" />
              <text x={cieX(WHITE_D60_XY[0]) + 6} y={cieY(WHITE_D60_XY[1]) + 10} fill="#F59E0B" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                D60
              </text>

              {/* Axis captions */}
              <text x={padL + plotW / 2} y={cieH - 2} textAnchor="middle" fill="#9CA3AF" fontSize="10" fontFamily="JetBrains Mono, monospace">
                CIE x
              </text>
              <text
                x="13"
                y={padT + plotH / 2}
                textAnchor="middle"
                fill="#9CA3AF"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                transform={`rotate(-90 13 ${padT + plotH / 2})`}
              >
                CIE y
              </text>
            </svg>
          </div>
          <div className="inline-legend-row">
            <span><i className="swatch-dot" style={{ backgroundColor: "#F59E0B" }} /> ACEScg AP1</span>
            <span><i className="swatch-dot" style={{ backgroundColor: "#06B6D4" }} /> Rec.2020</span>
            <span><i className="swatch-dot" style={{ backgroundColor: "#EC4899" }} /> Display P3</span>
            <span><i className="swatch-dot" style={{ backgroundColor: "#E5E7EB" }} /> sRGB (dashed)</span>
          </div>
        </section>

        {/* ACES 2.0 HDR / SDR Filmic S-Curve */}
        <section className="studio-card">
          <div className="card-head-compact">
            <h2 className="card-title">{t.toneChartTitle}</h2>
            <p className="card-sub">{t.toneChartSub}</p>
          </div>
          <div className="svg-frame">
            <svg viewBox={`0 0 ${scW} ${scH}`} className="scope-svg" role="img" aria-label={t.toneChartTitle}>
              <rect x="0" y="0" width={scW} height={scH} fill="#0C0D0F" rx="6" />

              {/* Horizontal signal grid */}
              {[0, 0.25, 0.5, 0.75, 1.0].map((s) => (
                <g key={`sig-${s}`}>
                  <line
                    x1={scL}
                    y1={sigToY(s)}
                    x2={scL + scPW}
                    y2={sigToY(s)}
                    stroke="#1F242C"
                    strokeWidth="1"
                  />
                  <text
                    x={scL - 8}
                    y={sigToY(s) + 3}
                    textAnchor="end"
                    fill="#6B7280"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {(s * 100).toFixed(0)}%
                  </text>
                </g>
              ))}

              {/* Vertical EV stops */}
              {[-6, -4, -2, 0, 2, 4, 6, 8, 10].map((ev) => (
                <g key={`ev-${ev}`}>
                  <line
                    x1={evToX(ev)}
                    y1={scT}
                    x2={evToX(ev)}
                    y2={scT + scPH}
                    stroke={ev === 0 ? "#374151" : "#1F242C"}
                    strokeDasharray={ev === 0 ? "4 3" : undefined}
                    strokeWidth="1"
                  />
                  <text
                    x={evToX(ev)}
                    y={scH - 14}
                    textAnchor="middle"
                    fill={ev === 0 ? "#E5E7EB" : "#6B7280"}
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {ev > 0 ? `+${ev}` : ev}
                  </text>
                </g>
              ))}

              {/* 18% Mid-Gray Reference Anchor Label */}
              <text
                x={evToX(0) + 5}
                y={scT + 14}
                fill="#9CA3AF"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                0 EV (18% Gray)
              </text>

              {/* Current Exposure Marker */}
              <line
                x1={activeMidX}
                y1={scT}
                x2={activeMidX}
                y2={scT + scPH}
                stroke="#F59E0B"
                strokeOpacity="0.65"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />

              {/* S-Curves */}
              <path
                d={sdrPath}
                fill="none"
                stroke="#E5E7EB"
                strokeWidth={pipeline.grade.targetDisplay === "SDR_100" ? "2.6" : "1.5"}
                strokeOpacity={pipeline.grade.targetDisplay === "SDR_100" ? "1" : "0.55"}
              />
              <path
                d={hdr1000Path}
                fill="none"
                stroke="#06B6D4"
                strokeWidth={pipeline.grade.targetDisplay === "HDR_PQ_1000" ? "2.6" : "1.6"}
                strokeOpacity={pipeline.grade.targetDisplay === "HDR_PQ_1000" ? "1" : "0.7"}
              />
              <path
                d={hdr4000Path}
                fill="none"
                stroke="#F59E0B"
                strokeWidth={pipeline.grade.targetDisplay === "HDR_PQ_4000" ? "2.6" : "1.6"}
                strokeOpacity={pipeline.grade.targetDisplay === "HDR_PQ_4000" ? "1" : "0.75"}
              />

              <text x={scL + scPW / 2} y={scH - 1} textAnchor="middle" fill="#9CA3AF" fontSize="10" fontFamily="JetBrains Mono, monospace">
                Scene-Referred Linear Exposure (Stops relative to 0.18 ACEScg)
              </text>
              <text
                x="13"
                y={scT + scPH / 2}
                textAnchor="middle"
                fill="#9CA3AF"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                transform={`rotate(-90 13 ${scT + scPH / 2})`}
              >
                Display Signal (OETF / PQ)
              </text>
            </svg>
          </div>
          <div className="inline-legend-row">
            <span><i className="swatch-dot" style={{ backgroundColor: "#E5E7EB" }} /> SDR 100 nits (sRGB)</span>
            <span><i className="swatch-dot" style={{ backgroundColor: "#06B6D4" }} /> HDR PQ 1000 nits</span>
            <span><i className="swatch-dot" style={{ backgroundColor: "#F59E0B" }} /> HDR PQ 4000 nits</span>
          </div>

          <div className="tone-anchor-grid">
            <div className="tone-anchor-cell">
              <span className="mini-lbl">0 EV (0.18)</span>
              <strong className="mono-val">18 / 20 / 22 nits</strong>
            </div>
            <div className="tone-anchor-cell">
              <span className="mini-lbl">+2.5 EV (1.0)</span>
              <strong className="mono-val">66 / 135 / 155 nits</strong>
            </div>
            <div className="tone-anchor-cell">
              <span className="mini-lbl">+6.0 EV Specular</span>
              <strong className="mono-val">96 / 845 / 2240 nits</strong>
            </div>
          </div>
        </section>
      </div>

      {/* RGB Parade & Luminance Waveform Scope */}
      <section className="studio-card">
        <div className="card-head-row">
          <div>
            <h2 className="card-title">{t.paradeChartTitle}</h2>
            <p className="card-sub">{t.paradeChartSub}</p>
          </div>
          <div className="scope-badges">
            <span className="scope-badge">Clip: {pipeline.highlightClipPct.toFixed(1)}%</span>
            <span className="scope-badge">Crush: {pipeline.shadowCrushPct.toFixed(1)}%</span>
          </div>
        </div>
        <div className="svg-frame">
          <svg viewBox={`0 0 ${parW} ${parH}`} className="scope-svg" role="img" aria-label={t.paradeChartTitle}>
            <rect x="0" y="0" width={parW} height={parH} fill="#0C0D0F" rx="6" />

            {/* IRE horizontal graticule */}
            {[0, 20, 40, 60, 80, 100].map((ire) => (
              <g key={`ire-${ire}`}>
                <line
                  x1={parL}
                  y1={ireToY(ire)}
                  x2={parW - parR}
                  y2={ireToY(ire)}
                  stroke={ire === 100 ? "#EC4899" : "#1F242C"}
                  strokeOpacity={ire === 100 ? "0.45" : "1"}
                  strokeDasharray={ire === 100 ? "4 3" : undefined}
                />
                <text
                  x={parL - 8}
                  y={ireToY(ire) + 3}
                  textAnchor="end"
                  fill="#6B7280"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {ire}
                </text>
              </g>
            ))}

            {/* 4 Scope Bays: Red Parade, Green Parade, Blue Parade, Luma Waveform */}
            {(
              [
                { idx: 0, label: "RED PARADE", color: "#EF4444", fn: (c: typeof pipeline.paradeScopes[number]) => c.rIre },
                { idx: 1, label: "GREEN PARADE", color: "#10B981", fn: (c: typeof pipeline.paradeScopes[number]) => c.gIre },
                { idx: 2, label: "BLUE PARADE", color: "#06B6D4", fn: (c: typeof pipeline.paradeScopes[number]) => c.bIre },
                { idx: 3, label: "LUMA WAVEFORM", color: "#F59E0B", fn: (c: typeof pipeline.paradeScopes[number]) => c.lumaIre },
              ] as const
            ).map((bay) => {
              const x0 = parL + bay.idx * (bayW + bayGap);
              const d = buildBayPath(bay.idx, bay.fn);
              return (
                <g key={bay.label}>
                  <rect
                    x={x0}
                    y={parT}
                    width={bayW}
                    height={parPH}
                    fill="#111317"
                    stroke="#242932"
                    strokeWidth="1"
                  />
                  {/* Phosphor glow trace */}
                  <path d={d} fill="none" stroke={bay.color} strokeOpacity="0.22" strokeWidth="5.5" />
                  <path d={d} fill="none" stroke={bay.color} strokeWidth="2" />
                  <text
                    x={x0 + bayW / 2}
                    y={parH - 10}
                    textAnchor="middle"
                    fill={bay.color}
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {bay.label}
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

export default ScopesToneMapTab;
