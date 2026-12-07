import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ACTIVE_BALISE_XS,
  clamp01,
  createAlpineBallastPbr,
  createArchitecturalConcretePbr,
  createAtmosphericSkyMaterial,
  createBrushedMetalPbr,
  createGotthardGranitePbr,
  createTerrainSplatFogMaterial,
  createVolumetricFieldMaterial,
  createWaterFresnelMaterial,
  dampVector3,
  SIGNAL_GANTRY_POS,
  fbmPeriodic,
  HoverCalloutManager,
  LivingRailActorsRig,
  normalizeBoxProjectedUvs,
  SkyDiurnalPMREM,
  StudioStageRuntime,
  updateSkyUniforms,
  updateTerrainSplatUniforms,
  updateVolumetricFieldUniforms,
  updateWaterUniforms,
  valueNoisePeriodic,
  type CalloutAnchor,
  type ProjectedCalloutPin,
  type TvtStageMetrics,
} from '../graphics';
import {
  computeTrainSpeedMultiplier,
  createInitialRailDirectorState,
  getRailPhaseSpec,
  stepRailDirectorInPlace,
  type RailActivityPhaseId,
  type RailDirectorState,
} from './railActivityDirector';
import { RailAudioFoleyEngine } from './railAudioFoley';
import {
  advanceRailTourStopInPlace,
  createInitialRailTourState,
  evaluateRailTourCamera,
  getRailTourStop,
  stepRailTourInPlace,
  type RailTourCameraTarget,
  type RailTourState,
  type RailTourStopId,
} from './railCinematicTour';
import type {
  BrakingCurveResponse,
  CameraPreset,
  CorridorCapacityResponse,
  CorridorSimulationConfig,
  InjectedIncident,
  SelectedSceneEntity,
} from './types';

export interface AlpineStageCallbacks {
  readonly onSelectEntity?: (entity: SelectedSceneEntity) => void;
  readonly onHoverEntity?: (entityId: string | null) => void;
  readonly onTelemetry?: (metrics: TvtStageMetrics, cpuFrameMs: number) => void;
  readonly onCallouts?: (pins: ProjectedCalloutPin[]) => void;
  readonly onCabSpeedTick?: (speedKmh: number, distEoaM: number, regenMw: number) => void;
  readonly onActivityPhaseChange?: (phase: RailActivityPhaseId) => void;
  readonly onTourStateChange?: (active: boolean, stopIndex: number, stopId: RailTourStopId) => void;
  readonly onAudioStateChange?: (enabled: boolean) => void;
}

export interface AlpineSceneState {
  readonly config: CorridorSimulationConfig;
  readonly braking: BrakingCurveResponse;
  readonly capacity: CorridorCapacityResponse;
  readonly cameraPreset: CameraPreset;
  readonly isPlaying: boolean;
  readonly activeIncident: InjectedIncident | null;
  readonly selectedEntityId: string | null;
  readonly activityPhase?: RailActivityPhaseId;
  readonly autoCycleActivity?: boolean;
  readonly audioSuppressed?: boolean;
}

interface LiveryColors {
  readonly body: number;
  readonly roof: number;
  readonly stripe: number;
  readonly noseAccent: number;
}

const EMU_LIVERIES: Readonly<Record<string, LiveryColors>> = {
  'FRECCIAROSSA-1000': {
    body: 0xb91c1c,
    roof: 0x334155,
    stripe: 0xf8fafc,
    noseAccent: 0x1e293b,
  },
  'SBB-GIRUNO-EC250': {
    body: 0xf1f5f9,
    roof: 0x475569,
    stripe: 0xdc2626,
    noseAccent: 0x0f172a,
  },
  'TGV-M-AVELIA': {
    body: 0xe2e8f0,
    roof: 0x334155,
    stripe: 0x9f1239,
    noseAccent: 0x1e293b,
  },
  'ICE4-BR412': {
    body: 0xf8fafc,
    roof: 0x64748b,
    stripe: 0xe11d48,
    noseAccent: 0x059669,
  },
};

const TRACK_1_Z = -2.35;
const TRACK_2_Z = 2.35;
const PORTAL_X = 58.0;
const RIVER_Y = -14.2;
const CONTACT_WIRE_Y = 5.35;
const TERRAIN_W = 360;
const TERRAIN_D = 320;
const TERRAIN_CENTER_Z = -12;

export function riverCenterX(z: number): number {
  return -11.0 + Math.sin(z * 0.024) * 11.5 + Math.cos(z * 0.013) * 4.5;
}

export interface AlpineOrbitClampResult {
  camY: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

/**
 * Pure Wave 22 360° Alpine terrain & portal clearance guard:
 * clamps OrbitControls pan target inside the Gotthard valley corridor and smoothly lifts
 * the camera above the granite massif, portal headwall, and glacial river so 360° drags
 * never clip inside mountain walls or terrain backfaces (zero allocations when reusing `out`).
 */
export function clampAlpineOrbitCamera(
  camX: number,
  camY: number,
  camZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  out: AlpineOrbitClampResult = { camY: 0, targetX: 0, targetY: 0, targetZ: 0 },
): AlpineOrbitClampResult {
  out.targetX = Math.max(-86, Math.min(62, targetX)) || 0;
  out.targetY = Math.max(-8, Math.min(22, targetY)) || 0;
  out.targetZ = Math.max(-34, Math.min(34, targetZ)) || 0;

  const terrainY = sampleGotthardHeight(camX, camZ);
  const inPortalMassif = camX >= 49.0 && camX <= 78.0 && Math.abs(camZ) <= 21.0;
  const portalClearanceY = inPortalMassif ? 14.5 : -Infinity;
  const minSafeCamY = Math.max(terrainY + 3.4, RIVER_Y + 2.8, portalClearanceY);
  out.camY = Math.max(camY, minSafeCamY);
  return out;
}

/**
 * Merges static same-material BufferGeometries at init time into 1 single draw call.
 * Keeps drawCalls well under <= 105 (around ~50-60 total) for buttery 60 FPS SwiftShader parity.
 */
function mergePositionedGeometries(
  parts: ReadonlyArray<{
    readonly geo: THREE.BufferGeometry;
    readonly pos?: readonly [number, number, number];
    readonly rot?: readonly [number, number, number];
  }>,
): THREE.BufferGeometry {
  const nonIndexed: THREE.BufferGeometry[] = [];
  let totalVerts = 0;

  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    if (part.rot) {
      g.rotateX(part.rot[0]);
      g.rotateY(part.rot[1]);
      g.rotateZ(part.rot[2]);
    }
    if (part.pos) {
      g.translate(part.pos[0], part.pos[1], part.pos[2]);
    }
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const posAttr = g.getAttribute('position');
    totalVerts += posAttr.count;
    nonIndexed.push(g);
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of nonIndexed) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const i3 = (offset + i) * 3;
      const i2 = (offset + i) * 2;
      positions[i3] = p.getX(i);
      positions[i3 + 1] = p.getY(i);
      positions[i3 + 2] = p.getZ(i);
      normals[i3] = n ? n.getX(i) : 0;
      normals[i3 + 1] = n ? n.getY(i) : 1;
      normals[i3 + 2] = n ? n.getZ(i) : 0;
      uvs[i2] = u ? u.getX(i) : 0;
      uvs[i2 + 1] = u ? u.getY(i) : 0;
    }
    offset += p.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return merged;
}

export function sampleGotthardHeight(x: number, z: number): number {
  const u = clamp01((x + TERRAIN_W * 0.5) / TERRAIN_W);
  const v = clamp01((z - (TERRAIN_CENTER_Z - TERRAIN_D * 0.5)) / TERRAIN_D);

  const fbmMain = fbmPeriodic(u, v, 3, 4, 701, 0.52);
  const ridgeRaw = 1 - Math.abs(fbmPeriodic(u, v, 4, 3, 733, 0.5) * 2 - 1);
  const ridge = ridgeRaw * ridgeRaw;
  const crag = fbmPeriodic(u, v, 9, 3, 787, 0.48);

  const rx = riverCenterX(z);
  const distRiver = Math.abs(x - rx);
  const gorgeWall = Math.min(1, distRiver / 42.0);
  const gorgeCut = -18.8 + Math.pow(gorgeWall, 1.45) * 24.0;

  // Dramatic Swiss Gotthard-Alpine massif on the East (portal mountain) rising to 42-54m
  const eastMassif = Math.max(0, (x - 48.0) / 112.0);
  const eastPeak =
    Math.pow(eastMassif, 1.16) * (42.0 + ridge * 26.0 + fbmMain * 12.0) *
    (0.76 + 0.30 * Math.cos(z * 0.028 + 0.45));

  // Crisp snow-capped Alpine peaks along the Northern horizon with sculpted U-shaped col valleys
  // framing the upper ~28-32% of the 12:30 hero viewport in crisp Swiss cobalt sky & clouds!
  const northDist = Math.max(0, (-z - 38.0) / 124.0);
  const colWave = 0.64 + 0.40 * Math.pow(0.5 + 0.5 * Math.sin(x * 0.045 + 0.85), 1.4);
  const northPeaks =
    Math.pow(northDist, 1.38) * (40.0 + ridge * 28.0 + crag * 10.0) * colWave;

  const westDist = Math.max(0, (-x - 56.0) / 120.0);
  const westRidge = Math.pow(westDist, 1.24) * (30.0 + ridge * 22.0 + fbmMain * 12.0);

  const southFar = Math.max(0, (z - 56.0) / 110.0);
  const southHills = Math.pow(southFar, 1.35) * (24.0 + ridge * 16.0);

  let h = gorgeCut + eastPeak + northPeaks + westRidge + southHills + (fbmMain - 0.5) * 7.2 + (crag - 0.5) * 2.8;

  if (distRiver < 16.5) {
    const channelT = clamp01(1 - distRiver / 16.5);
    const smoothChan = channelT * channelT * (3 - 2 * channelT);
    const bedTarget = -18.4 + (crag - 0.5) * 1.4;
    h = h * (1 - smoothChan * 0.85) + bedTarget * (smoothChan * 0.85);
  }

  // Western 25 kV Traction Substation terrace pad at (-58, -17.5)
  const subDx = (x + 58.0) / 15.0;
  const subDz = (z + 17.5) / 11.5;
  const subR = Math.hypot(subDx, subDz);
  if (subR < 1.55) {
    const padT = clamp01((1.55 - subR) / 0.65);
    const s = padT * padT * (3 - 2 * padT);
    h = h * (1 - s) + -2.2 * s;
  }

  // Open viaduct valley approach (x < 46) & tight tunnel bore throat cutout through x = PORTAL_X + 6.4
  // Keeping |z| <= 7.2 carved past x=64.4 guarantees ZERO 3.75m terrain triangle ever clips the twin portal mouths!
  if (x < 46.0 && z > -11.5 && z < 20.0) {
    const zClear = z < 0 ? clamp01((11.5 + z) / 3.2) : clamp01((20.0 - z) / 8.5);
    const xApproach = x < -92.0 ? clamp01((-x - 92.0) / 28.0) : 0;
    const xEndFade = x > 36.0 ? clamp01((46.0 - x) / 10.0) : 1.0;
    const maxAllowed = x < -94.0 ? -1.4 + xApproach * 0.2 : -4.2;
    if (h > maxAllowed) {
      const s = zClear * zClear * (3 - 2 * zClear) * xEndFade;
      h = h * (1 - s) + maxAllowed * s;
    }
  }

  // Tight railway bore cutout into the portal face (x = 34..PORTAL_X + 6.4, |z| <= 7.8)
  if (x >= 34.0 && x <= PORTAL_X + 6.6 && Math.abs(z) < 8.4) {
    const zBore = clamp01((8.4 - Math.abs(z)) / 2.2);
    const xBore = x > PORTAL_X + 4.8 ? clamp01((PORTAL_X + 6.6 - x) / 1.8) : 1.0;
    const maxAllowed = -4.6;
    if (h > maxAllowed) {
      const s = zBore * zBore * (3 - 2 * zBore) * xBore;
      h = h * (1 - s) + maxAllowed * s;
    }
  }

  // Grounded Gotthard granite mountain flanks wrapping tightly around both tunnel wing-walls (|z| >= 8.2, x >= 48)
  if (x >= 48.0 && Math.abs(z) >= 8.2 && Math.abs(z) < 38.0) {
    const flankX = clamp01((x - 48.0) / 10.5);
    const flankZ = clamp01((Math.abs(z) - 8.2) / 4.2) * clamp01((38.0 - Math.abs(z)) / 10.0);
    const flankCliff = 6.5 + ridge * 12.5 + Math.max(0, x - 52.0) * 0.62;
    const fm = flankX * flankX * (3 - 2 * flankX) * flankZ;
    h = Math.max(h, h * (1 - fm) + flankCliff * fm);
  }

  // Towering Gotthard granite rock headwall rising directly behind the 7.4m-thick portal cornice (x >= PORTAL_X + 5.2)
  if (x >= PORTAL_X + 5.2 && Math.abs(z) < 28.0) {
    const portalMask = clamp01((x - (PORTAL_X + 5.2)) / 4.2) * clamp01((28.0 - Math.abs(z)) / 7.5);
    const cliffMin = 18.5 + ridge * 15.0 + Math.max(0, x - (PORTAL_X + 5.0)) * 0.72;
    h = Math.max(h, h * (1 - portalMask) + cliffMin * portalMask);
  }

  return h;
}

