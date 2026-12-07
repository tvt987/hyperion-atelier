import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  ObsidianLabPMREM,
  StudioStageRuntime,
  HoverCalloutManager,
  LivingAbyssalWorld,
  createArchitecturalConcretePbr,
  createBrushedMetalPbr,
  createBathymetrySonarMaterial,
  createHydrothermalPlumeMaterial,
  createPelagicSurfaceMaterial,
  createSonarSwathFanMaterial,
  type CalloutAnchor,
  type ProjectedCalloutPin,
  type TvtStageMetrics,
} from "../graphics";
import {
  AbyssalActivityDirector,
  BENTHIC_LANDER_WORLD_X,
  BENTHIC_LANDER_WORLD_Z,
  type AbyssalActivityPhase,
} from "./abyssalActivityDirector";
import {
  AbyssalGuidedTourDirector,
  type GuidedTourStopId,
} from "./abyssalGuidedTour";
import { SonarAudioFoleyEngine } from "./sonarAudioFoley";
import {
  seabedDepthM,
  type BeaconEvalResponse,
  type OceanProvince,
  type RayTraceResponse,
  type SitePreset,
} from "./sonarAcoustics";

export type CameraPreset =
  | "TRENCH"
  | "AUV_CHASE"
  | "CHIMNEY_MACRO"
  | "SOFAR_PROFILE";

export type LightingVisualMode = "ABYSSAL_PELAGIC" | "SONAR_BACKSCATTER";
export type StageClickMode = "TARGET_BEACON" | "SOFAR_SOURCE" | "INSPECT";

export interface StageOverlaysState {
  swathPaint: boolean;
  contours: boolean;
  sofarRays: boolean;
  shadowMask: boolean;
}

export interface DeployedBeaconState {
  worldX: number;
  worldZ: number;
  seabedDepthM: number;
  targetRangeKm: number;
  targetDepthM: number;
}

export interface AbyssalSceneSyncState {
  sitePreset: SitePreset;
  province: OceanProvince;
  auvAltitudeM: number;
  swathAngleDeg: number;
  frequencyKhz: number;
  auvSpeedMs: number;
  sourceDepthM: number;
  sofarAxisDepthM: number;
  missionProgress: number; // 0..1
  scanning: boolean;
  cameraPreset: CameraPreset;
  cameraResetSignal: number;
  visualMode: LightingVisualMode;
  clickMode: StageClickMode;
  overlays: StageOverlaysState;
  rayTrace: RayTraceResponse;
  beacon: DeployedBeaconState;
  beaconEval: BeaconEvalResponse;
  selectedAssetId: string | null;
  activityPhase: AbyssalActivityPhase;
  autoCycleActivity: boolean;
  tourActive: boolean;
  audioEnabled: boolean;
  lang: "en" | "vi";
}

export interface AbyssalSceneCallbacks {
  onDeployBeacon?: (next: DeployedBeaconState) => void;
  onRelocateSourceDepth?: (depthM: number) => void;
  onSelectAsset?: (assetId: string | null) => void;
  onCalloutsUpdate?: (pins: ProjectedCalloutPin[]) => void;
  onFpsUpdate?: (label: string, metrics: TvtStageMetrics) => void;
  onMissionProgressTick?: (progress: number) => void;
  onActivityPhaseChange?: (phase: AbyssalActivityPhase) => void;
  onTourStopChange?: (stopId: GuidedTourStopId, stopIndex: number) => void;
  onTourActiveChange?: (active: boolean) => void;
}

export const WORLD_EXTENT_M = 1200;
export const SCENE_SPAN = 26;
export const METERS_TO_SCENE = SCENE_SPAN / WORLD_EXTENT_M;
export const SEAFLOOR_GRID_SEGMENTS = 112; // Hard cap <= 112x112 (25,088 tris)

const PELAGIC_TOP_Y = 8.55;
const PELAGIC_BOTTOM_Y = 3.1;
const CUTAWAY_FLOOR_Y = -4.65;

export function depthToSceneY(depthM: number): number {
  return ((3220 - depthM) / 1400) * 6.0;
}

export function pelagicDepthToY(depthM: number, maxDepthM = 4000): number {
  const frac = Math.max(0, Math.min(1, depthM / Math.max(1000, maxDepthM)));
  return PELAGIC_TOP_Y - 0.35 - frac * (PELAGIC_TOP_Y - 0.35 - PELAGIC_BOTTOM_Y);
}

export function pelagicYToDepth(y: number, maxDepthM = 4000): number {
  const top = PELAGIC_TOP_Y - 0.35;
  const span = Math.max(0.5, top - PELAGIC_BOTTOM_Y);
  const frac = Math.max(0.02, Math.min(0.98, (top - y) / span));
  return Math.round(frac * maxDepthM);
}

/** Deterministic fast 2D hash for procedural micro-relief & boulder placement */
function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function smoothNoise2D(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
}

function ridgedBasaltDetail(xM: number, yM: number, seed: number): number {
  const n1 = 1 - Math.abs(smoothNoise2D(xM * 0.011, yM * 0.011, seed) * 2 - 1);
  const n2 = 1 - Math.abs(smoothNoise2D(xM * 0.028 + 7.3, yM * 0.028 - 4.1, seed + 29) * 2 - 1);
  const n3 = smoothNoise2D(xM * 0.062 - 2.1, yM * 0.062 + 9.4, seed + 67);
  return Math.max(0, Math.min(1, n1 * n1 * 0.52 + n2 * n2 * 0.32 + n3 * 0.16));
}

/**
 * Smooth planar UV projection for ExtrudeGeometry and custom bevel meshes.
 * Prevents UV stretching / 90-deg bevel zebra aliasing (#290 / #296).
 */
export function normalizePlanarUvs(
  geo: THREE.BufferGeometry,
  scale = 0.45,
  axis: "xy" | "xz" = "xy"
): THREE.BufferGeometry {
  const pos = geo.getAttribute("position");
  if (!pos) return geo;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (axis === "xz") {
      uvs[i * 2] = x * scale + 0.5;
      uvs[i * 2 + 1] = z * scale + 0.5;
    } else {
      uvs[i * 2] = x * scale + 0.5;
      uvs[i * 2 + 1] = y * scale + 0.5;
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geo;
}

interface VentSiteCoords {
  readonly vents: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ];
  readonly seed: number;
}

const SITE_VENT_COORDS: Record<SitePreset, VentSiteCoords> = {
  MARIANA_HYDROTHERMAL: {
    vents: [
      [205, -35],
      [158, 52],
      [125, 245],
    ],
    seed: 109,
  },
  MID_ATLANTIC_RIDGE: {
    vents: [
      [-235, -30],
      [245, 55],
      [12, -165],
    ],
    seed: 217,
  },
  SUBMARINE_CANYON: {
    vents: [
      [-185, -75],
      [210, 45],
      [-95, 195],
    ],
    seed: 331,
  },
};

function evaluatedGeologyY(xM: number, yM: number, sitePreset: SitePreset): number {
  const baseDepth = seabedDepthM(xM, yM, sitePreset);
  const seed = SITE_VENT_COORDS[sitePreset].seed;
  const ridge = ridgedBasaltDetail(xM, yM, seed);
  // Subtle +/- 26m geological crag modulation keeping exact macroscopic trench/seamount parity
  const reliefDelta = (ridge - 0.48) * 52.0;
  return depthToSceneY(baseDepth - reliefDelta);
}

/**
 * Bakes static slope, hypsometry, volcanic basalt fracture, and hydrothermal
 * sulfide weights ONCE into a 512x512 DataTexture (zero per-fragment noise).
 */
