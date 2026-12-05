import * as THREE from 'three';

// ---------------------------------------------------------------------------
// 1. EuroClearingGlassGLSL
// InstancedMesh-compatible Frankfurt Low-E curtain-wall shader for the 2x5
// European Bank Pavilions (planar UVs, subtle mullion grid, interior floor
// bands, night illumination, active role rim highlight).
// ---------------------------------------------------------------------------

const EURO_GLASS_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying vec3 vInstTint;

  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING
      mat4 worldMat = modelMatrix * instanceMatrix;
    #else
      mat4 worldMat = modelMatrix;
    #endif

    #ifdef USE_INSTANCING_COLOR
      vInstTint = instanceColor;
    #else
      vInstTint = vec3(0.11, 0.31, 0.85);
    #endif

    vec4 wp = worldMat * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(worldMat) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const EURO_GLASS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNightFactor;
  uniform vec3 uSunDir;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyHorizon;
  uniform sampler2D uCurtainMap;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying vec3 vInstTint;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    float NdotV = max(dot(N, V), 0.02);
    float diff = max(dot(N, L), 0.0);

    // Planar world-space curtain-wall grid (Rule 2 uniform texel density)
    vec2 facadeUv = abs(N.y) > 0.85 ? vWorldPos.xz * 0.65 : vec2((vWorldPos.x + vWorldPos.z) * 0.65, vWorldPos.y * 0.72);
    vec4 texSample = texture2D(uCurtainMap, facadeUv * 0.45);
    vec2 cell = fract(facadeUv);

    bool isMullion = cell.x < 0.055 || cell.x > 0.945 || cell.y < 0.065 || cell.y > 0.935;
    bool isRoof = N.y > 0.82;

    // Schlick Fresnel F0 = 0.08 for Low-E architectural solar glass
    float fresnel = 0.08 + 0.92 * pow(1.0 - NdotV, 4.0);
    vec3 R = reflect(-V, N);
    vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, pow(clamp(R.y * 0.5 + 0.5, 0.0, 1.0), 0.72));
    vec3 H = normalize(V + L);
    float sunSpec = pow(max(dot(N, H), 0.0), 72.0) * (1.0 - 0.55 * uNightFactor);

    vec3 col;
    if (isRoof) {
      vec3 silverCap = mix(vec3(0.80, 0.85, 0.92), vec3(0.14, 0.20, 0.32), uNightFactor);
      float capRim = smoothstep(0.35, 0.49, max(abs(fract(vUv.x) - 0.5), abs(fract(vUv.y) - 0.5)));
      col = silverCap * (0.62 + 0.52 * diff) + vInstTint * capRim * (0.48 + 0.52 * uNightFactor);
    } else if (isMullion) {
      vec3 mullionBase = mix(vec3(0.72, 0.78, 0.87), vec3(0.14, 0.20, 0.32), uNightFactor);
      col = mullionBase * (0.50 + 0.58 * diff) + skyRefl * 0.16;
    } else {
      // Interior banking floor depth wash + night warm-amber/cobalt office illumination
      float floorGlow = smoothstep(0.14, 0.86, cell.y);
      float pulse = 0.88 + 0.12 * sin(vWorldPos.y * 2.4 - uTime * 1.8);
      vec3 dayInterior = mix(vec3(0.28, 0.46, 0.78), vInstTint * 0.65 + vec3(0.22, 0.36, 0.62), 0.52) * (0.55 + 0.45 * floorGlow);
      vec3 nightInterior = (vec3(0.98, 0.80, 0.46) * 0.62 + vInstTint * 0.95) * floorGlow * pulse;
      vec3 interior = mix(dayInterior, nightInterior, uNightFactor) * (0.80 + 0.20 * texSample.r);

      col = mix(interior, skyRefl, clamp(fresnel * (0.76 - 0.38 * uNightFactor), 0.12, 0.78));
      col += vec3(1.0, 0.98, 0.94) * sunSpec * 0.85;
      col += vInstTint * pow(1.0 - NdotV, 3.0) * (0.30 + 0.55 * uNightFactor);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createEuroClearingGlassMaterial(curtainMap: THREE.Texture): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: EURO_GLASS_VERT,
    fragmentShader: EURO_GLASS_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uNightFactor: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uSkyZenith: { value: new THREE.Color('#acc9ee') },
      uSkyHorizon: { value: new THREE.Color('#e5eef9') },
      uCurtainMap: { value: curtainMap },
    },
  });
  mat.userData.tvtCustomShader = 'EuroClearingGlassGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 2. TipsPaymentArcGLSL
