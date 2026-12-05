"""Core underwater acoustics, SOFAR ray tracing, Thorp sonar budget & AUV bathymetry engine.

All equations are deterministic and mirrored 1:1 in the TypeScript frontend twin.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from .models import (
    AuvSwathRequest,
    AuvSwathResponse,
    BathymetryStats,
    BeaconEvalRequest,
    BeaconEvalResponse,
    BeaconVerdict,
    BeamSounding,
    ExportBathymetryRequest,
    ExportBathymetryResponse,
    FrequencyTradeoffPoint,
    GeoTiffMetadata,
    MunkBenchmarkRequest,
    MunkBenchmarkResponse,
    MunkSample,
    OceanProvince,
    RayClass,
    RayPoint,
    RayTraceRequest,
    RayTraceResponse,
    ShadowZoneSummary,
    SitePreset,
    SnrRangePoint,
    SonarBudgetResult,
    SoundSpeedRequest,
    SoundSpeedResponse,
    SoundSpeedSample,
    SpreadingMode,
    SwathGeometryResult,
    TracedRay,
    TrackWaypoint,
)


@dataclass(frozen=True)
class ProvinceProfileConfig:
    surface_temp_c: float
    deep_temp_c: float
    surface_salinity_psu: float
    deep_salinity_psu: float
    halocline_dip_psu: float
    mixed_layer_depth_m: float
    thermocline_scale_m: float


PROVINCE_CONFIGS: dict[OceanProvince, ProvinceProfileConfig] = {
    "PACIFIC_TEMPERATE": ProvinceProfileConfig(
        surface_temp_c=22.0,
        deep_temp_c=1.6,
        surface_salinity_psu=34.8,
        deep_salinity_psu=34.7,
        halocline_dip_psu=0.45,
        mixed_layer_depth_m=85.0,
        thermocline_scale_m=360.0,
    ),
    "NORTH_ATLANTIC_DEEP": ProvinceProfileConfig(
        surface_temp_c=20.5,
        deep_temp_c=2.2,
        surface_salinity_psu=36.2,
        deep_salinity_psu=34.95,
        halocline_dip_psu=-0.35,  # Mediterranean intermediate salinity maximum
        mixed_layer_depth_m=110.0,
        thermocline_scale_m=470.0,
    ),
    "EQUATORIAL_TRENCH": ProvinceProfileConfig(
        surface_temp_c=28.4,
        deep_temp_c=1.5,
        surface_salinity_psu=35.0,
        deep_salinity_psu=34.68,
        halocline_dip_psu=0.30,
        mixed_layer_depth_m=60.0,
        thermocline_scale_m=275.0,
    ),
    "POLAR_ARCTIC_DUCT": ProvinceProfileConfig(
        surface_temp_c=-1.2,
        deep_temp_c=-0.4,
        surface_salinity_psu=32.4,
        deep_salinity_psu=34.9,
        halocline_dip_psu=0.0,
        mixed_layer_depth_m=45.0,
        thermocline_scale_m=220.0,
    ),
}

TRANSITION_WIDTH_M = 35.0


def resolve_province_config(
    province: OceanProvince,
    surface_temp_c: float | None = None,
    surface_salinity_psu: float | None = None,
    mixed_layer_depth_m: float | None = None,
    thermocline_scale_m: float | None = None,
) -> ProvinceProfileConfig:
    base = PROVINCE_CONFIGS[province]
    return ProvinceProfileConfig(
        surface_temp_c=base.surface_temp_c if surface_temp_c is None else surface_temp_c,
        deep_temp_c=base.deep_temp_c,
        surface_salinity_psu=(
            base.surface_salinity_psu if surface_salinity_psu is None else surface_salinity_psu
        ),
        deep_salinity_psu=base.deep_salinity_psu,
        halocline_dip_psu=base.halocline_dip_psu,
        mixed_layer_depth_m=(
            base.mixed_layer_depth_m if mixed_layer_depth_m is None else mixed_layer_depth_m
        ),
        thermocline_scale_m=(
            base.thermocline_scale_m if thermocline_scale_m is None else thermocline_scale_m
        ),
    )


def mackenzie_sound_speed(temp_c: float, salinity_psu: float, depth_m: float) -> float:
    """Mackenzie (1981) nine-term equation for sound speed in seawater (m/s)."""
    ds = salinity_psu - 35.0
    t = temp_c
    z = max(0.0, depth_m)
    return (
        1448.96
        + 4.591 * t
        - 5.304e-2 * (t * t)
        + 2.374e-4 * (t * t * t)
        + 1.340 * ds
        + 1.630e-2 * z
        + 1.675e-7 * (z * z)
        - 1.025e-2 * t * ds
        - 7.139e-13 * t * (z * z * z)
    )


def temperature_at_depth(depth_m: float, cfg: ProvinceProfileConfig) -> float:
    """Smooth C1 vertical temperature profile with isothermal mixed layer & exponential thermocline."""
    z = max(0.0, depth_m)
    ml = cfg.mixed_layer_depth_m
    w = TRANSITION_WIDTH_M
    u = z - ml
    z_eff = 0.5 * (u + math.hypot(u, w)) - 0.5 * (-ml + math.hypot(ml, w))
    z_eff = max(0.0, z_eff)
    return cfg.deep_temp_c + (cfg.surface_temp_c - cfg.deep_temp_c) * math.exp(
        -z_eff / cfg.thermocline_scale_m
    )


def salinity_at_depth(depth_m: float, cfg: ProvinceProfileConfig) -> float:
    """Smooth vertical salinity profile with intermediate water halocline feature."""
    z = max(0.0, depth_m)
    base = cfg.deep_salinity_psu + (cfg.surface_salinity_psu - cfg.deep_salinity_psu) * math.exp(
        -z / 320.0
    )
    mid_feature = cfg.halocline_dip_psu * math.exp(-(((z - 750.0) / 360.0) ** 2))
    return max(25.0, min(40.0, base - mid_feature))


def sound_speed_at_depth(depth_m: float, cfg: ProvinceProfileConfig) -> float:
    z = max(0.0, depth_m)
    t = temperature_at_depth(z, cfg)
    s = salinity_at_depth(z, cfg)
    return mackenzie_sound_speed(t, s, z)


def sound_speed_gradient(depth_m: float, cfg: ProvinceProfileConfig) -> float:
    """Vertical sound speed gradient dc/dz (1/s) via central finite difference."""
    h = 0.5
    z = max(0.0, depth_m)
    if z < h:
        return (sound_speed_at_depth(z + h, cfg) - sound_speed_at_depth(z, cfg)) / h
    return (sound_speed_at_depth(z + h, cfg) - sound_speed_at_depth(z - h, cfg)) / (2.0 * h)


def find_sofar_axis(cfg: ProvinceProfileConfig, max_depth_m: float) -> tuple[float, float]:
    """Locate the deep sound channel (SOFAR) axis depth & minimum sound speed."""
    best_z = 0.0
    best_c = sound_speed_at_depth(0.0, cfg)
    coarse_step = 20.0
    z = coarse_step
    while z <= max_depth_m + 1e-6:
        c = sound_speed_at_depth(z, cfg)
        if c < best_c:
            best_c = c
            best_z = z
        z += coarse_step

    # Refine to 1 m resolution around coarse minimum
    lo = max(0.0, best_z - coarse_step)
    hi = min(max_depth_m, best_z + coarse_step)
    rz = lo
    while rz <= hi + 1e-6:
        c = sound_speed_at_depth(rz, cfg)
        if c < best_c:
            best_c = c
            best_z = rz
        rz += 1.0
    return round(best_z, 2), round(best_c, 4)


def compute_sound_speed_profile(req: SoundSpeedRequest) -> SoundSpeedResponse:
    cfg = resolve_province_config(
        req.province,
        req.surface_temp_c,
        req.surface_salinity_psu,
        req.mixed_layer_depth_m,
        req.thermocline_scale_m,
    )
    samples: list[SoundSpeedSample] = []
    depth = 0.0
    while depth <= req.max_depth_m + 1e-6:
        z = min(depth, req.max_depth_m)
        t = temperature_at_depth(z, cfg)
        s = salinity_at_depth(z, cfg)
        c = mackenzie_sound_speed(t, s, z)
        grad = sound_speed_gradient(z, cfg)
        samples.append(
            SoundSpeedSample(
                depth_m=round(z, 2),
                temperature_c=round(t, 4),
                salinity_psu=round(s, 4),
                sound_speed_ms=round(c, 4),
                gradient_s_inv=round(grad, 6),
            )
        )
        depth += req.depth_step_m

    if samples[-1].depth_m < req.max_depth_m:
        z = req.max_depth_m
        t = temperature_at_depth(z, cfg)
        s = salinity_at_depth(z, cfg)
        samples.append(
            SoundSpeedSample(
                depth_m=round(z, 2),
                temperature_c=round(t, 4),
                salinity_psu=round(s, 4),
                sound_speed_ms=round(mackenzie_sound_speed(t, s, z), 4),
                gradient_s_inv=round(sound_speed_gradient(z, cfg), 6),
            )
        )

    sofar_depth, sofar_min = find_sofar_axis(cfg, req.max_depth_m)
    surface_speed = sound_speed_at_depth(0.0, cfg)
    bottom_speed = sound_speed_at_depth(req.max_depth_m, cfg)

    # Sonic layer depth: shallow local maximum of c(z) within upper 400m
    sld = 0.0
    sld_c = surface_speed
    for zi in range(5, min(int(req.max_depth_m), 400) + 1, 5):
        ci = sound_speed_at_depth(float(zi), cfg)
        if ci >= sld_c:
            sld_c = ci
            sld = float(zi)
        elif zi > cfg.mixed_layer_depth_m:
            break

    # Steepest negative gradient in thermocline
    min_grad = min(item.gradient_s_inv for item in samples)

    # Critical depth: depth below SOFAR axis where c(z) regains surface sound speed
    critical_depth: float | None = None
    if sofar_depth > 10.0 and bottom_speed >= surface_speed:
        lo_z = sofar_depth
        hi_z = req.max_depth_m
        for _ in range(40):
            mid = 0.5 * (lo_z + hi_z)
            if sound_speed_at_depth(mid, cfg) < surface_speed:
                lo_z = mid
            else:
                hi_z = mid
        critical_depth = round(0.5 * (lo_z + hi_z), 2)

    return SoundSpeedResponse(
        province=req.province,
        surface_speed_ms=round(surface_speed, 4),
        bottom_speed_ms=round(bottom_speed, 4),
        sofar_axis_depth_m=sofar_depth,
        sofar_min_speed_ms=sofar_min,
        sonic_layer_depth_m=round(sld, 2),
        thermocline_max_gradient_s_inv=round(min_grad, 6),
        critical_depth_m=critical_depth,
        samples=samples,
    )


def _ray_deriv(z: float, theta: float, cfg: ProvinceProfileConfig) -> tuple[float, float, float]:
    c = sound_speed_at_depth(z, cfg)
    dc_dz = sound_speed_gradient(z, cfg)
    cos_t = math.cos(theta)
    sin_t = math.sin(theta)
    dr_ds = cos_t
    dz_ds = sin_t
    dtheta_ds = -(cos_t / c) * dc_dz
    return dr_ds, dz_ds, dtheta_ds


def trace_single_ray(
    launch_angle_deg: float,
    source_depth_m: float,
    max_depth_m: float,
    max_range_km: float,
    step_m: float,
    cfg: ProvinceProfileConfig,
) -> TracedRay:
    """Trace a single acoustic ray using 4th-order Runge-Kutta obeying Snell's law."""
    theta = math.radians(launch_angle_deg)
    r = 0.0
    z = source_depth_m
    c0 = sound_speed_at_depth(z, cfg)
    snell_p0 = math.cos(theta) / c0

    max_range_m = max_range_km * 1000.0
    max_steps = int(max_range_m / step_m * 1.8) + 200
    target_points = 120
    stride = max(1, int((max_range_m / step_m) / target_points))

    points: list[RayPoint] = [RayPoint(range_km=0.0, depth_m=round(z, 2))]
    min_depth = z
    max_depth = z
    turning_points = 0
    surface_bounces = 0
    bottom_bounces = 0
    max_drift = 0.0
    travel_time = 0.0
    prev_sin = math.sin(theta)

    for step_idx in range(1, max_steps + 1):
        c_here = sound_speed_at_depth(z, cfg)
        k1_r, k1_z, k1_t = _ray_deriv(z, theta, cfg)
        k2_r, k2_z, k2_t = _ray_deriv(
            max(0.0, min(max_depth_m, z + 0.5 * step_m * k1_z)),
            theta + 0.5 * step_m * k1_t,
            cfg,
        )
        k3_r, k3_z, k3_t = _ray_deriv(
            max(0.0, min(max_depth_m, z + 0.5 * step_m * k2_z)),
            theta + 0.5 * step_m * k2_t,
            cfg,
        )
        k4_r, k4_z, k4_t = _ray_deriv(
            max(0.0, min(max_depth_m, z + step_m * k3_z)),
            theta + step_m * k3_t,
            cfg,
        )

        dr = (step_m / 6.0) * (k1_r + 2.0 * k2_r + 2.0 * k3_r + k4_r)
        dz = (step_m / 6.0) * (k1_z + 2.0 * k2_z + 2.0 * k3_z + k4_z)
        dt = (step_m / 6.0) * (k1_t + 2.0 * k2_t + 2.0 * k3_t + k4_t)

        r_next = r + dr
        z_next = z + dz
        theta_next = theta + dt
        bounced = False

        if z_next <= 0.0:
            z_next = -z_next
            theta_next = abs(theta_next)
            surface_bounces += 1
            bounced = True
        elif z_next >= max_depth_m:
            z_next = 2.0 * max_depth_m - z_next
            theta_next = -abs(theta_next)
            bottom_bounces += 1
            bounced = True

        z_next = max(0.0, min(max_depth_m, z_next))

        if r_next >= max_range_m:
            frac = (max_range_m - r) / max(dr, 1e-9)
            frac = max(0.0, min(1.0, frac))
            z_end = max(0.0, min(max_depth_m, z + frac * (z_next - z)))
            travel_time += (step_m * frac) / c_here
            min_depth = min(min_depth, z_end)
            max_depth = max(max_depth, z_end)
            points.append(RayPoint(range_km=round(max_range_km, 4), depth_m=round(z_end, 2)))
            break

        c_next = sound_speed_at_depth(z_next, cfg)
        travel_time += step_m / (0.5 * (c_here + c_next))

        if not bounced:
            cur_sin = math.sin(theta_next)
            if (prev_sin > 0.0 and cur_sin <= 0.0) or (prev_sin < 0.0 and cur_sin >= 0.0):
                turning_points += 1
            p_now = math.cos(theta_next) / c_next
            drift = abs(p_now - snell_p0)
            if drift > max_drift:
                max_drift = drift
            prev_sin = cur_sin
        else:
            prev_sin = math.sin(theta_next)

        r = r_next
        z = z_next
        theta = theta_next
        min_depth = min(min_depth, z)
        max_depth = max(max_depth, z)

        if step_idx % stride == 0 or bounced:
            points.append(RayPoint(range_km=round(r / 1000.0, 4), depth_m=round(z, 2)))

    if bottom_bounces > 0:
        ray_class: RayClass = "BOTTOM_BOUNCE"
    elif surface_bounces > 0 and max_depth <= max(cfg.mixed_layer_depth_m * 3.0, 350.0):
        ray_class = "SURFACE_DUCT"
    elif surface_bounces > 0 and (max_depth - min_depth) >= 1500.0:
        ray_class = "CONVERGENCE_ZONE"
    else:
        ray_class = "SOFAR_DUCTED"

    return TracedRay(
        launch_angle_deg=round(launch_angle_deg, 3),
        snell_parameter=round(snell_p0, 9),
        max_snell_drift=round(max_drift, 9),
        ray_class=ray_class,
        turning_points=turning_points,
        surface_bounces=surface_bounces,
        bottom_bounces=bottom_bounces,
        min_depth_m=round(min_depth, 2),
        max_depth_m=round(max_depth, 2),
        travel_time_s=round(travel_time, 4),
        points=points,
    )