export function bakeSiteBathymetryDataTexture(
  sitePreset: SitePreset,
  size = 512
): THREE.DataTexture {
  const data = new Uint8Array(new ArrayBuffer(size * size * 4));
  const { vents, seed } = SITE_VENT_COORDS[sitePreset];
  const half = WORLD_EXTENT_M * 0.5;
  const eps = 14.0;

  for (let row = 0; row < size; row++) {
    const v = row / (size - 1);
    // PlaneGeometry rotated -PI/2 has v=1 at -Z (north) and v=0 at +Z (south)
    const yM = (0.5 - v) * WORLD_EXTENT_M;
    for (let col = 0; col < size; col++) {
      const u = col / (size - 1);
      const xM = (u - 0.5) * WORLD_EXTENT_M;

      const dC = seabedDepthM(xM, yM, sitePreset);
      const dX = seabedDepthM(Math.min(half, xM + eps), yM, sitePreset);
      const dY = seabedDepthM(xM, Math.min(half, yM + eps), sitePreset);

      const elevNorm = Math.max(0.02, Math.min(0.98, (4150 - dC) / 2150));
      const gradX = (dX - dC) / eps;
      const gradY = (dY - dC) / eps;
      const slope = Math.max(0, Math.min(1, Math.hypot(gradX, gradY) * 0.28));
      const fracture = ridgedBasaltDetail(xM, yM, seed);

      let sulfide = 0;
      for (const [vx, vy] of vents) {
        const dist = Math.hypot(xM - vx, yM - vy);
        sulfide = Math.max(sulfide, Math.exp(-((dist / 135) ** 2)));
      }

      const idx = (row * size + col) * 4;
      data[idx] = Math.round(elevNorm * 255);
      data[idx + 1] = Math.round(slope * 255);
      data[idx + 2] = Math.round(fracture * 255);
      data[idx + 3] = Math.round(Math.min(1, sulfide) * 255);
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function buildSeafloorGeometry(
  sitePreset: SitePreset,
  segments = SEAFLOOR_GRID_SEGMENTS
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(SCENE_SPAN, SCENE_SPAN, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i);
    const sz = pos.getZ(i);
    pos.setY(i, evaluatedGeologyY(sx / METERS_TO_SCENE, sz / METERS_TO_SCENE, sitePreset));
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds solid geological crustal cutaway skirts around all 4 perimeter faces */
function buildCrustalCutawaySkirtGeometry(sitePreset: SitePreset): THREE.BufferGeometry {
  const segs = 64;
  const half = SCENE_SPAN * 0.5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushSide = (
    samplePoint: (t: number) => readonly [number, number],
    uOffset: number
  ) => {
    const baseVertex = positions.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const [sx, sz] = samplePoint(t);
      const topY = evaluatedGeologyY(sx / METERS_TO_SCENE, sz / METERS_TO_SCENE, sitePreset);
      positions.push(sx, topY, sz);
      uvs.push(uOffset + t * 2.5, (topY - CUTAWAY_FLOOR_Y) * 0.25);
      positions.push(sx, CUTAWAY_FLOOR_Y, sz);
      uvs.push(uOffset + t * 2.5, 0);
    }
    for (let i = 0; i < segs; i++) {
      const a = baseVertex + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  };

  // South (+Z), East (+X), North (-Z), West (-X) outward winding
  pushSide((t) => [-half + t * SCENE_SPAN, half], 0);
  pushSide((t) => [half, half - t * SCENE_SPAN], 2.5);
  pushSide((t) => [half - t * SCENE_SPAN, -half], 5.0);
  pushSide((t) => [-half, -half + t * SCENE_SPAN], 7.5);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted Hydrodynamic AUV (HUGIN-6000 class): Lathe hull, X-tail hydrofoils, Kort nozzle & 5-blade prop */
function buildSculptedAuvAssembly(
  titaniumMat: THREE.MeshStandardMaterial,
  compositeAmberMat: THREE.MeshStandardMaterial,
  obsidianMat: THREE.MeshStandardMaterial,
  bronzeMat: THREE.MeshStandardMaterial,
  cyanGlowMat: THREE.MeshBasicMaterial
): { group: THREE.Group; propeller: THREE.Group; hitMesh: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = "auv-hugin-6000";

  // 1. Lathe hydrodynamic torpedo hull along +Z
  const hullProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.48),
    new THREE.Vector2(0.11, -1.32),
    new THREE.Vector2(0.22, -1.04),
    new THREE.Vector2(0.32, -0.68),
    new THREE.Vector2(0.37, -0.25),
    new THREE.Vector2(0.38, 0.32),
    new THREE.Vector2(0.36, 0.78),
    new THREE.Vector2(0.29, 1.12),
    new THREE.Vector2(0.18, 1.32),
    new THREE.Vector2(0.06, 1.44),
    new THREE.Vector2(0.0, 1.47),
  ];
  const hullGeo = new THREE.LatheGeometry(hullProfile, 24);
  hullGeo.rotateX(Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, compositeAmberMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // 2. Machined titanium forward acoustic payload collar & sensor nose fairing
  const collarGeo = new THREE.CylinderGeometry(0.388, 0.388, 0.56, 24);
  collarGeo.rotateX(Math.PI / 2);
  const collarMesh = new THREE.Mesh(collarGeo, titaniumMat);
  collarMesh.position.z = 0.45;
  collarMesh.castShadow = true;
  group.add(collarMesh);

  const noseRingGeo = new THREE.TorusGeometry(0.28, 0.032, 10, 24);
  const noseRing = new THREE.Mesh(noseRingGeo, obsidianMat);
  noseRing.position.z = 1.08;
  group.add(noseRing);

  // 3. Under-belly 128-beam MBES phased-array transducer gondola (ExtrudeGeometry w/ normalized UVs)
  const podShape = new THREE.Shape();
  podShape.moveTo(-0.22, 0);
  podShape.lineTo(0.22, 0);
  podShape.lineTo(0.16, -0.18);
  podShape.lineTo(-0.16, -0.18);
  podShape.closePath();
  const podGeo = new THREE.ExtrudeGeometry(podShape, {
    depth: 1.05,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  podGeo.translate(0, -0.26, -0.45);
  normalizePlanarUvs(podGeo, 0.85, "xy");
  const podMesh = new THREE.Mesh(podGeo, obsidianMat);
  group.add(podMesh);

  const arrayStripGeo = new THREE.BoxGeometry(0.26, 0.045, 0.92);
  const arrayStrip = new THREE.Mesh(arrayStripGeo, cyanGlowMat);
  arrayStrip.position.set(0, -0.44, 0.08);
  group.add(arrayStrip);

  // 4. Vectored X-tail control fins (4 beveled hydrofoils @ +/-45 deg, normalized UVs)
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.54, -0.12);
  finShape.lineTo(0.46, -0.44);
  finShape.lineTo(0, -0.34);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  finGeo.translate(0.14, 0.17, -0.016);
  finGeo.rotateY(Math.PI / 2);
  normalizePlanarUvs(finGeo, 0.9, "xy");
  const xAngles = [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.25, -Math.PI * 0.75];
  for (const ang of xAngles) {
    const fin = new THREE.Mesh(finGeo, obsidianMat);
    fin.position.set(0, 0, -1.04);
    fin.rotation.z = ang;
    group.add(fin);
  }

  // 5. Shrouded Kort-nozzle thruster duct (Lathe) + spinning 5-blade skewed bronze propeller
  const shroudPts = [
    new THREE.Vector2(0.24, -0.16),
    new THREE.Vector2(0.29, -0.08),
    new THREE.Vector2(0.29, 0.08),
    new THREE.Vector2(0.25, 0.16),
    new THREE.Vector2(0.22, 0.08),
    new THREE.Vector2(0.22, -0.08),
    new THREE.Vector2(0.24, -0.16),
  ];
  const shroudGeo = new THREE.LatheGeometry(shroudPts, 24);
  shroudGeo.rotateX(Math.PI / 2);
  const shroudMesh = new THREE.Mesh(shroudGeo, titaniumMat);
  shroudMesh.position.z = -1.42;
  group.add(shroudMesh);

  const propeller = new THREE.Group();
  propeller.position.z = -1.42;
  const hubGeo = new THREE.ConeGeometry(0.065, 0.24, 12);
  hubGeo.rotateX(-Math.PI / 2);
  propeller.add(new THREE.Mesh(hubGeo, bronzeMat));
  const bladeGeo = new THREE.BoxGeometry(0.032, 0.19, 0.075);
  for (let i = 0; i < 5; i++) {
    const blade = new THREE.Mesh(bladeGeo, bronzeMat);
    const a = (i / 5) * Math.PI * 2;
    blade.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0);
    blade.rotation.z = a;
    blade.rotation.y = 0.42;
    propeller.add(blade);
  }
  group.add(propeller);

  // 6. Twin forward LED floodlights & dorsal acoustic USBL mast
  const lampGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.16, 12);
  lampGeo.rotateX(Math.PI / 2);
  const beamGeo = new THREE.ConeGeometry(0.42, 2.2, 14, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 1.15);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x93f5ff,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(lampGeo, titaniumMat);
    lamp.position.set(side * 0.22, -0.12, 1.02);
    group.add(lamp);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side * 0.22, -0.14, 1.08);
    beam.rotation.x = 0.22;
    group.add(beam);
  }

  const mastGeo = new THREE.CylinderGeometry(0.028, 0.042, 0.34, 10);
  const mast = new THREE.Mesh(mastGeo, titaniumMat);
  mast.position.set(0, 0.48, -0.22);
  group.add(mast);

  const strobeGeo = new THREE.SphereGeometry(0.068, 12, 10);
  const strobe = new THREE.Mesh(strobeGeo, cyanGlowMat);
  strobe.position.set(0, 0.67, -0.22);
  group.add(strobe);

  // Generous invisible raycast hit hull
  const hitGeo = new THREE.BoxGeometry(1.5, 1.35, 3.4);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.userData.assetId = "auv";
  group.add(hitMesh);

  return { group, propeller, hitMesh };
}

/** Sculpted Hydrographic Surface Research Vessel (R/V Falkor-class) at ocean surface */
function buildHydrographicVessel(
  hullMat: THREE.MeshStandardMaterial,
  superstructureMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  bridgeGlassMat: THREE.MeshStandardMaterial
): { group: THREE.Group; hitMesh: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = "rv-hydrographic-vessel";

  // Planform hull silhouette extruded vertically with normalized UVs
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.15, -0.46);
  hullShape.lineTo(1.2, -0.48);
  hullShape.quadraticCurveTo(2.05, -0.35, 2.52, 0.0);
  hullShape.quadraticCurveTo(2.05, 0.35, 1.2, 0.48);
  hullShape.lineTo(-2.15, 0.46);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  hullGeo.rotateX(-Math.PI / 2);
  normalizePlanarUvs(hullGeo, 0.32, "xz");
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.position.y = -0.14;
  group.add(hullMesh);

  // Terracotta antifouling lower keel stripe
  const keelGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.14,
    bevelEnabled: false,
  });
  keelGeo.rotateX(-Math.PI / 2);
  keelGeo.scale(0.95, 1, 0.92);
  normalizePlanarUvs(keelGeo, 0.32, "xz");
  const keelMesh = new THREE.Mesh(keelGeo, accentMat);
  keelMesh.position.y = -0.28;
  group.add(keelMesh);

  // Terraced research bridge superstructure
  const deck1Geo = new THREE.BoxGeometry(2.1, 0.38, 0.82);
  const deck1 = new THREE.Mesh(deck1Geo, superstructureMat);
  deck1.position.set(0.35, 0.56, 0);
  group.add(deck1);

  const bridgeGeo = new THREE.BoxGeometry(1.18, 0.34, 0.94);
  const bridge = new THREE.Mesh(bridgeGeo, bridgeGlassMat);
  bridge.position.set(0.68, 0.9, 0);
  group.add(bridge);

  const roofGeo = new THREE.BoxGeometry(1.24, 0.08, 0.98);
  const roof = new THREE.Mesh(roofGeo, superstructureMat);
  roof.position.set(0.68, 1.1, 0);
  group.add(roof);

  // Radar mast & stern A-frame launch gantry
  const mastGeo = new THREE.CylinderGeometry(0.032, 0.062, 0.85, 8);
  const mast = new THREE.Mesh(mastGeo, superstructureMat);
  mast.position.set(0.45, 1.52, 0);
  group.add(mast);

  const radomeGeo = new THREE.SphereGeometry(0.14, 12, 10);
  const radome = new THREE.Mesh(radomeGeo, superstructureMat);
  radome.position.set(0.12, 1.24, 0);
  group.add(radome);

  // Stern A-Frame gantry legs
  const legGeo = new THREE.CylinderGeometry(0.032, 0.04, 0.96, 8);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, accentMat);
    leg.position.set(-1.95, 0.72, s * 0.34);
    leg.rotation.z = 0.24;
    leg.rotation.x = -s * 0.14;
    group.add(leg);
  }
  const crossGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.62, 8);
  crossGeo.rotateX(Math.PI / 2);
  const cross = new THREE.Mesh(crossGeo, accentMat);
  cross.position.set(-2.07, 1.16, 0);
  group.add(cross);

  // Suspended CTD Acoustic Transceiver Rosette wire descending into upper thermocline
  const wireGeo = new THREE.CylinderGeometry(0.012, 0.012, 2.35, 6);
  const wire = new THREE.Mesh(wireGeo, superstructureMat);
  wire.position.set(-1.95, -1.22, 0);
  group.add(wire);

  const ctdGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.26, 12);
  const ctd = new THREE.Mesh(ctdGeo, accentMat);
  ctd.position.set(-1.95, -2.42, 0);
  group.add(ctd);

  const hitGeo = new THREE.BoxGeometry(5.2, 2.2, 1.5);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.y = 0.4;
  hitMesh.userData.assetId = "vessel";
  group.add(hitMesh);

  return { group, hitMesh };
}

/** Sculpted Autonomous UUV Acoustic Glider patrolling the SOFAR waveguide axis */
function buildSofarUuvGlider(
  bodyMat: THREE.MeshStandardMaterial,
  wingMat: THREE.MeshStandardMaterial,
  glowMat: THREE.MeshBasicMaterial
): { group: THREE.Group; hitMesh: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = "uuv-sofar-glider";

  const pts = [
    new THREE.Vector2(0.0, -0.92),
    new THREE.Vector2(0.07, -0.72),
    new THREE.Vector2(0.13, -0.35),
    new THREE.Vector2(0.135, 0.35),
    new THREE.Vector2(0.09, 0.72),
    new THREE.Vector2(0.0, 0.88),
  ];
  const bodyGeo = new THREE.LatheGeometry(pts, 18);
  bodyGeo.rotateX(Math.PI / 2);
  group.add(new THREE.Mesh(bodyGeo, bodyMat));

  // Swept hydrodynamic wings (ExtrudeGeometry w/ normalized UVs)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.22);
  wingShape.lineTo(1.12, -0.28);
  wingShape.lineTo(1.06, -0.48);
  wingShape.lineTo(0, -0.16);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  wingGeo.rotateX(-Math.PI / 2);
  normalizePlanarUvs(wingGeo, 0.9, "xz");
  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  group.add(rightWing);
  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.scale.x = -1;
  group.add(leftWing);

  // Dorsal tail stabilizer & acoustic hydrophone tip
  const tailGeo = new THREE.BoxGeometry(0.028, 0.36, 0.26);
  const tail = new THREE.Mesh(tailGeo, wingMat);
  tail.position.set(0, 0.2, -0.72);
  group.add(tail);

  const tipGeo = new THREE.SphereGeometry(0.052, 10, 8);
  const tip = new THREE.Mesh(tipGeo, glowMat);
  tip.position.set(0, 0, 0.9);
  group.add(tip);

  const hitGeo = new THREE.BoxGeometry(2.4, 0.8, 2.0);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.userData.assetId = "glider";
  group.add(hitMesh);

  return { group, hitMesh };
}

