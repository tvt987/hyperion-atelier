/**
 * Exact 1:1 TypeScript Physics Twin for Helios Climate Grid v3.0.
 * Mirrors services/climate-grid-python/app/physics.py numerically.
 */

export const EARTH_OMEGA_RAD_S = 7.2921159e-5;
export const EARTH_RADIUS_M = 6_371_000.0;
export const BETZ_LIMIT = 16.0 / 27.0;
export const SEA_LEVEL_DENSITY_KG_M3 = 1.225;
export const SCALE_HEIGHT_KM = 8.4;
export const CUT_IN_SPEED_MS = 3.0;
export const CUT_OUT_SPEED_MS = 25.0;
export const CLIMATOLOGY_Z500_STD_M = 95.0;
export const ASYMPTOTIC_RMSE_M = 115.0;
export const SKILL_ACC_THRESHOLD = 0.60;
export const ANNUAL_HOURS_AVAILABILITY = 8760.0 * 0.88;

export type SynopticRegime =
  | "BLOCKING_OMEGA"
  | "RETROGRADING_TROUGH"
  | "ZONAL_JET_SURGE"
  | "PROGRESSIVE_ROSSBY";

export type ArrayLayout = "aligned" | "staggered";
export type GridStabilityGrade = "OPTIMAL_TIER_1" | "STABLE_NOMINAL" | "RESERVE_WATCH";

export interface AtmosphereParams {
  latitudeDeg: number;
  pressureGradientHpaPer100km: number;
  altitudeKm: number;
  rossbyWavenumber: number;
  meridionalWavenumber: number;
  cycloneCentralPressureHpa: number;
  ambientPressureHpa: number;
  ensembleMembers: number;
  jetBaseSpeedMs: number;
}

export interface EnsembleDaySkill {
  leadDay: number;
  nwpRmseM: number;
  aiRmseM: number;
  nwpAcc: number;
  aiAcc: number;
  nwpCrpsM: number;
  aiCrpsM: number;
  accGain: number;
}

export interface AtmosphereResult {
  latitudeDeg: number;
  airDensityKgM3: number;
  coriolisFRadS: number;
  coriolisDeflection: "RIGHT_NORTHERN" | "LEFT_SOUTHERN";
  geostrophicWindMs: number;
  geostrophicWindKmh: number;
  rossbyBetaMS: number;
  rossbyWavelengthKm: number;
  rossbyPhaseSpeedMs: number;
  jetstreamCurvatureE6: number;
  synopticRegime: SynopticRegime;
  cyclonePressureDeficitHpa: number;
  cyclonePeakWindMs: number;
  cyclonePeakWindKmh: number;
  cycloneRmwKm: number;
  cycloneCategory: string;
  ensembleSkill: EnsembleDaySkill[];
  nwpSkillfulDays: number;
  aiSkillfulDays: number;
  skillHorizonGainDays: number;
  day5RmseReductionPct: number;
}

export interface WakeArrayParams {
  freestreamWindMs: number;
  rows: number;
  cols: number;
  rotorDiameterM: number;
  streamwiseSpacingD: number;
  crosswindSpacingD: number;
  wakeDecayK: number;
  thrustCoeffCt: number;
  powerCoeffCp: number;
  ratedPowerMw: number;
  airDensityKgM3: number;
  layout: ArrayLayout;
  yawSteeringEnabled: boolean;
  yawAngleDeg: number;
  windDirectionDeg: number;
}

export interface TurbineState {
  turbineId: string;
  row: number;
  col: number;
  xM: number;
  yM: number;
  yawDeg: number;
  inflowMs: number;
  wakeDeficitPct: number;
  powerMw: number;
  wakeConeEndRadiusM: number;
  wakeDeflectionM: number;
}

export interface WakeArrayResult {
  layout: ArrayLayout;
  yawSteeringEnabled: boolean;
  turbineCount: number;
  installedCapacityMw: number;
  totalPowerMw: number;
  baselineAlignedPowerMw: number;
  alignedYawSteeredPowerMw: number;
  staggeredYawSteeredPowerMw: number;
  idealUnwakedPowerMw: number;
  wakeLossPct: number;
  yawSteeringAepGainPct: number;
  totalGainVsAlignedPct: number;
  staggeredBonusGainPct: number;
  annualEnergyGwh: number;
  baselineAepGwh: number;
  aepGainGwh: number;
  capacityFactorPct: number;
  avgInflowMs: number;
  minInflowMs: number;
  maxDeficitPct: number;
  betzLimit: number;
  effectiveCp: number;
  betzCapped: boolean;
  turbines: TurbineState[];
}

export interface GridBalanceParams {
  windCapacityGw: number;
  solarCapacityGw: number;
  bessPowerGw: number;
  bessEnergyGwh: number;
  initialSocPct: number;
  minSocPct: number;
  maxSocPct: number;
  roundTripEfficiency: number;
  peakDemandGw: number;
  cloudCoverPct: number;
  windCapacityFactor: number;
  wakeSteeringBoostPct: number;
}

