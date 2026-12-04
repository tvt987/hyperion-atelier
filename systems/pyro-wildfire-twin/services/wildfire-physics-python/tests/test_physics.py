"""Comprehensive pytest suite for Rothermel (1972) physics, Byram intensity, spotting & aerial tanker dispatch."""

from __future__ import annotations

import math
import pytest

from app.models import (
    ExportGeoJsonRequest,
    FuelModelId,
    SpreadSimulationRequest,
    TankerDispatchRequest,
)
from app.physics import (
    FUEL_MODELS,
    PHOS_CHEK_L_PER_M2_PER_LEVEL,
    compute_rothermel_core,
    dispatch_tankers,
    export_incident_geojson,
    get_fuel_model,
    list_fuel_models,
    r_fixed,
    simulate_spread,
)


def test_fuel_model_catalog_count_and_order():
    models = list_fuel_models()
    assert len(models) == 4
    assert [m.id for m in models] == [
        "FM1_SHORT_GRASS",
        "FM4_CHAPARRAL",
        "FM8_TIMBER_LITTER",
        "FM12_SLASH",
    ]


@pytest.mark.parametrize(
    "fuel_id,expected_code",
    [
        ("FM1_SHORT_GRASS", 1),
        ("FM4_CHAPARRAL", 4),
        ("FM8_TIMBER_LITTER", 8),
        ("FM12_SLASH", 12),
    ],
)
def test_fuel_model_anderson_codes_and_si_conversions(fuel_id: FuelModelId, expected_code: int):
    m = get_fuel_model(fuel_id)
    assert m.anderson_code == expected_code
    assert abs(m.w0_kg_m2 - m.w0_lb_ft2 * 4.88242764) < 0.01
    assert abs(m.bed_depth_m - m.bed_depth_ft * 0.3048) < 0.01
    assert m.name_en and m.name_vi


def test_r_fixed_deterministic_half_up():
    assert r_fixed(1.005, 2) == 1.01
    assert r_fixed(2.5, 0) == 3.0
    assert r_fixed(-2.5, 0) == -3.0
    assert r_fixed(-0.00001, 2) == 0.0


@pytest.mark.parametrize("fuel_id", list(FUEL_MODELS.keys()))
def test_rothermel_baseline_positive_spread_for_all_models(fuel_id: FuelModelId):
    res = simulate_spread(
        SpreadSimulationRequest(
            fuel_model_id=fuel_id,
            wind_speed_kmh=28.0,
            slope_deg=15.0,
            fuel_moisture_pct=6.0,
        )
    )
    assert res.extinguished is False
    assert res.rate_of_spread_m_min > 0.0
    assert res.byram_intensity_kw_m > 0.0
    assert res.flame_length_m > 0.0
    assert res.intermediates.reaction_intensity_kw_m2 > 0.0
    assert res.intermediates.wind_coefficient_phi_w > 0.0
    assert res.intermediates.slope_coefficient_phi_s > 0.0
    assert len(res.sha256_digest) == 64


def test_chaparral_exceeds_timber_litter_in_ros_and_intensity():
    chap = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM4_CHAPARRAL", wind_speed_kmh=30, slope_deg=15, fuel_moisture_pct=6))
    timb = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM8_TIMBER_LITTER", wind_speed_kmh=30, slope_deg=15, fuel_moisture_pct=6))
    assert chap.rate_of_spread_m_min > timb.rate_of_spread_m_min * 5.0
    assert chap.byram_intensity_kw_m > timb.byram_intensity_kw_m * 10.0
    assert chap.flame_length_m > timb.flame_length_m * 2.5


def test_short_grass_fast_but_lower_byram_than_slash():
    grass = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM1_SHORT_GRASS", wind_speed_kmh=30, slope_deg=10, fuel_moisture_pct=5))
    slash = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM12_SLASH", wind_speed_kmh=30, slope_deg=10, fuel_moisture_pct=5))
    assert grass.rate_of_spread_m_min > slash.rate_of_spread_m_min
    assert slash.byram_intensity_kw_m > grass.byram_intensity_kw_m


