export type SwarmActivityPhaseId =
  | 'swarm_launch'
  | 'lidar_sar_sweep'
  | 'cbf_evade'
  | 'target_rtb';

export type HeroNavLedMode =
  | 'launch_green'
  | 'sar_cyan'
  | 'cbf_amber_alert'
  | 'rtb_emerald_lock';

export type PadBeaconMode =
  | 'emerald_launch'
  | 'cyan_sweep'
  | 'amber_alert'
  | 'emerald_rtb';

export type HiveBayMode =
  | 'LAUNCH_OPEN'
  | 'RELAY_VENT'
  | 'ARMOR_SHUTTER'
  | 'RTB_RECOVERY';

export interface SwarmActivityPhaseMeta {
  readonly id: SwarmActivityPhaseId;
  readonly index: number;
  readonly code: string;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly durationSec: number;
  readonly accentHex: string;
}

export const SWARM_ACTIVITY_PHASES: readonly SwarmActivityPhaseMeta[] = [
  {
    id: 'swarm_launch',
    index: 0,
    code: '01',
    labelEn: '01 Hive Launch',
    labelVi: '01 Phóng Trạm Hive',
    durationSec: 8.5,
    accentHex: '#34d399',
  },
  {
    id: 'lidar_sar_sweep',
    index: 1,
    code: '02',
    labelEn: '02 LiDAR & UGV Sweep',
    labelVi: '02 Quét LiDAR & UGV',
    durationSec: 9.0,
    accentHex: '#38bdf8',
  },
  {
    id: 'cbf_evade',
    index: 2,
    code: '03',
    labelEn: '03 Anti-Jam CBF Evade',
    labelVi: '03 Kháng Nhiễu CBF',
    durationSec: 9.5,
    accentHex: '#f43f5e',
  },
  {
    id: 'target_rtb',
    index: 3,
    code: '04',
    labelEn: '04 Target Lock & RTB',
    labelVi: '04 Khóa Mục Tiêu & RTB',
    durationSec: 8.5,
    accentHex: '#10b981',
  },
] as const;

export const MAX_ACTIVITY_DT_SEC = 0.05;
export const GCS_PAD_WORLD_XZ: readonly [number, number] = [77.6, 67.8];
export const GCS_LAUNCH_LOCAL_OFFSET: readonly [number, number] = [-3.5, 1.25];
export const UGV_PATROL_RADIUS_M = 5.45;
export const CBF_HAZARD_CENTER: readonly [number, number, number] = [25.0, 27.5, 46.0];
export const CBF_HAZARD_RADIUS_M = 9.5;
export const CBF_SAFETY_MARGIN_M = 3.8;
export const SAR_TARGET_WORLD_XZ: readonly [number, number] = [22.0, 38.0];

export interface HeroDroneKinematics {
  id: string;
  position: [number, number, number];
  velocity: [number, number, number];
  yawRad: number;
  pitchRad: number;
  rollRad: number;
  rotorSpeedRadS: number;
  lidarConeOpacity: number;
  lidarConeScale: number;
  navLedMode: HeroNavLedMode;
  cbfClearanceM: number;
}

/**
 * Primary Non-Human Ridge Actor Part A:
 * Autonomous Mobile Swarm-Carrier Hive Pod (multi-bay drone launch container with
 * articulated clam-shell roof doors, elevating launch trays & UWB sync beacons).
 */
export interface SwarmHivePodState {
  doorOpenRad: number;
  bayLiftRatio: number;
  standbyRotorSpeedRadS: number;
  uwbSyncPulse: number;
  bayMode: HiveBayMode;
}

/**
 * Primary Non-Human Ridge Actor Part B:
 * Continuously Rotating Phased-Array Anti-Jam UWB Radar Dish locked onto
 * the 32-UAV swarm and the orange RF Jammer / CBF intrusion dome.
 */
export interface AntiJamRadarState {
  azimuthOffsetRad: number;
  elevationRad: number;
  jammerLockBlend: number;
  beamOpacity: number;
  pulse: number;
}

/**
 * Secondary Non-Human Ridge Actor:
 * Autonomous Tracked Alpine Relay Rover (UGV) patrolling the ridge perimeter
 * with an articulating laser target-designator mast synchronized with airborne LiDAR SAR.
 */
