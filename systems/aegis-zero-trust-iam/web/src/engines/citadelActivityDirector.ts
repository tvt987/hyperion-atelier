export type CitadelActivityPhase =
  | "svid-issue"
  | "mtls-verify"
  | "rogue-trap"
  | "citadel-lock";

export type CitadelHardwareMode =
  | "svid-courier-attest"
  | "hex-laser-gate-scan"
  | "magnetic-cage-drop"
  | "key-rotation-seal";

export interface CitadelPhaseDescriptor {
  readonly id: CitadelActivityPhase;
  readonly index: number;
  readonly code: string;
  readonly durationSec: number;
  readonly svidIssuanceTarget: number;
  readonly mtlsVerifyTarget: number;
  readonly rogueAlertTarget: number;
  readonly quarantineLockTarget: number;
  readonly crownSealTarget: number;
  readonly hardwareMode: CitadelHardwareMode;
}

export const CITADEL_PHASE_ORDER: readonly CitadelActivityPhase[] = [
  "svid-issue",
  "mtls-verify",
  "rogue-trap",
  "citadel-lock",
] as const;

export const CITADEL_PHASE_SPECS: Readonly<Record<CitadelActivityPhase, CitadelPhaseDescriptor>> = {
  "svid-issue": {
    id: "svid-issue",
    index: 0,
    code: "01",
    durationSec: 8.5,
    svidIssuanceTarget: 1.0,
    mtlsVerifyTarget: 0.6,
    rogueAlertTarget: 0.0,
    quarantineLockTarget: 0.0,
    crownSealTarget: 0.4,
    hardwareMode: "svid-courier-attest",
  },
  "mtls-verify": {
    id: "mtls-verify",
    index: 1,
    code: "02",
    durationSec: 8.0,
    svidIssuanceTarget: 0.55,
    mtlsVerifyTarget: 1.0,
    rogueAlertTarget: 0.28,
    quarantineLockTarget: 0.0,
    crownSealTarget: 0.56,
    hardwareMode: "hex-laser-gate-scan",
  },
  "rogue-trap": {
    id: "rogue-trap",
    index: 2,
    code: "03",
    durationSec: 9.0,
    svidIssuanceTarget: 0.22,
    mtlsVerifyTarget: 0.72,
    rogueAlertTarget: 1.0,
    quarantineLockTarget: 1.0,
    crownSealTarget: 0.28,
    hardwareMode: "magnetic-cage-drop",
  },
  "citadel-lock": {
    id: "citadel-lock",
    index: 3,
    code: "04",
    durationSec: 8.0,
    svidIssuanceTarget: 0.84,
    mtlsVerifyTarget: 0.92,
    rogueAlertTarget: 0.0,
    quarantineLockTarget: 0.0,
    crownSealTarget: 1.0,
    hardwareMode: "key-rotation-seal",
  },
};

export interface ShuttlePose {
  angle: number;
  radius: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  bankRoll: number;
  certRingBobY: number;
  certRingSpinY: number;
  certRingTilt: number;
  archVerifyPulse: number;
  ttlRotationAmber: number;
}

export interface RogueProbePose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  threatGlow: number;
  trapped: boolean;
}

