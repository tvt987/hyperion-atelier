"""Rothermel (1972) surface wildfire spread physics, Byram intensity, spotting & aerial Phos-Chek optimizer."""

from __future__ import annotations

import hashlib
import json
import math
from typing import Any

from .models import (
    CapAlertMetadata,
    DispatchStrategy,
    ExportGeoJsonRequest,
    ExportGeoJsonResponse,
    ForecastUncertaintyResponse,
    FuelModelId,
    FuelModelSpec,
    RothermelIntermediates,
    SpreadSimulationRequest,
    SpreadSimulationResponse,
    TankerAllocation,
    TankerDispatchRequest,
    TankerDispatchResponse,
    TimelinePoint,
    UncertaintyBandPoint,
)

# Physical constants (Rothermel 1972 INT-115 / Albini 1976 / Byram 1959 / USFS Phos-Chek)
MINERAL_TOTAL_ST = 0.0555
MINERAL_EFFECTIVE_SE = 0.010
KMH_TO_FT_MIN = 54.68066491688539
FT_MIN_TO_M_MIN = 0.3048
BTU_FT2_MIN_TO_KW_M2 = 0.18927518
BTU_FT2_TO_KJ_M2 = 11.3565267
LB_FT2_TO_KG_M2 = 4.88242764
FT_TO_M = 0.3048
PHOS_CHEK_L_PER_M2_PER_LEVEL = 0.40746  # 1 gal / 100 ft^2 = 0.40746 L/m^2
EARTH_METERS_PER_DEG_LAT = 111320.0

FUEL_MODELS: dict[FuelModelId, FuelModelSpec] = {
    "FM1_SHORT_GRASS": FuelModelSpec(
        id="FM1_SHORT_GRASS",
        anderson_code=1,
        name_en="Anderson FM1 - Short Grass",
        name_vi="Anderson FM1 - Cỏ Ngắn Khô",
        category="Grass",
        w0_lb_ft2=0.034,
        w0_kg_m2=0.166,
        sav_ft_inv=3500.0,
        bed_depth_ft=1.0,
        bed_depth_m=0.305,
        moisture_extinction=0.12,
        heat_content_btu_lb=8000.0,
        particle_density_lb_ft3=32.0,
        wind_adjustment_factor=0.40,
        typical_behavior="Rapid flash spread driven by wind; fine fuel cures quickly and reacts immediately to gusts.",
    ),
    "FM4_CHAPARRAL": FuelModelSpec(
        id="FM4_CHAPARRAL",
        anderson_code=4,
        name_en="Anderson FM4 - Chaparral",
        name_vi="Anderson FM4 - Bụi Rậm Chaparral",
        category="Shrub",
        w0_lb_ft2=0.230,
        w0_kg_m2=1.123,
        sav_ft_inv=1739.0,
        bed_depth_ft=2.5,
        bed_depth_m=0.762,
        moisture_extinction=0.20,
        heat_content_btu_lb=8000.0,
        particle_density_lb_ft3=32.0,
        wind_adjustment_factor=0.32,
        typical_behavior="High-intensity fast-moving crown-shrub front with tall flame lengths and severe ember spotting.",
    ),
    "FM8_TIMBER_LITTER": FuelModelSpec(
        id="FM8_TIMBER_LITTER",
        anderson_code=8,
        name_en="Anderson FM8 - Closed Timber Litter",
        name_vi="Anderson FM8 - Thảm Lá Rừng Kín",
        category="Timber",
        w0_lb_ft2=0.230,
        w0_kg_m2=1.123,
        sav_ft_inv=1889.0,
        bed_depth_ft=0.2,
        bed_depth_m=0.061,
        moisture_extinction=0.30,
        heat_content_btu_lb=8000.0,
        particle_density_lb_ft3=32.0,
        wind_adjustment_factor=0.25,
        typical_behavior="Compact slow-burning understory needle litter; low flame height unless wind penetrates canopy.",
    ),
    "FM12_SLASH": FuelModelSpec(
        id="FM12_SLASH",
        anderson_code=12,
        name_en="Anderson FM12 - Medium Logging Slash",
        name_vi="Anderson FM12 - Cành Khô Khai Thác Gỗ",
        category="Slash",
        w0_lb_ft2=0.260,
        w0_kg_m2=1.269,
        sav_ft_inv=1150.0,
        bed_depth_ft=1.4,
        bed_depth_m=0.427,
        moisture_extinction=0.20,
        heat_content_btu_lb=8000.0,
        particle_density_lb_ft3=32.0,
        wind_adjustment_factor=0.25,
        typical_behavior="Heavy continuous woody debris producing sustained Byram fireline intensity and long-range spotting.",
    ),
}

