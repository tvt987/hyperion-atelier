import * as THREE from 'three';

// ---------------------------------------------------------------------------
// 1. CorticalTopographyGLSL
// O(1) vertex-attribute (aVoltage, aSulcus) translucent subsurface gyral-sulcal
// cerebral cortex shader with pre-baked 512x512 gyri/sulci normal/AO DataTexture,
// live Alpha/Beta/Gamma Traveling-Wave propagation, Connectome X-Ray & Dipole Cutaway.
// ---------------------------------------------------------------------------

export const CORTICAL_TOPOGRAPHY_VERTEX_SHADER = /* glsl */ `
  attribute float aVoltage;
  attribute float aSulcus;

  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vVoltage;
  varying float vSulcus;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vVoltage = aVoltage;
    vSulcus = aSulcus;

    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const CORTICAL_TOPOGRAPHY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveSpeed;
  uniform float uWaveFreq;
  uniform vec3 uWaveDir;
  uniform float uDarkField;
  uniform float uXrayAmount;
  uniform float uCutEnabled;
  uniform float uCutPlaneX;
  uniform float uCutSide;
  uniform vec3 uDipoleLocalPos;
  uniform vec3 uSunDirection;
  uniform vec3 uAccentColor;
  uniform sampler2D uGyriNormalMap;
  uniform sampler2D uGyriAoMap;

  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vVoltage;
  varying float vSulcus;

  // Clinical Swiss neuroscience topography ramp:
  // Warm Alabaster-Porcelain cortex baseline -> Clinical Teal -> Royal Violet -> Evoked Coral-Magenta
  vec3 neuroPalette(float v, float darkField) {
    float t = clamp(v, 0.0, 1.0);
    vec3 cBase = mix(vec3(0.91, 0.87, 0.90), vec3(0.24, 0.28, 0.42), darkField);
    vec3 cTeal = vec3(0.08, 0.58, 0.56);
    vec3 cViolet = vec3(0.45, 0.17, 0.88);
    vec3 cCoral = vec3(0.92, 0.12, 0.35);

    if (t < 0.34) return mix(cBase, cTeal, smoothstep(0.16, 0.34, t) * 0.65);
    if (t < 0.64) return mix(mix(cBase, cTeal, 0.65), cViolet, (t - 0.34) / 0.30);
    return mix(cViolet, cCoral, (t - 0.64) / 0.36);
  }

  void main() {
    // Smooth sagittal motor-cortex dipole cutaway clipping
    float signedClip = (vLocalPos.x - uCutPlaneX) * uCutSide;
    if (uCutEnabled > 0.5 && signedClip > 0.0) {
      discard;
    }

    vec3 geomN = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDirection);

    // Pre-baked 512x512 gyri/sulci normal & AO sampling (Rule 2: subtle capped normal perturbation)
    vec2 triUv = vLocalPos.xz * 1.18 + vec2(vLocalPos.y * 0.45, -vLocalPos.y * 0.32);
    vec3 mapN = texture2D(uGyriNormalMap, triUv).xyz * 2.0 - 1.0;
    float texAo = texture2D(uGyriAoMap, triUv).r;

    vec3 refUp = abs(geomN.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 T = normalize(cross(refUp, geomN));
    vec3 B = cross(geomN, T);
    vec3 N = normalize(geomN + (T * mapN.x + B * mapN.y) * 0.24);

    // Backface anatomical cutaway cross-section (grey matter outer ribbon + white matter interior)
    if (!gl_FrontFacing && uCutEnabled > 0.5) {
      float distFromDipole = length(vLocalPos - uDipoleLocalPos);
      float dipoleGlow = exp(-distFromDipole * distFromDipole * 8.5);
      float rShell = length(vLocalPos * vec3(1.22, 1.12, 0.90));
      float greyRibbon = smoothstep(0.70, 0.86, rShell);
      vec3 whiteMatter = mix(vec3(0.90, 0.89, 0.94), vec3(0.20, 0.25, 0.38), uDarkField);
      vec3 greyMatter = mix(vec3(0.64, 0.59, 0.70), vec3(0.32, 0.28, 0.48), uDarkField);
      vec3 sectionCol = mix(whiteMatter, greyMatter, greyRibbon);
      sectionCol += uAccentColor * dipoleGlow * (0.62 + 0.18 * sin(uTime * 4.5));
      float rimEdge = 1.0 - smoothstep(0.0, 0.042, abs(signedClip));
      sectionCol = mix(sectionCol, uAccentColor * 1.15, rimEdge * 0.72);
      gl_FragColor = vec4(sectionCol, 0.98);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    // Combined gyral crown + sulcal crevice ambient occlusion for vivid sculptural relief
    float sulcalAo = clamp(mix(0.36, 1.02, vSulcus) * mix(0.62, 1.04, texAo), 0.28, 1.06);

    // Traveling cortical oscillation wave (Alpha/Beta/Gamma wave sweeping smoothly across gyri)
    float wavePhase = dot(vLocalPos, normalize(uWaveDir)) * uWaveFreq - uTime * uWaveSpeed;
    float waveBand = 0.5 + 0.5 * sin(wavePhase);
    float waveCrest = smoothstep(0.64, 0.98, waveBand) * (0.16 + 0.84 * vVoltage);

    // Local dipole proximity halo (vivid royal-violet/coral motor or P300 focus)
    float dipoleDist = length(vLocalPos - uDipoleLocalPos);
    float dipoleProx = exp(-dipoleDist * dipoleDist * 3.4);

    float effectiveAct = clamp(vVoltage * 0.92 + waveCrest * 0.22 + dipoleProx * 0.38, 0.0, 1.0);
    vec3 albedo = neuroPalette(effectiveAct, uDarkField);

    // Subtle deep-sulcus pial vascular darkening for anatomical depth
    vec3 sulcusTint = mix(vec3(0.42, 0.37, 0.48), vec3(0.08, 0.12, 0.22), uDarkField);
    albedo = mix(sulcusTint, albedo, smoothstep(0.08, 0.74, vSulcus * 0.68 + texAo * 0.32));

    // Soft wrapped subsurface diffuse lighting + cool/warm clinical bounce
    float NdotL = dot(N, L);
    float wrapDiff = clamp((NdotL + 0.42) / 1.42, 0.0, 1.0);
    float hemi = 0.5 + 0.5 * N.y;

    // Fresnel translucent subsurface scattering rim (wax/porcelain pia mater translucency)
    float NdotV = max(dot(N, V), 0.001);
    float fresnel = pow(1.0 - NdotV, 2.7);
    vec3 sssTint = mix(vec3(0.95, 0.86, 0.96), uAccentColor * 1.15, clamp(effectiveAct * 0.85 + uDarkField * 0.35, 0.0, 1.0));

    // Crisp moist pia-mater GGX-like specular highlight on gyral crests
    vec3 H = normalize(V + L);
    float spec = pow(max(dot(N, H), 0.0), 44.0) * (0.28 + 0.42 * vSulcus);
    vec3 specCol = mix(vec3(1.0, 0.99, 1.0), vec3(0.75, 0.88, 1.0), uDarkField);

    // Key + clinical fill + hemisphere ambient
    vec3 ambCol = mix(vec3(0.76, 0.79, 0.88), vec3(0.22, 0.28, 0.44), uDarkField);
    vec3 keyCol = mix(vec3(1.00, 0.98, 0.97), vec3(0.84, 0.90, 1.00), uDarkField);

    vec3 lit = albedo * (ambCol * (0.48 + 0.38 * hemi) + keyCol * wrapDiff * 0.78) * sulcalAo;
    lit += sssTint * fresnel * (0.34 + 0.42 * uDarkField + 0.45 * uXrayAmount);
    lit += specCol * spec * 0.55;

    // Luminous traveling-wave contour + dipole activation glow
    lit += uAccentColor * (waveCrest * 0.24 + dipoleProx * 0.16) * (0.75 + 0.65 * uDarkField);

    // Clean bevel rim right along sagittal cutaway boundary
    if (uCutEnabled > 0.5) {
      float cutRim = 1.0 - smoothstep(0.0, 0.045, abs(signedClip));
      lit = mix(lit, uAccentColor * 1.35, cutRim * 0.85);
    }

    // Translucent X-Ray glass mode reveals white-matter connectome & micro-threads inside
    float alpha = mix(0.96, clamp(0.24 + fresnel * 0.64 + waveCrest * 0.22, 0.18, 0.92), uXrayAmount);

    gl_FragColor = vec4(lit, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCorticalTopographyMaterial(
  gyriNormalMap: THREE.DataTexture,
  gyriAoMap: THREE.DataTexture,
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    vertexShader: CORTICAL_TOPOGRAPHY_VERTEX_SHADER,
    fragmentShader: CORTICAL_TOPOGRAPHY_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uWaveSpeed: { value: 2.8 },
      uWaveFreq: { value: 6.2 },
      uWaveDir: { value: new THREE.Vector3(0.65, 0.35, 0.68).normalize() },
      uDarkField: { value: 0.0 },
      uXrayAmount: { value: 0.0 },
      uCutEnabled: { value: 0.0 },
      uCutPlaneX: { value: 0.18 },
      uCutSide: { value: 1.0 },
      uDipoleLocalPos: { value: new THREE.Vector3(0.42, 0.58, 0.02) },
      uSunDirection: { value: new THREE.Vector3(0.62, 0.72, 0.45).normalize() },
      uAccentColor: { value: new THREE.Color('#6d28d9') },
      uGyriNormalMap: { value: gyriNormalMap },
      uGyriAoMap: { value: gyriAoMap },
    },
  });
  mat.userData.tvtCustomShader = 'CorticalTopographyGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 2. WhiteMatterConnectomeGLSL
// Animated synaptic traveling-wave packets flowing along curved inter-hemispheric
// white-matter tractography fiber bundles (1 merged BufferGeometry = 1 draw call).
// ---------------------------------------------------------------------------

export const WHITE_MATTER_CONNECTOME_VERTEX_SHADER = /* glsl */ `
  attribute float aPhase;
  attribute float aStrength;
  attribute vec3 aFiberColor;

  varying vec2 vUv;
  varying float vPhase;
  varying float vStrength;
  varying vec3 vFiberColor;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vPhase = aPhase;
    vStrength = aStrength;
    vFiberColor = aFiberColor;

    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const WHITE_MATTER_CONNECTOME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uDarkField;
  uniform float uBoost;

  varying vec2 vUv;
  varying float vPhase;
  varying float vStrength;
  varying vec3 vFiberColor;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    // Traveling action-potential pulse packet sweeping along fiber length vUv.x
    float speed = 0.48 + vStrength * 0.42;
    float p1 = fract(vUv.x * 1.4 - uTime * speed + vPhase);
    float pulse = smoothstep(0.0, 0.20, p1) * smoothstep(0.42, 0.16, p1);
    float p2 = fract(vUv.x * 1.4 + uTime * speed * 0.72 + vPhase * 1.7);
    float counterPulse = smoothstep(0.0, 0.16, p2) * smoothstep(0.36, 0.14, p2) * 0.45;

    float endFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float core = 0.55 + 0.45 * abs(dot(N, V));

    float energy = (pulse + counterPulse) * vStrength;
    vec3 hotCore = mix(vFiberColor, vec3(1.0, 0.97, 0.99), clamp(energy * 0.72, 0.0, 0.85));
    vec3 col = hotCore * (0.65 + energy * (1.35 + uDarkField * 0.65)) * core * uBoost;
    float alpha = clamp((0.36 + energy * 0.62) * endFade * uBoost, 0.08, 0.96);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createWhiteMatterConnectomeMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: WHITE_MATTER_CONNECTOME_VERTEX_SHADER,
    fragmentShader: WHITE_MATTER_CONNECTOME_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uDarkField: { value: 0.0 },
      uBoost: { value: 1.0 },
    },
  });
  mat.userData.tvtCustomShader = 'WhiteMatterConnectomeGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. DipoleFieldVolumeGLSL
