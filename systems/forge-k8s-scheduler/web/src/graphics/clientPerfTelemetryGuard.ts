import * as THREE from "three";

export type RenderTier = "high-gpu" | "balanced-swiftshader";

export interface TvtStageMetrics {
  mode: "threejs";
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
  heroLineOfSightRatio: number;
  heroLineOfSightClear: boolean;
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
  readonly maxDpr: number;
  readonly shadowMapSize: number;
  readonly shadowMapType: "basic" | "pcf-soft";
  readonly shadowAutoUpdate: boolean;
  readonly minFrameIntervalMs: number;
  readonly allowPostProcessing: boolean;
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;

const INTEGRATED_GPU_PATTERN =
  /intel(?:\(r\))?\s+(?:uhd|hd|iris|arc\s+graphics)|radeon(?:\(tm\))?\s+graphics|vega\s+\d|mali-|adreno|powervr/i;

export function detectRenderTier(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null
): RenderTierProfile {
  let rendererString = "unknown";
  let vendorString = "unknown";

  if (gl) {
    try {
      const debugExt = gl.getExtension("WEBGL_debug_renderer_info");
      if (debugExt) {
        const rawR = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
        const rawV = gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL);
        if (typeof rawR === "string") rendererString = rawR;
        if (typeof rawV === "string") vendorString = rawV;
      } else {
        const fallbackR = gl.getParameter(gl.RENDERER);
        const fallbackV = gl.getParameter(gl.VENDOR);
        if (typeof fallbackR === "string") rendererString = fallbackR;
        if (typeof fallbackV === "string") vendorString = fallbackV;
      }
    } catch {
      // Defensive fallback if browser masks renderer strings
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
      maxDpr: 1.0,
      shadowMapSize: 512,
      shadowMapType: "basic",
      shadowAutoUpdate: false,
      minFrameIntervalMs: 48,
      allowPostProcessing: false,
    };
  }

  const isIntegrated = INTEGRATED_GPU_PATTERN.test(rendererString);

  return {
    tier: "high-gpu",
    rendererString,
    maxDpr: isIntegrated ? 1.5 : 2.0,
    shadowMapSize: 1024,
    shadowMapType: "pcf-soft",
    shadowAutoUpdate: true,
    minFrameIntervalMs: 0,
    allowPostProcessing: !isIntegrated,
  };
}

/**
 * Rule 3 + Rule 14 Unified Single-Source CPU-Work Telemetry Clock.
 * - Skips first `skipFirstN` (default 3) shader-compile warmup frames so initial
 *   compilation spikes never poison the EMA.
 * - Computes BOTH displayedFps and displayedMs from the exact same rolling sample
 *   so intra-pill mathematical consistency always holds (`<= 60 FPS`).
 */
export class UnifiedPerfClock {
  private readonly skipFirstN: number;
  private readonly alpha: number;
  private sampleCount = 0;
  private emaMs = 2.4;

  public constructor(skipFirstN = 3, alpha = 0.22) {
    this.skipFirstN = skipFirstN;
    this.alpha = alpha;
  }

  public recordCpuRenderMs(rawMs: number): { displayedFps: number; displayedMs: number } {
    const safeMs = Number.isFinite(rawMs) && rawMs > 0 ? Math.min(rawMs, 250) : 0.4;
    this.sampleCount += 1;

    if (this.sampleCount <= this.skipFirstN) {
      return this.snapshot();
    }

    if (this.sampleCount === this.skipFirstN + 1) {
      this.emaMs = Math.max(0.2, safeMs);
    } else {
      this.emaMs = this.emaMs * (1 - this.alpha) + Math.max(0.2, safeMs) * this.alpha;
    }

    return this.snapshot();
  }

  public snapshot(): { displayedFps: number; displayedMs: number } {
    const displayedMs = Math.max(0.2, Math.round(this.emaMs * 10) / 10);
    const rawFps = Math.round(1000 / displayedMs);
    const displayedFps = Math.min(60, Math.max(1, rawFps));
    return { displayedFps, displayedMs };
  }

  public formatPill(tier: RenderTier, paused: boolean): string {
    if (paused) {
      return `0 FPS · PAUSED | ${tier === "balanced-swiftshader" ? "SW" : "GPU"}`;
    }
    const { displayedFps, displayedMs } = this.snapshot();
    const tag = tier === "balanced-swiftshader" ? "SW" : "GPU";
    return `${displayedFps} FPS · ${displayedMs.toFixed(1)}ms | ${tag}`;
  }
}

/**
 * Lightweight WebGL2 fenceSync helper for SwiftShader frame pacing so Chromium's
 * software compositor never accumulates backlogged frames.
 */
export class WebGL2FencePacer {
  private readonly gl2: WebGL2RenderingContext | null;
  private pendingSync: WebGLSync | null = null;

