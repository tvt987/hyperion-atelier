/**
 * Exact 1:1 TypeScript Physics Twin matching services/tokamak-physics-python/app/physics.py
 *
 * Implements:
 * - Bosch-Hale (1992) D-T fusion reactivity <sigma*v>(T)
 * - Lawson triple product n * T * tau_E (keV * s / m^3) with Bremsstrahlung loss
 * - IPB98(y,2) H-mode energy confinement scaling
 * - 20-shell profile-integrated fusion power P_fus (MW), alpha power & energy gain Q
 * - Shaped safety factor q95, Greenwald limit n_G, Troyon beta_N, Eich divertor heat flux
 * - Miller equilibrium D-shaped poloidal flux contours with lower single-null X-point
 * - AI saddle-coil feed-forward + MGI/SPI MHD disruption mitigation & 0..50 ms quench timeline
 * - ITER IMAS IDS 3.41.0 discharge JSON + deterministic SHA-256 checksum (bit-identical to Python)
 */

export type ReactorPresetId =
  | "ITER_Q10"
  | "SPARC_HF"
  | "JET_DTE2"
  | "DEMO_IGNITION"
  | "ITER_MHD_FAULT";

export type MitigationMode =
  | "NONE"
  | "MAGNETIC_FEEDBACK"
  | "MGI_SHATTERED_PELLET"
  | "HYBRID_AI_MGI";

export type IgnitionRegime =
  | "SUB_BREAKEVEN"
  | "BREAKEVEN"
  | "HIGH_GAIN"
  | "BURNING_PLASMA"
  | "IGNITION";

export type MhdStabilityStatus =
  | "STABLE"
  | "MARGINAL"
  | "WARNING"
  | "DISRUPTION_IMMINENT";

export type VesselVerdict =
  | "PROTECTED"
  | "ELEVATED_STRESS"
  | "THERMAL_QUENCH_HAZARD";

export interface PlasmaSimulationParams {
  preset?: ReactorPresetId | null;
  majorRadiusM: number;
  minorRadiusM: number;
  elongation: number;
  triangularity: number;
  toroidalFieldT: number;
  plasmaCurrentMa: number;
  electronDensity1e20: number;
  coreTempKev: number;
  auxHeatingMw: number;
  h98Factor: number;
  zEff: number;
  mitigationMode: MitigationMode;
  kinkPerturbation: number;
}

export interface RadialProfilePoint {
  rho: number;
  density1e20: number;
  tempKev: number;
  fusionPowerDensityMwM3: number;
  pressureKpa: number;
}

export interface FluxSurfaceContour {
  rho: number;
  points: Array<[number, number]>;
}

export interface PlasmaSimulationResult {
  reactorLabel: string;
  plasmaVolumeM3: number;
  inverseAspectRatio: number;
  boschHaleReactivityM3S: number;
  fusionPowerMw: number;
  alphaPowerMw: number;
  bremsstrahlungMw: number;
  netLossPowerMw: number;
  energyGainQ: number;
  ignitionRegime: IgnitionRegime;
  tauEIpb98S: number;
  storedThermalEnergyMj: number;
  lawsonTripleProductKevSM3: number;
  lawsonIgnitionThresholdKevSM3: number;
  lawsonMarginRatio: number;
  safetyFactorQ95: number;
  greenwaldLimit1e20: number;
  greenwaldFraction: number;
  toroidalBetaPct: number;
  normalizedBetaN: number;
  troyonLimitBetaN: number;
  divertorHeatLoadMwM2: number;
  divertorLimitMwM2: number;
  disruptionRiskScore: number;
  mhdStabilityStatus: MhdStabilityStatus;
  kinkWobbleAmplitude: number;
  radialProfile: RadialProfilePoint[];
  fluxContours: FluxSurfaceContour[];
}

export interface LawsonSweepPoint {
  tempKev: number;
  reactivityM3S: number;
  q1BreakevenTripleProduct: number;
  q10BurningTripleProduct: number;
  ignitionTripleProduct: number;
}

export interface ReactorBenchmarkMarker {
  id: ReactorPresetId;
  name: string;
  tempKev: number;
  tripleProductKevSM3: number;
  energyGainQ: number;
  fusionPowerMw: number;
}

export interface LawsonSweepResult {
  zEff: number;
  optimalIgnitionTempKev: number;
  minIgnitionTripleProduct: number;
  curve: LawsonSweepPoint[];
  benchmarks: ReactorBenchmarkMarker[];
}

export interface DisruptionMitigationParams {
  plasma: PlasmaSimulationParams;
  mgiNeonKpaM3: number;
  saddleCoilCurrentKa: number;
  responseLatencyMs: number;
}

export interface QuenchTimelinePoint {
  timeMs: number;
  unmitigatedHeatMwM2: number;
  mitigatedHeatMwM2: number;
  unmitigatedKinkMm: number;
  mitigatedKinkMm: number;
  radiatedFraction: number;
}

