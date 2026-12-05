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

/** Multi-tier softly sculpted 4-crown coastal pine geometry (zero lollipop spheres or flat 2D triangles!). */
export function createMultiTierConiferCrownGeometry(): THREE.BufferGeometry {
  const tiers: Array<{ y: number; r: number; h: number }> = [
    { y: 0.65, r: 0.64, h: 0.92 },
    { y: 1.18, r: 0.52, h: 0.86 },
    { y: 1.66, r: 0.39, h: 0.78 },
    { y: 2.08, r: 0.24, h: 0.62 },
  ];
  const radialSegs = 9;
  const positions: number[] = [];
  const indices: number[] = [];

  for (const tier of tiers) {
    const apexIdx = positions.length / 3;
    positions.push(0, tier.y + tier.h, 0);
    const ringStart = apexIdx + 1;
    for (let s = 0; s < radialSegs; s++) {
      const ang = (s / radialSegs) * Math.PI * 2 + tier.y * 0.75;
      const jitter = 0.86 + ((s * 37) % 11) * 0.024;
      positions.push(Math.cos(ang) * tier.r * jitter, tier.y, Math.sin(ang) * tier.r * jitter);
    }
    for (let s = 0; s < radialSegs; s++) {
      const cur = ringStart + s;
      const nxt = ringStart + ((s + 1) % radialSegs);
      indices.push(apexIdx, nxt, cur);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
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

/** Sculpted coastal hydrographic survey boat hull (flared bow + normalized UVs). */
export function createSurveyBoatGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-1.35, -0.36);
  shape.lineTo(0.85, -0.36);
  shape.lineTo(1.55, 0.0);
  shape.lineTo(0.85, 0.36);
  shape.lineTo(-1.35, 0.36);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return normalizePlanarBoxUvs(geo, 0.5);
}
