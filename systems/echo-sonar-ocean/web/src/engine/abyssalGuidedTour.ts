import type { AbyssalActivityPhase } from "./abyssalActivityDirector";

/**
 * Wave 19E 4-Stop Guided Cinematic Camera Tour Director for Echo Sonar Ocean.
 *
 * Pure deterministic, zero-allocation-per-frame cinematic camera choreography gliding
 * smoothly across all 4 signature abyssal landmarks:
 *  1. BATHYSPHERE  -> Panoramic Bathysphere & Marine Acoustic Scientist (SUB_DIVE)
 *  2. AUV_SWATH    -> HUGIN-6000 AUV & 128-Beam Multibeam Sonar Swath (MULTIBEAM_PING)
 *  3. MANTA_BIO    -> Giant Bioluminescent Manta Ray & Lantern Fish School (BIO_CONTACT)
 *  4. BLACK_SMOKERS -> 380C Hydrothermal Black Smokers & Trench Lock (SEABED_LOCK)
 */

export type GuidedTourStopId =
  | "BATHYSPHERE"
  | "AUV_SWATH"
  | "MANTA_BIO"
  | "BLACK_SMOKERS";

export interface GuidedTourStopSpec {
  readonly id: GuidedTourStopId;
  readonly index: number;
  readonly linkedPhase: AbyssalActivityPhase;
  readonly durationSec: number;
}

export const GUIDED_TOUR_STOPS: readonly GuidedTourStopSpec[] = [
  { id: "BATHYSPHERE", index: 0, linkedPhase: "SUB_DIVE", durationSec: 7.5 },
  { id: "AUV_SWATH", index: 1, linkedPhase: "MULTIBEAM_PING", durationSec: 7.5 },
  { id: "MANTA_BIO", index: 2, linkedPhase: "BIO_CONTACT", durationSec: 7.5 },
  { id: "BLACK_SMOKERS", index: 3, linkedPhase: "SEABED_LOCK", durationSec: 7.5 },
] as const;

export const MAX_TOUR_DT_SEC = 0.05;

export interface Vec3Like {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface GuidedTourAnchors {
  readonly bathysphere: Vec3Like;
  readonly auv: Vec3Like;
  readonly manta: Vec3Like;
  readonly vent: Vec3Like;
}

export interface GuidedTourCameraPose {
  active: boolean;
  stopId: GuidedTourStopId;
  stopIndex: number;
  totalStops: number;
  stopProgress: number;
  linkedPhase: AbyssalActivityPhase;
  posX: number;
  posY: number;
  posZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
}

export interface AbyssalGuidedTourOptions {
  readonly stopDurationSec?: number;
  readonly onStopChange?: (stopId: GuidedTourStopId, stopIndex: number, linkedPhase: AbyssalActivityPhase) => void;
}

export function clampTourDt(rawDtSec: number): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return 0;
  }
  return rawDtSec > MAX_TOUR_DT_SEC ? MAX_TOUR_DT_SEC : rawDtSec;
}

export function getNextTourStopIndex(currentIndex: number): number {
  const safeIdx = Number.isFinite(currentIndex) ? Math.floor(currentIndex) : 0;
  return ((safeIdx % GUIDED_TOUR_STOPS.length) + GUIDED_TOUR_STOPS.length + 1) % GUIDED_TOUR_STOPS.length;
}

export class AbyssalGuidedTourDirector {
  private active = false;
  private stopIndex = 0;
  private stopElapsedSec = 0;
  private readonly stopDurationOverride?: number;
  private readonly onStopChange?: (
    stopId: GuidedTourStopId,
    stopIndex: number,
    linkedPhase: AbyssalActivityPhase
  ) => void;

  /** Pre-allocated mutable camera pose output (ZERO per-frame heap allocations). */
  public readonly pose: GuidedTourCameraPose = {
    active: false,
    stopId: "BATHYSPHERE",
    stopIndex: 0,
    totalStops: GUIDED_TOUR_STOPS.length,
    stopProgress: 0,
    linkedPhase: "SUB_DIVE",
    posX: 13.8,
    posY: 6.4,
    posZ: 12.2,
    lookX: 11.2,
    lookY: 5.4,
    lookZ: 7.4,
  };

  public constructor(options: AbyssalGuidedTourOptions = {}) {
    this.stopDurationOverride =
      options.stopDurationSec !== undefined ? Math.max(1.5, options.stopDurationSec) : undefined;
    this.onStopChange = options.onStopChange;
  }

  public isActive(): boolean {
    return this.active;
  }

  public getStopIndex(): number {
    return this.stopIndex;
  }

  public getStopSpec(): GuidedTourStopSpec {
    return GUIDED_TOUR_STOPS[this.stopIndex];
  }