TANKER_CATALOG: dict[str, dict[str, Any]] = {
    "VLAT_DC10": {
        "aircraft_id": "VLAT_DC10",
        "model_name": "DC-10-30 Air Tanker (VLAT)",
        "role": "Heavy Anchor Retardant Wall",
        "capacity_liters": 35580,
        "cruise_kmh": 590.0,
        "swath_width_m": 30.0,
        "turnaround_min": 22.0,
        "cost_per_sortie_usd": 18500,
    },
    "LAT_BAE146": {
        "aircraft_id": "LAT_BAE146",
        "model_name": "BAe-146 / RJ85 (LAT)",
        "role": "Canyon Flank & Ridge Line",
        "capacity_liters": 11356,
        "cruise_kmh": 510.0,
        "swath_width_m": 22.0,
        "turnaround_min": 16.0,
        "cost_per_sortie_usd": 8200,
    },
    "SEAT_AT802": {
        "aircraft_id": "SEAT_AT802",
        "model_name": "AT-802F Fire Boss (SEAT)",
        "role": "Initial Attack & Spot Suppression",
        "capacity_liters": 3028,
        "cruise_kmh": 310.0,
        "swath_width_m": 15.0,
        "turnaround_min": 11.0,
        "cost_per_sortie_usd": 2900,
    },
    "HELI_CH47": {
        "aircraft_id": "HELI_CH47",
        "model_name": "CH-47D Helitanker (Type-1)",
        "role": "Precision Gorge & Hot-Spot Mopup",
        "capacity_liters": 10000,
        "cruise_kmh": 240.0,
        "swath_width_m": 18.0,
        "turnaround_min": 9.0,
        "cost_per_sortie_usd": 6400,
    },
}


def r_fixed(value: float, digits: int = 4) -> float:
    """Deterministic half-up rounding identical across Python and JS IEEE-754."""
    factor = 10**digits
    if value >= 0.0:
        res = math.floor(value * factor + 0.5 + 1e-12) / factor
    else:
        res = -math.floor(-value * factor + 0.5 + 1e-12) / factor
    return 0.0 if res == 0.0 else res


def clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def _fmt(val: float, digits: int) -> str:
    """Canonical fixed-decimal string so Python and JS SHA-256 digests match byte-for-byte."""
    return f"{r_fixed(val, digits):.{digits}f}"


def canonical_sha256(payload: dict[str, Any]) -> str:
    """Compute canonical compact JSON SHA-256 hex digest matching TypeScript 1:1."""
    serialized = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def list_fuel_models() -> list[FuelModelSpec]:
    return [
        FUEL_MODELS["FM1_SHORT_GRASS"],
        FUEL_MODELS["FM4_CHAPARRAL"],
        FUEL_MODELS["FM8_TIMBER_LITTER"],
        FUEL_MODELS["FM12_SLASH"],
    ]


def get_fuel_model(fuel_model_id: FuelModelId) -> FuelModelSpec:
    return FUEL_MODELS[fuel_model_id]


