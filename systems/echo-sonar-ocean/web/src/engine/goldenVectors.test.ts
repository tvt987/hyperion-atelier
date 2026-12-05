import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  compareOceanProvinces,
  computeAuvSwathAndBudget,
  computeMunkBenchmark,
  computeSoundSpeedProfile,
  evaluateBeaconDetection,
  mackenzieSoundSpeed,
  munkSoundSpeed,
  munkSoundSpeedGradient,
  thorpAbsorptionDbPerKm,
  traceAcousticRays,
  type OceanProvince,
} from "./sonarAcoustics";
import {
  ECHO_SONAR_API_VERSION,
  EchoSonarApiClient,
  detectInitialApiMode,
  getDeterministicHealthSummary,
} from "./apiClient";

const GOLDEN_PATH = path.resolve(process.cwd(), "..", "tests", "golden_vectors.json");
const GOLDEN = JSON.parse(fs.readFileSync(GOLDEN_PATH, "utf-8"));

describe("Shared tests/golden_vectors.json Cross-Language Parity (FE <-> FastAPI)", () => {
  it.each(GOLDEN.mackenzie_1981 as Array<{ temp_c: number; salinity_psu: number; depth_m: number; expected_c_ms: number }>)(
    "Mackenzie (1981) matches golden vector T=$temp_c C, S=$salinity_psu, z=$depth_m m",
    ({ temp_c, salinity_psu, depth_m, expected_c_ms }) => {
      expect(mackenzieSoundSpeed(temp_c, salinity_psu, depth_m)).toBeCloseTo(expected_c_ms, 4);
    }
  );

  it.each(GOLDEN.munk_1974_canonical as Array<{ depth_m: number; expected_c_ms: number; expected_grad_s_inv: number }>)(
    "Munk (1974) canonical SSP & gradient match golden vector z=$depth_m m",
    ({ depth_m, expected_c_ms, expected_grad_s_inv }) => {
      expect(munkSoundSpeed(depth_m)).toBeCloseTo(expected_c_ms, 4);
      expect(munkSoundSpeedGradient(depth_m)).toBeCloseTo(expected_grad_s_inv, 6);
    }
  );

  it("enforces exact Munk (1974) global minimum c(1300m) = 1500.0 m/s and dc/dz = 0", () => {
    expect(munkSoundSpeed(1300)).toBeCloseTo(1500.0, 9);
    expect(munkSoundSpeed(1200)).toBeGreaterThan(1500.0);
    expect(munkSoundSpeed(1400)).toBeGreaterThan(1500.0);
    expect(munkSoundSpeedGradient(1200)).toBeLessThan(0);
    expect(munkSoundSpeedGradient(1300)).toBeCloseTo(0, 12);
    expect(munkSoundSpeedGradient(1400)).toBeGreaterThan(0);
  });

  it("matches Pacific Temperate Munk benchmark RMS & max delta", () => {
    const res = computeMunkBenchmark({ province: "PACIFIC_TEMPERATE" });
    expect(res.rmsDeltaMs).toBeCloseTo(GOLDEN.munk_pacific_benchmark.rms_delta_ms, 3);
    expect(res.maxAbsDeltaMs).toBeCloseTo(GOLDEN.munk_pacific_benchmark.max_abs_delta_ms, 3);
    expect(res.samples.length).toBe(41);
  });

  it.each(Object.keys(GOLDEN.provinces) as OceanProvince[])(
    "matches Python SOFAR axis & speed endpoints for %s",
    (province) => {
      const ref = GOLDEN.provinces[province];
      const res = computeSoundSpeedProfile({ province });
      expect(res.sofarAxisDepthM).toBeCloseTo(ref.sofar_axis_depth_m, 2);
      expect(res.sofarMinSpeedMs).toBeCloseTo(ref.sofar_min_speed_ms, 3);
      expect(res.surfaceSpeedMs).toBeCloseTo(ref.surface_speed_ms, 3);
      expect(res.bottomSpeedMs).toBeCloseTo(ref.bottom_speed_ms, 3);
    }
  );

  it("satisfies RK4 Eikonal Snell invariant drift < 1e-4 and trapped counts", () => {
    const ref = GOLDEN.rk4_snell_sofar;
    const rt = traceAcousticRays({
      province: ref.province,
      sourceDepthM: ref.source_depth_m,
      maxRangeKm: ref.max_range_km,
      fanHalfAngleDeg: ref.fan_half_angle_deg,
      numRays: ref.num_rays,
    });
    expect(rt.maxSnellInvariantDrift).toBeLessThan(ref.max_snell_invariant_drift_ceiling);
    expect(rt.sofarTrappedCount).toBe(ref.sofar_trapped_count);
    expect(rt.bottomBounceCount).toBe(ref.bottom_bounce_count);
    expect(rt.rays[7].travelTimeS).toBeCloseTo(ref.center_ray_travel_time_s, 3);
    expect(rt.rays[0].points[rt.rays[0].points.length - 1].depthM).toBeCloseTo(
      ref.ray0_end_depth_m,
      1
    );
  });

  it("matches Equatorial Trench acoustic shadow zone geometry", () => {
    const ref = GOLDEN.equatorial_shadow;
    const rt = traceAcousticRays({
      province: ref.province,
      sourceDepthM: ref.source_depth_m,
      fanHalfAngleDeg: ref.fan_half_angle_deg,
      numRays: ref.num_rays,
    });
    expect(rt.shadowZone.detected).toBe(ref.detected);
    expect(rt.shadowZone.shadowFraction).toBeCloseTo(ref.shadow_fraction, 4);
    expect(rt.shadowZone.startRangeKm).toBeCloseTo(ref.start_range_km, 2);
    expect(rt.shadowZone.endRangeKm).toBeCloseTo(ref.end_range_km, 2);
  });

  it.each(GOLDEN.thorp_1967 as Array<{ frequency_khz: number; expected_alpha_db_km: number }>)(
    "Thorp (1967) absorption matches golden vector at $frequency_khz kHz",
    ({ frequency_khz, expected_alpha_db_km }) => {
      expect(thorpAbsorptionDbPerKm(frequency_khz)).toBeCloseTo(expected_alpha_db_km, 4);
    }
  );

  it("verifies Thorp absorption is strictly increasing across 12-400 kHz", () => {
    const alphas = (GOLDEN.thorp_1967 as Array<{ frequency_khz: number }>).map((v) =>
      thorpAbsorptionDbPerKm(v.frequency_khz)
    );
    for (let i = 0; i < alphas.length - 1; i++) {
      expect(alphas[i]).toBeLessThan(alphas[i + 1]);
    }
  });

  it("verifies Active Sonar Equation SE and MBES Swath Width W = 2*H*tan(theta/2)", () => {
    const ref = GOLDEN.active_sonar_and_mbes;
    const res = computeAuvSwathAndBudget({
      frequencyKhz: ref.frequency_khz,
      auvAltitudeM: ref.auv_altitude_m,
      swathAngleDeg: ref.swath_angle_deg,
    });
    expect(res.sonarBudget.absorptionDbPerKm).toBeCloseTo(ref.absorption_db_per_km, 3);
    expect(res.sonarBudget.ambientNoiseLevelDb).toBeCloseTo(ref.ambient_noise_level_db, 2);
    expect(res.sonarBudget.transmissionLossDb).toBeCloseTo(ref.transmission_loss_db, 2);
    expect(res.sonarBudget.snrDb).toBeCloseTo(ref.snr_db, 2);
    expect(res.sonarBudget.signalExcessDb).toBeCloseTo(ref.signal_excess_db, 2);
    expect(res.sonarBudget.maxDetectionRangeM).toBeCloseTo(ref.max_detection_range_m, 1);

    const exactW = 2 * ref.auv_altitude_m * Math.tan(((ref.swath_angle_deg * 0.5) * Math.PI) / 180);
    expect(res.swathGeometry.swathWidthM).toBeCloseTo(exactW, 1);
    expect(res.swathGeometry.swathWidthM).toBeCloseTo(ref.swath_width_m, 1);
    expect(res.swathGeometry.outerGrazingAngleDeg).toBeCloseTo(ref.outer_grazing_angle_deg, 2);
    expect(res.swathGeometry.maxPingRateHz).toBeCloseTo(ref.max_ping_rate_hz, 3);
    expect(res.swathGeometry.areaCoverageRateKm2Hr).toBeCloseTo(ref.area_coverage_rate_km2_hr, 3);
    expect(res.swathGeometry.enduranceHours).toBeCloseTo(ref.endurance_hours, 1);
    expect(res.swathGeometry.propulsionPowerW).toBeCloseTo(ref.propulsion_power_w, 1);
  });

  it("matches Python Beacon SOFAR Duct Hit at 12 kHz and 1.5 kHz", () => {
    const ref12 = GOLDEN.beacon_detection.sofar_hit;
    const res12 = evaluateBeaconDetection({
      province: ref12.province,
      sourceDepthM: ref12.source_depth_m,
      targetRangeKm: ref12.target_range_km,
      targetDepthM: ref12.target_depth_m,
      fanHalfAngleDeg: ref12.fan_half_angle_deg,
      numRays: ref12.num_rays,
      frequencyKhz: ref12.frequency_khz,
    });
    expect(res12.verdict).toBe("SOFAR_DUCT_HIT");
    expect(res12.minRayMissM).toBeCloseTo(ref12.min_ray_miss_m, 1);
    expect(res12.arrivalTimeS).toBeCloseTo(ref12.arrival_time_s, 3);
    expect(res12.transmissionLossDb).toBeCloseTo(ref12.transmission_loss_db, 2);
    expect(res12.signalExcessDb).toBeCloseTo(ref12.signal_excess_db, 2);

    const refLf = GOLDEN.beacon_detection.sofar_hit_lf;
    const resLf = evaluateBeaconDetection({
      province: refLf.province,
      sourceDepthM: refLf.source_depth_m,
      targetRangeKm: refLf.target_range_km,
      targetDepthM: refLf.target_depth_m,
      fanHalfAngleDeg: refLf.fan_half_angle_deg,
      numRays: refLf.num_rays,
      frequencyKhz: refLf.frequency_khz,
    });
    expect(resLf.verdict).toBe("SOFAR_DUCT_HIT");
    expect(resLf.detected).toBe(true);
    expect(resLf.signalExcessDb).toBeCloseTo(refLf.signal_excess_db, 2);
  });

  it("matches Python Beacon Acoustic Shadow Zone detection verdict", () => {
    const ref = GOLDEN.beacon_detection.shadow_zone;
    const res = evaluateBeaconDetection({
      province: ref.province,
      sourceDepthM: ref.source_depth_m,
      targetRangeKm: ref.target_range_km,
      targetDepthM: ref.target_depth_m,
      fanHalfAngleDeg: ref.fan_half_angle_deg,
      numRays: ref.num_rays,
      frequencyKhz: ref.frequency_khz,
    });
    expect(res.verdict).toBe("ACOUSTIC_SHADOW_ZONE");
    expect(res.detected).toBe(false);
    expect(res.minRayMissM).toBeCloseTo(ref.min_ray_miss_m, 1);
    expect(res.signalExcessDb).toBeCloseTo(ref.signal_excess_db, 2);
  });

  it("compares all 4 ocean provinces with valid SOFAR & Munk metrics", () => {
    const rows = compareOceanProvinces(980, 13);
    expect(rows.length).toBe(4);
    expect(rows.map((r) => r.province)).toEqual([
      "PACIFIC_TEMPERATE",
      "NORTH_ATLANTIC_DEEP",
      "EQUATORIAL_TRENCH",
      "POLAR_ARCTIC_DUCT",
    ]);
    for (const row of rows) {
      expect(row.maxSnellDrift).toBeLessThan(1e-4);
      expect(row.munkRmsDeltaMs).toBeGreaterThan(0);
    }
  });

  it("defaults apiClient to zero-fetch DETERMINISTIC_TWIN v4.0.0", async () => {
    expect(detectInitialApiMode()).toBe("DETERMINISTIC_TWIN");
    const health = getDeterministicHealthSummary();
    expect(health.version).toBe(ECHO_SONAR_API_VERSION);
    expect(health.version).toBe("4.0.0");
    expect(health.endpoints.length).toBe(7);

    const client = new EchoSonarApiClient("DETERMINISTIC_TWIN");
    const probed = await client.probeSameOriginHealth();
    expect(probed.mode).toBe("DETERMINISTIC_TWIN");
    expect(probed.status).toBe("ok");
  });
});
