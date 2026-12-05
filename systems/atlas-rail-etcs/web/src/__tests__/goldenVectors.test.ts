import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeBrakingCurve,
  computeCorridorCapacity,
  computeDavisResistance,
  exportRailMl,
  resolveAdhesionFactor,
  resolveTrain,
} from '../engine/etcsEngine';
import type { AdhesionMode, EtcsLevel } from '../engine/types';

interface GoldenVectorsSchema {
  schema: string;
  tolerance: {
    speedKmh: number;
    distanceM: number;
    forceKn: number;
    decelMs2: number;
    voltageKv: number;
    percent: number;
    energyMwh: number;
  };
  davisVectors: Array<{
    id: string;
    trainId: string;
    speedKmh: number;
    gradePermille: number;
    expected: {
      rollingKn: number;
      mechanicalKn: number;
      aerodynamicKn: number;
      gradientKn: number;
      totalResistanceKn: number;
      tractionPowerMw: number;
    };
  }>;
  brakingVectors: Array<{
    id: string;
    request: {
      trainId: string;
      cruiseSpeedKmh: number;
      targetSpeedKmh: number;
      gradePermille: number;
      adhesionMode: AdhesionMode;
      serviceDecelMs2: number;
      emergencyDecelMs2: number;
      blockLengthM: number;
      etcsLevel: EtcsLevel;
    };
    expected: {
      adhesionFactor: number;
      effectiveServiceDecelMs2: number;
      effectiveEmergencyDecelMs2: number;
      serviceBrakingDistanceM: number;
      emergencyBrakingDistanceM: number;
      l2FixedBlockSpacingM: number;
      l3MovingBlockSpacingM: number;
      spacingSavingsPercent: number;
      curvePointCount: number;
    };
  }>;
  capacityAndRegenVectors: Array<{
    id: string;
    request: {
      trainId: string;
      cruiseSpeedKmh: number;
      gradePermille: number;
      adhesionMode: AdhesionMode;
      serviceDecelMs2: number;
      blockLengthM: number;
      dailyTrains: number;
      stopsPerTrip: number;
      corridorLengthKm: number;
      gridReceptivity: number;
    };
    expected: {
      l2TrainsPerHour: number;
      l3TrainsPerHour: number;
      throughputBoostPercent: number;
      catenaryVoltageKvExact?: number;
      catenaryVoltageKvMax: number;
      catenaryVoltageKvMin: number;
      dailyCorridorRecoveryMwh?: number;
    };
  }>;
  railMlParityVectors: Array<{
    id: string;
    request: {
      trainId: string;
      cruiseSpeedKmh: number;
      gradePermille: number;
      adhesionMode: AdhesionMode;
      serviceDecelMs2: number;
      emergencyDecelMs2: number;
      blockLengthM: number;
      etcsLevel: EtcsLevel;
      primaryDelayMin: number;
      disruptedTrainIndex: number;
      disruptionStationIndex: number;
      dailyTrains: number;
      gridReceptivity: number;
    };
    expected: {
      checksumSha256: string;
      corridorThroughputTrainsPerHour: number;
      activeTrainCount: number;
    };
  }>;
  invariantGrid: {
    gradesPermille: number[];
    adhesionModes: Array<{ mode: AdhesionMode; mu: number }>;
    trainIds: string[];
    en50163MaxVoltageKv: number;
  };
}

const GOLDEN_PATH = path.resolve(__dirname, '..', '..', '..', 'tests', 'golden_vectors.json');
const GOLDEN = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8')) as GoldenVectorsSchema;

