import * as THREE from 'three';
import {
  BASIN_BLOCK_DEPTH,
  BASIN_BLOCK_WIDTH,
  COASTLINE_WORLD_X,
  evaluateBasinElevation,
  type DisposableRegistry,
} from '../graphics';
import {
  createChamferedSlabGeometry,
  createGraniteBoulderGeometry,
  createMultiTierConiferCrownGeometry,
  createSurveyBoatGeometry,
  normalizePlanarBoxUvs,
} from './seismicGeometryBuilders';

export interface UrbanContextRefs {
  readonly boatGroupA: THREE.Group;
  readonly boatGroupB: THREE.Group;
}

export function buildTowerCrown(
  registry: DisposableRegistry,
  concreteMat: THREE.Material,
  metalMat: THREE.Material,
  beaconHex: string,
): THREE.Group {
  const grp = new THREE.Group();
  const parapetGeo = registry.track(createChamferedSlabGeometry(4.45, 4.45, 0.34, 0.32, 0.03));
  grp.add(new THREE.Mesh(parapetGeo, concreteMat));

  // Stepped rooftop mechanical & tuned-mass damper housing
  const mechGeo = registry.track(createChamferedSlabGeometry(2.65, 2.65, 0.78, 0.24, 0.03));
  const mech = new THREE.Mesh(mechGeo, metalMat);
  mech.position.y = 0.34;
  mech.castShadow = true;
  grp.add(mech);

  const canopyGeo = registry.track(createChamferedSlabGeometry(3.25, 3.25, 0.14, 0.28, 0.02));
  const canopy = new THREE.Mesh(canopyGeo, concreteMat);
  canopy.position.y = 1.12;
  grp.add(canopy);

  const spireGeo = registry.track(new THREE.CylinderGeometry(0.045, 0.1, 2.2, 10));
  const spire = new THREE.Mesh(spireGeo, metalMat);
  spire.position.set(0.58, 2.2, -0.45);
  grp.add(spire);

  const beaconGeo = registry.track(new THREE.SphereGeometry(0.16, 12, 10));
  const beaconMat = registry.track(new THREE.MeshBasicMaterial({ color: beaconHex, toneMapped: false }));
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0.58, 3.35, -0.45);
  grp.add(beacon);

  return grp;
}

