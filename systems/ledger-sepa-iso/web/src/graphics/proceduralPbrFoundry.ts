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
  readonly size?: 256 | 512;
  readonly seed?: number;
  readonly repeatX?: number;
  readonly repeatY?: number;
  /** Rule 2 cap: strictly <= 0.65 to prevent harsh procedural relief banding */
  readonly normalStrength?: number;
  readonly registry?: DisposableRegistry;
}

export type EuroMetalPreset =
  | 'euro-silver'
  | 'netting-gold'
  | 'cobalt-anodized'
  | 'aml-gunmetal';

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

function fbmPeriodic(u: number, v: number, baseFreq: number, octaves: number, seed: number, gain = 0.5): number {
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
  strengthInput: number,
): Uint8Array<ArrayBuffer> {
  // Rule 2: strictly cap normalStrength <= 0.65
  const strength = Math.min(0.65, Math.max(0.08, strengthInput));
  const out = createRgbaBuffer(size);
  const mask = size - 1;
  const sample = (x: number, y: number): number => height[((y & mask) * size) + (x & mask)];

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
  tex.repeat.set(Math.max(0.35, repeatX), Math.max(0.35, repeatY));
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
): PbrTextureStack {
  const repeatX = Math.max(0.35, options.repeatX ?? 1);
  const repeatY = Math.max(0.35, options.repeatY ?? 1);
  const normalStrength = Math.min(0.65, options.normalStrength ?? 0.52);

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

  options.registry?.trackMany(allTex);

  const stack: PbrTextureStack = {
    id,
    size,
    map,
    normalMap,
    roughnessMap,
    metalnessMap,
    emissiveMap,
    setRepeat(rx: number, ry: number): PbrTextureStack {
      const sx = Math.max(0.35, rx);
      const sy = Math.max(0.35, ry);
      for (const tex of allTex) tex.repeat.set(sx, sy);
      return stack;
    },
    dispose(): void {
      for (const tex of allTex) tex.dispose();
    },
  };
  return stack;
}

/** Frankfurt Honed Jura Limestone & Alabaster Ashlar Stone */
export function createFrankfurtLimestonePbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 118;
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = fbmPeriodic(u, v, 4, 3, seed, 0.52) * 0.14;
      const strata = 0.5 + 0.32 * Math.sin((v * 10 + warp * 8) * Math.PI * 2);
      const grain = fbmPeriodic(u, v, 14, 3, seed + 29, 0.5);

      const slabU = (u * 2) % 1;
      const slabV = (v * 3) % 1;
      const joint = slabU < 0.012 || slabV < 0.014 ? 1.0 : 0.0;

      const tone = clamp01(strata * 0.55 + grain * 0.45);
      const r = lerp(0.86, 0.95, tone) - joint * 0.11;
      const g = lerp(0.85, 0.94, tone) - joint * 0.11;
      const b = lerp(0.81, 0.91, tone) - joint * 0.10;

      const h = clamp01(0.56 + (tone - 0.5) * 0.18 - joint * 0.36);
      const rg = clamp01(0.46 + (1 - tone) * 0.16 + joint * 0.24);

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(r);
      albedo[idx + 1] = clampByte(g);
      albedo[idx + 2] = clampByte(b);
      albedo[idx + 3] = 255;

      const rb = clampByte(rg);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      height[y * size + x] = h;
    }
  }

  return finalizePbrStack('frankfurt-jura-limestone', size, albedo, height, rough, {
    normalStrength: 0.52,
    ...options,
  });
}

/** Brushed Euro-Silver, Netting Gold, Royal Cobalt Anodized, or AML Gunmetal */
export function createEuroMetalPbr(
  preset: EuroMetalPreset,
  options: PbrGeneratorOptions = {},
): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 307;

  const palettes: Record<
    EuroMetalPreset,
    { base: readonly [number, number, number]; metal: number; roughBase: number }
  > = {
    'euro-silver': { base: [0.80, 0.84, 0.89], metal: 0.92, roughBase: 0.24 },
    'netting-gold': { base: [0.89, 0.69, 0.28], metal: 0.94, roughBase: 0.21 },
    'cobalt-anodized': { base: [0.16, 0.36, 0.82], metal: 0.86, roughBase: 0.26 },
    'aml-gunmetal': { base: [0.17, 0.20, 0.25], metal: 0.88, roughBase: 0.30 },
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
      const streak = fbmPeriodic(u * 10, v * 0.4, 8, 3, seed, 0.5);
      const fine = valueNoisePeriodic(u * 36, v * 2.0, 4, seed + 41);
      const shade = 0.88 + streak * 0.16 + (fine - 0.5) * 0.06;

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(cfg.base[0] * shade);
      albedo[idx + 1] = clampByte(cfg.base[1] * shade);
      albedo[idx + 2] = clampByte(cfg.base[2] * shade);
      albedo[idx + 3] = 255;

      const rb = clampByte(clamp01(cfg.roughBase + (streak - 0.5) * 0.12));
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(cfg.metal);
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = clamp01(0.5 + (streak - 0.5) * 0.16);
    }
  }

  return finalizePbrStack(`euro-metal-${preset}`, size, albedo, height, rough, {
    normalStrength: 0.48,
    ...options,
  }, metal);
}

