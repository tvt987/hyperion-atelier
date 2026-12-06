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
  setRepeat(rx: number, ry: number): PbrTextureStack;
  dispose(): void;
}

export interface PbrGeneratorOptions {
  readonly size?: 128 | 256 | 512;
  readonly seed?: number;
  readonly repeatX?: number;
  readonly repeatY?: number;
  readonly normalStrength?: number;
  readonly lowCostTier?: boolean;
  readonly registry?: DisposableRegistry;
}

export type BrushedMetalPreset =
  | 'fluted-copper-nb3sn'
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
  // Rule 2: Cap procedural normal strength <= 0.65 to prevent harsh micro-aliasing
  const safeStrength = Math.min(0.65, Math.max(0.05, strength));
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

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * safeStrength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * safeStrength;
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
  lowCostTier = false,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(0.35, repeatX), Math.max(0.35, repeatY));
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = lowCostTier ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = lowCostTier ? 1 : 4;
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
): PbrTextureStack {
  const repeatX = Math.max(0.35, options.repeatX ?? 1);
  const repeatY = Math.max(0.35, options.repeatY ?? 1);
  const normalStrength = Math.min(0.65, options.normalStrength ?? 0.55);
  const lowCost = Boolean(options.lowCostTier);

  const normalRgba = buildNormalBufferFromHeight(height, size, normalStrength);
  const map = wrapDataTexture(albedoRgba, size, THREE.SRGBColorSpace, repeatX, repeatY, lowCost);
  const normalMap = wrapDataTexture(normalRgba, size, THREE.NoColorSpace, repeatX, repeatY, lowCost);
  const roughnessMap = wrapDataTexture(roughRgba, size, THREE.NoColorSpace, repeatX, repeatY, lowCost);
  const metalnessMap = metalRgba
    ? wrapDataTexture(metalRgba, size, THREE.NoColorSpace, repeatX, repeatY, lowCost)
    : undefined;
  const emissiveMap = emissiveRgba
    ? wrapDataTexture(emissiveRgba, size, THREE.SRGBColorSpace, repeatX, repeatY, lowCost)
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
    setRepeat(rx: number, ry: number): PbrTextureStack {
      for (const tex of allTex) {
        tex.repeat.set(Math.max(0.35, rx), Math.max(0.35, ry));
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

/** 1. Board-Formed Cadarache Concrete Bioshield Wall PBR (3 textures) */
export function createArchitecturalConcretePbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 202;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  const planks = 6;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankId = Math.floor(v * planks);
    const plankLocalV = (v * planks) % 1;
    const plankShift = hash2DPeriodic(plankId, 3, 64, seed) * 0.06 - 0.03;
    const seam = plankLocalV < 0.022 || plankLocalV > 0.978 ? 1.0 : 0.0;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const aggregate = fbmPeriodic(u, v, 10, 4, seed + 11, 0.55);
      const blotch = fbmPeriodic(u, v, 3, 3, seed + 47, 0.5);

      // Formwork tie-rod cones
      const tieU = ((u * 2 + 0.25) % 1) - 0.5;
      const tieV = ((v * 3 + 0.5) % 1) - 0.5;
      const tieDist = Math.hypot(tieU, tieV * 0.65);
      const tieHole = tieDist < 0.034 ? 1 - tieDist / 0.034 : 0;

      // Cool slate-violet Cadarache radiation-shielding heavy concrete
      const base = 0.29 + plankShift + (blotch - 0.5) * 0.11 + (aggregate - 0.5) * 0.09;
      const tone = clamp01(base - seam * 0.09 - tieHole * 0.14);

      const h = clamp01(0.55 + (aggregate - 0.5) * 0.2 - seam * 0.35 - tieHole * 0.48);
      const rg = clamp01(0.72 + (1 - aggregate) * 0.16 + seam * 0.1);

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(tone * 0.94);
      albedo[idx + 1] = clampByte(tone * 0.92);
      albedo[idx + 2] = clampByte(tone * 1.06);
      albedo[idx + 3] = 255;

      const rb = clampByte(rg);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;
      height[y * size + x] = h;
    }
  }

  return finalizePbrStack('cadarache-bioshield-concrete', size, albedo, height, rough, {
    normalStrength: 0.58,
    ...options,
  });
}

