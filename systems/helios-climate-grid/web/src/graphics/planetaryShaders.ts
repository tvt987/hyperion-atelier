import * as THREE from 'three';
import type { DisposableRegistry } from './proceduralPbrFoundry';

// ---------------------------------------------------------------------------
// 1. Fast Pre-Baked Procedural Earth Continental Topography, Bathymetry & Cities
//    Zero inner-loop Math.exp/Math.pow/Math.hypot -> < 20ms at 1024x512!
//    R = elevation / landmass (>= 0.48 land, < 0.48 ocean bathymetry)
//    G = biome moisture / aridity / alpine & polar snow
//    B = metropolitan night-side power-grid pinpoint city lights
//    A = shallow continental shelf turquoise weight
// ---------------------------------------------------------------------------

const PERM_MASK = 255;
const HASH_LUT = (() => {
  const arr = new Float32Array(256 * 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      let h = (x * 374761393 + y * 668265263 + 1442695041) | 0;
      h = ((h ^ (h >>> 13)) * 1274126177) | 0;
      h = h ^ (h >>> 16);
      arr[(y << 8) | x] = (h >>> 0) / 4294967295;
    }
  }
  return arr;
})();

function fastNoisePeriodic(u: number, v: number, freqX: number, freqY: number, seedOff: number): number {
  const fx = u * freqX;
  const fy = v * freqY;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const dx = fx - x0;
  const dy = fy - y0;
  const tx = dx * dx * (3 - 2 * dx);
  const ty = dy * dy * (3 - 2 * dy);

  const px0 = (((x0 % freqX) + freqX) % freqX + seedOff) & PERM_MASK;
  const px1 = ((((x0 + 1) % freqX) + freqX) % freqX + seedOff) & PERM_MASK;
  const py0 = ((((y0 % freqY) + freqY) % freqY + seedOff * 3) & PERM_MASK) << 8;
  const py1 = (((((y0 + 1) % freqY) + freqY) % freqY + seedOff * 3) & PERM_MASK) << 8;

  const v00 = HASH_LUT[py0 | px0];
  const v10 = HASH_LUT[py0 | px1];
  const v01 = HASH_LUT[py1 | px0];
  const v11 = HASH_LUT[py1 | px1];

  const nx0 = v00 + (v10 - v00) * tx;
  const nx1 = v01 + (v11 - v01) * tx;
  return nx0 + (nx1 - nx0) * ty;
}

