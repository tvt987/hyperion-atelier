import { CinemaActivityPhaseId } from "./cinemaActivityDirector";

export type CinemaTourStopId =
  | "colorist-console"
  | "cinema-screen-beam"
  | "projection-booth"
  | "theater-overview";

export interface CinemaTourStopSpec {
  readonly id: CinemaTourStopId;
  readonly index: 0 | 1 | 2 | 3;
  readonly code: string;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly shortLabelEn: string;
  readonly shortLabelVi: string;
  readonly pos: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly recommendedPhase: CinemaActivityPhaseId;
  readonly glideSec: number;
  readonly dwellSec: number;
  /** Subtle lateral camera dolly drift amplitude during dwell (meters). */
  readonly driftX: number;
  readonly driftY: number;
}

export const CINEMA_GUIDED_TOUR_STOPS: readonly CinemaTourStopSpec[] = [
  {
    id: "colorist-console",
    index: 0,
    code: "01",
    labelEn: "01 Senior DI Colorist & Grading Console",
    labelVi: "01 Chuy\u00EAn Gia M\u00E0u DI & B\u00E0n Ch\u1EC9nh M\u00E0u",
    shortLabelEn: "01 Colorist & Console",
    shortLabelVi: "01 Chuy\u00EAn Gia & B\u00E0n DI",
    pos: [0.64, 1.86, 4.68],
    target: [0.24, 1.34, 1.48],
    recommendedPhase: "color-grade",
    glideSec: 1.3,
    dwellSec: 4.2,
    driftX: 0.14,
    driftY: 0.03,
  },
  {
    id: "cinema-screen-beam",
    index: 1,
    code: "02",
    labelEn: "02 4K Reference Cinema Screen & ACES Beam",
    labelVi: "02 M\u00E0n Chi\u1EBFu 4K & Tia Laser ACES",
    shortLabelEn: "02 4K Screen & Beam",
    shortLabelVi: "02 M\u00E0n 4K & Tia ACES",
    pos: [-1.42, 2.48, 3.05],
    target: [-1.95, 2.34, -1.58],
    recommendedPhase: "gamut-probe",
    glideSec: 1.9,
    dwellSec: 4.2,
    driftX: 0.18,
    driftY: 0.04,
  },
  {
    id: "projection-booth",
    index: 2,
    code: "03",
    labelEn: "03 Dual-Laser Projection Booth",
    labelVi: "03 Bu\u1ED3ng Chi\u1EBFu Laser K\u00E9p 4K",
    shortLabelEn: "03 Projection Booth",
    shortLabelVi: "03 Bu\u1ED3ng Chi\u1EBFu Laser",
    pos: [1.42, 4.32, 3.42],
    target: [-1.92, 4.12, 0.55],
    recommendedPhase: "log-ingest",
    glideSec: 1.95,
    dwellSec: 4.0,
    driftX: 0.16,
    driftY: 0.035,
  },
  {
    id: "theater-overview",
    index: 3,
    code: "04",
    labelEn: "04 Full Dolby DI Theater Overview",
    labelVi: "04 To\u00E0n C\u1EA3nh R\u1EA1p Ch\u1EC9nh M\u00E0u Dolby DI",
    shortLabelEn: "04 Dolby DI Overview",
    shortLabelVi: "04 To\u00E0n C\u1EA3nh R\u1EA1p DI",
    pos: [0.35, 2.42, 6.52],
    target: [0.22, 1.88, -1.05],
    recommendedPhase: "master-lock",
    glideSec: 2.0,
    dwellSec: 4.4,
    driftX: 0.18,
    driftY: 0.03,
  },
] as const;

export type Vec3Tuple = [number, number, number];

/**
 * C2-continuous quintic smoothstep (Ken Perlin smootherstep):
 * f(0)=0, f(1)=1, f'(0)=f'(1)=0, f''(0)=f''(1)=0 — zero camera jerk.
 */
export function smoothstepC2(rawU: number): number {
  if (!Number.isFinite(rawU) || rawU <= 0) return 0;
  if (rawU >= 1) return 1;
  return rawU * rawU * rawU * (rawU * (rawU * 6 - 15) + 10);
}

/** Shortest signed angular delta in [-PI, PI]. */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  const diff = toRad - fromRad;
  return Math.atan2(Math.sin(diff), Math.cos(diff));
}

export interface SphericalOffset {
  radius: number;
  theta: number;
  phi: number;
}