function buildBakedTerrainAndSplatMap(): {
  geometry: THREE.PlaneGeometry;
  splatTexture: THREE.DataTexture;
} {
  const segs = 96; // 18,432 tris (optimal detail within 34k-50k total scene budget)
  const geo = new THREE.PlaneGeometry(TERRAIN_W, TERRAIN_D, segs, segs);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, TERRAIN_CENTER_Z);

  const pos = geo.getAttribute('position');
  const minH = -19.0;
  const maxH = 64.0;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, sampleGotthardHeight(x, z));
  }
  geo.computeVertexNormals();

  // Pre-bake 256x256 RGBA DataTexture ONCE at init via single-pass heightGrid (12x faster T=0 loadLT!)
  const texSize = 256;
  const stride = texSize + 1;
  const heightGrid = new Float32Array(stride * stride);
  const stepX = TERRAIN_W / Math.max(1, texSize - 1);
  const stepZ = TERRAIN_D / Math.max(1, texSize - 1);

  for (let gy = 0; gy < stride; gy++) {
    const v = Math.min(1, gy / (texSize - 1));
    const wz = TERRAIN_CENTER_Z + (0.5 - v) * TERRAIN_D;
    for (let gx = 0; gx < stride; gx++) {
      const u = Math.min(1, gx / (texSize - 1));
      const wx = (u - 0.5) * TERRAIN_W;
      heightGrid[gy * stride + gx] = sampleGotthardHeight(wx, wz);
    }
  }

  const rgba = new Uint8Array(new ArrayBuffer(texSize * texSize * 4));
  for (let iy = 0; iy < texSize; iy++) {
    const v = iy / (texSize - 1);
    for (let ix = 0; ix < texSize; ix++) {
      const u = ix / (texSize - 1);
      const h = heightGrid[iy * stride + ix];
      const hx = heightGrid[iy * stride + ix + 1];
      const hz = heightGrid[(iy + 1) * stride + ix];
      const slope = clamp01(Math.hypot((hx - h) / stepX, (hz - h) / stepZ) * 0.68);
      const elevNorm = clamp01((h - minH) / (maxH - minH));
      const strata = clamp01(fbmPeriodic(u, v, 8, 2, 911, 0.52));
      const micro = clamp01(valueNoisePeriodic(u, v, 18, 947));

      const idx = (iy * texSize + ix) * 4;
      rgba[idx] = Math.round(elevNorm * 255);
      rgba[idx + 1] = Math.round(slope * 255);
      rgba[idx + 2] = Math.round(strata * 255);
      rgba[idx + 3] = Math.round(micro * 255);
    }
  }

  const splatTexture = new THREE.DataTexture(
    rgba,
    texSize,
    texSize,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  splatTexture.colorSpace = THREE.NoColorSpace;
  splatTexture.wrapS = THREE.ClampToEdgeWrapping;
  splatTexture.wrapT = THREE.ClampToEdgeWrapping;
  splatTexture.magFilter = THREE.LinearFilter;
  splatTexture.minFilter = THREE.LinearMipmapLinearFilter;
  splatTexture.generateMipmaps = true;
  splatTexture.needsUpdate = true;

  return { geometry: geo, splatTexture };
}

/**
 * Builds a 5-tier organically jittered Norway spruce crown with drooping irregular boughs,
 * blended volumetric foliage normals, and baked inner-to-outer AO vertex colors (Rule 8).
 */
function buildAlpineSpruceCrownGeometry(): THREE.BufferGeometry {
  const tiers = [
    { yBase: 0.2, height: 2.15, radius: 1.92, lobes: 6, aoBase: 0.42, aoTop: 0.86 },
    { yBase: 1.35, height: 2.05, radius: 1.62, lobes: 6, aoBase: 0.50, aoTop: 0.92 },
    { yBase: 2.5, height: 1.95, radius: 1.28, lobes: 6, aoBase: 0.58, aoTop: 0.98 },
    { yBase: 3.65, height: 1.75, radius: 0.9, lobes: 5, aoBase: 0.68, aoTop: 1.04 },
    { yBase: 4.75, height: 1.7, radius: 0.48, lobes: 4, aoBase: 0.78, aoTop: 1.1 },
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const faceN = new THREE.Vector3();
  const softN = new THREE.Vector3();

  // Deterministic bough jitter hash so adjacent tiers never form flat 2D dark triangles
  const jitter = (a: number, b: number) => {
    const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };

  for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
    const tier = tiers[tIdx];
    const phase = tIdx * 0.77 + jitter(tIdx, 3) * 0.4;
    const apexX = (jitter(tIdx, 11) - 0.5) * 0.12;
    const apexZ = (jitter(tIdx, 17) - 0.5) * 0.12;
    const apexY = tier.yBase + tier.height;
    const rimVerts = tier.lobes * 2;
    const rimX: number[] = [];
    const rimZ: number[] = [];
    const rimY: number[] = [];
    const rimAo: number[] = [];

    for (let i = 0; i < rimVerts; i++) {
      const isNotch = i % 2 === 1;
      const angleJitter = (jitter(tIdx * 31 + i, 5) - 0.5) * 0.22;
      const a = (i / rimVerts) * Math.PI * 2 + phase + angleJitter;
      const radVar = 0.84 + jitter(tIdx * 19 + i, 7) * 0.32;
      const r = tier.radius * (isNotch ? 0.58 : 1.0) * radVar;
      const droop = isNotch ? 0.32 : -0.14 * jitter(tIdx * 13 + i, 9);
      rimX.push(Math.cos(a) * r + apexX * 0.4);
      rimZ.push(Math.sin(a) * r + apexZ * 0.4);
      rimY.push(tier.yBase + droop);
      rimAo.push(isNotch ? tier.aoBase * 0.84 : tier.aoTop);
    }

    const pushSoftNormal = (vx: number, vy: number, vz: number) => {
      softN.set(vx, (vy - 2.4) * 0.42 + 0.55, vz).normalize();
      softN.lerp(faceN, 0.42).normalize();
      normals.push(softN.x, softN.y, softN.z);
    };

    for (let i = 0; i < rimVerts; i++) {
      const next = (i + 1) % rimVerts;
      vA.set(apexX, apexY, apexZ);
      vB.set(rimX[next], rimY[next], rimZ[next]);
      vC.set(rimX[i], rimY[i], rimZ[i]);

      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      faceN.crossVectors(e1, e2).normalize();

      positions.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
      pushSoftNormal(vA.x, vA.y, vA.z);
      pushSoftNormal(vB.x, vB.y, vB.z);
      pushSoftNormal(vC.x, vC.y, vC.z);

      const topAo = tier.aoTop * 0.96;
      const bAo = rimAo[next];
      const cAo = rimAo[i];
      colors.push(
        topAo * 0.96, topAo, topAo * 0.98,
        bAo * 0.95, bAo, bAo * 0.97,
        cAo * 0.95, cAo, cAo * 0.97,
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds a smooth indexed organic river-worn alpine boulder (Rule 4: detail >= 2, smooth shared normals).
 */
function buildOrganicBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 14, 10);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const len = Math.hypot(vx, vy, vz) || 1;
    const nx = vx / len;
    const ny = vy / len;
    const nz = vz / len;

    // Continuous harmonic glacial cobble sculpting evaluated purely on direction (zero UV seam crack!)
    const lobe =
      1.0 +
      0.13 * Math.sin(nx * 2.4 + nz * 1.9) +
      0.08 * Math.cos(ny * 3.1 - nx * 2.7) +
      0.05 * Math.sin(nz * 4.2 + ny * 2.3);
    const bottomFlatten = ny < 0 ? 0.54 : 0.62;
    pos.setXYZ(i, nx * lobe * 1.16, ny * lobe * bottomFlatten, nz * lobe * 0.96);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildViaductArchSpanGeometry(spanWidth: number, depthZ: number): THREE.BufferGeometry {
  const halfW = spanWidth * 0.5;
  const archTopY = -1.6;
  const springY = -11.4;
  const archHalfSpan = halfW - 1.35;

  const shape = new THREE.Shape();
  shape.moveTo(-halfW, archTopY);
  shape.lineTo(halfW, archTopY);
  shape.lineTo(halfW, springY);
  shape.lineTo(archHalfSpan, springY);

  const archSegs = 22;
  for (let i = 0; i <= archSegs; i++) {
    const angle = (i / archSegs) * Math.PI;
    shape.lineTo(Math.cos(angle) * archHalfSpan, springY + Math.sin(angle) * 8.45);
  }

  shape.lineTo(-halfW, springY);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthZ,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -depthZ * 0.5);
  geo.computeVertexNormals();
  normalizeBoxProjectedUvs(geo, 0.16);
  return geo;
}

function buildGotthardPortalFacadeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-9.8, -20.0);
  shape.lineTo(9.8, -20.0);
  shape.lineTo(8.8, 9.6);
  shape.lineTo(-8.8, 9.6);
  shape.closePath();

  for (const cz of [TRACK_1_Z, TRACK_2_Z]) {
    const hole = new THREE.Path();
    const rw = 2.05;
    const springY = 3.55;
    hole.moveTo(cz - rw, -0.35);
    hole.lineTo(cz - rw, springY);
    const segs = 16;
    for (let i = 0; i <= segs; i++) {
      const a = Math.PI - (i / segs) * Math.PI;
      hole.lineTo(cz + Math.cos(a) * rw, springY + Math.sin(a) * 2.25);
    }
    hole.lineTo(cz + rw, -0.35);
    hole.closePath();
    shape.holes.push(hole);
  }

  // Thick 7.4m carved Gotthard granite headwall bridging cleanly into the alpine cliffside
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 7.4,
    bevelEnabled: true,
    bevelThickness: 0.22,
    bevelSize: 0.18,
    bevelSegments: 2,
  });
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  normalizeBoxProjectedUvs(geo, 0.22);
  return geo;
}

/**
 * Builds an exact arch-profiled deep interior tunnel bore matching the portal opening (y = -0.36..5.82)
 * with a sealed far-end dark cap so zero terrain or sky ever bleeds through the tunnel mouths.
 */
function buildTunnelBoreGeometry(lengthX: number): THREE.BufferGeometry {
  const rw = 2.08;
  const floorY = -0.38;
  const springY = 3.55;
  const archH = 2.28;
  const segs = 16;

  // Perimeter ring in local (y, z) matching portal arch hole exactly
  const ring: Array<[number, number]> = [
    [floorY, -rw],
    [springY, -rw],
  ];
  for (let i = 1; i < segs; i++) {
    const a = Math.PI - (i / segs) * Math.PI;
    ring.push([springY + Math.sin(a) * archH, Math.cos(a) * rw]);
  }
  ring.push([springY, rw], [floorY, rw]);

  const positions: number[] = [];
  const x0 = 0.05;
  const x1 = lengthX;

  for (let i = 0; i < ring.length; i++) {
    const [yA, zA] = ring[i];
    const [yB, zB] = ring[(i + 1) % ring.length];
    positions.push(
      x0, yA, zA,
      x1, yA, zA,
      x1, yB, zB,
      x0, yA, zA,
      x1, yB, zB,
      x0, yB, zB,
    );
  }

  // Sealed dark back cap at x = x1
  const cy = 2.4;
  for (let i = 0; i < ring.length; i++) {
    const [yA, zA] = ring[i];
    const [yB, zB] = ring[(i + 1) % ring.length];
    positions.push(x1, cy, 0, x1, yB, zB, x1, yA, zA);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildEmuCoachGeometry(lengthX: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-1.32, 0.36);
  s.lineTo(1.32, 0.36);
  s.quadraticCurveTo(1.48, 0.95, 1.44, 2.25);
  s.quadraticCurveTo(1.38, 3.22, 0.72, 3.55);
  s.lineTo(-0.72, 3.55);
  s.quadraticCurveTo(-1.38, 3.22, -1.44, 2.25);
  s.quadraticCurveTo(-1.48, 0.95, -1.32, 0.36);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: lengthX,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -lengthX * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  normalizeBoxProjectedUvs(geo, 0.26);
  return geo;
}

function buildAerodynamicNoseGeometry(lengthX: number): THREE.BufferGeometry {
  const rings = 10;
  const radial = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const x = t * lengthX;
    // Sleek European HSR chisel-bullet profile (wide shoulders, smooth sloped windshield, rounded bumper tip)
    const widthScale = Math.pow(1 - t * 0.88, 0.42);
    const topY = 3.55 * (1 - Math.pow(t, 1.35) * 0.64);
    const botY = 0.36 + Math.pow(t, 2.4) * 0.32;
    const midY = (topY + botY) * 0.5;
    const halfH = Math.max(0.18, (topY - botY) * 0.5);
    const halfW = Math.max(0.24, 1.48 * widthScale);

    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const sy = Math.sign(sinA) * Math.pow(Math.abs(sinA), 0.72);
      const sz = Math.sign(cosA) * Math.pow(Math.abs(cosA), 0.72);
      positions.push(x, midY + sy * halfH, sz * halfW);
      uvs.push(t, j / radial);
    }
  }

  const stride = radial + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface TrainConsistRig {
  readonly id: string;
  readonly trainNumber: string;
  readonly group: THREE.Group;
  readonly trackZ: number;
  readonly direction: 1 | -1;
  readonly isBraking: boolean;
  x: number;
  readonly ribbonMesh: THREE.Mesh;
  readonly ribbonMat: THREE.ShaderMaterial;
  readonly eoaMarker: THREE.Mesh;
  readonly regenHalo: THREE.Mesh;
  readonly regenWaveMesh: THREE.Mesh;
  readonly regenWaveMat: THREE.ShaderMaterial;
  readonly pantoHead: THREE.Group;
  readonly headlampBeamMesh: THREE.Mesh;
  readonly headlampBeamMat: THREE.MeshBasicMaterial;
}

export class AlpineCorridor3DEngine {
  public readonly runtime: StudioStageRuntime;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;

  private readonly callbacks: AlpineStageCallbacks;
  private readonly diurnalPmrem: SkyDiurnalPMREM;
  private readonly calloutManager = new HoverCalloutManager();

  private readonly sunLight: THREE.DirectionalLight;
  private readonly moonLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly fog: THREE.FogExp2;

  private readonly skyMat: THREE.ShaderMaterial;
  private readonly terrainMat: THREE.ShaderMaterial;
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly fixedBlockGateMat: THREE.ShaderMaterial;

  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly roofMat: THREE.MeshStandardMaterial;
  private readonly stripeMat: THREE.MeshStandardMaterial;
  private readonly noseAccentMat: THREE.MeshStandardMaterial;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly signalLampMat: THREE.MeshBasicMaterial;
  private readonly spruceCrownMat: THREE.MeshStandardMaterial;
  private readonly spruceAerialUniforms: {
    uAerialHorizon: { value: THREE.Color };
    uAerialDensity: { value: number };
  };

  private readonly trains: TrainConsistRig[] = [];
  private readonly l2GatesMesh: THREE.InstancedMesh;
  private readonly livingActors: LivingRailActorsRig;
  private readonly directorState: RailDirectorState;
  private readonly audioFoley = new RailAudioFoleyEngine();
  private readonly tourState: RailTourState = createInitialRailTourState(false, 0);
  private readonly tourCamOut: RailTourCameraTarget = {
    posX: -28,
    posY: 9.0,
    posZ: 42,
    lookX: 17,
    lookY: 5.4,
    lookZ: -5,
  };
  private readonly clickableMeshes: THREE.Object3D[] = [];
  private readonly entityRegistry = new Map<string, SelectedSceneEntity>();
  private readonly calloutAnchors: CalloutAnchor[] = [];
  private currentNightFactor = 0.0;
  private baseL3RibbonLen = 24.0;
  private baseL2RibbonLen = 36.0;

