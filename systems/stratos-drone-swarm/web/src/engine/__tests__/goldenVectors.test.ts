import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { exportSwarmGeoJson } from '../mavlinkExport';
import {
  assignFormationSlotsHungarian,
  computeAlgebraicConnectivityLambda2,
  computeRfLinkBudget,
  evaluateBatteryEndurance,
  evaluateCbfBarrierMargins,
  solveHungarianAssignment,
} from '../swarmAnalytics';
import { DeterministicRng, runSwarmSimulation } from '../swarmPhysics';
import type { SwarmSimulationRequest } from '../types';
import type { Tuple3 } from '../uwbSlam';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(CURRENT_DIR, '..', '..', '..', '..');
const GOLDEN = JSON.parse(
  readFileSync(resolve(REPO_ROOT, 'tests', 'golden_vectors.json'), 'utf-8'),
);

describe('Shared Golden Vectors Parity (tests/golden_vectors.json)', () => {
  describe('32-bit LCG PRNG exact cross-language sequence', () => {
    it('matches seed 51042 sequence bit-for-bit', () => {
      const rng = new DeterministicRng(51042);
      const actual = Array.from({ length: 8 }, () => Number(rng.nextFloat().toFixed(8)));
      expect(actual).toEqual(GOLDEN.lcg32_prng.seed_51042);
    });

    it('matches seed 7777 sequence bit-for-bit', () => {
      const rng = new DeterministicRng(7777);
      const actual = Array.from({ length: 6 }, () => Number(rng.nextFloat().toFixed(8)));
      expect(actual).toEqual(GOLDEN.lcg32_prng.seed_7777);
    });
  });

  describe('Hungarian O(N^3) optimal task assignment parity', () => {
    it('solves canonical 4x4 assignment identically to golden vector', () => {
      const { matrix, expected } = GOLDEN.hungarian_assignment.matrix_4x4;
      const res = solveHungarianAssignment(matrix);
      expect(res.assignment).toEqual(expected.assignment);
      expect(res.total_cost).toBeCloseTo(expected.total_cost, 4);
    });

    it('solves asymmetric 5x5 cost matrix identically to golden vector', () => {
      const { matrix, expected } = GOLDEN.hungarian_assignment.matrix_5x5;
      const res = solveHungarianAssignment(matrix);
      expect(res.assignment).toEqual(expected.assignment);
      expect(res.total_cost).toBeCloseTo(expected.total_cost, 4);
    });

    it('computes 3D slot reassignment strictly <= naive identity assignment cost', () => {
      const { positions, slots, expected } = GOLDEN.hungarian_assignment.slots_3d;
      const res = assignFormationSlotsHungarian(positions as Tuple3[], slots as Tuple3[]);
      expect(res.assignment).toEqual(expected.assignment);
      expect(res.hungarian_total_cost_m).toBeCloseTo(expected.hungarian_total_cost_m, 2);
      expect(res.naive_total_cost_m).toBeCloseTo(expected.naive_total_cost_m, 2);
      expect(res.hungarian_total_cost_m).toBeLessThanOrEqual(res.naive_total_cost_m);
      expect(res.savings_pct).toBeCloseTo(expected.savings_pct, 1);
    });

    it('handles empty and singleton matrices gracefully', () => {
      expect(solveHungarianAssignment([])).toEqual({ assignment: [], total_cost: 0 });
      expect(solveHungarianAssignment([[7.5]])).toEqual({ assignment: [0], total_cost: 7.5 });
    });

    it('returns permutation of 0..N-1 for random-seeded distance matrices', () => {
      const rng = new DeterministicRng(12345);
      const n = 8;
      const mat = Array.from({ length: n }, () =>
        Array.from({ length: n }, () => Number((rng.nextFloat() * 50).toFixed(2))),
      );
      const res = solveHungarianAssignment(mat);
      expect([...res.assignment].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
      const naive = mat.reduce((acc, row, i) => acc + row[i], 0);
      expect(res.total_cost).toBeLessThanOrEqual(naive + 1e-4);
    });
  });

  describe('RF path-loss link budget parity', () => {
    for (let idx = 0; idx < GOLDEN.rf_path_loss.length; idx++) {
      const vec = GOLDEN.rf_path_loss[idx];
      it(`matches RF path-loss case #${idx + 1} (d=${vec.distance_m}m, jam=${vec.jam_enabled})`, () => {
        const res = computeRfLinkBudget(
          vec.distance_m,
          vec.uwb_range_m,
          vec.jam_enabled,
          vec.mid_dist_to_jam_m,
          vec.jam_radius_m,
        );
        expect(res.fspl_db).toBeCloseTo(vec.expected.fspl_db, 2);
        expect(res.rssi_dbm).toBeCloseTo(vec.expected.rssi_dbm, 2);
        expect(res.link_margin_db).toBeCloseTo(vec.expected.link_margin_db, 2);
        expect(res.connected).toBe(vec.expected.connected);
      });
    }

    it('attenuates RSSI by exactly 6.5 dB when link midpoint penetrates jamming dome', () => {
      const clear = computeRfLinkBudget(24, 46, false, 10, 26);
      const jammed = computeRfLinkBudget(24, 46, true, 10, 26);
      expect(clear.rssi_dbm - jammed.rssi_dbm).toBeCloseTo(6.5, 2);
    });
  });

  describe('Graph Laplacian algebraic connectivity (lambda_2) parity', () => {
    for (const [name, vec] of Object.entries<any>(GOLDEN.algebraic_connectivity)) {
      it(`matches exact Fiedler eigenvalue lambda_2 for ${name}`, () => {
        const res = computeAlgebraicConnectivityLambda2(vec.n, vec.edges);
        expect(res.lambda2).toBeCloseTo(vec.expected.lambda2, 3);
        expect(res.max_eigenvalue).toBeCloseTo(vec.expected.max_eigenvalue, 3);
        expect(res.avg_degree).toBeCloseTo(vec.expected.avg_degree, 3);
        expect(res.connected).toBe(vec.expected.connected);
      });
    }

    it('confirms K6 lambda_2 = 6.0 and disconnected graph lambda_2 = 0.0', () => {
      const k6 = GOLDEN.algebraic_connectivity.complete_K6.expected;
      const disc = GOLDEN.algebraic_connectivity.disconnected_2comp.expected;
      expect(k6.lambda2).toBeCloseTo(6.0, 3);
      expect(disc.lambda2).toBe(0.0);
      expect(disc.connected).toBe(false);
    });

    it('handles trivial 0-node and 1-node graphs cleanly', () => {
      expect(computeAlgebraicConnectivityLambda2(0, []).lambda2).toBe(0);
      expect(computeAlgebraicConnectivityLambda2(1, []).connected).toBe(true);
    });
  });

  describe('Multi-rotor hover / cruise battery endurance parity', () => {
    for (let idx = 0; idx < GOLDEN.endurance_profile.length; idx++) {
      const vec = GOLDEN.endurance_profile[idx];
      it(`matches endurance case #${idx + 1} (v=${vec.ground_speed_mps}m/s, uwb=${vec.uwb_vio_active}, wind=${vec.headwind_mps})`, () => {
        const res = evaluateBatteryEndurance(
          vec.ground_speed_mps,
          vec.battery_soc_pct,
          vec.uwb_vio_active,
          vec.headwind_mps,
        );
        expect(res.power_watts).toBeCloseTo(vec.expected.power_watts, 1);
        expect(res.endurance_min).toBeCloseTo(vec.expected.endurance_min, 1);
        expect(res.range_km).toBeCloseTo(vec.expected.range_km, 2);
        expect(res.wh_per_km).toBeCloseTo(vec.expected.wh_per_km, 1);
      });
    }

    it('verifies UWB/VIO avionics draw adds exactly 14 W over clean GPS hover', () => {
      const clean = evaluateBatteryEndurance(0, 100, false, 0);
      const vio = evaluateBatteryEndurance(0, 100, true, 0);
      expect(vio.power_watts - clean.power_watts).toBeCloseTo(14.0, 2);
      expect(vio.endurance_min).toBeLessThan(clean.endurance_min);
    });

    it('verifies high-speed dash incurs cubic drag endurance penalty vs cruise', () => {
      const cruise = evaluateBatteryEndurance(10, 90, false, 0);
      const dash = evaluateBatteryEndurance(18, 90, false, 0);
      expect(dash.power_watts).toBeGreaterThan(cruise.power_watts * 1.45);
      expect(dash.endurance_min).toBeLessThan(cruise.endurance_min);
    });

    it('verifies headwind increases airspeed and reduces endurance monotonically', () => {
      const calm = evaluateBatteryEndurance(10, 90, false, 0);
      const wind = evaluateBatteryEndurance(10, 90, false, 6);
      expect(wind.airspeed_mps).toBe(16);
      expect(wind.power_watts).toBeGreaterThan(calm.power_watts);
      expect(wind.endurance_min).toBeLessThan(calm.endurance_min);
    });
  });

  describe('End-to-end ORCA/CBF + UWB-VIO SLAM + BFT Quorum golden scenarios', () => {
    for (const [name, vec] of Object.entries<any>(GOLDEN.swarm_scenarios)) {
      it(`reproduces ${name} with 1:1 Python/TypeScript parity`, () => {
        const req = vec.request as SwarmSimulationRequest;
        const exp = vec.expected;
        const res = runSwarmSimulation(req);

        expect(res.collision_free).toBe(exp.collision_free);
        expect(res.min_separation_overall_m).toBeCloseTo(exp.min_separation_overall_m, 2);
        expect(res.min_separation_overall_m).toBeGreaterThanOrEqual(req.safety_radius_m * 0.96 - 0.01);

        const minAlt = Math.min(...res.drones.map((d) => d.position.y));
        expect(minAlt).toBeGreaterThanOrEqual(8.0);
        expect(minAlt).toBeCloseTo(exp.min_altitude_m, 2);

        expect(res.uwb_slam_rmse_final_cm).toBeLessThan(15.0);
        expect(res.uwb_slam_rmse_final_cm).toBeCloseTo(exp.uwb_slam_rmse_final_cm, 1);
        expect(res.gps_rmse_final_cm).toBeCloseTo(exp.gps_rmse_final_cm, 1);

        expect(res.consensus.quorum_safe).toBe(exp.quorum_safe);
        expect(res.consensus.quarantined_nodes).toBe(exp.quarantined_nodes);
        expect(res.consensus.leader_id).toBe(exp.leader_id);
        expect(res.consensus.term).toBe(exp.consensus_term);

        expect(res.analytics.algebraic_connectivity_lambda2).toBeCloseTo(
          exp.analytics.algebraic_connectivity_lambda2,
          2,
        );
        expect(res.analytics.hungarian_total_cost_m).toBeCloseTo(
          exp.analytics.hungarian_total_cost_m,
          1,
        );
        expect(res.analytics.cbf_safe_pairs_pct).toBeCloseTo(exp.analytics.cbf_safe_pairs_pct, 1);

        expect(res.drones[0].position.x).toBeCloseTo(exp.drone0_position.x, 1);
        expect(res.drones[0].position.y).toBeCloseTo(exp.drone0_position.y, 1);
        expect(res.drones[0].position.z).toBeCloseTo(exp.drone0_position.z, 1);
      });
    }

    it('flags quorum breach strictly when f >= N/3 (orbit_ring_16_quorum_breach)', () => {
      const vec = GOLDEN.swarm_scenarios.orbit_ring_16_quorum_breach;
      const res = runSwarmSimulation(vec.request as SwarmSimulationRequest);
      expect(res.consensus.quarantined_nodes).toBe(6);
      expect(res.consensus.max_byzantine_tolerable).toBe(5);
      expect(res.consensus.quorum_safe).toBe(false);
    });

    it('supports live forced Byzantine injection on clicked UAV index', () => {
      const res = runSwarmSimulation({
        drone_count: 24,
        formation: 'v_wedge',
        steps: 24,
        byzantine_count: 0,
        forced_byzantine_indices: [5],
        seed: 51042,
      });
      expect(res.drones[5].is_byzantine).toBe(true);
      expect(res.drones[5].role).toBe('QUARANTINED');
      expect(res.consensus.quarantined_nodes).toBe(1);
    });

    it('evaluates CBF barrier margins as 100% safe for separated fleet and detects violation when encroached', () => {
      const safePos: Tuple3[] = [
        [0, 35, 0],
        [10, 35, 0],
        [5, 42, 8],
      ];
      const vel: Tuple3[] = [
        [0, 0, 1],
        [0, 0, 1],
        [0, 0, 1],
      ];
      const safeCbf = evaluateCbfBarrierMargins(safePos, vel, 4.2);
      expect(safeCbf.safe_pairs_pct).toBe(100);
      expect(safeCbf.min_barrier_h).toBeGreaterThan(0);

      const closePos: Tuple3[] = [
        [0, 35, 0],
        [2.0, 35, 0],
      ];
      const breachCbf = evaluateCbfBarrierMargins(closePos, vel.slice(0, 2), 4.2);
      expect(breachCbf.min_barrier_h).toBeLessThan(0);
      expect(breachCbf.safe_pairs_pct).toBe(0);
    });

    it('exports valid RFC 7946 GeoJSON FeatureCollection with UAVs, UWB links & RF NFZ', () => {
      const geo = exportSwarmGeoJson({
        drone_count: 20,
        formation: 'v_wedge',
        home_lat: 62.4722,
        home_lon: 6.1495,
        home_alt_m: 410,
        cruise_speed_mps: 12,
        jamming: {
          enabled: true,
          center: { x: 12, y: 38, z: 4 },
          radius_m: 26,
          power_dbm: 44,
          activation_step: 8,
        },
        safety_radius_m: 4.2,
        byzantine_count: 2,
        seed: 51042,
      });
      expect(geo.type).toBe('FeatureCollection');
      expect(geo.features.filter((f) => f.properties.kind === 'uav')).toHaveLength(20);
      expect(geo.features.some((f) => f.properties.kind === 'rf_jamming_nfz')).toBe(true);
      expect(geo.features.some((f) => f.properties.kind === 'uwb_link')).toBe(true);
      expect(geo.properties.lambda2).toBeGreaterThan(0);
    });
  });
});
