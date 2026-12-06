import * as THREE from 'three';
import type { DiurnalAtmosphereState } from './proceduralPmrem';

export type AlpineAtmospherePreset = 'predawn' | 'noon' | 'nvg-night';

/**
 * Distinct crisp Nordic/Alpine tactical atmospheres (zero sunset monoculture).
 * - 'predawn' (05:45): High-altitude slate-cobalt pre-dawn with glacial horizon light
 * - 'noon' (12:30): Crisp high-altitude Alpine daylight with sharp snow/granite relief
 * - 'nvg-night' (21:00): Dark tactical night with pinpoint stars & phosphor-emerald horizon
 */
export function evaluateAlpineTacticalAtmosphere(
  preset: AlpineAtmospherePreset,
): DiurnalAtmosphereState {
  if (preset === 'noon') {
    return {
      hours: 12.5,
      season: 'winter',
      activeKeyframe: 'noon',
      sunElevationDeg: 52,
      sunAzimuthDeg: 158,
      sunDirection: [0.42, 0.78, 0.46],
      moonDirection: [-0.45, -0.5, -0.74],
      sunAltitudeFactor: 0.92,
      goldenFactor: 0.0,
      blueHourFactor: 0.0,
      nightFactor: 0.0,
      interiorWarmthFactor: 0.12,
      starVisibility: 0.0,
      cityGlowIntensity: 0.0,
      sunIntensity: 3.15,
      moonIntensity: 0.0,
      hemiIntensity: 1.05,
      envIntensity: 1.08,
      exposure: 1.04,
      fogDensity: 0.0021,
      specularGlitterStrength: 1.25,
      zenithColorHex: '#154e8a',
      midSkyColorHex: '#4f8ec4',
      horizonColorHex: '#c8dfef',
      fogColorHex: '#bdd5e6',
      sunColorHex: '#fff9f0',
      moonColorHex: '#9ec0e8',
      ambientSkyHex: '#b8d7f2',
      ambientGroundHex: '#4d5753',
      cloudTintHex: '#f5f9fc',
      cityGlowColorHex: '#6ea8c8',
      waterDeepHex: '#0b3854',
      waterShallowHex: '#206b82',
    };
  }

  if (preset === 'nvg-night') {
    return {
      hours: 21.0,
      season: 'winter',
      activeKeyframe: 'night',
      sunElevationDeg: -18,
      sunAzimuthDeg: 315,
      sunDirection: [-0.52, -0.25, -0.81],
      moonDirection: [0.44, 0.62, 0.65],
      sunAltitudeFactor: 0.0,
      goldenFactor: 0.0,
      blueHourFactor: 0.15,
      nightFactor: 1.0,
      interiorWarmthFactor: 0.9,
      starVisibility: 0.95,
      cityGlowIntensity: 0.35,
      sunIntensity: 0.12,
      moonIntensity: 1.35,
      hemiIntensity: 0.56,
      envIntensity: 0.78,
      exposure: 1.04,
      fogDensity: 0.0034,
      specularGlitterStrength: 0.85,
      zenithColorHex: '#040a10',
      midSkyColorHex: '#091820',
      horizonColorHex: '#17343a',
      fogColorHex: '#12272c',
      sunColorHex: '#6393a8',
      moonColorHex: '#a5d8e8',
      ambientSkyHex: '#265359',
      ambientGroundHex: '#111a16',
      cloudTintHex: '#183036',
      cityGlowColorHex: '#22c55e',
      waterDeepHex: '#041218',
      waterShallowHex: '#0c2b33',
    };
  }

  // Default Hero Arrival: 05:45 Crisp Pre-Dawn Alpine Tactical Canyon (cool steel-blue/glacial slate)
  return {
    hours: 5.75,
    season: 'winter',
    activeKeyframe: 'dawn',
    sunElevationDeg: 14,
    sunAzimuthDeg: 68,
    sunDirection: [0.76, 0.36, -0.54],
    moonDirection: [-0.55, 0.54, 0.64],
    sunAltitudeFactor: 0.42,
    goldenFactor: 0.0,
    blueHourFactor: 0.72,
    nightFactor: 0.22,
    interiorWarmthFactor: 0.45,
    starVisibility: 0.36,
    cityGlowIntensity: 0.18,
    sunIntensity: 2.35,
    moonIntensity: 0.35,
    hemiIntensity: 0.88,
    envIntensity: 0.98,
    exposure: 1.08,
    fogDensity: 0.0025,
    specularGlitterStrength: 1.05,
    zenithColorHex: '#0d2238',
    midSkyColorHex: '#244b6e',
    horizonColorHex: '#7da8c4',
    fogColorHex: '#668fa8',
    sunColorHex: '#d4ecff',
    moonColorHex: '#9ac4e8',
    ambientSkyHex: '#79a7c7',
    ambientGroundHex: '#25332d',
    cloudTintHex: '#b2d0e2',
    cityGlowColorHex: '#38bdf8',
    waterDeepHex: '#0a2438',
    waterShallowHex: '#1b536b',
  };
}