def trace_acoustic_rays(req: RayTraceRequest) -> RayTraceResponse:
    cfg = resolve_province_config(
        req.province,
        req.surface_temp_c,
        req.surface_salinity_psu,
        req.mixed_layer_depth_m,
        req.thermocline_scale_m,
    )
    src_depth = min(req.source_depth_m, req.max_depth_m - 10.0)
    sofar_depth, sofar_min = find_sofar_axis(cfg, req.max_depth_m)
    src_speed = sound_speed_at_depth(src_depth, cfg)

    angles: list[float] = []
    if req.num_rays == 1:
        angles = [0.0]
    else:
        for i in range(req.num_rays):
            frac = -1.0 + 2.0 * i / (req.num_rays - 1)
            angles.append(frac * req.fan_half_angle_deg)

    rays = [
        trace_single_ray(
            launch_angle_deg=ang,
            source_depth_m=src_depth,
            max_depth_m=req.max_depth_m,
            max_range_km=req.max_range_km,
            step_m=req.step_m,
            cfg=cfg,
        )
        for ang in angles
    ]

    sofar_count = sum(1 for ray in rays if ray.ray_class == "SOFAR_DUCTED")
    bottom_count = sum(1 for ray in rays if ray.ray_class == "BOTTOM_BOUNCE")
    max_drift = max((ray.max_snell_drift for ray in rays), default=0.0)

    # Shadow zone coverage grid (20 range bins x 10 depth bins)
    cols = 20
    rows = 10
    hit_grid = [[False for _ in range(cols)] for _ in range(rows)]
    for ray in rays:
        for idx in range(len(ray.points) - 1):
            p0 = ray.points[idx]
            p1 = ray.points[idx + 1]
            # Sub-sample segment into 4 points for clean rasterization
            for sub in range(5):
                alpha = sub / 4.0
                rk = p0.range_km + alpha * (p1.range_km - p0.range_km)
                zm = p0.depth_m + alpha * (p1.depth_m - p0.depth_m)
                c_idx = min(cols - 1, max(0, int((rk / req.max_range_km) * cols)))
                r_idx = min(rows - 1, max(0, int((zm / req.max_depth_m) * rows)))
                hit_grid[r_idx][c_idx] = True

    # Evaluate upper 70% of ocean column (rows 0..6) and range columns 1..cols-1 for acoustic shadow
    eval_rows = 7
    empty_cells = 0
    total_eval = eval_rows * (cols - 1)
    shadow_cols: list[int] = []
    shadow_rows: list[int] = []

    for c_idx in range(1, cols):
        col_empty = 0
        for r_idx in range(eval_rows):
            if not hit_grid[r_idx][c_idx]:
                empty_cells += 1
                col_empty += 1
                shadow_rows.append(r_idx)
        if col_empty >= 3:
            shadow_cols.append(c_idx)

    shadow_fraction = empty_cells / max(1, total_eval)
    if shadow_cols and shadow_fraction >= 0.12:
        start_km = (min(shadow_cols) / cols) * req.max_range_km
        end_km = ((max(shadow_cols) + 1) / cols) * req.max_range_km
        d_min = (min(shadow_rows) / rows) * req.max_depth_m
        d_max = ((max(shadow_rows) + 1) / rows) * req.max_depth_m
        shadow = ShadowZoneSummary(
            detected=True,
            start_range_km=round(start_km, 2),
            end_range_km=round(end_km, 2),
            depth_band_min_m=round(d_min, 1),
            depth_band_max_m=round(d_max, 1),
            shadow_fraction=round(shadow_fraction, 4),
        )
    else:
        shadow = ShadowZoneSummary(
            detected=False,
            start_range_km=0.0,
            end_range_km=0.0,
            depth_band_min_m=0.0,
            depth_band_max_m=0.0,
            shadow_fraction=round(shadow_fraction, 4),
        )

    return RayTraceResponse(
        province=req.province,
        source_depth_m=round(src_depth, 2),
        source_sound_speed_ms=round(src_speed, 4),
        sofar_axis_depth_m=sofar_depth,
        sofar_min_speed_ms=sofar_min,
        sofar_trapped_count=sofar_count,
        sofar_trapped_ratio=round(sofar_count / max(1, len(rays)), 4),
        bottom_bounce_count=bottom_count,
        max_snell_invariant_drift=round(max_drift, 9),
        shadow_zone=shadow,
        rays=rays,
    )