export interface HourlyDispatchPoint {
  hour: number;
  demandGw: number;
  offshoreWindGw: number;
  solarPvGw: number;
  bessChargeGw: number;
  bessDischargeGw: number;
  curtailmentGw: number;
  residualFirmingGw: number;
  socPct: number;
  gridFrequencyHz: number;
}

export interface GridBalanceResult {
  hourly: HourlyDispatchPoint[];
  totalDemandGwh: number;
  totalWindGwh: number;
  totalSolarGwh: number;
  totalBessChargedGwh: number;
  totalBessDischargedGwh: number;
  totalCurtailmentGwh: number;
  totalResidualFirmingGwh: number;
  renewablePenetrationPct: number;
  curtailmentRatePct: number;
  bessCycles: number;
  avoidedCo2Kt: number;
  endSocPct: number;
  maxFrequencyDeviationMhz: number;
  gridStabilityGrade: GridStabilityGrade;
}

export interface ExportForecastBundle {
  schemaVersion: string;
  scenarioName: string;
  generatedAtUtc: string;
  netcdfMetadata: Record<string, unknown>;
  geojson: {
    type: "FeatureCollection";
    name: string;
    features: Array<{
      type: "Feature";
      id: string;
      geometry:
        | { type: "Point"; coordinates: [number, number] }
        | { type: "LineString"; coordinates: Array<[number, number]> };
      properties: Record<string, unknown>;
    }>;
  };
  summary: {
    geostrophicWindMs: number;
    aiSkillfulDays: number;
    skillHorizonGainDays: number;
    wakeTotalPowerMw: number;
    yawSteeringAepGainPct: number;
    renewablePenetrationPct: number;
    avoidedCo2Kt: number;
    featureCount: number;
  };
}

export const DEFAULT_ATMOSPHERE_PARAMS: AtmosphereParams = {
  latitudeDeg: 45.0,
  pressureGradientHpaPer100km: 2.2,
  altitudeKm: 10.5,
  rossbyWavenumber: 5,
  meridionalWavenumber: 1.2,
  cycloneCentralPressureHpa: 948.0,
  ambientPressureHpa: 1013.25,
  ensembleMembers: 51,
  jetBaseSpeedMs: 48.0,
};

export const DEFAULT_WAKE_PARAMS: WakeArrayParams = {
  freestreamWindMs: 9.8,
  rows: 4,
  cols: 5,
  rotorDiameterM: 236.0,
  streamwiseSpacingD: 6.2,
  crosswindSpacingD: 4.5,
  wakeDecayK: 0.05,
  thrustCoeffCt: 0.82,
  powerCoeffCp: 0.48,
  ratedPowerMw: 15.0,
  airDensityKgM3: 1.225,
  layout: "aligned",
  yawSteeringEnabled: true,
  yawAngleDeg: 18.5,
  windDirectionDeg: 0.0,
};

export const DEFAULT_GRID_PARAMS: GridBalanceParams = {
  windCapacityGw: 6.4,
  solarCapacityGw: 4.8,
  bessPowerGw: 2.5,
  bessEnergyGwh: 10.0,
  initialSocPct: 45.0,
  minSocPct: 10.0,
  maxSocPct: 95.0,
  roundTripEfficiency: 0.90,
  peakDemandGw: 10.8,
  cloudCoverPct: 18.0,
  windCapacityFactor: 0.62,
  wakeSteeringBoostPct: 11.45,
};

export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180.0;
}

export function circleOverlapArea(r1: number, r2: number, d: number): number {
  if (d >= r1 + r2) return 0.0;
  if (d <= Math.abs(r1 - r2)) {
    const rMin = Math.min(r1, r2);
    return Math.PI * rMin * rMin;
  }
  const cos1 = clamp((d * d + r1 * r1 - r2 * r2) / (2.0 * d * r1), -1.0, 1.0);
  const cos2 = clamp((d * d + r2 * r2 - r1 * r1) / (2.0 * d * r2), -1.0, 1.0);
  const term = Math.max(0.0, (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));
  return r1 * r1 * Math.acos(cos1) + r2 * r2 * Math.acos(cos2) - 0.5 * Math.sqrt(term);
}

export function jensenSingleWakeVelocity(
  v0: number,
  ct: number,
  wakeDecayK: number,
  distanceXM: number,
  rotorDiameterM: number
): number {
  const ctSafe = clamp(ct, 0.0, 0.999);
  const denom = Math.pow(1.0 + (2.0 * wakeDecayK * distanceXM) / rotorDiameterM, 2);
  const deficit = (1.0 - Math.sqrt(1.0 - ctSafe)) / denom;
  return v0 * (1.0 - deficit);
}

