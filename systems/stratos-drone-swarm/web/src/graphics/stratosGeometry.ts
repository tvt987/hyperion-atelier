import * as THREE from 'three';
import {
  CANYON_WORLD_SIZE,
  sampleAlpineCanyonHeight,
  sampleCanyonRiverCenterX,
} from './stratosShaders';

/**
 * Zero-dependency BufferGeometry merger normalizing non-indexed position, normal,
 * and UV buffers so multi-part sculpted aerospace airframes compile into ONE InstancedMesh.
 */
export function mergeGeometriesNormalized(
  parts: readonly THREE.BufferGeometry[],
): THREE.BufferGeometry {
  const expanded: THREE.BufferGeometry[] = [];
  let totalVerts = 0;

  for (const src of parts) {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute('position');
    if (!g.getAttribute('uv')) {
      const uvArr = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uvArr[i * 2] = pos.getX(i) * 0.35 + 0.5;
        uvArr[i * 2 + 1] = pos.getZ(i) * 0.35 + 0.5;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    }
    totalVerts += pos.count;
    expanded.push(g);
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let vOffset = 0;
  for (const g of expanded) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const count = pos.count;

    for (let i = 0; i < count; i++) {
      const i3 = (vOffset + i) * 3;
      const i2 = (vOffset + i) * 2;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);
      normals[i3] = norm.getX(i);
      normals[i3 + 1] = norm.getY(i);
      normals[i3 + 2] = norm.getZ(i);
      uvs[i2] = uv.getX(i);
      uvs[i2 + 1] = uv.getY(i);
    }
    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * World-space box UV normalizer so vertical faces & horizontal aprons maintain
 * uniform texel density (Field-Hardening Rule 2.1).
 */
export function applyWorldBoxUvs(geo: THREE.BufferGeometry, scale = 0.45): void {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  if (!pos || !norm) return;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));
    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x * scale;
      uvs[i * 2 + 1] = z * scale;
    } else if (nx >= nz) {
      uvs[i * 2] = z * scale;
      uvs[i * 2 + 1] = y * scale;
    } else {
      uvs[i * 2] = x * scale;
      uvs[i * 2 + 1] = y * scale;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Builds the 112x112 (25,088 tris) Alpine SAR Mountain Canyon terrain mesh
 * matching sampleAlpineCanyonHeight() 1:1 (Squadron 11D Section 0.2 Cap).
 */
export function buildAlpineCanyonTerrainGeometry(segments = 112): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(CANYON_WORLD_SIZE, CANYON_WORLD_SIZE, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const half = CANYON_WORLD_SIZE * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleAlpineCanyonHeight(x, z);
    pos.setY(i, y);
    // Align UVs directly with bakeAlpineTerrainDataTexture(u, v)
    uv.setXY(i, (x + half) / CANYON_WORLD_SIZE, (z + half) / CANYON_WORLD_SIZE);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the sinuous glacial canyon fjord water ribbon following sampleCanyonRiverCenterX(z).
 */
export function buildAlpineRiverGeometry(waterY: number): THREE.BufferGeometry {
  const segZ = 56;
  const segX = 8;
  const lengthZ = CANYON_WORLD_SIZE;
  const widthX = 34;

  const geo = new THREE.PlaneGeometry(widthX, lengthZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const localX = pos.getX(i);
    const z = pos.getZ(i);
    const cx = sampleCanyonRiverCenterX(z);
    pos.setXYZ(i, cx + localX, waterY, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted Fixed-Wing / Quad-Tiltrotor Carbon UAV Airframe (~240 tris):
 * blended fuselage, aerodynamic nose, swept carbon wings + upturned winglets,
 * twin rotor booms with 4 machined motor nacelles, dorsal UWB fairing & underslung EO/IR pod.
 */
export function buildSculptedTiltrotorUavGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Central blended diamond fuselage (extruded & tapered)
  const hull = new THREE.CylinderGeometry(0.36, 0.56, 2.3, 6);
  hull.rotateX(Math.PI / 2);
  hull.scale(1.18, 0.42, 1.0);
  parts.push(hull);

  // 2. Sculpted aerodynamic forward nose cone (radome)
  const nose = new THREE.ConeGeometry(0.42, 0.95, 6);
  nose.rotateX(-Math.PI / 2);
  nose.scale(1.05, 0.44, 1.0);
  nose.translate(0, -0.02, -1.52);
  parts.push(nose);

  // 3. Dorsal avionics & UWB dome spine
  const spine = new THREE.BoxGeometry(0.46, 0.22, 1.32);
  spine.translate(0, 0.21, -0.06);
  parts.push(spine);

  // 4. Swept fixed wings (port & starboard beveled airfoils)
  for (const side of [-1, 1]) {
    const wing = new THREE.BoxGeometry(1.85, 0.08, 0.62);
    wing.rotateY(side * -0.34);
    wing.rotateZ(side * 0.05);
    wing.translate(side * 1.15, 0.04, 0.14);
    parts.push(wing);

    // Upturned carbon winglets
    const winglet = new THREE.BoxGeometry(0.08, 0.42, 0.44);
    winglet.rotateZ(side * -0.26);
    winglet.translate(side * 2.02, 0.24, 0.44);
    parts.push(winglet);

    // Twin forward/aft tiltrotor longitudinal carbon booms
    const boom = new THREE.CylinderGeometry(0.065, 0.065, 2.38, 6);
    boom.rotateX(Math.PI / 2);
    boom.translate(side * 1.18, 0.06, 0.04);
    parts.push(boom);

    // Forward & aft machined motor nacelles (bolted onto boom ends)
    for (const mz of [-1.12, 1.16]) {
      const nacelle = new THREE.CylinderGeometry(0.15, 0.17, 0.26, 6);
      nacelle.translate(side * 1.18, 0.14, mz);
      parts.push(nacelle);
    }
  }

  // 5. V-tail stabilizers at aft fuselage
  for (const side of [-1, 1]) {
    const tail = new THREE.BoxGeometry(0.68, 0.06, 0.36);
    tail.rotateZ(side * 0.56);
    tail.rotateY(side * -0.18);
    tail.translate(side * 0.36, 0.24, 1.12);
    parts.push(tail);
  }

  // 6. Underslung EO/IR + LiDAR gimbal turret sphere
  const gimbal = new THREE.OctahedronGeometry(0.24, 1);
  gimbal.translate(0, -0.24, -0.58);
  parts.push(gimbal);

  const merged = mergeGeometriesNormalized(parts);
  applyWorldBoxUvs(merged, 0.55);
  return merged;
}

/**
 * Blurred counter-rotating tiltrotor disc geometry (packed into 1 InstancedMesh for all 4*N rotors).
 */
export function buildBlurredRotorDiscGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const ring = new THREE.RingGeometry(0.16, 0.72, 10);
  ring.rotateX(-Math.PI / 2);
  parts.push(ring);

  // Two crisp flat blade silhouettes for rotation motion cues
  const blade1 = new THREE.PlaneGeometry(1.36, 0.12);
  blade1.rotateX(-Math.PI / 2);
  blade1.translate(0, 0.02, 0);
  parts.push(blade1);

  const blade2 = new THREE.PlaneGeometry(0.12, 1.36);
  blade2.rotateX(-Math.PI / 2);
  blade2.translate(0, 0.02, 0);
  parts.push(blade2);

  return mergeGeometriesNormalized(parts);
}

/**
 * Tactical state LED strobe beacon + dorsal orientation collar (1 InstancedMesh with instanceColor).
 */
export function buildNavStrobeHaloGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const dome = new THREE.OctahedronGeometry(0.3, 0);
  dome.translate(0, 0.44, -0.14);
  parts.push(dome);

  const halo = new THREE.RingGeometry(1.56, 1.82, 14);
  halo.rotateX(-Math.PI / 2);
  halo.translate(0, 0.08, 0);
  parts.push(halo);

  return mergeGeometriesNormalized(parts);
}

/**
 * Grounded tapered bark trunk for instanced alpine spruce groves (sunk below y = -0.8m for zero slope gap).
 */
export function buildSpruceTrunkGeometry(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.14, 0.34, 3.6, 6);
  trunk.translate(0, 1.0, 0);
  const flare = new THREE.ConeGeometry(0.52, 0.9, 6);
  flare.translate(0, -0.35, 0);
  return mergeGeometriesNormalized([trunk, flare]);
}

/**
 * Multi-tier draped Norway/Alpine spruce foliage geometry (Field-Hardening Rule 8:
 * 5 scalloped overhanging bough whorls + pointed leader spire, ZERO octagonal soccer-ball blobs!).
 */
export function buildMultiTierConiferGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tiers: ReadonlyArray<readonly [number, number, number, number]> = [
    [1.45, 2.05, 1.85, 0.0],
    [2.55, 1.72, 1.65, 0.34],
    [3.65, 1.38, 1.48, 0.72],
    [4.68, 1.02, 1.32, 1.15],
    [5.62, 0.66, 1.24, 1.62],
  ];

  for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
    const [baseY, radius, height, rotOff] = tiers[tIdx];
    const radialSegs = 10;
    const cone = new THREE.ConeGeometry(radius, height, radialSegs, 2, false);
    const pos = cone.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const r = Math.hypot(vx, vz);
      if (r > 0.05) {
        const ang = Math.atan2(vz, vx) + rotOff;
        // Scalloped draped spruce boughs: alternating branch lobes that droop gracefully at tips
        const lobe = 0.84 + 0.24 * Math.cos(ang * 5.0) + 0.08 * Math.sin(ang * 3.0 + tIdx);
        const droop = vy < 0 ? -0.22 * (r / radius) * lobe : 0.0;
        pos.setXYZ(i, vx * lobe, vy + droop, vz * lobe);
      }
    }
    pos.needsUpdate = true;
    cone.computeVertexNormals();
    cone.translate((tIdx % 2 === 0 ? 1 : -1) * 0.06, baseY + height * 0.42, 0);
    parts.push(cone);
  }

  // Slender pointed spruce leader spire at crown apex
  const spire = new THREE.ConeGeometry(0.26, 1.05, 7);
  spire.translate(0, 6.45, 0);
  parts.push(spire);

  return mergeGeometriesNormalized(parts);
}

