export type CinemaActivityPhaseId =
  | "log-ingest"
  | "gamut-probe"
  | "color-grade"
  | "master-lock";

export interface CinemaActivityPhaseSpec {
  readonly id: CinemaActivityPhaseId;
  readonly index: 0 | 1 | 2 | 3;
  readonly code: string;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly statusEn: string;
  readonly statusVi: string;
  readonly accentHex: string;
  readonly recommendedWipeX: number;
  readonly durationSec: number;
}

export const CINEMA_ACTIVITY_PHASES: readonly CinemaActivityPhaseSpec[] = [
  {
    id: "log-ingest",
    index: 0,
    code: "01",
    labelEn: "01 Log Ingest",
    labelVi: "N\u1EA1p Phim RAW ACEScg",
    statusEn: "ACEScct 16-bit RAW Ingest",
    statusVi: "N\u1EA1p ngu\u1ED3n ACEScct 16-bit RAW",
    accentHex: "#38bdf8",
    recommendedWipeX: 0.74,
    durationSec: 8.5,
  },
  {
    id: "gamut-probe",
    index: 1,
    code: "02",
    labelEn: "02 Gamut Probe",
    labelVi: "Hi\u1EC7u Chu\u1EA9n \u0110\u1EA7u D\u00F2 HDR",
    statusEn: "CIE 1000-nit Optical Probe",
    statusVi: "\u0110\u1EA7u d\u00F2 quang ph\u1ED5 HDR 1000-nit",
    accentHex: "#06b6d4",
    recommendedWipeX: 0.48,
    durationSec: 8.5,
  },
  {
    id: "color-grade",
    index: 2,
    code: "03",
    labelEn: "03 Color Grade",
    labelVi: "Ch\u1EC9nh M\u00E0u Trackball 3D",
    statusEn: "RGB Lift / Gamma / Gain Live",
    statusVi: "Ch\u1EC9nh m\u00E0u 3 bi l\u0103n RGB",
    accentHex: "#f59e0b",
    recommendedWipeX: 0.28,
    durationSec: 8.5,
  },
  {
    id: "master-lock",
    index: 3,
    code: "04",
    labelEn: "04 Master Lock",
    labelVi: "Xu\u1EA5t B\u1EA3n Chi\u1EBFu R\u1EA1p DCI-P3",
    statusEn: "Dolby Vision · DCI-P3 Lock",
    statusVi: "Kh\u00F3a b\u1EA3n r\u1EA1p Dolby Vision",
    accentHex: "#34d399",
    recommendedWipeX: 0.08,
    durationSec: 8.5,
  },
] as const;

export const PHASE_ORDER: readonly CinemaActivityPhaseId[] = [
  "log-ingest",
  "gamut-probe",
  "color-grade",
  "master-lock",
] as const;

export function getCinemaPhaseSpec(phase: CinemaActivityPhaseId): CinemaActivityPhaseSpec {
  return (
    CINEMA_ACTIVITY_PHASES.find((item) => item.id === phase) ?? CINEMA_ACTIVITY_PHASES[1]
  );
}

export function getNextCinemaPhase(phase: CinemaActivityPhaseId): CinemaActivityPhaseId {
  const idx = PHASE_ORDER.indexOf(phase);
  return PHASE_ORDER[(idx + 1) % PHASE_ORDER.length];
}

export function clampCinemaDt(rawDtSec: number, maxDtSec = 0.05): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return 0;
  }
  return rawDtSec > maxDtSec ? maxDtSec : rawDtSec;
}

function dampScalar(current: number, target: number, speed: number, dt: number): number {
  const alpha = 1 - Math.exp(-Math.max(0, speed) * Math.max(0, dt));
  return current + (target - current) * alpha;
}

