import type { TelemetryStep } from '../engine/types';
import type { Translations } from '../i18n/translations';

interface UwbRmseChartProps {
  telemetry: TelemetryStep[];
  improvementRatio: number;
  t: Translations;
}

export default function UwbRmseChart({ telemetry, improvementRatio, t }: UwbRmseChartProps) {
  const width = 560;
  const height = 240;
  const padL = 50;
  const padR = 16;
  const padT = 20;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const peakGps = Math.max(120, ...telemetry.map((pt) => pt.gps_rmse_cm));
  // Smooth log-ish square-root scale makes both ~8 cm UWB and ~300-1500 cm jammed GPS clearly legible!
  const maxVal = Math.ceil(peakGps * 1.15);
  const mapYVal = (v: number) => Math.sqrt(Math.max(0, v)) / Math.sqrt(maxVal);

  const xScale = (idx: number) =>
    padL + (idx / Math.max(1, telemetry.length - 1)) * plotW;
  const yScale = (val: number) => padT + plotH - mapYVal(val) * plotH;

  const gpsPath = telemetry
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)} ${yScale(pt.gps_rmse_cm).toFixed(1)}`)
    .join(' ');

  const uwbPath = telemetry
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)} ${yScale(pt.uwb_slam_rmse_cm).toFixed(1)}`)
    .join(' ');

  const jamStartIdx = telemetry.findIndex((pt) => pt.jamming_active);
  const yTicks =
    maxVal <= 220
      ? [5, 25, Math.round(maxVal * 0.48), maxVal]
      : [5, 30, 120, Math.round(maxVal * 0.52), maxVal];

  return (
    <div className="tactical-card">
      <div className="card-heading">
        <div>
          <h3 className="card-title">{t.orcaTab.rmseChartTitle}</h3>
          <p className="card-sub">{t.orcaTab.rmseChartDesc}</p>
        </div>
        <span className="badge cyan">{improvementRatio.toFixed(1)}x UWB GAIN</span>
      </div>

      <div className="chart-wrap">
        <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label={t.orcaTab.rmseChartTitle}>
          <rect x={padL} y={padT} width={plotW} height={plotH} fill="#090D12" stroke="#1E293B" />

          {jamStartIdx >= 0 && (
            <g>
              <rect
                x={xScale(jamStartIdx)}
                y={padT}
                width={Math.max(0, padL + plotW - xScale(jamStartIdx))}
                height={plotH}
                fill="#F59E0B"
                fillOpacity="0.09"
              />
              <text
                x={xScale(jamStartIdx) + 5}
                y={padT + 13}
                fill="#F59E0B"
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
                <text x={padL - 7} y={y + 3} textAnchor="end" fill="#64748B" fontSize="9" fontFamily="monospace">
                  {tick}cm
                </text>
              </g>
            );
          })}

          {gpsPath && (
            <path d={gpsPath} fill="none" stroke="#EF4444" strokeWidth="2.0" strokeDasharray="5 3" />
          )}
          {uwbPath && (
            <path d={uwbPath} fill="none" stroke="#06B6D4" strokeWidth="2.4" strokeLinejoin="round" />
          )}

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
          <span className="dot red" />
          {t.orcaTab.gpsRmseSeries}
        </span>
        <span className="legend-item">
          <span className="dot cyan" />
          {t.orcaTab.uwbSlamSeries}
        </span>
      </div>
    </div>
  );
}