// Volumetric motor-cortex / P300 localization iso-potential shell anchored inside
// the active cortical dipole hub (revealed crisply in X-Ray & Dipole Cutaway).
// ---------------------------------------------------------------------------

export const DIPOLE_FIELD_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const DIPOLE_FIELD_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform float uIntensity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 1.9);

    // Concentric dipole iso-potential field rings
    float rings = 0.5 + 0.5 * sin(vLocalPos.y * 28.0 - uTime * 4.4);
    float ringLine = smoothstep(0.72, 0.97, rings);
    float pulse = 0.72 + 0.28 * sin(uTime * 3.6);

    vec3 col = mix(uPrimaryColor, uSecondaryColor, clamp(fresnel * 0.8 + ringLine * 0.45, 0.0, 1.0));
    col *= (1.1 + ringLine * 0.9) * pulse;
    float alpha = clamp((0.18 + fresnel * 0.58 + ringLine * 0.26) * uIntensity, 0.0, 0.92);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createDipoleFieldVolumeMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: DIPOLE_FIELD_VERTEX_SHADER,
    fragmentShader: DIPOLE_FIELD_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color('#6d28d9') },
      uSecondaryColor: { value: new THREE.Color('#e11d48') },
      uIntensity: { value: 0.78 },
    },
  });
  mat.userData.tvtCustomShader = 'DipoleFieldVolumeGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 4. NeuroCradleHaloGLSL