def compute_rothermel_core(
    fuel: FuelModelSpec,
    wind_speed_kmh: float,
    slope_deg: float,
    fuel_moisture_pct: float,
    ambient_temp_c: float,
    relative_humidity_pct: float,
) -> dict[str, Any]:
    """Compute exact Rothermel (1972) surface fire spread + Byram intensity + spotting."""
    w0 = fuel.w0_lb_ft2
    sigma = fuel.sav_ft_inv
    delta = fuel.bed_depth_ft
    mx = fuel.moisture_extinction
    h = fuel.heat_content_btu_lb
    rho_p = fuel.particle_density_lb_ft3
    mf = fuel_moisture_pct / 100.0

    # 1. Packing & bulk density
    wn = w0 * (1.0 - MINERAL_TOTAL_ST)
    rho_b = w0 / delta
    beta = rho_b / rho_p
    beta_op = 3.348 * (sigma**-0.8189)
    r_beta = beta / beta_op

    # 2. Optimum reaction velocity (Albini 1976 update to Rothermel 1972)
    sigma_15 = sigma**1.5
    gamma_max = sigma_15 / (495.0 + 0.0594 * sigma_15)
    a_exp = 133.0 * (sigma**-0.7913)
    gamma_prime = gamma_max * (r_beta**a_exp) * math.exp(a_exp * (1.0 - r_beta))

    # 3. Moisture and mineral damping
    rm = min(mf / mx, 1.0)
    eta_m = max(0.0, 1.0 - 2.59 * rm + 5.11 * (rm**2) - 3.52 * (rm**3))
    extinguished = mf >= mx or eta_m <= 1e-6
    if extinguished:
        eta_m = 0.0
    eta_s = min(1.0, 0.174 * (MINERAL_EFFECTIVE_SE**-0.19))

    # 4. Reaction intensity I_R
    ir_imp = gamma_prime * wn * h * eta_m * eta_s
    ir_si = ir_imp * BTU_FT2_MIN_TO_KW_M2

    # 5. Propagating flux ratio xi
    xi = math.exp((0.792 + 0.681 * (sigma**0.5)) * (beta + 0.1)) / (192.0 + 0.2595 * sigma)

    # 6. Midflame wind coefficient phi_w (with Rothermel wind limit 0.9 * I_R)
    midflame_kmh = wind_speed_kmh * fuel.wind_adjustment_factor
    midflame_ft_min = midflame_kmh * KMH_TO_FT_MIN
    effective_u_ft_min = min(midflame_ft_min, 0.9 * ir_imp) if ir_imp > 0.0 else 0.0
    c_wind = 7.47 * math.exp(-0.133 * (sigma**0.55))
    b_wind = 0.02526 * (sigma**0.54)
    e_wind = 0.715 * math.exp(-3.59e-4 * sigma)
    phi_w = (c_wind * (effective_u_ft_min**b_wind) * (r_beta**-e_wind)) if effective_u_ft_min > 0.0 else 0.0

    # 7. Slope coefficient phi_s
    tan_slope = math.tan(math.radians(slope_deg))
    phi_s = 5.275 * (beta**-0.3) * (tan_slope**2)

    # 8. Heat sink & Rate of Spread R
    eps = math.exp(-138.0 / sigma)
    q_ig = 250.0 + 1116.0 * mf
    if extinguished:
        ros_ft_min = 0.0
    else:
        ros_ft_min = (ir_imp * xi * (1.0 + phi_w + phi_s)) / (rho_b * eps * q_ig)
    ros_m_min = ros_ft_min * FT_MIN_TO_M_MIN
    ros_km_h = ros_m_min * 0.06

    # 9. Residence time, Heat per Unit Area, Byram's Fireline Intensity & Flame Length
    t_r = 384.0 / sigma
    ha_imp = ir_imp * t_r
    ha_si = ha_imp * BTU_FT2_TO_KJ_M2
    byram_kw_m = (ha_si * ros_m_min) / 60.0
    flame_length_m = 0.0775 * (byram_kw_m**0.46) if byram_kw_m > 0.0 else 0.0

    # 10. Anderson (1983) elliptical length-to-breadth ratio
    lb_ratio = clamp(1.0 + 0.0012 * (wind_speed_kmh**2.15), 1.0, 8.0)
    backing_ros = ros_m_min / (lb_ratio**2) if ros_m_min > 0.0 else 0.0
    flanking_ros = ros_m_min / lb_ratio if ros_m_min > 0.0 else 0.0

    # 11. Spotting ember transport distance & ignition probability
    wind_ms = wind_speed_kmh / 3.6
    if byram_kw_m < 100.0 or extinguished:
        spotting_m = 0.0
    else:
        spotting_m = clamp(
            14.5 * ((byram_kw_m / 1000.0) ** 0.38) * (wind_ms**1.15) * (1.0 + 0.45 * tan_slope),
            0.0,
            4500.0,
        )
    spot_prob = 0.0 if extinguished else clamp(
        0.95 - 0.011 * relative_humidity_pct - 0.022 * fuel_moisture_pct + 0.008 * (ambient_temp_c - 20.0),
        0.05,
        0.98,
    )

    # 12. NWCG Hauling Chart suppression class
    if byram_kw_m < 350.0:
        suppression_class = "DIRECT_HAND"
    elif byram_kw_m < 1700.0:
        suppression_class = "DOZER_SEAT"
    elif byram_kw_m < 3500.0:
        suppression_class = "LAT_VLAT_INDIRECT"
    else:
        suppression_class = "EXTREME_CROWN"

    intermediates = RothermelIntermediates(
        net_fuel_load_lb_ft2=r_fixed(wn, 4),
        bulk_density_lb_ft3=r_fixed(rho_b, 4),
        packing_ratio_beta=r_fixed(beta, 6),
        optimum_packing_ratio=r_fixed(beta_op, 6),
        relative_packing_ratio=r_fixed(r_beta, 4),
        reaction_velocity_per_min=r_fixed(gamma_prime, 4),
        moisture_damping_eta_m=r_fixed(eta_m, 4),
        mineral_damping_eta_s=r_fixed(eta_s, 4),
        reaction_intensity_btu_ft2_min=r_fixed(ir_imp, 2),
        reaction_intensity_kw_m2=r_fixed(ir_si, 2),
        propagating_flux_ratio_xi=r_fixed(xi, 5),
        midflame_wind_ft_min=r_fixed(midflame_ft_min, 2),
        midflame_wind_kmh=r_fixed(midflame_kmh, 2),
        wind_coefficient_phi_w=r_fixed(phi_w, 4),
        slope_coefficient_phi_s=r_fixed(phi_s, 4),
        effective_heating_number=r_fixed(eps, 4),
        heat_of_preignition_btu_lb=r_fixed(q_ig, 2),
        residence_time_min=r_fixed(t_r, 4),
        heat_per_unit_area_kj_m2=r_fixed(ha_si, 2),
    )

    return {
        "extinguished": extinguished,
        "ros_m_min": ros_m_min,
        "ros_km_h": ros_km_h,
        "backing_ros_m_min": backing_ros,
        "flanking_ros_m_min": flanking_ros,
        "byram_kw_m": byram_kw_m,
        "flame_length_m": flame_length_m,
        "spotting_m": spotting_m,
        "spot_prob": spot_prob,
        "lb_ratio": lb_ratio,
        "suppression_class": suppression_class,
        "intermediates": intermediates,
    }


def _ellipse_area_perimeter(head_m: float, back_m: float, lb_ratio: float) -> tuple[float, float]:
    """Compute elliptical burned area (ha) and Ramanujan perimeter (m)."""
    a = 0.5 * (head_m + back_m)
    b = a / lb_ratio if lb_ratio > 0.0 else a
    if a <= 0.0 or b <= 0.0:
        return 0.0, 0.0
    area_ha = (math.pi * a * b) / 10000.0
    perimeter_m = math.pi * (3.0 * (a + b) - math.sqrt((3.0 * a + b) * (a + 3.0 * b)))
    return area_ha, perimeter_m


