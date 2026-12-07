export type TokamakTourStopId =
  | "rh_boom"
  | "pellet_nbi"
  | "tf_coils"
  | "fusion_hall";

export interface TokamakTourStopSpec {
  readonly id: TokamakTourStopId;
  readonly index: number;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly durationSec: number;
  readonly transitionSec: number;
  readonly pos: readonly [number, number, number];
  readonly look: readonly [number, number, number];
  readonly orbitAzimuthSpan: number;
  readonly orbitElevSpan: number;
}

export const TOKAMAK_TOUR_STOPS: readonly TokamakTourStopSpec[] = [
  {
    id: "rh_boom",
    index: 0,
    labelEn: "RH Boom",
    labelVi: "Tay Máy RH",
    durationSec: 6.5,
    transitionSec: 0.9,
    pos: [7.05, 1.55, 9.25],
    look: [2.15, -1.05, 4.45],
    orbitAzimuthSpan: 0.12,
    orbitElevSpan: 0.14,
  },
  {
    id: "pellet_nbi",
    index: 1,
    labelEn: "Pellet & NBI",
    labelVi: "Viên D-T & NBI",
    durationSec: 6.5,
    transitionSec: 1.4,
    pos: [10.8, 2.85, 3.65],
    look: [4.55, 0.05, -0.85],
    orbitAzimuthSpan: 0.16,
    orbitElevSpan: 0.18,
  },
  {
    id: "tf_coils",
    index: 2,
    labelEn: "TF D-Coils",
    labelVi: "Cuộn D Siêu Dẫn",
    durationSec: 6.5,
    transitionSec: 1.7,
    pos: [7.6, 2.35, 5.8],
    look: [1.55, 0.05, 1.05],
    orbitAzimuthSpan: 0.15,
    orbitElevSpan: 0.18,
  },
  {
    id: "fusion_hall",
    index: 3,
    labelEn: "Full Fusion Hall",
    labelVi: "Toàn Cảnh Hầm Lò",
    durationSec: 6.5,
    transitionSec: 1.7,
    pos: [11.6, 5.1, 8.8],
    look: [0.35, -0.4, 0.25],
    orbitAzimuthSpan: 0.16,
    orbitElevSpan: 0.22,
  },
] as const;

export const MAX_TOUR_DT_SEC = 0.05;

export function clampTourDt(rawDtSec: number, maxDt = MAX_TOUR_DT_SEC): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return 0;
  return rawDtSec > maxDt ? maxDt : rawDtSec;
}