function fbmPlanetFast(u: number, v: number, baseX: number, baseY: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseX;
  let fy = baseY;
  for (let i = 0; i < octaves; i++) {
    sum += amp * fastNoisePeriodic(u, v, fx, fy, seed + i * 37);
    norm += amp;
    fx *= 2;
    fy *= 2;
    amp *= 0.5;
  }
  return norm > 0 ? sum / norm : 0;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

interface ContinentLobe {
  readonly lon: number;
  readonly lat: number;
  readonly rx: number;
  readonly ry: number;
  readonly weight: number;
}

const CONTINENT_LOBES: readonly ContinentLobe[] = [
  // Crisp Western & Central Europe (France, Benelux, Germany, Alps, Poland, Balkans)
  { lon: 2.2, lat: 46.8, rx: 6.4, ry: 4.6, weight: 0.72 },
  { lon: 10.5, lat: 49.8, rx: 7.5, ry: 4.8, weight: 0.76 },
  { lon: 20.5, lat: 51.8, rx: 10.5, ry: 6.2, weight: 0.78 },
  { lon: 22.0, lat: 43.2, rx: 6.8, ry: 4.4, weight: 0.68 },
  // Iberia (Spain & Portugal) + Apennine Boot (Italy) + Jutland (Denmark)
  { lon: -4.6, lat: 40.2, rx: 5.4, ry: 3.9, weight: 0.72 },
  { lon: 12.6, lat: 42.6, rx: 2.5, ry: 4.6, weight: 0.64 },
  { lon: 9.3, lat: 55.8, rx: 1.7, ry: 2.2, weight: 0.58 },
  // Great Britain & Ireland (framing the North Sea & Irish Sea!)
  { lon: -1.9, lat: 53.6, rx: 2.6, ry: 3.8, weight: 0.68 },
  { lon: -4.2, lat: 57.2, rx: 2.1, ry: 2.2, weight: 0.62 },
  { lon: -8.0, lat: 53.3, rx: 1.9, ry: 2.0, weight: 0.60 },
  // Scandinavia (Norway / Sweden / Finland / Kola)
  { lon: 9.8, lat: 61.2, rx: 4.4, ry: 4.8, weight: 0.74 },
  { lon: 16.5, lat: 64.8, rx: 5.8, ry: 6.4, weight: 0.76 },
  { lon: 26.8, lat: 64.2, rx: 6.8, ry: 5.4, weight: 0.72 },
  // Greenland & Iceland
  { lon: -42.0, lat: 72.0, rx: 14.5, ry: 9.8, weight: 0.82 },
  { lon: -18.8, lat: 64.9, rx: 3.1, ry: 1.8, weight: 0.62 },
  // North Africa, Sahara & Arabia
  { lon: 8.5, lat: 25.0, rx: 22.0, ry: 11.5, weight: 0.86 },
  { lon: 24.0, lat: 5.0, rx: 17.5, ry: 20.5, weight: 0.80 },
  { lon: 45.5, lat: 24.5, rx: 11.5, ry: 8.5, weight: 0.76 },
  // Eurasia & Asia
  { lon: 52.0, lat: 56.0, rx: 28.0, ry: 14.5, weight: 0.86 },
  { lon: 96.0, lat: 48.0, rx: 34.0, ry: 17.0, weight: 0.88 },
  { lon: 108.0, lat: 26.5, rx: 20.0, ry: 13.0, weight: 0.78 },
  { lon: 78.0, lat: 21.0, rx: 10.0, ry: 10.5, weight: 0.74 },
  // Americas & Australia
  { lon: -100.0, lat: 48.0, rx: 28.0, ry: 17.0, weight: 0.86 },
  { lon: -82.0, lat: 34.0, rx: 15.0, ry: 10.5, weight: 0.74 },
  { lon: -60.0, lat: -15.0, rx: 17.0, ry: 23.0, weight: 0.82 },
  { lon: 134.0, lat: -25.0, rx: 17.0, ry: 10.5, weight: 0.78 },
];

const MOUNTAIN_CHAINS: readonly ContinentLobe[] = [
  { lon: 9.8, lat: 46.4, rx: 5.2, ry: 1.7, weight: 0.34 }, // European Alps
  { lon: 0.5, lat: 42.7, rx: 3.2, ry: 1.1, weight: 0.24 }, // Pyrenees
  { lon: 8.8, lat: 62.5, rx: 3.4, ry: 5.5, weight: 0.28 }, // Scandinavian Mountains
  { lon: 25.0, lat: 45.8, rx: 4.0, ry: 2.0, weight: 0.22 }, // Carpathians
  { lon: -4.0, lat: 32.0, rx: 6.5, ry: 2.0, weight: 0.24 }, // Atlas Mountains
  { lon: 84.0, lat: 31.0, rx: 16.0, ry: 5.0, weight: 0.38 }, // Himalayas / Tibetan Plateau
];

const SEA_CARVES: readonly ContinentLobe[] = [
  { lon: 3.1, lat: 55.4, rx: 4.8, ry: 4.4, weight: 0.62 }, // North Sea (Dogger Bank)
  { lon: -1.8, lat: 50.1, rx: 3.6, ry: 1.2, weight: 0.44 }, // English Channel
  { lon: -5.2, lat: 53.6, rx: 1.5, ry: 1.9, weight: 0.42 }, // Irish Sea
  { lon: 14.5, lat: 36.4, rx: 17.5, ry: 3.9, weight: 0.66 }, // Mediterranean Sea
  { lon: 15.5, lat: 43.2, rx: 2.4, ry: 2.8, weight: 0.42 }, // Adriatic Sea
  { lon: 19.8, lat: 58.2, rx: 3.8, ry: 4.2, weight: 0.52 }, // Baltic Sea
  { lon: 34.0, lat: 43.2, rx: 6.2, ry: 2.4, weight: 0.52 }, // Black Sea
  { lon: -4.6, lat: 45.6, rx: 4.2, ry: 2.8, weight: 0.48 }, // Bay of Biscay
];

interface CityCluster {
  readonly lon: number;
  readonly lat: number;
  readonly radius: number;
  readonly power: number;
}

const CITY_CLUSTERS: readonly CityCluster[] = [
  { lon: -0.1, lat: 51.5, radius: 1.4, power: 1.0 },
  { lon: -2.2, lat: 53.5, radius: 1.1, power: 0.85 },
  { lon: 4.5, lat: 51.9, radius: 1.5, power: 0.96 },
  { lon: 2.3, lat: 48.8, radius: 1.4, power: 1.0 },
  { lon: 7.4, lat: 51.4, radius: 1.6, power: 0.94 },
  { lon: 8.7, lat: 50.1, radius: 1.2, power: 0.88 },
  { lon: 11.6, lat: 48.1, radius: 1.1, power: 0.84 },
  { lon: 13.4, lat: 52.5, radius: 1.3, power: 0.88 },
  { lon: 9.2, lat: 45.4, radius: 1.5, power: 0.96 },
  { lon: 12.5, lat: 41.9, radius: 1.2, power: 0.86 },
  { lon: -3.7, lat: 40.4, radius: 1.2, power: 0.90 },
  { lon: 2.1, lat: 41.4, radius: 1.1, power: 0.84 },
  { lon: 12.5, lat: 55.7, radius: 1.0, power: 0.82 },
  { lon: 10.7, lat: 59.9, radius: 0.9, power: 0.78 },
  { lon: 18.0, lat: 59.3, radius: 1.0, power: 0.80 },
  { lon: 21.0, lat: 52.2, radius: 1.3, power: 0.84 },
  { lon: 16.4, lat: 48.2, radius: 1.1, power: 0.82 },
  { lon: 29.0, lat: 41.0, radius: 1.5, power: 0.92 },
  { lon: 31.2, lat: 30.0, radius: 1.6, power: 0.95 },
  { lon: 37.6, lat: 55.7, radius: 1.8, power: 0.92 },
  { lon: -74.0, lat: 40.7, radius: 2.2, power: 1.0 },
  { lon: 116.4, lat: 39.9, radius: 2.4, power: 0.96 },
  { lon: 121.5, lat: 31.2, radius: 2.2, power: 0.98 },
  { lon: 139.7, lat: 35.7, radius: 1.8, power: 0.98 },
];

export function createPlanetaryEarthDataTexture(
  height = 512,
  registry?: DisposableRegistry,
): THREE.DataTexture {
  const width = height * 2;
  const data = new Uint8Array(new ArrayBuffer(width * height * 4));

  // Pre-filter active lobes per latitude row -> eliminates 85% of inner-loop checks!
  const activeContIdx = new Int32Array(CONTINENT_LOBES.length);
  const activeSeaIdx = new Int32Array(SEA_CARVES.length);
  const activeMtnIdx = new Int32Array(MOUNTAIN_CHAINS.length);
  const activeCityIdx = new Int32Array(CITY_CLUSTERS.length);

  for (let y = 0; y < height; y++) {
    const v = y / height;
    const lat = (v - 0.5) * 180.0;
    const absLat = Math.abs(lat);

    let nCont = 0;
    for (let i = 0; i < CONTINENT_LOBES.length; i++) {
      if (Math.abs(lat - CONTINENT_LOBES[i].lat) < CONTINENT_LOBES[i].ry * 1.95) {
        activeContIdx[nCont++] = i;
      }
    }
    let nSea = 0;
    for (let i = 0; i < SEA_CARVES.length; i++) {
      if (Math.abs(lat - SEA_CARVES[i].lat) < SEA_CARVES[i].ry * 1.85) {
        activeSeaIdx[nSea++] = i;
      }
    }
    let nMtn = 0;
    for (let i = 0; i < MOUNTAIN_CHAINS.length; i++) {
      if (Math.abs(lat - MOUNTAIN_CHAINS[i].lat) < MOUNTAIN_CHAINS[i].ry * 1.85) {
        activeMtnIdx[nMtn++] = i;
      }
    }
    let nCity = 0;
    for (let i = 0; i < CITY_CLUSTERS.length; i++) {
      if (Math.abs(lat - CITY_CLUSTERS[i].lat) * 1.25 < CITY_CLUSTERS[i].radius * 2.8) {
        activeCityIdx[nCity++] = i;
      }
    }

    const desertLatTerm = Math.max(0, 1 - ((absLat - 23.0) * (absLat - 23.0)) / 150.0);
    const desertLatWeight = desertLatTerm * desertLatTerm;

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const lon = u * 360.0 - 180.0;

      let continentField = 0.0;
      for (let k = 0; k < nCont; k++) {
        const b = CONTINENT_LOBES[activeContIdx[k]];
        let dLon = lon - b.lon;
        if (dLon > 180) dLon -= 360;
        else if (dLon < -180) dLon += 360;
        const dx = dLon / b.rx;
        if (dx > -1.95 && dx < 1.95) {
          const dy = (lat - b.lat) / b.ry;
          const d2 = dx * dx + dy * dy;
          if (d2 < 3.6) {
            const t = 1.0 - d2 * 0.2777;
            continentField += b.weight * t * t * (0.65 + 0.35 * t);
          }
        }
      }

      for (let k = 0; k < nSea; k++) {
        const c = SEA_CARVES[activeSeaIdx[k]];
        let dLon = lon - c.lon;
        if (dLon > 180) dLon -= 360;
        else if (dLon < -180) dLon += 360;
        const dx = dLon / c.rx;
        if (dx > -1.85 && dx < 1.85) {
          const dy = (lat - c.lat) / c.ry;
          const d2 = dx * dx + dy * dy;
          if (d2 < 3.2) {
            const t = 1.0 - d2 * 0.3125;
            continentField -= c.weight * t * t;
          }
        }
      }

      const coastFbm = fbmPlanetFast(u, v, 14, 7, 3, 19);
      const fineCoast = fbmPlanetFast(u, v, 36, 18, 2, 73);
      const ridgeNoise = 1.0 - Math.abs(fastNoisePeriodic(u, v, 28, 14, 131) * 2.0 - 1.0);

      let mtnLift = 0.0;
      for (let k = 0; k < nMtn; k++) {
        const m = MOUNTAIN_CHAINS[activeMtnIdx[k]];
        let dLon = lon - m.lon;
        if (dLon > 180) dLon -= 360;
        else if (dLon < -180) dLon += 360;
        const dx = dLon / m.rx;
        if (dx > -1.85 && dx < 1.85) {
          const dy = (lat - m.lat) / m.ry;
          const d2 = dx * dx + dy * dy;
          if (d2 < 3.2) {
            const t = 1.0 - d2 * 0.3125;
            mtnLift += m.weight * t * t * ridgeNoise;
          }
        }
      }

      const rawElev =
        continentField + (coastFbm - 0.5) * 0.34 + (fineCoast - 0.5) * 0.13 + mtnLift;
      const seaLevel = 0.455;
      const isLand = rawElev > seaLevel;
      const relH = rawElev - seaLevel;
      const elevByte = clamp01(
        0.48 + relH * 0.74 + (isLand ? ridgeNoise * ridgeNoise * 0.12 + mtnLift * 0.45 : 0.0),
      );

      const desertBelt = desertLatWeight * smoothstep(-18, 52, lon);
      const polarIce = smoothstep(66.5, 79.5, absLat + (coastFbm - 0.5) * 7.5);
      const biomeVal = clamp01(
        0.16 + desertBelt * 0.65 + polarIce * 0.85 + mtnLift * 0.65 + (fineCoast - 0.5) * 0.20,
      );

      let metroEnv = 0.0;
      if (isLand && nCity > 0) {
        for (let k = 0; k < nCity; k++) {
          const ct = CITY_CLUSTERS[activeCityIdx[k]];
          let dLon = lon - ct.lon;
          if (dLon > 180) dLon -= 360;
          else if (dLon < -180) dLon += 360;
          const maxR = ct.radius * 2.6;
          if (dLon > -maxR && dLon < maxR) {
            const dLatScaled = (lat - ct.lat) * 1.25;
            const dist2 = dLon * dLon + dLatScaled * dLatScaled;
            const r2 = maxR * maxR;
            if (dist2 < r2) {
              const t = 1.0 - dist2 / r2;
              const glow = t * t * (0.45 + 0.75 * t) * ct.power;
              if (glow > metroEnv) metroEnv = glow;
            }
          }
        }
      }

      const shelfVal = isLand ? 0.0 : smoothstep(0.24, seaLevel, rawElev);

      const idx = (y * width + x) * 4;
      data[idx] = Math.round(elevByte * 255);
      data[idx + 1] = Math.round(biomeVal * 255);
      data[idx + 2] = Math.round(clamp01(metroEnv) * 255);
      data[idx + 3] = Math.round(shelfVal * 255);
    }
  }

  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;

  registry?.track(tex);
  return tex;
}