/** 2. Superconducting Nb3Sn Copper-Titanium / Cryo-Titanium / Anodized Obsidian Metal PBR (4 textures) */
export interface BrushedMetalOptions extends PbrGeneratorOptions {
  readonly preset?: BrushedMetalPreset;
  readonly flutedRibs?: number;
}

export function createBrushedMetalPbr(options: BrushedMetalOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 303;
  const preset = options.preset ?? 'fluted-copper-nb3sn';
  const flutedRibs = options.flutedRibs ?? (preset === 'fluted-copper-nb3sn' ? 14 : 0);

  const palettes: Record<
    BrushedMetalPreset,
    { base: readonly [number, number, number]; metal: number; roughBase: number }
  > = {
    'fluted-copper-nb3sn': { base: [0.76, 0.48, 0.30], metal: 0.93, roughBase: 0.25 },
    'brushed-titanium': { base: [0.56, 0.60, 0.68], metal: 0.91, roughBase: 0.28 },
    'anodized-obsidian': { base: [0.16, 0.15, 0.23], metal: 0.86, roughBase: 0.32 },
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
      const streak = fbmPeriodic(u * 10, v * 0.4, 6, 3, seed, 0.5);
      const fine = valueNoisePeriodic(u * 32, v * 2.0, 4, seed + 41);
      const flute = flutedRibs > 0 ? 0.5 + 0.5 * Math.cos(u * flutedRibs * Math.PI * 2) : 0.5;
      const patina = fbmPeriodic(u, v, 4, 3, seed + 83, 0.5);

      const shade = 0.86 + streak * 0.18 + (flute - 0.5) * 0.15 - (1 - patina) * 0.06;
      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(cfg.base[0] * shade);
      albedo[idx + 1] = clampByte(cfg.base[1] * shade);
      albedo[idx + 2] = clampByte(cfg.base[2] * shade);
      albedo[idx + 3] = 255;

      const rg = clamp01(cfg.roughBase + (streak - 0.5) * 0.13 + (fine - 0.5) * 0.07 + (1 - flute) * 0.08);
      const rb = clampByte(rg);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(clamp01(cfg.metal - (1 - patina) * 0.06));
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = clamp01(0.45 + flute * 0.4 + (streak - 0.5) * 0.14);
    }
  }

  return finalizePbrStack(
    `brushed-metal-${preset}`,
    size,
    albedo,
    height,
    rough,
    { normalStrength: flutedRibs > 0 ? 0.62 : 0.45, ...options },
    metal,
  );
}

/** 3. Beryllium / Carbon First-Wall Blanket Armor Tile PBR (4 textures) */
export function createFirstWallBlanketPbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 505;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  const tilesU = 8;
  const tilesV = 6;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const ty = Math.floor(v * tilesV);
    const lv = (v * tilesV) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const tx = Math.floor(u * tilesU);
      const lu = (u * tilesU) % 1;
      const gap = lu < 0.055 || lu > 0.945 || lv < 0.06 || lv > 0.94 ? 1.0 : 0.0;
      const tileVar = hash2DPeriodic(tx, ty, 16, seed) * 0.14;
      const grain = fbmPeriodic(u * 4, v * 4, 8, 3, seed + 19, 0.5);
      // Central cooling bolt dimple per blanket module
      const dBolt = Math.hypot(lu - 0.5, lv - 0.5);
      const bolt = dBolt < 0.09 ? 1.0 - dBolt / 0.09 : 0.0;

      const lum = clamp01(0.24 + tileVar + (grain - 0.5) * 0.08 - gap * 0.18 - bolt * 0.08);
      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(lum * 0.95);
      albedo[idx + 1] = clampByte(lum * 0.98);
      albedo[idx + 2] = clampByte(lum * 1.12);
      albedo[idx + 3] = 255;

      const rb = clampByte(clamp01(0.32 + gap * 0.35 + (1 - grain) * 0.12));
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(clamp01(0.84 - gap * 0.4));
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = clamp01(0.68 - gap * 0.55 - bolt * 0.25 + (grain - 0.5) * 0.08);
    }
  }

  return finalizePbrStack(
    'beryllium-first-wall-blanket',
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.6, ...options },
    metal,
  );
}

