import * as THREE from 'three';
import type { DiurnalAtmosphereState } from './proceduralPmrem';
import type { DisposableRegistry } from './proceduralPbrFoundry';

export type SeismicOverlayMode = 'wavefield' | 'shakemap' | 'vs30' | 'xray';

export const OVERLAY_MODE_INDEX: Readonly<Record<SeismicOverlayMode, number>> = {
  wavefield: 0,
  shakemap: 1,
  vs30: 2,
  xray: 3,
};

export const BASIN_BLOCK_WIDTH = 64;
export const BASIN_BLOCK_DEPTH = 44;
export const BASIN_CRUST_DEPTH = 17.5;
export const COASTLINE_WORLD_X = 16.5;

// ---------------------------------------------------------------------------
// Deterministic Seeded Coastal Basin Topography & Baked 512x512 DataTexture
// ---------------------------------------------------------------------------

function hash2D(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function vnoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const a = hash2D(x0, y0, seed);
  const b = hash2D(x0 + 1, y0, seed);
  const c = hash2D(x0, y0 + 1, seed);
  const d = hash2D(x0 + 1, y0 + 1, seed);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

function fbm(x: number, y: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * vnoise(x * freq, y * freq, seed + i * 79);
    norm += amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return norm > 0 ? sum / norm : 0;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / span));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates exact coastal basin elevation (world Y) at local block coordinates (x, z).
 * - Western zone (x < -10): Pacific Rim folded granite/sandstone foothills rising up to +6.2m
 * - Central alluvial terrace (-10 <= x <= 15.8): Gentle coastal urban basin plain (+0.85m..+1.35m)
 *   housing the fixed-base & base-isolated twin towers and urban street grid
 * - Eastern bay shelf (x > 16.5): Drops cleanly below sea level (y = 0) into coastal bay
 */
export function evaluateBasinElevation(worldX: number, worldZ: number): number {
  const coastCurve =
    COASTLINE_WORLD_X +
    Math.sin(worldZ * 0.14 + 0.4) * 1.4 +
    Math.cos(worldZ * 0.08 - 0.9) * 0.8;

  // Seaward drop into coastal bay (below y = 0 water surface)
  if (worldX > coastCurve) {
    const seaDist = worldX - coastCurve;
    const shelfDrop = smoothstep(0, 7.5, seaDist) * 2.55;
    const ripple = (fbm(worldX * 0.18, worldZ * 0.18, 2, 311) - 0.5) * 0.25;
    return 0.72 - shelfDrop + ripple;
  }

  // Harbor seawall quay drop right along coastline
  const distToShore = coastCurve - worldX;
  const quayLip = smoothstep(0, 1.35, distToShore);

  // Flat engineered coastal alluvial terrace for downtown + twin towers
  const terraceBase = 0.72 + quayLip * 0.42;

  // Western folded bedrock foothills (x < -7.5)
  const hillMask = smoothstep(-6.5, -24.0, worldX);
  const ridgePrimary = fbm(worldX * 0.075 + 4.2, worldZ * 0.075 - 1.8, 4, 107);
  const ridgeCrest = 1 - Math.abs(fbm(worldX * 0.11 - 2.1, worldZ * 0.11 + 3.4, 3, 219) * 2 - 1);
  const foothill = hillMask * (1.2 + ridgePrimary * 3.6 + ridgeCrest * ridgeCrest * 2.45);

  // Subtle northern headland spur framing the bay behind the bridge
  const northSpurMask = smoothstep(-12.5, -21.0, worldZ) * smoothstep(2.0, -14.0, worldX);
  const northSpur = northSpurMask * (1.1 + ridgePrimary * 2.1);

  // Micro-relief on alluvial terrace (kept flat across the waterfront Twin Towers plaza x in [2.5..14.5], z in [-9.5..11.0])
  const plazaDist = Math.hypot((worldX - 8.4) * 0.13, (worldZ - 0.6) * 0.095);
  const plazaFlatten = smoothstep(0.75, 1.55, plazaDist);
  const micro = (fbm(worldX * 0.16, worldZ * 0.16, 2, 419) - 0.5) * 0.22 * plazaFlatten;

  return terraceBase + foothill + northSpur + micro;
}

/**
 * Evaluates normalized alluvial basin softness [0..1] (1 = deep soft Tokyo-Bay alluvium,
 * 0 = exposed western granite bedrock ridge). Coupled 1:1 to shader ringing & raycast Vs30.
 */
export function evaluateBasinSoftness(worldX: number, worldZ: number): number {
  const coastCurve =
    COASTLINE_WORLD_X +
    Math.sin(worldZ * 0.14 + 0.4) * 1.4 +
    Math.cos(worldZ * 0.08 - 0.9) * 0.8;
  const westTransition = smoothstep(-16.0, -4.5, worldX);
  const eastPocket = 1.0 - 0.25 * smoothstep(coastCurve, coastCurve + 10.0, worldX);
  const centerPocket =
    0.82 + 0.18 * Math.exp(-Math.pow((worldX - 6.0) / 14.0, 2) - Math.pow((worldZ + 1.0) / 16.0, 2));
  return Math.max(0.05, Math.min(1.0, westTransition * eastPocket * centerPocket));
}