/**
 * Sculpted angular snow-settled Alpine gneiss erratic boulder with flattened grounded base
 * (eliminates floating oval spheres on canyon slopes — Rule 4).
 */
export function buildSculptedAlpineBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(2.15, 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const cleaveA = Math.sin(x * 1.4 + z * 0.9) * 0.24;
    const cleaveB = Math.cos(z * 1.6 - y * 1.1) * 0.18;
    x *= 1.08 + cleaveA * 0.35;
    z *= 0.96 + cleaveB * 0.35;
    // Flatten & widen underside skirt so boulder anchors deep into canyon soil/snow
    if (y < -0.35) {
      y = -0.35 + (y + 0.35) * 0.45;
      x *= 1.14;
      z *= 1.14;
    } else {
      y *= 0.78 + cleaveA * 0.22;
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  applyWorldBoxUvs(geo, 0.38);
  return geo;
}

/**
 * Builds a curved aerodynamic ribbon strip along a 3D spline for alpine canyon wind-shear visualization.
 */
export function buildWindShearRibbonGeometry(
  controlPoints: readonly THREE.Vector3[],
  width = 1.4,
  segments = 36,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([...controlPoints]);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const binormal = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPoint(t);
    curve.getTangent(t, tangent).normalize();
    binormal.crossVectors(tangent, up).normalize();
    if (binormal.lengthSq() < 0.01) {
      binormal.set(1, 0, 0);
    }
    const halfW = width * 0.5;
    positions.push(
      pt.x - binormal.x * halfW,
      pt.y - binormal.y * halfW,
      pt.z - binormal.z * halfW,
    );
    positions.push(
      pt.x + binormal.x * halfW,
      pt.y + binormal.y * halfW,
      pt.z + binormal.z * halfW,
    );
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(t, 0, t, 1);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export interface TacticalPropMaterials {
  readonly obsidianMetal: THREE.MeshStandardMaterial;
  readonly brushedTitanium: THREE.MeshStandardMaterial;
  readonly concrete: THREE.MeshStandardMaterial;
  readonly pcbEmitter: THREE.MeshStandardMaterial;
  readonly tireRubber: THREE.MeshStandardMaterial;
  readonly darkGlass: THREE.MeshStandardMaterial;
  readonly crimsonEmissive: THREE.MeshStandardMaterial;
  readonly cyanEmissive: THREE.MeshStandardMaterial;
  readonly amberEmissive: THREE.MeshStandardMaterial;
  readonly shadowDiscMat: THREE.MeshBasicMaterial;
}

/**
 * Sculpted 8x8 Mobile Electronic-Warfare Jammer Truck (repositionable live on terrain click).
 * All axles, chassis, roof flange, hydraulic mast & canted phased-array panel bolted cleanly.
 */
export function buildMobileEwJammerTruckGroup(mats: TacticalPropMaterials): {
  group: THREE.Group;
  antennaHead: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = 'ew-jammer-truck-8x8';

  // Soft contact-shadow grounding disc (Rule 4)
  const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(6.2, 24), mats.shadowDiscMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.08;
  group.add(shadowDisc);

  // Chassis spine
  const chassisGeo = new THREE.BoxGeometry(3.3, 0.72, 9.6);
  applyWorldBoxUvs(chassisGeo, 0.38);
  const chassis = new THREE.Mesh(chassisGeo, mats.obsidianMetal);
  chassis.position.set(0, 1.38, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Armored sloped forward cab
  const cabGeo = new THREE.BoxGeometry(3.15, 2.05, 2.85);
  applyWorldBoxUvs(cabGeo, 0.42);
  const cab = new THREE.Mesh(cabGeo, mats.obsidianMetal);
  cab.position.set(0, 2.68, -3.15);
  cab.castShadow = true;
  group.add(cab);

  // Armored front windshield visor
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.72, 0.16), mats.darkGlass);
  windshield.position.set(0, 3.05, -4.58);
  windshield.rotation.x = -0.18;
  group.add(windshield);

  // Twin blackout headlights
  for (const hx of [-1.08, 1.08]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.12), mats.amberEmissive);
    lamp.position.set(hx, 2.08, -4.62);
    group.add(lamp);
  }

  // Rear armored EW shelter module
  const shelterGeo = new THREE.BoxGeometry(3.25, 2.5, 5.95);
  applyWorldBoxUvs(shelterGeo, 0.36);
  const shelter = new THREE.Mesh(shelterGeo, mats.obsidianMetal);
  shelter.position.set(0, 2.95, 1.55);
  shelter.castShadow = true;
  shelter.receiveShadow = true;
  group.add(shelter);

  // Brushed-titanium roof mounting flange & generator cooling stacks
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.32, 12), mats.brushedTitanium);
  flange.position.set(0, 4.34, 1.6);
  group.add(flange);

  // 8x8 heavy off-road wheels + recessed hubs (merged per tire/hub for minimal draw calls)
  const wheelParts: THREE.BufferGeometry[] = [];
  const hubParts: THREE.BufferGeometry[] = [];
  const axleZ = [-3.4, -1.2, 1.5, 3.65];
  for (const az of axleZ) {
    for (const side of [-1, 1]) {
      const tire = new THREE.CylinderGeometry(0.86, 0.86, 0.62, 16);
      tire.rotateZ(Math.PI / 2);
      tire.translate(side * 1.72, 0.86, az);
      wheelParts.push(tire);

      const hub = new THREE.CylinderGeometry(0.42, 0.42, 0.68, 10);
      hub.rotateZ(Math.PI / 2);
      hub.translate(side * 1.72, 0.86, az);
      hubParts.push(hub);
    }
  }
  const wheelsMesh = new THREE.Mesh(mergeGeometriesNormalized(wheelParts), mats.tireRubber);
  wheelsMesh.castShadow = true;
  group.add(wheelsMesh);

  const hubsMesh = new THREE.Mesh(mergeGeometriesNormalized(hubParts), mats.brushedTitanium);
  group.add(hubsMesh);

  // Hydraulic elevated EW mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 3.8, 10), mats.brushedTitanium);
  mast.position.set(0, 6.2, 1.6);
  mast.castShadow = true;
  group.add(mast);

  // Rotating Phased-Array EW Jammer Antenna Head
  const antennaHead = new THREE.Group();
  antennaHead.position.set(0, 8.2, 1.6);

  const arrayBack = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.95, 0.38), mats.obsidianMetal);
  arrayBack.rotation.x = -0.22;
  antennaHead.add(arrayBack);

  const arrayFace = new THREE.Mesh(new THREE.BoxGeometry(3.15, 1.72, 0.14), mats.pcbEmitter);
  arrayFace.position.set(0, 0.04, -0.22);
  arrayFace.rotation.x = -0.22;
  antennaHead.add(arrayFace);

  const warningBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), mats.crimsonEmissive);
  warningBeacon.position.set(0, 1.28, 0.1);
  antennaHead.add(warningBeacon);

  group.add(antennaHead);
  return { group, antennaHead };
}

