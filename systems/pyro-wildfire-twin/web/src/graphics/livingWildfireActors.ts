import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DisposableRegistry } from './proceduralPbrFoundry';
import { sampleSierraElevation, sampleSierraNormalAndSlope, TERRAIN_HALF_SIZE } from './sierraTerrain';
import type {
  WildfireActivityPhaseId,
  WildfireChoreographyFrame,
} from '../engines/wildfireActivityDirector';

/** Grounded Mobile Ridge Telemetry Command Post location on flanking SE overlook spur. */
export const COMMAND_POST_XZ: readonly [number, number] = [-4.8, 24.8];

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
  // Ensure consistent attribute set (position + normal) so mergeGeometries never fails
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

/**
 * Generates a crisp procedural CanvasTexture Rothermel Wind/Spread tactical map
 * for a given Living World phase (baked once at startup, zero per-frame canvas draws).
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
      ? '01 IR RECON SWEEP  |  FLIR LOCK'
      : mode === 'airtanker'
        ? '02 VLAT DROP CORRIDOR  |  PHOS-CHEK'
        : mode === 'wind_gust'
          ? '03 SANTA ANA GUST ALERT  |  52 KM/H'
          : '04 PERIMETER LOCKED  |  LINE HELD 100%';

  ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
  ctx.fillRect(0, 0, 512, 42);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 40, 512, 4);
  ctx.font = 'bold 19px monospace';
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
    ctx.fillText('DC-10 VLAT DROP PASS', 274, 84);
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
      ? 'BELL-412 IR  |  ROS 40.8 M/MIN  |  WIND 24 KM/H NE'
      : mode === 'airtanker'
        ? 'PHOS-CHEK L5  |  DROP 45,400 L  |  HOLDING RIDGE'
        : mode === 'wind_gust'
          ? 'GUST SURGE +140%  |  SPOTTING WATCH  |  FM4'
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

interface CommanderAssembly {
  readonly postRoot: THREE.Group;
  readonly commanderRoot: THREE.Group;
  readonly torsoPivot: THREE.Group;
  readonly headPivot: THREE.Group;
  readonly leftUpperLid: THREE.Mesh;
  readonly rightUpperLid: THREE.Mesh;
  readonly smileHighlight: THREE.Mesh;
  readonly leftShoulder: THREE.Group;
  readonly leftElbow: THREE.Group;
  readonly rightShoulder: THREE.Group;
  readonly rightElbow: THREE.Group;
  readonly handBinoculars: THREE.Group;
  readonly chestBinoculars: THREE.Group;
  readonly screenMat: THREE.MeshBasicMaterial;
  readonly screenTextures: Record<WildfireActivityPhaseId, THREE.CanvasTexture | null>;
  readonly mastBeaconMat: THREE.MeshBasicMaterial;
  readonly anemometerRotor: THREE.Group;
  readonly headsetLedMat: THREE.MeshBasicMaterial;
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
 * (only 9 draw calls total!) + spinning main/tail rotors + glowing Thermal IR LiDAR cone.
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

  // Batched Navy Fuselage + Tail Boom (1 draw call)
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

  // Batched White Cowling + Horizontal Stabilizers (1 draw call)
  const whiteGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(0.84, 0.42, 1.85), 0, 0.56, -0.18),
      xformGeo(new THREE.BoxGeometry(1.48, 0.07, 0.36), 0, 0.15, -3.35),
    ],
    registry,
  );
  root.add(new THREE.Mesh(whiteGeo, whiteTrimMat));

  // Batched Amber Rescue Stripes + Tail Fin (1 draw call)
  const amberGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(1.30, 0.20, 1.95), 0, -0.05, 0.12),
      xformGeo(new THREE.CylinderGeometry(0.155, 0.24, 1.4, 8), 0, 0.12, -2.65, Math.PI / 2, 0, 0),
      xformGeo(new THREE.BoxGeometry(0.11, 1.25, 0.62), 0, 0.56, -4.18, -0.32, 0, 0),
    ],
    registry,
  );
  root.add(new THREE.Mesh(amberGeo, amberMat));

  // Forward tinted cockpit canopy (1 draw call)
  const canopyGeo = new THREE.SphereGeometry(0.64, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
  canopyGeo.rotateX(Math.PI * 0.44);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, 0.10, 1.20);
  canopy.scale.set(0.86, 0.72, 1.08);
  root.add(canopy);

  // Batched Dark Metal Skids + Struts + Mast + FLIR Gimbal (1 draw call instead of 8!)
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

  // Spinning 4-blade main rotor (1 batched blade mesh + 1 blur disc)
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

  // Spinning 2-blade tail rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.16, 0.74, -4.22);
  const tailBladeGeo = new THREE.BoxGeometry(0.03, 0.98, 0.10);
  tailRotor.add(new THREE.Mesh(tailBladeGeo, amberMat));
  root.add(tailRotor);

  // Batched FLIR Lens + Tail Strobe Beacon (1 draw call!)
  const strobeGeo = mergeBatch(
    [
      xformGeo(new THREE.SphereGeometry(0.11, 8, 6), 0, 1.18, -4.38),
      xformGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), 0, -0.72, 1.48, Math.PI * 0.35, 0, 0),
    ],
    registry,
  );
  root.add(new THREE.Mesh(strobeGeo, strobeMat));

  root.scale.setScalar(1.32);

  // Glowing Thermal IR LiDAR Fireline Perimeter Cone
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

  // Ground IR LiDAR scanning perimeter ring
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

function buildBinoculars(
  bodyMat: THREE.Material,
  lensMat: THREE.Material,
  registry: DisposableRegistry,
): THREE.Group {
  const g = new THREE.Group();
  const bodyGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.082, 0.105, 0.38, 10), -0.115, 0, 0, Math.PI / 2, 0, 0),
      xformGeo(new THREE.CylinderGeometry(0.082, 0.105, 0.38, 10), 0.115, 0, 0, Math.PI / 2, 0, 0),
      xformGeo(new THREE.BoxGeometry(0.20, 0.06, 0.15), 0, 0, 0),
    ],
    registry,
  );
  const lensesGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.03, 10), -0.115, 0, 0.195, Math.PI / 2, 0, 0),
      xformGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.03, 10), 0.115, 0, 0.195, Math.PI / 2, 0, 0),
    ],
    registry,
  );
  g.add(new THREE.Mesh(bodyGeo, bodyMat), new THREE.Mesh(lensesGeo, lensMat));
  return g;
}

/**
 * Builds the grounded Mobile Ridge Telemetry Command Post + Sculpted 3D Fire Incident Commander
 * using batched static meshes (high visual craft, minimal draw calls!).
 * Strictly obeys 3D Human Face Craft: hair & yellow wildfire hard-hat tilted cleanly backward
 * so forehead, arched eyebrows, 3D sclera/iris/pupil/catchlights, nose, and smiling mouth
 * remain 100% open, bright, and expressive!
 */
