import * as THREE from 'three';
import type { DisposableRegistry } from './proceduralPbrFoundry';

export const TERRAIN_WORLD_SIZE = 128;
export const TERRAIN_HALF_SIZE = TERRAIN_WORLD_SIZE * 0.5;
export const TERRAIN_SEGMENTS = 112; // 112x112 = 25,088 tris (strict Wave 11 SwiftShader cap)
export const METERS_PER_WORLD_UNIT = 38.0;

export const DEFAULT_IGNITION_XZ: readonly [number, number] = [-16.0, 16.0];
export const WUI_VILLAGE_CENTER_XZ: readonly [number, number] = [25.0, -24.0];
export const LOOKOUT_PEAK_XZ: readonly [number, number] = [34.0, -34.0];

function fract(x: number): number {
  return x - Math.floor(x);
}

function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return fract(n);
}

function smoothNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function ridgedFbm(x: number, z: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  for (let i = 0; i < 4; i++) {
    const n = smoothNoise2D(x * freq + 17.3 * i, z * freq - 11.7 * i);
    const ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
    sum += ridge * ridge * amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum;
}

/**
 * Signed distance from the winding Sierra Nevada canyon creek centerline.
 * Creek snakes roughly from NW (-48, -24) through central valley (-4, 8) to SE (46, 34).
 */
export function sampleCreekDistance(x: number, z: number): number {
  const creekCenterZ = 6.5 + x * 0.42 + Math.sin(x * 0.085 + 0.4) * 7.5 + Math.cos(x * 0.04) * 3.2;
  return Math.abs(z - creekCenterZ);
}

/**
 * Deterministic Sierra Nevada canyon topography heightfield in world units.
 * Synchronizes directional slope steepness with user slope_deg while sculpting
 * granite ridges, a winding creek gorge, a sheltered WUI bench, and distant Sierra peaks.
 */
export function sampleSierraElevation(x: number, z: number, slopeDeg = 16): number {
  const slopeGain = 0.52 + (Math.max(0, Math.min(45, slopeDeg)) / 45.0) * 0.92;

  // Sweeping NE uphill gradient (fire naturally runs upslope from SW -> NE)
  const uphill = (x * 0.145 - z * 0.155) * slopeGain;

  // Sculpted flanking Sierra granite spurs & central ridge line
  const macroRidges =
    5.8 * ridgedFbm(x * 0.026 + 3.1, z * 0.026 + 1.4) +
    2.4 * Math.sin(x * 0.068 + 0.55) * Math.cos(z * 0.062 - 0.35);

  // Fine granite crag strata
  const detail =
    0.95 * Math.sin(x * 0.19 - z * 0.14) +
    0.52 * Math.cos(x * 0.31 + z * 0.27);

  // Winding canyon creek carved cleanly into the valley floor
  const creekDist = sampleCreekDistance(x, z);
  const creekCarve = -4.6 * Math.exp(-Math.pow(creekDist / 6.8, 2));

  // Natural multi-peaked Sierra Nevada granite range framing the skyline (clamped radial = zero corner spikes!)
  const radial = Math.min(1.0, Math.hypot(x, z) / TERRAIN_HALF_SIZE);
  const angle = Math.atan2(z, x);
  const peakMod = 0.55 + 0.45 * Math.sin(angle * 5.0 + 0.8) * Math.cos(angle * 3.0 - 0.4);
  const rimT = Math.max(0, (radial - 0.58) / 0.42);
  const rimLift = rimT * rimT * (3 - 2 * rimT) * 7.8 * peakMod;

  // Lookout Peak prominence on NE skyline ridge
  const peakDist = Math.hypot(x - LOOKOUT_PEAK_XZ[0], z - LOOKOUT_PEAK_XZ[1]);
  const lookoutPeak = 3.8 * Math.exp(-Math.pow(peakDist / 11.5, 2));

  // Gentle terraced bench for rural WUI timber village so cabins sit naturally on level ground
  const wuiDist = Math.hypot(x - WUI_VILLAGE_CENTER_XZ[0], z - WUI_VILLAGE_CENTER_XZ[1]);
  const wuiFlatten = Math.exp(-Math.pow(wuiDist / 9.0, 2));

  const rawHeight = 2.6 + uphill + macroRidges + detail + creekCarve + rimLift + lookoutPeak;
  const wuiTargetY = 6.2 + slopeGain * 4.8;
  const blended = rawHeight * (1 - wuiFlatten * 0.58) + wuiTargetY * (wuiFlatten * 0.58);

  return Math.max(-2.8, blended);
}

/**
 * Computes surface normal and local slope angle (degrees) at world (x, z).
 */
export function sampleSierraNormalAndSlope(
  x: number,
  z: number,
  slopeDeg = 16,
): { normal: [number, number, number]; localSlopeDeg: number; elevation: number } {
  const eps = 0.75;
  const hC = sampleSierraElevation(x, z, slopeDeg);
  const hL = sampleSierraElevation(x - eps, z, slopeDeg);
  const hR = sampleSierraElevation(x + eps, z, slopeDeg);
  const hD = sampleSierraElevation(x, z - eps, slopeDeg);
  const hU = sampleSierraElevation(x, z + eps, slopeDeg);

  const dhdx = (hR - hL) / (2 * eps);
  const dhdz = (hU - hD) / (2 * eps);
  const nx = -dhdx;
  const ny = 1.0;
  const nz = -dhdz;
  const invLen = 1.0 / Math.hypot(nx, ny, nz);
  const gradMag = Math.hypot(dhdx, dhdz);
  const localSlopeDeg = Math.min(44, Math.max(0, (Math.atan(gradMag) * 180) / Math.PI));

  return {
    normal: [nx * invLen, ny * invLen, nz * invLen],
    localSlopeDeg,
    elevation: hC,
  };
}

export interface BakedTerrainMaps {
  readonly splatDataTexture: THREE.DataTexture;
  readonly normalDataTexture: THREE.DataTexture;
  readonly minHeight: number;
  readonly maxHeight: number;
  dispose(): void;
}

function clampByte(v: number): number {
  const n = Math.round(v * 255);
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

/**
 * Bakes static Sierra Nevada terrain hypsometry, slope, curvature, creek channel,
 * and high-resolution surface normals ONCE at init into 512x512 DataTextures.
 * Eliminates expensive per-fragment terrain FBM noise for guaranteed SwiftShader 60 FPS parity.
 */
export function bakeSierraTerrainDataTextures(
  slopeDeg = 16,
  size = 512,
  registry?: DisposableRegistry,
): BakedTerrainMaps {
  const heights = new Float32Array(size * size);
  let minH = Infinity;
  let maxH = -Infinity;

  for (let iy = 0; iy < size; iy++) {
    const v = iy / (size - 1);
    const z = (v - 0.5) * TERRAIN_WORLD_SIZE;
    for (let ix = 0; ix < size; ix++) {
      const u = ix / (size - 1);
      const x = (u - 0.5) * TERRAIN_WORLD_SIZE;
      const h = sampleSierraElevation(x, z, slopeDeg);
      heights[iy * size + ix] = h;
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
  }

  const hSpan = Math.max(maxH - minH, 1.0);
  const cellWorld = TERRAIN_WORLD_SIZE / (size - 1);
  const splatBuf = new Uint8Array(new ArrayBuffer(size * size * 4));
  const normalBuf = new Uint8Array(new ArrayBuffer(size * size * 4));

  const getH = (x: number, y: number): number => {
    const cx = x < 0 ? 0 : x >= size ? size - 1 : x;
    const cy = y < 0 ? 0 : y >= size ? size - 1 : y;
    return heights[cy * size + cx];
  };

  for (let iy = 0; iy < size; iy++) {
    const v = iy / (size - 1);
    const z = (v - 0.5) * TERRAIN_WORLD_SIZE;
    for (let ix = 0; ix < size; ix++) {
      const u = ix / (size - 1);
      const x = (u - 0.5) * TERRAIN_WORLD_SIZE;

      const hC = getH(ix, iy);
      const hL = getH(ix - 1, iy);
      const hR = getH(ix + 1, iy);
      const hD = getH(ix, iy - 1);
      const hU = getH(ix, iy + 1);

      const dhdx = (hR - hL) / (2 * cellWorld);
      const dhdz = (hU - hD) / (2 * cellWorld);

      // Micro rock grain baked into static normal map (0 fragment cost!)
      const microGrainX = (smoothNoise2D(x * 0.72 + 4.1, z * 0.72 - 2.3) - 0.5) * 0.22;
      const microGrainZ = (smoothNoise2D(x * 0.72 - 9.4, z * 0.72 + 6.7) - 0.5) * 0.22;

      const nx = -(dhdx + microGrainX);
      const ny = 1.0;
      const nz = -(dhdz + microGrainZ);
      const invLen = 1.0 / Math.hypot(nx, ny, nz);

      // R: normalized elevation [0..1]
      const elevNorm = (hC - minH) / hSpan;
      // G: normalized slope steepness [0..1]
      const slopeMag = Math.min(1.0, Math.hypot(dhdx, dhdz) * 1.45);
      // B: curvature (ridge > 0.5, concavity < 0.5) + subtle biome grain
      const laplacian = (hL + hR + hD + hU - 4 * hC) / (cellWorld * cellWorld);
      const biomeJitter = (smoothNoise2D(x * 0.16, z * 0.16) - 0.5) * 0.28;
      const curvature = Math.max(0, Math.min(1, 0.5 - laplacian * 1.8 + biomeJitter));
      // A: creek moisture / riparian mask [0..1]
      const creekDist = sampleCreekDistance(x, z);
      const creekMask = Math.max(0, Math.min(1, 1.0 - creekDist / 8.5));

      const idx = (iy * size + ix) * 4;
      splatBuf[idx] = clampByte(elevNorm);
      splatBuf[idx + 1] = clampByte(slopeMag);
      splatBuf[idx + 2] = clampByte(curvature);
      splatBuf[idx + 3] = clampByte(creekMask);

      // Store world-space normal encoded [0..1]
      normalBuf[idx] = clampByte(nx * invLen * 0.5 + 0.5);
      normalBuf[idx + 1] = clampByte(ny * invLen * 0.5 + 0.5);
      normalBuf[idx + 2] = clampByte(nz * invLen * 0.5 + 0.5);
      normalBuf[idx + 3] = 255;
    }
  }

  const splatDataTexture = new THREE.DataTexture(
    splatBuf,
    size,
    size,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  splatDataTexture.colorSpace = THREE.NoColorSpace;
  splatDataTexture.wrapS = THREE.ClampToEdgeWrapping;
  splatDataTexture.wrapT = THREE.ClampToEdgeWrapping;
  splatDataTexture.magFilter = THREE.LinearFilter;
  splatDataTexture.minFilter = THREE.LinearMipmapLinearFilter;
  splatDataTexture.generateMipmaps = true;
  splatDataTexture.needsUpdate = true;

  const normalDataTexture = new THREE.DataTexture(
    normalBuf,
    size,
    size,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  normalDataTexture.colorSpace = THREE.NoColorSpace;
  normalDataTexture.wrapS = THREE.ClampToEdgeWrapping;
  normalDataTexture.wrapT = THREE.ClampToEdgeWrapping;
  normalDataTexture.magFilter = THREE.LinearFilter;
  normalDataTexture.minFilter = THREE.LinearMipmapLinearFilter;
  normalDataTexture.generateMipmaps = true;
  normalDataTexture.needsUpdate = true;

  registry?.trackMany([splatDataTexture, normalDataTexture]);

  return {
    splatDataTexture,
    normalDataTexture,
    minHeight: minH,
    maxHeight: maxH,
    dispose(): void {
      splatDataTexture.dispose();
      normalDataTexture.dispose();
    },
  };
}

/**
 * Updates vertex Y elevations on the 112x112 terrain geometry when slope_deg changes
 * (dirty-checked outside rAF — zero per-frame allocations).
 */
export function updateSierraTerrainGeometry(
  geometry: THREE.PlaneGeometry,
  slopeDeg: number,
): void {
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, sampleSierraElevation(x, z, slopeDeg));
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}
