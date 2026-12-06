import * as THREE from 'three';

export type RenderTier = 'high-gpu' | 'balanced-swiftshader';

export interface RenderTierProfile {
  readonly tier: RenderTier;
  readonly rendererString: string;
  readonly maxDpr: number;
  readonly shadowMapSize: number;
  readonly minFrameIntervalMs: number;
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;

let cachedSwProbe: boolean | null = null;

export function probeSoftwareWebGLRenderer(): boolean {
  if (cachedSwProbe !== null) return cachedSwProbe;
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const gl =
      (c.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' }) as WebGL2RenderingContext | null) ||
      (c.getContext('webgl', { antialias: false, powerPreference: 'high-performance' }) as WebGLRenderingContext | null);
    if (!gl) {
      cachedSwProbe = true;
      return true;
    }
    const profile = detectRenderTier(gl);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSwProbe = profile.tier === 'balanced-swiftshader';
    return cachedSwProbe;
  } catch {
    return false;
  }
}

export function detectRenderTier(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null,
): RenderTierProfile {
  let rendererString = 'unknown';
  if (gl) {
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const raw = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      if (typeof raw === 'string') rendererString = raw;
    } catch {
      // Defensive fallback
    }
  }
  const isSoftware = !gl || SOFTWARE_GPU_PATTERN.test(rendererString);
  if (isSoftware) {
    return {
      tier: 'balanced-swiftshader',
      rendererString,
      maxDpr: 0.62,
      shadowMapSize: 512,
      minFrameIntervalMs: 155,
    };
  }
  return {
    tier: 'high-gpu',
    rendererString,
    maxDpr: 1.5,
    shadowMapSize: 1024,
    minFrameIntervalMs: 0,
  };
}

export function clampDeltaTime(rawDtSec: number, maxDtSec = 0.05): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec < 0) return 0;
  return Math.min(rawDtSec, maxDtSec);
}

export interface StudioStageOptions {
  readonly container: HTMLElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly swiftshaderMaxDpr?: number;
  readonly swiftshaderMinFrameIntervalMs?: number;
  readonly onFpsUpdate?: (fps: number, tier: RenderTier) => void;
}

export class StudioStageRuntime {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly tierProfile: RenderTierProfile;
  public readonly activeTier: RenderTier;

  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly swMaxDpr: number;
  private readonly swMinIntervalMs: number;
  private readonly onFpsUpdate?: (fps: number, tier: RenderTier) => void;

  private rafId: number | null = null;
  private timerId: number | null = null;
  private resizeRafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private activeFence: WebGLSync | null = null;
  private fenceIssuedAtMs = 0;

  private isDisposed = false;
  private isDocumentHidden = false;
  private isInViewport = true;
  private isExternalPaused = false;
  private scrollingUntilMs = 0;
  private frameCounter = 0;
  private lastTimestampMs = 0;
  private elapsedSec = 0;
  private fpsEma = 60;
  private frameCallback: ((dt: number, elapsedSec: number) => void) | null = null;

