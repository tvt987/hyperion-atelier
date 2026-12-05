import { runSwarmSimulation } from './swarmPhysics';
import type {
  ExportMavlinkRequest,
  ExportMavlinkResponse,
  MavlinkMissionItem,
  QgcPlan,
} from './types';
import { roundTo } from './uwbSlam';

export const EARTH_RADIUS_M = 6378137.0;

export const MAV_CMD_NAV_WAYPOINT = 16;
export const MAV_CMD_NAV_LOITER_TURNS = 18;
export const MAV_CMD_NAV_RETURN_TO_LAUNCH = 20;
export const MAV_CMD_NAV_TAKEOFF = 22;
export const MAV_CMD_DO_CHANGE_SPEED = 178;
export const MAV_CMD_DO_SET_ROI_LOCATION = 195;

export function enuToWgs84(
  eastM: number,
  upM: number,
  northM: number,
  homeLat: number,
  homeLon: number,
  homeAltM: number
): [number, number, number] {
  const latRad = (homeLat * Math.PI) / 180.0;
  const dLat = (northM / EARTH_RADIUS_M) * (180.0 / Math.PI);
  const cosLat = Math.max(0.01, Math.cos(latRad));
  const dLon = (eastM / (EARTH_RADIUS_M * cosLat)) * (180.0 / Math.PI);
  return [roundTo(homeLat + dLat, 7), roundTo(homeLon + dLon, 7), roundTo(homeAltM + upM, 2)];
}

/** Pure synchronous SHA-256 hex digest (NIST FIPS 180-4) for browser & Node deterministic checksums. */
export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  const bitLen = bytes.length * 8;
  const padLen = ((bytes.length + 9 + 63) >> 6) << 6;
  const padded = new Uint8Array(padLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(padLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < padLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = dv.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalStringify(v)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0
  );
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalStringify(v)}`).join(',')}}`;
}

