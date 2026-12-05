import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildFullXyzCsv,
  computeAuvSwathAndBudget,
  computeSoundSpeedProfile,
  exportBathymetryBundle,
  findSofarAxis,
  mackenzieSoundSpeed,
  resolveProvinceConfig,
  seabedDepthM,
  soundSpeedAtDepth,
  soundSpeedGradient,
  thorpAbsorptionDbPerKm,
  traceAcousticRays,
  transmissionLossDb,
  wenzAmbientNoiseSpectralDb,
  type OceanProvince,
  type SitePreset,
} from "./sonarAcoustics";
import { TRANSLATIONS } from "../i18n/translations";

// ---------------------------------------------------------------------------
// 1. Exact 1:1 Python Golden Parity Verification (12 tests)
// ---------------------------------------------------------------------------

describe("Python <-> TypeScript 1:1 Golden Parity", () => {
  it("matches Python Mackenzie (1981) at T=20C, S=35PSU, z=1000m", () => {
    expect(mackenzieSoundSpeed(20.0, 35.0, 1000.0)).toBeCloseTo(1537.916422, 6);
  });

  it("matches Python Thorp (1967) absorption at 120 kHz", () => {
    expect(thorpAbsorptionDbPerKm(120.0)).toBeCloseTo(38.3216410102902, 6);
  });

  it("matches Python Mariana Trench & Hydrothermal Seamount elevation", () => {
    expect(seabedDepthM(-175.0, 0.0, "MARIANA_HYDROTHERMAL")).toBeCloseTo(
      3778.7683338854354,
      6
    );
    expect(seabedDepthM(205.0, -35.0, "MARIANA_HYDROTHERMAL")).toBeCloseTo(
      2524.46834407967,
      6
    );
  });

  it("matches Python Pacific Temperate SSP & SOFAR axis", () => {
    const ssp = computeSoundSpeedProfile({ province: "PACIFIC_TEMPERATE" });
    expect(ssp.sofarAxisDepthM).toBe(1023.0);
    expect(ssp.sofarMinSpeedMs).toBeCloseTo(1478.9042, 4);
    expect(ssp.surfaceSpeedMs).toBeCloseTo(1526.589, 4);
    expect(ssp.bottomSpeedMs).toBeCloseTo(1523.5823, 4);
    expect(ssp.criticalDepthM).toBeNull();
  });

  it("matches Python North Atlantic Deep SOFAR axis", () => {
    const ssp = computeSoundSpeedProfile({ province: "NORTH_ATLANTIC_DEEP" });
    expect(ssp.sofarAxisDepthM).toBe(1204.0);
    expect(ssp.sofarMinSpeedMs).toBeCloseTo(1486.3938, 4);
  });

  it("matches Python Equatorial Trench SOFAR axis", () => {
    const ssp = computeSoundSpeedProfile({ province: "EQUATORIAL_TRENCH" });
    expect(ssp.sofarAxisDepthM).toBe(941.0);
    expect(ssp.sofarMinSpeedMs).toBeCloseTo(1475.3755, 4);
  });

  it("matches Python Polar Arctic Duct surface channel", () => {
    const ssp = computeSoundSpeedProfile({ province: "POLAR_ARCTIC_DUCT" });
    expect(ssp.sofarAxisDepthM).toBe(0.0);
    expect(ssp.sofarMinSpeedMs).toBeCloseTo(1439.858, 4);
  });

  it("matches Python Snell RK4 SOFAR ray trace counts, endpoint & travel time", () => {
    const rt = traceAcousticRays({
      province: "PACIFIC_TEMPERATE",
      sourceDepthM: 950.0,
    });
    expect(rt.sofarTrappedCount).toBe(13);
    expect(rt.bottomBounceCount).toBe(2);
    expect(rt.rays[0].points[rt.rays[0].points.length - 1].depthM).toBeCloseTo(
      3272.66,
      1
    );
    expect(rt.rays[7].travelTimeS).toBeCloseTo(27.0469, 3);
    expect(rt.maxSnellInvariantDrift).toBeLessThan(1e-6);
  });

  it("matches Python Equatorial shallow-source acoustic shadow zone", () => {
    const rt = traceAcousticRays({
      province: "EQUATORIAL_TRENCH",
      sourceDepthM: 170.0,
      fanHalfAngleDeg: 6.0,
      numRays: 9,
    });
    expect(rt.shadowZone.detected).toBe(true);
    expect(rt.shadowZone.shadowFraction).toBeCloseTo(0.6391, 4);
    expect(rt.shadowZone.startRangeKm).toBe(2.0);
    expect(rt.shadowZone.endRangeKm).toBe(32.0);
  });

  it("matches Python Active Sonar Budget (120 kHz default)", () => {
    const res = computeAuvSwathAndBudget();
    expect(res.sonarBudget.absorptionDbPerKm).toBeCloseTo(38.3216, 4);
    expect(res.sonarBudget.ambientNoiseLevelDb).toBeCloseTo(63.267, 3);
    expect(res.sonarBudget.snrDb).toBeCloseTo(13.621, 3);
    expect(res.sonarBudget.signalExcessDb).toBeCloseTo(1.621, 3);
    expect(res.sonarBudget.maxDetectionRangeM).toBeCloseTo(615.41, 2);
  });

  it("matches Python Multibeam AUV Swath Geometry (default)", () => {
    const { swathGeometry: sw } = computeAuvSwathAndBudget();
    expect(sw.swathWidthM).toBeCloseTo(415.69, 2);
    expect(sw.nadirFootprintAcrossM).toBeCloseTo(2.094, 3);
    expect(sw.outerFootprintAcrossM).toBeCloseTo(8.378, 3);
    expect(sw.maxPingRateHz).toBeCloseTo(2.732, 3);
    expect(sw.areaCoverageRateKm2Hr).toBeCloseTo(2.3944, 4);
    expect(sw.enduranceHours).toBeCloseTo(38.1, 2);
    expect(sw.beams[0].beamSnrDb).toBeCloseTo(-7.86, 2);
  });

  it("matches Python GeoTIFF Metadata, Stats, GeoTransform & XYZ Preview", () => {
    const exp = exportBathymetryBundle();
    expect(exp.stats.minDepthM).toBeCloseTo(2532.9, 2);
    expect(exp.stats.maxDepthM).toBeCloseTo(3895.38, 2);
    expect(exp.stats.meanDepthM).toBeCloseTo(3317.02, 2);
    expect(exp.stats.stdDevM).toBeCloseTo(257.93, 2);
    expect(exp.geotiffMetadata.geotransform[0]).toBeCloseTo(142.5862022, 6);
    expect(exp.geotiffMetadata.geotransform[5]).toBeCloseTo(-0.00046868, 7);
    expect(exp.xyzPreviewLines[0]).toBe("142.586202,11.378690,-3250.20,-17.76");
    expect(exp.surveyTrack.length).toBe(8);
  });
});

