import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MAX_DIRECTOR_DT_SEC,
  WILDFIRE_ACTIVITY_PHASES,
  clampDirectorDt,
  createChoreographyFrameBuffer,
  createWildfireDirectorState,
  evaluateWildfireChoreography,
  getNextActivityPhase,
  setWildfireDirectorPhase,
  stepWildfireDirectorInPlace,
  toggleWildfireAutoCycle,
  type WildfireActivityPhaseId,
  type WildfireChoreographyContext,
} from '../wildfireActivityDirector';
import { sampleSierraElevation, TERRAIN_HALF_SIZE } from '../../graphics/sierraTerrain';

const SRC_ROOT = resolve(__dirname, '../..');

function makeTestContext(): WildfireChoreographyContext {
  return {
    retCenterX: -3.4,
    retCenterZ: 3.4,
    retTangentX: Math.SQRT1_2,
    retTangentZ: Math.SQRT1_2,
    windDirX: Math.SQRT1_2,
    windDirZ: -Math.SQRT1_2,
    ignitionX: -16,
    ignitionZ: 16,
    retHalfLen: 16.5,
    headWorld: 14.0,
    slopeDeg: 16,
    terrainHalfSize: TERRAIN_HALF_SIZE,
    sampleElevation: sampleSierraElevation,
  };
}

