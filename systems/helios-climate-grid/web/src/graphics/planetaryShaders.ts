import * as THREE from 'three';
import type { DisposableRegistry } from './proceduralPbrFoundry';

// ---------------------------------------------------------------------------
// 1. Pre-Baked 1024x512 Procedural Earth Continents, Bathymetry & Pinpoint City Lights
//    Evaluated ONCE at init into a GPU DataTexture (0 per-fragment terrain noise).
//    R = elevation / landmass (>= 0.48 land, < 0.48 ocean bathymetry)
//    G = biome moisture / aridity / polar ice
//    B = razor-crisp metropolitan night-side power-grid pinpoint city lights
//    A = shallow continental shelf turquoise weight
// ---------------------------------------------------------------------------

function hash2Periodic(ix: number, iy: number, periodX: number, periodY: number, seed: number): number {
  const x = ((ix % periodX) + periodX) % periodX;
  const y = ((iy % periodY) + periodY) % periodY;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function fade5(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function noise2Periodic(u: number, v: number, freqX: number, freqY: number, seed: number): number {
  const fx = u * freqX;
  const fy = v * freqY;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fade5(fx - x0);
  const ty = fade5(fy - y0);

  const v00 = hash2Periodic(x0, y0, freqX, freqY, seed);
  const v10 = hash2Periodic(x0 + 1, y0, freqX, freqY, seed);
  const v01 = hash2Periodic(x0, y0 + 1, freqX, freqY, seed);
  const v11 = hash2Periodic(x0 + 1, y0 + 1, freqX, freqY, seed);

  const nx0 = v00 + (v10 - v00) * tx;
  const nx1 = v01 + (v11 - v01) * tx;
  return nx0 + (nx1 - nx0) * ty;
}

function fbmPlanet(u: number, v: number, baseX: number, baseY: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseX;
  let fy = baseY;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2Periodic(u, v, fx, fy, seed + i * 131);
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

interface ContinentBlob {
  readonly lon: number;
  readonly lat: number;
  readonly rx: number;
  readonly ry: number;
  readonly weight: number;
}

const CONTINENT_BLOBS: readonly ContinentBlob[] = [
  // Western & Central Europe (France, Germany, Benelux, Alps, Poland)
  { lon: 7, lat: 48.5, rx: 13, ry: 7.2, weight: 0.74 },
  { lon: 21, lat: 52.0, rx: 16, ry: 9.0, weight: 0.78 },
  // Iberia & Italy
  { lon: -4.2, lat: 40.2, rx: 6.2, ry: 4.3, weight: 0.68 },
  { lon: 12.8, lat: 43.0, rx: 3.5, ry: 4.8, weight: 0.58 },
  // British Isles (frames the North Sea cleanly between UK & Norway!)
  { lon: -2.4, lat: 54.0, rx: 3.6, ry: 4.5, weight: 0.66 },
  { lon: -7.8, lat: 53.3, rx: 2.0, ry: 2.1, weight: 0.55 },
  // Scandinavia (Norway / Sweden / Finland)
  { lon: 13.5, lat: 63.5, rx: 7.8, ry: 7.2, weight: 0.75 },
  { lon: 25.5, lat: 64.0, rx: 8.2, ry: 5.8, weight: 0.70 },
  // Greenland & Iceland
  { lon: -42, lat: 72, rx: 15, ry: 10.5, weight: 0.80 },
  { lon: -19, lat: 65, rx: 3.5, ry: 2.0, weight: 0.58 },
  // North Africa & Sahara / Arabian Peninsula
  { lon: 10, lat: 24, rx: 24, ry: 12.5, weight: 0.86 },
  { lon: 24, lat: 5, rx: 18, ry: 21, weight: 0.80 },
  { lon: 46, lat: 25, rx: 13, ry: 9, weight: 0.74 },
  // Eurasia & Asia
  { lon: 55, lat: 56, rx: 34, ry: 16, weight: 0.86 },
  { lon: 98, lat: 48, rx: 36, ry: 18, weight: 0.88 },
  { lon: 108, lat: 26, rx: 22, ry: 14, weight: 0.78 },
  { lon: 78, lat: 21, rx: 11, ry: 11, weight: 0.72 },
  // Americas & Australia
  { lon: -100, lat: 48, rx: 30, ry: 18, weight: 0.86 },
  { lon: -82, lat: 34, rx: 16, ry: 11, weight: 0.74 },
  { lon: -60, lat: -15, rx: 18, ry: 24, weight: 0.82 },
  { lon: 134, lat: -25, rx: 18, ry: 11, weight: 0.78 },
];

const SEA_CARVES: readonly ContinentBlob[] = [
  { lon: 3.3, lat: 55.8, rx: 5.2, ry: 4.5, weight: 0.56 }, // North Sea (Dogger Bank)
  { lon: 14.0, lat: 36.2, rx: 18.0, ry: 4.2, weight: 0.62 }, // Mediterranean Sea
  { lon: 20.0, lat: 58.0, rx: 4.0, ry: 4.0, weight: 0.45 }, // Baltic Sea
  { lon: 34.0, lat: 43.2, rx: 6.5, ry: 2.5, weight: 0.50 }, // Black Sea
  { lon: -4.5, lat: 45.8, rx: 4.2, ry: 3.0, weight: 0.42 }, // Bay of Biscay
];

interface CityCluster {
  readonly lon: number;
  readonly lat: number;
  readonly radius: number;
  readonly power: number;
}

// Tight pinpoint metro hubs (radius 0.8..1.6 deg) -> crisp glittering urban constellations, ZERO blurry blobs!
const CITY_CLUSTERS: readonly CityCluster[] = [
  { lon: -0.1, lat: 51.5, radius: 1.4, power: 1.0 }, // London
  { lon: -2.2, lat: 53.5, radius: 1.1, power: 0.85 }, // Manchester / Midlands
  { lon: 4.5, lat: 51.9, radius: 1.5, power: 0.96 }, // Randstad / Benelux
  { lon: 2.3, lat: 48.8, radius: 1.4, power: 1.0 }, // Paris
  { lon: 7.4, lat: 51.4, radius: 1.6, power: 0.94 }, // Ruhr / Rhine
  { lon: 8.7, lat: 50.1, radius: 1.2, power: 0.88 }, // Frankfurt
  { lon: 11.6, lat: 48.1, radius: 1.1, power: 0.84 }, // Munich
  { lon: 13.4, lat: 52.5, radius: 1.3, power: 0.88 }, // Berlin
  { lon: 9.2, lat: 45.4, radius: 1.5, power: 0.96 }, // Milan / Po Valley
  { lon: 12.5, lat: 41.9, radius: 1.2, power: 0.86 }, // Rome
  { lon: -3.7, lat: 40.4, radius: 1.2, power: 0.90 }, // Madrid
  { lon: 2.1, lat: 41.4, radius: 1.1, power: 0.84 }, // Barcelona
  { lon: 12.5, lat: 55.7, radius: 1.0, power: 0.82 }, // Copenhagen
  { lon: 10.7, lat: 59.9, radius: 0.9, power: 0.78 }, // Oslo
  { lon: 18.0, lat: 59.3, radius: 1.0, power: 0.80 }, // Stockholm
  { lon: 21.0, lat: 52.2, radius: 1.3, power: 0.84 }, // Warsaw
  { lon: 16.4, lat: 48.2, radius: 1.1, power: 0.82 }, // Vienna
  { lon: 29.0, lat: 41.0, radius: 1.5, power: 0.92 }, // Istanbul
  { lon: 31.2, lat: 30.0, radius: 1.6, power: 0.95 }, // Cairo / Nile
  { lon: 37.6, lat: 55.7, radius: 1.8, power: 0.92 }, // Moscow
  { lon: -74.0, lat: 40.7, radius: 2.2, power: 1.0 }, // NYC
  { lon: 116.4, lat: 39.9, radius: 2.4, power: 0.96 }, // Beijing
  { lon: 121.5, lat: 31.2, radius: 2.2, power: 0.98 }, // Shanghai
  { lon: 139.7, lat: 35.7, radius: 1.8, power: 0.98 }, // Tokyo
];

export function createPlanetaryEarthDataTexture(
  height = 512,
  registry?: DisposableRegistry,
): THREE.DataTexture {
  const width = height * 2; // 1024x512 exact 2:1 equirectangular aspect!
  const data = new Uint8Array(new ArrayBuffer(width * height * 4));

  for (let y = 0; y < height; y++) {
    const v = y / height;
    const lat = (v - 0.5) * 180.0;
    const absLat = Math.abs(lat);

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const lon = u * 360.0 - 180.0;

      let continentField = 0.0;
      for (let i = 0; i < CONTINENT_BLOBS.length; i++) {
        const b = CONTINENT_BLOBS[i];
        let dLon = lon - b.lon;
        if (dLon > 180) dLon -= 360;
        if (dLon < -180) dLon += 360;
        const dx = dLon / b.rx;
        const dy = (lat - b.lat) / b.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 4.2) {
          continentField += b.weight * Math.exp(-d2 * 1.18);
        }
      }

      for (let i = 0; i < SEA_CARVES.length; i++) {
        const c = SEA_CARVES[i];
        let dLon = lon - c.lon;
        if (dLon > 180) dLon -= 360;
        if (dLon < -180) dLon += 360;
        const dx = dLon / c.rx;
        const dy = (lat - c.lat) / c.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 3.6) {
          continentField -= c.weight * Math.exp(-d2 * 1.38);
        }
      }

      // Smooth continuous continent height field centered at sea level = 0.480 (122/255)
      // Eliminates bilinear coastline stair-stepping when zoomed into Europe from ISS!
      const coastFbm = fbmPlanet(u, v, 10, 5, 4, 709);
      const fineCoast = fbmPlanet(u, v, 28, 14, 3, 1031);
      const ridgeFbm = fbmPlanet(u, v, 20, 10, 3, 919);
      const rawElev =
        continentField + (coastFbm - 0.5) * 0.42 + (fineCoast - 0.5) * 0.14 + (ridgeFbm - 0.5) * 0.10;
      const seaLevel = 0.465;
      const isLand = rawElev > seaLevel;
      const relH = rawElev - seaLevel;
      const elevByte = clamp01(0.48 + relH * 0.68 + (isLand ? Math.pow(ridgeFbm, 2.2) * 0.14 : 0.0));

      const desertBelt = Math.exp(-Math.pow((absLat - 23.0) / 11.5, 2)) * smoothstep(-18, 52, lon);
      const polarIce = smoothstep(67.5, 80.0, absLat + (coastFbm - 0.5) * 8.0);
      const biomeVal = clamp01(0.16 + desertBelt * 0.65 + polarIce * 0.85 + (fineCoast - 0.5) * 0.22);

      // Smooth continuous metropolitan population density envelope (sub-pixel pinpoint stars rendered in fragment GLSL!)
      let metroEnv = 0.0;
      if (isLand) {
        for (let i = 0; i < CITY_CLUSTERS.length; i++) {
          const ct = CITY_CLUSTERS[i];
          let dLon = lon - ct.lon;
          if (dLon > 180) dLon -= 360;
          if (dLon < -180) dLon += 360;
          const dist = Math.hypot(dLon, (lat - ct.lat) * 1.25);
          if (dist < ct.radius * 3.0) {
            const core = Math.exp(-Math.pow(dist / ct.radius, 1.75)) * ct.power;
            const halo = Math.exp(-Math.pow(dist / (ct.radius * 2.2), 1.35)) * ct.power * 0.38;
            metroEnv = Math.max(metroEnv, core + halo);
          }
        }
      }
      const cityGlow = clamp01(metroEnv);

      const shelfVal = isLand ? 0.0 : smoothstep(0.26, seaLevel, rawElev);

      const idx = (y * width + x) * 4;
      data[idx] = Math.round(elevByte * 255);
      data[idx + 1] = Math.round(biomeVal * 255);
      data[idx + 2] = Math.round(cityGlow * 255);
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
// 2. PlanetaryAtmosphereLimbGLSL (Calibrated HDR, Crisp Relief, Pinpoint Cities,
//    2-3 Octave Clouds & Dramatic Cat-3 Tropical Cyclone Eye-Wall)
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
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDirection);
    vec3 localN = normalize(vLocalDir);

    vec4 earth = texture2D(uEarthData, vUv);
    float elev = earth.r;
    float biome = earth.g;
    float cityMask = earth.b;
    float shelf = earth.a;

    // Sub-pixel procedural coastline & mountain micro-relief (ZERO blocky texels from ISS!)
    float coastFbm = fbmCloud(vUv * vec2(58.0, 29.0));
    float microElev = elev + (coastFbm - 0.5) * 0.068;
    float landMask = smoothstep(0.474, 0.489, microElev);
    float coastRim = smoothstep(0.440, 0.480, microElev) * (1.0 - landMask);
    float mountainMask = smoothstep(0.66, 0.88, microElev);

    // Baked elevation gradient + fractal relief for crisp orbital mountain hillshade
    float elevDx = texture2D(uEarthData, vUv + vec2(0.0020, 0.0)).r - elev;
    float elevDy = texture2D(uEarthData, vUv + vec2(0.0, 0.0040)).r - elev;
    float landTex = fbmCloud(vUv * vec2(96.0, 48.0));

    // Rich NASA Blue Marble orbital palette (deep Atlantic navy, North Sea turquoise shelf,
    // forested emerald Europe, Alpine relief, golden Sahara)
    vec3 deepOcean = vec3(0.009, 0.044, 0.128);
    vec3 midOcean = vec3(0.018, 0.092, 0.218);
    vec3 shallowShelf = vec3(0.042, 0.240, 0.335);
    vec3 oceanCol = mix(deepOcean, midOcean, smoothstep(0.10, 0.46, elev));
    oceanCol = mix(oceanCol, shallowShelf, clamp(shelf * 0.55 + coastRim * 0.72, 0.0, 0.88));

    vec3 lushLand = vec3(0.064, 0.155, 0.088);
    vec3 highlandLand = vec3(0.195, 0.185, 0.128);
    vec3 desertLand = vec3(0.45, 0.34, 0.21);
    vec3 polarSnow = vec3(0.76, 0.83, 0.90);
    vec3 landCol = mix(lushLand, highlandLand, smoothstep(0.22, 0.56, biome + (landTex - 0.5) * 0.16));
    landCol = mix(landCol, desertLand, smoothstep(0.55, 0.80, biome));
    landCol = mix(landCol, polarSnow, max(smoothstep(0.84, 0.95, biome), mountainMask * 0.65));
    // Crisp orbital mountain & terrain texture modulation
    float reliefShade = clamp(0.86 + landTex * 0.28 + (elevDx * 6.5 - elevDy * 4.2) * landMask, 0.66, 1.32);
    landCol *= reliefShade;

    vec3 surfaceAlbedo = mix(oceanCol, landCol, landMask);

    // Solar terminator scattering (warm crimson-amber band right along NdotL ~ 0)
    float NdotL = dot(N, L);
    float dayFactor = smoothstep(-0.10, 0.24, NdotL);
    float diffuse = max(NdotL, 0.0);
    float terminatorBand = exp(-pow((NdotL - 0.02) / 0.15, 2.0));
    vec3 sunsetTint = vec3(0.95, 0.42, 0.12);
    vec3 sunTint = mix(vec3(0.96, 0.93, 0.88), vec3(1.0, 0.58, 0.26), terminatorBand * 0.82);

    vec3 litSurface = surfaceAlbedo * (sunTint * (diffuse * 1.05) + vec3(0.022, 0.042, 0.090) * (0.28 + 0.72 * dayFactor));
    litSurface += surfaceAlbedo * sunsetTint * terminatorBand * 0.20;

    // Controlled GGX solar ocean glint (silky specular shimmer, zero whiteout!)
    float oceanMask = 1.0 - landMask;
    float specTight = ggxSpec(N, V, L, 0.14);
    float specBroad = ggxSpec(N, V, L, 0.32);
    vec3 oceanGlint = mix(vec3(0.90, 0.88, 0.82), vec3(1.0, 0.64, 0.28), terminatorBand) *
      (specTight * 0.22 + specBroad * 0.14) * oceanMask * smoothstep(0.0, 0.28, NdotL);
    litSurface += oceanGlint;

    // NASA Black Marble sub-pixel sparkling golden city lights & arterial highway web (ZERO blocky pixels!)
    float nightMask = smoothstep(0.14, -0.10, NdotL);
    if (nightMask > 0.01 && cityMask > 0.02 && landMask > 0.30) {
      vec2 pGrid1 = vUv * vec2(440.0, 220.0);
      vec2 gId1 = floor(pGrid1);
      vec2 gUv1 = fract(pGrid1) - 0.5;
      vec2 jit1 = vec2(hash21(gId1), hash21(gId1 + 17.3)) * 0.62 - 0.31;
      float spark1 = smoothstep(0.24, 0.02, length(gUv1 - jit1)) * step(0.38, hash21(gId1 + 41.7));

      vec2 pGrid2 = vUv * vec2(880.0, 440.0);
      vec2 gId2 = floor(pGrid2);
      vec2 gUv2 = fract(pGrid2) - 0.5;
      vec2 jit2 = vec2(hash21(gId2 + 9.1), hash21(gId2 + 53.2)) * 0.60 - 0.30;
      float spark2 = smoothstep(0.22, 0.02, length(gUv2 - jit2)) * step(0.52, hash21(gId2 + 83.1));

      float web = 1.0 - abs(vnoise(vUv * vec2(150.0, 75.0)) * 2.0 - 1.0);
      float roadFilament = pow(clamp(web, 0.0, 1.0), 11.0) * smoothstep(0.15, 0.70, cityMask);
      float coreHub = pow(cityMask, 3.0) * 0.52;

      float env = smoothstep(0.03, 0.52, cityMask) * landMask;
      float cityIntensity = (spark1 * 1.15 + spark2 * 0.88 + roadFilament * 0.72 + coreHub) * env;
      vec3 cityGold = mix(vec3(1.0, 0.56, 0.14), vec3(1.0, 0.92, 0.68), clamp(spark1 * 0.85 + coreHub, 0.0, 1.0));
      litSurface += cityGold * cityIntensity * nightMask * uCityLightsStrength * 1.55;
    }

    // Global 3-octave wispy weather clouds + rotating Category-3+ Tropical Cyclone spiral eye-wall
    vec2 cloudCoord = vec2(vUv.x * 16.0 + uTime * 0.010, vUv.y * 8.0);
    float globalCloud = fbmCloud(cloudCoord);
    float swirlBands = fbmCloud(cloudCoord * 1.95 - vec2(uTime * 0.014, 0.0));
    float cloudDensity = smoothstep(0.54, 0.84, globalCloud * 0.62 + swirlBands * 0.38) * uCloudOpacity;

    // Geodesic tangent frame centered on uCycloneDir for authentic spherical logarithmic spiral
    vec3 cDir = normalize(uCycloneDir);
    vec3 cUp = abs(cDir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 cEast = normalize(cross(cUp, cDir));
    vec3 cNorth = cross(cDir, cEast);

    vec3 diffVec = localN - cDir * dot(localN, cDir);
    float angDist = acos(clamp(dot(localN, cDir), -1.0, 1.0));
    float cycR = angDist / max(uCycloneRadius, 0.02);

    float cycloneCloud = 0.0;
    float cycloneEyeRim = 0.0;
    if (cycR < 2.4 && uCycloneIntensity > 0.02) {
      float tx = dot(diffVec, cEast);
      float ty = dot(diffVec, cNorth);
      float theta = atan(ty, tx);
      float spiralPhase = theta * 3.0 + uHemisphereSign * (6.8 * log(max(cycR, 0.06)) - uTime * (1.2 + uCycloneIntensity * 1.4));
      float arms = pow(0.5 + 0.5 * sin(spiralPhase), 1.35);
      float armTex = fbmCloud(vec2(cycR * 4.2, theta * 2.0 + uTime * 0.12));
      float eyeWall = smoothstep(0.11, 0.25, cycR) * (1.0 - smoothstep(0.45, 2.25, cycR));
      float innerRing = exp(-pow((cycR - 0.24) / 0.09, 2.0));
      cycloneCloud = clamp((eyeWall * (0.35 + 0.65 * arms) * (0.55 + 0.50 * armTex) + innerRing * 0.72) * uCycloneIntensity, 0.0, 0.90);
      // Crisp dark calm eye clearing revealing deep Atlantic ocean beneath
      float eyeClear = smoothstep(0.08, 0.19, cycR);
      cycloneCloud *= eyeClear;
      cycloneEyeRim = innerRing * uCycloneIntensity;
    }

    float totalCloud = clamp(max(cloudDensity * 0.72, cycloneCloud * 0.92), 0.0, 0.90);
    vec3 cloudDayCol = mix(vec3(0.86, 0.90, 0.96), vec3(0.96, 0.64, 0.36), terminatorBand * 0.85);
    vec3 cloudLit = cloudDayCol * (0.06 + 0.88 * max(NdotL, 0.0)) + sunsetTint * terminatorBand * 0.24;
    // Crisp high-altitude silver-white convective tops on inner eyewall (ZERO cartoon red blob!)
    cloudLit += vec3(0.28, 0.42, 0.52) * cycloneEyeRim * (0.20 + 0.18 * (1.0 - dayFactor));

    vec3 composed = mix(litSurface * (1.0 - totalCloud * 0.28 * dayFactor), cloudLit, totalCloud);

    // Calibrated Rayleigh atmospheric Fresnel limb uplift along Earth's curved horizon
    float NdotV = max(dot(N, V), 0.001);
    float rim = pow(1.0 - NdotV, 3.4);
    float sunLimb = smoothstep(-0.24, 0.48, NdotL);
    vec3 rayleighDay = vec3(0.18, 0.58, 0.98);
    vec3 rayleighGolden = vec3(0.98, 0.52, 0.16);
    vec3 limbColor = mix(rayleighDay, rayleighGolden, terminatorBand * 0.88);
    composed += limbColor * rim * (0.18 + 0.88 * sunLimb);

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
      uSunDirection: { value: new THREE.Vector3(-0.46, 0.34, 0.82).normalize() },
      uCycloneDir: { value: new THREE.Vector3(0.32, 0.46, 0.82).normalize() },
      uCycloneIntensity: { value: 0.85 },
      uCycloneRadius: { value: 0.18 },
      uHemisphereSign: { value: 1.0 },
      uCloudOpacity: { value: 0.62 },
      uCityLightsStrength: { value: 1.25 },
    },
  });
  mat.userData.tvtCustomShader = 'PlanetaryAtmosphereLimbGLSL:surface';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. PlanetaryRayleighLimbGLSL — Tight Razor-Crisp ISS Cobalt-to-Gold Horizon Arc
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
    float terminator = exp(-pow((sunDot - 0.05) / 0.22, 2.0));

    vec3 col = mix(uDayColor, uTerminatorColor, terminator * 0.86);
    float alpha = limbProfile * (0.12 + 0.88 * sunSide + 0.32 * terminator) * uIntensity;

    gl_FragColor = vec4(col * (1.05 + terminator * 0.45), clamp(alpha, 0.0, 0.88));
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
      uSunDirection: { value: new THREE.Vector3(-0.46, 0.34, 0.82).normalize() },
      uDayColor: { value: new THREE.Color(options?.dayColorHex ?? '#0ea5e9') },
      uTerminatorColor: { value: new THREE.Color(options?.terminatorColorHex ?? '#f59e0b') },
      uIntensity: { value: options?.intensity ?? 1.05 },
      uPower: { value: options?.power ?? 3.8 },
    },
  });
  mat.userData.tvtCustomShader = 'PlanetaryAtmosphereLimbGLSL:limb';
  return mat;
}

// ---------------------------------------------------------------------------
// 4. CycloneVortexGLSL — Crisp Barometric Isobars & Spiral Eye-Wall Telemetry
//    (NormalBlending prevents whiteout over sunlit cyclone clouds!)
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

    // Crisp hairline meteorological telemetry rings (RMW amber eyewall + outer cyan isobars)
    float rmwRing = exp(-pow((r - 0.21) / 0.016, 2.0)) * 0.72;
    float isobar1 = exp(-pow((r - 0.52) / 0.012, 2.0)) * 0.42;
    float isobar2 = exp(-pow((r - 0.82) / 0.011, 2.0)) * 0.30;
    float outerFade = (1.0 - smoothstep(0.58, 0.98, r)) * smoothstep(0.14, 0.26, r);
    float spiralCloud = outerFade * (spiral * 0.55 + fineArm * 0.28);

    vec3 cloudCol = mix(vec3(0.76, 0.88, 0.96), vec3(0.95, 0.98, 1.0), spiral);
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
//    ZERO additive whiteout! Clearly visualizes sideways yaw deflection!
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
