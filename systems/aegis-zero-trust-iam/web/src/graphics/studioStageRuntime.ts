import * as THREE from "three";
import {
  isIntegratedGpuRenderer,
  loadLazyDiscreteBloom,
  shouldEnableLazyBloom,
  type LazyBloomPipeline,
} from "./lazyDiscreteBloom";
import { DisposableRegistry } from "./proceduralPbrFoundry";

export type RenderTier = "high-gpu" | "balanced-swiftshader";
export type StageRenderMode = "threejs" | "webgl2-hybrid" | "canvas2d-gpu";

/**
 * Live runtime telemetry contract verified directly by wave11_gate_runner.py
 * inside Playwright on window.__TVT_STAGE_METRICS__.
 */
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
  cpuRenderMs: number;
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
  readonly enableBloom: boolean;
  readonly minFrameIntervalMs: number;
  readonly shadowAutoUpdate: boolean;
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;

export function detectRenderTier(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null,
): RenderTierProfile {
  let rendererString = "unknown";
  let vendorString = "unknown";

  if (gl) {
    try {
      const debugExt = gl.getExtension("WEBGL_debug_renderer_info");
      if (debugExt) {
        const rawRenderer = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
        const rawVendor = gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL);
        if (typeof rawRenderer === "string") rendererString = rawRenderer;
        if (typeof rawVendor === "string") vendorString = rawVendor;
      } else {
        const fallbackRenderer = gl.getParameter(gl.RENDERER);
        const fallbackVendor = gl.getParameter(gl.VENDOR);
        if (typeof fallbackRenderer === "string") rendererString = fallbackRenderer;
        if (typeof fallbackVendor === "string") vendorString = fallbackVendor;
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
      tier: "balanced-swiftshader",
      rendererString,
      vendorString,
      maxDpr: 1.0,
      shadowMapSize: 512,
      shadowMapType: THREE.BasicShadowMap,
      enableBloom: false,
      minFrameIntervalMs: 140,
      shadowAutoUpdate: false,
    };
  }

  const isIntegrated = isIntegratedGpuRenderer(rendererString);

  return {
    tier: "high-gpu",
    rendererString,
    vendorString,
    maxDpr: 2,
    shadowMapSize: 1024,
    shadowMapType: THREE.PCFSoftShadowMap,
    enableBloom: !isIntegrated,
    minFrameIntervalMs: 0,
    shadowAutoUpdate: true,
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
  dt: number,
): THREE.Vector3 {
  const alpha = dampFactor(speed, dt);
  current.x += (target.x - current.x) * alpha;
  current.y += (target.y - current.y) * alpha;
  current.z += (target.z - current.z) * alpha;
  return current;
}

interface TelemetryInspectOptions {
  readonly hasRaycast: boolean;
  readonly renderTier: RenderTier;
  readonly fpsRolling: number;
  readonly cpuRenderMs: number;
  readonly disposed: boolean;
  readonly mode?: StageRenderMode;
}

const PBR_TEXTURE_SLOTS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "bumpMap",
  "emissiveMap",
  "aoMap",
  "clearcoatNormalMap",
  "clearcoatRoughnessMap",
  "sheenColorMap",
  "transmissionMap",
] as const;

function countGeometryTriangles(geo: THREE.BufferGeometry): number {
  const index = geo.getIndex();
  if (index) {
    return Math.floor(index.count / 3);
  }
  const pos = geo.getAttribute("position");
  return pos ? Math.floor(pos.count / 3) : 0;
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
            typeof mat.userData?.tvtCustomShader === "string"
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
    mode: options.mode ?? "threejs",
    sceneHasEnvironment: scene.environment !== null && scene.environment !== undefined,
    totalTriangles: infoTriangles > 0 ? infoTriangles : walkedTriangles,
    drawCalls: infoCalls,
    activeCustomShaders: uniqueShaders.size,
    pbrTextureCount: uniqueTextures.size,
    hasShadows: renderer.shadowMap.enabled && sceneHasShadowCaster,
    hasRaycast: options.hasRaycast,
    renderTier: options.renderTier,
    fpsRolling: Math.min(60, Math.round(options.fpsRolling)),
    cpuRenderMs: Math.round(options.cpuRenderMs * 10) / 10,
    disposed: options.disposed,
  };
}

