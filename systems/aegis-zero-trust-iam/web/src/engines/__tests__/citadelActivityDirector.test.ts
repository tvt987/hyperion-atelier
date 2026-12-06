import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  CITADEL_PHASE_ORDER,
  CITADEL_PHASE_SPECS,
  CitadelActivityDirector,
  ROGUE_TRAP_CENTER,
  SHUTTLE_ORBIT_RADIUS,
  clampDirectorDt,
  type CitadelActivityPhase,
} from "../citadelActivityDirector";

const WEB_ROOT = resolve(__dirname, "../../..");

describe("CitadelActivityDirector (Wave 18 Living World)", () => {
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

  it("drives distinct damped channel weights, trap containment, and crown seal across all 4 phases", () => {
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

    // Phase 1: SVID Issue
    const s1 = stepFor(1.2);
    expect(s1.svidIssuance).toBeGreaterThan(0.95);
    expect(s1.quarantineLock).toBeLessThan(0.05);
    expect(s1.rogue.trapped).toBe(false);
    expect(s1.gesture).toBe("console-audit");

    // Phase 2: mTLS Verify
    director.setPhase("mtls-verify");
    const s2 = stepFor(1.2);
    expect(s2.mtlsVerify).toBeGreaterThan(0.95);
    expect(s2.quarantineLock).toBeLessThan(0.05);
    expect(s2.gesture).toBe("archway-direct");

    // Phase 3: Rogue Trap
    director.setPhase("rogue-trap");
    const s3 = stepFor(1.0);
    expect(s3.quarantineLock).toBeGreaterThan(0.95);
    expect(s3.rogueAlert).toBeGreaterThan(0.95);
    expect(s3.rogue.trapped).toBe(true);
    expect(s3.gesture).toBe("lockdown-command");
    expect(Math.hypot(s3.rogue.x - ROGUE_TRAP_CENTER.x, s3.rogue.z - ROGUE_TRAP_CENTER.z)).toBeLessThan(0.25);

    // Phase 4: Citadel Lock
    director.setPhase("citadel-lock");
    const s4 = stepFor(1.2);
    expect(s4.crownSeal).toBeGreaterThan(0.95);
    expect(s4.quarantineLock).toBeLessThan(0.05);
    expect(s4.rogue.trapped).toBe(false);
    expect(s4.gesture).toBe("verified-salute");
  });

  it("keeps 3 shuttles safely in the unobstructed annular archway corridor and architect face camera-open", () => {
    const director = new CitadelActivityDirector({
      initialPhase: "mtls-verify",
      autoCycle: true,
    });

    const firstRef = director.getSnapshot();
    let observedBlink = false;

    for (let i = 0; i < 400; i += 1) {
      const snap = director.step(0.05);
      // Zero-allocation invariant: exact same snapshot reference mutated in place
      expect(snap).toBe(firstRef);

      for (const sh of snap.shuttles) {
        const radial = Math.hypot(sh.x, sh.z);
        expect(radial).toBeGreaterThan(SHUTTLE_ORBIT_RADIUS - 0.35);
        expect(radial).toBeLessThan(SHUTTLE_ORBIT_RADIUS + 0.45);
        expect(sh.y).toBeGreaterThan(1.2);
      }

      // Chief Security Architect face stays strictly angled toward hero camera
      expect(Math.abs(snap.architect.headYaw)).toBeLessThan(0.4);
      if (snap.architect.blinkAmount > 0.3) {
        observedBlink = true;
      }
    }

    expect(observedBlink).toBe(true);
  });

  it("supports reduced-motion instant target snap without advancing continuous elapsed clock", () => {
    const director = new CitadelActivityDirector({
      initialPhase: "svid-issue",
      autoCycle: true,
    });

    director.setPhase("rogue-trap");
    const snap = director.step(0.05, true);
    expect(snap.quarantineLock).toBe(CITADEL_PHASE_SPECS["rogue-trap"].quarantineLockTarget);
    expect(snap.totalElapsedSec).toBe(0);
    expect(snap.architect.blinkAmount).toBe(0);
    expect(CITADEL_PHASE_ORDER).toHaveLength(4);
  });

  it("enforces Wave 18 invariants: zero PointLights, swept-back hair, zero emojis & zero SAST hits", () => {
    const actorsSrc = readFileSync(resolve(WEB_ROOT, "src/graphics/livingCitadelActors.ts"), "utf-8");
    const directorSrc = readFileSync(resolve(WEB_ROOT, "src/engines/citadelActivityDirector.ts"), "utf-8");
    const stageSrc = readFileSync(resolve(WEB_ROOT, "src/components/CitadelStage3D.tsx"), "utf-8");
    const emojiOrDingbatRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const blob of [actorsSrc, directorSrc, stageSrc]) {
      expect(blob).not.toMatch(/new\s+THREE\.PointLight\b/);
      expect(blob).not.toMatch(emojiOrDingbatRe);
      expect(blob).not.toContain("dangerouslySetInnerHTML");
      expect(blob).not.toMatch(/\binnerHTML\b/);
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }

    // Hair dome strictly tilted backward (thetaLength <= 0.5*PI, negative rotation.x <= -0.55, negative z)
    expect(actorsSrc).toContain("Math.PI * 0.46");
    expect(actorsSrc).toContain("crownHair.rotation.x = -0.58");
  });
});