// ---------------------------------------------------------------------------
// Deterministic Alpine Coastal/SAR Canyon Heightfield (Shared by Mesh + Grounding)
// ---------------------------------------------------------------------------

export const CANYON_WORLD_SIZE = 320;
export const CANYON_WATER_Y = 0.6;

function hash2d(ix: number, iz: number): number {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263) + 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2d(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2d(ix, iz);
  const b = hash2d(ix + 1, iz);
  const c = hash2d(ix, iz + 1);
  const d = hash2d(ix + 1, iz + 1);
  return (a + (b - a) * ux) * (1 - uz) + (c + (d - c) * ux) * uz;
}

function fbmCanyon(x: number, z: number): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 1.0;
  for (let i = 0; i < 4; i++) {
    sum += amp * valueNoise2d(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.48;
  }
  return sum;
}

/** Winding fjord river centerline X as a function of Z. */
export function sampleCanyonRiverCenterX(z: number): number {
  return Math.sin(z * 0.022) * 18.0 + Math.cos(z * 0.011 + 0.6) * 8.0 - 6.0;
}

/**
 * Evaluates deterministic Alpine SAR canyon terrain height in meters at world (x, z).
 * Forms a dramatic carved mountain gorge with:
 * - Central glacial fjord river corridor (y ~ -1.2..0.6 m)
 * - Tactical shelf plateau around (12, 4) for the 8x8 Mobile EW Jammer Truck (y ~ 4.2 m)
 * - Flat elevated SW Radar Outpost overlook at (-56, 48) (y ~ 11.5 m)
 * - Towering alpine granite/snow ridges along East/West flanks (up to 48 m)
 */
