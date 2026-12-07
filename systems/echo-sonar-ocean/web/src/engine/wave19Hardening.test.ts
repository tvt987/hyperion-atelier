import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  AbyssalGuidedTourDirector,
  GUIDED_TOUR_STOPS,
  MAX_TOUR_DT_SEC,
  clampTourDt,
  getNextTourStopIndex,
  type GuidedTourAnchors,
} from "./abyssalGuidedTour";
import {
  SonarAudioFoleyEngine,
  computeAbyssalAudioMix,
  computeSonarEchoTaps,
  mapCarrierKhzToAudiblePingHz,
} from "./sonarAudioFoley";
import { TRANSLATIONS } from "../i18n/translations";

const WEB_ROOT = resolve(__dirname, "..", "..");
const SRC_ROOT = resolve(__dirname, "..");

const SAMPLE_ANCHORS: GuidedTourAnchors = {
  lander: { x: 7.25, y: 0.4, z: 5.35 },
  auv: { x: 0.4, y: 3.1, z: -1.2 },
  manta: { x: -3.2, y: 4.6, z: 5.8 },
  vent: { x: 4.4, y: 1.5, z: -0.75 },
};

describe("Wave 19E Zero-Lag Bundle, Preload & Shadow Hardening Guards", () => {
  const viteTs = readFileSync(join(WEB_ROOT, "vite.config.ts"), "utf-8");
  const runtimeTs = readFileSync(join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf-8");
  const appTsx = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const css = readFileSync(join(SRC_ROOT, "styles", "app.css"), "utf-8");
  const audioTs = readFileSync(join(SRC_ROOT, "engine", "sonarAudioFoley.ts"), "utf-8");
  const tourTs = readFileSync(join(SRC_ROOT, "engine", "abyssalGuidedTour.ts"), "utf-8");
  const translationsTs = readFileSync(join(SRC_ROOT, "i18n", "translations.ts"), "utf-8");

  it("excludes ProjectDocsDrawer, workbench-deep, and postprocessing from modulePreload", () => {
    expect(viteTs).toContain("modulePreload");
    expect(viteTs).toContain("resolveDependencies");
    expect(viteTs).toContain("ProjectDocsDrawer");
    expect(viteTs).toContain("workbench-deep");
    expect(viteTs).toContain("postprocessing");
    expect(viteTs).toContain('"three-postprocessing"');
    expect(viteTs).toContain('"acoustics-core"');
  });

  it("lazy-imports EffectComposer/UnrealBloomPass and downscales 2048 shadows (BasicShadowMap on SwiftShader)", () => {
    // Zero static top-level postprocessing imports
    expect(runtimeTs).not.toMatch(/^import\s+\{[^}]*EffectComposer/m);
    expect(runtimeTs).not.toMatch(/^import\s+\{[^}]*UnrealBloomPass/m);
    expect(runtimeTs).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(runtimeTs).toContain("import('three/examples/jsm/postprocessing/UnrealBloomPass.js')");
    // Bypassed on SwiftShader and integrated GPUs
    expect(runtimeTs).toContain("!this.isIntegratedHardwareGpu()");
    // Shadow maps downscaled away from 2048; SwiftShader uses 512 + BasicShadowMap
    expect(runtimeTs).not.toContain("shadowMapSize: 2048");
    expect(runtimeTs).toContain("shadowMapSize: 1024");
    expect(runtimeTs).toContain("shadowMapSize: 512");
    expect(runtimeTs).toContain("THREE.BasicShadowMap");
  });

  it("uses React startTransition & useDeferredValue for non-stuttering slider updates", () => {
    expect(appTsx).toContain("startTransition");
    expect(appTsx).toContain("useDeferredValue");
    expect(appTsx).toContain("deferredAuvAltitudeM");
    expect(appTsx).toContain("deferredSwathAngleDeg");
    expect(appTsx).toContain("deferredFrequencyKhz");
    expect(appTsx).toContain("deferredAuvSpeedMs");
  });

  it("enforces zero backdrop-filter, zero UI emojis, zero unsafe sinks, and EN/VI cinema parity", () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    for (const src of [audioTs, tourTs, appTsx, translationsTs, css]) {
      expect(emojiRegex.test(src)).toBe(false);
      expect(src).not.toContain("dangerouslySetInnerHTML");
      expect(src).not.toContain("innerHTML");
    }
    expect(css).not.toContain("backdrop-filter");
    expect(Object.keys(TRANSLATIONS.vi.cinema).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.cinema).sort()
    );
    expect(Object.keys(TRANSLATIONS.vi.shortcuts).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.shortcuts).sort()
    );
  });
});

