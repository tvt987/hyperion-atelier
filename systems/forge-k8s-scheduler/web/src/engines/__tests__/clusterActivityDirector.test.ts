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

describe("Wave 21C Context-Authentic Datacenter Robotics & Cluster Activity Director", () => {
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

  it("evaluates Phase 1 (intake): Crane Alpha grabs intake pod while Crane Beta & AGV shuttle stage beside kiosk", () => {
    let state = createClusterActivityState("intake", false);
    const startKin = evaluateClusterKinematics(state);
    expect(startKin.phase).toBe("intake");
    expect(startKin.evictAlertPulse).toBe(0);
    expect(startKin.agvMode).toBe("dock-stage");
    expect(startKin.agvX).toBeCloseTo(4.88, 1);
    expect(startKin.secondaryPodVisible).toBe(true);

    // Advance 82% into Phase 1 so Crane Alpha locks & lifts lead pod
    for (let i = 0; i < Math.round((PHASE_DURATION_SECONDS * 0.82) / 0.05); i++) {
      state = stepClusterActivity(state, 0.05, true);
    }
    const lockKin = evaluateClusterKinematics(state);
    expect(lockKin.trolleyX).toBeCloseTo(-4.68, 1);
    expect(lockKin.bridgeZ).toBeCloseTo(2.64, 1);
    expect(lockKin.carriedPodVisible).toBe(true);
    expect(lockKin.intakeQueueActive[1]).toBe(false);
    expect(lockKin.beamIntensity).toBeGreaterThan(0.7);
    expect(lockKin.agvLiftHeight).toBeGreaterThan(0.35);
    expect(lockKin.thermalScanIntensity).toBeGreaterThan(0.5);
  });

  it("evaluates Phase 2 (binpack): Dual cranes pack GPU pods while AGV elevates scissor-lift & extends rack-loader fork", () => {
    let state = createClusterActivityState("binpack", false);
    // ~24% into phase — right where Guided Tour Stop 01 frames AGV & Kiosk
    for (let i = 0; i < Math.round((PHASE_DURATION_SECONDS * 0.24) / 0.05); i++) {
      state = stepClusterActivity(state, 0.05, true);
    }
    const handoffKin = evaluateClusterKinematics(state);
    expect(handoffKin.carriedPodVisible).toBe(true);
    expect(handoffKin.secondaryPodVisible).toBe(true);
    expect(handoffKin.agvMode).toBe("rack-handoff");
    expect(handoffKin.agvLiftHeight).toBeGreaterThan(0.65);
    expect(handoffKin.agvForkExtend).toBeGreaterThan(0.35);
    expect(handoffKin.agvX).toBeGreaterThan(4.2);
    expect(handoffKin.trolleyX).toBeGreaterThan(-4.0);
    expect(handoffKin.trolleyX).toBeLessThan(0.0);
    expect(handoffKin.beamIntensity).toBeGreaterThan(0.8);

    // Past seating (~88% into phase): AGV has rolled along aisle to Rack-03 B200 bay, Crane Alpha retracted
    for (let i = 0; i < Math.round((PHASE_DURATION_SECONDS * 0.64) / 0.05); i++) {
      state = stepClusterActivity(state, 0.05, true);
    }
    const postSeatKin = evaluateClusterKinematics(state);
    expect(postSeatKin.carriedPodVisible).toBe(false);
    expect(postSeatKin.clawOpen).toBeGreaterThan(0.5);
    expect(postSeatKin.agvX).toBeLessThan(2.5);
    expect(postSeatKin.packEfficiencyPct).toBeGreaterThan(94);
  });

  it("evaluates Phase 3 (evict): triggers amber warning beacon on A1, rescues pod with Crane Alpha & AGV intercept", () => {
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
    expect(evictKin.agvMode).toBe("evict-intercept");
    expect(evictKin.agvX).toBeLessThan(0.0);
    expect(evictKin.agvForkExtend).toBeGreaterThan(0.25);
    expect(evictKin.thermalScanIntensity).toBe(1.0);
    expect(evictKin.evictArcProgress).toBeGreaterThan(0.2);
    expect(evictKin.evictArcProgress).toBeLessThan(0.9);
  });

  it("evaluates Phase 4 (optimal): illuminates Emerald Crown Seal at 99.2% while AGV docks cleanly beside kiosk", () => {
    let state = createClusterActivityState("optimal", false);
    for (let i = 0; i < Math.round((PHASE_DURATION_SECONDS * 0.5) / 0.05); i++) {
      state = stepClusterActivity(state, 0.05, true);
    }
    const optKin = evaluateClusterKinematics(state);
    expect(optKin.trolleyX).toBeCloseTo(0.0, 2);
    expect(optKin.secondaryTrolleyX).toBeCloseTo(2.72, 2);
    expect(optKin.carriedPodVisible).toBe(false);
    expect(optKin.secondaryPodVisible).toBe(false);
    expect(optKin.evictAlertPulse).toBe(0);
    expect(optKin.crownSealGlow).toBeGreaterThan(0.7);
    expect(optKin.packEfficiencyPct).toBeCloseTo(99.2, 1);
    expect(optKin.agvMode).toBe("standby-charge");
    expect(optKin.agvX).toBeCloseTo(4.88, 1);
  });

  it("enforces Wave 21C authentic non-human robotics (0 cartoon humans), 0 PointLights/clearcoat/emoji, tvt:pause-bg-webgl & EN/VI keys", () => {
    const actorsSrc = readWeb("src/graphics/livingClusterActors.ts");
    const sceneSrc = readWeb("src/components/ClusterScene3D.tsx");
    const directorSrc = readWeb("src/engines/clusterActivityDirector.ts");
    const tourSrc = readWeb("src/engines/clusterGuidedTour.ts");
    const translationsSrc = readWeb("src/i18n/translations.ts");
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const blob of [actorsSrc, sceneSrc, directorSrc, tourSrc, translationsSrc]) {
      expect(blob).not.toMatch(/new\s+THREE\.PointLight/);
      expect(blob).not.toContain("clearcoat");
      expect(blob).not.toMatch(emojiRe);
      // Zero legacy cartoon human SRE artifacts remain anywhere in the 3D pipeline or HUD
      expect(blob).not.toContain("skullMesh");
      expect(blob).not.toContain("hairCap");
      expect(blob).not.toContain("eyelids");
      expect(blob).not.toContain("sre-console");
      expect(blob).not.toContain("Principal SRE");
    }

    // Authentic Autonomous AGV Sled Shuttle + Dual Overhead Gantry Cranes + Optical Thermal-Scan Rail present
    expect(actorsSrc).toContain("AutonomousAgvSledShuttle");
    expect(actorsSrc).toContain("scissorArms");
    expect(actorsSrc).toContain("forkGroup");
    expect(actorsSrc).toContain("bridgeBetaGroup");
    expect(actorsSrc).toContain("thermalRailGroup");
    expect(sceneSrc).toContain("tvt:pause-bg-webgl");

    // Complete bilingual EN/VI phase & tour keys
    expect(Object.keys(TRANSLATIONS.en.activity.phases)).toEqual([
      ...CLUSTER_ACTIVITY_PHASES,
    ]);
    expect(Object.keys(TRANSLATIONS.vi.activity.phases)).toEqual([
      ...CLUSTER_ACTIVITY_PHASES,
    ]);
    expect(TRANSLATIONS.en.activity.phases.binpack.label).toContain("Crane");
    expect(TRANSLATIONS.vi.activity.phases.optimal.label).toContain("99%");
    expect(TRANSLATIONS.en.tour.stops["agv-kiosk"].label).toContain("AGV");
    expect(TRANSLATIONS.vi.tour.stops["agv-kiosk"].label).toContain("AGV");
  });
});
