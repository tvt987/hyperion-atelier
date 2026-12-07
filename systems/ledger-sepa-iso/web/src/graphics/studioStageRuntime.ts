import * as THREE from 'three';
import {
  ClientPerfTelemetryGuard,
  type TextContentTarget,
} from './clientPerfTelemetryGuard';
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
  frameMsAvg: number;
  cpuRenderMs: number;
  warmupFramesSkipped: number;
  heroLineOfSightRatio: number;
  heroLineOfSightClear: boolean;
  paused: boolean;
  disposed: boolean;
}

declare global {
  interface Window {
    __TVT_STAGE_METRICS__?: TvtStageMetrics;
  }
}

export interface RenderTierProfile {
  readonly tier: RenderTier;
  readonly rendererString: string;
  readonly vendorString: string;
  readonly maxDpr: number;
  readonly shadowMapSize: number;
  readonly shadowMapType: THREE.ShadowMapType;
  readonly minFrameIntervalMs: number;
  readonly shadowAutoUpdate: boolean;
  readonly postProcessingAllowed: boolean;
}

export interface ShadowTierConfig {
  readonly mapSize: number;
  readonly shadowType: THREE.ShadowMapType;
  readonly autoUpdate: boolean;
  readonly postProcessingAllowed: boolean;
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;

const INTEGRATED_GPU_PATTERN =
  /intel|uhd|iris|radeon\s+graphics|radeon\(tm\)\s+vega|vega\s+\d|mali|adreno|powervr/i;

/**
 * Wave 19E Zero-Lag shadow & postprocessing tier matrix:
 * - Discrete GPU: <= 1024 shadow map (PCFSoftShadowMap), lazy postprocessing allowed only on demand.
 * - Integrated GPU: <= 1024 shadow map (on-demand shadow updates), postprocessing bypassed.
 * - SwiftShader / Software WebGL: 512 shadow map + THREE.BasicShadowMap, postprocessing bypassed.
 */
export function resolveShadowTierConfig(
  tier: RenderTier,
  isIntegratedGpu = false,
): ShadowTierConfig {
  if (tier === 'balanced-swiftshader') {
    return {
      mapSize: 512,
      shadowType: THREE.BasicShadowMap,
      autoUpdate: false,
      postProcessingAllowed: false,
    };
  }
  return {
    mapSize: 1024,
    shadowType: THREE.PCFSoftShadowMap,
    autoUpdate: !isIntegratedGpu,
    postProcessingAllowed: !isIntegratedGpu,
  };
}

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
      // Masked renderer info fallback
    }
  }

  const isSoftware =
    !gl ||
    SOFTWARE_GPU_PATTERN.test(rendererString) ||
    SOFTWARE_GPU_PATTERN.test(vendorString);

  if (isSoftware) {
    const shadowCfg = resolveShadowTierConfig('balanced-swiftshader', false);
    return {
      tier: 'balanced-swiftshader',
      rendererString,
      vendorString,
      maxDpr: 1.0,
      shadowMapSize: shadowCfg.mapSize,
      shadowMapType: shadowCfg.shadowType,
      minFrameIntervalMs: 145,
      shadowAutoUpdate: shadowCfg.autoUpdate,
      postProcessingAllowed: shadowCfg.postProcessingAllowed,
    };
  }

  const isIntegrated = INTEGRATED_GPU_PATTERN.test(rendererString);
  const shadowCfg = resolveShadowTierConfig('high-gpu', isIntegrated);
  return {
    tier: 'high-gpu',
    rendererString,
    vendorString,
    maxDpr: isIntegrated ? 1.25 : 2.0,
    shadowMapSize: shadowCfg.mapSize,
    shadowMapType: shadowCfg.shadowType,
    minFrameIntervalMs: 0,
    shadowAutoUpdate: shadowCfg.autoUpdate,
    postProcessingAllowed: shadowCfg.postProcessingAllowed,
  };
}

/**
 * Wave 19E postprocessing bypass guard: always bypasses heavy multi-pass bloom/postprocessing
 * on SwiftShader and integrated GPUs so frame pacing stays locked at 60 FPS.
 */
