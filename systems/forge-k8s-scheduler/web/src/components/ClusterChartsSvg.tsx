import type { ConsolidateClusterResponse, ScheduleWorkloadResponse } from "../engine/types";
import type { Translations } from "../i18n/translations";

interface ClusterChartsSvgProps {
  activeCluster: ScheduleWorkloadResponse;
  consolidation: ConsolidateClusterResponse;
  t: Translations;
}

export default function ClusterChartsSvg({
  activeCluster,
  consolidation,
  t,
}: ClusterChartsSvgProps) {
  const nodes = activeCluster.nodes;

  const beforeBurn = consolidation.beforeFragmented.summary.totalHourlyCostUsd;
  const afterBurn = consolidation.afterConsolidated.summary.totalHourlyCostUsd;
  const maxBurn = Math.max(beforeBurn, afterBurn, 100);

  // 24-hour cumulative burn points (0h, 6h, 12h, 18h, 24h)
  const hours = [0, 6, 12, 18, 24];
  const max24h = Math.max(beforeBurn * 24, 1000);
  const chartW = 460;
  const chartH = 148;
  const padL = 56;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const toX = (h: number) => padL + (h / 24) * plotW;
  const toY = (usd: number) => padT + plotH - (usd / max24h) * plotH;

  const beforePath = hours
    .map((h, i) => `${i === 0 ? "M" : "L"}${toX(h).toFixed(1)},${toY(beforeBurn * h).toFixed(1)}`)
    .join(" ");
  const afterPath = hours
    .map((h, i) => `${i === 0 ? "M" : "L"}${toX(h).toFixed(1)},${toY(afterBurn * h).toFixed(1)}`)
    .join(" ");
  const savingsArea = `${beforePath} L${toX(24).toFixed(1)},${toY(afterBurn * 24).toFixed(1)} L${toX(0).toFixed(1)},${toY(0).toFixed(1)} Z`;

  return (
    <section className="charts-grid" aria-label="Analytical cluster telemetry charts">
      {/* Chart 1: Cluster GPU & RAM Packing Utilization (%) */}
      <div className="panel-card">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">{t.charts.utilTitle}</h3>
            <p className="panel-sub">{t.charts.utilSubtitle}</p>
          </div>
          <div className="chart-legend-inline">
            <span className="legend-dot azure" />
            <span>{t.charts.gpuSeries}</span>
            <span className="legend-dot amber" />
            <span>{t.charts.ramSeries}</span>
          </div>
        </div>

        <svg
          viewBox="0 0 540 228"
          className="analytical-svg"
          role="img"
          aria-label={t.charts.utilTitle}
        >
          {/* Horizontal grid lines */}
          {[0, 25, 50, 75, 100].map((pct) => {
            const y = 186 - (pct / 100) * 156;
            return (
              <g key={pct}>
                <line
                  x1="44"
                  y1={y}
                  x2="524"
                  y2={y}
                  stroke={pct === 75 ? "#10B981" : "#1F293B"}
                  strokeDasharray={pct === 75 ? "4 4" : undefined}
                  strokeWidth={pct === 75 ? "1.1" : "1"}
                  opacity={pct === 75 ? "0.6" : "0.9"}
                />
                <text
                  x="38"
                  y={y + 4}
                  textAnchor="end"
                  fill="#64748B"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pct}%
                </text>
              </g>
            );
          })}

          {nodes.map((node, idx) => {
            const xBase = 56 + idx * 58;
            const isOff = node.powerState === "PoweredDown";
            const gpuH = isOff ? 0 : Math.max(2, (node.gpuUtilizationPct / 100) * 156);
            const ramH = isOff ? 0 : Math.max(2, (node.ramUtilizationPct / 100) * 156);
            const gpuColor =
              node.gpuArch === "B200_192GB"
                ? "#10B981"
                : node.gpuUtilizationPct >= 80
                  ? "#3B82F6"
                  : "#60A5FA";

            return (
              <g key={node.nodeId}>
                {isOff ? (
                  <>
                    <rect
                      x={xBase}
                      y={162}
                      width="38"
                      height="24"
                      rx="3"
                      fill="#121824"
                      stroke="#2D3A50"
                      strokeDasharray="3 2"
                    />
                    <text
                      x={xBase + 19}
                      y={178}
                      textAnchor="middle"
                      fill="#64748B"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {t.charts.poweredDownTag}
                    </text>
                  </>
                ) : (
                  <>
                    <rect
                      x={xBase}
                      y={186 - gpuH}
                      width="17"
                      height={gpuH}
                      rx="2.5"
                      fill={gpuColor}
                    />
                    <rect
                      x={xBase + 20}
                      y={186 - ramH}
                      width="17"
                      height={ramH}
                      rx="2.5"
                      fill="#F59E0B"
                      opacity="0.82"
                    />
                    <text
                      x={xBase + 8.5}
                      y={180 - gpuH}
                      textAnchor="middle"
                      fill="#CBD5E1"
                      fontSize="8.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {Math.round(node.gpuUtilizationPct)}
                    </text>
                  </>
                )}
                <text
                  x={xBase + 18}
                  y="204"
                  textAnchor="middle"
                  fill={isOff ? "#475569" : "#94A3B8"}
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {node.nodeId.replace("gpu-", "")}
                </text>
                <text
                  x={xBase + 18}
                  y="218"
                  textAnchor="middle"
                  fill={node.capacityType === "Spot" ? "#F59E0B" : "#475569"}
                  fontSize="8"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {isOff ? "IDLE" : node.capacityType === "Spot" ? "SPOT" : "OD"}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Chart 2: Hourly Cloud FinOps Burn ($/hr Fragmented vs Karpenter Consolidated) */}
      <div className="panel-card">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">{t.charts.finOpsTitle}</h3>
            <p className="panel-sub">{t.charts.finOpsSubtitle}</p>
          </div>
          <span className="pill-emerald">
            -{consolidation.costSavingsPct.toFixed(1)}% {t.charts.savingsBadge}
          </span>
        </div>

        {/* Horizontal rate comparison bars */}
        <div className="finops-bars">
          <div className="finops-bar-row">
            <div className="finops-bar-meta">
              <span className="finops-bar-label">{t.charts.beforeLabel}</span>
              <span className="mono crimson-text">${beforeBurn.toFixed(2)}/hr</span>
            </div>
            <div className="finops-track">
              <div
                className="finops-fill crimson"
                style={{ width: `${(beforeBurn / maxBurn) * 100}%` }}
              />
            </div>
          </div>

          <div className="finops-bar-row">
            <div className="finops-bar-meta">
              <span className="finops-bar-label">{t.charts.afterLabel}</span>
              <span className="mono emerald-text">${afterBurn.toFixed(2)}/hr</span>
            </div>
            <div className="finops-track">
              <div
                className="finops-fill emerald"
                style={{ width: `${(afterBurn / maxBurn) * 100}%` }}
              />
            </div>
          </div>
        </div>

        {/* 24h Cumulative Burn Trajectory SVG */}
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="analytical-svg finops-svg"
          role="img"
          aria-label={t.charts.finOpsTitle}
        >
          <defs>
            <linearGradient id="finopsSavingsGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0.03" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((ratio) => {
            const val = max24h * ratio;
            const y = toY(val);
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={chartW - padR}
                  y2={y}
                  stroke="#1E293B"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#64748B"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  ${(val / 1000).toFixed(1)}k
                </text>
              </g>
            );
          })}

          <path d={savingsArea} fill="url(#finopsSavingsGrad)" />
          <path
            d={beforePath}
            fill="none"
            stroke="#EF4444"
            strokeWidth="2.2"
            strokeDasharray="5 3"
          />
          <path d={afterPath} fill="none" stroke="#10B981" strokeWidth="2.6" />

          {hours.map((h) => (
            <g key={h}>
              <circle
                cx={toX(h)}
                cy={toY(beforeBurn * h)}
                r="3"
                fill="#EF4444"
              />
              <circle
                cx={toX(h)}
                cy={toY(afterBurn * h)}
                r="3.2"
                fill="#10B981"
              />
              <text
                x={toX(h)}
                y={chartH - 6}
                textAnchor="middle"
                fill="#64748B"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {h}h
              </text>
            </g>
          ))}
        </svg>

        <div className="finops-annual-strip">
          <span>{t.charts.annualRunRate}</span>
          <strong className="mono emerald-text">
            ${consolidation.annualSavingsUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} / yr
          </strong>
        </div>
      </div>
    </section>
  );
}
