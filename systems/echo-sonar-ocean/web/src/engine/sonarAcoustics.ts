/**
 * Echo Sonar v3.0 — Exact 1:1 TypeScript Underwater Acoustics & AUV Bathymetry Twin.
 *
 * Mirrors services/sonar-acoustics-python/app/engine.py formula-for-formula:
 *  - Mackenzie (1981) nine-term seawater sound speed equation c(T, S, z)
 *  - Smooth C1 mixed-layer + exponential thermocline ocean province profiles
 *  - Snell's law RK4 singularity-free acoustic ray tracer (SOFAR vs Shadow Zone)
 *  - Thorp (1967) absorption (12-400 kHz), Wenz wind+thermal ambient noise & active sonar budget
 *  - Multibeam AUV swath geometry, abyssal trench/seamount terrain & GeoTIFF/XYZ exporter
 */

export type OceanProvince =
  | "PACIFIC_TEMPERATE"
  | "NORTH_ATLANTIC_DEEP"
  | "EQUATORIAL_TRENCH"
  | "POLAR_ARCTIC_DUCT";

export type SitePreset =
  | "MARIANA_HYDROTHERMAL"
  | "MID_ATLANTIC_RIDGE"
  | "SUBMARINE_CANYON";

export type SpreadingMode = "SPHERICAL" | "DUCTED";

export type RayClass =
  | "SOFAR_DUCTED"
  | "SURFACE_DUCT"
  | "CONVERGENCE_ZONE"
  | "BOTTOM_BOUNCE";

export interface ProvinceProfileConfig {
  surfaceTempC: number;
  deepTempC: number;
  surfaceSalinityPsu: number;
  deepSalinityPsu: number;
  haloclineDipPsu: number;
  mixedLayerDepthM: number;
  thermoclineScaleM: number;
}

export const PROVINCE_CONFIGS: Record<OceanProvince, ProvinceProfileConfig> = {
  PACIFIC_TEMPERATE: {
    surfaceTempC: 22.0,
    deepTempC: 1.6,
    surfaceSalinityPsu: 34.8,
    deepSalinityPsu: 34.7,
    haloclineDipPsu: 0.45,
    mixedLayerDepthM: 85.0,
    thermoclineScaleM: 360.0,
  },
  NORTH_ATLANTIC_DEEP: {
    surfaceTempC: 20.5,
    deepTempC: 2.2,
    surfaceSalinityPsu: 36.2,
    deepSalinityPsu: 34.95,
    haloclineDipPsu: -0.35,
    mixedLayerDepthM: 110.0,
    thermoclineScaleM: 470.0,
  },
  EQUATORIAL_TRENCH: {
    surfaceTempC: 28.4,
    deepTempC: 1.5,
    surfaceSalinityPsu: 35.0,
    deepSalinityPsu: 34.68,
    haloclineDipPsu: 0.3,
    mixedLayerDepthM: 60.0,
    thermoclineScaleM: 275.0,
  },
  POLAR_ARCTIC_DUCT: {
    surfaceTempC: -1.2,
    deepTempC: -0.4,
    surfaceSalinityPsu: 32.4,
    deepSalinityPsu: 34.9,
    haloclineDipPsu: 0.0,
    mixedLayerDepthM: 45.0,
    thermoclineScaleM: 220.0,
  },
};

const TRANSITION_WIDTH_M = 35.0;

function roundTo(val: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(val * factor) / factor;
}

export interface SoundSpeedRequest {
  province?: OceanProvince;
  maxDepthM?: number;
  depthStepM?: number;
  surfaceTempC?: number | null;
  surfaceSalinityPsu?: number | null;
  mixedLayerDepthM?: number | null;
  thermoclineScaleM?: number | null;
}

export interface SoundSpeedSample {
  depthM: number;
  temperatureC: number;
  salinityPsu: number;
  soundSpeedMs: number;
  gradientSInv: number;
}

export interface SoundSpeedResponse {
  province: OceanProvince;
  surfaceSpeedMs: number;
  bottomSpeedMs: number;
  sofarAxisDepthM: number;
  sofarMinSpeedMs: number;
  sonicLayerDepthM: number;
  thermoclineMaxGradientSInv: number;
  criticalDepthM: number | null;
  samples: SoundSpeedSample[];
}

export interface RayTraceRequest {
  province?: OceanProvince;
  sourceDepthM?: number;
  maxDepthM?: number;
  maxRangeKm?: number;
  fanHalfAngleDeg?: number;
  numRays?: number;
  stepM?: number;
  surfaceTempC?: number | null;
  surfaceSalinityPsu?: number | null;
  mixedLayerDepthM?: number | null;
  thermoclineScaleM?: number | null;
}

export interface RayPoint {
  rangeKm: number;
  depthM: number;
}

export interface TracedRay {
  launchAngleDeg: number;
  snellParameter: number;
  maxSnellDrift: number;
  rayClass: RayClass;
  turningPoints: number;
  surfaceBounces: number;
  bottomBounces: number;
  minDepthM: number;
  maxDepthM: number;
  travelTimeS: number;
  points: RayPoint[];
}

export interface ShadowZoneSummary {
  detected: boolean;
  startRangeKm: number;
  endRangeKm: number;
  depthBandMinM: number;
  depthBandMaxM: number;
  shadowFraction: number;
}

export interface RayTraceResponse {
  province: OceanProvince;
  sourceDepthM: number;
  sourceSoundSpeedMs: number;
  sofarAxisDepthM: number;
  sofarMinSpeedMs: number;
  sofarTrappedCount: number;
  sofarTrappedRatio: number;
  bottomBounceCount: number;
  maxSnellInvariantDrift: number;
  shadowZone: ShadowZoneSummary;
  rays: TracedRay[];
}

export interface AuvSwathRequest {
  sitePreset?: SitePreset;
  frequencyKhz?: number;
  sourceLevelDb?: number;
  targetStrengthDb?: number;
  seaState?: number;
  bandwidthHz?: number;
  directivityIndexDb?: number;
  detectionThresholdDb?: number;
  targetRangeM?: number;
  spreadingMode?: SpreadingMode;
  auvAltitudeM?: number;
  swathAngleDeg?: number;
  numBeams?: number;
  beamwidthAcrossDeg?: number;
  beamwidthAlongDeg?: number;
  auvSpeedMs?: number;
  overlapPct?: number;
  batteryKwh?: number;
  auvYM?: number;
  localSoundSpeedMs?: number;
}

export interface SnrRangePoint {
  rangeM: number;
  transmissionLossDb: number;
  echoLevelDb: number;
  snrDb: number;
  signalExcessDb: number;
}

export interface FrequencyTradeoffPoint {
  frequencyKhz: number;
  absorptionDbPerKm: number;
  ambientNoiseDb: number;
  maxDetectionRangeM: number;
}

export interface SonarBudgetResult {
  frequencyKhz: number;
  absorptionDbPerKm: number;
  ambientNoiseSpectralDb: number;
  ambientNoiseLevelDb: number;
  noiseMinusDiDb: number;
  targetRangeM: number;
  transmissionLossDb: number;
  echoLevelDb: number;
  snrDb: number;
  signalExcessDb: number;
  detected: boolean;
  maxDetectionRangeM: number;
  snrCurve: SnrRangePoint[];
  frequencyTradeoff: FrequencyTradeoffPoint[];
}

export interface BeamSounding {
  beamIndex: number;
  beamAngleDeg: number;
  acrossTrackM: number;
  seabedDepthM: number;
  slantRangeM: number;
  footprintAcrossM: number;
  beamSnrDb: number;
  backscatterDb: number;
}