export function smoothstep01(t: number): number {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

export function getTourStopSpec(id: TokamakTourStopId): TokamakTourStopSpec {
  for (let i = 0; i < TOKAMAK_TOUR_STOPS.length; i++) {
    if (TOKAMAK_TOUR_STOPS[i].id === id) return TOKAMAK_TOUR_STOPS[i];
  }
  return TOKAMAK_TOUR_STOPS[0];
}

export interface TokamakTourPose {
  enabled: boolean;
  stopId: TokamakTourStopId;
  stopIndex: number;
  stopElapsedSec: number;
  stopProgress: number;
  isTransitioning: boolean;
  posX: number;
  posY: number;
  posZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
}

/**
 * Wave 21A Guided Cinematic Camera Tour Controller.
 * Orbits Remote-Handling Boom -> D-T Pellet Injector & NBI Beam ->
 * Toroidal Field D-Coils -> Full Fusion Hall with zero per-frame allocations,
 * smooth Hermite transitions, and reduced-motion attenuation.
 */
export class TokamakGuidedTourController {
  private readonly pose: TokamakTourPose;
  private readonly onStopChange?: (stopId: TokamakTourStopId) => void;
  private fromPosX: number;
  private fromPosY: number;
  private fromPosZ: number;
  private fromLookX: number;
  private fromLookY: number;
  private fromLookZ: number;

  public constructor(options?: {
    enabled?: boolean;
    initialStop?: TokamakTourStopId;
    onStopChange?: (stopId: TokamakTourStopId) => void;
  }) {
    const spec = getTourStopSpec(options?.initialStop ?? "rh_boom");
    this.onStopChange = options?.onStopChange;

    this.fromPosX = spec.pos[0];
    this.fromPosY = spec.pos[1];
    this.fromPosZ = spec.pos[2];
    this.fromLookX = spec.look[0];
    this.fromLookY = spec.look[1];
    this.fromLookZ = spec.look[2];

    this.pose = {
      enabled: Boolean(options?.enabled),
      stopId: spec.id,
      stopIndex: spec.index,
      stopElapsedSec: 0,
      stopProgress: 0,
      isTransitioning: false,
      posX: spec.pos[0],
      posY: spec.pos[1],
      posZ: spec.pos[2],
      lookX: spec.look[0],
      lookY: spec.look[1],
      lookZ: spec.look[2],
    };
  }

  public get isEnabled(): boolean {
    return this.pose.enabled;
  }

  public getPose(): Readonly<TokamakTourPose> {
    return this.pose;
  }

  /** Start or stop the tour, optionally seeding the blend origin from the current camera pose. */
  public setEnabled(
    enabled: boolean,
    currentCam?: {
      posX: number;
      posY: number;
      posZ: number;
      lookX: number;
      lookY: number;
      lookZ: number;
    },
  ): void {
    const next = Boolean(enabled);
    if (next === this.pose.enabled) return;
    this.pose.enabled = next;
    if (next) {
      if (currentCam) {
        this.fromPosX = currentCam.posX;
        this.fromPosY = currentCam.posY;
        this.fromPosZ = currentCam.posZ;
        this.fromLookX = currentCam.lookX;
        this.fromLookY = currentCam.lookY;
        this.fromLookZ = currentCam.lookZ;
        this.pose.posX = currentCam.posX;
        this.pose.posY = currentCam.posY;
        this.pose.posZ = currentCam.posZ;
        this.pose.lookX = currentCam.lookX;
        this.pose.lookY = currentCam.lookY;
        this.pose.lookZ = currentCam.lookZ;
      }
      const startStop = TOKAMAK_TOUR_STOPS[0];
      this.pose.stopId = startStop.id;
      this.pose.stopIndex = startStop.index;
      this.pose.stopElapsedSec = 0;
      this.pose.stopProgress = 0;
      this.pose.isTransitioning = true;
      this.onStopChange?.(startStop.id);
    }
  }

  public jumpToStop(stopId: TokamakTourStopId): void {
    const spec = getTourStopSpec(stopId);
    this.fromPosX = this.pose.posX;
    this.fromPosY = this.pose.posY;
    this.fromPosZ = this.pose.posZ;
    this.fromLookX = this.pose.lookX;
    this.fromLookY = this.pose.lookY;
    this.fromLookZ = this.pose.lookZ;
    this.pose.stopId = spec.id;
    this.pose.stopIndex = spec.index;
    this.pose.stopElapsedSec = 0;
    this.pose.stopProgress = 0;
    this.pose.isTransitioning = true;
    this.onStopChange?.(spec.id);
  }

  /** Advance tour pose in-place (ZERO per-frame heap allocations). */
  public step(rawDtSec: number, reducedMotion = false): Readonly<TokamakTourPose> {
    if (!this.pose.enabled) return this.pose;
    const dt = clampTourDt(rawDtSec);
    if (dt <= 0) return this.pose;

    let spec = TOKAMAK_TOUR_STOPS[this.pose.stopIndex] ?? TOKAMAK_TOUR_STOPS[0];
    this.pose.stopElapsedSec += dt;

    if (this.pose.stopElapsedSec >= spec.durationSec) {
      const nextIndex = (this.pose.stopIndex + 1) % TOKAMAK_TOUR_STOPS.length;
      const nextSpec = TOKAMAK_TOUR_STOPS[nextIndex];
      this.fromPosX = this.pose.posX;
      this.fromPosY = this.pose.posY;
      this.fromPosZ = this.pose.posZ;
      this.fromLookX = this.pose.lookX;
      this.fromLookY = this.pose.lookY;
      this.fromLookZ = this.pose.lookZ;

      this.pose.stopIndex = nextIndex;
      this.pose.stopId = nextSpec.id;
      this.pose.stopElapsedSec = 0;
      spec = nextSpec;
      this.onStopChange?.(spec.id);
    }

    const totalDur = Math.max(0.1, spec.durationSec);
    const transDur = Math.min(totalDur * 0.6, Math.max(0.2, spec.transitionSec));
    this.pose.stopProgress = Math.min(1, this.pose.stopElapsedSec / totalDur);

    // Subtle sinusoidal orbital drift around stop's look target while dwelling
    const dwellFrac = Math.max(
      0,
      (this.pose.stopElapsedSec - transDur * 0.5) / Math.max(0.1, totalDur - transDur * 0.5),
    );
    const driftScale = reducedMotion ? 0 : 1;
    const azOffset = Math.sin(dwellFrac * Math.PI * 2) * spec.orbitAzimuthSpan * driftScale;
    const elevOffset = Math.sin(dwellFrac * Math.PI) * spec.orbitElevSpan * driftScale;

    const dx = spec.pos[0] - spec.look[0];
    const dz = spec.pos[2] - spec.look[2];
    const cosA = Math.cos(azOffset);
    const sinA = Math.sin(azOffset);
    const targetPosX = spec.look[0] + dx * cosA - dz * sinA;
    const targetPosY = spec.pos[1] + elevOffset;
    const targetPosZ = spec.look[2] + dx * sinA + dz * cosA;

    if (this.pose.stopElapsedSec < transDur) {
      const alpha = smoothstep01(this.pose.stopElapsedSec / transDur);
      this.pose.isTransitioning = true;
      this.pose.posX = this.fromPosX + (targetPosX - this.fromPosX) * alpha;
      this.pose.posY = this.fromPosY + (targetPosY - this.fromPosY) * alpha;
      this.pose.posZ = this.fromPosZ + (targetPosZ - this.fromPosZ) * alpha;
      this.pose.lookX = this.fromLookX + (spec.look[0] - this.fromLookX) * alpha;
      this.pose.lookY = this.fromLookY + (spec.look[1] - this.fromLookY) * alpha;
      this.pose.lookZ = this.fromLookZ + (spec.look[2] - this.fromLookZ) * alpha;
    } else {
      this.pose.isTransitioning = false;
      this.pose.posX = targetPosX;
      this.pose.posY = targetPosY;
      this.pose.posZ = targetPosZ;
      this.pose.lookX = spec.look[0];
      this.pose.lookY = spec.look[1];
      this.pose.lookZ = spec.look[2];
    }

    return this.pose;
  }
}