export interface ColoristKinematics {
  breathOffset: number;
  torsoYaw: number;
  torsoPitch: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
  blinkFactor: number;
  smileLift: number;
  browLift: number;
  /** Console-local [x, y, z] left hand target */
  readonly leftHandTarget: [number, number, number];
  /** Console-local [x, y, z] right hand target */
  readonly rightHandTarget: [number, number, number];
  /** Angular rotation rates [lift, gamma, gain] rad/s */
  readonly trackballSpinRate: [number, number, number];
  slateVisibleWeight: number;
  slateClapAngle: number;
}

export interface ProjectorKinematics {
  sweepYaw: number;
  sweepPitch: number;
  beamIntensity: number;
  waveAmplitude: number;
  waveSpeed: number;
  readonly beamRgb: [number, number, number];
}

export interface ProbeDroneKinematics {
  /** World-space [x, y, z] position */
  readonly pos: [number, number, number];
  yaw: number;
  pitch: number;
  roll: number;
  scanRingStrength: number;
  ringPulsePhase: number;
  gimbalSpin: number;
  readonly probeRgb: [number, number, number];
}

export interface MasterSealKinematics {
  activeWeight: number;
  elevationOffset: number;
  haloSpin: number;
  glowPulse: number;
}

export interface CinemaKinematicsFrame {
  phase: CinemaActivityPhaseId;
  phaseIndex: number;
  totalTimeSec: number;
  phaseElapsedSec: number;
  phaseProgress: number;
  autoCycle: boolean;
  readonly colorist: ColoristKinematics;
  readonly projector: ProjectorKinematics;
  readonly probe: ProbeDroneKinematics;
  readonly seal: MasterSealKinematics;
}

/**
 * Deterministic, zero-allocation Living World choreography director for Prism Color Cinema.
 * Drives the Senior DI Master Colorist, 4K Dual-Laser Projector Beam & Chromatic Wave,
 * Floating CIE/ACES Calibration Probe Drone, and Dolby Vision / ACES 2.0 Master Seal.
 */
export class CinemaActivityDirector {
  private currentPhase: CinemaActivityPhaseId;
  private autoCycleEnabled: boolean;
  private totalTimeSec = 0;
  private phaseElapsedSec = 0;
  private blinkTimerSec = 1.6;

  private readonly frame: CinemaKinematicsFrame;

  public constructor(
    initialPhase: CinemaActivityPhaseId = "gamut-probe",
    autoCycle = true,
  ) {
    this.currentPhase = initialPhase;
    this.autoCycleEnabled = autoCycle;
    const spec = getCinemaPhaseSpec(initialPhase);

    this.frame = {
      phase: initialPhase,
      phaseIndex: spec.index,
      totalTimeSec: 0,
      phaseElapsedSec: 0,
      phaseProgress: 0,
      autoCycle,
      colorist: {
        breathOffset: 0,
        torsoYaw: -0.22,
        torsoPitch: 0.04,
        headYaw: -0.14,
        headPitch: -0.06,
        headRoll: 0.02,
        blinkFactor: 0,
        smileLift: 0.78,
        browLift: 0.002,
        leftHandTarget: [-0.04, 1.03, -0.02],
        rightHandTarget: [0.84, 1.04, -0.02],
        trackballSpinRate: [0.15, 0.25, 0.15],
        slateVisibleWeight: initialPhase === "master-lock" ? 1 : 0,
        slateClapAngle: 0.04,
      },
      projector: {
        sweepYaw: 0,
        sweepPitch: 0,
        beamIntensity: 0.24,
        waveAmplitude: 0.09,
        waveSpeed: 1.8,
        beamRgb: [0.58, 0.85, 1.0],
      },
      probe: {
        pos:
          initialPhase === "gamut-probe"
            ? [-1.95, 2.38, -0.58]
            : initialPhase === "color-grade"
              ? [1.75, 2.78, 0.55]
              : [2.25, 3.35, 0.35],
        yaw: initialPhase === "gamut-probe" ? Math.PI : -0.45,
        pitch: 0,
        roll: 0,
        scanRingStrength: initialPhase === "gamut-probe" ? 0.95 : 0.18,
        ringPulsePhase: 0,
        gimbalSpin: 0,
        probeRgb: [0.08, 0.82, 0.96],
      },
      seal: {
        activeWeight: initialPhase === "master-lock" ? 1 : 0.16,
        elevationOffset: initialPhase === "master-lock" ? 0.14 : 0,
        haloSpin: 0,
        glowPulse: 0.85,
      },
    };
  }

