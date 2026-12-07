/**
 * Deterministic Wave 21B Living World Activity Director & Multi-Actor Kinematics Engine
 * for PyroTwin Sierra Canyon Wildfire Command.
 *
 * Context-Authentic Non-Human Actors:
 *   1. CAL FIRE / USFS DC-10-30 VLAT Airtanker + Phos-Chek Drop Curtain
 *   2. Incident Command Bell-412 Recon Helicopter + Thermal IR LiDAR Cone
 *   3. Mobile Doppler Fire-Weather Radar Truck & Spinning Dish Mast + Telemetry Uplinks
 *   4. Autonomous Tracked Fire-Line Dozer (Robotic Firebreak Crawler)
 *
 * Pure TypeScript (zero DOM/WebGL side effects, zero per-frame allocations)
 * so Vitest tests exercise all 4 phases, dt clamping, auto-cycle transitions,
 * and air/ground non-human actor kinematics directly.
 */

export type WildfireActivityPhaseId = 'recon' | 'airtanker' | 'wind_gust' | 'line_held';

export type RadarRigModeId = 'doppler_scan' | 'vlat_track' | 'storm_alert' | 'perimeter_lock';
export type DozerModeId = 'survey_grade' | 'tie_in_anchor' | 'flank_push' | 'line_secured';
export type LidarColorMode = 'cyan' | 'amber' | 'emerald';

export interface WildfireActivityPhaseSpec {
  readonly id: WildfireActivityPhaseId;
  readonly index: 1 | 2 | 3 | 4;
  readonly code: '01' | '02' | '03' | '04';
  readonly accent: 'cyan' | 'ember' | 'amber' | 'sage';
  readonly durationSec: number;
}

export const WILDFIRE_ACTIVITY_PHASES: readonly WildfireActivityPhaseSpec[] = [
  { id: 'recon', index: 1, code: '01', accent: 'cyan', durationSec: 10.5 },
  { id: 'airtanker', index: 2, code: '02', accent: 'ember', durationSec: 11.0 },
  { id: 'wind_gust', index: 3, code: '03', accent: 'amber', durationSec: 9.5 },
  { id: 'line_held', index: 4, code: '04', accent: 'sage', durationSec: 10.5 },
] as const;

export const MAX_DIRECTOR_DT_SEC = 0.05;

const DEFAULT_COMMAND_RIG_XZ: readonly [number, number] = [-3.2, 26.2];
const DEFAULT_DOZER_START_XZ: readonly [number, number] = [-1.8, 17.6];
const DEFAULT_DOZER_END_XZ: readonly [number, number] = [-10.8, 27.0];

export interface WildfireDirectorState {
  phase: WildfireActivityPhaseId;
  previousPhase: WildfireActivityPhaseId;
  autoCycle: boolean;
  phaseElapsedSec: number;
  totalElapsedSec: number;
  phaseBlend: number;
  cycleCount: number;
}

export interface WildfireChoreographyContext {
  readonly retCenterX: number;
  readonly retCenterZ: number;
  readonly retTangentX: number;
  readonly retTangentZ: number;
  readonly windDirX: number;
  readonly windDirZ: number;
  readonly ignitionX: number;
  readonly ignitionZ: number;
  readonly retHalfLen: number;
  readonly headWorld: number;
  readonly slopeDeg: number;
  readonly terrainHalfSize: number;
  readonly commandPostXZ?: readonly [number, number];
  readonly dozerStartXZ?: readonly [number, number];
  readonly dozerEndXZ?: readonly [number, number];
  readonly sampleElevation: (x: number, z: number, slopeDeg: number) => number;
}

export interface AirtankerKinematics {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  bankRoll: number;
  retardantDropStrength: number;
  strobePulse: number;
}

export interface HelicopterKinematics {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  mainRotorAngle: number;
  tailRotorAngle: number;
  lidarBeamActive: boolean;
  lidarIntensity: number;
  lidarColorMode: LidarColorMode;
  lidarTargetX: number;
  lidarTargetY: number;
  lidarTargetZ: number;
}

