import { useMemo, useState } from 'react';
import { encodeReplayToken } from '../engine/deterministicReplayCodec';
import {
  MAV_CMD_DO_CHANGE_SPEED,
  MAV_CMD_DO_SET_ROI_LOCATION,
  MAV_CMD_NAV_LOITER_TURNS,
  MAV_CMD_NAV_RETURN_TO_LAUNCH,
  MAV_CMD_NAV_TAKEOFF,
  MAV_CMD_NAV_WAYPOINT,
  exportMavlinkMission,
  exportSwarmGeoJson,
} from '../engine/mavlinkExport';
import type { SwarmSimulationRequest } from '../engine/types';
import type { Translations } from '../i18n/translations';

interface MavlinkExportTabProps {
  config: SwarmSimulationRequest;
  t: Translations;
}

const AIRFIELD_PRESETS = [
  { id: 'alpine', label: 'Nordic Fjord SAR (NO)', lat: 62.4722, lon: 6.1495, alt: 410.0 },
  { id: 'moffett', label: 'Moffett Sector (CA)', lat: 37.4275, lon: -122.1697, alt: 12.0 },
  { id: 'hcm', label: 'Saigon Corridor (VN)', lat: 10.7769, lon: 106.7009, alt: 8.0 },
];

const CMD_NAMES: Record<number, string> = {
  [MAV_CMD_NAV_WAYPOINT]: 'MAV_CMD_NAV_WAYPOINT (16)',
  [MAV_CMD_NAV_LOITER_TURNS]: 'MAV_CMD_NAV_LOITER_TURNS (18)',
  [MAV_CMD_NAV_RETURN_TO_LAUNCH]: 'MAV_CMD_NAV_RTL (20)',
  [MAV_CMD_NAV_TAKEOFF]: 'MAV_CMD_NAV_TAKEOFF (22)',
  [MAV_CMD_DO_CHANGE_SPEED]: 'MAV_CMD_DO_CHANGE_SPEED (178)',
  [MAV_CMD_DO_SET_ROI_LOCATION]: 'MAV_CMD_DO_SET_ROI (195)',
};