export function offsetToSpherical(
  pos: readonly [number, number, number],
  target: readonly [number, number, number],
  out: SphericalOffset,
): SphericalOffset {
  const dx = pos[0] - target[0];
  const dy = pos[1] - target[1];
  const dz = pos[2] - target[2];
  const radius = Math.max(0.001, Math.hypot(dx, dy, dz));
  const cosPhi = Math.max(-0.999, Math.min(0.999, dy / radius));
  out.radius = radius;
  out.theta = Math.atan2(dx, dz);
  out.phi = Math.acos(cosPhi);
  return out;
}

/**
 * Pure zero-allocation spherical + target C2 smoothstep interpolation.
 * Arcs cleanly around the target so camera transitions never clip through the grading console.
 */
export function interpolateSphericalCamera(
  fromPos: readonly [number, number, number],
  fromTarget: readonly [number, number, number],
  toPos: readonly [number, number, number],
  toTarget: readonly [number, number, number],
  rawU: number,
  outPos: Vec3Tuple,
  outTarget: Vec3Tuple,
  scratchA: SphericalOffset,
  scratchB: SphericalOffset,
): void {
  const s = smoothstepC2(rawU);

  const tx = fromTarget[0] + (toTarget[0] - fromTarget[0]) * s;
  const ty = fromTarget[1] + (toTarget[1] - fromTarget[1]) * s;
  const tz = fromTarget[2] + (toTarget[2] - fromTarget[2]) * s;
  outTarget[0] = tx;
  outTarget[1] = ty;
  outTarget[2] = tz;

  offsetToSpherical(fromPos, fromTarget, scratchA);
  offsetToSpherical(toPos, toTarget, scratchB);

  const radius = scratchA.radius + (scratchB.radius - scratchA.radius) * s;
  const dTheta = shortestAngleDelta(scratchA.theta, scratchB.theta);
  const theta = scratchA.theta + dTheta * s;
  const phi = scratchA.phi + (scratchB.phi - scratchA.phi) * s;

  const sinPhi = Math.sin(phi);
  outPos[0] = tx + radius * sinPhi * Math.sin(theta);
  outPos[1] = ty + radius * Math.cos(phi);
  outPos[2] = tz + radius * sinPhi * Math.cos(theta);
}

export interface CinemaTourStepResult {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly stopChanged: boolean;
  readonly stop: CinemaTourStopSpec;
  readonly phase: "idle" | "gliding" | "dwelling";
  readonly segmentProgress: number;
}

/**
 * Deterministic, zero-allocation 4-Stop Guided Cinematic Camera Tour controller.
 * - Uses C2 smoothstep spherical-offset + target interpolation for cinema dolly arcs.
 * - Cancels instantaneously and cleanly on manual pointer drag / wheel / preset selection.
 */
export class CinemaGuidedTour {
  private active = false;
  private stopIndex = 0;
  private segmentPhase: "idle" | "gliding" | "dwelling" = "idle";
  private segmentElapsedSec = 0;

  private readonly startPos: Vec3Tuple = [0.35, 2.42, 6.52];
  private readonly startTarget: Vec3Tuple = [0.22, 1.88, -1.05];
  private readonly curPos: Vec3Tuple = [0.35, 2.42, 6.52];
  private readonly curTarget: Vec3Tuple = [0.22, 1.88, -1.05];
  private readonly scratchSphA: SphericalOffset = { radius: 1, theta: 0, phi: 1 };
  private readonly scratchSphB: SphericalOffset = { radius: 1, theta: 0, phi: 1 };

  public isActive(): boolean {
    return this.active;
  }

  public getCurrentStopIndex(): number {
    return this.stopIndex;
  }

  public getCurrentStop(): CinemaTourStopSpec {
    return CINEMA_GUIDED_TOUR_STOPS[this.stopIndex] ?? CINEMA_GUIDED_TOUR_STOPS[0];
  }

  public start(
    currentPos: readonly [number, number, number],
    currentTarget: readonly [number, number, number],
    initialStopIndex = 0,
  ): CinemaTourStopSpec {
    const normalized =
      ((initialStopIndex % CINEMA_GUIDED_TOUR_STOPS.length) + CINEMA_GUIDED_TOUR_STOPS.length) %
      CINEMA_GUIDED_TOUR_STOPS.length;
    this.active = true;
    this.stopIndex = normalized;
    this.segmentPhase = "gliding";
    this.segmentElapsedSec = 0;

    this.startPos[0] = currentPos[0];
    this.startPos[1] = currentPos[1];
    this.startPos[2] = currentPos[2];
    this.startTarget[0] = currentTarget[0];
    this.startTarget[1] = currentTarget[1];
    this.startTarget[2] = currentTarget[2];

    this.curPos[0] = currentPos[0];
    this.curPos[1] = currentPos[1];
    this.curPos[2] = currentPos[2];
    this.curTarget[0] = currentTarget[0];
    this.curTarget[1] = currentTarget[1];
    this.curTarget[2] = currentTarget[2];

    return this.getCurrentStop();
  }