def thorp_absorption_db_per_km(frequency_khz: float) -> float:
    """Thorp (1967) empirical seawater acoustic absorption alpha(f) in dB/km."""
    f = max(0.1, frequency_khz)
    f2 = f * f
    return (
        (0.11 * f2) / (1.0 + f2)
        + (44.0 * f2) / (4100.0 + f2)
        + 2.75e-4 * f2
        + 0.003
    )


def wenz_ambient_noise_spectral_db(frequency_khz: float, sea_state: int) -> float:
    """Wenz/Knudsen + thermal ambient noise spectral level (dB re 1 uPa^2/Hz)."""
    f = max(0.1, frequency_khz)
    wind_db = 44.5 + 3.2 * sea_state - 17.0 * math.log10(f)
    thermal_db = -15.0 + 20.0 * math.log10(f)
    return 10.0 * math.log10((10.0 ** (wind_db / 10.0)) + (10.0 ** (thermal_db / 10.0)))


def transmission_loss_db(
    range_m: float,
    frequency_khz: float,
    spreading_mode: SpreadingMode = "SPHERICAL",
    transition_range_m: float = 250.0,
) -> float:
    """One-way acoustic transmission loss TL(r, f) in dB."""
    r = max(1.0, range_m)
    alpha = thorp_absorption_db_per_km(frequency_khz)
    if spreading_mode == "DUCTED" and r > transition_range_m:
        geom_loss = 20.0 * math.log10(transition_range_m) + 10.0 * math.log10(
            r / transition_range_m
        )
    else:
        geom_loss = 20.0 * math.log10(r)
    return geom_loss + alpha * (r / 1000.0)


