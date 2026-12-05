/**
 * Exact 1:1 TypeScript Color Science Twin matching Python FastAPI backend (app/color_engine.py).
 *
 * Implements:
 * - Closed-form 3x3 primary matrices for sRGB/Rec.709, Display P3, Rec.2020, and ACEScg (AP1)
 * - Bradford D60 <-> D65 Chromatic Adaptation Transform
 * - CIE XYZ <-> CIE xyY, Bjorn Ottosson OKLab / OKLCh, and CIE L*a*b* (D65)
 * - Exact Sharma/Wu/Dalal (2005) ISO/CIE CIEDE2000 perceptual color difference
 * - 24 MacBeth ColorChecker Classic patches (D65 reference)
 * - ACES 2.0 monotonic S-curve tone mapping (SDR 100 / HDR PQ 1000 / HDR PQ 4000)
 * - SMPTE ST 2084 PQ OETF / EOTF & sRGB OETF / EOTF
 * - Lift/Gamma/Gain + ASC-CDL grading, 9x9x9 LUT lattice deformation, RGB Parade / Waveform scopes
 * - Iridas 33x33x33 (35,937 entries) / 17x17x17 .cube 3D LUT & ASC-CDL v1.2 XML exporter
 */

export type ColorSpaceId = "sRGB" | "DisplayP3" | "Rec2020" | "ACEScg";
export type TargetDisplayId = "SDR_100" | "HDR_PQ_1000" | "HDR_PQ_4000";
export type Vec3 = readonly [number, number, number];
export type Mat3 = readonly [Vec3, Vec3, Vec3];

export interface GradeParameters {
  exposureEv: number;
  temperatureK: number;
  tint: number;
  lift: [number, number, number];
  gamma: [number, number, number];
  gain: [number, number, number];
  saturation: number;
  contrast: number;
  workingSpace: ColorSpaceId;
  targetDisplay: TargetDisplayId;
}

export interface LookPreset {
  id: string;
  labelEn: string;
  labelVi: string;
  grade: GradeParameters;
}

export interface SpaceProjection {
  space: ColorSpaceId;
  linearRgb: [number, number, number];
  encodedRgb: [number, number, number];
  inGamut: boolean;
  gamutMargin: number;
}

export interface TransformColorResult {
  sourceSpace: ColorSpaceId;
  targetSpace: ColorSpaceId;
  bradfordAdapted: boolean;
  xyzD65: [number, number, number];
  xyzD60: [number, number, number];
  cieXyY: [number, number, number];
  oklab: [number, number, number];
  oklch: [number, number, number];
  cielabD65: [number, number, number];
  targetLinearRgb: [number, number, number];
  targetEncodedRgb: [number, number, number];
  targetInGamut: boolean;
  projections: SpaceProjection[];
}

export interface GamutSpaceMetrics {
  space: ColorSpaceId;
  whitePointName: string;
  whitePointXy: [number, number];
  primariesXy: {
    R: [number, number];
    G: [number, number];
    B: [number, number];
  };
  cieXyArea: number;
  cie1931CoveragePct: number;
  pointersGamutCoveragePct: number;
  oklabVolumeMilli: number;
  rgbToXyzMatrix: number[][];
}

export interface PairwiseOverlap {
  source: ColorSpaceId;
  target: ColorSpaceId;
  coverageOfTargetPct: number;
}

export interface GamutCoverageResult {
  spaces: GamutSpaceMetrics[];
  pairwiseOverlaps: PairwiseOverlap[];
  spectralLocusXy: readonly (readonly [number, number, number])[];
}

export interface PatchDeltaEResult {
  index: number;
  name: string;
  referenceSrgb: [number, number, number];
  gradedSrgb: [number, number, number];
  referenceXyY: [number, number, number];
  gradedXyY: [number, number, number];
  referenceOklch: [number, number, number];
  gradedOklch: [number, number, number];
  deltaE2000: number;
  deltaEOklab: number;
  outOfGamut: boolean;
}

export interface ToneCurveSample {
  ev: number;
  sceneLinear: number;
  sdr100Nits: number;
  sdr100Signal: number;
  hdr1000Nits: number;
  hdr1000Pq: number;
  hdr4000Nits: number;
  hdr4000Pq: number;
}

export interface ScopeColumn {
  column: number;
  zone: string;
  rIre: number;
  gIre: number;
  bIre: number;
  lumaIre: number;
}

export interface LatticeVertex {
  index: number;
  srcRgb: [number, number, number];
  gradedRgb: [number, number, number];
  previewSrgb: [number, number, number];
  oklabPos: [number, number, number];
  outOfGamut: boolean;
}

export interface GradePipelineResult {
  grade: GradeParameters;
  cdlSlope: [number, number, number];
  cdlOffset: [number, number, number];
  cdlPower: [number, number, number];
  cdlSaturation: number;
  meanDeltaE2000: number;
  maxDeltaE2000: number;
  p95DeltaE2000: number;
  meanDeltaEOklab: number;
  outOfGamutPatchCount: number;
  highlightClipPct: number;
  shadowCrushPct: number;
  patches: PatchDeltaEResult[];
  toneCurve: ToneCurveSample[];
  paradeScopes: ScopeColumn[];
  lattice: LatticeVertex[];
}

export interface ExportLutResult {
  title: string;
  lutSize: 17 | 33;
  entryCount: number;
  lineCount: number;
  fingerprintHex: string;
  meanRgbShift: number;
  clippedEntryPct: number;
  cubePreview: string;
  cubeContent: string;
  ascCdlXml: string;
}

// ---------------------------------------------------------------------------
// White Points & Color Space Specs
// ---------------------------------------------------------------------------
export const WHITE_D65_XY: readonly [number, number] = [0.3127, 0.329];
export const WHITE_D60_XY: readonly [number, number] = [0.32168, 0.33767];

export function xyToWhiteXyz(xy: readonly [number, number]): Vec3 {
  const [x, y] = xy;
  return [x / y, 1.0, (1.0 - x - y) / y];
}

export const WHITE_D65_XYZ: Vec3 = xyToWhiteXyz(WHITE_D65_XY);
export const WHITE_D60_XYZ: Vec3 = xyToWhiteXyz(WHITE_D60_XY);