describe('Shared tests/golden_vectors.json Cross-Language Parity (TypeScript FE)', () => {
  it('loads valid golden_vectors.json v4 contract', () => {
    expect(GOLDEN.schema).toBe('atlas-rail-etcs-golden-vectors-v4');
    expect(GOLDEN.davisVectors.length).toBeGreaterThanOrEqual(4);
    expect(GOLDEN.brakingVectors.length).toBeGreaterThanOrEqual(5);
    expect(GOLDEN.capacityAndRegenVectors.length).toBeGreaterThanOrEqual(3);
  });

  for (const vec of GOLDEN.davisVectors) {
    it(`Davis equation vector [${vec.id}] matches exact A + Bv + Cv^2 + mg*sin(theta)`, () => {
      const train = resolveTrain(vec.trainId);
      const res = computeDavisResistance(train, vec.speedKmh, vec.gradePermille);
      expect(Math.abs(res.rollingKn - vec.expected.rollingKn)).toBeLessThanOrEqual(GOLDEN.tolerance.forceKn);
      expect(Math.abs(res.mechanicalKn - vec.expected.mechanicalKn)).toBeLessThanOrEqual(GOLDEN.tolerance.forceKn);
      expect(Math.abs(res.aerodynamicKn - vec.expected.aerodynamicKn)).toBeLessThanOrEqual(GOLDEN.tolerance.forceKn);
      expect(Math.abs(res.gradientKn - vec.expected.gradientKn)).toBeLessThanOrEqual(GOLDEN.tolerance.forceKn);
      expect(Math.abs(res.totalResistanceKn - vec.expected.totalResistanceKn)).toBeLessThanOrEqual(
        GOLDEN.tolerance.forceKn,
      );
      expect(Math.abs(res.tractionPowerMw - vec.expected.tractionPowerMw)).toBeLessThanOrEqual(
        GOLDEN.tolerance.forceKn,
      );
    });
  }

  for (const vec of GOLDEN.brakingVectors) {
    it(`UNISIG SUBSET-026 braking vector [${vec.id}] enforces strict P <= W <= SBI <= EBI`, () => {
      const res = computeBrakingCurve(vec.request);
      expect(res.adhesionFactor).toBe(vec.expected.adhesionFactor);
      expect(Math.abs(res.effectiveServiceDecelMs2 - vec.expected.effectiveServiceDecelMs2)).toBeLessThanOrEqual(
        GOLDEN.tolerance.decelMs2,
      );
      expect(Math.abs(res.effectiveEmergencyDecelMs2 - vec.expected.effectiveEmergencyDecelMs2)).toBeLessThanOrEqual(
        GOLDEN.tolerance.decelMs2,
      );
      expect(Math.abs(res.serviceBrakingDistanceM - vec.expected.serviceBrakingDistanceM)).toBeLessThanOrEqual(
        GOLDEN.tolerance.distanceM,
      );
      expect(Math.abs(res.emergencyBrakingDistanceM - vec.expected.emergencyBrakingDistanceM)).toBeLessThanOrEqual(
        GOLDEN.tolerance.distanceM,
      );
      expect(Math.abs(res.l2FixedBlockSpacingM - vec.expected.l2FixedBlockSpacingM)).toBeLessThanOrEqual(
        GOLDEN.tolerance.distanceM,
      );
      expect(Math.abs(res.l3MovingBlockSpacingM - vec.expected.l3MovingBlockSpacingM)).toBeLessThanOrEqual(
        GOLDEN.tolerance.distanceM,
      );
      expect(Math.abs(res.spacingSavingsPercent - vec.expected.spacingSavingsPercent)).toBeLessThanOrEqual(
        GOLDEN.tolerance.percent,
      );
      expect(res.curvePoints).toHaveLength(vec.expected.curvePointCount);

      for (const pt of res.curvePoints) {
        expect(pt.permittedKmh).toBeGreaterThanOrEqual(0);
        expect(pt.permittedKmh).toBeLessThanOrEqual(pt.warningKmh + 1e-6);
        expect(pt.warningKmh).toBeLessThanOrEqual(pt.sbiKmh + 1e-6);
        expect(pt.sbiKmh).toBeLessThanOrEqual(pt.ebiKmh + 1e-6);
      }
    });
  }

  for (const vec of GOLDEN.capacityAndRegenVectors) {
    it(`UIC 406 headway & EN 50163 25 kV vector [${vec.id}] matches exact ceiling & throughput`, () => {
      const res = computeCorridorCapacity(vec.request);
      expect(res.l3TrainsPerHour).toBeGreaterThan(res.l2TrainsPerHour);
      expect(Math.abs(res.l2TrainsPerHour - vec.expected.l2TrainsPerHour)).toBeLessThanOrEqual(
        GOLDEN.tolerance.percent,
      );
      expect(Math.abs(res.l3TrainsPerHour - vec.expected.l3TrainsPerHour)).toBeLessThanOrEqual(
        GOLDEN.tolerance.percent,
      );
      expect(Math.abs(res.throughputBoostPercent - vec.expected.throughputBoostPercent)).toBeLessThanOrEqual(
        GOLDEN.tolerance.percent,
      );
      expect(res.regenerativeBraking.catenaryVoltageKv).toBeGreaterThanOrEqual(vec.expected.catenaryVoltageKvMin);
      expect(res.regenerativeBraking.catenaryVoltageKv).toBeLessThanOrEqual(vec.expected.catenaryVoltageKvMax);
      if (vec.expected.catenaryVoltageKvExact !== undefined) {
        expect(res.regenerativeBraking.catenaryVoltageKv).toBe(vec.expected.catenaryVoltageKvExact);
      }
      if (vec.expected.dailyCorridorRecoveryMwh !== undefined) {
        expect(
          Math.abs(res.regenerativeBraking.dailyCorridorRecoveryMwh - vec.expected.dailyCorridorRecoveryMwh),
        ).toBeLessThanOrEqual(GOLDEN.tolerance.energyMwh);
      }
    });
  }

  for (const vec of GOLDEN.railMlParityVectors) {
    it(`RailML 3.2 parity vector [${vec.id}] produces bit-exact SHA-256 checksum`, () => {
      const res = exportRailMl(vec.request);
      expect(res.checksumSha256).toBe(vec.expected.checksumSha256);
      expect(res.corridorThroughputTrainsPerHour).toBe(vec.expected.corridorThroughputTrainsPerHour);
      expect(res.activeTrainCount).toBe(vec.expected.activeTrainCount);
    });
  }

  for (const grade of GOLDEN.invariantGrid.gradesPermille) {
    for (const adh of GOLDEN.invariantGrid.adhesionModes) {
      it(`Grid invariant [grade=${grade}‰, adhesion=${adh.mode} mu=${adh.mu}] holds UNISIG & EN 50163 bounds`, () => {
        expect(resolveAdhesionFactor(adh.mode)).toBe(adh.mu);
        const curve = computeBrakingCurve({ gradePermille: grade, adhesionMode: adh.mode });
        const cap = computeCorridorCapacity({ gradePermille: grade, adhesionMode: adh.mode, gridReceptivity: 0.3 });

        for (const pt of curve.curvePoints) {
          expect(pt.permittedKmh).toBeGreaterThanOrEqual(0);
          expect(pt.permittedKmh).toBeLessThanOrEqual(pt.warningKmh + 1e-6);
          expect(pt.warningKmh).toBeLessThanOrEqual(pt.sbiKmh + 1e-6);
          expect(pt.sbiKmh).toBeLessThanOrEqual(pt.ebiKmh + 1e-6);
        }
        expect(cap.l3TrainsPerHour).toBeGreaterThan(cap.l2TrainsPerHour);
        expect(cap.regenerativeBraking.catenaryVoltageKv).toBeLessThanOrEqual(
          GOLDEN.invariantGrid.en50163MaxVoltageKv,
        );
      });
    }
  }
});
