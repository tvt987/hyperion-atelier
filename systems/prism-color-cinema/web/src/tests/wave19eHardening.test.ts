import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CinemaAudioFoley } from "../engines/cinemaAudioFoley";
import {
  CINEMA_GUIDED_TOUR_STOPS,
  CinemaGuidedTour,
  interpolateSphericalCamera,
  shortestAngleDelta,
  smoothstepC2,
  SphericalOffset,
  Vec3Tuple,
} from "../engines/cinemaGuidedTour";
import { shouldEnableDiscretePostBloom } from "../graphics/discretePostBloom";
import { detectRenderTier } from "../graphics/studioStageRuntime";

const WEB_ROOT = resolve(__dirname, "..", "..");
const SRC_ROOT = resolve(__dirname, "..");

function createMockAudioContextClass() {
  const createdInstances: MockAudioContext[] = [];

  class MockAudioParam {
    public value = 0;
    public setValueAtTime = vi.fn((v: number) => {
      this.value = v;
    });
    public linearRampToValueAtTime = vi.fn((v: number) => {
      this.value = v;
    });
    public exponentialRampToValueAtTime = vi.fn((v: number) => {
      this.value = v;
    });
    public setTargetAtTime = vi.fn((v: number) => {
      this.value = v;
    });
    public cancelScheduledValues = vi.fn();
  }

  class MockNode {
    public connect = vi.fn();
    public disconnect = vi.fn();
  }

  class MockGainNode extends MockNode {
    public gain = new MockAudioParam();
  }

  class MockBiquadFilterNode extends MockNode {
    public type = "lowpass";
    public frequency = new MockAudioParam();
    public Q = new MockAudioParam();
  }

  class MockOscillatorNode extends MockNode {
    public type = "sine";
    public frequency = new MockAudioParam();
    public onended: (() => void) | null = null;
    public start = vi.fn();
    public stop = vi.fn();
  }

  class MockBufferSourceNode extends MockNode {
    public buffer: unknown = null;
    public loop = false;
    public start = vi.fn();
    public stop = vi.fn();
  }

  class MockAudioContext {
    public state: "running" | "suspended" | "closed" = "running";
    public currentTime = 1.0;
    public sampleRate = 44100;
    public destination = new MockNode();
    public oscillators: MockOscillatorNode[] = [];
    public bufferSources: MockBufferSourceNode[] = [];
    public gains: MockGainNode[] = [];

    public constructor() {
      createdInstances.push(this);
    }

    public createGain = vi.fn(() => {
      const g = new MockGainNode();
      this.gains.push(g);
      return g;
    });

    public createBiquadFilter = vi.fn(() => new MockBiquadFilterNode());

    public createOscillator = vi.fn(() => {
      const o = new MockOscillatorNode();
      this.oscillators.push(o);
      return o;
    });

    public createBuffer = vi.fn((_channels: number, length: number) => {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    });

    public createBufferSource = vi.fn(() => {
      const s = new MockBufferSourceNode();
      this.bufferSources.push(s);
      return s;
    });

    public suspend = vi.fn(async () => {
      this.state = "suspended";
    });

    public resume = vi.fn(async () => {
      this.state = "running";
    });

    public close = vi.fn(async () => {
      this.state = "closed";
    });
  }

  return { MockAudioContext, createdInstances };
}