def _compute_barrier_effectiveness(
    flame_length_m: float,
    spotting_m: float,
    coverage_level: int,
    retardant_deployed: bool,
) -> float:
    """Compute effective containment attenuation fraction [0..0.96] once fire reaches retardant corridor."""
    if not retardant_deployed:
        return 0.0
    req_coverage = int(clamp(math.ceil(1.2 + flame_length_m * 1.1), 2, 8))
    cov_ratio = clamp(coverage_level / req_coverage, 0.25, 1.15)
    # Effective swath width scales with coverage; spotting beyond 90m lowers hold ratio
    spot_penalty = clamp((spotting_m - 90.0) / 1800.0, 0.0, 0.32) if spotting_m > 90.0 else 0.0
    effectiveness = clamp(0.84 * cov_ratio - spot_penalty, 0.20, 0.96)
    return effectiveness


def simulate_spread(req: SpreadSimulationRequest) -> SpreadSimulationResponse:
    """Run full Rothermel spread simulation with uncontained vs Phos-Chek aerial containment timeline."""
    fuel = get_fuel_model(req.fuel_model_id)
    core = compute_rothermel_core(
        fuel=fuel,
        wind_speed_kmh=req.wind_speed_kmh,
        slope_deg=req.slope_deg,
        fuel_moisture_pct=req.fuel_moisture_pct,
        ambient_temp_c=req.ambient_temp_c,
        relative_humidity_pct=req.relative_humidity_pct,
    )

    ros = core["ros_m_min"]
    back_ros = core["backing_ros_m_min"]
    lb = core["lb_ratio"]
    eff = _compute_barrier_effectiveness(
        flame_length_m=core["flame_length_m"],
        spotting_m=core["spotting_m"],
        coverage_level=req.retardant_coverage_level,
        retardant_deployed=req.retardant_deployed,
    )
    post_barrier_leak = 1.0 - eff

    # 13 evenly spaced checkpoints from t=0 to duration_minutes
    steps = 12
    timeline: list[TimelinePoint] = []
    for i in range(steps + 1):
        minute = int(r_fixed((req.duration_minutes * i) / steps, 0))
        head_u = ros * minute
        back_u = back_ros * minute
        area_u, perim_u = _ellipse_area_perimeter(head_u, back_u, lb)

        if req.retardant_deployed and head_u > req.retardant_drop_distance_m:
            excess = head_u - req.retardant_drop_distance_m
            head_c = req.retardant_drop_distance_m + excess * post_barrier_leak
            # Flank spread still constrained by anchored cyan wings
            back_c = back_u * (0.45 + 0.55 * post_barrier_leak)
            area_c, perim_c = _ellipse_area_perimeter(head_c, back_c, lb)
        else:
            head_c = head_u
            area_c = area_u
            perim_c = perim_u

        saved = max(0.0, area_u - area_c)
        timeline.append(
            TimelinePoint(
                minute=minute,
                head_distance_uncontained_m=r_fixed(head_u, 2),
                head_distance_contained_m=r_fixed(head_c, 2),
                burned_area_uncontained_ha=r_fixed(area_u, 3),
                burned_area_contained_ha=r_fixed(area_c, 3),
                perimeter_uncontained_m=r_fixed(perim_u, 2),
                perimeter_contained_m=r_fixed(perim_c, 2),
                hectares_saved=r_fixed(saved, 3),
            )
        )

    final_pt = timeline[-1]
    digest_payload = {
        "area_c": _fmt(final_pt.burned_area_contained_ha, 3),
        "area_u": _fmt(final_pt.burned_area_uncontained_ha, 3),
        "byram": _fmt(core["byram_kw_m"], 2),
        "flame": _fmt(core["flame_length_m"], 3),
        "fuel": req.fuel_model_id,
        "moisture": _fmt(req.fuel_moisture_pct, 2),
        "ros": _fmt(ros, 4),
        "slope": _fmt(req.slope_deg, 2),
        "wind": _fmt(req.wind_speed_kmh, 2),
    }

    return SpreadSimulationResponse(
        fuel_model=fuel,
        extinguished=core["extinguished"],
        rate_of_spread_m_min=r_fixed(ros, 4),
        rate_of_spread_km_h=r_fixed(core["ros_km_h"], 4),
        backing_ros_m_min=r_fixed(back_ros, 4),
        flanking_ros_m_min=r_fixed(core["flanking_ros_m_min"], 4),
        byram_intensity_kw_m=r_fixed(core["byram_kw_m"], 2),
        flame_length_m=r_fixed(core["flame_length_m"], 3),
        spotting_distance_m=r_fixed(core["spotting_m"], 2),
        spot_ignition_probability=r_fixed(core["spot_prob"], 4),
        length_to_breadth_ratio=r_fixed(lb, 3),
        suppression_class=core["suppression_class"],
        final_head_distance_uncontained_m=final_pt.head_distance_uncontained_m,
        final_head_distance_contained_m=final_pt.head_distance_contained_m,
        final_area_uncontained_ha=final_pt.burned_area_uncontained_ha,
        final_area_contained_ha=final_pt.burned_area_contained_ha,
        hectares_saved=final_pt.hectares_saved,
        containment_effectiveness_pct=r_fixed(eff * 100.0, 2),
        intermediates=core["intermediates"],
        timeline=timeline,
        sha256_digest=canonical_sha256(digest_payload),
    )


