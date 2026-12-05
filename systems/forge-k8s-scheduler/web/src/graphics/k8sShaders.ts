import * as THREE from "three";

// ---------------------------------------------------------------------------
// 1. NvLinkFabricPulseGLSL
// Optical NVLink 4.0/5.0 (900-1800 GB/s) bus rails & Pod-Eviction migration arcs
// ---------------------------------------------------------------------------
const NVLINK_PULSE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const NVLINK_PULSE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform vec3 uColorBase;
  uniform vec3 uColorPulse;
  uniform float uAlertMix;
  uniform float uIntensity;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(normalize(vNormalW), V));
    float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.2);

    float phaseA = fract(vUv.x * 3.0 - uTime * uSpeed);
    float pulseA = exp(-pow((phaseA - 0.5) * 7.5, 2.0));
    float phaseB = fract(vUv.x * 6.0 + uTime * uSpeed * 0.65);
    float pulseB = exp(-pow((phaseB - 0.5) * 9.0, 2.0)) * 0.55;

    float laneStripe = 0.72 + 0.28 * sin(vUv.y * 18.8495);
    vec3 alertCol = vec3(0.92, 0.22, 0.28);
    vec3 core = mix(uColorBase, alertCol, uAlertMix);
    vec3 pulse = mix(uColorPulse, vec3(1.0, 0.65, 0.35), uAlertMix);

    vec3 col = core * (0.68 + 0.32 * laneStripe)
             + pulse * (pulseA + pulseB) * uIntensity
             + pulse * fresnel * 0.45;

    gl_FragColor = vec4(col, clamp(uOpacity * (0.78 + 0.22 * (pulseA + fresnel)), 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createNvLinkPulseMaterial(options: {
  baseHex: string;
  pulseHex: string;
  speed?: number;
  intensity?: number;
  opacity?: number;
  tag?: string;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: NVLINK_PULSE_VERT,
    fragmentShader: NVLINK_PULSE_FRAG,
    transparent: (options.opacity ?? 0.94) < 0.99,
    depthWrite: (options.opacity ?? 0.94) >= 0.95,
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: options.speed ?? 0.95 },
      uColorBase: { value: new THREE.Color(options.baseHex) },
      uColorPulse: { value: new THREE.Color(options.pulseHex) },
      uAlertMix: { value: 0 },
      uIntensity: { value: options.intensity ?? 1.25 },
      uOpacity: { value: options.opacity ?? 0.95 },
    },
  });
  mat.userData.tvtCustomShader = options.tag ?? "NvLinkFabricPulseGLSL";
  return mat;
}

// ---------------------------------------------------------------------------
// 2. MigCartridgeGlassGLSL
// Translucent interlocking MIG Slice glass cartridges (1g.10gb / 3g.40gb)
// Supports InstancedMesh instanceColor for zero-drawCall per-slice coloring.
// ---------------------------------------------------------------------------
const MIG_GLASS_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying vec3 vInstColor;
  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING_COLOR
      vInstColor = instanceColor;
    #else
      vInstColor = vec3(0.95, 0.62, 0.08);
    #endif
    mat4 worldMat = modelMatrix;
    #ifdef USE_INSTANCING
      worldMat = modelMatrix * instanceMatrix;
    #endif
    vec4 wp = worldMat * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(worldMat) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MIG_GLASS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uHighlightColor;
  uniform float uOpacity;
  uniform float uLightMix;

  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying vec3 vInstColor;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(N, V));
    float fresnel = 0.08 + 0.92 * pow(1.0 - clamp(ndv, 0.0, 1.0), 3.0);

    // Crisp etched MIG hardware partition ribs + subtle active tensor scanline
    float edgeX = smoothstep(0.06, 0.015, min(vUv.x, 1.0 - vUv.x));
    float edgeY = smoothstep(0.08, 0.02, min(vUv.y, 1.0 - vUv.y));
    float bevelEdge = max(edgeX, edgeY);

    float microGrid = smoothstep(0.86, 0.98, abs(sin(vUv.x * 25.13)) * abs(sin(vUv.y * 18.85)));
    float scan = 0.88 + 0.12 * sin(vWorldPos.y * 14.0 - uTime * 3.0 + vWorldPos.x * 2.0);

    vec3 keyDir = normalize(vec3(0.45, 0.82, 0.36));
    float diff = 0.45 + 0.55 * max(dot(N, keyDir), 0.0);
    vec3 H = normalize(V + keyDir);
    float spec = pow(max(dot(N, H), 0.0), 48.0);

    vec3 glassTint = mix(vInstColor * 0.78, vInstColor * 1.08, uLightMix);
    vec3 col = glassTint * diff * scan
             + uHighlightColor * (fresnel * 0.58 + bevelEdge * 0.42 + spec * 0.65)
             + vInstColor * microGrid * 0.22;

    float alpha = clamp(uOpacity + fresnel * 0.26 + bevelEdge * 0.18, 0.38, 0.94);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createMigCartridgeGlassMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: MIG_GLASS_VERT,
    fragmentShader: MIG_GLASS_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uHighlightColor: { value: new THREE.Color("#ffffff") },
      uOpacity: { value: 0.76 },
      uLightMix: { value: 1.0 },
    },
  });
  mat.userData.tvtCustomShader = "MigCartridgeGlassGLSL";
  return mat;
}

