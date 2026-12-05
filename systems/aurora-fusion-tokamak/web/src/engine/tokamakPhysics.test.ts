import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  REACTOR_PRESETS,
  boschHaleDtReactivity,
  computeGreenwaldLimit,
  computeIpb98TauE,
  computeLawsonSweep,
  computeSafetyFactorQ95,
  exportImasDischarge,
  generateMillerFluxContours,
  lawsonTripleProductForQ,
  mitigateDisruption,
  simulatePlasma,
  type MitigationMode,
  type ReactorPresetId,
} from "./tokamakPhysics";
import { TRANSLATIONS } from "../i18n/translations";

const WEB_ROOT = path.resolve(__dirname, "..", "..");

function collectSourceFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      out.push(...collectSourceFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

describe("Bosch-Hale (1992) D-T Fusion Reactivity", () => {
  it("matches literature value at 10 keV", () => {
    const sv = boschHaleDtReactivity(10.0);
    expect(sv).toBeGreaterThan(1.05e-22);
    expect(sv).toBeLessThan(1.22e-22);
  });

  it("matches literature value at 20 keV", () => {
    const sv = boschHaleDtReactivity(20.0);
    expect(sv).toBeGreaterThan(4.0e-22);
    expect(sv).toBeLessThan(4.5e-22);
  });

  it("increases monotonically from 1 keV to 50 keV", () => {
    const temps = [1, 2, 5, 10, 15, 20, 35, 50];
    const vals = temps.map((t) => boschHaleDtReactivity(t));
    for (let i = 0; i < vals.length - 1; i++) {
      expect(vals[i]).toBeLessThan(vals[i + 1]);
    }
  });

  it("peaks around 64 keV and declines by 95 keV", () => {
    expect(boschHaleDtReactivity(64)).toBeGreaterThan(boschHaleDtReactivity(40));
    expect(boschHaleDtReactivity(64)).toBeGreaterThan(boschHaleDtReactivity(95));
  });

  it("maximizes <sigma*v>/T^2 near 14-16 keV", () => {
    let bestT = 0;
    let bestVal = -1;
    for (let t = 4; t <= 40; t++) {
      const ratio = boschHaleDtReactivity(t) / (t * t);
      if (ratio > bestVal) {
        bestVal = ratio;
        bestT = t;
      }
    }
    expect(bestT).toBeGreaterThanOrEqual(13);
    expect(bestT).toBeLessThanOrEqual(16);
  });

  it("clamps sub-threshold and super-threshold temperatures safely", () => {
    expect(boschHaleDtReactivity(-10)).toBe(boschHaleDtReactivity(0.2));
    expect(boschHaleDtReactivity(500)).toBe(boschHaleDtReactivity(100));
    expect(boschHaleDtReactivity(0.2)).toBeGreaterThan(0);
  });
});

describe("Lawson Triple Product & Sweep", () => {
  it("enforces Q=1 < Q=10 < Ignition ordering across 10..30 keV", () => {
    for (const t of [10, 15, 20, 30]) {
      const q1 = lawsonTripleProductForQ(t, 1.0, 1.65);
      const q10 = lawsonTripleProductForQ(t, 10.0, 1.65);
      const ign = lawsonTripleProductForQ(t, null, 1.65);
      expect(q1).toBeLessThan(q10);
      expect(q10).toBeLessThan(ign);
    }
  });

  it("yields textbook ~3e21 keV*s/m^3 ignition minimum at 15 keV", () => {
    const ign15 = lawsonTripleProductForQ(15.0, null, 1.65);
    expect(ign15).toBeGreaterThan(2.5e21);
    expect(ign15).toBeLessThan(3.8e21);
  });

  it("increases ignition threshold when impurity Z_eff rises", () => {
    const clean = lawsonTripleProductForQ(15.0, null, 1.0);
    const impure = lawsonTripleProductForQ(15.0, null, 2.8);
    expect(impure).toBeGreaterThan(clean);
  });

  it("hits Bremsstrahlung radiation barrier below 3 keV", () => {
    expect(lawsonTripleProductForQ(2.5, null, 1.65)).toBeGreaterThanOrEqual(1e23);
  });

  it("generates 36-point monotonic sweep with 4 reactor benchmark markers", () => {
    const sw = computeLawsonSweep(3.0, 60.0, 36, 1.65);
    expect(sw.curve).toHaveLength(36);
    expect(sw.benchmarks).toHaveLength(4);
    expect(sw.optimalIgnitionTempKev).toBeGreaterThanOrEqual(13.0);
    expect(sw.optimalIgnitionTempKev).toBeLessThanOrEqual(18.0);
    for (let i = 0; i < sw.curve.length - 1; i++) {
      expect(sw.curve[i].tempKev).toBeLessThan(sw.curve[i + 1].tempKev);
    }
  });
});

describe("IPB98(y,2) Confinement, q95 & Greenwald Limits", () => {
  it("scales IPB98 confinement positively with current and toroidal field", () => {
    const base = computeIpb98TauE(15, 5.3, 1.0, 100, 6.2, 2.0, 1.7, 1.0);
    expect(computeIpb98TauE(18, 5.3, 1.0, 100, 6.2, 2.0, 1.7, 1.0)).toBeGreaterThan(base);
    expect(computeIpb98TauE(15, 7.0, 1.0, 100, 6.2, 2.0, 1.7, 1.0)).toBeGreaterThan(base);
  });

  it("exhibits exact P_loss^-0.69 power degradation", () => {
    const tLow = computeIpb98TauE(15, 5.3, 1.0, 50, 6.2, 2.0, 1.7, 1.0);
    const tHigh = computeIpb98TauE(15, 5.3, 1.0, 150, 6.2, 2.0, 1.7, 1.0);
    expect(tHigh / tLow).toBeCloseTo(Math.pow(3, -0.69), 6);
  });

  it("scales linearly with H98 factor", () => {
    const t1 = computeIpb98TauE(15, 5.3, 1.0, 100, 6.2, 2.0, 1.7, 1.0);
    const t12 = computeIpb98TauE(15, 5.3, 1.0, 100, 6.2, 2.0, 1.7, 1.2);
    expect(t12 / t1).toBeCloseTo(1.2, 6);
  });

  it("computes ITER q95 near 3.00 and scales linearly with BT / inversely with Ip", () => {
    const qBase = computeSafetyFactorQ95(6.2, 2.0, 1.7, 0.33, 5.3, 15.0);
    expect(qBase).toBeGreaterThan(2.95);
    expect(qBase).toBeLessThan(3.05);
    const q2Bt = computeSafetyFactorQ95(6.2, 2.0, 1.7, 0.33, 10.6, 15.0);
    const q2Ip = computeSafetyFactorQ95(6.2, 2.0, 1.7, 0.33, 5.3, 30.0);
    expect(q2Bt / qBase).toBeCloseTo(2.0, 6);
    expect(q2Ip / qBase).toBeCloseTo(0.5, 6);
  });

  it("matches exact Greenwald density formula Ip / (pi * a^2)", () => {
    expect(computeGreenwaldLimit(15.0, 2.0)).toBeCloseTo(15 / (Math.PI * 4), 9);
    expect(computeGreenwaldLimit(8.7, 0.57)).toBeGreaterThan(8.0);
  });

  it("generates 5 closed Miller flux contours with lower X-point pull", () => {
    const contours = generateMillerFluxContours(6.2, 2.0, 1.7, 0.33);
    expect(contours).toHaveLength(5);
    for (const c of contours) {
      expect(c.points).toHaveLength(49);
      expect(c.points[0]).toEqual(c.points[48]);
    }
    const sep = contours[4];
    const maxZ = Math.max(...sep.points.map((p) => p[1]));
    const minZ = Math.min(...sep.points.map((p) => p[1]));
    expect(Math.abs(minZ)).toBeGreaterThan(maxZ);
  });
});

describe("1:1 Python FastAPI Golden Parity Benchmarks", () => {
  it("matches Python ITER_Q10 golden output exactly", () => {
    const r = simulatePlasma(REACTOR_PRESETS.ITER_Q10.params);
    expect(r.fusionPowerMw).toBeCloseTo(565.27, 2);
    expect(r.energyGainQ).toBeCloseTo(11.305, 3);
    expect(r.ignitionRegime).toBe("BURNING_PLASMA");
    expect(r.tauEIpb98S).toBeCloseTo(2.589, 3);
    expect(r.safetyFactorQ95).toBeCloseTo(2.996, 3);
    expect(r.greenwaldFraction).toBeCloseTo(0.846, 3);
    expect(r.normalizedBetaN).toBeCloseTo(1.844, 3);
    expect(r.divertorHeatLoadMwM2).toBeCloseTo(2.2, 2);
    expect(r.disruptionRiskScore).toBeCloseTo(3.18, 2);
    expect(r.mhdStabilityStatus).toBe("STABLE");
  });

  it("matches Python SPARC_HF golden output exactly", () => {
    const r = simulatePlasma(REACTOR_PRESETS.SPARC_HF.params);
    expect(r.fusionPowerMw).toBeCloseTo(150.81, 2);
    expect(r.energyGainQ).toBeCloseTo(13.587, 3);
    expect(r.tauEIpb98S).toBeCloseTo(0.723, 3);
    expect(r.safetyFactorQ95).toBeCloseTo(4.673, 3);
    expect(r.greenwaldFraction).toBeCloseTo(0.364, 3);
    expect(r.divertorHeatLoadMwM2).toBeCloseTo(8.72, 2);
  });

  it("matches Python JET_DTE2 golden output exactly", () => {
    const r = simulatePlasma(REACTOR_PRESETS.JET_DTE2.params);
    expect(r.fusionPowerMw).toBeCloseTo(10.92, 2);
    expect(r.energyGainQ).toBeCloseTo(0.352, 3);
    expect(r.ignitionRegime).toBe("SUB_BREAKEVEN");
    expect(r.safetyFactorQ95).toBeCloseTo(3.852, 3);
  });

  it("matches Python DEMO_IGNITION golden output exactly", () => {
    const r = simulatePlasma(REACTOR_PRESETS.DEMO_IGNITION.params);
    expect(r.fusionPowerMw).toBeCloseTo(1370.98, 2);
    expect(r.energyGainQ).toBeCloseTo(27.42, 2);
    expect(r.ignitionRegime).toBe("IGNITION");
    expect(r.tauEIpb98S).toBeCloseTo(3.909, 3);
  });

  it("matches Python ITER_MHD_FAULT golden output exactly", () => {
    const r = simulatePlasma(REACTOR_PRESETS.ITER_MHD_FAULT.params);
    expect(r.safetyFactorQ95).toBeCloseTo(2.082, 3);
    expect(r.greenwaldFraction).toBeCloseTo(1.081, 3);
    expect(r.normalizedBetaN).toBeCloseTo(3.464, 3);
    expect(r.disruptionRiskScore).toBeCloseTo(100.0, 2);
    expect(r.mhdStabilityStatus).toBe("DISRUPTION_IMMINENT");
    expect(r.kinkWobbleAmplitude).toBeCloseTo(0.832, 3);
  });

  it("matches Python ITER_Q10 IMAS IDS SHA-256 digest bit-for-bit", () => {
    const ex = exportImasDischarge(REACTOR_PRESETS.ITER_Q10.params, 134173, 1, 4.5, 45.0, 8.5);
    expect(ex.imasVersion).toBe("3.41.0");
    expect(ex.dischargeSha256).toBe(
      "2e03d59ded6feb4a4cfc7b8620ecefa38555c46271d5024d9d597706a26e23cd"
    );
  });
});

describe("Physical Scaling Invariants", () => {
  it("scales fusion power quadratically with electron density", () => {
    const base = { ...REACTOR_PRESETS.ITER_Q10.params, preset: null };
    const low = simulatePlasma({ ...base, electronDensity1e20: 0.6 });
    const high = simulatePlasma({ ...base, electronDensity1e20: 1.2 });
    expect(high.fusionPowerMw / low.fusionPowerMw).toBeCloseTo(4.0, 2);
  });

  it("computes alpha heating as 3.52 / 17.59 of total fusion power", () => {
    const r = simulatePlasma(REACTOR_PRESETS.ITER_Q10.params);
    expect(r.alphaPowerMw / r.fusionPowerMw).toBeCloseTo(3.52 / 17.59, 3);
  });

  it("dilutes fusion power and raises Bremsstrahlung when Z_eff increases", () => {
    const base = { ...REACTOR_PRESETS.ITER_Q10.params, preset: null };
    const pure = simulatePlasma({ ...base, zEff: 1.1 });
    const impure = simulatePlasma({ ...base, zEff: 2.8 });
    expect(impure.fusionPowerMw).toBeLessThan(pure.fusionPowerMw);
    expect(impure.bremsstrahlungMw).toBeGreaterThan(pure.bremsstrahlungMw);
  });

  it("produces monotonically decreasing core-to-edge radial temperature and density", () => {
    const r = simulatePlasma(REACTOR_PRESETS.ITER_Q10.params);
    expect(r.radialProfile.length).toBeGreaterThanOrEqual(10);
    expect(r.radialProfile[0].tempKev).toBeGreaterThan(
      r.radialProfile[r.radialProfile.length - 1].tempKev
    );
    expect(r.radialProfile[0].density1e20).toBeGreaterThan(
      r.radialProfile[r.radialProfile.length - 1].density1e20
    );
  });

  it.each<ReactorPresetId>([
    "ITER_Q10",
    "SPARC_HF",
    "JET_DTE2",
    "DEMO_IGNITION",
    "ITER_MHD_FAULT",
  ])("produces positive finite metrics for preset %s", (presetId) => {
    const r = simulatePlasma(REACTOR_PRESETS[presetId].params);
    expect(Number.isFinite(r.fusionPowerMw)).toBe(true);
    expect(r.plasmaVolumeM3).toBeGreaterThan(0);
    expect(r.storedThermalEnergyMj).toBeGreaterThan(0);
    expect(r.fluxContours).toHaveLength(5);
  });
});

describe("MHD Disruption Mitigation & Quench Dynamics", () => {
  it("matches Python mitigated fault numbers exactly", () => {
    const res = mitigateDisruption({
      plasma: {
        ...REACTOR_PRESETS.ITER_MHD_FAULT.params,
        mitigationMode: "HYBRID_AI_MGI",
      },
      mgiNeonKpaM3: 4.5,
      saddleCoilCurrentKa: 45.0,
      responseLatencyMs: 8.5,
    });
    expect(res.baselineRiskScore).toBeCloseTo(100.0, 2);
    expect(res.mitigatedRiskScore).toBeCloseTo(32.04, 2);
    expect(res.riskReductionPct).toBeCloseTo(67.96, 2);
    expect(res.baselineKinkWobble).toBeCloseTo(0.832, 4);
    expect(res.mitigatedKinkWobble).toBeCloseTo(0.1431, 4);
    expect(res.mitigatedDivertorHeatMwM2).toBeCloseTo(29.09, 2);
  });

  it("produces zero reduction when mitigation mode is NONE", () => {
    const res = mitigateDisruption({
      plasma: REACTOR_PRESETS.ITER_MHD_FAULT.params,
      mgiNeonKpaM3: 6.0,
      saddleCoilCurrentKa: 60.0,
      responseLatencyMs: 8.0,
    });
    expect(res.riskReductionPct).toBe(0);
    expect(res.kinkSuppressionPct).toBe(0);
  });

  it("raises Troyon beta_N ceiling and damps kink under MAGNETIC_FEEDBACK", () => {
    const res = mitigateDisruption({
      plasma: {
        ...REACTOR_PRESETS.ITER_MHD_FAULT.params,
        mitigationMode: "MAGNETIC_FEEDBACK",
      },
      mgiNeonKpaM3: 0,
      saddleCoilCurrentKa: 60,
      responseLatencyMs: 8,
    });
    expect(res.effectiveTroyonLimit).toBeGreaterThanOrEqual(3.45);
    expect(res.kinkSuppressionPct).toBeGreaterThanOrEqual(70);
  });

  it("radiates >=80% thermal energy and suppresses runaways under MGI_SHATTERED_PELLET", () => {
    const res = mitigateDisruption({
      plasma: {
        ...REACTOR_PRESETS.ITER_MHD_FAULT.params,
        mitigationMode: "MGI_SHATTERED_PELLET",
      },
      mgiNeonKpaM3: 6.5,
      saddleCoilCurrentKa: 0,
      responseLatencyMs: 8,
    });
    expect(res.radiatedEnergyFraction).toBeGreaterThanOrEqual(0.8);
    expect(res.runawaySuppressionPct).toBeGreaterThanOrEqual(55);
    expect(res.mitigatedDivertorHeatMwM2).toBeLessThan(
      res.baselineDivertorHeatMwM2 * 0.3
    );
  });

  it("achieves best protection with HYBRID_AI_MGI over individual modes", () => {
    const make = (mode: MitigationMode) =>
      mitigateDisruption({
        plasma: {
          ...REACTOR_PRESETS.ITER_MHD_FAULT.params,
          mitigationMode: mode,
        },
        mgiNeonKpaM3: 6.0,
        saddleCoilCurrentKa: 60.0,
        responseLatencyMs: 8.0,
      });
    const mag = make("MAGNETIC_FEEDBACK");
    const mgi = make("MGI_SHATTERED_PELLET");
    const hyb = make("HYBRID_AI_MGI");
    expect(hyb.mitigatedRiskScore).toBeLessThan(mag.mitigatedRiskScore);
    expect(hyb.mitigatedRiskScore).toBeLessThan(mgi.mitigatedRiskScore);
  });

  it("degrades mitigation efficiency when AI response latency increases", () => {
    const fast = mitigateDisruption({
      plasma: {
        ...REACTOR_PRESETS.ITER_MHD_FAULT.params,
        mitigationMode: "HYBRID_AI_MGI",
      },
      mgiNeonKpaM3: 5.0,
      saddleCoilCurrentKa: 50.0,
      responseLatencyMs: 5.0,
    });
    const slow = mitigateDisruption({
      plasma: {
        ...REACTOR_PRESETS.ITER_MHD_FAULT.params,
        mitigationMode: "HYBRID_AI_MGI",
      },
      mgiNeonKpaM3: 5.0,
      saddleCoilCurrentKa: 50.0,
      responseLatencyMs: 45.0,
    });
    expect(fast.riskReductionPct).toBeGreaterThan(slow.riskReductionPct);
    expect(fast.mitigatedDivertorHeatMwM2).toBeLessThan(
      slow.mitigatedDivertorHeatMwM2
    );
  });

  it("returns 11 chronological quench timeline samples from 0 to 50 ms", () => {
    const res = mitigateDisruption({
      plasma: REACTOR_PRESETS.ITER_Q10.params,
      mgiNeonKpaM3: 4.5,
      saddleCoilCurrentKa: 45.0,
      responseLatencyMs: 8.5,
    });
    expect(res.timeline).toHaveLength(11);
    expect(res.timeline[0].timeMs).toBe(0);
    expect(res.timeline[10].timeMs).toBe(50);
    expect(res.vesselIntegrityVerdict).toBe("PROTECTED");
  });

  it("updates IMAS SHA-256 checksum deterministically when shot number changes", () => {
    const a = exportImasDischarge(REACTOR_PRESETS.SPARC_HF.params, 50001, 1);
    const b = exportImasDischarge(REACTOR_PRESETS.SPARC_HF.params, 50001, 1);
    const c = exportImasDischarge(REACTOR_PRESETS.SPARC_HF.params, 50002, 1);
    expect(a.dischargeSha256).toBe(b.dischargeSha256);
    expect(a.dischargeSha256).not.toBe(c.dischargeSha256);
  });
});

describe("Bilingual EN/VI i18n, Strict OWASP CSP, Zero-SAST & Zero-Emoji Gates", () => {
  it("provides complete EN and VI translation catalogs with matching keys", () => {
    expect(Object.keys(TRANSLATIONS.en).sort()).toEqual(
      Object.keys(TRANSLATIONS.vi).sort()
    );
    expect(TRANSLATIONS.en.tabs.torus).not.toBe(TRANSLATIONS.vi.tabs.torus);
    expect(TRANSLATIONS.en.tabs.lawson).not.toBe(TRANSLATIONS.vi.tabs.lawson);
    expect(TRANSLATIONS.en.tabs.mhd).not.toBe(TRANSLATIONS.vi.tabs.mhd);
    expect(TRANSLATIONS.en.tabs.imas).not.toBe(TRANSLATIONS.vi.tabs.imas);
  });

  it("enforces strict OWASP CSP meta tag in index.html without unsafe-eval", () => {
    const html = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("script-src 'self'");
    expect(html).toContain("object-src 'none'");
    expect(html).not.toContain("unsafe-eval");
    expect(html).not.toContain("frame-ancestors");
  });

  it("has zero SAST sink hits across all web/src runtime files", () => {
    const files = collectSourceFiles(path.join(WEB_ROOT, "src"), [".ts", ".tsx"]).filter(
      (f) => !f.endsWith(".test.ts")
    );
    const forbidden = [
      /\binnerHTML\b/,
      /\bouterHTML\b/,
      /\bdangerouslySetInnerHTML\b/,
      /\beval\s*\(/,
      /\bnew\s+Function\b/,
    ];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      for (const rx of forbidden) {
        expect(rx.test(content), `Forbidden sink ${rx} in ${file}`).toBe(false);
      }
    }
  });

  it("has zero UI emojis across all HTML, CSS, TS, and TSX source files", () => {
    const files = [
      path.join(WEB_ROOT, "index.html"),
      ...collectSourceFiles(path.join(WEB_ROOT, "src"), [".ts", ".tsx", ".css"]),
    ];
    const emojiRx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      expect(emojiRx.test(content), `UI emoji detected in ${file}`).toBe(false);
    }
  });
});

