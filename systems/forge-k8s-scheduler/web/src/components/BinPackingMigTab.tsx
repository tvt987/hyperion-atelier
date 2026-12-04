import type {
  ScheduleWorkloadResponse,
  ScoringStrategy,
} from "../engine/types";
import type { Translations } from "../i18n/translations";

interface BinPackingMigTabProps {
  strategy: ScoringStrategy;
  onStrategyChange: (s: ScoringStrategy) => void;
  enableMigPacking: boolean;
  onMigPackingChange: (v: boolean) => void;
  enableGangScheduling: boolean;
  onGangSchedulingChange: (v: boolean) => void;
  enforceNvLink: boolean;
  onNvLinkChange: (v: boolean) => void;
  scheduleResult: ScheduleWorkloadResponse;
  migPackedNodesUsed: number;
  migUnpackedNodesUsed: number;
  t: Translations;
}

const PLUGIN_WEIGHTS = [
  { name: "NodeResourcesFit (CPU+RAM+GPU Vector)", weight: 45, color: "#3B82F6" },
  { name: "NVLinkLocalityScore (Switch Domain)", weight: 25, color: "#10B981" },
  { name: "TopologySpreadConstraints (AZ Skew)", weight: 15, color: "#38BDF8" },
  { name: "MigSlicePackingScore (1g.10gb / 3g.40gb)", weight: 15, color: "#F59E0B" },
];