/** Sculpted Hydrothermal Black-Smoker Sulfide Chimneys + HydrothermalPlumeGLSL */
function buildHydrothermalVents(
  chimneyMat: THREE.MeshStandardMaterial,
  orificeMat: THREE.MeshBasicMaterial,
  sitePreset: SitePreset
): {
  group: THREE.Group;
  plumeMaterials: THREE.ShaderMaterial[];
  ventWorldPositions: THREE.Vector3[];
  hitMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = "hydrothermal-black-smokers";
  const plumeMaterials: THREE.ShaderMaterial[] = [];
  const ventWorldPositions: THREE.Vector3[] = [];
  const { vents } = SITE_VENT_COORDS[sitePreset];

  const scales = [1.0, 0.78, 0.68];
  const heights = [2.45, 1.85, 1.55];

  vents.forEach(([vxM, vyM], idx) => {
    const wx = vxM * METERS_TO_SCENE;
    const wz = vyM * METERS_TO_SCENE;
    const wy = evaluatedGeologyY(vxM, vyM, sitePreset);
    ventWorldPositions.push(new THREE.Vector3(wx, wy, wz));

    const s = scales[idx];
    const h = heights[idx];
    const spireGroup = new THREE.Group();
    spireGroup.position.set(wx, wy - 0.35, wz);

    // Multi-tiered fluted volcanic mineral chimney (LatheGeometry)
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(0.82 * s, 0.0),
      new THREE.Vector2(0.68 * s, h * 0.22),
      new THREE.Vector2(0.76 * s, h * 0.30), // mineral flange shelf
      new THREE.Vector2(0.48 * s, h * 0.45),
      new THREE.Vector2(0.55 * s, h * 0.56), // upper sulfide lip
      new THREE.Vector2(0.32 * s, h * 0.74),
      new THREE.Vector2(0.24 * s, h * 0.92),
      new THREE.Vector2(0.18 * s, h * 1.0),
    ];
    const spireGeo = new THREE.LatheGeometry(profile, 18);
    const spireMesh = new THREE.Mesh(spireGeo, chimneyMat);
    spireMesh.castShadow = true;
    spireMesh.receiveShadow = true;
    spireGroup.add(spireMesh);

    // Incandescent 380C hydrothermal throat ring
    const throatGeo = new THREE.CylinderGeometry(0.16 * s, 0.12 * s, 0.18, 14);
    const throatMesh = new THREE.Mesh(throatGeo, orificeMat);
    throatMesh.position.y = h * 0.98;
    spireGroup.add(throatMesh);

    // Buoyant turbulent mineral black-smoker plume (HydrothermalPlumeGLSL)
    const plumeH = 4.6 * s;
    const plumeGeo = new THREE.CylinderGeometry(1.18 * s, 0.18 * s, plumeH, 16, 14, true);
    plumeGeo.translate(0, plumeH * 0.5, 0);
    const plumeMat = createHydrothermalPlumeMaterial(idx * 2.15);
    const plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
    plumeMesh.position.y = h * 0.94;
    spireGroup.add(plumeMesh);
    plumeMaterials.push(plumeMat);

    group.add(spireGroup);
  });

  const mainV = ventWorldPositions[0];
  const hitGeo = new THREE.CylinderGeometry(1.4, 1.8, 3.6, 12);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.set(mainV.x, mainV.y + 1.4, mainV.z);
  hitMesh.userData.assetId = "vent";
  group.add(hitMesh);

  return { group, plumeMaterials, ventWorldPositions, hitMesh };
}

/** Sculpted Deployed Acoustic Target Beacon / Subsea Wreck Transponder */
function buildTargetBeaconAssembly(
  titaniumMat: THREE.MeshStandardMaterial,
  beaconGlowMat: THREE.MeshBasicMaterial
): {
  group: THREE.Group;
  transponderSphere: THREE.Mesh;
  stemLine: THREE.Mesh;
  hitMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = "deployed-acoustic-beacon";

  // 3 titanium mooring tripod struts
  const strutGeo = new THREE.CylinderGeometry(0.028, 0.036, 0.92, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const strut = new THREE.Mesh(strutGeo, titaniumMat);
    strut.position.set(Math.cos(a) * 0.24, 0.36, Math.sin(a) * 0.24);
    strut.rotation.z = Math.cos(a) * 0.42;
    strut.rotation.x = -Math.sin(a) * 0.42;
    group.add(strut);
  }

  const collarGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.16, 16);
  const collar = new THREE.Mesh(collarGeo, titaniumMat);
  collar.position.y = 0.72;
  group.add(collar);

  const sphereGeo = new THREE.SphereGeometry(0.19, 16, 14);
  const transponderSphere = new THREE.Mesh(sphereGeo, beaconGlowMat);
  transponderSphere.position.y = 1.04;
  group.add(transponderSphere);

  // Vertical acoustic depth probe column connecting seabed to target pelagic depth
  const stemGeo = new THREE.CylinderGeometry(0.018, 0.018, 1.0, 8);
  stemGeo.translate(0, 0.5, 0);
  const stemMat = new THREE.MeshBasicMaterial({
    color: 0x2dd4bf,
    transparent: true,
    opacity: 0.65,
  });
  const stemLine = new THREE.Mesh(stemGeo, stemMat);
  group.add(stemLine);

  const hitGeo = new THREE.CylinderGeometry(0.7, 0.7, 1.8, 10);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.y = 0.9;
  hitMesh.userData.assetId = "beacon";
  group.add(hitMesh);

  return { group, transponderSphere, stemLine, hitMesh };
}

/** Instanced basaltic ridge boulders + hydrothermal mineral clusters (2 draw calls total!) */
function buildInstancedAbyssalGeology(
  basaltMat: THREE.MeshStandardMaterial,
  sulfideMat: THREE.MeshStandardMaterial,
  sitePreset: SitePreset
): { boulders: THREE.InstancedMesh; mineralClusters: THREE.InstancedMesh } {
  const { vents, seed } = SITE_VENT_COORDS[sitePreset];
  const dummy = new THREE.Object3D();

  // 92 fractured angular basalt boulders seated cleanly into trench walls & seamount slopes
  const boulderCount = 92;
  const boulderGeo = new THREE.IcosahedronGeometry(0.42, 0); // low-poly faceted basalt rock (20 tris)
  const boulders = new THREE.InstancedMesh(boulderGeo, basaltMat, boulderCount);
  boulders.receiveShadow = true;
  boulders.castShadow = false;

  for (let i = 0; i < boulderCount; i++) {
    const rx = (hash2(i * 3, 17, seed) - 0.5) * (WORLD_EXTENT_M - 80);
    const ry = (hash2(i * 5, 43, seed + 13) - 0.5) * (WORLD_EXTENT_M - 80);
    const sy = evaluatedGeologyY(rx, ry, sitePreset);
    const sx = rx * METERS_TO_SCENE;
    const sz = ry * METERS_TO_SCENE;
    const sc = 0.45 + hash2(i, 91, seed + 7) * 1.15;
    dummy.position.set(sx, sy - sc * 0.14, sz);
    dummy.rotation.set(
      hash2(i, 3, seed) * Math.PI,
      hash2(i, 7, seed) * Math.PI * 2,
      hash2(i, 11, seed) * Math.PI
    );
    dummy.scale.set(sc * 1.35, sc * 0.62, sc * 1.15);
    dummy.updateMatrix();
    boulders.setMatrixAt(i, dummy.matrix);
  }
  boulders.instanceMatrix.needsUpdate = true;

  // 85 low hydrothermal sulfide mineral mounds & pillow-lava chimney vents (zero black needles!)
  const clusterCount = 85;
  const spireGeo = new THREE.IcosahedronGeometry(0.18, 0);
  spireGeo.translate(0, 0.06, 0);
  const mineralClusters = new THREE.InstancedMesh(spireGeo, sulfideMat, clusterCount);
  for (let i = 0; i < clusterCount; i++) {
    const [vx, vy] = vents[i % vents.length];
    const ang = hash2(i, 23, seed + 51) * Math.PI * 2;
    const rad = 20 + hash2(i, 37, seed + 73) * 105;
    const rx = vx + Math.cos(ang) * rad;
    const ry = vy + Math.sin(ang) * rad;
    const sy = evaluatedGeologyY(rx, ry, sitePreset);
    const sc = 0.65 + hash2(i, 61, seed + 99) * 1.15;
    dummy.position.set(rx * METERS_TO_SCENE, sy - 0.06, ry * METERS_TO_SCENE);
    dummy.rotation.set(
      (hash2(i, 12, seed) - 0.5) * 0.45,
      hash2(i, 19, seed) * Math.PI * 2,
      (hash2(i, 29, seed) - 0.5) * 0.45
    );
    dummy.scale.set(sc * 1.25, sc * (0.45 + hash2(i, 77, seed) * 0.55), sc * 1.15);
    dummy.updateMatrix();
    mineralClusters.setMatrixAt(i, dummy.matrix);
  }
  mineralClusters.instanceMatrix.needsUpdate = true;

  return { boulders, mineralClusters };
}

/** Instanced pelagic marine snow particulates (1 draw call, zero-alloc drift in rAF) */
interface MarineSnowField {
  readonly mesh: THREE.InstancedMesh;
  readonly basePositions: Float32Array;
  readonly phases: Float32Array;
  readonly count: number;
}

function buildMarineSnowField(count = 220): MarineSnowField {
  const geo = new THREE.OctahedronGeometry(0.042, 0);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xa5e8ff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const basePositions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const x = (hash2(i, 1, 701) - 0.5) * (SCENE_SPAN - 1.5);
    const y = -1.2 + hash2(i, 2, 701) * 9.2;
    const z = (hash2(i, 3, 701) - 0.5) * (SCENE_SPAN - 1.5);
    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = y;
    basePositions[i * 3 + 2] = z;
    phases[i] = hash2(i, 4, 701) * Math.PI * 2;
    const sc = 0.6 + hash2(i, 5, 701) * 1.1;
    dummy.position.set(x, y, z);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return { mesh, basePositions, phases, count };
}

const MAX_SOFAR_SEGMENTS = 1800;
const SOFAR_PULSE_COUNT = 24;
const SWATH_SAMPLES = 44;
const SWATH_FILAMENT_BEAMS = 25;

export class AbyssalOceanSceneController {
  private readonly container: HTMLElement;
  private readonly callbacks: AbyssalSceneCallbacks;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly runtime: StudioStageRuntime;
  private readonly controls: OrbitControls;
  private readonly pmrem: ObsidianLabPMREM;
  private readonly callouts = new HoverCalloutManager();

  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly fog: THREE.FogExp2;

  private readonly basaltPbrMat: THREE.MeshStandardMaterial;
  private readonly sulfidePbrMat: THREE.MeshStandardMaterial;
  private readonly titaniumPbrMat: THREE.MeshStandardMaterial;
  private readonly compositeAmberMat: THREE.MeshStandardMaterial;
  private readonly obsidianPbrMat: THREE.MeshStandardMaterial;
  private readonly bronzePbrMat: THREE.MeshStandardMaterial;
  private readonly cyanGlowMat: THREE.MeshBasicMaterial;
  private readonly orificeGlowMat: THREE.MeshBasicMaterial;
  private readonly beaconGlowMat: THREE.MeshBasicMaterial;

  private bathymetryDataTex: THREE.DataTexture;
  private bathymetryMat: THREE.ShaderMaterial;
  private terrainMesh: THREE.Mesh;
  private cutawayMesh: THREE.Mesh;
  private geologyGroup: THREE.Group;
  private ventGroup: THREE.Group;
  private plumeMaterials: THREE.ShaderMaterial[] = [];
  private ventWorldPositions: THREE.Vector3[] = [];
  private ventHitMesh: THREE.Mesh | null = null;

  private readonly pelagicSurfaceMat: THREE.ShaderMaterial;
  private readonly pelagicSurfaceMesh: THREE.Mesh;
  private readonly vesselGroup: THREE.Group;
  private readonly vesselHitMesh: THREE.Mesh;
  private readonly gliderGroup: THREE.Group;
  private readonly gliderHitMesh: THREE.Mesh;
  private readonly auvGroup: THREE.Group;
  private readonly auvPropeller: THREE.Group;
  private readonly auvHitMesh: THREE.Mesh;

  private readonly beaconGroup: THREE.Group;
  private readonly beaconSphere: THREE.Mesh;
  private readonly beaconStem: THREE.Mesh;
  private readonly beaconHitMesh: THREE.Mesh;

  private readonly swathFanGeo: THREE.BufferGeometry;
  private readonly swathFanMat: THREE.ShaderMaterial;
  private readonly swathFanMesh: THREE.Mesh;
  private readonly swathScanLineGeo: THREE.BufferGeometry;
  private readonly swathScanLine: THREE.Line;
  private readonly swathFilamentsGeo: THREE.BufferGeometry;
  private readonly swathFilaments: THREE.LineSegments;
  private readonly trackLineGeo: THREE.BufferGeometry;
  private readonly trackLine: THREE.Line;

  // Refracted RK4 SOFAR acoustic rays as a single LineSegments draw call + instanced pulses
  private readonly sofarGroup: THREE.Group;
  private readonly sofarLineGeo: THREE.BufferGeometry;
  private readonly sofarLines: THREE.LineSegments;
  private readonly sofarPulses: THREE.InstancedMesh;
  private readonly shadowVolumeMesh: THREE.LineSegments;
  private sofarRayPaths: Float32Array[] = [];
  private sofarRayCounts: number[] = [];