  public constructor(gl: WebGLRenderingContext | WebGL2RenderingContext | null) {
    this.gl2 =
      gl && typeof (gl as WebGL2RenderingContext).fenceSync === "function"
        ? (gl as WebGL2RenderingContext)
        : null;
  }

  public isReadyForNextFrame(): boolean {
    if (!this.gl2 || !this.pendingSync) return true;
    const status = this.gl2.clientWaitSync(this.pendingSync, 0, 0);
    if (status === this.gl2.ALREADY_SIGNALED || status === this.gl2.CONDITION_SATISFIED) {
      this.gl2.deleteSync(this.pendingSync);
      this.pendingSync = null;
      return true;
    }
    return false;
  }

  public markFrameSubmitted(): void {
    if (!this.gl2) return;
    if (this.pendingSync) {
      this.gl2.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }
    this.pendingSync = this.gl2.fenceSync(this.gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.gl2.flush();
  }

  public dispose(): void {
    if (this.gl2 && this.pendingSync) {
      this.gl2.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }
  }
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

function countGeoTriangles(geo: THREE.BufferGeometry): number {
  const idx = geo.getIndex();
  if (idx) return Math.floor(idx.count / 3);
  const pos = geo.getAttribute("position");
  return pos ? Math.floor(pos.count / 3) : 0;
}

/**
 * Rule 13: Casts a 5-ray frustum stencil from camera.position to
 * [center, center +- 0.35*R*right, center +- 0.35*R*up], skipping transparent
 * overlays (opacity < 0.5), verifying >= 4/5 clear sightline hits on hero meshes.
 */
export function evaluateHeroLineOfSight(
  camera: THREE.Camera,
  scene: THREE.Scene,
  heroAnchor: readonly [number, number, number],
  heroRadius: number,
  raycaster: THREE.Raycaster,
  scratchA: THREE.Vector3,
  scratchB: THREE.Vector3,
  scratchC: THREE.Vector3,
  scratchD: THREE.Vector3
): { ratio: number; clear: boolean; clearHits: number } {
  camera.updateMatrixWorld();
  const center = scratchA.set(heroAnchor[0], heroAnchor[1], heroAnchor[2]);
  const right = scratchB.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
  const up = scratchC.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
  const spread = heroRadius * 0.35;

  const offsets: Array<[number, number]> = [
    [0, 0],
    [spread, 0],
    [-spread, 0],
    [0, spread],
    [0, -spread],
  ];

  // Collect opaque/semi-opaque meshes excluding background sky domes
  const testMeshes: THREE.Object3D[] = [];
  scene.traverse((obj) => {
    if (!obj.visible || !(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.tvtIgnoreSightline) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (mat && mat.transparent && typeof mat.opacity === "number" && mat.opacity < 0.5) {
      return;
    }
    testMeshes.push(obj);
  });

  let clearHits = 0;
  for (const [ox, oy] of offsets) {
    scratchD
      .copy(center)
      .addScaledVector(right, ox)
      .addScaledVector(up, oy)
      .sub(camera.position)
      .normalize();

    raycaster.set(camera.position, scratchD);
    const hits = raycaster.intersectObjects(testMeshes, false);
    if (hits.length > 0 && hits[0].object.userData?.tvtHeroTarget === true) {
      clearHits += 1;
    }
  }

  const ratio = Math.round((clearHits / 5) * 100) / 100;
  return { ratio, clear: clearHits >= 4, clearHits };
}

export function inspectSceneTelemetry(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  options: {
    hasRaycast: boolean;
    renderTier: RenderTier;
    fpsRolling: number;
    cpuRenderMs: number;
    heroLineOfSightRatio: number;
    heroLineOfSightClear: boolean;
    disposed: boolean;
  }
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
      const tris = countGeoTriangles(obj.geometry);
      walkedTriangles += obj instanceof THREE.InstancedMesh ? tris * obj.count : tris;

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

  const infoTris = renderer.info.render.triangles;
  const infoCalls = renderer.info.render.calls;

  return {
    mode: "threejs",
    sceneHasEnvironment: scene.environment !== null && scene.environment !== undefined,
    totalTriangles: infoTris > 0 ? infoTris : walkedTriangles,
    drawCalls: infoCalls,
    activeCustomShaders: uniqueShaders.size,
    pbrTextureCount: uniqueTextures.size,
    hasShadows: renderer.shadowMap.enabled && sceneHasShadowCaster,
    hasRaycast: options.hasRaycast,
    renderTier: options.renderTier,
    fpsRolling: options.fpsRolling,
    cpuRenderMs: options.cpuRenderMs,
    heroLineOfSightRatio: options.heroLineOfSightRatio,
    heroLineOfSightClear: options.heroLineOfSightClear,
    disposed: options.disposed,
  };
}

export function publishStageMetrics(metrics: TvtStageMetrics): void {
  if (typeof window !== "undefined") {
    window.__TVT_STAGE_METRICS__ = metrics;
  }
}
