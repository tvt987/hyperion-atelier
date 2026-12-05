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
  readonly aoMap?: THREE.DataTexture;
  readonly metalnessMap?: THREE.DataTexture;
  readonly emissiveMap?: THREE.DataTexture;
  readonly heightData?: Float32Array;
  setRepeat(rx: number, ry: number): PbrTextureStack;
  dispose(): void;
}

export interface PbrGeneratorOptions {
  readonly size?: 256 | 512;
  readonly seed?: number;
  readonly repeatX?: number;
  readonly repeatY?: number;
  readonly normalStrength?: number;
  readonly registry?: DisposableRegistry;
}

export type BrushedMetalPreset = 'champagne-gold' | 'brushed-titanium' | 'anodized-obsidian';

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
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * valueNoisePeriodic(u, v, freq, seed + i * 97);
    norm += amp;
    freq *= 2;
    amp *= gain;
  }
  return norm > 0 ? sum / norm : 0;
}

interface WorleySample {
  readonly f1: number;
  readonly f2MinusF1: number;
  readonly cellId: number;
}

function worleyPeriodic(u: number, v: number, cells: number, seed: number): WorleySample {
  const period = Math.max(1, Math.round(cells));
  const fx = u * period;
  const fy = v * period;
  const cx = Math.floor(fx);
  const cy = Math.floor(fy);

  let d1 = 9.0;
  let d2 = 9.0;
  let bestId = 0;

  for (let oy = -1; oy <= 1; oy += 1) {
    for (let ox = -1; ox <= 1; ox += 1) {
      const gx = cx + ox;
      const gy = cy + oy;
      const jx = hash2DPeriodic(gx, gy, period, seed + 17);
      const jy = hash2DPeriodic(gx, gy, period, seed + 53);
      const dx = gx + jx - fx;
      const dy = gy + jy - fy;
      const dist = Math.hypot(dx, dy);
      if (dist < d1) {
        d2 = d1;
        d1 = dist;
        bestId = hash2DPeriodic(gx, gy, period, seed + 131);
      } else if (dist < d2) {
        d2 = dist;
      }
    }
  }
  return { f1: Math.min(1, d1), f2MinusF1: Math.min(1, d2 - d1), cellId: bestId };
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

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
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
  extra: {
    aoRgba?: Uint8Array<ArrayBuffer>;
    metalRgba?: Uint8Array<ArrayBuffer>;
    emissiveRgba?: Uint8Array<ArrayBuffer>;
    includeHeightData?: boolean;
  } = {},
): PbrTextureStack {
  const repeatX = options.repeatX ?? 1;
  const repeatY = options.repeatY ?? 1;
  // Rule 2: cap normalStrength <= 0.65 for clean anti-aliased micro-surface normals
  const normalStrength = Math.min(options.normalStrength ?? 0.58, 0.65);

  const normalRgba = buildNormalBufferFromHeight(height, size, normalStrength);
  const map = wrapDataTexture(albedoRgba, size, THREE.SRGBColorSpace, repeatX, repeatY);
  const normalMap = wrapDataTexture(normalRgba, size, THREE.NoColorSpace, repeatX, repeatY);
  const roughnessMap = wrapDataTexture(roughRgba, size, THREE.NoColorSpace, repeatX, repeatY);
  const aoMap = extra.aoRgba
    ? wrapDataTexture(extra.aoRgba, size, THREE.NoColorSpace, repeatX, repeatY)
    : undefined;
  const metalnessMap = extra.metalRgba
    ? wrapDataTexture(extra.metalRgba, size, THREE.NoColorSpace, repeatX, repeatY)
    : undefined;
  const emissiveMap = extra.emissiveRgba
    ? wrapDataTexture(extra.emissiveRgba, size, THREE.SRGBColorSpace, repeatX, repeatY)
    : undefined;

  const allTex: THREE.DataTexture[] = [map, normalMap, roughnessMap];
  if (aoMap) allTex.push(aoMap);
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
    aoMap,
    metalnessMap,
    emissiveMap,
    heightData: extra.includeHeightData ? height : undefined,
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

/**
 * 1. Pre-baked 512x512 Cerebral Cortex Gyri / Sulci Bump, Normal, Roughness & AO DataTexture.
 * Uses domain-warped meandering labyrinthine gyral folds + recessed sulcal crevices
 * so CorticalTopographyGLSL and cerebellum/brainstem render anatomical folding with O(1) cost.
 */
export function createCorticalGyriPbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 512;
  const seed = options.seed ?? 1106;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const ao = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      // Domain-warped organic meandering gyri folds (periodic on [0, 1]^2)
      const wx = fbmPeriodic(u, v, 4, 3, seed + 13, 0.55) - 0.5;
      const wy = fbmPeriodic(u + 0.31, v + 0.59, 4, 3, seed + 47, 0.55) - 0.5;
      const wu = u + wx * 0.19;
      const wv = v + wy * 0.19;

      // Dual-scale labyrinthine sulcal ridges (smoothstep rounded gyral crowns, crisp deep sulci)
      const band1 = Math.sin((wu * 9.0 + wv * 5.0 + wx * 4.5) * Math.PI * 2);
      const band2 = Math.cos((wv * 8.0 - wu * 6.0 + wy * 4.2) * Math.PI * 2);
      const fold = 0.58 * band1 + 0.42 * band2;
      const sulcalV = Math.abs(fold);
      const crown = clamp01(Math.pow(clamp01(sulcalV / 0.82), 0.55));

      // Secondary Worley meandering sulcal tributaries + pial micro-capillaries
      const wCell = worleyPeriodic(wu, wv, 8, seed + 89);
      const crevice = clamp01(wCell.f2MinusF1 * 2.4);
      const microVein = fbmPeriodic(u, v, 18, 2, seed + 157, 0.5);

      const h = clamp01(crown * 0.68 + crevice * 0.26 + microVein * 0.06);
      const occ = clamp01(0.28 + h * 0.72);

      // Luminous porcelain-ivory cortical grey-matter palette with subtle vascular sulcal shadow
      const r = lerp(0.68, 0.94, h) - (1 - crevice) * 0.06;
      const g = lerp(0.64, 0.91, h) - (1 - crevice) * 0.07;
      const b = lerp(0.73, 0.96, h) - (1 - crevice) * 0.04;

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(r);
      albedo[idx + 1] = clampByte(g);
      albedo[idx + 2] = clampByte(b);
      albedo[idx + 3] = 255;

      // Moist pia mater highlights on gyral crowns, matte occlusion inside sulci
      const rg = clampByte(clamp01(0.28 + (1.0 - h) * 0.42));
      rough[idx] = rg;
      rough[idx + 1] = rg;
      rough[idx + 2] = rg;
      rough[idx + 3] = 255;

      const ab = clampByte(occ);
      ao[idx] = ab;
      ao[idx + 1] = ab;
      ao[idx + 2] = ab;
      ao[idx + 3] = 255;

      height[y * size + x] = h;
    }
  }

  return finalizePbrStack(
    'cortical-gyri-sulci',
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.64, ...options },
    { aoRgba: ao, includeHeightData: true },
  );
}

