/**
 * Wave 21B Guided Cinematic Camera Tour Director for Helios Climate Grid.
 * Pure, deterministic 4-stop camera choreography gliding seamlessly across:
 *  1. HVDC Substation Pedestal Crane, Doppler LiDAR Mast & Autonomous SOV Vessel
 *  2. Airbus H145 Helipad Touchdown & SOV Walk-to-Work Gangway Lock
 *  3. 20-Turbine North Sea Wind Corridor
 *  4. Panoramic Climate Grid
 *
 * Zero per-frame allocations, strict dt <= 0.05s clamping, prefers-reduced-motion compliant.
 */
import type { ClimateActivityPhase } from './climateActivityDirector';

export type ClimateTourStopId =
  | 'hvdc_crane_sov'
  | 'helipad_touchdown'
  | 'wind_corridor'
  | 'panoramic_grid';

export interface ClimateTourStop {
  readonly id: ClimateTourStopId;
  readonly index: number;
  readonly pos: readonly [number, number, number];
  readonly look: readonly [number, number, number];
  readonly driftPos: readonly [number, number, number];
  readonly driftLook: readonly [number, number, number];
  readonly recommendedPhase: ClimateActivityPhase;
  readonly dwellSec: number;
  readonly transitionSec: number;
}

export const MAX_TOUR_DT = 0.05;

export const CLIMATE_TOUR_STOPS: readonly ClimateTourStop[] = [
  {
    id: 'hvdc_crane_sov',
    index: 0,
    pos: [-22.4, 8.6, 54.4],
    look: [-17.2, 5.0, 40.0],
    driftPos: [1.35, 0.28, -0.85],
    driftLook: [0.30, 0.06, -0.16],
    recommendedPhase: 'approach',
    dwellSec: 5.2,
    transitionSec: 1.05,
  },
  {
    id: 'helipad_touchdown',
    index: 1,
    pos: [-24.2, 9.6, 51.0],
    look: [-17.4, 5.7, 39.4],
    driftPos: [-1.05, -0.22, 0.85],
    driftLook: [0.22, -0.04, 0.12],
    recommendedPhase: 'touchdown',
    dwellSec: 5.6,
    transitionSec: 1.5,
  },
  {
    id: 'wind_corridor',
    index: 2,
    pos: [-32.5, 15.2, 29.0],
    look: [4.0, 6.5, -3.5],
    driftPos: [4.4, -1.0, -4.0],
    driftLook: [3.2, -0.25, -1.8],
    recommendedPhase: 'clean_dispatch',
    dwellSec: 5.6,
    transitionSec: 2.0,
  },
  {
    id: 'panoramic_grid',
    index: 3,
    pos: [-45.5, 18.2, 63.5],
    look: [-7.5, 5.8, 17.5],
    driftPos: [5.0, 0.9, -2.4],
    driftLook: [1.4, -0.15, -1.4],
    recommendedPhase: 'clean_dispatch',
    dwellSec: 5.6,
    transitionSec: 2.0,
  },
] as const;

export interface ClimateTourSnapshot {
  active: boolean;
  stopIndex: number;
  stopId: ClimateTourStopId;
  stopCount: number;
  stopElapsedSec: number;
  stopProgress: number;
  isTransitioning: boolean;
  recommendedPhase: ClimateActivityPhase;
  camPosX: number;
  camPosY: number;
  camPosZ: number;
  camLookX: number;
  camLookY: number;
  camLookZ: number;
  reducedMotion: boolean;
}

export interface TourStepResult {
  readonly stopChanged: boolean;
  readonly stopIndex: number;
  readonly stopId: ClimateTourStopId;
  readonly recommendedPhase: ClimateActivityPhase;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Quintic Ken Perlin smootherstep: zero first & second derivatives at endpoints. */
export function smootherstep01(t: number): number {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** Strictly clamps tour frame delta times to [0, MAX_TOUR_DT = 0.05s]. */
export function clampTourDt(rawDtSec: number): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return 0;
  return Math.min(MAX_TOUR_DT, rawDtSec);
}

export class ClimateTourDirector {
  private readonly snapshot: ClimateTourSnapshot;
  private fromPosX = CLIMATE_TOUR_STOPS[0].pos[0];
  private fromPosY = CLIMATE_TOUR_STOPS[0].pos[1];
  private fromPosZ = CLIMATE_TOUR_STOPS[0].pos[2];
  private fromLookX = CLIMATE_TOUR_STOPS[0].look[0];
  private fromLookY = CLIMATE_TOUR_STOPS[0].look[1];
  private fromLookZ = CLIMATE_TOUR_STOPS[0].look[2];