export function mat3MulVec(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

export function mat3Mul(a: Mat3, b: Mat3): Mat3 {
  return [
    [
      a[0][0] * b[0][0] + a[0][1] * b[1][0] + a[0][2] * b[2][0],
      a[0][0] * b[0][1] + a[0][1] * b[1][1] + a[0][2] * b[2][1],
      a[0][0] * b[0][2] + a[0][1] * b[1][2] + a[0][2] * b[2][2],
    ],
    [
      a[1][0] * b[0][0] + a[1][1] * b[1][0] + a[1][2] * b[2][0],
      a[1][0] * b[0][1] + a[1][1] * b[1][1] + a[1][2] * b[2][1],
      a[1][0] * b[0][2] + a[1][1] * b[1][2] + a[1][2] * b[2][2],
    ],
    [
      a[2][0] * b[0][0] + a[2][1] * b[1][0] + a[2][2] * b[2][0],
      a[2][0] * b[0][1] + a[2][1] * b[1][1] + a[2][2] * b[2][1],
      a[2][0] * b[0][2] + a[2][1] * b[1][2] + a[2][2] * b[2][2],
    ],
  ];
}

export function mat3Inv(m: Mat3): Mat3 {
  const [a, b, c] = m[0];
  const [d, e, f] = m[1];
  const [g, h, i] = m[2];
  const c00 = e * i - f * h;
  const c01 = -(d * i - f * g);
  const c02 = d * h - e * g;
  const c10 = -(b * i - c * h);
  const c11 = a * i - c * g;
  const c12 = -(a * h - b * g);
  const c20 = b * f - c * e;
  const c21 = -(a * f - c * d);
  const c22 = a * e - b * d;
  const det = a * c00 + b * c01 + c * c02;
  if (Math.abs(det) < 1e-15) {
    throw new Error("Singular 3x3 color matrix");
  }
  const invDet = 1.0 / det;
  return [
    [c00 * invDet, c10 * invDet, c20 * invDet],
    [c01 * invDet, c11 * invDet, c21 * invDet],
    [c02 * invDet, c12 * invDet, c22 * invDet],
  ];
}

function deriveRgbToXyz(
  rXy: readonly [number, number],
  gXy: readonly [number, number],
  bXy: readonly [number, number],
  wXyz: Vec3,
): Mat3 {
  const [xr, yr] = rXy;
  const [xg, yg] = gXy;
  const [xb, yb] = bXy;
  const p: Mat3 = [
    [xr / yr, xg / yg, xb / yb],
    [1.0, 1.0, 1.0],
    [(1.0 - xr - yr) / yr, (1.0 - xg - yg) / yg, (1.0 - xb - yb) / yb],
  ];
  const [sr, sg, sb] = mat3MulVec(mat3Inv(p), wXyz);
  return [
    [p[0][0] * sr, p[0][1] * sg, p[0][2] * sb],
    [p[1][0] * sr, p[1][1] * sg, p[1][2] * sb],
    [p[2][0] * sr, p[2][1] * sg, p[2][2] * sb],
  ];
}

interface SpaceSpec {
  whiteName: string;
  whiteXy: [number, number];
  whiteXyz: Vec3;
  rXy: [number, number];
  gXy: [number, number];
  bXy: [number, number];
  pointersPct: number;
  hexColor: string;
}

export const SPACE_ORDER: readonly ColorSpaceId[] = ["sRGB", "DisplayP3", "Rec2020", "ACEScg"];

export const SPACE_SPECS: Record<ColorSpaceId, SpaceSpec> = {
  sRGB: {
    whiteName: "D65",
    whiteXy: [0.3127, 0.329],
    whiteXyz: WHITE_D65_XYZ,
    rXy: [0.64, 0.33],
    gXy: [0.3, 0.6],
    bXy: [0.15, 0.06],
    pointersPct: 69.4,
    hexColor: "#E5E7EB",
  },
  DisplayP3: {
    whiteName: "D65",
    whiteXy: [0.3127, 0.329],
    whiteXyz: WHITE_D65_XYZ,
    rXy: [0.68, 0.32],
    gXy: [0.265, 0.69],
    bXy: [0.15, 0.06],
    pointersPct: 86.9,
    hexColor: "#EC4899",
  },
  Rec2020: {
    whiteName: "D65",
    whiteXy: [0.3127, 0.329],
    whiteXyz: WHITE_D65_XYZ,
    rXy: [0.708, 0.292],
    gXy: [0.17, 0.797],
    bXy: [0.131, 0.046],
    pointersPct: 99.9,
    hexColor: "#06B6D4",
  },
  ACEScg: {
    whiteName: "D60",
    whiteXy: [0.32168, 0.33767],
    whiteXyz: WHITE_D60_XYZ,
    rXy: [0.713, 0.293],
    gXy: [0.165, 0.83],
    bXy: [0.128, 0.044],
    pointersPct: 100.0,
    hexColor: "#F59E0B",
  },
};

export const RGB_TO_XYZ: Record<ColorSpaceId, Mat3> = {
  sRGB: deriveRgbToXyz(SPACE_SPECS.sRGB.rXy, SPACE_SPECS.sRGB.gXy, SPACE_SPECS.sRGB.bXy, WHITE_D65_XYZ),
  DisplayP3: deriveRgbToXyz(
    SPACE_SPECS.DisplayP3.rXy,
    SPACE_SPECS.DisplayP3.gXy,
    SPACE_SPECS.DisplayP3.bXy,
    WHITE_D65_XYZ,
  ),
  Rec2020: deriveRgbToXyz(
    SPACE_SPECS.Rec2020.rXy,
    SPACE_SPECS.Rec2020.gXy,
    SPACE_SPECS.Rec2020.bXy,
    WHITE_D65_XYZ,
  ),
  ACEScg: deriveRgbToXyz(
    SPACE_SPECS.ACEScg.rXy,
    SPACE_SPECS.ACEScg.gXy,
    SPACE_SPECS.ACEScg.bXy,
    WHITE_D60_XYZ,
  ),
};

export const XYZ_TO_RGB: Record<ColorSpaceId, Mat3> = {
  sRGB: mat3Inv(RGB_TO_XYZ.sRGB),
  DisplayP3: mat3Inv(RGB_TO_XYZ.DisplayP3),
  Rec2020: mat3Inv(RGB_TO_XYZ.Rec2020),
  ACEScg: mat3Inv(RGB_TO_XYZ.ACEScg),
};

// ---------------------------------------------------------------------------
// Bradford Chromatic Adaptation (D60 <-> D65)
// ---------------------------------------------------------------------------
export const M_BRADFORD: Mat3 = [
  [0.8951, 0.2664, -0.1614],
  [-0.7502, 1.7135, 0.0367],
  [0.0389, -0.0685, 1.0296],
];
export const M_BRADFORD_INV: Mat3 = mat3Inv(M_BRADFORD);

function buildBradfordMatrix(srcWhite: Vec3, dstWhite: Vec3): Mat3 {
  const srcLms = mat3MulVec(M_BRADFORD, srcWhite);
  const dstLms = mat3MulVec(M_BRADFORD, dstWhite);
  const scale: Mat3 = [
    [dstLms[0] / srcLms[0], 0.0, 0.0],
    [0.0, dstLms[1] / srcLms[1], 0.0],
    [0.0, 0.0, dstLms[2] / srcLms[2]],
  ];
  return mat3Mul(M_BRADFORD_INV, mat3Mul(scale, M_BRADFORD));
}

export const CAT_D60_TO_D65: Mat3 = buildBradfordMatrix(WHITE_D60_XYZ, WHITE_D65_XYZ);
export const CAT_D65_TO_D60: Mat3 = buildBradfordMatrix(WHITE_D65_XYZ, WHITE_D60_XYZ);

const IDENTITY_MAT3: Mat3 = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

export const RGB_TO_ACESCG: Record<ColorSpaceId, Mat3> = {
  sRGB: mat3Mul(XYZ_TO_RGB.ACEScg, mat3Mul(CAT_D65_TO_D60, RGB_TO_XYZ.sRGB)),
  DisplayP3: mat3Mul(XYZ_TO_RGB.ACEScg, mat3Mul(CAT_D65_TO_D60, RGB_TO_XYZ.DisplayP3)),
  Rec2020: mat3Mul(XYZ_TO_RGB.ACEScg, mat3Mul(CAT_D65_TO_D60, RGB_TO_XYZ.Rec2020)),
  ACEScg: IDENTITY_MAT3,
};

export const ACESCG_TO_RGB: Record<ColorSpaceId, Mat3> = {
  sRGB: mat3Mul(XYZ_TO_RGB.sRGB, mat3Mul(CAT_D60_TO_D65, RGB_TO_XYZ.ACEScg)),
  DisplayP3: mat3Mul(XYZ_TO_RGB.DisplayP3, mat3Mul(CAT_D60_TO_D65, RGB_TO_XYZ.ACEScg)),
  Rec2020: mat3Mul(XYZ_TO_RGB.Rec2020, mat3Mul(CAT_D60_TO_D65, RGB_TO_XYZ.ACEScg)),
  ACEScg: IDENTITY_MAT3,
};

// ---------------------------------------------------------------------------
// ACES2065-1 (AP0) <-> ACEScg (AP1) <-> Display Gamut 3x3 Matrices
// ---------------------------------------------------------------------------
export const AP0_PRIMARIES_XY: Readonly<{
  R: readonly [number, number];
  G: readonly [number, number];
  B: readonly [number, number];
}> = {
  R: [0.7347, 0.2653],
  G: [0.0, 1.0],
  B: [0.0001, -0.077],
};

export const AP0_TO_XYZ: Mat3 = deriveRgbToXyz(
  AP0_PRIMARIES_XY.R,
  AP0_PRIMARIES_XY.G,
  AP0_PRIMARIES_XY.B,
  WHITE_D60_XYZ,
);
export const XYZ_TO_AP0: Mat3 = mat3Inv(AP0_TO_XYZ);
export const AP0_TO_AP1: Mat3 = mat3Mul(XYZ_TO_RGB.ACEScg, AP0_TO_XYZ);
export const AP1_TO_AP0: Mat3 = mat3Mul(XYZ_TO_AP0, RGB_TO_XYZ.ACEScg);

export const RGB_TO_AP0: Record<ColorSpaceId, Mat3> = {
  sRGB: mat3Mul(AP1_TO_AP0, RGB_TO_ACESCG.sRGB),
  DisplayP3: mat3Mul(AP1_TO_AP0, RGB_TO_ACESCG.DisplayP3),
  Rec2020: mat3Mul(AP1_TO_AP0, RGB_TO_ACESCG.Rec2020),
  ACEScg: mat3Mul(AP1_TO_AP0, RGB_TO_ACESCG.ACEScg),
};

export const AP0_TO_RGB: Record<ColorSpaceId, Mat3> = {
  sRGB: mat3Mul(ACESCG_TO_RGB.sRGB, AP0_TO_AP1),
  DisplayP3: mat3Mul(ACESCG_TO_RGB.DisplayP3, AP0_TO_AP1),
  Rec2020: mat3Mul(ACESCG_TO_RGB.Rec2020, AP0_TO_AP1),
  ACEScg: mat3Mul(ACESCG_TO_RGB.ACEScg, AP0_TO_AP1),
};

// ---------------------------------------------------------------------------
// ACEScct Log Encoding / Decoding (AMPAS S-2016-001)
// ---------------------------------------------------------------------------
export const ACESCCT_CUT1 = 0.0078125;
export const ACESCCT_A = 10.5402377416545;
export const ACESCCT_B = 0.0729055341958355;
export const ACESCCT_CUT2 = ACESCCT_A * ACESCCT_CUT1 + ACESCCT_B;
export const ACESCCT_MAX_LOG = (Math.log2(65504.0) + 9.72) / 17.52;

export function acescctEncode(lin: number): number {
  if (lin <= ACESCCT_CUT1) {
    return ACESCCT_A * lin + ACESCCT_B;
  }
  return (Math.log2(lin) + 9.72) / 17.52;
}

export function acescctDecode(cct: number): number {
  if (cct <= ACESCCT_CUT2) {
    return (cct - ACESCCT_B) / ACESCCT_A;
  }
  if (cct < ACESCCT_MAX_LOG) {
    return Math.pow(2.0, cct * 17.52 - 9.72);
  }
  return 65504.0;
}

export function acescctEncodeRgb(rgb: Vec3): [number, number, number] {
  return [acescctEncode(rgb[0]), acescctEncode(rgb[1]), acescctEncode(rgb[2])];
}

export function acescctDecodeRgb(rgb: Vec3): [number, number, number] {
  return [acescctDecode(rgb[0]), acescctDecode(rgb[1]), acescctDecode(rgb[2])];
}

// ---------------------------------------------------------------------------
// Transfer functions: sRGB & SMPTE ST 2084 PQ
// ---------------------------------------------------------------------------
const PQ_M1 = 2610.0 / 16384.0;
const PQ_M2 = (2523.0 / 4096.0) * 128.0;
const PQ_C1 = 3424.0 / 4096.0;
const PQ_C2 = (2413.0 / 4096.0) * 32.0;
const PQ_C3 = (2392.0 / 4096.0) * 32.0;

export function clamp(v: number, lo = 0.0, hi = 1.0): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function roundTo(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

function signedCbrt(x: number): number {
  return Math.cbrt(x);
}

export function srgbEotf(v: number): number {
  const sign = v < 0 ? -1 : 1;
  const av = Math.abs(v);
  if (av <= 0.04045) return sign * (av / 12.92);
  return sign * Math.pow((av + 0.055) / 1.055, 2.4);
}

export function srgbOetf(v: number): number {
  const sign = v < 0 ? -1 : 1;
  const av = Math.abs(v);
  if (av <= 0.0031308) return sign * (12.92 * av);
  return sign * (1.055 * Math.pow(av, 1.0 / 2.4) - 0.055);
}

export function pqOetfNits(nits: number): number {
  const y = clamp(nits / 10000.0, 0.0, 1.0);
  if (y <= 0.0) return 0.0;
  const ym1 = Math.pow(y, PQ_M1);
  return clamp(Math.pow((PQ_C1 + PQ_C2 * ym1) / (1.0 + PQ_C3 * ym1), PQ_M2), 0.0, 1.0);
}

export function pqEotfNits(signal: number): number {
  const n = clamp(signal, 0.0, 1.0);
  if (n <= 0.0) return 0.0;
  const np = Math.pow(n, 1.0 / PQ_M2);
  const num = Math.max(np - PQ_C1, 0.0);
  const den = Math.max(PQ_C2 - PQ_C3 * np, 1e-12);
  return 10000.0 * Math.pow(num / den, 1.0 / PQ_M1);
}

function encodeSpaceRgb(rgb: Vec3, space: ColorSpaceId): Vec3 {
  if (space === "ACEScg") return rgb;
  return [srgbOetf(rgb[0]), srgbOetf(rgb[1]), srgbOetf(rgb[2])];
}

function decodeSpaceRgb(rgb: Vec3, space: ColorSpaceId, isLinear: boolean): Vec3 {
  if (isLinear || space === "ACEScg") return rgb;
  return [srgbEotf(rgb[0]), srgbEotf(rgb[1]), srgbEotf(rgb[2])];
}

// ---------------------------------------------------------------------------
// CIE xyY, Bjorn Ottosson OKLab / OKLCh, CIELAB & CIEDE2000
// ---------------------------------------------------------------------------
const OKLAB_M1: Mat3 = [
  [0.8189330101, 0.3618667424, -0.1288597137],
  [0.0329845436, 0.9293118715, 0.0361456387],
  [0.0482003018, 0.2643662691, 0.633851707],
];
const OKLAB_M2: Mat3 = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
];
const OKLAB_M1_INV: Mat3 = mat3Inv(OKLAB_M1);
const OKLAB_M2_INV: Mat3 = mat3Inv(OKLAB_M2);

export function xyzToXyY(xyz: Vec3, whiteXy: readonly [number, number] = WHITE_D65_XY): Vec3 {
  const total = xyz[0] + xyz[1] + xyz[2];
  if (total <= 1e-12) return [whiteXy[0], whiteXy[1], 0.0];
  return [xyz[0] / total, xyz[1] / total, xyz[1]];
}

export function xyzD65ToOklab(xyz: Vec3): Vec3 {
  const [l, m, s] = mat3MulVec(OKLAB_M1, xyz);
  return mat3MulVec(OKLAB_M2, [signedCbrt(l), signedCbrt(m), signedCbrt(s)]);
}

export function oklabToXyzD65(lab: Vec3): Vec3 {
  const [l_, m_, s_] = mat3MulVec(OKLAB_M2_INV, lab);
  return mat3MulVec(OKLAB_M1_INV, [l_ * l_ * l_, m_ * m_ * m_, s_ * s_ * s_]);
}

export function oklabToOklch(lab: Vec3): Vec3 {
  const [L, a, b] = lab;
  const c = Math.hypot(a, b);
  let h = ((Math.atan2(b, a) * 180.0) / Math.PI + 360.0) % 360.0;
  if (c < 1e-7) h = 0.0;
  return [L, c, h];
}

export function xyzD65ToCielab(xyz: Vec3): Vec3 {
  const eps = Math.pow(6.0 / 29.0, 3);
  const kappa = 1.0 / (3.0 * Math.pow(6.0 / 29.0, 2));
  const f = (t: number) => (t > eps ? Math.cbrt(t) : kappa * t + 4.0 / 29.0);
  const fx = f(xyz[0] / WHITE_D65_XYZ[0]);
  const fy = f(xyz[1] / WHITE_D65_XYZ[1]);
  const fz = f(xyz[2] / WHITE_D65_XYZ[2]);
  return [116.0 * fy - 16.0, 500.0 * (fx - fy), 200.0 * (fy - fz)];
}

export function ciede2000(lab1: Vec3, lab2: Vec3): number {
  const [L1, a1, b1] = lab1;
  const [L2, a2, b2] = lab2;
  const degToRad = Math.PI / 180.0;
  const radToDeg = 180.0 / Math.PI;

  const c1 = Math.hypot(a1, b1);
  const c2 = Math.hypot(a2, b2);
  const cBar = 0.5 * (c1 + c2);
  const cBar7 = Math.pow(cBar, 7);
  const pow25_7 = Math.pow(25.0, 7);
  const g = 0.5 * (1.0 - Math.sqrt(cBar7 / (cBar7 + pow25_7)));

  const a1p = (1.0 + g) * a1;
  const a2p = (1.0 + g) * a2;
  const c1p = Math.hypot(a1p, b1);
  const c2p = Math.hypot(a2p, b2);

  const hpDeg = (ap: number, b: number) => {
    if (Math.abs(ap) < 1e-12 && Math.abs(b) < 1e-12) return 0.0;
    const d = Math.atan2(b, ap) * radToDeg;
    return d < 0 ? d + 360.0 : d;
  };
  const h1p = hpDeg(a1p, b1);
  const h2p = hpDeg(a2p, b2);

  const dLp = L2 - L1;
  const dCp = c2p - c1p;

  let dhp = 0.0;
  if (c1p * c2p !== 0.0) {
    const diff = h2p - h1p;
    if (Math.abs(diff) <= 180.0) dhp = diff;
    else if (diff > 180.0) dhp = diff - 360.0;
    else dhp = diff + 360.0;
  }
  const dHp = 2.0 * Math.sqrt(c1p * c2p) * Math.sin(0.5 * dhp * degToRad);

  const LBarP = 0.5 * (L1 + L2);
  const CBarP = 0.5 * (c1p + c2p);

  let hBarP = h1p + h2p;
  if (c1p * c2p !== 0.0) {
    const hSum = h1p + h2p;
    if (Math.abs(h1p - h2p) <= 180.0) hBarP = 0.5 * hSum;
    else if (hSum < 360.0) hBarP = 0.5 * (hSum + 360.0);
    else hBarP = 0.5 * (hSum - 360.0);
  }

  const T =
    1.0 -
    0.17 * Math.cos((hBarP - 30.0) * degToRad) +
    0.24 * Math.cos(2.0 * hBarP * degToRad) +
    0.32 * Math.cos((3.0 * hBarP + 6.0) * degToRad) -
    0.2 * Math.cos((4.0 * hBarP - 63.0) * degToRad);

  const dTheta = 30.0 * Math.exp(-Math.pow((hBarP - 275.0) / 25.0, 2));
  const CBarP7 = Math.pow(CBarP, 7);
  const RC = 2.0 * Math.sqrt(CBarP7 / (CBarP7 + pow25_7));
  const LMinus50Sq = Math.pow(LBarP - 50.0, 2);
  const SL = 1.0 + (0.015 * LMinus50Sq) / Math.sqrt(20.0 + LMinus50Sq);
  const SC = 1.0 + 0.045 * CBarP;
  const SH = 1.0 + 0.015 * CBarP * T;
  const RT = -Math.sin(2.0 * dTheta * degToRad) * RC;

  const tL = dLp / SL;
  const tC = dCp / SC;
  const tH = dHp / SH;
  return Math.sqrt(Math.max(0.0, tL * tL + tC * tC + tH * tH + RT * tC * tH));
}

export function deltaEOklab(lab1: Vec3, lab2: Vec3): number {
  return Math.hypot(lab1[0] - lab2[0], lab1[1] - lab2[1], lab1[2] - lab2[2]) * 100.0;
}

// ---------------------------------------------------------------------------
// CIE 1931 2-deg Spectral Locus (380nm - 700nm, 10nm steps)
// ---------------------------------------------------------------------------
export const SPECTRAL_LOCUS_XY: readonly (readonly [number, number, number])[] = [
  [380, 0.1741, 0.005],
  [390, 0.1738, 0.0049],
  [400, 0.1733, 0.0048],
  [410, 0.1726, 0.0048],
  [420, 0.1714, 0.0051],
  [430, 0.1689, 0.0069],
  [440, 0.1644, 0.0109],
  [450, 0.1566, 0.0177],
  [460, 0.144, 0.0297],
  [470, 0.1241, 0.0578],
  [480, 0.0913, 0.1327],
  [490, 0.0454, 0.295],
  [500, 0.0082, 0.5384],
  [510, 0.0139, 0.7502],
  [520, 0.0743, 0.8338],
  [530, 0.1547, 0.8059],
  [540, 0.2296, 0.7543],
  [550, 0.3016, 0.6923],
  [560, 0.3731, 0.6245],
  [570, 0.4441, 0.5547],
  [580, 0.5125, 0.4866],
  [590, 0.5752, 0.4242],
  [600, 0.627, 0.3725],
  [610, 0.6658, 0.334],
  [620, 0.6915, 0.3083],
  [630, 0.7079, 0.292],
  [640, 0.719, 0.2809],
  [650, 0.726, 0.274],
  [660, 0.73, 0.27],
  [670, 0.732, 0.268],
  [680, 0.7334, 0.2666],
  [690, 0.7344, 0.2656],
  [700, 0.7347, 0.2653],
];

function polygonAreaXy(pts: readonly (readonly [number, number])[]): number {
  let area = 0.0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) * 0.5;
}

