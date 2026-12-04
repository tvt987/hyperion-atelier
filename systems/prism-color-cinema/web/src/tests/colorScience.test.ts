import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACESCG_TO_RGB,
  aces20ToneMapRgb,
  aces20ToneNits,
  applyCdlAcescg,
  buildAscCdlXml,
  buildGamutHullGeometryData,
  buildToneCurveSamples,
  CAT_D60_TO_D65,
  CAT_D65_TO_D60,
  CINEMA_LOOK_PRESETS,
  ciede2000,
  computeCdlFromGrade,
  computeGamutCoverage,
  DEFAULT_GRADE,
  deltaEOklab,
  exportCubeLut,
  MACBETH_PATCHES,
  mat3Inv,
  mat3Mul,
  mat3MulVec,
  oklabToOklch,
  oklabToXyzD65,
  pqEotfNits,
  pqOetfNits,
  RGB_TO_ACESCG,
  RGB_TO_XYZ,
  rgbToCssHex,
  runGradePipeline,
  SPACE_ORDER,
  SPECTRAL_LOCUS_XY,
  srgbEotf,
  srgbOetf,
  transformColor,
  WHITE_D60_XY,
  WHITE_D60_XYZ,
  WHITE_D65_XY,
  WHITE_D65_XYZ,
  XYZ_TO_RGB,
  xyzD65ToCielab,
  xyzD65ToOklab,
  xyzToXyY,
} from "../engine/colorScience";
import { TRANSLATIONS } from "../i18n/translations";

describe("Color Space Primaries & Bradford Chromatic Adaptation", () => {
  it.each(SPACE_ORDER)("derives exact RGB<->XYZ inverse identity for %s", (space) => {
    const prod = mat3Mul(RGB_TO_XYZ[space], XYZ_TO_RGB[space]);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        expect(prod[r][c]).toBeCloseTo(r === c ? 1.0 : 0.0, 9);
      }
    }
  });

  it("maps unit white (1,1,1) to D65 for display spaces and D60 for ACEScg", () => {
    for (const sp of ["sRGB", "DisplayP3", "Rec2020"] as const) {
      const xyz = mat3MulVec(RGB_TO_XYZ[sp], [1, 1, 1]);
      expect(xyz[0]).toBeCloseTo(WHITE_D65_XYZ[0], 8);
      expect(xyz[1]).toBeCloseTo(WHITE_D65_XYZ[1], 8);
      expect(xyz[2]).toBeCloseTo(WHITE_D65_XYZ[2], 8);
    }
    const acesW = mat3MulVec(RGB_TO_XYZ.ACEScg, [1, 1, 1]);
    expect(acesW[0]).toBeCloseTo(WHITE_D60_XYZ[0], 8);
    expect(acesW[1]).toBeCloseTo(WHITE_D60_XYZ[1], 8);
    expect(acesW[2]).toBeCloseTo(WHITE_D60_XYZ[2], 8);
  });

  it("performs exact Bradford D60 <-> D65 chromatic adaptation roundtrip", () => {
    const d65 = mat3MulVec(CAT_D60_TO_D65, WHITE_D60_XYZ);
    expect(d65[0]).toBeCloseTo(WHITE_D65_XYZ[0], 9);
    expect(d65[1]).toBeCloseTo(WHITE_D65_XYZ[1], 9);
    expect(d65[2]).toBeCloseTo(WHITE_D65_XYZ[2], 9);

    const id = mat3Mul(CAT_D65_TO_D60, CAT_D60_TO_D65);
    expect(id[0][0]).toBeCloseTo(1.0, 10);
    expect(id[1][1]).toBeCloseTo(1.0, 10);
    expect(id[2][2]).toBeCloseTo(1.0, 10);
    expect(id[0][1]).toBeCloseTo(0.0, 10);
  });

  it.each(SPACE_ORDER)("roundtrips linear RGB through ACEScg bridge for %s", (space) => {
    const sample = [0.42, 0.61, 0.19] as const;
    const aces = mat3MulVec(RGB_TO_ACESCG[space], sample);
    const back = mat3MulVec(ACESCG_TO_RGB[space], aces);
    expect(back[0]).toBeCloseTo(sample[0], 8);
    expect(back[1]).toBeCloseTo(sample[1], 8);
    expect(back[2]).toBeCloseTo(sample[2], 8);
  });

  it("throws on singular 3x3 matrix inversion", () => {
    expect(() =>
      mat3Inv([
        [1, 0, 0],
        [0, 0, 0],
        [0, 0, 1],
      ]),
    ).toThrow(/Singular/);
  });

  it("matches AMPAS AP1 luminance weights summing to 1.0", () => {
    const rowY = RGB_TO_XYZ.ACEScg[1];
    expect(rowY[0]).toBeCloseTo(0.2722287, 5);
    expect(rowY[1]).toBeCloseTo(0.6740818, 5);
    expect(rowY[2]).toBeCloseTo(0.0536895, 5);
    expect(rowY[0] + rowY[1] + rowY[2]).toBeCloseTo(1.0, 9);
  });
});

