import { Suspense, lazy } from 'react';
import type {
  CameraPreset,
  FormationType,
  SwarmSimulationRequest,
  SwarmSimulationResponse,
} from '../engine/types';
import type { Translations } from '../i18n/translations';

const TacticalAirspaceScene = lazy(() => import('./TacticalAirspaceScene'));

interface AirspaceSwarmTabProps {
  config: SwarmSimulationRequest;
  simulation: SwarmSimulationResponse;
  cameraPreset: CameraPreset;
  liveMotion: boolean;
  showUwbLinks: boolean;
  cameraResetSignal?: number;
  onCameraPresetChange: (preset: CameraPreset) => void;
  onLiveMotionToggle: () => void;
  onUwbLinksToggle: () => void;
  onConfigPatch: (patch: Partial<SwarmSimulationRequest>) => void;
  onJammingPatch: (patch: Partial<SwarmSimulationRequest['jamming']>) => void;
  onReseed: () => void;
  t: Translations;
}

const FORMATIONS: FormationType[] = ['v_wedge', 'geodesic_dome', 'search_grid', 'orbit_ring'];

const JAM_SECTORS: Array<{ id: 'center' | 'east' | 'apex'; x: number; y: number; z: number }> = [
  { id: 'center', x: 0, y: 38, z: 0 },
  { id: 'east', x: 12, y: 38, z: 4 },
  { id: 'apex', x: 2, y: 42, z: -26 },
];

