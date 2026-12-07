import * as THREE from 'three';
import {
  ClinicalDaylightPMREM,
  DisposableRegistry,
  ObsidianLabPMREM,
  createArchitecturalConcretePbr,
  createBrushedMetalPbr,
  createCopperPcbPbr,
  createForgedCarbonPbr,
  createOpticalBreadboardPbr,
  createVolumetricFieldMaterial,
  updateVolumetricFieldUniforms,
  type PbrTextureStack,
} from './index';
import {
  SELECTABLE_WAYPOINTS,
  forwardKinematics,
  type JointDynamicsResult,
  type PlanTrajectoryResult,
  type SelectableWaypoint,
  type SolveIKResult,
  type Vec3,
  type WaypointId,
} from '../engine/roboticsEngine';
import type { RoboticsActivityState } from '../engines/roboticsActivityDirector';
import { LivingRoboticsActors } from './livingRoboticsActors';

export type CleanroomLightingMode = 'daylight' | 'nightshift';
export type CameraPreset = 'cell' | 'wrist' | 'top' | 'iso';

export interface WorkcellPoseUpdate {
  readonly jointsDeg: readonly number[];
  readonly dynamics: JointDynamicsResult;
  readonly ikResult: SolveIKResult;
  readonly ghostJointsDeg: readonly number[] | null;
  readonly showSolverDiff: boolean;
  readonly thermalCutaway: boolean;
  readonly showEllipsoid: boolean;
  readonly showSdfShell: boolean;
  readonly selectedJointIndex: number | null;
  readonly gripperOpenRatio: number;
}

export interface InteractiveHitTarget {
  readonly kind: 'joint' | 'waypoint' | 'obstacle' | 'target' | 'table';
  readonly id: string;
  readonly jointIndex?: number;
  readonly waypoint?: SelectableWaypoint;
  readonly worldPoint?: THREE.Vector3;
}

const JOINT_RADII = [0.072, 0.070, 0.060, 0.048, 0.045, 0.040] as const;
const JOINT_WIDTHS = [0.102, 0.114, 0.098, 0.082, 0.074, 0.056] as const;
const LINK_RADII = [0.050, 0.048, 0.041, 0.032, 0.029, 0.025] as const;

// Proper rigid rotation mapping Robotics Z-up (x, y, z) -> Three.js Y-up (x, z, -y)
export function robToThree(p: readonly [number, number, number], out: THREE.Vector3): THREE.Vector3 {
  return out.set(p[0], p[2], -p[1]);
}

export function threeToRob(v: THREE.Vector3): Vec3 {
  return [
    Math.round(v.x * 1000) / 1000,
    Math.round(-v.z * 1000) / 1000,
    Math.round(v.y * 1000) / 1000,
  ];
}

export function getCameraPose(
  preset: CameraPreset,
  eeRob: Vec3
): { pos: [number, number, number]; target: [number, number, number] } {
  const eeX = eeRob[0];
  const eeY = eeRob[2];
  const eeZ = -eeRob[1];

  if (preset === 'wrist') {
    return {
      pos: [eeX + 0.48, eeY + 0.24, eeZ + 0.50],
      target: [eeX - 0.04, eeY - 0.03, eeZ],
    };
  }
  if (preset === 'top') {
    return {
      pos: [0.40, 1.88, 0.14],
      target: [0.38, 0.24, 0.0],
    };
  }
  if (preset === 'iso') {
    return {
      pos: [0.98, 0.54, 0.88],
      target: [0.28, 0.34, 0.02],
    };
  }
  return {
    pos: [1.62, 0.94, 1.54],
    target: [0.30, 0.30, -0.14],
  };
}

// ---------------------------------------------------------------------------
// Custom GLSL Shader #4: Harmonic-Drive Actuator Torque & Thermal Halo
// ---------------------------------------------------------------------------
function createActuatorTorqueHaloMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uUtil: { value: 0.25 },
      uThermalMode: { value: 0.0 },
      uSelected: { value: 0.0 },
      uNightMode: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uUtil;
      uniform float uThermalMode;
      uniform float uSelected;
      uniform float uNightMode;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      vec3 torqueColor(float u) {
        vec3 cobalt = vec3(0.14, 0.44, 0.98);
        vec3 emerald = vec3(0.06, 0.78, 0.56);
        vec3 amber = vec3(0.96, 0.54, 0.08);
        vec3 crimson = vec3(0.96, 0.16, 0.18);
        if (u < 0.35) return mix(cobalt, emerald, u / 0.35);
        if (u < 0.72) return mix(emerald, amber, (u - 0.35) / 0.37);
        return mix(amber, crimson, clamp((u - 0.72) / 0.28, 0.0, 1.0));
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float rim = pow(1.0 - abs(dot(N, V)), 1.6);

        float uNorm = clamp(uUtil, 0.05, 1.0);
        float arcMask = smoothstep(uNorm + 0.04, uNorm - 0.03, vUv.x);
        float pulse = 0.78 + 0.22 * sin(uTime * (2.6 + uNorm * 4.5) - vUv.x * 12.566);
        vec3 baseCol = torqueColor(uNorm);
        vec3 dimTrack = vec3(0.12, 0.19, 0.34);

        vec3 col = mix(dimTrack, baseCol * (1.25 + uThermalMode * 0.85 + uNightMode * 0.55), arcMask);
        col += baseCol * (rim * 0.7 + uSelected * 0.65) * pulse;
        float alpha = clamp(0.68 + arcMask * 0.28 + uSelected * 0.18, 0.35, 0.98);

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = 'ActuatorTorqueHaloGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// Custom GLSL Shader #5: Precision Emerald Laser TCP Sightline & Reticle
// ---------------------------------------------------------------------------
function createTcpLaserSightMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#10b981') },
      uAccent: { value: new THREE.Color('#6ee7b7') },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uAccent;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        float beamScan = 0.55 + 0.45 * sin(vUv.y * 28.0 - uTime * 7.5);
        float coreFade = sin(vUv.y * 3.14159);
        float centerCore = pow(max(0.0, abs(dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos)))), 0.7);
        vec3 col = mix(uColor, uAccent, beamScan * 0.65 + centerCore * 0.35) * (1.25 * uIntensity);
        float alpha = clamp((0.35 + beamScan * 0.45) * (0.35 + 0.65 * coreFade), 0.08, 0.92);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = 'TcpLaserSightGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// Sculpted Industrial Geometry Builders (Zero PS1 Primitive Soup!)
// ---------------------------------------------------------------------------
function createSculptedArmLinkGeometry(radius: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = radius * 0.82;
  const hh = radius * 0.96;
  const cr = radius * 0.44;
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.92,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: radius * 0.12,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.46);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createHarmonicActuatorDrumGeometry(radius: number, width: number): THREE.LatheGeometry {
  const hw = width * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(radius * 0.25, -hw),
    new THREE.Vector2(radius * 0.84, -hw),
    new THREE.Vector2(radius * 0.96, -hw * 0.86),
    new THREE.Vector2(radius * 1.0, -hw * 0.64),
    new THREE.Vector2(radius * 1.0, -hw * 0.36),
    new THREE.Vector2(radius * 0.95, -hw * 0.26),
    new THREE.Vector2(radius * 0.95, hw * 0.26),
    new THREE.Vector2(radius * 1.0, hw * 0.36),
    new THREE.Vector2(radius * 1.0, hw * 0.64),
    new THREE.Vector2(radius * 0.96, hw * 0.86),
    new THREE.Vector2(radius * 0.84, hw),
    new THREE.Vector2(radius * 0.25, hw),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  return geo;
}

function createSteppedPedestalGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.172, 0.0),
    new THREE.Vector2(0.172, 0.018),
    new THREE.Vector2(0.156, 0.032),
    new THREE.Vector2(0.140, 0.034),
    new THREE.Vector2(0.126, 0.052),
    new THREE.Vector2(0.106, 0.064),
    new THREE.Vector2(0.100, 0.135),
    new THREE.Vector2(0.112, 0.148),
    new THREE.Vector2(0.108, 0.168),
    new THREE.Vector2(0.082, 0.176),
    new THREE.Vector2(0.01, 0.176),
  ];
  const geo = new THREE.LatheGeometry(pts, 40);
  geo.computeVertexNormals();
  return geo;
}

function createPneumaticLegGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.005, 0.0),
    new THREE.Vector2(0.072, 0.0),
    new THREE.Vector2(0.072, 0.025),
    new THREE.Vector2(0.052, 0.045),
    new THREE.Vector2(0.052, 0.42),
    new THREE.Vector2(0.068, 0.45),
    new THREE.Vector2(0.056, 0.48),
    new THREE.Vector2(0.070, 0.51),
    new THREE.Vector2(0.056, 0.54),
    new THREE.Vector2(0.068, 0.57),
    new THREE.Vector2(0.058, 0.62),
    new THREE.Vector2(0.078, 0.65),
    new THREE.Vector2(0.078, 0.68),
    new THREE.Vector2(0.01, 0.68),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

function createWaferPuckGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.002, 0.0),
    new THREE.Vector2(0.032, 0.0),
    new THREE.Vector2(0.034, 0.003),
    new THREE.Vector2(0.034, 0.009),
    new THREE.Vector2(0.031, 0.012),
    new THREE.Vector2(0.014, 0.012),
    new THREE.Vector2(0.012, 0.010),
    new THREE.Vector2(0.002, 0.010),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

function createCorrugatedConduitRingGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0115, -0.016),
    new THREE.Vector2(0.0168, -0.010),
    new THREE.Vector2(0.0142, -0.0045),
    new THREE.Vector2(0.0172, 0.0),
    new THREE.Vector2(0.0142, 0.0045),
    new THREE.Vector2(0.0168, 0.010),
    new THREE.Vector2(0.0115, 0.016),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return geo;
}

