import * as THREE from "three";
import {
  DiscretePostBloomHandle,
  loadDiscretePostBloom,
  shouldEnableDiscretePostBloom,
} from "./discretePostBloom";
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
      // Defensive fallback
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
      minFrameIntervalMs: 145,
      shadowAutoUpdate: false,
    };
  }

  return {
    tier: "high-gpu",
    rendererString,
    vendorString,
    maxDpr: 2.0,
    shadowMapSize: 1024,
    minFrameIntervalMs: 0,
    shadowAutoUpdate: true,
  };
}

export interface StageScratchPool {
  readonly vec3A: THREE.Vector3;
  readonly vec3B: THREE.Vector3;
  readonly vec3C: THREE.Vector3;
  readonly vec2A: THREE.Vector2;
  readonly mat4A: THREE.Matrix4;
  readonly quatA: THREE.Quaternion;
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
    quatA: new THREE.Quaternion(),
    colorA: new THREE.Color(),
    raycaster: new THREE.Raycaster(),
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

const PBR_TEXTURE_SLOTS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "bumpMap",
  "emissiveMap",
  "aoMap",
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
  readonly camera: THREE.PerspectiveCamera;
  readonly hasRaycast?: boolean;
  readonly swiftshaderMinFrameIntervalMs?: number;
  readonly swiftshaderMaxDpr?: number;
  readonly onResize?: (width: number, height: number, dpr: number) => void;
  readonly onHudFrameStats?: (fpsClamped: number, cpuMs: number, tier: RenderTier) => void;
}

export type StageFrameCallback = (
  dt: number,
  elapsedSec: number,
  scratch: StageScratchPool,
  wallDtSec: number,
) => void;

/**
 * Wave 11 + Wave 19E Field-Hardened WebGL2 Stage Runtime:
 * - Rule 3: Clamped <= 60 FPS + real CPU render ms, skipping first 2 shader-compile warmup frames
 * - Rule 9: Zero React setState inside rAF; direct DOM ref stats callback; 145ms SW pacing @ DPR 1.0
 * - Rule 10: preserveDrawingBuffer: false, shadowMap.autoUpdate = false on SW, dirty-checked shadows
 * - Rule 11: WebGL2 fenceSync + setTimeout compositor yield slices on balanced-swiftshader
 * - Wave 19E: <=1024 shadows (512 BasicShadowMap on SW), lazy dynamic bloom strictly on discrete GPU
 */
export class StudioStageRuntime {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly tierProfile: RenderTierProfile;
  public readonly registry = new DisposableRegistry();
  public readonly scratch: StageScratchPool = createScratchPool();

  private readonly swiftshaderMinFrameIntervalMs: number;
  private readonly swiftshaderMaxDpr: number;
  private readonly onResizeCallback?: (width: number, height: number, dpr: number) => void;
  private readonly onHudFrameStats?: (fpsClamped: number, cpuMs: number, tier: RenderTier) => void;
  private readonly gl2: WebGL2RenderingContext | null = null;

  private activeTier: RenderTier;
  private hasRaycast: boolean;
  private rafId: number | null = null;
  private timerId: number | null = null;
  private pendingSync: WebGLSync | null = null;
  private pendingSyncSinceMs = 0;
  private frameCallback: StageFrameCallback | null = null;
  private lastTimestampMs = 0;
  private elapsedSec = 0;
  private frameCounter = 0;
  private cpuFrameMsEma = 4.5;
  private fpsClamped = 60;
  private isDocumentHidden = false;
  private isInViewport = true;
  private isDisposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  // Wave 15 v2 + Wave 19E: Real-GPU Adaptive Smoothness & Lazy Discrete Post-Bloom
  private hwDprScale = 1.0;
  private isModalPaused = false;
  private resizeRafId: number | null = null;
  private scrollingUntilMs = 0;
  private hwSlowStreak = 0;
  private postProcessor: DiscretePostBloomHandle | null = null;
  private postBloomLoadRequested = false;

