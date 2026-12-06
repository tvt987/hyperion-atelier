import * as THREE from 'three';

// ---------------------------------------------------------------------------
// 1. TokamakMhdPlasmaGLSL (Squadron 11D Hero Frontier Shader)
// D-shaped (kappa=1.70, delta=0.33) magnetic-confinement volumetric burning
// D-T plasma torus with helical flux-surface filaments twisted at exact q95,
// live m/n=2/1 + 3/1 MHD kink-instability vertex displacement, ELM bursts,
// and cryogenic Neon MGI/SPI radiative quench wave (violet-gold -> emerald-cyan).
// ---------------------------------------------------------------------------

export const TOKAMAK_MHD_PLASMA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uKinkAmp;
  uniform float uElmAmp;
  uniform float uSafetyFactorQ;
  uniform float uQuenchWave;

  attribute float aPhi;
  attribute float aTheta;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vPhi;
  varying float vTheta;
  varying float vKinkField;
  varying float vElmBurst;

  void main() {
    vPhi = aPhi;
    vTheta = aTheta;

    float safeQ = max(1.2, uSafetyFactorQ);
    // Coupled m/n = 2/1 external kink + 3/2 tearing helical mode
    float m21 = sin(2.0 * aTheta - aPhi - uTime * 4.4);
    float m32 = cos(3.0 * aTheta - 2.0 * aPhi + uTime * 3.1);
    float kink = (0.68 * m21 + 0.32 * m32) * uKinkAmp;

    // Edge-Localized Mode (ELM) high-n ballooning ripple localized on outboard midplane
    float outboardMask = smoothstep(-0.15, 0.85, cos(aTheta));
    float elm = sin(10.0 * aTheta - 3.0 * aPhi - uTime * 8.2) * outboardMask * uElmAmp;

    vKinkField = kink;
    vElmBurst = max(0.0, elm);

    float breathe = 1.0 + 0.015 * sin(uTime * 3.1 + aPhi * 2.0) * (1.0 - 0.5 * uQuenchWave);
    vec3 displaced = position * breathe;

    vec2 radDir = vec2(cos(aPhi), sin(aPhi));
    float radialShift = kink * 0.42 + elm * 0.19;
    displaced.x += radialShift * radDir.x;
    displaced.z += radialShift * radDir.y;
    displaced.y += kink * 0.28 * cos(2.0 * aTheta - aPhi - uTime * 4.1);

    // Subtle helical pitch ripple modulated by q95
    float pitchRip = 0.012 * sin(aPhi * safeQ - aTheta * 2.0 - uTime * 2.6);
    displaced += normal * pitchRip;

    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const TOKAMAK_MHD_PLASMA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSafetyFactorQ;
  uniform float uKinkAmp;
  uniform float uElmAmp;
  uniform float uQuenchWave;
  uniform float uTempNorm;
  uniform float uCoreLayer;
  uniform float uOpacity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vPhi;
  varying float vTheta;
  varying float vKinkField;
  varying float vElmBurst;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(N, V));
    float safeQ = max(1.2, uSafetyFactorQ);
    #ifdef SW_FAST_TIER
      float invNdv = 1.0 - ndv;
      float fresnel = invNdv * invNdv;
      float coreDensity = ndv;
      // Halved helical filament octave on software rasterizer (single harmonic, no pow())
      float helicalPhase1 = vTheta * safeQ - vPhi + uTime * 2.1;
      float s1 = 0.5 + 0.5 * sin(helicalPhase1 * 4.0);
      float fluxBands = s1 * s1;
    #else
      float fresnel = pow(1.0 - ndv, 2.05);
      float coreDensity = pow(ndv, 1.15);
      // Exact q95 helical magnetic flux-surface striations
      float helicalPhase1 = vTheta * safeQ - vPhi + uTime * 2.1;
      float helicalPhase2 = vTheta * (safeQ * 1.5) - vPhi * 2.0 - uTime * 3.2;
      float filament1 = pow(0.5 + 0.5 * sin(helicalPhase1 * 4.0), 2.4);
      float filament2 = pow(0.5 + 0.5 * sin(helicalPhase2 * 3.0), 3.0);
      float fluxBands = filament1 * 0.65 + filament2 * 0.35;
    #endif

    // 18.2 keV Burning D-T Cherenkov-Violet -> Electric Magenta -> Warm Gold Filament palette
    vec3 colDeepPlum    = vec3(0.20, 0.08, 0.48);
    vec3 colOuterViolet = vec3(0.48, 0.22, 0.96);
    vec3 colBurnMagenta = vec3(0.95, 0.24, 0.62);
    vec3 colCoreGold    = vec3(1.00, 0.74, 0.36);
    vec3 colAlertOrange = vec3(1.00, 0.42, 0.12);

    // Radiative Neon MGI/SPI cryogenic quench palette (emerald-cyan shock front)
    vec3 colQuenchCyan    = vec3(0.06, 0.84, 0.90);
    vec3 colQuenchEmerald = vec3(0.14, 0.94, 0.64);

    float heatMix = clamp(uTempNorm * 0.48 + coreDensity * 0.28 * uCoreLayer + fluxBands * 0.42, 0.0, 1.0);
    vec3 plasmaCol = mix(colDeepPlum, colOuterViolet, smoothstep(0.05, 0.38, heatMix + fresnel * 0.28));
    plasmaCol = mix(plasmaCol, colBurnMagenta, smoothstep(0.32, 0.74, heatMix));
    plasmaCol = mix(plasmaCol, colCoreGold, smoothstep(0.68, 0.98, fluxBands * 0.72 + coreDensity * 0.35) * uCoreLayer);

    // MHD kink fault shifts edge hot-spots toward tungsten-orange/crimson flare
    float faultGlow = clamp(abs(vKinkField) * 1.35 + uKinkAmp * 0.42 + vElmBurst * 1.6, 0.0, 1.0);
    plasmaCol = mix(plasmaCol, colAlertOrange, faultGlow * 0.68);

    // Radiative Neon MGI/SPI sweeping quench wave along toroidal angle phi
    float waveFront = 0.5 + 0.5 * sin(vPhi * 2.0 - uTime * 3.4);
    float quenchMix = clamp(uQuenchWave * (0.72 + 0.28 * waveFront), 0.0, 1.0);
    vec3 neonRadCol = mix(colQuenchCyan, colQuenchEmerald, 0.35 + 0.65 * fluxBands);
    plasmaCol = mix(plasmaCol, neonRadCol, quenchMix);

    // Balanced sculptural HDR response (never blows out into flat white!)
    float isCore = step(0.65, uCoreLayer);
    float coreGain = 0.62 + fluxBands * 0.56 + fresnel * 0.48 + vElmBurst * 0.55;
    float haloGain = 0.44 + fluxBands * 0.46 + fresnel * 0.68 + vElmBurst * 0.45;
    vec3 finalCol = plasmaCol * mix(haloGain, coreGain, isCore);

    float coreAlpha = clamp((0.40 + fresnel * 0.32 + fluxBands * 0.26) * uOpacity, 0.24, 0.82);
    float haloAlpha = clamp((0.06 + fresnel * 0.30 + fluxBands * 0.16) * uOpacity, 0.04, 0.42);
    float alpha = mix(haloAlpha, coreAlpha, isCore);

    gl_FragColor = vec4(finalCol, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createTokamakMhdPlasmaMaterial(opts: {
  coreLayer?: number;
  opacity?: number;
  shaderTag?: string;
  lowCostTier?: boolean;
} = {}): THREE.ShaderMaterial {
  const isCore = (opts.coreLayer ?? 1.0) >= 0.65;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: isCore ? THREE.NormalBlending : THREE.AdditiveBlending,
    side: THREE.FrontSide,
    defines: opts.lowCostTier ? { SW_FAST_TIER: 1 } : undefined,
    vertexShader: TOKAMAK_MHD_PLASMA_VERT,
    fragmentShader: TOKAMAK_MHD_PLASMA_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uSafetyFactorQ: { value: 3.0 },
      uKinkAmp: { value: 0.14 },
      uElmAmp: { value: 0.12 },
      uQuenchWave: { value: 0.0 },
      uTempNorm: { value: 0.72 },
      uCoreLayer: { value: opts.coreLayer ?? 1.0 },
      uOpacity: { value: opts.opacity ?? (isCore ? 0.86 : 0.62) },
    },
  });
  mat.userData.tvtCustomShader = opts.shaderTag ?? 'TokamakMhdPlasmaGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 2. TungstenDivertorThermalGLSL
