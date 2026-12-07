import * as THREE from 'three';
import {
  SkyDiurnalPMREM,
  createAtmosphericSkyMaterial,
  createBrushedMetalPbr,
  createCurtainWallMullionPbr,
  createArchitecturalConcretePbr,
  createWaterFresnelMaterial,
  createVolumetricFieldMaterial,
  createPlanetaryEarthDataTexture,
  createPlanetaryEarthMaterial,
  createPlanetaryCloudDeckMaterial,
  createNorthSeaHubRingMaterial,
  createPlanetaryRayleighLimbMaterial,
  createCycloneVortexMaterial,
  createJensenWakePlumeMaterial,
  updateSkyUniforms,
  updateWaterUniforms,
  updateVolumetricFieldUniforms,
  HoverCalloutManager,
  LivingClimateActorsRig,
  dampVector3,
  type CalloutAnchor,
  type ProjectedCalloutPin,
  type StageScratchPool,
  type StudioStageRuntime,
} from '../graphics';
import {
  ClimateActivityDirector,
  type ClimateActivityPhase,
} from './climateActivityDirector';
import {
  ClimateTourDirector,
  type ClimateTourStopId,
} from './climateTourDirector';
import type { ClimateFoleyTelemetry } from './climateAudioFoley';
import type {
  AtmosphereParams,
  AtmosphereResult,
  GridBalanceResult,
  WakeArrayParams,
  WakeArrayResult,
} from '../engine/climatePhysics';

export type CameraPreset = 'horizon' | 'offshore' | 'cyclone' | 'gridflow';
export type LightingPreset = 'golden' | 'noon' | 'night';

export interface TourSyncEvent {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly stopId: ClimateTourStopId;
  readonly recommendedPhase: ClimateActivityPhase;
}

export interface HeliosSceneSyncState {
  cameraPreset: CameraPreset;
  lightingPreset: LightingPreset;
  activityPhase: ClimateActivityPhase;
  autoCycle: boolean;
  tourActive: boolean;
  dispatchHour: number; // 0..23
  forecastDay: number; // 1..10
  showWakeDiff: boolean;
  isPlaying: boolean;
  selectedTurbineId: string | null;
  hoveredTargetId: string | null;
  selectedOrbitalTarget: 'cyclone' | 'north-sea-hub' | null;
  drawerOpen: boolean;
  atmosphereParams: AtmosphereParams;
  atmosphereResult: AtmosphereResult;
  wakeParams: WakeArrayParams;
  wakeResult: WakeArrayResult;
  gridResult: GridBalanceResult;
}

export interface PickHitResult {
  kind: 'cyclone' | 'north-sea-hub' | 'turbine' | 'hvdc-substation';
  id: string;
}

const PLANET_RADIUS = 30.0;
const PLANET_CENTER = new THREE.Vector3(-19.5, -25.5, -13.0);
const HVDC_WORLD_POS = new THREE.Vector3(-21.5, 0.0, 38.5);
const EARTH_ROT_Y = -0.94;
const NORTH_SEA_LAT = 54.15;
const NORTH_SEA_LON = 2.85;

const LIGHTING_HOURS: Readonly<Record<LightingPreset, number>> = {
  golden: 17.25,
  noon: 12.5,
  night: 20.5,
};

function latLonToLocalUnit(latDeg: number, lonDeg: number, out: THREE.Vector3): THREE.Vector3 {
  const phi = ((lonDeg + 180.0) / 360.0) * Math.PI * 2.0;
  const theta = ((90.0 - latDeg) / 180.0) * Math.PI;
  out.set(
    -Math.cos(phi) * Math.sin(theta),
    Math.cos(theta),
    Math.sin(phi) * Math.sin(theta),
  );
  return out.normalize();
}

/** Normalize ExtrudeGeometry UVs cleanly via planar projection (kills zebra aliasing #290/#296). */
function normalizePlanarUVs(geo: THREE.BufferGeometry, scale = 0.25): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    uv.setXY(i, (x + z * 0.5) * scale + 0.5, y * scale + 0.5);
  }
  uv.needsUpdate = true;
}

/** Sculpted yellow marine monopile + splash-zone flange + work deck (zero bare cylinders). */
function buildMonopileJacketGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.01, -1.6),
    new THREE.Vector2(0.54, -1.6),
    new THREE.Vector2(0.50, 0.0),
    new THREE.Vector2(0.47, 1.05),
    new THREE.Vector2(0.76, 1.12), // access platform overhang
    new THREE.Vector2(0.76, 1.32),
    new THREE.Vector2(0.56, 1.35),
    new THREE.Vector2(0.44, 1.88), // upper bolted transition flange
    new THREE.Vector2(0.49, 1.94),
    new THREE.Vector2(0.42, 2.02),
    new THREE.Vector2(0.01, 2.02),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth tapered offshore steel tower with bolted section rings. */
function buildTaperedTowerGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.41, 2.0),
    new THREE.Vector2(0.39, 3.6),
    new THREE.Vector2(0.405, 3.64), // flange seam 1
    new THREE.Vector2(0.385, 3.68),
    new THREE.Vector2(0.34, 5.4),
    new THREE.Vector2(0.352, 5.44), // flange seam 2
    new THREE.Vector2(0.335, 5.48),
    new THREE.Vector2(0.28, 7.15),
    new THREE.Vector2(0.30, 7.28), // yaw bearing collar
    new THREE.Vector2(0.01, 7.28),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.computeVertexNormals();
  return geo;
}

/** Chamfered aerodynamic 15 MW offshore nacelle housing with normalized planar UVs. */
function buildSculptedNacelleGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-1.15, -0.34);
  shape.lineTo(0.82, -0.34);
  shape.quadraticCurveTo(1.16, -0.32, 1.20, -0.06);
  shape.lineTo(1.20, 0.28);
  shape.quadraticCurveTo(1.12, 0.46, 0.80, 0.48);
  shape.lineTo(-0.88, 0.48);
  shape.quadraticCurveTo(-1.18, 0.44, -1.24, 0.14);
  shape.lineTo(-1.24, -0.18);
  shape.quadraticCurveTo(-1.24, -0.34, -1.15, -0.34);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.78,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.08,
  });
  geo.translate(0, 0, -0.39);
  normalizePlanarUVs(geo, 0.35);
  geo.computeVertexNormals();
  return geo;
}

/** Single-draw-call merged 3-blade airfoil-tapered rotor + ogive nose spinner cone. */
function buildThreeBladeRotorGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vOffset = 0;

  // 1. Ogive aerodynamic nose cone centered along +X
  const nosePts = [
    new THREE.Vector2(0.005, 0.92),
    new THREE.Vector2(0.18, 0.72),
    new THREE.Vector2(0.32, 0.42),
    new THREE.Vector2(0.39, 0.06),
    new THREE.Vector2(0.36, -0.24),
    new THREE.Vector2(0.005, -0.24),
  ];
  const noseGeo = new THREE.LatheGeometry(nosePts, 14);
  noseGeo.rotateZ(-Math.PI / 2);
  noseGeo.computeVertexNormals();

  const appendGeo = (g: THREE.BufferGeometry): void => {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    const idx = g.getIndex();
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      uvs.push(u ? u.getX(i) : 0.5, u ? u.getY(i) : 0.5);
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        indices.push(idx.getX(i) + vOffset);
      }
    } else {
      for (let i = 0; i < p.count; i++) {
        indices.push(vOffset + i);
      }
    }
    vOffset += p.count;
    g.dispose();
  };

  appendGeo(noseGeo);

  // 2. Three lofted, tapered, pitch-twisted airfoil blades (length = 4.65 world units -> 9.3u dia)
  const bladeLen = 4.65;
  const spanSegs = 9;
  const profileSegs = 8;

  for (let b = 0; b < 3; b++) {
    const bladeAngle = (b * Math.PI * 2.0) / 3.0;
    const cosB = Math.cos(bladeAngle);
    const sinB = Math.sin(bladeAngle);
    const baseVertex = vOffset;

    for (let s = 0; s <= spanSegs; s++) {
      const frac = s / spanSegs;
      const radial = 0.34 + frac * bladeLen;
      // Realistic NREL/Vestas chord taper & structural root-to-tip aerodynamic twist
      const chord =
        frac < 0.16
          ? 0.17 + frac * 1.4
          : 0.40 * Math.pow(1.0 - (frac - 0.16) / 0.86, 0.72) + 0.04;
      const thickness = chord * (frac < 0.2 ? 0.42 : 0.18 + 0.12 * (1.0 - frac));
      const twist = (1.0 - frac) * 0.28 + 0.04;
      const cosT = Math.cos(twist);
      const sinT = Math.sin(twist);

      for (let p = 0; p <= profileSegs; p++) {
        const ang = (p / profileSegs) * Math.PI * 2.0;
        const localZ = Math.cos(ang) * chord * 0.5;
        const localX = Math.sin(ang) * thickness * 0.5 + frac * 0.12; // subtle pre-bend cone
        // Apply aerodynamic pitch twist around radial blade axis
        const tx = localX * cosT - localZ * sinT;
        const tz = localX * sinT + localZ * cosT;
        // Rotate blade around hub X-axis into YZ rotor plane
        const wy = radial * cosB - tz * sinB;
        const wz = radial * sinB + tz * cosB;
        const wx = 0.28 + tx;

        positions.push(wx, wy, wz);
        normals.push(0, 1, 0);
        uvs.push(p / profileSegs, frac);
      }
    }

    const ringStride = profileSegs + 1;
    for (let s = 0; s < spanSegs; s++) {
      for (let p = 0; p < profileSegs; p++) {
        const a = baseVertex + s * ringStride + p;
        const bIdx = a + ringStride;
        const c = bIdx + 1;
        const d = a + 1;
        indices.push(a, bIdx, d);
        indices.push(bIdx, c, d);
      }
    }
    vOffset += (spanSegs + 1) * ringStride;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  merged.computeVertexNormals();
  return merged;
}

