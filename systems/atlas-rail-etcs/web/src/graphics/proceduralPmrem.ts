import * as THREE from 'three';

export type DiurnalSeason = 'vernal' | 'summer' | 'autumnal' | 'winter';
export type DiurnalKeyframe = 'dawn' | 'noon' | 'golden' | 'night';

export interface DiurnalAtmosphereState {
  readonly hours: number;
  readonly season: DiurnalSeason;
  readonly activeKeyframe: DiurnalKeyframe;
  readonly sunElevationDeg: number;
  readonly sunAzimuthDeg: number;
  readonly sunDirection: readonly [number, number, number];
  readonly moonDirection: readonly [number, number, number];
  readonly sunAltitudeFactor: number;
  readonly goldenFactor: number;
  readonly blueHourFactor: number;
  readonly nightFactor: number;
  readonly interiorWarmthFactor: number;
  readonly starVisibility: number;
  readonly cityGlowIntensity: number;
  readonly sunIntensity: number;
  readonly moonIntensity: number;
  readonly hemiIntensity: number;
  readonly envIntensity: number;
  readonly exposure: number;
  readonly fogDensity: number;
  readonly specularGlitterStrength: number;
  readonly zenithColorHex: string;
  readonly midSkyColorHex: string;
  readonly horizonColorHex: string;
  readonly fogColorHex: string;
  readonly sunColorHex: string;
  readonly moonColorHex: string;
  readonly ambientSkyHex: string;
  readonly ambientGroundHex: string;
  readonly cloudTintHex: string;
  readonly cityGlowColorHex: string;
  readonly waterDeepHex: string;
  readonly waterShallowHex: string;
}

export interface DiurnalLightRig {
  sunLight?: THREE.DirectionalLight;
  moonLight?: THREE.DirectionalLight;
  hemiLight?: THREE.HemisphereLight;
  fog?: THREE.FogExp2 | THREE.Fog;
  sunDistance?: number;
}