  public start(initialStopIndex = 0): void {
    const clampedIdx =
      ((Math.floor(initialStopIndex) % GUIDED_TOUR_STOPS.length) + GUIDED_TOUR_STOPS.length) %
      GUIDED_TOUR_STOPS.length;
    this.active = true;
    this.stopIndex = clampedIdx;
    this.stopElapsedSec = 0;
    const spec = GUIDED_TOUR_STOPS[this.stopIndex];
    this.pose.active = true;
    this.pose.stopId = spec.id;
    this.pose.stopIndex = this.stopIndex;
    this.pose.stopProgress = 0;
    this.pose.linkedPhase = spec.linkedPhase;
    this.onStopChange?.(spec.id, this.stopIndex, spec.linkedPhase);
  }

  public stop(): void {
    this.active = false;
    this.pose.active = false;
  }

  public setActive(enabled: boolean): void {
    if (enabled === this.active) return;
    if (enabled) {
      this.start(0);
    } else {
      this.stop();
    }
  }

  /**
   * Advances tour timer (strictly clamped to <= 0.05s) and computes live camera
   * position + lookAt tracking the active abyssal hero without allocating.
   */
  public step(
    rawDtSec: number,
    anchors: GuidedTourAnchors,
    reducedMotion = false
  ): GuidedTourCameraPose {
    const dt = clampTourDt(rawDtSec);
    const spec = GUIDED_TOUR_STOPS[this.stopIndex];
    const duration = this.stopDurationOverride ?? spec.durationSec;

    if (this.active) {
      this.stopElapsedSec += dt;
      if (this.stopElapsedSec >= duration) {
        this.stopElapsedSec -= duration;
        this.stopIndex = getNextTourStopIndex(this.stopIndex);
        const nextSpec = GUIDED_TOUR_STOPS[this.stopIndex];
        this.onStopChange?.(nextSpec.id, this.stopIndex, nextSpec.linkedPhase);
      }
    }

    const activeSpec = GUIDED_TOUR_STOPS[this.stopIndex];
    const activeDuration = this.stopDurationOverride ?? activeSpec.durationSec;
    const progress = Math.max(0, Math.min(1, this.stopElapsedSec / activeDuration));
    const sweep = reducedMotion ? 0 : (progress - 0.5) * 1.15;

    const p = this.pose;
    p.active = this.active;
    p.stopId = activeSpec.id;
    p.stopIndex = this.stopIndex;
    p.totalStops = GUIDED_TOUR_STOPS.length;
    p.stopProgress = progress;
    p.linkedPhase = activeSpec.linkedPhase;

    if (activeSpec.id === "BATHYSPHERE") {
      // Hero 3/4 panoramic framing of the illuminated Bathysphere, smiling Marine Scientist & sonar waterfall console
      const b = anchors.bathysphere;
      p.posX = b.x + 2.55 + Math.sin(sweep) * 1.35;
      p.posY = b.y + 0.95 + Math.cos(sweep) * 0.22;
      p.posZ = b.z + 5.15 + Math.cos(sweep) * 0.45;
      p.lookX = b.x - 0.15;
      p.lookY = b.y + 0.05;
      p.lookZ = b.z + 0.12;
    } else if (activeSpec.id === "AUV_SWATH") {
      // Dramatic oblique tracking shot across HUGIN-6000 AUV & 128-beam volumetric cyan swath fan
      const a = anchors.auv;
      p.posX = a.x + 5.9 + Math.sin(sweep) * 1.65;
      p.posY = a.y + 2.65 + Math.cos(sweep) * 0.28;
      p.posZ = a.z + 6.5 + Math.cos(sweep) * 0.75;
      p.lookX = a.x + 0.1;
      p.lookY = a.y - 1.15;
      p.lookZ = a.z + 0.4;
    } else if (activeSpec.id === "MANTA_BIO") {
      // Sweeping underwater cinema track of the Giant Bioluminescent Manta Ray & 18 lantern fish
      const m = anchors.manta;
      p.posX = m.x + 4.35 + Math.sin(sweep) * 1.55;
      p.posY = m.y + 1.85 + Math.cos(sweep) * 0.25;
      p.posZ = m.z + 5.35 + Math.cos(sweep) * 0.85;
      p.lookX = m.x;
      p.lookY = m.y - 0.08;
      p.lookZ = m.z;
    } else {
      // BLACK_SMOKERS: Low-to-mid dramatic volcanic vista across 380C chimneys, mineral plumes & Mariana trench
      const v = anchors.vent;
      p.posX = v.x + 5.6 + Math.sin(sweep) * 1.85;
      p.posY = v.y + 3.15 + Math.cos(sweep) * 0.30;
      p.posZ = v.z + 7.1 + Math.cos(sweep) * 0.95;
      p.lookX = v.x - 0.65;
      p.lookY = v.y + 1.45;
      p.lookZ = v.z + 0.75;
    }

    return p;
  }
}
