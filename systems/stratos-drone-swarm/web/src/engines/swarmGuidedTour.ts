import type { SwarmActivityPhaseId } from './swarmActivityDirector';

export type SwarmTourStopId =
  | 'swarm_hive_ridge'
  | 'swarm_cbf_formation'
  | 'lidar_canyon_sweep'
  | 'tactical_overview';

export type TourStagePhase = 'idle' | 'gliding' | 'dwelling';

export type TourVec3 = readonly [number, number, number];
export type MutableTourVec3 = [number, number, number];

export interface SwarmTourStop {
  readonly id: SwarmTourStopId;
  readonly index: number;
  readonly code: string;
  readonly titleEn: string;
  readonly titleVi: string;
  readonly linkedPhase: SwarmActivityPhaseId;
  readonly position: TourVec3;
  readonly target: TourVec3;
  readonly glideDurationSec: number;
  readonly dwellDurationSec: number;
  readonly dwellOrbitRad: number;
}

export interface SwarmTourAnchors {
  readonly gcsDeckWorldY: number;
  readonly sarTargetGroundY: number;
}

export interface TourCameraFrame {
  active: boolean;
  stagePhase: TourStagePhase;
  stopIndex: number;
  stopId: SwarmTourStopId;
  progress: number;
  position: MutableTourVec3;
  target: MutableTourVec3;
}

export const MAX_TOUR_DT_SEC = 0.05;
const MIN_POLAR_RAD = 0.14;
const MAX_POLAR_RAD = Math.PI * 0.47;

/**
 * C2-continuous quintic smoothstep: f(0)=0, f(1)=1, f'(0)=f'(1)=0, f''(0)=f''(1)=0.
 * Eliminates jerk and acceleration snaps at the start and end of every camera glide.
 */
export function smoothstepC2(rawT: number): number {
  if (!Number.isFinite(rawT) || rawT <= 0) return 0;
  if (rawT >= 1) return 1;
  return rawT * rawT * rawT * (rawT * (rawT * 6 - 15) + 10);
}

/**
 * Wraps an angular delta into (-PI, PI] for shortest-arc spherical camera orbits.
 */