export interface RadarRigKinematics {
  mode: RadarRigModeId;
  /** World-space Doppler dish azimuth heading in radians. */
  dishAzimuth: number;
  /** Upward dish tilt angle in radians. */
  dishElevation: number;
  radarSweepSpeed: number;
  /** World-space Rothermel wind-vector vane yaw in radians. */
  windVaneYaw: number;
  /** Alternating emergency roof lightbar strobe [0..1]. */
  strobePhase: number;
  /** Pulsing amber/cyan telemetry uplink arc intensity to Bell-412 chopper [0..1]. */
  uplinkToHeliStrength: number;
  /** Pulsing amber/ember telemetry uplink arc intensity to DC-10 VLAT [0..1]. */
  uplinkToVlatStrength: number;
  /** Pulsing ground telemetry link intensity to Autonomous Fire-Line Dozer [0..1]. */
  uplinkToDozerStrength: number;
}

export interface FirelineDozerKinematics {
  mode: DozerModeId;
  /** Normalized progress along defensive flank corridor [0..1]. */
  progress: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Hydraulic blade pitch in radians (negative = cutting mineral earth, positive = raised). */
  bladePitch: number;
  /** Normalized blade engagement [0..1]. */
  bladeEngaged: number;
  /** Continuous caterpillar drive-sprocket rotation angle in radians. */
  trackPhase: number;
  /** Continuous 360-deg roof autonomy LiDAR sensor spin angle in radians. */
  lidarSpinAngle: number;
  /** Churning dirt-berm / dust plume intensity at bulldozer blade corners [0..1]. */
  dustIntensity: number;
  /** Fraction of freshly graded mineral-earth containment trench revealed [0.25..1]. */
  trenchFraction: number;
}

export interface EnvironmentChoreography {
  flameScale: number;
  windBoostFactor: number;
  emberBoostFactor: number;
  retardantRidgeGlow: number;
  emeraldPerimeterStrength: number;
  anemometerSpinSpeed: number;
  extinguishBlend: number;
  tacticalScreenMode: WildfireActivityPhaseId;
}

export interface WildfireChoreographyFrame {
  phase: WildfireActivityPhaseId;
  phaseBlend: number;
  airtanker: AirtankerKinematics;
  helicopter: HelicopterKinematics;
  radarRig: RadarRigKinematics;
  dozer: FirelineDozerKinematics;
  environment: EnvironmentChoreography;
}

/** Clamps raw frame delta strictly to [0, 0.05] seconds (20 Hz floor). */
export function clampDirectorDt(rawDtSec: number, maxDt = MAX_DIRECTOR_DT_SEC): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return 0;
  }
  return rawDtSec > maxDt ? maxDt : rawDtSec;
}

export function getPhaseSpec(phase: WildfireActivityPhaseId): WildfireActivityPhaseSpec {
  for (let i = 0; i < WILDFIRE_ACTIVITY_PHASES.length; i++) {
    if (WILDFIRE_ACTIVITY_PHASES[i].id === phase) {
      return WILDFIRE_ACTIVITY_PHASES[i];
    }
  }
  return WILDFIRE_ACTIVITY_PHASES[0];
}

export function getNextActivityPhase(phase: WildfireActivityPhaseId): WildfireActivityPhaseId {
  const idx = WILDFIRE_ACTIVITY_PHASES.findIndex((p) => p.id === phase);
  const nextIdx = idx < 0 ? 0 : (idx + 1) % WILDFIRE_ACTIVITY_PHASES.length;
  return WILDFIRE_ACTIVITY_PHASES[nextIdx].id;
}

export function createWildfireDirectorState(
  initialPhase: WildfireActivityPhaseId = 'recon',
  autoCycle = false,
): WildfireDirectorState {
  return {
    phase: initialPhase,
    previousPhase: initialPhase,
    autoCycle,
    phaseElapsedSec: 0,
    totalElapsedSec: 0,
    phaseBlend: 1,
    cycleCount: 0,
  };
}

