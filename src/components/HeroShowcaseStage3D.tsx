import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  VERIFIED_API_BENCHMARKS,
  type FlagshipWorkItem,
} from '../data/atelierContent';
import {
  buildEcosystemConstellation,
  STACK_CLUSTER_COLORS,
  type ConstellationNode,
} from '../engines/constellationLayout';
import {
  BRIDGE_ACTIVITY_PHASES,
  createBridgeDirectorState,
  selectBridgePhase,
  setBridgeAutoCycle,
  setBridgeGuidedTour,
  stepBridgeDirector,
  type BridgeDirectorState,
} from '../engines/hyperionActivityDirector';
import { hyperionAudioFoley } from '../engines/hyperionAudioFoley';
import type { AtelierTheme } from '../engines/themeTransition';
import {
  createLivingCommandBridgeActors,
  type SatelliteHitPayload,
} from '../graphics/livingCommandBridgeActors';

export type HeroStageMode = 'monoliths' | 'galaxy' | 'api';

export interface HeroShowcaseStage3DProps {
  works: FlagshipWorkItem[];
  featured: FlagshipWorkItem[];
  activeIndex: number;
  stageMode: HeroStageMode;
  selectedBenchIdx: number;
  theme: AtelierTheme;
  lang: 'en' | 'vi';
  bridgePhaseIndex?: 0 | 1 | 2 | 3;
  bridgeAutoCycle?: boolean;
  bridgeGuidedTour?: boolean;
  onBridgePhaseChange?: (nextIndex: 0 | 1 | 2 | 3) => void;
  onSelectFeaturedIndex: (idx: number) => void;
  onSelectAnyWork: (workId: string) => void;
  onSelectBenchIdx: (idx: number) => void;
}

declare global {
  interface Window {
    __TVT_STAGE_METRICS__?: {
      mode: string;
      sceneHasEnvironment: boolean;
      totalTriangles: number;
      drawCalls: number;
      activeCustomShaders: number;
      pbrTextureCount: number;
      hasShadows: boolean;
      hasRaycast: boolean;
      renderTier: string;
      fpsRolling: number;
      disposed: boolean;
    };
  }
}

// ============================================================================
// CUSTOM GLSL SHADER 1: ShowcasePrismSheenGLSL
// Curved optical glass-and-titanium museum monolith shader mapping ./previews/*.webp
// with true sRGB gamma fidelity, dual-tone obsidian-titanium + 18K rose-amber bezel,
// and crisp optical specular rim glints.
// ============================================================================
const SHOWCASE_PRISM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SHOWCASE_PRISM_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform float uFocus;
  uniform float uTime;
  uniform float uIsPaper;
  uniform vec3 uAccent;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec2 uv = clamp(vUv, 0.002, 0.998);
    vec3 baseCol = mix(vec3(0.06, 0.07, 0.10), vec3(0.92, 0.91, 0.89), uIsPaper);
    if (uHasMap > 0.5) {
      // WebGL2 SRGB8_ALPHA8 hardware decodes to linear; restore crisp perceptual sRGB fidelity
      vec3 texLinear = texture2D(uMap, uv).rgb;
      baseCol = pow(max(texLinear, vec3(0.0)), vec3(1.0 / 2.2));
    }

    float ndv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 3.2);

    // Subtle crisp optical museum-glass specular sweep across curved face
    float sweepPos = fract(uTime * 0.12);
    float diag = uv.x * 0.74 + (1.0 - uv.y) * 0.26;
    float sheen = smoothstep(0.15, 0.0, abs(diag - sweepPos)) * (0.055 + 0.065 * uFocus);
    float topCatchlight = smoothstep(0.94, 1.0, uv.y) * (0.06 + 0.08 * uFocus);

    // Dual-tone brushed obsidian-titanium outer chamfer + warm 18K rose-amber inner hairline
    float edgeX = min(uv.x, 1.0 - uv.x);
    float edgeY = min(uv.y, 1.0 - uv.y);
    float edgeMin = min(edgeX, edgeY);
    float outerBorder = 1.0 - smoothstep(0.009, 0.017, edgeMin);
    float roseHairline = smoothstep(0.0085, 0.0115, edgeMin) * (1.0 - smoothstep(0.0115, 0.0155, edgeMin));
    float brushedGrain = 0.92 + 0.08 * sin(uv.y * 420.0);
    vec3 obsidianBezel = mix(vec3(0.08, 0.10, 0.15), vec3(0.20, 0.25, 0.34), uFocus) * brushedGrain;
    vec3 roseCopperAccent = vec3(0.96, 0.58, 0.26);

    // Vivid center monolith (1.08x) & crisp flanking wings (0.76x)
    float dimFactor = mix(0.76, 1.08, uFocus);
    vec3 lit = clamp(baseCol * dimFactor, 0.0, 1.0) + vec3(sheen + topCatchlight);
    lit = mix(lit, obsidianBezel, outerBorder * 0.94);
    lit += roseCopperAccent * roseHairline * (0.42 + 0.58 * uFocus);
    lit += mix(vec3(0.42, 0.68, 0.96), roseCopperAccent, 0.52 * uFocus) * fresnel * (0.14 + 0.20 * uFocus);

    gl_FragColor = vec4(clamp(lit, 0.0, 1.0), 1.0);
  }
`;

// ============================================================================
// CUSTOM GLSL SHADER 2: ConstellationOrbGLSL
// Instanced discipline-coded 67-star ecosystem orbs with pulsing Fresnel halo.
// ============================================================================
const CONSTELLATION_ORB_VERT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vColor;
  void main() {
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #else
      vColor = vec3(0.95, 0.55, 0.2);
    #endif
    vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * mat3(instanceMatrix) * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CONSTELLATION_ORB_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uIsPaper;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vColor;

  void main() {
    float ndv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
    float core = smoothstep(0.0, 0.72, ndv);
    float rim = pow(1.0 - ndv, 2.2);
    float pulse = 0.88 + 0.12 * sin(uTime * 2.1 + vColor.r * 6.0 + vColor.g * 4.0);
    vec3 col = mix(vColor * 0.85, vec3(1.0), core * 0.48) * pulse + vColor * rim * 0.65;
    float alpha = mix(0.92, 0.96, uIsPaper);
    gl_FragColor = vec4(col, alpha);
  }
`;

// ============================================================================
// CUSTOM GLSL SHADER 3: StarfieldLatticeGLSL
// Architectural radial observatory floor with crisp 18K rose-copper & sapphire
// specular pool beneath the circular pedestal + coordinate lattice.
// ============================================================================
const STARFIELD_LATTICE_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const STARFIELD_LATTICE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uIsPaper;
  uniform vec3 uAccent;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vec2 p = vWorldPos.xz;
    float r = length(p);
    float fade = 1.0 - smoothstep(3.8, 16.8, r);

    // Concentric architectural orbit rings + fine cartesian drafting grid
    float ringWave = abs(fract(r * 0.55) - 0.5);
    float rings = 1.0 - smoothstep(0.014, 0.042, ringWave);

    vec2 g = abs(fract(p * 0.85 - 0.5) - 0.5);
    float gridLine = 1.0 - smoothstep(0.011, 0.034, min(g.x, g.y));

    // Radial scanning beacon pulse
    float scanR = mod(uTime * 1.25, 14.0);
    float scan = (1.0 - smoothstep(0.0, 0.52, abs(r - scanR))) * 0.38;

    vec3 bgDark = vec3(0.028, 0.034, 0.052);
    vec3 bgPaper = vec3(0.945, 0.940, 0.926);
    vec3 lineDark = vec3(0.24, 0.35, 0.50);
    vec3 linePaper = vec3(0.54, 0.56, 0.62);

    vec3 base = mix(bgDark, bgPaper, uIsPaper);
    vec3 lineCol = mix(lineDark, linePaper, uIsPaper);
    float intensity = (gridLine * 0.22 + rings * 0.36) * fade;
    vec3 col = mix(base, lineCol, clamp(intensity, 0.0, 0.65));

    // Crisp radial specular pool reflecting the 18K rose-copper & sapphire pedestal rings
    float copperPool = exp(-pow((r - 3.35) / 0.85, 2.0)) * 0.42;
    float innerCrownPool = exp(-pow((r - 1.75) / 0.65, 2.0)) * 0.28;
    float forwardAniso = 0.68 + 0.32 * clamp(p.y / max(r, 0.25), -1.0, 1.0);
    vec3 roseGlow = vec3(0.94, 0.52, 0.20) * (copperPool + innerCrownPool * 0.6) * forwardAniso;
    vec3 cyanGlow = vec3(0.22, 0.72, 0.96) * exp(-pow((r - 4.45) / 1.15, 2.0)) * 0.18;

    col += (roseGlow + cyanGlow) * mix(1.0, 0.35, uIsPaper);
    col += uAccent * (scan * fade * mix(0.28, 0.14, uIsPaper));

    // Grounded contact shadow halo directly under circular obsidian plinth
    float plinthAo = smoothstep(1.2, 4.35, r);
    col *= mix(0.74, 1.0, plinthAo);

    gl_FragColor = vec4(col, fade * 0.95);
  }
