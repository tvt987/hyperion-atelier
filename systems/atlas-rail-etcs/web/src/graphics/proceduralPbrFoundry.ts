import * as THREE from 'three';

export interface DisposableResource {
  dispose(): void;
}

export class DisposableRegistry {
  private readonly resources = new Set<DisposableResource>();
  private trackedTextures = 0;

  public track<T extends DisposableResource>(resource: T): T {
    if (!this.resources.has(resource)) {
      this.resources.add(resource);
      if (resource instanceof THREE.Texture) {
        this.trackedTextures += 1;
      }
    }
    return resource;
  }

  public trackMany(items: readonly DisposableResource[]): void {
    for (const item of items) {
      this.track(item);
    }
  }

  public get count(): number {
    return this.resources.size;
  }

  public get textureCount(): number {
    return this.trackedTextures;
  }

  public disposeAll(): void {
    for (const res of this.resources) {
      res.dispose();
    }
    this.resources.clear();
    this.trackedTextures = 0;
  }
}

export interface PbrTextureStack {
  readonly id: string;
  readonly size: number;
  readonly map: THREE.DataTexture;
  readonly normalMap: THREE.DataTexture;
  readonly roughnessMap: THREE.DataTexture;
  readonly metalnessMap?: THREE.DataTexture;
  readonly emissiveMap?: THREE.DataTexture;
  readonly heightData?: Float32Array;
  setRepeat(rx: number, ry: number): PbrTextureStack;
  dispose(): void;
}

export interface PbrGeneratorOptions {
  readonly size?: 256 | 512 | 1024;
  readonly seed?: number;
  readonly repeatX?: number;
  readonly repeatY?: number;
  readonly normalStrength?: number;
  readonly registry?: DisposableRegistry;
}

export type BrushedMetalPreset =
  | 'fluted-bronze'
  | 'champagne-gold'
  | 'brushed-titanium'
  | 'anodized-obsidian';

function hash2DPeriodic(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function valueNoisePeriodic(u: number, v: number, freq: number, seed: number): number {
  const period = Math.max(1, Math.round(freq));
  const fx = u * period;
  const fy = v * period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fade(fx - x0);
  const ty = fade(fy - y0);

  const v00 = hash2DPeriodic(x0, y0, period, seed);
  const v10 = hash2DPeriodic(x0 + 1, y0, period, seed);
  const v01 = hash2DPeriodic(x0, y0 + 1, period, seed);
  const v11 = hash2DPeriodic(x0 + 1, y0 + 1, period, seed);

  const nx0 = v00 + (v10 - v00) * tx;
  const nx1 = v01 + (v11 - v01) * tx;
  return nx0 + (nx1 - nx0) * ty;
}

function fbmPeriodic(
  u: number,
  v: number,
  baseFreq: number,
  octaves: number,
  seed: number,
  gain = 0.5,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoisePeriodic(u, v, freq, seed + i * 97);
    norm += amp;
    freq *= 2;
    amp *= gain;
  }
  return norm > 0 ? sum / norm : 0;
}