  private readonly marineSnow: MarineSnowField;
  private readonly activityDirector: AbyssalActivityDirector;
  private readonly tourDirector: AbyssalGuidedTourDirector;
  private readonly audioFoley: SonarAudioFoleyEngine;
  private readonly livingWorld: LivingAbyssalWorld;
  private readonly seafloorSegments: number;
  private lastAuvGroundY = 0;
  private lastSwathHalfWidthScene = 4.2;
  private landerGroundY = 0;
  private readonly pelagicClickPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  // Pre-allocated zero-GC scratch arrays & camera lerp vectors
  private readonly swathHitX = new Float32Array(SWATH_SAMPLES + 1);
  private readonly swathHitY = new Float32Array(SWATH_SAMPLES + 1);
  private readonly targetCamPos = new THREE.Vector3(17.4, 9.2, 18.6);
  private readonly targetCamLook = new THREE.Vector3(0.4, 1.3, 0.2);
  private readonly chasePos = new THREE.Vector3();
  private readonly chaseLook = new THREE.Vector3();
  private readonly tourVentFallback = new THREE.Vector3(4.4, 1.5, -0.75);
  private readonly tourAnchors = {
    lander: new THREE.Vector3(BENTHIC_LANDER_WORLD_X, 0.5, BENTHIC_LANDER_WORLD_Z),
    auv: new THREE.Vector3(0, 3.2, 0),
    manta: new THREE.Vector3(-3.2, 4.6, 5.8),
    vent: new THREE.Vector3(4.4, 1.5, -0.75),
  };
  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchVecA = new THREE.Vector3();
  private readonly scratchVecB = new THREE.Vector3();
  private readonly scratchPointer = new THREE.Vector2();

  private state: AbyssalSceneSyncState;
  private activeSitePreset: SitePreset;
  private lastRaySig = "";
  private lastTrackSig = "";
  private lastCamPreset: CameraPreset;
  private lastResetSignal: number;
  private lastAudioEnabled = false;
  private lerpCamera = false;
  private hoveredAssetId: string | null = null;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private internalMissionProgress = 0.28;
  private lastHudUpdateMs = 0;
  private lastProgressReportMs = 0;
  private lastCalloutPushMs = 0;
  private hadActiveCallouts = false;
  private lastFpsLabel = "";
  private prefersReducedMotion = false;
  private readonly reducedMotionQuery: MediaQueryList | null;
  private isDisposed = false;