export interface BakedBasinTextures {
  readonly terrainDataTex: THREE.DataTexture;
  readonly headlandDataTex: THREE.DataTexture;
}

/**
 * Bakes static elevation, slope, alluvial softness, and urban road-grid mask ONCE at init
 * into 512x512 DataTextures so fragment shaders do ZERO multi-octave terrain noise!
 */
export function bakeCrustalTerrainDataTextures(
  size: 256 | 512 = 256,
  registry?: DisposableRegistry,
): BakedBasinTextures {
  const buf = new Uint8Array(new ArrayBuffer(size * size * 4));
  const halfD = BASIN_BLOCK_DEPTH * 0.5;
  const stride = size + 2;
  const elevGrid = new Float32Array(stride * stride);
  const stepX = BASIN_BLOCK_WIDTH / Math.max(1, size - 1);
  const stepZ = BASIN_BLOCK_DEPTH / Math.max(1, size - 1);

  // Evaluate basin elevation ONCE per texel into padded grid (5x faster T=0 loadLT!)
  for (let gy = 0; gy < stride; gy++) {
    const v = (gy - 1) / Math.max(1, size - 1);
    const wz = (0.5 - v) * BASIN_BLOCK_DEPTH;
    for (let gx = 0; gx < stride; gx++) {
      const u = (gx - 1) / Math.max(1, size - 1);
      const wx = (u - 0.5) * BASIN_BLOCK_WIDTH;
      elevGrid[gy * stride + gx] = evaluateBasinElevation(wx, wz);
    }
  }

  for (let py = 0; py < size; py++) {
    const v = py / (size - 1);
    const wz = (0.5 - v) * BASIN_BLOCK_DEPTH;
    const gy = py + 1;
    for (let px = 0; px < size; px++) {
      const u = px / (size - 1);
      const wx = (u - 0.5) * BASIN_BLOCK_WIDTH;
      const gxIdx = px + 1;

      const elev = elevGrid[gy * stride + gxIdx];
      const ex = elevGrid[gy * stride + gxIdx + 1] - elevGrid[gy * stride + gxIdx - 1];
      const ez = elevGrid[(gy + 1) * stride + gxIdx] - elevGrid[(gy - 1) * stride + gxIdx];
      const slope = Math.min(1, Math.hypot(ex / (2 * stepX), ez / (2 * stepZ)) * 1.35);

      const softness = evaluateBasinSoftness(wx, wz);

      // Urban street-block grid & waterfront promenade mask on flat coastal plain
      let urbanMask = 0;
      const inUrbanX = wx > -8.5 && wx < COASTLINE_WORLD_X - 0.6;
      const inUrbanZ = Math.abs(wz) < halfD - 2.2;
      if (inUrbanX && inUrbanZ && elev > 0.92 && slope < 0.22) {
        const gx = Math.abs(((wx + 24) % 4.5) - 2.25);
        const gz = Math.abs(((wz + 24) % 4.5) - 2.25);
        const isRoad = gx > 1.92 || gz > 1.92;
        const isSeawall = wx > COASTLINE_WORLD_X - 2.4;
        urbanMask = isSeawall ? 0.95 : isRoad ? 0.72 : 0.42;
      }

      const elevNorm = Math.max(0, Math.min(1, (elev + 2.2) / 9.2));
      const idx = (py * size + px) * 4;
      buf[idx] = Math.round(elevNorm * 255);
      buf[idx + 1] = Math.round(slope * 255);
      buf[idx + 2] = Math.round(softness * 255);
      buf[idx + 3] = Math.round(urbanMask * 255);
    }
  }

  const terrainDataTex = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  terrainDataTex.colorSpace = THREE.NoColorSpace;
  terrainDataTex.wrapS = THREE.ClampToEdgeWrapping;
  terrainDataTex.wrapT = THREE.ClampToEdgeWrapping;
  terrainDataTex.magFilter = THREE.LinearFilter;
  terrainDataTex.minFilter = THREE.LinearMipmapLinearFilter;
  terrainDataTex.generateMipmaps = true;
  terrainDataTex.needsUpdate = true;

  // Baked distant coastal mountain headland splat map via single-pass height grid
  const hBuf = new Uint8Array(new ArrayBuffer(size * size * 4));
  const hGrid = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    const v = py / (size - 1);
    for (let px = 0; px < size; px++) {
      const u = px / (size - 1);
      const base = fbm(u * 6.0 + 1.3, v * 6.0 - 2.7, 3, 701);
      const ridge = 1 - Math.abs(vnoise(u * 11.0, v * 11.0, 733) * 2 - 1);
      hGrid[py * size + px] = Math.max(0, Math.min(1, base * 0.62 + ridge * ridge * 0.38));
    }
  }
  for (let py = 0; py < size; py++) {
    const pyNext = Math.min(size - 1, py + 1);
    for (let px = 0; px < size; px++) {
      const pxNext = Math.min(size - 1, px + 1);
      const h = hGrid[py * size + px];
      const dhx = hGrid[py * size + pxNext] - h;
      const dhy = hGrid[pyNext * size + px] - h;
      const slope = Math.max(0, Math.min(1, Math.hypot(dhx, dhy) * (size * 0.12)));
      const idx = (py * size + px) * 4;
      hBuf[idx] = Math.round(h * 255);
      hBuf[idx + 1] = Math.round(slope * 255);
      hBuf[idx + 2] = Math.round(Math.max(0, Math.min(1, (h - 0.58) * 2.5)) * 255);
      hBuf[idx + 3] = 255;
    }
  }

  const headlandDataTex = new THREE.DataTexture(hBuf, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  headlandDataTex.colorSpace = THREE.NoColorSpace;
  headlandDataTex.wrapS = THREE.RepeatWrapping;
  headlandDataTex.wrapT = THREE.RepeatWrapping;
  headlandDataTex.magFilter = THREE.LinearFilter;
  headlandDataTex.minFilter = THREE.LinearMipmapLinearFilter;
  headlandDataTex.generateMipmaps = true;
  headlandDataTex.needsUpdate = true;

  if (registry) {
    registry.trackMany([terrainDataTex, headlandDataTex]);
  }

  return {
    terrainDataTex,
    headlandDataTex,
  };
}

