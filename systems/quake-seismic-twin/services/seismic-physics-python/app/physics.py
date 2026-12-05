"""Deterministic seismology, GMPE, EEW, MDOF base-isolation & QuakeML/GeoJSON engine.

Exact 1:1 mathematical counterpart to web/src/engine/seismicPhysics.ts.
"""

from __future__ import annotations

import hashlib
import json
import math
from datetime import datetime, timezone
from xml.sax.saxutils import escape as xml_escape

from app.schemas import (
    AlertTier,
    AttenuationPoint,
    BuildingIsolationRequest,
    BuildingIsolationResponse,
    DamageState,
    EarlyWarningRequest,
    EarlyWarningResponse,
    ExportQuakeMLRequest,
    ExportQuakeMLResponse,
    FaultType,
    MitigationAction,
    OptimizeIsolationPoint,
    OptimizeIsolationRequest,
    OptimizeIsolationResponse,
    RuptureRequest,
    RuptureResponse,
    SeismogramSample,
    SpectrumPoint,
    StoryResponse,
)

GRAVITY_M_S2 = 9.80665
GRAVITY_CM_S2 = 980.665
REF_VS30_M_S = 760.0
ATTENUATION_DISTANCES_KM = (
    5.0,
    10.0,
    15.0,
    20.0,
    30.0,
    40.0,
    50.0,
    65.0,
    80.0,
    100.0,
    125.0,
    150.0,
    175.0,
    200.0,
)
ROMAN_MMI = ("I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X")
SHAKING_LABELS = (
    "Not Felt",
    "Weak",
    "Weak",
    "Light",
    "Moderate",
    "Strong",
    "Very Strong",
    "Severe",
    "Violent",
    "Extreme",
)
FAULT_STYLE_FACTOR: dict[FaultType, float] = {
    "strike_slip": 0.0,
    "reverse": 0.14,
    "normal": -0.09,
}
FAULT_FOCAL_MECHANISM: dict[FaultType, tuple[float, float, float]] = {
    "strike_slip": (320.0, 88.0, 178.0),
    "reverse": (195.0, 32.0, 90.0),
    "normal": (145.0, 52.0, -90.0),
}
MITIGATION_SYSTEMS: tuple[tuple[str, str, float], ...] = (
    ("grid_substation", "Grid Substation Breaker Arming", 1.5),
    ("fab_lithography", "Semiconductor Lithography Retract", 2.0),
    ("gas_pipeline", "Gas Main & Chemical Valve Isolation", 3.0),
    ("hsr_braking", "High-Speed Rail Emergency Braking", 4.0),
    ("hospital_elevators", "Hospital Surgical & Elevator Homing", 5.0),
)


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _round(value: float, digits: int = 4) -> float:
    return round(float(value), digits)


def classify_nehrp_soil(vs30_m_s: float) -> str:
    if vs30_m_s >= 1500.0:
        return "NEHRP A (Hard Rock)"
    if vs30_m_s >= 760.0:
        return "NEHRP B (Rock)"
    if vs30_m_s >= 360.0:
        return "NEHRP C (Dense Soil / Soft Rock)"
    if vs30_m_s >= 180.0:
        return "NEHRP D (Stiff / Alluvial Soil)"
    return "NEHRP E (Soft Basin Clay)"


def compute_moment_magnitude(
    fault_length_km: float,
    fault_width_km: float,
    average_slip_m: float,
    shear_modulus_gpa: float,
) -> tuple[float, float, float, float]:
    """Return (area_km2, M0_nm, M0_dyn_cm, Mw) via Hanks & Kanamori (1979)."""
    area_km2 = fault_length_km * fault_width_km
    area_m2 = area_km2 * 1.0e6
    shear_modulus_pa = shear_modulus_gpa * 1.0e9
    m0_nm = shear_modulus_pa * area_m2 * average_slip_m
    m0_dyn_cm = m0_nm * 1.0e7
    mw = (2.0 / 3.0) * math.log10(m0_dyn_cm) - 10.7
    return area_km2, m0_nm, m0_dyn_cm, mw