// Faceted ITER tungsten monoblock armor shader along lower X-point trough.
// Glows tungsten-orange -> molten crimson proportional to q_div (MW/m^2)
// and cools to cryogenic neon-cyan under radiative MGI/SPI detachment.
// ---------------------------------------------------------------------------

export const TUNGSTEN_DIVERTOR_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 localPos = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      localPos = instanceMatrix * localPos;
      vec3 transformedNormal = mat3(instanceMatrix) * normal;
    #else
      vec3 transformedNormal = normal;
    #endif
    vec4 wp = modelMatrix * localPos;
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * transformedNormal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const TUNGSTEN_DIVERTOR_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uDivertorHeat;
  uniform float uLimitHeat;
  uniform float uQuenchWave;
  uniform vec3 uKeyDir;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uKeyDir);

    // Machined tungsten monoblock tile grid
    vec2 tile = fract(vUv * vec2(8.0, 5.0));
    float seam = step(0.06, tile.x) * step(tile.x, 0.94) * step(0.08, tile.y) * step(tile.y, 0.92);

    float diff = max(dot(N, L), 0.0);
    vec3 H = normalize(V + L);
    float ndh = max(dot(N, H), 0.0);
    float invNdv = 1.0 - max(dot(N, V), 0.0);
    #ifdef SW_FAST_TIER
      float ndh4 = ndh * ndh;
      ndh4 = ndh4 * ndh4;
      float spec = (ndh4 * ndh4 * ndh4) * 0.52;
      float fresnel = invNdv * invNdv * invNdv;
      float dIn = max(0.0, 1.0 - abs(vUv.y - 0.34) * 6.5);
      float dOut = max(0.0, 1.0 - abs(vUv.y - 0.68) * 6.0);
      float strikeMask = clamp(dIn * dIn * 0.85 + dOut * dOut, 0.0, 1.0);
      float pulse = 0.94 + 0.06 * sin(uTime * 4.5 + vWorldPos.x * 1.4);
    #else
      float spec = pow(ndh, 48.0) * 0.55;
      float fresnel = pow(invNdv, 3.0);
      // Dual inner/outer X-point strike-point Gaussian heat bands
      float strikeInner = exp(-pow((vUv.y - 0.34) * 7.5, 2.0));
      float strikeOuter = exp(-pow((vUv.y - 0.68) * 7.0, 2.0));
      float strikeMask = clamp(strikeInner * 0.85 + strikeOuter * 1.0, 0.0, 1.0);
      float pulse = 0.92 + 0.08 * sin(uTime * 4.5 + atan(vWorldPos.z, vWorldPos.x) * 6.0);
    #endif

    // Base dark sintered tungsten alloy metallic response
    vec3 tungstenBase = vec3(0.22, 0.24, 0.29) * (0.45 + 0.65 * diff) * (0.72 + 0.28 * seam);
    tungstenBase += vec3(0.75, 0.78, 0.88) * spec + vec3(0.32, 0.24, 0.48) * fresnel * 0.45;

    float heatNorm = clamp(uDivertorHeat / max(uLimitHeat, 1.0), 0.0, 2.0);

    vec3 glowWarm   = vec3(1.00, 0.46, 0.10);
    vec3 glowHot    = vec3(1.00, 0.20, 0.12);
    vec3 glowShield = vec3(0.10, 0.86, 0.92);

    vec3 thermalCol = mix(glowWarm, glowHot, smoothstep(0.75, 1.45, heatNorm));
    thermalCol = mix(thermalCol, glowShield, uQuenchWave * 0.78);

    float thermalAmp = strikeMask * (0.35 + heatNorm * 1.15) * pulse * (0.75 + 0.25 * seam);
    vec3 col = tungstenBase + thermalCol * thermalAmp;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createTungstenDivertorMaterial(opts: { lowCostTier?: boolean } = {}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    defines: opts.lowCostTier ? { SW_FAST_TIER: 1 } : undefined,
    vertexShader: TUNGSTEN_DIVERTOR_VERT,
    fragmentShader: TUNGSTEN_DIVERTOR_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uDivertorHeat: { value: 2.2 },
      uLimitHeat: { value: 10.0 },
      uQuenchWave: { value: 0.0 },
      uKeyDir: { value: new THREE.Vector3(0.55, 0.78, 0.42).normalize() },
    },
  });
  mat.userData.tvtCustomShader = 'TungstenDivertorThermalGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. VolumetricFieldGLSL (NBI Beam Plume, MGI Cryo Jet & Magnetic Separatrix)