export interface RelayRoverState {
  patrolAngleRad: number;
  localXZ: [number, number];
  headingYawRad: number;
  speedMs: number;
  mastElevationRad: number;
  designatorYawRad: number;
  laserIntensity: number;
  lidarSpinRad: number;
}

export interface CbfHazardZoneState {
  active: boolean;
  intensity: number;
  center: [number, number, number];
  radiusM: number;
  ringPulse: number;
}

export interface SarTargetBeaconState {
  locked: boolean;
  lockStrength: number;
  position: [number, number, number];
  rtbCrownStrength: number;
}

export interface SwarmActivityFrame {
  phase: SwarmActivityPhaseId;
  phaseIndex: number;
  phaseProgress: number;
  elapsedSec: number;
  autoCycle: boolean;
  padBeaconIntensity: number;
  padBeaconMode: PadBeaconMode;
  hivePod: SwarmHivePodState;
  antiJamRadar: AntiJamRadarState;
  relayRover: RelayRoverState;
  heroDrones: [HeroDroneKinematics, HeroDroneKinematics, HeroDroneKinematics];
  cbfHazard: CbfHazardZoneState;
  sarTarget: SarTargetBeaconState;
  cbfMinClearanceM: number;
  radarSweepAngleRad: number;
}

export interface ActivityDirectorAnchors {
  padDeckY: number;
  sarTargetGroundY: number;
}

export function clampActivityDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) {
    return 0;
  }
  return Math.min(MAX_ACTIVITY_DT_SEC, rawDt);
}