// Smooth directional ISO 20022 pacs.008 payment streams
// ---------------------------------------------------------------------------

const TIPS_ARC_VERT = /* glsl */ `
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

const TIPS_ARC_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uPulseDensity;
  uniform vec3 uBaseColor;
  uniform vec3 uPulseColor;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float rim = 1.0 - pow(1.0 - max(abs(dot(N, V)), 0.05), 2.2);

    float phase = fract(vUv.x * uPulseDensity - uTime * uSpeed);
    float packet = smoothstep(0.0, 0.55, phase) * smoothstep(1.0, 0.72, phase);
    float spark = pow(packet, 2.4);

    vec3 col = mix(uBaseColor * 0.85, uPulseColor * 1.45, packet);
    col += vec3(1.0, 0.98, 0.92) * spark * 0.55;

    float endFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
    float alpha = clamp((0.36 + packet * 0.64) * (0.55 + 0.45 * rim) * endFade * uOpacity, 0.05, 0.96);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface TipsPaymentArcOptions {
  readonly baseColorHex: string;
  readonly pulseColorHex: string;
  readonly speed?: number;
  readonly pulseDensity?: number;
  readonly opacity?: number;
}

export function createTipsPaymentArcMaterial(opts: TipsPaymentArcOptions): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: TIPS_ARC_VERT,
    fragmentShader: TIPS_ARC_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: opts.speed ?? 1.15 },
      uPulseDensity: { value: opts.pulseDensity ?? 2.6 },
      uBaseColor: { value: new THREE.Color(opts.baseColorHex) },
      uPulseColor: { value: new THREE.Color(opts.pulseColorHex) },
      uOpacity: { value: opts.opacity ?? 0.88 },
    },
  });
  mat.userData.tvtCustomShader = 'TipsPaymentArcGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. PromenadeLimestoneGLSL
// Frankfurt Euro-Corridor Jura limestone plaza with linear drainage/corridor
// inlays, grounded contact AO under 2x5 pavilions + ECB Vault + AML Bay,
// and exact post-tonemap horizon match with SkyAtmosphereDomeGLSL (Rule 2).
// ---------------------------------------------------------------------------

const PROMENADE_VERT = /* glsl */ `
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