// ---------------------------------------------------------------------------
// 3. TaintBarrierFieldGLSL
// Live Taint/Toleration (NoSchedule) & PDB Quorum containment energy screen
// ---------------------------------------------------------------------------
const TAINT_BARRIER_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const TAINT_BARRIER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform vec3 uAlertColor;
  uniform float uAlertLevel;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  float hexEdge(vec2 p) {
    p.x *= 1.1547;
    vec2 r = vec2(1.0, 1.73205);
    vec2 h = r * 0.5;
    vec2 a = mod(p, r) - h;
    vec2 b = mod(p - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
    return smoothstep(0.41, 0.49, d);
  }

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.0);

    float hex = hexEdge(vUv * vec2(14.0, 7.0));
    float sweep = smoothstep(0.92, 1.0, sin(vUv.y * 12.566 - uTime * 2.4));
    float border = smoothstep(0.06, 0.0, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));

    vec3 tint = mix(uColor, uAlertColor, uAlertLevel);
    float pattern = clamp(hex * 0.58 + sweep * 0.45 + border * 0.85 + fresnel * 0.35, 0.0, 1.0);
    float alpha = pattern * uOpacity * (0.72 + 0.28 * sin(uTime * 2.2 + vUv.x * 6.0));

    gl_FragColor = vec4(tint * (0.95 + sweep * 0.4), clamp(alpha, 0.0, 0.72));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createTaintBarrierMaterial(
  colorHex = "#2563eb",
  alertHex = "#dc2626"
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: TAINT_BARRIER_VERT,
    fragmentShader: TAINT_BARRIER_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uAlertColor: { value: new THREE.Color(alertHex) },
      uAlertLevel: { value: 0.0 },
      uOpacity: { value: 0.32 },
    },
  });
  mat.userData.tvtCustomShader = "TaintBarrierFieldGLSL";
  return mat;
}

