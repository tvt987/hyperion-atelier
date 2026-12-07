import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  createChoreographyFrameBuffer,
  createWildfireDirectorState,
  evaluateWildfireChoreography,
  stepWildfireDirectorInPlace,
  type WildfireChoreographyContext,
} from '../wildfireActivityDirector';
import {
  GUIDED_TOUR_STOPS,
  createGuidedTourCameraBuffer,
  createGuidedTourState,
  evaluateGuidedTourCamera,
  selectGuidedTourStop,
  startGuidedTour,
  stepGuidedTourInPlace,
  stopGuidedTour,
  type GuidedTourContext,
  type GuidedTourStopId,
} from '../wildfireGuidedTour';
import {
  WildfireAudioFoleyController,
  computeDopplerPitchRatio,
  computeWildfireFoleyParams,
  type WildfireAudioTelemetry,
} from '../wildfireAudioFoley';
import { sampleSierraElevation, TERRAIN_HALF_SIZE } from '../../graphics/sierraTerrain';
import { COMMAND_POST_XZ } from '../../graphics/livingWildfireActors';

const WEB_ROOT = resolve(__dirname, '../../..');
const SRC_ROOT = resolve(__dirname, '../..');

function makeChoreoCtx(slopeDeg = 16): WildfireChoreographyContext {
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
    slopeDeg,
    terrainHalfSize: TERRAIN_HALF_SIZE,
    sampleElevation: sampleSierraElevation,
  };
}

function makeTourCtx(slopeDeg = 16): GuidedTourContext {
  return {
    commandPostXZ: COMMAND_POST_XZ,
    slopeDeg,
    terrainHalfSize: TERRAIN_HALF_SIZE,
    sampleElevation: sampleSierraElevation,
  };
}

function createMockAudioContext() {
  const makeParam = () => ({
    setValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  const makeNode = () => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    onended: null as null | (() => void),
    buffer: null as unknown,
    loop: false,
    type: '',
    gain: makeParam(),
    frequency: makeParam(),
    Q: makeParam(),
    pan: makeParam(),
  });

  const ctx = {
    state: 'running' as AudioContextState,
    sampleRate: 44100,
    currentTime: 1.25,
    destination: {},
    createBuffer: vi.fn((_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    })),
    createBufferSource: vi.fn(() => makeNode()),
    createBiquadFilter: vi.fn(() => makeNode()),
    createGain: vi.fn(() => makeNode()),
    createOscillator: vi.fn(() => makeNode()),
    createStereoPanner: vi.fn(() => makeNode()),
    suspend: vi.fn(() => {
      ctx.state = 'suspended';
      return Promise.resolve();
    }),
    resume: vi.fn(() => {
      ctx.state = 'running';
      return Promise.resolve();
    }),
    close: vi.fn(() => {
      ctx.state = 'closed';
      return Promise.resolve();
    }),
  };
  return ctx;
}

describe('Wave 19E Zero-Lag Bundle, Preload & React Transition Hygiene', () => {
  const viteConfig = readFileSync(join(WEB_ROOT, 'vite.config.ts'), 'utf-8');
  const runtimeTs = readFileSync(join(SRC_ROOT, 'graphics', 'studioStageRuntime.ts'), 'utf-8');
  const engineTs = readFileSync(join(SRC_ROOT, 'engines', 'sierraCanyonEngine.ts'), 'utf-8');
  const appTsx = readFileSync(join(SRC_ROOT, 'App.tsx'), 'utf-8');
  const css = readFileSync(join(SRC_ROOT, 'styles', 'terrain-dark.css'), 'utf-8');

  it('excludes three, postprocessing, graphics-aaa, workbench-deep and ProjectDocsDrawer from modulePreload', () => {
    expect(viteConfig).toContain('modulePreload');
    expect(viteConfig).toContain('resolveDependencies');
    expect(viteConfig).toContain('ProjectDocsDrawer');
    expect(viteConfig).toContain('workbench-deep');
    expect(viteConfig).toContain('graphics-aaa');
    expect(viteConfig).toContain('postprocessing');
    expect(viteConfig).toContain('"three"');
    expect(viteConfig).toContain('"physics-core"');
  });

  it('lazy-loads EffectComposer/UnrealBloomPass via dynamic import() and eliminates 2048px shadow maps', () => {
    expect(runtimeTs).not.toMatch(/^\s*import\s+.*EffectComposer/m);
    expect(runtimeTs).not.toMatch(/^\s*import\s+.*UnrealBloomPass/m);
    expect(runtimeTs).not.toMatch(/^\s*import\s+.*OutputPass/m);
    expect(runtimeTs).not.toMatch(/^\s*import\s+.*RenderPass/m);
    expect(runtimeTs).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(runtimeTs).toContain("import('three/examples/jsm/postprocessing/UnrealBloomPass.js')");
    expect(runtimeTs).toContain('THREE.BasicShadowMap');
    expect(runtimeTs).toContain('shadowMapSize: 512');
    expect(runtimeTs).toContain('shadowMapSize: 1024');
    expect(runtimeTs).not.toContain('2048');
    expect(engineTs).not.toContain('2048');
  });

  it('defers non-urgent slider & preset computations with useDeferredValue + startTransition and keeps zero backdrop-filter', () => {
    expect(appTsx).toContain('useDeferredValue');
    expect(appTsx).toContain('startTransition');
    expect(appTsx).toContain('guided-tour-toggle');
    expect(appTsx).toContain('audio-foley-toggle');
    expect(css).not.toContain('backdrop-filter');
  });
});