interface RgbTuple {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

interface KeyframePalette {
  readonly hour: number;
  readonly zenith: RgbTuple;
  readonly midSky: RgbTuple;
  readonly horizon: RgbTuple;
  readonly sun: RgbTuple;
  readonly ambientSky: RgbTuple;
  readonly ambientGround: RgbTuple;
  readonly cloudTint: RgbTuple;
  readonly waterDeep: RgbTuple;
  readonly waterShallow: RgbTuple;
  readonly sunIntensity: number;
  readonly hemiIntensity: number;
  readonly envIntensity: number;
  readonly exposure: number;
  readonly fogDensity: number;
}

export const DIURNAL_CROSSOVER_HOURS = {
  dawnToNoon: 8.5,
  noonToGolden: 15.25,
  goldenToNight: 18.75,
} as const;

export const DIURNAL_KEYFRAME_HOURS: Readonly<Record<DiurnalKeyframe, number>> = {
  dawn: 6.25,
  noon: 12.5,
  golden: 17.25,
  night: 20.75,
};

const SEASON_DECLINATION_DEG: Readonly<Record<DiurnalSeason, number>> = {
  vernal: 2.0,
  summer: 22.0,
  autumnal: -2.0,
  winter: -20.0,
};

function hexToRgb(hex: string): RgbTuple {
  const clean = hex.replace('#', '');
  const value = parseInt(clean, 16);
  return {
    r: ((value >> 16) & 255) / 255,
    g: ((value >> 8) & 255) / 255,
    b: (value & 255) / 255,
  };
}

function rgbToHex(c: RgbTuple): string {
  const r = Math.round(clamp01(c.r) * 255);
  const g = Math.round(clamp01(c.g) * 255);
  const b = Math.round(clamp01(c.b) * 255);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hermite(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(a: RgbTuple, b: RgbTuple, t: number): RgbTuple {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  };
}

function smoothstepRange(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) {
    return x < edge0 ? 0 : 1;
  }
  return hermite((x - edge0) / (edge1 - edge0));
}

// Calibrated for Swiss Gotthard-Alpine daylight clarity, alpenglow dusk & crisp glacial river palettes
const PALETTE_STOPS: readonly KeyframePalette[] = [
  {
    hour: 4.5,
    zenith: hexToRgb('#071022'),
    midSky: hexToRgb('#101e3b'),
    horizon: hexToRgb('#223456'),
    sun: hexToRgb('#7894c8'),
    ambientSky: hexToRgb('#1d3054'),
    ambientGround: hexToRgb('#131924'),
    cloudTint: hexToRgb('#283b5c'),
    waterDeep: hexToRgb('#071724'),
    waterShallow: hexToRgb('#133346'),
    sunIntensity: 0.14,
    hemiIntensity: 0.42,
    envIntensity: 0.72,
    exposure: 0.96,
    fogDensity: 0.0022,
  },
  {
    hour: 6.25, // Alpine Dawn / Alpenglow
    zenith: hexToRgb('#1e3a72'),
    midSky: hexToRgb('#6c74a4'),
    horizon: hexToRgb('#f0ad82'),
    sun: hexToRgb('#ffc694'),
    ambientSky: hexToRgb('#9eb1d8'),
    ambientGround: hexToRgb('#46423d'),
    cloudTint: hexToRgb('#f8ccb2'),
    waterDeep: hexToRgb('#0d3145'),
    waterShallow: hexToRgb('#27677a'),
    sunIntensity: 2.35,
    hemiIntensity: 0.84,
    envIntensity: 0.94,
    exposure: 1.05,
    fogDensity: 0.0018,
  },
  {
    hour: 8.5,
    zenith: hexToRgb('#1b58aa'),
    midSky: hexToRgb('#5998db'),
    horizon: hexToRgb('#cce4f6'),
    sun: hexToRgb('#fff4df'),
    ambientSky: hexToRgb('#b2d3f4'),
    ambientGround: hexToRgb('#5b5e58'),
    cloudTint: hexToRgb('#f8fbff'),
    waterDeep: hexToRgb('#0b425c'),
    waterShallow: hexToRgb('#22849b'),
    sunIntensity: 3.15,
    hemiIntensity: 1.02,
    envIntensity: 1.04,
    exposure: 1.05,
    fogDensity: 0.0014,
  },
  {
    hour: 12.5, // Hero Default: Crisp Noon Swiss Gotthard-Alpine Daylight
    zenith: hexToRgb('#1552aa'),
    midSky: hexToRgb('#4c94de'),
    horizon: hexToRgb('#d2e9fa'),
    sun: hexToRgb('#fffaf0'),
    ambientSky: hexToRgb('#c2dff9'),
    ambientGround: hexToRgb('#676d66'),
    cloudTint: hexToRgb('#ffffff'),
    waterDeep: hexToRgb('#0a4661'),
    waterShallow: hexToRgb('#2494ac'),
    sunIntensity: 3.65,
    hemiIntensity: 1.12,
    envIntensity: 1.12,
    exposure: 1.04,
    fogDensity: 0.00125,
  },
  {
    hour: 15.25,
    zenith: hexToRgb('#1e529d'),
    midSky: hexToRgb('#6190c7'),
    horizon: hexToRgb('#ead5bc'),
    sun: hexToRgb('#ffe5bc'),
    ambientSky: hexToRgb('#bcd0e6'),
    ambientGround: hexToRgb('#625b50'),
    cloudTint: hexToRgb('#fff2e0'),
    waterDeep: hexToRgb('#0c3e58'),
    waterShallow: hexToRgb('#267a90'),
    sunIntensity: 3.2,
    hemiIntensity: 0.98,
    envIntensity: 1.04,
    exposure: 1.07,
    fogDensity: 0.0015,
  },
  {
    hour: 17.25, // Alpine Golden Alpenglow Dusk
    zenith: hexToRgb('#1f3362'),
    midSky: hexToRgb('#7d5a73'),
    horizon: hexToRgb('#f3a261'),
    sun: hexToRgb('#ffba6e'),
    ambientSky: hexToRgb('#c89d90'),
    ambientGround: hexToRgb('#4f3f36'),
    cloudTint: hexToRgb('#ffc890'),
    waterDeep: hexToRgb('#0e2d44'),
    waterShallow: hexToRgb('#2e6274'),
    sunIntensity: 3.05,
    hemiIntensity: 0.88,
    envIntensity: 0.98,
    exposure: 1.1,
    fogDensity: 0.00175,
  },
  {
    hour: 18.75,
    zenith: hexToRgb('#0d1b3b'),
    midSky: hexToRgb('#233563'),
    horizon: hexToRgb('#755362'),
    sun: hexToRgb('#dc825d'),
    ambientSky: hexToRgb('#4b6294'),
    ambientGround: hexToRgb('#22242d'),
    cloudTint: hexToRgb('#84667b'),
    waterDeep: hexToRgb('#081a2c'),
    waterShallow: hexToRgb('#183c52'),
    sunIntensity: 0.72,
    hemiIntensity: 0.6,
    envIntensity: 0.84,
    exposure: 1.04,
    fogDensity: 0.0021,
  },
  {
    hour: 20.75, // Starlit Alpine Night
    zenith: hexToRgb('#050c1d'),
    midSky: hexToRgb('#0d1b38'),
    horizon: hexToRgb('#1f3254'),
    sun: hexToRgb('#86a4db'),
    ambientSky: hexToRgb('#2a4270'),
    ambientGround: hexToRgb('#141a24'),
    cloudTint: hexToRgb('#24385c'),
    waterDeep: hexToRgb('#051220'),
    waterShallow: hexToRgb('#102e42'),
    sunIntensity: 0.28,
    hemiIntensity: 0.5,
    envIntensity: 0.74,
    exposure: 1.0,
    fogDensity: 0.00235,
  },
  {
    hour: 24.0,
    zenith: hexToRgb('#050a18'),
    midSky: hexToRgb('#0b1630'),
    horizon: hexToRgb('#1b2c4a'),
    sun: hexToRgb('#7894cc'),
    ambientSky: hexToRgb('#22365e'),
    ambientGround: hexToRgb('#11161f'),
    cloudTint: hexToRgb('#1f3152'),
    waterDeep: hexToRgb('#040f1b'),
    waterShallow: hexToRgb('#0d2638'),
    sunIntensity: 0.22,
    hemiIntensity: 0.44,
    envIntensity: 0.7,
    exposure: 0.96,
    fogDensity: 0.0024,
  },
];

function selectActiveKeyframe(hours: number): DiurnalKeyframe {
  if (hours < DIURNAL_CROSSOVER_HOURS.dawnToNoon) {
    return hours < 4.75 ? 'night' : 'dawn';
  }
  if (hours < DIURNAL_CROSSOVER_HOURS.noonToGolden) {
    return 'noon';
  }
  if (hours < DIURNAL_CROSSOVER_HOURS.goldenToNight) {
    return 'golden';
  }
  return 'night';
}

export function evaluateDiurnalAtmosphere(
  hoursInput: number,
  season: DiurnalSeason = 'summer',
  latitudeDeg = 46.6,
): DiurnalAtmosphereState {
  const hours = ((hoursInput % 24) + 24) % 24;

  let lo = PALETTE_STOPS[0];
  let hi = PALETTE_STOPS[PALETTE_STOPS.length - 1];
  for (let i = 0; i < PALETTE_STOPS.length - 1; i++) {
    const a = PALETTE_STOPS[i];
    const b = PALETTE_STOPS[i + 1];
    if (hours >= a.hour && hours <= b.hour) {
      lo = a;
      hi = b;
      break;
    }
  }
  const span = Math.max(hi.hour - lo.hour, 1e-4);
  const t = hours < PALETTE_STOPS[0].hour ? 0 : hermite((hours - lo.hour) / span);

  const declRad = (SEASON_DECLINATION_DEG[season] * Math.PI) / 180;
  const latRad = (latitudeDeg * Math.PI) / 180;
  const hourAngleRad = ((hours - 12.35) * 15 * Math.PI) / 180;

  const sinAlt =
    Math.sin(latRad) * Math.sin(declRad) +
    Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad);
  const clampedSinAlt = Math.max(-1, Math.min(1, sinAlt));
  const altRad = Math.asin(clampedSinAlt);
  const sunElevationDeg = (altRad * 180) / Math.PI;

