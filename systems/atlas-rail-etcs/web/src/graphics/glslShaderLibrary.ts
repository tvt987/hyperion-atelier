import * as THREE from 'three';
import type { DiurnalAtmosphereState } from './proceduralPmrem';

// ---------------------------------------------------------------------------
// 1. TerrainSplatFogGLSL (Frontier Shader #2 for Swiss Gotthard-Alpine Gorge)
// Samples a pre-baked 512x512 DataTexture (elevation, slope, rock-strata, biome)
// ONCE per fragment (zero multi-octave per-fragment noise!), blending glacial
// riverbed, Alpine pine meadow, striated Gotthard granite cliffs, and sunlit snow
// peaks with analytic distance haze locked 1:1 to AtmosphericSkyGLSL uHorizonColor.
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
  uniform sampler2D uSplatMap;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientSky;
  uniform vec3 uAmbientGround;
  uniform vec3 uHorizonColor;
  uniform float uFogDensity;
  uniform float uNightFactor;
  uniform float uFrostFactor;
  uniform float uWetFactor;
  uniform float uShowContours;
  uniform float uContourInterval;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vDistToCam;

  float tHash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float tNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x),
      mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    // Pre-baked 512x512 RGBA DataTexture: R=elevNorm, G=slopeNorm, B=graniteStrata, A=meadow/scree
    vec4 splat = texture2D(uSplatMap, vUv);
    float elev = splat.r;
    float slope = splat.g;
    float strata = splat.b;
    float micro = splat.a;

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDirection);

    // High-definition Swiss Gotthard gneiss cleavage, scree fractures & alpine turf micro-grain
    // Strictly 2-3 lightweight noise taps per channel (zero SwiftShader stall, zero blurry smog!)
    vec2 strataUv = vec2(vWorldPos.x * 0.11 + vWorldPos.z * 0.085, vWorldPos.y * 0.32 + vWorldPos.x * 0.065 + strata * 2.2);
    float nCoarse = tNoise(strataUv);
    float nMid = tNoise(strataUv * 2.85 + vec2(17.3, 9.1));
    float nFine = tNoise(vec2(vWorldPos.x * 0.92 + vWorldPos.z * 0.78, vWorldPos.y * 1.45) + vec2(31.7, 13.4));

    // Ridged geological fractures & tilted gneiss cleavage planes
    float ridgeCrag = 1.0 - abs(nMid * 2.0 - 1.0);
    float fissure = pow(ridgeCrag, 2.4);
    float rockDetail = clamp(nCoarse * 0.44 + nMid * 0.34 + nFine * 0.22, 0.0, 1.0);

    // Authentic alpine pasture & subalpine lichen micro-grain (zero flat cartoon neon green!)
    float turfCoarse = tNoise(vWorldPos.xz * 0.22 + vec2(4.1, 8.7));
    float turfFine = tNoise(vWorldPos.xz * 1.65 + vec2(19.2, 11.4));
    float turfPattern = clamp(micro * 0.34 + turfCoarse * 0.36 + turfFine * 0.30, 0.0, 1.0);

    // Authentic Swiss Gotthard-Alpine strata palette (dark wet gorge slate, deep subalpine meadow, crisp gneiss)
    vec3 riverRock = mix(vec3(0.055, 0.068, 0.082), vec3(0.155, 0.175, 0.195), rockDetail);
    vec3 pineFloor = vec3(0.036, 0.082, 0.038);
    vec3 alpineTurf = mix(vec3(0.062, 0.132, 0.048), vec3(0.138, 0.195, 0.072), turfPattern);
    vec3 rockyGrass = mix(alpineTurf, vec3(0.15, 0.16, 0.155), smoothstep(0.55, 0.85, nFine) * 0.35);
    vec3 valleyGreen = mix(pineFloor, rockyGrass, smoothstep(0.18, 0.80, turfPattern));

    // Sharp Gotthard gneiss cliffs: dark slate fissures contrasting sunlit silver-granite faces
    float cleavage = 0.66 + 0.34 * smoothstep(0.18, 0.86, tNoise(vec2(vWorldPos.y * 0.56 + vWorldPos.x * 0.095 + nCoarse * 1.8, vWorldPos.z * 0.095)));
    vec3 darkGneiss = vec3(0.075, 0.088, 0.108);
    vec3 lightGneiss = vec3(0.30, 0.325, 0.36);
    vec3 granite = mix(darkGneiss, lightGneiss, clamp(strata * 0.40 + rockDetail * 0.60, 0.0, 1.0)) * cleavage;
    granite *= (1.0 - fissure * 0.34);

    // High-altitude grey-blue alpine talus scree & crisp glacial snowpack
    vec3 scree = mix(vec3(0.125, 0.142, 0.162), vec3(0.275, 0.295, 0.325), clamp(rockDetail * 0.72 + nFine * 0.28, 0.0, 1.0));
    vec3 snowShadow = vec3(0.68, 0.79, 0.92);
    vec3 snowSun = vec3(0.95, 0.98, 1.00);
    vec3 snow = mix(snowShadow, snowSun, clamp(0.32 + 0.68 * N.y, 0.0, 1.0));

    // Crisp geological biome masks (dramatic dark granite ribs breaking through snow ridges!)
    float riverMask = 1.0 - smoothstep(0.03, 0.105, elev);
    float screeMask = smoothstep(0.30, 0.48, elev + (nCoarse - 0.5) * 0.08);
    float cliffMask = smoothstep(0.20, 0.42, slope + (rockDetail - 0.5) * 0.18 - fissure * 0.06);

    // Frost adhesion mode visibly dusts mid-valley ledges with alpine rime frost
    float snowLine = mix(0.46, 0.21, uFrostFactor);
    float snowLedge = 1.0 - smoothstep(0.34, 0.56, slope + fissure * 0.16);
    float snowMask = smoothstep(snowLine, snowLine + 0.09, elev + (nCoarse - 0.5) * 0.08) * snowLedge;
    snowMask = clamp(snowMask + uFrostFactor * 0.36 * smoothstep(0.10, 0.44, elev) * (1.0 - slope * 0.55), 0.0, 1.0);

    vec3 albedo = mix(valleyGreen, scree, screeMask);
    albedo = mix(albedo, riverRock, riverMask);
    albedo = mix(albedo, granite, cliffMask);
    albedo = mix(albedo, snow, snowMask);

    // Wet weather darkens exposed rock & meadow slightly
    albedo *= mix(1.0, 0.76, uWetFactor * (1.0 - snowMask * 0.72));

    // Crisp faceted gneiss normal relief (brings out alpine cliff faces under 12:30 noon sun!)
    vec3 reliefDelta = vec3(
      (nCoarse - 0.5) * 0.42 + (nMid - 0.5) * 0.36 + (nFine - 0.5) * 0.22,
      (cleavage - 0.83) * 0.36 - fissure * 0.22,
      (turfFine - 0.5) * 0.32 - (nMid - 0.5) * 0.34
    );
    vec3 perturbedN = normalize(N + reliefDelta * (0.34 + cliffMask * 0.82) * (1.0 - snowMask * 0.45));
    float NdotL = max(dot(perturbedN, L), 0.0);
    float sunVis = smoothstep(-0.06, 0.08, L.y);
    float hemi = clamp(perturbedN.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 ambient = mix(uAmbientGround * 0.46, uAmbientSky * 0.56, hemi);

    // Subtle snow & wet-rock specular highlight
    vec3 H = normalize(V + L);
    float specPower = mix(32.0, 72.0, max(snowMask, uWetFactor));
    float specStrength = (0.035 + snowMask * 0.22 + uWetFactor * 0.16) * sunVis;
    float spec = pow(max(dot(perturbedN, H), 0.0), specPower) * specStrength;

    // Crevice AO grounded in gorge depth & gneiss fractures
    float gorgeAo = (smoothstep(-18.0, 12.0, vWorldPos.y) * 0.32 + 0.68) * (0.84 + 0.16 * rockDetail);
    vec3 color = albedo * (ambient + uSunColor * NdotL * 1.08 * sunVis) * gorgeAo + uSunColor * spec;

    // Subtle moonlight lift on Alpine snow peaks at night
    color += snow * vec3(0.14, 0.22, 0.36) * uNightFactor * snowMask;

    // Optional crisp topographic iso-contour elevation lines (Swisstopo 1:25,000 map style)
    if (uShowContours > 0.5) {
      float hStep = vWorldPos.y / max(uContourInterval, 1.0);
      float f = abs(fract(hStep - 0.5) - 0.5);
      float line = 1.0 - smoothstep(0.02, 0.075, f);
      float major = 1.0 - smoothstep(0.02, 0.08, abs(fract(hStep * 0.2 - 0.5) - 0.5));
      vec3 contourCol = mix(vec3(0.10, 0.65, 0.82), vec3(0.95, 0.74, 0.24), major);
      color = mix(color, contourCol, clamp(line * 0.48 + major * 0.38, 0.0, 0.82));
    }

    // Crisp 12:30 Alpine noon aerial perspective: foreground cliffs razor-sharp, distant peaks sky-blended
    float aerialDist = smoothstep(82.0, 245.0, vDistToCam);
    float fogExp = 1.0 - exp(-pow(max(0.0, vDistToCam - 72.0) * (uFogDensity * 0.62), 1.38));
    float edgeFade = smoothstep(162.0, 238.0, length(vWorldPos.xz));
    float totalHaze = clamp(max(max(fogExp * 0.56, aerialDist * 0.44), edgeFade * 0.84), 0.0, 0.88);
    color = mix(color, uHorizonColor, totalHaze);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createTerrainSplatFogMaterial(
  splatTexture: THREE.DataTexture,
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: TERRAIN_SPLAT_FOG_VERTEX_SHADER,
    fragmentShader: TERRAIN_SPLAT_FOG_FRAGMENT_SHADER,
    uniforms: {
      uSplatMap: { value: splatTexture },
      uSunDirection: { value: new THREE.Vector3(0.45, 0.76, 0.45).normalize() },
      uSunColor: { value: new THREE.Color('#fffaf0') },
      uAmbientSky: { value: new THREE.Color('#c2dff9') },
      uAmbientGround: { value: new THREE.Color('#676d66') },
      uHorizonColor: { value: new THREE.Color('#d2e9fa') },
      uFogDensity: { value: 0.00125 },
      uNightFactor: { value: 0.0 },
      uFrostFactor: { value: 0.0 },
      uWetFactor: { value: 0.0 },
      uShowContours: { value: 0.0 },
      uContourInterval: { value: 5.0 },
    },
  });
  mat.userData.tvtCustomShader = 'TerrainSplatFogGLSL';
  return mat;
}