describe("Transfer Functions, OKLab/OKLCh & ISO CIEDE2000", () => {
  it.each([0.0, 0.002, 0.04, 0.18, 0.5, 0.85, 1.0])(
    "roundtrips sRGB OETF/EOTF at %f",
    (v) => {
      expect(srgbEotf(srgbOetf(v))).toBeCloseTo(v, 9);
      expect(srgbOetf(srgbEotf(v))).toBeCloseTo(v, 9);
    },
  );

  it.each([0.0, 0.5, 10.0, 100.0, 203.0, 1000.0, 4000.0, 10000.0])(
    "roundtrips SMPTE ST 2084 PQ OETF/EOTF at %f nits",
    (nits) => {
      const sig = pqOetfNits(nits);
      expect(sig).toBeGreaterThanOrEqual(0);
      expect(sig).toBeLessThanOrEqual(1);
      expect(pqEotfNits(sig)).toBeCloseTo(nits, 2);
    },
  );

  it("matches published SMPTE ST 2084 PQ reference levels", () => {
    expect(pqOetfNits(100)).toBeCloseTo(0.5081, 3);
    expect(pqOetfNits(1000)).toBeCloseTo(0.7518, 3);
    expect(pqOetfNits(4000)).toBeCloseTo(0.9026, 3);
  });

  it("matches Bjorn Ottosson published OKLab vectors & exact inverse", () => {
    const okW = xyzD65ToOklab(WHITE_D65_XYZ);
    expect(okW[0]).toBeCloseTo(1.0, 3);
    expect(okW[1]).toBeCloseTo(0.0, 3);
    expect(okW[2]).toBeCloseTo(0.0, 3);

    const okX = xyzD65ToOklab([1, 0, 0]);
    expect(okX[0]).toBeCloseTo(0.45, 2);
    expect(okX[1]).toBeCloseTo(1.236, 2);
    expect(okX[2]).toBeCloseTo(-0.019, 2);

    const sample = [0.35, 0.42, 0.28] as const;
    const roundtrip = oklabToXyzD65(xyzD65ToOklab(sample));
    expect(roundtrip[0]).toBeCloseTo(sample[0], 6);
    expect(roundtrip[1]).toBeCloseTo(sample[1], 6);
    expect(roundtrip[2]).toBeCloseTo(sample[2], 6);
  });

  it("handles CIE xyY white/black and OKLCh chroma/hue", () => {
    const w = xyzToXyY(WHITE_D65_XYZ, WHITE_D65_XY);
    expect(w[0]).toBeCloseTo(WHITE_D65_XY[0], 6);
    expect(w[1]).toBeCloseTo(WHITE_D65_XY[1], 6);
    expect(xyzToXyY([0, 0, 0], WHITE_D60_XY)).toEqual([WHITE_D60_XY[0], WHITE_D60_XY[1], 0]);

    const lch = oklabToOklch([0.65, 0.1, -0.1]);
    expect(lch[2]).toBeCloseTo(315.0, 4);
    expect(oklabToOklch([0.5, 0, 0])).toEqual([0.5, 0, 0]);
  });

  it.each([
    [[50.0, 2.6772, -79.7751], [50.0, 0.0, -82.7485], 2.0425],
    [[50.0, 3.1571, -77.2803], [50.0, 0.0, -82.7485], 2.8615],
    [[50.0, 2.8361, -74.02], [50.0, 0.0, -82.7485], 3.4412],
    [[50.0, -1.3802, -84.2814], [50.0, 0.0, -82.7485], 1.0],
    [[50.0, 0.0, 0.0], [50.0, 0.0, 0.0], 0.0],
  ] as const)("matches Sharma CIEDE2000 reference pair -> %f", (a, b, expected) => {
    expect(ciede2000(a, b)).toBeCloseTo(expected, 3);
  });

  it("validates CIELAB white/black and OKLab deltaE", () => {
    const labW = xyzD65ToCielab(WHITE_D65_XYZ);
    expect(labW[0]).toBeCloseTo(100, 5);
    expect(labW[1]).toBeCloseTo(0, 5);
    expect(labW[2]).toBeCloseTo(0, 5);
    expect(xyzD65ToCielab([0, 0, 0])).toEqual([0, 0, 0]);
    expect(deltaEOklab([0.5, 0, 0], [0.6, 0, 0])).toBeCloseTo(10.0, 6);
  });
});