def dispatch_tankers(req: TankerDispatchRequest) -> TankerDispatchResponse:
    """Optimize VLAT/LAT/SEAT/Helitanker Phos-Chek aerial containment drop plan."""
    fuel = get_fuel_model(req.fuel_model_id)
    core = compute_rothermel_core(
        fuel=fuel,
        wind_speed_kmh=req.wind_speed_kmh,
        slope_deg=req.slope_deg,
        fuel_moisture_pct=req.fuel_moisture_pct,
        ambient_temp_c=req.ambient_temp_c,
        relative_humidity_pct=req.relative_humidity_pct,
    )

    ros = core["ros_m_min"]
    lb = core["lb_ratio"]
    flame_m = core["flame_length_m"]
    spotting_m = core["spotting_m"]

    fire_arrival_eta = (req.retardant_drop_distance_m / ros) if ros > 0.05 else 999.0
    # Estimate fire breadth when head hits drop distance + 25% flank anchor wings
    head_at_drop = req.retardant_drop_distance_m
    back_at_drop = head_at_drop / (lb**2)
    a_drop = 0.5 * (head_at_drop + back_at_drop)
    b_drop = a_drop / lb
    required_line_m = max(240.0, 2.0 * b_drop * 1.25)

    req_coverage = int(clamp(math.ceil(1.2 + flame_m * 1.1), 2, 8))
    applied_l_m2 = req.retardant_coverage_level * PHOS_CHEK_L_PER_M2_PER_LEVEL

    def line_per_drop(aircraft_key: str) -> float:
        spec = TANKER_CATALOG[aircraft_key]
        return spec["capacity_liters"] / (spec["swath_width_m"] * applied_l_m2)

    def first_eta(aircraft_key: str) -> float:
        spec = TANKER_CATALOG[aircraft_key]
        # Scramble + climb 4.5 min + cruise from base (Helitanker uses forward dip pad at 40% distance)
        dist = req.airtanker_base_distance_km * (0.40 if aircraft_key == "HELI_CH47" else 1.0)
        return 4.5 + (dist / spec["cruise_kmh"]) * 60.0

    # Determine fleet mix by strategy + required line length
    counts: dict[str, int] = {"VLAT_DC10": 0, "LAT_BAE146": 0, "SEAT_AT802": 0, "HELI_CH47": 0}
    remaining = required_line_m

    if req.strategy == "VLAT_HEAVY":
        vlat_len = line_per_drop("VLAT_DC10")
        vlat_sorties = max(1, min(4, math.ceil((remaining * 0.85) / vlat_len)))
        counts["VLAT_DC10"] = vlat_sorties
        remaining = max(0.0, remaining - vlat_sorties * vlat_len)
        if remaining > 0.0:
            lat_len = line_per_drop("LAT_BAE146")
            counts["LAT_BAE146"] = max(1, math.ceil(remaining / lat_len))
    elif req.strategy == "RAPID_ATTACK":
        heli_len = line_per_drop("HELI_CH47")
        seat_len = line_per_drop("SEAT_AT802")
        lat_len = line_per_drop("LAT_BAE146")
        counts["HELI_CH47"] = 2
        remaining = max(0.0, remaining - 2 * heli_len)
        counts["SEAT_AT802"] = 2
        remaining = max(0.0, remaining - 2 * seat_len)
        if remaining > 0.0:
            counts["LAT_BAE146"] = max(1, math.ceil(remaining / lat_len))
    else:  # BALANCED
        vlat_len = line_per_drop("VLAT_DC10")
        lat_len = line_per_drop("LAT_BAE146")
        heli_len = line_per_drop("HELI_CH47")
        if core["byram_kw_m"] >= 1500.0 or required_line_m >= 520.0:
            counts["VLAT_DC10"] = max(1, min(3, math.floor((remaining * 0.65) / vlat_len) or 1))
            remaining = max(0.0, remaining - counts["VLAT_DC10"] * vlat_len)
        if remaining > 0.0:
            counts["LAT_BAE146"] = max(1, min(4, math.ceil((remaining * 0.75) / lat_len)))
            remaining = max(0.0, remaining - counts["LAT_BAE146"] * lat_len)
        if remaining > 0.0 or spotting_m > 100.0:
            counts["HELI_CH47"] = max(1, math.ceil(remaining / heli_len)) if remaining > 0.0 else 1
        if core["byram_kw_m"] < 1200.0 and counts["VLAT_DC10"] == 0:
            counts["SEAT_AT802"] = 1

    allocations: list[TankerAllocation] = []
    deployed_line = 0.0
    total_liters = 0
    total_cost = 0
    total_sorties = 0
    earliest_eta = 999.0

    for key in ("VLAT_DC10", "LAT_BAE146", "SEAT_AT802", "HELI_CH47"):
        sorties = counts[key]
        if sorties <= 0:
            continue
        spec = TANKER_CATALOG[key]
        l_drop = line_per_drop(key)
        l_tot = l_drop * sorties
        eta = first_eta(key)
        liters = spec["capacity_liters"] * sorties
        cost = spec["cost_per_sortie_usd"] * sorties
        deployed_line += l_tot
        total_liters += liters
        total_cost += cost
        total_sorties += sorties
        earliest_eta = min(earliest_eta, eta)
        allocations.append(
            TankerAllocation(
                aircraft_id=spec["aircraft_id"],
                model_name=spec["model_name"],
                role=spec["role"],
                sorties=sorties,
                capacity_liters=spec["capacity_liters"],
                total_retardant_liters=liters,
                swath_width_m=spec["swath_width_m"],
                line_length_per_drop_m=r_fixed(l_drop, 2),
                total_line_length_m=r_fixed(l_tot, 2),
                eta_first_drop_min=r_fixed(eta, 2),
                turnaround_min=spec["turnaround_min"],
                estimated_cost_usd=cost,
            )
        )

    arrival_margin = fire_arrival_eta - earliest_eta
    # Barrier holding probability combines timing margin, line coverage ratio, Phos-Chek depth, and spotting breach
    timing_score = 1.0 if arrival_margin >= 8.0 else clamp(0.35 + (arrival_margin / 12.0) * 0.65, 0.10, 1.0)
    line_ratio = clamp(deployed_line / required_line_m, 0.25, 1.05)
    cov_ratio = clamp(req.retardant_coverage_level / req_coverage, 0.30, 1.08)
    spotting_breach_risk = clamp((spotting_m / 650.0) * core["spot_prob"] * 100.0, 2.0, 78.0) if spotting_m > 60.0 else 2.0
    if counts["HELI_CH47"] > 0:
        spotting_breach_risk = max(2.0, spotting_breach_risk * 0.78)

    hold_prob = clamp(
        (0.40 * timing_score + 0.30 * min(1.0, line_ratio) + 0.30 * min(1.0, cov_ratio)) * 100.0
        - (spotting_breach_risk * 0.38),
        8.0,
        97.0,
    )

    if hold_prob >= 72.0 and arrival_margin >= 2.0:
        status = "HOLDING_HIGH"
        rec = (
            f"Anchor Phos-Chek LC95A Level-{req.retardant_coverage_level} corridor at {int(req.retardant_drop_distance_m)}m "
            f"downwind; fleet arrives {r_fixed(arrival_margin, 1)} min ahead of head fire with strong containment margin."
        )
    elif hold_prob >= 48.0:
        status = "MARGINAL_REINFORCE"
        rec = (
            f"Marginal barrier hold ({r_fixed(hold_prob, 1)}%). Increase coverage to Level-{req_coverage}, "
            f"extend drop standoff distance, or dispatch additional VLAT DC-10 flank sortie for ember spotting."
        )
    else:
        status = "BREACH_LIKELY"
        rec = (
            f"High breach risk due to firefront ETA ({r_fixed(fire_arrival_eta, 1)} min) or extreme intensity "
            f"({r_fixed(core['byram_kw_m'], 0)} kW/m). Reposition indirect retardant anchor further downwind immediately."
        )

    digest_payload = {
        "cost": total_cost,
        "dep_line": _fmt(deployed_line, 2),
        "fuel": req.fuel_model_id,
        "hold_prob": _fmt(hold_prob, 2),
        "liters": total_liters,
        "req_line": _fmt(required_line_m, 2),
        "strategy": req.strategy,
    }

    return TankerDispatchResponse(
        strategy=req.strategy,
        required_line_length_m=r_fixed(required_line_m, 2),
        deployed_line_length_m=r_fixed(deployed_line, 2),
        required_coverage_level=req_coverage,
        applied_coverage_level=req.retardant_coverage_level,
        phos_chek_liters_per_m2=r_fixed(applied_l_m2, 3),
        fire_arrival_eta_min=r_fixed(min(fire_arrival_eta, 999.0), 2),
        first_drop_eta_min=r_fixed(earliest_eta, 2),
        arrival_margin_min=r_fixed(clamp(arrival_margin, -999.0, 999.0), 2),
        spotting_breach_risk_pct=r_fixed(spotting_breach_risk, 2),
        barrier_holding_probability_pct=r_fixed(hold_prob, 2),
        containment_status=status,
        total_sorties=total_sorties,
        total_retardant_liters=total_liters,
        total_mission_cost_usd=total_cost,
        allocations=allocations,
        tactical_recommendation=rec,
        sha256_digest=canonical_sha256(digest_payload),
    )