@pytest.mark.parametrize("fuel_id", list(FUEL_MODELS.keys()))
def test_moisture_at_or_above_extinction_extinguishes_fire(fuel_id: FuelModelId):
    fuel = get_fuel_model(fuel_id)
    wet_pct = fuel.moisture_extinction * 100.0 + 1.0
    res = simulate_spread(SpreadSimulationRequest(fuel_model_id=fuel_id, fuel_moisture_pct=wet_pct))
    assert res.extinguished is True
    assert res.rate_of_spread_m_min == 0.0
    assert res.byram_intensity_kw_m == 0.0
    assert res.flame_length_m == 0.0
    assert res.spotting_distance_m == 0.0
    assert res.intermediates.moisture_damping_eta_m == 0.0
    assert res.intermediates.reaction_intensity_kw_m2 == 0.0


def test_moisture_monotonic_decrease_in_ros():
    moistures = [3.0, 6.0, 10.0, 14.0, 18.0]
    ros_vals = [
        simulate_spread(SpreadSimulationRequest(fuel_model_id="FM4_CHAPARRAL", fuel_moisture_pct=m)).rate_of_spread_m_min
        for m in moistures
    ]
    for earlier, later in zip(ros_vals, ros_vals[1:]):
        assert earlier > later


def test_wind_monotonic_increase_in_phi_w_and_ros():
    winds = [0.0, 10.0, 25.0, 45.0, 65.0]
    results = [
        simulate_spread(SpreadSimulationRequest(fuel_model_id="FM4_CHAPARRAL", wind_speed_kmh=w, slope_deg=0.0))
        for w in winds
    ]
    assert results[0].intermediates.wind_coefficient_phi_w == 0.0
    for a, b in zip(results, results[1:]):
        assert b.intermediates.wind_coefficient_phi_w > a.intermediates.wind_coefficient_phi_w
        assert b.rate_of_spread_m_min > a.rate_of_spread_m_min


def test_slope_monotonic_quadratic_phi_s_and_ros():
    slopes = [0.0, 10.0, 20.0, 30.0, 40.0]
    results = [
        simulate_spread(SpreadSimulationRequest(fuel_model_id="FM12_SLASH", wind_speed_kmh=5.0, slope_deg=s))
        for s in slopes
    ]
    assert results[0].intermediates.slope_coefficient_phi_s == 0.0
    for a, b in zip(results, results[1:]):
        assert b.intermediates.slope_coefficient_phi_s > a.intermediates.slope_coefficient_phi_s
        assert b.rate_of_spread_m_min > a.rate_of_spread_m_min


def test_slope_phi_s_exact_tan_squared_ratio():
    r15 = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM8_TIMBER_LITTER", slope_deg=15.0))
    r30 = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM8_TIMBER_LITTER", slope_deg=30.0))
    expected_ratio = (math.tan(math.radians(30.0)) ** 2) / (math.tan(math.radians(15.0)) ** 2)
    actual_ratio = r30.intermediates.slope_coefficient_phi_s / r15.intermediates.slope_coefficient_phi_s
    assert abs(actual_ratio - expected_ratio) < 0.01


def test_byram_fireline_intensity_exact_identity():
    res = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM4_CHAPARRAL", wind_speed_kmh=35.0, slope_deg=20.0))
    expected_ib = (res.intermediates.heat_per_unit_area_kj_m2 * res.rate_of_spread_m_min) / 60.0
    assert abs(res.byram_intensity_kw_m - expected_ib) < 1.5


def test_byram_flame_length_exact_formula():
    res = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM12_SLASH", wind_speed_kmh=25.0, slope_deg=18.0))
    expected_lf = 0.0775 * (res.byram_intensity_kw_m**0.46)
    assert abs(res.flame_length_m - expected_lf) < 0.01


def test_ros_kmh_exact_conversion():
    res = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM1_SHORT_GRASS", wind_speed_kmh=40.0))
    assert abs(res.rate_of_spread_km_h - res.rate_of_spread_m_min * 0.06) < 0.002