describe("ACES 2.0 Tone Mapping, CDL & 1:1 Python Golden Parity", () => {
  it.each([
    ["SDR_100", 18.0, 100.0],
    ["HDR_PQ_1000", 20.0, 1000.0],
    ["HDR_PQ_4000", 22.0, 4000.0],
  ] as const)("anchors 0.18 mid-gray & enforces strict monotonicity for %s", (target, mid, peak) => {
    expect(aces20ToneNits(0, target)).toBe(0);
    expect(aces20ToneNits(0.18, target)).toBeCloseTo(mid, 4);
    let prev = -1;
    for (let ev = -7; ev <= 11; ev++) {
      const nits = aces20ToneNits(0.18 * Math.pow(2, ev), target);
      expect(nits).toBeGreaterThan(prev);
      expect(nits).toBeLessThan(peak);
      prev = nits;
    }
  });

  it("ensures HDR 4000 > HDR 1000 > SDR 100 highlight headroom and toneMap bounds", () => {
    expect(aces20ToneNits(4, "HDR_PQ_4000")).toBeGreaterThan(aces20ToneNits(4, "HDR_PQ_1000"));
    expect(aces20ToneNits(4, "HDR_PQ_1000")).toBeGreaterThan(aces20ToneNits(4, "SDR_100"));
    const [enc, prev] = aces20ToneMapRgb([6.0, 3.0, 1.0], "HDR_PQ_4000");
    for (const c of [...enc, ...prev]) {
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(1);
    }
  });

  it("preserves exact neutral CDL identity and desaturates at sat=0", () => {
    const [slope, offset, power, sat] = computeCdlFromGrade(DEFAULT_GRADE);
    expect(slope).toEqual([1, 1, 1]);
    expect(offset).toEqual([0, 0, 0]);
    expect(power).toEqual([1, 1, 1]);
    expect(sat).toBe(1);
    const pt = [0.25, 0.44, 0.12] as const;
    const res = applyCdlAcescg(pt, slope, offset, power, sat);
    expect(res[0]).toBeCloseTo(pt[0], 8);
    expect(res[1]).toBeCloseTo(pt[1], 8);
    expect(res[2]).toBeCloseTo(pt[2], 8);

    const gray = applyCdlAcescg([0.9, 0.2, 0.1], [1, 1, 1], [0, 0, 0], [1, 1, 1], 0);
    expect(gray[0]).toBeCloseTo(gray[1], 8);
    expect(gray[1]).toBeCloseTo(gray[2], 8);
  });

  it("matches Python backend 1:1 golden fixture for transformColor (sRGB -> ACEScg)", () => {
    const t = transformColor([0.75, 0.42, 0.18], "sRGB", "ACEScg", false);
    expect(t.bradfordAdapted).toBe(true);
    expect(t.xyzD65[0]).toBeCloseTo(0.273073, 5);
    expect(t.xyzD65[1]).toBeCloseTo(0.218431, 5);
    expect(t.xyzD60[0]).toBeCloseTo(0.277165, 5);
    expect(t.cieXyY[0]).toBeCloseTo(0.501024, 5);
    expect(t.oklab[0]).toBeCloseTo(0.612947, 5);
    expect(t.oklch[2]).toBeCloseTo(53.2066, 3);
    expect(t.targetLinearRgb[0]).toBeCloseTo(0.371664, 5);
    expect(t.targetLinearRgb[1]).toBeCloseTo(0.17204, 5);
    expect(t.targetLinearRgb[2]).toBeCloseTo(0.050583, 5);
  });

  it("matches Python backend 1:1 golden fixture for Gamut Coverage & OKLab Volume", () => {
    const cov = computeGamutCoverage();
    const bySpace = Object.fromEntries(cov.spaces.map((s) => [s.space, s]));
    expect(bySpace.sRGB.oklabVolumeMilli).toBeCloseTo(48.33, 2);
    expect(bySpace.DisplayP3.oklabVolumeMilli).toBeCloseTo(65.72, 2);
    expect(bySpace.Rec2020.oklabVolumeMilli).toBeCloseTo(95.88, 2);
    expect(bySpace.ACEScg.oklabVolumeMilli).toBeCloseTo(102.12, 2);
    expect(bySpace.sRGB.cie1931CoveragePct).toBeCloseTo(33.91, 2);
    expect(bySpace.ACEScg.cie1931CoveragePct).toBeCloseTo(68.18, 2);
    expect(cov.spectralLocusXy.length).toBe(SPECTRAL_LOCUS_XY.length);
  });

  it("matches Python backend 1:1 golden fixture for Teal & Amber Grade Pipeline", () => {
    const tealAmber = CINEMA_LOOK_PRESETS.find((p) => p.id === "teal-amber")!;
    const res = runGradePipeline(tealAmber.grade, true, 9);
    expect(res.patches).toHaveLength(24);
    expect(res.toneCurve).toHaveLength(34);
    expect(res.paradeScopes).toHaveLength(48);
    expect(res.lattice).toHaveLength(729);
    expect(res.meanDeltaE2000).toBeCloseTo(7.0157, 3);
    expect(res.maxDeltaE2000).toBeCloseTo(12.185, 3);
    expect(res.p95DeltaE2000).toBeCloseTo(10.7395, 3);
    expect(res.cdlSlope[0]).toBeCloseTo(1.34158, 4);
    expect(res.patches[0].deltaE2000).toBeCloseTo(9.8072, 3);
    expect(res.patches[6].deltaE2000).toBeCloseTo(5.1601, 3);
  });

  it("matches Python backend BIT-FOR-BIT SHA-256 for 17x17x17 .cube LUT export", () => {
    const exp = exportCubeLut("Parity_17", 17, DEFAULT_GRADE);
    expect(exp.entryCount).toBe(4913);
    expect(exp.meanRgbShift).toBeCloseTo(0.171699, 5);
    expect(exp.clippedEntryPct).toBeCloseTo(65.64, 2);
    const sha256 = createHash("sha256").update(exp.cubeContent, "utf8").digest("hex");
    expect(sha256).toBe("3c2a1ac51dfb50661ec2182b15c97b7363a5e9b1fc937f79875a7b3d942a78bb");
  });

  it("exports valid Iridas 33x33x33 (35,937 entries) .cube LUT in Red-fastest order", () => {
    const exp = exportCubeLut("Master_ACES20_33", 33, DEFAULT_GRADE);
    expect(exp.entryCount).toBe(35937);
    const lines = exp.cubeContent.trim().split("\n");
    expect(lines[1]).toBe('TITLE "Master_ACES20_33"');
    expect(lines).toContain("LUT_3D_SIZE 33");
    expect(lines).toContain("DOMAIN_MIN 0.000000 0.000000 0.000000");
    expect(lines).toContain("DOMAIN_MAX 1.000000 1.000000 1.000000");

    const dataLines = lines.filter(
      (ln) => !ln.startsWith("#") && !ln.startsWith("TITLE") && !ln.startsWith("LUT_") && !ln.startsWith("DOMAIN_"),
    );
    expect(dataLines).toHaveLength(35937);
    const [r0, g0, b0] = dataLines[0].split(" ").map(Number);
    expect([r0, g0, b0]).toEqual([0, 0, 0]);
    const [rRed, gRed, bRed] = dataLines[32].split(" ").map(Number);
    expect(rRed).toBeGreaterThan(gRed);
    expect(rRed).toBeGreaterThan(bRed);
    const [rGrn, gGrn, bGrn] = dataLines[32 * 33].split(" ").map(Number);
    expect(gGrn).toBeGreaterThan(rGrn);
    expect(gGrn).toBeGreaterThan(bGrn);
  });

  it("escapes XML special characters cleanly in ASC-CDL v1.2 export", () => {
    const xml = buildAscCdlXml('Reel <1> & "Hero"', [1.1, 1.0, 0.9], [0, 0, 0], [1, 1, 1], 1.15);
    expect(xml).toContain("&lt;1&gt; &amp; &quot;Hero&quot;");
    expect(xml).toContain('xmlns="urn:ASC:CDL:v1.01"');
    expect(xml).toContain("<Slope>1.100000 1.000000 0.900000</Slope>");
    expect(xml).toContain("<Saturation>1.150000</Saturation>");
  });

  it("generates finite 3D OKLab gamut hull meshes and valid hex colors", () => {
    for (const sp of SPACE_ORDER) {
      const hull = buildGamutHullGeometryData(sp, 5);
      expect(hull.positions.length).toBe(6 * 5 * 5 * 6 * 3);
      expect(hull.colors.length).toBe(hull.positions.length);
      expect(Number.isFinite(hull.positions[0])).toBe(true);
    }
    expect(rgbToCssHex([1, 0.5, 0])).toBe("#FF8000");
    expect(MACBETH_PATCHES).toHaveLength(24);
    expect(buildToneCurveSamples()).toHaveLength(34);
  });
});