def _offset_lon_lat(origin_lon: float, origin_lat: float, east_m: float, north_m: float) -> list[float]:
    cos_lat = max(0.15, math.cos(math.radians(origin_lat)))
    lon = origin_lon + east_m / (EARTH_METERS_PER_DEG_LAT * cos_lat)
    lat = origin_lat + north_m / EARTH_METERS_PER_DEG_LAT
    return [r_fixed(lon, 6), r_fixed(lat, 6)]


def _ellipse_ring(
    origin_lon: float,
    origin_lat: float,
    head_m: float,
    back_m: float,
    lb_ratio: float,
    azimuth_deg: float,
    segments: int = 36,
) -> list[list[float]]:
    """Build closed GeoJSON polygon ring for an Anderson fire ellipse oriented along wind azimuth."""
    a = max(15.0, 0.5 * (head_m + back_m))
    b = max(10.0, a / lb_ratio)
    center_shift = 0.5 * (head_m - back_m)
    az_rad = math.radians(azimuth_deg)
    ux, uy = math.sin(az_rad), math.cos(az_rad)  # Downwind unit vector (East, North)
    px, py = math.cos(az_rad), -math.sin(az_rad)  # Perpendicular flank unit vector

    ring: list[list[float]] = []
    for i in range(segments):
        theta = (2.0 * math.pi * i) / segments
        along = center_shift + a * math.cos(theta)
        across = b * math.sin(theta)
        east = along * ux + across * px
        north = along * uy + across * py
        ring.append(_offset_lon_lat(origin_lon, origin_lat, east, north))
    ring.append(ring[0])
    return ring