const CIE_SPECTRAL_AREA = polygonAreaXy(SPECTRAL_LOCUS_XY.map((p) => [p[1], p[2]] as const));

// ---------------------------------------------------------------------------
// 24 MacBeth ColorChecker Classic Reference Patches
// ---------------------------------------------------------------------------
export const MACBETH_PATCHES: readonly (readonly [string, Vec3])[] = [
  ["Dark Skin", [115 / 255, 82 / 255, 68 / 255]],
  ["Light Skin", [194 / 255, 150 / 255, 130 / 255]],
  ["Blue Sky", [98 / 255, 122 / 255, 157 / 255]],
  ["Foliage", [87 / 255, 108 / 255, 67 / 255]],
  ["Blue Flower", [133 / 255, 128 / 255, 177 / 255]],
  ["Bluish Green", [103 / 255, 189 / 255, 170 / 255]],
  ["Orange", [214 / 255, 126 / 255, 44 / 255]],
  ["Purplish Blue", [80 / 255, 91 / 255, 166 / 255]],
  ["Moderate Red", [193 / 255, 90 / 255, 99 / 255]],
  ["Purple", [94 / 255, 60 / 255, 108 / 255]],
  ["Yellow Green", [157 / 255, 188 / 255, 64 / 255]],
  ["Orange Yellow", [224 / 255, 163 / 255, 46 / 255]],
  ["Blue", [56 / 255, 61 / 255, 150 / 255]],
  ["Green", [70 / 255, 148 / 255, 73 / 255]],
  ["Red", [175 / 255, 54 / 255, 60 / 255]],
  ["Yellow", [231 / 255, 199 / 255, 31 / 255]],
  ["Magenta", [187 / 255, 86 / 255, 149 / 255]],
  ["Cyan", [8 / 255, 133 / 255, 161 / 255]],
  ["White 9.5", [243 / 255, 243 / 255, 242 / 255]],
  ["Neutral 8", [200 / 255, 200 / 255, 200 / 255]],
  ["Neutral 6.5", [160 / 255, 160 / 255, 160 / 255]],
  ["Neutral 5", [122 / 255, 122 / 255, 121 / 255]],
  ["Neutral 3.5", [85 / 255, 85 / 255, 85 / 255]],
  ["Black 2", [52 / 255, 52 / 255, 52 / 255]],
];