export interface SwathGeometryResult {
  sitePreset: SitePreset;
  auvAltitudeM: number;
  auvDepthM: number;
  nadirSeabedDepthM: number;
  swathAngleDeg: number;
  swathWidthM: number;
  swathToAltitudeRatio: number;
  outerSlantRangeM: number;
  outerGrazingAngleDeg: number;
  nadirFootprintAcrossM: number;
  outerFootprintAcrossM: number;
  nadirFootprintAlongM: number;
  maxPingRateHz: number;
  alongTrackPingSpacingM: number;
  areaCoverageRateKm2Hr: number;
  enduranceHours: number;
  maxSurveyAreaKm2: number;
  propulsionPowerW: number;
  beams: BeamSounding[];
}

export interface AuvSwathResponse {
  sonarBudget: SonarBudgetResult;
  swathGeometry: SwathGeometryResult;
}

export interface ExportBathymetryRequest {
  sitePreset?: SitePreset;
  gridSize?: number;
  extentM?: number;
  originLatDeg?: number;
  originLonDeg?: number;
  auvAltitudeM?: number;
  swathAngleDeg?: number;
  overlapPct?: number;
}

export interface GeoTiffMetadata {
  driver: "GTiff";
  crsEpsg: string;
  crsWkt: string;
  width: number;
  height: number;
  pixelSizeM: number;
  geotransform: number[];
  nodataValue: number;
  dtype: "Float32";
  verticalDatum: string;
  units: "meters_below_msl";
}

export interface BathymetryStats {
  minDepthM: number;
  maxDepthM: number;
  meanDepthM: number;
  stdDevM: number;
  reliefM: number;
  soundingCount: number;
}

export interface TrackWaypoint {
  lineId: number;
  xM: number;
  yM: number;
  latDeg: number;
  lonDeg: number;
  auvDepthM: number;
}

export interface ExportBathymetryResponse {
  sitePreset: SitePreset;
  geotiffMetadata: GeoTiffMetadata;
  stats: BathymetryStats;
  elevationGridM: number[][];
  surveyTrack: TrackWaypoint[];
  xyzPreviewLines: string[];
  xyzTotalPoints: number;
}

export function resolveProvinceConfig(
  province: OceanProvince,
  surfaceTempC?: number | null,
  surfaceSalinityPsu?: number | null,
  mixedLayerDepthM?: number | null,
  thermoclineScaleM?: number | null
): ProvinceProfileConfig {
  const base = PROVINCE_CONFIGS[province];
  return {
    surfaceTempC: surfaceTempC ?? base.surfaceTempC,
    deepTempC: base.deepTempC,
    surfaceSalinityPsu: surfaceSalinityPsu ?? base.surfaceSalinityPsu,
    deepSalinityPsu: base.deepSalinityPsu,
    haloclineDipPsu: base.haloclineDipPsu,
    mixedLayerDepthM: mixedLayerDepthM ?? base.mixedLayerDepthM,
    thermoclineScaleM: thermoclineScaleM ?? base.thermoclineScaleM,
  };
}

export function mackenzieSoundSpeed(
  tempC: number,
  salinityPsu: number,
  depthM: number
): number {
  const ds = salinityPsu - 35.0;
  const t = tempC;
  const z = Math.max(0.0, depthM);
  return (
    1448.96 +
    4.591 * t -
    5.304e-2 * (t * t) +
    2.374e-4 * (t * t * t) +
    1.34 * ds +
    1.63e-2 * z +
    1.675e-7 * (z * z) -
    1.025e-2 * t * ds -
    7.139e-13 * t * (z * z * z)
  );
}

export function temperatureAtDepth(depthM: number, cfg: ProvinceProfileConfig): number {
  const z = Math.max(0.0, depthM);
  const ml = cfg.mixedLayerDepthM;
  const w = TRANSITION_WIDTH_M;
  const u = z - ml;
  const zEff = Math.max(
    0.0,
    0.5 * (u + Math.hypot(u, w)) - 0.5 * (-ml + Math.hypot(ml, w))
  );
  return (
    cfg.deepTempC +
    (cfg.surfaceTempC - cfg.deepTempC) * Math.exp(-zEff / cfg.thermoclineScaleM)
  );
}

export function salinityAtDepth(depthM: number, cfg: ProvinceProfileConfig): number {
  const z = Math.max(0.0, depthM);
  const base =
    cfg.deepSalinityPsu +
    (cfg.surfaceSalinityPsu - cfg.deepSalinityPsu) * Math.exp(-z / 320.0);
  const midFeature = cfg.haloclineDipPsu * Math.exp(-(((z - 750.0) / 360.0) ** 2));
  return Math.max(25.0, Math.min(40.0, base - midFeature));
}

export function soundSpeedAtDepth(depthM: number, cfg: ProvinceProfileConfig): number {
  const z = Math.max(0.0, depthM);
  return mackenzieSoundSpeed(temperatureAtDepth(z, cfg), salinityAtDepth(z, cfg), z);
}

export function soundSpeedGradient(depthM: number, cfg: ProvinceProfileConfig): number {
  const h = 0.5;
  const z = Math.max(0.0, depthM);
  if (z < h) {
    return (soundSpeedAtDepth(z + h, cfg) - soundSpeedAtDepth(z, cfg)) / h;
  }
  return (soundSpeedAtDepth(z + h, cfg) - soundSpeedAtDepth(z - h, cfg)) / (2.0 * h);
}

export function findSofarAxis(
  cfg: ProvinceProfileConfig,
  maxDepthM: number
): [number, number] {
  let bestZ = 0.0;
  let bestC = soundSpeedAtDepth(0.0, cfg);
  const coarseStep = 20.0;
  for (let z = coarseStep; z <= maxDepthM + 1e-6; z += coarseStep) {
    const c = soundSpeedAtDepth(z, cfg);
    if (c < bestC) {
      bestC = c;
      bestZ = z;
    }
  }
  const lo = Math.max(0.0, bestZ - coarseStep);
  const hi = Math.min(maxDepthM, bestZ + coarseStep);
  for (let rz = lo; rz <= hi + 1e-6; rz += 1.0) {
    const c = soundSpeedAtDepth(rz, cfg);
    if (c < bestC) {
      bestC = c;
      bestZ = rz;
    }
  }
  return [roundTo(bestZ, 2), roundTo(bestC, 4)];
}