/**
 * 2. Swiss Clinical Porcelain & Alabaster Ceramic PBR (Zurich observatory pedestal & cradle).
 */
export function createPorcelainAlabasterPbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 512;
  const seed = options.seed ?? 211;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const ao = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const mineral = fbmPeriodic(u, v, 5, 4, seed, 0.5);
      const satin = valueNoisePeriodic(u * 24, v * 24, 4, seed + 53);
      const radialMicro = fbmPeriodic(u * 2, v * 2, 10, 2, seed + 97, 0.5);

      const tone = 0.91 + (mineral - 0.5) * 0.06 + (satin - 0.5) * 0.02;
      const h = clamp01(0.55 + (mineral - 0.5) * 0.16 + (radialMicro - 0.5) * 0.08);

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(tone * 0.985);
      albedo[idx + 1] = clampByte(tone * 0.992);
      albedo[idx + 2] = clampByte(tone * 1.01);
      albedo[idx + 3] = 255;

      const rg = clampByte(clamp01(0.22 + (1 - mineral) * 0.14 + satin * 0.05));
      rough[idx] = rg;
      rough[idx + 1] = rg;
      rough[idx + 2] = rg;
      rough[idx + 3] = 255;

      const ab = clampByte(clamp01(0.86 + h * 0.14));
      ao[idx] = ab;
      ao[idx + 1] = ab;
      ao[idx + 2] = ab;
      ao[idx + 3] = 255;

      height[y * size + x] = h;
    }
  }

  return finalizePbrStack(
    'swiss-porcelain-alabaster',
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.42, ...options },
    { aoRgba: ao },
  );
}

/**
 * 3. Precision Brushed Titanium / Champagne Gold / Anodized Obsidian Metal PBR.
 */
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
    'champagne-gold': { base: [0.85, 0.72, 0.48], metal: 0.95, roughBase: 0.22 },
    'brushed-titanium': { base: [0.73, 0.76, 0.81], metal: 0.92, roughBase: 0.25 },
    'anodized-obsidian': { base: [0.16, 0.19, 0.25], metal: 0.86, roughBase: 0.30 },
  };
  const cfg = palettes[preset];

  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const streak = fbmPeriodic(u * 10, v * 0.4, 8, 3, seed, 0.52);
      const fine = valueNoisePeriodic(u * 36, v * 1.5, 4, seed + 41);
      const patina = fbmPeriodic(u, v, 4, 2, seed + 83, 0.5);

      const shade = 0.88 + streak * 0.16 - (1 - patina) * 0.05;
      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(cfg.base[0] * shade);
      albedo[idx + 1] = clampByte(cfg.base[1] * shade);
      albedo[idx + 2] = clampByte(cfg.base[2] * shade);
      albedo[idx + 3] = 255;

      const rb = clampByte(clamp01(cfg.roughBase + (streak - 0.5) * 0.12 + (fine - 0.5) * 0.06));
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(clamp01(cfg.metal - (1 - patina) * 0.06));
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = clamp01(0.5 + (streak - 0.5) * 0.26);
    }
  }

  return finalizePbrStack(
    `brushed-metal-${preset}`,
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.48, ...options },
    { metalRgba: metal },
  );
}

