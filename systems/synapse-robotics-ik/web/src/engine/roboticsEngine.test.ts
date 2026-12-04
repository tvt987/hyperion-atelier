import { describe, expect, it } from 'vitest';
import {
  COBOT_JOINTS,
  DEG_TO_RAD,
  DEFAULT_HOME_JOINTS_DEG,
  MAX_REACH_M,
  ROBOTICS_PRESETS,
  SELECTABLE_WAYPOINTS,
  computeArmObstacleClearance,
  computeJacobian,
  computeJointDynamics,
  computeManipulability,
  dhMatrix,
  eulerZyxToRot,
  exportUrdfAndRos2,
  fabrikGeometricWarmStart,
  forwardKinematics,
  mat4Mul,
  matDet,
  orientationErrorAxisAngle,
  planTrajectory,
  pointToSegmentDistance,
  rotToEulerZyx,
  solveInverseKinematics,
  solveLinearSystem,
  symmetricJacobiEigen,
  type Mat3,
  type Vec3,
} from './roboticsEngine';

function isOrthonormal(r: Mat3, tol = 1e-8): boolean {
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const dot = r[0][i] * r[0][j] + r[1][i] * r[1][j] + r[2][i] * r[2][j];
      const expected = i === j ? 1 : 0;
      if (Math.abs(dot - expected) > tol) return false;
    }
  }
  return Math.abs(matDet(r.map((row) => [...row])) - 1) < tol;
}