export function betzCappedTurbinePowerMw(
  velocityMs: number,
  airDensityKgM3: number,
  rotorDiameterM: number,
  powerCoeffCp: number,
  ratedPowerMw: number,
  yawAngleDeg = 0.0
): number {
  if (velocityMs < CUT_IN_SPEED_MS || velocityMs > CUT_OUT_SPEED_MS) {
    return 0.0;
  }
  const cpEff = Math.min(powerCoeffCp, BETZ_LIMIT);
  const radius = rotorDiameterM / 2.0;
  const area = Math.PI * radius * radius;
  const yawFactor = Math.pow(Math.cos(degToRad(yawAngleDeg)), 1.88);
  const rawMw = (0.5 * airDensityKgM3 * area * cpEff * Math.pow(velocityMs, 3) * yawFactor) / 1_000_000.0;
  return Math.min(ratedPowerMw, Math.max(0.0, rawMw));
}

function interpolateSkillfulDays(points: Array<[number, number]>): number {
  if (points.length === 0 || points[0][1] < SKILL_ACC_THRESHOLD) {
    return 0.0;
  }
  for (let i = 0; i < points.length - 1; i++) {
    const [d1, acc1] = points[i];
    const [d2, acc2] = points[i + 1];
    if (acc1 >= SKILL_ACC_THRESHOLD && acc2 < SKILL_ACC_THRESHOLD) {
      const denom = Math.max(1e-9, acc1 - acc2);
      return roundTo(d1 + ((acc1 - SKILL_ACC_THRESHOLD) / denom) * (d2 - d1), 2);
    }
  }
  const [lastDay, lastAcc] = points[points.length - 1];
  const [, prevAcc] = points[points.length - 2];
  const slope = Math.max(0.01, prevAcc - lastAcc);
  const extra = Math.min(3.5, (lastAcc - SKILL_ACC_THRESHOLD) / slope);
  return roundTo(lastDay + extra, 2);
}

function classifyCyclone(peakWindMs: number): string {
  if (peakWindMs < 17.5) return "TROPICAL_DEPRESSION";
  if (peakWindMs < 32.9) return "TROPICAL_STORM";
  if (peakWindMs < 42.7) return "CAT_1_CYCLONE";
  if (peakWindMs < 49.4) return "CAT_2_CYCLONE";
  if (peakWindMs < 58.1) return "CAT_3_MAJOR";
  if (peakWindMs < 70.0) return "CAT_4_SUPER";
  return "CAT_5_EXTREME";
}

