import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  CART_OFFSET_X,
  clampDirectorDt,
  DEFAULT_PHASE_DURATION_SEC,
  MAX_DIRECTOR_DT,
  SUPERPOD_ACTIVITY_PHASES,
  SUPERPOD_PHASE_CONFIGS,
  SUPERPOD_RACK_XS,
  SuperPodActivityDirector,
  WALKWAY_CENTER_Z,
} from "./superpodActivityDirector";

const WEB_ROOT = resolve(__dirname, "../..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");

describe("Wave 18 Living World SuperPOD Activity Director & Actor Kinematics", () => {
  it("defines all 4 distinct SuperPOD Living World phases with unique choreography configs", () => {
    expect(SUPERPOD_ACTIVITY_PHASES).toEqual([
      "tensor_train",
      "ring_allreduce",
      "hot_spare_swap",
      "goodput_lock",
    ]);

    expect(SUPERPOD_PHASE_CONFIGS.tensor_train.stepNumber).toBe(1);
    expect(SUPERPOD_PHASE_CONFIGS.ring_allreduce.stepNumber).toBe(2);
    expect(SUPERPOD_PHASE_CONFIGS.ring_allreduce.shuttleSpeedMultiplier).toBeGreaterThan(2.0);
    expect(SUPERPOD_PHASE_CONFIGS.hot_spare_swap.stepNumber).toBe(3);
    expect(SUPERPOD_PHASE_CONFIGS.hot_spare_swap.rackAlarmIndex).toBe(2);
    expect(SUPERPOD_PHASE_CONFIGS.hot_spare_swap.hotSpareRackIndex).toBe(3);
    expect(SUPERPOD_PHASE_CONFIGS.hot_spare_swap.droneScanIntensity).toBe(1.0);
    expect(SUPERPOD_PHASE_CONFIGS.goodput_lock.stepNumber).toBe(4);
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

    // When paused, totalTimeSec & shuttlePhase freeze completely
    const snapBeforePause = { ...director.step(0.016, { isPlaying: true }) };
    const snapPaused = director.step(0.05, { isPlaying: false });
    expect(snapPaused.totalTimeSec).toBe(snapBeforePause.totalTimeSec);
    expect(snapPaused.shuttlePhase).toBe(snapBeforePause.shuttlePhase);

    // Reduced motion slows animation advancement safely
    const beforeReduced = director.getSnapshot().totalTimeSec;
    director.step(0.05, { isPlaying: true, reducedMotion: true });
    expect(director.getSnapshot().totalTimeSec - beforeReduced).toBeCloseTo(0.01, 5);
  });

  it("drives SuperPOD Architect patrol, front-facing gaze, blinking, and rolling Telemetry Cart smoothly", () => {
    const director = new SuperPodActivityDirector({
      initialPhase: "tensor_train",
      autoCycle: false,
    });

    let minBlink = 1;
    let maxBlink = 0;
    let wheelMoved = false;

    for (let i = 0; i < 160; i++) {
      const kin = director.step(0.05);
      // Stays strictly on the foreground inspection walkway, clear of swinging rack doors
      expect(kin.architectZ).toBe(WALKWAY_CENTER_Z);
      expect(kin.architectX).toBeGreaterThanOrEqual(-4.6);
      expect(kin.architectX).toBeLessThanOrEqual(3.2);
      // Faces 3/4 toward viewer so face, glasses & emblem stay open and readable
      expect(kin.architectFacingY).toBeGreaterThan(-0.3);
      expect(kin.architectFacingY).toBeLessThan(0.95);
      // Rolling cart tracks right alongside Architect
      expect(Math.abs(kin.cartX - (kin.architectX + CART_OFFSET_X))).toBeLessThan(0.5);
      minBlink = Math.min(minBlink, kin.architectBlink);
      maxBlink = Math.max(maxBlink, kin.architectBlink);
      if (Math.abs(kin.cartWheelSpin) > 0.1) {
        wheelMoved = true;
      }
    }

    expect(minBlink).toBe(0);
    expect(maxBlink).toBeGreaterThan(0.4);
    expect(wheelMoved).toBe(true);
  });

  it("swoops autonomous thermal drone directly over degraded Rack 2 with active scan beam during Hot-Spare Swap and crowns Goodput Halo in Phase 4", () => {
    const director = new SuperPodActivityDirector({
      initialPhase: "tensor_train",
      autoCycle: false,
    });

    // Switch to Phase 3: Hot-Spare Failover
    director.setPhase("hot_spare_swap", true);
    for (let i = 0; i < 40; i++) {
      director.step(0.05);
    }
    const swapSnap = director.getSnapshot();
    expect(Math.abs(swapSnap.droneX - SUPERPOD_RACK_XS[2])).toBeLessThan(0.35);
    expect(swapSnap.droneScanIntensity).toBeGreaterThan(0.92);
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
  });

  it("enforces Wave 18 craft invariants: ZERO THREE.PointLight, ZERO backdrop-filter, back-tilted hair, and background pause guards", () => {
    const hallSrc = readWeb("src/engine/superpodHall3dEngine.ts");
    const actorsSrc = readWeb("src/graphics/livingSuperpodActors.ts");
    const cssSrc = readWeb("src/styles/cryoCopper.css");
    const runtimeSrc = readWeb("src/graphics/studioStageRuntime.ts");

    // Strictly ZERO THREE.PointLight anywhere in the 3D stage or actors
    expect(hallSrc).not.toContain("THREE.PointLight");
    expect(actorsSrc).not.toContain("THREE.PointLight");

    // Strictly ZERO backdrop-filter in CSS
    expect(cssSrc).not.toContain("backdrop-filter");

    // Hair strictly back-tilted (thetaLength <= 0.5*PI, negative rotation.x, negative z)
    expect(actorsSrc).toContain("Math.PI * 0.46");
    expect(actorsSrc).toContain("hairCrown.rotation.x = -0.6");
    expect(actorsSrc).toContain("hairCrown.position.set(0, 0.032, -0.048)");

    // Background WebGL pause & disposal invariants preserved
    expect(runtimeSrc).toContain("tvt:pause-bg-webgl");
    expect(runtimeSrc).toContain("document.hidden");
    expect(hallSrc).toContain("livingWorld.dispose()");
  });
});
