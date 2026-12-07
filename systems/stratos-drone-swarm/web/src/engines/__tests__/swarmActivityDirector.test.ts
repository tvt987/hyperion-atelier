import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CBF_HAZARD_CENTER,
  CBF_HAZARD_RADIUS_M,
  CBF_SAFETY_MARGIN_M,
  MAX_ACTIVITY_DT_SEC,
  SWARM_ACTIVITY_PHASES,
  SwarmActivityDirector,
  clampActivityDt,
  enforceCbfClearance3d,
  getPhaseMeta,
} from '../swarmActivityDirector';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

describe('Wave 18 SwarmActivityDirector — 4-Phase Choreography, dt Clamping & CBF Kinematics', () => {
  it('defines all 4 distinct bilingual choreography phases with positive durations', () => {
    expect(SWARM_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      'swarm_launch',
      'lidar_sar_sweep',
      'cbf_evade',
      'target_rtb',
    ]);
    for (const meta of SWARM_ACTIVITY_PHASES) {
      expect(meta.labelEn.length).toBeGreaterThan(4);
      expect(meta.labelVi.length).toBeGreaterThan(4);
      expect(meta.durationSec).toBeGreaterThanOrEqual(5);
    }
    expect(getPhaseMeta('cbf_evade').index).toBe(2);
  });

  it('strictly clamps dt to [0, 0.05] and safely handles negative, NaN, and Infinity inputs', () => {
    expect(clampActivityDt(-1.0)).toBe(0);
    expect(clampActivityDt(0)).toBe(0);
    expect(clampActivityDt(Number.NaN)).toBe(0);
    expect(clampActivityDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampActivityDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampActivityDt(1.5)).toBe(MAX_ACTIVITY_DT_SEC);

    const director = new SwarmActivityDirector('swarm_launch', false);
    const frame = director.step(10.0);
    expect(frame.elapsedSec).toBeCloseTo(MAX_ACTIVITY_DT_SEC, 6);
  });

  it('auto-cycles sequentially through all 4 phases and wraps back to phase 01', () => {
    const director = new SwarmActivityDirector('swarm_launch', true);
    const visited: string[] = [director.getPhase()];

    // Step in clamped 0.05s increments across ~38 seconds (> full 35.5s cycle)
    for (let i = 0; i < 760; i++) {
      const f = director.step(0.05);
      if (visited[visited.length - 1] !== f.phase) {
        visited.push(f.phase);
      }
    }

    expect(visited).toEqual([
      'swarm_launch',
      'lidar_sar_sweep',
      'cbf_evade',
      'target_rtb',
      'swarm_launch',
    ]);
  });

  it('supports toggling auto-cycle and locking manual phase selection', () => {
    const director = new SwarmActivityDirector('swarm_launch', true);
    expect(director.isAutoCycle()).toBe(true);
    expect(director.toggleAutoCycle()).toBe(false);
    expect(director.isAutoCycle()).toBe(false);

    director.setPhase('cbf_evade', true);
    expect(director.getPhase()).toBe('cbf_evade');
    expect(director.isAutoCycle()).toBe(false);

    // Stepping well past phase duration stays locked in cbf_evade while auto-cycle is OFF
    for (let i = 0; i < 240; i++) {
      director.step(0.05);
    }
    expect(director.getPhase()).toBe('cbf_evade');
  });

  it('drives ascending launch climb in Phase 01 and wide high-opacity LiDAR cones in Phase 02', () => {
    const director = new SwarmActivityDirector('swarm_launch', false, {
      padDeckY: 30.8,
      sarTargetGroundY: 10.6,
    });
    for (let i = 0; i < 40; i++) {
      director.step(0.05);
    }
    const launchFrame = director.getCurrentFrame();
    expect(launchFrame.padBeaconMode).toBe('emerald_launch');
    expect(launchFrame.heroDrones[0].position[1]).toBeGreaterThan(36.0);
    expect(launchFrame.heroDrones[0].navLedMode).toBe('launch_green');
    expect(launchFrame.cbfHazard.active).toBe(false);

    director.setPhase('lidar_sar_sweep', true);
    for (let i = 0; i < 50; i++) {
      director.step(0.05);
    }
    const sweepFrame = director.getCurrentFrame();
    expect(sweepFrame.padBeaconMode).toBe('cyan_sweep');
    expect(sweepFrame.heroDrones[0].navLedMode).toBe('sar_cyan');
    expect(sweepFrame.heroDrones[0].lidarConeOpacity).toBeGreaterThan(0.75);
    expect(sweepFrame.heroDrones[0].lidarConeScale).toBeGreaterThan(1.15);
  });

  it('enforces zero-collision Control Barrier Function (CBF) clearance during Phase 03 Evade', () => {
    // Unit-test direct CBF barrier projection for a point inside the hazard sphere
    const inside: [number, number, number] = [
      CBF_HAZARD_CENTER[0] + 2.0,
      CBF_HAZARD_CENTER[1],
      CBF_HAZARD_CENTER[2] + 1.0,
    ];
    const projectedMargin = enforceCbfClearance3d(
      inside,
      CBF_HAZARD_CENTER,
      CBF_HAZARD_RADIUS_M,
      CBF_SAFETY_MARGIN_M,
    );
    expect(projectedMargin).toBeCloseTo(CBF_SAFETY_MARGIN_M, 4);
    const distAfter = Math.hypot(
      inside[0] - CBF_HAZARD_CENTER[0],
      inside[1] - CBF_HAZARD_CENTER[1],
      inside[2] - CBF_HAZARD_CENTER[2],
    );
    expect(distAfter).toBeGreaterThanOrEqual(CBF_HAZARD_RADIUS_M + CBF_SAFETY_MARGIN_M - 1e-4);

    // End-to-end Phase 03 choreography check across 140 steps (7 seconds)
    const director = new SwarmActivityDirector('cbf_evade', false);
    for (let i = 0; i < 140; i++) {
      const f = director.step(0.05);
      expect(f.cbfHazard.active).toBe(true);
      expect(f.cbfMinClearanceM).toBeGreaterThanOrEqual(CBF_SAFETY_MARGIN_M - 1e-3);
      for (const drone of f.heroDrones) {
        expect(drone.navLedMode).toBe('cbf_amber_alert');
        expect(drone.cbfClearanceM).toBeGreaterThanOrEqual(CBF_SAFETY_MARGIN_M - 1e-3);
      }
    }
    const finalFrame = director.getCurrentFrame();
    expect(finalFrame.cbfHazard.intensity).toBeGreaterThan(0.95);
    expect(Math.abs(finalFrame.heroDrones[0].rollRad)).toBeGreaterThan(0.2);
  });

  it('activates Emerald SAR Target Lock, opens Hive clam-shell doors, locks Anti-Jam AESA & patrols UGV Rover', () => {
    const director = new SwarmActivityDirector('swarm_launch', false, {
      padDeckY: 30.8,
      sarTargetGroundY: 10.6,
    });
    let minRoverAngle = 999;
    let maxRoverAngle = -999;

    for (let i = 0; i < 95; i++) {
      const f = director.step(0.05);
      if (f.relayRover.patrolAngleRad < minRoverAngle) minRoverAngle = f.relayRover.patrolAngleRad;
      if (f.relayRover.patrolAngleRad > maxRoverAngle) maxRoverAngle = f.relayRover.patrolAngleRad;
    }

    const launchFrame = director.getCurrentFrame();
    expect(launchFrame.hivePod.bayMode).toBe('LAUNCH_OPEN');
    expect(launchFrame.hivePod.doorOpenRad).toBeGreaterThan(1.1);
    expect(launchFrame.hivePod.bayLiftRatio).toBeGreaterThan(0.45);
    expect(maxRoverAngle - minRoverAngle).toBeGreaterThan(0.2);

    // Phase 03: Clam-shell shutters tighten & Anti-Jam Phased-Array Radar locks dead-on to RF Jammer/CBF threat
    director.setPhase('cbf_evade', true);
    for (let i = 0; i < 60; i++) {
      director.step(0.05);
    }
    const evadeFrame = director.getCurrentFrame();
    expect(evadeFrame.hivePod.bayMode).toBe('ARMOR_SHUTTER');
    expect(evadeFrame.hivePod.doorOpenRad).toBeLessThan(0.55);
    expect(evadeFrame.antiJamRadar.jammerLockBlend).toBeGreaterThan(0.92);

    // Phase 04: Wide-open RTB recovery bays + Emerald SAR Target Lock + Safe RTB Crown
    director.setPhase('target_rtb', true);
    for (let i = 0; i < 65; i++) {
      director.step(0.05);
    }
    const rtbFrame = director.getCurrentFrame();
    expect(rtbFrame.sarTarget.locked).toBe(true);
    expect(rtbFrame.sarTarget.lockStrength).toBeGreaterThan(0.9);
    expect(rtbFrame.sarTarget.rtbCrownStrength).toBeGreaterThan(0.9);
    expect(rtbFrame.padBeaconMode).toBe('emerald_rtb');
    expect(rtbFrame.heroDrones[2].navLedMode).toBe('rtb_emerald_lock');
    expect(rtbFrame.hivePod.bayMode).toBe('RTB_RECOVERY');
    expect(rtbFrame.hivePod.doorOpenRad).toBeGreaterThan(1.2);
    expect(rtbFrame.relayRover.laserIntensity).toBeGreaterThan(0.85);
  });

  it('verifies livingSwarmActors.ts uses authentic autonomous UAV hardware with zero PointLights and zero human figures', () => {
    const actorsSrc = readFileSync(
      resolve(CURRENT_DIR, '..', '..', 'graphics', 'livingSwarmActors.ts'),
      'utf-8',
    );
    expect(actorsSrc).not.toContain('PointLight');
    expect(actorsSrc).not.toMatch(/buildSwarmCommanderRig|commanderGroup|hairCrown|scleraMat/);
    expect(actorsSrc).toContain('buildSwarmCarrierHivePodRig');
    expect(actorsSrc).toContain('buildAntiJamPhasedArrayRadarRig');
    expect(actorsSrc).toContain('buildAlpineRelayRoverRig');
    expect(actorsSrc).toContain('CanvasTexture');
  });
});
