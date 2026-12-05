import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  computeForecastUncertainty,
  dispatchTankers,
  evaluateSpreadAtMinute,
  exportIncidentGeoJson,
  simulateSpread,
  type ExportGeoJsonRequest,
  type SpreadSimulationRequest,
  type TankerDispatchRequest,
} from "../rothermel";
import { detectApiRuntimeMode, runForecastUncertainty, runSpreadSimulation, runTankerDispatch } from "../apiClient";
import {
  DEFAULT_IGNITION_XZ,
  TERRAIN_SEGMENTS,
  sampleCreekDistance,
  sampleSierraElevation,
  sampleSierraNormalAndSlope,
} from "../../graphics/sierraTerrain";
import {
  OVERLAY_MODE_INDEX,
  TERRAIN_SPLAT_FOG_FRAGMENT_SHADER,
  WILDFIRE_FRONT_FRAGMENT_SHADER,
  evaluateWildfireAtmosphere,
} from "../../graphics/wildfireShaders";

interface GoldenVectorsSchema {
  schema_version: string;
  engine: string;
  spread_vectors: Array<{
    id: string;
    request: SpreadSimulationRequest;
    expected: {
      extinguished: boolean;
      rate_of_spread_m_min: number;
      rate_of_spread_km_h: number;
      backing_ros_m_min: number;
      flanking_ros_m_min: number;
      byram_intensity_kw_m: number;
      flame_length_m: number;
      spotting_distance_m: number;
      length_to_breadth_ratio: number;
      suppression_class: string;
      final_area_uncontained_ha: number;
      final_area_contained_ha: number;
      hectares_saved: number;
      containment_effectiveness_pct: number;
      heat_per_unit_area_kj_m2: number;
      moisture_damping_eta_m: number;
      sha256_digest: string;
    };
  }>;
  extinction_vectors: Array<{
    id: string;
    request: SpreadSimulationRequest;
    expected: {
      extinguished: boolean;
      moisture_damping_eta_m: number;
      rate_of_spread_m_min: number;
      byram_intensity_kw_m: number;
      flame_length_m: number;
      sha256_digest: string;
    };
  }>;
  elliptical_lb_vectors: Array<{
    wind_speed_kmh: number;
    expected_lb_ratio: number;
    expected_ros_m_min: number;
    expected_sha256: string;
  }>;
  uncertainty_vectors: Array<{
    id: string;
    request: SpreadSimulationRequest;
    expected: {
      p10_ros_m_min: number;
      p50_ros_m_min: number;
      p90_ros_m_min: number;
      p10_final_area_ha: number;
      p50_final_area_ha: number;
      p90_final_area_ha: number;
      p50_contained_area_ha: number;
      sha256_digest: string;
    };
  }>;
  dispatch_vectors: Array<{
    id: string;
    request: TankerDispatchRequest;
    expected: {
      required_line_length_m: number;
      deployed_line_length_m: number;
      barrier_holding_probability_pct: number;
      total_sorties: number;
      total_retardant_liters: number;
      total_mission_cost_usd: number;
      containment_status: string;
      sha256_digest: string;
    };
  }>;
  export_vectors: Array<{
    id: string;
    request: ExportGeoJsonRequest;
    expected: {
      severity: string;
      urgency: string;
      evacuation_radius_m: number;
      feature_count: number;
      sha256_digest: string;
    };
  }>;
}

const GOLDEN_PATH = resolve(__dirname, "../../../../tests/golden_vectors.json");
const GOLDEN: GoldenVectorsSchema = JSON.parse(readFileSync(GOLDEN_PATH, "utf-8"));