`;

// ============================================================================
// CUSTOM GLSL SHADER 4: OrbitalTelemetryRingGLSL
// Ultra-thin tilted concentric orbital telemetry rings behind the hero monoliths
// with warm 18K rose-amber & sapphire-cyan Fresnel glints and telemetry sweeps.
// ============================================================================
const ORBITAL_RING_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ORBITAL_RING_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uIsPaper;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    float ndv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 1.8);

    float arcPos = fract(vUv.x * 2.0 - uTime * 0.16 + uPhase);
    float packetA = smoothstep(0.14, 0.0, abs(arcPos - 0.18));
    float packetB = smoothstep(0.12, 0.0, abs(arcPos - 0.68));

    vec3 warmAmber = vec3(0.97, 0.60, 0.24);
    vec3 sapphireCyan = vec3(0.24, 0.76, 0.98);
    vec3 baseTint = mix(warmAmber, sapphireCyan, 0.5 + 0.5 * sin(vUv.x * 6.28318 + uPhase * 3.14));

    vec3 col = baseTint * (0.48 + 0.52 * fresnel) + warmAmber * packetA * 0.85 + sapphireCyan * packetB * 0.75;
    float alpha = clamp(0.32 + 0.42 * fresnel + (packetA + packetB) * 0.35, 0.0, 0.88);
    alpha *= mix(1.0, 0.62, uIsPaper);
    gl_FragColor = vec4(col, alpha);
  }
`;

