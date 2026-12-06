import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  MAX_NEURO_DT_SEC,
  NEURO_ACTIVITY_PHASES,
  NEURO_PHASE_ORDER,
  NeuroActivityDirector,
  clampNeuroDt,
  evaluateBlinkFactor,
  getNextNeuroPhaseId,
  getNeuroPhaseConfig,
  type NeuroActivityPhaseId,
} from "../engines/neuroActivityDirector";
import { buildLivingNeuroActors } from "../graphics/livingNeuroActors";
import { DisposableRegistry } from "../graphics/proceduralPbrFoundry";
import { TRANSLATIONS } from "../i18n/translations";

const SRC_ROOT = resolve(__dirname, "..");

describe("Wave 18 Living World — NeuroActivityDirector & 4-Phase Choreography", () => {
  it("defines exactly 4 ordered neuro-bionic choreography phases with finite targets", () => {
    expect(NEURO_ACTIVITY_PHASES).toHaveLength(4);
    expect(NEURO_PHASE_ORDER).toEqual([
      "spike_listen",
      "kalman_decode",
      "bionic_grasp",
      "closed_loop",
    ]);

    for (const phase of NEURO_ACTIVITY_PHASES) {
      expect(phase.durationSec).toBeGreaterThan(0);
      expect(phase.target.fingerCurls).toHaveLength(5);
      for (const curl of phase.target.fingerCurls) {
        expect(curl).toBeGreaterThanOrEqual(0);
        expect(curl).toBeLessThanOrEqual(1);
      }
      expect(Number.isFinite(phase.target.decoderLatencyMs)).toBe(true);
      expect(Number.isFinite(phase.target.decodedFiringHz)).toBe(true);
    }
  });

  it("cycles deterministically across all 4 phases and wraps back to spike_listen", () => {
    expect(getNextNeuroPhaseId("spike_listen")).toBe("kalman_decode");
    expect(getNextNeuroPhaseId("kalman_decode")).toBe("bionic_grasp");
    expect(getNextNeuroPhaseId("bionic_grasp")).toBe("closed_loop");
    expect(getNextNeuroPhaseId("closed_loop")).toBe("spike_listen");

    const dir = new NeuroActivityDirector("spike_listen", false);
    expect(dir.advancePhase()).toBe("kalman_decode");
    expect(dir.advancePhase()).toBe("bionic_grasp");
    expect(dir.advancePhase()).toBe("closed_loop");
    expect(dir.advancePhase()).toBe("spike_listen");
  });

  it("clamps negative, NaN, and oversized dt spikes strictly to [0, 0.05]", () => {
    expect(clampNeuroDt(-1)).toBe(0);
    expect(clampNeuroDt(Number.NaN)).toBe(0);
    expect(clampNeuroDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampNeuroDt(0)).toBe(0);
    expect(clampNeuroDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampNeuroDt(0.25)).toBe(MAX_NEURO_DT_SEC);
    expect(clampNeuroDt(4.5)).toBe(0.05);
  });

  it("auto-cycles smoothly on elapsed time and pauses timer when isPlaying=false", () => {
    const dir = new NeuroActivityDirector("spike_listen", true);
    const dur = getNeuroPhaseConfig("spike_listen").durationSec;

    // Paused ticks must not advance elapsed phase time
    for (let i = 0; i < 40; i += 1) {
      dir.step(0.05, { isPlaying: false });
    }
    expect(dir.getPhaseId()).toBe("spike_listen");
    expect(dir.getSnapshot().phaseElapsedSec).toBe(0);

    // Playing ticks beyond phase duration auto-advance to kalman_decode
    const stepsNeeded = Math.ceil(dur / 0.05) + 2;
    for (let i = 0; i < stepsNeeded; i += 1) {
      dir.step(0.05, { isPlaying: true });
    }
    expect(dir.getPhaseId()).toBe("kalman_decode");

    // Manual phase selection disables autoCycle; toggleAutoCycle re-enables it
    dir.setPhase("bionic_grasp", true);
    expect(dir.getPhaseId()).toBe("bionic_grasp");
    expect(dir.isAutoCycle()).toBe(false);
    expect(dir.toggleAutoCycle()).toBe(true);
    expect(dir.isAutoCycle()).toBe(true);
  });

  it("drives distinct neuro-bionic kinematics across all 4 phases (grasp, EMG suppression & 12ms lock)", () => {
    const settlePhase = (phaseId: NeuroActivityPhaseId, externalArtifactCount = 0) => {
      const dir = new NeuroActivityDirector(phaseId, false);
      for (let i = 0; i < 40; i += 1) {
        dir.step(0.05, { isPlaying: true, externalArtifactCount });
      }
      return dir.getSnapshot().kinematics;
    };

    const kListen = settlePhase("spike_listen");
    const kDecode = settlePhase("kalman_decode");
    const kGrasp = settlePhase("bionic_grasp");
    const kLoop = settlePhase("closed_loop");
    const kFault = settlePhase("closed_loop", 2);

    // Bionic hand opens in listen -> pre-shapes in decode -> tightly grasps & lifts sphere in grasp
    expect(kListen.fingerCurls[1]).toBeLessThan(0.28);
    expect(kDecode.fingerCurls[1]).toBeGreaterThan(kListen.fingerCurls[1] + 0.18);
    expect(kGrasp.fingerCurls[1]).toBeGreaterThan(0.8);
    expect(kGrasp.thumbOpposition).toBeGreaterThan(0.82);
    expect(kGrasp.sphereLiftOffset).toBeGreaterThan(0.11);
    expect(kGrasp.tactileContactLevel).toBeGreaterThan(0.85);

    // EMG artifact ring is suppressed cleanly from listen -> closed_loop, but flares on lead faults
    expect(kListen.emgArtifactLevel).toBeGreaterThan(0.65);
    expect(kDecode.emgArtifactLevel).toBeLessThan(kListen.emgArtifactLevel);
    expect(kLoop.emgArtifactLevel).toBeLessThan(0.12);
    expect(kFault.emgArtifactLevel).toBeGreaterThan(kLoop.emgArtifactLevel + 0.3);

    // Closed-loop phase locks Emerald 12ms crown & drives somatosensory return spikes
    expect(kLoop.closedLoopLockLevel).toBeGreaterThan(0.92);
    expect(kLoop.somatosensoryReturnLevel).toBeGreaterThan(0.92);
    expect(kLoop.decoderLatencyMs).toBeLessThanOrEqual(12.2);

    // Neuroscientist shifts gaze across console -> cortex -> bionic hand
    expect(kListen.scientistHeadYaw).toBeLessThan(0);
    expect(kGrasp.scientistHeadYaw).toBeGreaterThan(0.2);
    expect(kGrasp.scientistRightArmLift).toBeGreaterThan(kListen.scientistRightArmLift + 0.5);
  });

  it("evaluates bounded natural human eye blinks in [0, 1]", () => {
    expect(evaluateBlinkFactor(0.5)).toBe(0);
    expect(evaluateBlinkFactor(2.915)).toBeGreaterThan(0.85);
    expect(evaluateBlinkFactor(2.915)).toBeLessThanOrEqual(1.0);
    expect(evaluateBlinkFactor(3.4)).toBe(0);
    expect(evaluateBlinkFactor(-2)).toBe(0);
  });
});

