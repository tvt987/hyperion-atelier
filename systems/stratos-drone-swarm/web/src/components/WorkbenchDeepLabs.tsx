import { startTransition, useState } from 'react';
import type { SwarmSimulationRequest, SwarmSimulationResponse } from '../engine/types';
import type { Translations } from '../i18n/translations';
import AntiJammingConsensusTab from './AntiJammingConsensusTab';
import MavlinkExportTab from './MavlinkExportTab';
import OrcaUwbSlamTab from './OrcaUwbSlamTab';

export type DeepLabSection = 'all' | 'orca' | 'bft' | 'export';

interface WorkbenchDeepLabsProps {
  config: SwarmSimulationRequest;
  simulation: SwarmSimulationResponse;
  onInjectPeakAttack: () => void;
  t: Translations;
}

export default function WorkbenchDeepLabs({
  config,
  simulation,
  onInjectPeakAttack,
  t,
}: WorkbenchDeepLabsProps) {
  const [section, setSection] = useState<DeepLabSection>('orca');
  const a = simulation.analytics;
  const fallbackCount = simulation.drones.filter(
    (d) => d.nav_mode === 'UWB_SLAM_FALLBACK',
  ).length;

  return (
    <section className="deep-workbench-root" aria-label={t.deepLabs.heading}>
      {/* Tactical 6-Tile KPI Telemetry Ribbon */}
      <div className="kpi-grid" aria-label="Swarm Telemetry Summary">
        <div className="kpi-tile">
          <span className="kpi-label">{t.kpis.minSeparation}</span>
          <span className={`kpi-value ${simulation.collision_free ? 'lime' : 'red'}`}>
            {simulation.min_separation_overall_m.toFixed(2)} m
          </span>
          <span className="kpi-meta">
            {t.kpis.vsEnvelope}: {simulation.safety_radius_m.toFixed(1)}m · CBF {a.cbf_safe_pairs_pct.toFixed(0)}%
          </span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">{t.kpis.orcaInterventions}</span>
          <span className="kpi-value cyan">{simulation.total_orca_interventions}</span>
          <span className="kpi-meta">
            Hungarian: -{a.hungarian_savings_pct.toFixed(1)}% ({a.hungarian_total_cost_m.toFixed(0)}m)
          </span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">{t.kpis.uwbVsGps}</span>
          <span className="kpi-value cyan">{simulation.uwb_slam_rmse_final_cm.toFixed(1)} cm</span>
          <span className="kpi-meta">
            GPS {simulation.gps_rmse_final_cm.toFixed(0)}cm ({simulation.uwb_improvement_ratio.toFixed(1)}x)
          </span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">{t.kpis.meshAndGdop}</span>
          <span className={`kpi-value ${a.mesh_connected ? 'lime' : 'red'}`}>
            {a.algebraic_connectivity_lambda2.toFixed(2)}
          </span>
          <span className="kpi-meta">
            {simulation.uwb_covariance.mesh_links_count} links · GDOP {simulation.uwb_covariance.gdop.toFixed(2)} · {fallbackCount} VIO
          </span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">{t.kpis.raftConsensus}</span>
          <span className={`kpi-value ${simulation.consensus.quorum_safe ? 'lime' : 'red'}`}>
            {simulation.consensus.leader_id} / T{simulation.consensus.term}
          </span>
          <span className="kpi-meta">
            {t.kpis.quarantinedTag}: {simulation.consensus.quarantined_nodes} · {simulation.consensus.gossip_convergence_ms}ms
          </span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">{t.kpis.fleetEndurance}</span>
          <span className="kpi-value amber">{a.cruise_endurance_min.toFixed(1)} min</span>
          <span className="kpi-meta">
            Hover {a.hover_endurance_min.toFixed(1)}m · {a.cruise_range_km.toFixed(1)} km · {simulation.avg_battery_pct.toFixed(0)}%
          </span>
        </div>
      </div>

      {/* Deep Workbench Module Filter Header (never unmounts Hero 3D Canvas above!) */}
      <div className="tactical-card deep-lab-nav-card">
        <div className="card-heading" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">{t.deepLabs.heading}</h2>
            <p className="card-sub">{t.deepLabs.subtitle}</p>
          </div>
          <div className="deep-filter-bar" role="group" aria-label="Deep Lab Modules">
            {(
              [
                ['all', t.deepLabs.allModules],
                ['orca', t.deepLabs.orcaLab],
                ['bft', t.deepLabs.bftLab],
                ['export', t.deepLabs.exportLab],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`cam-btn ${section === id ? 'active' : ''}`}
                onClick={() => startTransition(() => setSection(id))}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {(section === 'all' || section === 'orca') && (
        <OrcaUwbSlamTab simulation={simulation} t={t} />
      )}

      {(section === 'all' || section === 'bft') && (
        <AntiJammingConsensusTab
          config={config}
          simulation={simulation}
          onInjectPeakAttack={onInjectPeakAttack}
          t={t}
        />
      )}

      {(section === 'all' || section === 'export') && (
        <MavlinkExportTab config={config} t={t} />
      )}
    </section>
  );
}
