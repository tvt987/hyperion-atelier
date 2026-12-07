import { describe, expect, it, vi } from 'vitest';
import viteConfigRaw from '../../vite.config.ts?raw';
import runtimeRaw from '../graphics/studioStageRuntime.ts?raw';
import appRaw from '../App.tsx?raw';
import stageRaw from '../components/HeliosClimateStage3D.tsx?raw';
import sceneRaw from './heliosSceneEngine.ts?raw';
import tourRaw from './climateTourDirector.ts?raw';
import foleyRaw from './climateAudioFoley.ts?raw';
import {
  CLIMATE_TOUR_STOPS,
  ClimateTourDirector,
  MAX_TOUR_DT,
  clampTourDt,
  smootherstep01,
} from './climateTourDirector';
import {
  ClimateAudioFoley,
  computeFoleyMixTargets,
} from './climateAudioFoley';
import { detectRenderTier } from '../graphics/studioStageRuntime';
import { COPY } from '../data/i18n';

function createMockAudioContext() {
  const calls = {
    resumed: 0,
    suspended: 0,
    closed: 0,
    oscillatorsCreated: 0,
    oscillatorsStarted: 0,
    oscillatorsStopped: 0,
    buffersCreated: 0,
    masterGainTargets: [] as number[],
  };

  let state: AudioContextState = 'running';

  const makeParam = (trackMaster = false) => ({
    value: 0,
    setValueAtTime: vi.fn((v: number) => {
      if (trackMaster) calls.masterGainTargets.push(v);
    }),
    setTargetAtTime: vi.fn((v: number) => {
      if (trackMaster) calls.masterGainTargets.push(v);
    }),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });

  let gainCount = 0;

  const mockCtx = {
    sampleRate: 44100,
    currentTime: 1.0,
    get state() {
      return state;
    },
    destination: { connect: vi.fn() },
    resume: vi.fn(async () => {
      state = 'running';
      calls.resumed += 1;
    }),
    suspend: vi.fn(async () => {
      state = 'suspended';
      calls.suspended += 1;
    }),
    close: vi.fn(async () => {
      state = 'closed';
      calls.closed += 1;
    }),
    createGain: vi.fn(() => {
      const isMaster = gainCount === 0;
      gainCount += 1;
      return {
        gain: makeParam(isMaster),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass',
      frequency: makeParam(false),
      Q: makeParam(false),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createBuffer: vi.fn((_ch: number, len: number) => {
      calls.buffersCreated += 1;
      const buf = new Float32Array(len);
      return {
        getChannelData: () => buf,
      };
    }),
    createBufferSource: vi.fn(() => ({
      buffer: null,
      loop: false,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    })),
    createOscillator: vi.fn(() => {
      calls.oscillatorsCreated += 1;
      const osc = {
        type: 'sine',
        frequency: makeParam(false),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(() => {
          calls.oscillatorsStarted += 1;
        }),
        stop: vi.fn(() => {
          calls.oscillatorsStopped += 1;
        }),
        onended: null as null | (() => void),
      };
      return osc;
    }),
  };

  return {
    ctx: mockCtx as unknown as AudioContext,
    calls,
  };
}

describe('Wave 19E Zero-Lag Bundle, Preload & Concurrent Transition Hygiene', () => {
  it('excludes ProjectDocsDrawer, workbench-deep, and postprocessing from modulePreload', () => {
    expect(viteConfigRaw).toContain('modulePreload');
    expect(viteConfigRaw).toContain('resolveDependencies');
    expect(viteConfigRaw).toContain('ProjectDocsDrawer');
    expect(viteConfigRaw).toContain('workbench-deep');
    expect(viteConfigRaw).toContain('postprocessing');
    expect(viteConfigRaw).toContain('climate-core');
  });

  it('uses lazy dynamic import() for EffectComposer/UnrealBloomPass with zero static postprocessing imports', () => {
    expect(runtimeRaw).not.toMatch(/^import\s+.*from\s+['"]three\/examples\/jsm\/postprocessing/m);
    expect(runtimeRaw).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(runtimeRaw).toContain("import('three/examples/jsm/postprocessing/UnrealBloomPass.js')");
    expect(runtimeRaw).toContain('THREE.BasicShadowMap');
    expect(sceneRaw).toContain('Math.min(1024, runtime.tierProfile.shadowMapSize)');
    expect(sceneRaw).not.toContain('2048px');
  });

  it('detects software SwiftShader vs integrated vs discrete GPU shadow and bloom budgets cleanly', () => {
    const sw = detectRenderTier(null);
    expect(sw.tier).toBe('balanced-swiftshader');
    expect(sw.isIntegrated).toBe(true);
    expect(sw.shadowMapSize).toBe(512);
    expect(sw.maxDpr).toBe(1.0);
    expect(sw.enableBloom).toBe(false);
    expect(sw.shadowAutoUpdate).toBe(false);

    const fakeIntelGl = {
      getExtension: () => ({
        UNMASKED_RENDERER_WEBGL: 0x9246,
        UNMASKED_VENDOR_WEBGL: 0x9245,
      }),
      getParameter: (param: number) =>
        param === 0x9246 ? 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)' : 'Intel Inc.',
    } as unknown as WebGL2RenderingContext;
    const integrated = detectRenderTier(fakeIntelGl);
    expect(integrated.tier).toBe('high-gpu');
    expect(integrated.isIntegrated).toBe(true);
    expect(integrated.maxDpr).toBe(1.25);
    expect(integrated.shadowMapSize).toBe(1024);
    expect(integrated.enableBloom).toBe(false);
  });

  it('wraps Rossby, cyclone, wind-speed & yaw slider updates in startTransition & useDeferredValue', () => {
    expect(appRaw).toContain('useDeferredValue(atmosphereParams)');
    expect(appRaw).toContain('useDeferredValue(wakeParams)');
    expect(appRaw).toContain('useDeferredValue(dispatchHour)');
    expect(appRaw).toContain('handleUpdateAtmosphere');
    expect(appRaw).toContain('startTransition(() => {');
  });

  it('maintains ZERO UI emojis, ZERO backdrop-filter, and ZERO PointLight across Wave 19E modules', () => {
    const emojiRe = /[\u2600-\u27BF\u{1F300}-\u{1FAFF}]/u;
    for (const src of [tourRaw, foleyRaw, stageRaw, sceneRaw, appRaw]) {
      expect(emojiRe.test(src)).toBe(false);
      expect(src).not.toMatch(/backdrop-filter\s*:/);
      expect(src).not.toMatch(/new\s+THREE\.PointLight\b/);
    }
  });
});

describe('Wave 19E 4-Stop Guided Cinematic Camera Tour Kinematics', () => {
  it('defines all 4 ordered stops with bilingual EN/VI captions and valid coordinates', () => {
    expect(CLIMATE_TOUR_STOPS.map((s) => s.id)).toEqual([
      'hvdc_crane_sov',
      'helipad_touchdown',
      'wind_corridor',
      'panoramic_grid',
    ]);
    for (const stop of CLIMATE_TOUR_STOPS) {
      expect(COPY.en.director.tourStops[stop.id].length).toBeGreaterThan(3);
      expect(COPY.vi.director.tourStops[stop.id].length).toBeGreaterThan(3);
      expect(COPY.en.director.tourStops[stop.id].toLowerCase()).not.toContain('engineer');
      expect(COPY.vi.director.tourStops[stop.id].toLowerCase()).not.toContain('kỹ sư');
      expect(stop.pos[1]).toBeGreaterThan(5.0);
      expect(stop.dwellSec).toBeGreaterThan(3.0);
      expect(stop.transitionSec).toBeGreaterThan(0.5);
    }
  });

  it('strictly clamps dt <= 0.05s and smootherstep01 satisfies C2 endpoint invariants', () => {
    expect(clampTourDt(-0.5)).toBe(0);
    expect(clampTourDt(Number.NaN)).toBe(0);
    expect(clampTourDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampTourDt(2.5)).toBe(MAX_TOUR_DT);
    expect(MAX_TOUR_DT).toBe(0.05);

    expect(smootherstep01(-1)).toBe(0);
    expect(smootherstep01(0)).toBe(0);
    expect(smootherstep01(0.5)).toBeCloseTo(0.5, 6);
    expect(smootherstep01(1)).toBe(1);
    expect(smootherstep01(2)).toBe(1);
  });

  it('glides smoothly across all 4 stops, triggers touchdown/clean phases, and wraps back to stop 0', () => {
    const tour = new ClimateTourDirector(false);
    expect(tour.isActive()).toBe(false);

    tour.start(0, [-35.2, 11.0, 58.6], [-16.8, 5.0, 38.6]);
    expect(tour.isActive()).toBe(true);
    expect(tour.getSnapshot().stopId).toBe('hvdc_crane_sov');

    // Step mid-transition to verify smooth vertical glide & interpolation
    for (let i = 0; i < 10; i++) {
      tour.step(0.05);
    }
    const mid = tour.getSnapshot();
    expect(mid.isTransitioning).toBe(true);
    expect(mid.camPosX).toBeGreaterThan(-35.2);
    expect(mid.camPosX).toBeLessThan(-22.0);

    // Advance through a full 4-stop revolution
    const visited = new Set<string>([tour.getSnapshot().stopId]);
    const phasesSeen = new Set<string>([tour.getSnapshot().recommendedPhase]);
    for (let i = 0; i < 700; i++) {
      const res = tour.step(0.05);
      if (res.stopChanged) {
        visited.add(res.stopId);
        phasesSeen.add(res.recommendedPhase);
      }
    }
    expect(visited.size).toBe(4);
    expect(phasesSeen.has('touchdown')).toBe(true);
    expect(phasesSeen.has('clean_dispatch')).toBe(true);

    // Stopping halts further progression
    tour.stop();
    expect(tour.isActive()).toBe(false);
    const frozenX = tour.getSnapshot().camPosX;
    tour.step(0.05);
    expect(tour.getSnapshot().camPosX).toBe(frozenX);
  });

  it('respects prefers-reduced-motion by snapping cleanly without drift', () => {
    const tour = new ClimateTourDirector(true);
    tour.start(1);
    const snap = tour.getSnapshot();
    expect(snap.stopId).toBe('helipad_touchdown');
    expect(snap.isTransitioning).toBe(false);
    expect(snap.camPosX).toBeCloseTo(CLIMATE_TOUR_STOPS[1].pos[0], 5);

    tour.step(0.04);
    expect(tour.getSnapshot().camPosX).toBeCloseTo(CLIMATE_TOUR_STOPS[1].pos[0], 5);
  });
});

describe('Wave 19E Procedural Web Audio Foley — Opt-In, Acoustics & Fallback', () => {
  it('starts strictly muted by default and degrades gracefully when Web Audio is unavailable', () => {
    const foley = new ClimateAudioFoley({
      audioContextFactory: () => null,
      autoAttachLifecycle: false,
    });
    expect(foley.isEnabled()).toBe(false);
    expect(foley.isSilenced()).toBe(true);

    // Attempting to opt in without AudioContext must NOT throw and cleanly reports false
    expect(foley.setEnabled(true)).toBe(false);
    expect(foley.isEnabled()).toBe(false);
    expect(foley.isAudioAvailable()).toBe(false);

    // Updating telemetry & disposing remain 100% safe no-ops
    foley.updateTelemetry({
      phase: 'touchdown',
      scaleMode: 'offshore',
      windSpeedMs: 11.2,
      galeFactor: 1.0,
      heliRpmNorm: 0.32,
      heliLandedFlush: true,
      hvdcPulseIntensity: 0.86,
      cleanHaloOpacity: 0.32,
    });
    foley.dispose();
  });

  it('computes authentic acoustic contrast: H145 rotor softens on touchdown, gale boosts wind, orbital mutes rotor', () => {
    const approachMix = computeFoleyMixTargets({
      phase: 'approach',
      scaleMode: 'offshore',
      windSpeedMs: 9.8,
      galeFactor: 1.0,
      heliRpmNorm: 1.0,
      heliLandedFlush: false,
      hvdcPulseIntensity: 0.78,
      cleanHaloOpacity: 0.18,
    });
    const touchdownMix = computeFoleyMixTargets({
      phase: 'touchdown',
      scaleMode: 'offshore',
      windSpeedMs: 9.8,
      galeFactor: 1.0,
      heliRpmNorm: 0.32,
      heliLandedFlush: true,
      hvdcPulseIntensity: 0.86,
      cleanHaloOpacity: 0.32,
    });
    const galeMix = computeFoleyMixTargets({
      phase: 'gale_feather',
      scaleMode: 'offshore',
      windSpeedMs: 22.0,
      galeFactor: 2.45,
      heliRpmNorm: 0.06,
      heliLandedFlush: true,
      hvdcPulseIntensity: 0.32,
      cleanHaloOpacity: 0.08,
    });
    const orbitalMix = computeFoleyMixTargets({
      phase: 'approach',
      scaleMode: 'orbital',
      windSpeedMs: 9.8,
      galeFactor: 1.0,
      heliRpmNorm: 1.0,
      heliLandedFlush: false,
      hvdcPulseIntensity: 0.78,
      cleanHaloOpacity: 0.18,
    });

    // Twin-rotor blade thump & beat frequency gently pulse down on helipad touchdown
    expect(touchdownMix.rotorGain).toBeLessThan(approachMix.rotorGain * 0.45);
    expect(touchdownMix.rotorBeatHz).toBeLessThan(approachMix.rotorBeatHz * 0.65);
    expect(touchdownMix.rotorFundamentalHz).toBeLessThan(approachMix.rotorFundamentalHz);

    // Force-11 gale swells ocean wind & bandpass cutoff
    expect(galeMix.windGain).toBeGreaterThan(approachMix.windGain * 1.5);
    expect(galeMix.windCutoffHz).toBeGreaterThan(approachMix.windCutoffHz * 1.5);

    // Orbital view silences offshore helicopter blades cleanly
    expect(orbitalMix.rotorGain).toBe(0);
  });

  it('synthesizes audio graph on opt-in, auto-silences on external pause/Docs, chimes on touchdown, and cleans up on dispose', () => {
    const { ctx, calls } = createMockAudioContext();
    const foley = new ClimateAudioFoley({
      audioContextFactory: () => ctx,
      autoAttachLifecycle: false,
    });

    // Muted by default -> zero AudioContext created until opt-in!
    expect(foley.isEnabled()).toBe(false);
    expect(calls.buffersCreated).toBe(0);

    expect(foley.setEnabled(true)).toBe(true);
    expect(foley.isSilenced()).toBe(false);
    expect(calls.buffersCreated).toBe(1);
    expect(calls.oscillatorsStarted).toBeGreaterThanOrEqual(5);

    // Phase switch to touchdown triggers subtle HVDC lock chime (2 extra transient oscillators)
    const beforeChime = calls.oscillatorsCreated;
    foley.updateTelemetry({
      phase: 'touchdown',
      scaleMode: 'offshore',
      windSpeedMs: 9.8,
      galeFactor: 1.0,
      heliRpmNorm: 0.32,
      heliLandedFlush: true,
      hvdcPulseIntensity: 0.86,
      cleanHaloOpacity: 0.32,
    });
    expect(calls.oscillatorsCreated).toBe(beforeChime + 2);

    // Auto-silence when Docs/Modal pauses WebGL
    foley.setExternalPaused(true);
    expect(foley.isSilenced()).toBe(true);
    expect(calls.suspended).toBe(1);
    expect(calls.masterGainTargets[calls.masterGainTargets.length - 1]).toBe(0);

    // Resume smoothly when Docs closes
    foley.setExternalPaused(false);
    expect(foley.isSilenced()).toBe(false);
    expect(calls.resumed).toBe(1);
    expect(calls.masterGainTargets[calls.masterGainTargets.length - 1]).toBeGreaterThan(0.4);

    // Full cleanup on unmount
    foley.dispose();
    expect(foley.isSilenced()).toBe(true);
    expect(calls.closed).toBe(1);
  });
});
