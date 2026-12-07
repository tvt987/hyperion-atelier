import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { detectRenderTier } from "../graphics/studioStageRuntime";
import { SuperPodAudioFoley } from "./superpodAudioFoley";
import {
  clampTourDt,
  shortestAngleDelta,
  smootherstepC2,
  SUPERPOD_TOUR_STOPS,
  SuperPodGuidedTourController,
} from "./superpodGuidedTour";

const WEB_ROOT = resolve(__dirname, "../..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");

function createMockAudioParam(initial = 0) {
  let current = initial;
  const history: number[] = [];
  return {
    get value() {
      return current;
    },
    set value(v: number) {
      current = v;
      history.push(v);
    },
    history,
    setValueAtTime: vi.fn((v: number) => {
      current = v;
      history.push(v);
    }),
    setTargetAtTime: vi.fn((v: number) => {
      current = v;
      history.push(v);
    }),
    linearRampToValueAtTime: vi.fn((v: number) => {
      current = v;
      history.push(v);
    }),
    exponentialRampToValueAtTime: vi.fn((v: number) => {
      current = v;
      history.push(v);
    }),
    cancelScheduledValues: vi.fn(),
  };
}

function createMockAudioContext() {
  let state: AudioContextState = "running";
  const createdOscillators: Array<{
    type: OscillatorType;
    frequency: ReturnType<typeof createMockAudioParam>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }> = [];
  const createdGains: Array<{
    gain: ReturnType<typeof createMockAudioParam>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];
  const createdFilters: Array<{
    type: BiquadFilterType;
    frequency: ReturnType<typeof createMockAudioParam>;
    Q: ReturnType<typeof createMockAudioParam>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];
  const createdBufferSources: Array<{
    buffer: AudioBuffer | null;
    loop: boolean;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  const suspend = vi.fn(async () => {
    state = "suspended";
  });
  const resume = vi.fn(async () => {
    state = "running";
  });
  const close = vi.fn(async () => {
    state = "closed";
  });

  const ctx = {
    sampleRate: 44100,
    currentTime: 1.0,
    destination: { nodeType: "destination" },
    get state() {
      return state;
    },
    suspend,
    resume,
    close,
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      const data = new Float32Array(length);
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: () => data,
      } as unknown as AudioBuffer;
    }),
    createBufferSource: vi.fn(() => {
      const src = {
        buffer: null as AudioBuffer | null,
        loop: false,
        start: vi.fn(),
        stop: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      createdBufferSources.push(src);
      return src;
    }),
    createGain: vi.fn(() => {
      const g = {
        gain: createMockAudioParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      createdGains.push(g);
      return g;
    }),
    createBiquadFilter: vi.fn(() => {
      const f = {
        type: "lowpass" as BiquadFilterType,
        frequency: createMockAudioParam(350),
        Q: createMockAudioParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      createdFilters.push(f);
      return f;
    }),
    createOscillator: vi.fn(() => {
      const osc = {
        type: "sine" as OscillatorType,
        frequency: createMockAudioParam(440),
        start: vi.fn(),
        stop: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn(),
        onended: null as (() => void) | null,
      };
      createdOscillators.push(osc);
      return osc;
    }),
  };

  return {
    ctx: ctx as unknown as AudioContext,
    suspend,
    resume,
    close,
    createdOscillators,
    createdGains,
    createdFilters,
    createdBufferSources,
  };
}

describe("Wave 19E Zero-Lag Bundle Hygiene, Shadow Clamping, Concurrent React, Guided Tour & Procedural Audio Foley", () => {
  it("enforces modulePreload.resolveDependencies exclusions and keeps vite/preload-helper out of heavy chunks", () => {
    const viteCfg = readWeb("vite.config.ts");
    expect(viteCfg).toContain("modulePreload");
    expect(viteCfg).toContain("resolveDependencies");
    expect(viteCfg).toContain("ProjectDocsDrawer");
    expect(viteCfg).toContain("workbench-deep");
    expect(viteCfg).toContain("three-postprocessing");
    expect(viteCfg).toContain("postprocessing");
    expect(viteCfg).toMatch(/vite\/preload-helper[\s\S]*?return\s*["']react["']/);
  });

  it("clamps shadow maps to <=1024 on discrete GPU and 512 BasicShadowMap on SwiftShader with lazy dynamic bloom", () => {
    const swiftProfile = detectRenderTier(null);
    expect(swiftProfile.tier).toBe("balanced-swiftshader");
    expect(swiftProfile.shadowMapSize).toBe(512);
    expect(swiftProfile.enableBloom).toBe(false);
    expect(swiftProfile.shadowAutoUpdate).toBe(false);

    const mockDiscreteGl = {
      RENDERER: 0x1f01,
      VENDOR: 0x1f00,
      getExtension: () => ({
        UNMASKED_RENDERER_WEBGL: 0x9246,
        UNMASKED_VENDOR_WEBGL: 0x9245,
      }),
      getParameter: (param: number) =>
        param === 0x9246 ? "ANGLE (NVIDIA GeForce RTX 4080)" : "Google Inc. (NVIDIA)",
    } as unknown as WebGL2RenderingContext;

    const highProfile = detectRenderTier(mockDiscreteGl);
    expect(highProfile.tier).toBe("high-gpu");
    expect(highProfile.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(highProfile.enableBloom).toBe(true);

    const runtimeSrc = readWeb("src/graphics/studioStageRuntime.ts");
    expect(runtimeSrc).not.toMatch(/^import\s+\{[^}]*EffectComposer/m);
    expect(runtimeSrc).not.toMatch(/^import\s+\{[^}]*UnrealBloomPass/m);
    expect(runtimeSrc).not.toMatch(/^import\s+\{[^}]*OutputPass/m);
    expect(runtimeSrc).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(runtimeSrc).toContain("import('three/examples/jsm/postprocessing/UnrealBloomPass.js')");
    expect(runtimeSrc).toContain("import('three/examples/jsm/postprocessing/OutputPass.js')");
    expect(runtimeSrc).toContain("THREE.BasicShadowMap");

    const hallSrc = readWeb("src/engine/superpodHall3dEngine.ts");
    expect(hallSrc).toContain("clampedShadowSize");
    expect(hallSrc).not.toContain("THREE.PointLight");
  });

  it("wraps non-urgent React cluster/NVLink/slider/preset computations in useDeferredValue and startTransition", () => {
    const appSrc = readWeb("src/App.tsx");
    expect(appSrc).toContain("useDeferredValue(");
    expect(appSrc).toContain("startTransition(");
    expect(appSrc).toContain('const SuperPodFabric3D = lazy(() => import("./components/SuperPodFabric3D"))');
    expect(appSrc).toContain('const ProjectDocsDrawer = lazy(() => import("./components/ProjectDocsDrawer"))');
    expect(appSrc).not.toContain("backdrop-filter");
  });

  it("verifies C2 quintic smootherstep, shortest spherical angle wrapping, and 4-stop Guided Tour progression + user cancel", () => {
    // Boundary values & monotonicity
    expect(smootherstepC2(-0.5)).toBe(0);
    expect(smootherstepC2(0)).toBe(0);
    expect(smootherstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smootherstepC2(1)).toBe(1);
    expect(smootherstepC2(2.5)).toBe(1);

    // Zero velocity & zero acceleration near endpoints (C2 smoothness check)
    const eps = 1e-3;
    expect(smootherstepC2(eps)).toBeLessThan(1e-7);
    expect(1 - smootherstepC2(1 - eps)).toBeLessThan(1e-7);

    // Shortest azimuth wrap across +/- PI seam
    expect(shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 5);
    expect(shortestAngleDelta(-Math.PI + 0.1, Math.PI - 0.1)).toBeCloseTo(-0.2, 5);

    expect(clampTourDt(-1)).toBe(0);
    expect(clampTourDt(0.5)).toBe(0.05);
    expect(SUPERPOD_TOUR_STOPS).toHaveLength(4);
    expect(SUPERPOD_TOUR_STOPS.map((s) => s.stepNumber)).toEqual([1, 2, 3, 4]);

    const enteredStops: string[] = [];
    const statusChanges: boolean[] = [];
    const tour = new SuperPodGuidedTourController({
      onStopEnter: (stop) => enteredStops.push(stop.id),
      onStatusChange: (status) => statusChanges.push(status.active),
    });

    const camPos = new THREE.Vector3(6.3, 5.2, 14.5);
    const camTarget = new THREE.Vector3(-0.15, 2.48, 0.45);
    expect(tour.isActive()).toBe(false);

    tour.start(camPos, camTarget, 0);
    expect(tour.isActive()).toBe(true);
    expect(enteredStops).toEqual(["blade_swapper_console"]);

    // Glide through Stop 1 (1.45s -> 30 steps @ 0.05s = 1.5s)
    for (let i = 0; i < 30; i++) {
      expect(tour.step(0.05, camPos, camTarget, false)).toBe(true);
    }
    const stop1 = SUPERPOD_TOUR_STOPS[0];
    expect(camPos.x).toBeCloseTo(stop1.position[0], 1);
    expect(camPos.y).toBeCloseTo(stop1.position[1], 1);
    expect(camPos.z).toBeCloseTo(stop1.position[2], 1);
    expect(camTarget.x).toBeCloseTo(stop1.target[0], 2);
    expect(tour.getStatus().stage).toBe("dwelling");

    // Finish Stop 1 dwell (5.5s -> 115 steps @ 0.05s) and verify transition to Stop 2
    for (let i = 0; i < 115; i++) {
      tour.step(0.05, camPos, camTarget, false);
    }
    expect(tour.getStatus().stopIndex).toBe(1);
    expect(enteredStops).toContain("nvl72_rack_drone");

    // Manual pointer drag / wheel cancels immediately and cleanly
    const cancelled = tour.cancel("user_input");
    expect(cancelled.active).toBe(false);
    expect(cancelled.cancelReason).toBe("user_input");
    expect(tour.step(0.05, camPos, camTarget, false)).toBe(false);
    expect(statusChanges[statusChanges.length - 1]).toBe(false);
  });

  it("keeps Web Audio foley muted by default (0 AudioContext), synthesizes CDU/60Hz/drone/chimes on opt-in, auto-silences on pause, and safely falls back when unsupported", () => {
    // 1. Safe no-op fallback when AudioContext is absent
    const unsupported = new SuperPodAudioFoley({
      audioContextFactory: () => null,
      attachLifecycleListeners: false,
    });
    expect(unsupported.getSnapshot().hasContext).toBe(false);
    expect(unsupported.isEnabled()).toBe(false);
    expect(unsupported.setEnabled(true)).toBe(false);
    expect(unsupported.getSnapshot().supported).toBe(false);
    expect(() =>
      unsupported.updateTelemetry({
        rackLoad: 0.7,
        avgTempC: 68,
        droneIntensity: 0.9,
        phase: "hot_spare_swap",
        isPlaying: true,
      })
    ).not.toThrow();
    expect(() => unsupported.triggerPhaseCue("ring_allreduce")).not.toThrow();
    expect(() => unsupported.dispose()).not.toThrow();

    // 2. Opt-in Web Audio synthesis + pause + disposal lifecycle
    const mock = createMockAudioContext();
    const factory = vi.fn(() => mock.ctx);
    const foley = new SuperPodAudioFoley({
      audioContextFactory: factory,
      attachLifecycleListeners: false,
    });

    // Strictly ZERO AudioContext constructed until explicit opt-in
    expect(factory).not.toHaveBeenCalled();
    expect(foley.getSnapshot().hasContext).toBe(false);
    expect(foley.isEnabled()).toBe(false);

    // Enable -> creates single AudioContext, CDU noise source, 60Hz/120Hz hum, and drone oscillators
    expect(foley.setEnabled(true)).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(foley.getSnapshot().hasContext).toBe(true);
    expect(mock.createdBufferSources.length).toBe(1);
    expect(mock.createdBufferSources[0].loop).toBe(true);
    expect(mock.createdFilters.length).toBeGreaterThanOrEqual(3);

    // Live telemetry modulation + phase cues
    const oscBeforeCues = mock.createdOscillators.length;
    foley.updateTelemetry({
      rackLoad: 0.85,
      avgTempC: 76,
      droneIntensity: 0.8,
      phase: "tensor_train",
      isPlaying: true,
    });
    foley.triggerPhaseCue("ring_allreduce");
    foley.triggerPhaseCue("hot_spare_swap");
    foley.triggerPhaseCue("goodput_lock");
    foley.triggerTourCue();
    expect(mock.createdOscillators.length).toBeGreaterThan(oscBeforeCues + 8);

    // External pause (e.g., Docs Drawer open) immediately silences & suspends
    foley.setExternalPause(true);
    expect(mock.suspend).toHaveBeenCalled();
    expect(foley.getSnapshot().suspended).toBe(true);

    // Resuming docs un-suspends cleanly
    foley.setExternalPause(false);
    expect(mock.resume).toHaveBeenCalled();

    // Dispose stops continuous sources and closes AudioContext cleanly
    foley.dispose();
    expect(mock.close).toHaveBeenCalledTimes(1);
    expect(foley.getSnapshot().disposed).toBe(true);
    expect(foley.setEnabled(true)).toBe(false);
  });

  it("auto-silences Web Audio foley immediately on tvt:pause-bg-webgl and document.hidden lifecycle events", () => {
    const winListeners = new Map<string, Set<(ev: Event) => void>>();
    const docListeners = new Map<string, Set<(ev: Event) => void>>();
    let hiddenFlag = false;

    const origWindow = (globalThis as Record<string, unknown>).window;
    const origDocument = (globalThis as Record<string, unknown>).document;

    (globalThis as Record<string, unknown>).window = {
      addEventListener: (type: string, fn: (ev: Event) => void) => {
        if (!winListeners.has(type)) winListeners.set(type, new Set());
        winListeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: (ev: Event) => void) => {
        winListeners.get(type)?.delete(fn);
      },
    };
    (globalThis as Record<string, unknown>).document = {
      get hidden() {
        return hiddenFlag;
      },
      addEventListener: (type: string, fn: (ev: Event) => void) => {
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: (ev: Event) => void) => {
        docListeners.get(type)?.delete(fn);
      },
    };

    try {
      const mock = createMockAudioContext();
      const foley = new SuperPodAudioFoley({
        audioContextFactory: () => mock.ctx,
        attachLifecycleListeners: true,
      });

      expect(foley.setEnabled(true)).toBe(true);
      expect(foley.getSnapshot().suspended).toBe(false);

      // Dispatch tvt:pause-bg-webgl { paused: true }
      for (const fn of winListeners.get("tvt:pause-bg-webgl") ?? []) {
        fn({ detail: { paused: true } } as unknown as Event);
      }
      expect(mock.suspend).toHaveBeenCalledTimes(1);
      expect(foley.getSnapshot().suspended).toBe(true);

      // Resume background WebGL
      for (const fn of winListeners.get("tvt:pause-bg-webgl") ?? []) {
        fn({ detail: { paused: false } } as unknown as Event);
      }
      expect(mock.resume).toHaveBeenCalledTimes(1);
      expect(foley.getSnapshot().suspended).toBe(false);

      // Tab hidden -> visibilitychange immediately suspends
      hiddenFlag = true;
      for (const fn of docListeners.get("visibilitychange") ?? []) {
        fn({} as Event);
      }
      expect(mock.suspend).toHaveBeenCalledTimes(2);
      expect(foley.getSnapshot().suspended).toBe(true);

      // Dispose detaches all window/document listeners cleanly
      foley.dispose();
      expect(winListeners.get("tvt:pause-bg-webgl")?.size ?? 0).toBe(0);
      expect(docListeners.get("visibilitychange")?.size ?? 0).toBe(0);
    } finally {
      if (origWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = origWindow;
      }
      if (origDocument === undefined) {
        delete (globalThis as Record<string, unknown>).document;
      } else {
        (globalThis as Record<string, unknown>).document = origDocument;
      }
    }
  });
});