describe('Wave 19E 4-Stop Guided Cinematic Camera Tour Kinematics', () => {
  it('defines all 4 Sierra wildfire tour stops in exact cinematic order and cycles cleanly with dt clamping', () => {
    expect(GUIDED_TOUR_STOPS.map((s) => s.id)).toEqual([
      'command_post',
      'airtanker_drop',
      'heli_lidar',
      'canyon_basin',
    ]);

    let state = createGuidedTourState(false, 0);
    // Inactive tour never advances
    expect(stepGuidedTourInPlace(state, 0.05, true)).toBe(false);
    expect(state.totalElapsedSec).toBe(0);

    state = startGuidedTour(state, 0);
    const visited: GuidedTourStopId[] = [GUIDED_TOUR_STOPS[state.stopIndex].id];

    // Step with oversized raw dt (0.4s -> clamped to 0.05s) across > 26s total
    for (let i = 0; i < 560; i++) {
      const changed = stepGuidedTourInPlace(state, 0.4, true);
      if (changed) {
        visited.push(GUIDED_TOUR_STOPS[state.stopIndex].id);
      }
    }

    expect(visited.slice(0, 5)).toEqual([
      'command_post',
      'airtanker_drop',
      'heli_lidar',
      'canyon_basin',
      'command_post',
    ]);
    expect(state.completedLoops).toBeGreaterThanOrEqual(1);
    expect(state.totalElapsedSec).toBeCloseTo(560 * 0.05, 3);

    // Paused simulation freezes tour clock; stopGuidedTour disables tour cleanly
    const frozenElapsed = state.totalElapsedSec;
    expect(stepGuidedTourInPlace(state, 0.05, false)).toBe(false);
    expect(state.totalElapsedSec).toBe(frozenElapsed);

    state = stopGuidedTour(state);
    expect(state.active).toBe(false);
  });

  it('computes distinct terrain-safe camera poses for all 4 stops with zero per-frame allocations', () => {
    const dirState = createWildfireDirectorState('airtanker', false);
    for (let i = 0; i < 10; i++) stepWildfireDirectorInPlace(dirState, 0.05, true);
    const frameBuf = createChoreographyFrameBuffer();
    const outBuf = createGuidedTourCameraBuffer();

    for (const slopeDeg of [0, 16, 40]) {
      const choreo = evaluateWildfireChoreography(dirState, makeChoreoCtx(slopeDeg), frameBuf);
      const tourCtx = makeTourCtx(slopeDeg);
      const positions: Array<[number, number, number]> = [];

      for (let stopIdx = 0; stopIdx < GUIDED_TOUR_STOPS.length; stopIdx++) {
        const tState = selectGuidedTourStop(createGuidedTourState(false), stopIdx);
        stepGuidedTourInPlace(tState, 0.05, true);
        const sample = evaluateGuidedTourCamera(tState, choreo, tourCtx, outBuf);

        expect(sample).toBe(outBuf); // Strictly in-place zero-GC reuse
        expect(Number.isFinite(sample.posX)).toBe(true);
        expect(Number.isFinite(sample.posY)).toBe(true);
        expect(Number.isFinite(sample.posZ)).toBe(true);
        expect(Number.isFinite(sample.targetX)).toBe(true);
        expect(Number.isFinite(sample.targetY)).toBe(true);
        expect(Number.isFinite(sample.targetZ)).toBe(true);

        const groundY = sampleSierraElevation(sample.posX, sample.posZ, slopeDeg);
        expect(sample.posY).toBeGreaterThanOrEqual(groundY + 4.49);
        positions.push([sample.posX, sample.posY, sample.posZ]);
      }

      // Command Post close-up and Full Basin overview must be meaningfully separated viewpoints
      const distCmdToBasin = Math.hypot(
        positions[0][0] - positions[3][0],
        positions[0][1] - positions[3][1],
        positions[0][2] - positions[3][2],
      );
      expect(distCmdToBasin).toBeGreaterThan(20);
    }
  });
});