export function shouldBypassPostProcessing(
  tierProfile: Pick<RenderTierProfile, 'tier' | 'postProcessingAllowed'>,
): boolean {
  return tierProfile.tier === 'balanced-swiftshader' || !tierProfile.postProcessingAllowed;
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
  };
}

export function clampDeltaTime(rawDtSeconds: number, maxDt = 0.05): number {
  const safe = Math.min(Math.max(rawDtSeconds, 0), maxDt);
  return Number.isFinite(safe) ? safe : 0;
}

export function dampFactor(speed: number, dt: number): number {
  return 1 - Math.exp(-6.5 * dt * (Math.max(0, speed) / 6.5));
}

export function dampValue(current: number, target: number, speed: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-Math.max(0, speed) * dt));
}

export function dampVector3(
  current: THREE.Vector3,
  target: THREE.Vector3,
  speed: number,
  dt: number,
): THREE.Vector3 {
  const alpha = 1 - Math.exp(-Math.max(0, speed) * dt);
  current.x += (target.x - current.x) * alpha;
  current.y += (target.y - current.y) * alpha;
  current.z += (target.z - current.z) * alpha;
  return current;
}

const PBR_TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'bumpMap',
  'emissiveMap',
  'aoMap',
] as const;

function countGeometryTriangles(geo: THREE.BufferGeometry): number {
  const index = geo.getIndex();
  if (index) return Math.floor(index.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

function isOpaqueMaterial(mat: THREE.Material | THREE.Material[]): boolean {
  const arr = Array.isArray(mat) ? mat : [mat];
  return arr.some((m) => !m.transparent || m.opacity >= 0.5);
}

/**
 * Rule 13: 5-Ray Hero Frustum Line-of-Sight Stencil check from camera to
 * [center, center +/- 0.35*R*right, center +/- 0.35*R*up], skipping transparent overlays.
 */
export function evaluateHeroLineOfSight(
  scene: THREE.Scene,
  camera: THREE.Camera,
  heroAnchor: THREE.Vector3,
  heroRadius: number,
  scratch: StageScratchPool,
): { ratio: number; clear: boolean } {
  camera.updateMatrixWorld();
  const right = scratch.vec3A.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
  const up = scratch.vec3B.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
  const offset = heroRadius * 0.35;

  const targets: readonly [number, number, number][] = [
    [heroAnchor.x, heroAnchor.y, heroAnchor.z],
    [heroAnchor.x + right.x * offset, heroAnchor.y + right.y * offset, heroAnchor.z + right.z * offset],
    [heroAnchor.x - right.x * offset, heroAnchor.y - right.y * offset, heroAnchor.z - right.z * offset],
    [heroAnchor.x + up.x * offset, heroAnchor.y + up.y * offset, heroAnchor.z + up.z * offset],
    [heroAnchor.x - up.x * offset, heroAnchor.y - up.y * offset, heroAnchor.z - up.z * offset],
  ];

  const opaqueMeshes: THREE.Object3D[] = [];
  scene.traverse((obj) => {
    if (!obj.visible) return;
    if (obj instanceof THREE.Mesh && isOpaqueMaterial(obj.material)) {
      opaqueMeshes.push(obj);
    }
  });

  let clearHits = 0;
  for (const [tx, ty, tz] of targets) {
    const dir = scratch.vec3C.set(tx, ty, tz).sub(camera.position);
    const distToTarget = dir.length();
    if (distToTarget < 1e-4) {
      clearHits++;
      continue;
    }
    dir.divideScalar(distToTarget);
    scratch.raycaster.set(camera.position, dir);
    scratch.raycaster.far = distToTarget + heroRadius * 1.5;
    const hits = scratch.raycaster.intersectObjects(opaqueMeshes, false);
    const first = hits[0];
    if (!first) {
      clearHits++;
      continue;
    }
    let cur: THREE.Object3D | null = first.object;
    let hitHero = false;
    while (cur) {
      if (cur.userData?.isHeroSubject === true) {
        hitHero = true;
        break;
      }
      cur = cur.parent;
    }
    if (hitHero || first.distance >= distToTarget - heroRadius * 0.65) {
      clearHits++;
    }
  }

  const ratio = Number((clearHits / 5).toFixed(2));
  return { ratio, clear: clearHits >= 4 };
}

export function publishStageMetrics(metrics: TvtStageMetrics): void {
  if (typeof window !== 'undefined') {
    window.__TVT_STAGE_METRICS__ = metrics;
  }
}

export interface StudioStageRuntimeOptions {
  readonly container: HTMLElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly fpsElement?: TextContentTarget | null;
  readonly hasRaycast?: boolean;
  readonly swiftshaderMinFrameIntervalMs?: number;
  readonly swiftshaderMaxDpr?: number;
  readonly heroAnchor?: THREE.Vector3;
  readonly heroRadius?: number;
  readonly onResize?: (width: number, height: number, dpr: number) => void;
}

export type StageFrameCallback = (
  dt: number,
  elapsedSec: number,
  scratch: StageScratchPool,
) => void;

export class StudioStageRuntime {
  public readonly container: HTMLElement;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly tierProfile: RenderTierProfile;
  public readonly registry = new DisposableRegistry();
  public readonly scratch: StageScratchPool = createScratchPool();
  public readonly telemetryGuard: ClientPerfTelemetryGuard;

  private readonly swiftshaderMinFrameIntervalMs: number;
  private readonly swiftshaderMaxDpr: number;
  private heroAnchor: THREE.Vector3;
  private heroRadius: number;
  private readonly onResizeCallback?: (width: number, height: number, dpr: number) => void;

  private activeTier: RenderTier;
  private hasRaycast: boolean;
  private rafId: number | null = null;
  private yieldTimerId: ReturnType<typeof setTimeout> | null = null;
  private pendingSync: WebGLSync | null = null;
  private pendingSyncCreatedMs = 0;
  private frameCallback: StageFrameCallback | null = null;
  private lastTimestampMs = 0;
  private elapsedSec = 0;
  private frameCounter = 0;
  private lastWidth = 0;
  private lastHeight = 0;
  private lastDpr = 0;
  private isDocumentHidden = false;
  private isInViewport = true;
  private reducedMotion = false;
  private isDisposed = false;
  private isPaused = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  // Wave 15 v2: Real-GPU Adaptive Smoothness
  private hwDprScale = 1.0;
  private isModalPaused = false;
  private resizeRafId: number | null = null;
  private hwSlowStreak = 0;
  private hwLastTickMs = 0;
  private scrollingUntilMs = 0;
  private mediaQuery: MediaQueryList | null = null;

  public constructor(options: StudioStageRuntimeOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.hasRaycast = options.hasRaycast ?? true;
    this.swiftshaderMinFrameIntervalMs = options.swiftshaderMinFrameIntervalMs ?? 145;
    this.swiftshaderMaxDpr = options.swiftshaderMaxDpr ?? 1.0;
    this.heroAnchor = options.heroAnchor?.clone() ?? new THREE.Vector3(0, 2.5, -3.5);
    this.heroRadius = options.heroRadius ?? 7.2;
    this.onResizeCallback = options.onResize;

    // Rule 10: ALWAYS preserveDrawingBuffer: false
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });

    const gl = this.renderer.getContext();
    this.tierProfile = detectRenderTier(gl);
    this.activeTier = this.tierProfile.tier;

    this.telemetryGuard = new ClientPerfTelemetryGuard({
      skipFirstN: 6,
      windowSize: 16,
      domUpdateStride: 2,
      tierLabel: this.activeTier === 'high-gpu' ? 'GPU' : 'SW',
    });
    if (options.fpsElement) {
      this.telemetryGuard.bindElement(options.fpsElement);
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.tierProfile.shadowMapType;
    this.renderer.shadowMap.autoUpdate = this.tierProfile.shadowAutoUpdate;
    this.renderer.shadowMap.needsUpdate = true;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.container.replaceChildren(canvas);

    this.resize();
    this.attachLifecycleObservers();
  }

  public get renderTier(): RenderTier {
    return this.activeTier;
  }

  public bindFpsElement(el: TextContentTarget | null): void {
    this.telemetryGuard.bindElement(el);
  }

  public setHeroBounds(anchor: THREE.Vector3, radius: number): void {
    this.heroAnchor.copy(anchor);
    this.heroRadius = radius;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    this.telemetryGuard.setPaused(paused);
  }

  public invalidateShadows(): void {
    if (this.isDisposed) return;
    if (!this.renderer.shadowMap.needsUpdate) {
      this.renderer.shadowMap.needsUpdate = true;
      if (this.telemetryGuard.getSnapshot().warmupFramesSkipped >= 6) {
        this.telemetryGuard.skipNextFrames(2);
      }
    }
  }

  public resize(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || this.container.clientWidth || 980));
    const height = Math.max(1, Math.floor(rect.height || this.container.clientHeight || 610));
    const nativeDpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const dpr =
      this.activeTier === 'high-gpu'
        ? Math.min(nativeDpr, 2)
        : Math.min(nativeDpr, this.swiftshaderMaxDpr);

    if (width === this.lastWidth && height === this.lastHeight && dpr === this.lastDpr) {
      return;
    }
    this.lastWidth = width;
    this.lastHeight = height;
    this.lastDpr = dpr;

    const effectiveDpr =
      this.activeTier === 'high-gpu'
        ? Math.max(0.85, Math.min(dpr, this.isIntegratedHardwareGpu() ? 1.25 : 1.5) * this.hwDprScale)
        : dpr;
    this.renderer.setPixelRatio(effectiveDpr);
    this.renderer.setSize(width, height, false);
    this.invalidateShadows();

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.onResizeCallback?.(width, height, dpr);
  }

  public start(onFrame: StageFrameCallback): void {
    if (this.isDisposed) return;
    this.frameCallback = onFrame;
    this.lastTimestampMs = performance.now();
    this.scheduleNextFrame(false);
  }

  public publishTelemetrySnapshot(): TvtStageMetrics {
    const uniqueShaders = new Set<string>();
    const uniqueTextures = new Set<string>();
    let walkedTriangles = 0;
    let sceneHasShadowCaster = false;

    if (this.scene.environment instanceof THREE.Texture) {
      uniqueTextures.add(this.scene.environment.uuid);
    }

    this.scene.traverse((obj) => {
      if (!obj.visible) return;
      if (obj instanceof THREE.Light && obj.castShadow) {
        sceneHasShadowCaster = true;
      }
      if (obj instanceof THREE.Mesh) {
        if (obj.castShadow || obj.receiveShadow) {
          sceneHasShadowCaster = true;
        }
        const geoTris = countGeometryTriangles(obj.geometry);
        walkedTriangles += obj instanceof THREE.InstancedMesh ? geoTris * obj.count : geoTris;

        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          if (mat instanceof THREE.ShaderMaterial || Boolean(mat.userData?.tvtCustomShader)) {
            const tag =
              typeof mat.userData?.tvtCustomShader === 'string'
                ? mat.userData.tvtCustomShader
                : mat.uuid;
            uniqueShaders.add(tag);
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

    const los = evaluateHeroLineOfSight(
      this.scene,
      this.camera,
      this.heroAnchor,
      this.heroRadius,
      this.scratch,
    );
    const perfPatch = this.telemetryGuard.toStageMetricsPatch();
    const infoTriangles = this.renderer.info.render.triangles;
    const infoCalls = this.renderer.info.render.calls;

    const metrics: TvtStageMetrics = {
      mode: 'threejs',
      sceneHasEnvironment: this.scene.environment !== null && this.scene.environment !== undefined,
      totalTriangles: infoTriangles > 0 ? infoTriangles : walkedTriangles,
      drawCalls: infoCalls,
      activeCustomShaders: uniqueShaders.size,
      pbrTextureCount: uniqueTextures.size,
      hasShadows: this.renderer.shadowMap.enabled && sceneHasShadowCaster,
      hasRaycast: this.hasRaycast,
      renderTier: this.activeTier,
      fpsRolling: perfPatch.fpsRolling,
      frameMsAvg: perfPatch.frameMsAvg,
      cpuRenderMs: perfPatch.frameMsAvg,
      warmupFramesSkipped: perfPatch.warmupFramesSkipped,
      heroLineOfSightRatio: los.ratio,
      heroLineOfSightClear: los.clear,
      paused: perfPatch.paused,
      disposed: this.isDisposed,
    };
    publishStageMetrics(metrics);
    return metrics;
  }

  private renderWithSync(): void {
    const t0 = performance.now();
    this.telemetryGuard.beginFrame(t0);
    this.renderer.render(this.scene, this.camera);
    const t1 = performance.now();
    this.telemetryGuard.endFrame(t1);

    if (this.activeTier === 'balanced-swiftshader' && this.telemetryGuard.getSnapshot().sampleCount >= 1) {
      const gl = this.renderer.getContext();
      if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
        if (this.pendingSync !== null) {
          gl.deleteSync(this.pendingSync);
        }
        this.pendingSync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        this.pendingSyncCreatedMs = t1;
        gl.flush();
      }
    }
  }

  private isIntegratedHardwareGpu(): boolean {
    return INTEGRATED_GPU_PATTERN.test(this.tierProfile.rendererString || '');
  }

  private readonly handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (paused === this.isModalPaused) return;
    this.isModalPaused = paused;
    if (!paused && !this.isDisposed) {
      this.handleVisibilityChange();
    }
  };

  private stepDownHardwareQuality(): void {
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    const selfAny = this as unknown as { postProcessor?: { dispose(): void } | null };
    if (selfAny.postProcessor) {
      selfAny.postProcessor.dispose();
      selfAny.postProcessor = null;
      return;
    }
    const nextScale = this.hwDprScale > 0.86 ? 0.85 : this.hwDprScale > 0.73 ? 0.72 : this.hwDprScale;
    if (nextScale < this.hwDprScale) {
      this.hwDprScale = nextScale;
      this.resize();
    }
  }

  private readonly handleScrollBurst = (): void => {
    this.scrollingUntilMs = performance.now() + 220;
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.isDocumentHidden = document.hidden;
    if (!this.isDocumentHidden && this.isInViewport && this.frameCallback) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame(false);
    }
  };

  private readonly handleReducedMotionChange = (ev: MediaQueryListEvent): void => {
    this.reducedMotion = ev.matches;
  };

  private attachLifecycleObservers(): void {
    if (typeof document !== 'undefined') {
      this.isDocumentHidden = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.addEventListener('tvt:pause-bg-webgl', this.handleModalPause);
        window.addEventListener('wheel', this.handleScrollBurst, { passive: true });
        window.addEventListener('scroll', this.handleScrollBurst, { passive: true });
      }
    }

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = this.mediaQuery.matches;
      this.mediaQuery.addEventListener?.('change', this.handleReducedMotionChange);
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
          if (this.isInViewport && !this.isDocumentHidden && this.frameCallback) {
            this.lastTimestampMs = performance.now();
            this.scheduleNextFrame(false);
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private scheduleNextFrame(yieldForSwiftShader: boolean): void {
    if (this.isDisposed || this.rafId !== null || this.yieldTimerId !== null) return;
    if (this.activeTier === 'balanced-swiftshader') {
      const snap = this.telemetryGuard.getSnapshot();
      // Fast-complete the 5 warmup frames + first 2 steady-state samples (<300ms), then yield 145ms for compositor
      const delayMs = !yieldForSwiftShader || snap.sampleCount < 2 ? 0 : this.swiftshaderMinFrameIntervalMs;
      if (delayMs > 0) {
        this.yieldTimerId = setTimeout(() => {
          this.yieldTimerId = null;
          if (!this.isDisposed && !this.isDocumentHidden && this.isInViewport) {
            this.rafId = requestAnimationFrame(this.tick);
          }
        }, delayMs);
        return;
      }
    }
    this.rafId = requestAnimationFrame(this.tick);
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.isDisposed || this.isModalPaused) return;
    if (this.frameCounter >= 2 && nowMs < this.scrollingUntilMs) {
      this.lastTimestampMs = nowMs;
      this.scheduleNextFrame(false);
      return;
    }
    const _w15Dt = this.hwLastTickMs > 0 ? nowMs - this.hwLastTickMs : 0;
    this.hwLastTickMs = nowMs;
    if (this.activeTier === 'high-gpu' && nowMs >= this.scrollingUntilMs && this.frameCounter >= 6 && _w15Dt > 24 && _w15Dt < 400) {
      this.hwSlowStreak += 1;
      if (this.hwSlowStreak >= 6) {
        this.hwSlowStreak = 0;
        this.stepDownHardwareQuality();
      }
    } else if (this.hwSlowStreak > 0) {
      this.hwSlowStreak -= 1;
    }
    if (this.isDisposed || this.isDocumentHidden || !this.isInViewport) return;

    // Non-blocking WebGL2 fenceSync poll on SwiftShader
    if (this.activeTier === 'balanced-swiftshader' && this.pendingSync !== null) {
      const gl = this.renderer.getContext();
      if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
        const signaled = gl.getSyncParameter(this.pendingSync, gl.SYNC_STATUS) === gl.SIGNALED;
        const timedOut = nowMs - this.pendingSyncCreatedMs > 450;
        if (!signaled && !timedOut) {
          this.yieldTimerId = setTimeout(() => {
            this.yieldTimerId = null;
            if (!this.isDisposed && !this.isDocumentHidden && this.isInViewport) {
              this.rafId = requestAnimationFrame(this.tick);
            }
          }, 32);
          return;
        }
        gl.deleteSync(this.pendingSync);
      }
      this.pendingSync = null;
    }

    const rawDtSec = (nowMs - this.lastTimestampMs) * 0.001;
    this.lastTimestampMs = nowMs;
    const dt = clampDeltaTime(rawDtSec, 0.05);
    const motionDt = this.isPaused || this.reducedMotion ? 0 : dt;
    this.elapsedSec += motionDt;

    this.frameCallback?.(motionDt, this.elapsedSec, this.scratch);

    this.renderWithSync();
    this.frameCounter += 1;

    const snap = this.telemetryGuard.getSnapshot();
    // Publish window.__TVT_STAGE_METRICS__ strictly once sampleCount >= 1 (and refresh periodically)
    if (snap.sampleCount >= 1 && (snap.totalFramesRecorded <= 4 || this.frameCounter % 8 === 0)) {
      this.publishTelemetrySnapshot();
    }

    this.scheduleNextFrame(true);
  };

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.yieldTimerId !== null) {
      clearTimeout(this.yieldTimerId);
      this.yieldTimerId = null;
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
      if (typeof window !== 'undefined') {
        window.removeEventListener('tvt:pause-bg-webgl', this.handleModalPause);
        window.removeEventListener('wheel', this.handleScrollBurst);
        window.removeEventListener('scroll', this.handleScrollBurst);
      }
      if (this.resizeRafId !== null) {
        cancelAnimationFrame(this.resizeRafId);
        this.resizeRafId = null;
      }
    }
    this.mediaQuery?.removeEventListener?.('change', this.handleReducedMotionChange);
    this.mediaQuery = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;

    this.telemetryGuard.dispose();
    this.registry.disposeAll();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        const geo = obj.geometry;
        geo?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const material of mats) {
          if (!material) continue;
          const record = material as unknown as Record<string, unknown>;
          for (const slot of PBR_TEXTURE_SLOTS) {
            const tex = record[slot];
            if (tex instanceof THREE.Texture) {
              tex.dispose();
            }
          }
          material.dispose();
        }
      }
    });

    this.renderer.dispose();
    const dom = this.renderer.domElement;
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }

    if (typeof window !== 'undefined' && window.__TVT_STAGE_METRICS__) {
      window.__TVT_STAGE_METRICS__ = {
        ...window.__TVT_STAGE_METRICS__,
        disposed: true,
      };
    }
  }
}
