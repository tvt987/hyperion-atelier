import type { ClearingActivityPhase } from './clearingActivityDirector';

export type TourStopId = 'OPTICAL_PRISM_RAIL' | 'NETTING_PRESS_CORE' | 'AML_SHIELD' | 'HALL_OVERVIEW';

export type TourCancelReason =
  | 'manual_drag'
  | 'manual_wheel'
  | 'user_toggle'
  | 'preset_select'
  | 'reset';

export interface TourVec3Like {
  x: number;
  y: number;
  z: number;
}

export interface TourStopSpec {
  readonly id: TourStopId;
  readonly index: number;
  readonly code: '01' | '02' | '03' | '04';
  readonly pos: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly linkedPhase: ClearingActivityPhase;
  readonly transitionSec: number;
  readonly dwellSec: number;
  readonly driftAzimuthRad: number;
  readonly labelEn: string;
  readonly labelVi: string;
}

export const SEPA_GUIDED_TOUR_STOPS: readonly TourStopSpec[] = [
  {
    id: 'OPTICAL_PRISM_RAIL',
    index: 0,
    code: '01',
    pos: [-0.22, 3.18, 9.65],
    target: [-1.88, 1.48, 4.05],
    linkedPhase: 'PACS008_INGEST',
    transitionSec: 1.25,
    dwellSec: 4.2,
    driftAzimuthRad: 0.06,
    labelEn: '01 Optical AML Prism & Rail-Shuttles',
    labelVi: '01 Lăng Kính AML & Tàu Ray Con Thoi',
  },
  {
    id: 'NETTING_PRESS_CORE',
    index: 1,
    code: '02',
    pos: [-1.25, 3.85, 3.45],
    target: [0.0, 2.05, -2.35],
    linkedPhase: 'LIQUIDITY_NET',
    transitionSec: 1.95,
    dwellSec: 4.4,
    driftAzimuthRad: 0.08,
    labelEn: '02 Multilateral Netting Press & Vault',
    labelVi: '02 Máy Ép Bù Trừ & Lõi Kho ECB',
  },
  {
    id: 'AML_SHIELD',
    index: 2,
    code: '03',
    pos: [-0.35, 3.85, 8.95],
    target: [2.25, 1.95, 1.95],
    linkedPhase: 'AML_SCREEN',
    transitionSec: 1.85,
    dwellSec: 4.6,
    driftAzimuthRad: -0.07,
    labelEn: '03 Optical AML Interlock & Shield Gate',
    labelVi: '03 Tia Khóa AML & Cổng Khiên Cấm Vận',
  },
  {
    id: 'HALL_OVERVIEW',
    index: 3,
    code: '04',
    pos: [0.45, 9.55, 17.8],
    target: [0.25, 2.45, -2.35],
    linkedPhase: 'TIPS_FINALITY',
    transitionSec: 1.9,
    dwellSec: 4.5,
    driftAzimuthRad: 0.05,
    labelEn: '04 Frankfurt SEPA Hall & Finality Seal',
    labelVi: '04 Toàn Cảnh Sảnh Frankfurt & Niêm Phong',
  },
] as const;

export interface TourSnapshot {
  active: boolean;
  stopIndex: number;
  stopId: TourStopId;
  stopCode: '01' | '02' | '03' | '04';
  linkedPhase: ClearingActivityPhase;
  stage: 'IDLE' | 'TRANSITIONING' | 'DWELLING';
  stageProgress: number;
  lastCancelReason: TourCancelReason | null;
}

/**
 * C2-continuous Ken Perlin quintic smoothstep:
 * f(0) = 0, f(1) = 1, f'(0) = f'(1) = 0, f''(0) = f''(1) = 0.
 */