describe('1. DH Forward Kinematics & Linear Algebra Twin', () => {
  it('defines 6 revolute joints with [-180, 180] deg limits and positive torque ratings', () => {
    expect(COBOT_JOINTS).toHaveLength(6);
    for (const j of COBOT_JOINTS) {
      expect(j.minDeg).toBe(-180);
      expect(j.maxDeg).toBe(180);
      expect(j.peakTorqueNm).toBeGreaterThan(0);
    }
  });

  it('produces proper SE(3) transforms from standard DH parameters', () => {
    const m = dhMatrix(0.425, Math.PI / 2, 0.18, 0.65);
    expect(m[3]).toEqual([0, 0, 0, 1]);
    const rot: Mat3 = [
      [m[0][0], m[0][1], m[0][2]],
      [m[1][0], m[1][1], m[1][2]],
      [m[2][0], m[2][1], m[2][2]],
    ];
    expect(isOrthonormal(rot)).toBe(true);
  });

  it.each([
    [0, 0, 0],
    [0.4, -0.3, 0.8],
    [-1.2, 0.5, -0.7],
    [2.4, -0.2, 1.5],
  ])('roundtrips ZYX Euler angles (%f, %f, %f) through 3x3 rotation matrix', (r, p, y) => {
    const rot = eulerZyxToRot(r, p, y);
    expect(isOrthonormal(rot)).toBe(true);
    const [r2, p2, y2] = rotToEulerZyx(rot);
    expect(r2).toBeCloseTo(r, 6);
    expect(p2).toBeCloseTo(p, 6);
    expect(y2).toBeCloseTo(y, 6);
  });

  it('computes zero orientation error for identical rotation matrices', () => {
    const rot = eulerZyxToRot(0.5, -0.4, 1.1);
    const err = orientationErrorAxisAngle(rot, rot);
    expect(Math.hypot(err[0], err[1], err[2])).toBeLessThan(1e-9);
  });

  it('recovers exact Z-axis rotation error via axis-angle logarithm', () => {
    const r0 = eulerZyxToRot(0, 0, 0);
    const r1 = eulerZyxToRot(0, 0, 0.6);
    const err = orientationErrorAxisAngle(r0, r1);
    expect(Math.abs(err[0])).toBeLessThan(1e-7);
    expect(Math.abs(err[1])).toBeLessThan(1e-7);
    expect(err[2]).toBeCloseTo(0.6, 5);
  });

  it('evaluates exact zero-angle DH geometry', () => {
    const fk = forwardKinematics([0, 0, 0, 0, 0, 0]);
    expect(fk.transforms).toHaveLength(7);
    expect(fk.jointPositions[0]).toEqual([0, 0, 0]);
    expect(fk.jointPositions[1][2]).toBeCloseTo(0.18, 9);
    expect(fk.jointPositions[2][0]).toBeCloseTo(0.425, 9);
    expect(fk.jointPositions[3][0]).toBeCloseTo(0.425 + 0.392, 9);
    expect(isOrthonormal(fk.endEffectorRotation)).toBe(true);
  });

  it('clamps out-of-range joint angles strictly to [-180, 180] deg', () => {
    const fk = forwardKinematics([240, -220, 30, -10, 195, -190]);
    expect(fk.jointsDeg[0]).toBe(180);
    expect(fk.jointsDeg[1]).toBe(-180);
    expect(fk.jointsDeg[4]).toBe(180);
    expect(fk.jointsDeg[5]).toBe(-180);
  });

  it('throws when given fewer than 6 joints', () => {
    expect(() => forwardKinematics([0, 10, 20])).toThrow();
  });

  it('rotates XY coordinates cleanly by 90 deg under J1 base yaw', () => {
    const fk0 = forwardKinematics([0, 50, -70, 0, -90, 0]);
    const fk90 = forwardKinematics([90, 50, -70, 0, -90, 0]);
    expect(fk90.endEffectorPosition[0]).toBeCloseTo(-fk0.endEffectorPosition[1], 6);
    expect(fk90.endEffectorPosition[1]).toBeCloseTo(fk0.endEffectorPosition[0], 6);
    expect(fk90.endEffectorPosition[2]).toBeCloseTo(fk0.endEffectorPosition[2], 6);
  });

  it('matches geometric Jacobian J_v against central finite differences to < 1e-5', () => {
    const q0 = [22, 58, -72, -18, -82, 14];
    const jac = computeJacobian(forwardKinematics(q0));
    const epsRad = 1e-5;
    const epsDeg = epsRad / DEG_TO_RAD;

    for (let j = 0; j < 6; j++) {
      const qp = [...q0];
      const qm = [...q0];
      qp[j] += epsDeg;
      qm[j] -= epsDeg;
      const pp = forwardKinematics(qp).endEffectorPosition;
      const pm = forwardKinematics(qm).endEffectorPosition;
      for (let axis = 0; axis < 3; axis++) {
        const fd = (pp[axis] - pm[axis]) / (2 * epsRad);
        expect(jac[axis][j]).toBeCloseTo(fd, 5);
      }
    }
  });

  it('preserves 4x4 matrix multiplication associativity', () => {
    const a = dhMatrix(0.2, 0.4, 0.1, 0.3);
    const b = dhMatrix(0.3, -0.5, 0.2, -0.4);
    const c = dhMatrix(0.1, 0.2, 0.3, 0.5);
    const lhs = mat4Mul(mat4Mul(a, b), c);
    const rhs = mat4Mul(a, mat4Mul(b, c));
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        expect(lhs[i][j]).toBeCloseTo(rhs[i][j], 11);
      }
    }
  });

  it('solves 3x3 linear systems accurately via partial pivoting', () => {
    const a = [
      [4, 1, 2],
      [3, 5, 1],
      [1, 1, 3],
    ];
    const b = [4, 7, 3];
    const x = solveLinearSystem(a, b);
    for (let r = 0; r < 3; r++) {
      const lhs = a[r][0] * x[0] + a[r][1] * x[1] + a[r][2] * x[2];
      expect(lhs).toBeCloseTo(b[r], 9);
    }
  });

  it('recovers sorted eigenvalues of symmetric matrices via Jacobi sweeps', () => {
    const { eigenvalues } = symmetricJacobiEigen([
      [5, 0, 0],
      [0, 2, 0],
      [0, 0, 9],
    ]);
    expect(eigenvalues[0]).toBeCloseTo(9, 8);
    expect(eigenvalues[1]).toBeCloseTo(5, 8);
    expect(eigenvalues[2]).toBeCloseTo(2, 8);
  });
});

describe('2. Yoshikawa Manipulability & Singularity Detection', () => {
  it('reports nominal manipulability at home cobot posture', () => {
    const manip = computeManipulability(computeJacobian(forwardKinematics(DEFAULT_HOME_JOINTS_DEG)));
    expect(manip.yoshikawaW).toBeGreaterThan(0.015);
    expect(manip.translationalW).toBeGreaterThan(0.01);
    expect(manip.singularityStatus).toBe('nominal');
    expect(manip.singularValues).toHaveLength(6);
  });

  it('flags critical singularity when wrist J5 aligns J4 and J6 (J5 = 0 deg)', () => {
    const manip = computeManipulability(computeJacobian(forwardKinematics([0, 45, -60, 15, 0, 0])));
    expect(manip.yoshikawaW).toBeLessThan(0.002);
    expect(manip.singularityStatus).toBe('critical');
  });

  it('flags critical singularity when elbow J3 fully extends (J3 = 0 deg)', () => {
    const manip = computeManipulability(computeJacobian(forwardKinematics([0, 10, 0, -10, -90, 0])));
    expect(manip.yoshikawaW).toBeLessThan(0.004);
    expect(manip.singularityStatus).toBe('critical');
  });

  it('produces ordered non-negative 3D ellipsoid radii and 3 axes', () => {
    const manip = computeManipulability(computeJacobian(forwardKinematics([20, 55, -80, -15, -85, 5])));
    expect(manip.ellipsoidRadii[0]).toBeGreaterThanOrEqual(manip.ellipsoidRadii[1]);
    expect(manip.ellipsoidRadii[1]).toBeGreaterThanOrEqual(manip.ellipsoidRadii[2]);
    expect(manip.ellipsoidAxes).toHaveLength(3);
  });
});

