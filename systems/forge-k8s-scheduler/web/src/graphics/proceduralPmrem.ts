import * as THREE from "three";

export type StudioLightingPreset = "daylight" | "inspection" | "twilight";

export interface StudioLightingConfig {
  readonly id: StudioLightingPreset;
  readonly zenithHex: string;
  readonly horizonHex: string;
  readonly groundHex: string;
  readonly clearHex: string;
  readonly fogHex: string;
  readonly fogDensity: number;
  readonly keyColorHex: string;
  readonly keyIntensity: number;
  readonly keyPosition: readonly [number, number, number];
  readonly rimColorHex: string;
  readonly rimIntensity: number;
  readonly hemiSkyHex: string;
  readonly hemiGroundHex: string;
  readonly hemiIntensity: number;
  readonly envIntensity: number;
  readonly exposure: number;
  readonly domeLightMix: number;
}

export const STUDIO_LIGHTING_CONFIGS: Readonly<
  Record<StudioLightingPreset, StudioLightingConfig>
> = {
  daylight: {
    id: "daylight",
    zenithHex: "#dce6f2",
    horizonHex: "#f3f6fa",
    groundHex: "#cfd6df",
    clearHex: "#edf2f7",
    fogHex: "#eef3f8",
    fogDensity: 0.014,
    keyColorHex: "#fffdf8",
    keyIntensity: 2.35,
    keyPosition: [11, 18, 12],
    rimColorHex: "#b8d4fa",
    rimIntensity: 1.05,
    hemiSkyHex: "#f0f6ff",
    hemiGroundHex: "#c9d2de",
    hemiIntensity: 1.15,
    envIntensity: 0.96,
    exposure: 1.04,
    domeLightMix: 1.0,
  },
  inspection: {
    id: "inspection",
    zenithHex: "#c8d5e5",
    horizonHex: "#e6ecf3",
    groundHex: "#b6c0cc",
    clearHex: "#dde5ef",
    fogHex: "#dfe7f0",
    fogDensity: 0.016,
    keyColorHex: "#fff2dc",
    keyIntensity: 2.55,
    keyPosition: [-12, 16, 10],
    rimColorHex: "#7db6ff",
    rimIntensity: 1.25,
    hemiSkyHex: "#e2edf9",
    hemiGroundHex: "#aeb8c5",
    hemiIntensity: 0.95,
    envIntensity: 0.92,
    exposure: 1.02,
    domeLightMix: 0.72,
  },
  twilight: {
    id: "twilight",
    zenithHex: "#0b1528",
    horizonHex: "#182844",
    groundHex: "#0a1120",
    clearHex: "#101b30",
    fogHex: "#132038",
    fogDensity: 0.018,
    keyColorHex: "#9fc5ff",
    keyIntensity: 1.45,
    keyPosition: [10, 15, 10],
    rimColorHex: "#34d399",
    rimIntensity: 1.35,
    hemiSkyHex: "#3b598a",
    hemiGroundHex: "#111a2c",
    hemiIntensity: 0.58,
    envIntensity: 0.78,
    exposure: 1.08,
    domeLightMix: 0.08,
  },
};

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
  sigma = 0.038
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose(): void }> = [];

  const domeGeo = new THREE.SphereGeometry(46, 28, 18);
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
  for (const item of disposables) {
    item.dispose();
  }
  return target;
}

/**
 * Multi-preset PMREM IBL controller centered on ClinicalDaylightPMREM (Swiss
 * White-Aluminum Daylight D65) with zero-rebuild preset switching & strict
 * scene.environment dirty checking (Rule 10).
 */
