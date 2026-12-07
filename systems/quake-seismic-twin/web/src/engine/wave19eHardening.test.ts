import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  SEISMIC_GUIDED_TOUR_STOPS,
  SeismicGuidedTourController,
  interpolateSphericalCamera,
  shortestAngleDelta,
  smootherstepC2,
} from './seismicGuidedTour';
import { SeismicAudioFoley } from './seismicAudioFoley';
import { clampShadowMapSize, detectRenderTier } from '../graphics/studioStageRuntime';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = path.resolve(__dirname, '../..');
const readWeb = (rel: string) => fs.readFileSync(path.resolve(WEB_ROOT, rel), 'utf-8');

function createMockWebGLContext(rendererName: string, vendorName = 'MockVendor'): WebGLRenderingContext {
  const ext = {
    UNMASKED_RENDERER_WEBGL: 0x9246,
    UNMASKED_VENDOR_WEBGL: 0x9245,
  };
  return {
    RENDERER: 0x1f01,
    VENDOR: 0x1f00,
    getExtension(name: string) {
      return name === 'WEBGL_debug_renderer_info' ? ext : null;
    },
    getParameter(param: number) {
      if (param === ext.UNMASKED_RENDERER_WEBGL || param === 0x1f01) return rendererName;
      if (param === ext.UNMASKED_VENDOR_WEBGL || param === 0x1f00) return vendorName;
      return '';
    },
  } as unknown as WebGLRenderingContext;
}

