"""Core atmospheric circulation, Holland (1980) cyclone, Jensen Park (1983) wake, and 24h grid balancing physics."""

from __future__ import annotations

import hashlib
import math
from datetime import datetime, timezone
from typing import Literal

from app.models import (
    AtmosphereRequest,
    AtmosphereResponse,
    EnsembleDaySkill,
    ExportForecastRequest,
    ExportForecastResponse,
    GridBalanceRequest,
    GridBalanceResponse,
    HollandRadialPoint,
    HourlyDispatchPoint,
    TurbineState,
    WakeArrayRequest,
    WakeArrayResponse,
)

EARTH_OMEGA_RAD_S = 7.2921159e-5
EARTH_RADIUS_M = 6_371_000.0
BETZ_LIMIT = 16.0 / 27.0
SEA_LEVEL_DENSITY_KG_M3 = 1.225
TROPICAL_SURFACE_DENSITY_KG_M3 = 1.15
SCALE_HEIGHT_KM = 8.4
CUT_IN_SPEED_MS = 3.0
CUT_OUT_SPEED_MS = 25.0
CLIMATOLOGY_Z500_STD_M = 95.0
ASYMPTOTIC_RMSE_M = 115.0
SKILL_ACC_THRESHOLD = 0.60
ANNUAL_HOURS_AVAILABILITY = 8760.0 * 0.88
HOLLAND_RADII_KM = (0.0, 10.0, 20.0, 30.0, 40.0, 55.0, 75.0, 100.0, 140.0, 200.0, 280.0, 360.0)


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def circle_overlap_area(r1: float, r2: float, d: float) -> float:
    """Exact geometric intersection area of two circles of radii r1, r2 separated by d."""
    if d >= r1 + r2:
        return 0.0
    if d <= abs(r1 - r2):
        r_min = min(r1, r2)
        return math.pi * r_min * r_min
    cos1 = clamp((d * d + r1 * r1 - r2 * r2) / (2.0 * d * r1), -1.0, 1.0)
    cos2 = clamp((d * d + r2 * r2 - r1 * r1) / (2.0 * d * r2), -1.0, 1.0)
    term = max(0.0, (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2))
    return r1 * r1 * math.acos(cos1) + r2 * r2 * math.acos(cos2) - 0.5 * math.sqrt(term)


def holland_shape_parameter_b(pressure_deficit_hpa: float) -> float:
    """Empirical Holland (1980) shape parameter B bounded to physical [1.0, 2.4]."""
    return clamp(1.0 + 0.011 * max(0.0, pressure_deficit_hpa), 1.0, 2.4)


def holland_radial_wind_ms(
    radius_km: float,
    rmw_km: float,
    pressure_deficit_hpa: float,
    coriolis_f_rad_s: float,
    air_density_kg_m3: float = TROPICAL_SURFACE_DENSITY_KG_M3,
    holland_b: float | None = None,
) -> float:
    """Holland (1980) gradient wind radial profile V(r) for a tropical cyclone."""
    if radius_km <= 0.0 or rmw_km <= 0.0 or pressure_deficit_hpa <= 0.0:
        return 0.0
    b_val = holland_shape_parameter_b(pressure_deficit_hpa) if holland_b is None else clamp(holland_b, 1.0, 2.5)
    r_m = radius_km * 1000.0
    rm_m = rmw_km * 1000.0
    dp_pa = pressure_deficit_hpa * 100.0
    ratio_b = (rm_m / r_m) ** b_val
    cyclostrophic = (b_val * dp_pa / air_density_kg_m3) * ratio_b * math.exp(-ratio_b)
    coriolis_half = 0.5 * r_m * abs(coriolis_f_rad_s)
    return max(0.0, math.sqrt(cyclostrophic + coriolis_half * coriolis_half) - coriolis_half)


def holland_radial_pressure_hpa(
    radius_km: float,
    rmw_km: float,
    central_pressure_hpa: float,
    ambient_pressure_hpa: float,
    holland_b: float | None = None,
) -> float:
    """Holland (1980) axisymmetric sea-level pressure profile P(r)."""
    deficit = max(0.0, ambient_pressure_hpa - central_pressure_hpa)
    if deficit <= 0.0 or radius_km <= 0.0 or rmw_km <= 0.0:
        return central_pressure_hpa
    b_val = holland_shape_parameter_b(deficit) if holland_b is None else clamp(holland_b, 1.0, 2.5)
    return central_pressure_hpa + deficit * math.exp(-((rmw_km / radius_km) ** b_val))


def jensen_single_wake_velocity(
    v0: float,
    ct: float,
    wake_decay_k: float,
    distance_x_m: float,
    rotor_diameter_m: float,
) -> float:
    """Classic Jensen Park (1983) centerline wake velocity at downstream distance x."""
    ct_safe = clamp(ct, 0.0, 0.999)
    deficit = (1.0 - math.sqrt(1.0 - ct_safe)) / ((1.0 + 2.0 * wake_decay_k * distance_x_m / rotor_diameter_m) ** 2)
    return v0 * (1.0 - deficit)


