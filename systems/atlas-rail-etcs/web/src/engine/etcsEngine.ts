import type {
  AdhesionMode,
  BrakingCurvePoint,
  BrakingCurveRequest,
  BrakingCurveResponse,
  CorridorCapacityRequest,
  CorridorCapacityResponse,
  CorridorSimulationConfig,
  DavisResistanceBreakdown,
  EtcsLevel,
  MovementAuthorityPacket,
  RailMlExportRequest,
  RailMlExportResponse,
  RegenEnergySummary,
  RollingStockProfile,
  SpeedHeadwayPoint,
  StationNode,
  StationPassTiming,
  TimetableRecoveryRequest,
  TimetableRecoveryResponse,
  TrainTimetableTrajectory,
} from './types';

export const GRAVITY = 9.80665;
export const T_EB_BUILDUP_SEC = 2.0;
export const T_SBI_MARGIN_SEC = 2.5;
export const T_WARNING_SEC = 2.0;
export const T_PERMITTED_SEC = 4.0;
export const OVERLAP_SVL_M = 150.0;
export const MOVING_BLOCK_SAFETY_MARGIN_M = 200.0;
export const SWISS_PUNCTUALITY_SLA_MIN = 3.0;
export const CO2_KG_PER_MWH = 285.0;

export const FLEET_CATALOG: readonly RollingStockProfile[] = [
  {
    id: 'FRECCIAROSSA-1000',
    name: 'Frecciarossa ETR 1000',
    operator: 'Trenitalia / Euro-HSR',
    massTonnes: 454.0,
    lengthM: 202.0,
    maxSpeedKmh: 360.0,
    davisAKn: 4.5,
    davisBKnPerMs: 0.062,
    davisCKnPerMs2: 0.0072,
    maxPowerMw: 9.8,
    regenEfficiency: 0.81,
    rotatingMassFactor: 1.06,
  },
  {
    id: 'SBB-GIRUNO-EC250',
    name: 'SBB RABe 501 Giruno',
    operator: 'SBB CFF FFS',
    massTonnes: 380.0,
    lengthM: 202.0,
    maxSpeedKmh: 250.0,
    davisAKn: 3.9,
    davisBKnPerMs: 0.055,
    davisCKnPerMs2: 0.0064,
    maxPowerMw: 6.0,
    regenEfficiency: 0.84,
    rotatingMassFactor: 1.05,
  },
  {
    id: 'TGV-M-AVELIA',
    name: 'Alstom Avelia Horizon TGV-M',
    operator: 'SNCF Voyageurs',
    massTonnes: 385.0,
    lengthM: 202.0,
    maxSpeedKmh: 320.0,
    davisAKn: 4.1,
    davisBKnPerMs: 0.058,
    davisCKnPerMs2: 0.0068,
    maxPowerMw: 8.0,
    regenEfficiency: 0.82,
    rotatingMassFactor: 1.05,
  },
  {
    id: 'ICE4-BR412',
    name: 'Siemens ICE 4 BR 412 (12-Car)',
    operator: 'DB Fernverkehr',
    massTonnes: 670.0,
    lengthM: 346.0,
    maxSpeedKmh: 265.0,
    davisAKn: 5.8,
    davisBKnPerMs: 0.082,
    davisCKnPerMs2: 0.0086,
    maxPowerMw: 9.9,
    regenEfficiency: 0.78,
    rotatingMassFactor: 1.06,
  },
];

export const GOTTHARD_STATIONS: readonly StationNode[] = [
  { code: 'ZUE', name: 'Zurich HB', kilometer: 0.0, elevationM: 408.0, dwellMinutes: 0.0 },
  { code: 'ZUG', name: 'Arth-Goldau', kilometer: 42.0, elevationM: 510.0, dwellMinutes: 1.5 },
  { code: 'GOT', name: 'Erstfeld North Portal', kilometer: 78.0, elevationM: 472.0, dwellMinutes: 1.5 },
  { code: 'BEL', name: 'Bellinzona', kilometer: 144.0, elevationM: 241.0, dwellMinutes: 1.5 },
  { code: 'LUG', name: 'Lugano Centrale', kilometer: 180.0, elevationM: 335.0, dwellMinutes: 0.0 },
];

