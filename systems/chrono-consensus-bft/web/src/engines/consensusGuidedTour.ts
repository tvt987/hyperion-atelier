/**
 * Wave 19E — 4-Stop Guided Cinematic Camera Tour (C2 Smoothstep Spherical Glides)
 *
 * - Pure deterministic kinematics (zero Three.js bundle coupling, 0 per-frame heap allocations).
 * - Uses C2 quintic smoothstep S2(u) = 6u^5 - 15u^4 + 10u^3 for velvet-smooth acceleration/deceleration.
 * - Glides spherically around interpolated look-at targets so the camera gracefully orbits
 *   the 220-deg Byzantine Amphitheater without ever clipping through the central Ziggurat.
 * - Synchronizes cleanly with the 4-phase Consensus Activity Director and cancels immediately
 *   on manual pointer drag, wheel zoom, or manual preset override.
 */

import type { ConsensusActivityPhaseId } from './consensusActivityDirector';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export type ConsensusTourStopId =
  | 'LEADER_CARRIAGE_CONSOLE'
  | 'LEADER_RING'
  | 'BYZANTINE_SLASH'
  | 'OBSERVATORY_PANORAMA';

export interface ConsensusTourStopSpec {
  readonly id: ConsensusTourStopId;
  readonly index: 0 | 1 | 2 | 3;
  readonly code: '01' | '02' | '03' | '04';
  readonly titleEn: string;
  readonly titleVi: string;
  readonly captionEn: string;
  readonly captionVi: string;
  readonly phaseId: ConsensusActivityPhaseId;
  readonly glideSec: number;
  readonly dwellSec: number;
  readonly camPos: Readonly<Vec3Like>;
  readonly lookAt: Readonly<Vec3Like>;
}

export const CONSENSUS_TOUR_STOPS: readonly ConsensusTourStopSpec[] = [
  {
    id: 'LEADER_CARRIAGE_CONSOLE',
    index: 0,
    code: '01',
    titleEn: '01 Brass Leader-Baton Carriage & Quorum Console',
    titleVi: '01 Cỗ Xe Leader Đồng Thau & Bảng Điều Khiển Quorum',
    captionEn: 'Horological brass Leader-Baton carriage gliding along the Pacemaker track beside the Quorum telemetry pedestal',
    captionVi: 'Cỗ xe Leader đồng thau trượt trên đường ray Pacemaker cạnh bệ đồng hồ và bảng điều khiển Quorum',
    phaseId: 'LEADER_PROPOSE',
    glideSec: 1.2,
    dwellSec: 5.2,
    camPos: { x: 1.45, y: 4.35, z: 10.35 },
    lookAt: { x: 2.25, y: 2.15, z: 2.05 }
  },
  {
    id: 'LEADER_RING',
    index: 1,
    code: '02',
    titleEn: '02 Quorum-Beam Relay Satellites & Validator Ring',
    titleVi: '02 Vệ Tinh Chuyển Tiếp Quorum & Vòng Validator',
    captionEn: 'Autonomous brass-cyan relay satellites and O(n) BLS shuttles converging across the 220-deg amphitheater',
    captionVi: 'Vệ tinh chuyển tiếp đồng thau-lam tự hành và tàu phiếu BLS O(n) hội tụ xuyên suốt khán đài 220 độ',
    phaseId: 'QUORUM_VOTE',
    glideSec: 1.45,
    dwellSec: 5.4,
    camPos: { x: 6.4, y: 7.55, z: 8.65 },
    lookAt: { x: 0.0, y: 3.3, z: -1.15 }
  },
  {
    id: 'BYZANTINE_SLASH',
    index: 2,
    code: '03',
    titleEn: '03 Byzantine Fault & Slashing Interlock Cage',
    titleVi: '03 Nút Gian Lận Byzantine & Lồng Khóa Slashing',
    captionEn: 'Counter-rotating brass-and-crimson slashing rings locking directly onto equivocating Byzantine monoliths',
    captionVi: 'Vòng khóa Slashing đồng thau-đỏ thẫm chụp thẳng lên trụ validator ký đúp gian lận khi khiên 2f+1 bảo vệ quorum',
    phaseId: 'BYZANTINE_TRAP',
    glideSec: 1.48,
    dwellSec: 5.6,
    camPos: { x: -4.2, y: 6.75, z: 4.85 },
    lookAt: { x: 1.55, y: 2.35, z: -4.65 }
  },
  {
    id: 'OBSERVATORY_PANORAMA',
    index: 3,
    code: '04',
    titleEn: '04 Full BFT Observatory Panorama',
    titleVi: '04 Toàn Cảnh Đài Quan Sát BFT',
    captionEn: 'Emerald Finalized Block Crown sealing the 3-Chain Ziggurat with the brass Leader-Baton carriage locked in symmetry',
    captionVi: 'Vương miện chốt khối ngọc lục bảo niêm phong tháp 3-Chain cùng cỗ xe Leader đồng thau khóa đối xứng',
    phaseId: 'FINALITY_LOCK',
    glideSec: 1.5,
    dwellSec: 5.5,
    camPos: { x: 0.0, y: 9.6, z: 16.3 },
    lookAt: { x: 0.0, y: 2.35, z: -0.8 }
  }
] as const;