export function computeSoundSpeedProfile(
  req: SoundSpeedRequest = {}
): SoundSpeedResponse {
  const province: OceanProvince = req.province ?? "PACIFIC_TEMPERATE";
  const maxDepthM = req.maxDepthM ?? 4000.0;
  const depthStepM = req.depthStepM ?? 100.0;
  const cfg = resolveProvinceConfig(
    province,
    req.surfaceTempC,
    req.surfaceSalinityPsu,
    req.mixedLayerDepthM,
    req.thermoclineScaleM
  );

  const samples: SoundSpeedSample[] = [];
  for (let depth = 0.0; depth <= maxDepthM + 1e-6; depth += depthStepM) {
    const z = Math.min(depth, maxDepthM);
    const t = temperatureAtDepth(z, cfg);
    const s = salinityAtDepth(z, cfg);
    const c = mackenzieSoundSpeed(t, s, z);
    const grad = soundSpeedGradient(z, cfg);
    samples.push({
      depthM: roundTo(z, 2),
      temperatureC: roundTo(t, 4),
      salinityPsu: roundTo(s, 4),
      soundSpeedMs: roundTo(c, 4),
      gradientSInv: roundTo(grad, 6),
    });
  }

  if (samples[samples.length - 1].depthM < maxDepthM) {
    const z = maxDepthM;
    const t = temperatureAtDepth(z, cfg);
    const s = salinityAtDepth(z, cfg);
    samples.push({
      depthM: roundTo(z, 2),
      temperatureC: roundTo(t, 4),
      salinityPsu: roundTo(s, 4),
      soundSpeedMs: roundTo(mackenzieSoundSpeed(t, s, z), 4),
      gradientSInv: roundTo(soundSpeedGradient(z, cfg), 6),
    });
  }

  const [sofarDepth, sofarMin] = findSofarAxis(cfg, maxDepthM);
  const surfaceSpeed = soundSpeedAtDepth(0.0, cfg);
  const bottomSpeed = soundSpeedAtDepth(maxDepthM, cfg);

  let sld = 0.0;
  let sldC = surfaceSpeed;
  const sldCap = Math.min(Math.floor(maxDepthM), 400);
  for (let zi = 5; zi <= sldCap; zi += 5) {
    const ci = soundSpeedAtDepth(zi, cfg);
    if (ci >= sldC) {
      sldC = ci;
      sld = zi;
    } else if (zi > cfg.mixedLayerDepthM) {
      break;
    }
  }

  let minGrad = samples[0].gradientSInv;
  for (const item of samples) {
    if (item.gradientSInv < minGrad) minGrad = item.gradientSInv;
  }

  let criticalDepth: number | null = null;
  if (sofarDepth > 10.0 && bottomSpeed >= surfaceSpeed) {
    let loZ = sofarDepth;
    let hiZ = maxDepthM;
    for (let i = 0; i < 40; i++) {
      const mid = 0.5 * (loZ + hiZ);
      if (soundSpeedAtDepth(mid, cfg) < surfaceSpeed) {
        loZ = mid;
      } else {
        hiZ = mid;
      }
    }
    criticalDepth = roundTo(0.5 * (loZ + hiZ), 2);
  }

  return {
    province,
    surfaceSpeedMs: roundTo(surfaceSpeed, 4),
    bottomSpeedMs: roundTo(bottomSpeed, 4),
    sofarAxisDepthM: sofarDepth,
    sofarMinSpeedMs: sofarMin,
    sonicLayerDepthM: roundTo(sld, 2),
    thermoclineMaxGradientSInv: roundTo(minGrad, 6),
    criticalDepthM: criticalDepth,
    samples,
  };
}

function rayDeriv(
  z: number,
  theta: number,
  cfg: ProvinceProfileConfig
): [number, number, number] {
  const c = soundSpeedAtDepth(z, cfg);
  const dcDz = soundSpeedGradient(z, cfg);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  return [cosT, sinT, -(cosT / c) * dcDz];
}

export function traceSingleRay(
  launchAngleDeg: number,
  sourceDepthM: number,
  maxDepthM: number,
  maxRangeKm: number,
  stepM: number,
  cfg: ProvinceProfileConfig
): TracedRay {
  let theta = (launchAngleDeg * Math.PI) / 180.0;
  let r = 0.0;
  let z = sourceDepthM;
  const c0 = soundSpeedAtDepth(z, cfg);
  const snellP0 = Math.cos(theta) / c0;

  const maxRangeM = maxRangeKm * 1000.0;
  const maxSteps = Math.floor((maxRangeM / stepM) * 1.8) + 200;
  const targetPoints = 120;
  const stride = Math.max(1, Math.floor(maxRangeM / stepM / targetPoints));

  const points: RayPoint[] = [{ rangeKm: 0.0, depthM: roundTo(z, 2) }];
  let minDepth = z;
  let maxDepth = z;
  let turningPoints = 0;
  let surfaceBounces = 0;
  let bottomBounces = 0;
  let maxDrift = 0.0;
  let travelTime = 0.0;
  let prevSin = Math.sin(theta);

  for (let stepIdx = 1; stepIdx <= maxSteps; stepIdx++) {
    const cHere = soundSpeedAtDepth(z, cfg);
    const [k1r, k1z, k1t] = rayDeriv(z, theta, cfg);
    const [k2r, k2z, k2t] = rayDeriv(
      Math.max(0.0, Math.min(maxDepthM, z + 0.5 * stepM * k1z)),
      theta + 0.5 * stepM * k1t,
      cfg
    );
    const [k3r, k3z, k3t] = rayDeriv(
      Math.max(0.0, Math.min(maxDepthM, z + 0.5 * stepM * k2z)),
      theta + 0.5 * stepM * k2t,
      cfg
    );
    const [k4r, k4z, k4t] = rayDeriv(
      Math.max(0.0, Math.min(maxDepthM, z + stepM * k3z)),
      theta + stepM * k3t,
      cfg
    );

    const dr = (stepM / 6.0) * (k1r + 2.0 * k2r + 2.0 * k3r + k4r);
    const dz = (stepM / 6.0) * (k1z + 2.0 * k2z + 2.0 * k3z + k4z);
    const dt = (stepM / 6.0) * (k1t + 2.0 * k2t + 2.0 * k3t + k4t);

    const rNext = r + dr;
    let zNext = z + dz;
    let thetaNext = theta + dt;
    let bounced = false;

    if (zNext <= 0.0) {
      zNext = -zNext;
      thetaNext = Math.abs(thetaNext);
      surfaceBounces += 1;
      bounced = true;
    } else if (zNext >= maxDepthM) {
      zNext = 2.0 * maxDepthM - zNext;
      thetaNext = -Math.abs(thetaNext);
      bottomBounces += 1;
      bounced = true;
    }

    zNext = Math.max(0.0, Math.min(maxDepthM, zNext));

    if (rNext >= maxRangeM) {
      const frac = Math.max(0.0, Math.min(1.0, (maxRangeM - r) / Math.max(dr, 1e-9)));
      const zEnd = Math.max(0.0, Math.min(maxDepthM, z + frac * (zNext - z)));
      travelTime += (stepM * frac) / cHere;
      minDepth = Math.min(minDepth, zEnd);
      maxDepth = Math.max(maxDepth, zEnd);
      points.push({ rangeKm: roundTo(maxRangeKm, 4), depthM: roundTo(zEnd, 2) });
      break;
    }

    const cNext = soundSpeedAtDepth(zNext, cfg);
    travelTime += stepM / (0.5 * (cHere + cNext));

    if (!bounced) {
      const curSin = Math.sin(thetaNext);
      if ((prevSin > 0.0 && curSin <= 0.0) || (prevSin < 0.0 && curSin >= 0.0)) {
        turningPoints += 1;
      }
      const pNow = Math.cos(thetaNext) / cNext;
      const drift = Math.abs(pNow - snellP0);
      if (drift > maxDrift) maxDrift = drift;
      prevSin = curSin;
    } else {
      prevSin = Math.sin(thetaNext);
    }

    r = rNext;
    z = zNext;
    theta = thetaNext;
    minDepth = Math.min(minDepth, z);
    maxDepth = Math.max(maxDepth, z);

    if (stepIdx % stride === 0 || bounced) {
      points.push({ rangeKm: roundTo(r / 1000.0, 4), depthM: roundTo(z, 2) });
    }
  }

  let rayClass: RayClass;
  if (bottomBounces > 0) {
    rayClass = "BOTTOM_BOUNCE";
  } else if (
    surfaceBounces > 0 &&
    maxDepth <= Math.max(cfg.mixedLayerDepthM * 3.0, 350.0)
  ) {
    rayClass = "SURFACE_DUCT";
  } else if (surfaceBounces > 0 && maxDepth - minDepth >= 1500.0) {
    rayClass = "CONVERGENCE_ZONE";
  } else {
    rayClass = "SOFAR_DUCTED";
  }

  return {
    launchAngleDeg: roundTo(launchAngleDeg, 3),
    snellParameter: roundTo(snellP0, 9),
    maxSnellDrift: roundTo(maxDrift, 9),
    rayClass,
    turningPoints,
    surfaceBounces,
    bottomBounces,
    minDepthM: roundTo(minDepth, 2),
    maxDepthM: roundTo(maxDepth, 2),
    travelTimeS: roundTo(travelTime, 4),
    points,
  };
}