export function wrapDeltaAngle(deltaRad: number): number {
  let d = ((deltaRad + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

export function clampTourDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  return Math.min(MAX_TOUR_DT_SEC, rawDt);
}

export function cartesianToSphericalOffset(
  pos: TourVec3,
  target: TourVec3,
  out: MutableTourVec3,
): MutableTourVec3 {
  const dx = pos[0] - target[0];
  const dy = pos[1] - target[1];
  const dz = pos[2] - target[2];
  const radius = Math.max(1.0, Math.hypot(dx, dy, dz));
  const cosPhi = Math.max(-1, Math.min(1, dy / radius));
  const phi = Math.max(MIN_POLAR_RAD, Math.min(MAX_POLAR_RAD, Math.acos(cosPhi)));
  const theta = Math.atan2(dx, dz);
  out[0] = radius;
  out[1] = theta;
  out[2] = phi;
  return out;
}

export function sphericalOffsetToCartesian(
  target: TourVec3,
  radius: number,
  theta: number,
  phi: number,
  out: MutableTourVec3,
): MutableTourVec3 {
  const sinPhi = Math.sin(phi);
  out[0] = target[0] + radius * sinPhi * Math.sin(theta);
  out[1] = target[1] + radius * Math.cos(phi);
  out[2] = target[2] + radius * sinPhi * Math.cos(theta);
  return out;
}

/**
 * Builds the 4 bespoke Alpine Canyon SAR Guided Cinematic Camera Tour viewpoints
 * anchored dynamically to exact computed terrain & GCS deck elevations.
 */
export function buildSwarmTourStops(
  anchors: SwarmTourAnchors = { gcsDeckWorldY: 30.8, sarTargetGroundY: 10.6 },
): readonly SwarmTourStop[] {
  const deckY = anchors.gcsDeckWorldY;
  const sarY = anchors.sarTargetGroundY;

  return [
    {
      id: 'swarm_hive_ridge',
      index: 0,
      code: '01',
      titleEn: '01 Autonomous Swarm Hive & Anti-Jam Radar Ridge',
      titleVi: '01 Trạm Phóng UAV Tự Hành & Radar Chống Nhiễu',
      linkedPhase: 'swarm_launch',
      // Crisp 3/4 establishing vista framing the Autonomous Swarm-Carrier Hive Pod, Anti-Jam Phased-Array Radar, UGV Relay Rover & rising SAR drones
      position: [88.6, deckY + 6.7, 87.2],
      target: [77.6, deckY + 2.1, 67.2],
      glideDurationSec: 1.05,
      dwellDurationSec: 4.8,
      dwellOrbitRad: 0.08,
    },
    {
      id: 'swarm_cbf_formation',
      index: 1,
      code: '02',
      titleEn: '02 Quadcopter Swarm CBF Formation',
      titleVi: '02 Đội Hình UAV & Rào An Toàn CBF',
      linkedPhase: 'cbf_evade',
      // Dramatic mid-air vantage over the crimson CBF intrusion dome, cyan safety ring & banked UAV evasion
      position: [55.0, 44.5, 74.5],
      target: [24.0, 29.0, 44.5],
      glideDurationSec: 1.85,
      dwellDurationSec: 5.0,
      dwellOrbitRad: 0.14,
    },
    {
      id: 'lidar_canyon_sweep',
      index: 2,
      code: '03',
      titleEn: '03 LiDAR Canyon Sweep & UGV Laser Sync',
      titleVi: '03 Quét LiDAR Hẻm Núi & Laser UGV',
      linkedPhase: 'lidar_sar_sweep',
      // Glacial river valley vista tracking wide volumetric LiDAR cones & survivor thermal beacon
      position: [-14.0, 46.5, 62.0],
      target: [26.0, Math.max(18.0, sarY + 11.5), 36.0],
      glideDurationSec: 1.95,
      dwellDurationSec: 5.0,
      dwellOrbitRad: -0.12,
    },
    {
      id: 'tactical_overview',
      index: 3,
      code: '04',
      titleEn: '04 Tactical Airspace Overview',
      titleVi: '04 Toàn Cảnh Không Phận Chiến Thuật',
      linkedPhase: 'target_rtb',
      // Grand command overlook across entire fjord canyon, radar outpost, EW RF dome, RTB crown & fleet mesh
      position: [62.0, 96.0, 118.0],
      target: [4.0, 24.0, 12.0],
      glideDurationSec: 2.05,
      dwellDurationSec: 5.2,
      dwellOrbitRad: 0.1,
    },
  ] as const;
}

/**
 * Zero-allocation 4-Stop Guided Cinematic Camera Tour Controller.
 * Interpolates camera spherical offsets and look-at targets via C2 quintic smoothstep,
 * syncs choreography phases, and cancels gracefully on any manual user orbit/zoom input.
 */
export class SwarmGuidedTourController {
  private readonly stops: readonly SwarmTourStop[];
  private active = false;
  private stagePhase: TourStagePhase = 'idle';
  private stopIndex = 0;
  private phaseElapsedSec = 0;

  private readonly startPos: MutableTourVec3 = [84, 38, 92];
  private readonly startTarget: MutableTourVec3 = [0, 26, 0];
  private readonly startSpherical: MutableTourVec3 = [80, 0.5, 1.0];
  private readonly endSpherical: MutableTourVec3 = [80, 0.5, 1.0];
  private readonly dwellBaseSpherical: MutableTourVec3 = [80, 0.5, 1.0];
  private useDirectCraneGlide = false;
  private craneArcLift = 0;

  private readonly frame: TourCameraFrame;

  public constructor(anchors?: SwarmTourAnchors) {
    this.stops = buildSwarmTourStops(anchors);
    const first = this.stops[0];
    this.frame = {
      active: false,
      stagePhase: 'idle',
      stopIndex: 0,
      stopId: first.id,
      progress: 0,
      position: [first.position[0], first.position[1], first.position[2]],
      target: [first.target[0], first.target[1], first.target[2]],
    };
  }

  public getStops(): readonly SwarmTourStop[] {
    return this.stops;
  }

  public getCurrentStop(): SwarmTourStop {
    return this.stops[this.stopIndex] ?? this.stops[0];
  }

  public isActive(): boolean {
    return this.active;
  }

  public getStopIndex(): number {
    return this.stopIndex;
  }

  public getCurrentFrame(): Readonly<TourCameraFrame> {
    return this.frame;
  }

  public start(
    currentCamPos: TourVec3,
    currentTarget: TourVec3,
    startIndex = 0,
  ): SwarmTourStop {
    const idx = ((startIndex % this.stops.length) + this.stops.length) % this.stops.length;
    this.active = true;
    this.beginGlideToStop(idx, currentCamPos, currentTarget);
    return this.stops[idx];
  }

  public jumpToStop(
    stopIndex: number,
    currentCamPos: TourVec3,
    currentTarget: TourVec3,
  ): SwarmTourStop {
    const idx = ((stopIndex % this.stops.length) + this.stops.length) % this.stops.length;
    this.active = true;
    this.beginGlideToStop(idx, currentCamPos, currentTarget);
    return this.stops[idx];
  }

  public nextStop(currentCamPos: TourVec3, currentTarget: TourVec3): SwarmTourStop {
    return this.jumpToStop(this.stopIndex + 1, currentCamPos, currentTarget);
  }

  public prevStop(currentCamPos: TourVec3, currentTarget: TourVec3): SwarmTourStop {
    return this.jumpToStop(this.stopIndex - 1, currentCamPos, currentTarget);
  }

  /**
   * Immediately yields camera control back to the user on manual pointer drag, wheel zoom,
   * or camera preset click.
   */
  public cancel(): void {
    this.active = false;
    this.stagePhase = 'idle';
    this.phaseElapsedSec = 0;
    this.frame.active = false;
    this.frame.stagePhase = 'idle';
  }

  private beginGlideToStop(
    idx: number,
    fromPos: TourVec3,
    fromTarget: TourVec3,
  ): void {
    this.stopIndex = idx;
    this.stagePhase = 'gliding';
    this.phaseElapsedSec = 0;

    this.startPos[0] = fromPos[0];
    this.startPos[1] = fromPos[1];
    this.startPos[2] = fromPos[2];
    this.startTarget[0] = fromTarget[0];
    this.startTarget[1] = fromTarget[1];
    this.startTarget[2] = fromTarget[2];
    cartesianToSphericalOffset(fromPos, fromTarget, this.startSpherical);

    const stop = this.stops[idx];
    cartesianToSphericalOffset(stop.position, stop.target, this.endSpherical);
    this.dwellBaseSpherical[0] = this.endSpherical[0];
    this.dwellBaseSpherical[1] = this.endSpherical[1];
    this.dwellBaseSpherical[2] = this.endSpherical[2];

    const targetJumpDist = Math.hypot(
      stop.target[0] - fromTarget[0],
      stop.target[1] - fromTarget[1],
      stop.target[2] - fromTarget[2],
    );
    const posJumpDist = Math.hypot(
      stop.position[0] - fromPos[0],
      stop.position[1] - fromPos[1],
      stop.position[2] - fromPos[2],
    );
    this.useDirectCraneGlide = targetJumpDist > 16.0;
    this.craneArcLift = posJumpDist > 22.0 ? Math.min(4.2, posJumpDist * 0.06) : 0;

    this.frame.active = true;
    this.frame.stagePhase = 'gliding';
    this.frame.stopIndex = idx;
    this.frame.stopId = stop.id;
    this.frame.progress = 0;
    this.frame.position[0] = fromPos[0];
    this.frame.position[1] = fromPos[1];
    this.frame.position[2] = fromPos[2];
    this.frame.target[0] = fromTarget[0];
    this.frame.target[1] = fromTarget[1];
    this.frame.target[2] = fromTarget[2];
  }

  /**
   * Advances the tour camera by clamped dt with ZERO heap allocations.
   * Returns whether a stop transition occurred on this tick (for HUD/phase/audio sync).
   */
  public step(rawDt: number): {
    readonly frame: Readonly<TourCameraFrame>;
    readonly stopChanged: boolean;
  } {
    if (!this.active) {
      return { frame: this.frame, stopChanged: false };
    }

    const dt = clampTourDt(rawDt);
    this.phaseElapsedSec += dt;
    let stopChanged = false;
    let stop = this.stops[this.stopIndex];

    if (this.stagePhase === 'gliding') {
      const dur = Math.max(0.1, stop.glideDurationSec);
      const rawT = Math.min(1, this.phaseElapsedSec / dur);
      const ease = smoothstepC2(rawT);

      // Smooth C2 target interpolation
      this.frame.target[0] = this.startTarget[0] + (stop.target[0] - this.startTarget[0]) * ease;
      this.frame.target[1] = this.startTarget[1] + (stop.target[1] - this.startTarget[1]) * ease;
      this.frame.target[2] = this.startTarget[2] + (stop.target[2] - this.startTarget[2]) * ease;

      if (this.useDirectCraneGlide) {
        // Cross-canyon C2 crane glide (prevents large-radius spherical whip-pan away from subject)
        const lift = Math.sin(ease * Math.PI) * this.craneArcLift;
        this.frame.position[0] = this.startPos[0] + (stop.position[0] - this.startPos[0]) * ease;
        this.frame.position[1] =
          this.startPos[1] + (stop.position[1] - this.startPos[1]) * ease + lift;
        this.frame.position[2] = this.startPos[2] + (stop.position[2] - this.startPos[2]) * ease;
      } else {
        // Shortest-arc C2 spherical offset interpolation around local target
        const radius =
          this.startSpherical[0] + (this.endSpherical[0] - this.startSpherical[0]) * ease;
        const dTheta = wrapDeltaAngle(this.endSpherical[1] - this.startSpherical[1]);
        const theta = this.startSpherical[1] + dTheta * ease;
        const phi = this.startSpherical[2] + (this.endSpherical[2] - this.startSpherical[2]) * ease;
        sphericalOffsetToCartesian(this.frame.target, radius, theta, phi, this.frame.position);
      }
      this.frame.progress = rawT;
      this.frame.stagePhase = 'gliding';

      if (rawT >= 1) {
        this.stagePhase = 'dwelling';
        this.phaseElapsedSec = 0;
        this.frame.stagePhase = 'dwelling';
        this.frame.progress = 0;
      }
      return { frame: this.frame, stopChanged };
    }

    // Dwelling stage: gentle scenic micro-orbit drift so the frame breathes cinematically
    const dwellDur = Math.max(0.2, stop.dwellDurationSec);
    const dwellT = Math.min(1, this.phaseElapsedSec / dwellDur);
    const orbitEase = smoothstepC2(dwellT);
    const driftTheta = this.dwellBaseSpherical[1] + stop.dwellOrbitRad * (orbitEase - 0.5);
    const driftPhi = Math.max(
      MIN_POLAR_RAD,
      Math.min(MAX_POLAR_RAD, this.dwellBaseSpherical[2] + Math.sin(dwellT * Math.PI) * 0.018),
    );

    this.frame.target[0] = stop.target[0];
    this.frame.target[1] = stop.target[1];
    this.frame.target[2] = stop.target[2];
    sphericalOffsetToCartesian(
      this.frame.target,
      this.dwellBaseSpherical[0],
      driftTheta,
      driftPhi,
      this.frame.position,
    );
    this.frame.progress = dwellT;
    this.frame.stagePhase = 'dwelling';

    if (this.phaseElapsedSec >= dwellDur) {
      const nextIdx = (this.stopIndex + 1) % this.stops.length;
      const fromPos: TourVec3 = [
        this.frame.position[0],
        this.frame.position[1],
        this.frame.position[2],
      ];
      const fromTarget: TourVec3 = [
        this.frame.target[0],
        this.frame.target[1],
        this.frame.target[2],
      ];
      this.beginGlideToStop(nextIdx, fromPos, fromTarget);
      stop = this.stops[nextIdx];
      this.frame.stopId = stop.id;
      this.frame.stopIndex = nextIdx;
      stopChanged = true;
    }

    return { frame: this.frame, stopChanged };
  }
}
