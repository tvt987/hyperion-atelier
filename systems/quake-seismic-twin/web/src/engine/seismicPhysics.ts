/**
 * Deterministic Seismology, GMPE, EEW, MDOF Base-Isolation & QuakeML/GeoJSON Twin Engine.
 * Exact 1:1 TypeScript mirror of services/seismic-physics-python/app/physics.py.
 */

export type FaultType = 'strike_slip' | 'reverse' | 'normal';
export type AlertTier = 'CRITICAL_SHUTDOWN' | 'STRONG_WARNING' | 'ADVISORY' | 'MONITORING';
export type DamageState =
  | 'OPERATIONAL'
  | 'IMMEDIATE_OCCUPANCY'
  | 'LIFE_SAFETY'
  | 'COLLAPSE_PREVENTION'
  | 'STRUCTURAL_FAILURE';

export interface SeismicScenarioInput {
  eventName: string;
  faultLengthKm: number;
  faultWidthKm: number;
  averageSlipM: number;
  shearModulusGpa: number;
  focalDepthKm: number;
  epicentralDistanceKm: number;
  vs30Ms: number;
  faultType: FaultType;
  vpKmS: number;
  vsKmS: number;
  detectionLatencyS: number;
  stories: number;
  storyHeightM: number;
  storyMassTons: number;
  isolatorPeriodS: number;
  isolatorDampingRatio: number;
  latitude: number;
  longitude: number;
  originTimeUtc: string;
}

export interface AttenuationPoint {
  distanceKm: number;
  hypocentralDistanceKm: number;
  pgaG: number;
  pgaRockG: number;
  pgvCmS: number;
  mmi: number;
  mmiRoman: string;
  eewLeadTimeS: number;
}

export interface RuptureResult {
  eventName: string;
  faultType: FaultType;
  ruptureAreaKm2: number;
  seismicMomentNm: number;
  seismicMomentDynCm: number;
  momentMagnitude: number;
  radiatedEnergyJ: number;
  tntEquivalentKt: number;
  ruptureDurationS: number;
  stressDropMpa: number;
  hypocentralDistanceKm: number;
  siteAmplificationFactor: number;
  pgaRockG: number;
  pgaG: number;
  pgvCmS: number;
  mmi: number;
  mmiRoman: string;
  shakingLabel: string;
  soilClassNehrp: string;
  attenuationProfile: AttenuationPoint[];
}

export interface SeismogramSample {
  timeS: number;
  zG: number;
  nG: number;
  eG: number;
}

export interface MitigationAction {
  systemId: string;
  label: string;
  requiredLeadS: number;
  status: 'TRIGGERED' | 'BLIND_ZONE' | 'STANDBY';
  marginS: number;
}

export interface EarlyWarningResult {
  hypocentralDistanceKm: number;
  pArrivalS: number;
  sArrivalS: number;
  surfaceArrivalS: number;
  spIntervalS: number;
  detectionLatencyS: number;
  netWarningLeadS: number;
  blindZoneRadiusKm: number;
  inBlindZone: boolean;
  pgaG: number;
  pgvCmS: number;
  mmi: number;
  mmiRoman: string;
  alertTier: AlertTier;
  mitigationActions: MitigationAction[];
  seismogram: SeismogramSample[];
}

export interface StoryResponse {
  story: number;
  elevationM: number;
  fixedDisplacementCm: number;
  isolatedDisplacementCm: number;
  fixedDriftPct: number;
  isolatedDriftPct: number;
  fixedFloorAccelG: number;
  isolatedFloorAccelG: number;
}

export interface SpectrumPoint {
  periodS: number;
  saFixedDampingG: number;
  saIsolatedDampingG: number;
}

export interface BuildingIsolationResult {
  stories: number;
  totalHeightM: number;
  fixedPeriodS: number;
  isolatedPeriodS: number;
  periodShiftRatio: number;
  cornerPeriodTcS: number;
  saFixedG: number;
  saIsolatedG: number;
  fixedBaseShearKn: number;
  isolatedBaseShearKn: number;
  baseShearReductionPct: number;
  fixedPeakDriftPct: number;
  isolatedPeakDriftPct: number;
  driftReductionPct: number;
  fixedPeakRoofAccelG: number;
  isolatedPeakRoofAccelG: number;
  accelReductionPct: number;
  isolatorDisplacementCm: number;
  moatClearanceRequiredCm: number;
  fixedDamageState: DamageState;
  isolatedDamageState: DamageState;
  storyProfiles: StoryResponse[];
  responseSpectrum: SpectrumPoint[];
}

export interface QuakeMLExportResult {
  eventId: string;
  momentMagnitude: number;
  mmiRoman: string;
  pgaG: number;
  sha256Digest: string;
  quakemlSha256: string;
  quakemlXml: string;
  geojsonShakeMap: {
    type: 'FeatureCollection';
    name: string;
    metadata: {
      generated_by: string;
      standard: string;
      event_id: string;
      moment_magnitude: number;
    };
    features: Array<{
      type: 'Feature';
      id: string;
      geometry: {
        type: 'Point' | 'LineString' | 'Polygon';
        coordinates: unknown;
      };
      properties: Record<string, string | number | boolean>;
    }>;
  };
}