  public constructor(options: StudioStageRuntimeOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.hasRaycast = options.hasRaycast ?? true;
    this.swiftshaderMinFrameIntervalMs = options.swiftshaderMinFrameIntervalMs ?? 145;
    this.swiftshaderMaxDpr = options.swiftshaderMaxDpr ?? 1.0;
    this.onResizeCallback = options.onResize;
    this.onHudFrameStats = options.onHudFrameStats;

    // Rule 10: ALWAYS preserveDrawingBuffer: false so SwiftShader compositor never stalls
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });

    const gl = this.renderer.getContext();
    if (typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext) {
      this.gl2 = gl;
    }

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
    this.container.replaceChildren(canvas);

    this.resize();
    this.attachLifecycleObservers();
    this.maybeInitDiscretePostBloom();
  }

  private maybeInitDiscretePostBloom(): void {
    if (this.postBloomLoadRequested || this.isDisposed) return;
    if (!shouldEnableDiscretePostBloom(this.activeTier, this.tierProfile.rendererString)) {
      return;
    }
    this.postBloomLoadRequested = true;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || this.container.clientWidth || 1040));
    const height = Math.max(1, Math.floor(rect.height || this.container.clientHeight || 600));
    const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 1.5);

    void loadDiscretePostBloom(this.renderer, this.scene, this.camera, width, height, dpr)
      .then((handle) => {
        if (this.isDisposed) {
          handle.dispose();
          return;
        }
        this.postProcessor = handle;
      })
      .catch(() => {
        // Fallback silently to direct renderer.render()
      });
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
    const width = Math.max(1, Math.floor(rect.width || this.container.clientWidth || 1040));
    const height = Math.max(1, Math.floor(rect.height || this.container.clientHeight || 600));
    const nativeDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const dpr =
      this.activeTier === "high-gpu"
        ? Math.min(nativeDpr, this.tierProfile.maxDpr)
        : Math.min(nativeDpr, this.swiftshaderMaxDpr);

    const effectiveDpr =
      this.activeTier === 'high-gpu'
        ? Math.max(0.85, Math.min(dpr, this.isIntegratedHardwareGpu() ? 1.25 : 1.5) * this.hwDprScale)
        : dpr;
    this.renderer.setPixelRatio(effectiveDpr);
    // Squad 11E Section 0 Law 1: always pass updateStyle=false
    this.renderer.setSize(width, height, false);
    this.postProcessor?.setSize(width, height, effectiveDpr);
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

  /** Synchronous immediate render (e.g. after discrete UI preset click). */
  public requestImmediateRender(): void {
    if (this.isDisposed || !this.frameCallback) return;
    this.clearPendingSchedules();
    this.scheduleNextFrame(0);
  }

  public publishTelemetrySnapshot(): TvtStageMetrics {
    const metrics = inspectSceneTelemetry(this.scene, this.renderer, {
      hasRaycast: this.hasRaycast,
      renderTier: this.activeTier,
      fpsRolling: this.fpsClamped,
      disposed: this.isDisposed,
      mode: "threejs",
    });
    publishStageMetrics(metrics);
    return metrics;
  }

  private isIntegratedHardwareGpu(): boolean {
    return /intel|uhd|iris|radeon(?:\(tm\))?\s+(?:graphics|vega)|vega\s+\d|mali|adreno|powervr/i.test(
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
      this.scheduleNextFrame(0);
    } else if (this.isDocumentHidden) {
      this.clearPendingSchedules();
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
            this.scheduleNextFrame(0);
          } else if (!this.isInViewport) {
            this.clearPendingSchedules();
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private clearPendingSchedules(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private scheduleNextFrame(delayMs: number): void {
    if (this.isDisposed || this.rafId !== null || this.timerId !== null) return;
    if (delayMs > 0) {
      // Rule 11: yield clean compositor idle slices on SwiftShader before next rAF
      this.timerId = window.setTimeout(() => {
        this.timerId = null;
        if (!this.isDisposed && !this.isDocumentHidden && this.isInViewport) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      }, delayMs);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private checkWebgl2FenceReady(nowMs: number): boolean {
    if (!this.gl2 || !this.pendingSync) return true;
    const status = this.gl2.getSyncParameter(this.pendingSync, this.gl2.SYNC_STATUS);
    if (status === this.gl2.SIGNALED || nowMs - this.pendingSyncSinceMs > 600) {
      this.gl2.deleteSync(this.pendingSync);
      this.pendingSync = null;
      return true;
    }
    return false;
  }

  private insertWebgl2Fence(nowMs: number): void {
    if (!this.gl2 || this.activeTier !== "balanced-swiftshader") return;
    if (this.pendingSync) {
      this.gl2.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }
    const sync = this.gl2.fenceSync(this.gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) {
      this.gl2.flush();
      this.pendingSync = sync;
      this.pendingSyncSinceMs = nowMs;
    }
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
      const remainingMs = Math.min(120, Math.max(24, Math.ceil(this.scrollingUntilMs - nowMs)));
      this.scheduleNextFrame(remainingMs);
      return;
    }
    if (this.isDisposed || this.isDocumentHidden || !this.isInViewport) return;

    // WebGL2 fenceSync guard on balanced-swiftshader so command buffer never backs up
    if (this.activeTier === "balanced-swiftshader" && !this.checkWebgl2FenceReady(nowMs)) {
      this.scheduleNextFrame(35);
      return;
    }

    const rawDtMs = Math.max(0, nowMs - this.lastTimestampMs);
    this.lastTimestampMs = nowMs;
    const dt = clampDeltaTime(rawDtMs * 0.001, 0.05);
    const wallDtSec = Math.min(0.25, rawDtMs * 0.001);
    this.elapsedSec += dt;

    this.frameCallback?.(dt, this.elapsedSec, this.scratch, wallDtSec);

    const t0 = performance.now();
    if (this.postProcessor) {
      this.postProcessor.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    const cpuRenderMs = Math.max(0.4, performance.now() - t0);

    this.insertWebgl2Fence(nowMs);
    this.frameCounter += 1;

    // Rule 3 + QA #419 fix: skip the first 2 shader-compile warmup frames before seeding EMA
    if (this.frameCounter === 3) {
      this.cpuFrameMsEma = Math.min(cpuRenderMs, 18.0);
    } else if (this.frameCounter > 3) {
      this.cpuFrameMsEma = this.cpuFrameMsEma * 0.85 + cpuRenderMs * 0.15;
    }

    // Clamp HUD & telemetry FPS strictly to <= 60 FPS derived from steady-state CPU work duration
    const effectiveFps = 1000 / Math.max(this.cpuFrameMsEma, 16.667);
    this.fpsClamped = Math.min(60, Math.max(1, Math.round(effectiveFps)));

    if (
      this.frameCounter === 1 ||
      this.frameCounter === 3 ||
      this.frameCounter === 5 ||
      this.frameCounter % 8 === 0
    ) {
      this.publishTelemetrySnapshot();
      this.onHudFrameStats?.(this.fpsClamped, this.cpuFrameMsEma, this.activeTier);
    }

    const nextDelay =
      this.activeTier === "balanced-swiftshader" ? this.swiftshaderMinFrameIntervalMs : 0;
    this.scheduleNextFrame(nextDelay);
  };

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.clearPendingSchedules();

    if (this.gl2 && this.pendingSync) {
      this.gl2.deleteSync(this.pendingSync);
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

    if (this.postProcessor) {
      this.postProcessor.dispose();
      this.postProcessor = null;
    }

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
    this.container.replaceChildren();
    this.publishTelemetrySnapshot();
  }
}
