import { useState } from 'react';
import type { SwarmSimulationResponse } from '../engine/types';
import type { Translations } from '../i18n/translations';
import SeparationChart from './SeparationChart';
import UwbRmseChart from './UwbRmseChart';

interface OrcaUwbSlamTabProps {
  simulation: SwarmSimulationResponse;
  t: Translations;
}

type DroneFilter = 'ALL' | 'UWB_FALLBACK' | 'QUARANTINED';

export default function OrcaUwbSlamTab({ simulation, t }: OrcaUwbSlamTabProps) {
  const [filter, setFilter] = useState<DroneFilter>('ALL');

  const filteredDrones = simulation.drones.filter((d) => {
    if (filter === 'UWB_FALLBACK') return d.nav_mode === 'UWB_SLAM_FALLBACK';
    if (filter === 'QUARANTINED') return d.role === 'QUARANTINED';
    return true;
  });

  const cov = simulation.uwb_covariance;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tactical-card">
        <div className="card-heading" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">{t.orcaTab.title}</h2>
            <p className="card-sub">{t.orcaTab.subtitle}</p>
          </div>
          <span className={`badge ${simulation.collision_free ? 'lime' : 'red'}`}>
            MIN SEP {simulation.min_separation_overall_m.toFixed(2)}m | UWB {cov.rmse_cm.toFixed(1)}cm
          </span>
        </div>
      </div>

      <div className="two-col-grid">
        <SeparationChart
          telemetry={simulation.telemetry}
          safetyRadiusM={simulation.safety_radius_m}
          t={t}
        />
        <UwbRmseChart
          telemetry={simulation.telemetry}
          improvementRatio={simulation.uwb_improvement_ratio}
          t={t}
        />
      </div>

      {/* 3x3 Covariance Matrix Summary */}
      <section className="tactical-card">
        <div className="card-heading">
          <div>
            <h3 className="card-title">{t.orcaTab.covMatrixTitle}</h3>
            <p className="card-sub">{t.orcaTab.covMatrixSub}</p>
          </div>
          <span className="badge cyan">
            {cov.active_anchors} ANCHORS + {cov.mesh_links_count} PEER LINKS
          </span>
        </div>

        <div className="cov-grid">
          <div className="cov-cell">
            <div className="cov-cell-label">{t.orcaTab.axisX}</div>
            <div className="cov-cell-val">{cov.p_xx_cm2.toFixed(2)} cm2</div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.orcaTab.axisY}</div>
            <div className="cov-cell-val">{cov.p_yy_cm2.toFixed(2)} cm2</div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.orcaTab.axisZ}</div>
            <div className="cov-cell-val">{cov.p_zz_cm2.toFixed(2)} cm2</div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.orcaTab.trace}</div>
            <div className="cov-cell-val" style={{ color: '#22C55E' }}>
              {cov.trace_cm2.toFixed(2)} cm2
            </div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.orcaTab.rmse3d}</div>
            <div className="cov-cell-val" style={{ color: '#22C55E' }}>
              {cov.rmse_cm.toFixed(2)} cm
            </div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.orcaTab.gdopLabel}</div>
            <div className="cov-cell-val">{cov.gdop.toFixed(3)}</div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.orcaTab.hdopLabel}</div>
            <div className="cov-cell-val">{cov.hdop.toFixed(3)}</div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.orcaTab.vdopLabel}</div>
            <div className="cov-cell-val">{cov.vdop.toFixed(3)}</div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.deepLabs.lambda2Title}</div>
            <div className="cov-cell-val" style={{ color: simulation.analytics.mesh_connected ? '#34D399' : '#F43F5E' }}>
              {simulation.analytics.algebraic_connectivity_lambda2.toFixed(3)}
            </div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.deepLabs.hungarianTitle}</div>
            <div className="cov-cell-val" style={{ color: '#38BDF8' }}>
              {simulation.analytics.hungarian_total_cost_m.toFixed(1)} m (-{simulation.analytics.hungarian_savings_pct.toFixed(1)}%)
            </div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.deepLabs.cbfTitle}</div>
            <div className="cov-cell-val" style={{ color: '#34D399' }}>
              h={simulation.analytics.cbf_min_barrier_h.toFixed(2)} ({simulation.analytics.cbf_safe_pairs_pct.toFixed(0)}%)
            </div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.deepLabs.enduranceTitle}</div>
            <div className="cov-cell-val" style={{ color: '#FBBF24' }}>
              {simulation.analytics.cruise_endurance_min.toFixed(1)}m / {simulation.analytics.cruise_range_km.toFixed(1)}km
            </div>
          </div>
        </div>
      </section>

      {/* Per-UAV Telemetry Inspector */}
      <section className="tactical-card">
        <div className="card-heading">
          <h3 className="card-title">{t.orcaTab.droneInspectorTitle}</h3>
          <div className="toggle-row" style={{ flex: 'none' }}>
            <button
              type="button"
              className={`cam-btn ${filter === 'ALL' ? 'active' : ''}`}
              onClick={() => setFilter('ALL')}
            >
              {t.orcaTab.filterAll} ({simulation.drones.length})
            </button>
            <button
              type="button"
              className={`cam-btn ${filter === 'UWB_FALLBACK' ? 'active' : ''}`}
              onClick={() => setFilter('UWB_FALLBACK')}
            >
              {t.orcaTab.filterUwb} (
              {simulation.drones.filter((d) => d.nav_mode === 'UWB_SLAM_FALLBACK').length})
            </button>
            <button
              type="button"
              className={`cam-btn ${filter === 'QUARANTINED' ? 'active' : ''}`}
              onClick={() => setFilter('QUARANTINED')}
            >
              {t.orcaTab.filterQuarantined} (
              {simulation.drones.filter((d) => d.role === 'QUARANTINED').length})
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="tac-table">
            <thead>
              <tr>
                <th>{t.orcaTab.colId}</th>
                <th>{t.orcaTab.colRole}</th>
                <th>{t.orcaTab.colNav}</th>
                <th>{t.orcaTab.colSep}</th>
                <th>{t.orcaTab.colGps}</th>
                <th>{t.orcaTab.colUwb}</th>
                <th>{t.orcaTab.colJs}</th>
                <th>{t.orcaTab.colResidual}</th>
                <th>{t.orcaTab.colBattery}</th>
              </tr>
            </thead>
            <tbody>
              {filteredDrones.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', color: '#94A3B8', padding: 18 }}>
                    {t.orcaTab.noMatchingDrones}
                  </td>
                </tr>
              ) : (
                filteredDrones.slice(0, 20).map((d) => (
                  <tr key={d.id}>
                    <td style={{ fontWeight: 700 }}>{d.id}</td>
                    <td>
                      <span
                        className={`badge ${
                          d.role === 'LEADER'
                            ? 'amber'
                            : d.role === 'QUARANTINED'
                              ? 'red'
                              : 'lime'
                        }`}
                      >
                        {d.role}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          d.nav_mode === 'UWB_SLAM_FALLBACK'
                            ? 'cyan'
                            : d.nav_mode === 'DEAD_RECKONING_GUARD'
                              ? 'red'
                              : 'lime'
                        }`}
                      >
                        {d.nav_mode}
                      </span>
                    </td>
                    <td>{d.min_neighbor_dist_m.toFixed(2)} m</td>
                    <td style={{ color: d.gps_rmse_cm > 120 ? '#EF4444' : '#E6EDF6' }}>
                      {d.gps_rmse_cm.toFixed(1)} cm
                    </td>
                    <td style={{ color: '#06B6D4' }}>{d.uwb_rmse_cm.toFixed(1)} cm</td>
                    <td style={{ color: d.jam_js_db >= 18 ? '#F59E0B' : '#94A3B8' }}>
                      {d.jam_js_db.toFixed(1)} dB
                    </td>
                    <td style={{ color: d.uwb_residual_m > 2.4 ? '#EF4444' : '#22C55E' }}>
                      {d.uwb_residual_m.toFixed(2)} m
                    </td>
                    <td>
                      {d.battery_pct.toFixed(1)}% ({d.endurance_min.toFixed(0)}m)
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
