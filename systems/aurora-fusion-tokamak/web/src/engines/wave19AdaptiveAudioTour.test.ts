import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  detectRenderTier,
  getAdaptiveRenderBudget,
} from "../graphics/studioStageRuntime";
import {
  MAX_TOUR_DT_SEC,
  TOKAMAK_TOUR_STOPS,
  TokamakGuidedTourController,
  clampTourDt,
  smoothstep01,
  type TokamakTourStopId,
} from "./tokamakGuidedTour";
import {
  TokamakAudioFoley,
  computeTokamakSoundscape,
  type AudioContextLike,
  type TokamakAudioTelemetry,
} from "./tokamakAudioFoley";
import { TRANSLATIONS } from "../i18n/translations";

const WEB_ROOT = resolve(__dirname, "../..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");

function makeMockAudioContext(): {
  ctx: AudioContextLike;
  suspendSpy: ReturnType<typeof vi.fn>;
  resumeSpy: ReturnType<typeof vi.fn>;
  closeSpy: ReturnType<typeof vi.fn>;
  setTargetSpy: ReturnType<typeof vi.fn>;
} {
  let state: AudioContextState = "running";
  const setTargetSpy = vi.fn();
  const makeParam = (init = 0) => ({
    value: init,
    setTargetAtTime: setTargetSpy,
  });
  const makeNode = () => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
  });
  const suspendSpy = vi.fn(async () => {
    state = "suspended";
  });
  const resumeSpy = vi.fn(async () => {
    state = "running";
  });
  const closeSpy = vi.fn(async () => {
    state = "closed";
  });

  const ctx: AudioContextLike = {
    get currentTime() {
      return 1.25;
    },
    sampleRate: 44100,
    get state() {
      return state;
    },
    destination: makeNode(),
    createGain: () => ({ ...makeNode(), gain: makeParam(1) }),
    createOscillator: () => ({
      ...makeNode(),
      type: "sine",
      frequency: makeParam(440),
      start: vi.fn(),
      stop: vi.fn(),
    }),
    createBiquadFilter: () => ({
      ...makeNode(),
      type: "lowpass",
      frequency: makeParam(350),
      Q: makeParam(1),
    }),
    createBuffer: (_channels: number, length: number) => {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
    createBufferSource: () => ({
      ...makeNode(),
      buffer: null,
      loop: false,
      start: vi.fn(),
      stop: vi.fn(),
    }),
    resume: resumeSpy,
    suspend: suspendSpy,
    close: closeSpy,
  };

  return { ctx, suspendSpy, resumeSpy, closeSpy, setTargetSpy };
}