// ---------------------------------------------------------------------------
// ACES 2.0 Tone Mapping
// ---------------------------------------------------------------------------
const TONE_TARGETS: Record<TargetDisplayId, readonly [number, number, number, number]> = {
  SDR_100: [100.0, 18.0, 1.25, 0.003],
  HDR_PQ_1000: [1000.0, 20.0, 1.18, 0.003],
  HDR_PQ_4000: [4000.0, 22.0, 1.15, 0.003],
};

export function aces20ToneNits(sceneLinear: number, target: TargetDisplayId): number {
  if (sceneLinear <= 0.0) return 0.0;
  const [peakNits, midNits, p, toe] = TONE_TARGETS[target];
  const gMid = 0.18 / (0.18 + toe);
  const sigma = 0.18 * Math.pow((peakNits * gMid) / midNits - 1.0, 1.0 / p);
  const xp = Math.pow(sceneLinear, p);
  const sp = Math.pow(sigma, p);
  return peakNits * (xp / (xp + sp)) * (sceneLinear / (sceneLinear + toe));
}

export function aces20ToneMapRgb(
  acescgRgb: Vec3,
  target: TargetDisplayId,
): readonly [Vec3, Vec3] {
  const [peakNits] = TONE_TARGETS[target];
  const r = Math.max(acescgRgb[0], 0.0);
  const g = Math.max(acescgRgb[1], 0.0);
  const b = Math.max(acescgRgb[2], 0.0);

  const luma = 0.2722287168 * r + 0.6740817658 * g + 0.0536895174 * b;
  if (luma <= 1e-9) {
    return [
      [0.0, 0.0, 0.0],
      [0.0, 0.0, 0.0],
    ];
  }

  const desatStrength = target === "SDR_100" ? 0.18 : 0.1;
  const desatMix = (luma / (luma + 3.5)) * desatStrength;
  const rD = r * (1.0 - desatMix) + luma * desatMix;
  const gD = g * (1.0 - desatMix) + luma * desatMix;
  const bD = b * (1.0 - desatMix) + luma * desatMix;

  const rn = aces20ToneNits(rD, target);
  const gn = aces20ToneNits(gD, target);
  const bn = aces20ToneNits(bD, target);

  if (target === "SDR_100") {
    const srgbLin = mat3MulVec(ACESCG_TO_RGB.sRGB, [rn / peakNits, gn / peakNits, bn / peakNits]);
    const enc: Vec3 = [
      srgbOetf(clamp(srgbLin[0], 0.0, 1.0)),
      srgbOetf(clamp(srgbLin[1], 0.0, 1.0)),
      srgbOetf(clamp(srgbLin[2], 0.0, 1.0)),
    ];
    return [enc, enc];
  }

  const rec2020Nits = mat3MulVec(ACESCG_TO_RGB.Rec2020, [rn, gn, bn]);
  const pqSig: Vec3 = [
    pqOetfNits(Math.max(rec2020Nits[0], 0.0)),
    pqOetfNits(Math.max(rec2020Nits[1], 0.0)),
    pqOetfNits(Math.max(rec2020Nits[2], 0.0)),
  ];
  const previewScale = target === "HDR_PQ_1000" ? 200.0 : 260.0;
  const srgbLinPrev = mat3MulVec(ACESCG_TO_RGB.sRGB, [
    rn / previewScale,
    gn / previewScale,
    bn / previewScale,
  ]);
  const prevEnc: Vec3 = [
    srgbOetf(clamp(srgbLinPrev[0], 0.0, 1.0)),
    srgbOetf(clamp(srgbLinPrev[1], 0.0, 1.0)),
    srgbOetf(clamp(srgbLinPrev[2], 0.0, 1.0)),
  ];
  return [pqSig, prevEnc];
}

// ---------------------------------------------------------------------------
// Default Grade & Curated Cinema Look Presets
// ---------------------------------------------------------------------------
export const DEFAULT_GRADE: GradeParameters = {
  exposureEv: 0.0,
  temperatureK: 6500,
  tint: 0.0,
  lift: [0.0, 0.0, 0.0],
  gamma: [1.0, 1.0, 1.0],
  gain: [1.0, 1.0, 1.0],
  saturation: 1.0,
  contrast: 1.0,
  workingSpace: "ACEScg",
  targetDisplay: "SDR_100",
};

export const CINEMA_LOOK_PRESETS: readonly LookPreset[] = [
  {
    id: "aces-neutral",
    labelEn: "ACES 2.0 Reference",
    labelVi: "Chuan ACES 2.0",
    grade: { ...DEFAULT_GRADE, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1] },
  },
  {
    id: "teal-amber",
    labelEn: "Teal & Amber Blockbuster",
    labelVi: "Dien anh Teal & Ho phach",
    grade: {
      exposureEv: 0.15,
      temperatureK: 7400,
      tint: -0.04,
      lift: [-0.04, 0.01, 0.05],
      gamma: [1.04, 1.0, 0.94],
      gain: [1.14, 1.02, 0.86],
      saturation: 1.24,
      contrast: 1.14,
      workingSpace: "ACEScg",
      targetDisplay: "SDR_100",
    },
  },
  {
    id: "kodak-2383",
    labelEn: "Kodak 2383 Print Film",
    labelVi: "Phim nhua Kodak 2383",
    grade: {
      exposureEv: 0.05,
      temperatureK: 6150,
      tint: -0.08,
      lift: [-0.03, 0.0, 0.02],
      gamma: [1.06, 1.01, 0.93],
      gain: [1.08, 1.03, 0.91],
      saturation: 1.18,
      contrast: 1.24,
      workingSpace: "ACEScg",
      targetDisplay: "SDR_100",
    },
  },
  {
    id: "bleach-bypass",
    labelEn: "Bleach Bypass Noir",
    labelVi: "Bleach Bypass Tuong phan cao",
    grade: {
      exposureEv: -0.15,
      temperatureK: 5600,
      tint: 0.04,
      lift: [-0.05, -0.04, -0.02],
      gamma: [0.95, 0.96, 1.0],
      gain: [1.16, 1.14, 1.12],
      saturation: 0.42,
      contrast: 1.46,
      workingSpace: "ACEScg",
      targetDisplay: "SDR_100",
    },
  },
  {
    id: "hdr-dolby-4000",
    labelEn: "HDR 4000 Specular Master",
    labelVi: "Master HDR 4000 nits",
    grade: {
      exposureEv: 0.35,
      temperatureK: 6850,
      tint: -0.02,
      lift: [-0.01, 0.0, 0.01],
      gamma: [1.03, 1.01, 0.98],
      gain: [1.12, 1.06, 0.98],
      saturation: 1.28,
      contrast: 1.12,
      workingSpace: "Rec2020",
      targetDisplay: "HDR_PQ_4000",
    },
  },
];