export function sampleAlpineCanyonHeight(x: number, z: number): number {
  const riverX = sampleCanyonRiverCenterX(z);
  const distFromRiver = Math.abs(x - riverX);

  // Carved U-shaped glacial valley profile
  const valleyWall = Math.pow(Math.max(0, (distFromRiver - 16.0) / 86.0), 1.62) * 44.0;

  // Multi-scale alpine crags & ridge lines
  const macroNoise = fbmCanyon(x * 0.014 + 3.1, z * 0.014 - 1.7);
  const ridgeWave = 1.0 - Math.abs(valueNoise2d(x * 0.028 - 4.2, z * 0.028 + 2.4) * 2.0 - 1.0);
  const crags = (macroNoise * 13.5 + ridgeWave * ridgeWave * 11.0) * Math.min(1.0, distFromRiver / 38.0);

  // Carve smooth river bed beneath water level
  const riverBed = distFromRiver < 16.0 ? -1.8 * Math.cos((distFromRiver / 16.0) * Math.PI * 0.5) : 0.0;

  let h = 1.6 + valleyWall + crags + riverBed;

  // Gently lift far northern headland to frame the canyon horizon
  if (z < -65) {
    const northLift = Math.min(1.0, (-65 - z) / 95.0);
    h += northLift * northLift * 24.0 * (0.45 + 0.55 * macroNoise);
  }

  // Smooth tactical shelf pad around the SW Forward Operating Radar Outpost (-56, 48)
  const dOutpost = Math.hypot(x + 56, z - 48);
  if (dOutpost < 26) {
    const blend = dOutpost <= 5.5 ? 1.0 : Math.max(0, 1 - (dOutpost - 5.5) / 20.5);
    const smooth = blend * blend * (3 - 2 * blend);
    h = h * (1 - smooth) + 12.2 * smooth;
  }

  // Accessible gravel road bench on the East flank around default jammer zone (12, 4)
  const dRoad = Math.hypot(x - 16, z - 4);
  if (dRoad < 20) {
    const blend = Math.max(0, 1 - dRoad / 20);
    const smooth = blend * blend * (3 - 2 * blend);
    h = h * (1 - smooth) + 4.4 * smooth;
  }

  return h;
}

/**
 * Bakes static elevation, slope, curvature, and river-bank mask ONCE at init
 * into a 512x512 RGBA DataTexture (Squadron 11D Section 0.2 Mandate).
 */
