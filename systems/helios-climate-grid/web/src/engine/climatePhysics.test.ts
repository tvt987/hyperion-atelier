import { describe, expect, it } from "vitest";
import {
  BETZ_LIMIT,
  DEFAULT_ATMOSPHERE_PARAMS,
  DEFAULT_GRID_PARAMS,
  DEFAULT_WAKE_PARAMS,
  EARTH_OMEGA_RAD_S,
  balanceGrid,
  betzCappedTurbinePowerMw,
  buildForecastExport,
  circleOverlapArea,
  clamp,
  jensenSingleWakeVelocity,
  simulateAtmosphere,
  simulateWakeArray,
} from "./climatePhysics";
import { COPY } from "../data/i18n";

describe("Geometry & Core Aerodynamic Primitives", () => {
  it("clamp bounds values cleanly", () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(4.5, 0, 10)).toBe(4.5);
  });

  it("circleOverlapArea returns 0 when circles are disjoint", () => {
    expect(circleOverlapArea(100, 100, 220)).toBe(0);
  });

  it("circleOverlapArea returns 0 when circles are tangent", () => {
    expect(circleOverlapArea(80, 120, 200)).toBe(0);
  });

  it("circleOverlapArea returns smaller disk area when nested", () => {
    expect(circleOverlapArea(160, 100, 10)).toBeCloseTo(Math.PI * 10000, 6);
  });

  it("circleOverlapArea decreases monotonically with separation", () => {
    const a1 = circleOverlapArea(120, 100, 30);
    const a2 = circleOverlapArea(120, 100, 100);
    const a3 = circleOverlapArea(120, 100, 175);
    expect(a1).toBeGreaterThan(a2);
    expect(a2).toBeGreaterThan(a3);
    expect(a3).toBeGreaterThan(0);
  });

  it("jensenSingleWakeVelocity matches Park (1983) closed form", () => {
    const v0 = 10;
    const ct = 0.8;
    const k = 0.05;
    const x = 1000;
    const d = 200;
    const expected = v0 * (1 - (1 - Math.sqrt(1 - ct)) / Math.pow(1 + (2 * k * x) / d, 2));
    expect(jensenSingleWakeVelocity(v0, ct, k, x, d)).toBeCloseTo(expected, 10);
  });

  it("jensenSingleWakeVelocity recovers monotonically downstream", () => {
    const near = jensenSingleWakeVelocity(10, 0.82, 0.05, 400, 236);
    const mid = jensenSingleWakeVelocity(10, 0.82, 0.05, 1200, 236);
    const far = jensenSingleWakeVelocity(10, 0.82, 0.05, 2800, 236);
    expect(near).toBeLessThan(mid);
    expect(mid).toBeLessThan(far);
    expect(far).toBeLessThan(10);
  });

  it("jensenSingleWakeVelocity recovers faster at higher wake decay k", () => {
    const offshore = jensenSingleWakeVelocity(10, 0.8, 0.04, 1400, 236);
    const rough = jensenSingleWakeVelocity(10, 0.8, 0.09, 1400, 236);
    expect(rough).toBeGreaterThan(offshore);
  });

  it("jensenSingleWakeVelocity gives zero deficit when Ct is zero", () => {
    expect(jensenSingleWakeVelocity(11.5, 0, 0.05, 1000, 236)).toBeCloseTo(11.5, 10);
  });

  it("betzCappedTurbinePowerMw returns 0 below cut-in speed", () => {
    expect(betzCappedTurbinePowerMw(2.9, 1.225, 236, 0.48, 15)).toBe(0);
  });

  it("betzCappedTurbinePowerMw returns 0 above cut-out speed", () => {
    expect(betzCappedTurbinePowerMw(25.2, 1.225, 236, 0.48, 15)).toBe(0);
  });

  it("betzCappedTurbinePowerMw enforces 16/27 Betz limit", () => {
    const atBetz = betzCappedTurbinePowerMw(8, 1.225, 236, BETZ_LIMIT, 20);
    const aboveBetz = betzCappedTurbinePowerMw(8, 1.225, 236, 0.88, 20);
    expect(aboveBetz).toBeCloseTo(atBetz, 10);
  });

  it("betzCappedTurbinePowerMw scales cubically below rated power", () => {
    const p5 = betzCappedTurbinePowerMw(5, 1.225, 236, 0.45, 15);
    const p10 = betzCappedTurbinePowerMw(10, 1.225, 236, 0.45, 15);
    expect(p10 / p5).toBeCloseTo(8.0, 5);
  });

  it("betzCappedTurbinePowerMw caps output at rated capacity", () => {
    expect(betzCappedTurbinePowerMw(19, 1.225, 236, 0.48, 15)).toBe(15);
  });

  it("betzCappedTurbinePowerMw applies cos^1.88 yaw power reduction", () => {
    const p0 = betzCappedTurbinePowerMw(9, 1.225, 236, 0.48, 15, 0);
    const p20 = betzCappedTurbinePowerMw(9, 1.225, 236, 0.48, 15, 20);
    expect(p20 / p0).toBeCloseTo(Math.pow(Math.cos((20 * Math.PI) / 180), 1.88), 5);
  });
});

