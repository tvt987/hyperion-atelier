import * as THREE from "three";
import type { SuperPodActivityPhase } from "./superpodActivityDirector";

export type SuperPodTourStopId =
  | "blade_swapper_console"
  | "nvl72_rack_drone"
  | "infiniband_spine"
  | "superpod_overview";

export interface SuperPodTourStop {
  readonly id: SuperPodTourStopId;
  readonly index: 0 | 1 | 2 | 3;
  readonly stepNumber: 1 | 2 | 3 | 4;
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly glideDurationSec: number;
  readonly dwellDurationSec: number;
  readonly driftAzimuthRad: number;
  readonly phase: SuperPodActivityPhase;
  readonly labelEn: string;
  readonly labelVi: string;
}

export const SUPERPOD_TOUR_STOPS: readonly SuperPodTourStop[] = [
  {
    id: "blade_swapper_console",
    index: 0,
    stepNumber: 1,
    position: [2.65, 2.38, 9.35],
    target: [-0.08, 1.48, 3.68],
    glideDurationSec: 1.35,
    dwellDurationSec: 5.5,
    driftAzimuthRad: 0.042,
    phase: "tensor_train",
    labelEn: "01 Hot-Spare Blade-Swapper Robot & Telemetry Console",
    labelVi: "01 Robot Thay Blade Dự Phòng & Trạm Đo Telemetry",
  },
  {
    id: "nvl72_rack_drone",
    index: 1,
    stepNumber: 2,
    position: [5.55, 4.05, 7.65],
    target: [1.65, 2.95, 1.85],
    glideDurationSec: 2.2,
    dwellDurationSec: 5.5,
    driftAzimuthRad: -0.048,
    phase: "hot_spare_swap",
    labelEn: "02 Hydraulic Blade Swap, RACK-02 & Thermal-IR Drone",
    labelVi: "02 Robot Thay Blade RACK-02 & Drone Nhiệt Hồng Ngoại",
  },
  {
    id: "infiniband_spine",
    index: 2,
    stepNumber: 3,
    position: [-5.85, 7.52, 8.95],
    target: [0.15, 5.45, 0.25],
    glideDurationSec: 2.3,
    dwellDurationSec: 5.5,
    driftAzimuthRad: 0.052,
    phase: "ring_allreduce",
    labelEn: "03 InfiniBand Spine, NVLink Bus & CDU Flow Gauges",
    labelVi: "03 Trục Quang InfiniBand, Bus NVLink & Lưu Lượng CDU",
  },
  {
    id: "superpod_overview",
    index: 3,
    stepNumber: 4,
    position: [6.3, 5.2, 14.5],
    target: [-0.15, 2.48, 0.45],
    glideDurationSec: 2.35,
    dwellDurationSec: 5.5,
    driftAzimuthRad: -0.036,
    phase: "goodput_lock",
    labelEn: "04 Full Autonomous NVL72 SuperPOD Hall Overview",
    labelVi: "04 Toàn Cảnh Phòng Máy Tự Hành SuperPOD NVL72",
  },
] as const;

export type TourCancelReason = "none" | "user_input" | "preset_change" | "toggle_off" | "disposed";
export type TourMotionStage = "idle" | "gliding" | "dwelling";

export interface GuidedTourStatus {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly totalStops: number;
  readonly stop: SuperPodTourStop;
  readonly stage: TourMotionStage;
  readonly cancelReason: TourCancelReason;
}

export interface GuidedTourCallbacks {
  readonly onStatusChange?: (status: GuidedTourStatus) => void;
  readonly onStopEnter?: (stop: SuperPodTourStop) => void;
}

/**
 * C2-continuous quintic smoothstep (Ken Perlin's smootherstep):
 * f(0)=0, f(1)=1, f'(0)=f'(1)=0, f''(0)=f''(1)=0 (zero acceleration jerk).
 */