  const cosAlt = Math.max(Math.cos(altRad), 1e-4);
  const cosAz = Math.max(
    -1,
    Math.min(
      1,
      (Math.sin(declRad) - Math.sin(latRad) * clampedSinAlt) / (Math.cos(latRad) * cosAlt),
    ),
  );
  let sunAzimuthDeg = (Math.acos(cosAz) * 180) / Math.PI;
  if (hourAngleRad > 0) {
    sunAzimuthDeg = 360 - sunAzimuthDeg;
  }

  // Orient sun azimuth slightly across the Alpine viaduct for crisp arch & mountain relief shadows
  const azRad = ((sunAzimuthDeg + 32) * Math.PI) / 180;
  const clampedDisplayAlt = Math.max(altRad, (-12 * Math.PI) / 180);
  const sx = Math.cos(clampedDisplayAlt) * Math.sin(azRad);
  const sy = Math.sin(clampedDisplayAlt);
  const sz = -Math.cos(clampedDisplayAlt) * Math.cos(azRad);
  const sLen = Math.hypot(sx, sy, sz) || 1;
  const sunDirection: readonly [number, number, number] = [sx / sLen, sy / sLen, sz / sLen];

  const moonAz = azRad + Math.PI * 0.72;
  const moonAlt = (36 * Math.PI) / 180;
  const mx = Math.cos(moonAlt) * Math.sin(moonAz);
  const my = Math.sin(moonAlt);
  const mz = -Math.cos(moonAlt) * Math.cos(moonAz);
  const mLen = Math.hypot(mx, my, mz) || 1;
  const moonDirection: readonly [number, number, number] = [mx / mLen, my / mLen, mz / mLen];