export function bakeAlpineTerrainDataTexture(size = 512): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const eps = CANYON_WORLD_SIZE / Math.max(1, size - 1);
  const stride = size + 2;
  const heightGrid = new Float32Array(stride * stride);

  // Evaluate heightfield ONCE per vertex into padded grid (5x faster than 5-tap re-sampling!)
  for (let gy = 0; gy < stride; gy++) {
    const wz = ((gy - 1) / Math.max(1, size - 1) - 0.5) * CANYON_WORLD_SIZE;
    const rowOff = gy * stride;
    for (let gx = 0; gx < stride; gx++) {
      const wx = ((gx - 1) / Math.max(1, size - 1) - 0.5) * CANYON_WORLD_SIZE;
      heightGrid[rowOff + gx] = sampleAlpineCanyonHeight(wx, wz);
    }
  }

  for (let iy = 0; iy < size; iy++) {
    const wz = (iy / Math.max(1, size - 1) - 0.5) * CANYON_WORLD_SIZE;
    const riverX = sampleCanyonRiverCenterX(wz);
    const gRow = (iy + 1) * stride;

    for (let ix = 0; ix < size; ix++) {
      const wx = (ix / Math.max(1, size - 1) - 0.5) * CANYON_WORLD_SIZE;
      const gIdx = gRow + (ix + 1);
      const hC = heightGrid[gIdx];
      const hL = heightGrid[gIdx - 1];
      const hR = heightGrid[gIdx + 1];
      const hD = heightGrid[gIdx - stride];
      const hU = heightGrid[gIdx + stride];

      const gx = (hR - hL) / (2 * eps);
      const gz = (hU - hD) / (2 * eps);
      const slope = Math.min(1.0, Math.sqrt(gx * gx + gz * gz) * 0.92);
      const laplacian = (hL + hR + hD + hU - 4 * hC) / (eps * eps);
      const curvature = Math.max(0, Math.min(1, 0.5 + laplacian * 1.8));
      const hNorm = Math.max(0, Math.min(1, (hC + 2.5) / 56.0));
      const riverBank = Math.max(0, Math.min(1, 1.0 - Math.abs(wx - riverX) / 26.0));

      const idx = (iy * size + ix) * 4;
      data[idx] = Math.round(hNorm * 255);
      data[idx + 1] = Math.round(slope * 255);
      data[idx + 2] = Math.round(curvature * 255);
      data[idx + 3] = Math.round(riverBank * 255);
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Custom Shader #1: TerrainSplatFogGLSL (Baked 512x512 DataTexture + Aerial Haze)
// ---------------------------------------------------------------------------

export const TERRAIN_SPLAT_FOG_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vDistToCam;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vDistToCam = length(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const TERRAIN_SPLAT_FOG_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uBakedTerrainMap;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientSky;
  uniform vec3 uAmbientGround;
  uniform vec3 uHorizonColor;
  uniform vec3 uJamCenter;
  uniform float uJamRadius;
  uniform float uJamEnabled;
  uniform float uTime;
  uniform float uNightFactor;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vDistToCam;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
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

  // Strictly 2 octaves max for 60 FPS SwiftShader parity
  float fbm2(vec2 p) {
    return vnoise(p) * 0.65 + vnoise(p * 2.13 + vec2(5.2, 1.3)) * 0.35;
  }

  void main() {
    vec4 baked = texture2D(uBakedTerrainMap, vUv);
    float hNorm = baked.r;
    float slope = baked.g;
    float curvature = baked.b;
    float riverMask = baked.a;

    float micro = fbm2(vWorldPos.xz * 0.085);
    float ridgeA = 1.0 - abs(vnoise(vWorldPos.zy * vec2(0.14, 0.28) + micro * 0.7) * 2.0 - 1.0);
    float ridgeB = 1.0 - abs(vnoise(vWorldPos.xy * vec2(0.14, 0.28) - micro * 0.7) * 2.0 - 1.0);
    float strata = 0.5 + 0.5 * sin(vWorldPos.y * 1.35 + micro * 3.1);
    float quartzVein = pow(clamp(ridgeA * ridgeB, 0.0, 1.0), 2.4);

    // Chiseled Swiss/Alpine gneiss gorge palette (dark wet basalt -> spruce-moss bench -> stratified gneiss rock -> glacial snow)
    vec3 wetShore = vec3(0.10, 0.13, 0.16);
    vec3 alpineMoss = vec3(0.13, 0.23, 0.16) * (0.85 + 0.25 * micro);
    vec3 tundraLichen = vec3(0.22, 0.27, 0.22);
    vec3 slateGranite = mix(vec3(0.17, 0.21, 0.26), vec3(0.38, 0.43, 0.49), 0.45 * strata + 0.55 * quartzVein);
    vec3 glacialSnow = vec3(0.86, 0.91, 0.96);

    float rockFaceMask = smoothstep(0.14, 0.40, slope + (ridgeA - 0.5) * 0.14);
    vec3 albedo = mix(wetShore, alpineMoss, smoothstep(0.05, 0.18, hNorm));
    albedo = mix(albedo, tundraLichen, smoothstep(0.22, 0.42, hNorm) * (1.0 - slope * 0.5));
    albedo = mix(albedo, slateGranite, rockFaceMask);

    // Crisp alpine snow accumulation on sheltered benches, ledges & high crests (exposing chiseled gneiss cliffs!)
    float snowMask = smoothstep(0.46, 0.74, hNorm + micro * 0.14 - slope * 0.35) * (1.0 - smoothstep(0.32, 0.56, slope));
    albedo = mix(albedo, glacialSnow, snowMask * 0.92);
    albedo = mix(albedo, wetShore * 0.80, riverMask * smoothstep(0.18, 0.04, hNorm));

    // Strong cavity ambient occlusion from baked curvature + strata crevices
    float ao = clamp(0.64 + curvature * 0.56 - rockFaceMask * (1.0 - ridgeA) * 0.14, 0.48, 1.12);
    albedo *= ao;

    // Crisp tactical ENU topographic contour hairlines (subtle, grounded)
    float contour = 1.0 - smoothstep(0.0, 0.075, abs(fract(vWorldPos.y * 0.125) - 0.5));
    float contourFade = 1.0 - smoothstep(85.0, 175.0, vDistToCam);
    albedo += vec3(0.08, 0.26, 0.22) * contour * contourFade * (0.12 + 0.10 * uNightFactor);

    // Ground RF jamming footprint warning wash projected onto terrain
    if (uJamEnabled > 0.5) {
      float dJam = length(vWorldPos.xz - uJamCenter.xz);
      float ring = exp(-pow((dJam - uJamRadius) * 0.65, 2.0));
      float innerWash = (1.0 - smoothstep(0.0, uJamRadius, dJam)) * 0.14;
      float pulse = 0.72 + 0.28 * sin(uTime * 3.4 - dJam * 0.25);
      albedo += vec3(0.95, 0.18, 0.26) * (ring * 0.60 + innerWash) * pulse;
    }

    // Triplanar ridged rock strata & wind-drifted snow normal map perturbation (kills smooth blobby terrain!)
    vec3 geomN = normalize(vWorldNormal);
    vec3 rockNormShift = vec3((ridgeB - 0.5) * 0.72, (strata - 0.5) * 0.36, (ridgeA - 0.5) * 0.72) * rockFaceMask;
    vec3 snowNormShift = vec3((micro - 0.5) * 0.20, 0.0, (strata - 0.5) * 0.20) * snowMask;
    vec3 N = normalize(geomN + rockNormShift + snowNormShift);
    vec3 L = normalize(uSunDirection);
    float sunVis = smoothstep(-0.15, 0.12, L.y);
    float diff = max(dot(N, L), 0.0) * sunVis;
    float hemi = 0.5 + 0.5 * N.y;

    // Subtle cool skylight bounce + crisp directional raking light
    vec3 lighting = mix(uAmbientGround, uAmbientSky, hemi) * (0.68 + 0.25 * (1.0 - uNightFactor));
    lighting += uSunColor * diff * 1.12;

    // Subtle snow specular sheen
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 H = normalize(V + L);
    float snowSpec = pow(max(dot(N, H), 0.0), 42.0) * snowMask * 0.32 * sunVis;

    vec3 color = albedo * lighting + uSunColor * snowSpec;

    // Exponential atmospheric aerial-perspective haze (Field-Hardening Rule 2.3)
    float haze = smoothstep(95.0, 265.0, vDistToCam);
    float expHaze = 1.0 - exp(-pow(vDistToCam * 0.0044, 1.55));
    float fogMix = clamp(max(haze * 0.78, expHaze), 0.0, 0.92);
    color = mix(color, uHorizonColor, fogMix);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createTerrainSplatFogMaterial(bakedMap: THREE.DataTexture): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: TERRAIN_SPLAT_FOG_VERTEX_SHADER,
    fragmentShader: TERRAIN_SPLAT_FOG_FRAGMENT_SHADER,
    uniforms: {
      uBakedTerrainMap: { value: bakedMap },
      uSunDirection: { value: new THREE.Vector3(0.76, 0.36, -0.54).normalize() },
      uSunColor: { value: new THREE.Color('#d4ecff') },
      uAmbientSky: { value: new THREE.Color('#79a7c7') },
      uAmbientGround: { value: new THREE.Color('#25332d') },
      uHorizonColor: { value: new THREE.Color('#7da8c4') },
      uJamCenter: { value: new THREE.Vector3(12, 38, 4) },
      uJamRadius: { value: 26.0 },
      uJamEnabled: { value: 1.0 },
      uTime: { value: 0 },
      uNightFactor: { value: 0.22 },
    },
  });
  mat.userData.tvtCustomShader = 'TerrainSplatFogGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// Custom Shader #2: AlpineGlacialWaterGLSL (Analytic Derivatives — Rule 10.2)
// ---------------------------------------------------------------------------

export const ALPINE_WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying float vDistToCam;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float swell = sin(wp.z * 0.16 + uTime * 1.4) * 0.05 + cos(wp.x * 0.24 - uTime * 1.1) * 0.03;
    wp.y += swell;
    vWorldPos = wp.xyz;
    vDistToCam = length(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const ALPINE_WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uZenithColor;
  uniform vec3 uWaterDeep;
  uniform vec3 uWaterShallow;

  varying vec3 vWorldPos;
  varying float vDistToCam;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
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
    float t = uTime;
    vec2 p = vWorldPos.xz * 0.24;

    // Pure analytic partial derivatives (dh/dx, dh/dz) — zero multi-tap FBM stalls
    vec2 k1 = vec2(0.75, 0.66) * 1.5;
    vec2 k2 = vec2(-0.58, 0.81) * 2.4;
    vec2 k3 = vec2(0.32, -0.94) * 3.8;
    vec2 grad = k1 * cos(dot(p, k1) + t * 1.45) * 0.18
              + k2 * cos(dot(p, k2) - t * 1.80) * 0.12
              + k3 * cos(dot(p, k3) + t * 2.25) * 0.07;

    float foam = vnoise(vWorldPos.xz * 0.35 + vec2(0.0, t * 0.65)) * 0.65
               + vnoise(vWorldPos.xz * 0.78 - vec2(t * 0.25, t * 0.45)) * 0.35;

    vec3 N = normalize(vec3(-grad.x * 0.32, 1.0, -grad.y * 0.32));
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = max(dot(N, V), 0.001);
    float fresnel = 0.03 + 0.97 * pow(1.0 - NdotV, 4.5);

    vec3 R = reflect(-V, N);
    vec3 skyRefl = mix(uHorizonColor, uZenithColor, pow(clamp(R.y, 0.0, 1.0), 0.55));
    vec3 body = mix(uWaterDeep, uWaterShallow, clamp(0.35 + foam * 0.35, 0.0, 1.0));

    vec3 L = normalize(uSunDirection);
    vec3 H = normalize(V + L);
    float spec = pow(max(dot(N, H), 0.0), 96.0) * smoothstep(-0.08, 0.08, L.y);

    vec3 color = mix(body, skyRefl, clamp(fresnel * 1.05, 0.10, 0.90)) + uSunColor * spec * 1.3;
    float foamLine = smoothstep(0.68, 0.88, foam) * 0.25;
    color = mix(color, vec3(0.84, 0.92, 0.96), foamLine);

    float haze = 1.0 - exp(-pow(vDistToCam * 0.0044, 1.55));
    color = mix(color, uHorizonColor, clamp(haze, 0.0, 0.90));

    gl_FragColor = vec4(color, 0.95);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createAlpineGlacialWaterMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    vertexShader: ALPINE_WATER_VERTEX_SHADER,
    fragmentShader: ALPINE_WATER_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uSunDirection: { value: new THREE.Vector3(0.76, 0.36, -0.54).normalize() },
      uSunColor: { value: new THREE.Color('#d4ecff') },
      uHorizonColor: { value: new THREE.Color('#7da8c4') },
      uZenithColor: { value: new THREE.Color('#0d2238') },
      uWaterDeep: { value: new THREE.Color('#0a2438') },
      uWaterShallow: { value: new THREE.Color('#1b536b') },
    },
  });
  mat.userData.tvtCustomShader = 'AlpineGlacialWaterGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// Custom Shader #3: WindShearLidarGLSL (Canyon Wind-Shear Ribbons + LiDAR Cones)