export const MAX_TOUR_DT_SEC = 0.05;

export function clampTourDt(rawDtSec: number, maxDt = MAX_TOUR_DT_SEC): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return 0;
  return rawDtSec > maxDt ? maxDt : rawDtSec;
}

/**
 * C2 quintic smoothstep: zero velocity AND zero acceleration at both endpoints u=0 and u=1.
 */
export function smoothstepC2(rawU: number): number {
  const u = rawU <= 0 ? 0 : rawU >= 1 ? 1 : rawU;
  return u * u * u * (u * (u * 6 - 15) + 10);
}

/**
 * Wraps an angular delta into (-PI, PI] for shortest-arc azimuth interpolation.
 */
export function wrapAnglePi(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

export interface SphericalOffset {
  radius: number;
  phi: number;
  theta: number;
}

export function offsetToSpherical(
  dx: number,
  dy: number,
  dz: number,
  out: SphericalOffset
): SphericalOffset {
  const r = Math.max(0.001, Math.hypot(dx, dy, dz));
  const cosPhi = Math.max(-0.9995, Math.min(0.9995, dy / r));
  out.radius = r;
  out.phi = Math.acos(cosPhi);
  out.theta = Math.atan2(dx, dz);
  return out;
}

const SCRATCH_SPHERE_A: SphericalOffset = { radius: 1, phi: 1, theta: 0 };
const SCRATCH_SPHERE_B: SphericalOffset = { radius: 1, phi: 1, theta: 0 };

/**
 * Smooth C2 spherical-offset + target camera interpolation (zero heap allocations).
 */
export function interpolateSphericalCamera(
  fromPos: Readonly<Vec3Like>,
  fromTarget: Readonly<Vec3Like>,
  toPos: Readonly<Vec3Like>,
  toTarget: Readonly<Vec3Like>,
  rawU: number,
  outPos: Vec3Like,
  outTarget: Vec3Like
): void {
  const s = smoothstepC2(rawU);

  const tx = fromTarget.x + (toTarget.x - fromTarget.x) * s;
  const ty = fromTarget.y + (toTarget.y - fromTarget.y) * s;
  const tz = fromTarget.z + (toTarget.z - fromTarget.z) * s;

  offsetToSpherical(
    fromPos.x - fromTarget.x,
    fromPos.y - fromTarget.y,
    fromPos.z - fromTarget.z,
    SCRATCH_SPHERE_A
  );
  offsetToSpherical(
    toPos.x - toTarget.x,
    toPos.y - toTarget.y,
    toPos.z - toTarget.z,
    SCRATCH_SPHERE_B
  );

  const radius = SCRATCH_SPHERE_A.radius + (SCRATCH_SPHERE_B.radius - SCRATCH_SPHERE_A.radius) * s;
  const phi = SCRATCH_SPHERE_A.phi + (SCRATCH_SPHERE_B.phi - SCRATCH_SPHERE_A.phi) * s;
  const deltaTheta = wrapAnglePi(SCRATCH_SPHERE_B.theta - SCRATCH_SPHERE_A.theta);
  const theta = SCRATCH_SPHERE_A.theta + deltaTheta * s;

  const sinPhi = Math.sin(phi);
  outTarget.x = tx;
  outTarget.y = ty;
  outTarget.z = tz;
  outPos.x = tx + radius * sinPhi * Math.sin(theta);
  outPos.y = ty + radius * Math.cos(phi);
  outPos.z = tz + radius * sinPhi * Math.cos(theta);
}

export function getTourStopByIndex(index: number): ConsensusTourStopSpec {
  const len = CONSENSUS_TOUR_STOPS.length;
  const wrapped = ((Math.trunc(index) % len) + len) % len;
  return CONSENSUS_TOUR_STOPS[wrapped];
}

export interface ConsensusGuidedTourSnapshot {
  readonly active: boolean;
  readonly stopIndex: 0 | 1 | 2 | 3;
  readonly stopCount: number;
  readonly stopSpec: ConsensusTourStopSpec;
  readonly isGliding: boolean;
  readonly stopProgress: number;
  readonly cancelReason: 'none' | 'user-toggle' | 'manual-drag' | 'manual-zoom' | 'preset-override';
}

export interface GuidedTourStepResult {
  readonly applied: boolean;
  readonly stopChanged: boolean;
  readonly snapshot: ConsensusGuidedTourSnapshot;
}

export type ConsensusTourListener = (snapshot: ConsensusGuidedTourSnapshot) => void;

export class ConsensusGuidedTourController {
  private active = false;
  private stopSpec: ConsensusTourStopSpec = CONSENSUS_TOUR_STOPS[0];
  private stopElapsedSec = 0;
  private reducedMotion = false;
  private cancelReason: ConsensusGuidedTourSnapshot['cancelReason'] = 'none';

  private readonly fromPos: Vec3Like = { x: 0, y: 9.6, z: 16.3 };
  private readonly fromTarget: Vec3Like = { x: 0, y: 2.35, z: -0.8 };
  private readonly dwellSphere: SphericalOffset = { radius: 10, phi: 1, theta: 0 };
  private readonly listeners = new Set<ConsensusTourListener>();

  public constructor(options: { reducedMotion?: boolean } = {}) {
    this.reducedMotion = Boolean(options.reducedMotion);
  }

  public get isActive(): boolean {
    return this.active;
  }

  public get currentStopIndex(): 0 | 1 | 2 | 3 {
    return this.stopSpec.index;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = Boolean(reduced);
  }

  public subscribe(listener: ConsensusTourListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public start(
    currentCamPos: Readonly<Vec3Like>,
    currentTarget: Readonly<Vec3Like>,
    stopIndex = 0
  ): ConsensusGuidedTourSnapshot {
    this.active = true;
    this.cancelReason = 'none';
    this.captureOrigin(currentCamPos, currentTarget);
    this.stopSpec = getTourStopByIndex(stopIndex);
    this.stopElapsedSec = 0;
    this.emit();
    return this.getSnapshot();
  }

  public goToStop(
    stopIndex: number,
    currentCamPos: Readonly<Vec3Like>,
    currentTarget: Readonly<Vec3Like>
  ): ConsensusGuidedTourSnapshot {
    this.active = true;
    this.cancelReason = 'none';
    this.captureOrigin(currentCamPos, currentTarget);
    this.stopSpec = getTourStopByIndex(stopIndex);
    this.stopElapsedSec = 0;
    this.emit();
    return this.getSnapshot();
  }

  public stepStop(
    delta: 1 | -1,
    currentCamPos: Readonly<Vec3Like>,
    currentTarget: Readonly<Vec3Like>
  ): ConsensusGuidedTourSnapshot {
    const nextIdx = this.stopSpec.index + delta;
    return this.goToStop(nextIdx, currentCamPos, currentTarget);
  }

  public cancel(
    reason: Exclude<ConsensusGuidedTourSnapshot['cancelReason'], 'none'> = 'user-toggle'
  ): ConsensusGuidedTourSnapshot {
    if (!this.active) return this.getSnapshot();
    this.active = false;
    this.cancelReason = reason;
    this.emit();
    return this.getSnapshot();
  }

  public step(
    rawDtSec: number,
    outCamPos: Vec3Like,
    outTarget: Vec3Like,
    timeScale = 1.0
  ): GuidedTourStepResult {
    if (!this.active) {
      return { applied: false, stopChanged: false, snapshot: this.getSnapshot() };
    }

    const safeScale = Number.isFinite(timeScale) ? Math.max(0, Math.min(3.0, timeScale)) : 1.0;
    const dt = clampTourDt(rawDtSec) * safeScale;
    this.stopElapsedSec += dt;

    const glideSec = this.reducedMotion ? 0.35 : this.stopSpec.glideSec;
    const totalStopSec = glideSec + this.stopSpec.dwellSec;
    let stopChanged = false;

    if (this.stopElapsedSec >= totalStopSec) {
      this.fromPos.x = outCamPos.x;
      this.fromPos.y = outCamPos.y;
      this.fromPos.z = outCamPos.z;
      this.fromTarget.x = outTarget.x;
      this.fromTarget.y = outTarget.y;
      this.fromTarget.z = outTarget.z;
      this.stopSpec = getTourStopByIndex(this.stopSpec.index + 1);
      this.stopElapsedSec = 0;
      stopChanged = true;
    }

    const activeGlideSec = this.reducedMotion ? 0.35 : this.stopSpec.glideSec;
    if (this.stopElapsedSec < activeGlideSec) {
      const u = activeGlideSec > 0 ? this.stopElapsedSec / activeGlideSec : 1;
      interpolateSphericalCamera(
        this.fromPos,
        this.fromTarget,
        this.stopSpec.camPos,
        this.stopSpec.lookAt,
        u,
        outCamPos,
        outTarget
      );
    } else {
      const dwellTime = this.stopElapsedSec - activeGlideSec;
      const swayMag = this.reducedMotion ? 0 : 0.045;
      const swayAngle = Math.sin(dwellTime * 0.65) * swayMag;

      const t = this.stopSpec.lookAt;
      const c = this.stopSpec.camPos;
      offsetToSpherical(c.x - t.x, c.y - t.y, c.z - t.z, this.dwellSphere);
      const theta = this.dwellSphere.theta + swayAngle;
      const sinPhi = Math.sin(this.dwellSphere.phi);

      outTarget.x = t.x;
      outTarget.y = t.y;
      outTarget.z = t.z;
      outCamPos.x = t.x + this.dwellSphere.radius * sinPhi * Math.sin(theta);
      outCamPos.y = t.y + this.dwellSphere.radius * Math.cos(this.dwellSphere.phi);
      outCamPos.z = t.z + this.dwellSphere.radius * sinPhi * Math.cos(theta);
    }

    if (stopChanged) {
      this.emit();
    }

    return { applied: true, stopChanged, snapshot: this.getSnapshot() };
  }

  public getSnapshot(): ConsensusGuidedTourSnapshot {
    const glideSec = this.reducedMotion ? 0.35 : this.stopSpec.glideSec;
    const totalSec = Math.max(0.1, glideSec + this.stopSpec.dwellSec);
    const progress = Math.max(0, Math.min(1, this.stopElapsedSec / totalSec));
    return {
      active: this.active,
      stopIndex: this.stopSpec.index,
      stopCount: CONSENSUS_TOUR_STOPS.length,
      stopSpec: this.stopSpec,
      isGliding: this.active && this.stopElapsedSec < glideSec,
      stopProgress: progress,
      cancelReason: this.cancelReason
    };
  }

  private captureOrigin(camPos: Readonly<Vec3Like>, target: Readonly<Vec3Like>): void {
    this.fromPos.x = camPos.x;
    this.fromPos.y = camPos.y;
    this.fromPos.z = camPos.z;
    this.fromTarget.x = target.x;
    this.fromTarget.y = target.y;
    this.fromTarget.z = target.z;
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}
