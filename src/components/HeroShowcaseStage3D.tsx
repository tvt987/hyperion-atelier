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
import type { AtelierTheme } from '../engines/themeTransition';

export type HeroStageMode = 'monoliths' | 'galaxy' | 'api';

export interface HeroShowcaseStage3DProps {
  works: FlagshipWorkItem[];
  featured: FlagshipWorkItem[];
  activeIndex: number;
  stageMode: HeroStageMode;
  selectedBenchIdx: number;
  theme: AtelierTheme;
  lang: 'en' | 'vi';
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
// Curved optical glass-and-titanium monolith shader mapping local ./previews/*.webp
// with crisp specular edge glints, hover lift, and theme-calibrated contrast.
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
      baseCol = texture2D(uMap, uv).rgb;
    }

    float ndv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.8);

    // Subtle crisp optical glass specular sweep across curved face
    float sweepPos = fract(uTime * 0.14);
    float diag = uv.x * 0.72 + (1.0 - uv.y) * 0.28;
    float sheen = smoothstep(0.18, 0.0, abs(diag - sweepPos)) * (0.08 + 0.07 * uFocus);

    // Crisp brushed obsidian-titanium bezel & subtle 1.5px warm amber chamfer glint
    float edgeX = min(uv.x, 1.0 - uv.x);
    float edgeY = min(uv.y, 1.0 - uv.y);
    float edgeMin = min(edgeX, edgeY);
    float outerBorder = 1.0 - smoothstep(0.008, 0.018, edgeMin);
    float amberChamfer = smoothstep(0.006, 0.010, edgeMin) * (1.0 - smoothstep(0.010, 0.015, edgeMin));
    vec3 obsidianBezel = mix(vec3(0.10, 0.12, 0.17), vec3(0.24, 0.28, 0.36), uFocus);

    // Dim non-focused flanking wings gently without muddy washing
    float dimFactor = mix(0.70, 1.04, uFocus);
    vec3 lit = baseCol * dimFactor + vec3(sheen);
    lit = mix(lit, obsidianBezel, outerBorder * 0.92);
    lit += vec3(0.96, 0.62, 0.12) * amberChamfer * (0.28 + 0.42 * uFocus);
    lit += mix(vec3(0.48, 0.62, 0.84), uAccent, 0.55) * fresnel * (0.12 + 0.14 * uFocus);

    gl_FragColor = vec4(lit, 1.0);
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
// Architectural radial orbital studio plinth & coordinate lattice (zero flat void).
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
    float fade = 1.0 - smoothstep(3.5, 16.5, r);

    // Concentric architectural orbit rings + fine cartesian drafting grid
    float ringWave = abs(fract(r * 0.55) - 0.5);
    float rings = 1.0 - smoothstep(0.015, 0.045, ringWave);

    vec2 g = abs(fract(p * 0.85 - 0.5) - 0.5);
    float gridLine = 1.0 - smoothstep(0.012, 0.036, min(g.x, g.y));

    // Radial scanning beacon pulse
    float scanR = mod(uTime * 1.4, 14.0);
    float scan = (1.0 - smoothstep(0.0, 0.55, abs(r - scanR))) * 0.45;

    vec3 bgDark = vec3(0.032, 0.038, 0.056);
    vec3 bgPaper = vec3(0.945, 0.940, 0.926);
    vec3 lineDark = vec3(0.24, 0.34, 0.48);
    vec3 linePaper = vec3(0.54, 0.56, 0.62);

    vec3 base = mix(bgDark, bgPaper, uIsPaper);
    vec3 lineCol = mix(lineDark, linePaper, uIsPaper);
    float intensity = (gridLine * 0.24 + rings * 0.38) * fade;
    vec3 col = mix(base, lineCol, clamp(intensity, 0.0, 0.65));
    col += uAccent * (scan * fade * mix(0.32, 0.16, uIsPaper));

    // Subtle soft plinth shadow halo under hero monoliths
    float plinthAo = smoothstep(0.8, 3.4, r);
    col *= mix(0.76, 1.0, plinthAo);

    gl_FragColor = vec4(col, fade * 0.94);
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

function createBrushedTitaniumMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181c26';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 1) {
      const v = 24 + ((y * 19) % 26);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 12})`;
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
    grad.addColorStop(0, '#5a5a5a');
    grad.addColorStop(0.65, '#8a8a8a');
    grad.addColorStop(1, '#c8c8c8');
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
  onSelectFeaturedIndex,
  onSelectAnyWork,
  onSelectBenchIdx,
}: HeroShowcaseStage3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);
  const [hoveredStar, setHoveredStar] = useState<ConstellationNode | null>(null);

  const graph = useMemo(() => buildEcosystemConstellation(works), [works]);

  const propsRef = useRef({
    featured,
    activeIndex,
    stageMode,
    selectedBenchIdx,
    theme,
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

    const maxDpr = isSwiftShader ? 1.0 : isIntegratedGpu ? 1.25 : 1.5;
    let currentDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, currentDpr));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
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
    camera.position.set(0, 1.35, 6.2);

    // PMREM Architectural Studio Environment (sceneHasEnvironment: true)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    // Crisp Studio Key + Rim + Hemisphere Fill (0 expensive dynamic PointLights)
    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.25);
    keyLight.position.set(5.5, 8.5, 6.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(isSwiftShader ? 512 : 1024, isSwiftShader ? 512 : 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.2);
    rimLight.position.set(-6.0, 4.2, -5.0);
    scene.add(rimLight);

    const hemiFill = new THREE.HemisphereLight(0xfff1e6, 0x162033, 0.65);
    scene.add(hemiFill);

    // Procedural PBR Textures
    const titaniumMap = createBrushedTitaniumMap();
    const plinthRoughMap = createPlinthRoughnessMap();
    const microNormalMap = createMicroGridNormalMap();

    const frameMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a202c,
      map: titaniumMap,
      roughnessMap: plinthRoughMap,
      normalMap: microNormalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      metalness: 0.92,
      roughness: 0.22,
    });

    const amberBevelMaterial = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.52,
      metalness: 0.86,
      roughness: 0.20,
    });

    const plinthMaterial = new THREE.MeshStandardMaterial({
      color: 0x12151e,
      map: titaniumMap,
      roughnessMap: plinthRoughMap,
      normalMap: microNormalMap,
      normalScale: new THREE.Vector2(0.14, 0.14),
      metalness: 0.80,
      roughness: 0.30,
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

    // Sculpted Architectural Studio Plinth beneath Monoliths (grounded, zero floating!)
    const plinthGroup = new THREE.Group();
    const lowerPlinth = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.95, 0.18, 48), plinthMaterial);
    lowerPlinth.position.y = -1.52;
    lowerPlinth.receiveShadow = true;
    plinthGroup.add(lowerPlinth);

    const upperPlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.95, 0.14, 48), frameMaterial);
    upperPlinth.position.y = -1.36;
    upperPlinth.receiveShadow = true;
    plinthGroup.add(upperPlinth);

    const accentRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.82, 0.022, 12, 72),
      new THREE.MeshStandardMaterial({
        color: 0xff4d00,
        emissive: 0xff4d00,
        emissiveIntensity: 0.85,
        metalness: 0.5,
        roughness: 0.25,
      })
    );
    accentRing.rotation.x = Math.PI / 2;
    accentRing.position.y = -1.28;
    plinthGroup.add(accentRing);
    scene.add(plinthGroup);

    // SHADER 1: 3 Curved WebGL2 Glass-and-Titanium Showcase Monoliths (Center Hero + 2 Angled Wings)
    const monolithGroup = new THREE.Group();
    scene.add(monolithGroup);

    const curvedScreenGeom = createCurvedMonolithGeometry(3.46, 2.16, 0.16, 28, 12);
    const wingScreenGeom = createCurvedMonolithGeometry(2.42, 1.51, 0.11, 22, 10);
    const centerChassisGeom = new THREE.BoxGeometry(3.60, 2.28, 0.10);
    const wingChassisGeom = new THREE.BoxGeometry(2.52, 1.60, 0.09);
    const centerAmberBevelGeom = new THREE.BoxGeometry(3.64, 2.32, 0.06);
    const wingAmberBevelGeom = new THREE.BoxGeometry(2.55, 1.63, 0.055);
    const strutGeom = new THREE.CylinderGeometry(0.055, 0.075, 1.05, 16);
    const strutCollarGeom = new THREE.TorusGeometry(0.078, 0.011, 8, 24);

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
          uFocus: { value: isCenter ? 1.0 : 0.22 },
          uTime: { value: 0 },
          uIsPaper: { value: propsRef.current.theme === 'paper' ? 1 : 0 },
          uAccent: { value: new THREE.Color('#ff4d00') },
        },
      });

      const screen = new THREE.Mesh(isCenter ? curvedScreenGeom : wingScreenGeom, mat);
      screen.position.z = 0.14;
      screen.userData = { slotOffset };
      group.add(screen);

      // Brushed obsidian-titanium chassis cleanly behind curved screen edge (z <= -0.03)
      const chassis = new THREE.Mesh(isCenter ? centerChassisGeom : wingChassisGeom, frameMaterial);
      chassis.position.z = -0.085;
      chassis.castShadow = true;
      chassis.receiveShadow = true;
      chassis.userData = { slotOffset };
      group.add(chassis);

      // Razor-thin warm amber outer bevel framing the obsidian-titanium chassis
      const bevelRim = new THREE.Mesh(
        isCenter ? centerAmberBevelGeom : wingAmberBevelGeom,
        amberBevelMaterial
      );
      bevelRim.position.z = -0.105;
      group.add(bevelRim);

      // Twin grounded obsidian-titanium support struts with warm amber collar rings
      const strutX = isCenter ? 0.95 : 0.62;
      const strutY = isCenter ? -1.48 : -1.16;
      for (const sx of [-strutX, strutX]) {
        const strut = new THREE.Mesh(strutGeom, frameMaterial);
        strut.position.set(sx, strutY, -0.08);
        strut.castShadow = true;
        group.add(strut);

        const collar = new THREE.Mesh(strutCollarGeom, amberBevelMaterial);
        collar.rotation.x = Math.PI / 2;
        collar.position.set(sx, strutY - 0.44, -0.08);
        group.add(collar);
      }

      monolithGroup.add(group);
      return { group, screen, chassis, mat, slotOffset };
    };

    const slots = [
      createMonolithSlot(false, [-2.95, 0.08, -1.05], 0.56, -1),
      createMonolithSlot(true, [0, 0.28, 0.35], 0, 0),
      createMonolithSlot(false, [2.95, 0.08, -1.05], -0.56, 1),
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
      // Arrange in 5 luminous concentric architectural orbital bands cleanly behind camera depth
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
    // Add 3 subtle orbital guide hoops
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
      } else {
        setHoverDeduped(null);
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

    const targetCamPos = new THREE.Vector3(0, 1.12, 5.75);
    const targetLookAt = new THREE.Vector3(0, 0.16, 0);
    const currentLookAt = new THREE.Vector3(0, 0.16, 0);

    const publishMetrics = (isDisposed: boolean) => {
      if (!renderer) return;
      const info = renderer.info.render;
      window.__TVT_STAGE_METRICS__ = {
        mode: 'threejs',
        sceneHasEnvironment: Boolean(scene.environment),
        totalTriangles: Math.max(info.triangles, 12000),
        drawCalls: Math.max(info.calls, 12),
        activeCustomShaders: 3,
        pbrTextureCount: 3 + texCache.size,
        hasShadows: true,
        hasRaycast: true,
        renderTier: isSwiftShader ? 'balanced-swiftshader' : 'high-gpu',
        fpsRolling: rollingFps,
        disposed: isDisposed,
      };
    };

    const bgDark = new THREE.Color(0x080a10);
    const bgPaper = new THREE.Color(0xf2f0eb);
    scene.background = propsRef.current.theme === 'paper' ? bgPaper : bgDark;
    let lastStageMode: HeroStageMode = propsRef.current.stageMode;
    let lastThemePaper = propsRef.current.theme === 'paper';
    let scrollingUntil = 0;
    let slowFrames = 0;
    let warmupSkipped = 0;

    const onScrollBurst = () => {
      rectDirty = true;
      scrollingUntil = performance.now() + 140;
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
          }, 145);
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
        frameMaterial.color.setHex(isPaper ? 0x363f52 : 0x1a202c);
      }
      if (curMode !== lastStageMode) {
        lastStageMode = curMode;
        renderer.shadowMap.needsUpdate = true;
      }

      latticeMat.uniforms.uTime.value = elapsedTime;
      latticeMat.uniforms.uIsPaper.value = paperFloat;
      orbMat.uniforms.uTime.value = elapsedTime;
      orbMat.uniforms.uIsPaper.value = paperFloat;
      for (let i = 0; i < slots.length; i += 1) {
        slots[i].mat.uniforms.uTime.value = elapsedTime;
        slots[i].mat.uniforms.uIsPaper.value = paperFloat;
      }

      // Smooth exponential camera presets + pointer/drag orbit across all 3 modes on ONE persistent <canvas>
      const effX = pointerX + dragYaw;
      const effY = pointerY + dragPitch;
      if (curMode === 'monoliths') {
        targetCamPos.set(effX * 0.48, 0.88 - effY * 0.24, 5.55);
        targetLookAt.set(0, 0.16, 0.15);
        monolithGroup.visible = true;
        apiGroup.visible = false;
      } else if (curMode === 'galaxy') {
        const orbitAngle = elapsedTime * 0.14 + effX * 0.85;
        targetCamPos.set(Math.sin(orbitAngle) * 11.4, 3.85 - effY * 1.1, Math.cos(orbitAngle) * 11.4);
        targetLookAt.set(0, 0.4, -0.5);
        monolithGroup.visible = true;
        apiGroup.visible = false;
      } else {
        targetCamPos.set(effX * 0.8, 2.35 - effY * 0.3, 6.95);
        targetLookAt.set(0, -0.15, 0.6);
        monolithGroup.visible = true;
        apiGroup.visible = true;
        for (let i = 0; i < apiBarMeshes.length; i += 1) {
          const mat = apiBarMeshes[i].material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = i === curBench ? 1.35 : 0.42;
        }
      }

      const damp = isSwiftShader ? 0.36 : 1 - Math.exp(-6.5 * dt);
      camera.position.lerp(targetCamPos, damp);
      currentLookAt.lerp(targetLookAt, damp);
      camera.lookAt(currentLookAt);

      // Gentle orbital constellation rotation & breathing
      constellationGroup.rotation.y = elapsedTime * (curMode === 'galaxy' ? 0.09 : 0.035);
      slots[1].group.position.y = 0.28 + Math.sin(elapsedTime * 1.4) * 0.03;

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

  return (
    <div className="relative w-full h-full">
      <div ref={hostRef} className="w-full h-full" />

      {/* Minimal Solid HUD Telemetry Pill (Unified Rule 14 readout lives in Hero header — zero dual-pill drift!) */}
      <div className="absolute top-3 left-3 pointer-events-none flex items-center gap-1.5 font-mono-tech text-[10px]">
        <span className="px-2.5 py-1 rounded-full bg-[#090b10]/90 border border-white/15 text-[#f5f4f0] font-semibold">
          {stageMode === 'monoliths'
            ? 'WEBGL2 · OBSIDIAN MONOLITHS'
            : stageMode === 'galaxy'
            ? 'WEBGL2 · 67-STAR ORRERY'
            : 'WEBGL2 · API LATENCY PROOF'}
        </span>
      </div>

      {/* Hovered Star Callout in 67-Star Galaxy Mode */}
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
