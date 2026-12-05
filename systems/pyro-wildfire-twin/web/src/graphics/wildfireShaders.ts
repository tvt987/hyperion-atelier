import * as THREE from 'three';
import {
  evaluateDiurnalAtmosphere,
  type DiurnalAtmosphereState,
  type DiurnalSeason,
} from './proceduralPmrem';
import { TERRAIN_WORLD_SIZE } from './sierraTerrain';

export type TacticalOverlayMode = 'visual' | 'flir' | 'byram' | 'spotting';

export const OVERLAY_MODE_INDEX: Readonly<Record<TacticalOverlayMode, number>> = {
  visual: 0,
  flir: 1,
  byram: 2,
  spotting: 3,
};

/**
 * Evaluates Sierra Nevada Ember Smoke-Haze atmosphere built atop evaluateDiurnalAtmosphere.
 * Adds realistic warm wildfire smoke scattering at golden-hour sunset while keeping
 * exact 1:1 horizon color sync between AtmosphericSkyGLSL and TerrainSplatFogGLSL.
 */
export function evaluateWildfireAtmosphere(
  hours: number,
  smokeIntensity = 0.68,
  season: DiurnalSeason = 'summer',
): DiurnalAtmosphereState {
  const base = evaluateDiurnalAtmosphere(hours, season, 38.74);
  const s = Math.max(0, Math.min(1, smokeIntensity));
  const dayWarmth = (1.0 - base.nightFactor) * s;

  const mixHex = (hexA: string, hexB: string, t: number): string => {
    const a = parseInt(hexA.replace('#', ''), 16);
    const b = parseInt(hexB.replace('#', ''), 16);
    const ar = (a >> 16) & 255;
    const ag = (a >> 8) & 255;
    const ab = a & 255;
    const br = (b >> 16) & 255;
    const bg = (b >> 8) & 255;
    const bb = b & 255;
    const r = Math.round(ar + (br - ar) * t);
    const g = Math.round(ag + (bg - ag) * t);
    const bl = Math.round(ab + (bb - ab) * t);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
  };

  // Warm Sierra amber-copper smoke veil during twilight/day; crisp cold charcoal at Night FLIR
  const horizonSmoked =
    base.nightFactor > 0.6
      ? mixHex(base.horizonColorHex, '#2c1e24', s * 0.45)
      : mixHex(base.horizonColorHex, '#e27d42', dayWarmth * 0.48);

  const midSkySmoked =
    base.nightFactor > 0.6
      ? mixHex(base.midSkyColorHex, '#181829', s * 0.3)
      : mixHex(base.midSkyColorHex, '#99523f', dayWarmth * 0.42);

  const zenithSmoked =
    base.nightFactor > 0.6
      ? base.zenithColorHex
      : mixHex(base.zenithColorHex, '#2c2944', dayWarmth * 0.35);

  const cloudSmoked =
    base.nightFactor > 0.6
      ? mixHex(base.cloudTintHex, '#4a2e33', s * 0.4)
      : mixHex(base.cloudTintHex, '#f29f64', dayWarmth * 0.45);

  return {
    ...base,
    zenithColorHex: zenithSmoked,
    midSkyColorHex: midSkySmoked,
    horizonColorHex: horizonSmoked,
    fogColorHex: horizonSmoked,
    cloudTintHex: cloudSmoked,
    fogDensity: 0.0022 + 0.0012 * s,
  };
}

// ---------------------------------------------------------------------------
// 1. TerrainSplatFogGLSL
// Pre-baked 512x512 DataTexture biome splatting + dynamic Rothermel elliptical
// char scar + incandescent fire perimeter + crimson-magenta Phos-Chek stain +
// 4 tactical overlays (Visual, FLIR IR, Byram kW/m, Spotting) + zero-seam haze.
// ---------------------------------------------------------------------------

