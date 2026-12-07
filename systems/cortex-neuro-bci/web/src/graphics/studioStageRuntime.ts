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
  readonly isIntegratedGpu: boolean;
  readonly maxDpr: number;
  readonly shadowMapSize: number;
  readonly shadowMapType: THREE.ShadowMapType;
  readonly minFrameIntervalMs: number;
  readonly shadowAutoUpdate: boolean;
  readonly allowPostProcessing: boolean;
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;
const INTEGRATED_GPU_PATTERN =
  /intel|uhd|iris|radeon\s+graphics|radeon\(tm\)\s+vega|vega\s+\d|mali|adreno|powervr/i;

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
    return {
      tier: 'balanced-swiftshader',
      rendererString,
      vendorString,
      isIntegratedGpu: false,
      maxDpr: 1.0,
      shadowMapSize: 512,
      shadowMapType: THREE.BasicShadowMap,
      minFrameIntervalMs: 140,
      shadowAutoUpdate: false,
      allowPostProcessing: false,
    };
  }

  const isIntegratedGpu = INTEGRATED_GPU_PATTERN.test(rendererString);

  return {
    tier: 'high-gpu',
    rendererString,
    vendorString,
    isIntegratedGpu,
    maxDpr: isIntegratedGpu ? 1.25 : 2,
    shadowMapSize: isIntegratedGpu ? 512 : 1024,
    shadowMapType: isIntegratedGpu ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap,
    minFrameIntervalMs: 0,
    shadowAutoUpdate: true,
    allowPostProcessing: !isIntegratedGpu,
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
  readonly colorB: THREE.Color;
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
    colorB: new THREE.Color(),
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
  readonly onFpsSample?: (fpsClamped: number, cpuMs: number, tier: RenderTier) => void;
}

export type StageFrameCallback = (
  dt: number,
  elapsedSec: number,
  scratch: StageScratchPool,
  rawDtSec: number,
) => void;

