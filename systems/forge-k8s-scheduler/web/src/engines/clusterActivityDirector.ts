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
export type AgvOperationMode =
  | "dock-stage"
  | "rack-handoff"
  | "evict-intercept"
  | "standby-charge";

export interface GantryKinematicsSnapshot {
  readonly phase: ClusterActivityPhaseId;
  // Primary Overhead Gantry Pod-Crane Alpha (FSDP / Heavy Intake & Rescue Hoist)
  readonly bridgeZ: number;
  readonly trolleyX: number;
  readonly hoistDrop: number;
  readonly clawOpen: number;
  readonly beamIntensity: number;
  readonly carriedPodVisible: boolean;
  readonly carriedPodPos: readonly [number, number, number];
  readonly carriedPodAccent: PodAccentTone;
  // Secondary Overhead Gantry Pod-Crane Beta (MIG / B200 Synchronized Placement & AGV Handoff)
  readonly secondaryBridgeZ: number;
  readonly secondaryTrolleyX: number;
  readonly secondaryHoistDrop: number;
  readonly secondaryClawOpen: number;
  readonly secondaryBeamIntensity: number;
  readonly secondaryPodVisible: boolean;
  readonly secondaryPodPos: readonly [number, number, number];
  readonly secondaryPodAccent: PodAccentTone;
  // Primary Floor Actor: Autonomous AGV GPU-Sled Shuttle Cart & Articulated Rack-Loader Fork
  readonly agvX: number;
  readonly agvZ: number;
  readonly agvYaw: number;
  readonly agvLiftHeight: number;
  readonly agvForkExtend: number;
  readonly agvSledVisible: boolean;
  readonly agvSledAccent: PodAccentTone;
  readonly agvMode: AgvOperationMode;
  readonly agvWheelSpin: number;
  // Overhead Optical Thermal-Scan Rail
  readonly thermalScanX: number;
  readonly thermalScanIntensity: number;
  // Cluster Staging, Eviction & Balance Telemetry
  readonly intakeQueueActive: readonly [boolean, boolean, boolean];
  readonly intakeScanProgress: number;
  readonly evictAlertPulse: number;
  readonly evictSourceNode: string | null;
  readonly evictTargetNode: string | null;
  readonly evictArcProgress: number;
  readonly crownSealGlow: number;
  readonly packEfficiencyPct: number;
}