// ---------------------------------------------------------------------------
// 4. FragmentationHeatmapGLSL
// Floor-embedded bin-packing utilization & fragmentation stranding deck shader
// ---------------------------------------------------------------------------
const HEATMAP_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const HEATMAP_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNodeUtil[8];
  uniform float uNodeFrag[8];
  uniform float uNodePower[8];
  uniform vec2 uNodePosXZ[8];
  uniform float uLightMix;
  uniform float uHeatmapStrength;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    float utilField = 0.0;
    float fragField = 0.0;
    float weightSum = 0.001;

    for (int i = 0; i < 8; i++) {
      vec2 d = vWorldPos.xz - uNodePosXZ[i];
      float dist2 = dot(d, d);
      float w = exp(-dist2 * 0.24) * (0.25 + 0.75 * uNodePower[i]);
      utilField += uNodeUtil[i] * w;
      fragField += uNodeFrag[i] * w;
      weightSum += w;
    }

    float util = clamp(utilField / weightSum, 0.0, 1.0);
    float frag = clamp(fragField / weightSum, 0.0, 1.0);
    float radialFade = 1.0 - smoothstep(5.5, 11.2, length(vWorldPos.xz * vec2(0.75, 1.35)));

    // Crisp architectural contour isolines
    float field = mix(util, frag, 0.55);
    float iso = smoothstep(0.90, 0.99, abs(sin(field * 22.0 - uTime * 0.5)));

    // Architectural metric grid lines
    vec2 g = abs(fract(vWorldPos.xz * 0.85 - 0.5) - 0.5) / 0.032;
    float gridLine = 1.0 - min(min(g.x, g.y), 1.0);

    vec3 baseDay = vec3(0.89, 0.92, 0.96);
    vec3 baseNight = vec3(0.08, 0.13, 0.22);
    vec3 baseFloor = mix(baseNight, baseDay, uLightMix);

    vec3 emerald = vec3(0.05, 0.65, 0.45);
    vec3 azure = vec3(0.14, 0.42, 0.88);
    vec3 amber = vec3(0.92, 0.58, 0.08);
    vec3 crimson = vec3(0.86, 0.18, 0.24);

    vec3 packedCol = mix(azure, emerald, clamp(util, 0.0, 1.0));
    vec3 heatCol = mix(packedCol, mix(amber, crimson, smoothstep(0.32, 0.78, frag)), smoothstep(0.15, 0.62, frag));

    float influence = clamp(radialFade * (0.35 + 0.65 * max(util, frag)) * uHeatmapStrength, 0.0, 0.78);
    vec3 col = mix(baseFloor, heatCol, influence);
    col = mix(col, heatCol * 1.15, iso * radialFade * 0.45);
    col = mix(col, mix(vec3(0.24, 0.34, 0.48), vec3(0.74, 0.80, 0.88), uLightMix), gridLine * 0.28);

    gl_FragColor = vec4(col, clamp(radialFade * (0.58 + 0.34 * uHeatmapStrength), 0.0, 0.92));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createFragmentationHeatmapMaterial(
  nodePositionsXZ: ReadonlyArray<readonly [number, number]>
): THREE.ShaderMaterial {
  const posArr = Array.from({ length: 8 }, (_, i) => {
    const p = nodePositionsXZ[i] ?? [0, 0];
    return new THREE.Vector2(p[0], p[1]);
  });
  const mat = new THREE.ShaderMaterial({
    vertexShader: HEATMAP_VERT,
    fragmentShader: HEATMAP_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uNodeUtil: { value: [0.8, 0.8, 0.8, 0.2, 0.8, 0, 0, 0] },
      uNodeFrag: { value: [0.1, 0.1, 0.1, 0.4, 0.1, 0, 0, 0] },
      uNodePower: { value: [1, 1, 1, 1, 1, 0, 0, 0] },
      uNodePosXZ: { value: posArr },
      uLightMix: { value: 1.0 },
      uHeatmapStrength: { value: 0.75 },
    },
  });
  mat.userData.tvtCustomShader = "FragmentationHeatmapGLSL";
  return mat;
}

// ---------------------------------------------------------------------------
// 5. DaylightSkylightDomeGLSL
// Swiss White-Aluminum Studio architectural skylight & cyclorama horizon dome
// ---------------------------------------------------------------------------
const SKYLIGHT_DOME_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKYLIGHT_DOME_FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform float uLightMix;

  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;
    vec3 col = y >= 0.0
      ? mix(uHorizon, uZenith, pow(clamp(y, 0.0, 1.0), 0.62))
      : mix(uHorizon, uGround, pow(clamp(-y, 0.0, 1.0), 0.48));

    // Architectural overhead linear daylight coffers reflected in upper studio dome
    if (y > 0.18) {
      vec2 proj = dir.xz / max(y, 0.18);
      float stripX = smoothstep(0.62, 0.82, abs(sin(proj.x * 2.1)));
      float stripZ = smoothstep(0.15, 0.45, abs(cos(proj.y * 0.9)));
      float coffer = (1.0 - stripX) * stripZ * smoothstep(0.18, 0.55, y);
      vec3 cofferTint = mix(vec3(0.24, 0.46, 0.78), vec3(1.0, 1.0, 1.0), uLightMix);
      col = mix(col, cofferTint, coffer * (0.14 + 0.16 * uLightMix));
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createDaylightSkylightDomeMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: SKYLIGHT_DOME_VERT,
    fragmentShader: SKYLIGHT_DOME_FRAG,
    uniforms: {
      uZenith: { value: new THREE.Color("#dce6f2") },
      uHorizon: { value: new THREE.Color("#f3f6fa") },
      uGround: { value: new THREE.Color("#cfd6df") },
      uLightMix: { value: 1.0 },
    },
  });
  mat.userData.tvtCustomShader = "DaylightSkylightDomeGLSL";
  return mat;
}
