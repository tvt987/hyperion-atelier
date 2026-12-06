import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONVEYOR_END_Z,
  CONVEYOR_START_Z,
  ROBOTICS_ACTIVITY_PHASES,
  WORKPIECE_SLOT_COUNT,
  clampActivityDt,
  createInitialActivityState,
  selectActivityPhase,
  stepRoboticsActivity,
  stepRoboticsActivityInPlace,
  toggleActivityAutoCycle,
} from './roboticsActivityDirector';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = resolve(__dirname, '../..');
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), 'utf-8');

describe('Wave 18 Living Robotics World Activity Director & Kinematics', () => {
  it('defines exactly 4 choreography phases with distinct EN/VI bilingual labels', () => {
    expect(ROBOTICS_ACTIVITY_PHASES).toHaveLength(4);
    expect(ROBOTICS_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      'conveyor_feed',
      'six_dof_pick',
      'iso_safe_guard',
      'qc_pass',
    ]);
    for (const phase of ROBOTICS_ACTIVITY_PHASES) {
      expect(TRANSLATIONS.en.viewport.activityPhases[phase.id]).toContain(phase.code);
      expect(TRANSLATIONS.vi.viewport.activityPhases[phase.id]).toContain(phase.code);
      expect(TRANSLATIONS.vi.viewport.activityPhases[phase.id]).not.toBe(
        TRANSLATIONS.en.viewport.activityPhases[phase.id]
      );
    }
    expect(TRANSLATIONS.en.viewport.activityPhases.iso_safe_guard).toContain('ISO');
  });

  it('clamps dt strictly to [0, 0.05] and rejects NaN/negative/infinite inputs', () => {
    expect(clampActivityDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampActivityDt(0.5)).toBe(0.05);
    expect(clampActivityDt(2.0)).toBe(0.05);
    expect(clampActivityDt(-0.2)).toBe(0);
    expect(clampActivityDt(Number.NaN)).toBe(0);
    expect(clampActivityDt(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('auto-cycles seamlessly through all 4 phases and loops back to Phase 1', () => {
    const state = createInitialActivityState('conveyor_feed', true);
    const visited: string[] = [state.phaseId];

    // Step 32 seconds total in 0.05s frames (total 4-phase cycle is 31.0s)
    for (let i = 0; i < 650; i++) {
      stepRoboticsActivityInPlace(state, 0.05, true);
      if (visited[visited.length - 1] !== state.phaseId) {
        visited.push(state.phaseId);
      }
    }

    expect(visited).toEqual([
      'conveyor_feed',
      'six_dof_pick',
      'iso_safe_guard',
      'qc_pass',
      'conveyor_feed',
    ]);
  });

  it('supports manual phase selection pausing auto-cycle and explicit auto-cycle toggle', () => {
    const init = createInitialActivityState('conveyor_feed', true);
    const picked = selectActivityPhase(init, 'iso_safe_guard', true);
    expect(picked.phaseId).toBe('iso_safe_guard');
    expect(picked.phaseIndex).toBe(2);
    expect(picked.autoCycle).toBe(false);

    // Stepping longer than phase duration stays locked while autoCycle is false
    let cur = picked;
    for (let i = 0; i < 200; i++) {
      cur = stepRoboticsActivity(cur, 0.05, true);
    }
    expect(cur.phaseId).toBe('iso_safe_guard');

    const resumed = toggleActivityAutoCycle(cur);
    expect(resumed.autoCycle).toBe(true);
    const paused = toggleActivityAutoCycle(resumed, false);
    expect(paused.autoCycle).toBe(false);
  });

  it('advances precision conveyor workpieces and activates metrology lift/link in Phase 2 (6-DOF Pick)', () => {
    const state = createInitialActivityState('conveyor_feed', false);
    expect(state.workpieceSlots).toHaveLength(WORKPIECE_SLOT_COUNT);
    const initialOffset = state.conveyorBeltOffset;

    for (let i = 0; i < 30; i++) {
      stepRoboticsActivityInPlace(state, 0.05, true);
    }
    expect(state.conveyorBeltOffset).not.toBeCloseTo(initialOffset, 3);
    for (const slot of state.workpieceSlots) {
      expect(slot.zPos).toBeLessThanOrEqual(CONVEYOR_START_Z + 1e-6);
      expect(slot.zPos).toBeGreaterThanOrEqual(CONVEYOR_END_Z - 1e-6);
    }

    // Switch to Phase 2: 6-DOF Pick
    const pickState = selectActivityPhase(state, 'six_dof_pick', true);
    for (let i = 0; i < 40; i++) {
      stepRoboticsActivityInPlace(pickState, 0.05, true);
    }
    expect(pickState.metrologyRing.activeIntensity).toBeGreaterThan(0.92);
    expect(pickState.metrologyRing.laserLinkStrength).toBeGreaterThan(0.92);
    expect(pickState.cobotSpeedScale).toBeGreaterThan(1.1);
    expect(pickState.workpieceSlots.some((s) => s.liftY > 0.01)).toBe(true);
  });

  it('triggers ISO-15066 safety laser curtain, engineer lean, and safe speed/force throttle in Phase 3', () => {
    const state = selectActivityPhase(
      createInitialActivityState('conveyor_feed', false),
      'iso_safe_guard',
      true
    );
    for (let i = 0; i < 50; i++) {
      stepRoboticsActivityInPlace(state, 0.05, true);
    }
    expect(state.safetyCurtain.alertMix).toBeGreaterThan(0.95);
    expect(state.safetyCurtain.opacity).toBeGreaterThan(0.92);
    expect(state.engineer.leanForwardZ).toBeGreaterThan(0.13);
    expect(state.cobotSpeedScale).toBeLessThan(0.30);
    expect(state.isoForceLimitN).toBeLessThan(70);
    expect(state.safeSpeedMmS).toBeLessThan(270);
  });

  it('raises the Emerald Sub-0.02mm Repeatability Verified Crown and stamps all workpieces in Phase 4', () => {
    const state = selectActivityPhase(
      createInitialActivityState('conveyor_feed', false),
      'qc_pass',
      true
    );
    for (let i = 0; i < 50; i++) {
      stepRoboticsActivityInPlace(state, 0.05, true);
    }
    expect(state.qcCrown.visibility).toBeGreaterThan(0.92);
    expect(state.qcCrown.repeatabilityMm).toBeLessThanOrEqual(0.02);
    expect(state.workpieceSlots.every((s) => s.qcStamped && s.qcRingGlow > 0.65)).toBe(true);
  });

  it('freezes kinematics cleanly when animateMotion is false (paused / prefers-reduced-motion)', () => {
    const state = createInitialActivityState('conveyor_feed', true);
    const snapOffset = state.conveyorBeltOffset;
    stepRoboticsActivityInPlace(state, 0.05, false);
    expect(state.totalElapsedSec).toBe(0);
    expect(state.conveyorBeltOffset).toBe(snapOffset);
  });

  it('enforces Wave 18 craft invariants: zero PointLight, back-tilted hair, zero backdrop-filter', () => {
    const actorsSrc = readWeb('src/graphics/livingRoboticsActors.ts');
    const engineSrc = readWeb('src/graphics/cleanroomWorkcellEngine.ts');
    const cssSrc = readWeb('src/styles/robotics.css');

    expect(actorsSrc).not.toContain('PointLight');
    expect(engineSrc).not.toContain('PointLight');
    expect(cssSrc).not.toContain('backdrop-filter');

    // Back-tilted hair dome invariant (never covering front face +Z)
    expect(actorsSrc).toContain('Math.PI * 0.45');
    expect(actorsSrc).toContain('hairDome.rotation.x = -0.62');
    expect(actorsSrc).toContain('IsoSafetyCurtainGLSL');
  });
});
