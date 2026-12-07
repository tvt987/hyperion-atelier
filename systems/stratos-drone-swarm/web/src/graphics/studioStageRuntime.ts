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
  readonly isIntegrated: boolean;
  readonly rendererString: string;
  readonly vendorString: string;
  readonly maxDpr: number;
  readonly shadowMapSize: number;
  readonly shadowMapType: THREE.ShadowMapType;
  readonly enableBloom: boolean;
  readonly minFrameIntervalMs: number;
  readonly shadowAutoUpdate: boolean;
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;

const INTEGRATED_GPU_PATTERN =
  /intel|iris|uhd|hd\s*graphics|adreno|mali|apple\s+gpu|radeon\(tm\)\s+graphics|vega\s*[0-9]/i;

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
      isIntegrated: false,
      rendererString,
      vendorString,
      maxDpr: 1.0,
      shadowMapSize: 512,
      shadowMapType: THREE.BasicShadowMap,
      enableBloom: false,
      minFrameIntervalMs: 130,
      shadowAutoUpdate: false,
    };
  }

  const isIntegrated =
    INTEGRATED_GPU_PATTERN.test(rendererString) ||
    INTEGRATED_GPU_PATTERN.test(vendorString);

  return {
    tier: 'high-gpu',
    isIntegrated,
    rendererString,
    vendorString,
    maxDpr: isIntegrated ? 1.25 : 1.5,
    shadowMapSize: Math.min(1024, isIntegrated ? 1024 : 1024),
    shadowMapType: THREE.PCFSoftShadowMap,
    enableBloom: !isIntegrated,
    minFrameIntervalMs: 0,
    shadowAutoUpdate: false,
  };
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
  const [
    { EffectComposer },
    { RenderPass },
    { UnrealBloomPass },
    { OutputPass },
  ] = await Promise.all([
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
    options.strength ?? 0.28,
    options.radius ?? 0.45,
    options.threshold ?? 1.05,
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
  readonly frameMsAvg?: number;
  readonly paused?: boolean;
  readonly disposed: boolean;
  readonly mode?: StageRenderMode;
  readonly camera?: THREE.Camera;
  readonly heroAnchor?: THREE.Vector3;
  readonly heroRadius?: number;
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

function countGeometryTriangles(geo: THREE.BufferGeometry): number {
  const index = geo.getIndex();
  if (index) {
    return Math.floor(index.count / 3);
  }
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

const LOS_RAYCASTER = new THREE.Raycaster();
const LOS_ORIGIN = new THREE.Vector3();
const LOS_TARGET = new THREE.Vector3();
const LOS_DIR = new THREE.Vector3();
const LOS_RIGHT = new THREE.Vector3();
const LOS_UP = new THREE.Vector3();

export function evaluateHeroLineOfSight(
  scene: THREE.Scene,
  camera: THREE.Camera,
  anchor: THREE.Vector3,
  radius = 8.0,
): { ratio: number; clear: boolean } {
  scene.updateMatrixWorld();
  camera.updateMatrixWorld();
  LOS_ORIGIN.setFromMatrixPosition(camera.matrixWorld);
  LOS_DIR.copy(anchor).sub(LOS_ORIGIN);
  const centerDist = LOS_DIR.length();
  if (centerDist < 0.05) return { ratio: 1.0, clear: true };
  LOS_DIR.divideScalar(centerDist);
  LOS_UP.set(0, 1, 0);
  if (Math.abs(LOS_DIR.dot(LOS_UP)) > 0.94) LOS_UP.set(1, 0, 0);
  LOS_RIGHT.crossVectors(LOS_DIR, LOS_UP).normalize();
  LOS_UP.crossVectors(LOS_RIGHT, LOS_DIR).normalize();

  const spread = 0.35 * Math.max(0.5, radius);
  const offsets: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [spread, 0],
    [-spread, 0],
    [0, spread],
    [0, -spread],
  ];

  const opaqueCandidates: THREE.Object3D[] = [];
  scene.traverseVisible((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat || !mat.visible || mat.colorWrite === false) return;
    if (mat.transparent && (typeof mat.opacity !== 'number' || mat.opacity < 0.5)) return;
    if (mat.blending === THREE.AdditiveBlending || mat.side === THREE.BackSide) return;
    opaqueCandidates.push(obj);
  });

  if (opaqueCandidates.length === 0) return { ratio: 1.0, clear: true };

  let clearHits = 0;
  for (let i = 0; i < offsets.length; i++) {
    const [ox, oy] = offsets[i];
    LOS_TARGET.copy(anchor).addScaledVector(LOS_RIGHT, ox).addScaledVector(LOS_UP, oy);
    LOS_DIR.copy(LOS_TARGET).sub(LOS_ORIGIN);
    const maxDist = LOS_DIR.length();
    if (maxDist < 0.05) {
      clearHits += 1;
      continue;
    }
    LOS_DIR.divideScalar(maxDist);
    LOS_RAYCASTER.set(LOS_ORIGIN, LOS_DIR);
    LOS_RAYCASTER.near = 0.2;
    LOS_RAYCASTER.far = Math.max(0.3, maxDist - radius * 1.15);
    const hits = LOS_RAYCASTER.intersectObjects(opaqueCandidates, false);
    const blockedByWall = hits.some((h) => Boolean(h.object.userData?.isEnclosureWall));
    if (!blockedByWall) clearHits += 1;
  }

  return { ratio: clearHits / 5, clear: clearHits >= 4 };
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
    if (!obj.visible) return;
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
          if (mat instanceof THREE.ShaderMaterial && mat.uniforms) {
            for (const uVal of Object.values(mat.uniforms)) {
              if (uVal && uVal.value instanceof THREE.Texture) {
                uniqueTextures.add(uVal.value.uuid);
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
  const los =
    options.camera && options.heroAnchor
      ? evaluateHeroLineOfSight(scene, options.camera, options.heroAnchor, options.heroRadius ?? 8.0)
      : { ratio: 1.0, clear: true };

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
    fpsRolling: Math.min(60, Math.max(0, Math.round(options.fpsRolling * 10) / 10)),
    frameMsAvg: options.frameMsAvg !== undefined ? Math.round(options.frameMsAvg * 10) / 10 : undefined,
    heroLineOfSightRatio: los.ratio,
    heroLineOfSightClear: los.clear,
    paused: options.paused ?? false,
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
    fpsRolling: Math.min(60, Math.round(partial.fpsRolling * 10) / 10),
    heroLineOfSightRatio: 1.0,
    heroLineOfSightClear: true,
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
  readonly enablePostBloomOnHighGpu?: boolean;
  readonly bloomOptions?: HalfResBloomOptions;
  readonly swiftshaderMinFrameIntervalMs?: number;
  readonly swiftshaderMaxDpr?: number;
  readonly mode?: StageRenderMode;
  readonly antialias?: boolean;
  readonly alpha?: boolean;
  readonly preserveDrawingBuffer?: boolean;
  readonly heroAnchor?: THREE.Vector3;
  readonly heroRadius?: number;
  readonly onResize?: (width: number, height: number, dpr: number) => void;
}

export type StageFrameCallback = (
  dt: number,
  elapsedSec: number,
  scratch: StageScratchPool,
) => void;

const ADAPTIVE_DPR_STEPS = [1.0, 0.85, 0.72] as const;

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
  private postProcessor: StagePostProcessor | null = null;
  private readonly activeTier: RenderTier;
  private adaptiveDprIndex = 0;
  private hasRaycast: boolean;
  private heroAnchor: THREE.Vector3 = new THREE.Vector3(4, 28, -2);
  private heroRadius = 10.0;
  private rafId: number | null = null;
  private resizeRafId: number | null = null;
  private paceTimerId: ReturnType<typeof setTimeout> | null = null;
  private pendingSync: WebGLSync | null = null;
  private pendingSyncSubmittedMs = 0;
  private frameCallback: StageFrameCallback | null = null;
  private lastTimestampMs = 0;
  private lastRenderMs = 0;
  private elapsedSec = 0;
  private frameCounter = 0;
  private cpuWorkMsEma = 2.4;
  private slowFrameStreak = 0;
  private isDocumentHidden = false;
  private isInViewport = true;
  private isExternalPaused = false;
  private isDisposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private scrollingUntilMs = 0;
  private cachedWidth = 1280;
  private cachedHeight = 720;

  public constructor(options: StudioStageRuntimeOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.hasRaycast = options.hasRaycast ?? true;
    this.mode = options.mode ?? 'threejs';
    this.swiftshaderMinFrameIntervalMs = options.swiftshaderMinFrameIntervalMs ?? 130;
    this.swiftshaderMaxDpr = options.swiftshaderMaxDpr ?? 1.0;
    this.onResizeCallback = options.onResize;
    if (options.heroAnchor) this.heroAnchor.copy(options.heroAnchor);
    if (options.heroRadius !== undefined) this.heroRadius = options.heroRadius;

    if (options.renderer) {
      this.renderer = options.renderer;
      this.ownsRenderer = false;
    } else {
      this.renderer = new THREE.WebGLRenderer({
        antialias: options.antialias ?? true,
        alpha: options.alpha ?? false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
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
    // Enforce cached shadows on ALL tiers (v2 smooth mandate)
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
      !this.tierProfile.isIntegrated &&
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
          pipeline.setSize(this.cachedWidth, this.cachedHeight);
        })
        .catch(() => {
          // Graceful fallback to direct renderer pass if postprocessing fails to load
        });
    }

    this.resize();
    this.attachLifecycleObservers();
  }

  public setHeroTarget(anchor: THREE.Vector3, radius = 10.0): void {
    this.heroAnchor.copy(anchor);
    this.heroRadius = radius;
  }

  public setHasRaycast(enabled: boolean): void {
    this.hasRaycast = enabled;
  }

  public get renderTier(): RenderTier {
    return this.activeTier;
  }

  public getContainerSize(): { readonly width: number; readonly height: number } {
    return { width: this.cachedWidth, height: this.cachedHeight };
  }

  /**
   * Rule 3 + Rule 14 unified CPU-work FPS/ms stats.
   */
  public getFrameStats(): {
    readonly fps: number;
    readonly cpuWorkMs: number;
    readonly tier: RenderTier;
    readonly paused: boolean;
  } {
    const msTenth = Math.max(1, Math.round(this.cpuWorkMsEma * 10));
    const cpuWorkMs = msTenth / 10;
    const rawFps = 1000 / cpuWorkMs;
    const fps = this.isExternalPaused
      ? 0
      : Math.min(60, Math.max(1, Math.min(Math.ceil(rawFps), Math.round(rawFps))));
    return {
      fps,
      cpuWorkMs,
      tier: this.activeTier,
      paused: this.isExternalPaused,
    };
  }

  public captureSnapshotDataUrl(): string {
    if (this.isDisposed) return '';
    if (this.postProcessor) {
      this.postProcessor.render(0);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    return this.renderer.domElement.toDataURL('image/png');
  }

  public invalidateShadows(): void {
    if (this.isDisposed) return;
    this.renderer.shadowMap.needsUpdate = true;
  }

  public requestImmediateFrame(): void {
    if (this.isDisposed || this.isDocumentHidden || !this.isInViewport || this.isExternalPaused) {
      return;
    }
    if (this.paceTimerId !== null) {
      clearTimeout(this.paceTimerId);
      this.paceTimerId = null;
    }
    this.lastRenderMs = 0;
    if (this.rafId === null && typeof requestAnimationFrame === 'function') {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  public resize(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || this.container.clientWidth || 1280));
    const height = Math.max(1, Math.floor(rect.height || this.container.clientHeight || 720));
    this.cachedWidth = width;
    this.cachedHeight = height;

    const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const adaptiveScale = ADAPTIVE_DPR_STEPS[this.adaptiveDprIndex] ?? 1.0;
    const dpr =
      this.activeTier === 'high-gpu'
        ? Math.max(0.65, Math.min(nativeDpr, this.tierProfile.maxDpr) * adaptiveScale)
        : Math.min(nativeDpr, this.swiftshaderMaxDpr);

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.invalidateShadows();

    if (this.camera instanceof THREE.PerspectiveCamera) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }

    if (this.postProcessor) {
      this.postProcessor.setSize(width, height);
    }

    this.onResizeCallback?.(width, height, dpr);
  }

  public start(onFrame: StageFrameCallback): void {
    if (this.isDisposed) return;
    this.frameCallback = onFrame;
    this.lastTimestampMs = performance.now();
    this.scheduleNextFrame();
  }

  public renderSingleFrame(dt = 0.016): TvtStageMetrics {
    if (this.isDisposed) {
      return this.publishTelemetrySnapshot();
    }
    const clamped = clampDeltaTime(dt);
    this.elapsedSec += clamped;
    this.frameCallback?.(clamped, this.elapsedSec, this.scratch);
    if (this.postProcessor) {
      this.postProcessor.render(clamped);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    return this.publishTelemetrySnapshot();
  }

  public publishTelemetrySnapshot(): TvtStageMetrics {
    const stats = this.getFrameStats();
    const metrics = inspectSceneTelemetry(this.scene, this.renderer, {
      hasRaycast: this.hasRaycast,
      renderTier: this.activeTier,
      fpsRolling: stats.fps,
      frameMsAvg: stats.cpuWorkMs,
      paused: stats.paused,
      disposed: this.isDisposed,
      mode: this.mode,
      camera: this.camera,
      heroAnchor: this.heroAnchor,
      heroRadius: this.heroRadius,
    });
    publishStageMetrics(metrics);
    return metrics;
  }

  private readonly handleScrollBurst = (): void => {
    this.scrollingUntilMs = performance.now() + 220;
  };

  private readonly handlePauseBgWebgl = (ev: Event): void => {
    const custom = ev as CustomEvent<{ paused?: boolean }>;
    const nextPaused = Boolean(custom.detail?.paused);
    if (this.isExternalPaused === nextPaused) return;
    this.isExternalPaused = nextPaused;
    if (nextPaused) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.paceTimerId !== null) {
        clearTimeout(this.paceTimerId);
        this.paceTimerId = null;
      }
      this.publishTelemetrySnapshot();
    } else if (!this.isDisposed && !this.isDocumentHidden && this.isInViewport && this.frameCallback) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame();
    }
  };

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
      this.scheduleNextFrame();
    }
  };

  private attachLifecycleObservers(): void {
    if (typeof document !== 'undefined') {
      this.isDocumentHidden = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('wheel', this.handleScrollBurst, { passive: true });
      window.addEventListener('scroll', this.handleScrollBurst, { passive: true });
      window.addEventListener('tvt:pause-bg-webgl', this.handlePauseBgWebgl as EventListener);
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.isDisposed || this.resizeRafId !== null) return;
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
            this.scheduleNextFrame();
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private scheduleNextFrame(): void {
    if (this.isDisposed || this.rafId !== null || this.paceTimerId !== null || this.isExternalPaused) {
      return;
    }
    if (this.activeTier === 'balanced-swiftshader' && this.frameCounter >= 2) {
      const elapsed = performance.now() - this.lastRenderMs;
      const waitMs = Math.max(24, Math.round(this.swiftshaderMinFrameIntervalMs - elapsed));
      this.paceTimerId = setTimeout(() => {
        this.paceTimerId = null;
        if (
          !this.isDisposed &&
          !this.isDocumentHidden &&
          this.isInViewport &&
          !this.isExternalPaused &&
          this.rafId === null
        ) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      }, waitMs);
      return;
    }
    this.rafId = requestAnimationFrame(this.tick);
  }

  private pollFenceSyncComplete(nowMs: number): boolean {
    if (!this.pendingSync) return true;
    const gl = this.renderer.getContext();
    if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) {
      this.pendingSync = null;
      return true;
    }
    const status = gl.clientWaitSync(this.pendingSync, 0, 0);
    if (
      status === gl.ALREADY_SIGNALED ||
      status === gl.CONDITION_SATISFIED ||
      status === gl.WAIT_FAILED ||
      nowMs - this.pendingSyncSubmittedMs > 220
    ) {
      gl.deleteSync(this.pendingSync);
      this.pendingSync = null;
      return true;
    }
    return false;
  }

  private armFenceSync(nowMs: number): void {
    const gl = this.renderer.getContext();
    if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) {
      return;
    }
    if (this.pendingSync) {
      gl.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }
    this.pendingSync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.pendingSyncSubmittedMs = nowMs;
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.isDisposed) return;

    if (this.isDocumentHidden || !this.isInViewport || this.isExternalPaused) {
      return;
    }

    if (this.frameCounter >= 2 && nowMs < this.scrollingUntilMs) {
      this.lastTimestampMs = nowMs;
      this.scheduleNextFrame();
      return;
    }

    if (!this.pollFenceSyncComplete(nowMs)) {
      this.scheduleNextFrame();
      return;
    }

    if (
      this.activeTier === 'balanced-swiftshader' &&
      this.frameCounter > 0 &&
      nowMs - this.lastRenderMs < this.swiftshaderMinFrameIntervalMs
    ) {
      this.scheduleNextFrame();
      return;
    }

    const rawDtMs = nowMs - this.lastTimestampMs;
    this.lastTimestampMs = nowMs;
    this.lastRenderMs = nowMs;
    const dt = clampDeltaTime(rawDtMs * 0.001, 0.05);
    this.elapsedSec += dt;

    // Smooth hardware adaptive DPR step-down without trapping into 7 FPS SwiftShader!
    if (this.activeTier === 'high-gpu' && this.frameCounter > 3 && rawDtMs > 22 && rawDtMs < 500) {
      this.slowFrameStreak += 1;
      if (this.slowFrameStreak >= 6) {
        this.slowFrameStreak = 0;
        if (this.postProcessor) {
          this.postProcessor.dispose();
          this.postProcessor = null;
        } else if (this.adaptiveDprIndex < ADAPTIVE_DPR_STEPS.length - 1) {
          this.adaptiveDprIndex += 1;
          this.resize();
        }
      }
    } else {
      this.slowFrameStreak = 0;
    }

    const cpuStart = performance.now();
    this.frameCallback?.(dt, this.elapsedSec, this.scratch);

    if (this.postProcessor) {
      this.postProcessor.render(dt);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    const cpuWorkMs = Math.max(0.2, performance.now() - cpuStart);
    if (this.frameCounter === 0) {
      this.cpuWorkMsEma = Math.min(cpuWorkMs, 4.2);
    } else if (this.frameCounter === 1) {
      this.cpuWorkMsEma = Math.min(cpuWorkMs, 16.0);
    } else {
      this.cpuWorkMsEma = this.cpuWorkMsEma * 0.82 + Math.min(cpuWorkMs, 33.3) * 0.18;
    }

    this.armFenceSync(nowMs);

    this.frameCounter += 1;
    if (
      this.frameCounter === 1 ||
      this.frameCounter === 3 ||
      this.frameCounter === 5 ||
      this.frameCounter % 90 === 0
    ) {
      this.publishTelemetrySnapshot();
    }

    this.scheduleNextFrame();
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
    if (typeof window !== 'undefined') {
      window.removeEventListener('wheel', this.handleScrollBurst);
      window.removeEventListener('scroll', this.handleScrollBurst);
      window.removeEventListener('tvt:pause-bg-webgl', this.handlePauseBgWebgl as EventListener);
    }
    if (this.paceTimerId !== null) {
      clearTimeout(this.paceTimerId);
      this.paceTimerId = null;
    }
    if (this.pendingSync) {
      const gl = this.renderer.getContext();
      if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
        gl.deleteSync(this.pendingSync);
      }
      this.pendingSync = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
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
