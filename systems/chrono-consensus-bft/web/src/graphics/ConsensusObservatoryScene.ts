import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  CameraPreset,
  PartitionSplitPct,
  ProtocolMeshMode,
  RoundExecutionResult,
  StudioLightingMode,
  ValidatorState
} from '../engine/types';
import {
  createPacketStreamBusMaterial,
  createPartitionFirewallMaterial,
  createQcPrismCoreMaterial,
  createQuorumWaveRingMaterial,
  createSlashingLightningMaterial
} from './bftShaders';
import {
  createArchitecturalConcretePbr,
  createBrushedMetalPbr,
  createForgedCarbonPbr,
  createSignboardCanvasTexture,
  createSwissLimestonePbr,
  type PbrTextureStack
} from './proceduralPbrFoundry';
import {
  ClinicalDaylightPMREM,
  MidnightAuditPMREM,
  ObsidianLabPMREM,
  type StudioPmremRig
} from './proceduralPmrem';
import {
  StudioStageRuntime,
  dampValue,
  dampVector3,
  type StageScratchPool
} from './studioStageRuntime';
import type { TextContentTarget } from './clientPerfTelemetryGuard';
import {
  ConsensusActivityDirector,
  type ConsensusActivityPhaseId,
  type ConsensusActivitySnapshot
} from '../engines/consensusActivityDirector';
import {
  ConsensusAudioFoley,
  type ConsensusAudioFoleySnapshot,
  type ConsensusFoleyCue
} from '../engines/consensusAudioFoley';
import {
  ConsensusGuidedTourController,
  type ConsensusGuidedTourSnapshot
} from '../engines/consensusGuidedTour';
import {
  LivingConsensusActorsRig,
  type LivingActorValidatorAnchor
} from './livingConsensusActors';

export interface ProjectedCalloutState {
  readonly visible: boolean;
  readonly validatorId: string;
  readonly moniker: string;
  readonly status: ValidatorState['status'];
  readonly subtitle: string;
  readonly screenX: number;
  readonly screenY: number;
}

export interface ObservatorySyncState {
  readonly round: RoundExecutionResult;
  readonly selectedValidatorId: string;
  readonly cameraPreset: CameraPreset;
  readonly lightingMode: StudioLightingMode;
  readonly protocolMeshMode: ProtocolMeshMode;
  readonly partitionSplitPct: PartitionSplitPct;
  readonly activePhaseIndex: number;
  readonly autoOrbit: boolean;
  readonly isPlaying: boolean;
}

interface ValidatorAnchor {
  readonly validatorId: string;
  readonly x: number;
  readonly z: number;
  readonly baseY: number;
  readonly topY: number;
  readonly angle: number;
  readonly isMinorityPartition: boolean;
}

const MAX_INSTANCES = 22;
const MAX_VOTE_PULSES = 36;
const ZIGGURAT_CENTER = new THREE.Vector3(0, 0, -0.55);

export interface ObservatoryCutawayState {
  showRearColonnade: boolean;
}

/**
 * Pure Wave 22 directional 360° cutaway for the Chrono-BFT Quorum Observatory:
 * hides the rear bronze colonnade pilasters, curved overhead architrave, and bay signboard
 * when the camera orbits behind z = 1.5 (side/rear hemisphere) or steep overhead so the Ziggurat & validator ring stay unobstructed.
 */
export function computeObservatoryColonnadeCutaway(
  camY: number,
  camZ: number,
  out: ObservatoryCutawayState = { showRearColonnade: true }
): ObservatoryCutawayState {
  out.showRearColonnade = camZ >= 1.5 && camY <= 14.5;
  return out;
}

export interface ObservatoryTargetClamp {
  x: number;
  y: number;
  z: number;
}

export function clampObservatoryPanTarget(
  x: number,
  y: number,
  z: number,
  out: ObservatoryTargetClamp = { x: 0, y: 2, z: -0.6 }
): ObservatoryTargetClamp {
  out.x = Math.max(-7.5, Math.min(7.5, x)) || 0;
  out.y = Math.max(0.4, Math.min(5.2, y)) || 0;
  out.z = Math.max(-7.5, Math.min(7.5, z)) || 0;
  return out;
}

/**
 * Rule 2: Applies consistent world-space planar/box UV projection across top AND
 * vertical beveled faces of ExtrudeGeometry so texel density matches 1:1 with zero striping.
 */
function applyBoxWorldUVs(geo: THREE.BufferGeometry, scale = 0.45): void {
  geo.computeVertexNormals();
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  if (!pos || !norm) return;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));
    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x * scale;
      uvs[i * 2 + 1] = z * scale;
    } else if (nx >= ny && nx >= nz) {
      uvs[i * 2] = z * scale;
      uvs[i * 2 + 1] = y * scale;
    } else {
      uvs[i * 2] = x * scale;
      uvs[i * 2 + 1] = y * scale;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function createHorseshoeArcGeometry(
  innerR: number,
  outerR: number,
  height: number,
  startRad: number,
  endRad: number,
  segments = 44
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const a = startRad + (endRad - startRad) * (i / segments);
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segments; i >= 0; i--) {
    const a = startRad + (endRad - startRad) * (i / segments);
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.06,
    bevelThickness: 0.05
  });
  geo.rotateX(-Math.PI / 2);
  applyBoxWorldUVs(geo, 0.38);
  return geo;
}

function createSculptedObeliskGeometry(): THREE.LatheGeometry {
  // Continuous beveled monolithic obelisk silhouette (smooth multi-tier profile)
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.42, 0.14),
    new THREE.Vector2(0.36, 0.22),
    new THREE.Vector2(0.34, 1.32),
    new THREE.Vector2(0.39, 1.44),
    new THREE.Vector2(0.30, 1.56),
    new THREE.Vector2(0.24, 1.88),
    new THREE.Vector2(0.14, 2.04),
    new THREE.Vector2(0.0, 2.12)
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  applyBoxWorldUVs(geo, 0.65);
  return geo;
}

function statusToColorHex(status: ValidatorState['status'], isMinority: boolean): number {
  if (isMinority && status === 'HONEST') {
    return 0x64748b;
  }
  switch (status) {
    case 'LEADER':
      return 0xf5b841;
    case 'HONEST':
      return 0x10b981;
    case 'SILENT':
      return 0x6366f1;
    case 'BYZANTINE':
    case 'TOMBSTONED':
      return 0xef4444;
  }
}

export class ConsensusObservatoryScene {
  public readonly runtime: StudioStageRuntime;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;

  private readonly pmremRigs: Record<StudioLightingMode, StudioPmremRig>;
  private readonly pbrStacks: PbrTextureStack[];
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly fog: THREE.FogExp2;

  // Materials swapped cleanly on lighting toggle
  private readonly deckMat: THREE.MeshStandardMaterial;
  private readonly basaltStack: PbrTextureStack;
  private readonly limestoneStack: PbrTextureStack;

  // Instanced validator architecture (O(1) drawCalls)
  private readonly obeliskPlinths: THREE.InstancedMesh;
  private readonly obeliskShafts: THREE.InstancedMesh;
  private readonly obeliskPrisms: THREE.InstancedMesh;
  private readonly obeliskCrowns: THREE.InstancedMesh;
  private readonly quarantineCollars: THREE.InstancedMesh;
  private readonly selectionHalo: THREE.Mesh;
  private readonly leaderCrownGroup: THREE.Group;

  // Ascending 3-Chain Finality Ziggurat Spine & Pacemaker Clock Ring
  private readonly zigguratGroup: THREE.Group;
  private readonly zigguratStrata: THREE.Mesh[] = [];
  private readonly zigguratApexCore: THREE.Mesh;
  private readonly pacemakerRingGroup: THREE.Group;
  private readonly pacemakerGimbalA: THREE.Mesh;
  private readonly pacemakerGimbalB: THREE.Mesh;
  private readonly pacemakerNeedle: THREE.Mesh;

  // 5 Custom GLSL Shader Materials
  private readonly packetBusMat: THREE.ShaderMaterial;
  private readonly quorumWaveMat: THREE.ShaderMaterial;
  private readonly qcPrismMat: THREE.ShaderMaterial;
  private readonly firewallMat: THREE.ShaderMaterial;
  private readonly lightningMat: THREE.ShaderMaterial;

  // Dynamic consensus conduits
  private readonly leaderToZigguratGroup: THREE.Group;
  private leaderConduitMesh: THREE.Mesh | null = null;
  private readonly voteWebLine: THREE.LineSegments;
  private readonly votePulseMesh: THREE.InstancedMesh;
  private readonly firewallGroup: THREE.Group;
  private readonly firewallCurtainMesh: THREE.Mesh;
  private readonly lightningGroup: THREE.Group;
  private lightningMeshes: THREE.Mesh[] = [];

  // Living World 3D Actors, Interactive Activity Director (Wave 18) & Guided Tour + Audio Foley (Wave 19E)
  private readonly activityDirector: ConsensusActivityDirector;
  private readonly livingActors: LivingConsensusActorsRig;
  private readonly guidedTour: ConsensusGuidedTourController;
  private readonly audioFoley: ConsensusAudioFoley;
  private readonly unsubscribeActivity: () => void;
  private readonly unsubscribeTour: () => void;
  private readonly unsubscribeAudio: () => void;
  private lastBatonTickSec = 0;
  private lastRoundView = -1;
  private lastQuarantinedCount = -1;

  // Runtime state (zero rAF setState)
  private state: ObservatorySyncState;
  private anchors: ValidatorAnchor[] = [];
  private pulsePaths: Array<{ from: THREE.Vector3; to: THREE.Vector3; speed: number; offset: number }> = [];
  private currentLighting: StudioLightingMode | null = null;
  private lastShadowLayoutSig = '';
  private activeCameraPreset: CameraPreset = 'HERO';
  private cameraLerpActive = false;
  private userDragging = false;
  private manualOrbitOverride = false;
  private targetCamPos = new THREE.Vector3(0, 9.6, 15.8);
  private targetLookAt = new THREE.Vector3(0, 2.0, -0.6);
  private firewallBlend = 0;
  private hoveredValidatorId: string | null = null;