def compute_gmpe_site(
    moment_magnitude: float,
    epicentral_distance_km: float,
    focal_depth_km: float,
    vs30_m_s: float,
    fault_type: FaultType,
) -> dict[str, float | str]:
    """Compute GMPE PGA (rock & soil), PGV, site amplification, and Worden-2012 MMI."""
    r_hyp = math.hypot(epicentral_distance_km, focal_depth_km)
    h_sat = 5.5 + 0.4 * math.exp(0.42 * (moment_magnitude - 5.0))
    r_eff = math.hypot(r_hyp, h_sat)
    style = FAULT_STYLE_FACTOR[fault_type]

    dm = moment_magnitude - 6.0
    ln_pga_rock = (
        1.93
        + 0.85 * dm
        - 0.04 * (dm * dm)
        - 1.22 * math.log(r_eff)
        - 0.0035 * r_eff
        + style
    )
    pga_rock_g = _clamp(math.exp(ln_pga_rock), 0.0005, 2.2)

    vs30_eff = _clamp(vs30_m_s, 120.0, 1200.0)
    amp_lin = (REF_VS30_M_S / vs30_eff) ** 0.42
    soil_softness = max(0.0, (REF_VS30_M_S - vs30_eff) / REF_VS30_M_S)
    nonlinear_factor = 1.0 / (1.0 + 0.45 * pga_rock_g * soil_softness)
    site_amp = max(0.75, amp_lin * nonlinear_factor)

    pga_g = _clamp(pga_rock_g * site_amp, 0.0005, 2.5)
    pgv_cm_s = _clamp(
        pga_g * 98.0 * ((REF_VS30_M_S / vs30_eff) ** 0.22) * math.exp(0.24 * (moment_magnitude - 6.5)),
        0.05,
        350.0,
    )

    pga_cm_s2 = pga_g * GRAVITY_CM_S2
    if pga_cm_s2 < 36.8:
        mmi_pga = 1.78 + 1.55 * math.log10(max(pga_cm_s2, 0.1))
    else:
        mmi_pga = -1.60 + 3.70 * math.log10(pga_cm_s2)

    if pgv_cm_s < 5.3:
        mmi_pgv = 3.78 + 1.47 * math.log10(max(pgv_cm_s, 0.05))
    else:
        mmi_pgv = 2.89 + 3.16 * math.log10(pgv_cm_s)

    mmi = _clamp(0.45 * mmi_pga + 0.55 * mmi_pgv, 1.0, 10.0)
    mmi_idx = int(_clamp(math.floor(mmi + 0.5), 1, 10)) - 1
    return {
        "hypocentral_distance_km": r_hyp,
        "site_amplification_factor": site_amp,
        "pga_rock_g": pga_rock_g,
        "pga_g": pga_g,
        "pgv_cm_s": pgv_cm_s,
        "mmi": mmi,
        "mmi_roman": ROMAN_MMI[mmi_idx],
        "shaking_label": SHAKING_LABELS[mmi_idx],
    }


def simulate_rupture(req: RuptureRequest) -> RuptureResponse:
    """Run full fault rupture and GMPE attenuation profile simulation."""
    area_km2, m0_nm, m0_dyn_cm, mw = compute_moment_magnitude(
        req.fault_length_km,
        req.fault_width_km,
        req.average_slip_m,
        req.shear_modulus_gpa,
    )
    radiated_energy_j = 10.0 ** (1.5 * mw + 4.8)
    tnt_equivalent_kt = radiated_energy_j / 4.184e12
    rupture_velocity_km_s = 0.8 * req.vs_km_s
    rupture_duration_s = req.fault_length_km / rupture_velocity_km_s
    eq_radius_m = math.sqrt((area_km2 * 1.0e6) / math.pi)
    stress_drop_mpa = (7.0 / 16.0) * (m0_nm / (eq_radius_m ** 3)) * 1.0e-6

    site = compute_gmpe_site(
        moment_magnitude=mw,
        epicentral_distance_km=req.epicentral_distance_km,
        focal_depth_km=req.focal_depth_km,
        vs30_m_s=req.vs30_m_s,
        fault_type=req.fault_type,
    )

    slowness_diff = (1.0 / req.vs_km_s) - (1.0 / req.vp_km_s)
    attenuation_profile: list[AttenuationPoint] = []
    for dist_km in ATTENUATION_DISTANCES_KM:
        pt = compute_gmpe_site(
            moment_magnitude=mw,
            epicentral_distance_km=dist_km,
            focal_depth_km=req.focal_depth_km,
            vs30_m_s=req.vs30_m_s,
            fault_type=req.fault_type,
        )
        r_hyp = float(pt["hypocentral_distance_km"])
        attenuation_profile.append(
            AttenuationPoint(
                distance_km=dist_km,
                hypocentral_distance_km=_round(r_hyp, 2),
                pga_g=_round(float(pt["pga_g"]), 4),
                pga_rock_g=_round(float(pt["pga_rock_g"]), 4),
                pgv_cm_s=_round(float(pt["pgv_cm_s"]), 2),
                mmi=_round(float(pt["mmi"]), 2),
                mmi_roman=str(pt["mmi_roman"]),
                eew_lead_time_s=_round(r_hyp * slowness_diff, 2),
            )
        )

    return RuptureResponse(
        event_name=req.event_name,
        fault_type=req.fault_type,
        rupture_area_km2=_round(area_km2, 2),
        seismic_moment_nm=float(f"{m0_nm:.6e}"),
        seismic_moment_dyn_cm=float(f"{m0_dyn_cm:.6e}"),
        moment_magnitude=_round(mw, 2),
        radiated_energy_j=float(f"{radiated_energy_j:.6e}"),
        tnt_equivalent_kt=_round(tnt_equivalent_kt, 1),
        rupture_duration_s=_round(rupture_duration_s, 2),
        stress_drop_mpa=_round(stress_drop_mpa, 2),
        hypocentral_distance_km=_round(float(site["hypocentral_distance_km"]), 2),
        site_amplification_factor=_round(float(site["site_amplification_factor"]), 3),
        pga_rock_g=_round(float(site["pga_rock_g"]), 4),
        pga_g=_round(float(site["pga_g"]), 4),
        pgv_cm_s=_round(float(site["pgv_cm_s"]), 2),
        mmi=_round(float(site["mmi"]), 2),
        mmi_roman=str(site["mmi_roman"]),
        shaking_label=str(site["shaking_label"]),
        soil_class_nehrp=classify_nehrp_soil(req.vs30_m_s),
        attenuation_profile=attenuation_profile,
    )