  private readonly stepResult: {
    stopChanged: boolean;
    stopIndex: number;
    stopId: ClimateTourStopId;
    recommendedPhase: ClimateActivityPhase;
  };

  public constructor(reducedMotion = false) {
    const first = CLIMATE_TOUR_STOPS[0];
    this.snapshot = {
      active: false,
      stopIndex: 0,
      stopId: first.id,
      stopCount: CLIMATE_TOUR_STOPS.length,
      stopElapsedSec: 0,
      stopProgress: 0,
      isTransitioning: false,
      recommendedPhase: first.recommendedPhase,
      camPosX: first.pos[0],
      camPosY: first.pos[1],
      camPosZ: first.pos[2],
      camLookX: first.look[0],
      camLookY: first.look[1],
      camLookZ: first.look[2],
      reducedMotion,
    };
    this.stepResult = {
      stopChanged: false,
      stopIndex: 0,
      stopId: first.id,
      recommendedPhase: first.recommendedPhase,
    };
  }

  public isActive(): boolean {
    return this.snapshot.active;
  }

  public setReducedMotion(enabled: boolean): void {
    this.snapshot.reducedMotion = enabled;
  }

  /** Starts the 4-stop tour from the given stop index, optionally gliding smoothly from current camera pose. */
  public start(
    startIndex = 0,
    currentPos?: readonly [number, number, number],
    currentLook?: readonly [number, number, number],
  ): Readonly<ClimateTourSnapshot> {
    const idx = ((startIndex % CLIMATE_TOUR_STOPS.length) + CLIMATE_TOUR_STOPS.length) % CLIMATE_TOUR_STOPS.length;
    const stop = CLIMATE_TOUR_STOPS[idx];
    const s = this.snapshot;

    s.active = true;
    s.stopIndex = idx;
    s.stopId = stop.id;
    s.stopElapsedSec = 0;
    s.stopProgress = 0;
    s.recommendedPhase = stop.recommendedPhase;

    if (currentPos && currentLook && !s.reducedMotion) {
      this.fromPosX = currentPos[0];
      this.fromPosY = currentPos[1];
      this.fromPosZ = currentPos[2];
      this.fromLookX = currentLook[0];
      this.fromLookY = currentLook[1];
      this.fromLookZ = currentLook[2];
      s.isTransitioning = true;
      s.camPosX = currentPos[0];
      s.camPosY = currentPos[1];
      s.camPosZ = currentPos[2];
      s.camLookX = currentLook[0];
      s.camLookY = currentLook[1];
      s.camLookZ = currentLook[2];
    } else {
      this.fromPosX = stop.pos[0];
      this.fromPosY = stop.pos[1];
      this.fromPosZ = stop.pos[2];
      this.fromLookX = stop.look[0];
      this.fromLookY = stop.look[1];
      this.fromLookZ = stop.look[2];
      s.isTransitioning = false;
      s.camPosX = stop.pos[0];
      s.camPosY = stop.pos[1];
      s.camPosZ = stop.pos[2];
      s.camLookX = stop.look[0];
      s.camLookY = stop.look[1];
      s.camLookZ = stop.look[2];
    }

    return s;
  }

  public stop(): void {
    this.snapshot.active = false;
    this.snapshot.isTransitioning = false;
  }

  public jumpToStop(stopIndex: number): Readonly<ClimateTourSnapshot> {
    const idx = ((stopIndex % CLIMATE_TOUR_STOPS.length) + CLIMATE_TOUR_STOPS.length) % CLIMATE_TOUR_STOPS.length;
    const stop = CLIMATE_TOUR_STOPS[idx];
    const s = this.snapshot;

    this.fromPosX = s.camPosX;
    this.fromPosY = s.camPosY;
    this.fromPosZ = s.camPosZ;
    this.fromLookX = s.camLookX;
    this.fromLookY = s.camLookY;
    this.fromLookZ = s.camLookZ;

    s.stopIndex = idx;
    s.stopId = stop.id;
    s.stopElapsedSec = 0;
    s.stopProgress = 0;
    s.recommendedPhase = stop.recommendedPhase;
    s.isTransitioning = !s.reducedMotion;

    if (s.reducedMotion) {
      s.camPosX = stop.pos[0];
      s.camPosY = stop.pos[1];
      s.camPosZ = stop.pos[2];
      s.camLookX = stop.look[0];
      s.camLookY = stop.look[1];
      s.camLookZ = stop.look[2];
    }

    return s;
  }