// ---------------------------------------------------------------------------

export const VOLUMETRIC_FIELD_VERT = /* glsl */ `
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

export const VOLUMETRIC_FIELD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform int uFieldMode;
  uniform vec3 uPrimaryColor;
  uniform vec3 uAccentColor;
  uniform float uOpacity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float invNdv = 1.0 - abs(dot(N, V));
    #ifdef SW_FAST_TIER
      float fresnel = invNdv * invNdv;
    #else
      float fresnel = pow(invNdv, 2.2);
    #endif

    vec3 col = uPrimaryColor;
    float alpha = uOpacity;

    if (uFieldMode == 0) {
      // NBI 1 MeV neutral beam / MGI cryogenic plume flow stream
      float stream = fract(vUv.y * 2.5 - uTime * 2.1);
      float pulse = smoothstep(0.0, 0.65, stream) * smoothstep(1.0, 0.78, stream);
      float edgeFade = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159);
      col = mix(uPrimaryColor, uAccentColor, pulse * 0.75 + fresnel * 0.35) * (0.95 + pulse * 1.4);
      alpha = clamp(edgeFade * (0.28 + pulse * 0.58 + fresnel * 0.25) * uOpacity, 0.0, 0.92);
    } else {
      // Magnetic flux-surface separatrix Fresnel energy cage
      float lattice = 0.5 + 0.5 * sin(vUv.x * 56.548 + vUv.y * 18.849 - uTime * 2.8);
      float scan = lattice * lattice * lattice;
      col = mix(uPrimaryColor, uAccentColor, fresnel * 0.65 + scan * 0.45) * (0.9 + scan * 1.15);
      alpha = clamp((fresnel * 0.72 + scan * 0.28) * uOpacity, 0.05, 0.85);
    }

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createVolumetricFieldMaterial(opts: {
  mode: 'beam' | 'separatrix';
  primaryColorHex: string;
  accentColorHex: string;
  opacity?: number;
  side?: THREE.Side;
  lowCostTier?: boolean;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: opts.side ?? THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    defines: opts.lowCostTier ? { SW_FAST_TIER: 1 } : undefined,
    vertexShader: VOLUMETRIC_FIELD_VERT,
    fragmentShader: VOLUMETRIC_FIELD_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uFieldMode: { value: opts.mode === 'beam' ? 0 : 1 },
      uPrimaryColor: { value: new THREE.Color(opts.primaryColorHex) },
      uAccentColor: { value: new THREE.Color(opts.accentColorHex) },
      uOpacity: { value: opts.opacity ?? 0.72 },
    },
  });
  mat.userData.tvtCustomShader = `VolumetricFieldGLSL:${opts.mode}`;
  return mat;
}

// ---------------------------------------------------------------------------
// 4. CryostatPocheCutawayGLSL
// Solid machined radial section poché shader for 270-degree cryostat &
// double-wall vacuum vessel cut-faces (zero hollow paper edges, zero clippingPlanes).
// ---------------------------------------------------------------------------

export const CRYOSTAT_POCHE_VERT = /* glsl */ `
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