export function exportMavlinkMission(req: ExportMavlinkRequest): ExportMavlinkResponse {
  const sim = runSwarmSimulation({
    drone_count: req.drone_count,
    formation: req.formation,
    steps: 36,
    dt: 0.15,
    safety_radius_m: req.safety_radius_m,
    jamming: req.jamming,
    byzantine_count: req.byzantine_count,
    seed: req.seed,
  });

  const items: MavlinkMissionItem[] = [];
  let seq = 1;

  const [takeoffLat, takeoffLon] = enuToWgs84(
    0.0,
    26.0,
    -45.0,
    req.home_lat,
    req.home_lon,
    req.home_alt_m
  );
  items.push({
    AMSLAltAboveTerrain: null,
    Altitude: 26.0,
    AltitudeMode: 1,
    autoContinue: true,
    command: MAV_CMD_NAV_TAKEOFF,
    doJumpId: seq++,
    frame: 3,
    params: [15.0, 0.0, 0.0, null, takeoffLat, takeoffLon, 26.0],
    type: 'SimpleItem',
    label: 'SWARM_ASSEMBLY_TAKEOFF',
  });

  items.push({
    autoContinue: true,
    command: MAV_CMD_DO_CHANGE_SPEED,
    doJumpId: seq++,
    frame: 2,
    params: [1.0, roundTo(req.cruise_speed_mps, 2), -1.0, 0.0, 0.0, 0.0, 0.0],
    type: 'SimpleItem',
    label: 'SET_ORCA_CRUISE_SPEED',
  });

  const healthyDrones = sim.drones
    .filter((d) => d.role !== 'QUARANTINED')
    .sort((a, b) => {
      const aLead = a.role === 'LEADER' ? 0 : 1;
      const bLead = b.role === 'LEADER' ? 0 : 1;
      if (aLead !== bLead) return aLead - bLead;
      return a.index - b.index;
    })
    .slice(0, Math.min(16, sim.drones.length));

  for (const d of healthyDrones) {
    const [lat, lon] = enuToWgs84(
      d.position.x,
      d.position.y,
      d.position.z,
      req.home_lat,
      req.home_lon,
      req.home_alt_m
    );
    items.push({
      AMSLAltAboveTerrain: null,
      Altitude: roundTo(d.position.y, 2),
      AltitudeMode: 1,
      autoContinue: true,
      command: MAV_CMD_NAV_WAYPOINT,
      doJumpId: seq++,
      frame: 3,
      params: [
        0.0,
        roundTo(req.safety_radius_m * 0.5, 2),
        0.0,
        null,
        lat,
        lon,
        roundTo(d.position.y, 2),
      ],
      type: 'SimpleItem',
      label: `${d.id}_${d.nav_mode}`,
    });
  }

  const [roiLat, roiLon] = enuToWgs84(0.0, 0.0, 0.0, req.home_lat, req.home_lon, req.home_alt_m);
  items.push({
    autoContinue: true,
    command: MAV_CMD_DO_SET_ROI_LOCATION,
    doJumpId: seq++,
    frame: 3,
    params: [0.0, 0.0, 0.0, 0.0, roiLat, roiLon, 0.0],
    type: 'SimpleItem',
    label: 'TACTICAL_SECTOR_ROI',
  });

  if (req.formation === 'orbit_ring' || req.formation === 'geodesic_dome') {
    items.push({
      AMSLAltAboveTerrain: null,
      Altitude: 40.0,
      AltitudeMode: 1,
      autoContinue: true,
      command: MAV_CMD_NAV_LOITER_TURNS,
      doJumpId: seq++,
      frame: 3,
      params: [2.0, 0.0, 38.0, 0.0, roiLat, roiLon, 40.0],
      type: 'SimpleItem',
      label: 'PERIMETER_ORBIT_HOLD',
    });
  }

  items.push({
    autoContinue: true,
    command: MAV_CMD_NAV_RETURN_TO_LAUNCH,
    doJumpId: seq++,
    frame: 2,
    params: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    type: 'SimpleItem',
    label: 'SWARM_RTL_RECOVERY',
  });

  const cornersEnu: Array<[number, number, number]> = [
    [-110.0, 0.0, -110.0],
    [110.0, 0.0, -110.0],
    [110.0, 0.0, 110.0],
    [-110.0, 0.0, 110.0],
  ];
  const fencePolygon: Array<[number, number]> = cornersEnu.map(([e, u, n]) => {
    const [lat, lon] = enuToWgs84(e, u, n, req.home_lat, req.home_lon, req.home_alt_m);
    return [lat, lon];
  });

  const fenceCircles: QgcPlan['geoFence']['circles'] = [];
  if (req.jamming.enabled) {
    const [jamLat, jamLon] = enuToWgs84(
      req.jamming.center.x,
      req.jamming.center.y,
      req.jamming.center.z,
      req.home_lat,
      req.home_lon,
      req.home_alt_m
    );
    fenceCircles.push({
      circle: {
        center: [jamLat, jamLon],
        radius: roundTo(req.jamming.radius_m, 2),
      },
      inclusion: false,
      version: 1,
      label: 'RF_JAMMING_NFZ_EXCLUSION',
    });
  }

  const [rallyLat, rallyLon] = enuToWgs84(
    -55.0,
    22.0,
    -55.0,
    req.home_lat,
    req.home_lon,
    req.home_alt_m
  );

  const qgcPlan: QgcPlan = {
    fileType: 'Plan',
    groundStation: 'QGroundControl',
    version: 1,
    geoFence: {
      circles: fenceCircles,
      polygons: [
        {
          inclusion: true,
          polygon: fencePolygon,
          version: 1,
        },
      ],
      version: 2,
    },
    mission: {
      cruiseSpeed: roundTo(req.cruise_speed_mps, 2),
      firmwareType: 12,
      globalPlanAltitudeMode: 1,
      hoverSpeed: 5.0,
      items,
      plannedHomePosition: [
        roundTo(req.home_lat, 7),
        roundTo(req.home_lon, 7),
        roundTo(req.home_alt_m, 2),
      ],
      vehicleType: 2,
      version: 2,
    },
    rallyPoints: {
      points: [[rallyLat, rallyLon, roundTo(req.home_alt_m + 22.0, 2)]],
      version: 2,
    },
    stratosSwarmMeta: {
      engineVersion: sim.engine_version,
      formation: req.formation,
      droneCount: req.drone_count,
      healthyNodes: sim.consensus.healthy_nodes,
      quarantinedNodes: sim.consensus.quarantined_nodes,
      leaderId: sim.consensus.leader_id,
      consensusTerm: sim.consensus.term,
      orcaSafetyRadiusM: req.safety_radius_m,
      minSeparationAchievedM: sim.min_separation_overall_m,
      uwbSlamRmseCm: sim.uwb_slam_rmse_final_cm,
      gpsDeniedFallbackCapable: true,
    },
  };

  const checksum = sha256Hex(canonicalStringify(qgcPlan));

  return {
    format: 'QGroundControl.plan',
    mavlink_dialect: 'common-v2',
    checksum_sha256: checksum,
    waypoint_count: items.length,
    geofence_nfz_included: fenceCircles.length > 0,
    formation: req.formation,
    leader_id: sim.consensus.leader_id,
    consensus_term: sim.consensus.term,
    qgc_plan: qgcPlan,
  };
}

