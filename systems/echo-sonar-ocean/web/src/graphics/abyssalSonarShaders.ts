import * as THREE from 'three';

// ---------------------------------------------------------------------------
// 1. BathymetrySonarGLSL
// Deep-ocean Beer-Lambert depth extinction + pre-baked 512x512 DataTexture
// basalt/slope/fracture/sulfide splatting + live swept 128-beam MBES swath
// hypsometry & Kongsberg-grade acoustic backscatter + terrain-conforming
// acoustic target lock + tight volcanic hydrothermal fissure glow.
// Zero multi-octave fragment noise!
// ---------------------------------------------------------------------------

export const BATHYMETRY_SONAR_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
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

export const BATHYMETRY_SONAR_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uBathymetryMap; // R: elevNorm, G: slope, B: basaltFracture, A: sulfideWeight
  uniform float uTime;
  uniform float uSceneHalfSpan;
  uniform vec3 uKeyLightDir;
  uniform vec3 uKeyLightColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uAuvPos;
  uniform float uSwathHalfWidth;
  uniform float uSwathMinZ;
  uniform float uSwathMaxZ;
  uniform float uFrequencyNorm; // 0 = 12kHz, 1 = 400kHz
  uniform float uShowSwathPaint;
  uniform float uShowContours;
  uniform float uBackscatterMode;
  uniform float uShowShadowMask;
  uniform vec3 uVentPos0;
  uniform vec3 uVentPos1;
  uniform vec3 uVentPos2;
  uniform vec3 uTargetPos;
  uniform float uTargetActive;
  uniform float uTargetHit; // 1.0 = SOFAR HIT, 0.0 = SHADOW ZONE

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vDistToCam;

  // Deep saturated marine hypsometric palette (calibrated for ACES Filmic — dark Mariana volcanic basalt)
  vec3 bathymetryRamp(float h) {
    float t = clamp(h, 0.0, 1.0);
    vec3 c0 = vec3(0.018, 0.068, 0.175); // Mariana hadal indigo
    vec3 c1 = vec3(0.022, 0.185, 0.345); // Trench wall deep cobalt
    vec3 c2 = vec3(0.035, 0.305, 0.395); // Mid-slope pelagic slate-teal
    vec3 c3 = vec3(0.165, 0.245, 0.285); // Volcanic seamount basalt-slate
    vec3 c4 = vec3(0.320, 0.195, 0.135); // Hydrothermal summit sulfide-copper
    if (t < 0.30) return mix(c0, c1, t / 0.30);
    if (t < 0.60) return mix(c1, c2, (t - 0.30) / 0.30);
    if (t < 0.84) return mix(c2, c3, (t - 0.60) / 0.24);
    return mix(c3, c4, (t - 0.84) / 0.16);
  }

  void main() {
    vec4 data = texture2D(uBathymetryMap, vUv);
    float elevNorm = data.r;
    float slope = data.g;
    float fracture = data.b;
    float sulfide = data.a;

    // Subtle crisp micro-normal from baked DataTexture (kept <= 0.24 to prevent noise aliasing)
    float texel = 1.0 / 512.0;
    float hR = texture2D(uBathymetryMap, vUv + vec2(texel, 0.0)).r;
    float hU = texture2D(uBathymetryMap, vUv + vec2(0.0, texel)).r;
    float fR = texture2D(uBathymetryMap, vUv + vec2(texel * 2.0, 0.0)).b;
    float fU = texture2D(uBathymetryMap, vUv + vec2(0.0, texel * 2.0)).b;

    vec3 N = normalize(
      vWorldNormal +
      vec3((elevNorm - hR) * 0.55 + (fracture - fR) * 0.20, 0.0, (elevNorm - hU) * 0.55 + (fracture - fU) * 0.20)
    );
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uKeyLightDir);

    // Rich dark fractured oceanic basalt, pelagic abyssal silt, and mineral sulfide crust
    vec3 abyssalSilt = vec3(0.032, 0.072, 0.125);
    vec3 basaltRock = vec3(0.068, 0.105, 0.148) * (0.72 + fracture * 0.54);
    vec3 sulfideCrust = vec3(0.22, 0.14, 0.085) * (0.76 + fracture * 0.42);

    vec3 baseAlbedo = mix(abyssalSilt, basaltRock, smoothstep(0.12, 0.56, slope + fracture * 0.40));
    baseAlbedo = mix(baseAlbedo, sulfideCrust, clamp(sulfide * 0.82, 0.0, 0.78));

    // Deep-ocean Beer-Lambert spectral attenuation
    float depthFromCrest = clamp(1.0 - elevNorm, 0.0, 1.0);
    vec3 beerLambert = exp(-depthFromCrest * vec3(2.1, 0.78, 0.34));

    // Downwelling pelagic key light + grazing rim + wet basalt micro-specular
    float NdotL = max(dot(N, L), 0.0);
    vec3 H = normalize(V + L);
    float spec = pow(max(dot(N, H), 0.0), 38.0) * (0.14 + 0.22 * slope);
    float fresnelRim = pow(1.0 - max(dot(N, V), 0.001), 3.4);

    // Lightweight 2-wave pelagic caustic shimmer on upper seamount slopes
    float caust1 = sin(vWorldPos.x * 1.15 + vWorldPos.z * 0.72 + uTime * 1.1);
    float caust2 = cos(vWorldPos.x * 0.84 - vWorldPos.z * 1.28 - uTime * 0.85);
    float causticShimmer = pow(max(0.0, 0.5 + 0.5 * caust1 * caust2), 3.2) * smoothstep(0.50, 0.96, elevNorm) * 0.16;

    float ambientScale = mix(1.0, 0.34, uBackscatterMode);
    vec3 litColor =
      baseAlbedo * (vec3(0.14, 0.28, 0.42) * ambientScale + uKeyLightColor * NdotL * 1.25 * beerLambert * ambientScale) +
      vec3(0.14, 0.56, 0.78) * (spec * beerLambert + fresnelRim * 0.15 * ambientScale + causticShimmer * ambientScale);

    // Tight incandescent volcanic fissure veins localized around the 3 black-smoker bases (zero bleached dome!)
    float dV0 = length(vWorldPos.xz - uVentPos0.xz);
    float dV1 = length(vWorldPos.xz - uVentPos1.xz);
    float dV2 = length(vWorldPos.xz - uVentPos2.xz);
    float ventHeat =
      exp(-dV0 * dV0 * 1.35) * 1.15 +
      exp(-dV1 * dV1 * 1.75) * 0.92 +
      exp(-dV2 * dV2 * 1.95) * 0.78;
    float crackMask = smoothstep(0.46, 0.82, fracture);
    float ventPulse = 0.86 + 0.14 * sin(uTime * 3.1 + dV0 * 2.4);
    vec3 magmaCol = mix(vec3(0.95, 0.26, 0.04), vec3(1.0, 0.62, 0.14), clamp(ventHeat * 0.75, 0.0, 1.0));
    litColor += magmaCol * ventHeat * (0.28 + 1.15 * crackMask) * ventPulse * (1.0 + uBackscatterMode * 0.4);

    // Live 128-beam Multibeam Echosounder (MBES) swath painting & Kongsberg backscatter
    float acrossDist = abs(vWorldPos.x - uAuvPos.x);
    float inAcrossSwath = 1.0 - smoothstep(max(0.4, uSwathHalfWidth - 0.55), uSwathHalfWidth + 0.25, acrossDist);
    float inAlongSwept =
      smoothstep(uSwathMinZ - 0.35, uSwathMinZ + 0.35, vWorldPos.z) *
      (1.0 - smoothstep(uSwathMaxZ - 0.35, uSwathMaxZ + 0.35, vWorldPos.z));
    float swathMask = inAcrossSwath * inAlongSwept;

    // Active crisp ping scanline directly under AUV phased array
    float pingDeltaZ = abs(vWorldPos.z - uAuvPos.z);
    float activePingLine = exp(-pingDeltaZ * pingDeltaZ * 22.0) * inAcrossSwath;
    float beamRinging = 0.78 + 0.22 * cos((vWorldPos.x - uAuvPos.x) * (14.0 + uFrequencyNorm * 14.0));

    // Grazing-angle acoustic backscatter reflectivity (hard basalt ridges = bright amber-gold, soft silt = deep cyan)
    float grazing = clamp(1.0 - acrossDist / max(uSwathHalfWidth, 0.5), 0.0, 1.0);
    float backscatter = clamp(0.28 + 0.44 * grazing + 0.46 * slope + 0.28 * fracture, 0.0, 1.15);

    vec3 hypsometricCol = bathymetryRamp(elevNorm) * (0.65 + 0.44 * (0.35 + 0.65 * NdotL));
    float hardRockReflect = clamp(pow(slope, 1.35) * 1.15 + fracture * 0.42 + sulfide * 0.30, 0.0, 1.0);
    vec3 backscatterCol = mix(
      vec3(0.025, 0.11, 0.22),
      mix(vec3(0.04, 0.44, 0.56), vec3(0.76, 0.42, 0.14), hardRockReflect),
      clamp(backscatter * 0.72, 0.0, 1.0)
    );

    if (uShowSwathPaint > 0.5) {
      vec3 swathPaint = mix(hypsometricCol * (0.62 + 0.46 * backscatter), backscatterCol, uBackscatterMode);
      float blendAmt = mix(0.56, 0.86, uBackscatterMode) * swathMask;
      litColor = mix(litColor, swathPaint, blendAmt);
      vec3 pingColor = mix(vec3(0.28, 0.92, 1.0), vec3(1.0, 0.78, 0.32), uFrequencyNorm * 0.45);
      litColor += pingColor * activePingLine * beamRinging * (0.85 + 0.45 * uBackscatterMode);
    } else if (uBackscatterMode > 0.5) {
      litColor = mix(litColor, backscatterCol * 0.78, 0.76);
    }

    // Continuous world-Y fwidth()-normalized NOAA hydrographic iso-depth contours (zero 8-bit texture stairstepping!)
    if (uShowContours > 0.5) {
      float smoothElev = clamp((vWorldPos.y + 3.4) / 7.2, 0.0, 1.0);
      float minorV = smoothElev * 18.0;
      float minorFw = max(fwidth(minorV), 0.008);
      float minorDist = abs(fract(minorV + 0.5) - 0.5) / minorFw;
      float minorLine = (1.0 - smoothstep(0.55, 1.35, minorDist));

      float majorV = smoothElev * 4.5;
      float majorFw = max(fwidth(majorV), 0.006);
      float majorDist = abs(fract(majorV + 0.5) - 0.5) / majorFw;
      float majorLine = (1.0 - smoothstep(0.65, 1.45, majorDist));

      float flatGuard = smoothstep(0.015, 0.08, fwidth(smoothElev) * 18.0 + slope);
      minorLine *= flatGuard;
      majorLine *= flatGuard;

      vec3 contourTint = mix(vec3(0.14, 0.76, 0.94), vec3(0.92, 0.64, 0.24), majorLine);
      float contourVis = mix(0.24 + 0.44 * swathMask, 0.52 + 0.36 * swathMask, uBackscatterMode);
      litColor = mix(litColor, contourTint, clamp((minorLine * 0.34 + majorLine * 0.62) * contourVis, 0.0, 0.72));
    }

    // Refined Acoustic Shadow Zone & Thorp attenuation wash (clean hydrographic crimson-indigo tint, zero garish stripes)
    if (uShowShadowMask > 0.5) {
      float outerShadow = smoothstep(0.62, 1.02, acrossDist / max(uSwathHalfWidth, 1.0));
      float trenchShadow = smoothstep(0.38, 0.08, elevNorm) * smoothstep(0.12, 0.52, slope);
      float attenMask = (0.40 + 0.60 * uFrequencyNorm) * clamp(outerShadow * 0.62 + trenchShadow * 0.78, 0.0, 1.0);
      float fineTick = 1.0 - smoothstep(0.04, 0.14, abs(fract(acrossDist * 1.15 - uTime * 0.35) - 0.5));
      vec3 shadowTint = vec3(0.72, 0.14, 0.28);
      litColor = mix(litColor, shadowTint * (0.55 + 0.45 * fineTick), attenMask * 0.46);
    }

    // Terrain-conforming acoustic target beacon sonar lock ring (100% flush with seafloor!)
    if (uTargetActive > 0.5) {
      float dT = length(vWorldPos.xz - uTargetPos.xz);
      float ring1 = exp(-pow(dT - 0.72, 2.0) * 42.0);
      float pulseR = 0.35 + fract(uTime * 0.58) * 2.15;
      float pulseRing = exp(-pow(dT - pulseR, 2.0) * 24.0) * (1.0 - fract(uTime * 0.58));
      vec3 beaconCol = mix(vec3(0.98, 0.30, 0.38), vec3(0.12, 0.94, 0.78), uTargetHit);
      litColor += beaconCol * (ring1 * 1.15 + pulseRing * 0.85);
    }

    // Horizon-matched deep pelagic haze
    float fogFactor = 1.0 - exp(-pow(vDistToCam * uFogDensity, 1.45));
    litColor = mix(litColor, uFogColor, clamp(fogFactor, 0.0, 0.90));

    gl_FragColor = vec4(litColor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface BathymetrySonarOptions {
  readonly bathymetryMap: THREE.DataTexture;
  readonly sceneHalfSpan?: number;
  readonly fogColorHex?: string;
  readonly fogDensity?: number;
}

export function createBathymetrySonarMaterial(
  options: BathymetrySonarOptions,
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: BATHYMETRY_SONAR_VERTEX_SHADER,
    fragmentShader: BATHYMETRY_SONAR_FRAGMENT_SHADER,
    uniforms: {
      uBathymetryMap: { value: options.bathymetryMap },
      uTime: { value: 0 },
      uSceneHalfSpan: { value: options.sceneHalfSpan ?? 13.0 },
      uKeyLightDir: { value: new THREE.Vector3(0.45, 0.82, 0.35).normalize() },
      uKeyLightColor: { value: new THREE.Color('#8be3ff') },
      uFogColor: { value: new THREE.Color(options.fogColorHex ?? '#04101d') },
      uFogDensity: { value: options.fogDensity ?? 0.0155 },
      uAuvPos: { value: new THREE.Vector3(0, 2.8, 0) },
      uSwathHalfWidth: { value: 4.5 },
      uSwathMinZ: { value: -10.5 },
      uSwathMaxZ: { value: 0.0 },
      uFrequencyNorm: { value: 0.28 },
      uShowSwathPaint: { value: 1.0 },
      uShowContours: { value: 1.0 },
      uBackscatterMode: { value: 0.0 },
      uShowShadowMask: { value: 0.0 },
      uVentPos0: { value: new THREE.Vector3(4.4, 0, -0.75) },
      uVentPos1: { value: new THREE.Vector3(3.6, 0, 1.2) },
      uVentPos2: { value: new THREE.Vector3(2.7, 0, 5.2) },
      uTargetPos: { value: new THREE.Vector3(-2.5, 0, 1.8) },
      uTargetActive: { value: 1.0 },
      uTargetHit: { value: 1.0 },
    },
  });
  mat.userData.tvtCustomShader = 'BathymetrySonarGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 2. HydrothermalPlumeGLSL