export const CRYOSTAT_POCHE_FRAG = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uRimColor;
  uniform vec3 uKeyDir;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uKeyDir);

    // Precision CAD engineering 45-degree diagonal section hatching
    float hatch = 0.88 + 0.12 * smoothstep(0.35, 0.65, sin((vWorldPos.x + vWorldPos.y + vWorldPos.z) * 26.0));
    float edgeU = min(vUv.x, 1.0 - vUv.x);
    float edgeV = min(vUv.y, 1.0 - vUv.y);
    float border = 1.0 - smoothstep(0.0, 0.11, min(edgeU, edgeV));

    float diff = max(dot(N, L), 0.0);
    float invNdv = 1.0 - max(dot(N, V), 0.0);
    float fresnel = invNdv * invNdv * invNdv;

    vec3 poche = uBaseColor * hatch * (0.52 + 0.58 * diff);
    vec3 col = mix(poche, uRimColor * (1.05 + 0.4 * fresnel), border * 0.92);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCryostatPocheMaterial(opts: {
  baseColorHex?: string;
  rimColorHex?: string;
  lowCostTier?: boolean;
} = {}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    defines: opts.lowCostTier ? { SW_FAST_TIER: 1 } : undefined,
    vertexShader: CRYOSTAT_POCHE_VERT,
    fragmentShader: CRYOSTAT_POCHE_FRAG,
    uniforms: {
      uBaseColor: { value: new THREE.Color(opts.baseColorHex ?? '#261f3a') },
      uRimColor: { value: new THREE.Color(opts.rimColorHex ?? '#ff9447') },
      uKeyDir: { value: new THREE.Vector3(0.55, 0.78, 0.42).normalize() },
    },
  });
  mat.userData.tvtCustomShader = 'CryostatPocheCutawayGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 5. BioshieldHallDomeGLSL