  private readonly onSelectValidator: (validatorId: string) => void;
  private readonly onCalloutUpdate?: (callout: ProjectedCalloutState) => void;
  private readonly dummyObj = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly lastCalloutKey = { str: '' };
  private readonly rearColonnadeGroup = new THREE.Group();
  private readonly cutawayScratch: ObservatoryCutawayState = { showRearColonnade: true };
  private readonly panClampScratch: ObservatoryTargetClamp = { x: 0, y: 2.0, z: -0.6 };
  private readonly pointerDownPos = { x: 0, y: 0 };
  private readonly activeTouchPointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist: number | null = null;

  private readonly handlePointerDownBound: (ev: PointerEvent) => void;
  private readonly handlePointerMoveBound: (ev: PointerEvent) => void;
  private readonly handlePointerUpBound: (ev: PointerEvent) => void;
  private readonly handlePointerCancelBound: (ev: PointerEvent) => void;
  private readonly handlePointerLeaveBound: () => void;
  private readonly handleContextMenuBound: (ev: MouseEvent) => void;
  private readonly handleWheelBound: (ev: WheelEvent) => void;

  public constructor(
    container: HTMLElement,
    initialState: ObservatorySyncState,
    callbacks: {
      onSelectValidator: (validatorId: string) => void;
      onCalloutUpdate?: (callout: ProjectedCalloutState) => void;
      onActivityChange?: (snapshot: ConsensusActivitySnapshot) => void;
      onTourChange?: (snapshot: ConsensusGuidedTourSnapshot) => void;
      onAudioChange?: (snapshot: ConsensusAudioFoleySnapshot) => void;
      fpsElement?: TextContentTarget | null;
    }
  ) {
    this.state = initialState;
    this.onSelectValidator = callbacks.onSelectValidator;
    this.onCalloutUpdate = callbacks.onCalloutUpdate;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090d1b');
    this.fog = new THREE.FogExp2(0x090d1b, 0.0155);
    this.scene.fog = this.fog;

    const w = Math.max(320, container.clientWidth || 1024);
    const h = Math.max(300, container.clientHeight || 600);
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.2, 110);
    this.camera.position.copy(this.targetCamPos);

    this.runtime = new StudioStageRuntime({
      container,
      scene: this.scene,
      camera: this.camera,
      heroAnchor: new THREE.Vector3(0, 2.35, -0.55),
      heroRadius: 3.6,
      hasRaycast: true,
      swiftshaderMinFrameIntervalMs: 110,
      swiftshaderMaxDpr: 1.0
    });

    if (callbacks.fpsElement) {
      this.runtime.bindFpsElement(callbacks.fpsElement);
    }