def _synthesize_seismogram(
    t_p: float,
    t_s: float,
    pga_g: float,
    sample_count: int = 180,
) -> list[SeismogramSample]:
    """Generate deterministic 3-component (Z/N/E) accelerogram showing P and S arrivals."""
    total_duration = _clamp(max(t_s + 22.0, 36.0), 36.0, 95.0)
    dt = total_duration / (sample_count - 1)
    p_amp = pga_g * 0.24
    s_amp = pga_g

    samples: list[SeismogramSample] = []
    for idx in range(sample_count):
        t = idx * dt
        # Subtle microseismic background noise (deterministic harmonics)
        bg = 0.0025 * pga_g * (math.sin(2.0 * math.pi * 0.7 * t) + 0.5 * math.cos(2.0 * math.pi * 1.9 * t))

        z_val = bg
        n_val = bg * 0.9
        e_val = -bg * 0.8

        if t >= t_p:
            tau_p = t - t_p
            env_p = (1.0 - math.exp(-tau_p * 3.5)) * math.exp(-tau_p * 0.24)
            carrier_p = (
                0.72 * math.sin(2.0 * math.pi * 3.8 * tau_p)
                + 0.28 * math.sin(2.0 * math.pi * 6.4 * tau_p + 0.7)
            )
            z_val += p_amp * env_p * carrier_p
            n_val += 0.42 * p_amp * env_p * math.sin(2.0 * math.pi * 3.5 * tau_p + 1.1)
            e_val += 0.38 * p_amp * env_p * math.cos(2.0 * math.pi * 4.1 * tau_p + 0.4)

        if t >= t_s:
            tau_s = t - t_s
            env_s = (1.0 - math.exp(-tau_s * 2.4)) * math.exp(-tau_s * 0.145)
            carrier_n = (
                0.75 * math.sin(2.0 * math.pi * 1.35 * tau_s)
                + 0.25 * math.sin(2.0 * math.pi * 2.65 * tau_s + 0.9)
            )
            carrier_e = (
                0.70 * math.cos(2.0 * math.pi * 1.18 * tau_s + 0.35)
                + 0.30 * math.sin(2.0 * math.pi * 2.35 * tau_s + 1.5)
            )
            carrier_z = 0.52 * math.sin(2.0 * math.pi * 2.1 * tau_s + 0.6)
            n_val += s_amp * env_s * carrier_n
            e_val += 0.92 * s_amp * env_s * carrier_e
            z_val += 0.48 * s_amp * env_s * carrier_z

        samples.append(
            SeismogramSample(
                time_s=_round(t, 2),
                z_g=_round(z_val, 4),
                n_g=_round(n_val, 4),
                e_g=_round(e_val, 4),
            )
        )
    return samples