export interface GatekeeperTurretPose {
  yaw: number;
  pitch: number;
  irisOpen: number;
  collimatorSpin: number;
  laserFanSweep: number;
  alertIntensity: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

export interface QuarantineCagePose {
  dropProgress: number;
  crownY: number;
  prongExtend: number;
  prongClampRad: number;
  ringSpinAngle: number;
  latticeOpacity: number;
  pulsePhase: number;
}

export interface CitadelDirectorSnapshot {
  phase: CitadelActivityPhase;
  phaseIndex: number;
  phaseElapsedSec: number;
  phaseProgress: number;
  totalElapsedSec: number;
  autoCycle: boolean;
  hardwareMode: CitadelHardwareMode;
  svidIssuance: number;
  mtlsVerify: number;
  rogueAlert: number;
  quarantineLock: number;
  crownSeal: number;
  keyRotationWave: number;
  cageSpinAngle: number;
  laserSweepPhase: number;
  crownSpinAngle: number;
  crownHoverY: number;
  turrets: readonly [GatekeeperTurretPose, GatekeeperTurretPose];
  quarantineCage: QuarantineCagePose;
  shuttles: readonly [ShuttlePose, ShuttlePose, ShuttlePose, ShuttlePose];
  rogue: RogueProbePose;
}

export const ROGUE_TRAP_CENTER = {
  x: -1.85,
  y: 1.48,
  z: 9.25,
} as const;

export const GATEHOUSE_STATION_POS = {
  x: 2.95,
  y: 0.0,
  z: 8.95,
} as const;

export const ARCHWAY_ANGLES: readonly [number, number, number] = [
  Math.PI * 0.5, // Front hero archway
  Math.PI * 0.1, // East archway (+18 deg)
  Math.PI * 0.9, // West archway (+162 deg)
];

export const SHUTTLE_ORBIT_RADIUS = 7.95;
export const SHUTTLE_COUNT = 4;

const CAGE_STOWED_CROWN_Y = 2.98;
const CAGE_CLAMPED_CROWN_Y = 2.48;

export function clampDirectorDt(rawDt: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  return rawDt > maxDt ? maxDt : rawDt;
}

function dampToward(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  const alpha = 1 - Math.exp(-speed * dt);
  return current + (target - current) * alpha;
}

function shortestAngleDiff(from: number, to: number): number {
  const diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) return diff - Math.PI * 2;
  if (diff < -Math.PI) return diff + Math.PI * 2;
  return diff;
}

function dampAngle(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  const alpha = 1 - Math.exp(-speed * dt);
  return current + shortestAngleDiff(current, target) * alpha;
}

function createShuttlePose(): ShuttlePose {
  return {
    angle: 0,
    radius: SHUTTLE_ORBIT_RADIUS,
    x: 0,
    y: 1.56,
    z: SHUTTLE_ORBIT_RADIUS,
    yaw: 0,
    bankRoll: 0,
    certRingBobY: 0.4,
    certRingSpinY: 0,
    certRingTilt: 0.28,
    archVerifyPulse: 0,
    ttlRotationAmber: 0,
  };
}

function createTurretPose(): GatekeeperTurretPose {
  return {
    yaw: 0,
    pitch: -0.05,
    irisOpen: 0.65,
    collimatorSpin: 0,
    laserFanSweep: 0,
    alertIntensity: 0,
    targetX: 0,
    targetY: 1.56,
    targetZ: SHUTTLE_ORBIT_RADIUS,
  };
}

export class CitadelActivityDirector {
  private phase: CitadelActivityPhase;
  private autoCycle: boolean;
  private phaseElapsedSec = 0;
  private totalElapsedSec = 0;
  private manualRotationRemainingSec = 0;
  private readonly onPhaseChange?: (phase: CitadelActivityPhase) => void;

  private readonly snapshot: CitadelDirectorSnapshot;

  public constructor(options?: {
    initialPhase?: CitadelActivityPhase;
    autoCycle?: boolean;
    onPhaseChange?: (phase: CitadelActivityPhase) => void;
  }) {
    this.phase = options?.initialPhase ?? "svid-issue";
    this.autoCycle = options?.autoCycle ?? true;
    this.onPhaseChange = options?.onPhaseChange;

    const spec = CITADEL_PHASE_SPECS[this.phase];
    this.snapshot = {
      phase: this.phase,
      phaseIndex: spec.index,
      phaseElapsedSec: 0,
      phaseProgress: 0,
      totalElapsedSec: 0,
      autoCycle: this.autoCycle,
      hardwareMode: spec.hardwareMode,
      svidIssuance: spec.svidIssuanceTarget,
      mtlsVerify: spec.mtlsVerifyTarget,
      rogueAlert: spec.rogueAlertTarget,
      quarantineLock: spec.quarantineLockTarget,
      crownSeal: spec.crownSealTarget,
      keyRotationWave: 0,
      cageSpinAngle: 0,
      laserSweepPhase: 0,
      crownSpinAngle: 0,
      crownHoverY: 3.35,
      turrets: [createTurretPose(), createTurretPose()],
      quarantineCage: {
        dropProgress: spec.quarantineLockTarget,
        crownY:
          CAGE_STOWED_CROWN_Y +
          (CAGE_CLAMPED_CROWN_Y - CAGE_STOWED_CROWN_Y) * spec.quarantineLockTarget,
        prongExtend: 0.08 + spec.quarantineLockTarget * 0.92,
        prongClampRad: 0.24 * (1 - spec.quarantineLockTarget) - 0.06 * spec.quarantineLockTarget,
        ringSpinAngle: 0,
        latticeOpacity: spec.quarantineLockTarget,
        pulsePhase: 0,
      },
      shuttles: [
        createShuttlePose(),
        createShuttlePose(),
        createShuttlePose(),
        createShuttlePose(),
      ],
      rogue: {
        x: -7.8,
        y: 1.38,
        z: 10.6,
        yaw: 0.6,
        pitch: 0,
        roll: 0,
        threatGlow: spec.rogueAlertTarget,
        trapped: spec.quarantineLockTarget > 0.5,
      },
    };

    this.evaluateKinematics(0, true);
  }

