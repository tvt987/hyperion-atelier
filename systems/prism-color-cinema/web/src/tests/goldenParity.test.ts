import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACESCG_TO_RGB,
  aces20ToneNits,
  acescctDecode,
  acescctEncode,
  AP0_TO_AP1,
  AP0_TO_RGB,
  AP1_TO_AP0,
  applyCdlAcescg,
  CAT_D60_TO_D65,
  CAT_D65_TO_D60,
  CINEMA_LOOK_PRESETS,
  ciede2000,
  computeCdlFromGrade,
  computeGamutCoverage,
  DEFAULT_GRADE,
  exportCubeLut,
  Mat3,
  mat3Mul,
  mat3MulVec,
  parseCubeLut,
  pqOetfNits,
  RGB_TO_ACESCG,
  RGB_TO_AP0,
  runGradePipeline,
  trilinearLutEval,
  Vec3,
} from "../engine/colorScience";

const GOLDEN_PATH = resolve(__dirname, "..", "..", "..", "tests", "golden_vectors.json");

interface GoldenVectors {
  version: string;
  acescct: Array<{ linear: number; encoded: number; decoded: number }>;
  matrices: {
    AP0_TO_AP1: number[][];
    AP1_TO_AP0: number[][];
    CAT_D60_TO_D65: number[][];
    CAT_D65_TO_D60: number[][];
    AP0_TO_sRGB: number[][];
    AP0_TO_DisplayP3: number[][];
    AP0_TO_Rec2020: number[][];
    sRGB_TO_ACEScg: number[][];
    DisplayP3_TO_ACEScg: number[][];
    Rec2020_TO_ACEScg: number[][];
    testVectorLinear: [number, number, number];
    testVectorAP0toAP1: [number, number, number];
    testVectorAP1toRec2020: [number, number, number];
    testVectorAP0toP3: [number, number, number];
  };
  oklabVolumes: Record<
    string,
    { oklabVolumeMilli: number; cie1931CoveragePct: number; cieXyArea: number }
  >;
  ciede2000Sharma: Array<{
    lab1: [number, number, number];
    lab2: [number, number, number];
    deltaE2000: number;
  }>;
  ascCdl: Record<
    string,
    {
      slope: [number, number, number];
      offset: [number, number, number];
      power: [number, number, number];
      saturation: number;
      gradedMidGray: [number, number, number];
      gradedSkin: [number, number, number];
    }
  >;
  colorchecker24: Record<
    string,
    {
      meanDeltaE2000: number;
      maxDeltaE2000: number;
      p95DeltaE2000: number;
      patches: Array<{
        index: number;
        name: string;
        deltaE2000: number;
        gradedSrgb: [number, number, number];
      }>;
    }
  >;
  lutTrilinear: {
    neutral17Sha256: string;
    kodak17Sha256: string;
    neutralSamples: Array<{ input: [number, number, number]; output: [number, number, number] }>;
    kodakSamples: Array<{ input: [number, number, number]; output: [number, number, number] }>;
  };
  aces20ToneScale: Array<{
    ev: number;
    sceneLinear: number;
    sdr100Nits: number;
    hdr1000Nits: number;
    hdr4000Nits: number;
    hdr1000Pq: number;
  }>;
}

const GOLDEN: GoldenVectors = JSON.parse(readFileSync(GOLDEN_PATH, "utf-8"));

function expectMat3Close(actual: Mat3, expected: number[][], digits = 8) {
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      expect(actual[r][c]).toBeCloseTo(expected[r][c], digits);
    }
  }
}

describe("Shared tests/golden_vectors.json Parity — ACEScct Log Encoding/Decoding", () => {
  it.each(GOLDEN.acescct)(
    "matches golden ACEScct encode/decode at scene-linear $linear",
    ({ linear, encoded, decoded }) => {
      const enc = acescctEncode(linear);
      expect(enc).toBeCloseTo(encoded, 10);
      const dec = acescctDecode(enc);
      expect(dec).toBeCloseTo(decoded, 10);
      expect(Math.abs(dec - linear)).toBeLessThan(1e-10);
    },
  );

  it("clamps ACEScct decode cleanly at IEEE half-float 65504.0 ceiling", () => {
    expect(acescctDecode(2.5)).toBe(65504.0);
  });
});