export function simulateAtmosphere(params: AtmosphereParams): AtmosphereResult {
  const latRad = degToRad(params.latitudeDeg);
  const rho = SEA_LEVEL_DENSITY_KG_M3 * Math.exp(-params.altitudeKm / SCALE_HEIGHT_KM);

  const fSigned = 2.0 * EARTH_OMEGA_RAD_S * Math.sin(latRad);
  const fFloor = 2.0 * EARTH_OMEGA_RAD_S * Math.sin(degToRad(5.0));
  const fEff = Math.max(Math.abs(fSigned), fFloor);
  const coriolisDeflection = params.latitudeDeg >= 0.0 ? "RIGHT_NORTHERN" : "LEFT_SOUTHERN";

  const pressureGradPaM = params.pressureGradientHpaPer100km * 1e-3;
  const geostrophicWindMs = pressureGradPaM / (rho * fEff);
  const geostrophicWindKmh = geostrophicWindMs * 3.6;

  const cosLat = Math.max(Math.cos(latRad), 0.15);
  const rossbyBeta = (2.0 * EARTH_OMEGA_RAD_S * Math.cos(latRad)) / EARTH_RADIUS_M;
  const zonalK = params.rossbyWavenumber / (EARTH_RADIUS_M * cosLat);
  const meridionalL = (params.meridionalWavenumber * Math.PI) / 3_500_000.0;
  const k2l2 = zonalK * zonalK + meridionalL * meridionalL;

  const rossbyPhaseSpeed = params.jetBaseSpeedMs - rossbyBeta / k2l2;
  const rossbyWavelengthKm = ((2.0 * Math.PI) / zonalK) / 1000.0;

  const cycloneDeficit = Math.max(0.0, params.ambientPressureHpa - params.cycloneCentralPressureHpa);
  const cyclonePeakWindMs = cycloneDeficit > 0.0 ? 3.92 * Math.pow(cycloneDeficit, 0.644) : 0.0;
  const cyclonePeakWindKmh = cyclonePeakWindMs * 3.6;
  const cycloneRmwKm = Math.max(18.0, 58.0 - 0.35 * cycloneDeficit);
  const cycloneCategory = classifyCyclone(cyclonePeakWindMs);

  const meanderAmpDeg =
    10.0 * Math.pow(5.0 / params.rossbyWavenumber, 0.6) * (1.0 + 0.0015 * cycloneDeficit);
  const meanderAmpM = meanderAmpDeg * 111_120.0;
  const jetstreamCurvatureE6 = meanderAmpM * zonalK * zonalK * 1e6;

  let synopticRegime: SynopticRegime = "PROGRESSIVE_ROSSBY";
  if (Math.abs(rossbyPhaseSpeed) < 4.0) {
    synopticRegime = "BLOCKING_OMEGA";
  } else if (rossbyPhaseSpeed < 0.0) {
    synopticRegime = "RETROGRADING_TROUGH";
  } else if (geostrophicWindMs > 65.0) {
    synopticRegime = "ZONAL_JET_SURGE";
  }

  const alphaSyn =
    1.0 + 0.035 * (params.rossbyWavenumber - 5) + 0.002 * Math.max(0.0, cycloneDeficit - 30.0);
  const gammaEns = clamp(1.0 - 0.06 * Math.log(params.ensembleMembers / 20.0), 0.84, 1.08);

  const ensembleSkill: EnsembleDaySkill[] = [];
  const nwpAccPts: Array<[number, number]> = [];
  const aiAccPts: Array<[number, number]> = [];
  let day5NwpRmse = 1.0;
  let day5AiRmse = 1.0;

  for (let day = 1; day <= 10; day++) {
    const nwpRmse =
      ASYMPTOTIC_RMSE_M * (1.0 - Math.exp(-0.088 * alphaSyn * gammaEns * Math.pow(day, 1.32))) + 3.2;
    const aiRmse =
      ASYMPTOTIC_RMSE_M * (1.0 - Math.exp(-0.069 * alphaSyn * gammaEns * Math.pow(day, 1.28))) + 2.4;

    const nwpAcc = clamp(1.0 - 0.5 * Math.pow(nwpRmse / CLIMATOLOGY_Z500_STD_M, 2), 0.05, 0.998);
    const aiAcc = clamp(1.0 - 0.5 * Math.pow(aiRmse / CLIMATOLOGY_Z500_STD_M, 2), 0.05, 0.998);

    nwpAccPts.push([day, nwpAcc]);
    aiAccPts.push([day, aiAcc]);
    if (day === 5) {
      day5NwpRmse = nwpRmse;
      day5AiRmse = aiRmse;
    }

    ensembleSkill.push({
      leadDay: day,
      nwpRmseM: roundTo(nwpRmse, 2),
      aiRmseM: roundTo(aiRmse, 2),
      nwpAcc: roundTo(nwpAcc, 4),
      aiAcc: roundTo(aiAcc, 4),
      nwpCrpsM: roundTo(nwpRmse * 0.56, 2),
      aiCrpsM: roundTo(aiRmse * 0.54, 2),
      accGain: roundTo(aiAcc - nwpAcc, 4),
    });
  }

  const nwpSkillfulDays = interpolateSkillfulDays(nwpAccPts);
  const aiSkillfulDays = interpolateSkillfulDays(aiAccPts);

  return {
    latitudeDeg: roundTo(params.latitudeDeg, 2),
    airDensityKgM3: roundTo(rho, 4),
    coriolisFRadS: roundTo(fSigned, 10),
    coriolisDeflection,
    geostrophicWindMs: roundTo(geostrophicWindMs, 2),
    geostrophicWindKmh: roundTo(geostrophicWindKmh, 2),
    rossbyBetaMS: Number(rossbyBeta.toExponential(4)),
    rossbyWavelengthKm: roundTo(rossbyWavelengthKm, 1),
    rossbyPhaseSpeedMs: roundTo(rossbyPhaseSpeed, 2),
    jetstreamCurvatureE6: roundTo(jetstreamCurvatureE6, 3),
    synopticRegime,
    cyclonePressureDeficitHpa: roundTo(cycloneDeficit, 2),
    cyclonePeakWindMs: roundTo(cyclonePeakWindMs, 2),
    cyclonePeakWindKmh: roundTo(cyclonePeakWindKmh, 2),
    cycloneRmwKm: roundTo(cycloneRmwKm, 1),
    cycloneCategory,
    ensembleSkill,
    nwpSkillfulDays,
    aiSkillfulDays,
    skillHorizonGainDays: roundTo(aiSkillfulDays - nwpSkillfulDays, 2),
    day5RmseReductionPct: roundTo(((day5NwpRmse - day5AiRmse) / day5NwpRmse) * 100.0, 2),
  };
}