describe("Shared tests/golden_vectors.json Cross-Language Parity (TypeScript = Python)", () => {
  it.each(GOLDEN.spread_vectors)(
    "matches locked Rothermel/Byram spread vector $id bit-for-bit including 64-hex SHA-256",
    ({ request, expected }) => {
      const res = simulateSpread(request);
      expect(res.extinguished).toBe(expected.extinguished);
      expect(res.rate_of_spread_m_min).toBe(expected.rate_of_spread_m_min);
      expect(res.rate_of_spread_km_h).toBe(expected.rate_of_spread_km_h);
      expect(res.backing_ros_m_min).toBe(expected.backing_ros_m_min);
      expect(res.flanking_ros_m_min).toBe(expected.flanking_ros_m_min);
      expect(res.byram_intensity_kw_m).toBe(expected.byram_intensity_kw_m);
      expect(res.flame_length_m).toBe(expected.flame_length_m);
      expect(res.spotting_distance_m).toBe(expected.spotting_distance_m);
      expect(res.length_to_breadth_ratio).toBe(expected.length_to_breadth_ratio);
      expect(res.suppression_class).toBe(expected.suppression_class);
      expect(res.final_area_uncontained_ha).toBe(expected.final_area_uncontained_ha);
      expect(res.final_area_contained_ha).toBe(expected.final_area_contained_ha);
      expect(res.hectares_saved).toBe(expected.hectares_saved);
      expect(res.containment_effectiveness_pct).toBe(expected.containment_effectiveness_pct);
      expect(res.intermediates.heat_per_unit_area_kj_m2).toBe(expected.heat_per_unit_area_kj_m2);
      expect(res.intermediates.moisture_damping_eta_m).toBe(expected.moisture_damping_eta_m);
      expect(res.sha256_digest).toBe(expected.sha256_digest);
      expect(res.sha256_digest).toMatch(/^[0-9a-f]{64}$/);
    },
  );

  it.each(GOLDEN.extinction_vectors)(
    "enforces strict moisture-of-extinction cutoff (eta_M = 0) on $id",
    ({ request, expected }) => {
      const res = simulateSpread(request);
      expect(res.extinguished).toBe(true);
      expect(res.intermediates.moisture_damping_eta_m).toBe(0);
      expect(res.rate_of_spread_m_min).toBe(0);
      expect(res.byram_intensity_kw_m).toBe(0);
      expect(res.flame_length_m).toBe(0);
      expect(res.sha256_digest).toBe(expected.sha256_digest);
    },
  );

  it.each(GOLDEN.elliptical_lb_vectors)(
    "matches Anderson (1983) elliptical LB(U) driving WildfireFrontGLSL at U=$wind_speed_kmh km/h",
    ({ wind_speed_kmh, expected_lb_ratio, expected_ros_m_min, expected_sha256 }) => {
      const res = simulateSpread({
        fuel_model_id: "FM4_CHAPARRAL",
        wind_speed_kmh,
        slope_deg: 0,
      });
      expect(res.length_to_breadth_ratio).toBe(expected_lb_ratio);
      expect(res.rate_of_spread_m_min).toBe(expected_ros_m_min);
      expect(res.sha256_digest).toBe(expected_sha256);
    },
  );

  it.each(GOLDEN.uncertainty_vectors)(
    "matches 10th-90th percentile forecast uncertainty envelope $id & SHA-256",
    ({ request, expected }) => {
      const unc = computeForecastUncertainty(request);
      expect(unc.p10_ros_m_min).toBe(expected.p10_ros_m_min);
      expect(unc.p50_ros_m_min).toBe(expected.p50_ros_m_min);
      expect(unc.p90_ros_m_min).toBe(expected.p90_ros_m_min);
      expect(unc.p10_ros_m_min).toBeLessThan(unc.p50_ros_m_min);
      expect(unc.p50_ros_m_min).toBeLessThan(unc.p90_ros_m_min);
      expect(unc.p10_final_area_ha).toBe(expected.p10_final_area_ha);
      expect(unc.p50_final_area_ha).toBe(expected.p50_final_area_ha);
      expect(unc.p90_final_area_ha).toBe(expected.p90_final_area_ha);
      expect(unc.p50_contained_area_ha).toBe(expected.p50_contained_area_ha);
      expect(unc.sha256_digest).toBe(expected.sha256_digest);
    },
  );

  it.each(GOLDEN.dispatch_vectors)(
    "matches aerial tanker dispatch golden vector $id & SHA-256",
    ({ request, expected }) => {
      const res = dispatchTankers(request);
      expect(res.required_line_length_m).toBe(expected.required_line_length_m);
      expect(res.deployed_line_length_m).toBe(expected.deployed_line_length_m);
      expect(res.barrier_holding_probability_pct).toBe(expected.barrier_holding_probability_pct);
      expect(res.total_sorties).toBe(expected.total_sorties);
      expect(res.total_retardant_liters).toBe(expected.total_retardant_liters);
      expect(res.total_mission_cost_usd).toBe(expected.total_mission_cost_usd);
      expect(res.containment_status).toBe(expected.containment_status);
      expect(res.sha256_digest).toBe(expected.sha256_digest);
    },
  );

  it.each(GOLDEN.export_vectors)(
    "matches RFC 7946 GeoJSON & CAP v1.2 golden vector $id & SHA-256",
    ({ request, expected }) => {
      const exp = exportIncidentGeoJson(request);
      expect(exp.cap_alert.severity).toBe(expected.severity);
      expect(exp.cap_alert.urgency).toBe(expected.urgency);
      expect(exp.cap_alert.evacuation_radius_m).toBe(expected.evacuation_radius_m);
      expect(exp.geojson.features).toHaveLength(expected.feature_count);
      expect(exp.sha256_digest).toBe(expected.sha256_digest);
    },
  );
});