describe("Bilingual i18n, Strict OWASP CSP, Zero-SAST & Zero-Emoji Guards", () => {
  it("maintains exact EN/VI translation key symmetry with zero empty values", () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const viKeys = Object.keys(TRANSLATIONS.vi).sort();
    expect(viKeys).toEqual(enKeys);
    for (const k of enKeys) {
      expect(TRANSLATIONS.en[k as keyof typeof TRANSLATIONS.en].trim().length).toBeGreaterThan(0);
      expect(TRANSLATIONS.vi[k as keyof typeof TRANSLATIONS.vi].trim().length).toBeGreaterThan(0);
    }
  });

  it("contains ZERO UI emojis across translations, presets, and TSX source files", () => {
    const emojiRe = /\p{Extended_Pictographic}/u;
    for (const lang of ["en", "vi"] as const) {
      for (const val of Object.values(TRANSLATIONS[lang])) {
        expect(emojiRe.test(val)).toBe(false);
      }
    }
    for (const preset of CINEMA_LOOK_PRESETS) {
      expect(emojiRe.test(preset.labelEn)).toBe(false);
      expect(emojiRe.test(preset.labelVi)).toBe(false);
    }
    const srcRoot = join(process.cwd(), "src");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".tsx") || entry.name.endsWith(".ts")) files.push(full);
      }
    };
    walk(srcRoot);
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      expect(emojiRe.test(content)).toBe(false);
    }
  });

  it("enforces Strict OWASP CSP with zero unsafe-eval and zero SAST sinks", () => {
    const html = readFileSync(join(process.cwd(), "index.html"), "utf8");
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("script-src 'self'");
    expect(html).toContain("object-src 'none'");
    expect(html).not.toContain("unsafe-eval");

    const srcRoot = join(process.cwd(), "src");
    const checkDir = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== "tests") checkDir(full);
        } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
          const code = readFileSync(full, "utf8");
          expect(code).not.toContain("dangerouslySetInnerHTML");
          expect(code).not.toContain(".innerHTML");
          expect(code).not.toContain("document.write");
          expect(code).not.toMatch(/\beval\s*\(/);
          expect(code).not.toMatch(/\bnew\s+Function\s*\(/);
        }
      }
    };
    checkDir(srcRoot);
  });
});
