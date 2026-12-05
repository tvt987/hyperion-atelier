import * as THREE from "three";
import { MACBETH_PATCHES, srgbEotf } from "../engine/colorScience";

/**
 * 5 Production Custom GLSL Shaders for Prism Color Cinema DI Mastering Suite:
 * 1. OpticalBrdfWipeGLSL        — Single-pass Zero-FBO Curved 4K HDR Wall (ACEScct Log-C Raw vs ACES 2.0 + ASC-CDL + Halation + 35mm Grain)
 * 2. GamutFresnelHullGLSL       — Optical Fresnel crystal volume hulls for 3D OKLab gamut comparison
 * 3. OpticalFilmGateProjectionGLSL — Overhead 35mm/4K laser DI projector volumetric beam cone
 * 4. DarkroomBiasHaloGLSL       — SMPTE RP-166 D65/Tungsten surround bias wall wash
 * 5. ConsoleTrackballGlowGLSL   — Live Lift/Gamma/Gain reactive optical light-pipe collars on grading desk
 */

// ---------------------------------------------------------------------------
// 1. OpticalBrdfWipeGLSL — Single-Pass Zero-FBO ACES 2.0 Mastering Cinema Wall
// ---------------------------------------------------------------------------
export const OPTICAL_BRDF_WIPE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const OPTICAL_BRDF_WIPE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uWipeX;
  uniform float uTime;
  uniform vec3 uCdlSlope;
  uniform vec3 uCdlOffset;
  uniform vec3 uCdlPower;
  uniform float uCdlSat;
  uniform float uHalation;
  uniform float uFilmGrain;
  uniform float uTargetMode; // 0.0 = SDR 100, 1.0 = HDR PQ 1000, 2.0 = HDR PQ 4000
  uniform float uSelectedPatch; // 0..23
  uniform vec3 uMacbethLinear[24];

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
      mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // Exact AMPAS S-2016-001 ACEScct log encoding for RAW left side of wipe bar
  float acescctEncScalar(float x) {
    if (x <= 0.0078125) return 10.54023774 * x + 0.07290553;
    return (log2(x) + 9.72) / 17.52;
  }

  vec3 acescctEncodeVec(vec3 c) {
    return vec3(acescctEncScalar(c.r), acescctEncScalar(c.g), acescctEncScalar(c.b));
  }

  // Exact ACES 2.0 Michaelis-Menten + shadow-toe tone scale matching Python & TS twin
  float aces20ToneScalar(float x, float peakNits, float midNits, float pExp) {
    if (x <= 0.0) return 0.0;
    float toe = 0.003;
    float gMid = 0.18 / (0.18 + toe);
    float sigma = 0.18 * pow((peakNits * gMid) / midNits - 1.0, 1.0 / pExp);
    float xp = pow(x, pExp);
    float sp = pow(sigma, pExp);
    return peakNits * (xp / (xp + sp)) * (x / (x + toe));
  }

  vec3 linearToSrgb(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  // Procedural Hollywood DI Reference Mastering Plate in linear scene-referred sRGB/AP1
  // Includes: nocturnal alpine fjord & studio architecture + sculpted skin-tone portrait bust
  // + HDR tungsten/cyan specular lamps (>4.0 linear) + 24-patch MacBeth ColorChecker strip
  vec3 renderCinemaPlateLinear(vec2 uv, out float hdrGlowMask, out bool isSelectedBorder) {
    hdrGlowMask = 0.0;
    isSelectedBorder = false;

    // Lower 20% strip: Calibrated 24-Patch MacBeth ColorChecker (2 rows x 12 columns)
    if (uv.y < 0.205) {
      vec2 stripUv = vec2(uv.x, uv.y / 0.205);
      // Dark anodized frame around strip
      if (stripUv.y > 0.94 || stripUv.y < 0.05 || stripUv.x < 0.015 || stripUv.x > 0.985) {
        return vec3(0.015, 0.016, 0.018);
      }
      vec2 gridUv = vec2((stripUv.x - 0.015) / 0.97, (stripUv.y - 0.05) / 0.89);
      float colF = floor(clamp(gridUv.x, 0.0, 0.9999) * 12.0);
      float rowF = 1.0 - floor(clamp(gridUv.y, 0.0, 0.9999) * 2.0); // top row = 0..11, bottom = 12..23
      vec2 cellUv = fract(vec2(gridUv.x * 12.0, gridUv.y * 2.0));
      int pIdx = int(rowF * 12.0 + colF);

      // Clean dark bevel gutter between ColorChecker tiles
      float border = step(0.06, cellUv.x) * step(cellUv.x, 0.94) * step(0.09, cellUv.y) * step(cellUv.y, 0.91);
      bool isSel = abs(float(pIdx) - uSelectedPatch) < 0.5;
      if (isSel && border < 0.5) {
        isSelectedBorder = true;
        return vec3(1.6, 1.05, 0.18);
      }
      if (border < 0.5) {
        return vec3(0.018, 0.019, 0.022);
      }

      // Fetch exact linear Macbeth color
      vec3 patchCol = vec3(0.18);
      for (int i = 0; i < 24; i++) {
        if (i == pIdx) {
          patchCol = uMacbethLinear[i];
          break;
        }
      }
      // Subtle matte ColorChecker paper vignette inside each tile
      float vgn = 0.96 + 0.04 * (1.0 - length(cellUv - 0.5) * 1.1);
      return patchCol * vgn;
    }

    // Upper 79.5% frame: High-Dynamic-Range Cinema Mastering Plate (2.39:1 feel)
    vec2 fuv = vec2(uv.x, (uv.y - 0.205) / 0.795);

    // 1. Nocturnal Nordic/Alpine Twilight-Cyan Atmospheric Backdrop (ZERO orange sunset monoculture!)
    float skyT = clamp((fuv.y - 0.28) / 0.72, 0.0, 1.0);
    vec3 skyDeep = vec3(0.018, 0.038, 0.088);
    vec3 skyMid  = vec3(0.045, 0.115, 0.205);
    vec3 skyHor  = vec3(0.145, 0.245, 0.315);
    vec3 col = mix(skyHor, mix(skyMid, skyDeep, pow(skyT, 0.85)), smoothstep(0.0, 0.78, skyT));

    // Soft atmospheric cloud wisps
    float cl = vnoise(vec2(fuv.x * 5.2 + uTime * 0.012, fuv.y * 8.5)) * 0.65
             + vnoise(vec2(fuv.x * 11.4 - uTime * 0.008, fuv.y * 16.0)) * 0.35;
    col += vec3(0.08, 0.14, 0.20) * smoothstep(0.45, 0.85, cl) * smoothstep(0.25, 0.65, fuv.y) * 0.65;

    // Distant sculpted alpine ridge silhouette
    float ridge1 = 0.38 + 0.11 * sin(fuv.x * 4.4 + 0.6) + 0.055 * sin(fuv.x * 10.2 - 1.1) + 0.02 * vnoise(vec2(fuv.x * 18.0, 2.0));
    if (fuv.y < ridge1) {
      float ridgeShade = clamp((ridge1 - fuv.y) * 5.5, 0.0, 1.0);
      vec3 rock = mix(vec3(0.045, 0.068, 0.095), vec3(0.022, 0.032, 0.048), ridgeShade);
      // Snow peak highlight along top edge
      float snow = smoothstep(0.04, 0.0, ridge1 - fuv.y) * smoothstep(0.42, 0.52, ridge1);
      col = mix(rock, vec3(0.55, 0.64, 0.74), snow * 0.72);
    }

    // Reflective calm nocturnal fjord water plane below horizon (y < 0.30) — smooth horizontal ripples (zero checkerboard!)
    if (fuv.y < 0.30) {
      float depth = clamp((0.30 - fuv.y) / 0.30, 0.0, 1.0);
      float w1 = sin(fuv.y * 140.0 - uTime * 1.15 + vnoise(vec2(fuv.x * 16.0, fuv.y * 28.0)) * 3.5);
      float w2 = sin(fuv.y * 240.0 + uTime * 0.85 + fuv.x * 6.0);
      float shimmer = 0.55 + 0.30 * w1 + 0.15 * w2;
      col = mix(vec3(0.042, 0.088, 0.135), vec3(0.011, 0.020, 0.034), pow(depth, 0.78));
      col += vec3(0.016, 0.035, 0.056) * shimmer * (1.0 - depth * 0.7);
      // Soft vertical specular reflection columns from practical architectural lights
      float streakWarm = exp(-pow((fuv.x - 0.19) * 16.0, 2.0)) * (0.55 + 0.45 * shimmer);
      float streakCyan = exp(-pow((fuv.x - 0.80) * 14.0, 2.0)) * (0.55 + 0.45 * shimmer);
      col += vec3(1.10, 0.58, 0.16) * streakWarm * (1.0 - depth * 0.42) * 0.65;
      col += vec3(0.16, 0.72, 1.05) * streakCyan * (1.0 - depth * 0.42) * 0.58;
    }

    // 2. Architectural Modernist Waterfront Pavilion (left wing) with warm 3200K tungsten glazing
    if (fuv.x > 0.06 && fuv.x < 0.29 && fuv.y > 0.295 && fuv.y < 0.51) {
      vec2 bUv = vec2((fuv.x - 0.06) / 0.23, (fuv.y - 0.295) / 0.215);
      col = vec3(0.028, 0.032, 0.038);
      float winMask = step(0.10, bUv.x) * step(bUv.x, 0.90) * step(0.16, bUv.y) * step(bUv.y, 0.80);
      float mullion = step(0.07, fract(bUv.x * 4.0)) * step(0.11, fract(bUv.y * 2.0));
      if (winMask * mullion > 0.5) {
        vec3 warmGlow = mix(vec3(1.35, 0.72, 0.24), vec3(2.95, 1.72, 0.68), bUv.y);
        col = warmGlow;
        hdrGlowMask = max(hdrGlowMask, 0.9);
      }
    }

    // 3. Hollywood DI / VFX Lookdev Calibration Rail + Trio (Chrome HDR Ball, 18% Gray Ball, Cinema Skin-Tone Ball)
    // Sleek dark anodized calibration shelf rail grounding the 3 spheres
    if (fuv.x > 0.30 && fuv.x < 0.72 && fuv.y > 0.14 && fuv.y < 0.21) {
      float shelfGrad = clamp((fuv.y - 0.14) / 0.07, 0.0, 1.0);
      col = mix(vec3(0.018, 0.020, 0.024), vec3(0.065, 0.070, 0.080), shelfGrad);
      // Subtle top bevel gleam
      if (fuv.y > 0.198) col += vec3(0.16, 0.17, 0.19);
    }

    // Sphere evaluator helper (aspect-corrected 16:9 UV space)
    vec3 keyDir = normalize(vec3(-0.62, 0.48, 0.62)); // Warm 3600K cinema key
    vec3 rimDir = normalize(vec3(0.76, 0.34, 0.55));  // Cool cyan-D65 rim
    vec3 viewDir = vec3(0.0, 0.0, 1.0);

    // Sphere A (Left-Center): Chrome HDR Mirror Reference Ball (reflects sky, tungsten key, cyan rim)
    vec2 pChrome = (fuv - vec2(0.39, 0.355)) * vec2(1.77, 1.0);
    float dChrome = length(pChrome);
    if (dChrome < 0.145) {
      vec2 np = pChrome / 0.145;
      vec3 N = normalize(vec3(np.x, np.y, sqrt(max(0.005, 1.0 - dot(np, np)))));
      vec3 R = reflect(-viewDir, N);
      vec3 envRefl = R.y >= 0.0
        ? mix(vec3(0.14, 0.24, 0.34), vec3(0.02, 0.045, 0.11), pow(clamp(R.y, 0.0, 1.0), 0.6))
        : mix(vec3(0.06, 0.07, 0.09), vec3(0.015, 0.018, 0.024), pow(clamp(-R.y, 0.0, 1.0), 0.5));
      float specWarm = pow(max(dot(R, keyDir), 0.0), 28.0);
      float specCyan = pow(max(dot(R, rimDir), 0.0), 24.0);
      float horizonStrip = exp(-abs(R.y) * 14.0);
      col = envRefl * 0.95 + vec3(0.35, 0.45, 0.58) * horizonStrip * 0.45;
      col += vec3(5.2, 3.1, 1.3) * specWarm + vec3(0.55, 2.8, 4.4) * specCyan;
      hdrGlowMask = max(hdrGlowMask, specWarm * 1.4);
    }

    // Sphere B (Center): Calibrated Cinema Skin-Tone Porcelain Lookdev Sphere (warm key + subsurface scatter + cyan rim)
    vec2 pSkin = (fuv - vec2(0.51, 0.38)) * vec2(1.77, 1.0);
    float dSkin = length(pSkin);
    if (dSkin < 0.17) {
      vec2 np = pSkin / 0.17;
      vec3 N = normalize(vec3(np.x, np.y, sqrt(max(0.005, 1.0 - dot(np, np)))));
      float ndlKey = max(dot(N, keyDir), 0.0);
      float ndlRim = pow(max(dot(N, rimDir), 0.0), 2.8);
      float fres = pow(1.0 - max(N.z, 0.0), 3.2);
      vec3 H = normalize(keyDir + viewDir);
      float spec = pow(max(dot(N, H), 0.0), 26.0) * 0.38;
      vec3 skinAlbedo = vec3(0.49, 0.285, 0.195);
      float sss = smoothstep(0.0, 0.42, ndlKey) * (1.0 - smoothstep(0.32, 0.85, ndlKey));
      col = skinAlbedo * (0.09 + ndlKey * vec3(1.52, 1.24, 1.02));
      col += vec3(0.28, 0.085, 0.038) * sss;
      col += vec3(1.35, 1.05, 0.78) * spec;
      col += vec3(0.16, 0.68, 1.02) * (ndlRim * 0.58 + fres * 0.34);
    }

    // Sphere C (Right-Center): Calibrated Matte 18% Middle-Gray Diffuse Reference Ball
    vec2 pGray = (fuv - vec2(0.63, 0.355)) * vec2(1.77, 1.0);
    float dGray = length(pGray);
    if (dGray < 0.145) {
      vec2 np = pGray / 0.145;
      vec3 N = normalize(vec3(np.x, np.y, sqrt(max(0.005, 1.0 - dot(np, np)))));
      float ndlKey = max(dot(N, keyDir), 0.0);
      float ndlRim = pow(max(dot(N, rimDir), 0.0), 2.2);
      vec3 grayAlbedo = vec3(0.18, 0.18, 0.18);
      col = grayAlbedo * (0.14 + ndlKey * vec3(1.48, 1.32, 1.15));
      col += vec3(0.12, 0.48, 0.72) * ndlRim * 0.36;
    }

    // 4. Calibrated HDR Practical Specular Lamps (Tungsten Amber Left + Cyan Neon Right, >4.5 linear!)
    float dLampWarm = length((fuv - vec2(0.19, 0.66)) * vec2(1.77, 1.0));
    float dLampCyan = length((fuv - vec2(0.81, 0.62)) * vec2(1.77, 1.0));
    float dLampSpec = length((fuv - vec2(0.74, 0.75)) * vec2(1.77, 1.0));

    float warmCore = exp(-dLampWarm * dLampWarm * 220.0);
    float warmHalo = exp(-dLampWarm * 11.0);
    float cyanCore = exp(-dLampCyan * dLampCyan * 200.0);
    float cyanHalo = exp(-dLampCyan * 10.0);
    float specCore = exp(-dLampSpec * dLampSpec * 320.0);

    col += vec3(5.6, 3.1, 0.95) * warmCore + vec3(0.82, 0.34, 0.08) * warmHalo * 0.46;
    col += vec3(0.85, 3.6, 5.2) * cyanCore + vec3(0.07, 0.44, 0.74) * cyanHalo * 0.42;
    col += vec3(4.2, 4.1, 4.0) * specCore;

    hdrGlowMask = max(hdrGlowMask, clamp(warmHalo * 1.1 + warmCore * 2.0 + specCore, 0.0, 2.0));

    // 5. Subtle 18% Middle-Gray Reference Step-Wedge Strip on top-right corner
    if (fuv.x > 0.72 && fuv.x < 0.96 && fuv.y > 0.86 && fuv.y < 0.94) {
      float stepIdx = floor(((fuv.x - 0.72) / 0.24) * 6.0);
      float evVal = -2.0 + stepIdx * 1.0; // -2, -1, 0 (0.18), +1, +2, +3 EV
      col = vec3(0.18 * pow(2.0, evVal));
    }

    return max(col, vec3(0.0));
  }

  void main() {
    float hdrGlowMask = 0.0;
    bool isSelectedBorder = false;
    vec3 linSrgb = renderCinemaPlateLinear(vUv, hdrGlowMask, isSelectedBorder);

    // Exact sRGB linear -> ACEScg (AP1 D60 Bradford adapted) 3x3 matrix
    mat3 mSrgbToAces = mat3(
      0.613097, 0.070194, 0.020616,
      0.339523, 0.916354, 0.109570,
      0.047379, 0.013452, 0.869815
    );
    // Exact ACEScg (AP1 D60) -> sRGB linear (D65 Bradford adapted) 3x3 matrix
    mat3 mAcesToSrgb = mat3(
      1.705051, -0.130256, -0.024003,
      -0.621792, 1.140805, -0.128969,
      -0.083259, -0.010548, 1.152972
    );

    vec3 acesIn = max(mSrgbToAces * linSrgb, vec3(0.0));

    // LEFT OF WIPE: Flat ACEScct Log-C Raw Negative (ungraded camera latitude)
    vec3 logRaw = clamp(acescctEncodeVec(acesIn), 0.0, 1.0);
    // Subtle flat studio log viewing lift so RAW clearly contrasts against graded right side
    vec3 rawDisplay = mix(vec3(0.11, 0.115, 0.12), logRaw, 0.92);

    // RIGHT OF WIPE: Live GPU ASC-CDL 1.2 + Halation + ACES 2.0 Tone Scale + 35mm Grain
    vec3 cdl = max(acesIn * uCdlSlope + uCdlOffset, vec3(0.0));
    float pivot = 0.18;
    cdl = vec3(
      cdl.r > 0.0 ? pivot * pow(cdl.r / pivot, uCdlPower.r) : 0.0,
      cdl.g > 0.0 ? pivot * pow(cdl.g / pivot, uCdlPower.g) : 0.0,
      cdl.b > 0.0 ? pivot * pow(cdl.b / pivot, uCdlPower.b) : 0.0
    );
    float ap1Luma = dot(cdl, vec3(0.2722287, 0.6740818, 0.0536895));
    cdl = max(vec3(ap1Luma) + uCdlSat * (cdl - vec3(ap1Luma)), vec3(0.0));

    // Physically inspired 35mm red-amber halation scatter around bright HDR emitters
    if (uHalation > 0.001 && hdrGlowMask > 0.01) {
      cdl += vec3(0.85, 0.19, 0.03) * hdrGlowMask * uHalation * 0.42;
    }

    // ACES 2.0 path-to-white chroma compression
    float l2 = dot(cdl, vec3(0.2722287, 0.6740818, 0.0536895));
    float desatStr = uTargetMode < 0.5 ? 0.18 : 0.10;
    float dmix = (l2 / (l2 + 3.5)) * desatStr;
    cdl = mix(cdl, vec3(l2), dmix);

    float peakNits = uTargetMode < 0.5 ? 100.0 : (uTargetMode < 1.5 ? 1000.0 : 4000.0);
    float midNits  = uTargetMode < 0.5 ? 18.0  : (uTargetMode < 1.5 ? 20.0   : 22.0);
    float pExp     = uTargetMode < 0.5 ? 1.25  : (uTargetMode < 1.5 ? 1.18   : 1.15);
    float normDiv  = uTargetMode < 0.5 ? 100.0 : (uTargetMode < 1.5 ? 200.0  : 260.0);

    vec3 toneNits = vec3(
      aces20ToneScalar(cdl.r, peakNits, midNits, pExp),
      aces20ToneScalar(cdl.g, peakNits, midNits, pExp),
      aces20ToneScalar(cdl.b, peakNits, midNits, pExp)
    );
    vec3 dispLin = clamp(mAcesToSrgb * (toneNits / normDiv), 0.0, 1.0);
    vec3 gradedDisplay = linearToSrgb(dispLin);

    // Subtle 35mm monochromatic optical silver-halide film grain
    if (uFilmGrain > 0.001) {
      float g = (hash12(floor(vUv * vec2(720.0, 405.0)) + floor(uTime * 12.0)) - 0.5) * uFilmGrain * 0.085;
      gradedDisplay = clamp(gradedDisplay + vec3(g), 0.0, 1.0);
    }

    // Single-Pass Zero-FBO Wipe Bar evaluation: left = Log-C Raw, right = ACES 2.0 Graded
    float wipeMask = step(uWipeX, vUv.x);
    vec3 finalCol = mix(rawDisplay, gradedDisplay, wipeMask);

    // Highlight selected ColorChecker patch border crisply regardless of wipe side
    if (isSelectedBorder) {
      finalCol = vec3(0.98, 0.68, 0.14);
    }

    // Crisp 2px Kodak-Amber Wipe Hairline + Diamond Center Grip
    float distWipe = abs(vUv.x - uWipeX);
    float divider = 1.0 - smoothstep(0.0015, 0.0032, distWipe);
    float gripDist = abs(vUv.x - uWipeX) * 1.77 + abs(vUv.y - 0.58);
    float gripOuter = 1.0 - smoothstep(0.022, 0.027, gripDist);
    float gripInner = 1.0 - smoothstep(0.011, 0.015, gripDist);

    finalCol = mix(finalCol, vec3(0.96, 0.64, 0.12), divider * 0.95);
    finalCol = mix(finalCol, vec3(0.96, 0.64, 0.12), gripOuter * 0.95);
    finalCol = mix(finalCol, vec3(0.09, 0.09, 0.11), gripInner * 0.9);

    // Subtle anti-reflective matte 4K OLED reference screen glass sheen
    float fresnel = pow(1.0 - max(dot(normalize(vNormalView), normalize(vViewDir)), 0.0), 4.0);
    finalCol += vec3(0.06, 0.07, 0.085) * fresnel;

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export function createCinemaWallWipeMaterial(): THREE.ShaderMaterial {
  const macbethLinear = MACBETH_PATCHES.map(
    ([, srgb]) => new THREE.Vector3(srgbEotf(srgb[0]), srgbEotf(srgb[1]), srgbEotf(srgb[2])),
  );

  const mat = new THREE.ShaderMaterial({
    vertexShader: OPTICAL_BRDF_WIPE_VERTEX_SHADER,
    fragmentShader: OPTICAL_BRDF_WIPE_FRAGMENT_SHADER,
    uniforms: {
      uWipeX: { value: 0.44 },
      uTime: { value: 0 },
      uCdlSlope: { value: new THREE.Vector3(1.08, 1.01, 0.92) },
      uCdlOffset: { value: new THREE.Vector3(-0.005, 0.0, 0.005) },
      uCdlPower: { value: new THREE.Vector3(1.06, 1.1, 1.14) },
      uCdlSat: { value: 1.14 },
      uHalation: { value: 0.35 },
      uFilmGrain: { value: 0.22 },
      uTargetMode: { value: 0.0 },
      uSelectedPatch: { value: 1.0 },
      uMacbethLinear: { value: macbethLinear },
    },
    toneMapped: false,
  });
  mat.userData.tvtCustomShader = "OpticalBrdfWipeGLSL";
  return mat;
}

// ---------------------------------------------------------------------------
// 2. GamutFresnelHullGLSL — Translucent Optical Glass OKLab Gamut Volume Hulls
// ---------------------------------------------------------------------------
export const GAMUT_FRESNEL_VERTEX_SHADER = /* glsl */ `
  attribute vec3 color;
  varying vec3 vColor;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying float vLocalY;

  void main() {
    vColor = color;
    vLocalY = position.y;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const GAMUT_FRESNEL_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform vec3 uAccentColor;
  uniform float uOpacity;
  uniform float uRimPower;
  uniform float uHighlight;

  varying vec3 vColor;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying float vLocalY;

  void main() {
    vec3 N = normalize(vNormalView);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(vViewDir);
    float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, uRimPower);

    // Soft perceptual spectral tint blended with space accent rim
    vec3 glassCol = mix(vColor * 0.72 + uAccentColor * 0.28, uAccentColor * 1.25, fresnel * 0.78);
    // Subtle luminance latitude band cue
    float latLine = smoothstep(0.96, 0.995, abs(sin(vLocalY * 7.5)));
    glassCol += uAccentColor * latLine * 0.16;

    float alpha = clamp(uOpacity * (0.28 + 0.95 * fresnel + uHighlight * 0.25), 0.02, 0.62);
    gl_FragColor = vec4(glassCol, alpha);
  }
`;

export function createGamutFresnelHullMaterial(
  accentHex: string,
  opacity: number,
  rimPower = 2.4,
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: GAMUT_FRESNEL_VERTEX_SHADER,
    fragmentShader: GAMUT_FRESNEL_FRAGMENT_SHADER,
    uniforms: {
      uAccentColor: { value: new THREE.Color(accentHex) },
      uOpacity: { value: opacity },
      uRimPower: { value: rimPower },
      uHighlight: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  mat.userData.tvtCustomShader = "GamutFresnelHullGLSL";
  return mat;
}

// ---------------------------------------------------------------------------
// 3. OpticalFilmGateProjectionGLSL — Ceiling DI Projector Light Cone Beam
// ---------------------------------------------------------------------------
export const PROJECTOR_BEAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const PROJECTOR_BEAM_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform vec3 uBeamColor;
  uniform float uIntensity;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    // vUv.y = 1 near projector lens aperture, 0 at cinema screen wall
    float axial = pow(clamp(vUv.y, 0.0, 1.0), 1.45) * smoothstep(0.0, 0.22, vUv.y);
    float edgeSoft = pow(clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0), 1.5);
    float dust = 0.88 + 0.12 * sin(vUv.y * 28.0 - uTime * 0.9 + vUv.x * 18.0);
    float alpha = clamp(axial * edgeSoft * uIntensity * dust, 0.0, 0.24);
    gl_FragColor = vec4(uBeamColor, alpha);
  }
`;

export function createProjectorBeamMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: PROJECTOR_BEAM_VERTEX_SHADER,
    fragmentShader: PROJECTOR_BEAM_FRAGMENT_SHADER,
    uniforms: {
      uBeamColor: { value: new THREE.Color("#b8d9ff") },
      uIntensity: { value: 0.14 },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  mat.userData.tvtCustomShader = "OpticalFilmGateProjectionGLSL";
  return mat;
}

// ---------------------------------------------------------------------------
// 4. DarkroomBiasHaloGLSL — SMPTE RP-166 D65 / Tungsten Wall-Wash Surround Bias
// ---------------------------------------------------------------------------
export const BIAS_HALO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const BIAS_HALO_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform vec3 uBiasColor;
  uniform float uIntensity;

  varying vec2 vUv;

  float dither(vec2 p) {
    return (fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  }

  void main() {
    vec2 c = (vUv - 0.5) * vec2(2.0, 2.0);
    float d = length(c * vec2(0.95, 1.15));
    float halo = exp(-d * d * 2.15) * (1.0 - smoothstep(0.68, 1.02, d));
    vec3 col = uBiasColor * halo * uIntensity + dither(vUv * 512.0);
    float alpha = clamp(halo * 0.58, 0.0, 0.65);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createDarkroomBiasHaloMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: BIAS_HALO_VERTEX_SHADER,
    fragmentShader: BIAS_HALO_FRAGMENT_SHADER,
    uniforms: {
      uBiasColor: { value: new THREE.Color("#b8c8dc") },
      uIntensity: { value: 0.55 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  mat.userData.tvtCustomShader = "DarkroomBiasHaloGLSL";
  return mat;
}

// ---------------------------------------------------------------------------
// 5. ConsoleTrackballGlowGLSL — Live Lift / Gamma / Gain Optical Ring Collar
// ---------------------------------------------------------------------------
export const TRACKBALL_RING_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const TRACKBALL_RING_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform vec3 uRingColor;
  uniform float uGlowStrength;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
    float rim = pow(1.0 - ndotv, 1.6);
    float tick = 0.85 + 0.15 * sin(vUv.x * 6.2831853 * 24.0);
    vec3 col = uRingColor * (0.55 + 0.85 * rim) * tick * uGlowStrength;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createTrackballRingMaterial(hexColor: string): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: TRACKBALL_RING_VERTEX_SHADER,
    fragmentShader: TRACKBALL_RING_FRAGMENT_SHADER,
    uniforms: {
      uRingColor: { value: new THREE.Color(hexColor) },
      uGlowStrength: { value: 1.15 },
    },
  });
  mat.userData.tvtCustomShader = "ConsoleTrackballGlowGLSL";
  return mat;
}
