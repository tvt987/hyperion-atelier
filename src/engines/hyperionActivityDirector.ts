/**
 * HYPERION ATELIER v20.0 — Wave 19 Living 68-System Command Bridge Activity Director
 * Deterministic, frame-rate-independent choreography state machine driving:
 *   01 Architect Twin   -> Digital Twin portrait focus & 68-App Fleet Command Helm
 *   02 68-App Mesh      -> Expanded 6-domain satellite constellation & live data shuttles
 *   03 5K RPS Burst     -> Geodesic 5K RPS Surge Shield & high-velocity load balancing
 *   04 68/68 Verified   -> Emerald-gold Verified Crown Halo & ceremonial bridge alignment
 * Strictly clamps dt <= 0.05s with exponential damping (zero fixed-step 60Hz drift).
 */

export type BridgeActivityPhaseId =
  | 'architect-twin'
  | 'mesh-68'
  | 'rps-burst'
  | 'verified-68';

export type DomainSatelliteShape =
  | 'octahedron'
  | 'dual-prism'
  | 'delta-gyro'
  | 'icosa-vault'
  | 'triaxial-atom'
  | 'hex-diamond';

export interface DomainSatelliteSpec {
  id: string;
  labelEn: string;
  labelVi: string;
  metric: string;
  workId: string;
  systemsCount: number;
  colorHex: string;
  shape: DomainSatelliteShape;
  orbitRadiusX: number;
  orbitRadiusZ: number;
  orbitY: number;
  phaseOffset: number;
  tiltRad: number;
}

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
  consoleTag: string;
  consoleHeadline: string;
  consoleMetricA: string;
  consoleMetricB: string;
  accentHex: string;
  orbitSpeed: number;
  shuttleSpeed: number;
  beamIntensity: number;
  surgeShieldStrength: number;
  verifiedCrownStrength: number;
  meshExpansion: number;
  gestureEnergy: number;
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
  surgeBlend: number;
  crownBlend: number;
  meshBlend: number;
  gestureBlend: number;
  transitionCount: number;
}

export const MAX_DIRECTOR_DT = 0.05;
export const AUTO_CYCLE_INTERVAL_SEC = 6.5;