def solve_max_detection_range_m(
    frequency_khz: float,
    source_level_db: float,
    target_strength_db: float,
    noise_minus_di_db: float,
    detection_threshold_db: float,
    spreading_mode: SpreadingMode,
) -> float:
    """Solve active sonar equation SL - 2*TL(r, f) + TS - (NL - DI) = DT for max range r."""
    allowable_two_way_tl = (
        source_level_db + target_strength_db - noise_minus_di_db - detection_threshold_db
    )
    if allowable_two_way_tl <= 0.0:
        return 1.0

    def se_at(r: float) -> float:
        tl = transmission_loss_db(r, frequency_khz, spreading_mode)
        return allowable_two_way_tl - 2.0 * tl

    if se_at(1.0) <= 0.0:
        return 1.0

    hi = 50000.0
    if se_at(hi) >= 0.0:
        return hi

    lo = 1.0
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        if se_at(mid) >= 0.0:
            lo = mid
        else:
            hi = mid
    return round(0.5 * (lo + hi), 2)


def seabed_depth_m(x_m: float, y_m: float, site_preset: SitePreset) -> float:
    """Deterministic analytical deep-sea trench & hydrothermal seamount bathymetry (meters)."""
    if site_preset == "MARIANA_HYDROTHERMAL":
        base = 3260.0
        trench_center_x = -175.0 + 68.0 * math.sin(y_m / 220.0)
        trench = 580.0 * math.exp(-(((x_m - trench_center_x) / 145.0) ** 2))
        seamount = -760.0 * math.exp(
            -(((x_m - 205.0) / 175.0) ** 2 + ((y_m + 35.0) / 195.0) ** 2)
        )
        vent_knoll = -360.0 * math.exp(
            -(((x_m - 125.0) / 115.0) ** 2 + ((y_m - 245.0) / 120.0) ** 2)
        )
        ripples = (
            38.0 * math.sin(x_m / 88.0 + y_m / 135.0)
            + 20.0 * math.cos(x_m / 54.0 - y_m / 72.0)
        )
        return base + trench + seamount + vent_knoll + ripples

    if site_preset == "MID_ATLANTIC_RIDGE":
        base = 2880.0
        rift_x = 30.0 * math.sin(y_m / 260.0)
        rift_valley = 510.0 * math.exp(-(((x_m - rift_x) / 115.0) ** 2))
        west_ridge = -540.0 * math.exp(-(((x_m - (rift_x - 245.0)) / 135.0) ** 2))
        east_ridge = -510.0 * math.exp(-(((x_m - (rift_x + 245.0)) / 140.0) ** 2))
        fracture = 120.0 * math.exp(-(((y_m - 120.0) / 110.0) ** 2)) * math.sin(x_m / 180.0)
        ripples = 28.0 * math.cos(x_m / 65.0) * math.sin(y_m / 90.0)
        return base + rift_valley + west_ridge + east_ridge + fracture + ripples

    # SUBMARINE_CANYON
    base = 2650.0 + 0.32 * y_m
    canyon_x = 135.0 * math.sin(y_m / 240.0)
    canyon = 540.0 * math.exp(-(((x_m - canyon_x) / 125.0) ** 2))
    levee_left = -210.0 * math.exp(-(((x_m - (canyon_x - 210.0)) / 110.0) ** 2))
    levee_right = -190.0 * math.exp(-(((x_m - (canyon_x + 210.0)) / 110.0) ** 2))
    ripples = 24.0 * math.sin(x_m / 70.0 - y_m / 95.0)
    return base + canyon + levee_left + levee_right + ripples