describe("Shared tests/golden_vectors.json Parity — AP0/AP1/Display 3x3 Matrices", () => {
  it("matches exact AP0 <-> AP1 (ACES2065-1 <-> ACEScg) matrices and < 1e-10 roundtrip", () => {
    expectMat3Close(AP0_TO_AP1, GOLDEN.matrices.AP0_TO_AP1, 9);
    expectMat3Close(AP1_TO_AP0, GOLDEN.matrices.AP1_TO_AP0, 9);
    const id = mat3Mul(AP1_TO_AP0, AP0_TO_AP1);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        expect(id[r][c]).toBeCloseTo(r === c ? 1.0 : 0.0, 10);
      }
    }
  });

  it("matches exact Bradford D60 <-> D65 chromatic adaptation matrices", () => {
    expectMat3Close(CAT_D60_TO_D65, GOLDEN.matrices.CAT_D60_TO_D65, 9);
    expectMat3Close(CAT_D65_TO_D60, GOLDEN.matrices.CAT_D65_TO_D60, 9);
  });

  it("matches exact AP0 -> sRGB / DisplayP3 / Rec.2020 and inverse matrices", () => {
    expectMat3Close(AP0_TO_RGB.sRGB, GOLDEN.matrices.AP0_TO_sRGB, 8);
    expectMat3Close(AP0_TO_RGB.DisplayP3, GOLDEN.matrices.AP0_TO_DisplayP3, 8);
    expectMat3Close(AP0_TO_RGB.Rec2020, GOLDEN.matrices.AP0_TO_Rec2020, 8);
    expectMat3Close(RGB_TO_ACESCG.sRGB, GOLDEN.matrices.sRGB_TO_ACEScg, 8);
    expectMat3Close(RGB_TO_ACESCG.DisplayP3, GOLDEN.matrices.DisplayP3_TO_ACEScg, 8);
    expectMat3Close(RGB_TO_ACESCG.Rec2020, GOLDEN.matrices.Rec2020_TO_ACEScg, 8);
  });

  it("preserves exact (1,1,1) neutral gray across AP0 <-> AP1 <-> Display spaces", () => {
    const ones: Vec3 = [1, 1, 1];
    for (const m of [
      AP0_TO_AP1,
      AP1_TO_AP0,
      AP0_TO_RGB.sRGB,
      AP0_TO_RGB.DisplayP3,
      AP0_TO_RGB.Rec2020,
      RGB_TO_AP0.sRGB,
      RGB_TO_AP0.DisplayP3,
      RGB_TO_AP0.Rec2020,
    ]) {
      const out = mat3MulVec(m, ones);
      expect(out[0]).toBeCloseTo(1.0, 9);
      expect(out[1]).toBeCloseTo(1.0, 9);
      expect(out[2]).toBeCloseTo(1.0, 9);
    }
  });

  it("matches exact vector projections across AP0/AP1/DisplayP3/Rec2020", () => {
    const v = GOLDEN.matrices.testVectorLinear;
    const ap1 = mat3MulVec(AP0_TO_AP1, v);
    const rec2020 = mat3MulVec(ACESCG_TO_RGB.Rec2020, v);
    const p3 = mat3MulVec(AP0_TO_RGB.DisplayP3, v);
    for (let i = 0; i < 3; i++) {
      expect(ap1[i]).toBeCloseTo(GOLDEN.matrices.testVectorAP0toAP1[i], 8);
      expect(rec2020[i]).toBeCloseTo(GOLDEN.matrices.testVectorAP1toRec2020[i], 8);
      expect(p3[i]).toBeCloseTo(GOLDEN.matrices.testVectorAP0toP3[i], 8);
    }
  });
});

