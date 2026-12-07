// @ts-expect-error Node built-in module available in Vitest runtime
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in module available in Vitest runtime
import { dirname, join, resolve } from 'node:path';
// @ts-expect-error Node built-in module available in Vitest runtime
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  CONSENSUS_TOUR_STOPS,
  ConsensusGuidedTourController,
  MAX_TOUR_DT_SEC,
  clampTourDt,
  getTourStopByIndex,
  interpolateSphericalCamera,
  smoothstepC2,
  wrapAnglePi
} from '../consensusGuidedTour';
import {
  ConsensusAudioFoley,
  type AudioBufferLike,
  type AudioBufferSourceNodeLike,
  type AudioContextLike,
  type AudioParamLike,
  type BiquadFilterNodeLike,
  type GainNodeLike,
  type OscillatorNodeLike
} from '../consensusAudioFoley';
import {
  detectRenderTier,
  isIntegratedGpuRenderer,
  shouldEnablePostprocessing
} from '../../graphics/studioStageRuntime';
import {
  clampObservatoryPanTarget,
  computeObservatoryColonnadeCutaway
} from '../../graphics/ConsensusObservatoryScene';
import { getTranslations } from '../../i18n/translations';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = resolve(CURRENT_DIR, '..', '..');
const WEB_ROOT = resolve(SRC_ROOT, '..');

function createMockAudioContext() {
  let state: string = 'running';
  let currentTime = 1.0;
  let oscillatorsCreated = 0;
  let filtersCreated = 0;
  let bufferSourcesCreated = 0;
  let resumeCalls = 0;
  let suspendCalls = 0;
  let closeCalls = 0;
  const gainHistory: number[] = [];

  const makeParam = (initial = 0, record = false): AudioParamLike => ({
    value: initial,
    setValueAtTime(v: number) {
      this.value = v;
      if (record) gainHistory.push(v);
    },
    linearRampToValueAtTime(v: number) {
      this.value = v;
      if (record) gainHistory.push(v);
    },
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
      if (record) gainHistory.push(v);
    },
    cancelScheduledValues() {
      // no-op
    }
  });

  const destination = { connect: () => destination };

  const ctx: AudioContextLike = {
    get currentTime() {
      return currentTime;
    },
    sampleRate: 24000,
    get state() {
      return state;
    },
    destination,
    createGain(): GainNodeLike {
      const isMaster = gainHistory.length === 0;
      return {
        gain: makeParam(0.0001, isMaster),
        connect: () => destination,
        disconnect: () => {}
      };
    },
    createOscillator(): OscillatorNodeLike {
      oscillatorsCreated += 1;
      return {
        type: 'sine',
        frequency: makeParam(440),
        connect: () => destination,
        disconnect: () => {},
        start: () => {},
        stop: () => {}
      };
    },
    createBiquadFilter(): BiquadFilterNodeLike {
      filtersCreated += 1;
      return {
        type: 'lowpass',
        frequency: makeParam(400),
        Q: makeParam(1),
        connect: () => destination,
        disconnect: () => {}
      };
    },
    createBuffer(_ch: number, len: number): AudioBufferLike {
      const data = new Float32Array(len);
      return {
        getChannelData: () => data
      };
    },
    createBufferSource(): AudioBufferSourceNodeLike {
      bufferSourcesCreated += 1;
      return {
        buffer: null,
        loop: false,
        connect: () => destination,
        disconnect: () => {},
        start: () => {},
        stop: () => {}
      };
    },
    async resume() {
      resumeCalls += 1;
      state = 'running';
    },
    async suspend() {
      suspendCalls += 1;
      state = 'suspended';
    },
    async close() {
      closeCalls += 1;
      state = 'closed';
    }
  };

  return {
    ctx,
    advanceTime(sec: number) {
      currentTime += sec;
    },
    stats: () => ({
      state,
      oscillatorsCreated,
      filtersCreated,
      bufferSourcesCreated,
      resumeCalls,
      suspendCalls,
      closeCalls,
      gainHistory
    })
  };
}

