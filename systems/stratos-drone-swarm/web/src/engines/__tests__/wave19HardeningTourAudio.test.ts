import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { detectRenderTier } from '../../graphics/studioStageRuntime';
import { SwarmAudioFoleyEngine } from '../swarmAudioFoley';
import {
  MAX_TOUR_DT_SEC,
  SwarmGuidedTourController,
  buildSwarmTourStops,
  cartesianToSphericalOffset,
  clampTourDt,
  smoothstepC2,
  sphericalOffsetToCartesian,
  wrapDeltaAngle,
} from '../swarmGuidedTour';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = resolve(CURRENT_DIR, '..', '..');
const WEB_ROOT = resolve(SRC_ROOT, '..');

function createMockGl(rendererName: string, vendorName = 'MockVendor'): WebGLRenderingContext {
  const debugExt = {
    UNMASKED_RENDERER_WEBGL: 0x9246,
    UNMASKED_VENDOR_WEBGL: 0x9245,
  };
  return {
    RENDERER: 0x1f01,
    VENDOR: 0x1f00,
    getExtension: (name: string) => (name === 'WEBGL_debug_renderer_info' ? debugExt : null),
    getParameter: (param: number) => {
      if (param === debugExt.UNMASKED_RENDERER_WEBGL || param === 0x1f01) return rendererName;
      if (param === debugExt.UNMASKED_VENDOR_WEBGL || param === 0x1f00) return vendorName;
      return 'unknown';
    },
  } as unknown as WebGLRenderingContext;
}