function clampByte(v: number): number {
  const n = Math.round(v * 255);
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createRgbaBuffer(size: number): Uint8Array<ArrayBuffer> {
  return new Uint8Array(new ArrayBuffer(size * size * 4));
}

function buildNormalBufferFromHeight(
  height: Float32Array,
  size: number,
  strength: number,
): Uint8Array<ArrayBuffer> {
  const out = createRgbaBuffer(size);
  const mask = size - 1;
  const isPow2 = (size & mask) === 0;
  const sample = (x: number, y: number): number => {
    const wx = isPow2 ? x & mask : ((x % size) + size) % size;
    const wy = isPow2 ? y & mask : ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      out[idx] = clampByte(nx * invLen * 0.5 + 0.5);
      out[idx + 1] = clampByte(ny * invLen * 0.5 + 0.5);
      out[idx + 2] = clampByte(nz * invLen * 0.5 + 0.5);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function wrapDataTexture(
  data: Uint8Array<ArrayBuffer>,
  size: number,
  colorSpace: THREE.ColorSpace,
  repeatX: number,
  repeatY: number,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function finalizePbrStack(
  id: string,
  size: number,
  albedoRgba: Uint8Array<ArrayBuffer>,
  height: Float32Array,
  roughRgba: Uint8Array<ArrayBuffer>,
  options: PbrGeneratorOptions,
  metalRgba?: Uint8Array<ArrayBuffer>,
  emissiveRgba?: Uint8Array<ArrayBuffer>,
  includeHeightData = false,
): PbrTextureStack {
  const repeatX = options.repeatX ?? 1;
  const repeatY = options.repeatY ?? 1;
  // Field-hardening #290/#296: clamp default stone/metal normalStrength <= 0.65 so zero bubble/zebra aliasing
  const normalStrength = Math.min(options.normalStrength ?? 0.55, 0.65);

  const normalRgba = buildNormalBufferFromHeight(height, size, normalStrength);
  const map = wrapDataTexture(albedoRgba, size, THREE.SRGBColorSpace, repeatX, repeatY);
  const normalMap = wrapDataTexture(normalRgba, size, THREE.NoColorSpace, repeatX, repeatY);
  const roughnessMap = wrapDataTexture(roughRgba, size, THREE.NoColorSpace, repeatX, repeatY);
  const metalnessMap = metalRgba
    ? wrapDataTexture(metalRgba, size, THREE.NoColorSpace, repeatX, repeatY)
    : undefined;
  const emissiveMap = emissiveRgba
    ? wrapDataTexture(emissiveRgba, size, THREE.SRGBColorSpace, repeatX, repeatY)
    : undefined;

  const allTex: THREE.DataTexture[] = [map, normalMap, roughnessMap];
  if (metalnessMap) allTex.push(metalnessMap);
  if (emissiveMap) allTex.push(emissiveMap);

  if (options.registry) {
    options.registry.trackMany(allTex);
  }

  const stack: PbrTextureStack = {
    id,
    size,
    map,
    normalMap,
    roughnessMap,
    metalnessMap,
    emissiveMap,
    heightData: includeHeightData ? height : undefined,
    setRepeat(rx: number, ry: number): PbrTextureStack {
      for (const tex of allTex) {
        tex.repeat.set(rx, ry);
      }
      return stack;
    },
    dispose(): void {
      for (const tex of allTex) {
        tex.dispose();
      }
    },
  };
  return stack;
}

// 1. Swiss Architectural Board-Formed Concrete (Viaduct Piers, Arches & Deck)
export function createArchitecturalConcretePbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 202;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  const planks = 8;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankId = Math.floor(v * planks);
    const plankLocalV = (v * planks) % 1;
    const plankShift = hash2DPeriodic(plankId, 3, 64, seed) * 0.05 - 0.025;
    const seam = plankLocalV < 0.02 || plankLocalV > 0.98 ? 1.0 : 0.0;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const aggregate = fbmPeriodic(u, v, 10, 4, seed + 11, 0.52);
      const blotch = fbmPeriodic(u, v, 3, 3, seed + 47, 0.5);
      const base = 0.64 + plankShift + (blotch - 0.5) * 0.1 + (aggregate - 0.5) * 0.08;
      const tone = clamp01(base - seam * 0.11);

      const h = clamp01(0.55 + (aggregate - 0.5) * 0.18 - seam * 0.28);
      const rg = clamp01(0.72 + (1 - aggregate) * 0.16 + seam * 0.1);

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(tone * 0.97);
      albedo[idx + 1] = clampByte(tone * 0.98);
      albedo[idx + 2] = clampByte(tone * 0.96);
      albedo[idx + 3] = 255;

      const rb = clampByte(rg);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      height[y * size + x] = h;
    }
  }

  return finalizePbrStack('architectural-concrete', size, albedo, height, rough, {
    normalStrength: 0.55,
    ...options,
  });
}

// 2. Gotthard Carved Granite Masonry Ashlar (Tunnel Portal, Retaining Wings & Viaduct Haunches)
export function createGotthardGranitePbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 311;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  const rows = 8;
  const cols = 4;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * rows);
    const localV = (v * rows) % 1;
    const stagger = (row % 2) * 0.5;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const su = (u * cols + stagger) % cols;
      const col = Math.floor(su);
      const localU = su % 1;

      const mortar = localU < 0.032 || localU > 0.968 || localV < 0.055 || localV > 0.945 ? 1.0 : 0.0;
      const blockTone = hash2DPeriodic(col, row, 32, seed) * 0.12 - 0.06;
      const grain = fbmPeriodic(u, v, 14, 4, seed + 17, 0.54);
      const quartz = valueNoisePeriodic(u * 24, v * 24, 4, seed + 71);

      const base = clamp01(0.46 + blockTone + (grain - 0.5) * 0.14 + (quartz - 0.5) * 0.06 - mortar * 0.18);
      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(base * 0.95);
      albedo[idx + 1] = clampByte(base * 0.97);
      albedo[idx + 2] = clampByte(base * 1.03);
      albedo[idx + 3] = 255;

      const rg = clamp01(0.76 + (1 - grain) * 0.14 + mortar * 0.14);
      const rb = clampByte(rg);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      height[y * size + x] = clamp01(0.62 + (grain - 0.5) * 0.2 - mortar * 0.45);
    }
  }

  return finalizePbrStack('gotthard-granite-masonry', size, albedo, height, rough, {
    normalStrength: 0.6,
    ...options,
  });
}