describe("Shared tests/golden_vectors.json Parity — OKLab Volumes, CIEDE2000 & ASC-CDL", () => {
  it("matches OKLab gamut volume ordering Vol(sRGB) < Vol(P3) < Vol(Rec2020) < Vol(ACEScg)", () => {
    const cov = computeGamutCoverage();
    const bySpace = Object.fromEntries(cov.spaces.map((s) => [s.space, s]));
    expect(bySpace.sRGB.oklabVolumeMilli).toBeLessThan(bySpace.DisplayP3.oklabVolumeMilli);
    expect(bySpace.DisplayP3.oklabVolumeMilli).toBeLessThan(bySpace.Rec2020.oklabVolumeMilli);
    expect(bySpace.Rec2020.oklabVolumeMilli).toBeLessThan(bySpace.ACEScg.oklabVolumeMilli);
    for (const [space, exp] of Object.entries(GOLDEN.oklabVolumes)) {
      expect(bySpace[space].oklabVolumeMilli).toBeCloseTo(exp.oklabVolumeMilli, 2);
      expect(bySpace[space].cie1931CoveragePct).toBeCloseTo(exp.cie1931CoveragePct, 2);
      expect(bySpace[space].cieXyArea).toBeCloseTo(exp.cieXyArea, 5);
    }
  });

  it.each(GOLDEN.ciede2000Sharma)(
    "matches ISO/CIE CIEDE2000 Sharma pair to < 1e-6 ($deltaE2000)",
    ({ lab1, lab2, deltaE2000 }) => {
      expect(Math.abs(ciede2000(lab1, lab2) - deltaE2000)).toBeLessThan(1e-6);
    },
  );

  it.each(Object.entries(GOLDEN.ascCdl))(
    "matches ASC-CDL SOP + Sat + MidGray + Skin parity for preset %s",
    (presetId, exp) => {
      const preset = CINEMA_LOOK_PRESETS.find((p) => p.id === presetId)!;
      const [slope, offset, power, sat] = computeCdlFromGrade(preset.grade);
      for (let i = 0; i < 3; i++) {
        expect(slope[i]).toBeCloseTo(exp.slope[i], 6);
        expect(offset[i]).toBeCloseTo(exp.offset[i], 6);
        expect(power[i]).toBeCloseTo(exp.power[i], 6);
      }
      expect(sat).toBeCloseTo(exp.saturation, 6);
      const mid = applyCdlAcescg([0.18, 0.18, 0.18], slope, offset, power, sat);
      const skin = applyCdlAcescg([0.42, 0.27, 0.19], slope, offset, power, sat);
      for (let i = 0; i < 3; i++) {
        expect(mid[i]).toBeCloseTo(exp.gradedMidGray[i], 6);
        expect(skin[i]).toBeCloseTo(exp.gradedSkin[i], 6);
      }
    },
  );

  it.each(["kodak-2383", "teal-amber"] as const)(
    "matches all 24 MacBeth ColorChecker CIEDE2000 patches identically for %s",
    (presetId) => {
      const preset = CINEMA_LOOK_PRESETS.find((p) => p.id === presetId)!;
      const res = runGradePipeline(preset.grade, false);
      const exp = GOLDEN.colorchecker24[presetId];
      expect(res.meanDeltaE2000).toBeCloseTo(exp.meanDeltaE2000, 4);
      expect(res.maxDeltaE2000).toBeCloseTo(exp.maxDeltaE2000, 4);
      expect(res.p95DeltaE2000).toBeCloseTo(exp.p95DeltaE2000, 4);
      expect(res.patches).toHaveLength(24);
      for (let i = 0; i < 24; i++) {
        expect(Math.abs(res.patches[i].deltaE2000 - exp.patches[i].deltaE2000)).toBeLessThan(1e-4);
        for (let c = 0; c < 3; c++) {
          expect(res.patches[i].gradedSrgb[c]).toBeCloseTo(exp.patches[i].gradedSrgb[c], 4);
        }
      }
    },
  );
});

describe("Shared tests/golden_vectors.json Parity — .cube 3D LUT Trilinear & ACES 2.0 Tone Scale", () => {
  const neutralExport = exportCubeLut("Parity_17", 17, DEFAULT_GRADE);
  const neutralParsed = parseCubeLut(neutralExport.cubeContent);
  const kodakPreset = CINEMA_LOOK_PRESETS.find((p) => p.id === "kodak-2383")!;
  const kodakExport = exportCubeLut("Kodak2383_17", 17, kodakPreset.grade);
  const kodakParsed = parseCubeLut(kodakExport.cubeContent);

  it("matches Python SHA-256 bit-for-bit on Neutral and Kodak 2383 17x17x17 .cube LUTs", () => {
    const shaN = createHash("sha256").update(neutralExport.cubeContent, "utf8").digest("hex");
    const shaK = createHash("sha256").update(kodakExport.cubeContent, "utf8").digest("hex");
    expect(shaN).toBe(GOLDEN.lutTrilinear.neutral17Sha256);
    expect(shaK).toBe(GOLDEN.lutTrilinear.kodak17Sha256);
  });

  it.each(GOLDEN.lutTrilinear.neutralSamples)(
    "matches trilinear neutral 17x17x17 .cube LUT eval at $input",
    ({ input, output }) => {
      const actual = trilinearLutEval(neutralParsed.table, neutralParsed.lutSize, input);
      for (let c = 0; c < 3; c++) {
        expect(Math.abs(actual[c] - output[c])).toBeLessThan(1e-6);
      }
    },
  );

  it.each(GOLDEN.lutTrilinear.kodakSamples)(
    "matches trilinear Kodak 2383 17x17x17 .cube LUT eval at $input",
    ({ input, output }) => {
      const actual = trilinearLutEval(kodakParsed.table, kodakParsed.lutSize, input);
      for (let c = 0; c < 3; c++) {
        expect(Math.abs(actual[c] - output[c])).toBeLessThan(1e-6);
      }
    },
  );

  it.each(GOLDEN.aces20ToneScale)(
    "matches ACES 2.0 SDR/HDR1000/HDR4000 tone scale at $ev EV",
    ({ sceneLinear, sdr100Nits, hdr1000Nits, hdr4000Nits, hdr1000Pq }) => {
      expect(aces20ToneNits(sceneLinear, "SDR_100")).toBeCloseTo(sdr100Nits, 4);
      expect(aces20ToneNits(sceneLinear, "HDR_PQ_1000")).toBeCloseTo(hdr1000Nits, 4);
      expect(aces20ToneNits(sceneLinear, "HDR_PQ_4000")).toBeCloseTo(hdr4000Nits, 4);
      expect(pqOetfNits(aces20ToneNits(sceneLinear, "HDR_PQ_1000"))).toBeCloseTo(hdr1000Pq, 5);
    },
  );
});
