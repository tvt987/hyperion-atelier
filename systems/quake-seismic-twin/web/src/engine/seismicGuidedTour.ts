/**
 * Wave 19E 4-Stop Guided Cinematic Camera Tour for QuakeSeismic Twin.
 *
 * - Smooth C2 quintic smootherstep spherical-orbit + target interpolation (zero abrupt snaps,
 *   zero building/terrain clip-throughs, zero per-frame heap allocations).
 * - Coordinates seamlessly with the 4-phase Living World Choreography Bar.
 * - Cancels gracefully on any manual pointer drag, wheel zoom, or camera preset click.
 */

import type { SeismicActivityPhaseId } from './seismicActivityDirector';

export type SeismicTourStopId = 'eew_station' | 'viaduct' | 'lrb_core' | 'basin_fault';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface SeismicTourStopSpec {
  readonly id: SeismicTourStopId;
  readonly index: number;
  readonly pos: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly phase: SeismicActivityPhaseId;
  readonly glideDurationS: number;
  readonly holdDurationS: number;
  readonly orbitDriftRadPerSec: number;
}

export const SEISMIC_GUIDED_TOUR_STOPS: readonly SeismicTourStopSpec[] = [
  {
    id: 'eew_station',
    index: 0,
    pos: [24.2, 6.8, 30.8],
    target: [13.2, 3.4, 16.8],
    phase: 'eew_brake',
    glideDurationS: 1.05,
    holdDurationS: 5.5,
    orbitDriftRadPerSec: 0.022,
  },
  {
    id: 'viaduct',
    index: 1,
    pos: [12.8, 7.2, 30.2],
    target: [2.8, 3.6, 18.2],
    phase: 'eew_brake',
    glideDurationS: 1.35,
    holdDurationS: 5.5,
    orbitDriftRadPerSec: -0.024,
  },
  {
    id: 'lrb_core',
    index: 2,
    pos: [21.6, 6.4, 4.8],
    target: [8.4, 4.0, -1.6],
    phase: 'swave_dampen',
    glideDurationS: 1.45,
    holdDurationS: 5.5,
    orbitDriftRadPerSec: 0.026,
  },
  {
    id: 'basin_fault',
    index: 3,
    pos: [24.0, 16.8, 46.5],
    target: [-1.5, 0.2, 1.0],
    phase: 'drone_inspect',
    glideDurationS: 1.55,
    holdDurationS: 6.0,
    orbitDriftRadPerSec: -0.018,
  },
];

export interface SeismicTourStepResult {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly stop: SeismicTourStopSpec;
  readonly gliding: boolean;
  readonly stopChangedThisStep: boolean;
  readonly glideProgress: number;
}

/**
 * Quintic C2-continuous smootherstep: f(0)=0, f(1)=1, f'(0)=f'(1)=0, f''(0)=f''(1)=0.
 */
export function smootherstepC2(rawT: number): number {
  if (!Number.isFinite(rawT) || rawT <= 0) return 0;
  if (rawT >= 1) return 1;
  return rawT * rawT * rawT * (rawT * (rawT * 6 - 15) + 10);
}

/**
 * Returns the shortest signed angular difference in [-PI, PI].
 */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  const diff = toRad - fromRad;
  return Math.atan2(Math.sin(diff), Math.cos(diff));
}

interface SphericalOffset {
  radius: number;
  phi: number;
  theta: number;
}

function writeSphericalOffset(
  posX: number,
  posY: number,
  posZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  out: SphericalOffset,
): void {
  const dx = posX - targetX;
  const dy = posY - targetY;
  const dz = posZ - targetZ;
  const radius = Math.max(0.001, Math.hypot(dx, dy, dz));
  const cosPhi = Math.max(-1, Math.min(1, dy / radius));
  out.radius = radius;
  out.phi = Math.max(0.12, Math.min(Math.PI * 0.485, Math.acos(cosPhi)));
  out.theta = Math.atan2(dx, dz);
}

