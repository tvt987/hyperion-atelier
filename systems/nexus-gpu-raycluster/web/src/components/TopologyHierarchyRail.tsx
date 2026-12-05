import {
  BLADES_PER_RACK,
  type GpuBladeTelemetry,
  type StepReplaySnapshot,
} from "../engine/clusterTopologyEngine";
import type { TranslationCatalog } from "../i18n/translations";

interface TopologyHierarchyRailProps {
  t: TranslationCatalog;
  collapsed: boolean;
  onToggleCollapse: () => void;
  replay: StepReplaySnapshot;
  selectedBladeId: string | null;
  selectedRackIndex: number | null;
  selectedLinkId: string | null;
  onSelectBlade: (bladeId: string, rackIndex: number) => void;
  onSelectRack: (rackIndex: number) => void;
  onSelectLink: (linkId: string) => void;
}

function bladeCellColor(b: GpuBladeTelemetry): string {
  if (b.isDrained) return "#475569";
  if (b.isHotSpare) return "#10b981";
  if (b.fault === "HBM_ECC_XID79") return "#ff1755";
  if (b.junctionTempC >= 84) return "#f43f5e";
  if (b.junctionTempC >= 68) return "#f59e0b";
  if (b.junctionTempC >= 56) return "#0ea5e9";
  return "#0d9488";
}

export default function TopologyHierarchyRail({
  t,
  collapsed,
  onToggleCollapse,
  replay,
  selectedBladeId,
  selectedRackIndex,
  selectedLinkId,
  onSelectBlade,
  onSelectRack,
  onSelectLink,
}: TopologyHierarchyRailProps) {
  if (collapsed) {
    return (
      <aside className="noc-left-rail collapsed" aria-label={t.hierarchy.title}>
        <button
          type="button"
          className="rail-toggle-btn"
          onClick={onToggleCollapse}
          aria-label={t.header.expandLeft}
          title={t.header.expandLeft}
        >
          &gt;&gt;
        </button>
        <div className="rail-collapsed-stack">
          {replay.racks.map((rack) => (
            <button
              key={rack.rackId}
              type="button"
              className={`mini-rack-pill status-${rack.status.toLowerCase()} ${
                selectedRackIndex === rack.rackIndex ? "selected" : ""
              }`}
              onClick={() => onSelectRack(rack.rackIndex)}
              title={`${rack.rackId}: ${rack.maxTempC.toFixed(1)} C`}
            >
              R{rack.rackIndex}
            </button>
          ))}
        </div>
      </aside>
    );
  }

  return (
    <aside className="noc-left-rail" aria-label={t.hierarchy.title}>
      <div className="rail-header">
        <div>
          <h2 className="rail-title">{t.hierarchy.title}</h2>
          <p className="rail-sub">{t.hierarchy.subtitle}</p>
        </div>
        <button
          type="button"
          className="rail-toggle-btn"
          onClick={onToggleCollapse}
          aria-label={t.header.collapseLeft}
          title={t.header.collapseLeft}
        >
          &lt;&lt;
        </button>
      </div>

      <div className="rail-scroll">
        <div className="rail-section-label">{t.hierarchy.racksHeading}</div>
        <div className="rack-tree-list">
          {replay.racks.map((rack) => {
            const blades = replay.blades.slice(
              rack.rackIndex * BLADES_PER_RACK,
              (rack.rackIndex + 1) * BLADES_PER_RACK
            );
            const isSelRack = selectedRackIndex === rack.rackIndex;
            return (
              <div
                key={rack.rackId}
                className={`rack-node-card ${isSelRack ? "active" : ""} status-${rack.status.toLowerCase()}`}
              >
                <button
                  type="button"
                  className="rack-node-head"
                  onClick={() => onSelectRack(rack.rackIndex)}
                >
                  <span className="rack-node-name">{rack.rackId}</span>
                  <span className="rack-node-temp">{rack.maxTempC.toFixed(1)} C</span>
                </button>
                <div className="rack-node-meta">
                  <span>{rack.totalPowerKw.toFixed(1)} kW</span>
                  <span>
                    {rack.activeFaults > 0
                      ? `${rack.activeFaults} ${t.hierarchy.activeFaults}`
                      : t.hierarchy.cleanState}
                  </span>
                </div>
                <div className="blade-mini-grid" role="group" aria-label={`${rack.rackId} blades`}>
                  {blades.map((b) => {
                    const isSelBlade = selectedBladeId === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        className={`blade-cell ${isSelBlade ? "selected" : ""}`}
                        style={{ backgroundColor: bladeCellColor(b) }}
                        onClick={() => onSelectBlade(b.id, rack.rackIndex)}
                        title={`${b.id} | ${b.junctionTempC.toFixed(1)} C | ${b.fault}`}
                        aria-label={`${b.id} ${b.junctionTempC.toFixed(1)} C`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <p className="rail-hint">{t.hierarchy.clickBladeHint}</p>

        <div className="rail-section-label">{t.hierarchy.opticsHeading}</div>
        <div className="optic-link-list">
          {replay.opticLinks.map((link) => (
            <button
              key={link.id}
              type="button"
              className={`optic-link-row ${selectedLinkId === link.id ? "active" : ""} status-${link.status.toLowerCase()}`}
              onClick={() => onSelectLink(link.id)}
            >
              <span className="optic-link-id">{link.id}</span>
              <span className="optic-link-bw">{link.effectiveGbs.toFixed(0)} GB/s</span>
            </button>
          ))}
        </div>

        <div className="rail-section-label">{t.hierarchy.cdusHeading}</div>
        <div className="cdu-summary-box">
          <span className="status-dot emerald-dot" />
          <span>{t.hierarchy.cduStatus}</span>
        </div>
      </div>
    </aside>
  );
}