def betz_capped_turbine_power_mw(
    velocity_ms: float,
    air_density_kg_m3: float,
    rotor_diameter_m: float,
    power_coeff_cp: float,
    rated_power_mw: float,
    yaw_angle_deg: float = 0.0,
) -> float:
    """Betz-capped cubic turbine power curve P = 0.5 * rho * A * Cp * v^3 * cos^1.88(yaw)."""
    if velocity_ms < CUT_IN_SPEED_MS or velocity_ms > CUT_OUT_SPEED_MS:
        return 0.0
    cp_eff = min(power_coeff_cp, BETZ_LIMIT)
    radius = rotor_diameter_m / 2.0
    area = math.pi * radius * radius
    yaw_factor = math.cos(math.radians(yaw_angle_deg)) ** 1.88
    raw_mw = 0.5 * air_density_kg_m3 * area * cp_eff * (velocity_ms**3) * yaw_factor / 1_000_000.0
    return min(rated_power_mw, max(0.0, raw_mw))


def _interpolate_skillful_days(points: list[tuple[int, float]]) -> float:
    """Compute linearly interpolated lead day where ACC drops below 0.60."""
    if not points:
        return 0.0
    if points[0][1] < SKILL_ACC_THRESHOLD:
        return 0.0
    for idx in range(len(points) - 1):
        d1, acc1 = points[idx]
        d2, acc2 = points[idx + 1]
        if acc1 >= SKILL_ACC_THRESHOLD and acc2 < SKILL_ACC_THRESHOLD:
            denom = max(1e-9, acc1 - acc2)
            frac = (acc1 - SKILL_ACC_THRESHOLD) / denom
            return round(d1 + frac * (d2 - d1), 2)
    last_day, last_acc = points[-1]
    prev_day, prev_acc = points[-2]
    slope = max(0.01, prev_acc - last_acc)
    extra = min(3.5, (last_acc - SKILL_ACC_THRESHOLD) / slope)
    return round(last_day + extra, 2)


def _classify_cyclone(peak_wind_ms: float) -> str:
    if peak_wind_ms < 17.5:
        return "TROPICAL_DEPRESSION"
    if peak_wind_ms < 32.9:
        return "TROPICAL_STORM"
    if peak_wind_ms < 42.7:
        return "CAT_1_CYCLONE"
    if peak_wind_ms < 49.4:
        return "CAT_2_CYCLONE"
    if peak_wind_ms < 58.1:
        return "CAT_3_MAJOR"
    if peak_wind_ms < 70.0:
        return "CAT_4_SUPER"
    return "CAT_5_EXTREME"