/**
 * Forward Operating Radar Outpost grounded on the SW alpine cliff overlook.
 */
export function buildForwardRadarOutpostGroup(mats: TacticalPropMaterials): {
  group: THREE.Group;
  radarDish: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = 'forward-radar-outpost';

  // Concrete reinforced bunker foundation skirted deep so no cliff edge gaps show
  const padGeo = new THREE.CylinderGeometry(12.5, 14.2, 4.6, 8);
  applyWorldBoxUvs(padGeo, 0.35);
  const pad = new THREE.Mesh(padGeo, mats.concrete);
  pad.position.y = -1.6;
  pad.receiveShadow = true;
  pad.castShadow = true;
  group.add(pad);

  // C2 Operations Shelter Bunker
  const bunkerGeo = new THREE.BoxGeometry(7.6, 3.4, 5.2);
  applyWorldBoxUvs(bunkerGeo, 0.38);
  const bunker = new THREE.Mesh(bunkerGeo, mats.concrete);
  bunker.position.set(-2.4, 2.3, 1.2);
  bunker.castShadow = true;
  bunker.receiveShadow = true;
  group.add(bunker);

  // Armored observation slit window
  const slit = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.75, 0.16), mats.darkGlass);
  slit.position.set(-2.4, 2.95, -1.42);
  group.add(slit);

  // Helipad beacon ring on concrete deck
  const padRing = new THREE.Mesh(new THREE.RingGeometry(3.6, 4.0, 28), mats.amberEmissive);
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.set(4.8, 0.74, 0.5);
  group.add(padRing);

  // Lattice Radar Mast bolted onto bunker roof flange
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.92, 9.4, 6), mats.brushedTitanium);
  tower.position.set(-2.4, 8.6, 1.2);
  tower.castShadow = true;
  group.add(tower);

  // Rotating Surveillance Radar Dish assembly
  const radarDish = new THREE.Group();
  radarDish.position.set(-2.4, 13.6, 1.2);

  const dishHub = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.8, 10), mats.obsidianMetal);
  radarDish.add(dishHub);

  const dishBar = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.1, 0.32), mats.brushedTitanium);
  dishBar.position.set(0, 0.45, -0.35);
  radarDish.add(dishBar);

  const feedHorn = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.38, 0.16), mats.cyanEmissive);
  feedHorn.position.set(0, 0.45, -0.56);
  radarDish.add(feedHorn);

  group.add(radarDish);
  return { group, radarDish };
}

