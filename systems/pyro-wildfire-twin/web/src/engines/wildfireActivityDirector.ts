/**
 * Deterministic Wave 18 Living World Activity Director & Multi-Actor Kinematics Engine
 * for PyroTwin Sierra Canyon Wildfire Command.
 *
 * Pure TypeScript (zero DOM/WebGL side effects) so Vitest tests exercise all 4 phases,
 * dt clamping, auto-cycle transitions, and airtanker/helicopter/commander kinematics.
 */

export type WildfireActivityPhaseId = 'recon' | 'airtanker' | 'wind_gust' | 'line_held';

export type CommanderPoseId = 'binoculars' | 'point_drop' | 'wind_brace' | 'victory_hold';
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

export interface CommanderKinematics {
  pose: CommanderPoseId;
  headYaw: number;
  headPitch: number;
  torsoLeanPitch: number;
  torsoTwistYaw: number;
  leftArmPitch: number;
  leftArmRoll: number;
  leftForearmPitch: number;
  rightArmPitch: number;
  rightArmRoll: number;
  rightForearmPitch: number;
  breathOffset: number;
  blinkClose: number;
  binocularsRaised: number;
  smileIntensity: number;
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
  commander: CommanderKinematics;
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
    commander: {
      pose: 'binoculars',
      headYaw: 0,
      headPitch: 0,
      torsoLeanPitch: 0,
      torsoTwistYaw: 0,
      leftArmPitch: 0,
      leftArmRoll: 0,
      leftForearmPitch: 0,
      rightArmPitch: 0,
      rightArmRoll: 0,
      rightForearmPitch: 0,
      breathOffset: 0,
      blinkClose: 0,
      binocularsRaised: 0.65,
      smileIntensity: 0.5,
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
 * Fire Incident Commander, and environment response directly into `out` (zero GC allocs).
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
  // 1. CAL FIRE / DC-10-style Firefighting Airtanker Kinematics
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
    // Scenic high-altitude canyon holding orbit visible on upper skyline (tanks closed on approach)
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
    // Dramatic low canyon drop run right across center-stage over active containment ridge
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
    // Steep banking climb-out above Santa Ana canyon crosswind turbulence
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
    // Phase 4 (line_held): Smooth level victory flypast with gentle wing-rock salute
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
    // Low hero thermal recon sweep right above the active firefront ridge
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
    // High lead-spotter overwatch off upper-right flank laser-designating drop ridge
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
    // Battling Santa Ana crosswinds on upwind flank with amber thermal hazard beam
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
    // Phase 4 (line_held): Steady emerald verification hover along extinguished ridge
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

  // Target point on ridge/fireline below the helicopter's thermal sweep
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
  // 3. Sculpted 3D Fire Incident Commander Articulation, Breathing & Blinking
  // -------------------------------------------------------------------------
  const breath = Math.sin(tt * 1.75) * 0.032;
  // Natural human blink every ~3.8s lasting ~0.15s
  const blinkPhase = (tt + 0.9) % 3.8;
  const blinkClose =
    blinkPhase < 0.075
      ? blinkPhase / 0.075
      : blinkPhase < 0.15
        ? 1 - (blinkPhase - 0.075) / 0.075
        : 0;

  let pose: CommanderPoseId = 'binoculars';
  let headYaw = 0;
  let headPitch = 0;
  let torsoLean = 0;
  let torsoTwist = 0;
  let lArmPitch = 0;
  let lArmRoll = 0;
  let lForearm = 0;
  let rArmPitch = 0;
  let rArmRoll = 0;
  let rForearm = 0;
  let binocRaised = 0;
  let smile = 0.6;

  if (phase === 'recon') {
    pose = 'binoculars';
    headYaw = -0.14 + Math.sin(tt * 0.85) * 0.16;
    headPitch = -0.08 + Math.cos(tt * 0.7) * 0.05;
    torsoLean = 0.03;
    torsoTwist = -0.06 + Math.sin(tt * 0.85) * 0.06;
    rArmPitch = -1.16 + Math.sin(tt * 1.1) * 0.05;
    rArmRoll = -0.18;
    rForearm = -0.82;
    lArmPitch = -0.45 + Math.sin(tt * 1.3) * 0.06;
    lArmRoll = 0.20;
    lForearm = -0.58;
    binocRaised = 0.78;
    smile = 0.62;
  } else if (phase === 'airtanker') {
    pose = 'point_drop';
    headYaw = -0.24 + Math.sin(pt * 0.9) * 0.12;
    headPitch = -0.18 + Math.sin(pt * 0.7) * 0.04;
    torsoLean = -0.04;
    torsoTwist = -0.12;
    rArmPitch = -1.92 + Math.sin(tt * 2.1) * 0.07;
    rArmRoll = -0.34;
    rForearm = -0.18;
    lArmPitch = -0.52;
    lArmRoll = 0.16;
    lForearm = -0.68;
    binocRaised = 0.0;
    smile = 0.82;
  } else if (phase === 'wind_gust') {
    pose = 'wind_brace';
    headYaw = 0.16 + Math.sin(tt * 1.6) * 0.10;
    headPitch = 0.12 + Math.sin(tt * 2.8) * 0.03;
    torsoLean = 0.14 + Math.sin(tt * 3.4) * 0.025;
    torsoTwist = 0.10;
    lArmPitch = -1.28 + Math.sin(tt * 2.4) * 0.04;
    lArmRoll = 0.36;
    lForearm = -1.05;
    rArmPitch = -0.72 + Math.sin(tt * 2.6) * 0.06;
    rArmRoll = -0.14;
    rForearm = -0.46;
    binocRaised = 0.0;
    smile = 0.25;
  } else {
    pose = 'victory_hold';
    headYaw = 0.05 + Math.sin(tt * 0.9) * 0.10;
    headPitch = -0.06;
    torsoLean = -0.03;
    torsoTwist = 0.04;
    rArmPitch = -2.28 + Math.sin(tt * 2.8) * 0.09;
    rArmRoll = -0.44;
    rForearm = -0.36;
    lArmPitch = -0.28;
    lArmRoll = 0.24;
    lForearm = -0.48;
    binocRaised = 0.0;
    smile = 1.0;
  }

  out.commander.pose = pose;
  out.commander.headYaw = headYaw;
  out.commander.headPitch = headPitch;
  out.commander.torsoLeanPitch = torsoLean;
  out.commander.torsoTwistYaw = torsoTwist;
  out.commander.leftArmPitch = lArmPitch;
  out.commander.leftArmRoll = lArmRoll;
  out.commander.leftForearmPitch = lForearm;
  out.commander.rightArmPitch = rArmPitch;
  out.commander.rightArmRoll = rArmRoll;
  out.commander.rightForearmPitch = rForearm;
  out.commander.breathOffset = breath;
  out.commander.blinkClose = blinkClose;
  out.commander.binocularsRaised = binocRaised;
  out.commander.smileIntensity = smile;

  // -------------------------------------------------------------------------
  // 4. Environment & Containment Perimeter Response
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