export function setWildfireDirectorPhase(
  state: WildfireDirectorState,
  nextPhase: WildfireActivityPhaseId,
  preserveAutoCycle = false,
): WildfireDirectorState {
  if (state.phase === nextPhase) {
    return {
      ...state,
      autoCycle: preserveAutoCycle ? state.autoCycle : false,
    };
  }
  return {
    ...state,
    previousPhase: state.phase,
    phase: nextPhase,
    phaseElapsedSec: 0,
    phaseBlend: 0,
    autoCycle: preserveAutoCycle ? state.autoCycle : false,
  };
}

export function toggleWildfireAutoCycle(
  state: WildfireDirectorState,
  enabled?: boolean,
): WildfireDirectorState {
  const nextEnabled = enabled === undefined ? !state.autoCycle : enabled;
  return {
    ...state,
    autoCycle: nextEnabled,
  };
}

/**
 * Advances the director state in-place with strict dt clamping (zero per-frame GC allocations).
 * Returns true if an automatic phase transition occurred on this step.
 */
export function stepWildfireDirectorInPlace(
  state: WildfireDirectorState,
  rawDtSec: number,
  isPlaying = true,
): boolean {
  const dt = clampDirectorDt(rawDtSec);
  if (!isPlaying || dt <= 0) {
    return false;
  }

  state.totalElapsedSec += dt;
  state.phaseElapsedSec += dt;
  state.phaseBlend = Math.min(1, state.phaseBlend + dt * 2.4);

  if (!state.autoCycle) {
    return false;
  }

  const spec = getPhaseSpec(state.phase);
  if (state.phaseElapsedSec >= spec.durationSec) {
    const next = getNextActivityPhase(state.phase);
    state.previousPhase = state.phase;
    state.phase = next;
    state.phaseElapsedSec = 0;
    state.phaseBlend = 0;
    if (next === 'recon') {
      state.cycleCount += 1;
    }
    return true;
  }
  return false;
}

export function createChoreographyFrameBuffer(): WildfireChoreographyFrame {
  return {
    phase: 'recon',
    phaseBlend: 1,
    airtanker: {
      x: 0,
      y: 16,
      z: 0,
      vx: 1,
      vz: 0,
      yaw: 0,
      pitch: 0,
      bankRoll: 0,
      retardantDropStrength: 0,
      strobePulse: 0,
    },
    helicopter: {
      x: 0,
      y: 12,
      z: 0,
      vx: 1,
      vz: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      mainRotorAngle: 0,
      tailRotorAngle: 0,
      lidarBeamActive: true,
      lidarIntensity: 0.9,
      lidarColorMode: 'cyan',
      lidarTargetX: 0,
      lidarTargetY: 2,
      lidarTargetZ: 0,
    },
    radarRig: {
      mode: 'doppler_scan',
      dishAzimuth: 0,
      dishElevation: 0.28,
      radarSweepSpeed: 1.9,
      windVaneYaw: 0,
      strobePhase: 0,
      uplinkToHeliStrength: 0.9,
      uplinkToVlatStrength: 0.65,
      uplinkToDozerStrength: 0.72,
    },
    dozer: {
      mode: 'survey_grade',
      progress: 0.35,
      x: -9.5,
      y: 4.0,
      z: 20.3,
      yaw: 2.28,
      bladePitch: -0.18,
      bladeEngaged: 0.85,
      trackPhase: 0,
      lidarSpinAngle: 0,
      dustIntensity: 0.65,
      trenchFraction: 0.55,
    },
    environment: {
      flameScale: 1,
      windBoostFactor: 1,
      emberBoostFactor: 1,
      retardantRidgeGlow: 0.25,
      emeraldPerimeterStrength: 0,
      anemometerSpinSpeed: 3.0,
      extinguishBlend: 0,
      tacticalScreenMode: 'recon',
    },
  };
}