function computeThermalColor(utilPct: number, out: THREE.Color): THREE.Color {
  const t = Math.max(0, Math.min(1, utilPct / 58));
  if (t < 0.28) {
    const f = t / 0.28;
    return out.setRGB(0.08 + f * 0.04, 0.28 + f * 0.44, 0.88 - f * 0.14);
  }
  if (t < 0.58) {
    const f = (t - 0.28) / 0.30;
    return out.setRGB(0.12 + f * 0.84, 0.72 - f * 0.08, 0.74 - f * 0.62);
  }
  const f = (t - 0.58) / 0.42;
  return out.setRGB(0.96, 0.64 - f * 0.48, 0.12 - f * 0.04);
}

// ---------------------------------------------------------------------------
// Main ISO-Class-4 Cleanroom 6-DOF Workcell Scene Controller
// Heavily Instanced for <= 78 Draw Calls & Blazing Fast Hardware + SwiftShader
// ---------------------------------------------------------------------------
export class CleanroomWorkcellScene {
  public readonly scene: THREE.Scene;
  public readonly registry: DisposableRegistry;

  private readonly daylightPmrem: ClinicalDaylightPMREM;
  private readonly nightPmrem: ObsidianLabPMREM;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly pbrStacks: PbrTextureStack[] = [];

  // Lighting-sensitive materials
  private readonly wallMat: THREE.MeshStandardMaterial;
  private readonly ceilingPlenumMat: THREE.MeshStandardMaterial;
  private readonly lightCofferMat: THREE.MeshStandardMaterial;
  private readonly wallStripMat: THREE.MeshStandardMaterial;
  private readonly cleanroomFloorMat: THREE.MeshStandardMaterial;

  // Articulated 6-DOF Cobot handles (instanced sub-assemblies for ultra-low draw calls!)
  private readonly jointGroups: THREE.Group[] = [];
  private readonly jointBodyMats: THREE.MeshStandardMaterial[] = [];
  private readonly torqueHaloMats: THREE.ShaderMaterial[] = [];
  private readonly jointCapsInstanced: THREE.InstancedMesh;
  private readonly jointCollarsInstanced: THREE.InstancedMesh;
  private readonly linkGroups: THREE.Group[] = [];
  private readonly linkHousingMats: THREE.MeshStandardMaterial[] = [];
  private readonly linkCuffsInstanced: THREE.InstancedMesh;
  private readonly linkStripesInstanced: THREE.InstancedMesh;
  private readonly boltFlangeInstanced: THREE.InstancedMesh;
  private readonly dressPackInstanced: THREE.InstancedMesh;
  private readonly dressPackCurvePts: THREE.Vector3[] = Array.from({ length: 7 }, () => new THREE.Vector3());

  // Gripper & Laser TCP
  private readonly gripperGroup: THREE.Group;
  private readonly jawLeft: THREE.Group;
  private readonly jawRight: THREE.Group;
  private readonly laserMat: THREE.ShaderMaterial;
  private readonly laserHalo: THREE.Mesh;

  // Ghost A/B Solver Overlay Arm — SINGLE InstancedMesh (12 instances = 1 draw call!)
  private readonly ghostArmInstanced: THREE.InstancedMesh;

  // Volumetric Fields & Dynamic Ribbons
  private readonly ellipsoidMesh: THREE.Mesh;
  private readonly ellipsoidMat: THREE.ShaderMaterial;
  private readonly ellipsoidAxesInstanced: THREE.InstancedMesh;
  private readonly obstacleGroup: THREE.Group;
  private readonly obstaclePylonMast: THREE.Mesh;
  private readonly obstacleSensorHead: THREE.Group;
  private readonly obstacleSdfDome: THREE.Mesh;
  private readonly obstacleSdfMat: THREE.ShaderMaterial;
  private readonly obstacleFootprintRing: THREE.Mesh;
  private readonly obstacleHitMesh: THREE.Mesh;

  private ribbonMesh: THREE.Mesh | null = null;
  private readonly ribbonMat: THREE.ShaderMaterial;
  private ghostRibbonMesh: THREE.Mesh | null = null;
  private readonly ghostRibbonMat: THREE.ShaderMaterial;

  // Target Crosshair & Selectable Waypoint Beacons
  private readonly targetBeacon: THREE.Group;
  private readonly targetCore: THREE.Mesh;
  private readonly targetHitMesh: THREE.Mesh;
  private readonly waypointMeshes: Map<WaypointId, THREE.Mesh> = new Map();
  private readonly breadboardHitPlane: THREE.Mesh;

  public readonly raycastTargets: THREE.Object3D[] = [];
  public readonly dragTableTargets: THREE.Object3D[] = [];

  // Zero-allocation scratch objects
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly vA = new THREE.Vector3();
  private readonly vB = new THREE.Vector3();
  private readonly vC = new THREE.Vector3();
  private readonly vDir = new THREE.Vector3();
  private readonly vMid = new THREE.Vector3();
  private readonly vAxis = new THREE.Vector3();
  private readonly vScale = new THREE.Vector3();
  private readonly qTmp = new THREE.Quaternion();
  private readonly qBolt = new THREE.Quaternion();
  private readonly qRot90X = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  private readonly qRot90Z = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  private readonly qIdent = new THREE.Quaternion();
  private readonly mRot = new THREE.Matrix4();
  private readonly mInst = new THREE.Matrix4();
  private readonly sOne = new THREE.Vector3(1, 1, 1);
  private readonly eX = new THREE.Vector3();
  private readonly eY = new THREE.Vector3();
  private readonly eZ = new THREE.Vector3();
  private readonly tmpCol = new THREE.Color();
  private readonly baseCeramicColor = new THREE.Color('#e6ecf5');
  private readonly baseObsidianColor = new THREE.Color('#253041');
  private readonly baseCobaltColor = new THREE.Color('#2563eb');
  private readonly blackColor = new THREE.Color('#000000');

  private lightingMode: CleanroomLightingMode = 'daylight';
  private lastJointPositionsRob: Vec3[] = Array.from({ length: 7 }, () => [0, 0, 0]);
  private lastObstacleCenterRob: Vec3 = [0.44, 0, 0.38];
  private readonly livingActors: LivingRoboticsActors;

