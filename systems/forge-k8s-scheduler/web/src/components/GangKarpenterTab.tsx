import type {
  ConsolidateClusterResponse,
  GangDeadlockCompareResponse,
} from "../engine/types";
import type { Translations } from "../i18n/translations";

interface GangKarpenterTabProps {
  gangNodes: number;
  onGangNodesChange: (n: number) => void;
  allowPreemption: boolean;
  onAllowPreemptionChange: (v: boolean) => void;
  gangCompare: GangDeadlockCompareResponse;
  consolidation: ConsolidateClusterResponse;
  t: Translations;
}

export default function GangKarpenterTab({
  gangNodes,
  onGangNodesChange,
  allowPreemption,
  onAllowPreemptionChange,
  gangCompare,
  consolidation,
  t,
}: GangKarpenterTabProps) {
  const { naivePodByPod: naive, atomicGangScheduler: atomic } = gangCompare;

  return (
    <div className="tab-stack">
      <div className="panel-card">
        <div className="panel-header">
          <div>
            <h2 className="panel-title-lg">{t.gangTab.title}</h2>
            <p className="panel-sub">{t.gangTab.subtitle}</p>
          </div>
          <div className="pill-emerald">
            +{gangCompare.goodputGainPct.toFixed(1)}% GOODPUT
          </div>
        </div>

        <div className="controls-inline-grid">
          <div className="control-block">
            <label className="control-label">
              {t.gangTab.clusterSizeLabel}:{" "}
              <strong className="mono azure-text">
                {gangNodes} nodes ({gangCompare.totalClusterGpus} H100 GPUs)
              </strong>
            </label>
            <input
              type="range"
              min={2}
              max={6}
              step={1}
              value={gangNodes}
              onChange={(e) => onGangNodesChange(Number(e.target.value))}
              className="range-slider"
            />
          </div>

          <label className="switch-pill">
            <input
              type="checkbox"
              checked={allowPreemption}
              onChange={(e) => onAllowPreemptionChange(e.target.checked)}
            />
            <span>{t.gangTab.allowPreemptionLabel}</span>
          </label>
        </div>
      </div>

      {/* Side-by-side Naive vs Atomic Gang Comparison */}
      <div className="two-col-grid">
        <div className="panel-card crimson-top-accent">
          <div className="compare-card-head">
            <h3 className="panel-title">{t.gangTab.naiveHeader}</h3>
            <span className="pill-crimson">
              {naive.deadlockedGangs} DEADLOCK
            </span>
          </div>
          <div className="mini-kpi-grid">
            <div className="mini-kpi">
              <span>{t.gangTab.admittedGangs}</span>
              <strong className="mono">{naive.admittedGangs}</strong>
            </div>
            <div className="mini-kpi">
              <span>{t.gangTab.deadlockedGangs}</span>
              <strong className="mono crimson-text">{naive.deadlockedGangs}</strong>
            </div>
            <div className="mini-kpi">
              <span>{t.gangTab.wastedGpus}</span>
              <strong className="mono crimson-text">
                {naive.deadlockedWastedGpus} GPUs
              </strong>
            </div>
            <div className="mini-kpi">
              <span>{t.gangTab.goodputPct}</span>
              <strong className="mono amber-text">
                {naive.effectiveClusterGoodputPct.toFixed(1)}%
              </strong>
            </div>
          </div>

          <div className="job-outcome-list">
            {naive.jobOutcomes.map((job) => (
              <div key={job.podGroupName} className="job-outcome-row">
                <div>
                  <div className="mono strong-cell">{job.podGroupName}</div>
                  <div className="muted-sm">{job.modelName}</div>
                </div>
                <div className="outcome-right">
                  <span className="mono">
                    {job.scheduledMembers}/{job.minMember} pods
                  </span>
                  <span
                    className={
                      job.status === "Deadlocked"
                        ? "status-chip deadlocked"
                        : job.status === "Running"
                          ? "status-chip bound"
                          : "status-chip pending"
                    }
                  >
                    {job.status.toUpperCase()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel-card emerald-top-accent">
          <div className="compare-card-head">
            <h3 className="panel-title">{t.gangTab.atomicHeader}</h3>
            <span className="pill-emerald">0 DEADLOCKS</span>
          </div>
          <div className="mini-kpi-grid">
            <div className="mini-kpi">
              <span>{t.gangTab.admittedGangs}</span>
              <strong className="mono emerald-text">{atomic.admittedGangs}</strong>
            </div>
            <div className="mini-kpi">
              <span>{t.gangTab.deadlockedGangs}</span>
              <strong className="mono emerald-text">0</strong>
            </div>
            <div className="mini-kpi">
              <span>{t.gangTab.preemptedPods}</span>
              <strong className="mono amber-text">{atomic.preemptedPods}</strong>
            </div>
            <div className="mini-kpi">
              <span>{t.gangTab.goodputPct}</span>
              <strong className="mono emerald-text">
                {atomic.effectiveClusterGoodputPct.toFixed(1)}%
              </strong>
            </div>
          </div>

          <div className="job-outcome-list">
            {atomic.jobOutcomes.map((job) => (
              <div key={job.podGroupName} className="job-outcome-row">
                <div>
                  <div className="mono strong-cell">{job.podGroupName}</div>
                  <div className="muted-sm">
                    {job.modelName}
                    {job.allReduceEfficiencyPct > 0
                      ? ` · NCCL ${job.allReduceEfficiencyPct}%`
                      : ""}
                  </div>
                </div>
                <div className="outcome-right">
                  <span className="mono">
                    {job.scheduledMembers}/{job.minMember} pods
                  </span>
                  <span
                    className={
                      job.status === "Running"
                        ? "status-chip bound"
                        : "status-chip queued"
                    }
                  >
                    {job.status.toUpperCase()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Scheduler Timeline Traces */}
      <div className="two-col-grid">
        <div className="panel-card">
          <h3 className="panel-title">
            {t.gangTab.timelineTitle} — Naive
          </h3>
          <div className="timeline-box">
            {naive.timelineEvents.map((ev, i) => (
              <div
                key={i}
                className={
                  ev.includes("DEADLOCK") || ev.includes("PENDING")
                    ? "timeline-line warn-line"
                    : "timeline-line"
                }
              >
                {ev}
              </div>
            ))}
          </div>
        </div>

        <div className="panel-card">
          <h3 className="panel-title">
            {t.gangTab.timelineTitle} — Kueue / Volcano
          </h3>
          <div className="timeline-box">
            {atomic.timelineEvents.map((ev, i) => (
              <div
                key={i}
                className={
                  ev.includes("ADMIT")
                    ? "timeline-line ok-line"
                    : ev.includes("Preemption")
                      ? "timeline-line amber-line"
                      : "timeline-line"
                }
              >
                {ev}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Karpenter Action Ledger */}
      <div className="panel-card">
        <div className="panel-header">
          <h3 className="panel-title">{t.gangTab.karpenterLogTitle}</h3>
          <span className="pill-emerald">
            -{consolidation.nodesPoweredDown} Nodes · $
            {consolidation.hourlySavingsUsd.toFixed(2)}/hr Saved
          </span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.gangTab.colAction}</th>
                <th>{t.gangTab.colTarget}</th>
                <th>{t.gangTab.colMove}</th>
                <th>{t.gangTab.colReason}</th>
                <th>{t.gangTab.colSavings}</th>
              </tr>
            </thead>
            <tbody>
              {consolidation.actions.map((act, idx) => (
                <tr key={`${act.actionType}-${act.targetId}-${idx}`}>
                  <td>
                    <span
                      className={
                        act.actionType === "PowerDownEmptyNode"
                          ? "pill-emerald"
                          : act.actionType === "RightSizeToSpot"
                            ? "pill-amber"
                            : "pill-azure"
                      }
                    >
                      {act.actionType}
                    </span>
                  </td>
                  <td className="mono strong-cell">{act.targetId}</td>
                  <td className="mono muted-cell">
                    {act.fromNodeId ?? "--"} -&gt; {act.toNodeId ?? "TERMINATED"}
                  </td>
                  <td className="reason-cell">{act.reason}</td>
                  <td className="mono emerald-text">
                    {act.hourlySavingsUsd > 0
                      ? `+$${act.hourlySavingsUsd.toFixed(2)}`
                      : "--"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
