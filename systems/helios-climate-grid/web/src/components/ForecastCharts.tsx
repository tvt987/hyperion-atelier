import type { AtmosphereResult, GridBalanceResult } from "../engine/climatePhysics";
import type { CopyBundle } from "../data/i18n";

interface EnsembleSkillChartProps {
  atmosphere: AtmosphereResult;
  activeDay: number;
  copy: CopyBundle;
}

export function EnsembleSkillChart({ atmosphere, activeDay, copy }: EnsembleSkillChartProps) {
  const width = 460;
  const height = 205;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xForDay = (day: number) => padL + ((day - 1) / 9) * plotW;
  const yForAcc = (acc: number) => padT + (1 - Math.max(0, Math.min(1, acc))) * plotH;

  const aiPoints = atmosphere.ensembleSkill.map(
    (d) => `${xForDay(d.leadDay).toFixed(1)},${yForAcc(d.aiAcc).toFixed(1)}`
  );
  const nwpPoints = atmosphere.ensembleSkill.map(
    (d) => `${xForDay(d.leadDay).toFixed(1)},${yForAcc(d.nwpAcc).toFixed(1)}`
  );

  // Shaded AI ensemble spread uncertainty envelope (+/- 0.015..0.065 ACC proportional to aiSpreadM)
  const spreadFanPolygon = [
    ...atmosphere.ensembleSkill.map((d) => {
      const band = Math.min(0.08, (d.aiSpreadM / 95.0) * 0.065);
      return `${xForDay(d.leadDay).toFixed(1)},${yForAcc(Math.min(0.998, d.aiAcc + band)).toFixed(1)}`;
    }),
    ...[...atmosphere.ensembleSkill].reverse().map((d) => {
      const band = Math.min(0.08, (d.aiSpreadM / 95.0) * 0.065);
      return `${xForDay(d.leadDay).toFixed(1)},${yForAcc(Math.max(0.05, d.aiAcc - band)).toFixed(1)}`;
    }),
  ].join(" ");

  const thresholdY = yForAcc(0.6);
  const activeX = xForDay(Math.max(1, Math.min(10, activeDay)));

  return (
    <div className="drawer-card">
      <div className="card-head">
        <div>
          <h3 className="card-title">{copy.charts.accTitle}</h3>
          <p className="card-sub">{copy.charts.accSubtitle}</p>
        </div>
        <div className="badge-row">
          <span className="pill-teal">AI {atmosphere.aiSkillfulDays.toFixed(1)}d</span>
          <span className="pill-gold">NWP {atmosphere.nwpSkillfulDays.toFixed(1)}d</span>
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
              <text
                x={padL - 6}
                y={y + 3.5}
                textAnchor="end"
                fill="#94A3B8"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {tick.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Active Forecast Lead-Day Scrubber Cursor */}
        <line
          x1={activeX}
          y1={padT}
          x2={activeX}
          y2={height - padB}
          stroke="#38BDF8"
          strokeWidth="1.3"
          strokeDasharray="3 3"
          strokeOpacity="0.85"
        />

        {/* 0.60 Skillful Threshold */}
        <line
          x1={padL}
          y1={thresholdY}
          x2={width - padR}
          y2={thresholdY}
          stroke="#FB7185"
          strokeWidth="1.3"
          strokeDasharray="5 3"
        />
        <text
          x={padL + 6}
          y={thresholdY + 12}
          textAnchor="start"
          fill="#FB7185"
          fontSize="9.5"
          fontFamily="JetBrains Mono, monospace"
        >
          {copy.charts.skillThresholdLabel}
        </text>

        {/* AI Ensemble Spread Fan */}
        <polygon points={spreadFanPolygon} fill="#2DD4BF" fillOpacity="0.18" />

        {/* Physics NWP & AI Ensemble Curves */}
        <polyline fill="none" stroke="#F59E0B" strokeWidth="2.1" points={nwpPoints.join(" ")} />
        <polyline fill="none" stroke="#2DD4BF" strokeWidth="2.5" points={aiPoints.join(" ")} />

        {atmosphere.ensembleSkill.map((d) => {
          const cx = xForDay(d.leadDay);
          const isAct = d.leadDay === activeDay;
          return (
            <g key={d.leadDay}>
              <circle cx={cx} cy={yForAcc(d.nwpAcc)} r={isAct ? "4.0" : "2.8"} fill="#F59E0B" stroke="#040914" strokeWidth="1" />
              <circle cx={cx} cy={yForAcc(d.aiAcc)} r={isAct ? "4.6" : "3.3"} fill="#2DD4BF" stroke="#040914" strokeWidth="1.2" />
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                fill={isAct ? "#F8FAFC" : "#8AA4BC"}
                fontWeight={isAct ? "700" : "500"}
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                D{d.leadDay}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="legend-row">
        <span className="legend-item">
          <i className="swatch swatch-teal" /> {copy.charts.aiEnsembleLabel} (+{atmosphere.skillHorizonGainDays.toFixed(2)}d)
        </span>
        <span className="legend-item">
          <i className="swatch swatch-gold" /> {copy.charts.nwpBaselineLabel}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-coral" /> D5 RMSE -{atmosphere.day5RmseReductionPct.toFixed(1)}%
        </span>
      </div>
    </div>
  );
}

interface HollandCycloneChartProps {
  atmosphere: AtmosphereResult;
  copy: CopyBundle;
}

export function HollandCycloneChart({ atmosphere, copy }: HollandCycloneChartProps) {
  const width = 460;
  const height = 182;
  const padL = 38;
  const padR = 38;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const profile = atmosphere.cycloneRadialProfile;
  const maxR = 360.0;
  const maxWind = Math.max(40, Math.ceil(Math.max(...profile.map((p) => p.windMs), atmosphere.hollandPeakWindMs) / 10) * 10 + 10);
  const minP = Math.min(...profile.map((p) => p.pressureHpa), 900);
  const maxP = Math.max(...profile.map((p) => p.pressureHpa), 1015);
  const pSpan = Math.max(10, maxP - minP);

  const xForR = (r: number) => padL + (Math.min(maxR, r) / maxR) * plotW;
  const yForV = (v: number) => padT + (1 - Math.max(0, Math.min(1, v / maxWind))) * plotH;
  const yForP = (p: number) => padT + (1 - Math.max(0, Math.min(1, (p - minP) / pSpan))) * plotH;

  const windLine = profile.map((pt) => `${xForR(pt.radiusKm).toFixed(1)},${yForV(pt.windMs).toFixed(1)}`).join(" ");
  const windArea = `${padL},${height - padB} ${windLine} ${xForR(profile[profile.length - 1]?.radiusKm ?? maxR).toFixed(1)},${height - padB}`;
  const pressLine = profile.map((pt) => `${xForR(pt.radiusKm).toFixed(1)},${yForP(pt.pressureHpa).toFixed(1)}`).join(" ");
  const rmwX = xForR(atmosphere.cycloneRmwKm);

  return (
    <div className="drawer-card">
      <div className="card-head">
        <div>
          <h3 className="card-title">{copy.charts.hollandTitle}</h3>
          <p className="card-sub">{copy.charts.hollandSubtitle}</p>
        </div>
        <div className="badge-row">
          <span className="pill-coral">B={atmosphere.hollandB.toFixed(2)}</span>
          <span className="pill-cyan">RMW {atmosphere.cycloneRmwKm.toFixed(0)}km</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="analytics-svg" role="img" aria-label={copy.charts.hollandTitle}>
        {[0, 0.5, 1.0].map((frac) => {
          const y = padT + (1 - frac) * plotH;
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1B3045" strokeWidth="1" />
              <text x={padL - 5} y={y + 3.5} textAnchor="end" fill="#FB7185" fontSize="9" fontFamily="JetBrains Mono, monospace">
                {Math.round(maxWind * frac)}
              </text>
              <text x={width - padR + 5} y={y + 3.5} textAnchor="start" fill="#38BDF8" fontSize="9" fontFamily="JetBrains Mono, monospace">
                {Math.round(minP + pSpan * frac)}
              </text>
            </g>
          );
        })}

        <line x1={rmwX} y1={padT} x2={rmwX} y2={height - padB} stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="4 3" />
        <polygon points={windArea} fill="#FB7185" fillOpacity="0.14" />
        <polyline fill="none" stroke="#FB7185" strokeWidth="2.4" points={windLine} />
        <polyline fill="none" stroke="#38BDF8" strokeWidth="1.8" strokeDasharray="4 2" points={pressLine} />

        {[0, 60, 120, 200, 300, 360].map((rk) => (
          <text
            key={rk}
            x={xForR(rk)}
            y={height - 9}
            textAnchor="middle"
            fill="#8AA4BC"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
          >
            {rk}k
          </text>
        ))}
      </svg>

      <div className="legend-row">
        <span className="legend-item">
          <i className="swatch swatch-coral" /> {copy.charts.hollandWindLegend} ({atmosphere.hollandPeakWindMs.toFixed(1)})
        </span>
        <span className="legend-item">
          <i className="swatch swatch-cyan" /> {copy.charts.hollandPressureLegend}
        </span>
      </div>
    </div>
  );
}

interface GridDispatchChartProps {
  grid: GridBalanceResult;
  activeHour: number;
  copy: CopyBundle;
}

export function GridDispatchChart({ grid, activeHour, copy }: GridDispatchChartProps) {
  const width = 460;
  const height = 215;
  const padL = 36;
  const padR = 34;
  const padT = 16;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxPower = Math.max(
    1,
    ...grid.hourly.map((h) =>
      Math.max(
        h.demandGw,
        h.offshoreWindGw + h.solarPvGw + h.hydroGw + h.bessDischargeGw + h.residualFirmingGw
      )
    )
  );
  const yCeiling = Math.ceil(maxPower * 1.15);
  const barStep = plotW / 24;
  const barW = Math.max(6, barStep - 3);

  const yPower = (gw: number) => padT + (1 - gw / yCeiling) * plotH;
  const ySoc = (soc: number) => padT + (1 - soc / 100) * plotH;

  const demandPolyline = grid.hourly
    .map((h, i) => `${(padL + i * barStep + barStep / 2).toFixed(1)},${yPower(h.demandGw).toFixed(1)}`)
    .join(" ");

  const socPolyline = grid.hourly
    .map((h, i) => `${(padL + i * barStep + barStep / 2).toFixed(1)},${ySoc(h.socPct).toFixed(1)}`)
    .join(" ");

  const activeX = padL + Math.max(0, Math.min(23, activeHour)) * barStep + barStep / 2;

  return (
    <div className="drawer-card">
      <div className="card-head">
        <div>
          <h3 className="card-title">{copy.charts.dispatchChartTitle}</h3>
          <p className="card-sub">{copy.charts.dispatchChartSubtitle}</p>
        </div>
        <div className="badge-row">
          <span className="pill-cyan">{grid.renewablePenetrationPct.toFixed(1)}% RE</span>
          <span className="pill-teal">{copy.status.grades[grid.gridStabilityGrade]}</span>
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
              <text x={padL - 5} y={y + 3.5} textAnchor="end" fill="#94A3B8" fontSize="9" fontFamily="JetBrains Mono, monospace">
                {gw.toFixed(0)}G
              </text>
              <text x={width - padR + 5} y={y + 3.5} textAnchor="start" fill="#647D94" fontSize="9" fontFamily="JetBrains Mono, monospace">
                {Math.round(frac * 100)}%
              </text>
            </g>
          );
        })}

        {/* Active 24h Scrubber Highlight Column */}
        <rect
          x={activeX - barStep * 0.5}
          y={padT}
          width={barStep}
          height={plotH}
          fill="#38BDF8"
          fillOpacity="0.12"
        />

        {grid.hourly.map((pt, idx) => {
          const x = padL + idx * barStep + 1.5;
          let accGw = 0;

          const segments = [
            { val: pt.offshoreWindGw, color: "#06B6D4" },
            { val: pt.solarPvGw, color: "#F59E0B" },
            { val: pt.hydroGw, color: "#60A5FA" },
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
                    rx="1"
                    fill={seg.color}
                    fillOpacity={idx === activeHour ? "1.0" : "0.82"}
                  />
                );
              })}
              {idx % 4 === 0 && (
                <text
                  x={x + barW / 2}
                  y={height - 9}
                  textAnchor="middle"
                  fill="#8AA4BC"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {String(pt.hour).padStart(2, "0")}h
                </text>
              )}
            </g>
          );
        })}

        <polyline fill="none" stroke="#F8FAFC" strokeWidth="2.0" points={demandPolyline} />
        <polyline fill="none" stroke="#5EEAD4" strokeWidth="1.6" strokeDasharray="4 2.5" points={socPolyline} />
      </svg>

      <div className="legend-row">
        <span className="legend-item">
          <i className="swatch swatch-cyan" /> {copy.charts.windLegend}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-gold" /> {copy.charts.solarLegend}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-blue" /> {copy.charts.hydroLegend}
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