// ---------------------------------------------------------------------------
// 2. Mackenzie SSP & Ocean Physics Invariants (11 tests)
// ---------------------------------------------------------------------------

describe("Mackenzie (1981) SSP & Ocean Profile Physics", () => {
  it("computes exact 1448.96 m/s at T=0, S=35, z=0", () => {
    expect(mackenzieSoundSpeed(0, 35, 0)).toBeCloseTo(1448.96, 6);
  });

  it("increases sound speed monotonically with hydrostatic pressure", () => {
    const zs = [0, 500, 1000, 2000, 4000, 6000];
    const cs = zs.map((z) => mackenzieSoundSpeed(2.0, 34.7, z));
    for (let i = 0; i < cs.length - 1; i++) {
      expect(cs[i]).toBeLessThan(cs[i + 1]);
    }
  });

  it("increases sound speed with salinity and temperature", () => {
    expect(mackenzieSoundSpeed(10, 38, 500)).toBeGreaterThan(
      mackenzieSoundSpeed(10, 30, 500) + 8
    );
    expect(mackenzieSoundSpeed(26, 35, 50)).toBeGreaterThan(
      mackenzieSoundSpeed(2, 35, 50) + 65
    );
  });

  it("flips vertical gradient sign across the SOFAR axis", () => {
    const cfg = resolveProvinceConfig("PACIFIC_TEMPERATE");
    const [axisZ] = findSofarAxis(cfg, 4000);
    expect(soundSpeedGradient(axisZ - 350, cfg)).toBeLessThan(0);
    expect(soundSpeedGradient(axisZ + 600, cfg)).toBeGreaterThan(0);
  });

  it("resolves positive sonic layer depth in warm isothermal mixed layer", () => {
    const res = computeSoundSpeedProfile({
      province: "PACIFIC_TEMPERATE",
      mixedLayerDepthM: 140,
    });
    expect(res.sonicLayerDepthM).toBeGreaterThan(20);
    expect(res.thermoclineMaxGradientSInv).toBeLessThan(-0.02);
  });

  it("detects critical depth when abyssal pressure exceeds surface speed", () => {
    const res = computeSoundSpeedProfile({
      province: "PACIFIC_TEMPERATE",
      maxDepthM: 5000,
    });
    expect(res.criticalDepthM).not.toBeNull();
    expect(res.criticalDepthM as number).toBeGreaterThan(3500);
  });

  it.each<OceanProvince>([
    "PACIFIC_TEMPERATE",
    "NORTH_ATLANTIC_DEEP",
    "EQUATORIAL_TRENCH",
    "POLAR_ARCTIC_DUCT",
  ])("produces ordered 41-point depth samples for %s", (province) => {
    const res = computeSoundSpeedProfile({ province, maxDepthM: 4000, depthStepM: 100 });
    expect(res.samples.length).toBe(41);
    expect(res.samples[0].depthM).toBe(0);
    expect(res.samples[40].depthM).toBe(4000);
  });

  it("keeps North Atlantic SOFAR axis deeper than Equatorial Trench", () => {
    const atl = computeSoundSpeedProfile({ province: "NORTH_ATLANTIC_DEEP" });
    const eq = computeSoundSpeedProfile({ province: "EQUATORIAL_TRENCH" });
    expect(atl.sofarAxisDepthM).toBeGreaterThan(eq.sofarAxisDepthM);
  });
});

