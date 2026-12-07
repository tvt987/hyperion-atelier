/**
 * HYPERION ATELIER v20.0 — Wave 21D Living 68-System Command Bridge Activity Director
 * Deterministic, frame-rate-independent choreography state machine driving 100% non-human
 * sculpted architectural & optical Command Bridge instruments:
 *   01 Neural Core       -> Floating Holographic Neural-Core Gyroscope ignition & brass vernier spin
 *   02 6-Probe Sweep     -> 6 Orbiting Live-System Telemetry Probe Drones macro-inspection sweep
 *   03 HUD Calibration   -> Articulated Telemetry HUD Wings unfold + Dual Optical Calibration Arms scan arcs
 *   04 68/68 Equilibrium -> Emerald-gold harmonic convergence lock across all 68 live flagship systems
 * Strictly clamps dt <= 0.05s with exponential damping (zero fixed-step 60Hz drift).
 */

export type BridgeActivityPhaseId =
  | 'neural-ignition'
  | 'probe-sweep'
  | 'wing-calibration'
  | 'equilibrium-lock';

export type LiveSystemProbeShape =
  | 'octahedron'
  | 'dual-prism'
  | 'delta-gyro'
  | 'icosa-vault'
  | 'bipyramid'
  | 'hex-cell';

export type DomainSatelliteShape = LiveSystemProbeShape;

export interface LiveSystemProbeSpec {
  id: string;
  labelEn: string;
  labelVi: string;
  metric: string;
  workId: string;
  systemsCount: number;
  colorHex: string;
  shape: LiveSystemProbeShape;
  orbitRadiusX: number;
  orbitRadiusZ: number;
  orbitY: number;
  phaseOffset: number;
  tiltRad: number;
}

export type DomainSatelliteSpec = LiveSystemProbeSpec;

export interface BridgeCameraPose {
  pos: [number, number, number];
  lookAt: [number, number, number];
}

export interface BridgePhaseDefinition {
  index: 0 | 1 | 2 | 3;
  id: BridgeActivityPhaseId;
  code: '01' | '02' | '03' | '04';
  labelEn: string;
  labelVi: string;
  shortEn: string;
  shortVi: string;
  statusEn: string;
  statusVi: string;
  tourCaptionEn: string;
  tourCaptionVi: string;
  consoleTag: string;
  consoleHeadline: string;
  consoleMetricA: string;
  consoleMetricB: string;
  accentHex: string;
  orbitSpeed: number;
  shuttleSpeed: number;
  beamIntensity: number;
  gyroSpinMultiplier: number;
  probeSweepStrength: number;
  wingDeployStrength: number;
  calibrationScanStrength: number;
  equilibriumLockStrength: number;
  cameraPose: BridgeCameraPose;
  tourPose: {
    pos: [number, number, number];
    lookAt: [number, number, number];
    orbitAmpX: number;
    orbitAmpY: number;
    orbitFreq: number;
  };
}

export interface BridgeDirectorState {
  phaseIndex: 0 | 1 | 2 | 3;
  phaseId: BridgeActivityPhaseId;
  autoCycle: boolean;
  guidedTour: boolean;
  phaseElapsedSec: number;
  totalElapsedSec: number;
  gyroSpinBlend: number;
  probeSweepBlend: number;
  wingDeployBlend: number;
  calibrationBlend: number;
  equilibriumBlend: number;
  transitionCount: number;
}

export const MAX_DIRECTOR_DT = 0.05;
export const AUTO_CYCLE_INTERVAL_SEC = 6.5;

