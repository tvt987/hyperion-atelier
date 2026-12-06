import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CLUSTER_ACTIVITY_PHASES,
  MAX_SIM_DT,
  PHASE_DURATION_SECONDS,
  clampActivityDt,
  createClusterActivityState,
  evaluateClusterKinematics,
  selectActivityPhase,
  stepClusterActivity,
  toggleActivityAutoCycle,
} from "../clusterActivityDirector";
import { TRANSLATIONS } from "../../i18n/translations";

const WEB_ROOT = resolve(__dirname, "../../..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");

describe("Wave 18 Living World Cluster Activity Director & Kinematics", () => {
  it("clamps dt defensively against negative, NaN, Infinity, and large frame spikes", () => {
    expect(clampActivityDt(-0.2)).toBe(0);
    expect(clampActivityDt(0)).toBe(0);
    expect(clampActivityDt(Number.NaN)).toBe(0);
    expect(clampActivityDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampActivityDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampActivityDt(1.5)).toBe(MAX_SIM_DT);
    expect(MAX_SIM_DT).toBe(0.05);
  });

  it("auto-cycles sequentially through all 4 choreography phases and wraps cleanly", () => {
    let state = createClusterActivityState("intake", true);
    expect(state.phase).toBe("intake");
    expect(state.phaseIndex).toBe(0);

    const seenPhases = new Set<string>([state.phase]);
    // Advance across > 4 full phases using clamped 0.05s ticks
    const totalTicks = Math.ceil((PHASE_DURATION_SECONDS * 4.25) / MAX_SIM_DT);
    for (let i = 0; i < totalTicks; i++) {
      state = stepClusterActivity(state, 0.05, true);
      seenPhases.add(state.phase);
    }

    expect(Array.from(seenPhases)).toEqual([...CLUSTER_ACTIVITY_PHASES]);
    expect(state.phase).toBe("intake");
  });

  it("pauses progression cleanly when isPlaying=false and locks phase when autoCycle=false", () => {
    const base = createClusterActivityState("binpack", false);
    const paused = stepClusterActivity(base, 0.05, false);
    expect(paused).toBe(base);

    let locked = selectActivityPhase(base, "evict", false);
    expect(locked.phase).toBe("evict");
    expect(locked.autoCycle).toBe(false);
    expect(locked.phaseElapsed).toBe(0);

    for (let i = 0; i < 200; i++) {
      locked = stepClusterActivity(locked, 0.05, true);
    }
    expect(locked.phase).toBe("evict");
    expect(locked.phaseProgress).toBeGreaterThanOrEqual(0);
    expect(locked.phaseProgress).toBeLessThanOrEqual(1);

    const resumed = toggleActivityAutoCycle(locked, true);
    expect(resumed.autoCycle).toBe(true);
  });

  it("evaluates Phase 1 (intake): gantry hovers over Intake Staging Dock and locks onto queued GPU pod", () => {
    let state = createClusterActivityState("intake", false);
    const startKin = evaluateClusterKinematics(state);
    expect(startKin.phase).toBe("intake");
    expect(startKin.evictAlertPulse).toBe(0);
    expect(startKin.commanderRightArmMode).toBe("console");

    // Advance 82% into Phase 1 so hoist locks & lifts lead pod
    for (let i = 0; i < Math.round((PHASE_DURATION_SECONDS * 0.82) / 0.05); i++) {
      state = stepClusterActivity(state, 0.05, true);
    }
    const lockKin = evaluateClusterKinematics(state);
    expect(lockKin.trolleyX).toBeCloseTo(-4.68, 1);
    expect(lockKin.bridgeZ).toBeCloseTo(2.52, 1);
    expect(lockKin.carriedPodVisible).toBe(true);
    expect(lockKin.intakeQueueActive[1]).toBe(false);
    expect(lockKin.beamIntensity).toBeGreaterThan(0.7);
  });

  it("evaluates Phase 2 (binpack): crane transports luminous GPU pod across cluster and seats cleanly", () => {
    let state = createClusterActivityState("binpack", false);
    // Mid-transit (~25% into phase — right where interactive preview captures)
    for (let i = 0; i < Math.round((PHASE_DURATION_SECONDS * 0.25) / 0.05); i++) {
      state = stepClusterActivity(state, 0.05, true);
    }
    const transitKin = evaluateClusterKinematics(state);
    expect(transitKin.carriedPodVisible).toBe(true);
    expect(transitKin.commanderRightArmMode).toBe("point");
    expect(transitKin.trolleyX).toBeGreaterThan(-4.0);
    expect(transitKin.trolleyX).toBeLessThan(0.0);
    expect(transitKin.bridgeZ).toBeGreaterThanOrEqual(0.95);
    expect(transitKin.beamIntensity).toBeGreaterThan(0.8);

    // Past seating (~88% into phase): pod released, hoist retracts toward Rack-03
    for (let i = 0; i < Math.round((PHASE_DURATION_SECONDS * 0.63) / 0.05); i++) {
      state = stepClusterActivity(state, 0.05, true);
    }
    const postSeatKin = evaluateClusterKinematics(state);
    expect(postSeatKin.carriedPodVisible).toBe(false);
    expect(postSeatKin.clawOpen).toBeGreaterThan(0.5);
    expect(postSeatKin.packEfficiencyPct).toBeGreaterThan(94);
  });

  it("evaluates Phase 3 (evict): triggers amber warning beacon on A1 and migrates pod to healthy B200 C2", () => {
    let state = createClusterActivityState("evict", false);
    for (let i = 0; i < Math.round((PHASE_DURATION_SECONDS * 0.45) / 0.05); i++) {
      state = stepClusterActivity(state, 0.05, true);
    }
    const evictKin = evaluateClusterKinematics(state);
    expect(evictKin.evictAlertPulse).toBeGreaterThan(0.2);
    expect(evictKin.evictSourceNode).toBe("gpu-h100-a1");
    expect(evictKin.evictTargetNode).toBe("gpu-b200-c2");
    expect(evictKin.carriedPodVisible).toBe(true);
    expect(evictKin.carriedPodAccent).toBe("amber");
    expect(evictKin.commanderRightArmMode).toBe("alert");
    expect(evictKin.evictArcProgress).toBeGreaterThan(0.2);
    expect(evictKin.evictArcProgress).toBeLessThan(0.9);
  });

  it("evaluates Phase 4 (optimal): illuminates Emerald Cluster Balance Crown Seal at 99.2% packing", () => {
    let state = createClusterActivityState("optimal", false);
    for (let i = 0; i < Math.round((PHASE_DURATION_SECONDS * 0.5) / 0.05); i++) {
      state = stepClusterActivity(state, 0.05, true);
    }
    const optKin = evaluateClusterKinematics(state);
    expect(optKin.trolleyX).toBeCloseTo(0.0, 2);
    expect(optKin.carriedPodVisible).toBe(false);
    expect(optKin.evictAlertPulse).toBe(0);
    expect(optKin.crownSealGlow).toBeGreaterThan(0.7);
    expect(optKin.packEfficiencyPct).toBeCloseTo(99.2, 1);
    expect(optKin.commanderRightArmMode).toBe("salute");
  });

  it("enforces Wave 18 WebGL craft, zero PointLight/clearcoat/emoji, tvt:pause-bg-webgl, and complete EN/VI keys", () => {
    const actorsSrc = readWeb("src/graphics/livingClusterActors.ts");
    const sceneSrc = readWeb("src/components/ClusterScene3D.tsx");
    const directorSrc = readWeb("src/engines/clusterActivityDirector.ts");
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const blob of [actorsSrc, sceneSrc, directorSrc]) {
      expect(blob).not.toMatch(/new\s+THREE\.PointLight/);
      expect(blob).not.toContain("clearcoat");
      expect(blob).not.toMatch(emojiRe);
    }

    // Back-tilted hair guard so front face (+Z) stays open and bright
    expect(actorsSrc).toContain("rotation.x = -0.62");
    expect(actorsSrc).toContain("Math.PI * 0.46");
    // Background WebGL pause event guard
    expect(sceneSrc).toContain("tvt:pause-bg-webgl");

    // Complete bilingual EN/VI phase keys
    expect(Object.keys(TRANSLATIONS.en.activity.phases)).toEqual([
      ...CLUSTER_ACTIVITY_PHASES,
    ]);
    expect(Object.keys(TRANSLATIONS.vi.activity.phases)).toEqual([
      ...CLUSTER_ACTIVITY_PHASES,
    ]);
    expect(TRANSLATIONS.en.activity.phases.binpack.label).toContain("Crane");
    expect(TRANSLATIONS.vi.activity.phases.optimal.label).toContain("99%");
  });
});
