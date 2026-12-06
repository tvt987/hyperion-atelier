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

export interface AdaptiveRenderBudget {
  readonly tier: RenderTier;
  readonly antialias: boolean;
  readonly maxDpr: number;
  readonly shadowsEnabled: boolean;
  readonly shadowMapSize: number;
  readonly pbrTextureSize: 128 | 256;
  readonly textureAnisotropy: 1 | 4;
  readonly lowCostShaders: boolean;
  readonly fallbackParticleCount: number;
  readonly minFrameIntervalMs: number;
}

export function getAdaptiveRenderBudget(tier: RenderTier): AdaptiveRenderBudget {
  if (tier === 'balanced-swiftshader') {
    return {
      tier,
      antialias: false,
      maxDpr: 1.0,
      shadowsEnabled: false,
      shadowMapSize: 512,
      pbrTextureSize: 128,
      textureAnisotropy: 1,
      lowCostShaders: true,
      fallbackParticleCount: 4096,
      minFrameIntervalMs: 45,
    };
  }
  return {
    tier,
    antialias: true,
    maxDpr: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    pbrTextureSize: 256,
    textureAnisotropy: 4,
    lowCostShaders: false,
    fallbackParticleCount: 6144,
    minFrameIntervalMs: 0,
  };
}

export function probeSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl =
      (probeCanvas.getContext('webgl2', {
        antialias: false,
        depth: false,
        stencil: false,
      }) as WebGL2RenderingContext | null) ??
      (probeCanvas.getContext('webgl', {
        antialias: false,
        depth: false,
        stencil: false,
      }) as WebGLRenderingContext | null);
    if (!gl) return true;
    const tier = detectRenderTier(gl);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return tier.tier === 'balanced-swiftshader';
  } catch {
    return false;
  }
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;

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
      minFrameIntervalMs: 45,
      shadowAutoUpdate: false,
    };
  }

  return {
    tier: 'high-gpu',
    rendererString,
    vendorString,
    maxDpr: 2.0,
    shadowMapSize: 2048,
    minFrameIntervalMs: 0,
    shadowAutoUpdate: false,
  };
}

export interface StageScratchPool {
  readonly vec3A: THREE.Vector3;
  readonly vec3B: THREE.Vector3;
  readonly vec3C: THREE.Vector3;
  readonly vec2A: THREE.Vector2;
  readonly mat4A: THREE.Matrix4;
  readonly colorA: THREE.Color;
  readonly raycaster: THREE.Raycaster;
}

export function createScratchPool(): StageScratchPool {
  return {
    vec3A: new THREE.Vector3(),
    vec3B: new THREE.Vector3(),
    vec3C: new THREE.Vector3(),
    vec2A: new THREE.Vector2(),
    mat4A: new THREE.Matrix4(),
    colorA: new THREE.Color(),
    raycaster: new THREE.Raycaster(),
  };
}

export function clampDeltaTime(rawDtSeconds: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDtSeconds) || rawDtSeconds <= 0) return 0;
  return rawDtSeconds > maxDt ? maxDt : rawDtSeconds;
}

export function dampFactor(speed: number, dt: number): number {
  return 1 - Math.exp(-Math.max(0, speed) * Math.max(0, dt));
}

export function dampValue(current: number, target: number, speed: number, dt: number): number {
  return current + (target - current) * dampFactor(speed, dt);
}

/**
 * Rule 14 unified single-clock FPS derivation from unclamped CPU render time (ms).
 * Guarantees displayedFps <= Math.min(60, Math.ceil(1000 / Math.max(0.1, displayedMs)) + 2).
 */
export function deriveRule14Fps(displayedMs: number): number {
  const safeMs = Math.max(0.1, Number.isFinite(displayedMs) ? displayedMs : 16.67);
  return Math.min(60, Math.max(1, Math.round(1000 / Math.max(safeMs, 16.67))));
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

export function inspectSceneTelemetry(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  options: {
    readonly hasRaycast: boolean;
    readonly renderTier: RenderTier;
    readonly fpsRolling: number;
    readonly disposed: boolean;
    readonly mode?: StageRenderMode;
  },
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

  const infoTriangles = renderer.info.render.triangles;
  const infoCalls = renderer.info.render.calls;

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
    fpsRolling: Math.min(60, Math.round(options.fpsRolling * 10) / 10),
    disposed: options.disposed,
  };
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
  readonly hasRaycast?: boolean;
  readonly swiftshaderMinFrameIntervalMs?: number;
  readonly swiftshaderMaxDpr?: number;
  readonly onResize?: (width: number, height: number, dpr: number) => void;
  readonly onFrameMetrics?: (clampedFps: number, cpuRenderMs: number, tier: RenderTier) => void;
}

export type StageFrameCallback = (
  dt: number,
  elapsedSec: number,
  scratch: StageScratchPool,
) => void;