// ---------------------------------------------------------------------------

export const WIND_SHEAR_LIDAR_VERTEX_SHADER = /* glsl */ `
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

export const WIND_SHEAR_LIDAR_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform int uMode; // 0 = wind-shear flow ribbon, 1 = LiDAR avoidance cone
  uniform vec3 uPrimaryColor;
  uniform vec3 uAccentColor;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.0);

    vec3 col = uPrimaryColor;
    float alpha = 0.0;

    if (uMode == 0) {
      // Animated laminar alpine canyon wind-shear streamline packets
      float packet = fract(vUv.x * 3.5 - uTime * 0.65);
      float streak = smoothstep(0.0, 0.65, packet) * smoothstep(1.0, 0.80, packet);
      float taper = sin(vUv.y * 3.14159);
      col = mix(uPrimaryColor, uAccentColor, streak);
      alpha = taper * (0.18 + streak * 0.72) * uOpacity;
    } else {
      // Volumetric LiDAR obstacle-avoidance sweep cone with scanning rings
      float scan = 0.5 + 0.5 * sin(vUv.y * 28.0 - uTime * 7.5);
      float azBeam = 0.5 + 0.5 * cos(vUv.x * 37.699 + uTime * 4.2);
      float fade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
      col = mix(uPrimaryColor, uAccentColor, scan * 0.55 + fresnel * 0.45);
      alpha = (fresnel * 0.52 + scan * 0.22 + azBeam * 0.14) * fade * uOpacity;
    }

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createWindShearLidarMaterial(
  mode: 'wind-shear' | 'lidar-cone',
  primaryHex: string,
  accentHex: string,
  opacity = 0.55,
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: mode === 'lidar-cone' ? THREE.FrontSide : THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: WIND_SHEAR_LIDAR_VERTEX_SHADER,
    fragmentShader: WIND_SHEAR_LIDAR_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uMode: { value: mode === 'wind-shear' ? 0 : 1 },
      uPrimaryColor: { value: new THREE.Color(primaryHex) },
      uAccentColor: { value: new THREE.Color(accentHex) },
      uOpacity: { value: opacity },
    },
  });
  mat.userData.tvtCustomShader = `WindShearLidarGLSL:${mode}`;
  return mat;
}

// ---------------------------------------------------------------------------
// Custom Shader #4: VioFailoverCutawayGLSL (GPS-Denied VIO / Optical-Flow Dome)
// ---------------------------------------------------------------------------

export const VIO_FAILOVER_VERTEX_SHADER = /* glsl */ `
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