  const sunAltitudeFactor = clamp01((sunElevationDeg + 4) / 68);
  const dawnGolden =
    smoothstepRange(5.2, 6.2, hours) * (1 - smoothstepRange(7.0, 8.2, hours));
  const duskGolden =
    smoothstepRange(15.6, 17.2, hours) * (1 - smoothstepRange(17.8, 18.9, hours));
  const goldenFactor = clamp01(Math.max(dawnGolden, duskGolden));

  const dawnBlue =
    smoothstepRange(4.7, 5.4, hours) * (1 - smoothstepRange(5.8, 6.5, hours));
  const duskBlue =
    smoothstepRange(17.9, 18.7, hours) * (1 - smoothstepRange(19.2, 20.3, hours));
  const blueHourFactor = clamp01(Math.max(dawnBlue, duskBlue));

  const nightFactor = clamp01(
    Math.max(1 - smoothstepRange(5.1, 6.2, hours), smoothstepRange(18.0, 19.8, hours)),
  );
  const interiorWarmthFactor = clamp01(
    Math.max(
      1 - smoothstepRange(5.8, 7.2, hours),
      0.16 + 0.84 * smoothstepRange(16.0, 18.9, hours),
    ),
  );
  const starVisibility = clamp01(
    Math.max(1 - smoothstepRange(4.8, 5.7, hours), smoothstepRange(18.7, 20.3, hours)),
  );
  const cityGlowIntensity = clamp01(
    Math.max(1 - smoothstepRange(5.0, 6.1, hours), smoothstepRange(17.6, 19.5, hours)),
  );

  const zenith = lerpRgb(lo.zenith, hi.zenith, t);
  const midSky = lerpRgb(lo.midSky, hi.midSky, t);
  const horizon = lerpRgb(lo.horizon, hi.horizon, t);
  const sunCol = lerpRgb(lo.sun, hi.sun, t);
  const ambSky = lerpRgb(lo.ambientSky, hi.ambientSky, t);
  const ambGround = lerpRgb(lo.ambientGround, hi.ambientGround, t);
  const cloudTint = lerpRgb(lo.cloudTint, hi.cloudTint, t);
  const waterDeep = lerpRgb(lo.waterDeep, hi.waterDeep, t);
  const waterShallow = lerpRgb(lo.waterShallow, hi.waterShallow, t);