/**
 * Field-Hardened Wave 11+12 StudioStageRuntime:
 * - preserveDrawingBuffer: false (Rule 10)
 * - shadowMap.autoUpdate = false + explicit invalidateShadows() (Rule 10)
 * - Non-blocking WebGL2 fenceSync + clientWaitSync(0) on balanced-swiftshader (Rule 10)
 * - setTimeout idle yield pacing (145ms) on balanced-swiftshader for instant Playwright captures (Rule 11)
 * - Native DPR 1.0 on balanced-swiftshader (Rule 9)
 * - Clamped HUD FPS <= 60 + real CPU render ms (Rule 3)
 * - visibilitychange + IntersectionObserver({ threshold: 0.05 }) pause/resume
 */
export class StudioStageRuntime {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly tierProfile: RenderTierProfile;
  public readonly budget: AdaptiveRenderBudget;
  public readonly registry = new DisposableRegistry();
  public readonly scratch: StageScratchPool = createScratchPool();

  private readonly swiftshaderMinFrameIntervalMs: number;
  private readonly swiftshaderMaxDpr: number;
  private readonly onResizeCallback?: (width: number, height: number, dpr: number) => void;
  private readonly onFrameMetrics?: (clampedFps: number, cpuRenderMs: number, tier: RenderTier) => void;
  private activeTier: RenderTier;
  private hasRaycast: boolean;
  private rafId: number | null = null;
  private paceTimerId: number | null = null;
  private pendingSync: WebGLSync | null = null;
  private fenceIssuedAtMs = 0;
  private scrollingUntilMs = 0;
  private frameCallback: StageFrameCallback | null = null;
  private lastTimestampMs = 0;
  private elapsedSec = 0;
  private frameCounter = 0;
  private fpsEma = 60;
  private cpuRenderMsEma = 2.0;
  private isDocumentHidden = false;
  private isInViewport = true;
  private isDisposed = false;
  private lastWidth = 0;
  private lastHeight = 0;
  private lastDpr = 0;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  // Wave 15 v2: Real-GPU Adaptive Smoothness
  private hwDprScale = 1.0;
  private isModalPaused = false;
  private resizeRafId: number | null = null;
  private hwSlowStreak = 0;