def compute_auv_swath_and_budget(req: AuvSwathRequest) -> AuvSwathResponse:
    """Compute active sonar budget (Thorp + Urick) and multibeam AUV swath survey metrics."""
    alpha = thorp_absorption_db_per_km(req.frequency_khz)
    n0 = wenz_ambient_noise_spectral_db(req.frequency_khz, req.sea_state)
    nl = n0 + 10.0 * math.log10(req.bandwidth_hz)
    noise_minus_di = nl - req.directivity_index_db

    tl_target = transmission_loss_db(
        req.target_range_m, req.frequency_khz, req.spreading_mode
    )
    el_target = req.source_level_db - 2.0 * tl_target + req.target_strength_db
    snr_target = el_target - noise_minus_di
    se_target = snr_target - req.detection_threshold_db

    max_det_range = solve_max_detection_range_m(
        frequency_khz=req.frequency_khz,
        source_level_db=req.source_level_db,
        target_strength_db=req.target_strength_db,
        noise_minus_di_db=noise_minus_di,
        detection_threshold_db=req.detection_threshold_db,
        spreading_mode=req.spreading_mode,
    )

    curve_max_r = max(req.target_range_m * 1.45, max_det_range * 1.3, 800.0)
    curve_max_r = min(curve_max_r, 15000.0)
    snr_curve: list[SnrRangePoint] = []
    curve_steps = 36
    for i in range(curve_steps + 1):
        r_m = 40.0 + (curve_max_r - 40.0) * (i / curve_steps)
        tl = transmission_loss_db(r_m, req.frequency_khz, req.spreading_mode)
        el = req.source_level_db - 2.0 * tl + req.target_strength_db
        snr = el - noise_minus_di
        se = snr - req.detection_threshold_db
        snr_curve.append(
            SnrRangePoint(
                range_m=round(r_m, 2),
                transmission_loss_db=round(tl, 3),
                echo_level_db=round(el, 3),
                snr_db=round(snr, 3),
                signal_excess_db=round(se, 3),
            )
        )

    sweep_freqs = [12.0, 20.0, 35.0, 50.0, 75.0, 100.0, 150.0, 200.0, 300.0, 400.0]
    freq_tradeoff: list[FrequencyTradeoffPoint] = []
    for fk in sweep_freqs:
        a_f = thorp_absorption_db_per_km(fk)
        n0_f = wenz_ambient_noise_spectral_db(fk, req.sea_state)
        nl_f = n0_f + 10.0 * math.log10(req.bandwidth_hz)
        max_r_f = solve_max_detection_range_m(
            frequency_khz=fk,
            source_level_db=req.source_level_db,
            target_strength_db=req.target_strength_db,
            noise_minus_di_db=nl_f - req.directivity_index_db,
            detection_threshold_db=req.detection_threshold_db,
            spreading_mode=req.spreading_mode,
        )
        freq_tradeoff.append(
            FrequencyTradeoffPoint(
                frequency_khz=fk,
                absorption_db_per_km=round(a_f, 4),
                ambient_noise_db=round(nl_f, 3),
                max_detection_range_m=max_r_f,
            )
        )

    sonar_budget = SonarBudgetResult(
        frequency_khz=req.frequency_khz,
        absorption_db_per_km=round(alpha, 4),
        ambient_noise_spectral_db=round(n0, 3),
        ambient_noise_level_db=round(nl, 3),
        noise_minus_di_db=round(noise_minus_di, 3),
        target_range_m=req.target_range_m,
        transmission_loss_db=round(tl_target, 3),
        echo_level_db=round(el_target, 3),
        snr_db=round(snr_target, 3),
        signal_excess_db=round(se_target, 3),
        detected=se_target >= 0.0,
        max_detection_range_m=max_det_range,
        snr_curve=snr_curve,
        frequency_tradeoff=freq_tradeoff,
    )

    # Multibeam AUV Swath Geometry
    half_swath_rad = math.radians(req.swath_angle_deg * 0.5)
    swath_width_m = 2.0 * req.auv_altitude_m * math.tan(half_swath_rad)
    swath_ratio = 2.0 * math.tan(half_swath_rad)
    outer_slant_m = req.auv_altitude_m / math.cos(half_swath_rad)
    outer_grazing_deg = 90.0 - req.swath_angle_deg * 0.5

    psi_across_rad = math.radians(req.beamwidth_across_deg)
    psi_along_rad = math.radians(req.beamwidth_along_deg)
    nadir_fp_across = 2.0 * req.auv_altitude_m * math.tan(0.5 * psi_across_rad)
    outer_fp_across = (req.auv_altitude_m * psi_across_rad) / (math.cos(half_swath_rad) ** 2)
    nadir_fp_along = 2.0 * req.auv_altitude_m * math.tan(0.5 * psi_along_rad)

    max_ping_rate_hz = req.local_sound_speed_ms / (2.0 * outer_slant_m * 1.15)
    along_ping_spacing_m = req.auv_speed_ms / max(0.05, max_ping_rate_hz)

    effective_swath_m = swath_width_m * (1.0 - req.overlap_pct / 100.0)
    area_coverage_km2_hr = (effective_swath_m * req.auv_speed_ms * 3600.0) / 1.0e6

    # Hydrodynamic drag propulsion power P_prop = k * v^3 + hotel electronics load
    hotel_load_w = 340.0
    propulsion_w = 115.0 * (req.auv_speed_ms ** 3)
    total_power_kw = (hotel_load_w + propulsion_w) / 1000.0
    endurance_hours = req.battery_kwh / total_power_kw
    max_survey_area_km2 = area_coverage_km2_hr * endurance_hours

    nadir_depth = seabed_depth_m(0.0, req.auv_y_m, req.site_preset)
    auv_depth = max(10.0, nadir_depth - req.auv_altitude_m)

    # Sample 33 representative beams across the swath fan for cross-track profile
    sample_beams = 33
    beams: list[BeamSounding] = []
    for i in range(sample_beams):
        frac = -1.0 + 2.0 * i / (sample_beams - 1)
        beam_deg = frac * (req.swath_angle_deg * 0.5)
        beam_rad = math.radians(beam_deg)
        across_m = req.auv_altitude_m * math.tan(beam_rad)
        depth_at_beam = seabed_depth_m(across_m, req.auv_y_m, req.site_preset)
        dz = max(5.0, depth_at_beam - auv_depth)
        slant_m = math.hypot(across_m, dz)
        fp_m = (dz * psi_across_rad) / max(0.08, math.cos(beam_rad) ** 2)
        tl_beam = transmission_loss_db(slant_m, req.frequency_khz, "SPHERICAL")
        # Lambertian + specular nadir backscatter model (dB)
        grazing_rad = max(0.08, (math.pi * 0.5) - abs(beam_rad))
        backscatter_db = -18.0 + 10.0 * math.log10(math.sin(grazing_rad) ** 2) + 6.0 * math.exp(
            -((beam_deg / 14.0) ** 2)
        )
        beam_snr = req.source_level_db - 2.0 * tl_beam + backscatter_db - noise_minus_di
        beam_idx = int(round((i / (sample_beams - 1)) * (req.num_beams - 1)))
        beams.append(
            BeamSounding(
                beam_index=beam_idx,
                beam_angle_deg=round(beam_deg, 2),
                across_track_m=round(across_m, 2),
                seabed_depth_m=round(depth_at_beam, 2),
                slant_range_m=round(slant_m, 2),
                footprint_across_m=round(fp_m, 3),
                beam_snr_db=round(beam_snr, 2),
                backscatter_db=round(backscatter_db, 2),
            )
        )

    swath_geometry = SwathGeometryResult(
        site_preset=req.site_preset,
        auv_altitude_m=req.auv_altitude_m,
        auv_depth_m=round(auv_depth, 2),
        nadir_seabed_depth_m=round(nadir_depth, 2),
        swath_angle_deg=req.swath_angle_deg,
        swath_width_m=round(swath_width_m, 2),
        swath_to_altitude_ratio=round(swath_ratio, 3),
        outer_slant_range_m=round(outer_slant_m, 2),
        outer_grazing_angle_deg=round(outer_grazing_deg, 2),
        nadir_footprint_across_m=round(nadir_fp_across, 3),
        outer_footprint_across_m=round(outer_fp_across, 3),
        nadir_footprint_along_m=round(nadir_fp_along, 3),
        max_ping_rate_hz=round(max_ping_rate_hz, 3),
        along_track_ping_spacing_m=round(along_ping_spacing_m, 3),
        area_coverage_rate_km2_hr=round(area_coverage_km2_hr, 4),
        endurance_hours=round(endurance_hours, 2),
        max_survey_area_km2=round(max_survey_area_km2, 3),
        propulsion_power_w=round(propulsion_w, 2),
        beams=beams,
    )

    return AuvSwathResponse(
        sonar_budget=sonar_budget,
        swath_geometry=swath_geometry,
    )


