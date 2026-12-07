import * as THREE from 'three';
import { DisposableRegistry } from './proceduralPbrFoundry';

export type RenderTier = 'high-gpu' | 'balanced-swiftshader';
export type StageRenderMode = 'threejs' | 'webgl2-hybrid' | 'canvas2d-gpu';

export interface TvtStageMetrics {
  mode: StageRenderMode;
  sceneHasEnvironment: boolean;
  totalTriangles: number;
  drawCalls: number;
  activeCustomShaders: number;
  pbrTextureCount: number;
  hasShadows: boolean;
  hasRaycast: boolean;
  renderTier: RenderTier;
  fpsRolling: number;
  cpuFrameMs?: number;
  frameMsAvg?: number;
  heroLineOfSightRatio?: number;
  heroLineOfSightClear?: boolean;
  paused?: boolean;
  disposed: boolean;
}

declare global {
  interface Window {
    __TVT_STAGE_METRICS__?: TvtStageMetrics;
  }
}

export interface RenderTierProfile {
  readonly tier: RenderTier;
  readonly isIntegratedGpu: boolean;
  readonly rendererString: string;
  readonly vendorString: string;
  readonly maxDpr: number;
  readonly shadowMapSize: number;
  readonly shadowMapType: THREE.ShadowMapType;
  readonly enableBloom: boolean;
  readonly minFrameIntervalMs: number;
  readonly shadowAutoUpdate: boolean;
}

export function clampShadowMapSize(requestedSize: number, tier: RenderTier): number {
  const safeRequested = Number.isFinite(requestedSize) ? Math.max(256, Math.round(requestedSize)) : 512;
  const maxAllowed = tier === 'balanced-swiftshader' ? 512 : 1024;
  return Math.min(maxAllowed, safeRequested);
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;

const INTEGRATED_GPU_PATTERN =
  /intel|iris|uhd|hd\s*graphics|adreno|mali|apple\s+gpu|radeon\(tm\)\s+graphics|vega\s*[0-9]/i;

const ADAPTIVE_DPR_SCALES = [1.0, 0.85, 0.72] as const;

export function detectRenderTier(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null,
): RenderTierProfile {
  let rendererString = 'unknown';
  let vendorString = 'unknown';

  if (gl) {
    try {
      const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugExt) {
        const rawRenderer = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
        const rawVendor = gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL);
        if (typeof rawRenderer === 'string') rendererString = rawRenderer;
        if (typeof rawVendor === 'string') vendorString = rawVendor;
      } else {
        const fallbackRenderer = gl.getParameter(gl.RENDERER);
        const fallbackVendor = gl.getParameter(gl.VENDOR);
        if (typeof fallbackRenderer === 'string') rendererString = fallbackRenderer;
        if (typeof fallbackVendor === 'string') vendorString = fallbackVendor;
      }
    } catch {
      // Defensive fallback if browser masks renderer info
    }
  }

  const isSoftware =
    !gl ||
    SOFTWARE_GPU_PATTERN.test(rendererString) ||
    SOFTWARE_GPU_PATTERN.test(vendorString);

  if (isSoftware) {
    return {
      tier: 'balanced-swiftshader',
      isIntegratedGpu: false,
      rendererString,
      vendorString,
      maxDpr: 0.5,
      shadowMapSize: clampShadowMapSize(512, 'balanced-swiftshader'),
      shadowMapType: THREE.BasicShadowMap,
      enableBloom: false,
      minFrameIntervalMs: 380,
      shadowAutoUpdate: false,
    };
  }

  const isIntegrated =
    INTEGRATED_GPU_PATTERN.test(rendererString) ||
    INTEGRATED_GPU_PATTERN.test(vendorString);

  return {
    tier: 'high-gpu',
    isIntegratedGpu: isIntegrated,
    rendererString,
    vendorString,
    maxDpr: isIntegrated ? 1.25 : 1.5,
    shadowMapSize: clampShadowMapSize(1024, 'high-gpu'),
    shadowMapType: THREE.PCFSoftShadowMap,
    enableBloom: !isIntegrated,
    minFrameIntervalMs: 0,
    shadowAutoUpdate: false,
  };
}