// ---------------------------------------------------------------------------
// 3. Snell's Law RK4 Ray Tracing Physics (9 tests)
// ---------------------------------------------------------------------------

describe("Snell's Law RK4 Acoustic Ray Tracer", () => {
  it("conserves Snell parameter p = cos(theta)/c(z) within 1e-4", () => {
    const rt = traceAcousticRays({
      province: "PACIFIC_TEMPERATE",
      sourceDepthM: 1020,
      maxRangeKm: 40,
      fanHalfAngleDeg: 10,
      numRays: 11,
    });
    expect(rt.maxSnellInvariantDrift).toBeLessThan(1e-4);
  });

  it("traps >= 80% of rays in SOFAR waveguide when launching near axis", () => {
    const rt = traceAcousticRays({
      province: "PACIFIC_TEMPERATE",
      sourceDepthM: 1023,
      fanHalfAngleDeg: 10,
      numRays: 11,
    });
    expect(rt.sofarTrappedRatio).toBeGreaterThanOrEqual(0.8);
    expect(rt.rays.some((r) => r.turningPoints >= 1)).toBe(true);
  });

  it("generates zero boundary bounces on SOFAR-ducted rays", () => {
    const rt = traceAcousticRays({
      province: "PACIFIC_TEMPERATE",
      sourceDepthM: 1023,
      fanHalfAngleDeg: 8,
      numRays: 9,
    });
    const ducted = rt.rays.filter((r) => r.rayClass === "SOFAR_DUCTED");
    expect(ducted.length).toBeGreaterThanOrEqual(7);
    for (const r of ducted) {
      expect(r.surfaceBounces).toBe(0);
      expect(r.bottomBounces).toBe(0);
    }
  });

  it("triggers bottom-bounce rays at steep launch angles", () => {
    const rt = traceAcousticRays({
      province: "PACIFIC_TEMPERATE",
      sourceDepthM: 1023,
      fanHalfAngleDeg: 24,
      numRays: 15,
    });
    expect(rt.bottomBounceCount).toBeGreaterThanOrEqual(2);
  });

  it("produces surface reflections in Polar Arctic upward-refracting half-channel", () => {
    const rt = traceAcousticRays({
      province: "POLAR_ARCTIC_DUCT",
      sourceDepthM: 45,
      maxRangeKm: 25,
      fanHalfAngleDeg: 6,
      numRays: 9,
    });
    expect(rt.rays.some((r) => r.surfaceBounces >= 1)).toBe(true);
  });

  it("keeps all ray points strictly within [0, maxDepthM]", () => {
    const rt = traceAcousticRays({
      maxDepthM: 3600,
      fanHalfAngleDeg: 24,
      numRays: 13,
    });
    for (const ray of rt.rays) {
      for (const pt of ray.points) {
        expect(pt.depthM).toBeGreaterThanOrEqual(0);
        expect(pt.depthM).toBeLessThanOrEqual(3600);
      }
    }
  });

  it("computes physically realistic acoustic travel time over 40 km", () => {
    const rt = traceAcousticRays({ maxRangeKm: 40, numRays: 5 });
    for (const ray of rt.rays) {
      expect(ray.travelTimeS).toBeGreaterThan(25.5);
      expect(ray.travelTimeS).toBeLessThan(31.5);
    }
  });

  it("matches source sound speed with Mackenzie profile at source depth", () => {
    const cfg = resolveProvinceConfig("NORTH_ATLANTIC_DEEP");
    const rt = traceAcousticRays({
      province: "NORTH_ATLANTIC_DEEP",
      sourceDepthM: 1200,
      numRays: 5,
    });
    expect(rt.sourceSoundSpeedMs).toBeCloseTo(soundSpeedAtDepth(1200, cfg), 3);
  });

  it("generates symmetric launch angles centered on 0 deg", () => {
    const rt = traceAcousticRays({ fanHalfAngleDeg: 12, numRays: 9 });
    expect(rt.rays[0].launchAngleDeg).toBeCloseTo(-12, 3);
    expect(rt.rays[4].launchAngleDeg).toBeCloseTo(0, 3);
    expect(rt.rays[8].launchAngleDeg).toBeCloseTo(12, 3);
  });
});