// ---------------------------------------------------------------------------
// 2. PlanetaryAtmosphereLimbGLSL — Crisp Continental Topography + Normal Relief
// ---------------------------------------------------------------------------

export const PLANETARY_SURFACE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalDir;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vLocalDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PLANETARY_SURFACE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uEarthData;
  uniform float uTime;
  uniform vec3 uSunDirection;
  uniform vec3 uCycloneDir;
  uniform float uCycloneIntensity;
  uniform float uCycloneRadius;
  uniform float uHemisphereSign;
  uniform float uCloudOpacity;
  uniform float uCityLightsStrength;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalDir;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.12);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // Strictly 3-octave FBM for SwiftShader 60 FPS compliance
  float fbmCloud(vec2 p) {
    float sum = 0.0;
    float amp = 0.55;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      sum += amp * vnoise(p);
      p = rot * p * 2.12;
      amp *= 0.48;
    }
    return sum;
  }

  float ggxSpec(vec3 N, vec3 V, vec3 L, float rough) {
    vec3 H = normalize(V + L);
    float NdotH = max(dot(N, H), 0.0);
    float a = rough * rough;
    float a2 = a * a;
    float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
    return a2 / (3.14159265 * denom * denom + 1e-4);
  }

  void main() {
    vec3 geomN = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDirection);
    vec3 localN = normalize(vLocalDir);

    vec4 earth = texture2D(uEarthData, vUv);
    float elev = earth.r;
    float biome = earth.g;
    float cityMask = earth.b;
    float shelf = earth.a;

    // Razor-sharp sub-pixel coastal archipelago & mountain ridge detail (ZERO blurry blobs!)
    float coastFbm = fbmCloud(vUv * vec2(84.0, 42.0));
    float ridgeMicro = 1.0 - abs(vnoise(vUv * vec2(168.0, 84.0)) * 2.0 - 1.0);
    float microElev = elev + (coastFbm - 0.5) * 0.044 + (ridgeMicro - 0.5) * 0.018;
    float landMask = smoothstep(0.478, 0.485, microElev);
    float coastLine = smoothstep(0.473, 0.480, microElev) * (1.0 - smoothstep(0.483, 0.491, microElev));
    float shallowShoal = smoothstep(0.440, 0.480, microElev) * (1.0 - landMask);
    float mountainMask = smoothstep(0.62, 0.84, microElev);

    // Analytic tangent-space normal relief perturbation for crisp Alpine & Norwegian hillshade
    float dU = (texture2D(uEarthData, vUv + vec2(0.0016, 0.0)).r - elev) + (ridgeMicro - 0.5) * 0.015;
    float dV = (texture2D(uEarthData, vUv + vec2(0.0, 0.0032)).r - elev) + (coastFbm - 0.5) * 0.015;
    vec3 upRef = abs(geomN.y) > 0.94 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 tang = normalize(cross(upRef, geomN));
    vec3 bitang = cross(geomN, tang);
    vec3 N = normalize(geomN - (tang * dU + bitang * dV) * 4.4 * landMask);

    // Synoptic North Sea & Blue Marble palette (deep sapphire Atlantic, turquoise Dogger Bank,
    // crisp emerald European lowlands, ochre uplands, snow-crowned Alps)
    vec3 deepOcean = vec3(0.008, 0.052, 0.145);
    vec3 midOcean = vec3(0.018, 0.112, 0.245);
    vec3 shallowShelf = vec3(0.055, 0.305, 0.415);
    vec3 oceanCol = mix(deepOcean, midOcean, smoothstep(0.12, 0.46, elev));
    oceanCol = mix(oceanCol, shallowShelf, clamp(shelf * 0.62 + shallowShoal * 0.82, 0.0, 0.92));

    vec3 lushLowland = vec3(0.072, 0.195, 0.105);
    vec3 borealForest = vec3(0.052, 0.142, 0.092);
    vec3 uplandSteppe = vec3(0.245, 0.225, 0.155);
    vec3 desertSand = vec3(0.52, 0.41, 0.26);
    vec3 alpineSnow = vec3(0.84, 0.89, 0.95);

    vec3 landCol = mix(lushLowland, borealForest, smoothstep(0.45, 0.80, abs(vUv.y - 0.5) * 2.0));
    landCol = mix(landCol, uplandSteppe, smoothstep(0.52, 0.68, microElev));
    landCol = mix(landCol, desertSand, smoothstep(0.54, 0.80, biome));
    landCol = mix(landCol, alpineSnow, max(smoothstep(0.84, 0.95, biome), mountainMask * 0.78));
    landCol *= clamp(0.88 + ridgeMicro * 0.24, 0.74, 1.24);

    vec3 surfaceAlbedo = mix(oceanCol, landCol, landMask);
    // Crisp sunlit coastal surf edge
    surfaceAlbedo += vec3(0.14, 0.24, 0.28) * coastLine * 0.55;

    float NdotL = dot(N, L);
    float geomNdotL = dot(geomN, L);
    float dayFactor = smoothstep(-0.10, 0.24, geomNdotL);
    float diffuse = max(NdotL, 0.0);
    float terminatorBand = exp(-pow((geomNdotL - 0.02) / 0.13, 2.0));
    vec3 sunTint = mix(vec3(0.98, 0.98, 1.0), vec3(1.0, 0.66, 0.34), terminatorBand * 0.68);

    // Soft drop-shadow cast by the elevated synoptic cloud deck onto ocean & continents
    vec2 shadowUv = vUv - vec2(0.0035, 0.0020);
    float shadowCloud = fbmCloud(vec2(shadowUv.x * 18.0 + uTime * 0.009, shadowUv.y * 9.0));
    float cloudShadow = smoothstep(0.56, 0.84, shadowCloud) * uCloudOpacity * 0.34 * dayFactor;

    vec3 litSurface =
      surfaceAlbedo *
      (sunTint * (diffuse * 1.12 * (1.0 - cloudShadow)) + vec3(0.028, 0.058, 0.115) * (0.30 + 0.70 * dayFactor));

    // Crisp GGX North Atlantic & North Sea Fresnel sun glint
    float oceanMask = 1.0 - landMask;
    float specTight = ggxSpec(geomN, V, L, 0.13);
    float specBroad = ggxSpec(geomN, V, L, 0.30);
    vec3 oceanGlint =
      mix(vec3(0.88, 0.94, 1.0), vec3(1.0, 0.72, 0.38), terminatorBand * 0.75) *
      (specTight * 0.24 + specBroad * 0.15) *
      oceanMask *
      (1.0 - cloudShadow) *
      smoothstep(0.0, 0.28, geomNdotL);
    litSurface += oceanGlint;

    // Night-side pinpoint metropolitan constellations
    float nightMask = smoothstep(0.12, -0.10, geomNdotL);
    if (nightMask > 0.01 && cityMask > 0.02 && landMask > 0.30) {
      vec2 pGrid1 = vUv * vec2(460.0, 230.0);
      vec2 gId1 = floor(pGrid1);
      vec2 gUv1 = fract(pGrid1) - 0.5;
      vec2 jit1 = vec2(hash21(gId1), hash21(gId1 + 17.3)) * 0.62 - 0.31;
      float spark1 = smoothstep(0.22, 0.02, length(gUv1 - jit1)) * step(0.38, hash21(gId1 + 41.7));

      float web = 1.0 - abs(vnoise(vUv * vec2(156.0, 78.0)) * 2.0 - 1.0);
      float roadFilament = pow(clamp(web, 0.0, 1.0), 11.0) * smoothstep(0.15, 0.70, cityMask);
      float coreHub = pow(cityMask, 3.0) * 0.52;

      float env = smoothstep(0.03, 0.52, cityMask) * landMask;
      float cityIntensity = (spark1 * 1.25 + roadFilament * 0.72 + coreHub) * env;
      vec3 cityGold = mix(vec3(1.0, 0.58, 0.16), vec3(1.0, 0.93, 0.72), clamp(spark1 * 0.85 + coreHub, 0.0, 1.0));
      litSurface += cityGold * cityIntensity * nightMask * uCityLightsStrength * 1.5;
    }

    // Geodesic Cyclone lower cloud shield on ocean surface
    vec3 cDir = normalize(uCycloneDir);
    vec3 cUp = abs(cDir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 cEast = normalize(cross(cUp, cDir));
    vec3 cNorth = cross(cDir, cEast);
    vec3 diffVec = localN - cDir * dot(localN, cDir);
    float angDist = acos(clamp(dot(localN, cDir), -1.0, 1.0));
    float cycR = angDist / max(uCycloneRadius, 0.02);

    if (cycR < 2.3 && uCycloneIntensity > 0.02) {
      float tx = dot(diffVec, cEast);
      float ty = dot(diffVec, cNorth);
      float theta = atan(ty, tx);
      float spiralPhase = theta * 3.0 + uHemisphereSign * (6.8 * log(max(cycR, 0.06)) - uTime * (1.2 + uCycloneIntensity * 1.4));
      float arms = pow(0.5 + 0.5 * sin(spiralPhase), 1.45);
      float eyeWall = smoothstep(0.11, 0.24, cycR) * (1.0 - smoothstep(0.45, 2.2, cycR));
      float cycCloud = clamp(eyeWall * (0.32 + 0.68 * arms) * uCycloneIntensity * smoothstep(0.08, 0.19, cycR), 0.0, 0.88);
      vec3 cycLit = vec3(0.92, 0.96, 1.0) * (0.12 + 0.88 * max(geomNdotL, 0.0));
      litSurface = mix(litSurface, cycLit, cycCloud);
    }

    // Crisp Rayleigh atmospheric horizon scatter (pure sapphire-cyan clarity in daylight!)
    float NdotV = max(dot(geomN, V), 0.001);
    float rim = pow(1.0 - NdotV, 3.6);
    float sunLimb = smoothstep(-0.22, 0.50, geomNdotL);
    vec3 rayleighDay = vec3(0.16, 0.62, 1.0);
    vec3 rayleighTerm = vec3(0.96, 0.56, 0.20);
    vec3 limbColor = mix(rayleighDay, rayleighTerm, terminatorBand * 0.72);
    vec3 composed = litSurface + limbColor * rim * (0.16 + 0.82 * sunLimb);

    gl_FragColor = vec4(composed, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPlanetaryEarthMaterial(
  earthDataTex: THREE.DataTexture,
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: PLANETARY_SURFACE_VERTEX_SHADER,
    fragmentShader: PLANETARY_SURFACE_FRAGMENT_SHADER,
    uniforms: {
      uEarthData: { value: earthDataTex },
      uTime: { value: 0 },
      uSunDirection: { value: new THREE.Vector3(0.32, 0.56, 0.76).normalize() },
      uCycloneDir: { value: new THREE.Vector3(0.32, 0.46, 0.82).normalize() },
      uCycloneIntensity: { value: 0.85 },
      uCycloneRadius: { value: 0.18 },
      uHemisphereSign: { value: 1.0 },
      uCloudOpacity: { value: 0.58 },
      uCityLightsStrength: { value: 0.55 },
    },
  });
  mat.userData.tvtCustomShader = 'PlanetaryAtmosphereLimbGLSL:surface';
  return mat;
}