describe("Extended Parametric & Equilibrium Edge Coverage", () => {
  it.each([
    [5.0, 100.0, "SUB_BREAKEVEN"],
    [8.5, 45.0, "BREAKEVEN"],
    [13.8, 50.0, "HIGH_GAIN"],
    [18.2, 50.0, "BURNING_PLASMA"],
    [26.0, 15.0, "IGNITION"],
  ] as const)(
    "classifies Ti=%s keV, Paux=%s MW into ignition regime %s",
    (tempKev, auxMw, expectedRegime) => {
      const r = simulatePlasma({
        ...REACTOR_PRESETS.ITER_Q10.params,
        preset: null,
        coreTempKev: tempKev,
        auxHeatingMw: auxMw,
      });
      expect(r.ignitionRegime).toBe(expectedRegime);
    }
  );

  it.each([
    [1.4, 0.1],
    [1.7, 0.33],
    [2.0, 0.55],
    [2.2, 0.65],
  ] as const)(
    "preserves closed Miller contours and positive volume for kappa=%s delta=%s",
    (elongation, triangularity) => {
      const r = simulatePlasma({
        ...REACTOR_PRESETS.ITER_Q10.params,
        preset: null,
        elongation,
        triangularity,
      });
      expect(r.plasmaVolumeM3).toBeGreaterThan(600);
      expect(r.fluxContours).toHaveLength(5);
      expect(r.safetyFactorQ95).toBeGreaterThan(1.5);
    }
  );

  it.each<MitigationMode>([
    "NONE",
    "MAGNETIC_FEEDBACK",
    "MGI_SHATTERED_PELLET",
    "HYBRID_AI_MGI",
  ])("produces valid 11-point timeline and finite metrics for mode %s", (mode) => {
    const res = mitigateDisruption({
      plasma: {
        ...REACTOR_PRESETS.ITER_MHD_FAULT.params,
        mitigationMode: mode,
      },
      mgiNeonKpaM3: 5.5,
      saddleCoilCurrentKa: 55.0,
      responseLatencyMs: 9.0,
    });
    expect(res.timeline).toHaveLength(11);
    expect(res.mitigatedDivertorHeatMwM2).toBeGreaterThan(0);
    expect(res.mitigatedHaloForceMn).toBeGreaterThan(0);
    expect(res.radiatedEnergyFraction).toBeGreaterThan(0.2);
    expect(res.radiatedEnergyFraction).toBeLessThanOrEqual(0.95);
  });

  it("raises divertor heat load when auxiliary heating power increases", () => {
    const low = simulatePlasma({
      ...REACTOR_PRESETS.ITER_Q10.params,
      preset: null,
      auxHeatingMw: 20,
      mitigationMode: "NONE",
    });
    const high = simulatePlasma({
      ...REACTOR_PRESETS.ITER_Q10.params,
      preset: null,
      auxHeatingMw: 120,
      mitigationMode: "NONE",
    });
    expect(high.divertorHeatLoadMwM2).toBeGreaterThan(low.divertorHeatLoadMwM2);
  });

  it("reduces toroidal beta when toroidal magnetic field BT increases", () => {
    const lowBt = simulatePlasma({
      ...REACTOR_PRESETS.ITER_Q10.params,
      preset: null,
      toroidalFieldT: 4.0,
    });
    const highBt = simulatePlasma({
      ...REACTOR_PRESETS.ITER_Q10.params,
      preset: null,
      toroidalFieldT: 9.0,
    });
    expect(highBt.toroidalBetaPct).toBeLessThan(lowBt.toroidalBetaPct);
  });

  it("exports all five IMAS IDS 3.41.0 top-level sections", () => {
    const ex = exportImasDischarge(REACTOR_PRESETS.DEMO_IGNITION.params, 9001, 2);
    expect(Object.keys(ex.idsPayload).sort()).toEqual([
      "core_profiles",
      "equilibrium",
      "ids_properties",
      "mhd_disruption_mitigation",
      "summary",
    ]);
    expect(ex.shotNumber).toBe(9001);
    expect(ex.runId).toBe(2);
    expect(ex.dischargeSha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("has non-empty strings for all EN and VI KPI labels", () => {
    for (const locale of ["en", "vi"] as const) {
      const kpis = Object.values(TRANSLATIONS[locale].kpi);
      expect(kpis.length).toBeGreaterThanOrEqual(12);
      for (const val of kpis) {
        expect(val.trim().length).toBeGreaterThan(3);
      }
    }
  });
});

interface GoldenVectorFile {
  boschHale: Array<{ tempKev: number; reactivityM3S: number }>;
  lawson: Array<{ tempKev: number; zEff: number; q1: number; q10: number; ignition: number }>;
  presets: Record<
    ReactorPresetId,
    {
      plasmaVolumeM3: number;
      fusionPowerMw: number;
      alphaPowerMw: number;
      bremsstrahlungMw: number;
      energyGainQ: number;
      ignitionRegime: string;
      tauEIpb98S: number;
      lawsonTripleProductKevSM3: number;
      safetyFactorQ95: number;
      greenwaldLimit1e20: number;
      greenwaldFraction: number;
      normalizedBetaN: number;
      troyonLimitBetaN: number;
      divertorHeatLoadMwM2: number;
      divertorLimitMwM2: number;
      disruptionRiskScore: number;
      mhdStabilityStatus: string;
    }
  >;
  mitigationCases: Array<{
    preset: ReactorPresetId;
    mitigationMode: MitigationMode;
    mgiNeonKpaM3: number;
    saddleCoilCurrentKa: number;
    responseLatencyMs: number;
    mitigatedRiskScore: number;
    mitigatedDivertorHeatMwM2: number;
    mitigatedHaloForceMn: number;
    unmitigatedHaloForceMn: number;
    baselineDivertorHeatMwM2: number;
    vesselIntegrityVerdict: string;
  }>;
  imasChecksums: Array<{
    preset: ReactorPresetId;
    shotNumber: number;
    runId: number;
    mgiNeonKpaM3: number;
    saddleCoilCurrentKa: number;
    dischargeSha256: string;
  }>;
}

const GOLDEN_VECTORS: GoldenVectorFile = JSON.parse(
  fs.readFileSync(path.resolve(WEB_ROOT, "..", "tests", "golden_vectors.json"), "utf8"),
);

describe("Shared tests/golden_vectors.json Cross-Language Parity (TS === Python FastAPI)", () => {
  it.each(GOLDEN_VECTORS.boschHale)(
    "matches golden Bosch-Hale reactivity at T=$tempKev keV",
    ({ tempKev, reactivityM3S }) => {
      const sv = boschHaleDtReactivity(tempKev);
      expect(Math.abs(sv - reactivityM3S) / Math.max(reactivityM3S, 1e-30)).toBeLessThan(1e-5);
    },
  );

  it.each(GOLDEN_VECTORS.lawson)(
    "matches golden Lawson triple product at T=$tempKev keV (Z_eff=$zEff)",
    ({ tempKev, zEff, q1, q10, ignition }) => {
      expect(Math.abs(lawsonTripleProductForQ(tempKev, 1.0, zEff) - q1) / q1).toBeLessThan(1e-3);
      expect(Math.abs(lawsonTripleProductForQ(tempKev, 10.0, zEff) - q10) / q10).toBeLessThan(1e-3);
      expect(Math.abs(lawsonTripleProductForQ(tempKev, null, zEff) - ignition) / ignition).toBeLessThan(1e-3);
    },
  );

  it.each(Object.entries(GOLDEN_VECTORS.presets) as Array<[ReactorPresetId, GoldenVectorFile["presets"][ReactorPresetId]]>)(
    "matches golden full equilibrium & MHD telemetry for preset %s",
    (presetId, exp) => {
      const r = simulatePlasma(REACTOR_PRESETS[presetId].params);
      expect(r.plasmaVolumeM3).toBeCloseTo(exp.plasmaVolumeM3, 2);
      expect(r.fusionPowerMw).toBeCloseTo(exp.fusionPowerMw, 2);
      expect(r.alphaPowerMw).toBeCloseTo(exp.alphaPowerMw, 2);
      expect(r.bremsstrahlungMw).toBeCloseTo(exp.bremsstrahlungMw, 2);
      expect(r.energyGainQ).toBeCloseTo(exp.energyGainQ, 3);
      expect(r.ignitionRegime).toBe(exp.ignitionRegime);
      expect(r.tauEIpb98S).toBeCloseTo(exp.tauEIpb98S, 3);
      expect(Math.abs(r.lawsonTripleProductKevSM3 - exp.lawsonTripleProductKevSM3) / exp.lawsonTripleProductKevSM3).toBeLessThan(1e-3);
      expect(r.safetyFactorQ95).toBeCloseTo(exp.safetyFactorQ95, 3);
      expect(r.greenwaldLimit1e20).toBeCloseTo(exp.greenwaldLimit1e20, 3);
      expect(r.greenwaldFraction).toBeCloseTo(exp.greenwaldFraction, 3);
      expect(r.normalizedBetaN).toBeCloseTo(exp.normalizedBetaN, 3);
      expect(r.troyonLimitBetaN).toBeCloseTo(exp.troyonLimitBetaN, 3);
      expect(r.divertorHeatLoadMwM2).toBeCloseTo(exp.divertorHeatLoadMwM2, 2);
      expect(r.disruptionRiskScore).toBeCloseTo(exp.disruptionRiskScore, 2);
      expect(r.mhdStabilityStatus).toBe(exp.mhdStabilityStatus);
    },
  );

  it.each(GOLDEN_VECTORS.mitigationCases)(
    "matches golden disruption mitigation & >=45% halo/thermal load reduction for $mitigationMode",
    (c) => {
      const res = mitigateDisruption({
        plasma: {
          ...REACTOR_PRESETS[c.preset].params,
          mitigationMode: c.mitigationMode,
        },
        mgiNeonKpaM3: c.mgiNeonKpaM3,
        saddleCoilCurrentKa: c.saddleCoilCurrentKa,
        responseLatencyMs: c.responseLatencyMs,
      });
      expect(res.mitigatedRiskScore).toBeCloseTo(c.mitigatedRiskScore, 2);
      expect(res.mitigatedDivertorHeatMwM2).toBeCloseTo(c.mitigatedDivertorHeatMwM2, 2);
      expect(res.mitigatedHaloForceMn).toBeCloseTo(c.mitigatedHaloForceMn, 2);
      expect(res.vesselIntegrityVerdict).toBe(c.vesselIntegrityVerdict);
      if (c.mitigationMode === "MGI_SHATTERED_PELLET" || c.mitigationMode === "HYBRID_AI_MGI") {
        const haloReduction = (res.unmitigatedHaloForceMn - res.mitigatedHaloForceMn) / res.unmitigatedHaloForceMn;
        const heatReduction = (res.baselineDivertorHeatMwM2 - res.mitigatedDivertorHeatMwM2) / res.baselineDivertorHeatMwM2;
        expect(haloReduction).toBeGreaterThanOrEqual(0.45);
        expect(heatReduction).toBeGreaterThanOrEqual(0.45);
      }
    },
  );

  it.each(GOLDEN_VECTORS.imasChecksums)(
    "matches golden IMAS IDS 3.41.0 SHA-256 checksum for $preset shot #$shotNumber",
    (row) => {
      const ex = exportImasDischarge(
        REACTOR_PRESETS[row.preset].params,
        row.shotNumber,
        row.runId,
        row.mgiNeonKpaM3,
        row.saddleCoilCurrentKa,
      );
      expect(ex.dischargeSha256).toBe(row.dischargeSha256);
    },
  );
});

