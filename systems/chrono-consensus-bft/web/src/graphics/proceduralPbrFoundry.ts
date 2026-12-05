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
  gain = 0.5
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
  strength: number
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
  repeatY: number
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
  metalRgba?: Uint8Array<ArrayBuffer>
): PbrTextureStack {
  const repeatX = Math.max(0.35, options.repeatX ?? 1);
  const repeatY = Math.max(0.35, options.repeatY ?? 1);
  const normalStrength = Math.min(0.62, options.normalStrength ?? 0.55);

  const normalRgba = buildNormalBufferFromHeight(height, size, normalStrength);
  const map = wrapDataTexture(albedoRgba, size, THREE.SRGBColorSpace, repeatX, repeatY);
  const normalMap = wrapDataTexture(normalRgba, size, THREE.NoColorSpace, repeatX, repeatY);
  const roughnessMap = wrapDataTexture(roughRgba, size, THREE.NoColorSpace, repeatX, repeatY);
  const metalnessMap = metalRgba
    ? wrapDataTexture(metalRgba, size, THREE.NoColorSpace, repeatX, repeatY)
    : undefined;

  const allTex: THREE.DataTexture[] = [map, normalMap, roughnessMap];
  if (metalnessMap) allTex.push(metalnessMap);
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
    }
  };
  return stack;
}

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
    const plankShift = hash2DPeriodic(plankId, 3, 64, seed) * 0.05 - 0.025;
    const seam = plankLocalV < 0.02 || plankLocalV > 0.98 ? 1.0 : 0.0;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const aggregate = fbmPeriodic(u, v, 10, 4, seed + 11, 0.52);
      const blotch = fbmPeriodic(u, v, 3, 3, seed + 47, 0.5);
      const base = 0.22 + plankShift + (blotch - 0.5) * 0.08 + (aggregate - 0.5) * 0.07;
      const tone = clamp01(base - seam * 0.07);

      const h = clamp01(0.55 + (aggregate - 0.5) * 0.2 - seam * 0.35);
      const rg = clamp01(0.58 + (1 - aggregate) * 0.22 + seam * 0.14);

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(tone * 0.88);
      albedo[idx + 1] = clampByte(tone * 0.96);
      albedo[idx + 2] = clampByte(tone * 1.18);
      albedo[idx + 3] = 255;

      const rb = clampByte(rg);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      height[y * size + x] = h;
    }
  }

  return finalizePbrStack('honed-indigo-basalt', size, albedo, height, rough, {
    normalStrength: 0.55,
    ...options
  });
}

export interface BrushedMetalOptions extends PbrGeneratorOptions {
  readonly preset?: BrushedMetalPreset;
  readonly flutedRibs?: number;
}

export function createBrushedMetalPbr(options: BrushedMetalOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 303;
  const preset = options.preset ?? 'fluted-bronze';
  const flutedRibs = options.flutedRibs ?? (preset === 'fluted-bronze' ? 16 : 0);

  const palettes: Record<
    BrushedMetalPreset,
    { base: readonly [number, number, number]; metal: number; roughBase: number }
  > = {
    'fluted-bronze': { base: [0.68, 0.52, 0.33], metal: 0.92, roughBase: 0.28 },
    'champagne-gold': { base: [0.89, 0.75, 0.46], metal: 0.94, roughBase: 0.22 },
    'brushed-titanium': { base: [0.71, 0.75, 0.81], metal: 0.92, roughBase: 0.25 },
    'anodized-obsidian': { base: [0.16, 0.20, 0.29], metal: 0.84, roughBase: 0.30 }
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
      const streak = fbmPeriodic(u * 10, v * 0.4, 6, 3, seed, 0.52);
      const fine = valueNoisePeriodic(u * 36, v * 1.5, 4, seed + 41);
      const flute = flutedRibs > 0 ? 0.5 + 0.5 * Math.cos(u * flutedRibs * Math.PI * 2) : 0.5;
      const patina = fbmPeriodic(u, v, 4, 3, seed + 83, 0.5);

      const shade = 0.86 + streak * 0.16 + (flute - 0.5) * 0.12 - (1 - patina) * 0.05;
      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(cfg.base[0] * shade);
      albedo[idx + 1] = clampByte(cfg.base[1] * shade);
      albedo[idx + 2] = clampByte(cfg.base[2] * shade);
      albedo[idx + 3] = 255;

      const rg = clamp01(cfg.roughBase + (streak - 0.5) * 0.12 + (fine - 0.5) * 0.06 + (1 - flute) * 0.06);
      const rb = clampByte(rg);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(clamp01(cfg.metal - (1 - patina) * 0.07));
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = clamp01(0.45 + flute * 0.38 + (streak - 0.5) * 0.12);
    }
  }

  return finalizePbrStack(
    `brushed-metal-${preset}`,
    size,
    albedo,
    height,
    rough,
    { normalStrength: flutedRibs > 0 ? 0.60 : 0.48, ...options },
    metal
  );
}