function clampTerrainCoord(v: number, halfSize: number): number {
  const limit = halfSize - 3;
  return v < -limit ? -limit : v > limit ? limit : v;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Evaluates deterministic kinematics for DC-10 VLAT, Bell-412 Recon Helicopter,
 * Mobile Doppler Fire-Weather Radar Rig, Autonomous Tracked Fire-Line Dozer,
 * and environment response directly into `out` (zero GC allocs).
 */
export function evaluateWildfireChoreography(
  state: Readonly<WildfireDirectorState>,
  ctx: WildfireChoreographyContext,
  out: WildfireChoreographyFrame,
): WildfireChoreographyFrame {
  const phase = state.phase;
  const pt = state.phaseElapsedSec;
  const tt = state.totalElapsedSec;
  const blend = state.phaseBlend;

  const rtx = ctx.retTangentX;
  const rtz = ctx.retTangentZ;
  let rnx = -rtz;
  let rnz = rtx;
  if (rnx * ctx.windDirX + rnz * ctx.windDirZ < 0) {
    rnx = -rnx;
    rnz = -rnz;
  }

  out.phase = phase;
  out.phaseBlend = blend;

  // -------------------------------------------------------------------------
  // 1. CAL FIRE / DC-10-30 Very Large Air Tanker (VLAT) Kinematics
  // -------------------------------------------------------------------------
  const orbitSpan = Math.max(22.0, ctx.retHalfLen * 1.42);
  let alongTang = 0;
  let offsetNorm = 0;
  let dTang = 1;
  let dNorm = 0;
  let altAboveGround = 12.0;
  let bankRoll = 0;
  let pitch = -0.04;
  let dropStrength = 0.0;

  if (phase === 'recon') {
    const ang = tt * 0.42 - 0.55;
    alongTang = Math.sin(ang) * (orbitSpan * 0.95);
    offsetNorm = 11.5 + (Math.cos(ang) - 1.0) * 6.0;
    dTang = Math.cos(ang) * (orbitSpan * 0.95);
    dNorm = -Math.sin(ang) * 6.0;
    altAboveGround = 16.5 + Math.sin(ang * 2.0) * 0.9;
    bankRoll = Math.sin(ang) * 0.28;
    pitch = -0.02;
    dropStrength = 0.0;
  } else if (phase === 'airtanker') {
    const ang = pt * 0.56 + 0.12;
    alongTang = Math.sin(ang) * (orbitSpan * 1.05);
    offsetNorm = -1.2 + (Math.cos(ang) - 1.0) * 9.5;
    dTang = Math.cos(ang) * (orbitSpan * 1.05);
    dNorm = -Math.sin(ang) * 9.5;
    altAboveGround = 8.4 + Math.sin(ang * 2.0) * 0.75;
    bankRoll = -0.18 + Math.sin(ang) * 0.34;
    pitch = -0.065;
    const frontLegFactor = Math.max(0, Math.cos(ang));
    dropStrength = 0.78 + 0.22 * frontLegFactor;
  } else if (phase === 'wind_gust') {
    const ang = pt * 0.68 + 0.55;
    alongTang = Math.sin(ang) * (orbitSpan * 0.92);
    offsetNorm = 7.5 + (Math.cos(ang) - 1.0) * 8.0;
    dTang = Math.cos(ang) * (orbitSpan * 0.92);
    dNorm = -Math.sin(ang) * 8.0;
    const turbHeave = Math.sin(tt * 5.2) * 0.55;
    altAboveGround = 14.8 + Math.sin(ang * 1.5) * 1.4 + turbHeave;
    bankRoll = Math.sin(ang) * 0.44 + Math.cos(tt * 4.6) * 0.06;
    pitch = 0.07;
    dropStrength = 0.28;
  } else {
    const ang = pt * 0.45 - 0.15;
    alongTang = Math.sin(ang) * (orbitSpan * 0.92);
    offsetNorm = 6.5 + (Math.cos(ang) - 1.0) * 5.5;
    dTang = Math.cos(ang) * (orbitSpan * 0.92);
    dNorm = -Math.sin(ang) * 5.5;
    altAboveGround = 13.8 + Math.sin(pt * 1.4) * 0.45;
    bankRoll = Math.sin(pt * 2.2) * 0.16;
    pitch = 0.01;
    dropStrength = 0.0;
  }

  const vlatX = clampTerrainCoord(ctx.retCenterX + rtx * alongTang + rnx * offsetNorm, ctx.terrainHalfSize);
  const vlatZ = clampTerrainCoord(ctx.retCenterZ + rtz * alongTang + rnz * offsetNorm, ctx.terrainHalfSize);
  const vlatGround = ctx.sampleElevation(vlatX, vlatZ, ctx.slopeDeg);
  const vx = rtx * dTang + rnx * dNorm;
  const vz = rtz * dTang + rnz * dNorm;

  out.airtanker.x = vlatX;
  out.airtanker.y = vlatGround + altAboveGround;
  out.airtanker.z = vlatZ;
  out.airtanker.vx = vx;
  out.airtanker.vz = vz;
  out.airtanker.yaw = Math.atan2(vx, vz);
  out.airtanker.pitch = pitch;
  out.airtanker.bankRoll = bankRoll;
  out.airtanker.retardantDropStrength = dropStrength;
  out.airtanker.strobePulse = Math.pow(0.5 + 0.5 * Math.sin(tt * 7.5), 4);

  // -------------------------------------------------------------------------
  // 2. Incident Command Bell-412 Recon Helicopter Kinematics & IR LiDAR Cone
  // -------------------------------------------------------------------------
  let hAlong = 0;
  let hNorm = 0;
  let hDTang = 1;
  let hDNorm = 0;
  let hAlt = 10.5;
  let hPitch = 0.08;
  let hRoll = 0.0;
  let lidarActive = true;
  let lidarIntensity = 0.9;
  let lidarColor: LidarColorMode = 'cyan';
  let lidarSpanOffset = 0;

  if (phase === 'recon') {
    const hAng = pt * 0.58 - 0.12;
    hAlong = Math.sin(hAng) * 12.5;
    hNorm = -3.2 + Math.cos(hAng) * 4.2;
    hDTang = Math.cos(hAng) * 12.5;
    hDNorm = -Math.sin(hAng) * 4.2;
    hAlt = 9.8 + Math.sin(tt * 1.9) * 0.45;
    hPitch = 0.11;
    hRoll = -Math.sin(hAng) * 0.18;
    lidarActive = true;
    lidarIntensity = 1.0;
    lidarColor = 'cyan';
    lidarSpanOffset = Math.sin(pt * 1.45) * 4.5;
  } else if (phase === 'airtanker') {
    const hAng = pt * 0.52 + 0.25;
    hAlong = 13.5 + Math.sin(hAng) * 3.8;
    hNorm = 5.5 + Math.cos(hAng) * 3.2;
    hDTang = Math.cos(hAng) * 3.8;
    hDNorm = -Math.sin(hAng) * 3.2;
    hAlt = 13.2 + Math.sin(tt * 1.7) * 0.4;
    hPitch = 0.06;
    hRoll = -0.14;
    lidarActive = true;
    lidarIntensity = 0.82;
    lidarColor = 'cyan';
    lidarSpanOffset = -4.0 + Math.sin(pt * 1.2) * 3.0;
  } else if (phase === 'wind_gust') {
    const hAng = pt * 0.85;
    hAlong = -9.5 + Math.sin(hAng) * 5.0;
    hNorm = -4.0 + Math.cos(hAng) * 3.4;
    hDTang = Math.cos(hAng) * 5.0;
    hDNorm = -Math.sin(hAng) * 3.4;
    hAlt = 10.6 + Math.sin(tt * 6.4) * 0.55;
    hPitch = 0.20 + Math.sin(tt * 5.1) * 0.04;
    hRoll = 0.18 * Math.cos(tt * 3.8);
    lidarActive = true;
    lidarIntensity = 0.94;
    lidarColor = 'amber';
    lidarSpanOffset = Math.sin(pt * 2.3) * 6.0;
  } else {
    const hAng = pt * 0.44 + 0.1;
    hAlong = -5.0 + Math.sin(hAng) * 10.5;
    hNorm = 0.8 + Math.cos(hAng) * 2.6;
    hDTang = Math.cos(hAng) * 10.5;
    hDNorm = -Math.sin(hAng) * 2.6;
    hAlt = 9.6 + Math.sin(tt * 1.5) * 0.3;
    hPitch = 0.04;
    hRoll = -Math.sin(hAng) * 0.08;
    lidarActive = true;
    lidarIntensity = 0.88;
    lidarColor = 'emerald';
    lidarSpanOffset = Math.sin(pt * 1.1) * 3.5;
  }

  const heliX = clampTerrainCoord(ctx.retCenterX + rtx * hAlong + rnx * hNorm, ctx.terrainHalfSize);
  const heliZ = clampTerrainCoord(ctx.retCenterZ + rtz * hAlong + rnz * hNorm, ctx.terrainHalfSize);
  const heliGround = ctx.sampleElevation(heliX, heliZ, ctx.slopeDeg);
  const hvx = rtx * hDTang + rnx * hDNorm;
  const hvz = rtz * hDTang + rnz * hDNorm;

  const targetX = clampTerrainCoord(
    ctx.retCenterX + rtx * (hAlong * 0.55 + lidarSpanOffset) + rnx * (phase === 'recon' ? -2.2 : 0.0),
    ctx.terrainHalfSize,
  );
  const targetZ = clampTerrainCoord(
    ctx.retCenterZ + rtz * (hAlong * 0.55 + lidarSpanOffset) + rnz * (phase === 'recon' ? -2.2 : 0.0),
    ctx.terrainHalfSize,
  );
  const targetY = ctx.sampleElevation(targetX, targetZ, ctx.slopeDeg) + 0.3;

  out.helicopter.x = heliX;
  out.helicopter.y = heliGround + hAlt;
  out.helicopter.z = heliZ;
  out.helicopter.vx = hvx;
  out.helicopter.vz = hvz;
  out.helicopter.yaw = Math.atan2(hvx, hvz);
  out.helicopter.pitch = hPitch;
  out.helicopter.roll = hRoll;
  out.helicopter.mainRotorAngle = (tt * (phase === 'wind_gust' ? 28.0 : 21.0)) % (Math.PI * 2);
  out.helicopter.tailRotorAngle = (tt * 34.0) % (Math.PI * 2);
  out.helicopter.lidarBeamActive = lidarActive;
  out.helicopter.lidarIntensity = lidarIntensity;
  out.helicopter.lidarColorMode = lidarColor;
  out.helicopter.lidarTargetX = targetX;
  out.helicopter.lidarTargetY = targetY;
  out.helicopter.lidarTargetZ = targetZ;

  // -------------------------------------------------------------------------
  // 3. Mobile Doppler Fire-Weather Radar Truck & Spinning Dish Mast Kinematics
  // -------------------------------------------------------------------------
  const [cmdX, cmdZ] = ctx.commandPostXZ ?? DEFAULT_COMMAND_RIG_XZ;
  const windVaneYaw = Math.atan2(ctx.windDirX, ctx.windDirZ);

  let radarMode: RadarRigModeId = 'doppler_scan';
  let dishAzimuth = 0;
  let dishElevation = 0.28;
  let radarSweepSpeed = 1.9;
  let strobeRate = 4.2;
  let uplinkHeli = 0.92;
  let uplinkVlat = 0.65;
  let uplinkDozer = 0.72;

  if (phase === 'recon') {
    radarMode = 'doppler_scan';
    radarSweepSpeed = 1.95;
    dishAzimuth = (tt * radarSweepSpeed) % (Math.PI * 2);
    dishElevation = 0.26 + Math.sin(tt * 1.2) * 0.06;
    strobeRate = 4.0;
    uplinkHeli = 0.96;
    uplinkVlat = 0.62;
    uplinkDozer = 0.76;
  } else if (phase === 'airtanker') {
    // Active radar lock tracking the DC-10 VLAT along the retardant drop corridor
    radarMode = 'vlat_track';
    radarSweepSpeed = 0.45;
    dishAzimuth = Math.atan2(vlatX - cmdX, vlatZ - cmdZ);
    dishElevation = 0.40 + Math.sin(pt * 1.4) * 0.05;
    strobeRate = 6.8;
    uplinkHeli = 0.78;
    uplinkVlat = 1.0;
    uplinkDozer = 0.84;
  } else if (phase === 'wind_gust') {
    // High-RPM severe fire-weather Doppler storm sweep + rapid amber alert strobes
    radarMode = 'storm_alert';
    radarSweepSpeed = 4.35;
    dishAzimuth = (tt * radarSweepSpeed) % (Math.PI * 2);
    dishElevation = 0.34 + Math.sin(tt * 3.8) * 0.09;
    strobeRate = 10.5;
    uplinkHeli = 0.95;
    uplinkVlat = 0.92;
    uplinkDozer = 0.96;
  } else {
    // Calm verification sector scan across the secured emerald perimeter
    radarMode = 'perimeter_lock';
    radarSweepSpeed = 0.75;
    const retBearing = Math.atan2(ctx.retCenterX - cmdX, ctx.retCenterZ - cmdZ);
    dishAzimuth = retBearing + Math.sin(pt * 0.9) * 0.55;
    dishElevation = 0.20;
    strobeRate = 2.2;
    uplinkHeli = 0.72;
    uplinkVlat = 0.52;
    uplinkDozer = 0.60;
  }

  out.radarRig.mode = radarMode;
  out.radarRig.dishAzimuth = dishAzimuth;
  out.radarRig.dishElevation = dishElevation;
  out.radarRig.radarSweepSpeed = radarSweepSpeed;
  out.radarRig.windVaneYaw = windVaneYaw;
  out.radarRig.strobePhase = 0.5 + 0.5 * Math.sin(tt * strobeRate);
  out.radarRig.uplinkToHeliStrength = uplinkHeli;
  out.radarRig.uplinkToVlatStrength = uplinkVlat;
  out.radarRig.uplinkToDozerStrength = uplinkDozer;

  // -------------------------------------------------------------------------
  // 4. Autonomous Tracked Fire-Line Dozer (Robotic Firebreak Crawler) Kinematics
  // -------------------------------------------------------------------------
  const [dsx, dsz] = ctx.dozerStartXZ ?? DEFAULT_DOZER_START_XZ;
  const [dex, dez] = ctx.dozerEndXZ ?? DEFAULT_DOZER_END_XZ;
  const corridorDx = dex - dsx;
  const corridorDz = dez - dsz;
  const corridorYaw = Math.atan2(corridorDx, corridorDz);

  let dozerMode: DozerModeId = 'survey_grade';
  let progress = 0.35;
  let bladePitch = -0.18;
  let bladeEngaged = 0.85;
  let trackPhase = 0;
  let dustIntensity = 0.62;
  let trenchFraction = 0.55;

  if (phase === 'recon') {
    // Slot-dozing methodical grading pass along the defensive flank ridge
    dozerMode = 'survey_grade';
    const osc = Math.sin(pt * 0.48 - 0.45);
    const velSign = Math.cos(pt * 0.48 - 0.45);
    progress = 0.22 + 0.46 * (0.5 + 0.5 * osc);
    bladeEngaged = velSign >= 0 ? 0.90 : 0.32;
    bladePitch = velSign >= 0 ? -0.19 : 0.06;
    trackPhase = (tt * 3.4) % (Math.PI * 2);
    dustIntensity = velSign >= 0 ? 0.68 : 0.20;
    trenchFraction = Math.min(0.82, 0.42 + progress * 0.52);
  } else if (phase === 'airtanker') {
    // Grading containment anchor berm near NE flank tie-in for DC-10 retardant overlap
    dozerMode = 'tie_in_anchor';
    const osc = Math.sin(pt * 0.65);
    progress = 0.64 + 0.18 * osc;
    bladeEngaged = 0.92;
    bladePitch = -0.21 + Math.sin(pt * 2.4) * 0.03;
    trackPhase = (tt * 4.4) % (Math.PI * 2);
    dustIntensity = 0.78;
    trenchFraction = 0.86;
  } else if (phase === 'wind_gust') {
    // High-torque rapid flank reinforcement push against Santa Ana wind surge
    dozerMode = 'flank_push';
    const osc = Math.sin(pt * 0.92);
    progress = 0.54 + 0.34 * osc;
    bladeEngaged = 1.0;
    bladePitch = -0.26 + Math.sin(tt * 6.0) * 0.025;
    trackPhase = (tt * 7.2) % (Math.PI * 2);
    dustIntensity = 1.0;
    trenchFraction = 0.95;
  } else {
    // Containment line 100% secured — crawler parked at ridge anchor, blade lifted cleanly
    dozerMode = 'line_secured';
    progress = lerpNum(0.84, 0.92, blend);
    bladeEngaged = lerpNum(0.3, 0.0, blend);
    bladePitch = lerpNum(-0.04, 0.28, blend);
    trackPhase = (tt * 0.25) % (Math.PI * 2);
    dustIntensity = lerpNum(0.18, 0.0, blend);
    trenchFraction = 1.0;
  }

  const dozerX = clampTerrainCoord(lerpNum(dsx, dex, progress), ctx.terrainHalfSize);
  const dozerZ = clampTerrainCoord(lerpNum(dsz, dez, progress), ctx.terrainHalfSize);
  const dozerY = ctx.sampleElevation(dozerX, dozerZ, ctx.slopeDeg);

  out.dozer.mode = dozerMode;
  out.dozer.progress = progress;
  out.dozer.x = dozerX;
  out.dozer.y = dozerY;
  out.dozer.z = dozerZ;
  out.dozer.yaw = corridorYaw;
  out.dozer.bladePitch = bladePitch;
  out.dozer.bladeEngaged = bladeEngaged;
  out.dozer.trackPhase = trackPhase;
  out.dozer.lidarSpinAngle = (tt * (phase === 'wind_gust' ? 14.0 : 9.0)) % (Math.PI * 2);
  out.dozer.dustIntensity = dustIntensity;
  out.dozer.trenchFraction = trenchFraction;

  // -------------------------------------------------------------------------
  // 5. Environment & Containment Perimeter Response
  // -------------------------------------------------------------------------
  const env = out.environment;
  if (phase === 'recon') {
    env.flameScale = 1.0;
    env.windBoostFactor = 1.0;
    env.emberBoostFactor = 1.0;
    env.retardantRidgeGlow = 0.0;
    env.emeraldPerimeterStrength = 0.0;
    env.anemometerSpinSpeed = 3.2;
    env.extinguishBlend = 0.0;
  } else if (phase === 'airtanker') {
    env.flameScale = 0.88;
    env.windBoostFactor = 1.08;
    env.emberBoostFactor = 0.72;
    env.retardantRidgeGlow = lerpNum(0.75, 1.0, blend);
    env.emeraldPerimeterStrength = 0.0;
    env.anemometerSpinSpeed = 3.8;
    env.extinguishBlend = 0.0;
  } else if (phase === 'wind_gust') {
    env.flameScale = 1.36;
    env.windBoostFactor = 2.45;
    env.emberBoostFactor = 2.15;
    env.retardantRidgeGlow = 0.0;
    env.emeraldPerimeterStrength = 0.0;
    env.anemometerSpinSpeed = 11.5;
    env.extinguishBlend = 0.0;
  } else {
    env.flameScale = lerpNum(0.35, 0.06, blend);
    env.windBoostFactor = 0.55;
    env.emberBoostFactor = 0.06;
    env.retardantRidgeGlow = 0.0;
    env.emeraldPerimeterStrength = lerpNum(0.65, 1.0, blend);
    env.anemometerSpinSpeed = 1.6;
    env.extinguishBlend = lerpNum(0.75, 1.0, blend);
  }
  env.tacticalScreenMode = phase;

  return out;
}
