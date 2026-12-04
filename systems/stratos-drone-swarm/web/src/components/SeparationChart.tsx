import type { TelemetryStep } from '../engine/types';
import type { Translations } from '../i18n/translations';

interface SeparationChartProps {
  telemetry: TelemetryStep[];
  safetyRadiusM: number;
  t: Translations;
}

export default function SeparationChart({ telemetry, safetyRadiusM, t }: SeparationChartProps) {
  const width = 560;
  const height = 240;
  const padL = 46;
  const padR = 16;
  const padT = 20;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxSep = Math.max(
    safetyRadiusM * 2.2,
    ...telemetry.map((pt) => pt.min_separation_m)
  );
  const yMax = Math.ceil(maxSep + 1);
  const hardFloor = 1.3;

  const xScale = (idx: number) =>
    padL + (idx / Math.max(1, telemetry.length - 1)) * plotW;
  const yScale = (val: number) =>
    padT + plotH - (Math.min(yMax, Math.max(0, val)) / yMax) * plotH;

  const linePath = telemetry
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)} ${yScale(pt.min_separation_m).toFixed(1)}`)
    .join(' ');

  const areaPath =
    telemetry.length > 0
      ? `${linePath} L ${xScale(telemetry.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const jamStartIdx = telemetry.findIndex((pt) => pt.jamming_active);
  const yTicks = [0, Math.round(yMax * 0.25), Math.round(yMax * 0.5), Math.round(yMax * 0.75), yMax];

  return (
    <div className="tactical-card lime">
      <div className="card-heading">
        <div>
          <h3 className="card-title">{t.orcaTab.sepChartTitle}</h3>
          <p className="card-sub">{t.orcaTab.sepChartDesc}</p>
        </div>
        <span className="badge lime">ORCA &gt;= {safetyRadiusM.toFixed(1)}m</span>
      </div>

      <div className="chart-wrap">
        <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label={t.orcaTab.sepChartTitle}>
          <defs>
            <linearGradient id="sepFillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22C55E" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#22C55E" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          <rect x={padL} y={padT} width={plotW} height={plotH} fill="#090D12" stroke="#1E293B" />

          {jamStartIdx >= 0 && (
            <g>
              <rect
                x={xScale(jamStartIdx)}
                y={padT}
                width={Math.max(0, padL + plotW - xScale(jamStartIdx))}
                height={plotH}
                fill="#EF4444"
                fillOpacity="0.09"
              />
              <text
                x={xScale(jamStartIdx) + 5}
                y={padT + 13}
                fill="#EF4444"
                fontSize="9"
                fontFamily="monospace"
              >
                {t.orcaTab.jammingWindow}
              </text>
            </g>
          )}

          {yTicks.map((tick) => {
            const y = yScale(tick);
            return (
              <g key={tick}>
                <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#1E293B" strokeDasharray="2 3" />
                <text x={padL - 7} y={y + 3} textAnchor="end" fill="#64748B" fontSize="9.5" fontFamily="monospace">
                  {tick}m
                </text>
              </g>
            );
          })}

          {/* Hard collision floor */}
          <line
            x1={padL}
            y1={yScale(hardFloor)}
            x2={padL + plotW}
            y2={yScale(hardFloor)}
            stroke="#EF4444"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />

          {/* ORCA Safety Envelope threshold */}
          <line
            x1={padL}
            y1={yScale(safetyRadiusM)}
            x2={padL + plotW}
            y2={yScale(safetyRadiusM)}
            stroke="#F59E0B"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />

          {/* Separation area and line */}
          {areaPath && <path d={areaPath} fill="url(#sepFillGrad)" />}
          {linePath && (
            <path d={linePath} fill="none" stroke="#22C55E" strokeWidth="2.2" strokeLinejoin="round" />
          )}

          {/* ORCA intervention markers on high-activity ticks */}
          {telemetry.map((pt, idx) =>
            pt.orca_interventions > 8 ? (
              <circle
                key={pt.step}
                cx={xScale(idx)}
                cy={yScale(pt.min_separation_m)}
                r="2.6"
                fill="#06B6D4"
              />
            ) : null
          )}

          {/* X-axis ticks */}
          {[0, Math.floor(telemetry.length / 2), telemetry.length - 1].map((idx) => {
            const pt = telemetry[idx];
            if (!pt) return null;
            return (
              <text
                key={idx}
                x={xScale(idx)}
                y={height - 12}
                textAnchor="middle"
                fill="#64748B"
                fontSize="9.5"
                fontFamily="monospace"
              >
                t={pt.time_s.toFixed(1)}s
              </text>
            );
          })}
        </svg>
      </div>

      <div className="hud-legend" style={{ marginTop: 8, background: '#090D12' }}>
        <span className="legend-item">
          <span className="dot lime" />
          {t.orcaTab.actualMinSep}
        </span>
        <span className="legend-item">
          <span className="dot amber" />
          {t.orcaTab.safetyEnvelopeLine} ({safetyRadiusM.toFixed(1)}m)
        </span>
        <span className="legend-item">
          <span className="dot red" />
          {t.orcaTab.hardFloorLine} ({hardFloor.toFixed(1)}m)
        </span>
      </div>
    </div>
  );
}
