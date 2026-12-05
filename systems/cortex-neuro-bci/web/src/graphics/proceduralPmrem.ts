import * as THREE from 'three';

export type NeuroLightingMode = 'daylight' | 'darkfield';

interface EnvPanelSpec {
  readonly position: readonly [number, number, number];
  readonly lookAt: readonly [number, number, number];
  readonly size: readonly [number, number];
  readonly colorHex: string;
  readonly intensity: number;
}

function buildPmremFromStudioScene(
  pmrem: THREE.PMREMGenerator,
  zenithHex: string,
  horizonHex: string,
  groundHex: string,
  panels: readonly EnvPanelSpec[],
  sigma = 0.035,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose(): void }> = [];

  const domeGeo = new THREE.SphereGeometry(48, 32, 20);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenithHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uGround: { value: new THREE.Color(groundHex) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vWorldDir;
      void main() {
        float h = vWorldDir.y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(uHorizon * 0.72, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);
  disposables.push(domeGeo, domeMat);

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  disposables.push(planeGeo);

  for (const spec of panels) {
    const col = new THREE.Color(spec.colorHex).multiplyScalar(spec.intensity);
    const panelMat = new THREE.MeshBasicMaterial({
      color: col,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(planeGeo, panelMat);
    mesh.position.set(spec.position[0], spec.position[1], spec.position[2]);
    mesh.scale.set(spec.size[0], spec.size[1], 1);
    mesh.lookAt(spec.lookAt[0], spec.lookAt[1], spec.lookAt[2]);
    envScene.add(mesh);
    disposables.push(panelMat);
  }

  const target = pmrem.fromScene(envScene, sigma);
  for (const item of disposables) {
    item.dispose();
  }
  return target;
}

export interface StudioPmremRig {
  readonly texture: THREE.Texture;
  applyToScene(scene: THREE.Scene, intensity?: number): void;
  dispose(): void;
}

class SinglePresetPMREM implements StudioPmremRig {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly defaultIntensity: number;
  private isDisposed = false;

  public constructor(target: THREE.WebGLRenderTarget, defaultIntensity: number) {
    this.target = target;
    this.defaultIntensity = defaultIntensity;
  }

  public get texture(): THREE.Texture {
    return this.target.texture;
  }

  public applyToScene(scene: THREE.Scene, intensity = this.defaultIntensity): void {
    if (this.isDisposed) return;
    // Rule 10: dirty-check scene.environment to avoid unnecessary material invalidations
    if (scene.environment !== this.target.texture) {
      scene.environment = this.target.texture;
    }
    scene.environmentIntensity = intensity;
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.target.dispose();
  }
}

/**
 * Zurich Clinical Daylight IBL (D65 skylight coffer + soft porcelain bounce + cobalt rim).
 */
export class ClinicalDaylightPMREM extends SinglePresetPMREM {
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = buildPmremFromStudioScene(
      pmrem,
      '#cfdbe9',
      '#eef3f9',
      '#c5c9d4',
      [
        { position: [0, 24, 0], lookAt: [0, 0, 0], size: [28, 28], colorHex: '#ffffff', intensity: 3.1 },
        { position: [22, 13, 10], lookAt: [0, 2, 0], size: [16, 12], colorHex: '#f8fbff', intensity: 2.7 },
        { position: [-22, 10, -8], lookAt: [0, 2, 0], size: [16, 10], colorHex: '#d8d4f8', intensity: 1.9 },
        { position: [0, -14, 0], lookAt: [0, 0, 0], size: [24, 24], colorHex: '#d7dbe6', intensity: 0.9 },
      ],
      0.036,
    );
    pmrem.dispose();
    super(target, 0.96);
  }
}

/**
 * Surgical Dark-Field Neuro-Telemetry IBL (controlled linear overhead lightbars + royal-violet & teal rim).
 */
export class ObsidianLabPMREM extends SinglePresetPMREM {
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = buildPmremFromStudioScene(
      pmrem,
      '#091022',
      '#131d36',
      '#060a16',
      [
        { position: [-7, 22, 2], lookAt: [-7, 0, 0], size: [3.4, 26], colorHex: '#e2f4ff', intensity: 4.5 },
        { position: [7, 22, -2], lookAt: [7, 0, 0], size: [3.4, 26], colorHex: '#c9e6ff', intensity: 4.1 },
        { position: [-20, 8, -12], lookAt: [0, 2, 0], size: [18, 5.0], colorHex: '#8b5cf6', intensity: 2.8 },
        { position: [20, 6, 12], lookAt: [0, 2, 0], size: [14, 4.5], colorHex: '#2dd4bf', intensity: 2.4 },
      ],
      0.024,
    );
    pmrem.dispose();
    super(target, 1.05);
  }
}
