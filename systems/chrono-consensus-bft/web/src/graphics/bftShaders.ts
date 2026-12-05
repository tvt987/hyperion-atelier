import * as THREE from 'three';

// ---------------------------------------------------------------------------
// 1. PacketStreamBusGLSL (Squad 11G Shared Optical Consensus Conduit)
// Directional high-speed BLS threshold-signature & Commit QC fiber stream.
// uMode: 0 = sapphire/emerald forward | 1 = burnished gold finality |
//        2 = amber Pacemaker view-change | 3 = crimson Byzantine alert
// ---------------------------------------------------------------------------

export const PACKET_STREAM_BUS_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PACKET_STREAM_BUS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uDirection;
  uniform float uMode;
  uniform float uIntensity;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  vec3 modeColor(float mode) {
    vec3 emerald = vec3(0.10, 0.85, 0.62);
    vec3 gold = vec3(0.98, 0.75, 0.24);
    vec3 amber = vec3(0.96, 0.56, 0.18);
    vec3 crimson = vec3(0.95, 0.24, 0.28);
    if (mode < 0.5) return emerald;
    if (mode < 1.5) return gold;
    if (mode < 2.5) return amber;
    return crimson;
  }

  void main() {
    float flow = fract(vUv.x * 4.0 - uTime * uSpeed * uDirection);
    float head = smoothstep(0.18, 0.92, flow) * smoothstep(1.0, 0.92, flow);
    float secondary = smoothstep(0.45, 0.82, fract(vUv.x * 9.0 - uTime * uSpeed * 1.45 * uDirection));
    float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 2.2);

    vec3 baseCol = modeColor(uMode);
    vec3 hotCore = mix(baseCol, vec3(1.0, 0.97, 0.88), 0.68);
    vec3 col = baseCol * (0.38 + 0.55 * fresnel) + hotCore * (head * 1.35 + secondary * 0.42);
    float alpha = clamp(0.32 + head * 0.62 + fresnel * 0.28, 0.18, 0.96) * uIntensity;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPacketStreamBusMaterial(mode = 1): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: PACKET_STREAM_BUS_VERTEX_SHADER,
    fragmentShader: PACKET_STREAM_BUS_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: 1.35 },
      uDirection: { value: 1.0 },
      uMode: { value: mode },
      uIntensity: { value: 1.0 }
    }
  });
  mat.userData.tvtCustomShader = 'PacketStreamBusGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 2. QuorumWaveRingGLSL
// Animated 3-phase Pre-Prepare / Prepare / Commit / Decide optical wave-rings
// across the stepped basalt amphitheater plinth with engraved meridian ticks.
// ---------------------------------------------------------------------------

