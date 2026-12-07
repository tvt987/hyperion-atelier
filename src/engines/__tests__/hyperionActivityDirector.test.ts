import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AUTO_CYCLE_INTERVAL_SEC,
  BRIDGE_ACTIVITY_PHASES,
  clampDirectorDt,
  createBridgeDirectorState,
  cycleNextBridgePhase,
  getBridgePhase,
  LIVE_SYSTEM_PROBE_SPECS,
  MAX_DIRECTOR_DT,
  normalizePhaseIndex,
  selectBridgePhase,
  setBridgeAutoCycle,
  setBridgeGuidedTour,
  stepBridgeDirector,
} from '../hyperionActivityDirector';
import { HyperionCommandFoleyEngine } from '../hyperionAudioFoley';

const ROOT_DIR = process.cwd();
const SRC_DIR = resolve(ROOT_DIR, 'src');
const DOCS_DIR = resolve(ROOT_DIR, 'docs');

function stripComments(txt: string): string {
  return txt
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

describe('HYPERION ATELIER v20.0 — Wave 21D Non-Human Command Bridge Instruments, Director & Procedural Foley', () => {
  it('defines all 4 bilingual EN/VI choreography phases & 4 Guided Tour stops spotlighting Neural-Core Gyroscope, 6 Probe Drones & Articulated HUD Wings', () => {
    expect(BRIDGE_ACTIVITY_PHASES).toHaveLength(4);
    expect(BRIDGE_ACTIVITY_PHASES.map((p) => p.labelEn)).toEqual([
      '01 Neural Core',
      '02 6-Probe Sweep',
      '03 HUD Calibration',
      '04 68/68 Equilibrium',
    ]);
    expect(BRIDGE_ACTIVITY_PHASES.map((p) => p.labelVi)).toEqual([
      '01 Lõi Gyroscope',
      '02 Quét 6 Drone',
      '03 Hiệu Chuẩn Cánh',
      '04 Cân Bằng 68/68',
    ]);

    // Tour Stop 01 must cleanly frame the Neural-Core Gyroscope, 6 Probe Drones & Articulated HUD Wings
    const stop01 = BRIDGE_ACTIVITY_PHASES[0];
    expect(stop01.id).toBe('neural-ignition');
    expect(stop01.tourCaptionEn).toContain('Neural-Core Gyroscope');
    expect(stop01.tourCaptionEn).toContain('6 Probe Drones');
    expect(stop01.tourCaptionEn).toContain('Articulated HUD Wings');
    expect(stop01.tourCaptionVi).toContain('Gyroscope');
    expect(stop01.tourPose.pos[2]).toBeGreaterThan(4.2);
    expect(stop01.tourPose.pos[2]).toBeLessThan(6.0);

    // Phase 2 peaks 6-Probe Fleet Sweep; Phase 3 peaks HUD Calibration; Phase 4 locks 68-System Equilibrium
    expect(BRIDGE_ACTIVITY_PHASES[1].probeSweepStrength).toBe(1);
    expect(BRIDGE_ACTIVITY_PHASES[2].calibrationScanStrength).toBe(1);
    expect(BRIDGE_ACTIVITY_PHASES[2].wingDeployStrength).toBe(1);
    expect(BRIDGE_ACTIVITY_PHASES[3].equilibriumLockStrength).toBe(1);
    expect(BRIDGE_ACTIVITY_PHASES[0].equilibriumLockStrength).toBe(0);
    expect(BRIDGE_ACTIVITY_PHASES[1].equilibriumLockStrength).toBe(0);
    expect(BRIDGE_ACTIVITY_PHASES[2].equilibriumLockStrength).toBe(0);

    // All camera poses, tour poses & bilingual tour captions must be valid and finite
    for (const phase of BRIDGE_ACTIVITY_PHASES) {
      expect(phase.cameraPose.pos.every(Number.isFinite)).toBe(true);
      expect(phase.cameraPose.lookAt.every(Number.isFinite)).toBe(true);
      expect(phase.tourPose.pos.every(Number.isFinite)).toBe(true);
      expect(phase.tourPose.lookAt.every(Number.isFinite)).toBe(true);
      expect(phase.tourCaptionEn.length).toBeGreaterThan(20);
      expect(phase.tourCaptionVi.length).toBeGreaterThan(20);
    }
  });

  it('registers all 6 orbiting Live-System Telemetry Probe Drones spanning all 68 flagship systems', () => {
    expect(LIVE_SYSTEM_PROBE_SPECS).toHaveLength(6);
    expect(LIVE_SYSTEM_PROBE_SPECS.map((s) => s.labelEn)).toEqual([
      'DeepTech',
      'Finance & Crypto',
      'AI & Silicon',
      'Robotics & Aero',
      'Commerce & SaaS',
      'Hubs',
    ]);
    const uniqueShapes = new Set(LIVE_SYSTEM_PROBE_SPECS.map((s) => s.shape));
    expect(uniqueShapes.size).toBe(6);
    const totalSystems = LIVE_SYSTEM_PROBE_SPECS.reduce((acc, s) => acc + s.systemsCount, 0);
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
    expect(getBridgePhase(2).id).toBe('wing-calibration');
  });

  it('drives smooth exponential transitions, auto-cycle wraparound, manual override, guided tour & reduced-motion snap', () => {
    let state = createBridgeDirectorState(0);
    expect(state.phaseIndex).toBe(0);
    expect(state.phaseId).toBe('neural-ignition');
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
    expect(state.phaseId).toBe('probe-sweep');

    // Cycle through remaining phases back to 0
    state = cycleNextBridgePhase(state);
    expect(state.phaseIndex).toBe(2);
    expect(state.phaseId).toBe('wing-calibration');
    state = cycleNextBridgePhase(state);
    expect(state.phaseIndex).toBe(3);
    expect(state.phaseId).toBe('equilibrium-lock');
    state = cycleNextBridgePhase(state);
    expect(state.phaseIndex).toBe(0);

    // Manual phase select disables auto-cycle and blends Calibration & Wing Deploy smoothly to 1.0
    state = setBridgeAutoCycle(state, true);
    state = selectBridgePhase(state, 2, true);
    expect(state.autoCycle).toBe(false);
    expect(state.phaseIndex).toBe(2);
    for (let i = 0; i < 40; i += 1) {
      state = stepBridgeDirector(state, 0.05, false).state;
    }
    expect(state.calibrationBlend).toBeGreaterThan(0.98);
    expect(state.wingDeployBlend).toBeGreaterThan(0.98);
    expect(state.equilibriumBlend).toBeLessThan(0.02);

    // Reduced-motion immediately snaps blends to Phase 4 without auto-advancing
    state = setBridgeAutoCycle(selectBridgePhase(state, 3, false), true);
    const reducedStep = stepBridgeDirector(state, 0.05, true);
    expect(reducedStep.phaseChanged).toBe(false);
    expect(reducedStep.state.equilibriumBlend).toBe(1);
    expect(reducedStep.state.calibrationBlend).toBeCloseTo(0.52, 6);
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

  it('enforces zero human figure remnants, verifies Neural-Core Gyroscope + 6 Probe Drones + Articulated HUD Wings, and locks 0-PointLight / 60 FPS invariants', () => {
    const emojiOrDingbat = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
    const fixedStepBug = /\b[a-zA-Z_]\w*\s*\+=\s*0\.016\b/;

    const bridgeFiles = [
      'engines/hyperionActivityDirector.ts',
      'engines/hyperionAudioFoley.ts',
      'graphics/livingCommandBridgeActors.ts',
      'components/HeroShowcaseStage3D.tsx',
      'components/HeroFlagshipShowcase.tsx',
    ];

    const forbiddenHumanPatterns: RegExp[] = [
      /\bskinMat\b/i,
      /\bhairCap\b/i,
      /\bhairBack\b/i,
      /\beyelidMeshes\b/i,
      /\bsmileArc\b/i,
      /\btorsoPivot\b/i,
      /\barchitectAnchor\b/i,
      /\barchitectBody\b/i,
      /\bbootMat\b/i,
      /\btrousersMat\b/i,
      /\bjacketMat\b/i,
      /\barchitect-twin\b/i,
      /Architect Twin/i,
      /Bản Sao Kiến Trúc/i,
      /Bản sao Kiến Trúc/i,
    ];

    for (const rel of bridgeFiles) {
      const raw = readFileSync(resolve(SRC_DIR, rel), 'utf-8');
      const code = stripComments(raw);
      expect(emojiOrDingbat.test(raw), `Emoji/dingbat found in ${rel}`).toBe(false);
      expect(fixedStepBug.test(code), `+= 0.016 found in ${rel}`).toBe(false);
      expect(code, `PointLight found in ${rel}`).not.toMatch(/new\s+(?:THREE\.)?PointLight\b/);
      expect(code, `MeshPhysicalMaterial found in ${rel}`).not.toMatch(
        /new\s+(?:THREE\.)?MeshPhysicalMaterial\b/
      );
      expect(code, `backdrop-filter/blur found in ${rel}`).not.toMatch(/backdrop-(?:blur|filter)/);

      for (const pat of forbiddenHumanPatterns) {
        expect(pat.test(raw), `Human figure remnant ${pat} found in ${rel}`).toBe(false);
      }
    }

    // Verify all 4 standalone Markdown docs also contain zero cartoon human bridge remnants
    const docFiles = [
      '01-project-overview.md',
      '02-user-guide.md',
      '03-tech-architecture.md',
      '04-engineering-skills.md',
    ];
    for (const docFile of docFiles) {
      const docRaw = readFileSync(resolve(DOCS_DIR, docFile), 'utf-8');
      for (const pat of forbiddenHumanPatterns) {
        expect(pat.test(docRaw), `Human figure remnant ${pat} found in docs/${docFile}`).toBe(false);
      }
    }

    // Verify the 3 bespoke non-human instruments are constructed in livingCommandBridgeActors.ts
    const actorsSrc = readFileSync(resolve(SRC_DIR, 'graphics/livingCommandBridgeActors.ts'), 'utf-8');
    expect(actorsSrc).toContain("gyroCoreRoot.name = 'HyperionNeuralGyroCore'");
    expect(actorsSrc).toContain("outerGimbal.name = 'outerGimbal'");
    expect(actorsSrc).toContain("midGimbal.name = 'midGimbal'");
    expect(actorsSrc).toContain("innerVernierRing.name = 'innerVernierRing'");
    expect(actorsSrc).toContain('const vernierTickCount = 24');
    expect(actorsSrc).toContain('new THREE.InstancedMesh');
    expect(actorsSrc).toContain("probeFleetGroup.name = 'LiveSystemProbeFleet'");
    expect(actorsSrc).toContain("hudWingsGroup.name = 'ArticulatedTelemetryHudWings'");
    expect(actorsSrc).toContain('OpticalCalibrationArmLeft');
    expect(actorsSrc).toContain('OpticalCalibrationArmRight');
    expect(actorsSrc).toContain('68 LIVE SYSTEMS · 60 FPS · 100% CI GREEN');
  });
});