function buildCommandPostAndCommander(registry: DisposableRegistry): CommanderAssembly {
  const postRoot = new THREE.Group();
  postRoot.name = 'mobile-ridge-command-post';
  // Face local +Z toward Hero Camera (-43, 18, 42) while overlooking canyon on -X / -Z
  postRoot.rotation.y = -1.12;

  const graniteMat = new THREE.MeshStandardMaterial({
    color: '#4c4640',
    roughness: 0.94,
    metalness: 0.04,
  });
  const cedarDeckMat = new THREE.MeshStandardMaterial({
    color: '#7c5b3e',
    roughness: 0.80,
    metalness: 0.06,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#233042',
    roughness: 0.44,
    metalness: 0.62,
  });
  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    roughness: 0.42,
    metalness: 0.18,
  });
  const consoleCaseMat = new THREE.MeshStandardMaterial({
    color: '#1b2636',
    roughness: 0.50,
    metalness: 0.38,
  });
  const gearOrangeMat = new THREE.MeshStandardMaterial({
    color: '#ea580c',
    roughness: 0.46,
    metalness: 0.12,
  });

  // Deck sits cleanly grounded at y = 1.25 atop dark angular Sierra granite ridge crags
  const deckY = 1.25;

  // 1. Batched Angular Dark Sierra Granite Ridge Abutment (no smooth tan blob!)
  const rockGeo = mergeBatch(
    [
      xformGeo(new THREE.IcosahedronGeometry(2.1, 0), -2.2, -0.95, 0.2, 0.2, 0.5, 0.1, 1.35, 0.72, 1.15),
      xformGeo(new THREE.IcosahedronGeometry(2.2, 0), 1.9, -1.05, -0.3, -0.1, 1.1, 0.2, 1.4, 0.75, 1.1),
      xformGeo(new THREE.IcosahedronGeometry(1.9, 0), 0.1, -1.1, 0.8, 0.3, 0.2, -0.2, 1.5, 0.68, 1.0),
    ],
    registry,
  );
  const rockBase = new THREE.Mesh(rockGeo, graniteMat);
  rockBase.receiveShadow = true;
  postRoot.add(rockBase);

  // Batched Steel Piers, Deck Frame, Guardrail Posts, Mid-Rail & Telemetry Mast (1 draw call!)
  const steelParts: THREE.BufferGeometry[] = [
    xformGeo(new THREE.BoxGeometry(7.05, 0.16, 5.05), 0, deckY - 0.28, 0),
    xformGeo(new THREE.CylinderGeometry(0.048, 0.048, 6.8, 8), 0, deckY + 0.72, -2.32, 0, 0, Math.PI / 2),
    xformGeo(new THREE.CylinderGeometry(0.065, 0.11, 5.3, 8), 2.85, deckY + 2.65, -1.85),
  ];
  for (const [px, pz] of [[-3.0, -2.0], [3.0, -2.0], [3.0, 2.0], [-3.0, 2.0]] as const) {
    steelParts.push(xformGeo(new THREE.CylinderGeometry(0.18, 0.22, 5.6, 8), px, deckY - 2.95, pz));
  }
  for (const rx of [-3.2, -1.1, 1.1, 3.2]) {
    steelParts.push(xformGeo(new THREE.CylinderGeometry(0.055, 0.055, 1.42, 6), rx, deckY + 0.70, -2.32));
  }
  postRoot.add(new THREE.Mesh(mergeBatch(steelParts, registry), steelMat));

  // Cedar Observation Deck Planking (1 draw call)
  const deckGeo = new THREE.BoxGeometry(6.9, 0.32, 4.9);
  const deck = new THREE.Mesh(deckGeo, cedarDeckMat);
  deck.position.set(0, deckY - 0.16, 0);
  deck.receiveShadow = true;
  deck.castShadow = true;
  postRoot.add(deck);

  // Batched Hazard Yellow Trim, Top Guardrail & Telemetry Dish (1 draw call)
  const yellowPostGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(6.92, 0.08, 0.16), 0, deckY + 0.02, -2.38),
      xformGeo(new THREE.CylinderGeometry(0.05, 0.05, 6.82, 8), 0, deckY + 1.38, -2.32, 0, 0, Math.PI / 2),
      xformGeo(
        new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
        2.85,
        deckY + 4.05,
        -1.85,
        1.05,
        0,
        0.45,
      ),
    ],
    registry,
  );
  postRoot.add(new THREE.Mesh(yellowPostGeo, hazardYellowMat));

  // 2. Illuminated Mobile Ridge Telemetry Console & Procedural CanvasTexture Rothermel Map
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(-1.55, deckY, 0.34);
  consoleGroup.rotation.y = 0.14; // Open hero angle toward both Hero Camera & Commander!

  const consoleBodyGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(2.55, 1.44, 1.26), 0, 0.72, 0),
      xformGeo(new THREE.BoxGeometry(3.04, 1.94, 0.18), 0, 2.28, -0.22, -0.16, 0, 0),
      xformGeo(new THREE.BoxGeometry(2.25, 0.08, 0.65), 0, 1.48, 0.24, 0.15, 0, 0),
    ],
    registry,
  );
  consoleGroup.add(new THREE.Mesh(consoleBodyGeo, consoleCaseMat));

  const screenTextures: Record<WildfireActivityPhaseId, THREE.CanvasTexture | null> = {
    recon: createRothermelTacticalScreenTexture('recon'),
    airtanker: createRothermelTacticalScreenTexture('airtanker'),
    wind_gust: createRothermelTacticalScreenTexture('wind_gust'),
    line_held: createRothermelTacticalScreenTexture('line_held'),
  };

  const screenGeo = new THREE.PlaneGeometry(2.84, 1.76);
  const screenMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    map: screenTextures.recon,
    toneMapped: false,
  });
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, 2.29, -0.11);
  screenMesh.rotation.x = -0.16;
  consoleGroup.add(screenMesh);
  postRoot.add(consoleGroup);

  const gearCrateGeo = new THREE.BoxGeometry(1.15, 0.62, 0.78);
  const gearCrate = new THREE.Mesh(gearCrateGeo, gearOrangeMat);
  gearCrate.position.set(2.55, deckY + 0.31, -1.52);
  gearCrate.rotation.y = -0.22;
  postRoot.add(gearCrate);

  // Mast Status Beacon + Batched Spinning 3-Cup Wind Anemometer
  const mastBeaconGeo = new THREE.SphereGeometry(0.22, 10, 8);
  const mastBeaconMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', toneMapped: false });
  const mastBeacon = new THREE.Mesh(mastBeaconGeo, mastBeaconMat);
  mastBeacon.position.set(2.85, deckY + 5.45, -1.85);
  postRoot.add(mastBeacon);

  const anemometerRotor = new THREE.Group();
  anemometerRotor.position.set(2.85, deckY + 4.82, -1.85);
  const anemArmParts: THREE.BufferGeometry[] = [];
  const anemCupParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    anemArmParts.push(
      xformGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), ca * 0.36, 0, sa * 0.36, 0, -a, Math.PI / 2),
    );
    anemCupParts.push(
      xformGeo(new THREE.SphereGeometry(0.095, 8, 6), ca * 0.72, 0, sa * 0.72),
    );
  }
  anemometerRotor.add(
    new THREE.Mesh(mergeBatch(anemArmParts, registry), steelMat),
    new THREE.Mesh(mergeBatch(anemCupParts, registry), gearOrangeMat),
  );
  postRoot.add(anemometerRotor);

  // -------------------------------------------------------------------------
  // 3. Sculpted 3D Fire Incident Commander (Batched Sub-Parts, Ultra-Crisp Face!)
  // -------------------------------------------------------------------------
  const commanderRoot = new THREE.Group();
  commanderRoot.name = 'fire-incident-commander';
  commanderRoot.position.set(1.05, deckY, 0.36);
  commanderRoot.rotation.y = -0.18;
  postRoot.add(commanderRoot);

  const nomexYellowMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.62,
    metalness: 0.06,
    emissive: new THREE.Color('#6b4d05'),
    emissiveIntensity: 0.16,
  });
  const nomexPantsMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.78,
    metalness: 0.08,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.65,
    metalness: 0.14,
  });
  const reflectiveLimeMat = new THREE.MeshStandardMaterial({
    color: '#bef264',
    roughness: 0.28,
    metalness: 0.22,
    emissive: new THREE.Color('#65a30d'),
    emissiveIntensity: 0.38,
  });
  const reflectiveSilverMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.20,
    metalness: 0.72,
    emissive: new THREE.Color('#94a3b8'),
    emissiveIntensity: 0.28,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#f3c19c',
    roughness: 0.50,
    metalness: 0.02,
    emissive: new THREE.Color('#5c3318'),
    emissiveIntensity: 0.20,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: '#2c1e15',
    roughness: 0.82,
    metalness: 0.04,
  });
  const hardhatMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    roughness: 0.22,
    metalness: 0.14,
    emissive: new THREE.Color('#713f12'),
    emissiveIntensity: 0.16,
  });
  const badgeRedMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.34,
    metalness: 0.12,
  });
  const scleraMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.18,
    metalness: 0.0,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.28,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.14,
    metalness: 0.12,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#05070b' });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const mouthMat = new THREE.MeshStandardMaterial({
    color: '#b85449',
    roughness: 0.45,
    metalness: 0.02,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: '#27272a',
    roughness: 0.72,
    metalness: 0.10,
  });
  const lensTealMat = new THREE.MeshStandardMaterial({
    color: '#0ea5e9',
    roughness: 0.12,
    metalness: 0.75,
    emissive: new THREE.Color('#0284c7'),
    emissiveIntensity: 0.35,
  });
  const headsetLedMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', toneMapped: false });
  const headlampLensMat = new THREE.MeshBasicMaterial({ color: '#fef9c3', toneMapped: false });

  // Batched Lower Body: Both Nomex Trousers (1 DC), Both Boots + Belt (1 DC), Ankle Lime Bands (1 DC)
  const trousersGeo = mergeBatch(
    [
      xformGeo(new THREE.CapsuleGeometry(0.21, 1.15, 6, 10), -0.29, 0.94, 0),
      xformGeo(new THREE.CapsuleGeometry(0.21, 1.15, 6, 10), 0.29, 0.94, 0),
    ],
    registry,
  );
  commanderRoot.add(new THREE.Mesh(trousersGeo, nomexPantsMat));

  const bootsAndBeltGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(0.32, 0.28, 0.52), -0.29, 0.14, 0.08),
      xformGeo(new THREE.BoxGeometry(0.32, 0.28, 0.52), 0.29, 0.14, 0.08),
      xformGeo(new THREE.CylinderGeometry(0.51, 0.49, 0.24, 12), 0, 1.66, 0, 0, 0, 0, 1.06, 1.0, 0.74),
    ],
    registry,
  );
  commanderRoot.add(new THREE.Mesh(bootsAndBeltGeo, bootMat));

  const ankleLimeGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.225, 0.225, 0.16, 10), -0.29, 0.52, 0),
      xformGeo(new THREE.CylinderGeometry(0.225, 0.225, 0.16, 10), 0.29, 0.52, 0),
    ],
    registry,
  );
  commanderRoot.add(new THREE.Mesh(ankleLimeGeo, reflectiveLimeMat));

  // Articulated Torso Pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.72, 0);
  commanderRoot.add(torsoPivot);

  const torsoGeo = new THREE.CylinderGeometry(0.54, 0.50, 1.42, 14);
  const torsoMesh = new THREE.Mesh(torsoGeo, nomexYellowMat);
  torsoMesh.position.set(0, 0.72, 0);
  torsoMesh.scale.set(1.08, 1.0, 0.72);
  torsoPivot.add(torsoMesh);

  // Batched Torso NFPA Reflective Stripes (1 lime DC + 1 silver DC!)
  const torsoLimeGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.562, 0.545, 0.22, 14), 0, 0.28, 0, 0, 0, 0, 1.08, 1.0, 0.72),
      xformGeo(new THREE.CylinderGeometry(0.562, 0.545, 0.22, 14), 0, 0.96, 0, 0, 0, 0, 1.08, 1.0, 0.72),
    ],
    registry,
  );
  torsoPivot.add(new THREE.Mesh(torsoLimeGeo, reflectiveLimeMat));

  const torsoSilverGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.568, 0.552, 0.09, 14), 0, 0.28, 0, 0, 0, 0, 1.08, 1.0, 0.72),
      xformGeo(new THREE.CylinderGeometry(0.568, 0.552, 0.09, 14), 0, 0.96, 0, 0, 0, 0, 1.08, 1.0, 0.72),
    ],
    registry,
  );
  torsoPivot.add(new THREE.Mesh(torsoSilverGeo, reflectiveSilverMat));

  // Batched Collar + Chest Radio Strap + Shoulder Mic Pack (1 DC!)
  const harnessGeo = mergeBatch(
    [
      xformGeo(new THREE.CylinderGeometry(0.28, 0.34, 0.22, 12), 0, 1.45, 0),
      xformGeo(new THREE.BoxGeometry(0.11, 1.24, 0.08), 0.05, 0.82, 0.38, 0, 0, -0.34),
      xformGeo(new THREE.BoxGeometry(0.18, 0.24, 0.12), 0.30, 1.15, 0.40),
    ],
    registry,
  );
  torsoPivot.add(new THREE.Mesh(harnessGeo, bootMat));

  const chestBinoculars = buildBinoculars(bootMat, lensTealMat, registry);
  chestBinoculars.position.set(0.02, 0.78, 0.48);
  chestBinoculars.rotation.set(0.55, 0.1, 0);
  torsoPivot.add(chestBinoculars);

  const neckGeo = new THREE.CylinderGeometry(0.17, 0.19, 0.26, 10);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.set(0, 1.62, 0);
  torsoPivot.add(neck);

  // Expressive Head Pivot (+Z Front Face)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 2.08, 0.02);
  torsoPivot.add(headPivot);

  // Batched Head Cranium + Ears + Sculpted Nose (1 skin DC!)
  const headSkinGeo = mergeBatch(
    [
      xformGeo(new THREE.SphereGeometry(0.46, 20, 16), 0, 0, 0, 0, 0, 0, 0.95, 1.05, 0.96),
      xformGeo(new THREE.SphereGeometry(0.085, 8, 8), -0.43, -0.02, -0.03, 0, 0, 0, 0.55, 1.15, 0.8),
      xformGeo(new THREE.SphereGeometry(0.085, 8, 8), 0.43, -0.02, -0.03, 0, 0, 0, 0.55, 1.15, 0.8),
      xformGeo(new THREE.SphereGeometry(0.054, 10, 8), 0, -0.055, 0.445, 0, 0, 0, 0.76, 1.12, 0.96),
    ],
    registry,
  );
  headPivot.add(new THREE.Mesh(headSkinGeo, skinMat));

  // CRITICAL 3D FACE CRAFT: Hair cap tilted cleanly BACKWARD (NEVER covers forehead or eyes!)
  const hairCapGeo = new THREE.SphereGeometry(0.475, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.46);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.set(0, 0.05, -0.10);
  hairCap.rotation.x = -0.74;
  headPivot.add(hairCap);

  // Arched expressive eyebrows cleanly above eyes (1 batched DC)
  const browsGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(0.155, 0.034, 0.038), -0.158, 0.155, 0.405, 0, -0.18, 0.10),
      xformGeo(new THREE.BoxGeometry(0.155, 0.034, 0.038), 0.158, 0.155, 0.405, 0, 0.18, -0.10),
    ],
    registry,
  );
  headPivot.add(new THREE.Mesh(browsGeo, hairMat));

  // Yellow Wildfire Hard-Hat tilted cleanly BACKWARD above forehead (100% open bright face!)
  const hatDomeGeo = new THREE.SphereGeometry(0.525, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45);
  const hatDome = new THREE.Mesh(hatDomeGeo, hardhatMat);
  hatDome.position.set(0, 0.17, -0.08);
  hatDome.rotation.x = -0.38;
  headPivot.add(hatDome);

  const hatTrimGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(0.14, 0.12, 0.72), 0, 0.64, -0.16, -0.34, 0, 0),
      xformGeo(
        new THREE.CylinderGeometry(0.52, 0.56, 0.055, 18, 1, false, -0.95, 1.9),
        0,
        0.34,
        0.14,
        -0.34,
        0,
        0,
      ),
    ],
    registry,
  );
  headPivot.add(new THREE.Mesh(hatTrimGeo, hardhatMat));

  const shieldGeo = new THREE.BoxGeometry(0.22, 0.16, 0.06);
  const helmetShield = new THREE.Mesh(shieldGeo, badgeRedMat);
  helmetShield.position.set(0, 0.46, 0.41);
  helmetShield.rotation.x = -0.35;
  headPivot.add(helmetShield);

  const lampLensGeo = new THREE.CircleGeometry(0.038, 10);
  const lampLens = new THREE.Mesh(lampLensGeo, headlampLensMat);
  lampLens.position.set(0, 0.56, 0.485);
  lampLens.rotation.x = -0.25;
  headPivot.add(lampLens);

  // Distinct 3D Eyes batched by layer (sclera, iris, pupil, bright white catchlights = 4 DCs total!)
  const sclerasGeo = mergeBatch(
    [
      xformGeo(new THREE.SphereGeometry(0.078, 12, 10), -0.155, 0.045, 0.395, 0, 0, 0, 1.08, 1.0, 0.68),
      xformGeo(new THREE.SphereGeometry(0.078, 12, 10), 0.155, 0.045, 0.395, 0, 0, 0, 1.08, 1.0, 0.68),
    ],
    registry,
  );
  headPivot.add(new THREE.Mesh(sclerasGeo, scleraMat));

  const irisesGeo = mergeBatch(
    [
      xformGeo(new THREE.SphereGeometry(0.046, 10, 8), -0.155, 0.045, 0.431, 0, 0, 0, 1.0, 1.0, 0.55),
      xformGeo(new THREE.SphereGeometry(0.046, 10, 8), 0.155, 0.045, 0.431, 0, 0, 0, 1.0, 1.0, 0.55),
    ],
    registry,
  );
  headPivot.add(new THREE.Mesh(irisesGeo, irisMat));

  const pupilsGeo = mergeBatch(
    [
      xformGeo(new THREE.SphereGeometry(0.025, 8, 8), -0.155, 0.045, 0.447, 0, 0, 0, 1.0, 1.0, 0.5),
      xformGeo(new THREE.SphereGeometry(0.025, 8, 8), 0.155, 0.045, 0.447, 0, 0, 0, 1.0, 1.0, 0.5),
    ],
    registry,
  );
  headPivot.add(new THREE.Mesh(pupilsGeo, pupilMat));

  const catchesGeo = mergeBatch(
    [
      xformGeo(new THREE.SphereGeometry(0.016, 6, 6), -0.133, 0.067, 0.457),
      xformGeo(new THREE.SphereGeometry(0.016, 6, 6), 0.177, 0.067, 0.457),
    ],
    registry,
  );
  headPivot.add(new THREE.Mesh(catchesGeo, catchlightMat));

  // Articulated Upper Eyelids for natural periodic blinking
  const lidGeo = new THREE.SphereGeometry(0.083, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const rightUpperLid = new THREE.Mesh(lidGeo, skinMat);
  rightUpperLid.position.set(-0.155, 0.045, 0.395);
  rightUpperLid.scale.set(1.12, 1.02, 0.78);
  rightUpperLid.rotation.x = -0.85;
  const leftUpperLid = new THREE.Mesh(lidGeo, skinMat);
  leftUpperLid.position.set(0.155, 0.045, 0.395);
  leftUpperLid.scale.set(1.12, 1.02, 0.78);
  leftUpperLid.rotation.x = -0.85;
  headPivot.add(rightUpperLid, leftUpperLid);

  // Expressive smiling mouth arc + bright smile gleam
  const mouthGeo = new THREE.TorusGeometry(0.095, 0.021, 6, 14, Math.PI * 0.78);
  const mouth = new THREE.Mesh(mouthGeo, mouthMat);
  mouth.position.set(0, -0.155, 0.398);
  mouth.rotation.z = Math.PI + 0.34;
  headPivot.add(mouth);

  const smileHiGeo = new THREE.BoxGeometry(0.105, 0.022, 0.015);
  const smileHighlight = new THREE.Mesh(smileHiGeo, catchlightMat);
  smileHighlight.position.set(0, -0.185, 0.415);
  headPivot.add(smileHighlight);

  // Batched Headlamp Housing + Tactical Radio Headset + Cheek Boom Mic (1 DC!)
  const boomCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.45, -0.04, 0.02),
    new THREE.Vector3(0.40, -0.14, 0.25),
    new THREE.Vector3(0.22, -0.19, 0.40),
  ]);
  const commsGeo = mergeBatch(
    [
      xformGeo(new THREE.BoxGeometry(0.16, 0.09, 0.10), 0, 0.56, 0.43, -0.25, 0, 0),
      xformGeo(new THREE.CylinderGeometry(0.115, 0.115, 0.08, 12), 0.46, -0.01, -0.02, 0, 0, Math.PI / 2),
      xformGeo(new THREE.TubeGeometry(boomCurve, 10, 0.014, 6, false)),
    ],
    registry,
  );
  headPivot.add(new THREE.Mesh(commsGeo, bootMat));

  const headsetLedGeo = new THREE.SphereGeometry(0.024, 6, 6);
  const headsetLed = new THREE.Mesh(headsetLedGeo, headsetLedMat);
  headsetLed.position.set(0.48, 0.04, 0.05);
  headPivot.add(headsetLed);

  // 4. Articulated Left & Right Arms
  const upperArmGeo = new THREE.CapsuleGeometry(0.155, 0.56, 6, 10);
  const forearmGeo = new THREE.CapsuleGeometry(0.135, 0.52, 6, 10);
  const cuffBandGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.11, 10);
  const handGeo = new THREE.SphereGeometry(0.145, 10, 8);

  const buildArm = (xSign: number): { shoulder: THREE.Group; elbow: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xSign * 0.64, 1.24, 0);
    torsoPivot.add(shoulder);

    const upperArm = new THREE.Mesh(upperArmGeo, nomexYellowMat);
    upperArm.position.set(0, -0.32, 0);
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.66, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(forearmGeo, nomexYellowMat);
    forearm.position.set(0, -0.30, 0);
    elbow.add(forearm);

    const cuff = new THREE.Mesh(cuffBandGeo, reflectiveLimeMat);
    cuff.position.set(0, -0.46, 0);
    elbow.add(cuff);

    const hand = new THREE.Mesh(handGeo, gloveMat);
    hand.position.set(0, -0.62, 0.03);
    hand.scale.set(0.95, 1.05, 1.15);
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  const handBinoculars = buildBinoculars(bootMat, lensTealMat, registry);
  handBinoculars.position.set(0.10, -0.66, 0.20);
  handBinoculars.rotation.set(0.18, -0.22, 0.08);
  rightArm.elbow.add(handBinoculars);

  registry.trackMany([
    graniteMat,
    cedarDeckMat,
    steelMat,
    hazardYellowMat,
    consoleCaseMat,
    gearOrangeMat,
    deckGeo,
    screenGeo,
    screenMat,
    gearCrateGeo,
    mastBeaconGeo,
    mastBeaconMat,
    nomexYellowMat,
    nomexPantsMat,
    bootMat,
    reflectiveLimeMat,
    reflectiveSilverMat,
    skinMat,
    hairMat,
    hardhatMat,
    badgeRedMat,
    scleraMat,
    irisMat,
    pupilMat,
    catchlightMat,
    mouthMat,
    gloveMat,
    lensTealMat,
    headsetLedMat,
    headlampLensMat,
    torsoGeo,
    neckGeo,
    hairCapGeo,
    hatDomeGeo,
    shieldGeo,
    lampLensGeo,
    lidGeo,
    mouthGeo,
    smileHiGeo,
    headsetLedGeo,
    upperArmGeo,
    forearmGeo,
    cuffBandGeo,
    handGeo,
  ]);
  for (const tex of Object.values(screenTextures)) {
    if (tex) registry.track(tex);
  }

  return {
    postRoot,
    commanderRoot,
    torsoPivot,
    headPivot,
    leftUpperLid,
    rightUpperLid,
    smileHighlight,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    handBinoculars,
    chestBinoculars,
    screenMat,
    screenTextures,
    mastBeaconMat,
    anemometerRotor,
    headsetLedMat,
  };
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

  // 7 Terrain-seated glowing emerald containment beacon pylons batched into 3 InstancedMeshes!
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

  // Subtle wet crimson-orange Phos-Chek ridge sheen (NormalBlending, Phase 2 ONLY!)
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
 * Complete Wave 18 Living World Actor Rig for Sierra Canyon:
 * - Incident Command Bell-412 Recon Helicopter + Glowing Thermal IR LiDAR Cone
 * - Grounded Mobile Ridge Telemetry Command Post + Illuminated Rothermel Map + Sculpted 3D Fire Incident Commander
 * - Emerald Containment Perimeter Crown (Phase 4) + Fresh Phos-Chek Ridge Coat Sheen (Phase 2)
 *
 * Strictly emissive-only accents, batched draw calls, zero per-frame allocations, complete GPU disposal.
 */
