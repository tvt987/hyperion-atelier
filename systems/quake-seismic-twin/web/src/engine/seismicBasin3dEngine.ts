import * as THREE from 'three';
import {
  BASIN_BLOCK_DEPTH,
  BASIN_BLOCK_WIDTH,
  BASIN_CRUST_DEPTH,
  HoverCalloutManager,
  LivingSeismicActors,
  OVERLAY_MODE_INDEX,
  SkyDiurnalPMREM,
  bakeCrustalTerrainDataTextures,
  clampShadowMapSize,
  createArchitecturalConcretePbr,
  createAtmosphericSkyMaterial,
  createBayWaterCutawayMaterial,
  createBrushedMetalPbr,
  createCrustalStrataCutawayMaterial,
  createCurtainWallMullionPbr,
  createDistantHeadlandMaterial,
  createInteriorParallaxMaterial,
  createItalianTravertinePbr,
  createSeismicWavefieldMaterial,
  createVolumetricFieldMaterial,
  createWaterFresnelMaterial,
  evaluateBasinElevation,
  evaluateBasinSoftness,
  syncSeismicAtmosphereUniforms,
  updateInteriorParallaxUniforms,
  updateSkyUniforms,
  updateVolumetricFieldUniforms,
  updateWaterUniforms,
  type CalloutAnchor,
  type DiurnalAtmosphereState,
  type DisposableRegistry,
  type ProjectedCalloutPin,
  type SeismicOverlayMode,
  type StageScratchPool,
} from '../graphics';
import {
  createBayWaterCutawayGeometry,
  createChamferedSlabGeometry,
  createCrustalTopGeometry,
  createDistantHeadlandGeometry,
  createSlipChevronGeometry,
  createWatertightCutawaySkirtGeometry,
} from './seismicGeometryBuilders';
import { buildTowerCrown, populateCoastalUrbanContext } from './seismicUrbanContext';
import type { SeismicDirectorSnapshot } from './seismicActivityDirector';
import type {
  BuildingIsolationResult,
  EarlyWarningResult,
  RuptureResult,
  SeismicScenarioInput,
} from './seismicPhysics';

export type SeismicCameraPreset = 'basin' | 'fault' | 'lrb' | 'aerial';
export type SeismicProbeMode = 'epicenter' | 'station' | 'inspect';
export type DiurnalPresetId = 'dawn' | 'coastal' | 'golden' | 'night';

export const DIURNAL_PRESET_HOURS: Readonly<Record<DiurnalPresetId, number>> = {
  dawn: 6.2,
  coastal: 15.5,
  golden: 17.25,
  night: 20.5,
};

export interface CameraTargetSpec {
  readonly pos: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

export const SEISMIC_CAMERA_PRESETS: Readonly<Record<SeismicCameraPreset, CameraTargetSpec>> = {
  basin: { pos: [28.5, 11.4, 41.2], target: [-0.2, 2.0, -1.5] },
  fault: { pos: [-14.0, 2.8, 52.0], target: [-12.0, -6.2, 16.0] },
  lrb: { pos: [20.2, 4.4, 3.0], target: [8.4, 2.2, -3.5] },
  aerial: { pos: [2.0, 48.0, 32.0], target: [0.5, 0.5, -1.0] },
};

export interface SeismicSceneSyncState {
  readonly input: SeismicScenarioInput;
  readonly rupture: RuptureResult;
  readonly eew: EarlyWarningResult;
  readonly isolation: BuildingIsolationResult;
  readonly overlayMode: SeismicOverlayMode;
  readonly timeOfDayHours: number;
  readonly elapsedS: number;
  readonly hoveredTargetId: string | null;
  readonly selectedTargetId: string | null;
}

export interface CrustPickResult {
  readonly kind: 'crust' | 'fault' | 'tower-fixed' | 'tower-lrb' | 'none';
  readonly worldX: number;
  readonly worldY: number;
  readonly worldZ: number;
  readonly epicentralDistanceKm?: number;
  readonly focalDepthKm?: number;
  readonly vs30Ms?: number;
}

const STATION_BASE_X = 8.4;
const TOWER_FIXED_Z = 5.4;
const TOWER_LRB_Z = -4.2;
const STATION_MID_Z = (TOWER_FIXED_Z + TOWER_LRB_Z) * 0.5;
const MAX_STORIES_SLOTS = 24;
const KM_PER_WORLD_UNIT = 2.0;
const TOWER_CORNER_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-2.08, -2.08],
  [2.08, -2.08],
  [2.08, 2.08],
  [-2.08, 2.08],
];

export class SeismicBasin3DEngine {
  public readonly scene: THREE.Scene;
  public readonly skyPmrem: SkyDiurnalPMREM;
  public readonly calloutManager = new HoverCalloutManager();

  private readonly renderer: THREE.WebGLRenderer;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly moonLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly fog: THREE.FogExp2;

  private readonly skyMat: THREE.ShaderMaterial;
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly bayCutMat: THREE.ShaderMaterial;
  private readonly wavefieldMat: THREE.ShaderMaterial;
  private readonly strataMat: THREE.ShaderMaterial;
  private readonly headlandMat: THREE.ShaderMaterial;
  private readonly fixedGlassMat: THREE.ShaderMaterial;
  private readonly lrbGlassMat: THREE.ShaderMaterial;
  private readonly cityGlassMat: THREE.ShaderMaterial;
  private readonly faultSlipMat: THREE.ShaderMaterial;
  private readonly fixedShearSheathMat: THREE.ShaderMaterial;
  private readonly lrbStatusSheathMat: THREE.ShaderMaterial;

  public readonly crustPickMeshes: THREE.Object3D[] = [];
  public readonly faultPickMeshes: THREE.Object3D[] = [];
  public readonly fixedTowerPickMeshes: THREE.Object3D[] = [];
  public readonly lrbTowerPickMeshes: THREE.Object3D[] = [];

  private readonly faultGroup: THREE.Group;
  private readonly faultPlaneMesh: THREE.Mesh;
  private readonly hypocenterHalo: THREE.Mesh;
  private readonly epicenterBeaconGroup: THREE.Group;
  private readonly slipChevronA: THREE.Mesh;
  private readonly slipChevronB: THREE.Mesh;
  private readonly pWaveCutawayShell: THREE.Mesh;
  private readonly sWaveCutawayShell: THREE.Mesh;
  private readonly pWaveShellMat: THREE.ShaderMaterial;
  private readonly sWaveShellMat: THREE.ShaderMaterial;
  private readonly pRayMat: THREE.MeshBasicMaterial;
  private readonly sRayMat: THREE.MeshBasicMaterial;
  private pRayTube: THREE.Mesh | null = null;
  private sRayTube: THREE.Mesh | null = null;
  private readonly rayPathGroup: THREE.Group;
  private lastRaySignature = '';

  private readonly fixedFloorSlabs: THREE.InstancedMesh;
  private readonly fixedGlassShafts: THREE.InstancedMesh;
  private readonly fixedCornerMullions: THREE.InstancedMesh;
  private readonly fixedCrownGroup: THREE.Group;
  private readonly fixedShearSheath: THREE.Mesh;
  private readonly driftGaugeBars: THREE.InstancedMesh;
  private readonly driftGaugeMast: THREE.Mesh;
  private readonly tmpColor = new THREE.Color();

  private readonly lrbSuperRoot: THREE.Group;
  private readonly lrbFloorSlabs: THREE.InstancedMesh;
  private readonly lrbGlassShafts: THREE.InstancedMesh;
  private readonly lrbCornerMullions: THREE.InstancedMesh;
  private readonly lrbCrownGroup: THREE.Group;
  private readonly lrbStatusSheath: THREE.Mesh;
  private readonly lrbElastomerStacks: THREE.InstancedMesh;
  private readonly lrbLeadCollars: THREE.InstancedMesh;
  private readonly lrbTopFlanges: THREE.InstancedMesh;

  private readonly boatGroupA: THREE.Group;
  private readonly boatGroupB: THREE.Group;
  private readonly livingActors: LivingSeismicActors;
  private readonly towerMetaScratch: {
    stationBaseX: number;
    towerFixedZ: number;
    towerLrbZ: number;
    plazaY: number;
    activeStories: number;
    storyStepH: number;
    fixedRoofDisp: number;
    lrbBearingDisp: number;
    lrbSuperDisp: number;
  };