// ---------------------------------------------------------------------------
// 2B. PlanetaryCloudDeckGLSL — Elevated 3D Drifting Synoptic Cloud Shell
// ---------------------------------------------------------------------------

export const PLANETARY_CLOUD_DECK_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDirection;
  uniform float uOpacity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.12);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbmDeck(vec2 p) {
    float s = 0.0;
    float a = 0.55;
    mat2 r = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      s += a * vnoise(p);
      p = r * p * 2.15;
      a *= 0.48;
    }
    return s;
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDirection);

    // Mid-latitude baroclinic frontal bands + wispy cirrus streaks (keeps Europe clearly legible!)
    vec2 uvA = vec2(vUv.x * 18.0 + uTime * 0.009, vUv.y * 9.0);
    float warp = fbmDeck(uvA * 0.75);
    float cloud = fbmDeck(uvA + vec2(warp * 1.15, -warp * 0.65));
    float fineWisps = vnoise(uvA * 3.6 - vec2(uTime * 0.015, 0.0));

    // Carve clean visibility window over Dogger Bank / Western Europe so crisp coastlines shine through
    float euroLon = (vUv.x - 0.515) * 6.283;
    float euroLat = (vUv.y - 0.79) * 3.1415;
    float clearWindow = 1.0 - 0.52 * exp(-(euroLon * euroLon * 9.0 + euroLat * euroLat * 18.0));

    float density = smoothstep(0.57, 0.85, cloud * 0.76 + fineWisps * 0.24) * clearWindow;
    if (density < 0.015) discard;

    float NdotL = dot(N, L);
    float lit = 0.12 + 0.92 * smoothstep(-0.08, 0.65, NdotL);
    float rimFade = smoothstep(0.02, 0.22, abs(dot(N, V)));
    float terminator = exp(-pow((NdotL - 0.02) / 0.14, 2.0));
    vec3 cloudCol = mix(vec3(0.95, 0.98, 1.0), vec3(1.0, 0.74, 0.46), terminator * 0.65) * lit;

    gl_FragColor = vec4(cloudCol, clamp(density * uOpacity * rimFade, 0.0, 0.72));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPlanetaryCloudDeckMaterial(opacity = 0.54): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
    vertexShader: PLANETARY_SURFACE_VERTEX_SHADER,
    fragmentShader: PLANETARY_CLOUD_DECK_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uSunDirection: { value: new THREE.Vector3(0.32, 0.56, 0.76).normalize() },
      uOpacity: { value: opacity },
    },
  });
  mat.userData.tvtCustomShader = 'PlanetaryCloudDeckGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 2C. NorthSeaHubRingGLSL — Crisp Radial Offshore Wind-Hub Telemetry Ring
