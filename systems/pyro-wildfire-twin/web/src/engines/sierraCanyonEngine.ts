import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  SkyDiurnalPMREM,
  StudioStageRuntime,
  HoverCalloutManager,
  createArchitecturalConcretePbr,
  createArchitecturalWoodPbr,
  createAtmosphericSkyMaterial,
  createBrushedMetalPbr,
  createCurtainWallMullionPbr,
  createTerrainHeightSplatPbr,
  createTerrainSplatFogMaterial,
  createVolumetricFieldMaterial,
  createWildfireFrontMaterial,
  createPhosChekCurtainMaterial,
  dampFactor,
  evaluateWildfireAtmosphere,
  bakeSierraTerrainDataTextures,
  sampleCreekDistance,
  sampleSierraElevation,
  sampleSierraNormalAndSlope,
  updateSierraTerrainGeometry,
  updateSkyUniforms,
  updateVolumetricFieldUniforms,
  LOOKOUT_PEAK_XZ,
  COMMAND_POST_XZ,
  DOZER_CORRIDOR_START_XZ,
  DOZER_CORRIDOR_END_XZ,
  LivingWildfireActors,
  buildVlatStrobeKit,
  METERS_PER_WORLD_UNIT,
  TERRAIN_HALF_SIZE,
  TERRAIN_SEGMENTS,
  TERRAIN_WORLD_SIZE,
  WUI_VILLAGE_CENTER_XZ,
  OVERLAY_MODE_INDEX,
  type CalloutAnchor,
  type ProjectedCalloutPin,
  type TacticalOverlayMode,
  type TvtStageMetrics,
  type VlatStrobeKit,
} from '../graphics';
import {
  evaluateSpreadAtMinute,
  type SpreadSimulationRequest,
  type SpreadSimulationResponse,
} from '../physics/rothermel';
import {
  createChoreographyFrameBuffer,
  createWildfireDirectorState,
  evaluateWildfireChoreography,
  setWildfireDirectorPhase,
  stepWildfireDirectorInPlace,
  toggleWildfireAutoCycle,
  type WildfireActivityPhaseId,
  type WildfireChoreographyFrame,
  type WildfireDirectorState,
} from './wildfireActivityDirector';
import {
  createGuidedTourCameraBuffer,
  createGuidedTourState,
  evaluateGuidedTourCamera,
  getGuidedTourStopSpec,
  startGuidedTour,
  stepGuidedTourInPlace,
  stopGuidedTour,
  type GuidedTourCameraSample,
  type GuidedTourState,
} from './wildfireGuidedTour';
import { WildfireAudioFoleyController } from './wildfireAudioFoley';

export type TacticalCameraPreset = 'hero' | 'tanker' | 'ridge' | 'flir';
export type TerrainClickTool = 'retardant' | 'ignition' | 'wind';

export interface TerrainClickPayload {
  readonly x: number;
  readonly z: number;
  readonly elevation: number;
  readonly localSlopeDeg: number;
  readonly standoffM: number;
  readonly bearingDeg: number;
}

export interface SierraCanyonState {
  readonly params: SpreadSimulationRequest;
  readonly sim: SpreadSimulationResponse;
  readonly forecastMinute: number;
  readonly timeOfDayHours: number;
  readonly overlayMode: TacticalOverlayMode;
  readonly cameraPreset: TacticalCameraPreset;
  readonly clickTool: TerrainClickTool;
  readonly ignitionXZ: readonly [number, number];
  readonly retardantAnchorXZ: readonly [number, number] | null;
  readonly isPlaying: boolean;
  readonly activityPhase: WildfireActivityPhaseId;
  readonly autoCycle: boolean;
  readonly tourActive: boolean;
  readonly tourStopIndex: number;
  readonly soundEnabled: boolean;
  readonly docsOpen: boolean;
}

export interface SierraCanyonCallbacks {
  readonly onTerrainClick?: (hit: TerrainClickPayload) => void;
  readonly onHoverCallout?: (pins: ProjectedCalloutPin[]) => void;
  readonly onMetrics?: (metrics: TvtStageMetrics) => void;
  readonly onActivityPhaseChange?: (phase: WildfireActivityPhaseId) => void;
  readonly onTourStateChange?: (active: boolean, stopIndex: number) => void;
}

interface ConiferSite {
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly rotY: number;
  readonly hueShift: number;
}

interface EmberSeed {
  readonly phase: number;
  readonly lateral: number;
  readonly arcHeight: number;
  readonly speed: number;
  readonly scale: number;
}

interface SmokeSeed {
  readonly phase: number;
  readonly lateral: number;
  readonly drift: number;
  readonly size: number;
}

const STATIC_CAMERA_PRESETS: Readonly<
  Record<Exclude<TacticalCameraPreset, 'tanker'>, { pos: readonly [number, number, number]; target: readonly [number, number, number] }>
> = {
  hero: { pos: [-43, 18.0, 42], target: [8, 9.6, -9] },
  ridge: { pos: [24, 15.8, 35], target: [6, 9.4, -8] },
  flir: { pos: [2, 74, 18], target: [2, 4.5, -3] },
};

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Merges 3 tiered conical bough skirts into one clean sculpted Ponderosa conifer crown
 * geometry (~36 tris per tree, zero lollipop spheres!).
 */
function buildSculptedConiferCrownGeometry(): THREE.BufferGeometry {
  const tiers: Array<{ yBase: number; height: number; radius: number; radialSegs: number }> = [
    { yBase: 0.72, height: 1.55, radius: 1.02, radialSegs: 8 },
    { yBase: 1.58, height: 1.48, radius: 0.78, radialSegs: 8 },
    { yBase: 2.42, height: 1.38, radius: 0.50, radialSegs: 8 },
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
    const tier = tiers[tIdx];
    const angleOffset = tIdx * 0.52;
    const tipY = tier.yBase + tier.height;
    const slopeLen = Math.hypot(tier.radius, tier.height);
    const ny = tier.radius / slopeLen;
    const nr = tier.height / slopeLen;

    for (let i = 0; i < tier.radialSegs; i++) {
      const a0 = angleOffset + (i / tier.radialSegs) * Math.PI * 2;
      const a1 = angleOffset + ((i + 1) / tier.radialSegs) * Math.PI * 2;
      const aMid = (a0 + a1) * 0.5;

      const x0 = Math.cos(a0) * tier.radius;
      const z0 = Math.sin(a0) * tier.radius;
      const x1 = Math.cos(a1) * tier.radius;
      const z1 = Math.sin(a1) * tier.radius;

      // Slight vertical droop along bough rim for authentic pine silhouette
      const droop = (i % 2 === 0 ? -0.07 : 0.03) * tier.radius;

      positions.push(0, tipY, 0, x1, tier.yBase + droop, z1, x0, tier.yBase + droop, z0);

      const nMidX = Math.cos(aMid) * nr;
      const nMidZ = Math.sin(aMid) * nr;
      normals.push(
        nMidX, ny, nMidZ,
        Math.cos(a1) * nr, ny, Math.sin(a1) * nr,
        Math.cos(a0) * nr, ny, Math.sin(a0) * nr,
      );

      const u0 = i / tier.radialSegs;
      const u1 = (i + 1) / tier.radialSegs;
      const vBot = tIdx / tiers.length;
      const vTop = (tIdx + 1) / tiers.length;
      uvs.push((u0 + u1) * 0.5, vTop, u1, vBot, u0, vBot);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Builds a sculpted DC-10-30 Very Large Air Tanker (VLAT) hero aircraft with
 * LatheGeometry tapered fuselage, swept ExtrudeGeometry wings, iconic #2 tail
 * trijet nacelle, twin underwing turbofan pods, belly RADS-XXL retardant tank,
 * and CAL FIRE brushed-titanium & crimson livery.
 */
function buildSculptedDc10Vlat(
  metalMat: THREE.MeshStandardMaterial,
  crimsonMat: THREE.MeshStandardMaterial,
  darkMat: THREE.MeshStandardMaterial,
  cockpitMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'dc10-vlat-hero';

  // 1. Sculpted tapered wide-body fuselage via LatheGeometry (aligned along +Z forward)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -4.6), // tail apex
    new THREE.Vector2(0.28, -3.5),
    new THREE.Vector2(0.50, -2.2),
    new THREE.Vector2(0.58, -0.8),
    new THREE.Vector2(0.60, 1.8),
    new THREE.Vector2(0.54, 3.1),
    new THREE.Vector2(0.36, 3.9),
    new THREE.Vector2(0.15, 4.35),
    new THREE.Vector2(0.01, 4.55), // nose radome
  ];
  const fuselageGeo = new THREE.LatheGeometry(profile, 14);
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, metalMat);
  fuselage.castShadow = true;
  group.add(fuselage);

  // CAL FIRE crimson dorsal/nose accent stripe
  const stripeGeo = new THREE.CylinderGeometry(0.615, 0.615, 3.6, 12, 1, true, -0.5, 1.0);
  stripeGeo.rotateX(Math.PI / 2);
  const stripe = new THREE.Mesh(stripeGeo, crimsonMat);
  stripe.position.set(0, 0.04, 0.5);
  group.add(stripe);

  // Cockpit wrap-around dark glazing band
  const cockpitGeo = new THREE.CylinderGeometry(0.45, 0.52, 0.65, 10, 1, false, -0.85, 1.7);
  cockpitGeo.rotateX(Math.PI / 2);
  const cockpit = new THREE.Mesh(cockpitGeo, cockpitMat);
  cockpit.position.set(0, 0.14, 3.35);
  group.add(cockpit);

  // 2. Belly RADS-XXL Phos-Chek External Retardant Tank Pod (12,000 gal signature pod)
  const podGeo = new THREE.CapsuleGeometry(0.34, 3.1, 6, 10);
  podGeo.rotateX(Math.PI / 2);
  const bellyPod = new THREE.Mesh(podGeo, crimsonMat);
  bellyPod.position.set(0, -0.58, 0.15);
  bellyPod.castShadow = true;
  group.add(bellyPod);

  // 3. Swept-back tapered main wings (ExtrudeGeometry airfoil planform, rotateX(+PI/2) sweeps -Y -> -Z aft!)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.42, 1.05);
  wingShape.lineTo(4.95, -1.35);
  wingShape.lineTo(4.95, -1.88);
  wingShape.lineTo(0.42, -0.72);
  wingShape.closePath();
  const wingExtrude: THREE.ExtrudeGeometryOptions = {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1,
  };
  const rightWingGeo = new THREE.ExtrudeGeometry(wingShape, wingExtrude);
  rightWingGeo.rotateX(Math.PI / 2);
  const rightWing = new THREE.Mesh(rightWingGeo, metalMat);
  rightWing.position.set(0, -0.05, 0.35);
  rightWing.rotation.z = 0.065; // realistic upward dihedral
  rightWing.castShadow = true;
  group.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  leftWing.rotation.z = -0.065;
  group.add(leftWing);

  // Flush angled crimson CAL FIRE wingtip winglets anchored cleanly at swept tips
  const tipGeo = new THREE.BoxGeometry(0.10, 0.56, 0.58);
  const rightTip = new THREE.Mesh(tipGeo, crimsonMat);
  rightTip.position.set(4.94, 0.44, -1.26);
  rightTip.rotation.z = -0.22;
  group.add(rightTip);
  const leftTip = rightTip.clone();
  leftTip.position.x = -4.94;
  leftTip.rotation.z = 0.22;
  group.add(leftTip);

  // 4. Swept-back Horizontal Stabilizers
  const hStabShape = new THREE.Shape();
  hStabShape.moveTo(0.18, 0.38);
  hStabShape.lineTo(1.92, -0.68);
  hStabShape.lineTo(1.92, -1.04);
  hStabShape.lineTo(0.18, -0.35);
  hStabShape.closePath();
  const hStabGeo = new THREE.ExtrudeGeometry(hStabShape, {
    depth: 0.07,
    bevelEnabled: false,
  });
  hStabGeo.rotateX(Math.PI / 2);
  const rightHStab = new THREE.Mesh(hStabGeo, metalMat);
  rightHStab.position.set(0, 0.14, -3.55);
  group.add(rightHStab);
  const leftHStab = rightHStab.clone();
  leftHStab.scale.x = -1;
  group.add(leftHStab);

  // 5. Tall Vertical Tail Fin + Iconic DC-10 #2 Tail-Mounted Trijet Engine Nacelle
  const vFinShape = new THREE.Shape();
  vFinShape.moveTo(-0.35, 0.25);
  vFinShape.lineTo(-1.35, 2.35);
  vFinShape.lineTo(-2.05, 2.35);
  vFinShape.lineTo(-1.65, 0.15);
  vFinShape.closePath();
  const vFinGeo = new THREE.ExtrudeGeometry(vFinShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  vFinGeo.rotateY(Math.PI / 2);
  const vFin = new THREE.Mesh(vFinGeo, crimsonMat);
  vFin.position.set(-0.06, 0.18, -2.55);
  vFin.castShadow = true;
  group.add(vFin);

  const nacelleGeo = new THREE.CylinderGeometry(0.29, 0.26, 1.38, 12);
  nacelleGeo.rotateX(Math.PI / 2);
  const intakeGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10);
  intakeGeo.rotateX(Math.PI / 2);

  // #2 Tail Trijet Engine
  const tailEngine = new THREE.Mesh(nacelleGeo, metalMat);
  tailEngine.position.set(0, 1.02, -3.45);
  group.add(tailEngine);
  const tailIntake = new THREE.Mesh(intakeGeo, darkMat);
  tailIntake.position.set(0, 1.02, -2.75);
  group.add(tailIntake);

  // #1 & #3 Underwing Turbofan Pods
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(nacelleGeo, metalMat);
    pod.position.set(side * 2.05, -0.42, 0.18);
    pod.scale.set(0.92, 0.92, 0.92);
    group.add(pod);
    const intake = new THREE.Mesh(intakeGeo, darkMat);
    intake.position.set(side * 2.05, -0.42, 0.80);
    intake.scale.set(0.92, 0.92, 0.92);
    group.add(intake);
  }

  return group;
}

