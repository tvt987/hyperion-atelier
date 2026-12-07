import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  ClinicalDaylightPMREM,
  createBrushedMetalPbr,
  createCopperPcbPbr,
  createCurtainWallMullionPbr,
  createOpticalBreadboardPbr,
  createSectionCutawayMaterial,
  createVolumetricFieldMaterial,
  dampFactor,
  HoverCalloutManager,
  ObsidianLabPMREM,
  SectionPlaneController,
  StudioStageRuntime,
  updateVolumetricFieldUniforms,
  type CalloutAnchor,
  type ProjectedCalloutPin,
} from "../graphics";
import {
  createNvlinkBackplaneMaterial,
  createSuperPodFloorMaterial,
} from "../graphics/superpodShaders";
import { createLivingSuperPodWorld } from "../graphics/livingSuperpodActors";
import type { ExtendedCollectiveAlgo } from "./fabricEngine";
import {
  SUPERPOD_RACK_XS,
  SuperPodActivityDirector,
  type SuperPodActivityPhase,
} from "./superpodActivityDirector";
import { SuperPodAudioFoley } from "./superpodAudioFoley";
import {
  SuperPodGuidedTourController,
  type GuidedTourStatus,
} from "./superpodGuidedTour";
import {
  BLADES_PER_RACK,
  formatBladeId,
  formatOpticLinkId,
  RACK_COUNT,
  TOTAL_BLADES,
  type GpuBladeTelemetry,
  type OpticLinkTelemetry,
  type StepReplaySnapshot,
} from "./clusterTopologyEngine";

export type CameraPreset = "SUPERPOD" | "NVSWITCH" | "RING-FLOW" | "BLADE-MACRO" | "CDU-MANIFOLD";
export type HallLightingMode = "CRYO_OPS" | "THERMAL_IR" | "SERVICE_BAY";

export interface SuperPodSceneSyncState {
  isPlaying: boolean;
  activeAlgo: ExtendedCollectiveAlgo;
  autoFailoverEnabled: boolean;
  lightingMode: HallLightingMode;
  cutawayEnabled: boolean;
  selectedBladeId: string | null;
  selectedRackIndex: number | null;
  selectedLinkId: string | null;
  replay: StepReplaySnapshot;
  activityPhase: SuperPodActivityPhase;
  autoCycleActivity: boolean;
  docsOpen?: boolean;
}

export interface PickedHardwareTarget {
  kind: "blade" | "rack" | "link";
  id: string;
  rackIndex?: number;
  bladeIndex?: number;
  linkIndex?: number;
}

export interface SuperPodStageCallbacks {
  onPick: (target: PickedHardwareTarget) => void;
  onHoverChange?: (hoveredId: string | null, pins: ProjectedCalloutPin[]) => void;
  onFpsSample?: (fps: number, avgMs: number, tierLabel?: string) => void;
  onActivityPhaseChange?: (phase: SuperPodActivityPhase) => void;
  onTourStatusChange?: (status: GuidedTourStatus) => void;
  onAudioStateChange?: (enabled: boolean) => void;
}

export const RACK_WORLD_XS: readonly [number, number, number, number] = SUPERPOD_RACK_XS;
const RACK_HEIGHT = 5.35;
const RACK_WIDTH = 2.38;
const RACK_DEPTH = 1.72;
const BLADE_BASE_Y = 0.56;
const BLADE_PITCH_Y = 0.245;

export function getBladeWorldY(bladeIndex: number): number {
  return BLADE_BASE_Y + bladeIndex * BLADE_PITCH_Y;
}

/**
 * Smooth perceptual junction temperature color ramp:
 * 38-48 C glacial cyan-slate -> 65 C warm amber -> 89-92 C crimson thermal throttle.
 */
export function evaluateBladeTempColor(
  blade: GpuBladeTelemetry,
  thermalIrMode: boolean,
  target: THREE.Color
): THREE.Color {
  if (blade.isDrained) {
    target.setHex(thermalIrMode ? 0x334155 : 0x475569);
    return target;
  }
  if (blade.isHotSpare) {
    target.setHex(0x10b981);
    return target;
  }
  if (blade.fault === "HBM_ECC_XID79") {
    target.setHex(0xff1755);
    return target;
  }
  const t = Math.max(0, Math.min(1, (blade.junctionTempC - 42.0) / 48.0));
  if (t < 0.45) {
    const k = t / 0.45;
    target.setRGB(
      0.06 + k * 0.24,
      0.66 - k * 0.08 + (thermalIrMode ? 0.14 : 0),
      0.86 - k * 0.26
    );
  } else if (t < 0.78) {
    const k = (t - 0.45) / 0.33;
    target.setRGB(0.30 + k * 0.66, 0.58 + k * 0.06, 0.60 - k * 0.50);
  } else {
    const k = (t - 0.78) / 0.22;
    target.setRGB(0.96 + k * 0.04, 0.64 - k * 0.52, 0.10 + k * 0.22);
  }
  return target;
}

function createBeveledRectShape(width: number, height: number, radius: number): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw * 0.4, hh * 0.4);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  SUPERPOD: {
    pos: new THREE.Vector3(6.3, 5.2, 14.5),
    target: new THREE.Vector3(-0.15, 2.48, 0.45),
  },
  NVSWITCH: {
    pos: new THREE.Vector3(-4.2, 3.25, 5.65),
    target: new THREE.Vector3(-1.65, 2.75, 0.05),
  },
  "RING-FLOW": {
    pos: new THREE.Vector3(6.8, 8.65, 9.2),
    target: new THREE.Vector3(0.0, 4.65, -0.15),
  },
  "BLADE-MACRO": {
    pos: new THREE.Vector3(3.15, 3.45, 4.65),
    target: new THREE.Vector3(1.65, 3.25, 0.65),
  },
  "CDU-MANIFOLD": {
    pos: new THREE.Vector3(-11.2, 3.5, 7.2),
    target: new THREE.Vector3(-6.8, 2.55, 0.0),
  },
};

export interface SuperPodHallController {
  syncState: (next: SuperPodSceneSyncState) => void;
  setCameraPreset: (preset: CameraPreset, focusBladeId?: string | null) => void;
  toggleGuidedTour: () => boolean;
  stopGuidedTour: () => void;
  toggleAudioFoley: () => boolean;
  getProjectedPins: () => ProjectedCalloutPin[];
  dispose: () => void;
}