  private lastAtmosphere: DiurnalAtmosphereState;
  private lastSyncSignature = '';
  private activeStories = 10;
  private storyStepH = 0.56;
  private epiWorldX = -11.4;
  private epiWorldZ = 1.6;
  private hypDepthWorld = 5.4;
  private stationWorldX = STATION_BASE_X;
  private stationWorldZ = STATION_MID_Z;
  private vpWorld = 2.35;
  private vsWorld = 1.38;
  private pArrivalS = 6.64;
  private sArrivalS = 11.39;
  private fixedPeakDriftPct = 1.44;
  private isolatedPeakDriftPct = 0.4;
  private isolatorDispCm = 24.0;
  private currentElapsedS = 13.8;
  private currentOverlay: SeismicOverlayMode = 'wavefield';
  private lastTimeHours = DIURNAL_PRESET_HOURS.coastal;
  private hoveredId: string | null = null;
  private selectedId: string | null = null;

  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler();
  private readonly boatTuples: Array<[number, number, number, number]> = [
    [25.5, 4.0, -Math.PI * 0.5, 0.72],
    [29.5, -10.5, Math.PI * 0.42, 0.65],
  ];

  private calloutAnchors: CalloutAnchor[] = [];
  private isDisposed = false;

  public constructor(
    renderer: THREE.WebGLRenderer,
    registry: DisposableRegistry,
    isSwiftShader: boolean,
  ) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2('#dde4e8', 0.00046);
    this.scene.fog = this.fog;

    this.skyPmrem = new SkyDiurnalPMREM(renderer, 'vernal');
    registry.track(this.skyPmrem);