export function traceAcousticRays(req: RayTraceRequest = {}): RayTraceResponse {
  const province: OceanProvince = req.province ?? "PACIFIC_TEMPERATE";
  const maxDepthM = req.maxDepthM ?? 4000.0;
  const maxRangeKm = req.maxRangeKm ?? 40.0;
  const fanHalfAngleDeg = req.fanHalfAngleDeg ?? 14.0;
  const numRays = req.numRays ?? 15;
  const stepM = req.stepM ?? 100.0;

  const cfg = resolveProvinceConfig(
    province,
    req.surfaceTempC,
    req.surfaceSalinityPsu,
    req.mixedLayerDepthM,
    req.thermoclineScaleM
  );
  const srcDepth = Math.min(req.sourceDepthM ?? 950.0, maxDepthM - 10.0);
  const [sofarDepth, sofarMin] = findSofarAxis(cfg, maxDepthM);
  const srcSpeed = soundSpeedAtDepth(srcDepth, cfg);

  const angles: number[] = [];
  if (numRays === 1) {
    angles.push(0.0);
  } else {
    for (let i = 0; i < numRays; i++) {
      const frac = -1.0 + (2.0 * i) / (numRays - 1);
      angles.push(frac * fanHalfAngleDeg);
    }
  }

  const rays = angles.map((ang) =>
    traceSingleRay(ang, srcDepth, maxDepthM, maxRangeKm, stepM, cfg)
  );

  const sofarCount = rays.filter((ray) => ray.rayClass === "SOFAR_DUCTED").length;
  const bottomCount = rays.filter((ray) => ray.rayClass === "BOTTOM_BOUNCE").length;
  const maxDrift = rays.reduce((acc, ray) => Math.max(acc, ray.maxSnellDrift), 0.0);

  const cols = 20;
  const rows = 10;
  const hitGrid: boolean[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => false)
  );

  for (const ray of rays) {
    for (let idx = 0; idx < ray.points.length - 1; idx++) {
      const p0 = ray.points[idx];
      const p1 = ray.points[idx + 1];
      for (let sub = 0; sub < 5; sub++) {
        const alpha = sub / 4.0;
        const rk = p0.rangeKm + alpha * (p1.rangeKm - p0.rangeKm);
        const zm = p0.depthM + alpha * (p1.depthM - p0.depthM);
        const cIdx = Math.min(cols - 1, Math.max(0, Math.floor((rk / maxRangeKm) * cols)));
        const rIdx = Math.min(rows - 1, Math.max(0, Math.floor((zm / maxDepthM) * rows)));
        hitGrid[rIdx][cIdx] = true;
      }
    }
  }

  const evalRows = 7;
  let emptyCells = 0;
  const totalEval = evalRows * (cols - 1);
  const shadowCols: number[] = [];
  const shadowRows: number[] = [];

  for (let cIdx = 1; cIdx < cols; cIdx++) {
    let colEmpty = 0;
    for (let rIdx = 0; rIdx < evalRows; rIdx++) {
      if (!hitGrid[rIdx][cIdx]) {
        emptyCells += 1;
        colEmpty += 1;
        shadowRows.push(rIdx);
      }
    }
    if (colEmpty >= 3) shadowCols.push(cIdx);
  }

  const shadowFraction = emptyCells / Math.max(1, totalEval);
  let shadowZone: ShadowZoneSummary;
  if (shadowCols.length > 0 && shadowFraction >= 0.12) {
    const startKm = (Math.min(...shadowCols) / cols) * maxRangeKm;
    const endKm = ((Math.max(...shadowCols) + 1) / cols) * maxRangeKm;
    const dMin = (Math.min(...shadowRows) / rows) * maxDepthM;
    const dMax = ((Math.max(...shadowRows) + 1) / rows) * maxDepthM;
    shadowZone = {
      detected: true,
      startRangeKm: roundTo(startKm, 2),
      endRangeKm: roundTo(endKm, 2),
      depthBandMinM: roundTo(dMin, 1),
      depthBandMaxM: roundTo(dMax, 1),
      shadowFraction: roundTo(shadowFraction, 4),
    };
  } else {
    shadowZone = {
      detected: false,
      startRangeKm: 0.0,
      endRangeKm: 0.0,
      depthBandMinM: 0.0,
      depthBandMaxM: 0.0,
      shadowFraction: roundTo(shadowFraction, 4),
    };
  }

  return {
    province,
    sourceDepthM: roundTo(srcDepth, 2),
    sourceSoundSpeedMs: roundTo(srcSpeed, 4),
    sofarAxisDepthM: sofarDepth,
    sofarMinSpeedMs: sofarMin,
    sofarTrappedCount: sofarCount,
    sofarTrappedRatio: roundTo(sofarCount / Math.max(1, rays.length), 4),
    bottomBounceCount: bottomCount,
    maxSnellInvariantDrift: roundTo(maxDrift, 9),
    shadowZone,
    rays,
  };
}

export function thorpAbsorptionDbPerKm(frequencyKhz: number): number {
  const f = Math.max(0.1, frequencyKhz);
  const f2 = f * f;
  return (
    (0.11 * f2) / (1.0 + f2) +
    (44.0 * f2) / (4100.0 + f2) +
    2.75e-4 * f2 +
    0.003
  );
}

export function wenzAmbientNoiseSpectralDb(
  frequencyKhz: number,
  seaState: number
): number {
  const f = Math.max(0.1, frequencyKhz);
  const windDb = 44.5 + 3.2 * seaState - 17.0 * Math.log10(f);
  const thermalDb = -15.0 + 20.0 * Math.log10(f);
  return 10.0 * Math.log10(10 ** (windDb / 10.0) + 10 ** (thermalDb / 10.0));
}

export function transmissionLossDb(
  rangeM: number,
  frequencyKhz: number,
  spreadingMode: SpreadingMode = "SPHERICAL",
  transitionRangeM = 250.0
): number {
  const r = Math.max(1.0, rangeM);
  const alpha = thorpAbsorptionDbPerKm(frequencyKhz);
  let geomLoss: number;
  if (spreadingMode === "DUCTED" && r > transitionRangeM) {
    geomLoss =
      20.0 * Math.log10(transitionRangeM) + 10.0 * Math.log10(r / transitionRangeM);
  } else {
    geomLoss = 20.0 * Math.log10(r);
  }
  return geomLoss + alpha * (r / 1000.0);
}

export function solveMaxDetectionRangeM(
  frequencyKhz: number,
  sourceLevelDb: number,
  targetStrengthDb: number,
  noiseMinusDiDb: number,
  detectionThresholdDb: number,
  spreadingMode: SpreadingMode
): number {
  const allowableTwoWayTl =
    sourceLevelDb + targetStrengthDb - noiseMinusDiDb - detectionThresholdDb;
  if (allowableTwoWayTl <= 0.0) return 1.0;

  const seAt = (r: number) =>
    allowableTwoWayTl - 2.0 * transmissionLossDb(r, frequencyKhz, spreadingMode);

  if (seAt(1.0) <= 0.0) return 1.0;
  let hi = 50000.0;
  if (seAt(hi) >= 0.0) return hi;

  let lo = 1.0;
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi);
    if (seAt(mid) >= 0.0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return roundTo(0.5 * (lo + hi), 2);
}