// Architectural Cadarache Tokamak Pit upper skylight coffer & obsidian-plum
// hall atmosphere (zero pitch-black void!).
// ---------------------------------------------------------------------------

export const BIOSHIELD_DOME_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const BIOSHIELD_DOME_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uWallColor;
  uniform vec3 uRingColor;
  uniform float uInspectionBoost;

  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    float y = clamp(d.y, -1.0, 1.0);
    vec3 base = mix(uWallColor, uZenithColor, smoothstep(-0.1, 0.78, y));

    #ifdef SW_FAST_TIER
      float ringDist = max(0.0, 1.0 - abs(y - 0.56) * 5.2);
      float ringBand = ringDist * ringDist;
      float azRibs = 0.80 + 0.20 * (d.x * d.x - d.z * d.z);
      base += uRingColor * ringBand * azRibs * (0.34 + 0.42 * uInspectionBoost);
      float eqDist = max(0.0, 1.0 - abs(y) * 3.8);
      base += vec3(0.24, 0.12, 0.36) * (eqDist * eqDist) * (0.28 + 0.2 * uInspectionBoost);
    #else
      // Overhead Tokamak Hall polar-crane skylight halo
      float ringBand = exp(-pow((y - 0.56) * 7.5, 2.0));
      float azRibs = 0.72 + 0.28 * cos(atan(d.z, d.x) * 12.0);
      base += uRingColor * ringBand * azRibs * (0.34 + 0.42 * uInspectionBoost);

      // Subtle plasma bounce near equatorial horizon
      float eqGlow = exp(-pow(y * 5.2, 2.0));
      base += vec3(0.24, 0.12, 0.36) * eqGlow * (0.28 + 0.2 * uInspectionBoost);
    #endif

    gl_FragColor = vec4(base, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createBioshieldDomeMaterial(opts: { lowCostTier?: boolean } = {}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    defines: opts.lowCostTier ? { SW_FAST_TIER: 1 } : undefined,
    vertexShader: BIOSHIELD_DOME_VERT,
    fragmentShader: BIOSHIELD_DOME_FRAG,
    uniforms: {
      uZenithColor: { value: new THREE.Color('#130d24') },
      uWallColor: { value: new THREE.Color('#1d1530') },
      uRingColor: { value: new THREE.Color('#9c78ff') },
      uInspectionBoost: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'BioshieldHallDomeGLSL';
  return mat;
}
