import type { PartitionMatrixResult } from '../engine/types';

interface AnalyticsChartsProps {
  matrix: PartitionMatrixResult;
  currentN: number;
  currentByzantineCount: number;
  latencyTitle: string;
  phaseTitle: string;
}

export function LatencyScalingChart({
  matrix,
  currentN,
  title
}: {
  matrix: PartitionMatrixResult;
  currentN: number;
  title: string;
}) {
  const pts = matrix.latencyCurve;
  const maxLatency = Math.max(...pts.map((p) => p.pbftLatencyMs), 800);
  const minN = pts[0]?.validatorCount ?? 4;
  const maxN = pts[pts.length - 1]?.validatorCount ?? 40;

  const mapX = (n: number) => 62 + ((n - minN) / Math.max(1, maxN - minN)) * 450;
  const mapY = (ms: number) => 228 - (ms / (maxLatency * 1.08)) * 184;

  const hsPoints = pts.map((p) => `${mapX(p.validatorCount).toFixed(1)},${mapY(p.hotStuffLatencyMs).toFixed(1)}`).join(' ');
  const pbftPoints = pts.map((p) => `${mapX(p.validatorCount).toFixed(1)},${mapY(p.pbftLatencyMs).toFixed(1)}`).join(' ');

  // Area polygon between PBFT and HotStuff showing quadratic overhead saved
  const areaPoints = [
    ...pts.map((p) => `${mapX(p.validatorCount).toFixed(1)},${mapY(p.pbftLatencyMs).toFixed(1)}`),
    ...[...pts]
      .reverse()
      .map((p) => `${mapX(p.validatorCount).toFixed(1)},${mapY(p.hotStuffLatencyMs).toFixed(1)}`)
  ].join(' ');

  const currentPoint =
    pts.reduce((best, p) =>
      Math.abs(p.validatorCount - currentN) < Math.abs(best.validatorCount - currentN) ? p : best
    ) ?? pts[0];

  return (
    <section className="panel">
      <div className="panel-header">
        <h3 className="panel-title">
          <span className="panel-title-dot indigo" />
          {title}
        </h3>
        <span className="badge badge-emerald">
          {currentPoint.messageReductionFactor}x MSG GAIN
        </span>
      </div>

      <svg
        viewBox="0 0 540 278"
        className="svg-chart"
        role="img"
        aria-label="Finality latency comparison between HotStuff O(n) and PBFT O(n squared)"
      >
        {/* Y-axis horizontal gridlines */}
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const val = Math.round(maxLatency * 1.08 * frac);
          const y = mapY(val);
          return (
            <g key={`lat-y-${frac}`}>
              <line x1="62" y1={y} x2="516" y2={y} stroke="rgba(148,163,184,0.12)" />
              <text x="54" y={y + 4} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="monospace">
                {val}ms
              </text>
            </g>
          );
        })}

        {/* Shaded divergence envelope */}
        <polygon points={areaPoints} fill="rgba(239, 68, 68, 0.1)" />

        {/* Vertical operating marker for current n */}
        <line
          x1={mapX(currentN)}
          y1="38"
          x2={mapX(currentN)}
          y2="228"
          stroke="#F59E0B"
          strokeWidth="1.3"
          strokeDasharray="4 4"
        />

        {/* PBFT O(n^2) curve */}
        <polyline fill="none" stroke="#EF4444" strokeWidth="2.4" points={pbftPoints} />
        {/* HotStuff O(n) curve */}
        <polyline fill="none" stroke="#10B981" strokeWidth="2.6" points={hsPoints} />

        {/* Data points */}
        {pts.map((p) => (
          <g key={`n-${p.validatorCount}`}>
            <circle cx={mapX(p.validatorCount)} cy={mapY(p.pbftLatencyMs)} r="3.2" fill="#EF4444" />
            <circle cx={mapX(p.validatorCount)} cy={mapY(p.hotStuffLatencyMs)} r="3.4" fill="#10B981" />
          </g>
        ))}

        {/* X-axis ticks */}
        {pts
          .filter((_, idx) => idx % 2 === 0 || idx === pts.length - 1)
          .map((p) => (
            <text
              key={`xt-${p.validatorCount}`}
              x={mapX(p.validatorCount)}
              y="246"
              textAnchor="middle"
              fill="#94A3B8"
              fontSize="10"
              fontFamily="monospace"
            >
              n={p.validatorCount}
            </text>
          ))}

        {/* Legend */}
        <g transform="translate(66, 260)">
          <rect x="0" y="-4" width="12" height="3" fill="#10B981" />
          <text x="17" y="0" fill="#CBD5E1" fontSize="10" fontFamily="monospace">
            HotStuff O(n): {currentPoint.hotStuffLatencyMs}ms ({currentPoint.hotStuffMessages} msgs)
          </text>

          <rect x="255" y="-4" width="12" height="3" fill="#EF4444" />
          <text x="272" y="0" fill="#FCA5A5" fontSize="10" fontFamily="monospace">
            PBFT O(n^2): {currentPoint.pbftLatencyMs}ms ({currentPoint.pbftMessages} msgs)
          </text>
        </g>
      </svg>
    </section>
  );
}

