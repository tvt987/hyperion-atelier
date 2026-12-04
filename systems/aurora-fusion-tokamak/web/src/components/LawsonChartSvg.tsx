import React from "react";
import type {
  LawsonSweepResult,
  PlasmaSimulationParams,
  PlasmaSimulationResult,
} from "../engine/tokamakPhysics";
import type { TranslationCatalog } from "../i18n/translations";

interface LawsonChartSvgProps {
  sweep: LawsonSweepResult;
  params: PlasmaSimulationParams;
  result: PlasmaSimulationResult;
  t: TranslationCatalog;
}

const WIDTH = 680;
const HEIGHT = 340;
const PAD = { top: 24, right: 28, bottom: 48, left: 68 };

function xMap(tempKev: number): number {
  const minLog = Math.log10(3);
  const maxLog = Math.log10(60);
  const clamped = Math.max(3, Math.min(60, tempKev));
  const frac = (Math.log10(clamped) - minLog) / (maxLog - minLog);
  return PAD.left + frac * (WIDTH - PAD.left - PAD.right);
}

function yMap(tripleProduct: number): number {
  const minLog = 19.5; // 3.16e19
  const maxLog = 23.0; // 1.0e23
  const clamped = Math.max(Math.pow(10, minLog), Math.min(Math.pow(10, maxLog), tripleProduct));
  const frac = (Math.log10(clamped) - minLog) / (maxLog - minLog);
  return HEIGHT - PAD.bottom - frac * (HEIGHT - PAD.top - PAD.bottom);
}