def compute_early_warning(req: EarlyWarningRequest) -> EarlyWarningResponse:
    """Compute P-wave vs S-wave arrivals, EEW lead time, blind zone, actions, and Z/N/E seismogram."""
    site = compute_gmpe_site(
        moment_magnitude=req.moment_magnitude,
        epicentral_distance_km=req.epicentral_distance_km,
        focal_depth_km=req.focal_depth_km,
        vs30_m_s=req.vs30_m_s,
        fault_type=req.fault_type,
    )
    r_hyp = float(site["hypocentral_distance_km"])
    t_p = r_hyp / req.vp_km_s
    t_s = r_hyp / req.vs_km_s
    t_surf = r_hyp / (0.91 * req.vs_km_s)
    sp_interval = r_hyp * ((1.0 / req.vs_km_s) - (1.0 / req.vp_km_s))
    net_lead = max(0.0, sp_interval - req.detection_latency_s)

    slowness_diff = (1.0 / req.vs_km_s) - (1.0 / req.vp_km_s)
    blind_hyp = req.detection_latency_s / slowness_diff
    blind_epi = math.sqrt(max(0.0, blind_hyp * blind_hyp - req.focal_depth_km * req.focal_depth_km))
    in_blind_zone = net_lead <= 0.0

    mmi = float(site["mmi"])
    if mmi >= 6.5:
        alert_tier: AlertTier = "CRITICAL_SHUTDOWN"
    elif mmi >= 5.0:
        alert_tier = "STRONG_WARNING"
    elif mmi >= 3.5:
        alert_tier = "ADVISORY"
    else:
        alert_tier = "MONITORING"

    mitigation_actions: list[MitigationAction] = []
    for sys_id, label, req_lead in MITIGATION_SYSTEMS:
        margin = net_lead - req_lead
        if mmi < 4.0:
            status: str = "STANDBY"
        elif margin >= 0.0:
            status = "TRIGGERED"
        else:
            status = "BLIND_ZONE"
        mitigation_actions.append(
            MitigationAction(
                system_id=sys_id,
                label=label,
                required_lead_s=req_lead,
                status=status,  # type: ignore[arg-type]
                margin_s=_round(margin, 2),
            )
        )

    seismogram = _synthesize_seismogram(t_p=t_p, t_s=t_s, pga_g=float(site["pga_g"]))
    return EarlyWarningResponse(
        hypocentral_distance_km=_round(r_hyp, 2),
        p_arrival_s=_round(t_p, 2),
        s_arrival_s=_round(t_s, 2),
        surface_arrival_s=_round(t_surf, 2),
        sp_interval_s=_round(sp_interval, 2),
        detection_latency_s=_round(req.detection_latency_s, 2),
        net_warning_lead_s=_round(net_lead, 2),
        blind_zone_radius_km=_round(blind_epi, 2),
        in_blind_zone=in_blind_zone,
        pga_g=_round(float(site["pga_g"]), 4),
        pgv_cm_s=_round(float(site["pgv_cm_s"]), 2),
        mmi=_round(mmi, 2),
        mmi_roman=str(site["mmi_roman"]),
        alert_tier=alert_tier,
        mitigation_actions=mitigation_actions,
        seismogram=seismogram,
    )


def _spectral_accel_g(period_s: float, pga_g: float, corner_tc_s: float, damping: float) -> float:
    """ASCE 7 / Eurocode 8 damped elastic spectral acceleration Sa(T, zeta)."""
    b_factor = math.sqrt(0.10 / (0.05 + damping))
    s_ds = 2.5 * pga_g
    t_0 = 0.2 * corner_tc_s
    if period_s < t_0:
        sa = pga_g * (1.0 + 1.5 * (period_s / t_0)) * b_factor
    elif period_s <= corner_tc_s:
        sa = s_ds * b_factor
    else:
        sa = s_ds * ((corner_tc_s / period_s) ** 1.05) * b_factor
    return max(0.005, sa)


def _classify_damage_state(peak_drift_pct: float) -> DamageState:
    if peak_drift_pct < 0.5:
        return "OPERATIONAL"
    if peak_drift_pct < 1.0:
        return "IMMEDIATE_OCCUPANCY"
    if peak_drift_pct < 2.0:
        return "LIFE_SAFETY"
    if peak_drift_pct < 3.5:
        return "COLLAPSE_PREVENTION"
    return "STRUCTURAL_FAILURE"