  public get phase(): CinemaActivityPhaseId {
    return this.currentPhase;
  }

  public get autoCycle(): boolean {
    return this.autoCycleEnabled;
  }

  public setPhase(phase: CinemaActivityPhaseId, disableAutoCycle = false): void {
    if (this.currentPhase !== phase) {
      this.currentPhase = phase;
      this.phaseElapsedSec = 0;
    }
    if (disableAutoCycle) {
      this.autoCycleEnabled = false;
    }
    const spec = getCinemaPhaseSpec(this.currentPhase);
    this.frame.phase = this.currentPhase;
    this.frame.phaseIndex = spec.index;
    this.frame.autoCycle = this.autoCycleEnabled;
  }

  public setAutoCycle(enabled: boolean): void {
    this.autoCycleEnabled = enabled;
    this.frame.autoCycle = enabled;
  }

  public getSnapshot(): CinemaKinematicsFrame {
    return this.frame;
  }

  /**
   * Advances simulation deterministically in-place with clamped dt (<= 0.05s).
   * Returns true if auto-cycle transitioned to a new phase on this step.
   */
  public step(rawDtSec: number, isPlaying = true, motionScale = 1.0): boolean {
    const dt = clampCinemaDt(rawDtSec, 0.05);
    const effDt = isPlaying ? dt * Math.max(0.08, Math.min(1.0, motionScale)) : dt * 0.12;
    this.totalTimeSec += effDt;
    if (isPlaying) {
      this.phaseElapsedSec += dt;
    }

    let phaseChanged = false;
    const activeSpec = getCinemaPhaseSpec(this.currentPhase);
    if (this.autoCycleEnabled && isPlaying && this.phaseElapsedSec >= activeSpec.durationSec) {
      this.currentPhase = getNextCinemaPhase(this.currentPhase);
      this.phaseElapsedSec = 0;
      phaseChanged = true;
    }

    const spec = getCinemaPhaseSpec(this.currentPhase);
    const t = this.totalTimeSec;
    const pT = this.phaseElapsedSec;
    const damp = dt > 0 ? dt : 0.016;

    this.frame.phase = this.currentPhase;
    this.frame.phaseIndex = spec.index;
    this.frame.totalTimeSec = t;
    this.frame.phaseElapsedSec = pT;
    this.frame.phaseProgress = Math.min(1, pT / spec.durationSec);
    this.frame.autoCycle = this.autoCycleEnabled;

    // 1. Natural eyelid blinking cycle (~3.8s cadence, crisp 160ms blink)
    this.blinkTimerSec -= effDt;
    if (this.blinkTimerSec <= -0.16) {
      this.blinkTimerSec = 3.4 + 0.9 * (0.5 + 0.5 * Math.sin(t * 1.73));
    }
    let blinkFactor = 0;
    if (this.blinkTimerSec < 0) {
      const u = -this.blinkTimerSec / 0.16;
      blinkFactor = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
    }

    // 2. Colorist targets per phase (strictly open 3/4 bright face bounds!)
    const col = this.frame.colorist;
    col.breathOffset = Math.sin(t * 1.48) * 0.011;
    col.blinkFactor = blinkFactor;

    let tgtTorsoYaw = -0.22;
    let tgtTorsoPitch = 0.04;
    let tgtHeadYaw = -0.14;
    let tgtHeadPitch = -0.05;
    let tgtHeadRoll = 0.02;
    let tgtSmile = 0.78;
    let tgtBrow = 0.002;
    let lx = -0.02;
    let ly = 1.04;
    let lz = -0.04;
    let rx = 0.84;
    let ry = 1.04;
    let rz = -0.04;
    let spinLift = 0.15;
    let spinGamma = 0.25;
    let spinGain = 0.15;
    let tgtSlateWeight = 0;
    let tgtSlateClap = 0.04;

    if (this.currentPhase === "log-ingest") {
      // Scanning ACEScct Log-C RAW & tapping ingest keys cleanly
      tgtTorsoYaw = -0.28 + Math.sin(t * 0.7) * 0.04;
      tgtTorsoPitch = 0.05;
      tgtHeadYaw = -0.28 + Math.sin(t * 0.95) * 0.14;
      tgtHeadPitch = -0.04 + Math.cos(t * 0.8) * 0.04;
      tgtHeadRoll = -0.02 + Math.sin(t * 0.6) * 0.02;
      tgtSmile = 0.72;
      tgtBrow = 0.003;
      // Left hand taps backlit ingest keypad; right hand rests on Gamma dial
      lx = -0.26 + Math.sin(t * 2.4) * 0.07;
      ly = 0.94 + Math.max(0, Math.sin(t * 5.2)) * 0.035;
      lz = -0.16 + Math.cos(t * 1.8) * 0.03;
      rx = 0.62 + Math.cos(t * 1.1) * 0.05;
      ry = 0.96;
      rz = -0.12 + Math.sin(t * 1.1) * 0.04;
      spinLift = 0.45;
      spinGamma = 0.18;
      spinGain = 0.1;
    } else if (this.currentPhase === "gamut-probe") {
      // Tracking the floating CIE/ACES Gamut Probe Drone sweeping the 4K HDR wall
      const sweepOsc = Math.sin(t * 0.95);
      tgtTorsoYaw = -0.26 + sweepOsc * 0.05;
      tgtTorsoPitch = 0.0;
      tgtHeadYaw = -0.26 + sweepOsc * 0.16;
      tgtHeadPitch = 0.08 + Math.cos(t * 1.1) * 0.04;
      tgtHeadRoll = sweepOsc * 0.045;
      tgtSmile = 0.84;
      tgtBrow = 0.006;
      // Left hand rests by Lift/Gamma console; right hand hovers in attentive optical inspection gesture
      lx = -0.04 + Math.cos(t * 1.3) * 0.04;
      ly = 1.07;
      lz = -0.02 + Math.sin(t * 1.3) * 0.03;
      rx = 0.86 + Math.sin(t * 1.4) * 0.05;
      ry = 1.19 + Math.cos(t * 1.8) * 0.025;
      rz = -0.1 + Math.cos(t * 1.4) * 0.04;
      spinLift = 0.35;
      spinGamma = 0.85;
      spinGain = 0.6;
    } else if (this.currentPhase === "color-grade") {
      // HERO GRADING ACTION: Leaning into console, both hands actively rolling glowing Gamma & Gain trackballs!
      const gradeWave = Math.sin(t * 2.35);
      const gradeCos = Math.cos(t * 2.35);
      tgtTorsoYaw = -0.14 + Math.sin(t * 0.9) * 0.06;
      tgtTorsoPitch = 0.11 + Math.sin(t * 1.4) * 0.02;
      tgtHeadYaw = 0.02 + Math.sin(t * 1.05) * 0.2;
      tgtHeadPitch = -0.1 + Math.sin(t * 1.3) * 0.04;
      tgtHeadRoll = Math.sin(t * 0.9) * 0.05;
      tgtSmile = 0.96;
      tgtBrow = 0.005;
      // Left palm orbits smoothly over Gamma trackball (0.0, 1.07, 0.04)
      lx = 0.0 + gradeCos * 0.085;
      ly = 1.08 + Math.abs(gradeWave) * 0.02;
      lz = 0.04 + gradeWave * 0.085;
      // Right palm counter-orbits smoothly over Gain trackball (0.86, 1.07, 0.04)
      rx = 0.86 - gradeCos * 0.085;
      ry = 1.08 + Math.abs(gradeCos) * 0.02;
      rz = 0.04 + Math.sin(t * 2.35 + 1.2) * 0.085;
      spinLift = 1.55;
      spinGamma = 2.85;
      spinGain = 2.6;
    } else {
      // Phase 4: Master Lock — Confident smile, left hand steady on console, right hand lifts ACES 2.0 Approval Slate!
      tgtTorsoYaw = -0.12 + Math.sin(t * 0.6) * 0.03;
      tgtTorsoPitch = -0.02;
      tgtHeadYaw = 0.04 + Math.sin(t * 0.85) * 0.14;
      tgtHeadPitch = 0.02 + Math.sin(t * 1.1) * 0.03;
      tgtHeadRoll = 0.03 * Math.sin(t * 0.7);
      tgtSmile = 1.0;
      tgtBrow = 0.007;
      // Left hand rests confidently on Gamma trackball
      lx = 0.02 + Math.sin(t * 0.8) * 0.02;
      ly = 1.08;
      lz = 0.04;
      // Right hand lifts approval slate cleanly to colorist's side (NEVER blocking face!)
      rx = 1.06 + Math.sin(t * 1.2) * 0.025;
      ry = 1.44 + Math.sin(t * 1.6) * 0.025;
      rz = -0.18 + Math.cos(t * 1.1) * 0.02;
      spinLift = 0.25;
      spinGamma = 0.32;
      spinGain = 0.28;
      tgtSlateWeight = 1.0;
      // Crisp studio clapperboard beat once near start of Phase 4, then settled closed
      const clapPulse = pT < 1.1 ? Math.sin((pT / 1.1) * Math.PI) : 0;
      tgtSlateClap = 0.03 + clapPulse * 0.44;
    }

    col.torsoYaw = dampScalar(col.torsoYaw, tgtTorsoYaw, 5.2, damp);
    col.torsoPitch = dampScalar(col.torsoPitch, tgtTorsoPitch, 5.2, damp);
    col.headYaw = dampScalar(col.headYaw, tgtHeadYaw, 6.0, damp);
    col.headPitch = dampScalar(col.headPitch, tgtHeadPitch, 6.0, damp);
    col.headRoll = dampScalar(col.headRoll, tgtHeadRoll, 5.5, damp);
    col.smileLift = dampScalar(col.smileLift, tgtSmile, 5.0, damp);
    col.browLift = dampScalar(col.browLift, tgtBrow, 5.0, damp);
    col.leftHandTarget[0] = dampScalar(col.leftHandTarget[0], lx, 7.2, damp);
    col.leftHandTarget[1] = dampScalar(col.leftHandTarget[1], ly, 7.2, damp);
    col.leftHandTarget[2] = dampScalar(col.leftHandTarget[2], lz, 7.2, damp);
    col.rightHandTarget[0] = dampScalar(col.rightHandTarget[0], rx, 7.2, damp);
    col.rightHandTarget[1] = dampScalar(col.rightHandTarget[1], ry, 7.2, damp);
    col.rightHandTarget[2] = dampScalar(col.rightHandTarget[2], rz, 7.2, damp);
    col.trackballSpinRate[0] = dampScalar(col.trackballSpinRate[0], spinLift, 5.5, damp);
    col.trackballSpinRate[1] = dampScalar(col.trackballSpinRate[1], spinGamma, 5.5, damp);
    col.trackballSpinRate[2] = dampScalar(col.trackballSpinRate[2], spinGain, 5.5, damp);
    col.slateVisibleWeight = dampScalar(col.slateVisibleWeight, tgtSlateWeight, 5.8, damp);
    col.slateClapAngle = dampScalar(col.slateClapAngle, tgtSlateClap, 9.5, damp);

    // 3. Volumetric 4K Dual-Laser Projector Beam & ACEScg Chromatic Wave
    const proj = this.frame.projector;
    let tgtSweepYaw = 0;
    let tgtSweepPitch = 0;
    let tgtBeamInt = 0.2;
    let tgtWaveAmp = 0.08;
    let tgtWaveSpeed = 1.6;
    let br = 0.65;
    let bg = 0.85;
    let bb = 1.0;

    if (this.currentPhase === "log-ingest") {
      tgtSweepYaw = Math.sin(t * 0.75) * 0.045;
      tgtSweepPitch = Math.cos(t * 0.55) * 0.025;
      tgtBeamInt = 0.2;
      tgtWaveAmp = 0.065;
      tgtWaveSpeed = 1.3;
      br = 0.52;
      bg = 0.82;
      bb = 1.0;
    } else if (this.currentPhase === "gamut-probe") {
      tgtSweepYaw = Math.sin(t * 0.95) * 0.065;
      tgtSweepPitch = Math.sin(t * 1.4) * 0.03;
      tgtBeamInt = 0.28;
      tgtWaveAmp = 0.145;
      tgtWaveSpeed = 2.2;
      br = 0.38;
      bg = 0.92;
      bb = 1.0;
    } else if (this.currentPhase === "color-grade") {
      tgtSweepYaw = Math.sin(t * 1.15) * 0.05;
      tgtSweepPitch = Math.cos(t * 0.95) * 0.025;
      tgtBeamInt = 0.31;
      tgtWaveAmp = 0.165;
      tgtWaveSpeed = 2.65;
      br = 1.0;
      bg = 0.74;
      bb = 0.38;
    } else {
      tgtSweepYaw = Math.sin(t * 0.45) * 0.02;
      tgtSweepPitch = 0;
      tgtBeamInt = 0.26;
      tgtWaveAmp = 0.095;
      tgtWaveSpeed = 1.45;
      br = 1.0;
      bg = 0.88;
      bb = 0.62;
    }

    proj.sweepYaw = dampScalar(proj.sweepYaw, tgtSweepYaw, 4.5, damp);
    proj.sweepPitch = dampScalar(proj.sweepPitch, tgtSweepPitch, 4.5, damp);
    proj.beamIntensity = dampScalar(proj.beamIntensity, tgtBeamInt, 4.5, damp);
    proj.waveAmplitude = dampScalar(proj.waveAmplitude, tgtWaveAmp, 4.5, damp);
    proj.waveSpeed = dampScalar(proj.waveSpeed, tgtWaveSpeed, 4.5, damp);
    proj.beamRgb[0] = dampScalar(proj.beamRgb[0], br, 4.0, damp);
    proj.beamRgb[1] = dampScalar(proj.beamRgb[1], bg, 4.0, damp);
    proj.beamRgb[2] = dampScalar(proj.beamRgb[2], bb, 4.0, damp);

    // 4. Floating 3D CIE / ACES Calibration Probe Drone (zero screen/wall clipping!)
    const probe = this.frame.probe;
    let px = 2.25;
    let py = 3.25;
    let pz = 0.35;
    let pyaw = -0.4;
    let ppitch = 0;
    let proll = 0;
    let tgtRingStr = 0.18;
    let pr = 0.22;
    let pg = 0.76;
    let pb = 0.98;

    if (this.currentPhase === "log-ingest") {
      // Standby hover patrol above right-side optical calibration plinth
      px = 2.2 + Math.cos(t * 0.7) * 0.34;
      py = 3.38 + Math.sin(t * 1.4) * 0.1;
      pz = 0.45 + Math.sin(t * 0.7) * 0.24;
      pyaw = -0.75 + Math.sin(t * 0.5) * 0.18;
      ppitch = -0.14;
      proll = Math.sin(t * 0.7) * 0.08;
      tgtRingStr = 0.22;
      pr = 0.22;
      pg = 0.76;
      pb = 0.98;
    } else if (this.currentPhase === "gamut-probe") {
      // HERO PROBE ACTION: Serpentine HDR 1000-nit spectrophotometric scan across 4K curved wall
      // Wall is at x=-1.95, y=2.34, z=-1.78, rotY=0.14 -> maintain ~1.0m clean front clearance!
      px = -1.95 + Math.sin(t * 0.85) * 1.32;
      py = 2.38 + Math.sin(t * 1.7) * 0.48;
      pz = -0.58 - (px + 1.95) * 0.14;
      pyaw = Math.PI + 0.14; // Sensor lens faces directly toward curved screen (-Z)
      ppitch = Math.cos(t * 1.7) * 0.08;
      proll = -Math.cos(t * 0.85) * 0.12;
      tgtRingStr = 1.0;
      pr = 0.06;
      pg = 0.9;
      pb = 0.96;
    } else if (this.currentPhase === "color-grade") {
      // Graceful verification orbit around the 3D OKLab Gamut Plinth (x=2.72, z=-0.58)
      const orbAng = t * 0.72 + 1.1;
      px = 2.65 + Math.cos(orbAng) * 1.25;
      py = 2.62 + Math.sin(t * 1.35) * 0.34;
      pz = -0.35 + Math.sin(orbAng) * 0.95;
      pyaw = Math.atan2(2.72 - px, -0.58 - pz);
      ppitch = -0.1;
      proll = Math.sin(orbAng) * 0.1;
      tgtRingStr = 0.58;
      pr = 0.98;
      pg = 0.68;
      pb = 0.14;
    } else {
      // Master Lock: Calm verification hover near upper-right edge of Cinema Wall
      px = 0.72 + Math.sin(t * 0.65) * 0.14;
      py = 3.24 + Math.cos(t * 1.2) * 0.08;
      pz = -0.32 + Math.sin(t * 0.5) * 0.08;
      pyaw = -0.55;
      ppitch = -0.08;
      proll = Math.sin(t * 0.65) * 0.05;
      tgtRingStr = 0.48;
      pr = 0.24;
      pg = 0.88;
      pb = 0.62;
    }

    probe.pos[0] = dampScalar(probe.pos[0], px, 4.2, damp);
    probe.pos[1] = dampScalar(probe.pos[1], py, 4.2, damp);
    probe.pos[2] = dampScalar(probe.pos[2], pz, 4.2, damp);
    probe.yaw = dampScalar(probe.yaw, pyaw, 4.8, damp);
    probe.pitch = dampScalar(probe.pitch, ppitch, 4.8, damp);
    probe.roll = dampScalar(probe.roll, proll, 4.8, damp);
    probe.scanRingStrength = dampScalar(probe.scanRingStrength, tgtRingStr, 5.2, damp);
    probe.ringPulsePhase = (probe.ringPulsePhase + effDt * 2.8) % (Math.PI * 2);
    probe.gimbalSpin = (probe.gimbalSpin + effDt * 3.6) % (Math.PI * 2);
    probe.probeRgb[0] = dampScalar(probe.probeRgb[0], pr, 4.6, damp);
    probe.probeRgb[1] = dampScalar(probe.probeRgb[1], pg, 4.6, damp);
    probe.probeRgb[2] = dampScalar(probe.probeRgb[2], pb, 4.6, damp);

    // 5. Dolby Vision / ACES 2.0 Master Approved Seal
    const seal = this.frame.seal;
    const isLocked = this.currentPhase === "master-lock";
    seal.activeWeight = dampScalar(seal.activeWeight, isLocked ? 1.0 : 0.16, 4.5, damp);
    seal.elevationOffset = dampScalar(
      seal.elevationOffset,
      isLocked ? 0.14 + Math.sin(t * 1.8) * 0.022 : 0.0,
      4.5,
      damp,
    );
    seal.haloSpin = (seal.haloSpin + effDt * (isLocked ? 0.95 : 0.22)) % (Math.PI * 2);
    seal.glowPulse = isLocked ? 0.92 + 0.12 * Math.sin(t * 2.6) : 0.35;

    return phaseChanged;
  }
}