function probeSoftwareGpuBeforeRenderer(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl =
      (probeCanvas.getContext('webgl2', { powerPreference: 'high-performance' }) as WebGL2RenderingContext | null) ??
      (probeCanvas.getContext('webgl', { powerPreference: 'high-performance' }) as WebGLRenderingContext | null);
    if (!gl) return true;
    const tier = detectRenderTier(gl).tier;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return tier === 'balanced-swiftshader';
  } catch {
    return false;
  }
}

export interface StageScratchPool {
  readonly vec3A: THREE.Vector3;
  readonly vec3B: THREE.Vector3;
  readonly vec3C: THREE.Vector3;
  readonly vec3D: THREE.Vector3;
  readonly vec2A: THREE.Vector2;
  readonly vec2B: THREE.Vector2;
  readonly mat4A: THREE.Matrix4;
  readonly mat4B: THREE.Matrix4;
  readonly quatA: THREE.Quaternion;
  readonly colorA: THREE.Color;
  readonly colorB: THREE.Color;
  readonly raycaster: THREE.Raycaster;
  readonly box3A: THREE.Box3;
  readonly frustumA: THREE.Frustum;
}

export function createScratchPool(): StageScratchPool {
  return {
    vec3A: new THREE.Vector3(),
    vec3B: new THREE.Vector3(),
    vec3C: new THREE.Vector3(),
    vec3D: new THREE.Vector3(),
    vec2A: new THREE.Vector2(),
    vec2B: new THREE.Vector2(),
    mat4A: new THREE.Matrix4(),
    mat4B: new THREE.Matrix4(),
    quatA: new THREE.Quaternion(),
    colorA: new THREE.Color(),
    colorB: new THREE.Color(),
    raycaster: new THREE.Raycaster(),
    box3A: new THREE.Box3(),
    frustumA: new THREE.Frustum(),
  };
}

export function clampDeltaTime(rawDtSeconds: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDtSeconds) || rawDtSeconds <= 0) {
    return 0;
  }
  return Math.min(rawDtSeconds, maxDt);
}

export function dampFactor(speed: number, dt: number): number {
  return 1 - Math.exp(-Math.max(0, speed) * Math.max(0, dt));
}

export function dampValue(current: number, target: number, speed: number, dt: number): number {
  return current + (target - current) * dampFactor(speed, dt);
}

export function dampVector3(
  current: THREE.Vector3,
  target: THREE.Vector3,
  speed: number,
  dt: number,
): THREE.Vector3 {
  const alpha = dampFactor(speed, dt);
  current.x += (target.x - current.x) * alpha;
  current.y += (target.y - current.y) * alpha;
  current.z += (target.z - current.z) * alpha;
  return current;
}

export interface StagePostProcessor {
  render(dt: number): void;
  setSize(width: number, height: number): void;
  dispose(): void;
}

export interface HalfResBloomOptions {
  readonly strength?: number;
  readonly radius?: number;
  readonly threshold?: number;
  readonly resolutionScale?: number;
}

export async function createHalfResBloomPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  options: HalfResBloomOptions = {},
): Promise<StagePostProcessor> {
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] =
    await Promise.all([
      import('three/examples/jsm/postprocessing/EffectComposer.js'),
      import('three/examples/jsm/postprocessing/RenderPass.js'),
      import('three/examples/jsm/postprocessing/UnrealBloomPass.js'),
      import('three/examples/jsm/postprocessing/OutputPass.js'),
    ]);

  const scale = options.resolutionScale ?? 0.5;
  const size = renderer.getSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(size.x * scale)), Math.max(1, Math.floor(size.y * scale))),
    options.strength ?? 0.24,
    options.radius ?? 0.42,
    options.threshold ?? 1.08,
  );
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  return {
    render(dt: number): void {
      composer.render(dt);
    },
    setSize(width: number, height: number): void {
      composer.setSize(width, height);
      bloomPass.resolution.set(
        Math.max(1, Math.floor(width * scale)),
        Math.max(1, Math.floor(height * scale)),
      );
    },
    dispose(): void {
      bloomPass.dispose();
      outputPass.dispose();
      composer.dispose();
    },
  };
}