const INTAKE_X = -4.68;
const INTAKE_Z = 2.64;
const SLED_LOAD_Z = 0.96;
const BRIDGE_HOIST_ORIGIN_Y = 5.12;
const SECONDARY_HOIST_ORIGIN_Y = 4.94;
const RACK_A_X = -4.35;
const RACK_B_X = -1.36;
const RACK_C_X = 1.36;
const RACK_D_X = 4.35;
const AGV_DOCK_X = 4.88;
const AGV_DOCK_Z = 2.48;
const AGV_AISLE_Z = 2.06;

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
      // Primary Crane Alpha approaches Pod Intake Staging Dock & locks lead azure GPU pod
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

      // Secondary Crane Beta stages an emerald MIG/B200 pod over Blackwell Rack-03 -> Rack-04 lane
      const betaSweep = smoothstep(0.0, 0.7, u);
      const secondaryTrolleyX = lerp(RACK_C_X, 3.25, betaSweep);
      const secondaryBridgeZ = lerp(0.82, 1.48, betaSweep);
      const secondaryHoistDrop = 1.18 + 0.42 * Math.sin(u * Math.PI);
      const secondaryPodVisible = u < 0.84;
      const secondaryPodY = SECONDARY_HOIST_ORIGIN_Y - secondaryHoistDrop - 0.30;

      // Autonomous AGV Sled Shuttle patrols gently beside the Control-Plane Kiosk prepping sled lift
      const agvPrep = smoothstep(0.0, 0.65, u);
      const agvX = lerp(AGV_DOCK_X, 4.64, agvPrep);
      const agvZ = lerp(AGV_DOCK_Z, 2.34, agvPrep);
      const agvYaw = lerp(-0.54, -0.42, agvPrep);
      const agvLiftHeight = lerp(0.36, 0.56, smoothstep(0.08, 0.72, u));
      const agvForkExtend = lerp(0.16, 0.34, smoothstep(0.15, 0.78, u));
      const agvWheelSpin = agvPrep * 3.8;

      // Optical Thermal-Scan Rail glides smoothly across all 4 GPU racks
      const thermalScanX = Math.sin(t * 0.85 + u * Math.PI) * 4.35;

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
        secondaryBridgeZ,
        secondaryTrolleyX,
        secondaryHoistDrop,
        secondaryClawOpen: secondaryPodVisible ? 0.1 : 0.75,
        secondaryBeamIntensity: 0.48 + 0.22 * Math.sin(t * 2.2),
        secondaryPodVisible,
        secondaryPodPos: [secondaryTrolleyX, secondaryPodY, secondaryBridgeZ],
        secondaryPodAccent: "emerald",
        agvX,
        agvZ,
        agvYaw,
        agvLiftHeight,
        agvForkExtend,
        agvSledVisible: true,
        agvSledAccent: "azure",
        agvMode: "dock-stage",
        agvWheelSpin,
        thermalScanX,
        thermalScanIntensity: 0.68,
        intakeQueueActive: [true, !carriedPodVisible, true],
        intakeScanProgress: scanProgress,
        evictAlertPulse: 0,
        evictSourceNode: null,
        evictTargetNode: null,
        evictArcProgress: 0,
        crownSealGlow: 0.08,
        packEfficiencyPct: lerp(84.2, 87.8, u),
      };
    }

    case "binpack": {
      // Primary Crane Alpha transports emerald FSDP pod across central AZ-1B & seats cleanly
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

      // Secondary Crane Beta synchronizes above right-aisle AGV handoff -> seats MIG/B200 pod in Rack-03
      const betaHandoff = smoothstep(0.0, 0.34, u);
      const betaSeat = smoothstep(0.38, 0.84, u);
      const secondaryTrolleyX =
        u < 0.38
          ? lerp(4.32, 4.10, betaHandoff)
          : lerp(4.10, RACK_C_X, betaSeat);
      const secondaryBridgeZ =
        u < 0.38
          ? lerp(2.08, 1.94, betaHandoff)
          : lerp(1.94, SLED_LOAD_Z, betaSeat);
      const secondaryHoistDrop =
        u < 0.36
          ? lerp(1.92, 2.48, betaHandoff)
          : u < 0.78
            ? lerp(2.48, 1.48, Math.sin(betaSeat * Math.PI))
            : lerp(1.60, 2.86, smoothstep(0.74, 0.96, u));
      const secondaryPodVisible = u < 0.92;
      const secondaryPodY = SECONDARY_HOIST_ORIGIN_Y - secondaryHoistDrop - 0.30;

      // Autonomous AGV Sled Shuttle:
      // 0.00..0.38 (frames heroically beside Kiosk in Tour Stop 01!): extends scissor-lift & rack-loader fork
      // 0.38..1.00: glides smoothly along main aisle rail (z = 2.06) to Rack-03 B200 bay for direct sled transfer
      const stageLift = smoothstep(0.0, 0.26, u);
      const aisleCruise = smoothstep(0.38, 0.88, u);
      const agvX =
        u < 0.38
          ? lerp(4.74, 4.52, stageLift)
          : lerp(4.52, 1.65, aisleCruise);
      const agvZ =
        u < 0.38
          ? lerp(2.38, 2.22, stageLift)
          : lerp(2.22, AGV_AISLE_Z, aisleCruise);
      const agvYaw =
        u < 0.38
          ? lerp(-0.56, -0.44, stageLift)
          : lerp(-0.44, 0.04, aisleCruise);
      const agvLiftHeight =
        u < 0.38
          ? lerp(0.54, 0.84, stageLift)
          : u < 0.75
            ? lerp(0.84, 0.44, smoothstep(0.38, 0.65, u))
            : lerp(0.44, 0.74, smoothstep(0.75, 0.96, u));
      const agvForkExtend =
        u < 0.38
          ? lerp(0.32, 0.56, stageLift)
          : u < 0.75
            ? lerp(0.56, 0.16, smoothstep(0.38, 0.62, u))
            : lerp(0.16, 0.48, smoothstep(0.76, 0.96, u));
      const agvWheelSpin = stageLift * 1.6 + aisleCruise * 16.5;

      // Optical Thermal-Scan Rail tracks central AZ-1B bin-packing zone
      const thermalScanX = lerp(-2.1, 2.35, 0.5 + 0.5 * Math.sin(u * Math.PI * 2));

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
        secondaryBridgeZ,
        secondaryTrolleyX,
        secondaryHoistDrop,
        secondaryClawOpen: secondaryPodVisible ? 0.08 : 0.82,
        secondaryBeamIntensity: 0.88,
        secondaryPodVisible,
        secondaryPodPos: [secondaryTrolleyX, secondaryPodY, secondaryBridgeZ],
        secondaryPodAccent: "azure",
        agvX,
        agvZ,
        agvYaw,
        agvLiftHeight,
        agvForkExtend,
        agvSledVisible: true,
        agvSledAccent: "emerald",
        agvMode: "rack-handoff",
        agvWheelSpin,
        thermalScanX,
        thermalScanIntensity: 0.86,
        intakeQueueActive: [true, false, true],
        intakeScanProgress: 0.35 + 0.25 * Math.sin(t * 2.0),
        evictAlertPulse: 0,
        evictSourceNode: null,
        evictTargetNode: null,
        evictArcProgress: 0,
        crownSealGlow: lerp(0.14, 0.42, u),
        packEfficiencyPct: lerp(88.4, 96.4, u),
      };
    }

    case "evict": {
      // Primary Crane Alpha rescues amber-flagged pod from hot Rack-01 A1 -> healthy Blackwell Rack-03 C2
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

      // Secondary Crane Beta clears standby Rack-04 / prepares B200 landing bay
      const betaShift = smoothstep(0.0, 0.65, u);
      const secondaryTrolleyX = lerp(RACK_C_X, RACK_D_X, betaShift);
      const secondaryBridgeZ = 1.48;
      const secondaryHoistDrop = lerp(1.25, 2.05, Math.sin(betaShift * Math.PI));
      const secondaryPodVisible = u > 0.22 && u < 0.86;
      const secondaryPodY = SECONDARY_HOIST_ORIGIN_Y - secondaryHoistDrop - 0.30;

      // Autonomous AGV Sled Shuttle intercepts along main aisle rail (z = 2.06) to assist Rack-01 cold-swap
      const intercept = smoothstep(0.0, 0.42, u);
      const transfer = smoothstep(0.42, 0.88, u);
      const agvX =
        u < 0.42
          ? lerp(1.85, -2.55, intercept)
          : lerp(-2.55, 0.65, transfer);
      const agvZ = AGV_AISLE_Z;
      const agvYaw =
        u < 0.42
          ? lerp(0.04, 0.26, intercept)
          : lerp(0.26, -0.06, transfer);
      const agvLiftHeight = lerp(0.38, 0.76, smoothstep(0.2, 0.55, u));
      const agvForkExtend = lerp(0.12, 0.48, smoothstep(0.24, 0.62, u));
      const agvWheelSpin = intercept * 22.0 + transfer * 15.0;

      // Optical Thermal-Scan Rail locks high-intensity scan onto overheating Rack-01
      const thermalScanX = lerp(RACK_A_X, RACK_A_X + 0.55 * Math.sin(t * 4.5), 0.75);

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
        secondaryBridgeZ,
        secondaryTrolleyX,
        secondaryHoistDrop,
        secondaryClawOpen: secondaryPodVisible ? 0.1 : 0.74,
        secondaryBeamIntensity: 0.74,
        secondaryPodVisible,
        secondaryPodPos: [secondaryTrolleyX, secondaryPodY, secondaryBridgeZ],
        secondaryPodAccent: u < 0.65 ? "amber" : "emerald",
        agvX,
        agvZ,
        agvYaw,
        agvLiftHeight,
        agvForkExtend,
        agvSledVisible: true,
        agvSledAccent: u < 0.78 ? "amber" : "emerald",
        agvMode: "evict-intercept",
        agvWheelSpin,
        thermalScanX,
        thermalScanIntensity: 1.0,
        intakeQueueActive: [true, false, false],
        intakeScanProgress: 0.2,
        evictAlertPulse: clamp01(alertWave * alertFade),
        evictSourceNode: "gpu-h100-a1",
        evictTargetNode: "gpu-b200-c2",
        evictArcProgress: rescue,
        crownSealGlow: lerp(0.05, 0.25, place),
        packEfficiencyPct: lerp(89.1, 95.2, u),
      };
    }

    case "optimal":
    default: {
      // Symmetrical balanced parking for Primary Crane Alpha & Secondary Crane Beta
      const settle = smoothstep(0.0, 0.35, u);
      const trolleyX = lerp(RACK_C_X, 0.0, settle);
      const bridgeZ = lerp(SLED_LOAD_Z, 1.12, settle);
      const hoistDrop = lerp(1.35, 0.82, settle);
      const crownPulse = 0.86 + 0.14 * Math.sin(t * 2.8);
      const crownSealGlow = clamp01(lerp(0.45, 1.0, smoothstep(0.0, 0.3, u)) * crownPulse);

      const secondaryTrolleyX = lerp(RACK_D_X, 2.72, settle);
      const secondaryBridgeZ = lerp(1.48, 1.56, settle);
      const secondaryHoistDrop = lerp(1.4, 0.92, settle);

      // Autonomous AGV Sled Shuttle returns gracefully to illuminated Kiosk docking pad
      const dockReturn = smoothstep(0.0, 0.45, u);
      const agvX = lerp(2.15, AGV_DOCK_X, dockReturn);
      const agvZ = lerp(AGV_AISLE_Z, AGV_DOCK_Z, dockReturn);
      const agvYaw = lerp(-0.08, -0.32, dockReturn);
      const agvLiftHeight = lerp(0.48, 0.22, dockReturn);
      const agvForkExtend = lerp(0.28, 0.06, dockReturn);
      const agvWheelSpin = dockReturn * 12.5;

      // Calm full-aisle emerald verification sweep
      const thermalScanX = Math.sin(t * 0.65) * 4.25;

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
        secondaryBridgeZ,
        secondaryTrolleyX,
        secondaryHoistDrop,
        secondaryClawOpen: 0.36,
        secondaryBeamIntensity: 0.36 * crownPulse,
        secondaryPodVisible: false,
        secondaryPodPos: [
          secondaryTrolleyX,
          SECONDARY_HOIST_ORIGIN_Y - secondaryHoistDrop - 0.30,
          secondaryBridgeZ,
        ],
        secondaryPodAccent: "emerald",
        agvX,
        agvZ,
        agvYaw,
        agvLiftHeight,
        agvForkExtend,
        agvSledVisible: true,
        agvSledAccent: "emerald",
        agvMode: "standby-charge",
        agvWheelSpin,
        thermalScanX,
        thermalScanIntensity: 0.52 * crownPulse,
        intakeQueueActive: [false, true, false],
        intakeScanProgress: 0.5,
        evictAlertPulse: 0,
        evictSourceNode: null,
        evictTargetNode: null,
        evictArcProgress: 0,
        crownSealGlow,
        packEfficiencyPct: 99.2,
      };
    }
  }
}