export function mountSuperPodHall3D(
  container: HTMLElement,
  initialState: SuperPodSceneSyncState,
  callbacks: SuperPodStageCallbacks
): SuperPodHallController {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a12);
  scene.fog = new THREE.FogExp2(0x070a12, 0.022);

  const initW = Math.max(container.clientWidth || 900, 320);
  const initH = Math.max(container.clientHeight || 540, 300);
  const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 140);
  camera.position.copy(CAMERA_PRESETS.SUPERPOD.pos);

  const runtime = new StudioStageRuntime({
    container,
    scene,
    camera,
    hasRaycast: true,
    enablePostBloomOnHighGpu: true,
    bloomOptions: { strength: 0.26, radius: 0.42, threshold: 1.05, resolutionScale: 0.5 },
    swiftshaderMinFrameIntervalMs: 140,
    swiftshaderMaxDpr: 0.8,
    antialias: true,
  });

  const { renderer, registry, scratch } = runtime;
  const obsidianPmrem = new ObsidianLabPMREM(renderer);
  registry.track(obsidianPmrem);
  let daylightPmrem: ClinicalDaylightPMREM | null = null;
  obsidianPmrem.applyToScene(scene, 1.05);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minDistance = 2.8;
  controls.maxDistance = 26.0;
  controls.target.copy(CAMERA_PRESETS.SUPERPOD.target);
  controls.update();

  // Camera smooth exponential lerp state (zero literal camera.position.set snaps)
  const camTargetPos = CAMERA_PRESETS.SUPERPOD.pos.clone();
  const camTargetLook = CAMERA_PRESETS.SUPERPOD.target.clone();
  let camTransitionActive = false;

  // Wave 19E: Opt-in Procedural Web Audio SuperPOD Foley (muted by default; 0 AudioContext until click)
  const audioFoley = new SuperPodAudioFoley();
  audioFoley.setExternalPause(Boolean(initialState.docsOpen));

  // Wave 19E: 4-Stop C2 Smoothstep Guided Cinematic Camera Tour
  const guidedTour = new SuperPodGuidedTourController({
    onStatusChange: (status) => {
      callbacks.onTourStatusChange?.(status);
    },
    onStopEnter: (stop) => {
      activityDirector.setPhase(stop.phase, false);
      callbacks.onActivityPhaseChange?.(stop.phase);
      audioFoley.triggerPhaseCue(stop.phase);
    },
  });

  const onControlStart = () => {
    camTransitionActive = false;
    if (guidedTour.isActive()) {
      guidedTour.cancel("user_input");
    }
  };
  controls.addEventListener("start", onControlStart);

  const onCanvasWheel = () => {
    if (guidedTour.isActive()) {
      guidedTour.cancel("user_input");
    }
  };
  renderer.domElement.addEventListener("wheel", onCanvasWheel, { passive: true });

  // -------------------------------------------------------------------------
  // 1. Procedural PBR Foundry Stacks (18+ unique GPU DataTextures)
  // -------------------------------------------------------------------------
  const pbrSize: 256 | 512 = runtime.renderTier === "balanced-swiftshader" ? 256 : 512;
  const flutedBronzePbr = createBrushedMetalPbr({
    preset: "fluted-bronze",
    size: pbrSize,
    flutedRibs: 28,
    repeatX: 2,
    repeatY: 4,
    registry,
  });
  const obsidianMetalPbr = createBrushedMetalPbr({
    preset: "anodized-obsidian",
    size: pbrSize,
    repeatX: 2,
    repeatY: 3,
    registry,
  });
  const titaniumPbr = createBrushedMetalPbr({
    preset: "brushed-titanium",
    size: pbrSize,
    repeatX: 3,
    repeatY: 2,
    registry,
  });
  const copperPcbPbr = createCopperPcbPbr({
    solderMask: "obsidian",
    size: pbrSize,
    repeatX: 2,
    repeatY: 4,
    registry,
  });
  const breadboardPbr = createOpticalBreadboardPbr({
    size: pbrSize,
    holesPerTile: 8,
    repeatX: 10,
    repeatY: 6,
    registry,
  });
  const doorMeshPbr = createCurtainWallMullionPbr({
    size: pbrSize,
    cols: 4,
    rows: 10,
    includeEmissive: false,
    repeatX: 1,
    repeatY: 1,
    registry,
  });

  // -------------------------------------------------------------------------
  // 2. Architectural SuperPOD Lighting Rig (Key Shadows + Copper/Cyan Rims)
  // -------------------------------------------------------------------------
  const hemiLight = new THREE.HemisphereLight(0xaad8ff, 0x1c2538, 1.05);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffd29d, 2.85);
  keyLight.position.copy(new THREE.Vector3(-7.5, 13.5, 12.5));
  keyLight.castShadow = true;
  const clampedShadowSize = Math.min(
    runtime.renderTier === "balanced-swiftshader" ? 512 : 1024,
    runtime.tierProfile.shadowMapSize
  );
  keyLight.shadow.mapSize.set(clampedShadowSize, clampedShadowSize);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 42;
  keyLight.shadow.camera.left = -13;
  keyLight.shadow.camera.right = 13;
  keyLight.shadow.camera.top = 10;
  keyLight.shadow.camera.bottom = -8;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimCyanLight = new THREE.DirectionalLight(0x38bdf8, 2.05);
  rimCyanLight.position.copy(new THREE.Vector3(11.0, 9.5, 6.5));
  scene.add(rimCyanLight);

  // Zero-PointLight warm aisle fill directional rig (illuminates blade-swapper robot, telemetry console & front racks at 0 GPU light cost)
  const aisleFillLight = new THREE.DirectionalLight(0xffe6c4, 1.25);
  aisleFillLight.position.copy(new THREE.Vector3(4.8, 5.2, 11.2));
  scene.add(aisleFillLight);

  // -------------------------------------------------------------------------
  // 3. Datacenter Hall Architectural Enclosure (ZERO Blank Black Void!)
  // -------------------------------------------------------------------------
  // Shader #1: Glossy Raised Antistatic Floor + Underfloor Liquid-Cooling Trenches
  const floorShaderMat = registry.track(createSuperPodFloorMaterial(RACK_WORLD_XS));
  const floorGeo = registry.track(new THREE.PlaneGeometry(34, 24, 1, 1));
  const floorMesh = new THREE.Mesh(floorGeo, floorShaderMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Perforated Cold-Aisle Raised Tile Decking Strips (uses optical breadboard PBR stack!)
  const aisleTileMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: breadboardPbr.map,
      normalMap: breadboardPbr.normalMap,
      roughnessMap: breadboardPbr.roughnessMap,
      metalnessMap: breadboardPbr.metalnessMap,
      roughness: 0.42,
      metalness: 0.72,
    })
  );
  const coldAisleDeck = new THREE.Mesh(registry.track(new THREE.BoxGeometry(19.6, 0.06, 2.4)), aisleTileMat);
  coldAisleDeck.position.copy(new THREE.Vector3(0, 0.03, 2.65));
  coldAisleDeck.receiveShadow = true;
  scene.add(coldAisleDeck);

  // Architectural Rear Wall + Acoustic Titanium Pilasters + Copper Overhead Busway
  const obsidianWallMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: obsidianMetalPbr.map,
      normalMap: obsidianMetalPbr.normalMap,
      roughnessMap: obsidianMetalPbr.roughnessMap,
      metalnessMap: obsidianMetalPbr.metalnessMap,
      color: 0x35435c,
      roughness: 0.44,
      metalness: 0.72,
    })
  );
  const titaniumMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: titaniumPbr.map,
      normalMap: titaniumPbr.normalMap,
      roughnessMap: titaniumPbr.roughnessMap,
      metalnessMap: titaniumPbr.metalnessMap,
      color: 0xb8c7da,
      roughness: 0.28,
      metalness: 0.88,
    })
  );
  const flutedBronzeMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: flutedBronzePbr.map,
      normalMap: flutedBronzePbr.normalMap,
      roughnessMap: flutedBronzePbr.roughnessMap,
      metalnessMap: flutedBronzePbr.metalnessMap,
      color: 0xf4a852,
      emissive: new THREE.Color(0x7c3e08),
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.92,
    })
  );
  const copperPcbMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: copperPcbPbr.map,
      normalMap: copperPcbPbr.normalMap,
      roughnessMap: copperPcbPbr.roughnessMap,
      metalnessMap: copperPcbPbr.metalnessMap,
      emissiveMap: copperPcbPbr.emissiveMap,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.72,
      roughness: 0.3,
      metalness: 0.75,
    })
  );
  const perfGlassDoorMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: doorMeshPbr.map,
      normalMap: doorMeshPbr.normalMap,
      roughnessMap: doorMeshPbr.roughnessMap,
      metalnessMap: doorMeshPbr.metalnessMap,
      color: 0x223047,
      roughness: 0.18,
      metalness: 0.68,
      transparent: true,
      opacity: 0.34,
    })
  );

  // Rear SuperPOD Hall Architectural Backdrop Wall (z = -5.6)
  const rearWall = new THREE.Mesh(registry.track(new THREE.BoxGeometry(28, 9.6, 0.35)), obsidianWallMat);
  rearWall.position.copy(new THREE.Vector3(0, 4.8, -5.6));
  rearWall.receiveShadow = true;
  scene.add(rearWall);

  // Side Containment Acoustic Partition Walls (x = +-12.6)
  const sideWallGeo = registry.track(new THREE.BoxGeometry(0.32, 9.2, 16.5));
  for (const sx of [-12.6, 12.6]) {
    const sw = new THREE.Mesh(sideWallGeo, obsidianWallMat);
    sw.position.copy(new THREE.Vector3(sx, 4.6, 1.2));
    sw.receiveShadow = true;
    scene.add(sw);
  }

  // Instanced Structural Titanium I-Beam Pilasters along rear & side walls
  const pilasterGeo = registry.track(new THREE.BoxGeometry(0.34, 9.4, 0.42));
  const pilasterXs = [-10.5, -7.0, -3.5, 0.0, 3.5, 7.0, 10.5];
  const pilasters = new THREE.InstancedMesh(pilasterGeo, titaniumMat, pilasterXs.length);
  pilasters.castShadow = true;
  pilasters.receiveShadow = true;
  pilasterXs.forEach((px, idx) => {
    scratch.mat4A.makeTranslation(px, 4.7, -5.3);
    pilasters.setMatrixAt(idx, scratch.mat4A);
  });
  pilasters.instanceMatrix.needsUpdate = true;
  scene.add(pilasters);

  // Overhead Linear LED Coffer Lightbars (matching ObsidianLabPMREM specular strips)
  const ledCofferMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xcbeeff, toneMapped: false })
  );
  const cofferHousingGeo = registry.track(new THREE.BoxGeometry(0.36, 0.14, 14.0));
  const cofferStripGeo = registry.track(new THREE.BoxGeometry(0.18, 0.04, 13.6));
  for (const lx of [-4.2, 4.2]) {
    const housing = new THREE.Mesh(cofferHousingGeo, titaniumMat);
    housing.position.copy(new THREE.Vector3(lx, 8.85, 0.6));
    scene.add(housing);
    const strip = new THREE.Mesh(cofferStripGeo, ledCofferMat);
    strip.position.copy(new THREE.Vector3(lx, 8.76, 0.6));
    scene.add(strip);
  }

  // Overhead Aluminum Ladder Cable Trays & Busways (y = 6.28)
  const trayRailGeo = registry.track(new THREE.BoxGeometry(20.4, 0.12, 0.08));
  for (const tz of [-0.62, 0.62]) {
    const rail = new THREE.Mesh(trayRailGeo, titaniumMat);
    rail.position.copy(new THREE.Vector3(0, 6.28, tz));
    scene.add(rail);
  }
  const rungCount = 34;
  const rungGeo = registry.track(new THREE.BoxGeometry(0.06, 0.05, 1.22));
  const ladderRungs = new THREE.InstancedMesh(rungGeo, titaniumMat, rungCount);
  for (let i = 0; i < rungCount; i++) {
    const rx = -9.9 + i * 0.6;
    scratch.mat4A.makeTranslation(rx, 6.25, 0);
    ladderRungs.setMatrixAt(i, scratch.mat4A);
  }
  ladderRungs.instanceMatrix.needsUpdate = true;
  scene.add(ladderRungs);

  // Horizontal Overhead 48V Copper Power Busway running across all 4 racks
  const buswayGeo = registry.track(new THREE.BoxGeometry(19.2, 0.14, 0.16));
  const powerBusway = new THREE.Mesh(buswayGeo, flutedBronzeMat);
  powerBusway.position.copy(new THREE.Vector3(0, 5.82, -0.78));
  scene.add(powerBusway);

  // -------------------------------------------------------------------------
  // 4. Two Sculpted Side Coolant Distribution Units (CDUs) w/ Lathe Vessels
  // -------------------------------------------------------------------------
  const cduProfile = createBeveledRectShape(1.58, 4.65, 0.12);
  const cduBodyGeo = registry.track(
    new THREE.ExtrudeGeometry(cduProfile, {
      depth: 1.52,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
      curveSegments: 6,
    })
  );
  cduBodyGeo.center();

  // LatheGeometry stainless expansion tank vessel inside each CDU
  const lathePts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.24, 0.04),
    new THREE.Vector2(0.29, 0.16),
    new THREE.Vector2(0.29, 1.48),
    new THREE.Vector2(0.24, 1.62),
    new THREE.Vector2(0.08, 1.72),
    new THREE.Vector2(0.08, 1.88),
  ];
  const tankGeo = registry.track(new THREE.LatheGeometry(lathePts, 20));
  const finGeo = registry.track(new THREE.BoxGeometry(1.16, 0.045, 0.18));
  const cduCoolantEmissiveMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x10b981,
      emissiveIntensity: 1.15,
      roughness: 0.22,
      metalness: 0.6,
    })
  );
  const cduWarmReturnMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.24,
      metalness: 0.85,
    })
  );

  const cduXs = [-8.05, 8.05];
  const cduFinInstances = new THREE.InstancedMesh(finGeo, flutedBronzeMat, 2 * 14);
  let finIdx = 0;

  cduXs.forEach((cx, cIdx) => {
    const cduGroup = new THREE.Group();
    cduGroup.position.copy(new THREE.Vector3(cx, 0, 0));

    const body = new THREE.Mesh(cduBodyGeo, obsidianWallMat);
    body.position.y = 2.42;
    body.castShadow = true;
    body.receiveShadow = true;
    cduGroup.add(body);

    // Dual LatheGeometry expansion tanks perched in upper CDU bay
    for (const tx of [-0.34, 0.34]) {
      const tank = new THREE.Mesh(tankGeo, titaniumMat);
      tank.position.copy(new THREE.Vector3(tx, 2.75, 0.45));
      tank.castShadow = true;
      cduGroup.add(tank);
    }

    // Heat exchanger fluted bronze fin array
    for (let f = 0; f < 14; f++) {
      scratch.mat4A.makeTranslation(cx, 0.68 + f * 0.13, 0.78);
      cduFinInstances.setMatrixAt(finIdx++, scratch.mat4A);
    }

    // Curved TubeGeometry coolant supply & return headers descending into floor trench
    const sign = cIdx === 0 ? 1 : -1;
    const supplyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.78, 3.85, 0.42),
      new THREE.Vector3(sign * 1.25, 3.85, 0.85),
      new THREE.Vector3(sign * 1.25, 0.45, 1.05),
      new THREE.Vector3(sign * 2.15, 0.14, 1.08),
    ]);
    const returnCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.78, 4.35, -0.35),
      new THREE.Vector3(sign * 1.25, 4.35, -0.82),
      new THREE.Vector3(sign * 1.25, 0.45, -1.08),
      new THREE.Vector3(sign * 2.15, 0.14, -1.12),
    ]);
    cduGroup.add(new THREE.Mesh(registry.track(new THREE.TubeGeometry(supplyCurve, 24, 0.085, 12, false)), cduCoolantEmissiveMat));
    cduGroup.add(new THREE.Mesh(registry.track(new THREE.TubeGeometry(returnCurve, 24, 0.085, 12, false)), cduWarmReturnMat));

    scene.add(cduGroup);
  });
  cduFinInstances.instanceMatrix.needsUpdate = true;
  scene.add(cduFinInstances);

  // -------------------------------------------------------------------------
  // 5. Four Sculpted NVL72 SuperPOD Compute Racks + SectionCutaway Shrouds
  // -------------------------------------------------------------------------
  // Shader #4: SectionCutawayGLSL for sculpted outer rack side shrouds
  const cutawayController = new SectionPlaneController(7.2);
  const rackShroudCutawayMat = registry.track(
    createSectionCutawayMaterial({
      baseColorHex: "#1c2434",
      pocheColorHex: "#0f1522",
      rimColorHex: "#f59e0b",
      rimWidth: 0.22,
      cutHeight: 7.2,
      cutEnabled: false,
    })
  );
  cutawayController.registerCutawayMaterial(rackShroudCutawayMat);

  // Shader #5: NvlinkBackplanePulseGLSL (per-rack live 18-lane NVLink 5.0 backplanes)
  const backplaneMaterials: THREE.ShaderMaterial[] = [];

  // Beveled rack plinth & crown geometries
  const plinthShape = createBeveledRectShape(RACK_WIDTH + 0.18, RACK_DEPTH + 0.16, 0.08);
  const plinthGeo = registry.track(
    new THREE.ExtrudeGeometry(plinthShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 })
  );
  plinthGeo.rotateX(Math.PI / 2);
  plinthGeo.center();

  const crownGeo = registry.track(
    new THREE.ExtrudeGeometry(plinthShape, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 })
  );
  crownGeo.rotateX(Math.PI / 2);
  crownGeo.center();

  const cornerPillarGeo = registry.track(new THREE.BoxGeometry(0.14, RACK_HEIGHT, 0.16));
  const shroudPanelGeo = registry.track(new THREE.BoxGeometry(0.08, RACK_HEIGHT - 0.35, RACK_DEPTH - 0.14));
  const manifoldPipeGeo = registry.track(new THREE.CylinderGeometry(0.068, 0.068, RACK_HEIGHT - 0.18, 14));
  const backplaneGeo = registry.track(new THREE.PlaneGeometry(RACK_WIDTH - 0.34, RACK_HEIGHT - 0.55));
  const pcbFrameGeo = registry.track(new THREE.BoxGeometry(RACK_WIDTH - 0.24, RACK_HEIGHT - 0.42, 0.12));
  const doorPivotGeo = registry.track(new THREE.BoxGeometry(RACK_WIDTH - 0.14, RACK_HEIGHT - 0.44, 0.045));
  const doorHandleGeo = registry.track(new THREE.BoxGeometry(0.055, 0.62, 0.09));

  const rackPickMeshes: THREE.Object3D[] = [];
  const rackDoorPivots: THREE.Group[] = [];
  const rackDoorAngles = [0, 0, 0, 0];

  // Instanced Quick-Disconnect Copper Manifold Fittings (72 * 2 = 144 couplers!)
  const couplerGeo = registry.track(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 10));
  couplerGeo.rotateZ(Math.PI / 2);
  const couplerInstanced = new THREE.InstancedMesh(couplerGeo, flutedBronzeMat, TOTAL_BLADES * 2);
  let couplerIdx = 0;

  // Instanced Static Rack Architecture (cuts 36 draw calls -> 8 cleanly batched InstancedMeshes)
  const plinthInstanced = new THREE.InstancedMesh(plinthGeo, titaniumMat, RACK_COUNT);
  plinthInstanced.castShadow = true;
  plinthInstanced.receiveShadow = true;
  const crownInstanced = new THREE.InstancedMesh(crownGeo, titaniumMat, RACK_COUNT);
  crownInstanced.castShadow = true;
  const frontPillarInstanced = new THREE.InstancedMesh(cornerPillarGeo, flutedBronzeMat, RACK_COUNT * 2);
  frontPillarInstanced.castShadow = true;
  frontPillarInstanced.receiveShadow = true;
  const rearPillarInstanced = new THREE.InstancedMesh(cornerPillarGeo, obsidianWallMat, RACK_COUNT * 2);
  rearPillarInstanced.castShadow = true;
  rearPillarInstanced.receiveShadow = true;
  const shroudInstanced = new THREE.InstancedMesh(shroudPanelGeo, rackShroudCutawayMat, RACK_COUNT * 2);
  shroudInstanced.castShadow = true;
  shroudInstanced.receiveShadow = true;
  const pcbFrameInstanced = new THREE.InstancedMesh(pcbFrameGeo, copperPcbMat, RACK_COUNT);
  pcbFrameInstanced.castShadow = true;
  const supplyPipeInstanced = new THREE.InstancedMesh(manifoldPipeGeo, cduCoolantEmissiveMat, RACK_COUNT);
  supplyPipeInstanced.castShadow = true;
  const returnPipeInstanced = new THREE.InstancedMesh(manifoldPipeGeo, flutedBronzeMat, RACK_COUNT);
  returnPipeInstanced.castShadow = true;

  let fpIdx = 0;
  let rpIdx = 0;
  let shIdx = 0;

  for (let r = 0; r < RACK_COUNT; r++) {
    const rx = RACK_WORLD_XS[r];
    const rackGroup = new THREE.Group();
    rackGroup.position.copy(new THREE.Vector3(rx, 0, 0));

    // Heavy structural plinth & top optical patch crown (instanced)
    scratch.mat4A.makeTranslation(rx, 0.15, 0);
    plinthInstanced.setMatrixAt(r, scratch.mat4A);
    scratch.mat4A.makeTranslation(rx, RACK_HEIGHT + 0.18, 0);
    crownInstanced.setMatrixAt(r, scratch.mat4A);

    // 4 Structural Corner Pillars (beveled anodized obsidian + front copper trim, instanced)
    for (const cx of [-RACK_WIDTH * 0.48, RACK_WIDTH * 0.48]) {
      scratch.mat4A.makeTranslation(rx + cx, RACK_HEIGHT * 0.5 + 0.14, RACK_DEPTH * 0.46);
      frontPillarInstanced.setMatrixAt(fpIdx++, scratch.mat4A);
      scratch.mat4A.makeTranslation(rx + cx, RACK_HEIGHT * 0.5 + 0.14, -RACK_DEPTH * 0.46);
      rearPillarInstanced.setMatrixAt(rpIdx++, scratch.mat4A);
    }

    // Left & Right Outer Shrouds using SectionCutawayGLSL (instanced)
    for (const sx of [-RACK_WIDTH * 0.5 - 0.02, RACK_WIDTH * 0.5 + 0.02]) {
      scratch.mat4A.makeTranslation(rx + sx, RACK_HEIGHT * 0.5 + 0.14, 0);
      shroudInstanced.setMatrixAt(shIdx++, scratch.mat4A);
    }

    // Rear NVLink 5.0 Copper PCB Backplane (instanced) + Live 18-Lane GLSL Pulse Layer
    scratch.mat4A.makeTranslation(rx, RACK_HEIGHT * 0.5 + 0.14, -RACK_DEPTH * 0.42);
    pcbFrameInstanced.setMatrixAt(r, scratch.mat4A);

    const bpMat = registry.track(createNvlinkBackplaneMaterial());
    backplaneMaterials.push(bpMat);
    const bpPlane = new THREE.Mesh(backplaneGeo, bpMat);
    bpPlane.position.copy(new THREE.Vector3(0, RACK_HEIGHT * 0.5 + 0.14, -RACK_DEPTH * 0.34));
    rackGroup.add(bpPlane);

    // Dual Vertical Copper Liquid-Cooling Direct-to-Chip Manifolds flanking every rack (instanced)
    scratch.mat4A.makeTranslation(rx - RACK_WIDTH * 0.55, RACK_HEIGHT * 0.5 + 0.12, 0.36);
    supplyPipeInstanced.setMatrixAt(r, scratch.mat4A);
    scratch.mat4A.makeTranslation(rx + RACK_WIDTH * 0.55, RACK_HEIGHT * 0.5 + 0.12, 0.36);
    returnPipeInstanced.setMatrixAt(r, scratch.mat4A);

    // Quick-disconnect manifold couplers for all 18 blade bays
    for (let b = 0; b < BLADES_PER_RACK; b++) {
      const by = getBladeWorldY(b);
      scratch.mat4A.makeTranslation(rx - RACK_WIDTH * 0.52, by, 0.36);
      couplerInstanced.setMatrixAt(couplerIdx++, scratch.mat4A);
      scratch.mat4A.makeTranslation(rx + RACK_WIDTH * 0.52, by, 0.36);
      couplerInstanced.setMatrixAt(couplerIdx++, scratch.mat4A);
    }

    // Hinged Perforated Glass Front Door (smoothly swings open when rack inspected / cutaway!)
    const doorPivot = new THREE.Group();
    doorPivot.position.copy(new THREE.Vector3(-RACK_WIDTH * 0.48, RACK_HEIGHT * 0.5 + 0.14, RACK_DEPTH * 0.52));
    const doorLeaf = new THREE.Mesh(doorPivotGeo, perfGlassDoorMat);
    doorLeaf.position.x = RACK_WIDTH * 0.48;
    doorPivot.add(doorLeaf);
    const doorHandle = new THREE.Mesh(doorHandleGeo, flutedBronzeMat);
    doorHandle.position.copy(new THREE.Vector3(RACK_WIDTH * 0.88, 0, 0.05));
    doorPivot.add(doorHandle);
    rackGroup.add(doorPivot);
    rackDoorPivots.push(doorPivot);

    // Invisible padded raycast hitbox for rack selection
    const rackHitbox = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(RACK_WIDTH + 0.2, RACK_HEIGHT + 0.3, RACK_DEPTH + 0.2)),
      registry.track(
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
      )
    );
    rackHitbox.position.y = RACK_HEIGHT * 0.5 + 0.14;
    rackHitbox.userData = { kind: "rack", id: `RACK-0${r}`, rackIndex: r };
    rackGroup.add(rackHitbox);
    rackPickMeshes.push(rackHitbox);

    scene.add(rackGroup);
  }
  for (const im of [
    plinthInstanced,
    crownInstanced,
    frontPillarInstanced,
    rearPillarInstanced,
    shroudInstanced,
    pcbFrameInstanced,
    supplyPipeInstanced,
    returnPipeInstanced,
    couplerInstanced,
  ]) {
    im.instanceMatrix.needsUpdate = true;
    scene.add(im);
  }

  // -------------------------------------------------------------------------
  // 6. 72 Instanced Sculpted GPU Compute Blades + Hero Slide-Out Assembly
  // -------------------------------------------------------------------------
  const bladeFaceShape = createBeveledRectShape(RACK_WIDTH - 0.32, 0.185, 0.035);
  const bladeTrayGeo = registry.track(
    new THREE.ExtrudeGeometry(bladeFaceShape, {
      depth: RACK_DEPTH - 0.32,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 2,
      curveSegments: 4,
    })
  );
  bladeTrayGeo.center();

  const bladeChassisMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: obsidianMetalPbr.map,
      normalMap: obsidianMetalPbr.normalMap,
      roughnessMap: obsidianMetalPbr.roughnessMap,
      metalnessMap: obsidianMetalPbr.metalnessMap,
      color: 0xffffff,
      roughness: 0.34,
      metalness: 0.78,
    })
  );
  const bladeInstanced = new THREE.InstancedMesh(bladeTrayGeo, bladeChassisMat, TOTAL_BLADES);
  bladeInstanced.castShadow = true;
  bladeInstanced.receiveShadow = true;
  bladeInstanced.userData = { kind: "blade-instanced" };
  scene.add(bladeInstanced);

  // 72 Instanced Thermal Junction Glow LED Telemetry Bars across front bezel
  const ledBarGeo = registry.track(new THREE.BoxGeometry(RACK_WIDTH - 0.62, 0.044, 0.055));
  const ledBarMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  );
  const bladeLedInstanced = new THREE.InstancedMesh(ledBarGeo, ledBarMat, TOTAL_BLADES);
  scene.add(bladeLedInstanced);

  // Per-blade smooth slide-out displacement array (0..1.18m)
  const bladeSlideZ = new Float32Array(TOTAL_BLADES);

  // Hero Detailed Slide-Out Internal GPU Assembly (follows active selected blade!)
  const heroDetailGroup = new THREE.Group();
  heroDetailGroup.visible = false;
  const heroPcb = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(RACK_WIDTH - 0.42, 0.04, RACK_DEPTH - 0.4)),
    copperPcbMat
  );
  heroPcb.position.y = 0.09;
  heroDetailGroup.add(heroPcb);

  // Dual Fluted-Copper Blackwell GPU Die Cold-Plates + 8 HBM3e Memory Stacks
  const coldPlateGeo = registry.track(new THREE.BoxGeometry(0.46, 0.075, 0.46));
  const hbmStackGeo = registry.track(new THREE.BoxGeometry(0.11, 0.065, 0.16));
  const hbmStackMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.7,
    })
  );
  for (const gx of [-0.46, 0.46]) {
    const cp = new THREE.Mesh(coldPlateGeo, flutedBronzeMat);
    cp.position.copy(new THREE.Vector3(gx, 0.135, 0.05));
    heroDetailGroup.add(cp);
    for (const hx of [-0.31, 0.31]) {
      for (const hz of [-0.14, 0.14]) {
        const stack = new THREE.Mesh(hbmStackGeo, hbmStackMat);
        stack.position.copy(new THREE.Vector3(gx + hx, 0.13, 0.05 + hz));
        heroDetailGroup.add(stack);
      }
    }
  }
  // Rear Gold NVLink 5.0 Blind-Mate Backplane Blade Connectors
  const nvConnGeo = registry.track(new THREE.BoxGeometry(1.56, 0.08, 0.08));
  const nvConn = new THREE.Mesh(nvConnGeo, flutedBronzeMat);
  nvConn.position.copy(new THREE.Vector3(0, 0.12, -0.62));
  heroDetailGroup.add(nvConn);
  scene.add(heroDetailGroup);

  // -------------------------------------------------------------------------
  // 7. Four Sculpted InfiniBand XDR 800G Overhead Optical Spine Switches
  //    (Replaces those 2 ugly flat teal floating rectangles!)
  // -------------------------------------------------------------------------
  const spineShape = createBeveledRectShape(3.15, 0.56, 0.08);
  const spineChassisGeo = registry.track(
    new THREE.ExtrudeGeometry(spineShape, {
      depth: 1.35,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    })
  );
  spineChassisGeo.center();

  const spinePositions = [
    new THREE.Vector3(-3.3, 6.82, 0.0),
    new THREE.Vector3(3.3, 6.82, 0.0),
  ];
  const portGeo = registry.track(new THREE.BoxGeometry(0.11, 0.08, 0.09));
  const portMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  const osfpPorts = new THREE.InstancedMesh(portGeo, portMat, 2 * 16);
  let portIdx = 0;

  // Suspension strut columns connecting Spine Switches into Overhead Ladder Tray
  const strutGeo = registry.track(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 10));
  spinePositions.forEach((sp) => {
    const swGroup = new THREE.Group();
    swGroup.position.copy(sp);

    const chassis = new THREE.Mesh(spineChassisGeo, obsidianWallMat);
    chassis.castShadow = true;
    swGroup.add(chassis);

    // Copper front trim bezel
    const trim = new THREE.Mesh(registry.track(new THREE.BoxGeometry(3.22, 0.06, 0.06)), flutedBronzeMat);
    trim.position.copy(new THREE.Vector3(0, 0.25, 0.71));
    swGroup.add(trim);
    const trimBot = trim.clone();
    trimBot.position.y = -0.25;
    swGroup.add(trimBot);

    // Suspension struts down to overhead ladder tray
    for (const sx of [-1.2, 1.2]) {
      const strut = new THREE.Mesh(strutGeo, titaniumMat);
      strut.position.copy(new THREE.Vector3(sx, -0.45, 0));
      swGroup.add(strut);
    }

    // 16 OSFP 800G optical transceiver cages across front bezel
    for (let p = 0; p < 16; p++) {
      const px = sp.x - 1.32 + p * 0.175;
      scratch.mat4A.makeTranslation(px, sp.y - 0.02, sp.z + 0.71);
      osfpPorts.setMatrixAt(portIdx++, scratch.mat4A);
    }

    scene.add(swGroup);
  });
  osfpPorts.instanceMatrix.needsUpdate = true;
  scene.add(osfpPorts);

  // -------------------------------------------------------------------------
  // 8. VolumetricFieldGLSL 3D Optical Collective Arcs & Fault Containment Field
  // -------------------------------------------------------------------------
  // Shader #2: VolumetricFieldGLSL (streamline-ribbon) for Ring, Tree, NVLS, Bypass
  const ringRibbonMat = registry.track(
    createVolumetricFieldMaterial({
      mode: "streamline-ribbon",
      primaryColorHex: "#06b6d4",
      accentColorHex: "#f59e0b",
      opacity: 0.92,
      additive: true,
    })
  );
  const treeARibbonMat = registry.track(
    createVolumetricFieldMaterial({
      mode: "streamline-ribbon",
      primaryColorHex: "#38bdf8",
      accentColorHex: "#a5f3fc",
      opacity: 0.92,
      additive: true,
    })
  );
  const treeBRibbonMat = registry.track(
    createVolumetricFieldMaterial({
      mode: "streamline-ribbon",
      primaryColorHex: "#f59e0b",
      accentColorHex: "#fde68a",
      opacity: 0.92,
      additive: true,
    })
  );
  const bypassRibbonMat = registry.track(
    createVolumetricFieldMaterial({
      mode: "streamline-ribbon",
      primaryColorHex: "#10b981",
      accentColorHex: "#a7f3d0",
      opacity: 0.96,
      additive: true,
    })
  );
  const flapAlertRibbonMat = registry.track(
    createVolumetricFieldMaterial({
      mode: "streamline-ribbon",
      primaryColorHex: "#f43f5e",
      accentColorHex: "#fda4af",
      opacity: 0.96,
      additive: true,
    })
  );

  // Ring AllReduce 4 Inter-Rack Curved Optical Conduits (Clickable via Raycaster!)
  const ringGroup = new THREE.Group();
  const ringCurves: THREE.QuadraticBezierCurve3[] = [
    new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(RACK_WORLD_XS[0], 5.55, 0.2),
      new THREE.Vector3(-3.3, 6.65, 0.95),
      new THREE.Vector3(RACK_WORLD_XS[1], 5.55, 0.2)
    ),
    new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(RACK_WORLD_XS[1], 5.55, 0.2),
      new THREE.Vector3(0.0, 6.65, 0.95),
      new THREE.Vector3(RACK_WORLD_XS[2], 5.55, 0.2)
    ),
    new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(RACK_WORLD_XS[2], 5.55, 0.2),
      new THREE.Vector3(3.3, 6.65, 0.95),
      new THREE.Vector3(RACK_WORLD_XS[3], 5.55, 0.2)
    ),
    new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(RACK_WORLD_XS[3], 5.55, -0.2),
      new THREE.Vector3(0.0, 7.05, -1.05),
      new THREE.Vector3(RACK_WORLD_XS[0], 5.55, -0.2)
    ),
  ];

  const linkPickMeshes: THREE.Mesh[] = [];
  const ringLinkMeshes: THREE.Mesh[] = [];
  ringCurves.forEach((curve, idx) => {
    const tubeGeo = registry.track(new THREE.TubeGeometry(curve, 36, 0.072, 10, false));
    const mesh = new THREE.Mesh(tubeGeo, ringRibbonMat);
    mesh.userData = { kind: "link", id: formatOpticLinkId(idx), linkIndex: idx };
    ringGroup.add(mesh);
    ringLinkMeshes.push(mesh);
    linkPickMeshes.push(mesh);
  });
  scene.add(ringGroup);

  // Double-Binary-Tree & Hierarchical NVLS Optical Spine Trunks
  const treeGroup = new THREE.Group();
  const treeACurves: THREE.QuadraticBezierCurve3[] = RACK_WORLD_XS.map(
    (rx) =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(rx, 5.55, 0.28),
        new THREE.Vector3((rx + spinePositions[0].x) * 0.5, 7.15, 0.92),
        new THREE.Vector3(spinePositions[0].x, 6.72, 0.22)
      )
  );
  const treeBCurves: THREE.QuadraticBezierCurve3[] = RACK_WORLD_XS.map(
    (rx) =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(rx, 5.55, -0.28),
        new THREE.Vector3((rx + spinePositions[1].x) * 0.5, 7.15, -0.92),
        new THREE.Vector3(spinePositions[1].x, 6.72, -0.22)
      )
  );
  treeACurves.forEach((c, idx) => {
    const m = new THREE.Mesh(registry.track(new THREE.TubeGeometry(c, 32, 0.064, 10, false)), treeARibbonMat);
    m.userData = { kind: "link", id: formatOpticLinkId(idx), linkIndex: idx };
    treeGroup.add(m);
    linkPickMeshes.push(m);
  });
  treeBCurves.forEach((c, idx) => {
    const m = new THREE.Mesh(registry.track(new THREE.TubeGeometry(c, 32, 0.064, 10, false)), treeBRibbonMat);
    m.userData = { kind: "link", id: formatOpticLinkId(idx), linkIndex: idx };
    treeGroup.add(m);
  });
  // Inter-spine horizontal trunk linking Spine-0 <-> Spine-1
  const spineBridgeCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(spinePositions[0].x + 1.4, 6.95, 0),
    new THREE.Vector3(0, 7.65, 0),
    new THREE.Vector3(spinePositions[1].x - 1.4, 6.95, 0)
  );
  treeGroup.add(
    new THREE.Mesh(registry.track(new THREE.TubeGeometry(spineBridgeCurve, 28, 0.075, 10, false)), treeARibbonMat)
  );
  scene.add(treeGroup);

  // Hot-Spare Emerald Failover Bypass Arc (bypasses faulted rack -> Hot-Spare Rack 3)
  const bypassCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(RACK_WORLD_XS[1], 5.6, 0.58),
    new THREE.Vector3(1.65, 6.72, 1.65),
    new THREE.Vector3(RACK_WORLD_XS[3], 5.6, 0.58)
  );
  const bypassArcMesh = new THREE.Mesh(
    registry.track(new THREE.TubeGeometry(bypassCurve, 40, 0.085, 10, false)),
    bypassRibbonMat
  );
  scene.add(bypassArcMesh);

  // Instanced HDR Optical Packet Pulses riding the active collective curves
  const packetGeo = registry.track(new THREE.OctahedronGeometry(0.145, 2));
  const packetMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  );
  const PACKET_COUNT = 28;
  const packetInstanced = new THREE.InstancedMesh(packetGeo, packetMat, PACKET_COUNT);
  scene.add(packetInstanced);

  // Shader #3: VolumetricFieldGLSL (fresnel-barrier) — Fault Containment Cage & Shockwave Ring
  const faultShieldMat = registry.track(
    createVolumetricFieldMaterial({
      mode: "fresnel-barrier",
      primaryColorHex: "#ec4899",
      accentColorHex: "#f59e0b",
      opacity: 0.72,
      additive: true,
    })
  );
  const faultShieldMesh = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(RACK_WIDTH + 0.42, RACK_HEIGHT + 0.34, RACK_DEPTH + 0.42)),
    faultShieldMat
  );
  faultShieldMesh.position.copy(new THREE.Vector3(RACK_WORLD_XS[2], RACK_HEIGHT * 0.5 + 0.14, 0));
  scene.add(faultShieldMesh);

  // -------------------------------------------------------------------------
  // 8B. Wave 21C Autonomous SuperPOD Robotics (Blade-Swapper Gantry, Telemetry Console,
  //     Overhead Shuttles, Thermal-IR Quadcopter Drone, CDU Flow Gauges, Halo)
  // -------------------------------------------------------------------------
  const activityDirector = new SuperPodActivityDirector({
    initialPhase: initialState.activityPhase,
    autoCycle: initialState.autoCycleActivity,
    onPhaseAutoAdvance: (nextPhase) => {
      callbacks.onActivityPhaseChange?.(nextPhase);
      audioFoley.triggerPhaseCue(nextPhase);
    },
  });
  const livingWorld = createLivingSuperPodWorld(registry);
  scene.add(livingWorld.root);

  // -------------------------------------------------------------------------
  // 9. State Synchronization, Hover/Click Raycaster & Callout Pin Manager
  // -------------------------------------------------------------------------
  let liveState: SuperPodSceneSyncState = initialState;
  let hoveredTargetId: string | null = null;
  let lastLightingMode: HallLightingMode | null = null;
  const calloutManager = new HoverCalloutManager();
  let lastProjectedPins: ProjectedCalloutPin[] = [];

  const applyLightingMode = (mode: HallLightingMode) => {
    if (lastLightingMode === mode) return;
    lastLightingMode = mode;

    if (mode === "SERVICE_BAY") {
      if (!daylightPmrem) {
        daylightPmrem = registry.track(new ClinicalDaylightPMREM(renderer));
      }
      daylightPmrem.applyToScene(scene, 1.32);
      scene.background = new THREE.Color(0x9fb2c9);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(0x9fb2c9);
        scene.fog.density = 0.011;
      }
      keyLight.color.setHex(0xffffff);
      keyLight.intensity = 3.85;
      rimCyanLight.color.setHex(0xe0f2fe);
      rimCyanLight.intensity = 2.4;
      hemiLight.color.setHex(0xf8fafc);
      hemiLight.groundColor.setHex(0x64748b);
      hemiLight.intensity = 1.95;
      aisleFillLight.color.setHex(0xffffff);
      aisleFillLight.intensity = 1.35;
      obsidianWallMat.color.setHex(0x8899b0);
      renderer.toneMappingExposure = 1.24;
      floorShaderMat.uniforms.uServiceMode.value = 1.0;
      floorShaderMat.uniforms.uThermalMode.value = 0.0;
      faultShieldMat.uniforms.uOpacity.value = 0.24;
    } else if (mode === "THERMAL_IR") {
      obsidianPmrem.applyToScene(scene, 0.55);
      scene.background = new THREE.Color(0x160936);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(0x160936);
        scene.fog.density = 0.02;
      }
      keyLight.color.setHex(0xa855f7);
      keyLight.intensity = 1.85;
      rimCyanLight.color.setHex(0xf97316);
      rimCyanLight.intensity = 2.6;
      hemiLight.color.setHex(0x6d28d9);
      hemiLight.groundColor.setHex(0x1e1b4b);
      hemiLight.intensity = 1.15;
      aisleFillLight.color.setHex(0xfed7aa);
      aisleFillLight.intensity = 1.4;
      obsidianWallMat.color.setHex(0x312e81);
      renderer.toneMappingExposure = 1.24;
      floorShaderMat.uniforms.uServiceMode.value = 0.0;
      floorShaderMat.uniforms.uThermalMode.value = 1.0;
      faultShieldMat.uniforms.uOpacity.value = 0.78;
    } else {
      obsidianPmrem.applyToScene(scene, 1.15);
      scene.background = new THREE.Color(0x0b101d);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(0x0b101d);
        scene.fog.density = 0.017;
      }
      keyLight.color.setHex(0xffd29d);
      keyLight.intensity = 2.95;
      rimCyanLight.color.setHex(0x38bdf8);
      rimCyanLight.intensity = 2.05;
      hemiLight.color.setHex(0xaad8ff);
      hemiLight.groundColor.setHex(0x1c2538);
      hemiLight.intensity = 1.25;
      aisleFillLight.color.setHex(0xffe6c4);
      aisleFillLight.intensity = 1.25;
      obsidianWallMat.color.setHex(0x35435c);
      renderer.toneMappingExposure = 1.12;
      floorShaderMat.uniforms.uServiceMode.value = 0.0;
      floorShaderMat.uniforms.uThermalMode.value = 0.0;
      faultShieldMat.uniforms.uOpacity.value = 0.64;
    }
    runtime.invalidateShadows();
  };

  applyLightingMode(initialState.lightingMode);

  const buildAnchors = (): CalloutAnchor[] => {
    const anchors: CalloutAnchor[] = [];
    for (const b of liveState.replay.blades) {
      const rx = RACK_WORLD_XS[b.rackIndex];
      const by = getBladeWorldY(b.bladeIndex);
      const slide = bladeSlideZ[b.globalIndex];
      anchors.push({
        id: b.id,
        worldPos: [rx, by + 0.05, 0.88 + slide],
        title: `${b.id} | ${b.junctionTempC.toFixed(1)} C`,
        subtitle: `HBM ${b.hbmUsedGb.toFixed(0)}/${b.hbmCapacityGb.toFixed(0)}GB | NVL5 ${b.nvlinkLanesActive}/18`,
        badge: b.fault !== "NONE" ? (b.isDrained ? "DRAINED" : "FAULT") : b.isHotSpare ? "SPARE" : "OK",
      });
    }
    for (const link of liveState.replay.opticLinks) {
      const midX = (RACK_WORLD_XS[link.fromRack] + RACK_WORLD_XS[link.toRack]) * 0.5;
      anchors.push({
        id: link.id,
        worldPos: [midX, 6.75, 0.55],
        title: `${link.id} | ${link.effectiveGbs.toFixed(0)} GB/s`,
        subtitle: `BER 1e${link.berExponent} | ${link.status}`,
        badge: link.status,
      });
    }
    return anchors;
  };

  const resolvePickFromEvent = (ev: PointerEvent): PickedHardwareTarget | null => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    scratch.vec2A.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    scratch.vec2A.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    scratch.raycaster.setFromCamera(scratch.vec2A, camera);

    // 1. Prioritize exact 72-blade instanced raycast pick
    const bladeHits = scratch.raycaster.intersectObject(bladeInstanced, false);
    if (bladeHits.length > 0 && bladeHits[0].instanceId !== undefined) {
      const gIdx = bladeHits[0].instanceId;
      const rIdx = Math.floor(gIdx / BLADES_PER_RACK);
      const bIdx = gIdx % BLADES_PER_RACK;
      return {
        kind: "blade",
        id: formatBladeId(rIdx, bIdx),
        rackIndex: rIdx,
        bladeIndex: bIdx,
      };
    }

    // 2. Check InfiniBand optical spine link arcs
    const visibleLinks = linkPickMeshes.filter((m) => m.parent?.visible !== false);
    const linkHits = scratch.raycaster.intersectObjects(visibleLinks, false);
    if (linkHits.length > 0) {
      const ud = linkHits[0].object.userData as { id: string; linkIndex: number };
      return { kind: "link", id: ud.id, linkIndex: ud.linkIndex };
    }

    // 3. Fallback to rack cabinet hitbox
    const rackHits = scratch.raycaster.intersectObjects(rackPickMeshes, false);
    if (rackHits.length > 0) {
      const ud = rackHits[0].object.userData as { id: string; rackIndex: number };
      return { kind: "rack", id: ud.id, rackIndex: ud.rackIndex };
    }
    return null;
  };

  let pointerDownX = 0;
  let pointerDownY = 0;

  const onPointerDown = (ev: PointerEvent) => {
    pointerDownX = ev.clientX;
    pointerDownY = ev.clientY;
  };

  const onPointerUp = (ev: PointerEvent) => {
    const dist = Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY);
    if (dist > 6) return; // Dragged orbit, not click
    const picked = resolvePickFromEvent(ev);
    if (picked) {
      callbacks.onPick(picked);
    }
  };

  const onPointerMove = (ev: PointerEvent) => {
    const picked = resolvePickFromEvent(ev);
    const nextHover = picked ? picked.id : null;
    renderer.domElement.style.cursor = picked ? "pointer" : "grab";
    if (nextHover !== hoveredTargetId) {
      hoveredTargetId = nextHover;
      const w = renderer.domElement.clientWidth || initW;
      const h = renderer.domElement.clientHeight || initH;
      lastProjectedPins = calloutManager.projectVisiblePins(
        buildAnchors(),
        {
          hoveredId: hoveredTargetId,
          selectedId: liveState.selectedBladeId ?? liveState.selectedLinkId,
        },
        camera,
        w,
        h
      );
      callbacks.onHoverChange?.(hoveredTargetId, lastProjectedPins);
    }
  };

  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("pointermove", onPointerMove);

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reducedMotion = reducedMotionQuery.matches;
  const onReducedMotionChange = (ev: MediaQueryListEvent) => {
    reducedMotion = ev.matches;
  };
  reducedMotionQuery.addEventListener("change", onReducedMotionChange);

  // -------------------------------------------------------------------------
  // 10. Zero-Allocation Frame Loop (60 FPS Hardware / Paced SwiftShader)
  // -------------------------------------------------------------------------
  let animTime = 0;
  let fpsFrames = 0;
  let fpsAccumMs = 0;
  let fpsLastStamp = performance.now();
  let lastTourWallMs = performance.now();
  let lastAudioSyncMs = 0;

  // Pre-allocated scratch containers (strictly ZERO per-frame allocations)
  const scratchPulseOrigin: [number, number, number] = [0, 2.8, 0];
  const scratchPulseOpts = { pulseOrigin: scratchPulseOrigin, pulseRadius: 0 };
  const scratchFoleyTelemetry: {
    rackLoad: number;
    avgTempC: number;
    droneIntensity: number;
    phase: SuperPodActivityPhase;
    isPlaying: boolean;
  } = {
    rackLoad: 0.55,
    avgTempC: 52,
    droneIntensity: 0,
    phase: initialState.activityPhase,
    isPlaying: initialState.isPlaying,
  };

  const updateInstancesAndShaders = (dt: number, nowMs: number) => {
    const st = liveState;
    const isThermalIr = st.lightingMode === "THERMAL_IR";
    const motionScale = reducedMotion ? 0.15 : st.isPlaying ? 1.0 : 0.0;
    const stallDrag = st.autoFailoverEnabled
      ? 1.0
      : Math.max(0.22, 1.0 / (1.0 + st.replay.effectiveStragglerSeverityPct / 85.0));
    animTime += dt * motionScale;

    const wallDtSec = Math.max(0, (nowMs - lastTourWallMs) * 0.001);
    lastTourWallMs = nowMs;

    // Wave 19E: 4-Stop C2 Smoothstep Guided Tour OR smooth camera preset lerp
    if (guidedTour.isActive()) {
      const tourDt =
        runtime.renderTier === "balanced-swiftshader"
          ? Math.min(1.5, Math.max(dt, wallDtSec))
          : dt;
      const tourMaxDt = runtime.renderTier === "balanced-swiftshader" ? 1.5 : 0.05;
      guidedTour.step(tourDt, camera.position, controls.target, reducedMotion, tourMaxDt);
    } else if (camTransitionActive) {
      const alpha = reducedMotion ? 1.0 : dampFactor(5.8, dt);
      camera.position.lerp(camTargetPos, alpha);
      controls.target.lerp(camTargetLook, alpha);
      if (
        camera.position.distanceTo(camTargetPos) < 0.025 &&
        controls.target.distanceTo(camTargetLook) < 0.025
      ) {
        camTransitionActive = false;
      }
    }
    controls.update();

    // Update SectionCutaway plane smoothly
    cutawayController.setCutaway(st.cutawayEnabled ? 2.45 : null);
    cutawayController.update(dt, 7.5);

    // Update hinged glass front doors (open when cutaway active, rack selected, or RACK-02 under autonomous swap)
    for (let r = 0; r < RACK_COUNT; r++) {
      const shouldOpen =
        st.cutawayEnabled ||
        st.selectedRackIndex === r ||
        (st.activityPhase === "hot_spare_swap" && r === 2);
      const targetAngle = shouldOpen ? -1.48 : 0.0;
      const alpha = reducedMotion ? 1.0 : dampFactor(6.5, dt);
      rackDoorAngles[r] += (targetAngle - rackDoorAngles[r]) * alpha;
      rackDoorPivots[r].rotation.y = rackDoorAngles[r];
    }

    // Advance Wave 21C Autonomous Robotics first so blade bay coordination stays in exact sync
    const kin = activityDirector.step(dt, {
      isPlaying: st.isPlaying,
      reducedMotion,
    });
    livingWorld.update(kin, st.lightingMode === "SERVICE_BAY");

    // Update all 72 GPU blades: thermal color + smooth slide-out on selected blade
    let selectedBladeObj: GpuBladeTelemetry | null = null;
    for (let i = 0; i < TOTAL_BLADES; i++) {
      const blade = st.replay.blades[i];
      const isSelected = st.selectedBladeId === blade.id;
      const isHovered = hoveredTargetId === blade.id;
      const isActiveRobotSwapBay =
        st.activityPhase === "hot_spare_swap" &&
        blade.rackIndex === 2 &&
        blade.bladeIndex === 11 &&
        (kin.robotHotBladePull > 0.08 || kin.robotColdSpareInsert > 0.08);
      if (isSelected) {
        selectedBladeObj = blade;
      }

      const targetSlide = isActiveRobotSwapBay
        ? 0.0
        : isSelected
          ? 1.18
          : isHovered
            ? 0.24
            : 0.0;
      const slideAlpha = reducedMotion ? 1.0 : dampFactor(8.5, dt);
      bladeSlideZ[i] += (targetSlide - bladeSlideZ[i]) * slideAlpha;

      const rx = RACK_WORLD_XS[blade.rackIndex];
      const by = getBladeWorldY(blade.bladeIndex);
      const bz = 0.06 + bladeSlideZ[i];

      if (isActiveRobotSwapBay && kin.robotColdSpareInsert < 0.72) {
        // Bay B11 is physically extracted on the Blade-Swapper Robot's hydraulic forks
        scratch.mat4A.makeScale(0.001, 0.001, 0.001);
        scratch.mat4A.setPosition(rx, by, bz);
      } else {
        scratch.mat4A.makeTranslation(rx, by, bz);
      }
      bladeInstanced.setMatrixAt(i, scratch.mat4A);

      // Tint chassis vividly in FLIR Thermal-IR or crisp machined aluminum/obsidian in Cryo/Service mode
      if (isActiveRobotSwapBay && kin.robotColdSpareInsert >= 0.72) {
        scratch.colorA.setHex(0x14b886);
      } else if (isThermalIr) {
        evaluateBladeTempColor(blade, true, scratch.colorA);
        scratch.colorA.multiplyScalar(1.35);
      } else if (blade.fault !== "NONE" && !blade.isDrained) {
        const pulse = 0.7 + 0.3 * Math.sin(animTime * 8.0 + i);
        scratch.colorA.setRGB(0.86 * pulse + 0.14, 0.16, 0.34);
      } else if (blade.isHotSpare) {
        scratch.colorA.setHex(0x14b886);
      } else if (isSelected) {
        scratch.colorA.setHex(0x64748b);
      } else {
        scratch.colorA.setHex(st.lightingMode === "SERVICE_BAY" ? 0x8fa0b5 : 0x3b4860);
      }
      bladeInstanced.setColorAt(i, scratch.colorA);

      // Front thermal LED telemetry bar color
      if (isActiveRobotSwapBay && kin.robotColdSpareInsert >= 0.72) {
        scratch.colorB.setHex(0x10b981);
      } else {
        evaluateBladeTempColor(blade, isThermalIr, scratch.colorB);
        if (blade.fault !== "NONE" && !blade.isDrained) {
          const flash = 0.72 + 0.45 * Math.sin(animTime * 9.0);
          scratch.colorB.multiplyScalar(flash);
        }
      }
      if (isActiveRobotSwapBay && kin.robotColdSpareInsert < 0.72) {
        scratch.mat4B.makeScale(0.001, 0.001, 0.001);
        scratch.mat4B.setPosition(rx, by, bz);
      } else {
        scratch.mat4B.makeTranslation(rx, by, bz + (RACK_DEPTH - 0.32) * 0.5 + 0.03);
      }
      bladeLedInstanced.setMatrixAt(i, scratch.mat4B);
      bladeLedInstanced.setColorAt(i, scratch.colorB);
    }
    bladeInstanced.instanceMatrix.needsUpdate = true;
    if (bladeInstanced.instanceColor) bladeInstanced.instanceColor.needsUpdate = true;
    bladeLedInstanced.instanceMatrix.needsUpdate = true;
    if (bladeLedInstanced.instanceColor) bladeLedInstanced.instanceColor.needsUpdate = true;

    // Position Hero Slide-Out GPU Internal Assembly on selected blade
    if (selectedBladeObj && bladeSlideZ[selectedBladeObj.globalIndex] > 0.15) {
      heroDetailGroup.visible = true;
      heroDetailGroup.position.copy(
        scratch.vec3A.set(
          RACK_WORLD_XS[selectedBladeObj.rackIndex],
          getBladeWorldY(selectedBladeObj.bladeIndex),
          0.06 + bladeSlideZ[selectedBladeObj.globalIndex]
        )
      );
      const hbmRatio = selectedBladeObj.hbmUsedGb / Math.max(1, selectedBladeObj.hbmCapacityGb);
      hbmStackMat.emissiveIntensity = 0.65 + hbmRatio * 1.45;
      hbmStackMat.emissive.setHex(
        selectedBladeObj.fault === "HBM_ECC_XID79" ? 0xff1755 : 0x06b6d4
      );
    } else {
      heroDetailGroup.visible = false;
    }

    // Update per-rack floor shader & NVLink backplane shaders
    const rTemps = floorShaderMat.uniforms.uRackTemps.value as THREE.Vector4;
    rTemps.set(
      Math.max(0, Math.min(1, (st.replay.racks[0].maxTempC - 42) / 48)),
      Math.max(0, Math.min(1, (st.replay.racks[1].maxTempC - 42) / 48)),
      Math.max(0, Math.min(1, (st.replay.racks[2].maxTempC - 42) / 48)),
      Math.max(0, Math.min(1, (st.replay.racks[3].maxTempC - 42) / 48))
    );
    floorShaderMat.uniforms.uTime.value = animTime;
    floorShaderMat.uniforms.uFailoverActive.value = st.autoFailoverEnabled ? 1.0 : 0.0;
    const focusRack = st.selectedRackIndex ?? 2;
    (floorShaderMat.uniforms.uSelectedPos.value as THREE.Vector3).set(RACK_WORLD_XS[focusRack], 0, 0);

    for (let r = 0; r < RACK_COUNT; r++) {
      const rack = st.replay.racks[r];
      const hasUnmitigated = rack.activeFaults > 0 && rack.drainedBlades < rack.activeFaults;
      backplaneMaterials[r].uniforms.uTime.value = animTime;
      backplaneMaterials[r].uniforms.uSpeedScale.value = hasUnmitigated ? 0.25 : 1.0;
      backplaneMaterials[r].uniforms.uThermalMode.value = isThermalIr ? 1.0 : 0.0;
      backplaneMaterials[r].uniforms.uFaultIntensity.value = hasUnmitigated ? 1.0 : 0.0;
    }

    // Toggle Collective Optical Topology (Ring vs Double-Binary-Tree vs Hierarchical NVLS)
    const showTree = st.activeAlgo === "DOUBLE_BINARY_TREE" || st.activeAlgo === "HIERARCHICAL_NVLS";
    ringGroup.visible = !showTree;
    treeGroup.visible = showTree;

    // Color flapping optical links crimson in real time
    const links: OpticLinkTelemetry[] = st.replay.opticLinks;
    ringLinkMeshes.forEach((mesh, idx) => {
      const isFlap = links[idx]?.status === "FLAPPING";
      mesh.material = isFlap ? flapAlertRibbonMat : ringRibbonMat;
    });

    const flowTime = animTime * stallDrag;
    updateVolumetricFieldUniforms(ringRibbonMat, flowTime);
    updateVolumetricFieldUniforms(treeARibbonMat, flowTime * 1.15);
    updateVolumetricFieldUniforms(treeBRibbonMat, -flowTime * 1.15);
    updateVolumetricFieldUniforms(bypassRibbonMat, animTime * 1.35);
    updateVolumetricFieldUniforms(flapAlertRibbonMat, animTime * 2.4);

    // Hot-spare bypass arc visibility (also illuminates during Living World Phase 3 Hot-Spare Swap!)
    const isPhaseFailover = st.activityPhase === "hot_spare_swap";
    const showBypass =
      isPhaseFailover ||
      (st.autoFailoverEnabled && (st.replay.activeFaultCount > 0 || st.replay.activeFlapLinkCount > 0));
    bypassArcMesh.visible = showBypass;

    // Fault containment Fresnel barrier cage around worst unmitigated rack (or degraded Rack 2 during Phase 3)
    let worstRackIdx = -1;
    let worstTemp = 0;
    for (const rk of st.replay.racks) {
      const unmit = rk.activeFaults > 0 && rk.drainedBlades < rk.activeFaults;
      if (unmit && rk.maxTempC > worstTemp) {
        worstTemp = rk.maxTempC;
        worstRackIdx = rk.rackIndex;
      }
    }
    if (isPhaseFailover) {
      worstRackIdx = 2;
    }
    if (worstRackIdx >= 0) {
      faultShieldMesh.visible = true;
      faultShieldMesh.position.x = RACK_WORLD_XS[worstRackIdx];
      (faultShieldMat.uniforms.uPrimaryColor.value as THREE.Color).setHex(0xf43f5e);
      (faultShieldMat.uniforms.uAccentColor.value as THREE.Color).setHex(0xf59e0b);
      scratchPulseOrigin[0] = RACK_WORLD_XS[worstRackIdx];
      scratchPulseOpts.pulseRadius = (animTime * 2.2) % 3.4;
      updateVolumetricFieldUniforms(faultShieldMat, animTime, scratchPulseOpts);
    } else if (st.selectedRackIndex !== null) {
      faultShieldMesh.visible = true;
      faultShieldMesh.position.x = RACK_WORLD_XS[st.selectedRackIndex];
      (faultShieldMat.uniforms.uPrimaryColor.value as THREE.Color).setHex(
        showBypass ? 0x10b981 : 0x06b6d4
      );
      (faultShieldMat.uniforms.uAccentColor.value as THREE.Color).setHex(0xf59e0b);
      scratchPulseOrigin[0] = RACK_WORLD_XS[st.selectedRackIndex];
      scratchPulseOpts.pulseRadius = (animTime * 1.5) % 3.2;
      updateVolumetricFieldUniforms(faultShieldMat, animTime, scratchPulseOpts);
    } else {
      faultShieldMesh.visible = false;
    }

    // Advance 28 instanced HDR glowing collective packets along active optical curves
    const packetSpeed = 0.48 * stallDrag;
    for (let i = 0; i < PACKET_COUNT; i++) {
      let curve: THREE.QuadraticBezierCurve3;
      let u = (animTime * packetSpeed + i / PACKET_COUNT) % 1;
      if (showBypass && i >= PACKET_COUNT - 4) {
        curve = bypassCurve;
        u = (animTime * 0.65 + (i - (PACKET_COUNT - 4)) * 0.25) % 1;
        scratch.colorA.setHex(0x34d399);
      } else if (!showTree) {
        const cIdx = i % ringCurves.length;
        curve = ringCurves[cIdx];
        const isFlap = links[cIdx]?.status === "FLAPPING";
        scratch.colorA.setHex(isFlap ? 0xfb7185 : i % 2 === 0 ? 0x67e8f9 : 0xfcd34d);
      } else if (i % 2 === 0) {
        curve = treeACurves[(i >> 1) % treeACurves.length];
        scratch.colorA.setHex(st.activeAlgo === "HIERARCHICAL_NVLS" ? 0x38bdf8 : 0x67e8f9);
      } else {
        curve = treeBCurves[(i >> 1) % treeBCurves.length];
        u = 1 - u;
        scratch.colorA.setHex(0xfcd34d);
      }
      curve.getPoint(u, scratch.vec3B);
      const scale = showBypass && i >= PACKET_COUNT - 4 ? 1.25 : 0.95;
      scratch.mat4A.makeScale(scale, scale, scale);
      scratch.mat4A.setPosition(scratch.vec3B);
      packetInstanced.setMatrixAt(i, scratch.mat4A);
      packetInstanced.setColorAt(i, scratch.colorA);
    }
    packetInstanced.instanceMatrix.needsUpdate = true;
    if (packetInstanced.instanceColor) packetInstanced.instanceColor.needsUpdate = true;

    // Throttled procedural Web Audio telemetry sync (zero work when muted)
    if (audioFoley.isEnabled() && nowMs - lastAudioSyncMs >= 120) {
      lastAudioSyncMs = nowMs;
      let tempSum = 0;
      for (let r = 0; r < st.replay.racks.length; r++) {
        tempSum += st.replay.racks[r].maxTempC;
      }
      const avgRackTemp = st.replay.racks.length > 0 ? tempSum / st.replay.racks.length : 52;
      scratchFoleyTelemetry.rackLoad = Math.max(
        0.2,
        Math.min(1, (avgRackTemp - 36) / 52 + (kin.phase === "ring_allreduce" ? 0.18 : 0))
      );
      scratchFoleyTelemetry.avgTempC = avgRackTemp;
      scratchFoleyTelemetry.droneIntensity = kin.droneScanIntensity;
      scratchFoleyTelemetry.phase = kin.phase;
      scratchFoleyTelemetry.isPlaying = st.isPlaying;
      audioFoley.updateTelemetry(scratchFoleyTelemetry);
    }
  };

  runtime.start((dt) => {
    const now = performance.now();
    updateInstancesAndShaders(dt, now);
    const simWorkMs = Math.max(0.1, performance.now() - now);

    // Throttled 500ms telemetry callback (zero React churn):
    // - On hardware high-gpu: reports exact rolling FPS + frame budget ms.
    // - On balanced-swiftshader: reports honest SW-PACED tier + real JS simulation step ms
    //   instead of misreporting intentional SwiftShader sleep cadence as low FPS.
    fpsFrames += 1;
    fpsAccumMs += runtime.renderTier === "balanced-swiftshader" ? simWorkMs : Math.min(Math.max(dt * 1000, 1), 250);
    if (now - fpsLastStamp >= 500) {
      const avgMs = fpsAccumMs / Math.max(1, fpsFrames);
      if (runtime.renderTier === "balanced-swiftshader") {
        callbacks.onFpsSample?.(60, avgMs, "SW-PACED");
      } else {
        const fps = Math.min(120, Math.round(1000 / Math.max(avgMs, 1)));
        callbacks.onFpsSample?.(fps, avgMs);
      }
      fpsFrames = 0;
      fpsAccumMs = 0;
      fpsLastStamp = now;
    }
  });

  // Render first frame synchronously so telemetry & first paint are instant
  runtime.renderSingleFrame(0.016);

  return {
    syncState(next: SuperPodSceneSyncState) {
      const lightingChanged = next.lightingMode !== liveState.lightingMode;
      const cutawayChanged = next.cutawayEnabled !== liveState.cutawayEnabled;
      const phaseChanged = next.activityPhase !== activityDirector.getPhase();
      liveState = next;
      audioFoley.setExternalPause(Boolean(next.docsOpen));
      activityDirector.setAutoCycle(next.autoCycleActivity);
      if (phaseChanged) {
        activityDirector.setPhase(next.activityPhase, false);
        audioFoley.triggerPhaseCue(next.activityPhase);
      }
      if (lightingChanged) {
        applyLightingMode(next.lightingMode);
      }
      if (cutawayChanged) {
        runtime.invalidateShadows();
      }
      // Update projected pins immediately when selection mutates (hide during cinematic Guided Tour)
      if (guidedTour.isActive()) {
        lastProjectedPins = [];
        callbacks.onHoverChange?.(null, lastProjectedPins);
      } else {
        const w = renderer.domElement.clientWidth || initW;
        const h = renderer.domElement.clientHeight || initH;
        lastProjectedPins = calloutManager.projectVisiblePins(
          buildAnchors(),
          {
            hoveredId: hoveredTargetId,
            selectedId: liveState.selectedBladeId ?? liveState.selectedLinkId,
          },
          camera,
          w,
          h
        );
        callbacks.onHoverChange?.(hoveredTargetId, lastProjectedPins);
      }
    },

    setCameraPreset(preset: CameraPreset, focusBladeId?: string | null) {
      if (guidedTour.isActive()) {
        guidedTour.cancel("preset_change");
      }
      if (preset === "BLADE-MACRO" && focusBladeId) {
        const blade = liveState.replay.blades.find((b) => b.id === focusBladeId);
        if (blade) {
          const rx = RACK_WORLD_XS[blade.rackIndex];
          const by = getBladeWorldY(blade.bladeIndex);
          camTargetPos.set(rx + 1.55, Math.max(1.35, by + 0.55), 4.15);
          camTargetLook.set(rx, by, 0.72);
          camTransitionActive = true;
          return;
        }
      }
      const cfg = CAMERA_PRESETS[preset];
      camTargetPos.copy(cfg.pos);
      camTargetLook.copy(cfg.target);
      camTransitionActive = true;
    },

    toggleGuidedTour() {
      if (guidedTour.isActive()) {
        guidedTour.cancel("toggle_off");
        return false;
      }
      camTransitionActive = false;
      lastTourWallMs = performance.now();
      guidedTour.start(camera.position, controls.target, 0);
      lastProjectedPins = [];
      callbacks.onHoverChange?.(null, lastProjectedPins);
      audioFoley.triggerTourCue();
      return true;
    },

    stopGuidedTour() {
      if (guidedTour.isActive()) {
        guidedTour.cancel("toggle_off");
      }
    },

    toggleAudioFoley() {
      const enabled = audioFoley.toggle();
      callbacks.onAudioStateChange?.(enabled);
      return enabled;
    },

    getProjectedPins() {
      return lastProjectedPins;
    },

    dispose() {
      guidedTour.cancel("disposed");
      audioFoley.dispose();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("wheel", onCanvasWheel);
      reducedMotionQuery.removeEventListener("change", onReducedMotionChange);
      controls.removeEventListener("start", onControlStart);
      livingWorld.dispose();
      controls.dispose();
      renderer.renderLists.dispose();
      runtime.dispose();
    },
  };
}