def simulate_atmosphere(req: AtmosphereRequest) -> AtmosphereResponse:
    """Solve Coriolis geostrophic wind, Rossby wave dispersion, Holland cyclone profile, and 10-day skill."""
    lat_rad = math.radians(req.latitude_deg)
    rho = SEA_LEVEL_DENSITY_KG_M3 * math.exp(-req.altitude_km / SCALE_HEIGHT_KM)

    f_signed = 2.0 * EARTH_OMEGA_RAD_S * math.sin(lat_rad)
    f_floor = 2.0 * EARTH_OMEGA_RAD_S * math.sin(math.radians(5.0))
    f_eff = max(abs(f_signed), f_floor)
    coriolis_deflection: Literal["RIGHT_NORTHERN", "LEFT_SOUTHERN"] = (
        "RIGHT_NORTHERN" if req.latitude_deg >= 0.0 else "LEFT_SOUTHERN"
    )

    pressure_grad_pa_m = req.pressure_gradient_hpa_per_100km * 1e-3
    geostrophic_wind_ms = pressure_grad_pa_m / (rho * f_eff)
    geostrophic_wind_kmh = geostrophic_wind_ms * 3.6

    cos_lat = max(math.cos(lat_rad), 0.15)
    rossby_beta = (2.0 * EARTH_OMEGA_RAD_S * math.cos(lat_rad)) / EARTH_RADIUS_M
    zonal_k = req.rossby_wavenumber / (EARTH_RADIUS_M * cos_lat)
    meridional_l = (req.meridional_wavenumber * math.pi) / 3_500_000.0
    k2_l2 = zonal_k * zonal_k + meridional_l * meridional_l

    rossby_phase_speed = req.jet_base_speed_ms - (rossby_beta / k2_l2)
    rossby_wavelength_km = (2.0 * math.pi / zonal_k) / 1000.0

    cyclone_deficit = max(0.0, req.ambient_pressure_hpa - req.cyclone_central_pressure_hpa)
    cyclone_peak_wind_ms = 3.92 * (cyclone_deficit**0.644) if cyclone_deficit > 0.0 else 0.0
    cyclone_peak_wind_kmh = cyclone_peak_wind_ms * 3.6
    cyclone_rmw_km = max(18.0, 58.0 - 0.35 * cyclone_deficit)
    cyclone_category = _classify_cyclone(cyclone_peak_wind_ms)

    holland_b = holland_shape_parameter_b(cyclone_deficit)
    holland_peak_wind_ms = holland_radial_wind_ms(
        radius_km=cyclone_rmw_km,
        rmw_km=cyclone_rmw_km,
        pressure_deficit_hpa=cyclone_deficit,
        coriolis_f_rad_s=f_eff,
        air_density_kg_m3=TROPICAL_SURFACE_DENSITY_KG_M3,
        holland_b=holland_b,
    )
    cyclone_radial_profile = [
        HollandRadialPoint(
            radius_km=round(r_km, 1),
            wind_ms=round(
                holland_radial_wind_ms(
                    radius_km=r_km,
                    rmw_km=cyclone_rmw_km,
                    pressure_deficit_hpa=cyclone_deficit,
                    coriolis_f_rad_s=f_eff,
                    air_density_kg_m3=TROPICAL_SURFACE_DENSITY_KG_M3,
                    holland_b=holland_b,
                ),
                2,
            ),
            pressure_hpa=round(
                holland_radial_pressure_hpa(
                    radius_km=r_km,
                    rmw_km=cyclone_rmw_km,
                    central_pressure_hpa=req.cyclone_central_pressure_hpa,
                    ambient_pressure_hpa=req.ambient_pressure_hpa,
                    holland_b=holland_b,
                ),
                2,
            ),
        )
        for r_km in HOLLAND_RADII_KM
    ]

    meander_amp_deg = 10.0 * ((5.0 / req.rossby_wavenumber) ** 0.6) * (1.0 + 0.0015 * cyclone_deficit)
    meander_amp_m = meander_amp_deg * 111_120.0
    jetstream_curvature_e6 = meander_amp_m * zonal_k * zonal_k * 1e6

    synoptic_regime: Literal[
        "BLOCKING_OMEGA",
        "RETROGRADING_TROUGH",
        "ZONAL_JET_SURGE",
        "PROGRESSIVE_ROSSBY",
    ]
    if abs(rossby_phase_speed) < 4.0:
        synoptic_regime = "BLOCKING_OMEGA"
    elif rossby_phase_speed < 0.0:
        synoptic_regime = "RETROGRADING_TROUGH"
    elif geostrophic_wind_ms > 65.0:
        synoptic_regime = "ZONAL_JET_SURGE"
    else:
        synoptic_regime = "PROGRESSIVE_ROSSBY"

    alpha_syn = 1.0 + 0.035 * (req.rossby_wavenumber - 5) + 0.002 * max(0.0, cyclone_deficit - 30.0)
    gamma_ens = clamp(1.0 - 0.06 * math.log(req.ensemble_members / 20.0), 0.84, 1.08)

    ensemble_skill: list[EnsembleDaySkill] = []
    nwp_acc_pts: list[tuple[int, float]] = []
    ai_acc_pts: list[tuple[int, float]] = []
    day5_nwp_rmse = 1.0
    day5_ai_rmse = 1.0

    for day in range(1, 11):
        nwp_rmse = ASYMPTOTIC_RMSE_M * (1.0 - math.exp(-0.088 * alpha_syn * gamma_ens * (day**1.32))) + 3.2
        ai_rmse = ASYMPTOTIC_RMSE_M * (1.0 - math.exp(-0.069 * alpha_syn * gamma_ens * (day**1.28))) + 2.4

        nwp_acc = clamp(1.0 - 0.5 * ((nwp_rmse / CLIMATOLOGY_Z500_STD_M) ** 2), 0.05, 0.998)
        ai_acc = clamp(1.0 - 0.5 * ((ai_rmse / CLIMATOLOGY_Z500_STD_M) ** 2), 0.05, 0.998)
        ai_spread = ai_rmse * (0.72 + 0.14 / math.sqrt(req.ensemble_members / 10.0))

        nwp_acc_pts.append((day, nwp_acc))
        ai_acc_pts.append((day, ai_acc))

        if day == 5:
            day5_nwp_rmse = nwp_rmse
            day5_ai_rmse = ai_rmse

        ensemble_skill.append(
            EnsembleDaySkill(
                lead_day=day,
                nwp_rmse_m=round(nwp_rmse, 2),
                ai_rmse_m=round(ai_rmse, 2),
                nwp_acc=round(nwp_acc, 4),
                ai_acc=round(ai_acc, 4),
                nwp_crps_m=round(nwp_rmse * 0.56, 2),
                ai_crps_m=round(ai_rmse * 0.54, 2),
                acc_gain=round(ai_acc - nwp_acc, 4),
                ai_spread_m=round(ai_spread, 2),
            )
        )

    nwp_skillful_days = _interpolate_skillful_days(nwp_acc_pts)
    ai_skillful_days = _interpolate_skillful_days(ai_acc_pts)
    skill_horizon_gain_days = round(ai_skillful_days - nwp_skillful_days, 2)
    day5_rmse_reduction_pct = round(((day5_nwp_rmse - day5_ai_rmse) / day5_nwp_rmse) * 100.0, 2)

    return AtmosphereResponse(
        latitude_deg=round(req.latitude_deg, 2),
        air_density_kg_m3=round(rho, 4),
        coriolis_f_rad_s=round(f_signed, 10),
        coriolis_deflection=coriolis_deflection,
        geostrophic_wind_ms=round(geostrophic_wind_ms, 2),
        geostrophic_wind_kmh=round(geostrophic_wind_kmh, 2),
        rossby_beta_m_s=float(f"{rossby_beta:.4e}"),
        rossby_wavelength_km=round(rossby_wavelength_km, 1),
        rossby_phase_speed_ms=round(rossby_phase_speed, 2),
        jetstream_curvature_e6=round(jetstream_curvature_e6, 3),
        synoptic_regime=synoptic_regime,
        cyclone_pressure_deficit_hpa=round(cyclone_deficit, 2),
        cyclone_peak_wind_ms=round(cyclone_peak_wind_ms, 2),
        cyclone_peak_wind_kmh=round(cyclone_peak_wind_kmh, 2),
        cyclone_rmw_km=round(cyclone_rmw_km, 1),
        cyclone_category=cyclone_category,
        holland_b=round(holland_b, 4),
        holland_peak_wind_ms=round(holland_peak_wind_ms, 2),
        cyclone_radial_profile=cyclone_radial_profile,
        ensemble_skill=ensemble_skill,
        nwp_skillful_days=nwp_skillful_days,
        ai_skillful_days=ai_skillful_days,
        skill_horizon_gain_days=skill_horizon_gain_days,
        day5_rmse_reduction_pct=day5_rmse_reduction_pct,
    )


