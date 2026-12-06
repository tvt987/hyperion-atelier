export type ClusterActivityPhaseId = "intake" | "binpack" | "evict" | "optimal";

export const CLUSTER_ACTIVITY_PHASES: readonly ClusterActivityPhaseId[] = [
  "intake",
  "binpack",
  "evict",
  "optimal",
] as const;

export const PHASE_DURATION_SECONDS = 7.5;
export const MAX_SIM_DT = 0.05;

export interface ClusterActivityState {
  readonly phase: ClusterActivityPhaseId;
  readonly phaseIndex: number;
  readonly phaseElapsed: number;
  readonly phaseProgress: number;
  readonly autoCycle: boolean;
  readonly totalTime: number;
}

export type PodAccentTone = "azure" | "emerald" | "amber";
export type CommanderArmMode = "console" | "point" | "alert" | "salute";

export interface GantryKinematicsSnapshot {
  readonly phase: ClusterActivityPhaseId;
  readonly bridgeZ: number;
  readonly trolleyX: number;
  readonly hoistDrop: number;
  readonly clawOpen: number;
  readonly beamIntensity: number;
  readonly carriedPodVisible: boolean;
  readonly carriedPodPos: readonly [number, number, number];
  readonly carriedPodAccent: PodAccentTone;
  readonly intakeQueueActive: readonly [boolean, boolean, boolean];
  readonly intakeScanProgress: number;
  readonly evictAlertPulse: number;
  readonly evictSourceNode: string | null;
  readonly evictTargetNode: string | null;
  readonly evictArcProgress: number;
  readonly crownSealGlow: number;
  readonly commanderLookTargetX: number;
  readonly commanderRightArmMode: CommanderArmMode;
  readonly commanderLeftArmLift: number;
  readonly packEfficiencyPct: number;
}

const INTAKE_X = -4.68;
const INTAKE_Z = 2.52;
const SLED_LOAD_Z = 0.96;
const BRIDGE_HOIST_ORIGIN_Y = 5.12;
const RACK_A_X = -4.35;
const RACK_B_X = -1.36;
const RACK_C_X = 1.36;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clampActivityDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  return rawDt > MAX_SIM_DT ? MAX_SIM_DT : rawDt;
}

export function getPhaseIndex(phase: ClusterActivityPhaseId): number {
  const idx = CLUSTER_ACTIVITY_PHASES.indexOf(phase);
  return idx >= 0 ? idx : 0;
}

export function createClusterActivityState(
  initialPhase: ClusterActivityPhaseId = "intake",
  autoCycle = true
): ClusterActivityState {
  const phaseIndex = getPhaseIndex(initialPhase);
  return {
    phase: CLUSTER_ACTIVITY_PHASES[phaseIndex],
    phaseIndex,
    phaseElapsed: 0,
    phaseProgress: 0,
    autoCycle,
    totalTime: 0,
  };
}

export function selectActivityPhase(
  state: ClusterActivityState,
  phase: ClusterActivityPhaseId,
  keepAutoCycle = false
): ClusterActivityState {
  const phaseIndex = getPhaseIndex(phase);
  return {
    phase: CLUSTER_ACTIVITY_PHASES[phaseIndex],
    phaseIndex,
    phaseElapsed: 0,
    phaseProgress: 0,
    autoCycle: keepAutoCycle ? state.autoCycle : false,
    totalTime: state.totalTime,
  };
}

export function toggleActivityAutoCycle(
  state: ClusterActivityState,
  nextAutoCycle?: boolean
): ClusterActivityState {
  const resolved = typeof nextAutoCycle === "boolean" ? nextAutoCycle : !state.autoCycle;
  return {
    ...state,
    autoCycle: resolved,
  };
}

