import * as THREE from 'three';
import type { NeuroActivityPhaseId } from './neuroActivityDirector';

export type NeuroTourStopId =
  | 'scientist_console'
  | 'motor_cortex'
  | 'bionic_hand'
  | 'studio_overview';

export interface NeuroTourStop {
  readonly id: NeuroTourStopId;
  readonly order: number;
  readonly code: string;
  readonly pos: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly linkedPhase: NeuroActivityPhaseId;
  readonly glideDurationSec: number;
  readonly dwellDurationSec: number;
}

export interface NeuroTourStepResult {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly stop: NeuroTourStop;
  readonly stage: 'idle' | 'gliding' | 'dwelling';
  readonly stopProgress: number;
  readonly overallProgress: number;
  readonly enteredNewStop: boolean;
}

/**
 * 4 Bespoke Guided Cinematic Camera Tour Viewpoints across the Living Neuro-BCI Studio.
 * Coordinates are calibrated against buildNeuroCortexScene.ts & livingNeuroActors.ts
 * so every stop frames its subject heroically with zero geometry clipping.
 */
export const NEURO_TOUR_STOPS: readonly NeuroTourStop[] = [
  {
    id: 'scientist_console',
    order: 1,
    code: '01',
    pos: [0.04, 0.62, 3.62],
    target: [-1.62, -0.14, 1.02],
    linkedPhase: 'spike_listen',
    glideDurationSec: 1.05,
    dwellDurationSec: 3.4,
  },
  {
    id: 'motor_cortex',
    order: 2,
    code: '02',
    pos: [1.92, 1.72, 2.02],
    target: [0.18, 0.34, 0.04],
    linkedPhase: 'kalman_decode',
    glideDurationSec: 1.75,
    dwellDurationSec: 3.4,
  },
  {
    id: 'bionic_hand',
    order: 3,
    code: '03',
    pos: [3.22, 0.84, 1.38],
    target: [1.56, 0.02, -0.96],
    linkedPhase: 'bionic_grasp',
    glideDurationSec: 1.75,
    dwellDurationSec: 3.6,
  },
  {
    id: 'studio_overview',
    order: 4,
    code: '04',
    pos: [4.18, 1.88, 4.46],
    target: [-0.04, -0.04, 0.02],
    linkedPhase: 'closed_loop',
    glideDurationSec: 1.75,
    dwellDurationSec: 3.8,
  },
] as const;

export const MAX_TOUR_DT_SEC = 0.65;

/**
 * C2-continuous quintic smootherstep: f(0)=0, f(1)=1, f'(0)=f'(1)=0, f''(0)=f''(1)=0.
 * Eliminates velocity and acceleration jerks on cinematic camera glides.
 */
export function smoothstepC2(rawT: number): number {
  if (!Number.isFinite(rawT) || rawT <= 0) return 0;
  if (rawT >= 1) return 1;
  return rawT * rawT * rawT * (rawT * (rawT * 6 - 15) + 10);
}

/**
 * Shortest-arc angular delta in (-PI, PI] for smooth orbital camera azimuth sweeps.
 */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  const diff = toRad - fromRad;
  return Math.atan2(Math.sin(diff), Math.cos(diff));
}

interface SphericalPose {
  radius: number;
  phi: number;
  theta: number;
}

function writeSphericalOffset(
  pos: THREE.Vector3,
  target: THREE.Vector3,
  out: SphericalPose,
): void {
  const dx = pos.x - target.x;
  const dy = pos.y - target.y;
  const dz = pos.z - target.z;
  const radius = Math.max(0.25, Math.hypot(dx, dy, dz));
  const cosPhi = Math.max(-1, Math.min(1, dy / radius));
  out.radius = radius;
  out.phi = Math.acos(cosPhi);
  out.theta = Math.atan2(dx, dz);
}

/**
 * Wave 19E 4-Stop Guided Cinematic Camera Tour Controller.
 * Interpolates target + spherical camera offset via C2 smoothstep with ZERO per-frame allocations.
 * Orbits gracefully around the central cerebral cortex without slicing through geometry.
 */
export class NeuroGuidedTourController {
  private active = false;
  private stopIndex = 0;
  private stage: 'idle' | 'gliding' | 'dwelling' = 'idle';
  private stageElapsedSec = 0;

  // Pre-allocated mutable state (zero per-frame allocations)
  private readonly fromTarget = new THREE.Vector3();
  private readonly toTarget = new THREE.Vector3();
  private readonly toPos = new THREE.Vector3();
  private readonly fromSpherical: SphericalPose = { radius: 5, phi: 1.2, theta: 0.7 };
  private readonly toSpherical: SphericalPose = { radius: 5, phi: 1.2, theta: 0.7 };

  public isActive(): boolean {
    return this.active;
  }

  public getStopIndex(): number {
    return this.stopIndex;
  }

  public getCurrentStop(): NeuroTourStop {
    return NEURO_TOUR_STOPS[this.stopIndex];
  }