  public constructor(
    container: HTMLElement,
    initialState: AbyssalSceneSyncState,
    callbacks: AbyssalSceneCallbacks = {}
  ) {
    this.container = container;
    this.state = initialState;
    this.callbacks = callbacks;
    this.activeSitePreset = initialState.sitePreset;
    this.lastCamPreset = initialState.cameraPreset;
    this.lastResetSignal = initialState.cameraResetSignal;
    this.internalMissionProgress = initialState.missionProgress;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#04101d");
    this.fog = new THREE.FogExp2("#04101d", 0.0155);
    this.scene.fog = this.fog;

    const initW = Math.max(320, container.clientWidth || 1080);
    const initH = Math.max(320, container.clientHeight || 640);
    this.camera = new THREE.PerspectiveCamera(44, initW / initH, 0.1, 220);
    // Single mount camera.position.set() & controls.target.set() (Wave 9 smooth lerp invariant)
    this.camera.position.set(17.4, 9.2, 18.6);

    this.runtime = new StudioStageRuntime({
      container,
      scene: this.scene,
      camera: this.camera,
      hasRaycast: true,
      swiftshaderMaxDpr: 1.0,
      swiftshaderMinFrameIntervalMs: 220,
      enablePostBloomOnHighGpu: true,
      bloomOptions: { strength: 0.26, radius: 0.42, threshold: 1.08, resolutionScale: 0.5 },
    });

    this.controls = new OrbitControls(this.camera, this.runtime.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 48.0;
    this.controls.maxPolarAngle = Math.PI * 0.52;
    this.controls.target.set(0.4, 1.3, 0.2);
    this.controls.addEventListener("start", this.handleControlsStart);

    // Cached ObsidianLabPMREM IBL (zero rebuilds on scrub)
    this.pmrem = new ObsidianLabPMREM(this.runtime.renderer);
    this.pmrem.applyToScene(this.scene, 0.95);

    // Tier-calibrated lighting rig (NO extra PointLights on SwiftShader!)
    this.hemiLight = new THREE.HemisphereLight(0x4ad4ff, 0x051526, 0.95);
    this.scene.add(this.hemiLight);

    const shadowRes = this.runtime.tierProfile.shadowMapSize;
    this.keyLight = new THREE.DirectionalLight(0xbbeeff, 1.85);
    this.keyLight.position.set(12, 24, 10);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 58;
    const sc = 16;
    this.keyLight.shadow.camera.left = -sc;
    this.keyLight.shadow.camera.right = sc;
    this.keyLight.shadow.camera.top = sc;
    this.keyLight.shadow.camera.bottom = -sc;
    this.keyLight.shadow.bias = -0.0008;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x14b8a6, 0.72);
    this.rimLight.position.set(-15, 9, -12);
    this.scene.add(this.rimLight);

    // Procedural PBR Texture Foundry stacks (all normalStrength <= 0.60, normalScale <= 0.24)
    const reg = this.runtime.registry;
    const titaniumPbr = createBrushedMetalPbr({
      size: 256,
      preset: "brushed-titanium",
      normalStrength: 0.52,
      registry: reg,
    });
    const obsidianPbr = createBrushedMetalPbr({
      size: 256,
      preset: "anodized-obsidian",
      normalStrength: 0.48,
      registry: reg,
    });
    const bronzePbr = createBrushedMetalPbr({
      size: 256,
      preset: "champagne-gold",
      normalStrength: 0.54,
      registry: reg,
    });
    const basaltPbr = createArchitecturalConcretePbr({
      size: 256,
      normalStrength: 0.58,
      repeatX: 2,
      repeatY: 2,
      registry: reg,
    });

    this.titaniumPbrMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0xcbd8e4,
        map: titaniumPbr.map,
        normalMap: titaniumPbr.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: titaniumPbr.roughnessMap,
        metalnessMap: titaniumPbr.metalnessMap,
        metalness: 0.86,
        roughness: 0.30,
      })
    );

    this.compositeAmberMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0xf4a825,
        normalMap: titaniumPbr.normalMap,
        normalScale: new THREE.Vector2(0.14, 0.14),
        roughnessMap: titaniumPbr.roughnessMap,
        metalness: 0.42,
        roughness: 0.32,
        emissive: 0x3b1f04,
        emissiveIntensity: 0.25,
      })
    );

    this.obsidianPbrMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0x1b2b3b,
        map: obsidianPbr.map,
        normalMap: obsidianPbr.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: obsidianPbr.roughnessMap,
        metalnessMap: obsidianPbr.metalnessMap,
        metalness: 0.72,
        roughness: 0.36,
      })
    );

    this.bronzePbrMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0xe8bc6b,
        map: bronzePbr.map,
        normalMap: bronzePbr.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughnessMap: bronzePbr.roughnessMap,
        metalnessMap: bronzePbr.metalnessMap,
        metalness: 0.90,
        roughness: 0.26,
      })
    );

    this.basaltPbrMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0x2c4054,
        map: basaltPbr.map,
        normalMap: basaltPbr.normalMap,
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughnessMap: basaltPbr.roughnessMap,
        metalness: 0.16,
        roughness: 0.76,
      })
    );

    this.sulfidePbrMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0x785032,
        map: basaltPbr.map,
        normalMap: basaltPbr.normalMap,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughnessMap: basaltPbr.roughnessMap,
        metalness: 0.34,
        roughness: 0.66,
      })
    );

    this.cyanGlowMat = reg.track(new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    this.orificeGlowMat = reg.track(new THREE.MeshBasicMaterial({ color: 0xff8c2a }));
    this.beaconGlowMat = reg.track(new THREE.MeshBasicMaterial({ color: 0x2dd4bf }));

    // 1. Baked 512x512 Bathymetry DataTexture + 112x112 Terrain + Crustal Cutaway Skirt
    this.seafloorSegments =
      this.runtime.renderTier === "balanced-swiftshader" ? 72 : SEAFLOOR_GRID_SEGMENTS;
    this.bathymetryDataTex = bakeSiteBathymetryDataTexture(initialState.sitePreset, 512);
    this.bathymetryMat = createBathymetrySonarMaterial({
      bathymetryMap: this.bathymetryDataTex,
      sceneHalfSpan: SCENE_SPAN * 0.5,
      fogColorHex: "#04101d",
      fogDensity: 0.0155,
    });
    const terrainGeo = buildSeafloorGeometry(initialState.sitePreset, this.seafloorSegments);
    this.terrainMesh = new THREE.Mesh(terrainGeo, this.bathymetryMat);
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.name = "bathymetry-seafloor";
    this.scene.add(this.terrainMesh);

    const cutawayGeo = buildCrustalCutawaySkirtGeometry(initialState.sitePreset);
    this.cutawayMesh = new THREE.Mesh(cutawayGeo, this.basaltPbrMat);
    this.scene.add(this.cutawayMesh);

    // Abyssal oceanic crust plinth frame at cutaway base
    const plinthGeo = new THREE.BoxGeometry(SCENE_SPAN + 0.35, 0.26, SCENE_SPAN + 0.35);
    const plinthMesh = new THREE.Mesh(plinthGeo, this.obsidianPbrMat);
    plinthMesh.position.y = CUTAWAY_FLOOR_Y - 0.13;
    this.scene.add(plinthMesh);

    // 2. Instanced Basalt Boulders & Sulfide Mineral Clusters + Hydrothermal Black-Smoker Chimneys
    this.geologyGroup = new THREE.Group();
    const { boulders, mineralClusters } = buildInstancedAbyssalGeology(
      this.basaltPbrMat,
      this.sulfidePbrMat,
      initialState.sitePreset
    );
    this.geologyGroup.add(boulders, mineralClusters);
    this.scene.add(this.geologyGroup);

    const ventBuild = buildHydrothermalVents(
      this.basaltPbrMat,
      this.orificeGlowMat,
      initialState.sitePreset
    );
    this.ventGroup = ventBuild.group;
    this.plumeMaterials = ventBuild.plumeMaterials;
    this.ventWorldPositions = ventBuild.ventWorldPositions;
    this.ventHitMesh = ventBuild.hitMesh;
    this.scene.add(this.ventGroup);
    this.pushVentUniforms();

    // 3. Underside Pelagic Ocean Ceiling (WaterFresnelGLSL Snell's Window) + Surface R/V Vessel
    const surfSegs = this.runtime.renderTier === "balanced-swiftshader" ? 28 : 48;
    const surfGeo = new THREE.PlaneGeometry(SCENE_SPAN + 4, SCENE_SPAN + 4, surfSegs, surfSegs);
    surfGeo.rotateX(-Math.PI / 2);
    this.pelagicSurfaceMat = createPelagicSurfaceMaterial();
    this.pelagicSurfaceMesh = new THREE.Mesh(surfGeo, this.pelagicSurfaceMat);
    this.pelagicSurfaceMesh.position.y = PELAGIC_TOP_Y;
    this.scene.add(this.pelagicSurfaceMesh);

    const vesselHullMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0x16324f,
        normalMap: obsidianPbr.normalMap,
        normalScale: new THREE.Vector2(0.15, 0.15),
        metalness: 0.45,
        roughness: 0.42,
      })
    );
    const vesselWhiteMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0xe6f0f7,
        metalness: 0.18,
        roughness: 0.42,
      })
    );
    const vesselAccentMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0xe05d3a,
        metalness: 0.35,
        roughness: 0.46,
      })
    );
    const vesselGlassMat = reg.track(
      new THREE.MeshStandardMaterial({
        color: 0x0d2842,
        emissive: 0x1e6088,
        emissiveIntensity: 0.45,
        metalness: 0.82,
        roughness: 0.14,
      })
    );
    const vessel = buildHydrographicVessel(
      vesselHullMat,
      vesselWhiteMat,
      vesselAccentMat,
      vesselGlassMat
    );
    this.vesselGroup = vessel.group;
    this.vesselHitMesh = vessel.hitMesh;
    this.vesselGroup.position.set(-4.2, PELAGIC_TOP_Y + 0.14, -5.6);
    this.vesselGroup.rotation.y = 0.42;
    this.scene.add(this.vesselGroup);

    // 4. Sculpted Autonomous UUV Acoustic Glider patrolling SOFAR Axis
    const glider = buildSofarUuvGlider(
      this.compositeAmberMat,
      this.obsidianPbrMat,
      this.cyanGlowMat
    );
    this.gliderGroup = glider.group;
    this.gliderHitMesh = glider.hitMesh;
    this.gliderGroup.position.set(5.6, pelagicDepthToY(initialState.sofarAxisDepthM), -3.2);
    this.scene.add(this.gliderGroup);

    // 5. Sculpted Hydrodynamic AUV (HUGIN-6000 class)
    const auv = buildSculptedAuvAssembly(
      this.titaniumPbrMat,
      this.compositeAmberMat,
      this.obsidianPbrMat,
      this.bronzePbrMat,
      this.cyanGlowMat
    );
    this.auvGroup = auv.group;
    this.auvPropeller = auv.propeller;
    this.auvHitMesh = auv.hitMesh;
    this.scene.add(this.auvGroup);

    // 6. Deployed Acoustic Target Beacon
    const beaconBuild = buildTargetBeaconAssembly(this.titaniumPbrMat, this.beaconGlowMat);
    this.beaconGroup = beaconBuild.group;
    this.beaconSphere = beaconBuild.transponderSphere;
    this.beaconStem = beaconBuild.stemLine;
    this.beaconHitMesh = beaconBuild.hitMesh;
    this.scene.add(this.beaconGroup);

    // 7. Dynamic Volumetric MBES Swath Fan + 25-Beam LineSegments + Seabed Contour Scan Line
    const fanPositions = new Float32Array(SWATH_SAMPLES * 3 * 3);
    const fanUvs = new Float32Array(SWATH_SAMPLES * 3 * 2);
    for (let i = 0; i < SWATH_SAMPLES; i++) {
      const u0 = i / SWATH_SAMPLES;
      const u1 = (i + 1) / SWATH_SAMPLES;
      const b = i * 6;
      fanUvs[b] = (u0 + u1) * 0.5;
      fanUvs[b + 1] = 0.0;
      fanUvs[b + 2] = u0;
      fanUvs[b + 3] = 1.0;
      fanUvs[b + 4] = u1;
      fanUvs[b + 5] = 1.0;
    }
    this.swathFanGeo = new THREE.BufferGeometry();
    this.swathFanGeo.setAttribute("position", new THREE.BufferAttribute(fanPositions, 3));
    this.swathFanGeo.setAttribute("uv", new THREE.BufferAttribute(fanUvs, 2));
    this.swathFanMat = createSonarSwathFanMaterial();
    this.swathFanMesh = new THREE.Mesh(this.swathFanGeo, this.swathFanMat);
    this.scene.add(this.swathFanMesh);

    const scanLinePos = new Float32Array((SWATH_SAMPLES + 1) * 3);
    this.swathScanLineGeo = new THREE.BufferGeometry();
    this.swathScanLineGeo.setAttribute("position", new THREE.BufferAttribute(scanLinePos, 3));
    const scanLineMat = reg.track(new THREE.LineBasicMaterial({ color: 0xa5f3fc }));
    this.swathScanLine = new THREE.Line(this.swathScanLineGeo, scanLineMat);
    this.scene.add(this.swathScanLine);

    const filPos = new Float32Array(SWATH_FILAMENT_BEAMS * 2 * 3);
    this.swathFilamentsGeo = new THREE.BufferGeometry();
    this.swathFilamentsGeo.setAttribute("position", new THREE.BufferAttribute(filPos, 3));
    const filMat = reg.track(
      new THREE.LineBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.65,
      })
    );
    this.swathFilaments = new THREE.LineSegments(this.swathFilamentsGeo, filMat);
    this.scene.add(this.swathFilaments);

    // AUV Survey Corridor Track Line
    const trackPos = new Float32Array(45 * 3);
    this.trackLineGeo = new THREE.BufferGeometry();
    this.trackLineGeo.setAttribute("position", new THREE.BufferAttribute(trackPos, 3));
    const trackMat = reg.track(
      new THREE.LineDashedMaterial({
        color: 0xf59e0b,
        dashSize: 0.45,
        gapSize: 0.28,
        transparent: true,
        opacity: 0.62,
      })
    );
    this.trackLine = new THREE.Line(this.trackLineGeo, trackMat);
    this.scene.add(this.trackLine);

    // 8. Refracted Pelagic RK4 SOFAR Acoustic Rays (Single LineSegments + Instanced Pulses + Shadow Prism)
    this.sofarGroup = new THREE.Group();
    const rayPos = new Float32Array(MAX_SOFAR_SEGMENTS * 2 * 3);
    const rayCol = new Float32Array(MAX_SOFAR_SEGMENTS * 2 * 3);
    this.sofarLineGeo = new THREE.BufferGeometry();
    this.sofarLineGeo.setAttribute("position", new THREE.BufferAttribute(rayPos, 3));
    this.sofarLineGeo.setAttribute("color", new THREE.BufferAttribute(rayCol, 3));
    const rayLineMat = reg.track(
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.86,
      })
    );
    this.sofarLines = new THREE.LineSegments(this.sofarLineGeo, rayLineMat);
    this.sofarGroup.add(this.sofarLines);

    const pulseGeo = new THREE.SphereGeometry(0.055, 8, 6);
    const pulseMat = reg.track(new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
    this.sofarPulses = new THREE.InstancedMesh(pulseGeo, pulseMat, SOFAR_PULSE_COUNT);
    this.sofarGroup.add(this.sofarPulses);

    // Lightweight acoustic Shadow Zone wireframe bounding indicator (zero fill-rate overdraw!)
    const shadowBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const shadowEdgesGeo = new THREE.EdgesGeometry(shadowBoxGeo);
    shadowBoxGeo.dispose();
    const shadowWireMat = reg.track(
      new THREE.LineBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.58,
      })
    );
    this.shadowVolumeMesh = new THREE.LineSegments(shadowEdgesGeo, shadowWireMat);
    this.shadowVolumeMesh.visible = false;
    this.sofarGroup.add(this.shadowVolumeMesh);

    this.scene.add(this.sofarGroup);

    // 9. Pelagic Marine Snow Particulate Field (1 InstancedMesh draw call)
    const snowCount = this.runtime.renderTier === "balanced-swiftshader" ? 120 : 220;
    this.marineSnow = buildMarineSnowField(snowCount);
    this.scene.add(this.marineSnow.mesh);

    // 10. Wave 18 Living World Interactive Actors & Activity Choreography Director
    this.activityDirector = new AbyssalActivityDirector({
      initialPhase: initialState.activityPhase,
      autoCycle: initialState.autoCycleActivity,
      onPhaseChange: (phase) => this.callbacks.onActivityPhaseChange?.(phase),
    });

    // 11. Wave 19E 4-Stop Guided Cinematic Camera Tour & Opt-In Web Audio Foley (Muted by Default)
    this.tourDirector = new AbyssalGuidedTourDirector({
      onStopChange: (stopId, stopIndex, linkedPhase) => {
        this.callbacks.onTourStopChange?.(stopId, stopIndex);
        if (this.activityDirector.getPhase() !== linkedPhase) {
          this.activityDirector.setPhase(linkedPhase, true);
        }
        this.audioFoley.triggerSonarPing("phase");
      },
    });
    this.audioFoley = new SonarAudioFoleyEngine();

    this.livingWorld = new LivingAbyssalWorld({
      titaniumMat: this.titaniumPbrMat,
      compositeAmberMat: this.compositeAmberMat,
      obsidianMat: this.obsidianPbrMat,
      bronzeMat: this.bronzePbrMat,
      cyanGlowMat: this.cyanGlowMat,
    });
    this.scene.add(this.livingWorld.root);

    // Reduced-motion media preference
    this.reducedMotionQuery =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    this.prefersReducedMotion = this.reducedMotionQuery?.matches ?? false;
    this.reducedMotionQuery?.addEventListener?.("change", this.handleReducedMotion);

    // Pointer picking listeners
    const dom = this.runtime.renderer.domElement;
    dom.addEventListener("pointerdown", this.handlePointerDown);
    dom.addEventListener("pointerup", this.handlePointerUp);
    dom.addEventListener("pointermove", this.handlePointerMove);

    // Initial full state synchronization & first render
    this.landerGroundY = this.sampleGroundY(BENTHIC_LANDER_WORLD_X, BENTHIC_LANDER_WORLD_Z);
    this.syncStateToScene(initialState);
    this.updateAuvAndSwath(0, 0);
    this.livingWorld.update(
      0,
      0,
      this.activityDirector.kinematics,
      this.auvGroup.position,
      this.auvGroup.rotation.y,
      this.lastAuvGroundY,
      this.beaconGroup.position,
      this.landerGroundY,
      this.lastSwathHalfWidthScene,
      this.state.overlays.swathPaint,
      this.sampleGroundY
    );
    this.runtime.renderSingleFrame(0.016);
    this.runtime.start(this.onFrame);
  }

  private readonly sampleGroundY = (worldX: number, worldZ: number): number =>
    evaluatedGeologyY(worldX / METERS_TO_SCENE, worldZ / METERS_TO_SCENE, this.state.sitePreset);

  private readonly handleControlsStart = (): void => {
    this.lerpCamera = false;
    if (this.tourDirector.isActive()) {
      this.tourDirector.stop();
      this.callbacks.onTourActiveChange?.(false);
    }
  };

  private readonly handleReducedMotion = (ev: MediaQueryListEvent): void => {
    this.prefersReducedMotion = ev.matches;
  };

  private pushVentUniforms(): void {
    const u = this.bathymetryMat.uniforms;
    if (this.ventWorldPositions[0]) (u.uVentPos0.value as THREE.Vector3).copy(this.ventWorldPositions[0]);
    if (this.ventWorldPositions[1]) (u.uVentPos1.value as THREE.Vector3).copy(this.ventWorldPositions[1]);
    if (this.ventWorldPositions[2]) (u.uVentPos2.value as THREE.Vector3).copy(this.ventWorldPositions[2]);
  }

  private rebuildSiteTerrain(sitePreset: SitePreset): void {
    this.activeSitePreset = sitePreset;

    const oldTex = this.bathymetryDataTex;
    this.bathymetryDataTex = bakeSiteBathymetryDataTexture(sitePreset, 512);
    this.bathymetryMat.uniforms.uBathymetryMap.value = this.bathymetryDataTex;
    oldTex.dispose();

    const oldTerrainGeo = this.terrainMesh.geometry;
    this.terrainMesh.geometry = buildSeafloorGeometry(sitePreset, this.seafloorSegments);
    oldTerrainGeo.dispose();

    const oldCutawayGeo = this.cutawayMesh.geometry;
    this.cutawayMesh.geometry = buildCrustalCutawaySkirtGeometry(sitePreset);
    oldCutawayGeo.dispose();

    // Dispose and rebuild instanced geology for new bathymetry
    for (const child of [...this.geologyGroup.children]) {
      this.geologyGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }
    const { boulders, mineralClusters } = buildInstancedAbyssalGeology(
      this.basaltPbrMat,
      this.sulfidePbrMat,
      sitePreset
    );
    this.geologyGroup.add(boulders, mineralClusters);

    // Dispose and rebuild hydrothermal chimneys & plumes
    this.scene.remove(this.ventGroup);
    this.ventGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (obj.material instanceof THREE.ShaderMaterial) {
          obj.material.dispose();
        }
      }
    });
    const ventBuild = buildHydrothermalVents(
      this.basaltPbrMat,
      this.orificeGlowMat,
      sitePreset
    );
    this.ventGroup = ventBuild.group;
    this.plumeMaterials = ventBuild.plumeMaterials;
    this.ventWorldPositions = ventBuild.ventWorldPositions;
    this.ventHitMesh = ventBuild.hitMesh;
    this.scene.add(this.ventGroup);
    this.pushVentUniforms();
    this.landerGroundY = evaluatedGeologyY(
      BENTHIC_LANDER_WORLD_X / METERS_TO_SCENE,
      BENTHIC_LANDER_WORLD_Z / METERS_TO_SCENE,
      sitePreset
    );
    this.lastTrackSig = "";
    this.runtime.invalidateShadows();
  }

  private rebuildSofarRayBuffers(rt: RayTraceResponse): void {
    const posArr = (this.sofarLineGeo.getAttribute("position") as THREE.BufferAttribute)
      .array as Float32Array;
    const colArr = (this.sofarLineGeo.getAttribute("color") as THREE.BufferAttribute)
      .array as Float32Array;

    const maxRangeKm = Math.max(
      10,
      rt.rays[0]?.points[rt.rays[0].points.length - 1]?.rangeKm ?? 40
    );

    let segIdx = 0;
    this.sofarRayPaths = [];
    this.sofarRayCounts = [];

    const colorSoFar = this.runtime.scratch.colorA;
    const rays = rt.rays;
    const nRays = rays.length;

    for (let rIdx = 0; rIdx < nRays; rIdx++) {
      const ray = rays[rIdx];
      const zSpread = nRays > 1 ? -7.8 + (rIdx / (nRays - 1)) * 15.6 : 0;
      const isCenter = Math.abs(ray.launchAngleDeg) < 1.5;

      if (ray.rayClass === "SOFAR_DUCTED") {
        colorSoFar.setHex(isCenter ? 0xfbbf24 : 0x22d3ee);
      } else if (ray.rayClass === "SURFACE_DUCT") {
        colorSoFar.setHex(0x14b8a6);
      } else if (ray.rayClass === "CONVERGENCE_ZONE") {
        colorSoFar.setHex(0xf59e0b);
      } else {
        colorSoFar.setHex(0xf43f5e);
      }

      const pts = ray.points;
      const pathBuf = new Float32Array(pts.length * 3);
      for (let i = 0; i < pts.length; i++) {
        const sx = -SCENE_SPAN * 0.46 + (pts[i].rangeKm / maxRangeKm) * SCENE_SPAN * 0.92;
        const sy = pelagicDepthToY(pts[i].depthM, 4000);
        pathBuf[i * 3] = sx;
        pathBuf[i * 3 + 1] = sy;
        pathBuf[i * 3 + 2] = zSpread;
      }
      this.sofarRayPaths.push(pathBuf);
      this.sofarRayCounts.push(pts.length);

      for (let i = 0; i < pts.length - 1 && segIdx < MAX_SOFAR_SEGMENTS; i++) {
        const b = segIdx * 6;
        posArr[b] = pathBuf[i * 3];
        posArr[b + 1] = pathBuf[i * 3 + 1];
        posArr[b + 2] = pathBuf[i * 3 + 2];
        posArr[b + 3] = pathBuf[(i + 1) * 3];
        posArr[b + 4] = pathBuf[(i + 1) * 3 + 1];
        posArr[b + 5] = pathBuf[(i + 1) * 3 + 2];

        colArr[b] = colorSoFar.r;
        colArr[b + 1] = colorSoFar.g;
        colArr[b + 2] = colorSoFar.b;
        colArr[b + 3] = colorSoFar.r;
        colArr[b + 4] = colorSoFar.g;
        colArr[b + 5] = colorSoFar.b;
        segIdx += 1;
      }
    }

    this.sofarLineGeo.setDrawRange(0, segIdx * 2);
    this.sofarLineGeo.attributes.position.needsUpdate = true;
    this.sofarLineGeo.attributes.color.needsUpdate = true;

    // Position translucent Acoustic Shadow Zone volumetric prism when detected
    const sh = rt.shadowZone;
    if (sh.detected && this.state.overlays.shadowMask) {
      const x0 = -SCENE_SPAN * 0.46 + (sh.startRangeKm / maxRangeKm) * SCENE_SPAN * 0.92;
      const x1 = -SCENE_SPAN * 0.46 + (sh.endRangeKm / maxRangeKm) * SCENE_SPAN * 0.92;
      const yTop = pelagicDepthToY(sh.depthBandMinM, 4000);
      const yBot = pelagicDepthToY(sh.depthBandMaxM, 4000);
      this.shadowVolumeMesh.position.set((x0 + x1) * 0.5, (yTop + yBot) * 0.5, 0);
      this.shadowVolumeMesh.scale.set(
        Math.max(1.0, x1 - x0),
        Math.max(0.6, Math.abs(yTop - yBot)),
        12.5
      );
      this.shadowVolumeMesh.visible = true;
    } else {
      this.shadowVolumeMesh.visible = false;
    }
  }

  private rebuildTrackLine(): void {
    const pos = this.trackLineGeo.getAttribute("position") as THREE.BufferAttribute;
    const count = pos.count;
    for (let i = 0; i < count; i++) {
      const ym = -480 + (960 * i) / (count - 1);
      const xm = 42 * Math.sin(ym / 270);
      const sy = evaluatedGeologyY(xm, ym, this.state.sitePreset);
      const trackY = Math.max(sy + 2.15 + (this.state.auvAltitudeM / 300) * 1.15, 2.35);
      pos.setXYZ(i, xm * METERS_TO_SCENE, trackY, ym * METERS_TO_SCENE);
    }
    pos.needsUpdate = true;
    this.trackLine.computeLineDistances();
  }

  public syncStateToScene(next: AbyssalSceneSyncState): void {
    this.state = next;

    if (next.sitePreset !== this.activeSitePreset) {
      this.rebuildSiteTerrain(next.sitePreset);
    }

    if (!next.scanning) {
      this.internalMissionProgress = next.missionProgress;
    } else if (Math.abs(next.missionProgress - this.internalMissionProgress) > 0.045) {
      // User scrubbed the timeline slider explicitly
      this.internalMissionProgress = next.missionProgress;
    }

    // Lighting & visual mode shift (ABYSSAL_PELAGIC vs SONAR_BACKSCATTER)
    const isBackscatter = next.visualMode === "SONAR_BACKSCATTER";
    const bgHex = isBackscatter ? "#020811" : "#04101d";
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.set(bgHex);
    }
    this.fog.color.set(bgHex);
    this.fog.density = isBackscatter ? 0.012 : 0.0155;
    this.scene.environmentIntensity = isBackscatter ? 0.65 : 0.96;
    this.keyLight.intensity = isBackscatter ? 1.15 : 1.88;
    this.keyLight.color.set(isBackscatter ? "#38bdf8" : "#bbeeff");
    this.hemiLight.intensity = isBackscatter ? 0.52 : 0.95;
    this.rimLight.intensity = isBackscatter ? 1.05 : 0.72;
    this.rimLight.color.set(isBackscatter ? "#f59e0b" : "#14b8a6");

    // BathymetrySonarGLSL uniforms
    const bu = this.bathymetryMat.uniforms;
    (bu.uFogColor.value as THREE.Color).set(bgHex);
    bu.uFogDensity.value = this.fog.density;
    bu.uBackscatterMode.value = isBackscatter ? 1.0 : 0.0;
    bu.uShowSwathPaint.value = next.overlays.swathPaint ? 1.0 : 0.0;
    bu.uShowContours.value = next.overlays.contours ? 1.0 : 0.0;
    bu.uShowShadowMask.value = next.overlays.shadowMask ? 1.0 : 0.0;
    const freqNorm = Math.max(0, Math.min(1, (next.frequencyKhz - 12) / (400 - 12)));
    bu.uFrequencyNorm.value = freqNorm;

    // Deployed Acoustic Target Beacon position & hit/shadow status
    const bx = next.beacon.worldX;
    const bz = next.beacon.worldZ;
    const baseY = evaluatedGeologyY(bx / METERS_TO_SCENE, bz / METERS_TO_SCENE, next.sitePreset);
    const targetPelagicY = pelagicDepthToY(next.beacon.targetDepthM, 4000);
    this.beaconGroup.position.set(bx, baseY, bz);
    const stemHeight = Math.max(0.8, targetPelagicY - baseY);
    this.beaconStem.scale.y = stemHeight;

    const isHit = next.beaconEval.verdict !== "ACOUSTIC_SHADOW_ZONE";
    this.beaconGlowMat.color.setHex(
      next.beaconEval.verdict === "SOFAR_DUCT_HIT"
        ? 0x2dd4bf
        : next.beaconEval.verdict === "DIRECT_OR_BOUNCE_HIT"
        ? 0xf59e0b
        : 0xf43f5e
    );
    (this.beaconStem.material as THREE.MeshBasicMaterial).color.copy(this.beaconGlowMat.color);
    (bu.uTargetPos.value as THREE.Vector3).set(bx, baseY, bz);
    bu.uTargetActive.value = 1.0;
    bu.uTargetHit.value = isHit ? 1.0 : 0.0;

    // Pelagic surface & plume shader visual mode sync
    this.pelagicSurfaceMat.uniforms.uBackscatterMode.value = isBackscatter ? 1.0 : 0.0;
    this.swathFanMat.uniforms.uFrequencyNorm.value = freqNorm;
    this.swathFanMat.uniforms.uBackscatterMode.value = isBackscatter ? 1.0 : 0.0;
    for (const pm of this.plumeMaterials) {
      pm.uniforms.uBackscatterMode.value = isBackscatter ? 1.0 : 0.0;
    }

    // Toggle visibility of SOFAR acoustic ray bundle
    this.sofarGroup.visible = next.overlays.sofarRays;
    this.swathFanMesh.visible = next.overlays.swathPaint;
    this.swathFilaments.visible = next.overlays.swathPaint;
    this.swathScanLine.visible = next.overlays.swathPaint;

    // Dirty-checked track line & SOFAR ray bundle rebuilds (zero waste inside rAF!)
    const trackSig = `${next.sitePreset}:${next.auvAltitudeM}`;
    if (trackSig !== this.lastTrackSig) {
      this.rebuildTrackLine();
      this.lastTrackSig = trackSig;
    }

    const raySig = `${next.province}:${next.sourceDepthM}:${next.rayTrace.rays.length}:${next.rayTrace.sofarTrappedCount}:${next.rayTrace.shadowZone.shadowFraction}:${next.overlays.shadowMask}:${next.rayTrace.rays[0]?.points[next.rayTrace.rays[0].points.length - 1]?.depthM ?? 0}`;
    if (raySig !== this.lastRaySig) {
      this.rebuildSofarRayBuffers(next.rayTrace);
      this.lastRaySig = raySig;
    }

    // Sync Wave 18 Living World Activity Director state
    this.activityDirector.setAutoCycle(next.autoCycleActivity);
    if (next.activityPhase !== this.activityDirector.getPhase()) {
      this.activityDirector.setPhase(next.activityPhase, true);
      if (this.lastAudioEnabled) {
        this.audioFoley.triggerSonarPing("phase");
      }
    }

    // Sync Wave 19E 4-Stop Guided Cinematic Tour & Opt-In Web Audio Foley
    this.tourDirector.setActive(next.tourActive);
    if (next.audioEnabled !== this.lastAudioEnabled) {
      this.lastAudioEnabled = next.audioEnabled;
      this.audioFoley.setEnabled(next.audioEnabled);
    }
    this.audioFoley.syncTelemetry({
      frequencyKhz: next.frequencyKhz,
      auvSpeedMs: next.auvSpeedMs,
      scanning: next.scanning,
      activityPhase: next.activityPhase,
      ventPlumeIntensity: this.activityDirector.kinematics.ventPlumeIntensity,
      tourActive: this.tourDirector.isActive(),
      tourStopId: this.tourDirector.getStopSpec().id,
    });

    // Queue exponential smooth camera lerp when preset or reset signal changes
    if (
      next.cameraPreset !== this.lastCamPreset ||
      next.cameraResetSignal !== this.lastResetSignal
    ) {
      if (this.tourDirector.isActive()) {
        this.tourDirector.stop();
        this.callbacks.onTourActiveChange?.(false);
      }
      this.queueCameraPresetLerp(next.cameraPreset);
      this.lastCamPreset = next.cameraPreset;
      this.lastResetSignal = next.cameraResetSignal;
    }

    this.pushProjectedCallouts();
  }

  private queueCameraPresetLerp(preset: CameraPreset): void {
    if (preset === "TRENCH") {
      this.targetCamPos.set(17.4, 9.2, 18.6);
      this.targetCamLook.set(0.4, 1.3, 0.2);
    } else if (preset === "AUV_CHASE") {
      const p = this.auvGroup.position;
      this.targetCamPos.set(p.x - 4.6, p.y + 2.5, p.z - 7.2);
      this.targetCamLook.set(p.x + 0.8, p.y - 1.2, p.z + 3.8);
    } else if (preset === "CHIMNEY_MACRO") {
      const v = this.ventWorldPositions[0] ?? this.scratchVecA.set(4.4, 2.2, -0.75);
      this.targetCamPos.set(v.x + 4.4, v.y + 2.0, v.z + 4.8);
      this.targetCamLook.set(v.x - 0.3, v.y + 1.25, v.z + 0.1);
    } else {
      // SOFAR_PROFILE — dramatic full ocean-column vertical cutaway view
      this.targetCamPos.set(0.2, 4.9, 25.2);
      this.targetCamLook.set(0.0, 3.6, 0.0);
    }
    this.lerpCamera = true;
  }

  private updateAuvAndSwath(dt: number, elapsedSec: number): void {
    const cur = this.state;
    const motionScale = this.prefersReducedMotion ? 0.15 : 1.0;

    if (cur.scanning) {
      this.internalMissionProgress =
        (this.internalMissionProgress + dt * 0.028 * cur.auvSpeedMs * motionScale) % 1;
    }

    const u =
      this.internalMissionProgress < 0.5
        ? this.internalMissionProgress * 2
        : (1 - this.internalMissionProgress) * 2;
    const forwardDir = this.internalMissionProgress < 0.5 ? 1 : -1;
    const auvYM = -440 + u * 880;
    const auvXM = 42 * Math.sin(auvYM / 270);
    const groundY = evaluatedGeologyY(auvXM, auvYM, cur.sitePreset);
    this.lastAuvGroundY = groundY;
    const kin = this.activityDirector.kinematics;

    const ax = auvXM * METERS_TO_SCENE;
    const ay =
      Math.max(groundY + 2.15 + (cur.auvAltitudeM / 300) * 1.15, 2.35) +
      kin.auvDiveOffsetY;
    const az = auvYM * METERS_TO_SCENE;

    this.auvGroup.position.set(ax, ay, az);
    const tangentDx = (42 / 270) * Math.cos(auvYM / 270) * forwardDir;
    this.auvGroup.rotation.x = kin.auvPitchOffset;
    this.auvGroup.rotation.y = Math.atan2(tangentDx, forwardDir);
    this.auvGroup.rotation.z = this.prefersReducedMotion
      ? 0
      : Math.sin(elapsedSec * 1.8) * 0.035;
    this.auvPropeller.rotation.z += dt * (7.5 + cur.auvSpeedMs * 3.8) * motionScale;
    this.swathFanMat.uniforms.uOpacity.value = Math.min(1.0, 0.72 * kin.swathIntensityBoost);

    // Live 128-beam MBES swath fan conforming to seafloor elevation (zero allocations)
    const halfAngleRad = ((cur.swathAngleDeg * 0.5) * Math.PI) / 180;
    const halfWidthM = Math.min(540, Math.max(210, cur.auvAltitudeM * Math.tan(halfAngleRad) * 1.42));
    const halfWidthScene = halfWidthM * METERS_TO_SCENE;
    this.lastSwathHalfWidthScene = halfWidthScene;

    const fanArr = (this.swathFanGeo.attributes.position as THREE.BufferAttribute)
      .array as Float32Array;
    const scanArr = (this.swathScanLineGeo.attributes.position as THREE.BufferAttribute)
      .array as Float32Array;
    const filArr = (this.swathFilamentsGeo.attributes.position as THREE.BufferAttribute)
      .array as Float32Array;

    const originY = ay - 0.44;
    for (let i = 0; i <= SWATH_SAMPLES; i++) {
      const frac = -1 + (2 * i) / SWATH_SAMPLES;
      const hxM = Math.max(-585, Math.min(585, auvXM + frac * halfWidthM));
      const sx = hxM * METERS_TO_SCENE;
      const sy = evaluatedGeologyY(hxM, auvYM, cur.sitePreset) + 0.09;
      this.swathHitX[i] = sx;
      this.swathHitY[i] = sy;
      scanArr[i * 3] = sx;
      scanArr[i * 3 + 1] = sy;
      scanArr[i * 3 + 2] = az;
    }

    for (let i = 0; i < SWATH_SAMPLES; i++) {
      const b = i * 9;
      fanArr[b] = ax;
      fanArr[b + 1] = originY;
      fanArr[b + 2] = az;
      fanArr[b + 3] = this.swathHitX[i];
      fanArr[b + 4] = this.swathHitY[i];
      fanArr[b + 5] = az;
      fanArr[b + 6] = this.swathHitX[i + 1];
      fanArr[b + 7] = this.swathHitY[i + 1];
      fanArr[b + 8] = az;
    }

    for (let k = 0; k < SWATH_FILAMENT_BEAMS; k++) {
      const sIdx = Math.round((k / (SWATH_FILAMENT_BEAMS - 1)) * SWATH_SAMPLES);
      const b = k * 6;
      filArr[b] = ax;
      filArr[b + 1] = originY;
      filArr[b + 2] = az;
      filArr[b + 3] = this.swathHitX[sIdx];
      filArr[b + 4] = this.swathHitY[sIdx];
      filArr[b + 5] = az;
    }

    this.swathFanGeo.attributes.position.needsUpdate = true;
    this.swathScanLineGeo.attributes.position.needsUpdate = true;
    this.swathFilamentsGeo.attributes.position.needsUpdate = true;

    // Update BathymetrySonarGLSL swept swath footprint uniforms
    const bu = this.bathymetryMat.uniforms;
    (bu.uAuvPos.value as THREE.Vector3).set(ax, ay, az);
    bu.uSwathHalfWidth.value = halfWidthScene;
    bu.uSwathMinZ.value = Math.min(-440 * METERS_TO_SCENE, az);
    bu.uSwathMaxZ.value = Math.max(az, -440 * METERS_TO_SCENE + 2.4);

    // Gentle ocean swell bobbing on surface hydrographic R/V vessel & SOFAR UUV glider
    const vesselX = -4.2 + Math.sin(elapsedSec * 0.22) * 0.6;
    const vesselZ = -5.6 + Math.cos(elapsedSec * 0.18) * 0.5;
    this.vesselGroup.position.set(
      vesselX,
      PELAGIC_TOP_Y + 0.14 + Math.sin(elapsedSec * 1.15) * 0.08,
      vesselZ
    );
    this.vesselGroup.rotation.z = Math.sin(elapsedSec * 0.92) * 0.04;
    this.vesselGroup.rotation.x = Math.cos(elapsedSec * 0.78) * 0.025;
    (this.pelagicSurfaceMat.uniforms.uVesselXZ.value as THREE.Vector2).set(vesselX, vesselZ);

    const gliderY = pelagicDepthToY(cur.sofarAxisDepthM, 4000);
    const gAngle = elapsedSec * 0.18 * motionScale;
    this.gliderGroup.position.set(
      Math.cos(gAngle) * 6.4,
      gliderY + Math.sin(elapsedSec * 0.8) * 0.22,
      Math.sin(gAngle) * 3.8 - 3.6
    );
    this.gliderGroup.rotation.y = -gAngle;
    this.gliderGroup.rotation.z = 0.12;
  }

  private readonly onFrame = (dt: number, elapsedSec: number): void => {
    if (this.isDisposed) return;
    const motionScale = this.prefersReducedMotion ? 0.18 : 1.0;

    // Step Wave 18 Living World Activity Choreography Director (clamped dt, zero alloc)
    const kin = this.activityDirector.step(dt, this.prefersReducedMotion);

    // Update all custom GLSL shader time uniforms (ZERO allocations)
    this.bathymetryMat.uniforms.uTime.value = elapsedSec;
    this.pelagicSurfaceMat.uniforms.uTime.value = elapsedSec;
    this.swathFanMat.uniforms.uTime.value = elapsedSec;
    for (const pm of this.plumeMaterials) {
      pm.uniforms.uTime.value = elapsedSec;
      pm.uniforms.uIntensity.value = kin.ventPlumeIntensity;
    }

    // Update AUV, 128-beam swath fan, R/V surface ship & SOFAR glider
    this.updateAuvAndSwath(dt, elapsedSec);

    // Update Autonomous Benthic Lander, Wingman HUGIN-6000 AUV, Manta Ray, Giant Squid, 24 Lanternfish & Lock Rig
    this.livingWorld.update(
      dt,
      elapsedSec,
      kin,
      this.auvGroup.position,
      this.auvGroup.rotation.y,
      this.lastAuvGroundY,
      this.beaconGroup.position,
      this.landerGroundY,
      this.lastSwathHalfWidthScene,
      this.state.overlays.swathPaint,
      this.sampleGroundY
    );

    // Animate acoustic wave packets gliding along RK4 SOFAR rays (zero alloc)
    const nPaths = this.sofarRayPaths.length;
    if (this.sofarGroup.visible && nPaths > 0) {
      for (let i = 0; i < SOFAR_PULSE_COUNT; i++) {
        const pathIdx = i % nPaths;
        const pts = this.sofarRayPaths[pathIdx];
        const count = this.sofarRayCounts[pathIdx];
        if (count < 2) continue;
        const t = (elapsedSec * 0.14 * motionScale + i / SOFAR_PULSE_COUNT) % 1;
        const fIdx = t * (count - 1);
        const i0 = Math.floor(fIdx);
        const i1 = Math.min(count - 1, i0 + 1);
        const frac = fIdx - i0;
        const px = pts[i0 * 3] + (pts[i1 * 3] - pts[i0 * 3]) * frac;
        const py = pts[i0 * 3 + 1] + (pts[i1 * 3 + 1] - pts[i0 * 3 + 1]) * frac;
        const pz = pts[i0 * 3 + 2] + (pts[i1 * 3 + 2] - pts[i0 * 3 + 2]) * frac;
        this.scratchDummy.position.set(px, py, pz);
        this.scratchDummy.rotation.set(0, elapsedSec * 2.0, 0);
        const sc = 0.78 + 0.24 * Math.sin(elapsedSec * 4.5 + i);
        this.scratchDummy.scale.setScalar(sc);
        this.scratchDummy.updateMatrix();
        this.sofarPulses.setMatrixAt(i, this.scratchDummy.matrix);
      }
      this.sofarPulses.instanceMatrix.needsUpdate = true;
    }

    // Gently drift marine snow particulates in abyssal current (direct translation write, zero quaternion compose)
    const snow = this.marineSnow;
    const snowMatArr = snow.mesh.instanceMatrix.array as Float32Array;
    for (let i = 0; i < snow.count; i++) {
      const bx = snow.basePositions[i * 3];
      const by = snow.basePositions[i * 3 + 1];
      const bz = snow.basePositions[i * 3 + 2];
      const ph = snow.phases[i];
      const mOff = i * 16;
      snowMatArr[mOff + 12] = bx + Math.sin(elapsedSec * 0.35 + ph) * 0.32;
      snowMatArr[mOff + 13] = by + Math.cos(elapsedSec * 0.28 + ph * 1.3) * 0.22;
      snowMatArr[mOff + 14] = bz + Math.sin(elapsedSec * 0.24 - ph) * 0.32;
    }
    snow.mesh.instanceMatrix.needsUpdate = true;

    // Pulse deployed acoustic beacon transponder sphere
    const pulseScale = 0.92 + 0.18 * Math.sin(elapsedSec * 4.8);
    this.beaconSphere.scale.setScalar(pulseScale);

    // Wave 19E 4-Stop Guided Cinematic Camera Tour OR Silky Exponential Preset Lerp (zero hard .set() snaps!)
    if (this.tourDirector.isActive()) {
      this.tourAnchors.lander.copy(this.livingWorld.landerGroup.position);
      this.tourAnchors.auv.copy(this.auvGroup.position);
      this.tourAnchors.manta.copy(this.livingWorld.mantaGroup.position);
      this.tourAnchors.vent.copy(this.ventWorldPositions[0] ?? this.tourVentFallback);
      const pose = this.tourDirector.step(dt, this.tourAnchors, this.prefersReducedMotion);
      this.targetCamPos.set(pose.posX, pose.posY, pose.posZ);
      this.targetCamLook.set(pose.lookX, pose.lookY, pose.lookZ);
      const tourAlpha = this.prefersReducedMotion ? 0.6 : 1 - Math.exp(-5.4 * dt);
      this.camera.position.lerp(this.targetCamPos, tourAlpha);
      this.controls.target.lerp(this.targetCamLook, tourAlpha);
      this.lerpCamera = false;
    } else if (this.lerpCamera) {
      const camAlpha = this.prefersReducedMotion ? 0.6 : 1 - Math.exp(-7.2 * dt);
      this.camera.position.lerp(this.targetCamPos, camAlpha);
      this.controls.target.lerp(this.targetCamLook, camAlpha);
      if (
        this.camera.position.distanceTo(this.targetCamPos) < 0.06 &&
        this.controls.target.distanceTo(this.targetCamLook) < 0.06
      ) {
        this.lerpCamera = false;
      }
    } else if (this.state.cameraPreset === "AUV_CHASE" && this.state.scanning) {
      const p = this.auvGroup.position;
      const forwardDir = this.internalMissionProgress < 0.5 ? 1 : -1;
      this.chasePos.set(p.x - 4.6, p.y + 2.4, p.z - 7.0 * forwardDir);
      this.chaseLook.set(p.x + 0.6, p.y - 1.2, p.z + 3.6 * forwardDir);
      const chaseAlpha = this.prefersReducedMotion ? 0.45 : 1 - Math.exp(-3.8 * dt);
      this.camera.position.lerp(this.chasePos, chaseAlpha);
      this.controls.target.lerp(this.chaseLook, chaseAlpha);
    }

    this.controls.update();

    const nowMs = performance.now();
    if (nowMs - this.lastHudUpdateMs >= 950) {
      this.lastHudUpdateMs = nowMs;
      const metrics = this.runtime.publishTelemetrySnapshot();
      const tierTag = metrics.renderTier === "balanced-swiftshader" ? "SW" : "GPU";
      const clampedFps = Math.min(60, Math.round(metrics.fpsRolling));
      const label = `${clampedFps} FPS | ${this.runtime.lastCpuWorkMs.toFixed(1)} ms | ${tierTag}`;
      if (label !== this.lastFpsLabel) {
        this.lastFpsLabel = label;
        this.callbacks.onFpsUpdate?.(label, metrics);
      }
    }

    if (this.state.scanning && nowMs - this.lastProgressReportMs >= 1500) {
      this.lastProgressReportMs = nowMs;
      this.callbacks.onMissionProgressTick?.(this.internalMissionProgress);
    }

    if (
      (this.hoveredAssetId !== null || this.state.selectedAssetId !== null || this.hadActiveCallouts) &&
      nowMs - this.lastCalloutPushMs >= 220
    ) {
      this.lastCalloutPushMs = nowMs;
      this.pushProjectedCallouts();
    }
  };

  private pushProjectedCallouts(): void {
    if (!this.callbacks.onCalloutsUpdate) return;
    if (this.hoveredAssetId === null && this.state.selectedAssetId === null) {
      if (this.hadActiveCallouts) {
        this.hadActiveCallouts = false;
        this.callbacks.onCalloutsUpdate([]);
      }
      return;
    }
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || this.container.clientWidth || 1000);
    const h = Math.max(1, rect.height || this.container.clientHeight || 620);
    const isVi = this.state.lang === "vi";
    const mainVent = this.ventWorldPositions[0] ?? this.scratchVecA.set(4.4, 2.2, -0.75);
    const bEval = this.state.beaconEval;
    const verdictBadge =
      bEval.verdict === "SOFAR_DUCT_HIT"
        ? isVi
          ? "TRÚNG SOFAR"
          : "SOFAR HIT"
        : bEval.verdict === "DIRECT_OR_BOUNCE_HIT"
        ? isVi
          ? "TRÚNG TIA"
          : "RAY HIT"
        : isVi
        ? "BÓNG ÂM"
        : "SHADOW";

    const anchors: CalloutAnchor[] = [
      {
        id: "auv",
        worldPos: [
          this.auvGroup.position.x,
          this.auvGroup.position.y + 0.9,
          this.auvGroup.position.z,
        ],
        title: "HUGIN-6000 AUV",
        subtitle: `ALT ${this.state.auvAltitudeM}m · ${this.state.frequencyKhz} kHz`,
        badge: `${this.state.swathAngleDeg}°`,
        widthPx: 192,
        heightPx: 48,
      },
      {
        id: "vent",
        worldPos: [mainVent.x, mainVent.y + 2.2, mainVent.z],
        title: isVi ? "Ống Khói Đen 380°C" : "Black Smoker 380°C",
        subtitle: isVi ? "Miệng phun thủy nhiệt" : "Hydrothermal Sulfide Vent",
        badge: "380°C",
        widthPx: 198,
        heightPx: 48,
      },
      {
        id: "beacon",
        worldPos: [
          this.beaconGroup.position.x,
          this.beaconGroup.position.y + 1.4,
          this.beaconGroup.position.z,
        ],
        title: isVi ? "Phao Đích Thủy Âm" : "Acoustic Beacon",
        subtitle: `${bEval.targetRangeKm.toFixed(1)} km · ${bEval.targetDepthM.toFixed(0)}m`,
        badge: verdictBadge,
        widthPx: 196,
        heightPx: 48,
      },
      {
        id: "glider",
        worldPos: [
          this.gliderGroup.position.x,
          this.gliderGroup.position.y + 0.55,
          this.gliderGroup.position.z,
        ],
        title: isVi ? "Tàu Lượn SOFAR" : "SOFAR UUV Glider",
        subtitle: `${isVi ? "Trục" : "Axis"} ${this.state.sofarAxisDepthM.toFixed(0)}m`,
        badge: "UUV",
        widthPx: 184,
        heightPx: 48,
      },
      {
        id: "vessel",
        worldPos: [
          this.vesselGroup.position.x,
          this.vesselGroup.position.y + 1.6,
          this.vesselGroup.position.z,
        ],
        title: "R/V Falkor Surface",
        subtitle: isVi ? "Tàu khảo sát & CTD" : "Hydrographic Survey Ship",
        badge: "0m",
        widthPx: 192,
        heightPx: 48,
      },
      {
        id: "lander",
        worldPos: [
          this.livingWorld.landerGroup.position.x,
          this.livingWorld.landerGroup.position.y + 3.25,
          this.livingWorld.landerGroup.position.z,
        ],
        title: isVi ? "Trạm Đáy Thủy Âm" : "Benthic Acoustic Lander",
        subtitle: isVi ? "Dàn thủy âm xoay · Lấy lõi trầm tích" : "Hydrophone Array · Core Sampler",
        badge: "LANDER",
        widthPx: 214,
        heightPx: 48,
      },
      {
        id: "wingman",
        worldPos: [
          this.livingWorld.wingmanGroup.position.x,
          this.livingWorld.wingmanGroup.position.y + 0.9,
          this.livingWorld.wingmanGroup.position.z,
        ],
        title: isVi ? "HUGIN-6000 Hộ Tống" : "HUGIN-6000 Wingman",
        subtitle: isVi ? "Đội hình quét đa tia song song" : "Dual-Swath Formation AUV",
        badge: "DUAL",
        widthPx: 204,
        heightPx: 48,
      },
      {
        id: "manta",
        worldPos: [
          this.livingWorld.mantaGroup.position.x,
          this.livingWorld.mantaGroup.position.y + 0.95,
          this.livingWorld.mantaGroup.position.z,
        ],
        title: isVi ? "Cá Đuối Manta Biển Sâu" : "Bioluminescent Manta",
        subtitle: isVi ? "Phản hồi sinh học theo dải sóng" : "Swath-Reactive Bio Contact",
        badge: "BIO",
        widthPx: 204,
        heightPx: 48,
      },
      {
        id: "squid",
        worldPos: [
          this.livingWorld.squidGroup.position.x,
          this.livingWorld.squidGroup.position.y + 0.9,
          this.livingWorld.squidGroup.position.z,
        ],
        title: isVi ? "Mực Khổng Lồ Biển Sâu" : "Abyssal Giant Squid",
        subtitle: isVi ? "Động vật chân đầu kênh SOFAR" : "Bioluminescent SOFAR Fauna",
        badge: "SOFAR",
        widthPx: 206,
        heightPx: 48,
      },
    ];

    const pins = this.callouts.projectVisiblePins(
      anchors,
      {
        hoveredId: this.hoveredAssetId,
        selectedId: this.state.selectedAssetId,
      },
      this.camera,
      w,
      h
    );
    this.hadActiveCallouts = pins.length > 0;
    this.callbacks.onCalloutsUpdate(pins);
  }

  private getRaycastHitTargets(): THREE.Object3D[] {
    const targets: THREE.Object3D[] = [
      this.auvHitMesh,
      this.beaconHitMesh,
      this.gliderHitMesh,
      this.vesselHitMesh,
      this.livingWorld.landerHitMesh,
      this.livingWorld.wingmanHitMesh,
      this.livingWorld.mantaHitMesh,
      this.livingWorld.squidHitMesh,
    ];
    if (this.ventHitMesh) targets.push(this.ventHitMesh);
    return targets;
  }

  private computePointerNdc(ev: PointerEvent): void {
    const rect = this.runtime.renderer.domElement.getBoundingClientRect();
    this.scratchPointer.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.scratchPointer.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private readonly handlePointerMove = (ev: PointerEvent): void => {
    if (this.isDisposed) return;
    this.computePointerNdc(ev);
    const raycaster = this.runtime.scratch.raycaster;
    raycaster.setFromCamera(this.scratchPointer, this.camera);
    const hits = raycaster.intersectObjects(this.getRaycastHitTargets(), false);
    const nextHover =
      hits.length > 0 && typeof hits[0].object.userData.assetId === "string"
        ? (hits[0].object.userData.assetId as string)
        : null;
    if (nextHover !== this.hoveredAssetId) {
      this.hoveredAssetId = nextHover;
      this.runtime.renderer.domElement.style.cursor = nextHover
        ? "pointer"
        : this.state.clickMode === "INSPECT"
        ? "grab"
        : "crosshair";
      this.pushProjectedCallouts();
    }
  };

  private readonly handlePointerDown = (ev: PointerEvent): void => {
    this.pointerDownX = ev.clientX;
    this.pointerDownY = ev.clientY;
  };

  private readonly handlePointerUp = (ev: PointerEvent): void => {
    if (this.isDisposed) return;
    const dist = Math.hypot(ev.clientX - this.pointerDownX, ev.clientY - this.pointerDownY);
    if (dist > 6) return; // Ignore orbit camera drag

    this.computePointerNdc(ev);
    const raycaster = this.runtime.scratch.raycaster;
    raycaster.setFromCamera(this.scratchPointer, this.camera);

    // 1. Check asset pick first in INSPECT mode (or if clicking directly on an asset)
    const assetHits = raycaster.intersectObjects(this.getRaycastHitTargets(), false);
    if (this.state.clickMode === "INSPECT") {
      const picked =
        assetHits.length > 0 && typeof assetHits[0].object.userData.assetId === "string"
          ? (assetHits[0].object.userData.assetId as string)
          : null;
      this.callbacks.onSelectAsset?.(picked);
      return;
    }

    // 2. Direct Click Water Column to Relocate SOFAR Acoustic Source
    if (this.state.clickMode === "SOFAR_SOURCE") {
      if (raycaster.ray.intersectPlane(this.pelagicClickPlane, this.scratchVecB)) {
        const clampedDepth = Math.max(40, Math.min(2800, pelagicYToDepth(this.scratchVecB.y, 4000)));
        this.callbacks.onRelocateSourceDepth?.(clampedDepth);
        return;
      }
    }

    // 3. Direct Click Seabed OR Water Column to Deploy Acoustic Target Beacon
    const terrainHits = raycaster.intersectObject(this.terrainMesh, false);
    if (terrainHits.length > 0) {
      const pt = terrainHits[0].point;
      const xM = pt.x / METERS_TO_SCENE;
      const yM = pt.z / METERS_TO_SCENE;
      const depthAtHit = seabedDepthM(xM, yM, this.state.sitePreset);
      // Map normalized X across scene span [-13..+13] to acoustic range [3..38 km]
      const rangeKm = Math.max(
        3.0,
        Math.min(38.0, ((pt.x + SCENE_SPAN * 0.5) / SCENE_SPAN) * 35.0 + 3.0)
      );
      const targetDepthM = Math.max(120, Math.min(3800, Math.round(depthAtHit * 0.42)));
      this.callbacks.onDeployBeacon?.({
        worldX: Math.max(-11.5, Math.min(11.5, pt.x)),
        worldZ: Math.max(-11.5, Math.min(11.5, pt.z)),
        seabedDepthM: Math.round(depthAtHit),
        targetRangeKm: Math.round(rangeKm * 10) / 10,
        targetDepthM,
      });
      this.callbacks.onSelectAsset?.("beacon");
      this.audioFoley.triggerSonarPing("beacon");
      return;
    }

    // Fallback: click in pelagic mid-water column above seabed
    if (raycaster.ray.intersectPlane(this.pelagicClickPlane, this.scratchVecB)) {
      const clampedX = Math.max(-11.5, Math.min(11.5, this.scratchVecB.x));
      const rangeKm = Math.max(
        3.0,
        Math.min(38.0, ((clampedX + SCENE_SPAN * 0.5) / SCENE_SPAN) * 35.0 + 3.0)
      );
      const depthM = Math.max(80, Math.min(3600, pelagicYToDepth(this.scratchVecB.y, 4000)));
      const seabedAtX = seabedDepthM(clampedX / METERS_TO_SCENE, 0, this.state.sitePreset);
      this.callbacks.onDeployBeacon?.({
        worldX: clampedX,
        worldZ: 0,
        seabedDepthM: Math.round(seabedAtX),
        targetRangeKm: Math.round(rangeKm * 10) / 10,
        targetDepthM: depthM,
      });
      this.callbacks.onSelectAsset?.("beacon");
      this.audioFoley.triggerSonarPing("beacon");
    }
  };

  public forceResize(): void {
    this.runtime.resize();
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    const dom = this.runtime.renderer.domElement;
    dom.removeEventListener("pointerdown", this.handlePointerDown);
    dom.removeEventListener("pointerup", this.handlePointerUp);
    dom.removeEventListener("pointermove", this.handlePointerMove);
    this.reducedMotionQuery?.removeEventListener?.("change", this.handleReducedMotion);
    this.controls.removeEventListener("start", this.handleControlsStart);
    this.controls.dispose();
    this.audioFoley.dispose();
    this.livingWorld.dispose();
    this.bathymetryDataTex.dispose();
    this.pmrem.dispose();
    this.runtime.dispose();
  }
}