// Billowy organic 380C black-smoker sulfide plumes with 2-octave upward
// turbulence, noise-eroded soft cloud silhouettes, and tight volcanic throat
// ember glow (zero hard cone edges!).
// ---------------------------------------------------------------------------

export const HYDROTHERMAL_PLUME_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhaseOffset;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float rise = clamp(uv.y, 0.0, 1.0);
    // Organic turbulent thermal billow expansion & abyssal current sway
    float billow1 = sin(rise * 12.0 - uTime * 2.9 + uPhaseOffset + position.x * 2.5);
    float billow2 = cos(rise * 8.5 - uTime * 2.1 - uPhaseOffset + position.z * 2.5);
    float radialExpand = 1.0 + (0.28 * billow1 + 0.18 * billow2) * smoothstep(0.05, 0.65, rise);
    float swayX = sin(uTime * 1.25 + rise * 4.2 + uPhaseOffset) * 0.34 * rise;
    float swayZ = cos(uTime * 0.98 + rise * 3.6 + uPhaseOffset * 1.4) * 0.26 * rise;

    pos.x = pos.x * radialExpand + swayX;
    pos.z = pos.z * radialExpand + swayZ;

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const HYDROTHERMAL_PLUME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhaseOffset;
  uniform float uIntensity;
  uniform float uBackscatterMode;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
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

  // Strictly 2 octaves for SwiftShader 60 FPS compliance
  float fbm2(vec2 p) {
    float v = 0.58 * vnoise(p);
    p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.25;
    v += 0.42 * vnoise(p);
    return v;
  }

  void main() {
    float h = clamp(vUv.y, 0.0, 1.0);
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    // Strong Fresnel silhouette dissolution prevents sharp geometric cylinder/cone outlines
    float softEdge = pow(clamp(abs(dot(N, V)), 0.0, 1.0), 1.65);

    vec2 advectUv = vec2(vUv.x * 4.2 + uPhaseOffset, h * 4.5 - uTime * 0.78);
    float billow = fbm2(advectUv);

    // Noise-eroded cloud wisps
    float cloudMask = smoothstep(0.18 + h * 0.16, 0.82, billow * (0.72 + 0.55 * softEdge));

    // Tight 380C incandescent orange-amber mineral throat -> rich iron-sulfide charcoal-slate black smoker
    float coreHeat = smoothstep(0.24, 0.0, h) * (0.55 + 0.45 * billow);
    vec3 emberCol = vec3(1.0, 0.44, 0.08) * 1.85;
    vec3 smokerDark = mix(vec3(0.04, 0.06, 0.09), vec3(0.14, 0.21, 0.29), billow);
    vec3 rimScatter = vec3(0.12, 0.54, 0.72) * (1.0 - softEdge) * 0.35;

    vec3 col = mix(smokerDark, emberCol, coreHeat) + rimScatter * (1.0 - coreHeat * 0.7);
    col += vec3(0.95, 0.34, 0.14) * billow * (1.0 - h) * uBackscatterMode * 0.55;

    float verticalFade = smoothstep(0.0, 0.06, h) * smoothstep(1.0, 0.18, h);
    float alpha = clamp(softEdge * verticalFade * cloudMask * 0.92 * uIntensity, 0.0, 0.82);
    if (alpha < 0.02) discard;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createHydrothermalPlumeMaterial(phaseOffset = 0): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: HYDROTHERMAL_PLUME_VERTEX_SHADER,
    fragmentShader: HYDROTHERMAL_PLUME_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uPhaseOffset: { value: phaseOffset },
      uIntensity: { value: 0.95 },
      uBackscatterMode: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'HydrothermalPlumeGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. PelagicSurfaceGLSL (Underside Ocean Surface + Snell's Window + Vessel Wake)