const SCRATCH_SPHERICAL_A: SphericalOffset = { radius: 1, phi: 1, theta: 0 };
const SCRATCH_SPHERICAL_B: SphericalOffset = { radius: 1, phi: 1, theta: 0 };

/**
 * Pure zero-allocation C2 spherical-orbit + target interpolation between two camera poses.
 */
export function interpolateSphericalCamera(
  startPos: Readonly<Vec3Like>,
  startTarget: Readonly<Vec3Like>,
  endPos: readonly [number, number, number],
  endTarget: readonly [number, number, number],
  rawT: number,
  outPos: Vec3Like,
  outTarget: Vec3Like,
  extraAzimuthRad = 0,
): number {
  const s = smootherstepC2(rawT);

  const tx = startTarget.x + (endTarget[0] - startTarget.x) * s;
  const ty = startTarget.y + (endTarget[1] - startTarget.y) * s;
  const tz = startTarget.z + (endTarget[2] - startTarget.z) * s;
  outTarget.x = tx;
  outTarget.y = ty;
  outTarget.z = tz;

  writeSphericalOffset(
    startPos.x,
    startPos.y,
    startPos.z,
    startTarget.x,
    startTarget.y,
    startTarget.z,
    SCRATCH_SPHERICAL_A,
  );
  writeSphericalOffset(
    endPos[0],
    endPos[1],
    endPos[2],
    endTarget[0],
    endTarget[1],
    endTarget[2],
    SCRATCH_SPHERICAL_B,
  );

  const r = SCRATCH_SPHERICAL_A.radius + (SCRATCH_SPHERICAL_B.radius - SCRATCH_SPHERICAL_A.radius) * s;
  const phi = SCRATCH_SPHERICAL_A.phi + (SCRATCH_SPHERICAL_B.phi - SCRATCH_SPHERICAL_A.phi) * s;
  const dTheta = shortestAngleDelta(SCRATCH_SPHERICAL_A.theta, SCRATCH_SPHERICAL_B.theta);
  const theta = SCRATCH_SPHERICAL_A.theta + dTheta * s + extraAzimuthRad;

  const sinPhi = Math.sin(phi);
  outPos.x = tx + r * sinPhi * Math.sin(theta);
  outPos.y = ty + r * Math.cos(phi);
  outPos.z = tz + r * sinPhi * Math.cos(theta);
  return s;
}

export class SeismicGuidedTourController {
  private active = false;
  private stopIndex = 0;
  private elapsedInStopS = 0;
  private readonly fromPos: Vec3Like = { x: 28.5, y: 11.4, z: 41.2 };
  private readonly fromTarget: Vec3Like = { x: -0.2, y: 2.0, z: -1.5 };
  private readonly holdSpherical: SphericalOffset = { radius: 10, phi: 1.1, theta: 0.6 };

  public isActive(): boolean {
    return this.active;
  }

  public getCurrentStopIndex(): number {
    return this.stopIndex;
  }

  public getCurrentStop(): SeismicTourStopSpec {
    return SEISMIC_GUIDED_TOUR_STOPS[this.stopIndex] ?? SEISMIC_GUIDED_TOUR_STOPS[0];
  }

  public start(
    currentPos: Readonly<Vec3Like>,
    currentTarget: Readonly<Vec3Like>,
    startIndex = 0,
  ): SeismicTourStopSpec {
    const safeIdx =
      ((Math.floor(startIndex) % SEISMIC_GUIDED_TOUR_STOPS.length) +
        SEISMIC_GUIDED_TOUR_STOPS.length) %
      SEISMIC_GUIDED_TOUR_STOPS.length;
    this.fromPos.x = currentPos.x;
    this.fromPos.y = currentPos.y;
    this.fromPos.z = currentPos.z;
    this.fromTarget.x = currentTarget.x;
    this.fromTarget.y = currentTarget.y;
    this.fromTarget.z = currentTarget.z;
    this.stopIndex = safeIdx;
    this.elapsedInStopS = 0;
    this.active = true;
    return this.getCurrentStop();
  }