def export_bathymetry_bundle(req: ExportBathymetryRequest) -> ExportBathymetryResponse:
    """Generate GeoTIFF-schema bathymetry raster metadata, grid stats, AUV track & XYZ lines."""
    n = req.grid_size
    half = req.extent_m * 0.5
    pixel_size_m = req.extent_m / (n - 1)
    meters_per_deg_lat = 111320.0
    meters_per_deg_lon = max(1e-3, 111320.0 * math.cos(math.radians(req.origin_lat_deg)))

    grid: list[list[float]] = []
    flat_depths: list[float] = []
    xyz_preview: list[str] = []

    for row in range(n):
        # GeoTIFF row 0 is North (+half) stepping southward
        y_m = half - row * pixel_size_m
        lat = req.origin_lat_deg + y_m / meters_per_deg_lat
        row_vals: list[float] = []
        for col in range(n):
            x_m = -half + col * pixel_size_m
            lon = req.origin_lon_deg + x_m / meters_per_deg_lon
            depth = round(seabed_depth_m(x_m, y_m, req.site_preset), 2)
            row_vals.append(depth)
            flat_depths.append(depth)
            if len(xyz_preview) < 18:
                bs = round(-20.0 + 4.5 * math.sin(x_m / 110.0) * math.cos(y_m / 110.0), 2)
                xyz_preview.append(f"{lon:.6f},{lat:.6f},-{depth:.2f},{bs:.2f}")
        grid.append(row_vals)

    min_d = min(flat_depths)
    max_d = max(flat_depths)
    mean_d = sum(flat_depths) / len(flat_depths)
    variance = sum((d - mean_d) ** 2 for d in flat_depths) / len(flat_depths)
    std_d = math.sqrt(variance)

    # GDAL 6-element affine GeoTransform in WGS84 degrees
    top_left_lon = req.origin_lon_deg - half / meters_per_deg_lon
    top_left_lat = req.origin_lat_deg + half / meters_per_deg_lat
    deg_step_lon = pixel_size_m / meters_per_deg_lon
    deg_step_lat = pixel_size_m / meters_per_deg_lat

    geotiff_meta = GeoTiffMetadata(
        driver="GTiff",
        crs_epsg="EPSG:4326",
        crs_wkt=(
            'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],'
            'PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]'
        ),
        width=n,
        height=n,
        pixel_size_m=round(pixel_size_m, 3),
        geotransform=[
            round(top_left_lon, 7),
            round(deg_step_lon, 8),
            0.0,
            round(top_left_lat, 7),
            0.0,
            round(-deg_step_lat, 8),
        ],
        nodata_value=-9999.0,
        dtype="Float32",
        vertical_datum="EGM2008_MSL",
        units="meters_below_msl",
    )

    # Lawnmower AUV survey lines spaced by effective swath width
    half_swath_rad = math.radians(req.swath_angle_deg * 0.5)
    eff_swath = max(
        60.0, 2.0 * req.auv_altitude_m * math.tan(half_swath_rad) * (1.0 - req.overlap_pct / 100.0)
    )
    num_lines = max(2, min(10, int(math.ceil(req.extent_m / eff_swath))))
    waypoints: list[TrackWaypoint] = []
    for line_idx in range(num_lines):
        x_m = -half + (line_idx + 0.5) * (req.extent_m / num_lines)
        y_start = -half if line_idx % 2 == 0 else half
        y_end = half if line_idx % 2 == 0 else -half
        for y_pt in (y_start, y_end):
            seabed = seabed_depth_m(x_m, y_pt, req.site_preset)
            waypoints.append(
                TrackWaypoint(
                    line_id=line_idx + 1,
                    x_m=round(x_m, 2),
                    y_m=round(y_pt, 2),
                    lat_deg=round(req.origin_lat_deg + y_pt / meters_per_deg_lat, 6),
                    lon_deg=round(req.origin_lon_deg + x_m / meters_per_deg_lon, 6),
                    auv_depth_m=round(max(10.0, seabed - req.auv_altitude_m), 2),
                )
            )

    return ExportBathymetryResponse(
        site_preset=req.site_preset,
        geotiff_metadata=geotiff_meta,
        stats=BathymetryStats(
            min_depth_m=round(min_d, 2),
            max_depth_m=round(max_d, 2),
            mean_depth_m=round(mean_d, 2),
            std_dev_m=round(std_d, 2),
            relief_m=round(max_d - min_d, 2),
            sounding_count=len(flat_depths),
        ),
        elevation_grid_m=grid,
        survey_track=waypoints,
        xyz_preview_lines=xyz_preview,
        xyz_total_points=len(flat_depths),
    )


