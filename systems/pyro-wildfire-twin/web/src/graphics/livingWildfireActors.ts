import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DisposableRegistry } from './proceduralPbrFoundry';
import { sampleSierraElevation, sampleSierraNormalAndSlope, TERRAIN_HALF_SIZE } from './sierraTerrain';
import type {
  WildfireActivityPhaseId,
  WildfireChoreographyFrame,
} from '../engines/wildfireActivityDirector';

/** Grounded Mobile Doppler Fire-Weather Radar Rig location on flanking SE command ridge. */
export const COMMAND_POST_XZ: readonly [number, number] = [-3.2, 26.2];

/** Autonomous Tracked Fire-Line Dozer defensive flank firebreak corridor (cuts SW along flank, 3/4 front hero view). */
export const DOZER_CORRIDOR_START_XZ: readonly [number, number] = [-1.8, 17.6];
export const DOZER_CORRIDOR_END_XZ: readonly [number, number] = [-10.8, 27.0];

/** World yaw of the Mobile Doppler Radar Truck on Command Ridge (3/4 hero angle to Hero & Tour Stop 1). */
const RADAR_RIG_YAW = -0.92;

const _batchMatrix = new THREE.Matrix4();
const _batchPos = new THREE.Vector3();
const _batchEuler = new THREE.Euler();
const _batchQuat = new THREE.Quaternion();
const _batchScale = new THREE.Vector3();

/**
 * Helper to transform a primitive geometry in-place before merging into a single batched
 * draw call (slashes SwiftShader & GPU draw-call overhead by 3x!).
 */
function xformGeo(
  geo: THREE.BufferGeometry,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (nonIndexed !== geo) {
    geo.dispose();
  }
  _batchPos.set(px, py, pz);
  _batchEuler.set(rx, ry, rz);
  _batchQuat.setFromEuler(_batchEuler);
  _batchScale.set(sx, sy, sz);
  _batchMatrix.compose(_batchPos, _batchQuat, _batchScale);
  nonIndexed.applyMatrix4(_batchMatrix);
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  if (nonIndexed.getAttribute('uv')) {
    nonIndexed.deleteAttribute('uv');
  }
  return nonIndexed;
}

function mergeBatch(geos: THREE.BufferGeometry[], registry: DisposableRegistry): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false);
  for (let i = 0; i < geos.length; i++) {
    geos[i].dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge LivingWildfireActors geometry batch');
  }
  registry.track(merged);
  return merged;
}

const LIDAR_SCAN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const LIDAR_SCAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    float fresnel = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.35);
    float verticalFade = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
    float scanBand = 0.55 + 0.45 * sin(vUv.y * 28.0 + uTime * 8.5);
    float sweepRing = smoothstep(0.82, 1.0, sin(vUv.y * 9.0 + uTime * 4.2));
    float alpha = (0.18 + 0.56 * fresnel) * verticalFade * (0.65 + 0.35 * scanBand) * uOpacity;
    vec3 col = uColor * (1.15 + 0.85 * sweepRing);
    if (alpha < 0.015) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.78));
  }
`;

const EMERALD_CROWN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const EMERALD_CROWN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uStrength;

  varying vec2 vUv;

  void main() {
    float edgeFade = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
    float topCrest = smoothstep(0.68, 0.98, vUv.y);
    float baseAnchor = smoothstep(0.0, 0.14, vUv.y);
    float energyWave = 0.62 + 0.38 * sin(vUv.x * 26.0 - uTime * 3.8);
    float risePulse = 0.70 + 0.30 * sin(vUv.y * 14.0 - uTime * 5.2);

    vec3 deepEmerald = vec3(0.06, 0.68, 0.42);
    vec3 brightMint = vec3(0.45, 1.35, 0.88);
    vec3 col = mix(deepEmerald, brightMint, clamp(topCrest * 0.85 + energyWave * 0.35, 0.0, 1.0));
    float alpha = edgeFade * baseAnchor * (0.28 + 0.58 * topCrest) * risePulse * uStrength;
    if (alpha < 0.015) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
  }
`;

const UPLINK_ARC_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const UPLINK_ARC_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;

  varying vec2 vUv;

  void main() {
    float core = 1.0 - abs(vUv.y - 0.5) * 2.0;
    core = pow(clamp(core, 0.0, 1.0), 1.65);
    float endFade = smoothstep(0.0, 0.09, vUv.x) * (1.0 - smoothstep(0.91, 1.0, vUv.x));
    float packetWave = 0.42 + 0.58 * pow(0.5 + 0.5 * sin(vUv.x * 28.0 - uTime * 9.5), 3.0);
    float carrierDash = 0.72 + 0.28 * sin(vUv.x * 58.0 - uTime * 16.0);
    float alpha = core * endFade * packetWave * carrierDash * uOpacity;
    vec3 col = uColor * (1.05 + 0.95 * packetWave);
    if (alpha < 0.015) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.86));
  }
