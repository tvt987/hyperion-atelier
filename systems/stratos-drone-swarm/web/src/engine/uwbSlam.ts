import type { CovarianceSummary, NavMode, UwbMeshLink } from './types';

export type Tuple3 = [number, number, number];

export const UWB_GROUND_ANCHORS: readonly Tuple3[] = [
  [-68.0, 4.0, -68.0],
  [68.0, 4.0, -68.0],
  [68.0, 4.0, 68.0],
  [-68.0, 4.0, 68.0],
];

export const GPS_SIGNAL_RX_DBM = -130.0;
export const UWB_PROCESSING_GAIN_DB = 29.5;
export const GPS_NOMINAL_RMSE_CM = 42.0;
export const UWB_NOMINAL_RANGE_STD_M = 0.048;
export const JAM_FALLBACK_JS_THRESHOLD_DB = 18.0;

export interface DroneLocalizationMetrics {
  nav_mode: NavMode;
  gps_rmse_cm: number;
  uwb_rmse_cm: number;
  uwb_links: number;
  jam_js_db: number;
  is_jammed: boolean;
  p_xx_cm2: number;
  p_yy_cm2: number;
  p_zz_cm2: number;
  gdop: number;
  hdop: number;
  vdop: number;
}

export function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function dist3(a: Tuple3, b: Tuple3): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function computeJammingJsDb(
  pos: Tuple3,
  jamEnabled: boolean,
  jamCenter: Tuple3,
  jamRadiusM: number,
  jamPowerDbm: number
): number {
  if (!jamEnabled) {
    return -12.0;
  }
  const d = Math.max(1.5, dist3(pos, jamCenter));
  const fsplDb = 36.4 + 20.0 * Math.log10(d);
  let extraAttenuation = 0.0;
  if (d > jamRadiusM) {
    const ratio = (d - jamRadiusM) / Math.max(jamRadiusM, 1.0);
    extraAttenuation = 22.0 * Math.pow(ratio, 1.35);
  }
  const rxJamDbm = jamPowerDbm - fsplDb - extraAttenuation;
  const jsDb = rxJamDbm - GPS_SIGNAL_RX_DBM - 82.0;
  return Math.max(-12.0, Math.min(62.0, jsDb));
}

export function invert3x3Symmetric(
  a00: number,
  a01: number,
  a02: number,
  a11: number,
  a12: number,
  a22: number
): Tuple3 {
  const c00 = a11 * a22 - a12 * a12;
  const c01 = -(a01 * a22 - a12 * a02);
  const c02 = a01 * a12 - a11 * a02;
  const c11 = a00 * a22 - a02 * a02;
  const c22 = a00 * a11 - a01 * a01;

  const det = a00 * c00 + a01 * c01 + a02 * c02;
  if (det <= 1e-12) {
    return [1.0, 1.0, 1.0];
  }
  const invDet = 1.0 / det;
  return [
    Math.max(1e-6, c00 * invDet),
    Math.max(1e-6, c11 * invDet),
    Math.max(1e-6, c22 * invDet),
  ];
}

