import * as THREE from "three";

export type DarkroomLightingMode = "d65-mastering" | "tungsten-print";

interface EnvPanelSpec {
  readonly position: readonly [number, number, number];
  readonly lookAt: readonly [number, number, number];
  readonly size: readonly [number, number];
  readonly colorHex: string;
  readonly intensity: number;
}

function bakeStudioPmrem(
  pmrem: THREE.PMREMGenerator,
  zenithHex: string,
  horizonHex: string,
  groundHex: string,
  panels: readonly EnvPanelSpec[],
  sigma = 0.025,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose(): void }> = [];

  const domeGeo = new THREE.SphereGeometry(42, 24, 16);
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
 * Dual-Preset Hollywood DI Darkroom PMREM IBL Controller:
 * - d65-mastering: Calibrated SMPTE RP-166 Neutral-18%-Grey D65 6500K + subtle amber console key
 * - tungsten-print: Warm Kodak 3200K print-room tungsten bias + charcoal velvet acoustic bay
 *
 * Pre-bakes BOTH cubemaps once on init; switching mode is 0ms and dirty-checked (Rule 10).
 */
export class DarkroomDiPMREM {
  private readonly targets: Record<DarkroomLightingMode, THREE.WebGLRenderTarget>;
  private activeMode: DarkroomLightingMode | null = null;
  private isDisposed = false;

  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    this.targets = {
      "d65-mastering": bakeStudioPmrem(
        pmrem,
        "#0c0d10",
        "#181a1f",
        "#0a0a0c",
        [
          // Calibrated overhead D65 6500K linear soffit strip
          { position: [-6, 18, 2], lookAt: [-2, 0, 0], size: [3.2, 22], colorHex: "#e8f2ff", intensity: 4.4 },
          { position: [6, 18, 2], lookAt: [2, 0, 0], size: [3.0, 22], colorHex: "#dcecff", intensity: 3.8 },
          // Subtle Kodak amber desk rim kicker
          { position: [16, 6, 11], lookAt: [0, 1, 0], size: [11, 3.6], colorHex: "#f5a536", intensity: 2.3 },
          // Cool neutral optical cyan accent opposite
          { position: [-18, 7, -10], lookAt: [0, 1, 0], size: [14, 3.6], colorHex: "#55c2e6", intensity: 2.0 },
        ],
        0.022,
      ),
      "tungsten-print": bakeStudioPmrem(
        pmrem,
        "#120d0a",
        "#221811",
        "#0c0907",
        [
          // Warm 3200K Kodak tungsten overhead diffuser bays
          { position: [-5, 18, 2], lookAt: [-2, 0, 0], size: [4.0, 22], colorHex: "#ffd196", intensity: 4.5 },
          { position: [6, 18, 2], lookAt: [2, 0, 0], size: [3.6, 20], colorHex: "#ffb969", intensity: 3.6 },
          // Deep print-film amber wall wash
          { position: [17, 6, 10], lookAt: [0, 1, 0], size: [14, 4.2], colorHex: "#ff9e3d", intensity: 2.8 },
          // Controlled neutral-slate counter fill so blacks stay deep
          { position: [-18, 8, -10], lookAt: [0, 1, 0], size: [12, 4.0], colorHex: "#7b8ba6", intensity: 1.5 },
        ],
        0.026,
      ),
    };

    pmrem.dispose();
  }

  public applyToScene(
    scene: THREE.Scene,
    mode: DarkroomLightingMode,
    keyLight?: THREE.DirectionalLight,
    hemiLight?: THREE.HemisphereLight,
    renderer?: THREE.WebGLRenderer,
  ): void {
    if (this.isDisposed) return;
    // Rule 10: dirty-check scene.environment so materials never re-bind needlessly
    if (this.activeMode !== mode) {
      scene.environment = this.targets[mode].texture;
      this.activeMode = mode;
    }

    if (mode === "d65-mastering") {
      scene.environmentIntensity = 0.98;
      if (keyLight) {
        keyLight.color.set("#edf4ff");
        keyLight.intensity = 2.35;
        keyLight.position.set(5.5, 9.2, 6.4);
      }
      if (hemiLight) {
        hemiLight.color.set("#b6c6dc");
        hemiLight.groundColor.set("#1a191b");
        hemiLight.intensity = 0.72;
      }
      if (renderer) {
        renderer.toneMappingExposure = 1.06;
      }
    } else {
      scene.environmentIntensity = 1.06;
      if (keyLight) {
        keyLight.color.set("#ffd199");
        keyLight.intensity = 2.55;
        keyLight.position.set(-4.8, 8.8, 6.2);
      }
      if (hemiLight) {
        hemiLight.color.set("#f2c89b");
        hemiLight.groundColor.set("#1c1410");
        hemiLight.intensity = 0.78;
      }
      if (renderer) {
        renderer.toneMappingExposure = 1.1;
      }
    }
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.targets["d65-mastering"].dispose();
    this.targets["tungsten-print"].dispose();
  }
}