def _solve_array_configuration(
    req: WakeArrayRequest,
    layout: Literal["aligned", "staggered"],
    yaw_enabled: bool,
) -> tuple[float, list[TurbineState]]:
    """Solve Jensen Park (1983) + Katic (1986) RSS wake + Jimenez yaw deflection."""
    d_m = req.rotor_diameter_m
    r0 = d_m / 2.0
    rotor_area = math.pi * r0 * r0
    wind_rad = math.radians(req.wind_direction_deg)
    cos_w = math.cos(wind_rad)
    sin_w = math.sin(wind_rad)
    cone_len_m = req.streamwise_spacing_d * d_m * 0.92

    coords: list[tuple[int, int, float, float, float, float, float]] = []
    for r in range(req.rows):
        for c in range(req.cols):
            x_raw = r * req.streamwise_spacing_d * d_m
            stagger_shift = 0.5 * req.crosswind_spacing_d * d_m if (layout == "staggered" and r % 2 == 1) else 0.0
            y_raw = c * req.crosswind_spacing_d * d_m + stagger_shift
            xr = x_raw * cos_w + y_raw * sin_w
            yr = -x_raw * sin_w + y_raw * cos_w
            yaw_deg = (
                req.yaw_angle_deg * (1.0 - 0.15 * r / max(1, req.rows - 1))
                if (yaw_enabled and r < req.rows - 1)
                else 0.0
            )
            coords.append((r, c, x_raw, y_raw, xr, yr, yaw_deg))

    turbines: list[TurbineState] = []
    total_power = 0.0

    for r_i, c_i, x_raw_i, y_raw_i, x_i, y_i, yaw_i in coords:
        sq_deficit = 0.0
        for _, _, _, _, x_j, y_j, yaw_j in coords:
            dx = x_i - x_j
            if dx <= 0.5 * d_m:
                continue
            yaw_rad = math.radians(yaw_j)
            ct_eff = req.thrust_coeff_ct * (math.cos(yaw_rad) ** 2)
            rw = r0 * (1.0 + 2.0 * req.wake_decay_k * dx / d_m)
            xi0 = 0.5 * (math.cos(yaw_rad) ** 2) * math.sin(yaw_rad) * req.thrust_coeff_ct
            dy_deflect = xi0 * dx / (1.0 + req.wake_decay_k * dx / d_m)
            d_lat = abs((y_j + dy_deflect) - y_i)
            overlap_frac = circle_overlap_area(rw, r0, d_lat) / rotor_area
            if overlap_frac <= 0.0:
                continue
            single_def = overlap_frac * (1.0 - math.sqrt(max(0.0, 1.0 - ct_eff))) / (
                (1.0 + 2.0 * req.wake_decay_k * dx / d_m) ** 2
            )
            sq_deficit += single_def * single_def

        total_deficit = min(0.75, math.sqrt(sq_deficit))
        inflow_ms = req.freestream_wind_ms * (1.0 - total_deficit)
        power_mw = betz_capped_turbine_power_mw(
            velocity_ms=inflow_ms,
            air_density_kg_m3=req.air_density_kg_m3,
            rotor_diameter_m=d_m,
            power_coeff_cp=req.power_coeff_cp,
            rated_power_mw=req.rated_power_mw,
            yaw_angle_deg=yaw_i,
        )
        total_power += power_mw

        yaw_i_rad = math.radians(yaw_i)
        xi0_i = 0.5 * (math.cos(yaw_i_rad) ** 2) * math.sin(yaw_i_rad) * req.thrust_coeff_ct
        cone_deflect_m = xi0_i * cone_len_m / (1.0 + req.wake_decay_k * cone_len_m / d_m)
        cone_end_r = r0 * (1.0 + 2.0 * req.wake_decay_k * cone_len_m / d_m)

        turbines.append(
            TurbineState(
                turbine_id=f"WTG-R{r_i + 1}C{c_i + 1}",
                row=r_i,
                col=c_i,
                x_m=round(x_raw_i, 1),
                y_m=round(y_raw_i, 1),
                yaw_deg=round(yaw_i, 2),
                inflow_ms=round(inflow_ms, 3),
                wake_deficit_pct=round(total_deficit * 100.0, 2),
                power_mw=round(power_mw, 3),
                wake_cone_end_radius_m=round(cone_end_r, 1),
                wake_deflection_m=round(cone_deflect_m, 1),
            )
        )

    return total_power, turbines


