/**
 * Synapse Robotics IK — Pure TypeScript 6-DOF Kinematics, DLS/FABRIK IK,
 * Yoshikawa Manipulability Ellipsoid, Collision-Free Minimum-Jerk Trajectory Planner
 * & Joint Torque Thermal Dynamics Engine.
 *
 * Exact 1:1 deterministic computational twin of services/robotics-ik-python/app/kinematics.py.
 */

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;
export const GRAVITY_M_S2 = 9.80665;
export const AMBIENT_TEMP_C = 28.0;
export const MAX_WINDING_TEMP_C = 110.0;

export type Vec3 = [number, number, number];
export type Vec6 = [number, number, number, number, number, number];
export type Mat3 = [Vec3, Vec3, Vec3];
export type Mat4 = [
  [number, number, number, number],
  [number, number, number, number],
  [number, number, number, number],
  [number, number, number, number],
];

export type SolverMode = 'dls' | 'fabrik_hybrid';
export type TrajectoryProfile = 'quintic' | 'cubic';
export type SingularityStatus = 'nominal' | 'caution' | 'critical';
export type TorqueStatus = 'nominal' | 'elevated' | 'overload';

export interface JointSpec {
  readonly index: number;
  readonly id: string;
  readonly name: string;
  readonly rosName: string;
  readonly aM: number;
  readonly dM: number;
  readonly alphaRad: number;
  readonly thetaOffsetRad: number;
  readonly minDeg: number;
  readonly maxDeg: number;
  readonly maxVelDegS: number;
  readonly peakTorqueNm: number;
  readonly continuousTorqueNm: number;
  readonly linkMassKg: number;
  readonly inertiaKgM2: number;
  readonly viscousFriction: number;
  readonly ktNmPerA: number;
  readonly windingResistanceOhm: number;
  readonly thermalResistanceCPerW: number;
}

export const COBOT_JOINTS: readonly JointSpec[] = [
  {
    index: 0,
    id: 'J1',
    name: 'J1 Base Yaw',
    rosName: 'shoulder_pan_joint',
    aM: 0.0,
    dM: 0.18,
    alphaRad: Math.PI / 2,
    thetaOffsetRad: 0.0,
    minDeg: -180,
    maxDeg: 180,
    maxVelDegS: 180,
    peakTorqueNm: 150.0,
    continuousTorqueNm: 97.5,
    linkMassKg: 3.7,
    inertiaKgM2: 0.18,
    viscousFriction: 0.42,
    ktNmPerA: 12.5,
    windingResistanceOhm: 0.48,
    thermalResistanceCPerW: 0.95,
  },
  {
    index: 1,
    id: 'J2',
    name: 'J2 Shoulder Pitch',
    rosName: 'shoulder_lift_joint',
    aM: 0.425,
    dM: 0.0,
    alphaRad: 0.0,
    thetaOffsetRad: 0.0,
    minDeg: -180,
    maxDeg: 180,
    maxVelDegS: 180,
    peakTorqueNm: 150.0,
    continuousTorqueNm: 97.5,
    linkMassKg: 8.39,
    inertiaKgM2: 0.46,
    viscousFriction: 0.55,
    ktNmPerA: 12.5,
    windingResistanceOhm: 0.48,
    thermalResistanceCPerW: 0.95,
  },
  {
    index: 2,
    id: 'J3',
    name: 'J3 Elbow Pitch',
    rosName: 'elbow_joint',
    aM: 0.392,
    dM: 0.0,
    alphaRad: 0.0,
    thetaOffsetRad: 0.0,
    minDeg: -180,
    maxDeg: 180,
    maxVelDegS: 180,
    peakTorqueNm: 150.0,
    continuousTorqueNm: 97.5,
    linkMassKg: 2.33,
    inertiaKgM2: 0.22,
    viscousFriction: 0.38,
    ktNmPerA: 11.0,
    windingResistanceOhm: 0.52,
    thermalResistanceCPerW: 1.05,
  },
  {
    index: 3,
    id: 'J4',
    name: 'J4 Wrist 1 Pitch',
    rosName: 'wrist_1_joint',
    aM: 0.0,
    dM: 0.133,
    alphaRad: Math.PI / 2,
    thetaOffsetRad: 0.0,
    minDeg: -180,
    maxDeg: 180,
    maxVelDegS: 180,
    peakTorqueNm: 28.0,
    continuousTorqueNm: 18.2,
    linkMassKg: 1.22,
    inertiaKgM2: 0.045,
    viscousFriction: 0.14,
    ktNmPerA: 4.2,
    windingResistanceOhm: 1.15,
    thermalResistanceCPerW: 1.35,
  },
  {
    index: 4,
    id: 'J5',
    name: 'J5 Wrist 2 Yaw',
    rosName: 'wrist_2_joint',
    aM: 0.0,
    dM: 0.1,
    alphaRad: -Math.PI / 2,
    thetaOffsetRad: 0.0,
    minDeg: -180,
    maxDeg: 180,
    maxVelDegS: 180,
    peakTorqueNm: 28.0,
    continuousTorqueNm: 18.2,
    linkMassKg: 1.22,
    inertiaKgM2: 0.038,
    viscousFriction: 0.12,
    ktNmPerA: 4.2,
    windingResistanceOhm: 1.15,
    thermalResistanceCPerW: 1.35,
  },
  {
    index: 5,
    id: 'J6',
    name: 'J6 Wrist 3 Roll',
    rosName: 'wrist_3_joint',
    aM: 0.0,
    dM: 0.095,
    alphaRad: 0.0,
    thetaOffsetRad: 0.0,
    minDeg: -180,
    maxDeg: 180,
    maxVelDegS: 180,
    peakTorqueNm: 28.0,
    continuousTorqueNm: 18.2,
    linkMassKg: 0.25,
    inertiaKgM2: 0.015,
    viscousFriction: 0.08,
    ktNmPerA: 3.8,
    windingResistanceOhm: 1.25,
    thermalResistanceCPerW: 1.45,
  },
];

export const MAX_REACH_M = 0.425 + 0.392 + 0.1 + 0.095;
export const DEFAULT_HOME_JOINTS_DEG: Vec6 = [15, 62, -78, -14, -78, 10];

export interface ForwardKinematicsResult {
  jointsDeg: Vec6;
  transforms: Mat4[];
  jointPositions: Vec3[];
  jointAxes: Vec3[];
  endEffectorPosition: Vec3;
  endEffectorEulerDeg: Vec3;
  endEffectorRotation: Mat3;
  endEffectorTransform: Mat4;
}

export interface ManipulabilityReport {
  yoshikawaW: number;
  translationalW: number;
  singularValues: number[];
  minSingularValue: number;
  conditionNumber: number;
  singularityStatus: SingularityStatus;
  ellipsoidRadii: Vec3;
  ellipsoidAxes: [Vec3, Vec3, Vec3];
}

export interface SolveIKOptions {
  targetPosition: Vec3;
  targetEulerDeg?: Vec3;
  seedJointsDeg?: Vec6;
  solverMode?: SolverMode;
  damping?: number;
  orientationWeight?: number;
  maxIterations?: number;
}

export interface SolveIKResult {
  solverMode: SolverMode;
  converged: boolean;
  reachableEstimate: boolean;
  iterations: number;
  jointsDeg: Vec6;
  positionErrorMm: number;
  orientationErrorDeg: number;
  endEffectorPosition: Vec3;
  endEffectorEulerDeg: Vec3;
  jointPositions: Vec3[];
  endEffectorTransform: Mat4;
  manipulability: ManipulabilityReport;
}

export interface JointDynamicsEntry {
  jointIndex: number;
  id: string;
  name: string;
  rosName: string;
  angleDeg: number;
  gravityTorqueNm: number;
  payloadTorqueNm: number;
  dynamicTorqueNm: number;
  totalTorqueNm: number;
  peakLimitNm: number;
  continuousLimitNm: number;
  utilizationPct: number;
  motorCurrentA: number;
  thermalLoadPct: number;
  windingTempC: number;
  status: TorqueStatus;
}

export interface JointDynamicsResult {
  payloadKg: number;
  totalElectricalPowerW: number;
  peakTorqueNm: number;
  maxUtilizationPct: number;
  maxThermalLoadPct: number;
  manipulability: ManipulabilityReport;
  joints: JointDynamicsEntry[];
}

export interface TrajectoryWaypoint {
  index: number;
  timeS: number;
  sParam: number;
  targetPosition: Vec3;
  endEffectorPosition: Vec3;
  jointsDeg: Vec6;
  jointPositions: Vec3[];
  jointVelocitiesDegS: Vec6;
  jointAccelerationsDegS2: Vec6;
  jointJerksDegS3: Vec6;
  jointTorquesNm: Vec6;
  jointWindingTempsC: Vec6;
  positionErrorMm: number;
  yoshikawaW: number;
  singularityStatus: SingularityStatus;
  clearanceM: number;
}

export interface PlanTrajectoryOptions {
  startPosition: Vec3;
  goalPosition: Vec3;
  startEulerDeg?: Vec3;
  goalEulerDeg?: Vec3;
  obstacleCenter: Vec3;
  obstacleRadiusM: number;
  safetyMarginM: number;
  durationS: number;
  samples: number;
  profile: TrajectoryProfile;
  payloadKg: number;
  solverMode: SolverMode;
  damping: number;
  seedJointsDeg?: Vec6;
  ambientTempC?: number;
}