export const BRIDGE_ACTIVITY_PHASES: readonly BridgePhaseDefinition[] = [
  {
    index: 0,
    id: 'neural-ignition',
    code: '01',
    labelEn: '01 Neural Core',
    labelVi: '01 Lõi Gyroscope',
    shortEn: '01 Core',
    shortVi: '01 Lõi',
    statusEn: 'Hyperion Neural-Core Gyroscope ignition — 3-axis brass gimbals & optical flux active',
    statusVi: 'Kích hoạt Lõi Gyroscope Hyperion — vòng gimbal đồng-titan 3 trục & luồng quang học',
    tourCaptionEn: 'Stop 01 · Neural-Core Gyroscope, 6 Probe Drones & Articulated HUD Wings',
    tourCaptionVi: 'Trạm 01 · Lõi Gyroscope 3 Trục, 6 Drone Thăm Dò & Cánh HUD Khớp Cơ',
    consoleTag: 'PHASE 01 · NEURAL CORE',
    consoleHeadline: 'HYPERION NEURAL-CORE',
    consoleMetricA: '68 LIVE SYSTEMS · 60 FPS',
    consoleMetricB: '100% CI GREEN · 0 LEAKS',
    accentHex: '#f59e0b',
    orbitSpeed: 0.28,
    shuttleSpeed: 0.48,
    beamIntensity: 0.68,
    gyroSpinMultiplier: 1.0,
    probeSweepStrength: 0.12,
    wingDeployStrength: 0.52,
    calibrationScanStrength: 0,
    equilibriumLockStrength: 0,
    cameraPose: {
      pos: [0.0, 0.88, 6.40],
      lookAt: [0.0, -0.08, 0.52],
    },
    tourPose: {
      pos: [0.0, 0.56, 5.18],
      lookAt: [0.0, -0.46, 1.48],
      orbitAmpX: 0.56,
      orbitAmpY: 0.12,
      orbitFreq: 0.34,
    },
  },
  {
    index: 1,
    id: 'probe-sweep',
    code: '02',
    labelEn: '02 6-Probe Sweep',
    labelVi: '02 Quét 6 Drone',
    shortEn: '02 Probes',
    shortVi: '02 Drone',
    statusEn: '6-Probe Telemetry Fleet sweeping macro-inspection orbits across 68 live systems',
    statusVi: 'Đội 6 Drone Thăm Dò quét quỹ đạo cận cảnh đồng bộ toàn mạng 68 hệ thống',
    tourCaptionEn: 'Stop 02 · 6 Orbiting Live-System Probe Drones & Optical Telemetry Tethers',
    tourCaptionVi: 'Trạm 02 · 6 Drone Thăm Dò Quỹ Đạo & Tia Quang Học Kết Nối Lõi',
    consoleTag: 'PHASE 02 · 6-PROBE SWEEP',
    consoleHeadline: '6-PROBE FLEET SWEEP',
    consoleMetricA: '6 PROBES · 68 SYSTEMS',
    consoleMetricB: '38 .NET 10 · 27 FASTAPI',
    accentHex: '#38bdf8',
    orbitSpeed: 0.56,
    shuttleSpeed: 0.94,
    beamIntensity: 1.08,
    gyroSpinMultiplier: 1.68,
    probeSweepStrength: 1.0,
    wingDeployStrength: 0.78,
    calibrationScanStrength: 0.14,
    equilibriumLockStrength: 0,
    cameraPose: {
      pos: [0.16, 1.06, 6.54],
      lookAt: [0.0, 0.08, 0.36],
    },
    tourPose: {
      pos: [0.48, 1.30, 6.60],
      lookAt: [0.0, 0.12, 0.34],
      orbitAmpX: 1.15,
      orbitAmpY: 0.20,
      orbitFreq: 0.38,
    },
  },
  {
    index: 2,
    id: 'wing-calibration',
    code: '03',
    labelEn: '03 HUD Calibration',
    labelVi: '03 Hiệu Chuẩn Cánh',
    shortEn: '03 Wings',
    shortVi: '03 Cánh HUD',
    statusEn: 'Articulated HUD Wings unfolded — dual optical calibration arms & convergence scan arcs active',
    statusVi: 'Cánh HUD khớp cơ bung mở — cánh tay hiệu chuẩn quang học & cung quét hội tụ kích hoạt',
    tourCaptionEn: 'Stop 03 · Articulated Telemetry HUD Wings & Dual Optical Calibration Arms',
    tourCaptionVi: 'Trạm 03 · Cánh HUD Khớp Cơ & Cặp Cánh Tay Hiệu Chuẩn Quang Học',
    consoleTag: 'PHASE 03 · CALIBRATION',
    consoleHeadline: 'HUD WING CALIBRATION',
    consoleMetricA: 'P50 1.26ms · 5,000+ RPS',
    consoleMetricB: 'OPTICAL ARMS CONVERGED',
    accentHex: '#fb923c',
    orbitSpeed: 0.74,
    shuttleSpeed: 1.46,
    beamIntensity: 1.25,
    gyroSpinMultiplier: 2.35,
    probeSweepStrength: 0.48,
    wingDeployStrength: 1.0,
    calibrationScanStrength: 1.0,
    equilibriumLockStrength: 0,
    cameraPose: {
      pos: [0.0, 0.82, 6.18],
      lookAt: [0.0, -0.16, 0.78],
    },
    tourPose: {
      pos: [0.24, 0.68, 5.84],
      lookAt: [0.0, -0.24, 1.06],
      orbitAmpX: 0.86,
      orbitAmpY: 0.16,
      orbitFreq: 0.44,
    },
  },
  {
    index: 3,
    id: 'equilibrium-lock',
    code: '04',
    labelEn: '04 68/68 Equilibrium',
    labelVi: '04 Cân Bằng 68/68',
    shortEn: '04 Lock',
    shortVi: '04 Khóa 68',
    statusEn: '68-System Equilibrium Lock achieved — emerald-gold harmonic convergence & 100% CI Green',
    statusVi: 'Khóa Cân Bằng 68 Hệ Thống — hội tụ quang phổ lục bảo-vàng kim & 100% CI Xanh',
    tourCaptionEn: 'Stop 04 · 68-System Equilibrium Lock & Emerald-Gold Harmonic Convergence',
    tourCaptionVi: 'Trạm 04 · Khóa Cân Bằng 68 Hệ Thống & Hội Tụ Lục Bảo - Vàng Kim',
    consoleTag: 'PHASE 04 · EQUILIBRIUM',
    consoleHeadline: '68 LIVE · 100% CI GREEN',
    consoleMetricA: '68 LIVE SYSTEMS · 60 FPS',
    consoleMetricB: '100% CI GREEN · 0 SAST',
    accentHex: '#22c55e',
    orbitSpeed: 0.34,
    shuttleSpeed: 0.68,
    beamIntensity: 0.96,
    gyroSpinMultiplier: 1.25,
    probeSweepStrength: 0.36,
    wingDeployStrength: 0.92,
    calibrationScanStrength: 0.52,
    equilibriumLockStrength: 1.0,
    cameraPose: {
      pos: [0.0, 0.96, 6.44],
      lookAt: [0.0, 0.08, 0.46],
    },
    tourPose: {
      pos: [-0.12, 1.10, 6.30],
      lookAt: [0.0, 0.14, 0.50],
      orbitAmpX: 0.84,
      orbitAmpY: 0.16,
      orbitFreq: 0.30,
    },
  },
] as const;