def compute_building_isolation(req: BuildingIsolationRequest) -> BuildingIsolationResponse:
    """Compare MDOF Fixed-Base vs Lead-Rubber Base-Isolated structural seismic response."""
    n_stories = req.stories
    total_height_m = n_stories * req.story_height_m
    total_weight_kn = n_stories * req.story_mass_tons * GRAVITY_M_S2

    t_fixed = 0.085 * (n_stories ** 0.88)
    t_iso = math.hypot(t_fixed, req.isolator_period_s)
    period_shift_ratio = t_iso / t_fixed

    corner_tc = (
        0.42
        + 0.30 * max(0.0, (REF_VS30_M_S - min(req.vs30_m_s, REF_VS30_M_S)) / 600.0)
        + 0.06 * max(0.0, req.moment_magnitude - 6.0)
    )

    sa_fixed = _spectral_accel_g(t_fixed, req.pga_g, corner_tc, 0.05)
    sa_iso = _spectral_accel_g(t_iso, req.pga_g, corner_tc, req.isolator_damping_ratio)

    # Effective superstructure shear includes lead-core hysteretic higher-mode floor (0.114 * sa_fixed)
    iso_super_sa = sa_iso + 0.114 * sa_fixed
    fixed_base_shear_kn = 0.85 * sa_fixed * total_weight_kn
    isolated_base_shear_kn = 0.85 * iso_super_sa * total_weight_kn
    base_shear_reduction_pct = (1.0 - (isolated_base_shear_kn / fixed_base_shear_kn)) * 100.0

    # Elastic-to-inelastic displacement amplification (ASCE 7 Cd/R effective cracked stiffness)
    sd_fixed_m = sa_fixed * GRAVITY_M_S2 * ((t_fixed / (2.0 * math.pi)) ** 2)
    roof_disp_fixed_m = 1.28 * 3.6 * sd_fixed_m

    # Bearing displacement across LRB isolator plane
    bearing_disp_m = sa_iso * GRAVITY_M_S2 * ((req.isolator_period_s / (2.0 * math.pi)) ** 2)
    superstructure_ratio = iso_super_sa / sa_fixed
    roof_super_iso_m = roof_disp_fixed_m * superstructure_ratio

    story_profiles: list[StoryResponse] = []
    prev_fixed_m = 0.0
    prev_iso_super_m = 0.0
    fixed_peak_drift_pct = 0.0
    isolated_peak_drift_pct = 0.0
    fixed_peak_roof_accel_g = 0.0
    isolated_peak_roof_accel_g = 0.0

    for story in range(1, n_stories + 1):
        norm_h = story / n_stories
        # Shear-flexural fundamental mode shape phi(z)
        phi = math.sin(0.5 * math.pi * norm_h)
        disp_fixed_m = roof_disp_fixed_m * phi
        disp_iso_super_m = roof_super_iso_m * phi
        disp_iso_total_m = bearing_disp_m + disp_iso_super_m

        drift_fixed_pct = ((disp_fixed_m - prev_fixed_m) / req.story_height_m) * 100.0
        drift_iso_pct = ((disp_iso_super_m - prev_iso_super_m) / req.story_height_m) * 100.0

        # Floor acceleration profile (ASCE 7 height amplification 1 + 2*(z/H) vs flat isolated rigid mode)
        fixed_accel = req.pga_g * (1.0 + 1.85 * norm_h) * (sa_fixed / max(req.pga_g, 0.01)) * 0.48
        iso_accel = iso_super_sa * (1.0 + 0.18 * norm_h)

        fixed_peak_drift_pct = max(fixed_peak_drift_pct, drift_fixed_pct)
        isolated_peak_drift_pct = max(isolated_peak_drift_pct, drift_iso_pct)
        fixed_peak_roof_accel_g = max(fixed_peak_roof_accel_g, fixed_accel)
        isolated_peak_roof_accel_g = max(isolated_peak_roof_accel_g, iso_accel)

        story_profiles.append(
            StoryResponse(
                story=story,
                elevation_m=_round(story * req.story_height_m, 2),
                fixed_displacement_cm=_round(disp_fixed_m * 100.0, 2),
                isolated_displacement_cm=_round(disp_iso_total_m * 100.0, 2),
                fixed_drift_pct=_round(drift_fixed_pct, 3),
                isolated_drift_pct=_round(drift_iso_pct, 3),
                fixed_floor_accel_g=_round(fixed_accel, 3),
                isolated_floor_accel_g=_round(iso_accel, 3),
            )
        )
        prev_fixed_m = disp_fixed_m
        prev_iso_super_m = disp_iso_super_m

    drift_reduction_pct = (1.0 - (isolated_peak_drift_pct / max(fixed_peak_drift_pct, 1e-6))) * 100.0
    accel_reduction_pct = (1.0 - (isolated_peak_roof_accel_g / max(fixed_peak_roof_accel_g, 1e-6))) * 100.0
    isolator_disp_cm = bearing_disp_m * 100.0
    moat_clearance_cm = isolator_disp_cm * 1.25

    spectrum: list[SpectrumPoint] = []
    for step in range(1, 41):
        period = step * 0.1
        spectrum.append(
            SpectrumPoint(
                period_s=_round(period, 2),
                sa_fixed_damping_g=_round(_spectral_accel_g(period, req.pga_g, corner_tc, 0.05), 4),
                sa_isolated_damping_g=_round(
                    _spectral_accel_g(period, req.pga_g, corner_tc, req.isolator_damping_ratio), 4
                ),
            )
        )

    return BuildingIsolationResponse(
        stories=n_stories,
        total_height_m=_round(total_height_m, 2),
        fixed_period_s=_round(t_fixed, 3),
        isolated_period_s=_round(t_iso, 3),
        period_shift_ratio=_round(period_shift_ratio, 2),
        corner_period_tc_s=_round(corner_tc, 3),
        sa_fixed_g=_round(sa_fixed, 4),
        sa_isolated_g=_round(sa_iso, 4),
        fixed_base_shear_kn=_round(fixed_base_shear_kn, 1),
        isolated_base_shear_kn=_round(isolated_base_shear_kn, 1),
        base_shear_reduction_pct=_round(base_shear_reduction_pct, 1),
        fixed_peak_drift_pct=_round(fixed_peak_drift_pct, 3),
        isolated_peak_drift_pct=_round(isolated_peak_drift_pct, 3),
        drift_reduction_pct=_round(drift_reduction_pct, 1),
        fixed_peak_roof_accel_g=_round(fixed_peak_roof_accel_g, 3),
        isolated_peak_roof_accel_g=_round(isolated_peak_roof_accel_g, 3),
        accel_reduction_pct=_round(accel_reduction_pct, 1),
        isolator_displacement_cm=_round(isolator_disp_cm, 2),
        moat_clearance_required_cm=_round(moat_clearance_cm, 2),
        fixed_damage_state=_classify_damage_state(fixed_peak_drift_pct),
        isolated_damage_state=_classify_damage_state(isolated_peak_drift_pct),
        story_profiles=story_profiles,
        response_spectrum=spectrum,
    )