export default function MavlinkExportTab({ config, t }: MavlinkExportTabProps) {
  const [homeLat, setHomeLat] = useState(62.4722);
  const [homeLon, setHomeLon] = useState(6.1495);
  const [homeAlt, setHomeAlt] = useState(410.0);
  const [cruiseSpeed, setCruiseSpeed] = useState(12.0);
  const [copied, setCopied] = useState(false);
  const [replayCopied, setReplayCopied] = useState(false);
  const [replayDigest, setReplayDigest] = useState<string | null>(null);

  const exported = useMemo(
    () =>
      exportMavlinkMission({
        drone_count: config.drone_count,
        formation: config.formation,
        home_lat: homeLat,
        home_lon: homeLon,
        home_alt_m: homeAlt,
        cruise_speed_mps: cruiseSpeed,
        jamming: config.jamming,
        safety_radius_m: config.safety_radius_m,
        byzantine_count: config.byzantine_count,
        seed: config.seed,
      }),
    [config, homeLat, homeLon, homeAlt, cruiseSpeed]
  );

  const prettyJson = useMemo(() => JSON.stringify(exported.qgc_plan, null, 2), [exported]);

  const curlSnippet = useMemo(
    () =>
      `curl -X POST http://localhost:8051/api/v1/export-mavlink \\\n` +
      `  -H "Content-Type: application/json" \\\n` +
      `  -d '${JSON.stringify({
        drone_count: config.drone_count,
        formation: config.formation,
        home_lat: homeLat,
        home_lon: homeLon,
        home_alt_m: homeAlt,
        cruise_speed_mps: cruiseSpeed,
        safety_radius_m: config.safety_radius_m,
        byzantine_count: config.byzantine_count,
        seed: config.seed,
      })}'`,
    [config, homeLat, homeLon, homeAlt, cruiseSpeed]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prettyJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleCopyReplayUrl = async () => {
    try {
      const encoded = await encodeReplayToken({
        appId: 'stratos-drone-swarm',
        seed: config.seed >>> 0,
        stepCount: exported.waypoint_count,
        params: {
          drone_count: config.drone_count,
          formation: config.formation,
          safety_radius_m: config.safety_radius_m,
          uwb_range_m: config.uwb_range_m,
          byzantine_count: config.byzantine_count,
          jam_enabled: config.jamming.enabled,
          jam_x: config.jamming.center.x,
          jam_y: config.jamming.center.y,
          jam_z: config.jamming.center.z,
          jam_r: config.jamming.radius_m,
          jam_p: config.jamming.power_dbm,
        },
      });
      setReplayDigest(encoded.digestHex);
      if (typeof window !== 'undefined') {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('replay', encoded.token);
        window.history.replaceState(null, '', nextUrl.toString());
        await navigator.clipboard?.writeText(nextUrl.toString());
      }
      setReplayCopied(true);
      setTimeout(() => setReplayCopied(false), 2000);
    } catch {
      setReplayCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([prettyJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stratos-${config.formation}-${config.drone_count}uav.plan`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadGeoJson = () => {
    const geo = exportSwarmGeoJson({
      drone_count: config.drone_count,
      formation: config.formation,
      home_lat: homeLat,
      home_lon: homeLon,
      home_alt_m: homeAlt,
      cruise_speed_mps: cruiseSpeed,
      jamming: config.jamming,
      safety_radius_m: config.safety_radius_m,
      byzantine_count: config.byzantine_count,
      seed: config.seed,
    });
    const blob = new Blob([JSON.stringify(geo, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stratos-${config.formation}-${config.drone_count}uav.geojson`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrintDebrief = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tactical-card">
        <div className="card-heading" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">{t.mavlinkTab.title}</h2>
            <p className="card-sub">{t.mavlinkTab.subtitle}</p>
          </div>
          <span className="badge lime">
            {exported.format} // {exported.mavlink_dialect}
          </span>
        </div>
      </div>

      <div className="two-col-grid">
        {/* WGS-84 Datum Controls & Metadata */}
        <section className="tactical-card lime" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card-heading" style={{ marginBottom: 0 }}>
            <h3 className="card-title">{t.mavlinkTab.datumPanelTitle}</h3>
            <span className="badge cyan">{exported.leader_id}</span>
          </div>

          <div className="control-section">
            <span className="control-label-row">{t.mavlinkTab.presetAirfields}</span>
            <div className="sector-pills">
              {AIRFIELD_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`mini-pill ${Math.abs(homeLat - p.lat) < 0.01 ? 'active' : ''}`}
                  onClick={() => {
                    setHomeLat(p.lat);
                    setHomeLon(p.lon);
                    setHomeAlt(p.alt);
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field-grid">
            <div className="tac-field">
              <label htmlFor="lat-input">{t.mavlinkTab.homeLat}</label>
              <input
                id="lat-input"
                type="number"
                step={0.001}
                min={-89}
                max={89}
                value={homeLat}
                onChange={(e) => setHomeLat(Number(e.target.value) || 0)}
                className="tac-input"
              />
            </div>
            <div className="tac-field">
              <label htmlFor="lon-input">{t.mavlinkTab.homeLon}</label>
              <input
                id="lon-input"
                type="number"
                step={0.001}
                min={-180}
                max={180}
                value={homeLon}
                onChange={(e) => setHomeLon(Number(e.target.value) || 0)}
                className="tac-input"
              />
            </div>
            <div className="tac-field">
              <label htmlFor="alt-input">{t.mavlinkTab.homeAlt}</label>
              <input
                id="alt-input"
                type="number"
                step={1}
                value={homeAlt}
                onChange={(e) => setHomeAlt(Number(e.target.value) || 0)}
                className="tac-input"
              />
            </div>
            <div className="tac-field">
              <label htmlFor="speed-input">{t.mavlinkTab.cruiseSpeed}</label>
              <input
                id="speed-input"
                type="number"
                step={0.5}
                min={4}
                max={25}
                value={cruiseSpeed}
                onChange={(e) => setCruiseSpeed(Math.min(25, Math.max(4, Number(e.target.value) || 12)))}
                className="tac-input"
              />
            </div>
          </div>

          <div className="cov-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <div className="cov-cell">
              <div className="cov-cell-label">{t.mavlinkTab.waypointsLabel}</div>
              <div className="cov-cell-val">{exported.waypoint_count}</div>
            </div>
            <div className="cov-cell">
              <div className="cov-cell-label">{t.mavlinkTab.nfzGeofence}</div>
              <div
                className="cov-cell-val"
                style={{ color: exported.geofence_nfz_included ? '#EF4444' : '#94A3B8' }}
              >
                {exported.geofence_nfz_included ? t.mavlinkTab.included : t.mavlinkTab.omitted}
              </div>
            </div>
          </div>

          <div className="control-section">
            <span className="control-label-row">{t.mavlinkTab.checksumLabel}</span>
            <div className="checksum-strip">{replayDigest ?? exported.checksum_sha256}</div>
          </div>

          <div className="toggle-row export-btn-grid">
            <button type="button" className="tac-btn cyan" onClick={handleCopy}>
              {copied ? t.mavlinkTab.copied : t.mavlinkTab.copyJson}
            </button>
            <button type="button" className="tac-btn cyan" onClick={handleCopyReplayUrl}>
              {replayCopied ? t.mavlinkTab.replayCopied : t.mavlinkTab.copyReplayUrl}
            </button>
            <button type="button" className="tac-btn lime" onClick={handleDownload}>
              {t.mavlinkTab.downloadPlan}
            </button>
            <button type="button" className="tac-btn" onClick={handleDownloadGeoJson}>
              {t.mavlinkTab.downloadGeoJson}
            </button>
            <button type="button" className="tac-btn amber" onClick={handlePrintDebrief}>
              {t.mavlinkTab.printDebriefPdf}
            </button>
          </div>
        </section>

        {/* Compiled JSON Preview & cURL */}
        <section className="tactical-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="card-heading" style={{ marginBottom: 0 }}>
            <h3 className="card-title">{t.mavlinkTab.jsonViewerTitle}</h3>
            <span className="badge cyan">PX4 PRO // QUADROTOR</span>
          </div>
          <pre className="code-box">{prettyJson}</pre>
          <div>
            <div className="control-label-row" style={{ marginBottom: 4 }}>
              <span>{t.mavlinkTab.curlTitle}</span>
            </div>
            <pre className="code-box" style={{ maxHeight: 110, color: '#22C55E' }}>
              {curlSnippet}
            </pre>
          </div>
        </section>
      </div>

      {/* Compiled MAVLink Command Table */}
      <section className="tactical-card">
        <div className="card-heading">
          <h3 className="card-title">{t.mavlinkTab.tableTitle}</h3>
          <span className="badge lime">{exported.qgc_plan.mission.items.length} ITEMS</span>
        </div>
        <div className="table-scroll">
          <table className="tac-table">
            <thead>
              <tr>
                <th>{t.mavlinkTab.colSeq}</th>
                <th>{t.mavlinkTab.colCommand}</th>
                <th>{t.mavlinkTab.colLabel}</th>
                <th>{t.mavlinkTab.colAlt}</th>
                <th>{t.mavlinkTab.colCoords}</th>
              </tr>
            </thead>
            <tbody>
              {exported.qgc_plan.mission.items.map((item) => {
                const lat = item.params[4];
                const lon = item.params[5];
                const coords =
                  typeof lat === 'number' && typeof lon === 'number' && (lat !== 0 || lon !== 0)
                    ? `${lat.toFixed(6)}, ${lon.toFixed(6)}`
                    : 'VEHICLE_FRAME';
                return (
                  <tr key={item.doJumpId}>
                    <td>#{item.doJumpId}</td>
                    <td style={{ color: '#06B6D4' }}>
                      {CMD_NAMES[item.command] ?? `CMD_${item.command}`}
                    </td>
                    <td style={{ fontWeight: 600 }}>{item.label}</td>
                    <td>{typeof item.Altitude === 'number' ? `${item.Altitude.toFixed(1)} m` : '--'}</td>
                    <td>{coords}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