  public goToStop(
    nextIndex: number,
    currentPos: readonly [number, number, number],
    currentTarget: readonly [number, number, number],
  ): CinemaTourStopSpec {
    return this.start(currentPos, currentTarget, nextIndex);
  }

  public stop(): void {
    this.active = false;
    this.segmentPhase = "idle";
    this.segmentElapsedSec = 0;
  }

  /**
   * Advances tour camera pose and writes results directly into outPos / outTarget (0 allocations).
   * Clamps dt to [0, 0.25]s so tab switches never jump while SwiftShader stays at true 1x pace.
   */
  public sample(
    rawDtSec: number,
    outPos: Vec3Tuple,
    outTarget: Vec3Tuple,
    motionScale = 1.0,
  ): CinemaTourStepResult {
    const stop = this.getCurrentStop();
    if (!this.active) {
      return {
        active: false,
        stopIndex: this.stopIndex,
        stopChanged: false,
        stop,
        phase: "idle",
        segmentProgress: 0,
      };
    }

    const dt =
      !Number.isFinite(rawDtSec) || rawDtSec <= 0 ? 0 : Math.min(0.25, rawDtSec);
    const scaledDt = dt * Math.max(0.2, Math.min(1.0, motionScale));
    this.segmentElapsedSec += scaledDt;

    let stopChanged = false;

    if (this.segmentPhase === "gliding") {
      const glideDur = Math.max(0.25, stop.glideSec);
      const u = Math.min(1, this.segmentElapsedSec / glideDur);
      interpolateSphericalCamera(
        this.startPos,
        this.startTarget,
        stop.pos,
        stop.target,
        u,
        this.curPos,
        this.curTarget,
        this.scratchSphA,
        this.scratchSphB,
      );

      outPos[0] = this.curPos[0];
      outPos[1] = this.curPos[1];
      outPos[2] = this.curPos[2];
      outTarget[0] = this.curTarget[0];
      outTarget[1] = this.curTarget[1];
      outTarget[2] = this.curTarget[2];

      if (u >= 1) {
        this.segmentPhase = "dwelling";
        this.segmentElapsedSec = 0;
      }

      return {
        active: true,
        stopIndex: this.stopIndex,
        stopChanged: false,
        stop,
        phase: this.segmentPhase,
        segmentProgress: u,
      };
    }

    // Dwelling at stop with gentle breathing cinema dolly drift
    const dwellDur = Math.max(0.5, stop.dwellSec);
    const u = Math.min(1, this.segmentElapsedSec / dwellDur);
    const driftWave = Math.sin(u * Math.PI);
    const lateral = Math.sin(u * Math.PI * 2) * stop.driftX * 0.5 + driftWave * stop.driftX * 0.35;
    const vertical = Math.sin(u * Math.PI) * stop.driftY;

    this.curPos[0] = stop.pos[0] + lateral;
    this.curPos[1] = stop.pos[1] + vertical;
    this.curPos[2] = stop.pos[2];
    this.curTarget[0] = stop.target[0];
    this.curTarget[1] = stop.target[1];
    this.curTarget[2] = stop.target[2];

    outPos[0] = this.curPos[0];
    outPos[1] = this.curPos[1];
    outPos[2] = this.curPos[2];
    outTarget[0] = this.curTarget[0];
    outTarget[1] = this.curTarget[1];
    outTarget[2] = this.curTarget[2];

    if (u >= 1) {
      this.startPos[0] = this.curPos[0];
      this.startPos[1] = this.curPos[1];
      this.startPos[2] = this.curPos[2];
      this.startTarget[0] = this.curTarget[0];
      this.startTarget[1] = this.curTarget[1];
      this.startTarget[2] = this.curTarget[2];
      this.stopIndex = (this.stopIndex + 1) % CINEMA_GUIDED_TOUR_STOPS.length;
      this.segmentPhase = "gliding";
      this.segmentElapsedSec = 0;
      stopChanged = true;
    }

    const nextStop = this.getCurrentStop();
    return {
      active: true,
      stopIndex: this.stopIndex,
      stopChanged,
      stop: nextStop,
      phase: this.segmentPhase,
      segmentProgress: stopChanged ? 0 : u,
    };
  }
}
