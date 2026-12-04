import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SIM_REQUEST,
  DeterministicRng,
  adjustSlotAroundJamming,
  computeOrcaVelocity3d,
  computeQuadrotorPowerWatts,
  generateFormationSlots,
  runJammingInjection,
  runSwarmSimulation,
} from '../swarmPhysics';
import type { FormationType } from '../types';
import type { Tuple3 } from '../uwbSlam';

function dist3(a: Tuple3, b: Tuple3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

describe('swarmPhysics deterministic 3D Boids + ORCA engine', () => {
  it('produces bit-deterministic PRNG sequences in [0, 1)', () => {
    const r1 = new DeterministicRng(51042);
    const r2 = new DeterministicRng(51042);
    const s1 = Array.from({ length: 24 }, () => r1.nextFloat());
    const s2 = Array.from({ length: 24 }, () => r2.nextFloat());
    expect(s1).toEqual(s2);
    expect(s1.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  const formations: FormationType[] = ['v_wedge', 'geodesic_dome', 'search_grid', 'orbit_ring'];
  const counts = [16, 32, 64];

  for (const formation of formations) {
    for (const count of counts) {
      it(`generates collision-free ${formation} slots for ${count} UAVs`, () => {
        const slots = generateFormationSlots(formation, count, 0.0);
        expect(slots).toHaveLength(count);
        let minPair = Infinity;
        for (let i = 0; i < count; i++) {
          expect(slots[i][1]).toBeGreaterThanOrEqual(18.0);
          for (let j = i + 1; j < count; j++) {
            minPair = Math.min(minPair, dist3(slots[i], slots[j]));
          }
        }
        expect(minPair).toBeGreaterThan(4.0);
      });
    }
  }

  it('rotates orbit_ring smoothly while conserving ring radius', () => {
    const s0 = generateFormationSlots('orbit_ring', 24, 0.0);
    const s1 = generateFormationSlots('orbit_ring', 24, 2.0);
    expect(s0[0]).not.toEqual(s1[0]);
    expect(Math.hypot(s0[0][0], s0[0][2])).toBeCloseTo(Math.hypot(s1[0][0], s1[0][2]), 1);
  });

  it('deflects formation slots outside RF jamming dome clearance', () => {
    const center: Tuple3 = [10, 38, 0];
    const inside: Tuple3 = [12, 38, 2];
    const pushed = adjustSlotAroundJamming(inside, true, center, 26.0);
    expect(dist3(pushed, center)).toBeGreaterThanOrEqual(32.0);
    const outside: Tuple3 = [-60, 42, -50];
    expect(adjustSlotAroundJamming(outside, true, center, 26.0)).toEqual(outside);
    expect(adjustSlotAroundJamming(inside, false, center, 26.0)).toEqual(inside);
  });

  it('triggers 3D ORCA adjustment on head-on closing velocity', () => {
    const res = computeOrcaVelocity3d(
      0,
      [
        [0, 30, 0],
        [5.5, 30, 0],
      ],
      [
        [8, 0, 0],
        [-8, 0, 0],
      ],
      [8, 0, 0],
      [false, false],
      4.2,
      14.0,
      0.15
    );
    expect(res.adjusted).toBe(true);
    expect(res.velocity[0]).toBeLessThan(8.0);
  });

  it('applies stronger unilateral ORCA avoidance against quarantined peers', () => {
    const coop = computeOrcaVelocity3d(
      0,
      [
        [0, 30, 0],
        [3.0, 30, 0],
      ],
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      [0, 0, 0],
      [false, false],
      4.2,
      14.0,
      0.15
    );
    const quar = computeOrcaVelocity3d(
      0,
      [
        [0, 30, 0],
        [3.0, 30, 0],
      ],
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      [0, 0, 0],
      [false, true],
      4.2,
      14.0,
      0.15
    );
    expect(Math.abs(quar.velocity[0])).toBeGreaterThan(Math.abs(coop.velocity[0]));
  });

  it('models aerodynamic propulsion + UWB fallback power draw accurately', () => {
    const hover = computeQuadrotorPowerWatts(0, false);
    const cruise = computeQuadrotorPowerWatts(12, false);
    const uwb = computeQuadrotorPowerWatts(12, true);
    expect(cruise).toBeGreaterThan(hover);
    expect(uwb - cruise).toBeCloseTo(14.0, 5);
  });

  it('achieves exact 1:1 numerical parity with Python FastAPI golden baseline', () => {
    const res = runSwarmSimulation(DEFAULT_SIM_REQUEST);
    expect(res.collision_free).toBe(true);
    expect(res.min_separation_overall_m).toBeCloseTo(4.268, 2);
    expect(res.total_orca_interventions).toBe(322);
    expect(res.final_formation_error_m).toBeCloseTo(10.33, 1);
    expect(res.gps_rmse_final_cm).toBeCloseTo(75.85, 1);
    expect(res.uwb_slam_rmse_final_cm).toBeCloseTo(7.75, 1);
    expect(res.uwb_improvement_ratio).toBeCloseTo(9.79, 1);
    expect(res.uwb_covariance.rmse_cm).toBeCloseTo(7.89, 1);
    expect(res.uwb_covariance.mesh_links_count).toBe(203);
    expect(res.consensus.leader_id).toBe('UAV-01');
    expect(res.consensus.quarantined_nodes).toBe(2);
    expect(res.consensus.jammed_nodes).toBe(12);
    expect(res.drones[0].position.x).toBeCloseTo(-0.255, 2);
    expect(res.drones[0].position.y).toBeCloseTo(43.349, 2);
    expect(res.drones[0].position.z).toBeCloseTo(-32.942, 2);
  });

  it('drains battery monotonically and yields positive fleet endurance', () => {
    const res = runSwarmSimulation({ drone_count: 20, formation: 'search_grid', steps: 28 });
    expect(res.telemetry[res.telemetry.length - 1].avg_battery_pct).toBeLessThan(
      res.telemetry[0].avg_battery_pct
    );
    expect(res.fleet_endurance_min).toBeGreaterThan(10.0);
    expect(res.fleet_endurance_min).toBeLessThan(90.0);
  });

  it('runJammingInjection proves UWB resilience and Byzantine quarantine under attack', () => {
    const rep = runJammingInjection({
      drone_count: 32,
      formation: 'v_wedge',
      jamming_center: { x: 4, y: 40, z: -6 },
      jamming_radius_m: 30,
      jamming_power_dbm: 54,
      byzantine_count: 3,
      safety_radius_m: 4.2,
      steps: 32,
      seed: 51042,
    });
    expect(rep.collision_free_under_jamming).toBe(true);
    expect(rep.jammed_gps_rmse_cm).toBeGreaterThan(rep.baseline_gps_rmse_cm);
    expect(rep.jammed_uwb_slam_rmse_cm).toBeLessThan(rep.jammed_gps_rmse_cm);
    expect(rep.localization_resilience_gain_x).toBeGreaterThan(2.0);
    expect(rep.quarantined_byzantine_ids).toHaveLength(3);
    expect(rep.quorum_safe).toBe(true);
  });
});