// 3. Crushed Granite Railway Track Ballast Bed
export function createAlpineBallastPbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 419;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const pebble = fbmPeriodic(u, v, 20, 4, seed, 0.58);
      const fine = valueNoisePeriodic(u * 36, v * 36, 4, seed + 53);
      const rust = fbmPeriodic(u, v, 5, 2, seed + 109, 0.5);
      const shade = clamp01(0.28 + pebble * 0.28 + (fine - 0.5) * 0.12);

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(shade * (1.02 + rust * 0.06));
      albedo[idx + 1] = clampByte(shade * 0.99);
      albedo[idx + 2] = clampByte(shade * 0.96);
      albedo[idx + 3] = 255;

      const rb = clampByte(clamp01(0.84 + (1 - pebble) * 0.14));
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      height[y * size + x] = clamp01(pebble * 0.72 + fine * 0.28);
    }
  }

  return finalizePbrStack('alpine-ballast', size, albedo, height, rough, {
    normalStrength: 0.58,
    ...options,
  });
}

// 4. Brushed Satin Metal (Rails, Catenary Steel Gantries, Trainset Aluminum Chassis)
export interface BrushedMetalOptions extends PbrGeneratorOptions {
  readonly preset?: BrushedMetalPreset;
}

export function createBrushedMetalPbr(options: BrushedMetalOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 303;
  const preset = options.preset ?? 'brushed-titanium';

  const palettes: Record<
    BrushedMetalPreset,
    { base: readonly [number, number, number]; metal: number; roughBase: number }
  > = {
    'fluted-bronze': { base: [0.62, 0.47, 0.31], metal: 0.9, roughBase: 0.3 },
    'champagne-gold': { base: [0.84, 0.72, 0.52], metal: 0.92, roughBase: 0.24 },
    'brushed-titanium': { base: [0.72, 0.75, 0.79], metal: 0.88, roughBase: 0.28 },
    'anodized-obsidian': { base: [0.16, 0.19, 0.24], metal: 0.82, roughBase: 0.34 },
  };

  const cfg = palettes[preset];
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Smooth satin directional brush (low-contrast to prevent zebra aliasing on ExtrudeGeometry)
      const streak = fbmPeriodic(u * 6, v * 0.5, 6, 3, seed, 0.5);
      const patina = fbmPeriodic(u, v, 3, 2, seed + 83, 0.5);
      const shade = 0.92 + (streak - 0.5) * 0.12 - (1 - patina) * 0.04;

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(cfg.base[0] * shade);
      albedo[idx + 1] = clampByte(cfg.base[1] * shade);
      albedo[idx + 2] = clampByte(cfg.base[2] * shade);
      albedo[idx + 3] = 255;

      const rb = clampByte(clamp01(cfg.roughBase + (streak - 0.5) * 0.1));
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(clamp01(cfg.metal - (1 - patina) * 0.06));
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = clamp01(0.5 + (streak - 0.5) * 0.14);
    }
  }

  return finalizePbrStack(
    `brushed-metal-${preset}`,
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.42, ...options },
    metal,
  );
}

/**
 * Normalizes planar/box UVs on ExtrudeGeometry or LatheGeometry so textures never
 * stretch or produce zebra-scratch aliasing on bevels (#290/#296).
 */
export function normalizeBoxProjectedUvs(geometry: THREE.BufferGeometry, tileScale = 0.22): void {
  const pos = geometry.getAttribute('position');
  const norm = geometry.getAttribute('normal');
  if (!pos || !norm) return;

  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (ay >= ax && ay >= az) {
      u = x * tileScale + 0.5;
      v = z * tileScale + 0.5;
    } else if (ax >= ay && ax >= az) {
      u = z * tileScale + 0.5;
      v = y * tileScale + 0.5;
    } else {
      u = x * tileScale + 0.5;
      v = y * tileScale + 0.5;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

export { clamp01, fbmPeriodic, hash2DPeriodic, lerp, valueNoisePeriodic };