/**
 * Builds the 4 corner perimeter UWB DS-TWR Ground Anchor Transceiver Towers grounded cleanly on terrain.
 */
export function buildUwbAnchorTowersGroup(
  anchors: readonly (readonly [number, number, number])[],
  mats: TacticalPropMaterials,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'uwb-ground-anchor-towers';

  const baseParts: THREE.BufferGeometry[] = [];
  const mastParts: THREE.BufferGeometry[] = [];
  const headParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];

  for (const [ax, , az] of anchors) {
    const groundY = Math.max(1.0, sampleAlpineCanyonHeight(ax, az));

    const pad = new THREE.CylinderGeometry(1.4, 1.85, 1.8, 6);
    pad.translate(ax, groundY + 0.2, az);
    baseParts.push(pad);

    const mast = new THREE.CylinderGeometry(0.22, 0.34, 6.2, 8);
    mast.translate(ax, groundY + 3.9, az);
    mastParts.push(mast);

    const head = new THREE.BoxGeometry(1.15, 0.9, 1.15);
    head.translate(ax, groundY + 7.2, az);
    headParts.push(head);

    const beacon = new THREE.OctahedronGeometry(0.65, 1);
    beacon.translate(ax, groundY + 8.3, az);
    glowParts.push(beacon);
  }

  const bases = new THREE.Mesh(mergeGeometriesNormalized(baseParts), mats.concrete);
  bases.receiveShadow = true;
  group.add(bases);

  const masts = new THREE.Mesh(mergeGeometriesNormalized(mastParts), mats.brushedTitanium);
  masts.castShadow = true;
  group.add(masts);

  const heads = new THREE.Mesh(mergeGeometriesNormalized(headParts), mats.pcbEmitter);
  group.add(heads);

  const glows = new THREE.Mesh(mergeGeometriesNormalized(glowParts), mats.cyanEmissive);
  group.add(glows);

  return group;
}
