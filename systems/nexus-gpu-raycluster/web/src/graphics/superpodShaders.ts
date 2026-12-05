import * as THREE from "three";

// ---------------------------------------------------------------------------
// 1. SuperPodCoolantFloorGLSL
// Glossy antistatic raised datacenter floor + recessed acrylic liquid-cooling
// supply/return trenches + live rack thermal plume radiance + overhead LED bar
// Fresnel reflections across Cryo-Ops, FLIR Thermal-IR, and Service-Bay modes.
// ---------------------------------------------------------------------------

export const SUPERPOD_FLOOR_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SUPERPOD_FLOOR_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uThermalMode;
  uniform float uServiceMode;
  uniform float uFailoverActive;
  uniform vec4 uRackTemps;
  uniform vec4 uRackXs;
  uniform vec3 uSelectedPos;
  uniform float uSelectedActive;

  varying vec3 vWorldPos;
  varying vec2 vUv;

  vec3 thermalHeatmap(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 cold = vec3(0.06, 0.44, 0.78);
    vec3 mid  = vec3(0.72, 0.16, 0.68);
    vec3 warm = vec3(0.98, 0.52, 0.08);
    vec3 hot  = vec3(1.00, 0.92, 0.42);
    if (t < 0.35) return mix(cold, mid, t / 0.35);
    if (t < 0.72) return mix(mid, warm, (t - 0.35) / 0.37);
    return mix(warm, hot, (t - 0.72) / 0.28);
  }

  void main() {
    vec2 p = vWorldPos.xz;
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = max(V.y, 0.001);
    float fresnel = 0.08 + 0.92 * pow(1.0 - NdotV, 3.8);

    vec2 tileCoord = fract(p * 0.85);
    float seam = smoothstep(0.028, 0.0, tileCoord.x) + smoothstep(0.972, 1.0, tileCoord.x)
               + smoothstep(0.028, 0.0, tileCoord.y) + smoothstep(0.972, 1.0, tileCoord.y);
    seam = clamp(seam, 0.0, 1.0);

    float aisleMask = smoothstep(1.1, 1.5, p.y) * smoothstep(4.3, 3.6, p.y) * smoothstep(9.2, 8.0, abs(p.x));
    vec2 holeUv = fract(p * 6.8) - 0.5;
    float perfHole = smoothstep(0.24, 0.16, length(holeUv)) * aisleMask;

    vec3 cryoTile = vec3(0.08, 0.115, 0.175);
    vec3 serviceTile = vec3(0.60, 0.66, 0.73);
    vec3 thermalTile = vec3(0.10, 0.07, 0.30);
    vec3 baseCol = mix(cryoTile, serviceTile, uServiceMode);
    baseCol = mix(baseCol, thermalTile, uThermalMode);

    vec2 tileId = floor(p * 0.85);
    float checker = mod(tileId.x + tileId.y, 2.0);
    baseCol *= (0.91 + 0.11 * checker);
    baseCol = mix(baseCol, baseCol * 0.44, seam * 0.82);
    baseCol = mix(baseCol, baseCol * 0.28, perfHole * 0.68);

    vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));
    float reflStripL = exp(-pow((p.x + 4.2 - R.x * 1.4) * 0.52, 2.0));
    float reflStripR = exp(-pow((p.x - 4.2 - R.x * 1.4) * 0.52, 2.0));
    float reflStripC = exp(-pow((p.y - 2.3 - R.z * 1.1) * 0.62, 2.0)) * 0.65;
    vec3 stripCol = mix(vec3(0.32, 0.74, 0.98), vec3(1.0, 0.99, 0.96), uServiceMode);
    stripCol = mix(stripCol, vec3(0.55, 0.35, 0.98), uThermalMode);
    vec3 specRefl = stripCol * (reflStripL + reflStripR + reflStripC) * (0.36 + 0.58 * fresnel) * (1.0 - perfHole * 0.55);

    float inTrenchBand = smoothstep(8.8, 8.3, abs(p.x));
    float supplyTrench = smoothstep(0.34, 0.15, abs(p.y - 1.12)) * inTrenchBand;
    float returnTrench = smoothstep(0.30, 0.13, abs(p.y + 1.12)) * inTrenchBand;

    float flowS = 0.55 + 0.45 * sin(p.x * 3.4 - uTime * 4.4);
    float flowR = 0.55 + 0.45 * sin(p.x * 3.4 + uTime * 3.8);
    vec3 supplyCol = mix(vec3(0.05, 0.88, 0.76), vec3(0.12, 0.98, 0.66), uFailoverActive) * (0.9 + flowS * 0.75);
    vec3 returnCol = vec3(0.98, 0.58, 0.14) * (0.78 + flowR * 0.68);

    vec3 thermalPlume = vec3(0.0);
    float rackXArr[4];
    rackXArr[0] = uRackXs.x;
    rackXArr[1] = uRackXs.y;
    rackXArr[2] = uRackXs.z;
    rackXArr[3] = uRackXs.w;
    float rackTArr[4];
    rackTArr[0] = uRackTemps.x;
    rackTArr[1] = uRackTemps.y;
    rackTArr[2] = uRackTemps.z;
    rackTArr[3] = uRackTemps.w;

    for (int i = 0; i < 4; i++) {
      float d = length(vec2((p.x - rackXArr[i]) * 0.58, p.y * 0.66));
      float halo = exp(-d * d * 0.36);
      float tNorm = rackTArr[i];
      float boost = mix(0.45, 2.35, uThermalMode);
      float isoRing = uThermalMode * smoothstep(0.84, 0.96, abs(sin(d * 6.5 - uTime * 1.6))) * halo * 0.55;
      float pulse = tNorm > 0.72 ? (0.85 + 0.22 * sin(uTime * 6.0 + float(i))) : 1.0;
      thermalPlume += thermalHeatmap(tNorm) * halo * (0.16 + tNorm * 0.66) * boost * pulse;
      thermalPlume += vec3(1.0, 0.88, 0.52) * isoRing;
    }

    vec3 selectGlow = vec3(0.0);
    if (uSelectedActive > 0.5) {
      float sd = length(p - uSelectedPos.xz);
      float ring = exp(-pow((sd - 1.54) * 14.0, 2.0));
      float innerRing = exp(-pow((sd - 1.26) * 20.0, 2.0)) * 0.48;
      selectGlow = vec3(0.98, 0.68, 0.14) * (ring + innerRing) * (0.85 + 0.22 * sin(uTime * 4.0));
    }

    float distFade = 1.0 - smoothstep(11.5, 19.0, length(p * vec2(0.75, 1.0)));

    vec3 col = baseCol + specRefl * 0.64;
    col = mix(col, supplyCol, supplyTrench * 0.86);
    col = mix(col, returnCol, returnTrench * 0.78);
    col += thermalPlume;
    col += selectGlow;
    col *= mix(0.55 + 0.45 * distFade, 0.88 + 0.12 * distFade, uServiceMode);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSuperPodFloorMaterial(rackXs: readonly [number, number, number, number]): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: SUPERPOD_FLOOR_VERTEX_SHADER,
    fragmentShader: SUPERPOD_FLOOR_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uThermalMode: { value: 0.0 },
      uServiceMode: { value: 0.0 },
      uFailoverActive: { value: 0.0 },
      uRackTemps: { value: new THREE.Vector4(0.28, 0.34, 0.88, 0.31) },
      uRackXs: { value: new THREE.Vector4(rackXs[0], rackXs[1], rackXs[2], rackXs[3]) },
      uSelectedPos: { value: new THREE.Vector3(rackXs[2], 0, 0) },
      uSelectedActive: { value: 1.0 },
    },
  });
  mat.userData.tvtCustomShader = "SuperPodCoolantFloorGLSL";
  return mat;
}

