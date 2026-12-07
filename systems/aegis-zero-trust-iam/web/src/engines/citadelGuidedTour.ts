import type { CitadelActivityPhase } from "./citadelActivityDirector";

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export type CitadelTourStopId =
  | "gatekeeper-turrets"
  | "spiffe-vault"
  | "quarantine-airlock"
  | "citadel-overview";

export interface CitadelTourStop {
  readonly id: CitadelTourStopId;
  readonly index: number;
  readonly code: string;
  readonly phase: CitadelActivityPhase;
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly glideDurationSec: number;
  readonly dwellDurationSec: number;
  readonly orbitDriftRad: number;
}

export const CITADEL_TOUR_STOPS: readonly CitadelTourStop[] = [
  {
    id: "gatekeeper-turrets",
    index: 0,
    code: "01",
    phase: "svid-issue",
    position: [0.85, 3.45, 15.55],
    target: [2.45, 1.62, 8.75],
    glideDurationSec: 0.95,
    dwellDurationSec: 4.5,
    orbitDriftRad: 0.035,
  },
  {
    id: "spiffe-vault",
    index: 1,
    code: "02",
    phase: "mtls-verify",
    position: [4.6, 5.2, 7.8],
    target: [0.0, 2.25, 0.0],
    glideDurationSec: 1.25,
    dwellDurationSec: 4.5,
    orbitDriftRad: 0.055,
  },
  {
    id: "quarantine-airlock",
    index: 2,
    code: "03",
    phase: "rogue-trap",
    position: [-4.8, 3.8, 15.0],
    target: [-1.45, 1.52, 9.15],
    glideDurationSec: 1.2,
    dwellDurationSec: 4.8,
    orbitDriftRad: 0.04,
  },
  {
    id: "citadel-overview",
    index: 3,
    code: "04",
    phase: "citadel-lock",
    position: [0.0, 10.2, 20.8],
    target: [0.0, 1.1, 1.8],
    glideDurationSec: 1.3,
    dwellDurationSec: 4.8,
    orbitDriftRad: 0.03,
  },
] as const;

export interface SphericalOffset {
  radius: number;
  phi: number;
  theta: number;
}

/**
 * Quintic C2-continuous smoothstep (zero 1st and 2nd derivatives at endpoints 0 and 1).
 */
