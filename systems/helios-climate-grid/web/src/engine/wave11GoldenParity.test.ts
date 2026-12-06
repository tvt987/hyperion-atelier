import { describe, expect, it } from "vitest";
import goldenVectorsRaw from "../../../tests/golden_vectors.json";
import {
  BETZ_LIMIT,
  DEFAULT_ATMOSPHERE_PARAMS,
  DEFAULT_GRID_PARAMS,
  DEFAULT_WAKE_PARAMS,
  TROPICAL_SURFACE_DENSITY_KG_M3,
  balanceGrid,
  buildForecastExport,
  hollandRadialPressureHpa,
  hollandRadialWindMs,
  hollandShapeParameterB,
  jensenSingleWakeVelocity,
  sha256Hex,
  simulateAtmosphere,
  simulateWakeArray,
  type AtmosphereParams,
  type GridBalanceParams,
  type WakeArrayParams,
} from "./climatePhysics";
import {
  getInitialApiMode,
  probeSameOriginApiHealth,
} from "./apiClient";
import {
  CYCLONE_VORTEX_FRAGMENT_SHADER,
  JENSEN_WAKE_FRAGMENT_SHADER,
  PLANETARY_LIMB_FRAGMENT_SHADER,
  PLANETARY_SURFACE_FRAGMENT_SHADER,
  createCycloneVortexMaterial,
  createJensenWakePlumeMaterial,
  createNorthSeaHubRingMaterial,
  createPlanetaryCloudDeckMaterial,
  createPlanetaryEarthDataTexture,
  createPlanetaryEarthMaterial,
  createPlanetaryRayleighLimbMaterial,
  detectRenderTier,
} from "../graphics";
import {
  decodeAndVerifyReplayToken,
  encodeReplayToken,
} from "./deterministicReplayCodec";
import { COPY } from "../data/i18n";

interface GoldenVectors {
  schemaVersion: string;
  constants: {
    betzLimit: number;
    earthOmegaRadS: number;
    tropicalSurfaceDensityKgM3: number;
    bessConservationToleranceMwh: number;
  };
  rossbyAndGeostrophic: Array<{
    id: string;
    input: AtmosphereParams;
    expected: Record<string, number | string | boolean>;
  }>;
  hollandCycloneProfiles: Array<{
    id: string;
    rmwKm: number;
    pressureDeficitHpa: number;
    coriolisFRadS: number;
    hollandB: number;
    samples: Array<{ radiusKm: number; windMs: number }>;
  }>;
  jensenJimenezWake: Array<{
    id: string;
    input: WakeArrayParams;
    expected: Record<string, number | string | boolean>;
  }>;
  gridBalance24h: Array<{
    id: string;
    input: GridBalanceParams;
    expected: Record<string, number | string | boolean>;
  }>;
  exportParity: {
    scenarioName: string;
    originLatDeg: number;
    originLonDeg: number;
    featureCount: number;
    sha256ParityDigest: string;
  };
}

const GOLDEN = goldenVectorsRaw as unknown as GoldenVectors;

