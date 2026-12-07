import * as THREE from 'three';
import { DisposableRegistry } from './proceduralPbrFoundry';
import {
  ClientPerfTelemetryGuard,
  type TextContentTarget
} from './clientPerfTelemetryGuard';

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
  readonly minFrameIntervalMs: number;
  readonly shadowAutoUpdate: boolean;
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;

const INTEGRATED_GPU_PATTERN =
  /intel|uhd|iris|radeon\s+graphics|radeon\(tm\)\s+vega|vega\s+\d|mali|adreno|powervr/i;

export function isIntegratedGpuRenderer(rendererString: string): boolean {
  return INTEGRATED_GPU_PATTERN.test(rendererString || '');
}

export function shouldEnablePostprocessing(profile: RenderTierProfile): boolean {
  if (profile.tier === 'balanced-swiftshader') return false;
  if (isIntegratedGpuRenderer(profile.rendererString)) return false;
  return true;
}

export function detectRenderTier(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null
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
      // Defensive fallback
    }
  }

  const isSoftware =
    !gl ||
    SOFTWARE_GPU_PATTERN.test(rendererString) ||
    SOFTWARE_GPU_PATTERN.test(vendorString);

  if (isSoftware) {
    return {
      tier: 'balanced-swiftshader',
      rendererString,
      vendorString,
      maxDpr: 1.0,
      shadowMapSize: 512,
      minFrameIntervalMs: 145,
      shadowAutoUpdate: false
    };
  }

  return {
    tier: 'high-gpu',
    rendererString,
    vendorString,
    maxDpr: 2,
    shadowMapSize: 1024,
    minFrameIntervalMs: 0,
    shadowAutoUpdate: !isIntegratedGpuRenderer(rendererString)
  };
}

export interface StageScratchPool {
  readonly vec3A: THREE.Vector3;
  readonly vec3B: THREE.Vector3;
  readonly vec3C: THREE.Vector3;
  readonly vec3D: THREE.Vector3;
  readonly vec3E: THREE.Vector3;
  readonly vec2A: THREE.Vector2;
  readonly vec2B: THREE.Vector2;
  readonly mat4A: THREE.Matrix4;
  readonly quatA: THREE.Quaternion;
  readonly colorA: THREE.Color;
  readonly colorB: THREE.Color;
  readonly raycaster: THREE.Raycaster;
}

export function createScratchPool(): StageScratchPool {
  return {
    vec3A: new THREE.Vector3(),
    vec3B: new THREE.Vector3(),
    vec3C: new THREE.Vector3(),
    vec3D: new THREE.Vector3(),
    vec3E: new THREE.Vector3(),
    vec2A: new THREE.Vector2(),
    vec2B: new THREE.Vector2(),
    mat4A: new THREE.Matrix4(),
    quatA: new THREE.Quaternion(),
    colorA: new THREE.Color(),
    colorB: new THREE.Color(),
    raycaster: new THREE.Raycaster()
  };
}

export function clampDeltaTime(rawDtSeconds: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDtSeconds) || rawDtSeconds <= 0) {
    return 0;
  }
  return rawDtSeconds > maxDt ? maxDt : rawDtSeconds;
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
  dt: number
): THREE.Vector3 {
  const alpha = dampFactor(speed, dt);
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
  'aoMap'
] as const;

function countGeometryTriangles(geo: THREE.BufferGeometry): number {
  const index = geo.getIndex();
  if (index) {
    return Math.floor(index.count / 3);
  }
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

export function evaluateHeroLineOfSight(
  scene: THREE.Scene,
  camera: THREE.Camera,
  heroAnchor: THREE.Vector3,
  heroRadius: number,
  scratch: StageScratchPool
): { ratio: number; clear: boolean } {
  const camPos = camera.position;
  const forward = scratch.vec3A.copy(heroAnchor).sub(camPos).normalize();
  const worldUp = scratch.vec3B.set(0, 1, 0);
  const right = scratch.vec3C.crossVectors(forward, worldUp);
  if (right.lengthSq() < 1e-6) {
    right.set(1, 0, 0);
  } else {
    right.normalize();
  }
  const up = scratch.vec3D.crossVectors(right, forward).normalize();

  const offsetMag = heroRadius * 0.35;
  const offsets: Array<readonly [number, number]> = [
    [0, 0],
    [offsetMag, 0],
    [-offsetMag, 0],
    [0, offsetMag],
    [0, -offsetMag]
  ];

  const candidateMeshes: THREE.Object3D[] = [];
  scene.traverse((obj) => {
    if (!obj.visible) return;
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.losIgnore) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (mat && mat.transparent && mat.opacity < 0.5) return;
    candidateMeshes.push(obj);
  });

  let clearHits = 0;
  for (const [rx, ry] of offsets) {
    const target = scratch.vec3E
      .copy(heroAnchor)
      .addScaledVector(right, rx)
      .addScaledVector(up, ry);
    const dir = target.sub(camPos).normalize();
    scratch.raycaster.set(camPos, dir);
    const hits = scratch.raycaster.intersectObjects(candidateMeshes, false);
    if (hits.length === 0) {
      clearHits += 1;
      continue;
    }
    const first = hits[0].object;
    if (Boolean(first.userData?.isHeroSubject)) {
      clearHits += 1;
    }
  }

  const ratio = Math.round((clearHits / 5) * 100) / 100;
  return { ratio, clear: clearHits >= 4 };
}