function solveArrayConfiguration(
  params: WakeArrayParams,
  layout: ArrayLayout,
  yawEnabled: boolean
): { totalPower: number; turbines: TurbineState[] } {
  const dM = params.rotorDiameterM;
  const r0 = dM / 2.0;
  const rotorArea = Math.PI * r0 * r0;
  const windRad = degToRad(params.windDirectionDeg);
  const cosW = Math.cos(windRad);
  const sinW = Math.sin(windRad);
  const coneLenM = params.streamwiseSpacingD * dM * 0.92;

  const coords: Array<{
    r: number;
    c: number;
    xRaw: number;
    yRaw: number;
    xr: number;
    yr: number;
    yawDeg: number;
  }> = [];

  for (let r = 0; r < params.rows; r++) {
    for (let c = 0; c < params.cols; c++) {
      const xRaw = r * params.streamwiseSpacingD * dM;
      const staggerShift =
        layout === "staggered" && r % 2 === 1 ? 0.5 * params.crosswindSpacingD * dM : 0.0;
      const yRaw = c * params.crosswindSpacingD * dM + staggerShift;
      const xr = xRaw * cosW + yRaw * sinW;
      const yr = -xRaw * sinW + yRaw * cosW;
      const yawDeg =
        yawEnabled && r < params.rows - 1
          ? params.yawAngleDeg * (1.0 - (0.15 * r) / Math.max(1, params.rows - 1))
          : 0.0;
      coords.push({ r, c, xRaw, yRaw, xr, yr, yawDeg });
    }
  }

  const turbines: TurbineState[] = [];
  let totalPower = 0.0;

  for (const ti of coords) {
    let sqDeficit = 0.0;
    for (const tj of coords) {
      const dx = ti.xr - tj.xr;
      if (dx <= 0.5 * dM) continue;
      const yawRad = degToRad(tj.yawDeg);
      const ctEff = params.thrustCoeffCt * Math.pow(Math.cos(yawRad), 2);
      const rw = r0 * (1.0 + (2.0 * params.wakeDecayK * dx) / dM);
      const xi0 = 0.5 * Math.pow(Math.cos(yawRad), 2) * Math.sin(yawRad) * params.thrustCoeffCt;
      const dyDeflect = (xi0 * dx) / (1.0 + (params.wakeDecayK * dx) / dM);
      const dLat = Math.abs(tj.yr + dyDeflect - ti.yr);
      const overlapFrac = circleOverlapArea(rw, r0, dLat) / rotorArea;
      if (overlapFrac <= 0.0) continue;
      const singleDef =
        (overlapFrac * (1.0 - Math.sqrt(Math.max(0.0, 1.0 - ctEff)))) /
        Math.pow(1.0 + (2.0 * params.wakeDecayK * dx) / dM, 2);
      sqDeficit += singleDef * singleDef;
    }

    const totalDeficit = Math.min(0.75, Math.sqrt(sqDeficit));
    const inflowMs = params.freestreamWindMs * (1.0 - totalDeficit);
    const powerMw = betzCappedTurbinePowerMw(
      inflowMs,
      params.airDensityKgM3,
      dM,
      params.powerCoeffCp,
      params.ratedPowerMw,
      ti.yawDeg
    );
    totalPower += powerMw;

    const yawIRad = degToRad(ti.yawDeg);
    const xi0I = 0.5 * Math.pow(Math.cos(yawIRad), 2) * Math.sin(yawIRad) * params.thrustCoeffCt;
    const coneDeflectM = (xi0I * coneLenM) / (1.0 + (params.wakeDecayK * coneLenM) / dM);
    const coneEndR = r0 * (1.0 + (2.0 * params.wakeDecayK * coneLenM) / dM);

    turbines.push({
      turbineId: `WTG-R${ti.r + 1}C${ti.c + 1}`,
      row: ti.r,
      col: ti.c,
      xM: roundTo(ti.xRaw, 1),
      yM: roundTo(ti.yRaw, 1),
      yawDeg: roundTo(ti.yawDeg, 2),
      inflowMs: roundTo(inflowMs, 3),
      wakeDeficitPct: roundTo(totalDeficit * 100.0, 2),
      powerMw: roundTo(powerMw, 3),
      wakeConeEndRadiusM: roundTo(coneEndR, 1),
      wakeDeflectionM: roundTo(coneDeflectM, 1),
    });
  }

  return { totalPower, turbines };
}

