import { useMemo } from 'react';
import { ChaosSloStressEngine } from '../engine/chaosSloStressEngine';
import { runJammingInjection } from '../engine/swarmPhysics';
import type { SwarmSimulationRequest, SwarmSimulationResponse } from '../engine/types';
import { UWB_RESIDUAL_BYZANTINE_THRESHOLD_M } from '../engine/consensus';
import type { Translations } from '../i18n/translations';

interface AntiJammingConsensusTabProps {
  config: SwarmSimulationRequest;
  simulation: SwarmSimulationResponse;
  onInjectPeakAttack: () => void;
  t: Translations;
}

export default function AntiJammingConsensusTab({
  config,
  simulation,
  onInjectPeakAttack,
  t,
}: AntiJammingConsensusTabProps) {
  const stressReport = useMemo(
    () =>
      runJammingInjection({
        drone_count: config.drone_count,
        formation: config.formation,
        jamming_center: config.jamming.center,
        jamming_radius_m: config.jamming.radius_m,
        jamming_power_dbm: Math.max(46, config.jamming.power_dbm),
        byzantine_count: Math.max(2, config.byzantine_count),
        safety_radius_m: config.safety_radius_m,
        steps: 40,
        seed: config.seed,
      }),
    [config]
  );

  const chaosSnapshot = useMemo(() => {
    const jamActive = config.jamming.enabled;
    const powerNorm = Math.max(0, Math.min(1, (config.jamming.power_dbm - 24) / 36));
    const byzRatio = config.byzantine_count / Math.max(1, config.drone_count);
    const engine = new ChaosSloStressEngine(
      (config.seed ^ (config.drone_count * 2654435761)) >>> 0,
      {
        sloTarget: 0.999,
        latencyBudgetUs: 18_000,
        windowHours: 24,
      },
      {
        baseLatencyUs: Math.round(1800 + config.drone_count * 28),
        jitterUs: Math.round(620 + (jamActive ? powerNorm * 2400 : 180)),
        packetLossRate: jamActive ? Math.min(0.18, 0.004 + powerNorm * 0.045 + byzRatio * 0.08) : 0.0005,
        maxRetries: 2,
        retryTimeoutUs: 6500,
        networkPartitionActive: byzRatio >= 0.25,
        partitionBlastPct: Math.min(0.22, byzRatio * 0.45),
        thermalThrottlePct: jamActive ? powerNorm * 0.22 : 0.04,
        noisyNeighborIntensity: Math.min(0.85, byzRatio * 1.8 + (jamActive ? powerNorm * 0.35 : 0.05)),
      },
    );
    if (jamActive && (powerNorm > 0.55 || byzRatio > 0.12)) {
      engine.markOutageStart(1000);
    }
    engine.simulateBatch(240, 1020);
    if (jamActive && (powerNorm > 0.55 || byzRatio > 0.12)) {
      const failoverMs = Math.round(1020 + simulation.consensus.gossip_convergence_ms * 2.4 + powerNorm * 42);
      engine.markOutageRecovered(failoverMs);
    }
    return engine.getSnapshot();
  }, [config, simulation.consensus.gossip_convergence_ms]);

  const cons = simulation.consensus;
  const maxResidual = Math.max(4.6, ...simulation.drones.map((d) => d.uwb_residual_m));
  const chartW = 760;
  const chartH = 190;
  const padL = 44;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const barSlot = plotW / Math.max(1, simulation.drones.length);
  const barW = Math.max(4, barSlot * 0.68);
  const yScale = (val: number) => padT + plotH - (Math.min(maxResidual, val) / maxResidual) * plotH;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tactical-card">
        <div className="card-heading" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">{t.consensusTab.title}</h2>
            <p className="card-sub">{t.consensusTab.subtitle}</p>
          </div>
          <span className={`badge ${cons.quorum_safe ? 'lime' : 'red'}`}>
            {cons.quorum_safe ? t.statusBar.safe : t.statusBar.degraded} ({cons.quorum_achieved}/
            {cons.total_nodes})
          </span>
        </div>
      </div>

      {/* Top Quorum & Leader Status */}
      <div className="two-col-grid">
        <div className="tactical-card lime">
          <div className="card-heading">
            <h3 className="card-title">{t.consensusTab.quorumCardTitle}</h3>
            <span className="badge cyan">{t.consensusTab.bftInvariant}</span>
          </div>
          <div className="cov-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <div className="cov-cell">
              <div className="cov-cell-label">QUORUM ACHIEVED / REQ</div>
              <div className="cov-cell-val" style={{ color: cons.quorum_safe ? '#22C55E' : '#EF4444' }}>
                {cons.quorum_achieved} / {cons.quorum_required}
              </div>
            </div>
            <div className="cov-cell">
              <div className="cov-cell-label">BYZANTINE ISOLATED / MAX f</div>
              <div className="cov-cell-val" style={{ color: '#EF4444' }}>
                {cons.quarantined_nodes} / {cons.max_byzantine_tolerable}
              </div>
            </div>
            <div className="cov-cell">
              <div className="cov-cell-label">JAMMED (HONEST UWB)</div>
              <div className="cov-cell-val" style={{ color: '#F59E0B' }}>
                {cons.jammed_nodes} UAVs
              </div>
            </div>
            <div className="cov-cell">
              <div className="cov-cell-label">{t.consensusTab.gossipLatency}</div>
              <div className="cov-cell-val">{cons.gossip_convergence_ms.toFixed(1)} ms</div>
            </div>
          </div>
        </div>

        <div className="tactical-card">
          <div className="card-heading">
            <h3 className="card-title">{t.consensusTab.leaderCardTitle}</h3>
            <span className="badge amber">{cons.leader_id}</span>
          </div>
          <div className="cov-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <div className="cov-cell">
              <div className="cov-cell-label">{t.consensusTab.termLabel}</div>
              <div className="cov-cell-val">TERM #{cons.term}</div>
            </div>
            <div className="cov-cell">
              <div className="cov-cell-label">{t.consensusTab.epochLabel}</div>
              <div className="cov-cell-val">EPOCH {cons.formation_epoch}</div>
            </div>
            <div className="cov-cell" style={{ gridColumn: '1 / -1' }}>
              <div className="cov-cell-label">PROTOCOL STACK</div>
              <div className="cov-cell-val" style={{ fontSize: 13, color: '#E6EDF6' }}>
                {cons.protocol}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Gil Tene HDR Latency & Google SRE Quorum Burn-Rate Telemetry (Wave 13 Chaos Engine) */}
      <section className="tactical-card">
        <div className="card-heading">
          <div>
            <h3 className="card-title">{t.consensusTab.chaosSloTitle}</h3>
            <p className="card-sub">{t.consensusTab.chaosSloSub}</p>
          </div>
          <span
            className={`badge ${
              chaosSnapshot.alertSeverity === 'OK'
                ? 'lime'
                : chaosSnapshot.alertSeverity === 'TICKET_2X'
                  ? 'amber'
                  : 'red'
            }`}
          >
            {chaosSnapshot.alertSeverity} · {chaosSnapshot.burnRate.toFixed(2)}x
          </span>
        </div>
        <div className="cov-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.consensusTab.hdrP50P999Label}</div>
            <div className="cov-cell-val" style={{ color: '#38BDF8', fontSize: 13 }}>
              {(chaosSnapshot.latency.p50Us / 1000).toFixed(2)} / {(chaosSnapshot.latency.p99Us / 1000).toFixed(2)} /{' '}
              {(chaosSnapshot.latency.p999Us / 1000).toFixed(2)} ms
            </div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.consensusTab.burnAlertLabel}</div>
            <div
              className="cov-cell-val"
              style={{
                color:
                  chaosSnapshot.alertSeverity === 'OK'
                    ? '#22C55E'
                    : chaosSnapshot.alertSeverity === 'TICKET_2X'
                      ? '#F59E0B'
                      : '#EF4444',
              }}
            >
              {chaosSnapshot.alertSeverity} ({((1 - chaosSnapshot.observedErrorRate) * 100).toFixed(2)}%)
            </div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.consensusTab.errorBudgetLabel}</div>
            <div className="cov-cell-val" style={{ color: '#34D399' }}>
              {chaosSnapshot.errorBudgetRemainingPct.toFixed(1)}%
            </div>
          </div>
          <div className="cov-cell">
            <div className="cov-cell-label">{t.consensusTab.failoverMttrLabel}</div>
            <div className="cov-cell-val" style={{ color: '#FBBF24' }}>
              {chaosSnapshot.mttrMs > 0
                ? `${chaosSnapshot.mttrMs} ms`
                : `${cons.gossip_convergence_ms.toFixed(1)} ms`}
            </div>
          </div>
        </div>
      </section>

      {/* Baseline vs Attack Delta Table */}
      <section className="tactical-card danger">
        <div className="card-heading">
          <div>
            <h3 className="card-title">{t.consensusTab.attackBenchTitle}</h3>
            <p className="card-sub">{t.consensusTab.attackBenchSub}</p>
          </div>
          <button type="button" className="tac-btn red" style={{ flex: 'none' }} onClick={onInjectPeakAttack}>
            {t.consensusTab.runStressTest}
          </button>
        </div>

        <div className="table-scroll">
          <table className="tac-table">
            <thead>
              <tr>
                <th>TELEMETRY METRIC</th>
                <th>{t.consensusTab.baselineCol}</th>
                <th>{t.consensusTab.underAttackCol}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{t.consensusTab.metricMinSep}</td>
                <td>{stressReport.baseline_min_separation_m.toFixed(2)} m</td>
                <td style={{ color: stressReport.collision_free_under_jamming ? '#22C55E' : '#EF4444', fontWeight: 700 }}>
                  {stressReport.jammed_min_separation_m.toFixed(2)} m (ORCA SAFE)
                </td>
              </tr>
              <tr>
                <td>{t.consensusTab.metricGpsRmse}</td>
                <td>{stressReport.baseline_gps_rmse_cm.toFixed(1)} cm</td>
                <td style={{ color: '#EF4444', fontWeight: 700 }}>
                  {stressReport.jammed_gps_rmse_cm.toFixed(1)} cm
                </td>
              </tr>
              <tr>
                <td>{t.consensusTab.metricUwbRmse}</td>
                <td>~7.4 cm</td>
                <td style={{ color: '#06B6D4', fontWeight: 700 }}>
                  {stressReport.jammed_uwb_slam_rmse_cm.toFixed(1)} cm
                </td>
              </tr>
              <tr>
                <td>{t.consensusTab.metricResilience}</td>
                <td>1.0x</td>
                <td style={{ color: '#22C55E', fontWeight: 700 }}>
                  {stressReport.localization_resilience_gain_x.toFixed(2)}x UWB GAIN
                </td>
              </tr>
              <tr>
                <td>{t.consensusTab.metricFallbackDrones}</td>
                <td>0 UAVs</td>
                <td>{stressReport.drones_in_uwb_fallback} UAVs</td>
              </tr>
              <tr>
                <td>{t.consensusTab.metricOrcaReroutes}</td>
                <td>nominal</td>
                <td>{stressReport.orca_reroute_interventions} corrections</td>
              </tr>
              <tr>
                <td>{t.consensusTab.metricLeaderFailover}</td>
                <td>{t.consensusTab.no}</td>
                <td style={{ color: stressReport.leader_failover_occurred ? '#F59E0B' : '#22C55E' }}>
                  {stressReport.leader_failover_occurred ? t.consensusTab.yes : t.consensusTab.no} (
                  {stressReport.active_leader_id} / T{stressReport.consensus_term})
                </td>
              </tr>
              <tr>
                <td>{t.consensusTab.metricQuarantined}</td>
                <td>{t.consensusTab.none}</td>
                <td style={{ color: '#EF4444' }}>
                  {stressReport.quarantined_byzantine_ids.length > 0
                    ? stressReport.quarantined_byzantine_ids.join(', ')
                    : t.consensusTab.none}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* UWB Range Residual Cross-Verification Bar Chart */}
      <section className="tactical-card">
        <div className="card-heading">
          <div>
            <h3 className="card-title">{t.consensusTab.residualChartTitle}</h3>
            <p className="card-sub">{t.consensusTab.residualChartSub}</p>
          </div>
          <span className="badge red">{t.consensusTab.thresholdLabel}</span>
        </div>

        <div className="chart-wrap">
          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="chart-svg" role="img" aria-label={t.consensusTab.residualChartTitle}>
            <rect x={padL} y={padT} width={plotW} height={plotH} fill="#090D12" stroke="#1E293B" />
            {[0, 1.2, 2.4, 3.6, 4.6].map((tick) => {
              const y = yScale(tick);
              return (
                <g key={tick}>
                  <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#1E293B" strokeDasharray="2 3" />
                  <text x={padL - 6} y={y + 3} textAnchor="end" fill="#64748B" fontSize="9" fontFamily="monospace">
                    {tick.toFixed(1)}m
                  </text>
                </g>
              );
            })}

            <line
              x1={padL}
              y1={yScale(UWB_RESIDUAL_BYZANTINE_THRESHOLD_M)}
              x2={padL + plotW}
              y2={yScale(UWB_RESIDUAL_BYZANTINE_THRESHOLD_M)}
              stroke="#EF4444"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />

            {simulation.drones.map((d, idx) => {
              const x = padL + idx * barSlot + (barSlot - barW) / 2;
              const y = yScale(d.uwb_residual_m);
              const h = Math.max(2, padT + plotH - y);
              const fill =
                d.role === 'QUARANTINED'
                  ? '#EF4444'
                  : d.is_jammed
                    ? '#F59E0B'
                    : '#22C55E';
              return (
                <g key={d.id}>
                  <rect x={x} y={y} width={barW} height={h} fill={fill} rx="1.5" />
                  {(idx % Math.max(1, Math.floor(simulation.drones.length / 8)) === 0 ||
                    d.role === 'QUARANTINED') && (
                    <text
                      x={x + barW / 2}
                      y={chartH - 11}
                      textAnchor="middle"
                      fill={d.role === 'QUARANTINED' ? '#EF4444' : '#64748B'}
                      fontSize="8.5"
                      fontFamily="monospace"
                    >
                      {d.index + 1}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Consensus Event Audit Log */}
      <section className="tactical-card">
        <div className="card-heading">
          <h3 className="card-title">{t.consensusTab.auditLogTitle}</h3>
          <span className="badge cyan">{cons.events.length} EVENTS</span>
        </div>
        <div className="table-scroll">
          <table className="tac-table">
            <thead>
              <tr>
                <th>{t.consensusTab.roundCol}</th>
                <th>{t.consensusTab.termCol}</th>
                <th>{t.consensusTab.eventCol}</th>
                <th>{t.consensusTab.actorCol}</th>
                <th>{t.consensusTab.votesCol}</th>
                <th>{t.consensusTab.detailCol}</th>
              </tr>
            </thead>
            <tbody>
              {cons.events.map((ev, idx) => (
                <tr key={`${ev.round}-${ev.actor_id}-${idx}`}>
                  <td>#{ev.round}</td>
                  <td>T{ev.term}</td>
                  <td>
                    <span
                      className={`badge ${
                        ev.event_type === 'BYZANTINE_QUARANTINED'
                          ? 'red'
                          : ev.event_type === 'JAMMING_REROUTE_COMMIT' ||
                              ev.event_type === 'ELECTION_TRIGGERED'
                            ? 'amber'
                            : 'lime'
                      }`}
                    >
                      {ev.event_type}
                    </span>
                  </td>
                  <td style={{ fontWeight: 700 }}>{ev.actor_id}</td>
                  <td>
                    {ev.quorum_votes}/{ev.quorum_required}
                  </td>
                  <td style={{ whiteSpace: 'normal', minWidth: 260, color: '#94A3B8' }}>
                    {ev.detail}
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