export function createForgedCarbonPbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 505;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const tx = Math.floor(u * 32);
      const ty = Math.floor(v * 32);
      const diag = ((tx + ty) % 4) < 2;
      const fx = (u * 32) % 1;
      const fy = (v * 32) % 1;
      const crown = diag ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
      const macro = fbmPeriodic(u, v, 4, 3, seed, 0.5);
      const sheen = (diag ? 0.38 : 0.70) * (0.68 + 0.32 * crown) * (0.88 + 0.24 * macro);
      const h = 0.35 + crown * 0.45;

      const idx = (y * size + x) * 4;
      const lum = lerp(0.08, 0.24, sheen);
      albedo[idx] = clampByte(lum * 0.92);
      albedo[idx + 1] = clampByte(lum * 0.98);
      albedo[idx + 2] = clampByte(lum * 1.16);
      albedo[idx + 3] = 255;

      const rb = clampByte(lerp(0.20, 0.46, 1 - sheen));
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(0.28 + sheen * 0.34);
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = h;
    }
  }

  return finalizePbrStack(
    'forged-carbon-twill',
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.50, ...options },
    metal
  );
}

export function createSwissLimestonePbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 616;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = fbmPeriodic(u, v, 4, 3, seed, 0.52) * 0.12;
      const strata = 0.5 + 0.32 * Math.sin((v * 10 + warp * 8) * Math.PI * 2);
      const grain = fbmPeriodic(u, v, 14, 3, seed + 31, 0.5);
      const slabU = (u * 2) % 1;
      const slabV = (v * 4) % 1;
      const joint = slabU < 0.01 || slabV < 0.012 ? 1.0 : 0.0;

      const vein = clamp01(strata * 0.55 + grain * 0.45);
      const r = lerp(0.76, 0.89, vein) - joint * 0.12;
      const g = lerp(0.75, 0.88, vein) - joint * 0.12;
      const b = lerp(0.71, 0.85, vein) - joint * 0.11;

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(r);
      albedo[idx + 1] = clampByte(g);
      albedo[idx + 2] = clampByte(b);
      albedo[idx + 3] = 255;

      const rb = clampByte(clamp01(0.46 + (1 - vein) * 0.18 + joint * 0.22));
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      height[y * size + x] = clamp01(0.56 + (vein - 0.5) * 0.18 - joint * 0.4);
    }
  }

  return finalizePbrStack('swiss-honed-limestone', size, albedo, height, rough, {
    normalStrength: 0.50,
    ...options
  });
}

export function createSignboardCanvasTexture(
  primaryText: string,
  subText: string,
  registry?: DisposableRegistry
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0d1324';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#d4a348';
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.strokeStyle = 'rgba(129, 140, 248, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

    ctx.fillStyle = '#f5b855';
    ctx.fillRect(36, 44, 14, 104);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(canvas.width - 50, 44, 14, 104);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 54px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(primaryText, canvas.width / 2, 74);

    ctx.fillStyle = '#e5b863';
    ctx.font = '600 28px Consolas, "Courier New", monospace';
    ctx.fillText(subText, canvas.width / 2, 134);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  if (registry) registry.track(tex);
  return tex;
}