export interface PlanTrajectoryResult {
  profile: TrajectoryProfile;
  durationS: number;
  samples: number;
  detourApplied: boolean;
  viaControlPoint: Vec3;
  collisionFree: boolean;
  minClearanceM: number;
  pathLengthM: number;
  peakJointVelocityDegS: number;
  peakJointJerkDegS3: number;
  peakTorqueNm: number;
  peakWindingTempC: number;
  totalEnergyJ: number;
  minManipulability: number;
  waypoints: TrajectoryWaypoint[];
}

export interface SolverComparisonResult {
  dls: SolveIKResult;
  fabrikHybrid: SolveIKResult;
  residualDeltaMm: number;
  iterationDelta: number;
  conditionNumberDelta: number;
  yoshikawaDelta: number;
  maxJointDeltaDeg: number;
  jointDeltasDeg: Vec6;
  recommendedSolver: SolverMode;
}

export interface CycleOptimizationCandidate {
  durationS: number;
  peakTorqueNm: number;
  maxUtilizationPct: number;
  peakWindingTempC: number;
  peakJointVelocityDegS: number;
  minClearanceMm: number;
  totalEnergyJ: number;
  collisionFree: boolean;
  feasible: boolean;
  safetyMarginScore: number;
}

export interface OptimizeCycleOptions {
  startPosition: Vec3;
  goalPosition: Vec3;
  obstacleCenter: Vec3;
  obstacleRadiusM: number;
  safetyMarginM: number;
  payloadKg: number;
  ambientTempC?: number;
  profile?: TrajectoryProfile;
  solverMode?: SolverMode;
  damping?: number;
  maxUtilLimitPct?: number;
  maxWindingTempC?: number;
  minClearanceMm?: number;
  candidateDurationsS?: readonly number[];
}

export interface OptimizeCycleResult {
  payloadKg: number;
  maxUtilLimitPct: number;
  maxWindingTempC: number;
  minClearanceMm: number;
  optimalDurationS: number;
  optimalPeakTorqueNm: number;
  optimalMaxUtilPct: number;
  optimalPeakTempC: number;
  optimalMinClearanceMm: number;
  allConstraintsSatisfied: boolean;
  candidates: CycleOptimizationCandidate[];
}

export interface UrdfRos2ExportBundle {
  robotName: string;
  urdfXml: string;
  ros2MoveitJson: string;
  ros2MoveitYaml: string;
  commissioningReportMd: string;
  dhTable: Array<{
    joint: string;
    rosName: string;
    aM: number;
    dM: number;
    alphaDeg: number;
    limitDeg: [number, number];
    peakTorqueNm: number;
    linkMassKg: number;
  }>;
}

export interface RoboticsScenarioInput {
  targetPosition: Vec3;
  targetEulerDeg: Vec3;
  startPosition: Vec3;
  goalPosition: Vec3;
  obstacleCenter: Vec3;
  obstacleRadiusM: number;
  safetyMarginM: number;
  durationS: number;
  samples: number;
  profile: TrajectoryProfile;
  solverMode: SolverMode;
  damping: number;
  orientationWeight: number;
  payloadKg: number;
  ambientTempC: number;
  robotName: string;
}

export interface RoboticsPreset {
  id: 'cleanroom_pick' | 'obstacle_vault' | 'heavy_pallet' | 'singularity_probe';
  input: RoboticsScenarioInput;
}

export type WaypointId = 'wp_pick' | 'wp_lift' | 'wp_inspect' | 'wp_vault' | 'wp_align' | 'wp_place';

export interface SelectableWaypoint {
  id: WaypointId;
  position: Vec3;
  eulerDeg: Vec3;
}

export const SELECTABLE_WAYPOINTS: readonly SelectableWaypoint[] = [
  { id: 'wp_pick', position: [0.44, -0.28, 0.34], eulerDeg: [180, 0, -24] },
  { id: 'wp_lift', position: [0.44, -0.22, 0.50], eulerDeg: [180, 4, -18] },
  { id: 'wp_inspect', position: [0.48, 0.0, 0.56], eulerDeg: [180, 10, 0] },
  { id: 'wp_vault', position: [0.36, 0.14, 0.64], eulerDeg: [175, -8, 18] },
  { id: 'wp_align', position: [0.46, 0.22, 0.48], eulerDeg: [180, 4, 20] },
  { id: 'wp_place', position: [0.44, 0.28, 0.38], eulerDeg: [180, 0, 24] },
];

export const ROBOTICS_PRESETS: readonly RoboticsPreset[] = [
  {
    id: 'cleanroom_pick',
    input: {
      targetPosition: [0.46, 0.16, 0.44],
      targetEulerDeg: [180, 0, 16],
      startPosition: [0.44, -0.28, 0.34],
      goalPosition: [0.44, 0.28, 0.38],
      obstacleCenter: [0.44, 0.0, 0.38],
      obstacleRadiusM: 0.10,
      safetyMarginM: 0.04,
      durationS: 3.2,
      samples: 33,
      profile: 'quintic',
      solverMode: 'dls',
      damping: 0.045,
      orientationWeight: 0.35,
      payloadKg: 2.5,
      ambientTempC: 28,
      robotName: 'synapse_cobot_6dof',
    },
  },
  {
    id: 'obstacle_vault',
    input: {
      targetPosition: [0.42, 0.26, 0.42],
      targetEulerDeg: [180, 5, 22],
      startPosition: [0.42, -0.30, 0.32],
      goalPosition: [0.42, 0.30, 0.36],
      obstacleCenter: [0.42, 0.0, 0.36],
      obstacleRadiusM: 0.135,
      safetyMarginM: 0.045,
      durationS: 3.6,
      samples: 37,
      profile: 'quintic',
      solverMode: 'fabrik_hybrid',
      damping: 0.04,
      orientationWeight: 0.3,
      payloadKg: 3.2,
      ambientTempC: 28,
      robotName: 'synapse_vault_6dof',
    },
  },
  {
    id: 'heavy_pallet',
    input: {
      targetPosition: [0.64, 0.12, 0.30],
      targetEulerDeg: [180, 0, 10],
      startPosition: [0.58, -0.24, 0.28],
      goalPosition: [0.62, 0.24, 0.32],
      obstacleCenter: [0.56, 0.0, 0.30],
      obstacleRadiusM: 0.09,
      safetyMarginM: 0.035,
      durationS: 4.0,
      samples: 33,
      profile: 'cubic',
      solverMode: 'dls',
      damping: 0.05,
      orientationWeight: 0.3,
      payloadKg: 8.5,
      ambientTempC: 34,
      robotName: 'synapse_heavy_6dof',
    },
  },
  {
    id: 'singularity_probe',
    input: {
      targetPosition: [0.76, 0.04, 0.46],
      targetEulerDeg: [180, 0, 0],
      startPosition: [0.52, -0.18, 0.44],
      goalPosition: [0.76, 0.06, 0.46],
      obstacleCenter: [0.44, 0.18, 0.36],
      obstacleRadiusM: 0.08,
      safetyMarginM: 0.03,
      durationS: 3.0,
      samples: 33,
      profile: 'quintic',
      solverMode: 'dls',
      damping: 0.075,
      orientationWeight: 0.45,
      payloadKg: 1.8,
      ambientTempC: 28,
      robotName: 'synapse_probe_6dof',
    },
  },
];

export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function vec3Add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function vec3Sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vec3Scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function vec3Dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vec3Cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vec3Norm(a: Vec3): number {
  return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
}

export function vec3Normalize(a: Vec3): Vec3 {
  const n = vec3Norm(a);
  if (n < 1e-12) return [0, 0, 1];
  return [a[0] / n, a[1] / n, a[2] / n];
}

