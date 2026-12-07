import * as THREE from 'three';
import type { MentalState } from '../engine/neuroDsp';
import type { NeuroLivingKinematics } from '../engines/neuroActivityDirector';
import type { DisposableRegistry } from './proceduralPbrFoundry';
import type { NeuroLightingMode } from './proceduralPmrem';

export interface LivingNeuroSharedMaterials {
  readonly porcelainMat: THREE.MeshStandardMaterial;
  readonly titaniumMat: THREE.MeshStandardMaterial;
  readonly goldMat: THREE.MeshStandardMaterial;
  readonly carbonMat: THREE.MeshStandardMaterial;
}

export interface BuiltLivingNeuroActors {
  readonly group: THREE.Group;
  setLightingMode(mode: NeuroLightingMode): void;
  setMentalState(mentalState: MentalState): void;
  update(kinematics: NeuroLivingKinematics, simTime: number, dt: number): void;
}

interface FingerRig {
  readonly mcp: THREE.Group;
  readonly pip: THREE.Group;
  readonly dip: THREE.Group;
  readonly tipLedMat: THREE.MeshStandardMaterial;
}

interface ThumbRig {
  readonly cmc: THREE.Group;
  readonly mcp: THREE.Group;
  readonly ip: THREE.Group;
  readonly tipLedMat: THREE.MeshStandardMaterial;
}

const FLOOR_Y = -1.16;

// 6-DOF Micro-Thread Surgical Insertion Robot base & link geometry constants
const ROBOT_BASE_X = -1.78;
const ROBOT_BASE_Z = 0.88;
const ROBOT_TURRET_LOCAL_Y = 1.44;
const ROBOT_SHOULDER_OFFSET_Y = 0.16;
const ROBOT_SHOULDER_WORLD_Y = FLOOR_Y + ROBOT_TURRET_LOCAL_Y + ROBOT_SHOULDER_OFFSET_Y;
const ROBOT_L1 = 1.12; // Upper stereotactic boom length
const ROBOT_L2 = 1.10; // Forearm cantilever length
const ROBOT_HEAD_DROP_Y = 0.35; // Wrist gimbal pivot to needle optical ring plane

function createTrackMat<T extends THREE.Material>(registry: DisposableRegistry, mat: T): T {
  return registry.track(mat);
}

function createTrackGeo<T extends THREE.BufferGeometry>(registry: DisposableRegistry, geo: T): T {
  return registry.track(geo);
}

/**
 * Wave 21C Context-Authentic Non-Human Interactive Neuro-BCI Robotics Actors:
 * 1. Articulated 6-DOF Micro-Thread Surgical Insertion Robot (`micro-thread-surgical-robot`):
 *    Neuralink R1-style cleanroom ceramic-white & titanium stereotactic sewing gantry with
 *    exact analytical 2-link IK, coaxial 4-lens optical microscope head, piezo linear Z-needle
 *    stage, and pulsing violet-cyan micron-precision optical guidance rings aligning over C3/C4.
 * 2. Illuminated Cortical Spike-Sorting & Kalman BCI Telemetry Console (`bci-telemetry-console`):
 *    Animated 12-channel spike-sorting raster (InstancedMesh) + live 2D Kalman velocity ring.
 * 3. Expressive Articulated Bionic Prosthetic Hand (`bionic-hand-prosthesis`):
 *    Sleek titanium-and-obsidian 5-finger multi-phalanx robotic hand on an instrumented haptic
 *    pedestal smoothly flexing/opening/grasping a glowing emerald calibration sphere surrounded
 *    by concentric closed-loop haptic force-feedback rings synced to decoded MI intent.
 * 4. Dynamic 3D Neural-Motor Bridge (`neural-motor-bridge`):
 *    30 instanced action-potential spike trains, Holographic Kalman Decoder Ring, Amber EMG
 *    artifact ring, and Emerald 12ms Closed-Loop Lock Crown + somatosensory return pulses.
 *
 * Strictly ZERO human figures, ZERO PointLights, ZERO per-frame allocations, 100% disposed.
 */