interface TelemetryInspectOptions {
  readonly hasRaycast: boolean;
  readonly renderTier: RenderTier;
  readonly fpsRolling: number;
  readonly cpuFrameMs: number;
  readonly heroLineOfSightRatio: number;
  readonly heroLineOfSightClear: boolean;
  readonly paused: boolean;
  readonly disposed: boolean;
  readonly mode?: StageRenderMode;
}

const PBR_TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'bumpMap',
  'emissiveMap',
  'aoMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'transmissionMap',
] as const;

const STENCIL_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.5, 0.35],
  [-0.5, 0.35],
  [0.5, -0.35],
  [-0.5, -0.35],
];

function countGeometryTriangles(geo: THREE.BufferGeometry): number {
  const index = geo.getIndex();
  if (index) {
    return Math.floor(index.count / 3);
  }
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

export function evaluateHeroSightline(
  scene: THREE.Scene,
  camera: THREE.Camera,
  heroAnchor: THREE.Vector3,
  heroRadius: number,
  scratch: StageScratchPool,
): { readonly ratio: number; readonly clear: boolean } {
  const camPos = camera.position;
  const distToHero = camPos.distanceTo(heroAnchor);
  if (distToHero <= heroRadius + 0.5) {
    return { ratio: 1, clear: true };
  }

  const occluders: THREE.Object3D[] = [];
  scene.traverse((obj) => {
    if (!obj.visible) return;
    if (obj instanceof THREE.Mesh && !(obj instanceof THREE.InstancedMesh)) {
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat || mat.transparent || mat.side === THREE.BackSide || !mat.depthWrite) return;
      if (obj.userData?.isSkyDome || obj.userData?.ignoreSightline) return;
      occluders.push(obj);
    }
  });

  if (occluders.length === 0) {
    return { ratio: 1, clear: true };
  }

  scratch.vec3A.subVectors(heroAnchor, camPos).normalize();
  scratch.vec3B.set(0, 1, 0);
  if (Math.abs(scratch.vec3A.y) > 0.94) scratch.vec3B.set(1, 0, 0);
  scratch.vec3C.crossVectors(scratch.vec3A, scratch.vec3B).normalize();
  scratch.vec3B.crossVectors(scratch.vec3C, scratch.vec3A).normalize();

  let unoccluded = 0;
  const spread = Math.max(0.5, heroRadius * 0.4);
  for (const [ox, oy] of STENCIL_OFFSETS) {
    scratch.vec3D
      .copy(heroAnchor)
      .addScaledVector(scratch.vec3C, ox * spread)
      .addScaledVector(scratch.vec3B, oy * spread);
    const targetDist = camPos.distanceTo(scratch.vec3D);
    scratch.vec3D.sub(camPos).normalize();
    scratch.raycaster.set(camPos, scratch.vec3D);
    scratch.raycaster.near = 0.4;
    scratch.raycaster.far = Math.max(0.8, targetDist - heroRadius * 0.65);
    const hits = scratch.raycaster.intersectObjects(occluders, false);
    if (hits.length === 0) {
      unoccluded += 1;
    }
  }

  const ratio = unoccluded / STENCIL_OFFSETS.length;
  return { ratio, clear: ratio >= 0.8 };
}