describe("Wave 11 Cross-Language Golden Vectors — Rossby & Geostrophic Parity", () => {
  it("loads shared tests/golden_vectors.json at v4.0.0 with exact physical constants", () => {
    expect(GOLDEN.schemaVersion).toBe("4.0.0");
    expect(GOLDEN.constants.betzLimit).toBeCloseTo(BETZ_LIMIT, 6);
    expect(GOLDEN.constants.bessConservationToleranceMwh).toBe(1e-3);
  });

  for (const vec of GOLDEN.rossbyAndGeostrophic) {
    it(`matches locked Python reference for ${vec.id}`, () => {
      const res = simulateAtmosphere(vec.input);
      if (typeof vec.expected.airDensityKgM3 === "number") {
        expect(res.airDensityKgM3).toBeCloseTo(vec.expected.airDensityKgM3, 4);
      }
      if (typeof vec.expected.coriolisFRadS === "number") {
        expect(res.coriolisFRadS).toBeCloseTo(vec.expected.coriolisFRadS, 8);
      }
      if (typeof vec.expected.coriolisDeflection === "string") {
        expect(res.coriolisDeflection).toBe(vec.expected.coriolisDeflection);
      }
      if (typeof vec.expected.geostrophicWindMs === "number") {
        expect(res.geostrophicWindMs).toBeCloseTo(vec.expected.geostrophicWindMs, 2);
      }
      if (typeof vec.expected.rossbyWavelengthKm === "number") {
        expect(res.rossbyWavelengthKm).toBeCloseTo(vec.expected.rossbyWavelengthKm, 1);
      }
      if (typeof vec.expected.rossbyPhaseSpeedMs === "number") {
        expect(res.rossbyPhaseSpeedMs).toBeCloseTo(vec.expected.rossbyPhaseSpeedMs, 2);
      }
      if (vec.expected.mustBeRetrograde === true) {
        expect(res.rossbyPhaseSpeedMs).toBeLessThan(0);
      }
      if (typeof vec.expected.synopticRegime === "string") {
        expect(res.synopticRegime).toBe(vec.expected.synopticRegime);
      }
      if (typeof vec.expected.hollandB === "number") {
        expect(res.hollandB).toBeCloseTo(vec.expected.hollandB, 4);
      }
      if (typeof vec.expected.hollandPeakWindMs === "number") {
        expect(res.hollandPeakWindMs).toBeCloseTo(vec.expected.hollandPeakWindMs, 2);
      }
      if (typeof vec.expected.aiSkillfulDays === "number") {
        expect(res.aiSkillfulDays).toBeCloseTo(vec.expected.aiSkillfulDays, 2);
      }
      if (typeof vec.expected.nwpSkillfulDays === "number") {
        expect(res.nwpSkillfulDays).toBeCloseTo(vec.expected.nwpSkillfulDays, 2);
      }
    });
  }
});

describe("Wave 11 Cross-Language Golden Vectors — Holland (1980) Cyclone Profile V(r)", () => {
  for (const prof of GOLDEN.hollandCycloneProfiles) {
    it(`matches Holland (1980) radial gradient wind samples for ${prof.id}`, () => {
      const bVal = hollandShapeParameterB(prof.pressureDeficitHpa);
      expect(bVal).toBeCloseTo(prof.hollandB, 4);

      for (const sample of prof.samples) {
        const v = hollandRadialWindMs(
          sample.radiusKm,
          prof.rmwKm,
          prof.pressureDeficitHpa,
          prof.coriolisFRadS,
          TROPICAL_SURFACE_DENSITY_KG_M3,
          bVal
        );
        expect(v).toBeCloseTo(sample.windMs, 3);
      }

      // Eye calm -> peak near RMW -> outer decay invariant
      const vEye = hollandRadialWindMs(0, prof.rmwKm, prof.pressureDeficitHpa, prof.coriolisFRadS);
      const vRmw = hollandRadialWindMs(prof.rmwKm, prof.rmwKm, prof.pressureDeficitHpa, prof.coriolisFRadS);
      const vFar = hollandRadialWindMs(prof.rmwKm * 4, prof.rmwKm, prof.pressureDeficitHpa, prof.coriolisFRadS);
      expect(vEye).toBe(0);
      expect(vRmw).toBeGreaterThan(vFar);
      expect(vFar).toBeGreaterThan(0);
    });
  }

  it("Holland (1980) sea-level pressure recovers monotonically from eye to ambient", () => {
    const p0 = hollandRadialPressureHpa(0, 35, 948, 1013.25);
    const pRmw = hollandRadialPressureHpa(35, 35, 948, 1013.25);
    const pFar = hollandRadialPressureHpa(300, 35, 948, 1013.25);
    expect(p0).toBe(948);
    expect(pRmw).toBeGreaterThan(p0);
    expect(pFar).toBeGreaterThan(pRmw);
    expect(pFar).toBeLessThanOrEqual(1013.25);
  });
});