export const LIVE_SYSTEM_PROBE_SPECS: readonly LiveSystemProbeSpec[] = [
  {
    id: 'deeptech',
    labelEn: 'DeepTech',
    labelVi: 'DeepTech & Vật Lý',
    metric: 'WebGL2 · Fusion, Quantum & FEA',
    workId: 'aurora-fusion-tokamak',
    systemsCount: 14,
    colorHex: '#38bdf8',
    shape: 'octahedron',
    orbitRadiusX: 2.52,
    orbitRadiusZ: 1.56,
    orbitY: 1.08,
    phaseOffset: 0.32,
    tiltRad: 0.18,
  },
  {
    id: 'finance-crypto',
    labelEn: 'Finance & Crypto',
    labelVi: 'Tài Chính & ZK',
    metric: '139K RPS · ZK & Zero Double-Spend',
    workId: 'kestrel-hft-matching',
    systemsCount: 12,
    colorHex: '#10b981',
    shape: 'icosa-vault',
    orbitRadiusX: 2.86,
    orbitRadiusZ: 1.72,
    orbitY: 0.44,
    phaseOffset: 1.38,
    tiltRad: -0.16,
  },
  {
    id: 'ai-silicon',
    labelEn: 'AI & Silicon',
    labelVi: 'AI & Bán Dẫn',
    metric: 'MRR 100% · NVFP4 & 384d HNSW',
    workId: 'vectradoc-rag',
    systemsCount: 13,
    colorHex: '#818cf8',
    shape: 'dual-prism',
    orbitRadiusX: 2.66,
    orbitRadiusZ: 1.62,
    orbitY: 1.24,
    phaseOffset: 2.42,
    tiltRad: 0.22,
  },
  {
    id: 'robotics-aero',
    labelEn: 'Robotics & Aero',
    labelVi: 'Robot & Hàng Không',
    metric: '60 FPS · 6-DOF IK, CFD & Swarms',
    workId: 'aeroforge-digital-twin',
    systemsCount: 11,
    colorHex: '#f97316',
    shape: 'delta-gyro',
    orbitRadiusX: 2.78,
    orbitRadiusZ: 1.66,
    orbitY: 0.22,
    phaseOffset: 3.48,
    tiltRad: -0.18,
  },
  {
    id: 'commerce-saas',
    labelEn: 'Commerce & SaaS',
    labelVi: 'Thương Mại & SaaS',
    metric: '5,000+ RPS · 700+ Stores .NET 10',
    workId: 'aegispulse',
    systemsCount: 15,
    colorHex: '#f59e0b',
    shape: 'bipyramid',
    orbitRadiusX: 2.94,
    orbitRadiusZ: 1.78,
    orbitY: 0.90,
    phaseOffset: 4.54,
    tiltRad: 0.14,
  },
  {
    id: 'core-hubs',
    labelEn: 'Hubs',
    labelVi: 'Cổng Trung Tâm',
    metric: 'Hyperion OS · Studio v18 · 38 Tools',
    workId: 'tvt-studio',
    systemsCount: 3,
    colorHex: '#ec4899',
    shape: 'hex-cell',
    orbitRadiusX: 2.44,
    orbitRadiusZ: 1.48,
    orbitY: 0.66,
    phaseOffset: 5.58,
    tiltRad: -0.14,
  },
] as const;

export const DOMAIN_SATELLITE_SPECS = LIVE_SYSTEM_PROBE_SPECS;