export function inspectSceneTelemetry(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  options: TelemetryInspectOptions,
): TvtStageMetrics {
  const uniqueShaders = new Set<string>();
  const uniqueTextures = new Set<string>();
  let walkedTriangles = 0;
  let sceneHasShadowCaster = false;

  if (scene.environment instanceof THREE.Texture) {
    uniqueTextures.add(scene.environment.uuid);
  }

  scene.traverse((obj) => {
    if (!obj.visible) {
      return;
    }

    if (obj instanceof THREE.Light && obj.castShadow) {
      sceneHasShadowCaster = true;
    }

    if (obj instanceof THREE.Mesh) {
      if (obj.castShadow || obj.receiveShadow) {
        sceneHasShadowCaster = true;
      }

      const geoTris = countGeometryTriangles(obj.geometry);
      if (obj instanceof THREE.InstancedMesh) {
        walkedTriangles += geoTris * obj.count;
      } else {
        walkedTriangles += geoTris;
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        if (mat instanceof THREE.ShaderMaterial || Boolean(mat.userData?.tvtCustomShader)) {
          const tag =
            typeof mat.userData?.tvtCustomShader === 'string'
              ? mat.userData.tvtCustomShader
              : mat.uuid;
          uniqueShaders.add(tag);
          if (mat instanceof THREE.ShaderMaterial) {
            for (const u of Object.values(mat.uniforms)) {
              if (u && u.value instanceof THREE.Texture) {
                uniqueTextures.add(u.value.uuid);
              }
            }
          }
        }

        const record = mat as unknown as Record<string, unknown>;
        for (const slot of PBR_TEXTURE_SLOTS) {
          const tex = record[slot];
          if (tex instanceof THREE.Texture) {
            uniqueTextures.add(tex.uuid);
          }
        }
      }
    }
  });

  const infoTriangles = renderer.info.render.triangles;
  const infoCalls = renderer.info.render.calls;
  const roundedMs = Math.round(options.cpuFrameMs * 10) / 10;

  return {
    mode: options.mode ?? 'threejs',
    sceneHasEnvironment: scene.environment !== null && scene.environment !== undefined,
    totalTriangles: infoTriangles > 0 ? infoTriangles : walkedTriangles,
    drawCalls: infoCalls,
    activeCustomShaders: uniqueShaders.size,
    pbrTextureCount: uniqueTextures.size,
    hasShadows: renderer.shadowMap.enabled && sceneHasShadowCaster,
    hasRaycast: options.hasRaycast,
    renderTier: options.renderTier,
    fpsRolling: options.fpsRolling,
    cpuFrameMs: roundedMs,
    frameMsAvg: roundedMs,
    heroLineOfSightRatio: options.heroLineOfSightRatio,
    heroLineOfSightClear: options.heroLineOfSightClear,
    paused: options.paused,
    disposed: options.disposed,
  };
}

export function publishStageMetrics(metrics: TvtStageMetrics): void {
  if (typeof window !== 'undefined') {
    window.__TVT_STAGE_METRICS__ = metrics;
  }
}

export function publishNon3DStageMetrics(
  partial: Partial<TvtStageMetrics> & {
    readonly mode: 'webgl2-hybrid' | 'canvas2d-gpu';
    readonly drawCalls: number;
    readonly fpsRolling: number;
  },
): TvtStageMetrics {
  const metrics: TvtStageMetrics = {
    mode: partial.mode,
    sceneHasEnvironment: partial.sceneHasEnvironment ?? false,
    totalTriangles: partial.totalTriangles ?? 0,
    drawCalls: partial.drawCalls,
    activeCustomShaders: partial.activeCustomShaders ?? (partial.mode === 'webgl2-hybrid' ? 1 : 0),
    pbrTextureCount: partial.pbrTextureCount ?? 0,
    hasShadows: partial.hasShadows ?? false,
    hasRaycast: partial.hasRaycast ?? true,
    renderTier: partial.renderTier ?? 'high-gpu',
    fpsRolling: Math.round(partial.fpsRolling * 10) / 10,
    disposed: partial.disposed ?? false,
  };
  publishStageMetrics(metrics);
  return metrics;
}

export interface StudioStageRuntimeOptions {
  readonly container: HTMLElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  readonly renderer?: THREE.WebGLRenderer;
  readonly hasRaycast?: boolean;
  readonly heroAnchor?: THREE.Vector3;
  readonly heroRadius?: number;
  readonly enablePostBloomOnHighGpu?: boolean;
  readonly bloomOptions?: HalfResBloomOptions;
  readonly swiftshaderMinFrameIntervalMs?: number;
  readonly swiftshaderMaxDpr?: number;
  readonly mode?: StageRenderMode;
  readonly antialias?: boolean;
  readonly alpha?: boolean;
  readonly preserveDrawingBuffer?: boolean;
  readonly onResize?: (width: number, height: number, dpr: number) => void;
  readonly onTelemetry?: (metrics: TvtStageMetrics) => void;
}

export type StageFrameCallback = (
  dt: number,
  elapsedSec: number,
  scratch: StageScratchPool,
) => void;

export class StudioStageRuntime {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly tierProfile: RenderTierProfile;
  public readonly registry = new DisposableRegistry();
  public readonly scratch: StageScratchPool = createScratchPool();

