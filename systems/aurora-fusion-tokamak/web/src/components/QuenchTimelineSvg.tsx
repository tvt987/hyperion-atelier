import React from "react";
import type { DisruptionMitigationResult } from "../engine/tokamakPhysics";
import type { TranslationCatalog } from "../i18n/translations";

interface QuenchTimelineSvgProps {
  mitigation: DisruptionMitigationResult;
  responseLatencyMs: number;
  t: TranslationCatalog;
}

export const QuenchTimelineSvg: React.FC<QuenchTimelineSvgProps> = ({
  mitigation,
  responseLatencyMs,
  t,
}) => {
  const width = 660;
  const height = 280;
  const pad = { top: 22, right: 26, bottom: 42, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxHeat = Math.max(
    25,
    ...mitigation.timeline.map((p) =>
      Math.max(p.unmitigatedHeatMwM2, p.mitigatedHeatMwM2)
    )
  );

  const xMap = (tMs: number) => pad.left + (tMs / 50.0) * plotW;
  const yMap = (val: number) => pad.top + (1 - val / (maxHeat * 1.12)) * plotH;

  const unmitPath = mitigation.timeline
    .map(
      (pt, i) =>
        `${i === 0 ? "M" : "L"}${xMap(pt.timeMs).toFixed(1)},${yMap(
          pt.unmitigatedHeatMwM2
        ).toFixed(1)}`
    )
    .join(" ");

  const mitPath = mitigation.timeline
    .map(
      (pt, i) =>
        `${i === 0 ? "M" : "L"}${xMap(pt.timeMs).toFixed(1)},${yMap(
          pt.mitigatedHeatMwM2
        ).toFixed(1)}`
    )
    .join(" ");

  const mitArea = `${mitPath} L${xMap(50).toFixed(1)},${(
    pad.top + plotH
  ).toFixed(1)} L${xMap(0).toFixed(1)},${(pad.top + plotH).toFixed(1)} Z`;

  const triggerX = xMap(Math.min(50, responseLatencyMs));
  const limitY = yMap(Math.min(maxHeat * 1.1, 10.0));

  return (
    <div className="svg-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="analytics-svg"
        role="img"
        aria-label={t.mhdSection.timelineTitle}
      >
        <defs>
          <linearGradient id="mitAreaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.03" />
          </linearGradient>
        </defs>

        <rect
          x={pad.left}
          y={pad.top}
          width={plotW}
          height={plotH}
          fill="#090B16"
          stroke="#1E2540"
        />

        {/* Time ticks */}
        {[0, 10, 20, 30, 40, 50].map((ms) => (
          <g key={`t-${ms}`}>
            <line
              x1={xMap(ms)}
              y1={pad.top}
              x2={xMap(ms)}
              y2={pad.top + plotH}
              stroke="#1A2138"
              strokeDasharray="3 4"
            />
            <text
              x={xMap(ms)}
              y={height - 18}
              textAnchor="middle"
              fill="#94A3B8"
              fontSize="11"
            >
              {ms} ms
            </text>
          </g>
        ))}

        {/* Tungsten 10 MW/m^2 safe threshold */}
        <line
          x1={pad.left}
          y1={limitY}
          x2={pad.left + plotW}
          y2={limitY}
          stroke="#A855F7"
          strokeWidth="1.3"
          strokeDasharray="5 4"
        />
        <text
          x={pad.left + plotW - 6}
          y={limitY - 5}
          textAnchor="end"
          fill="#C084FC"
          fontSize="10"
        >
          10 MW/m^2 W-Limit
        </text>

        {/* AI Precursor Trigger Line */}
        <line
          x1={triggerX}
          y1={pad.top}
          x2={triggerX}
          y2={pad.top + plotH}
          stroke="#06B6D4"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
        <text
          x={Math.min(pad.left + plotW - 40, triggerX + 6)}
          y={pad.top + 14}
          fill="#06B6D4"
          fontSize="10.5"
          fontWeight="600"
        >
          {t.mhdSection.aiTriggerMarker} ({responseLatencyMs.toFixed(1)} ms)
        </text>

        {/* Curves */}
        <path d={mitArea} fill="url(#mitAreaFill)" />
        <path
          d={unmitPath}
          fill="none"
          stroke="#F59E0B"
          strokeWidth="2.4"
          strokeDasharray="6 3"
        />
        <path d={mitPath} fill="none" stroke="#06B6D4" strokeWidth="2.8" />

        {/* Y axis labels */}
        {[0, 0.33, 0.66, 1.0].map((frac) => {
          const val = maxHeat * 1.12 * frac;
          return (
            <text
              key={`y-${frac}`}
              x={pad.left - 8}
              y={yMap(val) + 4}
              textAnchor="end"
              fill="#94A3B8"
              fontSize="10.5"
            >
              {val.toFixed(0)}
            </text>
          );
        })}

        <text
          x={16}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="11"
          transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
        >
          Divertor Heat Flux (MW/m^2)
        </text>
      </svg>

      <div className="chart-legend-row">
        <span className="legend-pill">
          <span className="legend-swatch swatch-amber" />
          {t.mhdSection.unmitigated}
        </span>
        <span className="legend-pill">
          <span className="legend-swatch swatch-cyan" />
          {t.mhdSection.mitigated}
        </span>
      </div>
    </div>
  );
};