export function mat4Identity(): Mat4 {
  return [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
}

export function mat4Mul(a: Mat4, b: Mat4): Mat4 {
  const out: number[][] = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  for (let i = 0; i < 4; i++) {
    const [a0, a1, a2, a3] = a[i];
    for (let j = 0; j < 4; j++) {
      out[i][j] = a0 * b[0][j] + a1 * b[1][j] + a2 * b[2][j] + a3 * b[3][j];
    }
  }
  return out as Mat4;
}

export function dhMatrix(a: number, alpha: number, d: number, theta: number): Mat4 {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const ca = Math.cos(alpha);
  const sa = Math.sin(alpha);
  return [
    [ct, -st * ca, st * sa, a * ct],
    [st, ct * ca, -ct * sa, a * st],
    [0, sa, ca, d],
    [0, 0, 0, 1],
  ];
}

export function eulerZyxToRot(rollRad: number, pitchRad: number, yawRad: number): Mat3 {
  const cr = Math.cos(rollRad);
  const sr = Math.sin(rollRad);
  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  return [
    [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
    [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
    [-sp, cp * sr, cp * cr],
  ];
}

export function rotToEulerZyx(rot: Mat3): Vec3 {
  const sp = clamp(-rot[2][0], -1, 1);
  const pitch = Math.asin(sp);
  let roll: number;
  let yaw: number;
  if (Math.abs(Math.cos(pitch)) > 1e-6) {
    roll = Math.atan2(rot[2][1], rot[2][2]);
    yaw = Math.atan2(rot[1][0], rot[0][0]);
  } else {
    roll = Math.atan2(-rot[1][2], rot[1][1]);
    yaw = 0;
  }
  return [roll, pitch, yaw];
}

export function orientationErrorAxisAngle(rCurr: Mat3, rTarget: Mat3): Vec3 {
  const rErr: number[][] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      rErr[i][j] =
        rTarget[i][0] * rCurr[j][0] +
        rTarget[i][1] * rCurr[j][1] +
        rTarget[i][2] * rCurr[j][2];
    }
  }
  const trace = rErr[0][0] + rErr[1][1] + rErr[2][2];
  const cosTheta = clamp(0.5 * (trace - 1), -1, 1);
  const theta = Math.acos(cosTheta);

  if (theta < 1e-6) {
    return [
      0.5 * (rErr[2][1] - rErr[1][2]),
      0.5 * (rErr[0][2] - rErr[2][0]),
      0.5 * (rErr[1][0] - rErr[0][1]),
    ];
  }

  const sinTheta = Math.sin(theta);
  if (Math.abs(sinTheta) > 1e-5) {
    const scale = theta / (2 * sinTheta);
    return [
      scale * (rErr[2][1] - rErr[1][2]),
      scale * (rErr[0][2] - rErr[2][0]),
      scale * (rErr[1][0] - rErr[0][1]),
    ];
  }

  const c0: Vec3 = [rCurr[0][0], rCurr[1][0], rCurr[2][0]];
  const c1: Vec3 = [rCurr[0][1], rCurr[1][1], rCurr[2][1]];
  const c2: Vec3 = [rCurr[0][2], rCurr[1][2], rCurr[2][2]];
  const d0: Vec3 = [rTarget[0][0], rTarget[1][0], rTarget[2][0]];
  const d1: Vec3 = [rTarget[0][1], rTarget[1][1], rTarget[2][1]];
  const d2: Vec3 = [rTarget[0][2], rTarget[1][2], rTarget[2][2]];
  const e0 = vec3Cross(c0, d0);
  const e1 = vec3Cross(c1, d1);
  const e2 = vec3Cross(c2, d2);
  const raw: Vec3 = [
    0.5 * (e0[0] + e1[0] + e2[0]),
    0.5 * (e0[1] + e1[1] + e2[1]),
    0.5 * (e0[2] + e1[2] + e2[2]),
  ];
  const n = vec3Norm(raw);
  if (n > 1e-9) {
    return vec3Scale(raw, theta / n);
  }
  return [theta, 0, 0];
}

export function forwardKinematics(jointsDeg: readonly number[]): ForwardKinematicsResult {
  if (jointsDeg.length !== 6) {
    throw new Error(`Expected 6 joint angles, received ${jointsDeg.length}`);
  }
  const clampedDeg = COBOT_JOINTS.map((spec, i) =>
    clamp(jointsDeg[i], spec.minDeg, spec.maxDeg)
  ) as Vec6;

  const transforms: Mat4[] = [mat4Identity()];
  let tAcc = mat4Identity();

  for (let i = 0; i < 6; i++) {
    const spec = COBOT_JOINTS[i];
    const theta = clampedDeg[i] * DEG_TO_RAD + spec.thetaOffsetRad;
    const aMat = dhMatrix(spec.aM, spec.alphaRad, spec.dM, theta);
    tAcc = mat4Mul(tAcc, aMat);
    transforms.push(tAcc);
  }

  const jointPositions: Vec3[] = transforms.map((t) => [t[0][3], t[1][3], t[2][3]]);
  const jointAxes: Vec3[] = transforms.slice(0, 6).map((t) => [t[0][2], t[1][2], t[2][2]]);
  const eeT = transforms[6];
  const eeRot: Mat3 = [
    [eeT[0][0], eeT[0][1], eeT[0][2]],
    [eeT[1][0], eeT[1][1], eeT[1][2]],
    [eeT[2][0], eeT[2][1], eeT[2][2]],
  ];
  const [roll, pitch, yaw] = rotToEulerZyx(eeRot);

  return {
    jointsDeg: clampedDeg,
    transforms,
    jointPositions,
    jointAxes,
    endEffectorPosition: [eeT[0][3], eeT[1][3], eeT[2][3]],
    endEffectorEulerDeg: [roll * RAD_TO_DEG, pitch * RAD_TO_DEG, yaw * RAD_TO_DEG],
    endEffectorRotation: eeRot,
    endEffectorTransform: eeT,
  };
}

export function computeJacobian(fk: ForwardKinematicsResult): number[][] {
  const { jointPositions, jointAxes } = fk;
  const pE = jointPositions[6];
  const jac: number[][] = Array.from({ length: 6 }, () => [0, 0, 0, 0, 0, 0]);
  for (let j = 0; j < 6; j++) {
    const pJ = jointPositions[j];
    const zJ = jointAxes[j];
    const jv = vec3Cross(zJ, vec3Sub(pE, pJ));
    jac[0][j] = jv[0];
    jac[1][j] = jv[1];
    jac[2][j] = jv[2];
    jac[3][j] = zJ[0];
    jac[4][j] = zJ[1];
    jac[5][j] = zJ[2];
  }
  return jac;
}

export function matDet(matrix: number[][]): number {
  const n = matrix.length;
  const a = matrix.map((row) => [...row]);
  let det = 1;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(a[col][col]);
    for (let r = col + 1; r < n; r++) {
      const cand = Math.abs(a[r][col]);
      if (cand > maxVal) {
        maxVal = cand;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-15) return 0;
    if (pivotRow !== col) {
      const tmp = a[col];
      a[col] = a[pivotRow];
      a[pivotRow] = tmp;
      det = -det;
    }
    const piv = a[col][col];
    det *= piv;
    for (let r = col + 1; r < n; r++) {
      const factor = a[r][col] / piv;
      for (let c = col + 1; c < n; c++) {
        a[r][c] -= factor * a[col][c];
      }
    }
  }
  return det;
}

export function solveLinearSystem(aIn: number[][], bIn: number[]): number[] {
  const n = bIn.length;
  const a = aIn.map((row) => [...row]);
  const b = [...bIn];

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(a[col][col]);
    for (let r = col + 1; r < n; r++) {
      const cand = Math.abs(a[r][col]);
      if (cand > maxVal) {
        maxVal = cand;
        pivotRow = r;
      }
    }
    if (Math.abs(a[pivotRow][col]) < 1e-12) {
      a[pivotRow][col] = 1e-12;
    }
    if (pivotRow !== col) {
      const tmp = a[col];
      a[col] = a[pivotRow];
      a[pivotRow] = tmp;
      const tb = b[col];
      b[col] = b[pivotRow];
      b[pivotRow] = tb;
    }
    const piv = a[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = a[r][col] / piv;
      for (let c = col + 1; c < n; c++) {
        a[r][c] -= factor * a[col][c];
      }
      b[r] -= factor * b[col];
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let c = r + 1; c < n; c++) {
      s -= a[r][c] * x[c];
    }
    x[r] = s / a[r][r];
  }
  return x;
}

export function symmetricJacobiEigen(
  matrix: number[][],
  maxSweeps = 50
): { eigenvalues: number[]; eigenvectors: number[][] } {
  const n = matrix.length;
  const a = matrix.map((row) => [...row]);
  const v: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
  );

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOff = 0;
    let p = 0;
    let q = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const val = Math.abs(a[i][j]);
        if (val > maxOff) {
          maxOff = val;
          p = i;
          q = j;
        }
      }
    }
    if (maxOff < 1e-12) break;

    const app = a[p][p];
    const aqq = a[q][q];
    const apq = a[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t =
      tau >= 0
        ? 1 / (tau + Math.sqrt(1 + tau * tau))
        : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    a[p][p] = app - t * apq;
    a[q][q] = aqq + t * apq;
    a[p][q] = 0;
    a[q][p] = 0;

    for (let k = 0; k < n; k++) {
      if (k !== p && k !== q) {
        const akp = a[k][p];
        const akq = a[k][q];
        a[k][p] = c * akp - s * akq;
        a[p][k] = a[k][p];
        a[k][q] = s * akp + c * akq;
        a[q][k] = a[k][q];
      }
    }

    for (let k = 0; k < n; k++) {
      const vkp = v[k][p];
      const vkq = v[k][q];
      v[k][p] = c * vkp - s * vkq;
      v[k][q] = s * vkp + c * vkq;
    }
  }

  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[j][j] - a[i][i]);
  const eigenvalues = order.map((idx) => a[idx][idx]);
  const eigenvectors = Array.from({ length: n }, (_, row) => order.map((idx) => v[row][idx]));
  return { eigenvalues, eigenvectors };
}

