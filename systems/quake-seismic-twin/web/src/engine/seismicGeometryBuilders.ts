import * as THREE from 'three';
import {
  BASIN_BLOCK_DEPTH,
  BASIN_BLOCK_WIDTH,
  BASIN_CRUST_DEPTH,
  evaluateBasinElevation,
} from '../graphics';

/**
 * Normalizes ExtrudeGeometry UVs via clean tri-planar / box projection so
 * brushed metal & architectural stone never develop zebra-scratch bevel aliasing (#290/#296).
 */
export function normalizePlanarBoxUvs(
  geo: THREE.BufferGeometry,
  uvScale = 0.28,
): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  if (!pos || !norm) return geo;

  const uvArr = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    if (ny >= nx && ny >= nz) {
      uvArr[i * 2] = x * uvScale + 0.5;
      uvArr[i * 2 + 1] = z * uvScale + 0.5;
    } else if (nx >= ny && nx >= nz) {
      uvArr[i * 2] = z * uvScale + 0.5;
      uvArr[i * 2 + 1] = y * uvScale + 0.5;
    } else {
      uvArr[i * 2] = x * uvScale + 0.5;
      uvArr[i * 2 + 1] = y * uvScale + 0.5;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return geo;
}

/** Builds chamfered rectangular architectural slab / podium via ExtrudeGeometry with normalized UVs. */
export function createChamferedSlabGeometry(
  width: number,
  depth: number,
  height: number,
  chamfer = 0.24,
  bevelSize = 0.05,
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const c = Math.min(chamfer, hw * 0.35, hd * 0.35);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + c, -hd);
  shape.lineTo(hw - c, -hd);
  shape.lineTo(hw, -hd + c);
  shape.lineTo(hw, hd - c);
  shape.lineTo(hw - c, hd);
  shape.lineTo(-hw + c, hd);
  shape.lineTo(-hw, hd - c);
  shape.lineTo(-hw, -hd + c);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return normalizePlanarBoxUvs(geo, 0.34);
}

