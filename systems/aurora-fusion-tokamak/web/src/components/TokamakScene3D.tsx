import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type {
  PlasmaSimulationParams,
  PlasmaSimulationResult,
} from "../engine/tokamakPhysics";
import {
  TokamakWebGpuComputeRunner,
  detectComputeBackend,
  seedTokamakParticleBuffer,
  stepTokamakParticlesInPlace,
} from "../engine/tokamakComputeBridge";
import type { Locale, TranslationCatalog } from "../i18n/translations";
import {
  TokamakActivityDirector,
  type TokamakActivityPhaseId,
} from "../engines/tokamakActivityDirector";
import type { TokamakAudioFoley } from "../engines/tokamakAudioFoley";
import {
  TokamakGuidedTourController,
  type TokamakTourStopId,
} from "../engines/tokamakGuidedTour";
import { LivingTokamakActorsRig } from "../graphics/livingTokamakActors";
import { ObsidianLabPMREM } from "../graphics/proceduralPmrem";
import {
  createArchitecturalConcretePbr,
  createBrushedMetalPbr,
  createDiagnosticDeckPbr,
  createFirstWallBlanketPbr,
  createGalleryGlazingPbr,
} from "../graphics/proceduralPbrFoundry";
import { StudioStageRuntime, dampValue } from "../graphics/studioStageRuntime";
import { HoverCalloutManager, type CalloutAnchor } from "../graphics/spatialToolsOverlay";
import {
  createBioshieldDomeMaterial,
  createCryostatPocheMaterial,
  createTokamakMhdPlasmaMaterial,
  createTungstenDivertorMaterial,
  createVolumetricFieldMaterial,
} from "../graphics/tokamakShaders";

export type CameraPreset = "HERO" | "POLOIDAL" | "DIVERTOR" | "NBI_TOP";
export type VisualPhysicsMode = "BURN" | "FLUX_SURFACES" | "ELM_INSTABILITY" | "MGI_QUENCH";
export type HallLightingPreset = "CADARACHE_BURN" | "HALL_INSPECTION" | "CRYO_QUENCH";
export type PickableComponentId = "plasma" | "mgi_valve" | "divertor" | "nbi_port" | "tf_coils";

export interface TokamakHallCutawayState {
  showLuminaireRing: boolean;
  showOverheadRings: boolean;
  showCryoTopLid: boolean;
  shellRotationY: number;
}

const BASE_CUTAWAY_WINDOW_PHI = Math.PI * 0.2; // Midpoint of [-0.05*PI, +0.45*PI] (+36 deg Hero window)

/**
 * Pure Wave 22 directional 360° cutaway for ITER Cadarache Bioshield Hall & Cryostat Shell:
 * - Rotates the 270° architectural poché cutaway shell so its 90° open window ALWAYS faces the camera
 *   around the full 360° orbit whenever `cryostatCutaway` is enabled (never hides the burning plasma behind a steel drum!).
 * - Hides overhead luminaire/crane rings & cryostat top lid during steep overhead inspection.
 */
export function computeTokamakHallCutaway(
  camX: number,
  camY: number,
  camZ: number,
  cryostatCutaway: boolean,
  out: TokamakHallCutawayState = {
    showLuminaireRing: true,
    showOverheadRings: true,
    showCryoTopLid: true,
    shellRotationY: 0,
  },
): TokamakHallCutawayState {
  out.showLuminaireRing = camY < 6.4;
  out.showOverheadRings = camY < 7.2;
  out.showCryoTopLid = !(cryostatCutaway && camY >= 7.8);
  if (cryostatCutaway && Math.hypot(camX, camZ) > 0.25) {
    const camPhi = Math.atan2(camZ, camX);
    out.shellRotationY = BASE_CUTAWAY_WINDOW_PHI - camPhi;
  } else {
    out.shellRotationY = 0;
  }
  return out;
}