export function computeManipulability(jac: number[][]): ManipulabilityReport {
  const jjt: number[][] = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 6; j++) {
      let sum = 0;
      for (let k = 0; k < 6; k++) sum += jac[i][k] * jac[j][k];
      jjt[i][j] = sum;
    }
  }

  const yoshikawaW = Math.sqrt(Math.max(0, matDet(jjt)));
  const eig6 = symmetricJacobiEigen(jjt);
  const singularValues = eig6.eigenvalues.map((ev) => Math.sqrt(Math.max(0, ev)));
  const sigmaMax = singularValues[0];
  const sigmaMin = singularValues[5];
  const conditionNumber = Math.min(999, sigmaMax / Math.max(sigmaMin, 1e-6));

  const jvJvt: number[][] = Array.from({ length: 3 }, () => [0, 0, 0]);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let sum = 0;
      for (let k = 0; k < 6; k++) sum += jac[i][k] * jac[j][k];
      jvJvt[i][j] = sum;
    }
  }
  const translationalW = Math.sqrt(Math.max(0, matDet(jvJvt)));
  const eig3 = symmetricJacobiEigen(jvJvt);
  const ellipsoidRadii: Vec3 = [
    roundTo(Math.sqrt(Math.max(0, eig3.eigenvalues[0])), 5),
    roundTo(Math.sqrt(Math.max(0, eig3.eigenvalues[1])), 5),
    roundTo(Math.sqrt(Math.max(0, eig3.eigenvalues[2])), 5),
  ];
  const ellipsoidAxes: [Vec3, Vec3, Vec3] = [
    [
      roundTo(eig3.eigenvectors[0][0], 5),
      roundTo(eig3.eigenvectors[1][0], 5),
      roundTo(eig3.eigenvectors[2][0], 5),
    ],
    [
      roundTo(eig3.eigenvectors[0][1], 5),
      roundTo(eig3.eigenvectors[1][1], 5),
      roundTo(eig3.eigenvectors[2][1], 5),
    ],
    [
      roundTo(eig3.eigenvectors[0][2], 5),
      roundTo(eig3.eigenvectors[1][2], 5),
      roundTo(eig3.eigenvectors[2][2], 5),
    ],
  ];

  let singularityStatus: SingularityStatus = 'nominal';
  if (yoshikawaW < 0.004 || sigmaMin < 0.025) {
    singularityStatus = 'critical';
  } else if (yoshikawaW < 0.018 || sigmaMin < 0.065) {
    singularityStatus = 'caution';
  }

  return {
    yoshikawaW: roundTo(yoshikawaW, 6),
    translationalW: roundTo(translationalW, 6),
    singularValues: singularValues.map((v) => roundTo(v, 5)),
    minSingularValue: roundTo(sigmaMin, 5),
    conditionNumber: roundTo(conditionNumber, 3),
    singularityStatus,
    ellipsoidRadii,
    ellipsoidAxes,
  };
}

export function fabrikGeometricWarmStart(
  targetPos: Vec3,
  targetRot: Mat3,
  elbowUp = true
): Vec6 {
  const z6: Vec3 = [targetRot[0][2], targetRot[1][2], targetRot[2][2]];
  const pWc = vec3Sub(targetPos, vec3Scale(z6, COBOT_JOINTS[5].dM));
  const xyDist = Math.hypot(pWc[0], pWc[1]);
  const d4 = COBOT_JOINTS[3].dM;
  const baseAngle = Math.atan2(pWc[1], pWc[0]);
  const q1 =
    xyDist > d4 + 0.02
      ? baseAngle + Math.asin(clamp(d4 / xyDist, -0.95, 0.95))
      : baseAngle;

  const l1 = COBOT_JOINTS[1].aM;
  const l2 = COBOT_JOINTS[2].aM;
  const rPlane = Math.max(
    0.05,
    xyDist > d4 ? Math.sqrt(Math.max(0, xyDist * xyDist - d4 * d4)) : xyDist
  );
  const zPlane = pWc[2] - COBOT_JOINTS[0].dM;

  const p0: [number, number] = [0, 0];
  let p1: [number, number] = [l1 * 0.5, elbowUp ? l1 * 0.866 : -l1 * 0.866];
  let p2: [number, number] = [p1[0] + l2 * 0.866, p1[1] - l2 * 0.5];
  let target2d: [number, number] = [rPlane, zPlane];

  const dist2d = Math.hypot(target2d[0], target2d[1]);
  if (dist2d >= l1 + l2 - 1e-4) {
    const scale = (l1 + l2 - 0.005) / Math.max(dist2d, 1e-6);
    target2d = [target2d[0] * scale, target2d[1] * scale];
  }

  for (let it = 0; it < 12; it++) {
    p2 = target2d;
    const dx = p1[0] - p2[0];
    const dz = p1[1] - p2[1];
    const d = Math.max(Math.hypot(dx, dz), 1e-9);
    p1 = [p2[0] + dx * (l2 / d), p2[1] + dz * (l2 / d)];

    const dx0 = p1[0] - p0[0];
    const dz0 = p1[1] - p0[1];
    const d0 = Math.max(Math.hypot(dx0, dz0), 1e-9);
    p1 = [p0[0] + dx0 * (l1 / d0), p0[1] + dz0 * (l1 / d0)];

    const dx1 = p2[0] - p1[0];
    const dz1 = p2[1] - p1[1];
    const d1 = Math.max(Math.hypot(dx1, dz1), 1e-9);
    p2 = [p1[0] + dx1 * (l2 / d1), p1[1] + dz1 * (l2 / d1)];
  }

  let q2 = Math.atan2(p1[1], p1[0]);
  const q23 = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
  let q3 = q23 - q2;
  if (elbowUp && q3 > 0) {
    const q2Alt = 2 * Math.atan2(target2d[1], target2d[0]) - q2;
    q2 = q2Alt;
    q3 = -q3;
  }

  const q4 = -(q2 + q3);
  const q5 = -Math.PI / 2;
  const q6 = 0;

  return [q1, q2, q3, q4, q5, q6].map((rad, i) => {
    const wrapped = ((((rad * RAD_TO_DEG + 180) % 360) + 360) % 360) - 180;
    return clamp(wrapped, COBOT_JOINTS[i].minDeg, COBOT_JOINTS[i].maxDeg);
  }) as Vec6;
}

interface DlsTrial {
  jointsDeg: Vec6;
  fk: ForwardKinematicsResult;
  jacobian: number[][];
  iterations: number;
  converged: boolean;
  positionErrorMm: number;
  orientationErrorDeg: number;
  score: number;
}

function runDlsFromSeed(
  targetPos: Vec3,
  targetRot: Mat3,
  seedDeg: Vec6,
  damping: number,
  orientationWeight: number,
  maxIterations: number,
  posTolM: number,
  oriTolRad: number
): DlsTrial {
  const qDeg = COBOT_JOINTS.map((spec, i) =>
    clamp(seedDeg[i], spec.minDeg, spec.maxDeg)
  ) as Vec6;
  let iterations = 0;
  let converged = false;
  let fk = forwardKinematics(qDeg);
  let jac = computeJacobian(fk);
  const wOri = clamp(orientationWeight, 0, 1);

  for (let it = 1; it <= maxIterations; it++) {
    iterations = it;
    fk = forwardKinematics(qDeg);
    const eP = vec3Sub(targetPos, fk.endEffectorPosition);
    const posErrM = vec3Norm(eP);
    const eO = orientationErrorAxisAngle(fk.endEffectorRotation, targetRot);
    const oriErrRad = vec3Norm(eO);
    const oriOk = wOri <= 1e-6 || oriErrRad <= oriTolRad;

    if (posErrM <= posTolM && oriOk) {
      converged = true;
      jac = computeJacobian(fk);
      break;
    }

    jac = computeJacobian(fk);
    const jEff: number[][] = [
      [...jac[0]],
      [...jac[1]],
      [...jac[2]],
      jac[3].map((x) => wOri * x),
      jac[4].map((x) => wOri * x),
      jac[5].map((x) => wOri * x),
    ];
    const errVec = [eP[0], eP[1], eP[2], wOri * eO[0], wOri * eO[1], wOri * eO[2]];

    const jjt: number[][] = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        let s = 0;
        for (let k = 0; k < 6; k++) s += jEff[r][k] * jEff[c][k];
        jjt[r][c] = s;
      }
    }

    const wProxy = Math.sqrt(Math.max(0, matDet(jjt)));
    let lamEff = damping;
    if (wProxy < 0.015) {
      const ratio = wProxy / 0.015;
      lamEff = Math.sqrt(damping * damping + (1 - ratio * ratio) * 0.0049);
    }
    const lamSq = lamEff * lamEff;
    for (let d = 0; d < 6; d++) jjt[d][d] += lamSq;

    const y = solveLinearSystem(jjt, errVec);
    let dqRad = Array.from({ length: 6 }, (_, col) => {
      let s = 0;
      for (let r = 0; r < 6; r++) s += jEff[r][col] * y[r];
      return s;
    });

    const maxDq = Math.max(...dqRad.map((x) => Math.abs(x)));
    if (maxDq > 0.35) {
      const scale = 0.35 / maxDq;
      dqRad = dqRad.map((x) => x * scale);
    }

    for (let j = 0; j < 6; j++) {
      qDeg[j] = clamp(qDeg[j] + dqRad[j] * RAD_TO_DEG, COBOT_JOINTS[j].minDeg, COBOT_JOINTS[j].maxDeg);
    }
  }

  fk = forwardKinematics(qDeg);
  const posErrM = vec3Norm(vec3Sub(targetPos, fk.endEffectorPosition));
  const oriErrRad = vec3Norm(orientationErrorAxisAngle(fk.endEffectorRotation, targetRot));
  const oriOk = wOri <= 1e-6 || oriErrRad <= oriTolRad;
  converged = posErrM <= posTolM && oriOk;
  jac = computeJacobian(fk);

  return {
    jointsDeg: qDeg,
    fk,
    jacobian: jac,
    iterations,
    converged,
    positionErrorMm: posErrM * 1000,
    orientationErrorDeg: oriErrRad * RAD_TO_DEG,
    score: posErrM + 0.12 * wOri * oriErrRad,
  };
}

