import * as THREE from 'three';
import type { NeuroLivingKinematics } from '../engines/neuroActivityDirector';
import type { DisposableRegistry } from './proceduralPbrFoundry';
import type { NeuroLightingMode } from './proceduralPmrem';

export interface LivingNeuroSharedMaterials {
  readonly porcelainMat: THREE.MeshStandardMaterial;
  readonly titaniumMat: THREE.MeshStandardMaterial;
  readonly goldMat: THREE.MeshStandardMaterial;
  readonly carbonMat: THREE.MeshStandardMaterial;
}

export interface BuiltLivingNeuroActors {
  readonly group: THREE.Group;
  setLightingMode(mode: NeuroLightingMode): void;
  update(kinematics: NeuroLivingKinematics, simTime: number, dt: number): void;
}

interface FingerRig {
  readonly mcp: THREE.Group;
  readonly pip: THREE.Group;
  readonly dip: THREE.Group;
  readonly tipLedMat: THREE.MeshStandardMaterial;
}

interface ThumbRig {
  readonly cmc: THREE.Group;
  readonly mcp: THREE.Group;
  readonly ip: THREE.Group;
  readonly tipLedMat: THREE.MeshStandardMaterial;
}

const FLOOR_Y = -1.16;

function createTrackMat<T extends THREE.Material>(registry: DisposableRegistry, mat: T): T {
  return registry.track(mat);
}

function createTrackGeo<T extends THREE.BufferGeometry>(registry: DisposableRegistry, geo: T): T {
  return registry.track(geo);
}

/**
 * Wave 18 Living World & Interactive Actors for Cortex Neuro BCI:
 * 1. Sculpted 3D Chief Computational Neuroscientist (open smiling face, 3D sclera/iris/catchlights,
 *    blinking eyelids, optical glasses, strictly back-tilted hair, pearl-white coat over cobalt scrubs, ID badge)
 * 2. Illuminated Spike-Sorting & Kalman BCI Telemetry Station (animated 12-ch raster + Kalman cursor)
 * 3. Sculpted 3D Articulated Bionic Robotic Hand Prosthesis on Brushed-Titanium Lab Pedestal
 *    with 5 multi-phalanx articulated fingers grasping a luminous calibration sphere
 * 4. Dynamic 3D Neural-Motor Bridge: Cyan-Gold Action-Potential Spike Trains, Holographic Kalman Decoder Ring,
 *    Amber EMG Artifact / Impedance Drift Ring, and Emerald Closed-Loop 12ms Decoder Lock Crown.
 *
 * Strictly ZERO PointLights, ZERO per-frame allocations, 100% DisposableRegistry tracked.
 */