export interface StudioStageRuntimeOptions {
  readonly container: HTMLElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly heroAnchor?: THREE.Vector3;
  readonly heroRadius?: number;
  readonly hasRaycast?: boolean;
  readonly swiftshaderMinFrameIntervalMs?: number;
  readonly swiftshaderMaxDpr?: number;
  readonly onResize?: (width: number, height: number, dpr: number) => void;
}

export type StageFrameCallback = (
  dt: number,
  elapsedSec: number,
  scratch: StageScratchPool
) => void;

export class StudioStageRuntime {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly tierProfile: RenderTierProfile;
  public readonly registry = new DisposableRegistry();
  public readonly scratch: StageScratchPool = createScratchPool();
  public readonly perfGuard: ClientPerfTelemetryGuard;

  private readonly swiftshaderMinFrameIntervalMs: number;
  private readonly swiftshaderMaxDpr: number;
  private readonly onResizeCallback?: (width: number, height: number, dpr: number) => void;
  private readonly heroAnchor: THREE.Vector3;
  private readonly heroRadius: number;
  private readonly activeTier: RenderTier;
  private readonly gl2: WebGL2RenderingContext | null;
  private pendingFence: WebGLSync | null = null;
  private fenceWaitTicks = 0;
  private hasRaycast: boolean;
  private rafId: number | null = null;
  private paceTimerId: number | null = null;
  private frameCallback: StageFrameCallback | null = null;
  private lastTimestampMs = 0;
  private elapsedSec = 0;
  private frameCounter = 0;
  private isDocumentHidden = false;
  private isInViewport = true;
  private isUserPaused = false;
  private isDisposed = false;
  private lastWidth = 0;
  private lastHeight = 0;
  private lastDpr = 0;
  private cachedLos = { ratio: 1.0, clear: true };
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  // Wave 15 v2: Real-GPU Adaptive Smoothness
  private hwDprScale = 1.0;
  private isModalPaused = false;
  private resizeRafId: number | null = null;
  private scrollingUntilMs = 0;
  private hwSlowStreak = 0;