export function smootherstepC2(t: number): number {
  if (!Number.isFinite(t) || t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Shortest signed angular delta in [-PI, +PI] so azimuthal glides never spin 300+ deg backward.
 */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  const diff = (toRad - fromRad) % (Math.PI * 2);
  if (diff > Math.PI) return diff - Math.PI * 2;
  if (diff < -Math.PI) return diff + Math.PI * 2;
  return diff;
}

export function cartesianOffsetToSpherical(
  dx: number,
  dy: number,
  dz: number,
  out: SphericalOffset,
): SphericalOffset {
  const radius = Math.max(0.001, Math.hypot(dx, dy, dz));
  const cosPhi = Math.max(-1, Math.min(1, dy / radius));
  out.radius = radius;
  out.phi = Math.acos(cosPhi);
  out.theta = Math.atan2(dx, dz);
  return out;
}

export function sphericalOffsetToCartesian(
  radius: number,
  phi: number,
  theta: number,
  target: Vec3Like,
  out: Vec3Like,
): Vec3Like {
  const sinPhi = Math.sin(phi);
  out.x = target.x + radius * sinPhi * Math.sin(theta);
  out.y = target.y + radius * Math.cos(phi);
  out.z = target.z + radius * sinPhi * Math.cos(theta);
  return out;
}

export interface GuidedTourStateSnapshot {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly stop: CitadelTourStop;
  readonly mode: "idle" | "gliding" | "dwelling";
  readonly stopProgress: number;
}

export interface CitadelGuidedTourOptions {
  readonly stops?: readonly CitadelTourStop[];
  readonly onStateChange?: (state: GuidedTourStateSnapshot) => void;
  readonly onStopEnter?: (stop: CitadelTourStop) => void;
}

/**
 * 4-Stop Guided Cinematic Camera Tour with C2 smoothstep spherical/target glides.
 *
 * - Zero per-frame allocations: writes directly into caller-provided Vec3Like buffers.
 * - Cancels gracefully on manual orbit drag, wheel zoom, or camera preset click.
 * - Syncs each viewpoint stop with the matching Living World Choreography phase.
 */
export class CitadelGuidedTour {
  private readonly stops: readonly CitadelTourStop[];
  private readonly onStateChange?: (state: GuidedTourStateSnapshot) => void;
  private readonly onStopEnter?: (stop: CitadelTourStop) => void;

  private active = false;
  private stopIndex = 0;
  private mode: "idle" | "gliding" | "dwelling" = "idle";
  private stageElapsedSec = 0;

  private readonly startTarget: Vec3Like = { x: 0, y: 1.1, z: 1.8 };
  private readonly endTarget: Vec3Like = { x: 2.95, y: 1.55, z: 8.95 };
  private readonly startSph: SphericalOffset = { radius: 18, phi: 1.1, theta: 0 };
  private readonly endSph: SphericalOffset = { radius: 6, phi: 1.2, theta: 0 };

  public constructor(options?: CitadelGuidedTourOptions) {
    this.stops = options?.stops ?? CITADEL_TOUR_STOPS;
    this.onStateChange = options?.onStateChange;
    this.onStopEnter = options?.onStopEnter;
  }

  public isActive(): boolean {
    return this.active;
  }

  public getStopIndex(): number {
    return this.stopIndex;
  }

  public getCurrentStop(): CitadelTourStop {
    return this.stops[this.stopIndex] ?? this.stops[0];
  }

  public getState(): GuidedTourStateSnapshot {
    const stop = this.getCurrentStop();
    const denom =
      this.mode === "gliding"
        ? stop.glideDurationSec
        : this.mode === "dwelling"
          ? stop.dwellDurationSec
          : 1;
    return {
      active: this.active,
      stopIndex: this.stopIndex,
      stop,
      mode: this.mode,
      stopProgress: this.active ? Math.min(1, this.stageElapsedSec / Math.max(0.01, denom)) : 0,
    };
  }

  public start(currentPos: Vec3Like, currentTarget: Vec3Like, startIndex = 0): void {
    const clampedIdx = ((startIndex % this.stops.length) + this.stops.length) % this.stops.length;
    this.active = true;
    this.beginGlideTo(clampedIdx, currentPos, currentTarget);
  }

  public goToStop(index: number, currentPos: Vec3Like, currentTarget: Vec3Like): void {
    const clampedIdx = ((index % this.stops.length) + this.stops.length) % this.stops.length;
    this.active = true;
    this.beginGlideTo(clampedIdx, currentPos, currentTarget);
  }

  public toggle(currentPos: Vec3Like, currentTarget: Vec3Like): boolean {
    if (this.active) {
      this.cancel();
      return false;
    }
    this.start(currentPos, currentTarget, 0);
    return true;
  }

  public cancel(): void {
    if (!this.active && this.mode === "idle") return;
    this.active = false;
    this.mode = "idle";
    this.stageElapsedSec = 0;
    this.emitState();
  }

  /**
   * Advances tour camera glide/dwell and writes interpolated position & target in-place.
   * Returns true while tour controls the camera, false when idle/cancelled.
   */
  public step(
    rawDtSec: number,
    outPos: Vec3Like,
    outTarget: Vec3Like,
    reducedMotion = false,
  ): boolean {
    if (!this.active) return false;

    const dt = Number.isFinite(rawDtSec) && rawDtSec > 0 ? Math.min(0.85, rawDtSec) : 0;
    const stop = this.getCurrentStop();

    if (reducedMotion) {
      outPos.x = stop.position[0];
      outPos.y = stop.position[1];
      outPos.z = stop.position[2];
      outTarget.x = stop.target[0];
      outTarget.y = stop.target[1];
      outTarget.z = stop.target[2];
      this.mode = "dwelling";
      return true;
    }

    this.stageElapsedSec += dt;

    if (this.mode === "gliding") {
      const u = Math.min(1, this.stageElapsedSec / Math.max(0.05, stop.glideDurationSec));
      const e = smootherstepC2(u);

      outTarget.x = this.startTarget.x + (this.endTarget.x - this.startTarget.x) * e;
      outTarget.y = this.startTarget.y + (this.endTarget.y - this.startTarget.y) * e;
      outTarget.z = this.startTarget.z + (this.endTarget.z - this.startTarget.z) * e;

      const radius = this.startSph.radius + (this.endSph.radius - this.startSph.radius) * e;
      const phi = this.startSph.phi + (this.endSph.phi - this.startSph.phi) * e;
      const dTheta = shortestAngleDelta(this.startSph.theta, this.endSph.theta);
      const theta = this.startSph.theta + dTheta * e;

      sphericalOffsetToCartesian(radius, phi, theta, outTarget, outPos);

      if (u >= 1) {
        this.mode = "dwelling";
        this.stageElapsedSec = 0;
        this.emitState();
      }
      return true;
    }

    // Dwelling at stop with gentle motorized jib azimuthal drift
    const dwellProgress = Math.min(1, this.stageElapsedSec / Math.max(0.1, stop.dwellDurationSec));
    const driftTheta = Math.sin(dwellProgress * Math.PI) * stop.orbitDriftRad;
    outTarget.x = this.endTarget.x;
    outTarget.y = this.endTarget.y;
    outTarget.z = this.endTarget.z;
    sphericalOffsetToCartesian(
      this.endSph.radius,
      this.endSph.phi,
      this.endSph.theta + driftTheta,
      outTarget,
      outPos,
    );

    if (this.stageElapsedSec >= stop.dwellDurationSec) {
      const nextIdx = (this.stopIndex + 1) % this.stops.length;
      this.beginGlideTo(nextIdx, outPos, outTarget);
    }

    return true;
  }

  private beginGlideTo(nextIdx: number, fromPos: Vec3Like, fromTarget: Vec3Like): void {
    this.stopIndex = nextIdx;
    this.mode = "gliding";
    this.stageElapsedSec = 0;

    const stop = this.getCurrentStop();
    this.startTarget.x = fromTarget.x;
    this.startTarget.y = fromTarget.y;
    this.startTarget.z = fromTarget.z;

    this.endTarget.x = stop.target[0];
    this.endTarget.y = stop.target[1];
    this.endTarget.z = stop.target[2];

    cartesianOffsetToSpherical(
      fromPos.x - fromTarget.x,
      fromPos.y - fromTarget.y,
      fromPos.z - fromTarget.z,
      this.startSph,
    );
    cartesianOffsetToSpherical(
      stop.position[0] - stop.target[0],
      stop.position[1] - stop.target[1],
      stop.position[2] - stop.target[2],
      this.endSph,
    );

    this.onStopEnter?.(stop);
    this.emitState();
  }

  private emitState(): void {
    this.onStateChange?.(this.getState());
  }
}