export function simulateWakeArray(params: WakeArrayParams): WakeArrayResult {
  const turbineCount = params.rows * params.cols;
  const installedCapacityMw = turbineCount * params.ratedPowerMw;
  const effectiveCp = Math.min(params.powerCoeffCp, BETZ_LIMIT);
  const betzCapped = params.powerCoeffCp > BETZ_LIMIT;

  const singleUnwakedMw = betzCappedTurbinePowerMw(
    params.freestreamWindMs,
    params.airDensityKgM3,
    params.rotorDiameterM,
    params.powerCoeffCp,
    params.ratedPowerMw,
    0.0
  );
  const idealUnwakedPowerMw = singleUnwakedMw * turbineCount;

  const baselineAligned = solveArrayConfiguration(params, "aligned", false);
  const alignedYaw = solveArrayConfiguration(params, "aligned", true);
  const staggeredYaw = solveArrayConfiguration(params, "staggered", true);
  const active = solveArrayConfiguration(params, params.layout, params.yawSteeringEnabled);

  const wakeLossPct =
    idealUnwakedPowerMw > 1e-6
      ? ((idealUnwakedPowerMw - active.totalPower) / idealUnwakedPowerMw) * 100.0
      : 0.0;
  const yawSteeringAepGainPct =
    baselineAligned.totalPower > 1e-6
      ? ((alignedYaw.totalPower - baselineAligned.totalPower) / baselineAligned.totalPower) * 100.0
      : 0.0;
  const totalGainVsAlignedPct =
    baselineAligned.totalPower > 1e-6
      ? ((active.totalPower - baselineAligned.totalPower) / baselineAligned.totalPower) * 100.0
      : 0.0;
  const staggeredBonusGainPct =
    alignedYaw.totalPower > 1e-6
      ? ((staggeredYaw.totalPower - alignedYaw.totalPower) / alignedYaw.totalPower) * 100.0
      : 0.0;

  const annualEnergyGwh = (active.totalPower * ANNUAL_HOURS_AVAILABILITY) / 1000.0;
  const baselineAepGwh = (baselineAligned.totalPower * ANNUAL_HOURS_AVAILABILITY) / 1000.0;
  const capacityFactorPct =
    installedCapacityMw > 0 ? (active.totalPower / installedCapacityMw) * 100.0 : 0.0;

  const inflows = active.turbines.map((t) => t.inflowMs);
  const deficits = active.turbines.map((t) => t.wakeDeficitPct);

  return {
    layout: params.layout,
    yawSteeringEnabled: params.yawSteeringEnabled,
    turbineCount,
    installedCapacityMw: roundTo(installedCapacityMw, 2),
    totalPowerMw: roundTo(active.totalPower, 2),
    baselineAlignedPowerMw: roundTo(baselineAligned.totalPower, 2),
    alignedYawSteeredPowerMw: roundTo(alignedYaw.totalPower, 2),
    staggeredYawSteeredPowerMw: roundTo(staggeredYaw.totalPower, 2),
    idealUnwakedPowerMw: roundTo(idealUnwakedPowerMw, 2),
    wakeLossPct: roundTo(wakeLossPct, 2),
    yawSteeringAepGainPct: roundTo(yawSteeringAepGainPct, 2),
    totalGainVsAlignedPct: roundTo(totalGainVsAlignedPct, 2),
    staggeredBonusGainPct: roundTo(staggeredBonusGainPct, 2),
    annualEnergyGwh: roundTo(annualEnergyGwh, 2),
    baselineAepGwh: roundTo(baselineAepGwh, 2),
    aepGainGwh: roundTo(annualEnergyGwh - baselineAepGwh, 2),
    capacityFactorPct: roundTo(capacityFactorPct, 2),
    avgInflowMs: roundTo(inflows.reduce((a, b) => a + b, 0) / inflows.length, 3),
    minInflowMs: roundTo(Math.min(...inflows), 3),
    maxDeficitPct: roundTo(Math.max(...deficits), 2),
    betzLimit: roundTo(BETZ_LIMIT, 6),
    effectiveCp: roundTo(effectiveCp, 6),
    betzCapped,
    turbines: active.turbines,
  };
}