// ---------------------------------------------------------------------------
// Lift / Gamma / Gain + ASC-CDL
// ---------------------------------------------------------------------------
export function computeCdlFromGrade(
  grade: GradeParameters,
): readonly [[number, number, number], [number, number, number], [number, number, number], number] {
  const expMult = Math.pow(2.0, grade.exposureEv);
  const tempNorm = clamp((grade.temperatureK - 6500.0) / 3500.0, -1.2, 1.5);
  let wbR = 1.0 + 0.24 * tempNorm + 0.08 * grade.tint;
  let wbG = 1.0 - 0.14 * grade.tint;
  let wbB = 1.0 - 0.26 * tempNorm + 0.08 * grade.tint;
  const wbMean = (wbR + wbG + wbB) / 3.0;
  wbR /= wbMean;
  wbG /= wbMean;
  wbB /= wbMean;

  const slope: [number, number, number] = [
    Math.max(0.05, grade.gain[0] * expMult * wbR),
    Math.max(0.05, grade.gain[1] * expMult * wbG),
    Math.max(0.05, grade.gain[2] * expMult * wbB),
  ];
  const offset: [number, number, number] = [
    grade.lift[0] * 0.25,
    grade.lift[1] * 0.25,
    grade.lift[2] * 0.25,
  ];
  const power: [number, number, number] = [
    clamp(grade.contrast / Math.max(grade.gamma[0], 0.15), 0.25, 4.0),
    clamp(grade.contrast / Math.max(grade.gamma[1], 0.15), 0.25, 4.0),
    clamp(grade.contrast / Math.max(grade.gamma[2], 0.15), 0.25, 4.0),
  ];
  return [slope, offset, power, grade.saturation];
}

export function applyCdlAcescg(
  acescgRgb: Vec3,
  slope: Vec3,
  offset: Vec3,
  power: Vec3,
  saturation: number,
): Vec3 {
  let r = Math.max(acescgRgb[0] * slope[0] + offset[0], 0.0);
  let g = Math.max(acescgRgb[1] * slope[1] + offset[1], 0.0);
  let b = Math.max(acescgRgb[2] * slope[2] + offset[2], 0.0);

  const pivot = 0.18;
  r = r > 0.0 ? pivot * Math.pow(r / pivot, power[0]) : 0.0;
  g = g > 0.0 ? pivot * Math.pow(g / pivot, power[1]) : 0.0;
  b = b > 0.0 ? pivot * Math.pow(b / pivot, power[2]) : 0.0;

  const luma = 0.2722287168 * r + 0.6740817658 * g + 0.0536895174 * b;
  r = Math.max(luma + saturation * (r - luma), 0.0);
  g = Math.max(luma + saturation * (g - luma), 0.0);
  b = Math.max(luma + saturation * (b - luma), 0.0);
  return [r, g, b];
}

// ---------------------------------------------------------------------------
// Transform Color
// ---------------------------------------------------------------------------
export function transformColor(
  rgb: Vec3,
  sourceSpace: ColorSpaceId,
  targetSpace: ColorSpaceId,
  inputIsLinear = false,
): TransformColorResult {
  const srcLin = decodeSpaceRgb(rgb, sourceSpace, inputIsLinear);
  const srcXyz = mat3MulVec(RGB_TO_XYZ[sourceSpace], srcLin);

  let xyzD65: Vec3;
  let xyzD60: Vec3;
  if (sourceSpace === "ACEScg") {
    xyzD60 = srcXyz;
    xyzD65 = mat3MulVec(CAT_D60_TO_D65, xyzD60);
  } else {
    xyzD65 = srcXyz;
    xyzD60 = mat3MulVec(CAT_D65_TO_D60, xyzD65);
  }

  const bradfordAdapted = (sourceSpace === "ACEScg") !== (targetSpace === "ACEScg");
  const cieXyY = xyzToXyY(xyzD65, WHITE_D65_XY);
  const oklab = xyzD65ToOklab(xyzD65);
  const oklch = oklabToOklch(oklab);
  const cielab = xyzD65ToCielab(xyzD65);

  const projections: SpaceProjection[] = [];
  let targetLin: Vec3 = [0, 0, 0];
  let targetEnc: Vec3 = [0, 0, 0];
  let targetInGamut = true;

  for (const sp of SPACE_ORDER) {
    const xyzNative = sp === "ACEScg" ? xyzD60 : xyzD65;
    const lin = mat3MulVec(XYZ_TO_RGB[sp], xyzNative);
    const enc = encodeSpaceRgb(lin, sp);
    const minC = Math.min(lin[0], lin[1], lin[2]);
    const maxC = Math.max(lin[0], lin[1], lin[2]);
    const inGamut = minC >= -1e-4 && (sp === "ACEScg" ? true : maxC <= 1.0001);
    const margin = sp === "ACEScg" ? minC : Math.min(minC, 1.0 - maxC);
    projections.push({
      space: sp,
      linearRgb: [roundTo(lin[0], 6), roundTo(lin[1], 6), roundTo(lin[2], 6)],
      encodedRgb: [roundTo(enc[0], 6), roundTo(enc[1], 6), roundTo(enc[2], 6)],
      inGamut,
      gamutMargin: roundTo(margin, 6),
    });
    if (sp === targetSpace) {
      targetLin = lin;
      targetEnc = enc;
      targetInGamut = inGamut;
    }
  }

  return {
    sourceSpace,
    targetSpace,
    bradfordAdapted,
    xyzD65: [roundTo(xyzD65[0], 6), roundTo(xyzD65[1], 6), roundTo(xyzD65[2], 6)],
    xyzD60: [roundTo(xyzD60[0], 6), roundTo(xyzD60[1], 6), roundTo(xyzD60[2], 6)],
    cieXyY: [roundTo(cieXyY[0], 6), roundTo(cieXyY[1], 6), roundTo(cieXyY[2], 6)],
    oklab: [roundTo(oklab[0], 6), roundTo(oklab[1], 6), roundTo(oklab[2], 6)],
    oklch: [roundTo(oklch[0], 6), roundTo(oklch[1], 6), roundTo(oklch[2], 4)],
    cielabD65: [roundTo(cielab[0], 4), roundTo(cielab[1], 4), roundTo(cielab[2], 4)],
    targetLinearRgb: [roundTo(targetLin[0], 6), roundTo(targetLin[1], 6), roundTo(targetLin[2], 6)],
    targetEncodedRgb: [roundTo(targetEnc[0], 6), roundTo(targetEnc[1], 6), roundTo(targetEnc[2], 6)],
    targetInGamut,
    projections,
  };
}

// ---------------------------------------------------------------------------
// Gamut Coverage & 3D OKLab Volume
// ---------------------------------------------------------------------------
function estimateOklabVolumeMilli(space: ColorSpaceId, steps = 9): number {
  let m = RGB_TO_XYZ[space];
  if (space === "ACEScg") {
    m = mat3Mul(CAT_D60_TO_D65, m);
  }
  const eps = 1e-4;
  const invSteps = 1.0 / steps;
  const cellVol = invSteps * invSteps * invSteps;
  let totalVol = 0.0;
  for (let ib = 0; ib < steps; ib++) {
    const b = (ib + 0.5) * invSteps;
    for (let ig = 0; ig < steps; ig++) {
      const g = (ig + 0.5) * invSteps;
      for (let ir = 0; ir < steps; ir++) {
        const r = (ir + 0.5) * invSteps;
        const c0 = xyzD65ToOklab(mat3MulVec(m, [r, g, b]));
        const cr = xyzD65ToOklab(mat3MulVec(m, [r + eps, g, b]));
        const cg = xyzD65ToOklab(mat3MulVec(m, [r, g + eps, b]));
        const cb = xyzD65ToOklab(mat3MulVec(m, [r, g, b + eps]));
        const j00 = (cr[0] - c0[0]) / eps;
        const j10 = (cr[1] - c0[1]) / eps;
        const j20 = (cr[2] - c0[2]) / eps;
        const j01 = (cg[0] - c0[0]) / eps;
        const j11 = (cg[1] - c0[1]) / eps;
        const j21 = (cg[2] - c0[2]) / eps;
        const j02 = (cb[0] - c0[0]) / eps;
        const j12 = (cb[1] - c0[1]) / eps;
        const j22 = (cb[2] - c0[2]) / eps;
        const det =
          j00 * (j11 * j22 - j12 * j21) -
          j01 * (j10 * j22 - j12 * j20) +
          j02 * (j10 * j21 - j11 * j20);
        totalVol += Math.abs(det) * cellVol;
      }
    }
  }
  return totalVol * 1000.0;
}

function pointInTriangle(
  p: readonly [number, number],
  a: readonly [number, number],
  b: readonly [number, number],
  c: readonly [number, number],
): boolean {
  const sign = (
    p1: readonly [number, number],
    p2: readonly [number, number],
    p3: readonly [number, number],
  ) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
  const d1 = sign(p, a, b);
  const d2 = sign(p, b, c);
  const d3 = sign(p, c, a);
  const hasNeg = d1 < -1e-12 || d2 < -1e-12 || d3 < -1e-12;
  const hasPos = d1 > 1e-12 || d2 > 1e-12 || d3 > 1e-12;
  return !(hasNeg && hasPos);
}