export interface TokamakOrbitClampResult {
  camX: number;
  camY: number;
  camZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

/**
 * Pure Wave 22 Bioshield Pit & Floor Clearance Guard:
 * keeps OrbitControls pan target centered in the reactor pit and ensures camera never clips
 * outside the 15.4m concrete bioshield pilasters or beneath the y=-3.35m diagnostic floor deck.
 */
export function clampTokamakOrbitCamera(
  camX: number,
  camY: number,
  camZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  out: TokamakOrbitClampResult = {
    camX: 0,
    camY: 0,
    camZ: 0,
    targetX: 0,
    targetY: 0,
    targetZ: 0,
  },
): TokamakOrbitClampResult {
  out.targetX = Math.max(-4.2, Math.min(4.2, targetX)) || 0;
  out.targetY = Math.max(-2.4, Math.min(3.6, targetY)) || 0;
  out.targetZ = Math.max(-4.2, Math.min(4.2, targetZ)) || 0;

  const maxPitR = 14.35;
  const horizR = Math.hypot(camX, camZ);
  if (horizR > maxPitR && horizR > 1e-5) {
    const scale = maxPitR / horizR;
    out.camX = camX * scale;
    out.camZ = camZ * scale;
  } else {
    out.camX = camX;
    out.camZ = camZ;
  }
  out.camY = Math.max(-2.55, Math.min(13.8, camY));
  return out;
}

interface TokamakScene3DProps {
  params: PlasmaSimulationParams;
  result: PlasmaSimulationResult;
  cameraPreset: CameraPreset;
  visualMode: VisualPhysicsMode;
  lightingPreset: HallLightingPreset;
  cryostatCutaway: boolean;
  isPlaying: boolean;
  resetCameraToken: number;
  zoomStepToken?: number;
  zoomStepDir?: number;
  activityPhase?: TokamakActivityPhaseId;
  autoCycle?: boolean;
  tourActive?: boolean;
  locale?: Locale;
  onActivityPhaseChange?: (phase: TokamakActivityPhaseId) => void;
  onTourActiveChange?: (active: boolean) => void;
  onTourStopChange?: (stopId: TokamakTourStopId) => void;
  audioFoleyRef?: React.RefObject<TokamakAudioFoley | null>;
  fpsRef?: React.RefObject<HTMLSpanElement | null>;
  computeBadgeRef?: React.RefObject<HTMLSpanElement | null>;
  onPickComponent?: (id: PickableComponentId) => void;
  t: TranslationCatalog;
}

/** Procedural soft radial-gradient baked contact shadow texture (zero dynamic shadow-pass overhead on SW!) */
function createBakedContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
    grad.addColorStop(0.0, "rgba(4, 2, 10, 0.88)");
    grad.addColorStop(0.62, "rgba(6, 3, 14, 0.68)");
    grad.addColorStop(0.86, "rgba(8, 4, 18, 0.28)");
    grad.addColorStop(1.0, "rgba(8, 4, 18, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

const MAJOR_SCALE = 3.15;
const NUM_TF_COILS = 18;
const NUM_DIVERTOR_CASSETTES = 54;
// 270 deg solid sector aligned opposite hero camera at (+X, +Z) -> phi_cam ~ +36 deg
// Open 90 deg cutaway window spans phi in [-9 deg, +81 deg] (-0.05*PI .. +0.45*PI)
const VV_PHI_START = Math.PI * 0.45;
const VV_PHI_LEN = Math.PI * 1.5;
const VV_PHI_END = VV_PHI_START + VV_PHI_LEN;
const CRYO_THETA_START = Math.PI * 0.55;
const CRYO_THETA_LEN = Math.PI * 1.5;
const LID_ANGLE_START = Math.PI * 0.05;

/** Build Miller D-shaped parametric torus geometry with explicit aPhi/aTheta shader attributes */
function buildMillerPlasmaGeometry(
  majorR: number,
  minorA: number,
  kappa: number,
  delta: number,
  radialScale: number,
  toroidalSegs: number,
  poloidalSegs: number,
  phiStart = 0,
  phiLength = Math.PI * 2,
): THREE.BufferGeometry {
  const vertCount = (toroidalSegs + 1) * (poloidalSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const aPhi = new Float32Array(vertCount);
  const aTheta = new Float32Array(vertCount);
  const indices: number[] = [];

  const a = minorA * radialScale;
  const asinDelta = Math.asin(Math.min(0.88, delta));

  let ptr = 0;
  for (let i = 0; i <= toroidalSegs; i++) {
    const u = i / toroidalSegs;
    const phi = phiStart + u * phiLength;
    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);

    for (let j = 0; j <= poloidalSegs; j++) {
      const v = j / poloidalSegs;
      const theta = v * Math.PI * 2;
      const sinT = Math.sin(theta);
      const rLocal = majorR + a * Math.cos(theta + asinDelta * sinT);
      let yLocal = kappa * a * sinT;
      if (sinT < -0.65) {
        const pull = Math.pow((-sinT - 0.65) / 0.35, 1.55);
        yLocal -= 0.14 * a * pull;
      }

      const idx3 = ptr * 3;
      positions[idx3] = rLocal * cosPhi;
      positions[idx3 + 1] = yLocal;
      positions[idx3 + 2] = rLocal * sinPhi;

      const idx2 = ptr * 2;
      uvs[idx2] = u * 6.0;
      uvs[idx2 + 1] = v * 2.0;

      aPhi[ptr] = phi;
      aTheta[ptr] = theta;
      ptr++;
    }
  }

  const stride = poloidalSegs + 1;
  for (let i = 0; i < toroidalSegs; i++) {
    for (let j = 0; j < poloidalSegs; j++) {
      const aIdx = i * stride + j;
      const bIdx = (i + 1) * stride + j;
      const cIdx = (i + 1) * stride + (j + 1);
      const dIdx = i * stride + (j + 1);
      indices.push(aIdx, bIdx, dIdx);
      indices.push(bIdx, cIdx, dIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("aPhi", new THREE.BufferAttribute(aPhi, 1));
  geo.setAttribute("aTheta", new THREE.BufferAttribute(aTheta, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a single canonical Princeton-D TF Coil geometry in the XY plane (instanced 18x around Y) */
function buildSingleDCoilGeometry(
  majorR: number,
  minorA: number,
  kappa: number,
  delta: number,
  tubeRadius: number,
  tubularSegs: number,
  radialSegs: number,
  scale = 1.0,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const coilA = minorA * 1.44 * scale;
  const coilKappa = kappa * 1.14;
  const asinDelta = Math.asin(Math.min(0.85, delta * 1.08));
  const steps = 36;

  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const sinT = Math.sin(theta);
    let r = majorR + coilA * Math.cos(theta + asinDelta * sinT);
    const minInnerR = Math.max(0.92, majorR - coilA * 0.85);
    if (r < minInnerR) r = minInnerR;
    const y = coilKappa * coilA * sinT;
    pts.push(new THREE.Vector3(r, y, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal", 0.35);
  return new THREE.TubeGeometry(curve, tubularSegs, tubeRadius, radialSegs, true);
}

/** Build a solid annular D-shaped poché end-cap ring at phiAngle closing the 270 deg vacuum vessel wall */
function buildVacuumVesselPocheCap(
  majorR: number,
  minorA: number,
  kappa: number,
  delta: number,
  phiAngle: number,
): THREE.BufferGeometry {
  const segs = 40;
  const asinDelta = Math.asin(Math.min(0.85, delta));
  const cosPhi = Math.cos(phiAngle);
  const sinPhi = Math.sin(phiAngle);
  const innerScale = 1.18;
  const outerScale = 1.34;

  const positions = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const frac = i / segs;
    const theta = frac * Math.PI * 2;
    const sinT = Math.sin(theta);
    const cosShift = Math.cos(theta + asinDelta * sinT);

    const rIn = majorR + minorA * innerScale * cosShift;
    const yIn = kappa * minorA * innerScale * sinT;
    const rOut = majorR + minorA * outerScale * cosShift;
    const yOut = kappa * minorA * outerScale * sinT;

    const base = i * 2;
    positions[base * 3] = rIn * cosPhi;
    positions[base * 3 + 1] = yIn;
    positions[base * 3 + 2] = rIn * sinPhi;
    uvs[base * 2] = frac;
    uvs[base * 2 + 1] = 0.0;

    positions[(base + 1) * 3] = rOut * cosPhi;
    positions[(base + 1) * 3 + 1] = yOut;
    positions[(base + 1) * 3 + 2] = rOut * sinPhi;
    uvs[(base + 1) * 2] = frac;
    uvs[(base + 1) * 2 + 1] = 1.0;

    if (i < segs) {
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a sculpted V-shaped ITER Tungsten Divertor Cassette block geometry (instanced 54x around lower X-point) */
function buildDivertorCassetteGeometry(bevelEnabled = true): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.52, 0.34);
  shape.lineTo(-0.36, -0.22);
  shape.lineTo(-0.14, -0.28);
  shape.lineTo(0.0, -0.08);
  shape.lineTo(0.14, -0.28);
  shape.lineTo(0.38, -0.22);
  shape.lineTo(0.54, 0.36);
  shape.lineTo(0.64, 0.30);
  shape.lineTo(0.46, -0.34);
  shape.lineTo(-0.44, -0.34);
  shape.lineTo(-0.62, 0.28);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.02,
    bevelThickness: 0.02,
  });
  geo.translate(0, 0, -0.12);
  geo.computeVertexNormals();
  return geo;
}

/** Pack all 4 helical magnetic field lines into ONE pre-allocated LineSegments vertex buffer */
function writeHelicalFieldSegments(
  out: Float32Array,
  majorR: number,
  minorA: number,
  kappa: number,
  delta: number,
  q95: number,
  segsPerLine: number,
): void {
  const phases = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
  const asinDelta = Math.asin(Math.min(0.85, delta));
  const turns = Math.max(2.0, Math.min(4.5, q95));
  const safeQ = Math.max(1.2, q95);
  const rTube = minorA * 1.04;

  let ptr = 0;
  for (let pIdx = 0; pIdx < phases.length; pIdx++) {
    const phase = phases[pIdx];
    let prevX = 0;
    let prevY = 0;
    let prevZ = 0;
    for (let i = 0; i <= segsPerLine; i++) {
      const frac = i / segsPerLine;
      const phi = frac * Math.PI * 2 * turns;
      const theta = phase + phi / safeQ;
      const sinT = Math.sin(theta);
      const rLocal = majorR + rTube * Math.cos(theta + asinDelta * sinT);
      const x = rLocal * Math.cos(phi);
      const y = kappa * rTube * sinT;
      const z = rLocal * Math.sin(phi);
      if (i > 0) {
        out[ptr++] = prevX;
        out[ptr++] = prevY;
        out[ptr++] = prevZ;
        out[ptr++] = x;
        out[ptr++] = y;
        out[ptr++] = z;
      }
      prevX = x;
      prevY = y;
      prevZ = z;
    }
  }
}

function getCameraTarget(preset: CameraPreset): { pos: THREE.Vector3; look: THREE.Vector3 } {
  switch (preset) {
    case "POLOIDAL":
      return {
        pos: new THREE.Vector3(7.3, 1.4, 5.4),
        look: new THREE.Vector3(1.55, -0.15, 1.15),
      };
    case "DIVERTOR":
      return {
        pos: new THREE.Vector3(6.3, -0.45, 4.6),
        look: new THREE.Vector3(2.1, -1.85, 1.55),
      };
    case "NBI_TOP":
      return {
        pos: new THREE.Vector3(4.8, 10.6, 6.2),
        look: new THREE.Vector3(0.0, -0.2, 0.0),
      };
    case "HERO":
    default:
      return {
        pos: new THREE.Vector3(11.4, 5.0, 8.6),
        look: new THREE.Vector3(0.35, -0.45, 0.25),
      };
  }
}

export const TokamakScene3D: React.FC<TokamakScene3DProps> = React.memo(({
  params,
  result,
  cameraPreset,
  visualMode,
  lightingPreset,
  cryostatCutaway,
  isPlaying,
  resetCameraToken,
  zoomStepToken = 0,
  zoomStepDir = 0,
  activityPhase = "coil_charge",
  autoCycle = true,
  tourActive = false,
  locale = "en",
  onActivityPhaseChange,
  onTourActiveChange,
  onTourStopChange,
  audioFoleyRef,
  fpsRef,
  computeBadgeRef,
  onPickComponent,
  t,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const calloutCardRef = useRef<HTMLDivElement | null>(null);
  const calloutTitleRef = useRef<HTMLDivElement | null>(null);
  const calloutSubRef = useRef<HTMLDivElement | null>(null);
  const calloutBadgeRef = useRef<HTMLSpanElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const onPickRef = useRef(onPickComponent);
  onPickRef.current = onPickComponent;

  const onActivityPhaseChangeRef = useRef(onActivityPhaseChange);
  onActivityPhaseChangeRef.current = onActivityPhaseChange;

  const onTourActiveChangeRef = useRef(onTourActiveChange);
  onTourActiveChangeRef.current = onTourActiveChange;

  const onTourStopChangeRef = useRef(onTourStopChange);
  onTourStopChangeRef.current = onTourStopChange;

  const audioFoleyBridgeRef = useRef(audioFoleyRef);
  audioFoleyBridgeRef.current = audioFoleyRef;

  const reducedMotionRef = useRef(false);
  useEffect(() => {
    const mq =
      typeof window !== "undefined"
        ? window.matchMedia?.("(prefers-reduced-motion: reduce)")
        : null;
    if (!mq) return;
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  // Mutable scene sync bridge (read smoothly inside rAF with ZERO React setState in rAF!)
  const liveRef = useRef<{
    params: PlasmaSimulationParams;
    result: PlasmaSimulationResult;
    cameraPreset: CameraPreset;
    visualMode: VisualPhysicsMode;
    lightingPreset: HallLightingPreset;
    cryostatCutaway: boolean;
    resetCameraToken: number;
    zoomStepToken: number;
    zoomStepDir: number;
    activityPhase: TokamakActivityPhaseId;
    autoCycle: boolean;
    tourActive: boolean;
    locale: Locale;
    wobbleCurrent: number;
    quenchCurrent: number;
    elmCurrent: number;
    dirty: boolean;
    hoveredId: PickableComponentId | null;
    selectedId: PickableComponentId;
  }>({
    params,
    result,
    cameraPreset,
    visualMode,
    lightingPreset,
    cryostatCutaway,
    resetCameraToken,
    zoomStepToken,
    zoomStepDir,
    activityPhase,
    autoCycle,
    tourActive,
    locale,
    wobbleCurrent: result.kinkWobbleAmplitude,
    quenchCurrent: visualMode === "MGI_QUENCH" ? 1.0 : 0.0,
    elmCurrent: visualMode === "ELM_INSTABILITY" ? 1.0 : 0.14,
    dirty: true,
    hoveredId: null,
    selectedId: "plasma",
  });

  useEffect(() => {
    liveRef.current.params = params;
    liveRef.current.result = result;
    liveRef.current.cameraPreset = cameraPreset;
    liveRef.current.visualMode = visualMode;
    liveRef.current.lightingPreset = lightingPreset;
    liveRef.current.cryostatCutaway = cryostatCutaway;
    liveRef.current.resetCameraToken = resetCameraToken;
    liveRef.current.zoomStepToken = zoomStepToken;
    liveRef.current.zoomStepDir = zoomStepDir;
    liveRef.current.activityPhase = activityPhase;
    liveRef.current.autoCycle = autoCycle;
    liveRef.current.tourActive = tourActive;
    liveRef.current.locale = locale;
    liveRef.current.dirty = true;
  }, [
    params,
    result,
    cameraPreset,
    visualMode,
    lightingPreset,
    cryostatCutaway,
    resetCameraToken,
    zoomStepToken,
    zoomStepDir,
    activityPhase,
    autoCycle,
    tourActive,
    locale,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c0914);
    scene.fog = new THREE.FogExp2(0x0e0a19, 0.018);

    const initW = Math.max(300, container.clientWidth || 960);
    const initH = Math.max(320, container.clientHeight || 600);
    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.15, 110);
    const initCam = getCameraTarget(liveRef.current.cameraPreset);
    camera.position.copy(initCam.pos);

    let viewportW = initW;
    let viewportH = initH;

    let runtime: StudioStageRuntime;
    try {
      runtime = new StudioStageRuntime({
        container,
        scene,
        camera,
        hasRaycast: true,
        swiftshaderMaxDpr: 1.0,
        onResize: (w, h) => {
          viewportW = w;
          viewportH = h;
        },
        onFrameMetrics: (clampedFps, cpuMs, tier) => {
          if (fpsRef?.current) {
            const tierLabel = tier === "balanced-swiftshader" ? "SW" : "GPU";
            fpsRef.current.textContent = isPlayingRef.current
              ? `${clampedFps} FPS · ${cpuMs.toFixed(1)}ms | ${tierLabel}`
              : `0 FPS · PAUSED | ${tierLabel}`;
          }
        },
      });
    } catch {
      container.replaceChildren();
      setWebglFailed(true);
      return;
    }

    const { renderer, registry, budget } = runtime;
    const isSwiftShader = runtime.renderTier === "balanced-swiftshader";

    // Baked Cadarache ObsidianLabPMREM IBL (dirty-checked inside applyToScene)
    const pmremRig = new ObsidianLabPMREM(renderer, isSwiftShader);
    registry.track(pmremRig);
    pmremRig.applyToScene(scene, 1.08);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.screenSpacePanning = false;
    // Rule 12: bare mouse wheel scrolls page natively; zoom only on Ctrl/Meta/Alt + wheel or +/- buttons
    controls.enableZoom = false;
    controls.minDistance = 4.2;
    controls.maxDistance = 15.8;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.target.copy(initCam.look);
    controls.update();

    const hallCutawayScratch: TokamakHallCutawayState = {
      showLuminaireRing: true,
      showOverheadRings: true,
      showCryoTopLid: true,
      shellRotationY: 0,
    };
    const orbitClampScratch: TokamakOrbitClampResult = {
      camX: initCam.pos.x,
      camY: initCam.pos.y,
      camZ: initCam.pos.z,
      targetX: initCam.look.x,
      targetY: initCam.look.y,
      targetZ: initCam.look.z,
    };

    const applyCameraZoomFactor = (scale: number) => {
      runtime.scratch.vec3A.copy(camera.position).sub(controls.target);
      const curDist = runtime.scratch.vec3A.length();
      const nextDist = Math.min(15.8, Math.max(4.2, curDist * scale));
      runtime.scratch.vec3A.setLength(nextDist);
      camera.position.copy(controls.target).add(runtime.scratch.vec3A);
      const clamped = clampTokamakOrbitCamera(
        camera.position.x,
        camera.position.y,
        camera.position.z,
        controls.target.x,
        controls.target.y,
        controls.target.z,
        orbitClampScratch,
      );
      camera.position.set(clamped.camX, clamped.camY, clamped.camZ);
      controls.target.set(clamped.targetX, clamped.targetY, clamped.targetZ);
      controls.update();
    };

    const onCanvasContextMenu = (ev: MouseEvent) => {
      ev.preventDefault();
    };
    const onCanvasWheel = (ev: WheelEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) {
        ev.preventDefault();
        applyCameraZoomFactor(ev.deltaY > 0 ? 1.1 : 0.91);
      }
    };
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.cursor = "grab";
    renderer.domElement.addEventListener("contextmenu", onCanvasContextMenu);
    renderer.domElement.addEventListener("wheel", onCanvasWheel, { passive: false });

    // Lighting Rig — ZERO PointLights on balanced-swiftshader (Rule 10!)
    const hemiLight = new THREE.HemisphereLight(0xb99cff, 0x1b1429, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf6e6ff, 2.35);
    keyLight.position.set(8.5, 11.5, 7.5);
    keyLight.castShadow = budget.shadowsEnabled;
    if (budget.shadowsEnabled) {
      keyLight.shadow.mapSize.set(budget.shadowMapSize, budget.shadowMapSize);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 34;
      keyLight.shadow.camera.left = -11.5;
      keyLight.shadow.camera.right = 11.5;
      keyLight.shadow.camera.top = 11.5;
      keyLight.shadow.camera.bottom = -11.5;
      keyLight.shadow.bias = -0.0008;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38d9eb, 1.45);
    rimLight.position.set(-9.0, 5.5, -8.5);
    scene.add(rimLight);

    const warmKicker = new THREE.DirectionalLight(0xff8c42, 0.95);
    warmKicker.position.set(5.0, -2.5, 9.0);
    scene.add(warmKicker);

    // -----------------------------------------------------------------------
    // Procedural PBR Material Foundry (Adaptive 128px aniso=1 on SW, 256px aniso=4 on GPU!)
    // Rule 2: normalStrength <= 0.65, normalScale <= 0.28, repeat >= 0.35
    // -----------------------------------------------------------------------
    const pbrSize = budget.pbrTextureSize;
    const concretePbr = createArchitecturalConcretePbr({
      size: pbrSize,
      repeatX: 6,
      repeatY: 2,
      lowCostTier: isSwiftShader,
      registry,
    });
    const copperCoilPbr = createBrushedMetalPbr({
      preset: "fluted-copper-nb3sn",
      size: pbrSize,
      flutedRibs: 14,
      repeatX: 4,
      repeatY: 1,
      lowCostTier: isSwiftShader,
      registry,
    });
    const titaniumPbr = createBrushedMetalPbr({
      preset: "brushed-titanium",
      size: pbrSize,
      repeatX: 3,
      repeatY: 1.5,
      lowCostTier: isSwiftShader,
      registry,
    });
    const obsidianSteelPbr = createBrushedMetalPbr({
      preset: "anodized-obsidian",
      size: pbrSize,
      repeatX: 2,
      repeatY: 2,
      lowCostTier: isSwiftShader,
      registry,
    });
    const blanketPbr = createFirstWallBlanketPbr({
      size: pbrSize,
      repeatX: 4,
      repeatY: 2,
      lowCostTier: isSwiftShader,
      registry,
    });
    const galleryPbr = createGalleryGlazingPbr({
      size: pbrSize,
      repeatX: 4,
      repeatY: 1,
      lowCostTier: isSwiftShader,
      registry,
    });
    const deckPbr = createDiagnosticDeckPbr({
      size: pbrSize,
      repeatX: 5,
      repeatY: 5,
      lowCostTier: isSwiftShader,
      registry,
    });

    // Wave 19A Adaptive Material Strategy:
    // Real GPU gets full GGX PBR + normal/roughness/metalness maps + PMREM IBL;
    // SwiftShader uses streamlined Lambert/Phong with the same procedural albedo/emissive maps
    // to eliminate ~1.5s Frame-0 PBR JIT compilation and cut software rasterization >6x!
    const concreteMat = isSwiftShader
      ? new THREE.MeshLambertMaterial({
          map: concretePbr.map,
          color: new THREE.Color(0x7c7698),
          side: THREE.BackSide,
        })
      : new THREE.MeshStandardMaterial({
          map: concretePbr.map,
          normalMap: concretePbr.normalMap,
          normalScale: new THREE.Vector2(0.24, 0.24),
          roughnessMap: concretePbr.roughnessMap,
          roughness: 0.88,
          metalness: 0.06,
          side: THREE.BackSide,
        });
    const concreteSolidMat = isSwiftShader
      ? new THREE.MeshLambertMaterial({
          map: concretePbr.map,
          color: new THREE.Color(0x7c7698),
        })
      : new THREE.MeshStandardMaterial({
          map: concretePbr.map,
          normalMap: concretePbr.normalMap,
          normalScale: new THREE.Vector2(0.24, 0.24),
          roughnessMap: concretePbr.roughnessMap,
          roughness: 0.85,
          metalness: 0.08,
        });
    const copperCoilMat = isSwiftShader
      ? new THREE.MeshPhongMaterial({
          map: copperCoilPbr.map,
          color: new THREE.Color(0xc4784a),
          specular: new THREE.Color(0xffd2a4),
          shininess: 86,
          emissive: new THREE.Color(0x220e04),
          emissiveIntensity: 0.35,
        })
      : new THREE.MeshStandardMaterial({
          map: copperCoilPbr.map,
          normalMap: copperCoilPbr.normalMap,
          normalScale: new THREE.Vector2(0.24, 0.24),
          roughnessMap: copperCoilPbr.roughnessMap,
          metalnessMap: copperCoilPbr.metalnessMap,
          metalness: 0.92,
          roughness: 0.28,
        });
    const titaniumMat = isSwiftShader
      ? new THREE.MeshPhongMaterial({
          map: titaniumPbr.map,
          color: new THREE.Color(0x525772),
          specular: new THREE.Color(0xb6c2e8),
          shininess: 76,
          emissive: new THREE.Color(0x0b0918),
          emissiveIntensity: 0.3,
          side: THREE.FrontSide,
        })
      : new THREE.MeshStandardMaterial({
          map: titaniumPbr.map,
          normalMap: titaniumPbr.normalMap,
          normalScale: new THREE.Vector2(0.22, 0.22),
          roughnessMap: titaniumPbr.roughnessMap,
          metalnessMap: titaniumPbr.metalnessMap,
          metalness: 0.86,
          roughness: 0.34,
          side: THREE.FrontSide,
        });
    const obsidianSteelMat = isSwiftShader
      ? new THREE.MeshPhongMaterial({
          map: obsidianSteelPbr.map,
          color: new THREE.Color(0x4a4566),
          specular: new THREE.Color(0x8880ba),
          shininess: 62,
        })
      : new THREE.MeshStandardMaterial({
          map: obsidianSteelPbr.map,
          normalMap: obsidianSteelPbr.normalMap,
          normalScale: new THREE.Vector2(0.22, 0.22),
          roughnessMap: obsidianSteelPbr.roughnessMap,
          metalnessMap: obsidianSteelPbr.metalnessMap,
          metalness: 0.84,
          roughness: 0.36,
        });
    const obsidianInnerMat = isSwiftShader
      ? new THREE.MeshLambertMaterial({
          map: obsidianSteelPbr.map,
          color: new THREE.Color(0x3a3452),
          side: THREE.BackSide,
        })
      : new THREE.MeshStandardMaterial({
          map: obsidianSteelPbr.map,
          normalMap: obsidianSteelPbr.normalMap,
          normalScale: new THREE.Vector2(0.22, 0.22),
          roughnessMap: obsidianSteelPbr.roughnessMap,
          metalnessMap: obsidianSteelPbr.metalnessMap,
          metalness: 0.84,
          roughness: 0.38,
          side: THREE.BackSide,
        });
    // buildMillerPlasmaGeometry winds normals inward, so FrontSide faces the concave plasma bore
    const blanketMat = isSwiftShader
      ? new THREE.MeshPhongMaterial({
          map: blanketPbr.map,
          color: new THREE.Color(0x525878),
          specular: new THREE.Color(0x9ea8d4),
          shininess: 56,
          side: THREE.FrontSide,
        })
      : new THREE.MeshStandardMaterial({
          map: blanketPbr.map,
          normalMap: blanketPbr.normalMap,
          normalScale: new THREE.Vector2(0.26, 0.26),
          roughnessMap: blanketPbr.roughnessMap,
          metalnessMap: blanketPbr.metalnessMap,
          metalness: 0.78,
          roughness: 0.4,
          side: THREE.FrontSide,
        });
    const galleryMat = isSwiftShader
      ? new THREE.MeshLambertMaterial({
          map: galleryPbr.map,
          emissiveMap: galleryPbr.emissiveMap,
          emissive: new THREE.Color(0xc8a4ff),
          emissiveIntensity: 0.9,
          side: THREE.BackSide,
        })
      : new THREE.MeshStandardMaterial({
          map: galleryPbr.map,
          normalMap: galleryPbr.normalMap,
          normalScale: new THREE.Vector2(0.2, 0.2),
          roughnessMap: galleryPbr.roughnessMap,
          metalnessMap: galleryPbr.metalnessMap,
          emissiveMap: galleryPbr.emissiveMap,
          emissive: new THREE.Color(0xc8a4ff),
          emissiveIntensity: 0.9,
          metalness: 0.5,
          roughness: 0.22,
          side: THREE.BackSide,
        });
    const deckMat = isSwiftShader
      ? new THREE.MeshLambertMaterial({
          map: deckPbr.map,
        })
      : new THREE.MeshStandardMaterial({
          map: deckPbr.map,
          normalMap: deckPbr.normalMap,
          normalScale: new THREE.Vector2(0.22, 0.22),
          roughnessMap: deckPbr.roughnessMap,
          metalnessMap: deckPbr.metalnessMap,
          metalness: 0.68,
          roughness: 0.46,
        });

    // -----------------------------------------------------------------------
    // 1. Cadarache ITER Concrete Bioshield Hall Architecture (Zero Black Void!)
    // -----------------------------------------------------------------------
    const hallGroup = new THREE.Group();
    scene.add(hallGroup);

    // Shader 1: BioshieldHallDomeGLSL
    const domeMat = createBioshieldDomeMaterial({ lowCostTier: isSwiftShader });
    const domeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(32, isSwiftShader ? 14 : 20, isSwiftShader ? 10 : 14),
      domeMat,
    );
    hallGroup.add(domeMesh);

    // Cylindrical Board-Formed Concrete Bioshield Pit Wall (ITER 32m diameter pit)
    const pitWall = new THREE.Mesh(
      new THREE.CylinderGeometry(16.0, 16.0, 14.0, isSwiftShader ? 28 : 40, 1, true),
      concreteMat,
    );
    pitWall.position.y = 3.65;
    pitWall.receiveShadow = budget.shadowsEnabled;
    hallGroup.add(pitWall);

    // Upper Concrete Bioshield Ring Collar & Polar Crane Runway
    const pitCollar = new THREE.Mesh(
      new THREE.TorusGeometry(15.7, 0.52, isSwiftShader ? 6 : 8, isSwiftShader ? 28 : 40),
      concreteSolidMat,
    );
    pitCollar.rotation.x = Math.PI / 2;
    pitCollar.position.y = 7.4;
    hallGroup.add(pitCollar);

    const craneRail = new THREE.Mesh(
      new THREE.TorusGeometry(14.9, 0.24, isSwiftShader ? 6 : 8, isSwiftShader ? 28 : 40),
      obsidianSteelMat,
    );
    craneRail.rotation.x = Math.PI / 2;
    craneRail.position.y = 6.6;
    hallGroup.add(craneRail);

    // Overhead Cleanroom High-Bay Luminaire Ring
    const luminaireMat = isSwiftShader
      ? new THREE.MeshBasicMaterial({ color: 0xdec8ff })
      : new THREE.MeshStandardMaterial({
          color: 0xe6dcff,
          emissive: 0xd0b8ff,
          emissiveIntensity: 1.5,
          roughness: 0.2,
          metalness: 0.2,
        });
    const luminaireRing = new THREE.Mesh(
      new THREE.TorusGeometry(10.6, 0.1, 6, isSwiftShader ? 28 : 40),
      luminaireMat,
    );
    luminaireRing.rotation.x = Math.PI / 2;
    luminaireRing.position.y = 7.8;
    hallGroup.add(luminaireRing);

    // 12 Structural Concrete Bioshield Buttress Pilasters (1 InstancedMesh)
    const buttressGeo = new THREE.BoxGeometry(0.75, 12.6, 0.92);
    const buttressInst = new THREE.InstancedMesh(buttressGeo, concreteSolidMat, 12);
    buttressInst.receiveShadow = budget.shadowsEnabled;
    const tmpM = new THREE.Matrix4();
    const tmpQ = new THREE.Quaternion();
    const tmpP = new THREE.Vector3();
    const tmpS = new THREE.Vector3(1, 1, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.14;
      tmpP.set(Math.cos(ang) * 15.4, 2.95, Math.sin(ang) * 15.4);
      tmpQ.setFromAxisAngle(yAxis, -ang);
      tmpM.compose(tmpP, tmpQ, tmpS);
      buttressInst.setMatrixAt(i, tmpM);
    }
    buttressInst.instanceMatrix.needsUpdate = true;
    hallGroup.add(buttressInst);

    // Elevated Control & Diagnostic Observation Gallery (back half of pit wall)
    const galleryCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(
        14.9,
        14.9,
        2.1,
        isSwiftShader ? 24 : 32,
        1,
        true,
        Math.PI * 0.72,
        Math.PI * 1.1,
      ),
      galleryMat,
    );
    galleryCyl.position.y = 3.8;
    hallGroup.add(galleryCyl);

    // Brushed Titanium Diagnostic Floor Deck + Safety Exclusion Ring + Baked Radial Contact Shadows
    const floorDeck = new THREE.Mesh(
      new THREE.CircleGeometry(16.2, isSwiftShader ? 32 : 48),
      deckMat,
    );
    floorDeck.rotation.x = -Math.PI / 2;
    floorDeck.position.y = -3.35;
    floorDeck.receiveShadow = budget.shadowsEnabled;
    hallGroup.add(floorDeck);

    const hazardRingMat = isSwiftShader
      ? new THREE.MeshBasicMaterial({ color: 0xff8c38 })
      : new THREE.MeshStandardMaterial({
          color: 0xff8c38,
          emissive: 0xff6a1a,
          emissiveIntensity: 0.42,
          roughness: 0.45,
          metalness: 0.3,
        });
    const hazardRing = new THREE.Mesh(
      new THREE.RingGeometry(6.18, 6.42, isSwiftShader ? 44 : 64),
      hazardRingMat,
    );
    hazardRing.rotation.x = -Math.PI / 2;
    hazardRing.position.y = -3.33;
    hallGroup.add(hazardRing);

    // Soft baked radial-gradient contact-shadow grounding under Cryostat Pedestal, RH Cask & Pellet Injector (Rule 4)
    const contactShadowTex = registry.track(createBakedContactShadowTexture());
    const contactDiscMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: isSwiftShader ? 0.85 : 0.68,
      depthWrite: false,
    });
    const contactDisc = new THREE.Mesh(
      new THREE.CircleGeometry(6.85, isSwiftShader ? 32 : 48),
      contactDiscMat,
    );
    contactDisc.rotation.x = -Math.PI / 2;
    contactDisc.position.y = -3.34;
    hallGroup.add(contactDisc);

    const rhCaskShadowGeo = new THREE.CircleGeometry(2.15, 24);
    const rhCaskShadowDisc = new THREE.Mesh(rhCaskShadowGeo, contactDiscMat);
    rhCaskShadowDisc.rotation.x = -Math.PI / 2;
    rhCaskShadowDisc.position.set(2.65, -3.338, 6.38);
    hallGroup.add(rhCaskShadowDisc);

    const pelletShadowDisc = new THREE.Mesh(rhCaskShadowGeo, contactDiscMat);
    pelletShadowDisc.rotation.x = -Math.PI / 2;
    pelletShadowDisc.position.set(6.48, -3.338, -1.38);
    pelletShadowDisc.scale.set(0.84, 0.84, 1);
    hallGroup.add(pelletShadowDisc);

    // -----------------------------------------------------------------------
    // 2. Main Tokamak Assembly Group
    // -----------------------------------------------------------------------
    const tokamakGroup = new THREE.Group();
    scene.add(tokamakGroup);
    const pickableTargets: THREE.Object3D[] = [];

    // Shader 2: CryostatPocheCutawayGLSL (solid radial cut faces — ZERO clippingPlanes!)
    const pocheMat = createCryostatPocheMaterial({
      baseColorHex: "#2a2240",
      rimColorHex: "#ff9240",
      lowCostTier: isSwiftShader,
    });

    // 270 deg Outer Cryostat Vessel + Vacuum Vessel Shell Group (rotates smoothly to keep 90° window open toward camera!)
    const cryoCutawayShellGroup = new THREE.Group();
    tokamakGroup.add(cryoCutawayShellGroup);

    const cryoOuterRadius = 5.95;
    const cryoInnerRadius = 5.64;
    const cryoHeight = 6.62;
    const cryoCenterY = 0.02;

    const cryoOuterWall = new THREE.Mesh(
      new THREE.CylinderGeometry(
        cryoOuterRadius,
        cryoOuterRadius,
        cryoHeight,
        isSwiftShader ? 28 : 36,
        1,
        true,
        CRYO_THETA_START,
        CRYO_THETA_LEN,
      ),
      titaniumMat,
    );
    cryoOuterWall.position.y = cryoCenterY;
    cryoOuterWall.castShadow = budget.shadowsEnabled;
    cryoOuterWall.receiveShadow = budget.shadowsEnabled;
    cryoCutawayShellGroup.add(cryoOuterWall);

    const cryoInnerWall = new THREE.Mesh(
      new THREE.CylinderGeometry(
        cryoInnerRadius,
        cryoInnerRadius,
        cryoHeight,
        isSwiftShader ? 28 : 36,
        1,
        true,
        CRYO_THETA_START,
        CRYO_THETA_LEN,
      ),
      obsidianInnerMat,
    );
    cryoInnerWall.position.y = cryoCenterY;
    cryoCutawayShellGroup.add(cryoInnerWall);

    // Cryostat upper & lower stiffening flange rings (270 deg solid sector)
    for (const fy of [-3.06, -1.35, 1.45, 3.22]) {
      const flange = new THREE.Mesh(
        new THREE.TorusGeometry(
          cryoOuterRadius + 0.08,
          0.1,
          isSwiftShader ? 6 : 8,
          isSwiftShader ? 24 : 36,
          VV_PHI_LEN,
        ),
        obsidianSteelMat,
      );
      flange.rotation.x = Math.PI / 2;
      flange.rotation.z = VV_PHI_START;
      flange.position.y = fy;
      cryoCutawayShellGroup.add(flange);
    }

    // Upper Cryostat Domed Crown Deck (y=3.33 clears all 18 TF coils cleanly with 0 poke-through!)
    const cryoTopLid = new THREE.Mesh(
      new THREE.RingGeometry(
        1.18,
        cryoOuterRadius + 0.06,
        isSwiftShader ? 28 : 36,
        1,
        LID_ANGLE_START,
        CRYO_THETA_LEN,
      ),
      titaniumMat,
    );
    cryoTopLid.rotation.x = -Math.PI / 2;
    cryoTopLid.position.y = 3.33;
    cryoTopLid.receiveShadow = budget.shadowsEnabled;
    cryoCutawayShellGroup.add(cryoTopLid);

    // Base Pedestal Support Ring seated cleanly on diagnostic floor deck
    const basePedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(5.9, 6.18, 0.34, isSwiftShader ? 32 : 44),
      obsidianSteelMat,
    );
    basePedestal.position.y = -3.18;
    basePedestal.receiveShadow = budget.shadowsEnabled;
    tokamakGroup.add(basePedestal);

    // Solid Poché Radial End-Caps closing the 270 deg cryostat walls at VV_PHI_START and VV_PHI_END
    const pocheWallGeo = new THREE.PlaneGeometry(cryoOuterRadius - cryoInnerRadius + 0.06, cryoHeight);
    for (const cutPhi of [VV_PHI_START, VV_PHI_END]) {
      const midR = (cryoOuterRadius + cryoInnerRadius) * 0.5;
      const cap = new THREE.Mesh(pocheWallGeo, pocheMat);
      cap.position.set(Math.cos(cutPhi) * midR, cryoCenterY, Math.sin(cutPhi) * midR);
      cap.rotation.y = -cutPhi;
      cryoCutawayShellGroup.add(cap);
    }

    // Removable 90-degree Cryostat Cutaway Door Sector (toggled by user!)
    const removableSectorGroup = new THREE.Group();
    const removableWall = new THREE.Mesh(
      new THREE.CylinderGeometry(
        cryoOuterRadius + 0.02,
        cryoOuterRadius + 0.02,
        cryoHeight,
        16,
        1,
        true,
        Math.PI * 0.05,
        Math.PI * 0.5,
      ),
      titaniumMat,
    );
    removableWall.position.y = cryoCenterY;
    removableSectorGroup.add(removableWall);
    const removableLid = new THREE.Mesh(
      new THREE.RingGeometry(1.18, cryoOuterRadius + 0.06, 16, 1, Math.PI * 1.55, Math.PI * 0.5),
      titaniumMat,
    );
    removableLid.rotation.x = -Math.PI / 2;
    removableLid.position.y = 3.33;
    removableSectorGroup.add(removableLid);
    removableSectorGroup.visible = !liveRef.current.cryostatCutaway;
    cryoCutawayShellGroup.add(removableSectorGroup);

    // -----------------------------------------------------------------------
    // 3. Double-Wall Vacuum Vessel + Beryllium First-Wall Blanket (270 deg sector)
    // -----------------------------------------------------------------------
    const aspectInit = Math.min(0.45, Math.max(0.24, params.minorRadiusM / params.majorRadiusM));
    const minorAInit = MAJOR_SCALE * aspectInit;

    const blanketGeo = buildMillerPlasmaGeometry(
      MAJOR_SCALE,
      minorAInit,
      params.elongation,
      params.triangularity,
      1.2,
      isSwiftShader ? 28 : 40,
      isSwiftShader ? 14 : 18,
      VV_PHI_START,
      VV_PHI_LEN,
    );
    const blanketMesh = new THREE.Mesh(blanketGeo, blanketMat);
    cryoCutawayShellGroup.add(blanketMesh);
    if (!isSwiftShader) {
      const blanketOuterMat = blanketMat.clone();
      blanketOuterMat.side = THREE.BackSide;
      const blanketOuterMesh = new THREE.Mesh(blanketGeo, blanketOuterMat);
      cryoCutawayShellGroup.add(blanketOuterMesh);
    }

    const vvCapStart = new THREE.Mesh(
      buildVacuumVesselPocheCap(MAJOR_SCALE, minorAInit, params.elongation, params.triangularity, VV_PHI_START),
      pocheMat,
    );
    const vvCapEnd = new THREE.Mesh(
      buildVacuumVesselPocheCap(MAJOR_SCALE, minorAInit, params.elongation, params.triangularity, VV_PHI_END),
      pocheMat,
    );
    cryoCutawayShellGroup.add(vvCapStart, vvCapEnd);

    // -----------------------------------------------------------------------
    // 4. 18 Superconducting Nb3Sn Copper-Niobium Toroidal Field (TF) D-Coils
    //    Packed into 1 InstancedMesh + 1 InstancedMesh for cryo conduits!
    // -----------------------------------------------------------------------
    const tfCoilGeo = buildSingleDCoilGeometry(
      MAJOR_SCALE,
      minorAInit,
      params.elongation,
      params.triangularity,
      0.11,
      isSwiftShader ? 24 : 36,
      isSwiftShader ? 6 : 8,
      1.0,
    );
    const tfCoilInst = new THREE.InstancedMesh(tfCoilGeo, copperCoilMat, NUM_TF_COILS);
    tfCoilInst.castShadow = budget.shadowsEnabled;
    tfCoilInst.receiveShadow = budget.shadowsEnabled;
    tfCoilInst.userData.pickId = "tf_coils" satisfies PickableComponentId;
    pickableTargets.push(tfCoilInst);
    tokamakGroup.add(tfCoilInst);

    const cryoRibbonMat = isSwiftShader
      ? new THREE.MeshPhongMaterial({
          color: 0x26d9e8,
          emissive: 0x0ea5c6,
          emissiveIntensity: 0.95,
          specular: 0x7ef4ff,
          shininess: 68,
        })
      : new THREE.MeshStandardMaterial({
          color: 0x26d9e8,
          emissive: 0x0ea5c6,
          emissiveIntensity: 0.95,
          metalness: 0.45,
          roughness: 0.22,
        });
    const cryoRibbonGeo = buildSingleDCoilGeometry(
      MAJOR_SCALE,
      minorAInit,
      params.elongation * 0.97,
      params.triangularity,
      0.028,
      isSwiftShader ? 20 : 28,
      isSwiftShader ? 4 : 5,
      0.94,
    );
    const cryoRibbonInst = new THREE.InstancedMesh(cryoRibbonGeo, cryoRibbonMat, NUM_TF_COILS);
    tokamakGroup.add(cryoRibbonInst);

    const updateTfCoilInstances = (retractFrontPair: boolean) => {
      for (let i = 0; i < NUM_TF_COILS; i++) {
        const phi = (i / NUM_TF_COILS) * Math.PI * 2;
        // Cutaway window centers around phi ~ +36 deg (0.63 rad): retract 3 foreground coils in POLOIDAL/DIVERTOR views
        const inFrontWindow = phi > 0.16 && phi < 1.18;
        const sc = retractFrontPair && inFrontWindow ? 0.0001 : 1.0;
        tmpP.set(0, 0, 0);
        tmpQ.setFromAxisAngle(yAxis, -phi);
        tmpS.set(sc, sc, sc);
        tmpM.compose(tmpP, tmpQ, tmpS);
        tfCoilInst.setMatrixAt(i, tmpM);
        cryoRibbonInst.setMatrixAt(i, tmpM);
      }
      tfCoilInst.instanceMatrix.needsUpdate = true;
      cryoRibbonInst.instanceMatrix.needsUpdate = true;
    };
    updateTfCoilInstances(false);

    // -----------------------------------------------------------------------
    // 5. Ribbed Central Solenoid Column + 6 PF Rings + 6 3D RWM Saddle Coils
    // -----------------------------------------------------------------------
    const csCore = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 5.7, 24), obsidianSteelMat);
    csCore.castShadow = budget.shadowsEnabled;
    tokamakGroup.add(csCore);

    const csPancakeGeo = new THREE.TorusGeometry(0.81, 0.06, isSwiftShader ? 6 : 8, isSwiftShader ? 20 : 32);
    csPancakeGeo.rotateX(Math.PI / 2);
    const csPancakeInst = new THREE.InstancedMesh(csPancakeGeo, copperCoilMat, 7);
    for (let i = 0; i < 7; i++) {
      tmpP.set(0, (i - 3) * 0.72, 0);
      tmpQ.identity();
      tmpS.set(1, 1, 1);
      tmpM.compose(tmpP, tmpQ, tmpS);
      csPancakeInst.setMatrixAt(i, tmpM);
    }
    csPancakeInst.instanceMatrix.needsUpdate = true;
    tokamakGroup.add(csPancakeInst);

    // 6 Poloidal Field (PF) Equilibrium Coils (270 deg solid sector aligned!)
    const pfSpecs = [
      { r: 2.35, y: 2.75, tube: 0.09 },
      { r: 4.55, y: 2.25, tube: 0.1 },
      { r: 5.32, y: 1.05, tube: 0.11 },
      { r: 5.32, y: -1.05, tube: 0.11 },
      { r: 4.55, y: -2.25, tube: 0.1 },
      { r: 2.35, y: -2.75, tube: 0.09 },
    ];
    for (const pf of pfSpecs) {
      const pfMesh = new THREE.Mesh(
        new THREE.TorusGeometry(
          pf.r,
          pf.tube,
          isSwiftShader ? 6 : 8,
          isSwiftShader ? 24 : 36,
          VV_PHI_LEN + 0.12,
        ),
        obsidianSteelMat,
      );
      pfMesh.rotation.x = Math.PI / 2;
      pfMesh.rotation.z = VV_PHI_START - 0.06;
      pfMesh.position.y = pf.y;
      cryoCutawayShellGroup.add(pfMesh);
    }

    // 6 Outboard 3D RWM Saddle Control Coils bolted onto TF ribs & cryostat inner wall (Rule 4)
    const saddleMat = isSwiftShader
      ? new THREE.MeshPhongMaterial({
          color: 0x26d9e8,
          emissive: 0x06b6d4,
          emissiveIntensity: 1.1,
          specular: 0x8ef6ff,
          shininess: 72,
        })
      : new THREE.MeshStandardMaterial({
          color: 0x26d9e8,
          emissive: 0x06b6d4,
          emissiveIntensity: 1.1,
          metalness: 0.5,
          roughness: 0.2,
        });
    const saddleGeo = new THREE.TorusGeometry(0.48, 0.042, 8, isSwiftShader ? 18 : 24);
    const saddleInst = new THREE.InstancedMesh(saddleGeo, saddleMat, 6);
    const saddleStrutGeo = new THREE.BoxGeometry(0.11, 0.14, 0.96);
    const saddleStrutInst = new THREE.InstancedMesh(saddleStrutGeo, obsidianSteelMat, 6);
    const dummyObj = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      const ang = VV_PHI_START + 0.16 + (i / 5) * (VV_PHI_LEN - 0.32);
      dummyObj.position.set(Math.cos(ang) * 4.72, 0, Math.sin(ang) * 4.72);
      dummyObj.lookAt(0, 0, 0);
      dummyObj.updateMatrix();
      saddleInst.setMatrixAt(i, dummyObj.matrix);

      dummyObj.position.set(Math.cos(ang) * 5.18, 0, Math.sin(ang) * 5.18);
      dummyObj.lookAt(0, 0, 0);
      dummyObj.updateMatrix();
      saddleStrutInst.setMatrixAt(i, dummyObj.matrix);
    }
    saddleInst.instanceMatrix.needsUpdate = true;
    saddleStrutInst.instanceMatrix.needsUpdate = true;
    cryoCutawayShellGroup.add(saddleInst, saddleStrutInst);

    // -----------------------------------------------------------------------
    // 6. 54 Faceted Tungsten-Armored Divertor Cassettes (1 InstancedMesh)
    //    Shader 3: TungstenDivertorThermalGLSL
    // -----------------------------------------------------------------------
    const divertorMat = createTungstenDivertorMaterial({ lowCostTier: isSwiftShader });
    const divertorGeo = buildDivertorCassetteGeometry(!isSwiftShader);
    const divertorInst = new THREE.InstancedMesh(divertorGeo, divertorMat, NUM_DIVERTOR_CASSETTES);
    for (let i = 0; i < NUM_DIVERTOR_CASSETTES; i++) {
      const phi = (i / NUM_DIVERTOR_CASSETTES) * Math.PI * 2;
      const rDiv = MAJOR_SCALE * 0.93;
      dummyObj.position.set(Math.cos(phi) * rDiv, -2.02, Math.sin(phi) * rDiv);
      dummyObj.rotation.set(0, -phi, 0);
      dummyObj.scale.set(0.85, 0.85, 0.85);
      dummyObj.updateMatrix();
      divertorInst.setMatrixAt(i, dummyObj.matrix);
    }
    divertorInst.instanceMatrix.needsUpdate = true;
    divertorInst.userData.pickId = "divertor" satisfies PickableComponentId;
    pickableTargets.push(divertorInst);
    tokamakGroup.add(divertorInst);

    // -----------------------------------------------------------------------
    // 7. Burning D-Shaped Volumetric D-T Plasma Core & Separatrix
    //    Shader 4: TokamakMhdPlasmaGLSL | Shader 5: VolumetricFieldGLSL:separatrix
    // -----------------------------------------------------------------------
    const plasmaCoreMat = createTokamakMhdPlasmaMaterial({
      coreLayer: 1.0,
      opacity: 0.96,
      shaderTag: "TokamakMhdPlasmaGLSL",
      lowCostTier: isSwiftShader,
    });
    const plasmaMantleMat = createTokamakMhdPlasmaMaterial({
      coreLayer: 0.3,
      opacity: 0.68,
      shaderTag: "TokamakMhdPlasmaGLSL",
      lowCostTier: isSwiftShader,
    });
    const separatrixMat = createVolumetricFieldMaterial({
      mode: "separatrix",
      primaryColorHex: "#9b6dff",
      accentColorHex: "#26d9e8",
      opacity: 0.28,
      side: isSwiftShader ? THREE.FrontSide : THREE.DoubleSide,
      lowCostTier: isSwiftShader,
    });

    const coreMesh = new THREE.Mesh(
      buildMillerPlasmaGeometry(
        MAJOR_SCALE,
        minorAInit,
        params.elongation,
        params.triangularity,
        0.64,
        isSwiftShader ? 36 : 56,
        isSwiftShader ? 14 : 20,
      ),
      plasmaCoreMat,
    );
    const mantleMesh = new THREE.Mesh(
      buildMillerPlasmaGeometry(
        MAJOR_SCALE,
        minorAInit,
        params.elongation,
        params.triangularity,
        0.98,
        isSwiftShader ? 40 : 60,
        isSwiftShader ? 16 : 22,
      ),
      plasmaMantleMat,
    );
    mantleMesh.userData.pickId = "plasma" satisfies PickableComponentId;
    coreMesh.userData.pickId = "plasma" satisfies PickableComponentId;
    pickableTargets.push(mantleMesh, coreMesh);

    const separatrixMesh = new THREE.Mesh(
      buildMillerPlasmaGeometry(
        MAJOR_SCALE,
        minorAInit,
        params.elongation,
        params.triangularity,
        1.08,
        isSwiftShader ? 32 : 48,
        isSwiftShader ? 12 : 16,
      ),
      separatrixMat,
    );
    tokamakGroup.add(coreMesh, mantleMesh, separatrixMesh);

    // Helical Magnetic Field Lines (1 pre-allocated THREE.LineSegments!)
    const FIELD_SEGS_PER_LINE = 160;
    const fieldLineBuf = new Float32Array(4 * FIELD_SEGS_PER_LINE * 2 * 3);
    writeHelicalFieldSegments(
      fieldLineBuf,
      MAJOR_SCALE,
      minorAInit,
      params.elongation,
      params.triangularity,
      result.safetyFactorQ95,
      FIELD_SEGS_PER_LINE,
    );
    const fieldLineGeo = new THREE.BufferGeometry();
    fieldLineGeo.setAttribute("position", new THREE.BufferAttribute(fieldLineBuf, 3));
    const fieldLineMat = new THREE.LineBasicMaterial({
      color: 0x38e8ff,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
    });
    const fieldLinesMesh = new THREE.LineSegments(fieldLineGeo, fieldLineMat);
    tokamakGroup.add(fieldLinesMesh);

    // -----------------------------------------------------------------------
    // 8. Neutral-Beam Injector (NBI) Port + Cryogenic Neon MGI/SPI Valve Assembly
    //    Mounted radially onto solid 270 deg cryostat exterior (zero clipping!)
    //    Shader 6: VolumetricFieldGLSL:beam
    // -----------------------------------------------------------------------
    const NBI_PHI = (114 * Math.PI) / 180;
    const nbiGroup = new THREE.Group();
    nbiGroup.rotation.y = -NBI_PHI;

    const nbiFlange = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.56, 1.48), obsidianSteelMat);
    nbiFlange.position.set(5.96, 0.05, 0);
    nbiGroup.add(nbiFlange);

    const nbiDuct = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.18, 1.08), titaniumMat);
    nbiDuct.position.set(7.35, 0.05, 0);
    nbiDuct.castShadow = budget.shadowsEnabled;
    nbiDuct.userData.pickId = "nbi_port" satisfies PickableComponentId;
    pickableTargets.push(nbiDuct);
    nbiGroup.add(nbiDuct);

    // Grounded support stanchion meeting floorDeck at y = -3.35 (Rule 4)
    const nbiLeg = new THREE.Mesh(new THREE.BoxGeometry(0.48, 2.86, 0.88), obsidianSteelMat);
    nbiLeg.position.set(7.85, -1.92, 0);
    nbiGroup.add(nbiLeg);

    // 1 MeV D0 Tangential Neutral Beam Plume (VolumetricFieldGLSL:beam)
    const nbiBeamMat = createVolumetricFieldMaterial({
      mode: "beam",
      primaryColorHex: "#ff9b42",
      accentColorHex: "#f45d9b",
      opacity: 0.76,
      side: isSwiftShader ? THREE.FrontSide : THREE.DoubleSide,
      lowCostTier: isSwiftShader,
    });
    const nbiBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.34, 3.6, 14, 1, true),
      nbiBeamMat,
    );
    nbiBeam.position.set(4.35, 0.05, 0);
    nbiBeam.rotation.z = Math.PI / 2;
    nbiGroup.add(nbiBeam);
    tokamakGroup.add(nbiGroup);

    // Clickable Cryogenic Neon MGI/SPI Valve bolted to upper-right solid cryostat wall
    const MGI_PHI = (-26 * Math.PI) / 180;
    const mgiGroup = new THREE.Group();
    mgiGroup.rotation.y = -MGI_PHI;

    const mgiFlange = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.02, 1.02), obsidianSteelMat);
    mgiFlange.position.set(5.94, 1.52, 0);
    mgiGroup.add(mgiFlange);

    const mgiManifold = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 1.18, 18), titaniumMat);
    mgiManifold.position.set(6.34, 1.66, 0);
    mgiManifold.rotation.z = Math.PI * 0.36;
    mgiManifold.userData.pickId = "mgi_valve" satisfies PickableComponentId;
    pickableTargets.push(mgiManifold);
    mgiGroup.add(mgiManifold);

    const mgiCollarMat = isSwiftShader
      ? new THREE.MeshPhongMaterial({
          color: 0x26d9e8,
          emissive: 0x26d9e8,
          emissiveIntensity: 1.35,
          specular: 0x99f8ff,
          shininess: 72,
        })
      : new THREE.MeshStandardMaterial({
          color: 0x26d9e8,
          emissive: 0x26d9e8,
          emissiveIntensity: 1.35,
          roughness: 0.2,
          metalness: 0.5,
        });
    const mgiStatusRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.058, 8, 22), mgiCollarMat);
    mgiStatusRing.rotation.y = Math.PI / 2;
    mgiStatusRing.position.set(6.05, 1.54, 0);
    mgiStatusRing.userData.pickId = "mgi_valve" satisfies PickableComponentId;
    pickableTargets.push(mgiStatusRing);
    mgiGroup.add(mgiStatusRing);

    const mgiCanister = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.94, 14), copperCoilMat);
    mgiCanister.position.set(6.78, 2.08, 0);
    mgiCanister.userData.pickId = "mgi_valve" satisfies PickableComponentId;
    pickableTargets.push(mgiCanister);
    mgiGroup.add(mgiCanister);

    // Cryogenic Neon Radiative Quench Puff Cone (blazes emerald-cyan during MGI/SPI!)
    const mgiJetMat = createVolumetricFieldMaterial({
      mode: "beam",
      primaryColorHex: "#14e8d2",
      accentColorHex: "#2ef2a4",
      opacity: 0.0,
      side: isSwiftShader ? THREE.FrontSide : THREE.DoubleSide,
      lowCostTier: isSwiftShader,
    });
    const mgiJet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.14, 2.7, 14, 1, true),
      mgiJetMat,
    );
    mgiJet.visible = false;
    mgiJet.position.set(4.65, 0.92, 0);
    mgiJet.rotation.z = Math.PI * 0.36;
    mgiGroup.add(mgiJet);
    tokamakGroup.add(mgiGroup);

    // -----------------------------------------------------------------------
    // 9. Wave 12+19A Dual-Tier WebGPU 50K MHD Compute + 4K SW / 6K WebGL2 Fallback
    // -----------------------------------------------------------------------
    const fallbackParticleCount = budget.fallbackParticleCount;
    const particleStateBuf = seedTokamakParticleBuffer(
      fallbackParticleCount,
      MAJOR_SCALE,
      minorAInit * 0.88,
      0x20261205,
    );
    const particlePosArr = new Float32Array(fallbackParticleCount * 3);
    const particleColArr = new Float32Array(fallbackParticleCount * 3);
    for (let i = 0; i < fallbackParticleCount; i++) {
      const base = i * 8;
      particlePosArr[i * 3] = particleStateBuf[base];
      particlePosArr[i * 3 + 1] = particleStateBuf[base + 1] * params.elongation;
      particlePosArr[i * 3 + 2] = particleStateBuf[base + 2];
      const kind = i % 3;
      if (kind === 0) {
        particleColArr[i * 3] = 0.96;
        particleColArr[i * 3 + 1] = 0.36;
        particleColArr[i * 3 + 2] = 0.62;
      } else if (kind === 1) {
        particleColArr[i * 3] = 0.68;
        particleColArr[i * 3 + 1] = 0.45;
        particleColArr[i * 3 + 2] = 1.0;
      } else {
        particleColArr[i * 3] = 0.15;
        particleColArr[i * 3 + 1] = 0.88;
        particleColArr[i * 3 + 2] = 0.92;
      }
    }

    const particleGeo = new THREE.BufferGeometry();
    const particlePosAttr = new THREE.BufferAttribute(particlePosArr, 3);
    particleGeo.setAttribute("position", particlePosAttr);
    particleGeo.setAttribute("color", new THREE.BufferAttribute(particleColArr, 3));
    const particleMat = new THREE.PointsMaterial({
      size: isSwiftShader ? 0.048 : 0.062,
      vertexColors: true,
      transparent: true,
      opacity: isSwiftShader ? 0.56 : 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particleCloud = new THREE.Points(particleGeo, particleMat);
    tokamakGroup.add(particleCloud);

    // Asynchronous non-blocking WebGPU capability probe (0 ms T=0 stall!)
    let webgpuRunner: TokamakWebGpuComputeRunner | null = null;
    let unmounted = false;
    if (computeBadgeRef?.current) {
      computeBadgeRef.current.textContent = "WebGL2 · Fallback";
    }
    void detectComputeBackend().then(async (det) => {
      if (unmounted) return;
      if (det.backend === "webgpu" && !isSwiftShader) {
        const runner = await TokamakWebGpuComputeRunner.tryCreate(MAJOR_SCALE, minorAInit * 0.88);
        if (unmounted) {
          runner?.dispose();
          return;
        }
        if (runner) {
          webgpuRunner = runner;
          if (computeBadgeRef?.current) {
            computeBadgeRef.current.textContent = "WebGPU · 50K MHD";
          }
          return;
        }
      }
      if (computeBadgeRef?.current) {
        computeBadgeRef.current.textContent = `WebGL2 · ${fallbackParticleCount} MHD`;
      }
    });

    // -----------------------------------------------------------------------
    // 10. Wave 18 Living World Actors & Interactive Choreography Director
    // -----------------------------------------------------------------------
    const livingActors = new LivingTokamakActorsRig({ lowCostTier: isSwiftShader });
    scene.add(livingActors.root);

    let syncedActivityPhase: TokamakActivityPhaseId = liveRef.current.activityPhase;
    let syncedAutoCycle: boolean = liveRef.current.autoCycle;
    const activityDirector = new TokamakActivityDirector({
      initialPhase: syncedActivityPhase,
      autoCycle: syncedAutoCycle,
      onPhaseChange: (nextPhase) => {
        syncedActivityPhase = nextPhase;
        liveRef.current.activityPhase = nextPhase;
        onActivityPhaseChangeRef.current?.(nextPhase);
      },
    });
    livingActors.update({
      snapshot: activityDirector.getSnapshot(),
      energyGainQ: result.energyGainQ,
      coreTempKev: params.coreTempKev,
      toroidalFieldT: params.toroidalFieldT,
      safetyFactorQ95: result.safetyFactorQ95,
      locale: liveRef.current.locale,
    });

    // -----------------------------------------------------------------------
    // 10b. Direct 3D Raycasting + Dynamic Hover Callouts (Rule 7.2)
    // -----------------------------------------------------------------------
    const calloutManager = new HoverCalloutManager();
    const buildDynamicAnchor = (id: PickableComponentId): CalloutAnchor => {
      const st = liveRef.current;
      const r = st.result;
      const p = st.params;
      switch (id) {
        case "mgi_valve":
          return {
            id,
            worldPos: [5.71, 2.35, -2.78],
            title: "Neon MGI / SPI Valve",
            subtitle: `Mode ${p.mitigationMode.replace(/_/g, " ")} · Risk ${r.disruptionRiskScore.toFixed(0)}%`,
            badge: "CLICK TO QUENCH",
          };
        case "divertor":
          return {
            id,
            worldPos: [2.36, -1.96, 1.72],
            title: "Tungsten Divertor (54x)",
            subtitle: `q_div ${r.divertorHeatLoadMwM2.toFixed(2)} / 10.0 MW/m^2 · X-Point`,
            badge: r.divertorHeatLoadMwM2 > 10 ? "OVER LIMIT" : "NOMINAL",
          };
        case "nbi_port":
          return {
            id,
            worldPos: [-2.77, 0.95, 6.21],
            title: "1 MeV D0 Neutral Beam",
            subtitle: `P_aux ${p.auxHeatingMw.toFixed(0)} MW · P_fus ${r.fusionPowerMw.toFixed(0)} MW`,
            badge: "NBI PORT",
          };
        case "tf_coils":
          return {
            id,
            worldPos: [3.5, 2.35, -0.75],
            title: "18x Nb3Sn D-Coils (4.5K)",
            subtitle: `B_T ${p.toroidalFieldT.toFixed(1)} T · q95 = ${r.safetyFactorQ95.toFixed(2)}`,
            badge: "SUPERCONDUCTOR",
          };
        case "plasma":
        default:
          return {
            id: "plasma",
            worldPos: [2.55, 0.58, 1.85],
            title: "D-T Burning Plasma Core",
            subtitle: `Q=${r.energyGainQ.toFixed(2)} · T_i=${p.coreTempKev.toFixed(1)} keV · f_G=${r.greenwaldFraction.toFixed(2)}`,
            badge: r.mhdStabilityStatus.replace(/_/g, " "),
          };
      }
    };

    const raycastAtPointer = (ev: PointerEvent): PickableComponentId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      runtime.scratch.vec2A.set(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1,
      );
      runtime.scratch.raycaster.setFromCamera(runtime.scratch.vec2A, camera);
      const hits = runtime.scratch.raycaster.intersectObjects(pickableTargets, false);
      if (hits.length === 0) return null;
      return (hits[0].object.userData.pickId as PickableComponentId | undefined) ?? null;
    };

    let downX = 0;
    let downY = 0;
    const activeTouchPointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist: number | null = null;
    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
      if (ev.pointerType === "touch") {
        activeTouchPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (activeTouchPointers.size === 2) {
          const pts = Array.from(activeTouchPointers.values());
          lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        }
      }
    };
    const onPointerMove = (ev: PointerEvent) => {
      if (ev.pointerType === "touch" && activeTouchPointers.has(ev.pointerId)) {
        activeTouchPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (activeTouchPointers.size === 2) {
          const pts = Array.from(activeTouchPointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (lastPinchDist !== null && lastPinchDist > 8 && dist > 8) {
            const factor = Math.max(0.86, Math.min(1.16, lastPinchDist / dist));
            applyCameraZoomFactor(factor);
          }
          lastPinchDist = dist;
          return;
        }
      }
      const hit = raycastAtPointer(ev);
      liveRef.current.hoveredId = hit;
      renderer.domElement.style.cursor = hit ? "pointer" : "grab";
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (ev.pointerType === "touch") {
        activeTouchPointers.delete(ev.pointerId);
        if (activeTouchPointers.size < 2) {
          lastPinchDist = null;
        }
      }
      if (ev.button !== 0 && ev.pointerType === "mouse") return;
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 7) return;
      const hit = raycastAtPointer(ev);
      if (hit) {
        liveRef.current.selectedId = hit;
        onPickRef.current?.(hit);
      }
    };
    const onPointerCancel = (ev: PointerEvent) => {
      activeTouchPointers.delete(ev.pointerId);
      if (activeTouchPointers.size < 2) {
        lastPinchDist = null;
      }
    };
    const onPointerLeave = () => {
      liveRef.current.hoveredId = null;
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerCancel);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);

    // -----------------------------------------------------------------------
    // 11. State Synchronization, Guided Cinematic Tour & Smooth Camera Presets
    // -----------------------------------------------------------------------
    let activePreset = liveRef.current.cameraPreset;
    let lastResetToken = liveRef.current.resetCameraToken;
    let lastZoomToken = liveRef.current.zoomStepToken;
    let lastQ95ForLines = result.safetyFactorQ95;
    let lastShadowGeoKey = "";
    let camTransitioning = false;
    let camTarget = getCameraTarget(activePreset);

    let syncedTourActive = liveRef.current.tourActive;
    const guidedTour = new TokamakGuidedTourController({
      enabled: syncedTourActive,
      onStopChange: (stopId) => {
        onTourStopChangeRef.current?.(stopId);
      },
    });
    const audioTelemetryScratch = {
      toroidalFieldT: params.toroidalFieldT,
      auxHeatingMw: params.auxHeatingMw,
      energyGainQ: result.energyGainQ,
      nbiBeamPower: 0,
      elmAlertLevel: 0,
      ignitionCrownGlow: 0,
      quenchLevel: 0,
      activePhase: liveRef.current.activityPhase as TokamakActivityPhaseId,
      isPlaying: true,
    };

    controls.addEventListener("start", () => {
      camTransitioning = false;
      renderer.domElement.style.cursor = "grabbing";
      if (guidedTour.isEnabled) {
        guidedTour.setEnabled(false);
        syncedTourActive = false;
        liveRef.current.tourActive = false;
        onTourActiveChangeRef.current?.(false);
      }
    });
    controls.addEventListener("end", () => {
      renderer.domElement.style.cursor = liveRef.current.hoveredId ? "pointer" : "grab";
    });

    const syncStateToScene = () => {
      const st = liveRef.current;
      const r = st.result;
      const p = st.params;

      // Toggle removable 90 deg cryostat cutaway sector & front-coil retraction for close views
      removableSectorGroup.visible = !st.cryostatCutaway;
      const retractFrontCoils =
        !guidedTour.isEnabled && (st.cameraPreset === "POLOIDAL" || st.cameraPreset === "DIVERTOR");
      updateTfCoilInstances(retractFrontCoils);

      // Update lighting preset (dirty-checked shadow invalidation!)
      if (st.lightingPreset === "HALL_INSPECTION") {
        scene.background = runtime.scratch.colorA.setHex(0x28243f);
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.setHex(0x2c2745);
          scene.fog.density = 0.008;
        }
        keyLight.color.setHex(0xffffff);
        keyLight.intensity = 4.2;
        rimLight.color.setHex(0xc4ddff);
        rimLight.intensity = 2.45;
        warmKicker.color.setHex(0xffc07a);
        warmKicker.intensity = 1.65;
        hemiLight.color.setHex(0xe8f0ff);
        hemiLight.groundColor.setHex(0x4b4166);
        hemiLight.intensity = 2.0;
        pmremRig.applyToScene(scene, 1.52);
        renderer.toneMappingExposure = 1.38;
        domeMat.uniforms.uZenithColor.value.set("#363058");
        domeMat.uniforms.uWallColor.value.set("#4c4270");
        domeMat.uniforms.uInspectionBoost.value = 1.0;
      } else if (st.lightingPreset === "CRYO_QUENCH") {
        scene.background = runtime.scratch.colorA.setHex(0x061924);
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.setHex(0x08202e);
          scene.fog.density = 0.015;
        }
        keyLight.color.setHex(0x8ff6ff);
        keyLight.intensity = 2.95;
        rimLight.color.setHex(0x26f0c0);
        rimLight.intensity = 2.65;
        warmKicker.color.setHex(0x38bdf8);
        warmKicker.intensity = 1.35;
        hemiLight.color.setHex(0x8af5fc);
        hemiLight.groundColor.setHex(0x0d2836);
        hemiLight.intensity = 1.35;
        pmremRig.applyToScene(scene, 1.24);
        renderer.toneMappingExposure = 1.22;
        domeMat.uniforms.uZenithColor.value.set("#082430");
        domeMat.uniforms.uWallColor.value.set("#0d3444");
        domeMat.uniforms.uInspectionBoost.value = 0.6;
      } else {
        scene.background = runtime.scratch.colorA.setHex(0x0c0914);
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.setHex(0x0e0a19);
          scene.fog.density = 0.017;
        }
        keyLight.color.setHex(0xf6e6ff);
        keyLight.intensity = 2.45;
        rimLight.color.setHex(0x38d9eb);
        rimLight.intensity = 1.55;
        warmKicker.color.setHex(0xff8c42);
        warmKicker.intensity = 1.05;
        hemiLight.color.setHex(0xb99cff);
        hemiLight.groundColor.setHex(0x1b1429);
        hemiLight.intensity = 1.02;
        pmremRig.applyToScene(scene, 1.12);
        renderer.toneMappingExposure = 1.15;
        domeMat.uniforms.uZenithColor.value.set("#130d24");
        domeMat.uniforms.uWallColor.value.set("#1d1530");
        domeMat.uniforms.uInspectionBoost.value = 0.0;
      }

      // Sync helical magnetic field lines if q95 shifted meaningfully
      if (Math.abs(lastQ95ForLines - r.safetyFactorQ95) > 0.05) {
        lastQ95ForLines = r.safetyFactorQ95;
        writeHelicalFieldSegments(
          fieldLineBuf,
          MAJOR_SCALE,
          minorAInit,
          p.elongation,
          p.triangularity,
          r.safetyFactorQ95,
          FIELD_SEGS_PER_LINE,
        );
        (fieldLineGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      }

      // Sync Saddle Coil AI feedback luminance
      const saddleActive =
        p.mitigationMode === "MAGNETIC_FEEDBACK" || p.mitigationMode === "HYBRID_AI_MGI";
      saddleMat.emissiveIntensity = saddleActive ? 1.4 : 0.14;
      saddleMat.color.setHex(saddleActive ? 0x26d9e8 : 0x3b3654);

      // Sync Separatrix cage & Field lines visibility for Flux-Surface mode
      const isFluxMode = st.visualMode === "FLUX_SURFACES";
      separatrixMat.uniforms.uOpacity.value = isFluxMode ? 0.62 : 0.18;
      fieldLineMat.opacity = isFluxMode ? 0.98 : 0.62;

      // Sync Divertor heat flux shader uniforms
      divertorMat.uniforms.uDivertorHeat.value = r.divertorHeatLoadMwM2;
      divertorMat.uniforms.uLimitHeat.value = r.divertorLimitMwM2;

      // Sync NBI beam intensity proportional to P_aux
      nbiBeamMat.uniforms.uOpacity.value = Math.min(0.9, 0.35 + (p.auxHeatingMw / 100) * 0.55);

      // Sync Plasma core temperature & safety factor
      const tempNorm = Math.min(1.0, Math.max(0.15, (p.coreTempKev - 4) / 22));
      plasmaCoreMat.uniforms.uSafetyFactorQ.value = r.safetyFactorQ95;
      plasmaMantleMat.uniforms.uSafetyFactorQ.value = r.safetyFactorQ95;
      plasmaCoreMat.uniforms.uTempNorm.value = tempNorm;
      plasmaMantleMat.uniforms.uTempNorm.value = tempNorm;

      // Refresh cached shadow map ONLY when shadow-casting geometry mutates (zero slider drag re-bake!)
      const shadowGeoKey = `${st.cryostatCutaway ? 1 : 0}|${retractFrontCoils ? 1 : 0}`;
      if (shadowGeoKey !== lastShadowGeoKey) {
        lastShadowGeoKey = shadowGeoKey;
        runtime.invalidateShadows();
      }
      st.dirty = false;
    };

    syncStateToScene();

    let simTime = 0;
    runtime.start((dt, _elapsed) => {
      const st = liveRef.current;

      if (st.tourActive !== syncedTourActive) {
        syncedTourActive = st.tourActive;
        guidedTour.setEnabled(syncedTourActive, {
          posX: camera.position.x,
          posY: camera.position.y,
          posZ: camera.position.z,
          lookX: controls.target.x,
          lookY: controls.target.y,
          lookZ: controls.target.z,
        });
        if (syncedTourActive) {
          camTransitioning = false;
        }
        st.dirty = true;
      }

      if (st.cameraPreset !== activePreset || st.resetCameraToken !== lastResetToken) {
        activePreset = st.cameraPreset;
        lastResetToken = st.resetCameraToken;
        if (guidedTour.isEnabled) {
          guidedTour.setEnabled(false);
          syncedTourActive = false;
          st.tourActive = false;
          onTourActiveChangeRef.current?.(false);
        }
        camTarget = getCameraTarget(activePreset);
        if (isSwiftShader) {
          camera.position.copy(camTarget.pos);
          controls.target.copy(camTarget.look);
          camTransitioning = false;
        } else {
          camTransitioning = true;
        }
        st.dirty = true;
      }

      if (st.zoomStepToken !== lastZoomToken) {
        lastZoomToken = st.zoomStepToken;
        camTransitioning = false;
        if (guidedTour.isEnabled) {
          guidedTour.setEnabled(false);
          syncedTourActive = false;
          st.tourActive = false;
          onTourActiveChangeRef.current?.(false);
        }
        applyCameraZoomFactor(st.zoomStepDir > 0 ? 0.85 : 1.18);
      }

      if (st.dirty) {
        syncStateToScene();
      }

      const motionScale = reducedMotionRef.current ? 0.18 : 1.0;
      const simDt = isPlayingRef.current ? dt * motionScale : 0;
      simTime += simDt;

      // Sync external React choreography phase / autoCycle props into Activity Director
      if (st.activityPhase !== syncedActivityPhase) {
        syncedActivityPhase = st.activityPhase;
        activityDirector.selectPhase(syncedActivityPhase, false);
      }
      if (st.autoCycle !== syncedAutoCycle) {
        syncedAutoCycle = st.autoCycle;
        activityDirector.setAutoCycle(syncedAutoCycle);
      }

      const directorSnap = activityDirector.step(
        isPlayingRef.current ? dt : 0,
        reducedMotionRef.current,
      );
      livingActors.update({
        snapshot: directorSnap,
        energyGainQ: st.result.energyGainQ,
        coreTempKev: st.params.coreTempKev,
        toroidalFieldT: st.params.toroidalFieldT,
        safetyFactorQ95: st.result.safetyFactorQ95,
        quenchLevel: st.quenchCurrent,
        locale: st.locale,
      });

      // Wave 19C+21A Guided Cinematic Camera Tour OR smooth camera preset damping
      if (guidedTour.isEnabled) {
        const tourPose = guidedTour.step(
          isPlayingRef.current ? dt : 0,
          reducedMotionRef.current,
        );
        const tourAlpha = 1 - Math.exp(-12.0 * dt);
        runtime.scratch.vec3A.set(tourPose.posX, tourPose.posY, tourPose.posZ);
        runtime.scratch.vec3B.set(tourPose.lookX, tourPose.lookY, tourPose.lookZ);
        camera.position.lerp(runtime.scratch.vec3A, tourAlpha);
        controls.target.lerp(runtime.scratch.vec3B, tourAlpha);
      } else if (camTransitioning) {
        const alpha = 1 - Math.exp(-5.4 * dt);
        camera.position.lerp(camTarget.pos, alpha);
        controls.target.lerp(camTarget.look, alpha);
        if (
          camera.position.distanceTo(camTarget.pos) < 0.04 &&
          controls.target.distanceTo(camTarget.look) < 0.04
        ) {
          camTransitioning = false;
        }
      }
      controls.update();
      const clampedOrbit = clampTokamakOrbitCamera(
        camera.position.x,
        camera.position.y,
        camera.position.z,
        controls.target.x,
        controls.target.y,
        controls.target.z,
        orbitClampScratch,
      );
      camera.position.set(clampedOrbit.camX, clampedOrbit.camY, clampedOrbit.camZ);
      controls.target.set(clampedOrbit.targetX, clampedOrbit.targetY, clampedOrbit.targetZ);

      const hallVis = computeTokamakHallCutaway(
        camera.position.x,
        camera.position.y,
        camera.position.z,
        st.cryostatCutaway,
        hallCutawayScratch,
      );
      luminaireRing.visible = hallVis.showLuminaireRing;
      pitCollar.visible = hallVis.showOverheadRings;
      craneRail.visible = hallVis.showOverheadRings;
      cryoTopLid.visible = hallVis.showCryoTopLid;
      cryoCutawayShellGroup.rotation.y = hallVis.shellRotationY;

      // Smoothly damp MHD physics shader targets coupled cleanly with Living World choreography
      const targetKink =
        st.visualMode === "ELM_INSTABILITY"
          ? Math.max(0.65, st.result.kinkWobbleAmplitude)
          : Math.max(st.result.kinkWobbleAmplitude, directorSnap.elmAlertLevel * 0.34);
      const targetElm =
        st.visualMode === "ELM_INSTABILITY"
          ? 0.95
          : Math.max(
              st.result.disruptionRiskScore > 45 ? 0.45 : 0.1,
              directorSnap.elmAlertLevel * 0.85,
            );
      const mgiActive =
        st.visualMode === "MGI_QUENCH" ||
        st.lightingPreset === "CRYO_QUENCH" ||
        st.params.mitigationMode === "MGI_SHATTERED_PELLET" ||
        (st.params.mitigationMode === "HYBRID_AI_MGI" && st.result.disruptionRiskScore > 25);
      const targetQuench =
        st.visualMode === "MGI_QUENCH" || st.lightingPreset === "CRYO_QUENCH"
          ? 1.0
          : mgiActive
            ? 0.58
            : 0.0;

      st.wobbleCurrent = dampValue(st.wobbleCurrent, targetKink, 4.5, dt);
      st.elmCurrent = dampValue(st.elmCurrent, targetElm, 4.5, dt);
      st.quenchCurrent = dampValue(st.quenchCurrent, targetQuench, 4.2, dt);

      // Wave 19C Opt-in Procedural Web Audio Foley live modulation (zero-alloc, no-op when muted)
      const foley = audioFoleyBridgeRef.current?.current;
      if (foley && foley.isEnabled) {
        audioTelemetryScratch.toroidalFieldT = st.params.toroidalFieldT;
        audioTelemetryScratch.auxHeatingMw = st.params.auxHeatingMw;
        audioTelemetryScratch.energyGainQ = st.result.energyGainQ;
        audioTelemetryScratch.nbiBeamPower = directorSnap.nbiBeamPower;
        audioTelemetryScratch.elmAlertLevel = directorSnap.elmAlertLevel;
        audioTelemetryScratch.ignitionCrownGlow = directorSnap.ignitionCrownGlow;
        audioTelemetryScratch.quenchLevel = st.quenchCurrent;
        audioTelemetryScratch.activePhase = directorSnap.activePhase;
        audioTelemetryScratch.isPlaying = isPlayingRef.current;
        foley.update(audioTelemetryScratch);
      }

      // Modulate superconducting TF cryo ribbons, NBI beam & saddle feedback from Activity Director
      cryoRibbonMat.emissiveIntensity =
        0.65 + directorSnap.coilChargeGlow * 1.15 + 0.12 * Math.sin(simTime * 4.2);
      nbiBeamMat.uniforms.uOpacity.value = Math.min(
        0.96,
        0.2 + (st.params.auxHeatingMw / 120) * 0.34 + directorSnap.nbiBeamPower * 0.48,
      );
      const saddleActiveLive =
        st.params.mitigationMode === "MAGNETIC_FEEDBACK" ||
        st.params.mitigationMode === "HYBRID_AI_MGI";
      saddleMat.emissiveIntensity =
        (saddleActiveLive ? 1.25 : 0.25) + directorSnap.elmFeedbackClamp * 0.95;

      // Update GLSL uniforms (0 heap allocations)
      plasmaCoreMat.uniforms.uTime.value = simTime;
      plasmaCoreMat.uniforms.uKinkAmp.value = st.wobbleCurrent;
      plasmaCoreMat.uniforms.uElmAmp.value = st.elmCurrent;
      plasmaCoreMat.uniforms.uQuenchWave.value = st.quenchCurrent;

      plasmaMantleMat.uniforms.uTime.value = simTime;
      plasmaMantleMat.uniforms.uKinkAmp.value = st.wobbleCurrent;
      plasmaMantleMat.uniforms.uElmAmp.value = st.elmCurrent;
      plasmaMantleMat.uniforms.uQuenchWave.value = st.quenchCurrent;

      divertorMat.uniforms.uTime.value = simTime;
      divertorMat.uniforms.uQuenchWave.value = st.quenchCurrent;

      separatrixMat.uniforms.uTime.value = simTime;
      nbiBeamMat.uniforms.uTime.value = simTime;
      mgiJetMat.uniforms.uTime.value = simTime;
      mgiJetMat.uniforms.uOpacity.value = st.quenchCurrent * 0.85;
      mgiJet.visible = st.quenchCurrent > 0.01;
      mgiCollarMat.emissiveIntensity = 0.8 + st.quenchCurrent * 1.4 + 0.25 * Math.sin(simTime * 4.0);

      // Step Wave 12+19A MHD plasma compute particles (WebGPU 50K or 4K SW / 6K WebGL2 zero-alloc buffer)
      if (simDt > 0) {
        if (webgpuRunner) {
          webgpuRunner.dispatchStep(
            {
              majorRadiusM: st.params.majorRadiusM,
              minorRadiusM: st.params.minorRadiusM,
              toroidalFieldT: st.params.toroidalFieldT,
              kinkPerturbation: st.wobbleCurrent,
            },
            st.result.safetyFactorQ95,
            simDt,
          );
        }
        stepTokamakParticlesInPlace(
          particleStateBuf,
          fallbackParticleCount,
          {
            dt: simDt,
            majorRadiusR0: MAJOR_SCALE,
            minorRadiusA: minorAInit * 0.88,
            safetyFactorQ: st.result.safetyFactorQ95,
            toroidalOmega: 0.45 * Math.max(1.0, st.params.toroidalFieldT),
            radialConfinement: Math.max(0.97, 1.0 - st.wobbleCurrent * 0.02),
          },
          particlePosArr,
          st.params.elongation,
        );
        particlePosAttr.needsUpdate = true;
      }

      // Update dynamic 3D callout pin via direct DOM refs using cached viewport dims (0 DOM layout reads in rAF!)
      const activeCalloutId = st.hoveredId ?? st.selectedId;
      const pin = calloutManager.projectActivePin(
        buildDynamicAnchor(activeCalloutId),
        camera,
        viewportW,
        viewportH,
      );
      if (calloutCardRef.current) {
        if (pin && pin.visible) {
          calloutCardRef.current.style.opacity = "1";
          calloutCardRef.current.style.transform = `translate3d(${pin.cardX.toFixed(0)}px, ${pin.cardY.toFixed(0)}px, 0)`;
          if (calloutTitleRef.current) calloutTitleRef.current.textContent = pin.title;
          if (calloutSubRef.current) calloutSubRef.current.textContent = pin.subtitle;
          if (calloutBadgeRef.current) calloutBadgeRef.current.textContent = pin.badge;
        } else {
          calloutCardRef.current.style.opacity = "0";
        }
      }
    });

    return () => {
      unmounted = true;
      webgpuRunner?.dispose();
      webgpuRunner = null;
      renderer.domElement.removeEventListener("contextmenu", onCanvasContextMenu);
      renderer.domElement.removeEventListener("wheel", onCanvasWheel);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerCancel);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      livingActors.dispose();
      controls.dispose();
      runtime.dispose();
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="tokamak-fallback" role="img" aria-label={t.sceneHud.fallbackTitle}>
        <div className="fallback-copy">
          <strong>{t.sceneHud.fallbackTitle}</strong>
          <span>{t.sceneHud.fallbackSub}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="tokamak-canvas-shell">
      <div ref={mountRef} className="tokamak-canvas-mount" />

      {/* Dynamic 3D-projected component callout (Rule 11: solid architectural fill, 0 backdrop-blur!) */}
      <div ref={calloutCardRef} className="stage-callout-card" aria-live="polite">
        <div className="callout-head">
          <div ref={calloutTitleRef} className="callout-title">
            D-T Burning Plasma Core
          </div>
          <span ref={calloutBadgeRef} className="callout-badge">
            MHD STABLE
          </span>
        </div>
        <div ref={calloutSubRef} className="callout-sub mono">
          Q={result.energyGainQ.toFixed(2)} | T_i={params.coreTempKev.toFixed(1)} keV
        </div>
      </div>

      {/* Bottom Viewport Telemetry Bar (Rule 11: zero backdrop-blur!) */}
      <div className="tokamak-hud-bottom">
        <span className="hud-chip hud-chip-violet">
          {t.sceneHud.helicalPitch}: {result.safetyFactorQ95.toFixed(2)}
        </span>
        <span className="hud-chip hud-chip-orange">
          q_div: {result.divertorHeatLoadMwM2.toFixed(2)} MW/m^2
        </span>
        <span className="hud-chip hud-chip-cyan">
          {t.sceneHud.coilsLabel}
        </span>
        <span className="hud-chip hud-chip-muted">{t.sceneHud.dragHint}</span>
      </div>
    </div>
  );
});

TokamakScene3D.displayName = "TokamakScene3D";

export default TokamakScene3D;