export function stepClusterActivity(
  state: ClusterActivityState,
  rawDt: number,
  isPlaying = true
): ClusterActivityState {
  const dt = clampActivityDt(rawDt);
  if (!isPlaying || dt === 0) {
    return state;
  }

  let nextElapsed = state.phaseElapsed + dt;
  let nextIndex = state.phaseIndex;
  const nextTotalTime = state.totalTime + dt;

  if (state.autoCycle) {
    while (nextElapsed >= PHASE_DURATION_SECONDS) {
      nextElapsed -= PHASE_DURATION_SECONDS;
      nextIndex = (nextIndex + 1) % CLUSTER_ACTIVITY_PHASES.length;
    }
  } else if (nextElapsed >= PHASE_DURATION_SECONDS) {
    nextElapsed = nextElapsed % PHASE_DURATION_SECONDS;
  }

  return {
    phase: CLUSTER_ACTIVITY_PHASES[nextIndex],
    phaseIndex: nextIndex,
    phaseElapsed: nextElapsed,
    phaseProgress: clamp01(nextElapsed / PHASE_DURATION_SECONDS),
    autoCycle: state.autoCycle,
    totalTime: nextTotalTime,
  };
}

export function evaluateClusterKinematics(
  state: ClusterActivityState
): GantryKinematicsSnapshot {
  const u = clamp01(state.phaseProgress);
  const t = state.totalTime;

  switch (state.phase) {
    case "intake": {
      const approach = smoothstep(0.0, 0.32, u);
      const descend = smoothstep(0.28, 0.72, u);
      const preLift = smoothstep(0.76, 1.0, u);

      const trolleyX = lerp(-2.6, INTAKE_X, approach);
      const bridgeZ = lerp(1.65, INTAKE_Z, approach);
      const hoistDrop = lerp(1.35, 3.62, descend) - preLift * 0.78;
      const beamIntensity = 0.25 + 0.65 * smoothstep(0.3, 0.68, u);
      const clawOpen = lerp(0.85, 0.08, smoothstep(0.55, 0.82, u));
      const carriedPodVisible = u >= 0.76;
      const podY = BRIDGE_HOIST_ORIGIN_Y - hoistDrop - 0.34;
      const scanProgress = 0.5 + 0.5 * Math.sin(t * 2.4 + u * Math.PI * 2);

      return {
        phase: "intake",
        bridgeZ,
        trolleyX,
        hoistDrop,
        clawOpen,
        beamIntensity,
        carriedPodVisible,
        carriedPodPos: [trolleyX, podY, bridgeZ],
        carriedPodAccent: "azure",
        intakeQueueActive: [true, !carriedPodVisible, true],
        intakeScanProgress: scanProgress,
        evictAlertPulse: 0,
        evictSourceNode: null,
        evictTargetNode: null,
        evictArcProgress: 0,
        crownSealGlow: 0.08,
        commanderLookTargetX: trolleyX * 0.65,
        commanderRightArmMode: "console",
        commanderLeftArmLift: 0.28 + 0.14 * Math.sin(t * 1.9),
        packEfficiencyPct: lerp(84.2, 87.8, u),
      };
    }

    case "binpack": {
      // Immediately showcase active mid-air luminous GPU pod transport over central AZ-1B racks
      const transit = smoothstep(0.0, 0.48, u);
      const seat = smoothstep(0.44, 0.74, u);
      const retract = smoothstep(0.78, 1.0, u);

      const trolleyX =
        u < 0.78
          ? lerp(-2.75, RACK_B_X, transit)
          : lerp(RACK_B_X, RACK_C_X, retract);
      const bridgeZ = lerp(1.62, SLED_LOAD_Z, transit);

      const cruiseDrop = 1.56 + 0.16 * Math.sin(transit * Math.PI);
      const loweredDrop = 3.06;
      const hoistDrop =
        u < 0.44
          ? cruiseDrop
          : u < 0.78
            ? lerp(cruiseDrop, loweredDrop, seat)
            : lerp(loweredDrop, 1.24, retract);

      const carriedPodVisible = u < 0.78;
      const podY = BRIDGE_HOIST_ORIGIN_Y - hoistDrop - 0.34;
      const clawOpen = u < 0.7 ? 0.05 : lerp(0.05, 0.85, smoothstep(0.7, 0.88, u));
      const beamIntensity = u < 0.8 ? 0.95 : lerp(0.95, 0.32, retract);

      return {
        phase: "binpack",
        bridgeZ,
        trolleyX,
        hoistDrop,
        clawOpen,
        beamIntensity,
        carriedPodVisible,
        carriedPodPos: [trolleyX, podY, bridgeZ],
        carriedPodAccent: "emerald",
        intakeQueueActive: [true, false, true],
        intakeScanProgress: 0.35 + 0.25 * Math.sin(t * 2.0),
        evictAlertPulse: 0,
        evictSourceNode: null,
        evictTargetNode: null,
        evictArcProgress: 0,
        crownSealGlow: lerp(0.14, 0.42, u),
        commanderLookTargetX: trolleyX,
        commanderRightArmMode: "point",
        commanderLeftArmLift: 0.78 + 0.1 * Math.sin(t * 2.6),
        packEfficiencyPct: lerp(88.4, 96.4, u),
      };
    }

    case "evict": {
      const acquire = smoothstep(0.0, 0.24, u);
      const rescue = smoothstep(0.24, 0.74, u);
      const place = smoothstep(0.72, 0.94, u);

      const trolleyX =
        u < 0.24
          ? lerp(RACK_B_X, RACK_A_X, acquire)
          : lerp(RACK_A_X, RACK_C_X, rescue);
      const bridgeZ = SLED_LOAD_Z;

      const hoistDrop =
        u < 0.24
          ? lerp(1.35, 2.04, acquire)
          : u < 0.72
            ? lerp(2.04, 1.22, Math.sin(rescue * Math.PI))
            : lerp(1.55, 3.04, place);

      const carriedPodVisible = u >= 0.14 && u <= 0.95;
      const podY = BRIDGE_HOIST_ORIGIN_Y - hoistDrop - 0.34;
      const alertWave = 0.62 + 0.38 * Math.sin(t * 7.2);
      const alertFade = 1 - 0.55 * smoothstep(0.75, 1.0, u);

      return {
        phase: "evict",
        bridgeZ,
        trolleyX,
        hoistDrop,
        clawOpen: carriedPodVisible ? 0.06 : 0.78,
        beamIntensity: 0.96,
        carriedPodVisible,
        carriedPodPos: [trolleyX, podY, bridgeZ],
        carriedPodAccent: u < 0.8 ? "amber" : "emerald",
        intakeQueueActive: [true, false, false],
        intakeScanProgress: 0.2,
        evictAlertPulse: clamp01(alertWave * alertFade),
        evictSourceNode: "gpu-h100-a1",
        evictTargetNode: "gpu-b200-c2",
        evictArcProgress: rescue,
        crownSealGlow: lerp(0.05, 0.25, place),
        commanderLookTargetX: trolleyX,
        commanderRightArmMode: "alert",
        commanderLeftArmLift: 0.84 + 0.08 * Math.sin(t * 4.2),
        packEfficiencyPct: lerp(89.1, 95.2, u),
      };
    }

    case "optimal":
    default: {
      const settle = smoothstep(0.0, 0.35, u);
      const trolleyX = lerp(RACK_C_X, 0.0, settle);
      const bridgeZ = lerp(SLED_LOAD_Z, 1.12, settle);
      const hoistDrop = lerp(1.35, 0.82, settle);
      const crownPulse = 0.86 + 0.14 * Math.sin(t * 2.8);
      const crownSealGlow = clamp01(lerp(0.45, 1.0, smoothstep(0.0, 0.3, u)) * crownPulse);

      return {
        phase: "optimal",
        bridgeZ,
        trolleyX,
        hoistDrop,
        clawOpen: 0.32,
        beamIntensity: 0.44 * crownPulse,
        carriedPodVisible: false,
        carriedPodPos: [0, BRIDGE_HOIST_ORIGIN_Y - hoistDrop - 0.34, bridgeZ],
        carriedPodAccent: "emerald",
        intakeQueueActive: [false, true, false],
        intakeScanProgress: 0.5,
        evictAlertPulse: 0,
        evictSourceNode: null,
        evictTargetNode: null,
        evictArcProgress: 0,
        crownSealGlow,
        commanderLookTargetX: 0.35 * Math.sin(t * 0.9),
        commanderRightArmMode: "salute",
        commanderLeftArmLift: 0.56 + 0.08 * Math.sin(t * 2.0),
        packEfficiencyPct: 99.2,
      };
    }
  }
}