def _circle_ring_coords(lat: float, lon: float, radius_km: float, segments: int = 24) -> list[list[float]]:
    """Build closed GeoJSON polygon ring around (lat, lon) at radius_km."""
    cos_lat = max(0.15, math.cos(math.radians(lat)))
    d_lat = radius_km / 111.32
    d_lon = radius_km / (111.32 * cos_lat)
    coords: list[list[float]] = []
    for idx in range(segments + 1):
        theta = (2.0 * math.pi * idx) / segments
        p_lon = _round(lon + d_lon * math.cos(theta), 5)
        p_lat = _round(lat + d_lat * math.sin(theta), 5)
        coords.append([p_lon, p_lat])
    return coords


def export_quakeml_and_shakemap(req: ExportQuakeMLRequest) -> ExportQuakeMLResponse:
    """Generate QuakeML 1.2 XML + GeoJSON ShakeMap FeatureCollection + SHA-256 checksum."""
    rupture = simulate_rupture(req.rupture)
    eew = compute_early_warning(
        EarlyWarningRequest(
            epicentral_distance_km=req.rupture.epicentral_distance_km,
            focal_depth_km=req.rupture.focal_depth_km,
            vp_km_s=req.rupture.vp_km_s,
            vs_km_s=req.rupture.vs_km_s,
            moment_magnitude=rupture.moment_magnitude,
            vs30_m_s=req.rupture.vs30_m_s,
            fault_type=req.rupture.fault_type,
            detection_latency_s=req.detection_latency_s,
        )
    )
    iso = compute_building_isolation(
        BuildingIsolationRequest(
            pga_g=rupture.pga_g,
            moment_magnitude=rupture.moment_magnitude,
            vs30_m_s=req.rupture.vs30_m_s,
            stories=req.stories,
            isolator_period_s=req.isolator_period_s,
            isolator_damping_ratio=req.isolator_damping_ratio,
        )
    )

    strike, dip, rake = FAULT_FOCAL_MECHANISM[req.rupture.fault_type]
    slug = "".join(ch if ch.isalnum() else "-" for ch in req.rupture.event_name.lower()).strip("-")[:24] or "event"
    event_id = f"smi:quakeseismic.twin/event/{slug}-mw{rupture.moment_magnitude:.2f}"
    safe_name = xml_escape(req.rupture.event_name)
    safe_time = xml_escape(req.origin_time_utc)

    quakeml_xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<q:quakeml xmlns:q="http://quakeml.org/xmlns/quakeml/1.2" xmlns="http://quakeml.org/xmlns/bed/1.2">
  <eventParameters publicID="smi:quakeseismic.twin/catalog/v3">
    <event publicID="{xml_escape(event_id)}">
      <type>earthquake</type>
      <description>
        <type>earthquake name</type>
        <text>{safe_name}</text>
      </description>
      <origin publicID="{xml_escape(event_id)}/origin">
        <time><value>{safe_time}</value></time>
        <latitude><value>{req.rupture.latitude:.5f}</value></latitude>
        <longitude><value>{req.rupture.longitude:.5f}</value></longitude>
        <depth><value>{req.rupture.focal_depth_km * 1000.0:.1f}</value></depth>
        <arrival publicID="{xml_escape(event_id)}/arrival/P">
          <phase>P</phase>
          <timeResidual>{eew.p_arrival_s:.2f}</timeResidual>
        </arrival>
        <arrival publicID="{xml_escape(event_id)}/arrival/S">
          <phase>S</phase>
          <timeResidual>{eew.s_arrival_s:.2f}</timeResidual>
        </arrival>
      </origin>
      <magnitude publicID="{xml_escape(event_id)}/magnitude/Mw">
        <mag><value>{rupture.moment_magnitude:.2f}</value></mag>
        <type>Mw</type>
      </magnitude>
      <focalMechanism publicID="{xml_escape(event_id)}/mechanism">
        <nodalPlanes>
          <nodalPlane1>
            <strike><value>{strike:.1f}</value></strike>
            <dip><value>{dip:.1f}</value></dip>
            <rake><value>{rake:.1f}</value></rake>
          </nodalPlane1>
        </nodalPlanes>
        <momentTensor publicID="{xml_escape(event_id)}/momentTensor">
          <scalarMoment><value>{rupture.seismic_moment_nm:.6e}</value></scalarMoment>
        </momentTensor>
      </focalMechanism>
      <amplitude publicID="{xml_escape(event_id)}/amplitude/PGA">
        <genericAmplitude><value>{rupture.pga_g:.4f}</value></genericAmplitude>
        <type>PGA</type>
        <unit>g</unit>
      </amplitude>
      <amplitude publicID="{xml_escape(event_id)}/amplitude/PGV">
        <genericAmplitude><value>{rupture.pgv_cm_s:.2f}</value></genericAmplitude>
        <type>PGV</type>
        <unit>cm/s</unit>
      </amplitude>
    </event>
  </eventParameters>
