import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EURO_CORRIDOR_BANKS } from '../engine/sepaEngine';
import type {
  CameraPreset,
  ClearingStageMode,
  EuroCorridorPavilion,
  StageLightingMode,
} from '../engine/types';
import {
  DisposableRegistry,
  createEuroCurtainWallPbr,
  createEuroMetalPbr,
  createFrankfurtLimestonePbr,
  normalizeGeometryWorldBoxUv,
} from './proceduralPbrFoundry';
import { ClinicalDaylightPMREM, ObsidianLabPMREM } from './proceduralPmrem';
import {
  createAmlQuarantineCageMaterial,
  createEuroClearingGlassMaterial,
  createPromenadeLimestoneMaterial,
  createSkyAtmosphereDomeMaterial,
  createTipsPaymentArcMaterial,
  createVaultSectionCutawayMaterial,
} from './sepaShaders';
import {
  dampValue,
  dampVector3,
  resolveShadowTierConfig,
  type StageScratchPool,
} from './studioStageRuntime';
import {
  ClearingActivityDirector,
  type ClearingActivityPhase,
  type ClearingChoreographySnapshot,
} from '../engines/clearingActivityDirector';
import {
  SepaGuidedTour,
  type TourCancelReason,
  type TourSnapshot,
  type TourStopSpec,
} from '../engines/sepaGuidedTour';
import { LivingClearingActors } from './livingClearingActors';

export interface SepaSceneSyncState {
  readonly stageMode: ClearingStageMode;
  readonly lightingMode: StageLightingMode;
  readonly cutawayActive: boolean;
  readonly cameraPreset: CameraPreset;
  readonly debtorBic: string;
  readonly creditorBic: string;
  readonly lastStatus: 'ACSC' | 'ACCP' | 'RJCT';
  readonly lastReasonCode: string | null;
  readonly amlQuarantined: boolean;
  readonly nettingSavingsPct: number;
  readonly activityPhase?: ClearingActivityPhase;
  readonly autoCycle?: boolean;
}

export interface PavilionHitInfo {
  readonly index: number;
  readonly pavilion: EuroCorridorPavilion;
  readonly worldPos: readonly [number, number, number];
}

