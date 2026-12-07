import * as THREE from "three";
import type { RenderTierProfile } from "./studioStageRuntime";

export const INTEGRATED_GPU_PATTERN =
  /intel|uhd|iris|radeon\s+graphics|radeon\(tm\)\s+vega|vega\s+\d|mali|adreno|powervr/i;

export function isIntegratedGpuRenderer(rendererString: string): boolean {
  return INTEGRATED_GPU_PATTERN.test(rendererString || "");
}

/**
 * Enables lazy dynamic postprocessing bloom strictly on discrete high-end GPUs.
 * Bypassed cleanly on SwiftShader / software WebGL and integrated GPUs so zero
 * postprocessing bytes are fetched or executed on constrained hardware.
 */
export function shouldEnableLazyBloom(profile: RenderTierProfile): boolean {
  if (profile.tier !== "high-gpu") return false;
  if (!profile.enableBloom) return false;
  if (isIntegratedGpuRenderer(profile.rendererString)) return false;
  return true;
}

export interface LazyBloomPipeline {
  readonly render: () => void;
  readonly setSize: (width: number, height: number, dpr: number) => void;
  readonly dispose: () => void;
}

export interface LazyBloomOptions {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  readonly tierProfile: RenderTierProfile;
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly strength?: number;
  readonly radius?: number;
  readonly threshold?: number;
}

export async function loadLazyDiscreteBloom(
  options: LazyBloomOptions,
): Promise<LazyBloomPipeline | null> {
  if (!shouldEnableLazyBloom(options.tierProfile)) {
    return null;
  }

  try {
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] =
      await Promise.all([
        import("three/examples/jsm/postprocessing/EffectComposer.js"),
        import("three/examples/jsm/postprocessing/RenderPass.js"),
        import("three/examples/jsm/postprocessing/UnrealBloomPass.js"),
        import("three/examples/jsm/postprocessing/OutputPass.js"),
      ]);

    const composer = new EffectComposer(options.renderer);
    composer.setPixelRatio(options.dpr);
    composer.setSize(options.width, options.height);

    const renderPass = new RenderPass(options.scene, options.camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(options.width, options.height),
      options.strength ?? 0.22,
      options.radius ?? 0.35,
      options.threshold ?? 0.92,
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    let disposed = false;
    return {
      render: () => {
        if (!disposed) {
          composer.render();
        }
      },
      setSize: (w: number, h: number, dpr: number) => {
        if (disposed) return;
        composer.setPixelRatio(dpr);
        composer.setSize(w, h);
        bloomPass.resolution.set(w, h);
      },
      dispose: () => {
        if (disposed) return;
        disposed = true;
        bloomPass.dispose();
        outputPass.dispose();
        composer.dispose();
      },
    };
  } catch {
    return null;
  }
}