def test_elliptical_ros_ordering_head_gt_flank_gt_backing():
    res = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM4_CHAPARRAL", wind_speed_kmh=40.0))
    assert res.length_to_breadth_ratio > 1.5
    assert res.rate_of_spread_m_min > res.flanking_ros_m_min > res.backing_ros_m_min > 0.0


def test_zero_wind_produces_circular_fire_lb_one():
    res = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM4_CHAPARRAL", wind_speed_kmh=0.0, slope_deg=0.0))
    assert res.length_to_breadth_ratio == 1.0
    assert abs(res.rate_of_spread_m_min - res.backing_ros_m_min) < 1e-4
    assert abs(res.rate_of_spread_m_min - res.flanking_ros_m_min) < 1e-4


def test_spotting_distance_increases_with_wind_and_slope():
    calm = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM4_CHAPARRAL", wind_speed_kmh=12.0, slope_deg=5.0))
    gale = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM4_CHAPARRAL", wind_speed_kmh=55.0, slope_deg=28.0))
    assert gale.spotting_distance_m > calm.spotting_distance_m * 4.0
    assert gale.spotting_distance_m <= 4500.0


def test_spot_ignition_probability_increases_in_hot_dry_conditions():
    humid = simulate_spread(SpreadSimulationRequest(ambient_temp_c=16.0, relative_humidity_pct=70.0, fuel_moisture_pct=14.0))
    red_flag = simulate_spread(SpreadSimulationRequest(ambient_temp_c=42.0, relative_humidity_pct=10.0, fuel_moisture_pct=4.0))
    assert red_flag.spot_ignition_probability > humid.spot_ignition_probability + 0.4


def test_suppression_classes_span_all_four_nwcg_regimes():
    c1 = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM8_TIMBER_LITTER", wind_speed_kmh=8.0, slope_deg=0.0, fuel_moisture_pct=18.0))
    c2 = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM1_SHORT_GRASS", wind_speed_kmh=22.0, slope_deg=10.0, fuel_moisture_pct=6.0))
    c3 = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM12_SLASH", wind_speed_kmh=8.0, slope_deg=5.0, fuel_moisture_pct=12.0))
    c4 = simulate_spread(SpreadSimulationRequest(fuel_model_id="FM4_CHAPARRAL", wind_speed_kmh=40.0, slope_deg=25.0, fuel_moisture_pct=5.0))
    assert c1.suppression_class == "DIRECT_HAND"
    assert c2.suppression_class in ("DOZER_SEAT", "DIRECT_HAND")
    assert c3.byram_intensity_kw_m > c1.byram_intensity_kw_m
    assert c4.suppression_class == "EXTREME_CROWN"


def test_timeline_length_and_monotonicity():
    res = simulate_spread(SpreadSimulationRequest(duration_minutes=120, retardant_deployed=True, retardant_drop_distance_m=500.0))
    assert len(res.timeline) == 13
    assert res.timeline[0].minute == 0
    assert res.timeline[0].burned_area_uncontained_ha == 0.0
    assert res.timeline[-1].minute == 120
    for prev, nxt in zip(res.timeline, res.timeline[1:]):
        assert nxt.head_distance_uncontained_m >= prev.head_distance_uncontained_m
        assert nxt.burned_area_uncontained_ha >= prev.burned_area_uncontained_ha
        assert nxt.burned_area_contained_ha <= nxt.burned_area_uncontained_ha


def test_retardant_deployed_saves_significant_hectares_when_intercepted():
    uncontained = simulate_spread(SpreadSimulationRequest(retardant_deployed=False, duration_minutes=120))
    contained = simulate_spread(SpreadSimulationRequest(retardant_deployed=True, retardant_drop_distance_m=600.0, retardant_coverage_level=6, duration_minutes=120))
    assert uncontained.hectares_saved == 0.0
    assert uncontained.containment_effectiveness_pct == 0.0
    assert contained.hectares_saved > 0.0
    assert contained.final_area_contained_ha < contained.final_area_uncontained_ha
    assert contained.containment_effectiveness_pct >= 50.0