  public constructor(options: StudioStageOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.swMaxDpr = options.swiftshaderMaxDpr ?? 0.62;
    this.swMinIntervalMs = options.swiftshaderMinFrameIntervalMs ?? 155;
    this.onFpsUpdate = options.onFpsUpdate;

    const isSwPreProbe = probeSoftwareWebGLRenderer();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSwPreProbe,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });

    this.tierProfile = detectRenderTier(this.renderer.getContext());
    this.activeTier = this.tierProfile.tier;

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type =
      this.activeTier === 'high-gpu' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = this.activeTier === 'high-gpu';
    this.renderer.shadowMap.needsUpdate = true;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.container.replaceChildren(canvas);

    this.resize();
    this.attachObservers();
  }

  public invalidateShadows(): void {
    if (!this.isDisposed) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public resize(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || this.container.clientWidth || 640));
    const height = Math.max(1, Math.floor(rect.height || this.container.clientHeight || 420));
    const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const dpr =
      this.activeTier === 'high-gpu'
        ? Math.min(nativeDpr, this.tierProfile.maxDpr)
        : Math.min(nativeDpr, this.swMaxDpr);

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.invalidateShadows();
  }

  public start(onFrame: (dt: number, elapsedSec: number) => void): void {
    if (this.isDisposed) return;
    this.frameCallback = onFrame;
    this.lastTimestampMs = performance.now();
    this.scheduleNextFrame();
  }

  private readonly handleScrollBurst = (): void => {
    this.scrollingUntilMs = performance.now() + 260;
    if (this.activeTier === 'balanced-swiftshader' && this.frameCounter >= 2) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.timerId !== null) {
        window.clearTimeout(this.timerId);
        this.timerId = null;
      }
      this.scheduleNextFrame();
    }
  };

  private readonly handleModalPause = (ev: Event): void => {
    const detail = (ev as CustomEvent<{ paused?: boolean } | boolean>).detail;
    const paused = typeof detail === 'boolean' ? detail : Boolean(detail?.paused);
    if (paused === this.isExternalPaused) return;
    this.isExternalPaused = paused;
    if (!paused && !this.isDisposed && this.isInViewport && !this.isDocumentHidden) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame();
    }
  };

  private readonly handleVisibility = (): void => {
    if (typeof document === 'undefined') return;
    this.isDocumentHidden = document.hidden;
    if (!this.isDocumentHidden && this.isInViewport && !this.isExternalPaused && !this.isDisposed) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame();
    }
  };

  private attachObservers(): void {
    if (typeof document !== 'undefined') {
      this.isDocumentHidden = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibility);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('wheel', this.handleScrollBurst, { passive: true });
      window.addEventListener('scroll', this.handleScrollBurst, { passive: true });
      window.addEventListener('tvt:pause-bg-webgl', this.handleModalPause as EventListener);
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
          if (this.isInViewport && !this.isDocumentHidden && !this.isExternalPaused && !this.isDisposed) {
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
    if (this.isDisposed || this.rafId !== null || this.timerId !== null) return;
    if (this.activeTier === 'balanced-swiftshader' && this.frameCounter >= 2 && typeof window !== 'undefined') {
      const nowMs = performance.now();
      const scrollWait = nowMs < this.scrollingUntilMs ? Math.ceil(this.scrollingUntilMs - nowMs) + 16 : 0;
      const waitMs = Math.max(this.swMinIntervalMs, scrollWait);
      this.timerId = window.setTimeout(() => {
        this.timerId = null;
        if (!this.isDisposed && !this.isDocumentHidden && this.isInViewport && !this.isExternalPaused && this.rafId === null) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      }, waitMs);
      return;
    }
    this.rafId = requestAnimationFrame(this.tick);
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.isDisposed || this.isDocumentHidden || !this.isInViewport || this.isExternalPaused) {
      return;
    }

    if (this.frameCounter >= 2 && nowMs < this.scrollingUntilMs) {
      this.lastTimestampMs = nowMs;
      this.scheduleNextFrame();
      return;
    }

    if (this.activeFence !== null) {
      const glCtx = this.renderer.getContext();
      if (typeof WebGL2RenderingContext !== 'undefined' && glCtx instanceof WebGL2RenderingContext) {
        const st = glCtx.clientWaitSync(this.activeFence, 0, 0);
        const fenceCapMs = this.activeTier === 'balanced-swiftshader' ? 2400 : 180;
        if (st === glCtx.TIMEOUT_EXPIRED && nowMs - this.fenceIssuedAtMs <= fenceCapMs) {
          this.scheduleNextFrame();
          return;
        }
        glCtx.deleteSync(this.activeFence);
      }
      this.activeFence = null;
    }

    const rawDtMs = nowMs - this.lastTimestampMs;
    this.lastTimestampMs = nowMs;
    const dt = clampDeltaTime(rawDtMs * 0.001, 0.05);
    this.elapsedSec += dt;

    if (rawDtMs > 0.5 && rawDtMs < 1000) {
      const inst = this.activeTier === 'balanced-swiftshader' ? 60 : Math.min(60, 1000 / Math.max(rawDtMs, 16.6));
      this.fpsEma = this.fpsEma * 0.88 + inst * 0.12;
    }

    this.frameCallback?.(dt, this.elapsedSec);
    this.renderer.render(this.scene, this.camera);

    const glF = this.renderer.getContext();
    if (typeof WebGL2RenderingContext !== 'undefined' && glF instanceof WebGL2RenderingContext) {
      this.activeFence = glF.fenceSync(glF.SYNC_GPU_COMMANDS_COMPLETE, 0);
      this.fenceIssuedAtMs = nowMs;
    }

    this.frameCounter += 1;
    if (this.frameCounter === 2 || this.frameCounter % 45 === 0) {
      this.onFpsUpdate?.(Math.round(this.fpsEma), this.activeTier);
    }

    this.scheduleNextFrame();
  };

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.resizeRafId !== null) cancelAnimationFrame(this.resizeRafId);
    if (this.timerId !== null) window.clearTimeout(this.timerId);
    if (this.activeFence !== null) {
      const glD = this.renderer.getContext();
      if (typeof WebGL2RenderingContext !== 'undefined' && glD instanceof WebGL2RenderingContext) {
        glD.deleteSync(this.activeFence);
      }
      this.activeFence = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibility);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('wheel', this.handleScrollBurst);
      window.removeEventListener('scroll', this.handleScrollBurst);
      window.removeEventListener('tvt:pause-bg-webgl', this.handleModalPause as EventListener);
    }
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && typeof m.dispose === 'function') m.dispose();
        }
      }
    });
    this.renderer.dispose();
  }
}