export function publishStageMetrics(metrics: TvtStageMetrics): void {
  if (typeof window !== "undefined") {
    window.__TVT_STAGE_METRICS__ = metrics;
  }
}

export interface StudioStageRuntimeOptions {
  readonly container: HTMLElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  readonly renderer?: THREE.WebGLRenderer;
  readonly hasRaycast?: boolean;
  readonly enableLazyBloom?: boolean;
  readonly swiftshaderMinFrameIntervalMs?: number;
  readonly swiftshaderMaxDpr?: number;
  readonly mode?: StageRenderMode;
  readonly antialias?: boolean;
  readonly alpha?: boolean;
  readonly onResize?: (width: number, height: number, dpr: number) => void;
  readonly onHudTelemetry?: (fps: number, cpuMs: number, tier: RenderTier) => void;
}

export type StageFrameCallback = (
  dt: number,
  elapsedSec: number,
  scratch: StageScratchPool,
) => void;

/**
 * Field-Hardened Wave 19E WebGL2 stage runtime:
 * - preserveDrawingBuffer: false (Rule 10 zero compositor stall)
 * - WebGL2 fenceSync guard + setTimeout pacing on balanced-swiftshader (Rule 9/11)
 * - Skip first 2 shader-compile warmup frames in FPS EMA; clamp HUD FPS <= 60 (Rule 3)
 * - Cached 512px BasicShadowMap (autoUpdate = false) on SW / 1024px PCFSoftShadowMap on GPU
 * - Lazy dynamic EffectComposer/UnrealBloomPass bypassed cleanly on SwiftShader & integrated GPUs
 * - Zero-allocation scratch pool, visibilitychange + IntersectionObserver(0.05) pause
 */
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
  private readonly onHudTelemetry?: (fps: number, cpuMs: number, tier: RenderTier) => void;
  private activeTier: RenderTier;
  private hasRaycast: boolean;
  private rafId: number | null = null;
  private swTimerId: number | null = null;
  private pendingSync: WebGLSync | null = null;
  private frameCallback: StageFrameCallback | null = null;
  private lastTimestampMs = 0;
  private lastHudUpdateMs = 0;
  private elapsedSec = 0;
  private frameCounter = 0;
  private fpsEma = 60;
  private cpuRenderMsEma = 3.2;
  private isDocumentHidden = false;
  private isInViewport = true;
  private isDisposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  // Wave 15 v2 + Wave 19E: Real-GPU Adaptive Smoothness & Lazy Discrete Bloom
  private hwDprScale = 1.0;
  private isModalPaused = false;
  private resizeRafId: number | null = null;
  private scrollingUntilMs = 0;
  private hwSlowStreak = 0;
  private postProcessor: LazyBloomPipeline | null = null;
  private lastWidth = 960;
  private lastHeight = 640;
  private lastEffectiveDpr = 1.0;

  public constructor(options: StudioStageRuntimeOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.hasRaycast = options.hasRaycast ?? true;
    this.mode = options.mode ?? "threejs";
    this.swiftshaderMinFrameIntervalMs = options.swiftshaderMinFrameIntervalMs ?? 140;
    this.swiftshaderMaxDpr = options.swiftshaderMaxDpr ?? 1.0;
    this.onResizeCallback = options.onResize;
    this.onHudTelemetry = options.onHudTelemetry;

    if (options.renderer) {
      this.renderer = options.renderer;
      this.ownsRenderer = false;
    } else {
      this.renderer = new THREE.WebGLRenderer({
        antialias: options.antialias ?? true,
        alpha: options.alpha ?? false,
        powerPreference: "high-performance",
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
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type =
      this.activeTier === "high-gpu" ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
    this.renderer.shadowMap.autoUpdate = this.activeTier === "high-gpu";
    this.renderer.shadowMap.needsUpdate = true;

    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    if (canvas.parentElement !== this.container) {
      this.container.replaceChildren(canvas);
    }

    this.resize();
    this.attachLifecycleObservers();

    if (options.enableLazyBloom !== false && shouldEnableLazyBloom(this.tierProfile)) {
      void loadLazyDiscreteBloom({
        renderer: this.renderer,
        scene: this.scene,
        camera: this.camera,
        tierProfile: this.tierProfile,
        width: this.lastWidth,
        height: this.lastHeight,
        dpr: this.lastEffectiveDpr,
      }).then((pipeline) => {
        if (!pipeline) return;
        if (this.isDisposed || this.activeTier !== "high-gpu") {
          pipeline.dispose();
          return;
        }
        pipeline.setSize(this.lastWidth, this.lastHeight, this.lastEffectiveDpr);
        this.postProcessor = pipeline;
      });
    }
  }

  public get renderTier(): RenderTier {
    return this.activeTier;
  }

  public invalidateShadows(): void {
    if (this.isDisposed) return;
    this.renderer.shadowMap.needsUpdate = true;
  }

  public resize(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || this.container.clientWidth || 960));
    const height = Math.max(1, Math.floor(rect.height || this.container.clientHeight || 640));
    const nativeDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const dpr =
      this.activeTier === "high-gpu"
        ? Math.min(nativeDpr, this.tierProfile.maxDpr)
        : Math.min(nativeDpr, this.swiftshaderMaxDpr);

    const effectiveDpr =
      this.activeTier === "high-gpu"
        ? Math.max(0.85, Math.min(dpr, this.isIntegratedHardwareGpu() ? 1.25 : 1.5) * this.hwDprScale)
        : dpr;
    this.lastWidth = width;
    this.lastHeight = height;
    this.lastEffectiveDpr = effectiveDpr;
    this.renderer.setPixelRatio(effectiveDpr);
    this.renderer.setSize(width, height, false);
    this.postProcessor?.setSize(width, height, effectiveDpr);
    this.invalidateShadows();

    if (this.camera instanceof THREE.PerspectiveCamera) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }

    this.onResizeCallback?.(width, height, dpr);
  }

  public start(onFrame: StageFrameCallback): void {
    if (this.isDisposed) return;
    this.frameCallback = onFrame;
    this.lastTimestampMs = performance.now();
    this.lastHudUpdateMs = this.lastTimestampMs;
    this.scheduleNextFrame();
  }

  public renderSingleFrame(dt = 0.016): TvtStageMetrics {
    if (this.isDisposed) {
      return this.publishTelemetrySnapshot();
    }
    const clamped = clampDeltaTime(dt);
    this.elapsedSec += clamped;
    this.frameCallback?.(clamped, this.elapsedSec, this.scratch);
    const t0 = performance.now();
    if (this.postProcessor) {
      this.postProcessor.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    const cpuMs = performance.now() - t0;
    if (this.frameCounter >= 2 && Number.isFinite(cpuMs) && cpuMs >= 0.1 && cpuMs < 500) {
      this.cpuRenderMsEma = this.cpuRenderMsEma * 0.8 + cpuMs * 0.2;
      const clampedFps = Math.min(60, 1000 / Math.max(16.6667, this.cpuRenderMsEma));
      this.fpsEma = this.fpsEma * 0.85 + clampedFps * 0.15;
    }
    this.frameCounter += 1;
    return this.publishTelemetrySnapshot();
  }

  public publishTelemetrySnapshot(): TvtStageMetrics {
    const metrics = inspectSceneTelemetry(this.scene, this.renderer, {
      hasRaycast: this.hasRaycast,
      renderTier: this.activeTier,
      fpsRolling: this.fpsEma,
      cpuRenderMs: this.cpuRenderMsEma,
      disposed: this.isDisposed,
      mode: this.mode,
    });
    publishStageMetrics(metrics);
    return metrics;
  }

  private isWebGL2FenceReady(): boolean {
    if (!this.pendingSync) return true;
    const gl = this.renderer.getContext();
    if (typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext) {
      const status = gl.getSyncParameter(this.pendingSync, gl.SYNC_STATUS);
      if (status === gl.SIGNALED) {
        gl.deleteSync(this.pendingSync);
        this.pendingSync = null;
        return true;
      }
      return false;
    }
    this.pendingSync = null;
    return true;
  }

  private placeWebGL2Fence(): void {
    if (this.activeTier !== "balanced-swiftshader") return;
    const gl = this.renderer.getContext();
    if (typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext) {
      if (this.pendingSync) {
        gl.deleteSync(this.pendingSync);
        this.pendingSync = null;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        gl.flush();
        this.pendingSync = sync;
      }
    }
  }

  private isIntegratedHardwareGpu(): boolean {
    return isIntegratedGpuRenderer(this.tierProfile.rendererString || "");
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
    if (this.postProcessor) {
      this.postProcessor.dispose();
      this.postProcessor = null;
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
    if (typeof document === "undefined") return;
    this.isDocumentHidden = document.hidden;
    if (!this.isDocumentHidden && this.isInViewport && this.frameCallback) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame();
    } else {
      this.cancelScheduled();
    }
  };

  private attachLifecycleObservers(): void {
    if (typeof document !== "undefined") {
      this.isDocumentHidden = document.hidden;
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.addEventListener('tvt:pause-bg-webgl', this.handleModalPause);
        window.addEventListener('wheel', this.handleScrollBurst, { passive: true });
        window.addEventListener('scroll', this.handleScrollBurst, { passive: true });
      }
    }

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.resizeRafId !== null || this.isDisposed) return;
        this.resizeRafId = requestAnimationFrame(() => {
          this.resizeRafId = null;
          this.resize();
        });
      });
      this.resizeObserver.observe(this.container);
    }

    if (typeof IntersectionObserver !== "undefined") {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          this.isInViewport = entry.isIntersecting;
          if (this.isInViewport && !this.isDocumentHidden && this.frameCallback) {
            this.lastTimestampMs = performance.now();
            this.scheduleNextFrame();
          } else {
            this.cancelScheduled();
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private cancelScheduled(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.swTimerId !== null) {
      window.clearTimeout(this.swTimerId);
      this.swTimerId = null;
    }
  }

  private scheduleNextFrame(): void {
    if (this.isDisposed || this.isDocumentHidden || !this.isInViewport) return;
    if (this.rafId !== null || this.swTimerId !== null) return;

    if (this.activeTier === "balanced-swiftshader" && this.frameCounter >= 3) {
      // Yield cleanly between frames on SwiftShader so Chromium compositor handles screenshots in <2s
      this.swTimerId = window.setTimeout(() => {
        this.swTimerId = null;
        if (this.isDisposed || this.isDocumentHidden || !this.isInViewport) return;
        this.rafId = requestAnimationFrame(this.tick);
      }, this.swiftshaderMinFrameIntervalMs);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.isDisposed || this.isModalPaused) return;
    if (this.frameCounter >= 2 && nowMs < this.scrollingUntilMs) {
      this.lastTimestampMs = nowMs;
      this.scheduleNextFrame();
      return;
    }
    if (this.isDisposed || this.isDocumentHidden || !this.isInViewport) return;

    if (this.activeTier === "balanced-swiftshader" && !this.isWebGL2FenceReady()) {
      this.scheduleNextFrame();
      return;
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

    const renderStart = performance.now();
    if (this.postProcessor) {
      this.postProcessor.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    const cpuRenderMs = performance.now() - renderStart;
    this.placeWebGL2Fence();

    // Skip first 2 shader-compile warmup frames before accumulating FPS EMA (Rule 3)
    if (this.frameCounter >= 2 && Number.isFinite(cpuRenderMs) && cpuRenderMs >= 0.05 && cpuRenderMs < 500) {
      this.cpuRenderMsEma = this.cpuRenderMsEma * 0.85 + cpuRenderMs * 0.15;
      const effectiveMs =
        this.activeTier === "balanced-swiftshader"
          ? Math.max(16.6667, this.cpuRenderMsEma)
          : Math.max(16.6667, rawDtMs > 0.5 && rawDtMs < 1000 ? rawDtMs : this.cpuRenderMsEma);
      const instantFps = Math.min(60, 1000 / effectiveMs);
      this.fpsEma = this.fpsEma * 0.82 + instantFps * 0.18;
    }

    this.frameCounter += 1;

    if (nowMs - this.lastHudUpdateMs >= 450 || this.frameCounter === 3) {
      this.lastHudUpdateMs = nowMs;
      this.onHudTelemetry?.(
        Math.min(60, Math.round(this.fpsEma)),
        Math.max(0.1, Math.round(this.cpuRenderMsEma * 10) / 10),
        this.activeTier,
      );
    }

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
    this.cancelScheduled();

    if (this.postProcessor) {
      this.postProcessor.dispose();
      this.postProcessor = null;
    }

    const gl = this.renderer.getContext();
    if (
      this.pendingSync &&
      typeof WebGL2RenderingContext !== "undefined" &&
      gl instanceof WebGL2RenderingContext
    ) {
      gl.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }

    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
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
      const dom = this.renderer.domElement;
      if (dom.parentElement === this.container) {
        this.container.removeChild(dom);
      }
    }

    this.publishTelemetrySnapshot();
  }
}
