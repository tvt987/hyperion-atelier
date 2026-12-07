import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  ABYSSAL_ACTIVITY_PHASES,
  AbyssalActivityDirector,
  MAX_DIRECTOR_DT_SEC,
  clampDirectorDt,
  getNextActivityPhase,
} from "./abyssalActivityDirector";
import { TRANSLATIONS } from "../i18n/translations";

const SRC_ROOT = resolve(__dirname, "..");

describe("Wave 18 Living World Activity Director & Kinematics", () => {
  it("clamps negative, NaN, Infinity, and spike dt strictly to [0, 0.05s]", () => {
    expect(clampDirectorDt(-1.2)).toBe(0);
    expect(clampDirectorDt(0)).toBe(0);
    expect(clampDirectorDt(Number.NaN)).toBe(0);
    expect(clampDirectorDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampDirectorDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampDirectorDt(0.5)).toBe(MAX_DIRECTOR_DT_SEC);
    expect(clampDirectorDt(12.0)).toBe(0.05);
  });

  it("cycles deterministically across all 4 choreography phases when autoCycle is enabled", () => {
    const visited: string[] = [];
    const onPhaseChange = vi.fn((p: string) => visited.push(p));
    const director = new AbyssalActivityDirector({
      initialPhase: "SUB_DIVE",
      autoCycle: true,
      phaseDurationSec: 2.0,
      onPhaseChange,
    });

    expect(ABYSSAL_ACTIVITY_PHASES).toEqual([
      "SUB_DIVE",
      "MULTIBEAM_PING",
      "BIO_CONTACT",
      "SEABED_LOCK",
    ]);
    expect(getNextActivityPhase("SEABED_LOCK")).toBe("SUB_DIVE");

    // Step 4 full cycles (4 * 2.0s = 8.0s -> 160 steps @ 0.05s + small margin)
    for (let i = 0; i < 164; i++) {
      director.step(0.05, false);
    }

    expect(visited).toEqual([
      "MULTIBEAM_PING",
      "BIO_CONTACT",
      "SEABED_LOCK",
      "SUB_DIVE",
    ]);
    expect(director.getPhase()).toBe("SUB_DIVE");
    expect(onPhaseChange).toHaveBeenCalledTimes(4);
  });

  it("holds active phase indefinitely when autoCycle is disabled", () => {
    const director = new AbyssalActivityDirector({
      initialPhase: "MULTIBEAM_PING",
      autoCycle: false,
      phaseDurationSec: 2.0,
    });

    for (let i = 0; i < 120; i++) {
      director.step(0.05, false);
    }

    expect(director.getPhase()).toBe("MULTIBEAM_PING");
    expect(director.isAutoCycle()).toBe(false);
  });

  it("drives distinct submersible, multibeam ping, manta bio-contact, and emerald lock kinematics per phase", () => {
    const director = new AbyssalActivityDirector({
      initialPhase: "SUB_DIVE",
      autoCycle: false,
    });

    // Helper to settle exponential blend weights in-place
    const settle = (phase: (typeof ABYSSAL_ACTIVITY_PHASES)[number]) => {
      director.setPhase(phase, true);
      let snap = director.kinematics;
      for (let i = 0; i < 45; i++) {
        snap = director.step(0.05, false);
      }
      return { ...snap };
    };

    const dive = settle("SUB_DIVE");
    const ping = settle("MULTIBEAM_PING");
    const bio = settle("BIO_CONTACT");
    const lock = settle("SEABED_LOCK");

    // Multibeam Ping intensifies swath boost, wingman swath & ping wavefront rings
    expect(ping.swathIntensityBoost).toBeGreaterThan(dive.swathIntensityBoost);
    expect(ping.wingmanSwathOpacity).toBeGreaterThan(dive.wingmanSwathOpacity);
    expect(ping.wingmanOffsetX).toBeGreaterThan(dive.wingmanOffsetX);
    expect(ping.pingRingIntensity).toBeGreaterThan(0.9);
    expect(ping.uplinkTarget).toBe("AUV");

    // Bio Contact peaks manta & giant squid bioluminescence & activates tracking halo
    expect(bio.bioLockOpacity).toBeGreaterThan(0.8);
    expect(bio.mantaBiolumGlow).toBeGreaterThan(dive.mantaBiolumGlow);
    expect(bio.squidBiolumGlow).toBeGreaterThan(dive.squidBiolumGlow);
    expect(bio.uplinkTarget).toBe("MANTA");

    // Seabed Lock plunges benthic lander sediment corer, peaks emerald beacon lock & surges vent plume
    expect(lock.landerCorerDeploy).toBeGreaterThan(0.75);
    expect(lock.landerCorerDeploy).toBeGreaterThan(ping.landerCorerDeploy);
    expect(lock.beaconLockProgress).toBeGreaterThan(0.9);
    expect(lock.ventPlumeIntensity).toBeGreaterThan(dive.ventPlumeIntensity);
    expect(lock.uplinkTarget).toBe("BEACON");

    // Finite-number guarantee across all kinematics properties
    for (const snapshot of [dive, ping, bio, lock]) {
      for (const [key, val] of Object.entries(snapshot)) {
        if (typeof val === "number") {
          expect(Number.isFinite(val), `${key} must be finite`).toBe(true);
        }
      }
    }
  });

  it("respects reduced-motion damping and returns the same pre-allocated kinematics object", () => {
    const director = new AbyssalActivityDirector({
      initialPhase: "SUB_DIVE",
      autoCycle: false,
    });
    const refA = director.step(0.05, true);
    const refB = director.step(0.05, true);
    expect(refA).toBe(refB);
    expect(refB.landerStrobeIntensity).toBeCloseTo(0.35, 6);
    expect(refB.squidMantlePulse).toBe(0);
    expect(refB.wingmanRoll).toBe(0);
  });
});