  const seasonWarmth = season === 'summer' ? 0.03 : season === 'winter' ? -0.03 : 0;
  const envIntensity = Math.max(0.65, Math.min(1.15, lerpNum(lo.envIntensity, hi.envIntensity, t) + seasonWarmth));

  return {
    hours,
    season,
    activeKeyframe: selectActiveKeyframe(hours),
    sunElevationDeg,
    sunAzimuthDeg,
    sunDirection,
    moonDirection,
    sunAltitudeFactor,
    goldenFactor,
    blueHourFactor,
    nightFactor,
    interiorWarmthFactor,
    starVisibility,
    cityGlowIntensity,
    sunIntensity: lerpNum(lo.sunIntensity, hi.sunIntensity, t),
    moonIntensity: lerpNum(0.06, 0.82, nightFactor),
    hemiIntensity: lerpNum(lo.hemiIntensity, hi.hemiIntensity, t),
    envIntensity,
    exposure: lerpNum(lo.exposure, hi.exposure, t),
    fogDensity: lerpNum(lo.fogDensity, hi.fogDensity, t),
    specularGlitterStrength: 0.62 + 0.65 * goldenFactor + 0.35 * nightFactor,
    zenithColorHex: rgbToHex(zenith),
    midSkyColorHex: rgbToHex(midSky),
    horizonColorHex: rgbToHex(horizon),
    fogColorHex: rgbToHex(horizon),
    sunColorHex: rgbToHex(sunCol),
    moonColorHex: '#a3c2f5',
    ambientSkyHex: rgbToHex(ambSky),
    ambientGroundHex: rgbToHex(ambGround),
    cloudTintHex: rgbToHex(cloudTint),
    cityGlowColorHex: '#f59e56',
    waterDeepHex: rgbToHex(waterDeep),
    waterShallowHex: rgbToHex(waterShallow),
  };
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
  sigma = 0.035,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose(): void }> = [];

  const domeGeo = new THREE.SphereGeometry(48, 28, 16);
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

export class SkyDiurnalPMREM {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly defaultSeason: DiurnalSeason;
  private readonly targets: Partial<Record<DiurnalKeyframe, THREE.WebGLRenderTarget>> = {};
  private lastKeyframe: DiurnalKeyframe | null = null;
  private lastShadowHours: number | null = null;
  private lastShadowSeason: DiurnalSeason | null = null;
  private isDisposed = false;

  public constructor(renderer: THREE.WebGLRenderer, season: DiurnalSeason = 'summer') {
    this.renderer = renderer;
    this.defaultSeason = season;
  }

  private ensureKeyframe(
    key: DiurnalKeyframe,
    season: DiurnalSeason = this.defaultSeason,
  ): THREE.WebGLRenderTarget {
    const cached = this.targets[key];
    if (cached) return cached;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const baked = this.bakeKeyframe(pmrem, key, season);
    pmrem.dispose();
    this.targets[key] = baked;
    return baked;
  }