describe("Wave 19E 4-Stop Guided Cinematic Camera Tour Kinematics", () => {
  it("clamps invalid and spike delta times strictly to [0, 0.05s]", () => {
    expect(clampTourDt(-0.5)).toBe(0);
    expect(clampTourDt(0)).toBe(0);
    expect(clampTourDt(Number.NaN)).toBe(0);
    expect(clampTourDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampTourDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampTourDt(2.5)).toBe(MAX_TOUR_DT_SEC);
  });

  it("glides sequentially across all 4 signature abyssal stops and links matching activity phases", () => {
    expect(GUIDED_TOUR_STOPS.map((s) => s.id)).toEqual([
      "BENTHIC_LANDER",
      "AUV_SWATH",
      "MANTA_BIO",
      "BLACK_SMOKERS",
    ]);
    expect(getNextTourStopIndex(3)).toBe(0);

    const visited: Array<{ stopId: string; idx: number; phase: string }> = [];
    const tour = new AbyssalGuidedTourDirector({
      stopDurationSec: 2.0,
      onStopChange: (stopId, idx, phase) => visited.push({ stopId, idx, phase }),
    });

    expect(tour.isActive()).toBe(false);
    tour.start(0);
    expect(tour.isActive()).toBe(true);

    // Step 4 full stops (4 * 2.0s = 8.0s = 160 steps @ 0.05s + small margin)
    for (let i = 0; i < 164; i++) {
      tour.step(0.05, SAMPLE_ANCHORS, false);
    }

    expect(visited).toEqual([
      { stopId: "BENTHIC_LANDER", idx: 0, phase: "SUB_DIVE" },
      { stopId: "AUV_SWATH", idx: 1, phase: "MULTIBEAM_PING" },
      { stopId: "MANTA_BIO", idx: 2, phase: "BIO_CONTACT" },
      { stopId: "BLACK_SMOKERS", idx: 3, phase: "SEABED_LOCK" },
      { stopId: "BENTHIC_LANDER", idx: 0, phase: "SUB_DIVE" },
    ]);
  });

  it("frames each moving landmark cleanly with finite non-zero camera distance and zero allocations", () => {
    const tour = new AbyssalGuidedTourDirector({ stopDurationSec: 3.0 });

    for (let stopIdx = 0; stopIdx < GUIDED_TOUR_STOPS.length; stopIdx++) {
      tour.start(stopIdx);
      const poseA = tour.step(0.05, SAMPLE_ANCHORS, false);
      const poseB = tour.step(0.05, SAMPLE_ANCHORS, false);
      expect(poseA).toBe(poseB);

      const dist = Math.hypot(
        poseB.posX - poseB.lookX,
        poseB.posY - poseB.lookY,
        poseB.posZ - poseB.lookZ
      );
      expect(Number.isFinite(dist)).toBe(true);
      expect(dist).toBeGreaterThan(4.0);
      expect(dist).toBeLessThan(15.0);
    }

    // Reduced-motion freezes orbital camera sweep cleanly
    tour.start(0);
    const rmA = { ...tour.step(0.05, SAMPLE_ANCHORS, true) };
    const rmB = { ...tour.step(0.05, SAMPLE_ANCHORS, true) };
    expect(rmA.posX).toBeCloseTo(rmB.posX, 6);
    expect(rmA.posZ).toBeCloseTo(rmB.posZ, 6);
  });
});

