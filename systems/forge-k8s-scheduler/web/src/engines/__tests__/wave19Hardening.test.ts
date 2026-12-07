import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  type AudioBufferLike,
  type AudioBufferSourceNodeLike,
  type AudioContextLike,
  type AudioParamLike,
  type BiquadFilterNodeLike,
  ClusterAudioFoleyEngine,
  type GainNodeLike,
  type OscillatorNodeLike,
} from "../clusterAudioFoley";
import {
  GUIDED_TOUR_STOPS,
  type MutableVec3Tuple,
  cancelGuidedTour,
  cartesianToSphericalOffset,
  createGuidedTourState,
  evaluateGuidedTourPose,
  jumpGuidedTourToStop,
  smootherstepC2,
  sphericalOffsetToCartesian,
  startGuidedTour,
  stepGuidedTour,
  wrapDeltaAngle,
} from "../clusterGuidedTour";
import { detectRenderTier } from "../../graphics/clientPerfTelemetryGuard";
import { TRANSLATIONS } from "../../i18n/translations";

const WEB_ROOT = resolve(__dirname, "../../..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");

function createMockGl(rendererStr: string, vendorStr = "MockVendor"): WebGLRenderingContext {
  const debugExt = {
    UNMASKED_RENDERER_WEBGL: 0x9246,
    UNMASKED_VENDOR_WEBGL: 0x9245,
  };
  return {
    RENDERER: 0x1f01,
    VENDOR: 0x1f00,
    getExtension: (name: string) =>
      name === "WEBGL_debug_renderer_info" ? debugExt : null,
    getParameter: (param: number) => {
      if (param === debugExt.UNMASKED_RENDERER_WEBGL || param === 0x1f01) {
        return rendererStr;
      }
      if (param === debugExt.UNMASKED_VENDOR_WEBGL || param === 0x1f00) {
        return vendorStr;
      }
      return "unknown";
    },
  } as unknown as WebGLRenderingContext;
}