export const BRIDGE_ACTIVITY_PHASES: readonly BridgePhaseDefinition[] = [
  {
    index: 0,
    id: 'architect-twin',
    code: '01',
    labelEn: '01 Architect Twin',
    labelVi: '01 Bản Sao Kiến Trúc',
    shortEn: '01 Twin',
    shortVi: '01 Kiến Trúc',
    statusEn: 'Principal Architect Digital Twin operating 68-App Command Helm',
    statusVi: 'Bản sao Kiến Trúc Sư đang điều phối Trạm Chỉ Huy 68 Hệ Thống',
    consoleTag: 'PHASE 01 · ARCHITECT HELM',
    consoleHeadline: '68-APP FLEET COMMAND',
    consoleMetricA: '68/68 LIVE APPS',
    consoleMetricB: '60 FPS · 0 LEAKS',
    accentHex: '#ff5a1f',
    orbitSpeed: 0.24,
    shuttleSpeed: 0.42,
    beamIntensity: 0.56,
    surgeShieldStrength: 0,
    verifiedCrownStrength: 0,
    meshExpansion: 0.0,
    gestureEnergy: 0.48,
    cameraPose: {
      pos: [-0.28, 0.84, 6.08],
      lookAt: [-0.22, 0.04, 0.26],
    },
    tourPose: {
      pos: [-0.92, 0.72, 5.15],
      lookAt: [-0.68, -0.04, 0.68],
      orbitAmpX: 0.55,
      orbitAmpY: 0.14,
      orbitFreq: 0.34,
    },
  },
  {
    index: 1,
    id: 'mesh-68',
    code: '02',
    labelEn: '02 68-App Mesh',
    labelVi: '02 Mạng Lưới 68 Hệ Thống',
    shortEn: '02 Mesh',
    shortVi: '02 Mạng 68',
    statusEn: '6 luminous domain satellites streaming live telemetry across 68 apps',
    statusVi: '6 vệ tinh miền nghiệp vụ truyền dữ liệu đồng bộ toàn mạng 68 hệ thống',
    consoleTag: 'PHASE 02 · 68-APP MESH',
    consoleHeadline: '6-DOMAIN CONSTELLATION',
    consoleMetricA: '38 .NET 10 · 27 FASTAPI',
    consoleMetricB: '38 PRO TOOLS v9.0',
    accentHex: '#38bdf8',
    orbitSpeed: 0.44,
    shuttleSpeed: 0.78,
    beamIntensity: 1.0,
    surgeShieldStrength: 0,
    verifiedCrownStrength: 0,
    meshExpansion: 1.0,
    gestureEnergy: 0.82,
    cameraPose: {
      pos: [0.22, 1.08, 6.52],
      lookAt: [-0.08, 0.16, 0.14],
    },
    tourPose: {
      pos: [0.55, 1.38, 6.68],
      lookAt: [0.0, 0.22, 0.12],
      orbitAmpX: 1.25,
      orbitAmpY: 0.22,
      orbitFreq: 0.38,
    },
  },
  {
    index: 2,
    id: 'rps-burst',
    code: '03',
    labelEn: '03 5K RPS Burst',
    labelVi: '03 Xung Tải 5,000 RPS',
    shortEn: '03 5K RPS',
    shortVi: '03 5K RPS',
    statusEn: '5,000+ RPS Surge Shield engaged — Redis locks & sub-45ms P99 active',
    statusVi: 'Khiên Xung Tải 5,000+ RPS kích hoạt — Khóa Redis & P99 dưới 45ms',
    consoleTag: 'PHASE 03 · 5K RPS SURGE',
    consoleHeadline: '5,120 RPS BURST SHIELD',
    consoleMetricA: 'P50 1.26ms · P99 42ms',
    consoleMetricB: 'REDIS LOCK · 0 DOUBLE-SPEND',
    accentHex: '#f97316',
    orbitSpeed: 0.72,
    shuttleSpeed: 1.48,
    beamIntensity: 1.25,
    surgeShieldStrength: 1.0,
    verifiedCrownStrength: 0,
    meshExpansion: 0.45,
    gestureEnergy: 1.0,
    cameraPose: {
      pos: [0.14, 0.94, 6.46],
      lookAt: [-0.08, 0.14, 0.22],
    },
    tourPose: {
      pos: [0.35, 0.78, 6.32],
      lookAt: [0.0, 0.16, 0.26],
      orbitAmpX: 1.05,
      orbitAmpY: 0.20,
      orbitFreq: 0.46,
    },
  },
  {
    index: 3,
    id: 'verified-68',
    code: '04',
    labelEn: '04 68/68 Verified',
    labelVi: '04 Chuẩn 68/68 Live',
    shortEn: '04 Verified',
    shortVi: '04 Chuẩn 68',
    statusEn: '68/68 Live Verified Crown Halo locked — 10,989 CI Green & 0 SAST',
    statusVi: 'Vòng Vương Miện 68/68 Live hoàn tất — 10,989 CI Xanh & 0 SAST',
    consoleTag: 'PHASE 04 · 68/68 VERIFIED',
    consoleHeadline: '10,989 CI · ALL GREEN',
    consoleMetricA: '65/65 OPENAPI & DOCKER',
    consoleMetricB: '0 SAST · 0 WEBGL LEAKS',
    accentHex: '#22c55e',
    orbitSpeed: 0.30,
    shuttleSpeed: 0.64,
    beamIntensity: 0.92,
    surgeShieldStrength: 0,
    verifiedCrownStrength: 1.0,
    meshExpansion: 0.65,
    gestureEnergy: 0.70,
    cameraPose: {
      pos: [-0.08, 1.02, 6.54],
      lookAt: [-0.08, 0.22, 0.20],
    },
    tourPose: {
      pos: [-0.12, 1.18, 6.48],
      lookAt: [0.0, 0.28, 0.22],
      orbitAmpX: 0.88,
      orbitAmpY: 0.18,
      orbitFreq: 0.30,
    },
  },
] as const;