    this.sunLight = new THREE.DirectionalLight('#ffebd2', 3.45);
    this.sunLight.castShadow = true;
    const shadowSize = clampShadowMapSize(
      isSwiftShader ? 512 : 1024,
      isSwiftShader ? 'balanced-swiftshader' : 'high-gpu',
    );
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const d = 38;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);

    this.moonLight = new THREE.DirectionalLight('#9bb8eb', 0.15);
    this.moonLight.castShadow = false;
    this.scene.add(this.moonLight);

    this.hemiLight = new THREE.HemisphereLight('#b6c8de', '#63584b', 0.96);
    this.scene.add(this.hemiLight);

    // Procedural 256x256 PBR stacks with soft micro-normals (4x faster T=0 loadLT, zero aliasing!)
    const aniso = isSwiftShader ? 1 : 4;
    const concretePbr = createArchitecturalConcretePbr({ size: 256, seed: 207, repeatX: 2, repeatY: 2, normalStrength: 0.56, registry });
    const travertinePbr = createItalianTravertinePbr({ size: 256, seed: 109, repeatX: 2, repeatY: 2, normalStrength: 0.52, registry });
    const titaniumPbr = createBrushedMetalPbr({ size: 256, seed: 311, preset: 'brushed-titanium', repeatX: 2, repeatY: 2, normalStrength: 0.48, registry });
    const bronzePbr = createBrushedMetalPbr({ size: 256, seed: 319, preset: 'fluted-bronze', flutedRibs: 0, repeatX: 2, repeatY: 2, normalStrength: 0.52, registry });
    const obsidianPbr = createBrushedMetalPbr({ size: 256, seed: 327, preset: 'anodized-obsidian', repeatX: 2, repeatY: 2, normalStrength: 0.45, registry });
    const mullionPbr = createCurtainWallMullionPbr({ size: 256, seed: 411, cols: 4, rows: 4, normalStrength: 0.58, registry });
    for (const stack of [concretePbr, travertinePbr, titaniumPbr, bronzePbr, obsidianPbr, mullionPbr]) {
      for (const tex of [stack.map, stack.normalMap, stack.roughnessMap, stack.metalnessMap]) {
        if (tex) tex.anisotropy = aniso;
      }
    }

    const concreteMat = registry.track(new THREE.MeshStandardMaterial({
      map: concretePbr.map, normalMap: concretePbr.normalMap, normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: concretePbr.roughnessMap, roughness: 0.82, metalness: 0.06,
    }));
    const travertineMat = registry.track(new THREE.MeshStandardMaterial({
      map: travertinePbr.map, normalMap: travertinePbr.normalMap, normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: travertinePbr.roughnessMap, roughness: 0.68, metalness: 0.04,
    }));
    const titaniumMat = registry.track(new THREE.MeshStandardMaterial({
      map: titaniumPbr.map, normalMap: titaniumPbr.normalMap, normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: titaniumPbr.roughnessMap, metalnessMap: titaniumPbr.metalnessMap, roughness: 0.34, metalness: 0.86,
    }));
    const bronzeMat = registry.track(new THREE.MeshStandardMaterial({
      map: bronzePbr.map, normalMap: bronzePbr.normalMap, normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: bronzePbr.roughnessMap, metalnessMap: bronzePbr.metalnessMap, roughness: 0.36, metalness: 0.82,
    }));
    const elastomerMat = registry.track(new THREE.MeshStandardMaterial({
      map: obsidianPbr.map, normalMap: obsidianPbr.normalMap, normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: obsidianPbr.roughnessMap, roughness: 0.62, metalness: 0.24, color: '#20262f',
    }));
    const leadCollarMat = registry.track(new THREE.MeshStandardMaterial({
      color: '#10b981', emissive: '#059669', emissiveIntensity: 0.55, roughness: 0.28, metalness: 0.78,
    }));
    const bridgeDeckMat = registry.track(new THREE.MeshStandardMaterial({
      map: mullionPbr.map, normalMap: mullionPbr.normalMap, normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: mullionPbr.roughnessMap, color: '#c9d2d8', roughness: 0.62, metalness: 0.18,
    }));

    const { terrainDataTex, headlandDataTex } = bakeCrustalTerrainDataTextures(256, registry);

    // Sky Dome + Sweeping Pacific Coastal Bay + Distant Coastal Headlands
    this.skyMat = registry.track(createAtmosphericSkyMaterial(0.52));
    const skyMesh = new THREE.Mesh(registry.track(new THREE.SphereGeometry(340, 24, 14)), this.skyMat);
    skyMesh.userData.isSkyDome = true;
    this.scene.add(skyMesh);

    const waterGeo = registry.track(new THREE.PlaneGeometry(420, 420, 40, 40));
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMat = registry.track(createWaterFresnelMaterial({
      waveScale: 0.22, waveSpeed: 0.85, shorelineZ: -9999.0, shorelineWidth: 1.0,
      reflectors: [
        { x: STATION_BASE_X, z: TOWER_FIXED_Z, width: 3.8, heightWeight: 1.9, colorHex: '#ffd79a' },
        { x: STATION_BASE_X, z: TOWER_LRB_Z, width: 3.8, heightWeight: 1.9, colorHex: '#8cece0' },
        { x: 21.5, z: -15.6, width: 2.5, heightWeight: 1.3, colorHex: '#e6f0ff' },
        { x: 33.5, z: -15.6, width: 2.5, heightWeight: 1.3, colorHex: '#e6f0ff' },
        { x: 1.5, z: -11.0, width: 4.5, heightWeight: 1.1, colorHex: '#ffc57a' },
        { x: 2.0, z: 7.5, width: 4.5, heightWeight: 1.0, colorHex: '#ffbe70' },
      ],
    }));
    const waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    // Spans x=[14..434] & z=[-398..+22.0] so bay sweeps smoothly to the horizon while keeping South/West 17.5m cutaway dry!
    waterMesh.position.set(224, 0.02, -188);
    this.scene.add(waterMesh);

    // Watertight Beer-Lambert translucent ocean-wedge cutaway matching the exact submerged seabed curve!
    this.bayCutMat = registry.track(createBayWaterCutawayMaterial());
    const bayCutMesh = new THREE.Mesh(registry.track(createBayWaterCutawayGeometry(0.02, 36)), this.bayCutMat);
    this.scene.add(bayCutMesh);

    // Dark anodized obsidian museum exhibition base plinth anchoring the geological cutaway block
    const plinthMesh = new THREE.Mesh(
      registry.track(createChamferedSlabGeometry(BASIN_BLOCK_WIDTH + 1.4, BASIN_BLOCK_DEPTH + 1.4, 0.85, 0.45, 0.06)),
      elastomerMat,
    );
    plinthMesh.position.set(0, -BASIN_CRUST_DEPTH - 0.88, 0);
    this.scene.add(plinthMesh);

    this.headlandMat = registry.track(createDistantHeadlandMaterial(headlandDataTex));
    this.scene.add(new THREE.Mesh(registry.track(createDistantHeadlandGeometry()), this.headlandMat));

    // Stratified Coastal Basin Cutaway Block
    this.wavefieldMat = registry.track(createSeismicWavefieldMaterial(terrainDataTex));
    const crustTopMesh = new THREE.Mesh(registry.track(createCrustalTopGeometry(96, 68)), this.wavefieldMat);
    crustTopMesh.receiveShadow = true;
    this.scene.add(crustTopMesh);
    this.crustPickMeshes.push(crustTopMesh);

    this.strataMat = registry.track(createCrustalStrataCutawayMaterial());
    const skirtMesh = new THREE.Mesh(registry.track(createWatertightCutawaySkirtGeometry(96, 68)), this.strataMat);
    this.scene.add(skirtMesh);
    this.faultPickMeshes.push(skirtMesh);

    // Museum bronze base frame rails (1 InstancedMesh)
    const railGeo = registry.track(new THREE.BoxGeometry(1, 1, 1));
    const frameRails = new THREE.InstancedMesh(railGeo, bronzeMat, 8);
    const hw = BASIN_BLOCK_WIDTH * 0.5 + 0.14;
    const hd = BASIN_BLOCK_DEPTH * 0.5 + 0.14;
    const baseRimY = -BASIN_CRUST_DEPTH - 0.12;
    const railSpecs: Array<[number, number, number, number, number, number]> = [
      [0, baseRimY, hd, BASIN_BLOCK_WIDTH + 0.56, 0.34, 0.32],
      [0, baseRimY, -hd, BASIN_BLOCK_WIDTH + 0.56, 0.34, 0.32],
      [hw, baseRimY, 0, 0.32, 0.34, BASIN_BLOCK_DEPTH + 0.56],
      [-hw, baseRimY, 0, 0.32, 0.34, BASIN_BLOCK_DEPTH + 0.56],
      [-hw, -BASIN_CRUST_DEPTH * 0.45, hd, 0.34, BASIN_CRUST_DEPTH * 1.04, 0.34],
      [hw, -BASIN_CRUST_DEPTH * 0.45, hd, 0.34, BASIN_CRUST_DEPTH * 1.04, 0.34],
      [-hw, -BASIN_CRUST_DEPTH * 0.45, -hd, 0.34, BASIN_CRUST_DEPTH * 1.04, 0.34],
      [hw, -BASIN_CRUST_DEPTH * 0.45, -hd, 0.34, BASIN_CRUST_DEPTH * 1.04, 0.34],
    ];
    for (let i = 0; i < railSpecs.length; i++) {
      const [rx, ry, rz, sx, sy, sz] = railSpecs[i];
      this.tmpPos.set(rx, ry, rz);
      this.tmpQuat.identity();
      this.tmpScale.set(sx, sy, sz);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      frameRails.setMatrixAt(i, this.tmpMat4);
    }
    frameRails.instanceMatrix.needsUpdate = true;
    this.scene.add(frameRails);

    // Dipping Active Fault Slip Plane, Hypocenter & Expanding 3D Wavefront Hemispheres
    this.faultGroup = new THREE.Group();
    this.scene.add(this.faultGroup);

    this.faultSlipMat = registry.track(createVolumetricFieldMaterial({
      mode: 'von-mises-fea', primaryColorHex: '#f97316', accentColorHex: '#ef4444',
      opacity: 0.72, stressScale: 1.0, additive: false,
    }));
    this.faultPlaneMesh = new THREE.Mesh(registry.track(new THREE.PlaneGeometry(14, 14, 16, 12)), this.faultSlipMat);
    this.faultGroup.add(this.faultPlaneMesh);
    this.faultPickMeshes.push(this.faultPlaneMesh);

    const hypCore = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.85, 20, 14)),
      registry.track(new THREE.MeshBasicMaterial({ color: '#ffedd5', toneMapped: false })),
    );
    this.faultGroup.add(hypCore);

    this.hypocenterHalo = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(1.75, 20, 14)),
      registry.track(new THREE.MeshBasicMaterial({
        color: '#f97316', transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending,
      })),
    );
    this.faultGroup.add(this.hypocenterHalo);

    // Sculpted 3D amber-gold tectonic slip-vector chevrons mounted flush on South cutaway face
    const chevronGeo = registry.track(createSlipChevronGeometry());
    const chevronMat = registry.track(new THREE.MeshStandardMaterial({
      color: '#f59e0b', emissive: '#ea580c', emissiveIntensity: 0.65, roughness: 0.28, metalness: 0.72,
    }));
    this.slipChevronA = new THREE.Mesh(chevronGeo, chevronMat);
    this.slipChevronB = new THREE.Mesh(chevronGeo, chevronMat);
    this.scene.add(this.slipChevronA, this.slipChevronB);

    // 3D Subterranean Cutaway P-Wave (Cyan) & S-Wave (Amber) Expanding Wavefront Shells (v5)
    // Clipped cleanly inside the crustal block bounds (y <= 0.05, |x| <= 31.85, |z| <= 21.85)
    const makeCutawayShellMaterial = (hexColor: string, baseOpacity: number): THREE.ShaderMaterial => {
      const m = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(hexColor) },
          uOpacity: { value: baseOpacity },
          uHalfBounds: { value: new THREE.Vector3(BASIN_BLOCK_WIDTH * 0.498, BASIN_CRUST_DEPTH - 0.15, BASIN_BLOCK_DEPTH * 0.498) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform vec3 uHalfBounds;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          void main() {
            if (vWorldPos.y > 0.12 || vWorldPos.y < -uHalfBounds.y ||
                abs(vWorldPos.x) > uHalfBounds.x || abs(vWorldPos.z) > uHalfBounds.z) {
              discard;
            }
            vec3 V = normalize(cameraPosition - vWorldPos);
            float rim = pow(1.0 - abs(dot(normalize(vWorldNormal), V)), 1.65);
            // Highlight cutaway cross-section rim along South (+Z) & East (+X) faces
            float zEdge = smoothstep(uHalfBounds.z - 1.6, uHalfBounds.z, abs(vWorldPos.z));
            float topEdge = smoothstep(-1.2, 0.05, vWorldPos.y);
            float alpha = uOpacity * clamp(0.18 + rim * 0.72 + zEdge * 0.55 + topEdge * 0.35, 0.0, 1.0);
            gl_FragColor = vec4(uColor * (1.1 + zEdge * 0.45), alpha);
          }
        `,
      });
      m.userData.tvtCustomShader = 'SubterraneanWaveShellGLSL';
      return registry.track(m);
    };

    const shellSphereGeo = registry.track(new THREE.SphereGeometry(1.0, 28, 18));
    this.pWaveShellMat = makeCutawayShellMaterial('#06b6d4', 0.42);
    this.sWaveShellMat = makeCutawayShellMaterial('#f59e0b', 0.48);
    this.pWaveCutawayShell = new THREE.Mesh(shellSphereGeo, this.pWaveShellMat);
    this.sWaveCutawayShell = new THREE.Mesh(shellSphereGeo, this.sWaveShellMat);
    this.pWaveCutawayShell.renderOrder = 3;
    this.sWaveCutawayShell.renderOrder = 4;
    this.scene.add(this.pWaveCutawayShell, this.sWaveCutawayShell);

    // Flush Epicenter Surface Seismometer Beacon (tilted to local terrain normal)
    this.epicenterBeaconGroup = new THREE.Group();
    const beaconRingGeo = registry.track(new THREE.TorusGeometry(0.95, 0.1, 10, 28));
    beaconRingGeo.rotateX(Math.PI / 2);
    const beaconRingMat = registry.track(new THREE.MeshStandardMaterial({
      color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.72, roughness: 0.25, metalness: 0.7,
    }));
    const beaconRing = new THREE.Mesh(beaconRingGeo, beaconRingMat);
    beaconRing.position.y = 0.12;
    this.epicenterBeaconGroup.add(beaconRing);
    const beaconMast = new THREE.Mesh(registry.track(new THREE.CylinderGeometry(0.11, 0.18, 1.35, 10)), titaniumMat);
    beaconMast.position.y = 0.68;
    beaconMast.castShadow = true;
    this.epicenterBeaconGroup.add(beaconMast);
    const beaconCap = new THREE.Mesh(registry.track(new THREE.OctahedronGeometry(0.28, 0)), beaconRingMat);
    beaconCap.position.y = 1.48;
    this.epicenterBeaconGroup.add(beaconCap);
    this.scene.add(this.epicenterBeaconGroup);

    this.rayPathGroup = new THREE.Group();
    this.pRayMat = registry.track(
      new THREE.MeshBasicMaterial({ color: '#06b6d4', transparent: true, opacity: 0.84 }),
    );
    this.sRayMat = registry.track(
      new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.88 }),
    );
    this.scene.add(this.rayPathGroup);

    // Unobstructed Waterfront Seismic Engineering Plaza & Twin Hero Towers (deeply grounded skirt — zero hover!)
    const plazaY = evaluateBasinElevation(STATION_BASE_X, STATION_MID_Z);
    const plazaMesh = new THREE.Mesh(registry.track(createChamferedSlabGeometry(11.4, 19.2, 0.92, 0.65, 0.06)), travertineMat);
    plazaMesh.position.set(STATION_BASE_X, plazaY - 0.62, STATION_MID_Z);
    plazaMesh.receiveShadow = true;
    this.scene.add(plazaMesh);

    const kioskMesh = new THREE.Mesh(registry.track(createChamferedSlabGeometry(2.2, 1.8, 0.9, 0.2, 0.04)), concreteMat);
    kioskMesh.position.set(STATION_BASE_X + 3.6, plazaY + 0.3, STATION_MID_Z);
    kioskMesh.castShadow = true;
    kioskMesh.receiveShadow = true;
    this.scene.add(kioskMesh);

    this.fixedGlassMat = registry.track(createInteriorParallaxMaterial({
      gridCols: 4, gridRows: 1, roomDepth: 0.65, seed: 73, occupancyRatio: 0.72,
      mullionWidth: 0.052, transomWidth: 0.072, mullionColorHex: '#596978',
    }));
    this.lrbGlassMat = registry.track(createInteriorParallaxMaterial({
      gridCols: 4, gridRows: 1, roomDepth: 0.65, seed: 137, occupancyRatio: 0.74,
      mullionWidth: 0.052, transomWidth: 0.072, mullionColorHex: '#2f605a',
    }));
    this.cityGlassMat = registry.track(createInteriorParallaxMaterial({
      gridCols: 3, gridRows: 3, roomDepth: 0.62, seed: 211, occupancyRatio: 0.58,
      mullionWidth: 0.065, transomWidth: 0.065, mullionColorHex: '#6c7e90',
    }));

    const slabTierGeo = registry.track(createChamferedSlabGeometry(4.56, 4.56, 0.14, 0.34, 0.025));
    const glassTierGeo = registry.track(new THREE.BoxGeometry(4.14, 0.56, 4.14));
    glassTierGeo.computeBoundingSphere();
    const mullionPostGeo = registry.track(new THREE.BoxGeometry(0.15, 0.68, 0.15));
    const sheathGeo = registry.track(new THREE.BoxGeometry(4.74, 1.0, 4.74));

    // Tower A: Fixed-Base
    const fixedTowerRoot = new THREE.Group();
    fixedTowerRoot.position.set(STATION_BASE_X, plazaY + 0.3, TOWER_FIXED_Z);
    this.scene.add(fixedTowerRoot);

    const fixedBaseMatMesh = new THREE.Mesh(registry.track(createChamferedSlabGeometry(5.1, 5.1, 0.62, 0.34, 0.05)), concreteMat);
    fixedBaseMatMesh.castShadow = true;
    fixedBaseMatMesh.receiveShadow = true;
    fixedTowerRoot.add(fixedBaseMatMesh);

    const fixedCollar = new THREE.Mesh(
      registry.track(createChamferedSlabGeometry(4.7, 4.7, 0.11, 0.3, 0.02)),
      registry.track(new THREE.MeshStandardMaterial({
        color: '#e11d48', emissive: '#be123c', emissiveIntensity: 0.48, roughness: 0.32, metalness: 0.6,
      })),
    );
    fixedCollar.position.y = 0.62;
    fixedTowerRoot.add(fixedCollar);

    this.fixedFloorSlabs = new THREE.InstancedMesh(slabTierGeo, concreteMat, MAX_STORIES_SLOTS);
    this.fixedFloorSlabs.castShadow = true;
    this.fixedFloorSlabs.receiveShadow = true;
    fixedTowerRoot.add(this.fixedFloorSlabs);

    this.fixedGlassShafts = new THREE.InstancedMesh(glassTierGeo, this.fixedGlassMat, MAX_STORIES_SLOTS);
    this.fixedGlassShafts.castShadow = true;
    fixedTowerRoot.add(this.fixedGlassShafts);
    this.fixedTowerPickMeshes.push(this.fixedGlassShafts);

    this.fixedCornerMullions = new THREE.InstancedMesh(mullionPostGeo, bronzeMat, MAX_STORIES_SLOTS * 4);
    fixedTowerRoot.add(this.fixedCornerMullions);

    this.fixedCrownGroup = buildTowerCrown(registry, concreteMat, titaniumMat, '#e11d48');
    fixedTowerRoot.add(this.fixedCrownGroup);

    this.fixedShearSheathMat = registry.track(createVolumetricFieldMaterial({
      mode: 'von-mises-fea', primaryColorHex: '#f59e0b', accentColorHex: '#e11d48', opacity: 0.0, stressScale: 1.0, additive: false,
    }));
    this.fixedShearSheath = new THREE.Mesh(sheathGeo, this.fixedShearSheathMat);
    this.fixedShearSheath.visible = false;
    fixedTowerRoot.add(this.fixedShearSheath);

    // 3D Floor-by-Floor Inter-Story Drift Shear Gauge alongside Fixed-Base Tower A (v5)
    const gaugeMastGeo = registry.track(new THREE.CylinderGeometry(0.055, 0.075, 1.0, 8));
    gaugeMastGeo.translate(0, 0.5, 0);
    this.driftGaugeMast = new THREE.Mesh(gaugeMastGeo, titaniumMat);
    this.driftGaugeMast.position.set(2.85, 0.65, 2.35);
    this.driftGaugeMast.userData.ignoreSightline = true;
    fixedTowerRoot.add(this.driftGaugeMast);

    const gaugeBarGeo = registry.track(new THREE.BoxGeometry(1.0, 0.11, 0.16));
    gaugeBarGeo.translate(0.5, 0, 0);
    const gaugeBarMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.28,
        metalness: 0.35,
        emissive: '#111827',
        emissiveIntensity: 0.22,
      }),
    );
    this.driftGaugeBars = new THREE.InstancedMesh(gaugeBarGeo, gaugeBarMat, MAX_STORIES_SLOTS);
    fixedTowerRoot.add(this.driftGaugeBars);

    // Tower B: Lead-Rubber Base-Isolated (LRB) Twin with Exposed Seismic Moat & 9 Bearings
    const lrbTowerRoot = new THREE.Group();
    lrbTowerRoot.position.set(STATION_BASE_X, plazaY + 0.3, TOWER_LRB_Z);
    this.scene.add(lrbTowerRoot);

    const moatOuter = new THREE.Mesh(registry.track(createChamferedSlabGeometry(5.85, 5.85, 0.24, 0.36, 0.04)), concreteMat);
    moatOuter.receiveShadow = true;
    lrbTowerRoot.add(moatOuter);

    const moatPit = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(5.15, 0.14, 5.15)),
      registry.track(new THREE.MeshStandardMaterial({ color: '#141d26', roughness: 0.9, metalness: 0.1 })),
    );
    moatPit.position.y = 0.22;
    lrbTowerRoot.add(moatPit);

    const moatCurb = new THREE.Mesh(registry.track(createChamferedSlabGeometry(5.6, 5.6, 0.08, 0.34, 0.02)), titaniumMat);
    moatCurb.position.y = 0.24;
    lrbTowerRoot.add(moatCurb);

    const lrbBottomFlanges = new THREE.InstancedMesh(registry.track(new THREE.CylinderGeometry(0.46, 0.5, 0.14, 16)), titaniumMat, 9);
    this.lrbElastomerStacks = new THREE.InstancedMesh(registry.track(new THREE.CylinderGeometry(0.38, 0.38, 0.84, 16)), elastomerMat, 9);
    this.lrbElastomerStacks.castShadow = true;

    const lrbCollarGeo = registry.track(new THREE.TorusGeometry(0.4, 0.06, 10, 20));
    lrbCollarGeo.rotateX(Math.PI / 2);
    this.lrbLeadCollars = new THREE.InstancedMesh(lrbCollarGeo, leadCollarMat, 9);
    this.lrbTopFlanges = new THREE.InstancedMesh(registry.track(new THREE.CylinderGeometry(0.48, 0.46, 0.14, 16)), titaniumMat, 9);

    let bIdx = 0;
    for (const ox of [-1.7, 0, 1.7]) {
      for (const oz of [-1.7, 0, 1.7]) {
        this.tmpPos.set(ox, 0.34, oz);
        this.tmpQuat.identity();
        this.tmpScale.set(1, 1, 1);
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        lrbBottomFlanges.setMatrixAt(bIdx++, this.tmpMat4);
      }
    }
    lrbBottomFlanges.instanceMatrix.needsUpdate = true;
    lrbTowerRoot.add(lrbBottomFlanges, this.lrbElastomerStacks, this.lrbLeadCollars, this.lrbTopFlanges);

    this.lrbSuperRoot = new THREE.Group();
    this.lrbSuperRoot.position.y = 1.24;
    lrbTowerRoot.add(this.lrbSuperRoot);

    const transferDeck = new THREE.Mesh(registry.track(createChamferedSlabGeometry(4.85, 4.85, 0.26, 0.34, 0.04)), concreteMat);
    transferDeck.castShadow = true;
    transferDeck.receiveShadow = true;
    this.lrbSuperRoot.add(transferDeck);

    const lrbTrim = new THREE.Mesh(registry.track(createChamferedSlabGeometry(4.74, 4.74, 0.11, 0.32, 0.02)), leadCollarMat);
    lrbTrim.position.y = 0.26;
    this.lrbSuperRoot.add(lrbTrim);

    this.lrbFloorSlabs = new THREE.InstancedMesh(slabTierGeo, concreteMat, MAX_STORIES_SLOTS);
    this.lrbFloorSlabs.castShadow = true;
    this.lrbFloorSlabs.receiveShadow = true;
    this.lrbSuperRoot.add(this.lrbFloorSlabs);

    this.lrbGlassShafts = new THREE.InstancedMesh(glassTierGeo, this.lrbGlassMat, MAX_STORIES_SLOTS);
    this.lrbGlassShafts.castShadow = true;
    this.lrbSuperRoot.add(this.lrbGlassShafts);
    this.lrbTowerPickMeshes.push(this.lrbGlassShafts);

    this.lrbCornerMullions = new THREE.InstancedMesh(mullionPostGeo, titaniumMat, MAX_STORIES_SLOTS * 4);
    this.lrbSuperRoot.add(this.lrbCornerMullions);

    this.lrbCrownGroup = buildTowerCrown(registry, concreteMat, titaniumMat, '#10b981');
    this.lrbSuperRoot.add(this.lrbCrownGroup);

    this.lrbStatusSheathMat = registry.track(createVolumetricFieldMaterial({
      mode: 'fresnel-barrier', primaryColorHex: '#0f766e', accentColorHex: '#34d399', opacity: 0.0, additive: false,
    }));
    this.lrbStatusSheath = new THREE.Mesh(sheathGeo, this.lrbStatusSheathMat);
    this.lrbStatusSheath.visible = false;
    this.lrbSuperRoot.add(this.lrbStatusSheath);

    const ctx = populateCoastalUrbanContext(this.scene, registry, isSwiftShader, {
      concreteMat, travertineMat, titaniumMat, bridgeDeckMat, cityGlassMat: this.cityGlassMat,
    });
    this.boatGroupA = ctx.boatGroupA;
    this.boatGroupB = ctx.boatGroupB;

    this.towerMetaScratch = {
      stationBaseX: STATION_BASE_X,
      towerFixedZ: TOWER_FIXED_Z,
      towerLrbZ: TOWER_LRB_Z,
      plazaY,
      activeStories: this.activeStories,
      storyStepH: this.storyStepH,
      fixedRoofDisp: 0,
      lrbBearingDisp: 0,
      lrbSuperDisp: 0,
    };
    this.livingActors = new LivingSeismicActors(this.scene, registry, isSwiftShader, {
      concreteMat,
      travertineMat,
      titaniumMat,
      bronzeMat,
      leadCollarMat,
    });

    this.lastAtmosphere = this.applyAtmosphere(DIURNAL_PRESET_HOURS.coastal);
    this.updateTowerDeformation(0, 0);
  }

  private rebuildSeismicRayPaths(): void {
    const raySig = `${this.epiWorldX.toFixed(2)}|${this.hypDepthWorld.toFixed(2)}|${this.epiWorldZ.toFixed(2)}`;
    if (raySig === this.lastRaySignature) return;
    this.lastRaySignature = raySig;

    while (this.rayPathGroup.children.length > 0) {
      const child = this.rayPathGroup.children[0];
      this.rayPathGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }

    const start = new THREE.Vector3(this.epiWorldX, -this.hypDepthWorld, this.epiWorldZ);
    const stationY = evaluateBasinElevation(this.stationWorldX, this.stationWorldZ) + 0.35;
    const end = new THREE.Vector3(this.stationWorldX, stationY, this.stationWorldZ);

    const midP = start.clone().lerp(end, 0.52);
    midP.y -= 1.35;
    this.pRayTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(start, midP, end), 14, 0.085, 6, false),
      this.pRayMat,
    );
    this.rayPathGroup.add(this.pRayTube);

    const midS = start.clone().lerp(end, 0.48);
    midS.y += 1.45;
    this.sRayTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(start, midS, end), 14, 0.095, 6, false),
      this.sRayMat,
    );
    this.rayPathGroup.add(this.sRayTube);
  }

  public applyAtmosphere(hours: number): DiurnalAtmosphereState {
    const state = this.skyPmrem.applyToScene(this.scene, this.renderer, hours, 'vernal', {
      sunLight: this.sunLight, moonLight: this.moonLight, hemiLight: this.hemiLight, fog: this.fog, sunDistance: 120,
    });
    this.lastAtmosphere = state;
    this.lastTimeHours = hours;

    updateSkyUniforms(this.skyMat, state, this.currentElapsedS);
    updateWaterUniforms(this.waterMat, state, this.currentElapsedS, this.boatTuples);
    updateInteriorParallaxUniforms(this.fixedGlassMat, state);
    updateInteriorParallaxUniforms(this.lrbGlassMat, state);
    updateInteriorParallaxUniforms(this.cityGlassMat, state);
    syncSeismicAtmosphereUniforms([this.wavefieldMat, this.strataMat, this.headlandMat, this.bayCutMat], state);

    return state;
  }

  public setRuptureClock(clockS: number): void {
    if (this.isDisposed) return;
    this.currentElapsedS = clockS;
    this.wavefieldMat.uniforms.uElapsed.value = clockS;
    this.strataMat.uniforms.uElapsed.value = clockS;
  }

  public syncStateToScene(state: SeismicSceneSyncState): void {
    if (this.isDisposed) return;

    this.currentElapsedS = state.elapsedS;
    this.currentOverlay = state.overlayMode;
    this.hoveredId = state.hoveredTargetId;
    this.selectedId = state.selectedTargetId;

    if (Math.abs(state.timeOfDayHours - this.lastTimeHours) > 0.01) {
      this.applyAtmosphere(state.timeOfDayHours);
    }

    const { input, rupture, eew, isolation } = state;
    const sig = [
      input.faultType, input.faultLengthKm, input.faultWidthKm, input.averageSlipM,
      input.focalDepthKm, input.epicentralDistanceKm, input.vs30Ms, input.stories,
      input.isolatorPeriodS, input.isolatorDampingRatio, state.overlayMode,
      rupture.momentMagnitude, rupture.pgaG, isolation.driftReductionPct,
    ].join('|');

    if (sig !== this.lastSyncSignature) {
      this.lastSyncSignature = sig;
      this.activeStories = Math.max(3, Math.min(MAX_STORIES_SLOTS, input.stories));
      this.storyStepH = this.activeStories > 16 ? 0.50 : 0.68;
      this.pArrivalS = eew.pArrivalS;
      this.sArrivalS = eew.sArrivalS;
      this.fixedPeakDriftPct = isolation.fixedPeakDriftPct;
      this.isolatedPeakDriftPct = isolation.isolatedPeakDriftPct;
      this.isolatorDispCm = isolation.isolatorDisplacementCm;

      const worldDist = Math.max(6.5, Math.min(34.0, input.epicentralDistanceKm / KM_PER_WORLD_UNIT));
      this.epiWorldX = Math.max(-27.0, Math.min(2.5, this.stationWorldX - worldDist * 0.96));
      this.epiWorldZ = Math.max(-14.0, Math.min(16.0, STATION_MID_Z + worldDist * 0.24));
      this.hypDepthWorld = Math.max(2.6, Math.min(14.2, 1.8 + input.focalDepthKm * 0.24));

      const stationY = evaluateBasinElevation(this.stationWorldX, this.stationWorldZ);
      const hypDistWorld = Math.hypot(
        this.stationWorldX - this.epiWorldX,
        stationY + this.hypDepthWorld,
        this.stationWorldZ - this.epiWorldZ,
      );
      this.vpWorld = hypDistWorld / Math.max(eew.pArrivalS, 0.5);
      this.vsWorld = hypDistWorld / Math.max(eew.sArrivalS, 0.8);

      const dipDeg = input.faultType === 'reverse' ? 38 : input.faultType === 'normal' ? 56 : 74;
      const dipRad = (dipDeg * Math.PI) / 180;
      const throwSign = input.faultType === 'reverse' ? 1.65 : input.faultType === 'normal' ? -1.55 : 0.52;
      const faultHalfLen = Math.max(6.5, Math.min(18.5, input.faultLengthKm * 0.14));
      const faultDepthSpan = Math.max(7.0, Math.min(14.5, input.faultWidthKm * 0.36));

      this.faultGroup.position.set(this.epiWorldX, -this.hypDepthWorld, this.epiWorldZ);
      const clampedVert = Math.min(faultDepthSpan, Math.max(4.5, this.hypDepthWorld * 1.4));
      this.faultPlaneMesh.scale.set(faultHalfLen / 7, clampedVert / 14, 1);
      this.faultPlaneMesh.rotation.set(0, Math.PI * 0.5, Math.PI * 0.5 - dipRad);
      this.faultPlaneMesh.visible = state.overlayMode === 'xray';

      // Mount twin sculpted slip-vector chevrons flush onto the South cutaway face along the dipping fault
      const southZ = BASIN_BLOCK_DEPTH * 0.5 + 0.06;
      const fNx = Math.sin(dipRad);
      const fNy = Math.cos(dipRad);
      const fTx = -fNy;
      const fTy = fNx;
      const dirSign = input.faultType === 'normal' ? -1 : 1;
      const angleA = Math.atan2(fTy * dirSign, fTx * dirSign) - Math.PI * 0.5;
      const angleB = angleA + Math.PI;
      const clampedHypY = Math.max(-BASIN_CRUST_DEPTH + 3.2, Math.min(-3.2, -this.hypDepthWorld));
      this.slipChevronA.position.set(this.epiWorldX + fNx * 1.45, clampedHypY + fNy * 1.45, southZ);
      this.slipChevronA.rotation.set(0, 0, angleA);
      this.slipChevronB.position.set(this.epiWorldX - fNx * 1.45, clampedHypY - fNy * 1.45, southZ);
      this.slipChevronB.rotation.set(0, 0, angleB);

      const epiSurfaceY = evaluateBasinElevation(this.epiWorldX, this.epiWorldZ);
      const gx = evaluateBasinElevation(this.epiWorldX + 0.4, this.epiWorldZ) - evaluateBasinElevation(this.epiWorldX - 0.4, this.epiWorldZ);
      const gz = evaluateBasinElevation(this.epiWorldX, this.epiWorldZ + 0.4) - evaluateBasinElevation(this.epiWorldX, this.epiWorldZ - 0.4);
      this.epicenterBeaconGroup.position.set(this.epiWorldX, epiSurfaceY, this.epiWorldZ);
      this.tmpPos.set(-gx, 0.8, -gz).normalize();
      this.epicenterBeaconGroup.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, this.tmpPos);

      const wu = this.wavefieldMat.uniforms;
      (wu.uHypocenter.value as THREE.Vector3).set(this.epiWorldX, -this.hypDepthWorld, this.epiWorldZ);
      (wu.uStationXZ.value as THREE.Vector2).set(this.stationWorldX, this.stationWorldZ);
      wu.uVpWorld.value = this.vpWorld;
      wu.uVsWorld.value = this.vsWorld;
      wu.uWaveAmp.value = Math.min(1.15, Math.max(0.28, rupture.pgaG * 2.1));
      wu.uVs30Amp.value = rupture.siteAmplificationFactor;
      wu.uMmiPeak.value = rupture.mmi;
      wu.uFaultHalfLen.value = faultHalfLen;
      wu.uOverlayMode.value = OVERLAY_MODE_INDEX[state.overlayMode];

      const su = this.strataMat.uniforms;
      (su.uHypocenter.value as THREE.Vector3).set(this.epiWorldX, -this.hypDepthWorld, this.epiWorldZ);
      su.uVpWorld.value = this.vpWorld;
      su.uVsWorld.value = this.vsWorld;
      su.uFaultDipRad.value = dipRad;
      su.uFaultThrow.value = throwSign * Math.min(1.4, 0.55 + input.averageSlipM * 0.14);
      su.uFaultHalfLen.value = faultHalfLen;

      const isXray = state.overlayMode === 'xray';
      this.fixedShearSheath.visible = isXray;
      this.lrbStatusSheath.visible = isXray;
      this.rayPathGroup.visible = isXray;
      this.fixedShearSheathMat.uniforms.uStressScale.value = Math.min(1.2, isolation.fixedPeakDriftPct / 1.8);
      this.fixedShearSheathMat.uniforms.uOpacity.value = isXray ? 0.58 : 0.0;
      this.lrbStatusSheathMat.uniforms.uOpacity.value = isXray ? 0.36 : 0.0;

      updateInteriorParallaxUniforms(this.fixedGlassMat, this.lastAtmosphere, { tintHex: '#f43f5e', strength: isXray ? 0.42 : 0.0 });
      updateInteriorParallaxUniforms(this.lrbGlassMat, this.lastAtmosphere, { tintHex: '#10b981', strength: isXray ? 0.32 : 0.0 });

      this.rebuildSeismicRayPaths();

      const towerTopY = evaluateBasinElevation(STATION_BASE_X, STATION_MID_Z) + 1.3 + this.activeStories * this.storyStepH + 1.8;
      this.calloutAnchors = [
        {
          id: 'epicenter',
          worldPos: [this.epiWorldX, epiSurfaceY + 1.9, this.epiWorldZ],
          title: `Mw ${rupture.momentMagnitude.toFixed(2)} | ${input.faultType.replace('_', '-').toUpperCase()}`,
          subtitle: `h=${input.focalDepthKm}km | R=${input.epicentralDistanceKm}km | ${rupture.stressDropMpa.toFixed(1)} MPa`,
          badge: `MMI ${rupture.mmiRoman}`,
          widthPx: 232,
          heightPx: 50,
        },
        {
          id: 'tower-fixed',
          worldPos: [STATION_BASE_X, towerTopY, TOWER_FIXED_Z],
          title: `Tower A: Fixed-Base (${this.activeStories}F)`,
          subtitle: `Drift ${isolation.fixedPeakDriftPct.toFixed(2)}% | ${isolation.fixedDamageState.replace('_', ' ')}`,
          badge: `${isolation.fixedPeakRoofAccelG.toFixed(2)}g`,
          widthPx: 232,
          heightPx: 50,
        },
        {
          id: 'tower-lrb',
          worldPos: [STATION_BASE_X, towerTopY, TOWER_LRB_Z],
          title: `Tower B: LRB Isolated (${this.activeStories}F)`,
          subtitle: `Drift ${isolation.isolatedPeakDriftPct.toFixed(2)}% (-${isolation.driftReductionPct.toFixed(1)}%) | Tb ${input.isolatorPeriodS.toFixed(2)}s`,
          badge: `-${isolation.driftReductionPct.toFixed(0)}%`,
          widthPx: 244,
          heightPx: 50,
        },
      ];
    }

    this.wavefieldMat.uniforms.uElapsed.value = state.elapsedS;
    this.strataMat.uniforms.uElapsed.value = state.elapsedS;
  }

  public updateFrame(
    elapsedSec: number,
    ruptureClockS: number,
    directorSnapshot?: Readonly<SeismicDirectorSnapshot>,
  ): void {
    if (this.isDisposed) return;

    this.currentElapsedS = ruptureClockS;
    this.wavefieldMat.uniforms.uElapsed.value = ruptureClockS;
    this.strataMat.uniforms.uElapsed.value = ruptureClockS;

    const phaseA = elapsedSec * 0.22;
    const bxA = 25.5 + Math.sin(phaseA) * 2.4;
    const bzA = 4.0 + Math.cos(phaseA * 0.7) * 5.2;
    const yawA = Math.atan2(Math.cos(phaseA) * 2.4 * 0.22, -Math.sin(phaseA * 0.7) * 5.2 * 0.154);
    this.boatGroupA.position.set(bxA, 0.08 + Math.sin(elapsedSec * 2.4) * 0.05, bzA);
    this.boatGroupA.rotation.set(Math.sin(elapsedSec * 1.9) * 0.03, yawA, 0);
    this.boatTuples[0][0] = bxA;
    this.boatTuples[0][1] = bzA;
    this.boatTuples[0][2] = yawA;

    const phaseB = elapsedSec * 0.18 + 2.1;
    const bxB = 30.0 + Math.cos(phaseB) * 2.8;
    const bzB = -9.0 + Math.sin(phaseB * 0.8) * 4.5;
    const yawB = Math.atan2(-Math.sin(phaseB) * 2.8 * 0.18, Math.cos(phaseB * 0.8) * 4.5 * 0.144);
    this.boatGroupB.position.set(bxB, 0.08 + Math.cos(elapsedSec * 2.1) * 0.05, bzB);
    this.boatGroupB.rotation.set(Math.cos(elapsedSec * 1.7) * 0.03, yawB, 0);
    this.boatTuples[1][0] = bxB;
    this.boatTuples[1][1] = bzB;
    this.boatTuples[1][2] = yawB;

    updateSkyUniforms(this.skyMat, this.lastAtmosphere, elapsedSec);
    updateWaterUniforms(this.waterMat, this.lastAtmosphere, elapsedSec, this.boatTuples);
    this.bayCutMat.uniforms.uTime.value = elapsedSec;
    updateVolumetricFieldUniforms(this.faultSlipMat, elapsedSec);
    updateVolumetricFieldUniforms(this.fixedShearSheathMat, elapsedSec);
    updateVolumetricFieldUniforms(this.lrbStatusSheathMat, elapsedSec);

    const hypPulse = 1.0 + 0.18 * Math.sin(elapsedSec * 5.4);
    this.hypocenterHalo.scale.set(hypPulse, hypPulse, hypPulse);

    // Update 3D Subterranean Cutaway P-Wave (Cyan) & S-Wave (Amber) Wavefront Shells
    const pRad = Math.max(0.25, ruptureClockS * this.vpWorld);
    const sRad = Math.max(0.25, ruptureClockS * this.vsWorld);
    this.pWaveCutawayShell.position.set(this.epiWorldX, -this.hypDepthWorld, this.epiWorldZ);
    this.sWaveCutawayShell.position.set(this.epiWorldX, -this.hypDepthWorld, this.epiWorldZ);
    this.pWaveCutawayShell.visible = ruptureClockS > 0.12 && pRad < 56;
    this.sWaveCutawayShell.visible = ruptureClockS > 0.12 && sRad < 54;
    if (this.pWaveCutawayShell.visible) {
      this.pWaveCutawayShell.scale.setScalar(pRad);
      this.pWaveShellMat.uniforms.uOpacity.value = 0.44 * Math.max(0.12, 1 - pRad / 56);
    }
    if (this.sWaveCutawayShell.visible) {
      this.sWaveCutawayShell.scale.setScalar(sRad);
      this.sWaveShellMat.uniforms.uOpacity.value = 0.50 * Math.max(0.14, 1 - sRad / 54);
    }

    let fixedRoofWave = 0;
    let lrbBearingWave = 0;
    let lrbSuperWave = 0;

    if (ruptureClockS >= this.pArrivalS) {
      const tauP = ruptureClockS - this.pArrivalS;
      const envP = (1 - Math.exp(-tauP * 3.2)) * Math.exp(-tauP * 0.26);
      fixedRoofWave += 0.12 * envP * Math.sin(tauP * 14.0);
      lrbSuperWave += 0.04 * envP * Math.sin(tauP * 8.5);
    }

    if (ruptureClockS >= this.sArrivalS) {
      const tauS = ruptureClockS - this.sArrivalS;
      const envS = (1 - Math.exp(-tauS * 2.2)) * Math.exp(-tauS * 0.09);
      const fixedAmp = Math.min(1.55, 0.28 + this.fixedPeakDriftPct * 0.62);
      const isoSuperAmp = Math.min(0.45, 0.06 + this.isolatedPeakDriftPct * 0.42);
      const bearingAmp = Math.min(0.42, 0.12 + this.isolatorDispCm * 0.0085);

      fixedRoofWave += fixedAmp * envS * Math.sin(tauS * 5.4);
      lrbBearingWave += bearingAmp * envS * Math.sin(tauS * 2.35 - 0.65);
      lrbSuperWave += isoSuperAmp * envS * Math.sin(tauS * 2.35 - 0.3);
    }

    this.updateTowerDeformation(fixedRoofWave, lrbBearingWave, lrbSuperWave);

    if (directorSnapshot) {
      this.towerMetaScratch.activeStories = this.activeStories;
      this.towerMetaScratch.storyStepH = this.storyStepH;
      this.towerMetaScratch.fixedRoofDisp = fixedRoofWave;
      this.towerMetaScratch.lrbBearingDisp = lrbBearingWave;
      this.towerMetaScratch.lrbSuperDisp = lrbSuperWave;
      this.livingActors.update(elapsedSec, directorSnapshot, this.towerMetaScratch);
    }
  }

  private updateTowerDeformation(fixedRoofDisp: number, lrbBearingDisp: number, lrbSuperDisp = 0): void {
    const n = this.activeStories;
    const hStep = this.storyStepH;
    const baseOffsetY = 0.74;
    const lrbBaseOffsetY = 0.38;
    const glassScaleY = hStep / 0.68;

    this.fixedFloorSlabs.count = n;
    this.fixedGlassShafts.count = n;
    this.fixedCornerMullions.count = n * 4;
    this.driftGaugeBars.count = n;
    this.lrbFloorSlabs.count = n;
    this.lrbGlassShafts.count = n;
    this.lrbCornerMullions.count = n * 4;

    let mIdx = 0;
    let prevDxFixed = 0;
    for (let s = 0; s < n; s++) {
      const normH = (s + 1) / n;
      const phi = Math.sin(0.5 * Math.PI * normH);
      const ySlab = baseOffsetY + s * hStep;
      const yGlass = ySlab + hStep * 0.5;
      const dxFixed = fixedRoofDisp * phi;
      const storyShear = Math.abs(dxFixed - prevDxFixed) / Math.max(0.35, hStep);
      prevDxFixed = dxFixed;

      // Floor-by-Floor Drift Shear Gauge bar (emerald < 0.35 -> amber -> crimson ASCE 7 drift)
      const driftRatio = Math.min(1.0, (this.fixedPeakDriftPct * Math.cos(0.45 * Math.PI * (s / n))) / 1.85 + storyShear * 0.85);
      const barLen = 0.32 + driftRatio * 1.15;
      this.tmpQuat.identity();
      this.tmpPos.set(2.88, yGlass, 2.35);
      this.tmpScale.set(barLen, 1, 1);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.driftGaugeBars.setMatrixAt(s, this.tmpMat4);
      if (driftRatio < 0.42) {
        this.tmpColor.setRGB(0.06, 0.72, 0.50);
      } else if (driftRatio < 0.72) {
        this.tmpColor.setRGB(0.96, 0.62, 0.06);
      } else {
        this.tmpColor.setRGB(0.92, 0.14, 0.28);
      }
      this.driftGaugeBars.setColorAt(s, this.tmpColor);
      const dzFixed = fixedRoofDisp * 0.22 * Math.sin(normH * Math.PI);
      const tiltFixed = -dxFixed * 0.045;

      this.tmpEuler.set(0, 0, tiltFixed);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.set(1, 1, 1);
      this.tmpPos.set(dxFixed, ySlab, dzFixed);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.fixedFloorSlabs.setMatrixAt(s, this.tmpMat4);

      this.tmpPos.set(dxFixed, yGlass, dzFixed);
      this.tmpScale.set(1, glassScaleY, 1);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.fixedGlassShafts.setMatrixAt(s, this.tmpMat4);

      const dxIso = lrbSuperDisp * phi;
      const ySlabIso = lrbBaseOffsetY + s * hStep;
      const yGlassIso = ySlabIso + hStep * 0.5;
      this.tmpEuler.set(0, 0, -dxIso * 0.02);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.set(1, 1, 1);
      this.tmpPos.set(dxIso, ySlabIso, 0);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.lrbFloorSlabs.setMatrixAt(s, this.tmpMat4);

      this.tmpPos.set(dxIso, yGlassIso, 0);
      this.tmpScale.set(1, glassScaleY, 1);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.lrbGlassShafts.setMatrixAt(s, this.tmpMat4);

      for (let c = 0; c < 4; c++) {
        const [cx, cz] = TOWER_CORNER_OFFSETS[c];
        this.tmpEuler.set(0, 0, tiltFixed);
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.tmpPos.set(dxFixed + cx, yGlass, dzFixed + cz);
        this.tmpScale.set(1, glassScaleY, 1);
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.fixedCornerMullions.setMatrixAt(mIdx, this.tmpMat4);

        this.tmpEuler.set(0, 0, -dxIso * 0.02);
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.tmpPos.set(dxIso + cx, yGlassIso, cz);
        this.tmpScale.set(1, glassScaleY, 1);
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.lrbCornerMullions.setMatrixAt(mIdx, this.tmpMat4);
        mIdx++;
      }
    }

    this.fixedFloorSlabs.instanceMatrix.needsUpdate = true;
    this.fixedGlassShafts.instanceMatrix.needsUpdate = true;
    this.fixedCornerMullions.instanceMatrix.needsUpdate = true;
    this.driftGaugeBars.instanceMatrix.needsUpdate = true;
    if (this.driftGaugeBars.instanceColor) this.driftGaugeBars.instanceColor.needsUpdate = true;
    this.lrbFloorSlabs.instanceMatrix.needsUpdate = true;
    this.lrbGlassShafts.instanceMatrix.needsUpdate = true;
    this.lrbCornerMullions.instanceMatrix.needsUpdate = true;

    const totalTowerH = n * hStep;
    this.driftGaugeMast.scale.set(1, totalTowerH + 0.35, 1);
    this.fixedCrownGroup.position.set(fixedRoofDisp, baseOffsetY + totalTowerH, fixedRoofDisp * 0.14);
    this.fixedCrownGroup.rotation.set(0, 0, -fixedRoofDisp * 0.045);

    this.lrbCrownGroup.position.set(lrbSuperDisp, lrbBaseOffsetY + totalTowerH, 0);
    this.lrbCrownGroup.rotation.set(0, 0, -lrbSuperDisp * 0.02);

    this.fixedShearSheath.position.set(fixedRoofDisp * 0.5, baseOffsetY + totalTowerH * 0.5, 0);
    this.fixedShearSheath.scale.set(1, totalTowerH + 0.2, 1);
    this.fixedShearSheath.rotation.set(0, 0, -fixedRoofDisp * 0.035);

    this.lrbStatusSheath.position.set(lrbSuperDisp * 0.5, lrbBaseOffsetY + totalTowerH * 0.5, 0);
    this.lrbStatusSheath.scale.set(1, totalTowerH + 0.2, 1);

    this.lrbSuperRoot.position.set(lrbBearingDisp, 1.24, lrbBearingDisp * 0.2);
    const shearAngle = -Math.atan2(lrbBearingDisp, 0.84);
    let bIdx = 0;
    for (const ox of [-1.7, 0, 1.7]) {
      for (const oz of [-1.7, 0, 1.7]) {
        this.tmpPos.set(ox + lrbBearingDisp * 0.5, 0.78, oz + lrbBearingDisp * 0.1);
        this.tmpEuler.set(0, 0, shearAngle);
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.tmpScale.set(1, 1, 1);
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.lrbElastomerStacks.setMatrixAt(bIdx, this.tmpMat4);

        this.tmpPos.set(ox + lrbBearingDisp * 0.5, 0.78, oz + lrbBearingDisp * 0.1);
        this.tmpQuat.identity();
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.lrbLeadCollars.setMatrixAt(bIdx, this.tmpMat4);

        this.tmpPos.set(ox + lrbBearingDisp, 1.20, oz + lrbBearingDisp * 0.2);
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.lrbTopFlanges.setMatrixAt(bIdx, this.tmpMat4);
        bIdx++;
      }
    }
    this.lrbElastomerStacks.instanceMatrix.needsUpdate = true;
    this.lrbLeadCollars.instanceMatrix.needsUpdate = true;
    this.lrbTopFlanges.instanceMatrix.needsUpdate = true;
  }

  public pickSceneAtNdc(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
    scratch: StageScratchPool,
    includeCrustAndSkirt = true,
  ): CrustPickResult {
    scratch.vec2A.set(ndcX, ndcY);
    scratch.raycaster.setFromCamera(scratch.vec2A, camera);

    const fixedHits = scratch.raycaster.intersectObjects(this.fixedTowerPickMeshes, false);
    if (fixedHits.length > 0) {
      const p = fixedHits[0].point;
      return { kind: 'tower-fixed', worldX: p.x, worldY: p.y, worldZ: p.z };
    }
    const lrbHits = scratch.raycaster.intersectObjects(this.lrbTowerPickMeshes, false);
    if (lrbHits.length > 0) {
      const p = lrbHits[0].point;
      return { kind: 'tower-lrb', worldX: p.x, worldY: p.y, worldZ: p.z };
    }
    if (!includeCrustAndSkirt) {
      // O(1) analytic bounding-sphere check for epicenter beacon + hypocenter on hover (skips 15,600 terrain tris!)
      const epiY = evaluateBasinElevation(this.epiWorldX, this.epiWorldZ) + 0.75;
      scratch.vec3B.set(this.epiWorldX, epiY, this.epiWorldZ);
      if (scratch.raycaster.ray.distanceSqToPoint(scratch.vec3B) <= 5.76) {
        return { kind: 'fault', worldX: this.epiWorldX, worldY: epiY, worldZ: this.epiWorldZ };
      }
      scratch.vec3B.set(this.epiWorldX, -this.hypDepthWorld, this.epiWorldZ);
      if (scratch.raycaster.ray.distanceSqToPoint(scratch.vec3B) <= 6.76) {
        return { kind: 'fault', worldX: this.epiWorldX, worldY: -this.hypDepthWorld, worldZ: this.epiWorldZ };
      }
      return { kind: 'none', worldX: 0, worldY: 0, worldZ: 0 };
    }
    const crustHits = scratch.raycaster.intersectObjects(this.crustPickMeshes, false);
    if (crustHits.length > 0) {
      const p = crustHits[0].point;
      const distUnits = Math.hypot(p.x - this.stationWorldX, p.z - this.stationWorldZ);
      const epicentralDistanceKm = Math.round(Math.max(5, Math.min(180, distUnits * KM_PER_WORLD_UNIT)));
      const softness = evaluateBasinSoftness(p.x, p.z);
      const vs30Ms = Math.round((960 - softness * 740) / 10) * 10;
      return { kind: 'crust', worldX: p.x, worldY: p.y, worldZ: p.z, epicentralDistanceKm, vs30Ms };
    }
    const faultHits = scratch.raycaster.intersectObjects(this.faultPickMeshes, false);
    if (faultHits.length > 0) {
      const p = faultHits[0].point;
      const focalDepthKm = Math.round(Math.max(4, Math.min(60, Math.abs(p.y) * 3.8)));
      const distUnits = Math.hypot(p.x - this.stationWorldX, p.z - this.stationWorldZ);
      const epicentralDistanceKm = Math.round(Math.max(6, Math.min(180, distUnits * KM_PER_WORLD_UNIT)));
      return { kind: 'fault', worldX: p.x, worldY: p.y, worldZ: p.z, focalDepthKm, epicentralDistanceKm };
    }
    return { kind: 'none', worldX: 0, worldY: 0, worldZ: 0 };
  }

  public projectCalloutPins(
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
  ): ProjectedCalloutPin[] {
    return this.calloutManager.projectVisiblePins(
      this.calloutAnchors,
      { hoveredId: this.hoveredId, selectedId: this.selectedId },
      camera,
      viewportWidth,
      viewportHeight,
    );
  }

  public getOverlayMode(): SeismicOverlayMode {
    return this.currentOverlay;
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.livingActors.dispose();
    if (this.pRayTube) {
      this.pRayTube.geometry.dispose();
      if (this.pRayTube.material instanceof THREE.Material) this.pRayTube.material.dispose();
    }
    if (this.sRayTube) {
      this.sRayTube.geometry.dispose();
      if (this.sRayTube.material instanceof THREE.Material) this.sRayTube.material.dispose();
    }
  }
}