export interface CameraPose {
  readonly pos: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

export const SEPA_CAMERA_POSES: Readonly<Record<CameraPreset, CameraPose>> = {
  PROMENADE: { pos: [0.45, 9.4, 17.6], target: [0.35, 2.45, -2.4] },
  NETWORK: { pos: [0.45, 9.4, 17.6], target: [0.35, 2.45, -2.4] },
  TIPS_VAULT: { pos: [2.75, 6.2, 3.1], target: [0.0, 4.5, -9.6] },
  TIPS_HUB: { pos: [2.75, 6.2, 3.1], target: [0.0, 4.5, -9.6] },
  NETTING_CONDUIT: { pos: [-4.6, 7.6, 14.2], target: [0.1, 2.05, -2.2] },
  AML_CAGE: { pos: [2.75, 9.0, 16.5], target: [1.55, 2.85, -1.3] },
  AML_RING: { pos: [2.75, 9.0, 16.5], target: [1.55, 2.85, -1.3] },
};

const VAULT_POS = new THREE.Vector3(0, 0, -9.6);
const AML_BAY_POS = new THREE.Vector3(8.95, 0, 0.6);
const DAY_ZENITH_COLOR = new THREE.Color('#acc9ee');
const NIGHT_ZENITH_COLOR = new THREE.Color('#040915');
const DAY_HORIZON_COLOR = new THREE.Color('#e5eef9');
const NIGHT_HORIZON_COLOR = new THREE.Color('#091326');

export function getPavilionWorldCoords(pav: EuroCorridorPavilion): [number, number, number] {
  const x = pav.wing === 'NORTH' ? -5.65 : 5.65;
  const z = -4.6 + pav.slotIndex * 2.8;
  return [x, 0, z];
}

function createChamferedRectShape(halfW: number, halfD: number, chamfer: number): THREE.Shape {
  const s = new THREE.Shape();
  const w = halfW;
  const d = halfD;
  const c = Math.min(chamfer, w * 0.4, d * 0.4);
  s.moveTo(-w + c, -d);
  s.lineTo(w - c, -d);
  s.lineTo(w, -d + c);
  s.lineTo(w, d - c);
  s.lineTo(w - c, d);
  s.lineTo(-w + c, d);
  s.lineTo(-w, d - c);
  s.lineTo(-w, -d + c);
  s.closePath();
  return s;
}

function buildPavilionGlassTowerGeometry(): THREE.BufferGeometry {
  const lowerShape = createChamferedRectShape(0.86, 0.74, 0.16);
  const lower = new THREE.ExtrudeGeometry(lowerShape, {
    depth: 2.35,
    steps: 4,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  lower.rotateX(-Math.PI / 2);
  lower.translate(0, 0.56, 0);

  const upperShape = createChamferedRectShape(0.68, 0.58, 0.14);
  const upper = new THREE.ExtrudeGeometry(upperShape, {
    depth: 1.25,
    steps: 3,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  upper.rotateX(-Math.PI / 2);
  upper.translate(0, 2.92, 0);

  const merged = mergeGeometries([lower, upper], false);
  lower.dispose();
  upper.dispose();
  merged.computeVertexNormals();
  return normalizeGeometryWorldBoxUv(merged, 2.0);
}

function buildPavilionLimestonePodiumGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const step1 = new THREE.BoxGeometry(2.12, 0.24, 1.88, 2, 1, 2);
  step1.translate(0, 0.12, 0);
  parts.push(step1);

  const step2 = new THREE.BoxGeometry(1.90, 0.32, 1.66, 2, 1, 2);
  step2.translate(0, 0.40, 0);
  parts.push(step2);

  const offsets: readonly [number, number][] = [
    [-0.84, -0.70],
    [0.84, -0.70],
    [-0.84, 0.70],
    [0.84, 0.70],
  ];
  for (const [ox, oz] of offsets) {
    const fin = new THREE.BoxGeometry(0.13, 2.42, 0.13, 1, 2, 1);
    fin.translate(ox, 1.72, oz);
    parts.push(fin);
  }

  const cornice = new THREE.BoxGeometry(1.52, 0.10, 1.32, 2, 1, 2);
  cornice.translate(0, 4.20, 0);
  parts.push(cornice);

  const signPost = new THREE.BoxGeometry(0.08, 0.42, 0.08);
  signPost.translate(0, 4.44, 0);
  parts.push(signPost);

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeVertexNormals();
  return normalizeGeometryWorldBoxUv(merged, 1.8);
}

function buildVaultCutawayShellGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const outerShape = createChamferedRectShape(2.65, 1.78, 0.52);
  const innerHole = createChamferedRectShape(2.05, 1.24, 0.36);
  outerShape.holes.push(innerHole);

  const shell = new THREE.ExtrudeGeometry(outerShape, {
    depth: 5.45,
    steps: 8,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  shell.rotateX(-Math.PI / 2);
  shell.translate(0, 0.88, 0);
  parts.push(shell);

  const crownRingShape = createChamferedRectShape(2.42, 1.62, 0.44);
  const crownHole = createChamferedRectShape(1.55, 0.92, 0.28);
  crownRingShape.holes.push(crownHole);
  const crown = new THREE.ExtrudeGeometry(crownRingShape, {
    depth: 0.58,
    steps: 2,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  crown.rotateX(-Math.PI / 2);
  crown.translate(0, 6.35, 0);
  parts.push(crown);

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeVertexNormals();
  return normalizeGeometryWorldBoxUv(merged, 2.4);
}

function buildSignboardTexture(
  registry: DisposableRegistry,
  topCode: string,
  subLabel: string,
  accentHex: string,
  darkBg = false,
  width = 384,
  height = 96,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = darkBg ? '#0d182d' : '#f8fafc';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, width - 8, height - 8);

    ctx.fillStyle = accentHex;
    ctx.fillRect(14, 16, 10, height - 32);

    ctx.fillStyle = darkBg ? '#f8fafc' : '#0f172a';
    ctx.font = `700 ${Math.round(height * 0.33)}px "JetBrains Mono", Consolas, monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(topCode, 34, Math.round(height * 0.37));

    ctx.fillStyle = darkBg ? '#93c5fd' : '#334155';
    ctx.font = `600 ${Math.round(height * 0.22)}px "Inter", "Segoe UI", sans-serif`;
    ctx.fillText(subLabel, 34, Math.round(height * 0.72));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return registry.track(tex);
}

export class FrankfurtSepaStageScene {
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.2, 220);
  public readonly heroAnchor = new THREE.Vector3(0, 3.4, -5.8);
  public readonly heroRadius = 6.2;

  private readonly daylightPmrem: ClinicalDaylightPMREM;
  private readonly nightPmrem: ObsidianLabPMREM;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;

  private readonly skyDomeMat: THREE.ShaderMaterial;
  private readonly limestoneStdMat: THREE.MeshStandardMaterial;
  private readonly euroSilverMat: THREE.MeshStandardMaterial;
  private readonly promenadeMat: THREE.ShaderMaterial;
  private readonly pavilionGlassMat: THREE.ShaderMaterial;
  private readonly vaultCutawayMat: THREE.ShaderMaterial;
  private readonly grossCobaltArcMat: THREE.ShaderMaterial;
  private readonly expressArcMat: THREE.ShaderMaterial;
  private readonly nettingGoldMat: THREE.ShaderMaterial;
  private readonly amlWashArcMat: THREE.ShaderMaterial;
  private readonly amlCageMat: THREE.ShaderMaterial;

  public readonly pavilionGlassInstanced: THREE.InstancedMesh;
  public readonly pavilionPodiumInstanced: THREE.InstancedMesh;
  public readonly vaultHitProxy: THREE.Mesh;
  public readonly amlBayHitProxy: THREE.Mesh;

  private readonly finalityGimbals: THREE.Mesh[] = [];
  private readonly rtgsCoreSpindle: THREE.Mesh;
  private readonly nettingGroup = new THREE.Group();
  private readonly grossArcsMesh: THREE.Mesh;
  private expressArcMesh: THREE.Mesh | null = null;
  private lastExpressPairKey = '';
  private readonly activeOriginFrame: THREE.Mesh;
  private readonly activeBenefFrame: THREE.Mesh;
  private readonly livingActors: LivingClearingActors;
  private readonly activityDirector = new ClearingActivityDirector('PACS008_INGEST', true);
  private readonly guidedTour = new SepaGuidedTour();
  private readonly isSoftwareTier: boolean;
  private lastSyncedActivityPhase: ClearingActivityPhase = 'PACS008_INGEST';
  private onActivityPhaseChange?: (phase: ClearingActivityPhase) => void;
  private onTourStopChange?: (stop: TourStopSpec) => void;
  private onTourCancel?: (reason: TourCancelReason) => void;
  private onChoreographyTick?: (
    dt: number,
    snap: Readonly<ClearingChoreographySnapshot>,
    lighting: StageLightingMode,
  ) => void;

  private currentLighting: StageLightingMode | null = null;
  private lastCameraPreset: CameraPreset = 'PROMENADE';
  private nightFactor = 0;
  private targetNightFactor = 0;
  private nettingBlend = 0;
  private targetNettingBlend = 0;
  private amlBlend = 0;
  private targetAmlBlend = 0;
  private lastTourWallMs = 0;

  private camPos = new THREE.Vector3(...SEPA_CAMERA_POSES.PROMENADE.pos);
  private camTarget = new THREE.Vector3(...SEPA_CAMERA_POSES.PROMENADE.target);
  private desiredPos = new THREE.Vector3(...SEPA_CAMERA_POSES.PROMENADE.pos);
  private desiredTarget = new THREE.Vector3(...SEPA_CAMERA_POSES.PROMENADE.target);
  private readonly tourPosScratch = new THREE.Vector3();
  private readonly tourTargetScratch = new THREE.Vector3();
  private readonly syncColorScratch = new THREE.Color();
  private orbitAzimuthOffset = 0;
  private orbitPolarOffset = 0;
  private zoomScale = 1.0;

  public constructor(renderer: THREE.WebGLRenderer, registry: DisposableRegistry, isSoftwareTier: boolean) {
    this.isSoftwareTier = isSoftwareTier;
    this.daylightPmrem = new ClinicalDaylightPMREM(renderer);
    this.nightPmrem = new ObsidianLabPMREM(renderer);
    registry.track(this.daylightPmrem);
    registry.track(this.nightPmrem);

    this.scene.background = new THREE.Color('#dce8f8');
    this.scene.fog = null;

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    this.hemiLight = new THREE.HemisphereLight('#dce9fa', '#cfc8bc', 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fffdf8', 2.45);
    this.sunLight.position.set(14, 21, 11);
    this.sunLight.castShadow = true;
    const shadowCfg = resolveShadowTierConfig(
      isSoftwareTier ? 'balanced-swiftshader' : 'high-gpu',
      false,
    );
    const shadowRes = shadowCfg.mapSize;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 52;
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 15;
    this.sunLight.shadow.camera.bottom = -15;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    const limestonePbr = createFrankfurtLimestonePbr({ size: 256, repeatX: 4, repeatY: 4, registry });
    const euroSilverPbr = createEuroMetalPbr('euro-silver', { size: 256, repeatX: 2, repeatY: 2, registry });
    const nettingGoldPbr = createEuroMetalPbr('netting-gold', { size: 256, repeatX: 2, repeatY: 2, registry });
    const cobaltMetalPbr = createEuroMetalPbr('cobalt-anodized', { size: 256, repeatX: 2, repeatY: 2, registry });
    const amlGunmetalPbr = createEuroMetalPbr('aml-gunmetal', { size: 256, repeatX: 2, repeatY: 2, registry });
    const curtainWallPbr = createEuroCurtainWallPbr({ size: 256, repeatX: 2, repeatY: 2, registry });

    this.limestoneStdMat = registry.track(
      new THREE.MeshStandardMaterial({
        map: limestonePbr.map,
        normalMap: limestonePbr.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: limestonePbr.roughnessMap,
        roughness: 0.58,
        metalness: 0.06,
      }),
    );
    const limestoneStdMat = this.limestoneStdMat;

    this.euroSilverMat = registry.track(
      new THREE.MeshStandardMaterial({
        map: euroSilverPbr.map,
        normalMap: euroSilverPbr.normalMap,
        normalScale: new THREE.Vector2(0.16, 0.16),
        roughnessMap: euroSilverPbr.roughnessMap,
        metalnessMap: euroSilverPbr.metalnessMap,
        roughness: 0.26,
        metalness: 0.90,
      }),
    );
    const euroSilverMat = this.euroSilverMat;

    const nettingGoldStdMat = registry.track(
      new THREE.MeshStandardMaterial({
        map: nettingGoldPbr.map,
        normalMap: nettingGoldPbr.normalMap,
        normalScale: new THREE.Vector2(0.16, 0.16),
        roughnessMap: nettingGoldPbr.roughnessMap,
        metalnessMap: nettingGoldPbr.metalnessMap,
        roughness: 0.22,
        metalness: 0.92,
      }),
    );

    const cobaltStdMat = registry.track(
      new THREE.MeshStandardMaterial({
        map: cobaltMetalPbr.map,
        normalMap: cobaltMetalPbr.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: cobaltMetalPbr.roughnessMap,
        metalnessMap: cobaltMetalPbr.metalnessMap,
        emissive: new THREE.Color('#1d4ed8'),
        emissiveIntensity: 0.28,
        roughness: 0.24,
        metalness: 0.86,
      }),
    );

    const amlGunmetalMat = registry.track(
      new THREE.MeshStandardMaterial({
        map: amlGunmetalPbr.map,
        normalMap: amlGunmetalPbr.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: amlGunmetalPbr.roughnessMap,
        metalnessMap: amlGunmetalPbr.metalnessMap,
        roughness: 0.32,
        metalness: 0.86,
      }),
    );

    this.skyDomeMat = registry.track(createSkyAtmosphereDomeMaterial());
    this.promenadeMat = registry.track(createPromenadeLimestoneMaterial(limestonePbr.map));
    this.pavilionGlassMat = registry.track(createEuroClearingGlassMaterial(curtainWallPbr.map));
    this.vaultCutawayMat = registry.track(createVaultSectionCutawayMaterial());
    // Calibrate clip plane around ECB Vault center (0, 3.8, -9.6)
    (this.vaultCutawayMat.uniforms.uClipPlane.value as THREE.Vector4).set(-0.48, -0.52, -0.71, -4.92);

    this.grossCobaltArcMat = registry.track(
      createTipsPaymentArcMaterial({
        baseColorHex: '#1d4ed8',
        pulseColorHex: '#60a5fa',
        speed: 1.05,
        pulseDensity: 2.8,
        opacity: 0.88,
      }),
    );
    this.expressArcMat = registry.track(
      createTipsPaymentArcMaterial({
        baseColorHex: '#0284c7',
        pulseColorHex: '#38bdf8',
        speed: 1.55,
        pulseDensity: 2.2,
        opacity: 0.96,
      }),
    );
    this.nettingGoldMat = registry.track(
      createTipsPaymentArcMaterial({
        baseColorHex: '#b45309',
        pulseColorHex: '#fbbf24',
        speed: 1.25,
        pulseDensity: 3.2,
        opacity: 0.24,
      }),
    );
    this.amlWashArcMat = registry.track(
      createTipsPaymentArcMaterial({
        baseColorHex: '#991b1b',
        pulseColorHex: '#f87171',
        speed: 1.65,
        pulseDensity: 2.4,
        opacity: 0.85,
      }),
    );
    this.amlCageMat = registry.track(createAmlQuarantineCageMaterial());

    // 0. Seamless Atmospheric Sky Dome (matches PromenadeLimestoneGLSL post-tonemap uHorizonColor 1:1)
    const skyDomeGeo = registry.track(new THREE.SphereGeometry(124, 28, 16));
    const skyDomeMesh = new THREE.Mesh(skyDomeGeo, this.skyDomeMat);
    skyDomeMesh.position.set(0, -2.0, -4.0);
    skyDomeMesh.renderOrder = -10;
    skyDomeMesh.frustumCulled = false;
    this.scene.add(skyDomeMesh);

    // 1. Seamless Frankfurt Euro-Corridor Limestone Esplanade (156x148m -> extends far past 54m mist radius)
    const plazaGeo = registry.track(new THREE.PlaneGeometry(156, 148, 90, 80));
    plazaGeo.rotateX(-Math.PI / 2);
    plazaGeo.translate(0.5, 0, -4.0);
    const plazaMesh = new THREE.Mesh(plazaGeo, this.promenadeMat);
    plazaMesh.receiveShadow = true;
    this.scene.add(plazaMesh);

    const curbParts: THREE.BufferGeometry[] = [];
    const leftTerrace = new THREE.BoxGeometry(3.2, 0.14, 14.6, 2, 1, 6);
    leftTerrace.translate(-5.65, 0.07, 1.0);
    curbParts.push(leftTerrace);

    const rightTerrace = new THREE.BoxGeometry(3.2, 0.14, 14.6, 2, 1, 6);
    rightTerrace.translate(5.65, 0.07, 1.0);
    curbParts.push(rightTerrace);

    const amlBridge = new THREE.BoxGeometry(1.9, 0.12, 1.6, 2, 1, 2);
    amlBridge.translate(7.35, 0.06, 0.6);
    curbParts.push(amlBridge);

    const mergedCurbs = registry.track(
      normalizeGeometryWorldBoxUv(mergeGeometries(curbParts, false), 2.0),
    );
    for (const c of curbParts) c.dispose();
    const curbsMesh = new THREE.Mesh(mergedCurbs, euroSilverMat);
    curbsMesh.receiveShadow = true;
    this.scene.add(curbsMesh);

    // 2. Linear 2x5 Euro-Corridor Bank Promenade
    const towerGeo = registry.track(buildPavilionGlassTowerGeometry());
    const podiumGeo = registry.track(buildPavilionLimestonePodiumGeometry());

    this.pavilionGlassInstanced = new THREE.InstancedMesh(
      towerGeo,
      this.pavilionGlassMat,
      EURO_CORRIDOR_BANKS.length,
    );
    this.pavilionGlassInstanced.castShadow = true;
    this.pavilionGlassInstanced.receiveShadow = true;
    this.pavilionGlassInstanced.userData.isHeroSubject = true;

    this.pavilionPodiumInstanced = new THREE.InstancedMesh(
      podiumGeo,
      limestoneStdMat,
      EURO_CORRIDOR_BANKS.length,
    );
    this.pavilionPodiumInstanced.castShadow = true;
    this.pavilionPodiumInstanced.receiveShadow = true;
    this.pavilionPodiumInstanced.userData.isHeroSubject = true;

    const dummy = new THREE.Object3D();
    const defaultTint = new THREE.Color('#2563eb');
    const plaqueGeo = registry.track(new THREE.BoxGeometry(1.52, 0.38, 0.06));

    EURO_CORRIDOR_BANKS.forEach((pav, idx) => {
      const [px, py, pz] = getPavilionWorldCoords(pav);
      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      this.pavilionGlassInstanced.setMatrixAt(idx, dummy.matrix);
      this.pavilionPodiumInstanced.setMatrixAt(idx, dummy.matrix);
      this.pavilionGlassInstanced.setColorAt(idx, defaultTint);

      const plaqueTex = buildSignboardTexture(
        registry,
        `${pav.countryCode} \u00B7 ${pav.shortCode}`,
        pav.city.toUpperCase(),
        pav.wing === 'NORTH' ? '#3b82f6' : '#10b981',
        true,
        320,
        80,
      );
      const plaqueMat = registry.track(new THREE.MeshBasicMaterial({ map: plaqueTex }));
      const plaqueMesh = new THREE.Mesh(plaqueGeo, plaqueMat);
      plaqueMesh.position.set(px, 4.74, pz);
      plaqueMesh.rotation.y = pav.wing === 'NORTH' ? 0.22 : -0.22;
      plaqueMesh.userData.pavilionIndex = idx;
      plaqueMesh.userData.isHeroSubject = true;
      this.scene.add(plaqueMesh);
    });

    this.pavilionGlassInstanced.instanceMatrix.needsUpdate = true;
    if (this.pavilionGlassInstanced.instanceColor) {
      this.pavilionGlassInstanced.instanceColor.needsUpdate = true;
    }
    this.pavilionPodiumInstanced.instanceMatrix.needsUpdate = true;
    this.scene.add(this.pavilionGlassInstanced);
    this.scene.add(this.pavilionPodiumInstanced);

    const selShape = createChamferedRectShape(1.18, 1.02, 0.14);
    const selHole = createChamferedRectShape(1.04, 0.88, 0.10);
    selShape.holes.push(selHole);
    const selGeo = registry.track(
      new THREE.ExtrudeGeometry(selShape, { depth: 0.06, steps: 1, bevelEnabled: false }),
    );
    selGeo.rotateX(-Math.PI / 2);

    this.activeOriginFrame = new THREE.Mesh(
      selGeo,
      registry.track(new THREE.MeshBasicMaterial({ color: '#1d4ed8' })),
    );
    this.activeBenefFrame = new THREE.Mesh(
      selGeo,
      registry.track(new THREE.MeshBasicMaterial({ color: '#059669' })),
    );
    this.scene.add(this.activeOriginFrame);
    this.scene.add(this.activeBenefFrame);

    // 3. Monumental Crystalline ECB TIPS RTGS Vault
    const vaultGroup = new THREE.Group();
    vaultGroup.position.copy(VAULT_POS);
    vaultGroup.userData.isHeroSubject = true;
    this.scene.add(vaultGroup);

    const vaultPlinthParts: THREE.BufferGeometry[] = [];
    const vp1 = new THREE.BoxGeometry(6.4, 0.34, 4.4, 2, 1, 2);
    vp1.translate(0, 0.17, 0);
    vaultPlinthParts.push(vp1);
    const vp2 = new THREE.BoxGeometry(5.7, 0.54, 3.8, 2, 1, 2);
    vp2.translate(0, 0.61, 0);
    vaultPlinthParts.push(vp2);
    const stL = new THREE.BoxGeometry(0.16, 1.45, 0.16);
    stL.translate(-1.85, 7.62, 0);
    vaultPlinthParts.push(stL);
    const stR = new THREE.BoxGeometry(0.16, 1.45, 0.16);
    stR.translate(1.85, 7.62, 0);
    vaultPlinthParts.push(stR);

    const vaultPlinthGeo = registry.track(
      normalizeGeometryWorldBoxUv(mergeGeometries(vaultPlinthParts, false), 2.2),
    );
    for (const p of vaultPlinthParts) p.dispose();
    const vaultPlinthMesh = new THREE.Mesh(vaultPlinthGeo, limestoneStdMat);
    vaultPlinthMesh.castShadow = true;
    vaultPlinthMesh.receiveShadow = true;
    vaultPlinthMesh.userData.isHeroSubject = true;
    vaultGroup.add(vaultPlinthMesh);

    const vaultShellGeo = registry.track(buildVaultCutawayShellGeometry());
    const vaultShellMesh = new THREE.Mesh(vaultShellGeo, this.vaultCutawayMat);
    vaultShellMesh.castShadow = true;
    vaultShellMesh.receiveShadow = true;
    vaultShellMesh.userData.isHeroSubject = true;
    vaultGroup.add(vaultShellMesh);

    // Champagne-Gold Sovereign ECB Crown Halo Ring
    const crownHaloGeo = registry.track(
      normalizeGeometryWorldBoxUv(new THREE.TorusGeometry(1.78, 0.055, 12, 42), 1.4),
    );
    crownHaloGeo.rotateX(Math.PI / 2);
    const crownHaloMesh = new THREE.Mesh(crownHaloGeo, nettingGoldStdMat);
    crownHaloMesh.position.set(0, 6.96, 0);
    crownHaloMesh.userData.isHeroSubject = true;
    vaultGroup.add(crownHaloMesh);

    const latheProfile = [
      new THREE.Vector2(0.0, 0.90),
      new THREE.Vector2(0.72, 0.92),
      new THREE.Vector2(0.84, 1.35),
      new THREE.Vector2(0.52, 1.85),
      new THREE.Vector2(0.66, 2.65),
      new THREE.Vector2(0.92, 3.45),
      new THREE.Vector2(0.68, 4.35),
      new THREE.Vector2(0.46, 5.15),
      new THREE.Vector2(0.64, 5.75),
      new THREE.Vector2(0.28, 6.15),
      new THREE.Vector2(0.0, 6.25),
    ];
    const spindleGeo = registry.track(
      normalizeGeometryWorldBoxUv(new THREE.LatheGeometry(latheProfile, 44), 1.6),
    );
    this.rtgsCoreSpindle = new THREE.Mesh(spindleGeo, cobaltStdMat);
    this.rtgsCoreSpindle.userData.isHeroSubject = true;
    vaultGroup.add(this.rtgsCoreSpindle);

    const gimbalSpecs: ReadonlyArray<{ radius: number; tube: number; tiltX: number; tiltZ: number; gold: boolean }> = [
      { radius: 1.28, tube: 0.065, tiltX: 0.48, tiltZ: 0.22, gold: true },
      { radius: 1.52, tube: 0.055, tiltX: -0.42, tiltZ: 0.52, gold: false },
      { radius: 1.04, tube: 0.055, tiltX: 0.85, tiltZ: -0.36, gold: true },
    ];
    for (const gs of gimbalSpecs) {
      const gGeo = registry.track(
        normalizeGeometryWorldBoxUv(new THREE.TorusGeometry(gs.radius, gs.tube, 14, 42), 1.2),
      );
      const gMesh = new THREE.Mesh(gGeo, gs.gold ? nettingGoldStdMat : euroSilverMat);
      gMesh.position.set(0, 3.65, 0);
      gMesh.rotation.set(gs.tiltX, 0, gs.tiltZ);
      gMesh.userData.isHeroSubject = true;
      vaultGroup.add(gMesh);
      this.finalityGimbals.push(gMesh);
    }

    const colGeo = registry.track(
      normalizeGeometryWorldBoxUv(new THREE.CylinderGeometry(0.11, 0.13, 4.6, 8, 2), 1.4),
    );
    const reserveCols = new THREE.InstancedMesh(colGeo, euroSilverMat, 12);
    reserveCols.userData.isHeroSubject = true;
    for (let i = 0; i < 12; i++) {
      const rx = -1.72 + (i % 6) * 0.688;
      const rz = i < 6 ? -0.88 : 0.88;
      dummy.position.set(rx, 3.25, rz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      reserveCols.setMatrixAt(i, dummy.matrix);
    }
    reserveCols.instanceMatrix.needsUpdate = true;
    vaultGroup.add(reserveCols);

    const vaultSignTex = buildSignboardTexture(
      registry,
      'ECB \u00B7 TIPS RTGS VAULT',
      'FRANKFURT <10S INSTANT SLA',
      '#1d4ed8',
      true,
      640,
      128,
    );
    const vaultSignMesh = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(4.6, 0.94, 0.14)),
      registry.track(new THREE.MeshBasicMaterial({ map: vaultSignTex })),
    );
    vaultSignMesh.position.set(0, 8.38, 0.05);
    vaultSignMesh.userData.isHeroSubject = true;
    vaultGroup.add(vaultSignMesh);

    const proxyMat = registry.track(new THREE.MeshBasicMaterial({ visible: false }));
    this.vaultHitProxy = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(5.6, 6.8, 3.8)),
      proxyMat,
    );
    this.vaultHitProxy.position.set(0, 3.5, -9.6);
    this.scene.add(this.vaultHitProxy);

    // 4. <10s Cobalt pacs.008 Payment Arcs + Low-Profile Golden Multilateral Netting Spine
    const grossTubeParts: THREE.BufferGeometry[] = [];
    EURO_CORRIDOR_BANKS.forEach((pav, idx) => {
      const [px, , pz] = getPavilionWorldCoords(pav);
      const start = new THREE.Vector3(px, 4.18, pz);
      const end = new THREE.Vector3((pav.wing === 'NORTH' ? -1.4 : 1.4) + (idx % 2) * 0.25, 4.25, -8.45);
      const mid = start.clone().lerp(end, 0.5);
      mid.y += 2.05 + (idx % 3) * 0.35;
      mid.x *= 0.55;
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      grossTubeParts.push(new THREE.TubeGeometry(curve, 30, 0.065, 8, false));
    });
    const mergedGrossTubes = registry.track(mergeGeometries(grossTubeParts, false));
    for (const g of grossTubeParts) g.dispose();
    this.grossArcsMesh = new THREE.Mesh(mergedGrossTubes, this.grossCobaltArcMat);
    this.scene.add(this.grossArcsMesh);

    // Sleek grounded low-profile Brushed-Gold Collector Plinths (zero tall goalposts cluttering central sightline!)
    this.scene.add(this.nettingGroup);
    const collectorParts: THREE.BufferGeometry[] = [];
    for (const gz of [-4.6, 0.4, 5.4]) {
      const basePad = new THREE.BoxGeometry(1.12, 0.11, 0.86);
      basePad.translate(0, 0.055, gz);
      collectorParts.push(basePad);
      const goldCap = new THREE.BoxGeometry(0.68, 0.13, 0.52);
      goldCap.translate(0, 0.175, gz);
      collectorParts.push(goldCap);
    }
    const collectorGeo = registry.track(
      normalizeGeometryWorldBoxUv(mergeGeometries(collectorParts, false), 1.5),
    );
    for (const cp of collectorParts) cp.dispose();
    const collectorMesh = new THREE.Mesh(collectorGeo, nettingGoldStdMat);
    collectorMesh.castShadow = true;
    collectorMesh.receiveShadow = true;
    collectorMesh.userData.isHeroSubject = true;
    this.nettingGroup.add(collectorMesh);

    const nettingTubeParts: THREE.BufferGeometry[] = [];
    const spineCurve = new THREE.LineCurve3(
      new THREE.Vector3(0, 0.38, 6.8),
      new THREE.Vector3(0, 0.52, -7.85),
    );
    nettingTubeParts.push(new THREE.TubeGeometry(spineCurve, 28, 0.125, 10, false));

    EURO_CORRIDOR_BANKS.forEach((pav) => {
      const [px, , pz] = getPavilionWorldCoords(pav);
      const pStart = new THREE.Vector3(px * 0.82, 0.48, pz);
      const pMid = new THREE.Vector3(px * 0.38, 1.05, pz - 0.55);
      const pEnd = new THREE.Vector3(0, 0.42, pz - 1.05);
      const fCurve = new THREE.QuadraticBezierCurve3(pStart, pMid, pEnd);
      nettingTubeParts.push(new THREE.TubeGeometry(fCurve, 18, 0.052, 7, false));
    });
    const mergedNettingGeo = registry.track(mergeGeometries(nettingTubeParts, false));
    for (const nt of nettingTubeParts) nt.dispose();
    const nettingConduitMesh = new THREE.Mesh(mergedNettingGeo, this.nettingGoldMat);
    this.nettingGroup.add(nettingConduitMesh);

    // 5. Recessed Crimson RR04 4-Hop AML Quarantine Laser Cage
    const amlGroup = new THREE.Group();
    amlGroup.position.copy(AML_BAY_POS);
    this.scene.add(amlGroup);

    const amlStructParts: THREE.BufferGeometry[] = [];
    const baySlab = new THREE.BoxGeometry(3.6, 0.22, 4.2, 2, 1, 2);
    baySlab.translate(0, 0.11, 0);
    amlStructParts.push(baySlab);

    const pylonCoords: readonly [number, number][] = [
      [-1.45, -1.75],
      [1.45, -1.75],
      [-1.45, 1.75],
      [1.45, 1.75],
    ];
    for (const [cx, cz] of pylonCoords) {
      const pylon = new THREE.BoxGeometry(0.18, 2.95, 0.18, 1, 2, 1);
      pylon.translate(cx, 1.55, cz);
      amlStructParts.push(pylon);
    }

    const shellCoords: readonly [number, number][] = [
      [-0.78, -0.92],
      [0.78, -0.92],
      [0.78, 0.92],
      [-0.78, 0.92],
    ];
    for (const [sx, sz] of shellCoords) {
      const ped = new THREE.CylinderGeometry(0.22, 0.26, 1.15, 6, 1);
      ped.translate(sx, 0.78, sz);
      amlStructParts.push(ped);
    }

    const capFrame = new THREE.BoxGeometry(3.12, 0.14, 3.72);
    capFrame.translate(0, 3.02, 0);
    amlStructParts.push(capFrame);

    const amlStructGeo = registry.track(
      normalizeGeometryWorldBoxUv(mergeGeometries(amlStructParts, false), 1.6),
    );
    for (const ap of amlStructParts) ap.dispose();
    const amlStructMesh = new THREE.Mesh(amlStructGeo, amlGunmetalMat);
    amlStructMesh.castShadow = true;
    amlStructMesh.receiveShadow = true;
    amlGroup.add(amlStructMesh);

    const washParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = shellCoords[i];
      const [bx, bz] = shellCoords[(i + 1) % 4];
      const sVec = new THREE.Vector3(ax, 1.38, az);
      const eVec = new THREE.Vector3(bx, 1.38, bz);
      const mVec = sVec.clone().lerp(eVec, 0.5);
      mVec.y += 0.55;
      washParts.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(sVec, mVec, eVec), 18, 0.055, 7, false));
    }
    const mergedWashGeo = registry.track(mergeGeometries(washParts, false));
    for (const wp of washParts) wp.dispose();
    amlGroup.add(new THREE.Mesh(mergedWashGeo, this.amlWashArcMat));

    const cageGeo = registry.track(new THREE.BoxGeometry(2.86, 2.72, 3.46, 2, 4, 2));
    const cageMesh = new THREE.Mesh(cageGeo, this.amlCageMat);
    cageMesh.position.set(0, 1.60, 0);
    amlGroup.add(cageMesh);

    const amlSignTex = buildSignboardTexture(
      registry,
      'RR04 \u00B7 AML CAGE',
      '4-HOP WASH QUARANTINE',
      '#dc2626',
      true,
      384,
      88,
    );
    const amlSignMesh = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.45, 0.58, 0.10)),
      registry.track(new THREE.MeshBasicMaterial({ map: amlSignTex })),
    );
    amlSignMesh.position.set(-0.15, 3.52, 0);
    amlSignMesh.rotation.y = -0.46;
    amlGroup.add(amlSignMesh);

    this.amlBayHitProxy = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(3.6, 3.6, 4.2)),
      proxyMat,
    );
    this.amlBayHitProxy.position.set(AML_BAY_POS.x, 1.8, AML_BAY_POS.z);
    this.scene.add(this.amlBayHitProxy);

    // 6. Wave 21D Living World: Rotating Optical AML Graph-Scanner Prism & TARGET2 Console,
    //    Elevated Euro Clearing Rail-Shuttles, Mechanical Netting Press & Emerald Finality Crown
    this.livingActors = new LivingClearingActors(registry);
    this.scene.add(this.livingActors.root);

    this.applyLightingMode('DAYLIGHT', renderer);

    this.guidedTour.setCallbacks({
      onStopChange: (stop) => {
        this.lastSyncedActivityPhase = stop.linkedPhase;
        this.activityDirector.setPhaseImmediate(stop.linkedPhase, true);
        this.onActivityPhaseChange?.(stop.linkedPhase);
        this.onTourStopChange?.(stop);
      },
      onCancel: (reason) => {
        this.onTourCancel?.(reason);
      },
    });
  }

  public setOnActivityPhaseChange(cb: ((phase: ClearingActivityPhase) => void) | undefined): void {
    this.onActivityPhaseChange = cb;
  }

  public setOnTourCallbacks(callbacks: {
    onStopChange?: (stop: TourStopSpec) => void;
    onCancel?: (reason: TourCancelReason) => void;
  }): void {
    this.onTourStopChange = callbacks.onStopChange;
    this.onTourCancel = callbacks.onCancel;
  }

  public setOnChoreographyTick(
    cb:
      | ((
          dt: number,
          snap: Readonly<ClearingChoreographySnapshot>,
          lighting: StageLightingMode,
        ) => void)
      | undefined,
  ): void {
    this.onChoreographyTick = cb;
  }

  public startGuidedTour(startStopIndex = 0): TourStopSpec {
    this.orbitAzimuthOffset = 0;
    this.orbitPolarOffset = 0;
    this.zoomScale = 1.0;
    this.lastTourWallMs = typeof performance !== 'undefined' ? performance.now() : 0;
    return this.guidedTour.start(this.camPos, this.camTarget, startStopIndex);
  }

  public stopGuidedTour(reason: TourCancelReason = 'user_toggle'): boolean {
    return this.guidedTour.cancel(reason);
  }

  public isGuidedTourActive(): boolean {
    return this.guidedTour.isActive();
  }

  public getGuidedTourSnapshot(): Readonly<TourSnapshot> {
    return this.guidedTour.getSnapshot();
  }

  private syncAtmosphereUniforms(): void {
    (this.skyDomeMat.uniforms.uZenithColor.value as THREE.Color).lerpColors(
      DAY_ZENITH_COLOR,
      NIGHT_ZENITH_COLOR,
      this.nightFactor,
    );
    (this.skyDomeMat.uniforms.uHorizonColor.value as THREE.Color).lerpColors(
      DAY_HORIZON_COLOR,
      NIGHT_HORIZON_COLOR,
      this.nightFactor,
    );
    this.skyDomeMat.uniforms.uNightFactor.value = this.nightFactor;

    this.promenadeMat.uniforms.uNightFactor.value = this.nightFactor;
    (this.promenadeMat.uniforms.uHorizonColor.value as THREE.Color).lerpColors(
      DAY_HORIZON_COLOR,
      NIGHT_HORIZON_COLOR,
      this.nightFactor,
    );

    this.pavilionGlassMat.uniforms.uNightFactor.value = this.nightFactor;
    (this.pavilionGlassMat.uniforms.uSkyZenith.value as THREE.Color).lerpColors(
      DAY_ZENITH_COLOR,
      NIGHT_ZENITH_COLOR,
      this.nightFactor,
    );
    (this.pavilionGlassMat.uniforms.uSkyHorizon.value as THREE.Color).lerpColors(
      DAY_HORIZON_COLOR,
      NIGHT_HORIZON_COLOR,
      this.nightFactor,
    );

    this.vaultCutawayMat.uniforms.uNightFactor.value = this.nightFactor;
    (this.vaultCutawayMat.uniforms.uSkyZenith.value as THREE.Color).lerpColors(
      DAY_ZENITH_COLOR,
      NIGHT_ZENITH_COLOR,
      this.nightFactor,
    );
    (this.vaultCutawayMat.uniforms.uSkyHorizon.value as THREE.Color).lerpColors(
      DAY_HORIZON_COLOR,
      NIGHT_HORIZON_COLOR,
      this.nightFactor,
    );
  }

  public applyLightingMode(mode: StageLightingMode, renderer: THREE.WebGLRenderer): boolean {
    if (this.currentLighting === mode) return false;
    this.currentLighting = mode;

    if (mode === 'DAYLIGHT') {
      this.daylightPmrem.applyToScene(this.scene, 0.96);
      (this.scene.background as THREE.Color).set('#dce8f8');
      this.sunLight.color.set('#fffdf8');
      this.sunLight.intensity = 2.45;
      this.sunLight.position.set(14, 21, 11);
      this.hemiLight.color.set('#dce9fa');
      this.hemiLight.groundColor.set('#cfc8bc');
      this.hemiLight.intensity = 0.92;
      this.limestoneStdMat.color.set('#ffffff');
      this.euroSilverMat.color.set('#ffffff');
      renderer.toneMappingExposure = 1.04;
      this.targetNightFactor = 0.0;
    } else {
      this.nightPmrem.applyToScene(this.scene, 0.98);
      (this.scene.background as THREE.Color).set('#060d1b');
      this.sunLight.color.set('#8ab8ff');
      this.sunLight.intensity = 0.92;
      this.sunLight.position.set(-12, 19, 12);
      this.hemiLight.color.set('#1e3a8a');
      this.hemiLight.groundColor.set('#070b14');
      this.hemiLight.intensity = 0.38;
      this.limestoneStdMat.color.set('#263650');
      this.euroSilverMat.color.set('#64799c');
      renderer.toneMappingExposure = 1.10;
      this.targetNightFactor = 1.0;
    }

    // Snap nightFactor 1:1 on lighting toggle so Frame 1 is 100% cohesive Night Audit or Daylight
    this.nightFactor = this.targetNightFactor;
    this.syncAtmosphereUniforms();
    return true;
  }

  private rebuildExpressArc(debtorBic: string, creditorBic: string): void {
    const key = `${debtorBic}->${creditorBic}`;
    if (key === this.lastExpressPairKey) return;
    this.lastExpressPairKey = key;

    if (this.expressArcMesh) {
      this.scene.remove(this.expressArcMesh);
      this.expressArcMesh.geometry.dispose();
      this.expressArcMesh = null;
    }

    const originPav =
      EURO_CORRIDOR_BANKS.find((b) => b.bic === debtorBic) ?? EURO_CORRIDOR_BANKS[0];
    const benefPav =
      EURO_CORRIDOR_BANKS.find((b) => b.bic === creditorBic) ?? EURO_CORRIDOR_BANKS[1];

    const [ox, , oz] = getPavilionWorldCoords(originPav);
    const [bx, , bz] = getPavilionWorldCoords(benefPav);

    this.activeOriginFrame.position.set(ox, 0.15, oz);
    this.activeBenefFrame.position.set(bx, 0.15, bz);

    if (originPav.bic === benefPav.bic) return;

    const start = new THREE.Vector3(ox, 4.18, oz);
    const end = new THREE.Vector3(bx, 4.18, bz);
    const mid = start.clone().lerp(end, 0.5);
    mid.y += 2.65;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const geo = new THREE.TubeGeometry(curve, 34, 0.095, 8, false);
    this.expressArcMesh = new THREE.Mesh(geo, this.expressArcMat);
    this.scene.add(this.expressArcMesh);
  }

  public syncState(
    state: SepaSceneSyncState,
    renderer: THREE.WebGLRenderer,
  ): { invalidateShadow: boolean } {
    const lightingChanged = this.applyLightingMode(state.lightingMode, renderer);

    const prevCut = this.vaultCutawayMat.uniforms.uCutEnabled.value > 0.5;
    this.vaultCutawayMat.uniforms.uCutEnabled.value = state.cutawayActive ? 1.0 : 0.0;
    const cutChanged = prevCut !== state.cutawayActive;

    const pose = SEPA_CAMERA_POSES[state.cameraPreset] ?? SEPA_CAMERA_POSES.PROMENADE;
    this.desiredPos.set(pose.pos[0], pose.pos[1], pose.pos[2]);
    this.desiredTarget.set(pose.target[0], pose.target[1], pose.target[2]);

    this.targetNettingBlend = state.stageMode === 'MULTILATERAL_NETTING' ? 1.0 : 0.0;
    this.targetAmlBlend =
      state.stageMode === 'AML_QUARANTINE' || state.amlQuarantined || state.lastReasonCode === 'RR04'
        ? 1.0
        : 0.0;

    if (typeof state.autoCycle === 'boolean') {
      this.activityDirector.setAutoCycle(state.autoCycle);
    }
    if (state.activityPhase && state.activityPhase !== this.lastSyncedActivityPhase) {
      this.lastSyncedActivityPhase = state.activityPhase;
      this.activityDirector.setPhaseImmediate(state.activityPhase, !(state.autoCycle ?? false));
    }

    if (state.cameraPreset !== this.lastCameraPreset) {
      this.lastCameraPreset = state.cameraPreset;
      if (this.guidedTour.isActive()) {
        this.guidedTour.cancel('preset_select');
      }
      this.orbitAzimuthOffset = 0;
      this.orbitPolarOffset = 0;
      this.zoomScale = 1.0;
      this.nettingBlend = this.targetNettingBlend;
      this.amlBlend = this.targetAmlBlend;
      this.camPos.lerp(this.desiredPos, 0.85);
      this.camTarget.lerp(this.desiredTarget, 0.85);
    }

    this.rebuildExpressArc(state.debtorBic, state.creditorBic);

    const isRejected = state.lastStatus === 'RJCT';
    (this.expressArcMat.uniforms.uBaseColor.value as THREE.Color).set(
      isRejected ? '#dc2626' : '#0284c7',
    );
    (this.expressArcMat.uniforms.uPulseColor.value as THREE.Color).set(
      isRejected ? '#fca5a5' : '#7dd3fc',
    );
    (this.activeBenefFrame.material as THREE.MeshBasicMaterial).color.set(
      isRejected ? '#dc2626' : '#059669',
    );

    const cTemp = this.syncColorScratch;
    EURO_CORRIDOR_BANKS.forEach((pav, idx) => {
      if (pav.bic === state.debtorBic) {
        cTemp.set('#1d4ed8');
      } else if (pav.bic === state.creditorBic) {
        cTemp.set(isRejected ? '#dc2626' : '#059669');
      } else if (state.stageMode === 'MULTILATERAL_NETTING') {
        cTemp.set(idx % 2 === 0 ? '#d97706' : '#2563eb');
      } else {
        cTemp.set('#3b82f6');
      }
      this.pavilionGlassInstanced.setColorAt(idx, cTemp);
    });
    if (this.pavilionGlassInstanced.instanceColor) {
      this.pavilionGlassInstanced.instanceColor.needsUpdate = true;
    }

    return { invalidateShadow: lightingChanged || cutChanged };
  }

  public addOrbitDelta(deltaAzimuthRad: number, deltaPolarRad: number): void {
    if (this.guidedTour.isActive()) {
      this.guidedTour.cancel('manual_drag');
    }
    this.orbitAzimuthOffset = Math.max(-0.85, Math.min(0.85, this.orbitAzimuthOffset + deltaAzimuthRad));
    this.orbitPolarOffset = Math.max(-0.32, Math.min(0.38, this.orbitPolarOffset + deltaPolarRad));
  }

  public addZoomSteps(deltaZoom: number): void {
    if (this.guidedTour.isActive()) {
      this.guidedTour.cancel('manual_wheel');
    }
    this.zoomScale = Math.max(0.62, Math.min(1.48, this.zoomScale + deltaZoom));
  }

  public resetView(): void {
    if (this.guidedTour.isActive()) {
      this.guidedTour.cancel('reset');
    }
    this.orbitAzimuthOffset = 0;
    this.orbitPolarOffset = 0;
    this.zoomScale = 1.0;
  }

  public pickAtNdc(
    ndcX: number,
    ndcY: number,
    scratch: StageScratchPool,
  ):
    | { kind: 'pavilion'; hit: PavilionHitInfo }
    | { kind: 'vault' }
    | { kind: 'aml_cage' }
    | { kind: 'aml_prism' }
    | { kind: 'netting_press' }
    | null {
    scratch.vec2A.set(ndcX, ndcY);
    scratch.raycaster.setFromCamera(scratch.vec2A, this.camera);
    scratch.raycaster.far = 65;

    const glassHits = scratch.raycaster.intersectObject(this.pavilionGlassInstanced, false);
    const podiumHits = scratch.raycaster.intersectObject(this.pavilionPodiumInstanced, false);
    const bestPavHit =
      glassHits[0] && podiumHits[0]
        ? glassHits[0].distance <= podiumHits[0].distance
          ? glassHits[0]
          : podiumHits[0]
        : glassHits[0] ?? podiumHits[0];

    if (bestPavHit && typeof bestPavHit.instanceId === 'number') {
      const idx = bestPavHit.instanceId;
      const pav = EURO_CORRIDOR_BANKS[idx];
      if (pav) {
        return {
          kind: 'pavilion',
          hit: {
            index: idx,
            pavilion: pav,
            worldPos: getPavilionWorldCoords(pav),
          },
        };
      }
    }

    if (scratch.raycaster.intersectObject(this.livingActors.prismHitProxy, false).length > 0) {
      return { kind: 'aml_prism' };
    }
    if (scratch.raycaster.intersectObject(this.livingActors.nettingPressHitProxy, false).length > 0) {
      return { kind: 'netting_press' };
    }
    if (scratch.raycaster.intersectObject(this.amlBayHitProxy, false).length > 0) {
      return { kind: 'aml_cage' };
    }
    if (scratch.raycaster.intersectObject(this.vaultHitProxy, false).length > 0) {
      return { kind: 'vault' };
    }
    return null;
  }

  public update(dt: number, elapsedSec: number, scratch: StageScratchPool): void {
    const prevPhase = this.activityDirector.getPhase();
    const choreoSnap = this.activityDirector.step(dt);
    if (choreoSnap.phase !== prevPhase) {
      this.lastSyncedActivityPhase = choreoSnap.phase;
      this.onActivityPhaseChange?.(choreoSnap.phase);
    }

    const effectiveNettingTarget = Math.max(this.targetNettingBlend, choreoSnap.nettingWeight);
    const effectiveAmlTarget = Math.max(this.targetAmlBlend, choreoSnap.amlHoldWeight);

    this.nightFactor = dampValue(this.nightFactor, this.targetNightFactor, 12.0, dt);
    this.nettingBlend = dampValue(this.nettingBlend, effectiveNettingTarget, 8.5, dt);
    this.amlBlend = dampValue(this.amlBlend, effectiveAmlTarget, 8.5, dt);

    if (this.guidedTour.isActive()) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
      const wallDtSec =
        this.isSoftwareTier && this.lastTourWallMs > 0
          ? Math.min(0.55, Math.max(dt, (nowMs - this.lastTourWallMs) * 0.001))
          : dt;
      this.lastTourWallMs = nowMs;
      const tourMaxDt = this.isSoftwareTier ? 0.55 : 0.05;
      if (
        this.guidedTour.step(
          dt > 0 ? wallDtSec : 0,
          this.tourPosScratch,
          this.tourTargetScratch,
          tourMaxDt,
        )
      ) {
        this.camPos.copy(this.tourPosScratch);
        this.camTarget.copy(this.tourTargetScratch);
        this.desiredPos.copy(this.tourPosScratch);
        this.desiredTarget.copy(this.tourTargetScratch);
      }
    } else {
      dampVector3(this.camTarget, this.desiredTarget, 10.5, dt);
      const offset = scratch.vec3A.copy(this.desiredPos).sub(this.desiredTarget);
      const radius = offset.length() * this.zoomScale;
      const baseAz = Math.atan2(offset.x, offset.z) + this.orbitAzimuthOffset;
      const basePol = Math.max(
        0.18,
        Math.min(
          1.38,
          Math.acos(Math.max(-1, Math.min(1, offset.y / Math.max(offset.length(), 1e-4)))) +
            this.orbitPolarOffset,
        ),
      );
      const goalX = this.camTarget.x + radius * Math.sin(basePol) * Math.sin(baseAz);
      const goalY = Math.max(1.4, this.camTarget.y + radius * Math.cos(basePol));
      const goalZ = this.camTarget.z + radius * Math.sin(basePol) * Math.cos(baseAz);
      scratch.vec3B.set(goalX, goalY, goalZ);
      dampVector3(this.camPos, scratch.vec3B, 10.5, dt);
    }

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    const zenithCol = scratch.colorA.set('#acc9ee').lerp(scratch.colorB.set('#040915'), this.nightFactor);
    this.skyDomeMat.uniforms.uZenithColor.value.copy(zenithCol);
    this.pavilionGlassMat.uniforms.uSkyZenith.value.copy(zenithCol);
    this.vaultCutawayMat.uniforms.uSkyZenith.value.copy(zenithCol);

    const horizonCol = scratch.colorA.set('#e5eef9').lerp(scratch.colorB.set('#091326'), this.nightFactor);
    this.skyDomeMat.uniforms.uHorizonColor.value.copy(horizonCol);
    this.skyDomeMat.uniforms.uNightFactor.value = this.nightFactor;
    this.promenadeMat.uniforms.uHorizonColor.value.copy(horizonCol);
    this.pavilionGlassMat.uniforms.uSkyHorizon.value.copy(horizonCol);
    this.vaultCutawayMat.uniforms.uSkyHorizon.value.copy(horizonCol);

    this.promenadeMat.uniforms.uTime.value = elapsedSec;
    this.promenadeMat.uniforms.uNightFactor.value = this.nightFactor;
    this.promenadeMat.uniforms.uNettingActive.value = this.nettingBlend;

    this.pavilionGlassMat.uniforms.uTime.value = elapsedSec;
    this.pavilionGlassMat.uniforms.uNightFactor.value = this.nightFactor;

    this.vaultCutawayMat.uniforms.uTime.value = elapsedSec;
    this.vaultCutawayMat.uniforms.uNightFactor.value = this.nightFactor;

    this.grossCobaltArcMat.uniforms.uTime.value = elapsedSec;
    this.grossCobaltArcMat.uniforms.uOpacity.value = 0.88 - this.nettingBlend * 0.68;

    this.expressArcMat.uniforms.uTime.value = elapsedSec;

    this.nettingGoldMat.uniforms.uTime.value = elapsedSec;
    this.nettingGoldMat.uniforms.uOpacity.value = 0.16 + this.nettingBlend * 0.80;

    this.amlWashArcMat.uniforms.uTime.value = elapsedSec;
    this.amlWashArcMat.uniforms.uOpacity.value = 0.28 + this.amlBlend * 0.68;

    this.amlCageMat.uniforms.uTime.value = elapsedSec;
    this.amlCageMat.uniforms.uActive.value = this.amlBlend;

    this.rtgsCoreSpindle.rotation.y = elapsedSec * (0.35 + choreoSnap.finalityWeight * 0.45);
    if (this.finalityGimbals[0]) this.finalityGimbals[0].rotation.y = elapsedSec * (0.55 + choreoSnap.finalityWeight * 0.45);
    if (this.finalityGimbals[1]) this.finalityGimbals[1].rotation.x = -0.42 + Math.sin(elapsedSec * 0.7) * 0.22;
    if (this.finalityGimbals[2]) this.finalityGimbals[2].rotation.z = -0.36 + elapsedSec * (0.45 + choreoSnap.finalityWeight * 0.35);

    this.livingActors.update(choreoSnap, elapsedSec, scratch);
    this.onChoreographyTick?.(dt, choreoSnap, this.currentLighting ?? 'DAYLIGHT');
  }

  public disposeExtra(): void {
    if (this.expressArcMesh) {
      this.scene.remove(this.expressArcMesh);
      this.expressArcMesh.geometry.dispose();
      this.expressArcMesh = null;
    }
    void this.grossArcsMesh;
  }
}