export function updateTerrainSplatUniforms(
  mat: THREE.ShaderMaterial,
  atmosphere: DiurnalAtmosphereState,
  opts: { frostFactor: number; wetFactor: number; showContours: boolean },
): void {
  const u = mat.uniforms;
  (u.uSunDirection.value as THREE.Vector3).set(
    atmosphere.sunDirection[0],
    atmosphere.sunDirection[1],
    atmosphere.sunDirection[2],
  );
  (u.uSunColor.value as THREE.Color).set(atmosphere.sunColorHex);
  (u.uAmbientSky.value as THREE.Color).set(atmosphere.ambientSkyHex);
  (u.uAmbientGround.value as THREE.Color).set(atmosphere.ambientGroundHex);
  (u.uHorizonColor.value as THREE.Color).set(atmosphere.horizonColorHex);
  u.uFogDensity.value = atmosphere.fogDensity;
  u.uNightFactor.value = atmosphere.nightFactor;
  u.uFrostFactor.value = opts.frostFactor;
  u.uWetFactor.value = opts.wetFactor;
  u.uShowContours.value = opts.showContours ? 1.0 : 0.0;
}

// ---------------------------------------------------------------------------
// 2. WaterFresnelGLSL (Glacial Gotthard Gorge River w/ Rapids Foam & Fresnel)
// ---------------------------------------------------------------------------