describe('Wave 18 Wildfire Living World Activity Director & Kinematics', () => {
  it('defines all 4 ordered choreography phases with deterministic cyclic next-phase transitions', () => {
    expect(WILDFIRE_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      'recon',
      'airtanker',
      'wind_gust',
      'line_held',
    ]);
    expect(getNextActivityPhase('recon')).toBe('airtanker');
    expect(getNextActivityPhase('airtanker')).toBe('wind_gust');
    expect(getNextActivityPhase('wind_gust')).toBe('line_held');
    expect(getNextActivityPhase('line_held')).toBe('recon');
  });

  it('strictly clamps dt to [0, 0.05] seconds and rejects negative/NaN/Infinity spikes', () => {
    expect(clampDirectorDt(-1.0)).toBe(0);
    expect(clampDirectorDt(0)).toBe(0);
    expect(clampDirectorDt(Number.NaN)).toBe(0);
    expect(clampDirectorDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampDirectorDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampDirectorDt(0.5)).toBe(MAX_DIRECTOR_DT_SEC);
    expect(clampDirectorDt(12.0)).toBe(0.05);
  });

  it('cycles automatically through all 4 phases and increments cycleCount when autoCycle is enabled', () => {
    const state = toggleWildfireAutoCycle(createWildfireDirectorState('recon', false), true);
    const seen: WildfireActivityPhaseId[] = [state.phase];

    // Step in 0.05s increments across ~45 seconds (> sum of all 4 phase durations)
    for (let i = 0; i < 920; i++) {
      const transitioned = stepWildfireDirectorInPlace(state, 0.25, true); // raw 0.25s clamped to 0.05s
      if (transitioned) {
        seen.push(state.phase);
      }
    }

    expect(seen.slice(0, 5)).toEqual(['recon', 'airtanker', 'wind_gust', 'line_held', 'recon']);
    expect(state.cycleCount).toBeGreaterThanOrEqual(1);
    expect(state.totalElapsedSec).toBeCloseTo(920 * 0.05, 3);
  });

  it('freezes director clocks when paused and pauses autoCycle on manual phase selection', () => {
    let state = createWildfireDirectorState('recon', true);
    stepWildfireDirectorInPlace(state, 0.04, false);
    expect(state.totalElapsedSec).toBe(0);
    expect(state.phaseElapsedSec).toBe(0);

    state = setWildfireDirectorPhase(state, 'airtanker');
    expect(state.phase).toBe('airtanker');
    expect(state.previousPhase).toBe('recon');
    expect(state.autoCycle).toBe(false);
    expect(state.phaseElapsedSec).toBe(0);
  });

  it('drives distinct DC-10 airtanker altitude, bank roll, and Phos-Chek drop curtain strength per phase', () => {
    const ctx = makeTestContext();
    const buf = createChoreographyFrameBuffer();

    const reconState = createWildfireDirectorState('recon', false);
    stepWildfireDirectorInPlace(reconState, 0.05, true);
    evaluateWildfireChoreography(reconState, ctx, buf);
    const reconDrop = buf.airtanker.retardantDropStrength;
    const reconAlt =
      buf.airtanker.y - sampleSierraElevation(buf.airtanker.x, buf.airtanker.z, ctx.slopeDeg);

    const dropState = createWildfireDirectorState('airtanker', false);
    for (let i = 0; i < 12; i++) stepWildfireDirectorInPlace(dropState, 0.05, true);
    evaluateWildfireChoreography(dropState, ctx, buf);
    const dropStrength = buf.airtanker.retardantDropStrength;
    const dropAlt =
      buf.airtanker.y - sampleSierraElevation(buf.airtanker.x, buf.airtanker.z, ctx.slopeDeg);

    const heldState = createWildfireDirectorState('line_held', false);
    for (let i = 0; i < 12; i++) stepWildfireDirectorInPlace(heldState, 0.05, true);
    evaluateWildfireChoreography(heldState, ctx, buf);
    const heldDrop = buf.airtanker.retardantDropStrength;

    expect(dropStrength).toBeGreaterThanOrEqual(0.75);
    expect(dropStrength).toBeGreaterThan(reconDrop);
    expect(dropAlt).toBeLessThan(reconAlt);
    expect(dropAlt).toBeGreaterThan(6.0);
    expect(heldDrop).toBe(0);
  });

  it('drives Bell-412 helicopter spinning rotors and phase-coded IR LiDAR beam colors', () => {
    const ctx = makeTestContext();
    const buf = createChoreographyFrameBuffer();
    const state = createWildfireDirectorState('recon', false);

    stepWildfireDirectorInPlace(state, 0.02, true);
    evaluateWildfireChoreography(state, ctx, buf);
    const r0 = buf.helicopter.mainRotorAngle;
    const tr0 = buf.helicopter.tailRotorAngle;
    expect(buf.helicopter.lidarBeamActive).toBe(true);
    expect(buf.helicopter.lidarColorMode).toBe('cyan');

    stepWildfireDirectorInPlace(state, 0.04, true);
    evaluateWildfireChoreography(state, ctx, buf);
    expect(buf.helicopter.mainRotorAngle).not.toBe(r0);
    expect(buf.helicopter.tailRotorAngle).not.toBe(tr0);

    const gustState = createWildfireDirectorState('wind_gust', false);
    evaluateWildfireChoreography(gustState, ctx, buf);
    expect(buf.helicopter.lidarColorMode).toBe('amber');
    expect(buf.environment.windBoostFactor).toBeGreaterThan(2.0);
    expect(buf.environment.emberBoostFactor).toBeGreaterThan(2.0);

    const heldState = createWildfireDirectorState('line_held', false);
    for (let i = 0; i < 15; i++) stepWildfireDirectorInPlace(heldState, 0.05, true);
    evaluateWildfireChoreography(heldState, ctx, buf);
    expect(buf.helicopter.lidarColorMode).toBe('emerald');
    expect(buf.environment.emeraldPerimeterStrength).toBeGreaterThan(0.8);
    expect(buf.environment.extinguishBlend).toBeGreaterThan(0.8);
  });

  it('drives Fire Incident Commander poses, binocular hand-off, arm raises, and periodic natural blinking', () => {
    const ctx = makeTestContext();
    const buf = createChoreographyFrameBuffer();

    const reconState = createWildfireDirectorState('recon', false);
    evaluateWildfireChoreography(reconState, ctx, buf);
    expect(buf.commander.pose).toBe('binoculars');
    expect(buf.commander.binocularsRaised).toBeGreaterThan(0.5);

    const dropState = createWildfireDirectorState('airtanker', false);
    evaluateWildfireChoreography(dropState, ctx, buf);
    expect(buf.commander.pose).toBe('point_drop');
    expect(buf.commander.binocularsRaised).toBe(0);
    expect(buf.commander.rightArmPitch).toBeLessThan(-1.5); // Raised high pointing at airtanker!

    const gustState = createWildfireDirectorState('wind_gust', false);
    evaluateWildfireChoreography(gustState, ctx, buf);
    expect(buf.commander.pose).toBe('wind_brace');
    expect(buf.commander.leftArmPitch).toBeLessThan(-1.0); // Hand raised to radio headset

    const heldState = createWildfireDirectorState('line_held', false);
    evaluateWildfireChoreography(heldState, ctx, buf);
    expect(buf.commander.pose).toBe('victory_hold');
    expect(buf.commander.rightArmPitch).toBeLessThan(-2.0);
    expect(buf.commander.smileIntensity).toBe(1.0);

    // Verify natural periodic blink peak occurs across a 4-second cycle
    let maxBlink = 0;
    let minBlink = 1;
    const blinkState = createWildfireDirectorState('recon', false);
    for (let i = 0; i < 120; i++) {
      stepWildfireDirectorInPlace(blinkState, 0.035, true);
      const out = evaluateWildfireChoreography(blinkState, ctx, buf);
      expect(out).toBe(buf); // Zero-allocation in-place reuse!
      if (out.commander.blinkClose > maxBlink) maxBlink = out.commander.blinkClose;
      if (out.commander.blinkClose < minBlink) minBlink = out.commander.blinkClose;
    }
    expect(maxBlink).toBeGreaterThan(0.6);
    expect(minBlink).toBe(0);
  });

  it('enforces Wave 18 craft invariants: zero PointLight, zero backdrop-filter, tilted-back hair & hard-hat', () => {
    const actorsTs = readFileSync(join(SRC_ROOT, 'graphics', 'livingWildfireActors.ts'), 'utf-8');
    const engineTs = readFileSync(join(SRC_ROOT, 'engines', 'sierraCanyonEngine.ts'), 'utf-8');
    const css = readFileSync(join(SRC_ROOT, 'styles', 'terrain-dark.css'), 'utf-8');

    expect(actorsTs).not.toContain('THREE.PointLight');
    expect(engineTs).not.toContain('PointLight');
    expect(css).not.toContain('backdrop-filter');
    expect(actorsTs).toContain('hairCap.rotation.x = -0.74');
    expect(actorsTs).toContain('hatDome.rotation.x = -0.38');
    expect(actorsTs).toContain('CanvasTexture');
    expect(actorsTs).toContain('LidarScanConeGLSL');
    expect(actorsTs).toContain('EmeraldContainmentCrownGLSL');
  });
});
