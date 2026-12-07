import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import {
  CitadelAudioFoley,
  type AudioContextLike,
  type AudioNodeLike,
  type AudioParamLike,
  type BiquadFilterNodeLike,
  type GainNodeLike,
  type OscillatorNodeLike,
} from "../citadelAudioFoley";
import {
  CITADEL_TOUR_STOPS,
  CitadelGuidedTour,
  cartesianOffsetToSpherical,
  shortestAngleDelta,
  smootherstepC2,
  sphericalOffsetToCartesian,
  type SphericalOffset,
} from "../citadelGuidedTour";
import {
  detectRenderTier,
  isIntegratedGpuRenderer,
  loadLazyDiscreteBloom,
  shouldEnableLazyBloom,
} from "../../graphics";
import { TRANSLATIONS } from "../../i18n/translations";
import { computeCitadelColonnadeCutaway } from "../../components/CitadelStage3D";

const WEB_ROOT = resolve(__dirname, "../../..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");

function createMockWebGLContext(rendererStr: string, vendorStr = "MockVendor"): WebGL2RenderingContext {
  const ext = {
    UNMASKED_RENDERER_WEBGL: 0x9246,
    UNMASKED_VENDOR_WEBGL: 0x9245,
  };
  return {
    RENDERER: 0x1f01,
    VENDOR: 0x1f00,
    getExtension: (name: string) => (name === "WEBGL_debug_renderer_info" ? ext : null),
    getParameter: (pname: number) => {
      if (pname === ext.UNMASKED_RENDERER_WEBGL || pname === 0x1f01) return rendererStr;
      if (pname === ext.UNMASKED_VENDOR_WEBGL || pname === 0x1f00) return vendorStr;
      return "";
    },
  } as unknown as WebGL2RenderingContext;
}

function createFakeAudioContext() {
  let state: AudioContextState = "running";
  let oscCount = 0;
  let filterCount = 0;
  let gainCount = 0;

  const makeParam = (initial = 0): AudioParamLike => ({
    value: initial,
    setValueAtTime: vi.fn(function (this: AudioParamLike, v: number) {
      this.value = v;
    }),
    linearRampToValueAtTime: vi.fn(function (this: AudioParamLike, v: number) {
      this.value = v;
    }),
    exponentialRampToValueAtTime: vi.fn(function (this: AudioParamLike, v: number) {
      this.value = v;
    }),
    cancelScheduledValues: vi.fn(),
  });

  const makeNode = (): AudioNodeLike => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
  });

  const resume = vi.fn(async () => {
    state = "running";
  });
  const suspend = vi.fn(async () => {
    state = "suspended";
  });
  const close = vi.fn(async () => {
    state = "closed";
  });

  const ctx: AudioContextLike = {
    get state() {
      return state;
    },
    currentTime: 1.0,
    destination: makeNode(),
    createGain: (): GainNodeLike => {
      gainCount += 1;
      return {
        ...makeNode(),
        gain: makeParam(1),
      };
    },
    createOscillator: (): OscillatorNodeLike => {
      oscCount += 1;
      return {
        ...makeNode(),
        type: "sine",
        frequency: makeParam(440),
        start: vi.fn(),
        stop: vi.fn(),
      };
    },
    createBiquadFilter: (): BiquadFilterNodeLike => {
      filterCount += 1;
      return {
        ...makeNode(),
        type: "lowpass",
        frequency: makeParam(1000),
        Q: makeParam(1),
      };
    },
    resume,
    suspend,
    close,
  };

  return {
    ctx,
    resume,
    suspend,
    close,
    getCounts: () => ({ oscCount, filterCount, gainCount }),
  };
}