export default function BinPackingMigTab({
  strategy,
  onStrategyChange,
  enableMigPacking,
  onMigPackingChange,
  enableGangScheduling,
  onGangSchedulingChange,
  enforceNvLink,
  onNvLinkChange,
  scheduleResult,
  migPackedNodesUsed,
  migUnpackedNodesUsed,
  t,
}: BinPackingMigTabProps) {
  const allRejections = scheduleResult.placements
    .flatMap((p) =>
      p.filterRejections.slice(0, 2).map((r) => ({
        podId: p.podId,
        ...r,
      }))
    )
    .slice(0, 8);

  return (
    <div className="tab-stack">
      <div className="panel-card">
        <div className="panel-header">
          <div>
            <h2 className="panel-title-lg">{t.binPackTab.title}</h2>
            <p className="panel-sub">{t.binPackTab.subtitle}</p>
          </div>
        </div>

        <div className="controls-inline-grid">
          <div className="control-block">
            <label className="control-label">{t.controls.scoringPlugin}</label>
            <div className="segmented-group">
              <button
                type="button"
                className={strategy === "MostAllocated" ? "seg-btn active" : "seg-btn"}
                onClick={() => onStrategyChange("MostAllocated")}
              >
                {t.controls.mostAllocated}
              </button>
              <button
                type="button"
                className={strategy === "LeastAllocated" ? "seg-btn active warn" : "seg-btn"}
                onClick={() => onStrategyChange("LeastAllocated")}
              >
                {t.controls.leastAllocated}
              </button>
            </div>
          </div>

          <div className="toggle-cluster">
            <label className="switch-pill">
              <input
                type="checkbox"
                checked={enableMigPacking}
                onChange={(e) => onMigPackingChange(e.target.checked)}
              />
              <span>{t.controls.migPacking}</span>
            </label>
            <label className="switch-pill">
              <input
                type="checkbox"
                checked={enableGangScheduling}
                onChange={(e) => onGangSchedulingChange(e.target.checked)}
              />
              <span>{t.controls.gangAtomic}</span>
            </label>
            <label className="switch-pill">
              <input
                type="checkbox"
                checked={enforceNvLink}
                onChange={(e) => onNvLinkChange(e.target.checked)}
              />
              <span>{t.controls.nvLinkStrict}</span>
            </label>
          </div>
        </div>
      </div>

      {/* Weights & MIG Impact */}
      <div className="two-col-grid">
        <div className="panel-card">
          <h3 className="panel-title">{t.binPackTab.pluginWeightsTitle}</h3>
          <div className="weight-list">
            {PLUGIN_WEIGHTS.map((pw) => (
              <div key={pw.name} className="weight-row">
                <div className="weight-meta">
                  <span>{pw.name}</span>
                  <span className="mono">{pw.weight}%</span>
                </div>
                <div className="weight-bar-track">
                  <div
                    className="weight-bar-fill"
                    style={{ width: `${pw.weight * 2}%`, backgroundColor: pw.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel-card">
          <h3 className="panel-title">{t.binPackTab.migComparisonTitle}</h3>
          <div className="mig-compare-cards">
            <div className="mig-box emerald-border">
              <div className="mig-box-head">
                <span className="pill-emerald">MIG PACKING ON</span>
                <strong className="mono emerald-text">{migPackedNodesUsed} GPUs</strong>
              </div>
              <p className="mig-desc">{t.binPackTab.migPackedSummary}</p>
              <div className="mig-slot-strip">
                <div className="mig-phys-gpu">
                  <span className="mono">GPU-0 [1g.10gb x6]</span>
                  <div className="mig-slices-row">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <span key={i} className="slice-chip amber-bg" />
                    ))}
                    <span className="slice-chip free-bg" />
                  </div>
                </div>
                <div className="mig-phys-gpu">
                  <span className="mono">GPU-1 [3g.40gb x2]</span>
                  <div className="mig-slices-row">
                    <span className="slice-chip amber-bg wide" />
                    <span className="slice-chip amber-bg wide" />
                  </div>
                </div>
              </div>
            </div>

            <div className="mig-box crimson-border">
              <div className="mig-box-head">
                <span className="pill-crimson">MIG PACKING OFF</span>
                <strong className="mono crimson-text">{migUnpackedNodesUsed} GPUs</strong>
              </div>
              <p className="mig-desc">{t.binPackTab.migUnpackedSummary}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Placement Audit Table */}
      <div className="panel-card">
        <h3 className="panel-title">{t.binPackTab.decisionsTableTitle}</h3>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.binPackTab.colPod}</th>
                <th>{t.binPackTab.colGroup}</th>
                <th>{t.binPackTab.colGpuMig}</th>
                <th>{t.binPackTab.colNode}</th>
                <th>{t.binPackTab.colNvLink}</th>
                <th>{t.binPackTab.colScore}</th>
                <th>{t.binPackTab.colStatus}</th>
              </tr>
            </thead>
            <tbody>
              {scheduleResult.placements.map((p) => (
                <tr key={p.podId}>
                  <td className="mono strong-cell">{p.podId}</td>
                  <td className="mono muted-cell">{p.podGroupName ?? "--"}</td>
                  <td className="mono">
                    {p.migProfile === "None"
                      ? `${p.assignedGpuSlots.length || "-"}x Full GPU`
                      : `1x ${p.migProfile}`}
                  </td>
                  <td className="mono azure-text">{p.assignedNodeId ?? "UNBOUND"}</td>
                  <td className="mono emerald-text">{p.assignedNvLinkDomain ?? "--"}</td>
                  <td className="mono">{p.winningScore.toFixed(1)} / 100</td>
                  <td>
                    <span className={p.scheduled ? "status-chip bound" : "status-chip pending"}>
                      {p.scheduled ? t.binPackTab.statusBound : t.binPackTab.statusPending}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filter Rejection Diagnostics */}
      {allRejections.length > 0 && (
        <div className="panel-card">
          <h3 className="panel-title">{t.binPackTab.filterRejectionsTitle}</h3>
          <div className="rejection-list">
            {allRejections.map((rej, idx) => (
              <div key={`${rej.podId}-${rej.nodeId}-${idx}`} className="rejection-item">
                <span className="mono azure-text">{rej.podId}</span>
                <span className="mono muted-cell">{rej.nodeId}</span>
                <span className="pill-amber">{rej.pluginName}</span>
                <span className="rejection-reason">{rej.reason}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