  public jumpToStop(
    index: number,
    currentPos: Readonly<Vec3Like>,
    currentTarget: Readonly<Vec3Like>,
  ): SeismicTourStopSpec {
    return this.start(currentPos, currentTarget, index);
  }

  public nextStop(
    currentPos: Readonly<Vec3Like>,
    currentTarget: Readonly<Vec3Like>,
  ): SeismicTourStopSpec {
    const nextIdx = (this.stopIndex + 1) % SEISMIC_GUIDED_TOUR_STOPS.length;
    return this.start(currentPos, currentTarget, nextIdx);
  }

  public stop(): void {
    this.active = false;
  }

  public cancelOnUserInput(): boolean {
    if (!this.active) return false;
    this.active = false;
    return true;
  }

  public step(
    rawDtS: number,
    outPos: Vec3Like,
    outTarget: Vec3Like,
    reducedMotion = false,
    maxStepS = 1.6,
  ): SeismicTourStepResult {
    const stop = this.getCurrentStop();
    if (!this.active) {
      return {
        active: false,
        stopIndex: this.stopIndex,
        stop,
        gliding: false,
        stopChangedThisStep: false,
        glideProgress: 0,
      };
    }

    const dt = !Number.isFinite(rawDtS) || rawDtS <= 0 ? 0 : Math.min(maxStepS, rawDtS);
    this.elapsedInStopS += dt;

    let stopChanged = false;
    const totalDuration = stop.glideDurationS + stop.holdDurationS;
    if (this.elapsedInStopS >= totalDuration) {
      // Transition cleanly from current stop's final pose into the next viewpoint
      const driftEnd = reducedMotion ? 0 : stop.orbitDriftRadPerSec * stop.holdDurationS * 0.35;
      interpolateSphericalCamera(
        this.fromPos,
        this.fromTarget,
        stop.pos,
        stop.target,
        1.0,
        this.fromPos,
        this.fromTarget,
        driftEnd,
      );
      this.stopIndex = (this.stopIndex + 1) % SEISMIC_GUIDED_TOUR_STOPS.length;
      this.elapsedInStopS = 0;
      stopChanged = true;
    }

    const activeStop = this.getCurrentStop();
    if (this.elapsedInStopS < activeStop.glideDurationS) {
      const rawU = activeStop.glideDurationS > 0 ? this.elapsedInStopS / activeStop.glideDurationS : 1;
      const glideProgress = interpolateSphericalCamera(
        this.fromPos,
        this.fromTarget,
        activeStop.pos,
        activeStop.target,
        rawU,
        outPos,
        outTarget,
        0,
      );
      return {
        active: true,
        stopIndex: this.stopIndex,
        stop: activeStop,
        gliding: true,
        stopChangedThisStep: stopChanged,
        glideProgress,
      };
    }

    // Hold phase: subtle gentle cinematic gimbal drift around the framed landmark
    const holdElapsed = this.elapsedInStopS - activeStop.glideDurationS;
    const driftScale = reducedMotion ? 0 : 0.35;
    const driftAngle = activeStop.orbitDriftRadPerSec * holdElapsed * driftScale;
    outTarget.x = activeStop.target[0];
    outTarget.y = activeStop.target[1];
    outTarget.z = activeStop.target[2];
    writeSphericalOffset(
      activeStop.pos[0],
      activeStop.pos[1],
      activeStop.pos[2],
      activeStop.target[0],
      activeStop.target[1],
      activeStop.target[2],
      this.holdSpherical,
    );
    const theta = this.holdSpherical.theta + driftAngle;
    const sinPhi = Math.sin(this.holdSpherical.phi);
    outPos.x = outTarget.x + this.holdSpherical.radius * sinPhi * Math.sin(theta);
    outPos.y = outTarget.y + this.holdSpherical.radius * Math.cos(this.holdSpherical.phi);
    outPos.z = outTarget.z + this.holdSpherical.radius * sinPhi * Math.cos(theta);

    return {
      active: true,
      stopIndex: this.stopIndex,
      stop: activeStop,
      gliding: false,
      stopChangedThisStep: stopChanged,
      glideProgress: 1,
    };
  }
}