describe('Wave 19E — Zero-Lag Hardening, Guided Tour & Procedural Web Audio Foley', () => {
  const viteCfg = readFileSync(join(WEB_ROOT, 'vite.config.ts'), 'utf-8');
  const runtimeTs = readFileSync(join(SRC_ROOT, 'graphics', 'studioStageRuntime.ts'), 'utf-8');
  const sceneTs = readFileSync(join(SRC_ROOT, 'graphics', 'ConsensusObservatoryScene.ts'), 'utf-8');
  const appTsx = readFileSync(join(SRC_ROOT, 'App.tsx'), 'utf-8');
  const workbenchTsx = readFileSync(join(SRC_ROOT, 'components', 'WorkbenchDeep.tsx'), 'utf-8');
  const stageTsx = readFileSync(join(SRC_ROOT, 'components', 'ConsensusObservatoryStage.tsx'), 'utf-8');
  const css = readFileSync(join(SRC_ROOT, 'styles', 'tokens.css'), 'utf-8');

  it('enforces lean T=0 bundle/preload hygiene and isolates vite/preload-helper in lightweight vendor-react', () => {
    expect(viteCfg).toContain('modulePreload');
    expect(viteCfg).toContain('resolveDependencies');
    expect(viteCfg).toContain('ProjectDocsDrawer');
    expect(viteCfg).toContain('workbench-deep');
    expect(viteCfg).toContain('postprocessing');
    expect(viteCfg).toContain('three-postprocessing');
    expect(viteCfg).toContain('vite/preload-helper');
    expect(appTsx).toContain("lazy(() => import('./components/ConsensusObservatoryStage'))");
    expect(appTsx).toContain("lazy(() => import('./components/WorkbenchDeep'))");
    expect(appTsx).toContain("lazy(() => import('./components/ProjectDocsDrawer'))");
  });

  it('clamps shadow maps <=1024 on discrete GPU, 512 BasicShadowMap on SwiftShader, and has zero static bloom/PointLight/backdrop-filter', () => {
    expect(runtimeTs).not.toContain('shadowMapSize: 2048');
    expect(runtimeTs).toContain('shadowMapSize: 1024');
    expect(runtimeTs).toContain('shadowMapSize: 512');
    expect(runtimeTs).toContain('THREE.BasicShadowMap');
    expect(sceneTs).toContain('Math.min(1024, this.runtime.tierProfile.shadowMapSize)');

    // Zero static EffectComposer/UnrealBloomPass/OutputPass imports
    expect(sceneTs).not.toContain('EffectComposer');
    expect(sceneTs).not.toContain('UnrealBloomPass');
    expect(sceneTs).not.toContain('OutputPass');
    expect(sceneTs).not.toContain('new THREE.PointLight');
    expect(css).not.toContain('backdrop-filter:');

    // Render tier detection & postprocessing gate
    const swProfile = detectRenderTier(null);
    expect(swProfile.tier).toBe('balanced-swiftshader');
    expect(swProfile.shadowMapSize).toBe(512);
    expect(shouldEnablePostprocessing(swProfile)).toBe(false);

    expect(isIntegratedGpuRenderer('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)')).toBe(true);
    expect(
      shouldEnablePostprocessing({
        tier: 'high-gpu',
        rendererString: 'ANGLE (Intel, Intel(R) UHD Graphics 620)',
        vendorString: 'Intel',
        maxDpr: 2,
        shadowMapSize: 1024,
        minFrameIntervalMs: 0,
        shadowAutoUpdate: false
      })
    ).toBe(false);
    expect(
      shouldEnablePostprocessing({
        tier: 'high-gpu',
        rendererString: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)',
        vendorString: 'NVIDIA',
        maxDpr: 2,
        shadowMapSize: 1024,
        minFrameIntervalMs: 0,
        shadowAutoUpdate: true
      })
    ).toBe(true);
  });

  it('wraps non-urgent HotStuff/QC/Byzantine/slider/preset computations in useDeferredValue & startTransition', () => {
    expect(appTsx).toContain('useDeferredValue');
    expect(appTsx).toContain('startTransition');
    expect(workbenchTsx).toContain('useDeferredValue');
    expect(workbenchTsx).toContain('startTransition');
    expect(stageTsx).toContain('data-testid="guided-tour-toggle"');
    expect(stageTsx).toContain('data-testid="audio-foley-toggle"');
  });

  it('evaluates C2 smoothstep spherical camera glides, 4-stop cycle, dt clamping, and manual drag cancellation', () => {
    expect(CONSENSUS_TOUR_STOPS).toHaveLength(4);
    expect(smoothstepC2(-0.5)).toBe(0);
    expect(smoothstepC2(0)).toBe(0);
    expect(smoothstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smoothstepC2(1)).toBe(1);
    expect(smoothstepC2(1.5)).toBe(1);

    // Numerical C1 & C2 smoothness near endpoints (tiny slope & curvature at u->0+)
    const eps = 1e-3;
    const slope0 = (smoothstepC2(eps) - smoothstepC2(0)) / eps;
    const slope1 = (smoothstepC2(1) - smoothstepC2(1 - eps)) / eps;
    expect(slope0).toBeLessThan(1e-4);
    expect(slope1).toBeLessThan(1e-4);

    expect(wrapAnglePi(Math.PI * 1.5)).toBeCloseTo(-Math.PI * 0.5, 6);
    expect(wrapAnglePi(-Math.PI * 1.5)).toBeCloseTo(Math.PI * 0.5, 6);

    expect(clampTourDt(-1)).toBe(0);
    expect(clampTourDt(Number.NaN)).toBe(0);
    expect(clampTourDt(2.5)).toBe(MAX_TOUR_DT_SEC);
    expect(getTourStopByIndex(-1).id).toBe('OBSERVATORY_PANORAMA');
    expect(getTourStopByIndex(4).id).toBe('LEADER_CARRIAGE_CONSOLE');

    // Wave 21C: Stop 01 frames Brass Leader-Baton Carriage & Quorum Console (zero human Consensus Architect!)
    expect(CONSENSUS_TOUR_STOPS[0].titleEn).toContain('Brass Leader-Baton Carriage');
    expect(CONSENSUS_TOUR_STOPS[0].titleVi).toContain('Cỗ Xe Leader Đồng Thau');
    for (const stop of CONSENSUS_TOUR_STOPS) {
      expect(stop.titleEn).not.toMatch(/Consensus Architect|Chief Validator/i);
      expect(stop.titleVi).not.toMatch(/Kiến Trúc Sư/i);
      expect(stop.captionEn).not.toMatch(/Consensus Architect|Chief Validator/i);
      expect(stop.captionVi).not.toMatch(/Kiến Trúc Sư/i);
    }

    // Spherical glide from right-side to left-side keeps safe radial clearance (never cuts through origin!)
    const outPos = { x: 0, y: 0, z: 0 };
    const outTarget = { x: 0, y: 0, z: 0 };
    const stop1 = CONSENSUS_TOUR_STOPS[1];
    const stop2 = CONSENSUS_TOUR_STOPS[2];
    interpolateSphericalCamera(stop1.camPos, stop1.lookAt, stop2.camPos, stop2.lookAt, 0.5, outPos, outTarget);
    const midRadius = Math.hypot(outPos.x - outTarget.x, outPos.y - outTarget.y, outPos.z - outTarget.z);
    expect(midRadius).toBeGreaterThan(6.0);

    // Full 4-stop controller cycle + manual cancellation
    const controller = new ConsensusGuidedTourController();
    const seenStops: string[] = [];
    const unsub = controller.subscribe((snap) => {
      if (snap.active) seenStops.push(snap.stopSpec.id);
    });

    const cam = { x: 0, y: 9.6, z: 16.3 };
    const tgt = { x: 0, y: 2.35, z: -0.8 };
    controller.start(cam, tgt, 0);
    expect(controller.isActive).toBe(true);

    // Step 32 seconds in 0.05s increments -> cycles through all 4 stops & wraps to Stop 01
    for (let i = 0; i < 640; i++) {
      controller.step(0.05, cam, tgt);
    }
    expect(seenStops.slice(0, 5)).toEqual([
      'LEADER_CARRIAGE_CONSOLE',
      'LEADER_RING',
      'BYZANTINE_SLASH',
      'OBSERVATORY_PANORAMA',
      'LEADER_CARRIAGE_CONSOLE'
    ]);

    // Manual pointer drag immediately cancels tour cleanly
    const cancelled = controller.cancel('manual-drag');
    expect(cancelled.active).toBe(false);
    expect(cancelled.cancelReason).toBe('manual-drag');
    expect(controller.step(0.05, cam, tgt).applied).toBe(false);
    unsub();

    // Bilingual tour stop titles & translations have zero emojis
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
    const en = getTranslations('en');
    const vi = getTranslations('vi');
    expect(en.tourLabel).toBe('Tour');
    expect(en.soundOff).toBe('Sound: OFF');
    expect(vi.soundOff).toBe('Âm Thanh: TẮT');
    for (const stop of CONSENSUS_TOUR_STOPS) {
      expect(emojiRe.test(stop.titleEn)).toBe(false);
      expect(emojiRe.test(stop.titleVi)).toBe(false);
      expect(emojiRe.test(stop.captionEn)).toBe(false);
      expect(emojiRe.test(stop.captionVi)).toBe(false);
    }
  });

  it('keeps Web Audio Foley muted by default (0 AudioContext), synthesizes all cues when enabled, auto-silences on pause/dispose, and falls back safely', () => {
    const mock = createMockAudioContext();
    const factory = vi.fn(() => mock.ctx);

    const foley = new ConsensusAudioFoley({
      createContext: factory,
      attachGlobalListeners: false
    });

    // Muted by default -> ZERO AudioContext allocated!
    expect(foley.isEnabled).toBe(false);
    expect(foley.hasAudioContext).toBe(false);
    expect(factory).not.toHaveBeenCalled();

    // Calling cues while muted is a safe no-op and never constructs AudioContext
    foley.triggerCue('LEADER_BATON_TICK', 1);
    foley.triggerCue('QUORUM_VOTE_CHORD');
    foley.triggerCue('BYZANTINE_SLASH');
    expect(factory).not.toHaveBeenCalled();

    // Explicit opt-in constructs AudioContext & room bed + initial tick
    const enabledSnap = foley.setEnabled(true);
    expect(enabledSnap.enabled).toBe(true);
    expect(enabledSnap.audible).toBe(true);
    expect(enabledSnap.hasAudioContext).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    const afterInit = mock.stats();
    expect(afterInit.bufferSourcesCreated).toBe(1);
    expect(afterInit.oscillatorsCreated).toBeGreaterThanOrEqual(4); // 2 room-bed + 2 baton tick

    // Synthesize all consensus foley cues cleanly
    mock.advanceTime(0.3);
    foley.triggerCue('LEADER_BATON_TICK', 4);
    foley.triggerCue('QUORUM_VOTE_CHORD');
    foley.triggerCue('BYZANTINE_SLASH');
    foley.triggerCue('FINALITY_LOCK_CHORD');
    foley.triggerCue('TOUR_STOP_CHIME', 2);
    expect(mock.stats().oscillatorsCreated).toBeGreaterThanOrEqual(14);
    expect(mock.stats().filtersCreated).toBeGreaterThanOrEqual(5);

    // Auto-silences immediately when Docs drawer / external pause activates
    foley.setExternallyPaused(true);
    expect(foley.isAudible).toBe(false);
    expect(mock.stats().suspendCalls).toBeGreaterThanOrEqual(1);

    // Resumes cleanly when pause clears
    foley.setExternallyPaused(false);
    expect(foley.isAudible).toBe(true);
    expect(mock.stats().resumeCalls).toBeGreaterThanOrEqual(1);

    // Auto-silences when simulation pauses
    foley.setSimulationPlaying(false);
    expect(foley.isAudible).toBe(false);
    foley.setSimulationPlaying(true);
    expect(foley.isAudible).toBe(true);

    // Dispose closes AudioContext cleanly
    foley.dispose();
    expect(foley.isAudible).toBe(false);
    expect(foley.hasAudioContext).toBe(false);
    expect(mock.stats().closeCalls).toBe(1);

    // Safe no-op fallback when AudioContext is absent
    const unsupportedFoley = new ConsensusAudioFoley({
      createContext: () => null,
      attachGlobalListeners: false
    });
    const fallbackSnap = unsupportedFoley.toggle();
    expect(fallbackSnap.enabled).toBe(false);
    expect(fallbackSnap.supported).toBe(false);
    expect(fallbackSnap.hasAudioContext).toBe(false);
    expect(() => unsupportedFoley.triggerCue('BYZANTINE_SLASH')).not.toThrow();
    expect(() => unsupportedFoley.dispose()).not.toThrow();
  });

  it('enforces Wave 22 360-degree rear colonnade cutaway, manual orbit ownership, clamped ground-plane pan & pinch controls', () => {
    expect(computeObservatoryColonnadeCutaway(9.6, 15.8).showRearColonnade).toBe(true);
    expect(computeObservatoryColonnadeCutaway(8.0, 0.5).showRearColonnade).toBe(false);
    expect(computeObservatoryColonnadeCutaway(8.0, -6.5).showRearColonnade).toBe(false);
    expect(computeObservatoryColonnadeCutaway(18.0, 2.0).showRearColonnade).toBe(false);

    const clamped = clampObservatoryPanTarget(40, -10, -50);
    expect(clamped).toEqual({ x: 7.5, y: 0.4, z: -7.5 });

    expect(sceneTs).toContain('this.controls.enablePan = true');
    expect(sceneTs).toContain('this.controls.screenSpacePanning = false');
    expect(sceneTs).toContain('manualOrbitOverride');
    expect(sceneTs).toContain("canvas.style.touchAction = 'none'");
    expect(sceneTs).toContain("canvas.addEventListener('contextmenu'");
    expect(sceneTs).toContain('lastPinchDist');
  });
});