describe("Planetary Atmospheric Circulation, Coriolis, Rossby & 10-Day Ensemble Skill", () => {
  it("computes exact Northern Hemisphere Coriolis parameter at 30 deg", () => {
    const res = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, latitudeDeg: 30 });
    expect(res.coriolisFRadS).toBeCloseTo(2 * EARTH_OMEGA_RAD_S * 0.5, 8);
    expect(res.coriolisDeflection).toBe("RIGHT_NORTHERN");
  });

  it("reverses Coriolis sign and deflection in Southern Hemisphere", () => {
    const north = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, latitudeDeg: 42 });
    const south = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, latitudeDeg: -42 });
    expect(south.coriolisFRadS).toBeCloseTo(-north.coriolisFRadS, 8);
    expect(south.coriolisDeflection).toBe("LEFT_SOUTHERN");
  });

  it("guards against equatorial Coriolis singularity at latitude 0", () => {
    const eq = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, latitudeDeg: 0 });
    expect(Number.isFinite(eq.geostrophicWindMs)).toBe(true);
    expect(eq.geostrophicWindMs).toBeGreaterThan(0);
  });

  it("scales geostrophic wind linearly with horizontal pressure gradient", () => {
    const low = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, pressureGradientHpaPer100km: 1.4 });
    const high = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, pressureGradientHpaPer100km: 2.8 });
    expect(high.geostrophicWindMs / low.geostrophicWindMs).toBeCloseTo(2.0, 2);
  });

  it("increases geostrophic wind speed at upper-tropospheric jet altitudes due to lower density", () => {
    const surface = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, altitudeKm: 0.5 });
    const jet = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, altitudeKm: 10.5 });
    expect(jet.airDensityKgM3).toBeLessThan(surface.airDensityKgM3);
    expect(jet.geostrophicWindMs).toBeGreaterThan(surface.geostrophicWindMs);
  });

  it("converts geostrophic wind from m/s to km/h accurately", () => {
    const res = simulateAtmosphere(DEFAULT_ATMOSPHERE_PARAMS);
    expect(res.geostrophicWindKmh).toBeCloseTo(res.geostrophicWindMs * 3.6, 1);
  });

  it("shortens Rossby wavelength as wavenumber m increases", () => {
    const m3 = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, rossbyWavenumber: 3 });
    const m8 = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, rossbyWavenumber: 8 });
    expect(m8.rossbyWavelengthKm).toBeLessThan(m3.rossbyWavelengthKm);
  });

  it("classifies retrograding Rossby wave regime for ultra-long wave & weak background jet", () => {
    const res = simulateAtmosphere({
      ...DEFAULT_ATMOSPHERE_PARAMS,
      rossbyWavenumber: 2,
      meridionalWavenumber: 0.4,
      jetBaseSpeedMs: 16,
    });
    expect(res.rossbyPhaseSpeedMs).toBeLessThan(0);
    expect(res.synopticRegime).toBe("RETROGRADING_TROUGH");
  });

  it("classifies zonal jet surge when geostrophic jet exceeds 65 m/s", () => {
    const res = simulateAtmosphere({
      ...DEFAULT_ATMOSPHERE_PARAMS,
      pressureGradientHpaPer100km: 3.4,
      jetBaseSpeedMs: 65,
      rossbyWavenumber: 6,
    });
    expect(res.geostrophicWindMs).toBeGreaterThan(65);
    expect(res.synopticRegime).toBe("ZONAL_JET_SURGE");
  });

  it("classifies omega blocking regime when Rossby phase speed approaches zero", () => {
    const res = simulateAtmosphere({
      ...DEFAULT_ATMOSPHERE_PARAMS,
      rossbyWavenumber: 2,
      meridionalWavenumber: 1.0,
      jetBaseSpeedMs: 16.5,
    });
    expect(Math.abs(res.rossbyPhaseSpeedMs)).toBeLessThan(4.0);
    expect(res.synopticRegime).toBe("BLOCKING_OMEGA");
  });

  it("intensifies cyclone peak wind and contracts RMW as central pressure drops", () => {
    const mild = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, cycloneCentralPressureHpa: 996 });
    const extreme = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, cycloneCentralPressureHpa: 890 });
    expect(extreme.cyclonePeakWindMs).toBeGreaterThan(mild.cyclonePeakWindMs);
    expect(extreme.cycloneRmwKm).toBeLessThan(mild.cycloneRmwKm);
    expect(extreme.cycloneCategory).toBe("CAT_5_EXTREME");
  });

  it("returns zero cyclone wind when central pressure is at or above ambient", () => {
    const res = simulateAtmosphere({
      ...DEFAULT_ATMOSPHERE_PARAMS,
      cycloneCentralPressureHpa: 1014,
      ambientPressureHpa: 1013.25,
    });
    expect(res.cyclonePressureDeficitHpa).toBe(0);
    expect(res.cyclonePeakWindMs).toBe(0);
    expect(res.cycloneCategory).toBe("TROPICAL_DEPRESSION");
  });

  it("generates 10 daily ensemble skill entries with monotonic RMSE growth and ACC decay", () => {
    const res = simulateAtmosphere(DEFAULT_ATMOSPHERE_PARAMS);
    expect(res.ensembleSkill).toHaveLength(10);
    for (let i = 0; i < 9; i++) {
      expect(res.ensembleSkill[i].nwpAcc).toBeGreaterThanOrEqual(res.ensembleSkill[i + 1].nwpAcc);
      expect(res.ensembleSkill[i].aiAcc).toBeGreaterThanOrEqual(res.ensembleSkill[i + 1].aiAcc);
      expect(res.ensembleSkill[i].nwpRmseM).toBeLessThan(res.ensembleSkill[i + 1].nwpRmseM);
      expect(res.ensembleSkill[i].aiRmseM).toBeLessThan(res.ensembleSkill[i + 1].aiRmseM);
    }
  });

  it("shows AI Graph-Ensemble outperforming Physics NWP across all 10 lead days", () => {
    const res = simulateAtmosphere(DEFAULT_ATMOSPHERE_PARAMS);
    for (const day of res.ensembleSkill) {
      expect(day.aiRmseM).toBeLessThan(day.nwpRmseM);
      expect(day.aiAcc).toBeGreaterThan(day.nwpAcc);
      expect(day.aiCrpsM).toBeLessThan(day.nwpCrpsM);
      expect(day.accGain).toBeGreaterThan(0);
    }
    expect(res.aiSkillfulDays).toBeGreaterThan(res.nwpSkillfulDays);
    expect(res.skillHorizonGainDays).toBeGreaterThan(1.0);
    expect(res.day5RmseReductionPct).toBeGreaterThan(12.0);
  });

  it("improves forecast RMSE when ensemble member count increases", () => {
    const small = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, ensembleMembers: 15 });
    const large = simulateAtmosphere({ ...DEFAULT_ATMOSPHERE_PARAMS, ensembleMembers: 150 });
    expect(large.ensembleSkill[4].aiRmseM).toBeLessThan(small.ensembleSkill[4].aiRmseM);
  });
});