def simulate_wake_array(req: WakeArrayRequest) -> WakeArrayResponse:
    """Compute offshore turbine array power, Jensen wake losses, and yaw wake-steering AEP gain."""
    turbine_count = req.rows * req.cols
    installed_capacity_mw = turbine_count * req.rated_power_mw
    effective_cp = min(req.power_coeff_cp, BETZ_LIMIT)
    betz_capped = req.power_coeff_cp > BETZ_LIMIT

    single_unwaked_mw = betz_capped_turbine_power_mw(
        velocity_ms=req.freestream_wind_ms,
        air_density_kg_m3=req.air_density_kg_m3,
        rotor_diameter_m=req.rotor_diameter_m,
        power_coeff_cp=req.power_coeff_cp,
        rated_power_mw=req.rated_power_mw,
        yaw_angle_deg=0.0,
    )
    ideal_unwaked_power_mw = single_unwaked_mw * turbine_count

    baseline_aligned_mw, _ = _solve_array_configuration(req, "aligned", False)
    aligned_yaw_mw, _ = _solve_array_configuration(req, "aligned", True)
    staggered_yaw_mw, _ = _solve_array_configuration(req, "staggered", True)
    total_power_mw, turbines = _solve_array_configuration(req, req.layout, req.yaw_steering_enabled)

    wake_loss_pct = (
        ((ideal_unwaked_power_mw - total_power_mw) / ideal_unwaked_power_mw) * 100.0
        if ideal_unwaked_power_mw > 1e-6
        else 0.0
    )
    yaw_steering_aep_gain_pct = (
        ((aligned_yaw_mw - baseline_aligned_mw) / baseline_aligned_mw) * 100.0
        if baseline_aligned_mw > 1e-6
        else 0.0
    )
    total_gain_vs_aligned_pct = (
        ((total_power_mw - baseline_aligned_mw) / baseline_aligned_mw) * 100.0
        if baseline_aligned_mw > 1e-6
        else 0.0
    )
    staggered_bonus_gain_pct = (
        ((staggered_yaw_mw - aligned_yaw_mw) / aligned_yaw_mw) * 100.0
        if aligned_yaw_mw > 1e-6
        else 0.0
    )

    annual_energy_gwh = (total_power_mw * ANNUAL_HOURS_AVAILABILITY) / 1000.0
    baseline_aep_gwh = (baseline_aligned_mw * ANNUAL_HOURS_AVAILABILITY) / 1000.0
    aep_gain_gwh = annual_energy_gwh - baseline_aep_gwh
    capacity_factor_pct = (total_power_mw / installed_capacity_mw) * 100.0 if installed_capacity_mw > 0 else 0.0

    inflows = [t.inflow_ms for t in turbines]
    deficits = [t.wake_deficit_pct for t in turbines]

    return WakeArrayResponse(
        layout=req.layout,
        yaw_steering_enabled=req.yaw_steering_enabled,
        turbine_count=turbine_count,
        installed_capacity_mw=round(installed_capacity_mw, 2),
        total_power_mw=round(total_power_mw, 2),
        baseline_aligned_power_mw=round(baseline_aligned_mw, 2),
        aligned_yaw_steered_power_mw=round(aligned_yaw_mw, 2),
        staggered_yaw_steered_power_mw=round(staggered_yaw_mw, 2),
        ideal_unwaked_power_mw=round(ideal_unwaked_power_mw, 2),
        wake_loss_pct=round(wake_loss_pct, 2),
        yaw_steering_aep_gain_pct=round(yaw_steering_aep_gain_pct, 2),
        total_gain_vs_aligned_pct=round(total_gain_vs_aligned_pct, 2),
        staggered_bonus_gain_pct=round(staggered_bonus_gain_pct, 2),
        annual_energy_gwh=round(annual_energy_gwh, 2),
        baseline_aep_gwh=round(baseline_aep_gwh, 2),
        aep_gain_gwh=round(aep_gain_gwh, 2),
        capacity_factor_pct=round(capacity_factor_pct, 2),
        avg_inflow_ms=round(sum(inflows) / len(inflows), 3),
        min_inflow_ms=round(min(inflows), 3),
        max_deficit_pct=round(max(deficits), 2),
        betz_limit=round(BETZ_LIMIT, 6),
        effective_cp=round(effective_cp, 6),
        betz_capped=betz_capped,
        turbines=turbines,
    )