/**
 * 4. Twill Carbon-Titanium Geodesic Composite PBR.
 */
export function createForgedCarbonPbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const tx = Math.floor(u * 32);
      const ty = Math.floor(v * 32);
      const diag = (tx + ty) % 4 < 2;
      const fx = (u * 32) % 1;
      const fy = (v * 32) % 1;
      const crown = diag ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
      const sheen = (diag ? 0.34 : 0.72) * (0.65 + 0.35 * crown);

      const idx = (y * size + x) * 4;
      const lum = lerp(0.09, 0.25, sheen);
      albedo[idx] = clampByte(lum);
      albedo[idx + 1] = clampByte(lum * 1.03);
      albedo[idx + 2] = clampByte(lum * 1.12);
      albedo[idx + 3] = 255;

      const rb = clampByte(lerp(0.18, 0.42, 1 - sheen));
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(0.28 + sheen * 0.34);
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = 0.35 + crown * 0.55;
    }
  }

  return finalizePbrStack(
    'carbon-titanium-twill',
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.52, ...options },
    { metalRgba: metal },
  );
}

/**
 * 5. 1024-Channel Neural Amplifier Headstage Copper/ENIG PCB PBR.
 */
export function createCopperPcbPbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 808;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const emissive = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  const grid = 16;
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    const gy = Math.floor(v * grid);
    const lv = (v * grid) % 1;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const gx = Math.floor(u * grid);
      const lu = (u * grid) % 1;

      const cellRand = hash2DPeriodic(gx, gy, grid, seed);
      const traceH = cellRand > 0.35 && Math.abs(lv - 0.5) < 0.09;
      const traceV = cellRand < 0.62 && Math.abs(lu - 0.5) < 0.09;
      const viaDist = Math.hypot(lu - 0.5, lv - 0.5);
      const isViaPad = cellRand > 0.58 && viaDist < 0.24 && viaDist > 0.09;
      const isViaDrill = cellRand > 0.58 && viaDist <= 0.09;
      const isTrace = !isViaDrill && (traceH || traceV);
      const isActiveBus = cellRand > 0.82 && isTrace;

      const idx = (y * size + x) * 4;
      if (isViaDrill) {
        albedo[idx] = albedo[idx + 1] = albedo[idx + 2] = clampByte(0.04);
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.8);
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.1);
        emissive[idx] = emissive[idx + 1] = emissive[idx + 2] = 0;
        height[y * size + x] = 0.08;
      } else if (isViaPad) {
        albedo[idx] = clampByte(0.86);
        albedo[idx + 1] = clampByte(0.7);
        albedo[idx + 2] = clampByte(0.36);
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.18);
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.95);
        emissive[idx] = emissive[idx + 1] = emissive[idx + 2] = 0;
        height[y * size + x] = 0.88;
      } else if (isTrace) {
        albedo[idx] = clampByte(0.24);
        albedo[idx + 1] = clampByte(0.22);
        albedo[idx + 2] = clampByte(0.32);
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.25);
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.68);
        if (isActiveBus) {
          emissive[idx] = clampByte(0.42);
          emissive[idx + 1] = clampByte(0.28);
          emissive[idx + 2] = clampByte(0.95);
        } else {
          emissive[idx] = emissive[idx + 1] = emissive[idx + 2] = 0;
        }
        height[y * size + x] = 0.74;
      } else {
        const weave = valueNoisePeriodic(u * 24, v * 24, 4, seed + 19) * 0.03;
        albedo[idx] = clampByte(0.08 + weave);
        albedo[idx + 1] = clampByte(0.1 + weave);
        albedo[idx + 2] = clampByte(0.16 + weave);
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.42);
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.16);
        emissive[idx] = emissive[idx + 1] = emissive[idx + 2] = 0;
        height[y * size + x] = 0.44 + weave;
      }
      albedo[idx + 3] = 255;
      rough[idx + 3] = 255;
      metal[idx + 3] = 255;
      emissive[idx + 3] = 255;
    }
  }

  return finalizePbrStack(
    'headstage-copper-pcb',
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.58, ...options },
    { metalRgba: metal, emissiveRgba: emissive },
  );
}