function triangleCoveragePct(src: ColorSpaceId, dst: ColorSpaceId): number {
  const s = SPACE_SPECS[src];
  const d = SPACE_SPECS[dst];
  const n = 30;
  let inside = 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n - i; j++) {
      const u = (i + 1.0 / 3.0) / n;
      const v = (j + 1.0 / 3.0) / n;
      const w = 1.0 - u - v;
      if (w < 0.0) continue;
      const pt: [number, number] = [
        u * d.rXy[0] + v * d.gXy[0] + w * d.bXy[0],
        u * d.rXy[1] + v * d.gXy[1] + w * d.bXy[1],
      ];
      total++;
      if (pointInTriangle(pt, s.rXy, s.gXy, s.bXy)) inside++;
    }
  }
  return total > 0 ? (100.0 * inside) / total : 0.0;
}

export function computeGamutCoverage(
  spaces: readonly ColorSpaceId[] = SPACE_ORDER,
  oklabSamplesPerAxis = 9,
): GamutCoverageResult {
  const spaceMetrics: GamutSpaceMetrics[] = spaces.map((sid) => {
    const spec = SPACE_SPECS[sid];
    const area = polygonAreaXy([spec.rXy, spec.gXy, spec.bXy]);
    const ciePct = (area / CIE_SPECTRAL_AREA) * 100.0;
    const volMilli = estimateOklabVolumeMilli(sid, oklabSamplesPerAxis);
    const m = RGB_TO_XYZ[sid];
    return {
      space: sid,
      whitePointName: spec.whiteName,
      whitePointXy: [...spec.whiteXy],
      primariesXy: { R: [...spec.rXy], G: [...spec.gXy], B: [...spec.bXy] },
      cieXyArea: roundTo(area, 6),
      cie1931CoveragePct: roundTo(ciePct, 2),
      pointersGamutCoveragePct: spec.pointersPct,
      oklabVolumeMilli: roundTo(volMilli, 2),
      rgbToXyzMatrix: m.map((row) => row.map((val) => roundTo(val, 6))),
    };
  });

  const pairwiseOverlaps: PairwiseOverlap[] = [];
  for (const src of spaces) {
    for (const dst of spaces) {
      if (src === dst) continue;
      pairwiseOverlaps.push({
        source: src,
        target: dst,
        coverageOfTargetPct: roundTo(triangleCoveragePct(src, dst), 2),
      });
    }
  }

  return {
    spaces: spaceMetrics,
    pairwiseOverlaps,
    spectralLocusXy: SPECTRAL_LOCUS_XY,
  };
}

// ---------------------------------------------------------------------------
// Full Grading Pipeline (ColorChecker + Tone Curve + Parade Scopes + 9x9x9 Lattice)
// ---------------------------------------------------------------------------
export function buildToneCurveSamples(): ToneCurveSample[] {
  const out: ToneCurveSample[] = [];
  for (let idx = 0; idx < 34; idx++) {
    const ev = -6.5 + idx * 0.5;
    const sceneLin = 0.18 * Math.pow(2.0, ev);
    const sdrN = aces20ToneNits(sceneLin, "SDR_100");
    const hdr1N = aces20ToneNits(sceneLin, "HDR_PQ_1000");
    const hdr4N = aces20ToneNits(sceneLin, "HDR_PQ_4000");
    out.push({
      ev: roundTo(ev, 2),
      sceneLinear: roundTo(sceneLin, 6),
      sdr100Nits: roundTo(sdrN, 4),
      sdr100Signal: roundTo(srgbOetf(clamp(sdrN / 100.0, 0.0, 1.0)), 6),
      hdr1000Nits: roundTo(hdr1N, 4),
      hdr1000Pq: roundTo(pqOetfNits(hdr1N), 6),
      hdr4000Nits: roundTo(hdr4N, 4),
      hdr4000Pq: roundTo(pqOetfNits(hdr4N), 6),
    });
  }
  return out;
}

function buildParadeScopes(
  slope: Vec3,
  offset: Vec3,
  power: Vec3,
  saturation: number,
  target: TargetDisplayId,
): readonly [ScopeColumn[], number, number] {
  const zones: readonly (readonly [string, Vec3])[] = [
    ["Shadow Floor", [0.025, 0.028, 0.036]],
    ["Foliage Mid", [0.11, 0.19, 0.09]],
    ["Cinema Skin", [0.42, 0.27, 0.19]],
    ["Neutral 18%", [0.18, 0.18, 0.18]],
    ["Cyan Sky", [0.28, 0.58, 0.82]],
    ["Specular Key", [1.65, 1.48, 1.25]],
  ];
  const cols: ScopeColumn[] = [];
  let clipped = 0;
  let crushed = 0;
  for (let col = 0; col < 48; col++) {
    const zIdx = Math.floor(col / 8);
    const localT = (col % 8) / 7.0;
    const [zoneName, base] = zones[zIdx];
    const mod = 0.84 + 0.32 * localT + 0.05 * Math.sin(col * 0.65);
    const acesIn: Vec3 = [base[0] * mod, base[1] * mod, base[2] * mod];
    const graded = applyCdlAcescg(acesIn, slope, offset, power, saturation);
    const [dispEnc] = aces20ToneMapRgb(graded, target);
    const rIre = dispEnc[0] * 100.0;
    const gIre = dispEnc[1] * 100.0;
    const bIre = dispEnc[2] * 100.0;
    const lumaIre = 0.2126 * rIre + 0.7152 * gIre + 0.0722 * bIre;
    if (Math.max(rIre, gIre, bIre) >= 98.5) clipped++;
    if (Math.min(rIre, gIre, bIre) <= 2.0) crushed++;
    cols.push({
      column: col,
      zone: zoneName,
      rIre: roundTo(rIre, 2),
      gIre: roundTo(gIre, 2),
      bIre: roundTo(bIre, 2),
      lumaIre: roundTo(lumaIre, 2),
    });
  }
  return [cols, roundTo((100.0 * clipped) / cols.length, 2), roundTo((100.0 * crushed) / cols.length, 2)];
}

export function runGradePipeline(
  grade: GradeParameters,
  includeLattice = true,
  latticeGrid = 9,
): GradePipelineResult {
  const [slope, offset, power, sat] = computeCdlFromGrade(grade);

  const patches: PatchDeltaEResult[] = [];
  const de2000List: number[] = [];
  const deokList: number[] = [];
  let oogCount = 0;

  for (let idx = 0; idx < MACBETH_PATCHES.length; idx++) {
    const [name, refSrgb] = MACBETH_PATCHES[idx];
    const refLinSrgb: Vec3 = [srgbEotf(refSrgb[0]), srgbEotf(refSrgb[1]), srgbEotf(refSrgb[2])];
    const refXyz = mat3MulVec(RGB_TO_XYZ.sRGB, refLinSrgb);
    const refXyY = xyzToXyY(refXyz, WHITE_D65_XY);
    const refOklab = xyzD65ToOklab(refXyz);
    const refOklch = oklabToOklch(refOklab);
    const refCielab = xyzD65ToCielab(refXyz);

    const acesIn = mat3MulVec(RGB_TO_ACESCG.sRGB, refLinSrgb);
    const gradedAces = applyCdlAcescg(acesIn, slope, offset, power, sat);

    const gradedSrgbRaw = mat3MulVec(ACESCG_TO_RGB.sRGB, gradedAces);
    const outOfGamut =
      Math.min(gradedSrgbRaw[0], gradedSrgbRaw[1], gradedSrgbRaw[2]) < -0.005 ||
      Math.max(gradedSrgbRaw[0], gradedSrgbRaw[1], gradedSrgbRaw[2]) > 1.05;
    if (outOfGamut) oogCount++;

    const [, previewSrgb] = aces20ToneMapRgb(gradedAces, grade.targetDisplay);
    const grdLinSrgb: Vec3 = [
      srgbEotf(previewSrgb[0]),
      srgbEotf(previewSrgb[1]),
      srgbEotf(previewSrgb[2]),
    ];
    const grdXyz = mat3MulVec(RGB_TO_XYZ.sRGB, grdLinSrgb);
    const grdXyY = xyzToXyY(grdXyz, WHITE_D65_XY);
    const grdOklab = xyzD65ToOklab(grdXyz);
    const grdOklch = oklabToOklch(grdOklab);
    const grdCielab = xyzD65ToCielab(grdXyz);

    const de00 = ciede2000(refCielab, grdCielab);
    const deok = deltaEOklab(refOklab, grdOklab);
    de2000List.push(de00);
    deokList.push(deok);

    patches.push({
      index: idx + 1,
      name,
      referenceSrgb: [roundTo(refSrgb[0], 5), roundTo(refSrgb[1], 5), roundTo(refSrgb[2], 5)],
      gradedSrgb: [roundTo(previewSrgb[0], 5), roundTo(previewSrgb[1], 5), roundTo(previewSrgb[2], 5)],
      referenceXyY: [roundTo(refXyY[0], 5), roundTo(refXyY[1], 5), roundTo(refXyY[2], 5)],
      gradedXyY: [roundTo(grdXyY[0], 5), roundTo(grdXyY[1], 5), roundTo(grdXyY[2], 5)],
      referenceOklch: [roundTo(refOklch[0], 5), roundTo(refOklch[1], 5), roundTo(refOklch[2], 2)],
      gradedOklch: [roundTo(grdOklch[0], 5), roundTo(grdOklch[1], 5), roundTo(grdOklch[2], 2)],
      deltaE2000: roundTo(de00, 4),
      deltaEOklab: roundTo(deok, 4),
      outOfGamut,
    });
  }

  const sortedDe = [...de2000List].sort((a, b) => a - b);
  const p95Idx = Math.min(sortedDe.length - 1, Math.ceil(0.95 * sortedDe.length) - 1);
  const toneCurve = buildToneCurveSamples();
  const [paradeScopes, highlightClipPct, shadowCrushPct] = buildParadeScopes(
    slope,
    offset,
    power,
    sat,
    grade.targetDisplay,
  );

  const lattice: LatticeVertex[] = [];
  if (includeLattice) {
    const denom = latticeGrid - 1;
    const mSrcToAces = RGB_TO_ACESCG[grade.workingSpace];
    let vIdx = 0;
    for (let ib = 0; ib < latticeGrid; ib++) {
      const bVal = ib / denom;
      for (let ig = 0; ig < latticeGrid; ig++) {
        const gVal = ig / denom;
        for (let ir = 0; ir < latticeGrid; ir++) {
          const rVal = ir / denom;
          const linIn: Vec3 = [srgbEotf(rVal), srgbEotf(gVal), srgbEotf(bVal)];
          const acesV = mat3MulVec(mSrcToAces, linIn);
          const grdAces = applyCdlAcescg(acesV, slope, offset, power, sat);
          const rawSrgb = mat3MulVec(ACESCG_TO_RGB.sRGB, grdAces);
          const oog =
            Math.min(rawSrgb[0], rawSrgb[1], rawSrgb[2]) < -0.005 ||
            Math.max(rawSrgb[0], rawSrgb[1], rawSrgb[2]) > 1.05;
          const [dispEnc, prevSrgb] = aces20ToneMapRgb(grdAces, grade.targetDisplay);
          const linPrev: Vec3 = [
            srgbEotf(prevSrgb[0]),
            srgbEotf(prevSrgb[1]),
            srgbEotf(prevSrgb[2]),
          ];
          const ok = xyzD65ToOklab(mat3MulVec(RGB_TO_XYZ.sRGB, linPrev));
          lattice.push({
            index: vIdx++,
            srcRgb: [roundTo(rVal, 4), roundTo(gVal, 4), roundTo(bVal, 4)],
            gradedRgb: [roundTo(dispEnc[0], 5), roundTo(dispEnc[1], 5), roundTo(dispEnc[2], 5)],
            previewSrgb: [roundTo(prevSrgb[0], 5), roundTo(prevSrgb[1], 5), roundTo(prevSrgb[2], 5)],
            oklabPos: [roundTo(ok[0], 5), roundTo(ok[1], 5), roundTo(ok[2], 5)],
            outOfGamut: oog,
          });
        }
      }
    }
  }

  return {
    grade,
    cdlSlope: [roundTo(slope[0], 5), roundTo(slope[1], 5), roundTo(slope[2], 5)],
    cdlOffset: [roundTo(offset[0], 5), roundTo(offset[1], 5), roundTo(offset[2], 5)],
    cdlPower: [roundTo(power[0], 5), roundTo(power[1], 5), roundTo(power[2], 5)],
    cdlSaturation: roundTo(sat, 5),
    meanDeltaE2000: roundTo(de2000List.reduce((a, b) => a + b, 0) / de2000List.length, 4),
    maxDeltaE2000: roundTo(Math.max(...de2000List), 4),
    p95DeltaE2000: roundTo(sortedDe[p95Idx], 4),
    meanDeltaEOklab: roundTo(deokList.reduce((a, b) => a + b, 0) / deokList.length, 4),
    outOfGamutPatchCount: oogCount,
    highlightClipPct,
    shadowCrushPct,
    patches,
    toneCurve,
    paradeScopes,
    lattice,
  };
}