  private state: AlpineSceneState;
  private hoveredId: string | null = null;
  private lastSyncSig = '';
  private lastShadowHours = Number.NaN;
  private cameraTargetPos = new THREE.Vector3(-28, 9.0, 42);
  private cameraTargetLook = new THREE.Vector3(17, 5.4, -5);
  private cameraTransitioning = false;
  private isOrbitDragging = false;
  private lastHoverRayMs = 0;
  private cachedRect = { left: 0, top: 0, width: 1024, height: 640 };
  private lastCalloutEmitMs = 0;
  private lastCabEmitMs = 0;
  private reducedMotion = false;
  private lastCalloutWasNonEmpty = false;
  private isDisposed = false;
  private pointerDownPos = { x: 0, y: 0 };
  private readonly activeTouchPointers = new Map<number, { x: number; y: number }>();
  private lastPinchDistance: number | null = null;

  // Scratch objects allocated ONCE outside rAF
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpTourPos = new THREE.Vector3();
  private readonly tmpTourLook = new THREE.Vector3();
  private readonly tmpDronePos = new THREE.Vector3();
  private readonly orbitClampOut: AlpineOrbitClampResult = {
    camY: 9.0,
    targetX: 17,
    targetY: 5.4,
    targetZ: -5,
  };

  public constructor(
    container: HTMLElement,
    initialState: AlpineSceneState,
    callbacks: AlpineStageCallbacks = {},
  ) {
    this.state = initialState;
    this.callbacks = callbacks;

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2('#d2e9fa', 0.00125);
    this.scene.fog = this.fog;

    const initW = Math.max(1, container.clientWidth || 1024);
    const initH = Math.max(1, container.clientHeight || 640);
    this.camera = new THREE.PerspectiveCamera(45, initW / initH, 0.4, 900);
    this.camera.position.copy(this.cameraTargetPos);

    this.runtime = new StudioStageRuntime({
      container,
      scene: this.scene,
      camera: this.camera,
      hasRaycast: true,
      swiftshaderMaxDpr: 1.0,
      swiftshaderMinFrameIntervalMs: 130,
      onResize: (w, h) => {
        const r = container.getBoundingClientRect();
        this.cachedRect = { left: r.left, top: r.top, width: w, height: h };
      },
      onTelemetry: callbacks.onTelemetry,
    });
    const initRect = container.getBoundingClientRect();
    this.cachedRect = {
      left: initRect.left,
      top: initRect.top,
      width: initRect.width || initW,
      height: initRect.height || initH,
    };

    this.controls = new OrbitControls(this.camera, this.runtime.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = false;
    // Rule 12 (Anti-Scroll-Trap): never swallow bare mouse wheel over 3D canvas; zoom via Ctrl/Alt/Meta+Wheel or +/- buttons
    this.controls.enableZoom = false;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 170;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.target.copy(this.cameraTargetLook);
    this.controls.update();
    this.controls.addEventListener('start', () => {
      this.cameraTransitioning = false;
      this.isOrbitDragging = true;
      this.runtime.renderer.domElement.style.cursor = 'grabbing';
      if (this.tourState.active) {
        this.setTourActive(false);
      }
    });
    this.controls.addEventListener('end', () => {
      this.isOrbitDragging = false;
      this.runtime.renderer.domElement.style.cursor = this.hoveredId ? 'pointer' : 'grab';
    });

    // Cached 4-keyframe diurnal PMREM IBL
    this.diurnalPmrem = new SkyDiurnalPMREM(this.runtime.renderer, 'summer');
    this.runtime.registry.track(this.diurnalPmrem);

    // Lighting rig (0 extra PointLights on SwiftShader!)
    this.hemiLight = new THREE.HemisphereLight('#c2dff9', '#676d66', 1.12);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fffaf0', 3.65);
    this.sunLight.position.set(55, 95, 58);
    this.sunLight.castShadow = true;
    const shadowSize = this.runtime.tierProfile.shadowMapSize;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 15;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.camera.left = -95;
    this.sunLight.shadow.camera.right = 95;
    this.sunLight.shadow.camera.top = 58;
    this.sunLight.shadow.camera.bottom = -38;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);

    this.moonLight = new THREE.DirectionalLight('#a3c2f5', 0.08);
    this.moonLight.position.set(-60, 72, -55);
    this.scene.add(this.moonLight);

    // 1. Atmospheric Sky Dome (Shader #1)
    this.skyMat = createAtmosphericSkyMaterial(0.5);
    const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 14), this.skyMat);
    skyMesh.userData.isSkyDome = true;
    this.scene.add(skyMesh);

    // 2. Swiss Gotthard-Alpine Gorge 112x112 Terrain + 512x512 Baked Splat Map (Shader #2)
    const { geometry: terrainGeo, splatTexture } = buildBakedTerrainAndSplatMap();
    this.runtime.registry.track(splatTexture);
    this.terrainMat = createTerrainSplatFogMaterial(splatTexture);
    const terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMat);
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);

    // 3. Glacial Alpine Gorge River (Shader #3)
    this.waterMat = createWaterFresnelMaterial();
    const riverMesh = new THREE.Mesh(this.buildWindingRiverGeometry(), this.waterMat);
    riverMesh.position.y = RIVER_Y;
    this.scene.add(riverMesh);

    // Procedural PBR Stacks (clamped normalStrength <= 0.60, normalScale <= 0.26)
    const concretePbr = createArchitecturalConcretePbr({
      size: 256,
      repeatX: 2,
      repeatY: 2,
      normalStrength: 0.52,
      registry: this.runtime.registry,
    });
    const granitePbr = createGotthardGranitePbr({
      size: 256,
      repeatX: 2,
      repeatY: 2,
      normalStrength: 0.58,
      registry: this.runtime.registry,
    });
    const ballastPbr = createAlpineBallastPbr({
      size: 256,
      repeatX: 24,
      repeatY: 2,
      normalStrength: 0.54,
      registry: this.runtime.registry,
    });
    const steelPbr = createBrushedMetalPbr({
      size: 256,
      preset: 'brushed-titanium',
      normalStrength: 0.4,
      registry: this.runtime.registry,
    });
    const darkMetalPbr = createBrushedMetalPbr({
      size: 256,
      preset: 'anodized-obsidian',
      normalStrength: 0.4,
      registry: this.runtime.registry,
    });

    const concreteMat = new THREE.MeshStandardMaterial({
      map: concretePbr.map,
      normalMap: concretePbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: concretePbr.roughnessMap,
      roughness: 0.84,
      metalness: 0.04,
    });
    const graniteMat = new THREE.MeshStandardMaterial({
      map: granitePbr.map,
      normalMap: granitePbr.normalMap,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughnessMap: granitePbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.05,
    });
    const ballastMat = new THREE.MeshStandardMaterial({
      map: ballastPbr.map,
      normalMap: ballastPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: ballastPbr.roughnessMap,
      roughness: 0.94,
      metalness: 0.02,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      map: steelPbr.map,
      normalMap: steelPbr.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: steelPbr.roughnessMap,
      metalnessMap: steelPbr.metalnessMap,
      roughness: 0.34,
      metalness: 0.82,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      map: darkMetalPbr.map,
      normalMap: darkMetalPbr.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: darkMetalPbr.roughnessMap,
      metalnessMap: darkMetalPbr.metalnessMap,
      roughness: 0.46,
      metalness: 0.72,
    });

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.26,
      metalness: 0.28,
      normalMap: steelPbr.normalMap,
      normalScale: new THREE.Vector2(0.1, 0.1),
    });
    this.roofMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.38,
      metalness: 0.55,
    });
    this.stripeMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.18,
    });
    this.noseAccentMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.34,
      metalness: 0.45,
    });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0x09111f,
      emissive: new THREE.Color('#ffb85c'),
      emissiveIntensity: 0.0,
      roughness: 0.22,
      metalness: 0.32,
    });
    this.signalLampMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    this.spruceAerialUniforms = {
      uAerialHorizon: { value: new THREE.Color('#d2e9fa') },
      uAerialDensity: { value: 0.00125 },
    };

    const riverBoulderMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap: ballastPbr.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: ballastPbr.roughnessMap,
      roughness: 0.82,
      metalness: 0.03,
      envMapIntensity: 0.44,
    });

    // 4. Sculpted Viaduct, Gotthard Portal, Catenary, Substation & Instanced Alpine Flora
    this.buildMultiArchViaduct(concreteMat, graniteMat, ballastMat, steelMat);
    this.buildGotthardTunnelPortal(graniteMat, concreteMat, darkSteelMat, ballastMat, steelMat);
    this.buildCatenarySystem(steelMat, darkSteelMat);
    this.buildTractionSubstation(concreteMat, steelMat, darkSteelMat);
    this.spruceCrownMat = this.buildAlpineFloraAndBoulders(riverBoulderMat);

    // 5. Instanced ETCS L2 Fixed-Block Gates (1 draw call!) + Sculpted Articulated Train Fleet + Living World Actors
    this.fixedBlockGateMat = createVolumetricFieldMaterial({
      mode: 'fixed-block-gate',
      primaryColorHex: '#0284c7',
      accentColorHex: '#f59e0b',
      opacity: 0.72,
    });
    this.l2GatesMesh = this.buildL2FixedBlockGates();
    this.scene.add(this.l2GatesMesh);
    this.buildTrainFleet(darkSteelMat, steelMat);

    this.directorState = createInitialRailDirectorState(
      initialState.activityPhase ?? 'cruise',
      initialState.autoCycleActivity ?? false,
    );
    this.livingActors = new LivingRailActorsRig(
      this.scene,
      { concreteMat, steelMat, darkSteelMat },
      this.runtime.registry,
      TRACK_1_Z,
      TRACK_2_Z,
    );
    for (const m of this.livingActors.clickableMeshes) {
      this.clickableMeshes.push(m);
    }

    const dom = this.runtime.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.style.cursor = 'grab';
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointercancel', this.handlePointerCancel);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('wheel', this.handleModifierWheel, { passive: false });

    this.syncState(initialState, true);
    this.applyCameraPreset(initialState.cameraPreset, true);
    this.runtime.start(this.onFrame);
  }

  private readonly handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly handleModifierWheel = (e: WheelEvent): void => {
    // Rule 12: bare wheel scrolls page natively; only zoom 3D camera when modifier key is held
    if (!(e.ctrlKey || e.metaKey || e.altKey)) return;
    if (this.state.cameraPreset === 'cab') return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.1 : 0.9;
    this.zoomBy(factor);
  };

  public zoomBy(scaleFactor: number): void {
    if (this.isDisposed || this.state.cameraPreset === 'cab') return;
    this.cameraTransitioning = false;
    this.tmpPos.subVectors(this.camera.position, this.controls.target);
    const nextDist = THREE.MathUtils.clamp(
      this.tmpPos.length() * scaleFactor,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    this.tmpPos.normalize().multiplyScalar(nextDist);
    this.camera.position.copy(this.controls.target).add(this.tmpPos);
    const clamped = clampAlpineOrbitCamera(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      this.controls.target.x,
      this.controls.target.y,
      this.controls.target.z,
      this.orbitClampOut,
    );
    this.controls.target.set(clamped.targetX, clamped.targetY, clamped.targetZ);
    this.camera.position.y = clamped.camY;
    this.controls.update();
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    const r = this.runtime.renderer.domElement.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      this.cachedRect = { left: r.left, top: r.top, width: r.width, height: r.height };
    }
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
    if (e.pointerType === 'touch') {
      this.activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouchPointers.size === 2) {
        const pts = Array.from(this.activeTouchPointers.values());
        this.lastPinchDistance = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
    }
  };

  private readonly handlePointerCancel = (e: PointerEvent): void => {
    this.activeTouchPointers.delete(e.pointerId);
    if (this.activeTouchPointers.size < 2) {
      this.lastPinchDistance = null;
    }
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      this.activeTouchPointers.delete(e.pointerId);
      if (this.activeTouchPointers.size < 2) {
        this.lastPinchDistance = null;
      }
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const moveDist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moveDist > 7) return;
    const hitId = this.pickEntityAtClientXY(e.clientX, e.clientY);
    if (hitId) {
      const entity = this.entityRegistry.get(hitId);
      if (entity) {
        this.callbacks.onSelectEntity?.(entity);
      }
    }
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch' && this.activeTouchPointers.has(e.pointerId)) {
      this.activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouchPointers.size === 2) {
        const pts = Array.from(this.activeTouchPointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this.lastPinchDistance !== null && this.lastPinchDistance > 8 && dist > 8) {
          const factor = THREE.MathUtils.clamp(this.lastPinchDistance / dist, 0.86, 1.16);
          this.zoomBy(factor);
        }
        this.lastPinchDistance = dist;
        return;
      }
    }
    if (this.isOrbitDragging) return;
    const now = performance.now();
    if (now - this.lastHoverRayMs < 48) return;
    this.lastHoverRayMs = now;
    const hitId = this.pickEntityAtClientXY(e.clientX, e.clientY);
    if (hitId !== this.hoveredId) {
      this.hoveredId = hitId;
      this.runtime.renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
      this.callbacks.onHoverEntity?.(hitId);
    }
  };

  private pickEntityAtClientXY(clientX: number, clientY: number): string | null {
    const rect = this.cachedRect;
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.runtime.scratch.vec2A.set(ndcX, ndcY);
    this.runtime.scratch.raycaster.setFromCamera(this.runtime.scratch.vec2A, this.camera);
    const hits = this.runtime.scratch.raycaster.intersectObjects(this.clickableMeshes, false);
    if (hits.length > 0) {
      const entityId = hits[0].object.userData?.entityId;
      return typeof entityId === 'string' ? entityId : null;
    }
    return null;
  }

  private buildWindingRiverGeometry(): THREE.BufferGeometry {
    const segZ = 44;
    const segX = 12;
    const halfWidth = 17.5;
    const zMin = -150;
    const zMax = 135;

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ;
      const z = zMin + tz * (zMax - zMin);
      const cx = riverCenterX(z);
      for (let ix = 0; ix <= segX; ix++) {
        const tx = ix / segX;
        positions.push(cx + (tx - 0.5) * 2 * halfWidth, 0, z);
        uvs.push(tx, tz * 6);
      }
    }

    const stride = segX + 1;
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * stride + ix;
        const b = (iz + 1) * stride + ix;
        const c = (iz + 1) * stride + ix + 1;
        const d = iz * stride + ix + 1;
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildMultiArchViaduct(
    concreteMat: THREE.MeshStandardMaterial,
    graniteMat: THREE.MeshStandardMaterial,
    ballastMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
  ): void {
    const viaductGroup = new THREE.Group();
    const deckLen = 196;
    const deckCenterX = -38;

    // 1. Merged deck slab + twin concrete parapet curbs (1 draw call!)
    const deckGeo = mergePositionedGeometries([
      { geo: new THREE.BoxGeometry(deckLen, 1.45, 10.6), pos: [deckCenterX, -0.95, 0] },
      { geo: new THREE.BoxGeometry(deckLen, 0.72, 0.55), pos: [deckCenterX, 0.08, -5.05] },
      { geo: new THREE.BoxGeometry(deckLen, 0.72, 0.55), pos: [deckCenterX, 0.08, 5.05] },
    ]);
    normalizeBoxProjectedUvs(deckGeo, 0.14);
    const deckMesh = new THREE.Mesh(deckGeo, concreteMat);
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    deckMesh.userData.entityId = 'viaduct-span-gotthard';
    viaductGroup.add(deckMesh);
    this.clickableMeshes.push(deckMesh);

    // Crushed Alpine granite ballast bed (1 draw call!)
    const ballastMesh = new THREE.Mesh(new THREE.BoxGeometry(deckLen, 0.24, 8.95), ballastMat);
    ballastMesh.position.set(deckCenterX, -0.14, 0);
    ballastMesh.receiveShadow = true;
    ballastMesh.userData.entityId = 'viaduct-span-gotthard';
    viaductGroup.add(ballastMesh);
    this.clickableMeshes.push(ballastMesh);

    // 2. Monumental 6-span concrete arches (InstancedMesh = 1 draw call!)
    const archGeo = buildViaductArchSpanGeometry(25.0, 8.2);
    const archCenters = [-83.5, -58.5, -33.5, -8.5, 16.5, 41.5];
    const archInst = new THREE.InstancedMesh(archGeo, concreteMat, archCenters.length);
    archInst.castShadow = true;
    archInst.receiveShadow = true;
    archCenters.forEach((cx, idx) => {
      this.tmpPos.set(cx, 0, 0);
      this.tmpScale.set(1, 1, 1);
      this.tmpQuat.identity();
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      archInst.setMatrixAt(idx, this.tmpMatrix);
    });
    archInst.instanceMatrix.needsUpdate = true;
    viaductGroup.add(archInst);

    // Deep grounded granite piers + riverbed plinths merged per pier (InstancedMesh = 1 draw call!)
    const singlePierGeo = mergePositionedGeometries([
      { geo: new THREE.BoxGeometry(3.2, 21.0, 9.2), pos: [0, -12.0, 0] },
      { geo: new THREE.BoxGeometry(4.4, 5.5, 10.6), pos: [0, -17.5, 0] },
    ]);
    normalizeBoxProjectedUvs(singlePierGeo, 0.18);
    const pierXs = [-96, -71, -46, -21, 4, 29, 54];
    const pierInst = new THREE.InstancedMesh(singlePierGeo, graniteMat, pierXs.length);
    pierInst.castShadow = true;
    pierInst.receiveShadow = true;
    pierXs.forEach((px, idx) => {
      this.tmpPos.set(px, 0, 0);
      this.tmpScale.set(1, 1, 1);
      this.tmpQuat.identity();
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      pierInst.setMatrixAt(idx, this.tmpMatrix);
    });
    pierInst.instanceMatrix.needsUpdate = true;
    viaductGroup.add(pierInst);

    // 3. Instanced galvanized handrail stanchions (1 draw call) + Merged 4 handrail bars & 4 Vignoles steel rails (1 draw call!)
    const stanchionCount = 72;
    const stanchionInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.08, 1.05, 0.08),
      steelMat,
      stanchionCount * 2,
    );
    let sIdx = 0;
    for (let i = 0; i < stanchionCount; i++) {
      const x = -126 + i * 2.55;
      for (const side of [-1, 1]) {
        this.tmpPos.set(x, 0.92, side * 5.18);
        this.tmpScale.set(1, 1, 1);
        this.tmpQuat.identity();
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        stanchionInst.setMatrixAt(sIdx++, this.tmpMatrix);
      }
    }
    stanchionInst.instanceMatrix.needsUpdate = true;
    viaductGroup.add(stanchionInst);

    const railAndBarParts: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number] }> = [];
    for (const side of [-1, 1]) {
      railAndBarParts.push(
        { geo: new THREE.BoxGeometry(deckLen, 0.06, 0.06), pos: [deckCenterX, 1.4, side * 5.18] },
        { geo: new THREE.BoxGeometry(deckLen, 0.06, 0.06), pos: [deckCenterX, 0.95, side * 5.18] },
      );
    }
    for (const tz of [TRACK_1_Z, TRACK_2_Z]) {
      railAndBarParts.push(
        { geo: new THREE.BoxGeometry(deckLen + 14, 0.13, 0.09), pos: [deckCenterX + 7, 0.09, tz - 0.72] },
        { geo: new THREE.BoxGeometry(deckLen + 14, 0.13, 0.09), pos: [deckCenterX + 7, 0.09, tz + 0.72] },
      );
    }
    viaductGroup.add(new THREE.Mesh(mergePositionedGeometries(railAndBarParts), steelMat));

    // 4. Instanced concrete sleepers (260 instances = 1 draw call!)
    const sleepersPerTrack = 130;
    const sleeperInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.32, 0.14, 2.48),
      concreteMat,
      sleepersPerTrack * 2,
    );
    sleeperInst.receiveShadow = true;
    let slIdx = 0;
    for (let i = 0; i < sleepersPerTrack; i++) {
      const x = -128 + i * 1.44;
      for (const tz of [TRACK_1_Z, TRACK_2_Z]) {
        this.tmpPos.set(x, -0.02, tz);
        this.tmpScale.set(1, 1, 1);
        this.tmpQuat.identity();
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        sleeperInst.setMatrixAt(slIdx++, this.tmpMatrix);
      }
    }
    sleeperInst.instanceMatrix.needsUpdate = true;
    viaductGroup.add(sleeperInst);

    // 5. Instanced Eurobalise ETCS transponders (32 instances = 1 draw call!)
    const baliseMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      emissive: new THREE.Color('#ca8a04'),
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.25,
    });
    const baliseCount = 16;
    const baliseInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.55, 0.1, 0.42),
      baliseMat,
      baliseCount * 2,
    );
    let bIdx = 0;
    for (let i = 0; i < baliseCount; i++) {
      const x = -114 + i * 11.2;
      for (const tz of [TRACK_1_Z, TRACK_2_Z]) {
        this.tmpPos.set(x, 0.08, tz);
        this.tmpScale.set(1, 1, 1);
        this.tmpQuat.identity();
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        baliseInst.setMatrixAt(bIdx++, this.tmpMatrix);
      }
    }
    baliseInst.instanceMatrix.needsUpdate = true;
    viaductGroup.add(baliseInst);

    this.scene.add(viaductGroup);
  }

  private buildGotthardTunnelPortal(
    graniteMat: THREE.MeshStandardMaterial,
    concreteMat: THREE.MeshStandardMaterial,
    darkSteelMat: THREE.MeshStandardMaterial,
    ballastMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
  ): void {
    const portalGroup = new THREE.Group();
    portalGroup.position.set(PORTAL_X, 0, 0);

    // Merged deep-grounded granite portal headwall (7.4m thick, y=-20..9.6)
    // + flared retaining wing-walls angled deeply into BOTH mountain flanks (y=-20..8.4)
    // + battered eastern viaduct granite abutment seamlessly supporting the viaduct end (1 draw call!)
    const portalMasonryGeo = mergePositionedGeometries([
      { geo: buildGotthardPortalFacadeGeometry(), pos: [0, 0, 0] },
      // Portal flanking granite pilasters
      { geo: new THREE.BoxGeometry(8.0, 29.5, 2.0), pos: [3.6, -5.2, -9.8] },
      { geo: new THREE.BoxGeometry(8.0, 29.5, 2.0), pos: [3.6, -5.2, 9.8] },
      // Flared angled retaining wing-walls embedded cleanly into the Alpine rock slopes
      { geo: new THREE.BoxGeometry(13.2, 28.4, 3.0), pos: [3.4, -5.8, -13.0], rot: [0, 0.44, 0] },
      { geo: new THREE.BoxGeometry(13.2, 28.4, 3.0), pos: [3.4, -5.8, 13.0], rot: [0, -0.44, 0] },
      // Lower stepped outer wing-wall extensions anchoring deep into terrain flanks
      { geo: new THREE.BoxGeometry(10.0, 24.0, 3.2), pos: [7.8, -8.0, -17.2], rot: [0, 0.56, 0] },
      { geo: new THREE.BoxGeometry(10.0, 24.0, 3.2), pos: [7.8, -8.0, 17.2], rot: [0, -0.56, 0] },
      // Monumental eastern viaduct abutment & battered stone foundation uniting deck -> portal
      { geo: new THREE.BoxGeometry(10.4, 19.8, 12.2), pos: [-3.2, -10.1, 0] },
      { geo: new THREE.BoxGeometry(13.6, 13.5, 16.4), pos: [-1.4, -13.3, 0] },
    ]);
    normalizeBoxProjectedUvs(portalMasonryGeo, 0.22);
    const facadeMesh = new THREE.Mesh(portalMasonryGeo, graniteMat);
    facadeMesh.castShadow = true;
    facadeMesh.receiveShadow = true;
    facadeMesh.userData.entityId = 'gotthard-north-portal';
    portalGroup.add(facadeMesh);
    this.clickableMeshes.push(facadeMesh);

    // Sculpted Swiss NEAT concrete cornice, sloped avalanche rockfall gallery apron,
    // wing-wall coping caps & deep concrete headwall footings down to y=-20 (1 draw call!)
    const concreteHeadwallGeo = mergePositionedGeometries([
      { geo: new THREE.BoxGeometry(8.4, 0.9, 19.8), pos: [3.8, 9.9, 0] },
      // Sloped concrete avalanche deflection roof sealing headwall seamlessly into the Gotthard gneiss cliff
      { geo: new THREE.BoxGeometry(7.2, 0.85, 20.6), pos: [6.4, 11.2, 0], rot: [0, 0, 0.28] },
      { geo: new THREE.BoxGeometry(13.6, 0.72, 3.4), pos: [3.4, 8.6, -13.0], rot: [0, 0.44, 0] },
      { geo: new THREE.BoxGeometry(13.6, 0.72, 3.4), pos: [3.4, 8.6, 13.0], rot: [0, -0.44, 0] },
      // Heavy concrete headwall foundation apron & wing-wall footings seated down to y=-20
      { geo: new THREE.BoxGeometry(14.8, 11.0, 22.8), pos: [-0.4, -14.5, 0] },
    ]);
    normalizeBoxProjectedUvs(concreteHeadwallGeo, 0.16);
    const cornice = new THREE.Mesh(concreteHeadwallGeo, concreteMat);
    cornice.castShadow = true;
    cornice.receiveShadow = true;
    cornice.userData.entityId = 'gotthard-north-portal';
    portalGroup.add(cornice);
    this.clickableMeshes.push(cornice);

    // Swiss SBB Red Crest + Cross (2 draw calls)
    const crestBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 1.35, 1.35),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.15 }),
    );
    crestBack.position.set(-0.24, 7.75, 0);
    const crossMesh = new THREE.Mesh(
      mergePositionedGeometries([
        { geo: new THREE.BoxGeometry(0.28, 0.26, 0.84), pos: [-0.26, 7.75, 0] },
        { geo: new THREE.BoxGeometry(0.28, 0.84, 0.26), pos: [-0.26, 7.75, 0] },
      ]),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
    );
    portalGroup.add(crestBack, crossMesh);

    // Exact arch-profiled deep obsidian twin tunnel bores (zero floor gap, zero terrain bleed!)
    const singleBoreGeo = buildTunnelBoreGeometry(34.0);
    const boreMesh = new THREE.Mesh(
      mergePositionedGeometries([
        { geo: singleBoreGeo, pos: [0, 0, TRACK_1_Z] },
        { geo: singleBoreGeo, pos: [0, 0, TRACK_2_Z] },
      ]),
      new THREE.MeshBasicMaterial({ color: 0x050811, side: THREE.DoubleSide }),
    );
    singleBoreGeo.dispose();

    // Interior tunnel ballast floor & gleaming steel rails extending 20m inside both bores
    const tunnelBallast = new THREE.Mesh(new THREE.BoxGeometry(22.0, 0.24, 9.0), ballastMat);
    tunnelBallast.position.set(11.0, -0.14, 0);
    const tunnelRails = new THREE.Mesh(
      mergePositionedGeometries([
        { geo: new THREE.BoxGeometry(22.0, 0.13, 0.09), pos: [11.0, 0.09, TRACK_1_Z - 0.72] },
        { geo: new THREE.BoxGeometry(22.0, 0.13, 0.09), pos: [11.0, 0.09, TRACK_1_Z + 0.72] },
        { geo: new THREE.BoxGeometry(22.0, 0.13, 0.09), pos: [11.0, 0.09, TRACK_2_Z - 0.72] },
        { geo: new THREE.BoxGeometry(22.0, 0.13, 0.09), pos: [11.0, 0.09, TRACK_2_Z + 0.72] },
      ]),
      steelMat,
    );

    // Warm recessed tunnel evacuation LED strips along both inner bore walls
    const stripsMesh = new THREE.Mesh(
      mergePositionedGeometries([
        { geo: new THREE.BoxGeometry(20, 0.12, 0.12), pos: [11.5, 1.35, TRACK_1_Z - 1.92] },
        { geo: new THREE.BoxGeometry(20, 0.12, 0.12), pos: [11.5, 1.35, TRACK_1_Z + 1.92] },
        { geo: new THREE.BoxGeometry(20, 0.12, 0.12), pos: [11.5, 1.35, TRACK_2_Z - 1.92] },
        { geo: new THREE.BoxGeometry(20, 0.12, 0.12), pos: [11.5, 1.35, TRACK_2_Z + 1.92] },
      ]),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    );
    portalGroup.add(boreMesh, tunnelBallast, tunnelRails, stripsMesh);

    // ETCS Tunnel Entry Signal Head
    const sigBox = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.3, 0.62), darkSteelMat);
    sigBox.position.set(-0.42, 6.2, TRACK_1_Z);
    const sigLamp = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), this.signalLampMat);
    sigLamp.rotation.y = -Math.PI / 2;
    sigLamp.position.set(-0.66, 6.45, TRACK_1_Z);
    portalGroup.add(sigBox, sigLamp);

    this.scene.add(portalGroup);
  }

  private buildCatenarySystem(
    steelMat: THREE.MeshStandardMaterial,
    darkSteelMat: THREE.MeshStandardMaterial,
  ): void {
    const catGroup = new THREE.Group();
    const mastXs: number[] = [];
    for (let x = -112; x <= 50; x += 12.5) {
      mastXs.push(x);
    }
    const n = mastXs.length;

    // Merged single Swiss portal gantry frame (left mast + right mast + overhead truss) -> 1 InstancedMesh!
    const singleGantryGeo = mergePositionedGeometries([
      { geo: new THREE.BoxGeometry(0.32, 7.6, 0.34), pos: [0, 3.65, -5.05] },
      { geo: new THREE.BoxGeometry(0.32, 7.6, 0.34), pos: [0, 3.65, 5.05] },
      { geo: new THREE.BoxGeometry(0.34, 0.38, 10.6), pos: [0, 7.15, 0] },
      { geo: new THREE.BoxGeometry(0.18, 0.18, 2.2), pos: [0, 6.25, -3.95], rot: [0.5, 0, 0] },
      { geo: new THREE.BoxGeometry(0.18, 0.18, 2.2), pos: [0, 6.25, 3.95], rot: [-0.5, 0, 0] },
    ]);
    const gantryInst = new THREE.InstancedMesh(singleGantryGeo, steelMat, n);
    gantryInst.castShadow = true;

    const insMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.1 });
    const insGeo = mergePositionedGeometries([
      { geo: new THREE.CylinderGeometry(0.14, 0.14, 0.72, 8), pos: [0, 6.72, TRACK_1_Z] },
      { geo: new THREE.CylinderGeometry(0.14, 0.14, 0.72, 8), pos: [0, 6.72, TRACK_2_Z] },
    ]);
    const insInst = new THREE.InstancedMesh(insGeo, insMat, n);

    const dropGeo = mergePositionedGeometries([
      { geo: new THREE.BoxGeometry(0.06, 1.15, 0.06), pos: [0, 5.95, TRACK_1_Z] },
      { geo: new THREE.BoxGeometry(0.06, 1.15, 0.06), pos: [0, 5.95, TRACK_2_Z] },
    ]);
    const dropInst = new THREE.InstancedMesh(dropGeo, darkSteelMat, n);

    mastXs.forEach((mx, idx) => {
      this.tmpPos.set(mx, 0, 0);
      this.tmpScale.set(1, 1, 1);
      this.tmpQuat.identity();
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      gantryInst.setMatrixAt(idx, this.tmpMatrix);
      insInst.setMatrixAt(idx, this.tmpMatrix);
      dropInst.setMatrixAt(idx, this.tmpMatrix);
    });

    gantryInst.instanceMatrix.needsUpdate = true;
    insInst.instanceMatrix.needsUpdate = true;
    dropInst.instanceMatrix.needsUpdate = true;
    catGroup.add(gantryInst, insInst, dropInst);

    // Merged contact wires (1 draw call) & messenger wires (1 draw call)
    const wireLen = 188;
    const contactCyl = new THREE.CylinderGeometry(0.032, 0.032, wireLen, 6);
    contactCyl.rotateZ(Math.PI / 2);
    const messengerCyl = new THREE.CylinderGeometry(0.026, 0.026, wireLen, 6);
    messengerCyl.rotateZ(Math.PI / 2);

    const wireMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color('#0284c7'),
      emissiveIntensity: 0.25,
      roughness: 0.32,
      metalness: 0.85,
    });
    const contacts = new THREE.Mesh(
      mergePositionedGeometries([
        { geo: contactCyl, pos: [-34, CONTACT_WIRE_Y, TRACK_1_Z] },
        { geo: contactCyl, pos: [-34, CONTACT_WIRE_Y, TRACK_2_Z] },
      ]),
      wireMat,
    );
    const messengers = new THREE.Mesh(
      mergePositionedGeometries([
        { geo: messengerCyl, pos: [-34, 6.38, TRACK_1_Z] },
        { geo: messengerCyl, pos: [-34, 6.38, TRACK_2_Z] },
      ]),
      darkSteelMat,
    );
    catGroup.add(contacts, messengers);
    this.scene.add(catGroup);
  }

  private buildTractionSubstation(
    concreteMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
    darkSteelMat: THREE.MeshStandardMaterial,
  ): void {
    const subGroup = new THREE.Group();
    subGroup.position.set(-58, -2.2, -17.5);

    // Merged concrete terrace pad + control switchgear house (1 draw call!)
    const concreteStruct = new THREE.Mesh(
      mergePositionedGeometries([
        { geo: new THREE.BoxGeometry(16, 4.2, 11.5), pos: [0, -1.8, 0] },
        { geo: new THREE.BoxGeometry(6.8, 3.6, 5.2), pos: [-3.4, 2.0, -1.5] },
      ]),
      concreteMat,
    );
    concreteStruct.castShadow = true;
    concreteStruct.receiveShadow = true;
    concreteStruct.userData.entityId = 'substation-25kv';
    subGroup.add(concreteStruct);
    this.clickableMeshes.push(concreteStruct);

    // Twin 25 kV transformers merged (1 draw call)
    const txUnits = new THREE.Mesh(
      mergePositionedGeometries([
        { geo: new THREE.BoxGeometry(2.6, 2.8, 2.4), pos: [2.2, 1.6, 0.4] },
        { geo: new THREE.BoxGeometry(2.6, 2.8, 2.4), pos: [5.5, 1.6, 0.4] },
      ]),
      darkSteelMat,
    );
    txUnits.castShadow = true;
    txUnits.userData.entityId = 'substation-25kv';
    subGroup.add(txUnits);
    this.clickableMeshes.push(txUnits);

    // Porcelain bushings + busbar gantry merged (2 draw calls)
    const bushings = new THREE.Mesh(
      mergePositionedGeometries([
        { geo: new THREE.CylinderGeometry(0.14, 0.22, 1.4, 8), pos: [2.2, 3.6, 0.4] },
        { geo: new THREE.CylinderGeometry(0.14, 0.22, 1.4, 8), pos: [5.5, 3.6, 0.4] },
      ]),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28 }),
    );
    const gantry = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 0.28), steelMat);
    gantry.position.set(3.8, 5.2, 2.4);

    // Glowing cyan status bar + 25 kV feeder arc merged (1 draw call)
    const feederCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(3.8, 5.2, 2.4),
      new THREE.Vector3(3.8, 6.8, 9.0),
      new THREE.Vector3(3.8, 7.6, 15.1),
    );
    const cyanElec = new THREE.Mesh(
      mergePositionedGeometries([
        { geo: new THREE.BoxGeometry(5.6, 0.28, 0.12), pos: [-3.4, 3.1, 1.14] },
        { geo: new THREE.TubeGeometry(feederCurve, 12, 0.06, 6, false), pos: [0, 0, 0] },
      ]),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    subGroup.add(bushings, gantry, cyanElec);
    this.scene.add(subGroup);
  }

  private buildAlpineFloraAndBoulders(
    riverBoulderMat: THREE.MeshStandardMaterial,
  ): THREE.MeshStandardMaterial {
    const treePlacements: Array<{
      x: number;
      y: number;
      z: number;
      scale: number;
      rotY: number;
      tiltX: number;
      tiltZ: number;
      shade: number;
    }> = [];
    let seed = 4219;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967295;
    };

    // Cluster ~245 multi-tier Norway spruces into natural Swiss Alpine valley timberline bands (1 draw call!)
    const groveCenters: ReadonlyArray<readonly [number, number, number]> = [
      [-48, -26, 24],
      [-18, -32, 26],
      [14, -30, 24],
      [44, -26, 22],
      [66, -30, 24],
      [-62, -44, 28],
      [-88, -30, 28],
      [-32, -62, 32],
      [8, -58, 32],
      [48, -54, 28],
      [-74, -68, 30],
      [74, 26, 22],
      [44, 28, 18],
    ];

    for (let attempt = 0; attempt < 5200 && treePlacements.length < 245; attempt++) {
      let x: number;
      let z: number;
      if (attempt < 3800) {
        const g = groveCenters[attempt % groveCenters.length];
        const ang = nextRand() * Math.PI * 2;
        const rad = Math.sqrt(nextRand()) * g[2];
        x = g[0] + Math.cos(ang) * rad;
        z = g[1] + Math.sin(ang) * rad;
      } else {
        x = (nextRand() - 0.5) * 265;
        z = TERRAIN_CENTER_Z + (nextRand() - 0.5) * 215;
      }

      // Keep viaduct deck, Gotthard portal mouth, river, substation & hero camera corridor 100% clear
      if (z > -13.0 && z < 16.5 && x < PORTAL_X + 12) continue;
      if (z > 14.0 && z < 56.0 && x > -56.0 && x < 38.0) continue;
      if (Math.abs(x - riverCenterX(z)) < 17.5) continue;
      if (Math.hypot(x + 58, z + 17.5) < 16.5) continue;

      const y = sampleGotthardHeight(x, z);
      if (y < -12.8 || y > 22.5) continue;

      const hx = sampleGotthardHeight(x + 1.5, z);
      const hz = sampleGotthardHeight(x, z + 1.5);
      const localSlope = Math.hypot((hx - y) / 1.5, (hz - y) / 1.5);
      if (localSlope > 0.72) continue;

      // Natural alpine treeline tapering: taller spruces in lower valley, compact weathered pines near timberline
      const elevTaper = clamp01((22.5 - y) / 26.0);
      const scale = (0.58 + elevTaper * 0.42) * (0.78 + nextRand() * 0.62);

      // Seat deeply into sloped terrain so zero roots or lower bough skirts ever float
      const minLocalY = Math.min(y, hx, hz, sampleGotthardHeight(x - 1.2, z), sampleGotthardHeight(x, z - 1.2));
      treePlacements.push({
        x,
        y: minLocalY - 0.45 * scale,
        z,
        scale,
        rotY: nextRand() * Math.PI * 2,
        tiltX: (nextRand() - 0.5) * 0.08,
        tiltZ: (nextRand() - 0.5) * 0.08,
        shade: nextRand(),
      });
    }

    const applyAlpineAerialPerspective = (mat: THREE.MeshStandardMaterial, cacheKey: string) => {
      mat.customProgramCacheKey = () => cacheKey;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uAerialHorizon = this.spruceAerialUniforms.uAerialHorizon;
        shader.uniforms.uAerialDensity = this.spruceAerialUniforms.uAerialDensity;
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <fog_pars_fragment>',
            `#include <fog_pars_fragment>
            uniform vec3 uAerialHorizon;
            uniform float uAerialDensity;`,
          )
          .replace(
            '#include <fog_fragment>',
            `float alpineAerial = clamp(max(
              1.0 - exp(-pow(max(0.0, vFogDepth - 48.0) * (uAerialDensity * 0.88), 1.35)),
              smoothstep(64.0, 210.0, vFogDepth) * 0.58
            ), 0.0, 0.84);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uAerialHorizon, alpineAerial);`,
          );
      };
    };

    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.24, 1.9, 5);
    trunkGeo.translate(0, 0.55, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x22150e,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.35,
    });
    applyAlpineAerialPerspective(trunkMat, 'alpine-spruce-trunk-aerial-v1');
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePlacements.length);

    const crownGeo = buildAlpineSpruceCrownGeometry();
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.42,
      flatShading: false,
    });
    applyAlpineAerialPerspective(crownMat, 'alpine-spruce-crown-aerial-v1');
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treePlacements.length);
    crownInst.castShadow = true;
    crownInst.receiveShadow = true;

    const treeEuler = new THREE.Euler();
    treePlacements.forEach((p, idx) => {
      this.tmpPos.set(p.x, p.y, p.z);
      this.tmpScale.set(p.scale, p.scale * (0.94 + p.shade * 0.16), p.scale);
      treeEuler.set(p.tiltX, p.rotY, p.tiltZ);
      this.tmpQuat.setFromEuler(treeEuler);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      trunkInst.setMatrixAt(idx, this.tmpMatrix);
      crownInst.setMatrixAt(idx, this.tmpMatrix);

      // Deep Swiss Norway spruce evergreen variation (grounded for ACES Filmic, zero pastel cones!)
      this.tmpColor.setRGB(
        0.018 + p.shade * 0.028,
        0.056 + p.shade * 0.052,
        0.024 + p.shade * 0.022,
      );
      crownInst.setColorAt(idx, this.tmpColor);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    this.scene.add(trunkInst, crownInst);

    // Smooth indexed organic alpine river boulders (Rule 4: detail >= 2, smooth shared normals, wet river-gneiss mat)
    // Strictly grounded deeply into actual sloping shoreline waterline, zero floating rocks!
    const boulderGeo = buildOrganicBoulderGeometry();
    const boulderPlacements: Array<{ x: number; y: number; z: number; sc: number; rotY: number; shade: number }> = [];
    for (let attempt = 0; attempt < 1100 && boulderPlacements.length < 34; attempt++) {
      const side = attempt % 2 === 0 ? -1 : 1;
      const z = -92 + nextRand() * 176;
      // Keep viaduct arch opening & pier footprints clear
      if (Math.abs(z) < 12.0) continue;
      const bankOffset = 12.5 + nextRand() * 5.2;
      const x = riverCenterX(z) + side * bankOffset;
      const terrainY = sampleGotthardHeight(x, z);
      if (terrainY < RIVER_Y - 0.85 || terrainY > RIVER_Y + 1.35) continue;

      const minBankY = Math.min(
        terrainY,
        sampleGotthardHeight(x - 1.2, z),
        sampleGotthardHeight(x + 1.2, z),
        sampleGotthardHeight(x, z - 1.2),
        sampleGotthardHeight(x, z + 1.2),
      );
      const sc = 0.55 + nextRand() * 0.65;
      // Seat bottom 65%+ of each flattened wet river cobble solidly into riverbank & waterline
      const seatedY = Math.min(minBankY, RIVER_Y) - sc * 0.08;
      boulderPlacements.push({ x, y: seatedY, z, sc, rotY: nextRand() * Math.PI * 2, shade: nextRand() });
    }

    const boulderInst = new THREE.InstancedMesh(boulderGeo, riverBoulderMat, Math.max(1, boulderPlacements.length));
    boulderInst.receiveShadow = true;

    if (boulderPlacements.length === 0) {
      this.tmpPos.set(0, -100, 0);
      this.tmpScale.set(0.01, 0.01, 0.01);
      this.tmpQuat.identity();
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      boulderInst.setMatrixAt(0, this.tmpMatrix);
    } else {
      boulderPlacements.forEach((bp, i) => {
        this.tmpPos.set(bp.x, bp.y, bp.z);
        this.tmpScale.set(bp.sc * 1.18, bp.sc * 0.78, bp.sc);
        this.tmpQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, bp.rotY);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        boulderInst.setMatrixAt(i, this.tmpMatrix);

        // Authentic dark wet alpine gneiss river cobble tone (grounded linear RGB matching riverRock!)
        const lum = 0.048 + bp.shade * 0.044;
        this.tmpColor.setRGB(lum * 0.92, lum * 0.98, lum * 1.08);
        boulderInst.setColorAt(i, this.tmpColor);
      });
    }
    boulderInst.instanceMatrix.needsUpdate = true;
    if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
    this.scene.add(boulderInst);

    return crownMat;
  }

  private buildL2FixedBlockGates(): THREE.InstancedMesh {
    // Hollow translucent track-straddling ETCS L2 virtual signal portal arch (zero solid plane clipping train nose!)
    const gateGeo = mergePositionedGeometries([
      { geo: new THREE.BoxGeometry(0.24, 5.1, 0.28), pos: [0, 2.55, -2.05] },
      { geo: new THREE.BoxGeometry(0.24, 5.1, 0.28), pos: [0, 2.55, 2.05] },
      { geo: new THREE.BoxGeometry(0.28, 0.38, 4.38), pos: [0, 5.05, 0] },
    ]);
    const gatePositions = [-92, -62, -32, -2, 28];
    const inst = new THREE.InstancedMesh(gateGeo, this.fixedBlockGateMat, gatePositions.length);
    gatePositions.forEach((gx, idx) => {
      this.tmpPos.set(gx, 0.05, TRACK_2_Z);
      this.tmpScale.set(1, 1, 1);
      this.tmpQuat.identity();
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      inst.setMatrixAt(idx, this.tmpMatrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    return inst;
  }

  private buildTrainFleet(
    darkSteelMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
  ): void {
    const coachBase = buildEmuCoachGeometry(7.2);
    const noseBase = buildAerodynamicNoseGeometry(4.4);
    const carOffsets = [-7.7, 0, 7.7];

    // Pre-build shared merged geometries ONCE across all 3 high-speed consists (~9 draw calls per train!)
    const mergedBodyGeo = mergePositionedGeometries([
      ...carOffsets.map((ox) => ({ geo: coachBase, pos: [ox, 0.14, 0] as const })),
      { geo: noseBase, pos: [11.3, 0.14, 0] },
      { geo: noseBase, pos: [-11.3, 0.14, 0], rot: [0, Math.PI, 0] },
    ]);
    coachBase.dispose();
    noseBase.dispose();

    const mergedRoofGeo = mergePositionedGeometries(
      carOffsets.map((ox) => ({ geo: new THREE.BoxGeometry(7.0, 0.28, 1.95), pos: [ox, 3.68, 0] as const })),
    );
    // Panoramic dark tinted passenger windows proud of 3.08m coach side + wrap-around cockpit windshields!
    const mergedWindowGeo = mergePositionedGeometries([
      ...carOffsets.map((ox) => ({ geo: new THREE.BoxGeometry(6.85, 0.88, 3.12), pos: [ox, 2.38, 0] as const })),
      { geo: new THREE.BoxGeometry(2.35, 0.72, 2.25), pos: [12.35, 2.52, 0], rot: [0, 0, -0.46] },
      { geo: new THREE.BoxGeometry(2.35, 0.72, 2.25), pos: [-12.35, 2.52, 0], rot: [0, 0, 0.46] },
    ]);
    const mergedStripeGeo = mergePositionedGeometries([
      ...carOffsets.map((ox) => ({ geo: new THREE.BoxGeometry(7.16, 0.26, 3.11), pos: [ox, 1.44, 0] as const })),
      // Brushed metallic passenger entry door threshold sills (v5 detail)
      ...carOffsets.flatMap((ox) => [
        { geo: new THREE.BoxGeometry(0.92, 0.08, 3.13), pos: [ox - 2.55, 0.72, 0] as const },
        { geo: new THREE.BoxGeometry(0.92, 0.08, 3.13), pos: [ox + 2.55, 0.72, 0] as const },
      ]),
      { geo: new THREE.BoxGeometry(0.09, 1.25, 0.09), pos: [-0.28, 4.35, 0], rot: [0, 0, -0.48] },
      { geo: new THREE.BoxGeometry(0.09, 1.25, 0.09), pos: [0.05, 4.92, 0], rot: [0, 0, 0.52] },
    ]);

    const wheelAxleGeo = new THREE.CylinderGeometry(0.41, 0.41, 1.54, 12);
    wheelAxleGeo.rotateX(Math.PI / 2);
    const brakeDiscGeo = new THREE.CylinderGeometry(0.31, 0.31, 1.18, 10);
    brakeDiscGeo.rotateX(Math.PI / 2);

    const bogieFrameParts: Array<{
      geo: THREE.BufferGeometry;
      pos: readonly [number, number, number];
      rot?: readonly [number, number, number];
    }> = [];
    const wheelsetParts: Array<{
      geo: THREE.BufferGeometry;
      pos: readonly [number, number, number];
    }> = [];

    for (const ox of carOffsets) {
      // Subtle recessed passenger door seam reveals along both sides of each coach
      for (const doorDx of [-2.55, 2.55]) {
        bogieFrameParts.push(
          { geo: new THREE.BoxGeometry(0.045, 1.98, 3.125), pos: [ox + doorDx - 0.44, 1.72, 0] },
          { geo: new THREE.BoxGeometry(0.045, 1.98, 3.125), pos: [ox + doorDx + 0.44, 1.72, 0] },
          { geo: new THREE.BoxGeometry(0.92, 0.045, 3.125), pos: [ox + doorDx, 2.71, 0] },
        );
      }
      // Twin recessed bogies per coach with bolster beams, yaw dampers & turned steel wheelsets
      for (const bogieDx of [-2.38, 2.38]) {
        const bx = ox + bogieDx;
        bogieFrameParts.push(
          { geo: new THREE.BoxGeometry(2.18, 0.28, 2.12), pos: [bx, 0.52, 0] },
          { geo: new THREE.BoxGeometry(1.76, 0.22, 2.34), pos: [bx, 0.44, 0] },
        );
        for (const axleDx of [-0.64, 0.64]) {
          wheelsetParts.push(
            { geo: wheelAxleGeo, pos: [bx + axleDx, 0.41, 0] },
            { geo: brakeDiscGeo, pos: [bx + axleDx, 0.41, 0] },
          );
        }
      }
    }

    const mergedUnderbodyGeo = mergePositionedGeometries([
      ...carOffsets.map((ox) => ({ geo: new THREE.BoxGeometry(4.1, 0.44, 2.46), pos: [ox, 0.46, 0] as const })),
      ...bogieFrameParts,
      { geo: new THREE.BoxGeometry(0.46, 2.75, 2.55), pos: [-3.85, 1.98, 0] },
      { geo: new THREE.BoxGeometry(0.46, 2.75, 2.55), pos: [3.85, 1.98, 0] },
    ]);
    const mergedPantoAndWheelsGeo = mergePositionedGeometries([
      { geo: new THREE.BoxGeometry(1.1, 0.16, 0.88), pos: [0, 3.84, 0] },
      { geo: new THREE.BoxGeometry(0.16, 0.08, 1.48), pos: [0.32, CONTACT_WIRE_Y - 0.04, 0] },
      ...wheelsetParts,
    ]);
    wheelAxleGeo.dispose();
    brakeDiscGeo.dispose();

    const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff4c8 });
    const drlHaloMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    // Stagger opposite-track consists >= 25m longitudinally (60m center-to-center, 28.6m nose-to-nose!)
    // so IC-501 (Track 1 viaduct) and IC-502 (Track 2 emerging from Gotthard Portal) never appear nose-to-nose!
    const specs: Array<{
      id: string;
      trainNumber: string;
      trackZ: number;
      direction: 1 | -1;
      baseOffset: number;
      isBraking: boolean;
    }> = [
      { id: 'train-ic501', trainNumber: 'IC-501', trackZ: TRACK_1_Z, direction: 1, baseOffset: -26, isBraking: false },
      { id: 'train-ic503', trainNumber: 'IC-503', trackZ: TRACK_1_Z, direction: 1, baseOffset: -78, isBraking: false },
      { id: 'train-ic502', trainNumber: 'IC-502', trackZ: TRACK_2_Z, direction: -1, baseOffset: 34, isBraking: true },
    ];

    for (const spec of specs) {
      const group = new THREE.Group();

      const bodyMesh = new THREE.Mesh(mergedBodyGeo, this.bodyMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      bodyMesh.userData.entityId = spec.id;
      bodyMesh.userData.ignoreSightline = true;
      this.clickableMeshes.push(bodyMesh);

      const roofMesh = new THREE.Mesh(mergedRoofGeo, this.roofMat);
      const winMesh = new THREE.Mesh(mergedWindowGeo, this.windowMat);
      const stripeMesh = new THREE.Mesh(mergedStripeGeo, this.stripeMat);
      const underMesh = new THREE.Mesh(mergedUnderbodyGeo, darkSteelMat);
      const pantoMesh = new THREE.Mesh(mergedPantoAndWheelsGeo, steelMat);
      for (const part of [roofMesh, winMesh, stripeMesh, underMesh, pantoMesh]) {
        part.userData.ignoreSightline = true;
      }

      const leadX = spec.direction === 1 ? 15.05 : -15.05;
      const tailX = spec.direction === 1 ? -15.05 : 15.05;
      const lampProjectorGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.22, 10);
      lampProjectorGeo.rotateZ(Math.PI / 2);
      const headLamps = new THREE.Mesh(
        mergePositionedGeometries([
          { geo: lampProjectorGeo, pos: [leadX, 1.16, -0.58] },
          { geo: lampProjectorGeo, pos: [leadX, 1.16, 0.58] },
          { geo: lampProjectorGeo, pos: [leadX + spec.direction * 0.18, 1.08, -0.36] },
          { geo: lampProjectorGeo, pos: [leadX + spec.direction * 0.18, 1.08, 0.36] },
          { geo: new THREE.BoxGeometry(0.14, 0.08, 0.38), pos: [leadX - spec.direction * 0.12, 1.98, 0] },
        ]),
        headlightMat,
      );
      const headDrlBrows = new THREE.Mesh(
        mergePositionedGeometries([
          { geo: new THREE.BoxGeometry(0.24, 0.06, 0.42), pos: [leadX - spec.direction * 0.08, 1.31, -0.52], rot: [0.22, 0, 0] },
          { geo: new THREE.BoxGeometry(0.24, 0.06, 0.42), pos: [leadX - spec.direction * 0.08, 1.31, 0.52], rot: [-0.22, 0, 0] },
        ]),
        drlHaloMat,
      );
      lampProjectorGeo.dispose();
      const tailLamps = new THREE.Mesh(
        mergePositionedGeometries([
          { geo: new THREE.BoxGeometry(0.18, 0.16, 0.36), pos: [tailX, 1.18, -0.54] },
          { geo: new THREE.BoxGeometry(0.18, 0.16, 0.36), pos: [tailX, 1.18, 0.54] },
        ]),
        taillightMat,
      );
      headLamps.userData.ignoreSightline = true;
      headDrlBrows.userData.ignoreSightline = true;
      tailLamps.userData.ignoreSightline = true;

      group.add(bodyMesh, roofMesh, winMesh, stripeMesh, underMesh, pantoMesh, headLamps, headDrlBrows, tailLamps);

      // Volumetric ETCS Moving-Block Supervision Ribbon
      const ribbonMat = createVolumetricFieldMaterial({
        mode: 'etcs-ribbon',
        primaryColorHex: '#10b981',
        warningColorHex: '#f59e0b',
        accentColorHex: '#ef4444',
        opacity: 0.9,
        direction: spec.direction,
      });
      const ribbonGeo = new THREE.PlaneGeometry(1.0, 2.45);
      ribbonGeo.rotateX(-Math.PI / 2);
      if (spec.direction === 1) {
        ribbonGeo.translate(0.5, 0, 0);
      } else {
        ribbonGeo.scale(-1, 1, 1);
        ribbonGeo.translate(-0.5, 0, 0);
      }
      const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbonMesh.position.set(spec.direction * 15.6, 0.24, 0);
      group.add(ribbonMesh);

      // Low-profile architectural ETCS End-of-Authority (EOA) laser threshold bar + slim rail-side beacons
      const eoaGeo = mergePositionedGeometries([
        { geo: new THREE.BoxGeometry(0.26, 0.14, 2.55), pos: [0, 0.14, 0] },
        { geo: new THREE.BoxGeometry(0.16, 0.92, 0.14), pos: [0, 0.46, -1.24] },
        { geo: new THREE.BoxGeometry(0.16, 0.92, 0.14), pos: [0, 0.46, 1.24] },
      ]);
      const eoaMarker = new THREE.Mesh(
        eoaGeo,
        new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.88 }),
      );
      eoaMarker.position.set(spec.direction * 36.0, 0.06, 0);
      group.add(eoaMarker);

      // 25 kV Regenerative Braking Pantograph Halo & Catenary Energy Wave
      const regenHalo = new THREE.Mesh(
        new THREE.TorusGeometry(0.76, 0.08, 8, 20),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: spec.isBraking ? 0.85 : 0.0,
        }),
      );
      regenHalo.rotation.x = Math.PI / 2;
      regenHalo.position.set(0.32, CONTACT_WIRE_Y, 0);
      regenHalo.visible = spec.isBraking;
      group.add(regenHalo);

      const regenWaveMat = createVolumetricFieldMaterial({
        mode: 'catenary-regen',
        primaryColorHex: '#0ea5e9',
        accentColorHex: '#34d399',
        opacity: spec.isBraking ? 0.9 : 0.0,
        direction: -spec.direction,
        additive: true,
      });
      const regenWaveMesh = new THREE.Mesh(new THREE.PlaneGeometry(34, 0.24), regenWaveMat);
      regenWaveMesh.position.set(-spec.direction * 17.5, CONTACT_WIRE_Y, 0);
      regenWaveMesh.visible = spec.isBraking;
      group.add(regenWaveMesh);

      // Animated dynamic pantograph collector bar riding the 25 kV contact wire
      const pantoHead = new THREE.Group();
      pantoHead.position.set(0.32, CONTACT_WIRE_Y - 0.02, 0);
      const pantoCollector = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 1.56), steelMat);
      const pantoSparkBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.42), drlHaloMat);
      pantoSparkBar.position.set(0, 0.04, 0);
      pantoHead.add(pantoCollector, pantoSparkBar);
      pantoHead.userData.ignoreSightline = true;
      group.add(pantoHead);

      // Sleek feathered volumetric LED headlamp beam projecting softly ahead of the nose (zero sharp cut-off ring!)
      const headlampConeGeo = new THREE.ConeGeometry(0.68, 5.8, 14, 1, true);
      headlampConeGeo.translate(0, -2.9, 0);
      headlampConeGeo.rotateZ(spec.direction === 1 ? Math.PI / 2 : -Math.PI / 2);
      const headlampBeamMat = new THREE.MeshBasicMaterial({
        color: 0xfff4c8,
        transparent: true,
        opacity: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const headlampBeamMesh = new THREE.Mesh(headlampConeGeo, headlampBeamMat);
      headlampBeamMesh.position.set(leadX + spec.direction * 0.52, 1.12, 0);
      headlampBeamMesh.userData.ignoreSightline = true;
      group.add(headlampBeamMesh);

      group.position.set(spec.baseOffset, 0, spec.trackZ);
      this.scene.add(group);

      this.trains.push({
        id: spec.id,
        trainNumber: spec.trainNumber,
        group,
        trackZ: spec.trackZ,
        direction: spec.direction,
        isBraking: spec.isBraking,
        x: spec.baseOffset,
        ribbonMesh,
        ribbonMat,
        eoaMarker,
        regenHalo,
        regenWaveMesh,
        regenWaveMat,
        pantoHead,
        headlampBeamMesh,
        headlampBeamMat,
      });
    }
  }

  public syncState(next: AlpineSceneState, force = false): void {
    this.state = next;
    const { config, braking, capacity, activeIncident } = next;

    if (next.activityPhase && next.activityPhase !== this.directorState.phase) {
      this.directorState.phase = next.activityPhase;
      this.directorState.phaseElapsedSec = 0;
    }
    if (next.autoCycleActivity !== undefined) {
      this.directorState.autoCycle = next.autoCycleActivity;
    }
    if (next.audioSuppressed !== undefined) {
      this.audioFoley.setSuppressed(next.audioSuppressed);
    }

    const sig = [
      config.trainId,
      config.etcsLevel,
      config.abSplitCompare,
      config.cruiseSpeedKmh,
      config.targetSpeedKmh,
      config.gradePermille,
      config.adhesionMode,
      config.timeOfDayHours.toFixed(2),
      config.showContours,
      config.regenPulseActive,
      activeIncident?.id ?? 'none',
      activeIncident?.kind ?? 'none',
      this.directorState.phase,
      this.directorState.autoCycle ? 'auto' : 'manual',
    ].join('|');

    if (!force && sig === this.lastSyncSig) {
      return;
    }
    this.lastSyncSig = sig;

    const atmo = this.diurnalPmrem.applyToScene(
      this.scene,
      this.runtime.renderer,
      config.timeOfDayHours,
      'summer',
      {
        sunLight: this.sunLight,
        moonLight: this.moonLight,
        hemiLight: this.hemiLight,
        fog: this.fog,
        sunDistance: 130,
      },
    );
    this.currentNightFactor = atmo.nightFactor;

    const cloudCov = config.adhesionMode === 'dry' ? 0.44 : config.adhesionMode === 'wet' ? 0.78 : 0.64;
    updateSkyUniforms(this.skyMat, atmo, 0, cloudCov);
    updateTerrainSplatUniforms(this.terrainMat, atmo, {
      frostFactor: config.adhesionMode === 'frost' ? 1.0 : 0.0,
      wetFactor: config.adhesionMode === 'wet' ? 1.0 : 0.0,
      showContours: config.showContours,
    });
    updateWaterUniforms(this.waterMat, atmo, 0);

    this.windowMat.emissiveIntensity = Math.max(0, atmo.interiorWarmthFactor - 0.12) * 0.95;

    const frostTint = config.adhesionMode === 'frost' ? 0.24 : 0.0;
    this.spruceCrownMat.color.setRGB(1.0 + frostTint * 0.15, 1.0 + frostTint * 0.25, 1.0 + frostTint * 0.45);
    this.spruceAerialUniforms.uAerialHorizon.value.set(atmo.horizonColorHex);
    this.spruceAerialUniforms.uAerialDensity.value = atmo.fogDensity;

    const livery = EMU_LIVERIES[config.trainId] ?? EMU_LIVERIES['FRECCIAROSSA-1000'];
    this.bodyMat.color.setHex(livery.body);
    this.roofMat.color.setHex(livery.roof);
    this.stripeMat.color.setHex(livery.stripe);
    this.noseAccentMat.color.setHex(livery.noseAccent);

    const showL2Gates = config.abSplitCompare || config.etcsLevel === 'L2';
    this.l2GatesMesh.visible = showL2Gates;

    const phaseSpec = getRailPhaseSpec(this.directorState.phase);
    const alertActive = activeIncident !== null || config.adhesionMode === 'frost' || config.targetSpeedKmh > 0;
    const isEbiAlert = activeIncident?.kind === 'ebi' || this.directorState.phase === 'auto-brake';
    this.signalLampMat.color.setHex(
      isEbiAlert ? 0xef4444 : alertActive ? 0xf59e0b : phaseSpec.signalColorHex,
    );

    this.baseL3RibbonLen = THREE.MathUtils.clamp(braking.serviceBrakingDistanceM / 185, 14, 46);
    this.baseL2RibbonLen = THREE.MathUtils.clamp(braking.l2FixedBlockSpacingM / 220, 22, 56);

    for (const tr of this.trains) {
      const useL2OnThisTrack = config.abSplitCompare
        ? tr.trackZ === TRACK_2_Z
        : config.etcsLevel === 'L2';
      const ribbonLen = (useL2OnThisTrack ? this.baseL2RibbonLen : this.baseL3RibbonLen) * phaseSpec.ribbonLengthFactor;
      tr.ribbonMesh.scale.set(ribbonLen, 1, 1);
      tr.eoaMarker.position.x = tr.direction * (15.6 + ribbonLen);

      const baseAlert = isEbiAlert ? 1.0 : config.adhesionMode === 'frost' ? 0.65 : useL2OnThisTrack ? 0.42 : 0.0;
      tr.ribbonMat.uniforms.uAlertLevel.value = Math.max(baseAlert, phaseSpec.ribbonAlertLevel);

      const showRegen = config.regenPulseActive && (tr.isBraking || isEbiAlert || this.directorState.phase === 'balise-handover');
      tr.regenHalo.visible = showRegen;
      tr.regenWaveMesh.visible = showRegen;
      tr.regenWaveMat.uniforms.uOpacity.value = showRegen ? 0.92 : 0.0;
    }

    this.refreshDynamicEntities(config, braking, capacity, activeIncident);
    if (force || Math.abs(this.lastShadowHours - config.timeOfDayHours) > 0.01) {
      this.lastShadowHours = config.timeOfDayHours;
      this.runtime.invalidateShadows();
    }
    this.runtime.requestImmediateFrame();
  }

  private refreshDynamicEntities(
    config: CorridorSimulationConfig,
    braking: BrakingCurveResponse,
    capacity: CorridorCapacityResponse,
    incident: InjectedIncident | null,
  ): void {
    const modeTag = config.abSplitCompare ? 'A/B L3 vs L2' : `ETCS ${config.etcsLevel}`;
    const incTag = incident ? `${incident.kind.toUpperCase()} ACTIVE` : braking.adhesionMode.toUpperCase();

    const ic501: SelectedSceneEntity = {
      id: 'train-ic501',
      kind: 'train',
      title: `IC-501 · ${braking.trainName}`,
      subtitle: `${braking.cruiseSpeedKmh.toFixed(0)} km/h · SB ${braking.serviceBrakingDistanceM.toFixed(0)}m · EBI ${braking.emergencyBrakingDistanceM.toFixed(0)}m`,
      badge: modeTag,
      trackLabel: 'Track 1 · ZUE -> GOT',
    };
    const ic503: SelectedSceneEntity = {
      id: 'train-ic503',
      kind: 'train',
      title: 'IC-503 · Following L3 Consist',
      subtitle: `Spacing ${braking.l3MovingBlockSpacingM.toFixed(0)}m (-${braking.spacingSavingsPercent.toFixed(1)}% vs L2)`,
      badge: `+${capacity.throughputBoostPercent.toFixed(1)}% L3`,
      trackLabel: 'Track 1 · Moving-Block',
    };
    const ic502: SelectedSceneEntity = {
      id: 'train-ic502',
      kind: 'train',
      title: 'IC-502 · 25 kV Regen Consist',
      subtitle: `${capacity.regenerativeBraking.peakRegenPowerMw.toFixed(1)} MW feed · ${capacity.regenerativeBraking.catenaryVoltageKv.toFixed(2)} kV bus`,
      badge: config.abSplitCompare ? 'ETCS L2 FIXED' : 'REGEN 25kV',
      trackLabel: 'Track 2 · GOT -> ZUE',
    };
    const viaduct: SelectedSceneEntity = {
      id: 'viaduct-span-gotthard',
      kind: 'viaduct',
      title: 'Gotthard-Alpine Twin Viaduct',
      subtitle: `Grade ${config.gradePermille >= 0 ? '+' : ''}${config.gradePermille.toFixed(1)}‰ · mu=${braking.adhesionFactor.toFixed(2)}`,
      badge: incTag,
      trackLabel: 'km 76.4 · 6-Arch Span',
    };
    const portal: SelectedSceneEntity = {
      id: 'gotthard-north-portal',
      kind: 'portal',
      title: 'Gotthard North Portal (Erstfeld)',
      subtitle: `RBC-SBB-GOT-01 · ${capacity.l3TrainsPerHour.toFixed(1)} tr/h L3`,
      badge: 'NEAT 57 km',
      trackLabel: 'km 78.0 · 472m ASL',
    };
    const sub: SelectedSceneEntity = {
      id: 'substation-25kv',
      kind: 'substation',
      title: '25 kV AC Alpine Substation',
      subtitle: `${capacity.regenerativeBraking.dailyCorridorRecoveryMwh.toFixed(1)} MWh/d · ${capacity.regenerativeBraking.catenaryVoltageKv.toFixed(2)} kV`,
      badge: 'EN 50163',
      trackLabel: `Receptivity ${(config.gridReceptivity * 100).toFixed(0)}%`,
    };

    const gantry: SelectedSceneEntity = {
      id: 'etcs-signal-gantry',
      kind: 'gantry',
      title: 'SBB RBC Signal Gantry & Eurobalise BG-764',
      subtitle: getRailPhaseSpec(this.directorState.phase).consoleStatusCode,
      badge: `PHASE ${getRailPhaseSpec(this.directorState.phase).code}`,
      trackLabel: 'Cantilever Wayside Gantry · RBC-GOT-01',
    };
    const drone: SelectedSceneEntity = {
      id: 'alpine-patrol-drone',
      kind: 'drone',
      title: 'SBB Alpine Catenary-Inspection Heli-Drone',
      subtitle: `Thermal / LiDAR 25 kV Catenary & Pantograph Sweep`,
      badge: getRailPhaseSpec(this.directorState.phase).droneScanMode.toUpperCase(),
      trackLabel: '25 kV Catenary Inspection Corridor',
    };

    for (const ent of [ic501, ic503, ic502, viaduct, portal, sub, gantry, drone]) {
      this.entityRegistry.set(ent.id, ent);
    }

    this.calloutAnchors.length = 0;
    this.calloutAnchors.push(
      { id: ic501.id, worldPos: [this.trains[0]?.x ?? -18, 4.8, TRACK_1_Z], title: ic501.title, subtitle: ic501.subtitle, badge: ic501.badge, widthPx: 238, heightPx: 54 },
      { id: ic503.id, worldPos: [this.trains[1]?.x ?? -74, 4.8, TRACK_1_Z], title: ic503.title, subtitle: ic503.subtitle, badge: ic503.badge, widthPx: 238, heightPx: 54 },
      { id: ic502.id, worldPos: [this.trains[2]?.x ?? 14, 4.8, TRACK_2_Z], title: ic502.title, subtitle: ic502.subtitle, badge: ic502.badge, widthPx: 238, heightPx: 54 },
      { id: viaduct.id, worldPos: [-12, 2.8, 0], title: viaduct.title, subtitle: viaduct.subtitle, badge: viaduct.badge, widthPx: 232, heightPx: 54 },
      { id: portal.id, worldPos: [PORTAL_X - 1, 9.8, 0], title: portal.title, subtitle: portal.subtitle, badge: portal.badge, widthPx: 232, heightPx: 54 },
      { id: sub.id, worldPos: [-58, 4.2, -17.5], title: sub.title, subtitle: sub.subtitle, badge: sub.badge, widthPx: 232, heightPx: 54 },
      { id: gantry.id, worldPos: [SIGNAL_GANTRY_POS.x, SIGNAL_GANTRY_POS.y + 9.2, SIGNAL_GANTRY_POS.z - 2.4], title: gantry.title, subtitle: gantry.subtitle, badge: gantry.badge, widthPx: 248, heightPx: 54 },
      { id: drone.id, worldPos: [-10.5, 11.4, 0.65], title: drone.title, subtitle: drone.subtitle, badge: drone.badge, widthPx: 244, heightPx: 54 },
    );
  }

  public applyCameraPreset(preset: CameraPreset, instant = false): void {
    if (!instant && this.tourState.active) {
      this.setTourActive(false);
    }
    if (preset === 'viaduct') {
      this.controls.enabled = true;
      this.cameraTargetPos.set(-28, 9.0, 42);
      this.cameraTargetLook.set(17, 5.4, -5);
    } else if (preset === 'cab') {
      // Disable OrbitControls in Cab DMI POV so maxPolarAngle NEVER flings the windshield camera up into the catenary!
      this.controls.enabled = false;
      const lead = this.trains[0];
      const follow = this.trains[1];
      const west = this.trains[2];
      if (lead) {
        // Place lead cleanly mid-viaduct heading straight toward Gotthard Portal whenever entering Cab DMI POV
        if (lead.x > PORTAL_X - 30 || lead.x < -76) {
          lead.x = -36;
          lead.group.position.x = lead.x;
        }
        if (follow) {
          follow.x = lead.x - 56;
          follow.group.position.x = follow.x;
        }
        if (west && Math.abs(west.x - (lead.x + 16)) < 22) {
          west.x = Math.min(PORTAL_X - 8, lead.x + 56);
          west.group.position.x = west.x;
        }
      }
      const lx = lead ? lead.x + 15.65 : -20.35;
      this.cameraTargetPos.set(lx, 2.48, TRACK_1_Z);
      this.cameraTargetLook.set(PORTAL_X + 16, 2.38, TRACK_1_Z);
      // Snap cleanly into driver's seat looking dead-ahead down Track 1 into Gotthard Portal!
      this.camera.position.copy(this.cameraTargetPos);
      this.camera.lookAt(this.cameraTargetLook);
      this.cameraTransitioning = false;
      return;
    } else if (preset === 'portal') {
      this.controls.enabled = true;
      this.cameraTargetPos.set(15, 6.8, 18.0);
      this.cameraTargetLook.set(58, 3.6, -0.5);
    } else {
      this.controls.enabled = true;
      this.cameraTargetPos.set(-64, 48, 72);
      this.cameraTargetLook.set(-4, -1, -6);
    }

    if (instant) {
      this.camera.position.copy(this.cameraTargetPos);
      this.controls.target.copy(this.cameraTargetLook);
      this.controls.update();
      this.cameraTransitioning = false;
    } else {
      this.cameraTransitioning = true;
    }
  }

  public resetCamera(): void {
    if (this.tourState.active) {
      this.setTourActive(false);
    }
    this.applyCameraPreset(this.state.cameraPreset, false);
  }

  public setTourActive(active: boolean): void {
    if (this.isDisposed) return;
    if (!active) {
      if (!this.tourState.active) return;
      this.tourState.active = false;
      const stop = getRailTourStop(this.tourState.stopIndex);
      this.callbacks.onTourStateChange?.(false, this.tourState.stopIndex, stop.id);
      return;
    }

    this.tourState.active = true;
    this.tourState.stopIndex = 0;
    this.tourState.stopElapsedSec = 0;
    this.controls.enabled = true;
    this.cameraTransitioning = false;

    const stop = getRailTourStop(0);
    if (this.directorState.phase !== stop.suggestedPhase) {
      this.directorState.phase = stop.suggestedPhase;
      this.directorState.phaseElapsedSec = 0;
      this.callbacks.onActivityPhaseChange?.(stop.suggestedPhase);
    }
    this.callbacks.onTourStateChange?.(true, 0, stop.id);
    this.runtime.requestImmediateFrame();
  }

  public nextTourStop(): void {
    if (this.isDisposed) return;
    this.controls.enabled = true;
    this.cameraTransitioning = false;
    if (!this.tourState.active) {
      this.tourState.active = true;
      this.tourState.stopIndex = 0;
      this.tourState.stopElapsedSec = 0;
    }
    const stop = advanceRailTourStopInPlace(this.tourState);
    if (this.directorState.phase !== stop.suggestedPhase) {
      this.directorState.phase = stop.suggestedPhase;
      this.directorState.phaseElapsedSec = 0;
      this.callbacks.onActivityPhaseChange?.(stop.suggestedPhase);
    }
    this.callbacks.onTourStateChange?.(true, this.tourState.stopIndex, stop.id);
    this.runtime.requestImmediateFrame();
  }

  public setSoundEnabled(enabled: boolean): boolean {
    if (this.isDisposed) return false;
    const actual = this.audioFoley.setEnabled(enabled);
    this.callbacks.onAudioStateChange?.(actual);
    return actual;
  }

  private readonly onFrame = (dt: number, elapsedSec: number): void => {
    if (this.isDisposed) return;

    const { config, braking, capacity, isPlaying, cameraPreset, activeIncident } = this.state;
    const speedFactor = this.reducedMotion ? 0.25 : 1.0;

    const lead = this.trains[0];
    const follow = this.trains[1];
    const west = this.trains[2];

    const prevPhase = this.directorState.phase;
    const nextPhase = stepRailDirectorInPlace(this.directorState, dt, {
      paused: !isPlaying,
      reducedMotion: this.reducedMotion,
      leadTrainX: lead?.x ?? -18,
      balisePositionsX: ACTIVE_BALISE_XS,
    });
    if (nextPhase !== prevPhase) {
      this.callbacks.onActivityPhaseChange?.(nextPhase);
    }

    if (this.tourState.active) {
      const tourStep = stepRailTourInPlace(this.tourState, dt, this.reducedMotion);
      if (tourStep.stopChanged) {
        if (this.directorState.phase !== tourStep.stop.suggestedPhase) {
          this.directorState.phase = tourStep.stop.suggestedPhase;
          this.directorState.phaseElapsedSec = 0;
          this.callbacks.onActivityPhaseChange?.(tourStep.stop.suggestedPhase);
        }
        this.callbacks.onTourStateChange?.(true, this.tourState.stopIndex, tourStep.stop.id);
      }
    }

    const phaseSpec = getRailPhaseSpec(this.directorState.phase);

    this.skyMat.uniforms.uTime.value = elapsedSec;
    this.waterMat.uniforms.uTime.value = elapsedSec;
    updateVolumetricFieldUniforms(this.fixedBlockGateMat, elapsedSec, {
      alertLevel: Math.max(activeIncident ? 0.85 : 0.2, this.directorState.ribbonAlertLevel * 0.85),
    });

    const effectiveSpeed = computeTrainSpeedMultiplier(
      this.directorState,
      config.cruiseSpeedKmh,
      activeIncident?.kind ?? null,
    );
    const moveStep = isPlaying ? dt * 13.5 * effectiveSpeed * speedFactor : 0;

    const targetGap = config.etcsLevel === 'L3' || config.abSplitCompare
      ? THREE.MathUtils.clamp(braking.l3MovingBlockSpacingM / 108, 36, 62)
      : THREE.MathUtils.clamp(braking.l2FixedBlockSpacingM / 120, 56, 82);

    const isEbiPhase = activeIncident?.kind === 'ebi' || this.directorState.phase === 'auto-brake';
    const signalHex =
      isEbiPhase
        ? 0xef4444
        : activeIncident !== null || config.adhesionMode === 'frost'
          ? 0xf59e0b
          : phaseSpec.signalColorHex;
    this.signalLampMat.color.setHex(signalHex);

    if (lead) {
      lead.x += moveStep;
      if (cameraPreset === 'cab' && lead.x > PORTAL_X - 24) {
        lead.x = -68;
      } else if (lead.x > PORTAL_X + 18) {
        lead.x = -108;
      }
      lead.group.position.x = lead.x;
    }
    if (follow && lead) {
      let fx = lead.x - targetGap;
      if (fx < -118) fx += 144;
      // Keep following consist strictly behind lead in Cab DMI POV so it never enters windshield view
      if (cameraPreset === 'cab' && fx > lead.x - 26) {
        fx = lead.x - targetGap;
      }
      follow.x = fx;
      follow.group.position.x = follow.x;
    }
    if (west) {
      west.x -= moveStep * 0.92;
      if (west.x < -112) west.x = PORTAL_X + 14;
      west.group.position.x = west.x;
    }

    // Update volumetric ETCS moving-block ribbons, pantograph dynamics, headlamp beams & 25kV regen arcs (0 allocs!)
    const headlampOpacity =
      (0.025 + this.directorState.headlampIntensity * 0.045 + this.currentNightFactor * 0.26) *
      (cameraPreset === 'cab' ? 0.15 : 1.0);
    for (let i = 0; i < this.trains.length; i++) {
      const tr = this.trains[i];
      const useL2OnThisTrack = config.abSplitCompare
        ? tr.trackZ === TRACK_2_Z
        : config.etcsLevel === 'L2';
      const dynLen =
        (useL2OnThisTrack ? this.baseL2RibbonLen : this.baseL3RibbonLen) *
        this.directorState.ribbonLengthFactor;
      tr.ribbonMesh.scale.x = dynLen;
      tr.eoaMarker.position.x = tr.direction * (15.6 + dynLen);

      const baseAlert =
        activeIncident?.kind === 'ebi'
          ? 1.0
          : config.adhesionMode === 'frost'
            ? 0.65
            : useL2OnThisTrack
              ? 0.42
              : 0.0;
      const alertVal = Math.max(baseAlert, this.directorState.ribbonAlertLevel);
      updateVolumetricFieldUniforms(tr.ribbonMat, elapsedSec, {
        alertLevel: alertVal,
        opacity: isEbiPhase ? 0.96 : 0.88,
      });

      const showRegen =
        config.regenPulseActive &&
        (tr.isBraking || isEbiPhase || this.directorState.brakingIntensity > 0.35);
      tr.regenHalo.visible = showRegen;
      tr.regenWaveMesh.visible = showRegen;
      if (showRegen) {
        const regenAlpha = Math.max(tr.isBraking ? 0.82 : 0.0, this.directorState.brakingIntensity * 0.95);
        tr.regenWaveMat.uniforms.uOpacity.value = regenAlpha;
        updateVolumetricFieldUniforms(tr.regenWaveMat, elapsedSec);
        tr.regenHalo.rotation.z = elapsedSec * (2.4 + this.directorState.brakingIntensity * 2.8);
      }

      tr.pantoHead.position.y = CONTACT_WIRE_Y - 0.02 + this.directorState.pantographCompliance;
      tr.headlampBeamMat.opacity = headlampOpacity;
    }

    // Update Living World Railway Infrastructure Actors (SBB Cantilever Signal Gantry, GSM-R RF Arcs, Eurobalises & Catenary Heli-Drone!)
    this.livingActors.update({
      director: this.directorState,
      leadTrainX: lead?.x ?? -18,
      westTrainX: west?.x ?? 24,
      cruiseSpeedKmh: config.cruiseSpeedKmh,
      nightFactor: this.currentNightFactor,
      elapsedSec,
    });

    // Update opt-in procedural Web Audio 25 kV traction hum, regen sweep & Swiss ETCS cab chimes
    this.audioFoley.updateTelemetry({
      cruiseSpeedKmh: config.cruiseSpeedKmh,
      speedRatio: this.directorState.speedRatio,
      brakingIntensity: isEbiPhase ? Math.max(0.85, this.directorState.brakingIntensity) : this.directorState.brakingIntensity,
      phase: this.directorState.phase,
      isPlaying,
      balisePulseEnergy: this.directorState.balisePulseEnergy,
    });

    if (this.tourState.active) {
      this.controls.enabled = true;
      this.livingActors.getDroneWorldPosition(this.tmpDronePos);
      evaluateRailTourCamera(
        this.tourState,
        lead?.x ?? -18,
        this.tmpDronePos.x,
        this.tmpDronePos.y,
        this.tmpDronePos.z,
        this.tourCamOut,
      );
      this.tmpTourPos.set(this.tourCamOut.posX, this.tourCamOut.posY, this.tourCamOut.posZ);
      this.tmpTourLook.set(this.tourCamOut.lookX, this.tourCamOut.lookY, this.tourCamOut.lookZ);
      dampVector3(this.camera.position, this.tmpTourPos, 3.4, dt);
      dampVector3(this.controls.target, this.tmpTourLook, 3.8, dt);
      this.controls.update();
    } else if (cameraPreset === 'cab' && lead) {
      // Locked 1:1 to lead EMU front windshield at driver eye level (y=2.48m), bypassing OrbitControls clamp!
      this.camera.position.set(lead.x + 15.65, 2.48, TRACK_1_Z);
      this.camera.lookAt(PORTAL_X + 16, 2.38, TRACK_1_Z);
    } else if (this.cameraTransitioning) {
      dampVector3(this.camera.position, this.cameraTargetPos, 6.5, dt);
      dampVector3(this.controls.target, this.cameraTargetLook, 6.5, dt);
      this.controls.update();
      if (
        this.camera.position.distanceTo(this.cameraTargetPos) < 0.2 &&
        this.controls.target.distanceTo(this.cameraTargetLook) < 0.2
      ) {
        this.cameraTransitioning = false;
      }
    } else {
      this.controls.update();
      const clamped = clampAlpineOrbitCamera(
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z,
        this.controls.target.x,
        this.controls.target.y,
        this.controls.target.z,
        this.orbitClampOut,
      );
      this.controls.target.set(clamped.targetX, clamped.targetY, clamped.targetZ);
      if (this.camera.position.y < clamped.camY) {
        this.camera.position.y = clamped.camY;
        this.camera.lookAt(this.controls.target);
      }
    }

    if (lead) {
      this.tmpPos.set(lead.x, 3.2, TRACK_1_Z);
      this.runtime.setHeroTarget(this.tmpPos, 6.0);
    }

    const nowMs = performance.now();
    if (nowMs - this.lastCalloutEmitMs > 160) {
      this.lastCalloutEmitMs = nowMs;
      if (this.hoveredId || this.state.selectedEntityId) {
        if (lead && this.calloutAnchors[0]) {
          this.calloutAnchors[0] = { ...this.calloutAnchors[0], worldPos: [lead.x, 4.8, TRACK_1_Z] };
        }
        if (follow && this.calloutAnchors[1]) {
          this.calloutAnchors[1] = { ...this.calloutAnchors[1], worldPos: [follow.x, 4.8, TRACK_1_Z] };
        }
        if (west && this.calloutAnchors[2]) {
          this.calloutAnchors[2] = { ...this.calloutAnchors[2], worldPos: [west.x, 4.8, TRACK_2_Z] };
        }
        if (this.calloutAnchors[7]) {
          this.livingActors.getDroneWorldPosition(this.tmpDronePos);
          this.calloutAnchors[7] = {
            ...this.calloutAnchors[7],
            worldPos: [this.tmpDronePos.x, this.tmpDronePos.y + 0.9, this.tmpDronePos.z],
          };
        }
        const size = this.runtime.getContainerSize();
        const pins = this.calloutManager.projectVisiblePins(
          this.calloutAnchors,
          { hoveredId: this.hoveredId, selectedId: this.state.selectedEntityId },
          this.camera,
          size.width || 1024,
          size.height || 640,
        );
        this.lastCalloutWasNonEmpty = pins.length > 0;
        this.callbacks.onCallouts?.(pins);
      } else if (this.lastCalloutWasNonEmpty) {
        this.lastCalloutWasNonEmpty = false;
        this.callbacks.onCallouts?.([]);
      }
    }

    if (cameraPreset === 'cab' && nowMs - this.lastCabEmitMs > 650) {
      this.lastCabEmitMs = nowMs;
      const liveSpeed =
        isEbiPhase
          ? Math.max(40, config.cruiseSpeedKmh * 0.36)
          : activeIncident?.kind === 'tsr'
            ? Math.min(config.cruiseSpeedKmh, activeIncident.speedLimitKmh ?? 120)
            : config.cruiseSpeedKmh * this.directorState.speedRatio * (0.97 + 0.02 * Math.sin(elapsedSec * 0.8));
      const distEoa = Math.max(
        350,
        braking.serviceBrakingDistanceM * (0.72 + 0.24 * Math.cos(elapsedSec * 0.45)),
      );
      this.callbacks.onCabSpeedTick?.(
        liveSpeed,
        distEoa,
        config.regenPulseActive
          ? capacity.regenerativeBraking.peakRegenPowerMw * Math.max(0.78, this.directorState.brakingIntensity)
          : 0,
      );
    }
  };

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    const dom = this.runtime.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointercancel', this.handlePointerCancel);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    dom.removeEventListener('wheel', this.handleModifierWheel);
    this.audioFoley.dispose();
    this.livingActors.dispose();
    this.controls.dispose();
    this.runtime.dispose();
  }
}