    // Rule 12: OrbitControls MUST have enableZoom = false so bare wheel scrolls page natively!
    this.controls = new OrbitControls(this.camera, this.runtime.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enableZoom = false;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 26.0;
    this.controls.maxPolarAngle = Math.PI * 0.455;
    this.controls.minPolarAngle = 0.08;
    this.controls.target.copy(this.targetLookAt);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.userDragging = true;
      this.manualOrbitOverride = true;
      this.cameraLerpActive = false;
      this.runtime.renderer.domElement.style.cursor = 'grabbing';
      this.guidedTour?.cancel('manual-drag');
    });
    this.controls.addEventListener('end', () => {
      this.userDragging = false;
      this.runtime.renderer.domElement.style.cursor = this.hoveredValidatorId ? 'pointer' : 'grab';
    });

    // Bake 3 Studio PMREM IBL presets ONCE at init (0ms lighting switch!)
    this.pmremRigs = {
      OBSIDIAN_QUORUM: new ObsidianLabPMREM(this.runtime.renderer),
      SWISS_DAYLIGHT: new ClinicalDaylightPMREM(this.runtime.renderer),
      MIDNIGHT_AUDIT: new MidnightAuditPMREM(this.runtime.renderer)
    };
    this.runtime.registry.trackMany([
      this.pmremRigs.OBSIDIAN_QUORUM,
      this.pmremRigs.SWISS_DAYLIGHT,
      this.pmremRigs.MIDNIGHT_AUDIT
    ]);

    // Lighting Rig — ZERO PointLights (Rule 10 + Squad 11G Section 0.2!)
    this.hemiLight = new THREE.HemisphereLight(0xb9d0f8, 0x101628, 0.92);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe6bd, 2.35);
    this.keyLight.position.set(11, 18, 12);
    this.keyLight.castShadow = true;
    const shadowSize = Math.min(1024, this.runtime.tierProfile.shadowMapSize);
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 48;
    this.keyLight.shadow.camera.left = -13;
    this.keyLight.shadow.camera.right = 13;
    this.keyLight.shadow.camera.top = 13;
    this.keyLight.shadow.camera.bottom = -13;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x638dff, 1.35);
    this.rimLight.position.set(-14, 11, -10);
    this.scene.add(this.rimLight);

    // Generate 6 Procedural PBR Texture Stacks (25+ unique textures, Rule 2 normalStrength <= 0.60!)
    const reg = this.runtime.registry;
    this.basaltStack = createArchitecturalConcretePbr({ size: 256, repeatX: 2.2, repeatY: 2.2, registry: reg });
    this.limestoneStack = createSwissLimestonePbr({ size: 256, repeatX: 2.2, repeatY: 2.2, registry: reg });
    const obsidianMetal = createBrushedMetalPbr({ preset: 'anodized-obsidian', size: 256, repeatX: 1, repeatY: 1, registry: reg });
    const goldMetal = createBrushedMetalPbr({ preset: 'champagne-gold', size: 256, repeatX: 1, repeatY: 1, registry: reg });
    const bronzeFluted = createBrushedMetalPbr({ preset: 'fluted-bronze', size: 256, repeatX: 2, repeatY: 1, flutedRibs: 16, registry: reg });
    const titaniumMetal = createBrushedMetalPbr({ preset: 'brushed-titanium', size: 256, repeatX: 2, repeatY: 1, registry: reg });
    const carbonTwill = createForgedCarbonPbr({ size: 256, repeatX: 2, repeatY: 2, registry: reg });
    this.pbrStacks = [
      this.basaltStack,
      this.limestoneStack,
      obsidianMetal,
      goldMetal,
      bronzeFluted,
      titaniumMetal,
      carbonTwill
    ];

    const normScale = new THREE.Vector2(0.24, 0.24);
    this.deckMat = new THREE.MeshStandardMaterial({
      map: this.basaltStack.map,
      normalMap: this.basaltStack.normalMap,
      normalScale: normScale,
      roughnessMap: this.basaltStack.roughnessMap,
      roughness: 0.72,
      metalness: 0.18
    });

    const carbonMat = new THREE.MeshStandardMaterial({
      map: carbonTwill.map,
      normalMap: carbonTwill.normalMap,
      normalScale: normScale,
      roughnessMap: carbonTwill.roughnessMap,
      metalnessMap: carbonTwill.metalnessMap,
      roughness: 0.42,
      metalness: 0.52
    });

    const goldMat = new THREE.MeshStandardMaterial({
      map: goldMetal.map,
      normalMap: goldMetal.normalMap,
      normalScale: normScale,
      roughnessMap: goldMetal.roughnessMap,
      metalnessMap: goldMetal.metalnessMap,
      roughness: 0.28,
      metalness: 0.90
    });

    const bronzeMat = new THREE.MeshStandardMaterial({
      map: bronzeFluted.map,
      normalMap: bronzeFluted.normalMap,
      normalScale: normScale,
      roughnessMap: bronzeFluted.roughnessMap,
      metalnessMap: bronzeFluted.metalnessMap,
      roughness: 0.34,
      metalness: 0.86
    });

    const titaniumMat = new THREE.MeshStandardMaterial({
      map: titaniumMetal.map,
      normalMap: titaniumMetal.normalMap,
      normalScale: normScale,
      roughnessMap: titaniumMetal.roughnessMap,
      metalnessMap: titaniumMetal.metalnessMap,
      roughness: 0.28,
      metalness: 0.88
    });

    const obeliskMat = new THREE.MeshStandardMaterial({
      color: 0x2a3e66,
      map: obsidianMetal.map,
      normalMap: obsidianMetal.normalMap,
      normalScale: normScale,
      roughnessMap: obsidianMetal.roughnessMap,
      metalnessMap: obsidianMetal.metalnessMap,
      emissive: 0x1c2e54,
      emissiveIntensity: 0.44,
      roughness: 0.24,
      metalness: 0.68
    });

    const limestoneAccentMat = new THREE.MeshStandardMaterial({
      map: this.limestoneStack.map,
      normalMap: this.limestoneStack.normalMap,
      normalScale: normScale,
      roughnessMap: this.limestoneStack.roughnessMap,
      roughness: 0.56,
      metalness: 0.08
    });

    // Instantiate 5 Custom GLSL Shader Materials
    this.packetBusMat = createPacketStreamBusMaterial(1);
    this.quorumWaveMat = createQuorumWaveRingMaterial();
    this.qcPrismMat = createQcPrismCoreMaterial('#ebb038', '#93c5fd');
    this.firewallMat = createPartitionFirewallMaterial();
    this.lightningMat = createSlashingLightningMaterial();

    // =========================================================================
    // 1. STEPPED 220-DEG HORSESHOE BYZANTINE AMPHITHEATER & OBSERVATORY SHELL
    // (Sweeps across the rear -Z semicircle so +Z front sightline is 100% open!)
    // =========================================================================
    const amphitheater = new THREE.Group();
    amphitheater.position.set(0, 0, -0.55);

    // Main observatory circular gallery floor
    const floorGeo = new THREE.CylinderGeometry(12.2, 12.6, 0.36, 48);
    applyBoxWorldUVs(floorGeo, 0.25);
    const floorMesh = new THREE.Mesh(floorGeo, this.deckMat);
    floorMesh.position.y = -0.18;
    floorMesh.receiveShadow = true;
    floorMesh.userData.isHeroSubject = true;
    amphitheater.add(floorMesh);

    // Recessed dark forged-carbon central forum arena disc
    const forumGeo = new THREE.CylinderGeometry(4.45, 4.65, 0.08, 48);
    const forumMesh = new THREE.Mesh(forumGeo, carbonMat);
    forumMesh.position.y = 0.04;
    forumMesh.receiveShadow = true;
    forumMesh.userData.isHeroSubject = true;
    amphitheater.add(forumMesh);

    // 3 Stepped 220-deg Horseshoe Amphitheater Tiers (-20 deg to +200 deg in Shape XY -> rear -Z after -PI/2 X rotation!)
    const startArc = (-20 * Math.PI) / 180;
    const endArc = (200 * Math.PI) / 180;
    const tierSpecs = [
      { inner: 4.55, outer: 6.25, h: 0.34, y: 0.0, mat: this.deckMat },
      { inner: 6.18, outer: 7.95, h: 0.72, y: 0.0, mat: carbonMat },
      { inner: 7.88, outer: 9.25, h: 1.12, y: 0.0, mat: this.deckMat }
    ];
    for (const tier of tierSpecs) {
      const geo = createHorseshoeArcGeometry(tier.inner, tier.outer, tier.h, startArc, endArc, 44);
      const mesh = new THREE.Mesh(geo, tier.mat);
      mesh.position.y = tier.y;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.isHeroSubject = true;
      amphitheater.add(mesh);

      // Machined burnished-gold curb rail inlaid along each amphitheater tier lip
      const curbGeo = createHorseshoeArcGeometry(tier.inner - 0.06, tier.inner + 0.08, 0.07, startArc, endArc, 44);
      const curb = new THREE.Mesh(curbGeo, goldMat);
      curb.position.y = tier.h + 0.01;
      curb.userData.isHeroSubject = true;
      amphitheater.add(curb);
    }

    // Precision limestone acoustic plinth inlays on the upper balustrade
    const balustradeGeo = createHorseshoeArcGeometry(9.0, 9.42, 0.32, startArc + 0.12, endArc - 0.12, 36);
    const balustrade = new THREE.Mesh(balustradeGeo, limestoneAccentMat);
    balustrade.position.y = 1.14;
    balustrade.receiveShadow = true;
    amphitheater.add(balustrade);

    // Rear Observatory Colonnade (6 Fluted Bronze Pilasters + Curved Architrave + Unobstructed Bay Signboard)
    // Grouped into rearColonnadeGroup for automatic 360° directional cutaway when orbiting behind the forum!
    this.rearColonnadeGroup.name = 'observatory-rear-colonnade';
    const pilasterGeo = new THREE.CylinderGeometry(0.24, 0.30, 5.4, 16);
    const pilasterCapGeo = new THREE.CylinderGeometry(0.38, 0.28, 0.24, 12);
    const pilasterAngles = [20, 52, 84, 96, 128, 160];
    for (const deg of pilasterAngles) {
      const rad = (deg * Math.PI) / 180;
      const px = Math.cos(rad) * 8.92;
      const pz = -Math.sin(rad) * 8.92;
      const colMesh = new THREE.Mesh(pilasterGeo, bronzeMat);
      colMesh.position.set(px, 3.8, pz);
      colMesh.castShadow = true;
      this.rearColonnadeGroup.add(colMesh);

      const cap = new THREE.Mesh(pilasterCapGeo, goldMat);
      cap.position.set(px, 6.52, pz);
      this.rearColonnadeGroup.add(cap);
    }

    // Curved overhead observatory architrave framing the rear bay cleanly
    const archGeo = createHorseshoeArcGeometry(8.52, 9.32, 0.44, (14 * Math.PI) / 180, (166 * Math.PI) / 180, 40);
    const archMesh = new THREE.Mesh(archGeo, carbonMat);
    archMesh.position.y = 6.56;
    this.rearColonnadeGroup.add(archMesh);

    const archTrimGeo = createHorseshoeArcGeometry(8.48, 8.62, 0.12, (14 * Math.PI) / 180, (166 * Math.PI) / 180, 40);
    const archTrim = new THREE.Mesh(archTrimGeo, goldMat);
    archTrim.position.y = 6.52;
    this.rearColonnadeGroup.add(archTrim);

    // Unobstructed Architectural Bay Signboard mounted cleanly at rear apex (Rule 13 compliant)
    const signTex = createSignboardCanvasTexture(
      'CHRONO-BFT // HOTSTUFF-3C',
      '3f+1 QUORUM OBSERVATORY · LINEAR O(N) BLS · HLC CAUSAL CLOCK',
      reg
    );
    const signChassis = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.08, 0.22), titaniumMat);
    signChassis.position.set(0, 7.56, -8.38);
    this.rearColonnadeGroup.add(signChassis);

    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(5.96, 0.92),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    signFace.position.set(0, 7.56, -8.25);
    this.rearColonnadeGroup.add(signFace);

    amphitheater.add(this.rearColonnadeGroup);

    // GLSL #2: Animated 3-Phase QuorumWaveRingGLSL optical floor overlay
    const wavePlane = new THREE.Mesh(new THREE.PlaneGeometry(18.6, 18.6, 1, 1), this.quorumWaveMat);
    wavePlane.rotation.x = -Math.PI / 2;
    wavePlane.position.y = 0.105;
    wavePlane.userData.losIgnore = true;
    amphitheater.add(wavePlane);

    this.scene.add(amphitheater);

    // =========================================================================
    // 2. ASCENDING VERTICAL 3-CHAIN FINALITY ZIGGURAT SPINE + PACEMAKER CLOCK
    // =========================================================================
    this.zigguratGroup = new THREE.Group();
    this.zigguratGroup.position.copy(ZIGGURAT_CENTER);

    // Stepped octagonal finality plinth
    const zBase1 = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.48, 0.34, 8), carbonMat);
    zBase1.position.y = 0.22;
    zBase1.castShadow = true;
    zBase1.receiveShadow = true;
    zBase1.userData.isHeroSubject = true;
    this.zigguratGroup.add(zBase1);

    const zBaseRim = new THREE.Mesh(new THREE.CylinderGeometry(2.22, 2.28, 0.08, 8), goldMat);
    zBaseRim.position.y = 0.41;
    zBaseRim.userData.isHeroSubject = true;
    this.zigguratGroup.add(zBaseRim);

    // 4 Vertical Fluted Brass Conduit Pillars flanking the ascending block chain
    const spinePillarGeo = new THREE.CylinderGeometry(0.065, 0.085, 4.35, 10);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const p = new THREE.Mesh(spinePillarGeo, goldMat);
      p.position.set(Math.cos(a) * 1.48, 2.55, Math.sin(a) * 1.48);
      p.castShadow = true;
      p.userData.isHeroSubject = true;
      this.zigguratGroup.add(p);
    }

    // 4 Ascending 3-Chain Block Strata (DECIDED -> COMMITTED -> PRE_COMMITTED -> LIVE PROPOSAL)
    const strataSpecs = [
      { y: 0.86, rTop: 1.38, rBot: 1.56, h: 0.56, color: 0x10b981 },
      { y: 1.58, rTop: 1.18, rBot: 1.34, h: 0.54, color: 0xf5b841 },
      { y: 2.30, rTop: 0.98, rBot: 1.14, h: 0.52, color: 0x6366f1 },
      { y: 3.12, rTop: 0.78, rBot: 0.94, h: 0.52, color: 0xf5b841 }
    ];
    for (const st of strataSpecs) {
      const frame = new THREE.Mesh(
        new THREE.CylinderGeometry(st.rTop, st.rBot, st.h, 8),
        new THREE.MeshStandardMaterial({
          color: 0x141d31,
          emissive: st.color,
          emissiveIntensity: 0.36,
          metalness: 0.72,
          roughness: 0.24
        })
      );
      frame.position.y = st.y;
      frame.castShadow = true;
      frame.userData.isHeroSubject = true;
      this.zigguratGroup.add(frame);
      this.zigguratStrata.push(frame);

      // Machined gold separation collar
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(st.rTop + 0.04, 0.032, 8, 32),
        goldMat
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = st.y + st.h * 0.48;
      collar.userData.isHeroSubject = true;
      this.zigguratGroup.add(collar);
    }

    // GLSL #3: Faceted Glass Quorum-Certificate Apex Prism Core (QcPrismCoreGLSL)
    const apexGeo = new THREE.OctahedronGeometry(0.92, 1);
    this.zigguratApexCore = new THREE.Mesh(apexGeo, this.qcPrismMat);
    this.zigguratApexCore.position.y = 4.38;
    this.zigguratApexCore.scale.set(0.92, 1.32, 0.92);
    this.zigguratApexCore.userData.isHeroSubject = true;
    this.zigguratGroup.add(this.zigguratApexCore);

    // Spinning Machined-Brass HotStuff Pacemaker Clock Ring + 48 Instanced Gear Teeth
    this.pacemakerRingGroup = new THREE.Group();
    this.pacemakerRingGroup.position.y = 2.95;

    const mainClockRing = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.09, 14, 72), goldMat);
    mainClockRing.rotation.x = Math.PI / 2;
    mainClockRing.userData.isHeroSubject = true;
    this.pacemakerRingGroup.add(mainClockRing);

    const innerClockTrack = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.04, 10, 64), this.packetBusMat);
    innerClockTrack.rotation.x = Math.PI / 2;
    innerClockTrack.userData.losIgnore = true;
    this.pacemakerRingGroup.add(innerClockTrack);

    const toothGeo = new THREE.BoxGeometry(0.08, 0.14, 0.22);
    const toothCount = 48;
    const clockTeeth = new THREE.InstancedMesh(toothGeo, goldMat, toothCount);
    for (let i = 0; i < toothCount; i++) {
      const a = (i / toothCount) * Math.PI * 2;
      this.dummyObj.position.set(Math.cos(a) * 2.74, 0, Math.sin(a) * 2.74);
      this.dummyObj.rotation.set(0, -a, 0);
      const isCardinal = i % 4 === 0;
      this.dummyObj.scale.set(isCardinal ? 1.5 : 1.0, isCardinal ? 1.6 : 1.0, isCardinal ? 1.35 : 0.9);
      this.dummyObj.updateMatrix();
      clockTeeth.setMatrixAt(i, this.dummyObj.matrix);
    }
    clockTeeth.instanceMatrix.needsUpdate = true;
    clockTeeth.userData.isHeroSubject = true;
    this.pacemakerRingGroup.add(clockTeeth);

    // Pacemaker Sweep Escapement Needle
    this.pacemakerNeedle = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.08), titaniumMat);
    this.pacemakerNeedle.position.set(1.95, 0.08, 0);
    this.pacemakerRingGroup.add(this.pacemakerNeedle);

    // Dual Brushed-Titanium Escapement Gimbal Rings
    this.pacemakerGimbalA = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.036, 10, 56), titaniumMat);
    this.pacemakerGimbalA.position.y = 1.42;
    this.pacemakerGimbalA.rotation.x = Math.PI * 0.36;
    this.pacemakerGimbalA.userData.isHeroSubject = true;
    this.pacemakerRingGroup.add(this.pacemakerGimbalA);

    this.pacemakerGimbalB = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.028, 10, 56), bronzeMat);
    this.pacemakerGimbalB.position.y = 1.42;
    this.pacemakerGimbalB.rotation.z = Math.PI * 0.28;
    this.pacemakerGimbalB.userData.isHeroSubject = true;
    this.pacemakerRingGroup.add(this.pacemakerGimbalB);

    this.zigguratGroup.add(this.pacemakerRingGroup);
    this.scene.add(this.zigguratGroup);

    // =========================================================================
    // 3. INSTANCED VALIDATOR OBELISKS ON THE 220-DEG HORSESHOE (4 DrawCalls!)
    // =========================================================================
    const plinthGeo = new THREE.CylinderGeometry(0.54, 0.64, 0.36, 8);
    this.obeliskPlinths = new THREE.InstancedMesh(plinthGeo, goldMat, MAX_INSTANCES);
    this.obeliskPlinths.castShadow = true;
    this.obeliskPlinths.receiveShadow = true;
    this.obeliskPlinths.userData.isHeroSubject = true;
    this.obeliskPlinths.userData.pickRole = 'validator';
    this.scene.add(this.obeliskPlinths);

    const shaftGeo = createSculptedObeliskGeometry();
    this.obeliskShafts = new THREE.InstancedMesh(shaftGeo, obeliskMat, MAX_INSTANCES);
    this.obeliskShafts.castShadow = true;
    this.obeliskShafts.receiveShadow = true;
    this.obeliskShafts.userData.isHeroSubject = true;
    this.obeliskShafts.userData.pickRole = 'validator';
    this.scene.add(this.obeliskShafts);

    // Physical Glass Quorum-Certificate (QC) Prism Core nestled in each obelisk apex
    const prismGeo = new THREE.OctahedronGeometry(0.28, 1);
    const prismMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
      metalness: 0.25,
      roughness: 0.12,
      transparent: true,
      opacity: 0.88
    });
    this.obeliskPrisms = new THREE.InstancedMesh(prismGeo, prismMat, MAX_INSTANCES);
    this.obeliskPrisms.userData.isHeroSubject = true;
    this.obeliskPrisms.userData.pickRole = 'validator';
    this.scene.add(this.obeliskPrisms);

    // Luminous crown collar per validator
    const crownGeo = new THREE.TorusGeometry(0.36, 0.045, 8, 24);
    crownGeo.rotateX(Math.PI / 2);
    const crownMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.obeliskCrowns = new THREE.InstancedMesh(crownGeo, crownMat, MAX_INSTANCES);
    this.obeliskCrowns.userData.isHeroSubject = true;
    this.scene.add(this.obeliskCrowns);

    // Crimson Quarantine Slashing Rings (for Byzantine / Tombstoned obelisks)
    const qGeo = new THREE.TorusGeometry(0.76, 0.055, 8, 28);
    qGeo.rotateX(Math.PI / 2);
    const qMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this.quarantineCollars = new THREE.InstancedMesh(qGeo, qMat, MAX_INSTANCES);
    this.quarantineCollars.count = 0;
    this.scene.add(this.quarantineCollars);

    // Active Selected Validator Ground Reticle
    const selGeo = new THREE.RingGeometry(0.72, 0.88, 32);
    selGeo.rotateX(-Math.PI / 2);
    this.selectionHalo = new THREE.Mesh(
      selGeo,
      new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    this.selectionHalo.userData.losIgnore = true;
    this.scene.add(this.selectionHalo);

    // Sculpted Gold Leader Orbital Crown
    this.leaderCrownGroup = new THREE.Group();
    const lRingA = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 10, 32), goldMat);
    lRingA.rotation.x = Math.PI / 2;
    this.leaderCrownGroup.add(lRingA);
    const lGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), this.qcPrismMat);
    lGem.position.y = 0.42;
    this.leaderCrownGroup.add(lGem);
    this.scene.add(this.leaderCrownGroup);

    // =========================================================================
    // 4. OPTICAL VOTE BEAMS (1 LineSegments + 1 InstancedMesh) + GLSL CONDUITS
    // =========================================================================
    this.leaderToZigguratGroup = new THREE.Group();
    this.scene.add(this.leaderToZigguratGroup);

    const voteWebGeo = new THREE.BufferGeometry();
    voteWebGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const voteWebMat = new THREE.LineBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.72
    });
    this.voteWebLine = new THREE.LineSegments(voteWebGeo, voteWebMat);
    this.voteWebLine.frustumCulled = false;
    this.scene.add(this.voteWebLine);

    const pulseOrbGeo = new THREE.SphereGeometry(0.11, 10, 10);
    const pulseOrbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.votePulseMesh = new THREE.InstancedMesh(pulseOrbGeo, pulseOrbMat, MAX_VOTE_PULSES);
    this.votePulseMesh.count = 0;
    this.scene.add(this.votePulseMesh);

    // GLSL #4: Cutaway Network-Partition Split-Brain Firewall Curtain
    this.firewallGroup = new THREE.Group();
    this.firewallGroup.position.copy(ZIGGURAT_CENTER);
    const curtainGeo = new THREE.PlaneGeometry(14.8, 5.2, 24, 8);
    this.firewallCurtainMesh = new THREE.Mesh(curtainGeo, this.firewallMat);
    this.firewallCurtainMesh.position.set(0, 2.75, -7.8);
    this.firewallCurtainMesh.userData.losIgnore = true;
    this.firewallGroup.add(this.firewallCurtainMesh);
    this.scene.add(this.firewallGroup);

    // GLSL #5: Byzantine Equivocation Double-Sign Slashing Lightning Group
    this.lightningGroup = new THREE.Group();
    this.scene.add(this.lightningGroup);

    // =========================================================================
    // 5. WAVE 18 LIVING WORLD 3D ACTORS + WAVE 19E GUIDED TOUR & AUDIO FOLEY
    // =========================================================================
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.audioFoley = new ConsensusAudioFoley({ attachGlobalListeners: true });
    this.unsubscribeAudio = this.audioFoley.subscribe((audioSnap) => {
      callbacks.onAudioChange?.(audioSnap);
    });

    this.guidedTour = new ConsensusGuidedTourController({
      reducedMotion: prefersReducedMotion
    });
    this.unsubscribeTour = this.guidedTour.subscribe((tourSnap) => {
      callbacks.onTourChange?.(tourSnap);
      if (tourSnap.active) {
        this.cameraLerpActive = false;
        this.runtime.skipTransientPerfFrames(1);
        this.activityDirector.setPhase(tourSnap.stopSpec.phaseId, { pauseAutoCycle: true });
        this.audioFoley.triggerCue('TOUR_STOP_CHIME', tourSnap.stopIndex);
      }
    });

    this.activityDirector = new ConsensusActivityDirector({
      initialPhase: 'LEADER_PROPOSE',
      autoCycle: !prefersReducedMotion,
      reducedMotion: prefersReducedMotion
    });
    this.unsubscribeActivity = this.activityDirector.subscribe((snap) => {
      callbacks.onActivityChange?.(snap);
      this.playPhaseFoley(snap.phaseId);
    });
    this.livingActors = new LivingConsensusActorsRig(this.runtime.registry);
    this.scene.add(this.livingActors.root);

    // Bind pointer picking + 2-finger pinch + contextmenu guard + Rule 12 modifier-gated wheel zoom
    this.handlePointerDownBound = this.handlePointerDown.bind(this);
    this.handlePointerMoveBound = this.handlePointerMove.bind(this);
    this.handlePointerUpBound = this.handlePointerUp.bind(this);
    this.handlePointerCancelBound = this.handlePointerCancel.bind(this);
    this.handlePointerLeaveBound = this.handlePointerLeave.bind(this);
    this.handleContextMenuBound = this.handleContextMenu.bind(this);
    this.handleWheelBound = this.handleWheel.bind(this);

    const canvas = this.runtime.renderer.domElement;
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';
    canvas.addEventListener('contextmenu', this.handleContextMenuBound);
    canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    canvas.addEventListener('pointermove', this.handlePointerMoveBound);
    canvas.addEventListener('pointerup', this.handlePointerUpBound);
    canvas.addEventListener('pointercancel', this.handlePointerCancelBound);
    canvas.addEventListener('pointerleave', this.handlePointerLeaveBound);
    canvas.addEventListener('wheel', this.handleWheelBound, { passive: false });

    // Initial full sync & start runtime
    this.syncState(initialState, true);
    this.runtime.start((dt, elapsedSec, scratch) => this.onFrame(dt, elapsedSec, scratch));
  }

  public syncState(next: ObservatorySyncState, forceCameraSnap = false): void {
    const prevPreset = this.state.cameraPreset;
    const prevAutoOrbit = this.state.autoOrbit;
    const prevLighting = this.currentLighting;
    this.state = next;
    if (!forceCameraSnap && !prevAutoOrbit && next.autoOrbit) {
      this.manualOrbitOverride = false;
    }

    // 1. Dirty-checked Studio PMREM Lighting Switch (Rule 10)
    const lightingChanged = prevLighting !== next.lightingMode;
    if (lightingChanged) {
      this.applyLightingMode(next.lightingMode);
      if (prevLighting !== null) {
        this.runtime.skipTransientPerfFrames(2);
      }
    }

    // 2. Camera Preset transition (manual preset cancels Guided Tour gracefully)
    if (forceCameraSnap || prevPreset !== next.cameraPreset) {
      if (!forceCameraSnap) {
        this.guidedTour.cancel('preset-override');
      }
      this.setCameraPresetTarget(next.cameraPreset, forceCameraSnap);
    }

    // 3. User play/pause synced to telemetry guard & opt-in audio foley
    this.runtime.setUserPaused(!next.isPlaying);
    this.audioFoley.setSimulationPlaying(next.isPlaying);

    // 4. Discrete protocol foley cues (only when user opted into Sound)
    const nextView = next.round.pacemaker.effectiveView;
    const nextQuarantined = next.round.validators.filter((v) => v.isQuarantined).length;
    if (!forceCameraSnap) {
      if (this.lastQuarantinedCount >= 0 && nextQuarantined > this.lastQuarantinedCount) {
        this.audioFoley.triggerCue('BYZANTINE_SLASH');
      } else if (this.lastRoundView >= 0 && nextView !== this.lastRoundView) {
        this.audioFoley.triggerCue(
          next.round.metrics.committed ? 'FINALITY_LOCK_CHORD' : 'LEADER_BATON_TICK',
          nextView
        );
      }
    }
    this.lastRoundView = nextView;
    this.lastQuarantinedCount = nextQuarantined;

    // 5. Rebuild validator amphitheater placement, instanced matrices, beams & slashing arcs
    this.rebuildConsensusGeometry();

    // 6. Dirty-checked shadow refresh (only when lighting, partition, or validator layout/quarantine actually changes)
    const shadowLayoutSig = `${next.lightingMode}|${next.partitionSplitPct}|${next.round.validators
      .map((v) => `${v.validatorId}:${v.status}:${v.isQuarantined ? 1 : 0}`)
      .join(',')}`;
    if (lightingChanged || shadowLayoutSig !== this.lastShadowLayoutSig) {
      this.lastShadowLayoutSig = shadowLayoutSig;
      this.runtime.invalidateShadows();
    }
    this.updateCalloutProjection(true);
  }

  public triggerCameraReset(): void {
    this.guidedTour.cancel('preset-override');
    this.setCameraPresetTarget('HERO', false);
  }

  public setActivityPhase(phaseId: ConsensusActivityPhaseId, pauseAutoCycle = true): void {
    this.activityDirector.setPhase(phaseId, { pauseAutoCycle });
  }

  public setActivityAutoCycle(enabled: boolean): void {
    this.activityDirector.setAutoCycle(enabled);
  }

  public getActivitySnapshot(): ConsensusActivitySnapshot {
    return this.activityDirector.getSnapshot();
  }

  public toggleGuidedTour(): ConsensusGuidedTourSnapshot {
    if (this.guidedTour.isActive) {
      return this.guidedTour.cancel('user-toggle');
    }
    return this.guidedTour.start(this.camera.position, this.controls.target, 0);
  }

  public startGuidedTour(stopIndex = 0): ConsensusGuidedTourSnapshot {
    return this.guidedTour.goToStop(stopIndex, this.camera.position, this.controls.target);
  }

  public stepGuidedTour(delta: 1 | -1): ConsensusGuidedTourSnapshot {
    return this.guidedTour.stepStop(delta, this.camera.position, this.controls.target);
  }

  public cancelGuidedTour(): ConsensusGuidedTourSnapshot {
    return this.guidedTour.cancel('user-toggle');
  }

  public getTourSnapshot(): ConsensusGuidedTourSnapshot {
    return this.guidedTour.getSnapshot();
  }

  public toggleAudioFoley(): ConsensusAudioFoleySnapshot {
    return this.audioFoley.toggle();
  }

  public setAudioFoleyEnabled(enabled: boolean): ConsensusAudioFoleySnapshot {
    return this.audioFoley.setEnabled(enabled);
  }

  public setAudioExternallyPaused(paused: boolean): void {
    this.audioFoley.setExternallyPaused(paused);
  }

  public triggerAudioCue(cue: ConsensusFoleyCue, indexHint = 0): void {
    this.audioFoley.triggerCue(cue, indexHint);
  }

  public getAudioFoleySnapshot(): ConsensusAudioFoleySnapshot {
    return this.audioFoley.getSnapshot();
  }

  public zoomByFactor(factor: number): void {
    this.guidedTour.cancel('manual-zoom');
    this.manualOrbitOverride = true;
    this.cameraLerpActive = false;
    const offset = this.tmpVecA.copy(this.camera.position).sub(this.controls.target);
    const nextLen = THREE.MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    offset.setLength(nextLen);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  private playPhaseFoley(phaseId: ConsensusActivityPhaseId): void {
    if (phaseId === 'LEADER_PROPOSE') {
      this.audioFoley.triggerCue('LEADER_BATON_TICK', this.state.round.pacemaker.effectiveView);
    } else if (phaseId === 'QUORUM_VOTE') {
      this.audioFoley.triggerCue('QUORUM_VOTE_CHORD');
    } else if (phaseId === 'BYZANTINE_TRAP') {
      this.audioFoley.triggerCue('BYZANTINE_SLASH');
    } else {
      this.audioFoley.triggerCue('FINALITY_LOCK_CHORD');
    }
  }

  private applyLightingMode(mode: StudioLightingMode): void {
    this.currentLighting = mode;
    this.pmremRigs[mode].applyToScene(this.scene);

    if (mode === 'SWISS_DAYLIGHT') {
      this.scene.background = new THREE.Color('#dfe7f1');
      this.fog.color.set('#dfe7f1');
      this.fog.density = 0.011;
      this.hemiLight.color.set('#ffffff');
      this.hemiLight.groundColor.set('#b4aea3');
      this.hemiLight.intensity = 1.28;
      this.keyLight.color.set('#fff9ef');
      this.keyLight.intensity = 2.65;
      this.keyLight.position.set(12, 20, 14);
      this.rimLight.color.set('#a8c9f8');
      this.rimLight.intensity = 1.05;
      this.runtime.renderer.toneMappingExposure = 1.02;
      this.deckMat.map = this.limestoneStack.map;
      this.deckMat.normalMap = this.limestoneStack.normalMap;
      this.deckMat.roughnessMap = this.limestoneStack.roughnessMap;
      this.deckMat.needsUpdate = true;
      this.quorumWaveMat.uniforms.uDaylightFactor.value = 1.0;
      this.qcPrismMat.uniforms.uDaylightFactor.value = 1.0;
    } else if (mode === 'MIDNIGHT_AUDIT') {
      this.scene.background = new THREE.Color('#040712');
      this.fog.color.set('#040712');
      this.fog.density = 0.018;
      this.hemiLight.color.set('#7dd3fc');
      this.hemiLight.groundColor.set('#050814');
      this.hemiLight.intensity = 0.72;
      this.keyLight.color.set('#fbbf24');
      this.keyLight.intensity = 2.2;
      this.keyLight.position.set(-10, 17, 11);
      this.rimLight.color.set('#10b981');
      this.rimLight.intensity = 1.55;
      this.runtime.renderer.toneMappingExposure = 1.12;
      this.deckMat.map = this.basaltStack.map;
      this.deckMat.normalMap = this.basaltStack.normalMap;
      this.deckMat.roughnessMap = this.basaltStack.roughnessMap;
      this.deckMat.needsUpdate = true;
      this.quorumWaveMat.uniforms.uDaylightFactor.value = 0.0;
      this.qcPrismMat.uniforms.uDaylightFactor.value = 0.0;
    } else {
      // Signature DARK #3: Deep Indigo-Obsidian & Burnished-Gold Quorum
      this.scene.background = new THREE.Color('#0a0f1f');
      this.fog.color.set('#0a0f1f');
      this.fog.density = 0.0145;
      this.hemiLight.color.set('#b8cff8');
      this.hemiLight.groundColor.set('#11182c');
      this.hemiLight.intensity = 0.98;
      this.keyLight.color.set('#ffe4b5');
      this.keyLight.intensity = 2.48;
      this.keyLight.position.set(11, 18, 12);
      this.rimLight.color.set('#6b8cff');
      this.rimLight.intensity = 1.42;
      this.runtime.renderer.toneMappingExposure = 1.08;
      this.deckMat.map = this.basaltStack.map;
      this.deckMat.normalMap = this.basaltStack.normalMap;
      this.deckMat.roughnessMap = this.basaltStack.roughnessMap;
      this.deckMat.needsUpdate = true;
      this.quorumWaveMat.uniforms.uDaylightFactor.value = 0.0;
      this.qcPrismMat.uniforms.uDaylightFactor.value = 0.0;
    }
  }

  private setCameraPresetTarget(preset: CameraPreset, snap: boolean): void {
    this.activeCameraPreset = preset;
    this.manualOrbitOverride = false;
    if (preset === 'LEADER_STAR') {
      const leaderAnchor =
        this.anchors.find((a) => {
          const v = this.state.round.validators.find((item) => item.validatorId === a.validatorId);
          return Boolean(v?.isLeader);
        }) ?? this.anchors[0];
      if (leaderAnchor) {
        this.targetCamPos.set(leaderAnchor.x * 1.32, 6.2, leaderAnchor.z + 7.4);
        this.targetLookAt.set(leaderAnchor.x * 0.45, 2.5, leaderAnchor.z * 0.55 - 0.3);
      } else {
        this.targetCamPos.set(5.5, 6.5, 9.6);
        this.targetLookAt.set(0, 2.5, -0.5);
      }
    } else if (preset === 'ZIGGURAT_MACRO') {
      this.targetCamPos.set(3.8, 5.1, 6.2);
      this.targetLookAt.set(0, 2.85, -0.55);
    } else if (preset === 'TOP_DOWN') {
      this.targetCamPos.set(0.01, 19.2, 4.2);
      this.targetLookAt.set(0, 0.4, -1.6);
    } else {
      // Unobstructed 220-deg Horseshoe & Ziggurat Hero Framing
      this.targetCamPos.set(0, 9.6, 16.3);
      this.targetLookAt.set(0, 2.35, -0.8);
    }

    if (snap) {
      this.camera.position.copy(this.targetCamPos);
      this.controls.target.copy(this.targetLookAt);
      this.controls.update();
      this.cameraLerpActive = false;
    } else {
      this.cameraLerpActive = true;
    }
  }

  private rebuildConsensusGeometry(): void {
    const validators = this.state.round.validators;
    const n = Math.min(validators.length, MAX_INSTANCES);
    const splitPct = this.state.partitionSplitPct;
    const majorityCount = Math.ceil((n * splitPct) / 100);

    // 220-deg stepped horseshoe sweeping across rear semicircle (-18 deg to +198 deg)
    const arcStart = (-16 * Math.PI) / 180;
    const arcEnd = (196 * Math.PI) / 180;

    this.anchors = [];
    this.obeliskPlinths.count = n;
    this.obeliskShafts.count = n;
    this.obeliskPrisms.count = n;
    this.obeliskCrowns.count = n;

    let quarantineIdx = 0;
    let leaderAnchor: ValidatorAnchor | null = null;
    let selectedAnchor: ValidatorAnchor | null = null;

    for (let i = 0; i < n; i++) {
      const v = validators[i];
      const frac = n > 1 ? i / (n - 1) : 0.5;
      const angle = arcStart + (arcEnd - arcStart) * frac;
      // Stagger alternate nodes across Tier 1 (r=5.45) and Tier 2 (r=7.05) when n > 10 for grand amphitheater depth!
      const isOuterTier = n > 10 && i % 2 === 1;
      const radius = isOuterTier ? 7.05 : 5.42;
      const deckY = isOuterTier ? 0.72 : 0.34;
      const x = Math.cos(angle) * radius;
      const z = -Math.sin(angle) * radius - 0.55;

      const isMinorityPartition = splitPct < 100 && i >= majorityCount;
      const stakeScale = Math.max(0.45, Math.min(1.08, v.currentStake / 10500));
      const plinthHeightScale = v.isQuarantined ? Math.max(0.35, 1.0 - v.slashPercent / 42) : 1.0;
      const plinthTopY = deckY + 0.36 * plinthHeightScale;
      const shaftScaleY = (0.78 + stakeScale * 0.54) * (v.isLeader ? 1.18 : 1.0) * (v.isQuarantined ? 0.72 : 1.0);
      const shaftTopY = plinthTopY + 2.12 * shaftScaleY;

      const anchor: ValidatorAnchor = {
        validatorId: v.validatorId,
        x,
        z,
        baseY: deckY,
        topY: shaftTopY,
        angle,
        isMinorityPartition
      };
      this.anchors.push(anchor);
      if (v.isLeader) leaderAnchor = anchor;
      if (v.validatorId === this.state.selectedValidatorId) selectedAnchor = anchor;

      // 1. Burnished-Gold Stake Plinth (physically slashes downward on equivocation!)
      this.dummyObj.position.set(x, deckY + 0.18 * plinthHeightScale, z);
      this.dummyObj.rotation.set(0, -angle, 0);
      this.dummyObj.scale.set(1, plinthHeightScale, 1);
      this.dummyObj.updateMatrix();
      this.obeliskPlinths.setMatrixAt(i, this.dummyObj.matrix);

      // 2. Sculpted Obsidian Validator Obelisk Shaft
      this.dummyObj.position.set(x, plinthTopY, z);
      this.dummyObj.rotation.set(0, -angle, 0);
      this.dummyObj.scale.set(1, shaftScaleY, 1);
      this.dummyObj.updateMatrix();
      this.obeliskShafts.setMatrixAt(i, this.dummyObj.matrix);

      const statusHex = statusToColorHex(v.status, isMinorityPartition);
      this.tmpColor.setHex(
        v.isQuarantined ? 0xb83548 : v.isLeader ? 0xd9a742 : isMinorityPartition ? 0x526482 : 0x5c79ab
      );
      this.obeliskShafts.setColorAt(i, this.tmpColor);

      // 3. Physical Glass QC Prism Core hovering cleanly inside top capital
      this.dummyObj.position.set(x, shaftTopY + 0.24, z);
      this.dummyObj.rotation.set(0, angle * 1.5, 0);
      this.dummyObj.scale.set(1, 1.38, 1);
      this.dummyObj.updateMatrix();
      this.obeliskPrisms.setMatrixAt(i, this.dummyObj.matrix);
      this.tmpColor.setHex(statusHex);
      this.obeliskPrisms.setColorAt(i, this.tmpColor);

      // 4. Status Beacon Collar
      this.dummyObj.position.set(x, plinthTopY + 0.08, z);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(1.22, 1.0, 1.22);
      this.dummyObj.updateMatrix();
      this.obeliskCrowns.setMatrixAt(i, this.dummyObj.matrix);
      this.obeliskCrowns.setColorAt(i, this.tmpColor);

      // 5. Quarantine Halo for Byzantine/Tombstoned validators
      if (v.isQuarantined && quarantineIdx < MAX_INSTANCES) {
        this.dummyObj.position.set(x, plinthTopY + 1.15 * shaftScaleY, z);
        this.dummyObj.rotation.set(0.24, angle, 0);
        this.dummyObj.scale.set(1, 1, 1);
        this.dummyObj.updateMatrix();
        this.quarantineCollars.setMatrixAt(quarantineIdx, this.dummyObj.matrix);
        quarantineIdx += 1;
      }
    }

    this.obeliskPlinths.instanceMatrix.needsUpdate = true;
    this.obeliskShafts.instanceMatrix.needsUpdate = true;
    this.obeliskPrisms.instanceMatrix.needsUpdate = true;
    this.obeliskCrowns.instanceMatrix.needsUpdate = true;
    if (this.obeliskShafts.instanceColor) this.obeliskShafts.instanceColor.needsUpdate = true;
    if (this.obeliskPrisms.instanceColor) this.obeliskPrisms.instanceColor.needsUpdate = true;
    if (this.obeliskCrowns.instanceColor) this.obeliskCrowns.instanceColor.needsUpdate = true;

    this.quarantineCollars.count = quarantineIdx;
    this.quarantineCollars.instanceMatrix.needsUpdate = true;

    // Position Selected Validator Reticle
    const selTarget = selectedAnchor ?? leaderAnchor ?? this.anchors[0];
    if (selTarget) {
      this.selectionHalo.position.set(selTarget.x, selTarget.baseY + 0.05, selTarget.z);
      this.selectionHalo.visible = true;
    }

    // Position Gold Leader Orbital Crown
    const activeLeader = leaderAnchor ?? this.anchors[0];
    if (activeLeader) {
      this.leaderCrownGroup.position.set(activeLeader.x, activeLeader.topY + 0.72, activeLeader.z);
      this.leaderCrownGroup.visible = true;
    }

    // Update Ziggurat Strata Glow & Apex State
    const committed = this.state.round.metrics.committed && splitPct >= 70;
    const safetyBreach = !this.state.round.protocolInvariant.safetyProven;
    const strataColors = safetyBreach
      ? [0xef4444, 0xef4444, 0xf59e0b, 0xef4444]
      : committed
        ? [0x10b981, 0x10b981, 0xf5b841, 0x38bdf8]
        : [0x10b981, 0xf59e0b, 0x6366f1, 0xef4444];

    for (let i = 0; i < this.zigguratStrata.length; i++) {
      const mat = this.zigguratStrata[i].material as THREE.MeshStandardMaterial;
      mat.emissive.setHex(strataColors[i]);
      mat.emissiveIntensity = i === this.state.activePhaseIndex ? 0.85 : 0.34;
    }

    // Update 5 Shader Uniforms
    const quorumRatio = Math.min(
      1,
      this.state.round.protocolInvariant.activeValidatorCount /
        Math.max(1, this.state.round.protocolInvariant.validatorCount)
    );
    this.quorumWaveMat.uniforms.uPhaseIndex.value = this.state.activePhaseIndex;
    this.quorumWaveMat.uniforms.uQuorumRatio.value = quorumRatio;
    this.quorumWaveMat.uniforms.uSafetyBreach.value = safetyBreach ? 1.0 : 0.0;

    if (safetyBreach) {
      (this.qcPrismMat.uniforms.uCoreColor.value as THREE.Color).set('#ef4444');
      (this.qcPrismMat.uniforms.uRimColor.value as THREE.Color).set('#fca5a5');
      this.packetBusMat.uniforms.uMode.value = 3.0;
    } else if (!committed) {
      (this.qcPrismMat.uniforms.uCoreColor.value as THREE.Color).set('#f59e0b');
      (this.qcPrismMat.uniforms.uRimColor.value as THREE.Color).set('#fde68a');
      this.packetBusMat.uniforms.uMode.value = 2.0;
    } else {
      (this.qcPrismMat.uniforms.uCoreColor.value as THREE.Color).set('#ebb038');
      (this.qcPrismMat.uniforms.uRimColor.value as THREE.Color).set('#7dd3fc');
      this.packetBusMat.uniforms.uMode.value = this.state.round.pacemaker.triggered ? 2.0 : 1.0;
    }

    // Rebuild Leader -> Ziggurat PacketStreamBusGLSL Fiber Conduit
    if (this.leaderConduitMesh) {
      this.leaderConduitMesh.geometry.dispose();
      this.leaderToZigguratGroup.remove(this.leaderConduitMesh);
      this.leaderConduitMesh = null;
    }
    if (activeLeader) {
      const start = new THREE.Vector3(activeLeader.x, activeLeader.topY + 0.35, activeLeader.z);
      const end = new THREE.Vector3(ZIGGURAT_CENTER.x, 4.38, ZIGGURAT_CENTER.z);
      const mid = start.clone().lerp(end, 0.5);
      mid.y += 2.15;
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.085, 8, false);
      this.leaderConduitMesh = new THREE.Mesh(tubeGeo, this.packetBusMat);
      this.leaderConduitMesh.userData.losIgnore = true;
      this.leaderToZigguratGroup.add(this.leaderConduitMesh);
    }

    // Rebuild Vote Web (HotStuff O(n) Star vs PBFT O(n^2) All-to-All Mesh) in 1 LineSegments
    const honestAnchors = this.anchors.filter((a) => {
      const v = validators.find((item) => item.validatorId === a.validatorId);
      return v && (v.status === 'HONEST' || v.status === 'LEADER') && !a.isMinorityPartition;
    });

    const segments: number[] = [];
    this.pulsePaths = [];

    if (this.state.protocolMeshMode === 'PBFT_QUADRATIC') {
      // Dense O(n^2) all-to-all mesh across active validators
      (this.voteWebLine.material as THREE.LineBasicMaterial).color.setHex(0xf97316);
      (this.voteWebLine.material as THREE.LineBasicMaterial).opacity = 0.55;
      for (let i = 0; i < honestAnchors.length; i++) {
        for (let j = i + 1; j < honestAnchors.length; j++) {
          const a = honestAnchors[i];
          const b = honestAnchors[j];
          segments.push(a.x, a.topY + 0.28, a.z, b.x, b.topY + 0.28, b.z);
          if (this.pulsePaths.length < MAX_VOTE_PULSES && (i + j) % 2 === 0) {
            this.pulsePaths.push({
              from: new THREE.Vector3(a.x, a.topY + 0.28, a.z),
              to: new THREE.Vector3(b.x, b.topY + 0.28, b.z),
              speed: 0.45 + ((i * 7 + j) % 5) * 0.08,
              offset: ((i * 13 + j * 5) % 100) / 100
            });
          }
        }
      }
    } else if (activeLeader) {
      // Linear O(n) HotStuff BLS threshold-signature star converging into Gold Leader
      (this.voteWebLine.material as THREE.LineBasicMaterial).color.setHex(0x60a5fa);
      (this.voteWebLine.material as THREE.LineBasicMaterial).opacity = 0.72;
      const lPos = new THREE.Vector3(activeLeader.x, activeLeader.topY + 0.35, activeLeader.z);
      for (let i = 0; i < honestAnchors.length; i++) {
        const a = honestAnchors[i];
        if (a.validatorId === activeLeader.validatorId) continue;
        segments.push(a.x, a.topY + 0.28, a.z, lPos.x, lPos.y, lPos.z);
        if (this.pulsePaths.length < MAX_VOTE_PULSES) {
          this.pulsePaths.push({
            from: new THREE.Vector3(a.x, a.topY + 0.28, a.z),
            to: lPos.clone(),
            speed: 0.52 + (i % 4) * 0.08,
            offset: (i / Math.max(1, honestAnchors.length)) % 1
          });
        }
      }
    }

    if (segments.length === 0) {
      segments.push(0, 0, 0, 0, 0.01, 0);
    }
    this.voteWebLine.geometry.dispose();
    const nextWebGeo = new THREE.BufferGeometry();
    nextWebGeo.setAttribute('position', new THREE.Float32BufferAttribute(segments, 3));
    this.voteWebLine.geometry = nextWebGeo;
    this.votePulseMesh.count = this.pulsePaths.length;

    // Update Cutaway Network-Partition Split-Brain Firewall Curtain
    const partitionActive = splitPct < 100;
    this.firewallMat.uniforms.uActiveStrength.value = partitionActive ? 0.88 : 0.22;
    this.firewallMat.uniforms.uHalted.value = splitPct <= 60 ? 1.0 : 0.0;
    if (partitionActive && this.anchors.length >= 2) {
      const splitIdx = Math.min(this.anchors.length - 1, Math.max(1, majorityCount));
      const a0 = this.anchors[splitIdx - 1];
      const a1 = this.anchors[splitIdx];
      const midAngle = (a0.angle + a1.angle) * 0.5;
      // Rotate cutaway firewall curtain to physically bisect Majority vs Minority across amphitheater!
      this.firewallCurtainMesh.position.set(0, 2.75, 0);
      this.firewallCurtainMesh.rotation.set(0, midAngle, 0);
      this.firewallCurtainMesh.scale.set(1.0, 1.0, 1.0);
    } else {
      // Nominal mode: subtle architectural containment veil behind rear colonnade (zero hero occlusion!)
      this.firewallCurtainMesh.position.set(0, 2.7, -8.35);
      this.firewallCurtainMesh.rotation.set(0, 0, 0);
      this.firewallCurtainMesh.scale.set(0.86, 0.62, 1.0);
    }

    // Rebuild GLSL #5: Byzantine Equivocation Double-Sign Slashing Lightning Ribbons
    for (const m of this.lightningMeshes) {
      m.geometry.dispose();
      this.lightningGroup.remove(m);
    }
    this.lightningMeshes = [];

    const quarantinedAnchors = this.anchors.filter((a) => {
      const v = validators.find((item) => item.validatorId === a.validatorId);
      return Boolean(v?.isQuarantined);
    });

    if (quarantinedAnchors.length > 0) {
      this.lightningMat.uniforms.uActive.value = 1.0;
      const anvil = new THREE.Vector3(ZIGGURAT_CENTER.x, 3.65, ZIGGURAT_CENTER.z);
      for (const qa of quarantinedAnchors) {
        const start = new THREE.Vector3(qa.x, qa.topY + 0.3, qa.z);
        const mid = start.clone().lerp(anvil, 0.5);
        mid.y += 1.45;
        const curve = new THREE.QuadraticBezierCurve3(start, mid, anvil);
        const geo = new THREE.TubeGeometry(curve, 24, 0.085, 6, false);
        const mesh = new THREE.Mesh(geo, this.lightningMat);
        mesh.userData.losIgnore = true;
        this.lightningGroup.add(mesh);
        this.lightningMeshes.push(mesh);
      }
    } else {
      // Keep SlashingLightningGLSL warm as a subtle standby fraud-proof sentinel arc on rear rail
      this.lightningMat.uniforms.uActive.value = 0.22;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-2.4, 6.45, -8.4),
        new THREE.Vector3(0, 6.72, -8.4),
        new THREE.Vector3(2.4, 6.45, -8.4)
      );
      const geo = new THREE.TubeGeometry(curve, 18, 0.04, 6, false);
      const mesh = new THREE.Mesh(geo, this.lightningMat);
      mesh.userData.losIgnore = true;
      this.lightningGroup.add(mesh);
      this.lightningMeshes.push(mesh);
    }

    // Sync Living World 3D Automata (Brass Leader-Baton Carriage, Quorum Pedestal, Relay Satellites, Slashing Cages & Emerald Shields)
    const livingAnchors: LivingActorValidatorAnchor[] = this.anchors.map((a, idx) => {
      const v = validators[idx];
      return {
        ...a,
        isLeader: Boolean(v?.isLeader),
        isQuarantined: Boolean(v?.isQuarantined),
        isHonest: v?.status === 'HONEST'
      };
    });
    this.livingActors.syncContext({
      anchors: livingAnchors,
      round: this.state.round,
      lightingMode: this.state.lightingMode,
      zigguratCenter: ZIGGURAT_CENTER
    });
  }

  private onFrame(dt: number, elapsedSec: number, scratch: StageScratchPool): void {
    // 0. Step Living World Choreography Director & animate 3D Actors (clamped dt, 0 allocs)
    const activitySnap = this.activityDirector.step(dt);
    this.livingActors.update(elapsedSec, activitySnap, this.state.lightingMode, scratch);

    // 1. Update all 5 GLSL shader clocks (zero allocations!)
    this.packetBusMat.uniforms.uTime.value = elapsedSec;
    this.quorumWaveMat.uniforms.uTime.value = elapsedSec;
    this.qcPrismMat.uniforms.uTime.value = elapsedSec;
    this.qcPrismMat.uniforms.uCommitPulse.value = 0.65 + 0.35 * Math.sin(elapsedSec * 2.6);
    this.firewallMat.uniforms.uTime.value = elapsedSec;
    this.lightningMat.uniforms.uTime.value = elapsedSec;

    // 2. Smoothly animate Ziggurat Apex Core & Spinning Brass HotStuff Pacemaker Clock Ring
    this.zigguratApexCore.rotation.y = elapsedSec * 0.55;
    this.zigguratApexCore.position.y = 4.38 + Math.sin(elapsedSec * 2.1) * 0.10;

    const paceSpeed = this.state.round.pacemaker.triggered ? 1.15 : 0.38;
    this.pacemakerRingGroup.rotation.y = elapsedSec * paceSpeed;
    this.pacemakerGimbalA.rotation.z = elapsedSec * 0.52;
    this.pacemakerGimbalB.rotation.x = -elapsedSec * 0.44;
    this.leaderCrownGroup.rotation.y = -elapsedSec * 0.85;

    // Subtle elevation breathing on active partition firewall
    const targetBlend = this.state.partitionSplitPct < 100 ? 1 : 0;
    this.firewallBlend = dampValue(this.firewallBlend, targetBlend, 6.0, dt);

    // 3. Animate optical BLS / PBFT vote pulses along curves (1 InstancedMesh, 0 allocations)
    const isPbft = this.state.protocolMeshMode === 'PBFT_QUADRATIC';
    this.tmpColor.setHex(isPbft ? 0xfb923c : 0x7dd3fc);
    for (let i = 0; i < this.pulsePaths.length; i++) {
      const path = this.pulsePaths[i];
      const u = (elapsedSec * path.speed + path.offset) % 1;
      const p = scratch.vec3A.lerpVectors(path.from, path.to, u);
      p.y += Math.sin(u * Math.PI) * (isPbft ? 0.65 : 1.05);
      this.dummyObj.position.copy(p);
      this.dummyObj.rotation.set(0, 0, 0);
      const s = 0.78 + 0.32 * Math.sin(u * Math.PI);
      this.dummyObj.scale.set(s, s, s);
      this.dummyObj.updateMatrix();
      this.votePulseMesh.setMatrixAt(i, this.dummyObj.matrix);
      this.votePulseMesh.setColorAt(i, this.tmpColor);
    }
    if (this.pulsePaths.length > 0) {
      this.votePulseMesh.instanceMatrix.needsUpdate = true;
      if (this.votePulseMesh.instanceColor) this.votePulseMesh.instanceColor.needsUpdate = true;
    }

    // 0b. Periodic rotating HotStuff Leader-Baton escapement ticks (only when Sound is opted in & live)
    const tickCadenceSec = this.state.round.pacemaker.triggered ? 0.95 : 1.65;
    if (this.audioFoley.isAudible && dt > 0 && elapsedSec - this.lastBatonTickSec >= tickCadenceSec) {
      this.lastBatonTickSec = elapsedSec;
      this.audioFoley.triggerLeaderBatonTick(
        this.state.round.pacemaker.effectiveView + activitySnap.phaseIndex
      );
    }

    // 4. Camera transition: 4-Stop Guided Tour (C2 spherical) > Preset lerp > Gentle auto-orbit
    if (this.guidedTour.isActive && !this.userDragging) {
      const tourTimeScale = this.runtime.renderTier === 'balanced-swiftshader' ? 2.4 : 1.0;
      this.guidedTour.step(dt, this.camera.position, this.controls.target, tourTimeScale);
    } else if (this.cameraLerpActive && !this.userDragging) {
      dampVector3(this.camera.position, this.targetCamPos, 6.5, dt);
      dampVector3(this.controls.target, this.targetLookAt, 6.5, dt);
      if (
        this.camera.position.distanceToSquared(this.targetCamPos) < 0.002 &&
        this.controls.target.distanceToSquared(this.targetLookAt) < 0.002
      ) {
        this.cameraLerpActive = false;
      }
    } else if (
      this.state.autoOrbit &&
      !this.userDragging &&
      !this.manualOrbitOverride &&
      dt > 0 &&
      this.activeCameraPreset === 'HERO'
    ) {
      // Gentle cinematic sway (+/- 14 deg) across the open front of the 220-deg horseshoe!
      const swayAngle = Math.sin(elapsedSec * 0.22) * 0.24;
      const dist = 15.6;
      const targetX = Math.sin(swayAngle) * dist;
      const targetZ = Math.cos(swayAngle) * dist;
      this.camera.position.x = dampValue(this.camera.position.x, targetX, 3.0, dt);
      this.camera.position.z = dampValue(this.camera.position.z, targetZ, 3.0, dt);
    }

    this.controls.update();
    if (this.camera.position.y < 2.4) {
      this.camera.position.y = 2.4;
    }
    const clampedTarget = clampObservatoryPanTarget(
      this.controls.target.x,
      this.controls.target.y,
      this.controls.target.z,
      this.panClampScratch
    );
    this.controls.target.set(clampedTarget.x, clampedTarget.y, clampedTarget.z);
    const cut = computeObservatoryColonnadeCutaway(
      this.camera.position.y,
      this.camera.position.z,
      this.cutawayScratch
    );
    this.rearColonnadeGroup.visible = cut.showRearColonnade;
    this.updateCalloutProjection(false);
  }

  private pickValidatorAtPointer(clientX: number, clientY: number): string | null {
    const rect = this.runtime.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.runtime.scratch.vec2A.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.runtime.scratch.raycaster.setFromCamera(this.runtime.scratch.vec2A, this.camera);
    const hits = this.runtime.scratch.raycaster.intersectObjects(
      [this.obeliskShafts, this.obeliskPrisms, this.obeliskPlinths],
      false
    );
    if (hits.length === 0) return null;
    const instanceId = hits[0].instanceId;
    if (instanceId === undefined || instanceId < 0 || instanceId >= this.anchors.length) {
      return null;
    }
    return this.anchors[instanceId].validatorId;
  }

  private handleContextMenu(ev: MouseEvent): void {
    ev.preventDefault();
  }

  private handlePointerDown(ev: PointerEvent): void {
    this.pointerDownPos.x = ev.clientX;
    this.pointerDownPos.y = ev.clientY;
    if (ev.pointerType === 'touch') {
      this.activeTouchPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (this.activeTouchPointers.size === 2) {
        const pts = Array.from(this.activeTouchPointers.values());
        this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
    }
  }

  private handlePointerMove(ev: PointerEvent): void {
    if (ev.pointerType === 'touch' && this.activeTouchPointers.has(ev.pointerId)) {
      this.activeTouchPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (this.activeTouchPointers.size === 2) {
        const pts = Array.from(this.activeTouchPointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this.lastPinchDist !== null && this.lastPinchDist > 8 && dist > 8) {
          const factor = Math.max(0.86, Math.min(1.16, this.lastPinchDist / dist));
          this.zoomByFactor(factor);
        }
        this.lastPinchDist = dist;
        return;
      }
    }
    if (this.userDragging) return;
    const picked = this.pickValidatorAtPointer(ev.clientX, ev.clientY);
    this.runtime.renderer.domElement.style.cursor = picked ? 'pointer' : 'grab';
    if (picked !== this.hoveredValidatorId) {
      this.hoveredValidatorId = picked;
      this.updateCalloutProjection(true);
    }
  }

  private handlePointerUp(ev: PointerEvent): void {
    if (ev.pointerType === 'touch') {
      this.activeTouchPointers.delete(ev.pointerId);
      if (this.activeTouchPointers.size < 2) {
        this.lastPinchDist = null;
      }
    }
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    if (Math.hypot(ev.clientX - this.pointerDownPos.x, ev.clientY - this.pointerDownPos.y) > 7) {
      return;
    }
    const picked = this.pickValidatorAtPointer(ev.clientX, ev.clientY);
    if (picked) {
      this.onSelectValidator(picked);
    }
  }

  private handlePointerCancel(ev: PointerEvent): void {
    this.activeTouchPointers.delete(ev.pointerId);
    if (this.activeTouchPointers.size < 2) {
      this.lastPinchDist = null;
    }
  }

  private handlePointerLeave(): void {
    if (this.hoveredValidatorId !== null) {
      this.hoveredValidatorId = null;
      this.updateCalloutProjection(true);
    }
  }

  /**
   * Rule 12 Anti-Scroll-Trap Handler:
   * Bare wheel events NEVER call preventDefault() so page scrolling works natively.
   * Only Ctrl / Meta / Alt + Wheel zooms the 3D camera.
   */
  private handleWheel(ev: WheelEvent): void {
    if (!(ev.ctrlKey || ev.metaKey || ev.altKey)) {
      return;
    }
    ev.preventDefault();
    const factor = ev.deltaY > 0 ? 1.12 : 0.89;
    this.zoomByFactor(factor);
  }

  private updateCalloutProjection(force: boolean): void {
    if (!this.onCalloutUpdate) return;
    const targetId = this.hoveredValidatorId;
    if (!targetId) {
      if (this.lastCalloutKey.str !== 'HIDDEN') {
        this.lastCalloutKey.str = 'HIDDEN';
        this.onCalloutUpdate({
          visible: false,
          validatorId: '',
          moniker: '',
          status: 'HONEST',
          subtitle: '',
          screenX: 0,
          screenY: 0
        });
      }
      return;
    }

    const anchor = this.anchors.find((a) => a.validatorId === targetId);
    const val = this.state.round.validators.find((v) => v.validatorId === targetId);
    if (!anchor || !val) return;

    const w = this.runtime.container.clientWidth || 1000;
    const h = this.runtime.container.clientHeight || 600;
    this.tmpVecB.set(anchor.x, anchor.topY + 0.65, anchor.z).project(this.camera);
    const sx = Math.round((this.tmpVecB.x * 0.5 + 0.5) * w);
    const sy = Math.round((-this.tmpVecB.y * 0.5 + 0.5) * h);
    const subtitle = `${val.currentStake.toLocaleString('en-US')} CHR · ${val.slashPercent > 0 ? `-${val.slashPercent}% SLASH` : val.lastPhaseVoted}`;
    const key = `${targetId}:${val.status}:${subtitle}:${Math.round(sx / 4)}:${Math.round(sy / 4)}`;
    if (!force && key === this.lastCalloutKey.str) return;
    this.lastCalloutKey.str = key;

    this.onCalloutUpdate({
      visible: this.tmpVecB.z < 1 && sx > 16 && sx < w - 16 && sy > 16 && sy < h - 16,
      validatorId: val.validatorId,
      moniker: val.moniker,
      status: val.status,
      subtitle,
      screenX: Math.min(w - 220, Math.max(16, sx + 14)),
      screenY: Math.min(h - 76, Math.max(16, sy - 58))
    });
  }

  public dispose(): void {
    const canvas = this.runtime.renderer.domElement;
    canvas.removeEventListener('contextmenu', this.handleContextMenuBound);
    canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    canvas.removeEventListener('pointermove', this.handlePointerMoveBound);
    canvas.removeEventListener('pointerup', this.handlePointerUpBound);
    canvas.removeEventListener('pointercancel', this.handlePointerCancelBound);
    canvas.removeEventListener('pointerleave', this.handlePointerLeaveBound);
    canvas.removeEventListener('wheel', this.handleWheelBound);
    this.unsubscribeActivity();
    this.unsubscribeTour();
    this.unsubscribeAudio();
    this.audioFoley.dispose();
    this.livingActors.dispose();
    this.controls.dispose();
    for (const s of this.pbrStacks) {
      s.dispose();
    }
    this.runtime.dispose();
  }
}