/** Unitized European Central Bank Curtain-Wall Glazing Grid (5 PBR maps incl. emissive) */
export function createEuroCurtainWallPbr(options: PbrGeneratorOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 409;
  const cols = 4;
  const rows = 4;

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

      const isFrame = lu < 0.05 || lu > 0.95 || lv < 0.045 || lv > 0.955;
      const isSpandrel = lv < 0.18;
      const glassRipple = fbmPeriodic(u, v, 6, 2, seed + 19, 0.45);
      const cellSeed = hash2DPeriodic(cellX, cellY, 8, seed + 61);
      const lit = cellSeed > 0.32 ? 1 : 0;

      const idx = (y * size + x) * 4;
      if (isFrame) {
        albedo[idx] = clampByte(0.72);
        albedo[idx + 1] = clampByte(0.77);
        albedo[idx + 2] = clampByte(0.84);
        albedo[idx + 3] = 255;
        const rb = clampByte(0.26);
        rough[idx] = rb; rough[idx + 1] = rb; rough[idx + 2] = rb; rough[idx + 3] = 255;
        const mb = clampByte(0.90);
        metal[idx] = mb; metal[idx + 1] = mb; metal[idx + 2] = mb; metal[idx + 3] = 255;
        height[y * size + x] = 0.78;
      } else if (isSpandrel) {
        albedo[idx] = clampByte(0.22 + glassRipple * 0.04);
        albedo[idx + 1] = clampByte(0.32 + glassRipple * 0.04);
        albedo[idx + 2] = clampByte(0.52 + glassRipple * 0.05);
        albedo[idx + 3] = 255;
        const rb = clampByte(0.22);
        rough[idx] = rb; rough[idx + 1] = rb; rough[idx + 2] = rb; rough[idx + 3] = 255;
        const mb = clampByte(0.48);
        metal[idx] = mb; metal[idx + 1] = mb; metal[idx + 2] = mb; metal[idx + 3] = 255;
        height[y * size + x] = 0.54;
      } else {
        albedo[idx] = clampByte(0.18 + glassRipple * 0.05);
        albedo[idx + 1] = clampByte(0.34 + glassRipple * 0.06);
        albedo[idx + 2] = clampByte(0.66 + glassRipple * 0.08);
        albedo[idx + 3] = 255;
        const rb = clampByte(0.08 + glassRipple * 0.04);
        rough[idx] = rb; rough[idx + 1] = rb; rough[idx + 2] = rb; rough[idx + 3] = 255;
        const mb = clampByte(0.18);
        metal[idx] = mb; metal[idx + 1] = mb; metal[idx + 2] = mb; metal[idx + 3] = 255;
        height[y * size + x] = 0.30 + glassRipple * 0.04;

        if (lit) {
          emissive[idx] = clampByte(0.92);
          emissive[idx + 1] = clampByte(0.84);
          emissive[idx + 2] = clampByte(0.66);
          emissive[idx + 3] = 255;
        }
      }
      if (isFrame || isSpandrel || !lit) {
        emissive[idx] = 0; emissive[idx + 1] = 0; emissive[idx + 2] = 0; emissive[idx + 3] = 255;
      }
    }
  }

  return finalizePbrStack('euro-curtain-wall', size, albedo, height, rough, {
    normalStrength: 0.56,
    ...options,
  }, metal, emissive);
}

/**
 * Rule 2 World-Space Box-UV Normalizer: guarantees uniform texel density across
 * horizontal top caps AND vertical facades (zero stretched aprons or zebra stripes).
 */
export function normalizeGeometryWorldBoxUv(geo: THREE.BufferGeometry, tileMeters = 2.2): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  let norm = geo.getAttribute('normal');
  if (!norm) {
    geo.computeVertexNormals();
    norm = geo.getAttribute('normal');
  }
  const count = pos.count;
  const uvs = new Float32Array(count * 2);
  const invTile = 1 / Math.max(0.35, tileMeters);

  for (let i = 0; i < count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      u = px * invTile;
      v = pz * invTile;
    } else if (nx >= nz) {
      u = pz * invTile;
      v = py * invTile;
    } else {
      u = px * invTile;
      v = py * invTile;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}