export const NVLINK_BACKPLANE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const NVLINK_BACKPLANE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeedScale;
  uniform float uThermalMode;
  uniform float uFaultIntensity;
  uniform vec3 uTraceColorA;
  uniform vec3 uTraceColorB;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    float laneIdx = floor(vUv.x * 18.0);
    float laneLocal = fract(vUv.x * 18.0);
    float traceMask = smoothstep(0.16, 0.30, laneLocal) * smoothstep(0.84, 0.70, laneLocal);

    float bayLocal = fract(vUv.y * 18.0);
    float padMask = smoothstep(0.12, 0.22, bayLocal) * smoothstep(0.38, 0.26, bayLocal);

    float dir = mod(laneIdx, 2.0) < 0.5 ? 1.0 : -1.0;
    float phase = fract(vUv.y * 2.5 - dir * uTime * 1.15 * uSpeedScale + laneIdx * 0.17);
    float packet = smoothstep(0.0, 0.62, phase) * smoothstep(1.0, 0.78, phase);

    vec3 baseSubstrate = mix(vec3(0.08, 0.11, 0.17), vec3(0.16, 0.05, 0.24), uThermalMode);
    vec3 laneTint = mix(uTraceColorA, uTraceColorB, mod(laneIdx, 3.0) * 0.45);
    vec3 faultTint = vec3(1.0, 0.22, 0.45);
    vec3 activeCol = mix(laneTint, faultTint, uFaultIntensity * (0.5 + 0.5 * sin(uTime * 7.0)));

    float glow = (0.38 + packet * 1.65) * traceMask + padMask * 0.62;
    vec3 col = baseSubstrate + activeCol * glow * (1.0 + uThermalMode * 0.85);

    gl_FragColor = vec4(col, 0.95);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createNvlinkBackplaneMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: NVLINK_BACKPLANE_VERTEX_SHADER,
    fragmentShader: NVLINK_BACKPLANE_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uSpeedScale: { value: 1.0 },
      uThermalMode: { value: 0.0 },
      uFaultIntensity: { value: 0.0 },
      uTraceColorA: { value: new THREE.Color("#f59e0b") },
      uTraceColorB: { value: new THREE.Color("#06b6d4") },
    },
  });
  mat.userData.tvtCustomShader = "NvlinkBackplanePulseGLSL";
  return mat;
}