describe("Wave 11 Cross-Language Golden Vectors — Jensen-Jimenez-Katic Wake & Betz Parity", () => {
  for (const vec of GOLDEN.jensenJimenezWake) {
    it(`matches locked Python wake reference for ${vec.id}`, () => {
      const res = simulateWakeArray(vec.input);
      expect(res.effectiveCp).toBeLessThanOrEqual(BETZ_LIMIT + 1e-6);

      if (typeof vec.expected.totalPowerMw === "number") {
        expect(res.totalPowerMw).toBeCloseTo(vec.expected.totalPowerMw, 2);
      }
      if (typeof vec.expected.baselineAlignedPowerMw === "number") {
        expect(res.baselineAlignedPowerMw).toBeCloseTo(vec.expected.baselineAlignedPowerMw, 2);
      }
      if (typeof vec.expected.alignedYawSteeredPowerMw === "number") {
        expect(res.alignedYawSteeredPowerMw).toBeCloseTo(vec.expected.alignedYawSteeredPowerMw, 2);
      }
      if (typeof vec.expected.staggeredYawSteeredPowerMw === "number") {
        expect(res.staggeredYawSteeredPowerMw).toBeCloseTo(vec.expected.staggeredYawSteeredPowerMw, 2);
      }
      if (typeof vec.expected.yawSteeringAepGainPct === "number") {
        expect(res.yawSteeringAepGainPct).toBeCloseTo(vec.expected.yawSteeringAepGainPct, 2);
      }
      if (typeof vec.expected.effectiveCp === "number") {
        expect(res.effectiveCp).toBeCloseTo(vec.expected.effectiveCp, 6);
      }
      if (typeof vec.expected.betzCapped === "boolean") {
        expect(res.betzCapped).toBe(vec.expected.betzCapped);
      }
      if (vec.expected.deltaPowerMwPositive === true) {
        expect(res.alignedYawSteeredPowerMw - res.baselineAlignedPowerMw).toBeGreaterThan(0);
      }
      if (vec.expected.row4YawDeg === 0) {
        const lastRow = res.turbines.filter((t) => t.row === vec.input.rows - 1);
        expect(lastRow.every((t) => t.yawDeg === 0)).toBe(true);
      }
      if (typeof vec.expected.singleWakeAt1000m === "number") {
        const single = jensenSingleWakeVelocity(
          vec.input.freestreamWindMs,
          vec.input.thrustCoeffCt,
          vec.input.wakeDecayK,
          1000,
          vec.input.rotorDiameterM
        );
        expect(single).toBeCloseTo(vec.expected.singleWakeAt1000m, 5);
      }
    });
  }
});

describe("Wave 11 Cross-Language Golden Vectors — 24h BESS Conservation < 1e-3 MWh & SHA-256 Parity", () => {
  for (const vec of GOLDEN.gridBalance24h) {
    it(`conserves BESS energy strictly < 1e-3 MWh across all 24h for ${vec.id}`, () => {
      const res = balanceGrid(vec.input);
      expect(res.maxBessConservationErrorMwh).toBeLessThan(GOLDEN.constants.bessConservationToleranceMwh);

      const eta = Math.sqrt(vec.input.roundTripEfficiency);
      let prevMwh = (vec.input.initialSocPct / 100) * vec.input.bessEnergyGwh * 1000;
      for (const pt of res.hourly) {
        const expectedDelta = eta * pt.bessChargeMwh - pt.bessDischargeMwh / eta;
        const residual = Math.abs(pt.socMwh - prevMwh - expectedDelta);
        expect(residual).toBeLessThan(1e-3);
        expect(pt.bessConservationErrorMwh).toBeLessThan(1e-3);
        prevMwh = pt.socMwh;
      }

      if (typeof vec.expected.renewablePenetrationPct === "number") {
        expect(res.renewablePenetrationPct).toBeCloseTo(vec.expected.renewablePenetrationPct, 2);
      }
      if (typeof vec.expected.avoidedCo2Kt === "number") {
        expect(res.avoidedCo2Kt).toBeCloseTo(vec.expected.avoidedCo2Kt, 2);
      }
      if (typeof vec.expected.totalHydroGwh === "number") {
        expect(res.totalHydroGwh).toBeCloseTo(vec.expected.totalHydroGwh, 2);
      }
      if (typeof vec.expected.gridStabilityGrade === "string") {
        expect(res.gridStabilityGrade).toBe(vec.expected.gridStabilityGrade);
      }
    });
  }

  it("matches Python hashlib.sha256 canonical export parity digest byte-for-byte", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    const exp = buildForecastExport(
      GOLDEN.exportParity.scenarioName,
      GOLDEN.exportParity.originLatDeg,
      GOLDEN.exportParity.originLonDeg,
      DEFAULT_ATMOSPHERE_PARAMS,
      DEFAULT_WAKE_PARAMS,
      DEFAULT_GRID_PARAMS
    );
    expect(exp.summary.featureCount).toBe(GOLDEN.exportParity.featureCount);
    expect(exp.summary.sha256ParityDigest).toBe(GOLDEN.exportParity.sha256ParityDigest);
    expect(exp.summary.sha256ParityDigest).toHaveLength(64);
  });
});