export function balanceGrid(params: GridBalanceParams): GridBalanceResult {
  const rawDemand: number[] = [];
  for (let h = 0; h < 24; h++) {
    rawDemand.push(
      0.62 +
        0.14 * Math.exp(-Math.pow((h - 10.5) / 3.2, 2)) +
        0.28 * Math.exp(-Math.pow((h - 19.0) / 3.0, 2)) -
        0.12 * Math.exp(-Math.pow((h - 3.5) / 2.5, 2))
    );
  }
  const peakRaw = Math.max(...rawDemand);
  const etaOneWay = Math.sqrt(params.roundTripEfficiency);
  const minSocGwh = (params.minSocPct / 100.0) * params.bessEnergyGwh;
  const maxSocGwh = (params.maxSocPct / 100.0) * params.bessEnergyGwh;
  let socGwh = clamp(
    (params.initialSocPct / 100.0) * params.bessEnergyGwh,
    minSocGwh,
    maxSocGwh
  );

  const cloudFactor = 1.0 - 0.72 * Math.pow(params.cloudCoverPct / 100.0, 1.15);
  const wakeMultiplier = 1.0 + params.wakeSteeringBoostPct / 100.0;

  const hourly: HourlyDispatchPoint[] = [];
  let totalDemand = 0.0;
  let totalWind = 0.0;
  let totalSolar = 0.0;
  let totalCharged = 0.0;
  let totalDischarged = 0.0;
  let totalCurtailment = 0.0;
  let totalResidual = 0.0;
  let maxFreqDevMhz = 0.0;

  for (let h = 0; h < 24; h++) {
    const demandGw = params.peakDemandGw * (rawDemand[h] / peakRaw);
    const windMod = clamp(
      params.windCapacityFactor *
        (1.0 +
          0.14 * Math.cos((2.0 * Math.PI * (h - 21.0)) / 24.0) -
          0.08 * Math.sin((2.0 * Math.PI * (h - 11.0)) / 24.0)) *
        wakeMultiplier,
      0.05,
      0.98
    );
    const windGw = params.windCapacityGw * windMod;

    const elev = h >= 6 && h <= 18 ? Math.pow(Math.sin((Math.PI * (h - 6.0)) / 12.0), 1.35) : 0.0;
    const solarGw = params.solarCapacityGw * elev * cloudFactor * 0.88;

    const netBal = windGw + solarGw - demandGw;
    let bessCharge = 0.0;
    let bessDischarge = 0.0;
    let curtailment = 0.0;
    let residual = 0.0;

    if (netBal >= 0.0) {
      const headroomGrid = Math.max(0.0, (maxSocGwh - socGwh) / etaOneWay);
      bessCharge = Math.min(netBal, params.bessPowerGw, headroomGrid);
      socGwh = Math.min(maxSocGwh, socGwh + bessCharge * etaOneWay);
      curtailment = Math.max(0.0, netBal - bessCharge);
    } else {
      const deficit = -netBal;
      const deliverable = Math.max(0.0, (socGwh - minSocGwh) * etaOneWay);
      bessDischarge = Math.min(deficit, params.bessPowerGw, deliverable);
      socGwh = Math.max(minSocGwh, socGwh - bessDischarge / etaOneWay);
      residual = Math.max(0.0, deficit - bessDischarge);
    }

    const socPct = (socGwh / params.bessEnergyGwh) * 100.0;
    const freqDevHz = clamp(curtailment * 0.004 - residual * 0.014, -0.18, 0.18);
    const freqHz = 50.0 + freqDevHz;
    maxFreqDevMhz = Math.max(maxFreqDevMhz, Math.abs(freqDevHz) * 1000.0);

    totalDemand += demandGw;
    totalWind += windGw;
    totalSolar += solarGw;
    totalCharged += bessCharge;
    totalDischarged += bessDischarge;
    totalCurtailment += curtailment;
    totalResidual += residual;

    hourly.push({
      hour: h,
      demandGw: roundTo(demandGw, 3),
      offshoreWindGw: roundTo(windGw, 3),
      solarPvGw: roundTo(solarGw, 3),
      bessChargeGw: roundTo(bessCharge, 3),
      bessDischargeGw: roundTo(bessDischarge, 3),
      curtailmentGw: roundTo(curtailment, 3),
      residualFirmingGw: roundTo(residual, 3),
      socPct: roundTo(socPct, 2),
      gridFrequencyHz: roundTo(freqHz, 4),
    });
  }

  const cleanServed = Math.max(0.0, totalDemand - totalResidual);
  const renewablePenetrationPct = totalDemand > 0 ? (cleanServed / totalDemand) * 100.0 : 0.0;
  const totalReGen = totalWind + totalSolar;
  const curtailmentRatePct = totalReGen > 1e-6 ? (totalCurtailment / totalReGen) * 100.0 : 0.0;
  const bessCycles = totalDischarged / params.bessEnergyGwh;
  const avoidedCo2Kt = cleanServed * 0.42;
  const endSocPct = (socGwh / params.bessEnergyGwh) * 100.0;

  let gridStabilityGrade: GridStabilityGrade = "RESERVE_WATCH";
  if (renewablePenetrationPct >= 80.0 && maxFreqDevMhz <= 80.0) {
    gridStabilityGrade = "OPTIMAL_TIER_1";
  } else if (renewablePenetrationPct >= 55.0 && maxFreqDevMhz <= 140.0) {
    gridStabilityGrade = "STABLE_NOMINAL";
  }

  return {
    hourly,
    totalDemandGwh: roundTo(totalDemand, 2),
    totalWindGwh: roundTo(totalWind, 2),
    totalSolarGwh: roundTo(totalSolar, 2),
    totalBessChargedGwh: roundTo(totalCharged, 2),
    totalBessDischargedGwh: roundTo(totalDischarged, 2),
    totalCurtailmentGwh: roundTo(totalCurtailment, 2),
    totalResidualFirmingGwh: roundTo(totalResidual, 2),
    renewablePenetrationPct: roundTo(renewablePenetrationPct, 2),
    curtailmentRatePct: roundTo(curtailmentRatePct, 2),
    bessCycles: roundTo(bessCycles, 3),
    avoidedCo2Kt: roundTo(avoidedCo2Kt, 2),
    endSocPct: roundTo(endSocPct, 2),
    maxFrequencyDeviationMhz: roundTo(maxFreqDevMhz, 1),
    gridStabilityGrade,
  };
}