export const TERRAIN_SPLAT_FOG_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vTerrainUv;
  varying float vDistToCam;

  uniform float uTerrainWorldSize;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vTerrainUv = (wp.xz / uTerrainWorldSize) + vec2(0.5);
    vDistToCam = length(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const TERRAIN_SPLAT_FOG_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uSplatMap;
  uniform sampler2D uNormalMap;
  uniform float uTime;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientSky;
  uniform vec3 uAmbientGround;
  uniform vec3 uHorizonColor;
  uniform float uFogDensity;
  uniform float uNightFactor;

  // Rothermel coupled fire ellipse uniforms (world units)
  uniform vec2 uIgnitionXZ;
  uniform vec2 uWindDir;          // unit vector (ux, uz) in world XZ
  uniform float uFireHead;        // active head radius (contained) in world units
  uniform float uFireHeadUncont;  // uncontained head radius (for P90 / breach ghost)
  uniform float uFireBack;        // active backing radius in world units
  uniform float uLbRatio;         // Anderson L/B(U) aspect ratio
  uniform float uByramNorm;       // normalized Byram intensity [0..1]
  uniform float uExtinguished;    // 1.0 when moisture >= M_x

  // Phos-Chek crimson-magenta aerial retardant barrier (world XZ)
  uniform float uRetardantActive;
  uniform float uRetardantDist;   // downwind distance along wind vector
  uniform vec2 uRetardantCenter;  // world XZ anchor center (click-painted ridge)
  uniform vec2 uRetardantTangent; // unit tangent along barrier line
  uniform float uRetardantHalfLen;
  uniform float uRetardantWidth;
  uniform float uRetardantCoverageNorm; // 0..1 from L1..L8
  uniform float uSpottingRadius;  // downwind spotting distance in world units

  // Tactical overlay: 0=visual, 1=flir, 2=byram, 3=spotting
  uniform int uOverlayMode;
  uniform float uContourStrength;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vTerrainUv;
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

  // 2-octave fast fire-edge perturbation (SwiftShader 60 FPS safe)
  float fbm2(vec2 p) {
    return 0.62 * vnoise(p) + 0.38 * vnoise(p * 2.13 + vec2(4.7, -3.1));
  }

  // Ironbow FLIR Thermal IR palette (cold obsidian -> royal indigo -> magenta -> amber -> white-hot)
  vec3 flirIronbow(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 c0 = vec3(0.03, 0.05, 0.14);
    vec3 c1 = vec3(0.18, 0.10, 0.42);
    vec3 c2 = vec3(0.76, 0.16, 0.46);
    vec3 c3 = vec3(0.98, 0.56, 0.12);
    vec3 c4 = vec3(1.00, 0.98, 0.88);
    if (t < 0.25) return mix(c0, c1, t / 0.25);
    if (t < 0.52) return mix(c1, c2, (t - 0.25) / 0.27);
    if (t < 0.80) return mix(c2, c3, (t - 0.52) / 0.28);
    return mix(c3, c4, (t - 0.80) / 0.20);
  }

  void main() {
    vec4 splat = texture2D(uSplatMap, clamp(vTerrainUv, 0.002, 0.998));
    vec3 bakedN = normalize(texture2D(uNormalMap, clamp(vTerrainUv, 0.002, 0.998)).xyz * 2.0 - 1.0);
    vec3 N = normalize(mix(normalize(vWorldNormal), bakedN, 0.72));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDirection);

    float elev = splat.r;
    float slope = splat.g;
    float curv = splat.b;
    float creek = splat.a;

    // 1. Physically Linear-Space Sierra Nevada Biome Splatting (rendered through ACESFilmic + sRGB)
    vec3 riparianMoss = vec3(0.024, 0.072, 0.022);
    vec3 chaparralOlive = vec3(0.088, 0.082, 0.032);
    vec3 pineDuff = vec3(0.028, 0.056, 0.022);
    vec3 graniteWarm = vec3(0.145, 0.132, 0.118);
    vec3 graniteRidge = vec3(0.245, 0.228, 0.208);
    vec3 creekBed = vec3(0.014, 0.042, 0.068);

    vec3 biome = mix(chaparralOlive, pineDuff, smoothstep(0.18, 0.56, elev));
    biome = mix(biome, riparianMoss, smoothstep(0.24, 0.72, creek));
    // Exposed striated Sierra granite cliffs on steep slopes & high elevation ridges
    float rockMask = clamp(smoothstep(0.30, 0.64, slope) + smoothstep(0.64, 0.90, elev) * 0.78, 0.0, 1.0);
    float strata = 0.80 + 0.20 * sin(vWorldPos.y * 2.8 + curv * 6.5);
    vec3 rockCol = mix(graniteWarm, graniteRidge, smoothstep(0.42, 0.88, elev)) * strata;
    biome = mix(biome, rockCol, rockMask);
    // Subtle warm sunlit lichen highlights on ridge crests
    biome += vec3(0.022, 0.018, 0.010) * smoothstep(0.60, 0.92, curv) * (1.0 - creek);
    // Creek channel water bed
    float creekChannel = smoothstep(0.74, 0.94, creek);
    biome = mix(biome, creekBed, creekChannel * 0.82);

    // 2. Rothermel Elliptical Fire Coordinates (aligned to uWindDir & uLbRatio)
    vec2 rel = vWorldPos.xz - uIgnitionXZ;
    vec2 perp = vec2(-uWindDir.y, uWindDir.x);
    float along = dot(rel, uWindDir);
    float across = dot(rel, perp);

    float aActive = max(0.35, 0.5 * (uFireHead + uFireBack));
    float bActive = max(0.30, aActive / max(uLbRatio, 1.0));
    float cShift = 0.5 * (uFireHead - uFireBack);

    float edgeJitter = (fbm2(vWorldPos.xz * 0.16 + vec2(uTime * 0.04, -uTime * 0.03)) - 0.5) * 0.13;
    float qx = (along - cShift) / aActive;
    float qy = across / bActive;
    float ellipDist = sqrt(qx * qx + qy * qy) + edgeJitter;

    // Uncontained reference perimeter (for subtle forecast ghost line)
    float aUncont = max(0.35, 0.5 * (uFireHeadUncont + uFireBack));
    float bUncont = max(0.30, aUncont / max(uLbRatio, 1.0));
    float cShiftU = 0.5 * (uFireHeadUncont - uFireBack);
    float uEllipDist = length(vec2((along - cShiftU) / aUncont, across / bUncont));

    // 3. Phos-Chek Crimson-Magenta Retardant Line Geometry (curved ridge barrier)
    vec2 relRet = vWorldPos.xz - uRetardantCenter;
    vec2 retNorm = vec2(-uRetardantTangent.y, uRetardantTangent.x);
    // Ensure retNorm points roughly downwind
    if (dot(retNorm, uWindDir) < 0.0) {
      retNorm = -retNorm;
    }
    float retTangProj = dot(relRet, uRetardantTangent);
    float retNormProj = dot(relRet, retNorm);
    // Slight convex tactical arc curving back along fire flanks
    float tangFrac = clamp(retTangProj / max(uRetardantHalfLen, 1.0), -1.4, 1.4);
    float arcBow = -0.14 * uRetardantHalfLen * tangFrac * tangFrac;
    float signedBarrierDist = retNormProj - arcBow;
    float withinSpan = 1.0 - smoothstep(uRetardantHalfLen * 0.82, uRetardantHalfLen * 1.06, abs(retTangProj));
    float retBand = uRetardantActive * withinSpan *
      (1.0 - smoothstep(uRetardantWidth * 0.45, uRetardantWidth * 1.18, abs(signedBarrierDist)));

    // Fire attenuation strictly behind/across the painted Phos-Chek ridge barrier
    float behindBarrier = uRetardantActive * withinSpan * smoothstep(-uRetardantWidth * 0.3, uRetardantWidth * 0.8, signedBarrierDist);
    float barrierHoldFactor = mix(1.0, 1.0 - (0.72 + 0.24 * uRetardantCoverageNorm), behindBarrier);

    // Burn scar & active firefront ring
    float activeFire = (1.0 - uExtinguished);
    float effectiveEllip = ellipDist + behindBarrier * (0.48 * uRetardantCoverageNorm + 0.22);
    float burnedMask = activeFire * (1.0 - smoothstep(0.92, 1.04, effectiveEllip));
    float frontRing = activeFire * barrierHoldFactor *
      smoothstep(0.76, 0.96, effectiveEllip) * (1.0 - smoothstep(0.97, 1.12, effectiveEllip));
    float smolderRing = activeFire * smoothstep(0.45, 0.94, effectiveEllip) * (1.0 - smoothstep(0.94, 1.03, effectiveEllip));

    // Apply deep linear-space volcanic blackened char scar & glowing ember fissures
    float coalNoise = fbm2(vWorldPos.xz * 0.52 - uWindDir * uTime * 0.14);
    vec3 charAsh = mix(vec3(0.006, 0.005, 0.005), vec3(0.022, 0.014, 0.011), coalNoise);
    biome = mix(biome, charAsh, burnedMask * 0.98);

    // Apply vivid saturated linear-space USFS Phos-Chek LC95A iron-oxide crimson-magenta retardant stain
    vec3 phosChekDeep = vec3(0.28, 0.008, 0.075);
    vec3 phosChekBright = vec3(0.68, 0.024, 0.185);
    float slurryVar = 0.55 + 0.45 * coalNoise;
    vec3 phosChekCol = mix(phosChekDeep, phosChekBright, slurryVar * (0.55 + 0.45 * uRetardantCoverageNorm));
    biome = mix(biome, phosChekCol, retBand * 0.92);

    // 4. Lighting (Crisp directional sunset modeling + hemisphere bounce + creek glint + localized firelight)
    float NdotL = max(dot(N, L), 0.0);
    float hemi = 0.5 + 0.5 * N.y;
    vec3 ambient = mix(uAmbientGround * 0.55, uAmbientSky * 0.72, hemi) * (0.56 + 0.34 * (1.0 - uNightFactor));
    vec3 sunContrib = uSunColor * NdotL * (1.42 - 1.05 * uNightFactor);

    // Creek Fresnel water glint
    vec3 H = normalize(V + L);
    float creekSpec = pow(max(dot(N, H), 0.0), 72.0) * creekChannel * (1.0 - uNightFactor * 0.65);

    vec3 lit = biome * (ambient + sunContrib) + uSunColor * creekSpec * 1.1;

    // Single-pass HDR incandescent firefront emission + localized perimeter firelight bounce (black interior preserved!)
    float flicker = 0.82 + 0.18 * sin(uTime * 6.4 + vWorldPos.x * 0.7 + vWorldPos.z * 0.6);
    float emberPulse = smoothstep(0.54, 0.88, coalNoise) * smolderRing;
    vec3 fireCore = mix(vec3(1.85, 0.28, 0.02), vec3(3.15, 1.38, 0.18), clamp(uByramNorm * 0.65 + flicker * 0.35, 0.0, 1.0));
    lit += fireCore * frontRing * (1.15 + uByramNorm * 0.95) * flicker;
    lit += vec3(1.10, 0.18, 0.02) * emberPulse * 0.65 * barrierHoldFactor;

    // Localized firelight bounce strictly hugging the active fire perimeter (decays both inward & outward!)
    float perimDelta = effectiveEllip - 1.0;
    float nearFireBounce = activeFire * exp(-perimDelta * perimDelta * 26.0) * (0.45 + 0.55 * uByramNorm);
    lit += vec3(0.75, 0.18, 0.02) * nearFireBounce * 0.52 * barrierHoldFactor;

    // Crisp topographic elevation iso-contours
    float contourWave = abs(fract(vWorldPos.y * 0.55) - 0.5);
    float contourLine = 1.0 - smoothstep(0.012, 0.042, contourWave);
    lit = mix(lit, lit + vec3(0.045, 0.040, 0.032), contourLine * uContourStrength * 0.42);

    // Subtle uncontained forecast P90 reference dashed contour on terrain
    float uncontRing = activeFire * uRetardantActive *
      (1.0 - smoothstep(0.0, 0.032, abs(uEllipDist - 1.0))) *
      step(0.45, fract((along + across) * 0.35));
    lit = mix(lit, vec3(1.0, 0.52, 0.14), uncontRing * 0.55);

    // 5. Tactical Overlay Modes (1: FLIR Thermal IR, 2: Byram kW/m Heat, 3: Spotting Cone)
    if (uOverlayMode == 1) {
      // Airborne FLIR Thermal IR
      float baseTemp = 0.06 + elev * 0.08 + (1.0 - creekChannel) * 0.04;
      float scarTemp = burnedMask * (0.36 + 0.18 * coalNoise);
      float frontTemp = frontRing * (0.80 + 0.20 * flicker);
      float cooledRetardant = retBand * 0.26;
      float thermal = clamp(baseTemp + scarTemp + frontTemp - cooledRetardant, 0.02, 1.0);
      vec3 irCol = flirIronbow(thermal);
      // Crisp FLIR isotherm contour lines
      irCol += vec3(0.24, 0.22, 0.30) * contourLine * 0.42;
      // Mark Phos-Chek cold thermal line clearly in deep cyan-blue
      irCol = mix(irCol, vec3(0.06, 0.72, 0.96), retBand * 0.68);
      lit = irCol;
    } else if (uOverlayMode == 2) {
      // Byram kW/m Fireline Heat Flux contours
      float heatField = activeFire * exp(-pow(max(effectiveEllip - 0.88, 0.0) * 2.2, 2.0)) * (0.35 + 0.65 * uByramNorm) * barrierHoldFactor;
      float bands = 1.0 - smoothstep(0.02, 0.08, abs(fract(heatField * 6.0) - 0.5));
      vec3 heatCol = mix(vec3(0.14, 0.45, 0.92), vec3(0.98, 0.22, 0.08), clamp(heatField * 1.4, 0.0, 1.0));
      lit = mix(lit * 0.76, heatCol * (0.95 + bands * 0.55), clamp(heatField * 1.35 + frontRing * 0.6, 0.0, 0.88));
      lit = mix(lit, vec3(0.92, 0.18, 0.48), retBand * 0.88);
    } else if (uOverlayMode == 3) {
      // Downwind Ember Spotting Cone receptor projection
      float spotCenter = uFireHead + max(2.2, uSpottingRadius * 0.58);
      float spotRx = max(1.8, uSpottingRadius * 0.46);
      float spotRy = max(1.4, spotRx * 0.54);
      float spotD = length(vec2((along - spotCenter) / spotRx, across / spotRy));
      float spotFill = activeFire * (1.0 - smoothstep(0.75, 1.04, spotD));
      float spotEdge = activeFire * (1.0 - smoothstep(0.0, 0.055, abs(spotD - 1.0)));
      float scanPulse = 0.65 + 0.35 * sin(along * 0.85 - uTime * 3.8);
      lit = mix(lit, vec3(1.0, 0.64, 0.12), spotFill * 0.38 * scanPulse + spotEdge * 0.78);
    }

    // 6. Analytic Distance Haze locked 1:1 to AtmosphericSkyGLSL uHorizonColor (ZERO horizon seam, crisp near/mid terrain!)
    float farDist = max(0.0, vDistToCam - 62.0);
    float fogFactor = 1.0 - exp(-pow(farDist * (uFogDensity * 2.2), 1.45));
    vec3 fogTarget = uOverlayMode == 1 ? vec3(0.03, 0.05, 0.13) : uHorizonColor;
    // Soft radial outer terrain skirt dissolves invisibly into sunset haze
    float edgeFade = smoothstep(0.43, 0.50, max(abs(vTerrainUv.x - 0.5), abs(vTerrainUv.y - 0.5)));
    float totalHaze = clamp(max(fogFactor * 0.88, edgeFade * 0.96), 0.0, 0.98);
    lit = mix(lit, fogTarget, totalHaze);

    gl_FragColor = vec4(lit, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createTerrainSplatFogMaterial(
  splatMap: THREE.DataTexture,
  normalMap: THREE.DataTexture,
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: TERRAIN_SPLAT_FOG_VERTEX_SHADER,
    fragmentShader: TERRAIN_SPLAT_FOG_FRAGMENT_SHADER,
    uniforms: {
      uSplatMap: { value: splatMap },
      uNormalMap: { value: normalMap },
      uTerrainWorldSize: { value: TERRAIN_WORLD_SIZE },
      uTime: { value: 0 },
      uSunDirection: { value: new THREE.Vector3(-0.78, 0.25, -0.56).normalize() },
      uSunColor: { value: new THREE.Color('#ffad60') },
      uAmbientSky: { value: new THREE.Color('#c28c7a') },
      uAmbientGround: { value: new THREE.Color('#3b2d26') },
      uHorizonColor: { value: new THREE.Color('#e2864b') },
      uFogDensity: { value: 0.0046 },
      uNightFactor: { value: 0.0 },
      uIgnitionXZ: { value: new THREE.Vector2(-16, 16) },
      uWindDir: { value: new THREE.Vector2(0.707, -0.707) },
      uFireHead: { value: 18.0 },
      uFireHeadUncont: { value: 26.0 },
      uFireBack: { value: 4.5 },
      uLbRatio: { value: 2.11 },
      uByramNorm: { value: 0.72 },
      uExtinguished: { value: 0.0 },
      uRetardantActive: { value: 1.0 },
      uRetardantDist: { value: 18.0 },
      uRetardantCenter: { value: new THREE.Vector2(-3.3, 3.3) },
      uRetardantTangent: { value: new THREE.Vector2(0.707, 0.707) },
      uRetardantHalfLen: { value: 16.0 },
      uRetardantWidth: { value: 2.6 },
      uRetardantCoverageNorm: { value: 0.625 },
      uSpottingRadius: { value: 9.0 },
      uOverlayMode: { value: 0 },
      uContourStrength: { value: 0.55 },
    },
  });
  mat.userData.tvtCustomShader = 'TerrainSplatFogGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 2. WildfireFrontGLSL
// Advancing Rothermel elliptical 3D flame curtain with 2-octave curl-noise,
// HDR blackbody flame gradient, glowing ember base, and Phos-Chek suppression
// mask that physically extinguishes flames crossing the painted ridge line.
// ---------------------------------------------------------------------------

export const WILDFIRE_FRONT_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uFlameHeight;
  uniform vec2 uWindDir;
  uniform float uWindLean;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vFlameProgress;

  void main() {
    vUv = uv;
    vFlameProgress = uv.y;

    // Dynamic wind-driven flame lean + harmonic tongue sway (zero CPU vertex loop in rAF)
    vec3 pos = position;
    float sway = sin(uTime * 5.2 + uv.x * 37.7) * 0.24 + cos(uTime * 8.4 - uv.x * 62.8) * 0.12;
    float leanFactor = uv.y * uv.y;
    pos.x += (uWindDir.x * uWindLean + sway * 0.65) * leanFactor * uFlameHeight;
    pos.z += (uWindDir.y * uWindLean + sway * 0.65) * leanFactor * uFlameHeight;
    pos.y += sway * 0.14 * uv.y * uFlameHeight;

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const WILDFIRE_FRONT_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uByramNorm;
  uniform float uExtinguished;
  uniform float uRetardantActive;
  uniform vec2 uRetardantCenter;
  uniform vec2 uRetardantTangent;
  uniform vec2 uWindDir;
  uniform float uRetardantHalfLen;
  uniform float uRetardantWidth;
  uniform float uRetardantCoverageNorm;
  uniform int uOverlayMode;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vFlameProgress;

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

  // 2-octave upward-curling flame turbulence (strict SwiftShader 2-3 octave cap)
  float curlFlame2(vec2 p, float t) {
    vec2 q = p + vec2(sin(p.y * 2.2 - t * 3.1) * 0.25, -t * 1.85);
    float n1 = vnoise(q * 3.2);
    vec2 q2 = q * 2.1 + vec2(n1 * 0.65, -t * 1.4);
    float n2 = vnoise(q2 * 3.2);
    return n1 * 0.62 + n2 * 0.38;
  }

  void main() {
    if (uExtinguished > 0.5) {
      discard;
    }

    // Evaluate Phos-Chek suppression mask directly in world XZ
    vec2 relRet = vWorldPos.xz - uRetardantCenter;
    vec2 retNorm = vec2(-uRetardantTangent.y, uRetardantTangent.x);
    if (dot(retNorm, uWindDir) < 0.0) {
      retNorm = -retNorm;
    }
    float retTang = dot(relRet, uRetardantTangent);
    float retN = dot(relRet, retNorm);
    float tangFrac = clamp(retTang / max(uRetardantHalfLen, 1.0), -1.4, 1.4);
    float arcBow = -0.14 * uRetardantHalfLen * tangFrac * tangFrac;
    float signedDist = retN - arcBow;
    float inSpan = 1.0 - smoothstep(uRetardantHalfLen * 0.85, uRetardantHalfLen * 1.08, abs(retTang));
    float suppressed = uRetardantActive * inSpan *
      smoothstep(-uRetardantWidth * 0.55, uRetardantWidth * 0.55, signedDist) *
      (0.75 + 0.25 * uRetardantCoverageNorm);

    // 2-octave buoyant flame curtain shape
    float turb = curlFlame2(vec2(vUv.x * 16.0, vFlameProgress * 1.8), uTime * (1.2 + uByramNorm * 0.9));
    float flameReach = (0.58 + 0.52 * turb) * (1.0 - suppressed * 0.78);
    float shapeMask = smoothstep(flameReach, flameReach - 0.34, vFlameProgress);
    float baseFade = smoothstep(0.0, 0.09, vFlameProgress);
    float alpha = shapeMask * baseFade;

    if (alpha < 0.03) {
      discard;
    }

    // Blackbody HDR fire ramp: incandescent amber-gold base -> blazing fiery orange -> crimson -> curling smoke crown
    float heat = clamp((1.0 - vFlameProgress / max(flameReach, 0.15)) * (0.72 + 0.45 * turb), 0.0, 1.0);
    vec3 colSmoke = vec3(0.15, 0.10, 0.09);
    vec3 colCrimson = vec3(1.38, 0.18, 0.02);
    vec3 colAmber = vec3(2.45, 0.78, 0.08);
    vec3 colWhiteHot = vec3(3.10, 2.25, 0.82);

    vec3 flameCol = mix(colSmoke, colCrimson, smoothstep(0.04, 0.34, heat));
    flameCol = mix(flameCol, colAmber, smoothstep(0.32, 0.68, heat));
    flameCol = mix(flameCol, colWhiteHot, smoothstep(0.70, 0.98, heat));

    // Where Phos-Chek suppresses flames, transition to steamy pink-grey vapor
    vec3 steamCol = vec3(0.68, 0.46, 0.54);
    flameCol = mix(flameCol, steamCol, suppressed * 0.85);

    // Airborne FLIR Thermal IR renders flame wall incandescent white-gold
    if (uOverlayMode == 1) {
      flameCol = mix(vec3(0.92, 0.24, 0.42), vec3(2.8, 2.7, 2.2), heat);
      flameCol = mix(flameCol, vec3(0.18, 0.52, 0.82), suppressed * 0.85);
    }

    gl_FragColor = vec4(flameCol, clamp(alpha * (0.86 - suppressed * 0.45), 0.0, 0.96));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createWildfireFrontMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: WILDFIRE_FRONT_VERTEX_SHADER,
    fragmentShader: WILDFIRE_FRONT_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uFlameHeight: { value: 4.5 },
      uWindDir: { value: new THREE.Vector2(0.707, -0.707) },
      uWindLean: { value: 0.35 },
      uByramNorm: { value: 0.72 },
      uExtinguished: { value: 0.0 },
      uRetardantActive: { value: 1.0 },
      uRetardantCenter: { value: new THREE.Vector2(-3.3, 3.3) },
      uRetardantTangent: { value: new THREE.Vector2(0.707, 0.707) },
      uRetardantHalfLen: { value: 16.0 },
      uRetardantWidth: { value: 2.6 },
      uRetardantCoverageNorm: { value: 0.625 },
      uOverlayMode: { value: 0 },
    },
  });
  mat.userData.tvtCustomShader = 'WildfireFrontGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. PhosChekCurtainGLSL