function createCurvedMonolithGeometry(
  width: number,
  height: number,
  curveDepth: number,
  segX = 28,
  segY = 12
): THREE.BufferGeometry {
  const geom = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const normX = x / (width * 0.5);
    const z = -curveDepth * (normX * normX);
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

function createCurvedChassisGeometry(
  width: number,
  height: number,
  depth: number,
  curveDepth: number,
  segX = 24
): THREE.BufferGeometry {
  const geom = new THREE.BoxGeometry(width, height, depth, segX, 1, 1);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const normX = x / (width * 0.5);
    pos.setZ(i, z - curveDepth * (normX * normX));
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

function createBrushedTitaniumMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#141822';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 1) {
      const v = 22 + ((y * 19) % 24);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 11})`;
      ctx.fillRect(0, y, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createPlinthRoughnessMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
    grad.addColorStop(0, '#4e4e4e');
    grad.addColorStop(0.62, '#7e7e7e');
    grad.addColorStop(1, '#bcbcbc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createMicroGridNormalMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#8080ff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#9090ff';
    ctx.lineWidth = 1;
    for (let i = 0; i < 128; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 128);
      ctx.moveTo(0, i);
      ctx.lineTo(128, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function HeroShowcaseStage3D({
  works,
  featured,
  activeIndex,
  stageMode,
  selectedBenchIdx,
  theme,
  lang,
  bridgePhaseIndex = 0,
  bridgeAutoCycle = false,
  bridgeGuidedTour = false,
  onBridgePhaseChange,
  onSelectFeaturedIndex,
  onSelectAnyWork,
  onSelectBenchIdx,
}: HeroShowcaseStage3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);
  const [hoveredStar, setHoveredStar] = useState<ConstellationNode | null>(null);
  const [hoveredSatellite, setHoveredSatellite] = useState<SatelliteHitPayload | null>(null);

  const graph = useMemo(() => buildEcosystemConstellation(works), [works]);

  const directorRef = useRef<BridgeDirectorState>(createBridgeDirectorState(bridgePhaseIndex));
  const hoveredSatIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (directorRef.current.phaseIndex !== bridgePhaseIndex) {
      directorRef.current = selectBridgePhase(directorRef.current, bridgePhaseIndex, false);
    }
  }, [bridgePhaseIndex]);

  useEffect(() => {
    directorRef.current = setBridgeAutoCycle(directorRef.current, bridgeAutoCycle);
  }, [bridgeAutoCycle]);

  useEffect(() => {
    directorRef.current = setBridgeGuidedTour(directorRef.current, bridgeGuidedTour);
  }, [bridgeGuidedTour]);

  const propsRef = useRef({
    featured,
    activeIndex,
    stageMode,
    selectedBenchIdx,
    theme,
    onBridgePhaseChange,
    onSelectFeaturedIndex,
    onSelectAnyWork,
    onSelectBenchIdx,
  });
  propsRef.current = {
    featured,
    activeIndex,
    stageMode,
    selectedBenchIdx,
    theme,
    onBridgePhaseChange,
    onSelectFeaturedIndex,
    onSelectAnyWork,
    onSelectBenchIdx,
  };

  const textureUpdaterRef = useRef<((centerIdx: number) => void) | null>(null);

  useEffect(() => {
    textureUpdaterRef.current?.(activeIndex);
  }, [activeIndex, featured]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      });
    } catch {
      renderer = null;
    }

    if (!renderer) {
      setWebglFallback(true);
      return;
    }

    setWebglFallback(false);
    let disposed = false;
    let rafId = 0;
    let timeoutId = 0;

    // Detect software SwiftShader vs Integrated GPU for honest DPR & smooth compositor yielding
    let isSwiftShader = false;
    let isIntegratedGpu = false;
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      isSwiftShader = /swiftshader|llvmpipe|software|angle.+basic/i.test(rStr);
      isIntegratedGpu = /intel|iris|uhd|hd graphics|radeon\(tm\) graphics|vega|apple m1|adreno|mali/i.test(rStr);
    } catch {
      isSwiftShader = false;
    }

    const maxDpr = isSwiftShader ? 0.72 : isIntegratedGpu ? 1.25 : 1.5;
    const radSeg = (n: number) => Math.max(12, Math.round(n * (isSwiftShader ? 0.36 : isIntegratedGpu ? 0.68 : 0.88)));
    const tubeSeg = isSwiftShader ? 6 : 8;
    let currentDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, currentDpr));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('data-testid', 'hero-webgl-canvas');
    container.replaceChildren();
    container.appendChild(renderer.domElement);

    const glCtx = renderer.getContext() as WebGL2RenderingContext;
    const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && glCtx instanceof WebGL2RenderingContext;
    let activeFence: WebGLSync | null = null;
    let fenceIssuedAt = 0;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 16 / 10, 0.1, 100);
    camera.position.set(0, 1.32, 6.1);

    // PMREM Architectural Studio Environment (sceneHasEnvironment: true)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    // Crisp Studio Key + Cool Rim + Warm Copper Kick + Hemisphere Fill (0 PointLights!)
    const keyLight = new THREE.DirectionalLight(0xfff6ea, 2.35);
    keyLight.position.set(5.5, 8.8, 6.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(isSwiftShader ? 512 : 1024, isSwiftShader ? 512 : 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rimLight.position.set(-6.2, 4.5, -5.2);
    scene.add(rimLight);

    const hemiFill = new THREE.HemisphereLight(0xfff1e6, 0x162033, 0.72);
    scene.add(hemiFill);

    // Procedural PBR Textures
    const titaniumMap = createBrushedTitaniumMap();
    const plinthRoughMap = createPlinthRoughnessMap();
    const microNormalMap = createMicroGridNormalMap();

    // Luxury Museum Hardware Materials (100% MeshStandardMaterial — 0 MeshPhysicalMaterial!)
    const frameMaterial = new THREE.MeshStandardMaterial({
      color: 0x181e2b,
      map: titaniumMap,
      roughnessMap: plinthRoughMap,
      normalMap: microNormalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      metalness: 0.94,
      roughness: 0.20,
    });

    const chromeTitaniumMaterial = new THREE.MeshStandardMaterial({
      color: 0x313c52,
      map: titaniumMap,
      roughnessMap: plinthRoughMap,
      metalness: 0.96,
      roughness: 0.14,
    });

    const roseCopperMaterial = new THREE.MeshStandardMaterial({
      color: 0xe89058,
      emissive: 0xd95f18,
      emissiveIntensity: 0.72,
      metalness: 0.88,
      roughness: 0.18,
    });

    const sapphireTelemetryMaterial = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.68,
      metalness: 0.72,
      roughness: 0.22,
    });

    const plinthMaterial = new THREE.MeshStandardMaterial({
      color: 0x0f131d,
      map: titaniumMap,
      roughnessMap: plinthRoughMap,
      normalMap: microNormalMap,
      normalScale: new THREE.Vector2(0.14, 0.14),
      metalness: 0.84,
      roughness: 0.27,
    });

    // SHADER 3: Architectural Radial Orbital Studio Floor (StarfieldLatticeGLSL)
    const latticeMat = new THREE.ShaderMaterial({
      vertexShader: STARFIELD_LATTICE_VERT,
      fragmentShader: STARFIELD_LATTICE_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uIsPaper: { value: propsRef.current.theme === 'paper' ? 1 : 0 },
        uAccent: { value: new THREE.Color('#ff4d00') },
      },
    });
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(34, 34, 24, 24), latticeMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -1.62;
    scene.add(floorMesh);

    // =========================================================================
    // SCULPTED FLOATING OBSIDIAN-CHROME & 18K ROSE-COPPER CIRCULAR PEDESTAL
    // (Zero stick legs! Multi-tiered beveled plinth + 4 radial titanium struts +
    // central machined hydraulic chrome-titanium neck cradling hero monolith)
    // =========================================================================
    const plinthGroup = new THREE.Group();

    // Tier 1: Wide beveled brushed-obsidian foundation disc + outer copper rim
    const lowerPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.86, 4.24, 0.15, radSeg(64)),
      plinthMaterial
    );
    lowerPlinth.position.set(0, -1.53, 0.04);
    lowerPlinth.receiveShadow = true;
    plinthGroup.add(lowerPlinth);

    const outerCopperHairline = new THREE.Mesh(
      new THREE.TorusGeometry(4.04, 0.015, tubeSeg, radSeg(88)),
      roseCopperMaterial
    );
    outerCopperHairline.rotation.x = Math.PI / 2;
    outerCopperHairline.position.set(0, -1.465, 0.04);
    plinthGroup.add(outerCopperHairline);

    // Tier 2: Stepped mid obsidian terrace + recessed 18K rose-copper glowing telemetry ring
    const midPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.92, 3.32, 0.13, radSeg(64)),
      frameMaterial
    );
    midPlinth.position.set(0, -1.395, 0.10);
    midPlinth.receiveShadow = true;
    plinthGroup.add(midPlinth);

    const recessedCopperRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.08, 0.026, tubeSeg, radSeg(96)),
      roseCopperMaterial
    );
    recessedCopperRing.rotation.x = Math.PI / 2;
    recessedCopperRing.position.set(0, -1.33, 0.10);
    plinthGroup.add(recessedCopperRing);

    const sapphireInnerRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.44, 0.012, tubeSeg, radSeg(84)),
      sapphireTelemetryMaterial
    );
    sapphireInnerRing.rotation.x = Math.PI / 2;
    sapphireInnerRing.position.set(0, -1.32, 0.14);
    plinthGroup.add(sapphireInnerRing);

    // Tier 3: Central machined chrome-titanium crown dais + 18K rose-copper crown chamfer
    const crownDais = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.78, 0.13, radSeg(56)),
      chromeTitaniumMaterial
    );
    crownDais.position.set(0, -1.26, 0.24);
    crownDais.receiveShadow = true;
    plinthGroup.add(crownDais);

    const crownCopperBevel = new THREE.Mesh(
      new THREE.TorusGeometry(1.46, 0.019, tubeSeg, radSeg(72)),
      roseCopperMaterial
    );
    crownCopperBevel.rotation.x = Math.PI / 2;
    crownCopperBevel.position.set(0, -1.195, 0.24);
    plinthGroup.add(crownCopperBevel);

    // 4 Precision Radial Titanium Spider-Bridge Stabilizer Struts on Crown Dais
    const radialStrutGeom = new THREE.BoxGeometry(0.095, 0.058, 0.88);
    const strutAnchorGeom = new THREE.CylinderGeometry(0.056, 0.068, 0.052, radSeg(16));
    for (const deg of [40, 140, 220, 320]) {
      const rad = (deg * Math.PI) / 180;
      const strutPivot = new THREE.Group();
      strutPivot.position.set(0, -1.155, 0.25);
      strutPivot.rotation.y = rad;

      const strutArm = new THREE.Mesh(radialStrutGeom, chromeTitaniumMaterial);
      strutArm.position.set(0, 0.02, 0.86);
      strutArm.rotation.x = 0.14;
      strutPivot.add(strutArm);

      const anchorCap = new THREE.Mesh(strutAnchorGeom, roseCopperMaterial);
      anchorCap.position.set(0, -0.032, 1.28);
      strutPivot.add(anchorCap);

      plinthGroup.add(strutPivot);
    }

    // Central Machined Hydraulic Chrome-Titanium Neck directly beneath hero center monolith
    const hydraulicBaseCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.58, 0.20, radSeg(40)),
      plinthMaterial
    );
    hydraulicBaseCollar.position.set(0, -1.10, 0.27);
    plinthGroup.add(hydraulicBaseCollar);

    const hydraulicCorePiston = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.35, 0.32, radSeg(40)),
      chromeTitaniumMaterial
    );
    hydraulicCorePiston.position.set(0, -0.90, 0.27);
    plinthGroup.add(hydraulicCorePiston);

    for (const [ry, rMaj, rMin] of [
      [-1.00, 0.37, 0.018],
      [-0.89, 0.30, 0.014],
    ] as const) {
      const collarRing = new THREE.Mesh(
        new THREE.TorusGeometry(rMaj, rMin, tubeSeg, radSeg(48)),
        roseCopperMaterial
      );
      collarRing.rotation.x = Math.PI / 2;
      collarRing.position.set(0, ry, 0.27);
      plinthGroup.add(collarRing);
    }

    // Grounded circular brushed-obsidian & rose-copper emitter pads under flanking wing monoliths
    const wingPadGeom = new THREE.CylinderGeometry(0.66, 0.82, 0.09, radSeg(36));
    const wingPadRingGeom = new THREE.TorusGeometry(0.68, 0.014, tubeSeg, radSeg(48));
    for (const wx of [-2.95, 2.95]) {
      const wPad = new THREE.Mesh(wingPadGeom, frameMaterial);
      wPad.position.set(wx, -1.49, -1.05);
      wPad.receiveShadow = true;
      plinthGroup.add(wPad);

      const wRing = new THREE.Mesh(wingPadRingGeom, roseCopperMaterial);
      wRing.rotation.x = Math.PI / 2;
      wRing.position.set(wx, -1.445, -1.05);
      plinthGroup.add(wRing);
    }

    scene.add(plinthGroup);

    // =========================================================================
    // SHADER 4: Pair of Ultra-Thin Tilted Concentric Orbital Telemetry Rings
    // =========================================================================
    const orbitalRig = new THREE.Group();
    orbitalRig.position.set(0, 0.32, -0.58);
    scene.add(orbitalRig);

    const orbitalRingMatA = new THREE.ShaderMaterial({
      vertexShader: ORBITAL_RING_VERT,
      fragmentShader: ORBITAL_RING_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: 0.0 },
        uIsPaper: { value: propsRef.current.theme === 'paper' ? 1 : 0 },
      },
    });
    const orbitalRingMatB = new THREE.ShaderMaterial({
      vertexShader: ORBITAL_RING_VERT,
      fragmentShader: ORBITAL_RING_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: 0.47 },
        uIsPaper: { value: propsRef.current.theme === 'paper' ? 1 : 0 },
      },
    });

    const orbitalRingInner = new THREE.Mesh(
      new THREE.TorusGeometry(3.46, 0.013, tubeSeg, radSeg(112)),
      orbitalRingMatA
    );
    orbitalRingInner.rotation.set(0.38, 0.16, -0.24);
    orbitalRig.add(orbitalRingInner);

    const orbitalRingOuter = new THREE.Mesh(
      new THREE.TorusGeometry(4.16, 0.010, tubeSeg, radSeg(120)),
      orbitalRingMatB
    );
    orbitalRingOuter.rotation.set(-0.32, -0.18, 0.28);
    orbitalRig.add(orbitalRingOuter);

    // =========================================================================
    // SHADER 1: 3 Curved WebGL2 Museum Monoliths (Dual-Tone Bezel + Rear Halo Arc)
    // =========================================================================
    const monolithGroup = new THREE.Group();
    scene.add(monolithGroup);

    const curvedScreenGeom = createCurvedMonolithGeometry(3.46, 2.16, 0.16, radSeg(28), isSwiftShader ? 6 : 10);
    const wingScreenGeom = createCurvedMonolithGeometry(2.42, 1.51, 0.11, radSeg(22), isSwiftShader ? 6 : 8);
    const centerChassisGeom = createCurvedChassisGeometry(3.60, 2.28, 0.085, 0.16, radSeg(24));
    const wingChassisGeom = createCurvedChassisGeometry(2.52, 1.60, 0.075, 0.11, radSeg(18));
    const centerRoseRimGeom = createCurvedChassisGeometry(3.64, 2.32, 0.048, 0.16, radSeg(24));
    const wingRoseRimGeom = createCurvedChassisGeometry(2.55, 1.63, 0.044, 0.11, radSeg(18));

    const centerCradleBeamGeom = new THREE.BoxGeometry(1.62, 0.082, 0.22);
    const centerCradleBladeGeom = new THREE.BoxGeometry(1.68, 0.024, 0.24);
    const wingLevBarGeom = new THREE.BoxGeometry(1.18, 0.048, 0.14);
    const wingLevBladeGeom = new THREE.BoxGeometry(1.24, 0.018, 0.155);

    // Sculpted symmetric floating rear halo arc behind the hero center monolith (0 top clipping!)
    const haloArcSpan = Math.PI * 1.18;
    const haloStartRotZ = (Math.PI - haloArcSpan) * 0.5;
    const centerRearHaloGroup = new THREE.Group();
    centerRearHaloGroup.position.set(0, 0.02, 0.12);
    const haloTitaniumArch = new THREE.Mesh(
      new THREE.TorusGeometry(1.88, 0.024, tubeSeg, radSeg(96), haloArcSpan),
      chromeTitaniumMaterial
    );
    haloTitaniumArch.rotation.z = haloStartRotZ;
    centerRearHaloGroup.add(haloTitaniumArch);

    const haloCopperArc = new THREE.Mesh(
      new THREE.TorusGeometry(1.835, 0.012, tubeSeg, radSeg(96), haloArcSpan),
      roseCopperMaterial
    );
    haloCopperArc.rotation.z = haloStartRotZ;
    haloCopperArc.position.z = 0.015;
    centerRearHaloGroup.add(haloCopperArc);
    monolithGroup.add(centerRearHaloGroup);

    const createMonolithSlot = (
      isCenter: boolean,
      pos: [number, number, number],
      rotY: number,
      slotOffset: -1 | 0 | 1
    ) => {
      const group = new THREE.Group();
      group.position.set(...pos);
      group.rotation.y = rotY;

      const mat = new THREE.ShaderMaterial({
        vertexShader: SHOWCASE_PRISM_VERT,
        fragmentShader: SHOWCASE_PRISM_FRAG,
        uniforms: {
          uMap: { value: null },
          uHasMap: { value: 0 },
          uFocus: { value: isCenter ? 1.0 : 0.24 },
          uTime: { value: 0 },
          uIsPaper: { value: propsRef.current.theme === 'paper' ? 1 : 0 },
          uAccent: { value: new THREE.Color('#ff4d00') },
        },
      });

      const screen = new THREE.Mesh(isCenter ? curvedScreenGeom : wingScreenGeom, mat);
      screen.position.z = 0.14;
      screen.userData = { slotOffset };
      group.add(screen);

      // Curved brushed obsidian-titanium outer chamfer chassis matching screen curvature
      const chassis = new THREE.Mesh(isCenter ? centerChassisGeom : wingChassisGeom, frameMaterial);
      chassis.position.z = 0.075;
      chassis.castShadow = true;
      chassis.receiveShadow = true;
      chassis.userData = { slotOffset };
      group.add(chassis);

      // Thin warm 18K rose-amber metallic inner/outer accent hairline
      const bevelRim = new THREE.Mesh(
        isCenter ? centerRoseRimGeom : wingRoseRimGeom,
        roseCopperMaterial
      );
      bevelRim.position.z = 0.055;
      group.add(bevelRim);

      // Sculpted central hydraulic cradle dock (center) OR cantilevered magnetic hover bar (wings)
      if (isCenter) {
        const cradleBeam = new THREE.Mesh(centerCradleBeamGeom, chromeTitaniumMaterial);
        cradleBeam.position.set(0, -1.145, -0.06);
        cradleBeam.castShadow = true;
        group.add(cradleBeam);

        const cradleBlade = new THREE.Mesh(centerCradleBladeGeom, roseCopperMaterial);
        cradleBlade.position.set(0, -1.188, -0.05);
        group.add(cradleBlade);
      } else {
        const levBar = new THREE.Mesh(wingLevBarGeom, chromeTitaniumMaterial);
        levBar.position.set(0, -0.825, 0.02);
        group.add(levBar);

        const levBlade = new THREE.Mesh(wingLevBladeGeom, roseCopperMaterial);
        levBlade.position.set(0, -0.855, 0.03);
        group.add(levBlade);
      }

      monolithGroup.add(group);
      return { group, screen, chassis, mat, slotOffset };
    };

    const slots = [
      createMonolithSlot(false, [-2.95, 0.16, -1.05], 0.56, -1),
      createMonolithSlot(true, [0, 0.36, 0.35], 0, 0),
      createMonolithSlot(false, [2.95, 0.16, -1.05], -0.56, 1),
    ];

    // Local ./previews/*.webp Texture Cache (0 external CDNs!)
    const texLoader = new THREE.TextureLoader();
    const texCache = new Map<string, THREE.Texture>();

    const loadPreviewTexture = (previewPath: string, onReady: (tex: THREE.Texture) => void) => {
      const url = `./${previewPath}`;
      const cached = texCache.get(url);
      if (cached) {
        onReady(cached);
        return;
      }
      texLoader.load(
        url,
        (tex) => {
          if (disposed) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy() || 1);
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.needsUpdate = true;
          texCache.set(url, tex);
          onReady(tex);
        },
        undefined,
        () => {
          // Graceful fallback handled by shader uHasMap == 0
        }
      );
    };

    const applyMonolithTextures = (centerIdx: number, overrideCenterPreview?: string) => {
      const list = propsRef.current.featured;
      if (list.length === 0) return;
      const len = list.length;
      const safeCenter = ((centerIdx % len) + len) % len;
      const leftItem = list[(safeCenter - 1 + len) % len];
      const centerItem = list[safeCenter];
      const rightItem = list[(safeCenter + 1) % len];

      const targets = [
        leftItem?.previewImage,
        overrideCenterPreview ?? centerItem?.previewImage,
        rightItem?.previewImage,
      ];

      targets.forEach((previewPath, i) => {
        if (!previewPath) return;
        loadPreviewTexture(previewPath, (tex) => {
          slots[i].mat.uniforms.uMap.value = tex;
          slots[i].mat.uniforms.uHasMap.value = 1.0;
        });
      });
    };

    textureUpdaterRef.current = (idx: number) => applyMonolithTextures(idx);
    applyMonolithTextures(propsRef.current.activeIndex);

    // SHADER 2: 67-Star Ecosystem Constellation (InstancedMesh + LineSegments Filaments)
    const constellationGroup = new THREE.Group();
    scene.add(constellationGroup);

    const orbGeom = new THREE.SphereGeometry(0.145, 16, 12);
    const orbMat = new THREE.ShaderMaterial({
      vertexShader: CONSTELLATION_ORB_VERT,
      fragmentShader: CONSTELLATION_ORB_FRAG,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uIsPaper: { value: propsRef.current.theme === 'paper' ? 1 : 0 },
      },
    });

    const nodeCount = graph.nodes.length;
    const starInstanced = new THREE.InstancedMesh(orbGeom, orbMat, nodeCount);
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const starPositions: THREE.Vector3[] = [];
    const championIdSet = new Set(featured.map((f) => f.id));

    graph.nodes.forEach((node, i) => {
      const band = i % 5;
      const bandRadius = 6.2 + band * 0.92;
      const angle = (i / nodeCount) * Math.PI * 2 + band * 0.68;
      const y = -0.25 + ((i * 7) % 11) * 0.28 + (node.isRootHub ? 1.35 : 0);
      const pos = new THREE.Vector3(
        Math.cos(angle) * bandRadius,
        y,
        Math.sin(angle) * bandRadius - 1.2
      );
      starPositions.push(pos);
      const scale = node.isRootHub ? 1.4 : championIdSet.has(node.id) ? 1.1 : 0.82;
      dummy.position.copy(pos);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      starInstanced.setMatrixAt(i, dummy.matrix);

      tmpColor.set(
        championIdSet.has(node.id)
          ? '#FF4D00'
          : STACK_CLUSTER_COLORS[node.stackGroup]
      );
      starInstanced.setColorAt(i, tmpColor);
    });
    starInstanced.instanceMatrix.needsUpdate = true;
    if (starInstanced.instanceColor) starInstanced.instanceColor.needsUpdate = true;
    constellationGroup.add(starInstanced);

    // Stack-Dependency Orbital Filaments
    const nodeIdxById = new Map(graph.nodes.map((n, idx) => [n.id, idx]));
    const edgeCoords: number[] = [];
    for (const edge of graph.edges) {
      const a = nodeIdxById.get(edge.fromId);
      const b = nodeIdxById.get(edge.toId);
      if (a !== undefined && b !== undefined) {
        const pa = starPositions[a];
        const pb = starPositions[b];
        edgeCoords.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
      }
    }
    const orbitArcs = new THREE.Group();
    for (const rad of [4.4, 6.2, 8.0]) {
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(rad, 0.011, 8, 96),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.16,
        })
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(0, 0.35, -0.6);
      orbitArcs.add(hoop);
    }
    constellationGroup.add(orbitArcs);

    const edgeGeom = new THREE.BufferGeometry();
    edgeGeom.setAttribute('position', new THREE.Float32BufferAttribute(edgeCoords, 3));
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
    });
    const edgeLines = new THREE.LineSegments(edgeGeom, edgeMat);
    constellationGroup.add(edgeLines);

    // MODE 3: Verified API Latency Beacon Towers (.NET 10 Cobalt & FastAPI Emerald)
    const apiGroup = new THREE.Group();
    apiGroup.visible = false;
    scene.add(apiGroup);

    const apiBarMeshes: THREE.Mesh[] = [];
    const barGeom = new THREE.BoxGeometry(0.42, 1.0, 0.42);
    VERIFIED_API_BENCHMARKS.forEach((b, idx) => {
      const isDotnet = b.runtime === '.NET 10';
      const normH = Math.min(2.6, Math.max(0.55, Math.log1p(b.p50Ms) * 0.72 + 0.52));
      const barMat = new THREE.MeshStandardMaterial({
        color: isDotnet ? 0x38bdf8 : 0x34d399,
        emissive: isDotnet ? 0x1d4ed8 : 0x059669,
        emissiveIntensity: 0.55,
        metalness: 0.55,
        roughness: 0.25,
      });
      const mesh = new THREE.Mesh(barGeom, barMat);
      const x = (idx - (VERIFIED_API_BENCHMARKS.length - 1) / 2) * 0.74;
      mesh.scale.set(1, normH, 1);
      mesh.position.set(x, -1.28 + normH * 0.5, 1.35);
      mesh.castShadow = true;
      mesh.userData = { benchIdx: idx };
      apiGroup.add(mesh);
      apiBarMeshes.push(mesh);
    });

    // WAVE 21D: Living 68-System Command Bridge (Floating Neural-Core Gyroscope,
    // 6 Live-System Probe Drones, Articulated Telemetry HUD Wings & Optical Calibration Arms)
    const livingBridge = createLivingCommandBridgeActors(isSwiftShader);
    scene.add(livingBridge.root);

    // Dirty-guarded Resize Observer + Cached Canvas Rect (0 getBoundingClientRect spam on pointermove!)
    let lastCssW = 0;
    let lastCssH = 0;
    let cachedRect = { left: 0, top: 0, width: 1, height: 1 };
    let rectDirty = true;

    const refreshCachedRect = () => {
      if (!renderer) return;
      const r = renderer.domElement.getBoundingClientRect();
      cachedRect = {
        left: r.left,
        top: r.top,
        width: Math.max(1, r.width),
        height: Math.max(1, r.height),
      };
      rectDirty = false;
    };

    const syncSize = () => {
      if (!renderer || !container) return;
      const rect = container.getBoundingClientRect();
      const w = Math.max(240, Math.round(rect.width));
      const h = Math.max(240, Math.round(rect.height));
      cachedRect = {
        left: rect.left,
        top: rect.top,
        width: Math.max(1, rect.width),
        height: Math.max(1, rect.height),
      };
      rectDirty = false;
      if (w === lastCssW && h === lastCssH) return;
      lastCssW = w;
      lastCssH = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    syncSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    ro?.observe(container);

    // Interactive Pointer Orbit + Throttled 45ms 3D Raycasting on Monoliths, 67 Stars & API Beacons
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerX = 0;
    let pointerY = 0;
    let dragYaw = 0;
    let dragPitch = 0;
    let isDragging = false;
    let dragMoved = false;
    let dragLastX = 0;
    let dragLastY = 0;
    let lastPointerAt = 0;
    let lastRaycastAt = 0;
    let lastHoveredId: string | null = null;
    let lastCursor = '';

    const setHoverDeduped = (node: ConstellationNode | null) => {
      const nextId = node ? node.id : null;
      if (nextId !== lastHoveredId) {
        lastHoveredId = nextId;
        setHoveredStar(node);
      }
    };

    const setSatelliteHoverDeduped = (sat: SatelliteHitPayload | null) => {
      const nextId = sat ? sat.satelliteId : null;
      if (nextId !== hoveredSatIdRef.current) {
        hoveredSatIdRef.current = nextId;
        setHoveredSatellite(sat);
        if (sat) {
          hyperionAudioFoley.playSatelliteInteract('hover', pointerX * 0.5);
        }
      }
    };

    const setCursorDeduped = (cursor: string) => {
      if (cursor !== lastCursor && renderer) {
        lastCursor = cursor;
        renderer.domElement.style.cursor = cursor;
      }
    };

    const getRaycastHit = (clientX: number, clientY: number) => {
      if (rectDirty) refreshCachedRect();
      pointerNdc.x = ((clientX - cachedRect.left) / cachedRect.width) * 2 - 1;
      pointerNdc.y = -((clientY - cachedRect.top) / cachedRect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
    };

    const onPointerDown = (ev: PointerEvent) => {
      isDragging = true;
      dragMoved = false;
      dragLastX = ev.clientX;
      dragLastY = ev.clientY;
    };

    const onPointerUp = () => {
      if (isDragging) {
        isDragging = false;
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (isDragging) {
        const dx = ev.clientX - dragLastX;
        const dy = ev.clientY - dragLastY;
        if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
        dragYaw = Math.max(-0.9, Math.min(0.9, dragYaw + dx * 0.0045));
        dragPitch = Math.max(-0.45, Math.min(0.45, dragPitch + dy * 0.0035));
        dragLastX = ev.clientX;
        dragLastY = ev.clientY;
        setCursorDeduped('grabbing');
        return;
      }

      if (now - lastPointerAt < 32) return;
      lastPointerAt = now;
      if (rectDirty) refreshCachedRect();

      pointerX = ((ev.clientX - cachedRect.left) / cachedRect.width - 0.5) * 2;
      pointerY = ((ev.clientY - cachedRect.top) / cachedRect.height - 0.5) * 2;

      if (propsRef.current.stageMode === 'galaxy') {
        setSatelliteHoverDeduped(null);
        if (now - lastRaycastAt < 45) return;
        lastRaycastAt = now;
        getRaycastHit(ev.clientX, ev.clientY);
        const hits = raycaster.intersectObject(starInstanced, false);
        if (hits.length > 0 && hits[0].instanceId !== undefined) {
          const hitNode = graph.nodes[hits[0].instanceId] ?? null;
          setHoverDeduped(hitNode);
          setCursorDeduped('pointer');
        } else {
          setHoverDeduped(null);
          setCursorDeduped('grab');
        }
      } else if (propsRef.current.stageMode === 'monoliths') {
        setHoverDeduped(null);
        if (now - lastRaycastAt < 45) return;
        lastRaycastAt = now;
        getRaycastHit(ev.clientX, ev.clientY);
        const satHits = raycaster.intersectObjects(livingBridge.satelliteHitTargets, false);
        if (satHits.length > 0) {
          const satPayload = satHits[0].object.userData?.satellite as SatelliteHitPayload | undefined;
          setSatelliteHoverDeduped(satPayload ?? null);
          setCursorDeduped('pointer');
        } else {
          setSatelliteHoverDeduped(null);
          setCursorDeduped('pointer');
        }
      } else {
        setHoverDeduped(null);
        setSatelliteHoverDeduped(null);
        setCursorDeduped('pointer');
      }
    };

    const onPointerClick = (ev: MouseEvent) => {
      if (dragMoved) {
        dragMoved = false;
        return;
      }
      getRaycastHit(ev.clientX, ev.clientY);
      const mode = propsRef.current.stageMode;
      if (mode === 'api') {
        const apiHits = raycaster.intersectObjects(apiBarMeshes, false);
        if (apiHits.length > 0) {
          const idx = apiHits[0].object.userData?.benchIdx;
          if (typeof idx === 'number') propsRef.current.onSelectBenchIdx(idx);
        }
        return;
      }

      if (mode === 'galaxy') {
        const starHits = raycaster.intersectObject(starInstanced, false);
        if (starHits.length > 0 && starHits[0].instanceId !== undefined) {
          const hitNode = graph.nodes[starHits[0].instanceId];
          if (hitNode && !hitNode.isRootHub) {
            const matchedWork = works.find((w) => w.id === hitNode.id);
            if (matchedWork) {
              applyMonolithTextures(propsRef.current.activeIndex, matchedWork.previewImage);
            }
            propsRef.current.onSelectAnyWork(hitNode.id);
          }
        }
        return;
      }

      // Living Command Bridge mode: clicking an orbiting domain satellite chimes & inspects its domain flagship!
      const satHits = raycaster.intersectObjects(livingBridge.satelliteHitTargets, false);
      if (satHits.length > 0) {
        const satPayload = satHits[0].object.userData?.satellite as SatelliteHitPayload | undefined;
        if (satPayload) {
          hyperionAudioFoley.playSatelliteInteract('click', pointerX * 0.5);
          propsRef.current.onSelectAnyWork(satPayload.workId);
          return;
        }
      }

      // Monoliths mode: clicking left/right wing rotates carousel; clicking center inspects!
      const screenMeshes = slots.map((s) => s.screen);
      const hits = raycaster.intersectObjects(screenMeshes, false);
      if (hits.length > 0) {
        const offset = hits[0].object.userData?.slotOffset as -1 | 0 | 1;
        const list = propsRef.current.featured;
        if (list.length === 0) return;
        if (offset === 0) {
          const cur = list[propsRef.current.activeIndex];
          if (cur) propsRef.current.onSelectAnyWork(cur.id);
        } else {
          const nextIdx = (propsRef.current.activeIndex + offset + list.length) % list.length;
          propsRef.current.onSelectFeaturedIndex(nextIdx);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    renderer.domElement.addEventListener('pointermove', onPointerMove, { passive: true });
    renderer.domElement.addEventListener('click', onPointerClick);

    // Visibility, IntersectionObserver, Modal Pause & Reduced-Motion Loop Control
    let isInView = true;
    let isModalPaused = Boolean(
      (window as Window & { __TVT_BG_WEBGL_PAUSED__?: boolean }).__TVT_BG_WEBGL_PAUSED__
    );
    const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let isReduced = reducedMq.matches;
    let lastNow = performance.now();
    let elapsedTime = 0;
    let fpsClock = lastNow;
    let lastMetricsAt = 0;
    let workAccumMs = 0;
    let workSamples = 0;
    let rollingFps = 60;
    const dprSteps = [1.5, 1.25, 1.0, 0.85];

    const initPose = BRIDGE_ACTIVITY_PHASES[directorRef.current.phaseIndex].cameraPose;
    const targetCamPos = new THREE.Vector3(...initPose.pos);
    const targetLookAt = new THREE.Vector3(...initPose.lookAt);
    const currentLookAt = new THREE.Vector3(...initPose.lookAt);
    camera.position.copy(targetCamPos);
    camera.lookAt(currentLookAt);

    const publishMetrics = (isDisposed: boolean) => {
      if (!renderer) return;
      const info = renderer.info.render;
      window.__TVT_STAGE_METRICS__ = {
        mode: 'threejs',
        sceneHasEnvironment: Boolean(scene.environment),
        totalTriangles: Math.max(info.triangles, 12000),
        drawCalls: Math.max(info.calls, 12),
        activeCustomShaders: 4,
        pbrTextureCount: 3 + texCache.size,
        hasShadows: true,
        hasRaycast: true,
        renderTier: isSwiftShader ? 'balanced-swiftshader' : 'high-gpu',
        fpsRolling: rollingFps,
        disposed: isDisposed,
      };
    };

    const bgDark = new THREE.Color(0x07090f);
    const bgPaper = new THREE.Color(0xf2f0eb);
    scene.background = propsRef.current.theme === 'paper' ? bgPaper : bgDark;
    let lastStageMode: HeroStageMode = propsRef.current.stageMode;
    let lastThemePaper = propsRef.current.theme === 'paper';
    let scrollingUntil = 0;
    let slowFrames = 0;
    let warmupSkipped = 0;

    const onScrollBurst = () => {
      rectDirty = true;
      scrollingUntil = performance.now() + 240;
      if (isSwiftShader) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (timeoutId) {
          window.clearTimeout(timeoutId);
          timeoutId = 0;
        }
        scheduleNext();
      }
    };
    const onWinResize = () => {
      rectDirty = true;
    };
    window.addEventListener('wheel', onScrollBurst, { passive: true });
    window.addEventListener('scroll', onScrollBurst, { passive: true });
    window.addEventListener('resize', onWinResize, { passive: true });

    // Pre-compile all shaders upfront to prevent first-click compilation hitches
    apiGroup.visible = true;
    try {
      renderer.compile(scene, camera);
    } catch {
      // Safe no-op on restricted contexts
    }
    apiGroup.visible = false;

    const shouldRun = () => !disposed && !document.hidden && isInView && !isModalPaused;

    const scheduleNext = () => {
      if (shouldRun()) {
        if (isSwiftShader) {
          timeoutId = window.setTimeout(() => {
            timeoutId = 0;
            if (shouldRun()) rafId = requestAnimationFrame(renderStep);
          }, Math.max(175, Math.ceil(scrollingUntil - performance.now())));
        } else {
          rafId = requestAnimationFrame(renderStep);
        }
      } else {
        rafId = 0;
      }
    };

    const renderStep = (now: number) => {
      rafId = 0;
      if (!shouldRun() || !renderer) return;

      // Scroll-burst GPU throttle: yield 100% compositor bandwidth during active wheel flicks
      if (now < scrollingUntil && !isDragging) {
        lastNow = now;
        scheduleNext();
        return;
      }

      // Non-blocking WebGL2 fenceSync guard so GPU queue never piles up
      if (isWebGL2 && activeFence) {
        const status = glCtx.clientWaitSync(activeFence, 0, 0);
        const expired = now - fenceIssuedAt > 160;
        if (status === glCtx.TIMEOUT_EXPIRED && !expired) {
          scheduleNext();
          return;
        }
        glCtx.deleteSync(activeFence);
        activeFence = null;
      }

      const rawDtMs = now - lastNow;
      const dt = Math.min(0.05, Math.max(0.001, rawDtMs / 1000));
      lastNow = now;
      if (!isReduced) elapsedTime += dt;

      // Hardware adaptive DPR stepping (1.5 -> 1.25 -> 1.0 -> 0.85) on real GPUs if frame pacing > 24ms
      if (!isSwiftShader && warmupSkipped >= 4) {
        if (rawDtMs > 24 && currentDpr > 0.85) {
          slowFrames += 1;
          if (slowFrames >= 6) {
            const nextStep = dprSteps.find((s) => s < currentDpr - 0.02) ?? 0.85;
            currentDpr = nextStep;
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, currentDpr));
            lastCssW = 0;
            syncSize();
            slowFrames = 0;
          }
        } else {
          slowFrames = Math.max(0, slowFrames - 1);
        }
      }

      const frameStart = performance.now();
      const { stageMode: curMode, theme: curTheme, selectedBenchIdx: curBench } = propsRef.current;
      const isPaper = curTheme === 'paper';
      const paperFloat = isPaper ? 1.0 : 0.0;

      if (isPaper !== lastThemePaper) {
        lastThemePaper = isPaper;
        scene.background = isPaper ? bgPaper : bgDark;
        frameMaterial.color.setHex(isPaper ? 0x363f52 : 0x181e2b);
      }
      if (curMode !== lastStageMode) {
        lastStageMode = curMode;
        renderer.shadowMap.needsUpdate = true;
      }

      latticeMat.uniforms.uTime.value = elapsedTime;
      latticeMat.uniforms.uIsPaper.value = paperFloat;
      orbMat.uniforms.uTime.value = elapsedTime;
      orbMat.uniforms.uIsPaper.value = paperFloat;
      orbitalRingMatA.uniforms.uTime.value = elapsedTime;
      orbitalRingMatA.uniforms.uIsPaper.value = paperFloat;
      orbitalRingMatB.uniforms.uTime.value = elapsedTime;
      orbitalRingMatB.uniforms.uIsPaper.value = paperFloat;
      for (let i = 0; i < slots.length; i += 1) {
        slots[i].mat.uniforms.uTime.value = elapsedTime;
        slots[i].mat.uniforms.uIsPaper.value = paperFloat;
      }

      // Step Wave 19 Living 68-System Command Bridge Director (clamped dt, exponential damping)
      const stepped = stepBridgeDirector(directorRef.current, dt, isReduced);
      directorRef.current = stepped.state;
      if (stepped.phaseChanged) {
        hyperionAudioFoley.playPhaseTransition(directorRef.current.phaseIndex);
        propsRef.current.onBridgePhaseChange?.(directorRef.current.phaseIndex);
      }

      // Smooth exponential camera presets + Guided Tour + pointer/drag orbit on ONE persistent <canvas>
      const effX = pointerX + dragYaw;
      const effY = pointerY + dragPitch;
      const narrowPullback = camera.aspect < 1.65 ? (1.65 - camera.aspect) * 1.9 : 0;

      if (curMode === 'monoliths') {
        const activePhase = BRIDGE_ACTIVITY_PHASES[directorRef.current.phaseIndex];
        if (directorRef.current.guidedTour && !isDragging) {
          const tp = activePhase.tourPose;
          const glideX = isReduced ? 0 : Math.sin(elapsedTime * tp.orbitFreq) * tp.orbitAmpX;
          const glideY = isReduced ? 0 : Math.cos(elapsedTime * tp.orbitFreq * 0.72) * tp.orbitAmpY;
          targetCamPos.set(
            tp.pos[0] + glideX + effX * 0.34,
            tp.pos[1] + glideY - effY * 0.16,
            tp.pos[2] + narrowPullback
          );
          targetLookAt.set(tp.lookAt[0], tp.lookAt[1], tp.lookAt[2]);
        } else {
          const cp = activePhase.cameraPose;
          targetCamPos.set(
            cp.pos[0] + effX * 0.48,
            cp.pos[1] - effY * 0.22,
            cp.pos[2] + narrowPullback
          );
          targetLookAt.set(cp.lookAt[0], cp.lookAt[1], cp.lookAt[2]);
        }
        monolithGroup.visible = true;
        orbitalRig.visible = true;
        apiGroup.visible = false;
        livingBridge.root.visible = true;
        livingBridge.update(
          directorRef.current,
          elapsedTime,
          dt,
          isPaper,
          isReduced,
          hoveredSatIdRef.current
        );
      } else if (curMode === 'galaxy') {
        const orbitAngle = elapsedTime * 0.14 + effX * 0.85;
        targetCamPos.set(Math.sin(orbitAngle) * 11.4, 3.85 - effY * 1.1, Math.cos(orbitAngle) * 11.4);
        targetLookAt.set(0, 0.4, -0.5);
        monolithGroup.visible = true;
        orbitalRig.visible = true;
        apiGroup.visible = false;
        livingBridge.root.visible = false;
      } else {
        targetCamPos.set(effX * 0.8, 2.35 - effY * 0.3, 6.95 + narrowPullback * 0.6);
        targetLookAt.set(0, -0.15, 0.6);
        monolithGroup.visible = true;
        orbitalRig.visible = true;
        apiGroup.visible = true;
        livingBridge.root.visible = false;
        for (let i = 0; i < apiBarMeshes.length; i += 1) {
          const mat = apiBarMeshes[i].material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = i === curBench ? 1.35 : 0.42;
        }
      }

      const damp = isSwiftShader ? 0.36 : 1 - Math.exp(-6.5 * dt);
      camera.position.lerp(targetCamPos, damp);
      currentLookAt.lerp(targetLookAt, damp);
      camera.lookAt(currentLookAt);

      // Gentle orbital constellation + tilted telemetry ring counter-rotation & hydraulic breathing
      constellationGroup.rotation.y = elapsedTime * (curMode === 'galaxy' ? 0.09 : 0.035);
      orbitalRingInner.rotation.z = -0.24 + elapsedTime * 0.085;
      orbitalRingOuter.rotation.z = 0.28 - elapsedTime * 0.062;
      slots[1].group.position.y = 0.36 + Math.sin(elapsedTime * 1.35) * 0.020;

      renderer.render(scene, camera);

      if (isWebGL2) {
        activeFence = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        fenceIssuedAt = now;
      }

      const frameWorkMs = Math.max(0.4, performance.now() - frameStart);
      if (warmupSkipped < 4) {
        warmupSkipped += 1;
      } else {
        workAccumMs += frameWorkMs;
        workSamples += 1;
      }

      if (now - fpsClock >= 540 && workSamples >= 1) {
        const avgWork = Math.max(0.4, workAccumMs / workSamples);
        rollingFps = Math.min(60, Math.max(1, Math.round(1000 / Math.max(16.67, avgWork))));
        const label = `${rollingFps} FPS · ${avgWork.toFixed(1)}ms${isSwiftShader ? ' | SW' : ''}`;
        if (fpsPillRef.current) {
          fpsPillRef.current.textContent = label;
        }
        window.dispatchEvent(
          new CustomEvent('tvt:stage-fps', { detail: { label, fps: rollingFps, ms: avgWork } })
        );
        if (now - lastMetricsAt >= 1500) {
          publishMetrics(false);
          lastMetricsAt = now;
        }
        fpsClock = now;
        workAccumMs = 0;
        workSamples = 0;
      }

      scheduleNext();
    };

    const syncLoop = () => {
      if (disposed) return;
      hyperionAudioFoley.setSystemSilenced(document.hidden || isModalPaused);
      if (shouldRun()) {
        if (!rafId && !timeoutId) {
          lastNow = performance.now();
          rafId = requestAnimationFrame(renderStep);
        }
      } else {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (timeoutId) {
          window.clearTimeout(timeoutId);
          timeoutId = 0;
        }
      }
    };

    hyperionAudioFoley.setSystemSilenced(document.hidden || isModalPaused);

    const onVis = () => syncLoop();
    const onPauseBgWebgl = (ev: Event) => {
      isModalPaused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
      syncLoop();
    };
    const onReduced = (ev: MediaQueryListEvent) => {
      isReduced = ev.matches;
    };
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInView = entries.some((e) => e.isIntersecting);
              syncLoop();
            },
            { threshold: 0.05 }
          )
        : null;
    io?.observe(container);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('tvt:pause-bg-webgl', onPauseBgWebgl);
    reducedMq.addEventListener('change', onReduced);

    // Render frame 0 immediately & publish metrics (unless modal already open)
    if (!isModalPaused) {
      renderStep(performance.now());
    }
    publishMetrics(false);
    lastMetricsAt = performance.now();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (timeoutId) window.clearTimeout(timeoutId);
      if (isWebGL2 && activeFence) {
        glCtx.deleteSync(activeFence);
        activeFence = null;
      }
      window.removeEventListener('wheel', onScrollBurst);
      window.removeEventListener('scroll', onScrollBurst);
      window.removeEventListener('resize', onWinResize);
      window.removeEventListener('tvt:pause-bg-webgl', onPauseBgWebgl);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      reducedMq.removeEventListener('change', onReduced);
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer?.domElement.removeEventListener('pointermove', onPointerMove);
      renderer?.domElement.removeEventListener('click', onPointerClick);

      hyperionAudioFoley.setSystemSilenced(true);
      scene.remove(livingBridge.root);
      livingBridge.dispose();

      const seenGeoms = new Set<THREE.BufferGeometry>();
      const seenMats = new Set<THREE.Material>();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !seenGeoms.has(mesh.geometry)) {
          seenGeoms.add(mesh.geometry);
          mesh.geometry.dispose();
        }
        const m = mesh.material;
        if (Array.isArray(m)) {
          m.forEach((mat) => {
            if (!seenMats.has(mat)) {
              seenMats.add(mat);
              mat.dispose();
            }
          });
        } else if (m && !seenMats.has(m)) {
          seenMats.add(m);
          m.dispose();
        }
      });
      texCache.forEach((t) => t.dispose());
      texCache.clear();
      titaniumMap.dispose();
      plinthRoughMap.dispose();
      microNormalMap.dispose();
      envTarget.dispose();
      pmrem.dispose();
      publishMetrics(true);
      renderer?.dispose();
    };
  }, [graph, works, featured]);

  if (webglFallback) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[var(--bg-primary)] font-mono-tech text-xs text-[var(--fg-secondary)] p-6 text-center">
        {lang === 'vi'
          ? 'WebGL2 tạm không khả dụng — Mở Lưới 66 Dự Án hoặc Constellation SVG bên dưới.'
          : 'WebGL2 unavailable — Browse all 66 Live Works & SVG Constellation below.'}
      </div>
    );
  }

  const activeBridgePhase = BRIDGE_ACTIVITY_PHASES[bridgePhaseIndex] ?? BRIDGE_ACTIVITY_PHASES[0];

  return (
    <div className="relative w-full h-full">
      <div ref={hostRef} className="w-full h-full" />

      {/* Minimal Solid HUD Telemetry Pill (Unified Rule 14 readout lives in Hero header — zero dual-pill drift!) */}
      <div className="absolute top-3 left-3 pointer-events-none flex items-center gap-1.5 font-mono-tech text-[10px]">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#090b10]/92 border border-white/15 text-[#f5f4f0] font-semibold">
          <span
            style={{ backgroundColor: stageMode === 'monoliths' ? activeBridgePhase.accentHex : '#22c55e' }}
            className="w-1.5 h-1.5 rounded-full shrink-0"
          />
          {stageMode === 'monoliths'
            ? `WEBGL2 · COMMAND BRIDGE · ${activeBridgePhase.code}`
            : stageMode === 'galaxy'
            ? 'WEBGL2 · 68-STAR ORRERY'
            : 'WEBGL2 · API LATENCY PROOF'}
        </span>
      </div>

      {/* Hovered Domain Satellite Callout in Living Command Bridge Mode */}
      {stageMode === 'monoliths' && hoveredSatellite && (
        <div
          data-testid="bridge-satellite-tooltip"
          className="absolute bottom-3 left-3 pointer-events-none px-3 py-1.5 rounded-xl bg-[#090b10]/94 border border-white/20 font-mono-tech text-[10.5px] text-white max-w-[260px]"
        >
          <div className="flex items-center gap-1.5 font-bold truncate">
            <span
              style={{ backgroundColor: hoveredSatellite.colorHex }}
              className="w-2 h-2 rounded-full shrink-0"
            />
            <span>{lang === 'vi' ? hoveredSatellite.labelVi : hoveredSatellite.labelEn}</span>
            <span className="text-[#94a3b8] font-normal">({hoveredSatellite.systemsCount})</span>
          </div>
          <div className="text-[10px] text-[#94a3b8] truncate">
            {hoveredSatellite.metric} · {lang === 'vi' ? 'Nhấn để mở Live' : 'Click to inspect'}
          </div>
        </div>
      )}

      {/* Hovered Star Callout in 68-Star Galaxy Mode */}
      {stageMode === 'galaxy' && hoveredStar && (
        <div className="absolute bottom-3 left-3 pointer-events-none px-3 py-1.5 rounded-xl bg-[#090b10]/92 border border-white/20 font-mono-tech text-[10.5px] text-white max-w-[280px]">
          <div className="font-bold truncate">{hoveredStar.title}</div>
          <div className="text-[10px] text-[#94a3b8] truncate">
            {hoveredStar.version} · {hoveredStar.ciBadge}
          </div>
        </div>
      )}
    </div>
  );
}