export interface DisruptionMitigationResult {
  mitigationMode: MitigationMode;
  baselineRiskScore: number;
  mitigatedRiskScore: number;
  riskReductionPct: number;
  baselineKinkWobble: number;
  mitigatedKinkWobble: number;
  kinkSuppressionPct: number;
  baselineDivertorHeatMwM2: number;
  mitigatedDivertorHeatMwM2: number;
  radiatedEnergyFraction: number;
  unmitigatedRunawayCurrentMa: number;
  mitigatedRunawayCurrentMa: number;
  runawaySuppressionPct: number;
  unmitigatedHaloForceMn: number;
  mitigatedHaloForceMn: number;
  effectiveTroyonLimit: number;
  vesselIntegrityVerdict: VesselVerdict;
  timeline: QuenchTimelinePoint[];
}

export interface ImasExportResult {
  imasVersion: string;
  shotNumber: number;
  runId: number;
  dischargeSha256: string;
  idsPayload: Record<string, unknown>;
}

// Physical constants (identical to Python backend)
const KB_KEV_J = 1.602176634e-16;
const E_FUS_DT_J = 17.59e6 * 1.602176634e-19;
const E_ALPHA_DT_J = 3.52e6 * 1.602176634e-19;
const C_BREM_SI = 5.35e-37;
const MU_0 = 4.0 * Math.PI * 1e-7;
const DT_ISOTOPE_MASS_AMU = 2.5;
export const DIVERTOR_TUNGSTEN_LIMIT_MW_M2 = 10.0;

// Bosch-Hale (1992) D(t,n)4He coefficients
const BH_BG = 34.3827;
const BH_MRC2 = 1124656.0;
const BH_C1 = 1.17302e-9;
const BH_C2 = 1.51361e-2;
const BH_C3 = 7.51886e-2;
const BH_C4 = 4.60643e-3;
const BH_C5 = 1.35e-2;
const BH_C6 = -1.0675e-4;
const BH_C7 = 1.366e-5;

const ALPHA_N = 0.25;
const ALPHA_T = 1.45;
const RADIAL_SHELLS = 20;

export interface ReactorPresetDefinition {
  id: ReactorPresetId;
  shortName: string;
  label: string;
  params: PlasmaSimulationParams;
}

