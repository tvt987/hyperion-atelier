import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOME_JOINTS_DEG,
  compareIkSolvers,
  computeJacobian,
  computeJointDynamics,
  computeManipulability,
  exportUrdfAndRos2,
  forwardKinematics,
  optimizeCycleSafetyMargin,
  planTrajectory,
  type TrajectoryProfile,
  type Vec3,
  type Vec6,
} from './roboticsEngine';
import {
  compareSolversDeterministic,
  isLiveApiQueryEnabled,
  optimizeCycleDeterministic,
  probeSameOriginApiHealth,
  solveIkDeterministic,
} from './apiClient';

interface GoldenVectors {
  schemaVersion: string;
  tolerances: {
    positionM: number;
    angleDeg: number;
    torqueNm: number;
    manipulability: number;
    tempC: number;
  };
  forwardKinematics: Array<{
    id: string;
    jointsDeg: Vec6;
    expectedJointsDeg: Vec6;
    expectedTcpPos: Vec3;
    expectedTcpEulerDeg: Vec3;
    expectedYoshikawaW: number;
    expectedConditionNumber: number;
    expectedSingularityStatus: string;
    expectedEllipsoidRadii: Vec3;
  }>;
  singularityProbes: Array<{
    id: string;
    jointsDeg: Vec6;
    expectedYoshikawaW: number;
    expectedSingularityStatus: string;
    expectedMinSingularValue: number;
  }>;
  inverseKinematicsComparison: Array<{
    id: string;
    targetPosition: Vec3;
    targetEulerDeg: Vec3;
    damping: number;
    orientationWeight: number;
    expectedDls: {
      converged: boolean;
      positionErrorMm: number;
      jointsDeg: Vec6;
      yoshikawaW: number;
    };
    expectedFabrik: {
      converged: boolean;
      positionErrorMm: number;
      jointsDeg: Vec6;
      yoshikawaW: number;
    };
    expectedRecommendedSolver: 'dls' | 'fabrik_hybrid';
    expectedMaxJointDeltaDeg: number;
  }>;
  jointDynamics: Array<{
    id: string;
    jointsDeg: Vec6;
    payloadKg: number;
    velDegS: Vec6;
    accDegS2: Vec6;
    ambientTempC: number;
    expectedPeakTorqueNm: number;
    expectedMaxUtilPct: number;
    expectedTotalPowerW: number;
    expectedJointTorquesNm: Vec6;
    expectedWindingTempsC: Vec6;
  }>;
  trajectories: Array<{
    id: string;
    input: {
      startPosition: Vec3;
      goalPosition: Vec3;
      obstacleCenter: Vec3;
      obstacleRadiusM: number;
      safetyMarginM: number;
      durationS: number;
      samples: number;
      profile: TrajectoryProfile;
      payloadKg: number;
      solverMode: 'dls' | 'fabrik_hybrid';
      damping: number;
    };
    expected: {
      detourApplied: boolean;
      collisionFree: boolean;
      minClearanceM: number;
      pathLengthM: number;
      peakJointVelocityDegS: number;
      peakJointJerkDegS3: number;
      peakTorqueNm: number;
      peakWindingTempC: number;
      totalEnergyJ: number;
      viaControlPoint: Vec3;
    };
  }>;
  cycleOptimizer: Array<{
    id: string;
    input: {
      startPosition: Vec3;
      goalPosition: Vec3;
      obstacleCenter: Vec3;
      obstacleRadiusM: number;
      safetyMarginM: number;
      payloadKg: number;
    };
    expected: {
      optimalDurationS: number;
      optimalPeakTorqueNm: number;
      optimalMaxUtilPct: number;
      allConstraintsSatisfied: boolean;
      candidateCount: number;
    };
  }>;
}

const GOLDEN_PATH = path.resolve(__dirname, '../../../tests/golden_vectors.json');
const GOLDEN: GoldenVectors = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf-8'));