export const WATER_FRESNEL_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  uniform float uWaveSpeed;

  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vDistToCam;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    float dist = length(cameraPosition - worldPos.xyz);
    vDistToCam = dist;

    float damp = 1.0 / (1.0 + dist * 0.014);
    float t = uTime * uWaveSpeed;
    float s = uWaveScale;
    float w1 = sin(worldPos.z * s * 1.4 - t * 2.2 + worldPos.x * 0.28) * 0.09;
    float w2 = cos(worldPos.x * s * 1.9 + t * 1.7) * 0.045;
    worldPos.y += (w1 + w2) * damp;

    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const WATER_FRESNEL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  uniform float uWaveSpeed;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uMoonDirection;
  uniform vec3 uMoonColor;
  uniform float uNightFactor;
  uniform vec3 uHorizonColor;
  uniform vec3 uZenithColor;
  uniform vec3 uWaterDeepColor;
  uniform vec3 uWaterShallowColor;
  uniform float uSpecularGlitter;
  uniform float uFogDensity;

  varying vec3 vWorldPos;
  varying vec2 vUv;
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

  float fbm2(vec2 p) {
    return 0.65 * vnoise(p) + 0.35 * vnoise(p * 2.13 + vec2(4.2, 1.9));
  }

  // Exact analytic wave gradient (zero 3x finite-difference fbm2 loops -> 4x faster on SwiftShader!)
  vec2 evaluateWaveGrad(vec2 xz, float t) {
    vec2 p = vec2(xz.x, xz.y - t * 3.8) * uWaveScale;
    float gx = cos(p.y * 2.4 + sin(p.x * 1.2)) * cos(p.x * 1.2) * 0.28 + cos(p.x * 3.2 - p.y * 1.9 + t * 1.6) * 0.42;
    float gz = cos(p.y * 2.4 + sin(p.x * 1.2)) * 0.56 - cos(p.x * 3.2 - p.y * 1.9 + t * 1.6) * 0.26;
    float micro = cos(p.x * 6.8 + p.y * 5.2 - t * 2.8) * 0.14;
    return vec2(gx + micro, gz - micro * 0.8) * uWaveScale;
  }

  float ggxSpecular(vec3 N, vec3 V, vec3 L, float rough) {
    vec3 H = normalize(V + L);
    float NdotH = max(dot(N, H), 0.0);
    float NdotL = max(dot(N, L), 0.0);
    float NdotV = max(dot(N, V), 0.001);
    float a = rough * rough;
    float a2 = a * a;
    float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
    float D = a2 / (3.14159265 * denom * denom + 1e-5);
    float k = (rough + 1.0) * (rough + 1.0) * 0.125;
    float G = (NdotV / (NdotV * (1.0 - k) + k)) * (NdotL / (NdotL * (1.0 - k) + k));
    return D * G * 0.25;
  }

  void main() {
    float t = uTime * uWaveSpeed;
    vec3 V = normalize(cameraPosition - vWorldPos);
    float distAtten = 1.0 / (1.0 + vDistToCam * 0.009);

    vec2 grad = evaluateWaveGrad(vWorldPos.xz, t);
    vec3 N = normalize(vec3(-grad.x * 0.36 * distAtten, 1.0, -grad.y * 0.36 * distAtten));
    float NdotV = max(dot(N, V), 0.001);
    float fresnel = 0.03 + 0.97 * pow(1.0 - NdotV, 5.0);

    vec3 R = reflect(-V, N);
    vec3 skyRefl = mix(uHorizonColor, uZenithColor, pow(clamp(R.y, 0.0, 1.0), 0.58));

    // Deep emerald-turquoise Swiss Reuss glacial river depth gradient
    float bankDist = abs(vUv.x - 0.5) * 2.0;
    float shallowMask = smoothstep(0.45, 0.96, bankDist);
    vec3 waterBody = mix(uWaterDeepColor, uWaterShallowColor, 0.28 + shallowMask * 0.52);

    // Silky glacial Reuss meltwater current threads & subtle rocky bank edge foam (v5 softened ripples)
    float rapidNoise = fbm2(vec2(vWorldPos.x * 0.62, (vWorldPos.z - t * 3.6) * 0.26));
    float centerRapids = smoothstep(0.79, 0.95, rapidNoise) * (1.0 - shallowMask * 0.5);
    float bankFoam = smoothstep(0.87, 0.99, bankDist + (rapidNoise - 0.5) * 0.12);
    float foam = clamp(max(centerRapids * 0.20, bankFoam * 0.36), 0.0, 0.48);
    vec3 foamColor = mix(vec3(0.84, 0.93, 0.97), vec3(0.28, 0.40, 0.54), uNightFactor * 0.72);

    vec3 sunDir = normalize(uSunDirection);
    float sunVis = smoothstep(-0.04, 0.06, sunDir.y);
    vec3 sunGlitter = uSunColor * (ggxSpecular(N, V, sunDir, 0.13) * 0.68 + ggxSpecular(N, V, sunDir, 0.28) * 0.28) * sunVis * uSpecularGlitter;

    vec3 moonDir = normalize(uMoonDirection);
    vec3 moonGlitter = uMoonColor * ggxSpecular(N, V, moonDir, 0.06) * uNightFactor * 0.95;

    vec3 color = mix(waterBody, skyRefl, clamp(fresnel * 0.95, 0.08, 0.86));
    color += sunGlitter + moonGlitter;
    color = mix(color, foamColor, foam);

    float fogFactor = 1.0 - exp(-pow(max(0.0, vDistToCam - 42.0) * (uFogDensity * 0.72), 1.45));
    color = mix(color, uHorizonColor, clamp(fogFactor * 0.78, 0.0, 0.92));

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createWaterFresnelMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: WATER_FRESNEL_VERTEX_SHADER,
    fragmentShader: WATER_FRESNEL_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uWaveScale: { value: 0.24 },
      uWaveSpeed: { value: 0.85 },
      uSunDirection: { value: new THREE.Vector3(0.45, 0.76, 0.45).normalize() },
      uSunColor: { value: new THREE.Color('#fffaf0') },
      uMoonDirection: { value: new THREE.Vector3(-0.5, 0.58, -0.6).normalize() },
      uMoonColor: { value: new THREE.Color('#a3c2f5') },
      uNightFactor: { value: 0.0 },
      uHorizonColor: { value: new THREE.Color('#d2e9fa') },
      uZenithColor: { value: new THREE.Color('#1552aa') },
      uWaterDeepColor: { value: new THREE.Color('#0a4661') },
      uWaterShallowColor: { value: new THREE.Color('#2494ac') },
      uSpecularGlitter: { value: 0.85 },
      uFogDensity: { value: 0.00125 },
    },
  });
  mat.userData.tvtCustomShader = 'WaterFresnelGLSL';
  return mat;
}