// ---------------------------------------------------------------------------
// 4. Thorp Absorption, Active Sonar Equation & Multibeam AUV Swath (14 tests)
// ---------------------------------------------------------------------------

describe("Thorp Absorption, Active Sonar Budget & Multibeam AUV Swath", () => {
  it("increases Thorp absorption strictly across 12-400 kHz", () => {
    const freqs = [12, 24, 50, 100, 200, 300, 400];
    const alphas = freqs.map((f) => thorpAbsorptionDbPerKm(f));
    for (let i = 0; i < alphas.length - 1; i++) {
      expect(alphas[i]).toBeLessThan(alphas[i + 1]);
    }
  });

  it("shows Wenz wind-noise dependence at 12 kHz and thermal dominance at 400 kHz", () => {
    expect(wenzAmbientNoiseSpectralDb(12, 6)).toBeGreaterThan(
      wenzAmbientNoiseSpectralDb(12, 0) + 15
    );
    expect(
      Math.abs(
        wenzAmbientNoiseSpectralDb(400, 5) - wenzAmbientNoiseSpectralDb(400, 0)
      )
    ).toBeLessThan(1.5);
  });

  it("reduces transmission loss under ducted spreading beyond transition range", () => {
    expect(transmissionLossDb(2000, 30, "DUCTED")).toBeLessThan(
      transmissionLossDb(2000, 30, "SPHERICAL") - 6
    );
  });

  it("satisfies exact Urick active sonar equation identity", () => {
    const res = computeAuvSwathAndBudget({
      frequencyKhz: 100,
      sourceLevelDb: 226,
      targetStrengthDb: -10,
      seaState: 2,
      bandwidthHz: 5000,
      directivityIndexDb: 24,
      detectionThresholdDb: 11,
      targetRangeM: 500,
    }).sonarBudget;

    const el = 226 - 2 * res.transmissionLossDb - 10;
    const snr = el - (res.ambientNoiseLevelDb - 24);
    const se = snr - 11;
    expect(res.echoLevelDb).toBeCloseTo(el, 2);
    expect(res.snrDb).toBeCloseTo(snr, 2);
    expect(res.signalExcessDb).toBeCloseTo(se, 2);
    expect(res.detected).toBe(se >= 0);
  });

  it("shortens max detection range monotonically as frequency rises", () => {
    const r12 = computeAuvSwathAndBudget({ frequencyKhz: 12 }).sonarBudget
      .maxDetectionRangeM;
    const r120 = computeAuvSwathAndBudget({ frequencyKhz: 120 }).sonarBudget
      .maxDetectionRangeM;
    const r400 = computeAuvSwathAndBudget({ frequencyKhz: 400 }).sonarBudget
      .maxDetectionRangeM;
    expect(r12).toBeGreaterThan(r120);
    expect(r120).toBeGreaterThan(r400);
  });

  it("produces strictly decreasing SNR curve with slant range", () => {
    const curve = computeAuvSwathAndBudget().sonarBudget.snrCurve;
    expect(curve.length).toBe(37);
    for (let i = 0; i < curve.length - 1; i++) {
      expect(curve[i].snrDb).toBeGreaterThan(curve[i + 1].snrDb);
    }
  });

  it("computes exact multibeam swath width 2*h*tan(Phi/2)", () => {
    const sw = computeAuvSwathAndBudget({
      auvAltitudeM: 150,
      swathAngleDeg: 120,
    }).swathGeometry;
    const expected = 2 * 150 * Math.tan((60 * Math.PI) / 180);
    expect(sw.swathWidthM).toBeCloseTo(expected, 1);
    expect(sw.outerGrazingAngleDeg).toBeCloseTo(30, 2);
  });

  it("stretches outer-beam footprint relative to nadir footprint", () => {
    const sw = computeAuvSwathAndBudget({ swathAngleDeg: 130 }).swathGeometry;
    expect(sw.outerFootprintAcrossM).toBeGreaterThan(sw.nadirFootprintAcrossM * 3);
  });

  it("scales propulsion drag cubically with AUV speed and cuts endurance", () => {
    const slow = computeAuvSwathAndBudget({ auvSpeedMs: 1.5 }).swathGeometry;
    const fast = computeAuvSwathAndBudget({ auvSpeedMs: 3.0 }).swathGeometry;
    expect(fast.propulsionPowerW).toBeCloseTo(slow.propulsionPowerW * 8, 1);
    expect(fast.enduranceHours).toBeLessThan(slow.enduranceHours);
  });

  it("orders 33 sampled beams monotonically from port to starboard", () => {
    const sw = computeAuvSwathAndBudget({ swathAngleDeg: 120 }).swathGeometry;
    expect(sw.beams.length).toBe(33);
    expect(sw.beams[0].beamAngleDeg).toBeCloseTo(-60, 2);
    expect(sw.beams[16].beamAngleDeg).toBeCloseTo(0, 2);
    expect(sw.beams[32].beamAngleDeg).toBeCloseTo(60, 2);
  });

  it.each<SitePreset>([
    "MARIANA_HYDROTHERMAL",
    "MID_ATLANTIC_RIDGE",
    "SUBMARINE_CANYON",
  ])("generates valid GeoTIFF metadata & full XYZ CSV for %s", (sitePreset) => {
    const bundle = exportBathymetryBundle({ sitePreset, gridSize: 16 });
    expect(bundle.geotiffMetadata.driver).toBe("GTiff");
    expect(bundle.geotiffMetadata.crsEpsg).toBe("EPSG:4326");
    expect(bundle.stats.soundingCount).toBe(256);
    expect(bundle.stats.reliefM).toBeGreaterThan(500);
    const csv = buildFullXyzCsv(bundle);
    const lines = csv.split("\n");
    expect(lines.length).toBe(257);
    expect(lines[0]).toBe("longitude_deg,latitude_deg,elevation_m_msl,depth_m");
  });

  it("creates axial rift valley deeper than ridge walls on Mid-Atlantic preset", () => {
    const rift = seabedDepthM(0, 0, "MID_ATLANTIC_RIDGE");
    const ridge = seabedDepthM(-245, 0, "MID_ATLANTIC_RIDGE");
    expect(rift).toBeGreaterThan(ridge + 800);
  });
});