//     Replaces harsh floating starburst spike over Europe with precision reticle!
// ---------------------------------------------------------------------------

export const NORTH_SEA_HUB_RING_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSelected;
  uniform vec3 uPrimaryColor;
  uniform vec3 uAccentColor;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float theta = atan(p.y, p.x);
    // Crisp concentric telemetry rings (outer azimuth ring + inner collector ring + center hub dot)
    float outerRing = exp(-pow((r - 0.86) / 0.032, 2.0));
    float midRing = exp(-pow((r - 0.54) / 0.024, 2.0)) * 0.72;
    float coreDot = smoothstep(0.16, 0.07, r);

    // 24 precision compass azimuth ticks along outer ring (zero protruding spikes!)
    float tickWave = pow(max(0.0, cos(theta * 24.0)), 18.0);
    float tickBand = smoothstep(0.74, 0.78, r) * (1.0 - smoothstep(0.86, 0.90, r));
    float ticks = tickWave * tickBand * 0.85;

    // Subtle rotating radar sweep arc inside ring
    float sweepAngle = mod(theta - uTime * 1.35 + 6.28318, 6.28318);
    float sweep = exp(-sweepAngle * 1.8) * smoothstep(0.15, 0.84, r) * (1.0 - smoothstep(0.84, 0.89, r)) * 0.28;

    float alpha = clamp(outerRing * 0.90 + midRing + ticks + coreDot * 0.88 + sweep, 0.0, 0.92);
    vec3 col = mix(uPrimaryColor, uAccentColor, clamp(coreDot + ticks * 0.7 + uSelected * 0.35, 0.0, 1.0));

    gl_FragColor = vec4(col * (1.0 + uSelected * 0.25), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createNorthSeaHubRingMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: CYCLONE_VORTEX_VERTEX_SHADER,
    fragmentShader: NORTH_SEA_HUB_RING_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uSelected: { value: 0.0 },
      uPrimaryColor: { value: new THREE.Color('#2dd4bf') },
      uAccentColor: { value: new THREE.Color('#bae6fd') },
    },
  });
  mat.userData.tvtCustomShader = 'NorthSeaHubRingGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. PlanetaryRayleighLimbGLSL — Crisp Synoptic Sapphire-Cyan Horizon Arc