describe("Offshore Wind Farm Jensen Park (1983) Wake Physics & Yaw Steering", () => {
  it("achieves calibrated +11.45% yaw wake-steering AEP gain on baseline aligned offshore array", () => {
    const res = simulateWakeArray(DEFAULT_WAKE_PARAMS);
    expect(res.yawSteeringAepGainPct).toBeGreaterThanOrEqual(11.0);
    expect(res.yawSteeringAepGainPct).toBeLessThanOrEqual(11.9);
    expect(res.totalPowerMw).toBeGreaterThan(res.baselineAlignedPowerMw);
    expect(res.aepGainGwh).toBeGreaterThan(0);
  });

  it("staggered array layout outperforms aligned baseline substantially", () => {
    const aligned = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, layout: "aligned", yawSteeringEnabled: false });
    const staggered = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, layout: "staggered", yawSteeringEnabled: false });
    expect(staggered.totalPowerMw).toBeGreaterThan(aligned.totalPowerMw);
    expect(staggered.wakeLossPct).toBeLessThan(aligned.wakeLossPct);
  });

  it("sets yaw angle and wake deflection to zero on the final downstream row", () => {
    const res = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, yawSteeringEnabled: true });
    for (const t of res.turbines) {
      if (t.row === DEFAULT_WAKE_PARAMS.rows - 1) {
        expect(t.yawDeg).toBe(0);
        expect(t.wakeDeflectionM).toBe(0);
      } else {
        expect(t.yawDeg).toBeGreaterThan(0);
        expect(t.wakeDeflectionM).toBeGreaterThan(0);
      }
    }
  });

  it("matches baseline aligned power exactly when yaw steering is disabled", () => {
    const res = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, layout: "aligned", yawSteeringEnabled: false });
    expect(res.totalPowerMw).toBe(res.baselineAlignedPowerMw);
    expect(res.totalGainVsAlignedPct).toBe(0);
    expect(res.turbines.every((t) => t.yawDeg === 0)).toBe(true);
  });

  it("gives row-0 upwind turbines zero wake deficit under headwind", () => {
    const res = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, windDirectionDeg: 0 });
    const row0 = res.turbines.filter((t) => t.row === 0);
    expect(row0).toHaveLength(5);
    expect(row0.every((t) => t.wakeDeficitPct === 0)).toBe(true);
    expect(row0.every((t) => Math.abs(t.inflowMs - 9.8) < 1e-3)).toBe(true);
  });

  it("flags Betz cap enforcement whenever Cp exceeds 16/27", () => {
    const over = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, powerCoeffCp: 0.65 });
    const ok = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, powerCoeffCp: 0.48 });
    expect(over.betzCapped).toBe(true);
    expect(over.effectiveCp).toBeCloseTo(BETZ_LIMIT, 5);
    expect(ok.betzCapped).toBe(false);
    expect(ok.effectiveCp).toBeCloseTo(0.48, 5);
  });

  it("reduces array wake losses with wider streamwise spacing", () => {
    const dense = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, streamwiseSpacingD: 4.0, yawSteeringEnabled: false });
    const sparse = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, streamwiseSpacingD: 9.5, yawSteeringEnabled: false });
    expect(sparse.wakeLossPct).toBeLessThan(dense.wakeLossPct);
    expect(sparse.totalPowerMw).toBeGreaterThan(dense.totalPowerMw);
  });

  it("computes turbine count and installed capacity matching rows * cols", () => {
    const res = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, rows: 3, cols: 6, ratedPowerMw: 12 });
    expect(res.turbineCount).toBe(18);
    expect(res.turbines).toHaveLength(18);
    expect(res.installedCapacityMw).toBe(216);
  });

  it("handles oblique wind inflow angles cleanly", () => {
    const oblique = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, windDirectionDeg: 25 });
    expect(oblique.totalPowerMw).toBeGreaterThan(0);
    expect(oblique.avgInflowMs).toBeLessThanOrEqual(DEFAULT_WAKE_PARAMS.freestreamWindMs);
  });

  it("reaches near-rated plateau at strong offshore winds", () => {
    const strong = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, freestreamWindMs: 21, yawSteeringEnabled: false });
    expect(strong.totalPowerMw).toBeLessThanOrEqual(strong.installedCapacityMw);
    expect(strong.capacityFactorPct).toBeGreaterThan(90);
  });

  it("triggers high-wind cut-out shutdown above 25 m/s on upwind row", () => {
    const storm = simulateWakeArray({ ...DEFAULT_WAKE_PARAMS, freestreamWindMs: 27.0, yawSteeringEnabled: false });
    const row0 = storm.turbines.filter((t) => t.row === 0);
    expect(row0.every((t) => t.powerMw === 0)).toBe(true);
  });

  it("computes consistent wake cone expansion radius larger than rotor radius", () => {
    const res = simulateWakeArray(DEFAULT_WAKE_PARAMS);
    const rotorR = DEFAULT_WAKE_PARAMS.rotorDiameterM / 2;
    expect(res.turbines.every((t) => t.wakeConeEndRadiusM > rotorR)).toBe(true);
  });
});

