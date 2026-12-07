import * as THREE from "three";

const INTEGRATED_OR_SOFTWARE_GPU_RE =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast|intel|uhd|iris|radeon(?:\(tm\))?\s+(?:graphics|vega)|vega\s+\d|mali|adreno|powervr|^unknown$/i;

export interface DiscretePostBloomHandle {
  render(): void;
  setSize(width: number, height: number, dpr: number): void;
  dispose(): void;
}

/**
 * Strictly bypasses heavy post-processing bloom on SwiftShader and integrated GPUs.
 * Only discrete hardware GPUs on "high-gpu" tier may lazily load three-postprocessing.
 */
export function shouldEnableDiscretePostBloom(
  tier: "high-gpu" | "balanced-swiftshader",
  rendererString: string,
): boolean {
  if (tier !== "high-gpu") return false;
  if (!rendererString || INTEGRATED_OR_SOFTWARE_GPU_RE.test(rendererString)) {
    return false;
  }
  return true;
}

/**
 * Lazy dynamic import of Three.js EffectComposer + UnrealBloomPass + OutputPass.
 * Never statically imported, never preloaded at T=0, and never fetched on SwiftShader/iGPU.
 */
export async function loadDiscretePostBloom(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  dpr: number,
): Promise<DiscretePostBloomHandle> {
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] =
    await Promise.all([
      import("three/examples/jsm/postprocessing/EffectComposer.js"),
      import("three/examples/jsm/postprocessing/RenderPass.js"),
      import("three/examples/jsm/postprocessing/UnrealBloomPass.js"),
      import("three/examples/jsm/postprocessing/OutputPass.js"),
    ]);

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(dpr, 1.5));
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
    0.22,
    0.34,
    0.92,
  );
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  let disposed = false;

  return {
    render(): void {
      if (disposed) return;
      composer.render();
    },
    setSize(nextW: number, nextH: number, nextDpr: number): void {
      if (disposed) return;
      composer.setPixelRatio(Math.min(nextDpr, 1.5));
      composer.setSize(Math.max(1, nextW), Math.max(1, nextH));
      bloomPass.resolution.set(Math.max(1, nextW), Math.max(1, nextH));
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      bloomPass.dispose();
      outputPass.dispose();
      composer.dispose();
    },
  };
}
