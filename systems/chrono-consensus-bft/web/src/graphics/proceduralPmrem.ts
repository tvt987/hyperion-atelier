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
  sigma = 0.024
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
      uGround: { value: new THREE.Color(groundHex) }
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
    `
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
      toneMapped: false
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

export class ObsidianLabPMREM extends SinglePresetPMREM {
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = buildPmremFromStudioScene(
      pmrem,
      '#090e22',
      '#161e38',
      '#070a15',
      [
        { position: [-7, 22, 2], lookAt: [-4, 0, 0], size: [3.6, 26], colorHex: '#d8e8ff', intensity: 4.8 },
        { position: [7, 22, 2], lookAt: [4, 0, 0], size: [3.6, 26], colorHex: '#ffe6bd', intensity: 4.4 },
        { position: [-20, 8, -10], lookAt: [0, 2, 0], size: [18, 5.2], colorHex: '#5c8dff', intensity: 3.1 },
        { position: [20, 7, 10], lookAt: [0, 2, 0], size: [16, 4.8], colorHex: '#f5b855', intensity: 3.2 },
        { position: [0, 12, 22], lookAt: [0, 2, 0], size: [14, 4.0], colorHex: '#8fa9e8', intensity: 2.0 }
      ],
      0.02
    );
    pmrem.dispose();
    super(target, 1.05);
  }
}

export class ClinicalDaylightPMREM extends SinglePresetPMREM {
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = buildPmremFromStudioScene(
      pmrem,
      '#c8d8ec',
      '#edf2f8',
      '#bcb7ae',
      [
        { position: [0, 24, 0], lookAt: [0, 0, 0], size: [28, 28], colorHex: '#ffffff', intensity: 3.1 },
        { position: [22, 13, 8], lookAt: [0, 2, 0], size: [18, 10], colorHex: '#fff5e4', intensity: 2.7 },
        { position: [-22, 11, -8], lookAt: [0, 2, 0], size: [16, 10], colorHex: '#cde2fb', intensity: 1.9 }
      ],
      0.036
    );
    pmrem.dispose();
    super(target, 0.96);
  }
}

export class MidnightAuditPMREM extends SinglePresetPMREM {
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = buildPmremFromStudioScene(
      pmrem,
      '#040814',
      '#0b1429',
      '#03050c',
      [
        { position: [0, 22, -4], lookAt: [0, 0, 0], size: [24, 4.2], colorHex: '#a5f3fc', intensity: 4.5 },
        { position: [18, 8, 12], lookAt: [0, 2, 0], size: [14, 4.5], colorHex: '#fbbf24', intensity: 3.6 },
        { position: [-18, 7, -12], lookAt: [0, 2, 0], size: [14, 4.5], colorHex: '#34d399', intensity: 2.9 }
      ],
      0.02
    );
    pmrem.dispose();
    super(target, 1.0);
  }
}