export interface OptimizeIsolationPoint {
  periodS: number;
  dampingRatio: number;
  isolatedPeakDriftPct: number;
  driftReductionPct: number;
  isolatorDisplacementCm: number;
  moatClearanceRequiredCm: number;
  feasible: boolean;
}

export interface OptimizeIsolationResult {
  maxMoatClearanceCm: number;
  optimalPeriodS: number;
  optimalDampingRatio: number;
  optimalDriftPct: number;
  optimalDriftReductionPct: number;
  optimalMoatClearanceCm: number;
  feasibleCount: number;
  candidates: OptimizeIsolationPoint[];
}

export interface HistoricalScenarioSummary {
  id: ScenarioPreset['id'];
  code: string;
  eventName: string;
  faultType: FaultType;
  momentMagnitude: number;
  pgaG: number;
  pgvCmS: number;
  mmi: number;
  mmiRoman: string;
  netWarningLeadS: number;
  fixedPeakDriftPct: number;
  isolatedPeakDriftPct: number;
  driftReductionPct: number;
  fixedDamageState: DamageState;
  isolatedDamageState: DamageState;
}

export interface ScenarioPreset {
  id: 'san_andreas' | 'tohoku' | 'hayward' | 'cascadia';
  code: string;
  input: SeismicScenarioInput;
}

export const GRAVITY_M_S2 = 9.80665;
export const GRAVITY_CM_S2 = 980.665;
export const REF_VS30_M_S = 760.0;
export const ATTENUATION_DISTANCES_KM = [
  5, 10, 15, 20, 30, 40, 50, 65, 80, 100, 125, 150, 175, 200,
] as const;

const ROMAN_MMI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const;
const SHAKING_LABELS = [
  'Not Felt',
  'Weak',
  'Weak',
  'Light',
  'Moderate',
  'Strong',
  'Very Strong',
  'Severe',
  'Violent',
  'Extreme',
] as const;

const FAULT_STYLE_FACTOR: Record<FaultType, number> = {
  strike_slip: 0.0,
  reverse: 0.14,
  normal: -0.09,
};

const FAULT_FOCAL_MECHANISM: Record<FaultType, [number, number, number]> = {
  strike_slip: [320.0, 88.0, 178.0],
  reverse: [195.0, 32.0, 90.0],
  normal: [145.0, 52.0, -90.0],
};