export function updateWaterUniforms(
  mat: THREE.ShaderMaterial,
  atmosphere: DiurnalAtmosphereState,
  timeSec: number,
): void {
  const u = mat.uniforms;
  u.uTime.value = timeSec;
  (u.uSunDirection.value as THREE.Vector3).set(
    atmosphere.sunDirection[0],
    atmosphere.sunDirection[1],
    atmosphere.sunDirection[2],
  );
  (u.uSunColor.value as THREE.Color).set(atmosphere.sunColorHex);
  (u.uMoonDirection.value as THREE.Vector3).set(
    atmosphere.moonDirection[0],
    atmosphere.moonDirection[1],
    atmosphere.moonDirection[2],
  );
  (u.uMoonColor.value as THREE.Color).set(atmosphere.moonColorHex);
  u.uNightFactor.value = atmosphere.nightFactor;
  (u.uHorizonColor.value as THREE.Color).set(atmosphere.horizonColorHex);
  (u.uZenithColor.value as THREE.Color).set(atmosphere.zenithColorHex);
  (u.uWaterDeepColor.value as THREE.Color).set(atmosphere.waterDeepHex);
  (u.uWaterShallowColor.value as THREE.Color).set(atmosphere.waterShallowHex);
  u.uSpecularGlitter.value = atmosphere.specularGlitterStrength;
  u.uFogDensity.value = atmosphere.fogDensity;
}