export const LawsonChartSvg: React.FC<LawsonChartSvgProps> = ({
  sweep,
  params,
  result,
  t,
}) => {
  const validIgnPts = sweep.curve.filter((p) => p.ignitionTripleProduct < 9e22);
  const validQ10Pts = sweep.curve.filter((p) => p.q10BurningTripleProduct < 9e22);
  const validQ1Pts = sweep.curve.filter((p) => p.q1BreakevenTripleProduct < 9e22);

  const ignPath = validIgnPts
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${xMap(p.tempKev).toFixed(1)},${yMap(
          p.ignitionTripleProduct
        ).toFixed(1)}`
    )
    .join(" ");

  const ignArea =
    validIgnPts.length > 1
      ? `${ignPath} L${xMap(validIgnPts[validIgnPts.length - 1].tempKev).toFixed(
          1
        )},${PAD.top} L${xMap(validIgnPts[0].tempKev).toFixed(1)},${PAD.top} Z`
      : "";

  const q10Path = validQ10Pts
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${xMap(p.tempKev).toFixed(1)},${yMap(
          p.q10BurningTripleProduct
        ).toFixed(1)}`
    )
    .join(" ");

  const q1Path = validQ1Pts
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${xMap(p.tempKev).toFixed(1)},${yMap(
          p.q1BreakevenTripleProduct
        ).toFixed(1)}`
    )
    .join(" ");

  const xTicks = [3, 5, 10, 15, 20, 30, 50];
  const yTicks = [
    { exp: 20, label: "10^20" },
    { exp: 21, label: "10^21" },
    { exp: 22, label: "10^22" },
    { exp: 23, label: "10^23" },
  ];

  const activeX = xMap(params.coreTempKev);
  const activeY = yMap(result.lawsonTripleProductKevSM3);

  return (
    <div className="svg-chart-wrap">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="analytics-svg"
        role="img"
        aria-label={t.lawsonSection.curveTitle}
      >
        <defs>
          <linearGradient id="ignitionFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EC4899" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#A855F7" stopOpacity="0.06" />
          </linearGradient>
        </defs>

        <rect
          x={PAD.left}
          y={PAD.top}
          width={WIDTH - PAD.left - PAD.right}
          height={HEIGHT - PAD.top - PAD.bottom}
          fill="#090B16"
          stroke="#1E2540"
          strokeWidth="1"
        />

        {/* Grid lines */}
        {xTicks.map((tk) => {
          const x = xMap(tk);
          return (
            <g key={`x-${tk}`}>
              <line
                x1={x}
                y1={PAD.top}
                x2={x}
                y2={HEIGHT - PAD.bottom}
                stroke="#1A2138"
                strokeDasharray="3 4"
              />
              <text
                x={x}
                y={HEIGHT - PAD.bottom + 18}
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="11"
              >
                {tk} keV
              </text>
            </g>
          );
        })}

        {yTicks.map((yt) => {
          const y = yMap(Math.pow(10, yt.exp));
          return (
            <g key={`y-${yt.exp}`}>
              <line
                x1={PAD.left}
                y1={y}
                x2={WIDTH - PAD.right}
                y2={y}
                stroke="#1A2138"
                strokeDasharray="3 4"
              />
              <text
                x={PAD.left - 10}
                y={y + 4}
                textAnchor="end"
                fill="#94A3B8"
                fontSize="11"
              >
                {yt.label}
              </text>
            </g>
          );
        })}

        {/* Ignition shaded zone */}
        {ignArea && <path d={ignArea} fill="url(#ignitionFill)" />}

        {/* Curves */}
        <path d={q1Path} fill="none" stroke="#06B6D4" strokeWidth="1.8" strokeDasharray="6 4" />
        <path d={q10Path} fill="none" stroke="#A855F7" strokeWidth="2.4" />
        <path d={ignPath} fill="none" stroke="#EC4899" strokeWidth="2.6" />

        {/* Optimal Ignition Temp Guide */}
        <line
          x1={xMap(sweep.optimalIgnitionTempKev)}
          y1={PAD.top}
          x2={xMap(sweep.optimalIgnitionTempKev)}
          y2={HEIGHT - PAD.bottom}
          stroke="#F59E0B"
          strokeWidth="1"
          strokeDasharray="2 4"
          opacity="0.65"
        />

        {/* Benchmark reactor markers (JET, SPARC, ITER, DEMO) */}
        {sweep.benchmarks.map((bm) => {
          const bx = xMap(bm.tempKev);
          const by = yMap(bm.tripleProductKevSM3);
          const shortTag =
            bm.id === "JET_DTE2"
              ? "JET"
              : bm.id === "SPARC_HF"
              ? "SPARC"
              : bm.id === "ITER_Q10"
              ? "ITER"
              : "DEMO";
          const labelCfg =
            bm.id === "ITER_Q10"
              ? { dx: -12, dy: -8, anchor: "end" as const }
              : bm.id === "SPARC_HF"
              ? { dx: -10, dy: 16, anchor: "end" as const }
              : bm.id === "DEMO_IGNITION"
              ? { dx: 10, dy: 14, anchor: "start" as const }
              : { dx: 0, dy: -11, anchor: "middle" as const };
          return (
            <g key={bm.id}>
              <circle
                cx={bx}
                cy={by}
                r="4.5"
                fill="#101322"
                stroke="#06B6D4"
                strokeWidth="2"
              />
              <text
                x={bx + labelCfg.dx}
                y={by + labelCfg.dy}
                textAnchor={labelCfg.anchor}
                fill="#CBD5E1"
                fontSize="10.5"
                fontWeight="600"
              >
                {shortTag} (Q={bm.energyGainQ.toFixed(1)})
              </text>
            </g>
          );
        })}

        {/* Live Operating Point Reticle */}
        <g>
          <circle cx={activeX} cy={activeY} r="11" fill="#EC4899" opacity="0.22" />
          <circle
            cx={activeX}
            cy={activeY}
            r="6"
            fill="#EC4899"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
          <line
            x1={activeX + 5}
            y1={activeY - 5}
            x2={Math.min(WIDTH - 140, activeX + 20)}
            y2={Math.max(PAD.top + 22, activeY - 24)}
            stroke="#EC4899"
            strokeWidth="1.2"
          />
          <text
            x={Math.min(WIDTH - 135, Math.max(PAD.left + 70, activeX + 24))}
            y={Math.max(PAD.top + 24, activeY - 22)}
            fill="#F8FAFC"
            fontSize="11"
            fontWeight="700"
          >
            {t.lawsonSection.operatingPoint} (Q={result.energyGainQ.toFixed(1)})
          </text>
        </g>

        {/* Axis labels */}
        <text
          x={(PAD.left + WIDTH - PAD.right) / 2}
          y={HEIGHT - 10}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="11.5"
        >
          Core Ion Temperature T_i (keV, log scale)
        </text>
        <text
          x={18}
          y={(PAD.top + HEIGHT - PAD.bottom) / 2}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="11.5"
          transform={`rotate(-90 18 ${(PAD.top + HEIGHT - PAD.bottom) / 2})`}
        >
          n * T * tau_E (keV * s / m^3)
        </text>
      </svg>

      <div className="chart-legend-row">
        <span className="legend-pill">
          <span className="legend-swatch swatch-magenta" />
          {t.lawsonSection.ignitionZone}
        </span>
        <span className="legend-pill">
          <span className="legend-swatch swatch-violet" />
          {t.lawsonSection.burningBand}
        </span>
        <span className="legend-pill">
          <span className="legend-swatch swatch-cyan" />
          {t.lawsonSection.breakevenLine}
        </span>
      </div>
    </div>
  );
};