export class LivingWildfireActors {
  private readonly heli: HelicopterAssembly;
  private readonly commander: CommanderAssembly;
  private readonly perimeter: EmeraldPerimeterAssembly;
  private readonly scene: THREE.Scene;

  // Pre-allocated zero-GC scratch vectors/matrices/colors
  private readonly scratchOrigin = new THREE.Vector3();
  private readonly scratchTarget = new THREE.Vector3();
  private readonly scratchDelta = new THREE.Vector3();
  private readonly scratchDir = new THREE.Vector3();
  private readonly scratchDown = new THREE.Vector3(0, -1, 0);
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly scratchNormal = new THREE.Vector3();
  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchCyan = new THREE.Color('#38bdf8');
  private readonly scratchAmber = new THREE.Color('#fbbf24');
  private readonly scratchEmerald = new THREE.Color('#34d399');
  private readonly scratchEmber = new THREE.Color('#f97316');

  private lastScreenMode: WildfireActivityPhaseId = 'recon';
  private lastRidgeSignature = '';
  private disposed = false;

  public constructor(scene: THREE.Scene, registry: DisposableRegistry, initialSlopeDeg: number) {
    this.scene = scene;
    this.heli = buildBell412Helicopter(registry);
    this.commander = buildCommandPostAndCommander(registry);
    this.perimeter = buildEmeraldContainmentPerimeter(registry);

    this.scene.add(
      this.heli.root,
      this.heli.lidarConeMesh,
      this.heli.lidarRingMesh,
      this.commander.postRoot,
      this.perimeter.root,
      this.perimeter.ridgeCoatMesh,
    );

    this.seatCommandPostOnTerrain(initialSlopeDeg);
  }