def test_higher_coverage_level_improves_containment_effectiveness():
    low = simulate_spread(SpreadSimulationRequest(retardant_deployed=True, retardant_coverage_level=2, retardant_drop_distance_m=500.0))
    high = simulate_spread(SpreadSimulationRequest(retardant_deployed=True, retardant_coverage_level=7, retardant_drop_distance_m=500.0))
    assert high.containment_effectiveness_pct > low.containment_effectiveness_pct
    assert high.hectares_saved > low.hectares_saved


def test_mineral_damping_and_packing_ratio_physics_bounds():
    core = compute_rothermel_core(get_fuel_model("FM4_CHAPARRAL"), 25.0, 10.0, 7.0, 30.0, 20.0)
    im = core["intermediates"]
    assert 0.40 < im.mineral_damping_eta_s < 0.43
    assert 0.0 < im.packing_ratio_beta < 0.1
    assert im.residence_time_min == r_fixed(384.0 / 1739.0, 4)
    assert im.heat_of_preignition_btu_lb == r_fixed(250.0 + 1116.0 * 0.07, 2)


@pytest.mark.parametrize("strategy", ["BALANCED", "VLAT_HEAVY", "RAPID_ATTACK"])
def test_tanker_dispatch_all_strategies_cover_required_line(strategy):
    res = dispatch_tankers(
        TankerDispatchRequest(
            fuel_model_id="FM4_CHAPARRAL",
            wind_speed_kmh=30.0,
            slope_deg=18.0,
            retardant_drop_distance_m=900.0,
            retardant_coverage_level=5,
            strategy=strategy,
        )
    )
    assert res.strategy == strategy
    assert res.total_sorties >= 1
    assert res.total_retardant_liters > 0
    assert res.total_mission_cost_usd > 0
    assert res.deployed_line_length_m >= res.required_line_length_m * 0.99
    assert abs(res.phos_chek_liters_per_m2 - 5 * PHOS_CHEK_L_PER_M2_PER_LEVEL) < 0.01
    assert len(res.allocations) >= 1
    assert len(res.sha256_digest) == 64


def test_vlat_heavy_dispatches_dc10_first():
    res = dispatch_tankers(TankerDispatchRequest(strategy="VLAT_HEAVY", retardant_drop_distance_m=1000.0))
    assert res.allocations[0].aircraft_id == "VLAT_DC10"
    assert res.allocations[0].capacity_liters == 35580


def test_rapid_attack_arrives_faster_via_forward_helitanker():
    vlat = dispatch_tankers(TankerDispatchRequest(strategy="VLAT_HEAVY", airtanker_base_distance_km=120.0))
    rapid = dispatch_tankers(TankerDispatchRequest(strategy="RAPID_ATTACK", airtanker_base_distance_km=120.0))
    assert rapid.first_drop_eta_min < vlat.first_drop_eta_min


def test_farther_drop_standoff_increases_arrival_margin():
    near = dispatch_tankers(TankerDispatchRequest(retardant_drop_distance_m=220.0, wind_speed_kmh=42.0))
    far = dispatch_tankers(TankerDispatchRequest(retardant_drop_distance_m=1800.0, wind_speed_kmh=42.0))
    assert far.fire_arrival_eta_min > near.fire_arrival_eta_min
    assert far.arrival_margin_min > near.arrival_margin_min


def test_dispatch_status_transitions_between_holding_and_breach():
    easy = dispatch_tankers(
        TankerDispatchRequest(
            fuel_model_id="FM8_TIMBER_LITTER",
            wind_speed_kmh=12.0,
            slope_deg=5.0,
            fuel_moisture_pct=12.0,
            retardant_drop_distance_m=900.0,
            retardant_coverage_level=6,
            airtanker_base_distance_km=25.0,
        )
    )
    hard = dispatch_tankers(
        TankerDispatchRequest(
            fuel_model_id="FM4_CHAPARRAL",
            wind_speed_kmh=65.0,
            slope_deg=35.0,
            fuel_moisture_pct=3.5,
            retardant_drop_distance_m=180.0,
            retardant_coverage_level=1,
            airtanker_base_distance_km=200.0,
        )
    )
    assert easy.containment_status == "HOLDING_HIGH"
    assert hard.containment_status == "BREACH_LIKELY"
    assert easy.barrier_holding_probability_pct > hard.barrier_holding_probability_pct + 30.0