function createMockAudioContext() {
  let state: AudioContextState = 'running';
  const paramStub = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });

  const oscillators: Array<{
    type: OscillatorType;
    frequency: ReturnType<typeof paramStub>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }> = [];

  const gains: Array<{
    gain: ReturnType<typeof paramStub>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  const filters: Array<{
    type: BiquadFilterType;
    frequency: ReturnType<typeof paramStub>;
    Q: ReturnType<typeof paramStub>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  const bufferSources: Array<{
    buffer: AudioBuffer | null;
    loop: boolean;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }> = [];

  const suspend = vi.fn(async () => {
    state = 'suspended';
  });
  const resume = vi.fn(async () => {
    state = 'running';
  });
  const close = vi.fn(async () => {
    state = 'closed';
  });

  const ctx = {
    sampleRate: 44100,
    currentTime: 1.0,
    get state() {
      return state;
    },
    destination: { connect: vi.fn(), disconnect: vi.fn() },
    createGain: vi.fn(() => {
      const node = {
        gain: paramStub(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      gains.push(node);
      return node;
    }),
    createOscillator: vi.fn(() => {
      const node = {
        type: 'sine' as OscillatorType,
        frequency: paramStub(),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(node);
      return node;
    }),
    createBiquadFilter: vi.fn(() => {
      const node = {
        type: 'lowpass' as BiquadFilterType,
        frequency: paramStub(),
        Q: paramStub(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      filters.push(node);
      return node;
    }),
    createBuffer: vi.fn((_channels: number, length: number) => {
      const data = new Float32Array(length);
      return {
        length,
        getChannelData: () => data,
      };
    }),
    createBufferSource: vi.fn(() => {
      const node = {
        buffer: null as AudioBuffer | null,
        loop: false,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      bufferSources.push(node);
      return node;
    }),
    suspend,
    resume,
    close,
  };

  return {
    ctx: ctx as unknown as AudioContext,
    oscillators,
    gains,
    filters,
    bufferSources,
    suspend,
    resume,
    close,
  };
}

describe('Wave 19E — Zero-Lag Bundle Hygiene, Shadow/Bloom Guards & React Responsiveness', () => {
  const viteConfig = readFileSync(join(WEB_ROOT, 'vite.config.ts'), 'utf-8');
  const runtimeTs = readFileSync(join(SRC_ROOT, 'graphics', 'studioStageRuntime.ts'), 'utf-8');
  const appTsx = readFileSync(join(SRC_ROOT, 'App.tsx'), 'utf-8');
  const sceneTsx = readFileSync(join(SRC_ROOT, 'components', 'TacticalAirspaceScene.tsx'), 'utf-8');
  const css = readFileSync(join(SRC_ROOT, 'index.css'), 'utf-8');

  it('excludes lazy docs, workbench-deep & postprocessing from modulePreload and pins vite/preload-helper', () => {
    expect(viteConfig).toContain('modulePreload');
    expect(viteConfig).toContain('resolveDependencies');
    expect(viteConfig).toContain('ProjectDocsDrawer');
    expect(viteConfig).toContain('workbench-deep');
    expect(viteConfig).toContain('three-postprocessing');
    expect(viteConfig).toContain('vite/preload-helper');
    expect(viteConfig).toContain("'swarm-core'");
  });

  it('uses lazy dynamic import() for postprocessing with zero static EffectComposer/Bloom imports', () => {
    expect(runtimeTs).not.toMatch(/import\s*\{[^}]*EffectComposer[^}]*\}\s*from/);
    expect(runtimeTs).not.toMatch(/import\s*\{[^}]*UnrealBloomPass[^}]*\}\s*from/);
    expect(runtimeTs).not.toMatch(/import\s*\{[^}]*OutputPass[^}]*\}\s*from/);
    expect(runtimeTs).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(runtimeTs).toContain("import('three/examples/jsm/postprocessing/UnrealBloomPass.js')");
    expect(runtimeTs).toContain("import('three/examples/jsm/postprocessing/OutputPass.js')");
    expect(runtimeTs).toContain('THREE.BasicShadowMap');
  });

  it('clamps shadows to 512 BasicShadowMap on SwiftShader, <=1024 on discrete GPU & bypasses bloom on SW/iGPU', () => {
    const sw = detectRenderTier(createMockGl('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'));
    expect(sw.tier).toBe('balanced-swiftshader');
    expect(sw.shadowMapSize).toBe(512);
    expect(sw.shadowMapType).toBe(THREE.BasicShadowMap);
    expect(sw.enableBloom).toBe(false);

    const igpu = detectRenderTier(createMockGl('Intel(R) Iris(R) Xe Graphics', 'Intel'));
    expect(igpu.tier).toBe('high-gpu');
    expect(igpu.isIntegrated).toBe(true);
    expect(igpu.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(igpu.enableBloom).toBe(false);

    const dgpu = detectRenderTier(createMockGl('NVIDIA GeForce RTX 4080', 'NVIDIA'));
    expect(dgpu.tier).toBe('high-gpu');
    expect(dgpu.isIntegrated).toBe(false);
    expect(dgpu.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(dgpu.shadowMapType).toBe(THREE.PCFSoftShadowMap);
  });

  it('wraps non-urgent React swarm/preset computations in useDeferredValue + startTransition with zero PointLights/backdrop-filter', () => {
    expect(appTsx).toContain('useDeferredValue');
    expect(appTsx).toContain('startTransition');
    expect(sceneTsx).toContain('startTransition');
    expect(sceneTsx).not.toMatch(/new\s+(?:THREE\.)?PointLight\s*\(/);
    expect(css).not.toContain('backdrop-filter');
  });
});

describe('Wave 19E — 4-Stop Guided Cinematic Camera Tour (C2 Smoothstep Spherical Math)', () => {
  it('enforces C2 quintic smoothstep boundary values, monotonicity, and zero endpoint velocity/accel', () => {
    expect(smoothstepC2(-0.5)).toBe(0);
    expect(smoothstepC2(0)).toBe(0);
    expect(smoothstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smoothstepC2(1)).toBe(1);
    expect(smoothstepC2(1.5)).toBe(1);
    expect(smoothstepC2(Number.NaN)).toBe(0);

    // Check monotonic increase and near-zero derivatives near 0 and 1
    let prev = -1;
    for (let i = 0; i <= 20; i++) {
      const val = smoothstepC2(i / 20);
      expect(val).toBeGreaterThanOrEqual(prev);
      prev = val;
    }
    const eps = 1e-3;
    const d0 = (smoothstepC2(eps) - smoothstepC2(0)) / eps;
    const d1 = (smoothstepC2(1) - smoothstepC2(1 - eps)) / eps;
    expect(Math.abs(d0)).toBeLessThan(1e-4);
    expect(Math.abs(d1)).toBeLessThan(1e-4);

    // Shortest-arc azimuth wrapping
    expect(wrapDeltaAngle(Math.PI * 1.75)).toBeCloseTo(-Math.PI * 0.25, 6);
    expect(wrapDeltaAngle(-Math.PI * 1.75)).toBeCloseTo(Math.PI * 0.25, 6);
    expect(clampTourDt(5.0)).toBe(MAX_TOUR_DT_SEC);
    expect(clampTourDt(-1)).toBe(0);
  });

  it('roundtrips cartesian <-> spherical offsets cleanly without NaNs', () => {
    const target: [number, number, number] = [24, 29, 44.5];
    const pos: [number, number, number] = [55, 44.5, 74.5];
    const sph: [number, number, number] = [0, 0, 0];
    const back: [number, number, number] = [0, 0, 0];

    cartesianToSphericalOffset(pos, target, sph);
    sphericalOffsetToCartesian(target, sph[0], sph[1], sph[2], back);

    expect(back[0]).toBeCloseTo(pos[0], 3);
    expect(back[1]).toBeCloseTo(pos[1], 3);
    expect(back[2]).toBeCloseTo(pos[2], 3);
  });

  it('defines 4 distinct bilingual viewpoints, glides C2 through all 4 stops, and cancels cleanly on manual input', () => {
    const stops = buildSwarmTourStops({ gcsDeckWorldY: 31.0, sarTargetGroundY: 10.6 });
    expect(stops).toHaveLength(4);
    expect(stops.map((s) => s.id)).toEqual([
      'swarm_hive_ridge',
      'swarm_cbf_formation',
      'lidar_canyon_sweep',
      'tactical_overview',
    ]);
    for (const s of stops) {
      expect(s.titleEn.length).toBeGreaterThan(8);
      expect(s.titleVi.length).toBeGreaterThan(8);
      expect(s.titleEn).not.toMatch(/Commander/i);
      expect(s.titleVi).not.toMatch(/Chỉ Huy/i);
      expect(s.glideDurationSec).toBeGreaterThan(0.5);
      expect(s.dwellDurationSec).toBeGreaterThan(2.0);
    }

    const tour = new SwarmGuidedTourController({ gcsDeckWorldY: 31.0, sarTargetGroundY: 10.6 });
    expect(tour.isActive()).toBe(false);

    const startStop = tour.start([88.5, 39, 95.5], [14, 27, 2], 0);
    expect(startStop.id).toBe('swarm_hive_ridge');
    expect(tour.isActive()).toBe(true);

    // Step across full 4-stop loop (~32s in 0.05s clamped increments)
    const visitedIds: string[] = [tour.getCurrentStop().id];
    for (let i = 0; i < 640; i++) {
      const res = tour.step(0.05);
      expect(Number.isFinite(res.frame.position[0])).toBe(true);
      expect(Number.isFinite(res.frame.position[1])).toBe(true);
      expect(Number.isFinite(res.frame.position[2])).toBe(true);
      if (res.stopChanged) {
        visitedIds.push(res.frame.stopId);
      }
    }

    expect(visitedIds).toContain('swarm_hive_ridge');
    expect(visitedIds).toContain('swarm_cbf_formation');
    expect(visitedIds).toContain('lidar_canyon_sweep');
    expect(visitedIds).toContain('tactical_overview');

    // Manual next/prev stepping
    const next = tour.nextStop([62, 96, 118], [4, 24, 12]);
    expect(next.index).toBe((tour.getStopIndex()) % 4);
    const prev = tour.prevStop([62, 96, 118], [4, 24, 12]);
    expect(prev.id).toBe(tour.getCurrentStop().id);

    // Graceful cancellation on manual pointer drag / wheel zoom
    tour.cancel();
    expect(tour.isActive()).toBe(false);
    const idleRes = tour.step(0.05);
    expect(idleRes.frame.active).toBe(false);
    expect(idleRes.stopChanged).toBe(false);
  });
});

describe('Wave 19E — Opt-In Procedural Web Audio Alpine UAV & LiDAR SAR Foley', () => {
  it('starts strictly muted with ZERO AudioContext created and degrades safely when AudioContext is absent', () => {
    const factory = vi.fn(() => null);
    const foley = new SwarmAudioFoleyEngine({
      createAudioContext: factory,
      autoAttachLifecycle: false,
    });

    expect(foley.isEnabled()).toBe(false);
    expect(foley.isInitialized()).toBe(false);
    expect(foley.isSilenced()).toBe(true);
    expect(factory).not.toHaveBeenCalled();

    // User attempts opt-in on environment without AudioContext -> clean no-op fallback
    expect(foley.toggle()).toBe(false);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(foley.isEnabled()).toBe(false);

    expect(() => {
      foley.updateTelemetry({
        avgSpeedMs: 9.5,
        phase: 'lidar_sar_sweep',
        droneCount: 32,
        jammingActive: true,
        liveMotion: true,
        dt: 0.05,
      });
      foley.triggerPhaseCue('cbf_evade');
      foley.triggerLidarPing();
      foley.triggerTourCue(1);
      foley.dispose();
    }).not.toThrow();
  });

  it('synthesizes wind/rotor/LiDAR/CBF cues after explicit opt-in, auto-silences on pause, and cleans up on dispose', () => {
    const mock = createMockAudioContext();
    const factory = vi.fn(() => mock.ctx);
    const foley = new SwarmAudioFoleyEngine({
      createAudioContext: factory,
      autoAttachLifecycle: false,
    });

    // Zero AudioContext before explicit user gesture
    expect(factory).not.toHaveBeenCalled();
    expect(foley.isInitialized()).toBe(false);

    // User clicks Sound: ON
    expect(foley.toggle()).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(foley.isInitialized()).toBe(true);
    expect(foley.isEnabled()).toBe(true);
    expect(foley.isSilenced()).toBe(false);

    // Wind buffer source + LFO + 2 rotor oscillators initialized
    expect(mock.bufferSources.length).toBe(1);
    expect(mock.bufferSources[0].loop).toBe(true);
    expect(mock.filters.length).toBe(2);
    expect(mock.oscillators.length).toBeGreaterThanOrEqual(3);

    // Phase chimes & periodic LiDAR SAR sweep ping
    const cuesBefore = foley.getCueCount();
    foley.triggerPhaseCue('cbf_evade');
    foley.triggerPhaseCue('target_rtb');
    foley.triggerTourCue(2);
    expect(foley.getCueCount()).toBe(cuesBefore + 3);

    // Accumulate > 1.75s in lidar_sar_sweep to verify periodic LiDAR ping
    const cuesPreSweep = foley.getCueCount();
    for (let i = 0; i < 40; i++) {
      foley.updateTelemetry({
        avgSpeedMs: 11.2,
        phase: 'lidar_sar_sweep',
        droneCount: 36,
        jammingActive: true,
        liveMotion: true,
        dt: 0.05,
      });
    }
    expect(foley.getCueCount()).toBeGreaterThan(cuesPreSweep);

    // Auto-silence when Docs drawer or tvt:pause-bg-webgl pauses background stage
    foley.setPaused(true);
    expect(foley.isSilenced()).toBe(true);
    expect(mock.suspend).toHaveBeenCalled();

    // Resume cleanly when unpaused
    foley.setPaused(false);
    expect(foley.isSilenced()).toBe(false);
    expect(mock.resume).toHaveBeenCalled();

    // Dispose stops sources and closes AudioContext cleanly
    foley.dispose();
    expect(foley.isEnabled()).toBe(false);
    expect(foley.isInitialized()).toBe(false);
    expect(mock.close).toHaveBeenCalledTimes(1);
  });
});