// ---------------------------------------------------------------------------
// 1. SeismicWavefieldGLSL (Top Crustal Basin Surface + Radial P/S Wavefield)
// ---------------------------------------------------------------------------

export const SEISMIC_WAVEFIELD_VERTEX_SHADER = /* glsl */ `
  uniform float uElapsed;
  uniform vec3 uHypocenter;
  uniform float uVpWorld;
  uniform float uVsWorld;
  uniform float uWaveAmp;
  uniform float uVs30Amp;
  uniform vec2 uBlockHalfSize;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vPWave;
  varying float vSWave;
  varying float vDistHyp;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);

    // Keep outer cutaway perimeter 100% watertight against side cliff faces
    vec2 edgeDist = uBlockHalfSize - abs(position.xz);
    float edgeFade = smoothstep(0.0, 2.0, min(edgeDist.x, edgeDist.y));

    // Smooth analytic basin softness for vertex displacement (alluvial plain amplifies ringing)
    float basinSoft = smoothstep(-16.0, -4.0, position.x) * (1.0 - 0.35 * smoothstep(15.5, 24.0, position.x));
    float ampFactor = 1.0 + basinSoft * max(0.0, uVs30Amp - 0.85) * 1.15;

    float dHyp = length(wp.xyz - uHypocenter);
    vDistHyp = dHyp;

    float pRadius = max(0.01, uElapsed * uVpWorld);
    float sRadius = max(0.01, uElapsed * uVsWorld);

    // Compressional P-wave leading front
    float pDelta = pRadius - dHyp;
    float pEnv = pDelta > 0.0 ? (1.0 - exp(-pDelta * 0.95)) * exp(-pDelta * 0.16) : 0.0;
    float pPulse = pEnv * sin(pDelta * 2.1);

    // Transverse destructive S-wave shear packet with alluvial basin ringing
    float sDelta = sRadius - dHyp;
    float sDecay = mix(0.11, 0.055, basinSoft);
    float sEnv = sDelta > 0.0 ? (1.0 - exp(-sDelta * 0.72)) * exp(-sDelta * sDecay) : 0.0;
    float sPulse = sEnv * sin(sDelta * 1.35 + 0.45);

    vPWave = clamp(pEnv * (0.55 + 0.45 * abs(sin(pDelta * 2.1))), 0.0, 1.0);
    vSWave = clamp(sEnv * (0.55 + 0.45 * abs(sin(sDelta * 1.35))) * ampFactor, 0.0, 1.4);

    // Flatten S-wave vertical displacement slightly over paved urban plaza so streets stay crisp
    float urbanFlatten = 1.0 - 0.62 * smoothstep(-7.0, 2.0, position.x) * (1.0 - smoothstep(14.5, 18.0, position.x));
    float dispY = (pPulse * 0.14 + sPulse * 0.34 * ampFactor) * uWaveAmp * edgeFade * urbanFlatten;
    wp.y += dispY;

    // Slight normal tilt coupled to S-wave gradient for crisp specular ripple glint
    vec3 nWorld = normalize(mat3(modelMatrix) * normal);
    vec2 radialDir = normalize(wp.xz - uHypocenter.xz + vec2(1e-4));
    float slopeKick = sEnv * cos(sDelta * 1.35) * uWaveAmp * 0.24 * edgeFade;
    vWorldNormal = normalize(nWorld + vec3(radialDir.x * slopeKick, 0.0, radialDir.y * slopeKick));
    vWorldPos = wp.xyz;

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SEISMIC_WAVEFIELD_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTerrainData;
  uniform float uElapsed;
  uniform vec3 uHypocenter;
  uniform vec2 uStationXZ;
  uniform float uVpWorld;
  uniform float uVsWorld;
  uniform float uVs30Amp;
  uniform float uMmiPeak;
  uniform float uFaultStrikeRad;
  uniform float uFaultHalfLen;
  uniform int uOverlayMode;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientSky;
  uniform vec3 uAmbientGround;
  uniform vec3 uHorizonColor;
  uniform float uFogDensity;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vPWave;
  varying float vSWave;
  varying float vDistHyp;

  vec3 shakeMapPalette(float mmiNorm) {
    float t = clamp(mmiNorm, 0.0, 1.0);
    vec3 c1 = vec3(0.08, 0.56, 0.56); // MMI III-IV teal
    vec3 c2 = vec3(0.92, 0.78, 0.16); // MMI V-VI gold
    vec3 c3 = vec3(0.95, 0.44, 0.10); // MMI VII orange
    vec3 c4 = vec3(0.88, 0.11, 0.28); // MMI VIII-X crimson
    if (t < 0.35) return mix(c1, c2, t / 0.35);
    if (t < 0.68) return mix(c2, c3, (t - 0.35) / 0.33);
    return mix(c3, c4, (t - 0.68) / 0.32);
  }

  void main() {
    vec4 data = texture2D(uTerrainData, vUv);
    float elevNorm = data.r;
    float slope = data.g;
    float softness = data.b;
    float urban = data.a;

    // 1. Physically Calibrated Linear-Space Pacific Coastal Albedos (zero washed-out chalky sRGB!)
    vec3 seabedCol = vec3(0.015, 0.055, 0.095);
    vec3 sandCoast = vec3(0.38, 0.32, 0.21);
    vec3 alluvialPark = vec3(0.068, 0.165, 0.072);
    vec3 hillForest = vec3(0.046, 0.125, 0.052);
    vec3 highRidge = vec3(0.14, 0.185, 0.088);
    vec3 graniteCliff = vec3(0.21, 0.195, 0.165);

    vec3 baseCol = mix(seabedCol, sandCoast, smoothstep(0.16, 0.26, elevNorm));
    baseCol = mix(baseCol, alluvialPark, smoothstep(0.25, 0.33, elevNorm));
    baseCol = mix(baseCol, hillForest, smoothstep(0.35, 0.58, elevNorm));
    baseCol = mix(baseCol, highRidge, smoothstep(0.66, 0.90, elevNorm));
    baseCol = mix(baseCol, graniteCliff, smoothstep(0.24, 0.62, slope));

    // Crisp coastal urban grid & architectural travertine harbor promenade (linear space)
    if (urban > 0.1) {
      vec3 urbanBlock = vec3(0.24, 0.265, 0.285);
      vec3 asphaltRoad = vec3(0.058, 0.068, 0.082);
      vec3 seawallDeck = vec3(0.36, 0.35, 0.32);
      vec3 cityCol = urban > 0.85 ? seawallDeck : (urban > 0.60 ? asphaltRoad : urbanBlock);
      baseCol = mix(baseCol, cityCol, smoothstep(0.15, 0.45, urban));
    }

    // Subtle topographic contour hairlines on foothills
    float contourWave = abs(fract(elevNorm * 14.0) - 0.5);
    float contourLine = (1.0 - smoothstep(0.0, 0.04, contourWave)) * smoothstep(0.36, 0.46, elevNorm);
    baseCol = mix(baseCol, baseCol * 0.78, contourLine * 0.35);

    // Surface fault rupture scar trace projected from hypocenter
    vec2 fRel = vWorldPos.xz - uHypocenter.xz;
    vec2 fDir = vec2(sin(uFaultStrikeRad), cos(uFaultStrikeRad));
    float alongF = dot(fRel, fDir);
    float acrossF = abs(fRel.x * (-fDir.y) + fRel.y * fDir.x);
    float faultMask =
      exp(-acrossF * acrossF * 2.8) * (1.0 - smoothstep(uFaultHalfLen - 1.5, uFaultHalfLen + 1.5, abs(alongF)));
    vec3 faultGlow = vec3(1.0, 0.44, 0.08) * faultMask * (0.62 + 0.38 * sin(uElapsed * 4.0 - abs(alongF) * 0.5));

    // 2. Crisp Physically Lit Shading synced to SkyDiurnalPMREM
    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunDirection);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotL = max(dot(N, L), 0.0);
    float hemi = 0.5 + 0.5 * N.y;
    vec3 ambient = mix(uAmbientGround, uAmbientSky, hemi) * (0.38 + 0.20 * (1.0 - uNightFactor));
    vec3 H = normalize(V + L);
    float spec = pow(max(dot(N, H), 0.0), 46.0) * (urban > 0.5 ? 0.18 : 0.04) * smoothstep(-0.02, 0.08, L.y);

    vec3 lit = baseCol * (ambient + uSunColor * NdotL * (0.88 - 0.52 * uNightFactor)) + uSunColor * spec;

    // Night coastal urban streetlamp glow on roads
    if (uNightFactor > 0.05 && urban > 0.60 && urban < 0.85) {
      lit += vec3(1.0, 0.62, 0.22) * uNightFactor * 0.24;
    }

    // 3. Crisp Ground-Hugging Radial P-Wave (Cyan) & S-Wave (Amber) Rings — zero chalky pink plaza wash!
    float pRadius = max(0.01, uElapsed * uVpWorld);
    float sRadius = max(0.01, uElapsed * uVsWorld);
    float rRadius = max(0.01, uElapsed * uVsWorld * 0.90);
    float pRing = exp(-pow((vDistHyp - pRadius) / 0.48, 2.0)) * step(0.15, uElapsed);
    float sRing = exp(-pow((vDistHyp - sRadius) / 0.68, 2.0)) * step(0.15, uElapsed);
    float rRing = exp(-pow((vDistHyp - rRadius) / 0.52, 2.0)) * step(0.25, uElapsed) * softness;

    // Keep architectural travertine plaza & downtown crisp (suppress broad diffuse wash over paved blocks)
    float plazaPreserve = 1.0 - 0.85 * smoothstep(0.22, 0.48, urban);
    vec3 pWaveCol = vec3(0.05, 0.80, 0.96) * (pRing * 1.18 + vPWave * 0.03 * plazaPreserve);
    vec3 sWaveCol = mix(vec3(0.98, 0.58, 0.06), vec3(1.0, 0.72, 0.14), clamp(softness * 0.65, 0.0, 1.0));
    vec3 sWaveGlow = sWaveCol * (sRing * 1.12 + vSWave * 0.025 * plazaPreserve);
    vec3 rayleighGlow = vec3(0.96, 0.42, 0.08) * (rRing * 0.34 * plazaPreserve);

    // Subtle concentric alluvial basin ringing lines without pink-chalk tint
    float basinRinging =
      softness * plazaPreserve * (1.0 - smoothstep(sRadius - 4.0, sRadius + 0.6, vDistHyp)) *
      smoothstep(0.72, 0.98, 0.5 + 0.5 * sin(vDistHyp * 2.4 - uElapsed * 5.2)) *
      exp(-max(0.0, sRadius - vDistHyp) * 0.18) *
      clamp(uVs30Amp - 0.85, 0.0, 1.0);
    sWaveGlow += vec3(0.98, 0.64, 0.12) * basinRinging * 0.22;

    vec3 col = lit + faultGlow * 0.55;

    // 4. Analytical Overlay Modes
    if (uOverlayMode == 0) {
      // Standard Wavefield mode: vivid coastal clarity + sharp P / S / Rayleigh wavefront rings
      col += pWaveCol * 0.85 + sWaveGlow * 0.82 + rayleighGlow * 0.48;
    } else if (uOverlayMode == 1) {
      // ShakeMap MMI Isoseismal Contours
      float mmiLocal = clamp(uMmiPeak - 1.55 * log(1.0 + vDistHyp * 0.11) + (softness - 0.5) * 1.15, 2.0, 10.0);
      float mmiNorm = (mmiLocal - 2.0) / 8.0;
      vec3 smCol = shakeMapPalette(mmiNorm);
      float isoBand = 1.0 - smoothstep(0.0, 0.075, abs(fract(mmiLocal) - 0.5));
      col = mix(lit, smCol * (0.62 + 0.45 * NdotL), 0.56);
      col = mix(col, vec3(1.0, 0.98, 0.92), isoBand * 0.48);
      col += pWaveCol * 0.42 + sWaveGlow * 0.45;
    } else if (uOverlayMode == 2) {
      // Vs30 Alluvial Basin Amplification Heatmap
      vec3 rockCol = vec3(0.09, 0.36, 0.46);
      vec3 stiffCol = vec3(0.90, 0.68, 0.16);
      vec3 softCol = vec3(0.88, 0.15, 0.28);
      vec3 vsCol = softness < 0.5
        ? mix(rockCol, stiffCol, softness * 2.0)
        : mix(stiffCol, softCol, (softness - 0.5) * 2.0);
      float isoSoil = 1.0 - smoothstep(0.0, 0.06, abs(fract(softness * 6.0) - 0.5));
      col = mix(lit, vsCol * (0.65 + 0.4 * NdotL), 0.62);
      col = mix(col, vec3(0.98, 0.96, 0.90), isoSoil * 0.35);
      col += sWaveGlow * 0.52;
    } else {
      // Crustal X-Ray Mode: darken surface relief into dark observatory slate so wavefronts + fault shine
      vec3 slateRelief = mix(vec3(0.07, 0.11, 0.17), vec3(0.16, 0.24, 0.34), elevNorm * 0.7 + slope * 0.3);
      col = slateRelief * (0.68 + 0.35 * NdotL) + faultGlow * 1.2 + pWaveCol * 1.25 + sWaveGlow * 1.15;
    }

    // Subtle station radar ring around urban monitoring site
    float stationDist = length(vWorldPos.xz - uStationXZ);
    float stationRing = exp(-pow((stationDist - 3.2) / 0.16, 2.0));
    col += vec3(0.10, 0.82, 0.76) * stationRing * 0.38;

    // Analytic distance atmospheric haze locked 1:1 to AtmosphericSkyGLSL uHorizonColor
    float distCam = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(distCam * uFogDensity, 1.45));
    col = mix(col, uHorizonColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSeismicWavefieldMaterial(terrainDataTex: THREE.DataTexture): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: SEISMIC_WAVEFIELD_VERTEX_SHADER,
    fragmentShader: SEISMIC_WAVEFIELD_FRAGMENT_SHADER,
    uniforms: {
      uTerrainData: { value: terrainDataTex },
      uElapsed: { value: 11.5 },
      uHypocenter: { value: new THREE.Vector3(-12.0, -5.0, 2.0) },
      uStationXZ: { value: new THREE.Vector2(7.5, -1.8) },
      uVpWorld: { value: 2.35 },
      uVsWorld: { value: 1.38 },
      uWaveAmp: { value: 0.65 },
      uVs30Amp: { value: 1.49 },
      uMmiPeak: { value: 7.8 },
      uFaultStrikeRad: { value: 0.18 },
      uFaultHalfLen: { value: 11.0 },
      uBlockHalfSize: { value: new THREE.Vector2(BASIN_BLOCK_WIDTH * 0.5, BASIN_BLOCK_DEPTH * 0.5) },
      uOverlayMode: { value: 0 },
      uSunDirection: { value: new THREE.Vector3(-0.6, 0.55, 0.45).normalize() },
      uSunColor: { value: new THREE.Color('#ffe2b5') },
      uAmbientSky: { value: new THREE.Color('#b6c8de') },
      uAmbientGround: { value: new THREE.Color('#63584b') },
      uHorizonColor: { value: new THREE.Color('#e7cfb4') },
      uFogDensity: { value: 0.00046 },
      uNightFactor: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'SeismicWavefieldGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 2. TerrainSplatFogGLSL — Variant A: Museum-Grade Stratified Crustal Cutaway
//    Exposes Holocene Alluvium -> Pleistocene Sandstone -> Granite -> Basalt
//    + dipping active fault offset + subterranean rising P/S body wavefronts!
// ---------------------------------------------------------------------------

export const CRUSTAL_STRATA_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const CRUSTAL_STRATA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uElapsed;
  uniform vec3 uHypocenter;
  uniform float uVpWorld;
  uniform float uVsWorld;
  uniform float uFaultDipRad;
  uniform float uFaultThrow;
  uniform float uFaultHalfLen;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientSky;
  uniform vec3 uAmbientGround;
  uniform vec3 uHorizonColor;
  uniform float uFogDensity;
  uniform float uNightFactor;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    // 2-octave fine geological grain (SwiftShader 60 FPS safe!)
    vec2 strataCoord = vec2((vWorldPos.x + vWorldPos.z) * 0.24, vWorldPos.y * 0.55);
    float grain1 = vnoise(strataCoord * 2.2);
    float grain2 = vnoise(strataCoord * 6.5);
    float rockGrain = grain1 * 0.65 + grain2 * 0.35;

    // Dipping active fault plane crossing the cutaway block
    vec2 faultNorm = vec2(sin(uFaultDipRad), cos(uFaultDipRad));
    vec2 relXY = vec2(vWorldPos.x - uHypocenter.x, vWorldPos.y - uHypocenter.y);
    float dFault = dot(relXY, faultNorm);
    float faultSign = smoothstep(-0.28, 0.28, dFault);

    // Visible tectonic offset of sedimentary beds across the dipping fault plane
    float foldWave = sin(vWorldPos.x * 0.14 + vWorldPos.z * 0.08) * 0.55 + (grain1 - 0.5) * 0.35;
    float yStrata = vWorldPos.y + foldWave + (faultSign - 0.5) * uFaultThrow;

    // Alluvial basin pocket is deepest beneath the eastern coastal plain & twin towers
    float basinPocket = smoothstep(-14.0, 6.0, vWorldPos.x) * (1.0 - 0.35 * smoothstep(16.0, 28.0, vWorldPos.x));
    float alluviumBottom = -1.10 - basinPocket * 3.15;
    float sandstoneBottom = -7.8;
    float graniteBottom = -13.2;

    // Museum-grade linear-space geological lithology with sharp sedimentary bedding & unconformity contacts
    float bedStripes = 0.5 + 0.5 * sin(yStrata * 6.4 + grain1 * 1.5);
    float fineLaminae = 0.5 + 0.5 * sin(yStrata * 16.5 + grain2 * 0.9);
    vec3 colAlluvium = mix(vec3(0.36, 0.24, 0.11), vec3(0.50, 0.35, 0.17), bedStripes * 0.55 + fineLaminae * 0.25 + rockGrain * 0.2);
    vec3 colSandstone = mix(vec3(0.24, 0.10, 0.048), vec3(0.38, 0.175, 0.085), bedStripes * 0.65 + fineLaminae * 0.2 + rockGrain * 0.15);
    vec3 colGranite = mix(vec3(0.075, 0.095, 0.125), vec3(0.145, 0.175, 0.215), rockGrain * 0.75 + fineLaminae * 0.25);
    vec3 colBasalt = mix(vec3(0.022, 0.032, 0.048), vec3(0.052, 0.068, 0.095), rockGrain);

    vec3 strataCol = colBasalt;
    strataCol = mix(strataCol, colGranite, smoothstep(graniteBottom - 0.26, graniteBottom + 0.26, yStrata));
    strataCol = mix(strataCol, colSandstone, smoothstep(sandstoneBottom - 0.24, sandstoneBottom + 0.24, yStrata));
    strataCol = mix(strataCol, colAlluvium, smoothstep(alluviumBottom - 0.22, alluviumBottom + 0.22, yStrata));

    // Crisp dark geological unconformity contact lines between major formations
    float seam1 = exp(-pow((yStrata - alluviumBottom) / 0.11, 2.0));
    float seam2 = exp(-pow((yStrata - sandstoneBottom) / 0.12, 2.0));
    float seam3 = exp(-pow((yStrata - graniteBottom) / 0.14, 2.0));
    strataCol *= 1.0 - (seam1 + seam2 + seam3) * 0.44;

    // Dipping fault fracture gouge & glowing slip-zone projected cleanly onto South/North cutaway cross-sections
    vec3 N = normalize(vWorldNormal);
    float isCrossSection = step(0.5, abs(N.z));
    float faultSeam = exp(-pow(dFault / 0.24, 2.0));
    float faultHalo = exp(-pow(dFault / 0.85, 2.0));
    float zSpanSide = 1.0 - smoothstep(uFaultHalfLen - 2.0, uFaultHalfLen + 4.0, abs(vWorldPos.z - uHypocenter.z));
    float faultVis = max(isCrossSection, zSpanSide);
    float dSlice = mix(length(vWorldPos - uHypocenter), length(vWorldPos.xy - uHypocenter.xy), isCrossSection);
    float hypFocus = exp(-dSlice * 0.22);
    float hypCore = exp(-dSlice * 0.78);
    strataCol = mix(strataCol, vec3(0.08, 0.06, 0.06), faultSeam * 0.86 * faultVis);

    vec3 L = normalize(uSunDirection);
    float NdotL = max(dot(N, L), 0.0);
    float sideFill = max(dot(N, normalize(vec3(0.32, 0.42, 0.85))), 0.0);
    vec3 ambient = mix(uAmbientGround, uAmbientSky, 0.5 + 0.5 * N.y) * 0.62;
    vec3 col = strataCol * (ambient + uSunColor * (NdotL * 0.68 + sideFill * 0.44) * (1.0 - 0.42 * uNightFactor));

    // Glowing subterranean fault slip + crisp hypocenter star + expanding Indigo P-wave & Crimson S-wave body arcs!
    float pRadius = max(0.01, uElapsed * uVpWorld);
    float sRadius = max(0.01, uElapsed * uVsWorld);
    float pArc = exp(-pow((dSlice - pRadius) / 0.62, 2.0)) * step(0.15, uElapsed);
    float sArc = exp(-pow((dSlice - sRadius) / 0.92, 2.0)) * step(0.15, uElapsed);

    col += vec3(1.0, 0.48, 0.10) * (faultSeam * 0.95 + faultHalo * 0.28) * faultVis * (0.55 + hypFocus * 1.45);
    col += vec3(1.0, 0.88, 0.52) * hypCore * isCrossSection * 1.65;
    col += vec3(0.06, 0.82, 0.98) * pArc * 1.28;
    col += vec3(1.0, 0.62, 0.08) * sArc * 1.26;

    // Crisp coastal atmospheric haze gradient locked 1:1 to AtmosphericSkyGLSL uHorizonColor
    float distCam = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(max(0.0, distCam - 36.0) * uFogDensity, 1.38));
    col = mix(col, uHorizonColor, clamp(fogFactor, 0.0, 0.92));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCrustalStrataCutawayMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: CRUSTAL_STRATA_VERTEX_SHADER,
    fragmentShader: CRUSTAL_STRATA_FRAGMENT_SHADER,
    uniforms: {
      uElapsed: { value: 11.5 },
      uHypocenter: { value: new THREE.Vector3(-12.0, -5.0, 2.0) },
      uVpWorld: { value: 2.35 },
      uVsWorld: { value: 1.38 },
      uFaultDipRad: { value: (78 * Math.PI) / 180 },
      uFaultThrow: { value: 0.65 },
      uFaultHalfLen: { value: 12.0 },
      uSunDirection: { value: new THREE.Vector3(-0.6, 0.55, 0.45).normalize() },
      uSunColor: { value: new THREE.Color('#ffe2b5') },
      uAmbientSky: { value: new THREE.Color('#b6c8de') },
      uAmbientGround: { value: new THREE.Color('#63584b') },
      uHorizonColor: { value: new THREE.Color('#e7cfb4') },
      uFogDensity: { value: 0.00046 },
      uNightFactor: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'TerrainSplatFogGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. TerrainSplatFogGLSL — Variant B: Distant Coastal Headlands (Zero Seam!)
// ---------------------------------------------------------------------------

export const DISTANT_HEADLAND_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const DISTANT_HEADLAND_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uHeadlandData;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientSky;
  uniform vec3 uAmbientGround;
  uniform vec3 uHorizonColor;
  uniform float uFogDensity;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 data = texture2D(uHeadlandData, vUv * 2.5);
    float h = data.r;
    float slope = data.g;

    // Soft Pacific coastal mountain palette receding naturally in coastal blue haze (Rule 2 linear space!)
    vec3 coastalPine = vec3(0.055, 0.115, 0.095);
    vec3 cliffStone = vec3(0.145, 0.175, 0.21);
    vec3 ridgeMist = vec3(0.22, 0.275, 0.33);

    vec3 albedo = mix(coastalPine, ridgeMist, smoothstep(0.42, 0.88, h));
    albedo = mix(albedo, cliffStone, smoothstep(0.28, 0.70, slope));

    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunDirection);
    float NdotL = max(dot(N, L), 0.0);
    vec3 ambient = mix(uAmbientGround, uAmbientSky, 0.5 + 0.5 * N.y) * 0.46;
    vec3 col = albedo * (ambient + uSunColor * NdotL * (0.82 - 0.52 * uNightFactor));

    // Distance atmospheric aerial perspective locked 1:1 to AtmosphericSkyGLSL uHorizonColor
    float distCam = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(distCam * max(uFogDensity * 2.2, 0.0022), 1.35));
    col = mix(col, uHorizonColor, clamp(fogFactor * 0.84, 0.0, 0.90));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createDistantHeadlandMaterial(headlandDataTex: THREE.DataTexture): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: DISTANT_HEADLAND_VERTEX_SHADER,
    fragmentShader: DISTANT_HEADLAND_FRAGMENT_SHADER,
    uniforms: {
      uHeadlandData: { value: headlandDataTex },
      uSunDirection: { value: new THREE.Vector3(-0.6, 0.55, 0.45).normalize() },
      uSunColor: { value: new THREE.Color('#fff6e5') },
      uAmbientSky: { value: new THREE.Color('#b6d4f0') },
      uAmbientGround: { value: new THREE.Color('#5d6159') },
      uHorizonColor: { value: new THREE.Color('#cde2f3') },
      uFogDensity: { value: 0.00040 },
      uNightFactor: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'TerrainSplatFogGLSL:Headland';
  return mat;
}

// ---------------------------------------------------------------------------
// 4. BayWaterCutawayGLSL — Watertight Beer-Lambert Coastal Bay Cross-Section
//    Fills the exact curved seabed-to-surface wedge flush with the South rim!
// ---------------------------------------------------------------------------

export const BAY_WATER_CUTAWAY_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const BAY_WATER_CUTAWAY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uWaterShallowColor;
  uniform vec3 uWaterDeepColor;
  uniform vec3 uSunColor;
  uniform vec3 uHorizonColor;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    // vUv.y = 1.0 at waterline, 0.0 at curved seabed floor
    float depthFrac = clamp(1.0 - vUv.y, 0.0, 1.0);
    vec3 col = mix(uWaterShallowColor * 1.18, uWaterDeepColor * 0.82, smoothstep(0.0, 0.92, depthFrac));

    // Gentle sunlit Beer-Lambert subsurface caustic shimmer in upper 1.2m
    float caustic =
      (0.5 + 0.5 * sin(vWorldPos.x * 2.4 + uTime * 1.6 + vUv.y * 5.0)) *
      (0.5 + 0.5 * cos(vWorldPos.x * 3.9 - uTime * 1.1));
    col += uSunColor * caustic * (1.0 - depthFrac) * 0.14 * (1.0 - 0.7 * uNightFactor);

    // Crisp seafoam waterline meniscus rim at top edge (vUv.y -> 1.0)
    float meniscus = smoothstep(0.91, 0.995, vUv.y);
    col = mix(col, mix(uHorizonColor, vec3(0.94, 0.98, 1.0), 0.65), meniscus * 0.72);

    float alpha = mix(0.84, 0.94, depthFrac);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createBayWaterCutawayMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: BAY_WATER_CUTAWAY_VERTEX_SHADER,
    fragmentShader: BAY_WATER_CUTAWAY_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uWaterShallowColor: { value: new THREE.Color('#1f7996') },
      uWaterDeepColor: { value: new THREE.Color('#0b3b5e') },
      uSunColor: { value: new THREE.Color('#fff6e5') },
      uHorizonColor: { value: new THREE.Color('#cde2f3') },
      uNightFactor: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'BayWaterCutawayGLSL';
  return mat;
}

export function syncSeismicAtmosphereUniforms(
  mats: readonly THREE.ShaderMaterial[],
  atmosphere: DiurnalAtmosphereState,
): void {
  for (const mat of mats) {
    const u = mat.uniforms;
    if (u.uSunDirection) {
      (u.uSunDirection.value as THREE.Vector3).set(
        atmosphere.sunDirection[0],
        atmosphere.sunDirection[1],
        atmosphere.sunDirection[2],
      );
    }
    if (u.uSunColor) (u.uSunColor.value as THREE.Color).set(atmosphere.sunColorHex);
    if (u.uAmbientSky) (u.uAmbientSky.value as THREE.Color).set(atmosphere.ambientSkyHex);
    if (u.uAmbientGround) (u.uAmbientGround.value as THREE.Color).set(atmosphere.ambientGroundHex);
    if (u.uHorizonColor) (u.uHorizonColor.value as THREE.Color).set(atmosphere.horizonColorHex);
    if (u.uWaterShallowColor) (u.uWaterShallowColor.value as THREE.Color).set(atmosphere.waterShallowHex);
    if (u.uWaterDeepColor) (u.uWaterDeepColor.value as THREE.Color).set(atmosphere.waterDeepHex);
    if (u.uFogDensity) u.uFogDensity.value = atmosphere.fogDensity;
    if (u.uNightFactor) u.uNightFactor.value = atmosphere.nightFactor;
  }
}
