import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ENTERPRISE_EDGES, ENTERPRISE_NODES } from "../engine/presets";
import type {
  BreachSimulationResponse,
  CameraPreset,
  IdentityNode,
  LightingAtmosphere,
} from "../engine/types";
import {
  CITADEL_PHASE_ORDER,
  CitadelActivityDirector,
  type CitadelActivityPhase,
} from "../engines/citadelActivityDirector";
import { CitadelAudioFoley } from "../engines/citadelAudioFoley";
import {
  CITADEL_TOUR_STOPS,
  CitadelGuidedTour,
  type CitadelTourStop,
} from "../engines/citadelGuidedTour";
import {
  AtelierSoftboxPMREM,
  ClinicalDaylightPMREM,
  StudioStageRuntime,
  createAirlockGateShockwaveMaterial,
  createArchitecturalConcretePbr,
  createBrushedMetalPbr,
  createCurtainWallMullionPbr,
  createItalianTravertinePbr,
  createLivingCitadelActors,
  createOpticalBreadboardPbr,
  createRotundaSkylightMaterial,
  createSectionCutawayMaterial,
  createSvidTokenStreamMaterial,
  createVolumetricFieldMaterial,
  dampValue,
  projectWorldToViewport,
  updateSectionCutawayUniforms,
  updateVolumetricFieldUniforms,
  type RenderTier,
} from "../graphics";
import type { TranslationPack } from "../i18n/translations";

export interface CitadelColonnadeCutaway {
  readonly showWestWing: boolean;
  readonly showNorthWing: boolean;
  readonly showEastWing: boolean;
  readonly showVaultDrum: boolean;
}

/**
 * Wave 22 Directional 360° Rotunda Colonnade Cutaway:
 * Peels away near-side curved travertine colonnade wings and the rear vault drum
 * whenever the camera orbits behind, beside, or directly overhead the Citadel Rotunda,
 * while preserving far-side architecture as depth framing.
 */
export function computeCitadelColonnadeCutaway(
  camX: number,
  camY: number,
  camZ: number,
): CitadelColonnadeCutaway {
  const notTopDown = camY < 16.5;
  return {
    showWestWing: notTopDown && camZ > -10.0 && !(camX < -4.5 && camZ < 3.5),
    showNorthWing: notTopDown && camZ > -5.5,
    showEastWing: notTopDown && camZ > -10.0 && !(camX > 4.5 && camZ < 3.5),
    showVaultDrum: camZ > -4.2,
  };
}

export interface CitadelStage3DProps {
  breachActive: boolean;
  simulation: BreachSimulationResponse;
  cameraPreset: CameraPreset;
  cameraResetNonce: number;
  lightingMode: LightingAtmosphere;
  cutawayEnabled: boolean;
  selectedNodeId: string;
  svidTtlMinutes: number;
  docsOpen?: boolean;
  tourToggleNonce?: number;
  soundToggleNonce?: number;
  onCameraPresetChange: (preset: CameraPreset) => void;
  onNodeClick: (node: IdentityNode) => void;
  onToggleCutaway: () => void;
  t: TranslationPack;
}

interface NodeLayout {
  readonly index: number;
  readonly node: IdentityNode;
  readonly x: number;
  readonly baseY: number;
  readonly z: number;
  readonly angle: number;
  readonly height: number;
  readonly scaleXZ: number;
}

interface ArcDescriptor {
  readonly fromIdx: number;
  readonly toIdx: number;
  readonly start: THREE.Vector3;
  readonly mid: THREE.Vector3;
  readonly end: THREE.Vector3;
  readonly edgeKey: string;
  readonly isL4Bridge: boolean;
}

const CAMERA_PRESETS: Readonly<
  Record<CameraPreset, { pos: readonly [number, number, number]; target: readonly [number, number, number] }>
> = {
  graph: { pos: [0, 10.2, 20.8], target: [0, 1.1, 1.8] },
  "breach-ring": { pos: [5.2, 4.8, 14.2], target: [0.6, 1.35, 7.6] },
  "crown-vault": { pos: [0.6, 4.1, 6.0], target: [0, 1.55, 0] },
  "top-down": { pos: [0, 20.8, 4.1], target: [0, 0.4, 0] },
};

const RING_RADII: Readonly<Record<number, number>> = {
  0: 9.25,
  1: 6.85,
  2: 4.55,
  3: 2.38,
  4: 0.94,
};

const RING_FLOOR_Y: Readonly<Record<number, number>> = {
  0: 0.0,
  1: 0.24,
  2: 0.52,
  3: 0.84,
  4: 1.18,
};

function computeNodeLayouts(): {
  layouts: NodeLayout[];
  byId: Map<string, NodeLayout>;
} {
  const byRing = new Map<number, IdentityNode[]>();
  for (const node of ENTERPRISE_NODES) {
    const arr = byRing.get(node.ring);
    if (arr) arr.push(node);
    else byRing.set(node.ring, [node]);
  }

  const layouts: NodeLayout[] = [];
  const byId = new Map<string, NodeLayout>();

  ENTERPRISE_NODES.forEach((node, index) => {
    const ringList = byRing.get(node.ring) ?? [node];
    const slot = ringList.indexOf(node);
    const radius = RING_RADII[node.ring] ?? 4.5;
    const baseY = RING_FLOOR_Y[node.ring] ?? 0;
    const phase =
      node.ring === 0
        ? -Math.PI * 0.16
        : node.ring === 1
          ? Math.PI * 0.24
          : node.ring === 2
            ? Math.PI * 0.08
            : node.ring === 3
              ? Math.PI * 0.125
              : Math.PI / 6;
    const angle = phase + (slot / ringList.length) * Math.PI * 2;
    const height =
      node.tier === "citadel-hsm"
        ? 1.92
        : node.tier === "crown-vault"
          ? 1.38
          : node.tier === "gateway"
            ? 1.18
            : node.tier === "microservice"
              ? 1.02
              : 0.86;
    const scaleXZ =
      node.tier === "gateway"
        ? 1.12
        : node.tier === "citadel-hsm"
          ? 0.92
          : node.tier === "crown-vault"
            ? 0.96
            : 0.98;

    const entry: NodeLayout = {
      index,
      node,
      x: Math.cos(angle) * radius,
      baseY,
      z: Math.sin(angle) * radius,
      angle,
      height,
      scaleXZ,
    };
    layouts.push(entry);
    byId.set(node.id, entry);
  });

  return { layouts, byId };
}

/**
 * Rule 2: World-space box-UV normalizer so ExtrudeGeometry / beveled faces
 * share uniform texel density across top caps AND vertical sides (zero zebra striping).
 */
function normalizeBoxUvs(geometry: THREE.BufferGeometry, tileSize = 1.4): THREE.BufferGeometry {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry;
  nonIndexed.computeVertexNormals();
  const pos = nonIndexed.getAttribute("position");
  const norm = nonIndexed.getAttribute("normal");
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      u = x / tileSize;
      v = z / tileSize;
    } else if (nx >= ny && nx >= nz) {
      u = z / tileSize;
      v = y / tileSize;
    } else {
      u = x / tileSize;
      v = y / tileSize;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  nonIndexed.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return nonIndexed;
}

/**
 * Builds a sculpted chamfered architectural glass-titanium monolith prism (unit height 1.0,
 * anchored cleanly at y=0..1 so scaling Y seats it flush onto its brass pedestal collar).
 */
function createBeveledMonolithGeometry(): THREE.BufferGeometry {
  const r = 0.38;
  const chamfer = 0.11;
  const shape = new THREE.Shape();
  shape.moveTo(-r + chamfer, -r);
  shape.lineTo(r - chamfer, -r);
  shape.lineTo(r, -r + chamfer);
  shape.lineTo(r, r - chamfer);
  shape.lineTo(r - chamfer, r);
  shape.lineTo(-r + chamfer, r);
  shape.lineTo(-r, r - chamfer);
  shape.lineTo(-r, -r + chamfer);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.92,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 2,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    curveSegments: 4,
  });
  extrude.rotateX(-Math.PI / 2);
  extrude.translate(0, 0.04, 0);
  const normalized = normalizeBoxUvs(extrude, 0.95);
  extrude.dispose();
  return normalized;
}

/**
 * Builds a sculpted armored containment bulkhead blast plate (unit height 1.0)
 * that rises vertically out of the concentric floor trenches when Zero-Trust engages.
 */
function createBulkheadPlateGeometry(): THREE.BufferGeometry {
  const w = 0.88;
  const d = 0.14;
  const shape = new THREE.Shape();
  shape.moveTo(-w * 0.5, -d * 0.5);
  shape.lineTo(w * 0.5, -d * 0.5);
  shape.lineTo(w * 0.44, d * 0.5);
  shape.lineTo(-w * 0.44, d * 0.5);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.92,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.03,
    bevelThickness: 0.04,
  });
  extrude.rotateX(-Math.PI / 2);
  extrude.translate(0, 0.04, 0);
  const normalized = normalizeBoxUvs(extrude, 1.1);
  extrude.dispose();
  return normalized;
}

function tierColorHex(node: IdentityNode, isCompromised: boolean, isSelected: boolean): number {
  if (isCompromised) return 0xdc2626;
  if (isSelected) return 0xd4a853;
  if (node.tier === "citadel-hsm") return 0x047857;
  if (node.tier === "crown-vault") return 0x1e3a8a;
  if (node.tier === "microservice") return 0x0d9488;
  if (node.tier === "gateway") return 0x24468c;
  return 0x475569;
}

interface StageSyncState {
  breachActive: boolean;
  simulation: BreachSimulationResponse;
  cameraPreset: CameraPreset;
  lightingMode: LightingAtmosphere;
  cutawayEnabled: boolean;
  selectedNodeId: string;
  svidTtlMinutes: number;
  t: TranslationPack;
}