export function seabedDepthM(
  xM: number,
  yM: number,
  sitePreset: SitePreset
): number {
  if (sitePreset === "MARIANA_HYDROTHERMAL") {
    const base = 3260.0;
    const trenchCenterX = -175.0 + 68.0 * Math.sin(yM / 220.0);
    const trench = 580.0 * Math.exp(-(((xM - trenchCenterX) / 145.0) ** 2));
    const seamount =
      -760.0 *
      Math.exp(-(((xM - 205.0) / 175.0) ** 2 + ((yM + 35.0) / 195.0) ** 2));
    const ventKnoll =
      -360.0 *
      Math.exp(-(((xM - 125.0) / 115.0) ** 2 + ((yM - 245.0) / 120.0) ** 2));
    const ripples =
      38.0 * Math.sin(xM / 88.0 + yM / 135.0) +
      20.0 * Math.cos(xM / 54.0 - yM / 72.0);
    return base + trench + seamount + ventKnoll + ripples;
  }

  if (sitePreset === "MID_ATLANTIC_RIDGE") {
    const base = 2880.0;
    const riftX = 30.0 * Math.sin(yM / 260.0);
    const riftValley = 510.0 * Math.exp(-(((xM - riftX) / 115.0) ** 2));
    const westRidge = -540.0 * Math.exp(-(((xM - (riftX - 245.0)) / 135.0) ** 2));
    const eastRidge = -510.0 * Math.exp(-(((xM - (riftX + 245.0)) / 140.0) ** 2));
    const fracture =
      120.0 * Math.exp(-(((yM - 120.0) / 110.0) ** 2)) * Math.sin(xM / 180.0);
    const ripples = 28.0 * Math.cos(xM / 65.0) * Math.sin(yM / 90.0);
    return base + riftValley + westRidge + eastRidge + fracture + ripples;
  }

  const base = 2650.0 + 0.32 * yM;
  const canyonX = 135.0 * Math.sin(yM / 240.0);
  const canyon = 540.0 * Math.exp(-(((xM - canyonX) / 125.0) ** 2));
  const leveeLeft = -210.0 * Math.exp(-(((xM - (canyonX - 210.0)) / 110.0) ** 2));
  const leveeRight = -190.0 * Math.exp(-(((xM - (canyonX + 210.0)) / 110.0) ** 2));
  const ripples = 24.0 * Math.sin(xM / 70.0 - yM / 95.0);
  return base + canyon + leveeLeft + leveeRight + ripples;
}

export function computeAuvSwathAndBudget(
  req: AuvSwathRequest = {}
): AuvSwathResponse {
  const sitePreset: SitePreset = req.sitePreset ?? "MARIANA_HYDROTHERMAL";
  const frequencyKhz = req.frequencyKhz ?? 120.0;
  const sourceLevelDb = req.sourceLevelDb ?? 224.0;
  const targetStrengthDb = req.targetStrengthDb ?? -12.0;
  const seaState = req.seaState ?? 3;
  const bandwidthHz = req.bandwidthHz ?? 4000.0;
  const directivityIndexDb = req.directivityIndexDb ?? 22.0;
  const detectionThresholdDb = req.detectionThresholdDb ?? 12.0;
  const targetRangeM = req.targetRangeM ?? 600.0;
  const spreadingMode: SpreadingMode = req.spreadingMode ?? "SPHERICAL";
  const auvAltitudeM = req.auvAltitudeM ?? 120.0;
  const swathAngleDeg = req.swathAngleDeg ?? 120.0;
  const numBeams = req.numBeams ?? 256;
  const beamwidthAcrossDeg = req.beamwidthAcrossDeg ?? 1.0;
  const beamwidthAlongDeg = req.beamwidthAlongDeg ?? 1.2;
  const auvSpeedMs = req.auvSpeedMs ?? 2.0;
  const overlapPct = req.overlapPct ?? 20.0;
  const batteryKwh = req.batteryKwh ?? 48.0;
  const auvYM = req.auvYM ?? 0.0;
  const localSoundSpeedMs = req.localSoundSpeedMs ?? 1508.0;

  const alpha = thorpAbsorptionDbPerKm(frequencyKhz);
  const n0 = wenzAmbientNoiseSpectralDb(frequencyKhz, seaState);
  const nl = n0 + 10.0 * Math.log10(bandwidthHz);
  const noiseMinusDi = nl - directivityIndexDb;

  const tlTarget = transmissionLossDb(targetRangeM, frequencyKhz, spreadingMode);
  const elTarget = sourceLevelDb - 2.0 * tlTarget + targetStrengthDb;
  const snrTarget = elTarget - noiseMinusDi;
  const seTarget = snrTarget - detectionThresholdDb;

  const maxDetRange = solveMaxDetectionRangeM(
    frequencyKhz,
    sourceLevelDb,
    targetStrengthDb,
    noiseMinusDi,
    detectionThresholdDb,
    spreadingMode
  );

  const curveMaxR = Math.min(
    15000.0,
    Math.max(targetRangeM * 1.45, maxDetRange * 1.3, 800.0)
  );
  const snrCurve: SnrRangePoint[] = [];
  const curveSteps = 36;
  for (let i = 0; i <= curveSteps; i++) {
    const rM = 40.0 + (curveMaxR - 40.0) * (i / curveSteps);
    const tl = transmissionLossDb(rM, frequencyKhz, spreadingMode);
    const el = sourceLevelDb - 2.0 * tl + targetStrengthDb;
    const snr = el - noiseMinusDi;
    const se = snr - detectionThresholdDb;
    snrCurve.push({
      rangeM: roundTo(rM, 2),
      transmissionLossDb: roundTo(tl, 3),
      echoLevelDb: roundTo(el, 3),
      snrDb: roundTo(snr, 3),
      signalExcessDb: roundTo(se, 3),
    });
  }

  const sweepFreqs = [12, 20, 35, 50, 75, 100, 150, 200, 300, 400];
  const frequencyTradeoff: FrequencyTradeoffPoint[] = sweepFreqs.map((fk) => {
    const aF = thorpAbsorptionDbPerKm(fk);
    const n0F = wenzAmbientNoiseSpectralDb(fk, seaState);
    const nlF = n0F + 10.0 * Math.log10(bandwidthHz);
    const maxRF = solveMaxDetectionRangeM(
      fk,
      sourceLevelDb,
      targetStrengthDb,
      nlF - directivityIndexDb,
      detectionThresholdDb,
      spreadingMode
    );
    return {
      frequencyKhz: fk,
      absorptionDbPerKm: roundTo(aF, 4),
      ambientNoiseDb: roundTo(nlF, 3),
      maxDetectionRangeM: maxRF,
    };
  });

  const sonarBudget: SonarBudgetResult = {
    frequencyKhz,
    absorptionDbPerKm: roundTo(alpha, 4),
    ambientNoiseSpectralDb: roundTo(n0, 3),
    ambientNoiseLevelDb: roundTo(nl, 3),
    noiseMinusDiDb: roundTo(noiseMinusDi, 3),
    targetRangeM,
    transmissionLossDb: roundTo(tlTarget, 3),
    echoLevelDb: roundTo(elTarget, 3),
    snrDb: roundTo(snrTarget, 3),
    signalExcessDb: roundTo(seTarget, 3),
    detected: seTarget >= 0.0,
    maxDetectionRangeM: maxDetRange,
    snrCurve,
    frequencyTradeoff,
  };

  const halfSwathRad = ((swathAngleDeg * 0.5) * Math.PI) / 180.0;
  const swathWidthM = 2.0 * auvAltitudeM * Math.tan(halfSwathRad);
  const swathRatio = 2.0 * Math.tan(halfSwathRad);
  const outerSlantM = auvAltitudeM / Math.cos(halfSwathRad);
  const outerGrazingDeg = 90.0 - swathAngleDeg * 0.5;

  const psiAcrossRad = (beamwidthAcrossDeg * Math.PI) / 180.0;
  const psiAlongRad = (beamwidthAlongDeg * Math.PI) / 180.0;
  const nadirFpAcross = 2.0 * auvAltitudeM * Math.tan(0.5 * psiAcrossRad);
  const outerFpAcross = (auvAltitudeM * psiAcrossRad) / Math.cos(halfSwathRad) ** 2;
  const nadirFpAlong = 2.0 * auvAltitudeM * Math.tan(0.5 * psiAlongRad);

  const maxPingRateHz = localSoundSpeedMs / (2.0 * outerSlantM * 1.15);
  const alongPingSpacingM = auvSpeedMs / Math.max(0.05, maxPingRateHz);

  const effectiveSwathM = swathWidthM * (1.0 - overlapPct / 100.0);
  const areaCoverageKm2Hr = (effectiveSwathM * auvSpeedMs * 3600.0) / 1.0e6;

  const hotelLoadW = 340.0;
  const propulsionW = 115.0 * auvSpeedMs ** 3;
  const totalPowerKw = (hotelLoadW + propulsionW) / 1000.0;
  const enduranceHours = batteryKwh / totalPowerKw;
  const maxSurveyAreaKm2 = areaCoverageKm2Hr * enduranceHours;

  const nadirDepth = seabedDepthM(0.0, auvYM, sitePreset);
  const auvDepth = Math.max(10.0, nadirDepth - auvAltitudeM);

  const sampleBeams = 33;
  const beams: BeamSounding[] = [];
  for (let i = 0; i < sampleBeams; i++) {
    const frac = -1.0 + (2.0 * i) / (sampleBeams - 1);
    const beamDeg = frac * (swathAngleDeg * 0.5);
    const beamRad = (beamDeg * Math.PI) / 180.0;
    const acrossM = auvAltitudeM * Math.tan(beamRad);
    const depthAtBeam = seabedDepthM(acrossM, auvYM, sitePreset);
    const dz = Math.max(5.0, depthAtBeam - auvDepth);
    const slantM = Math.hypot(acrossM, dz);
    const fpM = (dz * psiAcrossRad) / Math.max(0.08, Math.cos(beamRad) ** 2);
    const tlBeam = transmissionLossDb(slantM, frequencyKhz, "SPHERICAL");
    const grazingRad = Math.max(0.08, Math.PI * 0.5 - Math.abs(beamRad));
    const backscatterDb =
      -18.0 +
      10.0 * Math.log10(Math.sin(grazingRad) ** 2) +
      6.0 * Math.exp(-((beamDeg / 14.0) ** 2));
    const beamSnr = sourceLevelDb - 2.0 * tlBeam + backscatterDb - noiseMinusDi;
    const beamIdx = Math.round((i / (sampleBeams - 1)) * (numBeams - 1));
    beams.push({
      beamIndex: beamIdx,
      beamAngleDeg: roundTo(beamDeg, 2),
      acrossTrackM: roundTo(acrossM, 2),
      seabedDepthM: roundTo(depthAtBeam, 2),
      slantRangeM: roundTo(slantM, 2),
      footprintAcrossM: roundTo(fpM, 3),
      beamSnrDb: roundTo(beamSnr, 2),
      backscatterDb: roundTo(backscatterDb, 2),
    });
  }

  return {
    sonarBudget,
    swathGeometry: {
      sitePreset,
      auvAltitudeM,
      auvDepthM: roundTo(auvDepth, 2),
      nadirSeabedDepthM: roundTo(nadirDepth, 2),
      swathAngleDeg,
      swathWidthM: roundTo(swathWidthM, 2),
      swathToAltitudeRatio: roundTo(swathRatio, 3),
      outerSlantRangeM: roundTo(outerSlantM, 2),
      outerGrazingAngleDeg: roundTo(outerGrazingDeg, 2),
      nadirFootprintAcrossM: roundTo(nadirFpAcross, 3),
      outerFootprintAcrossM: roundTo(outerFpAcross, 3),
      nadirFootprintAlongM: roundTo(nadirFpAlong, 3),
      maxPingRateHz: roundTo(maxPingRateHz, 3),
      alongTrackPingSpacingM: roundTo(alongPingSpacingM, 3),
      areaCoverageRateKm2Hr: roundTo(areaCoverageKm2Hr, 4),
      enduranceHours: roundTo(enduranceHours, 2),
      maxSurveyAreaKm2: roundTo(maxSurveyAreaKm2, 3),
      propulsionPowerW: roundTo(propulsionW, 2),
      beams,
    },
  };
}