/** 4. Control Gallery Observation Glazing & Diagnostic Panel PBR (5 textures incl. emissiveMap) */
export function createGalleryGlazingPbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 404;
  const cols = 6;
  const rows = 2;

  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const emissive = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const cellY = Math.floor(v * rows);
    const lv = (v * rows) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cellX = Math.floor(u * cols);
      const lu = (u * cols) % 1;

      const isFrame = lu < 0.06 || lu > 0.94 || lv < 0.08 || lv > 0.92;
      const cellSeed = hash2DPeriodic(cellX, cellY, 16, seed + 61);
      const lit = cellSeed > 0.28;
      const idx = (y * size + x) * 4;

      if (isFrame) {
        albedo[idx] = clampByte(0.14);
        albedo[idx + 1] = clampByte(0.13);
        albedo[idx + 2] = clampByte(0.20);
        albedo[idx + 3] = 255;
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.32);
        rough[idx + 3] = 255;
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.86);
        metal[idx + 3] = 255;
        emissive[idx] = emissive[idx + 1] = emissive[idx + 2] = 0;
        emissive[idx + 3] = 255;
        height[y * size + x] = 0.85;
      } else {
        albedo[idx] = clampByte(0.11);
        albedo[idx + 1] = clampByte(0.14);
        albedo[idx + 2] = clampByte(0.24);
        albedo[idx + 3] = 255;
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.1);
        rough[idx + 3] = 255;
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.2);
        metal[idx + 3] = 255;
        height[y * size + x] = 0.3;

        if (lit) {
          const glow = 0.45 + 0.55 * lv;
          const warm = cellSeed > 0.68;
          emissive[idx] = clampByte(lerp(0.45, warm ? 0.98 : 0.56, glow));
          emissive[idx + 1] = clampByte(lerp(0.32, warm ? 0.62 : 0.78, glow));
          emissive[idx + 2] = clampByte(lerp(0.68, warm ? 0.34 : 0.96, glow));
          emissive[idx + 3] = 255;
        } else {
          emissive[idx] = emissive[idx + 1] = emissive[idx + 2] = 0;
          emissive[idx + 3] = 255;
        }
      }
    }
  }

  return finalizePbrStack(
    'control-gallery-glazing',
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.52, ...options },
    metal,
    emissive,
  );
}

/** 5. Diagnostic Deck Floor Plate PBR with Safety Exclusion Ring & Grooves (4 textures) */
export function createDiagnosticDeckPbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 707;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  const plates = 6;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const lv = (v * plates) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const lu = (u * plates) % 1;
      const seam = lu < 0.025 || lu > 0.975 || lv < 0.025 || lv > 0.975 ? 1.0 : 0.0;
      const grit = fbmPeriodic(u * 4, v * 4, 8, 3, seed, 0.5);
      // Subtle floor tread diamond hatch
      const tread = 0.5 + 0.5 * Math.sin((u + v) * 96) * Math.sin((u - v) * 96);

      const base = 0.16 + (grit - 0.5) * 0.06 + tread * 0.025 - seam * 0.08;
      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(clamp01(base * 0.96));
      albedo[idx + 1] = clampByte(clamp01(base * 0.94));
      albedo[idx + 2] = clampByte(clamp01(base * 1.15));
      albedo[idx + 3] = 255;

      const rb = clampByte(clamp01(0.42 + (1 - grit) * 0.16 + seam * 0.28));
      rough[idx] = rough[idx + 1] = rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(clamp01(0.72 - seam * 0.35));
      metal[idx] = metal[idx + 1] = metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = clamp01(0.55 + tread * 0.15 - seam * 0.45);
    }
  }

  return finalizePbrStack(
    'diagnostic-floor-deck',
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.48, ...options },
    metal,
  );
}