interface StageController {
  syncStateToScene: (next: StageSyncState) => void;
  triggerCameraLerp: (preset: CameraPreset) => void;
  zoomBy: (factor: number) => void;
  selectActivityPhase: (phase: CitadelActivityPhase) => void;
  setAutoCycle: (enabled: boolean) => void;
  toggleTour: () => boolean;
  goToTourStop: (stopIndex: number) => void;
  cancelTour: () => void;
  toggleSound: () => boolean;
  setAudioExternalPaused: (paused: boolean) => void;
}

export default function CitadelStage3D({
  breachActive,
  simulation,
  cameraPreset,
  cameraResetNonce,
  lightingMode,
  cutawayEnabled,
  selectedNodeId,
  svidTtlMinutes,
  docsOpen = false,
  tourToggleNonce = 0,
  soundToggleNonce = 0,
  onCameraPresetChange,
  onNodeClick,
  onToggleCutaway,
  t,
}: CitadelStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const calloutRef = useRef<HTMLDivElement | null>(null);
  const calloutTitleRef = useRef<HTMLDivElement | null>(null);
  const calloutSubtitleRef = useRef<HTMLDivElement | null>(null);
  const calloutBadgeRef = useRef<HTMLSpanElement | null>(null);
  const controllerRef = useRef<StageController | null>(null);
  const onNodeClickRef = useRef(onNodeClick);
  onNodeClickRef.current = onNodeClick;

  const initialStateRef = useRef<StageSyncState>({
    breachActive,
    simulation,
    cameraPreset,
    lightingMode,
    cutawayEnabled,
    selectedNodeId,
    svidTtlMinutes,
    t,
  });

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [activityPhase, setActivityPhase] = useState<CitadelActivityPhase>("svid-issue");
  const [autoCycle, setAutoCycle] = useState<boolean>(true);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourStopIndex, setTourStopIndex] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);

  // Mount persistent WebGL2 Citadel Rotunda stage ONCE (zero canvas unmounts on state change!)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const { layouts, byId } = computeNodeLayouts();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#ece8df");
    scene.fog = new THREE.FogExp2("#ece8df", 0.0115);

    const initW = container.clientWidth || 980;
    const initH = container.clientHeight || 680;
    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.15, 140);
    const startPreset = CAMERA_PRESETS[initialStateRef.current.cameraPreset];
    camera.position.set(...startPreset.pos);

    let runtime: StudioStageRuntime;
    try {
      runtime = new StudioStageRuntime({
        container,
        scene,
        camera,
        hasRaycast: true,
        swiftshaderMinFrameIntervalMs: 140,
        swiftshaderMaxDpr: 1.0,
        onHudTelemetry: (fps: number, cpuMs: number, tier: RenderTier) => {
          if (fpsPillRef.current) {
            const tag = tier === "high-gpu" ? "GPU" : "SW";
            fpsPillRef.current.textContent = `${fps} FPS · ${cpuMs.toFixed(1)}ms | ${tag}`;
          }
        },
      });
    } catch {
      setWebglUnavailable(true);
      return undefined;
    }
    setWebglUnavailable(false);

    const { renderer, registry, scratch } = runtime;

    // Pre-baked PMREM IBL rigs (switched via dirty-check ONLY — Rule 10)
    const daylightPmrem = registry.track(new ClinicalDaylightPMREM(renderer));
    const duskPmrem = registry.track(new AtelierSoftboxPMREM(renderer));
    let appliedLightingMode: LightingAtmosphere | null = null;

    // OrbitControls — Rule 12: enableZoom = false so bare wheel ALWAYS scrolls page natively!
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.085;
    controls.rotateSpeed = 0.85;
    controls.enableZoom = false;
    controls.enablePan = true;
    controls.screenSpacePanning = false;
    controls.panSpeed = 0.85;
    controls.minDistance = 5.2;
    controls.maxDistance = 30.0;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = 0.08;
    controls.target.set(...startPreset.target);
    controls.update();
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.userSelect = "none";
    renderer.domElement.style.cursor = "grab";

    let lerpActive = false;
    let activePreset: CameraPreset = initialStateRef.current.cameraPreset;
    const desiredCamPos = new THREE.Vector3(...startPreset.pos);
    const desiredTarget = new THREE.Vector3(...startPreset.target);

    let cancelActiveTour = () => {};

    const onControlStart = () => {
      lerpActive = false;
      cancelActiveTour();
    };
    controls.addEventListener("start", onControlStart);

    // Rule 12: Modifier-gated zoom ONLY (Ctrl / Meta / Alt + Wheel). Bare wheel passes through!
    const zoomBy = (factor: number) => {
      lerpActive = false;
      cancelActiveTour();
      scratch.vec3A.copy(camera.position).sub(controls.target);
      const currentDist = scratch.vec3A.length();
      const nextDist = Math.max(5.2, Math.min(30.0, currentDist * factor));
      scratch.vec3A.setLength(nextDist);
      camera.position.copy(controls.target).add(scratch.vec3A);
      controls.update();
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        e.preventDefault();
        zoomBy(e.deltaY > 0 ? 1.09 : 0.91);
      }
    };
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    // Lighting Rig — ZERO PointLights; shadow map strictly <= 1024 on GPU and 512 BasicShadowMap on SW
    const hemiLight = new THREE.HemisphereLight(0xf6f9ff, 0xcabfa9, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 2.15);
    keyLight.position.set(13, 21, 14);
    keyLight.castShadow = true;
    const shadowRes = Math.min(1024, runtime.tierProfile.shadowMapSize);
    keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 52;
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ec5e8, 0.72);
    rimLight.position.set(-15, 11, -12);
    scene.add(rimLight);

    // -------------------------------------------------------------------------
    // Procedural PBR Material Foundry (6 distinct stacks -> 20+ live PBR textures!)
    // Rule 2: normalStrength <= 0.55, normalScale <= 0.24, zero clearcoat on SW
    // -------------------------------------------------------------------------
    const travertineStack = createItalianTravertinePbr({
      size: 256,
      seed: 1101,
      repeatX: 4,
      repeatY: 4,
      normalStrength: 0.45,
      registry,
    });
    const concreteStack = createArchitecturalConcretePbr({
      size: 256,
      seed: 2202,
      repeatX: 5,
      repeatY: 5,
      normalStrength: 0.4,
      registry,
    });
    const brassStack = createBrushedMetalPbr({
      preset: "champagne-gold",
      size: 256,
      seed: 3303,
      repeatX: 3,
      repeatY: 1,
      normalStrength: 0.35,
      registry,
    });
    const titaniumStack = createBrushedMetalPbr({
      preset: "brushed-titanium",
      size: 256,
      seed: 4404,
      repeatX: 1,
      repeatY: 2,
      normalStrength: 0.42,
      registry,
    });
    const curtainStack = createCurtainWallMullionPbr({
      size: 256,
      seed: 5505,
      repeatX: 2,
      repeatY: 2,
      normalStrength: 0.36,
      registry,
    });
    const opticalStack = createOpticalBreadboardPbr({
      size: 256,
      seed: 6606,
      repeatX: 3,
      repeatY: 3,
      normalStrength: 0.4,
      registry,
    });

    const travertineMat = new THREE.MeshStandardMaterial({
      color: 0xf4efe5,
      map: travertineStack.map,
      normalMap: travertineStack.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: travertineStack.roughnessMap,
      roughness: 0.72,
      metalness: 0.04,
    });

    const alabasterMat = new THREE.MeshStandardMaterial({
      color: 0xe9e4da,
      map: concreteStack.map,
      normalMap: concreteStack.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: concreteStack.roughnessMap,
      roughness: 0.78,
      metalness: 0.05,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4b26f,
      map: brassStack.map,
      normalMap: brassStack.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: brassStack.roughnessMap,
      metalnessMap: brassStack.metalnessMap,
      roughness: 0.3,
      metalness: 0.88,
    });

    const monolithMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: titaniumStack.map,
      normalMap: titaniumStack.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: titaniumStack.roughnessMap,
      metalnessMap: titaniumStack.metalnessMap,
      roughness: 0.28,
      metalness: 0.58,
    });

    const prismMat = new THREE.MeshStandardMaterial({
      color: 0x165e78,
      map: curtainStack.map,
      normalMap: curtainStack.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: curtainStack.roughnessMap,
      emissive: new THREE.Color("#0d9488"),
      emissiveIntensity: 0.28,
      roughness: 0.22,
      metalness: 0.45,
      transparent: true,
      opacity: 0.86,
    });

    const opticalPlateMat = new THREE.MeshStandardMaterial({
      color: 0x3b4858,
      map: opticalStack.map,
      normalMap: opticalStack.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: opticalStack.roughnessMap,
      metalnessMap: opticalStack.metalnessMap,
      roughness: 0.36,
      metalness: 0.72,
    });

    const bulkheadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: titaniumStack.map,
      normalMap: titaniumStack.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: titaniumStack.roughnessMap,
      metalnessMap: titaniumStack.metalnessMap,
      roughness: 0.26,
      metalness: 0.56,
    });

    // -------------------------------------------------------------------------
    // Shader #5: RotundaSkylightDomeGLSL — Daylight Swiss Gallery Cyclorama
    // -------------------------------------------------------------------------
    const skylightMat = createRotundaSkylightMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(56, 36, 20), skylightMat);
    scene.add(skyDome);

    // -------------------------------------------------------------------------
    // Architectural Hero Base: Circular Honed-Travertine Bank-Citadel Rotunda
    // 4 stepped concentric brass-inlaid floor tiers + outer gallery floor
    // -------------------------------------------------------------------------
    const outerGalleryFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(24, 24, 0.24, 72),
      alabasterMat,
    );
    outerGalleryFloor.position.y = -0.34;
    outerGalleryFloor.receiveShadow = true;
    scene.add(outerGalleryFloor);

    const rotundaTiers: Array<{ rTop: number; rBot: number; h: number; y: number; brassR: number }> = [
      { rTop: 10.6, rBot: 10.95, h: 0.22, y: -0.11, brassR: 10.58 },
      { rTop: 8.12, rBot: 8.32, h: 0.24, y: 0.12, brassR: 8.1 },
      { rTop: 5.74, rBot: 5.92, h: 0.28, y: 0.38, brassR: 5.72 },
      { rTop: 3.38, rBot: 3.54, h: 0.32, y: 0.68, brassR: 3.36 },
      { rTop: 1.62, rBot: 1.76, h: 0.34, y: 1.01, brassR: 1.6 },
    ];

    for (let i = 0; i < rotundaTiers.length; i += 1) {
      const tier = rotundaTiers[i];
      const slabGeo = new THREE.CylinderGeometry(tier.rTop, tier.rBot, tier.h, 80, 1);
      const slab = new THREE.Mesh(slabGeo, i === 4 ? opticalPlateMat : travertineMat);
      slab.position.y = tier.y;
      slab.receiveShadow = true;
      slab.castShadow = i >= 2;
      scene.add(slab);

      // Flush machined brushed-brass inlay bezel ring along each step perimeter
      const inlayGeo = new THREE.TorusGeometry(tier.brassR, 0.042, 8, 72);
      const inlay = new THREE.Mesh(inlayGeo, brassMat);
      inlay.rotation.x = Math.PI / 2;
      inlay.position.y = tier.y + tier.h * 0.5 + 0.015;
      scene.add(inlay);
    }

    // Concentric engraved compass track rings at the exact node orbit radii
    const trackRadii = [9.25, 6.85, 4.55, 2.38];
    for (let i = 0; i < trackRadii.length; i += 1) {
      const track = new THREE.Mesh(new THREE.TorusGeometry(trackRadii[i], 0.024, 8, 64), brassMat);
      track.rotation.x = Math.PI / 2;
      track.position.y = (RING_FLOOR_Y[i] ?? 0) + 0.018;
      scene.add(track);
    }

    // Rear Architectural Rotunda Colonnade Arc split into 3 directional cutaway wings (West / North / East)
    const colGeo = new THREE.CylinderGeometry(0.32, 0.38, 6.4, 16);
    const colRadius = 12.6;
    const wingSpecs: ReadonlyArray<{
      name: string;
      startAngle: number;
      endAngle: number;
      colCount: number;
    }> = [
      { name: "colonnade-west-wing", startAngle: -Math.PI * 0.92, endAngle: -Math.PI * 0.66, colCount: 5 },
      { name: "colonnade-north-wing", startAngle: -Math.PI * 0.62, endAngle: -Math.PI * 0.38, colCount: 5 },
      { name: "colonnade-east-wing", startAngle: -Math.PI * 0.34, endAngle: -Math.PI * 0.08, colCount: 5 },
    ];

    const colonnadeWings = wingSpecs.map((spec) => {
      const wingGroup = new THREE.Group();
      wingGroup.name = spec.name;

      const wingInst = new THREE.InstancedMesh(colGeo, travertineMat, spec.colCount);
      wingInst.castShadow = true;
      wingInst.receiveShadow = true;
      for (let i = 0; i < spec.colCount; i += 1) {
        const tNorm = spec.colCount > 1 ? i / (spec.colCount - 1) : 0.5;
        const a = spec.startAngle + tNorm * (spec.endAngle - spec.startAngle);
        scratch.vec3A.set(Math.cos(a) * colRadius, 3.0, Math.sin(a) * colRadius);
        scratch.quatA.identity();
        scratch.vec3B.set(1, 1, 1);
        scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3B);
        wingInst.setMatrixAt(i, scratch.mat4A);
      }
      wingInst.instanceMatrix.needsUpdate = true;
      wingGroup.add(wingInst);

      const arcSpan = spec.endAngle - spec.startAngle + 0.05;
      const arcStart = spec.startAngle - 0.025;
      // RotateX(+PI/2) maps torus angle theta -> world (R cos(theta), 0, R sin(theta))
      const segArchGeo = new THREE.TorusGeometry(colRadius, 0.42, 12, 22, arcSpan);
      const segArch = new THREE.Mesh(segArchGeo, travertineMat);
      segArch.rotation.x = Math.PI / 2;
      segArch.rotation.z = arcStart;
      segArch.position.y = 6.32;
      segArch.receiveShadow = true;
      wingGroup.add(segArch);

      const segTrimGeo = new THREE.TorusGeometry(colRadius - 0.34, 0.075, 10, 22, arcSpan);
      const segTrim = new THREE.Mesh(segTrimGeo, brassMat);
      segTrim.rotation.x = Math.PI / 2;
      segTrim.rotation.z = arcStart;
      segTrim.position.y = 5.95;
      wingGroup.add(segTrim);

      scene.add(wingGroup);
      return wingGroup;
    });
    const [westColonnadeGroup, northColonnadeGroup, eastColonnadeGroup] = colonnadeWings;

    // -------------------------------------------------------------------------
    // Batched InstancedMesh #1: ALL 27 Beveled Glass-Titanium Identity Monoliths
    // (1 draw call for all 27 towers — cures old 16 FPS stall!)
    // -------------------------------------------------------------------------
    const monolithGeo = createBeveledMonolithGeometry();
    const monolithInst = new THREE.InstancedMesh(monolithGeo, monolithMat, layouts.length);
    monolithInst.castShadow = true;
    monolithInst.receiveShadow = true;
    monolithInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // Batched InstancedMesh #2: 27 Machined Brass Pedestal Collars & Status Crowns
    const crownGeo = new THREE.CylinderGeometry(0.46, 0.52, 0.12, 16);
    const crownInst = new THREE.InstancedMesh(crownGeo, brassMat, layouts.length);
    crownInst.receiveShadow = true;

    const beaconGeo = new THREE.OctahedronGeometry(0.16, 1);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.16,
      metalness: 0.35,
      emissive: new THREE.Color("#0f2b36"),
      emissiveIntensity: 0.35,
    });
    const beaconInst = new THREE.InstancedMesh(beaconGeo, beaconMat, layouts.length);
    beaconInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (const item of layouts) {
      scratch.vec3A.set(item.x, item.baseY, item.z);
      scratch.quatA.setFromAxisAngle(scratch.vec3D.set(0, 1, 0), -item.angle);
      scratch.vec3B.set(item.scaleXZ, item.height, item.scaleXZ);
      scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3B);
      monolithInst.setMatrixAt(item.index, scratch.mat4A);

      // Flush brass mounting flange grounding each monolith cleanly on its travertine slab (Rule 4)
      scratch.vec3A.set(item.x, item.baseY + 0.06, item.z);
      scratch.vec3B.set(item.scaleXZ * 1.06, 1, item.scaleXZ * 1.06);
      scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3B);
      crownInst.setMatrixAt(item.index, scratch.mat4A);

      scratch.vec3A.set(item.x, item.baseY + item.height + 0.24, item.z);
      scratch.vec3B.set(1, 1, 1);
      scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3B);
      beaconInst.setMatrixAt(item.index, scratch.mat4A);
    }
    monolithInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    beaconInst.instanceMatrix.needsUpdate = true;
    scene.add(monolithInst);
    scene.add(crownInst);
    scene.add(beaconInst);

    // -------------------------------------------------------------------------
    // Batched InstancedMesh #3: 16 Cutaway Lateral-Movement Containment Bulkheads
    // Slamming upward out of concentric floor trenches when Zero-Trust intercepts!
    // -------------------------------------------------------------------------
    const bulkheadCount = 16;
    const bulkheadGeo = createBulkheadPlateGeometry();
    const bulkheadInst = new THREE.InstancedMesh(bulkheadGeo, bulkheadMat, bulkheadCount);
    bulkheadInst.castShadow = true;
    bulkheadInst.receiveShadow = true;
    bulkheadInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const bulkheadAngles: number[] = [];
    const bulkheadRadii: number[] = [];
    const bulkheadBaseY: number[] = [];
    for (let i = 0; i < bulkheadCount; i += 1) {
      const inner = i >= 8;
      const idx = i % 8;
      const a = (idx / 8) * Math.PI * 2 + (inner ? Math.PI / 8 : 0);
      bulkheadAngles.push(a);
      bulkheadRadii.push(inner ? 3.45 : 5.82);
      bulkheadBaseY.push(inner ? 0.56 : 0.26);
    }
    scene.add(bulkheadInst);
    let currentBulkheadDeploy = 1.0;
    let targetBulkheadDeploy = 1.0;

    // -------------------------------------------------------------------------
    // Batched InstancedMesh #4: 8 Sculpted Zanzibar ReBAC Permission Graph Prisms
    // -------------------------------------------------------------------------
    const prismCount = 8;
    const prismGeo = new THREE.OctahedronGeometry(0.32, 0);
    const prismInst = new THREE.InstancedMesh(prismGeo, prismMat, prismCount);
    prismInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(prismInst);

    // -------------------------------------------------------------------------
    // Shader #1: AirlockGateShockwaveGLSL — Sapphire-Emerald Zero-Trust Containment Dome
    // Encloses Crown Vaults & Citadel HSMs, fracturing molten crimson on blocked breaches!
    // -------------------------------------------------------------------------
    const domeShaderMat = createAirlockGateShockwaveMaterial({
      cleanColorHex: "#047857",
      rimColorHex: "#0d9488",
      threatColorHex: "#dc2626",
      opacity: 0.72,
    });
    const citadelDomeGeo = new THREE.SphereGeometry(
      3.56,
      56,
      28,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.48,
    );
    const citadelDome = new THREE.Mesh(citadelDomeGeo, domeShaderMat);
    citadelDome.position.y = 0.84;
    scene.add(citadelDome);

    const outerCurtainMat = createAirlockGateShockwaveMaterial({
      cleanColorHex: "#1e3a8a",
      rimColorHex: "#0d9488",
      threatColorHex: "#dc2626",
      opacity: 0.46,
    });
    const outerCurtainGeo = new THREE.CylinderGeometry(5.86, 5.86, 1.38, 64, 4, true);
    const outerCurtain = new THREE.Mesh(outerCurtainGeo, outerCurtainMat);
    outerCurtain.position.y = 0.96;
    scene.add(outerCurtain);

    // -------------------------------------------------------------------------
    // Shader #2: SectionCutawayGLSL — Architectural Citadel Vault Containment Drum
    // Slices cleanly with brushed-brass section bevel when Cutaway mode is active
    // -------------------------------------------------------------------------
    const cutawayMat = createSectionCutawayMaterial({
      baseColorHex: "#c9beaa",
      pocheColorHex: "#1e293b",
      rimColorHex: "#e6b85c",
      rimWidth: 0.22,
      cutHeight: 1.72,
      cutEnabled: false,
    });
    const vaultDrumGeo = new THREE.CylinderGeometry(
      1.78,
      1.88,
      2.18,
      44,
      2,
      true,
      Math.PI * 0.66,
      Math.PI * 1.18,
    );
    const vaultDrum = new THREE.Mesh(vaultDrumGeo, cutawayMat);
    vaultDrum.position.y = 1.96;
    scene.add(vaultDrum);

    const vaultBrassLip = new THREE.Mesh(
      new THREE.TorusGeometry(1.79, 0.045, 8, 44, Math.PI * 1.18),
      brassMat,
    );
    vaultBrassLip.rotation.x = Math.PI / 2;
    vaultBrassLip.rotation.z = -Math.PI * 0.16;
    vaultBrassLip.position.y = 3.04;
    scene.add(vaultBrassLip);

    // -------------------------------------------------------------------------
    // Shader #3: VolumetricFieldGLSL — SPIFFE Trust Anchor Core Beacon & Policy Sweep
    // -------------------------------------------------------------------------
    const coreBeaconMat = createVolumetricFieldMaterial({
      mode: "fresnel-barrier",
      primaryColorHex: "#047857",
      accentColorHex: "#d4a853",
      opacity: 0.78,
      additive: false,
    });
    const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 1), coreBeaconMat);
    coreCrystal.position.set(0, 3.25, 0);
    scene.add(coreCrystal);

    const floorSweepMat = createVolumetricFieldMaterial({
      mode: "fresnel-barrier",
      primaryColorHex: "#0d9488",
      accentColorHex: "#1e3a8a",
      opacity: 0.34,
      additive: false,
    });
    const floorSweepDisc = new THREE.Mesh(new THREE.RingGeometry(1.68, 8.05, 64, 2), floorSweepMat);
    floorSweepDisc.rotation.x = -Math.PI / 2;
    floorSweepDisc.position.y = 0.56;
    scene.add(floorSweepDisc);

    // Sculpted Dual Gyro-Gimbal SPIFFE SVID Rotation Rings above Citadel HSM core
    const gyroOuter = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.036, 12, 64), brassMat);
    gyroOuter.position.set(0, 3.25, 0);
    scene.add(gyroOuter);

    const gyroInner = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.028, 12, 56), brassMat);
    gyroInner.position.set(0, 3.25, 0);
    scene.add(gyroInner);

    // -------------------------------------------------------------------------
    // Shader #4: SvidTokenStreamGLSL — Rotating Short-Lived SVID Orbital Conduit Ring
    // -------------------------------------------------------------------------
    const svidStreamMat = createSvidTokenStreamMaterial({
      cleanColorHex: "#0d9488",
      accentGoldHex: "#d4a853",
      threatColorHex: "#dc2626",
      opacity: 0.9,
      threatFactor: 0.0,
    });
    const svidOrbitRing = new THREE.Mesh(new THREE.TorusGeometry(4.55, 0.065, 10, 96), svidStreamMat);
    svidOrbitRing.rotation.x = Math.PI / 2;
    svidOrbitRing.position.y = 1.72;
    scene.add(svidOrbitRing);

    const svidInnerRing = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.052, 10, 72), svidStreamMat);
    svidInnerRing.rotation.x = Math.PI / 2;
    svidInnerRing.position.y = 2.24;
    scene.add(svidInnerRing);

    // -------------------------------------------------------------------------
    // Batched LineSegments (1 draw call!) for ALL 42 mTLS & Lateral-Movement Beams
    // -------------------------------------------------------------------------
    const ARC_SUBDIVS = 14;
    const arcs: ArcDescriptor[] = [];
    for (const edge of ENTERPRISE_EDGES) {
      const a = byId.get(edge.from);
      const b = byId.get(edge.to);
      if (!a || !b) continue;
      const start = new THREE.Vector3(a.x, a.baseY + a.height * 0.78, a.z);
      const end = new THREE.Vector3(b.x, b.baseY + b.height * 0.78, b.z);
      const mid = start.clone().lerp(end, 0.5);
      mid.y += 1.08;
      arcs.push({
        fromIdx: a.index,
        toIdx: b.index,
        start,
        mid,
        end,
        edgeKey: `${edge.from}->${edge.to}`,
        isL4Bridge: edge.protocol === "L4-Flat-Bridge",
      });
    }

    const totalLineVerts = arcs.length * ARC_SUBDIVS * 2;
    const linePositions = new Float32Array(totalLineVerts * 3);
    const lineColors = new Float32Array(totalLineVerts * 3);
    const lineGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(linePositions, 3);
    const colAttr = new THREE.BufferAttribute(lineColors, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    lineGeo.setAttribute("position", posAttr);
    lineGeo.setAttribute("color", colAttr);

    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
    });
    const edgeLineSegments = new THREE.LineSegments(lineGeo, lineMat);
    scene.add(edgeLineSegments);

    // -------------------------------------------------------------------------
    // Batched InstancedMesh #5: 56 Luminous Short-Lived SVID & Lateral Threat Packets
    // -------------------------------------------------------------------------
    const packetCount = Math.min(56, arcs.length);
    const packetGeo = new THREE.SphereGeometry(0.105, 10, 8);
    const packetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.15,
      metalness: 0.25,
      emissive: new THREE.Color("#0d9488"),
      emissiveIntensity: 0.45,
    });
    const packetInst = new THREE.InstancedMesh(packetGeo, packetMat, packetCount);
    packetInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(packetInst);

    // -------------------------------------------------------------------------
    // Wave 18 Living World Actors & Interactive 4-Phase Activity Director +
    // Wave 19E Opt-In Procedural Web Audio Foley & 4-Stop Guided Camera Tour
    // -------------------------------------------------------------------------
    let phaseSyncTimer = 0;
    let tourSyncTimer = 0;
    let soundSyncTimer = 0;

    // Strictly muted by default — creates ZERO AudioContext until explicit user click!
    const audioFoley = new CitadelAudioFoley({
      onEnabledChange: (enabled) => {
        window.clearTimeout(soundSyncTimer);
        soundSyncTimer = window.setTimeout(() => {
          setSoundEnabled(enabled);
        }, 0);
      },
    });

    const activityDirector = new CitadelActivityDirector({
      initialPhase: "svid-issue",
      autoCycle: true,
      onPhaseChange: (nextPhase) => {
        audioFoley.playPhaseCue(nextPhase);
        window.clearTimeout(phaseSyncTimer);
        phaseSyncTimer = window.setTimeout(() => {
          setActivityPhase(nextPhase);
        }, 0);
      },
    });

    let lastTourWallMs = performance.now();
    const guidedTour = new CitadelGuidedTour({
      onStopEnter: (stop: CitadelTourStop) => {
        activityDirector.setPhase(stop.phase, false);
        audioFoley.playTourStopCue(stop.index);
        runtime.invalidateShadows();
      },
      onStateChange: (state) => {
        window.clearTimeout(tourSyncTimer);
        tourSyncTimer = window.setTimeout(() => {
          setTourActive(state.active);
          setTourStopIndex(state.stopIndex);
        }, 0);
      },
    });
    cancelActiveTour = () => {
      guidedTour.cancel();
    };

    const livingActors = createLivingCitadelActors();
    scene.add(livingActors.root);

    // Per-arc active state arrays (zero per-frame allocations)
    const arcModes = new Uint8Array(arcs.length); // 0=healthy mTLS, 1=compromised attack, 2=blocked intercept, 3=dim L4 bridge
    const compromisedNodeIds = new Set<string>();
    let liveState: StageSyncState = initialStateRef.current;
    let hasSyncedOnce = false;
    let prevBreachActive = initialStateRef.current.breachActive;
    let prevSvidTtl = initialStateRef.current.svidTtlMinutes;
    let prevArchMode = initialStateRef.current.simulation.activeArchitectureMode;
    let hoveredIndex = -1;
    let selectedIndex = byId.get(liveState.selectedNodeId)?.index ?? 0;

    const evalQuadArc = (arc: ArcDescriptor, t: number, out: THREE.Vector3) => {
      const omt = 1 - t;
      out.set(
        omt * omt * arc.start.x + 2 * omt * t * arc.mid.x + t * t * arc.end.x,
        omt * omt * arc.start.y + 2 * omt * t * arc.mid.y + t * t * arc.end.y,
        omt * omt * arc.start.z + 2 * omt * t * arc.mid.z + t * t * arc.end.z,
      );
    };

    const updateCalloutContent = (idx: number) => {
      const el = calloutRef.current;
      if (!el) return;
      if (idx < 0 || idx >= layouts.length) {
        el.style.opacity = "0";
        return;
      }
      const item = layouts[idx];
      const isEntry = liveState.breachActive && item.node.id === liveState.simulation.compromisedIdentityId;
      const isHit = compromisedNodeIds.has(item.node.id);
      const statusText = isEntry
        ? "ENTRY BREACH"
        : isHit
          ? "COMPROMISED"
          : item.node.isCrownJewel
            ? "CROWN PROTECTED"
            : "SPIFFE VERIFIED";

      if (calloutTitleRef.current) {
        calloutTitleRef.current.textContent = `${item.node.id} · ${item.node.label}`;
      }
      if (calloutSubtitleRef.current) {
        calloutSubtitleRef.current.textContent = `${item.node.spiffeId} | req:${item.node.requiredRelation} | TTL ${liveState.svidTtlMinutes}m`;
      }
      if (calloutBadgeRef.current) {
        calloutBadgeRef.current.textContent = statusText;
        calloutBadgeRef.current.dataset.state = isEntry || isHit ? "threat" : "safe";
      }
    };

    // -------------------------------------------------------------------------
    // syncStateToScene(): Dirty-checked scene update without unmounting canvas!
    // -------------------------------------------------------------------------
    const syncStateToScene = (next: StageSyncState) => {
      liveState = next;
      selectedIndex = byId.get(next.selectedNodeId)?.index ?? -1;

      const isFlatVpn = next.simulation.activeArchitectureMode === "flat-vpn";
      const isZeroTrust = next.simulation.activeArchitectureMode === "zero-trust-spiffe-rebac";

      // 1. Dirty-checked PMREM & Lighting Atmosphere switch (Rule 10)
      if (appliedLightingMode !== next.lightingMode) {
        appliedLightingMode = next.lightingMode;
        const isDusk = next.lightingMode === "audit-dusk";
        if (isDusk) {
          duskPmrem.applyToScene(scene, 0.92);
          (scene.background as THREE.Color).set("#1e293b");
          (scene.fog as THREE.FogExp2).color.set("#1e293b");
          (scene.fog as THREE.FogExp2).density = 0.014;
          keyLight.color.set("#ffd9a8");
          keyLight.intensity = 1.65;
          keyLight.position.set(-14, 15, 12);
          hemiLight.color.set("#7da2d6");
          hemiLight.groundColor.set("#263042");
          hemiLight.intensity = 0.72;
          rimLight.color.set("#38bdf8");
          rimLight.intensity = 0.92;
          renderer.toneMappingExposure = 1.02;
          (skylightMat.uniforms.uZenithColor.value as THREE.Color).set("#0f172a");
          (skylightMat.uniforms.uHorizonColor.value as THREE.Color).set("#24344d");
          (skylightMat.uniforms.uGroundColor.value as THREE.Color).set("#141d2e");
          skylightMat.uniforms.uDuskFactor.value = 1.0;
        } else {
          daylightPmrem.applyToScene(scene, 0.94);
          (scene.background as THREE.Color).set("#ece8df");
          (scene.fog as THREE.FogExp2).color.set("#ece8df");
          (scene.fog as THREE.FogExp2).density = 0.011;
          keyLight.color.set("#fffaf0");
          keyLight.intensity = 2.15;
          keyLight.position.set(13, 21, 14);
          hemiLight.color.set("#f6f9ff");
          hemiLight.groundColor.set("#cabfa9");
          hemiLight.intensity = 1.05;
          rimLight.color.set("#9ec5e8");
          rimLight.intensity = 0.72;
          renderer.toneMappingExposure = 1.06;
          (skylightMat.uniforms.uZenithColor.value as THREE.Color).set("#d6e3f0");
          (skylightMat.uniforms.uHorizonColor.value as THREE.Color).set("#f2ede3");
          (skylightMat.uniforms.uGroundColor.value as THREE.Color).set("#dcd4c4");
          skylightMat.uniforms.uDuskFactor.value = 0.0;
        }
        runtime.invalidateShadows();
      }

      // 2. Compromised & Blocked edge sets
      compromisedNodeIds.clear();
      const attackEdges = new Set<string>();
      const blockedEdges = new Set<string>();
      if (next.breachActive) {
        compromisedNodeIds.add(next.simulation.compromisedIdentityId);
        for (const asset of next.simulation.activeMetrics.compromisedNodes) {
          compromisedNodeIds.add(asset.nodeId);
          for (let i = 0; i < asset.attackPath.length - 1; i += 1) {
            attackEdges.add(`${asset.attackPath[i]}->${asset.attackPath[i + 1]}`);
          }
        }
        for (const b of next.simulation.activeMetrics.blockedEdges) {
          blockedEdges.add(`${b.from}->${b.to}`);
        }
      }

      // 3. Monolith & Beacon colors via InstancedMesh.setColorAt (zero rebuild)
      for (const item of layouts) {
        const isHit = compromisedNodeIds.has(item.node.id);
        const isSel = item.node.id === next.selectedNodeId;
        scratch.colorA.setHex(tierColorHex(item.node, isHit, isSel));
        monolithInst.setColorAt(item.index, scratch.colorA);

        scratch.colorB.setHex(
          isHit ? 0xef4444 : isSel ? 0xf59e0b : item.node.isCrownJewel ? 0x059669 : 0x0d9488,
        );
        beaconInst.setColorAt(item.index, scratch.colorB);
      }
      if (monolithInst.instanceColor) monolithInst.instanceColor.needsUpdate = true;
      if (beaconInst.instanceColor) beaconInst.instanceColor.needsUpdate = true;

      // 4. Bulkhead deployment target & machined Swiss titanium/emerald/crimson colors
      targetBulkheadDeploy = isFlatVpn ? 0.06 : next.breachActive ? 1.0 : 0.42;
      const entryLayout = byId.get(next.simulation.compromisedIdentityId) ?? layouts[0];
      for (let i = 0; i < bulkheadCount; i += 1) {
        const angleDiff = Math.abs(Math.atan2(
          Math.sin(bulkheadAngles[i] - entryLayout.angle),
          Math.cos(bulkheadAngles[i] - entryLayout.angle),
        ));
        const nearThreat = next.breachActive && !isFlatVpn && angleDiff < 0.95;
        scratch.colorA.setHex(
          isFlatVpn ? 0xef4444 : nearThreat ? 0xe03e3e : isZeroTrust ? 0x3b9b8f : 0xd99b38,
        );
        bulkheadInst.setColorAt(i, scratch.colorA);
      }
      if (bulkheadInst.instanceColor) bulkheadInst.instanceColor.needsUpdate = true;

      // 5. AirlockGateShockwaveGLSL + SectionCutawayGLSL + SvidTokenStreamGLSL uniforms
      const impactAzimuthUv = ((entryLayout.angle / (Math.PI * 2)) % 1 + 1) % 1;
      const hasBlocked = next.breachActive && next.simulation.activeMetrics.blockedEdges.length > 0;
      (domeShaderMat.uniforms.uImpactUv.value as THREE.Vector2).set(impactAzimuthUv, 0.32);
      domeShaderMat.uniforms.uBlocked.value = hasBlocked ? 1.0 : 0.0;
      domeShaderMat.uniforms.uDomeActive.value = isFlatVpn ? 0.08 : 1.0;

      (outerCurtainMat.uniforms.uImpactUv.value as THREE.Vector2).set(impactAzimuthUv, 0.45);
      outerCurtainMat.uniforms.uBlocked.value = hasBlocked ? 1.0 : 0.0;
      outerCurtainMat.uniforms.uDomeActive.value = isFlatVpn ? 0.05 : 1.0;

      updateSectionCutawayUniforms(cutawayMat, 1.72, next.cutawayEnabled);
      vaultBrassLip.visible = !next.cutawayEnabled;
      svidStreamMat.uniforms.uThreatFactor.value =
        next.breachActive && isFlatVpn ? 0.95 : next.breachActive ? 0.35 : 0.0;
      svidStreamMat.uniforms.uPulseSpeed.value =
        next.svidTtlMinutes <= 15 ? 1.35 : next.svidTtlMinutes <= 60 ? 0.85 : 0.32;

      const crownCompromised = next.breachActive && next.simulation.activeMetrics.reachableCrownJewels >= 5;
      (coreBeaconMat.uniforms.uPrimaryColor.value as THREE.Color).set(
        crownCompromised ? "#dc2626" : "#047857",
      );

      // 6. Rebuild LineSegments vertex buffer & colors in place (1 draw call!)
      let vIdx = 0;
      for (let aIdx = 0; aIdx < arcs.length; aIdx += 1) {
        const arc = arcs[aIdx];
        const isBlocked = blockedEdges.has(arc.edgeKey);
        const isAttack = attackEdges.has(arc.edgeKey);
        const mode = isBlocked ? 2 : isAttack ? 1 : arc.isL4Bridge ? 3 : 0;
        arcModes[aIdx] = mode;

        const maxU = isBlocked ? 0.56 : 1.0;
        if (mode === 1) {
          scratch.colorA.setHex(0xdc2626);
          scratch.colorB.setHex(0xf97316);
        } else if (mode === 2) {
          scratch.colorA.setHex(0xdc2626);
          scratch.colorB.setHex(0x059669);
        } else if (mode === 3) {
          scratch.colorA.setHex(isFlatVpn ? 0xdc2626 : 0x94a3b8);
          scratch.colorB.setHex(isFlatVpn ? 0xb91c1c : 0xcbd5e1);
        } else {
          scratch.colorA.setHex(isFlatVpn ? 0x64748b : 0x047857);
          scratch.colorB.setHex(isFlatVpn ? 0x94a3b8 : 0x0d9488);
        }

        for (let s = 0; s < ARC_SUBDIVS; s += 1) {
          const u0 = (s / ARC_SUBDIVS) * maxU;
          const u1 = ((s + 1) / ARC_SUBDIVS) * maxU;
          evalQuadArc(arc, u0, scratch.vec3A);
          evalQuadArc(arc, u1, scratch.vec3B);

          linePositions[vIdx * 3] = scratch.vec3A.x;
          linePositions[vIdx * 3 + 1] = scratch.vec3A.y;
          linePositions[vIdx * 3 + 2] = scratch.vec3A.z;
          const blend0 = s / ARC_SUBDIVS;
          lineColors[vIdx * 3] = scratch.colorA.r + (scratch.colorB.r - scratch.colorA.r) * blend0;
          lineColors[vIdx * 3 + 1] = scratch.colorA.g + (scratch.colorB.g - scratch.colorA.g) * blend0;
          lineColors[vIdx * 3 + 2] = scratch.colorA.b + (scratch.colorB.b - scratch.colorA.b) * blend0;
          vIdx += 1;

          linePositions[vIdx * 3] = scratch.vec3B.x;
          linePositions[vIdx * 3 + 1] = scratch.vec3B.y;
          linePositions[vIdx * 3 + 2] = scratch.vec3B.z;
          const blend1 = (s + 1) / ARC_SUBDIVS;
          lineColors[vIdx * 3] = scratch.colorA.r + (scratch.colorB.r - scratch.colorA.r) * blend1;
          lineColors[vIdx * 3 + 1] = scratch.colorA.g + (scratch.colorB.g - scratch.colorA.g) * blend1;
          lineColors[vIdx * 3 + 2] = scratch.colorA.b + (scratch.colorB.b - scratch.colorA.b) * blend1;
          vIdx += 1;
        }

        if (aIdx < packetCount) {
          scratch.colorA.setHex(
            mode === 1 || mode === 2 ? 0xef4444 : isFlatVpn ? 0x94a3b8 : 0x14b8a6,
          );
          packetInst.setColorAt(aIdx, scratch.colorA);
        }
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      if (packetInst.instanceColor) packetInst.instanceColor.needsUpdate = true;

      // Rule 7: Refresh hover/selected callout dynamically whenever state mutates
      updateCalloutContent(hoveredIndex >= 0 ? hoveredIndex : selectedIndex);
      if (hasSyncedOnce) {
        if (prevSvidTtl !== next.svidTtlMinutes) {
          activityDirector.triggerKeyRotationPulse(2.4);
          audioFoley.playMtlsRotationChime();
        } else if (prevArchMode !== next.simulation.activeArchitectureMode) {
          audioFoley.playMtlsRotationChime();
        }

        if (!prevBreachActive && next.breachActive) {
          activityDirector.setPhase("rogue-trap", true);
          audioFoley.playTurretLaserLockCue();
          window.clearTimeout(phaseSyncTimer);
          phaseSyncTimer = window.setTimeout(() => {
            setActivityPhase("rogue-trap");
            setAutoCycle(false);
          }, 0);
        } else if (prevBreachActive && !next.breachActive) {
          if (activityDirector.getPhase() === "rogue-trap") {
            activityDirector.setPhase("citadel-lock", true);
            window.clearTimeout(phaseSyncTimer);
            phaseSyncTimer = window.setTimeout(() => {
              setActivityPhase("citadel-lock");
              setAutoCycle(false);
            }, 0);
          }
        }
      }
      prevBreachActive = next.breachActive;
      prevSvidTtl = next.svidTtlMinutes;
      prevArchMode = next.simulation.activeArchitectureMode;
      hasSyncedOnce = true;
      runtime.invalidateShadows();
    };

    const triggerCameraLerp = (preset: CameraPreset) => {
      guidedTour.cancel();
      activePreset = preset;
      const cfg = CAMERA_PRESETS[activePreset];
      desiredCamPos.set(...cfg.pos);
      desiredTarget.set(...cfg.target);
      lerpActive = true;
    };

    controllerRef.current = {
      syncStateToScene,
      triggerCameraLerp,
      zoomBy,
      selectActivityPhase: (phase: CitadelActivityPhase) => {
        activityDirector.setPhase(phase, true);
        if (guidedTour.isActive()) {
          const matchingStop = CITADEL_TOUR_STOPS.find((s) => s.phase === phase);
          if (matchingStop) {
            lastTourWallMs = performance.now();
            guidedTour.goToStop(matchingStop.index, camera.position, controls.target);
          }
        }
        if (reducedMotion) {
          const snap = activityDirector.step(0, true);
          livingActors.update(snap, liveState.lightingMode === "audit-dusk");
        }
        runtime.invalidateShadows();
      },
      setAutoCycle: (enabled: boolean) => {
        activityDirector.setAutoCycle(enabled);
      },
      toggleTour: () => {
        lerpActive = false;
        lastTourWallMs = performance.now();
        return guidedTour.toggle(camera.position, controls.target);
      },
      goToTourStop: (stopIndex: number) => {
        lerpActive = false;
        lastTourWallMs = performance.now();
        guidedTour.goToStop(stopIndex, camera.position, controls.target);
      },
      cancelTour: () => {
        guidedTour.cancel();
      },
      toggleSound: () => audioFoley.toggle(),
      setAudioExternalPaused: (paused: boolean) => {
        audioFoley.setExternalPaused(paused);
        if (!paused) {
          lastTourWallMs = performance.now();
        }
      },
    };

    // Raycast Hover, Direct 3D Click-to-Mutate & 2-Finger Pinch-to-Zoom on the 27-monolith Rotunda
    let pointerDownX = 0;
    let pointerDownY = 0;
    const activeTouchPointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist = 0;

    const pickInstanceAtEvent = (e: PointerEvent): number => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return -1;
      scratch.vec2A.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      scratch.raycaster.setFromCamera(scratch.vec2A, camera);
      const hits = scratch.raycaster.intersectObject(monolithInst, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        return hits[0].instanceId;
      }
      return -1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      renderer.domElement.style.cursor = "grabbing";
      if (e.pointerType === "touch") {
        activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouchPointers.size === 2) {
          const pts = Array.from(activeTouchPointers.values());
          lastPinchDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" && activeTouchPointers.has(e.pointerId)) {
        activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouchPointers.size === 2) {
          const pts = Array.from(activeTouchPointers.values());
          const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
          if (lastPinchDist > 10) {
            const factor = Math.max(0.86, Math.min(1.16, lastPinchDist / dist));
            zoomBy(factor);
          }
          lastPinchDist = dist;
          return;
        }
      }
      if (e.buttons !== 0) return;
      const hitIdx = pickInstanceAtEvent(e);
      if (hitIdx !== hoveredIndex) {
        hoveredIndex = hitIdx;
        renderer.domElement.style.cursor = hitIdx >= 0 ? "pointer" : "grab";
        updateCalloutContent(hitIdx >= 0 ? hitIdx : -1);
      }
    };

    const onPointerLeave = () => {
      hoveredIndex = -1;
      renderer.domElement.style.cursor = "grab";
      if (calloutRef.current) {
        calloutRef.current.style.opacity = "0";
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      activeTouchPointers.delete(e.pointerId);
      if (activeTouchPointers.size < 2) {
        lastPinchDist = 0;
      }
      renderer.domElement.style.cursor = hoveredIndex >= 0 ? "pointer" : "grab";
      if (e.button !== 0) return;
      const moveDist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moveDist > 6) return;
      const hitIdx = pickInstanceAtEvent(e);
      if (hitIdx >= 0 && hitIdx < layouts.length) {
        selectedIndex = hitIdx;
        updateCalloutContent(hitIdx);
        onNodeClickRef.current(layouts[hitIdx].node);
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      activeTouchPointers.delete(e.pointerId);
      lastPinchDist = 0;
      renderer.domElement.style.cursor = "grab";
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerCancel);
    renderer.domElement.addEventListener("contextmenu", onContextMenu);

    // Reduced motion support
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = reducedMotionQuery.matches;
    const onMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotion = ev.matches;
    };
    reducedMotionQuery.addEventListener("change", onMotionChange);

    // Initial state sync
    syncStateToScene(initialStateRef.current);
    livingActors.update(
      activityDirector.getSnapshot(),
      initialStateRef.current.lightingMode === "audit-dusk",
    );

    // Zero-allocation per-frame animation loop (Rule 9: ZERO React setState in rAF!)
    const yAxis = new THREE.Vector3(0, 1, 0);
    runtime.start((dt, elapsedSec, pool) => {
      const nowWall = performance.now();
      const tourWallDt = Math.min(0.85, Math.max(0, (nowWall - lastTourWallMs) * 0.001));
      lastTourWallMs = nowWall;

      if (guidedTour.isActive()) {
        lerpActive = false;
        guidedTour.step(tourWallDt, camera.position, controls.target, reducedMotion);
      } else if (lerpActive) {
        const alpha = reducedMotion ? 1 : 1 - Math.exp(-5.8 * dt);
        camera.position.lerp(desiredCamPos, alpha);
        controls.target.lerp(desiredTarget, alpha);
        if (
          camera.position.distanceTo(desiredCamPos) < 0.03 &&
          controls.target.distanceTo(desiredTarget) < 0.03
        ) {
          camera.position.copy(desiredCamPos);
          controls.target.copy(desiredTarget);
          lerpActive = false;
        }
      }

      controls.target.x = Math.max(-10.0, Math.min(10.0, controls.target.x));
      controls.target.y = Math.max(0.2, Math.min(5.5, controls.target.y));
      controls.target.z = Math.max(-10.0, Math.min(10.0, controls.target.z));
      controls.update();

      // Wave 22 Directional 360° Colonnade & Vault Drum Cutaway (zero wall/column occlusion!)
      const cut = computeCitadelColonnadeCutaway(
        camera.position.x,
        camera.position.y,
        camera.position.z,
      );
      westColonnadeGroup.visible = cut.showWestWing;
      northColonnadeGroup.visible = cut.showNorthWing;
      eastColonnadeGroup.visible = cut.showEastWing;
      vaultDrum.visible = cut.showVaultDrum;
      vaultBrassLip.visible = !liveState.cutawayEnabled && cut.showVaultDrum;

      const tAnim = reducedMotion ? 0 : elapsedSec;

      // Update custom GLSL uniforms
      domeShaderMat.uniforms.uTime.value = tAnim;
      domeShaderMat.uniforms.uImpactTime.value = tAnim;
      outerCurtainMat.uniforms.uTime.value = tAnim;
      outerCurtainMat.uniforms.uImpactTime.value = tAnim;
      svidStreamMat.uniforms.uTime.value = tAnim;
      updateVolumetricFieldUniforms(coreBeaconMat, tAnim, {
        pulseRadius: 0.4 + ((tAnim * 0.7) % 1.2),
      });
      updateVolumetricFieldUniforms(floorSweepMat, tAnim, {
        pulseRadius: 1.8 + ((tAnim * 2.1) % 6.2),
      });

      // Animate central SPIFFE Trust Anchor crystal & dual SVID gyro gimbals
      coreCrystal.rotation.y = tAnim * 0.68;
      coreCrystal.position.y = 3.25 + Math.sin(tAnim * 1.9) * 0.09;
      gyroOuter.rotation.x = 0.45 + Math.sin(tAnim * 0.75) * 0.22;
      gyroOuter.rotation.y = tAnim * 0.52;
      gyroInner.rotation.x = -0.62 + Math.cos(tAnim * 0.9) * 0.25;
      gyroInner.rotation.z = -tAnim * 0.7;

      // Smoothly deploy/retract lateral-movement containment bulkheads
      currentBulkheadDeploy = dampValue(currentBulkheadDeploy, targetBulkheadDeploy, 6.2, dt);
      const plateHeight = 0.08 + currentBulkheadDeploy * 1.02;
      for (let i = 0; i < bulkheadCount; i += 1) {
        const a = bulkheadAngles[i];
        const r = bulkheadRadii[i];
        pool.vec3A.set(Math.cos(a) * r, bulkheadBaseY[i], Math.sin(a) * r);
        pool.quatA.setFromAxisAngle(yAxis, -a + Math.PI * 0.5);
        pool.vec3B.set(i >= 8 ? 0.72 : 1.0, plateHeight, 1.0);
        pool.mat4A.compose(pool.vec3A, pool.quatA, pool.vec3B);
        bulkheadInst.setMatrixAt(i, pool.mat4A);
      }
      bulkheadInst.instanceMatrix.needsUpdate = true;

      // Hover & rotate the 8 sculpted Zanzibar ReBAC permission graph prisms
      for (let i = 0; i < prismCount; i += 1) {
        const a = (i / prismCount) * Math.PI * 2 + tAnim * 0.14;
        const r = 3.48;
        const y = 2.08 + Math.sin(tAnim * 2.1 + i * 0.9) * 0.14;
        pool.vec3A.set(Math.cos(a) * r, y, Math.sin(a) * r);
        pool.quatA.setFromAxisAngle(yAxis, tAnim * 0.9 + i);
        pool.vec3B.set(0.85, 1.35, 0.85);
        pool.mat4A.compose(pool.vec3A, pool.quatA, pool.vec3B);
        prismInst.setMatrixAt(i, pool.mat4A);
      }
      prismInst.instanceMatrix.needsUpdate = true;

      // Advance luminous JWT / SPIFFE SVID token packets along all active topology arcs
      for (let i = 0; i < packetCount; i += 1) {
        const arc = arcs[i];
        const mode = arcModes[i];
        const speed = mode === 1 ? 0.62 : mode === 2 ? 0.78 : 0.28;
        const maxU = mode === 2 ? 0.55 : 1.0;
        const u = ((tAnim * speed + (i * 0.173) % 1) % 1) * maxU;
        evalQuadArc(arc, u, pool.vec3A);
        pool.quatA.identity();
        const s = mode === 1 || mode === 2 ? 1.12 : 0.78;
        pool.vec3B.set(s, s, s);
        pool.mat4A.compose(pool.vec3A, pool.quatA, pool.vec3B);
        packetInst.setMatrixAt(i, pool.mat4A);
      }
      packetInst.instanceMatrix.needsUpdate = true;

      // Step Wave 18 Living World Activity Director & update sculpted 3D actors
      const directorSnap = activityDirector.step(dt, reducedMotion);
      livingActors.update(directorSnap, liveState.lightingMode === "audit-dusk");

      // Hover-only single HTML callout pin projection (direct DOM transform — 0 React setState!)
      const calloutEl = calloutRef.current;
      if (calloutEl && hoveredIndex >= 0 && hoveredIndex < layouts.length) {
        const item = layouts[hoveredIndex];
        const vw = container.clientWidth || 960;
        const vh = container.clientHeight || 640;
        const proj = projectWorldToViewport(
          [item.x, item.baseY + item.height + 0.55, item.z],
          camera,
          vw,
          vh,
          pool.vec3C,
        );
        if (proj.visible) {
          const clampedX = Math.max(120, Math.min(vw - 120, proj.x));
          const clampedY = Math.max(46, Math.min(vh - 70, proj.y));
          calloutEl.style.opacity = "1";
          calloutEl.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;
        } else {
          calloutEl.style.opacity = "0";
        }
      }
    });

    return () => {
      controllerRef.current = null;
      window.clearTimeout(phaseSyncTimer);
      window.clearTimeout(tourSyncTimer);
      window.clearTimeout(soundSyncTimer);
      reducedMotionQuery.removeEventListener("change", onMotionChange);
      controls.removeEventListener("start", onControlStart);
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerCancel);
      renderer.domElement.removeEventListener("contextmenu", onContextMenu);
      guidedTour.cancel();
      audioFoley.dispose();
      controls.dispose();
      livingActors.dispose();
      runtime.dispose();
    };
  }, []);

  // Sync reactive state into the persistent 3D Citadel scene without unmounting canvas
  useEffect(() => {
    controllerRef.current?.syncStateToScene({
      breachActive,
      simulation,
      cameraPreset,
      lightingMode,
      cutawayEnabled,
      selectedNodeId,
      svidTtlMinutes,
      t,
    });
  }, [
    breachActive,
    simulation,
    cameraPreset,
    lightingMode,
    cutawayEnabled,
    selectedNodeId,
    svidTtlMinutes,
    t,
  ]);

  useEffect(() => {
    controllerRef.current?.triggerCameraLerp(cameraPreset);
  }, [cameraPreset, cameraResetNonce]);

  // Immediately silence audio foley while docs drawer is open
  useEffect(() => {
    controllerRef.current?.setAudioExternalPaused(docsOpen);
  }, [docsOpen]);

  // Keyboard shortcut bridges (T -> Tour, M -> Sound)
  useEffect(() => {
    if (tourToggleNonce > 0) {
      controllerRef.current?.toggleTour();
    }
  }, [tourToggleNonce]);

  useEffect(() => {
    if (soundToggleNonce > 0) {
      controllerRef.current?.toggleSound();
    }
  }, [soundToggleNonce]);

  const safeCrown =
    simulation.activeMetrics.totalCrownJewels - simulation.activeMetrics.reachableCrownJewels;

  const phaseLabels: Record<CitadelActivityPhase, string> = {
    "svid-issue": t.scene.phaseSvidIssue,
    "mtls-verify": t.scene.phaseMtlsVerify,
    "rogue-trap": t.scene.phaseRogueTrap,
    "citadel-lock": t.scene.phaseCitadelLock,
  };

  const tourStopLabels: readonly string[] = [
    t.scene.tourStop01,
    t.scene.tourStop02,
    t.scene.tourStop03,
    t.scene.tourStop04,
  ];

  const handleSelectPhase = (phase: CitadelActivityPhase) => {
    setActivityPhase(phase);
    setAutoCycle(false);
    controllerRef.current?.selectActivityPhase(phase);
  };

  const handleToggleAutoCycle = () => {
    setAutoCycle((prev) => {
      const next = !prev;
      controllerRef.current?.setAutoCycle(next);
      return next;
    });
  };

  const handleToggleTour = () => {
    const next = controllerRef.current?.toggleTour() ?? false;
    setTourActive(next);
  };

  const handleSelectTourStop = (idx: number) => {
    setTourActive(true);
    setTourStopIndex(idx);
    controllerRef.current?.goToTourStop(idx);
  };

  const handleToggleSound = () => {
    const next = controllerRef.current?.toggleSound() ?? false;
    setSoundEnabled(next);
  };

  return (
    <section className="citadel-stage-card" aria-label="3D Zero-Trust Identity Citadel">
      <div className="citadel-viewport-wrap">
        {webglUnavailable ? (
          <div className="webgl-fallback">
            <div className="fallback-header">
              <strong>{t.scene.webglFallbackTitle}</strong>
              <span>{t.scene.webglFallbackSub}</span>
            </div>
            <svg viewBox="0 0 640 420" className="fallback-svg" role="img" aria-label="Fallback graph">
              <rect x="0" y="0" width="640" height="420" fill="#f3efe6" rx="10" />
              {[180, 134, 92, 52, 24].map((r, i) => (
                <circle
                  key={r}
                  cx="320"
                  cy="210"
                  r={r}
                  fill="none"
                  stroke={i === 3 ? "#047857" : "#b89552"}
                  strokeWidth={i === 3 ? 2 : 1.2}
                />
              ))}
            </svg>
          </div>
        ) : (
          <div
            ref={mountRef}
            className="three-canvas-mount"
            data-testid="citadel-canvas-mount"
          />
        )}

        {/* Top-left subtle architectural telemetry status badge (zero backdrop-filter) */}
        <div className="stage-hud-topleft">
          <span
            className={`status-indicator ${
              breachActive
                ? simulation.activeArchitectureMode === "flat-vpn"
                  ? "status-critical"
                  : "status-contained"
                : "status-verified"
            }`}
          >
            {breachActive ? t.scene.breachActive : t.scene.steadyMtls}
          </span>
          <span className="fps-telemetry-pill" aria-label="Live renderer telemetry">
            <span className="fps-dot" />
            <span ref={fpsPillRef}>60 FPS · 3.2ms | SW</span>
          </span>
        </div>

        {/* Top-right compact Wave 19E Stage Toolbar: 4-Stop Guided Tour + Procedural Audio Foley */}
        <div className="stage-hud-topright" role="toolbar" aria-label="Guided tour and audio">
          <div className="stage-topright-pills">
            <button
              type="button"
              className={`stage-pill-btn stage-tour-pill ${tourActive ? "active" : ""}`}
              data-testid="citadel-tour-btn"
              aria-pressed={tourActive}
              onClick={handleToggleTour}
            >
              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                <polygon points="6.6,5.5 11.2,8 6.6,10.5" fill="currentColor" />
              </svg>
              <span>
                {tourActive ? `${t.scene.tourBtn} ${tourStopIndex + 1}/4` : t.scene.tourBtn}
              </span>
            </button>

            <button
              type="button"
              className={`stage-pill-btn stage-sound-pill ${soundEnabled ? "active" : ""}`}
              data-testid="citadel-sound-btn"
              aria-pressed={soundEnabled}
              onClick={handleToggleSound}
            >
              {soundEnabled ? (
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                  <path
                    d="M2.5 6.2H5.2L8.6 3.5V12.5L5.2 9.8H2.5V6.2Z"
                    fill="currentColor"
                  />
                  <path
                    d="M10.8 5.6C11.7 6.3 12.2 7.1 12.2 8C12.2 8.9 11.7 9.7 10.8 10.4M12.6 3.9C13.9 5 14.5 6.4 14.5 8C14.5 9.6 13.9 11 12.6 12.1"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                  <path
                    d="M2.5 6.2H5.2L8.6 3.5V12.5L5.2 9.8H2.5V6.2Z"
                    fill="currentColor"
                  />
                  <path
                    d="M11 6L14.2 10M14.2 6L11 10"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              <span>{soundEnabled ? t.scene.soundOn : t.scene.soundOff}</span>
            </button>
          </div>

          {tourActive && (
            <div
              className="stage-tour-banner"
              data-testid="citadel-tour-banner"
              aria-live="polite"
            >
              <span className="tour-stop-caption">{tourStopLabels[tourStopIndex]}</span>
              <div className="tour-stop-dots" role="group" aria-label="Guided tour stops">
                {CITADEL_TOUR_STOPS.map((stop) => (
                  <button
                    key={stop.id}
                    type="button"
                    className={`tour-dot-btn ${tourStopIndex === stop.index ? "active" : ""}`}
                    aria-pressed={tourStopIndex === stop.index}
                    title={tourStopLabels[stop.index]}
                    onClick={() => handleSelectTourStop(stop.index)}
                  >
                    {stop.code}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Hover-only single HTML callout pin (direct DOM transform, zero rAF setState) */}
        <div
          ref={calloutRef}
          className="stage-hover-callout"
          aria-live="polite"
          style={{ opacity: 0 }}
        >
          <div className="callout-head">
            <div ref={calloutTitleRef} className="callout-title" />
            <span ref={calloutBadgeRef} className="callout-badge" />
          </div>
          <div ref={calloutSubtitleRef} className="callout-sub mono-text" />
        </div>

        {/* Bottom-left unobtrusive 4-metric telemetry ribbon */}
        <div className="stage-hud-bottomleft" aria-label="Live containment telemetry">
          <div className="hud-kpi-chip">
            <span className="hud-kpi-label">{t.kpis.blastReduction}</span>
            <strong className="hud-kpi-val val-emerald">
              -{simulation.totalAssetReductionPercent.toFixed(1)}%
            </strong>
          </div>
          <div className="hud-kpi-chip">
            <span className="hud-kpi-label">{t.kpis.assetsReachedShort}</span>
            <strong
              className={`hud-kpi-val ${
                simulation.activeMetrics.reachableAssets >= 12 ? "val-crimson" : "val-navy"
              }`}
            >
              {simulation.activeMetrics.reachableAssets}/
              {simulation.activeMetrics.totalInfrastructureAssets}
            </strong>
          </div>
          <div className="hud-kpi-chip">
            <span className="hud-kpi-label">{t.kpis.crownJewelsSafe}</span>
            <strong
              className={`hud-kpi-val ${
                safeCrown === simulation.activeMetrics.totalCrownJewels
                  ? "val-emerald"
                  : safeCrown >= 8
                    ? "val-teal"
                    : "val-crimson"
              }`}
            >
              {safeCrown}/{simulation.activeMetrics.totalCrownJewels}
            </strong>
          </div>
          <div className="hud-kpi-chip">
            <span className="hud-kpi-label">{t.kpis.svidTtl}</span>
            <strong className="hud-kpi-val val-brass">
              {svidTtlMinutes >= 1440
                ? `${Math.round(svidTtlMinutes / 1440)}d`
                : `${svidTtlMinutes}m`}
            </strong>
          </div>
        </div>

        {/* Bottom-right explicit camera zoom + cutaway controls (Rule 12) */}
        <div className="stage-hud-bottomright" role="group" aria-label="Viewport zoom controls">
          <button
            type="button"
            className="stage-tool-btn"
            onClick={() => controllerRef.current?.zoomBy(0.84)}
            title={t.scene.zoomIn}
            aria-label={t.scene.zoomIn}
          >
            +
          </button>
          <button
            type="button"
            className="stage-tool-btn"
            onClick={() => controllerRef.current?.zoomBy(1.18)}
            title={t.scene.zoomOut}
            aria-label={t.scene.zoomOut}
          >
            -
          </button>
          <button
            type="button"
            className={`stage-tool-btn stage-tool-wide ${cutawayEnabled ? "active" : ""}`}
            onClick={onToggleCutaway}
          >
            {t.scene.cutawayBtn}
          </button>
          <button
            type="button"
            className="stage-tool-btn stage-tool-wide"
            onClick={() => onCameraPresetChange("graph")}
          >
            {t.scene.resetView}
          </button>
          <span className="stage-wheel-hint">{t.scene.ctrlWheelHint}</span>
        </div>
      </div>

      {/* Compact 4-Phase Living World Interactive Choreography Bar + Auto-Cycle */}
      <div
        className="stage-director-bar"
        role="region"
        aria-label={t.scene.directorLabel}
      >
        <div className="director-kicker">
          <span
            className={`director-pulse-dot ${
              activityPhase === "rogue-trap" ? "dot-alert" : "dot-verified"
            }`}
            aria-hidden="true"
          />
          <span>{t.scene.directorLabel}</span>
        </div>

        <div className="director-phase-group" role="group" aria-label={t.scene.directorLabel}>
          {CITADEL_PHASE_ORDER.map((phase) => {
            const isActive = activityPhase === phase;
            const toneClass =
              phase === "rogue-trap"
                ? "phase-btn-alert"
                : phase === "citadel-lock"
                  ? "phase-btn-emerald"
                  : "phase-btn-navy";
            return (
              <button
                key={phase}
                type="button"
                className={`director-phase-btn ${toneClass} ${isActive ? "active" : ""}`}
                aria-pressed={isActive}
                onClick={() => handleSelectPhase(phase)}
              >
                {phaseLabels[phase]}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className={`director-cycle-btn ${autoCycle ? "active" : ""}`}
          aria-pressed={autoCycle}
          onClick={handleToggleAutoCycle}
        >
          <svg
            viewBox="0 0 16 16"
            width="13"
            height="13"
            aria-hidden="true"
            className="director-cycle-icon"
          >
            <path
              d="M13.5 8a5.5 5.5 0 1 1-1.45-3.72M13.5 2.5v2.9h-2.9"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{autoCycle ? t.scene.autoCycleOn : t.scene.autoCycleOff}</span>
        </button>
      </div>

      {/* Crisp minimal legend strip under the 3D Rotunda */}
      <div className="stage-legend-bar">
        <span className="legend-item">
          <i className="swatch swatch-edge" />
          {t.scene.legendEdge}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-gateway" />
          {t.scene.legendGateway}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-service" />
          {t.scene.legendService}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-vault" />
          {t.scene.legendVault}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-hsm" />
          {t.scene.legendHsm}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-blocked" />
          {t.scene.legendBlocked}
        </span>
        <span className="legend-click-hint">{t.scene.clickNodeHint}</span>
      </div>
    </section>
  );
}
