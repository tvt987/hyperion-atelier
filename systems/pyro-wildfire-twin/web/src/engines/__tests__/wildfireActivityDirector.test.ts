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
import {
  COMMAND_POST_XZ,
  DOZER_CORRIDOR_END_XZ,
  DOZER_CORRIDOR_START_XZ,
} from '../../graphics/livingWildfireActors';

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
    commandPostXZ: COMMAND_POST_XZ,
    dozerStartXZ: DOZER_CORRIDOR_START_XZ,
    dozerEndXZ: DOZER_CORRIDOR_END_XZ,
    sampleElevation: sampleSierraElevation,
  };
}

describe('Wave 21B Wildfire Living World Activity Director & Non-Human Actor Kinematics', () => {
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

    for (let i = 0; i < 920; i++) {
      const transitioned = stepWildfireDirectorInPlace(state, 0.25, true);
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

  it('drives Mobile Doppler Fire-Weather Radar Rig dish tracking, storm sweeps, wind vane & telemetry uplinks', () => {
    const ctx = makeTestContext();
    const buf = createChoreographyFrameBuffer();

    const reconState = createWildfireDirectorState('recon', false);
    stepWildfireDirectorInPlace(reconState, 0.05, true);
    const out1 = evaluateWildfireChoreography(reconState, ctx, buf);
    expect(out1).toBe(buf); // Zero-allocation in-place reuse
    expect(buf.radarRig.mode).toBe('doppler_scan');
    const az0 = buf.radarRig.dishAzimuth;
    expect(buf.radarRig.uplinkToHeliStrength).toBeGreaterThan(0.85);
    expect(buf.radarRig.windVaneYaw).toBeCloseTo(Math.atan2(ctx.windDirX, ctx.windDirZ), 4);

    stepWildfireDirectorInPlace(reconState, 0.05, true);
    evaluateWildfireChoreography(reconState, ctx, buf);
    expect(buf.radarRig.dishAzimuth).not.toBe(az0);

    const dropState = createWildfireDirectorState('airtanker', false);
    for (let i = 0; i < 10; i++) stepWildfireDirectorInPlace(dropState, 0.05, true);
    evaluateWildfireChoreography(dropState, ctx, buf);
    expect(buf.radarRig.mode).toBe('vlat_track');
    expect(buf.radarRig.uplinkToVlatStrength).toBe(1.0);
    const expectedVlatBearing = Math.atan2(
      buf.airtanker.x - COMMAND_POST_XZ[0],
      buf.airtanker.z - COMMAND_POST_XZ[1],
    );
    expect(buf.radarRig.dishAzimuth).toBeCloseTo(expectedVlatBearing, 5);

    const gustState = createWildfireDirectorState('wind_gust', false);
    evaluateWildfireChoreography(gustState, ctx, buf);
    expect(buf.radarRig.mode).toBe('storm_alert');
    expect(buf.radarRig.radarSweepSpeed).toBeGreaterThan(4.0);

    const heldState = createWildfireDirectorState('line_held', false);
    evaluateWildfireChoreography(heldState, ctx, buf);
    expect(buf.radarRig.mode).toBe('perimeter_lock');
  });

  it('drives Autonomous Tracked Fire-Line Dozer grading, blade pitch articulation, trench progress & dust plume', () => {
    const ctx = makeTestContext();
    const buf = createChoreographyFrameBuffer();

    const reconState = createWildfireDirectorState('recon', false);
    stepWildfireDirectorInPlace(reconState, 0.05, true);
    evaluateWildfireChoreography(reconState, ctx, buf);
    expect(buf.dozer.mode).toBe('survey_grade');
    expect(buf.dozer.y).toBeCloseTo(sampleSierraElevation(buf.dozer.x, buf.dozer.z, ctx.slopeDeg), 5);
    expect(buf.dozer.bladePitch).toBeLessThan(0);
    expect(buf.dozer.dustIntensity).toBeGreaterThan(0.5);
    const spin0 = buf.dozer.lidarSpinAngle;

    stepWildfireDirectorInPlace(reconState, 0.05, true);
    evaluateWildfireChoreography(reconState, ctx, buf);
    expect(buf.dozer.lidarSpinAngle).not.toBe(spin0);

    const dropState = createWildfireDirectorState('airtanker', false);
    evaluateWildfireChoreography(dropState, ctx, buf);
    expect(buf.dozer.mode).toBe('tie_in_anchor');
    expect(buf.dozer.trenchFraction).toBeGreaterThanOrEqual(0.8);

    const gustState = createWildfireDirectorState('wind_gust', false);
    evaluateWildfireChoreography(gustState, ctx, buf);
    expect(buf.dozer.mode).toBe('flank_push');
    expect(buf.dozer.bladeEngaged).toBe(1.0);
    expect(buf.dozer.dustIntensity).toBe(1.0);

    const heldState = createWildfireDirectorState('line_held', false);
    for (let i = 0; i < 15; i++) stepWildfireDirectorInPlace(heldState, 0.05, true);
    evaluateWildfireChoreography(heldState, ctx, buf);
    expect(buf.dozer.mode).toBe('line_secured');
    expect(buf.dozer.bladePitch).toBeGreaterThan(0.2); // Blade lifted cleanly on secured line
    expect(buf.dozer.dustIntensity).toBe(0);
    expect(buf.dozer.trenchFraction).toBe(1.0);
  });

  it('enforces Wave 21B non-human craft invariants: zero PointLight, zero backdrop-filter, zero cartoon humans', () => {
    const actorsTs = readFileSync(join(SRC_ROOT, 'graphics', 'livingWildfireActors.ts'), 'utf-8');
    const directorTs = readFileSync(join(SRC_ROOT, 'engines', 'wildfireActivityDirector.ts'), 'utf-8');
    const tourTs = readFileSync(join(SRC_ROOT, 'engines', 'wildfireGuidedTour.ts'), 'utf-8');
    const engineTs = readFileSync(join(SRC_ROOT, 'engines', 'sierraCanyonEngine.ts'), 'utf-8');
    const i18nTs = readFileSync(join(SRC_ROOT, 'i18n', 'translations.ts'), 'utf-8');
    const css = readFileSync(join(SRC_ROOT, 'styles', 'terrain-dark.css'), 'utf-8');

    expect(actorsTs).not.toContain('THREE.PointLight');
    expect(engineTs).not.toContain('PointLight');
    expect(css).not.toContain('backdrop-filter');

    // Context-authentic non-human actors present
    expect(actorsTs).toContain('MobileDopplerRadarRig');
    expect(actorsTs).toContain('AutonomousFirelineDozer');
    expect(actorsTs).toContain('TelemetryUplinkArcGLSL');
    expect(actorsTs).toContain('CanvasTexture');
    expect(actorsTs).toContain('LidarScanConeGLSL');
    expect(actorsTs).toContain('EmeraldContainmentCrownGLSL');

    // Zero cartoon human / Incident Commander figure remnants
    for (const forbidden of [
      'fire-incident-commander',
      'hairCap',
      'hatDome',
      'scleraMat',
      'buildBinoculars',
      'Incident Commander',
    ]) {
      expect(actorsTs).not.toContain(forbidden);
      expect(directorTs).not.toContain(forbidden);
      expect(tourTs).not.toContain(forbidden);
      expect(i18nTs).not.toContain(forbidden);
    }
  });
});
