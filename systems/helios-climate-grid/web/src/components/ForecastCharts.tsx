import type { AtmosphereResult, GridBalanceResult } from "../engine/climatePhysics";
import type { CopyBundle } from "../data/i18n";

interface EnsembleSkillChartProps {
  atmosphere: AtmosphereResult;
  copy: CopyBundle;
}

export function EnsembleSkillChart({ atmosphere, copy }: EnsembleSkillChartProps) {
  const width = 560;
  const height = 248;
  const padL = 46;
  const padR = 20;
  const padT = 22;
  const padB = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xForDay = (day: number) => padL + ((day - 1) / 9) * plotW;
  const yForAcc = (acc: number) => padT + (1 - Math.max(0, Math.min(1, acc))) * plotH;

  const aiPoints = atmosphere.ensembleSkill.map((d) => `${xForDay(d.leadDay).toFixed(1)},${yForAcc(d.aiAcc).toFixed(1)}`);
  const nwpPoints = atmosphere.ensembleSkill.map((d) => `${xForDay(d.leadDay).toFixed(1)},${yForAcc(d.nwpAcc).toFixed(1)}`);

  const gainAreaPolygon = [
    ...atmosphere.ensembleSkill.map((d) => `${xForDay(d.leadDay).toFixed(1)},${yForAcc(d.aiAcc).toFixed(1)}`),
    ...[...atmosphere.ensembleSkill]
      .reverse()
      .map((d) => `${xForDay(d.leadDay).toFixed(1)},${yForAcc(d.nwpAcc).toFixed(1)}`),
  ].join(" ");

  const thresholdY = yForAcc(0.6);

  return (
    <div className="chart-card">
      <div className="chart-header">
        <div>
          <h3 className="chart-title">{copy.charts.accTitle}</h3>
          <p className="chart-subtitle">{copy.charts.accSubtitle}</p>
        </div>
        <div className="chart-badge-group">
          <span className="pill-badge pill-teal">
            AI: {atmosphere.aiSkillfulDays.toFixed(1)}d
          </span>
          <span className="pill-badge pill-gold">
            NWP: {atmosphere.nwpSkillfulDays.toFixed(1)}d
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="analytics-svg"
        role="img"
        aria-label={copy.charts.accTitle}
      >
        {[0.2, 0.4, 0.6, 0.8, 1.0].map((tick) => {
          const y = yForAcc(tick);
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1B3045" strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#8AA4BC" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                {tick.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* 0.60 Skillful forecast threshold */}
        <line
          x1={padL}
          y1={thresholdY}
          x2={width - padR}
          y2={thresholdY}
          stroke="#F43F5E"
          strokeWidth="1.4"
          strokeDasharray="5 4"
        />
        <text x={padL + 8} y={thresholdY + 13} textAnchor="start" fill="#F43F5E" fontSize="10" fontFamily="JetBrains Mono, monospace">
          {copy.charts.skillThresholdLabel}
        </text>

        {/* Skill gain shaded corridor */}
        <polygon points={gainAreaPolygon} fill="#14B8A6" fillOpacity="0.16" />

        {/* Physics NWP line */}
        <polyline fill="none" stroke="#F59E0B" strokeWidth="2.4" points={nwpPoints.join(" ")} />
        {/* AI Graph-Ensemble line */}
        <polyline fill="none" stroke="#14B8A6" strokeWidth="2.8" points={aiPoints.join(" ")} />

        {atmosphere.ensembleSkill.map((d) => {
          const cx = xForDay(d.leadDay);
          return (
            <g key={d.leadDay}>
              <circle cx={cx} cy={yForAcc(d.nwpAcc)} r="3.4" fill="#F59E0B" stroke="#07111A" strokeWidth="1.2" />
              <circle cx={cx} cy={yForAcc(d.aiAcc)} r="4" fill="#14B8A6" stroke="#07111A" strokeWidth="1.4" />
              <text x={cx} y={height - 14} textAnchor="middle" fill="#8AA4BC" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                D{d.leadDay}
              </text>
            </g>
          );
        })}

        <text x={padL + plotW / 2} y={height - 2} textAnchor="middle" fill="#647D94" fontSize="10">
          {copy.charts.leadDayAxis}
        </text>
      </svg>

      <div className="chart-legend-row">
        <span className="legend-item">
          <i className="swatch swatch-teal" /> {copy.charts.aiEnsembleLabel} (+{atmosphere.skillHorizonGainDays.toFixed(2)}d)
        </span>
        <span className="legend-item">
          <i className="swatch swatch-gold" /> {copy.charts.nwpBaselineLabel}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-coral" /> Day-5 RMSE -{atmosphere.day5RmseReductionPct.toFixed(1)}%
        </span>
      </div>
    </div>
  );
}

interface GridDispatchChartProps {
  grid: GridBalanceResult;
  copy: CopyBundle;
}

export function GridDispatchChart({ grid, copy }: GridDispatchChartProps) {
  const width = 620;
  const height = 270;
  const padL = 46;
  const padR = 42;
  const padT = 22;
  const padB = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxPower = Math.max(
    1,
    ...grid.hourly.map((h) =>
      Math.max(h.demandGw, h.offshoreWindGw + h.solarPvGw + h.bessDischargeGw + h.residualFirmingGw)
    )
  );
  const yCeiling = Math.ceil(maxPower * 1.15);
  const barStep = plotW / 24;
  const barW = Math.max(8, barStep - 4);

  const yPower = (gw: number) => padT + (1 - gw / yCeiling) * plotH;
  const ySoc = (soc: number) => padT + (1 - soc / 100) * plotH;

  const demandPolyline = grid.hourly
    .map((h, i) => `${(padL + i * barStep + barStep / 2).toFixed(1)},${yPower(h.demandGw).toFixed(1)}`)
    .join(" ");

  const socPolyline = grid.hourly
    .map((h, i) => `${(padL + i * barStep + barStep / 2).toFixed(1)},${ySoc(h.socPct).toFixed(1)}`)
    .join(" ");

  return (
    <div className="chart-card">
      <div className="chart-header">
        <div>
          <h3 className="chart-title">{copy.charts.dispatchChartTitle}</h3>
          <p className="chart-subtitle">{copy.charts.dispatchChartSubtitle}</p>
        </div>
        <div className="chart-badge-group">
          <span className="pill-badge pill-cyan">{grid.renewablePenetrationPct.toFixed(1)}% RE</span>
          <span className="pill-badge pill-teal">{copy.status.grades[grid.gridStabilityGrade]}</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="analytics-svg"
        role="img"
        aria-label={copy.charts.dispatchChartTitle}
      >
        {[0, 0.25, 0.5, 0.75, 1.0].map((frac) => {
          const gw = yCeiling * frac;
          const y = yPower(gw);
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1B3045" strokeWidth="1" />
              <text x={padL - 7} y={y + 4} textAnchor="end" fill="#8AA4BC" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {gw.toFixed(0)}G
              </text>
              <text x={width - padR + 7} y={y + 4} textAnchor="start" fill="#647D94" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {Math.round(frac * 100)}%
              </text>
            </g>
          );
        })}

        {grid.hourly.map((pt, idx) => {
          const x = padL + idx * barStep + 2;
          let accGw = 0;

          const segments = [
            { val: pt.offshoreWindGw, color: "#06B6D4" },
            { val: pt.solarPvGw, color: "#F59E0B" },
            { val: pt.bessDischargeGw, color: "#14B8A6" },
            { val: pt.residualFirmingGw, color: "#F43F5E" },
          ];

          return (
            <g key={pt.hour}>
              {segments.map((seg, sIdx) => {
                if (seg.val <= 0.001) return null;
                const yBottom = yPower(accGw);
                accGw += seg.val;
                const yTop = yPower(accGw);
                const hPx = Math.max(0.5, yBottom - yTop);
                return (
                  <rect
                    key={sIdx}
                    x={x}
                    y={yTop}
                    width={barW}
                    height={hPx}
                    rx="1.5"
                    fill={seg.color}
                    fillOpacity="0.86"
                  />
                );
              })}
              {idx % 3 === 0 && (
                <text
                  x={x + barW / 2}
                  y={height - 12}
                  textAnchor="middle"
                  fill="#8AA4BC"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {String(pt.hour).padStart(2, "0")}h
                </text>
              )}
            </g>
          );
        })}

        {/* Total Grid Demand line */}
        <polyline fill="none" stroke="#F8FAFC" strokeWidth="2.3" points={demandPolyline} />
        {/* BESS SoC % dashed ribbon */}
        <polyline fill="none" stroke="#5EEAD4" strokeWidth="1.8" strokeDasharray="4 3" points={socPolyline} />
      </svg>

      <div className="chart-legend-row">
        <span className="legend-item">
          <i className="swatch swatch-cyan" /> {copy.charts.windLegend}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-gold" /> {copy.charts.solarLegend}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-teal" /> {copy.charts.bessLegend}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-coral" /> {copy.charts.firmingLegend}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-white" /> {copy.charts.demandLegend}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-mint" /> {copy.charts.socLegend}
        </span>
      </div>
    </div>
  );
}