  public seatCommandPostOnTerrain(slopeDeg: number): void {
    const [cx, cz] = COMMAND_POST_XZ;
    const gy = sampleSierraElevation(cx, cz, slopeDeg);
    this.commander.postRoot.position.set(cx, gy, cz);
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

    // 1. Emerald Containment Crown Arch (28 cols x 2 rows)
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

    // 2. 7 Instanced Containment Beacon Pylons along the ridge curve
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

    // 3. Subtle wet crimson-orange Phos-Chek ridge coat swath (24 cols x 2 rows)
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
   * Mutates all actor transforms, shader uniforms, blinking, rotor spin, and containment crown
   * cleanly in-place (ZERO per-frame allocations).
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

    // 3. Update Sculpted 3D Fire Incident Commander (breathing, blinking, head, articulated arms, binoculars)
    const ck = frame.commander;
    this.commander.torsoPivot.position.y = 1.72 + ck.breathOffset;
    this.commander.torsoPivot.rotation.set(ck.torsoLeanPitch, ck.torsoTwistYaw, 0);
    this.commander.headPivot.rotation.set(ck.headPitch, ck.headYaw, 0);

    const lidAngle = -0.85 + ck.blinkClose * 0.92;
    this.commander.leftUpperLid.rotation.x = lidAngle;
    this.commander.rightUpperLid.rotation.x = lidAngle;
    this.commander.smileHighlight.visible = ck.smileIntensity >= 0.5;

    this.commander.leftShoulder.rotation.set(ck.leftArmPitch, 0, ck.leftArmRoll);
    this.commander.leftElbow.rotation.set(ck.leftForearmPitch, 0, 0);
    this.commander.rightShoulder.rotation.set(ck.rightArmPitch, 0, ck.rightArmRoll);
    this.commander.rightElbow.rotation.set(ck.rightForearmPitch, 0, 0);

    const useHandBinoc = ck.binocularsRaised > 0.35;
    this.commander.handBinoculars.visible = useHandBinoc;
    this.commander.chestBinoculars.visible = !useHandBinoc;

    // 4. Update Command Post Tactical Map Screen, Spinning Anemometer & Mast Beacon
    const env = frame.environment;
    if (env.tacticalScreenMode !== this.lastScreenMode) {
      this.lastScreenMode = env.tacticalScreenMode;
      const nextTex = this.commander.screenTextures[env.tacticalScreenMode];
      if (nextTex) {
        this.commander.screenMat.map = nextTex;
        this.commander.screenMat.needsUpdate = true;
      }
    }

    this.commander.anemometerRotor.rotation.y =
      (this.commander.anemometerRotor.rotation.y + dt * env.anemometerSpinSpeed) % (Math.PI * 2);

    const mastColor =
      frame.phase === 'recon'
        ? this.scratchCyan
        : frame.phase === 'airtanker'
          ? this.scratchEmber
          : frame.phase === 'wind_gust'
            ? this.scratchAmber
            : this.scratchEmerald;
    this.commander.mastBeaconMat.color.copy(mastColor);
    this.commander.headsetLedMat.color.copy(mastColor);

    // 5. Update Emerald Containment Perimeter Crown (Phase 4) & Subtle Phos-Chek Ridge Sheen (Phase 2)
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
      this.commander.postRoot,
      this.perimeter.root,
      this.perimeter.ridgeCoatMesh,
    );
  }
}