def balance_grid(req: GridBalanceRequest) -> GridBalanceResponse:
    """Solve 24-hour multi-GW Offshore Wind + Solar PV + Hydro + LFP BESS grid balancing dispatch."""
    raw_demand = [
        0.62
        + 0.14 * math.exp(-(((h - 10.5) / 3.2) ** 2))
        + 0.28 * math.exp(-(((h - 19.0) / 3.0) ** 2))
        - 0.12 * math.exp(-(((h - 3.5) / 2.5) ** 2))
        for h in range(24)
    ]
    peak_raw = max(raw_demand)
    eta_one_way = math.sqrt(req.round_trip_efficiency)
    min_soc_gwh = (req.min_soc_pct / 100.0) * req.bess_energy_gwh
    max_soc_gwh = (req.max_soc_pct / 100.0) * req.bess_energy_gwh
    soc_gwh = clamp((req.initial_soc_pct / 100.0) * req.bess_energy_gwh, min_soc_gwh, max_soc_gwh)

    cloud_factor = 1.0 - 0.72 * ((req.cloud_cover_pct / 100.0) ** 1.15)
    wake_multiplier = 1.0 + req.wake_steering_boost_pct / 100.0

    hourly: list[HourlyDispatchPoint] = []
    total_demand = 0.0
    total_wind = 0.0
    total_solar = 0.0
    total_hydro = 0.0
    total_charged = 0.0
    total_discharged = 0.0
    total_curtailment = 0.0
    total_residual = 0.0
    max_freq_dev_mhz = 0.0
    max_bess_err_mwh = 0.0

    for h in range(24):
        prev_soc_gwh = soc_gwh
        demand_gw = req.peak_demand_gw * (raw_demand[h] / peak_raw)

        wind_mod = clamp(
            req.wind_capacity_factor
            * (1.0 + 0.14 * math.cos(2.0 * math.pi * (h - 21.0) / 24.0) - 0.08 * math.sin(2.0 * math.pi * (h - 11.0) / 24.0))
            * wake_multiplier,
            0.05,
            0.98,
        )
        wind_gw = req.wind_capacity_gw * wind_mod

        if 6 <= h <= 18:
            elev = math.sin(math.pi * (h - 6.0) / 12.0) ** 1.35
        else:
            elev = 0.0
        solar_gw = req.solar_capacity_gw * elev * cloud_factor * 0.88
        hydro_gw = req.hydro_capacity_gw * (0.68 + 0.24 * (raw_demand[h] / peak_raw)) if req.hydro_capacity_gw > 0.0 else 0.0

        net_bal = (wind_gw + solar_gw + hydro_gw) - demand_gw
        bess_charge = 0.0
        bess_discharge = 0.0
        curtailment = 0.0
        residual = 0.0

        if net_bal >= 0.0:
            headroom_grid = max(0.0, (max_soc_gwh - soc_gwh) / eta_one_way)
            bess_charge = min(net_bal, req.bess_power_gw, headroom_grid)
            soc_gwh = min(max_soc_gwh, soc_gwh + bess_charge * eta_one_way)
            curtailment = max(0.0, net_bal - bess_charge)
        else:
            deficit = -net_bal
            deliverable = max(0.0, (soc_gwh - min_soc_gwh) * eta_one_way)
            bess_discharge = min(deficit, req.bess_power_gw, deliverable)
            soc_gwh = max(min_soc_gwh, soc_gwh - bess_discharge / eta_one_way)
            residual = max(0.0, deficit - bess_discharge)

        # Exact BESS energy conservation residual in MWh (dt = 1.0 h)
        bess_err_mwh = abs(
            (soc_gwh - prev_soc_gwh) * 1000.0
            - (eta_one_way * bess_charge * 1000.0 - (bess_discharge * 1000.0) / eta_one_way)
        )
        max_bess_err_mwh = max(max_bess_err_mwh, bess_err_mwh)

        soc_pct = (soc_gwh / req.bess_energy_gwh) * 100.0
        freq_dev_hz = clamp(curtailment * 0.004 - residual * 0.014, -0.18, 0.18)
        freq_hz = 50.0 + freq_dev_hz
        max_freq_dev_mhz = max(max_freq_dev_mhz, abs(freq_dev_hz) * 1000.0)

        total_demand += demand_gw
        total_wind += wind_gw
        total_solar += solar_gw
        total_hydro += hydro_gw
        total_charged += bess_charge
        total_discharged += bess_discharge
        total_curtailment += curtailment
        total_residual += residual

        hourly.append(
            HourlyDispatchPoint(
                hour=h,
                demand_gw=round(demand_gw, 3),
                offshore_wind_gw=round(wind_gw, 3),
                solar_pv_gw=round(solar_gw, 3),
                hydro_gw=round(hydro_gw, 3),
                bess_charge_gw=round(bess_charge, 3),
                bess_discharge_gw=round(bess_discharge, 3),
                curtailment_gw=round(curtailment, 3),
                residual_firming_gw=round(residual, 3),
                soc_pct=round(soc_pct, 2),
                soc_mwh=round(soc_gwh * 1000.0, 4),
                bess_charge_mwh=round(bess_charge * 1000.0, 4),
                bess_discharge_mwh=round(bess_discharge * 1000.0, 4),
                bess_conservation_error_mwh=round(bess_err_mwh, 6),
                grid_frequency_hz=round(freq_hz, 4),
            )
        )

    clean_served = max(0.0, total_demand - total_residual)
    renewable_penetration_pct = (clean_served / total_demand) * 100.0 if total_demand > 0 else 0.0
    total_re_gen = total_wind + total_solar + total_hydro
    curtailment_rate_pct = (total_curtailment / total_re_gen) * 100.0 if total_re_gen > 1e-6 else 0.0
    bess_cycles = total_discharged / req.bess_energy_gwh
    avoided_co2_kt = clean_served * 0.42
    end_soc_pct = (soc_gwh / req.bess_energy_gwh) * 100.0

    grade: Literal["OPTIMAL_TIER_1", "STABLE_NOMINAL", "RESERVE_WATCH"]
    if renewable_penetration_pct >= 80.0 and max_freq_dev_mhz <= 80.0:
        grade = "OPTIMAL_TIER_1"
    elif renewable_penetration_pct >= 55.0 and max_freq_dev_mhz <= 140.0:
        grade = "STABLE_NOMINAL"
    else:
        grade = "RESERVE_WATCH"

    return GridBalanceResponse(
        hourly=hourly,
        total_demand_gwh=round(total_demand, 2),
        total_wind_gwh=round(total_wind, 2),
        total_solar_gwh=round(total_solar, 2),
        total_hydro_gwh=round(total_hydro, 2),
        total_bess_charged_gwh=round(total_charged, 2),
        total_bess_discharged_gwh=round(total_discharged, 2),
        total_curtailment_gwh=round(total_curtailment, 2),
        total_residual_firming_gwh=round(total_residual, 2),
        renewable_penetration_pct=round(renewable_penetration_pct, 2),
        curtailment_rate_pct=round(curtailment_rate_pct, 2),
        bess_cycles=round(bess_cycles, 3),
        avoided_co2_kt=round(avoided_co2_kt, 2),
        end_soc_pct=round(end_soc_pct, 2),
        max_bess_conservation_error_mwh=round(max_bess_err_mwh, 6),
        max_frequency_deviation_mhz=round(max_freq_dev_mhz, 1),
        grid_stability_grade=grade,
    )