def munk_sound_speed(
    depth_m: float,
    c_axis_ms: float = 1500.0,
    z_axis_m: float = 1300.0,
    scale_depth_m: float = 1300.0,
    epsilon: float = 0.00737,
) -> float:
    """Canonical Munk (1974) analytical deep-ocean sound speed profile (m/s)."""
    z = max(0.0, depth_m)
    eta = 2.0 * (z - z_axis_m) / max(scale_depth_m, 1.0)
    return c_axis_ms * (1.0 + epsilon * (eta + math.exp(-eta) - 1.0))


def munk_sound_speed_gradient(
    depth_m: float,
    c_axis_ms: float = 1500.0,
    z_axis_m: float = 1300.0,
    scale_depth_m: float = 1300.0,
    epsilon: float = 0.00737,
) -> float:
    """Analytic vertical derivative dc/dz (1/s) of the canonical Munk (1974) SSP."""
    z = max(0.0, depth_m)
    b = max(scale_depth_m, 1.0)
    eta = 2.0 * (z - z_axis_m) / b
    return (2.0 * c_axis_ms * epsilon / b) * (1.0 - math.exp(-eta))


def compute_munk_benchmark(req: MunkBenchmarkRequest) -> MunkBenchmarkResponse:
    """Compare Mackenzie (1981) ocean province profile against canonical Munk (1974) SSP."""
    cfg = resolve_province_config(req.province)
    samples: list[MunkSample] = []
    sq_err_sum = 0.0
    max_abs = 0.0

    depth = 0.0
    while depth <= req.max_depth_m + 1e-6:
        z = min(depth, req.max_depth_m)
        c_munk = munk_sound_speed(
            z, req.c_axis_ms, req.z_axis_m, req.scale_depth_m, req.epsilon
        )
        g_munk = munk_sound_speed_gradient(
            z, req.c_axis_ms, req.z_axis_m, req.scale_depth_m, req.epsilon
        )
        c_mack = sound_speed_at_depth(z, cfg)
        delta = c_mack - c_munk
        sq_err_sum += delta * delta
        if abs(delta) > max_abs:
            max_abs = abs(delta)
        samples.append(
            MunkSample(
                depth_m=round(z, 2),
                munk_speed_ms=round(c_munk, 4),
                munk_gradient_s_inv=round(g_munk, 6),
                mackenzie_speed_ms=round(c_mack, 4),
                delta_ms=round(delta, 4),
            )
        )
        depth += req.depth_step_m

    if samples[-1].depth_m < req.max_depth_m:
        z = req.max_depth_m
        c_munk = munk_sound_speed(
            z, req.c_axis_ms, req.z_axis_m, req.scale_depth_m, req.epsilon
        )
        g_munk = munk_sound_speed_gradient(
            z, req.c_axis_ms, req.z_axis_m, req.scale_depth_m, req.epsilon
        )
        c_mack = sound_speed_at_depth(z, cfg)
        delta = c_mack - c_munk
        sq_err_sum += delta * delta
        if abs(delta) > max_abs:
            max_abs = abs(delta)
        samples.append(
            MunkSample(
                depth_m=round(z, 2),
                munk_speed_ms=round(c_munk, 4),
                munk_gradient_s_inv=round(g_munk, 6),
                mackenzie_speed_ms=round(c_mack, 4),
                delta_ms=round(delta, 4),
            )
        )

    rms_delta = math.sqrt(sq_err_sum / max(1, len(samples)))
    return MunkBenchmarkResponse(
        province=req.province,
        c_axis_ms=req.c_axis_ms,
        z_axis_m=req.z_axis_m,
        scale_depth_m=req.scale_depth_m,
        epsilon=req.epsilon,
        rms_delta_ms=round(rms_delta, 4),
        max_abs_delta_ms=round(max_abs, 4),
        samples=samples,
    )