describe("Wave 19E — Zero-Lag Hardening, Guided Cinematic Tour & Procedural Web Audio DI Foley", () => {
  const viteCfg = readFileSync(join(WEB_ROOT, "vite.config.ts"), "utf-8");
  const runtimeSrc = readFileSync(join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf-8");
  const sceneSrc = readFileSync(join(SRC_ROOT, "graphics", "buildDiTheaterScene.ts"), "utf-8");
  const postBloomSrc = readFileSync(join(SRC_ROOT, "graphics", "discretePostBloom.ts"), "utf-8");
  const viewportSrc = readFileSync(join(SRC_ROOT, "components", "DiTheaterViewport.tsx"), "utf-8");
  const appSrc = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const workbenchSrc = readFileSync(join(SRC_ROOT, "components", "WorkbenchDeep.tsx"), "utf-8");
  const lutExportSrc = readFileSync(join(SRC_ROOT, "components", "LutExportTab.tsx"), "utf-8");
  const audioSrc = readFileSync(join(SRC_ROOT, "engines", "cinemaAudioFoley.ts"), "utf-8");
  const tourSrc = readFileSync(join(SRC_ROOT, "engines", "cinemaGuidedTour.ts"), "utf-8");
  const cssSrc = readFileSync(join(SRC_ROOT, "styles.css"), "utf-8");

  afterEach(() => {
    vi.restoreAllMocks();
    if (typeof globalThis.window !== "undefined") {
      delete (globalThis.window as unknown as { AudioContext?: unknown }).AudioContext;
    }
  });

  it("enforces lean T=0 bundle/preload hygiene in vite.config.ts and lazy viewport/drawer chunks in App.tsx", () => {
    expect(viteCfg).toContain("modulePreload:");
    expect(viteCfg).toContain("resolveDependencies");
    expect(viteCfg).toContain("project-docs");
    expect(viteCfg).toContain("ProjectDocsDrawer");
    expect(viteCfg).toContain("workbench-deep");
    expect(viteCfg).toContain("three-postprocessing");
    expect(viteCfg).toContain("vite/preload-helper");
    // Ensure preload-helper sits inside the lightweight react chunk block
    const reactBlockIdx = viteCfg.indexOf('return "react";');
    const preloadHelperIdx = viteCfg.indexOf("vite/preload-helper");
    expect(preloadHelperIdx).toBeGreaterThan(-1);
    expect(preloadHelperIdx).toBeLessThan(reactBlockIdx);

    // Ensure lazy loading of 3D stage, below-the-fold workbench, and docs drawer
    expect(appSrc).toContain('lazy(() => import("./components/DiTheaterViewport"))');
    expect(appSrc).toContain('lazy(() => import("./components/WorkbenchDeep"))');
    expect(appSrc).toContain('lazy(() => import("./components/ProjectDocsDrawer"))');
  });

  it("clamps shadow maps <= 1024 on discrete GPU, 512 BasicShadowMap on SwiftShader, and strictly bypasses lazy bloom on SwiftShader/iGPU", () => {
    // Source-level shadow clamping assertions
    expect(sceneSrc).toContain("const shadowSize = isSwiftShader ? 512 : 1024;");
    expect(sceneSrc).not.toContain("2048");
    expect(runtimeSrc).toContain("shadowMapSize: 1024");
    expect(runtimeSrc).not.toContain("shadowMapSize: 2048");
    expect(runtimeSrc).toContain("THREE.BasicShadowMap");

    // Zero static postprocessing imports anywhere in graphics runtime/scene
    expect(runtimeSrc).not.toMatch(/from\s+["']three\/examples\/jsm\/postprocessing/);
    expect(sceneSrc).not.toMatch(/from\s+["']three\/examples\/jsm\/postprocessing/);
    expect(postBloomSrc).not.toMatch(/^\s*import\s+.*postprocessing/m);
    expect(postBloomSrc).toContain('import("three/examples/jsm/postprocessing/EffectComposer.js")');
    expect(postBloomSrc).toContain('import("three/examples/jsm/postprocessing/UnrealBloomPass.js")');
    expect(postBloomSrc).toContain('import("three/examples/jsm/postprocessing/OutputPass.js")');

    // Runtime tier & bloom gate unit tests
    const swTier = detectRenderTier(null);
    expect(swTier.tier).toBe("balanced-swiftshader");
    expect(swTier.shadowMapSize).toBe(512);

    const mockDiscreteGl = {
      getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1, UNMASKED_VENDOR_WEBGL: 2 }),
      getParameter: (code: number) => (code === 1 ? "NVIDIA GeForce RTX 4080" : "NVIDIA"),
    } as unknown as WebGLRenderingContext;
    const hwTier = detectRenderTier(mockDiscreteGl);
    expect(hwTier.tier).toBe("high-gpu");
    expect(hwTier.shadowMapSize).toBeLessThanOrEqual(1024);

    expect(shouldEnableDiscretePostBloom("balanced-swiftshader", "Google SwiftShader")).toBe(false);
    expect(shouldEnableDiscretePostBloom("high-gpu", "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)")).toBe(false);
    expect(shouldEnableDiscretePostBloom("high-gpu", "ANGLE (AMD, AMD Radeon(TM) Graphics)")).toBe(false);
    expect(shouldEnableDiscretePostBloom("high-gpu", "unknown")).toBe(false);
    expect(shouldEnableDiscretePostBloom("high-gpu", "ANGLE (NVIDIA, NVIDIA GeForce RTX 4080)")).toBe(true);
  });

  it("wraps non-urgent ACES/LUT/scopes/preset computations in useDeferredValue and startTransition", () => {
    expect(appSrc).toContain("useDeferredValue");
    expect(appSrc).toContain("startTransition");
    expect(workbenchSrc).toContain("useDeferredValue");
    expect(lutExportSrc).toContain("useDeferredValue");
    expect(lutExportSrc).toContain("startTransition");
  });

  it("validates 4-Stop Guided Cinematic Camera Tour math (C2 smoothstep, spherical arc, cycling & manual cancel)", () => {
    expect(CINEMA_GUIDED_TOUR_STOPS).toHaveLength(4);
    for (const stop of CINEMA_GUIDED_TOUR_STOPS) {
      expect(stop.labelEn.length).toBeGreaterThan(10);
      expect(stop.labelVi.length).toBeGreaterThan(10);
      // Camera coordinates stay strictly inside DI theater bounds (walls x in [-7.5, 8.2], ceiling y < 5.9, rear z > -3.1)
      expect(stop.pos[0]).toBeGreaterThan(-7.0);
      expect(stop.pos[0]).toBeLessThan(7.5);
      expect(stop.pos[1]).toBeGreaterThan(0.5);
      expect(stop.pos[1]).toBeLessThan(5.6);
      expect(stop.pos[2]).toBeGreaterThan(-2.8);
    }

    // C2 smoothstep invariants
    expect(smoothstepC2(-1)).toBe(0);
    expect(smoothstepC2(Number.NaN)).toBe(0);
    expect(smoothstepC2(0)).toBe(0);
    expect(smoothstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smoothstepC2(1)).toBe(1);
    expect(smoothstepC2(2)).toBe(1);
    // Flat derivative near 0 and 1 (C2 smoothness)
    expect(smoothstepC2(0.01)).toBeLessThan(0.0001);
    expect(1 - smoothstepC2(0.99)).toBeLessThan(0.0001);

    // Shortest angle wrap across +/-PI
    expect(shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 5);
    expect(shortestAngleDelta(-Math.PI + 0.1, Math.PI - 0.1)).toBeCloseTo(-0.2, 5);

    // Spherical camera interpolation endpoints & arc midpoint
    const outPos: Vec3Tuple = [0, 0, 0];
    const outTgt: Vec3Tuple = [0, 0, 0];
    const sA: SphericalOffset = { radius: 1, theta: 0, phi: 1 };
    const sB: SphericalOffset = { radius: 1, theta: 0, phi: 1 };
    const fromPos: Vec3Tuple = [0.35, 2.42, 6.52];
    const fromTgt: Vec3Tuple = [0.22, 1.88, -1.05];
    const toPos = CINEMA_GUIDED_TOUR_STOPS[0].pos;
    const toTgt = CINEMA_GUIDED_TOUR_STOPS[0].target;

    interpolateSphericalCamera(fromPos, fromTgt, toPos, toTgt, 0, outPos, outTgt, sA, sB);
    expect(outPos[0]).toBeCloseTo(fromPos[0], 4);
    expect(outPos[1]).toBeCloseTo(fromPos[1], 4);
    expect(outPos[2]).toBeCloseTo(fromPos[2], 4);

    interpolateSphericalCamera(fromPos, fromTgt, toPos, toTgt, 1, outPos, outTgt, sA, sB);
    expect(outPos[0]).toBeCloseTo(toPos[0], 4);
    expect(outPos[1]).toBeCloseTo(toPos[1], 4);
    expect(outPos[2]).toBeCloseTo(toPos[2], 4);
    expect(outTgt[0]).toBeCloseTo(toTgt[0], 4);

    // Full 4-stop deterministic cycling and clean cancellation
    const tour = new CinemaGuidedTour();
    expect(tour.isActive()).toBe(false);
    tour.start(fromPos, fromTgt, 0);
    expect(tour.isActive()).toBe(true);

    const visitedStops = new Set<number>([tour.getCurrentStopIndex()]);
    for (let i = 0; i < 200; i++) {
      const res = tour.sample(0.16, outPos, outTgt, 1.0);
      visitedStops.add(res.stopIndex);
      expect(Number.isFinite(outPos[0])).toBe(true);
      expect(Number.isFinite(outPos[1])).toBe(true);
      expect(Number.isFinite(outPos[2])).toBe(true);
    }
    expect(visitedStops.size).toBe(4);

    // Manual cancellation stops tour immediately
    tour.stop();
    expect(tour.isActive()).toBe(false);
    const idleRes = tour.sample(0.1, outPos, outTgt, 1.0);
    expect(idleRes.active).toBe(false);
    expect(idleRes.phase).toBe("idle");
  });

  it("enforces opt-in Web Audio DI Foley: muted by default, safe no-op fallback, lifecycle auto-silence & clean dispose", () => {
    // 1. Safe no-op fallback when AudioContext is absent (Node test environment)
    const fallbackFoley = new CinemaAudioFoley();
    expect(fallbackFoley.isEnabled()).toBe(false);
    expect(fallbackFoley.hasAudioContext()).toBe(false);
    expect(fallbackFoley.isSilenced()).toBe(true);
    expect(fallbackFoley.setEnabled(true)).toBe(false);
    expect(fallbackFoley.hasAudioContext()).toBe(false);
    // Must never throw when AudioContext is unavailable
    expect(() => fallbackFoley.playTrackballDetent("gamma")).not.toThrow();
    expect(() => fallbackFoley.playPhaseChime("master-lock")).not.toThrow();
    expect(() => fallbackFoley.playTourStepCue(0)).not.toThrow();
    expect(() => fallbackFoley.dispose()).not.toThrow();

    // 2. Opt-in synthesis & auto-silence lifecycle with mocked AudioContext
    const { MockAudioContext, createdInstances } = createMockAudioContextClass();
    const listeners = new Map<string, Set<(ev: Event) => void>>();
    const mockWindow = {
      AudioContext: MockAudioContext,
      addEventListener: (type: string, fn: (ev: Event) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: (ev: Event) => void) => {
        listeners.get(type)?.delete(fn);
      },
      dispatchEvent: (ev: { type: string; detail?: unknown }) => {
        for (const fn of listeners.get(ev.type) ?? []) {
          fn(ev as unknown as Event);
        }
      },
    };
    vi.stubGlobal("window", mockWindow);

    const foley = new CinemaAudioFoley();
    // ZERO AudioContext created on construction!
    expect(createdInstances).toHaveLength(0);
    expect(foley.isEnabled()).toBe(false);
    expect(foley.hasAudioContext()).toBe(false);

    // Enable via user opt-in click
    expect(foley.toggle()).toBe(true);
    expect(createdInstances).toHaveLength(1);
    expect(foley.isEnabled()).toBe(true);
    expect(foley.isSilenced()).toBe(false);

    const ctx = createdInstances[0];
    // Room-tone buffer + 24fps laser projector oscillators created
    expect(ctx.bufferSources.length).toBe(1);
    expect(ctx.oscillators.length).toBeGreaterThanOrEqual(3);

    const oscCountBefore = ctx.oscillators.length;
    foley.playTrackballDetent("lift", 0.9);
    foley.playPhaseChime("master-lock");
    foley.playTourStepCue(2);
    expect(ctx.oscillators.length).toBeGreaterThan(oscCountBefore + 4);

    // Auto-silence on Docs drawer open
    foley.setDocsOpen(true);
    expect(foley.isSilenced()).toBe(true);
    expect(ctx.suspend).toHaveBeenCalled();

    // Resumes cleanly when Docs closes
    foley.setDocsOpen(false);
    expect(foley.isSilenced()).toBe(false);
    expect(ctx.resume).toHaveBeenCalled();

    // Auto-silence on tvt:pause-bg-webgl event
    mockWindow.dispatchEvent({ type: "tvt:pause-bg-webgl", detail: { paused: true } });
    expect(foley.isSilenced()).toBe(true);
    mockWindow.dispatchEvent({ type: "tvt:pause-bg-webgl", detail: { paused: false } });
    expect(foley.isSilenced()).toBe(false);

    // Clean unmount disposal
    foley.dispose();
    expect(foley.isEnabled()).toBe(false);
    expect(foley.hasAudioContext()).toBe(false);
    expect(ctx.close).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("enforces zero emojis, zero backdrop-filter, zero PointLights, and zero external audio/CDN URLs across Wave 19E sources", () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const externalAudioRe = /\.(mp3|wav|ogg|m4a|flac)\b|https?:\/\/[^"'\s]+(?:audio|sound|cdn)/i;
    const sources = [
      ["cinemaAudioFoley.ts", audioSrc],
      ["cinemaGuidedTour.ts", tourSrc],
      ["discretePostBloom.ts", postBloomSrc],
      ["studioStageRuntime.ts", runtimeSrc],
      ["DiTheaterViewport.tsx", viewportSrc],
      ["App.tsx", appSrc],
      ["styles.css", cssSrc],
    ] as const;

    for (const [name, src] of sources) {
      expect(emojiRe.test(src), `Emoji found in ${name}`).toBe(false);
      expect(src, `PointLight found in ${name}`).not.toContain("new THREE.PointLight");
      expect(src, `dangerouslySetInnerHTML found in ${name}`).not.toContain("dangerouslySetInnerHTML");
      expect(src, `innerHTML found in ${name}`).not.toContain("innerHTML");
      expect(externalAudioRe.test(src), `External audio/CDN found in ${name}`).toBe(false);
    }
    expect(cssSrc).not.toContain("backdrop-filter");
    expect(cssSrc).not.toContain("backdrop-blur");
  });
});
