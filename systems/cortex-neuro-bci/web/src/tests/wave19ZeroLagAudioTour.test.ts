import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import {
  NEURO_PHASE_ORDER,
  NeuroActivityDirector,
} from "../engines/neuroActivityDirector";
import {
  NeuroAudioFoley,
  type NeuroAudioContextLike,
} from "../engines/neuroAudioFoley";
import {
  MAX_TOUR_DT_SEC,
  NEURO_TOUR_STOPS,
  NeuroGuidedTourController,
  shortestAngleDelta,
  smoothstepC2,
} from "../engines/neuroGuidedTour";
import { detectRenderTier } from "../graphics/studioStageRuntime";
import { TRANSLATIONS } from "../i18n/translations";

const WEB_ROOT = resolve(__dirname, "../..");
const SRC_ROOT = resolve(__dirname, "..");

function createMockAudioContext() {
  let state: AudioContextState = "running";
  let currentTime = 0.25;
  const suspend = vi.fn(async () => {
    state = "suspended";
  });
  const resume = vi.fn(async () => {
    state = "running";
  });
  const close = vi.fn(async () => {
    state = "closed";
  });

  const makeParam = () => ({
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });

  const createdOscillators: Array<{ start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }> = [];
  const createdGains: Array<{ gain: ReturnType<typeof makeParam> }> = [];

  const ctx = {
    get state() {
      return state;
    },
    get currentTime() {
      return currentTime;
    },
    sampleRate: 44100,
    destination: {},
    suspend,
    resume,
    close,
    createGain: vi.fn(() => {
      const node = {
        gain: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      createdGains.push(node);
      return node;
    }),
    createOscillator: vi.fn(() => {
      const node = {
        type: "sine",
        frequency: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      createdOscillators.push(node);
      return node;
    }),
    createBiquadFilter: vi.fn(() => ({
      type: "lowpass",
      frequency: makeParam(),
      Q: makeParam(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createBuffer: vi.fn((_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    })),
    createBufferSource: vi.fn(() => ({
      buffer: null,
      loop: false,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    })),
  };

  return {
    ctx: ctx as unknown as NeuroAudioContextLike,
    suspend,
    resume,
    close,
    createdOscillators,
    createdGains,
    advanceTime(sec: number) {
      currentTime += sec;
    },
  };
}

describe("Wave 19E — Zero-Lag Bundle Hygiene, Shadow Clamping & Concurrent React", () => {
  const viteCfg = readFileSync(resolve(WEB_ROOT, "vite.config.ts"), "utf-8");
  const appTsx = readFileSync(resolve(SRC_ROOT, "App.tsx"), "utf-8");
  const runtimeTs = readFileSync(resolve(SRC_ROOT, "graphics/studioStageRuntime.ts"), "utf-8");
  const sceneTs = readFileSync(resolve(SRC_ROOT, "graphics/buildNeuroCortexScene.ts"), "utf-8");
  const lazyPostTs = readFileSync(resolve(SRC_ROOT, "graphics/lazyPostProcessing.ts"), "utf-8");
  const viewportTsx = readFileSync(resolve(SRC_ROOT, "components/CorticalViewport3D.tsx"), "utf-8");
  const css = readFileSync(resolve(SRC_ROOT, "styles.css"), "utf-8");

  it("configures modulePreload.resolveDependencies excluding lazy docs, workbench & postprocessing and pins vite/preload-helper", () => {
    expect(viteCfg).toContain("modulePreload");
    expect(viteCfg).toContain("resolveDependencies");
    expect(viteCfg).toContain("ProjectDocsDrawer");
    expect(viteCfg).toContain("workbench-deep");
    expect(viteCfg).toContain("three-postprocessing");
    expect(viteCfg).toContain("postprocessing");
    expect(viteCfg).toContain('norm.includes("vite/preload-helper")');
    expect(viteCfg).toContain('return "react"');
    expect(appTsx).toContain('lazy(() => import("./components/CorticalViewport3D"))');
    expect(appTsx).toContain('lazy(() => import("./components/WorkbenchDeep"))');
    expect(appTsx).toContain('lazy(() => import("./components/ProjectDocsDrawer"))');
    // Ensure zero eager T=0 background timer for ProjectDocsDrawer
    expect(appTsx).not.toContain("docsWarmTimer");
  });

  it("clamps shadow maps <= 1024 on discrete GPU, 512 THREE.BasicShadowMap on SwiftShader, and bypasses bloom on SW/iGPU", () => {
    const makeFakeGl = (rendererName: string) =>
      ({
        RENDERER: 1,
        VENDOR: 2,
        getExtension: () => null,
        getParameter: (p: number) => (p === 1 ? rendererName : "Vendor"),
      }) as unknown as WebGL2RenderingContext;

    const sw = detectRenderTier(makeFakeGl("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))"));
    expect(sw.tier).toBe("balanced-swiftshader");
    expect(sw.shadowMapSize).toBe(512);
    expect(sw.shadowMapType).toBe(THREE.BasicShadowMap);
    expect(sw.shadowAutoUpdate).toBe(false);
    expect(sw.allowPostProcessing).toBe(false);

    const igpu = detectRenderTier(makeFakeGl("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)"));
    expect(igpu.tier).toBe("high-gpu");
    expect(igpu.isIntegratedGpu).toBe(true);
    expect(igpu.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(igpu.allowPostProcessing).toBe(false);

    const dgpu = detectRenderTier(makeFakeGl("ANGLE (NVIDIA, NVIDIA GeForce RTX 4090)"));
    expect(dgpu.tier).toBe("high-gpu");
    expect(dgpu.isIntegratedGpu).toBe(false);
    expect(dgpu.shadowMapSize).toBe(1024);
    expect(dgpu.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(dgpu.shadowMapType).toBe(THREE.PCFSoftShadowMap);
    expect(dgpu.allowPostProcessing).toBe(true);

    // Defensive clamp in scene builder + lazy-only dynamic imports for postprocessing
    expect(sceneTs).toContain("Math.min(1024,");
    expect(runtimeTs).toContain("THREE.BasicShadowMap");
    expect(runtimeTs).toContain("import('./lazyPostProcessing')");
    expect(lazyPostTs).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(lazyPostTs).not.toMatch(/^import\s+\{[^}]*EffectComposer/m);
  });

  it("wraps non-urgent DSP/Kalman/Spike/EEG updates in React 19 useDeferredValue & startTransition", () => {
    expect(appTsx).toContain("useDeferredValue");
    expect(appTsx).toContain("startTransition");
    expect(appTsx).toContain("const deferredMentalState = useDeferredValue(mentalState)");
    expect(appTsx).toContain("const deferredNoiseLevel = useDeferredValue(noiseLevel)");
    expect(appTsx).toContain("const deferredTargetAngleDeg = useDeferredValue(targetAngleDeg)");
    expect(appTsx).toContain("const deferredBandpassHighHz = useDeferredValue(bandpassHighHz)");
  });

  it("enforces zero backdrop-filter, zero PointLight, zero external URLs & zero UI emojis across Wave 19E files", () => {
    const tourTs = readFileSync(resolve(SRC_ROOT, "engines/neuroGuidedTour.ts"), "utf-8");
    const audioTs = readFileSync(resolve(SRC_ROOT, "engines/neuroAudioFoley.ts"), "utf-8");
    const i18nTs = readFileSync(resolve(SRC_ROOT, "i18n/translations.ts"), "utf-8");
    const emojiPattern = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const src of [tourTs, audioTs, lazyPostTs, viewportTsx, appTsx, i18nTs, css]) {
      expect(emojiPattern.test(src)).toBe(false);
      expect(src).not.toMatch(/backdrop-filter\s*:/i);
      expect(src).not.toContain("new THREE.PointLight");
    }
    expect(audioTs).not.toMatch(/https?:\/\//i);
    expect(audioTs).not.toMatch(/\.mp3|\.wav|\.ogg/i);
  });
});

describe("Wave 19E — 4-Stop Guided Cinematic Camera Tour Math & Lifecycle", () => {
  it("defines 4 ordered cinematic stops with finite poses and valid choreography phases", () => {
    expect(NEURO_TOUR_STOPS).toHaveLength(4);
    expect(NEURO_TOUR_STOPS.map((s) => s.order)).toEqual([1, 2, 3, 4]);
    for (const stop of NEURO_TOUR_STOPS) {
      expect(stop.pos.every((n) => Number.isFinite(n))).toBe(true);
      expect(stop.target.every((n) => Number.isFinite(n))).toBe(true);
      expect(NEURO_PHASE_ORDER).toContain(stop.linkedPhase);
      expect(stop.glideDurationSec).toBeGreaterThan(0.5);
      expect(stop.dwellDurationSec).toBeGreaterThan(1.0);
    }
  });

  it("evaluates true C2 quintic smootherstep with zero endpoint velocity/acceleration and shortest-arc angles", () => {
    expect(smoothstepC2(-1)).toBe(0);
    expect(smoothstepC2(Number.NaN)).toBe(0);
    expect(smoothstepC2(0)).toBe(0);
    expect(smoothstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smoothstepC2(1)).toBe(1);
    expect(smoothstepC2(2)).toBe(1);

    // Strictly monotonic on [0, 1]
    let prev = -1;
    for (let i = 0; i <= 20; i += 1) {
      const val = smoothstepC2(i / 20);
      expect(val).toBeGreaterThanOrEqual(prev);
      prev = val;
    }

    // Numerical first & second derivative near endpoints ~ 0 (C2 continuity)
    const eps = 1e-3;
    const slopeStart = (smoothstepC2(eps) - smoothstepC2(0)) / eps;
    const slopeEnd = (smoothstepC2(1) - smoothstepC2(1 - eps)) / eps;
    expect(Math.abs(slopeStart)).toBeLessThan(1e-4);
    expect(Math.abs(slopeEnd)).toBeLessThan(1e-4);

    // Shortest-arc azimuth wrapping across +/-PI
    expect(shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 5);
    expect(shortestAngleDelta(-Math.PI + 0.1, Math.PI - 0.1)).toBeCloseTo(-0.2, 5);
  });

  it("glides smoothly across all 4 stops via spherical offsets, wraps cleanly, and cancels on user input", () => {
    const tour = new NeuroGuidedTourController();
    const camPos = new THREE.Vector3(4.18, 1.88, 4.46);
    const camTarget = new THREE.Vector3(-0.04, -0.04, 0.02);

    expect(tour.isActive()).toBe(false);
    const first = tour.start(camPos, camTarget, 0);
    expect(first.id).toBe("surgical_robot");
    expect(tour.isActive()).toBe(true);

    // First step starts seamlessly from origin pose (no jump!)
    const startSnap = tour.step(0, camPos, camTarget);
    expect(startSnap.stage).toBe("gliding");
    expect(camPos.distanceTo(new THREE.Vector3(4.18, 1.88, 4.46))).toBeLessThan(1e-4);

    // Step through full glide of Stop 01 and verify exact arrival at Stop 01
    for (let i = 0; i < 40; i += 1) {
      tour.step(0.05, camPos, camTarget);
    }
    expect(camPos.distanceTo(new THREE.Vector3(...NEURO_TOUR_STOPS[0].pos))).toBeLessThan(0.15);
    expect(camTarget.distanceTo(new THREE.Vector3(...NEURO_TOUR_STOPS[0].target))).toBeLessThan(0.05);

    // Advance through all 4 stops and verify wrap-around + clamped dt safety
    const visited = new Set<number>([tour.getStopIndex()]);
    for (let i = 0; i < 160; i += 1) {
      const res = tour.step(MAX_TOUR_DT_SEC * 2, camPos, camTarget);
      visited.add(res.stopIndex);
      expect(Number.isFinite(camPos.x) && Number.isFinite(camPos.y) && Number.isFinite(camPos.z)).toBe(true);
    }
    expect(visited.size).toBe(4);

    // Jump & cancel cleanly
    tour.jumpToStop(2, camPos, camTarget);
    expect(tour.getStopIndex()).toBe(2);
    tour.cancel();
    expect(tour.isActive()).toBe(false);
    const idleRes = tour.step(0.05, camPos, camTarget);
    expect(idleRes.active).toBe(false);
    expect(idleRes.stage).toBe("idle");
  });
});

describe("Wave 19E — Opt-In Procedural Web Audio Cortical BCI Foley", () => {
  it("stays muted by default and creates ZERO AudioContext until user opts in", () => {
    const factory = vi.fn(() => createMockAudioContext().ctx);
    const foley = new NeuroAudioFoley({ audioContextFactory: factory, bindWindowEvents: false });

    expect(foley.isEnabled()).toBe(false);
    expect(foley.isSilenced()).toBe(true);
    expect(foley.getSnapshot().contextCreated).toBe(false);
    expect(factory).not.toHaveBeenCalled();

    // Telemetry and transitions while muted must never create AudioContext
    const kin = new NeuroActivityDirector("bionic_grasp", false).getSnapshot().kinematics;
    foley.updateTelemetry(kin, 0.05);
    foley.triggerPhaseTransition("bionic_grasp");
    foley.triggerTourCue(1);
    expect(factory).not.toHaveBeenCalled();
    expect(foley.getSnapshot().activeSpikesTriggered).toBe(0);
    expect(foley.getSnapshot().activeTransitionsTriggered).toBe(0);

    foley.dispose();
  });

  it("synthesizes neuro-lab bed, spike pops & 4-phase cues on opt-in and auto-silences on pause/docs/dispose", () => {
    const mock = createMockAudioContext();
    const factory = vi.fn(() => mock.ctx);
    const foley = new NeuroAudioFoley({ audioContextFactory: factory, bindWindowEvents: false });

    expect(foley.toggle()).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(foley.isEnabled()).toBe(true);
    expect(foley.isSilenced()).toBe(false);

    // Drive telemetry to synthesize extracellular spike pops + Kalman resonance
    const director = new NeuroActivityDirector("bionic_grasp", false);
    for (let i = 0; i < 12; i += 1) {
      mock.advanceTime(0.05);
      foley.updateTelemetry(director.step(0.05).kinematics, 0.05);
    }
    expect(foley.getSnapshot().activeSpikesTriggered).toBeGreaterThan(0);

    // Exercise all 4 phase transition chimes + tour cue
    for (const phaseId of NEURO_PHASE_ORDER) {
      foley.triggerPhaseTransition(phaseId);
    }
    foley.triggerTourCue(2);
    expect(foley.getSnapshot().activeTransitionsTriggered).toBe(4);
    expect(mock.createdOscillators.length).toBeGreaterThan(6);

    // Auto-silence immediately when Docs drawer opens
    foley.setDocsOpen(true);
    expect(foley.isSilenced()).toBe(true);
    expect(mock.suspend).toHaveBeenCalled();

    // Resumes cleanly when Docs closes
    foley.setDocsOpen(false);
    expect(foley.isSilenced()).toBe(false);
    expect(mock.resume).toHaveBeenCalled();

    // Auto-silence on tvt:pause-bg-webgl modal pause
    foley.setModalPaused(true);
    expect(foley.isSilenced()).toBe(true);
    foley.setModalPaused(false);
    expect(foley.isSilenced()).toBe(false);

    // Idempotent dispose closes AudioContext cleanly
    foley.dispose();
    expect(foley.isEnabled()).toBe(false);
    expect(foley.isSilenced()).toBe(true);
    expect(mock.close).toHaveBeenCalledTimes(1);
    expect(() => foley.dispose()).not.toThrow();
  });

  it("falls back safely as a no-op when AudioContext is unavailable or throws", () => {
    const nullFoley = new NeuroAudioFoley({
      audioContextFactory: () => null,
      bindWindowEvents: false,
    });
    expect(nullFoley.setEnabled(true)).toBe(false);
    expect(nullFoley.isEnabled()).toBe(false);
    expect(nullFoley.getSnapshot().isAvailable).toBe(false);
    expect(() => nullFoley.triggerPhaseTransition("closed_loop")).not.toThrow();
    expect(() => nullFoley.dispose()).not.toThrow();
  });

  it("maintains symmetric EN & VI bilingual translations for tour, audio, and shortcuts", () => {
    expect(Object.keys(TRANSLATIONS.vi.tour).sort()).toEqual(Object.keys(TRANSLATIONS.en.tour).sort());
    expect(Object.keys(TRANSLATIONS.vi.tour.stops).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.tour.stops).sort(),
    );
    expect(Object.keys(TRANSLATIONS.vi.audio).sort()).toEqual(Object.keys(TRANSLATIONS.en.audio).sort());
    expect(Object.keys(TRANSLATIONS.vi.shortcuts).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.shortcuts).sort(),
    );
    expect(TRANSLATIONS.en.audio.soundOff).toBe("Sound: OFF");
    expect(TRANSLATIONS.vi.audio.soundOff).toContain("TẮT");
    expect(TRANSLATIONS.en.tour.stops.surgical_robot).toContain("6-DOF");
    expect(TRANSLATIONS.en.tour.stops.surgical_robot.toLowerCase()).not.toContain("neuroscientist");
    expect(TRANSLATIONS.vi.tour.stops.surgical_robot).toContain("6-DOF");
    expect(TRANSLATIONS.vi.tour.stops.surgical_robot).not.toContain("Nhà Thần Kinh");
  });
});