// Tagged as WaterFresnelGLSL for Wave 11 marine telemetry parity.
// ---------------------------------------------------------------------------

export const PELAGIC_SURFACE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float swell1 = sin(wp.x * 0.42 + wp.z * 0.28 + uTime * 1.15) * 0.14;
    float swell2 = cos(wp.x * 0.68 - wp.z * 0.55 - uTime * 0.92) * 0.09;
    wp.y += swell1 + swell2;
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PELAGIC_SURFACE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uVesselXZ;
  uniform float uBackscatterMode;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float swellHeight(vec2 xz, float t) {
    float h = sin(xz.x * 0.62 + xz.y * 0.45 + t * 1.35) * 0.26;
    h += sin(xz.x * -0.95 + xz.y * 0.78 - t * 1.65) * 0.16;
    h += cos(xz.x * 1.65 + xz.y * -1.42 + t * 2.1) * 0.09;
    return h;
  }

  void main() {
    float t = uTime;
    float eps = 0.22;
    float hC = swellHeight(vWorldPos.xz, t);
    float hX = swellHeight(vWorldPos.xz + vec2(eps, 0.0), t);
    float hZ = swellHeight(vWorldPos.xz + vec2(0.0, eps), t);
    vec3 N = normalize(vec3(-(hX - hC) * 0.42, -1.0, -(hZ - hC) * 0.42));
    vec3 V = normalize(cameraPosition - vWorldPos);

    vec2 centered = (vUv - vec2(0.5)) * 2.0;
    float radial = length(centered);
    float snellCore = 1.0 - smoothstep(0.12, 0.88, radial);
    float rippleShimmer = 0.5 + 0.5 * sin(hC * 8.5 + t * 2.0);

    float fresnel = pow(1.0 - abs(dot(N, V)), 3.0);
    float dShip = length(vWorldPos.xz - uVesselXZ);
    float shipWake = exp(-dShip * 0.28) * (0.5 + 0.5 * sin(dShip * 4.5 - t * 3.8));

    vec3 deepTir = vec3(0.02, 0.09, 0.18);
    vec3 snellWindowCol = vec3(0.16, 0.72, 0.90);
    vec3 zenithHighlight = vec3(0.56, 0.92, 0.98);

    vec3 col = mix(deepTir, snellWindowCol, snellCore * (0.70 + 0.30 * rippleShimmer));
    col += zenithHighlight * pow(snellCore, 2.4) * rippleShimmer * 0.48;
    col += vec3(0.28, 0.84, 0.98) * (fresnel * 0.32 + shipWake * 0.50);

    col *= mix(1.0, 0.40, uBackscatterMode);

    float edgeFade = (1.0 - smoothstep(0.74, 1.0, abs(centered.x))) * (1.0 - smoothstep(0.74, 1.0, abs(centered.y)));
    float alpha = clamp((0.24 + 0.42 * snellCore + 0.22 * fresnel + shipWake * 0.18) * edgeFade, 0.0, 0.72);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPelagicSurfaceMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: PELAGIC_SURFACE_VERTEX_SHADER,
    fragmentShader: PELAGIC_SURFACE_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uVesselXZ: { value: new THREE.Vector2(-3.8, -5.2) },
      uBackscatterMode: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'WaterFresnelGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 4. SonarSwathFanGLSL (Volumetric 128-beam MBES Acoustic Sheet w/ Ping Waves)
// ---------------------------------------------------------------------------

export const SONAR_SWATH_FAN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SONAR_SWATH_FAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uFrequencyNorm;
  uniform float uBackscatterMode;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    float rangeFrac = clamp(vUv.y, 0.0, 1.0);
    float acrossCentered = abs(vUv.x - 0.5) * 2.0;

    float pulsePhase = fract(rangeFrac * 3.5 - uTime * 1.9);
    float pingWave = smoothstep(0.0, 0.25, pulsePhase) * smoothstep(0.55, 0.25, pulsePhase);

    float beamLobes = 0.74 + 0.26 * cos((vUv.x - 0.5) * 62.8318);
    float edgeHighlight = smoothstep(0.86, 1.0, acrossCentered) * 0.65 + smoothstep(0.88, 1.0, rangeFrac) * 0.72;

    vec3 lowF = vec3(0.06, 0.62, 0.94);
    vec3 midF = vec3(0.08, 0.84, 0.90);
    vec3 hiF = vec3(0.38, 0.94, 0.84);
    vec3 fanCol = uFrequencyNorm < 0.5
      ? mix(lowF, midF, uFrequencyNorm * 2.0)
      : mix(midF, hiF, (uFrequencyNorm - 0.5) * 2.0);

    vec3 col = fanCol * (0.68 + pingWave * 1.05 + edgeHighlight * 0.85) * beamLobes;
    float rangeFade = (1.0 - rangeFrac * (0.30 + 0.20 * uFrequencyNorm));
    float alpha = clamp((0.12 + pingWave * 0.22 + edgeHighlight * 0.30) * rangeFade * uOpacity * (1.0 + uBackscatterMode * 0.28), 0.0, 0.72);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSonarSwathFanMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: SONAR_SWATH_FAN_VERTEX_SHADER,
    fragmentShader: SONAR_SWATH_FAN_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uFrequencyNorm: { value: 0.28 },
      uBackscatterMode: { value: 0.0 },
      uOpacity: { value: 0.82 },
    },
  });
  mat.userData.tvtCustomShader = 'VolumetricFieldGLSL:mbes-swath';
  return mat;
}