// ---------------------------------------------------------------------------
// Iridas .cube (33x33x33 or 17x17x17) & ASC-CDL v1.2 XML Exporter
// ---------------------------------------------------------------------------
function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function sanitizeCubeTitle(title: string): string {
  const cleaned = title.replace(/[^A-Za-z0-9 _.-]/g, "_").trim();
  return cleaned.length > 0 ? cleaned : "Prism_ACES20_Master_Grade";
}

export function buildAscCdlXml(
  title: string,
  slope: Vec3,
  offset: Vec3,
  power: Vec3,
  saturation: number,
): string {
  const safe = escapeXml(title);
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<ColorDecisionList xmlns="urn:ASC:CDL:v1.01">\n' +
    `  <Description>${safe}</Description>\n` +
    "  <ColorDecision>\n" +
    `    <ColorCorrection id="${safe}">\n` +
    "      <SOPNode>\n" +
    `        <Slope>${slope[0].toFixed(6)} ${slope[1].toFixed(6)} ${slope[2].toFixed(6)}</Slope>\n` +
    `        <Offset>${offset[0].toFixed(6)} ${offset[1].toFixed(6)} ${offset[2].toFixed(6)}</Offset>\n` +
    `        <Power>${power[0].toFixed(6)} ${power[1].toFixed(6)} ${power[2].toFixed(6)}</Power>\n` +
    "      </SOPNode>\n" +
    "      <SatNode>\n" +
    `        <Saturation>${saturation.toFixed(6)}</Saturation>\n` +
    "      </SatNode>\n" +
    "    </ColorCorrection>\n" +
    "  </ColorDecision>\n" +
    "</ColorDecisionList>\n"
  );
}