describe("Wave 19E Opt-In Procedural Web Audio Sonar Foley & Safe Fallback", () => {
  it("maps carrier kHz monotonically into audible submarine ping register and decays canyon echoes", () => {
    const f12 = mapCarrierKhzToAudiblePingHz(12);
    const f120 = mapCarrierKhzToAudiblePingHz(120);
    const f400 = mapCarrierKhzToAudiblePingHz(400);
    expect(f12).toBeGreaterThanOrEqual(980);
    expect(f120).toBeGreaterThan(f12);
    expect(f400).toBeGreaterThan(f120);
    expect(f400).toBeLessThanOrEqual(1860);
    expect(mapCarrierKhzToAudiblePingHz(Number.NaN)).toBe(f120);

    const taps = computeSonarEchoTaps(1.0);
    expect(taps).toHaveLength(3);
    expect(taps[0].delaySec).toBeLessThan(taps[1].delaySec);
    expect(taps[1].delaySec).toBeLessThan(taps[2].delaySec);
    expect(taps[0].gain).toBeGreaterThan(taps[1].gain);
    expect(taps[1].gain).toBeGreaterThan(taps[2].gain);
    expect(taps[0].lowpassHz).toBeGreaterThan(taps[2].lowpassHz);
  });

  it("modulates abyssal drone, ping cadence, and hydrothermal vent shimmer by phase & tour stop", () => {
    const diveMix = computeAbyssalAudioMix({
      frequencyKhz: 120,
      auvSpeedMs: 2.0,
      scanning: true,
      activityPhase: "SUB_DIVE",
      ventPlumeIntensity: 0.95,
      tourActive: false,
      tourStopId: "BENTHIC_LANDER",
    });
    const pingMix = computeAbyssalAudioMix({
      frequencyKhz: 120,
      auvSpeedMs: 2.0,
      scanning: true,
      activityPhase: "MULTIBEAM_PING",
      ventPlumeIntensity: 0.95,
      tourActive: false,
      tourStopId: "AUV_SWATH",
    });
    const ventTourMix = computeAbyssalAudioMix({
      frequencyKhz: 120,
      auvSpeedMs: 2.0,
      scanning: true,
      activityPhase: "SEABED_LOCK",
      ventPlumeIntensity: 1.35,
      tourActive: true,
      tourStopId: "BLACK_SMOKERS",
    });

    expect(pingMix.pingGain).toBeGreaterThan(diveMix.pingGain);
    expect(pingMix.pingIntervalMs).toBeLessThan(diveMix.pingIntervalMs);
    expect(ventTourMix.ventGain).toBeGreaterThan(diveMix.ventGain);
  });

  it("defaults strictly to muted and degrades gracefully when Web Audio API is unavailable", () => {
    const engine = new SonarAudioFoleyEngine(null);
    expect(engine.isSupported()).toBe(false);
    expect(engine.isEnabled()).toBe(false);
    expect(engine.isAudible()).toBe(false);
    expect(engine.setEnabled(true)).toBe(false);
    expect(engine.isEnabled()).toBe(false);
    expect(() => engine.triggerSonarPing("beacon")).not.toThrow();
    expect(() => engine.dispose()).not.toThrow();
  });

  it("lazily constructs AudioContext on explicit opt-in and auto-silences cleanly on pause/dispose", () => {
    const suspendSpy = vi.fn().mockResolvedValue(undefined);
    const resumeSpy = vi.fn().mockResolvedValue(undefined);
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    let ctorCalls = 0;

    const makeParam = () => ({
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
    });

    class MockAudioContext {
      public state: AudioContextState = "running";
      public currentTime = 0.5;
      public sampleRate = 24000;
      public destination = {};
      public constructor() {
        ctorCalls += 1;
      }
      public createGain() {
        return { gain: makeParam(), connect: vi.fn() };
      }
      public createOscillator() {
        return { type: "sine", frequency: makeParam(), connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
      }
      public createBiquadFilter() {
        return { type: "lowpass", frequency: makeParam(), Q: makeParam(), connect: vi.fn() };
      }
      public createDelay() {
        return { delayTime: makeParam(), connect: vi.fn() };
      }
      public createBuffer(_ch: number, len: number) {
        const arr = new Float32Array(len);
        return { getChannelData: () => arr };
      }
      public createBufferSource() {
        return { buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
      }
      public suspend = suspendSpy;
      public resume = resumeSpy;
      public close = closeSpy;
    }

    const engine = new SonarAudioFoleyEngine(MockAudioContext as unknown as new () => AudioContext);
    expect(ctorCalls).toBe(0);
    expect(engine.isSupported()).toBe(true);
    expect(engine.isEnabled()).toBe(false);

    // Explicit opt-in initializes graph and starts cleanly
    expect(engine.setEnabled(true)).toBe(true);
    expect(ctorCalls).toBe(1);
    expect(engine.isEnabled()).toBe(true);
    expect(engine.isAudible()).toBe(true);

    // Muting suspends cleanly without destroying context
    expect(engine.setEnabled(false)).toBe(false);
    expect(engine.isAudible()).toBe(false);
    expect(suspendSpy).toHaveBeenCalled();

    // Dispose closes AudioContext cleanly
    engine.dispose();
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(engine.setEnabled(true)).toBe(false);
  });
});