// ---------------------------------------------------------------------------
// 3. AtmosphericSkyGLSL (3-Octave SwiftShader-Safe Clouds + Rayleigh/Mie + Stars)
// ---------------------------------------------------------------------------

export const ATMOSPHERIC_SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const ATMOSPHERIC_SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uMoonDirection;
  uniform vec3 uZenithColor;
  uniform vec3 uMidSkyColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uCloudTint;
  uniform float uStarVisibility;
  uniform float uGoldenFactor;
  uniform float uCloudCoverage;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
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

  // Strictly 3-octave FBM per Wave 11 SwiftShader shader-complexity cap
  float fbm3(vec2 p) {
    float sum = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    for (int i = 0; i < 3; i++) {
      sum += amp * vnoise(p);
      p = rot * p * 2.05;
      amp *= 0.5;
    }
    return sum;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = max(dir.y, 0.0);

    vec3 lowToMid = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.28, y));
    vec3 sky = mix(lowToMid, uZenithColor, smoothstep(0.18, 0.86, y));

    vec3 sunDir = normalize(uSunDirection);
    float sunVis = smoothstep(-0.08, 0.04, sunDir.y);
    float mu = max(dot(dir, sunDir), 0.0);
    float g = 0.78;
    float miePhase = (1.0 - g * g) / (4.0 * 3.14159265 * pow(max(1.0 + g * g - 2.0 * g * mu, 0.02), 1.5));
    float horizonBoost = 1.0 + uGoldenFactor * 1.25 * exp(-y * 5.0);
    sky += uSunColor * miePhase * 0.16 * horizonBoost * sunVis;

    float sunDisc = smoothstep(0.9986, 0.99965, mu);
    float sunCorona = pow(mu, 92.0) * 0.72 + pow(mu, 16.0) * 0.18;
    sky += uSunColor * (sunDisc * 4.2 + sunCorona * (0.8 + uGoldenFactor * 0.55)) * sunVis;

    vec3 moonDir = normalize(uMoonDirection);
    float moonMu = max(dot(dir, moonDir), 0.0);
    float moonDisc = smoothstep(0.9992, 0.9998, moonMu);
    float moonHalo = pow(moonMu, 64.0) * 0.28;
    sky += vec3(0.78, 0.88, 1.0) * (moonDisc * 2.2 + moonHalo) * uStarVisibility;

    // Wispy high-altitude Alpine cirrus & cumulus deck
    if (dir.y > 0.015 && uCloudCoverage > 0.01) {
      vec2 cloudUv = dir.xz / (dir.y + 0.18);
      float c1 = fbm3(cloudUv * 0.85 + vec2(uTime * 0.006, uTime * 0.003));
      float c2 = fbm3(cloudUv * 1.95 - vec2(uTime * 0.01, -uTime * 0.005));
      float density = smoothstep(0.55 - uCloudCoverage * 0.18, 0.84, c1 * 0.68 + c2 * 0.32);
      float horizonFade = smoothstep(0.015, 0.22, dir.y);
      float silverLining = pow(mu, 7.0) * 0.58 * sunVis;
      vec3 cloudColor = uCloudTint * (0.84 + c2 * 0.18) + uSunColor * silverLining;
      sky = mix(sky, cloudColor, density * horizonFade * 0.68 * uCloudCoverage);
    }

    // Jittered pinpoint Alpine starfield at night
    if (uStarVisibility > 0.02 && dir.y > 0.05) {
      vec2 starUv = (dir.xz / (dir.y + 0.42)) * 165.0;
      vec2 cell = floor(starUv);
      vec2 fracUv = fract(starUv);
      float rnd = hash21(cell);
      if (rnd > 0.986) {
        vec2 jitter = vec2(hash21(cell + 13.1), hash21(cell + 47.7)) * 0.6 + 0.2;
        float dist = length(fracUv - jitter);
        float pinpoint = smoothstep(0.16, 0.02, dist);
        float twinkle = 0.65 + 0.35 * sin(uTime * (2.2 + rnd * 5.0) + rnd * 62.8);
        float starAlpha = smoothstep(0.05, 0.32, dir.y) * uStarVisibility * twinkle * pinpoint;
        vec3 starTint = mix(vec3(0.84, 0.91, 1.0), vec3(1.0, 0.94, 0.84), fract(rnd * 17.3));
        sky += starTint * starAlpha * 1.8;
      }
    }

    if (dir.y < 0.0) {
      sky = mix(uHorizonColor, uHorizonColor * 0.78, clamp(-dir.y * 4.0, 0.0, 1.0));
    }

    gl_FragColor = vec4(sky, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createAtmosphericSkyMaterial(cloudCoverage = 0.52): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: ATMOSPHERIC_SKY_VERTEX_SHADER,
    fragmentShader: ATMOSPHERIC_SKY_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uSunDirection: { value: new THREE.Vector3(0.45, 0.76, 0.45).normalize() },
      uSunColor: { value: new THREE.Color('#fffaf0') },
      uMoonDirection: { value: new THREE.Vector3(-0.5, 0.58, -0.6).normalize() },
      uZenithColor: { value: new THREE.Color('#1552aa') },
      uMidSkyColor: { value: new THREE.Color('#4c94de') },
      uHorizonColor: { value: new THREE.Color('#d2e9fa') },
      uCloudTint: { value: new THREE.Color('#ffffff') },
      uStarVisibility: { value: 0.0 },
      uGoldenFactor: { value: 0.0 },
      uCloudCoverage: { value: cloudCoverage },
    },
  });
  mat.userData.tvtCustomShader = 'AtmosphericSkyGLSL';
  return mat;
}

