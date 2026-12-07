import * as THREE from 'three';

export interface LazyPostProcessorHandle {
  readonly isActive: boolean;
  render(): void;
  setSize(width: number, height: number, pixelRatio: number): void;
  setBloomStrength(strength: number): void;
  dispose(): void;
}

export interface LazyBloomOptions {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.Camera;
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  readonly strength?: number;
  readonly radius?: number;
  readonly threshold?: number;
}

/**
 * Wave 19E Lazy Discrete-GPU Post-Processing Loader.
 * Uses dynamic import() exclusively so EffectComposer / UnrealBloomPass / OutputPass
 * NEVER enter the T=0 eager bundle and are 100% bypassed on SwiftShader & integrated GPUs.
 */
export async function createLazyDiscretePostProcessor(
  options: LazyBloomOptions,
): Promise<LazyPostProcessorHandle> {
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] =
    await Promise.all([
      import('three/examples/jsm/postprocessing/EffectComposer.js'),
      import('three/examples/jsm/postprocessing/RenderPass.js'),
      import('three/examples/jsm/postprocessing/UnrealBloomPass.js'),
      import('three/examples/jsm/postprocessing/OutputPass.js'),
    ]);

  const width = Math.max(1, Math.floor(options.width));
  const height = Math.max(1, Math.floor(options.height));

  const composer = new EffectComposer(options.renderer);
  composer.setPixelRatio(Math.min(1.5, Math.max(1, options.pixelRatio)));
  composer.setSize(width, height);

  const renderPass = new RenderPass(options.scene, options.camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    options.strength ?? 0.16,
    options.radius ?? 0.32,
    options.threshold ?? 0.92,
  );
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  let disposed = false;

  return {
    get isActive(): boolean {
      return !disposed;
    },
    render(): void {
      if (disposed) return;
      composer.render();
    },
    setSize(nextW: number, nextH: number, nextDpr: number): void {
      if (disposed) return;
      const w = Math.max(1, Math.floor(nextW));
      const h = Math.max(1, Math.floor(nextH));
      composer.setPixelRatio(Math.min(1.5, Math.max(1, nextDpr)));
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
    },
    setBloomStrength(strength: number): void {
      if (disposed) return;
      bloomPass.strength = Math.max(0, Math.min(0.6, strength));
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