export function exportBathymetryBundle(
  req: ExportBathymetryRequest = {}
): ExportBathymetryResponse {
  const sitePreset: SitePreset = req.sitePreset ?? "MARIANA_HYDROTHERMAL";
  const n = req.gridSize ?? 24;
  const extentM = req.extentM ?? 1200.0;
  const originLatDeg = req.originLatDeg ?? 11.3733;
  const originLonDeg = req.originLonDeg ?? 142.5917;
  const auvAltitudeM = req.auvAltitudeM ?? 120.0;
  const swathAngleDeg = req.swathAngleDeg ?? 120.0;
  const overlapPct = req.overlapPct ?? 20.0;

  const half = extentM * 0.5;
  const pixelSizeM = extentM / (n - 1);
  const metersPerDegLat = 111320.0;
  const metersPerDegLon = Math.max(
    1e-3,
    111320.0 * Math.cos((originLatDeg * Math.PI) / 180.0)
  );

  const grid: number[][] = [];
  const flatDepths: number[] = [];
  const xyzPreview: string[] = [];

  for (let row = 0; row < n; row++) {
    const yM = half - row * pixelSizeM;
    const lat = originLatDeg + yM / metersPerDegLat;
    const rowVals: number[] = [];
    for (let col = 0; col < n; col++) {
      const xM = -half + col * pixelSizeM;
      const lon = originLonDeg + xM / metersPerDegLon;
      const depth = roundTo(seabedDepthM(xM, yM, sitePreset), 2);
      rowVals.push(depth);
      flatDepths.push(depth);
      if (xyzPreview.length < 18) {
        const bs = roundTo(
          -20.0 + 4.5 * Math.sin(xM / 110.0) * Math.cos(yM / 110.0),
          2
        );
        xyzPreview.push(
          `${lon.toFixed(6)},${lat.toFixed(6)},-${depth.toFixed(2)},${bs.toFixed(2)}`
        );
      }
    }
    grid.push(rowVals);
  }

  let minD = flatDepths[0];
  let maxD = flatDepths[0];
  let sumD = 0.0;
  for (const d of flatDepths) {
    if (d < minD) minD = d;
    if (d > maxD) maxD = d;
    sumD += d;
  }
  const meanD = sumD / flatDepths.length;
  const variance =
    flatDepths.reduce((acc, d) => acc + (d - meanD) ** 2, 0.0) / flatDepths.length;
  const stdD = Math.sqrt(variance);

  const topLeftLon = originLonDeg - half / metersPerDegLon;
  const topLeftLat = originLatDeg + half / metersPerDegLat;
  const degStepLon = pixelSizeM / metersPerDegLon;
  const degStepLat = pixelSizeM / metersPerDegLat;

  const geotiffMetadata: GeoTiffMetadata = {
    driver: "GTiff",
    crsEpsg: "EPSG:4326",
    crsWkt:
      'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]',
    width: n,
    height: n,
    pixelSizeM: roundTo(pixelSizeM, 3),
    geotransform: [
      roundTo(topLeftLon, 7),
      roundTo(degStepLon, 8),
      0.0,
      roundTo(topLeftLat, 7),
      0.0,
      roundTo(-degStepLat, 8),
    ],
    nodataValue: -9999.0,
    dtype: "Float32",
    verticalDatum: "EGM2008_MSL",
    units: "meters_below_msl",
  };

  const halfSwathRad = ((swathAngleDeg * 0.5) * Math.PI) / 180.0;
  const effSwath = Math.max(
    60.0,
    2.0 * auvAltitudeM * Math.tan(halfSwathRad) * (1.0 - overlapPct / 100.0)
  );
  const numLines = Math.max(2, Math.min(10, Math.ceil(extentM / effSwath)));
  const surveyTrack: TrackWaypoint[] = [];
  for (let lineIdx = 0; lineIdx < numLines; lineIdx++) {
    const xM = -half + (lineIdx + 0.5) * (extentM / numLines);
    const yPts = lineIdx % 2 === 0 ? [-half, half] : [half, -half];
    for (const yPt of yPts) {
      const seabed = seabedDepthM(xM, yPt, sitePreset);
      surveyTrack.push({
        lineId: lineIdx + 1,
        xM: roundTo(xM, 2),
        yM: roundTo(yPt, 2),
        latDeg: roundTo(originLatDeg + yPt / metersPerDegLat, 6),
        lonDeg: roundTo(originLonDeg + xM / metersPerDegLon, 6),
        auvDepthM: roundTo(Math.max(10.0, seabed - auvAltitudeM), 2),
      });
    }
  }

  return {
    sitePreset,
    geotiffMetadata,
    stats: {
      minDepthM: roundTo(minD, 2),
      maxDepthM: roundTo(maxD, 2),
      meanDepthM: roundTo(meanD, 2),
      stdDevM: roundTo(stdD, 2),
      reliefM: roundTo(maxD - minD, 2),
      soundingCount: flatDepths.length,
    },
    elevationGridM: grid,
    surveyTrack,
    xyzPreviewLines: xyzPreview,
    xyzTotalPoints: flatDepths.length,
  };
}