function deterministicHash16(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

export function buildForecastExport(
  scenarioName: string,
  originLatDeg: number,
  originLonDeg: number,
  atmoParams: AtmosphereParams,
  wakeParams: WakeArrayParams,
  gridParams: GridBalanceParams
): ExportForecastBundle {
  const atmo = simulateAtmosphere(atmoParams);
  const wake = simulateWakeArray(wakeParams);
  const grid = balanceGrid(gridParams);
  const cosOrigin = Math.max(0.15, Math.cos(degToRad(originLatDeg)));

  const features: ExportForecastBundle["geojson"]["features"] = [];

  for (const t of wake.turbines) {
    const lon = roundTo(originLonDeg + t.xM / (111_320.0 * cosOrigin), 6);
    const lat = roundTo(originLatDeg + t.yM / 110_540.0, 6);
    features.push({
      type: "Feature",
      id: t.turbineId,
      geometry: { type: "Point", coordinates: [lon, lat] },
      properties: {
        role: "offshore_turbine",
        turbine_id: t.turbineId,
        row: t.row,
        col: t.col,
        yaw_deg: t.yawDeg,
        inflow_ms: t.inflowMs,
        wake_deficit_pct: t.wakeDeficitPct,
        power_mw: t.powerMw,
      },
    });
  }

  const jetCoords: Array<[number, number]> = [];
  const ampDeg = 8.5 * Math.pow(5.0 / atmoParams.rossbyWavenumber, 0.5);
  for (let lonStep = -180; lonStep <= 180; lonStep += 15) {
    const latJet = clamp(
      atmoParams.latitudeDeg + ampDeg * Math.sin(degToRad(lonStep * atmoParams.rossbyWavenumber)),
      -78.0,
      78.0
    );
    jetCoords.push([lonStep, roundTo(latJet, 3)]);
  }

  features.push({
    type: "Feature",
    id: "JETSTREAM-CORE-250HPA",
    geometry: { type: "LineString", coordinates: jetCoords },
    properties: {
      role: "planetary_jetstream",
      geostrophic_wind_ms: atmo.geostrophicWindMs,
      rossby_wavenumber: atmoParams.rossbyWavenumber,
      rossby_phase_speed_ms: atmo.rossbyPhaseSpeedMs,
      synoptic_regime: atmo.synopticRegime,
    },
  });

  const cycloneLat = roundTo(clamp(atmoParams.latitudeDeg * 0.52, -35.0, 35.0), 3);
  const cycloneLon = roundTo(clamp(originLonDeg + 18.5, -175.0, 175.0), 3);
  features.push({
    type: "Feature",
    id: "CYCLONE-VORTEX-EYE",
    geometry: { type: "Point", coordinates: [cycloneLon, cycloneLat] },
    properties: {
      role: "cyclone_eye",
      central_pressure_hpa: atmoParams.cycloneCentralPressureHpa,
      peak_wind_ms: atmo.cyclonePeakWindMs,
      rmw_km: atmo.cycloneRmwKm,
      category: atmo.cycloneCategory,
    },
  });

  features.push({
    type: "Feature",
    id: "HVDC-BESS-HUB-01",
    geometry: {
      type: "Point",
      coordinates: [roundTo(originLonDeg - 0.12, 6), roundTo(originLatDeg - 0.06, 6)],
    },
    properties: {
      role: "hvdc_bess_substation",
      bess_power_gw: gridParams.bessPowerGw,
      bess_energy_gwh: gridParams.bessEnergyGwh,
      renewable_penetration_pct: grid.renewablePenetrationPct,
      grid_stability_grade: grid.gridStabilityGrade,
    },
  });

  const digest = deterministicHash16(
    `${scenarioName}|${atmo.geostrophicWindMs}|${wake.totalPowerMw}|${grid.renewablePenetrationPct}`
  );

  return {
    schemaVersion: "3.0.0",
    scenarioName,
    generatedAtUtc: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    netcdfMetadata: {
      format: "NETCDF4_CLASSIC",
      conventions: "CF-1.10",
      title: `Helios Climate Grid v3.0 Planetary & Offshore Dispatch Dataset (${scenarioName})`,
      institution: "Helios Atmospheric Observatory & Renewable Grid Twin",
      source: "helios-climate-grid-web-twin v3.0.0",
      manifest_digest: digest,
      dimensions: {
        time: 24,
        lead_day: 10,
        turbine: wake.turbineCount,
        plev: 4,
        lon_jet: jetCoords.length,
      },
      coordinate_levels_hpa: [1000, 850, 500, 250],
      variables: {
        geostrophic_wind: {
          dimensions: ["plev"],
          dtype: "float32",
          units: "m s-1",
          standard_name: "geostrophic_wind_speed",
          value_250hpa: atmo.geostrophicWindMs,
        },
        z500_acc_ai_ensemble: {
          dimensions: ["lead_day"],
          dtype: "float32",
          units: "1",
          standard_name: "anomaly_correlation_coefficient",
          values: atmo.ensembleSkill.map((d) => d.aiAcc),
        },
        turbine_effective_inflow: {
          dimensions: ["turbine"],
          dtype: "float32",
          units: "m s-1",
          standard_name: "wind_speed_at_hub_height",
          mean_ms: wake.avgInflowMs,
        },
        grid_renewable_dispatch: {
          dimensions: ["time"],
          dtype: "float32",
          units: "GW",
          standard_name: "electrical_power_output",
          total_demand_gwh: grid.totalDemandGwh,
        },
      },
      global_attributes: {
        layout: wake.layout,
        yaw_steering_enabled: wake.yawSteeringEnabled,
        yaw_steering_aep_gain_pct: wake.yawSteeringAepGainPct,
        ai_skillful_days: atmo.aiSkillfulDays,
        renewable_penetration_pct: grid.renewablePenetrationPct,
      },
    },
    geojson: {
      type: "FeatureCollection",
      name: scenarioName,
      features,
    },
    summary: {
      geostrophicWindMs: atmo.geostrophicWindMs,
      aiSkillfulDays: atmo.aiSkillfulDays,
      skillHorizonGainDays: atmo.skillHorizonGainDays,
      wakeTotalPowerMw: wake.totalPowerMw,
      yawSteeringAepGainPct: wake.yawSteeringAepGainPct,
      renewablePenetrationPct: grid.renewablePenetrationPct,
      avoidedCo2Kt: grid.avoidedCo2Kt,
      featureCount: features.length,
    },
  };
}