export function solveInverseKinematics(options: SolveIKOptions): SolveIKResult {
  const {
    targetPosition,
    targetEulerDeg = [180, 0, 0],
    seedJointsDeg = DEFAULT_HOME_JOINTS_DEG,
    solverMode = 'dls',
    damping = 0.045,
    orientationWeight = 0.35,
    maxIterations = 90,
  } = options;

  const tRot = eulerZyxToRot(
    targetEulerDeg[0] * DEG_TO_RAD,
    targetEulerDeg[1] * DEG_TO_RAD,
    targetEulerDeg[2] * DEG_TO_RAD
  );
  const posTolM = 0.0015;
  const oriTolRad = 1.2 * DEG_TO_RAD;

  const candidates: Vec6[] =
    solverMode === 'fabrik_hybrid'
      ? [fabrikGeometricWarmStart(targetPosition, tRot, true), seedJointsDeg]
      : [seedJointsDeg];

  let best = runDlsFromSeed(
    targetPosition,
    tRot,
    candidates[0],
    damping,
    orientationWeight,
    maxIterations,
    posTolM,
    oriTolRad
  );

  if (!best.converged) {
    const extra: Vec6[] = [
      ...candidates.slice(1),
      fabrikGeometricWarmStart(targetPosition, tRot, true),
      fabrikGeometricWarmStart(targetPosition, tRot, false),
      DEFAULT_HOME_JOINTS_DEG,
    ];
    for (const cand of extra) {
      const trial = runDlsFromSeed(
        targetPosition,
        tRot,
        cand,
        damping,
        orientationWeight,
        maxIterations,
        posTolM,
        oriTolRad
      );
      if (trial.score < best.score) best = trial;
      if (best.converged) break;
    }
  }

  const manip = computeManipulability(best.jacobian);
  const reachDist = Math.sqrt(
    targetPosition[0] ** 2 +
      targetPosition[1] ** 2 +
      (targetPosition[2] - COBOT_JOINTS[0].dM) ** 2
  );
  const reachableEstimate = reachDist <= MAX_REACH_M - 0.02 && targetPosition[2] >= 0.02;

  return {
    solverMode,
    converged: best.converged,
    reachableEstimate,
    iterations: best.iterations,
    jointsDeg: best.jointsDeg.map((x) => roundTo(x, 4)) as Vec6,
    positionErrorMm: roundTo(best.positionErrorMm, 4),
    orientationErrorDeg: roundTo(best.orientationErrorDeg, 4),
    endEffectorPosition: best.fk.endEffectorPosition.map((x) => roundTo(x, 5)) as Vec3,
    endEffectorEulerDeg: best.fk.endEffectorEulerDeg.map((x) => roundTo(x, 3)) as Vec3,
    jointPositions: best.fk.jointPositions.map(
      (pt) => pt.map((c) => roundTo(c, 5)) as Vec3
    ),
    endEffectorTransform: best.fk.endEffectorTransform.map((row) =>
      row.map((v) => roundTo(v, 5))
    ) as Mat4,
    manipulability: manip,
  };
}

export function pointToSegmentDistance(point: Vec3, segA: Vec3, segB: Vec3): number {
  const ab = vec3Sub(segB, segA);
  const ap = vec3Sub(point, segA);
  const abLenSq = vec3Dot(ab, ab);
  if (abLenSq < 1e-12) return vec3Norm(ap);
  const t = clamp(vec3Dot(ap, ab) / abLenSq, 0, 1);
  const closest = vec3Add(segA, vec3Scale(ab, t));
  return vec3Norm(vec3Sub(point, closest));
}

export function computeArmObstacleClearance(
  jointPositions: readonly Vec3[],
  obstacleCenter: Vec3,
  obstacleRadiusM: number,
  safetyMarginM: number
): number {
  const rSafe = obstacleRadiusM + safetyMarginM;
  let minDist = 999;
  for (let i = 1; i < jointPositions.length - 1; i++) {
    const d = pointToSegmentDistance(obstacleCenter, jointPositions[i], jointPositions[i + 1]);
    if (d < minDist) minDist = d;
  }
  return minDist - rSafe;
}

export function computeJointDynamics(
  jointsDeg: readonly number[],
  payloadKg = 2.5,
  jointVelocitiesDegS?: readonly number[],
  jointAccelerationsDegS2?: readonly number[],
  ambientTempC = AMBIENT_TEMP_C
): JointDynamicsResult {
  const fk = forwardKinematics(jointsDeg);
  const jac = computeJacobian(fk);
  const manip = computeManipulability(jac);
  const { jointPositions, jointAxes } = fk;

  const velRad = Array.from({ length: 6 }, (_, i) =>
    jointVelocitiesDegS ? jointVelocitiesDegS[i] * DEG_TO_RAD : 0
  );
  const accRad = Array.from({ length: 6 }, (_, i) =>
    jointAccelerationsDegS2 ? jointAccelerationsDegS2[i] * DEG_TO_RAD : 0
  );

  const gVec: Vec3 = [0, 0, -GRAVITY_M_S2];
  const linkComs: Vec3[] = Array.from({ length: 6 }, (_, k) => [
    0.5 * (jointPositions[k][0] + jointPositions[k + 1][0]),
    0.5 * (jointPositions[k][1] + jointPositions[k + 1][1]),
    0.5 * (jointPositions[k][2] + jointPositions[k + 1][2]),
  ]);
  const tcp = jointPositions[6];

  const joints: JointDynamicsEntry[] = [];
  let totalPowerW = 0;
  let maxUtilPct = 0;
  let maxThermalPct = 0;
  let peakTorqueNm = 0;

  for (let i = 0; i < 6; i++) {
    const spec = COBOT_JOINTS[i];
    const pI = jointPositions[i];
    const zI = jointAxes[i];

    let tauLinks = 0;
    for (let k = i; k < 6; k++) {
      const rK = vec3Sub(linkComs[k], pI);
      const fK = vec3Scale(gVec, COBOT_JOINTS[k].linkMassKg);
      tauLinks += -vec3Dot(zI, vec3Cross(rK, fK));
    }

    const rPay = vec3Sub(tcp, pI);
    const fPay = vec3Scale(gVec, payloadKg);
    const tauPayload = -vec3Dot(zI, vec3Cross(rPay, fPay));

    const rPayNorm = vec3Norm(rPay);
    const effInertia =
      spec.inertiaKgM2 + (i < 3 ? 0.04 * payloadKg * rPayNorm * rPayNorm : 0.008 * payloadKg);
    const tauDynamic = effInertia * accRad[i] + spec.viscousFriction * velRad[i];

    const tauTotal = tauLinks + tauPayload + tauDynamic;
    const absTau = Math.abs(tauTotal);
    const utilPct = (absTau / spec.peakTorqueNm) * 100;
    const currentA = absTau / spec.ktNmPerA;

    const copperLossW = currentA * currentA * spec.windingResistanceOhm;
    const mechPowerW = Math.abs(tauTotal * velRad[i]);
    const windingTempC =
      ambientTempC + copperLossW * spec.thermalResistanceCPerW * 1.45 + 0.06 * mechPowerW;
    const thermalLoadPct = clamp(
      ((windingTempC - ambientTempC) / (MAX_WINDING_TEMP_C - ambientTempC)) * 100,
      0,
      150
    );

    let status: TorqueStatus = 'nominal';
    if (utilPct >= 90 || thermalLoadPct >= 90) status = 'overload';
    else if (utilPct >= 68 || thermalLoadPct >= 68) status = 'elevated';

    totalPowerW += copperLossW + mechPowerW;
    maxUtilPct = Math.max(maxUtilPct, utilPct);
    maxThermalPct = Math.max(maxThermalPct, thermalLoadPct);
    peakTorqueNm = Math.max(peakTorqueNm, absTau);

    joints.push({
      jointIndex: i + 1,
      id: spec.id,
      name: spec.name,
      rosName: spec.rosName,
      angleDeg: roundTo(fk.jointsDeg[i], 3),
      gravityTorqueNm: roundTo(tauLinks, 3),
      payloadTorqueNm: roundTo(tauPayload, 3),
      dynamicTorqueNm: roundTo(tauDynamic, 3),
      totalTorqueNm: roundTo(tauTotal, 3),
      peakLimitNm: spec.peakTorqueNm,
      continuousLimitNm: spec.continuousTorqueNm,
      utilizationPct: roundTo(utilPct, 2),
      motorCurrentA: roundTo(currentA, 3),
      thermalLoadPct: roundTo(thermalLoadPct, 2),
      windingTempC: roundTo(windingTempC, 2),
      status,
    });
  }

  return {
    payloadKg: roundTo(payloadKg, 3),
    totalElectricalPowerW: roundTo(totalPowerW, 2),
    peakTorqueNm: roundTo(peakTorqueNm, 3),
    maxUtilizationPct: roundTo(maxUtilPct, 2),
    maxThermalLoadPct: roundTo(maxThermalPct, 2),
    manipulability: manip,
    joints,
  };
}

function timeScaling(tau: number, profile: TrajectoryProfile): number {
  const u = clamp(tau, 0, 1);
  if (profile === 'cubic') {
    return 3 * u * u - 2 * u * u * u;
  }
  const u3 = u * u * u;
  return 10 * u3 - 15 * u3 * u + 6 * u3 * u * u;
}

function quadBezier(p0: Vec3, pCtrl: Vec3, p1: Vec3, u: number): Vec3 {
  const om = 1 - u;
  return [
    om * om * p0[0] + 2 * om * u * pCtrl[0] + u * u * p1[0],
    om * om * p0[1] + 2 * om * u * pCtrl[1] + u * u * p1[1],
    om * om * p0[2] + 2 * om * u * pCtrl[2] + u * u * p1[2],
  ];
}

