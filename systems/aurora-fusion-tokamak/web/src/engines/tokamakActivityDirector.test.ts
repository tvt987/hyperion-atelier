import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  MAX_DIRECTOR_DT_SEC,
  TOKAMAK_ACTIVITY_PHASES,
  TokamakActivityDirector,
  clampDirectorDt,
  getNextPhaseId,
  getPhaseSpec,
  type TokamakActivityPhaseId,
} from "./tokamakActivityDirector";
import { TRANSLATIONS } from "../i18n/translations";

const WEB_ROOT = resolve(__dirname, "../..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");

describe("Wave 18 TokamakActivityDirector & Living World Kinematics", () => {
  it("defines all 4 bilingual choreography phases with valid metadata and wrap-around ordering", () => {
    expect(TOKAMAK_ACTIVITY_PHASES).toHaveLength(4);
    const ids: TokamakActivityPhaseId[] = [
      "coil_charge",
      "nbi_heating",
      "elm_stabilize",
      "ignition_q10",
    ];
    expect(TOKAMAK_ACTIVITY_PHASES.map((p) => p.id)).toEqual(ids);

    for (let i = 0; i < ids.length; i++) {
      const spec = getPhaseSpec(ids[i]);
      expect(spec.index).toBe(i);
      expect(spec.durationSec).toBeGreaterThanOrEqual(5);
      expect(spec.labelEn).toBe(TRANSLATIONS.en.activityDirector.phases[ids[i]]);
      expect(spec.labelVi).toBe(TRANSLATIONS.vi.activityDirector.phases[ids[i]]);
      expect(getNextPhaseId(ids[i])).toBe(ids[(i + 1) % ids.length]);
    }
  });

  it("strictly clamps dt <= 0.05s and guards invalid inputs (negative, NaN, Infinity)", () => {
    expect(clampDirectorDt(-1)).toBe(0);
    expect(clampDirectorDt(0)).toBe(0);
    expect(clampDirectorDt(Number.NaN)).toBe(0);
    expect(clampDirectorDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampDirectorDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampDirectorDt(0.5)).toBe(MAX_DIRECTOR_DT_SEC);
    expect(clampDirectorDt(25.0)).toBe(0.05);
  });

  it("auto-cycles smoothly through all 4 phases and wraps back to 01 Coil Charge", () => {
    const transitions: TokamakActivityPhaseId[] = [];
    const director = new TokamakActivityDirector({
      initialPhase: "coil_charge",
      autoCycle: true,
      onPhaseChange: (p) => transitions.push(p),
    });

    // Advance 40 seconds in 0.05s frames (800 steps) — covers full 4-phase cycle (~34.5s)
    for (let i = 0; i < 800; i++) {
      director.step(0.05, false);
    }

    expect(transitions).toEqual([
      "nbi_heating",
      "elm_stabilize",
      "ignition_q10",
      "coil_charge",
    ]);
    expect(director.getSnapshot().activePhase).toBe("coil_charge");
  });

  it("respects manual selectPhase + autoCycle toggle without unexpected phase drift", () => {
    const director = new TokamakActivityDirector({
      initialPhase: "coil_charge",
      autoCycle: true,
    });

    director.selectPhase("nbi_heating", true);
    expect(director.getSnapshot().activePhase).toBe("nbi_heating");
    expect(director.getSnapshot().autoCycle).toBe(false);

    // Stepping 20 seconds should stay locked on nbi_heating when autoCycle is off
    for (let i = 0; i < 400; i++) {
      director.step(0.05, false);
    }
    expect(director.getSnapshot().activePhase).toBe("nbi_heating");

    // Re-enable autoCycle via toggle
    expect(director.toggleAutoCycle()).toBe(true);
    director.step(0.05, false);
    expect(director.getSnapshot().activePhase).toBe("elm_stabilize");
  });

  it("drives distinct fusion actor kinematics per phase (NBI surge, ELM clamp, Q>10 crown, drone corridor)", () => {
    const director = new TokamakActivityDirector({
      initialPhase: "coil_charge",
      autoCycle: false,
    });

    const settle = (phase: TokamakActivityPhaseId) => {
      director.selectPhase(phase, true);
      for (let i = 0; i < 60; i++) {
        director.step(0.05, false);
      }
      return { ...director.getSnapshot() };
    };

    const p1 = settle("coil_charge");
    expect(p1.coilChargeGlow).toBeGreaterThan(0.9);
    expect(p1.nbiBeamPower).toBeLessThan(0.35);
    expect(p1.elmAlertLevel).toBeLessThan(0.15);

    const p2 = settle("nbi_heating");
    expect(p2.nbiBeamPower).toBeGreaterThan(0.92);
    expect(p2.physicistLeftArmRaise).toBeGreaterThan(0.7);
    expect(p2.physicistLeftArmSweep).toBeGreaterThan(0.55);

    const p3 = settle("elm_stabilize");
    expect(p3.elmAlertLevel).toBeGreaterThan(0.45);
    expect(p3.elmFeedbackClamp).toBeGreaterThan(0.9);
    expect(p3.physicistTorsoLean).toBeGreaterThan(0.06);

    const p4 = settle("ignition_q10");
    expect(p4.ignitionCrownGlow).toBeGreaterThan(0.9);
    expect(p4.elmAlertLevel).toBeLessThan(0.1);
    expect(p4.droneAltitudeY).toBeGreaterThan(2.55);
    expect(p4.physicistLeftArmRaise).toBeGreaterThan(0.9);

    // Drone patrol radius & phi stay cleanly inside the open 90 deg cutaway corridor ([-9 deg, +81 deg])
    for (const snap of [p1, p2, p3, p4]) {
      expect(snap.droneOrbitRadius).toBeGreaterThan(4.9);
      expect(snap.droneOrbitRadius).toBeLessThan(5.8);
      expect(snap.droneOrbitPhi).toBeGreaterThan(-0.16);
      expect(snap.droneOrbitPhi).toBeLessThan(1.35);
      expect(snap.pulsePacketPhase).toBeGreaterThanOrEqual(0);
      expect(snap.pulsePacketPhase).toBeLessThan(1);
    }
  });

  it("handles natural periodic blinking and reduced-motion attenuation cleanly", () => {
    const director = new TokamakActivityDirector({
      initialPhase: "coil_charge",
      autoCycle: false,
    });

    let maxBlinkNormal = 0;
    for (let i = 0; i < 80; i++) {
      const snap = director.step(0.05, false);
      if (snap.physicistBlinkAmount > maxBlinkNormal) {
        maxBlinkNormal = snap.physicistBlinkAmount;
      }
    }
    expect(maxBlinkNormal).toBeGreaterThan(0.5);

    // Reduced motion slows animation time progression and suppresses rapid blink
    const reducedDir = new TokamakActivityDirector({
      initialPhase: "nbi_heating",
      autoCycle: false,
    });
    const onPhase = vi.fn();
    expect(onPhase).not.toHaveBeenCalled();
    for (let i = 0; i < 40; i++) {
      const snap = reducedDir.step(0.05, true);
      expect(snap.physicistBlinkAmount).toBe(0);
    }
    expect(reducedDir.getSnapshot().totalTimeSec).toBeCloseTo(0.4, 2);
  });

  it("enforces Wave 18 craft invariants on livingTokamakActors.ts (0 PointLights, 0 emojis, back-tilted hair, dispose)", () => {
    const actorsSrc = readWeb("src/graphics/livingTokamakActors.ts");
    const directorSrc = readWeb("src/engines/tokamakActivityDirector.ts");
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(actorsSrc).not.toMatch(/new\s+THREE\.PointLight/);
    expect(actorsSrc).toContain("public dispose(): void");
    expect(actorsSrc).toContain("hairCap.rotation.x = -0.62");
    expect(actorsSrc).toContain("Math.PI * 0.46");
    expect(actorsSrc).toContain("CanvasTexture");

    for (const blob of [actorsSrc, directorSrc]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain("dangerouslySetInnerHTML");
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });
});