  public getPhase(): CitadelActivityPhase {
    return this.phase;
  }

  public isAutoCycleEnabled(): boolean {
    return this.autoCycle;
  }

  public getSnapshot(): Readonly<CitadelDirectorSnapshot> {
    return this.snapshot;
  }

  public triggerKeyRotationPulse(durationSec = 2.4): void {
    this.manualRotationRemainingSec = Math.max(this.manualRotationRemainingSec, durationSec);
  }

  public setPhase(nextPhase: CitadelActivityPhase, disableAutoCycle = true): void {
    const changed = this.phase !== nextPhase;
    this.phase = nextPhase;
    this.phaseElapsedSec = 0;
    if (disableAutoCycle) {
      this.autoCycle = false;
    }
    const spec = CITADEL_PHASE_SPECS[this.phase];
    this.snapshot.phase = this.phase;
    this.snapshot.phaseIndex = spec.index;
    this.snapshot.phaseElapsedSec = 0;
    this.snapshot.phaseProgress = 0;
    this.snapshot.autoCycle = this.autoCycle;
    this.snapshot.hardwareMode = spec.hardwareMode;
    if (changed) {
      this.onPhaseChange?.(this.phase);
    }
  }

  public nextPhase(): CitadelActivityPhase {
    const idx = CITADEL_PHASE_ORDER.indexOf(this.phase);
    const next = CITADEL_PHASE_ORDER[(idx + 1) % CITADEL_PHASE_ORDER.length];
    this.phase = next;
    this.phaseElapsedSec = 0;
    const spec = CITADEL_PHASE_SPECS[this.phase];
    this.snapshot.phase = this.phase;
    this.snapshot.phaseIndex = spec.index;
    this.snapshot.phaseElapsedSec = 0;
    this.snapshot.phaseProgress = 0;
    this.snapshot.hardwareMode = spec.hardwareMode;
    this.onPhaseChange?.(this.phase);
    return next;
  }

  public setAutoCycle(enabled: boolean): void {
    this.autoCycle = enabled;
    this.snapshot.autoCycle = enabled;
  }

  public toggleAutoCycle(): boolean {
    this.autoCycle = !this.autoCycle;
    this.snapshot.autoCycle = this.autoCycle;
    return this.autoCycle;
  }

