import { describe, expect, it } from "vitest";
import {
  FUEL_MODELS,
  FUEL_MODEL_LIST,
  PHOS_CHEK_L_PER_M2_PER_LEVEL,
  computeRosWindCurve,
  dispatchTankers,
  exportIncidentGeoJson,
  rFixed,
  simulateSpread,
  type DispatchStrategy,
  type FuelModelId,
} from "../rothermel";
import { sha256Hex } from "../sha256";

describe("FIPS 180-4 SHA-256 & Deterministic Rounding", () => {
  it("matches NIST SHA-256 empty string vector", () => {
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });

  it("matches NIST SHA-256 'abc' vector", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("applies deterministic half-up rounding matching Python r_fixed", () => {
    expect(rFixed(1.005, 2)).toBe(1.01);
    expect(rFixed(2.5, 0)).toBe(3);
    expect(rFixed(-2.5, 0)).toBe(-3);
    expect(rFixed(-0.00001, 2)).toBe(0);
  });
});

describe("1:1 Python FastAPI Golden Parity (Exact Values & Byte-for-Byte SHA-256)", () => {
  const spreadGoldens: {
    fuel: FuelModelId;
    ros: number;
    byram: number;
    flame: number;
    spot: number;
    areaU: number;
    areaC: number;
    saved: number;
    sha: string;
  }[] = [
    {
      fuel: "FM1_SHORT_GRASS",
      ros: 46.6536,
      byram: 780.87,
      flame: 1.659,
      spot: 132.05,
      areaU: 1744.78,
      areaC: 91.109,
      saved: 1653.67,
      sha: "dda86b024e859a1843e156ba7614c62255e4193314cfc77e0c38a98bc1234913",
    },
    {
      fuel: "FM4_CHAPARRAL",
      ros: 40.7655,
      byram: 9389.44,
      flame: 5.209,
      spot: 339.76,
      areaU: 1332.16,
      areaC: 527.248,
      saved: 804.913,
      sha: "7362c3fdab6d3ecc0003a5eac4d5f5495e316486b44656603e46535d787e5b7a",
    },
    {
      fuel: "FM8_TIMBER_LITTER",
      ros: 1.6531,
      byram: 187.82,
      flame: 0.861,
      spot: 76.84,
      areaU: 2.191,
      areaC: 2.191,
      saved: 0.0,
      sha: "4c5d9cc7f90bce7761be4e26106a77282d7ed10ccb9e3d2ff54290c0a841376a",
    },
    {
      fuel: "FM12_SLASH",
      ros: 12.682,
      byram: 4823.94,
      flame: 3.834,
      spot: 263.79,
      areaU: 128.927,
      areaC: 57.279,
      saved: 71.648,
      sha: "254d9d7e72fc6d882b0e8da51bb6ca6492ef99b75a2772ae062910339beb3530",
    },
  ];

  it.each(spreadGoldens)(
    "matches Python FastAPI spread output & SHA-256 bit-for-bit for $fuel",
    ({ fuel, ros, byram, flame, spot, areaU, areaC, saved, sha }) => {
      const res = simulateSpread({ fuel_model_id: fuel });
      expect(res.rate_of_spread_m_min).toBe(ros);
      expect(res.byram_intensity_kw_m).toBe(byram);
      expect(res.flame_length_m).toBe(flame);
      expect(res.spotting_distance_m).toBe(spot);
      expect(res.final_area_uncontained_ha).toBe(areaU);
      expect(res.final_area_contained_ha).toBe(areaC);
      expect(res.hectares_saved).toBe(saved);
      expect(res.sha256_digest).toBe(sha);
    },
  );

  const dispatchGoldens: {
    strategy: DispatchStrategy;
    req: number;
    dep: number;
    hold: number;
    liters: number;
    cost: number;
    sha: string;
  }[] = [
    {
      strategy: "BALANCED",
      req: 492.26,
      dep: 854.84,
      hold: 70.42,
      liters: 45580,
      cost: 24900,
      sha: "045aab26ce72172588e9484b437dd3a3906a4b861251dcfc4af34ad53db2ccd9",
    },
    {
      strategy: "VLAT_HEAVY",
      req: 492.26,
      dep: 582.14,
      hold: 67.14,
      liters: 35580,
      cost: 18500,
      sha: "0c945e60d19cf49775e325b44db961a5bc2987c89fc8087994c6f99858c0b95b",
    },
    {
      strategy: "RAPID_ATTACK",
      req: 492.26,
      dep: 743.55,
      hold: 70.42,
      liters: 26056,
      cost: 18600,
      sha: "7446a09bc4ac6e0966a1b3547f0aeeaa66906403cee86f2509dff9b229906050",
    },
  ];

  it.each(dispatchGoldens)(
    "matches Python FastAPI tanker dispatch & SHA-256 bit-for-bit for $strategy",
    ({ strategy, req, dep, hold, liters, cost, sha }) => {
      const res = dispatchTankers({ strategy });
      expect(res.required_line_length_m).toBe(req);
      expect(res.deployed_line_length_m).toBe(dep);
      expect(res.barrier_holding_probability_pct).toBe(hold);
      expect(res.total_retardant_liters).toBe(liters);
      expect(res.total_mission_cost_usd).toBe(cost);
      expect(res.sha256_digest).toBe(sha);
    },
  );

  it("matches Python FastAPI GeoJSON + CAP v1.2 export & SHA-256 bit-for-bit", () => {
    const exp = exportIncidentGeoJson();
    expect(exp.cap_alert.severity).toBe("Extreme");
    expect(exp.cap_alert.evacuation_radius_m).toBe(5299.6);
    expect(exp.sha256_digest).toBe(
      "62cc5e535be3e1cc23090e1996c1ebde8aa038c8721ae1a6bdc82d9d66311247",
    );
  });
});

describe("Rothermel (1972) Surface Spread Physical Invariants", () => {
  it("exposes all 4 ordered Anderson fuel models", () => {
    expect(FUEL_MODEL_LIST).toHaveLength(4);
    expect(FUEL_MODEL_LIST.map((m) => m.id)).toEqual([
      "FM1_SHORT_GRASS",
      "FM4_CHAPARRAL",
      "FM8_TIMBER_LITTER",
      "FM12_SLASH",
    ]);
  });

  it.each(Object.keys(FUEL_MODELS) as FuelModelId[])(
    "extinguishes completely at or above moisture of extinction for %s",
    (fuelId) => {
      const mxPct = FUEL_MODELS[fuelId].moisture_extinction * 100 + 1;
      const res = simulateSpread({ fuel_model_id: fuelId, fuel_moisture_pct: mxPct });
      expect(res.extinguished).toBe(true);
      expect(res.rate_of_spread_m_min).toBe(0);
      expect(res.byram_intensity_kw_m).toBe(0);
      expect(res.flame_length_m).toBe(0);
      expect(res.spotting_distance_m).toBe(0);
      expect(res.intermediates.moisture_damping_eta_m).toBe(0);
    },
  );

  it("increases phi_w and ROS monotonically with wind speed", () => {
    const winds = [0, 12, 24, 40, 60];
    const sims = winds.map((w) => simulateSpread({ wind_speed_kmh: w, slope_deg: 0 }));
    expect(sims[0].intermediates.wind_coefficient_phi_w).toBe(0);
    for (let i = 1; i < sims.length; i += 1) {
      expect(sims[i].intermediates.wind_coefficient_phi_w).toBeGreaterThan(
        sims[i - 1].intermediates.wind_coefficient_phi_w,
      );
      expect(sims[i].rate_of_spread_m_min).toBeGreaterThan(sims[i - 1].rate_of_spread_m_min);
    }
  });

  it("scales phi_s quadratically with tan(slope_deg)", () => {
    const s15 = simulateSpread({ fuel_model_id: "FM8_TIMBER_LITTER", slope_deg: 15 });
    const s30 = simulateSpread({ fuel_model_id: "FM8_TIMBER_LITTER", slope_deg: 30 });
    const expectedRatio =
      Math.pow(Math.tan((30 * Math.PI) / 180), 2) / Math.pow(Math.tan((15 * Math.PI) / 180), 2);
    const actualRatio =
      s30.intermediates.slope_coefficient_phi_s / s15.intermediates.slope_coefficient_phi_s;
    expect(Math.abs(actualRatio - expectedRatio)).toBeLessThan(0.01);
  });

  it("decreases ROS monotonically as dead fuel moisture rises", () => {
    const moistures = [3, 6, 10, 14, 18];
    const ros = moistures.map((m) => simulateSpread({ fuel_moisture_pct: m }).rate_of_spread_m_min);
    for (let i = 1; i < ros.length; i += 1) {
      expect(ros[i]).toBeLessThan(ros[i - 1]);
    }
  });

  it("satisfies Byram fireline intensity identity I_B = H_A * R / 60", () => {
    const res = simulateSpread({ fuel_model_id: "FM12_SLASH", wind_speed_kmh: 30, slope_deg: 18 });
    const expected = (res.intermediates.heat_per_unit_area_kj_m2 * res.rate_of_spread_m_min) / 60;
    expect(Math.abs(res.byram_intensity_kw_m - expected)).toBeLessThan(1.5);
  });

  it("satisfies Byram flame length formula L_f = 0.0775 * I_B^0.46", () => {
    const res = simulateSpread({ fuel_model_id: "FM4_CHAPARRAL", wind_speed_kmh: 28 });
    const expected = 0.0775 * Math.pow(res.byram_intensity_kw_m, 0.46);
    expect(Math.abs(res.flame_length_m - expected)).toBeLessThan(0.01);
  });

  it("orders head > flanking > backing spread rate under wind", () => {
    const res = simulateSpread({ wind_speed_kmh: 35 });
    expect(res.rate_of_spread_m_min).toBeGreaterThan(res.flanking_ros_m_min);
    expect(res.flanking_ros_m_min).toBeGreaterThan(res.backing_ros_m_min);
    expect(res.backing_ros_m_min).toBeGreaterThan(0);
  });

  it("produces circular spread L/B = 1.0 under calm zero wind", () => {
    const res = simulateSpread({ wind_speed_kmh: 0, slope_deg: 0 });
    expect(res.length_to_breadth_ratio).toBe(1);
    expect(res.rate_of_spread_m_min).toBeCloseTo(res.backing_ros_m_min, 4);
  });

  it("saves zero hectares when aerial retardant is not deployed", () => {
    const res = simulateSpread({ retardant_deployed: false });
    expect(res.hectares_saved).toBe(0);
    expect(res.containment_effectiveness_pct).toBe(0);
    expect(res.final_area_contained_ha).toBe(res.final_area_uncontained_ha);
  });

  it("improves containment effectiveness with higher Phos-Chek coverage level", () => {
    const low = simulateSpread({ retardant_deployed: true, retardant_coverage_level: 2, retardant_drop_distance_m: 500 });
    const high = simulateSpread({ retardant_deployed: true, retardant_coverage_level: 7, retardant_drop_distance_m: 500 });
    expect(high.containment_effectiveness_pct).toBeGreaterThan(low.containment_effectiveness_pct);
    expect(high.hectares_saved).toBeGreaterThan(low.hectares_saved);
  });

  it("generates 13 monotonic timeline checkpoints from t=0 to duration_minutes", () => {
    const res = simulateSpread({ duration_minutes: 120, retardant_deployed: true });
    expect(res.timeline).toHaveLength(13);
    expect(res.timeline[0].minute).toBe(0);
    expect(res.timeline[12].minute).toBe(120);
    for (let i = 1; i < res.timeline.length; i += 1) {
      expect(res.timeline[i].burned_area_uncontained_ha).toBeGreaterThanOrEqual(
        res.timeline[i - 1].burned_area_uncontained_ha,
      );
      expect(res.timeline[i].burned_area_contained_ha).toBeLessThanOrEqual(
        res.timeline[i].burned_area_uncontained_ha,
      );
    }
  });

  it("computes ROS vs Wind curve strictly higher on 30 deg than 15 deg and 0 deg slopes", () => {
    const curve = computeRosWindCurve("FM4_CHAPARRAL", 7, 34, 18);
    expect(curve).toHaveLength(10);
    for (const pt of curve) {
      expect(pt.slope30).toBeGreaterThan(pt.slope15);
      expect(pt.slope15).toBeGreaterThan(pt.slope0);
    }
  });

  it("applies exact USFS Phos-Chek coverage loading per level", () => {
    const res = dispatchTankers({ retardant_coverage_level: 6 });
    expect(res.phos_chek_liters_per_m2).toBeCloseTo(6 * PHOS_CHEK_L_PER_M2_PER_LEVEL, 2);
  });

  it("arrives faster on RAPID_ATTACK than VLAT_HEAVY from distant bases", () => {
    const vlat = dispatchTankers({ strategy: "VLAT_HEAVY", airtanker_base_distance_km: 140 });
    const rapid = dispatchTankers({ strategy: "RAPID_ATTACK", airtanker_base_distance_km: 140 });
    expect(rapid.first_drop_eta_min).toBeLessThan(vlat.first_drop_eta_min);
  });

  it("emits 5 valid RFC 7946 GeoJSON layers with closed polygon rings", () => {
    const exp = exportIncidentGeoJson({ incident_name: "VITEST-SECTOR-01" });
    expect(exp.geojson.type).toBe("FeatureCollection");
    expect(exp.geojson.features).toHaveLength(5);
    for (const f of exp.geojson.features) {
      if (f.geometry.type === "Polygon") {
        const ring = f.geometry.coordinates[0];
        expect(ring.length).toBeGreaterThanOrEqual(19);
        expect(ring[0]).toEqual(ring[ring.length - 1]);
      }
    }
  });

  it("maps CAP v1.2 alert severity from Minor to Extreme based on Byram intensity", () => {
    const minor = exportIncidentGeoJson({
      fuel_model_id: "FM8_TIMBER_LITTER",
      wind_speed_kmh: 5,
      slope_deg: 0,
      fuel_moisture_pct: 18,
    });
    const extreme = exportIncidentGeoJson({
      fuel_model_id: "FM4_CHAPARRAL",
      wind_speed_kmh: 40,
      slope_deg: 24,
      fuel_moisture_pct: 5,
    });
    expect(minor.cap_alert.severity).toBe("Minor");
    expect(extreme.cap_alert.severity).toBe("Extreme");
    expect(extreme.cap_alert.evacuation_radius_m).toBeGreaterThan(minor.cap_alert.evacuation_radius_m);
  });

  it("increases spotting distance monotonically with stronger winds and steeper slopes", () => {
    const calm = simulateSpread({ wind_speed_kmh: 10, slope_deg: 4 });
    const gale = simulateSpread({ wind_speed_kmh: 55, slope_deg: 28 });
    expect(gale.spotting_distance_m).toBeGreaterThan(calm.spotting_distance_m * 4);
    expect(gale.spotting_distance_m).toBeLessThanOrEqual(4500);
  });

  it("raises spot ignition probability under dry hot red-flag weather", () => {
    const cool = simulateSpread({ ambient_temp_c: 15, relative_humidity_pct: 75, fuel_moisture_pct: 15 });
    const hotDry = simulateSpread({ ambient_temp_c: 44, relative_humidity_pct: 8, fuel_moisture_pct: 3.5 });
    expect(hotDry.spot_ignition_probability).toBeGreaterThan(cool.spot_ignition_probability + 0.45);
  });

  it("sums tanker allocation totals consistently with mission totals", () => {
    const res = dispatchTankers({ strategy: "BALANCED", retardant_drop_distance_m: 950 });
    const sumSorties = res.allocations.reduce((acc, a) => acc + a.sorties, 0);
    const sumLiters = res.allocations.reduce((acc, a) => acc + a.total_retardant_liters, 0);
    const sumCost = res.allocations.reduce((acc, a) => acc + a.estimated_cost_usd, 0);
    expect(sumSorties).toBe(res.total_sorties);
    expect(sumLiters).toBe(res.total_retardant_liters);
    expect(sumCost).toBe(res.total_mission_cost_usd);
  });

  it("classifies low-intensity timber understory as DIRECT_HAND and intense chaparral as EXTREME_CROWN", () => {
    const low = simulateSpread({
      fuel_model_id: "FM8_TIMBER_LITTER",
      wind_speed_kmh: 8,
      slope_deg: 0,
      fuel_moisture_pct: 16,
    });
    const high = simulateSpread({
      fuel_model_id: "FM4_CHAPARRAL",
      wind_speed_kmh: 35,
      slope_deg: 22,
      fuel_moisture_pct: 5,
    });
    expect(low.suppression_class).toBe("DIRECT_HAND");
    expect(high.suppression_class).toBe("EXTREME_CROWN");
  });
});