// Continuous billowing USFS Phos-Chek LC95A crimson-magenta aerosol slurry
// drop cascading from DC-10 VLAT belly tank onto the canyon ridge (zero banding).
// ---------------------------------------------------------------------------

export const PHOS_CHEK_CURTAIN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PHOS_CHEK_CURTAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCoreColor;
  uniform vec3 uEdgeColor;
  uniform float uOpacity;
  uniform int uOverlayMode;

  varying vec2 vUv;
  varying vec3 vWorldPos;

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

  // 2-octave continuous falling aerosol mist (SwiftShader 60 FPS safe, zero periodic bands)
  float mist2(vec2 p, float t) {
    float n1 = vnoise(p * vec2(2.6, 3.2) + vec2(t * 0.45, -t * 2.1));
    float n2 = vnoise(p * vec2(5.8, 6.4) + vec2(-t * 0.3, -t * 3.4) + n1 * 0.7);
    return n1 * 0.62 + n2 * 0.38;
  }

  void main() {
    // vUv.x: 0 = VLAT belly release nozzle, 1 = trailing mist tail
    // vUv.y: 1 = top at aircraft belly, 0 = ground ridge impact (PlaneGeometry UV)
    float dropFrac = 1.0 - vUv.y;
    float mist = mist2(vec2(vUv.x * 1.8, dropFrac * 1.6), uTime);

    // Continuous cohesive sheet envelope: crisp release stream -> billowing aerosol drape -> soft trailing tail
    float leadFade = smoothstep(0.0, 0.07, vUv.x);
    float trailFade = 1.0 - smoothstep(0.62, 1.0, vUv.x);
    float topFade = smoothstep(0.0, 0.12, dropFrac);
    float bottomFade = 1.0 - smoothstep(0.88, 1.0, dropFrac) * 0.45;

    // Cohesive body density modulated gently by aerosol billows (no hard vertical gaps!)
    float body = (0.64 + 0.36 * mist) * leadFade * trailFade * topFade * bottomFade;
    float alpha = clamp(body * uOpacity, 0.0, 0.90);
    if (alpha < 0.02) {
      discard;
    }

    // Rich crimson-magenta slurry core with sunlit coral-rose spray rim
    float rim = smoothstep(0.42, 0.85, mist) * (0.4 + 0.6 * dropFrac);
    vec3 col = mix(uCoreColor, uEdgeColor, rim);

    // Airborne FLIR Thermal IR renders cold liquid slurry crisp cyan-blue
    if (uOverlayMode == 1) {
      col = mix(vec3(0.06, 0.48, 0.88), vec3(0.28, 0.84, 1.0), rim);
    }

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPhosChekCurtainMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: PHOS_CHEK_CURTAIN_VERTEX_SHADER,
    fragmentShader: PHOS_CHEK_CURTAIN_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color('#c81450') },
      uEdgeColor: { value: new THREE.Color('#ff5e8e') },
      uOpacity: { value: 0.84 },
      uOverlayMode: { value: 0 },
    },
  });
  mat.userData.tvtCustomShader = 'PhosChekCurtainGLSL';
  return mat;
}