const PROMENADE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNightFactor;
  uniform vec3 uSunDir;
  uniform vec3 uHorizonColor;
  uniform float uNettingActive;
  uniform sampler2D uStoneMap;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  float rectContactAo(vec2 p, vec2 center, vec2 halfExt, float feather) {
    vec2 d = abs(p - center) - halfExt;
    float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    return 1.0 - 0.36 * (1.0 - smoothstep(-0.1, feather, dist));
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunDir);
    float diff = max(dot(N, L), 0.0);

    vec3 stoneSample = texture2D(uStoneMap, xz * 0.22).rgb;
    vec3 dayStone = mix(vec3(0.86, 0.85, 0.81), stoneSample * 0.99, 0.68);
    vec3 nightStone = mix(vec3(0.055, 0.085, 0.155), stoneSample * 0.16, 0.52);
    vec3 stone = mix(dayStone, nightStone, uNightFactor);

    // Linear architectural corridor bands & recessed Euro-silver drainage grooves (ZERO circular rings!)
    float absX = abs(xz.x);
    float centerWalkway = 1.0 - smoothstep(2.15, 2.25, absX);
    float railGroove = smoothstep(0.07, 0.0, abs(absX - 2.22)) + smoothstep(0.05, 0.0, abs(absX - 3.95));
    float crossJoint = smoothstep(0.035, 0.0, abs(fract((xz.y + 1.4) / 2.8) - 0.5) - 0.485);

    vec3 inlayTint = mix(
      mix(vec3(0.14, 0.34, 0.80), vec3(0.86, 0.58, 0.12), uNettingActive),
      mix(vec3(0.28, 0.58, 1.0), vec3(0.98, 0.74, 0.22), uNettingActive),
      uNightFactor
    );

    float corridorFlow = 0.5 + 0.5 * sin(xz.y * 0.85 + uTime * 2.1);
    float spineLine = smoothstep(0.12, 0.0, absX) * step(-9.2, xz.y) * step(xz.y, 7.8);

    stone = mix(stone, stone * 0.94 + inlayTint * 0.08, centerWalkway);
    stone = mix(stone, inlayTint * (0.58 + 0.42 * uNightFactor), clamp(railGroove * 0.68, 0.0, 0.88));
    stone = mix(stone, inlayTint * (0.78 + 0.45 * corridorFlow), spineLine * (0.48 + 0.48 * uNightFactor));
    stone *= 1.0 - crossJoint * 0.085;

    // Grounded contact AO pockets beneath ECB Vault, 2x5 Pavilions, Collector Plinths, and AML Bay (Rule 4)
    float ao = rectContactAo(xz, vec2(0.0, -9.6), vec2(3.15, 2.15), 1.2);
    for (int i = 0; i < 5; i++) {
      float pz = -4.6 + float(i) * 2.8;
      ao *= rectContactAo(xz, vec2(-5.65, pz), vec2(1.06, 0.94), 0.70);
      ao *= rectContactAo(xz, vec2(5.65, pz), vec2(1.06, 0.94), 0.70);
    }
    ao *= rectContactAo(xz, vec2(8.95, 0.6), vec2(1.78, 2.08), 0.78);

    vec3 lit = stone * ao * (mix(0.68, 0.44, uNightFactor) + diff * mix(0.46, 0.26, uNightFactor));

    // Rule 2 seamless aerial-perspective mist blending 1:1 into SkyAtmosphereDomeGLSL uHorizonColor
    float dist = length(xz - vec2(0.0, -2.5));
    float haze = smoothstep(16.5, 54.0, dist);
    vec3 col = mix(lit, uHorizonColor, haze);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPromenadeLimestoneMaterial(stoneMap: THREE.Texture): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: PROMENADE_VERT,
    fragmentShader: PROMENADE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uNightFactor: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uHorizonColor: { value: new THREE.Color('#e5eef9') },
      uNettingActive: { value: 0 },
      uStoneMap: { value: stoneMap },
    },
  });
  mat.userData.tvtCustomShader = 'PromenadeLimestoneGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 4. SectionCutawayGLSL
// Monumental Crystalline ECB TIPS RTGS Vault architectural facade & cutaway
// shader: Brushed Euro-Silver pilasters, Champagne-Gold sovereign bands,
// recessed Royal-Cobalt double-skin curtain-wall bays, and golden poche bevel.
// ---------------------------------------------------------------------------