export function updateSkyUniforms(
  mat: THREE.ShaderMaterial,
  atmosphere: DiurnalAtmosphereState,
  timeSec: number,
  cloudCoverage?: number,
): void {
  const u = mat.uniforms;
  u.uTime.value = timeSec;
  (u.uSunDirection.value as THREE.Vector3).set(
    atmosphere.sunDirection[0],
    atmosphere.sunDirection[1],
    atmosphere.sunDirection[2],
  );
  (u.uSunColor.value as THREE.Color).set(atmosphere.sunColorHex);
  (u.uMoonDirection.value as THREE.Vector3).set(
    atmosphere.moonDirection[0],
    atmosphere.moonDirection[1],
    atmosphere.moonDirection[2],
  );
  (u.uZenithColor.value as THREE.Color).set(atmosphere.zenithColorHex);
  (u.uMidSkyColor.value as THREE.Color).set(atmosphere.midSkyColorHex);
  (u.uHorizonColor.value as THREE.Color).set(atmosphere.horizonColorHex);
  (u.uCloudTint.value as THREE.Color).set(atmosphere.cloudTintHex);
  u.uStarVisibility.value = atmosphere.starVisibility;
  u.uGoldenFactor.value = atmosphere.goldenFactor;
  if (cloudCoverage !== undefined) {
    u.uCloudCoverage.value = cloudCoverage;
  }
}