export const DOMAIN_SATELLITE_SPECS: readonly DomainSatelliteSpec[] = [
  {
    id: 'ai-rag',
    labelEn: 'AI & RAG',
    labelVi: 'AI & Hybrid RAG',
    metric: 'MRR 100% · 384d HNSW',
    workId: 'vectradoc-rag',
    systemsCount: 14,
    colorHex: '#38bdf8',
    shape: 'octahedron',
    orbitRadiusX: 2.48,
    orbitRadiusZ: 1.52,
    orbitY: 1.12,
    phaseOffset: 0.28,
    tiltRad: 0.16,
  },
  {
    id: 'distributed-dotnet',
    labelEn: 'Distributed .NET',
    labelVi: '.NET 10 Phân Tán',
    metric: '5,000+ RPS · P50 1.26ms',
    workId: 'aegispulse',
    systemsCount: 16,
    colorHex: '#6366f1',
    shape: 'dual-prism',
    orbitRadiusX: 2.86,
    orbitRadiusZ: 1.72,
    orbitY: 0.56,
    phaseOffset: 1.32,
    tiltRad: -0.14,
  },
  {
    id: 'aerospace-3d',
    labelEn: 'Aerospace 3D',
    labelVi: 'Hàng Không 3D',
    metric: '60 FPS · CNC + CFD Twin',
    workId: 'aeroforge-digital-twin',
    systemsCount: 10,
    colorHex: '#f97316',
    shape: 'delta-gyro',
    orbitRadiusX: 2.66,
    orbitRadiusZ: 1.62,
    orbitY: 1.28,
    phaseOffset: 2.38,
    tiltRad: 0.20,
  },
  {
    id: 'fintech-zk',
    labelEn: 'FinTech & ZK',
    labelVi: 'Tài Chính & ZK',
    metric: '139K RPS · Zero Double-Spend',
    workId: 'kestrel-hft-matching',
    systemsCount: 10,
    colorHex: '#10b981',
    shape: 'icosa-vault',
    orbitRadiusX: 2.74,
    orbitRadiusZ: 1.64,
    orbitY: 0.24,
    phaseOffset: 3.44,
    tiltRad: -0.18,
  },
  {
    id: 'physics-twin',
    labelEn: 'Physics Twin',
    labelVi: 'Bản Sao Vật Lý',
    metric: 'WebGL2 · Tokamak & FEA',
    workId: 'aurora-fusion-tokamak',
    systemsCount: 9,
    colorHex: '#f59e0b',
    shape: 'triaxial-atom',
    orbitRadiusX: 2.98,
    orbitRadiusZ: 1.78,
    orbitY: 0.94,
    phaseOffset: 4.50,
    tiltRad: 0.12,
  },
  {
    id: 'live-commerce',
    labelEn: 'Live Commerce',
    labelVi: 'Thương Mại Thực',
    metric: '700+ Stores · 68 Live Apps',
    workId: 'maison-vera',
    systemsCount: 9,
    colorHex: '#ec4899',
    shape: 'hex-diamond',
    orbitRadiusX: 2.42,
    orbitRadiusZ: 1.46,
    orbitY: 0.68,
    phaseOffset: 5.56,
    tiltRad: -0.12,
  },
] as const;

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
    surgeBlend: phase.surgeShieldStrength,
    crownBlend: phase.verifiedCrownStrength,
    meshBlend: phase.meshExpansion,
    gestureBlend: phase.gestureEnergy,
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
    surgeBlend: working.surgeBlend + (target.surgeShieldStrength - working.surgeBlend) * alpha,
    crownBlend: working.crownBlend + (target.verifiedCrownStrength - working.crownBlend) * alpha,
    meshBlend: working.meshBlend + (target.meshExpansion - working.meshBlend) * alpha,
    gestureBlend: working.gestureBlend + (target.gestureEnergy - working.gestureBlend) * alpha,
  };

  return { state: nextState, phaseChanged };
}