  public constructor(renderer: THREE.WebGLRenderer, shadowMapSize: number) {
    this.scene = new THREE.Scene();
    this.registry = new DisposableRegistry();

    // 1. Pre-bake BOTH PMREM IBL environments once (0ms instant swap!)
    this.daylightPmrem = new ClinicalDaylightPMREM(renderer);
    this.nightPmrem = new ObsidianLabPMREM(renderer);
    this.registry.track(this.daylightPmrem);
    this.registry.track(this.nightPmrem);

    this.scene.background = new THREE.Color('#e8eef6');
    this.scene.fog = new THREE.Fog('#e8eef6', 4.4, 9.8);
    this.daylightPmrem.applyToScene(this.scene, 1.02);

    // 2. Cleanroom Lighting Rig with PCFSoftShadowMap (zero heavy extra point lights!)
    this.hemiLight = new THREE.HemisphereLight('#f8fbff', '#cbd5e1', 0.96);
    this.scene.add(this.hemiLight);

    const clampedShadowSize = Math.min(1024, Math.max(256, Math.floor(shadowMapSize)));
    this.keyLight = new THREE.DirectionalLight('#fffdf8', 2.05);
    this.keyLight.position.set(1.85, 2.85, 1.65);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = clampedShadowSize;
    this.keyLight.shadow.mapSize.height = clampedShadowSize;
    this.keyLight.shadow.camera.near = 0.4;
    this.keyLight.shadow.camera.far = 7.2;
    this.keyLight.shadow.camera.left = -1.55;
    this.keyLight.shadow.camera.right = 1.65;
    this.keyLight.shadow.camera.top = 1.55;
    this.keyLight.shadow.camera.bottom = -1.55;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.015;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#93c5fd', 0.92);
    this.rimLight.position.set(-1.95, 1.65, -1.35);
    this.scene.add(this.rimLight);

    // 3. Procedural PBR Texture Stacks (24 unique DataTextures, 0 external CDNs!)
    const breadboardPbr = createOpticalBreadboardPbr({
      size: 512,
      holesPerTile: 10,
      repeatX: 4,
      repeatY: 3,
      registry: this.registry,
    });
    const brushedTiPbr = createBrushedMetalPbr({
      size: 512,
      preset: 'brushed-titanium',
      repeatX: 2,
      repeatY: 2,
      registry: this.registry,
    });
    const obsidianPbr = createBrushedMetalPbr({
      size: 512,
      preset: 'anodized-obsidian',
      repeatX: 2,
      repeatY: 2,
      registry: this.registry,
    });
    const carbonPbr = createForgedCarbonPbr({
      size: 256,
      pattern: 'twill',
      repeatX: 2,
      repeatY: 2,
      registry: this.registry,
    });
    const pcbPbr = createCopperPcbPbr({
      size: 256,
      solderMask: 'emerald',
      repeatX: 2,
      repeatY: 2,
      registry: this.registry,
    });
    const floorPbr = createArchitecturalConcretePbr({
      size: 256,
      repeatX: 5,
      repeatY: 5,
      registry: this.registry,
    });
    this.pbrStacks.push(breadboardPbr, brushedTiPbr, obsidianPbr, carbonPbr, pcbPbr, floorPbr);

    const breadboardTopMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: breadboardPbr.map,
        normalMap: breadboardPbr.normalMap,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: breadboardPbr.roughnessMap,
        metalnessMap: breadboardPbr.metalnessMap,
        roughness: 0.92,
        metalness: 0.94,
      })
    );

    const brushedTitaniumMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e8eef5',
        map: brushedTiPbr.map,
        normalMap: brushedTiPbr.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: brushedTiPbr.roughnessMap,
        metalnessMap: brushedTiPbr.metalnessMap,
        roughness: 0.85,
        metalness: 0.86,
      })
    );

    const obsidianSteelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#b8c4d4',
        map: obsidianPbr.map,
        normalMap: obsidianPbr.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap: obsidianPbr.roughnessMap,
        metalnessMap: obsidianPbr.metalnessMap,
        roughness: 0.9,
        metalness: 0.9,
      })
    );

    const carbonMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d4dce6',
        map: carbonPbr.map,
        normalMap: carbonPbr.normalMap,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughnessMap: carbonPbr.roughnessMap,
        metalnessMap: carbonPbr.metalnessMap,
        roughness: 0.85,
        metalness: 0.72,
      })
    );

    const pcbWaferMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: pcbPbr.map,
        normalMap: pcbPbr.normalMap,
        roughnessMap: pcbPbr.roughnessMap,
        metalnessMap: pcbPbr.metalnessMap,
        emissiveMap: pcbPbr.emissiveMap,
        emissive: new THREE.Color('#22d3ee'),
        emissiveIntensity: 0.48,
        roughness: 0.75,
        metalness: 0.92,
      })
    );

    const cobaltAnodizedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        emissive: '#1d4ed8',
        emissiveIntensity: 0.24,
        roughness: 0.24,
        metalness: 0.78,
      })
    );

    const collarInstancedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#1d4ed8',
        emissiveIntensity: 0.22,
        roughness: 0.24,
        metalness: 0.78,
      })
    );

    const stainlessBoltMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dce4ef',
        roughness: 0.22,
        metalness: 0.94,
      })
    );

    // Lightweight single-pass reflective architectural safety glass (zero transmission/clearcoat stall!)
    const safetyGlassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#cce6fa',
        roughness: 0.08,
        metalness: 0.25,
        transparent: true,
        opacity: 0.19,
        depthWrite: false,
      })
    );

    this.wallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f0f4f9',
        roughness: 0.62,
        metalness: 0.08,
      })
    );

    this.ceilingPlenumMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dce4ef',
        roughness: 0.45,
        metalness: 0.28,
      })
    );

    this.lightCofferMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#f0f9ff',
        emissiveIntensity: 1.45,
        roughness: 0.2,
        metalness: 0.05,
      })
    );

    this.wallStripMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#2563eb',
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.1,
      })
    );

    this.cleanroomFloorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d8e0eb',
        map: floorPbr.map,
        normalMap: floorPbr.normalMap,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughnessMap: floorPbr.roughnessMap,
        roughness: 0.72,
        metalness: 0.1,
      })
    );

    const unitBoxGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));

    // -----------------------------------------------------------------------
    // 4. ISO-Class-4 Cleanroom Architectural Bay & Recessed Ceiling Baffles
    // -----------------------------------------------------------------------
    const bayGroup = new THREE.Group();
    bayGroup.name = 'iso4-cleanroom-bay';

    const labFloor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(8.0, 8.0)), this.cleanroomFloorMat);
    labFloor.rotation.x = -Math.PI / 2;
    labFloor.position.set(0.3, -0.76, 0);
    labFloor.receiveShadow = true;
    bayGroup.add(labFloor);

    // Batch all 3 ceramic wall panels into 1 InstancedMesh (1 draw call; skip shadow-map taps on distant walls!)
    const wallPanels = new THREE.InstancedMesh(unitBoxGeo, this.wallMat, 3);
    wallPanels.receiveShadow = false;
    this.setBoxInstance(wallPanels, 0, -1.25, 0.74, -0.1, 0.08, 3.0, 5.2);
    this.setBoxInstance(wallPanels, 1, 0.62, -0.08, -1.55, 3.8, 1.35, 0.08);
    this.setBoxInstance(wallPanels, 2, 0.62, 1.92, -1.55, 3.8, 0.65, 0.08);
    wallPanels.instanceMatrix.needsUpdate = true;
    bayGroup.add(wallPanels);

    // Batch all 3 architectural safety glass panes into 1 InstancedMesh (1 draw call!)
    const slabW = 1.78;
    const slabD = 1.26;
    const slabH = 0.072;
    const slabCenterX = 0.36;
    const glassPanels = new THREE.InstancedMesh(unitBoxGeo, safetyGlassMat, 3);
    this.setBoxInstance(glassPanels, 0, 0.62, 1.08, -1.52, 3.5, 0.96, 0.008);
    this.setBoxInstance(glassPanels, 1, slabCenterX - 0.84, 0.31, 0, 0.008, 0.52, 1.12);
    this.setBoxInstance(glassPanels, 2, slabCenterX, 0.31, -0.58, 1.64, 0.52, 0.008);
    glassPanels.instanceMatrix.needsUpdate = true;
    bayGroup.add(glassPanels);

    // Batch architectural wall battens (12) + ceiling louvers (27) + table perimeter rails (4) + nest guides (2) = 45 brushed-titanium boxes in 1 InstancedMesh (1 draw call!!)
    const tiStructBoxes = new THREE.InstancedMesh(unitBoxGeo, brushedTitaniumMat, 45);
    let tiIdx = 0;
    for (let i = 0; i < 7; i++) {
      this.setBoxInstance(tiStructBoxes, tiIdx++, -1.20, 0.72, -1.5 + i * 0.52, 0.025, 2.95, 0.032);
    }
    for (let i = 0; i < 5; i++) {
      this.setBoxInstance(tiStructBoxes, tiIdx++, -0.95 + i * 0.72, 0.72, -1.50, 0.025, 2.95, 0.032);
    }
    for (const zOff of [-0.68, 0.0, 0.68]) {
      for (let i = 0; i < 9; i++) {
        this.setBoxInstance(tiStructBoxes, tiIdx++, -0.68 + i * 0.265, 2.055, zOff, 0.016, 0.055, 0.26);
      }
    }
    // 4 table perimeter brushed-titanium bumper rails
    this.setBoxInstance(tiStructBoxes, tiIdx++, slabCenterX, -slabH * 0.5, slabD * 0.5 + 0.014, slabW + 0.056, slabH + 0.012, 0.028);
    this.setBoxInstance(tiStructBoxes, tiIdx++, slabCenterX, -slabH * 0.5, -(slabD * 0.5 + 0.014), slabW + 0.056, slabH + 0.012, 0.028);
    this.setBoxInstance(tiStructBoxes, tiIdx++, slabCenterX - slabW * 0.5 - 0.014, -slabH * 0.5, 0, 0.028, slabH + 0.012, slabD + 0.056);
    this.setBoxInstance(tiStructBoxes, tiIdx++, slabCenterX + slabW * 0.5 + 0.014, -slabH * 0.5, 0, 0.028, slabH + 0.012, slabD + 0.056);
    // 2 Place inspection nest aluminum guide rails
    this.setBoxInstance(tiStructBoxes, tiIdx++, 0.44, 0.032, -0.28 + 0.068, 0.20, 0.018, 0.018);
    this.setBoxInstance(tiStructBoxes, tiIdx++, 0.44, 0.032, -0.28 - 0.068, 0.20, 0.018, 0.018);
    tiStructBoxes.instanceMatrix.needsUpdate = true;
    bayGroup.add(tiStructBoxes);

    const wallStrip = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.02, 0.032, 3.6)), this.wallStripMat);
    wallStrip.position.set(-1.19, 1.48, -0.05);
    bayGroup.add(wallStrip);

    const ceilingCanopy = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.4, 0.06, 3.0)),
      this.ceilingPlenumMat
    );
    ceilingCanopy.position.set(0.38, 2.12, -0.08);
    bayGroup.add(ceilingCanopy);

    // Batch 3 recessed LED coffers into 1 InstancedMesh (1 draw call!)
    const coffers = new THREE.InstancedMesh(unitBoxGeo, this.lightCofferMat, 3);
    [-0.68, 0.0, 0.68].forEach((zOff, idx) => {
      this.setBoxInstance(coffers, idx, 0.38, 2.075, zOff, 2.4, 0.022, 0.24);
    });
    coffers.instanceMatrix.needsUpdate = true;
    bayGroup.add(coffers);
    this.scene.add(bayGroup);

    // -----------------------------------------------------------------------
    // 5. Machined Optical Breadboard Worktable + Safety-Curtain Stanchions
    // -----------------------------------------------------------------------
    const tableGroup = new THREE.Group();
    tableGroup.name = 'optical-breadboard-worktable';

    const breadboardSlab = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(slabW, slabH, slabD)),
      breadboardTopMat
    );
    breadboardSlab.position.set(slabCenterX, -slabH * 0.5, 0);
    breadboardSlab.receiveShadow = true;
    breadboardSlab.castShadow = true;
    tableGroup.add(breadboardSlab);

    this.breadboardHitPlane = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(slabW, slabD)),
      this.trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    this.breadboardHitPlane.rotation.x = -Math.PI / 2;
    this.breadboardHitPlane.position.set(slabCenterX, 0.002, 0);
    this.breadboardHitPlane.userData = { hitTarget: { kind: 'table', id: 'optical_breadboard' } as InteractiveHitTarget };
    tableGroup.add(this.breadboardHitPlane);
    this.dragTableTargets.push(this.breadboardHitPlane);

    // Batch table cobalt edge accents + pick tray cobalt rim into 1 InstancedMesh (1 draw call!)
    const cobaltTrim = new THREE.InstancedMesh(unitBoxGeo, cobaltAnodizedMat, 3);
    this.setBoxInstance(cobaltTrim, 0, slabCenterX, -slabH * 0.5, slabD * 0.5 + 0.028, slabW + 0.02, 0.014, 0.008);
    this.setBoxInstance(cobaltTrim, 1, slabCenterX + slabW * 0.5 + 0.028, -slabH * 0.5, 0, 0.008, 0.014, slabD + 0.02);
    this.setBoxInstance(cobaltTrim, 2, 0.44, 0.004, 0.28, 0.252, 0.008, 0.192);
    cobaltTrim.instanceMatrix.needsUpdate = true;
    tableGroup.add(cobaltTrim);

    // Batch 4 Sculpted Pneumatic Vibration-Isolation Legs into 1 InstancedMesh (1 draw call!)
    const legGeo = this.trackGeo(createPneumaticLegGeometry());
    const legsInst = new THREE.InstancedMesh(legGeo, obsidianSteelMat, 4);
    legsInst.castShadow = true;
    legsInst.receiveShadow = true;
    const legCoords: Array<[number, number]> = [
      [slabCenterX - 0.72, -0.48],
      [slabCenterX + 0.72, -0.48],
      [slabCenterX - 0.72, 0.48],
      [slabCenterX + 0.72, 0.48],
    ];
    legCoords.forEach(([lx, lz], idx) => {
      this.mInst.makeTranslation(lx, -0.76, lz);
      legsInst.setMatrixAt(idx, this.mInst);
    });
    legsInst.instanceMatrix.needsUpdate = true;
    tableGroup.add(legsInst);

    // Batch 3 Calibrated Workspace Reach Arcs into 1 InstancedMesh (1 draw call!)
    const reachRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
      })
    );
    const unitRingGeo = this.trackGeo(new THREE.RingGeometry(0.994, 1.0, 72));
    unitRingGeo.rotateX(-Math.PI / 2);
    const reachRings = new THREE.InstancedMesh(unitRingGeo, reachRingMat, 3);
    [0.45, 0.75, 0.90].forEach((r, idx) => {
      this.vA.set(0, 0.0015, 0);
      this.vScale.set(r, 1, r);
      this.mInst.compose(this.vA, this.qIdent, this.vScale);
      reachRings.setMatrixAt(idx, this.mInst);
    });
    reachRings.instanceMatrix.needsUpdate = true;
    tableGroup.add(reachRings);

    // Batch 4 Perimeter Stanchion Posts + Place Nest Base into 1 obsidian InstancedMesh (1 draw call!)
    const obsidianBoxes = new THREE.InstancedMesh(unitBoxGeo, obsidianSteelMat, 5);
    obsidianBoxes.castShadow = true;
    obsidianBoxes.receiveShadow = true;
    this.setBoxInstance(obsidianBoxes, 0, slabCenterX - 0.84, 0.31, -0.58, 0.036, 0.62, 0.036);
    this.setBoxInstance(obsidianBoxes, 1, slabCenterX + 0.84, 0.31, -0.58, 0.036, 0.62, 0.036);
    this.setBoxInstance(obsidianBoxes, 2, slabCenterX - 0.84, 0.31, 0.58, 0.036, 0.62, 0.036);
    this.setBoxInstance(obsidianBoxes, 3, slabCenterX + 0.84, 0.11, 0.58, 0.034, 0.22, 0.034);
    this.setBoxInstance(obsidianBoxes, 4, 0.44, 0.012, -0.28, 0.24, 0.024, 0.18);
    obsidianBoxes.instanceMatrix.needsUpdate = true;
    tableGroup.add(obsidianBoxes);

    // Batch 4 stanchion flanges into 1 InstancedMesh (1 draw call!)
    const stanchionFlangeGeo = this.trackGeo(new THREE.CylinderGeometry(0.042, 0.046, 0.014, 18));
    const stanchionFlanges = new THREE.InstancedMesh(stanchionFlangeGeo, brushedTitaniumMat, 4);
    const flangeCoords: Array<[number, number]> = [
      [slabCenterX - 0.84, -0.58],
      [slabCenterX + 0.84, -0.58],
      [slabCenterX - 0.84, 0.58],
      [slabCenterX + 0.84, 0.58],
    ];
    flangeCoords.forEach(([sx, sz], idx) => {
      this.mInst.makeTranslation(sx, 0.007, sz);
      stanchionFlanges.setMatrixAt(idx, this.mInst);
    });
    stanchionFlanges.instanceMatrix.needsUpdate = true;
    tableGroup.add(stanchionFlanges);

    // Batch 3 emerald safety-curtain optical emitters into 1 InstancedMesh (1 draw call!)
    const emitterMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 1.15,
        roughness: 0.2,
      })
    );
    const emittersInst = new THREE.InstancedMesh(unitBoxGeo, emitterMat, 3);
    const rearCorners: Array<[number, number]> = [
      [slabCenterX - 0.84, -0.58],
      [slabCenterX + 0.84, -0.58],
      [slabCenterX - 0.84, 0.58],
    ];
    rearCorners.forEach(([sx, sz], idx) => {
      this.setBoxInstance(
        emittersInst,
        idx,
        sx + (sx < 0 ? 0.016 : -0.016),
        0.32,
        sz + (sz < 0 ? 0.016 : -0.016),
        0.011,
        0.44,
        0.011
      );
    });
    emittersInst.instanceMatrix.needsUpdate = true;
    tableGroup.add(emittersInst);

    const estopCap = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 16)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#dc2626',
          emissive: '#991b1b',
          emissiveIntensity: 0.45,
          roughness: 0.3,
        })
      )
    );
    estopCap.position.set(slabCenterX + 0.84, 0.228, 0.58);
    tableGroup.add(estopCap);

    // -----------------------------------------------------------------------
    // 6. CNC Machined Wafer Pick Tray & Optical Inspection Place Fixture
    // -----------------------------------------------------------------------
    const pickBase = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.24, 0.022, 0.18)),
      brushedTitaniumMat
    );
    pickBase.position.set(0.44, 0.011, 0.28);
    pickBase.castShadow = true;
    pickBase.receiveShadow = true;
    tableGroup.add(pickBase);

    // Batch all 7 Precision Beveled Silicon Wafer Pucks (6 pick + 1 place) into 1 InstancedMesh!
    const waferGeo = this.trackGeo(createWaferPuckGeometry());
    const wafers = new THREE.InstancedMesh(waferGeo, pcbWaferMat, 7);
    wafers.castShadow = true;
    wafers.receiveShadow = true;
    let wIdx = 0;
    for (const wx of [-0.072, 0.0, 0.072]) {
      for (const wz of [-0.044, 0.044]) {
        this.mInst.makeTranslation(0.44 + wx, 0.022, 0.28 + wz);
        wafers.setMatrixAt(wIdx++, this.mInst);
      }
    }
    this.mInst.makeTranslation(0.44, 0.024, -0.28);
    wafers.setMatrixAt(6, this.mInst);
    wafers.instanceMatrix.needsUpdate = true;
    tableGroup.add(wafers);

    const passRing = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.048, 0.0045, 12, 32)), emitterMat);
    passRing.rotation.x = Math.PI / 2;
    passRing.position.set(0.44, 0.026, -0.28);
    tableGroup.add(passRing);

    this.scene.add(tableGroup);

    // -----------------------------------------------------------------------
    // 7. Dynamic CNC Optical Metrology Obstacle Pylon + Volumetric SDF Dome
    // -----------------------------------------------------------------------
    this.obstacleGroup = new THREE.Group();
    this.obstacleGroup.name = 'dynamic-obstacle-vault';

    const pylonBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.056, 0.068, 0.028, 24)),
      obsidianSteelMat
    );
    pylonBase.position.y = 0.014;
    pylonBase.castShadow = true;
    this.obstacleGroup.add(pylonBase);

    this.obstaclePylonMast = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.022, 0.026, 1.0, 20)),
      carbonMat
    );
    this.obstaclePylonMast.castShadow = true;
    this.obstacleGroup.add(this.obstaclePylonMast);

    this.obstacleSensorHead = new THREE.Group();
    const sensorBody = new THREE.Mesh(
      this.trackGeo(new THREE.OctahedronGeometry(0.052, 2)),
      obsidianSteelMat
    );
    sensorBody.castShadow = true;
    this.obstacleSensorHead.add(sensorBody);

    const sensorCollar = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.054, 0.008, 10, 28)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ea580c',
          emissive: '#f97316',
          emissiveIntensity: 0.72,
          roughness: 0.28,
          metalness: 0.65,
        })
      )
    );
    sensorCollar.rotation.x = Math.PI / 2;
    this.obstacleSensorHead.add(sensorCollar);
    this.obstacleGroup.add(this.obstacleSensorHead);

    // Custom GLSL Shader #2: VolumetricFieldGLSL Fresnel SDF Collision Clearance Shell
    this.obstacleSdfMat = createVolumetricFieldMaterial({
      mode: 'fresnel-barrier',
      primaryColorHex: '#ea580c',
      accentColorHex: '#fb923c',
      opacity: 0.38,
      additive: false,
    });
    this.registry.track(this.obstacleSdfMat);
    this.obstacleSdfDome = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(1.0, 32, 22)),
      this.obstacleSdfMat
    );
    this.obstacleGroup.add(this.obstacleSdfDome);

    this.obstacleHitMesh = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(1.0, 14, 10)),
      this.trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    this.obstacleHitMesh.userData = {
      hitTarget: { kind: 'obstacle', id: 'OB-1' } as InteractiveHitTarget,
    };
    this.obstacleGroup.add(this.obstacleHitMesh);
    this.raycastTargets.push(this.obstacleHitMesh);

    this.obstacleFootprintRing = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.92, 1.0, 48)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: '#f97316',
          transparent: true,
          opacity: 0.68,
          side: THREE.DoubleSide,
        })
      )
    );
    this.obstacleFootprintRing.rotation.x = -Math.PI / 2;
    this.obstacleFootprintRing.position.y = 0.003;
    this.obstacleGroup.add(this.obstacleFootprintRing);
    this.scene.add(this.obstacleGroup);

    // -----------------------------------------------------------------------
    // 8. Sculpted 6-DOF Articulated Industrial Cobot (UR10e / KUKA LBR iiwa)
    // -----------------------------------------------------------------------
    const cobotRoot = new THREE.Group();
    cobotRoot.name = 'synapse-6dof-cobot';

    const pedestal = new THREE.Mesh(this.trackGeo(createSteppedPedestalGeometry()), obsidianSteelMat);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    cobotRoot.add(pedestal);

    const baseCobaltRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.148, 0.0085, 12, 40)),
      cobaltAnodizedMat
    );
    baseCobaltRing.rotation.x = Math.PI / 2;
    baseCobaltRing.position.y = 0.036;
    cobotRoot.add(baseCobaltRing);

    const pcbWindow = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.008, 0.056, 0.072)), pcbWaferMat);
    pcbWindow.position.set(0.104, 0.098, 0.0);
    cobotRoot.add(pcbWindow);

    // Batch 8 Pedestal Anchor Bolts + 48 Harmonic Flange Bolts = 56 stainless bolts in 1 InstancedMesh!
    const flangeBoltGeo = this.trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.011, 8));
    this.boltFlangeInstanced = new THREE.InstancedMesh(flangeBoltGeo, stainlessBoltMat, 56);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      this.vA.set(Math.cos(ang) * 0.156, 0.022, Math.sin(ang) * 0.156);
      this.vScale.set(1.5, 1.4, 1.5);
      this.mInst.compose(this.vA, this.qIdent, this.vScale);
      this.boltFlangeInstanced.setMatrixAt(48 + i, this.mInst);
    }
    cobotRoot.add(this.boltFlangeInstanced);

    // 6 Sculpted Harmonic-Drive Joint Assemblies (drums + torque halos individual; caps & 12 collars Instanced!)
    for (let j = 0; j < 6; j++) {
      const grp = new THREE.Group();
      const bodyMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: this.baseObsidianColor.clone(),
          map: obsidianPbr.map,
          normalMap: obsidianPbr.normalMap,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughnessMap: obsidianPbr.roughnessMap,
          metalnessMap: obsidianPbr.metalnessMap,
          roughness: 0.88,
          metalness: 0.90,
        })
      );
      this.jointBodyMats.push(bodyMat);

      const drum = new THREE.Mesh(
        this.trackGeo(createHarmonicActuatorDrumGeometry(JOINT_RADII[j], JOINT_WIDTHS[j])),
        bodyMat
      );
      drum.castShadow = true;
      drum.receiveShadow = true;
      drum.userData = {
        hitTarget: { kind: 'joint', id: `J${j + 1}`, jointIndex: j } as InteractiveHitTarget,
      };
      this.raycastTargets.push(drum);
      grp.add(drum);

      // Custom GLSL Shader #4: Glowing Torque-Utilization LED Halo Ring
      const haloMat = createActuatorTorqueHaloMaterial();
      this.registry.track(haloMat);
      this.torqueHaloMats.push(haloMat);

      const haloRing = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(JOINT_RADII[j] + 0.004, 0.0055, 10, 32)),
        haloMat
      );
      haloRing.rotation.x = Math.PI / 2;
      grp.add(haloRing);

      cobotRoot.add(grp);
      this.jointGroups.push(grp);
    }

    // Batch 6 machined end-cap bosses into 1 InstancedMesh (saves 5 draw calls!)
    const unitCapGeo = this.trackGeo(new THREE.CylinderGeometry(0.72, 0.78, 1.0, 22));
    this.jointCapsInstanced = new THREE.InstancedMesh(unitCapGeo, brushedTitaniumMat, 6);
    cobotRoot.add(this.jointCapsInstanced);

    // Batch 12 harmonic-drive cobalt collars (2 per joint x 6) into 1 InstancedMesh (saves 11 draw calls!)
    const unitCollarGeo = this.trackGeo(new THREE.TorusGeometry(0.92, 0.09, 10, 28));
    unitCollarGeo.rotateX(Math.PI / 2);
    this.jointCollarsInstanced = new THREE.InstancedMesh(unitCollarGeo, collarInstancedMat, 12);
    cobotRoot.add(this.jointCollarsInstanced);

    // 6 Sculpted Chamfered Cast-Ceramic / Brushed-Titanium Arm Links (ExtrudeGeometry!)
    for (let k = 0; k < 6; k++) {
      const linkGrp = new THREE.Group();
      const linkMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: this.baseCeramicColor.clone(),
          map: brushedTiPbr.map,
          normalMap: brushedTiPbr.normalMap,
          normalScale: new THREE.Vector2(0.42, 0.42),
          roughnessMap: brushedTiPbr.roughnessMap,
          metalnessMap: brushedTiPbr.metalnessMap,
          roughness: 0.72,
          metalness: 0.68,
        })
      );
      this.linkHousingMats.push(linkMat);

      const casting = new THREE.Mesh(this.trackGeo(createSculptedArmLinkGeometry(LINK_RADII[k])), linkMat);
      casting.castShadow = true;
      casting.receiveShadow = true;
      linkGrp.add(casting);

      cobotRoot.add(linkGrp);
      this.linkGroups.push(linkGrp);
    }

    // Batch 6 carbon reinforcement cuffs + 6 cobalt link stripes into 2 InstancedMeshes (saves 10 draw calls!)
    const unitCylGeo = this.trackGeo(new THREE.CylinderGeometry(1.0, 1.02, 1.0, 20));
    this.linkCuffsInstanced = new THREE.InstancedMesh(unitCylGeo, carbonMat, 6);
    this.linkStripesInstanced = new THREE.InstancedMesh(unitCylGeo, cobaltAnodizedMat, 6);
    cobotRoot.add(this.linkCuffsInstanced, this.linkStripesInstanced);

    // Articulated Flexible Corrugated Cable-Dress-Pack (52 overlapping Igus Triflex rings, 1 draw call!)
    const conduitRingGeo = this.trackGeo(createCorrugatedConduitRingGeometry());
    this.dressPackInstanced = new THREE.InstancedMesh(conduitRingGeo, carbonMat, 52);
    this.dressPackInstanced.castShadow = true;
    cobotRoot.add(this.dressPackInstanced);

    // -----------------------------------------------------------------------
    // 9. Precision 2-Finger Parallel Servo Gripper & Emerald Laser TCP Sight
    // -----------------------------------------------------------------------
    this.gripperGroup = new THREE.Group();
    const isoFlange = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.036, 0.040, 0.022, 22)),
      obsidianSteelMat
    );
    isoFlange.rotation.x = Math.PI / 2;
    this.gripperGroup.add(isoFlange);

    const actuatorBlock = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.098, 0.036, 0.034)),
      obsidianSteelMat
    );
    actuatorBlock.position.z = 0.026;
    actuatorBlock.castShadow = true;
    this.gripperGroup.add(actuatorBlock);

    const linearGuide = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.104, 0.012, 0.012)),
      brushedTitaniumMat
    );
    linearGuide.position.z = 0.044;
    this.gripperGroup.add(linearGuide);

    const jawShape = new THREE.Shape();
    jawShape.moveTo(0, 0);
    jawShape.lineTo(0.016, 0);
    jawShape.lineTo(0.012, 0.068);
    jawShape.lineTo(0.004, 0.074);
    jawShape.lineTo(0, 0.074);
    jawShape.closePath();
    const jawGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(jawShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.002,
        bevelSegments: 2,
      })
    );
    jawGeo.translate(-0.008, 0, -0.008);
    jawGeo.rotateX(Math.PI / 2);

    this.jawLeft = new THREE.Group();
    const jawLMesh = new THREE.Mesh(jawGeo, brushedTitaniumMat);
    jawLMesh.castShadow = true;
    this.jawLeft.add(jawLMesh);
    this.jawLeft.position.set(-0.030, 0, 0.044);
    this.gripperGroup.add(this.jawLeft);

    this.jawRight = new THREE.Group();
    const jawRMesh = new THREE.Mesh(jawGeo, brushedTitaniumMat);
    jawRMesh.scale.x = -1;
    jawRMesh.castShadow = true;
    this.jawRight.add(jawRMesh);
    this.jawRight.position.set(0.030, 0, 0.044);
    this.gripperGroup.add(this.jawRight);

    // Custom GLSL Shader #5: Emerald Laser TCP Sightline + Reticle
    this.laserMat = createTcpLaserSightMaterial();
    this.registry.track(this.laserMat);

    const laserBeam = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.0032, 0.0052, 0.12, 14, 1, true)),
      this.laserMat
    );
    laserBeam.rotation.x = Math.PI / 2;
    laserBeam.position.z = 0.106;
    this.gripperGroup.add(laserBeam);

    this.laserHalo = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.025, 0.0032, 10, 32)),
      this.laserMat
    );
    this.laserHalo.position.z = 0.165;
    this.gripperGroup.add(this.laserHalo);
    cobotRoot.add(this.gripperGroup);
    this.scene.add(cobotRoot);

    // -----------------------------------------------------------------------
    // 10. A/B Solver Diff Ghost Articulated Arm — SINGLE InstancedMesh (1 draw call!)
    // -----------------------------------------------------------------------
    const ghostMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.36,
        roughness: 0.25,
        metalness: 0.4,
        depthWrite: false,
      })
    );
    const ghostUnitGeo = this.trackGeo(new THREE.CylinderGeometry(1.0, 1.0, 1.0, 14));
    this.ghostArmInstanced = new THREE.InstancedMesh(ghostUnitGeo, ghostMat, 12);
    this.ghostArmInstanced.visible = false;
    this.scene.add(this.ghostArmInstanced);

    // -----------------------------------------------------------------------
    // 11. Yoshikawa Manipulability Ellipsoid (Custom GLSL Shader #3: Von Mises)
    // -----------------------------------------------------------------------
    this.ellipsoidMat = createVolumetricFieldMaterial({
      mode: 'von-mises-fea',
      primaryColorHex: '#10b981',
      accentColorHex: '#38bdf8',
      opacity: 0.42,
      stressScale: 0.48,
      additive: false,
    });
    this.ellipsoidMat.depthWrite = false;
    this.registry.track(this.ellipsoidMat);

    this.ellipsoidMesh = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(1, 28, 20)),
      this.ellipsoidMat
    );
    this.scene.add(this.ellipsoidMesh);

    // Batch 3 orthogonal ellipsoid axis needles into 1 InstancedMesh (saves 2 draw calls!)
    const axisGeo = this.trackGeo(new THREE.CylinderGeometry(0.0022, 0.0022, 2.0, 8));
    this.ellipsoidAxesInstanced = new THREE.InstancedMesh(
      axisGeo,
      this.trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 })),
      3
    );
    this.ellipsoidAxesInstanced.setColorAt(0, new THREE.Color('#10b981'));
    this.ellipsoidAxesInstanced.setColorAt(1, new THREE.Color('#38bdf8'));
    this.ellipsoidAxesInstanced.setColorAt(2, new THREE.Color('#f59e0b'));
    if (this.ellipsoidAxesInstanced.instanceColor) {
      this.ellipsoidAxesInstanced.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.ellipsoidAxesInstanced);

    // -----------------------------------------------------------------------
    // 12. Volumetric Minimum-Jerk Trajectory Ribbon + Ghost A/B Ribbon
    // -----------------------------------------------------------------------
    this.ribbonMat = createVolumetricFieldMaterial({
      mode: 'streamline-ribbon',
      primaryColorHex: '#2563eb',
      accentColorHex: '#38bdf8',
      opacity: 0.92,
      additive: false,
    });
    this.registry.track(this.ribbonMat);

    this.ghostRibbonMat = createVolumetricFieldMaterial({
      mode: 'streamline-ribbon',
      primaryColorHex: '#d97706',
      accentColorHex: '#fde047',
      opacity: 0.68,
      additive: false,
    });
    this.registry.track(this.ghostRibbonMat);

    // -----------------------------------------------------------------------
    // 13. Active IK Target Beacon & 6 Selectable Waypoint Beacons (WP-1..WP-6)
    // -----------------------------------------------------------------------
    this.targetBeacon = new THREE.Group();
    this.targetCore = new THREE.Mesh(
      this.trackGeo(new THREE.OctahedronGeometry(0.022, 0)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#10b981',
          emissive: '#10b981',
          emissiveIntensity: 0.9,
          roughness: 0.18,
          metalness: 0.4,
        })
      )
    );
    this.targetBeacon.add(this.targetCore);

    const targetRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.042, 0.0036, 10, 32)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: '#10b981' }))
    );
    targetRing.rotation.x = Math.PI / 2;
    this.targetBeacon.add(targetRing);

    this.targetHitMesh = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.055, 10, 8)),
      this.trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    this.targetHitMesh.userData = {
      hitTarget: { kind: 'target', id: 'TCP_TARGET' } as InteractiveHitTarget,
    };
    this.targetBeacon.add(this.targetHitMesh);
    this.raycastTargets.push(this.targetHitMesh);
    this.scene.add(this.targetBeacon);

    // Batch 6 Waypoint Stems into 1 InstancedMesh (saves 5 draw calls!)
    const stemMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: '#64748b', transparent: true, opacity: 0.36 })
    );
    const stemUnitGeo = this.trackGeo(new THREE.CylinderGeometry(0.0022, 0.0022, 1.0, 6));
    const wpStems = new THREE.InstancedMesh(stemUnitGeo, stemMat, SELECTABLE_WAYPOINTS.length);
    const wpGeo = this.trackGeo(new THREE.OctahedronGeometry(0.017, 1));

    SELECTABLE_WAYPOINTS.forEach((wp, idx) => {
      const wpPos = robToThree(wp.position, new THREE.Vector3());
      const stemH = Math.max(0.04, wpPos.y);
      this.vA.set(wpPos.x, wpPos.y * 0.5, wpPos.z);
      this.vScale.set(1, stemH, 1);
      this.mInst.compose(this.vA, this.qIdent, this.vScale);
      wpStems.setMatrixAt(idx, this.mInst);

      const beacon = new THREE.Mesh(
        wpGeo,
        this.trackMat(
          new THREE.MeshStandardMaterial({
            color: '#2563eb',
            emissive: '#1d4ed8',
            emissiveIntensity: 0.45,
            roughness: 0.25,
            metalness: 0.5,
          })
        )
      );
      beacon.position.copy(wpPos);
      beacon.userData = {
        hitTarget: { kind: 'waypoint', id: wp.id, waypoint: wp } as InteractiveHitTarget,
      };
      this.scene.add(beacon);
      this.waypointMeshes.set(wp.id, beacon);
      this.raycastTargets.push(beacon);
    });
    wpStems.instanceMatrix.needsUpdate = true;
    this.scene.add(wpStems);

    // -----------------------------------------------------------------------
    // 14. Wave 21C Lights-Out ISO-5 Cleanroom Robotics Actors
    //     (Autonomous AMR Shuttle, Overhead Vision Gantry, Conveyor, ISO-15066 Curtain Pillars, QC Crown)
    // -----------------------------------------------------------------------
    this.livingActors = new LivingRoboticsActors();
    this.scene.add(this.livingActors.root);
  }

  private setBoxInstance(
    inst: THREE.InstancedMesh,
    index: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number
  ): void {
    this.vA.set(x, y, z);
    this.vScale.set(sx, sy, sz);
    this.mInst.compose(this.vA, this.qIdent, this.vScale);
    inst.setMatrixAt(index, this.mInst);
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    return this.registry.track(geo);
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    return this.registry.track(mat);
  }

  public setLightingMode(mode: CleanroomLightingMode, renderer: THREE.WebGLRenderer): void {
    this.lightingMode = mode;
    if (mode === 'nightshift') {
      this.nightPmrem.applyToScene(this.scene, 1.12);
      this.scene.background = new THREE.Color('#09111f');
      this.scene.fog = new THREE.Fog('#09111f', 4.2, 9.6);
      this.hemiLight.color.set('#38bdf8');
      this.hemiLight.groundColor.set('#0f172a');
      this.hemiLight.intensity = 0.70;
      this.keyLight.color.set('#dbeafe');
      this.keyLight.intensity = 1.62;
      this.rimLight.color.set('#38bdf8');
      this.rimLight.intensity = 1.48;
      this.wallMat.color.set('#141f33');
      this.ceilingPlenumMat.color.set('#10192b');
      this.cleanroomFloorMat.color.set('#1a263b');
      this.lightCofferMat.color.set('#7dd3fc');
      this.lightCofferMat.emissive.set('#0284c7');
      this.lightCofferMat.emissiveIntensity = 1.85;
      this.wallStripMat.emissive.set('#0ea5e9');
      this.wallStripMat.emissiveIntensity = 2.1;
      renderer.toneMappingExposure = 1.12;
    } else {
      this.daylightPmrem.applyToScene(this.scene, 1.02);
      this.scene.background = new THREE.Color('#e8eef6');
      this.scene.fog = new THREE.Fog('#e8eef6', 4.4, 9.8);
      this.hemiLight.color.set('#f8fbff');
      this.hemiLight.groundColor.set('#cbd5e1');
      this.hemiLight.intensity = 0.96;
      this.keyLight.color.set('#fffdf8');
      this.keyLight.intensity = 2.05;
      this.rimLight.color.set('#93c5fd');
      this.rimLight.intensity = 0.92;
      this.wallMat.color.set('#f0f4f9');
      this.ceilingPlenumMat.color.set('#dce4ef');
      this.cleanroomFloorMat.color.set('#d8e0eb');
      this.lightCofferMat.color.set('#ffffff');
      this.lightCofferMat.emissive.set('#f0f9ff');
      this.lightCofferMat.emissiveIntensity = 1.45;
      this.wallStripMat.emissive.set('#2563eb');
      this.wallStripMat.emissiveIntensity = 0.9;
      renderer.toneMappingExposure = 1.06;
    }
    for (const mat of this.torqueHaloMats) {
      mat.uniforms.uNightMode.value = mode === 'nightshift' ? 1.0 : 0.0;
    }
    this.livingActors.setLightingMode(mode);
  }

  public updateTargetAndWaypoints(targetPos: Vec3, activeWaypointId: WaypointId | null): void {
    robToThree(targetPos, this.vA);
    this.targetBeacon.position.copy(this.vA);

    for (const [id, mesh] of this.waypointMeshes.entries()) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (id === activeWaypointId) {
        mat.color.set('#10b981');
        mat.emissive.set('#059669');
        mat.emissiveIntensity = 0.95;
        mesh.scale.setScalar(1.32);
      } else {
        mat.color.set('#2563eb');
        mat.emissive.set('#1d4ed8');
        mat.emissiveIntensity = 0.42;
        mesh.scale.setScalar(1.0);
      }
    }
  }

  public updateObstacle(centerRob: Vec3, radiusM: number, safetyMarginM: number, minClearanceM: number): void {
    this.lastObstacleCenterRob = centerRob;
    robToThree(centerRob, this.vA);
    const totalR = radiusM + safetyMarginM;
    this.obstacleGroup.position.set(this.vA.x, 0, this.vA.z);
    const mastH = Math.max(0.06, this.vA.y);
    this.obstaclePylonMast.scale.set(1, mastH, 1);
    this.obstaclePylonMast.position.y = mastH * 0.5;
    this.obstacleSensorHead.position.y = this.vA.y;
    this.obstacleSensorHead.scale.setScalar(Math.max(0.65, radiusM / 0.10));

    this.obstacleSdfDome.position.y = this.vA.y;
    this.obstacleSdfDome.scale.setScalar(totalR);
    this.obstacleHitMesh.position.y = this.vA.y;
    this.obstacleHitMesh.scale.setScalar(totalR);
    this.obstacleFootprintRing.scale.setScalar(totalR);

    const isIntrusion = minClearanceM < 0;
    (this.obstacleSdfMat.uniforms.uPrimaryColor.value as THREE.Color).set(
      isIntrusion ? '#dc2626' : '#ea580c'
    );
    (this.obstacleSdfMat.uniforms.uAccentColor.value as THREE.Color).set(
      isIntrusion ? '#fca5a5' : '#fb923c'
    );
  }

  public updateTrajectoryRibbons(
    trajectory: PlanTrajectoryResult,
    ghostTrajectory: PlanTrajectoryResult | null,
    showSolverDiff: boolean
  ): void {
    if (this.ribbonMesh) {
      this.scene.remove(this.ribbonMesh);
      this.ribbonMesh.geometry.dispose();
      this.ribbonMesh = null;
    }
    const pts = trajectory.waypoints.map((wp) => robToThree(wp.endEffectorPosition, new THREE.Vector3()));
    if (pts.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, Math.max(64, pts.length * 2), 0.0095, 12, false);
      (this.ribbonMat.uniforms.uPrimaryColor.value as THREE.Color).set(
        trajectory.collisionFree ? '#2563eb' : '#dc2626'
      );
      (this.ribbonMat.uniforms.uAccentColor.value as THREE.Color).set(
        trajectory.collisionFree ? '#38bdf8' : '#fb923c'
      );
      this.ribbonMesh = new THREE.Mesh(geo, this.ribbonMat);
      this.scene.add(this.ribbonMesh);
    }

    if (this.ghostRibbonMesh) {
      this.scene.remove(this.ghostRibbonMesh);
      this.ghostRibbonMesh.geometry.dispose();
      this.ghostRibbonMesh = null;
    }
    if (showSolverDiff && ghostTrajectory && ghostTrajectory.waypoints.length >= 2) {
      const gPts = ghostTrajectory.waypoints.map((wp) =>
        robToThree(wp.endEffectorPosition, new THREE.Vector3())
      );
      const gCurve = new THREE.CatmullRomCurve3(gPts);
      const gGeo = new THREE.TubeGeometry(gCurve, Math.max(56, gPts.length * 2), 0.0068, 10, false);
      this.ghostRibbonMesh = new THREE.Mesh(gGeo, this.ghostRibbonMat);
      this.scene.add(this.ghostRibbonMesh);
    }
  }

  public applyPose(update: WorkcellPoseUpdate): void {
    const fk = forwardKinematics(update.jointsDeg);
    const pts = fk.jointPositions;
    const axes = fk.jointAxes;
    this.lastJointPositionsRob = pts;

    let boltIdx = 0;

    for (let j = 0; j < 6; j++) {
      robToThree(pts[j], this.vA);
      robToThree(axes[j], this.vAxis).normalize();
      this.jointGroups[j].position.copy(this.vA);
      this.qTmp.setFromUnitVectors(this.upVec, this.vAxis);
      this.jointGroups[j].quaternion.copy(this.qTmp);

      // Update instanced brushed-titanium cap boss
      this.vScale.set(JOINT_RADII[j], JOINT_WIDTHS[j] + 0.012, JOINT_RADII[j]);
      this.mInst.compose(this.vA, this.qTmp, this.vScale);
      this.jointCapsInstanced.setMatrixAt(j, this.mInst);

      // Update 2 instanced harmonic-drive collars per joint
      const rJ = JOINT_RADII[j];
      const wOff = JOINT_WIDTHS[j] * 0.38;
      this.vScale.set(rJ, rJ, rJ);
      this.vB.set(0, wOff, 0).applyQuaternion(this.qTmp).add(this.vA);
      this.mInst.compose(this.vB, this.qTmp, this.vScale);
      this.jointCollarsInstanced.setMatrixAt(j * 2, this.mInst);
      this.vB.set(0, -wOff, 0).applyQuaternion(this.qTmp).add(this.vA);
      this.mInst.compose(this.vB, this.qTmp, this.vScale);
      this.jointCollarsInstanced.setMatrixAt(j * 2 + 1, this.mInst);

      // Update 8 instanced flange bolts per joint in world space (zero allocation)
      const boltR = rJ * 0.80;
      const halfW = JOINT_WIDTHS[j] * 0.51;
      for (let b = 0; b < 8; b++) {
        const ang = (b / 8) * Math.PI * 2;
        this.vB.set(Math.cos(ang) * boltR, halfW, Math.sin(ang) * boltR).applyQuaternion(this.qTmp).add(this.vA);
        this.mInst.compose(this.vB, this.qTmp, this.sOne);
        this.boltFlangeInstanced.setMatrixAt(boltIdx++, this.mInst);
      }

      // Per-joint torque / thermal shader + cutaway housing tint
      const jDyn = update.dynamics.joints[j];
      const utilRatio = jDyn ? jDyn.utilizationPct / 100 : 0.2;
      const haloMat = this.torqueHaloMats[j];
      haloMat.uniforms.uUtil.value = utilRatio;
      haloMat.uniforms.uThermalMode.value = update.thermalCutaway ? 1.0 : 0.0;
      haloMat.uniforms.uSelected.value = update.selectedJointIndex === j ? 1.0 : 0.0;

      const bodyMat = this.jointBodyMats[j];
      const linkMat = this.linkHousingMats[j];

      if (update.thermalCutaway) {
        computeThermalColor(jDyn ? Math.max(jDyn.utilizationPct, jDyn.thermalLoadPct) : 25, this.tmpCol);
        bodyMat.color.copy(this.baseObsidianColor).lerp(this.tmpCol, 0.72);
        bodyMat.emissive.copy(this.tmpCol);
        bodyMat.emissiveIntensity = 0.45 + utilRatio * 0.55;
        this.jointCollarsInstanced.setColorAt(j * 2, this.tmpCol);
        this.jointCollarsInstanced.setColorAt(j * 2 + 1, this.tmpCol);
        linkMat.color.copy(this.baseCeramicColor).lerp(this.tmpCol, 0.62);
        linkMat.emissive.copy(this.tmpCol);
        linkMat.emissiveIntensity = 0.26 + utilRatio * 0.34;
      } else {
        const isSel = update.selectedJointIndex === j;
        bodyMat.color.copy(this.baseObsidianColor);
        bodyMat.emissive.set(isSel ? '#2563eb' : '#000000');
        bodyMat.emissiveIntensity = isSel ? 0.45 : 0.0;
        this.jointCollarsInstanced.setColorAt(j * 2, this.baseCobaltColor);
        this.jointCollarsInstanced.setColorAt(j * 2 + 1, this.baseCobaltColor);
        linkMat.color.copy(this.baseCeramicColor);
        linkMat.emissive.copy(this.blackColor);
        linkMat.emissiveIntensity = 0.0;
      }
    }
    this.jointCapsInstanced.instanceMatrix.needsUpdate = true;
    this.jointCollarsInstanced.instanceMatrix.needsUpdate = true;
    if (this.jointCollarsInstanced.instanceColor) {
      this.jointCollarsInstanced.instanceColor.needsUpdate = true;
    }
    this.boltFlangeInstanced.instanceMatrix.needsUpdate = true;

    // Position 6 Sculpted Arm Links + Instanced Carbon Cuffs & Cobalt Stripes
    for (let k = 0; k < 6; k++) {
      robToThree(pts[k], this.vA);
      robToThree(pts[k + 1], this.vB);
      this.vDir.subVectors(this.vB, this.vA);
      const segLen = this.vDir.length();
      if (segLen < 0.005) {
        this.linkGroups[k].visible = false;
        this.vScale.set(0, 0, 0);
        this.mInst.compose(this.vA, this.qIdent, this.vScale);
        this.linkCuffsInstanced.setMatrixAt(k, this.mInst);
        this.linkStripesInstanced.setMatrixAt(k, this.mInst);
      } else {
        this.linkGroups[k].visible = true;
        this.vMid.addVectors(this.vA, this.vB).multiplyScalar(0.5);
        this.linkGroups[k].position.copy(this.vMid);
        this.linkGroups[k].scale.set(1, segLen, 1);
        this.vDir.divideScalar(segLen);
        this.qTmp.setFromUnitVectors(this.upVec, this.vDir);
        this.linkGroups[k].quaternion.copy(this.qTmp);

        const lr = LINK_RADII[k];
        this.vScale.set(lr * 0.94, segLen * 0.22, lr * 0.94);
        this.mInst.compose(this.vMid, this.qTmp, this.vScale);
        this.linkCuffsInstanced.setMatrixAt(k, this.mInst);

        this.vC.copy(this.vDir).multiplyScalar(segLen * 0.14).add(this.vMid);
        this.vScale.set(lr * 0.97, segLen * 0.045, lr * 0.97);
        this.mInst.compose(this.vC, this.qTmp, this.vScale);
        this.linkStripesInstanced.setMatrixAt(k, this.mInst);
      }
    }
    this.linkCuffsInstanced.instanceMatrix.needsUpdate = true;
    this.linkStripesInstanced.instanceMatrix.needsUpdate = true;

    // Continuous Flexible Corrugated Cable-Dress-Pack along Arm Backbone (zero GC!)
    for (let i = 0; i < 7; i++) {
      robToThree(pts[i], this.dressPackCurvePts[i]);
      this.dressPackCurvePts[i].y += i === 0 ? 0.08 : 0.044;
      this.dressPackCurvePts[i].z += i >= 1 && i <= 4 ? 0.036 : 0.018;
    }
    const ringCount = this.dressPackInstanced.count;
    for (let r = 0; r < ringCount; r++) {
      const tGlobal = (r / (ringCount - 1)) * 4.6;
      const seg = Math.min(4, Math.floor(tGlobal));
      const localT = tGlobal - seg;
      this.vA.copy(this.dressPackCurvePts[seg]).lerp(this.dressPackCurvePts[seg + 1], localT);
      if (seg === 1 || seg === 2) {
        this.vA.y += Math.sin(localT * Math.PI) * 0.022;
      }
      this.vB.subVectors(this.dressPackCurvePts[seg + 1], this.dressPackCurvePts[seg]);
      if (this.vB.lengthSq() > 1e-6) {
        this.vB.normalize();
        this.qBolt.setFromUnitVectors(this.upVec, this.vB);
      } else {
        this.qBolt.identity();
      }
      this.mInst.compose(this.vA, this.qBolt, this.sOne);
      this.dressPackInstanced.setMatrixAt(r, this.mInst);
    }
    this.dressPackInstanced.instanceMatrix.needsUpdate = true;

    // Align 2-Finger Servo Gripper to exact T_06 frame + articulate jaw stroke
    const R = fk.endEffectorRotation;
    robToThree([R[0][0], R[1][0], R[2][0]], this.eX).normalize();
    robToThree([R[0][1], R[1][1], R[2][1]], this.eY).normalize();
    robToThree([R[0][2], R[1][2], R[2][2]], this.eZ).normalize();
    this.mRot.makeBasis(this.eX, this.eY, this.eZ);
    robToThree(pts[6], this.vA);
    this.gripperGroup.position.copy(this.vA);
    this.gripperGroup.quaternion.setFromRotationMatrix(this.mRot);

    const jawSpread = 0.020 + Math.max(0, Math.min(1, update.gripperOpenRatio)) * 0.018;
    this.jawLeft.position.x = -jawSpread;
    this.jawRight.position.x = jawSpread;

    // Yoshikawa Manipulability Ellipsoid + Instanced Principal Axes at TCP
    this.ellipsoidMesh.visible = update.showEllipsoid;
    this.ellipsoidAxesInstanced.visible = update.showEllipsoid;
    this.obstacleSdfDome.visible = update.showSdfShell;
    this.obstacleFootprintRing.visible = update.showSdfShell;

    const manip = update.ikResult.manipulability;
    this.ellipsoidMesh.position.copy(this.vA);
    robToThree(manip.ellipsoidAxes[0], this.eX).normalize();
    robToThree(manip.ellipsoidAxes[1], this.eY).normalize();
    this.eZ.crossVectors(this.eX, this.eY).normalize();
    this.mRot.makeBasis(this.eX, this.eY, this.eZ);
    this.ellipsoidMesh.quaternion.setFromRotationMatrix(this.mRot);

    const sx = Math.max(0.035, manip.ellipsoidRadii[0] * 0.24);
    const sy = Math.max(0.035, manip.ellipsoidRadii[1] * 0.24);
    const sz = Math.max(0.035, manip.ellipsoidRadii[2] * 0.24);
    this.ellipsoidMesh.scale.set(sx, sy, sz);

    // Update 3 instanced principal axis needles inside TCP ellipsoid frame
    this.qBolt.copy(this.ellipsoidMesh.quaternion).multiply(this.qRot90Z);
    this.vScale.set(1, sx, 1);
    this.mInst.compose(this.vA, this.qBolt, this.vScale);
    this.ellipsoidAxesInstanced.setMatrixAt(0, this.mInst);

    this.vScale.set(1, sy, 1);
    this.mInst.compose(this.vA, this.ellipsoidMesh.quaternion, this.vScale);
    this.ellipsoidAxesInstanced.setMatrixAt(1, this.mInst);

    this.qBolt.copy(this.ellipsoidMesh.quaternion).multiply(this.qRot90X);
    this.vScale.set(1, sz, 1);
    this.mInst.compose(this.vA, this.qBolt, this.vScale);
    this.ellipsoidAxesInstanced.setMatrixAt(2, this.mInst);
    this.ellipsoidAxesInstanced.instanceMatrix.needsUpdate = true;

    const stressNorm =
      manip.singularityStatus === 'critical'
        ? 0.96
        : manip.singularityStatus === 'caution'
          ? 0.68
          : 0.34;
    this.ellipsoidMat.uniforms.uStressScale.value = stressNorm;

    // Ghost A/B Solver Diff Articulated Arm — SINGLE InstancedMesh (1 draw call!)
    if (update.showSolverDiff && update.ghostJointsDeg && update.ghostJointsDeg.length === 6) {
      this.ghostArmInstanced.visible = true;
      const gFk = forwardKinematics(update.ghostJointsDeg);
      const gPts = gFk.jointPositions;
      const gAxes = gFk.jointAxes;
      for (let j = 0; j < 6; j++) {
        robToThree(gPts[j], this.vA);
        robToThree(gAxes[j], this.vAxis).normalize();
        this.qTmp.setFromUnitVectors(this.upVec, this.vAxis);
        this.vScale.set(JOINT_RADII[j] * 0.84, JOINT_WIDTHS[j] * 0.84, JOINT_RADII[j] * 0.84);
        this.mInst.compose(this.vA, this.qTmp, this.vScale);
        this.ghostArmInstanced.setMatrixAt(j, this.mInst);

        robToThree(gPts[j + 1], this.vB);
        this.vDir.subVectors(this.vB, this.vA);
        const segLen = this.vDir.length();
        if (segLen < 0.005) {
          this.vScale.set(0, 0, 0);
          this.mInst.compose(this.vA, this.qIdent, this.vScale);
        } else {
          this.vMid.addVectors(this.vA, this.vB).multiplyScalar(0.5);
          this.vDir.divideScalar(segLen);
          this.qTmp.setFromUnitVectors(this.upVec, this.vDir);
          const lr = LINK_RADII[j] * 0.72;
          this.vScale.set(lr, segLen, lr);
          this.mInst.compose(this.vMid, this.qTmp, this.vScale);
        }
        this.ghostArmInstanced.setMatrixAt(6 + j, this.mInst);
      }
      this.ghostArmInstanced.instanceMatrix.needsUpdate = true;
    } else {
      this.ghostArmInstanced.visible = false;
    }
  }

  public tickShaders(elapsedSec: number, dt: number, animateMotion: boolean): void {
    updateVolumetricFieldUniforms(this.ribbonMat, elapsedSec);
    updateVolumetricFieldUniforms(this.ghostRibbonMat, elapsedSec * 0.92);
    updateVolumetricFieldUniforms(this.ellipsoidMat, elapsedSec);

    robToThree(this.lastObstacleCenterRob, this.vC);
    const pulseR = 0.08 + ((elapsedSec * 0.22) % 0.36);
    updateVolumetricFieldUniforms(this.obstacleSdfMat, elapsedSec, {
      pulseOrigin: [this.vC.x, this.vC.y, this.vC.z],
      pulseRadius: pulseR,
    });

    for (const mat of this.torqueHaloMats) {
      mat.uniforms.uTime.value = elapsedSec;
    }
    this.laserMat.uniforms.uTime.value = elapsedSec;
    this.laserMat.uniforms.uIntensity.value = this.lightingMode === 'nightshift' ? 1.45 : 1.0;

    if (animateMotion) {
      this.targetCore.rotation.y += dt * 1.45;
      this.laserHalo.rotation.z += dt * 2.4;
      this.obstacleSensorHead.rotation.y += dt * 0.75;
    }
  }

  public getJointWorldPositionThree(jointIndex: number, out: THREE.Vector3): THREE.Vector3 {
    const idx = Math.max(0, Math.min(6, jointIndex));
    return robToThree(this.lastJointPositionsRob[idx], out);
  }

  public getTcpWorldPositionThree(out: THREE.Vector3): THREE.Vector3 {
    return robToThree(this.lastJointPositionsRob[6], out);
  }

  public getObstacleWorldPositionThree(out: THREE.Vector3): THREE.Vector3 {
    return robToThree(this.lastObstacleCenterRob, out);
  }

  public applyLivingActivity(
    activity: RoboticsActivityState,
    elapsedSec: number,
    peakUtilPct: number
  ): void {
    this.getTcpWorldPositionThree(this.vA);
    this.livingActors.applyActivity(activity, elapsedSec, this.vA, peakUtilPct);
  }

  public dispose(): void {
    this.livingActors.dispose();
    if (this.ribbonMesh) {
      this.ribbonMesh.geometry.dispose();
      this.ribbonMesh = null;
    }
    if (this.ghostRibbonMesh) {
      this.ghostRibbonMesh.geometry.dispose();
      this.ghostRibbonMesh = null;
    }
    for (const stack of this.pbrStacks) {
      stack.dispose();
    }
    this.registry.disposeAll();
  }
}