describe("Wave 19E Zero-Lag Hardening, Audio Foley & Guided Tour (aegis-zero-trust-iam)", () => {
  it("enforces Vite modulePreload.resolveDependencies & lightweight preload-helper placement", () => {
    const viteCfg = readWeb("vite.config.ts");
    expect(viteCfg).toContain("resolveDependencies");
    expect(viteCfg).toContain("project-docs");
    expect(viteCfg).toContain("ProjectDocsDrawer");
    expect(viteCfg).toContain("workbench-deep");
    expect(viteCfg).toContain("postprocessing");
    expect(viteCfg).toContain("three-postprocessing");
    expect(viteCfg).toContain("vite/preload-helper");
    expect(viteCfg).not.toMatch(/modulePreload\s*:\s*false/);
  });

  it("clamps shadow maps <= 1024 on GPU and 512 BasicShadowMap on SwiftShader, bypassing bloom on SW/iGPU", async () => {
    const swGl = createMockWebGLContext("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))");
    const swProfile = detectRenderTier(swGl);
    expect(swProfile.tier).toBe("balanced-swiftshader");
    expect(swProfile.shadowMapSize).toBe(512);
    expect(swProfile.shadowMapType).toBe(THREE.BasicShadowMap);
    expect(swProfile.enableBloom).toBe(false);
    expect(swProfile.shadowAutoUpdate).toBe(false);
    expect(shouldEnableLazyBloom(swProfile)).toBe(false);

    const nullProfile = detectRenderTier(null);
    expect(nullProfile.tier).toBe("balanced-swiftshader");
    expect(nullProfile.shadowMapSize).toBe(512);
    expect(shouldEnableLazyBloom(nullProfile)).toBe(false);

    const intelGl = createMockWebGLContext("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)");
    const intelProfile = detectRenderTier(intelGl);
    expect(intelProfile.tier).toBe("high-gpu");
    expect(intelProfile.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(isIntegratedGpuRenderer(intelProfile.rendererString)).toBe(true);
    expect(intelProfile.enableBloom).toBe(false);
    expect(shouldEnableLazyBloom(intelProfile)).toBe(false);

    const rtxGl = createMockWebGLContext("ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)");
    const rtxProfile = detectRenderTier(rtxGl);
    expect(rtxProfile.tier).toBe("high-gpu");
    expect(rtxProfile.shadowMapSize).toBe(1024);
    expect(rtxProfile.shadowMapType).toBe(THREE.PCFSoftShadowMap);
    expect(rtxProfile.enableBloom).toBe(true);
    expect(shouldEnableLazyBloom(rtxProfile)).toBe(true);

    // Confirm lazy bloom returns null cleanly on SwiftShader & integrated GPU without touching Three composer
    const bypassedSw = await loadLazyDiscreteBloom({
      renderer: {} as THREE.WebGLRenderer,
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera(),
      tierProfile: swProfile,
      width: 800,
      height: 600,
      dpr: 1,
    });
    expect(bypassedSw).toBeNull();

    const bypassedIntel = await loadLazyDiscreteBloom({
      renderer: {} as THREE.WebGLRenderer,
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera(),
      tierProfile: intelProfile,
      width: 800,
      height: 600,
      dpr: 1,
    });
    expect(bypassedIntel).toBeNull();

    // Source audit: zero 2048 shadow maps, zero static postprocessing imports, zero PointLights, zero emojis
    const runtimeSrc = readWeb("src/graphics/studioStageRuntime.ts");
    const stageSrc = readWeb("src/components/CitadelStage3D.tsx");
    const bloomSrc = readWeb("src/graphics/lazyDiscreteBloom.ts");
    const foleySrc = readWeb("src/engines/citadelAudioFoley.ts");
    const tourSrc = readWeb("src/engines/citadelGuidedTour.ts");
    const cssSrc = readWeb("src/styles.css");
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(runtimeSrc).not.toContain("2048");
    expect(stageSrc).not.toContain("2048");
    expect(runtimeSrc).toContain("THREE.BasicShadowMap");
    expect(bloomSrc).not.toMatch(/^\s*import\s+.*(?:EffectComposer|UnrealBloomPass|OutputPass)/m);
    expect(bloomSrc).toContain('import("three/examples/jsm/postprocessing/EffectComposer.js")');
    expect(cssSrc).not.toMatch(/backdrop-filter\s*:/i);

    for (const blob of [runtimeSrc, stageSrc, bloomSrc, foleySrc, tourSrc, cssSrc]) {
      expect(blob).not.toMatch(/new\s+THREE\.PointLight\b/);
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toMatch(/https?:\/\/.*\.(mp3|wav|ogg|m4a)/i);
    }
  });

  it("wraps non-urgent React mTLS/SPIFFE/OPA/ReBAC/export updates in useDeferredValue & startTransition", () => {
    const appSrc = readWeb("src/App.tsx");
    const wbSrc = readWeb("src/components/WorkbenchDeep.tsx");
    const rebacSrc = readWeb("src/components/ZanzibarRebacTab.tsx");
    const exportSrc = readWeb("src/components/PolicyExportTab.tsx");

    for (const src of [appSrc, wbSrc, rebacSrc, exportSrc]) {
      expect(src).toContain("useDeferredValue");
      expect(src).toContain("startTransition");
    }

    // Bilingual EN/VI parity for Tour Stop 01 (Twin Hex-Laser Turrets) & Sound controls
    expect(TRANSLATIONS.en.scene.tourBtn).toBe("Tour");
    expect(TRANSLATIONS.en.scene.tourStop01).toContain("Twin Hex-Laser Turrets");
    expect(TRANSLATIONS.vi.scene.tourStop01).toContain("Tháp Laser Lục Giác");
    expect(TRANSLATIONS.en.scene.soundOff).toBe("Sound: OFF");
    expect(TRANSLATIONS.en.scene.soundOn).toBe("Sound: ON");
    expect(TRANSLATIONS.vi.scene.soundOff).toBe("Âm Thanh: TẮT");
    expect(TRANSLATIONS.vi.scene.soundOn).toBe("Âm Thanh: BẬT");
    expect(Object.keys(TRANSLATIONS.en.shortcuts).sort()).toEqual(
      Object.keys(TRANSLATIONS.vi.shortcuts).sort(),
    );
  });

  it("validates C2 smoothstep, shortestAngleDelta, spherical round-trip & 4-stop Guided Tour lifecycle", () => {
    // C2 smoothstep boundary & endpoint zero-derivative checks
    expect(smootherstepC2(-0.5)).toBe(0);
    expect(smootherstepC2(0)).toBe(0);
    expect(smootherstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smootherstepC2(1)).toBe(1);
    expect(smootherstepC2(2.0)).toBe(1);

    const eps = 1e-3;
    // First derivative near 0 and 1 is O(eps^2) -> virtually 0
    expect((smootherstepC2(eps) - smootherstepC2(0)) / eps).toBeLessThan(1e-4);
    expect((smootherstepC2(1) - smootherstepC2(1 - eps)) / eps).toBeLessThan(1e-4);

    // Shortest angle wrap across +/- PI
    expect(shortestAngleDelta(Math.PI * 0.9, -Math.PI * 0.9)).toBeCloseTo(Math.PI * 0.2, 5);
    expect(shortestAngleDelta(-Math.PI * 0.9, Math.PI * 0.9)).toBeCloseTo(-Math.PI * 0.2, 5);

    // Spherical <-> Cartesian round-trip
    const sph: SphericalOffset = { radius: 0, phi: 0, theta: 0 };
    const target = { x: 2.95, y: 1.55, z: 8.95 };
    const pos = { x: 1.95, y: 3.15, z: 14.35 };
    cartesianOffsetToSpherical(pos.x - target.x, pos.y - target.y, pos.z - target.z, sph);
    const out = { x: 0, y: 0, z: 0 };
    sphericalOffsetToCartesian(sph.radius, sph.phi, sph.theta, target, out);
    expect(out.x).toBeCloseTo(pos.x, 5);
    expect(out.y).toBeCloseTo(pos.y, 5);
    expect(out.z).toBeCloseTo(pos.z, 5);

    // 4 bespoke stops synced 1:1 with the 4 Citadel choreography phases
    expect(CITADEL_TOUR_STOPS).toHaveLength(4);
    expect(CITADEL_TOUR_STOPS.map((s) => s.phase)).toEqual([
      "svid-issue",
      "mtls-verify",
      "rogue-trap",
      "citadel-lock",
    ]);

    const enteredStops: string[] = [];
    const tour = new CitadelGuidedTour({
      onStopEnter: (stop) => enteredStops.push(stop.id),
    });

    const camPos = { x: 0, y: 10.2, z: 20.8 };
    const camTarget = { x: 0, y: 1.1, z: 1.8 };
    expect(tour.isActive()).toBe(false);
    expect(tour.step(0.05, camPos, camTarget)).toBe(false);

    tour.start(camPos, camTarget, 0);
    expect(tour.isActive()).toBe(true);
    expect(enteredStops).toEqual(["gatekeeper-turrets"]);

    // Glide to Stop 01 arrival
    for (let i = 0; i < 30; i += 1) {
      expect(tour.step(0.05, camPos, camTarget)).toBe(true);
    }
    expect(camTarget.x).toBeCloseTo(CITADEL_TOUR_STOPS[0].target[0], 2);
    expect(camTarget.y).toBeCloseTo(CITADEL_TOUR_STOPS[0].target[1], 2);
    expect(camTarget.z).toBeCloseTo(CITADEL_TOUR_STOPS[0].target[2], 2);

    // Advance through all 4 stops and wrap back to Stop 01
    for (let i = 0; i < 600; i += 1) {
      tour.step(0.05, camPos, camTarget);
    }
    expect(enteredStops).toContain("spiffe-vault");
    expect(enteredStops).toContain("quarantine-airlock");
    expect(enteredStops).toContain("citadel-overview");

    // Manual cancel stops tour immediately without touching camera coordinates
    tour.cancel();
    expect(tour.isActive()).toBe(false);
    const frozenX = camPos.x;
    expect(tour.step(0.05, camPos, camTarget)).toBe(false);
    expect(camPos.x).toBe(frozenX);

    // Reduced-motion snaps instantly to requested stop
    tour.goToStop(2, camPos, camTarget);
    tour.step(0.016, camPos, camTarget, true);
    expect(camPos.x).toBe(CITADEL_TOUR_STOPS[2].position[0]);
    expect(camPos.y).toBe(CITADEL_TOUR_STOPS[2].position[1]);
    expect(camPos.z).toBe(CITADEL_TOUR_STOPS[2].position[2]);
  });

  it("enforces Web Audio foley opt-in (0 AudioContext before click), phase cues, pause silence & no-op fallback", () => {
    const fake = createFakeAudioContext();
    const factory = vi.fn(() => fake.ctx);
    const onEnabled = vi.fn();

    const foley = new CitadelAudioFoley({
      audioContextFactory: factory,
      attachWindowListeners: false,
      onEnabledChange: onEnabled,
    });

    // 1. Muted by default -> ZERO AudioContext created!
    expect(foley.isEnabled()).toBe(false);
    expect(foley.hasAudioContext()).toBe(false);
    expect(foley.isSilenced()).toBe(true);
    expect(factory).not.toHaveBeenCalled();

    // Calling cues while muted creates zero oscillators and zero AudioContext
    foley.playPhaseCue("svid-issue");
    foley.playPhaseCue("rogue-trap");
    foley.playTourStopCue(1);
    expect(factory).not.toHaveBeenCalled();
    expect(fake.getCounts().oscCount).toBe(0);

    // 2. User opts in -> creates AudioContext, cleanroom hum bed + confirmation chime
    expect(foley.toggle()).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(foley.hasAudioContext()).toBe(true);
    expect(foley.isEnabled()).toBe(true);
    expect(foley.isSilenced()).toBe(false);
    expect(onEnabled).toHaveBeenLastCalledWith(true);

    const afterEnableOsc = fake.getCounts().oscCount;
    expect(afterEnableOsc).toBeGreaterThanOrEqual(5); // 3 cleanroom hum oscs + chime oscs

    // 3. All 4 phase cues synthesize distinct oscillator bursts when active
    foley.playPhaseCue("svid-issue");
    const afterSvid = fake.getCounts().oscCount;
    expect(afterSvid).toBeGreaterThan(afterEnableOsc);

    foley.playPhaseCue("mtls-verify");
    const afterMtls = fake.getCounts().oscCount;
    expect(afterMtls).toBeGreaterThan(afterSvid);

    foley.playPhaseCue("rogue-trap");
    const afterRogue = fake.getCounts().oscCount;
    expect(afterRogue).toBeGreaterThan(afterMtls);

    foley.playPhaseCue("citadel-lock");
    const afterLock = fake.getCounts().oscCount;
    expect(afterLock).toBeGreaterThan(afterRogue);

    foley.playTurretLaserLockCue();
    const afterTurret = fake.getCounts().oscCount;
    expect(afterTurret).toBeGreaterThan(afterLock);

    // 4. Auto-silences immediately when Docs drawer / external pause activates
    foley.setExternalPaused(true);
    expect(foley.isSilenced()).toBe(true);
    expect(fake.suspend).toHaveBeenCalled();

    const oscBeforePausedCue = fake.getCounts().oscCount;
    foley.playPhaseCue("rogue-trap");
    expect(fake.getCounts().oscCount).toBe(oscBeforePausedCue);

    // Resumes cleanly when external pause ends
    foley.setExternalPaused(false);
    expect(foley.isSilenced()).toBe(false);
    expect(fake.resume).toHaveBeenCalled();

    // 5. Dispose closes AudioContext and turns future calls into safe no-ops
    foley.dispose();
    expect(foley.isDisposed()).toBe(true);
    expect(foley.isEnabled()).toBe(false);
    expect(foley.isSilenced()).toBe(true);
    expect(fake.close).toHaveBeenCalledTimes(1);
    expect(foley.toggle()).toBe(false);

    // 6. Safe no-op fallback when AudioContext is absent
    const fallbackFoley = new CitadelAudioFoley({
      audioContextFactory: () => null,
      attachWindowListeners: false,
    });
    expect(fallbackFoley.toggle()).toBe(false);
    expect(fallbackFoley.hasAudioContext()).toBe(false);
    expect(() => fallbackFoley.playPhaseCue("rogue-trap")).not.toThrow();
    expect(() => fallbackFoley.dispose()).not.toThrow();
  });

  it("computes Wave 22 directional 360° Rotunda colonnade cutaway & enables pan + pinch-zoom + touch-action: none", () => {
    const hero = computeCitadelColonnadeCutaway(0, 10.2, 20.8);
    expect(hero.showWestWing).toBe(true);
    expect(hero.showNorthWing).toBe(true);
    expect(hero.showEastWing).toBe(true);
    expect(hero.showVaultDrum).toBe(true);

    const eastRear = computeCitadelColonnadeCutaway(12.5, 6.5, -2.5);
    expect(eastRear.showEastWing).toBe(false);
    expect(eastRear.showWestWing).toBe(true);

    const westRear = computeCitadelColonnadeCutaway(-12.5, 6.5, -2.5);
    expect(westRear.showWestWing).toBe(false);
    expect(westRear.showEastWing).toBe(true);

    const rear180 = computeCitadelColonnadeCutaway(0, 7.0, -16.5);
    expect(rear180.showNorthWing).toBe(false);
    expect(rear180.showWestWing).toBe(false);
    expect(rear180.showEastWing).toBe(false);
    expect(rear180.showVaultDrum).toBe(false);

    const topDown = computeCitadelColonnadeCutaway(0, 20.8, 4.1);
    expect(topDown.showWestWing).toBe(false);
    expect(topDown.showNorthWing).toBe(false);
    expect(topDown.showEastWing).toBe(false);

    const stageSrc = readWeb("src/components/CitadelStage3D.tsx");
    const cssSrc = readWeb("src/styles.css");
    expect(stageSrc).toContain("controls.enablePan = true");
    expect(stageSrc).toContain("activeTouchPointers");
    expect(stageSrc).toContain("contextmenu");
    expect(cssSrc).toContain("touch-action: none");
  });
});