def compute_canonical_parity_digest(
    scenario_name: str,
    geostrophic_wind_ms: float,
    wake_total_power_mw: float,
    renewable_penetration_pct: float,
) -> str:
    """Cross-language canonical SHA-256 parity digest shared 1:1 with TypeScript Twin."""
    canonical = (
        f"helios-v4|{scenario_name}|"
        f"{geostrophic_wind_ms:.2f}|{wake_total_power_mw:.2f}|{renewable_penetration_pct:.2f}"
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def export_forecast(req: ExportForecastRequest) -> ExportForecastResponse:
    """Export CF-1.10 NetCDF-4 metadata header and RFC 7946 GeoJSON dispatch bundle."""
    atmo = simulate_atmosphere(req.atmosphere)
    wake = simulate_wake_array(req.wake_array)
    grid = balance_grid(req.grid_balance)

    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    cos_origin = max(0.15, math.cos(math.radians(req.origin_lat_deg)))

    features: list[dict[str, object]] = []

    for t in wake.turbines:
        lon = round(req.origin_lon_deg + t.x_m / (111_320.0 * cos_origin), 6)
        lat = round(req.origin_lat_deg + t.y_m / 110_540.0, 6)
        features.append(
            {
                "type": "Feature",
                "id": t.turbine_id,
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": {
                    "role": "offshore_turbine",
                    "turbine_id": t.turbine_id,
                    "row": t.row,
                    "col": t.col,
                    "yaw_deg": t.yaw_deg,
                    "inflow_ms": t.inflow_ms,
                    "wake_deficit_pct": t.wake_deficit_pct,
                    "power_mw": t.power_mw,
                },
            }
        )

    jet_coords: list[list[float]] = []
    amp_deg = 8.5 * ((5.0 / req.atmosphere.rossby_wavenumber) ** 0.5)
    for lon_step in range(-180, 181, 15):
        lat_jet = clamp(
            req.atmosphere.latitude_deg
            + amp_deg * math.sin(math.radians(lon_step * req.atmosphere.rossby_wavenumber)),
            -78.0,
            78.0,
        )
        jet_coords.append([float(lon_step), round(lat_jet, 3)])

    features.append(
        {
            "type": "Feature",
            "id": "JETSTREAM-CORE-250HPA",
            "geometry": {"type": "LineString", "coordinates": jet_coords},
            "properties": {
                "role": "planetary_jetstream",
                "geostrophic_wind_ms": atmo.geostrophic_wind_ms,
                "rossby_wavenumber": req.atmosphere.rossby_wavenumber,
                "rossby_phase_speed_ms": atmo.rossby_phase_speed_ms,
                "synoptic_regime": atmo.synoptic_regime,
            },
        }
    )

    cyclone_lat = round(clamp(req.atmosphere.latitude_deg * 0.52, -35.0, 35.0), 3)
    cyclone_lon = round(clamp(req.origin_lon_deg + 18.5, -175.0, 175.0), 3)
    features.append(
        {
            "type": "Feature",
            "id": "CYCLONE-VORTEX-EYE",
            "geometry": {"type": "Point", "coordinates": [cyclone_lon, cyclone_lat]},
            "properties": {
                "role": "cyclone_eye",
                "central_pressure_hpa": req.atmosphere.cyclone_central_pressure_hpa,
                "peak_wind_ms": atmo.cyclone_peak_wind_ms,
                "holland_peak_wind_ms": atmo.holland_peak_wind_ms,
                "rmw_km": atmo.cyclone_rmw_km,
                "category": atmo.cyclone_category,
            },
        }
    )

    features.append(
        {
            "type": "Feature",
            "id": "HVDC-BESS-HUB-01",
            "geometry": {
                "type": "Point",
                "coordinates": [round(req.origin_lon_deg - 0.12, 6), round(req.origin_lat_deg - 0.06, 6)],
            },
            "properties": {
                "role": "hvdc_bess_substation",
                "bess_power_gw": req.grid_balance.bess_power_gw,
                "bess_energy_gwh": req.grid_balance.bess_energy_gwh,
                "renewable_penetration_pct": grid.renewable_penetration_pct,
                "grid_stability_grade": grid.grid_stability_grade,
            },
        }
    )

    geojson = {
        "type": "FeatureCollection",
        "name": req.scenario_name,
        "features": features,
    }

    sha256_full = compute_canonical_parity_digest(
        req.scenario_name,
        atmo.geostrophic_wind_ms,
        wake.total_power_mw,
        grid.renewable_penetration_pct,
    )
    manifest_digest = sha256_full[:16]

    netcdf_metadata = {
        "format": "NETCDF4_CLASSIC",
        "conventions": "CF-1.10",
        "title": f"Helios Climate Grid v4.0 Planetary & Offshore Dispatch Dataset ({req.scenario_name})",
        "institution": "Helios Atmospheric Observatory & Renewable Grid Twin",
        "source": "helios-climate-grid-python v4.0.0",
        "sha256_manifest_digest": manifest_digest,
        "sha256_parity_digest": sha256_full,
        "dimensions": {
            "time": 24,
            "lead_day": 10,
            "turbine": wake.turbine_count,
            "plev": 4,
            "lon_jet": len(jet_coords),
        },
        "coordinate_levels_hpa": [1000, 850, 500, 250],
        "variables": {
            "geostrophic_wind": {
                "dimensions": ["plev"],
                "dtype": "float32",
                "units": "m s-1",
                "standard_name": "geostrophic_wind_speed",
                "value_250hpa": atmo.geostrophic_wind_ms,
            },
            "z500_acc_ai_ensemble": {
                "dimensions": ["lead_day"],
                "dtype": "float32",
                "units": "1",
                "standard_name": "anomaly_correlation_coefficient",
                "values": [d.ai_acc for d in atmo.ensemble_skill],
            },
            "turbine_effective_inflow": {
                "dimensions": ["turbine"],
                "dtype": "float32",
                "units": "m s-1",
                "standard_name": "wind_speed_at_hub_height",
                "mean_ms": wake.avg_inflow_ms,
            },
            "grid_renewable_dispatch": {
                "dimensions": ["time"],
                "dtype": "float32",
                "units": "GW",
                "standard_name": "electrical_power_output",
                "total_demand_gwh": grid.total_demand_gwh,
            },
        },
        "global_attributes": {
            "layout": wake.layout,
            "yaw_steering_enabled": wake.yaw_steering_enabled,
            "yaw_steering_aep_gain_pct": wake.yaw_steering_aep_gain_pct,
            "ai_skillful_days": atmo.ai_skillful_days,
            "renewable_penetration_pct": grid.renewable_penetration_pct,
            "max_bess_conservation_error_mwh": grid.max_bess_conservation_error_mwh,
        },
    }

    summary = {
        "geostrophic_wind_ms": atmo.geostrophic_wind_ms,
        "ai_skillful_days": atmo.ai_skillful_days,
        "skill_horizon_gain_days": atmo.skill_horizon_gain_days,
        "wake_total_power_mw": wake.total_power_mw,
        "yaw_steering_aep_gain_pct": wake.yaw_steering_aep_gain_pct,
        "renewable_penetration_pct": grid.renewable_penetration_pct,
        "avoided_co2_kt": grid.avoided_co2_kt,
        "feature_count": len(features),
        "sha256_parity_digest": sha256_full,
    }

    return ExportForecastResponse(
        schema_version="4.0.0",
        scenario_name=req.scenario_name,
        generated_at_utc=generated_at,
        netcdf_metadata=netcdf_metadata,
        geojson=geojson,
        summary=summary,
    )