describe("Wave 11 Sierra Terrain, Forecast Scrubber, API Client & Wildfire Shaders", () => {
  it("evaluates monotonic spread across 0..240 min scrubber and engages Phos-Chek barrier past standoff", () => {
    const req: SpreadSimulationRequest = {
      fuel_model_id: "FM4_CHAPARRAL",
      wind_speed_kmh: 24,
      wind_azimuth_deg: 45,
      slope_deg: 16,
      fuel_moisture_pct: 7,
      ambient_temp_c: 34,
      relative_humidity_pct: 18,
      duration_minutes: 240,
      retardant_deployed: true,
      retardant_drop_distance_m: 680,
      retardant_coverage_level: 5,
    };
    const sim = simulateSpread(req);
    const early = evaluateSpreadAtMinute(sim, req, 10);
    const late = evaluateSpreadAtMinute(sim, req, 120);
    expect(early.barrierEngaged).toBe(false);
    expect(early.hectaresSaved).toBe(0);
    expect(late.barrierEngaged).toBe(true);
    expect(late.hectaresSaved).toBeGreaterThan(200);
    expect(late.headContainedM).toBeLessThan(late.headUncontainedM);
  });

  it("keeps deterministic-twin default with zero blind localhost fetches and honors ?api=live", async () => {
    expect(detectApiRuntimeMode("", "tvt987.github.io")).toBe("deterministic-twin");
    expect(detectApiRuntimeMode("", "127.0.0.1")).toBe("deterministic-twin");
    expect(detectApiRuntimeMode("?api=live", "127.0.0.1")).toBe("live");

    const simRes = await runSpreadSimulation(GOLDEN.spread_vectors[1].request, "deterministic-twin");
    expect(simRes.resolvedMode).toBe("deterministic-twin");
    expect(simRes.data.sha256_digest).toBe(GOLDEN.spread_vectors[1].expected.sha256_digest);

    const tankRes = await runTankerDispatch(GOLDEN.dispatch_vectors[0].request, "deterministic-twin");
    expect(tankRes.data.sha256_digest).toBe(GOLDEN.dispatch_vectors[0].expected.sha256_digest);

    const uncRes = await runForecastUncertainty(GOLDEN.uncertainty_vectors[0].request, "deterministic-twin");
    expect(uncRes.data.sha256_digest).toBe(GOLDEN.uncertainty_vectors[0].expected.sha256_digest);
  });

  it("enforces 112x112 SwiftShader terrain grid cap and finite Sierra canyon elevation/normals", () => {
    expect(TERRAIN_SEGMENTS).toBe(112);
    const eOrigin = sampleSierraElevation(DEFAULT_IGNITION_XZ[0], DEFAULT_IGNITION_XZ[1], 16);
    const eUp = sampleSierraElevation(24, -24, 16);
    expect(Number.isFinite(eOrigin)).toBe(true);
    expect(eUp).toBeGreaterThan(eOrigin);

    const { normal, localSlopeDeg } = sampleSierraNormalAndSlope(0, 0, 16);
    expect(Math.hypot(normal[0], normal[1], normal[2])).toBeCloseTo(1, 4);
    expect(localSlopeDeg).toBeGreaterThanOrEqual(0);
    expect(localSlopeDeg).toBeLessThanOrEqual(45);
    expect(sampleCreekDistance(0, 6.5)).toBeLessThan(8);
  });

  it("couples wildfire GLSL shaders with tonemapping, colorspace, Phos-Chek mask & zero horizon seam", () => {
    expect(TERRAIN_SPLAT_FOG_FRAGMENT_SHADER).toContain("#include <tonemapping_fragment>");
    expect(TERRAIN_SPLAT_FOG_FRAGMENT_SHADER).toContain("#include <colorspace_fragment>");
    expect(TERRAIN_SPLAT_FOG_FRAGMENT_SHADER).toContain("uRetardantActive");
    expect(TERRAIN_SPLAT_FOG_FRAGMENT_SHADER).toContain("uHorizonColor");
    expect(WILDFIRE_FRONT_FRAGMENT_SHADER).toContain("#include <tonemapping_fragment>");
    expect(WILDFIRE_FRONT_FRAGMENT_SHADER).toContain("#include <colorspace_fragment>");
    expect(WILDFIRE_FRONT_FRAGMENT_SHADER).toContain("uRetardantCenter");
    expect(Object.keys(OVERLAY_MODE_INDEX)).toEqual(["visual", "flir", "byram", "spotting"]);

    const sunset = evaluateWildfireAtmosphere(17.35, 0.7);
    const night = evaluateWildfireAtmosphere(21.0, 0.5);
    expect(sunset.horizonColorHex).toBe(sunset.fogColorHex);
    expect(night.nightFactor).toBeGreaterThan(0.8);
  });
});