export function evaluateUwbSlamNetwork(
  positions: readonly Tuple3[],
  droneIds: readonly string[],
  quarantinedFlags: readonly boolean[],
  uwbRangeM: number,
  jamEnabled: boolean,
  jamCenter: Tuple3,
  jamRadiusM: number,
  jamPowerDbm: number
): {
  metrics: DroneLocalizationMetrics[];
  links: UwbMeshLink[];
  covariance: CovarianceSummary;
} {
  const n = positions.length;
  const links: UwbMeshLink[] = [];
  const peerNeighbors: number[][] = Array.from({ length: n }, () => []);

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = dist3(positions[i], positions[j]);
      if (d <= uwbRangeM) {
        const healthyEdge = !(quarantinedFlags[i] || quarantinedFlags[j]);
        let rssi = -48.0 - 20.0 * Math.log10(Math.max(1.0, d));
        if (jamEnabled) {
          const mid: Tuple3 = [
            0.5 * (positions[i][0] + positions[j][0]),
            0.5 * (positions[i][1] + positions[j][1]),
            0.5 * (positions[i][2] + positions[j][2]),
          ];
          if (dist3(mid, jamCenter) < jamRadiusM) {
            rssi -= 6.5;
          }
        }
        links.push({
          source_id: droneIds[i],
          target_id: droneIds[j],
          distance_m: roundTo(d, 3),
          rssi_dbm: roundTo(rssi, 2),
          healthy: healthyEdge,
        });
        if (healthyEdge) {
          peerNeighbors[i].push(j);
          peerNeighbors[j].push(i);
        }
      }
    }
  }

  const metrics: DroneLocalizationMetrics[] = [];
  let sumPxx = 0.0;
  let sumPyy = 0.0;
  let sumPzz = 0.0;
  let sumGdop = 0.0;
  let sumHdop = 0.0;
  let sumVdop = 0.0;
  let healthyCount = 0;

  for (let i = 0; i < n; i++) {
    const p = positions[i];
    const jsDb = computeJammingJsDb(p, jamEnabled, jamCenter, jamRadiusM, jamPowerDbm);
    const isJammed = jamEnabled && jsDb >= JAM_FALLBACK_JS_THRESHOLD_DB;

    let gpsRmseCm: number;
    if (jsDb <= 10.0) {
      gpsRmseCm = GPS_NOMINAL_RMSE_CM + Math.max(0.0, jsDb) * 1.1;
    } else {
      const excessDb = jsDb - 10.0;
      gpsRmseCm = Math.min(2200.0, GPS_NOMINAL_RMSE_CM * Math.pow(10.0, excessDb / 26.5));
    }

    const effectiveUwbJamDb = Math.max(0.0, jsDb - UWB_PROCESSING_GAIN_DB);
    const sigmaRM = UWB_NOMINAL_RANGE_STD_M * (1.0 + 0.095 * effectiveUwbJamDb);

    let i00 = 1.8;
    let i01 = 0.0;
    let i02 = 0.0;
    let i11 = 4.2;
    let i12 = 0.0;
    let i22 = 1.8;

    let g00 = 0.05;
    let g01 = 0.0;
    let g02 = 0.0;
    let g11 = 0.12;
    let g12 = 0.0;
    let g22 = 0.05;

    let totalUwbLinks = 0;

    for (const anchor of UWB_GROUND_ANCHORS) {
      const dx = p[0] - anchor[0];
      const dy = p[1] - anchor[1];
      const dz = p[2] - anchor[2];
      const dist = Math.max(0.5, Math.sqrt(dx * dx + dy * dy + dz * dz));
      if (dist <= 170.0) {
        const ux = dx / dist;
        const uy = dy / dist;
        const uz = dz / dist;
        const anchorSigma = sigmaRM * (1.0 + 0.004 * dist);
        const w = 1.0 / (anchorSigma * anchorSigma);
        i00 += w * ux * ux;
        i01 += w * ux * uy;
        i02 += w * ux * uz;
        i11 += w * uy * uy;
        i12 += w * uy * uz;
        i22 += w * uz * uz;
        g00 += ux * ux;
        g01 += ux * uy;
        g02 += ux * uz;
        g11 += uy * uy;
        g12 += uy * uz;
        g22 += uz * uz;
        totalUwbLinks += 1;
      }
    }

    let peers = peerNeighbors[i];
    if (peers.length > 8) {
      peers = [...peers].sort((a, b) => dist3(p, positions[a]) - dist3(p, positions[b])).slice(0, 8);
    }
    for (const j of peers) {
      const pj = positions[j];
      const dx = p[0] - pj[0];
      const dy = p[1] - pj[1];
      const dz = p[2] - pj[2];
      const dist = Math.max(0.5, Math.sqrt(dx * dx + dy * dy + dz * dz));
      const ux = dx / dist;
      const uy = dy / dist;
      const uz = dz / dist;
      const peerSigma = sigmaRM * 1.45;
      const w = 1.0 / (peerSigma * peerSigma);
      i00 += w * ux * ux;
      i01 += w * ux * uy;
      i02 += w * ux * uz;
      i11 += w * uy * uy;
      i12 += w * uy * uz;
      i22 += w * uz * uz;
      g00 += ux * ux;
      g01 += ux * uy;
      g02 += ux * uz;
      g11 += uy * uy;
      g12 += uy * uz;
      g22 += uz * uz;
      totalUwbLinks += 1;
    }

    if (!isJammed) {
      const gpsSigmaM = gpsRmseCm / 100.0;
      const wGps = 1.0 / (gpsSigmaM * gpsSigmaM);
      i00 += wGps;
      i11 += wGps * 0.6;
      i22 += wGps;
    }

    const [pXxM2, pYyM2, pZzM2] = invert3x3Symmetric(i00, i01, i02, i11, i12, i22);
    const [dXx, dYy, dZz] = invert3x3Symmetric(g00, g01, g02, g11, g12, g22);

    const pXxCm2 = pXxM2 * 10000.0;
    const pYyCm2 = pYyM2 * 10000.0;
    const pZzCm2 = pZzM2 * 10000.0;
    const uwbRmseCm = Math.sqrt(pXxCm2 + pYyCm2 + pZzCm2);
    const gdop = Math.sqrt(dXx + dYy + dZz);
    const hdop = Math.sqrt(dXx + dZz);
    const vdop = Math.sqrt(dYy);

    let navMode: NavMode;
    if (quarantinedFlags[i] || totalUwbLinks < 3) {
      navMode = 'DEAD_RECKONING_GUARD';
    } else if (isJammed) {
      navMode = 'UWB_SLAM_FALLBACK';
    } else {
      navMode = 'GPS_FUSED';
    }

    metrics.push({
      nav_mode: navMode,
      gps_rmse_cm: roundTo(gpsRmseCm, 2),
      uwb_rmse_cm: roundTo(uwbRmseCm, 2),
      uwb_links: totalUwbLinks,
      jam_js_db: roundTo(jsDb, 2),
      is_jammed: isJammed,
      p_xx_cm2: roundTo(pXxCm2, 2),
      p_yy_cm2: roundTo(pYyCm2, 2),
      p_zz_cm2: roundTo(pZzCm2, 2),
      gdop: roundTo(gdop, 3),
      hdop: roundTo(hdop, 3),
      vdop: roundTo(vdop, 3),
    });

    if (!quarantinedFlags[i]) {
      sumPxx += pXxCm2;
      sumPyy += pYyCm2;
      sumPzz += pZzCm2;
      sumGdop += gdop;
      sumHdop += hdop;
      sumVdop += vdop;
      healthyCount += 1;
    }
  }

  const denom = Math.max(1, healthyCount);
  const meanPxx = sumPxx / denom;
  const meanPyy = sumPyy / denom;
  const meanPzz = sumPzz / denom;
  const trace = meanPxx + meanPyy + meanPzz;

  const covariance: CovarianceSummary = {
    p_xx_cm2: roundTo(meanPxx, 2),
    p_yy_cm2: roundTo(meanPyy, 2),
    p_zz_cm2: roundTo(meanPzz, 2),
    trace_cm2: roundTo(trace, 2),
    rmse_cm: roundTo(Math.sqrt(trace), 2),
    gdop: roundTo(sumGdop / denom, 3),
    hdop: roundTo(sumHdop / denom, 3),
    vdop: roundTo(sumVdop / denom, 3),
    active_anchors: UWB_GROUND_ANCHORS.length,
    mesh_links_count: links.length,
  };

  return { metrics, links, covariance };
}
