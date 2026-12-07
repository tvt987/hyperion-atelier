import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { MentalState } from "../engine/neuroDsp";
import {
  MAX_NEURO_DT_SEC,
  NEURO_ACTIVITY_PHASES,
  NEURO_PHASE_ORDER,
  NeuroActivityDirector,
  clampNeuroDt,
  evaluateOpticalPulseEnvelope,
  getNextNeuroPhaseId,
  getNeuroPhaseConfig,
  type NeuroActivityPhaseId,
} from "../engines/neuroActivityDirector";
import { buildLivingNeuroActors } from "../graphics/livingNeuroActors";
import { DisposableRegistry } from "../graphics/proceduralPbrFoundry";
import { TRANSLATIONS } from "../i18n/translations";

const SRC_ROOT = resolve(__dirname, "..");

describe("Wave 21C Living World — NeuroActivityDirector & 4-Phase Robotics Choreography", () => {
  it("defines exactly 4 ordered neuro-bionic choreography phases with finite robotics & haptic targets", () => {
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
      expect(phase.target.robotInsertionDepth).toBeGreaterThanOrEqual(0);
      expect(phase.target.robotInsertionDepth).toBeLessThanOrEqual(1);
      expect(phase.target.robotOpticalRingPulse).toBeGreaterThanOrEqual(0);
      expect(phase.target.robotOpticalRingPulse).toBeLessThanOrEqual(1);
      expect(phase.target.hapticRingExpansion).toBeGreaterThanOrEqual(0);
      expect(phase.target.hapticRingExpansion).toBeLessThanOrEqual(1);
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

  it("drives distinct 6-DOF robot & bionic prosthetic hand kinematics across all 4 phases", () => {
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

    // Bionic prosthetic hand opens in listen -> pre-shapes in decode -> tightly grasps & lifts emerald orb
    expect(kListen.fingerCurls[1]).toBeLessThan(0.26);
    expect(kDecode.fingerCurls[1]).toBeGreaterThan(kListen.fingerCurls[1] + 0.18);
    expect(kGrasp.fingerCurls[1]).toBeGreaterThan(0.8);
    expect(kGrasp.thumbOpposition).toBeGreaterThan(0.84);
    expect(kGrasp.sphereLiftOffset).toBeGreaterThan(0.11);
    expect(kGrasp.tactileContactLevel).toBeGreaterThan(0.85);
    expect(kGrasp.hapticRingExpansion).toBeGreaterThan(0.85);
    expect(kLoop.hapticRingExpansion).toBeGreaterThan(0.92);

    // EMG artifact ring is suppressed cleanly from listen -> closed_loop, but flares on lead faults
    expect(kListen.emgArtifactLevel).toBeGreaterThan(0.65);
    expect(kDecode.emgArtifactLevel).toBeLessThan(kListen.emgArtifactLevel);
    expect(kLoop.emgArtifactLevel).toBeLessThan(0.12);
    expect(kFault.emgArtifactLevel).toBeGreaterThan(kLoop.emgArtifactLevel + 0.3);

    // Closed-loop phase locks Emerald 12ms crown & drives somatosensory return spikes
    expect(kLoop.closedLoopLockLevel).toBeGreaterThan(0.92);
    expect(kLoop.somatosensoryReturnLevel).toBeGreaterThan(0.92);
    expect(kLoop.decoderLatencyMs).toBeLessThanOrEqual(12.2);

    // 6-DOF Micro-Thread Surgical Insertion Robot aligns deeply over C3/C4 in Listen & Decode,
    // then elevates cleanly to sterile telemetry clearance during Bionic Grasp & Closed-Loop
    expect(kListen.robotInsertionDepth).toBeGreaterThan(0.85);
    expect(kDecode.robotInsertionDepth).toBeGreaterThan(0.68);
    expect(kGrasp.robotInsertionDepth).toBeLessThan(0.4);
    expect(kListen.robotOpticalRingPulse).toBeGreaterThan(0.88);
    expect(kDecode.robotOpticalRingPulse).toBeGreaterThan(0.8);
    expect(kListen.robotPiezoFeedHz).toBeGreaterThan(kGrasp.robotPiezoFeedHz + 10);
  });

  it("evaluates bounded micron optical shutter pulses in [0, 1]", () => {
    expect(evaluateOpticalPulseEnvelope(0.5)).toBe(0);
    expect(evaluateOpticalPulseEnvelope(1.93)).toBeGreaterThan(0.85);
    expect(evaluateOpticalPulseEnvelope(1.93)).toBeLessThanOrEqual(1.0);
    expect(evaluateOpticalPulseEnvelope(2.25)).toBe(0);
    expect(evaluateOpticalPulseEnvelope(-2)).toBe(0);
  });
});

describe("Wave 21C Non-Human Neuro-BCI Robotics — 3D Actor Craft, Zero-Human, Zero-PointLight & Dispose", () => {
  it("constructs 6-DOF surgical robot & bionic hand cleanly with 0 humans, 0 PointLights, and 100% disposal", () => {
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
    expect(meshCount).toBeGreaterThan(60);
    expect(namedGroups.has("micro-thread-surgical-robot")).toBe(true);
    expect(namedGroups.has("surgical-robot-turret-dof1")).toBe(true);
    expect(namedGroups.has("surgical-robot-shoulder-dof2")).toBe(true);
    expect(namedGroups.has("surgical-robot-elbow-dof3")).toBe(true);
    expect(namedGroups.has("surgical-robot-wrist-dof45")).toBe(true);
    expect(namedGroups.has("surgical-robot-piezo-dof6")).toBe(true);
    expect(namedGroups.has("micron-optical-guidance-rings")).toBe(true);
    expect(namedGroups.has("bci-telemetry-console")).toBe(true);
    expect(namedGroups.has("bionic-hand-prosthesis")).toBe(true);
    expect(namedGroups.has("haptic-calibration-sphere")).toBe(true);
    expect(namedGroups.has("neural-motor-bridge")).toBe(true);
    // Strictly ZERO cartoon human figures!
    expect(namedGroups.has("chief-neuroscientist")).toBe(false);

    // Exercise lighting toggles, all 5 mental states & all 4 choreography phases
    const dir = new NeuroActivityDirector("spike_listen", false);
    const states: readonly MentalState[] = [
      "left_hand",
      "right_hand",
      "p300_target",
      "focus_gamma",
      "rest",
    ];
    actors.setLightingMode("darkfield");
    for (const ms of states) {
      actors.setMentalState(ms);
      for (const phaseId of NEURO_PHASE_ORDER) {
        dir.setPhase(phaseId, true);
        const snap = dir.step(0.05, { isPlaying: true });
        expect(() => actors.update(snap.kinematics, snap.totalElapsedSec, 0.05)).not.toThrow();
      }
    }
    actors.setLightingMode("daylight");

    // Verify 6-DOF robot wrist gimbal stays self-leveled vertical (-(theta1 + theta2)) with finite angles
    const shoulder = actors.group.getObjectByName("surgical-robot-shoulder-dof2")!;
    const elbow = actors.group.getObjectByName("surgical-robot-elbow-dof3")!;
    const wrist = actors.group.getObjectByName("surgical-robot-wrist-dof45")!;
    expect(Number.isFinite(shoulder.rotation.x)).toBe(true);
    expect(Number.isFinite(elbow.rotation.x)).toBe(true);
    expect(wrist.rotation.x).toBeCloseTo(-(shoulder.rotation.x + elbow.rotation.x), 5);

    expect(registry.count).toBeGreaterThan(45);
    registry.disposeAll();
    expect(registry.count).toBe(0);
  });

  it("enforces zero cartoon humans, zero PointLight, zero UI emojis & symmetric EN/VI director keys", () => {
    const actorsSrc = readFileSync(resolve(SRC_ROOT, "graphics/livingNeuroActors.ts"), "utf-8");
    const directorSrc = readFileSync(resolve(SRC_ROOT, "engines/neuroActivityDirector.ts"), "utf-8");
    const viewportSrc = readFileSync(resolve(SRC_ROOT, "components/CorticalViewport3D.tsx"), "utf-8");
    const translationsSrc = readFileSync(resolve(SRC_ROOT, "i18n/translations.ts"), "utf-8");

    expect(actorsSrc).not.toContain("new THREE.PointLight");
    expect(actorsSrc).not.toContain("new PointLight");
    expect(actorsSrc).not.toContain("chief-neuroscientist");
    expect(actorsSrc).not.toContain("labCoatMat");
    expect(actorsSrc).not.toContain("hairCrown");
    expect(translationsSrc.toLowerCase()).not.toContain("neuroscientist");
    expect(translationsSrc).not.toContain("Nhà Thần Kinh");

    // Zero Unicode emojis or dingbats across all production source files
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
    expect(TRANSLATIONS.en.director.status.spike_listen).toContain("6-DOF");
    expect(TRANSLATIONS.vi.director.phases.closed_loop).toContain("12ms");
  });
});
