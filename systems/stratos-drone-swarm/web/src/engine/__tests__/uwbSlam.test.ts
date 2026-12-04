import { describe, expect, it } from 'vitest';
import {
  UWB_GROUND_ANCHORS,
  computeJammingJsDb,
  evaluateUwbSlamNetwork,
  invert3x3Symmetric,
  type Tuple3,
} from '../uwbSlam';

describe('uwbSlam multilateration & EKF position covariance', () => {
  it('returns floor -12 dB when RF jamming is disabled', () => {
    expect(computeJammingJsDb([0, 30, 0], false, [0, 30, 0], 25, 50)).toBe(-12.0);
  });

  it('attenuates J/S monotonically with distance from jammer center', () => {
    const near = computeJammingJsDb([5, 38, 0], true, [0, 38, 0], 26, 48);
    const mid = computeJammingJsDb([24, 38, 0], true, [0, 38, 0], 26, 48);
    const far = computeJammingJsDb([80, 38, 0], true, [0, 38, 0], 26, 48);
    expect(near).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(far);
  });

  it('increases J/S with higher transmitter ERP power', () => {
    const low = computeJammingJsDb([15, 38, 0], true, [0, 38, 0], 26, 28);
    const high = computeJammingJsDb([15, 38, 0], true, [0, 38, 0], 26, 55);
    expect(high).toBeGreaterThan(low);
  });

  it('inverts diagonal 3x3 symmetric information matrices accurately', () => {
    const [pxx, pyy, pzz] = invert3x3Symmetric(4, 0, 0, 5, 0, 10);
    expect(pxx).toBeCloseTo(0.25, 6);
    expect(pyy).toBeCloseTo(0.2, 6);
    expect(pzz).toBeCloseTo(0.1, 6);
  });

  it('inverts coupled SPD 3x3 matrices accurately', () => {
    const [pxx, pyy, pzz] = invert3x3Symmetric(2, 1, 0, 2, 0, 4);
    expect(pxx).toBeCloseTo(2 / 3, 6);
    expect(pyy).toBeCloseTo(2 / 3, 6);
    expect(pzz).toBeCloseTo(0.25, 6);
  });

  it('falls back safely on singular 3x3 matrix', () => {
    expect(invert3x3Symmetric(0, 0, 0, 0, 0, 0)).toEqual([1, 1, 1]);
  });

  it('maintains GPS_FUSED mode and sub-20cm covariance under clear spectrum', () => {
    const positions: Tuple3[] = [
      [-15, 35, -10],
      [15, 38, -10],
      [0, 42, 12],
      [5, 34, 0],
    ];
    const { metrics, links, covariance } = evaluateUwbSlamNetwork(
      positions,
      ['UAV-01', 'UAV-02', 'UAV-03', 'UAV-04'],
      [false, false, false, false],
      45,
      false,
      [0, 35, 0],
      25,
      45
    );
    expect(metrics.every((m) => m.nav_mode === 'GPS_FUSED')).toBe(true);
    expect(links).toHaveLength(6);
    expect(covariance.active_anchors).toBe(UWB_GROUND_ANCHORS.length);
    expect(covariance.rmse_cm).toBeLessThan(20);
  });

  it('holds UWB SLAM RMSE below 30cm even while GPS L1 exceeds 300cm under jamming', () => {
    const positions: Tuple3[] = [
      [2, 38, 2],
      [-8, 41, 4],
      [10, 36, -6],
      [0, 46, 8],
      [-6, 34, -8],
    ];
    const { metrics, covariance } = evaluateUwbSlamNetwork(
      positions,
      ['UAV-01', 'UAV-02', 'UAV-03', 'UAV-04', 'UAV-05'],
      [false, false, false, false, false],
      45,
      true,
      [0, 38, 0],
      32,
      54
    );
    expect(metrics.every((m) => m.nav_mode === 'UWB_SLAM_FALLBACK')).toBe(true);
    expect(metrics.every((m) => m.gps_rmse_cm > 300)).toBe(true);
    expect(metrics.every((m) => m.uwb_rmse_cm < 30)).toBe(true);
    expect(covariance.rmse_cm).toBeLessThan(30);
  });

  it('flags links to quarantined UAVs unhealthy and shifts them to DEAD_RECKONING_GUARD', () => {
    const { metrics, links } = evaluateUwbSlamNetwork(
      [
        [0, 36, 0],
        [10, 36, 0],
        [0, 36, 10],
      ],
      ['UAV-01', 'UAV-02', 'UAV-03'],
      [false, true, false],
      45,
      false,
      [0, 36, 0],
      20,
      40
    );
    expect(metrics[1].nav_mode).toBe('DEAD_RECKONING_GUARD');
    expect(links.filter((l) => !l.healthy)).toHaveLength(2);
  });

  it('enforces UWB mesh link maximum range cutoff', () => {
    const { links, covariance } = evaluateUwbSlamNetwork(
      [
        [-60, 30, 0],
        [60, 30, 0],
      ],
      ['UAV-01', 'UAV-02'],
      [false, false],
      40,
      false,
      [0, 30, 0],
      20,
      40
    );
    expect(links).toHaveLength(0);
    expect(covariance.mesh_links_count).toBe(0);
  });

  it('satisfies trace = P_xx + P_yy + P_zz and rmse = sqrt(trace)', () => {
    const { covariance } = evaluateUwbSlamNetwork(
      [
        [0, 35, 0],
        [14, 42, 8],
        [-12, 30, -9],
        [4, 50, -5],
      ],
      ['UAV-01', 'UAV-02', 'UAV-03', 'UAV-04'],
      [false, false, false, false],
      45,
      true,
      [0, 35, 0],
      22,
      44
    );
    expect(covariance.trace_cm2).toBeCloseTo(
      covariance.p_xx_cm2 + covariance.p_yy_cm2 + covariance.p_zz_cm2,
      1
    );
    expect(covariance.rmse_cm).toBeCloseTo(Math.sqrt(covariance.trace_cm2), 1);
  });
});