describe("Wave 19A+C SwiftShader Adaptive Budget, Guided Tour & Procedural Audio Foley", () => {
  it("computes strict SwiftShader low-cost adaptive budget vs full-fidelity hardware GPU budget", () => {
    const sw = getAdaptiveRenderBudget("balanced-swiftshader");
    expect(sw.maxDpr).toBe(1.0);
    expect(sw.antialias).toBe(false);
    expect(sw.shadowsEnabled).toBe(false);
    expect(sw.pbrTextureSize).toBe(128);
    expect(sw.textureAnisotropy).toBe(1);
    expect(sw.lowCostShaders).toBe(true);
    expect(sw.fallbackParticleCount).toBeGreaterThanOrEqual(4096);
    expect(sw.fallbackParticleCount).toBeLessThanOrEqual(8192);
    expect(sw.minFrameIntervalMs).toBeLessThanOrEqual(60);

    const gpu = getAdaptiveRenderBudget("high-gpu");
    expect(gpu.maxDpr).toBe(2.0);
    expect(gpu.antialias).toBe(true);
    expect(gpu.shadowsEnabled).toBe(true);
    expect(gpu.shadowMapSize).toBe(2048);
    expect(gpu.pbrTextureSize).toBe(256);
    expect(gpu.textureAnisotropy).toBe(4);
    expect(gpu.lowCostShaders).toBe(false);
    expect(gpu.minFrameIntervalMs).toBe(0);

    // Null GL gracefully maps to balanced-swiftshader
    const nullTier = detectRenderTier(null);
    expect(nullTier.tier).toBe("balanced-swiftshader");
  });

  it("defines all 4 Guided Cinematic Tour stops inside safe bioshield pit clearance with EN/VI labels", () => {
    const expectedIds: TokamakTourStopId[] = [
      "cryostat",
      "physicist",
      "nbi_injectors",
      "plasma_core",
    ];
    expect(TOKAMAK_TOUR_STOPS.map((s) => s.id)).toEqual(expectedIds);

    for (const stop of TOKAMAK_TOUR_STOPS) {
      const radialDist = Math.hypot(stop.pos[0], stop.pos[2]);
      // Outside 5.95m cryostat exterior & cleanly inside 15.4m concrete bioshield wall
      expect(radialDist).toBeGreaterThan(6.5);
      expect(radialDist).toBeLessThan(15.2);
      expect(TRANSLATIONS.en.stageTools.tourStops[stop.id].length).toBeGreaterThan(3);
      expect(TRANSLATIONS.vi.stageTools.tourStops[stop.id].length).toBeGreaterThan(3);
    }

    expect(clampTourDt(-5)).toBe(0);
    expect(clampTourDt(Number.NaN)).toBe(0);
    expect(clampTourDt(1.0)).toBe(MAX_TOUR_DT_SEC);
    expect(smoothstep01(-1)).toBe(0);
    expect(smoothstep01(0.5)).toBeCloseTo(0.5, 5);
    expect(smoothstep01(2)).toBe(1);
  });

  it("steps Guided Cinematic Tour smoothly across all 4 landmarks and respects reduced-motion", () => {
    const visited: TokamakTourStopId[] = [];
    const tour = new TokamakGuidedTourController({
      enabled: false,
      onStopChange: (id) => visited.push(id),
    });

    // Disabled tour is a clean no-op
    tour.step(0.05, false);
    expect(visited).toEqual([]);

    tour.setEnabled(true, {
      posX: 11.4,
      posY: 5.0,
      posZ: 8.6,
      lookX: 0.35,
      lookY: -0.45,
      lookZ: 0.25,
    });
    expect(tour.isEnabled).toBe(true);

    // Advance 28 seconds in 0.05s steps (560 steps) -> cycles all 4 stops and wraps back to cryostat
    for (let i = 0; i < 560; i++) {
      const pose = tour.step(0.05, false);
      expect(Number.isFinite(pose.posX)).toBe(true);
      expect(Number.isFinite(pose.posY)).toBe(true);
      expect(Number.isFinite(pose.posZ)).toBe(true);
    }

    expect(visited).toEqual([
      "cryostat",
      "physicist",
      "nbi_injectors",
      "plasma_core",
      "cryostat",
    ]);

    // Reduced motion holds exact landmark position during dwell (zero oscillatory drift)
    const rmTour = new TokamakGuidedTourController({ enabled: true, initialStop: "physicist" });
    for (let i = 0; i < 60; i++) {
      rmTour.step(0.05, true);
    }
    const p1 = { ...rmTour.getPose() };
    rmTour.step(0.05, true);
    const p2 = rmTour.getPose();
    expect(p1.posX).toBeCloseTo(p2.posX, 5);
    expect(p1.posY).toBeCloseTo(p2.posY, 5);
    expect(p1.posZ).toBeCloseTo(p2.posZ, 5);
  });

  it("modulates procedural fusion soundscape accurately with B_T, NBI heating, and Q>10 ignition", () => {
    const baseTelemetry: TokamakAudioTelemetry = {
      toroidalFieldT: 5.3,
      auxHeatingMw: 42,
      energyGainQ: 4.5,
      nbiBeamPower: 0.1,
      elmAlertLevel: 0.05,
      ignitionCrownGlow: 0.0,
      quenchLevel: 0.0,
      activePhase: "coil_charge",
      isPlaying: true,
    };

    const lowBt = computeTokamakSoundscape(baseTelemetry);
    const highBt = computeTokamakSoundscape({
      ...baseTelemetry,
      toroidalFieldT: 12.2,
    });
    expect(highBt.droneFundamentalHz).toBeGreaterThan(lowBt.droneFundamentalHz + 25);
    expect(highBt.droneHarmonicHz).toBeCloseTo(highBt.droneFundamentalHz * 1.5, 4);

    const nbiSurge = computeTokamakSoundscape({
      ...baseTelemetry,
      auxHeatingMw: 100,
      nbiBeamPower: 1.0,
      activePhase: "nbi_heating",
    });
    expect(nbiSurge.nbiNoiseGain).toBeGreaterThan(lowBt.nbiNoiseGain * 2);
    expect(nbiSurge.nbiToneGain).toBeGreaterThan(lowBt.nbiToneGain * 3);

    const ignitionQ10 = computeTokamakSoundscape({
      ...baseTelemetry,
      energyGainQ: 14.2,
      ignitionCrownGlow: 1.0,
      activePhase: "ignition_q10",
    });
    expect(ignitionQ10.ignitionChordGain).toBeGreaterThan(0.03);
    expect(lowBt.ignitionChordGain).toBe(0);

    const paused = computeTokamakSoundscape({ ...ignitionQ10, isPlaying: false });
    expect(paused.masterGain).toBe(0);
    expect(paused.droneGain).toBe(0);
    expect(paused.ignitionChordGain).toBe(0);
  });

  it("defaults procedural audio to muted, falls back cleanly without Web Audio, and auto-silences on pause", () => {
    // 1. Graceful fallback when AudioContext is unavailable
    const fallbackFoley = new TokamakAudioFoley({ createContext: () => null });
    expect(fallbackFoley.isEnabled).toBe(false);
    expect(fallbackFoley.status).toBe("muted");
    expect(fallbackFoley.setEnabled(true)).toBe(false);
    expect(fallbackFoley.status).toBe("unavailable");
    fallbackFoley.dispose();

    // 2. Active opt-in lifecycle with mock AudioContext
    const mock = makeMockAudioContext();
    const createSpy = vi.fn(() => mock.ctx);
    const foley = new TokamakAudioFoley({ createContext: createSpy });

    // Muted by default -> AudioContext is NOT constructed before user opt-in!
    expect(foley.isEnabled).toBe(false);
    expect(createSpy).not.toHaveBeenCalled();

    expect(foley.setEnabled(true)).toBe(true);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(foley.status).toBe("active");

    foley.update({
      toroidalFieldT: 6.2,
      auxHeatingMw: 78,
      energyGainQ: 11.4,
      nbiBeamPower: 0.9,
      elmAlertLevel: 0.1,
      ignitionCrownGlow: 0.8,
      quenchLevel: 0,
      activePhase: "ignition_q10",
      isPlaying: true,
    });
    expect(mock.setTargetSpy).toHaveBeenCalled();

    // Auto-silence when Docs modal opens / external pause
    foley.setExternalPaused(true);
    expect(foley.status).toBe("suspended");
    expect(mock.suspendSpy).toHaveBeenCalled();

    foley.setExternalPaused(false);
    expect(foley.status).toBe("active");
    expect(mock.resumeSpy).toHaveBeenCalled();

    foley.dispose();
    expect(mock.closeSpy).toHaveBeenCalledTimes(1);
    foley.dispose(); // Idempotent
    expect(mock.closeSpy).toHaveBeenCalledTimes(1);
  });

  it("verifies React 19 concurrent slider transitions, SW shader tiers, zero emojis, and zero SAST", () => {
    const appSrc = readWeb("src/App.tsx");
    const shadersSrc = readWeb("src/graphics/tokamakShaders.ts");
    const audioSrc = readWeb("src/engines/tokamakAudioFoley.ts");
    const tourSrc = readWeb("src/engines/tokamakGuidedTour.ts");
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(appSrc).toContain("useDeferredValue");
    expect(appSrc).toContain("startTransition");
    expect(shadersSrc.match(/SW_FAST_TIER/g)?.length ?? 0).toBeGreaterThanOrEqual(6);

    for (const blob of [audioSrc, tourSrc]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain("dangerouslySetInnerHTML");
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });
});