describe("Wave 18 Living World — 3D Actor Craft, Zero-PointLight, Bilingual & Dispose Guards", () => {
  it("constructs Living World 3D actors cleanly with 0 PointLights, animates all phases, and disposes 100%", () => {
    const registry = new DisposableRegistry();
    const shared = {
      porcelainMat: registry.track(new THREE.MeshStandardMaterial()),
      titaniumMat: registry.track(new THREE.MeshStandardMaterial()),
      goldMat: registry.track(new THREE.MeshStandardMaterial()),
      carbonMat: registry.track(new THREE.MeshStandardMaterial()),
    };

    const actors = buildLivingNeuroActors(registry, shared);
    expect(actors.group.name).toBe("living-neuro-world");

    let pointLightCount = 0;
    let meshCount = 0;
    const namedGroups = new Set<string>();
    actors.group.traverse((obj) => {
      if (obj instanceof THREE.PointLight) pointLightCount += 1;
      if (obj instanceof THREE.Mesh) meshCount += 1;
      if (obj.name) namedGroups.add(obj.name);
    });

    expect(pointLightCount).toBe(0);
    expect(meshCount).toBeGreaterThan(50);
    expect(namedGroups.has("chief-neuroscientist")).toBe(true);
    expect(namedGroups.has("bci-telemetry-console")).toBe(true);
    expect(namedGroups.has("bionic-hand-prosthesis")).toBe(true);
    expect(namedGroups.has("neural-motor-bridge")).toBe(true);

    // Exercise lighting toggles & kinematic updates across all 4 phases
    const dir = new NeuroActivityDirector("spike_listen", false);
    actors.setLightingMode("darkfield");
    for (const phaseId of NEURO_PHASE_ORDER) {
      dir.setPhase(phaseId, true);
      const snap = dir.step(0.05, { isPlaying: true });
      expect(() => actors.update(snap.kinematics, snap.totalElapsedSec, 0.05)).not.toThrow();
    }
    actors.setLightingMode("daylight");

    expect(registry.count).toBeGreaterThan(40);
    registry.disposeAll();
    expect(registry.count).toBe(0);
  });

  it("enforces strictly back-tilted hair, zero PointLight, zero UI emojis & symmetric EN/VI director keys", () => {
    const actorsSrc = readFileSync(resolve(SRC_ROOT, "graphics/livingNeuroActors.ts"), "utf-8");
    const directorSrc = readFileSync(resolve(SRC_ROOT, "engines/neuroActivityDirector.ts"), "utf-8");
    const viewportSrc = readFileSync(resolve(SRC_ROOT, "components/CorticalViewport3D.tsx"), "utf-8");
    const translationsSrc = readFileSync(resolve(SRC_ROOT, "i18n/translations.ts"), "utf-8");

    expect(actorsSrc).not.toContain("new THREE.PointLight");
    expect(actorsSrc).not.toContain("new PointLight");
    expect(actorsSrc).toContain("Math.PI * 0.45");
    expect(actorsSrc).toContain("hairCrown.rotation.x = -0.64");

    // Zero Unicode emojis or dingbats across all Wave 18 production source files
    const emojiPattern = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    expect(emojiPattern.test(actorsSrc)).toBe(false);
    expect(emojiPattern.test(directorSrc)).toBe(false);
    expect(emojiPattern.test(viewportSrc)).toBe(false);
    expect(emojiPattern.test(translationsSrc)).toBe(false);

    // Symmetric EN & VI bilingual director keys
    expect(Object.keys(TRANSLATIONS.vi.director).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.director).sort(),
    );
    expect(Object.keys(TRANSLATIONS.vi.director.phases).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.director.phases).sort(),
    );
    expect(Object.keys(TRANSLATIONS.vi.director.status).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.director.status).sort(),
    );
    expect(TRANSLATIONS.en.director.phases.bionic_grasp).toContain("Bionic");
    expect(TRANSLATIONS.vi.director.phases.closed_loop).toContain("12ms");
  });
});
