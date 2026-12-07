import * as THREE from "three";
import {
  buildGamutHullGeometryData,
  ColorSpaceId,
  GradePipelineResult,
  SPACE_SPECS,
} from "../engine/colorScience";
import { CinemaKinematicsFrame } from "../engines/cinemaActivityDirector";
import {
  createCinemaWallWipeMaterial,
  createDarkroomBiasHaloMaterial,
  createGamutFresnelHullMaterial,
  createProjectorBeamMaterial,
  createTrackballRingMaterial,
} from "./cinemaShaders";
import { DarkroomDiPMREM, DarkroomLightingMode } from "./darkroomPmrem";
import {
  buildLivingCinemaActors,
  LivingCinemaActorsHandles,
} from "./livingCinemaActors";
import {
  createArchitecturalWoodPbr,
  createBrushedMetalPbr,
  createDarkroomConcretePbr,
  createOpticalBreadboardPbr,
  DisposableRegistry,
  normalizeBoxUvs,
} from "./proceduralPbrFoundry";

export type DiCameraPresetId = "DUAL_HERO" | "WALL_WIPE" | "GAMUT_MACRO" | "LUT_WARP";

export interface DiLayerVisibility {
  sRGB: boolean;
  DisplayP3: boolean;
  Rec2020: boolean;
  ACEScg: boolean;
  lattice: boolean;
  patches: boolean;
  projectorBeam: boolean;
}

export const DI_CAMERA_PRESETS: Record<
  DiCameraPresetId,
  { pos: readonly [number, number, number]; target: readonly [number, number, number] }
> = {
  // Clean 58/42 Side-by-Side DI Stage: 4K Curved Wall left 58%, Fresnel OKLab Gamut Plinth right 42%, Living Colorist & Console foreground
  DUAL_HERO: { pos: [0.35, 2.42, 6.52], target: [0.22, 1.88, -1.05] },
  WALL_WIPE: { pos: [-1.85, 2.34, 2.45], target: [-1.95, 2.28, -1.65] },
  GAMUT_MACRO: { pos: [4.65, 2.75, 2.35], target: [2.72, 2.15, -0.58] },
  LUT_WARP: { pos: [1.35, 3.62, 1.85], target: [2.72, 2.15, -0.58] },
};

export interface DiTheaterSceneHandles {
  readonly pmrem: DarkroomDiPMREM;
  readonly keyLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly wallMesh: THREE.Mesh;
  readonly wallMaterial: THREE.ShaderMaterial;
  readonly biasHaloMaterial: THREE.ShaderMaterial;
  readonly projectorBeamMesh: THREE.Mesh;
  readonly projectorBeamMaterial: THREE.ShaderMaterial;
  readonly trackballRingMats: readonly [THREE.ShaderMaterial, THREE.ShaderMaterial, THREE.ShaderMaterial];
  readonly trackballMeshes: readonly [THREE.Mesh, THREE.Mesh, THREE.Mesh];
  readonly gamutTurntable: THREE.Group;
  readonly hullMeshes: Record<ColorSpaceId, THREE.Mesh>;
  readonly hullMaterials: Record<ColorSpaceId, THREE.ShaderMaterial>;
  readonly latticeInstanced: THREE.InstancedMesh;
  readonly latticeLines: THREE.LineSegments;
  readonly latticeGroup: THREE.Group;
  readonly patchInstanced: THREE.InstancedMesh;
  readonly patchShiftLines: THREE.LineSegments;
  readonly patchGroup: THREE.Group;
  readonly livingActors: LivingCinemaActorsHandles;
  syncGradeState(
    pipeline: GradePipelineResult,
    wipeX: number,
    halation: number,
    filmGrain: number,
    selectedPatchIdx: number,
    lightingMode: DarkroomLightingMode,
    layers: DiLayerVisibility,
    renderer: THREE.WebGLRenderer,
  ): void;
  updateAnimatedUniforms(
    elapsedSec: number,
    dt: number,
    turntableActive: boolean,
    motionScale: number,
    kinematics?: CinemaKinematicsFrame,
  ): void;
  dispose(): void;
}