interface DisposablePostProcessor {
  readonly isActive: boolean;
  render(): void;
  setSize(width: number, height: number, pixelRatio: number): void;
  setBloomStrength(strength: number): void;
  dispose(): void;
}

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
  private readonly onFpsSample?: (fpsClamped: number, cpuMs: number, tier: RenderTier) => void;
  private activeTier: RenderTier;
  private hasRaycast: boolean;
  private rafId: number | null = null;
  private swTimerId: number | null = null;
  private pendingFence: WebGLSync | null = null;
  private frameCallback: StageFrameCallback | null = null;
  private lastTimestampMs = 0;
  private elapsedSec = 0;
  private frameCounter = 0;
  private cpuFrameMsEma = 4.2;
  private fpsClamped = 60;
  private isDocumentHidden = false;
  private isInViewport = true;
  private isDisposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  // Wave 15 v2 + Wave 19E: Real-GPU Adaptive Smoothness & Lazy Discrete-GPU PostProcessing
  private hwDprScale = 1.0;
  private isModalPaused = false;
  private resizeRafId: number | null = null;
  private hwSlowStreak = 0;
  private hwLastTickMs = 0;
  private scrollingUntilMs = 0;
  private postProcessor: DisposablePostProcessor | null = null;
  private postProcessorAttempted = false;
  private lastWidth = 960;
  private lastHeight = 600;
  private lastEffectiveDpr = 1.0;

  public constructor(options: StudioStageRuntimeOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.hasRaycast = options.hasRaycast ?? true;
    this.swiftshaderMinFrameIntervalMs = options.swiftshaderMinFrameIntervalMs ?? 140;
    this.swiftshaderMaxDpr = options.swiftshaderMaxDpr ?? 1.0;
    this.onResizeCallback = options.onResize;
    this.onFpsSample = options.onFpsSample;

    // Rule 10: ALWAYS preserveDrawingBuffer: false so Chromium compositor never stalls screenshots
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });

    const gl = this.renderer.getContext();
    this.tierProfile = detectRenderTier(gl);
    this.activeTier = this.tierProfile.tier;

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    // Wave 19E: 512px THREE.BasicShadowMap on SwiftShader, <= 1024px PCF on GPU; shadowMap.autoUpdate = false on SW
    this.renderer.shadowMap.type = this.tierProfile.shadowMapType;
    this.renderer.shadowMap.autoUpdate = this.activeTier === 'high-gpu';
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

  public invalidateShadows(): void {
    if (this.isDisposed) return;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /**
   * Wave 19E: Lazily loads EffectComposer/UnrealBloomPass ONLY on discrete high-GPU.
   * Cleanly bypassed (0 KB downloaded, 0 passes) on SwiftShader & integrated GPUs.
   */
  public enableDiscreteBloom(): void {
    if (this.isDisposed || this.postProcessorAttempted) return;
    if (!this.tierProfile.allowPostProcessing) return;
    this.postProcessorAttempted = true;
    void import('./lazyPostProcessing')
      .then((mod) =>
        mod.createLazyDiscretePostProcessor({
          renderer: this.renderer,
          scene: this.scene,
          camera: this.camera,
          width: this.lastWidth,
          height: this.lastHeight,
          pixelRatio: this.lastEffectiveDpr,
        }),
      )
      .then((handle) => {
        if (this.isDisposed || this.hwDprScale < 0.99) {
          handle.dispose();
          return;
        }
        this.postProcessor = handle;
      })
      .catch(() => {
        // Fallback silently to direct renderer.render()
      });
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

    const effectiveDpr =
      this.activeTier === 'high-gpu'
        ? Math.max(0.85, Math.min(dpr, this.isIntegratedHardwareGpu() ? 1.25 : 1.5) * this.hwDprScale)
        : dpr;
    this.lastWidth = width;
    this.lastHeight = height;
    this.lastEffectiveDpr = effectiveDpr;
    this.renderer.setPixelRatio(effectiveDpr);
    // Squad 11E Rule: always pass updateStyle=false so CSS width/height 100% stays crisp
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
    this.scheduleNextFrame(false);
  }

  public renderImmediate(): void {
    if (this.isDisposed) return;
    if (this.postProcessor && this.postProcessor.isActive) {
      this.postProcessor.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public publishTelemetrySnapshot(): TvtStageMetrics {
    const metrics = inspectSceneTelemetry(this.scene, this.renderer, {
      hasRaycast: this.hasRaycast,
      renderTier: this.activeTier,
      fpsRolling: this.fpsClamped,
      disposed: this.isDisposed,
      mode: 'threejs',
    });
    publishStageMetrics(metrics);
    return metrics;
  }

  private isIntegratedHardwareGpu(): boolean {
    return this.tierProfile.isIntegratedGpu;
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
    if (typeof document === 'undefined') return;
    this.isDocumentHidden = document.hidden;
    if (!this.isDocumentHidden && this.isInViewport && this.frameCallback) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame(false);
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

  private scheduleNextFrame(paceSoftware: boolean): void {
    if (this.isDisposed || this.rafId !== null || this.swTimerId !== null) return;
    if (this.isDocumentHidden || !this.isInViewport) return;

    // Rule 11: Yield cleanly between balanced-swiftshader frames via setTimeout so
    // Chromium compositor gets idle slices for <2s Playwright screenshots.
    if (paceSoftware && this.activeTier === 'balanced-swiftshader') {
      this.swTimerId = window.setTimeout(() => {
        this.swTimerId = null;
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

    // WebGL2 fenceSync backpressure check on SwiftShader (never saturate Chromium GPU queue)
    const gl = this.renderer.getContext();
    const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    if (this.activeTier === 'balanced-swiftshader' && isWebGL2 && this.pendingFence !== null) {
      const status = gl.getSyncParameter(this.pendingFence, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.scheduleNextFrame(true);
        return;
      }
      gl.deleteSync(this.pendingFence);
      this.pendingFence = null;
    }

    const rawDtMs = Math.max(0, nowMs - this.lastTimestampMs);
    this.lastTimestampMs = nowMs;
    const rawDtSec = rawDtMs * 0.001;
    const dt = clampDeltaTime(rawDtSec, 0.05);
    this.elapsedSec += dt;

    this.frameCallback?.(dt, this.elapsedSec, this.scratch, rawDtSec);

    // Rule 3: measure actual CPU render duration around renderer.render()
    const t0 = performance.now();
    if (this.postProcessor && this.postProcessor.isActive) {
      this.postProcessor.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    if (this.activeTier === 'balanced-swiftshader' && isWebGL2) {
      this.pendingFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }
    const cpuWorkMs = Math.max(0.2, performance.now() - t0);

    this.frameCounter += 1;

    // Rule 3 Warmup Guard: skip first 2 shader-compile warmup frames before seeding cpuFrameMsEma
    if (this.frameCounter > 2) {
      if (this.frameCounter === 3) {
        this.cpuFrameMsEma = cpuWorkMs;
      } else {
        this.cpuFrameMsEma = this.cpuFrameMsEma * 0.85 + cpuWorkMs * 0.15;
      }
      const rawFps = 1000 / Math.max(this.cpuFrameMsEma, 1);
      this.fpsClamped = Math.min(60, Math.max(1, Math.round(rawFps)));
      this.onFpsSample?.(this.fpsClamped, this.cpuFrameMsEma, this.activeTier);
    } else if (this.frameCounter === 2) {
      this.onFpsSample?.(60, this.cpuFrameMsEma, this.activeTier);
    }

    if (
      this.frameCounter === 1 ||
      this.frameCounter === 3 ||
      this.frameCounter === 5 ||
      this.frameCounter % 10 === 0
    ) {
      this.publishTelemetrySnapshot();
    }

    // Pace after initial 3 warmup frames complete so hero arrival settles fast & crisp
    this.scheduleNextFrame(this.frameCounter >= 3);
  };

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.swTimerId !== null) {
      clearTimeout(this.swTimerId);
      this.swTimerId = null;
    }

    const gl = this.renderer.getContext();
    if (
      this.pendingFence !== null &&
      typeof WebGL2RenderingContext !== 'undefined' &&
      gl instanceof WebGL2RenderingContext
    ) {
      gl.deleteSync(this.pendingFence);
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

    this.postProcessor?.dispose();
    this.postProcessor = null;

    this.registry.disposeAll();

    this.scene.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.Line ||
        obj instanceof THREE.LineSegments ||
        obj instanceof THREE.Points
      ) {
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