describe('3. DLS Levenberg-Marquardt & FABRIK Hybrid IK Solver', () => {
  it.each<Vec3>([
    [0.45, 0.15, 0.42],
    [0.38, -0.24, 0.36],
    [0.52, 0.05, 0.55],
    [0.32, 0.30, 0.48],
    [0.48, -0.18, 0.28],
  ])('converges DLS IK below 1.5 mm for reachable target (%f, %f, %f)', (x, y, z) => {
    const res = solveInverseKinematics({ targetPosition: [x, y, z], solverMode: 'dls' });
    expect(res.converged).toBe(true);
    expect(res.positionErrorMm).toBeLessThan(1.5);
    expect(res.jointsDeg.every((q) => q >= -180 && q <= 180)).toBe(true);
  });

  it.each<Vec3>([
    [0.44, 0.18, 0.44],
    [0.36, -0.22, 0.38],
    [0.50, -0.05, 0.52],
  ])('converges FABRIK+DLS Hybrid IK below 1.5 mm for target (%f, %f, %f)', (x, y, z) => {
    const res = solveInverseKinematics({ targetPosition: [x, y, z], solverMode: 'fabrik_hybrid' });
    expect(res.solverMode).toBe('fabrik_hybrid');
    expect(res.converged).toBe(true);
    expect(res.positionErrorMm).toBeLessThan(1.5);
  });

  it('recovers exact 6-DOF FK pose in roundtrip IK solve', () => {
    const fk = forwardKinematics([28, 52, -76, -10, -84, 18]);
    const res = solveInverseKinematics({
      targetPosition: fk.endEffectorPosition,
      targetEulerDeg: fk.endEffectorEulerDeg,
      seedJointsDeg: [20, 60, -70, -15, -80, 10],
      orientationWeight: 0.5,
    });
    expect(res.converged).toBe(true);
    expect(res.positionErrorMm).toBeLessThan(1.5);
    expect(res.orientationErrorDeg).toBeLessThan(1.2);
  });

  it('handles unreachable targets gracefully with finite bounded joint angles', () => {
    const res = solveInverseKinematics({ targetPosition: [1.18, 0.0, 0.5], damping: 0.05 });
    expect(res.reachableEstimate).toBe(false);
    expect(res.converged).toBe(false);
    expect(res.jointsDeg.every((q) => Number.isFinite(q) && q >= -180 && q <= 180)).toBe(true);
  });

  it('generates valid joint-bounded seed via FABRIK geometric warm start', () => {
    const seed = fabrikGeometricWarmStart([0.46, 0.14, 0.4], eulerZyxToRot(Math.PI, 0, 0.2), true);
    expect(seed).toHaveLength(6);
    expect(seed.every((q) => q >= -180 && q <= 180)).toBe(true);
  });

  it('converges all 4 selectable workcell waypoints', () => {
    for (const wp of SELECTABLE_WAYPOINTS) {
      const res = solveInverseKinematics({
        targetPosition: wp.position,
        targetEulerDeg: wp.eulerDeg,
      });
      expect(res.converged).toBe(true);
      expect(res.positionErrorMm).toBeLessThan(1.5);
    }
  });
});