/**
 * Builds sculpted Sierra Nevada Fire Lookout Tower on the NE peak.
 */
function buildFireLookoutTower(
  woodMat: THREE.MeshStandardMaterial,
  roofMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const tower = new THREE.Group();
  tower.name = 'sierra-lookout-tower';

  const legGeo = new THREE.CylinderGeometry(0.11, 0.15, 4.4, 6);
  const offsets: readonly [number, number][] = [
    [-0.95, -0.95],
    [0.95, -0.95],
    [0.95, 0.95],
    [-0.95, 0.95],
  ];
  for (const [lx, lz] of offsets) {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx * 0.85, 2.2, lz * 0.85);
    leg.rotation.z = lx > 0 ? 0.08 : -0.08;
    leg.rotation.x = lz > 0 ? -0.08 : 0.08;
    leg.castShadow = true;
    tower.add(leg);
  }

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 2.6), woodMat);
  deck.position.y = 4.35;
  deck.castShadow = true;
  tower.add(deck);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.25, 1.75), glassMat);
  cab.position.y = 5.05;
  cab.castShadow = true;
  tower.add(cab);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.72, 0.82, 4), roofMat);
  roof.position.y = 6.08;
  roof.rotation.y = Math.PI * 0.25;
  roof.castShadow = true;
  tower.add(roof);

  return tower;
}

/**
 * Full-lifecycle Wave 11 Sierra Nevada Wildfire Canyon 3D Engine.
 * Enforces zero-alloc rAF, baked 512x512 terrain DataTextures, 4 custom GLSL shaders,
 * InstancedMesh conifers/WUI/boulders/embers, SwiftShader 60 FPS parity, and direct terrain picking.
 */
export class SierraCanyonEngine {
  private readonly runtime: StudioStageRuntime;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly pmrem: SkyDiurnalPMREM;
  private readonly callbacks: SierraCanyonCallbacks;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly terrainGeo: THREE.PlaneGeometry;
  private readonly terrainMat: THREE.ShaderMaterial;
  private readonly terrainMesh: THREE.Mesh;
  private readonly creekGeo: THREE.BufferGeometry;
  private readonly creekMesh: THREE.Mesh;
  private readonly outerFlameGeo: THREE.PlaneGeometry;
  private readonly innerFlameGeo: THREE.PlaneGeometry;
  private readonly flameMat: THREE.ShaderMaterial;
  private readonly flameOuterMesh: THREE.Mesh;
  private readonly flameInnerMesh: THREE.Mesh;
  private readonly vlatGroup: THREE.Group;
  private readonly vlatStrobeKit: VlatStrobeKit;
  private readonly livingActors: LivingWildfireActors;
  private readonly dropCurtainGeo: THREE.PlaneGeometry;
  private readonly dropCurtainMat: THREE.ShaderMaterial;
  private readonly dropCurtainMesh: THREE.Mesh;
  private readonly windStreamMeshes: THREE.Mesh[] = [];
  private readonly windStreamMat: THREE.ShaderMaterial;
  private readonly coniferTrunkMesh: THREE.InstancedMesh;
  private readonly coniferCrownMesh: THREE.InstancedMesh;
  private readonly coniferSites: ConiferSite[] = [];
  private readonly emberMesh: THREE.InstancedMesh;
  private readonly emberSeeds: EmberSeed[] = [];
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokeSeeds: SmokeSeed[] = [];
  private readonly ignitionBeacon: THREE.Mesh;
  private readonly dropReticle: THREE.Mesh;
  private readonly lookoutTower: THREE.Group;
  private readonly wuiWallMesh: THREE.InstancedMesh;
  private readonly wuiRoofMesh: THREE.InstancedMesh;
  private readonly wuiWinMesh: THREE.InstancedMesh;
  private readonly wuiCoords: Array<{ x: number; z: number; rotY: number; scale: number }> = [];
  private readonly boulderMesh: THREE.InstancedMesh;
  private readonly boulderCoords: Array<{ x: number; z: number; sx: number; sy: number; sz: number; rotY: number }> = [];
  private readonly calloutManager = new HoverCalloutManager();

  private state: SierraCanyonState;
  private directorState: WildfireDirectorState;
  private readonly choreoFrame: WildfireChoreographyFrame = createChoreographyFrameBuffer();
  private tourState: GuidedTourState;
  private readonly tourSample: GuidedTourCameraSample = createGuidedTourCameraBuffer();
  private readonly tourCtx = {
    commandPostXZ: COMMAND_POST_XZ,
    slopeDeg: 16,
    terrainHalfSize: TERRAIN_HALF_SIZE,
    sampleElevation: sampleSierraElevation,
  };
  private readonly audioFoley = new WildfireAudioFoleyController();
  private readonly audioTelemetry = {
    windSpeedKmh: 24,
    windBoostFactor: 1,
    flameScale: 1,
    byramNorm: 0.65,
    extinguishBlend: 0,
    retardantDropStrength: 0,
    phase: 'recon' as WildfireActivityPhaseId,
    vlatX: 0,
    vlatY: 16,
    vlatZ: 0,
    vlatVx: 1,
    vlatVz: 0,
    camX: -43,
    camY: 18,
    camZ: 42,
    camRightX: 1,
    camRightZ: 0,
  };
  private readonly prefersReducedMotion: boolean;
  private lastSlopeRendered = -999;
  private lastFireSignature = '';
  private lastHoverEmitMs = 0;
  private hoveredAnchorId: string | null = null;
  private pointerDownPos: [number, number] = [0, 0];
  private isCameraLerping = false;
  private dropPulseAge = 0;
  private baseFlameHeightWorld = 4.2;
  private baseWindLean = 0.35;

  // Pre-allocated zero-alloc scratch math objects (NEVER allocate in rAF)
  private readonly targetCamPos = new THREE.Vector3(...STATIC_CAMERA_PRESETS.hero.pos);
  private readonly targetCamLook = new THREE.Vector3(...STATIC_CAMERA_PRESETS.hero.target);
  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchColor = new THREE.Color();
  private readonly scratchBaseGreen = new THREE.Color('#86c476');
  private readonly scratchCharColor = new THREE.Color('#241d1b');
  private readonly scratchEmberTint = new THREE.Color('#ff9234');
  private readonly scratchPhosTint = new THREE.Color('#ff3e8a');
  private readonly scratchFlirCold = new THREE.Color('#1d2d5c');
  private readonly scratchFlirHot = new THREE.Color('#fbbf24');
  private readonly scratchPhosCoreStd = new THREE.Color('#c81450');
  private readonly scratchPhosEdgeStd = new THREE.Color('#ff5e8e');
  private readonly scratchPhosCoreDrop = new THREE.Color('#dc2626');
  private readonly scratchPhosEdgeDrop = new THREE.Color('#fb923c');
  private readonly scratchWindCyan = new THREE.Color('#38bdf8');
  private readonly scratchWindAmber = new THREE.Color('#fbbf24');
  private readonly scratchWindEmber = new THREE.Color('#f97316');
  private readonly scratchBeaconOff = new THREE.Color('#5a1408');
  private readonly scratchBeaconOn = new THREE.Color('#ff5a1f');
  private readonly vlatWorldPos = new THREE.Vector3(0, 16, 0);
  private readonly retCenterXZ = new THREE.Vector2(0, 0);
  private readonly retTangentXZ = new THREE.Vector2(0.707, 0.707);
  private readonly windDirXZ = new THREE.Vector2(0.707, -0.707);
  private readonly choreoCtx = {
    retCenterX: 0,
    retCenterZ: 0,
    retTangentX: 0.707,
    retTangentZ: 0.707,
    windDirX: 0.707,
    windDirZ: -0.707,
    ignitionX: -16,
    ignitionZ: 16,
    retHalfLen: 16,
    headWorld: 14,
    slopeDeg: 16,
    terrainHalfSize: TERRAIN_HALF_SIZE,
    commandPostXZ: COMMAND_POST_XZ,
    dozerStartXZ: DOZER_CORRIDOR_START_XZ,
    dozerEndXZ: DOZER_CORRIDOR_END_XZ,
    sampleElevation: sampleSierraElevation,
  };
  private cachedHeadWorld = 14;
  private cachedLbRatio = 2.2;
  private cachedRetHalfLen = 16;
  private cachedSpottingWorld = 12;
  private cachedByramNorm = 0.65;
  private readonly flameSegsU = 84;
  private readonly flameSegsV = 4;