export function SafetyLivenessPhaseChart({
  matrix,
  currentByzantineCount,
  title
}: {
  matrix: PartitionMatrixResult;
  currentByzantineCount: number;
  title: string;
}) {
  const partitions = [100, 80, 70, 60, 50];
  const uniqueB = Array.from(new Set(matrix.phaseDiagram.map((p) => p.byzantineCount))).sort(
    (a, b) => a - b
  );
  const f = matrix.invariantProof.maxFaultsF;
  const n = matrix.invariantProof.validatorCount;

  const left = 64;
  const top = 34;
  const gridW = 446;
  const gridH = 185;
  const cellW = gridW / Math.max(1, uniqueB.length);
  const cellH = gridH / partitions.length;

  const limitBoundaryIdx = uniqueB.findIndex((b) => b > f);
  const limitX =
    limitBoundaryIdx >= 0 ? left + limitBoundaryIdx * cellW : left + gridW;

  return (
    <section className="panel">
      <div className="panel-header">
        <h3 className="panel-title">
          <span className="panel-title-dot gold" />
          {title}
        </h3>
        <span className="badge badge-gold">BOUND f/n &lt;= {(matrix.criticalThresholdFraction * 100).toFixed(1)}%</span>
      </div>

      <svg
        viewBox="0 0 540 278"
        className="svg-chart"
        role="img"
        aria-label="Safety and Liveness phase diagram across Byzantine fraction f over n"
      >
        {partitions.map((majorPct, rowIdx) => {
          const y = top + rowIdx * cellH;
          return (
            <g key={`row-${majorPct}`}>
              <text
                x={left - 8}
                y={y + cellH / 2 + 4}
                textAnchor="end"
                fill="#94A3B8"
                fontSize="10"
                fontFamily="monospace"
              >
                {majorPct}/{100 - majorPct}
              </text>

              {uniqueB.map((b, colIdx) => {
                const pt = matrix.phaseDiagram.find(
                  (item) => item.byzantineCount === b && item.partitionMajorPct === majorPct
                );
                const x = left + colIdx * cellW;
                const fill =
                  pt?.regime === 'SAFE_AND_LIVE'
                    ? 'rgba(16, 185, 129, 0.32)'
                    : pt?.regime === 'SAFE_HALTED'
                      ? 'rgba(245, 158, 11, 0.28)'
                      : 'rgba(239, 68, 68, 0.34)';
                const stroke =
                  pt?.regime === 'SAFE_AND_LIVE'
                    ? '#10B981'
                    : pt?.regime === 'SAFE_HALTED'
                      ? '#F59E0B'
                      : '#EF4444';
                const isOperating = b === currentByzantineCount && majorPct === 100;

                return (
                  <g key={`cell-${majorPct}-${b}`}>
                    <rect
                      x={x + 2}
                      y={y + 2}
                      width={Math.max(8, cellW - 4)}
                      height={cellH - 4}
                      rx="4"
                      fill={fill}
                      stroke={isOperating ? '#F1F5F9' : stroke}
                      strokeWidth={isOperating ? '2.2' : '1'}
                    />
                    <text
                      x={x + cellW / 2}
                      y={y + cellH / 2 + 3.5}
                      textAnchor="middle"
                      fill="#F1F5F9"
                      fontSize="9.5"
                      fontFamily="monospace"
                      fontWeight="600"
                    >
                      {pt?.regime === 'SAFE_AND_LIVE'
                        ? 'LIVE'
                        : pt?.regime === 'SAFE_HALTED'
                          ? 'HALT'
                          : 'FORK'}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}

        {/* Vertical 3f+1 Theoretical Boundary */}
        <line
          x1={limitX}
          y1={top - 8}
          x2={limitX}
          y2={top + gridH + 6}
          stroke="#F1F5F9"
          strokeWidth="2"
          strokeDasharray="5 4"
        />
        <text
          x={Math.min(470, limitX + 6)}
          y={top - 12}
          fill="#F59E0B"
          fontSize="10"
          fontFamily="monospace"
          fontWeight="700"
        >
          f={(f / n * 100).toFixed(1)}% (1/3 BFT WALL)
        </text>

        {/* X-axis Byzantine fraction labels */}
        {uniqueB.map((b, colIdx) => {
          const x = left + colIdx * cellW + cellW / 2;
          return (
            <text
              key={`bx-${b}`}
              x={x}
              y={top + gridH + 20}
              textAnchor="middle"
              fill={b > f ? '#FCA5A5' : '#94A3B8'}
              fontSize="9.5"
              fontFamily="monospace"
            >
              {b}/{n}
            </text>
          );
        })}

        {/* Legend */}
        <g transform="translate(64, 260)">
          <rect x="0" y="-7" width="10" height="10" rx="2" fill="rgba(16,185,129,0.5)" stroke="#10B981" />
          <text x="15" y="1" fill="#CBD5E1" fontSize="10" fontFamily="monospace">
            SAFE &amp; LIVE
          </text>

          <rect x="125" y="-7" width="10" height="10" rx="2" fill="rgba(245,158,11,0.45)" stroke="#F59E0B" />
          <text x="140" y="1" fill="#CBD5E1" fontSize="10" fontFamily="monospace">
            SAFE HALT (Partition)
          </text>

          <rect x="305" y="-7" width="10" height="10" rx="2" fill="rgba(239,68,68,0.5)" stroke="#EF4444" />
          <text x="320" y="1" fill="#FCA5A5" fontSize="10" fontFamily="monospace">
            SAFETY BREACH (&gt;f)
          </text>
        </g>
      </svg>
    </section>
  );
}

export function AnalyticsCharts({
  matrix,
  currentN,
  currentByzantineCount,
  latencyTitle,
  phaseTitle
}: AnalyticsChartsProps) {
  return (
    <div className="charts-grid">
      <LatencyScalingChart matrix={matrix} currentN={currentN} title={latencyTitle} />
      <SafetyLivenessPhaseChart
        matrix={matrix}
        currentByzantineCount={currentByzantineCount}
        title={phaseTitle}
      />
    </div>
  );
}