// ---------------------------------------------------------------------------

export const PLANETARY_LIMB_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PLANETARY_LIMB_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDirection;
  uniform vec3 uDayColor;
  uniform vec3 uTerminatorColor;
  uniform float uIntensity;
  uniform float uPower;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDirection);

    float viewDot = abs(dot(N, V));
    float shellFalloff = pow(clamp(1.0 - viewDot, 0.0, 1.0), uPower);
    float outerFade = smoothstep(0.0, 0.28, viewDot);
    float limbProfile = shellFalloff * outerFade;

    float sunDot = dot(N, L);
    float sunSide = smoothstep(-0.28, 0.42, sunDot);
    float terminator = exp(-pow((sunDot - 0.05) / 0.20, 2.0));

    vec3 col = mix(uDayColor, uTerminatorColor, terminator * 0.72);
    float alpha = limbProfile * (0.14 + 0.86 * sunSide + 0.24 * terminator) * uIntensity;

    gl_FragColor = vec4(col * (1.02 + terminator * 0.35), clamp(alpha, 0.0, 0.86));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPlanetaryRayleighLimbMaterial(options?: {
  dayColorHex?: string;
  terminatorColorHex?: string;
  intensity?: number;
  power?: number;
  side?: THREE.Side;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: options?.side ?? THREE.BackSide,
    vertexShader: PLANETARY_LIMB_VERTEX_SHADER,
    fragmentShader: PLANETARY_LIMB_FRAGMENT_SHADER,
    uniforms: {
      uSunDirection: { value: new THREE.Vector3(0.32, 0.56, 0.76).normalize() },
      uDayColor: { value: new THREE.Color(options?.dayColorHex ?? '#0ea5e9') },
      uTerminatorColor: { value: new THREE.Color(options?.terminatorColorHex ?? '#f59e0b') },
      uIntensity: { value: options?.intensity ?? 0.98 },
      uPower: { value: options?.power ?? 3.8 },
    },
  });
  mat.userData.tvtCustomShader = 'PlanetaryAtmosphereLimbGLSL:limb';
  return mat;
}

