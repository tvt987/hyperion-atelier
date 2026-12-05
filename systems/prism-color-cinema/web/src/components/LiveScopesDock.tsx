import React from "react";
import { GradePipelineResult, rgbToCssHex } from "../engine/colorScience";
import { TranslationStrings } from "../i18n/translations";

interface LiveScopesDockProps {
  pipeline: GradePipelineResult;
  selectedPatchIdx: number;
  onSelectPatch: (idx: number) => void;
  t: TranslationStrings;
}

/**
 * Real-Time Bottom Scopes Dock mounted directly under the 3D DI Theater Canvas:
 * 1. RGB Parade Waveform (0..100 IRE across 6 mastering zones)
 * 2. OKLab Broadcast Vectorscope (with I-line skin-tone axis & 24 ColorChecker chroma vectors)
 * 3. Luminance Histogram & Clip/Crush Telemetry
 */
export const LiveScopesDock: React.FC<LiveScopesDockProps> = ({
  pipeline,
  selectedPatchIdx,
  onSelectPatch,
  t,
}) => {
  const scopes = pipeline.paradeScopes;
  const pW = 330;
  const pH = 104;
  const pL = 24;
  const pR = 8;
  const pT = 10;
  const pB = 14;
  const plotH = pH - pT - pB;
  const bayGap = 8;
  const bayW = (pW - pL - pR - bayGap * 2) / 3;
  const ireToY = (ire: number) => pT + plotH - (Math.max(0, Math.min(105, ire)) / 105) * plotH;

  const makeParadePath = (bayIdx: number, getter: (c: (typeof scopes)[number]) => number) => {
    const x0 = pL + bayIdx * (bayW + bayGap);
    return scopes
      .map((col, idx) => {
        const x = x0 + (idx / Math.max(1, scopes.length - 1)) * bayW;
        const y = ireToY(getter(col));
        return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  };

  // Luminance 16-bin histogram computed cleanly from 24 patches + 48 parade samples
  const bins = new Array<number>(16).fill(0);
  for (const col of scopes) {
    const idx = Math.min(15, Math.max(0, Math.floor((col.lumaIre / 100) * 16)));
    bins[idx] += 1;
  }
  for (const p of pipeline.patches) {
    const luma = 0.2126 * p.gradedSrgb[0] + 0.7152 * p.gradedSrgb[1] + 0.0722 * p.gradedSrgb[2];
    const idx = Math.min(15, Math.max(0, Math.floor(luma * 16)));
    bins[idx] += 0.8;
  }
  const maxBin = Math.max(1, ...bins);

  // Vectorscope projection from OKLab (a, b) polar coordinates
  const vSize = 104;
  const vc = vSize / 2;
  const vRad = 41;

  return (
    <section className="scopes-dock" aria-label="Live DI Scopes Dock">
      {/* 1. RGB Parade */}
      <div className="dock-cell">
        <div className="dock-head">
          <span className="dock-title">{t.scopesParadeTitle}</span>
          <span className="dock-meta">
            {pipeline.highlightClipPct.toFixed(0)}% / {pipeline.shadowCrushPct.toFixed(0)}%
          </span>
        </div>
        <svg viewBox={`0 0 ${pW} ${pH}`} className="dock-svg" role="img" aria-label={t.scopesParadeTitle}>
          <rect x="0" y="0" width={pW} height={pH} fill="#0e0f12" rx="4" />
          {[0, 50, 100].map((ire) => (
            <g key={ire}>
              <line
                x1={pL}
                y1={ireToY(ire)}
                x2={pW - pR}
                y2={ireToY(ire)}
                stroke={ire === 100 ? "#ec4899" : "#22262e"}
                strokeOpacity={ire === 100 ? "0.45" : "1"}
                strokeWidth="0.9"
              />
              <text x={pL - 4} y={ireToY(ire) + 3} textAnchor="end" fill="#7c8594" fontSize="8" fontFamily="monospace">
                {ire}
              </text>
            </g>
          ))}
          {(
            [
              { idx: 0, color: "#ef4444", fn: (c: (typeof scopes)[number]) => c.rIre },
              { idx: 1, color: "#10b981", fn: (c: (typeof scopes)[number]) => c.gIre },
              { idx: 2, color: "#38bdf8", fn: (c: (typeof scopes)[number]) => c.bIre },
            ] as const
          ).map((bay) => {
            const x0 = pL + bay.idx * (bayW + bayGap);
            const path = makeParadePath(bay.idx, bay.fn);
            return (
              <g key={bay.idx}>
                <rect x={x0} y={pT} width={bayW} height={plotH} fill="#14161b" stroke="#252932" strokeWidth="0.8" />
                <path d={path} fill="none" stroke={bay.color} strokeOpacity="0.28" strokeWidth="3.6" />
                <path d={path} fill="none" stroke={bay.color} strokeWidth="1.4" />
              </g>
            );
          })}
        </svg>
      </div>

      {/* 2. OKLab Vectorscope */}
      <div className="dock-cell dock-cell-vector">
        <div className="dock-head">
          <span className="dock-title">{t.scopesVectorTitle}</span>
          <span className="dock-meta">I-LINE SKIN</span>
        </div>
        <div className="vector-dock-row">
          <svg viewBox={`0 0 ${vSize} ${vSize}`} className="dock-svg-square" role="img" aria-label={t.scopesVectorTitle}>
            <rect x="0" y="0" width={vSize} height={vSize} fill="#0e0f12" rx="4" />
            <circle cx={vc} cy={vc} r={vRad} fill="#14161b" stroke="#2d333f" strokeWidth="1" />
            <circle cx={vc} cy={vc} r={vRad * 0.62} fill="none" stroke="#22262e" strokeDasharray="2 2" strokeWidth="0.8" />
            <line x1={vc - vRad} y1={vc} x2={vc + vRad} y2={vc} stroke="#232830" strokeWidth="0.8" />
            <line x1={vc} y1={vc - vRad} x2={vc} y2={vc + vRad} stroke="#232830" strokeWidth="0.8" />
            {/* Cinema Skin-Tone I-Line Reference Axis */}
            <line
              x1={vc}
              y1={vc}
              x2={vc + Math.cos((-42 * Math.PI) / 180) * vRad}
              y2={vc + Math.sin((-42 * Math.PI) / 180) * vRad}
              stroke="#f59e0b"
              strokeOpacity="0.6"
              strokeWidth="1.1"
              strokeDasharray="3 2"
            />
            {pipeline.patches.map((p, idx) => {
              const rad = (p.gradedOklch[2] * Math.PI) / 180;
              const chroma = Math.min(0.28, p.gradedOklch[1]) / 0.28;
              const px = vc + Math.cos(rad) * chroma * (vRad - 4);
              const py = vc - Math.sin(rad) * chroma * (vRad - 4);
              const isSel = idx === selectedPatchIdx;
              return (
                <circle
                  key={p.index}
                  cx={px}
                  cy={py}
                  r={isSel ? 3.8 : 2.2}
                  fill={rgbToCssHex(p.gradedSrgb)}
                  stroke={isSel ? "#f59e0b" : "#0e0f12"}
                  strokeWidth={isSel ? "1.4" : "0.6"}
                  style={{ cursor: "pointer" }}
                  onClick={() => onSelectPatch(idx)}
                />
              );
            })}
          </svg>
          <div className="vector-metrics-col">
            <div className="v-metric">
              <span>dE00</span>
              <strong className="accent-gold">{pipeline.meanDeltaE2000.toFixed(2)}</strong>
            </div>
            <div className="v-metric">
              <span>P95</span>
              <strong>{pipeline.p95DeltaE2000.toFixed(2)}</strong>
            </div>
            <div className="v-metric">
              <span>OOG</span>
              <strong className={pipeline.outOfGamutPatchCount > 0 ? "accent-magenta" : ""}>
                {pipeline.outOfGamutPatchCount}/24
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Luminance Histogram */}
      <div className="dock-cell">
        <div className="dock-head">
          <span className="dock-title">{t.scopesHistTitle}</span>
          <span className="dock-meta">
            {pipeline.grade.exposureEv >= 0 ? "+" : ""}
            {pipeline.grade.exposureEv.toFixed(2)} EV · {Math.round(pipeline.grade.temperatureK)}K
          </span>
        </div>
        <svg viewBox="0 0 260 104" className="dock-svg" role="img" aria-label={t.scopesHistTitle}>
          <rect x="0" y="0" width="260" height="104" fill="#0e0f12" rx="4" />
          <line x1="12" y1="88" x2="248" y2="88" stroke="#252932" strokeWidth="1" />
          <line x1="130" y1="10" x2="130" y2="88" stroke="#2e3440" strokeDasharray="3 2" strokeWidth="0.9" />
          {bins.map((val, idx) => {
            const bw = 236 / 16 - 2;
            const bx = 12 + idx * (236 / 16) + 1;
            const bh = Math.max(2, (val / maxBin) * 72);
            const by = 88 - bh;
            const fill = idx < 3 ? "#38bdf8" : idx > 12 ? "#f59e0b" : "#d1d5db";
            return (
              <rect
                key={idx}
                x={bx}
                y={by}
                width={bw}
                height={bh}
                rx="1.5"
                fill={fill}
                fillOpacity="0.82"
              />
            );
          })}
          <text x="12" y="99" fill="#7c8594" fontSize="8" fontFamily="monospace">
            0 IRE
          </text>
          <text x="130" y="99" textAnchor="middle" fill="#9ca3af" fontSize="8" fontFamily="monospace">
            18% MID
          </text>
          <text x="248" y="99" textAnchor="end" fill="#7c8594" fontSize="8" fontFamily="monospace">
            100 IRE
          </text>
        </svg>
      </div>
    </section>
  );
};