// Swiss Zurich clinical optical calibration reticle ring & stereotactic azimuth
// telemetry dial mounted flush on the observatory cradle floor plane.
// ---------------------------------------------------------------------------

export const NEURO_CRADLE_HALO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const NEURO_CRADLE_HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uDarkField;
  uniform vec3 uAccentColor;
  uniform float uSweepAngle;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0 || r < 0.34) discard;

    float ang = atan(p.y, p.x);

    // Precision stereotactic concentric rings
    float ringOuter = smoothstep(0.012, 0.002, abs(r - 0.965));
    float ringMid = smoothstep(0.009, 0.002, abs(r - 0.785));
    float ringInner = smoothstep(0.010, 0.002, abs(r - 0.56));

    // 72 degree tick graduations around stereotactic perimeter
    float tickPhase = abs(fract((ang / 6.2831853 + 0.5) * 72.0) - 0.5);
    float majorPhase = abs(fract((ang / 6.2831853 + 0.5) * 12.0) - 0.5);
    float ticks = smoothstep(0.08, 0.02, tickPhase) * step(0.89, r) * step(r, 0.955);
    float majorTicks = smoothstep(0.05, 0.01, majorPhase) * step(0.84, r) * step(r, 0.96);

    // Subtle radar-free optical phase scan pulse along outer calibration ring
    float angDiff = atan(sin(ang - uSweepAngle), cos(ang - uSweepAngle));
    float sweep = exp(-angDiff * angDiff * 7.5) * step(0.77, r) * step(r, 0.97);

    // Soft radial contact shadow under pedestal center
    float baseDisc = smoothstep(0.58, 0.34, r) * 0.22;

    vec3 lineBase = mix(vec3(0.42, 0.47, 0.58), vec3(0.45, 0.56, 0.78), uDarkField);
    vec3 shadowCol = mix(vec3(0.75, 0.79, 0.88), vec3(0.02, 0.04, 0.10), uDarkField);

    float lineMask = clamp(ringOuter + ringMid * 0.7 + ringInner * 0.65 + ticks * 0.55 + majorTicks * 0.9, 0.0, 1.0);
    vec3 col = mix(shadowCol, lineBase, lineMask);
    col = mix(col, uAccentColor * (1.05 + 0.35 * uDarkField), clamp(sweep * 0.85 + majorTicks * 0.25, 0.0, 1.0));

    float alpha = clamp(baseDisc + lineMask * (0.58 + 0.22 * uDarkField) + sweep * 0.52, 0.0, 0.92);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createNeuroCradleHaloMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: NEURO_CRADLE_HALO_VERTEX_SHADER,
    fragmentShader: NEURO_CRADLE_HALO_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uDarkField: { value: 0.0 },
      uAccentColor: { value: new THREE.Color('#6d28d9') },
      uSweepAngle: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'NeuroCradleHaloGLSL';
  return mat;
}