def export_incident_geojson(req: ExportGeoJsonRequest) -> ExportGeoJsonResponse:
    """Generate RFC 7946 GeoJSON FeatureCollection + CAP v1.2 wildfire alert package."""
    sim = simulate_spread(req)
    az_rad = math.radians(req.wind_azimuth_deg)
    ux, uy = math.sin(az_rad), math.cos(az_rad)
    px, py = math.cos(az_rad), -math.sin(az_rad)

    head_u = sim.final_head_distance_uncontained_m
    back_u = sim.backing_ros_m_min * req.duration_minutes
    head_c = sim.final_head_distance_contained_m
    back_c = back_u * (0.55 if req.retardant_deployed else 1.0)

    ring_uncontained = _ellipse_ring(
        req.origin_lon, req.origin_lat, head_u, back_u, sim.length_to_breadth_ratio, req.wind_azimuth_deg
    )
    ring_contained = _ellipse_ring(
        req.origin_lon, req.origin_lat, head_c, back_c, sim.length_to_breadth_ratio, req.wind_azimuth_deg
    )

    # Retardant corridor orthogonal to wind vector at retardant_drop_distance_m
    half_line_m = max(160.0, (head_u / max(sim.length_to_breadth_ratio, 1.0)) * 0.65)
    drop_d = req.retardant_drop_distance_m
    corridor_coords: list[list[float]] = []
    for k in range(-4, 5):
        frac = k / 4.0
        # Slight convex arc hugging advancing fire head
        arc_offset = -0.08 * half_line_m * (frac**2)
        east = (drop_d + arc_offset) * ux + (frac * half_line_m) * px
        north = (drop_d + arc_offset) * uy + (frac * half_line_m) * py
        corridor_coords.append(_offset_lon_lat(req.origin_lon, req.origin_lat, east, north))

    # Spotting receptor zone downwind of fire head
    spot_center_d = head_c + max(80.0, sim.spotting_distance_m * 0.65)
    spot_rx = max(40.0, sim.spotting_distance_m * 0.35)
    spot_ry = max(35.0, spot_rx * 0.55)
    spot_ring: list[list[float]] = []
    for i in range(18):
        theta = (2.0 * math.pi * i) / 18
        along = spot_center_d + spot_rx * math.cos(theta)
        across = spot_ry * math.sin(theta)
        spot_ring.append(
            _offset_lon_lat(req.origin_lon, req.origin_lat, along * ux + across * px, along * uy + across * py)
        )
    spot_ring.append(spot_ring[0])

    features = [
        {
            "type": "Feature",
            "id": "ignition-origin",
            "properties": {
                "layer": "ignition_origin",
                "fuel_model": req.fuel_model_id,
                "wind_azimuth_deg": req.wind_azimuth_deg,
                "slope_deg": req.slope_deg,
            },
            "geometry": {
                "type": "Point",
                "coordinates": [r_fixed(req.origin_lon, 6), r_fixed(req.origin_lat, 6)],
            },
        },
        {
            "type": "Feature",
            "id": "perimeter-uncontained",
            "properties": {
                "layer": "fire_perimeter_uncontained",
                "area_ha": sim.final_area_uncontained_ha,
                "head_distance_m": sim.final_head_distance_uncontained_m,
                "byram_intensity_kw_m": sim.byram_intensity_kw_m,
            },
            "geometry": {"type": "Polygon", "coordinates": [ring_uncontained]},
        },
        {
            "type": "Feature",
            "id": "perimeter-contained",
            "properties": {
                "layer": "fire_perimeter_contained",
                "retardant_deployed": req.retardant_deployed,
                "area_ha": sim.final_area_contained_ha,
                "hectares_saved": sim.hectares_saved,
            },
            "geometry": {"type": "Polygon", "coordinates": [ring_contained]},
        },
        {
            "type": "Feature",
            "id": "retardant-corridor",
            "properties": {
                "layer": "retardant_corridor",
                "active": req.retardant_deployed,
                "drop_distance_m": req.retardant_drop_distance_m,
                "coverage_level": req.retardant_coverage_level,
                "agent": "Phos-Chek LC95A",
            },
            "geometry": {"type": "LineString", "coordinates": corridor_coords},
        },
        {
            "type": "Feature",
            "id": "spotting-hazard-zone",
            "properties": {
                "layer": "spotting_hazard_zone",
                "spotting_distance_m": sim.spotting_distance_m,
                "spot_ignition_probability": sim.spot_ignition_probability,
            },
            "geometry": {"type": "Polygon", "coordinates": [spot_ring]},
        },
    ]

    geojson = {
        "type": "FeatureCollection",
        "name": req.incident_name,
        "features": features,
    }

    if sim.byram_intensity_kw_m >= 3500.0:
        severity = "Extreme"
        urgency = "Immediate"
    elif sim.byram_intensity_kw_m >= 1700.0:
        severity = "Severe"
        urgency = "Immediate"
    elif sim.byram_intensity_kw_m >= 350.0:
        severity = "Moderate"
        urgency = "Expected"
    else:
        severity = "Minor"
        urgency = "Future"

    evac_radius_m = r_fixed(max(500.0, sim.final_head_distance_uncontained_m + sim.spotting_distance_m * 1.2), 1)
    cap_alert = CapAlertMetadata(
        identifier=f"CAP-PYROTWIN-{req.incident_name}",
        sender="dispatch@pyrotwin.fire-ops.local",
        status="Actual",
        msg_type="Alert",
        event="Wildfire Red Flag Containment Alert",
        urgency=urgency,
        severity=severity,
        certainty="Observed" if not sim.extinguished else "Likely",
        evacuation_radius_m=evac_radius_m,
        headline=(
            f"{severity.upper()} Wildfire Incident {req.incident_name}: "
            f"ROS {sim.rate_of_spread_m_min:.1f} m/min, Byram {sim.byram_intensity_kw_m:.0f} kW/m"
        ),
        instruction=(
            f"Maintain aerial Phos-Chek Level-{req.retardant_coverage_level} corridor at "
            f"{int(req.retardant_drop_distance_m)}m heading {int(req.wind_azimuth_deg)} deg; "
            f"enforce downwind evacuation buffer of {int(evac_radius_m)}m."
        ),
    )

    summary = {
        "fuel_model_id": req.fuel_model_id,
        "rate_of_spread_m_min": sim.rate_of_spread_m_min,
        "byram_intensity_kw_m": sim.byram_intensity_kw_m,
        "flame_length_m": sim.flame_length_m,
        "spotting_distance_m": sim.spotting_distance_m,
        "area_uncontained_ha": sim.final_area_uncontained_ha,
        "area_contained_ha": sim.final_area_contained_ha,
        "hectares_saved": sim.hectares_saved,
    }

    digest = canonical_sha256(
        {
            "area_c": _fmt(sim.final_area_contained_ha, 3),
            "area_u": _fmt(sim.final_area_uncontained_ha, 3),
            "byram": _fmt(sim.byram_intensity_kw_m, 2),
            "fuel": req.fuel_model_id,
            "incident": req.incident_name,
            "ros": _fmt(sim.rate_of_spread_m_min, 4),
            "saved": _fmt(sim.hectares_saved, 3),
            "severity": severity,
        }
    )

    return ExportGeoJsonResponse(
        incident_name=req.incident_name,
        cap_alert=cap_alert,
        geojson=geojson,
        summary=summary,
        sha256_digest=digest,
    )


