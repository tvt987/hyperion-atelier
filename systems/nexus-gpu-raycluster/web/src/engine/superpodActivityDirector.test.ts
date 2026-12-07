import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  clampDirectorDt,
  CONSOLE_OFFSET_X,
  DEFAULT_PHASE_DURATION_SEC,
  MAX_DIRECTOR_DT,
  RACK2_HOT_BLADE_Y,
  ROBOT_RAIL_Z,
  SUPERPOD_ACTIVITY_PHASES,
  SUPERPOD_PHASE_CONFIGS,
  SUPERPOD_RACK_XS,
  SuperPodActivityDirector,
} from "./superpodActivityDirector";

const WEB_ROOT = resolve(__dirname, "../..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");

describe("Wave 21C Autonomous NVL72 SuperPOD Robotics Activity Director & Kinematics", () => {
  it("defines all 4 distinct SuperPOD Living World phases with authentic robotics choreography configs", () => {
    expect(SUPERPOD_ACTIVITY_PHASES).toEqual([
      "tensor_train",
      "ring_allreduce",
      "hot_spare_swap",
      "goodput_lock",
    ]);

    expect(SUPERPOD_PHASE_CONFIGS.tensor_train.stepNumber).toBe(1);
    expect(SUPERPOD_PHASE_CONFIGS.tensor_train.robotMode).toBe("aisle_patrol");
    expect(SUPERPOD_PHASE_CONFIGS.tensor_train.droneScanIntensity).toBeGreaterThan(0.4);

    expect(SUPERPOD_PHASE_CONFIGS.ring_allreduce.stepNumber).toBe(2);
    expect(SUPERPOD_PHASE_CONFIGS.ring_allreduce.shuttleSpeedMultiplier).toBeGreaterThan(2.0);
    expect(SUPERPOD_PHASE_CONFIGS.ring_allreduce.robotMode).toBe("optical_align");

    expect(SUPERPOD_PHASE_CONFIGS.hot_spare_swap.stepNumber).toBe(3);
    expect(SUPERPOD_PHASE_CONFIGS.hot_spare_swap.robotMode).toBe("blade_extract_swap");
    expect(SUPERPOD_PHASE_CONFIGS.hot_spare_swap.robotAnchorX).toBe(SUPERPOD_RACK_XS[2]);
    expect(SUPERPOD_PHASE_CONFIGS.hot_spare_swap.rackAlarmIndex).toBe(2);
    expect(SUPERPOD_PHASE_CONFIGS.hot_spare_swap.hotSpareRackIndex).toBe(3);
    expect(SUPERPOD_PHASE_CONFIGS.hot_spare_swap.droneScanIntensity).toBe(1.0);
    expect(SUPERPOD_PHASE_CONFIGS.hot_spare_swap.cduFlowRateTarget).toBe(1.0);

    expect(SUPERPOD_PHASE_CONFIGS.goodput_lock.stepNumber).toBe(4);
    expect(SUPERPOD_PHASE_CONFIGS.goodput_lock.robotMode).toBe("goodput_verify");
    expect(SUPERPOD_PHASE_CONFIGS.goodput_lock.goodputHaloIntensity).toBe(1.0);
  });

  it("strictly clamps dt to [0, 0.05] for invalid, negative, and huge lag spikes", () => {
    expect(clampDirectorDt(-1.5)).toBe(0);
    expect(clampDirectorDt(0)).toBe(0);
    expect(clampDirectorDt(Number.NaN)).toBe(0);
    expect(clampDirectorDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampDirectorDt(0.016)).toBeCloseTo(0.016, 6);
    expect(clampDirectorDt(3.2)).toBe(MAX_DIRECTOR_DT);
    expect(MAX_DIRECTOR_DT).toBe(0.05);
  });

  it("auto-cycles cleanly across all 4 phases and fires phase advance callback", () => {
    const onAdvance = vi.fn();
    const director = new SuperPodActivityDirector({
      initialPhase: "tensor_train",
      autoCycle: true,
      phaseDurationSec: 2.0,
      onPhaseAutoAdvance: onAdvance,
    });

    expect(director.getPhase()).toBe("tensor_train");
    expect(director.getAutoCycle()).toBe(true);

    // Step 45 frames at 0.05s = 2.25s -> advances to ring_allreduce
    for (let i = 0; i < 45; i++) {
      director.step(0.05);
    }
    expect(director.getPhase()).toBe("ring_allreduce");
    expect(onAdvance).toHaveBeenCalledWith("ring_allreduce");

    // Step another 45 frames -> hot_spare_swap
    for (let i = 0; i < 45; i++) {
      director.step(0.05);
    }
    expect(director.getPhase()).toBe("hot_spare_swap");

    // Step another 45 frames -> goodput_lock
    for (let i = 0; i < 45; i++) {
      director.step(0.05);
    }
    expect(director.getPhase()).toBe("goodput_lock");

    // Wrap back around to tensor_train
    for (let i = 0; i < 45; i++) {
      director.step(0.05);
    }
    expect(director.getPhase()).toBe("tensor_train");
    expect(onAdvance).toHaveBeenCalledTimes(4);
  });

  it("supports manual phase selection disabling auto-cycle and respects paused/reducedMotion flags", () => {
    const director = new SuperPodActivityDirector({
      initialPhase: "tensor_train",
      autoCycle: true,
      phaseDurationSec: DEFAULT_PHASE_DURATION_SEC,
    });

    director.setPhase("hot_spare_swap", true);
    expect(director.getPhase()).toBe("hot_spare_swap");
    expect(director.getAutoCycle()).toBe(false);

    // When paused, totalTimeSec, shuttlePhase & cduFlowPhase freeze completely
    const snapBeforePause = { ...director.step(0.016, { isPlaying: true }) };
    const snapPaused = director.step(0.05, { isPlaying: false });
    expect(snapPaused.totalTimeSec).toBe(snapBeforePause.totalTimeSec);
    expect(snapPaused.shuttlePhase).toBe(snapBeforePause.shuttlePhase);
    expect(snapPaused.cduFlowPhase).toBe(snapBeforePause.cduFlowPhase);

    // Reduced motion slows animation advancement safely
    const beforeReduced = director.getSnapshot().totalTimeSec;
    director.step(0.05, { isPlaying: true, reducedMotion: true });
    expect(director.getSnapshot().totalTimeSec - beforeReduced).toBeCloseTo(0.01, 5);
  });

  it("drives Rail-Mounted Blade-Swapper Robot patrol, coupled Telemetry Console, active IR Quadcopter sweep, and CDU Flow Gauges smoothly", () => {
    const director = new SuperPodActivityDirector({
      initialPhase: "tensor_train",
      autoCycle: false,
    });

    let wheelMoved = false;
    let lidarSpun = false;
    let impellerSpun = false;
    let cduFlowAdvanced = false;

    for (let i = 0; i < 160; i++) {
      const kin = director.step(0.05);
      // Stays strictly on the foreground precision floor rail, clear of swinging rack doors
      expect(kin.robotZ).toBe(ROBOT_RAIL_Z);
      expect(kin.robotX).toBeGreaterThanOrEqual(-4.5);
      expect(kin.robotX).toBeLessThanOrEqual(3.4);
      // Coupled telemetry console tracks right alongside Blade-Swapper Robot
      expect(Math.abs(kin.consoleX - (kin.robotX + CONSOLE_OFFSET_X))).toBeLessThan(0.5);
      // Active IR laser-thermography cone scans racks during patrol
      expect(kin.droneScanIntensity).toBeGreaterThan(0.4);
      if (Math.abs(kin.robotWheelSpin) > 0.2) wheelMoved = true;
      if (kin.robotLidarAngle > 2.0) lidarSpun = true;
      if (kin.cduImpellerAngle > 3.0) impellerSpun = true;
      if (kin.cduFlowPhase > 1.0) cduFlowAdvanced = true;
    }

    expect(wheelMoved).toBe(true);
    expect(lidarSpun).toBe(true);
    expect(impellerSpun).toBe(true);
    expect(cduFlowAdvanced).toBe(true);
  });

  it("docks Blade-Swapper Robot at RACK-02, extends telescopic mast & hydraulic forks to extract 89C blade and insert cold spare during Hot-Spare Swap, then crowns Goodput Halo in Phase 4", () => {
    const director = new SuperPodActivityDirector({
      initialPhase: "tensor_train",
      autoCycle: false,
    });

    // Switch to Phase 3: Hot-Spare Failover Swap
    director.setPhase("hot_spare_swap", true);

    const observedStages = new Set<string>();
    let maxHotPull = 0;
    let maxColdInsert = 0;
    let maxForkExtend = 0;

    // Run full 6.0s swap cycle (120 frames @ 0.05s)
    for (let i = 0; i < 120; i++) {
      const kin = director.step(0.05);
      observedStages.add(kin.robotSwapStage);
      maxHotPull = Math.max(maxHotPull, kin.robotHotBladePull);
      maxColdInsert = Math.max(maxColdInsert, kin.robotColdSpareInsert);
      maxForkExtend = Math.max(maxForkExtend, kin.robotForkExtend);
    }

    const swapSnap = director.getSnapshot();
    expect(Math.abs(swapSnap.robotX - SUPERPOD_RACK_XS[2])).toBeLessThan(0.15);
    expect(swapSnap.robotMastExtend).toBeGreaterThan(0.95);
    expect(Math.abs(swapSnap.robotElevatorY - RACK2_HOT_BLADE_Y)).toBeLessThan(0.45);
    expect(swapSnap.robotRailClampLocked).toBeGreaterThan(0.92);
    expect(observedStages.has("extracting_hot")).toBe(true);
    expect(observedStages.has("indexing_spare")).toBe(true);
    expect(observedStages.has("inserting_cold")).toBe(true);
    expect(maxForkExtend).toBeGreaterThan(0.85);
    expect(maxHotPull).toBeGreaterThan(0.85);
    expect(maxColdInsert).toBeGreaterThan(0.85);

    // Thermal-IR Drone locked on RACK-02 and CDU flow boosted to peak
    expect(Math.abs(swapSnap.droneX - SUPERPOD_RACK_XS[2])).toBeLessThan(1.0);
    expect(swapSnap.droneScanIntensity).toBeGreaterThan(0.92);
    expect(swapSnap.cduFlowRateNorm).toBeGreaterThan(0.92);
    expect(swapSnap.rackAlarmIntensity).toBeGreaterThan(0.92);
    expect(swapSnap.hotSpareRerouteIntensity).toBeGreaterThan(0.92);
    expect(swapSnap.goodputHaloScale).toBeLessThan(0.08);

    // Switch to Phase 4: 99.4% Goodput Lock
    director.setPhase("goodput_lock", true);
    for (let i = 0; i < 40; i++) {
      director.step(0.05);
    }
    const lockSnap = director.getSnapshot();
    expect(lockSnap.goodputHaloScale).toBeGreaterThan(0.92);
    expect(lockSnap.rackAlarmIntensity).toBeLessThan(0.08);
    expect(lockSnap.hotSpareRerouteIntensity).toBeGreaterThan(0.92);
    expect(lockSnap.robotRailClampLocked).toBeLessThan(0.1);
  });

  it("enforces Wave 21C craft invariants: ZERO human figures, ZERO THREE.PointLight, ZERO backdrop-filter, and background pause guards", () => {
    const hallSrc = readWeb("src/engine/superpodHall3dEngine.ts");
    const actorsSrc = readWeb("src/graphics/livingSuperpodActors.ts");
    const tourSrc = readWeb("src/engine/superpodGuidedTour.ts");
    const i18nSrc = readWeb("src/i18n/translations.ts");
    const cssSrc = readWeb("src/styles/cryoCopper.css");
    const runtimeSrc = readWeb("src/graphics/studioStageRuntime.ts");

    // Strictly ZERO THREE.PointLight anywhere in the 3D stage or actors
    expect(hallSrc).not.toContain("THREE.PointLight");
    expect(actorsSrc).not.toContain("THREE.PointLight");

    // Strictly ZERO backdrop-filter in CSS
    expect(cssSrc).not.toContain("backdrop-filter");

    // Wave 21C Context-Authentic Non-Human Actors: ZERO cartoon human figure or human captions
    expect(actorsSrc).not.toContain("SuperPodArchitect");
    expect(actorsSrc).not.toContain("hairCrown");
    expect(actorsSrc).not.toContain("skinMat");
    expect(actorsSrc).not.toContain("smileArc");
    expect(actorsSrc).toContain("AutonomousBladeSwapperRobot");
    expect(actorsSrc).toContain("ThermalIRQuadcopterDrone");
    expect(actorsSrc).toContain("CduLiquidCoolingFlowGauges");
    expect(tourSrc).not.toContain("AI Systems Architect");
    expect(tourSrc).not.toContain("Kỹ Sư Hệ Thống AI");
    expect(tourSrc).toContain("Hot-Spare Blade-Swapper Robot");
    expect(i18nSrc).not.toContain("Architect patrolling");
    expect(i18nSrc).not.toContain("Kỹ sư tuần tra");

    // Background WebGL pause & disposal invariants preserved
    expect(runtimeSrc).toContain("tvt:pause-bg-webgl");
    expect(runtimeSrc).toContain("document.hidden");
    expect(hallSrc).toContain("livingWorld.dispose()");
  });
});
