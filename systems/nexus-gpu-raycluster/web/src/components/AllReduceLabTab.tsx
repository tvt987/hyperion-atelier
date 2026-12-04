import type {
  AllReduceRequest,
  AllReduceResponse,
  InterconnectId,
  NvlinkDomainId,
} from "../engine/fabricEngine";
import { INTERCONNECT_SPECS, NVLINK_DOMAIN_SPECS } from "../engine/fabricEngine";
import type { TranslationCatalog } from "../i18n/translations";

interface AllReduceLabTabProps {
  t: TranslationCatalog;
  req: AllReduceRequest;
  result: AllReduceResponse;
  onChange: (patch: Partial<AllReduceRequest>) => void;
}

const GPU_OPTIONS = [8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096];

export default function AllReduceLabTab({
  t,
  req,
  result,
  onChange,
}: AllReduceLabTabProps) {
  const curve = result.scaleCurve;
  const chartW = 760;
  const chartH = 290;
  const padL = 62;
  const padR = 24;
  const padT = 24;
  const padB = 46;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const maxLat = Math.max(
    1,
    ...curve.map((p) => Math.max(p.ringLatencyMs, p.treeLatencyMs))
  );
  const yCeiling = maxLat * 1.12;

  const xPos = (index: number) =>
    padL + (index / Math.max(1, curve.length - 1)) * innerW;
  const yPos = (val: number) =>
    padT + innerH - (Math.max(0, val) / yCeiling) * innerH;

  const ringPolyline = curve
    .map((p, i) => `${xPos(i).toFixed(1)},${yPos(p.ringLatencyMs).toFixed(1)}`)
    .join(" ");
  const treePolyline = curve
    .map((p, i) => `${xPos(i).toFixed(1)},${yPos(p.treeLatencyMs).toFixed(1)}`)
    .join(" ");

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
    val: yCeiling * frac,
    y: yPos(yCeiling * frac),
  }));

  const isTreeWinner = result.recommendedAlgorithm === "DOUBLE_BINARY_TREE";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.allreduce.title}</h2>
            <p className="panel-subtitle">{t.allreduce.subtitle}</p>
          </div>
          <span className="version-pill">
            {t.allreduce.speedupDelta}: +{result.speedupPct.toFixed(1)}%
          </span>
        </div>

        <div className="controls-grid-3">
          <div className="control-group">
            <label className="control-label-row" htmlFor="ar-gpu-select">
              <span>{t.allreduce.gpuCount}</span>
              <span className="control-val">{req.gpuCount} GPUs</span>
            </label>
            <select
              id="ar-gpu-select"
              className="select-input"
              value={req.gpuCount}
              onChange={(e) => onChange({ gpuCount: Number(e.target.value) })}
            >
              {GPU_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g.toLocaleString()} GPUs
                </option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="ar-msg-range">
              <span>{t.allreduce.messageSize}</span>
              <span className="control-val">{req.messageSizeMb} MB</span>
            </label>
            <input
              id="ar-msg-range"
              className="range-input"
              type="range"
              min={8}
              max={2048}
              step={8}
              value={req.messageSizeMb}
              onChange={(e) => onChange({ messageSizeMb: Number(e.target.value) })}
            />
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="ar-ic-select">
              <span>{t.allreduce.interconnect}</span>
              <span className="control-val" style={{ color: "#06B6D4" }}>
                {result.effectiveInterNodeRailGbs.toFixed(1)} GB/s
              </span>
            </label>
            <select
              id="ar-ic-select"
              className="select-input"
              value={req.interconnect}
              onChange={(e) =>
                onChange({ interconnect: e.target.value as InterconnectId })
              }
            >
              {(Object.keys(INTERCONNECT_SPECS) as InterconnectId[]).map((id) => (
                <option key={id} value={id}>
                  {INTERCONNECT_SPECS[id].label}
                </option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="ar-nv-select">
              <span>{t.allreduce.nvlinkDomain}</span>
              <span className="control-val">{result.nvlinkBidirectionalGbs.toFixed(0)} GB/s</span>
            </label>
            <select
              id="ar-nv-select"
              className="select-input"
              value={req.nvlinkDomain}
              onChange={(e) =>
                onChange({ nvlinkDomain: e.target.value as NvlinkDomainId })
              }
            >
              {(Object.keys(NVLINK_DOMAIN_SPECS) as NvlinkDomainId[]).map((id) => (
                <option key={id} value={id}>
                  {NVLINK_DOMAIN_SPECS[id].label}
                </option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="ar-ecn-range">
              <span>{t.allreduce.ecnCongestion}</span>
              <span className="control-val" style={{ color: "#EC4899" }}>
                {(req.ecnCongestionRatio * 100).toFixed(0)}%
              </span>
            </label>
            <input
              id="ar-ecn-range"
              className="range-input"
              type="range"
              min={0}
              max={0.45}
              step={0.01}
              value={req.ecnCongestionRatio}
              onChange={(e) =>
                onChange({ ecnCongestionRatio: Number(e.target.value) })
              }
            />
          </div>

          <div className="control-group">
            <div className="control-label-row">
              <span>{t.allreduce.railOptimized}</span>
              <span className="control-val" style={{ color: req.railOptimized ? "#10B981" : "#EC4899" }}>
                {req.railOptimized ? t.allreduce.enabled : t.allreduce.disabled}
              </span>
            </div>
            <button
              type="button"
              className={`toggle-btn ${req.railOptimized ? "on" : "off"}`}
              onClick={() => onChange({ railOptimized: !req.railOptimized })}
            >
              {req.railOptimized ? "NCCL_CROSS_NIC=0 (RAIL-ALIGNED)" : "NCCL_CROSS_NIC=1 (SPINE-CONGESTED)"}
            </button>
          </div>
        </div>
      </section>

      {/* Side-by-side Ring vs Double-Binary-Tree Comparison Cards */}
      <div className="two-col-grid">
        <div className={`compare-card ${!isTreeWinner ? "winner-copper" : ""}`}>
          <div className="compare-head">
            <h3 className="compare-title" style={{ color: "#F59E0B" }}>
              {t.allreduce.ringCardTitle}
            </h3>
            {!isTreeWinner && <span className="winner-tag">{t.allreduce.recommendedBadge}</span>}
          </div>
          <div className="metric-row">
            <span>{t.allreduce.totalLatency}</span>
            <span className="metric-num">{result.ringTotalLatencyMs.toFixed(3)} ms</span>
          </div>
          <div className="metric-row">
            <span>{t.allreduce.latencyTerm}</span>
            <span className="metric-num">{result.ringLatencyTermMs.toFixed(3)} ms</span>
          </div>
          <div className="metric-row">
            <span>{t.allreduce.bandwidthTerm}</span>
            <span className="metric-num">{result.ringBandwidthTermMs.toFixed(3)} ms</span>
          </div>
          <div className="metric-row">
            <span>{t.allreduce.busBandwidth}</span>
            <span className="metric-num" style={{ color: "#F59E0B" }}>
              {result.ringBusBwGbs.toFixed(2)} GB/s
            </span>
          </div>
          <div className="metric-row">
            <span>{t.allreduce.algoBandwidth}</span>
            <span className="metric-num">{result.ringAlgoBwGbs.toFixed(2)} GB/s</span>
          </div>
        </div>

        <div className={`compare-card ${isTreeWinner ? "winner-cyan" : ""}`}>
          <div className="compare-head">
            <h3 className="compare-title" style={{ color: "#06B6D4" }}>
              {t.allreduce.treeCardTitle}
            </h3>
            {isTreeWinner && <span className="winner-tag">{t.allreduce.recommendedBadge}</span>}
          </div>
          <div className="metric-row">
            <span>{t.allreduce.totalLatency}</span>
            <span className="metric-num">{result.treeTotalLatencyMs.toFixed(3)} ms</span>
          </div>
          <div className="metric-row">
            <span>{t.allreduce.latencyTerm}</span>
            <span className="metric-num">{result.treeLatencyTermMs.toFixed(3)} ms</span>
          </div>
          <div className="metric-row">
            <span>{t.allreduce.bandwidthTerm}</span>
            <span className="metric-num">{result.treeBandwidthTermMs.toFixed(3)} ms</span>
          </div>
          <div className="metric-row">
            <span>{t.allreduce.busBandwidth}</span>
            <span className="metric-num" style={{ color: "#06B6D4" }}>
              {result.treeBusBwGbs.toFixed(2)} GB/s
            </span>
          </div>
          <div className="metric-row">
            <span>{t.allreduce.algoBandwidth}</span>
            <span className="metric-num">{result.treeAlgoBwGbs.toFixed(2)} GB/s</span>
          </div>
        </div>
      </div>

      {/* SVG Chart: AllReduce Step Latency vs Cluster Scale (8 -> 4,096 GPUs) */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">{t.allreduce.chartTitle}</h3>
            <p className="panel-subtitle">{t.allreduce.chartSubtitle}</p>
          </div>
          <div className="viewport-legend" style={{ border: "none", background: "transparent", padding: 0 }}>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#F59E0B" }} />
              {t.allreduce.ringSeries}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#06B6D4" }} />
              {t.allreduce.treeSeries}
            </span>
          </div>
        </div>

        <div className="svg-chart-wrap">
          <svg
            className="svg-chart"
            viewBox={`0 0 ${chartW} ${chartH}`}
            role="img"
            aria-label={t.allreduce.chartTitle}
          >
            {yTicks.map((tick) => (
              <g key={tick.val}>
                <line
                  x1={padL}
                  y1={tick.y}
                  x2={chartW - padR}
                  y2={tick.y}
                  stroke="rgba(148,163,184,0.14)"
                  strokeDasharray="3 4"
                />
                <text
                  x={padL - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  fill="#94A3B8"
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tick.val.toFixed(1)}
                </text>
              </g>
            ))}

            <polyline
              fill="none"
              stroke="#F59E0B"
              strokeWidth="2.8"
              points={ringPolyline}
            />
            <polyline
              fill="none"
              stroke="#06B6D4"
              strokeWidth="2.8"
              points={treePolyline}
            />

            {curve.map((pt, i) => {
              const cx = xPos(i);
              const isSelected = pt.gpuCount === req.gpuCount;
              return (
                <g key={pt.gpuCount}>
                  {isSelected && (
                    <line
                      x1={cx}
                      y1={padT}
                      x2={cx}
                      y2={chartH - padB}
                      stroke="rgba(16,185,129,0.45)"
                      strokeDasharray="4 3"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={yPos(pt.ringLatencyMs)}
                    r={isSelected ? 5 : 3.5}
                    fill="#F59E0B"
                  />
                  <circle
                    cx={cx}
                    cy={yPos(pt.treeLatencyMs)}
                    r={isSelected ? 5 : 3.5}
                    fill="#06B6D4"
                  />
                  <text
                    x={cx}
                    y={chartH - padB + 18}
                    textAnchor="middle"
                    fill={isSelected ? "#10B981" : "#94A3B8"}
                    fontSize="10.5"
                    fontWeight={isSelected ? "700" : "400"}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pt.gpuCount >= 1024 ? `${pt.gpuCount / 1024}k` : pt.gpuCount}
                  </text>
                </g>
              );
            })}

            <text
              x={chartW / 2}
              y={chartH - 6}
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize="11"
              fontFamily="IBM Plex Sans, sans-serif"
            >
              {t.allreduce.chartXAxis}
            </text>
            <text
              x={14}
              y={chartH / 2}
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize="11"
              fontFamily="IBM Plex Sans, sans-serif"
              transform={`rotate(-90 14 ${chartH / 2})`}
            >
              {t.allreduce.chartYAxis}
            </text>
          </svg>
        </div>

        <div className="table-scroll" style={{ marginTop: "12px" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.allreduce.tableGpu}</th>
                <th>{t.allreduce.tableRingLat}</th>
                <th>{t.allreduce.tableTreeLat}</th>
                <th>{t.allreduce.tableRingBw}</th>
                <th>{t.allreduce.tableTreeBw}</th>
                <th>{t.allreduce.tableWinner}</th>
              </tr>
            </thead>
            <tbody>
              {curve.map((row) => (
                <tr
                  key={row.gpuCount}
                  style={
                    row.gpuCount === req.gpuCount
                      ? { background: "rgba(245, 158, 11, 0.08)" }
                      : undefined
                  }
                >
                  <td>{row.gpuCount.toLocaleString()}</td>
                  <td>{row.ringLatencyMs.toFixed(3)}</td>
                  <td>{row.treeLatencyMs.toFixed(3)}</td>
                  <td style={{ color: "#F59E0B" }}>{row.ringBusBwGbs.toFixed(1)} GB/s</td>
                  <td style={{ color: "#06B6D4" }}>{row.treeBusBwGbs.toFixed(1)} GB/s</td>
                  <td
                    style={{
                      color: row.winner === "DOUBLE_BINARY_TREE" ? "#06B6D4" : "#F59E0B",
                      fontWeight: 700,
                    }}
                  >
                    {row.winner === "DOUBLE_BINARY_TREE"
                      ? t.allreduce.algoTree
                      : t.allreduce.algoRing}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