  public constructor(
    container: HTMLElement,
    initialState: SierraCanyonState,
    callbacks: SierraCanyonCallbacks = {},
  ) {
    this.state = initialState;
    this.callbacks = callbacks;
    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.directorState = createWildfireDirectorState(
      initialState.activityPhase,
      this.prefersReducedMotion ? false : initialState.autoCycle,
    );
    this.tourState = createGuidedTourState(
      initialState.tourActive,
      initialState.tourStopIndex,
    );
    this.audioFoley.setExternalPaused(initialState.docsOpen || !initialState.isPlaying);

    this.scene = new THREE.Scene();
    const initW = Math.max(container.clientWidth || 1100, 320);
    const initH = Math.max(container.clientHeight || 680, 280);
    this.camera = new THREE.PerspectiveCamera(44, initW / initH, 0.5, 420);
    this.camera.position.set(...STATIC_CAMERA_PRESETS.hero.pos);

    this.runtime = new StudioStageRuntime({
      container,
      scene: this.scene,
      camera: this.camera,
      hasRaycast: true,
      enablePostBloomOnHighGpu: false, // Single-pass HDR glow guarantees GPU == SwiftShader visual parity
      swiftshaderMinFrameIntervalMs: 155,
      swiftshaderMaxDpr: 0.85,
    });

    this.controls = new OrbitControls(this.camera, this.runtime.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minDistance = 16;
    this.controls.maxDistance = 128;
    this.controls.target.set(...STATIC_CAMERA_PRESETS.hero.target);
    this.controls.update();
    this.controls.addEventListener('start', this.handleOrbitStart);

    // 1. Cached SkyDiurnalPMREM IBL (scene.environment !== null, 0ms scrub)
    this.pmrem = new SkyDiurnalPMREM(this.runtime.renderer, 'summer');

    // 2. Single Shadow-Casting Directional Sun + Hemisphere Fill (single-pass HDR shader bounce)
    this.hemiLight = new THREE.HemisphereLight('#c49888', '#3c2d24', 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffb464', 2.85);
    this.sunLight.position.set(-72, 34, -52);
    this.sunLight.castShadow = true;
    const shadowSize = this.runtime.tierProfile.shadowMapSize; // 512 SW / 1024 GPU
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const sc = 56;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);

    // 3. AtmosphericSkyGLSL Dome (Shader #1)
    this.skyMat = createAtmosphericSkyMaterial(0.58);
    const skyGeo = new THREE.SphereGeometry(240, 28, 18);
    const skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    skyDome.frustumCulled = false;
    this.scene.add(skyDome);
    this.runtime.registry.trackMany([skyGeo, this.skyMat]);

    // 4. Pre-Baked 512x512 Sierra Terrain DataTextures + 112x112 TerrainSplatFogGLSL (Shader #2)
    const bakedMaps = bakeSierraTerrainDataTextures(
      initialState.params.slope_deg,
      512,
      this.runtime.registry,
    );
    this.terrainGeo = new THREE.PlaneGeometry(
      TERRAIN_WORLD_SIZE,
      TERRAIN_WORLD_SIZE,
      TERRAIN_SEGMENTS,
      TERRAIN_SEGMENTS,
    );
    this.terrainGeo.rotateX(-Math.PI / 2);
    updateSierraTerrainGeometry(this.terrainGeo, initialState.params.slope_deg);
    this.lastSlopeRendered = initialState.params.slope_deg;

    this.terrainMat = createTerrainSplatFogMaterial(
      bakedMaps.splatDataTexture,
      bakedMaps.normalDataTexture,
    );
    this.terrainMesh = new THREE.Mesh(this.terrainGeo, this.terrainMat);
    this.terrainMesh.name = 'sierra-canyon-terrain';
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);
    this.runtime.registry.trackMany([this.terrainGeo, this.terrainMat]);

    // 5. Reflective Sierra Canyon Creek Ribbon
    this.creekGeo = this.buildCreekRibbonGeometry(initialState.params.slope_deg);
    const creekMat = new THREE.MeshStandardMaterial({
      color: '#1e506b',
      roughness: 0.12,
      metalness: 0.36,
      transparent: true,
      opacity: 0.86,
    });
    this.creekMesh = new THREE.Mesh(this.creekGeo, creekMat);
    this.scene.add(this.creekMesh);
    this.runtime.registry.trackMany([this.creekGeo, creekMat]);

    // 6. Procedural PBR Texture Stacks (>= 12 live PBR textures on meshes!)
    const woodTimberPbr = createArchitecturalWoodPbr({
      preset: 'walnut-slat',
      size: 256,
      seed: 410,
      repeatX: 2,
      repeatY: 2,
      registry: this.runtime.registry,
    });
    const pineBarkPbr = createArchitecturalWoodPbr({
      preset: 'smoked-oak',
      size: 256,
      seed: 512,
      repeatX: 1,
      repeatY: 3,
      registry: this.runtime.registry,
    });
    const pineNeedlePbr = createTerrainHeightSplatPbr({
      biome: 'alpine-fjord',
      size: 256,
      seed: 618,
      repeatX: 2,
      repeatY: 2,
      registry: this.runtime.registry,
    });
    const metalVlatPbr = createBrushedMetalPbr({
      preset: 'brushed-titanium',
      size: 256,
      seed: 707,
      flutedRibs: 0,
      registry: this.runtime.registry,
    });
    const graniteRockPbr = createArchitecturalConcretePbr({
      size: 256,
      seed: 808,
      repeatX: 2,
      repeatY: 2,
      registry: this.runtime.registry,
    });
    const cabinWindowPbr = createCurtainWallMullionPbr({
      size: 256,
      seed: 912,
      cols: 2,
      rows: 2,
      includeEmissive: true,
      registry: this.runtime.registry,
    });

    // 7. 300 Instanced Multi-Tier Sculpted Sierra Ponderosa Conifers (2 draw calls!)
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.21, 1.35, 5);
    trunkGeo.translate(0, 0.675, 0);
    const crownGeo = buildSculptedConiferCrownGeometry();

    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#6b4c3b',
      map: pineBarkPbr.map,
      normalMap: pineBarkPbr.normalMap,
      roughnessMap: pineBarkPbr.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
    });
    const crownMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: pineNeedlePbr.map,
      normalMap: pineNeedlePbr.normalMap,
      roughnessMap: pineNeedlePbr.roughnessMap,
      roughness: 0.86,
      metalness: 0.03,
    });

    this.generateConiferSites(265);
    this.coniferTrunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, this.coniferSites.length);
    this.coniferCrownMesh = new THREE.InstancedMesh(crownGeo, crownMat, this.coniferSites.length);
    this.coniferTrunkMesh.castShadow = true;
    this.coniferCrownMesh.castShadow = true;
    this.coniferCrownMesh.receiveShadow = true;
    this.scene.add(this.coniferTrunkMesh, this.coniferCrownMesh);
    this.runtime.registry.trackMany([trunkGeo, crownGeo, trunkMat, crownMat]);

    // 8. Rural WUI Timber Village (12 Cabins) + Fire Lookout Tower on NE Peak
    const cabinWallGeo = new THREE.BoxGeometry(2.1, 1.25, 1.65);
    cabinWallGeo.translate(0, 0.625, 0);
    const cabinRoofGeo = new THREE.ConeGeometry(1.75, 0.95, 4);
    cabinRoofGeo.rotateY(Math.PI * 0.25);
    cabinRoofGeo.translate(0, 1.68, 0);
    const cabinWinGeo = new THREE.BoxGeometry(2.16, 0.56, 1.70);
    cabinWinGeo.translate(0, 0.68, 0);

    const wuiWallMat = new THREE.MeshStandardMaterial({
      color: '#c9a078',
      map: woodTimberPbr.map,
      normalMap: woodTimberPbr.normalMap,
      roughnessMap: woodTimberPbr.roughnessMap,
      roughness: 0.72,
      metalness: 0.05,
    });
    const wuiRoofMat = new THREE.MeshStandardMaterial({
      color: '#3f454d',
      map: graniteRockPbr.map,
      normalMap: graniteRockPbr.normalMap,
      roughnessMap: graniteRockPbr.roughnessMap,
      roughness: 0.78,
      metalness: 0.18,
    });
    const wuiWinMat = new THREE.MeshStandardMaterial({
      color: '#d8dee9',
      map: cabinWindowPbr.map,
      normalMap: cabinWindowPbr.normalMap,
      roughnessMap: cabinWindowPbr.roughnessMap,
      metalnessMap: cabinWindowPbr.metalnessMap,
      emissiveMap: cabinWindowPbr.emissiveMap,
      emissive: new THREE.Color('#ffbe66'),
      emissiveIntensity: 1.35,
      roughness: 0.22,
      metalness: 0.35,
    });

    this.generateWuiVillageSites();
    this.wuiWallMesh = new THREE.InstancedMesh(cabinWallGeo, wuiWallMat, this.wuiCoords.length);
    this.wuiRoofMesh = new THREE.InstancedMesh(cabinRoofGeo, wuiRoofMat, this.wuiCoords.length);
    this.wuiWinMesh = new THREE.InstancedMesh(cabinWinGeo, wuiWinMat, this.wuiCoords.length);
    this.wuiWallMesh.castShadow = true;
    this.wuiRoofMesh.castShadow = true;
    this.scene.add(this.wuiWallMesh, this.wuiRoofMesh, this.wuiWinMesh);

    this.lookoutTower = buildFireLookoutTower(wuiWallMat, wuiRoofMat, wuiWinMat);
    this.scene.add(this.lookoutTower);
    this.runtime.registry.trackMany([
      cabinWallGeo,
      cabinRoofGeo,
      cabinWinGeo,
      wuiWallMat,
      wuiRoofMat,
      wuiWinMat,
    ]);

    // 9. 48 Instanced Sculpted Granite Boulders
    const boulderGeo = new THREE.IcosahedronGeometry(1.0, 0);
    const boulderMat = new THREE.MeshStandardMaterial({
      color: '#9b948b',
      map: graniteRockPbr.map,
      normalMap: graniteRockPbr.normalMap,
      roughnessMap: graniteRockPbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.05,
    });
    this.generateBoulderSites(48);
    this.boulderMesh = new THREE.InstancedMesh(boulderGeo, boulderMat, this.boulderCoords.length);
    this.boulderMesh.castShadow = true;
    this.boulderMesh.receiveShadow = true;
    this.scene.add(this.boulderMesh);
    this.runtime.registry.trackMany([boulderGeo, boulderMat]);

    // 10. WildfireFrontGLSL Advancing Rothermel Elliptical Flame Curtains (Shader #3)
    this.flameMat = createWildfireFrontMaterial();
    this.outerFlameGeo = new THREE.PlaneGeometry(1, 1, this.flameSegsU, this.flameSegsV);
    this.innerFlameGeo = new THREE.PlaneGeometry(1, 1, this.flameSegsU, this.flameSegsV);
    this.flameOuterMesh = new THREE.Mesh(this.outerFlameGeo, this.flameMat);
    this.flameInnerMesh = new THREE.Mesh(this.innerFlameGeo, this.flameMat);
    this.flameOuterMesh.renderOrder = 4;
    this.flameInnerMesh.renderOrder = 3;
    this.scene.add(this.flameOuterMesh, this.flameInnerMesh);
    this.runtime.registry.trackMany([this.outerFlameGeo, this.innerFlameGeo, this.flameMat]);

    // 11. Sculpted Banking DC-10 VLAT + Volumetric Phos-Chek Drop Curtain (Shader #4)
    const vlatMetalMat = new THREE.MeshStandardMaterial({
      color: '#edf2f7',
      map: metalVlatPbr.map,
      normalMap: metalVlatPbr.normalMap,
      roughnessMap: metalVlatPbr.roughnessMap,
      metalnessMap: metalVlatPbr.metalnessMap,
      roughness: 0.28,
      metalness: 0.78,
    });
    const vlatCrimsonMat = new THREE.MeshStandardMaterial({
      color: '#d91f48',
      normalMap: metalVlatPbr.normalMap,
      roughnessMap: metalVlatPbr.roughnessMap,
      roughness: 0.34,
      metalness: 0.24,
    });
    const vlatDarkMat = new THREE.MeshStandardMaterial({
      color: '#19202a',
      roughness: 0.42,
      metalness: 0.72,
    });
    const vlatCockpitMat = new THREE.MeshStandardMaterial({
      color: '#111926',
      roughness: 0.12,
      metalness: 0.65,
    });
    this.vlatGroup = buildSculptedDc10Vlat(vlatMetalMat, vlatCrimsonMat, vlatDarkMat, vlatCockpitMat);
    this.vlatStrobeKit = buildVlatStrobeKit(this.runtime.registry);
    this.vlatGroup.add(this.vlatStrobeKit.group);
    this.vlatGroup.scale.setScalar(1.38);
    this.scene.add(this.vlatGroup);
    this.runtime.registry.trackMany([vlatMetalMat, vlatCrimsonMat, vlatDarkMat, vlatCockpitMat]);

    // Cohesive continuous USFS Phos-Chek crimson-magenta aerosol slurry drop curtain
    this.dropCurtainGeo = new THREE.PlaneGeometry(1, 1, 24, 6);
    this.dropCurtainMat = createPhosChekCurtainMaterial();
    this.dropCurtainMesh = new THREE.Mesh(this.dropCurtainGeo, this.dropCurtainMat);
    this.dropCurtainMesh.renderOrder = 5;
    this.dropCurtainMesh.frustumCulled = false;
    this.scene.add(this.dropCurtainMesh);
    this.runtime.registry.trackMany([this.dropCurtainGeo, this.dropCurtainMat]);

    // 12. 3D Canyon Wind-Slope Streamline Ribbons (VolumetricFieldGLSL — silky subtle airflow)
    this.windStreamMat = createVolumetricFieldMaterial({
      mode: 'streamline-ribbon',
      primaryColorHex: '#38bdf8',
      accentColorHex: '#fbbf24',
      opacity: 0.24,
      additive: true,
    });
    this.runtime.registry.track(this.windStreamMat);
    for (let i = 0; i < 4; i++) {
      const dummyCurve = new THREE.LineCurve3(
        new THREE.Vector3(0, 14, 0),
        new THREE.Vector3(1, 14, 0),
      );
      const tubeGeo = new THREE.TubeGeometry(dummyCurve, 28, 0.075, 4, false);
      const mesh = new THREE.Mesh(tubeGeo, this.windStreamMat);
      mesh.renderOrder = 6;
      this.scene.add(mesh);
      this.windStreamMeshes.push(mesh);
    }

    // 13. 160 Instanced Buoyant Embers + Smooth Translucent Smoke Veil Plume (ZERO blocky rocks!)
    const emberGeo = new THREE.OctahedronGeometry(0.18, 0);
    const emberMat = new THREE.MeshBasicMaterial({
      color: '#ffaa33',
      toneMapped: false,
    });
    this.emberMesh = new THREE.InstancedMesh(emberGeo, emberMat, 160);
    const emberRng = seededRand(9901);
    for (let i = 0; i < 160; i++) {
      this.emberSeeds.push({
        phase: emberRng(),
        lateral: (emberRng() - 0.5) * 2.0,
        arcHeight: 1.8 + emberRng() * 5.2,
        speed: 0.35 + emberRng() * 0.55,
        scale: 0.65 + emberRng() * 1.1,
      });
    }
    this.scene.add(this.emberMesh);
    this.runtime.registry.trackMany([emberGeo, emberMat]);

    // Soft smooth low-opacity smoke puffs (hidden in favor of clean flame-crown smoke; kept tiny & silky)
    const smokeGeo = new THREE.SphereGeometry(1.0, 8, 6);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: '#523c34',
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, 14);
    const smokeRng = seededRand(7741);
    for (let i = 0; i < 14; i++) {
      this.smokeSeeds.push({
        phase: smokeRng(),
        lateral: (smokeRng() - 0.5) * 1.2,
        drift: 0.6 + smokeRng() * 0.5,
        size: 1.6 + smokeRng() * 1.8,
      });
    }
    this.scene.add(this.smokeMesh);
    this.runtime.registry.trackMany([smokeGeo, smokeMat]);

    // 14. Precision Terrain-Aligned Ignition Origin & Click-Drop Tactical Reticles
    const ringGeo = new THREE.RingGeometry(0.52, 0.76, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ignMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.ignitionBeacon = new THREE.Mesh(ringGeo, ignMat);
    const dropMat = new THREE.MeshBasicMaterial({
      color: '#f472b6',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
    });
    this.dropReticle = new THREE.Mesh(ringGeo, dropMat);
    this.scene.add(this.ignitionBeacon, this.dropReticle);
    this.runtime.registry.trackMany([ringGeo, ignMat, dropMat]);

    // 15. Wave 21B Context-Authentic Non-Human Living World Actors: Bell-412 Heli + Mobile Doppler Radar Rig + Autonomous Fire-Line Dozer + Telemetry Uplinks + Emerald Crown
    this.livingActors = new LivingWildfireActors(
      this.scene,
      this.runtime.registry,
      initialState.params.slope_deg,
    );

    // Position static terrain-seated props & apply initial physics state
    this.placeTerrainProps(initialState.params.slope_deg);
    this.syncStateToScene(initialState, true);

    // Attach pointer events for click-terrain Phos-Chek drop / ignition / wind shift + hover callouts
    const dom = this.runtime.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerleave', this.handlePointerLeave);

    // Start zero-allocation paced StudioStageRuntime loop
    this.runtime.start(this.onFrame);
    // Render one immediate hero frame so Playwright captures immediately populated scene
    const m = this.runtime.renderSingleFrame(0.016);
    this.callbacks.onMetrics?.(m);
  }

  public updateState(next: SierraCanyonState): void {
    const prevPreset = this.state.cameraPreset;
    const prevAnchor = this.state.retardantAnchorXZ;
    const prevPhase = this.state.activityPhase;
    const prevAuto = this.state.autoCycle;
    const prevTourActive = this.state.tourActive;
    const prevSound = this.state.soundEnabled;
    const prevDocsOpen = this.state.docsOpen;
    const prevPlaying = this.state.isPlaying;
    this.state = next;

    if (next.docsOpen !== prevDocsOpen || next.isPlaying !== prevPlaying) {
      this.audioFoley.setExternalPaused(next.docsOpen || !next.isPlaying);
    }

    if (next.soundEnabled !== prevSound) {
      const enabledNow = this.audioFoley.setEnabled(next.soundEnabled);
      if (enabledNow) {
        this.audioFoley.triggerRadioChime('phase');
      }
    }

    if (next.activityPhase !== prevPhase && next.activityPhase !== this.directorState.phase) {
      this.directorState = setWildfireDirectorPhase(
        this.directorState,
        next.activityPhase,
        next.autoCycle,
      );
      this.directorState.phaseBlend = 0.65;
      if (next.activityPhase === 'airtanker') {
        this.audioFoley.triggerRadioChime('drop');
        this.audioFoley.triggerRetardantDropCue();
      } else {
        this.audioFoley.triggerRadioChime('phase');
      }
    }
    if (next.autoCycle !== prevAuto) {
      this.directorState = toggleWildfireAutoCycle(
        this.directorState,
        this.prefersReducedMotion ? false : next.autoCycle,
      );
    }

    if (next.tourActive && (!prevTourActive || next.tourStopIndex !== this.tourState.stopIndex)) {
      this.tourState = startGuidedTour(this.tourState, next.tourStopIndex);
      this.isCameraLerping = false;
      this.audioFoley.triggerRadioChime('tour');
    } else if (!next.tourActive && prevTourActive) {
      this.tourState = stopGuidedTour(this.tourState);
    }

    if (!next.tourActive && next.cameraPreset !== prevPreset && next.cameraPreset !== 'tanker') {
      const cfg = STATIC_CAMERA_PRESETS[next.cameraPreset];
      this.targetCamPos.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      this.targetCamLook.set(cfg.target[0], cfg.target[1], cfg.target[2]);
      if (this.runtime.tierProfile.tier === 'balanced-swiftshader') {
        this.camera.position.copy(this.targetCamPos);
        this.controls.target.copy(this.targetCamLook);
        this.controls.update();
        this.isCameraLerping = false;
      } else {
        this.isCameraLerping = true;
      }
    }

    if (next.retardantAnchorXZ !== prevAnchor && next.retardantAnchorXZ !== null) {
      this.dropPulseAge = 1.0;
      this.audioFoley.triggerRetardantDropCue();
    }

    this.syncStateToScene(next, false);
  }

  public resetCamera(): void {
    if (this.tourState.active) {
      this.tourState = stopGuidedTour(this.tourState);
      this.callbacks.onTourStateChange?.(false, this.tourState.stopIndex);
    }
    const cfg = STATIC_CAMERA_PRESETS.hero;
    this.targetCamPos.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    this.targetCamLook.set(cfg.target[0], cfg.target[1], cfg.target[2]);
    if (this.runtime.tierProfile.tier === 'balanced-swiftshader') {
      this.camera.position.copy(this.targetCamPos);
      this.controls.target.copy(this.targetCamLook);
      this.controls.update();
      this.isCameraLerping = false;
    } else {
      this.isCameraLerping = true;
    }
  }

  public dispose(): void {
    const dom = this.runtime.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    this.controls.removeEventListener('start', this.handleOrbitStart);
    this.controls.dispose();
    this.audioFoley.dispose();
    this.livingActors.dispose();
    this.pmrem.dispose();
    this.runtime.dispose();
  }

  private readonly handleOrbitStart = (): void => {
    this.isCameraLerping = false;
    if (this.tourState.active) {
      this.tourState = stopGuidedTour(this.tourState);
      this.callbacks.onTourStateChange?.(false, this.tourState.stopIndex);
    }
  };

  private readonly handlePointerDown = (ev: PointerEvent): void => {
    this.pointerDownPos = [ev.clientX, ev.clientY];
  };

  private readonly handlePointerUp = (ev: PointerEvent): void => {
    const dx = ev.clientX - this.pointerDownPos[0];
    const dy = ev.clientY - this.pointerDownPos[1];
    // Only trigger terrain action on deliberate click (< 6px drag)
    if (Math.hypot(dx, dy) > 6) {
      return;
    }
    const hit = this.raycastTerrain(ev.clientX, ev.clientY);
    if (!hit) return;

    const { x, z } = hit;
    const { localSlopeDeg, elevation } = sampleSierraNormalAndSlope(
      x,
      z,
      this.state.params.slope_deg,
    );
    const [ix, iz] = this.state.ignitionXZ;
    const dWorld = Math.hypot(x - ix, z - iz);
    const standoffM = Math.max(200, Math.min(2000, Math.round((dWorld * METERS_PER_WORLD_UNIT) / 20) * 20));
    // World azimuth: +X = East (90 deg), -Z = North (0 deg)
    const bearingRaw = (Math.atan2(x - ix, -(z - iz)) * 180) / Math.PI;
    const bearingDeg = Math.round(((bearingRaw + 360) % 360) / 5) * 5 % 360;

    this.callbacks.onTerrainClick?.({
      x: Math.round(x * 10) / 10,
      z: Math.round(z * 10) / 10,
      elevation: Math.round(elevation * 10) / 10,
      localSlopeDeg: Math.round(localSlopeDeg),
      standoffM,
      bearingDeg,
    });
  };

  private readonly handlePointerMove = (ev: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverEmitMs < 65) return;
    this.lastHoverEmitMs = now;

    const hit = this.raycastTerrain(ev.clientX, ev.clientY);
    if (!hit) {
      if (this.hoveredAnchorId !== null) {
        this.hoveredAnchorId = null;
        this.callbacks.onHoverCallout?.([]);
      }
      return;
    }

    const anchors = this.buildCalloutAnchors();
    let closestId: string | null = null;
    let closestDist = 11.5;
    for (const a of anchors) {
      const d = Math.hypot(hit.x - a.worldPos[0], hit.z - a.worldPos[2]);
      if (d < closestDist) {
        closestDist = d;
        closestId = a.id;
      }
    }
    this.hoveredAnchorId = closestId;
    if (closestId) {
      const rect = this.runtime.renderer.domElement.getBoundingClientRect();
      const pins = this.calloutManager.projectVisiblePins(
        anchors,
        { hoveredId: closestId, selectedId: null },
        this.camera,
        rect.width,
        rect.height,
      );
      this.callbacks.onHoverCallout?.(pins);
    } else {
      this.callbacks.onHoverCallout?.([]);
    }
  };

  private readonly handlePointerLeave = (): void => {
    if (this.hoveredAnchorId !== null) {
      this.hoveredAnchorId = null;
      this.callbacks.onHoverCallout?.([]);
    }
  };

  private raycastTerrain(clientX: number, clientY: number): THREE.Vector3 | null {
    const dom = this.runtime.renderer.domElement;
    const rect = dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.runtime.scratch.vec2A.set(ndcX, ndcY);
    this.runtime.scratch.raycaster.setFromCamera(this.runtime.scratch.vec2A, this.camera);
    const hits = this.runtime.scratch.raycaster.intersectObject(this.terrainMesh, false);
    return hits.length > 0 ? hits[0].point : null;
  }

  private buildCalloutAnchors(): CalloutAnchor[] {
    const slope = this.state.params.slope_deg;
    const [ix, iz] = this.state.ignitionXZ;
    const [wx, wz] = WUI_VILLAGE_CENTER_XZ;
    const [lx, lz] = LOOKOUT_PEAK_XZ;
    return [
      {
        id: 'ignition',
        worldPos: [ix, sampleSierraElevation(ix, iz, slope) + 2.5, iz],
        title: 'Ignition Origin',
        subtitle: `ROS ${this.state.sim.rate_of_spread_m_min.toFixed(1)} m/min | L/B ${this.state.sim.length_to_breadth_ratio.toFixed(2)}`,
        badge: this.state.params.fuel_model_id.split('_')[0],
      },
      {
        id: 'retardant',
        worldPos: [
          this.retCenterXZ.x,
          sampleSierraElevation(this.retCenterXZ.x, this.retCenterXZ.y, slope) + 2.8,
          this.retCenterXZ.y,
        ],
        title: 'Phos-Chek LC95A Line',
        subtitle: `Level ${this.state.params.retardant_coverage_level} | Standoff ${this.state.params.retardant_drop_distance_m}m`,
        badge: this.state.params.retardant_deployed ? 'ACTIVE' : 'OFF',
      },
      {
        id: 'wui',
        worldPos: [wx, sampleSierraElevation(wx, wz, slope) + 3.0, wz],
        title: 'Sierra Pine WUI Village',
        subtitle: '12 Timber Residences | Evac Priority Sector',
        badge: 'WUI',
      },
      {
        id: 'lookout',
        worldPos: [lx, sampleSierraElevation(lx, lz, slope) + 7.2, lz],
        title: 'Sierra Ridge Lookout',
        subtitle: 'Air Attack Optical & FLIR Relay Station',
        badge: 'OBS',
      },
      {
        id: 'command_post',
        worldPos: [
          COMMAND_POST_XZ[0],
          sampleSierraElevation(COMMAND_POST_XZ[0], COMMAND_POST_XZ[1], slope) + 5.6,
          COMMAND_POST_XZ[1],
        ],
        title: 'Mobile Doppler Radar Rig',
        subtitle: 'USFS X-Band Fire-Weather Dish | Live Rothermel Uplink',
        badge: 'RADAR',
      },
      {
        id: 'fireline_dozer',
        worldPos: [
          this.choreoFrame.dozer.x,
          this.choreoFrame.dozer.y + 3.2,
          this.choreoFrame.dozer.z,
        ],
        title: 'Autonomous Fire-Line Dozer',
        subtitle: 'Robotic Tracked Crawler | Mineral-Earth Firebreak',
        badge: 'DOZER',
      },
    ];
  }

  private generateConiferSites(count: number): void {
    const rng = seededRand(202612);
    const dozerMidX = (DOZER_CORRIDOR_START_XZ[0] + DOZER_CORRIDOR_END_XZ[0]) * 0.5;
    const dozerMidZ = (DOZER_CORRIDOR_START_XZ[1] + DOZER_CORRIDOR_END_XZ[1]) * 0.5;
    let attempts = 0;
    while (this.coniferSites.length < count && attempts < count * 8) {
      attempts += 1;
      const x = (rng() - 0.5) * (TERRAIN_WORLD_SIZE - 16);
      const z = (rng() - 0.5) * (TERRAIN_WORLD_SIZE - 16);

      // Keep clear of creek channel center, WUI village bench, lookout tower apex, Radar Rig & Dozer corridor
      if (sampleCreekDistance(x, z) < 3.4) continue;
      if (Math.hypot(x - WUI_VILLAGE_CENTER_XZ[0], z - WUI_VILLAGE_CENTER_XZ[1]) < 10.5) continue;
      if (Math.hypot(x - LOOKOUT_PEAK_XZ[0], z - LOOKOUT_PEAK_XZ[1]) < 5.5) continue;
      if (Math.hypot(x - COMMAND_POST_XZ[0], z - COMMAND_POST_XZ[1]) < 10.2) continue;
      if (Math.hypot(x - dozerMidX, z - dozerMidZ) < 6.8) continue;
      // Clear Hero Camera foreground sightline corridor toward the Mobile Doppler Radar Rig & Dozer
      if (Math.hypot(x - -13.0, z - 28.5) < 7.5) continue;

      const { localSlopeDeg } = sampleSierraNormalAndSlope(x, z, 16);
      if (localSlopeDeg > 33) continue;

      this.coniferSites.push({
        x,
        z,
        scale: 0.72 + rng() * 0.78,
        rotY: rng() * Math.PI * 2,
        hueShift: (rng() - 0.5) * 0.14,
      });
    }
  }

  private generateWuiVillageSites(): void {
    const [cx, cz] = WUI_VILLAGE_CENTER_XZ;
    const offsets: readonly [number, number, number, number][] = [
      [-6.5, -3.5, 0.42, 1.05],
      [-3.2, -5.2, 0.35, 0.95],
      [0.6, -4.6, 0.62, 1.12],
      [4.2, -3.0, 0.25, 0.98],
      [-5.6, 0.8, 0.78, 1.02],
      [-1.8, -0.4, 0.45, 1.18],
      [2.4, 0.6, 0.52, 0.96],
      [6.0, 1.2, 0.18, 1.04],
      [-3.8, 4.4, 0.68, 0.92],
      [0.2, 4.2, 0.38, 1.08],
      [4.0, 4.6, 0.55, 0.94],
      [-0.8, -7.8, 0.48, 1.00],
    ];
    for (const [ox, oz, rotY, scale] of offsets) {
      this.wuiCoords.push({ x: cx + ox, z: cz + oz, rotY, scale });
    }
  }

  private generateBoulderSites(count: number): void {
    const rng = seededRand(44881);
    let attempts = 0;
    while (this.boulderCoords.length < count && attempts < count * 4) {
      attempts += 1;
      const alongCreek = this.boulderCoords.length < 20;
      const x = alongCreek
        ? (rng() - 0.5) * (TERRAIN_WORLD_SIZE - 20)
        : (rng() - 0.5) * (TERRAIN_WORLD_SIZE - 14);
      const creekZ = 6.5 + x * 0.42 + Math.sin(x * 0.085 + 0.4) * 7.5 + Math.cos(x * 0.04) * 3.2;
      const z = alongCreek
        ? creekZ + (rng() > 0.5 ? 1 : -1) * (2.6 + rng() * 3.8)
        : (rng() - 0.5) * (TERRAIN_WORLD_SIZE - 14);
      if (Math.hypot(x - COMMAND_POST_XZ[0], z - COMMAND_POST_XZ[1]) < 8.5) continue;
      if (
        Math.hypot(
          x - (DOZER_CORRIDOR_START_XZ[0] + DOZER_CORRIDOR_END_XZ[0]) * 0.5,
          z - (DOZER_CORRIDOR_START_XZ[1] + DOZER_CORRIDOR_END_XZ[1]) * 0.5,
        ) < 6.0
      ) {
        continue;
      }
      this.boulderCoords.push({
        x,
        z,
        sx: 0.75 + rng() * 1.45,
        sy: 0.48 + rng() * 0.95,
        sz: 0.75 + rng() * 1.45,
        rotY: rng() * Math.PI * 2,
      });
    }
  }

  private buildCreekRibbonGeometry(slopeDeg: number): THREE.BufferGeometry {
    const segs = 64;
    const width = 3.2;
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const frac = i / segs;
      const x = (frac - 0.5) * (TERRAIN_WORLD_SIZE - 8);
      const zCenter = 6.5 + x * 0.42 + Math.sin(x * 0.085 + 0.4) * 7.5 + Math.cos(x * 0.04) * 3.2;
      const yC = sampleSierraElevation(x, zCenter, slopeDeg) + 0.24;

      const idx0 = i * 2 * 3;
      positions[idx0] = x;
      positions[idx0 + 1] = yC;
      positions[idx0 + 2] = zCenter - width * 0.5;

      positions[idx0 + 3] = x;
      positions[idx0 + 4] = yC;
      positions[idx0 + 5] = zCenter + width * 0.5;

      const uIdx = i * 2 * 2;
      uvs[uIdx] = frac * 8;
      uvs[uIdx + 1] = 0;
      uvs[uIdx + 2] = frac * 8;
      uvs[uIdx + 3] = 1;

      if (i < segs) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private placeTerrainProps(slopeDeg: number): void {
    // 1. Place conifers
    for (let i = 0; i < this.coniferSites.length; i++) {
      const s = this.coniferSites[i];
      const y = sampleSierraElevation(s.x, s.z, slopeDeg) - 0.15;
      this.scratchDummy.position.set(s.x, y, s.z);
      this.scratchDummy.rotation.set(0, s.rotY, 0);
      this.scratchDummy.scale.set(s.scale, s.scale, s.scale);
      this.scratchDummy.updateMatrix();
      this.coniferTrunkMesh.setMatrixAt(i, this.scratchDummy.matrix);
      this.coniferCrownMesh.setMatrixAt(i, this.scratchDummy.matrix);
    }
    this.coniferTrunkMesh.instanceMatrix.needsUpdate = true;
    this.coniferCrownMesh.instanceMatrix.needsUpdate = true;

    // 2. Place WUI cabins & lookout tower
    for (let i = 0; i < this.wuiCoords.length; i++) {
      const c = this.wuiCoords[i];
      const y = sampleSierraElevation(c.x, c.z, slopeDeg) - 0.12;
      this.scratchDummy.position.set(c.x, y, c.z);
      this.scratchDummy.rotation.set(0, c.rotY, 0);
      this.scratchDummy.scale.set(c.scale, c.scale, c.scale);
      this.scratchDummy.updateMatrix();
      this.wuiWallMesh.setMatrixAt(i, this.scratchDummy.matrix);
      this.wuiRoofMesh.setMatrixAt(i, this.scratchDummy.matrix);
      this.wuiWinMesh.setMatrixAt(i, this.scratchDummy.matrix);
    }
    this.wuiWallMesh.instanceMatrix.needsUpdate = true;
    this.wuiRoofMesh.instanceMatrix.needsUpdate = true;
    this.wuiWinMesh.instanceMatrix.needsUpdate = true;

    const [lx, lz] = LOOKOUT_PEAK_XZ;
    this.lookoutTower.position.set(lx, sampleSierraElevation(lx, lz, slopeDeg) - 0.2, lz);
    this.livingActors.seatCommandPostOnTerrain(slopeDeg);

    // 3. Place granite boulders embedded firmly into canyon slopes & creek banks
    for (let i = 0; i < this.boulderCoords.length; i++) {
      const b = this.boulderCoords[i];
      const y = sampleSierraElevation(b.x, b.z, slopeDeg) - b.sy * 0.22;
      this.scratchDummy.position.set(b.x, y, b.z);
      this.scratchDummy.rotation.set(b.rotY * 0.3, b.rotY, 0.2);
      this.scratchDummy.scale.set(b.sx, b.sy, b.sz);
      this.scratchDummy.updateMatrix();
      this.boulderMesh.setMatrixAt(i, this.scratchDummy.matrix);
    }
    this.boulderMesh.instanceMatrix.needsUpdate = true;
  }

  private computeFireWorldMetrics(st: SierraCanyonState): {
    headWorld: number;
    headUncontWorld: number;
    backWorld: number;
    lbRatio: number;
    flameHeightWorld: number;
    retDistWorld: number;
    retHalfLen: number;
    spottingWorld: number;
    byramNorm: number;
  } {
    const inst = evaluateSpreadAtMinute(st.sim, st.params, st.forecastMinute);
    // Smooth perceptual mapping keeping canyon view dramatic across 10..240 min
    const toWorld = (m: number) => Math.min(48.0, m / METERS_PER_WORLD_UNIT);
    const headWorld = st.sim.extinguished ? 0.4 : Math.max(2.6, toWorld(inst.headContainedM));
    const headUncontWorld = st.sim.extinguished ? 0.4 : Math.max(2.6, toWorld(inst.headUncontainedM));
    const backWorld = st.sim.extinguished ? 0.4 : Math.max(1.8, toWorld(inst.backContainedM));
    const lbRatio = Math.max(1.0, st.sim.length_to_breadth_ratio);
    const flameHeightWorld = st.sim.extinguished
      ? 0.0
      : Math.max(1.3, Math.min(7.2, st.sim.flame_length_m * 0.92));
    const retDistWorld = Math.max(4.5, Math.min(44.0, st.params.retardant_drop_distance_m / METERS_PER_WORLD_UNIT));
    const aEst = 0.5 * (Math.max(headUncontWorld, retDistWorld) + backWorld);
    const retHalfLen = Math.max(10.5, Math.min(26.0, (aEst / lbRatio) * 1.48));
    const spottingWorld = Math.min(30.0, st.sim.spotting_distance_m / METERS_PER_WORLD_UNIT);
    const byramNorm = Math.min(1.0, st.sim.byram_intensity_kw_m / 11000.0);

    return {
      headWorld,
      headUncontWorld,
      backWorld,
      lbRatio,
      flameHeightWorld,
      retDistWorld,
      retHalfLen,
      spottingWorld,
      byramNorm,
    };
  }

  private syncStateToScene(st: SierraCanyonState, forceRebuild: boolean): void {
    const slope = st.params.slope_deg;
    const isFlir = st.overlayMode === 'flir';

    // 1. Update SkyDiurnalPMREM & Smoke-Haze Atmosphere
    const effectiveHours = isFlir ? 21.2 : st.timeOfDayHours;
    const smokeAmt = st.sim.extinguished ? 0.15 : 0.42 + Math.min(0.48, st.sim.byram_intensity_kw_m / 12000);
    const atmo = evaluateWildfireAtmosphere(effectiveHours, smokeAmt, 'summer');
    this.pmrem.applyToScene(this.scene, this.runtime.renderer, effectiveHours, 'summer', {
      sunLight: this.sunLight,
      hemiLight: this.hemiLight,
      sunDistance: 120,
    });
    updateSkyUniforms(this.skyMat, atmo, 0);

    // 2. Rebuild terrain mesh & prop elevations ONLY if slope_deg changed
    if (forceRebuild || Math.abs(slope - this.lastSlopeRendered) > 0.15) {
      updateSierraTerrainGeometry(this.terrainGeo, slope);
      const nextCreek = this.buildCreekRibbonGeometry(slope);
      this.creekMesh.geometry.dispose();
      this.creekMesh.geometry = nextCreek;
      this.placeTerrainProps(slope);
      this.lastSlopeRendered = slope;
      this.runtime.invalidateShadows();
    }

    // 3. Wind & Retardant Barrier Geometry Vectors
    const azRad = (st.params.wind_azimuth_deg * Math.PI) / 180;
    const ux = Math.sin(azRad);
    const uz = -Math.cos(azRad);
    this.windDirXZ.set(ux, uz);

    const [ix, iz] = st.ignitionXZ;
    const fm = this.computeFireWorldMetrics(st);

    if (st.retardantAnchorXZ) {
      this.retCenterXZ.set(st.retardantAnchorXZ[0], st.retardantAnchorXZ[1]);
      // Tangent perpendicular to vector from ignition to clicked ridge point
      const dx = st.retardantAnchorXZ[0] - ix;
      const dz = st.retardantAnchorXZ[1] - iz;
      const len = Math.hypot(dx, dz) || 1;
      this.retTangentXZ.set(-dz / len, dx / len);
    } else {
      this.retCenterXZ.set(ix + ux * fm.retDistWorld, iz + uz * fm.retDistWorld);
      this.retTangentXZ.set(-uz, ux);
    }

    const retWidth = 1.9 + (st.params.retardant_coverage_level / 8) * 1.45;
    const covNorm = st.params.retardant_coverage_level / 8.0;

    // 4. Update TerrainSplatFogGLSL uniforms
    const tu = this.terrainMat.uniforms;
    (tu.uSunDirection.value as THREE.Vector3).set(
      atmo.sunDirection[0],
      atmo.sunDirection[1],
      atmo.sunDirection[2],
    );
    (tu.uSunColor.value as THREE.Color).set(atmo.sunColorHex);
    (tu.uAmbientSky.value as THREE.Color).set(atmo.ambientSkyHex);
    (tu.uAmbientGround.value as THREE.Color).set(atmo.ambientGroundHex);
    (tu.uHorizonColor.value as THREE.Color).set(atmo.horizonColorHex);
    tu.uFogDensity.value = atmo.fogDensity;
    tu.uNightFactor.value = atmo.nightFactor;
    (tu.uIgnitionXZ.value as THREE.Vector2).set(ix, iz);
    (tu.uWindDir.value as THREE.Vector2).copy(this.windDirXZ);
    tu.uFireHead.value = fm.headWorld;
    tu.uFireHeadUncont.value = fm.headUncontWorld;
    tu.uFireBack.value = fm.backWorld;
    tu.uLbRatio.value = fm.lbRatio;
    tu.uByramNorm.value = fm.byramNorm;
    tu.uExtinguished.value = st.sim.extinguished ? 1.0 : 0.0;
    tu.uRetardantActive.value = st.params.retardant_deployed ? 1.0 : 0.0;
    tu.uRetardantDist.value = fm.retDistWorld;
    (tu.uRetardantCenter.value as THREE.Vector2).copy(this.retCenterXZ);
    (tu.uRetardantTangent.value as THREE.Vector2).copy(this.retTangentXZ);
    tu.uRetardantHalfLen.value = fm.retHalfLen;
    tu.uRetardantWidth.value = retWidth;
    tu.uRetardantCoverageNorm.value = covNorm;
    tu.uSpottingRadius.value = fm.spottingWorld;
    tu.uOverlayMode.value = OVERLAY_MODE_INDEX[st.overlayMode];
    tu.uContourStrength.value = st.overlayMode === 'byram' || st.overlayMode === 'flir' ? 0.95 : 0.45;

    // 5. Update WildfireFrontGLSL uniforms
    const fu = this.flameMat.uniforms;
    this.baseFlameHeightWorld = fm.flameHeightWorld;
    this.baseWindLean = Math.min(0.65, st.params.wind_speed_kmh / 72.0);
    this.cachedHeadWorld = fm.headWorld;
    this.cachedLbRatio = fm.lbRatio;
    this.cachedRetHalfLen = fm.retHalfLen;
    this.cachedSpottingWorld = fm.spottingWorld;
    this.cachedByramNorm = fm.byramNorm;
    fu.uFlameHeight.value = fm.flameHeightWorld;
    (fu.uWindDir.value as THREE.Vector2).copy(this.windDirXZ);
    fu.uWindLean.value = this.baseWindLean;
    fu.uByramNorm.value = fm.byramNorm;
    fu.uExtinguished.value = st.sim.extinguished ? 1.0 : 0.0;
    fu.uRetardantActive.value = st.params.retardant_deployed ? 1.0 : 0.0;
    (fu.uRetardantCenter.value as THREE.Vector2).copy(this.retCenterXZ);
    (fu.uRetardantTangent.value as THREE.Vector2).copy(this.retTangentXZ);
    fu.uRetardantHalfLen.value = fm.retHalfLen;
    fu.uRetardantWidth.value = retWidth;
    fu.uRetardantCoverageNorm.value = covNorm;
    fu.uOverlayMode.value = OVERLAY_MODE_INDEX[st.overlayMode];

    // 6. Position & Terrain-Normal-Align Ignition Origin & Phos-Chek Anchor Reticles (zero slope clipping!)
    const ignSurf = sampleSierraNormalAndSlope(ix, iz, slope);
    this.runtime.scratch.vec3A.set(0, 1, 0);
    this.runtime.scratch.vec3B.set(ignSurf.normal[0], ignSurf.normal[1], ignSurf.normal[2]);
    this.ignitionBeacon.quaternion.setFromUnitVectors(
      this.runtime.scratch.vec3A,
      this.runtime.scratch.vec3B,
    );
    this.ignitionBeacon.position.set(
      ix + ignSurf.normal[0] * 0.24,
      ignSurf.elevation + ignSurf.normal[1] * 0.24,
      iz + ignSurf.normal[2] * 0.24,
    );

    this.dropReticle.visible = st.params.retardant_deployed;
    const retSurf = sampleSierraNormalAndSlope(this.retCenterXZ.x, this.retCenterXZ.y, slope);
    this.runtime.scratch.vec3B.set(retSurf.normal[0], retSurf.normal[1], retSurf.normal[2]);
    this.dropReticle.quaternion.setFromUnitVectors(
      this.runtime.scratch.vec3A,
      this.runtime.scratch.vec3B,
    );
    this.dropReticle.position.set(
      this.retCenterXZ.x + retSurf.normal[0] * 0.26,
      retSurf.elevation + retSurf.normal[1] * 0.26,
      this.retCenterXZ.y + retSurf.normal[2] * 0.26,
    );

    // Sync Phos-Chek slurry drop shader overlay mode & Living World containment ridge geometry
    this.dropCurtainMat.uniforms.uOverlayMode.value = OVERLAY_MODE_INDEX[st.overlayMode];
    this.livingActors.syncContainmentRidgeGeometry(
      this.retCenterXZ.x,
      this.retCenterXZ.y,
      this.retTangentXZ.x,
      this.retTangentXZ.y,
      this.windDirXZ.x,
      this.windDirXZ.y,
      fm.retHalfLen,
      slope,
    );

    // 7. Dirty-checked Fire Curtain, Conifer Thermal Tinting, & Wind Streamlines rebuild
    const fireSig = [
      slope.toFixed(1),
      ix.toFixed(1),
      iz.toFixed(1),
      st.params.wind_azimuth_deg.toFixed(0),
      fm.headWorld.toFixed(2),
      fm.backWorld.toFixed(2),
      fm.lbRatio.toFixed(2),
      fm.flameHeightWorld.toFixed(2),
      st.params.retardant_deployed ? '1' : '0',
      this.retCenterXZ.x.toFixed(1),
      this.retCenterXZ.y.toFixed(1),
      st.overlayMode,
      st.sim.extinguished ? 'X' : 'A',
    ].join('|');

    if (forceRebuild || fireSig !== this.lastFireSignature) {
      this.lastFireSignature = fireSig;
      this.rebuildFlameCurtainGeometry(this.outerFlameGeo, ix, iz, fm.headWorld, fm.backWorld, fm.lbRatio, fm.flameHeightWorld, 1.0, slope);
      this.rebuildFlameCurtainGeometry(this.innerFlameGeo, ix, iz, fm.headWorld, fm.backWorld, fm.lbRatio, fm.flameHeightWorld * 0.78, 0.84, slope);
      this.recolorConifers(ix, iz, fm.headWorld, fm.backWorld, fm.lbRatio, fm.retHalfLen, retWidth, st);
      this.rebuildWindStreamlines(slope);
    }

    this.dropCurtainMesh.visible = st.params.retardant_deployed && !st.sim.extinguished;
    this.flameOuterMesh.visible = !st.sim.extinguished;
    this.flameInnerMesh.visible = !st.sim.extinguished;
    this.emberMesh.visible = !st.sim.extinguished;
    this.smokeMesh.visible = false;
    this.windStreamMat.uniforms.uOpacity.value =
      st.overlayMode === 'spotting' || st.overlayMode === 'byram' ? 0.56 : 0.22;

    // 8. Live-refresh active hover callout so standoff/fuel/ROS changes immediately update label!
    if (this.hoveredAnchorId !== null) {
      const rect = this.runtime.renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const pins = this.calloutManager.projectVisiblePins(
          this.buildCalloutAnchors(),
          { hoveredId: this.hoveredAnchorId, selectedId: null },
          this.camera,
          rect.width,
          rect.height,
        );
        this.callbacks.onHoverCallout?.(pins);
      }
    }
  }

  private rebuildFlameCurtainGeometry(
    geo: THREE.PlaneGeometry,
    ix: number,
    iz: number,
    headWorld: number,
    backWorld: number,
    lbRatio: number,
    flameHeight: number,
    radialScale: number,
    slopeDeg: number,
  ): void {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const ux = this.windDirXZ.x;
    const uz = this.windDirXZ.y;
    const px = -uz;
    const pz = ux;

    const a = Math.max(0.5, 0.5 * (headWorld + backWorld) * radialScale);
    const b = Math.max(0.45, a / lbRatio);
    const cShift = 0.5 * (headWorld - backWorld) * radialScale;

    const cols = this.flameSegsU + 1;
    const rows = this.flameSegsV + 1;

    for (let r = 0; r < rows; r++) {
      // PlaneGeometry v=1 at top, v=0 at bottom -> invert so row 0 is base, row=flameSegsV is top
      const vFrac = 1.0 - r / this.flameSegsV;
      for (let c = 0; c < cols; c++) {
        const uFrac = c / this.flameSegsU;
        const theta = uFrac * Math.PI * 2;
        const along = cShift + a * Math.cos(theta);
        const across = b * Math.sin(theta);
        const wx = Math.max(-TERRAIN_HALF_SIZE + 2, Math.min(TERRAIN_HALF_SIZE - 2, ix + along * ux + across * px));
        const wz = Math.max(-TERRAIN_HALF_SIZE + 2, Math.min(TERRAIN_HALF_SIZE - 2, iz + along * uz + across * pz));
        const groundY = sampleSierraElevation(wx, wz, slopeDeg) - 0.15;

        // Tallest flames at advancing head (cos(theta) near +1), shorter backing flames at rear
        const headWeight = 0.45 + 0.55 * (0.5 + 0.5 * Math.cos(theta));
        const wy = groundY + vFrac * flameHeight * headWeight;

        const idx = r * cols + c;
        pos.setXYZ(idx, wx, wy, wz);
      }
    }
    pos.needsUpdate = true;
    geo.computeBoundingSphere();
  }

  private recolorConifers(
    ix: number,
    iz: number,
    headWorld: number,
    backWorld: number,
    lbRatio: number,
    retHalfLen: number,
    retWidth: number,
    st: SierraCanyonState,
  ): void {
    const ux = this.windDirXZ.x;
    const uz = this.windDirXZ.y;
    const px = -uz;
    const pz = ux;
    const a = Math.max(0.5, 0.5 * (headWorld + backWorld));
    const b = Math.max(0.45, a / lbRatio);
    const cShift = 0.5 * (headWorld - backWorld);
    const isFlir = st.overlayMode === 'flir';

    const rtx = this.retTangentXZ.x;
    const rtz = this.retTangentXZ.y;
    let rnx = -rtz;
    let rnz = rtx;
    if (rnx * ux + rnz * uz < 0) {
      rnx = -rnx;
      rnz = -rnz;
    }

    for (let i = 0; i < this.coniferSites.length; i++) {
      const s = this.coniferSites[i];
      const rx = s.x - ix;
      const rz = s.z - iz;
      const along = rx * ux + rz * uz;
      const across = rx * px + rz * pz;
      const ellip = Math.hypot((along - cShift) / a, across / b);

      // Retardant overspray check
      const rdx = s.x - this.retCenterXZ.x;
      const rdz = s.z - this.retCenterXZ.y;
      const rTang = rdx * rtx + rdz * rtz;
      const rNorm = rdx * rnx + rdz * rnz;
      const tangFrac = Math.max(-1.4, Math.min(1.4, rTang / Math.max(retHalfLen, 1)));
      const arcBow = -0.14 * retHalfLen * tangFrac * tangFrac;
      const inRetardant =
        st.params.retardant_deployed &&
        Math.abs(rTang) < retHalfLen * 1.05 &&
        Math.abs(rNorm - arcBow) < retWidth * 1.15;

      if (isFlir) {
        if (!st.sim.extinguished && ellip < 1.12 && ellip > 0.72) {
          this.scratchColor.copy(this.scratchFlirHot);
        } else {
          this.scratchColor.copy(this.scratchFlirCold);
        }
      } else if (inRetardant) {
        this.scratchColor.copy(this.scratchPhosTint);
      } else if (!st.sim.extinguished && ellip < 0.92) {
        this.scratchColor.copy(this.scratchCharColor);
      } else if (!st.sim.extinguished && ellip < 1.16) {
        this.scratchColor.copy(this.scratchBaseGreen).lerp(this.scratchEmberTint, 0.72);
      } else {
        this.scratchColor.copy(this.scratchBaseGreen);
        this.scratchColor.offsetHSL(s.hueShift * 0.25, s.hueShift * 0.3, s.hueShift * 0.2);
      }
      this.coniferCrownMesh.setColorAt(i, this.scratchColor);
    }

    if (this.coniferCrownMesh.instanceColor) {
      this.coniferCrownMesh.instanceColor.needsUpdate = true;
    }
  }

  private rebuildWindStreamlines(slopeDeg: number): void {
    const ux = this.windDirXZ.x;
    const uz = this.windDirXZ.y;
    const px = -uz;
    const pz = ux;

    for (let s = 0; s < this.windStreamMeshes.length; s++) {
      const lateralOffset = (s - 1.5) * 16.5;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 12; k++) {
        const along = -42 + (k / 12) * 84;
        const x = Math.max(-TERRAIN_HALF_SIZE + 4, Math.min(TERRAIN_HALF_SIZE - 4, along * ux + lateralOffset * px));
        const z = Math.max(-TERRAIN_HALF_SIZE + 4, Math.min(TERRAIN_HALF_SIZE - 4, along * uz + lateralOffset * pz));
        const y = sampleSierraElevation(x, z, slopeDeg) + 11.2 + Math.sin(k * 0.55 + s) * 1.1;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const nextGeo = new THREE.TubeGeometry(curve, 28, 0.075, 4, false);
      this.windStreamMeshes[s].geometry.dispose();
      this.windStreamMeshes[s].geometry = nextGeo;
    }
  }

  private readonly onFrame = (dt: number, elapsedSec: number): void => {
    const st = this.state;
    const motionScale = this.prefersReducedMotion ? 0.25 : 1.0;
    const effectiveDt = dt * motionScale;
    const animTime = st.isPlaying ? elapsedSec * motionScale : 1.85;
    const slope = st.params.slope_deg;

    // 0. Advance Wave 18 Living World Activity Director (clamped dt <= 0.05s, zero alloc!)
    const phaseAdvanced = stepWildfireDirectorInPlace(
      this.directorState,
      effectiveDt,
      st.isPlaying,
    );
    if (phaseAdvanced) {
      this.callbacks.onActivityPhaseChange?.(this.directorState.phase);
      this.audioFoley.triggerRadioChime(this.directorState.phase === 'airtanker' ? 'drop' : 'phase');
    }

    // 0b. Advance Wave 19E 4-Stop Guided Cinematic Camera Tour (zero alloc!)
    const tourAdvanced = stepGuidedTourInPlace(this.tourState, effectiveDt, st.isPlaying);
    if (tourAdvanced) {
      const stopSpec = getGuidedTourStopSpec(this.tourState.stopIndex);
      this.callbacks.onTourStateChange?.(true, this.tourState.stopIndex);
      this.audioFoley.triggerRadioChime('tour');
      if (stopSpec.id === 'airtanker_drop' && this.directorState.phase !== 'airtanker') {
        this.directorState = setWildfireDirectorPhase(this.directorState, 'airtanker', false);
        this.directorState.phaseBlend = 0.55;
        this.callbacks.onActivityPhaseChange?.('airtanker');
        this.audioFoley.triggerRetardantDropCue();
      } else if (stopSpec.id === 'heli_lidar' && this.directorState.phase === 'line_held') {
        this.directorState = setWildfireDirectorPhase(this.directorState, 'recon', false);
        this.directorState.phaseBlend = 0.55;
        this.callbacks.onActivityPhaseChange?.('recon');
      }
    }

    // Mutate pre-allocated choreography context & evaluate all actor kinematics in place
    this.choreoCtx.retCenterX = this.retCenterXZ.x;
    this.choreoCtx.retCenterZ = this.retCenterXZ.y;
    this.choreoCtx.retTangentX = this.retTangentXZ.x;
    this.choreoCtx.retTangentZ = this.retTangentXZ.y;
    this.choreoCtx.windDirX = this.windDirXZ.x;
    this.choreoCtx.windDirZ = this.windDirXZ.y;
    this.choreoCtx.ignitionX = st.ignitionXZ[0];
    this.choreoCtx.ignitionZ = st.ignitionXZ[1];
    this.choreoCtx.retHalfLen = this.cachedRetHalfLen;
    this.choreoCtx.headWorld = this.cachedHeadWorld;
    this.choreoCtx.slopeDeg = slope;

    const frame = evaluateWildfireChoreography(this.directorState, this.choreoCtx, this.choreoFrame);
    const env = frame.environment;
    const ak = frame.airtanker;

    // 1. Update shader time & Living World phase response uniforms (0 allocations!)
    this.skyMat.uniforms.uTime.value = animTime;
    this.terrainMat.uniforms.uTime.value = animTime;
    this.flameMat.uniforms.uTime.value = animTime;
    this.dropCurtainMat.uniforms.uTime.value = animTime;

    const baseExtinguished = st.sim.extinguished ? 1.0 : 0.0;
    const effectiveExtinguished = Math.max(baseExtinguished, env.extinguishBlend);
    this.terrainMat.uniforms.uExtinguished.value = effectiveExtinguished;
    this.flameMat.uniforms.uExtinguished.value = effectiveExtinguished;
    this.flameMat.uniforms.uFlameHeight.value = this.baseFlameHeightWorld * env.flameScale;
    this.flameMat.uniforms.uWindLean.value = Math.min(
      0.82,
      this.baseWindLean * (0.75 + 0.35 * env.windBoostFactor),
    );
    this.flameOuterMesh.visible = !st.sim.extinguished && env.flameScale > 0.08;
    this.flameInnerMesh.visible = !st.sim.extinguished && env.flameScale > 0.12;

    // Wind streamline intensity & Santa Ana gust amber shift
    const isWindGust = frame.phase === 'wind_gust';
    const baseWindOpacity =
      st.overlayMode === 'spotting' || st.overlayMode === 'byram' ? 0.56 : 0.24;
    this.windStreamMat.uniforms.uOpacity.value = isWindGust
      ? 0.72
      : frame.phase === 'line_held'
        ? 0.14
        : baseWindOpacity;
    if (this.windStreamMat.uniforms.uPrimaryColor) {
      (this.windStreamMat.uniforms.uPrimaryColor.value as THREE.Color).copy(
        isWindGust ? this.scratchWindAmber : this.scratchWindCyan,
      );
    }
    if (this.windStreamMat.uniforms.uAccentColor) {
      (this.windStreamMat.uniforms.uAccentColor.value as THREE.Color).copy(
        isWindGust ? this.scratchWindEmber : this.scratchWindAmber,
      );
    }
    updateVolumetricFieldUniforms(
      this.windStreamMat,
      animTime * (0.65 + (st.params.wind_speed_kmh / 45.0) * env.windBoostFactor),
    );

    // 2. Animate sculpted CAL FIRE DC-10 VLAT + anti-collision beacons
    const vlatX = ak.x;
    const vlatY = ak.y;
    const vlatZ = ak.z;
    const vx = ak.vx;
    const vz = ak.vz;

    this.vlatWorldPos.set(vlatX, vlatY, vlatZ);
    this.vlatGroup.position.copy(this.vlatWorldPos);
    this.vlatGroup.rotation.set(ak.pitch, ak.yaw, ak.bankRoll);
    this.vlatStrobeKit.beaconMat.color
      .copy(this.scratchBeaconOff)
      .lerp(this.scratchBeaconOn, ak.strobePulse);

    // 3. Position vivid Crimson-Orange Phos-Chek Fire Retardant Drop Curtain cascading below VLAT
    const dropActive =
      (st.params.retardant_deployed || frame.phase === 'airtanker') &&
      ak.retardantDropStrength > 0.08 &&
      effectiveExtinguished < 0.75;
    this.dropCurtainMesh.visible = dropActive;
    if (dropActive) {
      const dropStr = ak.retardantDropStrength;
      const isAirtankerHero = frame.phase === 'airtanker';
      (this.dropCurtainMat.uniforms.uCoreColor.value as THREE.Color).copy(
        isAirtankerHero ? this.scratchPhosCoreDrop : this.scratchPhosCoreStd,
      );
      (this.dropCurtainMat.uniforms.uEdgeColor.value as THREE.Color).copy(
        isAirtankerHero ? this.scratchPhosEdgeDrop : this.scratchPhosEdgeStd,
      );
      this.dropCurtainMat.uniforms.uOpacity.value = Math.min(0.95, 0.24 + dropStr * 0.72);

      const posAttr = this.dropCurtainGeo.attributes.position as THREE.BufferAttribute;
      const cols = 25;
      const rows = 7;
      const speedLen = Math.hypot(vx, vz) || 1;
      const backX = -vx / speedLen;
      const backZ = -vz / speedLen;
      const curtainTrailLen = isAirtankerHero ? 25.0 : 18.0;

      for (let r = 0; r < rows; r++) {
        const dropFrac = r / (rows - 1);
        for (let c = 0; c < cols; c++) {
          const trailFrac = c / (cols - 1);
          const trailDist = trailFrac * curtainTrailLen;
          const drift = dropFrac * dropFrac * (2.6 * env.windBoostFactor);
          const px = vlatX + backX * trailDist + this.windDirXZ.x * drift;
          const pz = vlatZ + backZ * trailDist + this.windDirXZ.y * drift;
          const gY = sampleSierraElevation(
            Math.max(-TERRAIN_HALF_SIZE + 2, Math.min(TERRAIN_HALF_SIZE - 2, px)),
            Math.max(-TERRAIN_HALF_SIZE + 2, Math.min(TERRAIN_HALF_SIZE - 2, pz)),
            slope,
          );
          const curtainTopY = vlatY - 0.85 - trailFrac * trailFrac * 2.1;
          const y = curtainTopY * (1 - dropFrac) + (gY + 0.25) * dropFrac;
          posAttr.setXYZ(r * cols + c, px, y, pz);
        }
      }
      posAttr.needsUpdate = true;
    }

    // 4. Update Wave 21B Non-Human Living World Actors (Bell-412 + LiDAR + Doppler Radar Truck + Fire-Line Dozer + Uplinks + Emerald Crown)
    this.livingActors.update(
      frame,
      animTime,
      effectiveDt,
      slope,
      st.params.retardant_deployed || frame.phase === 'airtanker',
    );

    // 5. Animate 160 Instanced Buoyant Embers riding wind spotting trajectory
    const showEmbers = !st.sim.extinguished && env.emberBoostFactor > 0.12;
    this.emberMesh.visible = showEmbers;
    if (showEmbers) {
      const [ix, iz] = st.ignitionXZ;
      const ux = this.windDirXZ.x;
      const uz = this.windDirXZ.y;
      const px = -uz;
      const pz = ux;
      const spotReach = Math.max(6.0, this.cachedSpottingWorld) * (0.75 + 0.35 * env.emberBoostFactor);
      const halfBreadth = Math.max(3.5, (this.cachedHeadWorld / this.cachedLbRatio) * 0.72);
      const emberSpeedMul = 0.32 * (0.7 + 0.45 * env.windBoostFactor);
      const emberScaleBoost = 0.65 + this.cachedByramNorm * 0.55 + (isWindGust ? 0.45 : 0);

      for (let i = 0; i < this.emberSeeds.length; i++) {
        const e = this.emberSeeds[i];
        const t = (e.phase + animTime * e.speed * emberSpeedMul) % 1.0;
        const along = this.cachedHeadWorld * 0.78 + t * spotReach;
        const across = e.lateral * halfBreadth * (0.65 + t * 0.85);
        const ex = Math.max(-TERRAIN_HALF_SIZE + 2, Math.min(TERRAIN_HALF_SIZE - 2, ix + along * ux + across * px));
        const ez = Math.max(-TERRAIN_HALF_SIZE + 2, Math.min(TERRAIN_HALF_SIZE - 2, iz + along * uz + across * pz));
        const groundY = sampleSierraElevation(ex, ez, slope);
        const ey =
          groundY +
          0.6 +
          Math.sin(t * Math.PI) * (e.arcHeight + this.baseFlameHeightWorld * env.flameScale * 0.55);
        const sc = e.scale * Math.sin(t * Math.PI) * emberScaleBoost;

        this.scratchDummy.position.set(ex, ey, ez);
        this.scratchDummy.rotation.set(animTime * 2.4 + i, animTime * 1.7, 0);
        this.scratchDummy.scale.set(sc, sc * 1.5, sc);
        this.scratchDummy.updateMatrix();
        this.emberMesh.setMatrixAt(i, this.scratchDummy.matrix);
      }
      this.emberMesh.instanceMatrix.needsUpdate = true;
    }

    // 6. Subtle pulse on click-drop Phos-Chek reticle
    if (this.dropPulseAge > 0.01) {
      this.dropPulseAge = Math.max(0, this.dropPulseAge - dt * 0.85);
      const s = 1.0 + (1.0 - this.dropPulseAge) * 2.2;
      this.dropReticle.scale.set(s, s, s);
    } else {
      const idleS = 1.0 + 0.08 * Math.sin(animTime * 3.0);
      this.dropReticle.scale.set(idleS, idleS, idleS);
    }

    // 7. Exponentially Damped 4-Stop Guided Cinematic Tour / VLAT Chase Cam / Preset Lerp
    if (this.tourState.active) {
      this.tourCtx.slopeDeg = slope;
      const sample = evaluateGuidedTourCamera(this.tourState, frame, this.tourCtx, this.tourSample);
      this.targetCamPos.set(sample.posX, sample.posY, sample.posZ);
      this.targetCamLook.set(sample.targetX, sample.targetY, sample.targetZ);
      const tourAlpha =
        this.runtime.tierProfile.tier === 'balanced-swiftshader'
          ? 0.58
          : dampFactor(sample.dampingSpeed, dt);
      this.camera.position.lerp(this.targetCamPos, tourAlpha);
      this.controls.target.lerp(this.targetCamLook, tourAlpha);
    } else if (st.cameraPreset === 'tanker') {
      const speedLen = Math.hypot(vx, vz) || 1;
      const nx = vx / speedLen;
      const nz = vz / speedLen;
      this.targetCamPos.set(
        vlatX - nx * 16.5 - nz * 5.2,
        vlatY + 5.8,
        vlatZ - nz * 16.5 + nx * 5.2,
      );
      this.targetCamLook.set(
        vlatX + nx * 6.0,
        vlatY - 4.2,
        vlatZ + nz * 6.0,
      );
      const alpha = dampFactor(4.5, dt);
      this.camera.position.lerp(this.targetCamPos, alpha);
      this.controls.target.lerp(this.targetCamLook, alpha);
    } else if (this.isCameraLerping) {
      const alpha = dampFactor(6.2, dt);
      this.camera.position.lerp(this.targetCamPos, alpha);
      this.controls.target.lerp(this.targetCamLook, alpha);
      if (
        this.camera.position.distanceTo(this.targetCamPos) < 0.2 &&
        this.controls.target.distanceTo(this.targetCamLook) < 0.2
      ) {
        this.isCameraLerping = false;
      }
    }

    this.controls.update();

    // 8. Feed zero-alloc live telemetry to opt-in Procedural Web Audio Foley (no-op when muted)
    if (this.audioFoley.getStatus().effectivelyAudible) {
      const m = this.camera.matrixWorld.elements;
      this.audioTelemetry.windSpeedKmh = st.params.wind_speed_kmh;
      this.audioTelemetry.windBoostFactor = env.windBoostFactor;
      this.audioTelemetry.flameScale = env.flameScale;
      this.audioTelemetry.byramNorm = this.cachedByramNorm;
      this.audioTelemetry.extinguishBlend = effectiveExtinguished;
      this.audioTelemetry.retardantDropStrength = dropActive ? ak.retardantDropStrength : 0;
      this.audioTelemetry.phase = frame.phase;
      this.audioTelemetry.vlatX = vlatX;
      this.audioTelemetry.vlatY = vlatY;
      this.audioTelemetry.vlatZ = vlatZ;
      this.audioTelemetry.vlatVx = vx;
      this.audioTelemetry.vlatVz = vz;
      this.audioTelemetry.camX = this.camera.position.x;
      this.audioTelemetry.camY = this.camera.position.y;
      this.audioTelemetry.camZ = this.camera.position.z;
      this.audioTelemetry.camRightX = m[0];
      this.audioTelemetry.camRightZ = m[2];
      this.audioFoley.updateTelemetry(this.audioTelemetry);
    }
  };
}