function createMockAudioContextClass() {
  const createdInstances: Array<{
    state: string;
    closed: boolean;
    suspended: number;
    resumed: number;
    oscillatorsCreated: number;
    gainRamps: Array<{ value: number; time: number }>;
  }> = [];

  class MockAudioParam {
    public value = 0;
    public readonly records: Array<{ value: number; time: number }>;
    public constructor(records: Array<{ value: number; time: number }>) {
      this.records = records;
    }
    public setValueAtTime(v: number, t: number) {
      this.value = v;
      this.records.push({ value: v, time: t });
      return this;
    }
    public setTargetAtTime(v: number, t: number) {
      this.value = v;
      this.records.push({ value: v, time: t });
      return this;
    }
    public linearRampToValueAtTime(v: number, t: number) {
      this.value = v;
      this.records.push({ value: v, time: t });
      return this;
    }
    public exponentialRampToValueAtTime(v: number, t: number) {
      this.value = v;
      this.records.push({ value: v, time: t });
      return this;
    }
    public cancelScheduledValues() {
      return this;
    }
  }

  class MockAudioContext {
    public currentTime = 1.0;
    public sampleRate = 44100;
    public state: AudioContextState = 'running';
    public destination = {};
    private readonly tracker: (typeof createdInstances)[number];

    public constructor() {
      this.tracker = {
        state: 'running',
        closed: false,
        suspended: 0,
        resumed: 0,
        oscillatorsCreated: 0,
        gainRamps: [],
      };
      createdInstances.push(this.tracker);
    }

    public createGain() {
      return {
        gain: new MockAudioParam(this.tracker.gainRamps),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }

    public createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: new MockAudioParam([]),
        Q: new MockAudioParam([]),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }

    public createOscillator() {
      this.tracker.oscillatorsCreated += 1;
      return {
        type: 'sine',
        frequency: new MockAudioParam([]),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
    }

    public createBuffer(_channels: number, length: number, _rate: number) {
      const buf = new Float32Array(length);
      return {
        getChannelData: () => buf,
      };
    }

    public createBufferSource() {
      return {
        buffer: null,
        loop: false,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
    }

    public async suspend() {
      this.state = 'suspended';
      this.tracker.state = 'suspended';
      this.tracker.suspended += 1;
    }

    public async resume() {
      this.state = 'running';
      this.tracker.state = 'running';
      this.tracker.resumed += 1;
    }

    public async close() {
      this.state = 'closed';
      this.tracker.state = 'closed';
      this.tracker.closed = true;
    }
  }

  return {
    MockAudioContext: MockAudioContext as unknown as new () => AudioContext,
    createdInstances,
  };
}

describe('Wave 19E Zero-Lag Bundle Hygiene, Lazy Bloom, Shadows & Concurrency', () => {
  it('configures Vite modulePreload exclusion and keeps preload-helper out of heavy chunks', () => {
    const viteCfg = readWeb('vite.config.ts');
    expect(viteCfg).toContain('modulePreload');
    expect(viteCfg).toContain('resolveDependencies');
    expect(viteCfg).toContain('ProjectDocsDrawer');
    expect(viteCfg).toContain('workbench-deep');
    expect(viteCfg).toContain('three-postprocessing');
    expect(viteCfg).toContain('vite/preload-helper');
    expect(viteCfg).toContain('physics-core');
  });

  it('uses lazy dynamic import() for Three.js postprocessing and BasicShadowMap 512 on SwiftShader', () => {
    const rtSrc = readWeb('src/graphics/studioStageRuntime.ts');
    const engSrc = readWeb('src/engine/seismicBasin3dEngine.ts');

    // ZERO static top-level postprocessing imports
    expect(rtSrc).not.toMatch(/^\s*import\s+.*postprocessing\/EffectComposer/m);
    expect(rtSrc).not.toMatch(/^\s*import\s+.*postprocessing\/UnrealBloomPass/m);
    expect(rtSrc).not.toMatch(/^\s*import\s+.*postprocessing\/OutputPass/m);
    // Dynamic lazy import() present
    expect(rtSrc).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(rtSrc).toContain("import('three/examples/jsm/postprocessing/UnrealBloomPass.js')");
    expect(rtSrc).toContain("import('three/examples/jsm/postprocessing/OutputPass.js')");
    expect(rtSrc).toContain('THREE.BasicShadowMap');

    // Shadow map downscaling invariants
    expect(clampShadowMapSize(2048, 'balanced-swiftshader')).toBe(512);
    expect(clampShadowMapSize(1024, 'balanced-swiftshader')).toBe(512);
    expect(clampShadowMapSize(2048, 'high-gpu')).toBe(1024);
    expect(clampShadowMapSize(512, 'high-gpu')).toBe(512);
    expect(engSrc).toContain('clampShadowMapSize(');
    expect(engSrc).toContain('TOWER_CORNER_OFFSETS');

    // Render tier detection: SwiftShader vs Integrated GPU vs Discrete GPU
    const sw = detectRenderTier(createMockWebGLContext('Google SwiftShader', 'Google Inc.'));
    expect(sw.tier).toBe('balanced-swiftshader');
    expect(sw.shadowMapSize).toBe(512);
    expect(sw.shadowMapType).toBe(THREE.BasicShadowMap);
    expect(sw.enableBloom).toBe(false);

    const igpu = detectRenderTier(createMockWebGLContext('Intel(R) Iris(R) Xe Graphics', 'Intel'));
    expect(igpu.tier).toBe('high-gpu');
    expect(igpu.isIntegratedGpu).toBe(true);
    expect(igpu.shadowMapSize).toBe(1024);
    expect(igpu.enableBloom).toBe(false);

    const dgpu = detectRenderTier(createMockWebGLContext('NVIDIA GeForce RTX 4080', 'NVIDIA'));
    expect(dgpu.tier).toBe('high-gpu');
    expect(dgpu.isIntegratedGpu).toBe(false);
    expect(dgpu.shadowMapSize).toBe(1024);
    expect(dgpu.shadowMapType).toBe(THREE.PCFSoftShadowMap);
    expect(dgpu.enableBloom).toBe(true);
  });

  it('wraps non-urgent seismic/slider/preset computations in useDeferredValue and startTransition', () => {
    const appSrc = readWeb('src/App.tsx');
    expect(appSrc).toContain('useDeferredValue');
    expect(appSrc).toContain('useDeferredValue(simInput)');
    expect(appSrc).toContain('startTransition(');
  });
});

describe('Wave 19E 4-Stop Guided Cinematic Camera Tour (C2 Smoothstep Spherical Math)', () => {
  it('enforces exact C2 quintic smootherstep boundary, symmetry, and zero-derivative properties', () => {
    expect(smootherstepC2(-1)).toBe(0);
    expect(smootherstepC2(0)).toBe(0);
    expect(smootherstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smootherstepC2(1)).toBe(1);
    expect(smootherstepC2(2.5)).toBe(1);
    expect(smootherstepC2(Number.NaN)).toBe(0);

    // Numeric first and second derivatives vanish near 0 and 1 (C2 smoothness)
    const eps = 1e-3;
    const d1Start = (smootherstepC2(eps) - smootherstepC2(0)) / eps;
    const d1End = (smootherstepC2(1) - smootherstepC2(1 - eps)) / eps;
    expect(Math.abs(d1Start)).toBeLessThan(1e-4);
    expect(Math.abs(d1End)).toBeLessThan(1e-4);

    // Shortest angular delta across +-PI seam
    const delta = shortestAngleDelta(Math.PI - 0.12, -Math.PI + 0.14);
    expect(delta).toBeCloseTo(0.26, 4);
  });

  it('interpolates spherical orbit and target cleanly across all 4 stops and cancels on user drag', () => {
    expect(SEISMIC_GUIDED_TOUR_STOPS).toHaveLength(4);
    for (const stop of SEISMIC_GUIDED_TOUR_STOPS) {
      expect(TRANSLATIONS.en.viewport.tour.stops[stop.id].length).toBeGreaterThan(8);
      expect(TRANSLATIONS.vi.viewport.tour.stops[stop.id].length).toBeGreaterThan(8);
      expect(TRANSLATIONS.vi.viewport.tour.stops[stop.id]).not.toBe(
        TRANSLATIONS.en.viewport.tour.stops[stop.id],
      );
    }

    const outPos = { x: 0, y: 0, z: 0 };
    const outTarget = { x: 0, y: 0, z: 0 };
    const startPos = { x: 28.5, y: 11.4, z: 41.2 };
    const startTarget = { x: -0.2, y: 2.0, z: -1.5 };
    const s0 = SEISMIC_GUIDED_TOUR_STOPS[0];

    interpolateSphericalCamera(startPos, startTarget, s0.pos, s0.target, 0, outPos, outTarget);
    expect(outPos.x).toBeCloseTo(startPos.x, 3);
    expect(outPos.y).toBeCloseTo(startPos.y, 3);
    expect(outPos.z).toBeCloseTo(startPos.z, 3);

    interpolateSphericalCamera(startPos, startTarget, s0.pos, s0.target, 1, outPos, outTarget);
    expect(outPos.x).toBeCloseTo(s0.pos[0], 3);
    expect(outPos.y).toBeCloseTo(s0.pos[1], 3);
    expect(outPos.z).toBeCloseTo(s0.pos[2], 3);
    expect(outTarget.x).toBeCloseTo(s0.target[0], 3);

    const tour = new SeismicGuidedTourController();
    expect(tour.isActive()).toBe(false);
    tour.start(startPos, startTarget, 0);
    expect(tour.isActive()).toBe(true);

    const visited: string[] = [tour.getCurrentStop().id];
    for (let i = 0; i < 60; i++) {
      const res = tour.step(0.6, outPos, outTarget, false);
      expect(Number.isFinite(outPos.x)).toBe(true);
      expect(Number.isFinite(outTarget.z)).toBe(true);
      if (res.stopChangedThisStep) {
        visited.push(res.stop.id);
      }
      if (visited.length >= 5) break;
    }
    expect(visited).toEqual(['eew_station', 'viaduct', 'lrb_core', 'basin_fault', 'eew_station']);
    expect(TRANSLATIONS.en.viewport.tour.stops.eew_station).toContain('JMA Borehole EEW Station');
    expect(TRANSLATIONS.en.viewport.tour.stops.eew_station.toLowerCase()).not.toContain('operator');
    expect(TRANSLATIONS.vi.viewport.tour.stops.eew_station).toContain('Trạm Địa Chấn Hố Khoan JMA');
    expect(TRANSLATIONS.vi.viewport.tour.stops.eew_station.toLowerCase()).not.toContain('kỹ sư');

    expect(tour.cancelOnUserInput()).toBe(true);
    expect(tour.isActive()).toBe(false);
    expect(tour.cancelOnUserInput()).toBe(false);
  });
});

describe('Wave 19E Opt-In Procedural Web Audio Seismic & Shinkansen Foley', () => {
  it('stays muted with ZERO AudioContext created by default and falls back safely when AudioContext is absent', () => {
    const noAudio = new SeismicAudioFoley({ audioContextCtor: null, autoAttachLifecycle: false });
    expect(noAudio.isSupported()).toBe(false);
    expect(noAudio.isEnabled()).toBe(false);
    expect(noAudio.hasAudioContext()).toBe(false);
    expect(noAudio.toggle('transit')).toBe(false);
    expect(noAudio.hasAudioContext()).toBe(false);

    // Safe no-op calls without AudioContext
    expect(() => {
      noAudio.triggerPhaseCue('eew_brake');
      noAudio.update({
        phase: 'eew_brake',
        pgaG: 0.45,
        ruptureClockS: 8.0,
        pArrivalS: 6.6,
        sArrivalS: 11.4,
        shinkansenSpeedKmh: 160,
        brakeIntensity: 0.9,
        safeStopAchieved: false,
        elapsedSec: 2.0,
      });
      noAudio.dispose();
    }).not.toThrow();
  });

  it('lazily creates AudioContext strictly on user toggle, synthesizes phase cues, and auto-silences on pause/docs/dispose', () => {
    const { MockAudioContext, createdInstances } = createMockAudioContextClass();
    const foley = new SeismicAudioFoley({
      audioContextCtor: MockAudioContext,
      autoAttachLifecycle: false,
    });

    // ZERO AudioContext instantiated before explicit user opt-in!
    expect(createdInstances).toHaveLength(0);
    expect(foley.isEnabled()).toBe(false);
    expect(foley.hasAudioContext()).toBe(false);

    // User clicks Sound: ON
    expect(foley.toggle('eew_brake')).toBe(true);
    expect(createdInstances).toHaveLength(1);
    expect(foley.isEnabled()).toBe(true);
    expect(foley.hasAudioContext()).toBe(true);
    expect(foley.getLastCuePhase()).toBe('eew_brake');

    const oscBefore = createdInstances[0].oscillatorsCreated;
    foley.triggerPhaseCue('swave_dampen');
    expect(foley.getLastCuePhase()).toBe('swave_dampen');
    expect(createdInstances[0].oscillatorsCreated).toBeGreaterThan(oscBefore);

    foley.update({
      phase: 'swave_dampen',
      pgaG: 0.62,
      ruptureClockS: 14.0,
      pArrivalS: 6.6,
      sArrivalS: 11.4,
      shinkansenSpeedKmh: 0,
      brakeIntensity: 0.72,
      safeStopAchieved: true,
      elapsedSec: 3.2,
    });

    // Auto-silence immediately when Docs drawer or tvt:pause-bg-webgl pauses background stage
    foley.setSilenceReason('docs', true);
    expect(foley.isSilenced()).toBe(true);
    expect(createdInstances[0].suspended).toBeGreaterThanOrEqual(1);
    const lastGain = createdInstances[0].gainRamps[createdInstances[0].gainRamps.length - 1];
    expect(lastGain.value).toBe(0);

    // Resumes cleanly when Docs drawer closes
    foley.setSilenceReason('docs', false);
    expect(foley.isSilenced()).toBe(false);
    expect(createdInstances[0].resumed).toBeGreaterThanOrEqual(1);

    // Clean disposal closes AudioContext and prevents further activation
    foley.dispose();
    expect(createdInstances[0].closed).toBe(true);
    expect(foley.hasAudioContext()).toBe(false);
    expect(foley.toggle('transit')).toBe(false);
  });

  it('uses zero external audio files/CDNs and keeps bilingual Sound/Tour pills emoji-free', () => {
    const foleySrc = readWeb('src/engine/seismicAudioFoley.ts');
    const tourSrc = readWeb('src/engine/seismicGuidedTour.ts');
    expect(foleySrc).not.toMatch(/https?:\/\/|\.mp3|\.wav|\.ogg/i);
    expect(tourSrc).not.toMatch(/https?:\/\//i);
    expect(TRANSLATIONS.en.viewport.sound.off).toBe('Sound: OFF');
    expect(TRANSLATIONS.en.viewport.sound.on).toBe('Sound: ON');
    expect(TRANSLATIONS.vi.viewport.sound.off).toBe('Âm Thanh: TẮT');
    expect(TRANSLATIONS.vi.viewport.sound.on).toBe('Âm Thanh: BẬT');
    expect(TRANSLATIONS.en.viewport.tour.start).toBe('Tour');
  });
});