  public constructor(options: StudioStageRuntimeOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.heroAnchor = options.heroAnchor?.clone() ?? new THREE.Vector3(0, 2.2, -0.4);
    this.heroRadius = options.heroRadius ?? 4.2;
    this.hasRaycast = options.hasRaycast ?? true;
    this.swiftshaderMinFrameIntervalMs = options.swiftshaderMinFrameIntervalMs ?? 145;
    this.swiftshaderMaxDpr = options.swiftshaderMaxDpr ?? 1.0;
    this.onResizeCallback = options.onResize;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false
    });

    const gl = this.renderer.getContext();
    this.gl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? gl : null;
    this.tierProfile = detectRenderTier(gl);
    this.activeTier = this.tierProfile.tier;

    this.perfGuard = new ClientPerfTelemetryGuard({
      skipFirstN: 6,
      windowSize: 12,
      domUpdateStride: 1,
      tierLabel: this.activeTier === 'balanced-swiftshader' ? 'SW' : 'GPU'
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type =
      this.activeTier === 'balanced-swiftshader' ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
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
    this.perfGuard.bindElement(el);
  }

  public setUserPaused(paused: boolean): void {
    this.isUserPaused = paused;
    this.perfGuard.setPaused(paused);
    if (!paused && !this.isDisposed && !this.isDocumentHidden && this.isInViewport) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame();
    }
    this.publishTelemetrySnapshot();
  }

  public skipTransientPerfFrames(count = 2): void {
    if (this.isDisposed) return;
    this.perfGuard.skipNextFrames(count);
  }

  public invalidateShadows(): void {
    if (this.isDisposed) return;
    this.renderer.shadowMap.needsUpdate = true;
    if (this.frameCounter >= 6) {
      this.perfGuard.skipNextFrames(2);
    }
  }

  public resize(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || this.container.clientWidth || 1024));
    const height = Math.max(1, Math.floor(rect.height || this.container.clientHeight || 600));
    const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const dpr =
      this.activeTier === 'high-gpu'
        ? Math.min(nativeDpr, this.tierProfile.maxDpr)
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
    this.scheduleNextFrame();
  }

  public renderSingleFrame(dt = 0.016): TvtStageMetrics {
    if (this.isDisposed) {
      return this.publishTelemetrySnapshot();
    }
    const clamped = clampDeltaTime(dt);
    this.elapsedSec += clamped;
    this.frameCallback?.(clamped, this.elapsedSec, this.scratch);
    this.perfGuard.beginFrame();
    this.renderer.render(this.scene, this.camera);
    this.emitWebgl2FenceSync();
    this.perfGuard.endFrame();
    return this.publishTelemetrySnapshot();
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
          const rec = mat as unknown as Record<string, unknown>;
          for (const slot of PBR_TEXTURE_SLOTS) {
            const tex = rec[slot];
            if (tex instanceof THREE.Texture) {
              uniqueTextures.add(tex.uuid);
            }
          }
        }
      }
    });

    const infoTris = this.renderer.info.render.triangles;
    const infoCalls = this.renderer.info.render.calls;
    const perfPatch = this.perfGuard.toStageMetricsPatch();

    const metrics: TvtStageMetrics = {
      mode: 'threejs',
      sceneHasEnvironment: this.scene.environment !== null && this.scene.environment !== undefined,
      totalTriangles: infoTris > 0 ? infoTris : walkedTriangles,
      drawCalls: infoCalls,
      activeCustomShaders: uniqueShaders.size,
      pbrTextureCount: uniqueTextures.size,
      hasShadows: this.renderer.shadowMap.enabled && sceneHasShadowCaster,
      hasRaycast: this.hasRaycast,
      renderTier: this.activeTier,
      fpsRolling: perfPatch.fpsRolling,
      frameMsAvg: perfPatch.frameMsAvg,
      cpuRenderMs: perfPatch.cpuRenderMs,
      warmupFramesSkipped: perfPatch.warmupFramesSkipped,
      heroLineOfSightRatio: this.cachedLos.ratio,
      heroLineOfSightClear: this.cachedLos.clear,
      paused: perfPatch.paused,
      disposed: this.isDisposed
    };

    if (
      typeof window !== 'undefined' &&
      (this.isDisposed || this.perfGuard.getSnapshot().sampleCount >= 1)
    ) {
      window.__TVT_STAGE_METRICS__ = metrics;
    }
    return metrics;
  }

  private isPendingFenceSignaled(): boolean {
    if (!this.pendingFence || !this.gl2) return true;
    try {
      const waitRes = this.gl2.clientWaitSync(this.pendingFence, 0, 0);
      const signaled =
        waitRes === this.gl2.ALREADY_SIGNALED ||
        waitRes === this.gl2.CONDITION_SATISFIED ||
        this.gl2.getSyncParameter(this.pendingFence, this.gl2.SYNC_STATUS) === this.gl2.SIGNALED;
      if (signaled || this.fenceWaitTicks >= 2) {
        this.gl2.deleteSync(this.pendingFence);
        this.pendingFence = null;
        this.fenceWaitTicks = 0;
        return true;
      }
      this.fenceWaitTicks += 1;
      return false;
    } catch {
      this.pendingFence = null;
      this.fenceWaitTicks = 0;
      return true;
    }
  }

  private emitWebgl2FenceSync(): void {
    if (this.activeTier !== 'balanced-swiftshader' || !this.gl2) return;
    try {
      if (this.pendingFence) {
        this.gl2.deleteSync(this.pendingFence);
        this.pendingFence = null;
      }
      this.pendingFence = this.gl2.fenceSync(this.gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      this.gl2.flush();
    } catch {
      this.pendingFence = null;
    }
  }

  private isIntegratedHardwareGpu(): boolean {
    return isIntegratedGpuRenderer(this.tierProfile.rendererString);
  }

  private readonly handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (paused === this.isModalPaused) return;
    this.isModalPaused = paused;
    if (paused) {
      this.perfGuard.setPaused(true);
      this.cancelScheduled();
    } else if (!this.isDisposed && !this.isDocumentHidden && this.isInViewport && !this.isUserPaused && this.frameCallback) {
      this.perfGuard.setPaused(false);
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame();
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
    if (this.isDocumentHidden) {
      this.perfGuard.setPaused(true);
      this.cancelScheduled();
    } else if (this.isInViewport && !this.isUserPaused && this.frameCallback) {
      this.perfGuard.setPaused(false);
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame();
    }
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
          if (!this.isInViewport) {
            this.cancelScheduled();
          } else if (!this.isDocumentHidden && !this.isUserPaused && this.frameCallback) {
            this.lastTimestampMs = performance.now();
            this.scheduleNextFrame();
          }
        },
        { threshold: 0.05 }
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private cancelScheduled(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.paceTimerId !== null) {
      window.clearTimeout(this.paceTimerId);
      this.paceTimerId = null;
    }
  }

  private scheduleNextFrame(): void {
    if (this.isDisposed || this.rafId !== null || this.paceTimerId !== null) return;
    if (this.isDocumentHidden || !this.isInViewport || this.isModalPaused) return;

    if (this.activeTier === 'balanced-swiftshader' && this.frameCounter >= 10) {
      this.paceTimerId = window.setTimeout(() => {
        this.paceTimerId = null;
        if (!this.isDisposed && !this.isDocumentHidden && this.isInViewport) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      }, this.swiftshaderMinFrameIntervalMs);
      return;
    }

    this.rafId = requestAnimationFrame(this.tick);
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.isDisposed || this.isModalPaused) return;
    const _w15Dt = this.lastTimestampMs > 0 ? nowMs - this.lastTimestampMs : 0;
    if (this.activeTier === 'high-gpu' && nowMs >= this.scrollingUntilMs && this.frameCounter >= 6 && _w15Dt > 24 && _w15Dt < 400) {
      this.hwSlowStreak += 1;
      if (this.hwSlowStreak >= 6) {
        this.hwSlowStreak = 0;
        this.stepDownHardwareQuality();
      }
    } else if (this.hwSlowStreak > 0) {
      this.hwSlowStreak -= 1;
    }
    if (this.frameCounter >= 2 && nowMs < this.scrollingUntilMs) {
      this.lastTimestampMs = nowMs;
      this.scheduleNextFrame();
      return;
    }
    if (this.isDisposed || this.isDocumentHidden || !this.isInViewport) return;

    if (
      this.activeTier === 'balanced-swiftshader' &&
      this.frameCounter >= 10 &&
      !this.isPendingFenceSignaled()
    ) {
      this.paceTimerId = window.setTimeout(() => {
        this.paceTimerId = null;
        if (!this.isDisposed && !this.isDocumentHidden && this.isInViewport) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      }, 36);
      return;
    }

    const rawDtSec = (nowMs - this.lastTimestampMs) * 0.001;
    this.lastTimestampMs = nowMs;
    const dt = clampDeltaTime(rawDtSec, 0.05);

    if (!this.isUserPaused) {
      this.elapsedSec += dt;
    }

    this.frameCallback?.(this.isUserPaused ? 0 : dt, this.elapsedSec, this.scratch);

    if (!this.isUserPaused) {
      this.perfGuard.beginFrame();
    }
    this.renderer.render(this.scene, this.camera);
    if (!this.isUserPaused) {
      this.perfGuard.endFrame();
    }
    this.emitWebgl2FenceSync();

    this.frameCounter += 1;
    if (
      this.perfGuard.getSnapshot().sampleCount >= 1 &&
      (this.frameCounter === 7 || this.frameCounter === 10 || this.frameCounter % 8 === 0)
    ) {
      this.cachedLos = evaluateHeroLineOfSight(
        this.scene,
        this.camera,
        this.heroAnchor,
        this.heroRadius,
        this.scratch
      );
      this.publishTelemetrySnapshot();
    }

    this.scheduleNextFrame();
  };

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.cancelScheduled();

    if (this.pendingFence && this.gl2) {
      try {
        this.gl2.deleteSync(this.pendingFence);
      } catch {
        // ignore
      }
      this.pendingFence = null;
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
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;

    this.perfGuard.dispose();
    this.registry.disposeAll();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          const rec = mat as unknown as Record<string, unknown>;
          for (const slot of PBR_TEXTURE_SLOTS) {
            const tex = rec[slot];
            if (tex instanceof THREE.Texture) {
              tex.dispose();
            }
          }
          mat.dispose();
        }
      }
    });

    this.renderer.dispose();
    const dom = this.renderer.domElement;
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }

    this.publishTelemetrySnapshot();
  }
}