describe("Wave 11 AAA Graphics Craft, SwiftShader Hardening & Zero-Error API Client", () => {
  it("bakes procedural Earth continents, bathymetry, shelf & city lights into DataTexture", () => {
    const tex = createPlanetaryEarthDataTexture(128);
    const buf = tex.image.data as Uint8Array;
    let landPx = 0;
    let oceanPx = 0;
    let cityPx = 0;
    let shelfPx = 0;
    for (let i = 0; i < buf.length; i += 4) {
      if (buf[i] >= 122) landPx++;
      else oceanPx++;
      if (buf[i + 2] > 40) cityPx++;
      if (buf[i + 3] > 40) shelfPx++;
    }
    expect(landPx).toBeGreaterThan(1500);
    expect(oceanPx).toBeGreaterThan(5000);
    expect(cityPx).toBeGreaterThan(80);
    expect(shelfPx).toBeGreaterThan(200);
    tex.dispose();
  });

  it("tags all 6 custom climate/wake/cloud/hub GLSL shaders with tonemapping, colorspace & <= 3 FBM octaves", () => {
    const tex = createPlanetaryEarthDataTexture(64);
    const mats = [
      createPlanetaryEarthMaterial(tex),
      createPlanetaryCloudDeckMaterial(),
      createNorthSeaHubRingMaterial(),
      createPlanetaryRayleighLimbMaterial(),
      createCycloneVortexMaterial(),
      createJensenWakePlumeMaterial(),
    ];
    for (const m of mats) {
      expect(typeof m.userData.tvtCustomShader).toBe("string");
      expect(m.fragmentShader).toContain("#include <tonemapping_fragment>");
      expect(m.fragmentShader).toContain("#include <colorspace_fragment>");
      m.dispose();
    }
    tex.dispose();

    // Enforce SwiftShader FBM octave cap <= 3 across planetary surface shader
    expect(PLANETARY_SURFACE_FRAGMENT_SHADER).toContain("i < 3");
    expect(PLANETARY_LIMB_FRAGMENT_SHADER).toContain("uTerminatorColor");
    expect(CYCLONE_VORTEX_FRAGMENT_SHADER).toContain("uHemisphereSign");
    expect(JENSEN_WAKE_FRAGMENT_SHADER).toContain("vDeficit");
  });

  it("encodes & verifies tamper-evident ?replay= 51-member AI ensemble proof bundles", async () => {
    const encoded = await encodeReplayToken({
      appId: "helios-climate-grid",
      seed: 2026051,
      stepCount: 240,
      params: {
        lat: 45,
        members: 51,
        yawDeg: 18.5,
        yawOn: true,
      },
      events: [{ frame: 0, action: "ensemble.init", value: 51 }],
    });
    expect(encoded.token.length).toBeGreaterThan(80);
    const decoded = await decodeAndVerifyReplayToken(encoded.token);
    expect(decoded.valid).toBe(true);
    expect(decoded.payload?.params.members).toBe(51);
    const tampered = await decodeAndVerifyReplayToken(`${encoded.token.slice(0, -2)}AA`);
    expect(tampered.valid).toBe(false);
  });

  it("enforces swiftshaderMaxDpr 1.0 and 512px shadow budget on software WebGL fallback", () => {
    const profile = detectRenderTier(null);
    expect(profile.tier).toBe("balanced-swiftshader");
    expect(profile.maxDpr).toBe(1.0);
    expect(profile.shadowMapSize).toBe(512);
    expect(profile.enableBloom).toBe(false);
  });

  it("defaults API client to deterministic-twin with zero localhost fetch errors", async () => {
    expect(getInitialApiMode()).toBe("deterministic-twin");
    const health = await probeSameOriginApiHealth(false);
    expect(health.mode).toBe("deterministic-twin");
    expect(health.version).toBe("4.0.0");
    expect(health.parityVerified).toBe(true);
  });

  it("keeps EN & VI drawer tabs and camera buttons concise to prevent truncation", () => {
    for (const loc of ["en", "vi"] as const) {
      for (const label of Object.values(COPY[loc].drawerTabs)) {
        expect(label.length).toBeLessThanOrEqual(10);
      }
      for (const label of Object.values(COPY[loc].camera)) {
        expect(label.length).toBeLessThanOrEqual(13);
      }
      for (const label of Object.values(COPY[loc].lighting)) {
        expect(label.length).toBeLessThanOrEqual(11);
      }
    }
  });
});