export const REACTOR_PRESETS: Record<ReactorPresetId, ReactorPresetDefinition> = {
  ITER_Q10: {
    id: "ITER_Q10",
    shortName: "ITER Q=10",
    label: "ITER Q=10 Baseline (Cadarache)",
    params: {
      preset: "ITER_Q10",
      majorRadiusM: 6.2,
      minorRadiusM: 2.0,
      elongation: 1.7,
      triangularity: 0.33,
      toroidalFieldT: 5.3,
      plasmaCurrentMa: 15.0,
      electronDensity1e20: 1.01,
      coreTempKev: 18.2,
      auxHeatingMw: 50.0,
      h98Factor: 1.0,
      zEff: 1.65,
      mitigationMode: "HYBRID_AI_MGI",
      kinkPerturbation: 0.14,
    },
  },
  SPARC_HF: {
    id: "SPARC_HF",
    shortName: "SPARC 12.2T",
    label: "SPARC High-Field HTS (12.2 T)",
    params: {
      preset: "SPARC_HF",
      majorRadiusM: 1.85,
      minorRadiusM: 0.57,
      elongation: 1.97,
      triangularity: 0.54,
      toroidalFieldT: 12.2,
      plasmaCurrentMa: 8.7,
      electronDensity1e20: 3.1,
      coreTempKev: 17.5,
      auxHeatingMw: 11.1,
      h98Factor: 1.0,
      zEff: 1.5,
      mitigationMode: "MAGNETIC_FEEDBACK",
      kinkPerturbation: 0.12,
    },
  },
  JET_DTE2: {
    id: "JET_DTE2",
    shortName: "JET DTE2",
    label: "JET DTE2 Record Shot (Culham)",
    params: {
      preset: "JET_DTE2",
      majorRadiusM: 2.96,
      minorRadiusM: 0.96,
      elongation: 1.68,
      triangularity: 0.28,
      toroidalFieldT: 3.45,
      plasmaCurrentMa: 3.5,
      electronDensity1e20: 0.72,
      coreTempKev: 12.0,
      auxHeatingMw: 31.0,
      h98Factor: 0.95,
      zEff: 1.8,
      mitigationMode: "MAGNETIC_FEEDBACK",
      kinkPerturbation: 0.1,
    },
  },
  DEMO_IGNITION: {
    id: "DEMO_IGNITION",
    shortName: "EU-DEMO",
    label: "EU-DEMO Burning Reactor (Q>25)",
    params: {
      preset: "DEMO_IGNITION",
      majorRadiusM: 9.0,
      minorRadiusM: 2.9,
      elongation: 1.65,
      triangularity: 0.33,
      toroidalFieldT: 5.9,
      plasmaCurrentMa: 19.6,
      electronDensity1e20: 0.68,
      coreTempKev: 25.5,
      auxHeatingMw: 50.0,
      h98Factor: 1.1,
      zEff: 1.65,
      mitigationMode: "HYBRID_AI_MGI",
      kinkPerturbation: 0.15,
    },
  },
  ITER_MHD_FAULT: {
    id: "ITER_MHD_FAULT",
    shortName: "MHD FAULT",
    label: "ITER Kink & Greenwald Disruption Fault",
    params: {
      preset: "ITER_MHD_FAULT",
      majorRadiusM: 6.2,
      minorRadiusM: 2.0,
      elongation: 1.7,
      triangularity: 0.33,
      toroidalFieldT: 4.05,
      plasmaCurrentMa: 16.5,
      electronDensity1e20: 1.42,
      coreTempKev: 23.0,
      auxHeatingMw: 75.0,
      h98Factor: 0.92,
      zEff: 1.95,
      mitigationMode: "NONE",
      kinkPerturbation: 0.85,
    },
  },
};

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((val + Number.EPSILON) * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

function roundSci(val: number, digits: number): number {
  return Number(val.toExponential(digits));
}

export function boschHaleDtReactivity(tempKev: number): number {
  const t = Math.max(0.2, Math.min(100.0, tempKev));
  const numer = t * (BH_C2 + t * (BH_C4 + t * BH_C6));
  const denom = 1.0 + t * (BH_C3 + t * (BH_C5 + t * BH_C7));
  const theta = t / (1.0 - numer / denom);
  const xi = Math.pow((BH_BG * BH_BG) / (4.0 * theta), 1.0 / 3.0);
  const svCm3S =
    BH_C1 * theta * Math.sqrt(xi / (BH_MRC2 * t * t * t)) * Math.exp(-3.0 * xi);
  return svCm3S * 1e-6;
}

export function lawsonTripleProductForQ(
  tempKev: number,
  targetQ: number | null,
  zEff = 1.65
): number {
  const t = Math.max(1.0, Math.min(100.0, tempKev));
  const sv = boschHaleDtReactivity(t);
  const qFactor = targetQ === null ? 1.0 : 1.0 + 5.0 / Math.max(0.05, targetQ);
  const netHeating =
    E_ALPHA_DT_J * qFactor * sv - 4.0 * C_BREM_SI * zEff * Math.sqrt(t);
  if (netHeating <= 1e-42) {
    return 1.0e24;
  }
  const triple = (12.0 * KB_KEV_J * t * t) / netHeating;
  return Math.min(1.0e24, Math.max(1.0e18, triple));
}

export function computeSafetyFactorQ95(
  majorRadiusM: number,
  minorRadiusM: number,
  elongation: number,
  triangularity: number,
  toroidalFieldT: number,
  plasmaCurrentMa: number
): number {
  const eps = Math.min(0.65, minorRadiusM / majorRadiusM);
  const qCyl =
    (5.0 * minorRadiusM * minorRadiusM * toroidalFieldT) /
    (majorRadiusM * plasmaCurrentMa);
  const shaping =
    0.5 *
    (1.0 +
      elongation *
        elongation *
        (1.0 +
          2.0 * triangularity * triangularity -
          1.2 * triangularity * triangularity * triangularity));
  const toroidicity = (1.17 - 0.65 * eps) / Math.pow(1.0 - eps * eps, 2);
  return qCyl * shaping * toroidicity;
}

export function computeGreenwaldLimit(
  plasmaCurrentMa: number,
  minorRadiusM: number
): number {
  return plasmaCurrentMa / (Math.PI * minorRadiusM * minorRadiusM);
}

export function computeIpb98TauE(
  plasmaCurrentMa: number,
  toroidalFieldT: number,
  electronDensity1e20: number,
  netLossPowerMw: number,
  majorRadiusM: number,
  minorRadiusM: number,
  elongation: number,
  h98Factor: number
): number {
  const n19 = electronDensity1e20 * 10.0;
  const eps = minorRadiusM / majorRadiusM;
  const pLoss = Math.max(0.5, netLossPowerMw);
  return (
    h98Factor *
    0.0562 *
    Math.pow(plasmaCurrentMa, 0.93) *
    Math.pow(toroidalFieldT, 0.15) *
    Math.pow(n19, 0.41) *
    Math.pow(pLoss, -0.69) *
    Math.pow(majorRadiusM, 1.97) *
    Math.pow(elongation, 0.78) *
    Math.pow(eps, 0.58) *
    Math.pow(DT_ISOTOPE_MASS_AMU, 0.19)
  );
}

export function generateMillerFluxContours(
  majorRadiusM: number,
  minorRadiusM: number,
  elongation: number,
  triangularity: number
): FluxSurfaceContour[] {
  const rhos = [0.2, 0.4, 0.6, 0.8, 1.0];
  const shafranovShift = 0.08 * minorRadiusM;
  const nTheta = 48;
  return rhos.map((rho) => {
    const rMinor = rho * minorRadiusM;
    const shift = shafranovShift * (1.0 - rho * rho);
    const deltaRho = triangularity * rho;
    const kappaRho = 1.0 + (elongation - 1.0) * (0.45 + 0.55 * rho);
    const points: Array<[number, number]> = [];
    for (let idx = 0; idx <= nTheta; idx++) {
      const theta = (2.0 * Math.PI * idx) / nTheta;
      const sinT = Math.sin(theta);
      let rVal =
        majorRadiusM +
        shift +
        rMinor * Math.cos(theta + Math.asin(Math.min(0.95, deltaRho)) * sinT);
      let zVal = kappaRho * rMinor * sinT;
      if (rho >= 0.999 && sinT < -0.65) {
        const pull = Math.pow((-sinT - 0.65) / 0.35, 1.6);
        zVal -= 0.18 * minorRadiusM * pull;
        rVal -= 0.12 * minorRadiusM * triangularity * pull;
      }
      points.push([roundTo(rVal, 4), roundTo(zVal, 4)]);
    }
    return { rho, points };
  });
}

interface MhdChannels {
  troyonLimit: number;
  baselineRisk: number;
  mitigatedRisk: number;
  baselineWobble: number;
  mitigatedWobble: number;
  kinkDamping: number;
  radDivBoost: number;
}

function computeMhdChannels(
  q95: number,
  greenwaldFraction: number,
  normalizedBetaN: number,
  kinkPerturbation: number,
  mitigationMode: MitigationMode,
  saddleCoilKa = 45.0,
  mgiNeonKpaM3 = 4.5
): MhdChannels {
  const coilGain = Math.min(1.0, saddleCoilKa / 50.0);
  const mgiGain = Math.min(1.0, mgiNeonKpaM3 / 5.0);

  let troyonLimit = 2.8;
  let kinkDamping = 0.0;
  let radDivBoost = 0.0;

  if (mitigationMode === "MAGNETIC_FEEDBACK") {
    troyonLimit = 2.8 + 0.7 * coilGain;
    kinkDamping = 0.78 * coilGain;
    radDivBoost = 0.25;
  } else if (mitigationMode === "MGI_SHATTERED_PELLET") {
    troyonLimit = 2.95;
    kinkDamping = 0.42 * mgiGain;
    radDivBoost = 0.84 * mgiGain;
  } else if (mitigationMode === "HYBRID_AI_MGI") {
    troyonLimit = 2.8 + 0.75 * coilGain;
    kinkDamping = Math.min(0.9, 0.82 * coilGain + 0.1 * mgiGain);
    radDivBoost = Math.min(0.88, 0.72 * mgiGain + 0.16 * coilGain);
  }

  let qRisk = 0.0;
  if (q95 < 2.8) {
    qRisk = Math.min(50.0, ((2.8 - q95) / 0.8) * 38.0 + (q95 < 2.0 ? 18.0 : 0.0));
  }

  let gwRisk = 0.0;
  if (greenwaldFraction > 0.78) {
    gwRisk = Math.min(
      45.0,
      ((greenwaldFraction - 0.78) / 0.28) * 38.0 +
        (greenwaldFraction >= 1.0 ? 14.0 : 0.0)
    );
  }

  let betaRiskRaw = 0.0;
  if (normalizedBetaN > 2.3) {
    betaRiskRaw = Math.min(40.0, ((normalizedBetaN - 2.3) / 1.0) * 34.0);
  }

  const seedRisk = kinkPerturbation * 26.0;
  const baselineRisk = Math.min(
    100.0,
    Math.max(2.0, qRisk + gwRisk + betaRiskRaw + seedRisk)
  );

  const baselineWobble = Math.min(
    1.0,
    Math.max(
      0.03,
      0.04 +
        0.45 * kinkPerturbation +
        0.28 * Math.max(0.0, (2.6 - q95) / 0.8) +
        0.24 * Math.max(0.0, greenwaldFraction - 0.85) +
        0.2 * Math.max(0.0, normalizedBetaN - 2.6)
    )
  );

  let betaRiskMit = 0.0;
  if (normalizedBetaN > troyonLimit - 0.5) {
    betaRiskMit = Math.min(
      35.0,
      ((normalizedBetaN - (troyonLimit - 0.5)) / 1.0) * 28.0
    );
  }

  let mitigatedRisk = baselineRisk;
  let mitigatedWobble = baselineWobble;
  if (mitigationMode !== "NONE") {
    mitigatedWobble = Math.max(0.02, baselineWobble * (1.0 - kinkDamping));
    const reducedCore =
      qRisk * (1.0 - 0.72 * kinkDamping) +
      gwRisk * (1.0 - 0.68 * Math.max(kinkDamping, radDivBoost)) +
      betaRiskMit * (1.0 - 0.45 * kinkDamping) +
      seedRisk * (1.0 - kinkDamping);
    mitigatedRisk = Math.min(
      100.0,
      Math.max(2.0, reducedCore * (1.0 - 0.38 * radDivBoost))
    );
  }

  return {
    troyonLimit,
    baselineRisk,
    mitigatedRisk,
    baselineWobble,
    mitigatedWobble,
    kinkDamping,
    radDivBoost,
  };
}

export function simulatePlasma(
  params: PlasmaSimulationParams
): PlasmaSimulationResult {
  const label =
    params.preset && REACTOR_PRESETS[params.preset]
      ? REACTOR_PRESETS[params.preset].label
      : "Custom Tokamak Discharge";

  const r0 = params.majorRadiusM;
  const a = Math.min(params.minorRadiusM, r0 * 0.55);
  const kappa = params.elongation;
  const delta = params.triangularity;
  const bt = params.toroidalFieldT;
  const ip = params.plasmaCurrentMa;
  const n20 = params.electronDensity1e20;
  const t0 = params.coreTempKev;
  const pAux = params.auxHeatingMw;
  const h98 = params.h98Factor;
  const zEff = params.zEff;

  const eps = a / r0;
  const volumeM3 = 2.0 * Math.PI * Math.PI * r0 * a * a * kappa;

  const fDt = Math.max(0.45, 1.0 - 0.25 * (zEff - 1.0));
  const nPeakM3 = n20 * 1e20 * (1.0 + ALPHA_N);

  let pFusW = 0.0;
  let pBremW = 0.0;
  let wKineticJ = 0.0;
  const radialProfile: RadialProfilePoint[] = [];

  const drho = 1.0 / RADIAL_SHELLS;
  for (let idx = 0; idx < RADIAL_SHELLS; idx++) {
    const rho = (idx + 0.5) * drho;
    const oneMinusR2 = Math.max(1e-6, 1.0 - rho * rho);
    const nE = nPeakM3 * Math.pow(oneMinusR2, ALPHA_N);
    const tKev = Math.max(0.25, t0 * Math.pow(oneMinusR2, ALPHA_T));

    const nD = 0.5 * fDt * nE;
    const nT = 0.5 * fDt * nE;
    const sv = boschHaleDtReactivity(tKev);

    const pFusDensWM3 = nD * nT * sv * E_FUS_DT_J;
    const pBremDensWM3 = C_BREM_SI * zEff * nE * nE * Math.sqrt(tKev);
    const pressurePa = 1.9 * nE * KB_KEV_J * tKev;

    const shellWeight = 2.0 * rho * drho;
    pFusW += volumeM3 * shellWeight * pFusDensWM3;
    pBremW += volumeM3 * shellWeight * pBremDensWM3;
    wKineticJ += volumeM3 * shellWeight * (1.5 * pressurePa);

    if (idx % 2 === 0 || idx === RADIAL_SHELLS - 1) {
      radialProfile.push({
        rho: roundTo(rho, 3),
        density1e20: roundTo(nE / 1e20, 4),
        tempKev: roundTo(tKev, 3),
        fusionPowerDensityMwM3: roundTo(pFusDensWM3 / 1e6, 4),
        pressureKpa: roundTo(pressurePa / 1e3, 2),
      });
    }
  }

  const pFusMw = pFusW / 1e6;
  const pAlphaMw = pFusMw * (E_ALPHA_DT_J / E_FUS_DT_J);
  const pBremMw = pBremW / 1e6;
  const pLossMw = Math.max(0.5, pAux + pAlphaMw - pBremMw);

  const tauES = computeIpb98TauE(ip, bt, n20, pLossMw, r0, a, kappa, h98);
  const storedEnergyMj = Math.max(wKineticJ / 1e6, tauES * pLossMw);

  const energyGainQ = pFusMw / pAux;
  let ignitionRegime: IgnitionRegime = "SUB_BREAKEVEN";
  if (energyGainQ >= 25.0) {
    ignitionRegime = "IGNITION";
  } else if (energyGainQ >= 10.0) {
    ignitionRegime = "BURNING_PLASMA";
  } else if (energyGainQ >= 5.0) {
    ignitionRegime = "HIGH_GAIN";
  } else if (energyGainQ >= 1.0) {
    ignitionRegime = "BREAKEVEN";
  }

  const tripleProduct = nPeakM3 * t0 * tauES;
  const ignThreshold = lawsonTripleProductForQ(t0, null, zEff);
  const lawsonMarginRatio = tripleProduct / ignThreshold;

  const q95 = computeSafetyFactorQ95(r0, a, kappa, delta, bt, ip);
  const nGreenwald = computeGreenwaldLimit(ip, a);
  const fGreenwald = n20 / nGreenwald;

  const avgPressurePa = (2.0 * (storedEnergyMj * 1e6)) / (3.0 * volumeM3);
  const magPressurePa = (bt * bt) / (2.0 * MU_0);
  const betaTPct = 100.0 * (avgPressurePa / magPressurePa);
  const betaN = betaTPct * ((a * bt) / ip);

  const mhd = computeMhdChannels(
    q95,
    fGreenwald,
    betaN,
    params.kinkPerturbation,
    params.mitigationMode
  );

  const bPol =
    (MU_0 * ip * 1e6) /
    (2.0 * Math.PI * a * Math.sqrt(0.5 * (1.0 + kappa * kappa)));
  const lambdaQMm = Math.max(0.45, 0.63 * Math.pow(bPol, -1.19));
  const fluxExpansion = 6.5;
  const grazingSin = Math.sin((2.8 * Math.PI) / 180.0);
  const wettedAreaM2 =
    (4.0 * Math.PI * r0 * (lambdaQMm * 1e-3) * fluxExpansion) / grazingSin;
  const baseDivRadFrac = 0.55;
  const effRadFrac = Math.min(
    0.94,
    baseDivRadFrac + (1.0 - baseDivRadFrac) * mhd.radDivBoost
  );
  const pSolMw = pLossMw * (1.0 - effRadFrac);
  const divertorHeatMwM2 = pSolMw / Math.max(0.5, wettedAreaM2);

  const riskScore = mhd.mitigatedRisk;
  let mhdStabilityStatus: MhdStabilityStatus = "STABLE";
  if (riskScore >= 65.0) {
    mhdStabilityStatus = "DISRUPTION_IMMINENT";
  } else if (riskScore >= 40.0) {
    mhdStabilityStatus = "WARNING";
  } else if (riskScore >= 22.0) {
    mhdStabilityStatus = "MARGINAL";
  }

  return {
    reactorLabel: label,
    plasmaVolumeM3: roundTo(volumeM3, 2),
    inverseAspectRatio: roundTo(eps, 4),
    boschHaleReactivityM3S: roundSci(boschHaleDtReactivity(t0), 6),
    fusionPowerMw: roundTo(pFusMw, 2),
    alphaPowerMw: roundTo(pAlphaMw, 2),
    bremsstrahlungMw: roundTo(pBremMw, 2),
    netLossPowerMw: roundTo(pLossMw, 2),
    energyGainQ: roundTo(energyGainQ, 3),
    ignitionRegime,
    tauEIpb98S: roundTo(tauES, 3),
    storedThermalEnergyMj: roundTo(storedEnergyMj, 2),
    lawsonTripleProductKevSM3: roundSci(tripleProduct, 4),
    lawsonIgnitionThresholdKevSM3: roundSci(ignThreshold, 4),
    lawsonMarginRatio: roundTo(lawsonMarginRatio, 3),
    safetyFactorQ95: roundTo(q95, 3),
    greenwaldLimit1e20: roundTo(nGreenwald, 3),
    greenwaldFraction: roundTo(fGreenwald, 3),
    toroidalBetaPct: roundTo(betaTPct, 3),
    normalizedBetaN: roundTo(betaN, 3),
    troyonLimitBetaN: roundTo(mhd.troyonLimit, 3),
    divertorHeatLoadMwM2: roundTo(divertorHeatMwM2, 2),
    divertorLimitMwM2: DIVERTOR_TUNGSTEN_LIMIT_MW_M2,
    disruptionRiskScore: roundTo(riskScore, 2),
    mhdStabilityStatus,
    kinkWobbleAmplitude: roundTo(mhd.mitigatedWobble, 4),
    radialProfile,
    fluxContours: generateMillerFluxContours(r0, a, kappa, delta),
  };
}

export function computeLawsonSweep(
  tMinKev = 3.0,
  tMaxKev = 60.0,
  points = 36,
  zEff = 1.65
): LawsonSweepResult {
  const logMin = Math.log10(tMinKev);
  const logMax = Math.log10(tMaxKev);
  const curve: LawsonSweepPoint[] = [];
  let minIgn = Number.POSITIVE_INFINITY;
  let optTemp = 15.0;

  for (let idx = 0; idx < points; idx++) {
    const frac = idx / Math.max(1, points - 1);
    const temp = Math.pow(10.0, logMin + frac * (logMax - logMin));
    const sv = boschHaleDtReactivity(temp);
    const q1 = lawsonTripleProductForQ(temp, 1.0, zEff);
    const q10 = lawsonTripleProductForQ(temp, 10.0, zEff);
    const ign = lawsonTripleProductForQ(temp, null, zEff);
    if (ign < minIgn) {
      minIgn = ign;
      optTemp = temp;
    }
    curve.push({
      tempKev: roundTo(temp, 3),
      reactivityM3S: roundSci(sv, 6),
      q1BreakevenTripleProduct: roundSci(q1, 4),
      q10BurningTripleProduct: roundSci(q10, 4),
      ignitionTripleProduct: roundSci(ign, 4),
    });
  }

  const benchmarkIds: ReactorPresetId[] = [
    "JET_DTE2",
    "SPARC_HF",
    "ITER_Q10",
    "DEMO_IGNITION",
  ];
  const benchmarks: ReactorBenchmarkMarker[] = benchmarkIds.map((id) => {
    const def = REACTOR_PRESETS[id];
    const sim = simulatePlasma(def.params);
    return {
      id,
      name: def.label,
      tempKev: def.params.coreTempKev,
      tripleProductKevSM3: sim.lawsonTripleProductKevSM3,
      energyGainQ: sim.energyGainQ,
      fusionPowerMw: sim.fusionPowerMw,
    };
  });

  return {
    zEff,
    optimalIgnitionTempKev: roundTo(optTemp, 2),
    minIgnitionTripleProduct: roundSci(minIgn, 4),
    curve,
    benchmarks,
  };
}

export function mitigateDisruption(
  req: DisruptionMitigationParams
): DisruptionMitigationResult {
  const baselineSim = simulatePlasma({
    ...req.plasma,
    preset: null,
    mitigationMode: "NONE",
  });

  const mhd = computeMhdChannels(
    baselineSim.safetyFactorQ95,
    baselineSim.greenwaldFraction,
    baselineSim.normalizedBetaN,
    req.plasma.kinkPerturbation,
    req.plasma.mitigationMode,
    req.saddleCoilCurrentKa,
    req.mgiNeonKpaM3
  );

  const latencyEff = Math.max(
    0.35,
    Math.min(1.0, 1.0 - Math.max(0.0, req.responseLatencyMs - 10.0) * 0.015)
  );

  const baselineRisk = mhd.baselineRisk;
  const mitigatedRisk =
    baselineRisk - (baselineRisk - mhd.mitigatedRisk) * latencyEff;
  const riskReductionPct =
    ((baselineRisk - mitigatedRisk) / Math.max(1e-6, baselineRisk)) * 100.0;

  const baselineWobble = mhd.baselineWobble;
  const mitigatedWobble =
    baselineWobble - (baselineWobble - mhd.mitigatedWobble) * latencyEff;
  const kinkSuppressionPct =
    ((baselineWobble - mitigatedWobble) / Math.max(1e-6, baselineWobble)) *
    100.0;

  const quenchSpikeFactor = 1.0 + 4.2 * (baselineRisk / 100.0);
  const baselineDivHeat = baselineSim.divertorHeatLoadMwM2 * quenchSpikeFactor;
  const radFraction = Math.min(
    0.94,
    0.22 + mhd.radDivBoost * 0.78 * latencyEff
  );
  const mitigatedDivHeat =
    baselineDivHeat *
    (1.0 - 0.91 * mhd.radDivBoost * latencyEff) *
    (1.0 - 0.25 * mhd.kinkDamping * latencyEff);

  const ipMa = req.plasma.plasmaCurrentMa;
  const unmitigatedReMa = ipMa * (0.12 + 0.36 * (baselineRisk / 100.0));
  const reSuppFactor = Math.min(
    0.95,
    (0.76 * mhd.radDivBoost + 0.28 * mhd.kinkDamping) * latencyEff
  );
  const mitigatedReMa = Math.max(0.05, unmitigatedReMa * (1.0 - reSuppFactor));
  const reSuppPct =
    ((unmitigatedReMa - mitigatedReMa) / Math.max(1e-6, unmitigatedReMa)) *
    100.0;

  const unmitigatedHaloMn =
    0.48 *
    ipMa *
    req.plasma.toroidalFieldT *
    (0.4 + 0.7 * (baselineRisk / 100.0));
  const haloSupp = Math.min(
    0.82,
    (0.58 * mhd.radDivBoost + 0.36 * mhd.kinkDamping) * latencyEff
  );
  const mitigatedHaloMn = Math.max(1.2, unmitigatedHaloMn * (1.0 - haloSupp));

  let verdict: VesselVerdict = "THERMAL_QUENCH_HAZARD";
  if (mitigatedDivHeat <= 12.0 && mitigatedRisk < 38.0) {
    verdict = "PROTECTED";
  } else if (mitigatedDivHeat <= 22.0 && mitigatedRisk < 62.0) {
    verdict = "ELEVATED_STRESS";
  }

  const timeline: QuenchTimelinePoint[] = [];
  for (let step = 0; step < 11; step++) {
    const tMs = step * 5.0;
    const envelope = Math.exp(-Math.pow((tMs - 22.0) / 11.5, 2));
    const unmitHeatT =
      baselineSim.divertorHeatLoadMwM2 +
      (baselineDivHeat - baselineSim.divertorHeatLoadMwM2) * envelope;
    const triggerGate =
      1.0 / (1.0 + Math.exp(-(tMs - req.responseLatencyMs) / 2.2));
    const mitHeatT =
      unmitHeatT *
      (1.0 -
        triggerGate *
          (1.0 - mitigatedDivHeat / Math.max(0.1, baselineDivHeat)));

    const unmitKinkMm =
      (12.0 + 185.0 * baselineWobble) * (0.25 + 0.75 * Math.min(1.0, tMs / 25.0));
    const mitKinkMm =
      unmitKinkMm * (1.0 - triggerGate * (kinkSuppressionPct / 100.0));
    const radT = 0.22 + (radFraction - 0.22) * triggerGate;

    timeline.push({
      timeMs: roundTo(tMs, 1),
      unmitigatedHeatMwM2: roundTo(unmitHeatT, 2),
      mitigatedHeatMwM2: roundTo(mitHeatT, 2),
      unmitigatedKinkMm: roundTo(unmitKinkMm, 1),
      mitigatedKinkMm: roundTo(mitKinkMm, 1),
      radiatedFraction: roundTo(radT, 3),
    });
  }

  return {
    mitigationMode: req.plasma.mitigationMode,
    baselineRiskScore: roundTo(baselineRisk, 2),
    mitigatedRiskScore: roundTo(mitigatedRisk, 2),
    riskReductionPct: roundTo(riskReductionPct, 2),
    baselineKinkWobble: roundTo(baselineWobble, 4),
    mitigatedKinkWobble: roundTo(mitigatedWobble, 4),
    kinkSuppressionPct: roundTo(kinkSuppressionPct, 2),
    baselineDivertorHeatMwM2: roundTo(baselineDivHeat, 2),
    mitigatedDivertorHeatMwM2: roundTo(mitigatedDivHeat, 2),
    radiatedEnergyFraction: roundTo(radFraction, 3),
    unmitigatedRunawayCurrentMa: roundTo(unmitigatedReMa, 3),
    mitigatedRunawayCurrentMa: roundTo(mitigatedReMa, 3),
    runawaySuppressionPct: roundTo(reSuppPct, 2),
    unmitigatedHaloForceMn: roundTo(unmitigatedHaloMn, 2),
    mitigatedHaloForceMn: roundTo(mitigatedHaloMn, 2),
    effectiveTroyonLimit: roundTo(mhd.troyonLimit, 3),
    vesselIntegrityVerdict: verdict,
    timeline,
  };
}

// Pure deterministic SHA-256 (FIPS 180-4) for synchronous browser & Vitest parity with Python hashlib
function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const h = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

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
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + s1 + ch + k[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return h.map((v) => v.toString(16).padStart(8, "0")).join("");
}

function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalJsonStringify).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return (
    "{" +
    keys
      .map((key) => `${JSON.stringify(key)}:${canonicalJsonStringify(obj[key])}`)
      .join(",") +
    "}"
  );
}