export function planTrajectory(options: PlanTrajectoryOptions): PlanTrajectoryResult {
  const {
    startPosition: p0,
    goalPosition: p1,
    startEulerDeg = [180, 0, -24],
    goalEulerDeg = [180, 0, 24],
    obstacleCenter: obsC,
    obstacleRadiusM,
    safetyMarginM,
    durationS,
    samples,
    profile,
    payloadKg,
    solverMode,
    damping,
    seedJointsDeg = DEFAULT_HOME_JOINTS_DEG,
    ambientTempC = AMBIENT_TEMP_C,
  } = options;

  const rSafe = obstacleRadiusM + safetyMarginM;
  const n = Math.round(clamp(samples, 11, 101));
  const dur = Math.max(0.4, durationS);

  const directDist = pointToSegmentDistance(obsC, p0, p1);
  const midPt = vec3Scale(vec3Add(p0, p1), 0.5);
  let pCtrl: Vec3 = midPt;
  let detourApplied = false;

  if (directDist < rSafe + 0.025) {
    detourApplied = true;
    const chord = vec3Sub(p1, p0);
    const chordLenSq = Math.max(vec3Dot(chord, chord), 1e-8);
    const tProj = clamp(vec3Dot(vec3Sub(obsC, p0), chord) / chordLenSq, 0.1, 0.9);
    const closest = vec3Add(p0, vec3Scale(chord, tProj));

    let away = vec3Sub(closest, obsC);
    if (vec3Norm(away) < 0.03) {
      const side = vec3Cross(chord, [0, 0, 1]);
      away = vec3Cross(side, chord);
      if (vec3Norm(away) < 1e-6 || away[2] < 0) away = [0, 0, 1];
    } else {
      away = vec3Add(vec3Normalize(away), [0, 0, 0.85]);
    }
    const avoidDir = vec3Normalize(away);
    const neededLift = Math.max(0.08, rSafe + 0.065 - directDist);
    const candidate = vec3Add(obsC, vec3Scale(avoidDir, rSafe + neededLift + 0.09));
    const cZ = clamp(candidate[2], 0.12, 0.92);
    const cXy = Math.hypot(candidate[0], candidate[1]);
    if (cXy > 0.78) {
      const scaleXy = 0.78 / cXy;
      pCtrl = [candidate[0] * scaleXy, candidate[1] * scaleXy, cZ];
    } else {
      pCtrl = [candidate[0], candidate[1], cZ];
    }
  }

  const waypoints: TrajectoryWaypoint[] = [];
  let prevQ: Vec6 = seedJointsDeg;
  let pathLengthM = 0;
  let prevPos: Vec3 | null = null;

  for (let k = 0; k < n; k++) {
    const tau = k / (n - 1);
    const u = timeScaling(tau, profile);
    let pos = detourApplied
      ? quadBezier(p0, pCtrl, p1, u)
      : vec3Add(p0, vec3Scale(vec3Sub(p1, p0), u));

    if (detourApplied) {
      const dObs = vec3Norm(vec3Sub(pos, obsC));
      if (dObs < rSafe + 0.015) {
        pos = vec3Add(obsC, vec3Scale(vec3Normalize(vec3Sub(pos, obsC)), rSafe + 0.02));
      }
    }

    const euler: Vec3 = [
      startEulerDeg[0] + u * (goalEulerDeg[0] - startEulerDeg[0]),
      startEulerDeg[1] + u * (goalEulerDeg[1] - startEulerDeg[1]),
      startEulerDeg[2] + u * (goalEulerDeg[2] - startEulerDeg[2]),
    ];

    if (prevPos) pathLengthM += vec3Norm(vec3Sub(pos, prevPos));
    prevPos = pos;

    const ik = solveInverseKinematics({
      targetPosition: pos,
      targetEulerDeg: euler,
      seedJointsDeg: prevQ,
      solverMode,
      damping,
      orientationWeight: 0.35,
      maxIterations: 65,
    });
    prevQ = ik.jointsDeg;
    const clearanceM = computeArmObstacleClearance(
      ik.jointPositions,
      obsC,
      obstacleRadiusM,
      safetyMarginM
    );

    waypoints.push({
      index: k,
      timeS: roundTo(tau * dur, 4),
      sParam: roundTo(u, 5),
      targetPosition: pos.map((c) => roundTo(c, 5)) as Vec3,
      endEffectorPosition: ik.endEffectorPosition,
      jointsDeg: ik.jointsDeg,
      jointPositions: ik.jointPositions,
      jointVelocitiesDegS: [0, 0, 0, 0, 0, 0],
      jointAccelerationsDegS2: [0, 0, 0, 0, 0, 0],
      jointJerksDegS3: [0, 0, 0, 0, 0, 0],
      jointTorquesNm: [0, 0, 0, 0, 0, 0],
      jointWindingTempsC: [ambientTempC, ambientTempC, ambientTempC, ambientTempC, ambientTempC, ambientTempC],
      positionErrorMm: ik.positionErrorMm,
      yoshikawaW: ik.manipulability.yoshikawaW,
      singularityStatus: ik.manipulability.singularityStatus,
      clearanceM: roundTo(clearanceM, 4),
    });
  }

  const dt = dur / (n - 1);
  let peakVelDegS = 0;
  let peakJerkDegS3 = 0;
  let peakTorqueNm = 0;
  let peakWindingTempC = ambientTempC;
  let totalEnergyJ = 0;
  let minClearanceM = 999;
  let minManip = 999;

  for (let k = 0; k < n; k++) {
    if (k > 0 && k < n - 1) {
      const qPrev = waypoints[k - 1].jointsDeg;
      const qNext = waypoints[k + 1].jointsDeg;
      const vel = Array.from({ length: 6 }, (_, j) =>
        roundTo((qNext[j] - qPrev[j]) / (2 * dt), 3)
      ) as Vec6;
      waypoints[k].jointVelocitiesDegS = vel;
      for (const v of vel) peakVelDegS = Math.max(peakVelDegS, Math.abs(v));
    }
  }

  for (let k = 0; k < n; k++) {
    if (k > 0 && k < n - 1) {
      const vPrev = waypoints[k - 1].jointVelocitiesDegS;
      const vNext = waypoints[k + 1].jointVelocitiesDegS;
      waypoints[k].jointAccelerationsDegS2 = Array.from({ length: 6 }, (_, j) =>
        roundTo((vNext[j] - vPrev[j]) / (2 * dt), 3)
      ) as Vec6;
    }

    const dyn = computeJointDynamics(
      waypoints[k].jointsDeg,
      payloadKg,
      waypoints[k].jointVelocitiesDegS,
      waypoints[k].jointAccelerationsDegS2,
      ambientTempC
    );
    waypoints[k].jointTorquesNm = dyn.joints.map((j) => j.totalTorqueNm) as Vec6;
    waypoints[k].jointWindingTempsC = dyn.joints.map((j) => j.windingTempC) as Vec6;
    peakTorqueNm = Math.max(peakTorqueNm, dyn.peakTorqueNm);
    for (const j of dyn.joints) {
      if (j.windingTempC > peakWindingTempC) peakWindingTempC = j.windingTempC;
    }
    totalEnergyJ += dyn.totalElectricalPowerW * dt;
    minClearanceM = Math.min(minClearanceM, waypoints[k].clearanceM);
    minManip = Math.min(minManip, waypoints[k].yoshikawaW);
  }

  for (let k = 0; k < n; k++) {
    if (k > 0 && k < n - 1) {
      const aPrev = waypoints[k - 1].jointAccelerationsDegS2;
      const aNext = waypoints[k + 1].jointAccelerationsDegS2;
      const jerk = Array.from({ length: 6 }, (_, j) =>
        roundTo((aNext[j] - aPrev[j]) / (2 * dt), 2)
      ) as Vec6;
      waypoints[k].jointJerksDegS3 = jerk;
      for (const jv of jerk) peakJerkDegS3 = Math.max(peakJerkDegS3, Math.abs(jv));
    }
  }

  return {
    profile,
    durationS: roundTo(dur, 3),
    samples: n,
    detourApplied,
    viaControlPoint: pCtrl.map((c) => roundTo(c, 4)) as Vec3,
    collisionFree: minClearanceM >= 0,
    minClearanceM: roundTo(minClearanceM, 4),
    pathLengthM: roundTo(pathLengthM, 4),
    peakJointVelocityDegS: roundTo(peakVelDegS, 3),
    peakJointJerkDegS3: roundTo(peakJerkDegS3, 2),
    peakTorqueNm: roundTo(peakTorqueNm, 3),
    peakWindingTempC: roundTo(peakWindingTempC, 2),
    totalEnergyJ: roundTo(totalEnergyJ, 2),
    minManipulability: roundTo(minManip, 6),
    waypoints,
  };
}