export default function AirspaceSwarmTab({
  config,
  simulation,
  cameraPreset,
  liveMotion,
  showUwbLinks,
  cameraResetSignal = 0,
  onCameraPresetChange,
  onLiveMotionToggle,
  onUwbLinksToggle,
  onConfigPatch,
  onJammingPatch,
  onReseed,
  t,
}: AirspaceSwarmTabProps) {
  const activeSector =
    Math.abs(config.jamming.center.x) < 1 && Math.abs(config.jamming.center.z) < 1
      ? 'center'
      : config.jamming.center.z < -15
        ? 'apex'
        : 'east';

  const fallbackCount = simulation.drones.filter(
    (d) => d.nav_mode === 'UWB_SLAM_FALLBACK'
  ).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="airspace-layout">
        <Suspense
          fallback={<div className="loading-panel">INITIALIZING 3D AIRSPACE ENGINE...</div>}
        >
          <TacticalAirspaceScene
            drones={simulation.drones}
            uwbLinks={simulation.uwb_links}
            formation={config.formation}
            jamming={config.jamming}
            safetyRadiusM={config.safety_radius_m}
            uwbRangeM={config.uwb_range_m}
            liveMotion={liveMotion}
            showUwbLinks={showUwbLinks}
            cameraPreset={cameraPreset}
            cameraResetSignal={cameraResetSignal}
            onCameraPresetChange={onCameraPresetChange}
            t={t}
          />
        </Suspense>

        <aside className="tactical-card control-deck" aria-label={t.controls.missionDeck}>
          <div className="card-heading" style={{ marginBottom: 2 }}>
            <h2 className="card-title">{t.controls.missionDeck}</h2>
            <span className={`badge ${config.jamming.enabled ? 'red' : 'lime'}`}>
              {config.jamming.enabled ? t.controls.jammingActive : t.controls.jammingStandby}
            </span>
          </div>

          <div className="control-section">
            <div className="control-label-row">
              <span>{t.controls.formationHeading}</span>
              <span className="control-val">{t.formations[config.formation].short}</span>
            </div>
            <div className="formation-grid">
              {FORMATIONS.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`formation-btn ${config.formation === f ? 'active' : ''}`}
                  onClick={() => onConfigPatch({ formation: f })}
                >
                  <span className="formation-code">{t.formations[f].short}</span>
                  <span className="formation-name">{t.formations[f].label}</span>
                </button>
              ))}
            </div>
            <p className="formation-desc">{t.formations[config.formation].role}</p>
          </div>

          <div className="control-section">
            <div className="control-label-row">
              <label htmlFor="fleet-slider">{t.controls.fleetSize}</label>
              <span className="control-val">{config.drone_count} UAVs</span>
            </div>
            <input
              id="fleet-slider"
              type="range"
              min={16}
              max={64}
              step={4}
              value={config.drone_count}
              onChange={(e) => {
                const count = Number(e.target.value);
                onConfigPatch({
                  drone_count: count,
                  byzantine_count: Math.min(config.byzantine_count, Math.floor((count - 1) / 3)),
                });
              }}
              className="tac-slider"
            />
          </div>

          <div className="control-section">
            <div className="control-label-row">
              <label htmlFor="safety-slider">{t.controls.safetyEnvelope}</label>
              <span className="control-val">{config.safety_radius_m.toFixed(1)} m</span>
            </div>
            <input
              id="safety-slider"
              type="range"
              min={2.5}
              max={7.5}
              step={0.1}
              value={config.safety_radius_m}
              onChange={(e) => onConfigPatch({ safety_radius_m: Number(e.target.value) })}
              className="tac-slider"
            />
          </div>

          <div className="control-section">
            <div className="control-label-row">
              <span>{t.controls.rfJammingDome}</span>
              <span className="control-val" style={{ color: config.jamming.enabled ? '#EF4444' : '#22C55E' }}>
                {config.jamming.power_dbm.toFixed(0)} dBm / {config.jamming.radius_m.toFixed(0)}m
              </span>
            </div>
            <div className="toggle-row">
              <button
                type="button"
                className={`tac-btn ${config.jamming.enabled ? 'red' : 'lime'}`}
                onClick={() => onJammingPatch({ enabled: !config.jamming.enabled })}
              >
                {config.jamming.enabled ? t.controls.jammingActive : t.controls.jammingStandby}
              </button>
              <button
                type="button"
                className={`tac-btn ${showUwbLinks ? 'cyan' : ''}`}
                onClick={onUwbLinksToggle}
              >
                UWB: {showUwbLinks ? t.controls.on : t.controls.off}
              </button>
            </div>
          </div>

          <div className="control-section">
            <div className="control-label-row">
              <label htmlFor="jam-power-slider">{t.controls.jammerPower}</label>
              <span className="control-val">{config.jamming.power_dbm.toFixed(0)} dBm</span>
            </div>
            <input
              id="jam-power-slider"
              type="range"
              min={24}
              max={60}
              step={2}
              value={config.jamming.power_dbm}
              onChange={(e) => onJammingPatch({ power_dbm: Number(e.target.value) })}
              className="tac-slider"
            />
          </div>

          <div className="control-section">
            <div className="control-label-row">
              <label htmlFor="jam-radius-slider">{t.controls.jammerRadius}</label>
              <span className="control-val">{config.jamming.radius_m.toFixed(0)} m</span>
            </div>
            <input
              id="jam-radius-slider"
              type="range"
              min={14}
              max={42}
              step={2}
              value={config.jamming.radius_m}
              onChange={(e) => onJammingPatch({ radius_m: Number(e.target.value) })}
              className="tac-slider"
            />
          </div>

          <div className="control-section">
            <div className="control-label-row">
              <span>{t.controls.jammerSector}</span>
              <span className="control-val">
                ({config.jamming.center.x}, {config.jamming.center.y}, {config.jamming.center.z})
              </span>
            </div>
            <div className="sector-pills">
              {JAM_SECTORS.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  className={`mini-pill ${activeSector === sec.id ? 'active' : ''}`}
                  onClick={() =>
                    onJammingPatch({ center: { x: sec.x, y: sec.y, z: sec.z } })
                  }
                >
                  {sec.id === 'center'
                    ? t.controls.sectorCenter
                    : sec.id === 'east'
                      ? t.controls.sectorEast
                      : t.controls.sectorApex}
                </button>
              ))}
            </div>
          </div>

          <div className="control-section">
            <div className="control-label-row">
              <label htmlFor="byz-slider">{t.controls.byzantineSpoofers}</label>
              <span className="control-val">
                {config.byzantine_count} / {simulation.consensus.max_byzantine_tolerable} max
              </span>
            </div>
            <input
              id="byz-slider"
              type="range"
              min={0}
              max={8}
              step={1}
              value={config.byzantine_count}
              onChange={(e) => onConfigPatch({ byzantine_count: Number(e.target.value) })}
              className="tac-slider"
            />
          </div>

          <div className="toggle-row" style={{ marginTop: 'auto' }}>
            <button
              type="button"
              className={`tac-btn ${liveMotion ? 'lime' : 'amber'}`}
              onClick={onLiveMotionToggle}
            >
              {liveMotion ? t.controls.running : t.controls.paused}
            </button>
            <button type="button" className="tac-btn" onClick={onReseed}>
              {t.controls.reseedMission} #{config.seed % 1000}
            </button>
          </div>
        </aside>
      </div>

      {/* Tactical Telemetry KPI Ribbon */}
      <section className="kpi-grid" aria-label="Swarm Telemetry Summary">
        <div className="kpi-tile">
          <span className="kpi-label">{t.kpis.minSeparation}</span>
          <span className={`kpi-value ${simulation.collision_free ? 'lime' : 'red'}`}>
            {simulation.min_separation_overall_m.toFixed(2)} m
          </span>
          <span className="kpi-meta">
            {t.kpis.vsEnvelope}: {simulation.safety_radius_m.toFixed(1)} m
          </span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">{t.kpis.orcaInterventions}</span>
          <span className="kpi-value cyan">{simulation.total_orca_interventions}</span>
          <span className="kpi-meta">{t.kpis.reciprocalCorrections}</span>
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
          <span className="kpi-value lime">{simulation.uwb_covariance.mesh_links_count} links</span>
          <span className="kpi-meta">
            GDOP {simulation.uwb_covariance.gdop.toFixed(2)} | {fallbackCount} UWB-SLAM
          </span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">{t.kpis.raftConsensus}</span>
          <span className={`kpi-value ${simulation.consensus.quorum_safe ? 'lime' : 'red'}`}>
            {simulation.consensus.leader_id} / T{simulation.consensus.term}
          </span>
          <span className="kpi-meta">
            {t.kpis.quarantinedTag}: {simulation.consensus.quarantined_nodes} |{' '}
            {simulation.consensus.gossip_convergence_ms}ms
          </span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">{t.kpis.fleetEndurance}</span>
          <span className="kpi-value amber">{simulation.fleet_endurance_min.toFixed(1)} min</span>
          <span className="kpi-meta">
            {t.kpis.avgBattery}: {simulation.avg_battery_pct.toFixed(1)}%
          </span>
        </div>
      </section>
    </div>
  );
}