export const DEFAULT_CONFIG: CorridorSimulationConfig = {
  trainId: 'FRECCIAROSSA-1000',
  etcsLevel: 'L3',
  abSplitCompare: false,
  cruiseSpeedKmh: 300.0,
  targetSpeedKmh: 0.0,
  gradePermille: 0.0,
  adhesionMode: 'dry',
  serviceDecelMs2: 0.9,
  emergencyDecelMs2: 1.2,
  blockLengthM: 2200.0,
  dailyTrains: 140,
  stopsPerTrip: 4,
  gridReceptivity: 0.86,
  scheduledHeadwayMin: 5.0,
  primaryDelayMin: 7.5,
  disruptedTrainIndex: 1,
  disruptionStationIndex: 1,
  regenPulseActive: true,
  timeOfDayHours: 12.5,
  showContours: false,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Matches C# Math.Round(value, decimals, MidpointRounding.AwayFromZero) */
export function roundN(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const scaled = value * factor;
  const rounded = scaled >= 0 ? Math.floor(scaled + 0.5 + 1e-12) : Math.ceil(scaled - 0.5 - 1e-12);
  const result = rounded / factor;
  return Object.is(result, -0) ? 0 : result;
}

export function resolveTrain(trainId?: string): RollingStockProfile {
  if (!trainId || !trainId.trim()) {
    return FLEET_CATALOG[0];
  }
  const key = trainId.trim().toUpperCase();
  const found = FLEET_CATALOG.find((item) => item.id.toUpperCase() === key);
  if (!found) {
    throw new Error(`Unknown rolling stock profile '${trainId}'.`);
  }
  return found;
}

export function resolveAdhesionFactor(mode?: string): number {
  const normalized = (mode ?? 'dry').trim().toLowerCase();
  if (normalized === 'dry') return 1.0;
  if (normalized === 'wet') return 0.88;
  if (normalized === 'frost') return 0.78;
  throw new Error(`Unsupported adhesion mode '${mode}'. Use 'dry', 'wet', or 'frost'.`);
}

export function normalizeEtcsLevel(level?: string): EtcsLevel {
  const normalized = (level ?? 'L3').trim().toUpperCase();
  if (normalized === 'L2' || normalized === 'L3') {
    return normalized;
  }
  throw new Error(`Unsupported ETCS level '${level}'. Use 'L2' or 'L3'.`);
}

export function computeSinTheta(gradePermille: number): number {
  const clamped = clamp(gradePermille, -40.0, 40.0);
  return clamped / Math.sqrt(1_000_000.0 + clamped * clamped);
}

export function computeDavisResistance(
  train: RollingStockProfile,
  speedKmh: number,
  gradePermille: number,
): DavisResistanceBreakdown {
  const speed = clamp(speedKmh, 0.0, 400.0);
  const v = speed / 3.6;
  const sinTheta = computeSinTheta(gradePermille);

  const rollingKn = train.davisAKn;
  const mechanicalKn = train.davisBKnPerMs * v;
  const aerodynamicKn = train.davisCKnPerMs2 * v * v;
  const gradientKn = train.massTonnes * GRAVITY * sinTheta;
  const totalKn = rollingKn + mechanicalKn + aerodynamicKn + gradientKn;
  const tractionMw = Math.max(0.0, (totalKn * v) / 1000.0);
  const utilPct = train.maxPowerMw > 0.0 ? (tractionMw / train.maxPowerMw) * 100.0 : 0.0;
  const gradDecel = GRAVITY * sinTheta;

  return {
    rollingKn: roundN(rollingKn, 3),
    mechanicalKn: roundN(mechanicalKn, 3),
    aerodynamicKn: roundN(aerodynamicKn, 3),
    gradientKn: roundN(gradientKn, 3),
    totalResistanceKn: roundN(totalKn, 3),
    tractionPowerMw: roundN(tractionMw, 3),
    powerUtilizationPercent: roundN(utilPct, 2),
    gradientDecelAdjustMs2: roundN(gradDecel, 4),
  };
}

function solveCurveSpeedMs(
  decelMs2: number,
  reactionSec: number,
  targetSpeedMs: number,
  distanceM: number,
): number {
  const d = Math.max(0.0, distanceM);
  const term = decelMs2 * reactionSec;
  const discriminant = term * term + targetSpeedMs * targetSpeedMs + 2.0 * decelMs2 * d;
  const solved = -term + Math.sqrt(discriminant);
  return Math.max(targetSpeedMs, solved);
}

export function computeBrakingCurve(request: BrakingCurveRequest = {}): BrakingCurveResponse {
  const train = resolveTrain(request.trainId);
  const etcsLevel = normalizeEtcsLevel(request.etcsLevel ?? 'L3');
  const adhesionRaw = (request.adhesionMode ?? 'dry').trim().toLowerCase() as AdhesionMode;
  const adhesionFactor = resolveAdhesionFactor(adhesionRaw);

  const cruiseKmh = request.cruiseSpeedKmh ?? 300.0;
  const targetKmh = request.targetSpeedKmh ?? 0.0;
  const grade = clamp(request.gradePermille ?? 0.0, -40.0, 40.0);
  const serviceDecel = request.serviceDecelMs2 ?? 0.9;
  const emergencyDecel = request.emergencyDecelMs2 ?? 1.2;
  const blockLengthM = request.blockLengthM ?? 2200.0;

  if (cruiseKmh < 60.0 || cruiseKmh > 380.0) {
    throw new RangeError('CruiseSpeedKmh must be between 60 and 380 km/h.');
  }
  if (targetKmh < 0.0 || targetKmh > cruiseKmh) {
    throw new RangeError('TargetSpeedKmh must be between 0 and CruiseSpeedKmh.');
  }
  if (serviceDecel < 0.45 || serviceDecel > 1.4) {
    throw new RangeError('ServiceDecelMs2 must be between 0.45 and 1.40 m/s^2.');
  }
  if (emergencyDecel < serviceDecel || emergencyDecel > 2.0) {
    throw new RangeError('EmergencyDecelMs2 must be >= ServiceDecelMs2 and <= 2.00 m/s^2.');
  }
  if (blockLengthM < 500.0 || blockLengthM > 6000.0) {
    throw new RangeError('BlockLengthM must be between 500 and 6000 m.');
  }

  const davis = computeDavisResistance(train, cruiseKmh, grade);
  const sinTheta = computeSinTheta(grade);
  const aGrad = GRAVITY * sinTheta;

  const aSbEff = clamp(serviceDecel * adhesionFactor + aGrad, 0.35, 1.8);
  const aEbEff = Math.max(aSbEff + 0.15, clamp(emergencyDecel * adhesionFactor + aGrad, 0.5, 2.2));

  const v0 = cruiseKmh / 3.6;
  const vt = Math.min(targetKmh, cruiseKmh) / 3.6;
  const tPermTotal = T_SBI_MARGIN_SEC + T_WARNING_SEC + T_PERMITTED_SEC;
  const tWarnTotal = T_SBI_MARGIN_SEC + T_WARNING_SEC;

  const deltaV2 = Math.max(0.0, v0 * v0 - vt * vt);
  const serviceDistM = v0 * tPermTotal + deltaV2 / (2.0 * aSbEff);
  const emergencyDistM = Math.max(0.0, v0 * T_EB_BUILDUP_SEC + deltaV2 / (2.0 * aEbEff) - OVERLAP_SVL_M);

  const l2SpacingM = Math.ceil(serviceDistM / blockLengthM) * blockLengthM + blockLengthM + train.lengthM;
  const l3SpacingM = serviceDistM + train.lengthM + MOVING_BLOCK_SAFETY_MARGIN_M;
  const spacingSavingsPct = l2SpacingM > 0.0 ? ((l2SpacingM - l3SpacingM) / l2SpacingM) * 100.0 : 0.0;

  const maxPlotDistM = Math.max(6000.0, Math.ceil((serviceDistM * 1.25) / 500.0) * 500.0);
  const sampleCount = 40;
  const stepM = maxPlotDistM / sampleCount;

  const vCeilPerm = cruiseKmh / 3.6;
  const vCeilWarn = (cruiseKmh + 5.0) / 3.6;
  const vCeilSbi = (cruiseKmh + 10.0) / 3.6;
  const vCeilEbi = (cruiseKmh + 15.0) / 3.6;

  const curvePoints: BrakingCurvePoint[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const d = i * stepM;
    const vEbi = Math.min(vCeilEbi, solveCurveSpeedMs(aEbEff, T_EB_BUILDUP_SEC, vt, d + OVERLAP_SVL_M));
    const vSbi = Math.min(vCeilSbi, Math.min(vEbi, solveCurveSpeedMs(aSbEff, T_SBI_MARGIN_SEC, vt, d)));
    const vWarn = Math.min(vCeilWarn, Math.min(vSbi, solveCurveSpeedMs(aSbEff, tWarnTotal, vt, d)));
    const vPerm = Math.min(vCeilPerm, Math.min(vWarn, solveCurveSpeedMs(aSbEff, tPermTotal, vt, d)));

    const quantizedDist = Math.floor(d / blockLengthM) * blockLengthM;
    const vFixedBlock = Math.min(vCeilPerm, solveCurveSpeedMs(aSbEff, tPermTotal, vt, quantizedDist));

    curvePoints.push({
      distanceToEoaM: roundN(d, 1),
      permittedKmh: roundN(vPerm * 3.6, 2),
      warningKmh: roundN(vWarn * 3.6, 2),
      sbiKmh: roundN(vSbi * 3.6, 2),
      ebiKmh: roundN(vEbi * 3.6, 2),
      fixedBlockTargetKmh: roundN(vFixedBlock * 3.6, 2),
    });
  }

  return {
    trainId: train.id,
    trainName: train.name,
    etcsLevel,
    adhesionMode: adhesionRaw,
    adhesionFactor: roundN(adhesionFactor, 2),
    cruiseSpeedKmh: roundN(cruiseKmh, 1),
    targetSpeedKmh: roundN(Math.min(targetKmh, cruiseKmh), 1),
    gradePermille: roundN(grade, 2),
    effectiveServiceDecelMs2: roundN(aSbEff, 4),
    effectiveEmergencyDecelMs2: roundN(aEbEff, 4),
    serviceBrakingDistanceM: roundN(serviceDistM, 1),
    emergencyBrakingDistanceM: roundN(emergencyDistM, 1),
    l2FixedBlockSpacingM: roundN(l2SpacingM, 1),
    l3MovingBlockSpacingM: roundN(l3SpacingM, 1),
    spacingSavingsPercent: roundN(spacingSavingsPct, 2),
    davisResistance: davis,
    curvePoints,
  };
}

function computeHeadwayMetrics(
  train: RollingStockProfile,
  speedKmh: number,
  aSbEff: number,
  blockLengthM: number,
) {
  const v = speedKmh / 3.6;
  const tPermTotal = T_SBI_MARGIN_SEC + T_WARNING_SEC + T_PERMITTED_SEC;
  const serviceDistM = v * tPermTotal + (v * v) / (2.0 * aSbEff);

  const l2SpacingM = Math.ceil(serviceDistM / blockLengthM) * blockLengthM + blockLengthM + train.lengthM;
  const l3SpacingM = serviceDistM + train.lengthM + MOVING_BLOCK_SAFETY_MARGIN_M;

  const l2HeadwaySec = l2SpacingM / v + 14.0 + 6.0 + 45.0;
  const l3HeadwaySec = l3SpacingM / v + 4.0 + 3.0 + 45.0 + 10.2;

  const l2Tph = 3600.0 / l2HeadwaySec;
  const l3Tph = 3600.0 / l3HeadwaySec;
  const boostPct = l2Tph > 0.0 ? ((l3Tph - l2Tph) / l2Tph) * 100.0 : 0.0;

  return { l2HeadwaySec, l3HeadwaySec, l2Tph, l3Tph, boostPct };
}

function computeRegenerativeEnergy(
  train: RollingStockProfile,
  speedKmh: number,
  gradePermille: number,
  aSbEff: number,
  dailyTrains: number,
  stopsPerTrip: number,
  corridorLengthKm: number,
  gridReceptivity: number,
): RegenEnergySummary {
  const v0 = speedKmh / 3.6;
  const mKg = train.massTonnes * 1000.0;
  const sinTheta = computeSinTheta(gradePermille);

  const eKineticJ = 0.5 * train.rotatingMassFactor * mKg * v0 * v0;
  const dPureBrake = (v0 * v0) / (2.0 * aSbEff);
  const ePotentialJ = -mKg * GRAVITY * dPureBrake * sinTheta;

  const aN = train.davisAKn * 1000.0;
  const bN = train.davisBKnPerMs * 1000.0;
  const cN = train.davisCKnPerMs2 * 1000.0;
  const eDragJ =
    (1.0 / aSbEff) *
    ((aN * Math.pow(v0, 2)) / 2.0 + (bN * Math.pow(v0, 3)) / 3.0 + (cN * Math.pow(v0, 4)) / 4.0);

  const eMechAvailJ = Math.max(0.0, eKineticJ + ePotentialJ - eDragJ);
  const eKineticKwh = eKineticJ / 3_600_000.0;
  const eDragKwh = eDragJ / 3_600_000.0;
  const ePotentialKwh = ePotentialJ / 3_600_000.0;
  const eRegenStopKwh = (eMechAvailJ / 3_600_000.0) * train.regenEfficiency * gridReceptivity;
  const recoveryRatioPct = eKineticKwh > 0.0 ? (eRegenStopKwh / eKineticKwh) * 100.0 : 0.0;

  const peakRegenMw = Math.min(
    train.maxPowerMw * 0.92,
    (mKg * aSbEff * v0 * 0.72 * train.regenEfficiency) / 1_000_000.0,
  );

  const catenaryVoltageKv = Math.min(27.5, 25.0 + peakRegenMw * 0.18 * (1.0 + (1.0 - gridReceptivity)));

  const davis = computeDavisResistance(train, speedKmh, gradePermille);
  const cruiseForceN = Math.max(train.davisAKn * 1000.0, davis.totalResistanceKn * 1000.0);
  const cruiseEnergyKwh = (cruiseForceN * corridorLengthKm * 1000.0) / (3_600_000.0 * 0.88);
  const accelEnergyKwh = (stopsPerTrip * eKineticKwh) / 0.86;
  const tractionTripKwh = cruiseEnergyKwh + accelEnergyKwh;
  const regenTripKwh = stopsPerTrip * eRegenStopKwh;
  const netSavingsPct = tractionTripKwh > 0.0 ? (regenTripKwh / tractionTripKwh) * 100.0 : 0.0;

  const dailyMwh = (regenTripKwh * dailyTrains) / 1000.0;
  const annualGwh = (dailyMwh * 365.0) / 1000.0;
  const co2Tonnes = (annualGwh * 1000.0 * CO2_KG_PER_MWH) / 1000.0;

  return {
    kineticEnergyPerStopKwh: roundN(eKineticKwh, 2),
    dragLossPerStopKwh: roundN(eDragKwh, 2),
    potentialEnergyPerStopKwh: roundN(ePotentialKwh, 2),
    recoveredPerStopKwh: roundN(eRegenStopKwh, 2),
    recoveryRatioPercent: roundN(recoveryRatioPct, 2),
    peakRegenPowerMw: roundN(peakRegenMw, 2),
    catenaryVoltageKv: roundN(catenaryVoltageKv, 2),
    tractionEnergyPerTripKwh: roundN(tractionTripKwh, 1),
    netEnergySavingsPercent: roundN(netSavingsPct, 2),
    dailyCorridorRecoveryMwh: roundN(dailyMwh, 2),
    annualCorridorRecoveryGwh: roundN(annualGwh, 2),
    co2AvoidedTonnesPerYear: roundN(co2Tonnes, 1),
  };
}

export function computeCorridorCapacity(request: CorridorCapacityRequest = {}): CorridorCapacityResponse {
  const train = resolveTrain(request.trainId);
  const adhesionFactor = resolveAdhesionFactor(request.adhesionMode ?? 'dry');

  const cruiseSpeedKmh = request.cruiseSpeedKmh ?? 300.0;
  const grade = clamp(request.gradePermille ?? 0.0, -40.0, 40.0);
  const serviceDecel = request.serviceDecelMs2 ?? 0.9;
  const blockLengthM = request.blockLengthM ?? 2200.0;
  const dailyTrains = request.dailyTrains ?? 140;
  const stopsPerTrip = request.stopsPerTrip ?? 4;
  const corridorLengthKm = request.corridorLengthKm ?? 180.0;
  const gridReceptivity = request.gridReceptivity ?? 0.86;

  if (cruiseSpeedKmh < 80.0 || cruiseSpeedKmh > 380.0) {
    throw new RangeError('CruiseSpeedKmh must be between 80 and 380 km/h.');
  }
  if (serviceDecel < 0.45 || serviceDecel > 1.4) {
    throw new RangeError('ServiceDecelMs2 must be between 0.45 and 1.40 m/s^2.');
  }
  if (blockLengthM < 500.0 || blockLengthM > 6000.0) {
    throw new RangeError('BlockLengthM must be between 500 and 6000 m.');
  }
  if (dailyTrains < 10 || dailyTrains > 600) {
    throw new RangeError('DailyTrains must be between 10 and 600.');
  }
  if (stopsPerTrip < 1 || stopsPerTrip > 20) {
    throw new RangeError('StopsPerTrip must be between 1 and 20.');
  }
  if (gridReceptivity < 0.25 || gridReceptivity > 1.0) {
    throw new RangeError('GridReceptivity must be between 0.25 and 1.0.');
  }

  const aGrad = GRAVITY * computeSinTheta(grade);
  const aSbEff = clamp(serviceDecel * adhesionFactor + aGrad, 0.35, 1.8);
  const head = computeHeadwayMetrics(train, cruiseSpeedKmh, aSbEff, blockLengthM);

  const regen = computeRegenerativeEnergy(
    train,
    cruiseSpeedKmh,
    grade,
    aSbEff,
    dailyTrains,
    stopsPerTrip,
    corridorLengthKm,
    gridReceptivity,
  );

  const sweepSpeeds = [120.0, 160.0, 200.0, 240.0, 280.0, 300.0, 320.0, 350.0];
  const speedSweep: SpeedHeadwayPoint[] = sweepSpeeds.map((sp) => {
    const m = computeHeadwayMetrics(train, sp, aSbEff, blockLengthM);
    return {
      speedKmh: sp,
      l2HeadwaySec: roundN(m.l2HeadwaySec, 2),
      l3HeadwaySec: roundN(m.l3HeadwaySec, 2),
      l2TrainsPerHour: roundN(m.l2Tph, 2),
      l3TrainsPerHour: roundN(m.l3Tph, 2),
      boostPercent: roundN(m.boostPct, 2),
    };
  });

  return {
    trainId: train.id,
    trainName: train.name,
    cruiseSpeedKmh: roundN(cruiseSpeedKmh, 1),
    blockLengthM: roundN(blockLengthM, 1),
    l2HeadwaySec: roundN(head.l2HeadwaySec, 2),
    l3HeadwaySec: roundN(head.l3HeadwaySec, 2),
    l2TrainsPerHour: roundN(head.l2Tph, 2),
    l3TrainsPerHour: roundN(head.l3Tph, 2),
    throughputBoostPercent: roundN(head.boostPct, 2),
    extraTrainsPerHour: roundN(head.l3Tph - head.l2Tph, 2),
    regenerativeBraking: regen,
    speedSweep,
  };
}

export function computeTimetableRecovery(request: TimetableRecoveryRequest = {}): TimetableRecoveryResponse {
  const train = resolveTrain(request.trainId);
  const cruiseSpeedKmh = request.cruiseSpeedKmh ?? 300.0;
  const grade = clamp(request.gradePermille ?? 0.0, -40.0, 40.0);
  const serviceDecel = request.serviceDecelMs2 ?? 0.9;
  const blockLengthM = request.blockLengthM ?? 2200.0;
  const scheduledHeadwayMin = request.scheduledHeadwayMin ?? 5.0;
  const primaryDelayMin = request.primaryDelayMin ?? 7.5;

  if (cruiseSpeedKmh < 120.0 || cruiseSpeedKmh > 380.0) {
    throw new RangeError('CruiseSpeedKmh must be between 120 and 380 km/h.');
  }
  if (scheduledHeadwayMin < 2.0 || scheduledHeadwayMin > 20.0) {
    throw new RangeError('ScheduledHeadwayMin must be between 2 and 20 minutes.');
  }
  if (primaryDelayMin < 0.0 || primaryDelayMin > 30.0) {
    throw new RangeError('PrimaryDelayMin must be between 0 and 30 minutes.');
  }

  const trainCount = 8;
  const stationCount = GOTTHARD_STATIONS.length;
  const disruptedTrainIdx = clamp(Math.trunc(request.disruptedTrainIndex ?? 1), 0, trainCount - 1);
  const disruptionStationIdx = clamp(Math.trunc(request.disruptionStationIndex ?? 1), 0, stationCount - 2);

  const aSbEff = clamp(serviceDecel + GRAVITY * computeSinTheta(grade), 0.35, 1.8);
  const headway = computeHeadwayMetrics(train, cruiseSpeedKmh, aSbEff, blockLengthM);

  const minHeadwayL2Min = headway.l2HeadwaySec / 60.0;
  const minHeadwayL3Min = headway.l3HeadwaySec / 60.0;

  const commercialSpeedKmh = cruiseSpeedKmh * 0.88;
  const baseStartMin = 480.0;

  const segNominalMin: number[] = [0.0];
  for (let s = 1; s < stationCount; s++) {
    const distKm = GOTTHARD_STATIONS[s].kilometer - GOTTHARD_STATIONS[s - 1].kilometer;
    segNominalMin.push((distKm / commercialSpeedKmh) * 60.0 + GOTTHARD_STATIONS[s - 1].dwellMinutes);
  }

  const scheduledMatrix: number[][] = Array.from({ length: trainCount }, () => new Array<number>(stationCount).fill(0));
  const l2Matrix: number[][] = Array.from({ length: trainCount }, () => new Array<number>(stationCount).fill(0));
  const l3Matrix: number[][] = Array.from({ length: trainCount }, () => new Array<number>(stationCount).fill(0));

  for (let t = 0; t < trainCount; t++) {
    scheduledMatrix[t][0] = baseStartMin + t * scheduledHeadwayMin;
    for (let s = 1; s < stationCount; s++) {
      scheduledMatrix[t][s] = scheduledMatrix[t][s - 1] + segNominalMin[s];
    }
  }

  const l2CatchupFraction = 0.075;
  const l3CatchupFraction = 0.145;
  const l2AspectPenaltyMin = 0.75;

  for (let t = 0; t < trainCount; t++) {
    for (let s = 0; s < stationCount; s++) {
      const sched = scheduledMatrix[t][s];
      let tL2 = sched;
      let tL3 = sched;

      if (s > 0) {
        const prevDelayL2 = Math.max(0.0, l2Matrix[t][s - 1] - scheduledMatrix[t][s - 1]);
        const prevDelayL3 = Math.max(0.0, l3Matrix[t][s - 1] - scheduledMatrix[t][s - 1]);

        tL2 = sched + Math.max(0.0, prevDelayL2 - segNominalMin[s] * l2CatchupFraction);
        tL3 = sched + Math.max(0.0, prevDelayL3 - segNominalMin[s] * l3CatchupFraction);
      }

      if (t === disruptedTrainIdx && s === disruptionStationIdx) {
        tL2 += primaryDelayMin;
        tL3 += primaryDelayMin;
      }

      if (t > 0) {
        const minAllowedL2 = l2Matrix[t - 1][s] + minHeadwayL2Min;
        if (tL2 < minAllowedL2) {
          tL2 = minAllowedL2 + l2AspectPenaltyMin;
        }
        const minAllowedL3 = l3Matrix[t - 1][s] + minHeadwayL3Min;
        if (tL3 < minAllowedL3) {
          tL3 = minAllowedL3;
        }
      }

      if (s > 0) {
        tL2 = Math.max(tL2, l2Matrix[t][s - 1] + segNominalMin[s] * (1.0 - l2CatchupFraction));
        tL3 = Math.max(tL3, l3Matrix[t][s - 1] + segNominalMin[s] * (1.0 - l3CatchupFraction));
      }

      l2Matrix[t][s] = tL2;
      l3Matrix[t][s] = tL3;
    }
  }

  const trains: TrainTimetableTrajectory[] = [];
  let totalKnockOnL2 = 0.0;
  let totalKnockOnL3 = 0.0;
  let onTimeL2Count = 0;
  let onTimeL3Count = 0;
  let recoveryStationCode = GOTTHARD_STATIONS[stationCount - 1].code;

  for (let t = 0; t < trainCount; t++) {
    const trainNo = `IC-${501 + t}`;
    const passes: StationPassTiming[] = [];
    for (let s = 0; s < stationCount; s++) {
      const dL2 = Math.max(0.0, l2Matrix[t][s] - scheduledMatrix[t][s]);
      const dL3 = Math.max(0.0, l3Matrix[t][s] - scheduledMatrix[t][s]);

      if (
        t === disruptedTrainIdx &&
        s > disruptionStationIdx &&
        dL3 <= SWISS_PUNCTUALITY_SLA_MIN &&
        recoveryStationCode === GOTTHARD_STATIONS[stationCount - 1].code
      ) {
        recoveryStationCode = GOTTHARD_STATIONS[s].code;
      }

      passes.push({
        stationCode: GOTTHARD_STATIONS[s].code,
        stationName: GOTTHARD_STATIONS[s].name,
        kilometer: GOTTHARD_STATIONS[s].kilometer,
        scheduledMin: roundN(scheduledMatrix[t][s], 2),
        level2Min: roundN(l2Matrix[t][s], 2),
        level3Min: roundN(l3Matrix[t][s], 2),
        delayL2Min: roundN(dL2, 2),
        delayL3Min: roundN(dL3, 2),
      });
    }

    const finalL2 = passes[stationCount - 1].delayL2Min;
    const finalL3 = passes[stationCount - 1].delayL3Min;

    if (t !== disruptedTrainIdx) {
      totalKnockOnL2 += finalL2;
      totalKnockOnL3 += finalL3;
    }

    const slaL2 = finalL2 <= SWISS_PUNCTUALITY_SLA_MIN;
    const slaL3 = finalL3 <= SWISS_PUNCTUALITY_SLA_MIN;
    if (slaL2) onTimeL2Count++;
    if (slaL3) onTimeL3Count++;

    trains.push({
      trainNumber: trainNo,
      trainIndex: t,
      isPrimaryDisrupted: t === disruptedTrainIdx,
      finalDelayL2Min: finalL2,
      finalDelayL3Min: finalL3,
      onTimeSlaL2: slaL2,
      onTimeSlaL3: slaL3,
      stations: passes,
    });
  }

  const sumTerminalL2 = trains.reduce((acc, item) => acc + item.finalDelayL2Min, 0.0);
  const sumTerminalL3 = trains.reduce((acc, item) => acc + item.finalDelayL3Min, 0.0);
  const delayReductionPct =
    sumTerminalL2 > 0.001 ? Math.max(0.0, ((sumTerminalL2 - sumTerminalL3) / sumTerminalL2) * 100.0) : 0.0;

  return {
    trainId: train.id,
    corridorName: 'Gotthard-Alpine HSR Corridor (ZUE-LUG)',
    corridorLengthKm: 180.0,
    primaryDelayMin: roundN(primaryDelayMin, 2),
    disruptedTrainNumber: `IC-${501 + disruptedTrainIdx}`,
    disruptionStationCode: GOTTHARD_STATIONS[disruptionStationIdx].code,
    minHeadwayL2Min: roundN(minHeadwayL2Min, 2),
    minHeadwayL3Min: roundN(minHeadwayL3Min, 2),
    totalKnockOnDelayL2Min: roundN(totalKnockOnL2, 2),
    totalKnockOnDelayL3Min: roundN(totalKnockOnL3, 2),
    delayReductionPercent: roundN(delayReductionPct, 2),
    punctualitySlaL2Percent: roundN((onTimeL2Count / trainCount) * 100.0, 1),
    punctualitySlaL3Percent: roundN((onTimeL3Count / trainCount) * 100.0, 1),
    recoveryStationCode,
    corridorStations: [...GOTTHARD_STATIONS],
    trains,
  };
}

/** Pure synchronous FIPS 180-4 SHA-256 hex digest for 1:1 parity with .NET SHA256.HashData */
export function sha256Hex(asciiInput: string): string {
  const k = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const bytes = new TextEncoder().encode(asciiInput);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const msg = new Uint8Array(paddedLen);
  msg.set(bytes);
  msg[bytes.length] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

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

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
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
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + k[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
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

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

export function exportRailMl(request: RailMlExportRequest = {}): RailMlExportResponse {
  const etcsLevel = normalizeEtcsLevel(request.etcsLevel ?? 'L3');
  const cruiseSpeedKmh = request.cruiseSpeedKmh ?? 300.0;
  const gradePermille = request.gradePermille ?? 0.0;

  const curve = computeBrakingCurve({
    trainId: request.trainId ?? 'FRECCIAROSSA-1000',
    cruiseSpeedKmh,
    targetSpeedKmh: 0.0,
    gradePermille,
    adhesionMode: request.adhesionMode ?? 'dry',
    serviceDecelMs2: request.serviceDecelMs2 ?? 0.9,
    emergencyDecelMs2: request.emergencyDecelMs2 ?? 1.2,
    blockLengthM: request.blockLengthM ?? 2200.0,
    etcsLevel,
  });

  const capacity = computeCorridorCapacity({
    trainId: request.trainId ?? 'FRECCIAROSSA-1000',
    cruiseSpeedKmh,
    gradePermille,
    adhesionMode: request.adhesionMode ?? 'dry',
    serviceDecelMs2: request.serviceDecelMs2 ?? 0.9,
    blockLengthM: request.blockLengthM ?? 2200.0,
    dailyTrains: request.dailyTrains ?? 140,
    stopsPerTrip: 4,
    corridorLengthKm: 180.0,
    gridReceptivity: request.gridReceptivity ?? 0.86,
  });

  const timetable = computeTimetableRecovery({
    trainId: request.trainId ?? 'FRECCIAROSSA-1000',
    cruiseSpeedKmh,
    gradePermille,
    serviceDecelMs2: request.serviceDecelMs2 ?? 0.9,
    blockLengthM: request.blockLengthM ?? 2200.0,
    scheduledHeadwayMin: 5.0,
    disruptedTrainIndex: request.disruptedTrainIndex ?? 1,
    disruptionStationIndex: request.disruptionStationIndex ?? 1,
    primaryDelayMin: request.primaryDelayMin ?? 7.5,
  });

  const safeSepM = etcsLevel === 'L3' ? curve.l3MovingBlockSpacingM : curve.l2FixedBlockSpacingM;
  const throughput = etcsLevel === 'L3' ? capacity.l3TrainsPerHour : capacity.l2TrainsPerHour;

  const positionsKm = [154.0, 128.5, 102.0, 74.5, 45.0, 18.0];
  const movementAuthorities: MovementAuthorityPacket[] = positionsKm.map((posKm, i) => {
    const isBraking = i === 1 || i === 4;
    const currentSpeed = isBraking ? cruiseSpeedKmh * 0.72 : cruiseSpeedKmh * 0.98;
    const dEoa = isBraking ? curve.serviceBrakingDistanceM * 0.82 : safeSepM * 1.45;
    const permitted = isBraking ? cruiseSpeedKmh * 0.78 : cruiseSpeedKmh;
    const ebi = Math.min(cruiseSpeedKmh + 15.0, permitted + 14.0);
    const regenKw = isBraking ? capacity.regenerativeBraking.peakRegenPowerMw * 1000.0 * 0.85 : 0.0;

    return {
      trainNumber: `IC-${501 + i}`,
      nidEngine: 218001 + i,
      etcsLevel,
      rbcId: 'RBC-SBB-GOT-01',
      qScale: 1,
      positionKm: roundN(posKm, 2),
      currentSpeedKmh: roundN(currentSpeed, 1),
      permittedSpeedKmh: roundN(permitted, 1),
      ebiSpeedKmh: roundN(ebi, 1),
      distanceToEoaM: roundN(dEoa, 1),
      dangerPointOverlapM: OVERLAP_SVL_M,
      safeSeparationM: roundN(safeSepM, 1),
      supervisionStatus: isBraking ? 'CSM-REGEN-BRAKING' : 'FS-MOVING-AUTHORITY',
      regenCatenaryKw: roundN(regenKw, 1),
    };
  });

  const canonicalSeed = `railml-3.2|${etcsLevel}|${curve.trainId}|${cruiseSpeedKmh.toFixed(1)}|${gradePermille.toFixed(2)}|${safeSepM.toFixed(1)}|${capacity.regenerativeBraking.dailyCorridorRecoveryMwh.toFixed(2)}|${timetable.delayReductionPercent.toFixed(2)}`;
  const checksumSha256 = sha256Hex(canonicalSeed);

  return {
    schema: 'railml-3.2+etcs-packet15',
    specification: 'UNISIG SUBSET-026 Baseline 3 R2 / EN 50163',
    corridorId: 'CH-SBB-GOT-HSR-01',
    corridorName: timetable.corridorName,
    rbcCenterId: 'RBC-SBB-GOT-01',
    etcsLevel,
    trainId: curve.trainId,
    trainName: curve.trainName,
    checksumSha256,
    activeTrainCount: movementAuthorities.length,
    corridorThroughputTrainsPerHour: throughput,
    dailyRegenRecoveryMwh: capacity.regenerativeBraking.dailyCorridorRecoveryMwh,
    delayReductionPercent: timetable.delayReductionPercent,
    movementAuthorities,
    recoveredTimetable: timetable.trains,
  };
}

export function formatMinutesAsClock(totalMinutes: number): string {
  const wholeMinutes = Math.floor(totalMinutes);
  const seconds = Math.round((totalMinutes - wholeMinutes) * 60);
  const adjustedMin = seconds === 60 ? wholeMinutes + 1 : wholeMinutes;
  const finalSec = seconds === 60 ? 0 : seconds;
  const hrs = Math.floor(adjustedMin / 60) % 24;
  const mins = adjustedMin % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(finalSec).padStart(2, '0')}`;
}
