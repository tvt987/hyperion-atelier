import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AUTO_CYCLE_INTERVAL_SEC,
  BRIDGE_ACTIVITY_PHASES,
  clampDirectorDt,
  createBridgeDirectorState,
  cycleNextBridgePhase,
  DOMAIN_SATELLITE_SPECS,
  getBridgePhase,
  MAX_DIRECTOR_DT,
  normalizePhaseIndex,
  selectBridgePhase,
  setBridgeAutoCycle,
  setBridgeGuidedTour,
  stepBridgeDirector,
} from '../hyperionActivityDirector';
import { HyperionCommandFoleyEngine } from '../hyperionAudioFoley';

const SRC_DIR = resolve(process.cwd(), 'src');

function stripComments(txt: string): string {
  return txt
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

describe('HYPERION ATELIER v20.0 — Wave 19 Living 68-System Command Bridge Director & Procedural Foley', () => {
  it('defines all 4 bilingual EN/VI choreography phases with distinct actors, surge shield & verified crown profiles', () => {
    expect(BRIDGE_ACTIVITY_PHASES).toHaveLength(4);
    expect(BRIDGE_ACTIVITY_PHASES.map((p) => p.labelEn)).toEqual([
      '01 Architect Twin',
      '02 68-App Mesh',
      '03 5K RPS Burst',
      '04 68/68 Verified',
    ]);
    expect(BRIDGE_ACTIVITY_PHASES.map((p) => p.labelVi)).toEqual([
      '01 Bản Sao Kiến Trúc',
      '02 Mạng Lưới 68 Hệ Thống',
      '03 Xung Tải 5,000 RPS',
      '04 Chuẩn 68/68 Live',
    ]);

    // Phase 3 exclusively triggers the 5K RPS Surge Shield
    expect(BRIDGE_ACTIVITY_PHASES[2].surgeShieldStrength).toBe(1);
    expect(BRIDGE_ACTIVITY_PHASES[0].surgeShieldStrength).toBe(0);
    expect(BRIDGE_ACTIVITY_PHASES[1].surgeShieldStrength).toBe(0);
    expect(BRIDGE_ACTIVITY_PHASES[3].surgeShieldStrength).toBe(0);

    // Phase 4 exclusively locks the 68/68 Live Verified Crown Halo
    expect(BRIDGE_ACTIVITY_PHASES[3].verifiedCrownStrength).toBe(1);
    expect(BRIDGE_ACTIVITY_PHASES[0].verifiedCrownStrength).toBe(0);
    expect(BRIDGE_ACTIVITY_PHASES[1].verifiedCrownStrength).toBe(0);
    expect(BRIDGE_ACTIVITY_PHASES[2].verifiedCrownStrength).toBe(0);

    // All camera and tour poses must be finite 3D vectors
    for (const phase of BRIDGE_ACTIVITY_PHASES) {
      expect(phase.cameraPose.pos.every(Number.isFinite)).toBe(true);
      expect(phase.cameraPose.lookAt.every(Number.isFinite)).toBe(true);
      expect(phase.tourPose.pos.every(Number.isFinite)).toBe(true);
      expect(phase.tourPose.lookAt.every(Number.isFinite)).toBe(true);
    }
  });

  it('registers all 6 distinct orbiting luminous domain constellation satellites', () => {
    expect(DOMAIN_SATELLITE_SPECS).toHaveLength(6);
    expect(DOMAIN_SATELLITE_SPECS.map((s) => s.labelEn)).toEqual([
      'AI & RAG',
      'Distributed .NET',
      'Aerospace 3D',
      'FinTech & ZK',
      'Physics Twin',
      'Live Commerce',
    ]);
    const uniqueShapes = new Set(DOMAIN_SATELLITE_SPECS.map((s) => s.shape));
    expect(uniqueShapes.size).toBe(6);
    const totalSystems = DOMAIN_SATELLITE_SPECS.reduce((acc, s) => acc + s.systemsCount, 0);
    expect(totalSystems).toBe(68);
  });

  it('strictly clamps dt <= 0.05s and handles NaN, negative, and lag-spike frame deltas cleanly', () => {
    expect(MAX_DIRECTOR_DT).toBe(0.05);
    expect(clampDirectorDt(0.5)).toBe(0.05);
    expect(clampDirectorDt(999)).toBe(0.05);
    expect(clampDirectorDt(-1.2)).toBe(0);
    expect(clampDirectorDt(Number.NaN)).toBe(0);
    expect(clampDirectorDt(0.016)).toBeCloseTo(0.016, 6);

    expect(normalizePhaseIndex(-1)).toBe(3);
    expect(normalizePhaseIndex(4)).toBe(0);
    expect(normalizePhaseIndex(7)).toBe(3);
    expect(getBridgePhase(2).id).toBe('rps-burst');
  });

  it('drives smooth exponential transitions, auto-cycle wraparound, manual override, guided tour & reduced-motion snap', () => {
    let state = createBridgeDirectorState(0);
    expect(state.phaseIndex).toBe(0);
    expect(state.autoCycle).toBe(false);
    expect(state.guidedTour).toBe(false);

    // Enable auto-cycle and step with clamped dt across full interval
    state = setBridgeAutoCycle(state, true);
    state = setBridgeGuidedTour(state, true);
    expect(state.autoCycle).toBe(true);
    expect(state.guidedTour).toBe(true);

    let transitions = 0;
    const stepsForOneCycle = Math.ceil((AUTO_CYCLE_INTERVAL_SEC + 0.1) / 0.05);
    for (let i = 0; i < stepsForOneCycle; i += 1) {
      const res = stepBridgeDirector(state, 0.25, false); // 0.25s clamped to 0.05s
      state = res.state;
      if (res.phaseChanged) transitions += 1;
    }
    expect(transitions).toBe(1);
    expect(state.phaseIndex).toBe(1);
    expect(state.phaseId).toBe('mesh-68');

    // Cycle through remaining phases back to 0
    state = cycleNextBridgePhase(state);
    expect(state.phaseIndex).toBe(2);
    state = cycleNextBridgePhase(state);
    expect(state.phaseIndex).toBe(3);
    state = cycleNextBridgePhase(state);
    expect(state.phaseIndex).toBe(0);

    // Manual phase select disables auto-cycle and blends Surge Shield smoothly to 1.0
    state = setBridgeAutoCycle(state, true);
    state = selectBridgePhase(state, 2, true);
    expect(state.autoCycle).toBe(false);
    expect(state.phaseIndex).toBe(2);
    for (let i = 0; i < 40; i += 1) {
      state = stepBridgeDirector(state, 0.05, false).state;
    }
    expect(state.surgeBlend).toBeGreaterThan(0.98);
    expect(state.crownBlend).toBeLessThan(0.02);

    // Reduced-motion immediately snaps blends to Phase 4 without auto-advancing
    state = setBridgeAutoCycle(selectBridgePhase(state, 3, false), true);
    const reducedStep = stepBridgeDirector(state, 0.05, true);
    expect(reducedStep.phaseChanged).toBe(false);
    expect(reducedStep.state.crownBlend).toBe(1);
    expect(reducedStep.state.surgeBlend).toBe(0);
  });

  it('starts muted by default and gracefully handles missing Web Audio API in headless/SSR runtimes', () => {
    const foley = new HyperionCommandFoleyEngine();
    expect(foley.isEnabled()).toBe(false);
    expect(foley.isAudible()).toBe(false);
    expect(foley.isSilencedBySystem()).toBe(false);

    // Safe no-ops while muted or when window.AudioContext is absent
    expect(foley.playPhaseTransition(2)).toBe(false);
    expect(foley.playSatelliteInteract('hover', 0.2)).toBe(false);
    expect(foley.playSatelliteInteract('click', -0.2)).toBe(false);
    expect(foley.playTourToggle(true)).toBe(false);

    // Attempting to toggle in Node (without AudioContext) fails cleanly without throwing
    expect(foley.toggle()).toBe(false);
    expect(foley.isEnabled()).toBe(false);

    // System silence state tracking (tvt:pause-bg-webgl / document.hidden)
    foley.setSystemSilenced(true);
    expect(foley.isSilencedBySystem()).toBe(true);
    expect(foley.isAudible()).toBe(false);
    foley.setSystemSilenced(false);
    expect(foley.isSilencedBySystem()).toBe(false);

    expect(() => foley.dispose()).not.toThrow();
  });

  it('enforces zero PointLight, zero MeshPhysicalMaterial, zero += 0.016, zero backdrop-filter, zero emojis & back-tilted hair across Wave 19 files', () => {
    const emojiOrDingbat = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
    const fixedStepBug = /\b[a-zA-Z_]\w*\s*\+=\s*0\.016\b/;

    const wave19Files = [
      'engines/hyperionActivityDirector.ts',
      'engines/hyperionAudioFoley.ts',
      'graphics/livingCommandBridgeActors.ts',
      'components/HeroShowcaseStage3D.tsx',
      'components/HeroFlagshipShowcase.tsx',
    ];

    for (const rel of wave19Files) {
      const raw = readFileSync(resolve(SRC_DIR, rel), 'utf-8');
      const code = stripComments(raw);
      expect(emojiOrDingbat.test(raw), `Emoji/dingbat found in ${rel}`).toBe(false);
      expect(fixedStepBug.test(code), `+= 0.016 found in ${rel}`).toBe(false);
      expect(code, `PointLight found in ${rel}`).not.toMatch(/new\s+(?:THREE\.)?PointLight\b/);
      expect(code, `MeshPhysicalMaterial found in ${rel}`).not.toMatch(/new\s+(?:THREE\.)?MeshPhysicalMaterial\b/);
      expect(code, `backdrop-filter/blur found in ${rel}`).not.toMatch(/backdrop-(?:blur|filter)/);
    }

    // Verify 3D Architect hair dome is strictly back-tilted so face is never obscured
    const actorsSrc = readFileSync(resolve(SRC_DIR, 'graphics/livingCommandBridgeActors.ts'), 'utf-8');
    expect(actorsSrc).toContain('Math.PI * 0.45');
    expect(actorsSrc).toContain('hairCap.rotation.x = -0.46');
    expect(actorsSrc).toContain('hairCap.position.set(0, 0.042, -0.052)');
    expect(actorsSrc).toContain('catchlight');
    expect(actorsSrc).toContain('eyelidMeshes');
  });
});