export class ClinicalDaylightPMREM {
  private readonly targets: Record<StudioLightingPreset, THREE.WebGLRenderTarget>;
  private activePreset: StudioLightingPreset | null = null;
  private isDisposed = false;

  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    this.targets = {
      daylight: buildPmremFromStudioScene(
        pmrem,
        "#cfdce9",
        "#edf2f7",
        "#bfc5cd",
        [
          { position: [0, 24, 0], lookAt: [0, 0, 0], size: [30, 26], colorHex: "#ffffff", intensity: 2.85 },
          { position: [20, 12, 10], lookAt: [0, 2, 0], size: [18, 10], colorHex: "#f4f9ff", intensity: 2.55 },
          { position: [-20, 10, -8], lookAt: [0, 2, 0], size: [16, 10], colorHex: "#d3e4f9", intensity: 1.85 },
          { position: [0, 6, 22], lookAt: [0, 2, 0], size: [22, 8], colorHex: "#eef4fb", intensity: 1.45 },
        ],
        0.04
      ),
      inspection: buildPmremFromStudioScene(
        pmrem,
        "#b7c8dd",
        "#dfe7f1",
        "#a8b2bf",
        [
          { position: [-14, 20, 12], lookAt: [0, 2, 0], size: [20, 12], colorHex: "#fff3df", intensity: 3.1 },
          { position: [18, 12, -10], lookAt: [0, 2, 0], size: [18, 10], colorHex: "#9fc6fa", intensity: 2.3 },
          { position: [0, 24, 0], lookAt: [0, 0, 0], size: [24, 20], colorHex: "#f2f6fb", intensity: 2.0 },
        ],
        0.036
      ),
      twilight: buildPmremFromStudioScene(
        pmrem,
        "#081122",
        "#15243e",
        "#060c18",
        [
          { position: [-8, 22, 0], lookAt: [-8, 0, 0], size: [4.2, 26], colorHex: "#9bd2ff", intensity: 4.2 },
          { position: [8, 22, 0], lookAt: [8, 0, 0], size: [4.2, 26], colorHex: "#6ee7b7", intensity: 3.6 },
          { position: [-20, 8, 12], lookAt: [0, 2, 0], size: [16, 6], colorHex: "#3b82f6", intensity: 2.4 },
          { position: [20, 7, -10], lookAt: [0, 2, 0], size: [14, 5], colorHex: "#f59e0b", intensity: 1.9 },
        ],
        0.025
      ),
    };

    pmrem.dispose();
  }

  public applyToScene(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    preset: StudioLightingPreset,
    rig?: {
      keyLight?: THREE.DirectionalLight;
      rimLight?: THREE.DirectionalLight;
      hemiLight?: THREE.HemisphereLight;
    }
  ): StudioLightingConfig {
    const cfg = STUDIO_LIGHTING_CONFIGS[preset];

    // Strict dirty-check on scene.environment (Rule 10)
    if (!this.isDisposed && this.activePreset !== preset) {
      scene.environment = this.targets[preset].texture;
      this.activePreset = preset;
      if (!renderer.shadowMap.autoUpdate) {
        renderer.shadowMap.needsUpdate = true;
      }
    }

    scene.environmentIntensity = cfg.envIntensity;
    renderer.toneMappingExposure = cfg.exposure;
    renderer.setClearColor(new THREE.Color(cfg.clearHex), 1);

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.set(cfg.fogHex);
      scene.fog.density = cfg.fogDensity;
    }

    if (rig?.keyLight) {
      rig.keyLight.color.set(cfg.keyColorHex);
      rig.keyLight.intensity = cfg.keyIntensity;
      rig.keyLight.position.set(cfg.keyPosition[0], cfg.keyPosition[1], cfg.keyPosition[2]);
    }
    if (rig?.rimLight) {
      rig.rimLight.color.set(cfg.rimColorHex);
      rig.rimLight.intensity = cfg.rimIntensity;
    }
    if (rig?.hemiLight) {
      rig.hemiLight.color.set(cfg.hemiSkyHex);
      rig.hemiLight.groundColor.set(cfg.hemiGroundHex);
      rig.hemiLight.intensity = cfg.hemiIntensity;
    }

    return cfg;
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.targets.daylight.dispose();
    this.targets.inspection.dispose();
    this.targets.twilight.dispose();
  }
}