export const QUORUM_WAVE_RING_VERTEX_SHADER = /* glsl */ `
  varying vec2 vLocalXZ;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vLocalXZ = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const QUORUM_WAVE_RING_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhaseIndex;
  uniform float uQuorumRatio;
  uniform float uSafetyBreach;
  uniform float uDaylightFactor;

  varying vec2 vLocalXZ;
  varying vec2 vUv;

  void main() {
    float r = length(vLocalXZ);
    float angle = atan(vLocalXZ.y, vLocalXZ.x);

    // 3 concentric propagating 3-chain optical waves (Pre-Prepare / Prepare / Commit)
    float w1 = exp(-pow(fract(r * 0.18 - uTime * 0.28) - 0.5, 2.0) * 65.0);
    float w2 = exp(-pow(fract(r * 0.18 - uTime * 0.28 + 0.333) - 0.5, 2.0) * 85.0);
    float w3 = exp(-pow(fract(r * 0.18 - uTime * 0.28 + 0.666) - 0.5, 2.0) * 95.0);

    // Precision architectural range circles at r = 2.6, 5.2, 7.6
    float ringA = exp(-pow(r - 2.65, 2.0) * 140.0);
    float ringB = exp(-pow(r - 5.15, 2.0) * 120.0);
    float ringC = exp(-pow(r - 7.55, 2.0) * 105.0);
    float ticks = smoothstep(0.92, 0.99, cos(angle * 36.0)) * smoothstep(2.4, 2.9, r) * (1.0 - smoothstep(7.7, 8.2, r));

    // Radial attenuation & open front corridor mask
    float radialFade = smoothstep(1.3, 2.3, r) * (1.0 - smoothstep(7.8, 9.6, r));

    vec3 colPrepare = vec3(0.32, 0.56, 0.98);
    vec3 colCommit = vec3(0.95, 0.72, 0.24);
    vec3 colDecide = vec3(0.12, 0.84, 0.58);
    vec3 colBreach = vec3(0.94, 0.24, 0.28);

    vec3 phaseTint = mix(colPrepare, colCommit, clamp(uPhaseIndex * 0.5, 0.0, 1.0));
    phaseTint = mix(phaseTint, colDecide, clamp((uPhaseIndex - 1.5) * 0.6, 0.0, 1.0));
    vec3 activeCol = mix(phaseTint, colBreach, uSafetyBreach);

    vec3 col = colPrepare * w1 * 0.65
             + colCommit * w2 * 0.72
             + activeCol * w3 * 0.85
             + vec3(0.92, 0.76, 0.42) * (ringA * 0.65 + ringB * 0.55 + ringC * 0.45 + ticks * 0.35);

    float energy = (w1 * 0.45 + w2 * 0.52 + w3 * 0.58 + ringA * 0.5 + ringB * 0.42 + ringC * 0.35 + ticks * 0.22);
    float alpha = clamp(energy * radialFade * (0.45 + 0.42 * uQuorumRatio), 0.0, 0.78);
    alpha *= mix(1.0, 0.72, uDaylightFactor);

    if (alpha < 0.015) discard;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createQuorumWaveRingMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: QUORUM_WAVE_RING_VERTEX_SHADER,
    fragmentShader: QUORUM_WAVE_RING_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uPhaseIndex: { value: 3.0 },
      uQuorumRatio: { value: 0.85 },
      uSafetyBreach: { value: 0.0 },
      uDaylightFactor: { value: 0.0 }
    }
  });
  mat.userData.tvtCustomShader = 'QuorumWaveRingGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. QcPrismCoreGLSL
// Physical glass Quorum-Certificate (QC) faceted prism shader with Schlick
// Fresnel rim refraction, internal harmonic caustic dispersion & finality glow.
// ---------------------------------------------------------------------------

export const QC_PRISM_CORE_VERTEX_SHADER = /* glsl */ `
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

export const QC_PRISM_CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCoreColor;
  uniform vec3 uRimColor;
  uniform float uCommitPulse;
  uniform float uDaylightFactor;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = max(dot(N, V), 0.001);

    // Physical sapphire-quartz Schlick Fresnel (F0 = 0.08)
    float fresnel = 0.08 + 0.92 * pow(1.0 - NdotV, 3.4);

    // Internal crystalline refractive caustic ribbons (analytic zero-fbm)
    float causticA = 0.5 + 0.5 * sin(vWorldPos.y * 7.5 - uTime * 2.4 + vWorldPos.x * 4.2);
    float causticB = 0.5 + 0.5 * cos(vWorldPos.y * 11.2 + uTime * 1.9 - vWorldPos.z * 5.0);
    float caustic = pow(causticA * causticB, 1.6);

    // Subtle spectral dispersion along grazing facets
    vec3 dispersion = vec3(
      0.5 + 0.5 * sin(fresnel * 5.2 + 0.0),
      0.5 + 0.5 * sin(fresnel * 5.2 + 2.0),
      0.5 + 0.5 * sin(fresnel * 5.2 + 4.1)
    );

    float strataBand = smoothstep(0.84, 0.97, abs(sin(vWorldPos.y * 9.0 - uTime * 1.4)));
    vec3 interior = uCoreColor * (0.42 + 0.68 * caustic + 0.25 * uCommitPulse);
    vec3 rim = mix(uRimColor, dispersion, 0.22) * (0.85 + 0.55 * uCommitPulse);
    vec3 col = mix(interior, rim, clamp(fresnel * 1.15, 0.0, 1.0)) + uRimColor * strataBand * 0.45;
    col = mix(col, col * 0.92 + vec3(0.08), uDaylightFactor);

    float alpha = clamp(0.68 + fresnel * 0.28, 0.62, 0.96);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createQcPrismCoreMaterial(
  coreHex = '#e6a832',
  rimHex = '#93c5fd'
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    vertexShader: QC_PRISM_CORE_VERTEX_SHADER,
    fragmentShader: QC_PRISM_CORE_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(coreHex) },
      uRimColor: { value: new THREE.Color(rimHex) },
      uCommitPulse: { value: 0.75 },
      uDaylightFactor: { value: 0.0 }
    }
  });
  mat.userData.tvtCustomShader = 'QcPrismCoreGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 4. PartitionFirewallGLSL