export function buildLivingNeuroActors(
  registry: DisposableRegistry,
  shared: LivingNeuroSharedMaterials,
): BuiltLivingNeuroActors {
  const root = new THREE.Group();
  root.name = 'living-neuro-world';

  // ---------------------------------------------------------------------------
  // Shared Robotics & Telemetry Materials (100% DisposableRegistry tracked; 0 PointLights)
  // ---------------------------------------------------------------------------
  const ceramicWhiteMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#f1f5fb',
      roughness: 0.24,
      metalness: 0.08,
    }),
  );
  const obsidianMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.28,
      metalness: 0.62,
    }),
  );
  const slateTrimMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.34,
      metalness: 0.72,
    }),
  );
  const contactShadowMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#64748b',
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
  );
  const cyanGlowMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: new THREE.Color('#0ea5e9'),
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.15,
    }),
  );
  const violetGlowMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#a78bfa',
      emissive: new THREE.Color('#7c3aed'),
      emissiveIntensity: 1.2,
      roughness: 0.18,
      metalness: 0.2,
    }),
  );
  const robotStatusMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#7c3aed',
      emissive: new THREE.Color('#7c3aed'),
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.2,
    }),
  );
  const opticalRingVioletMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#8b5cf6',
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    }),
  );
  const opticalRingCyanMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    }),
  );
  const opticalConeMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const goldGlowMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.55,
    }),
  );
  const amberArtifactMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 1.1,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: 0.82,
    }),
  );
  const emeraldLockMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: new THREE.Color('#10b981'),
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const hapticRingMatA = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.72,
      toneMapped: false,
    }),
  );
  const hapticRingMatB = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.56,
      toneMapped: false,
    }),
  );
  const hapticRingMatC = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.42,
      toneMapped: false,
    }),
  );
  const beamFiberMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: new THREE.Color('#0284c7'),
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
    }),
  );
  const consoleLinkMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#818cf8',
      emissive: new THREE.Color('#6366f1'),
      emissiveIntensity: 0.68,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.38,
    }),
  );
  const consoleScreenBgMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#0b1326',
      emissive: new THREE.Color('#0f1d38'),
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.2,
    }),
  );
  const sphereCoreMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: new THREE.Color('#10b981'),
      emissiveIntensity: 1.05,
      roughness: 0.14,
      metalness: 0.12,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const sphereHaloMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#6ee7b7',
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    }),
  );
  const opticalLensMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#0f172a',
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: 0.5,
      roughness: 0.1,
      metalness: 0.85,
    }),
  );

  // ===========================================================================
  // 1. ARTICULATED 6-DOF MICRO-THREAD SURGICAL INSERTION ROBOT (Neuralink R1 Style)
  // ===========================================================================
  const robotGroup = new THREE.Group();
  robotGroup.name = 'micro-thread-surgical-robot';
  robotGroup.position.set(ROBOT_BASE_X, FLOOR_Y, ROBOT_BASE_Z);
  root.add(robotGroup);

  const robotShadowGeo = createTrackGeo(registry, new THREE.CircleGeometry(0.46, 28));
  robotShadowGeo.rotateX(-Math.PI / 2);
  const robotShadow = new THREE.Mesh(robotShadowGeo, contactShadowMat);
  robotShadow.position.set(0, 0.005, 0);
  robotGroup.add(robotShadow);

  // Sculpted Cleanroom Stepped Porcelain & Titanium Pedestal Base (flush at local y = 0)
  const robotBaseProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.33, 0.032),
    new THREE.Vector2(0.295, 0.075),
    new THREE.Vector2(0.245, 0.11),
    new THREE.Vector2(0.225, 0.2),
    new THREE.Vector2(0.185, 0.25),
    new THREE.Vector2(0.01, 0.25),
  ];
  const robotBaseMesh = new THREE.Mesh(
    createTrackGeo(registry, new THREE.LatheGeometry(robotBaseProfile, 32)),
    ceramicWhiteMat,
  );
  robotBaseMesh.castShadow = true;
  robotBaseMesh.receiveShadow = true;
  robotGroup.add(robotBaseMesh);

  // Brushed-Titanium Floor Anchor Collar + 4 Radial Leveling Feet with Gold Bolts
  const anchorFootGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.075, 0.042, 0.15));
  const anchorBoltGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.016, 0.016, 0.052, 10));
  for (let i = 0; i < 4; i += 1) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const foot = new THREE.Mesh(anchorFootGeo, shared.titaniumMat);
    foot.position.set(Math.sin(ang) * 0.29, 0.022, Math.cos(ang) * 0.29);
    foot.rotation.y = ang;
    foot.castShadow = true;
    robotGroup.add(foot);

    const bolt = new THREE.Mesh(anchorBoltGeo, shared.goldMat);
    bolt.position.set(Math.sin(ang) * 0.33, 0.028, Math.cos(ang) * 0.33);
    robotGroup.add(bolt);
  }

  const robotBaseHalo = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.335, 0.01, 8, 36)),
    robotStatusMat,
  );
  robotBaseHalo.rotation.x = Math.PI / 2;
  robotBaseHalo.position.set(0, 0.056, 0);
  robotGroup.add(robotBaseHalo);

  // Cleanroom Ceramic-White Monolith Surgical Tower (smooth tapered lathe profile — zero intersection seams!)
  const towerProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.185, 0.24),
    new THREE.Vector2(0.178, 0.44),
    new THREE.Vector2(0.162, 0.86),
    new THREE.Vector2(0.146, 1.24),
    new THREE.Vector2(0.138, 1.38),
  ];
  const towerShell = new THREE.Mesh(
    createTrackGeo(registry, new THREE.LatheGeometry(towerProfile, 28)),
    ceramicWhiteMat,
  );
  towerShell.castShadow = true;
  towerShell.receiveShadow = true;
  robotGroup.add(towerShell);

  // Recessed Obsidian Mid-Band Collar & Twin Clean Brushed-Titanium External Linear Guideways
  const towerMidBand = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.167, 0.174, 0.22, 24)),
    obsidianMat,
  );
  towerMidBand.position.set(0, 0.72, 0);
  towerMidBand.castShadow = true;
  robotGroup.add(towerMidBand);

  const towerUpperBand = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.15, 0.156, 0.12, 24)),
    obsidianMat,
  );
  towerUpperBand.position.set(0, 1.26, 0);
  robotGroup.add(towerUpperBand);

  const guideRailGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.017, 0.017, 1.1, 12));
  const statusBarGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.018, 0.86, 0.018));
  for (const side of [-1, 1] as const) {
    const rail = new THREE.Mesh(guideRailGeo, shared.titaniumMat);
    rail.position.set(side * 0.186, 0.8, 0);
    rail.castShadow = true;
    robotGroup.add(rail);

    const statusBar = new THREE.Mesh(statusBarGeo, robotStatusMat);
    statusBar.position.set(side * 0.068, 0.82, 0.175);
    robotGroup.add(statusBar);

    const rearStatusBar = new THREE.Mesh(statusBarGeo, cyanGlowMat);
    rearStatusBar.position.set(side * 0.068, 0.82, -0.175);
    robotGroup.add(rearStatusBar);
  }

  // Sculpted Titanium Crown Collar & Slewing Bearing Seat (y = 1.38..1.44)
  const towerCrown = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.152, 0.142, 0.085, 24)),
    shared.titaniumMat,
  );
  towerCrown.position.set(0, 1.39, 0);
  towerCrown.castShadow = true;
  robotGroup.add(towerCrown);

  const slewBearingGold = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.156, 0.014, 10, 32)),
    shared.goldMat,
  );
  slewBearingGold.rotation.x = Math.PI / 2;
  slewBearingGold.position.set(0, ROBOT_TURRET_LOCAL_Y - 0.005, 0);
  robotGroup.add(slewBearingGold);

  // DOF 1: Rotary Azimuth Turret (local +Z always points straight at active motor gyrus)
  const robotTurretGroup = new THREE.Group();
  robotTurretGroup.name = 'surgical-robot-turret-dof1';
  robotTurretGroup.position.set(0, ROBOT_TURRET_LOCAL_Y, 0);
  robotGroup.add(robotTurretGroup);

  const turretDeck = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.148, 0.152, 0.075, 24)),
    ceramicWhiteMat,
  );
  turretDeck.position.set(0, 0.038, 0);
  turretDeck.castShadow = true;
  robotTurretGroup.add(turretDeck);

  // Twin Sculpted Titanium-Ceramic Shoulder Yoke Cheeks
  const yokeCheekGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.044, 0.21, 0.16));
  for (const side of [-1, 1] as const) {
    const cheek = new THREE.Mesh(yokeCheekGeo, shared.titaniumMat);
    cheek.position.set(side * 0.095, 0.125, 0);
    cheek.castShadow = true;
    robotTurretGroup.add(cheek);
  }

  // DOF 2: Shoulder Pitch Harmonic Drive Joint
  const robotShoulderGroup = new THREE.Group();
  robotShoulderGroup.name = 'surgical-robot-shoulder-dof2';
  robotShoulderGroup.position.set(0, ROBOT_SHOULDER_OFFSET_Y, 0);
  robotTurretGroup.add(robotShoulderGroup);

  const shoulderDrumGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.088, 0.088, 0.25, 20));
  shoulderDrumGeo.rotateZ(Math.PI / 2);
  const shoulderDrum = new THREE.Mesh(shoulderDrumGeo, obsidianMat);
  shoulderDrum.castShadow = true;
  robotShoulderGroup.add(shoulderDrum);

  const jointGoldRingGeo = createTrackGeo(registry, new THREE.TorusGeometry(0.076, 0.01, 8, 24));
  jointGoldRingGeo.rotateY(Math.PI / 2);
  const jointLedRingGeo = createTrackGeo(registry, new THREE.TorusGeometry(0.052, 0.0075, 8, 22));
  jointLedRingGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1] as const) {
    const gRing = new THREE.Mesh(jointGoldRingGeo, shared.goldMat);
    gRing.position.set(side * 0.128, 0, 0);
    robotShoulderGroup.add(gRing);

    const lRing = new THREE.Mesh(jointLedRingGeo, robotStatusMat);
    lRing.position.set(side * 0.132, 0, 0);
    robotShoulderGroup.add(lRing);
  }

  // Upper Precision Ceramic-Titanium Boom (spans local y = 0 .. ROBOT_L1)
  const upperBoomShroud = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.115, ROBOT_L1 - 0.14, 0.128)),
    ceramicWhiteMat,
  );
  upperBoomShroud.position.set(0, ROBOT_L1 * 0.5, 0);
  upperBoomShroud.castShadow = true;
  robotShoulderGroup.add(upperBoomShroud);

  const upperBoomSpine = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.052, ROBOT_L1 - 0.08, 0.146)),
    obsidianMat,
  );
  upperBoomSpine.position.set(0, ROBOT_L1 * 0.5, 0);
  robotShoulderGroup.add(upperBoomSpine);

  const upperStrutGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.015, 0.015, ROBOT_L1 - 0.1, 10));
  for (const side of [-1, 1] as const) {
    const strut = new THREE.Mesh(upperStrutGeo, shared.titaniumMat);
    strut.position.set(side * 0.072, ROBOT_L1 * 0.5, 0.028);
    strut.castShadow = true;
    robotShoulderGroup.add(strut);
  }

  const upperBeaconStrip = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.124, ROBOT_L1 * 0.62, 0.016)),
    cyanGlowMat,
  );
  upperBeaconStrip.position.set(0, ROBOT_L1 * 0.52, -0.058);
  robotShoulderGroup.add(upperBeaconStrip);

  // DOF 3: Elbow Harmonic Servo Actuator (mounted at tip of Upper Boom)
  const robotElbowGroup = new THREE.Group();
  robotElbowGroup.name = 'surgical-robot-elbow-dof3';
  robotElbowGroup.position.set(0, ROBOT_L1, 0);
  robotShoulderGroup.add(robotElbowGroup);

  const elbowDrumGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.074, 0.074, 0.21, 18));
  elbowDrumGeo.rotateZ(Math.PI / 2);
  const elbowDrum = new THREE.Mesh(elbowDrumGeo, obsidianMat);
  elbowDrum.castShadow = true;
  robotElbowGroup.add(elbowDrum);

  const elbowGoldRingGeo = createTrackGeo(registry, new THREE.TorusGeometry(0.064, 0.0085, 8, 22));
  elbowGoldRingGeo.rotateY(Math.PI / 2);
  const elbowLedRingGeo = createTrackGeo(registry, new THREE.TorusGeometry(0.042, 0.0065, 8, 20));
  elbowLedRingGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1] as const) {
    const egRing = new THREE.Mesh(elbowGoldRingGeo, shared.goldMat);
    egRing.position.set(side * 0.108, 0, 0);
    robotElbowGroup.add(egRing);

    const elRing = new THREE.Mesh(elbowLedRingGeo, cyanGlowMat);
    elRing.position.set(side * 0.112, 0, 0);
    robotElbowGroup.add(elRing);
  }

  // Sleek Counterweight Cap extending cleanly behind elbow joint
  const elbowCounterCap = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.056, 0.068, 0.14, 16)),
    ceramicWhiteMat,
  );
  elbowCounterCap.position.set(0, -0.06, -0.02);
  robotElbowGroup.add(elbowCounterCap);

  // Forearm Cantilever Boom (forged carbon twin rods + ceramic aerodynamic dorsal fairing)
  const forearmFairing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.088, ROBOT_L2 - 0.12, 0.092)),
    ceramicWhiteMat,
  );
  forearmFairing.position.set(0, ROBOT_L2 * 0.5, 0);
  forearmFairing.castShadow = true;
  robotElbowGroup.add(forearmFairing);

  const forearmRodGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.016, 0.014, ROBOT_L2 - 0.06, 10));
  for (const side of [-1, 1] as const) {
    const rod = new THREE.Mesh(forearmRodGeo, shared.carbonMat);
    rod.position.set(side * 0.052, ROBOT_L2 * 0.5, -0.022);
    rod.castShadow = true;
    robotElbowGroup.add(rod);
  }

  const forearmGlowRail = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.094, ROBOT_L2 * 0.64, 0.014)),
    robotStatusMat,
  );
  forearmGlowRail.position.set(0, ROBOT_L2 * 0.5, 0.044);
  robotElbowGroup.add(forearmGlowRail);

  // DOF 4 & 5: Self-Leveling Stereotactic Wrist Gimbal & Coaxial Optical Micro-Head
  const robotWristGroup = new THREE.Group();
  robotWristGroup.name = 'surgical-robot-wrist-dof45';
  robotWristGroup.position.set(0, ROBOT_L2, 0);
  robotElbowGroup.add(robotWristGroup);

  const wristJointDrumGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.052, 0.052, 0.145, 16));
  wristJointDrumGeo.rotateZ(Math.PI / 2);
  const wristJointDrum = new THREE.Mesh(wristJointDrumGeo, shared.titaniumMat);
  wristJointDrum.castShadow = true;
  robotWristGroup.add(wristJointDrum);

  const wristGoldTrim = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.056, 0.007, 8, 20)),
    shared.goldMat,
  );
  wristGoldTrim.rotation.x = Math.PI / 2;
  wristGoldTrim.position.set(0, -0.052, 0);
  robotWristGroup.add(wristGoldTrim);

  // Vertical Optical Stereomicroscope Turret (hangs straight -Y from wrist pivot)
  const opticalHeadGroup = new THREE.Group();
  opticalHeadGroup.position.set(0, -0.055, 0);
  robotWristGroup.add(opticalHeadGroup);

  const headUpperHousing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.072, 0.088, 0.115, 20)),
    ceramicWhiteMat,
  );
  headUpperHousing.position.set(0, -0.058, 0);
  headUpperHousing.castShadow = true;
  opticalHeadGroup.add(headUpperHousing);

  const headOpticRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.092, 0.076, 0.068, 22)),
    obsidianMat,
  );
  headOpticRing.position.set(0, -0.142, 0);
  headOpticRing.castShadow = true;
  opticalHeadGroup.add(headOpticRing);

  const headStatusHalo = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.088, 0.0075, 8, 28)),
    violetGlowMat,
  );
  headStatusHalo.rotation.x = Math.PI / 2;
  headStatusHalo.position.set(0, -0.112, 0);
  opticalHeadGroup.add(headStatusHalo);

  // 4 Coaxial Blood-Vessel-Avoidance Optical Micro-Cameras angled around central needle bore
  const microCamBarrelGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.015, 0.019, 0.056, 10));
  const microCamLensGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.013, 10, 8));
  for (let i = 0; i < 4; i += 1) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const camGroup = new THREE.Group();
    camGroup.position.set(Math.cos(ang) * 0.064, -0.172, Math.sin(ang) * 0.064);
    camGroup.rotation.z = -Math.cos(ang) * 0.34;
    camGroup.rotation.x = Math.sin(ang) * 0.34;
    const barrel = new THREE.Mesh(microCamBarrelGeo, shared.titaniumMat);
    const lens = new THREE.Mesh(microCamLensGeo, opticalLensMat);
    lens.position.set(0, -0.026, 0);
    camGroup.add(barrel, lens);
    opticalHeadGroup.add(camGroup);
  }

  // DOF 6: Piezo Linear Z-Stage + Tungsten-Gold Micro-Thread Sewing Needle
  const robotPiezoStage = new THREE.Group();
  robotPiezoStage.name = 'surgical-robot-piezo-dof6';
  robotPiezoStage.position.set(0, -0.175, 0);
  opticalHeadGroup.add(robotPiezoStage);

  const piezoCollar = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.032, 0.022, 0.072, 16)),
    shared.titaniumMat,
  );
  piezoCollar.position.set(0, -0.036, 0);
  robotPiezoStage.add(piezoCollar);

  const microNeedleShaft = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.0085, 0.0032, 0.165, 10)),
    shared.goldMat,
  );
  microNeedleShaft.position.set(0, -0.148, 0);
  robotPiezoStage.add(microNeedleShaft);

  const needleTipBeacon = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.012, 10, 8)),
    opticalRingCyanMat,
  );
  needleTipBeacon.position.set(0, -0.232, 0);
  robotPiezoStage.add(needleTipBeacon);

  // Pulsing Violet-Cyan Micron-Precision Optical Guidance Rings & Coaxial Laser Guide Cone
  const opticalGuidanceGroup = new THREE.Group();
  opticalGuidanceGroup.name = 'micron-optical-guidance-rings';
  opticalGuidanceGroup.position.set(0, -0.22, 0);
  opticalHeadGroup.add(opticalGuidanceGroup);

  const outerVioletRingGroup = new THREE.Group();
  const outerVioletRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.245, 0.012, 10, 40)),
    opticalRingVioletMat,
  );
  outerVioletRing.rotation.x = Math.PI / 2;
  outerVioletRingGroup.add(outerVioletRing);

  const reticleTickGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.015, 0.01, 0.058));
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2;
    const tick = new THREE.Mesh(reticleTickGeo, opticalRingVioletMat);
    tick.position.set(Math.sin(a) * 0.245, 0, Math.cos(a) * 0.245);
    tick.rotation.y = a;
    outerVioletRingGroup.add(tick);
  }
  opticalGuidanceGroup.add(outerVioletRingGroup);

  const innerCyanRingGroup = new THREE.Group();
  innerCyanRingGroup.position.set(0, -0.055, 0);
  const innerCyanRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.16, 0.0095, 8, 36)),
    opticalRingCyanMat,
  );
  innerCyanRing.rotation.x = Math.PI / 2;
  innerCyanRingGroup.add(innerCyanRing);

  const innerArcGeo = createTrackGeo(
    registry,
    new THREE.TorusGeometry(0.192, 0.007, 6, 18, Math.PI * 0.36),
  );
  innerArcGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 3; i += 1) {
    const arc = new THREE.Mesh(innerArcGeo, opticalRingCyanMat);
    arc.rotation.y = (i * Math.PI * 2) / 3;
    innerCyanRingGroup.add(arc);
  }
  opticalGuidanceGroup.add(innerCyanRingGroup);

  const micronFocusRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.072, 0.007, 8, 24)),
    opticalRingVioletMat,
  );
  micronFocusRing.rotation.x = Math.PI / 2;
  micronFocusRing.position.set(0, -0.105, 0);
  opticalGuidanceGroup.add(micronFocusRing);

  const opticalAlignmentCone = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.02, 0.185, 0.25, 24, 1, true)),
    opticalConeMat,
  );
  opticalAlignmentCone.position.set(0, -0.095, 0);
  opticalGuidanceGroup.add(opticalAlignmentCone);

  // ===========================================================================
  // 2. ILLUMINATED CORTICAL SPIKE-SORTING & KALMAN TELEMETRY CONSOLE
  // ===========================================================================
  const consoleGroup = new THREE.Group();
  consoleGroup.name = 'bci-telemetry-console';
  consoleGroup.position.set(-2.06, FLOOR_Y, 1.72);
  consoleGroup.rotation.y = 0.72;
  root.add(consoleGroup);

  const consoleShadowGeo = createTrackGeo(registry, new THREE.CircleGeometry(0.38, 24));
  consoleShadowGeo.rotateX(-Math.PI / 2);
  const consoleShadow = new THREE.Mesh(consoleShadowGeo, contactShadowMat);
  consoleShadow.position.set(0, 0.005, 0);
  consoleGroup.add(consoleShadow);

  const consoleBase = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.26, 0.32, 0.062, 24)),
    shared.porcelainMat,
  );
  consoleBase.position.set(0, 0.031, 0);
  consoleBase.receiveShadow = true;
  consoleBase.castShadow = true;
  consoleGroup.add(consoleBase);

  const consoleBaseRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.278, 0.01, 8, 32)),
    cyanGlowMat,
  );
  consoleBaseRing.rotation.x = Math.PI / 2;
  consoleBaseRing.position.set(0, 0.065, 0);
  consoleGroup.add(consoleBaseRing);

  const consoleSpine = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.14, 0.84, 0.12)),
    shared.titaniumMat,
  );
  consoleSpine.position.set(0, 0.46, -0.04);
  consoleSpine.rotation.x = 0.08;
  consoleSpine.castShadow = true;
  consoleGroup.add(consoleSpine);

  const consoleStripe = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.022, 0.66, 0.132)),
    cyanGlowMat,
  );
  consoleStripe.position.set(0, 0.46, -0.04);
  consoleStripe.rotation.x = 0.08;
  consoleGroup.add(consoleStripe);

  // Angled Tactile Calibration Touch-Deck
  const deckGroup = new THREE.Group();
  deckGroup.position.set(0, 0.88, 0.07);
  deckGroup.rotation.x = 0.36;
  consoleGroup.add(deckGroup);

  const deckBody = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.56, 0.045, 0.28)),
    shared.carbonMat,
  );
  deckBody.castShadow = true;
  deckGroup.add(deckBody);

  const deckPadGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.08, 0.012, 0.05));
  const deckPadMats = [cyanGlowMat, violetGlowMat, goldGlowMat, emeraldLockMat] as const;
  for (let i = 0; i < 4; i += 1) {
    const pad = new THREE.Mesh(deckPadGeo, deckPadMats[i]);
    pad.position.set(-0.165 + i * 0.11, 0.026, 0.045);
    deckGroup.add(pad);
  }

  // Illuminated Telemetry Display Screen (Spike-Sorting Raster + Kalman 2D Target Monitor)
  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(0, 1.15, -0.065);
  monitorGroup.rotation.x = -0.18;
  consoleGroup.add(monitorGroup);

  const monitorChassis = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.64, 0.39, 0.038)),
    shared.titaniumMat,
  );
  monitorChassis.castShadow = true;
  monitorGroup.add(monitorChassis);

  const monitorScreen = new THREE.Mesh(
    createTrackGeo(registry, new THREE.PlaneGeometry(0.58, 0.33)),
    consoleScreenBgMat,
  );
  monitorScreen.position.set(0, 0, 0.021);
  monitorGroup.add(monitorScreen);

  // 12-Channel Animated Spike-Sorting Waveform Bars (1 InstancedMesh = 1 draw call!)
  const RASTER_BAR_COUNT = 12;
  const rasterBarGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.016, 1.0, 0.006));
  const rasterBarMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
    }),
  );
  const rasterBars = new THREE.InstancedMesh(rasterBarGeo, rasterBarMat, RASTER_BAR_COUNT);
  rasterBars.position.set(-0.245, -0.01, 0.025);
  monitorGroup.add(rasterBars);

  // Mini Kalman 2D Velocity Ring + Animated Cursor Bead on right half of display
  const miniKalmanRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.088, 0.006, 8, 28)),
    cyanGlowMat,
  );
  miniKalmanRing.position.set(0.148, 0.0, 0.025);
  monitorGroup.add(miniKalmanRing);

  const miniKalmanCursor = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.016, 10, 8)),
    goldGlowMat,
  );
  miniKalmanCursor.position.set(0.148, 0.0, 0.03);
  monitorGroup.add(miniKalmanCursor);

  // Armored Floor Telemetry Fiber Bus connecting Spike-Sorting Console directly to 6-DOF Surgical Robot
  const robotConsoleBusCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.02, FLOOR_Y + 0.04, 1.5),
    new THREE.Vector3(-1.94, FLOOR_Y + 0.025, 1.24),
    new THREE.Vector3(ROBOT_BASE_X, FLOOR_Y + 0.04, ROBOT_BASE_Z + 0.24),
  ]);
  const robotConsoleBus = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TubeGeometry(robotConsoleBusCurve, 18, 0.022, 8, false)),
    obsidianMat,
  );
  robotConsoleBus.castShadow = true;
  root.add(robotConsoleBus);

  const robotConsoleBusGlow = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TubeGeometry(robotConsoleBusCurve, 18, 0.008, 6, false)),
    violetGlowMat,
  );
  robotConsoleBusGlow.position.y = 0.02;
  root.add(robotConsoleBusGlow);

  // ===========================================================================
  // 3. EXPRESSIVE ARTICULATED BIONIC PROSTHETIC HAND & CLOSED-LOOP HAPTIC SPHERE
  // ===========================================================================
  const bionicGroup = new THREE.Group();
  bionicGroup.name = 'bionic-hand-prosthesis';
  bionicGroup.position.set(1.86, FLOOR_Y, -1.22);
  // Orient 3/4 open toward BOTH Hero Camera (+X,+Z) & Cortex so all 5 fingers + emerald haptic orb shine!
  bionicGroup.rotation.y = 0.28;
  root.add(bionicGroup);

  const bionicShadowGeo = createTrackGeo(registry, new THREE.CircleGeometry(0.56, 28));
  bionicShadowGeo.rotateX(-Math.PI / 2);
  const bionicShadow = new THREE.Mesh(bionicShadowGeo, contactShadowMat);
  bionicShadow.position.set(0, 0.005, 0);
  bionicGroup.add(bionicShadow);

  // Instrumented Haptic Calibration Pedestal (Titanium + Porcelain + Obsidian Load-Cell Ribs)
  const bionicPedProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.43, 0.035),
    new THREE.Vector2(0.36, 0.095),
    new THREE.Vector2(0.24, 0.13),
    new THREE.Vector2(0.168, 0.2),
    new THREE.Vector2(0.142, 0.72),
    new THREE.Vector2(0.195, 0.78),
    new THREE.Vector2(0.18, 0.86),
    new THREE.Vector2(0.01, 0.86),
  ];
  const bionicPedestal = new THREE.Mesh(
    createTrackGeo(registry, new THREE.LatheGeometry(bionicPedProfile, 32)),
    shared.titaniumMat,
  );
  bionicPedestal.castShadow = true;
  bionicPedestal.receiveShadow = true;
  bionicGroup.add(bionicPedestal);

  const bionicBasePlinth = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.44, 0.48, 0.04, 32)),
    shared.porcelainMat,
  );
  bionicBasePlinth.position.set(0, 0.02, 0);
  bionicBasePlinth.receiveShadow = true;
  bionicGroup.add(bionicBasePlinth);

  // 4 Obsidian Carbon Load-Cell Stabilization Fins mounted cleanly proud on Instrumented Haptic Pedestal
  const pedFinGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.03, 0.44, 0.068));
  for (let i = 0; i < 4; i += 1) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const fin = new THREE.Mesh(pedFinGeo, obsidianMat);
    fin.position.set(Math.sin(ang) * 0.172, 0.46, Math.cos(ang) * 0.172);
    fin.rotation.y = ang;
    fin.castShadow = true;
    bionicGroup.add(fin);
  }

  const bionicStatusRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.37, 0.012, 8, 36)),
    cyanGlowMat,
  );
  bionicStatusRing.rotation.x = Math.PI / 2;
  bionicStatusRing.position.set(0, 0.098, 0);
  bionicGroup.add(bionicStatusRing);

  // Telescoping Obsidian-Titanium Haptic Wrist Actuator Column (elevates cleanly during Grasp)
  const wristLiftGroup = new THREE.Group();
  wristLiftGroup.position.set(0, 0.86, 0);
  bionicGroup.add(wristLiftGroup);

  const forearmCuff = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.118, 0.14, 0.24, 24)),
    obsidianMat,
  );
  forearmCuff.position.set(0, 0.08, 0);
  forearmCuff.castShadow = true;
  wristLiftGroup.add(forearmCuff);

  // Twin Titanium Tendon Actuator Struts flanking the Wrist Cuff
  const wristPistonGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.015, 0.015, 0.24, 10));
  for (const side of [-1, 1] as const) {
    const piston = new THREE.Mesh(wristPistonGeo, shared.titaniumMat);
    piston.position.set(side * 0.125, 0.105, 0.02);
    wristLiftGroup.add(piston);
  }

  const wristLockHalo = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.162, 0.014, 10, 32)),
    emeraldLockMat,
  );
  wristLockHalo.rotation.x = Math.PI / 2;
  wristLockHalo.position.set(0, 0.16, 0);
  wristLiftGroup.add(wristLockHalo);

  // 2-DOF Gimbal Wrist Pivot (pitch + yaw + MI laterality roll)
  const wristPivot = new THREE.Group();
  wristPivot.position.set(0, 0.21, 0);
  wristLiftGroup.add(wristPivot);

  const wristJointBall = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.088, 16, 14)),
    shared.goldMat,
  );
  wristPivot.add(wristJointBall);

  // Sleek Titanium-and-Obsidian Bionic Palm Chassis (hero-proportioned 1.26x scale)
  const palmGroup = new THREE.Group();
  palmGroup.position.set(0, 0.04, 0);
  palmGroup.scale.setScalar(1.26);
  wristPivot.add(palmGroup);

  const palmObsidianCore = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.285, 0.288, 0.084)),
    obsidianMat,
  );
  palmObsidianCore.position.set(0, 0.16, 0);
  palmObsidianCore.castShadow = true;
  palmGroup.add(palmObsidianCore);

  // Sculpted Brushed-Titanium Lateral & Dorsal Armor Plates over Obsidian Core
  const palmArmorPlate = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.242, 0.23, 0.098)),
    shared.titaniumMat,
  );
  palmArmorPlate.position.set(0, 0.162, -0.002);
  palmArmorPlate.castShadow = true;
  palmGroup.add(palmArmorPlate);

  const palmCarbonInlay = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.19, 0.175, 0.104)),
    shared.carbonMat,
  );
  palmCarbonInlay.position.set(0, 0.16, 0);
  palmGroup.add(palmCarbonInlay);

  // Glowing Emerald-Cyan Palm Haptic Telemetry Receiver Core
  const palmCoreRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.058, 0.009, 8, 24)),
    emeraldLockMat,
  );
  palmCoreRing.position.set(0, 0.165, 0.055);
  palmGroup.add(palmCoreRing);

  const palmCoreLens = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CircleGeometry(0.042, 18)),
    sphereCoreMat,
  );
  palmCoreLens.position.set(0, 0.165, 0.054);
  palmGroup.add(palmCoreLens);

  // 4 Articulated Titanium-and-Obsidian Multi-Phalanx Fingers (Index, Middle, Ring, Pinky)
  const knuckleDrumGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.023, 0.023, 0.052, 12));
  knuckleDrumGeo.rotateZ(Math.PI / 2);
  const jointPinGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.0155, 0.0155, 0.046, 10));
  jointPinGeo.rotateZ(Math.PI / 2);
  const tipLedGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.0175, 10, 8));

  const fingerSpecs: ReadonlyArray<{
    readonly x: number;
    readonly y: number;
    readonly splayZ: number;
    readonly seg1: number;
    readonly seg2: number;
    readonly seg3: number;
    readonly width: number;
  }> = [
    { x: -0.106, y: 0.312, splayZ: 0.115, seg1: 0.14, seg2: 0.1, seg3: 0.074, width: 0.042 },
    { x: -0.036, y: 0.324, splayZ: 0.035, seg1: 0.154, seg2: 0.11, seg3: 0.078, width: 0.044 },
    { x: 0.036, y: 0.318, splayZ: -0.04, seg1: 0.144, seg2: 0.104, seg3: 0.074, width: 0.042 },
    { x: 0.106, y: 0.298, splayZ: -0.12, seg1: 0.12, seg2: 0.088, seg3: 0.066, width: 0.038 },
  ];

  const fingers: FingerRig[] = [];
  for (const spec of fingerSpecs) {
    const mcp = new THREE.Group();
    mcp.position.set(spec.x, spec.y, 0.008);
    mcp.rotation.z = spec.splayZ;
    palmGroup.add(mcp);

    const kDrum = new THREE.Mesh(knuckleDrumGeo, shared.goldMat);
    mcp.add(kDrum);

    // Proximal phalanx: obsidian inner frame + brushed-titanium dorsal cap
    const p1Core = new THREE.Mesh(
      createTrackGeo(registry, new THREE.BoxGeometry(spec.width * 0.92, spec.seg1, 0.042)),
      obsidianMat,
    );
    p1Core.position.set(0, spec.seg1 * 0.5, 0);
    p1Core.castShadow = true;
    const p1Cap = new THREE.Mesh(
      createTrackGeo(registry, new THREE.BoxGeometry(spec.width * 1.04, spec.seg1 * 0.82, 0.022)),
      shared.titaniumMat,
    );
    p1Cap.position.set(0, spec.seg1 * 0.5, -0.015);
    mcp.add(p1Core, p1Cap);

    const pip = new THREE.Group();
    pip.position.set(0, spec.seg1, 0);
    mcp.add(pip);

    const pipPin = new THREE.Mesh(jointPinGeo, shared.goldMat);
    const p2Core = new THREE.Mesh(
      createTrackGeo(registry, new THREE.BoxGeometry(spec.width * 0.86, spec.seg2, 0.038)),
      obsidianMat,
    );
    p2Core.position.set(0, spec.seg2 * 0.5, 0);
    p2Core.castShadow = true;
    const p2Cap = new THREE.Mesh(
      createTrackGeo(registry, new THREE.BoxGeometry(spec.width * 0.94, spec.seg2 * 0.78, 0.018)),
      slateTrimMat,
    );
    p2Cap.position.set(0, spec.seg2 * 0.5, -0.013);
    pip.add(pipPin, p2Core, p2Cap);

    const dip = new THREE.Group();
    dip.position.set(0, spec.seg2, 0);
    pip.add(dip);

    const dipPin = new THREE.Mesh(jointPinGeo, shared.goldMat);
    const p3Mesh = new THREE.Mesh(
      createTrackGeo(registry, new THREE.BoxGeometry(spec.width * 0.8, spec.seg3, 0.034)),
      shared.titaniumMat,
    );
    p3Mesh.position.set(0, spec.seg3 * 0.5, 0);
    p3Mesh.castShadow = true;

    const tipLedMat = createTrackMat(
      registry,
      new THREE.MeshStandardMaterial({
        color: '#34d399',
        emissive: new THREE.Color('#10b981'),
        emissiveIntensity: 0.95,
        roughness: 0.18,
        metalness: 0.12,
      }),
    );
    const tipLed = new THREE.Mesh(tipLedGeo, tipLedMat);
    tipLed.position.set(0, spec.seg3 + 0.004, 0.008);
    dip.add(dipPin, p3Mesh, tipLed);

    fingers.push({ mcp, pip, dip, tipLedMat });
  }

  // Opposable Articulated Titanium-Obsidian Bionic Thumb (CMC + MCP + IP + tactile LED)
  const thumbCmc = new THREE.Group();
  thumbCmc.position.set(-0.158, 0.125, 0.032);
  palmGroup.add(thumbCmc);

  const thumbSaddle = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.033, 12, 10)),
    shared.goldMat,
  );
  const thumbMeta = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.048, 0.116, 0.046)),
    obsidianMat,
  );
  thumbMeta.position.set(0, 0.058, 0);
  thumbMeta.castShadow = true;
  const thumbMetaCap = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.052, 0.092, 0.022)),
    shared.titaniumMat,
  );
  thumbMetaCap.position.set(0, 0.058, -0.015);
  thumbCmc.add(thumbSaddle, thumbMeta, thumbMetaCap);

  const thumbMcp = new THREE.Group();
  thumbMcp.position.set(0, 0.116, 0);
  thumbCmc.add(thumbMcp);

  const thumbMcpPin = new THREE.Mesh(jointPinGeo, shared.goldMat);
  const thumbProx = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.044, 0.096, 0.04)),
    obsidianMat,
  );
  thumbProx.position.set(0, 0.048, 0);
  thumbMcp.add(thumbMcpPin, thumbProx);

  const thumbIp = new THREE.Group();
  thumbIp.position.set(0, 0.096, 0);
  thumbMcp.add(thumbIp);

  const thumbDistal = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.038, 0.074, 0.036)),
    shared.titaniumMat,
  );
  thumbDistal.position.set(0, 0.037, 0);
  const thumbTipLedMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: new THREE.Color('#10b981'),
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.12,
    }),
  );
  const thumbTipLed = new THREE.Mesh(tipLedGeo, thumbTipLedMat);
  thumbTipLed.position.set(0, 0.078, 0.008);
  thumbIp.add(thumbDistal, thumbTipLed);

  const thumbRig: ThumbRig = {
    cmc: thumbCmc,
    mcp: thumbMcp,
    ip: thumbIp,
    tipLedMat: thumbTipLedMat,
  };

  // Glowing Emerald Closed-Loop Haptic Calibration Sphere + 3 Pulsing Haptic Feedback Rings
  const calibrationSphereGroup = new THREE.Group();
  calibrationSphereGroup.name = 'haptic-calibration-sphere';
  calibrationSphereGroup.position.set(0.0, 0.275, 0.175);
  palmGroup.add(calibrationSphereGroup);

  const calibrationSphereCore = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.094, 22, 18)),
    sphereCoreMat,
  );
  const calibrationRingA = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.12, 0.0065, 8, 28)),
    sphereHaloMat,
  );
  const calibrationRingB = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.12, 0.0055, 8, 28)),
    cyanGlowMat,
  );
  calibrationRingB.rotation.x = Math.PI / 2;
  calibrationSphereGroup.add(calibrationSphereCore, calibrationRingA, calibrationRingB);

  const hapticFeedbackRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [
    {
      mesh: new THREE.Mesh(
        createTrackGeo(registry, new THREE.TorusGeometry(0.145, 0.0085, 8, 32)),
        hapticRingMatA,
      ),
      mat: hapticRingMatA,
      phase: 0.0,
    },
    {
      mesh: new THREE.Mesh(
        createTrackGeo(registry, new THREE.TorusGeometry(0.145, 0.0075, 8, 32)),
        hapticRingMatB,
      ),
      mat: hapticRingMatB,
      phase: 0.33,
    },
    {
      mesh: new THREE.Mesh(
        createTrackGeo(registry, new THREE.TorusGeometry(0.145, 0.0068, 8, 32)),
        hapticRingMatC,
      ),
      mat: hapticRingMatC,
      phase: 0.66,
    },
  ];
  for (const hr of hapticFeedbackRings) {
    calibrationSphereGroup.add(hr.mesh);
  }

  // ===========================================================================
  // 4. DYNAMIC 3D NEURAL-MOTOR BRIDGE, KALMAN RING, EMG RING & 12ms LOCK CROWN
  // ===========================================================================
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'neural-motor-bridge';
  root.add(bridgeGroup);

  const kalmanCenter = new THREE.Vector3(1.16, 0.56, -0.62);

  // Curved Neural-Motor Efferent Waveguides (Motor Cortex C4 -> Kalman Ring -> Bionic Hand)
  const mainMotorCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.62, 0.94, 0.06),
    new THREE.Vector3(0.92, 0.82, -0.28),
    kalmanCenter.clone(),
    new THREE.Vector3(1.52, 0.22, -0.94),
    new THREE.Vector3(1.78, -0.06, -1.16),
  ]);
  const auxMotorCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.56, 0.86, -0.08),
    new THREE.Vector3(0.88, 0.72, -0.38),
    new THREE.Vector3(1.18, 0.52, -0.66),
    new THREE.Vector3(1.56, 0.16, -0.98),
    new THREE.Vector3(1.82, -0.08, -1.2),
  ]);
  // Diagnostic Optical-Spike Telemetry Conduit (Left Motor Cortex C3 -> Spike-Sorting Console)
  const consoleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.62, 0.94, 0.06),
    new THREE.Vector3(-1.14, 0.64, 0.66),
    new THREE.Vector3(-1.66, 0.28, 1.24),
    new THREE.Vector3(-1.98, -0.02, 1.62),
  ]);

  const mainBeamMesh = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TubeGeometry(mainMotorCurve, 32, 0.014, 8, false)),
    beamFiberMat,
  );
  const auxBeamMesh = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TubeGeometry(auxMotorCurve, 28, 0.0085, 6, false)),
    beamFiberMat,
  );
  const consoleBeamMesh = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TubeGeometry(consoleCurve, 26, 0.01, 6, false)),
    consoleLinkMat,
  );
  bridgeGroup.add(mainBeamMesh, auxBeamMesh, consoleBeamMesh);

  // Holographic Kalman Decoder Ring + Amber EMG Artifact Ring + Emerald 12ms Lock Crown
  const decoderAssembly = new THREE.Group();
  decoderAssembly.position.copy(kalmanCenter);
  const bridgeTangent = mainMotorCurve.getTangent(0.5).normalize();
  decoderAssembly.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), bridgeTangent);
  bridgeGroup.add(decoderAssembly);

  const kalmanOuterGroup = new THREE.Group();
  const kalmanOuterRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.28, 0.013, 10, 36)),
    cyanGlowMat,
  );
  kalmanOuterGroup.add(kalmanOuterRing);
  const kalmanTickGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.012, 0.042, 0.012));
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const tick = new THREE.Mesh(kalmanTickGeo, cyanGlowMat);
    tick.position.set(Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0);
    tick.rotation.z = a + Math.PI / 2;
    kalmanOuterGroup.add(tick);
  }
  decoderAssembly.add(kalmanOuterGroup);

  const kalmanInnerGroup = new THREE.Group();
  const kalmanInnerRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.205, 0.009, 8, 30)),
    goldGlowMat,
  );
  kalmanInnerGroup.add(kalmanInnerRing);
  const vernierArcGeo = createTrackGeo(
    registry,
    new THREE.TorusGeometry(0.235, 0.007, 6, 16, Math.PI * 0.42),
  );
  for (let i = 0; i < 3; i += 1) {
    const arc = new THREE.Mesh(vernierArcGeo, goldGlowMat);
    arc.rotation.z = (i * Math.PI * 2) / 3;
    kalmanInnerGroup.add(arc);
  }
  decoderAssembly.add(kalmanInnerGroup);

  const emgArtifactGroup = new THREE.Group();
  const emgRingA = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.36, 0.0095, 8, 28, Math.PI * 0.85)),
    amberArtifactMat,
  );
  const emgRingB = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.36, 0.0095, 8, 28, Math.PI * 0.85)),
    amberArtifactMat,
  );
  emgRingB.rotation.z = Math.PI;
  const emgSpikeGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.014, 0.056, 0.012));
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const sp = new THREE.Mesh(emgSpikeGeo, amberArtifactMat);
    sp.position.set(Math.cos(ang) * 0.36, Math.sin(ang) * 0.36, 0);
    sp.rotation.z = ang + Math.PI / 2;
    emgArtifactGroup.add(sp);
  }
  emgArtifactGroup.add(emgRingA, emgRingB);
  decoderAssembly.add(emgArtifactGroup);

  const lockCrownGroup = new THREE.Group();
  const lockArcGeo = createTrackGeo(
    registry,
    new THREE.TorusGeometry(0.325, 0.014, 10, 20, Math.PI * 0.52),
  );
  const lockBracketGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.022, 0.068, 0.024));
  const lockSegments: THREE.Group[] = [];
  for (let i = 0; i < 3; i += 1) {
    const seg = new THREE.Group();
    const ang = (i * Math.PI * 2) / 3;
    const arc = new THREE.Mesh(lockArcGeo, emeraldLockMat);
    arc.rotation.z = ang - Math.PI * 0.26;
    const br = new THREE.Mesh(lockBracketGeo, emeraldLockMat);
    br.position.set(Math.cos(ang) * 0.335, Math.sin(ang) * 0.335, 0);
    br.rotation.z = ang + Math.PI / 2;
    seg.add(arc, br);
    lockCrownGroup.add(seg);
    lockSegments.push(seg);
  }
  decoderAssembly.add(lockCrownGroup);

  // Glowing Cyan-Gold Action-Potential Spike Trains + Emerald Closed-Loop Return Pulses
  const SPIKE_COUNT = 30;
  const spikeGeo = createTrackGeo(registry, new THREE.CapsuleGeometry(0.018, 0.075, 5, 10));
  const spikeMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
    }),
  );
  const spikeInstanced = new THREE.InstancedMesh(spikeGeo, spikeMat, SPIKE_COUNT);
  bridgeGroup.add(spikeInstanced);

  // Pre-allocated scratch objects (STRICTLY zero per-frame allocations!)
  const scratchPos = new THREE.Vector3();
  const scratchTan = new THREE.Vector3();
  const scratchUp = new THREE.Vector3(0, 1, 0);
  const scratchQuat = new THREE.Quaternion();
  const scratchScale = new THREE.Vector3(1, 1, 1);
  const scratchMat4 = new THREE.Matrix4();
  const scratchColor = new THREE.Color();

  const colCyan = new THREE.Color('#22d3ee');
  const colGold = new THREE.Color('#fbbf24');
  const colViolet = new THREE.Color('#8b5cf6');
  const colEmerald = new THREE.Color('#10b981');
  const colEmeraldBright = new THREE.Color('#34d399');
  const colTipIdle = new THREE.Color('#0ea5e9');
  const colTipGrasp = new THREE.Color('#10b981');

  let darkFieldBoost = 1.0;
  let kalmanSpinAccum = 0;
  let currentMentalState: MentalState = 'left_hand';
  let smoothedTargetX = -0.34;
  let smoothedTargetY = 1.06;
  let smoothedTargetZ = 0.04;
  let smoothedHandRoll = 0.08;

  const setLightingMode = (mode: NeuroLightingMode): void => {
    const isDark = mode === 'darkfield';
    darkFieldBoost = isDark ? 1.38 : 1.0;
    ceramicWhiteMat.color.set(isDark ? '#cbd5e1' : '#f1f5fb');
    obsidianMat.color.set(isDark ? '#0f172a' : '#111827');
    contactShadowMat.opacity = isDark ? 0.34 : 0.18;
    consoleScreenBgMat.emissiveIntensity = isDark ? 0.9 : 0.55;
    beamFiberMat.opacity = isDark ? 0.58 : 0.4;
    consoleLinkMat.opacity = isDark ? 0.5 : 0.36;
  };

  const setMentalState = (mentalState: MentalState): void => {
    currentMentalState = mentalState;
  };

  const update = (kin: NeuroLivingKinematics, simTime: number, dt: number): void => {
    // -------------------------------------------------------------------------
    // 1. 6-DOF Micro-Thread Surgical Insertion Robot — Exact Analytical 2-Link IK
    // -------------------------------------------------------------------------
    let baseTargetX = -0.34;
    let baseTargetY = 1.08;
    let baseTargetZ = 0.04;
    let targetHandRoll = 0.08;

    if (currentMentalState === 'right_hand') {
      // Contralateral Left Motor Cortex C3 engagement
      baseTargetX = -0.56;
      baseTargetY = 1.02;
      baseTargetZ = 0.05;
      targetHandRoll = -0.14;
    } else if (currentMentalState === 'left_hand') {
      // Superior C3-C4 motor strip tracking toward Right Motor Cortex C4
      baseTargetX = -0.18;
      baseTargetY = 1.1;
      baseTargetZ = 0.04;
      targetHandRoll = 0.12;
    } else if (currentMentalState === 'p300_target') {
      baseTargetX = -0.3;
      baseTargetY = 1.08;
      baseTargetZ = -0.26;
      targetHandRoll = 0.02;
    } else if (currentMentalState === 'focus_gamma') {
      baseTargetX = -0.32;
      baseTargetY = 1.04;
      baseTargetZ = 0.34;
      targetHandRoll = -0.04;
    } else {
      // Resting alpha gentle observation standby
      baseTargetX = -0.52;
      baseTargetY = 1.08;
      baseTargetZ = -0.12;
      targetHandRoll = 0.0;
    }

    // Layer live stereotactic sweep & insertion standoff from NeuroActivityDirector
    const sweepOffsetX = kin.robotSweepAzimuth * 0.14;
    const sweepOffsetZ = Math.sin(simTime * 1.25) * 0.055 * kin.robotOpticalRingPulse;
    const standoffLiftY = (1.0 - kin.robotInsertionDepth) * 0.24;

    const goalX = baseTargetX + sweepOffsetX;
    const goalY = baseTargetY + standoffLiftY;
    const goalZ = baseTargetZ + sweepOffsetZ;

    const ikAlpha = dt > 0 ? 1 - Math.exp(-7.5 * dt) : 1.0;
    smoothedTargetX += (goalX - smoothedTargetX) * ikAlpha;
    smoothedTargetY += (goalY - smoothedTargetY) * ikAlpha;
    smoothedTargetZ += (goalZ - smoothedTargetZ) * ikAlpha;
    smoothedHandRoll += (targetHandRoll - smoothedHandRoll) * ikAlpha;

    // DOF 1: Base Turret Azimuth Yaw aiming +Z straight at target motor cortex gyrus
    const dx = smoothedTargetX - ROBOT_BASE_X;
    const dz = smoothedTargetZ - ROBOT_BASE_Z;
    const turretYaw = Math.atan2(dx, dz);
    robotTurretGroup.rotation.y = turretYaw;

    // DOF 2 & DOF 3: Exact Analytical Elbow-Up 2-Link Planar IK in turret (r, h) plane
    const rawR = Math.hypot(dx, dz);
    const r = Math.max(0.55, rawR - (1.0 - kin.robotInsertionDepth) * 0.12);
    const wristWorldY = smoothedTargetY + ROBOT_HEAD_DROP_Y;
    const h = wristWorldY - ROBOT_SHOULDER_WORLD_Y;

    const maxReach = ROBOT_L1 + ROBOT_L2 - 0.06;
    const minReach = Math.abs(ROBOT_L1 - ROBOT_L2) + 0.15;
    const rawDist = Math.hypot(r, h);
    const d = Math.min(maxReach, Math.max(minReach, rawDist));

    const phi = Math.atan2(r, h);
    const cosBeta = Math.max(
      -1,
      Math.min(1, (ROBOT_L1 * ROBOT_L1 + d * d - ROBOT_L2 * ROBOT_L2) / (2 * ROBOT_L1 * d)),
    );
    const beta = Math.acos(cosBeta);
    const theta1 = phi - beta; // Elbow-up surgical gantry arch!

    const cosGamma = Math.max(
      -1,
      Math.min(1, (ROBOT_L1 * ROBOT_L1 + ROBOT_L2 * ROBOT_L2 - d * d) / (2 * ROBOT_L1 * ROBOT_L2)),
    );
    const theta2 = Math.PI - Math.acos(cosGamma);

    robotShoulderGroup.rotation.x = theta1;
    robotElbowGroup.rotation.x = theta2;

    // DOF 4 & 5: Compensate wrist pitch so optical microscope & piezo needle stay perfectly vertical!
    robotWristGroup.rotation.x = -(theta1 + theta2);
    opticalHeadGroup.rotation.y = simTime * (0.45 + kin.robotOpticalRingPulse * 0.65);

    // DOF 6: Piezo Linear Z-Needle Micro-Sewing Oscillation
    const piezoOsc = Math.sin(simTime * kin.robotPiezoFeedHz * 0.55) * 0.016 * kin.robotInsertionDepth;
    robotPiezoStage.position.y = -0.155 - kin.robotInsertionDepth * 0.052 + piezoOsc;

    // Pulsing Violet-Cyan Micron-Precision Optical Guidance Rings & Coaxial Alignment Cone
    const ringPulse = kin.robotOpticalRingPulse;
    const strobe = kin.opticalPulseEnvelope;
    outerVioletRingGroup.rotation.y = simTime * (0.9 + ringPulse * 1.4);
    innerCyanRingGroup.rotation.y = -simTime * (1.45 + ringPulse * 1.8);

    const outerScale = 0.88 + ringPulse * 0.24 + strobe * 0.12 + 0.05 * Math.sin(simTime * 4.2);
    const innerScale = 0.82 + ringPulse * 0.22 + 0.06 * Math.cos(simTime * 5.1);
    const focusScale = 0.78 + strobe * 0.36 + 0.08 * Math.sin(simTime * 6.8);
    outerVioletRingGroup.scale.setScalar(outerScale);
    innerCyanRingGroup.scale.setScalar(innerScale);
    micronFocusRing.scale.setScalar(focusScale);

    opticalRingVioletMat.opacity = Math.min(0.96, 0.24 + ringPulse * 0.68 + strobe * 0.12);
    opticalRingCyanMat.opacity = Math.min(0.98, 0.28 + ringPulse * 0.66 + strobe * 0.12);
    opticalConeMat.opacity = Math.min(0.32, (0.04 + ringPulse * 0.17 + strobe * 0.06) * darkFieldBoost);
    opticalAlignmentCone.scale.set(0.84 + ringPulse * 0.24, 0.85 + kin.robotInsertionDepth * 0.25, 0.84 + ringPulse * 0.24);

    // Shift robot chassis telemetry beacons smoothly from Violet-Cyan (insertion/decode) to Emerald (12ms closed-loop)
    scratchColor.copy(colViolet).lerp(colEmerald, kin.closedLoopLockLevel * 0.88);
    robotStatusMat.color.copy(scratchColor);
    robotStatusMat.emissive.copy(scratchColor);
    robotStatusMat.emissiveIntensity = (0.78 + ringPulse * 0.65 + strobe * 0.4) * darkFieldBoost;
    violetGlowMat.emissiveIntensity = (0.75 + ringPulse * 0.8 + strobe * 0.35) * darkFieldBoost;

    // -------------------------------------------------------------------------
    // 2. Telemetry Console: animated 12-ch spike-sorting raster & Kalman 2D cursor
    // -------------------------------------------------------------------------
    const firingFactor = kin.decodedFiringHz / 95.0;
    for (let i = 0; i < RASTER_BAR_COUNT; i += 1) {
      const wave =
        0.25 +
        0.75 *
          Math.abs(
            Math.sin(simTime * (2.4 + firingFactor * 3.8) + i * 0.85) *
              Math.cos(simTime * 1.3 + i * 0.42),
          );
      const barH = 0.03 + wave * (0.14 + kin.spikeBurstDensity * 0.09);
      scratchPos.set(i * 0.023, -0.1 + barH * 0.5, 0);
      scratchQuat.identity();
      scratchScale.set(1, barH, 1);
      scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
      rasterBars.setMatrixAt(i, scratchMat4);

      if (i % 3 === 0) {
        scratchColor.copy(colCyan).lerp(colEmerald, kin.closedLoopLockLevel * 0.65);
      } else if (i % 3 === 1) {
        scratchColor.copy(colGold);
      } else {
        scratchColor.copy(colViolet).lerp(colCyan, kin.kalmanFocusGain * 0.5);
      }
      rasterBars.setColorAt(i, scratchColor);
    }
    rasterBars.instanceMatrix.needsUpdate = true;
    if (rasterBars.instanceColor) rasterBars.instanceColor.needsUpdate = true;

    const cursorOrbitR = 0.068 * (1.0 - kin.kalmanFocusGain * 0.55);
    miniKalmanCursor.position.set(
      0.148 + Math.cos(simTime * 2.2) * cursorOrbitR,
      Math.sin(simTime * 2.2) * cursorOrbitR,
      0.032,
    );

    // -------------------------------------------------------------------------
    // 3. Expressive Articulated Bionic Prosthetic Hand & Closed-Loop Haptic Sphere
    // -------------------------------------------------------------------------
    wristLiftGroup.position.y = 0.86 + kin.sphereLiftOffset * 0.72 + kin.servoHarmonicCycle * 0.008;
    wristPivot.rotation.x = kin.wristPitchRad;
    wristPivot.rotation.y = kin.wristYawRad;
    wristPivot.rotation.z = smoothedHandRoll;

    // Mental-state grasp nuance modifiers (all bounded in [0.05, 0.98])
    const isRest = currentMentalState === 'rest';
    const isP300 = currentMentalState === 'p300_target';
    const isFocus = currentMentalState === 'focus_gamma';

    // 4 Fingers (index=1, middle=2, ring=3, pinky=4 in kin.fingerCurls)
    for (let i = 0; i < fingers.length; i += 1) {
      const f = fingers[i];
      let curl = kin.fingerCurls[i + 1];
      if (isRest) {
        curl *= 0.65;
      } else if (isP300) {
        // Precision index tactile calibration pose
        curl = i === 0 ? Math.max(0.12, curl * 0.45) : Math.min(0.96, curl * 1.08);
      } else if (isFocus) {
        // Precision tripod grip (index + middle engaged, ring + pinky tucked)
        curl = i <= 1 ? Math.min(0.96, curl * 1.04) : Math.min(0.98, curl * 1.12);
      }

      f.mcp.rotation.x = 0.14 + curl * 1.06;
      f.pip.rotation.x = 0.12 + curl * 0.98;
      f.dip.rotation.x = 0.08 + curl * 0.68;

      scratchColor.copy(colTipIdle).lerp(colTipGrasp, kin.tactileContactLevel);
      f.tipLedMat.color.copy(scratchColor);
      f.tipLedMat.emissive.copy(scratchColor);
      f.tipLedMat.emissiveIntensity = (0.78 + kin.tactileContactLevel * 1.3) * darkFieldBoost;
    }

    // Opposable Bionic Thumb (index 0 in kin.fingerCurls)
    const thumbCurl = isRest ? kin.fingerCurls[0] * 0.65 : kin.fingerCurls[0];
    const thumbOpp = isRest ? kin.thumbOpposition * 0.7 : kin.thumbOpposition;
    thumbRig.cmc.rotation.z = 0.64 - thumbOpp * 0.54;
    thumbRig.cmc.rotation.y = 0.42 + thumbOpp * 0.88;
    thumbRig.cmc.rotation.x = 0.18 + thumbCurl * 0.48;
    thumbRig.mcp.rotation.x = 0.12 + thumbCurl * 0.72;
    thumbRig.ip.rotation.x = 0.08 + thumbCurl * 0.64;

    scratchColor.copy(colTipIdle).lerp(colTipGrasp, kin.tactileContactLevel);
    thumbRig.tipLedMat.color.copy(scratchColor);
    thumbRig.tipLedMat.emissive.copy(scratchColor);
    thumbRig.tipLedMat.emissiveIntensity = (0.78 + kin.tactileContactLevel * 1.3) * darkFieldBoost;

    // Glowing Emerald Calibration Sphere + Concentric Closed-Loop Haptic Feedback Rings
    const floatBob = (1.0 - kin.tactileContactLevel * 0.75) * 0.016 * Math.sin(simTime * 2.8);
    calibrationSphereGroup.position.set(
      0.0,
      0.275 + kin.sphereLiftOffset * 0.25 + floatBob,
      0.172 - kin.tactileContactLevel * 0.022,
    );
    const sScale = 0.96 + kin.sphereGlowIntensity * 0.11;
    calibrationSphereCore.scale.setScalar(sScale);
    calibrationRingA.rotation.y = simTime * (0.9 + kin.kalmanFocusGain * 1.4);
    calibrationRingA.rotation.x = simTime * 0.55;
    calibrationRingB.rotation.z = -simTime * (1.1 + kin.closedLoopLockLevel * 1.2);

    sphereCoreMat.color.copy(colCyan).lerp(colEmeraldBright, 0.45 + kin.tactileContactLevel * 0.55);
    sphereCoreMat.emissive.copy(colTipIdle).lerp(colEmerald, 0.35 + kin.tactileContactLevel * 0.65);
    sphereCoreMat.emissiveIntensity = (0.62 + kin.sphereGlowIntensity * 1.38) * darkFieldBoost;
    sphereHaloMat.opacity = 0.38 + kin.sphereGlowIntensity * 0.6;
    calibrationRingA.scale.setScalar(1.0 + kin.tactileContactLevel * 0.2);
    calibrationRingB.scale.setScalar(1.0 + kin.tactileContactLevel * 0.15);

    // Expanding concentric Haptic Feedback Rings radiating smoothly from the emerald orb!
    const hapticStrength = kin.hapticRingExpansion;
    for (let i = 0; i < hapticFeedbackRings.length; i += 1) {
      const hr = hapticFeedbackRings[i];
      const waveU = (simTime * (0.55 + hapticStrength * 0.75) + hr.phase) % 1.0;
      const ringScale = 0.88 + waveU * (0.62 + hapticStrength * 0.72);
      hr.mesh.scale.setScalar(ringScale);
      hr.mesh.rotation.x = Math.PI * 0.32 + i * 0.48 + simTime * 0.35;
      hr.mesh.rotation.y = i * 0.75 - simTime * 0.42;
      hr.mat.opacity = Math.max(0.0, (1.0 - waveU) * (0.14 + hapticStrength * 0.78));
      hr.mesh.visible = hapticStrength > 0.06;
    }

    // -------------------------------------------------------------------------
    // 4. Holographic Kalman Decoder Ring, Amber EMG Artifact Ring & Emerald 12ms Lock Crown
    // -------------------------------------------------------------------------
    kalmanSpinAccum += dt * kin.kalmanRingSpinSpeed;
    kalmanOuterGroup.rotation.z = kalmanSpinAccum * 0.95;
    kalmanInnerGroup.rotation.z = -kalmanSpinAccum * 1.55;
    kalmanInnerGroup.scale.setScalar(0.92 + kin.kalmanFocusGain * 0.14);

    cyanGlowMat.emissiveIntensity = (0.78 + kin.kalmanFocusGain * 0.85) * darkFieldBoost;
    goldGlowMat.emissiveIntensity = (0.65 + kin.kalmanFocusGain * 0.85) * darkFieldBoost;

    const emg = kin.emgArtifactLevel;
    emgArtifactGroup.visible = emg > 0.05;
    if (emgArtifactGroup.visible) {
      const jitterX = Math.sin(simTime * 19.0) * 0.12 * emg;
      const jitterY = Math.cos(simTime * 23.0) * 0.12 * emg;
      emgArtifactGroup.rotation.set(jitterX, jitterY, simTime * (0.9 + emg * 1.8));
      emgArtifactGroup.scale.setScalar(0.88 + emg * 0.28);
      amberArtifactMat.opacity = Math.min(0.92, emg * 0.95);
      amberArtifactMat.emissiveIntensity = (0.6 + emg * 1.4) * darkFieldBoost;
    }

    const lock = kin.closedLoopLockLevel;
    lockCrownGroup.visible = lock > 0.08;
    if (lockCrownGroup.visible) {
      lockCrownGroup.rotation.z = -simTime * (0.4 + (1.0 - lock) * 1.2);
      const radialSpread = 1.22 - lock * 0.24;
      for (let i = 0; i < lockSegments.length; i += 1) {
        lockSegments[i].scale.setScalar(radialSpread);
      }
      emeraldLockMat.opacity = Math.min(0.95, 0.15 + lock * 0.82);
      emeraldLockMat.emissiveIntensity = (0.5 + lock * 1.55) * darkFieldBoost;
    }
    wristLockHalo.visible = lock > 0.12;
    wristLockHalo.scale.setScalar(1.16 - lock * 0.16);
    wristLockHalo.rotation.z = simTime * 1.4;

    // -------------------------------------------------------------------------
    // 5. Action-Potential Spike Trains (18 Efferent + 6 Console/Robot + 6 Emerald Return)
    // -------------------------------------------------------------------------
    const flowPhase = simTime * (0.42 * kin.spikeFlowSpeed);
    for (let i = 0; i < SPIKE_COUNT; i += 1) {
      if (i < 18) {
        const isMain = i < 12;
        const curve = isMain ? mainMotorCurve : auxMotorCurve;
        const u = (flowPhase + (i * 1.0) / (isMain ? 12 : 6)) % 1.0;
        curve.getPoint(u, scratchPos);
        curve.getTangent(u, scratchTan);
        scratchQuat.setFromUnitVectors(scratchUp, scratchTan);

        const activeMask = i / 18 <= kin.spikeBurstDensity + 0.15 ? 1.0 : 0.35;
        const pulseSize = (0.78 + 0.45 * Math.sin(u * Math.PI)) * activeMask;
        scratchScale.set(pulseSize, pulseSize * 1.35, pulseSize);
        scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
        spikeInstanced.setMatrixAt(i, scratchMat4);

        scratchColor.copy(i % 2 === 0 ? colCyan : colGold);
        spikeInstanced.setColorAt(i, scratchColor);
      } else if (i < 24) {
        const idx = i - 18;
        const u = (flowPhase * 0.85 + idx / 6) % 1.0;
        consoleCurve.getPoint(u, scratchPos);
        consoleCurve.getTangent(u, scratchTan);
        scratchQuat.setFromUnitVectors(scratchUp, scratchTan);
        const s = 0.65 + 0.35 * kin.consoleTelemetryLoad;
        scratchScale.set(s, s * 1.15, s);
        scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
        spikeInstanced.setMatrixAt(i, scratchMat4);

        scratchColor.copy(idx % 2 === 0 ? colCyan : colViolet);
        spikeInstanced.setColorAt(i, scratchColor);
      } else {
        const idx = i - 24;
        const ret = kin.somatosensoryReturnLevel;
        if (ret < 0.08) {
          scratchPos.set(0, -10, 0);
          scratchQuat.identity();
          scratchScale.set(0.0001, 0.0001, 0.0001);
        } else {
          const u = 1.0 - ((flowPhase * 0.9 + idx / 6) % 1.0);
          auxMotorCurve.getPoint(u, scratchPos);
          auxMotorCurve.getTangent(u, scratchTan).negate();
          scratchQuat.setFromUnitVectors(scratchUp, scratchTan);
          const s = (0.7 + 0.55 * ret) * Math.sin(u * Math.PI);
          scratchScale.set(s, s * 1.4, s);
        }
        scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
        spikeInstanced.setMatrixAt(i, scratchMat4);

        scratchColor.copy(colEmerald);
        spikeInstanced.setColorAt(i, scratchColor);
      }
    }
    spikeInstanced.instanceMatrix.needsUpdate = true;
    if (spikeInstanced.instanceColor) spikeInstanced.instanceColor.needsUpdate = true;
  };

  return {
    group: root,
    setLightingMode,
    setMentalState,
    update,
  };
}