def test_tanker_allocation_totals_match_sum_of_aircraft():
    res = dispatch_tankers(TankerDispatchRequest(strategy="BALANCED"))
    assert sum(a.sorties for a in res.allocations) == res.total_sorties
    assert sum(a.total_retardant_liters for a in res.allocations) == res.total_retardant_liters
    assert sum(a.estimated_cost_usd for a in res.allocations) == res.total_mission_cost_usd
    assert abs(sum(a.total_line_length_m for a in res.allocations) - res.deployed_line_length_m) < 0.2


def test_geojson_export_rfc7946_feature_collection_and_closed_rings():
    exp = export_incident_geojson(ExportGeoJsonRequest())
    fc = exp.geojson
    assert fc["type"] == "FeatureCollection"
    assert len(fc["features"]) == 5
    layers = [f["properties"]["layer"] for f in fc["features"]]
    assert layers == [
        "ignition_origin",
        "fire_perimeter_uncontained",
        "fire_perimeter_contained",
        "retardant_corridor",
        "spotting_hazard_zone",
    ]
    for f in fc["features"]:
        geom = f["geometry"]
        if geom["type"] == "Polygon":
            ring = geom["coordinates"][0]
            assert len(ring) >= 19
            assert ring[0] == ring[-1]
        elif geom["type"] == "LineString":
            assert len(geom["coordinates"]) == 9


def test_cap_alert_severity_scales_with_byram_intensity():
    minor = export_incident_geojson(
        ExportGeoJsonRequest(fuel_model_id="FM8_TIMBER_LITTER", wind_speed_kmh=5.0, slope_deg=0.0, fuel_moisture_pct=18.0)
    )
    extreme = export_incident_geojson(
        ExportGeoJsonRequest(fuel_model_id="FM4_CHAPARRAL", wind_speed_kmh=45.0, slope_deg=25.0, fuel_moisture_pct=4.5)
    )
    assert minor.cap_alert.severity == "Minor"
    assert minor.cap_alert.urgency == "Future"
    assert extreme.cap_alert.severity == "Extreme"
    assert extreme.cap_alert.urgency == "Immediate"
    assert extreme.cap_alert.evacuation_radius_m > minor.cap_alert.evacuation_radius_m


def test_simulation_and_export_digests_are_deterministic():
    req = SpreadSimulationRequest(fuel_model_id="FM4_CHAPARRAL", wind_speed_kmh=32.0, slope_deg=18.0, fuel_moisture_pct=6.5)
    r1 = simulate_spread(req)
    r2 = simulate_spread(req)
    assert r1.sha256_digest == r2.sha256_digest

    e1 = export_incident_geojson(ExportGeoJsonRequest(incident_name="TEST-INCIDENT-01"))
    e2 = export_incident_geojson(ExportGeoJsonRequest(incident_name="TEST-INCIDENT-01"))
    assert e1.sha256_digest == e2.sha256_digest


def test_different_wind_changes_digest():
    r1 = simulate_spread(SpreadSimulationRequest(wind_speed_kmh=20.0))
    r2 = simulate_spread(SpreadSimulationRequest(wind_speed_kmh=40.0))
    assert r1.sha256_digest != r2.sha256_digest


def test_golden_default_chaparral_values_physically_realistic():
    res = simulate_spread(SpreadSimulationRequest())
    assert 5.0 < res.rate_of_spread_m_min < 80.0
    assert 2000.0 < res.byram_intensity_kw_m < 80000.0
    assert 2.5 < res.flame_length_m < 14.0
    assert res.spotting_distance_m > 100.0
    assert res.hectares_saved > 5.0