export function smootherstepC2(t: number): number {
  if (!Number.isFinite(t) || t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Wraps an angular delta strictly into (-PI, PI] for shortest spherical orbit arcs.
 */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  const twoPi = Math.PI * 2;
  let delta = (toRad - fromRad) % twoPi;
  if (delta > Math.PI) delta -= twoPi;
  if (delta <= -Math.PI) delta += twoPi;
  return delta;
}

export function clampTourDt(rawDtSec: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return 0;
  return rawDtSec > maxDt ? maxDt : rawDtSec;
}

interface SphericalPose {
  radius: number;
  phi: number;
  theta: number;
}

function writeSphericalOffset(pos: THREE.Vector3, target: THREE.Vector3, out: SphericalPose): void {
  const dx = pos.x - target.x;
  const dy = pos.y - target.y;
  const dz = pos.z - target.z;
  const radius = Math.max(0.05, Math.hypot(dx, dy, dz));
  const cosPhi = Math.max(-1, Math.min(1, dy / radius));
  out.radius = radius;
  out.phi = Math.acos(cosPhi);
  out.theta = Math.atan2(dx, dz);
}

function writeCartesianFromSpherical(
  target: THREE.Vector3,
  radius: number,
  phi: number,
  theta: number,
  outPos: THREE.Vector3
): void {
  const sinPhi = Math.sin(phi);
  outPos.set(
    target.x + radius * sinPhi * Math.sin(theta),
    target.y + radius * Math.cos(phi),
    target.z + radius * sinPhi * Math.cos(theta)
  );
}

/**
 * Zero-allocation 4-stop C2 smoothstep spherical/target guided camera tour controller.
 * - Glides seamlessly in spherical coordinates around NVL72 racks (never clipping cabinets).
 * - Cancels instantaneously on manual pointer drag, wheel zoom, or preset selection.
 */
export class SuperPodGuidedTourController {
  private readonly callbacks: GuidedTourCallbacks;
  private active = false;
  private stopIndex = 0;
  private stage: TourMotionStage = "idle";
  private stageElapsedSec = 0;
  private cancelReason: TourCancelReason = "none";

  // Pre-allocated scratch buffers (strictly ZERO allocations per frame)
  private readonly fromTarget = new THREE.Vector3();
  private readonly toTarget = new THREE.Vector3();
  private readonly toPos = new THREE.Vector3();
  private readonly fromSpherical: SphericalPose = { radius: 10, phi: 1.2, theta: 0 };
  private readonly toSpherical: SphericalPose = { radius: 10, phi: 1.2, theta: 0 };

  public constructor(callbacks: GuidedTourCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public isActive(): boolean {
    return this.active;
  }

  public getStatus(): GuidedTourStatus {
    return {
      active: this.active,
      stopIndex: this.stopIndex,
      totalStops: SUPERPOD_TOUR_STOPS.length,
      stop: SUPERPOD_TOUR_STOPS[this.stopIndex],
      stage: this.stage,
      cancelReason: this.cancelReason,
    };
  }

  public start(
    currentPos: THREE.Vector3,
    currentTarget: THREE.Vector3,
    startStopIndex = 0
  ): GuidedTourStatus {
    const safeIdx =
      ((Math.floor(startStopIndex) % SUPERPOD_TOUR_STOPS.length) + SUPERPOD_TOUR_STOPS.length) %
      SUPERPOD_TOUR_STOPS.length;
    this.active = true;
    this.cancelReason = "none";
    this.beginGlideToStop(safeIdx, currentPos, currentTarget);
    const status = this.getStatus();
    this.callbacks.onStatusChange?.(status);
    return status;
  }

  public cancel(reason: TourCancelReason = "user_input"): GuidedTourStatus {
    const wasActive = this.active;
    this.active = false;
    this.stage = "idle";
    this.stageElapsedSec = 0;
    this.cancelReason = reason;
    const status = this.getStatus();
    if (wasActive) {
      this.callbacks.onStatusChange?.(status);
    }
    return status;
  }

  /**
   * Advances tour kinematics by `rawDtSec` and writes updated camera `outPos` and `outTarget` in place.
   * Returns `true` when the tour actively controls the camera this frame.
   */
  public step(
    rawDtSec: number,
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3,
    reducedMotion = false,
    maxDt = 0.05
  ): boolean {
    if (!this.active) {
      return false;
    }

    const dt = clampTourDt(rawDtSec, maxDt);
    const stop = SUPERPOD_TOUR_STOPS[this.stopIndex];

    if (this.stage === "gliding") {
      this.stageElapsedSec += dt;
      const u = reducedMotion ? 1 : Math.min(1, this.stageElapsedSec / Math.max(0.1, stop.glideDurationSec));
      const s = smootherstepC2(u);

      // C2 smoothstep target interpolation
      outTarget.set(
        this.fromTarget.x + (this.toTarget.x - this.fromTarget.x) * s,
        this.fromTarget.y + (this.toTarget.y - this.fromTarget.y) * s,
        this.fromTarget.z + (this.toTarget.z - this.fromTarget.z) * s
      );

      // C2 smoothstep spherical offset interpolation along shortest azimuth arc
      const radius = this.fromSpherical.radius + (this.toSpherical.radius - this.fromSpherical.radius) * s;
      const phi = this.fromSpherical.phi + (this.toSpherical.phi - this.fromSpherical.phi) * s;
      const dTheta = shortestAngleDelta(this.fromSpherical.theta, this.toSpherical.theta);
      const theta = this.fromSpherical.theta + dTheta * s;

      writeCartesianFromSpherical(outTarget, radius, phi, theta, outPos);

      if (u >= 1) {
        this.stage = "dwelling";
        this.stageElapsedSec = 0;
        this.callbacks.onStatusChange?.(this.getStatus());
      }
      return true;
    }

    // Dwelling stage: subtle C2-eased documentary azimuth breathing drift, then advance to next stop
    this.stageElapsedSec += dt;
    const dwellRatio = Math.min(1, this.stageElapsedSec / Math.max(0.5, stop.dwellDurationSec));
    const driftWave = reducedMotion ? 0 : Math.sin(dwellRatio * Math.PI) * stop.driftAzimuthRad;

    outTarget.copy(this.toTarget);
    writeCartesianFromSpherical(
      outTarget,
      this.toSpherical.radius,
      this.toSpherical.phi,
      this.toSpherical.theta + driftWave,
      outPos
    );

    if (dwellRatio >= 1) {
      const nextIdx = (this.stopIndex + 1) % SUPERPOD_TOUR_STOPS.length;
      this.beginGlideToStop(nextIdx, outPos, outTarget);
      this.callbacks.onStatusChange?.(this.getStatus());
    }

    return true;
  }

  private beginGlideToStop(
    stopIndex: number,
    currentPos: THREE.Vector3,
    currentTarget: THREE.Vector3
  ): void {
    this.stopIndex = stopIndex;
    this.stage = "gliding";
    this.stageElapsedSec = 0;

    const stop = SUPERPOD_TOUR_STOPS[stopIndex];
    this.fromTarget.copy(currentTarget);
    this.toTarget.set(stop.target[0], stop.target[1], stop.target[2]);
    this.toPos.set(stop.position[0], stop.position[1], stop.position[2]);

    writeSphericalOffset(currentPos, currentTarget, this.fromSpherical);
    writeSphericalOffset(this.toPos, this.toTarget, this.toSpherical);

    this.callbacks.onStopEnter?.(stop);
  }
}
