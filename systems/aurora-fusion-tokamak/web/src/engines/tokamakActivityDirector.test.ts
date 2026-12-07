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

describe("Wave 21A TokamakActivityDirector & ITER Non-Human Machinery Kinematics", () => {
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

  it("auto-cycles smoothly through all 4 phases and wraps back to 01 RH Boom & Coils", () => {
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

  it("drives authentic ITER machinery kinematics per phase (RH Boom deploy & retract interlock, D-T pellets, oscillating MGI, Q>10 crown)", () => {
    const director = new TokamakActivityDirector({
      initialPhase: "coil_charge",
      autoCycle: false,
    });

    const settle = (phase: TokamakActivityPhaseId) => {
      director.selectPhase(phase, true);
      for (let i = 0; i < 70; i++) {
        director.step(0.05, false);
      }
      return { ...director.getSnapshot() };
    };

    // Phase 01: Remote-Handling Boom deployed scanning divertor tiles with emerald laser metrology fan
    const p1 = settle("coil_charge");
    expect(p1.coilChargeGlow).toBeGreaterThan(0.9);
    expect(p1.rhBoomExtension).toBeGreaterThan(0.92);
    expect(p1.rhLaserScanIntensity).toBeGreaterThan(0.88);
    expect(p1.nbiBeamPower).toBeLessThan(0.35);

    // Phase 02: RH Boom retracts cleanly behind cask interlock before 150M C D-T Pellet + NBI firing!
    const p2 = settle("nbi_heating");
    expect(p2.rhBoomExtension).toBeLessThan(0.12);
    expect(p2.rhLaserScanIntensity).toBeLessThan(0.05);
    expect(p2.pelletInjectorPower).toBeGreaterThan(0.92);
    expect(p2.nbiBeamPower).toBeGreaterThan(0.92);

    // Phase 03: Oscillating MGI Shattered-Pellet Mitigation Emitter + ELM RWM clamp active
    const p3 = settle("elm_stabilize");
    expect(p3.rhBoomExtension).toBeLessThan(0.08);
    expect(p3.mgiEmitterActive).toBeGreaterThan(0.92);
    expect(p3.elmAlertLevel).toBeGreaterThan(0.45);
    expect(p3.elmFeedbackClamp).toBeGreaterThan(0.9);

    // Verify MGI emitter oscillates smoothly during disruption mitigation
    let maxSweepAbs = 0;
    for (let i = 0; i < 40; i++) {
      const s = director.step(0.05, false);
      maxSweepAbs = Math.max(maxSweepAbs, Math.abs(s.mgiEmitterSweepAngle));
    }
    expect(maxSweepAbs).toBeGreaterThan(0.18);

    // Phase 04: Ignition Q>10 crown seal blazing with sustaining D-T pellet cadence & RH Boom stowed
    const p4 = settle("ignition_q10");
    expect(p4.rhBoomExtension).toBeLessThan(0.08);
    expect(p4.ignitionCrownGlow).toBeGreaterThan(0.9);
    expect(p4.pelletInjectorPower).toBeGreaterThan(0.6);
    expect(p4.elmAlertLevel).toBeLessThan(0.1);
    expect(p4.droneAltitudeY).toBeGreaterThan(2.55);

    // All stream phases and drone patrol stay strictly bounded inside safe corridors
    for (const snap of [p1, p2, p3, p4]) {
      expect(snap.droneOrbitRadius).toBeGreaterThan(4.9);
      expect(snap.droneOrbitRadius).toBeLessThan(5.8);
      expect(snap.droneOrbitPhi).toBeGreaterThan(-0.16);
      expect(snap.droneOrbitPhi).toBeLessThan(1.35);
      expect(snap.pulsePacketPhase).toBeGreaterThanOrEqual(0);
      expect(snap.pulsePacketPhase).toBeLessThan(1);
      expect(snap.pelletStreamPhase).toBeGreaterThanOrEqual(0);
      expect(snap.pelletStreamPhase).toBeLessThan(1);
      expect(snap.mgiShardPhase).toBeGreaterThanOrEqual(0);
      expect(snap.mgiShardPhase).toBeLessThan(1);
    }
  });

  it("pre-retracts the ITER RH Boom smoothly ahead of auto-cycle transition into plasma heating and respects reduced motion", () => {
    const autoDir = new TokamakActivityDirector({
      initialPhase: "coil_charge",
      autoCycle: true,
    });
    // Advance to ~94% of Phase 01 (8.0s / 8.5s -> 160 steps of 0.05s)
    for (let i = 0; i < 160; i++) {
      autoDir.step(0.05, false);
    }
    expect(autoDir.getSnapshot().activePhase).toBe("coil_charge");
    expect(autoDir.getSnapshot().rhBoomExtension).toBeLessThan(0.8);

    // Reduced motion slows animation progression cleanly
    const reducedDir = new TokamakActivityDirector({
      initialPhase: "nbi_heating",
      autoCycle: false,
    });
    const onPhase = vi.fn();
    expect(onPhase).not.toHaveBeenCalled();
    for (let i = 0; i < 40; i++) {
      reducedDir.step(0.05, true);
    }
    expect(reducedDir.getSnapshot().totalTimeSec).toBeCloseTo(0.4, 2);
  });

  it("enforces Wave 21A non-human reactor craft invariants (0 human figures, 0 PointLights, 0 emojis, ITER machinery, dispose)", () => {
    const actorsSrc = readWeb("src/graphics/livingTokamakActors.ts");
    const directorSrc = readWeb("src/engines/tokamakActivityDirector.ts");
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(actorsSrc).not.toMatch(/new\s+THREE\.PointLight/);
    expect(actorsSrc).toContain("public dispose(): void");
    expect(actorsSrc).toContain("IterRemoteHandlingBoom");
    expect(actorsSrc).toContain("CryogenicPelletInjector");
    expect(actorsSrc).toContain("OscillatingMgiEmitter");
    expect(actorsSrc).toContain("CanvasTexture");

    // Zero human/cartoon character anatomy in 150M C fusion pit!
    const forbiddenHumanRe = /\b(physicist|hairCap|eyelid|labCoat|scleraMat|smileArc|chignon)\b/i;
    for (const blob of [actorsSrc, directorSrc, JSON.stringify(TRANSLATIONS)]) {
      expect(blob).not.toMatch(forbiddenHumanRe);
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain("dangerouslySetInnerHTML");
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });
});