export function exportImasDischarge(
  params: PlasmaSimulationParams,
  shotNumber = 134173,
  runId = 1,
  mgiNeonKpaM3 = 4.5,
  saddleCoilCurrentKa = 45.0,
  responseLatencyMs = 8.5
): ImasExportResult {
  const sim = simulatePlasma(params);
  const mit = mitigateDisruption({
    plasma: params,
    mgiNeonKpaM3,
    saddleCoilCurrentKa,
    responseLatencyMs,
  });

  const idsPayload: Record<string, unknown> = {
    ids_properties: {
      comment: `Aurora Fusion v3.0 IMAS IDS Discharge - ${sim.reactorLabel}`,
      homogeneous_time: 1,
      provider: "aurora-fusion-tokamak",
      version_put: { data_dictionary: "3.41.0", access_layer: "5.3.0" },
      shot_number: shotNumber,
      run_id: runId,
    },
    equilibrium: {
      vacuum_toroidal_field: {
        r0_m: params.majorRadiusM,
        b0_t: params.toroidalFieldT,
      },
      global_quantities: {
        ip_ma: params.plasmaCurrentMa,
        minor_radius_m: params.minorRadiusM,
        elongation: params.elongation,
        triangularity: params.triangularity,
        q_95: sim.safetyFactorQ95,
        beta_tor_pct: sim.toroidalBetaPct,
        beta_normal: sim.normalizedBetaN,
        plasma_volume_m3: sim.plasmaVolumeM3,
      },
      separatrix_contour_points:
        sim.fluxContours[sim.fluxContours.length - 1]?.points.length ?? 0,
    },
    core_profiles: {
      rho_tor_norm: sim.radialProfile.map((pt) => pt.rho),
      electrons_density_1e20_m3: sim.radialProfile.map((pt) => pt.density1e20),
      t_i_average_kev: sim.radialProfile.map((pt) => pt.tempKev),
      pressure_thermal_kpa: sim.radialProfile.map((pt) => pt.pressureKpa),
      z_eff: params.zEff,
    },
    summary: {
      fusion_power_mw: sim.fusionPowerMw,
      alpha_heating_mw: sim.alphaPowerMw,
      aux_heating_mw: params.auxHeatingMw,
      bremsstrahlung_mw: sim.bremsstrahlungMw,
      energy_gain_q: sim.energyGainQ,
      ignition_regime: sim.ignitionRegime,
      tau_energy_s: sim.tauEIpb98S,
      stored_energy_mj: sim.storedThermalEnergyMj,
      lawson_triple_product_kev_s_m3: sim.lawsonTripleProductKevSM3,
      greenwald_fraction: sim.greenwaldFraction,
      divertor_peak_heat_flux_mw_m2: sim.divertorHeatLoadMwM2,
    },
    mhd_disruption_mitigation: {
      control_mode: mit.mitigationMode,
      saddle_coil_current_ka: saddleCoilCurrentKa,
      mgi_neon_inventory_kpa_m3: mgiNeonKpaM3,
      disruption_risk_score: mit.mitigatedRiskScore,
      risk_reduction_pct: mit.riskReductionPct,
      kink_suppression_pct: mit.kinkSuppressionPct,
      radiated_energy_fraction: mit.radiatedEnergyFraction,
      runaway_electron_current_ma: mit.mitigatedRunawayCurrentMa,
      vessel_integrity_verdict: mit.vesselIntegrityVerdict,
    },
  };

  const dischargeSha256 = sha256Hex(canonicalJsonStringify(idsPayload));

  return {
    imasVersion: "3.41.0",
    shotNumber,
    runId,
    dischargeSha256,
    idsPayload,
  };
}