export function populateCoastalUrbanContext(
  scene: THREE.Scene,
  registry: DisposableRegistry,
  isSwiftShader: boolean,
  mats: {
    readonly concreteMat: THREE.Material;
    readonly travertineMat: THREE.Material;
    readonly titaniumMat: THREE.Material;
    readonly bridgeDeckMat: THREE.Material;
    readonly cityGlassMat: THREE.Material;
  },
): UrbanContextRefs {
  const tmpMat4 = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();

  // 1. Curated Coastal Urban Mid-Rise District (18 varied glazed architectural buildings kept strictly West & North of
  //    the Hero Twin Towers Plaza x=[2.5..15.5], z=[-9.5..12.5] so BOTH hero towers & LRB moat stay 100% unobstructed!)
  const glassFootprints: Array<[number, number, number, number, number]> = [
    [-2.4, -14.8, 3.4, 2.6, 4.4], [2.4, -15.4, 3.8, 2.8, 5.2], [7.6, -15.6, 3.2, 2.6, 4.0],
    [12.2, -14.2, 3.0, 2.4, 3.0], [-6.6, -10.4, 3.2, 2.5, 3.0], [-1.8, -9.2, 3.6, 2.8, 4.6],
    [-6.8, -4.6, 3.0, 2.4, 2.8], [-2.0, -3.4, 3.4, 2.6, 3.8], [-6.6, 1.4, 3.0, 2.6, 2.6],
    [-1.6, 2.6, 3.2, 2.6, 3.5], [-5.8, 7.6, 3.2, 2.4, 2.5], [-1.4, 8.8, 3.0, 2.4, 3.0],
    [-5.2, -16.8, 3.2, 2.4, 2.9], [0.4, -18.2, 3.4, 2.4, 3.2], [5.8, -18.8, 3.6, 2.4, 3.4],
    [10.8, -18.2, 3.0, 2.2, 2.5], [-9.0, -11.4, 2.6, 2.4, 2.2], [-8.8, -1.8, 2.6, 2.2, 2.2],
  ];

  const boxGeo = registry.track(new THREE.BoxGeometry(1, 1, 1));
  const chamferCapGeo = registry.track(createChamferedSlabGeometry(1.0, 1.0, 0.24, 0.14, 0.02));
  const glassShafts = new THREE.InstancedMesh(boxGeo, mats.cityGlassMat, glassFootprints.length);
  const glassPodiums = new THREE.InstancedMesh(boxGeo, mats.travertineMat, glassFootprints.length);
  const glassRoofs = new THREE.InstancedMesh(chamferCapGeo, mats.titaniumMat, glassFootprints.length);
  glassShafts.castShadow = true;
  glassShafts.receiveShadow = true;
  glassPodiums.receiveShadow = true;

  for (let i = 0; i < glassFootprints.length; i++) {
    const [bx, bz, bw, bd, bh] = glassFootprints[i];
    const groundY = evaluateBasinElevation(bx, bz);

    tmpPos.set(bx, groundY + 0.34, bz);
    tmpQuat.identity();
    tmpScale.set(bw * 1.08, 0.72, bd * 1.08);
    tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
    glassPodiums.setMatrixAt(i, tmpMat4);

    tmpPos.set(bx, groundY + 0.7 + bh * 0.5, bz);
    tmpScale.set(bw, bh, bd);
    tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
    glassShafts.setMatrixAt(i, tmpMat4);

    tmpPos.set(bx, groundY + 0.7 + bh, bz);
    tmpScale.set(bw * 0.94, 1.0, bd * 0.94);
    tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
    glassRoofs.setMatrixAt(i, tmpMat4);
  }
  glassPodiums.instanceMatrix.needsUpdate = true;
  glassShafts.instanceMatrix.needsUpdate = true;
  glassRoofs.instanceMatrix.needsUpdate = true;
  scene.add(glassPodiums, glassShafts, glassRoofs);

  // Sculpted Coastal Seismic Telemetry Observatory Pavilion (replaces plain foreground boxes!)
  const obsX = -2.2;
  const obsZ = 13.8;
  const obsY = evaluateBasinElevation(obsX, obsZ);
  const obsGroup = new THREE.Group();
  obsGroup.position.set(obsX, obsY, obsZ);
  const obsPlinth = new THREE.Mesh(registry.track(createChamferedSlabGeometry(4.2, 3.2, 0.55, 0.35, 0.04)), mats.travertineMat);
  obsPlinth.receiveShadow = true;
  obsGroup.add(obsPlinth);
  const obsCore = new THREE.Mesh(registry.track(new THREE.CylinderGeometry(1.05, 1.18, 0.95, 20)), mats.concreteMat);
  obsCore.position.set(-0.4, 0.98, 0);
  obsCore.castShadow = true;
  obsGroup.add(obsCore);
  const obsDome = new THREE.Mesh(
    registry.track(new THREE.SphereGeometry(1.02, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    mats.titaniumMat,
  );
  obsDome.position.set(-0.4, 1.44, 0);
  obsDome.castShadow = true;
  obsGroup.add(obsDome);
  const obsMast = new THREE.Mesh(registry.track(new THREE.CylinderGeometry(0.05, 0.09, 2.2, 10)), mats.titaniumMat);
  obsMast.position.set(1.2, 1.55, -0.35);
  obsGroup.add(obsMast);
  const obsBeacon = new THREE.Mesh(
    registry.track(new THREE.SphereGeometry(0.14, 10, 8)),
    registry.track(new THREE.MeshBasicMaterial({ color: '#38bdf8', toneMapped: false })),
  );
  obsBeacon.position.set(1.2, 2.7, -0.35);
  obsGroup.add(obsBeacon);
  scene.add(obsGroup);

  // 2. Smooth Continuous Curved Waterfront Seawall Quay (zero jagged staircase boxes!)
  const seawallPts = 36;
  const wallShape = new THREE.Shape();
  const zMin = -BASIN_BLOCK_DEPTH * 0.5;
  const zMax = BASIN_BLOCK_DEPTH * 0.5;
  const sampleCoast = (wz: number) =>
    COASTLINE_WORLD_X +
    Math.sin(wz * 0.14 + 0.4) * 1.4 +
    Math.cos(wz * 0.08 - 0.9) * 0.8;

  for (let i = 0; i <= seawallPts; i++) {
    const wz = zMin + (i / seawallPts) * (zMax - zMin);
    const cx = sampleCoast(wz) + 0.15;
    if (i === 0) wallShape.moveTo(cx, -wz);
    else wallShape.lineTo(cx, -wz);
  }
  for (let i = seawallPts; i >= 0; i--) {
    const wz = zMin + (i / seawallPts) * (zMax - zMin);
    const cx = sampleCoast(wz) - 1.35;
    wallShape.lineTo(cx, -wz);
  }
  wallShape.closePath();

  const seawallGeo = registry.track(
    normalizePlanarBoxUvs(
      new THREE.ExtrudeGeometry(wallShape, {
        depth: 1.42,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 1,
      }).rotateX(-Math.PI / 2),
      0.24,
    ),
  );
  const seawallMesh = new THREE.Mesh(seawallGeo, mats.concreteMat);
  seawallMesh.position.y = -0.18;
  seawallMesh.receiveShadow = true;
  scene.add(seawallMesh);

  // 3. Sculpted Coastal Cable-Stayed Bay Bridge
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(0, 0, -15.6);
  scene.add(bridgeGroup);

  const deckGeo = registry.track(new THREE.BoxGeometry(34, 0.48, 2.35));
  const deck = new THREE.Mesh(deckGeo, mats.bridgeDeckMat);
  deck.position.set(27.5, 3.1, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  bridgeGroup.add(deck);

  const pylonParts = new THREE.InstancedMesh(boxGeo, mats.concreteMat, 12);
  const pylonXs = [21.5, 33.5];
  let pIdx = 0;
  for (const px of pylonXs) {
    tmpPos.set(px, 0.35, 0);
    tmpQuat.identity();
    tmpScale.set(1.6, 1.4, 3.8);
    tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
    pylonParts.setMatrixAt(pIdx++, tmpMat4);
    for (const lz of [-1.25, 1.25]) {
      tmpPos.set(px, 5.4, lz);
      tmpScale.set(0.62, 10.6, 0.56);
      tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
      pylonParts.setMatrixAt(pIdx++, tmpMat4);
    }
    for (const cy of [3.1, 8.2, 10.2]) {
      tmpPos.set(px, cy, 0);
      tmpScale.set(0.55, 0.46, 2.8);
      tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
      pylonParts.setMatrixAt(pIdx++, tmpMat4);
    }
  }
  pylonParts.instanceMatrix.needsUpdate = true;
  pylonParts.castShadow = true;
  bridgeGroup.add(pylonParts);

  const cableGeo = registry.track(new THREE.CylinderGeometry(0.032, 0.032, 1.0, 5));
  const cables = new THREE.InstancedMesh(cableGeo, mats.titaniumMat, 32);
  const upVec = new THREE.Vector3(0, 1, 0);
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  let cIdx = 0;

  for (const px of pylonXs) {
    for (const lz of [-1.18, 1.18]) {
      for (const side of [-1, 1]) {
        for (let k = 1; k <= 4; k++) {
          pA.set(px, 5.8 + k * 1.12, lz);
          pB.set(px + side * (1.6 + k * 1.45), 3.3, lz);
          dir.subVectors(pB, pA);
          const len = dir.length();
          mid.addVectors(pA, pB).multiplyScalar(0.5);
          tmpQuat.setFromUnitVectors(upVec, dir.normalize());
          tmpScale.set(1, len, 1);
          tmpMat4.compose(mid, tmpQuat, tmpScale);
          cables.setMatrixAt(cIdx++, tmpMat4);
        }
      }
    }
  }
  cables.instanceMatrix.needsUpdate = true;
  bridgeGroup.add(cables);

  // 4. Organic Multi-Tier Foothill Coastal Pines w/ Flared Bark Trunks & Granite Outcrops (Rules 4 & 8)
  const treeCount = 78;
  const trunkGeo = registry.track(new THREE.CylinderGeometry(0.065, 0.135, 1.05, 7));
  trunkGeo.translate(0, 0.44, 0);
  const trunkMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.92, metalness: 0.02 }),
  );
  const crownGeo = registry.track(createMultiTierConiferCrownGeometry());
  const crownMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  crowns.castShadow = !isSwiftShader;

  let placed = 0;
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const colorScratch = new THREE.Color();
  let guard = 0;
  while (placed < treeCount && guard < 900) {
    guard++;
    const wx = -BASIN_BLOCK_WIDTH * 0.45 + nextRand() * 21.0;
    const wz = (nextRand() - 0.5) * (BASIN_BLOCK_DEPTH * 0.86);
    if (Math.hypot(wx + 12, wz - 2) < 3.6) continue;
    // Keep elevated Shinkansen viaduct & western tunnel portal corridor clear of trees
    if (Math.abs(wz - 18.2) < 2.8 && wx > -17.5) continue;
    const wy = evaluateBasinElevation(wx, wz);
    if (wy < 1.38) continue;

    const scale = 0.72 + nextRand() * 0.58;
    const tiltX = (nextRand() - 0.5) * 0.09;
    const tiltZ = (nextRand() - 0.5) * 0.09;
    tmpEuler.set(tiltX, nextRand() * Math.PI * 2, tiltZ);
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(scale, scale * (0.92 + nextRand() * 0.2), scale);

    tmpPos.set(wx, wy - 0.08 * scale, wz);
    tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
    trunks.setMatrixAt(placed, tmpMat4);
    crowns.setMatrixAt(placed, tmpMat4);

    // Rich sunlit Pacific Monterey-pine foliage variation grounded for ACES Filmic
    colorScratch.setHSL(0.31 + (nextRand() - 0.5) * 0.05, 0.36, 0.24 + nextRand() * 0.11);
    crowns.setColorAt(placed, colorScratch);
    placed++;
  }
  trunks.count = placed;
  crowns.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  scene.add(trunks, crowns);

  // Smoothly subdivided coastal granite boulder outcrops grounded firmly into hillside slopes (Rule 4)
  const boulderCount = 22;
  const boulderGeo = registry.track(createGraniteBoulderGeometry());
  const boulderMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#8f8b80', roughness: 0.86, metalness: 0.05 }),
  );
  const boulders = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
  let bPlaced = 0;
  let bGuard = 0;
  while (bPlaced < boulderCount && bGuard < 300) {
    bGuard++;
    const wx = -BASIN_BLOCK_WIDTH * 0.44 + nextRand() * 19.5;
    const wz = (nextRand() - 0.5) * (BASIN_BLOCK_DEPTH * 0.84);
    if (Math.abs(wz - 18.2) < 2.8 && wx > -17.5) continue;
    const wy = evaluateBasinElevation(wx, wz);
    if (wy < 1.65) continue;
    const sc = 0.48 + nextRand() * 0.65;
    tmpEuler.set((nextRand() - 0.5) * 0.35, nextRand() * Math.PI * 2, (nextRand() - 0.5) * 0.35);
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(sc * (0.9 + nextRand() * 0.35), sc * 0.72, sc * (0.85 + nextRand() * 0.35));
    tmpPos.set(wx, wy - 0.14 * sc, wz);
    tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
    boulders.setMatrixAt(bPlaced++, tmpMat4);
  }
  boulders.count = bPlaced;
  boulders.instanceMatrix.needsUpdate = true;
  scene.add(boulders);

  // 5. Sculpted Hydrographic Research Vessels w/ Raked Pilothouse, Radar Mast & Stern Sonar A-Frame (v5)
  const boatGeo = registry.track(createSurveyBoatGeometry());
  const deckHouseGeo = registry.track(createChamferedSlabGeometry(1.06, 0.56, 0.28, 0.14, 0.03));
  const bridgeVisorGeo = registry.track(createChamferedSlabGeometry(0.68, 0.48, 0.26, 0.12, 0.02));
  const gantryStrutGeo = registry.track(new THREE.CylinderGeometry(0.024, 0.028, 0.68, 6));
  const radarBarGeo = registry.track(new THREE.BoxGeometry(0.10, 0.06, 0.44));
  const sonarPodGeo = registry.track(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 8));
  sonarPodGeo.rotateZ(Math.PI / 2);

  const boatHullMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.32, metalness: 0.22 }),
  );
  const boatStripeMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.34, metalness: 0.42 }),
  );
  const bridgeGlassMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.18, metalness: 0.65 }),
  );
  const sonarOrangeMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.36, metalness: 0.28 }),
  );

  const makeVessel = () => {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(boatGeo, boatHullMat);
    hull.position.y = -0.06;
    hull.userData.ignoreSightline = true;
    g.add(hull);

    const deckHouse = new THREE.Mesh(deckHouseGeo, boatStripeMat);
    deckHouse.position.set(-0.08, 0.32, 0);
    deckHouse.userData.ignoreSightline = true;
    g.add(deckHouse);

    const bridge = new THREE.Mesh(bridgeVisorGeo, bridgeGlassMat);
    bridge.position.set(0.10, 0.58, 0);
    bridge.rotation.z = -0.08;
    bridge.userData.ignoreSightline = true;
    g.add(bridge);

    const mast = new THREE.Mesh(gantryStrutGeo, mats.titaniumMat);
    mast.position.set(0.08, 1.02, 0);
    mast.scale.set(0.85, 0.72, 0.85);
    mast.userData.ignoreSightline = true;
    g.add(mast);

    const radar = new THREE.Mesh(radarBarGeo, boatHullMat);
    radar.position.set(0.08, 1.28, 0);
    radar.userData.ignoreSightline = true;
    g.add(radar);

    // Stern hydrographic multibeam A-frame gantry + orange ocean-bottom-seismometer tow pods
    for (const side of [-1, 1]) {
      const aLeg = new THREE.Mesh(gantryStrutGeo, mats.titaniumMat);
      aLeg.position.set(-1.26, 0.56, side * 0.22);
      aLeg.rotation.set(side * -0.18, 0, 0.28);
      aLeg.userData.ignoreSightline = true;
      g.add(aLeg);

      const pod = new THREE.Mesh(sonarPodGeo, sonarOrangeMat);
      pod.position.set(-1.02, 0.42, side * 0.20);
      pod.userData.ignoreSightline = true;
      g.add(pod);
    }
    return g;
  };
  const boatGroupA = makeVessel();
  const boatGroupB = makeVessel();
  scene.add(boatGroupA, boatGroupB);

  return { boatGroupA, boatGroupB };
}
