import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  CITADEL_PHASE_ORDER,
  CITADEL_PHASE_SPECS,
  CitadelActivityDirector,
  ROGUE_TRAP_CENTER,
  SHUTTLE_COUNT,
  SHUTTLE_ORBIT_RADIUS,
  clampDirectorDt,
  type CitadelActivityPhase,
} from "../citadelActivityDirector";

const WEB_ROOT = resolve(__dirname, "../../..");

describe("CitadelActivityDirector (Wave 21D Non-Human Cryptographic Hardware Actors)", () => {
  it("clamps dt strictly to [0, 0.05] for negative, zero, non-finite, and large spikes", () => {
    expect(clampDirectorDt(-0.2)).toBe(0);
    expect(clampDirectorDt(0)).toBe(0);
    expect(clampDirectorDt(Number.NaN)).toBe(0);
    expect(clampDirectorDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampDirectorDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampDirectorDt(1.5)).toBe(0.05);
  });

  it("initializes cleanly in svid-issue and cycles through all 4 phases with wrap-around", () => {
    const transitions: CitadelActivityPhase[] = [];
    const director = new CitadelActivityDirector({
      initialPhase: "svid-issue",
      autoCycle: true,
      onPhaseChange: (p) => transitions.push(p),
    });

    expect(director.getPhase()).toBe("svid-issue");
    expect(director.isAutoCycleEnabled()).toBe(true);

    // Advance enough clamped 0.05s steps to traverse all 4 phases (>34s)
    for (let i = 0; i < 720; i += 1) {
      director.step(0.05);
    }

    expect(transitions).toEqual([
      "mtls-verify",
      "rogue-trap",
      "citadel-lock",
      "svid-issue",
    ]);
    expect(director.getPhase()).toBe("svid-issue");
  });

  it("disables auto-cycle on manual setPhase and supports toggleAutoCycle", () => {
    const onChange = vi.fn();
    const director = new CitadelActivityDirector({
      initialPhase: "svid-issue",
      autoCycle: true,
      onPhaseChange: onChange,
    });

    director.setPhase("rogue-trap");
    expect(director.getPhase()).toBe("rogue-trap");
    expect(director.isAutoCycleEnabled()).toBe(false);
    expect(onChange).toHaveBeenCalledWith("rogue-trap");

    // Stepping well past phase duration must NOT auto-advance while autoCycle is false
    for (let i = 0; i < 300; i += 1) {
      director.step(0.05);
    }
    expect(director.getPhase()).toBe("rogue-trap");

    expect(director.toggleAutoCycle()).toBe(true);
    expect(director.isAutoCycleEnabled()).toBe(true);
    director.step(0.05);
    expect(director.getPhase()).toBe("citadel-lock");
  });

  it("drives Twin Hex-Laser Turrets, 4 SVID Courier Shuttles, and Drop-Down Magnetic Quarantine Cage across all 4 phases", () => {
    const director = new CitadelActivityDirector({
      initialPhase: "svid-issue",
      autoCycle: false,
    });

    const stepFor = (seconds: number) => {
      const steps = Math.ceil(seconds / 0.05);
      for (let i = 0; i < steps; i += 1) {
        director.step(0.05);
      }
      return director.getSnapshot();
    };

    // Phase 1: SVID Courier Attestation
    const s1 = stepFor(1.2);
    expect(s1.svidIssuance).toBeGreaterThan(0.95);
    expect(s1.quarantineLock).toBeLessThan(0.05);
    expect(s1.rogue.trapped).toBe(false);
    expect(s1.hardwareMode).toBe("svid-courier-attest");
    expect(s1.quarantineCage.crownY).toBeGreaterThan(2.85);
    expect(s1.quarantineCage.latticeOpacity).toBe(0);
    expect(s1.turrets[0].alertIntensity).toBeLessThan(0.2);

    // Phase 2: Hex-Laser mTLS Gate Check
    director.setPhase("mtls-verify");
    const s2 = stepFor(1.2);
    expect(s2.mtlsVerify).toBeGreaterThan(0.95);
    expect(s2.quarantineLock).toBeLessThan(0.05);
    expect(s2.hardwareMode).toBe("hex-laser-gate-scan");
    expect(s2.turrets[0].irisOpen).toBeGreaterThan(0.75);
    expect(s2.turrets[1].irisOpen).toBeGreaterThan(0.75);

    // Phase 3: Drop-Down Magnetic Quarantine Vault Cage
    director.setPhase("rogue-trap");
    const s3 = stepFor(1.0);
    expect(s3.quarantineLock).toBeGreaterThan(0.95);
    expect(s3.rogueAlert).toBeGreaterThan(0.95);
    expect(s3.rogue.trapped).toBe(true);
    expect(s3.hardwareMode).toBe("magnetic-cage-drop");
    expect(s3.quarantineCage.dropProgress).toBeGreaterThan(0.95);
    expect(s3.quarantineCage.crownY).toBeLessThan(2.65);
    expect(s3.quarantineCage.prongExtend).toBeGreaterThan(0.95);
    expect(s3.quarantineCage.latticeOpacity).toBeGreaterThan(0.9);
    expect(s3.turrets[0].alertIntensity).toBeGreaterThan(0.9);
    expect(s3.turrets[1].alertIntensity).toBeGreaterThan(0.9);
    expect(s3.turrets[0].irisOpen).toBeLessThan(0.35);
    expect(
      Math.hypot(s3.rogue.x - ROGUE_TRAP_CENTER.x, s3.rogue.z - ROGUE_TRAP_CENTER.z),
    ).toBeLessThan(0.25);

    // Phase 4: Key Rotation & Crown Seal (amber rotation wave then snaps back to emerald!)
    director.setPhase("citadel-lock");
    const s4MidRotate = stepFor(1.4);
    expect(s4MidRotate.hardwareMode).toBe("key-rotation-seal");
    expect(s4MidRotate.keyRotationWave).toBeGreaterThan(0.4);
    expect(s4MidRotate.shuttles[0].ttlRotationAmber).toBeGreaterThan(0.4);

    const s4Renewed = stepFor(3.2);
    expect(s4Renewed.crownSeal).toBeGreaterThan(0.95);
    expect(s4Renewed.quarantineLock).toBeLessThan(0.05);
    expect(s4Renewed.rogue.trapped).toBe(false);
    expect(s4Renewed.quarantineCage.crownY).toBeGreaterThan(2.85);
    expect(s4Renewed.keyRotationWave).toBe(0);
    expect(s4Renewed.shuttles[0].ttlRotationAmber).toBe(0);
  });

  it("keeps 4 SVID Key-Courier Shuttles in the unobstructed annular corridor with zero-alloc updates & TTL rotation pulse", () => {
    const director = new CitadelActivityDirector({
      initialPhase: "mtls-verify",
      autoCycle: true,
    });

    const firstRef = director.getSnapshot();
    expect(firstRef.shuttles).toHaveLength(SHUTTLE_COUNT);
    expect(SHUTTLE_COUNT).toBe(4);
    expect(firstRef.turrets).toHaveLength(2);

    director.triggerKeyRotationPulse(2.4);
    let observedAmberPulse = false;

    for (let i = 0; i < 400; i += 1) {
      const snap = director.step(0.05);
      // Zero-allocation invariant: exact same snapshot reference mutated in place
      expect(snap).toBe(firstRef);

      for (const sh of snap.shuttles) {
        const radial = Math.hypot(sh.x, sh.z);
        expect(radial).toBeGreaterThan(SHUTTLE_ORBIT_RADIUS - 0.35);
        expect(radial).toBeLessThan(SHUTTLE_ORBIT_RADIUS + 0.45);
        expect(sh.y).toBeGreaterThan(1.3);
        if (sh.ttlRotationAmber > 0.5) {
          observedAmberPulse = true;
        }
      }
    }

    expect(observedAmberPulse).toBe(true);
  });

  it("supports reduced-motion instant target snap without advancing continuous elapsed clock", () => {
    const director = new CitadelActivityDirector({
      initialPhase: "svid-issue",
      autoCycle: true,
    });

    director.setPhase("rogue-trap");
    const snap = director.step(0.05, true);
    expect(snap.quarantineLock).toBe(CITADEL_PHASE_SPECS["rogue-trap"].quarantineLockTarget);
    expect(snap.quarantineCage.dropProgress).toBe(1);
    expect(snap.totalElapsedSec).toBe(0);
    expect(CITADEL_PHASE_ORDER).toHaveLength(4);
  });

  it("enforces Wave 21D invariants: ZERO human figures/references, bespoke non-human actors, zero PointLights, zero emojis & zero SAST hits", () => {
    const actorsSrc = readFileSync(resolve(WEB_ROOT, "src/graphics/livingCitadelActors.ts"), "utf-8");
    const directorSrc = readFileSync(resolve(WEB_ROOT, "src/engines/citadelActivityDirector.ts"), "utf-8");
    const tourSrc = readFileSync(resolve(WEB_ROOT, "src/engines/citadelGuidedTour.ts"), "utf-8");
    const stageSrc = readFileSync(resolve(WEB_ROOT, "src/components/CitadelStage3D.tsx"), "utf-8");
    const i18nSrc = readFileSync(resolve(WEB_ROOT, "src/i18n/translations.ts"), "utf-8");
    const emojiOrDingbatRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const forbiddenHumanRe =
      /\b(buildArchitect|ArchitectRig|ArchitectPose|ArchitectGesture|crownHair|leftEyelid|rightEyelid|leftBrow|rightBrow|skinMat|scleraMat|irisMat|smileMat|trouserMat|navyCoatMat|crispShirtMat|Chief\s+Security\s+Architect|Chief\s+Zero-Trust\s+Security\s+Architect)\b|Kiến Trúc Sư An Ninh|Kiến trúc sư trưởng/i;

    for (const blob of [actorsSrc, directorSrc, tourSrc, stageSrc, i18nSrc]) {
      expect(blob).not.toMatch(/new\s+THREE\.PointLight\b/);
      expect(blob).not.toMatch(emojiOrDingbatRe);
      expect(blob).not.toContain("dangerouslySetInnerHTML");
      expect(blob).not.toMatch(/\binnerHTML\b/);
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
      expect(blob).not.toMatch(forbiddenHumanRe);
    }

    // Confirm all 3 bespoke non-human cryptographic hardware actors exist in livingCitadelActors.ts
    expect(actorsSrc).toContain("HexLaserGatekeeperTurretLeft");
    expect(actorsSrc).toContain("HexLaserGatekeeperTurretRight");
    expect(actorsSrc).toContain("OpticalSvidVerifierGate");
    expect(actorsSrc).toContain("SpiffeSvidCourierPod_");
    expect(actorsSrc).toContain("DropDownMagneticQuarantineCage");
  });
});