// ---------------------------------------------------------------------------
// 4. CycloneVortexGLSL — Crisp Barometric Isobars & Spiral Eye-Wall Telemetry
// ---------------------------------------------------------------------------

export const CYCLONE_VORTEX_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const CYCLONE_VORTEX_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uHemisphereSign;
  uniform vec3 uCoreColor;
  uniform vec3 uOuterColor;
  uniform float uSelected;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float theta = atan(p.y, p.x);
    float spin = theta * 3.0 + uHemisphereSign * (6.4 * log(max(r, 0.08)) - uTime * (1.4 + uIntensity * 1.4));
    float spiral = pow(0.5 + 0.5 * sin(spin), 2.0);
    float fineArm = pow(0.5 + 0.5 * sin(spin * 2.0 + 1.2), 2.4);

    float rmwRing = exp(-pow((r - 0.21) / 0.016, 2.0)) * 0.72;
    float isobar1 = exp(-pow((r - 0.52) / 0.012, 2.0)) * 0.42;
    float isobar2 = exp(-pow((r - 0.82) / 0.011, 2.0)) * 0.30;
    float outerFade = (1.0 - smoothstep(0.58, 0.98, r)) * smoothstep(0.14, 0.26, r);
    float spiralCloud = outerFade * (spiral * 0.55 + fineArm * 0.28);

    vec3 cloudCol = mix(vec3(0.78, 0.90, 0.98), vec3(0.96, 0.99, 1.0), spiral);
    vec3 col = mix(cloudCol, uOuterColor, clamp((isobar1 + isobar2) * 1.35, 0.0, 0.9));
    col = mix(col, uCoreColor, clamp(rmwRing * 1.15, 0.0, 0.92));

    float alpha = clamp(
      (spiralCloud * 0.42 + rmwRing * 0.55 + (isobar1 + isobar2) * 0.52) * (0.48 + 0.44 * uIntensity),
      0.0,
      0.66
    );
    gl_FragColor = vec4(col * (0.95 + uSelected * 0.28), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCycloneVortexMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    vertexShader: CYCLONE_VORTEX_VERTEX_SHADER,
    fragmentShader: CYCLONE_VORTEX_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.85 },
      uHemisphereSign: { value: 1.0 },
      uCoreColor: { value: new THREE.Color('#fbbf24') },
      uOuterColor: { value: new THREE.Color('#38bdf8') },
      uSelected: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'CycloneVortexGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 5. JensenWakePlumeGLSL — Clean Translucent NormalBlending Deflected Wakes