/** Builds a curved spherical surface cap conforming smoothly to the planet globe. */
function buildSphericalCapGeometry(
  sphereRadius: number,
  angularRadiusRad: number,
  radialSegs = 12,
  thetaSegs = 28,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= radialSegs; ir++) {
    const f = ir / radialSegs;
    const alpha = f * angularRadiusRad;
    const sinA = Math.sin(alpha);
    const cosA = Math.cos(alpha);
    for (let it = 0; it <= thetaSegs; it++) {
      const th = (it / thetaSegs) * Math.PI * 2.0;
      const x = sphereRadius * sinA * Math.cos(th);
      const y = sphereRadius * sinA * Math.sin(th);
      const z = sphereRadius * cosA;
      positions.push(x, y, z);
      uvs.push(0.5 + 0.5 * f * Math.cos(th), 0.5 + 0.5 * f * Math.sin(th));
    }
  }

  const stride = thetaSegs + 1;
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let it = 0; it < thetaSegs; it++) {
      const a = ir * stride + it;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Single-draw-call batched volumetric wake plumes for all 20 offshore wind turbines. */
function buildBatchedWakePlumesGeometry(
  wakeParams: WakeArrayParams,
  wakeResult: WakeArrayResult,
  forceUnsteeredGhost: boolean,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const axials: number[] = [];
  const deficits: number[] = [];
  const indices: number[] = [];

  const axialSegs = 12;
  const radialSegs = 14;
  const windRad = (wakeParams.windDirectionDeg * Math.PI) / 180.0;
  const cosW = Math.cos(windRad);
  const sinW = Math.sin(windRad);

  const hubY = 7.45;
  const worldScale = 0.0145; // maps meter coordinates neatly into offshore 3D world spacing
  const wakeLenWorld = Math.max(12.0, wakeParams.streamwiseSpacingD * wakeParams.rotorDiameterM * 0.88 * worldScale);
  const r0World = (wakeParams.rotorDiameterM * 0.5) * 0.023; // sleek aerodynamic slipstream radius avoiding cross-row walling

  const xCenterOffset = ((wakeParams.rows - 1) * wakeParams.streamwiseSpacingD * wakeParams.rotorDiameterM) * 0.5;
  const yCenterOffset = ((wakeParams.cols - 1) * wakeParams.crosswindSpacingD * wakeParams.rotorDiameterM) * 0.5;

  let vOffset = 0;
  for (const t of wakeResult.turbines) {
    const tx = (t.xM - xCenterOffset) * worldScale;
    const tz = (t.yM - yCenterOffset) * worldScale;
    const yawDeg = forceUnsteeredGhost ? 0.0 : t.yawDeg;
    const yawRad = (yawDeg * Math.PI) / 180.0;
    const xi0 = 0.5 * Math.pow(Math.cos(yawRad), 2) * Math.sin(yawRad) * wakeParams.thrustCoeffCt;
    const deficitNorm = forceUnsteeredGhost
      ? 0.88
      : Math.min(1.0, Math.max(0.12, (t.wakeDeficitPct + 14.0) / 50.0));

    const baseVertex = vOffset;
    for (let s = 0; s <= axialSegs; s++) {
      const frac = s / axialSegs;
      const distXWorld = 0.4 + frac * wakeLenWorld;
      const distXM = frac * wakeParams.streamwiseSpacingD * wakeParams.rotorDiameterM * 0.88;
      const expandFactor = 1.0 + (1.45 * wakeParams.wakeDecayK * distXM) / wakeParams.rotorDiameterM;
      const radius = r0World * Math.min(expandFactor, 1.48);
      // Jimenez lateral wake deflection curve (physically bends wake sideways away from downstream rotors!)
      const deflectM = (xi0 * distXM) / (1.0 + (wakeParams.wakeDecayK * distXM) / wakeParams.rotorDiameterM);
      const deflectWorld = deflectM * worldScale * 2.35;

      // Rotate local streamwise/crosswind offset into world wind direction
      const cx = tx + distXWorld * cosW - deflectWorld * sinW;
      const cz = tz + distXWorld * sinW + deflectWorld * cosW;

      for (let p = 0; p <= radialSegs; p++) {
        const ang = (p / radialSegs) * Math.PI * 2.0;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        // Cross-section perpendicular to wind flow
        const lat = cosA * radius;
        const vert = sinA * radius * 0.82;
        const vx = cx - lat * sinW;
        const vy = Math.max(0.75, hubY + vert);
        const vz = cz + lat * cosW;

        positions.push(vx, vy, vz);
        uvs.push(frac, p / radialSegs);
        axials.push(frac);
        deficits.push(deficitNorm);
      }
    }

    const stride = radialSegs + 1;
    for (let s = 0; s < axialSegs; s++) {
      for (let p = 0; p < radialSegs; p++) {
        const a = baseVertex + s * stride + p;
        const b = a + stride;
        const c = b + 1;
        const d = a + 1;
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }
    vOffset += (axialSegs + 1) * stride;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aAxial', new THREE.Float32BufferAttribute(axials, 1));
  geo.setAttribute('aDeficit', new THREE.Float32BufferAttribute(deficits, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class HeliosSceneEngine {
  public readonly runtime: StudioStageRuntime;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private readonly diurnalPmrem: SkyDiurnalPMREM;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly moonLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly offshoreFog: THREE.FogExp2;

  // Dual-scale scene groups inside ONE persistent scene
  private readonly orbitalGroup = new THREE.Group();
  private readonly offshoreGroup = new THREE.Group();
  private readonly earthPivot = new THREE.Group();

  // Orbital materials & dynamic meshes
  private readonly earthMat: THREE.ShaderMaterial;
  private readonly cloudDeckMat: THREE.ShaderMaterial;
  private readonly hubRingMat: THREE.ShaderMaterial;
  private readonly innerLimbMat: THREE.ShaderMaterial;
  private readonly outerLimbMat: THREE.ShaderMaterial;
  private readonly rossbyMat: THREE.ShaderMaterial;
  private readonly hvdcRibbonMat: THREE.ShaderMaterial;
  private readonly cycloneMat: THREE.ShaderMaterial;
  private readonly rossbyGroup = new THREE.Group();
  private readonly rossbyPillarMat: THREE.MeshBasicMaterial;
  private readonly satelliteGroup = new THREE.Group();
  private readonly cycloneHitMesh: THREE.Mesh;
  private readonly northSeaHubHitMesh: THREE.Mesh;
  private readonly cycloneCapMesh: THREE.Mesh;
  private readonly northSeaHubBeaconMesh: THREE.Mesh;

  // Offshore 20-turbine wind park instanced meshes & materials
  private readonly offshoreSkyMat: THREE.ShaderMaterial;
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly wakePlumeMat: THREE.ShaderMaterial;
  private readonly wakeGhostMat: THREE.ShaderMaterial;
  private wakePlumeMesh: THREE.Mesh;
  private wakeGhostMesh: THREE.Mesh;
  private readonly monopileInst: THREE.InstancedMesh;
  private readonly towerInst: THREE.InstancedMesh;
  private readonly nacelleInst: THREE.InstancedMesh;
  private readonly rotorInst: THREE.InstancedMesh;
  private readonly beaconInst: THREE.InstancedMesh;
  private readonly turbineHitMesh: THREE.InstancedMesh;
  private readonly selectedRingMesh: THREE.Mesh;
  private readonly hvdcHitMesh: THREE.Mesh;
  private readonly hvdcGroup: THREE.Group;
  private readonly bessSocBarMesh: THREE.Mesh;
  private readonly bessSocMat: THREE.MeshStandardMaterial;
  private readonly beaconMat: THREE.MeshStandardMaterial;
  private readonly ctvVesselGroup = new THREE.Group();
  private readonly activityDirector: ClimateActivityDirector;
  private readonly tourDirector: ClimateTourDirector;
  private readonly livingActors: LivingClimateActorsRig;
  private onAutoPhaseChange?: (phase: ClimateActivityPhase) => void;
  private onTourChange?: (ev: TourSyncEvent) => void;
  private lastSyncedPhase: ClimateActivityPhase = 'approach';
  private reducedMotionQuery: MediaQueryList | null = null;
  private readonly handleReducedMotionChange = (): void => {
    const reduced = Boolean(this.reducedMotionQuery?.matches);
    this.activityDirector.setReducedMotion(reduced);
    this.tourDirector.setReducedMotion(reduced);
  };
  private readonly foleyTelemetry: {
    phase: ClimateActivityPhase;
    scaleMode: 'orbital' | 'offshore';
    windSpeedMs: number;
    galeFactor: number;
    heliRpmNorm: number;
    heliLandedFlush: boolean;
    hvdcPulseIntensity: number;
    cleanHaloOpacity: number;
  } = {
    phase: 'approach',
    scaleMode: 'offshore',
    windSpeedMs: 9.8,
    galeFactor: 1.0,
    heliRpmNorm: 1.0,
    heliLandedFlush: false,
    hvdcPulseIntensity: 0.78,
    cleanHaloOpacity: 0.16,
  };

  // Interactive camera orbit state (zero allocations in rAF!)
  private readonly camTargetPos = new THREE.Vector3();
  private readonly camTargetLook = new THREE.Vector3();
  private readonly camCurrentLook = new THREE.Vector3(-4.5, -4.0, -6.5);
  private orbitYawOffset = 0;
  private orbitPitchOffset = 0;
  private orbitZoomFactor = 1.0;

  // Turbine state cache (zero allocation in rAF)
  private readonly maxTurbines = 64;
  private activeTurbineCount = 20;
  private readonly turbineIds: string[] = [];
  private readonly turbineWorldX = new Float32Array(64);
  private readonly turbineWorldZ = new Float32Array(64);
  private readonly turbineYawRad = new Float32Array(64);
  private readonly turbineRotorSpin = new Float32Array(64);
  private readonly turbineSpinSpeed = new Float32Array(64);
  private readonly turbinePowerMw = new Float32Array(64);
  private readonly turbineDeficitPct = new Float32Array(64);

  // Dirty-check signatures so geometry rebuilds NEVER happen inside rAF
  private lastRossbySig = '';
  private lastWakeSig = '';
  private lastScaleMode: 'orbital' | 'offshore' = 'orbital';
  private lastCameraPreset: CameraPreset = 'horizon';
  private lastLightingKey = '';
  private currentState: HeliosSceneSyncState | null = null;

  // Scratch objects allocated once outside rAF
  private readonly dummyObj = new THREE.Object3D();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tmpColor = new THREE.Color();
  private readonly spaceBgColor = new THREE.Color('#020611');
  private readonly calloutManager = new HoverCalloutManager();
  private readonly calloutAnchors: CalloutAnchor[] = [];
  private readonly ctvBoats: Array<readonly [number, number, number, number]> = [[0, 0, 0, 0]];
  private isDisposed = false;

  public constructor(runtime: StudioStageRuntime) {
    this.runtime = runtime;
    this.scene = runtime.scene;
    this.camera = runtime.camera as THREE.PerspectiveCamera;
    const reg = runtime.registry;

    this.scene.background = new THREE.Color('#020611');
    this.offshoreFog = new THREE.FogExp2('#1c2a48', 0.0014);

    // 1. Cached 4-keyframe SkyDiurnalPMREM IBL (zero rebuilds while scrubbing!)
    this.diurnalPmrem = new SkyDiurnalPMREM(runtime.renderer, 'vernal');
    reg.track(this.diurnalPmrem);

    // 2. Dual-tier light rig (512px BasicShadowMap SW / 1024px GPU, ZERO extra PointLights)
    const shadowSize = Math.min(1024, runtime.tierProfile.shadowMapSize);
    this.sunLight = new THREE.DirectionalLight('#ffb464', 2.95);
    this.sunLight.position.set(-48, 34, 52);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 210;
    this.sunLight.shadow.camera.left = -52;
    this.sunLight.shadow.camera.right = 52;
    this.sunLight.shadow.camera.top = 52;
    this.sunLight.shadow.camera.bottom = -52;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.moonLight = new THREE.DirectionalLight('#9bb8eb', 0.25);
    this.moonLight.position.set(42, 36, -32);
    this.scene.add(this.moonLight);

    this.hemiLight = new THREE.HemisphereLight('#8db4e2', '#172338', 0.85);
    this.scene.add(this.hemiLight);

    // 3. Shared 256x256 Procedural PBR Texture Stacks (4x faster T=0 loadLT, normalStrength <= 0.55!)
    const titaniumPbr = createBrushedMetalPbr({
      size: 256,
      preset: 'brushed-titanium',
      normalStrength: 0.45,
      registry: reg,
    });
    const goldFoilPbr = createBrushedMetalPbr({
      size: 256,
      preset: 'champagne-gold',
      normalStrength: 0.5,
      registry: reg,
    });
    const solarPanelPbr = createCurtainWallMullionPbr({
      size: 256,
      cols: 6,
      rows: 3,
      normalStrength: 0.55,
      includeEmissive: true,
      registry: reg,
    });
    const marineConcretePbr = createArchitecturalConcretePbr({
      size: 256,
      normalStrength: 0.52,
      registry: reg,
    });

    // =========================================================================
    // GROUP A: ORBITAL SYNOPTIC DAYLIGHT HORIZON LIMB (Default Hero Cam #1)
    // =========================================================================
    this.scene.add(this.orbitalGroup);
    this.earthPivot.position.copy(PLANET_CENTER);
    this.earthPivot.rotation.y = EARTH_ROT_Y;
    this.orbitalGroup.add(this.earthPivot);

    // A1. Fast Pre-Baked Planetary Continental Topography (512x256 SW / 1024x512 GPU) + Normal Relief
    const earthTexHeight = runtime.renderTier === 'balanced-swiftshader' ? 256 : 512;
    const earthDataTex = createPlanetaryEarthDataTexture(earthTexHeight, reg);
    this.earthMat = createPlanetaryEarthMaterial(earthDataTex);
    reg.track(this.earthMat);
    const earthGeo = new THREE.SphereGeometry(PLANET_RADIUS, 112, 72);
    reg.track(earthGeo);
    const earthMesh = new THREE.Mesh(earthGeo, this.earthMat);
    earthMesh.receiveShadow = true;
    this.earthPivot.add(earthMesh);

    // A1b. Elevated 3D Drifting Synoptic Cloud Deck Shell (casts subtle shadow onto ocean/continents!)
    this.cloudDeckMat = createPlanetaryCloudDeckMaterial(0.54);
    const cloudDeckGeo = new THREE.SphereGeometry(PLANET_RADIUS * 1.012, 80, 52);
    reg.trackMany([this.cloudDeckMat, cloudDeckGeo]);
    const cloudDeckMesh = new THREE.Mesh(cloudDeckGeo, this.cloudDeckMat);
    this.earthPivot.add(cloudDeckMesh);

    // A2. Dual-Layer Rayleigh Atmospheric Horizon Limb Halo (Crisp Synoptic Sapphire -> Cyan)
    this.innerLimbMat = createPlanetaryRayleighLimbMaterial({
      dayColorHex: '#38bdf8',
      terminatorColorHex: '#fb923c',
      intensity: 0.68,
      power: 3.9,
      side: THREE.FrontSide,
    });
    this.outerLimbMat = createPlanetaryRayleighLimbMaterial({
      dayColorHex: '#0ea5e9',
      terminatorColorHex: '#f59e0b',
      intensity: 1.04,
      power: 3.5,
      side: THREE.BackSide,
    });
    reg.trackMany([this.innerLimbMat, this.outerLimbMat]);

    const innerLimbGeo = new THREE.SphereGeometry(PLANET_RADIUS * 1.008, 72, 48);
    const outerLimbGeo = new THREE.SphereGeometry(PLANET_RADIUS * 1.032, 72, 48);
    reg.trackMany([innerLimbGeo, outerLimbGeo]);
    this.earthPivot.add(new THREE.Mesh(innerLimbGeo, this.innerLimbMat));
    this.earthPivot.add(new THREE.Mesh(outerLimbGeo, this.outerLimbMat));

    // A3. Elevated 3D 250 hPa Rossby Jet-Stream Ribbons + Altitude Parallax Struts
    this.rossbyMat = createVolumetricFieldMaterial({
      mode: 'streamline-ribbon',
      primaryColorHex: '#06b6d4',
      accentColorHex: '#fbbf24',
      opacity: 0.66,
      additive: false,
    });
    this.rossbyPillarMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    reg.trackMany([this.rossbyMat, this.rossbyPillarMat]);
    this.earthPivot.add(this.rossbyGroup);

    // A4. Raised 3D Cyclone Convective Eye-Wall Spiral + Raycast Hit Target
    this.cycloneMat = createCycloneVortexMaterial();
    reg.track(this.cycloneMat);
    const cycCapGeo = buildSphericalCapGeometry(PLANET_RADIUS + 0.22, 0.175, 12, 28);
    reg.track(cycCapGeo);
    this.cycloneCapMesh = new THREE.Mesh(cycCapGeo, this.cycloneMat);
    this.earthPivot.add(this.cycloneCapMesh);

    const cycHitGeo = new THREE.SphereGeometry(4.2, 12, 10);
    const invisibleHitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      colorWrite: false,
    });
    reg.trackMany([cycHitGeo, invisibleHitMat]);
    this.cycloneHitMesh = new THREE.Mesh(cycHitGeo, invisibleHitMat);
    this.cycloneHitMesh.userData.pickHit = { kind: 'cyclone', id: 'CYCLONE-EYE' } as PickHitResult;
    this.earthPivot.add(this.cycloneHitMesh);

    // A5. Crisp Radial North Sea Offshore Wind-Hub Telemetry Ring (replaces harsh starburst spike decal!)
    this.hvdcRibbonMat = createVolumetricFieldMaterial({
      mode: 'streamline-ribbon',
      primaryColorHex: '#2dd4bf',
      accentColorHex: '#99f6e4',
      opacity: 0.76,
      additive: false,
    });
    this.hubRingMat = createNorthSeaHubRingMaterial();
    const hubCapGeo = buildSphericalCapGeometry(PLANET_RADIUS + 0.16, 0.072, 10, 36);
    reg.trackMany([this.hvdcRibbonMat, this.hubRingMat, hubCapGeo]);
    this.northSeaHubBeaconMesh = new THREE.Mesh(hubCapGeo, this.hubRingMat);
    const hubDir = latLonToLocalUnit(NORTH_SEA_LAT, NORTH_SEA_LON, new THREE.Vector3());
    this.tmpVecB.set(0, 0, 1);
    this.northSeaHubBeaconMesh.quaternion.setFromUnitVectors(this.tmpVecB, hubDir);
    this.earthPivot.add(this.northSeaHubBeaconMesh);

    const hubHitGeo = new THREE.SphereGeometry(3.2, 12, 10);
    reg.track(hubHitGeo);
    this.northSeaHubHitMesh = new THREE.Mesh(hubHitGeo, invisibleHitMat);
    this.positionOnEarthSurface(this.northSeaHubHitMesh, NORTH_SEA_LAT, NORTH_SEA_LON, PLANET_RADIUS + 0.5);
    this.northSeaHubHitMesh.userData.pickHit = {
      kind: 'north-sea-hub',
      id: 'DOGGER-BANK-HUB',
    } as PickHitResult;
    this.earthPivot.add(this.northSeaHubHitMesh);

    // A6. Sculpted Gold-MLI EUMETSAT Meteosat-12 (MTG-I1) Spacecraft
    this.buildOrbitalSatellite(titaniumPbr, goldFoilPbr, solarPanelPbr);
    this.satelliteGroup.scale.setScalar(0.68);
    this.satelliteGroup.position.set(8.3, 7.5, 3.8);
    this.satelliteGroup.rotation.set(0.28, -0.58, -0.18);
    this.orbitalGroup.add(this.satelliteGroup);

    // A7. Crisp Jittered Pinpoint Deep-Space Starfield (1,800 spectral stars, 1 draw call)
    this.buildOrbitalStarfield();

    // =========================================================================
    // GROUP B: NORTH SEA 20-TURBINE OFFSHORE WIND PARK (Cam #2 & #4)
    // =========================================================================
    this.offshoreGroup.visible = false;
    this.scene.add(this.offshoreGroup);

    // B1. Horizon-Matched Atmospheric Sky Dome (3-octave clouds, zero horizon seam)
    this.offshoreSkyMat = createAtmosphericSkyMaterial(0.56);
    reg.track(this.offshoreSkyMat);
    const skyGeo = new THREE.SphereGeometry(420, 32, 20);
    reg.track(skyGeo);
    this.offshoreGroup.add(new THREE.Mesh(skyGeo, this.offshoreSkyMat));

    // B2. Churning North Sea WaterFresnelGLSL Ocean Swells + Turbine & HVDC Reflection Lobes
    const waterReflectors: Array<{ x: number; z: number; width: number; heightWeight: number; colorHex: string }> = [
      { x: HVDC_WORLD_POS.x, z: HVDC_WORLD_POS.z, width: 6.8, heightWeight: 1.35, colorHex: '#2dd4bf' },
      { x: -16, z: -12, width: 2.2, heightWeight: 0.95, colorHex: '#e2e8f0' },
      { x: 0, z: -12, width: 2.2, heightWeight: 0.95, colorHex: '#e2e8f0' },
      { x: 16, z: -12, width: 2.2, heightWeight: 0.95, colorHex: '#e2e8f0' },
      { x: -16, z: 0, width: 2.2, heightWeight: 0.95, colorHex: '#e2e8f0' },
      { x: 0, z: 0, width: 2.2, heightWeight: 0.95, colorHex: '#f59e0b' },
      { x: 16, z: 0, width: 2.2, heightWeight: 0.95, colorHex: '#e2e8f0' },
      { x: -16, z: 12, width: 2.2, heightWeight: 0.95, colorHex: '#e2e8f0' },
      { x: 0, z: 12, width: 2.2, heightWeight: 0.95, colorHex: '#e2e8f0' },
      { x: 16, z: 12, width: 2.2, heightWeight: 0.95, colorHex: '#e2e8f0' },
    ];
    this.waterMat = createWaterFresnelMaterial({
      waveScale: 0.16,
      waveSpeed: 1.05,
      shorelineZ: -380,
      shorelineWidth: 2.0,
      reflectors: waterReflectors,
    });
    reg.track(this.waterMat);
    const oceanSegs = runtime.renderTier === 'balanced-swiftshader' ? 28 : 64;
    const oceanGeo = new THREE.PlaneGeometry(760, 760, oceanSegs, oceanSegs);
    oceanGeo.rotateX(-Math.PI / 2);
    reg.track(oceanGeo);
    const oceanMesh = new THREE.Mesh(oceanGeo, this.waterMat);
    oceanMesh.receiveShadow = true;
    this.offshoreGroup.add(oceanMesh);

    // B3. Instanced 20-Turbine Offshore Wind Park (ONLY 5 draw calls for ALL 20 turbines!)
    const monopileGeo = buildMonopileJacketGeometry();
    const towerGeo = buildTaperedTowerGeometry();
    const nacelleGeo = buildSculptedNacelleGeometry();
    const rotorGeo = buildThreeBladeRotorGeometry();
    const beaconGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const hitCylGeo = new THREE.CylinderGeometry(2.6, 2.2, 11.5, 10);
    hitCylGeo.translate(0, 5.75, 0);
    reg.trackMany([monopileGeo, towerGeo, nacelleGeo, rotorGeo, beaconGeo, hitCylGeo]);

    const yellowJacketMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      map: goldFoilPbr.map,
      normalMap: goldFoilPbr.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: goldFoilPbr.roughnessMap,
      roughness: 0.44,
      metalness: 0.24,
    });
    const whiteTowerMat = new THREE.MeshStandardMaterial({
      color: '#eef4fa',
      map: titaniumPbr.map,
      normalMap: titaniumPbr.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: titaniumPbr.roughnessMap,
      roughness: 0.36,
      metalness: 0.26,
    });
    const nacelleMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      map: titaniumPbr.map,
      normalMap: titaniumPbr.normalMap,
      normalScale: new THREE.Vector2(0.15, 0.15),
      roughnessMap: titaniumPbr.roughnessMap,
      roughness: 0.34,
      metalness: 0.34,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.28,
      metalness: 0.12,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#ff4d6d',
      emissive: '#f43f5e',
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.1,
    });
    this.beaconMat = beaconMat;
    reg.trackMany([yellowJacketMat, whiteTowerMat, nacelleMat, bladeMat, beaconMat]);

    this.monopileInst = new THREE.InstancedMesh(monopileGeo, yellowJacketMat, this.maxTurbines);
    this.towerInst = new THREE.InstancedMesh(towerGeo, whiteTowerMat, this.maxTurbines);
    this.nacelleInst = new THREE.InstancedMesh(nacelleGeo, nacelleMat, this.maxTurbines);
    this.rotorInst = new THREE.InstancedMesh(rotorGeo, bladeMat, this.maxTurbines);
    this.beaconInst = new THREE.InstancedMesh(beaconGeo, beaconMat, this.maxTurbines);
    this.turbineHitMesh = new THREE.InstancedMesh(hitCylGeo, invisibleHitMat, this.maxTurbines);

    this.monopileInst.castShadow = true;
    this.monopileInst.receiveShadow = true;
    this.towerInst.castShadow = true;
    this.towerInst.receiveShadow = true;
    this.nacelleInst.castShadow = true;
    this.rotorInst.castShadow = true;
    this.turbineHitMesh.userData.isTurbineHit = true;

    this.offshoreGroup.add(
      this.monopileInst,
      this.towerInst,
      this.nacelleInst,
      this.rotorInst,
      this.beaconInst,
      this.turbineHitMesh,
    );

    // Crisp floating cyan-gold water-surface selection halo for picked turbine
    const selRingGeo = new THREE.RingGeometry(1.55, 2.05, 36);
    selRingGeo.rotateX(-Math.PI / 2);
    const selRingMat = new THREE.MeshBasicMaterial({
      color: '#2dd4bf',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    reg.trackMany([selRingGeo, selRingMat]);
    this.selectedRingMesh = new THREE.Mesh(selRingGeo, selRingMat);
    this.selectedRingMesh.position.y = 0.25;
    this.selectedRingMesh.visible = false;
    this.offshoreGroup.add(this.selectedRingMesh);

    // B4. Volumetric Deflected Jensen-Jimenez Wake Plumes + A/B Unsteered Ghost Wakes (1 draw call each!)
    this.wakePlumeMat = createJensenWakePlumeMaterial({
      cleanColorHex: '#2dd4bf',
      deficitColorHex: '#38bdf8',
      opacity: 0.42,
      isGhost: false,
    });
    this.wakeGhostMat = createJensenWakePlumeMaterial({
      cleanColorHex: '#fb7185',
      deficitColorHex: '#f43f5e',
      opacity: 0.34,
      isGhost: true,
    });
    reg.trackMany([this.wakePlumeMat, this.wakeGhostMat]);

    const placeholderGeo = new THREE.BufferGeometry();
    this.wakePlumeMesh = new THREE.Mesh(placeholderGeo, this.wakePlumeMat);
    this.wakeGhostMesh = new THREE.Mesh(placeholderGeo, this.wakeGhostMat);
    this.wakeGhostMesh.visible = false;
    this.offshoreGroup.add(this.wakePlumeMesh, this.wakeGhostMesh);

    // B5. Sculpted Offshore HVDC Converter & LFP BESS Substation Platform + Crew Transfer Vessel
    this.bessSocMat = new THREE.MeshStandardMaterial({
      color: '#14b8a6',
      emissive: '#2dd4bf',
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.4,
    });
    reg.track(this.bessSocMat);
    const { hvdcGroup, hitMesh, socBarMesh } = this.buildHvdcSubstation(
      yellowJacketMat,
      titaniumPbr,
      marineConcretePbr,
      invisibleHitMat,
    );
    this.hvdcGroup = hvdcGroup;
    this.hvdcHitMesh = hitMesh;
    this.bessSocBarMesh = socBarMesh;

    // B6. Wave 18 Living World Actors (Airbus H145 Chopper, Sculpted Offshore Engineer, SCADA Console,
    // Glowing 'H' Helipad, HVDC Power Pulses, Gale Wind Streaks & Emerald Net-Zero Halo!)
    const prefersReduced =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.reducedMotionQuery = prefersReduced;
    if (prefersReduced && typeof prefersReduced.addEventListener === 'function') {
      prefersReduced.addEventListener('change', this.handleReducedMotionChange);
    }
    this.activityDirector = new ClimateActivityDirector({
      initialPhase: 'approach',
      autoCycle: true,
      reducedMotion: Boolean(prefersReduced?.matches),
    });
    this.tourDirector = new ClimateTourDirector(Boolean(prefersReduced?.matches));
    this.livingActors = new LivingClimateActorsRig({
      hvdcGroup: this.hvdcGroup,
      offshoreGroup: this.offshoreGroup,
      hvdcWorldPos: HVDC_WORLD_POS,
      registry: reg,
    });
    this.livingActors.update(0, this.activityDirector.getSnapshot());

    this.buildCrewTransferVessel(nacelleMat, yellowJacketMat);
    this.offshoreGroup.add(this.ctvVesselGroup);

    // Apply initial camera position (syncState immediately aligns to active camera preset!)
    this.applyCameraTargetImmediate('offshore', false);
    this.camera.position.copy(this.camTargetPos);
    this.camCurrentLook.copy(this.camTargetLook);
    this.camera.lookAt(this.camCurrentLook);
  }

  public setAutoPhaseChangeListener(cb?: (phase: ClimateActivityPhase) => void): void {
    this.onAutoPhaseChange = cb;
  }

  public setTourChangeListener(cb?: (ev: TourSyncEvent) => void): void {
    this.onTourChange = cb;
  }

  public getFoleyTelemetry(): Readonly<ClimateFoleyTelemetry> {
    return this.foleyTelemetry;
  }

  private positionOnEarthSurface(
    obj: THREE.Object3D,
    latDeg: number,
    lonDeg: number,
    radius: number,
  ): void {
    const dir = latLonToLocalUnit(latDeg, lonDeg, this.tmpVecA);
    obj.position.copy(dir).multiplyScalar(radius);
    this.tmpVecB.set(0, 1, 0);
    obj.quaternion.setFromUnitVectors(this.tmpVecB, dir);
  }

  private buildOrbitalSatellite(
    titaniumPbr: ReturnType<typeof createBrushedMetalPbr>,
    goldFoilPbr: ReturnType<typeof createBrushedMetalPbr>,
    solarPanelPbr: ReturnType<typeof createCurtainWallMullionPbr>,
  ): void {
    const reg = this.runtime.registry;
    // Quilted Gold-MLI Kapton thermal blanket (authentic metallic gold sheen, ZERO flat orange cylinder!)
    const goldMliMat = new THREE.MeshStandardMaterial({
      color: '#f5d27a',
      map: goldFoilPbr.map,
      normalMap: goldFoilPbr.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: goldFoilPbr.roughnessMap,
      metalnessMap: goldFoilPbr.metalnessMap,
      emissive: '#6b4c12',
      emissiveIntensity: 0.20,
      roughness: 0.26,
      metalness: 0.92,
    });
    const darkTitaniumMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      map: titaniumPbr.map,
      normalMap: titaniumPbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: titaniumPbr.roughnessMap,
      metalnessMap: titaniumPbr.metalnessMap,
      emissive: '#0f172a',
      emissiveIntensity: 0.22,
      roughness: 0.30,
      metalness: 0.86,
    });
    const silverRadiatorMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      map: titaniumPbr.map,
      normalMap: titaniumPbr.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughness: 0.18,
      metalness: 0.90,
      emissive: '#475569',
      emissiveIntensity: 0.18,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: '#17386e',
      map: solarPanelPbr.map,
      normalMap: solarPanelPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: solarPanelPbr.roughnessMap,
      metalnessMap: solarPanelPbr.metalnessMap,
      emissiveMap: solarPanelPbr.emissiveMap,
      emissive: '#0ea5e9',
      emissiveIntensity: 0.34,
      roughness: 0.20,
      metalness: 0.68,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      emissive: '#38bdf8',
      emissiveIntensity: 1.35,
      roughness: 0.08,
      metalness: 0.85,
    });
    reg.trackMany([goldMliMat, darkTitaniumMat, silverRadiatorMat, wingMat, lensMat]);

    // 1. Sculpted chamfered octagonal Meteosat-12 spacecraft bus + titanium structural ribs
    const busGeo = new THREE.CylinderGeometry(0.58, 0.64, 1.38, 8);
    const busMesh = new THREE.Mesh(busGeo, goldMliMat);
    busMesh.castShadow = true;
    busMesh.receiveShadow = true;
    this.satelliteGroup.add(busMesh);

    const collarGeo = new THREE.CylinderGeometry(0.66, 0.66, 0.085, 8);
    for (const cy of [-0.66, 0.0, 0.66]) {
      const collar = new THREE.Mesh(collarGeo, darkTitaniumMat);
      collar.position.y = cy;
      this.satelliteGroup.add(collar);
    }

    // 2. Optical thermal radiator louvers on side facets
    const louverGeo = new THREE.BoxGeometry(0.46, 0.78, 0.06);
    const louverA = new THREE.Mesh(louverGeo, silverRadiatorMat);
    louverA.position.set(0, 0.04, 0.61);
    const louverB = new THREE.Mesh(louverGeo, silverRadiatorMat);
    louverB.position.set(0, 0.04, -0.61);
    this.satelliteGroup.add(louverA, louverB);

    // 3. Nadir Flexible Combined Imager (FCI) optical baffle + sapphire aperture + sunshield hood
    const baffleGeo = new THREE.CylinderGeometry(0.25, 0.31, 0.62, 16);
    const baffleMesh = new THREE.Mesh(baffleGeo, darkTitaniumMat);
    baffleMesh.position.set(0, -0.92, -0.10);
    const apertureGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.05, 16);
    const apertureMesh = new THREE.Mesh(apertureGeo, lensMat);
    apertureMesh.position.set(0, -1.23, -0.10);
    this.satelliteGroup.add(baffleMesh, apertureMesh);

    // 4-barrel Lightning Imager (LI) optical sensor cluster
    const liBarrelGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.28, 10);
    const liOffsets: ReadonlyArray<readonly [number, number]> = [
      [-0.22, 0.24],
      [0.22, 0.24],
      [-0.22, 0.42],
      [0.22, 0.42],
    ];
    for (const [lx, lz] of liOffsets) {
      const li = new THREE.Mesh(liBarrelGeo, silverRadiatorMat);
      li.position.set(lx, -0.80, lz);
      this.satelliteGroup.add(li);
    }

    // 4. Gimbaled Ka-band parabolic dish + sub-reflector feedhorn tripod + S-band helix mast
    const dishPts = [
      new THREE.Vector2(0.02, 0),
      new THREE.Vector2(0.26, 0.05),
      new THREE.Vector2(0.48, 0.17),
      new THREE.Vector2(0.60, 0.32),
    ];
    const dishGeo = new THREE.LatheGeometry(dishPts, 20);
    const dishGroup = new THREE.Group();
    dishGroup.position.set(0.36, 0.84, 0.22);
    dishGroup.rotation.set(-0.42, 0.25, -0.18);
    const dishMesh = new THREE.Mesh(dishGeo, silverRadiatorMat);
    const feedHornGeo = new THREE.CylinderGeometry(0.035, 0.06, 0.38, 8);
    const feedHorn = new THREE.Mesh(feedHornGeo, goldMliMat);
    feedHorn.position.set(0, 0.22, 0);
    dishGroup.add(dishMesh, feedHorn);
    this.satelliteGroup.add(dishGroup);

    const mastGeo = new THREE.CylinderGeometry(0.028, 0.038, 0.65, 8);
    const mastMesh = new THREE.Mesh(mastGeo, darkTitaniumMat);
    mastMesh.position.set(-0.28, 1.02, -0.16);
    this.satelliteGroup.add(mastMesh);

    // 5. Twin 3-panel articulated GaAs solar array wings + deployment yoke trusses + gold busbars
    const boomGeo = new THREE.CylinderGeometry(0.042, 0.042, 5.8, 8);
    boomGeo.rotateZ(Math.PI / 2);
    const boomMesh = new THREE.Mesh(boomGeo, darkTitaniumMat);
    this.satelliteGroup.add(boomMesh);

    const panelGeo = new THREE.BoxGeometry(0.70, 0.045, 0.88);
    const frameStripGeo = new THREE.BoxGeometry(0.72, 0.055, 0.045);
    for (const side of [-1, 1] as const) {
      const wingGroup = new THREE.Group();
      wingGroup.position.set(side * 0.92, 0, 0);
      wingGroup.rotation.x = 0.34;
      for (let p = 0; p < 3; p++) {
        const px = side * (0.42 + p * 0.76);
        const panel = new THREE.Mesh(panelGeo, wingMat);
        panel.position.set(px, 0, 0);
        panel.castShadow = true;
        panel.receiveShadow = true;
        const barF = new THREE.Mesh(frameStripGeo, goldMliMat);
        barF.position.set(px, 0, 0.44);
        const barB = new THREE.Mesh(frameStripGeo, goldMliMat);
        barB.position.set(px, 0, -0.44);
        wingGroup.add(panel, barF, barB);
      }
      this.satelliteGroup.add(wingGroup);
    }

    reg.trackMany([
      busGeo,
      collarGeo,
      louverGeo,
      baffleGeo,
      apertureGeo,
      liBarrelGeo,
      dishGeo,
      feedHornGeo,
      mastGeo,
      boomGeo,
      panelGeo,
      frameStripGeo,
    ]);
  }

  private buildOrbitalStarfield(): void {
    const reg = this.runtime.registry;
    const count = 1800;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    let seed = 133791;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967295;
    };

    for (let i = 0; i < count; i++) {
      const u = rand();
      const v = rand();
      const theta = u * Math.PI * 2.0;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 135.0 + rand() * 85.0;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const temp = rand();
      const bright = 0.45 + Math.pow(rand(), 2.2) * 0.55;
      if (temp < 0.35) {
        colors[i * 3] = 0.72 * bright;
        colors[i * 3 + 1] = 0.86 * bright;
        colors[i * 3 + 2] = 1.0 * bright;
      } else if (temp < 0.75) {
        colors[i * 3] = 0.94 * bright;
        colors[i * 3 + 1] = 0.96 * bright;
        colors[i * 3 + 2] = 1.0 * bright;
      } else {
        colors[i * 3] = 1.0 * bright;
        colors[i * 3 + 1] = 0.86 * bright;
        colors[i * 3 + 2] = 0.68 * bright;
      }
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.72,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      sizeAttenuation: true,
      depthWrite: false,
    });
    reg.trackMany([starGeo, starMat]);
    this.orbitalGroup.add(new THREE.Points(starGeo, starMat));
  }

  private buildHvdcSubstation(
    yellowJacketMat: THREE.MeshStandardMaterial,
    titaniumPbr: ReturnType<typeof createBrushedMetalPbr>,
    concretePbr: ReturnType<typeof createArchitecturalConcretePbr>,
    invisibleHitMat: THREE.MeshBasicMaterial,
  ): { hvdcGroup: THREE.Group; hitMesh: THREE.Mesh; socBarMesh: THREE.Mesh } {
    const reg = this.runtime.registry;
    const hvdcGroup = new THREE.Group();
    hvdcGroup.position.copy(HVDC_WORLD_POS);
    this.offshoreGroup.add(hvdcGroup);

    const hullMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      map: concretePbr.map,
      normalMap: concretePbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: concretePbr.roughnessMap,
      roughness: 0.56,
      metalness: 0.48,
    });
    const topsideMat = new THREE.MeshStandardMaterial({
      color: '#dbe6f2',
      map: titaniumPbr.map,
      normalMap: titaniumPbr.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: titaniumPbr.roughnessMap,
      roughness: 0.36,
      metalness: 0.62,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.4,
      metalness: 0.7,
    });
    reg.trackMany([hullMat, topsideMat, darkTrimMat]);

    // 4 battered yellow offshore steel jacket legs + diagonal splash-zone cross-braces
    const legGeo = new THREE.CylinderGeometry(0.46, 0.58, 4.8, 12);
    const legOffsets: ReadonlyArray<readonly [number, number]> = [
      [-3.6, -2.8],
      [3.8, -2.8],
      [-3.6, 2.8],
      [3.8, 2.8],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, yellowJacketMat);
      leg.position.set(lx, 1.3, lz);
      leg.castShadow = true;
      hvdcGroup.add(leg);
    }

    // Steel structural sub-deck + HVDC Converter Valve Hall + LFP BESS Container Module
    const deckGeo = new THREE.BoxGeometry(9.6, 0.72, 7.6);
    const deck = new THREE.Mesh(deckGeo, hullMat);
    deck.position.set(0.15, 3.6, 0.1);
    deck.castShadow = true;
    deck.receiveShadow = true;

    const hallGeo = new THREE.BoxGeometry(5.4, 2.5, 4.0);
    const hall = new THREE.Mesh(hallGeo, topsideMat);
    hall.position.set(-1.6, 5.15, -0.75);
    hall.castShadow = true;
    hall.receiveShadow = true;

    // Industrial cooling louvers & luminous HVDC accent stripe along valve hall walls
    const hallLouverGeo = new THREE.BoxGeometry(5.48, 0.24, 4.08);
    const hallLouverTop = new THREE.Mesh(hallLouverGeo, darkTrimMat);
    hallLouverTop.position.set(-1.6, 5.85, -0.75);
    const hallLouverMid = new THREE.Mesh(hallLouverGeo, darkTrimMat);
    hallLouverMid.position.set(-1.6, 5.25, -0.75);
    const hallAccentGeo = new THREE.BoxGeometry(5.52, 0.14, 4.12);
    const hallAccent = new THREE.Mesh(hallAccentGeo, this.bessSocMat);
    hallAccent.position.set(-1.6, 4.35, -0.75);

    // Converter hall roof HVAC louver unit & SCADA telemetry dish mast
    const louverUnitGeo = new THREE.BoxGeometry(1.8, 0.52, 1.4);
    const louverUnit = new THREE.Mesh(louverUnitGeo, darkTrimMat);
    louverUnit.position.set(-2.4, 6.66, -1.25);

    const commsMastGeo = new THREE.CylinderGeometry(0.06, 0.09, 2.4, 8);
    const commsMast = new THREE.Mesh(commsMastGeo, yellowJacketMat);
    commsMast.position.set(-3.8, 7.55, -2.1);

    // Live animated LFP BESS State-of-Charge vertical energy column
    const socFrameGeo = new THREE.BoxGeometry(1.05, 2.45, 1.05);
    const socFrame = new THREE.Mesh(socFrameGeo, hullMat);
    socFrame.position.set(2.9, 5.15, -1.65);
    const socBarGeo = new THREE.BoxGeometry(0.78, 2.15, 0.78);
    socBarGeo.translate(0, 1.075, 0);
    const socBarMesh = new THREE.Mesh(socBarGeo, this.bessSocMat);
    socBarMesh.position.set(2.9, 4.05, -1.65);

    // Export HVDC power cable curving out from platform into the North Sea floor
    const exportCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-4.5, 3.5, 0.2),
      new THREE.Vector3(-12.5, 1.9, 4.5),
      new THREE.Vector3(-23.0, 0.28, 10.5),
    );
    const exportGeo = new THREE.TubeGeometry(exportCurve, 24, 0.22, 8, false);
    const exportMesh = new THREE.Mesh(exportGeo, this.hvdcRibbonMat);

    // Clickable invisible hit volume
    const hitGeo = new THREE.BoxGeometry(10.8, 7.8, 8.6);
    const hitMesh = new THREE.Mesh(hitGeo, invisibleHitMat);
    hitMesh.position.set(0.2, 4.3, 0.2);
    hitMesh.userData.pickHit = { kind: 'hvdc-substation', id: 'HVDC-BESS-HUB-01' } as PickHitResult;

    reg.trackMany([
      legGeo,
      deckGeo,
      hallGeo,
      hallLouverGeo,
      hallAccentGeo,
      louverUnitGeo,
      commsMastGeo,
      socFrameGeo,
      socBarGeo,
      exportGeo,
      hitGeo,
    ]);
    hvdcGroup.add(
      deck,
      hall,
      hallLouverTop,
      hallLouverMid,
      hallAccent,
      louverUnit,
      commsMast,
      socFrame,
      socBarMesh,
      exportMesh,
      hitMesh,
    );
    return { hvdcGroup, hitMesh, socBarMesh };
  }

  private buildCrewTransferVessel(
    cabinMat: THREE.MeshStandardMaterial,
    accentMat: THREE.MeshStandardMaterial,
  ): void {
    const reg = this.runtime.registry;
    const hullMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.42,
      metalness: 0.48,
    });
    reg.track(hullMat);

    // Pointed-bow catamaran hulls + wheelhouse cabin
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-1.45, -0.35);
    hullShape.lineTo(1.1, -0.35);
    hullShape.lineTo(1.75, 0.0);
    hullShape.lineTo(1.1, 0.35);
    hullShape.lineTo(-1.45, 0.35);
    hullShape.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.48,
      bevelEnabled: true,
      bevelSize: 0.05,
      bevelThickness: 0.05,
      bevelSegments: 2,
    });
    hullGeo.rotateX(Math.PI / 2);
    normalizePlanarUVs(hullGeo, 0.4);
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.position.y = 0.52;

    const deckBandGeo = new THREE.BoxGeometry(2.3, 0.14, 0.72);
    const deckBand = new THREE.Mesh(deckBandGeo, accentMat);
    deckBand.position.set(-0.1, 0.58, 0);

    const cabinGeo = new THREE.BoxGeometry(1.15, 0.54, 0.58);
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(-0.25, 0.88, 0);

    reg.trackMany([hullGeo, deckBandGeo, cabinGeo]);
    this.ctvVesselGroup.add(hull, deckBand, cabin);
    this.ctvVesselGroup.scale.setScalar(1.35);
  }

  private rebuildRossbyRibbons(params: AtmosphereParams, result: AtmosphereResult): void {
    while (this.rossbyGroup.children.length > 0) {
      const child = this.rossbyGroup.children[0] as THREE.Mesh;
      child.geometry.dispose();
      this.rossbyGroup.remove(child);
    }

    const m = params.rossbyWavenumber;
    const baseLat = Math.max(-62, Math.min(62, params.latitudeDeg));
    const ampDeg = 9.5 * Math.pow(5.0 / m, 0.58) * (1.0 + 0.002 * result.cyclonePressureDeficitHpa);

    // Elevated 3D 250 hPa Rossby jet-stream tubes floating cleanly above the 1.012R cloud deck!
    const streams = [
      { latOff: -4.2, altOff: 0.64, radius: 0.11 },
      { latOff: 0.0, altOff: 0.92, radius: 0.16 },
      { latOff: 4.5, altOff: 1.18, radius: 0.10 },
    ];

    for (let s = 0; s < streams.length; s++) {
      const st = streams[s];
      const pts: THREE.Vector3[] = [];
      const steps = 96;
      for (let i = 0; i <= steps; i++) {
        const lon = -180.0 + (i / steps) * 360.0;
        const phaseRad = ((lon * m + s * 18.0) * Math.PI) / 180.0;
        const wave = Math.sin(phaseRad);
        const ridgeLift = 0.22 * Math.cos(phaseRad);
        const lat = Math.max(-75, Math.min(75, baseLat + st.latOff + ampDeg * wave));
        const p = latLonToLocalUnit(lat, lon, new THREE.Vector3()).multiplyScalar(
          PLANET_RADIUS + st.altOff + ridgeLift,
        );
        pts.push(p);

        // Geodesic altitude reference pins along core jet stream for crisp 3D height parallax
        if (s === 1 && i < steps && i % 8 === 0) {
          const surfacePt = p.clone().normalize().multiplyScalar(PLANET_RADIUS + 0.36);
          const strutCurve = new THREE.LineCurve3(surfacePt, p);
          const strutGeo = new THREE.TubeGeometry(strutCurve, 1, 0.022, 5, false);
          this.rossbyGroup.add(new THREE.Mesh(strutGeo, this.rossbyPillarMat));
        }
      }
      const curve = new THREE.CatmullRomCurve3(pts, true);
      const geo = new THREE.TubeGeometry(curve, 112, st.radius, 7, true);
      const mesh = new THREE.Mesh(geo, this.rossbyMat);
      this.rossbyGroup.add(mesh);
    }
  }

  private rebuildOffshoreArray(wakeParams: WakeArrayParams, wakeResult: WakeArrayResult): void {
    const worldScale = 0.0145;
    const xCenterOffset =
      (wakeParams.rows - 1) * wakeParams.streamwiseSpacingD * wakeParams.rotorDiameterM * 0.5;
    const yCenterOffset =
      (wakeParams.cols - 1) * wakeParams.crosswindSpacingD * wakeParams.rotorDiameterM * 0.5;
    const windRad = (wakeParams.windDirectionDeg * Math.PI) / 180.0;

    this.activeTurbineCount = Math.min(this.maxTurbines, wakeResult.turbines.length);
    this.monopileInst.count = this.activeTurbineCount;
    this.towerInst.count = this.activeTurbineCount;
    this.nacelleInst.count = this.activeTurbineCount;
    this.rotorInst.count = this.activeTurbineCount;
    this.beaconInst.count = this.activeTurbineCount;
    this.turbineHitMesh.count = this.activeTurbineCount;
    this.turbineIds.length = this.activeTurbineCount;

    for (let i = 0; i < this.activeTurbineCount; i++) {
      const t = wakeResult.turbines[i];
      const wx = (t.xM - xCenterOffset) * worldScale;
      const wz = (t.yM - yCenterOffset) * worldScale;
      const totalYawRad = -windRad + (t.yawDeg * Math.PI) / 180.0;

      this.turbineIds[i] = t.turbineId;
      this.turbineWorldX[i] = wx;
      this.turbineWorldZ[i] = wz;
      this.turbineYawRad[i] = totalYawRad;
      this.turbinePowerMw[i] = t.powerMw;
      this.turbineDeficitPct[i] = t.wakeDeficitPct;
      // Cut-in / cut-out physically stops rotor spin
      this.turbineSpinSpeed[i] = t.powerMw > 0.01 ? 0.55 + t.inflowMs * 0.17 : 0.04;
      if (this.turbineRotorSpin[i] === 0) {
        this.turbineRotorSpin[i] = (i * 1.17) % (Math.PI * 2);
      }

      // Monopile, Tower & Hitbox matrices (static yaw)
      this.dummyObj.position.set(wx, 0, wz);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      this.monopileInst.setMatrixAt(i, this.dummyObj.matrix);
      this.towerInst.setMatrixAt(i, this.dummyObj.matrix);
      this.turbineHitMesh.setMatrixAt(i, this.dummyObj.matrix);

      // Nacelle physically yaw-steered to t.yawDeg!
      this.dummyObj.position.set(wx, 7.45, wz);
      this.dummyObj.rotation.set(0, totalYawRad, 0);
      this.dummyObj.updateMatrix();
      this.nacelleInst.setMatrixAt(i, this.dummyObj.matrix);

      // Aviation warning light at rear of nacelle roof
      const bx = wx - Math.cos(totalYawRad) * 0.72;
      const bz = wz + Math.sin(totalYawRad) * 0.72;
      this.dummyObj.position.set(bx, 8.08, bz);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.updateMatrix();
      this.beaconInst.setMatrixAt(i, this.dummyObj.matrix);

      // Color tint slightly differentiates high-output upwind vs wake-impacted rotors subtly on beacons
      const powerRatio = Math.min(1, t.powerMw / Math.max(1, wakeParams.ratedPowerMw));
      this.tmpColor.setRGB(1.0 - powerRatio * 0.55, 0.35 + powerRatio * 0.55, 0.48 + powerRatio * 0.32);
      this.beaconInst.setColorAt(i, this.tmpColor);
    }

    this.monopileInst.instanceMatrix.needsUpdate = true;
    this.towerInst.instanceMatrix.needsUpdate = true;
    this.nacelleInst.instanceMatrix.needsUpdate = true;
    this.beaconInst.instanceMatrix.needsUpdate = true;
    if (this.beaconInst.instanceColor) this.beaconInst.instanceColor.needsUpdate = true;
    this.turbineHitMesh.instanceMatrix.needsUpdate = true;

    // Rebuild batched Jensen-Jimenez volumetric wake plumes (1 draw call!) + optional unsteered ghost wakes
    this.wakePlumeMesh.geometry.dispose();
    this.wakePlumeMesh.geometry = buildBatchedWakePlumesGeometry(wakeParams, wakeResult, false);
    this.wakeGhostMesh.geometry.dispose();
    this.wakeGhostMesh.geometry = buildBatchedWakePlumesGeometry(wakeParams, wakeResult, true);

    // Sync glowing HVDC collector cables from nearest turbines straight into the substation
    this.livingActors.syncTurbineCollectorLinks(
      this.turbineWorldX,
      this.turbineWorldZ,
      this.activeTurbineCount,
    );

    this.updateRotorMatrices(0, 1.0, 0.0);
    this.runtime.invalidateShadows();
  }

  private updateRotorMatrices(dt: number, spinMultiplier = 1.0, featherNorm = 0.0): void {
    const featherYawDelta = featherNorm * 0.42;
    for (let i = 0; i < this.activeTurbineCount; i++) {
      this.turbineRotorSpin[i] =
        (this.turbineRotorSpin[i] + this.turbineSpinSpeed[i] * spinMultiplier * dt) % (Math.PI * 2.0);
      const yaw = this.turbineYawRad[i] + featherYawDelta;
      // Hub offset forward of tower axis (+1.12 in local nacelle +X -> upwind face)
      const hx = this.turbineWorldX[i] - Math.cos(yaw) * 1.12;
      const hz = this.turbineWorldZ[i] + Math.sin(yaw) * 1.12;

      this.tmpEuler.set(this.turbineRotorSpin[i], yaw + Math.PI, 0, 'YXZ');
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.dummyObj.position.set(hx, 7.48, hz);
      this.dummyObj.quaternion.copy(this.tmpQuat);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      this.rotorInst.setMatrixAt(i, this.dummyObj.matrix);
    }
    this.rotorInst.instanceMatrix.needsUpdate = true;
  }

  private applyCameraTargetImmediate(preset: CameraPreset, drawerOpen: boolean): void {
    // Shift framing subtly left when 340px right analytical drawer is open so hero remains optically balanced!
    const drawerShift = drawerOpen ? 2.4 : 0.0;
    if (preset === 'horizon') {
      // Dramatic ISS Low-Oblique Golden-Terminator Horizon Limb (planet sweeps lower-left 70%, starry deep space upper-right!)
      this.camTargetPos.set(12.2 + drawerShift * 0.45, 11.2, 23.0);
      this.camTargetLook.set(-2.8 + drawerShift * 0.35, -3.5, -6.5);
    } else if (preset === 'cyclone') {
      // Close-up macro on swirling Category-3+ Cyclone Eye-Wall spiral along the horizon
      const worldEye = this.getCycloneWorldPosition(this.tmpVecC);
      const normal = this.tmpVecB.copy(worldEye).sub(PLANET_CENTER).normalize();
      this.camTargetPos.copy(worldEye).addScaledVector(normal, 11.4);
      this.camTargetPos.x += 2.2 + drawerShift * 0.25;
      this.camTargetPos.y += 2.0;
      this.camTargetLook.copy(worldEye).addScaledVector(normal, -1.2);
    } else if (preset === 'offshore') {
      // Sweeping Living World North Sea Panorama: HVDC Substation + Helipad + Sculpted Engineer + Approaching H145 + 20-Turbine Wind Park!
      this.camTargetPos.set(-34.5, 10.6, 56.5);
      this.camTargetLook.set(-18.5 + drawerShift * 0.85, 5.4, 37.8);
    } else {
      // Close-up Hero Framing on HVDC Substation Helipad Touchdown, Sculpted Engineer & Illuminated SCADA Console with Turbines Behind!
      this.camTargetPos.set(-29.8, 9.6, 50.2);
      this.camTargetLook.set(-19.8 + drawerShift * 0.65, 6.2, 38.6);
    }
  }

  private getCycloneWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    const lat = this.currentState
      ? Math.max(-42, Math.min(48, this.currentState.atmosphereParams.latitudeDeg * 0.94))
      : 42.3;
    const forecastShiftLon = this.currentState ? (this.currentState.forecastDay - 1) * 1.4 : 0;
    const lon = -22.5 + forecastShiftLon;
    latLonToLocalUnit(lat, lon, out).multiplyScalar(PLANET_RADIUS + 0.24);
    out.applyAxisAngle(this.tmpVecA.set(0, 1, 0), EARTH_ROT_Y);
    out.add(PLANET_CENTER);
    return out;
  }

  public syncState(state: HeliosSceneSyncState): void {
    this.currentState = state;
    const targetScale: 'orbital' | 'offshore' =
      state.cameraPreset === 'offshore' || state.cameraPreset === 'gridflow' ? 'offshore' : 'orbital';

    const scaleChanged = targetScale !== this.lastScaleMode;
    const presetChanged = state.cameraPreset !== this.lastCameraPreset;

    if (scaleChanged) {
      this.lastScaleMode = targetScale;
      this.orbitalGroup.visible = targetScale === 'orbital';
      this.offshoreGroup.visible = targetScale === 'offshore';
      this.scene.fog = targetScale === 'offshore' ? this.offshoreFog : null;
      this.scene.background = targetScale === 'orbital' ? this.spaceBgColor : null;
      this.orbitYawOffset = 0;
      this.orbitPitchOffset = 0;
      this.orbitZoomFactor = 1.0;
    }

    if (presetChanged) {
      this.lastCameraPreset = state.cameraPreset;
      this.orbitYawOffset = 0;
      this.orbitPitchOffset = 0;
      this.orbitZoomFactor = 1.0;
    }

    // 1. Sync Diurnal PMREM + Lighting across both Orbital Terminator & North Sea Park
    const baseHour = LIGHTING_HOURS[state.lightingPreset];
    const effectiveHour =
      state.cameraPreset === 'gridflow'
        ? Math.max(4.5, Math.min(23.5, state.dispatchHour + 0.25))
        : baseHour;
    const lightKey = `${state.lightingPreset}|${effectiveHour.toFixed(2)}|${targetScale}`;
    const atmo = this.diurnalPmrem.applyToScene(this.scene, this.runtime.renderer, effectiveHour, 'vernal', {
      sunLight: this.sunLight,
      moonLight: this.moonLight,
      hemiLight: this.hemiLight,
      fog: targetScale === 'offshore' ? this.offshoreFog : undefined,
      sunDistance: 120,
    });
    if (lightKey !== this.lastLightingKey) {
      this.lastLightingKey = lightKey;
      this.runtime.invalidateShadows();
    }

    // Orbital synoptic daylight vs golden terminator vs night sun direction
    const sunDir = this.earthMat.uniforms.uSunDirection.value as THREE.Vector3;
    if (state.lightingPreset === 'noon') {
      // Crisp Synoptic Daylight / North Sea Clarity (Rule 6 arrival default!)
      sunDir.set(0.32, 0.56, 0.76).normalize();
      this.earthMat.uniforms.uCityLightsStrength.value = 0.50;
    } else if (state.lightingPreset === 'night') {
      sunDir.set(-0.78, 0.14, -0.61).normalize();
      this.earthMat.uniforms.uCityLightsStrength.value = 1.75;
    } else {
      const hrShift = ((state.dispatchHour - 17) / 24.0) * 0.55;
      sunDir.set(-0.46 + hrShift, 0.34, 0.82).normalize();
      this.earthMat.uniforms.uCityLightsStrength.value = 1.25;
    }
    (this.cloudDeckMat.uniforms.uSunDirection.value as THREE.Vector3).copy(sunDir);
    (this.innerLimbMat.uniforms.uSunDirection.value as THREE.Vector3).copy(sunDir);
    (this.outerLimbMat.uniforms.uSunDirection.value as THREE.Vector3).copy(sunDir);
    this.hubRingMat.uniforms.uSelected.value = state.selectedOrbitalTarget === 'north-sea-hub' ? 1.0 : 0.0;

    // Sync Cyclone position, intensity, hemisphere spin & RMW on Earth surface
    const cycLat = Math.max(-42, Math.min(48, state.atmosphereParams.latitudeDeg * 0.94));
    const cycLon = -22.5 + (state.forecastDay - 1) * 1.4;
    const cycLocalDir = latLonToLocalUnit(cycLat, cycLon, this.tmpVecA);
    (this.earthMat.uniforms.uCycloneDir.value as THREE.Vector3).copy(cycLocalDir);
    const cycIntensity = Math.min(1.0, Math.max(0.18, state.atmosphereResult.cyclonePressureDeficitHpa / 95.0));
    this.earthMat.uniforms.uCycloneIntensity.value = cycIntensity;
    this.earthMat.uniforms.uCycloneRadius.value = 0.155 + (state.atmosphereResult.cycloneRmwKm / 58.0) * 0.055;
    const hemiSign = state.atmosphereParams.latitudeDeg >= 0 ? 1.0 : -1.0;
    this.earthMat.uniforms.uHemisphereSign.value = hemiSign;

    // Orient raised CycloneVortexGLSL spherical cap & hit sphere cleanly onto planet surface
    this.tmpVecB.set(0, 0, 1);
    this.cycloneCapMesh.quaternion.setFromUnitVectors(this.tmpVecB, cycLocalDir);
    this.cycloneHitMesh.position.copy(cycLocalDir).multiplyScalar(PLANET_RADIUS + 0.5);
    this.cycloneMat.uniforms.uIntensity.value = cycIntensity;
    this.cycloneMat.uniforms.uHemisphereSign.value = hemiSign;
    this.cycloneMat.uniforms.uSelected.value = state.selectedOrbitalTarget === 'cyclone' ? 1.0 : 0.0;

    // 2. Dirty-checked Rossby Jetstream ribbon rebuild
    const rossbySig = `${state.atmosphereParams.rossbyWavenumber}|${state.atmosphereParams.latitudeDeg.toFixed(1)}|${state.atmosphereResult.cyclonePressureDeficitHpa.toFixed(1)}|${state.atmosphereResult.synopticRegime}`;
    if (rossbySig !== this.lastRossbySig) {
      this.lastRossbySig = rossbySig;
      this.rebuildRossbyRibbons(state.atmosphereParams, state.atmosphereResult);
      // Tint Rossby ribbons by synoptic regime (Retrograding = violet-cyan, Surge = gold-amber)
      if (state.atmosphereResult.synopticRegime === 'RETROGRADING_TROUGH') {
        (this.rossbyMat.uniforms.uPrimaryColor.value as THREE.Color).set('#818cf8');
        (this.rossbyMat.uniforms.uAccentColor.value as THREE.Color).set('#38bdf8');
      } else if (state.atmosphereResult.synopticRegime === 'ZONAL_JET_SURGE') {
        (this.rossbyMat.uniforms.uPrimaryColor.value as THREE.Color).set('#f59e0b');
        (this.rossbyMat.uniforms.uAccentColor.value as THREE.Color).set('#fef08a');
      } else {
        (this.rossbyMat.uniforms.uPrimaryColor.value as THREE.Color).set('#06b6d4');
        (this.rossbyMat.uniforms.uAccentColor.value as THREE.Color).set('#fbbf24');
      }
    }

    // 3. Dirty-checked 20-Turbine Offshore Wind Array & Deflected Jensen-Jimenez Wakes
    const wakeSig = `${state.wakeParams.rows}|${state.wakeParams.cols}|${state.wakeParams.layout}|${state.wakeParams.yawSteeringEnabled}|${state.wakeParams.yawAngleDeg.toFixed(1)}|${state.wakeParams.windDirectionDeg.toFixed(1)}|${state.wakeParams.freestreamWindMs.toFixed(1)}|${state.wakeParams.streamwiseSpacingD.toFixed(1)}|${state.wakeParams.wakeDecayK.toFixed(3)}|${state.wakeResult.totalPowerMw.toFixed(2)}`;
    if (wakeSig !== this.lastWakeSig) {
      this.lastWakeSig = wakeSig;
      this.rebuildOffshoreArray(state.wakeParams, state.wakeResult);
    }

    this.wakeGhostMesh.visible = state.showWakeDiff;
    this.wakePlumeMat.uniforms.uWindSpeed.value = state.wakeParams.freestreamWindMs;
    this.wakeGhostMat.uniforms.uWindSpeed.value = state.wakeParams.freestreamWindMs;
    this.waterMat.uniforms.uWaveSpeed.value = 0.72 + state.wakeParams.freestreamWindMs * 0.048;

    // 4. Sync Offshore LFP BESS State-of-Charge bar height & color from active 24h hour
    const hourPt = state.gridResult.hourly[Math.max(0, Math.min(23, state.dispatchHour))];
    if (hourPt) {
      const socFrac = Math.max(0.08, Math.min(1.0, hourPt.socPct / 100.0));
      this.bessSocBarMesh.scale.y = socFrac;
      if (hourPt.bessDischargeGw > 0.01) {
        this.bessSocMat.color.set('#f59e0b');
        this.bessSocMat.emissive.set('#fb923c');
      } else if (hourPt.bessChargeGw > 0.01) {
        this.bessSocMat.color.set('#14b8a6');
        this.bessSocMat.emissive.set('#2dd4bf');
      } else {
        this.bessSocMat.color.set('#38bdf8');
        this.bessSocMat.emissive.set('#0ea5e9');
      }
    }

    // 4b. Sync Wave 18 Living World Activity Director & SCADA Display
    this.activityDirector.setAutoCycle(state.autoCycle);
    if (state.activityPhase !== this.lastSyncedPhase) {
      this.lastSyncedPhase = state.activityPhase;
      if (this.activityDirector.getPhase() !== state.activityPhase) {
        this.activityDirector.setPhase(state.activityPhase, false);
      }
      this.livingActors.update(0, this.activityDirector.getSnapshot());
    }
    this.livingActors.syncScadaReadout(
      state.activityPhase,
      state.wakeParams.freestreamWindMs,
      state.wakeResult.totalPowerMw,
      hourPt ? hourPt.socPct : 62.0,
    );

    // 5. Sync Selected Turbine Halo in Offshore Park
    if (state.selectedTurbineId && targetScale === 'offshore') {
      const idx = this.turbineIds.indexOf(state.selectedTurbineId);
      if (idx >= 0) {
        this.selectedRingMesh.position.set(this.turbineWorldX[idx], 0.28, this.turbineWorldZ[idx]);
        this.selectedRingMesh.visible = true;
      } else {
        this.selectedRingMesh.visible = false;
      }
    } else {
      this.selectedRingMesh.visible = false;
    }

    // 6. Sync sky/water uniforms immediately so static captures never see stale colors
    updateSkyUniforms(this.offshoreSkyMat, atmo, 0);
    updateWaterUniforms(this.waterMat, atmo, 0, this.ctvBoats);
    // Keep foreground North Sea ocean crisp, deep marine cobalt (zero pale-grey golden fog washout!)
    this.waterMat.uniforms.uFogDensity.value = 0.00020;
    if (state.lightingPreset === 'night') {
      (this.waterMat.uniforms.uWaterDeepColor.value as THREE.Color).set('#030d1a');
      (this.waterMat.uniforms.uWaterShallowColor.value as THREE.Color).set('#0b243b');
    } else if (state.lightingPreset === 'noon') {
      (this.waterMat.uniforms.uWaterDeepColor.value as THREE.Color).set('#072442');
      (this.waterMat.uniforms.uWaterShallowColor.value as THREE.Color).set('#124d6e');
    } else {
      (this.waterMat.uniforms.uWaterDeepColor.value as THREE.Color).set('#071d34');
      (this.waterMat.uniforms.uWaterShallowColor.value as THREE.Color).set('#10405c');
    }
    this.offshoreFog.density = 0.00075;

    // 7. Camera target update + Wave 19E 4-Stop Guided Tour sync + Rule 13 hero focal anchor
    if (state.tourActive && !this.tourDirector.isActive()) {
      this.orbitYawOffset = 0;
      this.orbitPitchOffset = 0;
      this.orbitZoomFactor = 1.0;
      const snap = this.tourDirector.start(
        0,
        [this.camera.position.x, this.camera.position.y, this.camera.position.z],
        [this.camCurrentLook.x, this.camCurrentLook.y, this.camCurrentLook.z],
      );
      this.camTargetPos.set(snap.camPosX, snap.camPosY, snap.camPosZ);
      this.camTargetLook.set(snap.camLookX, snap.camLookY, snap.camLookZ);
    } else if (!state.tourActive && this.tourDirector.isActive()) {
      this.tourDirector.stop();
    }

    if (!this.tourDirector.isActive()) {
      this.applyCameraTargetImmediate(state.cameraPreset, state.drawerOpen);
    }
    if (targetScale === 'orbital') {
      const hubWorld = latLonToLocalUnit(NORTH_SEA_LAT, NORTH_SEA_LON, this.tmpVecB)
        .multiplyScalar(PLANET_RADIUS)
        .applyAxisAngle(this.tmpVecA.set(0, 1, 0), EARTH_ROT_Y)
        .add(PLANET_CENTER);
      this.runtime.setHeroTarget(hubWorld, 5.5);
    } else {
      this.runtime.setHeroTarget(this.tmpVecB.set(HVDC_WORLD_POS.x + 1.5, 6.8, HVDC_WORLD_POS.z), 7.5);
    }
    if (scaleChanged) {
      this.camera.position.copy(this.camTargetPos);
      this.camCurrentLook.copy(this.camTargetLook);
      this.camera.lookAt(this.camCurrentLook);
    }

    // Keep acoustic telemetry immediately synchronized even before next rAF tick
    const snapNow = this.activityDirector.getSnapshot();
    this.foleyTelemetry.phase = snapNow.phase;
    this.foleyTelemetry.scaleMode = targetScale;
    this.foleyTelemetry.windSpeedMs = state.wakeParams.freestreamWindMs;
    this.foleyTelemetry.galeFactor = snapNow.galeWindSpeedFactor;
    this.foleyTelemetry.heliRpmNorm = snapNow.heliMainRotorRpmNorm;
    this.foleyTelemetry.heliLandedFlush = snapNow.heliLandedFlush;
    this.foleyTelemetry.hvdcPulseIntensity = snapNow.hvdcPulseIntensity;
    this.foleyTelemetry.cleanHaloOpacity = snapNow.cleanHaloOpacity;

    // 8. Refresh callout anchor metadata cleanly (only on state change)
    this.rebuildCalloutAnchors(state);
  }

  private rebuildCalloutAnchors(state: HeliosSceneSyncState): void {
    this.calloutAnchors.length = 0;
    if (this.lastScaleMode === 'orbital') {
      const cycPos = this.getCycloneWorldPosition(this.tmpVecC);
      this.calloutAnchors.push({
        id: 'CYCLONE-EYE',
        worldPos: [cycPos.x, cycPos.y, cycPos.z],
        title: `${state.atmosphereResult.cycloneCategory.replace(/_/g, ' ')}`,
        subtitle: `${state.atmosphereParams.cycloneCentralPressureHpa.toFixed(0)} hPa · Vmax ${state.atmosphereResult.hollandPeakWindMs.toFixed(1)} m/s`,
        badge: `RMW ${state.atmosphereResult.cycloneRmwKm.toFixed(0)} km`,
        widthPx: 214,
        heightPx: 50,
      });

      const hubPos = latLonToLocalUnit(NORTH_SEA_LAT, NORTH_SEA_LON, this.tmpVecB)
        .multiplyScalar(PLANET_RADIUS + 0.16)
        .applyAxisAngle(this.tmpVecA.set(0, 1, 0), EARTH_ROT_Y)
        .add(PLANET_CENTER);
      this.calloutAnchors.push({
        id: 'DOGGER-BANK-HUB',
        worldPos: [hubPos.x, hubPos.y, hubPos.z],
        title: 'North Sea 20-WTG Park',
        subtitle: `${state.wakeResult.totalPowerMw.toFixed(1)} MW · Yaw +${state.wakeResult.yawSteeringAepGainPct.toFixed(2)}%`,
        badge: 'CLICK TO ZOOM',
        widthPx: 210,
        heightPx: 50,
      });
    } else {
      for (let i = 0; i < this.activeTurbineCount; i++) {
        const t = state.wakeResult.turbines[i];
        if (!t) continue;
        this.calloutAnchors.push({
          id: t.turbineId,
          worldPos: [this.turbineWorldX[i], 9.4, this.turbineWorldZ[i]],
          title: `${t.turbineId} · ${t.powerMw.toFixed(2)} MW`,
          subtitle: `Yaw ${t.yawDeg.toFixed(1)} deg · Inflow ${t.inflowMs.toFixed(2)} m/s`,
          badge: `-${t.wakeDeficitPct.toFixed(1)}% wake`,
          widthPx: 218,
          heightPx: 50,
        });
      }
      const hr = state.gridResult.hourly[Math.max(0, Math.min(23, state.dispatchHour))];
      this.calloutAnchors.push({
        id: 'HVDC-BESS-HUB-01',
        worldPos: [HVDC_WORLD_POS.x, 8.8, HVDC_WORLD_POS.z],
        title: 'Dogger Bank HVDC & BESS',
        subtitle: `SoC ${hr ? hr.socPct.toFixed(1) : '45.0'}% · ${state.gridResult.renewablePenetrationPct.toFixed(1)}% Clean`,
        badge: `${hr ? hr.gridFrequencyHz.toFixed(2) : '50.00'} Hz`,
        widthPx: 218,
        heightPx: 50,
      });
    }
  }

  public applyOrbitDrag(deltaX: number, deltaY: number): void {
    if (this.tourDirector.isActive()) {
      const prev = this.tourDirector.getSnapshot();
      this.tourDirector.stop();
      this.onTourChange?.({
        active: false,
        stopIndex: prev.stopIndex,
        stopId: prev.stopId,
        recommendedPhase: prev.recommendedPhase,
      });
    }
    this.orbitYawOffset = Math.max(-0.85, Math.min(0.85, this.orbitYawOffset - deltaX * 0.0055));
    this.orbitPitchOffset = Math.max(-0.42, Math.min(0.45, this.orbitPitchOffset + deltaY * 0.0045));
  }

  public applyZoom(deltaY: number): void {
    this.orbitZoomFactor = Math.max(0.62, Math.min(1.42, this.orbitZoomFactor + deltaY * 0.0007));
  }

  public resetOrbit(): void {
    if (this.tourDirector.isActive()) {
      this.tourDirector.stop();
    }
    this.orbitYawOffset = 0;
    this.orbitPitchOffset = 0;
    this.orbitZoomFactor = 1.0;
  }

  /** Zero-allocation raycast picking across Cyclone, North Sea Hub, 20 Turbines, and HVDC Platform. */
  public pickAtNdc(ndcX: number, ndcY: number, scratch: StageScratchPool): PickHitResult | null {
    scratch.vec2A.set(ndcX, ndcY);
    scratch.raycaster.setFromCamera(scratch.vec2A, this.camera);

    if (this.lastScaleMode === 'orbital') {
      const hits = scratch.raycaster.intersectObjects(
        [this.cycloneHitMesh, this.northSeaHubHitMesh],
        false,
      );
      if (hits.length > 0 && hits[0].object.userData.pickHit) {
        return hits[0].object.userData.pickHit as PickHitResult;
      }
      return null;
    }

    const hits = scratch.raycaster.intersectObjects(
      [this.turbineHitMesh, this.hvdcHitMesh],
      false,
    );
    if (hits.length > 0) {
      const first = hits[0];
      if (first.object === this.turbineHitMesh && typeof first.instanceId === 'number') {
        const id = this.turbineIds[first.instanceId];
        if (id) return { kind: 'turbine', id };
      }
      if (first.object.userData.pickHit) {
        return first.object.userData.pickHit as PickHitResult;
      }
    }
    return null;
  }

  public projectCallouts(width: number, height: number): ProjectedCalloutPin[] {
    if (!this.currentState) return [];
    const selectedId =
      this.lastScaleMode === 'orbital'
        ? this.currentState.selectedOrbitalTarget === 'cyclone'
          ? 'CYCLONE-EYE'
          : this.currentState.selectedOrbitalTarget === 'north-sea-hub'
            ? 'DOGGER-BANK-HUB'
            : null
        : this.currentState.selectedTurbineId;

    return this.calloutManager.projectVisiblePins(
      this.calloutAnchors,
      {
        hoveredId: this.currentState.hoveredTargetId,
        selectedId,
      },
      this.camera,
      width,
      height,
    );
  }

  /** Zero-allocation per-frame animation tick called inside StudioStageRuntime. */
  public updateFrame(dt: number, elapsedSec: number, scratch: StageScratchPool): void {
    if (this.isDisposed) return;
    const isPlaying = this.currentState ? this.currentState.isPlaying : true;
    const simTime = isPlaying ? elapsedSec : elapsedSec * 0.0;
    const simDt = isPlaying ? dt : 0;

    // 1. Wave 19E 4-Stop Guided Cinematic Tour glide OR user orbit around preset camera target (ZERO new THREE.*)
    if (this.tourDirector.isActive() && this.lastScaleMode === 'offshore') {
      const drawerShift = this.currentState?.drawerOpen ? 2.4 : 0.0;
      const tourRes = this.tourDirector.step(simDt > 0 ? simDt : dt, drawerShift);
      const tourSnap = this.tourDirector.getSnapshot();
      this.camTargetPos.set(tourSnap.camPosX, tourSnap.camPosY, tourSnap.camPosZ);
      this.camTargetLook.set(tourSnap.camLookX, tourSnap.camLookY, tourSnap.camLookZ);
      if (tourRes.stopChanged) {
        this.onTourChange?.({
          active: true,
          stopIndex: tourRes.stopIndex,
          stopId: tourRes.stopId,
          recommendedPhase: tourRes.recommendedPhase,
        });
      }
    }

    scratch.vec3A.copy(this.camTargetPos).sub(this.camTargetLook);
    const baseDist = scratch.vec3A.length() * this.orbitZoomFactor;
    const baseAz = Math.atan2(scratch.vec3A.x, scratch.vec3A.z) + this.orbitYawOffset;
    const baseEl = Math.max(
      -0.35,
      Math.min(1.22, Math.asin(Math.max(-0.98, Math.min(0.98, scratch.vec3A.y / Math.max(0.01, scratch.vec3A.length())))) + this.orbitPitchOffset),
    );
    scratch.vec3B.set(
      this.camTargetLook.x + Math.cos(baseEl) * Math.sin(baseAz) * baseDist,
      this.camTargetLook.y + Math.sin(baseEl) * baseDist,
      this.camTargetLook.z + Math.cos(baseEl) * Math.cos(baseAz) * baseDist,
    );
    dampVector3(this.camera.position, scratch.vec3B, this.tourDirector.isActive() ? 9.5 : 7.5, dt);
    dampVector3(this.camCurrentLook, this.camTargetLook, this.tourDirector.isActive() ? 10.0 : 8.5, dt);
    this.camera.lookAt(this.camCurrentLook);

    // 2. Mode-specific animated shader uniforms & kinematics
    if (this.lastScaleMode === 'orbital') {
      this.earthMat.uniforms.uTime.value = simTime;
      this.cloudDeckMat.uniforms.uTime.value = simTime;
      this.hubRingMat.uniforms.uTime.value = simTime;
      this.cycloneMat.uniforms.uTime.value = simTime;
      updateVolumetricFieldUniforms(this.rossbyMat, simTime);
      updateVolumetricFieldUniforms(this.hvdcRibbonMat, simTime * 1.15);

      // Gentle orbital attitude bobbing of the LEO Meteosat-12 spacecraft
      this.satelliteGroup.position.y = 7.5 + Math.sin(simTime * 0.75) * 0.12;
      this.satelliteGroup.rotation.z = -0.18 + Math.sin(simTime * 0.45) * 0.035;
    } else {
      // Step Wave 18 Living World Activity Director (strict dt clamping <= 0.05s inside director!)
      const autoAdvanced = simDt > 0 ? this.activityDirector.step(simDt) : false;
      const choreo = this.activityDirector.getSnapshot();
      if (autoAdvanced) {
        this.lastSyncedPhase = choreo.phase;
        this.onAutoPhaseChange?.(choreo.phase);
      }
      this.livingActors.update(simDt, choreo);

      // Update pre-allocated acoustic foley telemetry (ZERO per-frame object allocations)
      this.foleyTelemetry.phase = choreo.phase;
      this.foleyTelemetry.scaleMode = 'offshore';
      this.foleyTelemetry.windSpeedMs = this.currentState?.wakeParams.freestreamWindMs ?? 9.8;
      this.foleyTelemetry.galeFactor = choreo.galeWindSpeedFactor;
      this.foleyTelemetry.heliRpmNorm = choreo.heliMainRotorRpmNorm;
      this.foleyTelemetry.heliLandedFlush = choreo.heliLandedFlush;
      this.foleyTelemetry.hvdcPulseIntensity = choreo.hvdcPulseIntensity;
      this.foleyTelemetry.cleanHaloOpacity = choreo.cleanHaloOpacity;

      // Update turbine aviation beacons (amber warning glow during Gale Feather, red/emerald otherwise)
      if (choreo.phase === 'gale_feather') {
        this.beaconMat.color.set('#fbbf24');
        this.beaconMat.emissive.set('#f59e0b');
        this.beaconMat.emissiveIntensity = 1.8 + Math.sin(simTime * 7.0) * 1.1;
      } else if (choreo.phase === 'clean_dispatch') {
        this.beaconMat.color.set('#34d399');
        this.beaconMat.emissive.set('#10b981');
        this.beaconMat.emissiveIntensity = 2.4;
      } else {
        this.beaconMat.color.set('#ff4d6d');
        this.beaconMat.emissive.set('#f43f5e');
        this.beaconMat.emissiveIntensity = 2.2;
      }

      // Spin all 20 offshore wind turbine rotors at Jensen inflow * choreography storm-feather multiplier!
      if (simDt > 0 || choreo.turbineBladeFeatherNorm > 0.01) {
        this.updateRotorMatrices(simDt, choreo.turbineSpinMultiplier, choreo.turbineBladeFeatherNorm);
      }

      // Animate Crew Transfer Vessel (CTV) carving a live Kelvin V-wake cleanly across foreground-right channel
      const boatAngle = simTime * 0.16;
      const bx = -2.0 + Math.cos(boatAngle) * 11.0;
      const bz = 36.2 + Math.sin(boatAngle) * 4.0;
      const vx = -Math.sin(boatAngle) * 11.0;
      const vz = Math.cos(boatAngle) * 4.0;
      const heading = Math.atan2(vz, vx);
      this.ctvVesselGroup.position.set(bx, Math.sin(simTime * 2.2) * 0.08, bz);
      this.ctvVesselGroup.rotation.set(Math.sin(simTime * 1.8) * 0.04, -heading, Math.cos(simTime * 2.1) * 0.03);
      this.ctvBoats[0] = [bx, bz, heading, 0.92];

      this.waterMat.uniforms.uTime.value = simTime * choreo.galeWindSpeedFactor;
      const boatsUniform = this.waterMat.uniforms.uBoatPos.value as THREE.Vector4[];
      boatsUniform[0].set(bx, bz, heading, 0.92);

      this.offshoreSkyMat.uniforms.uTime.value = simTime * (0.8 + choreo.galeWindSpeedFactor * 0.35);
      this.wakePlumeMat.uniforms.uTime.value = simTime * choreo.galeWindSpeedFactor;
      this.wakeGhostMat.uniforms.uTime.value = simTime;
      updateVolumetricFieldUniforms(this.hvdcRibbonMat, simTime * (0.9 + choreo.hvdcPulseSpeed * 1.2));

      if (this.selectedRingMesh.visible) {
        const pulse = 1.0 + Math.sin(elapsedSec * 3.2) * 0.08;
        this.selectedRingMesh.scale.set(pulse, 1, pulse);
      }
    }
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    if (this.reducedMotionQuery && typeof this.reducedMotionQuery.removeEventListener === 'function') {
      this.reducedMotionQuery.removeEventListener('change', this.handleReducedMotionChange);
    }
    this.livingActors.dispose();
    while (this.rossbyGroup.children.length > 0) {
      const m = this.rossbyGroup.children[0] as THREE.Mesh;
      m.geometry.dispose();
      this.rossbyGroup.remove(m);
    }
    this.wakePlumeMesh.geometry.dispose();
    this.wakeGhostMesh.geometry.dispose();
  }
}