`;

/**
 * Generates a crisp procedural CanvasTexture Rothermel Doppler Fire-Weather & Dozer
 * tactical map for a given Living World phase (baked once at startup, zero per-frame draws).
 */
function createRothermelTacticalScreenTexture(mode: WildfireActivityPhaseId): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  ctx.fillStyle = '#07111a';
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 1;
  for (let x = 24; x < 512; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 42);
    ctx.lineTo(x, 286);
    ctx.stroke();
  }
  for (let y = 42; y < 290; y += 36) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(496, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(245, 174, 65 + i * 42, 34 + i * 22, -0.42, 0, Math.PI * 2);
    ctx.stroke();
  }

  const accent =
    mode === 'recon'
      ? '#38bdf8'
      : mode === 'airtanker'
        ? '#f97316'
        : mode === 'wind_gust'
          ? '#fbbf24'
          : '#22c55e';

  const headerText =
    mode === 'recon'
      ? '01 DOPPLER RADAR  |  BELL-412 IR LOCK'
      : mode === 'airtanker'
        ? '02 VLAT DROP UPLINK  |  DOZER TIE-IN'
        : mode === 'wind_gust'
          ? '03 DOPPLER GUST ALERT  |  52 KM/H'
          : '04 PERIMETER LOCKED  |  LINE HELD 100%';

  ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
  ctx.fillRect(0, 0, 512, 42);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 40, 512, 4);
  ctx.font = 'bold 18px monospace';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(headerText, 14, 27);

  ctx.save();
  ctx.translate(215, 185);
  ctx.rotate(-0.62);
  if (mode === 'line_held') {
    ctx.fillStyle = 'rgba(34, 197, 94, 0.28)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(38, 0, 86, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle =
      mode === 'wind_gust' ? 'rgba(249, 115, 22, 0.42)' : 'rgba(239, 68, 68, 0.34)';
    ctx.strokeStyle = mode === 'wind_gust' ? '#fbbf24' : '#f97316';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(42, 0, mode === 'wind_gust' ? 114 : 88, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.strokeStyle =
    mode === 'line_held' ? '#22c55e' : mode === 'airtanker' ? '#ff3b6b' : '#ec4899';
  ctx.lineWidth = mode === 'airtanker' || mode === 'line_held' ? 10 : 7;
  ctx.lineCap = 'round';
  ctx.moveTo(126, -68);
  ctx.quadraticCurveTo(156, 0, 126, 68);
  ctx.stroke();
  ctx.restore();

  if (mode === 'recon') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(255, 165, 62, -0.4, 2.2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.beginPath();
    ctx.moveTo(255, 165);
    ctx.arc(255, 165, 62, -0.4, 0.8);
    ctx.closePath();
    ctx.fill();
  } else if (mode === 'airtanker') {
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 4.5;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(118, 250);
    ctx.lineTo(395, 76);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff7ed';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('DC-10 VLAT + DOZER LINE', 250, 84);
  } else if (mode === 'wind_gust') {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    for (let row = 0; row < 4; row++) {
      const y0 = 90 + row * 46;
      ctx.beginPath();
      ctx.moveTo(68, y0 + 28);
      ctx.lineTo(190, y0 - 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(176, y0 - 16);
      ctx.lineTo(190, y0 - 14);
      ctx.lineTo(182, y0 - 2);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(415, 164, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(395, 164);
    ctx.lineTo(410, 179);
    ctx.lineTo(437, 148);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
  ctx.fillRect(0, 280, 512, 40);
  ctx.font = 'bold 15px monospace';
  ctx.fillStyle = accent;
  const footerText =
    mode === 'recon'
      ? 'DOPPLER X-BAND  |  BELL-412 IR  |  DOZER GRADING'
      : mode === 'airtanker'
        ? 'PHOS-CHEK L5  |  VLAT 45,400 L  |  DOZER ANCHOR'
        : mode === 'wind_gust'
          ? 'GUST SURGE +140%  |  DOZER PUSH  |  FM4 ALERT'
          : 'CONTAINMENT 100%  |  FLAME 0.0 M  |  SIERRA SAFE';
  ctx.fillText(footerText, 14, 305);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

interface HelicopterAssembly {
  readonly root: THREE.Group;
  readonly mainRotor: THREE.Group;
  readonly tailRotor: THREE.Group;
  readonly strobeMat: THREE.MeshBasicMaterial;
  readonly lidarConeMesh: THREE.Mesh;
  readonly lidarConeMat: THREE.ShaderMaterial;
  readonly lidarRingMesh: THREE.Mesh;
  readonly lidarRingMat: THREE.MeshBasicMaterial;
}

interface MobileDopplerRadarRig {
  readonly rigRoot: THREE.Group;
  readonly radarTurret: THREE.Group;
  readonly radarDishPitch: THREE.Group;
  readonly dishEmitterMat: THREE.MeshBasicMaterial;
  readonly dishSweepMat: THREE.MeshBasicMaterial;
  readonly anemometerRotor: THREE.Group;
  readonly windVanePivot: THREE.Group;
  readonly windVaneGlowMat: THREE.MeshBasicMaterial;
  readonly mastBeaconMat: THREE.MeshBasicMaterial;
  readonly lightbarLeftMat: THREE.MeshBasicMaterial;
  readonly lightbarRightMat: THREE.MeshBasicMaterial;
  readonly screenMat: THREE.MeshBasicMaterial;
  readonly screenTextures: Record<WildfireActivityPhaseId, THREE.CanvasTexture | null>;
  readonly dishOriginLocal: THREE.Vector3;
}

interface AutonomousFirelineDozer {
  readonly root: THREE.Group;
  readonly bladePivot: THREE.Group;
  readonly leftSprocket: THREE.Group;
  readonly rightSprocket: THREE.Group;
  readonly lidarPuck: THREE.Group;
  readonly beaconMat: THREE.MeshBasicMaterial;
  readonly firebreakGeo: THREE.PlaneGeometry;
  readonly firebreakMesh: THREE.Mesh;
  readonly dustMesh: THREE.InstancedMesh;
  readonly dustMat: THREE.MeshBasicMaterial;
}

interface TelemetryUplinkArc {
  readonly geo: THREE.PlaneGeometry;
  readonly mat: THREE.ShaderMaterial;
  readonly mesh: THREE.Mesh;
}

interface EmeraldPerimeterAssembly {
  readonly root: THREE.Group;
  readonly crownGeo: THREE.PlaneGeometry;
  readonly crownMat: THREE.ShaderMaterial;
  readonly crownMesh: THREE.Mesh;
  readonly pylonPostMesh: THREE.InstancedMesh;
  readonly pylonHeadMesh: THREE.InstancedMesh;
  readonly pylonHaloMesh: THREE.InstancedMesh;
  readonly pylonCoords: Array<{ x: number; y: number; z: number }>;
  readonly ridgeCoatGeo: THREE.PlaneGeometry;
  readonly ridgeCoatMat: THREE.MeshBasicMaterial;
  readonly ridgeCoatMesh: THREE.Mesh;
}

export interface VlatStrobeKit {
  readonly group: THREE.Group;
  readonly beaconMat: THREE.MeshBasicMaterial;
}

/**
 * Attaches high-contrast CAL FIRE wingtip & dorsal anti-collision beacons to the DC-10 VLAT
 * (strictly emissive MeshBasicMaterial, zero local light overhead).
 */
export function buildVlatStrobeKit(registry: DisposableRegistry): VlatStrobeKit {
  const group = new THREE.Group();
  group.name = 'vlat-strobe-kit';

  const bulbGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const redMat = new THREE.MeshBasicMaterial({ color: '#ff3b30', toneMapped: false });
  const greenMat = new THREE.MeshBasicMaterial({ color: '#22c55e', toneMapped: false });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#ff5a1f', toneMapped: false });

  const portBulb = new THREE.Mesh(bulbGeo, redMat);
  portBulb.position.set(-4.98, 0.72, -1.26);
  const stbdBulb = new THREE.Mesh(bulbGeo, greenMat);
  stbdBulb.position.set(4.98, 0.72, -1.26);
  const dorsalBeacon = new THREE.Mesh(bulbGeo, beaconMat);
  dorsalBeacon.position.set(0, 0.74, -0.1);
  dorsalBeacon.scale.setScalar(1.25);

  group.add(portBulb, stbdBulb, dorsalBeacon);
  registry.trackMany([bulbGeo, redMat, greenMat, beaconMat]);

  return { group, beaconMat };
}

/**
 * Builds the Incident Command Bell-412 Recon Helicopter with batched static geometry
 * (9 draw calls total!) + spinning main/tail rotors + glowing Thermal IR LiDAR cone.
 */
function buildBell412Helicopter(registry: DisposableRegistry): HelicopterAssembly {
  const root = new THREE.Group();
  root.name = 'bell412-recon-helicopter';

  const navyMat = new THREE.MeshStandardMaterial({
    color: '#182b49',
    roughness: 0.34,
    metalness: 0.42,
  });
  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    roughness: 0.30,
    metalness: 0.28,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    roughness: 0.32,
    metalness: 0.22,
    emissive: new THREE.Color('#78350f'),
    emissiveIntensity: 0.24,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0f1f36',
    roughness: 0.12,
    metalness: 0.68,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.44,
    metalness: 0.65,
  });
  const rotorBlurMat = new THREE.MeshBasicMaterial({
    color: '#cbd5e1',
    transparent: true,
    opacity: 0.20,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const strobeMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', toneMapped: false });

  const navyGeo = mergeBatch(
    [
      xformGeo(new THREE.CapsuleGeometry(0.68, 1.55, 6, 12), 0, 0, 0, Math.PI / 2, 0, 0, 0.92, 1.15, 0.88),
      xformGeo(new THREE.CylinderGeometry(0.14, 0.34, 3.25, 10), 0, 0.12, -2.55, Math.PI / 2, 0, 0),
    ],
    registry,
  );
  const navyMesh = new THREE.Mesh(navyGeo, navyMat);
  navyMesh.castShadow = true;
  root.add(navyMesh);

  const whiteGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(0.84, 0.42, 1.85), 0, 0.56, -0.18),
      xformGeo(new THREE.BoxGeometry(1.48, 0.07, 0.36), 0, 0.15, -3.35),
    ],
    registry,
  );
  root.add(new THREE.Mesh(whiteGeo, whiteTrimMat));

  const amberGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(1.30, 0.20, 1.95), 0, -0.05, 0.12),
      xformGeo(new THREE.CylinderGeometry(0.155, 0.24, 1.4, 8), 0, 0.12, -2.65, Math.PI / 2, 0, 0),
      xformGeo(new THREE.BoxGeometry(0.11, 1.25, 0.62), 0, 0.56, -4.18, -0.32, 0, 0),
    ],
    registry,
  );
  root.add(new THREE.Mesh(amberGeo, amberMat));

  const canopyGeo = new THREE.SphereGeometry(0.64, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
  canopyGeo.rotateX(Math.PI * 0.44);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, 0.10, 1.20);
  canopy.scale.set(0.86, 0.72, 1.08);
  root.add(canopy);

  const darkParts: THREE.BufferGeometry[] = [
    xformGeo(new THREE.SphereGeometry(0.24, 10, 8), 0, -0.58, 1.38),
    xformGeo(new THREE.CylinderGeometry(0.09, 0.12, 0.45, 8), 0, 0.94, -0.05),
  ];
  for (const side of [-1, 1]) {
    darkParts.push(
      xformGeo(new THREE.CylinderGeometry(0.055, 0.055, 2.75, 8), side * 0.72, -0.82, 0.18, Math.PI / 2, 0, 0),
    );
    for (const sz of [-0.45, 0.78]) {
      darkParts.push(
        xformGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.62, 6), side * 0.56, -0.55, sz, 0, 0, side * 0.36),
      );
    }
  }
  const darkMetalGeo = mergeBatch(darkParts, registry);
  root.add(new THREE.Mesh(darkMetalGeo, darkMetalMat));

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.16, -0.05);
  const bladeParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    bladeParts.push(
      xformGeo(
        new THREE.BoxGeometry(0.16, 0.03, 3.15),
        Math.sin(angle) * 1.56,
        0,
        Math.cos(angle) * 1.56,
        0,
        angle,
        0,
      ),
    );
  }
  mainRotor.add(new THREE.Mesh(mergeBatch(bladeParts, registry), darkMetalMat));
  const discGeo = new THREE.RingGeometry(0.45, 3.15, 24);
  discGeo.rotateX(-Math.PI / 2);
  const blurDisc = new THREE.Mesh(discGeo, rotorBlurMat);
  blurDisc.position.y = 0.02;
  mainRotor.add(blurDisc);
  root.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.16, 0.74, -4.22);
  const tailBladeGeo = new THREE.BoxGeometry(0.03, 0.98, 0.10);
  tailRotor.add(new THREE.Mesh(tailBladeGeo, amberMat));
  root.add(tailRotor);

  const strobeGeo = mergeBatch(
    [
      xformGeo(new THREE.SphereGeometry(0.11, 8, 6), 0, 1.18, -4.38),
      xformGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), 0, -0.72, 1.48, Math.PI * 0.35, 0, 0),
    ],
    registry,
  );
  root.add(new THREE.Mesh(strobeGeo, strobeMat));

  root.scale.setScalar(1.32);

  const coneGeo = new THREE.ConeGeometry(1.0, 1.0, 22, 1, true);
  coneGeo.translate(0, -0.5, 0);
  const lidarConeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: LIDAR_SCAN_VERTEX_SHADER,
    fragmentShader: LIDAR_SCAN_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#38bdf8') },
      uOpacity: { value: 0.72 },
    },
  });
  lidarConeMat.userData.tvtCustomShader = 'LidarScanConeGLSL';
  const lidarConeMesh = new THREE.Mesh(coneGeo, lidarConeMat);
  lidarConeMesh.renderOrder = 6;

  const ringGeo = new THREE.RingGeometry(2.1, 2.75, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const lidarRingMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const lidarRingMesh = new THREE.Mesh(ringGeo, lidarRingMat);
  lidarRingMesh.renderOrder = 6;

  registry.trackMany([
    navyMat,
    whiteTrimMat,
    amberMat,
    glassMat,
    darkMetalMat,
    rotorBlurMat,
    strobeMat,
    canopyGeo,
    discGeo,
    tailBladeGeo,
    coneGeo,
    lidarConeMat,
    ringGeo,
    lidarRingMat,
  ]);

  return {
    root,
    mainRotor,
    tailRotor,
    strobeMat,
    lidarConeMesh,
    lidarConeMat,
    lidarRingMesh,
    lidarRingMat,
  };
}

/**
 * Builds the Wave 21B Primary Non-Human Actor on Command Ridge:
 * Detailed USFS Red-and-Amber 6x6 Mobile Doppler Fire-Weather Radar Truck parked on a
 * graded crushed-granite tactical turnout pad, featuring:
 *   - Actively rotating roof-mounted parabolic Doppler Radar Dish + sweep fan
 *   - Illuminated exterior live Rothermel GIS CanvasTexture telemetry bay
 *   - Telescopic Rothermel wind-vector arrow vane + spinning 3-cup anemometer mast
 *   - Deployed hydraulic outrigger stabilizers + alternating USFS roof strobe lightbar
 *
 * Strictly batched static geometry + zero PointLights + complete DisposableRegistry tracking.
 */
function buildMobileDopplerRadarRig(registry: DisposableRegistry): MobileDopplerRadarRig {
  const rigRoot = new THREE.Group();
  rigRoot.name = 'MobileDopplerRadarRig';
  rigRoot.rotation.y = RADAR_RIG_YAW;

  const padY = 0.28;

  const granitePadMat = new THREE.MeshStandardMaterial({
    color: '#4e4841',
    roughness: 0.95,
    metalness: 0.04,
  });
  const gravelTopMat = new THREE.MeshStandardMaterial({
    color: '#635b50',
    roughness: 0.94,
    metalness: 0.03,
  });
  const usfsCrimsonMat = new THREE.MeshStandardMaterial({
    color: '#c81e2b',
    roughness: 0.34,
    metalness: 0.28,
    emissive: new THREE.Color('#3d070c'),
    emissiveIntensity: 0.14,
  });
  const usfsWhiteMat = new THREE.MeshStandardMaterial({
    color: '#eef2f6',
    roughness: 0.32,
    metalness: 0.22,
  });
  const usfsAmberMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    roughness: 0.32,
    metalness: 0.24,
    emissive: new THREE.Color('#78350f'),
    emissiveIntensity: 0.28,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: '#1b232e',
    roughness: 0.62,
    metalness: 0.42,
  });
  const steelTrimMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.28,
    metalness: 0.78,
  });
  const cabGlassMat = new THREE.MeshStandardMaterial({
    color: '#0c1b2e',
    roughness: 0.12,
    metalness: 0.72,
  });
  const dishSurfaceMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.28,
    metalness: 0.56,
    side: THREE.DoubleSide,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: '#fef3c7', toneMapped: false });
  const taillightMat = new THREE.MeshBasicMaterial({ color: '#ef4444', toneMapped: false });
  const lightbarLeftMat = new THREE.MeshBasicMaterial({ color: '#ff3b30', toneMapped: false });
  const lightbarRightMat = new THREE.MeshBasicMaterial({ color: '#fbbf24', toneMapped: false });
  const dishEmitterMat = new THREE.MeshBasicMaterial({ color: '#fbbf24', toneMapped: false });
  const dishSweepMat = new THREE.MeshBasicMaterial({
    color: '#fbbf24',
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const mastBeaconMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', toneMapped: false });
  const windVaneGlowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', toneMapped: false });

  // 1. Natural Sloped Crushed-Granite Ridge Turnout Pad (organic tapered embankment blending into hillside)
  const bermGeo = mergeBatch(
    [
      // Tapered octagonal crushed-rock embankment seated deeply into Sierra ridge slope
      xformGeo(new THREE.CylinderGeometry(3.85, 5.25, 2.65, 10), 0.1, padY - 1.38, 0, 0, Math.PI / 10, 0, 1.04, 1.0, 0.64),
      // Natural angular granite talus boulders buttressing the downhill shoulder
      xformGeo(new THREE.IcosahedronGeometry(1.45, 0), -2.55, padY - 0.95, 1.45, 0.2, 0.5, 0.1, 1.35, 0.62, 1.15),
      xformGeo(new THREE.IcosahedronGeometry(1.55, 0), 2.55, padY - 1.02, 1.35, -0.1, 1.1, 0.2, 1.35, 0.65, 1.12),
      xformGeo(new THREE.IcosahedronGeometry(1.42, 0), 0.15, padY - 0.98, 2.05, 0.2, 0.2, -0.1, 1.55, 0.58, 0.95),
      xformGeo(new THREE.IcosahedronGeometry(1.50, 0), -2.4, padY - 1.05, -1.65, 0.1, 0.8, 0.2, 1.4, 0.68, 1.1),
      xformGeo(new THREE.IcosahedronGeometry(1.45, 0), 2.35, padY - 1.05, -1.55, -0.2, 0.4, 0.1, 1.35, 0.65, 1.08),
    ],
    registry,
  );
  const bermMesh = new THREE.Mesh(bermGeo, granitePadMat);
  bermMesh.receiveShadow = true;
  rigRoot.add(bermMesh);

  const padTopGeo = new THREE.CylinderGeometry(3.72, 3.88, 0.14, 10);
  padTopGeo.rotateY(Math.PI / 10);
  padTopGeo.scale(1.02, 1.0, 0.62);
  const padTop = new THREE.Mesh(padTopGeo, gravelTopMat);
  padTop.position.set(0.1, padY - 0.04, 0);
  padTop.receiveShadow = true;
  rigRoot.add(padTop);

  // Sleek 0.90 scale truck sub-group seated cleanly on padY for authentic Sierra ridge proportions
  const truckGroup = new THREE.Group();
  truckGroup.position.set(0.05, padY, 0);
  truckGroup.scale.setScalar(0.90);
  rigRoot.add(truckGroup);

  // 2. Batched Heavy 6x6 Steel Chassis, 6 Off-Road Tires, Bullbar, Outriggers & Telescopic Mast Pole (1 DC!)
  const wheelR = 0.44;
  const axleY = wheelR;
  const chassisParts: THREE.BufferGeometry[] = [
    // Longitudinal I-beam frame rails
    xformGeo(new THREE.BoxGeometry(5.52, 0.24, 0.20), 0.0, 0.64, -0.56),
    xformGeo(new THREE.BoxGeometry(5.52, 0.24, 0.20), 0.0, 0.64, 0.56),
    // Underbody fuel tank & battery box between axles
    xformGeo(new THREE.BoxGeometry(1.22, 0.42, 0.44), -0.42, 0.68, 0.94),
    xformGeo(new THREE.BoxGeometry(1.22, 0.42, 0.44), -0.42, 0.68, -0.94),
    // Front heavy steel bumper, winch drum & tubular bullbar brush guard
    xformGeo(new THREE.BoxGeometry(0.28, 0.34, 2.26), -2.86, 0.74, 0),
    xformGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.54, 10), -2.96, 0.80, 0, Math.PI / 2, 0, 0),
    xformGeo(new THREE.CylinderGeometry(0.045, 0.045, 2.04, 8), -2.94, 1.24, 0, Math.PI / 2, 0, 0),
    xformGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.56, 6), -2.92, 1.00, -0.58),
    xformGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.56, 6), -2.92, 1.00, 0.58),
    // Rear steel step bumper & mudflaps
    xformGeo(new THREE.BoxGeometry(0.24, 0.26, 2.24), 2.82, 0.66, 0),
    xformGeo(new THREE.BoxGeometry(0.05, 0.34, 0.42), 2.46, 0.46, 1.02),
    xformGeo(new THREE.BoxGeometry(0.05, 0.34, 0.42), 2.46, 0.46, -1.02),
    // Side cab mirrors, cab visor & vertical air-intake snorkel
    xformGeo(new THREE.BoxGeometry(0.10, 0.38, 0.16), -1.62, 1.88, 1.22),
    xformGeo(new THREE.BoxGeometry(0.10, 0.38, 0.16), -1.62, 1.88, -1.22),
    xformGeo(new THREE.BoxGeometry(0.26, 0.08, 1.98), -1.78, 2.24, 0, 0, 0, 0.22),
    xformGeo(new THREE.CylinderGeometry(0.06, 0.06, 1.38, 8), -0.68, 1.85, -1.12),
    // Rear shelter access ladder
    xformGeo(new THREE.CylinderGeometry(0.03, 0.03, 1.92, 6), 2.80, 1.66, 0.36),
    xformGeo(new THREE.CylinderGeometry(0.03, 0.03, 1.92, 6), 2.80, 1.66, 0.76),
    // Recessed exterior telemetry bay bezel housing on +Z shelter wall
    xformGeo(new THREE.BoxGeometry(2.46, 1.44, 0.16), 1.15, 1.74, 1.16),
    xformGeo(new THREE.BoxGeometry(2.50, 0.08, 0.42), 1.15, 2.46, 1.30, 0.14, 0, 0),
    // Telescopic Rothermel Weather & Wind-Vector Mast Pole (rear shelter corner)
    xformGeo(new THREE.CylinderGeometry(0.055, 0.095, 4.95, 8), 2.52, 2.75, -0.84),
    // 4 Deployed Hydraulic Outrigger Stabilizer Jacks planted onto pad
    xformGeo(new THREE.BoxGeometry(0.22, 0.22, 0.58), -0.32, 0.62, 1.26),
    xformGeo(new THREE.BoxGeometry(0.22, 0.22, 0.58), -0.32, 0.62, -1.26),
    xformGeo(new THREE.BoxGeometry(0.22, 0.22, 0.58), 2.48, 0.62, 1.26),
    xformGeo(new THREE.BoxGeometry(0.22, 0.22, 0.58), 2.48, 0.62, -1.26),
    xformGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.62, 8), -0.32, 0.34, 1.48),
    xformGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.62, 8), -0.32, 0.34, -1.48),
    xformGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.62, 8), 2.48, 0.34, 1.48),
    xformGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.62, 8), 2.48, 0.34, -1.48),
    // Roof emergency strobe lightbar frame & shelter equipment rack rails
    xformGeo(new THREE.BoxGeometry(0.26, 0.10, 1.38), -1.10, 2.50, 0),
    xformGeo(new THREE.BoxGeometry(2.96, 0.08, 0.08), 1.15, 2.74, 1.02),
    xformGeo(new THREE.BoxGeometry(2.96, 0.08, 0.08), 1.15, 2.74, -1.02),
  ];
  const axleXs = [-1.96, 0.84, 1.94];
  for (const ax of axleXs) {
    for (const side of [-1, 1]) {
      chassisParts.push(
        xformGeo(new THREE.CylinderGeometry(wheelR, wheelR, 0.38, 16), ax, axleY, side * 1.02, Math.PI / 2, 0, 0),
      );
    }
  }
  const chassisMesh = new THREE.Mesh(mergeBatch(chassisParts, registry), chassisMat);
  chassisMesh.castShadow = true;
  truckGroup.add(chassisMesh);

  // 3. Batched USFS Crimson Red Cab, Sloped Hood & Tactical Telemetry Shelter (1 DC!)
  const crimsonParts: THREE.BufferGeometry[] = [
    xformGeo(new THREE.BoxGeometry(1.14, 0.74, 1.94), -2.18, 1.16, 0, 0, 0, 0.06),
    xformGeo(new THREE.BoxGeometry(0.32, 0.64, 1.88), -2.72, 1.10, 0, 0, 0, 0.18),
    xformGeo(new THREE.BoxGeometry(1.22, 1.56, 2.12), -1.12, 1.58, 0),
    xformGeo(new THREE.BoxGeometry(3.16, 1.86, 2.22), 1.15, 1.74, 0),
    // Beveled shelter upper roofline fascia
    xformGeo(new THREE.BoxGeometry(3.08, 0.14, 2.08), 1.15, 2.68, 0),
    // Front wheel arch fenders
    xformGeo(new THREE.BoxGeometry(1.06, 0.14, 0.34), -1.96, 0.98, 1.06),
    xformGeo(new THREE.BoxGeometry(1.06, 0.14, 0.34), -1.96, 0.98, -1.06),
  ];
  const crimsonMesh = new THREE.Mesh(mergeBatch(crimsonParts, registry), usfsCrimsonMat);
  crimsonMesh.castShadow = true;
  crimsonMesh.receiveShadow = true;
  truckGroup.add(crimsonMesh);

  // 4. Batched High-Vis USFS White Trim, Roof Cap, HVAC Pod & Telemetry Collar (1 DC!)
  const whiteParts: THREE.BufferGeometry[] = [
    xformGeo(new THREE.BoxGeometry(3.20, 0.32, 2.26), 1.15, 2.38, 0),
    xformGeo(new THREE.BoxGeometry(1.18, 0.14, 2.08), -1.12, 2.38, 0),
    xformGeo(new THREE.BoxGeometry(0.84, 0.32, 1.28), 0.04, 2.82, 0),
    xformGeo(new THREE.SphereGeometry(0.34, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), 2.18, 2.66, 0.42),
  ];
  const whiteMesh = new THREE.Mesh(mergeBatch(whiteParts, registry), usfsWhiteMat);
  whiteMesh.castShadow = true;
  truckGroup.add(whiteMesh);

  // 5. Batched Safety Amber Chevron Stripes, Stabilizer Footpads & Mast Collars (1 DC!)
  const amberParts: THREE.BufferGeometry[] = [
    xformGeo(new THREE.BoxGeometry(3.22, 0.18, 2.26), 1.15, 1.04, 0),
    xformGeo(new THREE.BoxGeometry(1.24, 0.16, 2.16), -1.12, 1.18, 0),
    xformGeo(new THREE.BoxGeometry(0.10, 0.36, 2.10), 2.74, 1.14, 0),
    // 4 Stabilizer Outrigger Footpads grounded solidly on turnout pad
    xformGeo(new THREE.BoxGeometry(0.38, 0.08, 0.38), -0.32, 0.04, 1.48),
    xformGeo(new THREE.BoxGeometry(0.38, 0.08, 0.38), -0.32, 0.04, -1.48),
    xformGeo(new THREE.BoxGeometry(0.38, 0.08, 0.38), 2.48, 0.04, 1.48),
    xformGeo(new THREE.BoxGeometry(0.38, 0.08, 0.38), 2.48, 0.04, -1.48),
    // Telescopic mast collar bands
    xformGeo(new THREE.CylinderGeometry(0.105, 0.105, 0.16, 8), 2.52, 3.22, -0.84),
    xformGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 8), 2.52, 4.22, -0.84),
  ];
  truckGroup.add(new THREE.Mesh(mergeBatch(amberParts, registry), usfsAmberMat));

  // Low-profile reflective safety markers on turnout shoulder
  const bollardGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.06, 0.075, 0.56, 8), -2.85, padY + 0.28, 1.65),
      xformGeo(new THREE.CylinderGeometry(0.06, 0.075, 0.56, 8), 3.05, padY + 0.28, 1.65),
      xformGeo(new THREE.CylinderGeometry(0.06, 0.075, 0.56, 8), -2.85, padY + 0.28, -1.65),
      xformGeo(new THREE.CylinderGeometry(0.06, 0.075, 0.56, 8), 3.05, padY + 0.28, -1.65),
    ],
    registry,
  );
  rigRoot.add(new THREE.Mesh(bollardGeo, usfsAmberMat));

  // 6. Batched Brushed Steel Wheel Hubs, Front Grille, Shelter Cooling Louvers, Exhaust & Radar Pedestal (1 DC!)
  const steelParts: THREE.BufferGeometry[] = [
    xformGeo(new THREE.BoxGeometry(0.08, 0.50, 1.18), -2.86, 1.16, 0),
    // Corrugated HVAC louver vents on rear shelter door
    xformGeo(new THREE.BoxGeometry(0.08, 0.62, 0.72), 2.75, 1.92, -0.35),
    xformGeo(new THREE.CylinderGeometry(0.06, 0.06, 1.65, 8), -0.48, 1.86, 1.12),
    // Roof hydraulic radar pedestal cylinder & flange
    xformGeo(new THREE.CylinderGeometry(0.28, 0.36, 0.24, 12), 1.15, 2.76, 0),
    xformGeo(new THREE.CylinderGeometry(0.16, 0.20, 0.72, 10), 1.15, 3.20, 0),
  ];
  for (const ax of axleXs) {
    for (const side of [-1, 1]) {
      steelParts.push(
        xformGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.42, 10), ax, axleY, side * 1.02, Math.PI / 2, 0, 0),
      );
    }
  }
  truckGroup.add(new THREE.Mesh(mergeBatch(steelParts, registry), steelTrimMat));

  // 7. Batched Tinted Armored Cab Windshield & Side Windows (1 DC!)
  const glassGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(0.10, 0.62, 1.84), -1.73, 1.88, 0, 0, 0, -0.18),
      xformGeo(new THREE.BoxGeometry(0.84, 0.56, 2.16), -1.16, 1.90, 0),
      xformGeo(new THREE.BoxGeometry(0.82, 0.46, 0.08), 1.15, 1.92, -1.13),
    ],
    registry,
  );
  truckGroup.add(new THREE.Mesh(glassGeo, cabGlassMat));

  // 8. Emissive Headlights, Taillights & Alternating Roof Emergency Strobe Lightbar (0 PointLights!)
  const headlightsGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(0.08, 0.16, 0.28), -2.86, 1.14, 0.72),
      xformGeo(new THREE.BoxGeometry(0.08, 0.16, 0.28), -2.86, 1.14, -0.72),
    ],
    registry,
  );
  truckGroup.add(new THREE.Mesh(headlightsGeo, headlightMat));

  const taillightsGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(0.08, 0.16, 0.24), 2.76, 1.06, 0.80),
      xformGeo(new THREE.BoxGeometry(0.08, 0.16, 0.24), 2.76, 1.06, -0.80),
    ],
    registry,
  );
  truckGroup.add(new THREE.Mesh(taillightsGeo, taillightMat));

  const strobeLensGeo = new THREE.BoxGeometry(0.24, 0.14, 0.58);
  const leftStrobe = new THREE.Mesh(strobeLensGeo, lightbarLeftMat);
  leftStrobe.position.set(-1.10, 2.58, 0.36);
  const rightStrobe = new THREE.Mesh(strobeLensGeo, lightbarRightMat);
  rightStrobe.position.set(-1.10, 2.58, -0.36);
  truckGroup.add(leftStrobe, rightStrobe);

  // 9. Illuminated Exterior Rothermel GIS Telemetry Bay Screen (facing +Z Hero & Tour Stop 1!)
  const screenTextures: Record<WildfireActivityPhaseId, THREE.CanvasTexture | null> = {
    recon: createRothermelTacticalScreenTexture('recon'),
    airtanker: createRothermelTacticalScreenTexture('airtanker'),
    wind_gust: createRothermelTacticalScreenTexture('wind_gust'),
    line_held: createRothermelTacticalScreenTexture('line_held'),
  };
  const screenGeo = new THREE.PlaneGeometry(2.30, 1.28);
  const screenMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    map: screenTextures.recon,
    toneMapped: false,
  });
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(1.15, 1.74, 1.255);
  truckGroup.add(screenMesh);

  // 10. Actively Rotating Doppler Fire-Weather Radar Dish Turret (azimuth + elevation yoke!)
  const dishOriginLocal = new THREE.Vector3(0.05 + 1.15 * 0.90, padY + 3.68 * 0.90, 0);
  const radarTurret = new THREE.Group();
  radarTurret.name = 'doppler-radar-turret';
  radarTurret.position.set(1.15, 3.68, 0);
  truckGroup.add(radarTurret);

  const yokeGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(0.46, 0.18, 0.42), 0, -0.06, 0),
      xformGeo(new THREE.BoxGeometry(0.10, 0.44, 0.18), -0.22, 0.16, 0),
      xformGeo(new THREE.BoxGeometry(0.10, 0.44, 0.18), 0.22, 0.16, 0),
    ],
    registry,
  );
  radarTurret.add(new THREE.Mesh(yokeGeo, steelTrimMat));

  const radarDishPitch = new THREE.Group();
  radarDishPitch.position.set(0, 0.28, 0);
  radarTurret.add(radarDishPitch);

  // Concave parabolic Doppler radar dish opening toward +Z
  const dishShellGeo = new THREE.SphereGeometry(0.96, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.36);
  dishShellGeo.rotateX(-Math.PI / 2);
  dishShellGeo.translate(0, 0, 0.72);
  const dishShell = new THREE.Mesh(dishShellGeo, dishSurfaceMat);
  dishShell.castShadow = true;
  radarDishPitch.add(dishShell);

  // Amber dish outer rim bezel + inner metallic radial stiffening ribs + tripod feed-horn struts
  const dishRimGeo = new THREE.TorusGeometry(0.86, 0.055, 8, 24);
  dishRimGeo.translate(0, 0, 0.31);
  radarDishPitch.add(new THREE.Mesh(dishRimGeo, usfsAmberMat));

  const strutsGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.88, 6), 0, 0.36, 0.56, 0.95, 0, 0),
      xformGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.88, 6), -0.32, -0.22, 0.56, -0.52, 0, 0.78),
      xformGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.88, 6), 0.32, -0.22, 0.56, -0.52, 0, -0.78),
      // Cross structural ribs across concave dish face
      xformGeo(new THREE.BoxGeometry(1.56, 0.032, 0.032), 0, 0, 0.22),
      xformGeo(new THREE.BoxGeometry(0.032, 1.56, 0.032), 0, 0, 0.22),
      // Dish backing structural hub
      xformGeo(new THREE.CylinderGeometry(0.24, 0.30, 0.26, 10), 0, 0, -0.26, Math.PI / 2, 0, 0),
    ],
    registry,
  );
  radarDishPitch.add(new THREE.Mesh(strutsGeo, chassisMat));

  // Glowing central X-band Doppler emitter feed horn + crisp pulsing focal emission rings (no flat cartoon cone!)
  const emitterGeo = new THREE.SphereGeometry(0.13, 10, 8);
  const emitterMesh = new THREE.Mesh(emitterGeo, dishEmitterMat);
  emitterMesh.position.set(0, 0, 0.78);
  radarDishPitch.add(emitterMesh);

  const sweepConeGeo = mergeBatch(
    [
      xformGeo(new THREE.TorusGeometry(0.32, 0.022, 6, 18), 0, 0, 1.05),
      xformGeo(new THREE.TorusGeometry(0.56, 0.018, 6, 20), 0, 0, 1.48),
      xformGeo(new THREE.TorusGeometry(0.82, 0.014, 6, 22), 0, 0, 1.98),
    ],
    registry,
  );
  const sweepCone = new THREE.Mesh(sweepConeGeo, dishSweepMat);
  sweepCone.renderOrder = 6;
  radarDishPitch.add(sweepCone);

  // 11. Illuminated Live Rothermel Wind-Vector Arrow Vane + Spinning 3-Cup Anemometer + Mast Beacon
  const mastBeaconGeo = new THREE.SphereGeometry(0.18, 10, 8);
  const mastBeacon = new THREE.Mesh(mastBeaconGeo, mastBeaconMat);
  mastBeacon.position.set(2.52, 5.28, -0.84);
  truckGroup.add(mastBeacon);

  const anemometerRotor = new THREE.Group();
  anemometerRotor.position.set(2.52, 4.78, -0.84);
  const anemArmParts: THREE.BufferGeometry[] = [];
  const anemCupParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    anemArmParts.push(
      xformGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.64, 6), ca * 0.32, 0, sa * 0.32, 0, -a, Math.PI / 2),
    );
    anemCupParts.push(
      xformGeo(new THREE.SphereGeometry(0.088, 8, 6), ca * 0.64, 0, sa * 0.64),
    );
  }
  anemometerRotor.add(
    new THREE.Mesh(mergeBatch(anemArmParts, registry), steelTrimMat),
    new THREE.Mesh(mergeBatch(anemCupParts, registry), usfsAmberMat),
  );
  truckGroup.add(anemometerRotor);

  const windVanePivot = new THREE.Group();
  windVanePivot.position.set(2.52, 4.18, -0.84);
  const vaneShaftGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.024, 0.024, 1.05, 6), 0, 0, 0, Math.PI / 2, 0, 0),
      xformGeo(new THREE.BoxGeometry(0.04, 0.34, 0.36), 0, 0.04, -0.44),
    ],
    registry,
  );
  const vaneArrowGeo = new THREE.ConeGeometry(0.13, 0.38, 8);
  vaneArrowGeo.rotateX(Math.PI / 2);
  vaneArrowGeo.translate(0, 0, 0.62);
  windVanePivot.add(
    new THREE.Mesh(vaneShaftGeo, steelTrimMat),
    new THREE.Mesh(vaneArrowGeo, windVaneGlowMat),
  );
  truckGroup.add(windVanePivot);

  registry.trackMany([
    granitePadMat,
    gravelTopMat,
    usfsCrimsonMat,
    usfsWhiteMat,
    usfsAmberMat,
    chassisMat,
    steelTrimMat,
    cabGlassMat,
    dishSurfaceMat,
    headlightMat,
    taillightMat,
    lightbarLeftMat,
    lightbarRightMat,
    dishEmitterMat,
    dishSweepMat,
    mastBeaconMat,
    windVaneGlowMat,
    padTopGeo,
    strobeLensGeo,
    screenGeo,
    screenMat,
    dishShellGeo,
    dishRimGeo,
    emitterGeo,
    mastBeaconGeo,
    vaneArrowGeo,
  ]);
  for (const tex of Object.values(screenTextures)) {
    if (tex) registry.track(tex);
  }

  return {
    rigRoot,
    radarTurret,
    radarDishPitch,
    dishEmitterMat,
    dishSweepMat,
    anemometerRotor,
    windVanePivot,
    windVaneGlowMat,
    mastBeaconMat,
    lightbarLeftMat,
    lightbarRightMat,
    screenMat,
    screenTextures,
    dishOriginLocal,
  };
}

/**
 * Builds the Wave 21B Secondary Non-Human Actor:
 * Autonomous Tracked Fire-Line Dozer (USFS Robotic Firebreak Crawler) actively grading a
 * defensive mineral-earth containment line along the ridge flank in sync with all 4 phases.
 */
function buildAutonomousFirelineDozer(registry: DisposableRegistry): AutonomousFirelineDozer {
  const root = new THREE.Group();
  root.name = 'AutonomousFirelineDozer';

  const dozerYellowMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    roughness: 0.38,
    metalness: 0.24,
    emissive: new THREE.Color('#614404'),
    emissiveIntensity: 0.18,
  });
  const dozerDarkSteelMat = new THREE.MeshStandardMaterial({
    color: '#1d242e',
    roughness: 0.58,
    metalness: 0.56,
  });
  const dozerBladeSteelMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.34,
    metalness: 0.72,
  });
  const sensorWhiteMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.30,
    metalness: 0.25,
  });
  const workLampMat = new THREE.MeshBasicMaterial({ color: '#fef9c3', toneMapped: false });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', toneMapped: false });

  // 1. Batched Heavy Steel Caterpillar Tracks, Undercarriage, Exhaust & Rear Ripper (1 DC!)
  const darkParts: THREE.BufferGeometry[] = [
    // Lower armored belly pan
    xformGeo(new THREE.BoxGeometry(1.18, 0.36, 2.02), 0, 0.42, -0.05),
    // Twin heavy caterpillar track treads & roller frames
    xformGeo(new THREE.BoxGeometry(0.52, 0.72, 2.46), -0.88, 0.38, -0.05),
    xformGeo(new THREE.BoxGeometry(0.52, 0.72, 2.46), 0.88, 0.38, -0.05),
    // Rounded front idler & rear tension ends on tracks
    xformGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.54, 10), -0.88, 0.38, 1.15, 0, 0, Math.PI / 2),
    xformGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.54, 10), 0.88, 0.38, 1.15, 0, 0, Math.PI / 2),
    xformGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.54, 10), -0.88, 0.38, -1.25, 0, 0, Math.PI / 2),
    xformGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.54, 10), 0.88, 0.38, -1.25, 0, 0, Math.PI / 2),
    // Rear hydraulic 3-shank earth ripper bar & teeth
    xformGeo(new THREE.BoxGeometry(1.42, 0.22, 0.24), 0, 0.62, -1.44),
    xformGeo(new THREE.BoxGeometry(0.10, 0.52, 0.14), -0.46, 0.36, -1.56, 0.22, 0, 0),
    xformGeo(new THREE.BoxGeometry(0.10, 0.52, 0.14), 0.0, 0.36, -1.56, 0.22, 0, 0),
    xformGeo(new THREE.BoxGeometry(0.10, 0.52, 0.14), 0.46, 0.36, -1.56, 0.22, 0, 0),
    // Sloped vertical exhaust stack & radiator grille
    xformGeo(new THREE.CylinderGeometry(0.065, 0.08, 0.96, 8), 0.34, 1.48, 0.56),
    xformGeo(new THREE.BoxGeometry(0.84, 0.64, 0.10), 0, 0.96, 1.04),
    // Unmanned ROPS/FOPS Forestry Brush-Deflector Roll-Cage Struts
    xformGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.86, 6), -0.52, 1.46, -0.88),
    xformGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.86, 6), 0.52, 1.46, -0.88),
    xformGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.96, 6), -0.52, 1.46, -0.02, -0.22, 0, 0),
    xformGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.96, 6), 0.52, 1.46, -0.02, -0.22, 0, 0),
    // Rear whip comms antenna mast
    xformGeo(new THREE.CylinderGeometry(0.02, 0.03, 1.25, 6), -0.48, 2.30, -0.86),
  ];
  const darkMesh = new THREE.Mesh(mergeBatch(darkParts, registry), dozerDarkSteelMat);
  darkMesh.castShadow = true;
  root.add(darkMesh);

  // 2. Batched USFS Safety Amber-Yellow Armored Hull, Engine Hood & Sensor Canopy Roof (1 DC!)
  const yellowParts: THREE.BufferGeometry[] = [
    // Heavy forward diesel-hybrid engine hood
    xformGeo(new THREE.BoxGeometry(1.16, 0.88, 1.72), 0, 0.98, 0.16),
    // Rear autonomous battery / hydraulic winch housing
    xformGeo(new THREE.BoxGeometry(1.26, 0.78, 0.86), 0, 1.02, -0.92),
    // Track top mud fenders
    xformGeo(new THREE.BoxGeometry(0.58, 0.10, 1.72), -0.88, 0.80, -0.08),
    xformGeo(new THREE.BoxGeometry(0.58, 0.10, 1.72), 0.88, 0.80, -0.08),
    // Armored unmanned ROPS sensor canopy roof
    xformGeo(new THREE.BoxGeometry(1.24, 0.16, 1.18), 0, 1.84, -0.46),
  ];
  const yellowMesh = new THREE.Mesh(mergeBatch(yellowParts, registry), dozerYellowMat);
  yellowMesh.castShadow = true;
  root.add(yellowMesh);

  // 3. Spinning High-Drive Sprocket Hubs (left & right visual track-churn motion!)
  const sprocketGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.58, 8), 0, 0, 0, 0, 0, Math.PI / 2),
      xformGeo(new THREE.BoxGeometry(0.60, 0.64, 0.10), 0, 0, 0),
      xformGeo(new THREE.BoxGeometry(0.60, 0.10, 0.64), 0, 0, 0),
    ],
    registry,
  );
  const leftSprocket = new THREE.Group();
  leftSprocket.position.set(-0.88, 0.58, -0.92);
  leftSprocket.add(new THREE.Mesh(sprocketGeo, dozerBladeSteelMat));
  const rightSprocket = new THREE.Group();
  rightSprocket.position.set(0.88, 0.58, -0.92);
  rightSprocket.add(new THREE.Mesh(sprocketGeo, dozerBladeSteelMat));
  root.add(leftSprocket, rightSprocket);

  // 4. Dual RTK-GPS White Domes + Spinning 360-deg Solid-State Autonomy LiDAR Turret + Front LED Work Lamps
  const gpsGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.14, 10), -0.46, 1.98, -0.22),
      xformGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.14, 10), 0.46, 1.98, -0.22),
    ],
    registry,
  );
  root.add(new THREE.Mesh(gpsGeo, sensorWhiteMat));

  const lidarPuck = new THREE.Group();
  lidarPuck.position.set(0, 2.02, -0.46);
  const puckBodyGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.24, 12), 0, 0, 0),
      xformGeo(new THREE.BoxGeometry(0.42, 0.06, 0.08), 0, 0.04, 0),
    ],
    registry,
  );
  const puckRingGeo = new THREE.TorusGeometry(0.20, 0.036, 8, 16);
  puckRingGeo.rotateX(Math.PI / 2);
  const puckRing = new THREE.Mesh(puckRingGeo, beaconMat);
  puckRing.position.y = 0.04;
  lidarPuck.add(new THREE.Mesh(puckBodyGeo, dozerDarkSteelMat), puckRing);
  root.add(lidarPuck);

  const workLampsGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(0.22, 0.12, 0.08), -0.42, 1.80, 0.14),
      xformGeo(new THREE.BoxGeometry(0.22, 0.12, 0.08), 0.42, 1.80, 0.14),
    ],
    registry,
  );
  root.add(new THREE.Mesh(workLampsGeo, workLampMat));

  // 5. Articulated Heavy Curved Steel Bulldozer Blade & Hydraulic Push-Arms
  const bladePivot = new THREE.Group();
  bladePivot.position.set(0, 0.48, 0.55);
  root.add(bladePivot);

  const pushArmsGeo = mergeBatch(
    [
      // Left & right massive hydraulic push arms
      xformGeo(new THREE.BoxGeometry(0.16, 0.18, 1.18), -1.16, -0.02, 0.56),
      xformGeo(new THREE.BoxGeometry(0.16, 0.18, 1.18), 1.16, -0.02, 0.56),
      // Upper hydraulic lift struts
      xformGeo(new THREE.CylinderGeometry(0.055, 0.065, 0.88, 8), -0.58, 0.36, 0.72, 0.65, 0, 0),
      xformGeo(new THREE.CylinderGeometry(0.055, 0.065, 0.88, 8), 0.58, 0.36, 0.72, 0.65, 0, 0),
    ],
    registry,
  );
  bladePivot.add(new THREE.Mesh(pushArmsGeo, dozerYellowMat));

  const moldboardGeo = mergeBatch(
    [
      // Main curved steel bulldozer moldboard (2.78 wide!)
      xformGeo(new THREE.BoxGeometry(2.78, 0.62, 0.18), 0, 0.12, 1.18, -0.18, 0, 0),
      // Lower cutting-edge lip
      xformGeo(new THREE.BoxGeometry(2.82, 0.22, 0.22), 0, -0.22, 1.25, 0.22, 0, 0),
      // Top earth spill-guard crest
      xformGeo(new THREE.BoxGeometry(2.68, 0.22, 0.16), 0, 0.48, 1.10, 0.28, 0, 0),
      // Left & right angled side cutting end-bits
      xformGeo(new THREE.BoxGeometry(0.12, 0.78, 0.42), -1.40, 0.12, 1.24, 0, 0.18, 0),
      xformGeo(new THREE.BoxGeometry(0.12, 0.78, 0.42), 1.40, 0.12, 1.24, 0, -0.18, 0),
    ],
    registry,
  );
  const moldboardMesh = new THREE.Mesh(moldboardGeo, dozerBladeSteelMat);
  moldboardMesh.castShadow = true;
  bladePivot.add(moldboardMesh);

  // 6. Freshly Cut Terrain-Contoured Mineral-Earth Firebreak Strip
  const firebreakGeo = new THREE.PlaneGeometry(1, 1, 20, 2);
  const firebreakMat = new THREE.MeshStandardMaterial({
    color: '#6b4c35',
    roughness: 0.96,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const firebreakMesh = new THREE.Mesh(firebreakGeo, firebreakMat);
  firebreakMesh.receiveShadow = true;
  firebreakMesh.frustumCulled = false;

  // 7. Churning Mineral-Soil Dust Berm Puffs at Blade Corners (1 InstancedMesh, 8 puffs!)
  const dustGeo = new THREE.DodecahedronGeometry(0.32, 0);
  const dustMat = new THREE.MeshBasicMaterial({
    color: '#c2a07a',
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, 8);
  dustMesh.frustumCulled = false;

  registry.trackMany([
    dozerYellowMat,
    dozerDarkSteelMat,
    dozerBladeSteelMat,
    sensorWhiteMat,
    workLampMat,
    beaconMat,
    puckRingGeo,
    firebreakGeo,
    firebreakMat,
    dustGeo,
    dustMat,
  ]);

  return {
    root,
    bladePivot,
    leftSprocket,
    rightSprocket,
    lidarPuck,
    beaconMat,
    firebreakGeo,
    firebreakMesh,
    dustMesh,
    dustMat,
  };
}

function buildTelemetryUplinkArc(
  name: string,
  initialColorHex: string,
  registry: DisposableRegistry,
): TelemetryUplinkArc {
  const geo = new THREE.PlaneGeometry(1, 1, 20, 1);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: UPLINK_ARC_VERTEX_SHADER,
    fragmentShader: UPLINK_ARC_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(initialColorHex) },
      uOpacity: { value: 0.72 },
    },
  });
  mat.userData.tvtCustomShader = 'TelemetryUplinkArcGLSL';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;

  registry.trackMany([geo, mat]);
  return { geo, mat, mesh };
}

function buildEmeraldContainmentPerimeter(registry: DisposableRegistry): EmeraldPerimeterAssembly {
  const root = new THREE.Group();
  root.name = 'emerald-containment-crown';

  const crownGeo = new THREE.PlaneGeometry(1, 1, 28, 2);
  const crownMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: EMERALD_CROWN_VERTEX_SHADER,
    fragmentShader: EMERALD_CROWN_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 0 },
    },
  });
  crownMat.userData.tvtCustomShader = 'EmeraldContainmentCrownGLSL';
  const crownMesh = new THREE.Mesh(crownGeo, crownMat);
  crownMesh.renderOrder = 6;
  crownMesh.frustumCulled = false;
  root.add(crownMesh);

  const pylonBodyGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.2, 8);
  pylonBodyGeo.translate(0, 1.0, 0);
  const pylonHeadGeo = new THREE.OctahedronGeometry(0.42, 0);
  pylonHeadGeo.translate(0, 2.45, 0);
  const haloGeo = new THREE.RingGeometry(0.75, 1.05, 16);
  haloGeo.rotateX(-Math.PI / 2);

  const pylonBaseMat = new THREE.MeshStandardMaterial({
    color: '#0f2922',
    roughness: 0.4,
    metalness: 0.55,
  });
  const pylonGlowMat = new THREE.MeshBasicMaterial({
    color: '#34d399',
    toneMapped: false,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: '#22c55e',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });

  const pylonCount = 7;
  const pylonPostMesh = new THREE.InstancedMesh(pylonBodyGeo, pylonBaseMat, pylonCount);
  const pylonHeadMesh = new THREE.InstancedMesh(pylonHeadGeo, pylonGlowMat, pylonCount);
  const pylonHaloMesh = new THREE.InstancedMesh(haloGeo, haloMat, pylonCount);
  pylonPostMesh.frustumCulled = false;
  pylonHeadMesh.frustumCulled = false;
  pylonHaloMesh.frustumCulled = false;
  root.add(pylonPostMesh, pylonHeadMesh, pylonHaloMesh);

  const pylonCoords: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < pylonCount; i++) {
    pylonCoords.push({ x: 0, y: 0, z: 0 });
  }

  const ridgeCoatGeo = new THREE.PlaneGeometry(1, 1, 24, 2);
  const ridgeCoatMat = new THREE.MeshBasicMaterial({
    color: '#e11d48',
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const ridgeCoatMesh = new THREE.Mesh(ridgeCoatGeo, ridgeCoatMat);
  ridgeCoatMesh.renderOrder = 4;
  ridgeCoatMesh.frustumCulled = false;

  registry.trackMany([
    crownGeo,
    crownMat,
    pylonBodyGeo,
    pylonHeadGeo,
    haloGeo,
    pylonBaseMat,
    pylonGlowMat,
    haloMat,
    ridgeCoatGeo,
    ridgeCoatMat,
  ]);

  return {
    root,
    crownGeo,
    crownMat,
    crownMesh,
    pylonPostMesh,
    pylonHeadMesh,
    pylonHaloMesh,
    pylonCoords,
    ridgeCoatGeo,
    ridgeCoatMat,
    ridgeCoatMesh,
  };
}

/**
 * Complete Wave 21B Context-Authentic Non-Human Living World Actor Rig for Sierra Canyon:
 * - Incident Command Bell-412 Recon Helicopter + Glowing Thermal IR LiDAR Cone
 * - Mobile Doppler Fire-Weather Radar Truck & Spinning Dish Mast + Live Rothermel Map Bay
 * - Autonomous Tracked Fire-Line Dozer grading a real mineral-earth defensive flank line
 * - Animated Pulsing Telemetry Uplink Arcs (TelemetryUplinkArcGLSL) linking Radar <-> Air/Ground Assets
 * - Emerald Containment Perimeter Crown (Phase 4) + Fresh Phos-Chek Ridge Coat Sheen (Phase 2)
 *
 * Strictly emissive-only accents (0 PointLights), batched draw calls, zero per-frame allocations,
 * and complete GPU disposal.
 */
export class LivingWildfireActors {
  private readonly heli: HelicopterAssembly;
  private readonly radarRig: MobileDopplerRadarRig;
  private readonly dozer: AutonomousFirelineDozer;
  private readonly uplinkHeli: TelemetryUplinkArc;
  private readonly uplinkVlat: TelemetryUplinkArc;
  private readonly uplinkDozer: TelemetryUplinkArc;
  private readonly perimeter: EmeraldPerimeterAssembly;
  private readonly scene: THREE.Scene;

  // Pre-allocated zero-GC scratch vectors/quaternions/colors
  private readonly scratchOrigin = new THREE.Vector3();
  private readonly scratchTarget = new THREE.Vector3();
  private readonly scratchDelta = new THREE.Vector3();
  private readonly scratchDir = new THREE.Vector3();
  private readonly scratchDown = new THREE.Vector3(0, -1, 0);
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly scratchNormal = new THREE.Vector3();
  private readonly scratchQuatA = new THREE.Quaternion();
  private readonly scratchQuatB = new THREE.Quaternion();
  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchDishWorld = new THREE.Vector3();
  private readonly scratchCyan = new THREE.Color('#38bdf8');
  private readonly scratchAmber = new THREE.Color('#fbbf24');
  private readonly scratchEmerald = new THREE.Color('#34d399');
  private readonly scratchEmber = new THREE.Color('#f97316');
  private readonly scratchRedBright = new THREE.Color('#ff3b30');
  private readonly scratchRedDim = new THREE.Color('#4a1010');
  private readonly scratchAmberDim = new THREE.Color('#573c08');

  private lastScreenMode: WildfireActivityPhaseId = 'recon';
  private lastRidgeSignature = '';
  private lastTrenchSig = '';
  private disposed = false;

  public constructor(scene: THREE.Scene, registry: DisposableRegistry, initialSlopeDeg: number) {
    this.scene = scene;
    this.heli = buildBell412Helicopter(registry);
    this.radarRig = buildMobileDopplerRadarRig(registry);
    this.dozer = buildAutonomousFirelineDozer(registry);
    this.uplinkHeli = buildTelemetryUplinkArc('telemetry-uplink-heli', '#38bdf8', registry);
    this.uplinkVlat = buildTelemetryUplinkArc('telemetry-uplink-vlat', '#fbbf24', registry);
    this.uplinkDozer = buildTelemetryUplinkArc('telemetry-uplink-dozer', '#f59e0b', registry);
    this.perimeter = buildEmeraldContainmentPerimeter(registry);

    this.scene.add(
      this.heli.root,
      this.heli.lidarConeMesh,
      this.heli.lidarRingMesh,
      this.radarRig.rigRoot,
      this.dozer.root,
      this.dozer.firebreakMesh,
      this.dozer.dustMesh,
      this.uplinkHeli.mesh,
      this.uplinkVlat.mesh,
      this.uplinkDozer.mesh,
      this.perimeter.root,
      this.perimeter.ridgeCoatMesh,
    );

    this.seatCommandPostOnTerrain(initialSlopeDeg);
    this.rebuildFirebreakStripGeometry(initialSlopeDeg, 0.55);
  }

  public seatCommandPostOnTerrain(slopeDeg: number): void {
    const [cx, cz] = COMMAND_POST_XZ;
    const gy = sampleSierraElevation(cx, cz, slopeDeg);
    this.radarRig.rigRoot.position.set(cx, gy, cz);
    this.radarRig.rigRoot.updateMatrixWorld(true);
    this.lastTrenchSig = '';
  }

  private rebuildFirebreakStripGeometry(slopeDeg: number, trenchFraction: number): void {
    const sig = `${slopeDeg.toFixed(1)}|${trenchFraction.toFixed(2)}`;
    if (sig === this.lastTrenchSig) return;
    this.lastTrenchSig = sig;

    const [sx, sz] = DOZER_CORRIDOR_START_XZ;
    const [ex, ez] = DOZER_CORRIDOR_END_XZ;
    const dx = ex - sx;
    const dz = ez - sz;
    const len = Math.hypot(dx, dz) || 1;
    const px = -dz / len;
    const pz = dx / len;

    const pos = this.dozer.firebreakGeo.attributes.position as THREE.BufferAttribute;
    const cols = 21;
    const rows = 3;
    const halfW = 1.52;
    const activeEnd = Math.max(0.25, Math.min(1.0, trenchFraction));

    for (let r = 0; r < rows; r++) {
      const across = (r - 1) * halfW;
      const bermLift = r === 1 ? 0.14 : 0.24; // Subtle raised mineral-earth edge berms
      for (let c = 0; c < cols; c++) {
        const t = (c / (cols - 1)) * activeEnd;
        const wx = sx + dx * t + px * across;
        const wz = sz + dz * t + pz * across;
        const gy = sampleSierraElevation(wx, wz, slopeDeg);
        pos.setXYZ(r * cols + c, wx, gy + bermLift, wz);
      }
    }
    pos.needsUpdate = true;
    this.dozer.firebreakGeo.computeVertexNormals();
  }

  private updateParabolicUplinkArc(
    arc: TelemetryUplinkArc,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    archHeight: number,
    ribbonHalfWidth: number,
    animTime: number,
    color: THREE.Color,
    opacity: number,
  ): void {
    arc.mesh.visible = opacity > 0.04;
    if (!arc.mesh.visible) return;

    arc.mat.uniforms.uTime.value = animTime;
    (arc.mat.uniforms.uColor.value as THREE.Color).copy(color);
    arc.mat.uniforms.uOpacity.value = opacity;

    const pos = arc.geo.attributes.position as THREE.BufferAttribute;
    const cols = 21;
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5 + archHeight;
    const mz = (az + bz) * 0.5;

    for (let c = 0; c < cols; c++) {
      const t = c / (cols - 1);
      const omt = 1.0 - t;
      const px = omt * omt * ax + 2 * omt * t * mx + t * t * bx;
      const py = omt * omt * ay + 2 * omt * t * my + t * t * bz;
      const pz = omt * omt * az + 2 * omt * t * mz + t * t * bz;

      pos.setXYZ(c, px, py + ribbonHalfWidth, pz);
      pos.setXYZ(cols + c, px, py - ribbonHalfWidth, pz);
    }
    pos.needsUpdate = true;
  }

  /**
   * Rebuilds terrain-hugging vertices for both the Emerald Containment Perimeter Crown
   * and the Phos-Chek Ridge Coat Sheen ONLY when ridge geometry or slope changes.
   */
  public syncContainmentRidgeGeometry(
    retCenterX: number,
    retCenterZ: number,
    retTangentX: number,
    retTangentZ: number,
    windDirX: number,
    windDirZ: number,
    retHalfLen: number,
    slopeDeg: number,
  ): void {
    const sig = `${retCenterX.toFixed(1)}|${retCenterZ.toFixed(1)}|${retTangentX.toFixed(2)}|${retHalfLen.toFixed(1)}|${slopeDeg.toFixed(1)}`;
    if (sig === this.lastRidgeSignature) return;
    this.lastRidgeSignature = sig;

    let rnx = -retTangentZ;
    let rnz = retTangentX;
    if (rnx * windDirX + rnz * windDirZ < 0) {
      rnx = -rnx;
      rnz = -rnz;
    }

    const clampC = (v: number) => Math.max(-TERRAIN_HALF_SIZE + 2, Math.min(TERRAIN_HALF_SIZE - 2, v));

    const crownPos = this.perimeter.crownGeo.attributes.position as THREE.BufferAttribute;
    const cols = 29;
    const rows = 3;
    const crownHeight = 3.85;
    for (let r = 0; r < rows; r++) {
      const vFrac = 1.0 - r / (rows - 1);
      for (let c = 0; c < cols; c++) {
        const uFrac = c / (cols - 1);
        const s = (uFrac - 0.5) * 2.0;
        const rTang = s * retHalfLen * 1.06;
        const arcBow = -0.14 * retHalfLen * s * s;
        const wx = clampC(retCenterX + retTangentX * rTang + rnx * arcBow);
        const wz = clampC(retCenterZ + retTangentZ * rTang + rnz * arcBow);
        const gy = sampleSierraElevation(wx, wz, slopeDeg);
        crownPos.setXYZ(r * cols + c, wx, gy + 0.12 + vFrac * crownHeight, wz);
      }
    }
    crownPos.needsUpdate = true;

    const pylonCount = this.perimeter.pylonCoords.length;
    for (let i = 0; i < pylonCount; i++) {
      const s = -0.92 + (i / Math.max(1, pylonCount - 1)) * 1.84;
      const rTang = s * retHalfLen * 1.02;
      const arcBow = -0.14 * retHalfLen * s * s;
      const wx = clampC(retCenterX + retTangentX * rTang + rnx * arcBow);
      const wz = clampC(retCenterZ + retTangentZ * rTang + rnz * arcBow);
      const gy = sampleSierraElevation(wx, wz, slopeDeg) - 0.08;
      this.perimeter.pylonCoords[i].x = wx;
      this.perimeter.pylonCoords[i].y = gy;
      this.perimeter.pylonCoords[i].z = wz;

      this.scratchDummy.position.set(wx, gy, wz);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      this.perimeter.pylonPostMesh.setMatrixAt(i, this.scratchDummy.matrix);
      this.perimeter.pylonHeadMesh.setMatrixAt(i, this.scratchDummy.matrix);
    }
    this.perimeter.pylonPostMesh.instanceMatrix.needsUpdate = true;
    this.perimeter.pylonHeadMesh.instanceMatrix.needsUpdate = true;

    const coatPos = this.perimeter.ridgeCoatGeo.attributes.position as THREE.BufferAttribute;
    const coatCols = 25;
    const coatRows = 3;
    const swathHalfW = 2.1;
    for (let r = 0; r < coatRows; r++) {
      const across = (r - 1) * swathHalfW;
      for (let c = 0; c < coatCols; c++) {
        const uFrac = c / (coatCols - 1);
        const s = (uFrac - 0.5) * 2.0;
        const rTang = s * retHalfLen * 0.98;
        const arcBow = -0.14 * retHalfLen * s * s + across;
        const wx = clampC(retCenterX + retTangentX * rTang + rnx * arcBow);
        const wz = clampC(retCenterZ + retTangentZ * rTang + rnz * arcBow);
        const gy = sampleSierraElevation(wx, wz, slopeDeg);
        coatPos.setXYZ(r * coatCols + c, wx, gy + 0.34, wz);
      }
    }
    coatPos.needsUpdate = true;
  }

  /**
   * Mutates all non-human actor transforms, spinning Doppler dish, Autonomous Fire-Line Dozer,
   * telemetry uplink arcs, shader uniforms, and containment crown cleanly in-place (ZERO GC allocs).
   */
  public update(
    frame: Readonly<WildfireChoreographyFrame>,
    animTime: number,
    dt: number,
    slopeDeg: number,
    retardantDeployed: boolean,
  ): void {
    if (this.disposed) return;

    // 1. Update Incident Command Bell-412 Recon Helicopter + Spinning Rotors
    const hk = frame.helicopter;
    this.heli.root.position.set(hk.x, hk.y, hk.z);
    this.heli.root.rotation.set(hk.pitch, hk.yaw, hk.roll);
    this.heli.mainRotor.rotation.y = hk.mainRotorAngle;
    this.heli.tailRotor.rotation.x = hk.tailRotorAngle;

    const beamColor =
      hk.lidarColorMode === 'amber'
        ? this.scratchAmber
        : hk.lidarColorMode === 'emerald'
          ? this.scratchEmerald
          : this.scratchCyan;

    this.heli.strobeMat.color.copy(beamColor);

    // 2. Stretch & aim Thermal IR LiDAR Cone cleanly from Helicopter chin gimbal to terrain target
    this.heli.lidarConeMesh.visible = hk.lidarBeamActive;
    this.heli.lidarRingMesh.visible = hk.lidarBeamActive;
    if (hk.lidarBeamActive) {
      this.scratchOrigin.set(hk.x, hk.y - 0.92, hk.z);
      this.scratchTarget.set(hk.lidarTargetX, hk.lidarTargetY, hk.lidarTargetZ);
      this.scratchDelta.subVectors(this.scratchTarget, this.scratchOrigin);
      const beamLen = Math.max(2.0, this.scratchDelta.length());
      this.scratchDir.copy(this.scratchDelta).divideScalar(beamLen);

      this.heli.lidarConeMesh.position.copy(this.scratchOrigin);
      this.heli.lidarConeMesh.quaternion.setFromUnitVectors(this.scratchDown, this.scratchDir);
      const coneRadius = frame.phase === 'recon' ? 4.4 : frame.phase === 'wind_gust' ? 3.8 : 3.2;
      this.heli.lidarConeMesh.scale.set(coneRadius, beamLen, coneRadius);

      this.heli.lidarConeMat.uniforms.uTime.value = animTime;
      (this.heli.lidarConeMat.uniforms.uColor.value as THREE.Color).copy(beamColor);
      this.heli.lidarConeMat.uniforms.uOpacity.value = 0.68 * hk.lidarIntensity;

      const tSurf = sampleSierraNormalAndSlope(hk.lidarTargetX, hk.lidarTargetZ, slopeDeg);
      this.scratchNormal.set(tSurf.normal[0], tSurf.normal[1], tSurf.normal[2]);
      this.heli.lidarRingMesh.quaternion.setFromUnitVectors(this.scratchUp, this.scratchNormal);
      this.heli.lidarRingMesh.position.set(
        hk.lidarTargetX + tSurf.normal[0] * 0.28,
        tSurf.elevation + tSurf.normal[1] * 0.28,
        hk.lidarTargetZ + tSurf.normal[2] * 0.28,
      );
      const ringPulse = 1.0 + 0.14 * Math.sin(animTime * 4.5);
      this.heli.lidarRingMesh.scale.set(ringPulse, ringPulse, ringPulse);
      this.heli.lidarRingMat.color.copy(beamColor);
      this.heli.lidarRingMat.opacity = 0.78 * hk.lidarIntensity;
    }

    // 3. Update Mobile Doppler Fire-Weather Radar Truck, Spinning Dish, Wind Vane & Roof Strobe
    const rk = frame.radarRig;
    const env = frame.environment;
    const phaseAccentColor =
      frame.phase === 'recon'
        ? this.scratchCyan
        : frame.phase === 'airtanker'
          ? this.scratchEmber
          : frame.phase === 'wind_gust'
            ? this.scratchAmber
            : this.scratchEmerald;

    this.radarRig.radarTurret.rotation.y = rk.dishAzimuth - RADAR_RIG_YAW;
    this.radarRig.radarDishPitch.rotation.x = -rk.dishElevation;
    this.radarRig.dishEmitterMat.color.copy(phaseAccentColor);
    this.radarRig.dishSweepMat.color.copy(
      frame.phase === 'line_held' ? this.scratchEmerald : this.scratchAmber,
    );
    this.radarRig.dishSweepMat.opacity = frame.phase === 'wind_gust' ? 0.34 : 0.22;

    this.radarRig.anemometerRotor.rotation.y =
      (this.radarRig.anemometerRotor.rotation.y + dt * env.anemometerSpinSpeed) % (Math.PI * 2);
    this.radarRig.windVanePivot.rotation.y = rk.windVaneYaw - RADAR_RIG_YAW;
    this.radarRig.windVaneGlowMat.color.copy(phaseAccentColor);
    this.radarRig.mastBeaconMat.color.copy(phaseAccentColor);

    // Alternating USFS red/amber emergency roof lightbar strobes
    const leftPulse = rk.strobePhase > 0.5 ? 1.0 : 0.12;
    const rightPulse = rk.strobePhase <= 0.5 ? 1.0 : 0.12;
    this.radarRig.lightbarLeftMat.color
      .copy(this.scratchRedDim)
      .lerp(frame.phase === 'line_held' ? this.scratchEmerald : this.scratchRedBright, leftPulse);
    this.radarRig.lightbarRightMat.color
      .copy(this.scratchAmberDim)
      .lerp(this.scratchAmber, rightPulse);

    if (env.tacticalScreenMode !== this.lastScreenMode) {
      this.lastScreenMode = env.tacticalScreenMode;
      const nextTex = this.radarRig.screenTextures[env.tacticalScreenMode];
      if (nextTex) {
        this.radarRig.screenMat.map = nextTex;
        this.radarRig.screenMat.needsUpdate = true;
      }
    }

    // 4. Update Autonomous Tracked Fire-Line Dozer (slope-hugging treads, blade articulation, dust berm!)
    const dk = frame.dozer;
    const dozerSurf = sampleSierraNormalAndSlope(dk.x, dk.z, slopeDeg);
    this.dozer.root.position.set(dk.x, dozerSurf.elevation + 0.04, dk.z);
    this.scratchNormal.set(dozerSurf.normal[0], dozerSurf.normal[1], dozerSurf.normal[2]);
    this.scratchQuatA.setFromUnitVectors(this.scratchUp, this.scratchNormal);
    this.scratchQuatB.setFromAxisAngle(this.scratchUp, dk.yaw);
    this.dozer.root.quaternion.multiplyQuaternions(this.scratchQuatA, this.scratchQuatB);

    this.dozer.bladePivot.rotation.x = dk.bladePitch;
    this.dozer.leftSprocket.rotation.x = dk.trackPhase;
    this.dozer.rightSprocket.rotation.x = dk.trackPhase;
    this.dozer.lidarPuck.rotation.y = dk.lidarSpinAngle;
    this.dozer.beaconMat.color.copy(phaseAccentColor);

    this.rebuildFirebreakStripGeometry(slopeDeg, dk.trenchFraction);

    // Churning soil/dust berm puffs kicked up along the bulldozer blade cutting edge
    const showDust = dk.dustIntensity > 0.05;
    this.dozer.dustMesh.visible = showDust;
    if (showDust) {
      const fwdX = Math.sin(dk.yaw);
      const fwdZ = Math.cos(dk.yaw);
      const rightX = fwdZ;
      const rightZ = -fwdX;
      this.dozer.dustMat.opacity = 0.48 * dk.dustIntensity;

      for (let i = 0; i < 8; i++) {
        const life = (animTime * (1.2 + (i % 3) * 0.25) + i * 0.13) % 1.0;
        const sideSpread = ((i % 4) - 1.5) * 0.78;
        const px = dk.x + fwdX * (1.72 + life * 0.45) + rightX * sideSpread;
        const pz = dk.z + fwdZ * (1.72 + life * 0.45) + rightZ * sideSpread;
        const py = sampleSierraElevation(px, pz, slopeDeg) + 0.28 + life * 1.15;
        const sc = (0.42 + life * 1.05) * (1.0 - life * 0.65) * dk.dustIntensity;

        this.scratchDummy.position.set(px, py, pz);
        this.scratchDummy.rotation.set(animTime + i, animTime * 0.8, i * 0.7);
        this.scratchDummy.scale.set(sc, sc * 0.85, sc);
        this.scratchDummy.updateMatrix();
        this.dozer.dustMesh.setMatrixAt(i, this.scratchDummy.matrix);
      }
      this.dozer.dustMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Update Pulsing Telemetry Uplink Arcs (Radar Dish -> Bell-412, DC-10 VLAT & Autonomous Dozer)
    this.scratchDishWorld.copy(this.radarRig.dishOriginLocal).applyMatrix4(this.radarRig.rigRoot.matrixWorld);
    const ox = this.scratchDishWorld.x;
    const oy = this.scratchDishWorld.y + 0.30;
    const oz = this.scratchDishWorld.z;

    const ak = frame.airtanker;
    this.updateParabolicUplinkArc(
      this.uplinkHeli,
      ox,
      oy,
      oz,
      hk.x,
      hk.y - 0.35,
      hk.z,
      4.8,
      0.20,
      animTime,
      beamColor,
      0.76 * rk.uplinkToHeliStrength,
    );

    const vlatLinkColor =
      frame.phase === 'line_held'
        ? this.scratchEmerald
        : frame.phase === 'airtanker'
          ? this.scratchEmber
          : this.scratchAmber;
    this.updateParabolicUplinkArc(
      this.uplinkVlat,
      ox,
      oy,
      oz,
      ak.x,
      ak.y - 0.45,
      ak.z,
      6.4,
      frame.phase === 'airtanker' ? 0.24 : 0.18,
      animTime * 1.15,
      vlatLinkColor,
      (frame.phase === 'airtanker' ? 0.86 : 0.62) * rk.uplinkToVlatStrength,
    );

    this.updateParabolicUplinkArc(
      this.uplinkDozer,
      ox,
      oy,
      oz,
      dk.x,
      dozerSurf.elevation + 2.15,
      dk.z,
      2.8,
      0.16,
      animTime * 0.9,
      frame.phase === 'line_held' ? this.scratchEmerald : this.scratchAmber,
      0.72 * rk.uplinkToDozerStrength,
    );

    // 6. Update Emerald Containment Perimeter Crown (Phase 4) & Subtle Phos-Chek Ridge Sheen (Phase 2)
    const emStrength = env.emeraldPerimeterStrength;
    this.perimeter.root.visible = emStrength > 0.02;
    if (this.perimeter.root.visible) {
      this.perimeter.crownMat.uniforms.uTime.value = animTime;
      this.perimeter.crownMat.uniforms.uStrength.value = emStrength;
      const haloScale = 0.85 + 0.35 * Math.sin(animTime * 3.2);
      for (let i = 0; i < this.perimeter.pylonCoords.length; i++) {
        const c = this.perimeter.pylonCoords[i];
        this.scratchDummy.position.set(c.x, c.y + 0.32, c.z);
        this.scratchDummy.rotation.set(0, 0, 0);
        this.scratchDummy.scale.set(haloScale, haloScale, haloScale);
        this.scratchDummy.updateMatrix();
        this.perimeter.pylonHaloMesh.setMatrixAt(i, this.scratchDummy.matrix);
      }
      this.perimeter.pylonHaloMesh.instanceMatrix.needsUpdate = true;
    }

    const ridgeGlow = retardantDeployed ? env.retardantRidgeGlow : 0;
    this.perimeter.ridgeCoatMesh.visible = ridgeGlow > 0.05 && emStrength < 0.5;
    if (this.perimeter.ridgeCoatMesh.visible) {
      this.perimeter.ridgeCoatMat.opacity = 0.24 * ridgeGlow;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.remove(
      this.heli.root,
      this.heli.lidarConeMesh,
      this.heli.lidarRingMesh,
      this.radarRig.rigRoot,
      this.dozer.root,
      this.dozer.firebreakMesh,
      this.dozer.dustMesh,
      this.uplinkHeli.mesh,
      this.uplinkVlat.mesh,
      this.uplinkDozer.mesh,
      this.perimeter.root,
      this.perimeter.ridgeCoatMesh,
    );
  }
}