export interface SwarmGeoJsonCollection {
  type: 'FeatureCollection';
  properties: {
    engineVersion: string;
    formation: string;
    droneCount: number;
    leaderId: string;
    lambda2: number;
    uwbSlamRmseCm: number;
  };
  features: Array<{
    type: 'Feature';
    geometry:
      | { type: 'Point'; coordinates: [number, number, number] }
      | { type: 'LineString'; coordinates: Array<[number, number, number]> }
      | { type: 'Polygon'; coordinates: Array<Array<[number, number]>> };
    properties: Record<string, string | number | boolean>;
  }>;
}

/**
 * Exports RFC 7946 GeoJSON FeatureCollection containing WGS-84 UAV tracks,
 * active UWB DS-TWR mesh links, and the RF Jamming NFZ exclusion polygon.
 */
export function exportSwarmGeoJson(req: ExportMavlinkRequest): SwarmGeoJsonCollection {
  const sim = runSwarmSimulation({
    drone_count: req.drone_count,
    formation: req.formation,
    steps: 36,
    dt: 0.15,
    safety_radius_m: req.safety_radius_m,
    jamming: req.jamming,
    byzantine_count: req.byzantine_count,
    seed: req.seed,
  });

  const features: SwarmGeoJsonCollection['features'] = [];
  const droneWgs = new Map<string, [number, number, number]>();

  for (const d of sim.drones) {
    const [lat, lon, alt] = enuToWgs84(
      d.position.x,
      d.position.y,
      d.position.z,
      req.home_lat,
      req.home_lon,
      req.home_alt_m,
    );
    const coord: [number, number, number] = [lon, lat, alt];
    droneWgs.set(d.id, coord);
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: coord },
      properties: {
        kind: 'uav',
        id: d.id,
        role: d.role,
        nav_mode: d.nav_mode,
        uwb_rmse_cm: d.uwb_rmse_cm,
        battery_pct: d.battery_pct,
        is_jammed: d.is_jammed,
      },
    });
  }

  for (const lk of sim.uwb_links.slice(0, 64)) {
    const a = droneWgs.get(lk.source_id);
    const b = droneWgs.get(lk.target_id);
    if (!a || !b) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: [a, b] },
      properties: {
        kind: 'uwb_link',
        source: lk.source_id,
        target: lk.target_id,
        distance_m: lk.distance_m,
        rssi_dbm: lk.rssi_dbm,
        healthy: lk.healthy,
      },
    });
  }

  if (req.jamming.enabled) {
    const ring: Array<[number, number]> = [];
    const segs = 24;
    for (let i = 0; i <= segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      const e = req.jamming.center.x + Math.cos(theta) * req.jamming.radius_m;
      const n = req.jamming.center.z + Math.sin(theta) * req.jamming.radius_m;
      const [lat, lon] = enuToWgs84(e, 0, n, req.home_lat, req.home_lon, req.home_alt_m);
      ring.push([lon, lat]);
    }
    features.push({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: {
        kind: 'rf_jamming_nfz',
        power_dbm: req.jamming.power_dbm,
        radius_m: req.jamming.radius_m,
      },
    });
  }

  return {
    type: 'FeatureCollection',
    properties: {
      engineVersion: sim.engine_version,
      formation: req.formation,
      droneCount: req.drone_count,
      leaderId: sim.consensus.leader_id,
      lambda2: sim.analytics.algebraic_connectivity_lambda2,
      uwbSlamRmseCm: sim.uwb_slam_rmse_final_cm,
    },
    features,
  };
}