  public step(rawDt: number, reducedMotion = false): Readonly<CitadelDirectorSnapshot> {
    const dt = clampDirectorDt(rawDt);

    if (!reducedMotion && dt > 0) {
      this.totalElapsedSec += dt;
      this.phaseElapsedSec += dt;
      if (this.manualRotationRemainingSec > 0) {
        this.manualRotationRemainingSec = Math.max(0, this.manualRotationRemainingSec - dt);
      }
    }

    let spec = CITADEL_PHASE_SPECS[this.phase];
    if (this.autoCycle && !reducedMotion && this.phaseElapsedSec >= spec.durationSec) {
      this.nextPhase();
      spec = CITADEL_PHASE_SPECS[this.phase];
    }

    const snap = this.snapshot;
    snap.phase = this.phase;
    snap.phaseIndex = spec.index;
    snap.phaseElapsedSec = this.phaseElapsedSec;
    snap.phaseProgress = Math.min(1, this.phaseElapsedSec / spec.durationSec);
    snap.totalElapsedSec = this.totalElapsedSec;
    snap.autoCycle = this.autoCycle;
    snap.hardwareMode = spec.hardwareMode;

    const dampRate = 12.0;
    if (reducedMotion) {
      snap.svidIssuance = spec.svidIssuanceTarget;
      snap.mtlsVerify = spec.mtlsVerifyTarget;
      snap.rogueAlert = spec.rogueAlertTarget;
      snap.quarantineLock = spec.quarantineLockTarget;
      snap.crownSeal = spec.crownSealTarget;
    } else if (dt > 0) {
      snap.svidIssuance = dampToward(snap.svidIssuance, spec.svidIssuanceTarget, dampRate, dt);
      snap.mtlsVerify = dampToward(snap.mtlsVerify, spec.mtlsVerifyTarget, dampRate, dt);
      snap.rogueAlert = dampToward(snap.rogueAlert, spec.rogueAlertTarget, 18.0, dt);
      snap.quarantineLock = dampToward(
        snap.quarantineLock,
        spec.quarantineLockTarget,
        22.0,
        dt,
      );
      snap.crownSeal = dampToward(snap.crownSeal, spec.crownSealTarget, 14.0, dt);
    }

    this.evaluateKinematics(dt, reducedMotion);
    return snap;
  }