const CUTAWAY_VERT = /* glsl */ `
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

const CUTAWAY_FRAG = /* glsl */ `
  uniform vec4 uClipPlane;
  uniform float uCutEnabled;
  uniform float uNightFactor;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyHorizon;
  uniform vec3 uPocheColor;
  uniform vec3 uRimColor;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    float clipDist = dot(vWorldPos, uClipPlane.xyz) + uClipPlane.w;
    if (uCutEnabled > 0.5 && clipDist < 0.0) {
      discard;
    }

    vec3 N = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    float NdotV = max(dot(N, V), 0.02);
    float diff = max(dot(N, L), 0.0);
    float rimMask = uCutEnabled > 0.5 ? (1.0 - smoothstep(0.0, 0.24, clipDist)) : 0.0;

    vec3 col;
    if (!gl_FrontFacing && uCutEnabled > 0.5) {
      float hatch = 0.90 + 0.10 * sin((vWorldPos.x + vWorldPos.y) * 18.0);
      col = mix(uPocheColor * hatch, uRimColor * 1.38, rimMask * 0.94);
    } else {
      float yLocal = vWorldPos.y;
      bool isRoofOrSoffit = abs(N.y) > 0.78;
      float horizAxis = abs(N.z) >= abs(N.x) ? vWorldPos.x : (vWorldPos.z + 9.6);
      float bayCell = fract(horizAxis * 0.92 + 0.5);

      bool isCornerPier = abs(vWorldPos.x) > 2.18 && abs(vWorldPos.z + 9.6) > 1.32;
      bool isPier = isCornerPier || bayCell < 0.15 || bayCell > 0.85;
      bool isSpandrel =
        yLocal < 1.36 ||
        (yLocal > 3.55 && yLocal < 3.82) ||
        (yLocal > 5.86 && yLocal < 6.38) ||
        yLocal > 6.76;
      bool isGoldTrim =
        abs(yLocal - 1.36) < 0.055 ||
        abs(yLocal - 3.68) < 0.048 ||
        abs(yLocal - 5.92) < 0.055 ||
        abs(yLocal - 6.66) < 0.065;

      vec3 H = normalize(V + L);
      float spec = pow(max(dot(N, H), 0.0), 64.0);

      if (isGoldTrim && !isRoofOrSoffit) {
        vec3 goldBase = mix(vec3(0.85, 0.62, 0.14), vec3(0.98, 0.76, 0.24), uNightFactor);
        col = goldBase * (0.68 + 0.55 * diff) + vec3(1.0, 0.95, 0.78) * spec * 0.65;
      } else if (isRoofOrSoffit || isPier || isSpandrel) {
        // Brushed Euro-Silver & Limestone architectural piers with subtle vertical fluting
        float flute = 0.95 + 0.05 * sin(horizAxis * 26.0);
        vec3 silverDay = vec3(0.84, 0.88, 0.94) * flute;
        vec3 silverNight = vec3(0.16, 0.23, 0.36) * flute;
        vec3 frameCol = mix(silverDay, silverNight, uNightFactor);
        col = frameCol * (0.58 + 0.52 * diff) + vec3(0.90, 0.95, 1.0) * spec * 0.28;
      } else {
        // Crystalline Royal-Cobalt double-skin curtain-wall bays
        float subMullionX = smoothstep(0.035, 0.0, abs(fract(horizAxis * 2.76) - 0.5) - 0.465);
        float subMullionY = smoothstep(0.035, 0.0, abs(fract(yLocal * 1.35) - 0.5) - 0.465);
        float fineGrid = clamp(subMullionX + subMullionY, 0.0, 1.0);

        float diagA = smoothstep(0.038, 0.0, abs(fract((horizAxis + yLocal) * 0.68) - 0.5) - 0.46);
        float diagB = smoothstep(0.038, 0.0, abs(fract((horizAxis - yLocal) * 0.68) - 0.5) - 0.46);
        float diagrid = clamp(diagA + diagB, 0.0, 1.0);

        float fresnel = 0.12 + 0.88 * pow(1.0 - NdotV, 3.5);
        vec3 R = reflect(-V, N);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, pow(clamp(R.y * 0.5 + 0.5, 0.0, 1.0), 0.7));

        float treasuryPulse = 0.85 + 0.15 * sin(yLocal * 2.2 - uTime * 1.9);
        vec3 dayCobaltCore = mix(vec3(0.06, 0.20, 0.56), vec3(0.14, 0.38, 0.88), clamp((yLocal - 1.3) * 0.22, 0.0, 1.0));
        vec3 nightCobaltCore = (vec3(0.14, 0.42, 0.96) + vec3(0.96, 0.74, 0.28) * 0.35 * smoothstep(0.3, 0.9, fract(yLocal * 0.75))) * treasuryPulse;
        vec3 glassCore = mix(dayCobaltCore, nightCobaltCore, uNightFactor);

        vec3 glassLit = mix(glassCore, skyRefl, clamp(fresnel * (0.62 - 0.28 * uNightFactor), 0.10, 0.68));
        glassLit += vec3(1.0, 0.98, 0.94) * spec * 0.95;
        glassLit += vec3(0.22, 0.52, 1.0) * diagrid * (0.18 + 0.26 * uNightFactor);

        vec3 silverGrid = mix(vec3(0.76, 0.83, 0.92), vec3(0.28, 0.42, 0.66), uNightFactor);
        col = mix(glassLit, silverGrid, fineGrid * 0.72);
      }

      col = mix(col, uRimColor * 1.38, rimMask);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createVaultSectionCutawayMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: CUTAWAY_VERT,
    fragmentShader: CUTAWAY_FRAG,
    uniforms: {
      uClipPlane: { value: new THREE.Vector4(-0.42, -0.58, -0.70, -3.15) },
      uCutEnabled: { value: 0.0 },
      uNightFactor: { value: 0.0 },
      uTime: { value: 0.0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uSkyZenith: { value: new THREE.Color('#acc9ee') },
      uSkyHorizon: { value: new THREE.Color('#e5eef9') },
      uPocheColor: { value: new THREE.Color('#17253d') },
      uRimColor: { value: new THREE.Color('#f59e0b') },
    },
  });
  mat.userData.tvtCustomShader = 'SectionCutawayGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 5. AmlQuarantineCageGLSL