export function getPhaseMeta(phase: SwarmActivityPhaseId): SwarmActivityPhaseMeta {
  for (let i = 0; i < SWARM_ACTIVITY_PHASES.length; i++) {
    if (SWARM_ACTIVITY_PHASES[i].id === phase) {
      return SWARM_ACTIVITY_PHASES[i];
    }
  }
  return SWARM_ACTIVITY_PHASES[0];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function damp(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}

/**
 * Control Barrier Function (CBF) hard safety envelope projection around the
 * autonomous No-Fly / RF-Jamming hazard sphere: ensures h(p) = ||p - c||^2 - R_safe^2 >= 0.
 */
export function enforceCbfClearance3d(
  pos: [number, number, number],
  center: readonly [number, number, number],
  hazardRadiusM: number,
  safetyMarginM = CBF_SAFETY_MARGIN_M,
): number {
  const dx = pos[0] - center[0];
  const dy = pos[1] - center[1];
  const dz = pos[2] - center[2];
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const safeR = hazardRadiusM + safetyMarginM;

  if (dist < safeR) {
    let nx: number;
    let ny: number;
    let nz: number;
    if (dist > 1e-4) {
      nx = dx / dist;
      ny = dy / dist;
      nz = dz / dist;
    } else {
      nx = 0.0;
      ny = 0.85;
      nz = 0.5268;
    }
    pos[0] = center[0] + nx * safeR;
    pos[1] = Math.max(center[1] - hazardRadiusM * 0.25, center[1] + ny * safeR);
    pos[2] = center[2] + nz * safeR;
    return safetyMarginM;
  }

  return dist - hazardRadiusM;
}

export class SwarmActivityDirector {
  private phase: SwarmActivityPhaseId;
  private autoCycle: boolean;
  private phaseElapsedSec = 0;
  private totalElapsedSec = 0;
  private readonly padX: number;
  private readonly padZ: number;
  private readonly padDeckY: number;
  private readonly sarTargetGroundY: number;
  private readonly targetScratch: [number, number, number] = [0, 0, 0];
  private readonly frame: SwarmActivityFrame;

  public constructor(
    initialPhase: SwarmActivityPhaseId = 'swarm_launch',
    autoCycle = true,
    anchors: ActivityDirectorAnchors = { padDeckY: 30.8, sarTargetGroundY: 10.6 },
  ) {
    this.phase = initialPhase;
    this.autoCycle = autoCycle;
    this.padX = GCS_PAD_WORLD_XZ[0] + GCS_LAUNCH_LOCAL_OFFSET[0];
    this.padZ = GCS_PAD_WORLD_XZ[1] + GCS_LAUNCH_LOCAL_OFFSET[1];
    this.padDeckY = anchors.padDeckY;
    this.sarTargetGroundY = anchors.sarTargetGroundY;

    const meta = getPhaseMeta(initialPhase);
    const initRoverAngle = 0.54;
    const initRoverX = Math.cos(initRoverAngle) * UGV_PATROL_RADIUS_M;
    const initRoverZ = Math.sin(initRoverAngle) * UGV_PATROL_RADIUS_M;

    this.frame = {
      phase: initialPhase,
      phaseIndex: meta.index,
      phaseProgress: 0,
      elapsedSec: 0,
      autoCycle,
      padBeaconIntensity: 1.0,
      padBeaconMode: 'emerald_launch',
      hivePod: {
        doorOpenRad: 1.26,
        bayLiftRatio: 0.78,
        standbyRotorSpeedRadS: 26.0,
        uwbSyncPulse: 0.85,
        bayMode: 'LAUNCH_OPEN',
      },
      antiJamRadar: {
        azimuthOffsetRad: 0.0,
        elevationRad: 0.22,
        jammerLockBlend: 0.2,
        beamOpacity: 0.65,
        pulse: 0.75,
      },
      relayRover: {
        patrolAngleRad: initRoverAngle,
        localXZ: [initRoverX, initRoverZ],
        headingYawRad: Math.atan2(-Math.sin(initRoverAngle), Math.cos(initRoverAngle)),
        speedMs: 1.15,
        mastElevationRad: 0.72,
        designatorYawRad: -0.55,
        laserIntensity: 0.82,
        lidarSpinRad: 0,
      },
      heroDrones: [
        this.createDroneState('SAR-01', 0),
        this.createDroneState('SAR-02', 1),
        this.createDroneState('SAR-03', 2),
      ],
      cbfHazard: {
        active: initialPhase === 'cbf_evade',
        intensity: initialPhase === 'cbf_evade' ? 1.0 : 0.0,
        center: [CBF_HAZARD_CENTER[0], CBF_HAZARD_CENTER[1], CBF_HAZARD_CENTER[2]],
        radiusM: CBF_HAZARD_RADIUS_M,
        ringPulse: 0,
      },
      sarTarget: {
        locked: initialPhase === 'target_rtb',
        lockStrength: initialPhase === 'target_rtb' ? 1.0 : 0.0,
        position: [SAR_TARGET_WORLD_XZ[0], this.sarTargetGroundY, SAR_TARGET_WORLD_XZ[1]],
        rtbCrownStrength: initialPhase === 'target_rtb' ? 1.0 : 0.0,
      },
      cbfMinClearanceM: 25.0,
      radarSweepAngleRad: 0,
    };

    // Snap initial hero drone poses immediately for clean T=0 arrival
    this.applyInstantTargets(initialPhase);
  }

  private createDroneState(id: string, idx: number): HeroDroneKinematics {
    return {
      id,
      position: [
        this.padX + (idx - 1) * 2.4,
        this.padDeckY + 2.6 + idx * 1.4,
        this.padZ - idx * 2.6,
      ],
      velocity: [0, 1.5, -2.0],
      yawRad: -0.65,
      pitchRad: 0,
      rollRad: 0,
      rotorSpeedRadS: 28,
      lidarConeOpacity: 0.55,
      lidarConeScale: 1.0,
      navLedMode: 'launch_green',
      cbfClearanceM: 25.0,
    };
  }

  public getPhase(): SwarmActivityPhaseId {
    return this.phase;
  }

  public isAutoCycle(): boolean {
    return this.autoCycle;
  }

  public setAutoCycle(enabled: boolean): void {
    this.autoCycle = enabled;
    this.frame.autoCycle = enabled;
  }

  public toggleAutoCycle(): boolean {
    this.setAutoCycle(!this.autoCycle);
    return this.autoCycle;
  }

  public setPhase(nextPhase: SwarmActivityPhaseId, disableAutoCycle = false): void {
    if (disableAutoCycle) {
      this.autoCycle = false;
      this.frame.autoCycle = false;
    }
    this.phase = nextPhase;
    this.phaseElapsedSec = 0;
    const meta = getPhaseMeta(nextPhase);
    this.frame.phase = nextPhase;
    this.frame.phaseIndex = meta.index;
    this.frame.phaseProgress = 0;
  }

  public nextPhase(): SwarmActivityPhaseId {
    const current = getPhaseMeta(this.phase);
    const nextIdx = (current.index + 1) % SWARM_ACTIVITY_PHASES.length;
    const nextId = SWARM_ACTIVITY_PHASES[nextIdx].id;
    this.setPhase(nextId, false);
    return nextId;
  }

  public getCurrentFrame(): Readonly<SwarmActivityFrame> {
    return this.frame;
  }

  private applyInstantTargets(phase: SwarmActivityPhaseId): void {
    for (let i = 0; i < 3; i++) {
      this.computeDesiredDroneTarget(phase, i, 0.22, 0.8, this.targetScratch);
      const d = this.frame.heroDrones[i];
      d.position[0] = this.targetScratch[0];
      d.position[1] = this.targetScratch[1];
      d.position[2] = this.targetScratch[2];
    }
  }

  private computeDesiredDroneTarget(
    phase: SwarmActivityPhaseId,
    droneIdx: number,
    progress: number,
    elapsed: number,
    out: [number, number, number],
  ): void {
    const px = this.padX;
    const py = this.padDeckY;
    const pz = this.padZ;

    if (phase === 'swarm_launch') {
      // Staggered heroic vertical + forward V-climb launching right off the autonomous Hive launch pad
      const lift = smoothstep(0.0, 0.72, Math.min(1, progress + 0.18));
      const hoverWave = Math.sin(elapsed * 2.1 + droneIdx * 1.6) * 0.45;
      if (droneIdx === 0) {
        out[0] = px - 3.6 - lift * 13.5 + Math.sin(elapsed * 0.9) * 1.2;
        out[1] = py + 5.8 + lift * 4.2 + hoverWave;
        out[2] = pz - 6.8 - lift * 12.5;
      } else if (droneIdx === 1) {
        out[0] = px + 1.8 - lift * 8.5;
        out[1] = py + 4.1 + lift * 4.8 + hoverWave;
        out[2] = pz - 2.6 - lift * 9.5;
      } else {
        out[0] = px - 1.2 - lift * 4.8;
        out[1] = py + 2.4 + lift * 3.8 + hoverWave * 0.6;
        out[2] = pz - 0.8 - lift * 4.6;
      }
      return;
    }

    if (phase === 'lidar_sar_sweep') {
      // Wide coordinated parallel alpine canyon LiDAR SAR search sweep over river benches
      const sweepPhase = elapsed * 0.62 + droneIdx * 0.55;
      const lateral = Math.sin(sweepPhase) * 12.5;
      const forward = Math.cos(sweepPhase * 0.65) * 9.0;
      const laneOffsets: readonly [number, number, number] = [-11.5, 0.0, 11.5];
      const altOffsets: readonly [number, number, number] = [28.0, 31.5, 29.5];
      out[0] = 40.0 + laneOffsets[droneIdx] + lateral * 0.65;
      out[1] = altOffsets[droneIdx] + Math.sin(elapsed * 1.7 + droneIdx) * 1.1;
      out[2] = 40.0 - laneOffsets[droneIdx] * 0.55 + forward;
      return;
    }

    if (phase === 'cbf_evade') {
      // High-visibility zero-collision CBF tangential banking arc around crimson intrusion sphere!
      const orbitR = CBF_HAZARD_RADIUS_M + CBF_SAFETY_MARGIN_M + 2.6 + droneIdx * 1.7;
      const baseAngle = elapsed * 0.95 + (droneIdx * Math.PI * 2) / 3 + 0.55;
      const verticalWave = Math.sin(baseAngle * 2.0 + droneIdx) * 3.4;
      out[0] = CBF_HAZARD_CENTER[0] + Math.cos(baseAngle) * orbitR;
      out[1] = CBF_HAZARD_CENTER[1] + 2.2 + verticalWave + (droneIdx - 1) * 1.6;
      out[2] = CBF_HAZARD_CENTER[2] + Math.sin(baseAngle) * orbitR;
      return;
    }

    // Phase 4: target_rtb — 2 SAR drones lock emerald beams over Survivor Beacon, 1 descends into Hive RTB Crown
    if (droneIdx === 0 || droneIdx === 1) {
      const ang = elapsed * 0.85 + droneIdx * Math.PI;
      const r = 6.2;
      out[0] = SAR_TARGET_WORLD_XZ[0] + Math.cos(ang) * r;
      out[1] = this.sarTargetGroundY + 13.5 + Math.sin(elapsed * 2.0 + droneIdx) * 0.8;
      out[2] = SAR_TARGET_WORLD_XZ[1] + Math.sin(ang) * r;
    } else {
      const rtbDescend = smoothstep(0.0, 0.85, progress);
      out[0] = px + Math.sin(elapsed * 1.4) * 0.35;
      out[1] = py + 5.8 - rtbDescend * 2.6 + Math.sin(elapsed * 2.6) * 0.25;
      out[2] = pz + Math.cos(elapsed * 1.4) * 0.35;
    }
  }

  /**
   * Advances choreography & autonomous actor kinematics with strict dt clamping and ZERO per-frame allocations.
   */
  public step(rawDt: number): Readonly<SwarmActivityFrame> {
    const dt = clampActivityDt(rawDt);
    this.totalElapsedSec += dt;
    this.phaseElapsedSec += dt;

    let meta = getPhaseMeta(this.phase);
    if (this.autoCycle && this.phaseElapsedSec >= meta.durationSec) {
      const nextIdx = (meta.index + 1) % SWARM_ACTIVITY_PHASES.length;
      this.phase = SWARM_ACTIVITY_PHASES[nextIdx].id;
      this.phaseElapsedSec -= meta.durationSec;
      meta = SWARM_ACTIVITY_PHASES[nextIdx];
    }

    const progress = Math.min(1, this.phaseElapsedSec / Math.max(0.1, meta.durationSec));
    const t = this.totalElapsedSec;

    this.frame.phase = this.phase;
    this.frame.phaseIndex = meta.index;
    this.frame.phaseProgress = progress;
    this.frame.elapsedSec = t;
    this.frame.autoCycle = this.autoCycle;
    this.frame.radarSweepAngleRad = (t * 2.15) % (Math.PI * 2);

    // 1. Update Autonomous CBF Hazard Intrusion Zone
    const hazardActive = this.phase === 'cbf_evade';
    this.frame.cbfHazard.active = hazardActive;
    this.frame.cbfHazard.intensity = damp(
      this.frame.cbfHazard.intensity,
      hazardActive ? 1.0 : 0.0,
      hazardActive ? 6.5 : 5.0,
      dt,
    );
    this.frame.cbfHazard.ringPulse = 0.5 + 0.5 * Math.sin(t * 5.2);

    // 2. Update Emerald SAR Target Beacon & Safe RTB Crown
    const rtbActive = this.phase === 'target_rtb';
    const sweepActive = this.phase === 'lidar_sar_sweep';
    this.frame.sarTarget.locked = rtbActive;
    this.frame.sarTarget.lockStrength = damp(
      this.frame.sarTarget.lockStrength,
      rtbActive ? 1.0 : sweepActive ? 0.38 : 0.12,
      5.5,
      dt,
    );
    this.frame.sarTarget.rtbCrownStrength = damp(
      this.frame.sarTarget.rtbCrownStrength,
      rtbActive ? 1.0 : 0.0,
      5.5,
      dt,
    );

    // 3. Update Autonomous Ridge Launch Pad Beacon Mode
    if (this.phase === 'swarm_launch') {
      this.frame.padBeaconMode = 'emerald_launch';
      this.frame.padBeaconIntensity = 0.85 + 0.35 * Math.sin(t * 4.2);
    } else if (this.phase === 'lidar_sar_sweep') {
      this.frame.padBeaconMode = 'cyan_sweep';
      this.frame.padBeaconIntensity = 0.72 + 0.22 * Math.sin(t * 2.8);
    } else if (this.phase === 'cbf_evade') {
      this.frame.padBeaconMode = 'amber_alert';
      this.frame.padBeaconIntensity = 0.9 + 0.45 * Math.sin(t * 7.5);
    } else {
      this.frame.padBeaconMode = 'emerald_rtb';
      this.frame.padBeaconIntensity = 1.0 + 0.3 * Math.sin(t * 3.4);
    }

    // 4. Update 3 Hero Sculpted Quadcopter SAR Drones with smooth kinematics + hard CBF barrier
    let minClearance = 999.0;
    const posSpeed = this.phase === 'cbf_evade' ? 4.8 : 3.4;

    for (let i = 0; i < 3; i++) {
      const d = this.frame.heroDrones[i];
      this.computeDesiredDroneTarget(this.phase, i, progress, t, this.targetScratch);

      const prevX = d.position[0];
      const prevY = d.position[1];
      const prevZ = d.position[2];

      if (dt > 0) {
        d.position[0] = damp(prevX, this.targetScratch[0], posSpeed, dt);
        d.position[1] = damp(prevY, this.targetScratch[1], posSpeed, dt);
        d.position[2] = damp(prevZ, this.targetScratch[2], posSpeed, dt);
      }

      // Enforce hard CBF collision barrier whenever hazard zone is active or ramping
      let clearance = 25.0;
      if (this.frame.cbfHazard.intensity > 0.05) {
        clearance = enforceCbfClearance3d(
          d.position,
          CBF_HAZARD_CENTER,
          CBF_HAZARD_RADIUS_M,
          CBF_SAFETY_MARGIN_M,
        );
      } else {
        const dxH = d.position[0] - CBF_HAZARD_CENTER[0];
        const dyH = d.position[1] - CBF_HAZARD_CENTER[1];
        const dzH = d.position[2] - CBF_HAZARD_CENTER[2];
        clearance = Math.max(0, Math.sqrt(dxH * dxH + dyH * dyH + dzH * dzH) - CBF_HAZARD_RADIUS_M);
      }
      d.cbfClearanceM = clearance;
      if (clearance < minClearance) minClearance = clearance;

      // Velocity & expressive banking attitude
      if (dt > 1e-5) {
        const vx = (d.position[0] - prevX) / dt;
        const vy = (d.position[1] - prevY) / dt;
        const vz = (d.position[2] - prevZ) / dt;
        d.velocity[0] = damp(d.velocity[0], vx, 8.0, dt);
        d.velocity[1] = damp(d.velocity[1], vy, 8.0, dt);
        d.velocity[2] = damp(d.velocity[2], vz, 8.0, dt);
      }

      const horizSpeed = Math.hypot(d.velocity[0], d.velocity[2]);
      const targetYaw =
        horizSpeed > 0.45 ? Math.atan2(-d.velocity[0], -d.velocity[2]) : -0.68 + i * 0.14;
      d.yawRad = damp(d.yawRad, targetYaw, 5.0, dt);

      const targetPitch = Math.max(-0.24, Math.min(0.24, -horizSpeed * 0.016));
      const cbfBank =
        this.phase === 'cbf_evade' ? (i % 2 === 0 ? 0.36 : -0.32) : Math.sin(t * 1.4 + i) * 0.08;
      d.pitchRad = damp(d.pitchRad, targetPitch, 6.0, dt);
      d.rollRad = damp(d.rollRad, cbfBank, 5.5, dt);

      // Rotor RPM, LiDAR searchlight intensity, and nav LED color mode
      if (this.phase === 'swarm_launch') {
        d.rotorSpeedRadS = 32.0 + i * 3.0;
        d.lidarConeOpacity = damp(d.lidarConeOpacity, 0.78, 5.0, dt);
        d.lidarConeScale = damp(d.lidarConeScale, 1.05, 5.0, dt);
        d.navLedMode = 'launch_green';
      } else if (this.phase === 'lidar_sar_sweep') {
        d.rotorSpeedRadS = 30.0;
        d.lidarConeOpacity = damp(d.lidarConeOpacity, 0.96, 5.0, dt);
        d.lidarConeScale = damp(d.lidarConeScale, 1.38, 5.0, dt);
        d.navLedMode = 'sar_cyan';
      } else if (this.phase === 'cbf_evade') {
        d.rotorSpeedRadS = 38.0;
        d.lidarConeOpacity = damp(d.lidarConeOpacity, 0.74, 5.0, dt);
        d.lidarConeScale = damp(d.lidarConeScale, 1.12, 5.0, dt);
        d.navLedMode = 'cbf_amber_alert';
      } else {
        d.rotorSpeedRadS = i === 2 ? 26.0 : 30.0;
        d.lidarConeOpacity = damp(d.lidarConeOpacity, i === 2 ? 0.56 : 0.92, 5.0, dt);
        d.lidarConeScale = damp(d.lidarConeScale, i === 2 ? 0.92 : 1.24, 5.0, dt);
        d.navLedMode = 'rtb_emerald_lock';
      }
    }
    this.frame.cbfMinClearanceM = minClearance;

    // 5. Primary Non-Human Actor A: Autonomous Mobile Swarm-Carrier Hive Pod
    //    Articulated clam-shell roof doors, elevating launch cassette & UWB beacons
    const hive = this.frame.hivePod;
    let tgtDoorOpen = 1.28;
    let tgtBayLift = 0.82;
    let tgtStandbyRpm = 26.0;

    if (this.phase === 'swarm_launch') {
      tgtDoorOpen = 1.28 + Math.sin(t * 1.1) * 0.04;
      tgtBayLift = 0.72 + 0.24 * Math.sin(t * 1.45);
      tgtStandbyRpm = 28.0;
      hive.bayMode = 'LAUNCH_OPEN';
    } else if (this.phase === 'lidar_sar_sweep') {
      tgtDoorOpen = 0.88 + Math.sin(t * 0.9) * 0.05;
      tgtBayLift = 0.34 + 0.08 * Math.sin(t * 1.2);
      tgtStandbyRpm = 15.0;
      hive.bayMode = 'RELAY_VENT';
    } else if (this.phase === 'cbf_evade') {
      tgtDoorOpen = 0.36 + Math.sin(t * 2.2) * 0.04;
      tgtBayLift = 0.1;
      tgtStandbyRpm = 10.0;
      hive.bayMode = 'ARMOR_SHUTTER';
    } else {
      tgtDoorOpen = 1.34;
      tgtBayLift = 0.58 + 0.18 * Math.cos(t * 1.3);
      tgtStandbyRpm = 22.0;
      hive.bayMode = 'RTB_RECOVERY';
    }

    hive.doorOpenRad = damp(hive.doorOpenRad, tgtDoorOpen, 4.4, dt);
    hive.bayLiftRatio = damp(hive.bayLiftRatio, tgtBayLift, 4.2, dt);
    hive.standbyRotorSpeedRadS = damp(hive.standbyRotorSpeedRadS, tgtStandbyRpm, 5.0, dt);
    hive.uwbSyncPulse = 0.65 + 0.55 * Math.sin(t * (this.phase === 'cbf_evade' ? 8.2 : 3.8));

    // 6. Primary Non-Human Actor B: Rotating Phased-Array Anti-Jam UWB Radar Dish
    //    Continuously rotates & locks onto the 32-UAV swarm and orange RF Jammer Dome
    const radar = this.frame.antiJamRadar;
    let tgtJamLock = 0.22;
    let tgtRadarElev = 0.2;
    let tgtBeamOpacity = 0.62;
    let tgtAzimuthOsc = Math.sin(t * 1.15) * 0.42;

    if (this.phase === 'swarm_launch') {
      tgtJamLock = 0.18;
      tgtRadarElev = 0.24 + Math.sin(t * 0.9) * 0.06;
      tgtBeamOpacity = 0.66;
      tgtAzimuthOsc = -0.26 + Math.sin(t * 0.95) * 0.44;
    } else if (this.phase === 'lidar_sar_sweep') {
      tgtJamLock = 0.36;
      tgtRadarElev = 0.09 + Math.sin(t * 1.25) * 0.08;
      tgtBeamOpacity = 0.76;
      tgtAzimuthOsc = -0.18 + Math.sin(t * 1.35) * 0.64;
    } else if (this.phase === 'cbf_evade') {
      // Snap Phased-Array Anti-Jam UWB Dish dead-on toward the RF Jammer / CBF threat!
      tgtJamLock = 1.0;
      tgtRadarElev = 0.06 + Math.sin(t * 3.1) * 0.04;
      tgtBeamOpacity = 0.92;
      tgtAzimuthOsc = Math.sin(t * 2.6) * 0.14;
    } else {
      tgtJamLock = 0.25;
      tgtRadarElev = 0.18 + Math.sin(t * 0.8) * 0.05;
      tgtBeamOpacity = 0.7;
      tgtAzimuthOsc = -0.2 + Math.sin(t * 0.85) * 0.34;
    }

    radar.azimuthOffsetRad = damp(radar.azimuthOffsetRad, tgtAzimuthOsc, 4.8, dt);
    radar.elevationRad = damp(radar.elevationRad, tgtRadarElev, 4.8, dt);
    radar.jammerLockBlend = damp(radar.jammerLockBlend, tgtJamLock, 4.5, dt);
    radar.beamOpacity = damp(radar.beamOpacity, tgtBeamOpacity, 5.0, dt);
    radar.pulse = 0.55 + 0.45 * Math.sin(t * (this.phase === 'cbf_evade' ? 9.0 : 4.2));

    // 7. Secondary Non-Human Actor: Autonomous Tracked Alpine Relay Rover (UGV)
    //    Patrols the open right-front ridge perimeter arc [0.12..1.35 rad] clear of the Hive radar display
    const rover = this.frame.relayRover;
    const prevAngle = rover.patrolAngleRad;
    let tgtRoverAngle = 0.54;
    let tgtMastElev = 0.78;
    let tgtDesigYaw = -0.52;
    let tgtLaser = 0.84;

    if (this.phase === 'swarm_launch') {
      tgtRoverAngle = 0.52 + Math.sin(t * 0.45) * 0.24;
      tgtMastElev = 0.8 + Math.sin(t * 1.2) * 0.08;
      tgtDesigYaw = -0.48 + Math.sin(t * 0.9) * 0.24;
      tgtLaser = 0.86;
    } else if (this.phase === 'lidar_sar_sweep') {
      // Wide continuous ridge perimeter patrol synchronized with airborne LiDAR SAR sweeps
      tgtRoverAngle = 0.68 + Math.sin(t * 0.62) * 0.56;
      tgtMastElev = 0.92 + Math.sin(t * 1.55) * 0.14;
      tgtDesigYaw = -0.64 + Math.sin(t * 1.3) * 0.45;
      tgtLaser = 0.98;
    } else if (this.phase === 'cbf_evade') {
      // Hold braced high-gain EW relay posture near forward-east ridge crest
      tgtRoverAngle = 0.38 + Math.sin(t * 0.85) * 0.18;
      tgtMastElev = 1.05 + Math.sin(t * 2.4) * 0.06;
      tgtDesigYaw = -0.82 + Math.sin(t * 2.2) * 0.16;
      tgtLaser = 0.92;
    } else {
      // Target lock & RTB laser relay station near south-east overlook
      tgtRoverAngle = 0.74 + Math.sin(t * 0.38) * 0.22;
      tgtMastElev = 0.86 + Math.sin(t * 1.1) * 0.05;
      tgtDesigYaw = -0.36 + Math.sin(t * 0.8) * 0.15;
      tgtLaser = 0.95;
    }

    rover.patrolAngleRad = damp(prevAngle, tgtRoverAngle, 2.8, dt);
    const rx = Math.cos(rover.patrolAngleRad) * UGV_PATROL_RADIUS_M;
    const rz = Math.sin(rover.patrolAngleRad) * UGV_PATROL_RADIUS_M;
    rover.localXZ[0] = rx;
    rover.localXZ[1] = rz;

    const angVel = dt > 1e-5 ? (rover.patrolAngleRad - prevAngle) / dt : 0;
    rover.speedMs = damp(rover.speedMs, angVel * UGV_PATROL_RADIUS_M, 6.0, dt);
    const tangentX = -Math.sin(rover.patrolAngleRad);
    const tangentZ = Math.cos(rover.patrolAngleRad);
    const moveSign = rover.speedMs < -0.05 ? -1 : 1;
    rover.headingYawRad = Math.atan2(tangentX * moveSign, tangentZ * moveSign);

    rover.mastElevationRad = damp(rover.mastElevationRad, tgtMastElev, 4.8, dt);
    rover.designatorYawRad = damp(rover.designatorYawRad, tgtDesigYaw, 4.8, dt);
    rover.laserIntensity = damp(rover.laserIntensity, tgtLaser, 5.2, dt);
    rover.lidarSpinRad = (rover.lidarSpinRad + dt * 5.8) % (Math.PI * 2);

    return this.frame;
  }
}