describe("24-Hour Offshore Wind + Solar PV + LFP BESS Grid Balancing Solver", () => {
  it("produces 24 sequential hourly dispatch intervals from 0 to 23", () => {
    const res = balanceGrid(DEFAULT_GRID_PARAMS);
    expect(res.hourly).toHaveLength(24);
    expect(res.hourly.map((h) => h.hour)).toEqual(Array.from({ length: 24 }, (_, i) => i));
  });

  it("conserves power strictly on every single hour", () => {
    const res = balanceGrid(DEFAULT_GRID_PARAMS);
    for (const pt of res.hourly) {
      const supply = pt.offshoreWindGw + pt.solarPvGw + pt.bessDischargeGw + pt.residualFirmingGw;
      const sink = pt.demandGw + pt.bessChargeGw + pt.curtailmentGw;
      expect(supply).toBeCloseTo(sink, 2);
    }
  });

  it("keeps LFP BESS State-of-Charge strictly within [minSocPct, maxSocPct]", () => {
    const res = balanceGrid({ ...DEFAULT_GRID_PARAMS, minSocPct: 15, maxSocPct: 88, initialSocPct: 50 });
    for (const pt of res.hourly) {
      expect(pt.socPct).toBeGreaterThanOrEqual(14.99);
      expect(pt.socPct).toBeLessThanOrEqual(88.01);
    }
  });

  it("never exceeds BESS inverter power limit or charges & discharges simultaneously", () => {
    const res = balanceGrid({ ...DEFAULT_GRID_PARAMS, bessPowerGw: 1.9 });
    for (const pt of res.hourly) {
      expect(pt.bessChargeGw).toBeLessThanOrEqual(1.901);
      expect(pt.bessDischargeGw).toBeLessThanOrEqual(1.901);
      expect(pt.bessChargeGw > 0 && pt.bessDischargeGw > 0).toBe(false);
    }
  });

  it("produces zero solar output during night hours and positive output at noon", () => {
    const res = balanceGrid(DEFAULT_GRID_PARAMS);
    for (const h of [0, 1, 2, 3, 4, 5, 19, 20, 21, 22, 23]) {
      expect(res.hourly[h].solarPvGw).toBe(0);
    }
    expect(res.hourly[12].solarPvGw).toBeGreaterThan(2.0);
  });

  it("attenuates solar generation under heavy cloud cover", () => {
    const clear = balanceGrid({ ...DEFAULT_GRID_PARAMS, cloudCoverPct: 5 });
    const cloudy = balanceGrid({ ...DEFAULT_GRID_PARAMS, cloudCoverPct: 85 });
    expect(cloudy.totalSolarGwh).toBeLessThan(clear.totalSolarGwh);
  });

  it("propagates wake-steering boost directly into higher offshore wind GWh and clean share", () => {
    const base = balanceGrid({ ...DEFAULT_GRID_PARAMS, wakeSteeringBoostPct: 0 });
    const boosted = balanceGrid({ ...DEFAULT_GRID_PARAMS, wakeSteeringBoostPct: 11.45 });
    expect(boosted.totalWindGwh).toBeGreaterThan(base.totalWindGwh);
    expect(boosted.renewablePenetrationPct).toBeGreaterThanOrEqual(base.renewablePenetrationPct);
  });

  it("reduces curtailment and residual firming with larger LFP BESS capacity", () => {
    const small = balanceGrid({
      ...DEFAULT_GRID_PARAMS,
      windCapacityGw: 9.0,
      solarCapacityGw: 7.0,
      bessPowerGw: 0.4,
      bessEnergyGwh: 1.5,
    });
    const big = balanceGrid({
      ...DEFAULT_GRID_PARAMS,
      windCapacityGw: 9.0,
      solarCapacityGw: 7.0,
      bessPowerGw: 4.5,
      bessEnergyGwh: 22.0,
    });
    expect(big.totalCurtailmentGwh).toBeLessThanOrEqual(small.totalCurtailmentGwh);
    expect(big.totalResidualFirmingGwh).toBeLessThanOrEqual(small.totalResidualFirmingGwh);
  });

  it("achieves OPTIMAL_TIER_1 stability grade under strong wind + solar + BESS portfolio", () => {
    const res = balanceGrid({
      ...DEFAULT_GRID_PARAMS,
      windCapacityGw: 10.5,
      solarCapacityGw: 7.5,
      bessPowerGw: 4.5,
      bessEnergyGwh: 22.0,
      peakDemandGw: 9.5,
    });
    expect(res.renewablePenetrationPct).toBeGreaterThanOrEqual(90);
    expect(res.gridStabilityGrade).toBe("OPTIMAL_TIER_1");
  });

  it("triggers RESERVE_WATCH grade when renewable fleet is severely undersized", () => {
    const res = balanceGrid({
      ...DEFAULT_GRID_PARAMS,
      windCapacityGw: 1.0,
      solarCapacityGw: 0.4,
      bessPowerGw: 0.4,
      bessEnergyGwh: 1.5,
      peakDemandGw: 16.0,
    });
    expect(res.renewablePenetrationPct).toBeLessThan(55);
    expect(res.gridStabilityGrade).toBe("RESERVE_WATCH");
  });

  it("computes positive avoided CO2 and valid frequency band around 50 Hz", () => {
    const res = balanceGrid(DEFAULT_GRID_PARAMS);
    expect(res.avoidedCo2Kt).toBeGreaterThan(20);
    expect(res.maxFrequencyDeviationMhz).toBeLessThanOrEqual(180);
    for (const pt of res.hourly) {
      expect(pt.gridFrequencyHz).toBeGreaterThanOrEqual(49.8);
      expect(pt.gridFrequencyHz).toBeLessThanOrEqual(50.2);
    }
  });
});