  public constructor(options: StudioStageRuntimeOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.hasRaycast = options.hasRaycast ?? true;
    this.onResizeCallback = options.onResize;
    this.onFrameMetrics = options.onFrameMetrics;

    // Wave 19A: Pre-detect software rasterizer so SwiftShader skips 4x MSAA resolve cost
    const preSoftware = probeSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !preSoftware,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });

    const gl = this.renderer.getContext();
    this.tierProfile = detectRenderTier(gl);
    this.activeTier = this.tierProfile.tier;
    this.budget = getAdaptiveRenderBudget(this.activeTier);
    this.swiftshaderMinFrameIntervalMs =
      options.swiftshaderMinFrameIntervalMs ?? this.budget.minFrameIntervalMs;
    this.swiftshaderMaxDpr = options.swiftshaderMaxDpr ?? this.budget.maxDpr;

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = this.budget.shadowsEnabled;
    this.renderer.shadowMap.type =
      this.activeTier === 'balanced-swiftshader' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    // Rule 10: Always disable automatic per-frame shadow re-rasterization; refresh via invalidateShadows()
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = this.budget.shadowsEnabled;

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

  public invalidateShadows(): void {
    if (this.isDisposed || !this.budget.shadowsEnabled) return;
    this.renderer.shadowMap.needsUpdate = true;
  }

  public resize(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || this.container.clientWidth || 960));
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
    // Rule 0.1: Always pass updateStyle=false so CSS width:100%/height:100% owns layout cleanly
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
    this.scheduleNextFrame(0);
  }

  public publishTelemetrySnapshot(): TvtStageMetrics {
    const metrics = inspectSceneTelemetry(this.scene, this.renderer, {
      hasRaycast: this.hasRaycast,
      renderTier: this.activeTier,
      fpsRolling: Math.min(60, this.fpsEma),
      disposed: this.isDisposed,
      mode: 'threejs',
    });
    publishStageMetrics(metrics);
    return metrics;
  }

  private getWebGL2(): WebGL2RenderingContext | null {
    const gl = this.renderer.getContext();
    if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      return gl;
    }
    if (gl && typeof (gl as WebGL2RenderingContext).fenceSync === 'function') {
      return gl as WebGL2RenderingContext;
    }
    return null;
  }

  private readonly handleScrollBurst = (): void => {
    this.scrollingUntilMs = performance.now() + 240;
  };

  private isIntegratedHardwareGpu(): boolean {
    return /intel|uhd|iris|radeon\s+graphics|radeon\(tm\)\s+vega|vega\s+\d|mali|adreno|powervr/i.test(
      this.tierProfile.rendererString || '',
    );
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

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.isDocumentHidden = document.hidden;
    if (!this.isDocumentHidden && this.isInViewport && this.frameCallback) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame(0);
    }
  };

  private attachLifecycleObservers(): void {
    if (typeof document !== 'undefined') {
      this.isDocumentHidden = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.addEventListener('tvt:pause-bg-webgl', this.handleModalPause);
      }
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('wheel', this.handleScrollBurst, { passive: true });
      window.addEventListener('scroll', this.handleScrollBurst, { passive: true });
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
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
            this.scheduleNextFrame(0);
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private scheduleNextFrame(delayMs: number): void {
    if (this.isDisposed || this.rafId !== null || this.paceTimerId !== null) return;
    if (delayMs > 0) {
      this.paceTimerId = window.setTimeout(() => {
        this.paceTimerId = null;
        if (!this.isDisposed && !this.isDocumentHidden && this.isInViewport) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      }, delayMs);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.isDisposed || this.isModalPaused) return;
    if (this.isDisposed || this.isDocumentHidden || !this.isInViewport) return;

    // Wave 14 Anti-Lag: yield GPU compositor bandwidth during 240ms active wheel/scroll bursts
    if (this.frameCounter >= 2 && nowMs < this.scrollingUntilMs) {
      this.lastTimestampMs = nowMs;
      const remainMs = Math.max(16, Math.ceil(this.scrollingUntilMs - nowMs));
      this.scheduleNextFrame(
        this.activeTier === 'balanced-swiftshader'
          ? Math.min(this.swiftshaderMinFrameIntervalMs, Math.max(32, remainMs))
          : 0,
      );
      return;
    }

    // Non-blocking WebGL2 fenceSync check with 180ms expiry (never stalls Chromium compositor!)
    const gl2 = this.activeTier === 'balanced-swiftshader' ? this.getWebGL2() : null;
    if (gl2 && this.pendingSync !== null) {
      const status = gl2.clientWaitSync(this.pendingSync, 0, 0);
      if (status === gl2.TIMEOUT_EXPIRED) {
        const expired = nowMs - this.fenceIssuedAtMs > 180;
        if (!expired) {
          this.scheduleNextFrame(48);
          return;
        }
        // Release expired fence and yield a drain slice so we never stack back-to-back SW frames
        gl2.deleteSync(this.pendingSync);
        this.pendingSync = null;
        this.scheduleNextFrame(Math.max(260, this.swiftshaderMinFrameIntervalMs * 2));
        return;
      }
      gl2.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }

    const rawDtMs = nowMs - this.lastTimestampMs;
    this.lastTimestampMs = nowMs;
    if (this.activeTier === 'high-gpu' && this.frameCounter >= 6 && rawDtMs > 24 && rawDtMs < 400) {
      this.hwSlowStreak += 1;
      if (this.hwSlowStreak >= 6) {
        this.hwSlowStreak = 0;
        this.stepDownHardwareQuality();
      }
    } else if (this.hwSlowStreak > 0) {
      this.hwSlowStreak -= 1;
    }
    const dt = clampDeltaTime(rawDtMs * 0.001, 0.05);
    this.elapsedSec += dt;

    this.frameCallback?.(dt, this.elapsedSec, this.scratch);

    const t0 = performance.now();
    this.renderer.render(this.scene, this.camera);
    const cpuRenderMs = Math.max(0.1, performance.now() - t0);

    if (gl2) {
      this.pendingSync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      this.fenceIssuedAtMs = nowMs;
      gl2.flush();
    }

    // Rule 14 unified single unclamped CPU-work clock:
    // Frames 0..1 may include one-time WebGL shader compilation + first shadow map bake;
    // reseeding through frame 2 avoids stale compile-spike drag while never fake-clamping slow renders.
    if (this.frameCounter <= 2) {
      this.cpuRenderMsEma = cpuRenderMs;
    } else {
      this.cpuRenderMsEma = this.cpuRenderMsEma * 0.65 + cpuRenderMs * 0.35;
    }
    const displayedMs = Math.max(0.1, Math.round(this.cpuRenderMsEma * 10) / 10);
    const displayedFps = deriveRule14Fps(displayedMs);
    this.fpsEma = displayedFps;

    this.frameCounter += 1;
    const hudModulo = this.activeTier === 'balanced-swiftshader' ? 4 : 8;
    if (this.frameCounter <= 6 || this.frameCounter % hudModulo === 0) {
      this.publishTelemetrySnapshot();
      this.onFrameMetrics?.(displayedFps, displayedMs, this.activeTier);
    }

    // Rule 11 + Wave 19A: Warm up frames 0..2 immediately, then pace cleanly with WebGL2 fenceSync
    const nextDelay =
      this.activeTier === 'balanced-swiftshader' && this.frameCounter >= 3
        ? this.swiftshaderMinFrameIntervalMs
        : 0;
    this.scheduleNextFrame(nextDelay);
  };

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.paceTimerId !== null) {
      clearTimeout(this.paceTimerId);
      this.paceTimerId = null;
    }

    const gl2 = this.getWebGL2();
    if (gl2 && this.pendingSync !== null) {
      gl2.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.removeEventListener('tvt:pause-bg-webgl', this.handleModalPause);
      }
      if (this.resizeRafId !== null) {
        cancelAnimationFrame(this.resizeRafId);
        this.resizeRafId = null;
      }
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('wheel', this.handleScrollBurst);
      window.removeEventListener('scroll', this.handleScrollBurst);
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;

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

    this.renderer.dispose();
    const dom = this.renderer.domElement;
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }

    this.publishTelemetrySnapshot();
  }
}