export function compareIkSolvers(options: Omit<SolveIKOptions, 'solverMode'>): SolverComparisonResult {
  const dls = solveInverseKinematics({ ...options, solverMode: 'dls' });
  const fabrikHybrid = solveInverseKinematics({ ...options, solverMode: 'fabrik_hybrid' });
  const jointDeltasDeg = Array.from({ length: 6 }, (_, i) =>
    roundTo(fabrikHybrid.jointsDeg[i] - dls.jointsDeg[i], 4)
  ) as Vec6;
  const maxJointDeltaDeg = roundTo(
    Math.max(...jointDeltasDeg.map((d) => Math.abs(d))),
    4
  );
  const residualDeltaMm = roundTo(fabrikHybrid.positionErrorMm - dls.positionErrorMm, 4);
  const iterationDelta = fabrikHybrid.iterations - dls.iterations;
  const conditionNumberDelta = roundTo(
    fabrikHybrid.manipulability.conditionNumber - dls.manipulability.conditionNumber,
    3
  );
  const yoshikawaDelta = roundTo(
    fabrikHybrid.manipulability.yoshikawaW - dls.manipulability.yoshikawaW,
    6
  );

  let recommendedSolver: SolverMode = 'dls';
  if (fabrikHybrid.converged && !dls.converged) {
    recommendedSolver = 'fabrik_hybrid';
  } else if (dls.converged && !fabrikHybrid.converged) {
    recommendedSolver = 'dls';
  } else if (Math.abs(residualDeltaMm) > 0.05) {
    recommendedSolver = residualDeltaMm < 0 ? 'fabrik_hybrid' : 'dls';
  } else if (Math.abs(yoshikawaDelta) > 0.0005) {
    recommendedSolver = yoshikawaDelta > 0 ? 'fabrik_hybrid' : 'dls';
  } else if (iterationDelta < 0) {
    recommendedSolver = 'fabrik_hybrid';
  }

  return {
    dls,
    fabrikHybrid,
    residualDeltaMm,
    iterationDelta,
    conditionNumberDelta,
    yoshikawaDelta,
    maxJointDeltaDeg,
    jointDeltasDeg,
    recommendedSolver,
  };
}

export const DEFAULT_OPTIMIZER_DURATIONS_S: readonly number[] = [
  1.2, 1.6, 2.0, 2.5, 3.2, 4.0, 5.0, 6.0,
];

export function optimizeCycleSafetyMargin(options: OptimizeCycleOptions): OptimizeCycleResult {
  const {
    startPosition,
    goalPosition,
    obstacleCenter,
    obstacleRadiusM,
    safetyMarginM,
    payloadKg,
    ambientTempC = AMBIENT_TEMP_C,
    profile = 'quintic',
    solverMode = 'dls',
    damping = 0.045,
    maxUtilLimitPct = 85,
    maxWindingTempC = 90,
    minClearanceMm = 20,
    candidateDurationsS = DEFAULT_OPTIMIZER_DURATIONS_S,
  } = options;

  const clampedPayload = clamp(payloadKg, 0.5, 12.0);
  // Solve geometric 21-sample IK path ONCE (spatial joint angles & clearance are invariant to durationS -> 8x speedup!)
  const basePlan = planTrajectory({
    startPosition,
    goalPosition,
    obstacleCenter,
    obstacleRadiusM,
    safetyMarginM,
    durationS: candidateDurationsS[0] ?? 2.0,
    samples: 21,
    profile,
    payloadKg: clampedPayload,
    solverMode,
    damping,
    ambientTempC,
  });
  const baseWps = basePlan.waypoints;
  const n = baseWps.length;
  const clrMm = roundTo(basePlan.minClearanceM * 1000, 2);
  const candidates: CycleOptimizationCandidate[] = [];

  for (const dur of candidateDurationsS) {
    const dt = Math.max(0.4, dur) / Math.max(1, n - 1);
    const vels: Vec6[] = Array.from({ length: n }, () => [0, 0, 0, 0, 0, 0]);
    let peakVelDegS = 0;

    for (let k = 1; k < n - 1; k++) {
      const qPrev = baseWps[k - 1].jointsDeg;
      const qNext = baseWps[k + 1].jointsDeg;
      const vel = Array.from({ length: 6 }, (_, j) =>
        roundTo((qNext[j] - qPrev[j]) / (2 * dt), 3)
      ) as Vec6;
      vels[k] = vel;
      for (const v of vel) peakVelDegS = Math.max(peakVelDegS, Math.abs(v));
    }

    let peakTorqueNm = 0;
    let maxUtilPct = 0;
    let peakWindingTempC = ambientTempC;
    let totalEnergyJ = 0;

    for (let k = 0; k < n; k++) {
      let acc: Vec6 = [0, 0, 0, 0, 0, 0];
      if (k > 0 && k < n - 1) {
        const vPrev = vels[k - 1];
        const vNext = vels[k + 1];
        acc = Array.from({ length: 6 }, (_, j) =>
          roundTo((vNext[j] - vPrev[j]) / (2 * dt), 3)
        ) as Vec6;
      }
      const dyn = computeJointDynamics(
        baseWps[k].jointsDeg,
        clampedPayload,
        vels[k],
        acc,
        ambientTempC
      );
      peakTorqueNm = Math.max(peakTorqueNm, dyn.peakTorqueNm);
      totalEnergyJ += dyn.totalElectricalPowerW * dt;
      for (let j = 0; j < 6; j++) {
        const u = (Math.abs(dyn.joints[j].totalTorqueNm) / COBOT_JOINTS[j].peakTorqueNm) * 100;
        if (u > maxUtilPct) maxUtilPct = u;
        if (dyn.joints[j].windingTempC > peakWindingTempC) {
          peakWindingTempC = dyn.joints[j].windingTempC;
        }
      }
    }

    const feasible =
      basePlan.collisionFree &&
      clrMm >= minClearanceMm &&
      maxUtilPct <= maxUtilLimitPct &&
      peakWindingTempC <= maxWindingTempC &&
      peakVelDegS <= 180;

    const utilHeadroom = clamp((maxUtilLimitPct - maxUtilPct) / Math.max(maxUtilLimitPct, 1), 0, 1);
    const thermalHeadroom = clamp(
      (maxWindingTempC - peakWindingTempC) / Math.max(maxWindingTempC - ambientTempC, 1),
      0,
      1
    );
    const velHeadroom = clamp((180 - peakVelDegS) / 180, 0, 1);
    const clrHeadroom = clamp(clrMm / Math.max(minClearanceMm * 2, 1), 0, 1);
    const safetyMarginScore = roundTo(
      (utilHeadroom * 0.35 + thermalHeadroom * 0.25 + velHeadroom * 0.2 + clrHeadroom * 0.2) * 100,
      2
    );

    candidates.push({
      durationS: roundTo(dur, 2),
      peakTorqueNm: roundTo(peakTorqueNm, 3),
      maxUtilizationPct: roundTo(maxUtilPct, 2),
      peakWindingTempC: roundTo(peakWindingTempC, 2),
      peakJointVelocityDegS: roundTo(peakVelDegS, 3),
      minClearanceMm: clrMm,
      totalEnergyJ: roundTo(totalEnergyJ, 2),
      collisionFree: basePlan.collisionFree,
      feasible,
      safetyMarginScore,
    });
  }

  const feasibleList = candidates.filter((c) => c.feasible).sort((a, b) => a.durationS - b.durationS);
  const chosen =
    feasibleList.length > 0
      ? feasibleList[0]
      : [...candidates].sort((a, b) => b.safetyMarginScore - a.safetyMarginScore)[0];

  return {
    payloadKg: roundTo(clampedPayload, 2),
    maxUtilLimitPct: roundTo(maxUtilLimitPct, 1),
    maxWindingTempC: roundTo(maxWindingTempC, 1),
    minClearanceMm: roundTo(minClearanceMm, 1),
    optimalDurationS: chosen.durationS,
    optimalPeakTorqueNm: chosen.peakTorqueNm,
    optimalMaxUtilPct: chosen.maxUtilizationPct,
    optimalPeakTempC: chosen.peakWindingTempC,
    optimalMinClearanceMm: chosen.minClearanceMm,
    allConstraintsSatisfied: feasibleList.length > 0,
    candidates,
  };
}