export const VIO_FAILOVER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uVioColor;
  uniform vec3 uAlertColor;
  uniform float uJamRatio;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    // Architectural cutaway sector (240 deg open wedge exposing inner VIO lock core)
    if (vUv.x > 0.68 && vUv.x < 0.96) {
      discard;
    }

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.2);

    float latGrid = smoothstep(0.90, 0.98, abs(sin(vUv.y * 31.4159)));
    float lonGrid = smoothstep(0.92, 0.99, abs(sin(vUv.x * 37.699)));
    float sweep = smoothstep(0.75, 0.98, sin(vUv.y * 12.566 - uTime * 3.8));
    float cutRim = smoothstep(0.64, 0.68, vUv.x) + smoothstep(0.99, 0.96, vUv.x);

    vec3 baseCol = mix(uVioColor, uAlertColor, uJamRatio * 0.32);
    vec3 col = baseCol * (0.55 + fresnel * 0.85 + sweep * 0.45) + vec3(0.55, 0.90, 1.0) * (latGrid + lonGrid) * 0.32;
    col = mix(col, vec3(0.95, 0.78, 0.28), clamp(cutRim, 0.0, 1.0) * 0.85);

    float alpha = clamp((fresnel * 0.42 + (latGrid + lonGrid) * 0.24 + sweep * 0.16 + cutRim * 0.42) * uOpacity, 0.06, 0.62);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createVioFailoverCutawayMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: VIO_FAILOVER_VERTEX_SHADER,
    fragmentShader: VIO_FAILOVER_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uVioColor: { value: new THREE.Color('#38bdf8') },
      uAlertColor: { value: new THREE.Color('#f43f5e') },
      uJamRatio: { value: 0.35 },
      uOpacity: { value: 0.68 },
    },
  });
  mat.userData.tvtCustomShader = 'VioFailoverCutawayGLSL';
  return mat;
}