describe('Cross-Language Golden Vectors Parity (TypeScript Twin vs Python FastAPI)', () => {
  it('loads canonical golden_vectors.json schema v1', () => {
    expect(GOLDEN.schemaVersion).toBe('synapse-robotics-ik-golden-v1');
    expect(GOLDEN.forwardKinematics.length).toBeGreaterThanOrEqual(5);
    expect(GOLDEN.inverseKinematicsComparison.length).toBe(6);
  });

  it.each(GOLDEN.forwardKinematics)(
    'matches DH forward kinematics & Yoshikawa manipulability for $id',
    (vec) => {
      const fk = forwardKinematics(vec.jointsDeg);
      const manip = computeManipulability(computeJacobian(fk));
      expect(fk.jointsDeg).toEqual(vec.expectedJointsDeg);
      for (let i = 0; i < 3; i++) {
        expect(Math.abs(fk.endEffectorPosition[i] - vec.expectedTcpPos[i])).toBeLessThan(
          GOLDEN.tolerances.positionM
        );
        expect(Math.abs(manip.ellipsoidRadii[i] - vec.expectedEllipsoidRadii[i])).toBeLessThan(
          GOLDEN.tolerances.manipulability
        );
      }
      expect(Math.abs(manip.yoshikawaW - vec.expectedYoshikawaW)).toBeLessThan(
        GOLDEN.tolerances.manipulability
      );
      expect(manip.singularityStatus).toBe(vec.expectedSingularityStatus);
    }
  );

  it.each(GOLDEN.singularityProbes)(
    'detects exact singularity metrics for $id',
    (vec) => {
      const manip = computeManipulability(computeJacobian(forwardKinematics(vec.jointsDeg)));
      expect(manip.singularityStatus).toBe(vec.expectedSingularityStatus);
      expect(Math.abs(manip.yoshikawaW - vec.expectedYoshikawaW)).toBeLessThan(1e-4);
      expect(Math.abs(manip.minSingularValue - vec.expectedMinSingularValue)).toBeLessThan(1e-4);
    }
  );

  it.each(GOLDEN.inverseKinematicsComparison)(
    'matches DLS vs FABRIK+DLS Hybrid A/B solver diff for waypoint $id',
    (vec) => {
      const cmp = compareIkSolvers({
        targetPosition: vec.targetPosition,
        targetEulerDeg: vec.targetEulerDeg,
        damping: vec.damping,
        orientationWeight: vec.orientationWeight,
      });
      expect(cmp.dls.converged).toBe(vec.expectedDls.converged);
      expect(cmp.fabrikHybrid.converged).toBe(vec.expectedFabrik.converged);
      expect(Math.abs(cmp.dls.positionErrorMm - vec.expectedDls.positionErrorMm)).toBeLessThan(0.05);
      expect(
        Math.abs(cmp.fabrikHybrid.positionErrorMm - vec.expectedFabrik.positionErrorMm)
      ).toBeLessThan(0.05);
      for (let j = 0; j < 6; j++) {
        expect(Math.abs(cmp.dls.jointsDeg[j] - vec.expectedDls.jointsDeg[j])).toBeLessThan(
          GOLDEN.tolerances.angleDeg
        );
        expect(
          Math.abs(cmp.fabrikHybrid.jointsDeg[j] - vec.expectedFabrik.jointsDeg[j])
        ).toBeLessThan(GOLDEN.tolerances.angleDeg);
      }
      expect(cmp.recommendedSolver).toBe(vec.expectedRecommendedSolver);
      expect(Math.abs(cmp.maxJointDeltaDeg - vec.expectedMaxJointDeltaDeg)).toBeLessThan(0.05);
    }
  );

  it.each(GOLDEN.jointDynamics)(
    'matches static+dynamic torque and Class-F winding thermal model for $id',
    (vec) => {
      const dyn = computeJointDynamics(
        vec.jointsDeg,
        vec.payloadKg,
        vec.velDegS,
        vec.accDegS2,
        vec.ambientTempC
      );
      expect(Math.abs(dyn.peakTorqueNm - vec.expectedPeakTorqueNm)).toBeLessThan(
        GOLDEN.tolerances.torqueNm
      );
      expect(Math.abs(dyn.maxUtilizationPct - vec.expectedMaxUtilPct)).toBeLessThan(0.1);
      expect(Math.abs(dyn.totalElectricalPowerW - vec.expectedTotalPowerW)).toBeLessThan(0.2);
      for (let j = 0; j < 6; j++) {
        expect(
          Math.abs(dyn.joints[j].totalTorqueNm - vec.expectedJointTorquesNm[j])
        ).toBeLessThan(GOLDEN.tolerances.torqueNm);
        expect(Math.abs(dyn.joints[j].windingTempC - vec.expectedWindingTempsC[j])).toBeLessThan(
          GOLDEN.tolerances.tempC
        );
      }
    }
  );

  it.each(GOLDEN.trajectories)(
    'matches minimum-jerk trajectory, jerk, energy, and obstacle clearance for $id',
    (vec) => {
      const plan = planTrajectory(vec.input);
      expect(plan.detourApplied).toBe(vec.expected.detourApplied);
      expect(plan.collisionFree).toBe(vec.expected.collisionFree);
      expect(Math.abs(plan.minClearanceM - vec.expected.minClearanceM)).toBeLessThan(0.002);
      expect(Math.abs(plan.pathLengthM - vec.expected.pathLengthM)).toBeLessThan(0.002);
      expect(Math.abs(plan.peakJointVelocityDegS - vec.expected.peakJointVelocityDegS)).toBeLessThan(
        0.5
      );
      expect(Math.abs(plan.peakJointJerkDegS3 - vec.expected.peakJointJerkDegS3)).toBeLessThan(5.0);
      expect(Math.abs(plan.peakTorqueNm - vec.expected.peakTorqueNm)).toBeLessThan(0.2);
      expect(Math.abs(plan.peakWindingTempC - vec.expected.peakWindingTempC)).toBeLessThan(0.2);
      expect(Math.abs(plan.totalEnergyJ - vec.expected.totalEnergyJ)).toBeLessThan(2.0);
    }
  );

  it.each(GOLDEN.cycleOptimizer)(
    'matches payload & cycle-time safety-margin optimizer for $id',
    (vec) => {
      const opt = optimizeCycleSafetyMargin(vec.input);
      expect(opt.optimalDurationS).toBe(vec.expected.optimalDurationS);
      expect(opt.allConstraintsSatisfied).toBe(vec.expected.allConstraintsSatisfied);
      expect(opt.candidates).toHaveLength(vec.expected.candidateCount);
      expect(Math.abs(opt.optimalPeakTorqueNm - vec.expected.optimalPeakTorqueNm)).toBeLessThan(
        0.2
      );
      expect(Math.abs(opt.optimalMaxUtilPct - vec.expected.optimalMaxUtilPct)).toBeLessThan(0.2);
    },
    15000
  );

  it('exports standards-compliant ROS 2 MoveIt2 YAML and ISO-4 Commissioning Report', () => {
    const plan = planTrajectory(GOLDEN.trajectories[0].input);
    const exp = exportUrdfAndRos2(DEFAULT_HOME_JOINTS_DEG, 2.5, plan, 'synapse_cleanroom_6dof');
    expect(exp.ros2MoveitYaml).toContain('robot_name: synapse_cleanroom_6dof');
    expect(exp.ros2MoveitYaml).toContain('kinematics_solver: kdl_kinematics_plugin/KDLKinematicsPlugin');
    expect(exp.ros2MoveitYaml).toContain('shoulder_pan_joint:');
    expect(exp.ros2MoveitYaml).toContain('wrist_3_joint:');
    expect(exp.commissioningReportMd).toContain('ISO-Class-4 Workcell Commissioning Certificate');
    expect(exp.commissioningReportMd).toContain('Standard Denavit-Hartenberg Parameter Table');
    expect(exp.commissioningReportMd).toContain('Joint Servo Torque & Class-F Thermal Audit');
  });

  it('keeps API client strictly deterministic with zero network calls in offline/Node runtime', async () => {
    expect(isLiveApiQueryEnabled()).toBe(false);
    const health = await probeSameOriginApiHealth(200);
    expect(health.mode).toBe('deterministic-twin');
    expect(health.dof).toBe(6);

    const ik = solveIkDeterministic({ targetPosition: [0.46, 0.16, 0.44] });
    expect(ik.converged).toBe(true);
    const cmp = compareSolversDeterministic({ targetPosition: [0.46, 0.16, 0.44] });
    expect(cmp.dls.converged).toBe(true);
    const opt = optimizeCycleDeterministic(GOLDEN.cycleOptimizer[0].input);
    expect(opt.optimalDurationS).toBe(GOLDEN.cycleOptimizer[0].expected.optimalDurationS);
  });
});
