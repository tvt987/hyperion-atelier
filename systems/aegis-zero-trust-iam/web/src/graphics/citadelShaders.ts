import * as THREE from "three";

// ---------------------------------------------------------------------------
// 1. AirlockGateShockwaveGLSL (Squadron 11F Frontier Shader)
// Hexagonal optical containment curtain / citadel dome with Schlick Fresnel,
// directional impact shockwave ripple (uImpactUv, uImpactTime, uBlocked),
// flaring molten crimson on blocked breach / sapphire-emerald scan on clean traffic.
// ---------------------------------------------------------------------------

export const AIRLOCK_GATE_SHOCKWAVE_VERTEX_SHADER = /* glsl */ `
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

export const AIRLOCK_GATE_SHOCKWAVE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uImpactUv;
  uniform float uImpactTime;
  uniform float uBlocked;
  uniform float uDomeActive;
  uniform vec3 uCleanColor;
  uniform vec3 uRimColor;
  uniform vec3 uThreatColor;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  // Crisp analytic hexagonal optical grid (single-pass, SwiftShader friendly)
  float hexEdge(vec2 p) {
    vec2 r = vec2(1.0, 1.7320508);
    vec2 h = r * 0.5;
    vec2 a = mod(p, r) - h;
    vec2 b = mod(p - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
    return smoothstep(0.41, 0.495, d);
  }

  void main() {
    vec3 N = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndotv = abs(dot(N, V));
    float fresnel = pow(1.0 - ndotv, 2.35);

    // Seamless spherical/cylindrical hex tiling
    float hex = hexEdge(vec2(vUv.x * 26.0, vUv.y * 13.0));
    float microScan = 0.5 + 0.5 * sin(vWorldPos.y * 6.5 - uTime * 2.6);

    // Directional impact ripple wrapping around azimuth UV
    vec2 duv = vUv - uImpactUv;
    duv.x = duv.x - round(duv.x);
    float dist = length(vec2(duv.x * 2.2, duv.y));
    float wavePhase = fract(uImpactTime * 0.55);
    float ringDist = abs(dist - wavePhase * 0.65);
    float ripple = exp(-ringDist * ringDist * 95.0) * (1.0 - wavePhase * 0.72) * uBlocked;
    float impactCore = exp(-dist * dist * 24.0) * (0.65 + 0.35 * sin(uTime * 7.5)) * uBlocked;

    // Crimson fracture veins near the impact zone during blocked lateral attack
    float fracture = hex * smoothstep(0.42, 0.04, dist) * uBlocked;

    // Clean emerald sweeping verification scan band
    float scanBand = exp(-pow(fract(vUv.y - uTime * 0.22) - 0.5, 2.0) * 80.0) * (1.0 - uBlocked * 0.4);

    vec3 baseCol = mix(uCleanColor, uRimColor, fresnel * 0.78);
    vec3 threatGlow = mix(uThreatColor, vec3(1.0, 0.55, 0.28), ripple * 0.65);

    vec3 col = baseCol * (0.68 + hex * 0.65 + scanBand * 0.85 + microScan * 0.12);
    col = mix(col, threatGlow * 1.45, clamp(ripple * 0.95 + impactCore * 0.85 + fracture * 0.8, 0.0, 1.0));

    // When dome is collapsed in Flat VPN mode, faint warning outline near base only
    float activeMask = mix(smoothstep(0.32, 0.0, vUv.y) * 0.55, 1.0, uDomeActive);
    float baseAlpha = (fresnel * 0.72 + hex * 0.26 + scanBand * 0.22 + (ripple + impactCore) * 0.62) * uOpacity;
    float alpha = clamp(baseAlpha * activeMask, 0.03, 0.88);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface AirlockGateShockwaveOptions {
  readonly cleanColorHex?: string;
  readonly rimColorHex?: string;
  readonly threatColorHex?: string;
  readonly opacity?: number;
}

export function createAirlockGateShockwaveMaterial(
  options: AirlockGateShockwaveOptions = {},
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: AIRLOCK_GATE_SHOCKWAVE_VERTEX_SHADER,
    fragmentShader: AIRLOCK_GATE_SHOCKWAVE_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uImpactUv: { value: new THREE.Vector2(0.18, 0.34) },
      uImpactTime: { value: 0 },
      uBlocked: { value: 1.0 },
      uDomeActive: { value: 1.0 },
      uCleanColor: { value: new THREE.Color(options.cleanColorHex ?? "#047857") },
      uRimColor: { value: new THREE.Color(options.rimColorHex ?? "#0d9488") },
      uThreatColor: { value: new THREE.Color(options.threatColorHex ?? "#dc2626") },
      uOpacity: { value: options.opacity ?? 0.68 },
    },
  });
  mat.userData.tvtCustomShader = "AirlockGateShockwaveGLSL";
  return mat;
}

// ---------------------------------------------------------------------------
// 2. SvidTokenStreamGLSL
// Short-lived SPIFFE X.509 / JWT SVID rotating energy conduit ribbons
// carrying cryptographic rotation pulses and lateral breach arcs.
// ---------------------------------------------------------------------------

export const SVID_TOKEN_STREAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SVID_TOKEN_STREAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPulseSpeed;
  uniform float uThreatFactor;
  uniform vec3 uCleanColor;
  uniform vec3 uAccentGold;
  uniform vec3 uThreatColor;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  void main() {
    float flow1 = fract(vUv.x * 4.0 - uTime * uPulseSpeed);
    float pulse1 = smoothstep(0.0, 0.65, flow1) * smoothstep(1.0, 0.80, flow1);
    float flow2 = fract(vUv.x * 8.0 - uTime * (uPulseSpeed * 1.65) + 0.35);
    float tokenDash = smoothstep(0.55, 0.85, flow2) * smoothstep(1.0, 0.90, flow2);

    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float rim = pow(1.0 - abs(dot(N, V)), 1.6);

    vec3 healthyCol = mix(uCleanColor, uAccentGold, tokenDash * 0.72 + rim * 0.35);
    vec3 attackCol = mix(uThreatColor, vec3(1.0, 0.72, 0.32), pulse1 * 0.65);
    vec3 col = mix(healthyCol, attackCol, uThreatFactor) * (0.85 + pulse1 * 1.1 + tokenDash * 0.65);

    float alpha = clamp((0.42 + pulse1 * 0.45 + tokenDash * 0.25) * uOpacity, 0.15, 0.96);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSvidTokenStreamMaterial(options?: {
  readonly cleanColorHex?: string;
  readonly accentGoldHex?: string;
  readonly threatColorHex?: string;
  readonly opacity?: number;
  readonly threatFactor?: number;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: SVID_TOKEN_STREAM_VERTEX_SHADER,
    fragmentShader: SVID_TOKEN_STREAM_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uPulseSpeed: { value: 1.05 },
      uThreatFactor: { value: options?.threatFactor ?? 0.0 },
      uCleanColor: { value: new THREE.Color(options?.cleanColorHex ?? "#0d9488") },
      uAccentGold: { value: new THREE.Color(options?.accentGoldHex ?? "#d4a853") },
      uThreatColor: { value: new THREE.Color(options?.threatColorHex ?? "#dc2626") },
      uOpacity: { value: options?.opacity ?? 0.88 },
    },
  });
  mat.userData.tvtCustomShader = "SvidTokenStreamGLSL";
  return mat;
}

// ---------------------------------------------------------------------------
// 3. RotundaSkylightDomeGLSL
// Architectural Swiss gallery dome cyclorama with soft clerestory daylight
// gradient and smooth transition into Evening Audit Dusk atmosphere.
// ---------------------------------------------------------------------------

export const ROTUNDA_SKYLIGHT_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalDir;

  void main() {
    vLocalDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const ROTUNDA_SKYLIGHT_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSkylightTint;
  uniform float uDuskFactor;

  varying vec3 vLocalDir;

  void main() {
    vec3 dir = normalize(vLocalDir);
    float y = dir.y;

    vec3 col;
    if (y >= 0.0) {
      float t = pow(clamp(y, 0.0, 1.0), 0.55);
      col = mix(uHorizonColor, uZenithColor, t);
      // Architectural oculus clerestory glow overhead
      float oculus = smoothstep(0.62, 0.96, y) * (1.0 - uDuskFactor * 0.55);
      col += uSkylightTint * oculus * 0.24;
    } else {
      float g = smoothstep(0.0, -0.35, y);
      col = mix(uHorizonColor, uGroundColor, g);
    }

    // Subtle warm sun azimuth bounce on gallery dome wall
    float warmSide = max(dot(normalize(vec2(dir.x, dir.z) + vec2(1e-5)), normalize(vec2(0.7, 0.65))), 0.0);
    float horizonBand = exp(-abs(y) * 5.2);
    col += mix(vec3(0.08, 0.06, 0.03), vec3(0.16, 0.10, 0.05), uDuskFactor) * pow(warmSide, 2.0) * horizonBand;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createRotundaSkylightMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: ROTUNDA_SKYLIGHT_VERTEX_SHADER,
    fragmentShader: ROTUNDA_SKYLIGHT_FRAGMENT_SHADER,
    uniforms: {
      uZenithColor: { value: new THREE.Color("#dbe5f0") },
      uHorizonColor: { value: new THREE.Color("#f3efe6") },
      uGroundColor: { value: new THREE.Color("#ddd5c7") },
      uSkylightTint: { value: new THREE.Color("#ffffff") },
      uDuskFactor: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = "RotundaSkylightDomeGLSL";
  return mat;
}