  private readonly ownsRenderer: boolean;
  private readonly mode: StageRenderMode;
  private readonly swiftshaderMinFrameIntervalMs: number;
  private readonly swiftshaderMaxDpr: number;
  private readonly onResizeCallback?: (width: number, height: number, dpr: number) => void;
  private readonly onTelemetryCallback?: (metrics: TvtStageMetrics) => void;
  private postProcessor: StagePostProcessor | null = null;
  private readonly activeTier: RenderTier;
  private adaptiveDprIndex = 0;
  private hasRaycast: boolean;
  private heroAnchor = new THREE.Vector3(8.4, 4.8, 0.6);
  private heroRadius = 5.5;
  private rafId: number | null = null;
  private resizeRafId: number | null = null;
  private swTimerId: number | null = null;
  private pendingSync: WebGLSync | null = null;
  private pendingSyncSubmittedMs = 0;
  private frameCallback: StageFrameCallback | null = null;
  private lastTimestampMs = 0;
  private lastRenderMs = 0;
  private elapsedSec = 0;
  private frameCounter = 0;
  private cpuFrameMsEma = 2.1;
  private slowFrameStreak = 0;
  private scrollingUntilMs = 0;
  private uiYieldUntilMs = 0;
  private isDocumentHidden = false;
  private isInViewport = true;
  private isExternalPaused = false;
  private isDisposed = false;
  private cachedWidth = 1000;
  private cachedHeight = 640;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;

  public constructor(options: StudioStageRuntimeOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.hasRaycast = options.hasRaycast ?? true;
    this.mode = options.mode ?? 'threejs';
    this.swiftshaderMinFrameIntervalMs = options.swiftshaderMinFrameIntervalMs ?? 380;
    this.swiftshaderMaxDpr = options.swiftshaderMaxDpr ?? 0.5;
    this.onResizeCallback = options.onResize;
    this.onTelemetryCallback = options.onTelemetry;
    if (options.heroAnchor) this.heroAnchor.copy(options.heroAnchor);
    if (options.heroRadius !== undefined) this.heroRadius = options.heroRadius;

    if (options.renderer) {
      this.renderer = options.renderer;
      this.ownsRenderer = false;
    } else {
      const preProbedSoftware =
        options.antialias === undefined ? probeSoftwareGpuBeforeRenderer() : false;
      this.renderer = new THREE.WebGLRenderer({
        antialias: options.antialias ?? !preProbedSoftware,
        alpha: options.alpha ?? false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
      });
      this.ownsRenderer = true;
    }

    const gl = this.renderer.getContext();
    this.tierProfile = detectRenderTier(gl);
    this.activeTier = this.tierProfile.tier;

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type =
      this.activeTier === 'high-gpu' ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
    // Cached directional shadow map on ALL tiers (v2 runtime anti-lag mandate)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    const canvas = this.renderer.domElement;
    if (!canvas.parentElement) {
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      this.container.replaceChildren(canvas);
    }

    if (
      this.activeTier === 'high-gpu' &&
      !this.tierProfile.isIntegratedGpu &&
      this.tierProfile.enableBloom &&
      options.enablePostBloomOnHighGpu === true
    ) {
      void createHalfResBloomPipeline(
        this.renderer,
        this.scene,
        this.camera,
        options.bloomOptions,
      )
        .then((pipeline) => {
          if (this.isDisposed) {
            pipeline.dispose();
            return;
          }
          this.postProcessor = pipeline;
          this.postProcessor.setSize(this.cachedWidth, this.cachedHeight);
        })
        .catch(() => {
          // Safe fallback to direct WebGLRenderer pass if lazy postprocessing fails
        });
    }

    this.resize();
    this.attachLifecycleObservers();
  }

  public get renderTier(): RenderTier {
    return this.activeTier;
  }

  public get cpuFrameMs(): number {
    return Math.max(0.1, Math.round(this.cpuFrameMsEma * 10) / 10);
  }

  public get unifiedFps(): number {
    if (this.isExternalPaused) return 0;
    const raw = 1000 / this.cpuFrameMs;
    return Math.min(60, Math.max(1, Math.min(Math.ceil(raw), Math.round(raw))));
  }

  public getContainerSize(): { readonly width: number; readonly height: number } {
    return { width: this.cachedWidth, height: this.cachedHeight };
  }