  public start(
    currentPos: THREE.Vector3,
    currentTarget: THREE.Vector3,
    startStopIndex = 0,
  ): NeuroTourStop {
    const safeIdx =
      ((startStopIndex % NEURO_TOUR_STOPS.length) + NEURO_TOUR_STOPS.length) %
      NEURO_TOUR_STOPS.length;
    this.active = true;
    this.beginGlideTo(safeIdx, currentPos, currentTarget);
    return NEURO_TOUR_STOPS[this.stopIndex];
  }

  public jumpToStop(
    nextIndex: number,
    currentPos: THREE.Vector3,
    currentTarget: THREE.Vector3,
  ): NeuroTourStop {
    return this.start(currentPos, currentTarget, nextIndex);
  }

  public nextStop(currentPos: THREE.Vector3, currentTarget: THREE.Vector3): NeuroTourStop {
    return this.start(currentPos, currentTarget, this.stopIndex + 1);
  }

  public cancel(): void {
    this.active = false;
    this.stage = 'idle';
    this.stageElapsedSec = 0;
  }

  /**
   * Advances tour clock and writes smooth C2 spherical camera pose into outPos/outTarget.
   */
  public step(
    rawDtSec: number,
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3,
  ): NeuroTourStepResult {
    const stop = NEURO_TOUR_STOPS[this.stopIndex];
    if (!this.active) {
      return {
        active: false,
        stopIndex: this.stopIndex,
        stop,
        stage: 'idle',
        stopProgress: 0,
        overallProgress: 0,
        enteredNewStop: false,
      };
    }

    const dt =
      Number.isFinite(rawDtSec) && rawDtSec > 0
        ? Math.min(rawDtSec, MAX_TOUR_DT_SEC)
        : 0;
    this.stageElapsedSec += dt;

    let enteredNewStop = false;

    if (this.stage === 'gliding') {
      const u = Math.min(1, this.stageElapsedSec / Math.max(0.05, stop.glideDurationSec));
      const ease = smoothstepC2(u);

      this.evaluateSphericalPose(ease, outPos, outTarget);

      if (u >= 1) {
        this.stage = 'dwelling';
        this.stageElapsedSec = 0;
      }
    } else if (this.stage === 'dwelling') {
      // Gentle cinematic micro-drift during dwell so scene feels alive while holding focus
      const dwellRatio = Math.min(1, this.stageElapsedSec / Math.max(0.1, stop.dwellDurationSec));
      const driftTheta = Math.sin(dwellRatio * Math.PI) * 0.045;
      this.evaluateSphericalPose(1, outPos, outTarget, driftTheta);

      if (this.stageElapsedSec >= stop.dwellDurationSec) {
        const nextIdx = (this.stopIndex + 1) % NEURO_TOUR_STOPS.length;
        this.beginGlideTo(nextIdx, outPos, outTarget);
        enteredNewStop = true;
      }
    }

    const activeStop = NEURO_TOUR_STOPS[this.stopIndex];
    const totalStopDur = activeStop.glideDurationSec + activeStop.dwellDurationSec;
    const stopElapsed =
      this.stage === 'gliding'
        ? this.stageElapsedSec
        : activeStop.glideDurationSec + this.stageElapsedSec;
    const stopProgress = Math.max(0, Math.min(1, stopElapsed / Math.max(0.1, totalStopDur)));
    const overallProgress = (this.stopIndex + stopProgress) / NEURO_TOUR_STOPS.length;

    return {
      active: this.active,
      stopIndex: this.stopIndex,
      stop: activeStop,
      stage: this.stage,
      stopProgress,
      overallProgress,
      enteredNewStop,
    };
  }

  private beginGlideTo(
    nextIndex: number,
    originPos: THREE.Vector3,
    originTarget: THREE.Vector3,
  ): void {
    this.stopIndex = nextIndex;
    this.stage = 'gliding';
    this.stageElapsedSec = 0;

    const dest = NEURO_TOUR_STOPS[nextIndex];
    this.fromTarget.copy(originTarget);
    this.toTarget.set(dest.target[0], dest.target[1], dest.target[2]);
    this.toPos.set(dest.pos[0], dest.pos[1], dest.pos[2]);

    writeSphericalOffset(originPos, this.fromTarget, this.fromSpherical);
    writeSphericalOffset(this.toPos, this.toTarget, this.toSpherical);
  }

  private evaluateSphericalPose(
    ease: number,
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3,
    extraTheta = 0,
  ): void {
    outTarget.lerpVectors(this.fromTarget, this.toTarget, ease);

    const radius =
      this.fromSpherical.radius + (this.toSpherical.radius - this.fromSpherical.radius) * ease;
    const phi =
      this.fromSpherical.phi + (this.toSpherical.phi - this.fromSpherical.phi) * ease;
    const dTheta = shortestAngleDelta(this.fromSpherical.theta, this.toSpherical.theta);
    const theta = this.fromSpherical.theta + dTheta * ease + extraTheta;

    const sinPhi = Math.sin(phi);
    outPos.set(
      outTarget.x + radius * sinPhi * Math.sin(theta),
      outTarget.y + radius * Math.cos(phi),
      outTarget.z + radius * sinPhi * Math.cos(theta),
    );
  }
}
