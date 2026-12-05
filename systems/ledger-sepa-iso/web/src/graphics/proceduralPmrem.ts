import * as THREE from 'three';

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

  const domeGeo = new THREE.SphereGeometry(48, 28, 18);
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
          : mix(uHorizon * 0.78, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));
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
  for (const item of disposables) item.dispose();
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
    // Rule 10: dirty-check scene.environment so materials never rebind redundantly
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
 * Frankfurt ECB Daylight Sky-Alabaster, Brushed Euro-Silver & Royal-Cobalt gallery IBL.
 */
export class ClinicalDaylightPMREM extends SinglePresetPMREM {
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = buildPmremFromStudioScene(
      pmrem,
      '#bfd4ee',
      '#edf2f9',
      '#cfc8bc',
      [
        { position: [0, 25, 2], lookAt: [0, 0, 0], size: [30, 26], colorHex: '#ffffff', intensity: 3.1 },
        { position: [22, 14, 10], lookAt: [0, 2, -2], size: [18, 12], colorHex: '#fffcf5', intensity: 2.8 },
        { position: [-22, 11, -8], lookAt: [0, 2, -2], size: [18, 11], colorHex: '#cde2ff', intensity: 1.9 },
        { position: [0, 8, -24], lookAt: [0, 2, 0], size: [22, 9], colorHex: '#dceaff', intensity: 1.5 },
      ],
      0.036,
    );
    pmrem.dispose();
    super(target, 0.96);
  }
}

/**
 * Frankfurt Night Audit (21:00 Mainhatten Banking Twilight + Royal-Cobalt & Gold kickers).
 */
export class ObsidianLabPMREM extends SinglePresetPMREM {
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = buildPmremFromStudioScene(
      pmrem,
      '#060c1a',
      '#0f1d38',
      '#050811',
      [
        { position: [-8, 22, 0], lookAt: [-6, 0, 0], size: [4.0, 28], colorHex: '#cfe8ff', intensity: 4.4 },
        { position: [8, 22, 0], lookAt: [6, 0, 0], size: [4.0, 28], colorHex: '#9ecbff', intensity: 4.1 },
        { position: [-20, 7, -12], lookAt: [0, 2, -4], size: [18, 4.8], colorHex: '#3b82f6', intensity: 3.0 },
        { position: [20, 6, 10], lookAt: [0, 2, 0], size: [15, 4.2], colorHex: '#f59e0b', intensity: 2.3 },
      ],
      0.024,
    );
    pmrem.dispose();
    super(target, 0.98);
  }
}