export function buildLivingNeuroActors(
  registry: DisposableRegistry,
  shared: LivingNeuroSharedMaterials,
): BuiltLivingNeuroActors {
  const root = new THREE.Group();
  root.name = 'living-neuro-world';

  // ---------------------------------------------------------------------------
  // Shared actor materials (all tracked in DisposableRegistry; ZERO PointLights)
  // ---------------------------------------------------------------------------
  const skinMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#f2c7a8',
      roughness: 0.56,
      metalness: 0.02,
    }),
  );
  const blushMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#e5a392',
      roughness: 0.65,
      metalness: 0.0,
    }),
  );
  const lipMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#c26965',
      roughness: 0.45,
      metalness: 0.02,
    }),
  );
  const hairMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#2b1e1a',
      roughness: 0.54,
      metalness: 0.06,
    }),
  );
  const scleraMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: new THREE.Color('#eef2ff'),
      emissiveIntensity: 0.14,
      roughness: 0.18,
      metalness: 0.0,
    }),
  );
  const irisMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#1e3a5f',
      roughness: 0.22,
      metalness: 0.05,
    }),
  );
  const pupilMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#060913',
      roughness: 0.14,
      metalness: 0.0,
    }),
  );
  const catchlightMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
    }),
  );
  const labCoatMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#e8eef7',
      roughness: 0.48,
      metalness: 0.06,
    }),
  );
  const coatTrimMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.42,
      metalness: 0.18,
    }),
  );
  const stethoscopeMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.36,
      metalness: 0.28,
    }),
  );
  const contactShadowMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#64748b',
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
  );
  const scrubMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      roughness: 0.62,
      metalness: 0.05,
    }),
  );
  const scrubDarkMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#1e3a8a',
      roughness: 0.65,
      metalness: 0.06,
    }),
  );
  const shoeMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.44,
      metalness: 0.08,
    }),
  );
  const shoeSoleMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.72,
      metalness: 0.05,
    }),
  );
  const badgeCardMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: new THREE.Color('#e0f2fe'),
      emissiveIntensity: 0.15,
      roughness: 0.3,
      metalness: 0.05,
    }),
  );
  const badgeAccentMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#6d28d9',
      emissive: new THREE.Color('#7c3aed'),
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.1,
    }),
  );

  // Luminous holographic / telemetry emissive materials
  const cyanGlowMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: new THREE.Color('#0ea5e9'),
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.15,
    }),
  );
  const goldGlowMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.55,
    }),
  );
  const amberArtifactMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 1.1,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: 0.82,
    }),
  );
  const emeraldLockMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: new THREE.Color('#10b981'),
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const beamFiberMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: new THREE.Color('#0284c7'),
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
    }),
  );
  const consoleLinkMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#818cf8',
      emissive: new THREE.Color('#6366f1'),
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.36,
    }),
  );
  const consoleScreenBgMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#0b1326',
      emissive: new THREE.Color('#0f1d38'),
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.2,
    }),
  );
  const sphereCoreMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: new THREE.Color('#06b6d4'),
      emissiveIntensity: 0.95,
      roughness: 0.16,
      metalness: 0.12,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const sphereHaloMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#fcd34d',
      transparent: true,
      opacity: 0.75,
      toneMapped: false,
    }),
  );

  // ===========================================================================
  // 1. SCULPTED 3D CHIEF COMPUTATIONAL NEUROSCIENTIST (Camera-Left Wing)
  // ===========================================================================
  const scientistGroup = new THREE.Group();
  scientistGroup.name = 'chief-neuroscientist';
  scientistGroup.position.set(-2.08, FLOOR_Y, 1.44);
  scientistGroup.rotation.y = 0.82;
  root.add(scientistGroup);

  // Soft architectural floor contact shadow under scientist
  const sciShadowGeo = createTrackGeo(registry, new THREE.CircleGeometry(0.32, 24));
  sciShadowGeo.rotateX(-Math.PI / 2);
  const sciShadow = new THREE.Mesh(sciShadowGeo, contactShadowMat);
  sciShadow.position.set(0, 0.005, 0.02);
  scientistGroup.add(sciShadow);

  // Clean clinical shoes grounded flush at local y = 0
  const shoeUpperGeo = createTrackGeo(registry, new THREE.CapsuleGeometry(0.044, 0.105, 6, 12));
  shoeUpperGeo.rotateX(Math.PI / 2);
  const shoeSoleGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.092, 0.024, 0.2));
  const legGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.064, 0.046, 0.78, 14));

  for (const side of [-1, 1] as const) {
    const lx = side * 0.076;
    const sole = new THREE.Mesh(shoeSoleGeo, shoeSoleMat);
    sole.position.set(lx, 0.012, 0.032);
    sole.castShadow = true;
    scientistGroup.add(sole);

    const upper = new THREE.Mesh(shoeUpperGeo, shoeMat);
    upper.position.set(lx, 0.05, 0.034);
    upper.scale.set(1.0, 0.76, 1.0);
    upper.castShadow = true;
    scientistGroup.add(upper);

    const leg = new THREE.Mesh(legGeo, scrubDarkMat);
    leg.position.set(lx, 0.46, 0.0);
    leg.castShadow = true;
    scientistGroup.add(leg);
  }

  // Pelvis + cobalt scrub waist
  const pelvisGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.135, 0.146, 0.17, 16));
  const pelvisMesh = new THREE.Mesh(pelvisGeo, scrubDarkMat);
  pelvisMesh.position.set(0, 0.89, 0);
  pelvisMesh.scale.set(1.08, 1.0, 0.8);
  pelvisMesh.castShadow = true;
  scientistGroup.add(pelvisMesh);

  // Articulated Upper Torso (subtle breathing lift)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.94, 0);
  scientistGroup.add(torsoGroup);

  // Inner Cobalt Scrub Shirt
  const scrubChestGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.158, 0.132, 0.46, 18));
  const scrubChest = new THREE.Mesh(scrubChestGeo, scrubMat);
  scrubChest.position.set(0, 0.24, 0.008);
  scrubChest.scale.set(1.14, 1.0, 0.76);
  scrubChest.castShadow = true;
  torsoGroup.add(scrubChest);

  // Crisp Pearl-White Neuro Lab Coat (open front showing cobalt scrubs + tailored lapels + coat skirt)
  const coatBackGeo = createTrackGeo(
    registry,
    new THREE.CylinderGeometry(0.172, 0.156, 0.47, 18, 1, false, Math.PI * 0.24, Math.PI * 1.52),
  );
  const coatBack = new THREE.Mesh(coatBackGeo, labCoatMat);
  coatBack.position.set(0, 0.235, 0);
  coatBack.scale.set(1.16, 1.0, 0.82);
  coatBack.castShadow = true;
  torsoGroup.add(coatBack);

  const coatSkirtBackGeo = createTrackGeo(
    registry,
    new THREE.CylinderGeometry(0.158, 0.205, 0.42, 18, 1, false, Math.PI * 0.22, Math.PI * 1.56),
  );
  const coatSkirt = new THREE.Mesh(coatSkirtBackGeo, labCoatMat);
  coatSkirt.position.set(0, -0.19, 0);
  coatSkirt.scale.set(1.16, 1.0, 0.86);
  coatSkirt.castShadow = true;
  torsoGroup.add(coatSkirt);

  // Front tailored left & right coat lapels + front hem panels (leaving center cobalt V-opening clean)
  const lapelPanelGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.115, 0.46, 0.032));
  const skirtPanelGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.125, 0.39, 0.032));
  const pocketGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.082, 0.085, 0.014));
  const lapelFoldGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.048, 0.16, 0.018));

  for (const side of [-1, 1] as const) {
    const frontUpper = new THREE.Mesh(lapelPanelGeo, labCoatMat);
    frontUpper.position.set(side * 0.115, 0.23, 0.112);
    frontUpper.rotation.y = side * -0.22;
    frontUpper.castShadow = true;
    torsoGroup.add(frontUpper);

    const frontSkirt = new THREE.Mesh(skirtPanelGeo, labCoatMat);
    frontSkirt.position.set(side * 0.125, -0.18, 0.118);
    frontSkirt.rotation.y = side * -0.18;
    frontSkirt.rotation.x = -0.06;
    frontSkirt.castShadow = true;
    torsoGroup.add(frontSkirt);

    const pocket = new THREE.Mesh(pocketGeo, labCoatMat);
    pocket.position.set(side * 0.132, -0.11, 0.138);
    pocket.rotation.y = side * -0.18;
    torsoGroup.add(pocket);

    const lapelFold = new THREE.Mesh(lapelFoldGeo, coatTrimMat);
    lapelFold.position.set(side * 0.072, 0.37, 0.128);
    lapelFold.rotation.z = side * 0.28;
    lapelFold.rotation.y = side * -0.15;
    torsoGroup.add(lapelFold);
  }

  // Clinical Stethoscope draped neatly around shoulders over the lab coat
  const stethCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.085, 0.26, 0.135),
    new THREE.Vector3(-0.105, 0.42, 0.085),
    new THREE.Vector3(0.0, 0.46, -0.075),
    new THREE.Vector3(0.105, 0.42, 0.085),
    new THREE.Vector3(0.078, 0.23, 0.135),
  ]);
  const stethTube = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TubeGeometry(stethCurve, 22, 0.0085, 8, false)),
    stethoscopeMat,
  );
  const stethBell = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.022, 0.022, 0.012, 14)),
    shared.titaniumMat,
  );
  stethBell.rotation.x = Math.PI / 2;
  stethBell.position.set(-0.085, 0.24, 0.142);
  torsoGroup.add(stethTube, stethBell);

  // Sculpted shoulder yoke cap
  const shoulderYokeGeo = createTrackGeo(registry, new THREE.CapsuleGeometry(0.078, 0.28, 8, 14));
  shoulderYokeGeo.rotateZ(Math.PI / 2);
  const shoulderYoke = new THREE.Mesh(shoulderYokeGeo, labCoatMat);
  shoulderYoke.position.set(0, 0.435, 0);
  shoulderYoke.scale.set(1.0, 0.72, 0.92);
  shoulderYoke.castShadow = true;
  torsoGroup.add(shoulderYoke);

  // Clinical ID Badge clipped cleanly to left lapel (+X in character frame)
  const badgeGroup = new THREE.Group();
  badgeGroup.position.set(0.105, 0.295, 0.136);
  badgeGroup.rotation.y = -0.2;
  const badgeCard = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.056, 0.078, 0.008)),
    badgeCardMat,
  );
  const badgeHeader = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.056, 0.02, 0.01)),
    scrubMat,
  );
  badgeHeader.position.set(0, 0.029, 0.001);
  const badgeEmblem = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.02, 0.02, 0.01)),
    badgeAccentMat,
  );
  badgeEmblem.position.set(-0.012, -0.005, 0.001);
  const badgeClip = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.006, 0.006, 0.018, 8)),
    shared.titaniumMat,
  );
  badgeClip.position.set(0, 0.044, 0);
  badgeGroup.add(badgeCard, badgeHeader, badgeEmblem, badgeClip);
  torsoGroup.add(badgeGroup);

  // ---------------------------------------------------------------------------
  // Neck & Expressive Open-Face Sculpted Head (Hair STRICTLY back-tilted!)
  // ---------------------------------------------------------------------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.485, 0.012);
  torsoGroup.add(headGroup);

  const neckMesh = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.048, 0.058, 0.11, 14)),
    skinMat,
  );
  neckMesh.position.set(0, 0.035, 0);
  headGroup.add(neckMesh);

  const headCenterY = 0.162;
  const headCranium = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.132, 24, 20)),
    skinMat,
  );
  headCranium.position.set(0, headCenterY, 0);
  headCranium.scale.set(0.94, 1.08, 0.98);
  headCranium.castShadow = true;
  headGroup.add(headCranium);

  // Ears
  const earGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.022, 10, 8));
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.122, headCenterY - 0.008, -0.008);
    ear.scale.set(0.55, 1.25, 0.85);
    headGroup.add(ear);
  }

  // Hair Crown Dome: thetaLength = Math.PI * 0.45 <= Math.PI * 0.5, rotation.x = -0.64, z = -0.058
  // Guarantees 100% open bright forehead, eyebrows, eyes, glasses, nose & smile on +Z!
  const hairCrownGeo = createTrackGeo(
    registry,
    new THREE.SphereGeometry(0.148, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.45),
  );
  const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
  hairCrown.position.set(0, headCenterY + 0.028, -0.056);
  hairCrown.rotation.x = -0.64;
  hairCrown.scale.set(1.02, 1.08, 1.02);
  hairCrown.castShadow = true;
  headGroup.add(hairCrown);

  // Rear cranial hair volume strictly on -Z behind the ears
  const hairBack = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.138, 18, 14)),
    hairMat,
  );
  hairBack.position.set(0, headCenterY - 0.004, -0.068);
  hairBack.scale.set(1.02, 1.02, 0.78);
  headGroup.add(hairBack);

  // Neat clinical chignon bun at the back + gold clasp
  const hairBun = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.068, 16, 12)),
    hairMat,
  );
  hairBun.position.set(0, headCenterY - 0.036, -0.156);
  hairBun.scale.set(1.08, 0.94, 0.9);
  headGroup.add(hairBun);

  const hairClasp = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.048, 0.008, 8, 18)),
    shared.goldMat,
  );
  hairClasp.position.set(0, headCenterY - 0.035, -0.132);
  headGroup.add(hairClasp);

  // Swept side hair tufts strictly behind z = -0.035 (never forward of ears)
  const sideTuftGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.048, 12, 10));
  for (const side of [-1, 1] as const) {
    const tuft = new THREE.Mesh(sideTuftGeo, hairMat);
    tuft.position.set(side * 0.118, headCenterY + 0.012, -0.042);
    tuft.scale.set(0.62, 1.48, 1.02);
    headGroup.add(tuft);
  }

  // Distinct 3D Eyes: White Sclera + Dark Iris + Pupil + Bright White Catchlight + Animated Eyelids
  const scleraGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.0175, 14, 12));
  const irisGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.0108, 12, 10));
  const pupilGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.0058, 10, 8));
  const catchGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.0034, 8, 8));
  const eyelidGeo = createTrackGeo(
    registry,
    new THREE.SphereGeometry(0.0195, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
  );
  const browGeo = createTrackGeo(registry, new THREE.CapsuleGeometry(0.0044, 0.034, 6, 10));
  browGeo.rotateZ(Math.PI / 2);

  const eyelids: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const ex = side * 0.044;
    const ey = headCenterY + 0.014;
    const ez = 0.116;

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.position.set(ex, ey, ez);
    sclera.scale.set(1.15, 0.92, 0.62);
    headGroup.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(ex, ey, ez + 0.0085);
    iris.scale.set(1.0, 1.0, 0.55);
    headGroup.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(ex, ey, ez + 0.012);
    pupil.scale.set(1.0, 1.0, 0.5);
    headGroup.add(pupil);

    const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
    catchlight.position.set(ex + 0.0045, ey + 0.0048, ez + 0.0148);
    headGroup.add(catchlight);

    const lid = new THREE.Mesh(eyelidGeo, skinMat);
    lid.position.set(ex, ey + 0.003, ez + 0.002);
    lid.scale.set(1.18, 0.12, 0.78);
    headGroup.add(lid);
    eyelids.push(lid);

    // Arched expressive eyebrows
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(ex, ey + 0.03, ez + 0.003);
    brow.rotation.z = side * -0.14;
    brow.rotation.y = side * -0.22;
    headGroup.add(brow);
  }

  // Light Optical Glasses (ultra-slim titanium frames + bridge + side temples; transparent openings)
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, headCenterY + 0.014, 0.134);
  const rimGeo = createTrackGeo(registry, new THREE.TorusGeometry(0.028, 0.0025, 8, 22));
  const templeGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.0018, 0.0018, 0.132, 6));
  templeGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1] as const) {
    const rim = new THREE.Mesh(rimGeo, shared.titaniumMat);
    rim.position.set(side * 0.045, 0, 0);
    rim.scale.set(1.15, 0.88, 1.0);
    rim.rotation.y = side * -0.12;
    glassesGroup.add(rim);

    const temple = new THREE.Mesh(templeGeo, shared.titaniumMat);
    temple.position.set(side * 0.088, 0.003, -0.068);
    temple.rotation.y = side * 0.22;
    glassesGroup.add(temple);
  }
  const bridge = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.002, 0.002, 0.026, 6)),
    shared.titaniumMat,
  );
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 0.005, 0.003);
  glassesGroup.add(bridge);
  headGroup.add(glassesGroup);

  // Sculpted Nose, Warm Cheeks & Genuine Upward-Curving Smile
  const nose = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.014, 10, 8)),
    skinMat,
  );
  nose.position.set(0, headCenterY - 0.012, 0.132);
  nose.scale.set(0.82, 1.24, 0.95);
  headGroup.add(nose);

  const cheekGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.024, 10, 8));
  for (const side of [-1, 1] as const) {
    const cheek = new THREE.Mesh(cheekGeo, blushMat);
    cheek.position.set(side * 0.066, headCenterY - 0.024, 0.104);
    cheek.scale.set(1.0, 0.72, 0.42);
    headGroup.add(cheek);
  }

  // Upward-curving smile arc (midpoint rotated cleanly to -PI/2 -> friendly smile!)
  const smileGeo = createTrackGeo(
    registry,
    new THREE.TorusGeometry(0.024, 0.0044, 8, 16, Math.PI * 0.72),
  );
  const smile = new THREE.Mesh(smileGeo, lipMat);
  smile.position.set(0, headCenterY - 0.036, 0.118);
  smile.rotation.z = -Math.PI * 0.86;
  headGroup.add(smile);

  // ---------------------------------------------------------------------------
  // Articulated Scientist Arms (Left operates Console, Right gestures to Cortex/Hand)
  // ---------------------------------------------------------------------------
  const upperArmGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.052, 0.046, 0.3, 12));
  const forearmGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.044, 0.036, 0.27, 12));
  const handGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.036, 12, 10));
  const jointCapGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.05, 10, 10));

  // Left Arm (+X side, reaching smoothly to the illuminated Telemetry Console)
  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(0.215, 0.415, 0.01);
  torsoGroup.add(leftShoulder);

  const lShoulderCap = new THREE.Mesh(jointCapGeo, labCoatMat);
  const lUpperArm = new THREE.Mesh(upperArmGeo, labCoatMat);
  lUpperArm.position.set(0, -0.15, 0);
  lUpperArm.castShadow = true;
  leftShoulder.add(lShoulderCap, lUpperArm);

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.295, 0);
  leftShoulder.add(leftElbow);

  const lForearm = new THREE.Mesh(forearmGeo, labCoatMat);
  lForearm.position.set(0, -0.135, 0);
  lForearm.castShadow = true;
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.set(0, -0.285, 0.015);
  lHand.scale.set(0.85, 1.15, 0.65);
  leftElbow.add(lForearm, lHand);

  // Right Arm (-X side, gesturing expressively toward live motor-cortex & bionic hand)
  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(-0.215, 0.415, 0.01);
  torsoGroup.add(rightShoulder);

  const rShoulderCap = new THREE.Mesh(jointCapGeo, labCoatMat);
  const rUpperArm = new THREE.Mesh(upperArmGeo, labCoatMat);
  rUpperArm.position.set(0, -0.15, 0);
  rUpperArm.castShadow = true;
  rightShoulder.add(rShoulderCap, rUpperArm);

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.295, 0);
  rightShoulder.add(rightElbow);

  const rForearm = new THREE.Mesh(forearmGeo, labCoatMat);
  rForearm.position.set(0, -0.135, 0);
  rForearm.castShadow = true;
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.set(0, -0.285, 0.015);
  rHand.scale.set(0.85, 1.15, 0.65);
  rightElbow.add(rForearm, rHand);

  // ===========================================================================
  // 2. ILLUMINATED SPIKE-SORTING & KALMAN BCI TELEMETRY STATION
  // ===========================================================================
  const consoleGroup = new THREE.Group();
  consoleGroup.name = 'bci-telemetry-console';
  consoleGroup.position.set(-1.68, FLOOR_Y, 0.96);
  consoleGroup.rotation.y = 0.64;
  root.add(consoleGroup);

  const consoleShadowGeo = createTrackGeo(registry, new THREE.CircleGeometry(0.4, 24));
  consoleShadowGeo.rotateX(-Math.PI / 2);
  const consoleShadow = new THREE.Mesh(consoleShadowGeo, contactShadowMat);
  consoleShadow.position.set(0, 0.005, 0);
  consoleGroup.add(consoleShadow);

  const consoleBase = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.28, 0.34, 0.065, 24)),
    shared.porcelainMat,
  );
  consoleBase.position.set(0, 0.032, 0);
  consoleBase.receiveShadow = true;
  consoleBase.castShadow = true;
  consoleGroup.add(consoleBase);

  const consoleBaseRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.295, 0.01, 8, 32)),
    cyanGlowMat,
  );
  consoleBaseRing.rotation.x = Math.PI / 2;
  consoleBaseRing.position.set(0, 0.068, 0);
  consoleGroup.add(consoleBaseRing);

  const consoleSpine = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.14, 0.84, 0.12)),
    shared.titaniumMat,
  );
  consoleSpine.position.set(0, 0.46, -0.04);
  consoleSpine.rotation.x = 0.08;
  consoleSpine.castShadow = true;
  consoleGroup.add(consoleSpine);

  const consoleStripe = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.022, 0.66, 0.132)),
    cyanGlowMat,
  );
  consoleStripe.position.set(0, 0.46, -0.04);
  consoleStripe.rotation.x = 0.08;
  consoleGroup.add(consoleStripe);

  // Angled touch-deck keyboard/calibration console at scientist hand height (y = 0.88)
  const deckGroup = new THREE.Group();
  deckGroup.position.set(0, 0.88, 0.07);
  deckGroup.rotation.x = 0.36;
  consoleGroup.add(deckGroup);

  const deckBody = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.56, 0.045, 0.28)),
    shared.carbonMat,
  );
  deckBody.castShadow = true;
  deckGroup.add(deckBody);

  const deckPadGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.08, 0.012, 0.05));
  const deckPadColors = [cyanGlowMat, badgeAccentMat, goldGlowMat, emeraldLockMat] as const;
  for (let i = 0; i < 4; i += 1) {
    const pad = new THREE.Mesh(deckPadGeo, deckPadColors[i]);
    pad.position.set(-0.165 + i * 0.11, 0.026, 0.045);
    deckGroup.add(pad);
  }

  // Illuminated Telemetry Display Screen (Spike-Sorting Raster + Kalman 2D Target Monitor)
  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(0, 1.15, -0.065);
  monitorGroup.rotation.x = -0.18;
  consoleGroup.add(monitorGroup);

  const monitorChassis = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.62, 0.38, 0.038)),
    shared.titaniumMat,
  );
  monitorChassis.castShadow = true;
  monitorGroup.add(monitorChassis);

  const monitorScreen = new THREE.Mesh(
    createTrackGeo(registry, new THREE.PlaneGeometry(0.56, 0.32)),
    consoleScreenBgMat,
  );
  monitorScreen.position.set(0, 0, 0.021);
  monitorGroup.add(monitorScreen);

  // 12-Channel Animated Spike-Sorting Waveform Bars (1 InstancedMesh = 1 draw call!)
  const RASTER_BAR_COUNT = 12;
  const rasterBarGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.016, 1.0, 0.006));
  const rasterBarMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
    }),
  );
  const rasterBars = new THREE.InstancedMesh(rasterBarGeo, rasterBarMat, RASTER_BAR_COUNT);
  rasterBars.position.set(-0.24, -0.01, 0.025);
  monitorGroup.add(rasterBars);

  // Mini Kalman 2D Velocity Ring + Animated Cursor Bead on right half of display
  const miniKalmanRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.088, 0.006, 8, 28)),
    cyanGlowMat,
  );
  miniKalmanRing.position.set(0.145, 0.0, 0.025);
  monitorGroup.add(miniKalmanRing);

  const miniKalmanCursor = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.016, 10, 8)),
    goldGlowMat,
  );
  miniKalmanCursor.position.set(0.145, 0.0, 0.03);
  monitorGroup.add(miniKalmanCursor);

  // ===========================================================================
  // 3. SCULPTED 3D ARTICULATED BIONIC ROBOTIC HAND PROSTHESIS (Camera-Right Wing)
  // ===========================================================================
  const bionicGroup = new THREE.Group();
  bionicGroup.name = 'bionic-hand-prosthesis';
  bionicGroup.position.set(1.86, FLOOR_Y, -1.22);
  // Orient 3/4 open toward BOTH Hero Camera (+X,+Z) & Cortex so all 5 articulated fingers + sphere read clearly!
  bionicGroup.rotation.y = 0.28;
  root.add(bionicGroup);

  const bionicShadowGeo = createTrackGeo(registry, new THREE.CircleGeometry(0.56, 28));
  bionicShadowGeo.rotateX(-Math.PI / 2);
  const bionicShadow = new THREE.Mesh(bionicShadowGeo, contactShadowMat);
  bionicShadow.position.set(0, 0.005, 0);
  bionicGroup.add(bionicShadow);

  // Brushed-Titanium & Porcelain Stepped Lab Pedestal (grounded flush at FLOOR_Y)
  const bionicPedProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.43, 0.035),
    new THREE.Vector2(0.36, 0.095),
    new THREE.Vector2(0.24, 0.13),
    new THREE.Vector2(0.17, 0.2),
    new THREE.Vector2(0.145, 0.72),
    new THREE.Vector2(0.195, 0.78),
    new THREE.Vector2(0.18, 0.86),
    new THREE.Vector2(0.01, 0.86),
  ];
  const bionicPedestal = new THREE.Mesh(
    createTrackGeo(registry, new THREE.LatheGeometry(bionicPedProfile, 32)),
    shared.titaniumMat,
  );
  bionicPedestal.castShadow = true;
  bionicPedestal.receiveShadow = true;
  bionicGroup.add(bionicPedestal);

  const bionicBasePlinth = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.44, 0.48, 0.04, 32)),
    shared.porcelainMat,
  );
  bionicBasePlinth.position.set(0, 0.02, 0);
  bionicBasePlinth.receiveShadow = true;
  bionicGroup.add(bionicBasePlinth);

  const bionicStatusRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.37, 0.012, 8, 36)),
    cyanGlowMat,
  );
  bionicStatusRing.rotation.x = Math.PI / 2;
  bionicStatusRing.position.set(0, 0.098, 0);
  bionicGroup.add(bionicStatusRing);

  // Telescoping Carbon-Titanium Wrist Actuator Column (elevates smoothly during Grasp!)
  const wristLiftGroup = new THREE.Group();
  wristLiftGroup.position.set(0, 0.86, 0);
  bionicGroup.add(wristLiftGroup);

  const forearmCuff = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CylinderGeometry(0.115, 0.138, 0.24, 24)),
    shared.carbonMat,
  );
  forearmCuff.position.set(0, 0.08, 0);
  forearmCuff.castShadow = true;
  wristLiftGroup.add(forearmCuff);

  const wristLockHalo = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.155, 0.013, 10, 32)),
    emeraldLockMat,
  );
  wristLockHalo.rotation.x = Math.PI / 2;
  wristLockHalo.position.set(0, 0.16, 0);
  wristLiftGroup.add(wristLockHalo);

  // 2-DOF Gimbal Wrist Pivot
  const wristPivot = new THREE.Group();
  wristPivot.position.set(0, 0.21, 0);
  wristLiftGroup.add(wristPivot);

  const wristJointBall = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.088, 16, 14)),
    shared.goldMat,
  );
  wristPivot.add(wristJointBall);

  // Sculpted Bionic Palm Chassis (faces +Z toward hero camera & cortex, hero-proportioned 1.24x scale!)
  const palmGroup = new THREE.Group();
  palmGroup.position.set(0, 0.04, 0);
  palmGroup.scale.setScalar(1.24);
  wristPivot.add(palmGroup);

  const palmMain = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.28, 0.29, 0.088)),
    shared.titaniumMat,
  );
  palmMain.position.set(0, 0.16, 0);
  palmMain.castShadow = true;
  palmGroup.add(palmMain);

  const palmCarbonPlate = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.23, 0.22, 0.098)),
    shared.carbonMat,
  );
  palmCarbonPlate.position.set(0, 0.155, 0);
  palmGroup.add(palmCarbonPlate);

  // Glowing Palm Neural Receiver Core
  const palmCoreRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.056, 0.0085, 8, 22)),
    cyanGlowMat,
  );
  palmCoreRing.position.set(0, 0.165, 0.052);
  palmGroup.add(palmCoreRing);

  const palmCoreLens = new THREE.Mesh(
    createTrackGeo(registry, new THREE.CircleGeometry(0.042, 18)),
    sphereCoreMat,
  );
  palmCoreLens.position.set(0, 0.165, 0.051);
  palmGroup.add(palmCoreLens);

  // 4 Articulated Multi-Phalanx Fingers (Index, Middle, Ring, Pinky)
  const knuckleDrumGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.022, 0.022, 0.05, 12));
  knuckleDrumGeo.rotateZ(Math.PI / 2);
  const jointPinGeo = createTrackGeo(registry, new THREE.CylinderGeometry(0.015, 0.015, 0.044, 10));
  jointPinGeo.rotateZ(Math.PI / 2);
  const tipLedGeo = createTrackGeo(registry, new THREE.SphereGeometry(0.017, 10, 8));

  const fingerSpecs: ReadonlyArray<{
    readonly x: number;
    readonly y: number;
    readonly splayZ: number;
    readonly seg1: number;
    readonly seg2: number;
    readonly seg3: number;
    readonly width: number;
  }> = [
    { x: -0.105, y: 0.31, splayZ: 0.11, seg1: 0.138, seg2: 0.098, seg3: 0.072, width: 0.042 },
    { x: -0.035, y: 0.322, splayZ: 0.035, seg1: 0.152, seg2: 0.108, seg3: 0.076, width: 0.044 },
    { x: 0.035, y: 0.316, splayZ: -0.04, seg1: 0.142, seg2: 0.102, seg3: 0.072, width: 0.042 },
    { x: 0.104, y: 0.296, splayZ: -0.12, seg1: 0.118, seg2: 0.086, seg3: 0.064, width: 0.038 },
  ];

  const fingers: FingerRig[] = [];
  for (const spec of fingerSpecs) {
    const mcp = new THREE.Group();
    mcp.position.set(spec.x, spec.y, 0.008);
    mcp.rotation.z = spec.splayZ;
    palmGroup.add(mcp);

    const kDrum = new THREE.Mesh(knuckleDrumGeo, shared.goldMat);
    mcp.add(kDrum);

    const p1Mesh = new THREE.Mesh(
      createTrackGeo(registry, new THREE.BoxGeometry(spec.width, spec.seg1, 0.044)),
      shared.titaniumMat,
    );
    p1Mesh.position.set(0, spec.seg1 * 0.5, 0);
    p1Mesh.castShadow = true;
    mcp.add(p1Mesh);

    const pip = new THREE.Group();
    pip.position.set(0, spec.seg1, 0);
    mcp.add(pip);

    const pipPin = new THREE.Mesh(jointPinGeo, shared.goldMat);
    const p2Mesh = new THREE.Mesh(
      createTrackGeo(registry, new THREE.BoxGeometry(spec.width * 0.9, spec.seg2, 0.038)),
      shared.carbonMat,
    );
    p2Mesh.position.set(0, spec.seg2 * 0.5, 0);
    p2Mesh.castShadow = true;
    pip.add(pipPin, p2Mesh);

    const dip = new THREE.Group();
    dip.position.set(0, spec.seg2, 0);
    pip.add(dip);

    const dipPin = new THREE.Mesh(jointPinGeo, shared.goldMat);
    const p3Mesh = new THREE.Mesh(
      createTrackGeo(registry, new THREE.BoxGeometry(spec.width * 0.82, spec.seg3, 0.034)),
      shared.titaniumMat,
    );
    p3Mesh.position.set(0, spec.seg3 * 0.5, 0);
    p3Mesh.castShadow = true;

    const tipLedMat = createTrackMat(
      registry,
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: new THREE.Color('#0ea5e9'),
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.1,
      }),
    );
    const tipLed = new THREE.Mesh(tipLedGeo, tipLedMat);
    tipLed.position.set(0, spec.seg3 + 0.004, 0.008);
    dip.add(dipPin, p3Mesh, tipLed);

    fingers.push({ mcp, pip, dip, tipLedMat });
  }

  // Opposable Articulated Bionic Thumb (CMC saddle + MCP + IP + tactile LED)
  const thumbCmc = new THREE.Group();
  thumbCmc.position.set(-0.155, 0.125, 0.032);
  palmGroup.add(thumbCmc);

  const thumbSaddle = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.032, 12, 10)),
    shared.goldMat,
  );
  const thumbMeta = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.048, 0.115, 0.048)),
    shared.titaniumMat,
  );
  thumbMeta.position.set(0, 0.058, 0);
  thumbMeta.castShadow = true;
  thumbCmc.add(thumbSaddle, thumbMeta);

  const thumbMcp = new THREE.Group();
  thumbMcp.position.set(0, 0.115, 0);
  thumbCmc.add(thumbMcp);

  const thumbMcpPin = new THREE.Mesh(jointPinGeo, shared.goldMat);
  const thumbProx = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.044, 0.095, 0.042)),
    shared.carbonMat,
  );
  thumbProx.position.set(0, 0.048, 0);
  thumbMcp.add(thumbMcpPin, thumbProx);

  const thumbIp = new THREE.Group();
  thumbIp.position.set(0, 0.095, 0);
  thumbMcp.add(thumbIp);

  const thumbDistal = new THREE.Mesh(
    createTrackGeo(registry, new THREE.BoxGeometry(0.038, 0.072, 0.036)),
    shared.titaniumMat,
  );
  thumbDistal.position.set(0, 0.036, 0);
  const thumbTipLedMat = createTrackMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: new THREE.Color('#0ea5e9'),
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );
  const thumbTipLed = new THREE.Mesh(tipLedGeo, thumbTipLedMat);
  thumbTipLed.position.set(0, 0.076, 0.008);
  thumbIp.add(thumbDistal, thumbTipLed);

  const thumbRig: ThumbRig = {
    cmc: thumbCmc,
    mcp: thumbMcp,
    ip: thumbIp,
    tipLedMat: thumbTipLedMat,
  };

  // Luminous Calibration Sphere cradled inside the Bionic Hand grasp cavity
  const calibrationSphereGroup = new THREE.Group();
  calibrationSphereGroup.position.set(0.0, 0.275, 0.175);
  palmGroup.add(calibrationSphereGroup);

  const calibrationSphereCore = new THREE.Mesh(
    createTrackGeo(registry, new THREE.SphereGeometry(0.092, 22, 18)),
    sphereCoreMat,
  );
  const calibrationRingA = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.118, 0.006, 8, 28)),
    sphereHaloMat,
  );
  const calibrationRingB = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.118, 0.0055, 8, 28)),
    cyanGlowMat,
  );
  calibrationRingB.rotation.x = Math.PI / 2;
  calibrationSphereGroup.add(calibrationSphereCore, calibrationRingA, calibrationRingB);

  // ===========================================================================
  // 4. DYNAMIC 3D NEURAL-MOTOR BRIDGE, KALMAN RING, EMG RING & 12ms LOCK CROWN
  // ===========================================================================
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'neural-motor-bridge';
  root.add(bridgeGroup);

  const kalmanCenter = new THREE.Vector3(1.16, 0.56, -0.62);

  // Curved Neural-Motor Efferent Waveguides (Motor Cortex C4 -> Kalman Ring -> Bionic Hand)
  const mainMotorCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.62, 0.94, 0.06),
    new THREE.Vector3(0.92, 0.82, -0.28),
    kalmanCenter.clone(),
    new THREE.Vector3(1.52, 0.22, -0.94),
    new THREE.Vector3(1.78, -0.06, -1.16),
  ]);
  const auxMotorCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.56, 0.86, -0.08),
    new THREE.Vector3(0.88, 0.72, -0.38),
    new THREE.Vector3(1.18, 0.52, -0.66),
    new THREE.Vector3(1.56, 0.16, -0.98),
    new THREE.Vector3(1.82, -0.08, -1.2),
  ]);
  // Diagnostic Telemetry Conduit (Left Motor Cortex C3 -> Scientist Telemetry Console)
  const consoleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.62, 0.94, 0.06),
    new THREE.Vector3(-1.06, 0.68, 0.42),
    new THREE.Vector3(-1.46, 0.28, 0.72),
    new THREE.Vector3(-1.64, -0.04, 0.9),
  ]);

  const mainBeamMesh = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TubeGeometry(mainMotorCurve, 32, 0.014, 8, false)),
    beamFiberMat,
  );
  const auxBeamMesh = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TubeGeometry(auxMotorCurve, 28, 0.0085, 6, false)),
    beamFiberMat,
  );
  const consoleBeamMesh = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TubeGeometry(consoleCurve, 26, 0.01, 6, false)),
    consoleLinkMat,
  );
  bridgeGroup.add(mainBeamMesh, auxBeamMesh, consoleBeamMesh);

  // Holographic Kalman Decoder Ring + Amber EMG Artifact Ring + Emerald 12ms Lock Crown
  const decoderAssembly = new THREE.Group();
  decoderAssembly.position.copy(kalmanCenter);
  const bridgeTangent = mainMotorCurve.getTangent(0.5).normalize();
  decoderAssembly.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), bridgeTangent);
  bridgeGroup.add(decoderAssembly);

  // Outer Cyan Holographic Kalman Decoder Ring
  const kalmanOuterGroup = new THREE.Group();
  const kalmanOuterRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.28, 0.013, 10, 36)),
    cyanGlowMat,
  );
  kalmanOuterGroup.add(kalmanOuterRing);
  const kalmanTickGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.012, 0.042, 0.012));
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const tick = new THREE.Mesh(kalmanTickGeo, cyanGlowMat);
    tick.position.set(Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0);
    tick.rotation.z = a + Math.PI / 2;
    kalmanOuterGroup.add(tick);
  }
  decoderAssembly.add(kalmanOuterGroup);

  // Inner Gold State-Covariance Vernier Ring
  const kalmanInnerGroup = new THREE.Group();
  const kalmanInnerRing = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.205, 0.009, 8, 30)),
    goldGlowMat,
  );
  kalmanInnerGroup.add(kalmanInnerRing);
  const vernierArcGeo = createTrackGeo(
    registry,
    new THREE.TorusGeometry(0.235, 0.007, 6, 16, Math.PI * 0.42),
  );
  for (let i = 0; i < 3; i += 1) {
    const arc = new THREE.Mesh(vernierArcGeo, goldGlowMat);
    arc.rotation.z = (i * Math.PI * 2) / 3;
    kalmanInnerGroup.add(arc);
  }
  decoderAssembly.add(kalmanInnerGroup);

  // Amber EMG Artifact / Impedance Drift Ring (jitters when EMG noise active, filtered out cleanly!)
  const emgArtifactGroup = new THREE.Group();
  const emgRingA = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.36, 0.0095, 8, 28, Math.PI * 0.85)),
    amberArtifactMat,
  );
  const emgRingB = new THREE.Mesh(
    createTrackGeo(registry, new THREE.TorusGeometry(0.36, 0.0095, 8, 28, Math.PI * 0.85)),
    amberArtifactMat,
  );
  emgRingB.rotation.z = Math.PI;
  const emgSpikeGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.014, 0.056, 0.012));
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const sp = new THREE.Mesh(emgSpikeGeo, amberArtifactMat);
    sp.position.set(Math.cos(ang) * 0.36, Math.sin(ang) * 0.36, 0);
    sp.rotation.z = ang + Math.PI / 2;
    emgArtifactGroup.add(sp);
  }
  emgArtifactGroup.add(emgRingA, emgRingB);
  decoderAssembly.add(emgArtifactGroup);

  // Emerald Closed-Loop 12ms Decoder Lock Crown (3 precision locking crown arcs that snap tight!)
  const lockCrownGroup = new THREE.Group();
  const lockArcGeo = createTrackGeo(
    registry,
    new THREE.TorusGeometry(0.325, 0.014, 10, 20, Math.PI * 0.52),
  );
  const lockBracketGeo = createTrackGeo(registry, new THREE.BoxGeometry(0.022, 0.068, 0.024));
  const lockSegments: THREE.Group[] = [];
  for (let i = 0; i < 3; i += 1) {
    const seg = new THREE.Group();
    const ang = (i * Math.PI * 2) / 3;
    const arc = new THREE.Mesh(lockArcGeo, emeraldLockMat);
    arc.rotation.z = ang - Math.PI * 0.26;
    const br = new THREE.Mesh(lockBracketGeo, emeraldLockMat);
    br.position.set(Math.cos(ang) * 0.335, Math.sin(ang) * 0.335, 0);
    br.rotation.z = ang + Math.PI / 2;
    seg.add(arc, br);
    lockCrownGroup.add(seg);
    lockSegments.push(seg);
  }
  decoderAssembly.add(lockCrownGroup);

  // Glowing Cyan-Gold Action-Potential Spike Trains + Emerald Closed-Loop Return Pulses
  // Single InstancedMesh (30 instances = 1 draw call, zero per-frame allocation!)
  const SPIKE_COUNT = 30;
  const spikeGeo = createTrackGeo(registry, new THREE.CapsuleGeometry(0.018, 0.075, 5, 10));
  const spikeMat = createTrackMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
    }),
  );
  const spikeInstanced = new THREE.InstancedMesh(spikeGeo, spikeMat, SPIKE_COUNT);
  bridgeGroup.add(spikeInstanced);

  // Pre-allocated scratch objects (STRICTLY zero per-frame allocations!)
  const scratchPos = new THREE.Vector3();
  const scratchTan = new THREE.Vector3();
  const scratchUp = new THREE.Vector3(0, 1, 0);
  const scratchQuat = new THREE.Quaternion();
  const scratchScale = new THREE.Vector3(1, 1, 1);
  const scratchMat4 = new THREE.Matrix4();
  const scratchColor = new THREE.Color();

  const colCyan = new THREE.Color('#22d3ee');
  const colGold = new THREE.Color('#fbbf24');
  const colViolet = new THREE.Color('#818cf8');
  const colEmerald = new THREE.Color('#10b981');
  const colTipIdle = new THREE.Color('#0ea5e9');
  const colTipGrasp = new THREE.Color('#10b981');

  let darkFieldBoost = 1.0;
  let kalmanSpinAccum = 0;

  const setLightingMode = (mode: NeuroLightingMode): void => {
    const isDark = mode === 'darkfield';
    darkFieldBoost = isDark ? 1.38 : 1.0;
    labCoatMat.color.set(isDark ? '#dbe4f0' : '#e8eef7');
    contactShadowMat.opacity = isDark ? 0.34 : 0.18;
    consoleScreenBgMat.emissiveIntensity = isDark ? 0.9 : 0.55;
    beamFiberMat.opacity = isDark ? 0.58 : 0.4;
    consoleLinkMat.opacity = isDark ? 0.5 : 0.34;
  };

  const update = (kin: NeuroLivingKinematics, simTime: number, dt: number): void => {
    // 1. Chief Computational Neuroscientist: breathing, head tracking, blinking, natural expressive arms
    torsoGroup.position.y = 0.94 + kin.breathCycle * 0.008;
    headGroup.rotation.y = kin.scientistHeadYaw;
    headGroup.rotation.x = kin.scientistHeadPitch;

    const lidScaleY = 0.12 + kin.blinkCloseAmount * 0.98;
    for (let i = 0; i < eyelids.length; i += 1) {
      eyelids[i].scale.y = lidScaleY;
    }

    // Left arm (+X) reaching forward-inward onto the illuminated telemetry console touch-deck
    const tapWave = Math.sin(simTime * (3.2 + kin.scientistLeftArmActivity * 2.4));
    leftShoulder.rotation.x = -0.68 - kin.scientistLeftArmActivity * 0.16 + tapWave * 0.04;
    leftShoulder.rotation.y = -0.18;
    leftShoulder.rotation.z = 0.28 + kin.scientistLeftArmActivity * 0.08;
    leftElbow.rotation.x = -0.78 + tapWave * 0.09 * kin.scientistLeftArmActivity;

    // Right arm (-X) tucked naturally near torso & gesturing forward-inward toward live cortex/bionic hand
    const gestureWave = Math.sin(simTime * 1.9);
    rightShoulder.rotation.x = -0.32 - kin.scientistRightArmLift * 0.62 + gestureWave * 0.05;
    rightShoulder.rotation.y = 0.28 + kin.scientistRightArmLift * 0.22;
    rightShoulder.rotation.z = 0.08 + kin.scientistRightArmLift * 0.06;
    rightElbow.rotation.x = -0.68 - kin.scientistRightArmLift * 0.48 + gestureWave * 0.06;

    // 2. Telemetry Console: animated 12-ch spike-sorting raster & Kalman 2D cursor
    const firingFactor = kin.decodedFiringHz / 95.0;
    for (let i = 0; i < RASTER_BAR_COUNT; i += 1) {
      const wave =
        0.25 +
        0.75 *
          Math.abs(
            Math.sin(simTime * (2.4 + firingFactor * 3.8) + i * 0.85) *
              Math.cos(simTime * 1.3 + i * 0.42),
          );
      const barH = 0.03 + wave * (0.14 + kin.spikeBurstDensity * 0.09);
      scratchPos.set(i * 0.023, -0.1 + barH * 0.5, 0);
      scratchQuat.identity();
      scratchScale.set(1, barH, 1);
      scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
      rasterBars.setMatrixAt(i, scratchMat4);

      if (i % 3 === 0) {
        scratchColor.copy(colCyan).lerp(colEmerald, kin.closedLoopLockLevel * 0.65);
      } else if (i % 3 === 1) {
        scratchColor.copy(colGold);
      } else {
        scratchColor.copy(colViolet).lerp(colCyan, kin.kalmanFocusGain * 0.5);
      }
      rasterBars.setColorAt(i, scratchColor);
    }
    rasterBars.instanceMatrix.needsUpdate = true;
    if (rasterBars.instanceColor) rasterBars.instanceColor.needsUpdate = true;

    const cursorOrbitR = 0.068 * (1.0 - kin.kalmanFocusGain * 0.55);
    miniKalmanCursor.position.set(
      0.145 + Math.cos(simTime * 2.2) * cursorOrbitR,
      Math.sin(simTime * 2.2) * cursorOrbitR,
      0.032,
    );

    // 3. Sculpted 3D Articulated Bionic Robotic Hand Kinematics
    wristLiftGroup.position.y = 0.86 + kin.sphereLiftOffset * 0.72;
    wristPivot.rotation.x = kin.wristPitchRad;
    wristPivot.rotation.y = kin.wristYawRad;

    // 4 Fingers (index=1, middle=2, ring=3, pinky=4 in kin.fingerCurls)
    for (let i = 0; i < fingers.length; i += 1) {
      const f = fingers[i];
      const curl = kin.fingerCurls[i + 1];
      f.mcp.rotation.x = 0.14 + curl * 1.06;
      f.pip.rotation.x = 0.12 + curl * 0.98;
      f.dip.rotation.x = 0.08 + curl * 0.68;

      scratchColor.copy(colTipIdle).lerp(colTipGrasp, kin.tactileContactLevel);
      f.tipLedMat.color.copy(scratchColor);
      f.tipLedMat.emissive.copy(scratchColor);
      f.tipLedMat.emissiveIntensity = (0.75 + kin.tactileContactLevel * 1.25) * darkFieldBoost;
    }

    // Opposable Bionic Thumb (index 0 in kin.fingerCurls)
    const thumbCurl = kin.fingerCurls[0];
    thumbRig.cmc.rotation.z = 0.64 - kin.thumbOpposition * 0.54;
    thumbRig.cmc.rotation.y = 0.42 + kin.thumbOpposition * 0.88;
    thumbRig.cmc.rotation.x = 0.18 + thumbCurl * 0.48;
    thumbRig.mcp.rotation.x = 0.12 + thumbCurl * 0.72;
    thumbRig.ip.rotation.x = 0.08 + thumbCurl * 0.64;

    scratchColor.copy(colTipIdle).lerp(colTipGrasp, kin.tactileContactLevel);
    thumbRig.tipLedMat.color.copy(scratchColor);
    thumbRig.tipLedMat.emissive.copy(scratchColor);
    thumbRig.tipLedMat.emissiveIntensity = (0.75 + kin.tactileContactLevel * 1.25) * darkFieldBoost;

    // Luminous Calibration Sphere inside palm cavity
    const floatBob = (1.0 - kin.tactileContactLevel * 0.75) * 0.016 * Math.sin(simTime * 2.8);
    calibrationSphereGroup.position.set(
      0.0,
      0.275 + kin.sphereLiftOffset * 0.25 + floatBob,
      0.172 - kin.tactileContactLevel * 0.022,
    );
    const sScale = 0.96 + kin.sphereGlowIntensity * 0.1;
    calibrationSphereCore.scale.setScalar(sScale);
    calibrationRingA.rotation.y = simTime * (0.9 + kin.kalmanFocusGain * 1.4);
    calibrationRingA.rotation.x = simTime * 0.55;
    calibrationRingB.rotation.z = -simTime * (1.1 + kin.closedLoopLockLevel * 1.2);

    sphereCoreMat.color.copy(colCyan).lerp(colGold, kin.tactileContactLevel * 0.55);
    sphereCoreMat.emissive.copy(colTipIdle).lerp(colEmerald, kin.tactileContactLevel * 0.75);
    sphereCoreMat.emissiveIntensity = (0.55 + kin.sphereGlowIntensity * 1.35) * darkFieldBoost;
    sphereHaloMat.opacity = 0.35 + kin.sphereGlowIntensity * 0.62;
    calibrationRingA.scale.setScalar(1.0 + kin.tactileContactLevel * 0.22);
    calibrationRingB.scale.setScalar(1.0 + kin.tactileContactLevel * 0.16);

    // 4. Holographic Kalman Decoder Ring, Amber EMG Artifact Ring & Emerald 12ms Lock Crown
    kalmanSpinAccum += dt * kin.kalmanRingSpinSpeed;
    kalmanOuterGroup.rotation.z = kalmanSpinAccum * 0.95;
    kalmanInnerGroup.rotation.z = -kalmanSpinAccum * 1.55;
    kalmanInnerGroup.scale.setScalar(0.92 + kin.kalmanFocusGain * 0.14);

    cyanGlowMat.emissiveIntensity = (0.78 + kin.kalmanFocusGain * 0.85) * darkFieldBoost;
    goldGlowMat.emissiveIntensity = (0.65 + kin.kalmanFocusGain * 0.85) * darkFieldBoost;

    // Amber EMG Artifact / Impedance Drift Ring: jitters visibly when EMG artifact > 0, filtered cleanly out!
    const emg = kin.emgArtifactLevel;
    emgArtifactGroup.visible = emg > 0.05;
    if (emgArtifactGroup.visible) {
      const jitterX = Math.sin(simTime * 19.0) * 0.12 * emg;
      const jitterY = Math.cos(simTime * 23.0) * 0.12 * emg;
      emgArtifactGroup.rotation.set(jitterX, jitterY, simTime * (0.9 + emg * 1.8));
      emgArtifactGroup.scale.setScalar(0.88 + emg * 0.28);
      amberArtifactMat.opacity = Math.min(0.92, emg * 0.95);
      amberArtifactMat.emissiveIntensity = (0.6 + emg * 1.4) * darkFieldBoost;
    }

    // Emerald Closed-Loop 12ms Decoder Lock Crown: snaps inward and illuminates emerald in Phase 4!
    const lock = kin.closedLoopLockLevel;
    lockCrownGroup.visible = lock > 0.08;
    if (lockCrownGroup.visible) {
      lockCrownGroup.rotation.z = -simTime * (0.4 + (1.0 - lock) * 1.2);
      const radialSpread = 1.22 - lock * 0.24;
      for (let i = 0; i < lockSegments.length; i += 1) {
        lockSegments[i].scale.setScalar(radialSpread);
      }
      emeraldLockMat.opacity = Math.min(0.95, 0.15 + lock * 0.82);
      emeraldLockMat.emissiveIntensity = (0.5 + lock * 1.55) * darkFieldBoost;
    }
    wristLockHalo.visible = lock > 0.12;
    wristLockHalo.scale.setScalar(1.16 - lock * 0.16);
    wristLockHalo.rotation.z = simTime * 1.4;

    // 5. Action-Potential Spike Trains (18 Efferent Cyan-Gold + 6 Console + 6 Emerald Closed-Loop Return)
    const flowPhase = simTime * (0.42 * kin.spikeFlowSpeed);
    for (let i = 0; i < SPIKE_COUNT; i += 1) {
      if (i < 18) {
        // Efferent Action-Potential Spike Trains: Cortex -> Kalman Ring -> Bionic Hand
        const isMain = i < 12;
        const curve = isMain ? mainMotorCurve : auxMotorCurve;
        const u = (flowPhase + (i * 1.0) / (isMain ? 12 : 6)) % 1.0;
        curve.getPoint(u, scratchPos);
        curve.getTangent(u, scratchTan);
        scratchQuat.setFromUnitVectors(scratchUp, scratchTan);

        const activeMask = i / 18 <= kin.spikeBurstDensity + 0.15 ? 1.0 : 0.35;
        const pulseSize = (0.78 + 0.45 * Math.sin(u * Math.PI)) * activeMask;
        scratchScale.set(pulseSize, pulseSize * 1.35, pulseSize);
        scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
        spikeInstanced.setMatrixAt(i, scratchMat4);

        scratchColor.copy(i % 2 === 0 ? colCyan : colGold);
        spikeInstanced.setColorAt(i, scratchColor);
      } else if (i < 24) {
        // Diagnostic Cortical Spikes flowing to Scientist Telemetry Console
        const idx = i - 18;
        const u = (flowPhase * 0.85 + idx / 6) % 1.0;
        consoleCurve.getPoint(u, scratchPos);
        consoleCurve.getTangent(u, scratchTan);
        scratchQuat.setFromUnitVectors(scratchUp, scratchTan);
        const s = 0.65 + 0.35 * kin.scientistLeftArmActivity;
        scratchScale.set(s, s * 1.15, s);
        scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
        spikeInstanced.setMatrixAt(i, scratchMat4);

        scratchColor.copy(idx % 2 === 0 ? colCyan : colViolet);
        spikeInstanced.setColorAt(i, scratchColor);
      } else {
        // Emerald Closed-Loop Somatosensory Return Feedback Pulses (Bionic Hand -> Cortex!)
        const idx = i - 24;
        const ret = kin.somatosensoryReturnLevel;
        if (ret < 0.08) {
          scratchPos.set(0, -10, 0);
          scratchQuat.identity();
          scratchScale.set(0.0001, 0.0001, 0.0001);
        } else {
          const u = 1.0 - ((flowPhase * 0.9 + idx / 6) % 1.0);
          auxMotorCurve.getPoint(u, scratchPos);
          auxMotorCurve.getTangent(u, scratchTan).negate();
          scratchQuat.setFromUnitVectors(scratchUp, scratchTan);
          const s = (0.7 + 0.55 * ret) * Math.sin(u * Math.PI);
          scratchScale.set(s, s * 1.4, s);
        }
        scratchMat4.compose(scratchPos, scratchQuat, scratchScale);
        spikeInstanced.setMatrixAt(i, scratchMat4);

        scratchColor.copy(colEmerald);
        spikeInstanced.setColorAt(i, scratchColor);
      }
    }
    spikeInstanced.instanceMatrix.needsUpdate = true;
    if (spikeInstanced.instanceColor) spikeInstanced.instanceColor.needsUpdate = true;
  };

  return {
    group: root,
    setLightingMode,
    update,
  };
}