// Recessed Crimson RR04 4-Hop AML Quarantine Laser Containment Prism shader.
// ---------------------------------------------------------------------------

const AML_CAGE_VERT = /* glsl */ `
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

const AML_CAGE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uActive;
  uniform vec3 uAlertColor;
  uniform vec3 uIdleColor;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.2);

    float laserBars = smoothstep(0.84, 0.96, abs(sin(vWorldPos.y * 9.5 - uTime * (1.2 + uActive * 2.8))));
    float edgeFrame = smoothstep(0.42, 0.495, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
    float strobe = 0.78 + 0.22 * sin(uTime * 5.0);

    vec3 col = mix(uIdleColor, uAlertColor * strobe, uActive);
    col *= 0.75 + laserBars * 0.9 + edgeFrame * 1.1;

    float baseAlpha = mix(0.22, 0.56, uActive);
    float alpha = clamp((fresnel * 0.65 + laserBars * 0.35 + edgeFrame * 0.55) * baseAlpha, 0.06, 0.80);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createAmlQuarantineCageMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: AML_CAGE_VERT,
    fragmentShader: AML_CAGE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uActive: { value: 0.0 },
      uAlertColor: { value: new THREE.Color('#dc2626') },
      uIdleColor: { value: new THREE.Color('#475569') },
    },
  });
  mat.userData.tvtCustomShader = 'AmlQuarantineCageGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 6. SkyAtmosphereDomeGLSL
// Seamless Frankfurt Daylight / Night Audit atmospheric dome sharing exact
// post-tonemap uHorizonColor with PromenadeLimestoneGLSL (zero horizon seam).
// ---------------------------------------------------------------------------

const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vWorldPos;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform float uNightFactor;

  varying vec3 vWorldPos;

  void main() {
    vec3 ray = normalize(vWorldPos - cameraPosition);
    float elev = clamp(ray.y, 0.0, 1.0);
    vec3 col = mix(uHorizonColor, uZenithColor, pow(elev, 0.55));

    float sunAlign = max(dot(ray, normalize(uSunDir)), 0.0);
    float elevMask = smoothstep(0.04, 0.24, elev);
    vec3 halo = mix(vec3(1.0, 0.98, 0.92) * 0.14, vec3(0.18, 0.44, 0.96) * 0.18, uNightFactor);
    col += halo * pow(sunAlign, 16.0) * elevMask;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSkyAtmosphereDomeMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: SKY_DOME_VERT,
    fragmentShader: SKY_DOME_FRAG,
    uniforms: {
      uZenithColor: { value: new THREE.Color('#acc9ee') },
      uHorizonColor: { value: new THREE.Color('#e5eef9') },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uNightFactor: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'SkyAtmosphereDomeGLSL';
  return mat;
}