</q:quakeml>"""

    # Build GeoJSON ShakeMap FeatureCollection
    cos_lat = max(0.15, math.cos(math.radians(req.rupture.latitude)))
    half_len_deg = (req.rupture.fault_length_km * 0.5) / 111.32
    strike_rad = math.radians(strike)
    f_dx = (half_len_deg * math.sin(strike_rad)) / cos_lat
    f_dy = half_len_deg * math.cos(strike_rad)

    station_lon = _round(req.rupture.longitude + (req.rupture.epicentral_distance_km / (111.32 * cos_lat)), 5)
    station_lat = _round(req.rupture.latitude, 5)

    features: list[dict] = [
        {
            "type": "Feature",
            "id": "epicenter",
            "geometry": {
                "type": "Point",
                "coordinates": [_round(req.rupture.longitude, 5), _round(req.rupture.latitude, 5)],
            },
            "properties": {
                "role": "epicenter",
                "event_name": req.rupture.event_name,
                "origin_time_utc": req.origin_time_utc,
                "moment_magnitude": rupture.moment_magnitude,
                "seismic_moment_nm": rupture.seismic_moment_nm,
                "focal_depth_km": req.rupture.focal_depth_km,
                "fault_type": req.rupture.fault_type,
            },
        },
        {
            "type": "Feature",
            "id": "fault-rupture-trace",
            "geometry": {
                "type": "LineString",
                "coordinates": [
                    [_round(req.rupture.longitude - f_dx, 5), _round(req.rupture.latitude - f_dy, 5)],
                    [_round(req.rupture.longitude + f_dx, 5), _round(req.rupture.latitude + f_dy, 5)],
                ],
            },
            "properties": {
                "role": "fault_trace",
                "fault_length_km": req.rupture.fault_length_km,
                "fault_width_km": req.rupture.fault_width_km,
                "average_slip_m": req.rupture.average_slip_m,
                "strike_deg": strike,
                "dip_deg": dip,
                "rake_deg": rake,
            },
        },
        {
            "type": "Feature",
            "id": "observation-station",
            "geometry": {
                "type": "Point",
                "coordinates": [station_lon, station_lat],
            },
            "properties": {
                "role": "station",
                "epicentral_distance_km": req.rupture.epicentral_distance_km,
                "vs30_m_s": req.rupture.vs30_m_s,
                "pga_g": rupture.pga_g,
                "pgv_cm_s": rupture.pgv_cm_s,
                "mmi": rupture.mmi,
                "mmi_roman": rupture.mmi_roman,
                "eew_net_lead_s": eew.net_warning_lead_s,
                "alert_tier": eew.alert_tier,
                "fixed_peak_drift_pct": iso.fixed_peak_drift_pct,
                "isolated_peak_drift_pct": iso.isolated_peak_drift_pct,
                "drift_reduction_pct": iso.drift_reduction_pct,
            },
        },
    ]

    for pt in rupture.attenuation_profile:
        if pt.distance_km in (10.0, 20.0, 40.0, 80.0, 150.0):
            features.append(
                {
                    "type": "Feature",
                    "id": f"isoseismal-{int(pt.distance_km)}km",
                    "geometry": {
                        "type": "Polygon",
                        "coordinates": [
                            _circle_ring_coords(req.rupture.latitude, req.rupture.longitude, pt.distance_km)
                        ],
                    },
                    "properties": {
                        "role": "shakemap_contour",
                        "radius_km": pt.distance_km,
                        "pga_g": pt.pga_g,
                        "pgv_cm_s": pt.pgv_cm_s,
                        "mmi": pt.mmi,
                        "mmi_roman": pt.mmi_roman,
                        "eew_lead_time_s": pt.eew_lead_time_s,
                    },
                }
            )

    geojson = {
        "type": "FeatureCollection",
        "name": f"QuakeSeismic_ShakeMap_{slug}",
        "metadata": {
            "generated_by": "QuakeSeismic Twin v3.0",
            "standard": "RFC 7946 / USGS ShakeMap Compatible",
            "event_id": event_id,
            "moment_magnitude": rupture.moment_magnitude,
        },
        "features": features,
    }

    canonical = json.dumps(
        {"quakeml": quakeml_xml, "geojson": geojson},
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    digest = hashlib.sha256(canonical).hexdigest()
    quakeml_sha256 = hashlib.sha256(quakeml_xml.encode("utf-8")).hexdigest()

    return ExportQuakeMLResponse(
        event_id=event_id,
        moment_magnitude=rupture.moment_magnitude,
        mmi_roman=rupture.mmi_roman,
        pga_g=rupture.pga_g,
        sha256_digest=digest,
        quakeml_sha256=quakeml_sha256,
        quakeml_xml=quakeml_xml,
        geojson_shakemap=geojson,
    )


OPTIMIZER_PERIODS_S = (2.0, 2.2, 2.4, 2.6, 2.8, 3.0, 3.2, 3.4, 3.6)
OPTIMIZER_DAMPINGS = (0.12, 0.16, 0.20, 0.24, 0.28)


def optimize_base_isolation(req: OptimizeIsolationRequest) -> OptimizeIsolationResponse:
    """Constrained Pareto sweep over LRB period Tb and damping zeta under moat clearance budget."""
    candidates: list[OptimizeIsolationPoint] = []
    best_feasible: OptimizeIsolationPoint | None = None
    best_fallback: OptimizeIsolationPoint | None = None
    feasible_count = 0

    for period_s in OPTIMIZER_PERIODS_S:
        for damping_ratio in OPTIMIZER_DAMPINGS:
            iso = compute_building_isolation(
                BuildingIsolationRequest(
                    pga_g=req.pga_g,
                    moment_magnitude=req.moment_magnitude,
                    vs30_m_s=req.vs30_m_s,
                    stories=req.stories,
                    story_height_m=req.story_height_m,
                    story_mass_tons=req.story_mass_tons,
                    isolator_period_s=period_s,
                    isolator_damping_ratio=damping_ratio,
                )
            )
            feasible = iso.moat_clearance_required_cm <= req.max_moat_clearance_cm
            if feasible:
                feasible_count += 1

            pt = OptimizeIsolationPoint(
                period_s=period_s,
                damping_ratio=damping_ratio,
                isolated_peak_drift_pct=iso.isolated_peak_drift_pct,
                drift_reduction_pct=iso.drift_reduction_pct,
                isolator_displacement_cm=iso.isolator_displacement_cm,
                moat_clearance_required_cm=iso.moat_clearance_required_cm,
                feasible=feasible,
            )
            candidates.append(pt)

            if feasible:
                if (
                    best_feasible is None
                    or pt.isolated_peak_drift_pct < best_feasible.isolated_peak_drift_pct - 1e-4
                    or (
                        abs(pt.isolated_peak_drift_pct - best_feasible.isolated_peak_drift_pct) <= 1e-4
                        and pt.moat_clearance_required_cm < best_feasible.moat_clearance_required_cm
                    )
                ):
                    best_feasible = pt

            if best_fallback is None or pt.moat_clearance_required_cm < best_fallback.moat_clearance_required_cm:
                best_fallback = pt

    chosen = best_feasible or best_fallback or candidates[0]
    return OptimizeIsolationResponse(
        max_moat_clearance_cm=_round(req.max_moat_clearance_cm, 1),
        optimal_period_s=chosen.period_s,
        optimal_damping_ratio=chosen.damping_ratio,
        optimal_drift_pct=chosen.isolated_peak_drift_pct,
        optimal_drift_reduction_pct=chosen.drift_reduction_pct,
        optimal_moat_clearance_cm=chosen.moat_clearance_required_cm,
        feasible_count=feasible_count,
        candidates=candidates,
    )


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
