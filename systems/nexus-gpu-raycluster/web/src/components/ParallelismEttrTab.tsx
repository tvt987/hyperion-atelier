import type {
  CheckpointMode,
  ParallelismMfuRequest,
  ParallelismMfuResponse,
  StragglerEttrRequest,
  StragglerEttrResponse,
} from "../engine/fabricEngine";
import type { TranslationCatalog } from "../i18n/translations";

interface ParallelismEttrTabProps {
  t: TranslationCatalog;
  parReq: ParallelismMfuRequest;
  parRes: ParallelismMfuResponse;
  onParChange: (patch: Partial<ParallelismMfuRequest>) => void;
  ettrReq: StragglerEttrRequest;
  ettrRes: StragglerEttrResponse;
  onEttrChange: (patch: Partial<StragglerEttrRequest>) => void;
}

const POW2_TP = [1, 2, 4, 8, 16];
const POW2_PP = [1, 2, 4, 8, 16];
const POW2_DP = [1, 2, 4, 8, 16, 32, 64];

export default function ParallelismEttrTab({
  t,
  parReq,
  parRes,
  onParChange,
  ettrReq,
  ettrRes,
  onEttrChange,
}: ParallelismEttrTabProps) {
  const stepDenom = Math.max(0.01, parRes.stepTimeMs);
  const segComputePct = (parRes.kernelComputeMs / stepDenom) * 100;
  const segBubblePct = (parRes.ppBubbleMs / stepDenom) * 100;
  const segTpPct = (parRes.tpExposedCommMs / stepDenom) * 100;
  const segPpP2pPct = (parRes.ppP2pMs / stepDenom) * 100;
  const segDpPct = (parRes.dpExposedCommMs / stepDenom) * 100;

  const diagTone =
    parRes.bottleneckDiagnosis === "COMPUTE_OPTIMAL_BALANCED"
      ? "ok"
      : parRes.bottleneckDiagnosis === "TP_SPILLS_OVER_RDMA" ||
          parRes.bottleneckDiagnosis === "HBM_CAPACITY_EXCEEDED"
        ? "crit"
        : "warn";

  // ETTR SVG Chart geometry
  const chartW = 760;
  const chartH = 280;
  const padL = 56;
  const padR = 24;
  const padT = 24;
  const padB = 46;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const curve = ettrRes.ettrCurve;

  const xPos = (i: number) =>
    padL + (i / Math.max(1, curve.length - 1)) * innerW;
  const yPos = (pct: number) => padT + innerH - (Math.min(100, Math.max(0, pct)) / 100) * innerH;

  const asyncLine = curve
    .map((p, i) => `${xPos(i).toFixed(1)},${yPos(p.asyncInMemoryEttrPct).toFixed(1)}`)
    .join(" ");
  const syncLine = curve
    .map((p, i) => `${xPos(i).toFixed(1)},${yPos(p.syncNfsEttrPct).toFixed(1)}`)
    .join(" ");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* 3D Parallelism & MFU Section */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.parallelism.title}</h2>
            <p className="panel-subtitle">{t.parallelism.subtitle}</p>
          </div>
          <span className="version-pill">
            {parRes.totalGpus} GPUs ({parReq.tensorParallel}x{parReq.pipelineParallel}x{parReq.dataParallel})
          </span>
        </div>

        <div className="controls-grid-4" style={{ marginBottom: "16px" }}>
          <div className="control-group">
            <label className="control-label-row" htmlFor="par-model-range">
              <span>{t.parallelism.modelSize}</span>
              <span className="control-val">{parReq.modelParamsBillions}B</span>
            </label>
            <input
              id="par-model-range"
              className="range-input"
              type="range"
              min={7}
              max={1000}
              step={1}
              value={parReq.modelParamsBillions}
              onChange={(e) => onParChange({ modelParamsBillions: Number(e.target.value) })}
            />
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="par-tp-sel">
              <span>{t.parallelism.tpLabel}</span>
              <span className="control-val">TP={parReq.tensorParallel}</span>
            </label>
            <select
              id="par-tp-sel"
              className="select-input"
              value={parReq.tensorParallel}
              onChange={(e) => onParChange({ tensorParallel: Number(e.target.value) })}
            >
              {POW2_TP.map((v) => (
                <option key={v} value={v}>
                  TP = {v}
                </option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="par-pp-sel">
              <span>{t.parallelism.ppLabel}</span>
              <span className="control-val">PP={parReq.pipelineParallel}</span>
            </label>
            <select
              id="par-pp-sel"
              className="select-input"
              value={parReq.pipelineParallel}
              onChange={(e) => onParChange({ pipelineParallel: Number(e.target.value) })}
            >
              {POW2_PP.map((v) => (
                <option key={v} value={v}>
                  PP = {v}
                </option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="par-dp-sel">
              <span>{t.parallelism.dpLabel}</span>
              <span className="control-val">DP={parReq.dataParallel}</span>
            </label>
            <select
              id="par-dp-sel"
              className="select-input"
              value={parReq.dataParallel}
              onChange={(e) => onParChange({ dataParallel: Number(e.target.value) })}
            >
              {POW2_DP.map((v) => (
                <option key={v} value={v}>
                  DP = {v}
                </option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="par-mb-range">
              <span>{t.parallelism.microBatches}</span>
              <span className="control-val">{parReq.microBatchCount}</span>
            </label>
            <input
              id="par-mb-range"
              className="range-input"
              type="range"
              min={4}
              max={256}
              step={4}
              value={parReq.microBatchCount}
              onChange={(e) => onParChange({ microBatchCount: Number(e.target.value) })}
            />
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="par-seq-sel">
              <span>{t.parallelism.seqLength}</span>
              <span className="control-val">{parReq.seqLength}</span>
            </label>
            <select
              id="par-seq-sel"
              className="select-input"
              value={parReq.seqLength}
              onChange={(e) => onParChange({ seqLength: Number(e.target.value) })}
            >
              {[2048, 4096, 8192, 16384, 32768, 65536].map((s) => (
                <option key={s} value={s}>
                  {s.toLocaleString()} tokens
                </option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <div className="control-label-row">
              <span>{t.parallelism.fp8Toggle}</span>
              <span className="control-val">{parReq.fp8Enabled ? "FP8" : "BF16"}</span>
            </div>
            <button
              type="button"
              className={`toggle-btn ${parReq.fp8Enabled ? "on" : "off"}`}
              onClick={() => onParChange({ fp8Enabled: !parReq.fp8Enabled })}
            >
              {parReq.fp8Enabled ? "FP8 TRANSFORMER ENGINE ON" : "BF16 STANDARD PRECISION"}
            </button>
          </div>

          <div className="control-group">
            <div className="control-label-row">
              <span>{t.parallelism.overlapToggle}</span>
              <span className="control-val">{parReq.overlapCommEnabled ? "ON" : "OFF"}</span>
            </div>
            <button
              type="button"
              className={`toggle-btn ${parReq.overlapCommEnabled ? "on" : "off"}`}
              onClick={() => onParChange({ overlapCommEnabled: !parReq.overlapCommEnabled })}
            >
              {parReq.overlapCommEnabled ? "ASYNC OVERLAP ACTIVE" : "SERIALIZED BARRIER"}
            </button>
          </div>
        </div>

        <div className="kpi-grid" style={{ marginBottom: "14px" }}>
          <div className="kpi-card emerald">
            <span className="kpi-label">{t.parallelism.mfuKpi}</span>
            <span className="kpi-value">{parRes.mfuPct.toFixed(1)}%</span>
            <span className="kpi-meta">{parRes.achievedTflopsPerGpu.toFixed(0)} TFLOPs/GPU</span>
          </div>
          <div className="kpi-card cyan">
            <span className="kpi-label">{t.parallelism.throughputKpi}</span>
            <span className="kpi-value">{(parRes.tokensPerSec / 1000).toFixed(1)}k tok/s</span>
            <span className="kpi-meta">Global batch {parReq.globalBatchTokensM}M</span>
          </div>
          <div className="kpi-card copper">
            <span className="kpi-label">{t.parallelism.stepTimeKpi}</span>
            <span className="kpi-value">{parRes.stepTimeMs.toFixed(1)} ms</span>
            <span className="kpi-meta">Comm/Bubble {parRes.commOverheadPct.toFixed(1)}%</span>
          </div>
          <div className={`kpi-card ${parRes.vramFitsHbm ? "emerald" : "magenta"}`}>
            <span className="kpi-label">{t.parallelism.vramKpi}</span>
            <span className="kpi-value">{parRes.vramPerGpuGb.toFixed(1)} GB</span>
            <span className="kpi-meta">
              Cap {parRes.hbmCapacityGb.toFixed(0)} GB ({parRes.vramFitsHbm ? "FITS" : "OOM"})
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div className="control-label-row">
            <span>{t.parallelism.breakdownTitle}</span>
            <span className="control-val">{parRes.stepTimeMs.toFixed(1)} ms total</span>
          </div>
          <div className="stacked-bar" aria-label={t.parallelism.breakdownTitle}>
            <div className="stacked-seg" style={{ width: `${segComputePct}%`, background: "#10B981" }} title={t.parallelism.segCompute} />
            <div className="stacked-seg" style={{ width: `${segBubblePct}%`, background: "#F59E0B" }} title={t.parallelism.segPpBubble} />
            <div className="stacked-seg" style={{ width: `${segTpPct}%`, background: "#EC4899" }} title={t.parallelism.segTpComm} />
            <div className="stacked-seg" style={{ width: `${segPpP2pPct}%`, background: "#8B5CF6" }} title={t.parallelism.segPpP2p} />
            <div className="stacked-seg" style={{ width: `${segDpPct}%`, background: "#06B6D4" }} title={t.parallelism.segDpComm} />
          </div>
          <div className="viewport-legend" style={{ border: "none", padding: 0, background: "transparent" }}>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#10B981" }} />
              {t.parallelism.segCompute}: {parRes.kernelComputeMs.toFixed(1)} ms
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#F59E0B" }} />
              {t.parallelism.segPpBubble}: {parRes.ppBubbleMs.toFixed(1)} ms
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#EC4899" }} />
              {t.parallelism.segTpComm}: {parRes.tpExposedCommMs.toFixed(1)} ms
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#8B5CF6" }} />
              {t.parallelism.segPpP2p}: {parRes.ppP2pMs.toFixed(1)} ms
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#06B6D4" }} />
              {t.parallelism.segDpComm}: {parRes.dpExposedCommMs.toFixed(1)} ms
            </span>
          </div>
          <div className={`diagnosis-banner ${diagTone}`}>
            {t.parallelism.diagnosisLabel}: {t.parallelism.diagnoses[parRes.bottleneckDiagnosis]}
          </div>
        </div>
      </section>

      {/* Straggler Tail Amplification & Young-Daly ETTR Goodput */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.parallelism.ettrTitle}</h2>
            <p className="panel-subtitle">{t.parallelism.ettrSubtitle}</p>
          </div>
          <span
            className="version-pill"
            style={{
              color:
                ettrRes.healthTier === "OPTIMAL"
                  ? "#10B981"
                  : ettrRes.healthTier === "DEGRADED_WATCH"
                    ? "#F59E0B"
                    : "#EC4899",
            }}
          >
            {t.parallelism.tiers[ettrRes.healthTier]}
          </span>
        </div>

        <div className="controls-grid-3" style={{ marginBottom: "16px" }}>
          <div className="control-group">
            <label className="control-label-row" htmlFor="ettr-sev-range">
              <span>{t.parallelism.stragglerSlowdown}</span>
              <span className="control-val" style={{ color: "#EC4899" }}>
                +{ettrReq.stragglerSeverityPct}%
              </span>
            </label>
            <input
              id="ettr-sev-range"
              className="range-input"
              type="range"
              min={0}
              max={200}
              step={5}
              value={ettrReq.stragglerSeverityPct}
              onChange={(e) => onEttrChange({ stragglerSeverityPct: Number(e.target.value) })}
            />
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="ettr-flap-range">
              <span>{t.parallelism.opticalFlaps}</span>
              <span className="control-val">{ettrReq.opticalFlapRatePerHour.toFixed(1)} / hr</span>
            </label>
            <input
              id="ettr-flap-range"
              className="range-input"
              type="range"
              min={0}
              max={8}
              step={0.2}
              value={ettrReq.opticalFlapRatePerHour}
              onChange={(e) => onEttrChange({ opticalFlapRatePerHour: Number(e.target.value) })}
            />
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="ettr-ckpt-range">
              <span>{t.parallelism.ckptInterval}</span>
              <span className="control-val">{ettrReq.checkpointIntervalMin} min</span>
            </label>
            <input
              id="ettr-ckpt-range"
              className="range-input"
              type="range"
              min={5}
              max={180}
              step={5}
              value={ettrReq.checkpointIntervalMin}
              onChange={(e) => onEttrChange({ checkpointIntervalMin: Number(e.target.value) })}
            />
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="ettr-mtbf-range">
              <span>{t.parallelism.gpuMtbf}</span>
              <span className="control-val">{ettrReq.mtbfHoursPerGpu} hrs</span>
            </label>
            <input
              id="ettr-mtbf-range"
              className="range-input"
              type="range"
              min={1000}
              max={12000}
              step={250}
              value={ettrReq.mtbfHoursPerGpu}
              onChange={(e) => onEttrChange({ mtbfHoursPerGpu: Number(e.target.value) })}
            />
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="ettr-mode-sel">
              <span>{t.parallelism.ckptMode}</span>
              <span className="control-val">{ettrRes.ckptWriteStallMin.toFixed(2)}m stall</span>
            </label>
            <select
              id="ettr-mode-sel"
              className="select-input"
              value={ettrReq.checkpointMode}
              onChange={(e) => onEttrChange({ checkpointMode: e.target.value as CheckpointMode })}
            >
              <option value="ASYNC_IN_MEMORY">{t.parallelism.ckptAsync}</option>
              <option value="SYNC_NFS_STORAGE">{t.parallelism.ckptSync}</option>
            </select>
          </div>

          <div className="control-group">
            <div className="control-label-row">
              <span>{t.parallelism.autoFailover}</span>
              <span className="control-val" style={{ color: ettrReq.autoFailoverEnabled ? "#10B981" : "#EC4899" }}>
                +{ettrRes.ettrGainFromFailoverPct.toFixed(1)}%
              </span>
            </div>
            <button
              type="button"
              className={`toggle-btn ${ettrReq.autoFailoverEnabled ? "on" : "off"}`}
              onClick={() => onEttrChange({ autoFailoverEnabled: !ettrReq.autoFailoverEnabled })}
            >
              {ettrReq.autoFailoverEnabled ? "AUTO-DRAIN ENABLED" : "MANUAL RECOVERY"}
            </button>
          </div>
        </div>

        <div className="kpi-grid" style={{ marginBottom: "16px" }}>
          <div className="kpi-card emerald">
            <span className="kpi-label">{t.parallelism.goodputEttr}</span>
            <span className="kpi-value">{ettrRes.goodputEttrPct.toFixed(1)}%</span>
            <span className="kpi-meta">Baseline w/o failover: {ettrRes.baselineNoFailoverEttrPct.toFixed(1)}%</span>
          </div>
          <div className="kpi-card magenta">
            <span className="kpi-label">{t.parallelism.tailAmplification}</span>
            <span className="kpi-value">x{ettrRes.tailAmplificationRatio.toFixed(2)}</span>
            <span className="kpi-meta">{ettrRes.effectiveStepTimeMs.toFixed(0)} ms eff step</span>
          </div>
          <div className="kpi-card cyan">
            <span className="kpi-label">{t.parallelism.clusterMtbf}</span>
            <span className="kpi-value">{ettrRes.clusterMtbfHours.toFixed(2)} hrs</span>
            <span className="kpi-meta">{ettrRes.gpuCount} GPUs active</span>
          </div>
          <div className="kpi-card copper">
            <span className="kpi-label">{t.parallelism.youngDalyOpt}</span>
            <span className="kpi-value">{ettrRes.optimalCheckpointMin.toFixed(1)} min</span>
            <span className="kpi-meta">Recovery: {ettrRes.recoveryDowntimeMin.toFixed(1)} min</span>
          </div>
        </div>

        {/* SVG Chart: ETTR Goodput vs Checkpoint Interval */}
        <div className="panel-header" style={{ marginBottom: "8px" }}>
          <div>
            <h3 className="panel-title">{t.parallelism.ettrChartTitle}</h3>
            <p className="panel-subtitle">{t.parallelism.ettrChartSubtitle}</p>
          </div>
          <div className="viewport-legend" style={{ border: "none", padding: 0, background: "transparent" }}>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#10B981" }} />
              {t.parallelism.ettrAsyncSeries}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#EC4899" }} />
              {t.parallelism.ettrSyncSeries}
            </span>
          </div>
        </div>

        <div className="svg-chart-wrap">
          <svg
            className="svg-chart"
            viewBox={`0 0 ${chartW} ${chartH}`}
            role="img"
            aria-label={t.parallelism.ettrChartTitle}
          >
            {[0, 25, 50, 75, 100].map((val) => (
              <g key={val}>
                <line
                  x1={padL}
                  y1={yPos(val)}
                  x2={chartW - padR}
                  y2={yPos(val)}
                  stroke="rgba(148,163,184,0.14)"
                  strokeDasharray="3 4"
                />
                <text
                  x={padL - 8}
                  y={yPos(val) + 4}
                  textAnchor="end"
                  fill="#94A3B8"
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {val}%
                </text>
              </g>
            ))}

            <polyline fill="none" stroke="#10B981" strokeWidth="2.8" points={asyncLine} />
            <polyline fill="none" stroke="#EC4899" strokeWidth="2.6" strokeDasharray="6 4" points={syncLine} />

            {curve.map((pt, i) => {
              const cx = xPos(i);
              const isSelected = pt.checkpointIntervalMin === ettrReq.checkpointIntervalMin;
              return (
                <g key={pt.checkpointIntervalMin}>
                  {isSelected && (
                    <line
                      x1={cx}
                      y1={padT}
                      x2={cx}
                      y2={chartH - padB}
                      stroke="rgba(245,158,11,0.55)"
                      strokeDasharray="4 3"
                    />
                  )}
                  <circle cx={cx} cy={yPos(pt.asyncInMemoryEttrPct)} r={isSelected ? 5 : 3.5} fill="#10B981" />
                  <circle cx={cx} cy={yPos(pt.syncNfsEttrPct)} r={isSelected ? 5 : 3.5} fill="#EC4899" />
                  <text
                    x={cx}
                    y={chartH - padB + 18}
                    textAnchor="middle"
                    fill={isSelected ? "#F59E0B" : "#94A3B8"}
                    fontSize="10.5"
                    fontWeight={isSelected ? "700" : "400"}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pt.checkpointIntervalMin}m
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
              {t.parallelism.ettrXAxis}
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
              {t.parallelism.ettrYAxis}
            </text>
          </svg>
        </div>
      </section>
    </div>
  );
}
