import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CATENARY_CONTACT_WIRE_Y,
  clampDirectorDt,
  computeBaliseProximity,
  computeTrainSpeedMultiplier,
  createInitialRailDirectorState,
  getNextRailPhase,
  getRailPhaseSpec,
  MAX_DIRECTOR_DT_SEC,
  RAIL_ACTIVITY_PHASES,
  setRailDirectorAutoCycle,
  setRailDirectorPhase,
  stepRailDirectorInPlace,
  stepRailDirectorState,
  writeDroneKinematics,
  type DroneKinematicsSnapshot,
} from '../engine/railActivityDirector';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = path.resolve(__dirname, '..', '..');
const readWeb = (rel: string) => fs.readFileSync(path.resolve(WEB_ROOT, rel), 'utf8');

describe('Wave 18 Living World Activity Director - 4 Phases, Clamping & Auto-Cycle', () => {
  it('defines exactly 4 ordered ETCS choreography phases (01..04)', () => {
    expect(RAIL_ACTIVITY_PHASES).toHaveLength(4);
    expect(RAIL_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      'cruise',
      'balise-handover',
      'auto-brake',
      'clear-block',
    ]);
    expect(RAIL_ACTIVITY_PHASES.map((p) => p.code)).toEqual(['01', '02', '03', '04']);
  });

  it('cycles deterministically through all 4 phases and wraps cleanly back to cruise', () => {
    expect(getNextRailPhase('cruise')).toBe('balise-handover');
    expect(getNextRailPhase('balise-handover')).toBe('auto-brake');
    expect(getNextRailPhase('auto-brake')).toBe('clear-block');
    expect(getNextRailPhase('clear-block')).toBe('cruise');
  });

  it('clamps dt strictly to [0, 0.05] and rejects NaN, Infinity, or negative deltas', () => {
    expect(clampDirectorDt(-1)).toBe(0);
    expect(clampDirectorDt(0)).toBe(0);
    expect(clampDirectorDt(Number.NaN)).toBe(0);
    expect(clampDirectorDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampDirectorDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampDirectorDt(2.5)).toBe(MAX_DIRECTOR_DT_SEC);
  });

  it('converges smoothly toward each phase target across cruise, handover, auto-brake & clear-block', () => {
    let st = createInitialRailDirectorState('cruise', false);
    expect(st.phase).toBe('cruise');
    expect(st.speedRatio).toBeCloseTo(1.0, 2);

    // Switch to 02 Balise Handover
    st = setRailDirectorPhase(st, 'balise-handover');
    for (let i = 0; i < 40; i++) {
      st = stepRailDirectorState(st, 0.05, { leadTrainX: 6.75, balisePositionsX: [-18, -2, 6.75, 22] });
    }
    expect(st.phase).toBe('balise-handover');
    expect(st.gantryRfPulseBlend).toBeGreaterThan(0.9);
    expect(st.balisePulseEnergy).toBeGreaterThan(0.8);

    // Switch to 03 Auto Brake
    st = setRailDirectorPhase(st, 'auto-brake');
    for (let i = 0; i < 45; i++) {
      st = stepRailDirectorState(st, 0.05, { leadTrainX: 10, balisePositionsX: [-18, -2, 6.75, 22] });
    }
    expect(st.phase).toBe('auto-brake');
    expect(st.speedRatio).toBeLessThan(0.32);
    expect(st.brakingIntensity).toBeGreaterThan(0.92);
    expect(st.ribbonAlertLevel).toBeGreaterThan(0.92);
    expect(st.gantryAlertBlend).toBeGreaterThan(0.92);
    expect(st.droneBeamIntensity).toBeGreaterThan(0.88);

    // Switch to 04 Clear Block
    st = setRailDirectorPhase(st, 'clear-block');
    for (let i = 0; i < 45; i++) {
      st = stepRailDirectorState(st, 0.05, { leadTrainX: 22, balisePositionsX: [-18, -2, 6.75, 22] });
    }
    expect(st.phase).toBe('clear-block');
    expect(st.speedRatio).toBeGreaterThan(1.06);
    expect(st.ribbonAlertLevel).toBeLessThan(0.08);
    expect(st.gantryClearBlend).toBeGreaterThan(0.9);
  });

  it('auto-cycles sequentially across all 4 phases when enabled and pauses cleanly when paused=true', () => {
    const st = createInitialRailDirectorState('cruise', true);
    const seen = new Set<string>([st.phase]);
    const totalSteps = Math.ceil(32 / 0.05);
    for (let i = 0; i < totalSteps; i++) {
      stepRailDirectorInPlace(st, 0.05);
      seen.add(st.phase);
    }
    expect(seen.size).toBe(4);

    // Paused simulation must not advance phaseElapsedSec or trigger auto-cycle
    const frozen = setRailDirectorAutoCycle(createInitialRailDirectorState('cruise', false), true);
    const beforeElapsed = frozen.phaseElapsedSec;
    stepRailDirectorInPlace(frozen, 0.05, { paused: true });
    expect(frozen.phaseElapsedSec).toBe(beforeElapsed);
    expect(frozen.phase).toBe('cruise');
  });

  it('computes accurate Eurobalise proximity, train speed multipliers & Alpine drone kinematics', () => {
    const balises = [-34, -18, -2, 14, 30, 46];
    expect(computeBaliseProximity(-2, balises, 6.5)).toBeCloseTo(1.0, 5);
    expect(computeBaliseProximity(-2 + 6.4, balises, 6.5)).toBeGreaterThan(0);
    expect(computeBaliseProximity(-10, balises, 6.5)).toBe(0);

    const cruise = createInitialRailDirectorState('cruise');
    const brake = createInitialRailDirectorState('auto-brake');
    expect(computeTrainSpeedMultiplier(cruise, 300, null)).toBeGreaterThan(
      computeTrainSpeedMultiplier(brake, 300, null),
    );
    expect(computeTrainSpeedMultiplier(cruise, 300, 'ebi')).toBeLessThan(0.3);

    const snap: DroneKinematicsSnapshot = {
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      targetX: 0,
      targetY: 0,
      targetZ: 0,
      rotorSpinRad: 0,
    };
    writeDroneKinematics(brake, 8, snap);
    expect(snap.y).toBeGreaterThan(7.0);
    expect(snap.y).toBeLessThan(12.0);
    expect(snap.targetY).toBeCloseTo(CATENARY_CONTACT_WIRE_Y, 4);
    expect(snap.targetZ).toBe(-2.35);
    expect(getRailPhaseSpec('auto-brake').signalColorHex).toBe(0xef4444);
    expect(getRailPhaseSpec('cruise').droneScanMode).toBe('amber');
    expect(getRailPhaseSpec('cruise').gantryAspectLabel).toBe('300 KM/H');
  });

  it('enforces Wave 21B Non-Human Swiss SBB Signal Gantry craft invariants (0 cartoon humans, 0 PointLights, 0 clearcoat, 0 backdrop-filter, bilingual labels)', () => {
    const actorsSrc = readWeb('src/graphics/livingRailActors.ts');
    const cssSrc = readWeb('src/index.css');

    expect(actorsSrc).not.toMatch(/new\s+THREE\.PointLight\b/);
    expect(actorsSrc).not.toContain('clearcoat');
    expect(cssSrc).not.toContain('backdrop-filter');

    // Wave 21B: zero oversized cartoon human geometry anywhere in LivingRailActorsRig
    expect(actorsSrc).not.toContain('buildChiefEngineer');
    expect(actorsSrc).not.toContain('hairCrown');
    expect(actorsSrc).not.toContain('eyelid');
    expect(actorsSrc).not.toContain('wandStem');

    // Verify authentic Swiss SBB Cantilever Signal Gantry, GSM-R RF arcs & Catenary Heli-Drone
    expect(actorsSrc).toContain('sbb-cantilever-signal-gantry');
    expect(actorsSrc).toContain('rfPulseRings');
    expect(actorsSrc).toContain('cabRecvHalo');
    expect(actorsSrc).toContain('wireScanBarMesh');
    expect(actorsSrc).toContain('CATENARY_CONTACT_WIRE_Y');

    // Verify zero per-frame THREE allocations inside LivingRailActorsRig.update()
    const updateIdx = actorsSrc.indexOf('public update(');
    const disposeIdx = actorsSrc.indexOf('public dispose()');
    expect(updateIdx).toBeGreaterThan(0);
    expect(disposeIdx).toBeGreaterThan(updateIdx);
    const updateBody = actorsSrc.slice(updateIdx, disposeIdx);
    expect(updateBody).not.toMatch(/new\s+THREE\./);

    // Verify bilingual EN & VI choreography labels match domain spec
    expect(TRANSLATIONS.en.activity.cruise).toContain('Cruise 300');
    expect(TRANSLATIONS.en.activity.baliseHandover).toContain('Balise Handover');
    expect(TRANSLATIONS.en.activity.autoBrake).toContain('Auto Brake');
    expect(TRANSLATIONS.en.activity.clearBlock).toContain('Clear Block');
    expect(TRANSLATIONS.vi.activity.cruise).toContain('300 km/h');
    expect(TRANSLATIONS.vi.activity.baliseHandover).toContain('Eurobalise');
    expect(TRANSLATIONS.vi.activity.autoBrake).toContain('ETCS-3');
    expect(TRANSLATIONS.vi.activity.clearBlock).toContain('An Toàn');
  });
});