export function clampDirectorDt(rawDtSec: number): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return 0;
  return Math.min(MAX_DIRECTOR_DT, rawDtSec);
}

export function normalizePhaseIndex(index: number): 0 | 1 | 2 | 3 {
  const safe = Number.isFinite(index) ? Math.trunc(index) : 0;
  const mod = ((safe % 4) + 4) % 4;
  return mod as 0 | 1 | 2 | 3;
}

export function getBridgePhase(index: number): BridgePhaseDefinition {
  return BRIDGE_ACTIVITY_PHASES[normalizePhaseIndex(index)];
}

export function createBridgeDirectorState(
  initialPhaseIndex = 0
): BridgeDirectorState {
  const idx = normalizePhaseIndex(initialPhaseIndex);
  const phase = BRIDGE_ACTIVITY_PHASES[idx];
  return {
    phaseIndex: idx,
    phaseId: phase.id,
    autoCycle: false,
    guidedTour: false,
    phaseElapsedSec: 0,
    totalElapsedSec: 0,
    gyroSpinBlend: phase.gyroSpinMultiplier,
    probeSweepBlend: phase.probeSweepStrength,
    wingDeployBlend: phase.wingDeployStrength,
    calibrationBlend: phase.calibrationScanStrength,
    equilibriumBlend: phase.equilibriumLockStrength,
    transitionCount: 0,
  };
}

export function selectBridgePhase(
  state: BridgeDirectorState,
  phaseIndex: number,
  disableAutoCycle = true
): BridgeDirectorState {
  const idx = normalizePhaseIndex(phaseIndex);
  const phase = BRIDGE_ACTIVITY_PHASES[idx];
  const changed = idx !== state.phaseIndex;
  return {
    ...state,
    phaseIndex: idx,
    phaseId: phase.id,
    autoCycle: disableAutoCycle ? false : state.autoCycle,
    phaseElapsedSec: 0,
    transitionCount: changed ? state.transitionCount + 1 : state.transitionCount,
  };
}

export function cycleNextBridgePhase(
  state: BridgeDirectorState
): BridgeDirectorState {
  const nextIdx = normalizePhaseIndex(state.phaseIndex + 1);
  const phase = BRIDGE_ACTIVITY_PHASES[nextIdx];
  return {
    ...state,
    phaseIndex: nextIdx,
    phaseId: phase.id,
    phaseElapsedSec: 0,
    transitionCount: state.transitionCount + 1,
  };
}

export function setBridgeAutoCycle(
  state: BridgeDirectorState,
  enabled: boolean
): BridgeDirectorState {
  return {
    ...state,
    autoCycle: enabled,
    phaseElapsedSec: enabled ? 0 : state.phaseElapsedSec,
  };
}

export function setBridgeGuidedTour(
  state: BridgeDirectorState,
  enabled: boolean
): BridgeDirectorState {
  return {
    ...state,
    guidedTour: enabled,
  };
}

export function stepBridgeDirector(
  state: BridgeDirectorState,
  rawDtSec: number,
  isReducedMotion = false
): { state: BridgeDirectorState; phaseChanged: boolean } {
  const dt = clampDirectorDt(rawDtSec);
  if (dt <= 0) {
    return { state, phaseChanged: false };
  }

  let working = state;
  let phaseChanged = false;
  const nextTotal = working.totalElapsedSec + (isReducedMotion ? 0 : dt);
  let nextPhaseElapsed = working.phaseElapsedSec + (isReducedMotion ? 0 : dt);

  if (working.autoCycle && !isReducedMotion && nextPhaseElapsed >= AUTO_CYCLE_INTERVAL_SEC) {
    working = cycleNextBridgePhase(working);
    nextPhaseElapsed = 0;
    phaseChanged = true;
  }

  const target = BRIDGE_ACTIVITY_PHASES[working.phaseIndex];
  const alpha = isReducedMotion ? 1 : 1 - Math.exp(-5.4 * dt);

  const nextState: BridgeDirectorState = {
    ...working,
    phaseElapsedSec: nextPhaseElapsed,
    totalElapsedSec: nextTotal,
    gyroSpinBlend:
      working.gyroSpinBlend + (target.gyroSpinMultiplier - working.gyroSpinBlend) * alpha,
    probeSweepBlend:
      working.probeSweepBlend + (target.probeSweepStrength - working.probeSweepBlend) * alpha,
    wingDeployBlend:
      working.wingDeployBlend + (target.wingDeployStrength - working.wingDeployBlend) * alpha,
    calibrationBlend:
      working.calibrationBlend +
      (target.calibrationScanStrength - working.calibrationBlend) * alpha,
    equilibriumBlend:
      working.equilibriumBlend +
      (target.equilibriumLockStrength - working.equilibriumBlend) * alpha,
  };

  return { state: nextState, phaseChanged };
}