describe('Wave 19E Procedural Web Audio Sierra Wildfire Foley & Fallback', () => {
  const baseTelemetry: WildfireAudioTelemetry = {
    windSpeedKmh: 24,
    windBoostFactor: 1.0,
    flameScale: 1.0,
    byramNorm: 0.65,
    extinguishBlend: 0.0,
    retardantDropStrength: 0.0,
    phase: 'recon',
    vlatX: -12,
    vlatY: 22,
    vlatZ: 10,
    vlatVx: -16,
    vlatVz: 14,
    camX: -43,
    camY: 18,
    camZ: 42,
    camRightX: 0.707,
    camRightZ: 0.707,
  };

  it('computes approaching > 1.0 and receding < 1.0 Doppler pitch shifts within safe acoustic bounds', () => {
    // Moving directly toward camera (-X, +Z from aircraft toward camera)
    const approaching = computeDopplerPitchRatio(30, 4, -30, -25, 25);
    const receding = computeDopplerPitchRatio(30, 4, -30, 25, -25);
    const extreme = computeDopplerPitchRatio(10, 0, 0, -900, 0);

    expect(approaching).toBeGreaterThan(1.02);
    expect(receding).toBeLessThan(0.98);
    expect(extreme).toBeLessThanOrEqual(1.22);
    expect(computeDopplerPitchRatio(0, 0, 0, 10, 10)).toBe(1.0);
  });

  it('modulates wind bed, fire rumble, and Phos-Chek retardant whoosh cleanly across phases', () => {
    const reconMix = computeWildfireFoleyParams(baseTelemetry);
    const gustMix = computeWildfireFoleyParams({
      ...baseTelemetry,
      windSpeedKmh: 52,
      windBoostFactor: 2.45,
      phase: 'wind_gust',
    });
    const dropMix = computeWildfireFoleyParams({
      ...baseTelemetry,
      phase: 'airtanker',
      retardantDropStrength: 0.96,
      vlatX: -28,
      vlatY: 19,
      vlatZ: 28,
    });
    const heldMix = computeWildfireFoleyParams({
      ...baseTelemetry,
      phase: 'line_held',
      flameScale: 0.06,
      extinguishBlend: 1.0,
    });

    expect(gustMix.windGain).toBeGreaterThan(reconMix.windGain);
    expect(gustMix.windFilterHz).toBeGreaterThan(reconMix.windFilterHz);
    expect(dropMix.retardantWhooshGain).toBeGreaterThan(0.08);
    expect(dropMix.tankerGain).toBeGreaterThan(reconMix.tankerGain);
    expect(heldMix.fireRumbleGain).toBe(0);
  });

  it('starts muted by default and falls back safely with zero throws when AudioContext is unavailable', () => {
    const ctrl = new WildfireAudioFoleyController({ audioContextFactory: null });
    expect(ctrl.isSupported()).toBe(false);
    expect(ctrl.getStatus()).toEqual({
      supported: false,
      enabled: false,
      effectivelyAudible: false,
      mutedReason: 'unsupported',
    });

    expect(ctrl.setEnabled(true)).toBe(false);
    expect(() => ctrl.updateTelemetry(baseTelemetry)).not.toThrow();
    expect(() => ctrl.triggerRadioChime('phase')).not.toThrow();
    expect(() => ctrl.triggerRetardantDropCue()).not.toThrow();
    expect(() => ctrl.setExternalPaused(true)).not.toThrow();
    expect(() => ctrl.dispose()).not.toThrow();
  });

  it('defers AudioContext instantiation until opt-in and auto-silences cleanly on Docs/pause', () => {
    const mockCtx = createMockAudioContext();
    const factory = vi.fn(() => mockCtx as unknown as AudioContext);
    const ctrl = new WildfireAudioFoleyController({ audioContextFactory: factory });

    // Muted by default -> zero AudioContext creation on startup!
    expect(factory).not.toHaveBeenCalled();
    expect(ctrl.getStatus().enabled).toBe(false);
    expect(ctrl.getStatus().mutedReason).toBe('user-off');

    // Explicit opt-in initializes graph and activates audio
    expect(ctrl.setEnabled(true)).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(ctrl.getStatus().effectivelyAudible).toBe(true);
    expect(ctrl.getStatus().mutedReason).toBe('active');

    ctrl.updateTelemetry(baseTelemetry);
    ctrl.triggerRadioChime('tour');
    ctrl.triggerRetardantDropCue();
    expect(mockCtx.createOscillator).toHaveBeenCalled();

    // Docs open / simulation pause auto-silences & suspends cleanly
    ctrl.setExternalPaused(true);
    expect(ctrl.getStatus().effectivelyAudible).toBe(false);
    expect(ctrl.getStatus().mutedReason).toBe('external-paused');
    expect(mockCtx.suspend).toHaveBeenCalled();

    // Resuming restores audio cleanly when user still opted in
    ctrl.setExternalPaused(false);
    expect(ctrl.getStatus().effectivelyAudible).toBe(true);
    expect(mockCtx.resume).toHaveBeenCalled();

    // Explicit mute + full disposal closes AudioContext
    ctrl.setEnabled(false);
    expect(ctrl.getStatus().mutedReason).toBe('user-off');
    ctrl.dispose();
    expect(mockCtx.close).toHaveBeenCalledTimes(1);
  });
});