/** Builds displaced coastal basin top surface (96x68 <= 112x112 hard cap). */
export function createCrustalTopGeometry(segX = 96, segZ = 68): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(BASIN_BLOCK_WIDTH, BASIN_BLOCK_DEPTH, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wz = pos.getZ(i);
    pos.setY(i, evaluateBasinElevation(wx, wz));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds watertight 4-sided geological cutaway cliff skirt + bottom lithospheric slab
 * sharing exact top perimeter elevations with the displaced surface terrain.
 */
export function createWatertightCutawaySkirtGeometry(segX = 96, segZ = 68): THREE.BufferGeometry {
  const halfW = BASIN_BLOCK_WIDTH * 0.5;
  const halfD = BASIN_BLOCK_DEPTH * 0.5;
  const bottomY = -BASIN_CRUST_DEPTH;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const addWallStrip = (
    steps: number,
    sampleXZ: (t: number) => readonly [number, number],
    normalDir: readonly [number, number, number],
  ) => {
    const baseVert = positions.length / 3;
    const strataRows = 4;
    for (let r = 0; r <= strataRows; r++) {
      const rv = r / strataRows;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const [wx, wz] = sampleXZ(u);
        const topY = evaluateBasinElevation(wx, wz);
        const y = topY + (bottomY - topY) * rv;
        positions.push(wx, y, wz);
        normals.push(normalDir[0], normalDir[1], normalDir[2]);
        uvs.push(u, 1 - rv);
      }
    }
    const stride = steps + 1;
    for (let r = 0; r < strataRows; r++) {
      for (let i = 0; i < steps; i++) {
        const a = baseVert + r * stride + i;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  };

  // South (+Z hero), East (+X bay), North (-Z), West (-X mountains)
  addWallStrip(segX, (t) => [-halfW + t * BASIN_BLOCK_WIDTH, halfD], [0, 0, 1]);
  addWallStrip(segZ, (t) => [halfW, halfD - t * BASIN_BLOCK_DEPTH], [1, 0, 0]);
  addWallStrip(segX, (t) => [halfW - t * BASIN_BLOCK_WIDTH, -halfD], [0, 0, -1]);
  addWallStrip(segZ, (t) => [-halfW, -halfD + t * BASIN_BLOCK_DEPTH], [-1, 0, 0]);

  const bBase = positions.length / 3;
  positions.push(
    -halfW, bottomY, -halfD,
    halfW, bottomY, -halfD,
    halfW, bottomY, halfD,
    -halfW, bottomY, halfD,
  );
  for (let k = 0; k < 4; k++) {
    normals.push(0, -1, 0);
  }
  uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
  indices.push(bBase, bBase + 1, bBase + 2, bBase, bBase + 2, bBase + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Sweeping distant Pacific Rim coastal mountain range wrapping the western,
 * northern, and northeastern horizon beyond the bay (zero void, soft aerial depth!).
 */
export function createDistantHeadlandGeometry(): THREE.BufferGeometry {
  const segArc = 84;
  const segRad = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= segRad; r++) {
    const rv = r / segRad;
    const radius = 58 + rv * 124;
    for (let a = 0; a <= segArc; a++) {
      const au = a / segArc;
      const theta = -Math.PI * 0.36 + au * Math.PI * 1.56;
      const wx = -Math.cos(theta) * radius - 10;
      const wz = -Math.sin(theta) * radius - 12;

      const archProfile = Math.sin(rv * Math.PI);
      const endFade = Math.sin(au * Math.PI);
      const ridge1 = Math.pow(Math.sin(au * 16.0 + 0.6) * 0.5 + 0.5, 1.35);
      const ridge2 = Math.cos(au * 31.0 - rv * 4.5) * 0.5 + 0.5;
      const ridge3 = Math.sin(au * 9.0 - 0.4) * 0.5 + 0.5;
      const y = -2.6 + archProfile * endFade * (5.2 + ridge1 * 7.8 + ridge2 * 3.6 + ridge3 * 2.8);

      positions.push(wx, y, wz);
      uvs.push(au * 4.0, rv * 2.0);
    }
  }

  const stride = segArc + 1;
  for (let r = 0; r < segRad; r++) {
    for (let a = 0; a < segArc; a++) {
      const i0 = r * stride + a;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      indices.push(i0, i2, i1, i1, i2, i3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight coastal bay ocean-wedge cutaway matching the exact submerged seabed
 * curve along the South (+Z) face up to waterY (zero floating rectangular sheet!).
 */
export function createBayWaterCutawayGeometry(waterY = 0.02, segs = 36): THREE.BufferGeometry {
  const halfW = BASIN_BLOCK_WIDTH * 0.5;
  const southZ = BASIN_BLOCK_DEPTH * 0.5 + 0.03;
  const startX = 14.5;
  const endX = halfW;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const wx = startX + u * (endX - startX);
    const bedY = Math.min(waterY - 0.01, evaluateBasinElevation(wx, southZ - 0.03));
    const topY = Math.max(bedY, waterY);

    // Bottom seabed vertex (v = 0)
    positions.push(wx, bedY, southZ);
    normals.push(0, 0, 1);
    uvs.push(u, 0);

    // Top waterline vertex (v = 1)
    positions.push(wx, topY, southZ);
    normals.push(0, 0, 1);
    uvs.push(u, 1);
  }

  for (let i = 0; i < segs; i++) {
    const b0 = i * 2;
    const t0 = b0 + 1;
    const b1 = b0 + 2;
    const t1 = b0 + 3;
    indices.push(b0, b1, t0, t0, b1, t1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Organic 5-whorl wind-sculpted Pacific coastal pine geometry with scalloped drooping boughs & vertex AO (v5). */
export function createMultiTierConiferCrownGeometry(): THREE.BufferGeometry {
  const tiers: Array<{ y: number; r: number; h: number; lobes: number; ox: number; oz: number; ao: number }> = [
    { y: 0.48, r: 0.74, h: 0.88, lobes: 6, ox: 0.02, oz: -0.02, ao: 0.56 },
    { y: 0.98, r: 0.63, h: 0.84, lobes: 6, ox: -0.03, oz: 0.03, ao: 0.68 },
    { y: 1.46, r: 0.50, h: 0.78, lobes: 5, ox: 0.04, oz: 0.01, ao: 0.80 },
    { y: 1.90, r: 0.37, h: 0.70, lobes: 5, ox: -0.02, oz: -0.03, ao: 0.91 },
    { y: 2.28, r: 0.22, h: 0.58, lobes: 4, ox: 0.01, oz: 0.02, ao: 1.0 },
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

  for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
    const tier = tiers[tIdx];
    const rimVerts = tier.lobes * 2;
    const rimX: number[] = [];
    const rimY: number[] = [];
    const rimZ: number[] = [];
    const rimAo: number[] = [];

    for (let s = 0; s < rimVerts; s++) {
      const isNotch = s % 2 === 1;
      const hash = (((tIdx * 31 + s * 17 + 7) * 1103515245) >>> 16) & 255;
      const jitter = 0.84 + (hash / 255) * 0.30;
      const ang = (s / rimVerts) * Math.PI * 2 + tIdx * 0.82;
      const rad = tier.r * (isNotch ? 0.62 : 1.0) * jitter;
      const droop = isNotch ? 0.14 : -0.08 * (hash / 255);
      rimX.push(tier.ox + Math.cos(ang) * rad);
      rimY.push(tier.y + droop);
      rimZ.push(tier.oz + Math.sin(ang) * rad);
      rimAo.push(isNotch ? tier.ao * 0.82 : tier.ao);
    }

    const pushNormal = (vx: number, vy: number, vz: number) => {
      softN.set(vx, (vy - 1.3) * 0.45 + 0.55, vz).normalize().lerp(faceN, 0.38).normalize();
      normals.push(softN.x, softN.y, softN.z);
    };

    for (let s = 0; s < rimVerts; s++) {
      const nxt = (s + 1) % rimVerts;
      vA.set(tier.ox * 0.6, tier.y + tier.h, tier.oz * 0.6);
      vB.set(rimX[nxt], rimY[nxt], rimZ[nxt]);
      vC.set(rimX[s], rimY[s], rimZ[s]);
      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      faceN.crossVectors(e1, e2).normalize();

      positions.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
      pushNormal(vA.x, vA.y, vA.z);
      pushNormal(vB.x, vB.y, vB.z);
      pushNormal(vC.x, vC.y, vC.z);

      const topAo = Math.min(1.06, tier.ao * 1.05);
      colors.push(
        topAo * 0.96, topAo, topAo * 0.94,
        rimAo[nxt] * 0.94, rimAo[nxt], rimAo[nxt] * 0.92,
        rimAo[s] * 0.94, rimAo[s], rimAo[s] * 0.92,
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

/** Smoothly subdivided coastal granite boulder outcrop (detail = 2, smooth normals per Rule 4!). */
export function createGraniteBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump = 1.0 + 0.14 * Math.sin(x * 3.1 + z * 2.4) + 0.09 * Math.cos(y * 4.2 - x * 2.7);
    pos.setXYZ(i, x * bump * 1.15, y * bump * 0.68, z * bump * 0.96);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return normalizePlanarBoxUvs(geo, 0.42);
}

/** Sculpted 3D tectonic slip-vector chevron arrow mounted flush on the cutaway fault face. */
export function createSlipChevronGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.18, -0.95);
  shape.lineTo(0.18, -0.95);
  shape.lineTo(0.18, 0.25);
  shape.lineTo(0.46, 0.25);
  shape.lineTo(0.0, 1.0);
  shape.lineTo(-0.46, 0.25);
  shape.lineTo(-0.18, 0.25);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  geo.computeVertexNormals();
  return normalizePlanarBoxUvs(geo, 0.5);
}

/** Sculpted coastal hydrographic research vessel V-hull with flared bow sheerline & recessed stern deck (v5). */
export function createSurveyBoatGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-1.55, -0.38);
  shape.quadraticCurveTo(-0.35, -0.48, 0.82, -0.38);
  shape.quadraticCurveTo(1.42, -0.24, 1.82, 0.0);
  shape.quadraticCurveTo(1.42, 0.24, 0.82, 0.38);
  shape.quadraticCurveTo(-0.35, 0.48, -1.55, 0.38);
  shape.lineTo(-1.62, 0.24);
  shape.lineTo(-1.62, -0.24);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Raise flared bow sheerline & carve hydrographic V-keel along bottom
    const bowLift = x > 0.3 ? Math.pow((x - 0.3) / 1.52, 1.5) * 0.18 : 0;
    const keelPinch = y < 0.14 ? 0.72 + (y / 0.14) * 0.28 : 1.0;
    pos.setXYZ(i, x, y + bowLift, z * keelPinch);
  }
  geo.computeVertexNormals();
  return normalizePlanarBoxUvs(geo, 0.5);
}