function createCurvedScreenGeometry(
  width: number,
  height: number,
  radius: number,
  segX = 40,
  segY = 16,
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const theta = x / radius;
    const cx = Math.sin(theta) * radius;
    const cz = radius - Math.cos(theta) * radius;
    pos.setXYZ(i, cx, pos.getY(i), cz);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCurvedBezelFrame(width: number, height: number, radius: number, thickness = 0.12): THREE.BufferGeometry {
  const outer = createCurvedScreenGeometry(width + thickness * 2, height + thickness * 2, radius + 0.08, 36, 12);
  outer.translate(0, 0, -0.055);
  return outer;
}

export function buildDiTheaterScene(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  registry: DisposableRegistry,
  isSwiftShader: boolean,
): DiTheaterSceneHandles {
  scene.background = new THREE.Color("#141518");
  scene.fog = new THREE.FogExp2("#141518", 0.032);

  // 1. Pre-baked Dual-Mode Darkroom DI PMREM IBL (D65 6500K Mastering + Kodak 3200K Tungsten Print)
  const pmrem = new DarkroomDiPMREM(renderer);

  // 2. Five Procedural PBR Texture Stacks (18 unique DataTextures + 1 PMREM = 19 PBR textures!)
  const texSize = 256;
  const concretePbr = createDarkroomConcretePbr({ size: texSize, repeatX: 5, repeatY: 4, registry });
  const woodPbr = createArchitecturalWoodPbr({ size: texSize, preset: "walnut-slat", repeatX: 1, repeatY: 2, registry });
  const obsidianMetalPbr = createBrushedMetalPbr({ size: texSize, preset: "anodized-obsidian", repeatX: 2, repeatY: 2, registry });
  const bronzeMetalPbr = createBrushedMetalPbr({ size: texSize, preset: "fluted-bronze", repeatX: 3, repeatY: 1, registry });
  const breadboardPbr = createOpticalBreadboardPbr({ size: texSize, repeatX: 3, repeatY: 3, registry });

  const floorMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: concretePbr.map,
      normalMap: concretePbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: concretePbr.roughnessMap,
      roughness: 0.78,
      metalness: 0.14,
    }),
  );

  const woodSlatMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: woodPbr.map,
      normalMap: woodPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: woodPbr.roughnessMap,
      roughness: 0.62,
      metalness: 0.06,
    }),
  );

  const obsidianMetalMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: obsidianMetalPbr.map,
      normalMap: obsidianMetalPbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: obsidianMetalPbr.roughnessMap,
      metalnessMap: obsidianMetalPbr.metalnessMap,
      roughness: 0.38,
      metalness: 0.85,
    }),
  );

  const bronzeMetalMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: bronzeMetalPbr.map,
      normalMap: bronzeMetalPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: bronzeMetalPbr.roughnessMap,
      metalnessMap: bronzeMetalPbr.metalnessMap,
      roughness: 0.3,
      metalness: 0.92,
    }),
  );

  const breadboardMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: breadboardPbr.map,
      normalMap: breadboardPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: breadboardPbr.roughnessMap,
      metalnessMap: breadboardPbr.metalnessMap,
      roughness: 0.42,
      metalness: 0.82,
    }),
  );

  const acousticFeltMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#16171a",
      roughness: 0.94,
      metalness: 0.04,
    }),
  );

  const lightbarEmissiveMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#e6f0ff",
      emissive: new THREE.Color("#c8dfff"),
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  // 3. Controlled Darkroom Studio Lighting Rig (Rule 10: zero PointLights on SwiftShader!)
  const hemiLight = new THREE.HemisphereLight("#b6c6dc", "#1a191b", 0.72);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight("#edf4ff", 2.35);
  keyLight.position.set(5.5, 9.2, 6.4);
  keyLight.castShadow = true;
  const shadowSize = isSwiftShader ? 512 : 1024;
  keyLight.shadow.mapSize.set(shadowSize, shadowSize);
  keyLight.shadow.camera.near = 1.0;
  keyLight.shadow.camera.far = 26.0;
  keyLight.shadow.camera.left = -8.5;
  keyLight.shadow.camera.right = 8.5;
  keyLight.shadow.camera.top = 7.5;
  keyLight.shadow.camera.bottom = -3.5;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  pmrem.applyToScene(scene, "d65-mastering", keyLight, hemiLight, renderer);

  // 4. Sculpted Hollywood DI Darkroom Architectural Enclosure
  const roomGroup = new THREE.Group();
  scene.add(roomGroup);

  const floorGeo = registry.track(new THREE.PlaneGeometry(24, 18, 1, 1));
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  roomGroup.add(floorMesh);

  const stripGeo = registry.track(new THREE.BoxGeometry(10.8, 0.015, 0.06));
  const stripFront = new THREE.Mesh(stripGeo, bronzeMetalMat);
  stripFront.position.set(0.3, 0.008, 0.65);
  const stripRear = new THREE.Mesh(stripGeo, bronzeMetalMat);
  stripRear.position.set(0.3, 0.008, -2.55);
  roomGroup.add(stripFront, stripRear);

  const rearWallGeo = registry.track(new THREE.BoxGeometry(16.5, 6.4, 0.25));
  const rearWall = new THREE.Mesh(rearWallGeo, acousticFeltMat);
  rearWall.position.set(0.4, 3.2, -3.25);
  rearWall.receiveShadow = true;
  roomGroup.add(rearWall);

  const sideWallGeo = registry.track(new THREE.BoxGeometry(0.24, 6.4, 10.5));
  const leftWing = new THREE.Mesh(sideWallGeo, acousticFeltMat);
  leftWing.position.set(-7.6, 3.2, 1.4);
  const rightWing = new THREE.Mesh(sideWallGeo, acousticFeltMat);
  rightWing.position.set(8.3, 3.2, 1.4);
  roomGroup.add(leftWing, rightWing);

  // Instanced Vertical Smoked-Walnut Acoustic Slats across Rear Wall (1 draw call!)
  const slatCount = 52;
  const slatGeo = registry.track(new THREE.BoxGeometry(0.11, 5.8, 0.14));
  normalizeBoxUvs(slatGeo, 1.6);
  const slatInstanced = new THREE.InstancedMesh(slatGeo, woodSlatMat, slatCount);
  slatInstanced.castShadow = false;
  slatInstanced.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < slatCount; i++) {
    const t = i / (slatCount - 1);
    const sx = -7.2 + t * 15.1;
    dummy.position.set(sx, 3.05, -3.08);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    slatInstanced.setMatrixAt(i, dummy.matrix);
  }
  slatInstanced.instanceMatrix.needsUpdate = true;
  roomGroup.add(slatInstanced);

  const ceilingGeo = registry.track(new THREE.BoxGeometry(16.6, 0.24, 11.0));
  const ceiling = new THREE.Mesh(ceilingGeo, acousticFeltMat);
  ceiling.position.set(0.4, 6.15, 0.8);
  roomGroup.add(ceiling);

  const trussGeo = registry.track(new THREE.BoxGeometry(11.4, 0.16, 0.22));
  const trussA = new THREE.Mesh(trussGeo, obsidianMetalMat);
  trussA.position.set(0.3, 5.82, -0.6);
  const trussB = new THREE.Mesh(trussGeo, obsidianMetalMat);
  trussB.position.set(0.3, 5.82, 2.0);
  roomGroup.add(trussA, trussB);

  const soffitGeo = registry.track(new THREE.BoxGeometry(3.8, 0.045, 0.14));
  const soffitLeft = new THREE.Mesh(soffitGeo, lightbarEmissiveMat);
  soffitLeft.position.set(-2.1, 5.72, -0.6);
  const soffitRight = new THREE.Mesh(soffitGeo, lightbarEmissiveMat);
  soffitRight.position.set(2.7, 5.72, -0.6);
  roomGroup.add(soffitLeft, soffitRight);

  // 5. Overhead 35mm / 4K Laser DI Reference Projector (Bolted onto Ceiling Truss per Rule 4!)
  const projectorGroup = new THREE.Group();
  projectorGroup.position.set(-1.95, 5.38, 2.0);
  roomGroup.add(projectorGroup);

  const pylonGeo = registry.track(new THREE.CylinderGeometry(0.08, 0.11, 0.48, 16));
  const pylonMesh = new THREE.Mesh(pylonGeo, obsidianMetalMat);
  pylonMesh.position.set(0, 0.24, 0);
  projectorGroup.add(pylonMesh);

  const projBodyGeo = registry.track(new THREE.BoxGeometry(0.76, 0.34, 0.92));
  normalizeBoxUvs(projBodyGeo, 0.9);
  const projBody = new THREE.Mesh(projBodyGeo, obsidianMetalMat);
  projBody.position.set(0, -0.05, 0);
  projectorGroup.add(projBody);

  const lensPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.14, 0.0),
    new THREE.Vector2(0.145, 0.12),
    new THREE.Vector2(0.165, 0.16),
    new THREE.Vector2(0.165, 0.29),
    new THREE.Vector2(0.135, 0.33),
    new THREE.Vector2(0.115, 0.33),
    new THREE.Vector2(0.115, 0.26),
  ];
  const lensGeo = registry.track(new THREE.LatheGeometry(lensPts, 28));
  const lensMesh = new THREE.Mesh(lensGeo, bronzeMetalMat);
  lensMesh.rotation.x = -Math.PI / 2 - 0.56;
  lensMesh.position.set(0, -0.1, -0.42);
  projectorGroup.add(lensMesh);

  // Volumetric Projector Light Cone (Custom Shader #3: OpticalFilmGateProjectionGLSL)
  const beamGeo = registry.track(new THREE.CylinderGeometry(0.12, 1.55, 4.45, 28, 1, true));
  const projectorBeamMaterial = registry.track(createProjectorBeamMaterial());
  const projectorBeamMesh = new THREE.Mesh(beamGeo, projectorBeamMaterial);
  projectorBeamMesh.position.set(-1.95, 3.76, 0.22);
  projectorBeamMesh.rotation.x = 0.88;
  scene.add(projectorBeamMesh);

  // 6. LEFT 58% HERO SUBJECT — Curved 4K HDR Mastering Reference Cinema Wall + Bias Halo
  const wallGroup = new THREE.Group();
  wallGroup.position.set(-1.95, 2.34, -1.78);
  wallGroup.rotation.y = 0.14;
  scene.add(wallGroup);

  const biasGeo = registry.track(new THREE.PlaneGeometry(7.2, 4.4));
  const biasHaloMaterial = registry.track(createDarkroomBiasHaloMaterial());
  const biasHaloMesh = new THREE.Mesh(biasGeo, biasHaloMaterial);
  biasHaloMesh.position.set(0, 0, -0.32);
  wallGroup.add(biasHaloMesh);

  const wallW = 5.15;
  const wallH = 2.95;
  const wallRadius = 11.5;

  const bezelGeo = registry.track(createCurvedBezelFrame(wallW, wallH, wallRadius, 0.13));
  const bezelMesh = new THREE.Mesh(bezelGeo, obsidianMetalMat);
  bezelMesh.castShadow = true;
  bezelMesh.receiveShadow = true;
  wallGroup.add(bezelMesh);

  const trimRailGeo = registry.track(new THREE.BoxGeometry(wallW + 0.18, 0.045, 0.08));
  const topTrim = new THREE.Mesh(trimRailGeo, bronzeMetalMat);
  topTrim.position.set(0, wallH * 0.5 + 0.13, 0.02);
  const botTrim = new THREE.Mesh(trimRailGeo, bronzeMetalMat);
  botTrim.position.set(0, -wallH * 0.5 - 0.13, 0.02);
  wallGroup.add(topTrim, botTrim);

  const wallLegGeo = registry.track(new THREE.BoxGeometry(0.22, 0.82, 0.34));
  normalizeBoxUvs(wallLegGeo, 0.8);
  const wallLegL = new THREE.Mesh(wallLegGeo, obsidianMetalMat);
  wallLegL.position.set(-1.65, -wallH * 0.5 - 0.52, -0.05);
  wallLegL.castShadow = true;
  const wallLegR = new THREE.Mesh(wallLegGeo, obsidianMetalMat);
  wallLegR.position.set(1.65, -wallH * 0.5 - 0.52, -0.05);
  wallLegR.castShadow = true;
  const wallBaseGeo = registry.track(new THREE.BoxGeometry(4.4, 0.14, 0.72));
  normalizeBoxUvs(wallBaseGeo, 1.0);
  const wallBase = new THREE.Mesh(wallBaseGeo, obsidianMetalMat);
  wallBase.position.set(0, -2.27, -0.04);
  wallBase.receiveShadow = true;
  wallGroup.add(wallLegL, wallLegR, wallBase);

  const screenGeo = registry.track(createCurvedScreenGeometry(wallW, wallH, wallRadius, 40, 16));
  const wallMaterial = registry.track(createCinemaWallWipeMaterial());
  const wallMesh = new THREE.Mesh(screenGeo, wallMaterial);
  wallMesh.position.set(0, 0, 0.02);
  wallMesh.name = "cinema-wall-4k";
  wallGroup.add(wallMesh);

  // 7. RIGHT 42% HERO SUBJECT — Sculpted Optical Calibration Plinth + Fresnel 3D OKLab Gamut + 9x9x9 LUT Lattice
  const plinthCenterX = 2.72;
  const plinthCenterZ = -0.58;
  const plinthRoot = new THREE.Group();
  plinthRoot.position.set(plinthCenterX, 0, plinthCenterZ);
  scene.add(plinthRoot);

  const plinthProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.62, 0.0),
    new THREE.Vector2(1.58, 0.11),
    new THREE.Vector2(1.42, 0.16),
    new THREE.Vector2(1.36, 0.56),
    new THREE.Vector2(1.48, 0.64),
    new THREE.Vector2(1.48, 0.76),
    new THREE.Vector2(0.0, 0.76),
  ];
  const plinthGeo = registry.track(new THREE.LatheGeometry(plinthProfile, 48));
  normalizeBoxUvs(plinthGeo, 1.2);
  const plinthBody = new THREE.Mesh(plinthGeo, obsidianMetalMat);
  plinthBody.castShadow = true;
  plinthBody.receiveShadow = true;
  plinthRoot.add(plinthBody);

  const plinthDeckGeo = registry.track(new THREE.CylinderGeometry(1.42, 1.44, 0.04, 48));
  const plinthDeck = new THREE.Mesh(plinthDeckGeo, breadboardMat);
  plinthDeck.position.set(0, 0.78, 0);
  plinthDeck.receiveShadow = true;
  plinthRoot.add(plinthDeck);

  const collarGeo = registry.track(new THREE.TorusGeometry(1.46, 0.036, 14, 64));
  const collarMesh = new THREE.Mesh(collarGeo, bronzeMetalMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.set(0, 0.75, 0);
  plinthRoot.add(collarMesh);

  // Rule 4 Grounding: Machined bronze optical collet + vertical calibration spindle bolting OKLab Gamut to plinth deck
  const colletGeo = registry.track(new THREE.CylinderGeometry(0.11, 0.16, 0.14, 24));
  const colletMesh = new THREE.Mesh(colletGeo, bronzeMetalMat);
  colletMesh.position.set(0, 0.85, 0);
  const spindleGeo = registry.track(new THREE.CylinderGeometry(0.018, 0.024, 0.34, 16));
  const spindleMesh = new THREE.Mesh(spindleGeo, obsidianMetalMat);
  spindleMesh.position.set(0, 1.02, 0);
  plinthRoot.add(colletMesh, spindleMesh);

  const contactGeo = registry.track(new THREE.CircleGeometry(1.88, 36));
  const contactMat = registry.track(
    new THREE.MeshBasicMaterial({ color: "#07080a", transparent: true, opacity: 0.45, depthWrite: false }),
  );
  const contactDisc = new THREE.Mesh(contactGeo, contactMat);
  contactDisc.rotation.x = -Math.PI / 2;
  contactDisc.position.set(0, 0.005, 0);
  plinthRoot.add(contactDisc);

  const gamutTurntable = new THREE.Group();
  gamutTurntable.position.set(0, 2.18, 0);
  gamutTurntable.scale.setScalar(0.84);
  plinthRoot.add(gamutTurntable);

  const spineGeo = registry.track(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.48, 0),
      new THREE.Vector3(0, 1.48, 0),
    ]),
  );
  const spineMat = registry.track(
    new THREE.LineBasicMaterial({ color: "#d1d5db", transparent: true, opacity: 0.55 }),
  );
  gamutTurntable.add(new THREE.Line(spineGeo, spineMat));

  // 4 Translucent Optical Glass Fresnel OKLab Gamut Hulls (Custom Shader #2: GamutFresnelHullGLSL)
  const hullStyle: Record<ColorSpaceId, { hex: string; opacity: number; rim: number }> = {
    sRGB: { hex: "#e5e7eb", opacity: 0.16, rim: 2.2 },
    DisplayP3: { hex: "#ec4899", opacity: 0.2, rim: 2.4 },
    Rec2020: { hex: "#06b6d4", opacity: 0.22, rim: 2.6 },
    ACEScg: { hex: "#f59e0b", opacity: 0.26, rim: 2.8 },
  };
  const hullMeshes = {} as Record<ColorSpaceId, THREE.Mesh>;
  const hullMaterials = {} as Record<ColorSpaceId, THREE.ShaderMaterial>;

  for (const sp of ["sRGB", "DisplayP3", "Rec2020", "ACEScg"] as ColorSpaceId[]) {
    const { positions, colors } = buildGamutHullGeometryData(sp, 10);
    const geo = registry.track(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const st = hullStyle[sp];
    const mat = registry.track(createGamutFresnelHullMaterial(st.hex, st.opacity, st.rim));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = sp === "ACEScg" ? 4 : sp === "Rec2020" ? 3 : sp === "DisplayP3" ? 2 : 1;
    hullMeshes[sp] = mesh;
    hullMaterials[sp] = mat;
    gamutTurntable.add(mesh);
  }

  // Live-Deforming 9x9x9 3D LUT Lattice: 1 InstancedMesh (729 spheres) + 1 LineSegments cage
  const latticeGroup = new THREE.Group();
  gamutTurntable.add(latticeGroup);

  const gridN = 9;
  const nodeCount = gridN * gridN * gridN;
  const nodeGeo = registry.track(new THREE.IcosahedronGeometry(0.038, 0));
  const nodeMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.28,
      metalness: 0.15,
    }),
  );
  const latticeInstanced = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
  latticeInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const initCol = new THREE.Color("#888888");
  for (let i = 0; i < nodeCount; i++) {
    latticeInstanced.setColorAt(i, initCol);
  }
  if (latticeInstanced.instanceColor) {
    latticeInstanced.instanceColor.needsUpdate = true;
  }
  latticeGroup.add(latticeInstanced);

  const edgeVertCount = 3 * (gridN - 1) * gridN * gridN * 2;
  const edgePosArr = new Float32Array(edgeVertCount * 3);
  const edgeColArr = new Float32Array(edgeVertCount * 3);
  const edgeGeo = registry.track(new THREE.BufferGeometry());
  edgeGeo.setAttribute("position", new THREE.BufferAttribute(edgePosArr, 3));
  edgeGeo.setAttribute("color", new THREE.BufferAttribute(edgeColArr, 3));
  const edgeMat = registry.track(
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.26 }),
  );
  const latticeLines = new THREE.LineSegments(edgeGeo, edgeMat);
  latticeGroup.add(latticeLines);

  // 24 MacBeth ColorChecker 3D Beacons (1 InstancedMesh) + Displacement Vectors (1 LineSegments)
  const patchGroup = new THREE.Group();
  gamutTurntable.add(patchGroup);

  const patchGeo = registry.track(new THREE.SphereGeometry(0.056, 14, 10));
  const patchMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.22,
      metalness: 0.1,
    }),
  );
  const patchInstanced = new THREE.InstancedMesh(patchGeo, patchMat, 24);
  patchInstanced.name = "macbeth-beacons";
  for (let i = 0; i < 24; i++) {
    patchInstanced.setColorAt(i, initCol);
  }
  if (patchInstanced.instanceColor) {
    patchInstanced.instanceColor.needsUpdate = true;
  }
  patchGroup.add(patchInstanced);

  const patchLinePos = new Float32Array(24 * 2 * 3);
  const patchLineGeo = registry.track(new THREE.BufferGeometry());
  patchLineGeo.setAttribute("position", new THREE.BufferAttribute(patchLinePos, 3));
  const patchLineMat = registry.track(
    new THREE.LineBasicMaterial({ color: "#f59e0b", transparent: true, opacity: 0.85 }),
  );
  const patchShiftLines = new THREE.LineSegments(patchLineGeo, patchLineMat);
  patchGroup.add(patchShiftLines);

  // 8. FOREGROUND PHYSICAL DI GRADING CONSOLE DESK + 3 SCULPTED TRACKBALLS & RINGS
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(0.06, 0, 2.36);
  scene.add(consoleGroup);

  const deskLegGeo = registry.track(new THREE.BoxGeometry(0.32, 0.72, 0.84));
  normalizeBoxUvs(deskLegGeo, 0.8);
  const deskLegL = new THREE.Mesh(deskLegGeo, obsidianMetalMat);
  deskLegL.position.set(-1.55, 0.36, 0);
  deskLegL.castShadow = true;
  const deskLegR = new THREE.Mesh(deskLegGeo, obsidianMetalMat);
  deskLegR.position.set(1.55, 0.36, 0);
  deskLegR.castShadow = true;
  consoleGroup.add(deskLegL, deskLegR);

  const deskTopGeo = registry.track(new THREE.BoxGeometry(3.85, 0.1, 0.96));
  normalizeBoxUvs(deskTopGeo, 1.2);
  const deskTop = new THREE.Mesh(deskTopGeo, obsidianMetalMat);
  deskTop.position.set(0, 0.76, 0);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  consoleGroup.add(deskTop);

  const deckGeo = registry.track(new THREE.BoxGeometry(3.52, 0.04, 0.76));
  const deckPlate = new THREE.Mesh(deckGeo, breadboardMat);
  deckPlate.position.set(0, 0.83, -0.02);
  deckPlate.rotation.x = 0.08;
  consoleGroup.add(deckPlate);

  const wristGeo = registry.track(new THREE.BoxGeometry(3.75, 0.075, 0.14));
  normalizeBoxUvs(wristGeo, 1.1);
  const wristRest = new THREE.Mesh(wristGeo, woodSlatMat);
  wristRest.position.set(0, 0.835, 0.41);
  consoleGroup.add(wristRest);

  const ringProfile = [
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.25, 0.045),
    new THREE.Vector2(0.21, 0.06),
    new THREE.Vector2(0.17, 0.042),
  ];
  const outerRingGeo = registry.track(new THREE.LatheGeometry(ringProfile, 32));
  const ballGeo = registry.track(new THREE.SphereGeometry(0.155, 24, 18));
  const glowCollarGeo = registry.track(new THREE.TorusGeometry(0.215, 0.014, 10, 36));

  const ballMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#c7cbd1",
      roughness: 0.18,
      metalness: 0.72,
    }),
  );

  const trackballRingMats: [THREE.ShaderMaterial, THREE.ShaderMaterial, THREE.ShaderMaterial] = [
    registry.track(createTrackballRingMaterial("#38bdf8")),
    registry.track(createTrackballRingMaterial("#f59e0b")),
    registry.track(createTrackballRingMaterial("#f97316")),
  ];
  const trackballMeshes: THREE.Mesh[] = [];
  const ballPositionsX = [-0.86, 0.0, 0.86];
  const ballNames = ["trackball-lift", "trackball-gamma", "trackball-gain"];

  for (let i = 0; i < 3; i++) {
    const bx = ballPositionsX[i];
    const wheelRing = new THREE.Mesh(outerRingGeo, bronzeMetalMat);
    wheelRing.position.set(bx, 0.84, 0.04);
    wheelRing.rotation.x = 0.08;
    consoleGroup.add(wheelRing);

    const glowCollar = new THREE.Mesh(glowCollarGeo, trackballRingMats[i]);
    glowCollar.position.set(bx, 0.895, 0.04);
    glowCollar.rotation.x = Math.PI / 2 + 0.08;
    consoleGroup.add(glowCollar);

    const ball = new THREE.Mesh(ballGeo, ballMat);
    ball.position.set(bx, 0.915, 0.04);
    ball.name = ballNames[i];
    ball.castShadow = true;
    consoleGroup.add(ball);
    trackballMeshes.push(ball);
  }

  const knobGeo = registry.track(new THREE.CylinderGeometry(0.042, 0.048, 0.075, 18));
  const knobInstanced = new THREE.InstancedMesh(knobGeo, bronzeMetalMat, 12);
  for (let i = 0; i < 12; i++) {
    const kx = -1.48 + i * 0.27;
    dummy.position.set(kx, 0.885, -0.29);
    dummy.rotation.set(0.08, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    knobInstanced.setMatrixAt(i, dummy.matrix);
  }
  knobInstanced.instanceMatrix.needsUpdate = true;
  consoleGroup.add(knobInstanced);

  const keyGeo = registry.track(new THREE.BoxGeometry(0.062, 0.025, 0.048));
  const keyMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: "#22252b",
      emissive: new THREE.Color("#f59e0b"),
      emissiveIntensity: 0.22,
      roughness: 0.45,
      metalness: 0.3,
    }),
  );
  const keyInstanced = new THREE.InstancedMesh(keyGeo, keyMat, 24);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 12; c++) {
      const idx = r * 12 + c;
      dummy.position.set(-1.42 + c * 0.258, 0.865 - r * 0.005, -0.17 + r * 0.075);
      dummy.rotation.set(0.08, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      keyInstanced.setMatrixAt(idx, dummy.matrix);
    }
  }
  keyInstanced.instanceMatrix.needsUpdate = true;
  consoleGroup.add(keyInstanced);

  // 9. WAVE 18 LIVING WORLD ACTORS (Master Colorist, Dual-Laser Prisms/Wave, Calibration Probe Drone, Dolby Vision Seal)
  const livingActors = buildLivingCinemaActors({
    scene,
    consoleGroup,
    roomGroup,
    obsidianMetalMat,
    bronzeMetalMat,
    woodSlatMat,
    registry,
  });

  // Pre-allocated scratch buffers outside rAF
  const tmpDummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const nodeStudioPositions = new Float32Array(nodeCount * 3);
  const nodeStudioColors = new Float32Array(nodeCount * 3);

  const toStudio = (ok: readonly [number, number, number]): [number, number, number] => [
    ok[1] * 3.85,
    (ok[0] - 0.5) * 2.55,
    ok[2] * 3.85,
  ];

  const syncGradeState = (
    pipeline: GradePipelineResult,
    wipeX: number,
    halation: number,
    filmGrain: number,
    selectedPatchIdx: number,
    lightingMode: DarkroomLightingMode,
    layers: DiLayerVisibility,
    activeRenderer: THREE.WebGLRenderer,
  ): void => {
    pmrem.applyToScene(scene, lightingMode, keyLight, hemiLight, activeRenderer);
    const bgColor = scene.background instanceof THREE.Color ? scene.background : null;
    if (lightingMode === "d65-mastering") {
      bgColor?.set("#141518");
      if (scene.fog instanceof THREE.FogExp2) scene.fog.color.set("#141518");
      biasHaloMaterial.uniforms.uBiasColor.value.set("#bcd2ea");
      biasHaloMaterial.uniforms.uIntensity.value = 0.56;
      projectorBeamMaterial.uniforms.uBeamColor.value.set("#b8d9ff");
      projectorBeamMaterial.uniforms.uIntensity.value = 0.14;
    } else {
      bgColor?.set("#1e1510");
      if (scene.fog instanceof THREE.FogExp2) scene.fog.color.set("#1e1510");
      biasHaloMaterial.uniforms.uBiasColor.value.set("#ff9f43");
      biasHaloMaterial.uniforms.uIntensity.value = 0.92;
      projectorBeamMaterial.uniforms.uBeamColor.value.set("#ffc67a");
      projectorBeamMaterial.uniforms.uIntensity.value = 0.22;
    }

    wallMaterial.uniforms.uWipeX.value = wipeX;
    wallMaterial.uniforms.uCdlSlope.value.set(...pipeline.cdlSlope);
    wallMaterial.uniforms.uCdlOffset.value.set(...pipeline.cdlOffset);
    wallMaterial.uniforms.uCdlPower.value.set(...pipeline.cdlPower);
    wallMaterial.uniforms.uCdlSat.value = pipeline.cdlSaturation;
    wallMaterial.uniforms.uHalation.value = halation;
    wallMaterial.uniforms.uFilmGrain.value = filmGrain;
    wallMaterial.uniforms.uTargetMode.value =
      pipeline.grade.targetDisplay === "SDR_100"
        ? 0.0
        : pipeline.grade.targetDisplay === "HDR_PQ_1000"
          ? 1.0
          : 2.0;
    wallMaterial.uniforms.uSelectedPatch.value = selectedPatchIdx;

    const [lr, lg, lb] = pipeline.grade.lift;
    const [gr, gg, gb] = pipeline.grade.gamma;
    const [hr, hg, hb] = pipeline.grade.gain;
    trackballRingMats[0].uniforms.uRingColor.value.setRGB(
      Math.min(1, Math.max(0.15, 0.32 + lr * 2.4)),
      Math.min(1, Math.max(0.15, 0.68 + lg * 2.4)),
      Math.min(1, Math.max(0.2, 0.92 + lb * 2.4)),
    );
    trackballRingMats[1].uniforms.uRingColor.value.setRGB(
      Math.min(1, Math.max(0.2, 0.92 + (gr - 1) * 1.4)),
      Math.min(1, Math.max(0.2, 0.62 + (gg - 1) * 1.4)),
      Math.min(1, Math.max(0.12, 0.14 + (gb - 1) * 1.4)),
    );
    trackballRingMats[2].uniforms.uRingColor.value.setRGB(
      Math.min(1, Math.max(0.2, 0.94 + (hr - 1) * 1.2)),
      Math.min(1, Math.max(0.2, 0.56 + (hg - 1) * 1.2)),
      Math.min(1, Math.max(0.12, 0.22 + (hb - 1) * 1.2)),
    );

    hullMeshes.sRGB.visible = layers.sRGB;
    hullMeshes.DisplayP3.visible = layers.DisplayP3;
    hullMeshes.Rec2020.visible = layers.Rec2020;
    hullMeshes.ACEScg.visible = layers.ACEScg;
    for (const sp of ["sRGB", "DisplayP3", "Rec2020", "ACEScg"] as ColorSpaceId[]) {
      hullMaterials[sp].uniforms.uHighlight.value = sp === pipeline.grade.workingSpace ? 1.0 : 0.0;
    }
    latticeGroup.visible = layers.lattice;
    patchGroup.visible = layers.patches;
    projectorBeamMesh.visible = layers.projectorBeam;
    livingActors.setProjectorBeamVisible(layers.projectorBeam);

    if (pipeline.lattice.length === nodeCount) {
      for (let i = 0; i < nodeCount; i++) {
        const v = pipeline.lattice[i];
        const [sx, sy, sz] = toStudio(v.oklabPos);
        const o = i * 3;
        nodeStudioPositions[o] = sx;
        nodeStudioPositions[o + 1] = sy;
        nodeStudioPositions[o + 2] = sz;
        const r = Math.min(1, v.previewSrgb[0] * 1.08 + 0.05);
        const g = Math.min(1, v.previewSrgb[1] * 1.08 + 0.05);
        const b = Math.min(1, v.previewSrgb[2] * 1.08 + 0.05);
        nodeStudioColors[o] = r;
        nodeStudioColors[o + 1] = g;
        nodeStudioColors[o + 2] = b;

        tmpDummy.position.set(sx, sy, sz);
        tmpDummy.rotation.set(0, 0, 0);
        const sc = v.outOfGamut ? 1.22 : 0.92;
        tmpDummy.scale.set(sc, sc, sc);
        tmpDummy.updateMatrix();
        latticeInstanced.setMatrixAt(i, tmpDummy.matrix);
        tmpColor.setRGB(r, g, b);
        latticeInstanced.setColorAt(i, tmpColor);
      }
      latticeInstanced.instanceMatrix.needsUpdate = true;
      if (latticeInstanced.instanceColor) {
        latticeInstanced.instanceColor.needsUpdate = true;
      }

      const ePos = (latticeLines.geometry.getAttribute("position") as THREE.BufferAttribute).array as Float32Array;
      const eCol = (latticeLines.geometry.getAttribute("color") as THREE.BufferAttribute).array as Float32Array;
      let ptr = 0;
      const pushEdge = (i1: number, i2: number) => {
        const o1 = i1 * 3;
        const o2 = i2 * 3;
        ePos[ptr] = nodeStudioPositions[o1];
        ePos[ptr + 1] = nodeStudioPositions[o1 + 1];
        ePos[ptr + 2] = nodeStudioPositions[o1 + 2];
        eCol[ptr] = nodeStudioColors[o1];
        eCol[ptr + 1] = nodeStudioColors[o1 + 1];
        eCol[ptr + 2] = nodeStudioColors[o1 + 2];
        ptr += 3;
        ePos[ptr] = nodeStudioPositions[o2];
        ePos[ptr + 1] = nodeStudioPositions[o2 + 1];
        ePos[ptr + 2] = nodeStudioPositions[o2 + 2];
        eCol[ptr] = nodeStudioColors[o2];
        eCol[ptr + 1] = nodeStudioColors[o2 + 1];
        eCol[ptr + 2] = nodeStudioColors[o2 + 2];
        ptr += 3;
      };
      const idxOf = (ir: number, ig: number, ib: number) => ib * gridN * gridN + ig * gridN + ir;
      for (let ib = 0; ib < gridN; ib++) {
        for (let ig = 0; ig < gridN; ig++) {
          for (let ir = 0; ir < gridN; ir++) {
            const cur = idxOf(ir, ig, ib);
            if (ir + 1 < gridN) pushEdge(cur, idxOf(ir + 1, ig, ib));
            if (ig + 1 < gridN) pushEdge(cur, idxOf(ir, ig + 1, ib));
            if (ib + 1 < gridN) pushEdge(cur, idxOf(ir, ig, ib + 1));
          }
        }
      }
      (latticeLines.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      (latticeLines.geometry.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    }

    const pLine = (patchShiftLines.geometry.getAttribute("position") as THREE.BufferAttribute).array as Float32Array;
    for (let i = 0; i < pipeline.patches.length; i++) {
      const p = pipeline.patches[i];
      const refRad = (p.referenceOklch[2] * Math.PI) / 180;
      const grdRad = (p.gradedOklch[2] * Math.PI) / 180;
      const [rx, ry, rz] = toStudio([
        p.referenceOklch[0],
        p.referenceOklch[1] * Math.cos(refRad),
        p.referenceOklch[1] * Math.sin(refRad),
      ]);
      const [gx, gy, gz] = toStudio([
        p.gradedOklch[0],
        p.gradedOklch[1] * Math.cos(grdRad),
        p.gradedOklch[1] * Math.sin(grdRad),
      ]);

      tmpDummy.position.set(gx, gy, gz);
      tmpDummy.rotation.set(0, 0, 0);
      const scale = i === selectedPatchIdx ? 1.85 : 1.0;
      tmpDummy.scale.set(scale, scale, scale);
      tmpDummy.updateMatrix();
      patchInstanced.setMatrixAt(i, tmpDummy.matrix);

      if (i === selectedPatchIdx) {
        tmpColor.set("#f59e0b");
      } else {
        tmpColor.setRGB(p.gradedSrgb[0], p.gradedSrgb[1], p.gradedSrgb[2]);
      }
      patchInstanced.setColorAt(i, tmpColor);

      const lo = i * 6;
      pLine[lo] = rx;
      pLine[lo + 1] = ry;
      pLine[lo + 2] = rz;
      pLine[lo + 3] = gx;
      pLine[lo + 4] = gy;
      pLine[lo + 5] = gz;
    }
    patchInstanced.instanceMatrix.needsUpdate = true;
    if (patchInstanced.instanceColor) {
      patchInstanced.instanceColor.needsUpdate = true;
    }
    (patchShiftLines.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
  };

  const trackballTuple = trackballMeshes as unknown as readonly [THREE.Mesh, THREE.Mesh, THREE.Mesh];

  const updateAnimatedUniforms = (
    elapsedSec: number,
    dt: number,
    turntableActive: boolean,
    motionScale: number,
    kinematics?: CinemaKinematicsFrame,
  ): void => {
    wallMaterial.uniforms.uTime.value = elapsedSec;
    projectorBeamMaterial.uniforms.uTime.value = elapsedSec;
    if (turntableActive) {
      gamutTurntable.rotation.y += 0.14 * dt * motionScale;
    }
    if (kinematics) {
      livingActors.update(
        kinematics,
        dt,
        elapsedSec,
        trackballTuple,
        trackballRingMats,
        projectorBeamMesh,
        projectorBeamMaterial,
      );
    }
  };

  return {
    pmrem,
    keyLight,
    hemiLight,
    wallMesh,
    wallMaterial,
    biasHaloMaterial,
    projectorBeamMesh,
    projectorBeamMaterial,
    trackballRingMats,
    trackballMeshes: trackballTuple,
    gamutTurntable,
    hullMeshes,
    hullMaterials,
    latticeInstanced,
    latticeLines,
    latticeGroup,
    patchInstanced,
    patchShiftLines,
    patchGroup,
    livingActors,
    syncGradeState,
    updateAnimatedUniforms,
    dispose(): void {
      pmrem.dispose();
    },
  };
}

export { SPACE_SPECS };