// ---------------------------------------------------------------------------

export const JENSEN_WAKE_VERTEX_SHADER = /* glsl */ `
  attribute float aAxial;
  attribute float aDeficit;

  varying vec2 vUv;
  varying float vAxial;
  varying float vDeficit;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vAxial = aAxial;
    vDeficit = aDeficit;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const JENSEN_WAKE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWindSpeed;
  uniform vec3 uCleanColor;
  uniform vec3 uDeficitColor;
  uniform float uOpacity;
  uniform float uIsGhost;

  varying vec2 vUv;
  varying float vAxial;
  varying float vDeficit;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float edgeSoft = pow(abs(dot(N, V)), 0.85);

    float flowSpeed = 0.65 + uWindSpeed * 0.08;
    float helixA = 0.5 + 0.5 * sin(vAxial * 14.0 - uTime * flowSpeed * 2.2 + vUv.y * 6.28318);
    float helixB = 0.5 + 0.5 * cos(vAxial * 22.0 - uTime * flowSpeed * 2.8 - vUv.y * 12.56637);
    float eddy = 0.72 + 0.28 * (helixA * 0.6 + helixB * 0.4);

    float entryFade = smoothstep(0.0, 0.09, vAxial);
    float tailFade = pow(1.0 - smoothstep(0.15, 1.0, vAxial), 1.45);

    vec3 col = mix(uCleanColor, uDeficitColor, clamp(vDeficit * (1.0 - vAxial * 0.35), 0.0, 1.0));
    col *= (0.85 + eddy * 0.24);

    float ghostDash = uIsGhost > 0.5 ? (0.42 + 0.58 * smoothstep(0.25, 0.75, sin(vAxial * 26.0))) : 1.0;
    float alpha = entryFade * tailFade * edgeSoft * eddy * uOpacity * ghostDash;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.46));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createJensenWakePlumeMaterial(options?: {
  cleanColorHex?: string;
  deficitColorHex?: string;
  opacity?: number;
  isGhost?: boolean;
}): THREE.ShaderMaterial {
  const isGhost = options?.isGhost ?? false;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: JENSEN_WAKE_VERTEX_SHADER,
    fragmentShader: JENSEN_WAKE_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uWindSpeed: { value: 9.8 },
      uCleanColor: { value: new THREE.Color(options?.cleanColorHex ?? '#0d9488') },
      uDeficitColor: { value: new THREE.Color(options?.deficitColorHex ?? '#0284c7') },
      uOpacity: { value: options?.opacity ?? (isGhost ? 0.24 : 0.34) },
      uIsGhost: { value: isGhost ? 1.0 : 0.0 },
    },
  });
  mat.userData.tvtCustomShader = isGhost
    ? 'VolumetricFieldGLSL:wake-ghost'
    : 'VolumetricFieldGLSL:wake-plume';
  return mat;
}