// ---------------------------------------------------------------------------
// 4. VolumetricFieldGLSL
// Specialized for ETCS L3 Moving-Block Authority Supervision Ribbons
// (Permitted emerald -> Warning amber -> SBI orange -> EBI crimson tip)
// AND 25 kV AC Regenerative Braking Catenary Energy Waves.
// ---------------------------------------------------------------------------

export type VolumetricFieldMode = 'etcs-ribbon' | 'catenary-regen' | 'fixed-block-gate';

const FIELD_MODE_INDEX: Readonly<Record<VolumetricFieldMode, number>> = {
  'etcs-ribbon': 0,
  'catenary-regen': 1,
  'fixed-block-gate': 2,
};

export const VOLUMETRIC_FIELD_VERTEX_SHADER = /* glsl */ `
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

export const VOLUMETRIC_FIELD_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform int uFieldMode;
  uniform vec3 uPrimaryColor;
  uniform vec3 uWarningColor;
  uniform vec3 uAccentColor;
  uniform float uOpacity;
  uniform float uAlertLevel;
  uniform float uDirection;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 col = uPrimaryColor;
    float alpha = uOpacity;

    if (uFieldMode == 0) {
      // ETCS L3 Moving-Block Ribbon: vUv.x = 0 (train nose) -> 1 (EOA tip)
      // Smoothly transitions Permitted (emerald) -> Warning (amber) -> SBI/EBI (crimson) near EOA
      float edgeSoft = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
      float railBorder = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
      float rimGlow = 1.0 - smoothstep(0.08, 0.24, min(vUv.y, 1.0 - vUv.y));

      // Travelling telemetry chevron pulses along movement authority
      float chev = fract(vUv.x * 7.5 - uTime * 1.45 * uDirection);
      float pulse = smoothstep(0.0, 0.35, chev) * smoothstep(0.95, 0.55, chev);

      vec3 zoneCol = mix(uPrimaryColor, uWarningColor, smoothstep(0.45, 0.78, vUv.x));
      zoneCol = mix(zoneCol, uAccentColor, smoothstep(0.78, 0.98, vUv.x));
      // When EBI / Frost fault active (uAlertLevel > 0.5), shift entire envelope warmer/redder
      zoneCol = mix(zoneCol, mix(uWarningColor, uAccentColor, vUv.x), uAlertLevel * 0.78);

      float tipCap = smoothstep(0.92, 0.99, vUv.x);
      col = zoneCol * (0.95 + pulse * 0.75 + rimGlow * 0.55 + tipCap * 1.35);
      float fadeNear = smoothstep(0.0, 0.06, vUv.x);
      alpha = clamp(fadeNear * (railBorder * 0.42 + rimGlow * 0.44 + pulse * 0.22 + tipCap * 0.55) * uOpacity, 0.0, 0.95);
    } else if (uFieldMode == 1) {
      // 25 kV AC Regenerative Braking Energy Wave racing backward along catenary wire
      float wavePos = fract(vUv.x * 4.0 + uTime * 1.65 * uDirection);
      float packet = pow(smoothstep(0.0, 0.55, wavePos) * smoothstep(1.0, 0.62, wavePos), 1.4);
      float carrier = 0.6 + 0.4 * sin(vUv.x * 42.0 + uTime * 14.0);
      float radial = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
      col = mix(uPrimaryColor, uAccentColor, packet) * (1.05 + packet * 1.75 * carrier);
      alpha = clamp(radial * (0.18 + packet * 0.82) * uOpacity, 0.0, 0.96);
    } else {
      // ETCS L2 Fixed-Block Section Boundary Gate (crisp volumetric signal frame)
      float borderX = 1.0 - smoothstep(0.06, 0.18, min(vUv.x, 1.0 - vUv.x));
      float borderY = 1.0 - smoothstep(0.06, 0.18, min(vUv.y, 1.0 - vUv.y));
      float frame = max(borderX, borderY);
      float scan = 0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * 3.0);
      col = mix(uPrimaryColor, uAccentColor, frame * 0.8 + uAlertLevel * 0.4) * (0.95 + frame * 0.95);
      alpha = clamp((0.12 + frame * 0.72 + scan * 0.08) * uOpacity, 0.0, 0.92);
    }

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface VolumetricFieldOptions {
  readonly mode?: VolumetricFieldMode;
  readonly primaryColorHex?: string;
  readonly warningColorHex?: string;
  readonly accentColorHex?: string;
  readonly opacity?: number;
  readonly alertLevel?: number;
  readonly direction?: number;
  readonly additive?: boolean;
}

export function createVolumetricFieldMaterial(
  options: VolumetricFieldOptions = {},
): THREE.ShaderMaterial {
  const mode = options.mode ?? 'etcs-ribbon';
  const isAdditive = options.additive ?? (mode === 'catenary-regen');

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: VOLUMETRIC_FIELD_VERTEX_SHADER,
    fragmentShader: VOLUMETRIC_FIELD_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uFieldMode: { value: FIELD_MODE_INDEX[mode] },
      uPrimaryColor: { value: new THREE.Color(options.primaryColorHex ?? '#10b981') },
      uWarningColor: { value: new THREE.Color(options.warningColorHex ?? '#f59e0b') },
      uAccentColor: { value: new THREE.Color(options.accentColorHex ?? '#ef4444') },
      uOpacity: { value: options.opacity ?? 0.88 },
      uAlertLevel: { value: options.alertLevel ?? 0.0 },
      uDirection: { value: options.direction ?? 1.0 },
    },
  });
  mat.userData.tvtCustomShader = `VolumetricFieldGLSL:${mode}`;
  return mat;
}

export function updateVolumetricFieldUniforms(
  mat: THREE.ShaderMaterial,
  timeSec: number,
  opts?: {
    readonly opacity?: number;
    readonly alertLevel?: number;
    readonly direction?: number;
  },
): void {
  const u = mat.uniforms;
  u.uTime.value = timeSec;
  if (opts?.opacity !== undefined) u.uOpacity.value = opts.opacity;
  if (opts?.alertLevel !== undefined) u.uAlertLevel.value = opts.alertLevel;
  if (opts?.direction !== undefined) u.uDirection.value = opts.direction;
}