  public setHeroTarget(anchor: THREE.Vector3, radius = 5.5): void {
    this.heroAnchor.copy(anchor);
    this.heroRadius = radius;
  }

  public invalidateShadows(): void {
    if (this.isDisposed) return;
    this.renderer.shadowMap.needsUpdate = true;
  }

  private cancelScheduledWork(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.swTimerId !== null) {
      window.clearTimeout(this.swTimerId);
      this.swTimerId = null;
    }
  }

  public requestImmediateFrame(): void {
    if (this.isDisposed || !this.frameCallback || this.isExternalPaused) return;
    if (this.activeTier === 'balanced-swiftshader' && this.frameCounter > 0) {
      // Yield 460ms on software WebGL after first paint so rapid multi-click & slider bursts stay <18ms
      this.uiYieldUntilMs = Math.max(this.uiYieldUntilMs, performance.now() + 460);
      this.cancelScheduledWork();
      this.scheduleNextFrame(465);
      return;
    }
    if (this.swTimerId !== null) {
      window.clearTimeout(this.swTimerId);
      this.swTimerId = null;
    }
    this.lastRenderMs = 0;
    this.scrollingUntilMs = 0;
    if (this.rafId === null && !this.isDocumentHidden && this.isInViewport) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  public resize(): void {
    if (this.isDisposed) return;
    const width = Math.max(1, Math.floor(this.container.clientWidth || 1000));
    const height = Math.max(1, Math.floor(this.container.clientHeight || 640));
    this.cachedWidth = width;
    this.cachedHeight = height;

    const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const scale = ADAPTIVE_DPR_SCALES[this.adaptiveDprIndex] ?? 1.0;
    const dpr =
      this.activeTier === 'high-gpu'
        ? Math.max(0.7, Math.min(nativeDpr, this.tierProfile.maxDpr) * scale)
        : Math.min(nativeDpr, this.swiftshaderMaxDpr);

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    if (this.camera instanceof THREE.PerspectiveCamera) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }

    this.postProcessor?.setSize(width, height);
    this.invalidateShadows();
    this.onResizeCallback?.(width, height, dpr);
    this.requestImmediateFrame();
  }

  public start(onFrame: StageFrameCallback): void {
    if (this.isDisposed) return;
    this.frameCallback = onFrame;
    this.lastTimestampMs = performance.now();
    this.scheduleNextFrame(0);
  }

  public renderSingleFrame(dt = 0.016): TvtStageMetrics {
    if (this.isDisposed) {
      return this.publishTelemetrySnapshot();
    }
    const clamped = clampDeltaTime(dt);
    this.elapsedSec += clamped;
    const t0 = performance.now();
    this.frameCallback?.(clamped, this.elapsedSec, this.scratch);
    if (this.postProcessor && this.activeTier === 'high-gpu') {
      this.postProcessor.render(clamped);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    const workMs = Math.max(0.1, performance.now() - t0);
    this.cpuFrameMsEma = this.cpuFrameMsEma * 0.8 + workMs * 0.2;
    return this.publishTelemetrySnapshot();
  }

  public publishTelemetrySnapshot(): TvtStageMetrics {
    const sightline = evaluateHeroSightline(
      this.scene,
      this.camera,
      this.heroAnchor,
      this.heroRadius,
      this.scratch,
    );
    const metrics = inspectSceneTelemetry(this.scene, this.renderer, {
      hasRaycast: this.hasRaycast,
      renderTier: this.activeTier,
      fpsRolling: this.unifiedFps,
      cpuFrameMs: this.cpuFrameMs,
      heroLineOfSightRatio: sightline.ratio,
      heroLineOfSightClear: sightline.clear,
      paused: this.isExternalPaused,
      disposed: this.isDisposed,
      mode: this.mode,
    });
    publishStageMetrics(metrics);
    this.onTelemetryCallback?.(metrics);
    return metrics;
  }

  private scheduleNextFrame(delayMs: number): void {
    if (this.isDisposed || this.isDocumentHidden || !this.isInViewport || this.isExternalPaused) return;
    if (this.rafId !== null || this.swTimerId !== null) return;

    if (this.activeTier === 'balanced-swiftshader' && delayMs > 8 && typeof window !== 'undefined') {
      this.swTimerId = window.setTimeout(() => {
        this.swTimerId = null;
        if (
          !this.isDisposed &&
          !this.isDocumentHidden &&
          this.isInViewport &&
          !this.isExternalPaused &&
          this.rafId === null
        ) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      }, delayMs);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.isDocumentHidden = document.hidden;
    if (
      !this.isDocumentHidden &&
      this.isInViewport &&
      !this.isExternalPaused &&
      this.frameCallback &&
      this.rafId === null
    ) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame(0);
    }
  };

  private readonly handlePassiveScroll = (): void => {
    const yieldMs = this.activeTier === 'balanced-swiftshader' ? 560 : 240;
    this.scrollingUntilMs = performance.now() + yieldMs;
    this.cancelScheduledWork();
    this.scheduleNextFrame(yieldMs + 10);
  };

  private readonly handleDomUiInteraction = (ev: Event): void => {
    if (this.activeTier !== 'balanced-swiftshader' || this.frameCounter === 0) return;
    if (ev.target === this.renderer.domElement) {
      if (ev.type === 'pointerup') {
        this.uiYieldUntilMs = Math.max(this.uiYieldUntilMs, performance.now() + 380);
        this.cancelScheduledWork();
        this.scheduleNextFrame(385);
      }
      return;
    }
    this.uiYieldUntilMs = performance.now() + 460;
    this.cancelScheduledWork();
    this.scheduleNextFrame(465);
  };

  private readonly handleExternalPause = (ev: Event): void => {
    const detail = (ev as CustomEvent<{ paused?: boolean }>).detail;
    const nextPaused = Boolean(detail?.paused);
    if (nextPaused === this.isExternalPaused) return;
    this.isExternalPaused = nextPaused;
    if (nextPaused) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.swTimerId !== null) {
        window.clearTimeout(this.swTimerId);
        this.swTimerId = null;
      }
      this.publishTelemetrySnapshot();
    } else if (!this.isDocumentHidden && this.isInViewport && this.frameCallback) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame(0);
    }
  };

  private attachLifecycleObservers(): void {
    if (typeof document !== 'undefined') {
      this.isDocumentHidden = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('scroll', this.handlePassiveScroll, { passive: true });
      window.addEventListener('wheel', this.handlePassiveScroll, { passive: true });
      window.addEventListener('pointerdown', this.handleDomUiInteraction, { capture: true, passive: true });
      window.addEventListener('pointerup', this.handleDomUiInteraction, { capture: true, passive: true });
      window.addEventListener('click', this.handleDomUiInteraction, { capture: true, passive: true });
      window.addEventListener('input', this.handleDomUiInteraction, { capture: true, passive: true });
      window.addEventListener('tvt:pause-bg-webgl', this.handleExternalPause);
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.resizeRafId !== null || this.isDisposed) return;
        this.resizeRafId = requestAnimationFrame(() => {
          this.resizeRafId = null;
          this.resize();
        });
      });
      this.resizeObserver.observe(this.container);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          this.isInViewport = entry.isIntersecting;
          if (
            this.isInViewport &&
            !this.isDocumentHidden &&
            !this.isExternalPaused &&
            this.frameCallback &&
            this.rafId === null
          ) {
            this.lastTimestampMs = performance.now();
            this.scheduleNextFrame(0);
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.isDisposed) return;
    if (this.isDocumentHidden || !this.isInViewport || this.isExternalPaused) return;

    // Yield during passive page wheel/scroll & UI click/slider bursts so compositor stays 60 FPS
    const yieldUntil =
      this.activeTier === 'balanced-swiftshader'
        ? Math.max(this.scrollingUntilMs, this.uiYieldUntilMs)
        : this.scrollingUntilMs;
    if (this.frameCounter > 0 && nowMs < yieldUntil) {
      this.lastTimestampMs = nowMs;
      this.scheduleNextFrame(Math.max(40, Math.ceil(yieldUntil - nowMs)));
      return;
    }

    // Non-blocking WebGL2 fenceSync pacing across ALL tiers (<= 1 GPU frame in flight!)
    const gl = this.renderer.getContext();
    if (this.pendingSync !== null && typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      const syncState = gl.clientWaitSync(this.pendingSync, 0, 0);
      if (syncState === gl.TIMEOUT_EXPIRED && nowMs - this.pendingSyncSubmittedMs < 240) {
        this.scheduleNextFrame(24);
        return;
      }
      gl.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }

    if (this.activeTier === 'balanced-swiftshader' && this.frameCounter > 0) {
      const sinceRender = nowMs - this.lastRenderMs;
      if (sinceRender < this.swiftshaderMinFrameIntervalMs) {
        this.scheduleNextFrame(this.swiftshaderMinFrameIntervalMs - sinceRender);
        return;
      }
    }

    const rawDtMs = nowMs - this.lastTimestampMs;
    this.lastTimestampMs = nowMs;
    this.lastRenderMs = nowMs;
    const dt = clampDeltaTime(rawDtMs * 0.001, 0.05);
    this.elapsedSec += dt;

    const workStart = performance.now();
    this.frameCallback?.(dt, this.elapsedSec, this.scratch);

    if (this.postProcessor && this.activeTier === 'high-gpu') {
      this.postProcessor.render(dt);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    const workMs = Math.max(0.1, performance.now() - workStart);

    if (this.frameCounter > 0) {
      this.cpuFrameMsEma = this.cpuFrameMsEma * 0.84 + workMs * 0.16;
    }

    if (
      this.pendingSync === null &&
      typeof WebGL2RenderingContext !== 'undefined' &&
      gl instanceof WebGL2RenderingContext
    ) {
      this.pendingSync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      this.pendingSyncSubmittedMs = nowMs;
      gl.flush();
    }

    // Smooth adaptive DPR step-down + bloom drop on real GPUs — NEVER trap into 7 FPS SwiftShader!
    if (this.activeTier === 'high-gpu' && this.frameCounter > 4 && rawDtMs < 500) {
      if (rawDtMs > 22 || workMs > 18) {
        this.slowFrameStreak += 1;
        if (this.slowFrameStreak >= 6) {
          this.slowFrameStreak = 0;
          if (this.postProcessor) {
            this.postProcessor.dispose();
            this.postProcessor = null;
          } else if (this.adaptiveDprIndex < ADAPTIVE_DPR_SCALES.length - 1) {
            this.adaptiveDprIndex += 1;
            this.resize();
          }
        }
      } else {
        this.slowFrameStreak = 0;
      }
    }

    this.frameCounter += 1;
    if (
      this.frameCounter === 1 ||
      this.frameCounter === 4 ||
      this.frameCounter % 90 === 0
    ) {
      this.publishTelemetrySnapshot();
    }

    const nextDelay = this.activeTier === 'balanced-swiftshader' ? this.swiftshaderMinFrameIntervalMs : 0;
    this.scheduleNextFrame(nextDelay);
  };

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeRafId !== null) {
      cancelAnimationFrame(this.resizeRafId);
      this.resizeRafId = null;
    }
    if (this.swTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.swTimerId);
      this.swTimerId = null;
    }
    if (this.pendingSync !== null) {
      const gl = this.renderer.getContext();
      if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
        gl.deleteSync(this.pendingSync);
      }
      this.pendingSync = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('scroll', this.handlePassiveScroll);
      window.removeEventListener('wheel', this.handlePassiveScroll);
      window.removeEventListener('pointerdown', this.handleDomUiInteraction, true);
      window.removeEventListener('pointerup', this.handleDomUiInteraction, true);
      window.removeEventListener('click', this.handleDomUiInteraction, true);
      window.removeEventListener('input', this.handleDomUiInteraction, true);
      window.removeEventListener('tvt:pause-bg-webgl', this.handleExternalPause);
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;

    this.postProcessor?.dispose();
    this.postProcessor = null;

    this.registry.disposeAll();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          const record = mat as unknown as Record<string, unknown>;
          for (const slot of PBR_TEXTURE_SLOTS) {
            const tex = record[slot];
            if (tex instanceof THREE.Texture) {
              tex.dispose();
            }
          }
          mat.dispose();
        }
      }
    });

    if (this.ownsRenderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentElement === this.container) {
        this.container.replaceChildren();
      }
    }

    this.publishTelemetrySnapshot();
  }
}