describe("Wave 21A Context-Authentic Non-Human Actors, Zero-PointLight, Zero-Emoji & SAST Invariants", () => {
  const actorsTs = readFileSync(join(SRC_ROOT, "graphics", "livingAbyssalActors.ts"), "utf-8");
  const directorTs = readFileSync(join(SRC_ROOT, "engine", "abyssalActivityDirector.ts"), "utf-8");
  const engineTs = readFileSync(join(SRC_ROOT, "engine", "abyssalSceneEngine.ts"), "utf-8");
  const appTsx = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const translationsTs = readFileSync(join(SRC_ROOT, "i18n", "translations.ts"), "utf-8");
  const css = readFileSync(join(SRC_ROOT, "styles", "app.css"), "utf-8");

  it("enforces zero PointLights, zero clearcoat, and zero backdrop-filter", () => {
    for (const src of [actorsTs, directorTs, engineTs]) {
      expect(src).not.toContain("new THREE.PointLight");
      expect(src).not.toContain("clearcoat");
    }
    expect(css).not.toContain("backdrop-filter");
  });

  it("replaces cartoon human/bathysphere with Benthic Lander Tripod, Wingman AUV & Bioluminescent Giant Squid", () => {
    expect(actorsTs).toContain("autonomous-benthic-acoustic-lander");
    expect(actorsTs).toContain("wingman-hugin-6000-auv");
    expect(actorsTs).toContain("bioluminescent-giant-squid");
    expect(actorsTs).toContain("createLanderHydrophoneTexture");
    expect(actorsTs).toContain("mantaShimmerRing");
    expect(actorsTs).toContain("squidShimmerRing");

    // Zero cartoon human / bathysphere / pilot figure remnants across scene & translations
    for (const src of [actorsTs, directorTs, engineTs, translationsTs]) {
      expect(src).not.toMatch(/bathysphere/i);
      expect(src).not.toMatch(/marine\s+acoustic\s+scientist/i);
      expect(src).not.toMatch(/pilotHeadGroup|scleraMat|hairCrown/);
    }
  });

  it("enforces zero Unicode emojis/dingbats, zero dangerous DOM sinks, and EN/VI key parity", () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    for (const src of [actorsTs, directorTs, appTsx, translationsTs, css]) {
      expect(emojiRegex.test(src)).toBe(false);
      expect(src).not.toContain("dangerouslySetInnerHTML");
      expect(src).not.toContain("innerHTML");
    }
    expect(Object.keys(TRANSLATIONS.vi.activity).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.activity).sort()
    );
    expect(TRANSLATIONS.en.activity.phaseMultibeam).toContain("Multibeam");
  });
});