describe('4. Minimum-Jerk Trajectory Planning & 3D Obstacle Avoidance', () => {
  it('computes exact 3D point-to-segment distance', () => {
    expect(pointToSegmentDistance([0.5, 1, 0], [0, 0, 0], [1, 0, 0])).toBeCloseTo(1, 8);
    expect(pointToSegmentDistance([2, 0, 0], [0, 0, 0], [1, 0, 0])).toBeCloseTo(1, 8);
    expect(pointToSegmentDistance([0, 0, 0], [0, 0, 0], [0, 0, 0])).toBeCloseTo(0, 8);
  });

  it('activates 3D Bezier detour and guarantees collision-free clearance over central obstacle', () => {
    const plan = planTrajectory({
      startPosition: [0.42, -0.26, 0.36],
      goalPosition: [0.42, 0.26, 0.38],
      obstacleCenter: [0.42, 0.0, 0.38],
      obstacleRadiusM: 0.1,
      safetyMarginM: 0.03,
      durationS: 3.0,
      samples: 31,
      profile: 'quintic',
      payloadKg: 2.5,
      solverMode: 'dls',
      damping: 0.045,
    });
    expect(plan.detourApplied).toBe(true);
    expect(plan.collisionFree).toBe(true);
    expect(plan.minClearanceM).toBeGreaterThanOrEqual(0);
    expect(plan.pathLengthM).toBeGreaterThan(0.52);
  });

  it('keeps direct chord when obstacle is far outside trajectory path', () => {
    const plan = planTrajectory({
      startPosition: [0.42, -0.22, 0.4],
      goalPosition: [0.42, 0.22, 0.42],
      obstacleCenter: [-0.55, 0, 0.35],
      obstacleRadiusM: 0.08,
      safetyMarginM: 0.03,
      durationS: 3.0,
      samples: 21,
      profile: 'quintic',
      payloadKg: 2.0,
      solverMode: 'dls',
      damping: 0.045,
    });
    expect(plan.detourApplied).toBe(false);
    expect(plan.collisionFree).toBe(true);
    expect(plan.minClearanceM).toBeGreaterThan(0.4);
  });

  it('enforces zero boundary velocity and acceleration for quintic minimum-jerk profile', () => {
    const plan = planTrajectory({
      startPosition: [0.4, -0.2, 0.42],
      goalPosition: [0.4, 0.2, 0.42],
      obstacleCenter: [-0.6, 0, 0.4],
      obstacleRadiusM: 0.08,
      safetyMarginM: 0.02,
      durationS: 2.8,
      samples: 25,
      profile: 'quintic',
      payloadKg: 2.0,
      solverMode: 'dls',
      damping: 0.045,
    });
    const first = plan.waypoints[0];
    const last = plan.waypoints[plan.waypoints.length - 1];
    expect(first.sParam).toBe(0);
    expect(last.sParam).toBe(1);
    expect(first.jointVelocitiesDegS).toEqual([0, 0, 0, 0, 0, 0]);
    expect(last.jointVelocitiesDegS).toEqual([0, 0, 0, 0, 0, 0]);
    expect(first.jointAccelerationsDegS2).toEqual([0, 0, 0, 0, 0, 0]);
    expect(last.jointAccelerationsDegS2).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('distinguishes quintic vs cubic peak mid-span velocity', () => {
    const base = {
      startPosition: [0.42, -0.24, 0.42] as Vec3,
      goalPosition: [0.42, 0.24, 0.42] as Vec3,
      obstacleCenter: [-0.6, 0, 0.4] as Vec3,
      obstacleRadiusM: 0.08,
      safetyMarginM: 0.02,
      durationS: 2.5,
      samples: 25,
      payloadKg: 2.0,
      solverMode: 'dls' as const,
      damping: 0.045,
    };
    const quintic = planTrajectory({ ...base, profile: 'quintic' });
    const cubic = planTrajectory({ ...base, profile: 'cubic' });
    expect(quintic.peakJointVelocityDegS).toBeGreaterThan(cubic.peakJointVelocityDegS);
  });

  it('detects negative clearance when obstacle overlaps upper arm link', () => {
    const fk = forwardKinematics(DEFAULT_HOME_JOINTS_DEG);
    const mid: Vec3 = [
      0.5 * (fk.jointPositions[1][0] + fk.jointPositions[2][0]),
      0.5 * (fk.jointPositions[1][1] + fk.jointPositions[2][1]),
      0.5 * (fk.jointPositions[1][2] + fk.jointPositions[2][2]),
    ];
    expect(computeArmObstacleClearance(fk.jointPositions, mid, 0.08, 0.02)).toBeLessThan(0);
  });
});

describe('5. Joint Torque Dynamics, Thermal Load, Presets & URDF/ROS 2 Export', () => {
  it('yields zero static gravity torque on vertical J1 base yaw axis', () => {
    const dyn = computeJointDynamics([25, 40, -65, 10, -85, 15], 5.0);
    expect(Math.abs(dyn.joints[0].gravityTorqueNm)).toBeLessThan(1e-6);
    expect(Math.abs(dyn.joints[0].payloadTorqueNm)).toBeLessThan(1e-6);
  });

  it('increases shoulder torque and thermal load monotonically with payload mass', () => {
    const q = [0, 15, -25, 0, -90, 0];
    const d0 = computeJointDynamics(q, 0);
    const d4 = computeJointDynamics(q, 4);
    const d8 = computeJointDynamics(q, 8);
    expect(Math.abs(d8.joints[1].totalTorqueNm)).toBeGreaterThan(Math.abs(d4.joints[1].totalTorqueNm));
    expect(Math.abs(d4.joints[1].totalTorqueNm)).toBeGreaterThan(Math.abs(d0.joints[1].totalTorqueNm));
    expect(d8.joints[1].thermalLoadPct).toBeGreaterThan(d0.joints[1].thermalLoadPct);
  });

  it('produces much larger shoulder torque when horizontally extended vs upright', () => {
    const horiz = computeJointDynamics([0, 0, 0, 0, -90, 0], 4.0);
    const vert = computeJointDynamics([0, 90, 0, 0, -90, 0], 4.0);
    expect(Math.abs(horiz.joints[1].totalTorqueNm)).toBeGreaterThan(
      Math.abs(vert.joints[1].totalTorqueNm) * 5
    );
  });

  it('adds dynamic inertial torque and electrical power under joint acceleration', () => {
    const staticDyn = computeJointDynamics(DEFAULT_HOME_JOINTS_DEG, 2.0);
    const movingDyn = computeJointDynamics(
      DEFAULT_HOME_JOINTS_DEG,
      2.0,
      [60, 40, -50, 30, 20, 40],
      [180, 120, -150, 90, 60, 100]
    );
    expect(Math.abs(movingDyn.joints[0].dynamicTorqueNm)).toBeGreaterThan(0.5);
    expect(movingDyn.totalElectricalPowerW).toBeGreaterThan(staticDyn.totalElectricalPowerW);
  });

  it('exports valid URDF XML with 6 revolute joints and MoveIt2 JSON points', () => {
    const preset = ROBOTICS_PRESETS[0].input;
    const traj = planTrajectory({
      startPosition: preset.startPosition,
      goalPosition: preset.goalPosition,
      obstacleCenter: preset.obstacleCenter,
      obstacleRadiusM: preset.obstacleRadiusM,
      safetyMarginM: preset.safetyMarginM,
      durationS: preset.durationS,
      samples: 15,
      profile: 'quintic',
      payloadKg: preset.payloadKg,
      solverMode: 'dls',
      damping: preset.damping,
    });
    const exp = exportUrdfAndRos2(DEFAULT_HOME_JOINTS_DEG, 3.0, traj, 'synapse_test');
    expect(exp.urdfXml).toContain('<?xml version="1.0"?>');
    expect(exp.urdfXml).toContain('<robot name="synapse_test">');
    expect((exp.urdfXml.match(/type="revolute"/g) ?? []).length).toBe(6);
    const parsed = JSON.parse(exp.ros2MoveitJson);
    expect(parsed.schema).toBe('moveit_msgs/msg/RobotTrajectory');
    expect(parsed.joint_trajectory.points).toHaveLength(15);
    expect(exp.dhTable).toHaveLength(6);
  });

  it('sanitizes robot name in URDF export to prevent XML injection', () => {
    const exp = exportUrdfAndRos2(DEFAULT_HOME_JOINTS_DEG, 2.0, null, 'arm<script>x');
    expect(exp.urdfXml).not.toContain('<script>');
    expect(exp.robotName).toBe('arm_script_x');
  });

  it('validates all 4 built-in workcell presets produce finite IK and dynamics', () => {
    expect(ROBOTICS_PRESETS).toHaveLength(4);
    for (const preset of ROBOTICS_PRESETS) {
      const ik = solveInverseKinematics({
        targetPosition: preset.input.targetPosition,
        targetEulerDeg: preset.input.targetEulerDeg,
        solverMode: preset.input.solverMode,
        damping: preset.input.damping,
        orientationWeight: preset.input.orientationWeight,
      });
      const dyn = computeJointDynamics(ik.jointsDeg, preset.input.payloadKg);
      expect(ik.jointsDeg.every((q) => Number.isFinite(q))).toBe(true);
      expect(dyn.peakTorqueNm).toBeGreaterThan(0);
    }
    expect(MAX_REACH_M).toBeCloseTo(1.012, 5);
  });
});