def compute_forecast_uncertainty(req: SpreadSimulationRequest) -> ForecastUncertaintyResponse:
    """Compute 10th-90th percentile wind/moisture uncertainty envelopes over 0..duration_minutes."""
    p10_req = req.model_copy(
        update={
            "wind_speed_kmh": clamp(r_fixed(req.wind_speed_kmh * 0.72, 2), 0.0, 100.0),
            "fuel_moisture_pct": clamp(r_fixed(req.fuel_moisture_pct + 1.5, 2), 2.0, 40.0),
        }
    )
    p90_req = req.model_copy(
        update={
            "wind_speed_kmh": clamp(r_fixed(req.wind_speed_kmh * 1.32, 2), 0.0, 100.0),
            "fuel_moisture_pct": clamp(r_fixed(req.fuel_moisture_pct - 1.5, 2), 2.0, 40.0),
        }
    )
    sim_p10 = simulate_spread(p10_req)
    sim_p50 = simulate_spread(req)
    sim_p90 = simulate_spread(p90_req)

    bands: list[UncertaintyBandPoint] = []
    for pt10, pt50, pt90 in zip(sim_p10.timeline, sim_p50.timeline, sim_p90.timeline):
        bands.append(
            UncertaintyBandPoint(
                minute=pt50.minute,
                p10_head_m=pt10.head_distance_uncontained_m,
                p50_head_m=pt50.head_distance_uncontained_m,
                p90_head_m=pt90.head_distance_uncontained_m,
                p10_area_ha=pt10.burned_area_uncontained_ha,
                p50_area_ha=pt50.burned_area_uncontained_ha,
                p90_area_ha=pt90.burned_area_uncontained_ha,
                p50_contained_area_ha=pt50.burned_area_contained_ha,
            )
        )

    digest = canonical_sha256(
        {
            "fuel": req.fuel_model_id,
            "p10_area": _fmt(sim_p10.final_area_uncontained_ha, 3),
            "p10_ros": _fmt(sim_p10.rate_of_spread_m_min, 4),
            "p50_area": _fmt(sim_p50.final_area_uncontained_ha, 3),
            "p50_ros": _fmt(sim_p50.rate_of_spread_m_min, 4),
            "p90_area": _fmt(sim_p90.final_area_uncontained_ha, 3),
            "p90_ros": _fmt(sim_p90.rate_of_spread_m_min, 4),
        }
    )

    return ForecastUncertaintyResponse(
        fuel_model_id=req.fuel_model_id,
        p10_ros_m_min=sim_p10.rate_of_spread_m_min,
        p50_ros_m_min=sim_p50.rate_of_spread_m_min,
        p90_ros_m_min=sim_p90.rate_of_spread_m_min,
        p10_final_area_ha=sim_p10.final_area_uncontained_ha,
        p50_final_area_ha=sim_p50.final_area_uncontained_ha,
        p90_final_area_ha=sim_p90.final_area_uncontained_ha,
        p50_contained_area_ha=sim_p50.final_area_contained_ha,
        bands=bands,
        sha256_digest=digest,
    )