/** Deterministic synchronous 64-bit dual-lane FNV-1a content fingerprint (used before async SHA-256 resolves). */
function computeFingerprintHex(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

export function exportCubeLut(
  title: string,
  lutSize: 17 | 33,
  grade: GradeParameters,
): ExportLutResult {
  const safeTitle = sanitizeCubeTitle(title);
  const [slope, offset, power, sat] = computeCdlFromGrade(grade);

  const mIn = RGB_TO_ACESCG[grade.workingSpace];
  const [mIn00, mIn01, mIn02] = mIn[0];
  const [mIn10, mIn11, mIn12] = mIn[1];
  const [mIn20, mIn21, mIn22] = mIn[2];

  const target = grade.targetDisplay;
  const [peakNits, midNits, pExp, toe] = TONE_TARGETS[target];
  const gMid = 0.18 / (0.18 + toe);
  const sigmaP = Math.pow(0.18 * Math.pow((peakNits * gMid) / midNits - 1.0, 1.0 / pExp), pExp);
  const desatStrength = target === "SDR_100" ? 0.18 : 0.1;

  const isSdr = target === "SDR_100";
  const mOut = isSdr ? ACESCG_TO_RGB.sRGB : ACESCG_TO_RGB.Rec2020;
  const [mo00, mo01, mo02] = mOut[0];
  const [mo10, mo11, mo12] = mOut[1];
  const [mo20, mo21, mo22] = mOut[2];

  const [sr, sg, sb] = slope;
  const [orr, og, ob] = offset;
  const [pr, pg, pb] = power;
  const invPeak = 1.0 / peakNits;
  const pivot = 0.18;
  const invPivot = 1.0 / pivot;

  const denom = lutSize - 1;
  const linRamp = new Float64Array(lutSize);
  const rawRamp = new Float64Array(lutSize);
  for (let i = 0; i < lutSize; i++) {
    rawRamp[i] = i / denom;
    linRamp[i] = srgbEotf(rawRamp[i]);
  }

  const lines: string[] = [
    "# Created by Prism Color Cinema v3.0 (ACES 2.0 Mastering Studio)",
    `TITLE "${safeTitle}"`,
    `# WorkingSpace: ${grade.workingSpace} | TargetDisplay: ${target}`,
    `LUT_3D_SIZE ${lutSize}`,
    "DOMAIN_MIN 0.000000 0.000000 0.000000",
    "DOMAIN_MAX 1.000000 1.000000 1.000000",
  ];

  let shiftAcc = 0.0;
  let clipped = 0;
  const total = lutSize * lutSize * lutSize;

  // Iridas .cube specification: Red varies fastest, Green middle, Blue slowest
  for (let ib = 0; ib < lutSize; ib++) {
    const lb = linRamp[ib];
    const rbSrc = rawRamp[ib];
    for (let ig = 0; ig < lutSize; ig++) {
      const lg = linRamp[ig];
      const rgSrc = rawRamp[ig];
      for (let ir = 0; ir < lutSize; ir++) {
        const lr = linRamp[ir];
        const rrSrc = rawRamp[ir];

        const ar = mIn00 * lr + mIn01 * lg + mIn02 * lb;
        const ag = mIn10 * lr + mIn11 * lg + mIn12 * lb;
        const ab = mIn20 * lr + mIn21 * lg + mIn22 * lb;

        let cr = ar * sr + orr;
        let cg = ag * sg + og;
        let cb = ab * sb + ob;
        cr = cr > 0.0 ? pivot * Math.pow(cr * invPivot, pr) : 0.0;
        cg = cg > 0.0 ? pivot * Math.pow(cg * invPivot, pg) : 0.0;
        cb = cb > 0.0 ? pivot * Math.pow(cb * invPivot, pb) : 0.0;

        const luma = 0.2722287168 * cr + 0.6740817658 * cg + 0.0536895174 * cb;
        cr = Math.max(luma + sat * (cr - luma), 0.0);
        cg = Math.max(luma + sat * (cg - luma), 0.0);
        cb = Math.max(luma + sat * (cb - luma), 0.0);

        const l2 = 0.2722287168 * cr + 0.6740817658 * cg + 0.0536895174 * cb;
        let rn = 0.0;
        let gn = 0.0;
        let bn = 0.0;
        if (l2 > 1e-9) {
          const dmix = (l2 / (l2 + 3.5)) * desatStrength;
          const invDmix = 1.0 - dmix;
          cr = cr * invDmix + l2 * dmix;
          cg = cg * invDmix + l2 * dmix;
          cb = cb * invDmix + l2 * dmix;
          const crP = Math.pow(cr, pExp);
          const cgP = Math.pow(cg, pExp);
          const cbP = Math.pow(cb, pExp);
          rn = peakNits * (crP / (crP + sigmaP)) * (cr / (cr + toe));
          gn = peakNits * (cgP / (cgP + sigmaP)) * (cg / (cg + toe));
          bn = peakNits * (cbP / (cbP + sigmaP)) * (cb / (cb + toe));
        }

        let orE: number;
        let ogE: number;
        let obE: number;
        if (isSdr) {
          const rLin = (mo00 * rn + mo01 * gn + mo02 * bn) * invPeak;
          const gLin = (mo10 * rn + mo11 * gn + mo12 * bn) * invPeak;
          const bLin = (mo20 * rn + mo21 * gn + mo22 * bn) * invPeak;
          if (rLin > 0.999 || gLin > 0.999 || bLin > 0.999 || rLin < 0 || gLin < 0 || bLin < 0) {
            clipped++;
          }
          orE = srgbOetf(clamp(rLin, 0.0, 1.0));
          ogE = srgbOetf(clamp(gLin, 0.0, 1.0));
          obE = srgbOetf(clamp(bLin, 0.0, 1.0));
        } else {
          const rN = mo00 * rn + mo01 * gn + mo02 * bn;
          const gN = mo10 * rn + mo11 * gn + mo12 * bn;
          const bN = mo20 * rn + mo21 * gn + mo22 * bn;
          if (rN < 0 || gN < 0 || bN < 0 || rN > peakNits || gN > peakNits || bN > peakNits) {
            clipped++;
          }
          orE = pqOetfNits(rN);
          ogE = pqOetfNits(gN);
          obE = pqOetfNits(bN);
        }

        shiftAcc += Math.hypot(orE - rrSrc, ogE - rgSrc, obE - rbSrc);
        lines.push(`${orE.toFixed(6)} ${ogE.toFixed(6)} ${obE.toFixed(6)}`);
      }
    }
  }

  const cubeContent = lines.join("\n") + "\n";
  const cubePreview =
    [...lines.slice(0, 24), `# ... (${total - 24} triplets omitted) ...`, ...lines.slice(-6)].join(
      "\n",
    ) + "\n";

  return {
    title: safeTitle,
    lutSize,
    entryCount: total,
    lineCount: lines.length,
    fingerprintHex: computeFingerprintHex(cubeContent),
    meanRgbShift: roundTo(shiftAcc / total, 6),
    clippedEntryPct: roundTo((100.0 * clipped) / total, 2),
    cubePreview,
    cubeContent,
    ascCdlXml: buildAscCdlXml(safeTitle, slope, offset, power, sat),
  };
}

/** Generate subdivided 3D OKLab gamut surface shell triangles for any RGB color space. */
export function buildGamutHullGeometryData(
  space: ColorSpaceId,
  subdivisions = 7,
): { positions: Float32Array; colors: Float32Array } {
  let m = RGB_TO_XYZ[space];
  if (space === "ACEScg") {
    m = mat3Mul(CAT_D60_TO_D65, m);
  }
  const positions: number[] = [];
  const colors: number[] = [];

  const toPoint = (r: number, g: number, b: number): [number, number, number] => {
    const xyz = mat3MulVec(m, [r, g, b]);
    const [L, a, bOk] = xyzD65ToOklab(xyz);
    // Map OKLab (L in [0..1], a/b in [-0.45..0.45]) into Three.js studio coordinates
    return [a * 4.2, (L - 0.5) * 2.8, bOk * 4.2];
  };

  const toColor = (r: number, g: number, b: number): [number, number, number] => {
    const xyz = mat3MulVec(m, [r, g, b]);
    const srgbLin = mat3MulVec(XYZ_TO_RGB.sRGB, xyz);
    return [
      srgbOetf(clamp(srgbLin[0], 0.0, 1.0)),
      srgbOetf(clamp(srgbLin[1], 0.0, 1.0)),
      srgbOetf(clamp(srgbLin[2], 0.0, 1.0)),
    ];
  };

  const faces: readonly ((u: number, v: number) => [number, number, number])[] = [
    (u, v) => [u, v, 0],
    (u, v) => [u, v, 1],
    (u, v) => [u, 0, v],
    (u, v) => [u, 1, v],
    (u, v) => [0, u, v],
    (u, v) => [1, u, v],
  ];

  for (const faceFn of faces) {
    for (let i = 0; i < subdivisions; i++) {
      const u0 = i / subdivisions;
      const u1 = (i + 1) / subdivisions;
      for (let j = 0; j < subdivisions; j++) {
        const v0 = j / subdivisions;
        const v1 = (j + 1) / subdivisions;
        const c00 = faceFn(u0, v0);
        const c10 = faceFn(u1, v0);
        const c11 = faceFn(u1, v1);
        const c01 = faceFn(u0, v1);

        const quad = [c00, c10, c11, c00, c11, c01];
        for (const q of quad) {
          const pt = toPoint(q[0], q[1], q[2]);
          const col = toColor(q[0], q[1], q[2]);
          positions.push(pt[0], pt[1], pt[2]);
          colors.push(col[0], col[1], col[2]);
        }
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
  };
}

export function rgbToCssHex(rgb: readonly [number, number, number]): string {
  const r = Math.round(clamp(rgb[0], 0, 1) * 255)
    .toString(16)
    .padStart(2, "0");
  const g = Math.round(clamp(rgb[1], 0, 1) * 255)
    .toString(16)
    .padStart(2, "0");
  const b = Math.round(clamp(rgb[2], 0, 1) * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${r}${g}${b}`.toUpperCase();
}

// ---------------------------------------------------------------------------
// .cube 3D LUT Parser & Exact Trilinear Interpolation
// ---------------------------------------------------------------------------
export interface ParsedCubeLut {
  readonly lutSize: number;
  readonly table: readonly Vec3[];
}

export function parseCubeLut(cubeText: string): ParsedCubeLut {
  let lutSize = 0;
  const table: [number, number, number][] = [];
  const lines = cubeText.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("LUT_3D_SIZE")) {
      lutSize = Number.parseInt(line.split(/\s+/)[1] ?? "0", 10);
      continue;
    }
    if (
      line.startsWith("TITLE") ||
      line.startsWith("DOMAIN_MIN") ||
      line.startsWith("DOMAIN_MAX") ||
      line.startsWith("LUT_1D_SIZE")
    ) {
      continue;
    }
    const parts = line.split(/\s+/);
    if (parts.length === 3) {
      table.push([Number(parts[0]), Number(parts[1]), Number(parts[2])]);
    }
  }
  if (lutSize < 2 || table.length !== lutSize * lutSize * lutSize) {
    throw new Error(`Invalid .cube 3D LUT payload: size=${lutSize}, entries=${table.length}`);
  }
  return { lutSize, table };
}

export function trilinearLutEval(
  table: readonly Vec3[],
  lutSize: number,
  rgb: Vec3,
): [number, number, number] {
  if (lutSize < 2 || table.length !== lutSize * lutSize * lutSize) {
    throw new Error("LUT table length must equal lutSize ** 3");
  }
  const scale = lutSize - 1;
  const rx = clamp(rgb[0], 0.0, 1.0) * scale;
  const gx = clamp(rgb[1], 0.0, 1.0) * scale;
  const bx = clamp(rgb[2], 0.0, 1.0) * scale;

  const r0 = Math.floor(rx);
  const g0 = Math.floor(gx);
  const b0 = Math.floor(bx);
  const r1 = Math.min(r0 + 1, lutSize - 1);
  const g1 = Math.min(g0 + 1, lutSize - 1);
  const b1 = Math.min(b0 + 1, lutSize - 1);

  const fr = rx - r0;
  const fg = gx - g0;
  const fb = bx - b0;

  const strideG = lutSize;
  const strideB = lutSize * lutSize;
  const sample = (ir: number, ig: number, ib: number): Vec3 =>
    table[ib * strideB + ig * strideG + ir];

  const c000 = sample(r0, g0, b0);
  const c100 = sample(r1, g0, b0);
  const c010 = sample(r0, g1, b0);
  const c110 = sample(r1, g1, b0);
  const c001 = sample(r0, g0, b1);
  const c101 = sample(r1, g0, b1);
  const c011 = sample(r0, g1, b1);
  const c111 = sample(r1, g1, b1);

  const out: [number, number, number] = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const c00 = c000[ch] + (c100[ch] - c000[ch]) * fr;
    const c10 = c010[ch] + (c110[ch] - c010[ch]) * fr;
    const c01 = c001[ch] + (c101[ch] - c001[ch]) * fr;
    const c11 = c011[ch] + (c111[ch] - c011[ch]) * fr;
    const c0 = c00 + (c10 - c00) * fg;
    const c1 = c01 + (c11 - c01) * fg;
    out[ch] = c0 + (c1 - c0) * fb;
  }
  return out;
}

export function evaluateAnalyticalDisplayRgb(
  encodedInput: Vec3,
  grade: GradeParameters,
): [number, number, number] {
  const [slope, offset, power, sat] = computeCdlFromGrade(grade);
  const linIn: Vec3 = [
    srgbEotf(clamp(encodedInput[0], 0.0, 1.0)),
    srgbEotf(clamp(encodedInput[1], 0.0, 1.0)),
    srgbEotf(clamp(encodedInput[2], 0.0, 1.0)),
  ];
  const acesIn = mat3MulVec(RGB_TO_ACESCG[grade.workingSpace], linIn);
  const grdAces = applyCdlAcescg(acesIn, slope, offset, power, sat);
  const [dispEnc] = aces20ToneMapRgb(grdAces, grade.targetDisplay);
  return [dispEnc[0], dispEnc[1], dispEnc[2]];
}