export function buildFullXyzCsv(bundle: ExportBathymetryResponse): string {
  const { width, height, geotransform } = bundle.geotiffMetadata;
  const [lon0, dLon, , lat0, , dLat] = geotransform;
  const lines: string[] = ["longitude_deg,latitude_deg,elevation_m_msl,depth_m"];
  for (let row = 0; row < height; row++) {
    const lat = lat0 + row * dLat;
    for (let col = 0; col < width; col++) {
      const lon = lon0 + col * dLon;
      const depth = bundle.elevationGridM[row][col];
      lines.push(
        `${lon.toFixed(6)},${lat.toFixed(6)},-${depth.toFixed(2)},${depth.toFixed(2)}`
      );
    }
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Canonical Munk (1974) SSP Benchmark, Target Beacon Evaluator & 4-Province Diff
// (1:1 formula parity with services/sonar-acoustics-python/app/engine.py)
// ---------------------------------------------------------------------------

export type BeaconVerdict =
  | "SOFAR_DUCT_HIT"
  | "DIRECT_OR_BOUNCE_HIT"
  | "ACOUSTIC_SHADOW_ZONE";

export interface MunkBenchmarkRequest {
  province?: OceanProvince;
  maxDepthM?: number;
  depthStepM?: number;
  cAxisMs?: number;
  zAxisM?: number;
  scaleDepthM?: number;
  epsilon?: number;
}

export interface MunkSample {
  depthM: number;
  munkSpeedMs: number;
  munkGradientSInv: number;
  mackenzieSpeedMs: number;
  deltaMs: number;
}

export interface MunkBenchmarkResponse {
  province: OceanProvince;
  cAxisMs: number;
  zAxisM: number;
  scaleDepthM: number;
  epsilon: number;
  rmsDeltaMs: number;
  maxAbsDeltaMs: number;
  samples: MunkSample[];
}

export interface BeaconEvalRequest {
  province?: OceanProvince;
  sourceDepthM?: number;
  targetRangeKm?: number;
  targetDepthM?: number;
  maxDepthM?: number;
  fanHalfAngleDeg?: number;
  numRays?: number;
  frequencyKhz?: number;
  sourceLevelDb?: number;
  targetStrengthDb?: number;
  seaState?: number;
  directivityIndexDb?: number;
  detectionThresholdDb?: number;
  surfaceTempC?: number | null;
  mixedLayerDepthM?: number | null;
}

export interface BeaconEvalResponse {
  province: OceanProvince;
  targetRangeKm: number;
  targetDepthM: number;
  verdict: BeaconVerdict;
  minRayMissM: number;
  closestRayClass: RayClass;
  closestLaunchAngleDeg: number;
  arrivalTimeS: number;
  slantRangeM: number;
  transmissionLossDb: number;
  signalExcessDb: number;
  detected: boolean;
  maxSnellInvariantDrift: number;
}

export interface ProvinceComparisonRow {
  province: OceanProvince;
  sofarAxisDepthM: number;
  sofarMinSpeedMs: number;
  surfaceSpeedMs: number;
  sofarTrappedRatio: number;
  shadowFraction: number;
  shadowDetected: boolean;
  maxSnellDrift: number;
  munkRmsDeltaMs: number;
}

export function munkSoundSpeed(
  depthM: number,
  cAxisMs = 1500.0,
  zAxisM = 1300.0,
  scaleDepthM = 1300.0,
  epsilon = 0.00737
): number {
  const z = Math.max(0.0, depthM);
  const eta = (2.0 * (z - zAxisM)) / Math.max(scaleDepthM, 1.0);
  return cAxisMs * (1.0 + epsilon * (eta + Math.exp(-eta) - 1.0));
}

export function munkSoundSpeedGradient(
  depthM: number,
  cAxisMs = 1500.0,
  zAxisM = 1300.0,
  scaleDepthM = 1300.0,
  epsilon = 0.00737
): number {
  const z = Math.max(0.0, depthM);
  const b = Math.max(scaleDepthM, 1.0);
  const eta = (2.0 * (z - zAxisM)) / b;
  return ((2.0 * cAxisMs * epsilon) / b) * (1.0 - Math.exp(-eta));
}

export function computeMunkBenchmark(
  req: MunkBenchmarkRequest = {}
): MunkBenchmarkResponse {
  const province: OceanProvince = req.province ?? "PACIFIC_TEMPERATE";
  const maxDepthM = req.maxDepthM ?? 4000.0;
  const depthStepM = req.depthStepM ?? 100.0;
  const cAxisMs = req.cAxisMs ?? 1500.0;
  const zAxisM = req.zAxisM ?? 1300.0;
  const scaleDepthM = req.scaleDepthM ?? 1300.0;
  const epsilon = req.epsilon ?? 0.00737;

  const cfg = resolveProvinceConfig(province);
  const samples: MunkSample[] = [];
  let sqErrSum = 0.0;
  let maxAbs = 0.0;

  for (let depth = 0.0; depth <= maxDepthM + 1e-6; depth += depthStepM) {
    const z = Math.min(depth, maxDepthM);
    const cMunk = munkSoundSpeed(z, cAxisMs, zAxisM, scaleDepthM, epsilon);
    const gMunk = munkSoundSpeedGradient(z, cAxisMs, zAxisM, scaleDepthM, epsilon);
    const cMack = soundSpeedAtDepth(z, cfg);
    const delta = cMack - cMunk;
    sqErrSum += delta * delta;
    if (Math.abs(delta) > maxAbs) maxAbs = Math.abs(delta);
    samples.push({
      depthM: roundTo(z, 2),
      munkSpeedMs: roundTo(cMunk, 4),
      munkGradientSInv: roundTo(gMunk, 6),
      mackenzieSpeedMs: roundTo(cMack, 4),
      deltaMs: roundTo(delta, 4),
    });
  }

  if (samples[samples.length - 1].depthM < maxDepthM) {
    const z = maxDepthM;
    const cMunk = munkSoundSpeed(z, cAxisMs, zAxisM, scaleDepthM, epsilon);
    const gMunk = munkSoundSpeedGradient(z, cAxisMs, zAxisM, scaleDepthM, epsilon);
    const cMack = soundSpeedAtDepth(z, cfg);
    const delta = cMack - cMunk;
    sqErrSum += delta * delta;
    if (Math.abs(delta) > maxAbs) maxAbs = Math.abs(delta);
    samples.push({
      depthM: roundTo(z, 2),
      munkSpeedMs: roundTo(cMunk, 4),
      munkGradientSInv: roundTo(gMunk, 6),
      mackenzieSpeedMs: roundTo(cMack, 4),
      deltaMs: roundTo(delta, 4),
    });
  }

  const rmsDelta = Math.sqrt(sqErrSum / Math.max(1, samples.length));
  return {
    province,
    cAxisMs,
    zAxisM,
    scaleDepthM,
    epsilon,
    rmsDeltaMs: roundTo(rmsDelta, 4),
    maxAbsDeltaMs: roundTo(maxAbs, 4),
    samples,
  };
}

export function evaluateBeaconDetection(
  req: BeaconEvalRequest = {}
): BeaconEvalResponse {
  const province: OceanProvince = req.province ?? "PACIFIC_TEMPERATE";
  const sourceDepthM = req.sourceDepthM ?? 980.0;
  const targetRangeKm = req.targetRangeKm ?? 18.0;
  const targetDepthM = req.targetDepthM ?? 1050.0;
  const maxDepthM = req.maxDepthM ?? 4000.0;
  const fanHalfAngleDeg = req.fanHalfAngleDeg ?? 13.0;
  const numRays = req.numRays ?? 15;
  const frequencyKhz = req.frequencyKhz ?? 12.0;
  const sourceLevelDb = req.sourceLevelDb ?? 224.0;
  const targetStrengthDb = req.targetStrengthDb ?? -10.0;
  const seaState = req.seaState ?? 3;
  const directivityIndexDb = req.directivityIndexDb ?? 22.0;
  const detectionThresholdDb = req.detectionThresholdDb ?? 12.0;

  const traceRange = Math.max(40.0, targetRangeKm + 2.0);
  const rt = traceAcousticRays({
    province,
    sourceDepthM,
    maxDepthM,
    maxRangeKm: traceRange,
    fanHalfAngleDeg,
    numRays,
    stepM: 100.0,
    surfaceTempC: req.surfaceTempC,
    mixedLayerDepthM: req.mixedLayerDepthM,
  });

  let bestMiss = 1.0e9;
  let bestRay = rt.rays[0];
  let bestArrival = rt.rays[0].travelTimeS * (targetRangeKm / traceRange);

  for (const ray of rt.rays) {
    const pts = ray.points;
    if (pts.length < 2) continue;
    let zAtR = pts[pts.length - 1].depthM;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      if (p0.rangeKm <= targetRangeKm && targetRangeKm <= p1.rangeKm) {
        const span = Math.max(1e-9, p1.rangeKm - p0.rangeKm);
        const frac = (targetRangeKm - p0.rangeKm) / span;
        zAtR = p0.depthM + frac * (p1.depthM - p0.depthM);
        break;
      }
    }
    const miss = Math.abs(zAtR - targetDepthM);
    if (miss < bestMiss) {
      bestMiss = miss;
      bestRay = ray;
      bestArrival = ray.travelTimeS * (targetRangeKm / traceRange);
    }
  }

  const hitThresholdM = 220.0;
  let verdict: BeaconVerdict;
  let spreading: SpreadingMode;
  let shadowPenaltyDb: number;
  if (bestMiss <= hitThresholdM && bestRay.rayClass === "SOFAR_DUCTED") {
    verdict = "SOFAR_DUCT_HIT";
    spreading = "DUCTED";
    shadowPenaltyDb = 0.0;
  } else if (bestMiss <= hitThresholdM) {
    verdict = "DIRECT_OR_BOUNCE_HIT";
    spreading = "SPHERICAL";
    shadowPenaltyDb = 0.0;
  } else {
    verdict = "ACOUSTIC_SHADOW_ZONE";
    spreading = "SPHERICAL";
    shadowPenaltyDb = 18.0;
  }

  const horizM = targetRangeKm * 1000.0;
  const dzM = targetDepthM - sourceDepthM;
  const slantRangeM = Math.hypot(horizM, dzM);
  const tlDb = transmissionLossDb(slantRangeM, frequencyKhz, spreading);
  const n0 = wenzAmbientNoiseSpectralDb(frequencyKhz, seaState);
  const nl = n0 + 10.0 * Math.log10(4000.0);
  const noiseMinusDi = nl - directivityIndexDb;
  const elDb = sourceLevelDb - 2.0 * tlDb + targetStrengthDb - shadowPenaltyDb;
  const seDb = elDb - noiseMinusDi - detectionThresholdDb;

  return {
    province,
    targetRangeKm: roundTo(targetRangeKm, 3),
    targetDepthM: roundTo(targetDepthM, 2),
    verdict,
    minRayMissM: roundTo(bestMiss, 2),
    closestRayClass: bestRay.rayClass,
    closestLaunchAngleDeg: bestRay.launchAngleDeg,
    arrivalTimeS: roundTo(bestArrival, 4),
    slantRangeM: roundTo(slantRangeM, 2),
    transmissionLossDb: roundTo(tlDb, 3),
    signalExcessDb: roundTo(seDb, 3),
    detected: verdict !== "ACOUSTIC_SHADOW_ZONE" && seDb >= 0.0,
    maxSnellInvariantDrift: rt.maxSnellInvariantDrift,
  };
}

export function compareOceanProvinces(
  sourceDepthM = 980.0,
  fanHalfAngleDeg = 13.0
): ProvinceComparisonRow[] {
  const provinces: OceanProvince[] = [
    "PACIFIC_TEMPERATE",
    "NORTH_ATLANTIC_DEEP",
    "EQUATORIAL_TRENCH",
    "POLAR_ARCTIC_DUCT",
  ];
  return provinces.map((province) => {
    const ssp = computeSoundSpeedProfile({ province, maxDepthM: 4000, depthStepM: 100 });
    const rt = traceAcousticRays({
      province,
      sourceDepthM,
      maxDepthM: 4000,
      maxRangeKm: 40,
      fanHalfAngleDeg,
      numRays: 13,
      stepM: 100,
    });
    const munk = computeMunkBenchmark({ province, maxDepthM: 4000, depthStepM: 100 });
    return {
      province,
      sofarAxisDepthM: ssp.sofarAxisDepthM,
      sofarMinSpeedMs: ssp.sofarMinSpeedMs,
      surfaceSpeedMs: ssp.surfaceSpeedMs,
      sofarTrappedRatio: rt.sofarTrappedRatio,
      shadowFraction: rt.shadowZone.shadowFraction,
      shadowDetected: rt.shadowZone.detected,
      maxSnellDrift: rt.maxSnellInvariantDrift,
      munkRmsDeltaMs: munk.rmsDeltaMs,
    };
  });
}