  private bakeKeyframe(
    pmrem: THREE.PMREMGenerator,
    key: DiurnalKeyframe,
    season: DiurnalSeason,
  ): THREE.WebGLRenderTarget {
    const state = evaluateDiurnalAtmosphere(DIURNAL_KEYFRAME_HOURS[key], season);
    const [sx, sy, sz] = state.sunDirection;
    const sunPos: readonly [number, number, number] = [sx * 24, Math.max(sy * 24, 3.6), sz * 24];

    const panels: EnvPanelSpec[] = [];
    if (key === 'night') {
      const [mx, my, mz] = state.moonDirection;
      panels.push(
        { position: [mx * 24, my * 24, mz * 24], lookAt: [0, 0, 0], size: [8, 8], colorHex: '#b4d0ff', intensity: 3.6 },
        { position: [-18, 3, -16], lookAt: [0, 2, 0], size: [26, 4.5], colorHex: '#5ca8ff', intensity: 1.35 },
        { position: [18, 2.5, 14], lookAt: [0, 2, 0], size: [22, 4], colorHex: '#38bdf8', intensity: 1.05 },
        { position: [0, 22, 0], lookAt: [0, 0, 0], size: [18, 18], colorHex: '#182d56', intensity: 0.95 },
      );
    } else if (key === 'golden') {
      panels.push(
        { position: sunPos, lookAt: [0, 0, 0], size: [11, 11], colorHex: '#ffbe70', intensity: 5.0 },
        { position: [sunPos[0] * 0.9, 3.4, sunPos[2] * 0.9], lookAt: [0, 2, 0], size: [30, 8], colorHex: '#f59956', intensity: 1.85 },
        { position: [-sunPos[0], 11, -sunPos[2]], lookAt: [0, 0, 0], size: [22, 12], colorHex: '#738dc7', intensity: 1.25 },
      );
    } else if (key === 'dawn') {
      panels.push(
        { position: sunPos, lookAt: [0, 0, 0], size: [10, 10], colorHex: '#ffcca0', intensity: 4.5 },
        { position: [sunPos[0] * 0.85, 3.2, sunPos[2] * 0.85], lookAt: [0, 2, 0], size: [28, 7.5], colorHex: '#f2ac84', intensity: 1.6 },
        { position: [-sunPos[0], 12, -sunPos[2]], lookAt: [0, 0, 0], size: [20, 12], colorHex: '#829fd8', intensity: 1.15 },
      );
    } else {
      panels.push(
        { position: sunPos, lookAt: [0, 0, 0], size: [10, 10], colorHex: '#fffaf0', intensity: 5.0 },
        { position: [0, 24, 0], lookAt: [0, 0, 0], size: [28, 28], colorHex: '#c4e2fc', intensity: 1.45 },
        { position: [20, 7, 12], lookAt: [0, 2, 0], size: [26, 9], colorHex: '#ebf5fc', intensity: 1.2 },
      );
    }

    return buildPmremFromStudioScene(
      pmrem,
      state.zenithColorHex,
      state.horizonColorHex,
      state.ambientGroundHex,
      panels,
      0.032,
    );
  }

  public getKeyframeTexture(key: DiurnalKeyframe): THREE.Texture {
    return this.ensureKeyframe(key).texture;
  }

  public applyToScene(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    hours: number,
    season: DiurnalSeason = 'summer',
    rig?: DiurnalLightRig,
  ): DiurnalAtmosphereState {
    const state = evaluateDiurnalAtmosphere(hours, season);
    if (!this.isDisposed && this.lastKeyframe !== state.activeKeyframe) {
      scene.environment = this.ensureKeyframe(state.activeKeyframe, season).texture;
      this.lastKeyframe = state.activeKeyframe;
    }

    scene.environmentIntensity = state.envIntensity;
    renderer.toneMappingExposure = state.exposure;

    if (rig) {
      const dist = rig.sunDistance ?? 140;
      if (rig.sunLight) {
        const [sx, sy, sz] = state.sunDirection;
        rig.sunLight.position.set(sx * dist, Math.max(sy * dist, 18), sz * dist);
        rig.sunLight.color.set(state.sunColorHex);
        rig.sunLight.intensity = state.sunIntensity;
        if (
          !renderer.shadowMap.autoUpdate &&
          (this.lastShadowHours === null ||
            Math.abs(this.lastShadowHours - hours) > 1e-3 ||
            this.lastShadowSeason !== season)
        ) {
          renderer.shadowMap.needsUpdate = true;
          this.lastShadowHours = hours;
          this.lastShadowSeason = season;
        }
      }
      if (rig.moonLight) {
        const [mx, my, mz] = state.moonDirection;
        rig.moonLight.position.set(mx * dist, my * dist, mz * dist);
        rig.moonLight.color.set(state.moonColorHex);
        rig.moonLight.intensity = state.moonIntensity;
      }
      if (rig.hemiLight) {
        rig.hemiLight.color.set(state.ambientSkyHex);
        rig.hemiLight.groundColor.set(state.ambientGroundHex);
        rig.hemiLight.intensity = state.hemiIntensity;
      }
      if (rig.fog) {
        rig.fog.color.set(state.fogColorHex);
        if (rig.fog instanceof THREE.FogExp2) {
          rig.fog.density = state.fogDensity;
        }
      }
    }

    return state;
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    for (const target of Object.values(this.targets)) {
      target?.dispose();
    }
  }
}