export function smootherstepC2(t: number): number {
  if (!Number.isFinite(t) || t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Shortest signed angular delta in [-PI, PI] for artifact-free spherical azimuth interpolation.
 */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  const diff = toRad - fromRad;
  return Math.atan2(Math.sin(diff), Math.cos(diff));
}

function clampTourDt(rawDt: number, maxDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  return rawDt > maxDt ? maxDt : rawDt;
}

interface SphericalOffset {
  radius: number;
  azimuth: number;
  polar: number;
}

function writeSphericalOffset(
  posX: number,
  posY: number,
  posZ: number,
  tgtX: number,
  tgtY: number,
  tgtZ: number,
  out: SphericalOffset,
): void {
  const dx = posX - tgtX;
  const dy = posY - tgtY;
  const dz = posZ - tgtZ;
  const r = Math.hypot(dx, dy, dz);
  const safeR = Math.max(r, 1e-4);
  out.radius = safeR;
  out.azimuth = Math.atan2(dx, dz);
  out.polar = Math.acos(Math.max(-1, Math.min(1, dy / safeR)));
}

export class SepaGuidedTour {
  private active = false;
  private stopIndex = 0;
  private stage: 'IDLE' | 'TRANSITIONING' | 'DWELLING' = 'IDLE';
  private stageElapsedSec = 0;
  private lastCancelReason: TourCancelReason | null = null;

  // Pre-allocated endpoints & spherical caches (ZERO per-frame allocations)
  private readonly fromPos: TourVec3Like = { x: 0.45, y: 9.4, z: 17.6 };
  private readonly fromTarget: TourVec3Like = { x: 0.35, y: 2.45, z: -2.4 };
  private readonly lastOutPos: TourVec3Like = { x: 0.45, y: 9.4, z: 17.6 };
  private readonly lastOutTarget: TourVec3Like = { x: 0.35, y: 2.45, z: -2.4 };
  private readonly fromSph: SphericalOffset = { radius: 20, azimuth: 0, polar: 1.2 };
  private readonly toSph: SphericalOffset = { radius: 20, azimuth: 0, polar: 1.2 };

  private readonly snapshot: TourSnapshot = {
    active: false,
    stopIndex: 0,
    stopId: SEPA_GUIDED_TOUR_STOPS[0].id,
    stopCode: SEPA_GUIDED_TOUR_STOPS[0].code,
    linkedPhase: SEPA_GUIDED_TOUR_STOPS[0].linkedPhase,
    stage: 'IDLE',
    stageProgress: 0,
    lastCancelReason: null,
  };

  private onStopChange?: (stop: TourStopSpec) => void;
  private onCancel?: (reason: TourCancelReason) => void;

  public setCallbacks(callbacks: {
    onStopChange?: (stop: TourStopSpec) => void;
    onCancel?: (reason: TourCancelReason) => void;
  }): void {
    this.onStopChange = callbacks.onStopChange;
    this.onCancel = callbacks.onCancel;
  }

  public isActive(): boolean {
    return this.active;
  }

  public getCurrentStop(): TourStopSpec {
    return SEPA_GUIDED_TOUR_STOPS[this.stopIndex];
  }

  public getSnapshot(): Readonly<TourSnapshot> {
    return this.snapshot;
  }

  public start(
    currentPos: Readonly<TourVec3Like>,
    currentTarget: Readonly<TourVec3Like>,
    startStopIndex = 0,
  ): TourStopSpec {
    const clampedIdx =
      ((Math.trunc(startStopIndex) % SEPA_GUIDED_TOUR_STOPS.length) +
        SEPA_GUIDED_TOUR_STOPS.length) %
      SEPA_GUIDED_TOUR_STOPS.length;

    this.active = true;
    this.lastCancelReason = null;
    this.beginLeg(clampedIdx, currentPos, currentTarget);
    const stop = SEPA_GUIDED_TOUR_STOPS[this.stopIndex];
    this.onStopChange?.(stop);
    return stop;
  }

  public goToStop(
    stopIndex: number,
    currentPos: Readonly<TourVec3Like>,
    currentTarget: Readonly<TourVec3Like>,
  ): TourStopSpec {
    return this.start(currentPos, currentTarget, stopIndex);
  }

  public cancel(reason: TourCancelReason = 'user_toggle'): boolean {
    if (!this.active) {
      this.lastCancelReason = reason;
      this.syncSnapshot();
      return false;
    }
    this.active = false;
    this.stage = 'IDLE';
    this.stageElapsedSec = 0;
    this.lastCancelReason = reason;
    this.syncSnapshot();
    this.onCancel?.(reason);
    return true;
  }

  /**
   * Advances the 4-stop C2 smoothstep spherical camera tour in-place.
   * Returns true if the tour wrote updated camera coordinates into outPos/outTarget.
   */
  public step(
    rawDt: number,
    outPos: TourVec3Like,
    outTarget: TourVec3Like,
    maxDt = 0.05,
  ): boolean {
    if (!this.active) {
      return false;
    }

    const dt = clampTourDt(rawDt, maxDt);
    const stop = SEPA_GUIDED_TOUR_STOPS[this.stopIndex];

    if (this.stage === 'TRANSITIONING') {
      this.stageElapsedSec += dt;
      const rawU = stop.transitionSec > 0 ? this.stageElapsedSec / stop.transitionSec : 1;
      const w = smootherstepC2(rawU);

      const tx = this.fromTarget.x + (stop.target[0] - this.fromTarget.x) * w;
      const ty = this.fromTarget.y + (stop.target[1] - this.fromTarget.y) * w;
      const tz = this.fromTarget.z + (stop.target[2] - this.fromTarget.z) * w;

      const radius = this.fromSph.radius + (this.toSph.radius - this.fromSph.radius) * w;
      const azDelta = shortestAngleDelta(this.fromSph.azimuth, this.toSph.azimuth);
      const azimuth = this.fromSph.azimuth + azDelta * w;
      const polar = Math.max(
        0.22,
        Math.min(1.42, this.fromSph.polar + (this.toSph.polar - this.fromSph.polar) * w),
      );

      const sinPol = Math.sin(polar);
      outTarget.x = tx;
      outTarget.y = ty;
      outTarget.z = tz;
      outPos.x = tx + radius * sinPol * Math.sin(azimuth);
      outPos.y = Math.max(1.35, ty + radius * Math.cos(polar));
      outPos.z = tz + radius * sinPol * Math.cos(azimuth);

      this.lastOutPos.x = outPos.x;
      this.lastOutPos.y = outPos.y;
      this.lastOutPos.z = outPos.z;
      this.lastOutTarget.x = outTarget.x;
      this.lastOutTarget.y = outTarget.y;
      this.lastOutTarget.z = outTarget.z;

      if (rawU >= 1) {
        this.stage = 'DWELLING';
        this.stageElapsedSec = 0;
      }
      this.syncSnapshot();
      return true;
    }

    if (this.stage === 'DWELLING') {
      this.stageElapsedSec += dt;
      const dwellU = stop.dwellSec > 0 ? Math.min(1, this.stageElapsedSec / stop.dwellSec) : 1;
      // Gentle Steadicam breathing azimuth arc centered smoothly at the stop viewpoint
      const driftWave = Math.sin(dwellU * Math.PI) * stop.driftAzimuthRad;
      const azimuth = this.toSph.azimuth + driftWave;
      const polar = Math.max(
        0.22,
        Math.min(1.42, this.toSph.polar + Math.sin(dwellU * Math.PI * 2) * 0.012),
      );
      const radius = this.toSph.radius;
      const sinPol = Math.sin(polar);

      outTarget.x = stop.target[0];
      outTarget.y = stop.target[1];
      outTarget.z = stop.target[2];
      outPos.x = stop.target[0] + radius * sinPol * Math.sin(azimuth);
      outPos.y = Math.max(1.35, stop.target[1] + radius * Math.cos(polar));
      outPos.z = stop.target[2] + radius * sinPol * Math.cos(azimuth);

      this.lastOutPos.x = outPos.x;
      this.lastOutPos.y = outPos.y;
      this.lastOutPos.z = outPos.z;
      this.lastOutTarget.x = outTarget.x;
      this.lastOutTarget.y = outTarget.y;
      this.lastOutTarget.z = outTarget.z;

      if (this.stageElapsedSec >= stop.dwellSec) {
        const nextIdx = (this.stopIndex + 1) % SEPA_GUIDED_TOUR_STOPS.length;
        this.beginLeg(nextIdx, this.lastOutPos, this.lastOutTarget);
        const nextStop = SEPA_GUIDED_TOUR_STOPS[this.stopIndex];
        this.onStopChange?.(nextStop);
      } else {
        this.syncSnapshot();
      }
      return true;
    }

    return false;
  }

  private beginLeg(
    nextStopIndex: number,
    currentPos: Readonly<TourVec3Like>,
    currentTarget: Readonly<TourVec3Like>,
  ): void {
    this.stopIndex = nextStopIndex;
    this.stage = 'TRANSITIONING';
    this.stageElapsedSec = 0;

    this.fromPos.x = currentPos.x;
    this.fromPos.y = currentPos.y;
    this.fromPos.z = currentPos.z;
    this.fromTarget.x = currentTarget.x;
    this.fromTarget.y = currentTarget.y;
    this.fromTarget.z = currentTarget.z;

    const stop = SEPA_GUIDED_TOUR_STOPS[this.stopIndex];
    writeSphericalOffset(
      this.fromPos.x,
      this.fromPos.y,
      this.fromPos.z,
      this.fromTarget.x,
      this.fromTarget.y,
      this.fromTarget.z,
      this.fromSph,
    );
    writeSphericalOffset(
      stop.pos[0],
      stop.pos[1],
      stop.pos[2],
      stop.target[0],
      stop.target[1],
      stop.target[2],
      this.toSph,
    );
    this.syncSnapshot();
  }

  private syncSnapshot(): void {
    const stop = SEPA_GUIDED_TOUR_STOPS[this.stopIndex];
    this.snapshot.active = this.active;
    this.snapshot.stopIndex = this.stopIndex;
    this.snapshot.stopId = stop.id;
    this.snapshot.stopCode = stop.code;
    this.snapshot.linkedPhase = stop.linkedPhase;
    this.snapshot.stage = this.stage;
    if (this.stage === 'TRANSITIONING') {
      this.snapshot.stageProgress = Math.max(
        0,
        Math.min(1, this.stageElapsedSec / Math.max(0.01, stop.transitionSec)),
      );
    } else if (this.stage === 'DWELLING') {
      this.snapshot.stageProgress = Math.max(
        0,
        Math.min(1, this.stageElapsedSec / Math.max(0.01, stop.dwellSec)),
      );
    } else {
      this.snapshot.stageProgress = 0;
    }
    this.snapshot.lastCancelReason = this.lastCancelReason;
  }
}