// ---------------------------------------------------------------------------
// 5. Bilingual i18n, Strict OWASP CSP, SAST & Zero-Emoji Hygiene (6 tests)
// ---------------------------------------------------------------------------

describe("Localization, OWASP Security CSP, SAST & Zero-Emoji Guards", () => {
  it("provides complete non-empty EN and VI translation bundles with matching keys", () => {
    const collectKeys = (obj: Record<string, unknown>, prefix = ""): string[] =>
      Object.entries(obj).flatMap(([k, v]) =>
        typeof v === "object" && v !== null
          ? collectKeys(v as Record<string, unknown>, `${prefix}${k}.`)
          : [`${prefix}${k}`]
      );
    const enKeys = collectKeys(TRANSLATIONS.en as unknown as Record<string, unknown>);
    const viKeys = collectKeys(TRANSLATIONS.vi as unknown as Record<string, unknown>);
    expect(viKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThan(90);
  });

  it("enforces strict OWASP CSP in index.html without unsafe-eval", () => {
    const htmlPath = path.resolve(process.cwd(), "index.html");
    const html = fs.readFileSync(htmlPath, "utf-8");
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("script-src 'self'");
    expect(html).toContain("object-src 'none'");
    expect(html).not.toContain("unsafe-eval");
  });

  it("contains zero SAST sinks (no innerHTML, dangerouslySetInnerHTML, eval, new Function)", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|css)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) {
          files.push(full);
        }
      }
    };
    walk(srcRoot);
    const forbidden = [
      /\binnerHTML\b/,
      /\bouterHTML\b/,
      /\bdangerouslySetInnerHTML\b/,
      /\beval\s*\(/,
      /\bnew\s+Function\b/,
      /document\.write\s*\(/,
    ];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf-8");
      for (const rx of forbidden) {
        expect(rx.test(content), `SAST hit ${rx} in ${file}`).toBe(false);
      }
    }
  });

  it("uses replaceChildren() for WebGL canvas mounting and OrbitControls in the 3D engine", () => {
    const canvasPath = path.resolve(
      process.cwd(),
      "src/components/BathymetryCanvas3D.tsx"
    );
    const enginePath = path.resolve(
      process.cwd(),
      "src/engine/abyssalSceneEngine.ts"
    );
    const src = fs.readFileSync(canvasPath, "utf-8");
    const engineSrc = fs.readFileSync(enginePath, "utf-8");
    expect(src).toContain("replaceChildren(");
    expect(engineSrc).toContain("OrbitControls");
  });

  it("contains zero UI emojis across index.html and all src files", () => {
    const webRoot = process.cwd();
    const files: string[] = [path.join(webRoot, "index.html")];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|css)$/.test(entry.name)) files.push(full);
      }
    };
    walk(path.join(webRoot, "src"));
    const emojiRegex = /[\p{Extended_Pictographic}]/u;
    for (const file of files) {
      const content = fs.readFileSync(file, "utf-8");
      expect(emojiRegex.test(content), `Emoji found in ${file}`).toBe(false);
    }
  });

  it("configures Vite base path /echo-sonar-ocean/ and manualChunks splitting", () => {
    const cfgPath = path.resolve(process.cwd(), "vite.config.ts");
    const cfg = fs.readFileSync(cfgPath, "utf-8");
    expect(cfg).toContain('base: "/echo-sonar-ocean/"');
    expect(cfg).toContain("manualChunks");
  });
});