// Cutaway Network-Partition split-brain firewall curtain with precision
// hex-lattice barrier, vertical telemetry scanlines & edge containment flare.
// ---------------------------------------------------------------------------

export const PARTITION_FIREWALL_VERTEX_SHADER = /* glsl */ `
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

export const PARTITION_FIREWALL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uActiveStrength;
  uniform float uHalted;
  uniform vec3 uPrimaryColor;
  uniform vec3 uAlertColor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hexEdge(vec2 p) {
    vec2 r = vec2(1.0, 1.73205);
    vec2 h = r * 0.5;
    vec2 a = mod(p, r) - h;
    vec2 b = mod(p - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
    return smoothstep(0.41, 0.49, d);
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float edgeFresnel = pow(1.0 - abs(dot(N, V)), 1.8);

    float hex = hexEdge(vec2(vUv.x * 18.0, vUv.y * 7.5 + uTime * 0.25));
    float scan = exp(-pow(fract(vUv.y * 2.0 - uTime * 0.45) - 0.5, 2.0) * 48.0);
    float topRim = smoothstep(0.90, 1.0, vUv.y) + smoothstep(0.10, 0.0, vUv.y);
    float sideFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);

    vec3 tint = mix(uPrimaryColor, uAlertColor, uHalted);
    vec3 col = tint * (0.35 + hex * 0.95 + scan * 0.85 + edgeFresnel * 0.6 + topRim * 1.1);
    float alpha = (0.14 + hex * 0.34 + scan * 0.24 + topRim * 0.38) * sideFade * uActiveStrength;

    if (alpha < 0.015) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPartitionFirewallMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: PARTITION_FIREWALL_VERTEX_SHADER,
    fragmentShader: PARTITION_FIREWALL_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uActiveStrength: { value: 0.26 },
      uHalted: { value: 0.0 },
      uPrimaryColor: { value: new THREE.Color('#f59e0b') },
      uAlertColor: { value: new THREE.Color('#ef4444') }
    }
  });
  mat.userData.tvtCustomShader = 'PartitionFirewallGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 5. SlashingLightningGLSL
// Volumetric Byzantine equivocation double-sign crimson lightning & slashing
// energy ribbon linking quarantined obelisks to the Ziggurat Fraud-Proof anvil.
// ---------------------------------------------------------------------------

export const SLASHING_LIGHTNING_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uActive;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float arcEnv = sin(uv.x * 3.14159265);
    float jitter = (sin(uv.x * 26.0 + uTime * 16.0) + 0.5 * cos(uv.x * 48.0 - uTime * 22.0)) * 0.11 * arcEnv * uActive;
    pos.y += jitter;
    pos.x += jitter * 0.65;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const SLASHING_LIGHTNING_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uActive;

  varying vec2 vUv;

  void main() {
    float coreDist = abs(vUv.y - 0.5) * 2.0;
    float bolt = exp(-coreDist * coreDist * 9.0);
    float pulse = 0.65 + 0.35 * sin(vUv.x * 18.0 - uTime * 14.0);
    vec3 crimson = vec3(0.98, 0.20, 0.25);
    vec3 hotWhite = vec3(1.0, 0.88, 0.72);
    vec3 col = mix(crimson, hotWhite, smoothstep(0.65, 1.0, bolt) * pulse);
    float alpha = bolt * pulse * uActive;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(col * 1.45, clamp(alpha, 0.0, 0.95));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSlashingLightningMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: SLASHING_LIGHTNING_VERTEX_SHADER,
    fragmentShader: SLASHING_LIGHTNING_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uActive: { value: 1.0 }
    }
  });
  mat.userData.tvtCustomShader = 'SlashingLightningGLSL';
  return mat;
}