export function exportUrdfAndRos2(
  jointsDeg: readonly number[],
  payloadKg: number,
  trajectory: PlanTrajectoryResult | null,
  robotName = 'synapse_cobot_6dof'
): UrdfRos2ExportBundle {
  const safeName = robotName.replace(/[^a-zA-Z0-9_]/g, '_') || 'synapse_cobot_6dof';
  const dyn = computeJointDynamics(jointsDeg, payloadKg);
  const fk = forwardKinematics(jointsDeg);

  const lines: string[] = [
    '<?xml version="1.0"?>',
    `<robot name="${safeName}">`,
    '  <material name="ceramic_silver"><color rgba="0.89 0.91 0.94 1.0"/></material>',
    '  <material name="servo_cobalt"><color rgba="0.145 0.388 0.922 1.0"/></material>',
    '  <material name="lidar_emerald"><color rgba="0.020 0.588 0.412 1.0"/></material>',
    '  <link name="base_link">',
    '    <inertial><mass value="4.20"/><inertia ixx="0.03" ixy="0" ixz="0" iyy="0.03" iyz="0" izz="0.04"/></inertial>',
    '    <visual><geometry><cylinder radius="0.095" length="0.06"/></geometry><material name="servo_cobalt"/></visual>',
    '  </link>',
  ];

  let parentLink = 'base_link';
  for (const spec of COBOT_JOINTS) {
    const childLink = `link_${spec.index + 1}`;
    const len = Math.max(spec.aM, spec.dM, 0.08);
    lines.push(
      `  <link name="${childLink}">`,
      `    <inertial><mass value="${spec.linkMassKg.toFixed(2)}"/><inertia ixx="${spec.inertiaKgM2.toFixed(4)}" ixy="0" ixz="0" iyy="${spec.inertiaKgM2.toFixed(4)}" iyz="0" izz="${(spec.inertiaKgM2 * 0.5).toFixed(4)}"/></inertial>`,
      `    <visual><geometry><cylinder radius="0.045" length="${len.toFixed(3)}"/></geometry><material name="ceramic_silver"/></visual>`,
      `    <collision><geometry><cylinder radius="0.052" length="${len.toFixed(3)}"/></geometry></collision>`,
      '  </link>',
      `  <joint name="${spec.rosName}" type="revolute">`,
      `    <parent link="${parentLink}"/>`,
      `    <child link="${childLink}"/>`,
      `    <origin xyz="${spec.aM.toFixed(4)} 0.0000 ${spec.dM.toFixed(4)}" rpy="${spec.alphaRad.toFixed(5)} 0.0000 0.0000"/>`,
      '    <axis xyz="0 0 1"/>',
      `    <limit lower="${(spec.minDeg * DEG_TO_RAD).toFixed(5)}" upper="${(spec.maxDeg * DEG_TO_RAD).toFixed(5)}" effort="${spec.peakTorqueNm.toFixed(1)}" velocity="${(spec.maxVelDegS * DEG_TO_RAD).toFixed(4)}"/>`,
      '  </joint>'
    );
    parentLink = childLink;
  }

  lines.push(
    '  <link name="tool0_tcp">',
    `    <inertial><mass value="${payloadKg.toFixed(3)}"/><inertia ixx="0.004" ixy="0" ixz="0" iyy="0.004" iyz="0" izz="0.004"/></inertial>`,
    '    <visual><geometry><sphere radius="0.024"/></geometry><material name="lidar_emerald"/></visual>',
    '  </link>',
    '  <joint name="flange_to_tool0" type="fixed">',
    `    <parent link="${parentLink}"/>`,
    '    <child link="tool0_tcp"/>',
    '    <origin xyz="0 0 0.045" rpy="0 0 0"/>',
    '  </joint>',
    '</robot>'
  );

  const points =
    trajectory && trajectory.waypoints.length > 0
      ? trajectory.waypoints.map((wp) => {
          const sec = Math.floor(wp.timeS);
          const nanosec = Math.round((wp.timeS - sec) * 1_000_000_000);
          return {
            positions: wp.jointsDeg.map((q) => roundTo(q * DEG_TO_RAD, 5)),
            velocities: wp.jointVelocitiesDegS.map((v) => roundTo(v * DEG_TO_RAD, 5)),
            accelerations: wp.jointAccelerationsDegS2.map((a) => roundTo(a * DEG_TO_RAD, 5)),
            effort: wp.jointTorquesNm,
            time_from_start: { sec, nanosec },
          };
        })
      : [
          {
            positions: fk.jointsDeg.map((q) => roundTo(q * DEG_TO_RAD, 5)),
            velocities: [0, 0, 0, 0, 0, 0],
            accelerations: [0, 0, 0, 0, 0, 0],
            effort: dyn.joints.map((j) => j.totalTorqueNm),
            time_from_start: { sec: 0, nanosec: 0 },
          },
        ];

  const moveitObj = {
    schema: 'moveit_msgs/msg/RobotTrajectory',
    ros2_distro: 'jazzy',
    robot_name: safeName,
    joint_trajectory: {
      header: { frame_id: 'base_link' },
      joint_names: COBOT_JOINTS.map((j) => j.rosName),
      points,
    },
    payload_kg: roundTo(payloadKg, 3),
    tcp_pose_m_deg: {
      position_m: fk.endEffectorPosition.map((c) => roundTo(c, 5)),
      euler_zyx_deg: fk.endEffectorEulerDeg.map((a) => roundTo(a, 3)),
    },
  };

  const yamlLines: string[] = [
    `# ROS 2 MoveIt2 Configuration & Joint Limits (${safeName})`,
    `robot_name: ${safeName}`,
    'ros2_distro: jazzy',
    'kinematics:',
    '  manipulator:',
    '    kinematics_solver: kdl_kinematics_plugin/KDLKinematicsPlugin',
    '    kinematics_solver_search_resolution: 0.005',
    '    kinematics_solver_timeout: 0.05',
    '    position_only_ik: false',
    `    payload_kg: ${roundTo(payloadKg, 3).toFixed(3)}`,
    'joint_limits:',
  ];
  for (const spec of COBOT_JOINTS) {
    yamlLines.push(
      `  ${spec.rosName}:`,
      '    has_position_limits: true',
      `    min_position: ${roundTo(spec.minDeg * DEG_TO_RAD, 5)}`,
      `    max_position: ${roundTo(spec.maxDeg * DEG_TO_RAD, 5)}`,
      '    has_velocity_limits: true',
      `    max_velocity: ${roundTo(spec.maxVelDegS * DEG_TO_RAD, 4)}`,
      '    has_acceleration_limits: true',
      '    max_acceleration: 4.5',
      '    has_effort_limits: true',
      `    max_effort: ${spec.peakTorqueNm.toFixed(1)}`
    );
  }
  yamlLines.push(
    'trajectory_summary:',
    `  waypoints_count: ${points.length}`,
    `  duration_s: ${(trajectory ? trajectory.durationS : 0).toFixed(3)}`,
    `  collision_free: ${trajectory ? trajectory.collisionFree : true}`,
    `  min_clearance_m: ${(trajectory ? trajectory.minClearanceM : 0).toFixed(4)}`,
    `  peak_torque_nm: ${(trajectory ? trajectory.peakTorqueNm : dyn.peakTorqueNm).toFixed(3)}`
  );

  const dhRows = COBOT_JOINTS.map((s) => ({
    joint: s.id,
    rosName: s.rosName,
    aM: s.aM,
    dM: s.dM,
    alphaDeg: roundTo(s.alphaRad * RAD_TO_DEG, 1),
    limitDeg: [s.minDeg, s.maxDeg] as [number, number],
    peakTorqueNm: s.peakTorqueNm,
    linkMassKg: s.linkMassKg,
  }));

  const peakTempC = Math.max(...dyn.joints.map((j) => j.windingTempC));
  const reportLines: string[] = [
    `# ISO-Class-4 Workcell Commissioning Certificate — ${safeName}`,
    '',
    '## 1. Executive Certification Summary',
    `- **Kinematic Chain**: 6-DOF Articulated Industrial Cobot (Max Reach: ${MAX_REACH_M.toFixed(3)} m)`,
    `- **Active TCP Pose**: [${fk.endEffectorPosition.map((c) => c.toFixed(4)).join(', ')}] m | ZYX [${fk.endEffectorEulerDeg.map((a) => a.toFixed(1)).join(', ')}] deg`,
    `- **Payload & Power**: ${payloadKg.toFixed(2)} kg | Total Servo Electrical Power: ${dyn.totalElectricalPowerW.toFixed(1)} W`,
    `- **Yoshikawa Manipulability**: w = ${dyn.manipulability.yoshikawaW.toFixed(5)} | Cond k = ${dyn.manipulability.conditionNumber.toFixed(2)} | Status: ${dyn.manipulability.singularityStatus.toUpperCase()}`,
    `- **Peak Joint Torque / Thermal**: ${dyn.peakTorqueNm.toFixed(2)} N.m (${dyn.maxUtilizationPct.toFixed(1)}% peak) | Max Winding Temp: ${peakTempC.toFixed(1)} C / 110.0 C Class-F`,
    ...(trajectory
      ? [
          `- **Minimum-Jerk Trajectory**: ${trajectory.profile.toUpperCase()} | ${trajectory.durationS.toFixed(2)} s | Arc ${trajectory.pathLengthM.toFixed(3)} m | Min Clearance ${(trajectory.minClearanceM * 1000).toFixed(1)} mm (${trajectory.collisionFree ? 'PASS' : 'INTRUSION'})`,
        ]
      : []),
    '',
    '## 2. Standard Denavit-Hartenberg Parameter Table',
    '| Joint | ROS 2 Joint | a_i (m) | d_i (m) | alpha_i (deg) | Peak Limit (N.m) | Mass (kg) |',
    '|---|---|---:|---:|---:|---:|---:|',
    ...dhRows.map(
      (r) =>
        `| ${r.joint} | ${r.rosName} | ${r.aM.toFixed(3)} | ${r.dM.toFixed(3)} | ${r.alphaDeg.toFixed(1)} | ${r.peakTorqueNm.toFixed(1)} | ${r.linkMassKg.toFixed(2)} |`
    ),
    '',
    '## 3. Joint Servo Torque & Class-F Thermal Audit',
    '| Joint | Angle (deg) | Total Torque (N.m) | Peak Util (%) | Current (A) | Winding Temp (C) | State |',
    '|---|---:|---:|---:|---:|---:|---|',
    ...dyn.joints.map(
      (j) =>
        `| ${j.id} | ${j.angleDeg.toFixed(2)} | ${j.totalTorqueNm.toFixed(2)} | ${j.utilizationPct.toFixed(1)}% | ${j.motorCurrentA.toFixed(2)} | ${j.windingTempC.toFixed(1)} | ${j.status.toUpperCase()} |`
    ),
  ];

  return {
    robotName: safeName,
    urdfXml: lines.join('\n'),
    ros2MoveitJson: JSON.stringify(moveitObj, null, 2),
    ros2MoveitYaml: yamlLines.join('\n'),
    commissioningReportMd: reportLines.join('\n'),
    dhTable: dhRows,
  };
}