describe("CF-1.10 NetCDF Metadata, RFC 7946 GeoJSON Export & Bilingual Parity", () => {
  it("exports valid CF-1.10 NetCDF metadata and RFC 7946 GeoJSON FeatureCollection", () => {
    const bundle = buildForecastExport(
      "HELIOS-NORTH-SEA-2026",
      54.15,
      2.85,
      DEFAULT_ATMOSPHERE_PARAMS,
      DEFAULT_WAKE_PARAMS,
      DEFAULT_GRID_PARAMS
    );
    expect(bundle.schemaVersion).toBe("3.0.0");
    expect(bundle.netcdfMetadata.conventions).toBe("CF-1.10");
    expect(bundle.geojson.type).toBe("FeatureCollection");
    expect(bundle.geojson.features).toHaveLength(23);
    expect(bundle.summary.featureCount).toBe(23);
  });

  it("contains all 4 required geospatial roles with valid WGS-84 coordinates", () => {
    const bundle = buildForecastExport(
      "SOUTH-CHINA-SEA-HUB",
      11.4,
      109.2,
      DEFAULT_ATMOSPHERE_PARAMS,
      { ...DEFAULT_WAKE_PARAMS, rows: 3, cols: 4 },
      DEFAULT_GRID_PARAMS
    );
    expect(bundle.geojson.features).toHaveLength(15);
    const roles = new Set(bundle.geojson.features.map((f) => String(f.properties.role)));
    expect(roles).toEqual(
      new Set(["offshore_turbine", "planetary_jetstream", "cyclone_eye", "hvdc_bess_substation"])
    );
    for (const feat of bundle.geojson.features) {
      if (feat.geometry.type === "Point") {
        const [lon, lat] = feat.geometry.coordinates;
        expect(lon).toBeGreaterThanOrEqual(-180);
        expect(lon).toBeLessThanOrEqual(180);
        expect(lat).toBeGreaterThanOrEqual(-90);
        expect(lat).toBeLessThanOrEqual(90);
      } else {
        expect(feat.geometry.coordinates.length).toBeGreaterThanOrEqual(25);
      }
    }
  });

  it("produces deterministic manifest digest for identical scenario inputs", () => {
    const b1 = buildForecastExport(
      "DET-TEST",
      54.15,
      2.85,
      DEFAULT_ATMOSPHERE_PARAMS,
      DEFAULT_WAKE_PARAMS,
      DEFAULT_GRID_PARAMS
    );
    const b2 = buildForecastExport(
      "DET-TEST",
      54.15,
      2.85,
      DEFAULT_ATMOSPHERE_PARAMS,
      DEFAULT_WAKE_PARAMS,
      DEFAULT_GRID_PARAMS
    );
    expect(b1.netcdfMetadata.manifest_digest).toBe(b2.netcdfMetadata.manifest_digest);
  });

  it("keeps EN and VI i18n bundles complete with zero UI emojis or dingbats", () => {
    const forbiddenPattern = /[\u2700-\u27BF\u{1F300}-\u{1FAFF}]/u;
    const enJson = JSON.stringify(COPY.en);
    const viJson = JSON.stringify(COPY.vi);
    expect(forbiddenPattern.test(enJson)).toBe(false);
    expect(forbiddenPattern.test(viJson)).toBe(false);
    expect(Object.keys(COPY.en.tabs)).toEqual(Object.keys(COPY.vi.tabs));
    expect(Object.keys(COPY.en.kpi)).toEqual(Object.keys(COPY.vi.kpi));
    expect(Object.keys(COPY.en.controls)).toEqual(Object.keys(COPY.vi.controls));
    expect(COPY.en.shortcutsModal.items).toHaveLength(6);
    expect(COPY.vi.shortcutsModal.items).toHaveLength(6);
  });

  it("matches exact Python backend reference numbers for default calibration", () => {
    const atmo = simulateAtmosphere(DEFAULT_ATMOSPHERE_PARAMS);
    const wake = simulateWakeArray(DEFAULT_WAKE_PARAMS);
    const grid = balanceGrid(DEFAULT_GRID_PARAMS);
    expect(atmo.airDensityKgM3).toBeCloseTo(0.351, 3);
    expect(wake.baselineAlignedPowerMw).toBeCloseTo(139.88, 1);
    expect(wake.alignedYawSteeredPowerMw).toBeCloseTo(155.89, 1);
    expect(wake.staggeredYawSteeredPowerMw).toBeCloseTo(200.13, 1);
    expect(wake.yawSteeringAepGainPct).toBeCloseTo(11.45, 1);
    expect(grid.hourly).toHaveLength(24);
  });
});
