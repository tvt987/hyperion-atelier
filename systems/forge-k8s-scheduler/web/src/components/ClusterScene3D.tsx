import { type MutableRefObject, type RefObject, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type {
  EvaluateNodeDrainResponse,
  NodeAllocationSnapshot,
} from "../engine/types";
import {
  type ClusterActivityPhaseId,
  createClusterActivityState,
  evaluateClusterKinematics,
  selectActivityPhase,
  stepClusterActivity,
  toggleActivityAutoCycle,
} from "../engines/clusterActivityDirector";
import type { ClusterAudioFoleyEngine } from "../engines/clusterAudioFoley";
import {
  type MutableVec3Tuple,
  cancelGuidedTour,
  createGuidedTourState,
  evaluateGuidedTourPose,
  getGuidedTourStop,
  jumpGuidedTourToStop,
  startGuidedTour,
  stepGuidedTour,
} from "../engines/clusterGuidedTour";
import {
  UnifiedPerfClock,
  WebGL2FencePacer,
  detectRenderTier,
  evaluateHeroLineOfSight,
  inspectSceneTelemetry,
  publishStageMetrics,
} from "../graphics/clientPerfTelemetryGuard";
import { createLivingClusterActors } from "../graphics/livingClusterActors";
import {
  createDaylightSkylightDomeMaterial,
  createFragmentationHeatmapMaterial,
  createMigCartridgeGlassMaterial,
  createNvLinkPulseMaterial,
  createTaintBarrierMaterial,
} from "../graphics/k8sShaders";
import {
  DisposableRegistry,
  createArchitecturalConcretePbr,
  createBrushedMetalPbr,
  createCopperPcbPbr,
  createCurtainWallMullionPbr,
  createItalianTravertinePbr,
  createOpticalBreadboardPbr,
} from "../graphics/proceduralPbrFoundry";
import {
  ClinicalDaylightPMREM,
  type StudioLightingPreset,
} from "../graphics/proceduralPmrem";

export type CameraPreset = "HERO" | "SLED" | "MIG" | "TOPDOWN";

export interface ClusterSceneControlsApi {
  zoomStep: (deltaFactor: number) => void;
  resetCamera: () => void;
  startTour: (stopIndex?: number) => void;
  nextTourStop: () => void;
  stopTour: () => void;
}

export interface ClusterScene3DProps {
  nodes: readonly NodeAllocationSnapshot[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  isConsolidatedMode: boolean;
  showTaintFields: boolean;
  showHeatmap: boolean;
  drainState: EvaluateNodeDrainResponse | null;
  cameraPreset: CameraPreset;
  lightingPreset: StudioLightingPreset;
  autoOrbit: boolean;
  isPlaying: boolean;
  activityPhase: ClusterActivityPhaseId;
  activityResetToken: number;
  autoCycleActivity: boolean;
  onActivityPhaseChange: (phase: ClusterActivityPhaseId) => void;
  onTourStateChange: (active: boolean, stopIndex: number) => void;
  audioEngineRef: RefObject<ClusterAudioFoleyEngine | null>;
  fpsRef: RefObject<HTMLSpanElement | null>;
  controlsApiRef: MutableRefObject<ClusterSceneControlsApi | null>;
  fallbackTitle: string;
}

interface NodeSpatialCoord {
  readonly rackId: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly azIndex: number;
}

const NODE_COORDS: Readonly<Record<string, NodeSpatialCoord>> = {
  "gpu-h100-a1": { rackId: "rack-01", x: -4.35, y: 2.72, z: -0.25, azIndex: 0 },
  "gpu-h100-a2": { rackId: "rack-01", x: -4.35, y: 1.18, z: -0.25, azIndex: 0 },
  "gpu-h100-b1": { rackId: "rack-02", x: -1.36, y: 2.72, z: -0.45, azIndex: 1 },
  "gpu-h100-b2": { rackId: "rack-02", x: -1.36, y: 1.18, z: -0.45, azIndex: 1 },
  "gpu-b200-c1": { rackId: "rack-03", x: 1.36, y: 2.72, z: -0.45, azIndex: 1 },
  "gpu-b200-c2": { rackId: "rack-03", x: 1.36, y: 1.18, z: -0.45, azIndex: 1 },
  "gpu-h100-d1": { rackId: "rack-04", x: 4.35, y: 2.72, z: -0.25, azIndex: 2 },
  "gpu-h100-d2": { rackId: "rack-04", x: 4.35, y: 1.18, z: -0.25, azIndex: 2 },
};

const NODE_ORDER = [
  "gpu-h100-a1",
  "gpu-h100-a2",
  "gpu-h100-b1",
  "gpu-h100-b2",
  "gpu-b200-c1",
  "gpu-b200-c2",
  "gpu-h100-d1",
  "gpu-h100-d2",
] as const;

const RACK_SPECS = [
  { rackId: "rack-01", x: -4.35, z: -0.25, isBlackwell: false, domain: "NVLINK-A" },
  { rackId: "rack-02", x: -1.36, z: -0.45, isBlackwell: false, domain: "NVLINK-B" },
  { rackId: "rack-03", x: 1.36, z: -0.45, isBlackwell: true, domain: "NVLINK-C 5.0" },
  { rackId: "rack-04", x: 4.35, z: -0.25, isBlackwell: false, domain: "NVLINK-D" },
] as const;

const AZ_PLINTHS = [
  {
    id: "az-1a",
    x: -4.35,
    z: -0.25,
    w: 2.84,
    d: 2.74,
    label: "AZ-1A // US-EAST-1A",
    sub: "NVLINK-4.0 DOMAIN A",
  },
  {
    id: "az-1b",
    x: 0.0,
    z: -0.45,
    w: 5.56,
    d: 2.74,
    label: "AZ-1B // NVSWITCH CORE",
    sub: "H100-B + BLACKWELL B200-C",
  },
  {
    id: "az-1c",
    x: 4.35,
    z: -0.25,
    w: 2.84,
    d: 2.74,
    label: "AZ-1C // US-EAST-1C",
    sub: "KARPENTER STANDBY POOL",
  },
] as const;

function createRoundedBlockGeometry(
  w: number,
  h: number,
  d: number,
  cornerRadius = 0.045,
  bevel = 0.022,
  curveSegments = 3,
  bevelSegments = 2
): THREE.BufferGeometry {
  const hw = Math.max(0.025, w * 0.5 - bevel);
  const hd = Math.max(0.025, d * 0.5 - bevel);
  const r = Math.min(cornerRadius, hw * 0.42, hd * 0.42);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
    curveSegments,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();

  // Rule 2: World-space planar/box UV normalization so side aprons never stretch
  const pos = geo.getAttribute("position");
  const norm = geo.getAttribute("normal");
  const uv = geo.getAttribute("uv");
  if (pos && norm && uv) {
    for (let i = 0; i < pos.count; i++) {
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      const nz = Math.abs(norm.getZ(i));
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (ny >= nx && ny >= nz) {
        uv.setXY(i, x * 0.5 + 0.5, z * 0.5 + 0.5);
      } else if (nx >= ny && nx >= nz) {
        uv.setXY(i, z * 0.5 + 0.5, y * 0.5 + 0.5);
      } else {
        uv.setXY(i, x * 0.5 + 0.5, y * 0.5 + 0.5);
      }
    }
    uv.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

function createBeveledBlockGeometry(
  w: number,
  h: number,
  d: number,
  bevel = 0.035,
  bevelSegments = 2
): THREE.BufferGeometry {
  const hw = Math.max(0.02, w * 0.5 - bevel);
  const hd = Math.max(0.02, d * 0.5 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
    curveSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();

  // Rule 2: World-space planar/box UV normalization so side aprons never stretch
  const pos = geo.getAttribute("position");
  const norm = geo.getAttribute("normal");
  const uv = geo.getAttribute("uv");
  if (pos && norm && uv) {
    for (let i = 0; i < pos.count; i++) {
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      const nz = Math.abs(norm.getZ(i));
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (ny >= nx && ny >= nz) {
        uv.setXY(i, x * 0.5 + 0.5, z * 0.5 + 0.5);
      } else if (nx >= ny && nx >= nz) {
        uv.setXY(i, z * 0.5 + 0.5, y * 0.5 + 0.5);
      } else {
        uv.setXY(i, x * 0.5 + 0.5, y * 0.5 + 0.5);
      }
    }
    uv.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

function createSignboardTexture(
  title: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f4f7fb";
    ctx.fillRect(0, 0, 512, 112);

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 14, 112);

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 108);

    ctx.fillStyle = "#0f172a";
    ctx.font = "700 32px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(title, 30, 52);

    ctx.fillStyle = "#334155";
    ctx.font = "600 22px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(subtitle, 30, 88);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function computeCameraView(
  preset: CameraPreset,
  selectedNodeId: string
): { pos: [number, number, number]; target: [number, number, number] } {
  const coord = NODE_COORDS[selectedNodeId] ?? NODE_COORDS["gpu-h100-b2"];
  switch (preset) {
    case "SLED":
      return {
        pos: [coord.x + 2.05, coord.y + 1.42, coord.z + 4.35],
        target: [coord.x, coord.y + 0.34, coord.z + 0.55],
      };
    case "MIG":
      return {
        pos: [coord.x - 1.32, coord.y + 1.24, coord.z + 3.15],
        target: [coord.x - 0.14, coord.y + 0.42, coord.z + 0.65],
      };
    case "TOPDOWN":
      return {
        pos: [0.02, 13.4, 3.8],
        target: [0, 1.05, -0.25],
      };
    case "HERO":
    default:
      return {
        pos: [0.0, 4.72, 14.15],
        target: [0.0, 2.28, -0.1],
      };
  }
}

interface SledVisualHandle {
  readonly nodeId: string;
  readonly basePos: THREE.Vector3;
  readonly group: THREE.Group;
  readonly chassisMat: THREE.MeshStandardMaterial;
  readonly bezelMat: THREE.MeshStandardMaterial;
  readonly pcbMat: THREE.MeshStandardMaterial;
  readonly selectionRing: THREE.LineSegments;
  currentSlideZ: number;
  targetSlideZ: number;
}

export default function ClusterScene3D({
  nodes,
  selectedNodeId,
  onSelectNode,
  isConsolidatedMode,
  showTaintFields,
  showHeatmap,
  drainState,
  cameraPreset,
  lightingPreset,
  autoOrbit,
  isPlaying,
  activityPhase,
  activityResetToken,
  autoCycleActivity,
  onActivityPhaseChange,
  onTourStateChange,
  audioEngineRef,
  fpsRef,
  controlsApiRef,
  fallbackTitle,
}: ClusterScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const calloutRef = useRef<HTMLDivElement | null>(null);
  const calloutTitleRef = useRef<HTMLDivElement | null>(null);
  const calloutSubRef = useRef<HTMLDivElement | null>(null);
  const calloutBadgeRef = useRef<HTMLSpanElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const stateRef = useRef({
    nodes,
    selectedNodeId,
    isConsolidatedMode,
    showTaintFields,
    showHeatmap,
    drainState,
    cameraPreset,
    lightingPreset,
    autoOrbit,
    isPlaying,
    activityPhase,
    activityResetToken,
    autoCycleActivity,
  });
  stateRef.current = {
    nodes,
    selectedNodeId,
    isConsolidatedMode,
    showTaintFields,
    showHeatmap,
    drainState,
    cameraPreset,
    lightingPreset,
    autoOrbit,
    isPlaying,
    activityPhase,
    activityResetToken,
    autoCycleActivity,
  };

  const onSelectRef = useRef(onSelectNode);
  onSelectRef.current = onSelectNode;

  const onActivityPhaseChangeRef = useRef(onActivityPhaseChange);
  onActivityPhaseChangeRef.current = onActivityPhaseChange;

  const onTourStateChangeRef = useRef(onTourStateChange);
  onTourStateChangeRef.current = onTourStateChange;

  const syncSceneRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: false, // Rule 10 mandatory
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    const tierProfile = detectRenderTier(gl);
    const isSoftware = tierProfile.tier === "balanced-swiftshader";
    const perfClock = new UnifiedPerfClock(3, 0.22);
    const fencePacer = new WebGL2FencePacer(gl);
    const registry = new DisposableRegistry();

    const width = Math.max(320, container.clientWidth || 960);
    const height = Math.max(360, container.clientHeight || 620);
    const nativeDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const dpr = Math.min(nativeDpr, tierProfile.maxDpr);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.shadowMap.type =
      tierProfile.shadowMapType === "basic"
        ? THREE.BasicShadowMap
        : THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = tierProfile.shadowAutoUpdate;
    renderer.shadowMap.needsUpdate = true;

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    const canvas = renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    container.replaceChildren(canvas);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xeef3f8, 0.014);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.15, 110);
    const initView = computeCameraView(stateRef.current.cameraPreset, stateRef.current.selectedNodeId);
    camera.position.set(...initView.pos);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enableZoom = false; // Rule 12: bare wheel scrolls page natively
    controls.enablePan = true;
    controls.minDistance = 3.2;
    controls.maxDistance = 21.0;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.target.set(...initView.target);
    controls.update();

    // Scratch pool allocated ONCE outside rAF
    const scratchVecA = new THREE.Vector3();
    const scratchVecB = new THREE.Vector3();
    const scratchVecC = new THREE.Vector3();
    const scratchVecD = new THREE.Vector3();
    const scratchQuat = new THREE.Quaternion();
    const scratchScale = new THREE.Vector3();
    const scratchMat4 = new THREE.Matrix4();
    const scratchColor = new THREE.Color();
    const scratchRay = new THREE.Raycaster();
    const scratchPtr = new THREE.Vector2();

    let camTransitioning = false;
    const desiredCamPos = new THREE.Vector3(...initView.pos);
    const desiredTarget = new THREE.Vector3(...initView.target);
    let lastPreset = stateRef.current.cameraPreset;
    let lastSelectedForCam = stateRef.current.selectedNodeId;

    // Wave 19E: 4-Stop Guided Cinematic Camera Tour (zero-allocation scratch tuples)
    let tourState = createGuidedTourState();
    const tourPosOut: MutableVec3Tuple = [0, 0, 0];
    const tourTargetOut: MutableVec3Tuple = [0, 0, 0];
    let syncTourPhase: ((phase: ClusterActivityPhaseId) => void) | null = null;

    const cancelActiveTourIfNeeded = () => {
      if (!tourState.active) return;
      tourState = cancelGuidedTour(tourState);
      onTourStateChangeRef.current(false, tourState.stopIndex);
    };

    const applyZoomStep = (factor: number) => {
      camTransitioning = false;
      cancelActiveTourIfNeeded();
      scratchVecA.copy(camera.position).sub(controls.target);
      const nextLen = THREE.MathUtils.clamp(
        scratchVecA.length() * factor,
        controls.minDistance,
        controls.maxDistance
      );
      scratchVecA.setLength(nextLen);
      camera.position.copy(controls.target).add(scratchVecA);
      controls.update();
    };

    const resetCameraView = () => {
      cancelActiveTourIfNeeded();
      const view = computeCameraView("HERO", stateRef.current.selectedNodeId);
      desiredCamPos.set(...view.pos);
      desiredTarget.set(...view.target);
      camTransitioning = true;
    };

    const beginGuidedTour = (stopIndex = 0) => {
      camTransitioning = false;
      tourState = startGuidedTour(
        [camera.position.x, camera.position.y, camera.position.z],
        [controls.target.x, controls.target.y, controls.target.z],
        stopIndex
      );
      const stop = getGuidedTourStop(tourState.stopIndex);
      syncTourPhase?.(stop.syncedPhase);
      audioEngineRef.current?.playTourStopCue(stop.index);
      onTourStateChangeRef.current(true, stop.index);
    };

    const advanceGuidedTourStop = () => {
      camTransitioning = false;
      const nextIdx = tourState.active ? tourState.stopIndex + 1 : 0;
      tourState = jumpGuidedTourToStop(
        tourState,
        [camera.position.x, camera.position.y, camera.position.z],
        [controls.target.x, controls.target.y, controls.target.z],
        nextIdx
      );
      const stop = getGuidedTourStop(tourState.stopIndex);
      syncTourPhase?.(stop.syncedPhase);
      audioEngineRef.current?.playTourStopCue(stop.index);
      onTourStateChangeRef.current(true, stop.index);
    };

    controlsApiRef.current = {
      zoomStep: applyZoomStep,
      resetCamera: resetCameraView,
      startTour: beginGuidedTour,
      nextTourStop: advanceGuidedTourStop,
      stopTour: cancelActiveTourIfNeeded,
    };

    // Rule 12: Modifier-gated wheel zoom ONLY (bare wheel NEVER calls preventDefault!)
    const handleCanvasWheel = (ev: WheelEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) {
        ev.preventDefault();
        applyZoomStep(ev.deltaY > 0 ? 1.12 : 0.89);
      }
    };
    canvas.addEventListener("wheel", handleCanvasWheel, { passive: false });

    controls.addEventListener("start", () => {
      camTransitioning = false;
      cancelActiveTourIfNeeded();
    });

    // -------------------------------------------------------------------------
    // PMREM IBL + Directional & Hemisphere Lighting Rig (Rule 10)
    // -------------------------------------------------------------------------
    const pmremRig = new ClinicalDaylightPMREM(renderer);
    registry.track(pmremRig);

    const hemiLight = new THREE.HemisphereLight(0xf0f6ff, 0xc9d2de, 1.15);
    scene.add(hemiLight);

    const clampedShadowSize = Math.min(1024, tierProfile.shadowMapSize);
    const keyLight = new THREE.DirectionalLight(0xfffdf8, 2.35);
    keyLight.position.set(11, 18, 12);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(clampedShadowSize, clampedShadowSize);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    keyLight.shadow.camera.left = -9.5;
    keyLight.shadow.camera.right = 9.5;
    keyLight.shadow.camera.top = 8.5;
    keyLight.shadow.camera.bottom = -6.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xb8d4fa, 1.05);
    rimLight.position.set(-10, 9, -8);
    rimLight.castShadow = false;
    scene.add(rimLight);

    // -------------------------------------------------------------------------
    // Procedural PBR Material Foundry (>= 22 unique textures, Rule 2 caps!)
    // -------------------------------------------------------------------------
    const pbrConcrete = createArchitecturalConcretePbr({
      size: 256,
      repeatX: 7,
      repeatY: 5,
      normalStrength: 0.5,
      registry,
    });
    const pbrTravertine = createItalianTravertinePbr({
      size: 256,
      repeatX: 2.2,
      repeatY: 1.6,
      normalStrength: 0.45,
      registry,
    });
    const pbrTitanium = createBrushedMetalPbr({
      preset: "brushed-titanium",
      size: 256,
      repeatX: 1.5,
      repeatY: 1.5,
      normalStrength: 0.52,
      registry,
    });
    const pbrObsidian = createBrushedMetalPbr({
      preset: "anodized-obsidian",
      size: 256,
      repeatX: 1.4,
      repeatY: 1.4,
      normalStrength: 0.48,
      registry,
    });
    const pbrGold = createBrushedMetalPbr({
      preset: "champagne-gold",
      size: 256,
      repeatX: 2,
      repeatY: 1,
      normalStrength: 0.44,
      registry,
    });
    const pbrCurtain = createCurtainWallMullionPbr({
      size: 256,
      repeatX: 6,
      repeatY: 2,
      normalStrength: 0.5,
      includeEmissive: true,
      registry,
    });
    const pbrCopperPcb = createCopperPcbPbr({
      size: 256,
      repeatX: 1.5,
      repeatY: 1.2,
      normalStrength: 0.48,
      registry,
    });
    const pbrBreadboard = createOpticalBreadboardPbr({
      size: 256,
      repeatX: 3,
      repeatY: 2,
      normalStrength: 0.45,
      registry,
    });

    // -------------------------------------------------------------------------
    // 1. Daylight Skylight Dome + Architectural Studio Floor + Rear Curtain Wall
    // -------------------------------------------------------------------------
    const domeGeo = registry.track(new THREE.SphereGeometry(48, 28, 18));
    const domeMat = registry.track(createDaylightSkylightDomeMaterial());
    const domeMesh = new THREE.Mesh(domeGeo, domeMat);
    domeMesh.userData.tvtIgnoreSightline = true;
    scene.add(domeMesh);

    const floorGeo = registry.track(new THREE.PlaneGeometry(34, 24));
    const floorMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf4f7fb,
        map: pbrConcrete.map,
        normalMap: pbrConcrete.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: pbrConcrete.roughnessMap,
        roughness: 0.72,
        metalness: 0.08,
      })
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    floorMesh.userData.tvtIgnoreSightline = true;
    scene.add(floorMesh);

    // Floor-embedded Bin-Packing Fragmentation Heatmap Deck (Shader #4)
    const heatmapGeo = registry.track(new THREE.PlaneGeometry(15.2, 7.6));
    const heatmapMat = registry.track(
      createFragmentationHeatmapMaterial(
        NODE_ORDER.map((id) => [NODE_COORDS[id].x, NODE_COORDS[id].z] as const)
      )
    );
    const heatmapMesh = new THREE.Mesh(heatmapGeo, heatmapMat);
    heatmapMesh.rotation.x = -Math.PI / 2;
    heatmapMesh.position.set(0, 0.016, 0.35);
    heatmapMesh.userData.tvtIgnoreSightline = true;
    scene.add(heatmapMesh);

    // Rear Architectural Glass-Walled Gallery Facade (behind racks at z = -4.6)
    const curtainGeo = registry.track(new THREE.PlaneGeometry(24, 8.2));
    const curtainMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xdbe6f3,
        map: pbrCurtain.map,
        normalMap: pbrCurtain.normalMap,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughnessMap: pbrCurtain.roughnessMap,
        metalnessMap: pbrCurtain.metalnessMap,
        emissiveMap: pbrCurtain.emissiveMap,
        emissive: new THREE.Color(0xcde2ff),
        emissiveIntensity: 0.16,
        roughness: 0.38,
        metalness: 0.25,
      })
    );
    const curtainWall = new THREE.Mesh(curtainGeo, curtainMat);
    curtainWall.position.set(0, 4.1, -4.65);
    curtainWall.userData.tvtIgnoreSightline = true;
    scene.add(curtainWall);

    // Overhead Architectural Skylight Louvers & Structural Ribs (InstancedMesh #4)
    const louverGeo = registry.track(createBeveledBlockGeometry(13.8, 0.08, 0.22, 0.015, 1));
    const whiteAlumMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf4f7fb,
        map: pbrTitanium.map,
        normalMap: pbrTitanium.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: pbrTitanium.roughnessMap,
        metalnessMap: pbrTitanium.metalnessMap,
        roughness: 0.34,
        metalness: 0.42,
      })
    );
    const louversInst = new THREE.InstancedMesh(louverGeo, whiteAlumMat, 22);
    louversInst.userData.tvtIgnoreSightline = true;
    for (let i = 0; i < 14; i++) {
      scratchMat4.makeTranslation(0, 6.45, -4.2 + i * 0.62);
      louversInst.setMatrixAt(i, scratchMat4);
    }
    // 8 rear vertical architectural pilasters along rear glass wall
    for (let i = 0; i < 8; i++) {
      const px = -8.75 + i * 2.5;
      scratchQuat.setFromAxisAngle(scratchVecB.set(0, 0, 1), Math.PI / 2);
      scratchScale.set(0.58, 1.4, 1.3);
      scratchMat4.compose(scratchVecA.set(px, 3.8, -4.52), scratchQuat, scratchScale);
      louversInst.setMatrixAt(14 + i, scratchMat4);
    }
    louversInst.instanceMatrix.needsUpdate = true;
    scene.add(louversInst);

    // -------------------------------------------------------------------------
    // 2. Three Availability-Zone Architectural Plinths + Unobstructed Signboards
    // -------------------------------------------------------------------------
    const plinthMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xf5f4f0,
        map: pbrTravertine.map,
        normalMap: pbrTravertine.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: pbrTravertine.roughnessMap,
        roughness: 0.52,
        metalness: 0.06,
      })
    );
    const trimGoldMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xd9c29c,
        map: pbrGold.map,
        normalMap: pbrGold.normalMap,
        normalScale: new THREE.Vector2(0.16, 0.16),
        roughnessMap: pbrGold.roughnessMap,
        metalnessMap: pbrGold.metalnessMap,
        roughness: 0.32,
        metalness: 0.78,
      })
    );
    const contactPadMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );

    const azAccents = ["#2563eb", "#059669", "#0ea5e9"];
    AZ_PLINTHS.forEach((az, idx) => {
      // Soft contact shadow disc/pad grounded on floor (Rule 4)
      const padGeo = registry.track(new THREE.PlaneGeometry(az.w + 0.42, az.d + 0.42));
      const pad = new THREE.Mesh(padGeo, contactPadMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(az.x, 0.022, az.z);
      pad.userData.tvtIgnoreSightline = true;
      scene.add(pad);

      // Chamfered Travertine AZ Plinth
      const plinthGeo = registry.track(createBeveledBlockGeometry(az.w, 0.28, az.d, 0.04, 2));
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.set(az.x, 0.15, az.z);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      plinth.userData.tvtHeroTarget = true;
      scene.add(plinth);

      // Machined perimeter trim rail
      const trimGeo = registry.track(createBeveledBlockGeometry(az.w + 0.06, 0.045, az.d + 0.06, 0.01, 1));
      const trim = new THREE.Mesh(trimGeo, trimGoldMat);
      trim.position.set(az.x, 0.3, az.z);
      trim.userData.tvtHeroTarget = true;
      scene.add(trim);

      // Unobstructed Front Sloped AZ Bay Signboard (Rule 13: 4 text corners 100% clear)
      const signTex = registry.track(createSignboardTexture(az.label, az.sub, azAccents[idx]));
      const signGeo = registry.track(new THREE.PlaneGeometry(Math.min(az.w - 0.36, 2.48), 0.54));
      const signMat = registry.track(
        new THREE.MeshBasicMaterial({
          map: signTex,
        })
      );
      const signMesh = new THREE.Mesh(signGeo, signMat);
      signMesh.position.set(az.x, 0.21, az.z + az.d * 0.5 + 0.28);
      signMesh.rotation.x = -0.78;
      signMesh.userData.tvtHeroTarget = true;
      scene.add(signMesh);
    });

    // -------------------------------------------------------------------------
    // 3. Four Sculpted Swiss White-Aluminum Compute Racks + Overhead NVLink Bus
    // -------------------------------------------------------------------------
    const obsidianMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: 0x263143,
        map: pbrObsidian.map,
        normalMap: pbrObsidian.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: pbrObsidian.roughnessMap,
        metalnessMap: pbrObsidian.metalnessMap,
        roughness: 0.36,
        metalness: 0.72,
      })
    );
    const breadboardMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xdce4ee,
        map: pbrBreadboard.map,
        normalMap: pbrBreadboard.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: pbrBreadboard.roughnessMap,
        metalnessMap: pbrBreadboard.metalnessMap,
        roughness: 0.44,
        metalness: 0.32,
      })
    );
    const glassSideMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xe6f2ff,
        roughness: 0.12,
        metalness: 0.1,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      })
    );

    const postGeo = registry.track(createBeveledBlockGeometry(0.11, 4.18, 0.11, 0.018, 1));
    const capGeo = registry.track(createBeveledBlockGeometry(2.38, 0.16, 1.98, 0.025, 2));
    const torGeo = registry.track(createBeveledBlockGeometry(2.14, 0.3, 1.66, 0.025, 2));
    const backWallGeo = registry.track(new THREE.BoxGeometry(2.16, 3.85, 0.06));
    const sideGlassGeo = registry.track(new THREE.BoxGeometry(0.03, 3.72, 1.68));
    const nvLinkRailMatAzure = registry.track(
      createNvLinkPulseMaterial({
        baseHex: "#1d4ed8",
        pulseHex: "#38bdf8",
        speed: 0.9,
        intensity: 1.25,
        tag: "NvLinkFabricPulseGLSL",
      })
    );
    const nvLinkRailMatEmerald = registry.track(
      createNvLinkPulseMaterial({
        baseHex: "#047857",
        pulseHex: "#34d399",
        speed: 1.35,
        intensity: 1.45,
        tag: "NvLinkFabricPulseGLSL",
      })
    );
    const migrationArcMat = registry.track(
      createNvLinkPulseMaterial({
        baseHex: "#0284c7",
        pulseHex: "#6ee7b7",
        speed: 1.85,
        intensity: 1.65,
        opacity: 0.92,
        tag: "NvLinkFabricPulseGLSL",
      })
    );

    // Batch 16 rack aluminum structural posts & 8 low-iron glass side curtains into InstancedMeshes (cuts 22 draw calls!)
    const rackPostsInst = new THREE.InstancedMesh(postGeo, whiteAlumMat, RACK_SPECS.length * 4);
    rackPostsInst.castShadow = true;
    rackPostsInst.userData.tvtHeroTarget = true;
    const sideGlassInst = new THREE.InstancedMesh(sideGlassGeo, glassSideMat, RACK_SPECS.length * 2);
    sideGlassInst.userData.tvtIgnoreSightline = true;
    let postIdx = 0;
    let glassIdx = 0;

    for (const rack of RACK_SPECS) {
      const rackGrp = new THREE.Group();
      rackGrp.position.set(rack.x, 0.32, rack.z);

      // 4 machined structural aluminum posts bolted onto plinth (instanced)
      const postCoords: Array<[number, number]> = [
        [-1.12, -0.88],
        [1.12, -0.88],
        [-1.12, 0.88],
        [1.12, 0.88],
      ];
      for (const [px, pz] of postCoords) {
        scratchMat4.makeTranslation(rack.x + px, 0.32 + 2.09, rack.z + pz);
        rackPostsInst.setMatrixAt(postIdx++, scratchMat4);
      }

      // Top canopy & rear perforated exhaust baffle
      const cap = new THREE.Mesh(capGeo, whiteAlumMat);
      cap.position.set(0, 4.22, 0);
      cap.castShadow = true;
      cap.receiveShadow = true;
      cap.userData.tvtHeroTarget = true;
      rackGrp.add(cap);

      const backWall = new THREE.Mesh(backWallGeo, breadboardMat);
      backWall.position.set(0, 2.05, -0.9);
      backWall.receiveShadow = true;
      backWall.userData.tvtHeroTarget = true;
      rackGrp.add(backWall);

      // Architectural low-iron glass side curtains (instanced, transparent -> skipped by Rule 13)
      for (const sx of [-1.14, 1.14]) {
        scratchMat4.makeTranslation(rack.x + sx, 0.32 + 2.05, rack.z);
        sideGlassInst.setMatrixAt(glassIdx++, scratchMat4);
      }

      // Top-of-Rack InfiniBand / NVSwitch Spine Manifold
      const tor = new THREE.Mesh(torGeo, obsidianMat);
      tor.position.set(0, 3.92, 0);
      tor.userData.tvtHeroTarget = true;
      rackGrp.add(tor);

      const torBarGeo = registry.track(new THREE.BoxGeometry(1.96, 0.065, 0.06));
      const torBar = new THREE.Mesh(
        torBarGeo,
        rack.isBlackwell ? nvLinkRailMatEmerald : nvLinkRailMatAzure
      );
      torBar.position.set(0, 3.92, 0.84);
      torBar.userData.tvtHeroTarget = true;
      rackGrp.add(torBar);

      scene.add(rackGrp);
    }
    rackPostsInst.instanceMatrix.needsUpdate = true;
    sideGlassInst.instanceMatrix.needsUpdate = true;
    scene.add(rackPostsInst);
    scene.add(sideGlassInst);

    // Overhead Sculpted NVLink Optical Bus Rails connecting sibling racks (y = 4.82..5.08)
    const busCurves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.35, 4.58, -0.25),
        new THREE.Vector3(-2.85, 5.15, -0.35),
        new THREE.Vector3(-1.36, 4.58, -0.45),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.36, 4.58, -0.45),
        new THREE.Vector3(0.0, 5.28, -0.45),
        new THREE.Vector3(1.36, 4.58, -0.45),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.36, 4.58, -0.45),
        new THREE.Vector3(2.85, 5.15, -0.35),
        new THREE.Vector3(4.35, 4.58, -0.25),
      ]),
    ];
    busCurves.forEach((curve, idx) => {
      const tubeGeo = registry.track(new THREE.TubeGeometry(curve, 32, 0.056, 10, false));
      const busMesh = new THREE.Mesh(
        tubeGeo,
        idx === 1 ? nvLinkRailMatEmerald : nvLinkRailMatAzure
      );
      busMesh.userData.tvtHeroTarget = true;
      scene.add(busMesh);
    });

    // -------------------------------------------------------------------------
    // 4. Eight Machined Sliding 8-GPU NVSwitch Server Sleds
    // -------------------------------------------------------------------------
    const sledChassisGeo = registry.track(createBeveledBlockGeometry(2.08, 0.24, 1.68, 0.025, 2));
    const sledPcbGeo = registry.track(new THREE.BoxGeometry(1.94, 0.035, 1.48));
    const sledBezelGeo = registry.track(createBeveledBlockGeometry(1.96, 0.068, 0.06, 0.01, 1));
    const sledHandleGeo = registry.track(createBeveledBlockGeometry(1.52, 0.042, 0.085, 0.008, 1));
    const slideRailGeo = registry.track(new THREE.BoxGeometry(0.045, 0.08, 1.72));
    const selRingGeo = registry.track(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(2.22, 1.18, 1.84))
    );
    const selRingMat = registry.track(new THREE.LineBasicMaterial({ color: 0x2563eb }));

    // Batch 16 fixed telescoping slide rails into 1 InstancedMesh (cuts 15 draw calls!)
    const slideRailsInst = new THREE.InstancedMesh(slideRailGeo, whiteAlumMat, NODE_ORDER.length * 2);
    slideRailsInst.userData.tvtHeroTarget = true;
    let railIdx = 0;

    const sledHandles = new Map<string, SledVisualHandle>();
    const clickableMeshes: THREE.Object3D[] = [];

    for (const nodeId of NODE_ORDER) {
      const coord = NODE_COORDS[nodeId];
      const basePos = new THREE.Vector3(coord.x, coord.y, coord.z);
      const sledGrp = new THREE.Group();
      sledGrp.position.copy(basePos);

      // Fixed telescoping outer guide rails mounted inside rack posts (instanced)
      for (const rx of [-1.05, 1.05]) {
        scratchMat4.makeTranslation(coord.x + rx, coord.y - 0.04, coord.z);
        slideRailsInst.setMatrixAt(railIdx++, scratchMat4);
      }

      const chassisMat = registry.track(
        new THREE.MeshStandardMaterial({
          color: 0xf1f5f9,
          map: pbrTitanium.map,
          normalMap: pbrTitanium.normalMap,
          normalScale: new THREE.Vector2(0.18, 0.18),
          roughnessMap: pbrTitanium.roughnessMap,
          metalnessMap: pbrTitanium.metalnessMap,
          roughness: 0.32,
          metalness: 0.52,
          transparent: false,
          opacity: 1.0,
        })
      );
      const chassis = new THREE.Mesh(sledChassisGeo, chassisMat);
      chassis.castShadow = true;
      chassis.receiveShadow = true;
      chassis.userData = { nodeId, tvtHeroTarget: true };
      sledGrp.add(chassis);
      clickableMeshes.push(chassis);

      // Exposed internal Copper/Obsidian SXM5/SXM6 Carrier PCB board
      const pcbMat = registry.track(
        new THREE.MeshStandardMaterial({
          color: 0xdbe5ef,
          map: pbrCopperPcb.map,
          normalMap: pbrCopperPcb.normalMap,
          normalScale: new THREE.Vector2(0.22, 0.22),
          roughnessMap: pbrCopperPcb.roughnessMap,
          metalnessMap: pbrCopperPcb.metalnessMap,
          roughness: 0.36,
          metalness: 0.45,
          transparent: false,
          opacity: 1.0,
        })
      );
      const pcb = new THREE.Mesh(sledPcbGeo, pcbMat);
      pcb.position.set(0, 0.135, 0);
      pcb.userData = { nodeId, tvtHeroTarget: true };
      sledGrp.add(pcb);
      clickableMeshes.push(pcb);

      // Front anodized status LED bezel strip
      const bezelMat = registry.track(
        new THREE.MeshStandardMaterial({
          color: 0x2563eb,
          emissive: 0x2563eb,
          emissiveIntensity: 0.85,
          roughness: 0.25,
          metalness: 0.3,
        })
      );
      const bezel = new THREE.Mesh(sledBezelGeo, bezelMat);
      bezel.position.set(0, -0.02, 0.85);
      bezel.userData = { nodeId, tvtHeroTarget: true };
      sledGrp.add(bezel);
      clickableMeshes.push(bezel);

      // Full-width machined slide-out ergonomic pull bar (saves 8 draw calls vs twin handles)
      const handle = new THREE.Mesh(sledHandleGeo, obsidianMat);
      handle.position.set(0, 0.045, 0.88);
      handle.userData = { nodeId, tvtHeroTarget: true };
      sledGrp.add(handle);
      clickableMeshes.push(handle);

      // Selection highlight bounding wireframe
      const selRing = new THREE.LineSegments(selRingGeo, selRingMat);
      selRing.position.set(0, 0.42, 0);
      selRing.visible = false;
      sledGrp.add(selRing);

      scene.add(sledGrp);
      sledHandles.set(nodeId, {
        nodeId,
        basePos,
        group: sledGrp,
        chassisMat,
        bezelMat,
        pcbMat,
        selectionRing: selRing,
        currentSlideZ: 0,
        targetSlideZ: 0,
      });
    }
    slideRailsInst.instanceMatrix.needsUpdate = true;
    scene.add(slideRailsInst);

    // -------------------------------------------------------------------------
    // 5. InstancedMesh Pools for 64 SXM Sockets, 64 Full-GPU Pods, 64 MIG Glass
    //    Cartridges, and 16 CPU/RAM Mezzanine Volumes (O(1) DrawCalls, ~38k tris!)
    // -------------------------------------------------------------------------
    const socketGeo = registry.track(
      createRoundedBlockGeometry(0.36, 0.078, 0.44, 0.04, 0.015, 2, 2)
    );
    const socketMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrObsidian.map,
        normalMap: pbrObsidian.normalMap,
        normalScale: new THREE.Vector2(0.16, 0.16),
        roughnessMap: pbrObsidian.roughnessMap,
        roughness: 0.4,
        metalness: 0.58,
      })
    );
    const socketsInst = new THREE.InstancedMesh(socketGeo, socketMat, 64);
    socketsInst.castShadow = true;
    socketsInst.receiveShadow = true;
    socketsInst.userData.tvtHeroTarget = true;
    scene.add(socketsInst);

    const fullGpuGeo = registry.track(
      createRoundedBlockGeometry(0.32, 0.68, 0.39, 0.045, 0.026, 3, 2)
    );
    const fullGpuMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrTitanium.map,
        normalMap: pbrTitanium.normalMap,
        normalScale: new THREE.Vector2(0.14, 0.14),
        roughnessMap: pbrTitanium.roughnessMap,
        roughness: 0.24,
        metalness: 0.38,
      })
    );
    const fullGpuInst = new THREE.InstancedMesh(fullGpuGeo, fullGpuMat, 64);
    fullGpuInst.castShadow = true;
    fullGpuInst.userData.tvtHeroTarget = true;
    scene.add(fullGpuInst);

    // Translucent Interlocking MIG Slice Glass Cartridges (Shader #2)
    const migGeo = registry.track(
      createRoundedBlockGeometry(0.31, 0.095, 0.37, 0.038, 0.014, 2, 2)
    );
    const migMat = registry.track(createMigCartridgeGlassMaterial());
    const migInst = new THREE.InstancedMesh(migGeo, migMat, 64);
    migInst.userData.tvtHeroTarget = true;
    scene.add(migInst);

    // Proportional Rear Mezzanine CPU & Host RAM Volume Bars (16 instances: 2 per sled)
    const cpuRamGeo = registry.track(
      createRoundedBlockGeometry(0.84, 0.46, 0.14, 0.032, 0.015, 2, 2)
    );
    const cpuRamMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.28,
        metalness: 0.32,
      })
    );
    const cpuRamInst = new THREE.InstancedMesh(cpuRamGeo, cpuRamMat, 16);
    cpuRamInst.userData.tvtHeroTarget = true;
    scene.add(cpuRamInst);

    // -------------------------------------------------------------------------
    // 6. Live Taint / Toleration Barrier Fields (Shader #3) + Migration Beams
    // -------------------------------------------------------------------------
    const taintMatH100 = registry.track(createTaintBarrierMaterial("#2563eb", "#dc2626"));
    const taintMatB200 = registry.track(createTaintBarrierMaterial("#059669", "#dc2626"));
    const taintGroup = new THREE.Group();
    const taintPanels: Array<{ mesh: THREE.Mesh; azIdx: number; mat: THREE.ShaderMaterial }> = [];

    AZ_PLINTHS.forEach((az, azIdx) => {
      const shieldGeo = registry.track(new THREE.PlaneGeometry(az.w - 0.16, 3.6));
      const mat = azIdx === 1 ? taintMatB200 : taintMatH100;
      const panel = new THREE.Mesh(shieldGeo, mat);
      panel.position.set(az.x, 2.25, az.z + az.d * 0.5 - 0.14);
      panel.userData.tvtIgnoreSightline = true;
      taintGroup.add(panel);
      taintPanels.push({ mesh: panel, azIdx, mat });
    });
    scene.add(taintGroup);

    // Dynamic Cutaway Node-Drain & Pod-Eviction Migration Beams group
    const migrationGroup = new THREE.Group();
    scene.add(migrationGroup);
    const migrationDisposables: THREE.BufferGeometry[] = [];

    const clearMigrationBeams = () => {
      while (migrationGroup.children.length > 0) {
        migrationGroup.remove(migrationGroup.children[0]);
      }
      for (const g of migrationDisposables) g.dispose();
      migrationDisposables.length = 0;
    };

    // -------------------------------------------------------------------------
    // 7. Wave 21C Context-Authentic Datacenter Robotics (Autonomous AGV Sled Shuttle,
    //    Control-Plane Kiosk, Intake Dock, Dual Overhead Gantry Pod-Cranes,
    //    Optical Thermal-Scan Rail, Eviction Beacon & Crown Seal)
    // -------------------------------------------------------------------------
    const livingActors = createLivingClusterActors(registry);
    scene.add(livingActors.root);

    let activityState = createClusterActivityState(
      stateRef.current.activityPhase,
      stateRef.current.autoCycleActivity
    );
    let lastSyncedResetToken = stateRef.current.activityResetToken;
    let lastReportedPhase: ClusterActivityPhaseId = activityState.phase;
    let simTime = 0;

    // Pre-allocated kinematic audio trackers + node lookup map (0 per-frame allocations)
    const initKin = evaluateClusterKinematics(activityState);
    let prevTrolleyX = initKin.trolleyX;
    let prevBridgeZ = initKin.bridgeZ;
    let prevHoistDrop = initKin.hoistDrop;
    let prevAgvX = initKin.agvX;
    let prevAgvLift = initKin.agvLiftHeight;
    let prevCarriedVisible = initKin.carriedPodVisible;
    const nodeLookupMap = new Map<string, NodeAllocationSnapshot>();

    syncTourPhase = (nextPhase: ClusterActivityPhaseId) => {
      activityState = selectActivityPhase(
        activityState,
        nextPhase,
        stateRef.current.autoCycleActivity
      );
      lastReportedPhase = activityState.phase;
      onActivityPhaseChangeRef.current(activityState.phase);
    };

    // Wave 19E: Optional Lazy Dynamic Post-Processing bypassed on SwiftShader & integrated GPUs
    interface LazyPostComposer {
      render(): void;
      setSize(w: number, h: number): void;
      setPixelRatio(dpr: number): void;
      dispose(): void;
    }
    let postComposer: LazyPostComposer | null = null;
    const renderActiveFrame = () => {
      if (postComposer) {
        postComposer.render();
      } else {
        renderer.render(scene, camera);
      }
    };

    // -------------------------------------------------------------------------
    // State -> 3D Scene Synchronization (Zero React setState, Dirty-Checked!)
    // -------------------------------------------------------------------------
    let activeMigrationCount = 0;
    let hoveredNodeId: string | null = null;
    let lastHoveredKey = "";

    const updateInstancesForSledPositions = () => {
      const { nodes: curNodes, isConsolidatedMode: consolidated } = stateRef.current;
      nodeLookupMap.clear();
      for (let i = 0; i < curNodes.length; i++) {
        nodeLookupMap.set(curNodes[i].nodeId, curNodes[i]);
      }

      let migIdx = 0;
      const hiddenMat = scratchMat4.makeScale(0, 0, 0);

      for (let nIdx = 0; nIdx < NODE_ORDER.length; nIdx++) {
        const nodeId = NODE_ORDER[nIdx];
        const snap = nodeLookupMap.get(nodeId);
        const handle = sledHandles.get(nodeId);
        if (!snap || !handle) continue;

        const isOff = snap.powerState === "PoweredDown";
        const isBlackwell = snap.gpuArch === "B200_192GB";
        const isSpot = snap.capacityType === "Spot";
        const isFragmentedTray =
          !consolidated && !isOff && snap.allocatedPhysicalGpus > 0 && snap.gpuUtilizationPct < 75;

        const sxBase = handle.basePos.x;
        const syBase = handle.basePos.y;
        const szBase = handle.basePos.z + handle.currentSlideZ;

        // Rear CPU + RAM proportional bars
        const cpuBarIdx = nIdx * 2;
        const ramBarIdx = nIdx * 2 + 1;
        if (isOff) {
          cpuRamInst.setMatrixAt(cpuBarIdx, hiddenMat);
          cpuRamInst.setMatrixAt(ramBarIdx, hiddenMat);
        } else {
          const cpuScaleY = Math.max(0.12, snap.cpuUtilizationPct / 100);
          const ramScaleY = Math.max(0.12, snap.ramUtilizationPct / 100);
          scratchScale.set(1, cpuScaleY, 1);
          scratchQuat.identity();
          scratchMat4.compose(
            scratchVecA.set(sxBase - 0.46, syBase + 0.16 + 0.23 * cpuScaleY, szBase - 0.68),
            scratchQuat,
            scratchScale
          );
          cpuRamInst.setMatrixAt(cpuBarIdx, scratchMat4);
          cpuRamInst.setColorAt(cpuBarIdx, scratchColor.set(0x2563eb));

          scratchScale.set(1, ramScaleY, 1);
          scratchMat4.compose(
            scratchVecA.set(sxBase + 0.46, syBase + 0.16 + 0.23 * ramScaleY, szBase - 0.68),
            scratchQuat,
            scratchScale
          );
          cpuRamInst.setMatrixAt(ramBarIdx, scratchMat4);
          cpuRamInst.setColorAt(ramBarIdx, scratchColor.set(0x0ea5e9));
        }

        // 8 Physical SXM GPU Sockets + Workload Blocks / MIG Glass Cartridges
        for (let sIdx = 0; sIdx < 8; sIdx++) {
          const instId = nIdx * 8 + sIdx;
          const slot = snap.gpuSlots[sIdx];
          const col = sIdx % 4;
          const row = Math.floor(sIdx / 4);
          const lx = -0.69 + col * 0.46;
          const lz = row === 0 ? -0.22 : 0.34;
          const wx = sxBase + lx;
          const wz = szBase + lz;

          // Socket base always aligned with sliding sled
          scratchScale.set(1, 1, 1);
          scratchQuat.identity();
          scratchMat4.compose(
            scratchVecA.set(wx, syBase + 0.18, wz),
            scratchQuat,
            scratchScale
          );
          socketsInst.setMatrixAt(instId, scratchMat4);
          socketsInst.setColorAt(
            instId,
            scratchColor.set(
              isOff
                ? 0xcbd5e1
                : slot?.mode === "Idle" && isFragmentedTray
                  ? 0xfca5a5
                  : slot?.mode === "Idle"
                    ? 0x94a3b8
                    : 0x334155
            )
          );

          if (isOff || !slot || slot.mode === "Idle") {
            fullGpuInst.setMatrixAt(instId, hiddenMat);
            continue;
          }

          if (slot.mode === "FullGpu") {
            const hScale = isBlackwell ? 1.18 : 0.94;
            scratchScale.set(1, hScale, 1);
            scratchMat4.compose(
              scratchVecA.set(wx, syBase + 0.22 + 0.34 * hScale, wz),
              scratchQuat,
              scratchScale
            );
            fullGpuInst.setMatrixAt(instId, scratchMat4);
            const podHex = isBlackwell ? 0x059669 : isSpot ? 0x0284c7 : 0x2563eb;
            fullGpuInst.setColorAt(instId, scratchColor.set(podHex));
          } else {
            fullGpuInst.setMatrixAt(instId, hiddenMat);
            // Interlocking MIG Glass Cartridges (1g.10gb or 3g.40gb)
            const slices = Math.max(1, slot.usedSlices);
            const is3g = slot.mode === "Mig3g40gb";
            const sliceScaleY = is3g ? 2.45 : 0.92;
            const slicePitch = is3g ? 0.275 : 0.108;
            const isStrandedSingle = !consolidated && slices === 1;

            for (let k = 0; k < slices && migIdx < 64; k++) {
              scratchScale.set(1, sliceScaleY, 1);
              scratchMat4.compose(
                scratchVecA.set(wx, syBase + 0.24 + slicePitch * 0.5 + k * slicePitch, wz),
                scratchQuat,
                scratchScale
              );
              migInst.setMatrixAt(migIdx, scratchMat4);
              const migHex = isStrandedSingle
                ? 0xdc2626
                : is3g
                  ? 0x0891b2
                  : 0xf59e0b;
              migInst.setColorAt(migIdx, scratchColor.set(migHex));
              migIdx += 1;
            }
          }
        }
      }

      // Hide remaining unused MIG cartridge instances cleanly
      for (let i = migIdx; i < 64; i++) {
        migInst.setMatrixAt(i, hiddenMat);
      }

      socketsInst.instanceMatrix.needsUpdate = true;
      if (socketsInst.instanceColor) socketsInst.instanceColor.needsUpdate = true;
      fullGpuInst.instanceMatrix.needsUpdate = true;
      if (fullGpuInst.instanceColor) fullGpuInst.instanceColor.needsUpdate = true;
      migInst.instanceMatrix.needsUpdate = true;
      if (migInst.instanceColor) migInst.instanceColor.needsUpdate = true;
      cpuRamInst.instanceMatrix.needsUpdate = true;
      if (cpuRamInst.instanceColor) cpuRamInst.instanceColor.needsUpdate = true;
    };

    const syncStateToScene = () => {
      const {
        nodes: curNodes,
        selectedNodeId: selId,
        isConsolidatedMode: consolidated,
        showTaintFields: taintOn,
        showHeatmap: heatmapOn,
        drainState: drain,
        lightingPreset: lightMode,
      } = stateRef.current;

      const lightCfg = pmremRig.applyToScene(scene, renderer, lightMode, {
        keyLight,
        rimLight,
        hemiLight,
      });

      (domeMat.uniforms.uZenith.value as THREE.Color).set(lightCfg.zenithHex);
      (domeMat.uniforms.uHorizon.value as THREE.Color).set(lightCfg.horizonHex);
      (domeMat.uniforms.uGround.value as THREE.Color).set(lightCfg.groundHex);
      domeMat.uniforms.uLightMix.value = lightCfg.domeLightMix;
      heatmapMat.uniforms.uLightMix.value = lightCfg.domeLightMix;
      heatmapMat.uniforms.uHeatmapStrength.value = heatmapOn ? (consolidated ? 0.68 : 0.92) : 0.0;
      heatmapMesh.visible = heatmapOn;
      migMat.uniforms.uLightMix.value = lightCfg.domeLightMix;
      curtainMat.emissiveIntensity = lightMode === "twilight" ? 0.55 : 0.14;

      const nodeMap = new Map(curNodes.map((n) => [n.nodeId, n]));
      const utilArr = heatmapMat.uniforms.uNodeUtil.value as number[];
      const fragArr = heatmapMat.uniforms.uNodeFrag.value as number[];
      const powerArr = heatmapMat.uniforms.uNodePower.value as number[];

      let drainBlockedAz = -1;
      if (drain && !drain.drainAllowed && drain.pdbBlockedPods > 0) {
        drainBlockedAz = NODE_COORDS[drain.targetNodeId]?.azIndex ?? -1;
      }

      for (let i = 0; i < NODE_ORDER.length; i++) {
        const nodeId = NODE_ORDER[i];
        const snap = nodeMap.get(nodeId);
        const handle = sledHandles.get(nodeId);
        if (!snap || !handle) continue;

        const isOff = snap.powerState === "PoweredDown";
        const isSelected = nodeId === selId;
        const isBlackwell = snap.gpuArch === "B200_192GB";
        const isSpot = snap.capacityType === "Spot";
        const isDrainingTarget = drain?.targetNodeId === nodeId;
        const isFragmented =
          !consolidated && !isOff && snap.allocatedPhysicalGpus > 0 && snap.gpuUtilizationPct < 75;

        // Slide selected or draining sled physically out on telescoping rails!
        handle.targetSlideZ = isSelected || isDrainingTarget ? 0.88 : 0.0;
        handle.selectionRing.visible = isSelected;

        // Frosted standby glass look for Karpenter powered-down nodes
        handle.chassisMat.transparent = isOff;
        handle.chassisMat.opacity = isOff ? 0.36 : 1.0;
        handle.chassisMat.color.set(
          isOff
            ? 0xdce6f2
            : isSelected
              ? 0xffffff
              : lightMode === "twilight"
                ? 0xcbd5e1
                : 0xf1f5f9
        );
        handle.chassisMat.needsUpdate = true;

        handle.pcbMat.transparent = isOff;
        handle.pcbMat.opacity = isOff ? 0.25 : 1.0;
        handle.pcbMat.needsUpdate = true;

        const bezelHex = isOff
          ? 0x94a3b8
          : isDrainingTarget && drain && !drain.drainAllowed
            ? 0xdc2626
            : isFragmented
              ? 0xdc2626
              : isSpot
                ? 0xd97706
                : isBlackwell
                  ? 0x059669
                  : 0x2563eb;
        handle.bezelMat.color.set(bezelHex);
        handle.bezelMat.emissive.set(bezelHex);
        handle.bezelMat.emissiveIntensity = isOff ? 0.1 : 1.15;

        utilArr[i] = isOff ? 0 : snap.gpuUtilizationPct / 100;
        fragArr[i] = isOff
          ? 0
          : snap.allocatedPhysicalGpus > 0
            ? Math.max(0, (snap.totalGpus - snap.effectiveUsedGpus) / snap.totalGpus) *
              (consolidated ? 0.45 : 1.15)
            : 0;
        powerArr[i] = isOff ? 0 : 1;
      }

      // Taint/Toleration & PDB Quorum Barrier Fields
      taintGroup.visible = taintOn || drainBlockedAz >= 0;
      for (const tp of taintPanels) {
        const isBlockedAz = tp.azIdx === drainBlockedAz;
        tp.mesh.visible = taintOn || isBlockedAz;
        tp.mat.uniforms.uAlertLevel.value = isBlockedAz ? 1.0 : consolidated ? 0.0 : 0.42;
        tp.mat.uniforms.uOpacity.value = isBlockedAz
          ? 0.48
          : taintOn
            ? lightMode === "twilight"
              ? 0.24
              : 0.14
            : 0.0;
      }

      nvLinkRailMatAzure.uniforms.uAlertMix.value = consolidated ? 0.0 : 0.35;
      nvLinkRailMatEmerald.uniforms.uAlertMix.value = consolidated ? 0.0 : 0.2;

      // Cutaway Node-Drain & Pod-Eviction Migration Beams
      clearMigrationBeams();
      activeMigrationCount = 0;
      if (drain && drain.drainAllowed && drain.migrationRoutes.length > 0) {
        const distinctRoutes = new Map<string, { from: string; to: string; count: number }>();
        for (const r of drain.migrationRoutes) {
          if (!r.rescheduled || !r.toNodeId) continue;
          const key = `${r.fromNodeId}->${r.toNodeId}`;
          const prev = distinctRoutes.get(key);
          if (prev) prev.count += 1;
          else distinctRoutes.set(key, { from: r.fromNodeId, to: r.toNodeId, count: 1 });
        }

        let arcIdx = 0;
        for (const route of distinctRoutes.values()) {
          const fromC = NODE_COORDS[route.from];
          const toC = NODE_COORDS[route.to];
          if (!fromC || !toC) continue;
          const beamCount = Math.min(3, route.count);
          for (let b = 0; b < beamCount; b++) {
            const zLift = 0.85 + b * 0.26;
            const yArc = Math.max(fromC.y, toC.y) + 1.55 + b * 0.32 + arcIdx * 0.15;
            const p0 = new THREE.Vector3(fromC.x, fromC.y + 0.45, fromC.z + 0.85);
            const p1 = new THREE.Vector3(
              (fromC.x + toC.x) * 0.5,
              yArc,
              Math.max(fromC.z, toC.z) + zLift
            );
            const p2 = new THREE.Vector3(toC.x, toC.y + 0.45, toC.z + 0.35);
            const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
            const geo = new THREE.TubeGeometry(curve, 28, 0.048, 8, false);
            migrationDisposables.push(geo);
            const arcMesh = new THREE.Mesh(geo, migrationArcMat);
            arcMesh.userData.tvtIgnoreSightline = true;
            migrationGroup.add(arcMesh);
            activeMigrationCount += 1;
          }
          arcIdx += 1;
        }
      }

      // Sync Wave 18 Living World Activity Director & Lighting Mode
      const {
        activityPhase: nextPhase,
        activityResetToken: nextResetToken,
        autoCycleActivity: nextAutoCycle,
      } = stateRef.current;

      if (nextResetToken !== lastSyncedResetToken) {
        lastSyncedResetToken = nextResetToken;
        activityState = selectActivityPhase(activityState, nextPhase, nextAutoCycle);
        lastReportedPhase = activityState.phase;
        audioEngineRef.current?.playPhaseCue(activityState.phase);
      } else if (activityState.phase !== nextPhase) {
        activityState = selectActivityPhase(activityState, nextPhase, nextAutoCycle);
        lastReportedPhase = activityState.phase;
      }
      if (activityState.autoCycle !== nextAutoCycle) {
        activityState = toggleActivityAutoCycle(activityState, nextAutoCycle);
      }

      livingActors.setDarkMode(lightMode === "twilight");
      livingActors.update(evaluateClusterKinematics(activityState), simTime, 0.016);

      // Snap sleds immediately on initial sync if distance is tiny or refresh instances
      updateInstancesForSledPositions();

      // Rule 7: refresh hover callout subtitle dynamically on state changes
      lastHoveredKey = "";

      if (!renderer.shadowMap.autoUpdate) {
        renderer.shadowMap.needsUpdate = true;
      }
      renderActiveFrame();
    };

    syncSceneRef.current = syncStateToScene;
    syncStateToScene();

    // Immediately seat initial selected sled slide-out so T=0 hero shows slid-out MIG cartridges!
    const initSled = sledHandles.get(stateRef.current.selectedNodeId);
    if (initSled) {
      initSled.currentSlideZ = initSled.targetSlideZ;
      initSled.group.position.z = initSled.basePos.z + initSled.currentSlideZ;
      updateInstancesForSledPositions();
    }

    // -------------------------------------------------------------------------
    // Pointer Raycasting (Click to slide-out sled + Hover-only single callout pin)
    // -------------------------------------------------------------------------
    let pointerDownPos = { x: 0, y: 0 };

    const pickNodeUnderPointer = (ev: PointerEvent): string | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      scratchPtr.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      scratchPtr.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      scratchRay.setFromCamera(scratchPtr, camera);
      const hits = scratchRay.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData?.nodeId;
        if (typeof hitId === "string") return hitId;
      }
      return null;
    };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const hitNode = pickNodeUnderPointer(ev);
      if (hitNode) {
        onSelectRef.current(hitNode);
      }
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const hitNode = pickNodeUnderPointer(ev);
      hoveredNodeId = hitNode;
      canvas.style.cursor = hitNode ? "pointer" : "grab";
    };

    const handlePointerLeave = () => {
      hoveredNodeId = null;
      if (calloutRef.current) {
        calloutRef.current.style.opacity = "0";
      }
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointerup", handlePointerUp);
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerleave", handlePointerLeave);

    // -------------------------------------------------------------------------
    // ResizeObserver (Rule 0.1: setSize(w, h, false) + CSS 100%)
    // -------------------------------------------------------------------------
    let viewportW = width;
    let viewportH = height;
    const resizeObserver = new ResizeObserver(() => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width || container.clientWidth || 960));
      const h = Math.max(320, Math.floor(rect.height || container.clientHeight || 620));
      if (w === viewportW && h === viewportH) return;
      viewportW = w;
      viewportH = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const nextDpr = Math.min(window.devicePixelRatio || 1, tierProfile.maxDpr);
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(w, h, false);
      if (postComposer) {
        postComposer.setPixelRatio(nextDpr);
        postComposer.setSize(w, h);
      }
      if (!renderer.shadowMap.autoUpdate) {
        renderer.shadowMap.needsUpdate = true;
      }
      renderActiveFrame();
    });
    resizeObserver.observe(container);

    // -------------------------------------------------------------------------
    // Main Lifecycle Loop (Zero rAF setState, SwiftShader setTimeout yield,
    // WebGL2 fenceSync, UnifiedPerfClock, Rule 13 5-ray Sightline telemetry)
    // -------------------------------------------------------------------------
    const reducedMotionMq =
      typeof window !== "undefined"
        ? window.matchMedia?.("(prefers-reduced-motion: reduce)")
        : null;
    let reducedMotion = reducedMotionMq?.matches ?? false;
    const onReducedChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
    };
    reducedMotionMq?.addEventListener?.("change", onReducedChange);

    let isDisposed = false;

    // Lazy dynamic post-processing strictly gated to discrete GPUs (bypassed on SwiftShader & integrated GPUs)
    if (tierProfile.allowPostProcessing && !isSoftware) {
      void Promise.all([
        import("three/examples/jsm/postprocessing/EffectComposer.js"),
        import("three/examples/jsm/postprocessing/RenderPass.js"),
        import("three/examples/jsm/postprocessing/UnrealBloomPass.js"),
        import("three/examples/jsm/postprocessing/OutputPass.js"),
      ])
        .then(([{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }]) => {
          if (isDisposed) return;
          const nextComposer = new EffectComposer(renderer);
          nextComposer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tierProfile.maxDpr));
          nextComposer.setSize(viewportW, viewportH);
          nextComposer.addPass(new RenderPass(scene, camera));
          nextComposer.addPass(
            new UnrealBloomPass(
              new THREE.Vector2(viewportW, viewportH),
              0.14,
              0.26,
              0.92
            )
          );
          nextComposer.addPass(new OutputPass());
          postComposer = nextComposer;
        })
        .catch(() => {
          postComposer = null;
        });
    }
    let isTabHidden = typeof document !== "undefined" ? document.hidden : false;
    let isInViewport = true;
    let isBgWebglPaused = false;
    let rafId: number | null = null;
    let swTimerId: number | null = null;
    let lastTickMs = performance.now();
    let frameCounter = 0;

    const updateHoverCalloutDirectDom = () => {
      const el = calloutRef.current;
      if (!el) return;
      if (!hoveredNodeId) {
        el.style.opacity = "0";
        return;
      }
      const handle = sledHandles.get(hoveredNodeId);
      const snap = stateRef.current.nodes.find((n) => n.nodeId === hoveredNodeId);
      if (!handle || !snap) {
        el.style.opacity = "0";
        return;
      }

      scratchVecA.set(
        handle.basePos.x,
        handle.basePos.y + 0.72,
        handle.basePos.z + handle.currentSlideZ + 0.55
      );
      scratchVecA.project(camera);
      if (scratchVecA.z > 1 || scratchVecA.z < -1) {
        el.style.opacity = "0";
        return;
      }

      const sx = Math.min(Math.max((scratchVecA.x * 0.5 + 0.5) * viewportW + 14, 12), viewportW - 220);
      const sy = Math.min(Math.max((-scratchVecA.y * 0.5 + 0.5) * viewportH - 52, 12), viewportH - 72);
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      el.style.opacity = "1";

      const key = `${snap.nodeId}|${snap.powerState}|${snap.gpuUtilizationPct}|${snap.capacityType}|${snap.hourlyCostUsd}|${stateRef.current.isConsolidatedMode}`;
      if (key !== lastHoveredKey) {
        lastHoveredKey = key;
        if (calloutTitleRef.current) {
          calloutTitleRef.current.textContent = `${snap.nodeId.toUpperCase()} (${snap.instanceType})`;
        }
        if (calloutSubRef.current) {
          calloutSubRef.current.textContent =
            snap.powerState === "PoweredDown"
              ? "Karpenter Standby · $0.00/hr"
              : `GPU ${snap.gpuUtilizationPct.toFixed(0)}% · ${snap.capacityType} · $${snap.hourlyCostUsd.toFixed(2)}/hr`;
        }
        if (calloutBadgeRef.current) {
          calloutBadgeRef.current.textContent =
            snap.powerState === "PoweredDown" ? "OFF" : snap.zone.toUpperCase();
        }
      }
    };

    const publishLiveMetrics = () => {
      const { displayedFps, displayedMs } = perfClock.snapshot();
      const los = evaluateHeroLineOfSight(
        camera,
        scene,
        [-1.36, 1.95, -0.2],
        2.1,
        scratchRay,
        scratchVecA,
        scratchVecB,
        scratchVecC,
        scratchVecD
      );
      const metrics = inspectSceneTelemetry(scene, renderer, {
        hasRaycast: true,
        renderTier: tierProfile.tier,
        fpsRolling: displayedFps,
        cpuRenderMs: displayedMs,
        heroLineOfSightRatio: los.ratio,
        heroLineOfSightClear: los.clear,
        disposed: isDisposed,
      });
      publishStageMetrics(metrics);
    };

    const scheduleNext = () => {
      if (isDisposed || isTabHidden || !isInViewport || isBgWebglPaused) return;
      if (isSoftware && frameCounter >= 4) {
        // Rule 11: Yield cleanly via setTimeout between paced SwiftShader frames so Chromium compositor never stalls
        if (swTimerId === null) {
          swTimerId = window.setTimeout(() => {
            swTimerId = null;
            if (!isDisposed && !isTabHidden && isInViewport && !isBgWebglPaused && rafId === null) {
              rafId = requestAnimationFrame(tick);
            }
          }, tierProfile.minFrameIntervalMs);
        }
      } else if (rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const tick = (nowMs: number) => {
      rafId = null;
      if (isDisposed || isTabHidden || !isInViewport || isBgWebglPaused) return;

      if (isSoftware && frameCounter > 4 && !fencePacer.isReadyForNextFrame()) {
        scheduleNext();
        return;
      }

      const rawDt = Math.max(0, (nowMs - lastTickMs) * 0.001);
      lastTickMs = nowMs;
      const dt = Math.min(rawDt, 0.05);
      const { cameraPreset: curPreset, selectedNodeId: curSel, autoOrbit: curOrbit, isPlaying: playing } =
        stateRef.current;

      const effectiveDt = dt * (reducedMotion ? 0.15 : 1.0);
      if (playing) {
        simTime += effectiveDt;
      }

      // Advance Wave 18 Living World Activity Director & 3D Actors (zero per-frame allocations)
      activityState = stepClusterActivity(activityState, effectiveDt, playing);
      if (activityState.phase !== lastReportedPhase) {
        lastReportedPhase = activityState.phase;
        onActivityPhaseChangeRef.current(activityState.phase);
        audioEngineRef.current?.playPhaseCue(activityState.phase);
      }
      const kin = evaluateClusterKinematics(activityState);
      livingActors.update(kin, simTime, dt);

      // Wave 19E + 21C: Drive opt-in procedural K8s dual-crane & AGV lift servo + magnetic lock clicks
      const safeDt = Math.max(dt, 0.016);
      const planarSpeed =
        (Math.hypot(kin.trolleyX - prevTrolleyX, kin.bridgeZ - prevBridgeZ) +
          Math.abs(kin.agvX - prevAgvX) * 0.45) /
        safeDt;
      const hoistSpeed =
        (Math.abs(kin.hoistDrop - prevHoistDrop) +
          Math.abs(kin.agvLiftHeight - prevAgvLift) * 0.6) /
        safeDt;
      audioEngineRef.current?.updateCraneMotion(planarSpeed * 0.45, hoistSpeed * 0.55, playing);
      if (playing && kin.carriedPodVisible !== prevCarriedVisible) {
        audioEngineRef.current?.playMagneticLockClick(kin.carriedPodVisible ? "grab" : "seat");
      }
      prevTrolleyX = kin.trolleyX;
      prevBridgeZ = kin.bridgeZ;
      prevHoistDrop = kin.hoistDrop;
      prevAgvX = kin.agvX;
      prevAgvLift = kin.agvLiftHeight;
      prevCarriedVisible = kin.carriedPodVisible;

      if (curPreset !== lastPreset || (curPreset !== "HERO" && curPreset !== "TOPDOWN" && curSel !== lastSelectedForCam)) {
        lastPreset = curPreset;
        lastSelectedForCam = curSel;
        cancelActiveTourIfNeeded();
        const nextView = computeCameraView(curPreset, curSel);
        desiredCamPos.set(...nextView.pos);
        desiredTarget.set(...nextView.target);
        camTransitioning = true;
      }

      if (tourState.active) {
        const tourStep = stepGuidedTour(tourState, rawDt, playing);
        tourState = tourStep.state;
        if (tourStep.stopChanged) {
          syncTourPhase?.(tourStep.currentStop.syncedPhase);
          audioEngineRef.current?.playTourStopCue(tourStep.currentStop.index);
          onTourStateChangeRef.current(true, tourStep.currentStop.index);
        }
        evaluateGuidedTourPose(tourState, tourPosOut, tourTargetOut, reducedMotion);
        camera.position.set(tourPosOut[0], tourPosOut[1], tourPosOut[2]);
        controls.target.set(tourTargetOut[0], tourTargetOut[1], tourTargetOut[2]);
      } else if (camTransitioning) {
        const camAlpha = reducedMotion ? 1 : 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(desiredCamPos, camAlpha);
        controls.target.lerp(desiredTarget, camAlpha);
        if (
          camera.position.distanceToSquared(desiredCamPos) < 0.0005 &&
          controls.target.distanceToSquared(desiredTarget) < 0.0005
        ) {
          camera.position.copy(desiredCamPos);
          controls.target.copy(desiredTarget);
          camTransitioning = false;
        }
      }

      controls.autoRotate = !tourState.active && curOrbit && playing && !reducedMotion;
      controls.autoRotateSpeed = 0.65;
      controls.update();

      // Smooth exponential sled slide-out damping
      let anySledMoved = false;
      const sledAlpha = reducedMotion ? 1 : 1 - Math.exp(-9.0 * dt);
      for (const handle of sledHandles.values()) {
        const deltaZ = handle.targetSlideZ - handle.currentSlideZ;
        if (Math.abs(deltaZ) > 0.0015) {
          handle.currentSlideZ += deltaZ * sledAlpha;
          handle.group.position.z = handle.basePos.z + handle.currentSlideZ;
          anySledMoved = true;
        } else if (handle.currentSlideZ !== handle.targetSlideZ) {
          handle.currentSlideZ = handle.targetSlideZ;
          handle.group.position.z = handle.basePos.z + handle.currentSlideZ;
          anySledMoved = true;
        }
      }
      if (anySledMoved) {
        updateInstancesForSledPositions();
        if (!renderer.shadowMap.autoUpdate) {
          renderer.shadowMap.needsUpdate = true;
        }
      }

      // Update GLSL shader time uniforms (zero allocations)
      nvLinkRailMatAzure.uniforms.uTime.value = simTime;
      nvLinkRailMatEmerald.uniforms.uTime.value = simTime;
      if (activeMigrationCount > 0) {
        migrationArcMat.uniforms.uTime.value = simTime;
      }
      migMat.uniforms.uTime.value = simTime;
      taintMatH100.uniforms.uTime.value = simTime;
      taintMatB200.uniforms.uTime.value = simTime;
      heatmapMat.uniforms.uTime.value = simTime;

      // Measure actual CPU work around renderer.render() (Rule 3 + Rule 14)
      const renderStart = performance.now();
      renderActiveFrame();
      const cpuRenderMs = performance.now() - renderStart;

      if (isSoftware) {
        fencePacer.markFrameSubmitted();
      }

      perfClock.recordCpuRenderMs(cpuRenderMs);
      frameCounter += 1;

      // Direct DOM ref telemetry update (Rule 9: ZERO React setState inside rAF!)
      if (fpsRef.current && (frameCounter === 4 || frameCounter % 3 === 0)) {
        fpsRef.current.textContent = perfClock.formatPill(tierProfile.tier, !playing);
      }
      updateHoverCalloutDirectDom();

      if (
        frameCounter === 1 ||
        frameCounter === 4 ||
        frameCounter === 8 ||
        frameCounter % 15 === 0
      ) {
        publishLiveMetrics();
      }

      scheduleNext();
    };

    const handleVisibility = () => {
      isTabHidden = document.hidden;
      audioEngineRef.current?.setSilenceReason("tab-hidden", isTabHidden);
      if (!isTabHidden && isInViewport && !isBgWebglPaused) {
        lastTickMs = performance.now();
        scheduleNext();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    const handlePauseBgWebgl = (ev: Event) => {
      const customEv = ev as CustomEvent<{ paused?: boolean } | boolean | undefined>;
      const detail = customEv.detail;
      isBgWebglPaused =
        typeof detail === "boolean"
          ? detail
          : typeof detail === "object" && detail !== null && typeof detail.paused === "boolean"
            ? detail.paused
            : !isBgWebglPaused;
      audioEngineRef.current?.setSilenceReason("bg-webgl", isBgWebglPaused);
      if (!isBgWebglPaused && !isTabHidden && isInViewport) {
        lastTickMs = performance.now();
        scheduleNext();
      }
    };
    window.addEventListener("tvt:pause-bg-webgl", handlePauseBgWebgl);

    let intersectionObs: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      intersectionObs = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInViewport = entry.isIntersecting;
          if (isInViewport && !isTabHidden && !isBgWebglPaused) {
            lastTickMs = performance.now();
            scheduleNext();
          }
        },
        { threshold: 0.05 }
      );
      intersectionObs.observe(container);
    }

    // Immediate first paint + start loop
    lastTickMs = performance.now();
    rafId = requestAnimationFrame(tick);

    return () => {
      isDisposed = true;
      controlsApiRef.current = null;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (swTimerId !== null) window.clearTimeout(swTimerId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("tvt:pause-bg-webgl", handlePauseBgWebgl);
      reducedMotionMq?.removeEventListener?.("change", onReducedChange);
      intersectionObs?.disconnect();
      resizeObserver.disconnect();
      canvas.removeEventListener("wheel", handleCanvasWheel);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      controls.dispose();
      clearMigrationBeams();
      postComposer?.dispose();
      postComposer = null;
      fencePacer.dispose();
      registry.disposeAll();
      renderer.dispose();
      container.replaceChildren();
      publishLiveMetrics();
    };
  }, [fpsRef, controlsApiRef, audioEngineRef]);

  useEffect(() => {
    syncSceneRef.current?.();
  }, [
    nodes,
    selectedNodeId,
    isConsolidatedMode,
    showTaintFields,
    showHeatmap,
    drainState,
    lightingPreset,
    cameraPreset,
    activityPhase,
    activityResetToken,
    autoCycleActivity,
  ]);

  if (webglFailed) {
    return (
      <div className="scene-fallback">
        <div className="scene-fallback-title">{fallbackTitle}</div>
        <div className="fallback-node-grid">
          {nodes.map((node) => (
            <button
              key={node.nodeId}
              type="button"
              className={`fallback-node-btn ${node.nodeId === selectedNodeId ? "selected" : ""}`}
              onClick={() => onSelectNode(node.nodeId)}
            >
              <strong className="mono">{node.nodeId}</strong>
              <span className="mono">
                {node.powerState === "PoweredDown"
                  ? "STANDBY"
                  : `${node.gpuUtilizationPct.toFixed(0)}% GPU`}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="scene-canvas-host">
      <div ref={mountRef} className="scene-webgl-mount" />
      <div
        ref={calloutRef}
        className="scene-hover-callout"
        aria-hidden="true"
        style={{ opacity: 0 }}
      >
        <div className="callout-head">
          <div ref={calloutTitleRef} className="callout-title mono" />
          <span ref={calloutBadgeRef} className="callout-badge mono" />
        </div>
        <div ref={calloutSubRef} className="callout-sub mono" />
      </div>
    </div>
  );
}