function createMockAudioContext() {
  let state: "running" | "suspended" | "closed" = "running";
  let currentTime = 1.0;
  const createdOscillators: OscillatorNodeLike[] = [];
  const createdBufferSources: AudioBufferSourceNodeLike[] = [];
  const resumeSpy = vi.fn(() => {
    state = "running";
    return Promise.resolve();
  });
  const suspendSpy = vi.fn(() => {
    state = "suspended";
    return Promise.resolve();
  });
  const closeSpy = vi.fn(() => {
    state = "closed";
    return Promise.resolve();
  });

  const makeParam = (initial = 0): AudioParamLike => ({
    value: initial,
    setValueAtTime: vi.fn((v: number) => {
      void v;
    }),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });

  const ctx: AudioContextLike = {
    get currentTime() {
      return currentTime;
    },
    sampleRate: 44100,
    get state() {
      return state;
    },
    destination: {
      connect: vi.fn(),
      disconnect: vi.fn(),
    },
    createGain: (): GainNodeLike => ({
      gain: makeParam(1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    }),
    createBiquadFilter: (): BiquadFilterNodeLike => ({
      type: "lowpass",
      frequency: makeParam(350),
      Q: makeParam(1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    }),
    createOscillator: (): OscillatorNodeLike => {
      const osc: OscillatorNodeLike = {
        type: "sine",
        frequency: makeParam(440),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      createdOscillators.push(osc);
      return osc;
    },
    createBuffer: (_channels: number, length: number): AudioBufferLike => {
      const buf = new Float32Array(length);
      return { getChannelData: () => buf };
    },
    createBufferSource: (): AudioBufferSourceNodeLike => {
      const src: AudioBufferSourceNodeLike = {
        buffer: null,
        loop: false,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      createdBufferSources.push(src);
      return src;
    },
    resume: resumeSpy,
    suspend: suspendSpy,
    close: closeSpy,
  };

  return {
    ctx,
    advanceTime: (sec: number) => {
      currentTime += sec;
    },
    createdOscillators,
    createdBufferSources,
    resumeSpy,
    suspendSpy,
    closeSpy,
  };
}

describe("Wave 19E Zero-Lag Hardening, Guided Camera Tour & Procedural Web Audio Foley", () => {
  it("enforces lean T=0 modulePreload exclusions, preload-helper pinning, and lazy postprocessing split", () => {
    const viteCfg = readWeb("vite.config.ts");
    expect(viteCfg).toContain("modulePreload");
    expect(viteCfg).toContain("resolveDependencies");
    expect(viteCfg).toContain('!dep.includes("ProjectDocsDrawer")');
    expect(viteCfg).toContain('!dep.includes("workbench-deep")');
    expect(viteCfg).toContain('!dep.includes("postprocessing")');
    expect(viteCfg).toContain('!dep.includes("three-postprocessing")');
    expect(viteCfg).toContain('norm.includes("vite/preload-helper")');
    expect(viteCfg).toContain('"three-postprocessing"');
    expect(viteCfg).toContain('"k8s-core"');
    // Pure TS engines must live in lightweight k8s-core, never trapped inside WebGL k8s-stage
    const stageIdx = viteCfg.indexOf('return "k8s-stage"');
    const coreIdx = viteCfg.indexOf('return "k8s-core"');
    expect(coreIdx).toBeGreaterThan(-1);
    expect(stageIdx).toBeGreaterThan(coreIdx);
  });

  it("clamps shadow maps <= 1024 on discrete GPU, 512 BasicShadowMap on SwiftShader, and gates lazy bloom", () => {
    const swNull = detectRenderTier(null);
    expect(swNull.tier).toBe("balanced-swiftshader");
    expect(swNull.shadowMapSize).toBe(512);
    expect(swNull.shadowMapType).toBe("basic");
    expect(swNull.allowPostProcessing).toBe(false);
    expect(swNull.shadowAutoUpdate).toBe(false);

    const swGl = detectRenderTier(createMockGl("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))"));
    expect(swGl.tier).toBe("balanced-swiftshader");
    expect(swGl.shadowMapSize).toBe(512);
    expect(swGl.shadowMapType).toBe("basic");
    expect(swGl.allowPostProcessing).toBe(false);

    const igpu = detectRenderTier(createMockGl("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)"));
    expect(igpu.tier).toBe("high-gpu");
    expect(igpu.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(igpu.allowPostProcessing).toBe(false);

    const dgpu = detectRenderTier(createMockGl("ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Direct3D11)"));
    expect(dgpu.tier).toBe("high-gpu");
    expect(dgpu.shadowMapSize).toBe(1024);
    expect(dgpu.shadowMapType).toBe("pcf-soft");
    expect(dgpu.allowPostProcessing).toBe(true);

    const sceneSrc = readWeb("src/components/ClusterScene3D.tsx");
    expect(sceneSrc).toContain("THREE.BasicShadowMap");
    expect(sceneSrc).toContain("Math.min(1024, tierProfile.shadowMapSize)");
    expect(sceneSrc).toContain('import("three/examples/jsm/postprocessing/EffectComposer.js")');
    expect(sceneSrc).toContain('import("three/examples/jsm/postprocessing/UnrealBloomPass.js")');
    expect(sceneSrc).toContain('import("three/examples/jsm/postprocessing/OutputPass.js")');
    expect(sceneSrc).not.toMatch(/^import\s+.*EffectComposer/m);
    expect(sceneSrc).not.toMatch(/^import\s+.*UnrealBloomPass/m);
    expect(sceneSrc).not.toContain("PointLight");
    expect(sceneSrc).not.toContain("2048");
  });

  it("wraps non-urgent React scheduler/workbench computations in useDeferredValue + startTransition", () => {
    const appSrc = readWeb("src/App.tsx");
    const wbSrc = readWeb("src/components/WorkbenchDeep.tsx");

    expect(appSrc).toContain("useDeferredValue");
    expect(appSrc).toContain("startTransition");
    expect(wbSrc).toContain("useDeferredValue");
    expect(wbSrc).toContain("startTransition");
  });

  it("verifies C2 smoothstep math, spherical shortest-arc interpolation, and 4-stop Guided Tour lifecycle", () => {
    expect(GUIDED_TOUR_STOPS).toHaveLength(4);
    expect(GUIDED_TOUR_STOPS.map((s) => s.id)).toEqual([
      "sre-console",
      "pod-crane",
      "worker-evict",
      "hall-overview",
    ]);

    // C2 boundary conditions + zero endpoint velocity/acceleration
    expect(smootherstepC2(-0.5)).toBe(0);
    expect(smootherstepC2(0)).toBe(0);
    expect(smootherstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smootherstepC2(1)).toBe(1);
    expect(smootherstepC2(1.5)).toBe(1);
    const eps = 1e-3;
    const d0 = (smootherstepC2(eps) - smootherstepC2(0)) / eps;
    const d1 = (smootherstepC2(1) - smootherstepC2(1 - eps)) / eps;
    expect(Math.abs(d0)).toBeLessThan(1e-4);
    expect(Math.abs(d1)).toBeLessThan(1e-4);

    // Shortest azimuthal angle wrap
    expect(wrapDeltaAngle(Math.PI * 1.5)).toBeCloseTo(-Math.PI * 0.5, 6);
    expect(wrapDeltaAngle(-Math.PI * 1.5)).toBeCloseTo(Math.PI * 0.5, 6);

    // Spherical offset roundtrip
    const posOut: MutableVec3Tuple = [0, 0, 0];
    const targetOut: MutableVec3Tuple = [0, 0, 0];
    const sph = cartesianToSphericalOffset([2.65, 2.58, 8.25], [3.35, 1.62, 1.95]);
    sphericalOffsetToCartesian(sph, [3.35, 1.62, 1.95], posOut);
    expect(posOut[0]).toBeCloseTo(2.65, 4);
    expect(posOut[1]).toBeCloseTo(2.58, 4);
    expect(posOut[2]).toBeCloseTo(8.25, 4);

    // Start tour -> glide -> dwell -> auto-advance across all 4 stops & wrap
    const idle = createGuidedTourState();
    expect(idle.active).toBe(false);

    let state = startGuidedTour([0, 4.72, 14.15], [0, 2.28, -0.1], 0);
    expect(state.active).toBe(true);
    expect(state.stage).toBe("gliding");
    expect(state.stopIndex).toBe(0);

    const visitedStops = new Set<number>([state.stopIndex]);
    for (let i = 0; i < 600; i++) {
      const res = stepGuidedTour(state, 0.05, true);
      state = res.state;
      visitedStops.add(state.stopIndex);
      evaluateGuidedTourPose(state, posOut, targetOut, false);
      expect(posOut.every(Number.isFinite)).toBe(true);
      expect(targetOut.every(Number.isFinite)).toBe(true);
    }
    expect(Array.from(visitedStops).sort()).toEqual([0, 1, 2, 3]);

    // Jump & graceful cancel
    const jumped = jumpGuidedTourToStop(state, posOut, targetOut, 2);
    expect(jumped.stopIndex).toBe(2);
    expect(jumped.stage).toBe("gliding");

    const canceled = cancelGuidedTour(jumped);
    expect(canceled.active).toBe(false);
    expect(canceled.stage).toBe("idle");
  });

  it("keeps Web Audio K8s foley strictly opt-in (0 AudioContext until click), auto-silences on pause/docs, and falls back safely", () => {
    const mock = createMockAudioContext();
    const factory = vi.fn(() => mock.ctx);
    const engine = new ClusterAudioFoleyEngine({ createContext: factory });

    // Muted by default: ZERO AudioContext created
    expect(engine.getSnapshot().enabled).toBe(false);
    expect(engine.getSnapshot().contextCreated).toBe(false);
    expect(factory).toHaveBeenCalledTimes(0);

    // Calling cues while disabled must remain a silent no-op with 0 context creation
    engine.updateCraneMotion(1.2, 0.8, true);
    engine.playMagneticLockClick("grab");
    engine.playPhaseCue("evict");
    engine.playTourStopCue(1);
    expect(factory).toHaveBeenCalledTimes(0);

    // Explicit opt-in click creates context ONCE and starts HVAC + crane servo graph
    expect(engine.setEnabled(true)).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(engine.getSnapshot().contextCreated).toBe(true);
    expect(engine.getSnapshot().silenced).toBe(false);
    expect(mock.createdBufferSources.length).toBeGreaterThanOrEqual(1);
    expect(mock.createdOscillators.length).toBeGreaterThanOrEqual(4);

    // Phase cues + magnetic lock clicks synthesize cleanly
    const oscBefore = mock.createdOscillators.length;
    engine.playPhaseCue("intake");
    engine.playPhaseCue("binpack");
    engine.playPhaseCue("evict");
    engine.playPhaseCue("optimal");
    engine.playTourStopCue(2);
    engine.playMagneticLockClick("grab");
    mock.advanceTime(0.3);
    engine.playMagneticLockClick("seat");
    engine.updateCraneMotion(1.4, 0.9, true);
    expect(mock.createdOscillators.length).toBeGreaterThan(oscBefore + 10);

    // Auto-silence stack: docs-open + bg-webgl + tab-hidden
    engine.setSilenceReason("docs-open", true);
    expect(engine.getSnapshot().silenced).toBe(true);
    expect(mock.suspendSpy).toHaveBeenCalled();

    engine.setSilenceReason("bg-webgl", true);
    engine.setSilenceReason("docs-open", false);
    // Still silenced while bg-webgl pause holds
    expect(engine.getSnapshot().silenced).toBe(true);

    engine.setSilenceReason("bg-webgl", false);
    expect(engine.getSnapshot().silenced).toBe(false);
    expect(mock.resumeSpy).toHaveBeenCalled();

    // Dispose tears down cleanly and rejects subsequent enables
    engine.dispose();
    expect(mock.closeSpy).toHaveBeenCalledTimes(1);
    expect(engine.getSnapshot().disposed).toBe(true);
    expect(engine.setEnabled(true)).toBe(false);

    // Absent AudioContext safe no-op fallback
    const unsupported = new ClusterAudioFoleyEngine({ createContext: () => null });
    expect(unsupported.setEnabled(true)).toBe(false);
    expect(unsupported.getSnapshot().supported).toBe(false);
    expect(() => {
      unsupported.updateCraneMotion(1, 1, true);
      unsupported.playMagneticLockClick("seat");
      unsupported.playPhaseCue("optimal");
      unsupported.dispose();
    }).not.toThrow();

    // Throwing AudioContext constructor safe fallback
    const throwingEngine = new ClusterAudioFoleyEngine({
      createContext: () => {
        throw new Error("AudioContext blocked");
      },
    });
    expect(throwingEngine.setEnabled(true)).toBe(false);
    expect(throwingEngine.getSnapshot().supported).toBe(false);
  });

  it("maintains zero external audio URLs, zero backdrop-filter, zero UI emojis, and complete EN/VI tour & sound strings", () => {
    const audioSrc = readWeb("src/engines/clusterAudioFoley.ts");
    const tourSrc = readWeb("src/engines/clusterGuidedTour.ts");
    const css = readWeb("src/styles.css");
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const blob of [audioSrc, tourSrc, css, JSON.stringify(TRANSLATIONS)]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain("backdrop-filter");
      expect(blob).not.toContain("backdrop-blur");
    }
    expect(audioSrc).not.toMatch(/https?:\/\/|\.(mp3|wav|ogg|m4a)/i);

    expect(TRANSLATIONS.en.controls.tourBtn).toBe("Tour");
    expect(TRANSLATIONS.en.controls.soundOffBtn).toBe("Sound: OFF");
    expect(TRANSLATIONS.en.controls.soundOnBtn).toBe("Sound: ON");
    expect(TRANSLATIONS.vi.controls.soundOffBtn).toBe("Âm Thanh: TẮT");
    expect(TRANSLATIONS.vi.controls.soundOnBtn).toBe("Âm Thanh: BẬT");
    expect(Object.keys(TRANSLATIONS.en.tour.stops)).toEqual(
      GUIDED_TOUR_STOPS.map((s) => s.id)
    );
    expect(Object.keys(TRANSLATIONS.vi.tour.stops)).toEqual(
      GUIDED_TOUR_STOPS.map((s) => s.id)
    );
  });
});