def evaluate_beacon_detection(req: BeaconEvalRequest) -> BeaconEvalResponse:
    """Evaluate whether a deployed subsea target beacon receives SOFAR duct rays or lies in a shadow zone."""
    trace_range = max(40.0, req.target_range_km + 2.0)
    rt = trace_acoustic_rays(
        RayTraceRequest(
            province=req.province,
            source_depth_m=req.source_depth_m,
            max_depth_m=req.max_depth_m,
            max_range_km=trace_range,
            fan_half_angle_deg=req.fan_half_angle_deg,
            num_rays=req.num_rays,
            step_m=100.0,
            surface_temp_c=req.surface_temp_c,
            mixed_layer_depth_m=req.mixed_layer_depth_m,
        )
    )

    best_miss = 1.0e9
    best_ray = rt.rays[0]
    best_arrival = rt.rays[0].travel_time_s * (req.target_range_km / trace_range)

    for ray in rt.rays:
        pts = ray.points
        if len(pts) < 2:
            continue
        z_at_r = pts[-1].depth_m
        for i in range(len(pts) - 1):
            p0 = pts[i]
            p1 = pts[i + 1]
            if p0.range_km <= req.target_range_km <= p1.range_km:
                span = max(1e-9, p1.range_km - p0.range_km)
                frac = (req.target_range_km - p0.range_km) / span
                z_at_r = p0.depth_m + frac * (p1.depth_m - p0.depth_m)
                break
        miss = abs(z_at_r - req.target_depth_m)
        if miss < best_miss:
            best_miss = miss
            best_ray = ray
            best_arrival = ray.travel_time_s * (req.target_range_km / trace_range)

    hit_threshold_m = 220.0
    if best_miss <= hit_threshold_m and best_ray.ray_class == "SOFAR_DUCTED":
        verdict: BeaconVerdict = "SOFAR_DUCT_HIT"
        spreading: SpreadingMode = "DUCTED"
        shadow_penalty_db = 0.0
    elif best_miss <= hit_threshold_m:
        verdict = "DIRECT_OR_BOUNCE_HIT"
        spreading = "SPHERICAL"
        shadow_penalty_db = 0.0
    else:
        verdict = "ACOUSTIC_SHADOW_ZONE"
        spreading = "SPHERICAL"
        shadow_penalty_db = 18.0

    horiz_m = req.target_range_km * 1000.0
    dz_m = req.target_depth_m - req.source_depth_m
    slant_range_m = math.hypot(horiz_m, dz_m)
    tl_db = transmission_loss_db(slant_range_m, req.frequency_khz, spreading)
    n0 = wenz_ambient_noise_spectral_db(req.frequency_khz, req.sea_state)
    nl = n0 + 10.0 * math.log10(4000.0)
    noise_minus_di = nl - req.directivity_index_db
    el_db = req.source_level_db - 2.0 * tl_db + req.target_strength_db - shadow_penalty_db
    se_db = (el_db - noise_minus_di) - req.detection_threshold_db

    return BeaconEvalResponse(
        province=req.province,
        target_range_km=round(req.target_range_km, 3),
        target_depth_m=round(req.target_depth_m, 2),
        verdict=verdict,
        min_ray_miss_m=round(best_miss, 2),
        closest_ray_class=best_ray.ray_class,
        closest_launch_angle_deg=best_ray.launch_angle_deg,
        arrival_time_s=round(best_arrival, 4),
        slant_range_m=round(slant_range_m, 2),
        transmission_loss_db=round(tl_db, 3),
        signal_excess_db=round(se_db, 3),
        detected=(verdict != "ACOUSTIC_SHADOW_ZONE") and (se_db >= 0.0),
        max_snell_invariant_drift=rt.max_snell_invariant_drift,
    )