  public getSnapshot(): Readonly<ClimateTourSnapshot> {
    return this.snapshot;
  }

  /**
   * Advances guided tour kinematics by rawDtSec (clamped to <= 0.05s) with ZERO allocations.
   */
  public step(rawDtSec: number, drawerShift = 0): TourStepResult {
    const s = this.snapshot;
    this.stepResult.stopChanged = false;
    this.stepResult.stopIndex = s.stopIndex;
    this.stepResult.stopId = s.stopId;
    this.stepResult.recommendedPhase = s.recommendedPhase;

    if (!s.active) {
      return this.stepResult;
    }

    const dt = clampTourDt(rawDtSec);
    if (dt <= 0) {
      return this.stepResult;
    }

    let stop = CLIMATE_TOUR_STOPS[s.stopIndex];
    const totalSegmentSec = stop.transitionSec + stop.dwellSec;
    s.stopElapsedSec += dt;

    if (s.stopElapsedSec >= totalSegmentSec) {
      const nextIdx = (s.stopIndex + 1) % CLIMATE_TOUR_STOPS.length;
      const carry = s.stopElapsedSec - totalSegmentSec;
      this.fromPosX = s.camPosX;
      this.fromPosY = s.camPosY;
      this.fromPosZ = s.camPosZ;
      this.fromLookX = s.camLookX;
      this.fromLookY = s.camLookY;
      this.fromLookZ = s.camLookZ;

      s.stopIndex = nextIdx;
      stop = CLIMATE_TOUR_STOPS[nextIdx];
      s.stopId = stop.id;
      s.recommendedPhase = stop.recommendedPhase;
      s.stopElapsedSec = carry;
      this.stepResult.stopChanged = true;
      this.stepResult.stopIndex = nextIdx;
      this.stepResult.stopId = stop.id;
      this.stepResult.recommendedPhase = stop.recommendedPhase;
    }

    const activeTotal = stop.transitionSec + stop.dwellSec;
    s.stopProgress = clamp01(s.stopElapsedSec / activeTotal);

    const lookShiftX = drawerShift * 0.65;

    if (s.reducedMotion) {
      s.isTransitioning = false;
      s.camPosX = stop.pos[0];
      s.camPosY = stop.pos[1];
      s.camPosZ = stop.pos[2];
      s.camLookX = stop.look[0] + lookShiftX;
      s.camLookY = stop.look[1];
      s.camLookZ = stop.look[2];
      return this.stepResult;
    }

    if (s.stopElapsedSec < stop.transitionSec) {
      // Silky quintic-eased cinematic glide between tour stops
      s.isTransitioning = true;
      const u = smootherstep01(s.stopElapsedSec / Math.max(0.001, stop.transitionSec));
      // Subtle vertical arc lift during longer glides so camera never clips turbines or helideck
      const arcLift = Math.sin(u * Math.PI) * 1.1;
      s.camPosX = this.fromPosX + (stop.pos[0] - this.fromPosX) * u;
      s.camPosY = this.fromPosY + (stop.pos[1] - this.fromPosY) * u + arcLift;
      s.camPosZ = this.fromPosZ + (stop.pos[2] - this.fromPosZ) * u;
      s.camLookX = this.fromLookX + (stop.look[0] + lookShiftX - this.fromLookX) * u;
      s.camLookY = this.fromLookY + (stop.look[1] - this.fromLookY) * u;
      s.camLookZ = this.fromLookZ + (stop.look[2] - this.fromLookZ) * u;
    } else {
      // Gentle cinema-drone parallax drift while dwelling at stop
      s.isTransitioning = false;
      const dwellU = clamp01((s.stopElapsedSec - stop.transitionSec) / Math.max(0.001, stop.dwellSec));
      const driftEase = smootherstep01(dwellU);
      s.camPosX = stop.pos[0] + stop.driftPos[0] * driftEase;
      s.camPosY = stop.pos[1] + stop.driftPos[1] * driftEase;
      s.camPosZ = stop.pos[2] + stop.driftPos[2] * driftEase;
      s.camLookX = stop.look[0] + lookShiftX + stop.driftLook[0] * driftEase;
      s.camLookY = stop.look[1] + stop.driftLook[1] * driftEase;
      s.camLookZ = stop.look[2] + stop.driftLook[2] * driftEase;
    }

    return this.stepResult;
  }
}