const MITIGATION_SYSTEMS: ReadonlyArray<readonly [string, string, number]> = [
  ['grid_substation', 'Grid Substation Breaker Arming', 1.5],
  ['fab_lithography', 'Semiconductor Lithography Retract', 2.0],
  ['gas_pipeline', 'Gas Main & Chemical Valve Isolation', 3.0],
  ['hsr_braking', 'High-Speed Rail Emergency Braking', 4.0],
  ['hospital_elevators', 'Hospital Surgical & Elevator Homing', 5.0],
];

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'san_andreas',
    code: 'SAF-7.3',
    input: {
      eventName: 'San Andreas Strike-Slip',
      faultLengthKm: 65,
      faultWidthKm: 18,
      averageSlipM: 2.8,
      shearModulusGpa: 32,
      focalDepthKm: 12,
      epicentralDistanceKm: 38,
      vs30Ms: 260,
      faultType: 'strike_slip',
      vpKmS: 6.0,
      vsKmS: 3.5,
      detectionLatencyS: 2.5,
      stories: 10,
      storyHeightM: 3.6,
      storyMassTons: 420,
      isolatorPeriodS: 2.6,
      isolatorDampingRatio: 0.2,
      latitude: 37.7749,
      longitude: -122.4194,
      originTimeUtc: '2026-12-04T08:30:00Z',
    },
  },
  {
    id: 'tohoku',
    code: 'TOH-8.8',
    input: {
      eventName: 'Tohoku Megathrust Subduction',
      faultLengthKm: 320,
      faultWidthKm: 95,
      averageSlipM: 14.0,
      shearModulusGpa: 36,
      focalDepthKm: 24,
      epicentralDistanceKm: 95,
      vs30Ms: 310,
      faultType: 'reverse',
      vpKmS: 6.4,
      vsKmS: 3.7,
      detectionLatencyS: 2.5,
      stories: 14,
      storyHeightM: 3.6,
      storyMassTons: 460,
      isolatorPeriodS: 2.9,
      isolatorDampingRatio: 0.22,
      latitude: 38.297,
      longitude: 142.373,
      originTimeUtc: '2026-12-04T08:30:00Z',
    },
  },
  {
    id: 'hayward',
    code: 'HAY-6.8',
    input: {
      eventName: 'Hayward Urban Shallow Fault',
      faultLengthKm: 36,
      faultWidthKm: 12,
      averageSlipM: 1.6,
      shearModulusGpa: 30,
      focalDepthKm: 8,
      epicentralDistanceKm: 14,
      vs30Ms: 210,
      faultType: 'strike_slip',
      vpKmS: 5.8,
      vsKmS: 3.35,
      detectionLatencyS: 2.5,
      stories: 8,
      storyHeightM: 3.6,
      storyMassTons: 390,
      isolatorPeriodS: 2.5,
      isolatorDampingRatio: 0.2,
      latitude: 37.8044,
      longitude: -122.2712,
      originTimeUtc: '2026-12-04T08:30:00Z',
    },
  },
  {
    id: 'cascadia',
    code: 'CAS-8.2',
    input: {
      eventName: 'Cascadia Subduction Margin',
      faultLengthKm: 185,
      faultWidthKm: 60,
      averageSlipM: 6.4,
      shearModulusGpa: 34,
      focalDepthKm: 28,
      epicentralDistanceKm: 64,
      vs30Ms: 340,
      faultType: 'reverse',
      vpKmS: 6.2,
      vsKmS: 3.6,
      detectionLatencyS: 2.5,
      stories: 12,
      storyHeightM: 3.6,
      storyMassTons: 440,
      isolatorPeriodS: 2.7,
      isolatorDampingRatio: 0.2,
      latitude: 45.5152,
      longitude: -122.6784,
      originTimeUtc: '2026-12-04T08:30:00Z',
    },
  },
];

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function roundTo(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function classifyNehrpSoil(vs30Ms: number): string {
  if (vs30Ms >= 1500) return 'NEHRP A (Hard Rock)';
  if (vs30Ms >= 760) return 'NEHRP B (Rock)';
  if (vs30Ms >= 360) return 'NEHRP C (Dense Soil / Soft Rock)';
  if (vs30Ms >= 180) return 'NEHRP D (Stiff / Alluvial Soil)';
  return 'NEHRP E (Soft Basin Clay)';
}

export function computeMomentMagnitude(
  faultLengthKm: number,
  faultWidthKm: number,
  averageSlipM: number,
  shearModulusGpa: number
): {
  areaKm2: number;
  m0Nm: number;
  m0DynCm: number;
  mw: number;
} {
  const areaKm2 = faultLengthKm * faultWidthKm;
  const areaM2 = areaKm2 * 1e6;
  const shearModulusPa = shearModulusGpa * 1e9;
  const m0Nm = shearModulusPa * areaM2 * averageSlipM;
  const m0DynCm = m0Nm * 1e7;
  const mw = (2 / 3) * Math.log10(m0DynCm) - 10.7;
  return { areaKm2, m0Nm, m0DynCm, mw };
}

export function computeGmpeSite(
  momentMagnitude: number,
  epicentralDistanceKm: number,
  focalDepthKm: number,
  vs30Ms: number,
  faultType: FaultType
): {
  hypocentralDistanceKm: number;
  siteAmplificationFactor: number;
  pgaRockG: number;
  pgaG: number;
  pgvCmS: number;
  mmi: number;
  mmiRoman: string;
  shakingLabel: string;
} {
  const rHyp = Math.hypot(epicentralDistanceKm, focalDepthKm);
  const hSat = 5.5 + 0.4 * Math.exp(0.42 * (momentMagnitude - 5.0));
  const rEff = Math.hypot(rHyp, hSat);
  const style = FAULT_STYLE_FACTOR[faultType];

  const dm = momentMagnitude - 6.0;
  const lnPgaRock =
    1.93 + 0.85 * dm - 0.04 * dm * dm - 1.22 * Math.log(rEff) - 0.0035 * rEff + style;
  const pgaRockG = clamp(Math.exp(lnPgaRock), 0.0005, 2.2);

  const vs30Eff = clamp(vs30Ms, 120.0, 1200.0);
  const ampLin = (REF_VS30_M_S / vs30Eff) ** 0.42;
  const soilSoftness = Math.max(0.0, (REF_VS30_M_S - vs30Eff) / REF_VS30_M_S);
  const nonlinearFactor = 1.0 / (1.0 + 0.45 * pgaRockG * soilSoftness);
  const siteAmp = Math.max(0.75, ampLin * nonlinearFactor);

  const pgaG = clamp(pgaRockG * siteAmp, 0.0005, 2.5);
  const pgvCmS = clamp(
    pgaG * 98.0 * (REF_VS30_M_S / vs30Eff) ** 0.22 * Math.exp(0.24 * (momentMagnitude - 6.5)),
    0.05,
    350.0
  );

  const pgaCmS2 = pgaG * GRAVITY_CM_S2;
  const mmiPga =
    pgaCmS2 < 36.8
      ? 1.78 + 1.55 * Math.log10(Math.max(pgaCmS2, 0.1))
      : -1.6 + 3.7 * Math.log10(pgaCmS2);

  const mmiPgv =
    pgvCmS < 5.3
      ? 3.78 + 1.47 * Math.log10(Math.max(pgvCmS, 0.05))
      : 2.89 + 3.16 * Math.log10(pgvCmS);

  const mmi = clamp(0.45 * mmiPga + 0.55 * mmiPgv, 1.0, 10.0);
  const mmiIdx = Math.trunc(clamp(Math.floor(mmi + 0.5), 1, 10)) - 1;

  return {
    hypocentralDistanceKm: rHyp,
    siteAmplificationFactor: siteAmp,
    pgaRockG,
    pgaG,
    pgvCmS,
    mmi,
    mmiRoman: ROMAN_MMI[mmiIdx],
    shakingLabel: SHAKING_LABELS[mmiIdx],
  };
}

export function simulateRupture(input: SeismicScenarioInput): RuptureResult {
  const { areaKm2, m0Nm, m0DynCm, mw } = computeMomentMagnitude(
    input.faultLengthKm,
    input.faultWidthKm,
    input.averageSlipM,
    input.shearModulusGpa
  );
  const radiatedEnergyJ = 10 ** (1.5 * mw + 4.8);
  const tntEquivalentKt = radiatedEnergyJ / 4.184e12;
  const ruptureDurationS = input.faultLengthKm / (0.8 * input.vsKmS);
  const eqRadiusM = Math.sqrt((areaKm2 * 1e6) / Math.PI);
  const stressDropMpa = (7 / 16) * (m0Nm / eqRadiusM ** 3) * 1e-6;

  const site = computeGmpeSite(
    mw,
    input.epicentralDistanceKm,
    input.focalDepthKm,
    input.vs30Ms,
    input.faultType
  );

  const slownessDiff = 1 / input.vsKmS - 1 / input.vpKmS;
  const attenuationProfile: AttenuationPoint[] = ATTENUATION_DISTANCES_KM.map((distKm) => {
    const pt = computeGmpeSite(mw, distKm, input.focalDepthKm, input.vs30Ms, input.faultType);
    return {
      distanceKm: distKm,
      hypocentralDistanceKm: roundTo(pt.hypocentralDistanceKm, 2),
      pgaG: roundTo(pt.pgaG, 4),
      pgaRockG: roundTo(pt.pgaRockG, 4),
      pgvCmS: roundTo(pt.pgvCmS, 2),
      mmi: roundTo(pt.mmi, 2),
      mmiRoman: pt.mmiRoman,
      eewLeadTimeS: roundTo(pt.hypocentralDistanceKm * slownessDiff, 2),
    };
  });

  return {
    eventName: input.eventName,
    faultType: input.faultType,
    ruptureAreaKm2: roundTo(areaKm2, 2),
    seismicMomentNm: Number(m0Nm.toExponential(6)),
    seismicMomentDynCm: Number(m0DynCm.toExponential(6)),
    momentMagnitude: roundTo(mw, 2),
    radiatedEnergyJ: Number(radiatedEnergyJ.toExponential(6)),
    tntEquivalentKt: roundTo(tntEquivalentKt, 1),
    ruptureDurationS: roundTo(ruptureDurationS, 2),
    stressDropMpa: roundTo(stressDropMpa, 2),
    hypocentralDistanceKm: roundTo(site.hypocentralDistanceKm, 2),
    siteAmplificationFactor: roundTo(site.siteAmplificationFactor, 3),
    pgaRockG: roundTo(site.pgaRockG, 4),
    pgaG: roundTo(site.pgaG, 4),
    pgvCmS: roundTo(site.pgvCmS, 2),
    mmi: roundTo(site.mmi, 2),
    mmiRoman: site.mmiRoman,
    shakingLabel: site.shakingLabel,
    soilClassNehrp: classifyNehrpSoil(input.vs30Ms),
    attenuationProfile,
  };
}

function synthesizeSeismogram(
  tP: number,
  tS: number,
  pgaG: number,
  sampleCount = 180
): SeismogramSample[] {
  const totalDuration = clamp(Math.max(tS + 22.0, 36.0), 36.0, 95.0);
  const dt = totalDuration / (sampleCount - 1);
  const pAmp = pgaG * 0.24;
  const sAmp = pgaG;

  const samples: SeismogramSample[] = [];
  for (let idx = 0; idx < sampleCount; idx++) {
    const t = idx * dt;
    const bg =
      0.0025 * pgaG * (Math.sin(2 * Math.PI * 0.7 * t) + 0.5 * Math.cos(2 * Math.PI * 1.9 * t));

    let zVal = bg;
    let nVal = bg * 0.9;
    let eVal = -bg * 0.8;

    if (t >= tP) {
      const tauP = t - tP;
      const envP = (1 - Math.exp(-tauP * 3.5)) * Math.exp(-tauP * 0.24);
      const carrierP =
        0.72 * Math.sin(2 * Math.PI * 3.8 * tauP) +
        0.28 * Math.sin(2 * Math.PI * 6.4 * tauP + 0.7);
      zVal += pAmp * envP * carrierP;
      nVal += 0.42 * pAmp * envP * Math.sin(2 * Math.PI * 3.5 * tauP + 1.1);
      eVal += 0.38 * pAmp * envP * Math.cos(2 * Math.PI * 4.1 * tauP + 0.4);
    }

    if (t >= tS) {
      const tauS = t - tS;
      const envS = (1 - Math.exp(-tauS * 2.4)) * Math.exp(-tauS * 0.145);
      const carrierN =
        0.75 * Math.sin(2 * Math.PI * 1.35 * tauS) +
        0.25 * Math.sin(2 * Math.PI * 2.65 * tauS + 0.9);
      const carrierE =
        0.7 * Math.cos(2 * Math.PI * 1.18 * tauS + 0.35) +
        0.3 * Math.sin(2 * Math.PI * 2.35 * tauS + 1.5);
      const carrierZ = 0.52 * Math.sin(2 * Math.PI * 2.1 * tauS + 0.6);
      nVal += sAmp * envS * carrierN;
      eVal += 0.92 * sAmp * envS * carrierE;
      zVal += 0.48 * sAmp * envS * carrierZ;
    }

    samples.push({
      timeS: roundTo(t, 2),
      zG: roundTo(zVal, 4),
      nG: roundTo(nVal, 4),
      eG: roundTo(eVal, 4),
    });
  }
  return samples;
}

export function computeEarlyWarning(
  input: SeismicScenarioInput,
  momentMagnitude: number
): EarlyWarningResult {
  const site = computeGmpeSite(
    momentMagnitude,
    input.epicentralDistanceKm,
    input.focalDepthKm,
    input.vs30Ms,
    input.faultType
  );
  const rHyp = site.hypocentralDistanceKm;
  const tP = rHyp / input.vpKmS;
  const tS = rHyp / input.vsKmS;
  const tSurf = rHyp / (0.91 * input.vsKmS);
  const slownessDiff = 1 / input.vsKmS - 1 / input.vpKmS;
  const spInterval = rHyp * slownessDiff;
  const netLead = Math.max(0, spInterval - input.detectionLatencyS);
  const blindHyp = input.detectionLatencyS / slownessDiff;
  const blindEpi = Math.sqrt(Math.max(0, blindHyp * blindHyp - input.focalDepthKm ** 2));
  const inBlindZone = netLead <= 0;

  let alertTier: AlertTier = 'MONITORING';
  if (site.mmi >= 6.5) alertTier = 'CRITICAL_SHUTDOWN';
  else if (site.mmi >= 5.0) alertTier = 'STRONG_WARNING';
  else if (site.mmi >= 3.5) alertTier = 'ADVISORY';

  const mitigationActions: MitigationAction[] = MITIGATION_SYSTEMS.map(
    ([systemId, label, requiredLeadS]) => {
      const marginS = roundTo(netLead - requiredLeadS, 2);
      let status: MitigationAction['status'] = 'BLIND_ZONE';
      if (site.mmi < 4.0) status = 'STANDBY';
      else if (marginS >= 0) status = 'TRIGGERED';
      return { systemId, label, requiredLeadS, status, marginS };
    }
  );

  return {
    hypocentralDistanceKm: roundTo(rHyp, 2),
    pArrivalS: roundTo(tP, 2),
    sArrivalS: roundTo(tS, 2),
    surfaceArrivalS: roundTo(tSurf, 2),
    spIntervalS: roundTo(spInterval, 2),
    detectionLatencyS: roundTo(input.detectionLatencyS, 2),
    netWarningLeadS: roundTo(netLead, 2),
    blindZoneRadiusKm: roundTo(blindEpi, 2),
    inBlindZone,
    pgaG: roundTo(site.pgaG, 4),
    pgvCmS: roundTo(site.pgvCmS, 2),
    mmi: roundTo(site.mmi, 2),
    mmiRoman: site.mmiRoman,
    alertTier,
    mitigationActions,
    seismogram: synthesizeSeismogram(tP, tS, site.pgaG),
  };
}

function spectralAccelG(
  periodS: number,
  pgaG: number,
  cornerTcS: number,
  damping: number
): number {
  const bFactor = Math.sqrt(0.1 / (0.05 + damping));
  const sDs = 2.5 * pgaG;
  const t0 = 0.2 * cornerTcS;
  let sa: number;
  if (periodS < t0) {
    sa = pgaG * (1 + 1.5 * (periodS / t0)) * bFactor;
  } else if (periodS <= cornerTcS) {
    sa = sDs * bFactor;
  } else {
    sa = sDs * (cornerTcS / periodS) ** 1.05 * bFactor;
  }
  return Math.max(0.005, sa);
}

function classifyDamageState(peakDriftPct: number): DamageState {
  if (peakDriftPct < 0.5) return 'OPERATIONAL';
  if (peakDriftPct < 1.0) return 'IMMEDIATE_OCCUPANCY';
  if (peakDriftPct < 2.0) return 'LIFE_SAFETY';
  if (peakDriftPct < 3.5) return 'COLLAPSE_PREVENTION';
  return 'STRUCTURAL_FAILURE';
}

export function computeBuildingIsolation(
  input: SeismicScenarioInput,
  pgaG: number,
  momentMagnitude: number
): BuildingIsolationResult {
  const nStories = input.stories;
  const totalHeightM = nStories * input.storyHeightM;
  const totalWeightKn = nStories * input.storyMassTons * GRAVITY_M_S2;

  const tFixed = 0.085 * nStories ** 0.88;
  const tIso = Math.hypot(tFixed, input.isolatorPeriodS);
  const periodShiftRatio = tIso / tFixed;

  const cornerTc =
    0.42 +
    0.3 * Math.max(0, (REF_VS30_M_S - Math.min(input.vs30Ms, REF_VS30_M_S)) / 600) +
    0.06 * Math.max(0, momentMagnitude - 6.0);

  const saFixed = spectralAccelG(tFixed, pgaG, cornerTc, 0.05);
  const saIso = spectralAccelG(tIso, pgaG, cornerTc, input.isolatorDampingRatio);
  const isoSuperSa = saIso + 0.114 * saFixed;

  const fixedBaseShearKn = 0.85 * saFixed * totalWeightKn;
  const isolatedBaseShearKn = 0.85 * isoSuperSa * totalWeightKn;
  const baseShearReductionPct = (1 - isolatedBaseShearKn / fixedBaseShearKn) * 100;

  const sdFixedM = saFixed * GRAVITY_M_S2 * (tFixed / (2 * Math.PI)) ** 2;
  const roofDispFixedM = 1.28 * 3.6 * sdFixedM;

  const bearingDispM = saIso * GRAVITY_M_S2 * (input.isolatorPeriodS / (2 * Math.PI)) ** 2;
  const superstructureRatio = isoSuperSa / saFixed;
  const roofSuperIsoM = roofDispFixedM * superstructureRatio;

  const storyProfiles: StoryResponse[] = [];
  let prevFixedM = 0;
  let prevIsoSuperM = 0;
  let fixedPeakDriftPct = 0;
  let isolatedPeakDriftPct = 0;
  let fixedPeakRoofAccelG = 0;
  let isolatedPeakRoofAccelG = 0;

  for (let story = 1; story <= nStories; story++) {
    const normH = story / nStories;
    const phi = Math.sin(0.5 * Math.PI * normH);
    const dispFixedM = roofDispFixedM * phi;
    const dispIsoSuperM = roofSuperIsoM * phi;
    const dispIsoTotalM = bearingDispM + dispIsoSuperM;

    const driftFixedPct = ((dispFixedM - prevFixedM) / input.storyHeightM) * 100;
    const driftIsoPct = ((dispIsoSuperM - prevIsoSuperM) / input.storyHeightM) * 100;

    const fixedAccel = pgaG * (1 + 1.85 * normH) * (saFixed / Math.max(pgaG, 0.01)) * 0.48;
    const isoAccel = isoSuperSa * (1 + 0.18 * normH);

    fixedPeakDriftPct = Math.max(fixedPeakDriftPct, driftFixedPct);
    isolatedPeakDriftPct = Math.max(isolatedPeakDriftPct, driftIsoPct);
    fixedPeakRoofAccelG = Math.max(fixedPeakRoofAccelG, fixedAccel);
    isolatedPeakRoofAccelG = Math.max(isolatedPeakRoofAccelG, isoAccel);

    storyProfiles.push({
      story,
      elevationM: roundTo(story * input.storyHeightM, 2),
      fixedDisplacementCm: roundTo(dispFixedM * 100, 2),
      isolatedDisplacementCm: roundTo(dispIsoTotalM * 100, 2),
      fixedDriftPct: roundTo(driftFixedPct, 3),
      isolatedDriftPct: roundTo(driftIsoPct, 3),
      fixedFloorAccelG: roundTo(fixedAccel, 3),
      isolatedFloorAccelG: roundTo(isoAccel, 3),
    });

    prevFixedM = dispFixedM;
    prevIsoSuperM = dispIsoSuperM;
  }

  const driftReductionPct = (1 - isolatedPeakDriftPct / Math.max(fixedPeakDriftPct, 1e-6)) * 100;
  const accelReductionPct =
    (1 - isolatedPeakRoofAccelG / Math.max(fixedPeakRoofAccelG, 1e-6)) * 100;
  const isolatorDispCm = bearingDispM * 100;
  const moatClearanceCm = isolatorDispCm * 1.25;

  const responseSpectrum: SpectrumPoint[] = [];
  for (let step = 1; step <= 40; step++) {
    const period = step * 0.1;
    responseSpectrum.push({
      periodS: roundTo(period, 2),
      saFixedDampingG: roundTo(spectralAccelG(period, pgaG, cornerTc, 0.05), 4),
      saIsolatedDampingG: roundTo(
        spectralAccelG(period, pgaG, cornerTc, input.isolatorDampingRatio),
        4
      ),
    });
  }

  return {
    stories: nStories,
    totalHeightM: roundTo(totalHeightM, 2),
    fixedPeriodS: roundTo(tFixed, 3),
    isolatedPeriodS: roundTo(tIso, 3),
    periodShiftRatio: roundTo(periodShiftRatio, 2),
    cornerPeriodTcS: roundTo(cornerTc, 3),
    saFixedG: roundTo(saFixed, 4),
    saIsolatedG: roundTo(saIso, 4),
    fixedBaseShearKn: roundTo(fixedBaseShearKn, 1),
    isolatedBaseShearKn: roundTo(isolatedBaseShearKn, 1),
    baseShearReductionPct: roundTo(baseShearReductionPct, 1),
    fixedPeakDriftPct: roundTo(fixedPeakDriftPct, 3),
    isolatedPeakDriftPct: roundTo(isolatedPeakDriftPct, 3),
    driftReductionPct: roundTo(driftReductionPct, 1),
    fixedPeakRoofAccelG: roundTo(fixedPeakRoofAccelG, 3),
    isolatedPeakRoofAccelG: roundTo(isolatedPeakRoofAccelG, 3),
    accelReductionPct: roundTo(accelReductionPct, 1),
    isolatorDisplacementCm: roundTo(isolatorDispCm, 2),
    moatClearanceRequiredCm: roundTo(moatClearanceCm, 2),
    fixedDamageState: classifyDamageState(fixedPeakDriftPct),
    isolatedDamageState: classifyDamageState(isolatedPeakDriftPct),
    storyProfiles,
    responseSpectrum,
  };
}

export function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function circleRingCoords(lat: number, lon: number, radiusKm: number, segments = 24): number[][] {
  const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  const dLat = radiusKm / 111.32;
  const dLon = radiusKm / (111.32 * cosLat);
  const coords: number[][] = [];
  for (let idx = 0; idx <= segments; idx++) {
    const theta = (2 * Math.PI * idx) / segments;
    coords.push([
      roundTo(lon + dLon * Math.cos(theta), 5),
      roundTo(lat + dLat * Math.sin(theta), 5),
    ]);
  }
  return coords;
}

/** Pure deterministic synchronous SHA-256 for browser & Node parity without external libs. */
export function sha256Hex(message: string): string {
  const utf8 = new TextEncoder().encode(message);
  const bitLen = utf8.length * 8;
  const paddedLen = Math.ceil((utf8.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(utf8);
  buf[utf8.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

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

export function exportQuakeMLAndShakeMap(
  input: SeismicScenarioInput,
  rupture: RuptureResult,
  eew: EarlyWarningResult,
  isolation: BuildingIsolationResult
): QuakeMLExportResult {
  const [strike, dip, rake] = FAULT_FOCAL_MECHANISM[input.faultType];
  const slug =
    input.eventName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'event';
  const eventId = `smi:quakeseismic.twin/event/${slug}-mw${rupture.momentMagnitude.toFixed(2)}`;

  const quakemlXml = `<?xml version="1.0" encoding="UTF-8"?>
<q:quakeml xmlns:q="http://quakeml.org/xmlns/quakeml/1.2" xmlns="http://quakeml.org/xmlns/bed/1.2">
  <eventParameters publicID="smi:quakeseismic.twin/catalog/v3">
    <event publicID="${escapeXml(eventId)}">
      <type>earthquake</type>
      <description>
        <type>earthquake name</type>
        <text>${escapeXml(input.eventName)}</text>
      </description>
      <origin publicID="${escapeXml(eventId)}/origin">
        <time><value>${escapeXml(input.originTimeUtc)}</value></time>
        <latitude><value>${input.latitude.toFixed(5)}</value></latitude>
        <longitude><value>${input.longitude.toFixed(5)}</value></longitude>
        <depth><value>${(input.focalDepthKm * 1000).toFixed(1)}</value></depth>
        <arrival publicID="${escapeXml(eventId)}/arrival/P">
          <phase>P</phase>
          <timeResidual>${eew.pArrivalS.toFixed(2)}</timeResidual>
        </arrival>
        <arrival publicID="${escapeXml(eventId)}/arrival/S">
          <phase>S</phase>
          <timeResidual>${eew.sArrivalS.toFixed(2)}</timeResidual>
        </arrival>
      </origin>
      <magnitude publicID="${escapeXml(eventId)}/magnitude/Mw">
        <mag><value>${rupture.momentMagnitude.toFixed(2)}</value></mag>
        <type>Mw</type>
      </magnitude>
      <focalMechanism publicID="${escapeXml(eventId)}/mechanism">
        <nodalPlanes>
          <nodalPlane1>
            <strike><value>${strike.toFixed(1)}</value></strike>
            <dip><value>${dip.toFixed(1)}</value></dip>
            <rake><value>${rake.toFixed(1)}</value></rake>
          </nodalPlane1>
        </nodalPlanes>
        <momentTensor publicID="${escapeXml(eventId)}/momentTensor">
          <scalarMoment><value>${rupture.seismicMomentNm.toExponential(6)}</value></scalarMoment>
        </momentTensor>
      </focalMechanism>
      <amplitude publicID="${escapeXml(eventId)}/amplitude/PGA">
        <genericAmplitude><value>${rupture.pgaG.toFixed(4)}</value></genericAmplitude>
        <type>PGA</type>
        <unit>g</unit>
      </amplitude>
      <amplitude publicID="${escapeXml(eventId)}/amplitude/PGV">
        <genericAmplitude><value>${rupture.pgvCmS.toFixed(2)}</value></genericAmplitude>
        <type>PGV</type>
        <unit>cm/s</unit>
      </amplitude>
    </event>
  </eventParameters>
</q:quakeml>`;

  const cosLat = Math.max(0.15, Math.cos((input.latitude * Math.PI) / 180));
  const halfLenDeg = (input.faultLengthKm * 0.5) / 111.32;
  const strikeRad = (strike * Math.PI) / 180;
  const fDx = (halfLenDeg * Math.sin(strikeRad)) / cosLat;
  const fDy = halfLenDeg * Math.cos(strikeRad);

  const stationLon = roundTo(input.longitude + input.epicentralDistanceKm / (111.32 * cosLat), 5);
  const stationLat = roundTo(input.latitude, 5);

  const features: QuakeMLExportResult['geojsonShakeMap']['features'] = [
    {
      type: 'Feature',
      id: 'epicenter',
      geometry: {
        type: 'Point',
        coordinates: [roundTo(input.longitude, 5), roundTo(input.latitude, 5)],
      },
      properties: {
        role: 'epicenter',
        event_name: input.eventName,
        origin_time_utc: input.originTimeUtc,
        moment_magnitude: rupture.momentMagnitude,
        seismic_moment_nm: rupture.seismicMomentNm,
        focal_depth_km: input.focalDepthKm,
        fault_type: input.faultType,
      },
    },
    {
      type: 'Feature',
      id: 'fault-rupture-trace',
      geometry: {
        type: 'LineString',
        coordinates: [
          [roundTo(input.longitude - fDx, 5), roundTo(input.latitude - fDy, 5)],
          [roundTo(input.longitude + fDx, 5), roundTo(input.latitude + fDy, 5)],
        ],
      },
      properties: {
        role: 'fault_trace',
        fault_length_km: input.faultLengthKm,
        fault_width_km: input.faultWidthKm,
        average_slip_m: input.averageSlipM,
        strike_deg: strike,
        dip_deg: dip,
        rake_deg: rake,
      },
    },
    {
      type: 'Feature',
      id: 'observation-station',
      geometry: {
        type: 'Point',
        coordinates: [stationLon, stationLat],
      },
      properties: {
        role: 'station',
        epicentral_distance_km: input.epicentralDistanceKm,
        vs30_m_s: input.vs30Ms,
        pga_g: rupture.pgaG,
        pgv_cm_s: rupture.pgvCmS,
        mmi: rupture.mmi,
        mmi_roman: rupture.mmiRoman,
        eew_net_lead_s: eew.netWarningLeadS,
        alert_tier: eew.alertTier,
        fixed_peak_drift_pct: isolation.fixedPeakDriftPct,
        isolated_peak_drift_pct: isolation.isolatedPeakDriftPct,
        drift_reduction_pct: isolation.driftReductionPct,
      },
    },
  ];

  const contourRadii = new Set([10, 20, 40, 80, 150]);
  for (const pt of rupture.attenuationProfile) {
    if (contourRadii.has(pt.distanceKm)) {
      features.push({
        type: 'Feature',
        id: `isoseismal-${pt.distanceKm}km`,
        geometry: {
          type: 'Polygon',
          coordinates: [circleRingCoords(input.latitude, input.longitude, pt.distanceKm)],
        },
        properties: {
          role: 'shakemap_contour',
          radius_km: pt.distanceKm,
          pga_g: pt.pgaG,
          pgv_cm_s: pt.pgvCmS,
          mmi: pt.mmi,
          mmi_roman: pt.mmiRoman,
          eew_lead_time_s: pt.eewLeadTimeS,
        },
      });
    }
  }

  const geojsonShakeMap: QuakeMLExportResult['geojsonShakeMap'] = {
    type: 'FeatureCollection',
    name: `QuakeSeismic_ShakeMap_${slug}`,
    metadata: {
      generated_by: 'QuakeSeismic Twin v3.0',
      standard: 'RFC 7946 / USGS ShakeMap Compatible',
      event_id: eventId,
      moment_magnitude: rupture.momentMagnitude,
    },
    features,
  };

  const digest = sha256Hex(JSON.stringify({ quakeml: quakemlXml, geojson: geojsonShakeMap }));
  const quakemlSha256 = sha256Hex(quakemlXml);
  return {
    eventId,
    momentMagnitude: rupture.momentMagnitude,
    mmiRoman: rupture.mmiRoman,
    pgaG: rupture.pgaG,
    sha256Digest: digest,
    quakemlSha256,
    quakemlXml,
    geojsonShakeMap,
  };
}