  private evaluateKinematics(dt: number, reducedMotion: boolean): void {
    const snap = this.snapshot;
    const t = reducedMotion ? 0.65 : this.totalElapsedSec;

    // 1. Continuous orbital & cryptographic clock signals
    snap.cageSpinAngle = t * 1.55;
    snap.laserSweepPhase = t * 3.2;
    snap.crownSpinAngle = t * (0.48 + snap.crownSeal * 0.64);
    snap.crownHoverY = 3.26 + snap.crownSeal * 0.24 + Math.sin(t * 2.1) * 0.055;

    // Short-TTL amber rotation wave: fires during Phase 04 key-rotation window (first 42% of phase)
    // OR on manual TTL change trigger, then snaps crisply back to bright emerald on renewed attestation!
    const phaseRotationPulse =
      snap.phase === "citadel-lock" && snap.phaseProgress < 0.42
        ? Math.sin((snap.phaseProgress / 0.42) * Math.PI)
        : 0;
    const manualPulse =
      this.manualRotationRemainingSec > 0
        ? Math.sin(Math.min(1, this.manualRotationRemainingSec / 2.4) * Math.PI)
        : 0;
    snap.keyRotationWave = Math.max(phaseRotationPulse, manualPulse);

    // 2. Four Autonomous SPIFFE SVID Key-Courier Shuttles along elevated mTLS transit arc
    const orbitSpeed = 0.25 + snap.mtlsVerify * 0.24 + snap.svidIssuance * 0.09;
    const baseRadius = SHUTTLE_ORBIT_RADIUS;
    let closestForegroundIdx = 0;
    let closestForegroundDistSq = Number.POSITIVE_INFINITY;

    for (let i = 0; i < SHUTTLE_COUNT; i += 1) {
      const sh = snap.shuttles[i];
      // Offset angles so Shuttle #0 glides prominently right beside the Optical Verifier Gate!
      const angle = (Math.PI * 0.44 + i * ((Math.PI * 2) / SHUTTLE_COUNT) + t * orbitSpeed) % (Math.PI * 2);
      const radius = baseRadius + Math.sin(t * 1.4 + i * 1.65) * 0.04;
      sh.angle = angle;
      sh.radius = radius;
      sh.x = Math.cos(angle) * radius;
      sh.z = Math.sin(angle) * radius;
      sh.y = 1.58 + Math.sin(t * 2.4 + i * 1.7) * 0.075 + snap.crownSeal * 0.08;
      // Tangent heading along increasing angle: dx = -sin(a), dz = cos(a)
      sh.yaw = Math.atan2(-Math.sin(angle), Math.cos(angle));
      sh.bankRoll = 0.1 + Math.sin(t * 1.8 + i) * 0.035;
      sh.certRingBobY = 0.42 + Math.sin(t * 3.5 + i * 1.3) * 0.04;
      sh.certRingSpinY = t * (2.2 + snap.keyRotationWave * 2.6) + i * 1.1;
      sh.certRingTilt = 0.28 + Math.sin(t * 1.9 + i * 0.9) * 0.12;

      // Compute proximity pulse when passing any of the 3 mTLS Verification Archways
      let archPulse = 0;
      for (let aIdx = 0; aIdx < ARCHWAY_ANGLES.length; aIdx += 1) {
        const diff = Math.abs(
          Math.atan2(
            Math.sin(angle - ARCHWAY_ANGLES[aIdx]),
            Math.cos(angle - ARCHWAY_ANGLES[aIdx]),
          ),
        );
        if (diff < 0.34) {
          const local = 1 - diff / 0.34;
          if (local > archPulse) archPulse = local;
        }
      }
      sh.archVerifyPulse = archPulse * (0.48 + 0.52 * snap.mtlsVerify);

      // Staggered short-TTL amber rotation flicker per shuttle before snapping back to emerald
      const staggeredWave = Math.max(
        0,
        Math.min(1, snap.keyRotationWave * 1.35 - i * 0.12),
      );
      const ambientShortTtlPulse =
        snap.phase === "svid-issue" && i === 0
          ? Math.max(0, Math.sin(t * 1.45 - 0.8)) * 0.45
          : 0;
      sh.ttlRotationAmber = Math.max(staggeredWave, ambientShortTtlPulse);

      const dxG = sh.x - GATEHOUSE_STATION_POS.x;
      const dzG = sh.z - GATEHOUSE_STATION_POS.z;
      const distSq = dxG * dxG + dzG * dzG;
      if (distSq < closestForegroundDistSq) {
        closestForegroundDistSq = distSq;
        closestForegroundIdx = i;
      }
    }

    // 3. Rogue Compromised Workload Probe trajectory & quarantine containment shudder
    const rogue = snap.rogue;
    const trapFactor = snap.quarantineLock;
    const trapEase = Math.min(1, trapFactor * 2.1);
    const approachFactor = snap.rogueAlert;

    const lurkAngle = Math.PI * 0.8 + Math.sin(t * 0.55) * 0.08;
    const lurkR = 10.45 - approachFactor * 0.85;
    const lurkX = Math.cos(lurkAngle) * lurkR;
    const lurkZ = Math.sin(lurkAngle) * lurkR;
    const lurkY = 1.28 + Math.sin(t * 2.2) * 0.1;

    const jitterX = trapFactor * Math.sin(t * 14.5) * 0.055;
    const jitterY = trapFactor * Math.cos(t * 11.8) * 0.065;
    const jitterZ = trapFactor * Math.sin(t * 12.9 + 1.1) * 0.055;

    rogue.x = lurkX + (ROGUE_TRAP_CENTER.x - lurkX) * trapEase + jitterX;
    rogue.y = lurkY + (ROGUE_TRAP_CENTER.y - lurkY) * trapEase + jitterY;
    rogue.z = lurkZ + (ROGUE_TRAP_CENTER.z - lurkZ) * trapEase + jitterZ;
    rogue.yaw =
      trapFactor > 0.3
        ? 0.42 + Math.sin(t * 6.4) * 0.32
        : Math.atan2(ROGUE_TRAP_CENTER.x - lurkX, ROGUE_TRAP_CENTER.z - lurkZ);
    rogue.pitch = trapFactor * Math.sin(t * 8.2) * 0.2;
    rogue.roll = trapFactor * Math.cos(t * 9.1) * 0.24;
    rogue.threatGlow = Math.max(approachFactor, trapFactor);
    rogue.trapped = trapFactor > 0.45;

    // 4. Drop-Down Magnetic Quarantine Vault Cage kinematics
    // Smoothly descends from compact overhead armed hover (y=2.98) and telescopes 6 prongs to clamp rogue node!
    const cage = snap.quarantineCage;
    cage.dropProgress = trapFactor;
    const hoverBob = (1 - trapFactor) * Math.sin(t * 1.8) * 0.06;
    cage.crownY =
      CAGE_STOWED_CROWN_Y + (CAGE_CLAMPED_CROWN_Y - CAGE_STOWED_CROWN_Y) * trapFactor + hoverBob;
    cage.prongExtend = 0.08 + trapFactor * 0.92;
    // Slight splay outward while stowed (+0.22 rad), clamping firmly inward (-0.06 rad) on trap
    cage.prongClampRad = 0.22 * (1 - trapFactor) - 0.06 * trapFactor;
    cage.ringSpinAngle = t * (0.55 + trapFactor * 2.15);
    cage.latticeOpacity = Math.max(0, (trapFactor - 0.12) / 0.88);
    cage.pulsePhase = t * 4.4;

    // 5. Twin Automated Hex-Laser Gatekeeper Turrets (Left & Right flanking the Verifier Gate)
    // Track nearest passing SVID Courier Shuttle in emerald/cyan, and snap to crimson lock on rogue breach!
    const trackedShuttle = snap.shuttles[closestForegroundIdx];
    const lockRogue = snap.quarantineLock > 0.35;
    const targetX = lockRogue ? rogue.x : trackedShuttle.x;
    const targetY = lockRogue ? rogue.y : trackedShuttle.y;
    const targetZ = lockRogue ? rogue.z : trackedShuttle.z;

    // Gatehouse dais rotation is -0.32 rad around Y
    const daisCos = Math.cos(-0.32);
    const daisSin = Math.sin(-0.32);

    for (let tIdx = 0; tIdx < 2; tIdx += 1) {
      const turret = snap.turrets[tIdx];
      const localX = tIdx === 0 ? -1.04 : 1.04;
      const localZ = 0.32;
      // Exact world position of turret gimbal head (y ~ 1.48)
      const worldX = GATEHOUSE_STATION_POS.x + localX * daisCos + localZ * daisSin;
      const worldZ = GATEHOUSE_STATION_POS.z - localX * daisSin + localZ * daisCos;
      const worldY = 1.48;

      const dx = targetX - worldX;
      const dy = targetY - worldY;
      const dz = targetZ - worldZ;
      const horiz = Math.max(0.001, Math.hypot(dx, dz));
      // Convert world azimuth to gatehouse-local yaw (+0.32 compensates dais rotation -0.32)
      const desiredYaw = Math.atan2(dx, dz) + 0.32;
      const desiredPitch = Math.max(-0.55, Math.min(0.42, -Math.atan2(dy, horiz)));

      const desiredIris = lockRogue
        ? 0.22 + 0.08 * Math.sin(t * 8.0)
        : 0.62 + snap.mtlsVerify * 0.28;
      const desiredAlert = lockRogue ? 1.0 : snap.rogueAlert * 0.35;

      if (reducedMotion || dt <= 0) {
        turret.yaw = desiredYaw;
        turret.pitch = desiredPitch;
        turret.irisOpen = desiredIris;
        turret.alertIntensity = desiredAlert;
      } else {
        const trackSpeed = lockRogue ? 16.0 : 8.5;
        turret.yaw = dampAngle(turret.yaw, desiredYaw, trackSpeed, dt);
        turret.pitch = dampToward(turret.pitch, desiredPitch, trackSpeed, dt);
        turret.irisOpen = dampToward(turret.irisOpen, desiredIris, 10.0, dt);
        turret.alertIntensity = dampToward(turret.alertIntensity, desiredAlert, 16.0, dt);
      }

      const spinSign = tIdx === 0 ? 1 : -1;
      turret.collimatorSpin = t * (1.2 + snap.mtlsVerify * 1.1 + snap.quarantineLock * 2.2) * spinSign;
      turret.laserFanSweep = Math.sin(t * (2.6 + snap.mtlsVerify * 1.4) + tIdx * Math.PI * 0.5) * 0.16;
      turret.targetX = targetX;
      turret.targetY = targetY;
      turret.targetZ = targetZ;
    }
  }
}
