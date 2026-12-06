export type CitadelActivityPhase =
  | "svid-issue"
  | "mtls-verify"
  | "rogue-trap"
  | "citadel-lock";

export type ArchitectGesture =
  | "console-audit"
  | "archway-direct"
  | "lockdown-command"
  | "verified-salute";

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
  readonly gesture: ArchitectGesture;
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
    mtlsVerifyTarget: 0.55,
    rogueAlertTarget: 0.0,
    quarantineLockTarget: 0.0,
    crownSealTarget: 0.35,
    gesture: "console-audit",
  },
  "mtls-verify": {
    id: "mtls-verify",
    index: 1,
    code: "02",
    durationSec: 8.0,
    svidIssuanceTarget: 0.5,
    mtlsVerifyTarget: 1.0,
    rogueAlertTarget: 0.22,
    quarantineLockTarget: 0.0,
    crownSealTarget: 0.52,
    gesture: "archway-direct",
  },
  "rogue-trap": {
    id: "rogue-trap",
    index: 2,
    code: "03",
    durationSec: 9.0,
    svidIssuanceTarget: 0.25,
    mtlsVerifyTarget: 0.65,
    rogueAlertTarget: 1.0,
    quarantineLockTarget: 1.0,
    crownSealTarget: 0.28,
    gesture: "lockdown-command",
  },
  "citadel-lock": {
    id: "citadel-lock",
    index: 3,
    code: "04",
    durationSec: 8.0,
    svidIssuanceTarget: 0.78,
    mtlsVerifyTarget: 0.88,
    rogueAlertTarget: 0.0,
    quarantineLockTarget: 0.0,
    crownSealTarget: 1.0,
    gesture: "verified-salute",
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
  tokenBobY: number;
  tokenSpinY: number;
  archVerifyPulse: number;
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

export interface ArchitectPose {
  breathOffsetY: number;
  torsoTwistY: number;
  headYaw: number;
  headPitch: number;
  blinkAmount: number;
  eyebrowRaise: number;
  leftShoulderX: number;
  leftShoulderZ: number;
  leftElbowX: number;
  rightShoulderX: number;
  rightShoulderZ: number;
  rightElbowX: number;
}

export interface CitadelDirectorSnapshot {
  phase: CitadelActivityPhase;
  phaseIndex: number;
  phaseElapsedSec: number;
  phaseProgress: number;
  totalElapsedSec: number;
  autoCycle: boolean;
  gesture: ArchitectGesture;
  svidIssuance: number;
  mtlsVerify: number;
  rogueAlert: number;
  quarantineLock: number;
  crownSeal: number;
  cageSpinAngle: number;
  laserSweepPhase: number;
  crownSpinAngle: number;
  crownHoverY: number;
  architect: ArchitectPose;
  shuttles: readonly [ShuttlePose, ShuttlePose, ShuttlePose];
  rogue: RogueProbePose;
}

export const ROGUE_TRAP_CENTER = {
  x: -1.85,
  y: 1.56,
  z: 9.25,
} as const;

export const GATEHOUSE_STATION_POS = {
  x: 2.95,
  y: 0.0,
  z: 8.95,
} as const;

export const ARCHWAY_ANGLES: readonly [number, number, number] = [
  Math.PI * 0.5, // Front hero archway (x=0, z=+7.95)
  Math.PI * 0.1, // East archway (+18 deg)
  Math.PI * 0.9, // West archway (+162 deg)
];

export const SHUTTLE_ORBIT_RADIUS = 7.95;

export function clampDirectorDt(rawDt: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  return rawDt > maxDt ? maxDt : rawDt;
}

function dampToward(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  const alpha = 1 - Math.exp(-speed * dt);
  return current + (target - current) * alpha;
}

function createShuttlePose(): ShuttlePose {
  return {
    angle: 0,
    radius: SHUTTLE_ORBIT_RADIUS,
    x: 0,
    y: 1.48,
    z: SHUTTLE_ORBIT_RADIUS,
    yaw: 0,
    bankRoll: 0,
    tokenBobY: 0,
    tokenSpinY: 0,
    archVerifyPulse: 0,
  };
}

export class CitadelActivityDirector {
  private phase: CitadelActivityPhase;
  private autoCycle: boolean;
  private phaseElapsedSec = 0;
  private totalElapsedSec = 0;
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
      gesture: spec.gesture,
      svidIssuance: spec.svidIssuanceTarget,
      mtlsVerify: spec.mtlsVerifyTarget,
      rogueAlert: spec.rogueAlertTarget,
      quarantineLock: spec.quarantineLockTarget,
      crownSeal: spec.crownSealTarget,
      cageSpinAngle: 0,
      laserSweepPhase: 0,
      crownSpinAngle: 0,
      crownHoverY: 3.35,
      architect: {
        breathOffsetY: 0,
        torsoTwistY: 0,
        headYaw: 0,
        headPitch: 0,
        blinkAmount: 0,
        eyebrowRaise: 0,
        leftShoulderX: -0.35,
        leftShoulderZ: 0.14,
        leftElbowX: -0.58,
        rightShoulderX: -0.42,
        rightShoulderZ: -0.14,
        rightElbowX: -0.64,
      },
      shuttles: [createShuttlePose(), createShuttlePose(), createShuttlePose()],
      rogue: {
        x: -7.8,
        y: 1.4,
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
    this.snapshot.gesture = spec.gesture;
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
    this.snapshot.gesture = spec.gesture;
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
    snap.gesture = spec.gesture;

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
        24.0,
        dt,
      );
      snap.crownSeal = dampToward(snap.crownSeal, spec.crownSealTarget, 14.0, dt);
    }

    this.evaluateKinematics(dt, reducedMotion);
    return snap;
  }

  private evaluateKinematics(dt: number, reducedMotion: boolean): void {
    const snap = this.snapshot;
    const t = reducedMotion ? 0.8 : this.totalElapsedSec;

    // 1. Containment cage & crown seal continuous angles
    snap.cageSpinAngle = t * 1.45;
    snap.laserSweepPhase = t * 3.1;
    snap.crownSpinAngle = t * (0.45 + snap.crownSeal * 0.62);
    snap.crownHoverY = 3.25 + snap.crownSeal * 0.24 + Math.sin(t * 2.1) * 0.06;

    // 2. Three Verified Workload Identity Shuttles gliding smoothly along the orbital corridor
    const orbitSpeed = 0.28 + snap.mtlsVerify * 0.24 + snap.svidIssuance * 0.08;
    const baseRadius = SHUTTLE_ORBIT_RADIUS + snap.quarantineLock * 0.12;
    for (let i = 0; i < 3; i += 1) {
      const sh = snap.shuttles[i];
      // Offset angles so a hero shuttle glides prominently across center foreground!
      const angle = (Math.PI * 0.48 + i * ((Math.PI * 2) / 3) + t * orbitSpeed) % (Math.PI * 2);
      const radius = baseRadius + Math.sin(t * 1.4 + i * 2.1) * 0.06;
      sh.angle = angle;
      sh.radius = radius;
      sh.x = Math.cos(angle) * radius;
      sh.z = Math.sin(angle) * radius;
      sh.y = 1.48 + Math.sin(t * 2.5 + i * 1.9) * 0.09 + snap.crownSeal * 0.1;
      // Tangent heading along increasing angle: dx = -sin(a), dz = cos(a)
      sh.yaw = Math.atan2(-Math.sin(angle), Math.cos(angle));
      sh.bankRoll = 0.11 + Math.sin(t * 1.9 + i) * 0.04;
      sh.tokenBobY = 0.38 + Math.sin(t * 3.6 + i * 1.4) * 0.045;
      sh.tokenSpinY = t * 2.1 + i * 1.2;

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
      sh.archVerifyPulse = archPulse * (0.45 + 0.55 * snap.mtlsVerify);
    }

    // 3. Rogue Compromised Impostor Probe trajectory & quarantine containment shudder
    const rogue = snap.rogue;
    const trapFactor = snap.quarantineLock;
    const trapEase = Math.min(1, trapFactor * 2.2);
    const approachFactor = snap.rogueAlert;

    // Outer-west perimeter lurk position kept cleanly inside the default viewport frame
    const lurkAngle = Math.PI * 0.8 + Math.sin(t * 0.55) * 0.08;
    const lurkR = 10.6 - approachFactor * 0.9;
    const lurkX = Math.cos(lurkAngle) * lurkR;
    const lurkZ = Math.sin(lurkAngle) * lurkR;
    const lurkY = 1.28 + Math.sin(t * 2.2) * 0.12;

    const jitterX = trapFactor * Math.sin(t * 14.0) * 0.065;
    const jitterY = trapFactor * Math.cos(t * 11.5) * 0.075;
    const jitterZ = trapFactor * Math.sin(t * 12.7 + 1.1) * 0.065;

    rogue.x = lurkX + (ROGUE_TRAP_CENTER.x - lurkX) * trapEase + jitterX;
    rogue.y = lurkY + (ROGUE_TRAP_CENTER.y - lurkY) * trapEase + jitterY;
    rogue.z = lurkZ + (ROGUE_TRAP_CENTER.z - lurkZ) * trapEase + jitterZ;
    rogue.yaw =
      trapFactor > 0.3
        ? 0.45 + Math.sin(t * 6.5) * 0.35
        : Math.atan2(ROGUE_TRAP_CENTER.x - lurkX, ROGUE_TRAP_CENTER.z - lurkZ);
    rogue.pitch = trapFactor * Math.sin(t * 8.2) * 0.22;
    rogue.roll = trapFactor * Math.cos(t * 9.1) * 0.26;
    rogue.threatGlow = Math.max(approachFactor, trapFactor);
    rogue.trapped = trapFactor > 0.45;

    // 4. Chief Zero-Trust Security Architect expressive posture & gestures
    // NOTE: Head yaw stays strictly bounded in [-0.34, +0.28] rad so the face,
    // eyes, glasses, and smile ALWAYS remain clearly open to the hero camera!
    const arch = snap.architect;
    arch.breathOffsetY = Math.sin(t * 2.2) * 0.016;

    // Natural smooth blink cycle every 3.6s (closed for 0.14s)
    const blinkCycle = t % 3.6;
    arch.blinkAmount =
      !reducedMotion && blinkCycle > 3.44
        ? Math.sin(((blinkCycle - 3.44) / 0.16) * Math.PI)
        : 0;

    let tgtTorsoY = 0;
    let tgtHeadYaw = 0;
    let tgtHeadPitch = 0;
    let tgtBrow = 0;
    let tgtLShX = -0.35;
    let tgtLShZ = -0.14;
    let tgtLElbX = -0.58;
    let tgtRShX = -0.45;
    let tgtRShZ = 0.14;
    let tgtRElbX = -0.68;

    if (snap.gesture === "console-audit") {
      tgtTorsoY = 0.08 + 0.05 * Math.sin(t * 1.1);
      tgtHeadYaw = 0.12 + Math.sin(t * 0.9) * 0.12;
      tgtHeadPitch = 0.06 + Math.sin(t * 1.4) * 0.03;
      tgtBrow = 0.06;
      tgtLShX = -0.44 + Math.sin(t * 2.1) * 0.08;
      tgtLShZ = -0.12;
      tgtLElbX = -0.72 + Math.sin(t * 2.6) * 0.09;
      tgtRShX = -0.58 + Math.cos(t * 2.4) * 0.09;
      tgtRShZ = 0.22;
      tgtRElbX = -0.8 + Math.sin(t * 3.1) * 0.1;
    } else if (snap.gesture === "archway-direct") {
      tgtTorsoY = -0.06 + Math.sin(t * 1.0) * 0.05;
      tgtHeadYaw = -0.1 + Math.sin(t * 0.85) * 0.14;
      tgtHeadPitch = -0.04;
      tgtBrow = 0.12;
      tgtLShX = -0.94 + Math.sin(t * 1.8) * 0.1;
      tgtLShZ = -0.32;
      tgtLElbX = -0.36;
      tgtRShX = -0.46;
      tgtRShZ = 0.18;
      tgtRElbX = -0.66;
    } else if (snap.gesture === "lockdown-command") {
      // -X arm raised decisively toward trapped Rogue Probe; +X arm engages Console Quarantine trigger
      tgtTorsoY = -0.1;
      tgtHeadYaw = -0.22 + Math.sin(t * 2.4) * 0.05;
      tgtHeadPitch = -0.02;
      tgtBrow = -0.14;
      tgtLShX = -1.42 + Math.sin(t * 3.2) * 0.07;
      tgtLShZ = -0.44;
      tgtLElbX = -0.22;
      tgtRShX = -0.82 + Math.sin(t * 4.2) * 0.05;
      tgtRShZ = 0.34;
      tgtRElbX = -0.68;
    } else {
      // "verified-salute": open confident stance facing viewer with welcoming nod
      tgtTorsoY = Math.sin(t * 0.9) * 0.05;
      tgtHeadYaw = Math.sin(t * 0.7) * 0.12;
      tgtHeadPitch = -0.05 + Math.sin(t * 1.7) * 0.05;
      tgtBrow = 0.18;
      tgtLShX = -0.52 + Math.sin(t * 1.6) * 0.08;
      tgtLShZ = -0.24;
      tgtLElbX = -0.48;
      tgtRShX = -1.04 + Math.sin(t * 1.5) * 0.08;
      tgtRShZ = 0.28;
      tgtRElbX = -0.44;
    }

    const poseSpeed = 18.0;
    if (reducedMotion) {
      arch.torsoTwistY = tgtTorsoY;
      arch.headYaw = tgtHeadYaw;
      arch.headPitch = tgtHeadPitch;
      arch.eyebrowRaise = tgtBrow;
      arch.leftShoulderX = tgtLShX;
      arch.leftShoulderZ = tgtLShZ;
      arch.leftElbowX = tgtLElbX;
      arch.rightShoulderX = tgtRShX;
      arch.rightShoulderZ = tgtRShZ;
      arch.rightElbowX = tgtRElbX;
    } else if (dt > 0) {
      arch.torsoTwistY = dampToward(arch.torsoTwistY, tgtTorsoY, poseSpeed, dt);
      arch.headYaw = dampToward(arch.headYaw, tgtHeadYaw, poseSpeed, dt);
      arch.headPitch = dampToward(arch.headPitch, tgtHeadPitch, poseSpeed, dt);
      arch.eyebrowRaise = dampToward(arch.eyebrowRaise, tgtBrow, poseSpeed, dt);
      arch.leftShoulderX = dampToward(arch.leftShoulderX, tgtLShX, poseSpeed, dt);
      arch.leftShoulderZ = dampToward(arch.leftShoulderZ, tgtLShZ, poseSpeed, dt);
      arch.leftElbowX = dampToward(arch.leftElbowX, tgtLElbX, poseSpeed, dt);
      arch.rightShoulderX = dampToward(arch.rightShoulderX, tgtRShX, poseSpeed, dt);
      arch.rightShoulderZ = dampToward(arch.rightShoulderZ, tgtRShZ, poseSpeed, dt);
      arch.rightElbowX = dampToward(arch.rightElbowX, tgtRElbX, poseSpeed, dt);
    }
  }
}
