import * as THREE from 'three';

export interface StudioPmremRig {
  readonly texture: THREE.Texture;
  applyToScene(scene: THREE.Scene, intensity?: number): void;
  dispose(): void;
}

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
  sigma = 0.025,
  lowCostTier = false,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose(): void }> = [];

  const domeGeo = new THREE.SphereGeometry(48, lowCostTier ? 12 : 28, lowCostTier ? 8 : 18);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenithHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uGround: { value: new THREE.Color(groundHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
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
  for (const item of disposables) {
    item.dispose();
  }
  return target;
}

/**
 * Cadarache ITER Bioshield Hall ObsidianLabPMREM IBL:
 * Overhead cleanroom linear LED bays + Cherenkov-violet rim + warm tungsten-copper bounce
 * so brushed Nb3Sn copper-titanium coils and titanium cryostat surfaces carry studio speculars.
 * Dirty-checked applyToScene() guarantees scene.environment is never needlessly reassigned.
 */
export class ObsidianLabPMREM implements StudioPmremRig {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly defaultIntensity: number;
  private isDisposed = false;

  public constructor(renderer: THREE.WebGLRenderer, lowCostTier = false) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.target = buildPmremFromStudioScene(
      pmrem,
      '#110c21',
      '#1f1734',
      '#0b0814',
      [
        // Overhead Cadarache Tokamak Pit linear luminaire strips
        { position: [-8, 22, 2], lookAt: [-8, 0, 2], size: [3.6, 26], colorHex: '#e6e8ff', intensity: 4.9 },
        { position: [8, 22, -2], lookAt: [8, 0, -2], size: [3.6, 26], colorHex: '#d5f2ff', intensity: 4.5 },
        // Overhead circular ring bounce for crisp copper D-coil top bevels
        { position: [0, 20, 10], lookAt: [0, 0, 0], size: [18, 4.2], colorHex: '#f5dcff', intensity: 3.2 },
        // Cherenkov-violet control-gallery architectural rim
        { position: [-20, 8, -12], lookAt: [0, 1, 0], size: [18, 5.5], colorHex: '#9d6bff', intensity: 3.1 },
        // Tungsten-orange warm kicker for metallic depth contrast
        { position: [20, 6, 12], lookAt: [0, 1, 0], size: [16, 4.8], colorHex: '#ff9c4a', intensity: 2.7 },
        // Cool cryo-cyan floor specular accent
        { position: [0, -14, 12], lookAt: [0, 0, 0], size: [22, 10], colorHex: '#2498b8', intensity: 1.15 },
      ],
      lowCostTier ? 0.032 : 0.022,
      lowCostTier,
    );
    pmrem.dispose();
    this.defaultIntensity = 1.08;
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
