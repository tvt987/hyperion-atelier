"""Deterministic ITER/SPARC D-T Magnetic Confinement Tokamak Physics Engine.

Implements:
- Bosch-Hale (1992) D-T fusion reactivity <sigma*v>(T)
- Lawson triple product n * T * tau_E (keV * s / m^3) with Bremsstrahlung loss
- IPB98(y,2) H-mode energy confinement time scaling
- Profile-integrated fusion power P_fus (MW), alpha power, and energy gain Q
- Edge safety factor q95, Greenwald density limit n_G, Troyon beta limit beta_N
- Eich (2013) SOL divertor strike-point heat load q_div (MW/m^2)
- Miller equilibrium poloidal flux surface contours
- AI saddle-coil feed-forward + Massive Gas Injection (MGI/SPI) MHD disruption control
- IMAS/ITER IDS discharge JSON export with deterministic SHA-256 checksum
"""

from __future__ import annotations

import hashlib
import json
import math
from typing import Any

from app.models import (
    DisruptionMitigationRequest,
    DisruptionMitigationResponse,
    FluxSurfaceContour,
    ImasExportRequest,
    ImasExportResponse,
    LawsonSweepPoint,
    LawsonSweepRequest,
    LawsonSweepResponse,
    MitigationMode,
    PlasmaSimulationRequest,
    PlasmaSimulationResponse,
    QuenchTimelinePoint,
    RadialProfilePoint,
    ReactorBenchmarkMarker,
    ReactorPresetId,
)

# Physical constants (SI / plasma fusion units)
KB_KEV_J = 1.602176634e-16  # 1 keV in Joules
E_FUS_DT_J = 17.59e6 * 1.602176634e-19  # 17.59 MeV in Joules (2.8182287e-12 J)
E_ALPHA_DT_J = 3.52e6 * 1.602176634e-19  # 3.52 MeV in Joules (5.6396618e-13 J)
C_BREM_SI = 5.35e-37  # Bremsstrahlung coefficient W * m^3 / keV^0.5
MU_0 = 4.0 * math.pi * 1e-7  # Vacuum permeability (H/m)
DT_ISOTOPE_MASS_AMU = 2.5  # 50/50 Deuterium-Tritium effective mass
DIVERTOR_TUNGSTEN_LIMIT_MW_M2 = 10.0  # Steady-state tungsten monoblock limit

# Bosch-Hale (1992) D(t,n)4He reactivity coefficients (Nucl. Fusion 32, 611)
BH_BG = 34.3827
BH_MRC2 = 1124656.0
BH_C1 = 1.17302e-9
BH_C2 = 1.51361e-2
BH_C3 = 7.51886e-2
BH_C4 = 4.60643e-3
BH_C5 = 1.35000e-2
BH_C6 = -1.06750e-4
BH_C7 = 1.36600e-5

# Radial profile peaking exponents (ITER reference H-mode: <T> ~ 8.1 keV for T0 ~ 20 keV)
ALPHA_N = 0.25
ALPHA_T = 1.45
RADIAL_SHELLS = 20

# Named tokamak reactor presets (real published engineering baselines)
REACTOR_PRESETS: dict[ReactorPresetId, dict[str, Any]] = {
    ReactorPresetId.ITER_Q10: {
        "label": "ITER Q=10 Baseline (Cadarache)",
        "major_radius_m": 6.20,
        "minor_radius_m": 2.00,
        "elongation": 1.70,
        "triangularity": 0.33,
        "toroidal_field_t": 5.30,
        "plasma_current_ma": 15.0,
        "electron_density_1e20": 1.01,
        "core_temp_kev": 18.2,
        "aux_heating_mw": 50.0,
        "h98_factor": 1.00,
        "z_eff": 1.65,
        "mitigation_mode": MitigationMode.HYBRID_AI_MGI,
        "kink_perturbation": 0.14,
    },
    ReactorPresetId.SPARC_HF: {
        "label": "SPARC High-Field HTS (12.2 T)",
        "major_radius_m": 1.85,
        "minor_radius_m": 0.57,
        "elongation": 1.97,
        "triangularity": 0.54,
        "toroidal_field_t": 12.20,
        "plasma_current_ma": 8.70,
        "electron_density_1e20": 3.10,
        "core_temp_kev": 17.5,
        "aux_heating_mw": 11.1,
        "h98_factor": 1.00,
        "z_eff": 1.50,
        "mitigation_mode": MitigationMode.MAGNETIC_FEEDBACK,
        "kink_perturbation": 0.12,
    },
    ReactorPresetId.JET_DTE2: {
        "label": "JET DTE2 Record Shot (Culham)",
        "major_radius_m": 2.96,
        "minor_radius_m": 0.96,
        "elongation": 1.68,
        "triangularity": 0.28,
        "toroidal_field_t": 3.45,
        "plasma_current_ma": 3.50,
        "electron_density_1e20": 0.72,
        "core_temp_kev": 12.0,
        "aux_heating_mw": 31.0,
        "h98_factor": 0.95,
        "z_eff": 1.80,
        "mitigation_mode": MitigationMode.MAGNETIC_FEEDBACK,
        "kink_perturbation": 0.10,
    },
    ReactorPresetId.DEMO_IGNITION: {
        "label": "EU-DEMO Burning Reactor (Q>25)",
        "major_radius_m": 9.00,
        "minor_radius_m": 2.90,
        "elongation": 1.65,
        "triangularity": 0.33,
        "toroidal_field_t": 5.90,
        "plasma_current_ma": 19.6,
        "electron_density_1e20": 0.68,
        "core_temp_kev": 25.5,
        "aux_heating_mw": 50.0,
        "h98_factor": 1.10,
        "z_eff": 1.65,
        "mitigation_mode": MitigationMode.HYBRID_AI_MGI,
        "kink_perturbation": 0.15,
    },
    ReactorPresetId.ITER_MHD_FAULT: {
        "label": "ITER Kink & Greenwald Disruption Fault",
        "major_radius_m": 6.20,
        "minor_radius_m": 2.00,
        "elongation": 1.70,
        "triangularity": 0.33,
        "toroidal_field_t": 4.05,
        "plasma_current_ma": 16.5,
        "electron_density_1e20": 1.42,
        "core_temp_kev": 23.0,
        "aux_heating_mw": 75.0,
        "h98_factor": 0.92,
        "z_eff": 1.95,
        "mitigation_mode": MitigationMode.NONE,
        "kink_perturbation": 0.85,
    },
}


def resolve_request_with_preset(req: PlasmaSimulationRequest) -> tuple[PlasmaSimulationRequest, str]:
    """Return effective parameters and reactor label, applying named preset if explicitly requested."""
    if req.preset is not None and req.preset in REACTOR_PRESETS:
        preset_cfg = REACTOR_PRESETS[req.preset]
        explicit = req.model_fields_set
        merged = PlasmaSimulationRequest(
            preset=req.preset,
            major_radius_m=req.major_radius_m if "major_radius_m" in explicit else preset_cfg["major_radius_m"],
            minor_radius_m=req.minor_radius_m if "minor_radius_m" in explicit else preset_cfg["minor_radius_m"],
            elongation=req.elongation if "elongation" in explicit else preset_cfg["elongation"],
            triangularity=req.triangularity if "triangularity" in explicit else preset_cfg["triangularity"],
            toroidal_field_t=req.toroidal_field_t if "toroidal_field_t" in explicit else preset_cfg["toroidal_field_t"],
            plasma_current_ma=req.plasma_current_ma if "plasma_current_ma" in explicit else preset_cfg["plasma_current_ma"],
            electron_density_1e20=req.electron_density_1e20 if "electron_density_1e20" in explicit else preset_cfg["electron_density_1e20"],
            core_temp_kev=req.core_temp_kev if "core_temp_kev" in explicit else preset_cfg["core_temp_kev"],
            aux_heating_mw=req.aux_heating_mw if "aux_heating_mw" in explicit else preset_cfg["aux_heating_mw"],
            h98_factor=req.h98_factor if "h98_factor" in explicit else preset_cfg["h98_factor"],
            z_eff=req.z_eff if "z_eff" in explicit else preset_cfg["z_eff"],
            mitigation_mode=req.mitigation_mode if "mitigation_mode" in explicit else preset_cfg["mitigation_mode"],
            kink_perturbation=req.kink_perturbation if "kink_perturbation" in explicit else preset_cfg["kink_perturbation"],
        )
        return merged, str(preset_cfg["label"])
    return req, "Custom Tokamak Discharge"


def bosch_hale_dt_reactivity(temp_kev: float) -> float:
    """Compute Bosch-Hale D-T fusion reactivity <sigma*v>(T) in m^3/s for T in [0.2, 100] keV."""
    t = max(0.2, min(100.0, float(temp_kev)))
    numer = t * (BH_C2 + t * (BH_C4 + t * BH_C6))
    denom = 1.0 + t * (BH_C3 + t * (BH_C5 + t * BH_C7))
    theta = t / (1.0 - numer / denom)
    xi = ((BH_BG * BH_BG) / (4.0 * theta)) ** (1.0 / 3.0)
    sv_cm3_s = BH_C1 * theta * math.sqrt(xi / (BH_MRC2 * (t ** 3))) * math.exp(-3.0 * xi)
    return sv_cm3_s * 1e-6


def lawson_triple_product_for_q(temp_kev: float, target_q: float | None, z_eff: float = 1.65) -> float:
    """Compute required Lawson triple product n * T * tau_E (keV * s / m^3) for gain Q (None = ignition)."""
    t = max(1.0, min(100.0, float(temp_kev)))
    sv = bosch_hale_dt_reactivity(t)
    q_factor = 1.0 if target_q is None else (1.0 + 5.0 / max(0.05, float(target_q)))
    net_heating = E_ALPHA_DT_J * q_factor * sv - 4.0 * C_BREM_SI * z_eff * math.sqrt(t)
    if net_heating <= 1e-42:
        return 1.0e24
    triple = (12.0 * KB_KEV_J * (t * t)) / net_heating
    return min(1.0e24, max(1.0e18, triple))


def compute_safety_factor_q95(
    major_radius_m: float,
    minor_radius_m: float,
    elongation: float,
    triangularity: float,
    toroidal_field_t: float,
    plasma_current_ma: float,
) -> float:
    """Compute shaped tokamak edge safety factor q95 (ITER Physics Basis approximation)."""
    eps = min(0.65, minor_radius_m / major_radius_m)
    q_cyl = (5.0 * (minor_radius_m ** 2) * toroidal_field_t) / (major_radius_m * plasma_current_ma)
    shaping = 0.5 * (1.0 + (elongation ** 2) * (1.0 + 2.0 * (triangularity ** 2) - 1.2 * (triangularity ** 3)))
    toroidicity = (1.17 - 0.65 * eps) / ((1.0 - eps * eps) ** 2)
    return q_cyl * shaping * toroidicity


def compute_greenwald_limit(plasma_current_ma: float, minor_radius_m: float) -> float:
    """Compute Greenwald density limit n_G = I_p / (pi * a^2) in units of 10^20 m^-3."""
    return plasma_current_ma / (math.pi * (minor_radius_m ** 2))


def compute_ipb98_tau_e(
    plasma_current_ma: float,
    toroidal_field_t: float,
    electron_density_1e20: float,
    net_loss_power_mw: float,
    major_radius_m: float,
    minor_radius_m: float,
    elongation: float,
    h98_factor: float,
) -> float:
    """Compute IPB98(y,2) H-mode thermal energy confinement time tau_E (seconds)."""
    n19 = electron_density_1e20 * 10.0
    eps = minor_radius_m / major_radius_m
    p_loss = max(0.5, net_loss_power_mw)
    return (
        h98_factor
        * 0.0562
        * (plasma_current_ma ** 0.93)
        * (toroidal_field_t ** 0.15)
        * (n19 ** 0.41)
        * (p_loss ** -0.69)
        * (major_radius_m ** 1.97)
        * (elongation ** 0.78)
        * (eps ** 0.58)
        * (DT_ISOTOPE_MASS_AMU ** 0.19)
    )


def generate_miller_flux_contours(
    major_radius_m: float,
    minor_radius_m: float,
    elongation: float,
    triangularity: float,
) -> list[FluxSurfaceContour]:
    """Generate Miller equilibrium nested D-shaped poloidal flux surface contours (R, Z) in meters."""
    rhos = [0.2, 0.4, 0.6, 0.8, 1.0]
    contours: list[FluxSurfaceContour] = []
    shafranov_shift = 0.08 * minor_radius_m
    n_theta = 48
    for rho in rhos:
        r_minor = rho * minor_radius_m
        shift = shafranov_shift * (1.0 - rho * rho)
        delta_rho = triangularity * rho
        kappa_rho = 1.0 + (elongation - 1.0) * (0.45 + 0.55 * rho)
        pts: list[tuple[float, float]] = []
        for idx in range(n_theta + 1):
            theta = (2.0 * math.pi * idx) / n_theta
            r_val = major_radius_m + shift + r_minor * math.cos(theta + math.asin(min(0.95, delta_rho)) * math.sin(theta))
            z_val = kappa_rho * r_minor * math.sin(theta)
            # Lower X-point cusp pull on the separatrix (rho == 1.0)
            if rho >= 0.999 and math.sin(theta) < -0.65:
                pull = ((-math.sin(theta) - 0.65) / 0.35) ** 1.6
                z_val -= 0.18 * minor_radius_m * pull
                r_val -= 0.12 * minor_radius_m * triangularity * pull
            pts.append((round(r_val, 4), round(z_val, 4)))
        contours.append(FluxSurfaceContour(rho=rho, points=pts))
    return contours


def _compute_mhd_channels(
    q95: float,
    greenwald_fraction: float,
    normalized_beta_n: float,
    kink_perturbation: float,
    mitigation_mode: MitigationMode,
    saddle_coil_ka: float = 45.0,
    mgi_neon_kpa_m3: float = 4.5,
) -> dict[str, float]:
    """Evaluate raw and mitigated MHD stability channels (kink, Greenwald, Troyon RWM)."""
    # Effective Troyon beta_N limit increases with active 3D saddle-coil RWM feedback
    coil_gain = min(1.0, saddle_coil_ka / 50.0)
    mgi_gain = min(1.0, mgi_neon_kpa_m3 / 5.0)

    if mitigation_mode == MitigationMode.MAGNETIC_FEEDBACK:
        troyon_limit = 2.8 + 0.70 * coil_gain
        kink_damping = 0.78 * coil_gain
        rad_div_boost = 0.25
    elif mitigation_mode == MitigationMode.MGI_SHATTERED_PELLET:
        troyon_limit = 2.95
        kink_damping = 0.42 * mgi_gain
        rad_div_boost = 0.84 * mgi_gain
    elif mitigation_mode == MitigationMode.HYBRID_AI_MGI:
        troyon_limit = 2.8 + 0.75 * coil_gain
        kink_damping = min(0.90, 0.82 * coil_gain + 0.10 * mgi_gain)
        rad_div_boost = min(0.88, 0.72 * mgi_gain + 0.16 * coil_gain)
    else:
        troyon_limit = 2.80
        kink_damping = 0.0
        rad_div_boost = 0.0

    # Raw (open-loop) physics channel risks (0..100 scale)
    q_risk = 0.0
    if q95 < 2.8:
        q_risk = min(50.0, ((2.8 - q95) / 0.8) * 38.0 + (18.0 if q95 < 2.0 else 0.0))

    gw_risk = 0.0
    if greenwald_fraction > 0.78:
        gw_risk = min(45.0, ((greenwald_fraction - 0.78) / 0.28) * 38.0 + (14.0 if greenwald_fraction >= 1.0 else 0.0))

    beta_risk_raw = 0.0
    if normalized_beta_n > 2.3:
        beta_risk_raw = min(40.0, ((normalized_beta_n - 2.3) / 1.0) * 34.0)

    seed_risk = kink_perturbation * 26.0
    baseline_risk = min(100.0, max(2.0, q_risk + gw_risk + beta_risk_raw + seed_risk))

    # Raw kink wobble amplitude (normalized 0..1 for 3D helical displacement)
    baseline_wobble = min(
        1.0,
        max(
            0.03,
            0.04
            + 0.45 * kink_perturbation
            + (0.28 * max(0.0, (2.6 - q95) / 0.8))
            + (0.24 * max(0.0, greenwald_fraction - 0.85))
            + (0.20 * max(0.0, normalized_beta_n - 2.6)),
        ),
    )

    # Mitigated beta risk uses extended Troyon wall-stabilized limit
    beta_risk_mit = 0.0
    if normalized_beta_n > (troyon_limit - 0.5):
        beta_risk_mit = min(35.0, ((normalized_beta_n - (troyon_limit - 0.5)) / 1.0) * 28.0)

    if mitigation_mode == MitigationMode.NONE:
        mitigated_risk = baseline_risk
        mitigated_wobble = baseline_wobble
    else:
        mitigated_wobble = max(0.02, baseline_wobble * (1.0 - kink_damping))
        reduced_core = (
            (q_risk * (1.0 - 0.72 * kink_damping))
            + (gw_risk * (1.0 - 0.68 * max(kink_damping, rad_div_boost)))
            + (beta_risk_mit * (1.0 - 0.45 * kink_damping))
            + (seed_risk * (1.0 - kink_damping))
        )
        mitigated_risk = min(100.0, max(2.0, reduced_core * (1.0 - 0.38 * rad_div_boost)))

    return {
        "troyon_limit": troyon_limit,
        "baseline_risk": baseline_risk,
        "mitigated_risk": mitigated_risk,
        "baseline_wobble": baseline_wobble,
        "mitigated_wobble": mitigated_wobble,
        "kink_damping": kink_damping,
        "rad_div_boost": rad_div_boost,
    }


def simulate_plasma(req: PlasmaSimulationRequest) -> PlasmaSimulationResponse:
    """Run deterministic 1D profile-integrated D-T tokamak plasma physics simulation."""
    eff, label = resolve_request_with_preset(req)

    r0 = eff.major_radius_m
    a = min(eff.minor_radius_m, r0 * 0.55)
    kappa = eff.elongation
    delta = eff.triangularity
    bt = eff.toroidal_field_t
    ip = eff.plasma_current_ma
    n20 = eff.electron_density_1e20
    t0 = eff.core_temp_kev
    p_aux = eff.aux_heating_mw
    h98 = eff.h98_factor
    z_eff = eff.z_eff

    eps = a / r0
    volume_m3 = 2.0 * (math.pi ** 2) * r0 * (a ** 2) * kappa

    # Fuel dilution from He ash + Be/W impurities (Z_eff)
    f_dt = max(0.45, 1.0 - 0.25 * (z_eff - 1.0))
    n_peak_m3 = n20 * 1e20 * (1.0 + ALPHA_N)

    # Midpoint radial profile integration over normalized minor radius rho in [0, 1]
    p_fus_w = 0.0
    p_brem_w = 0.0
    w_kinetic_j = 0.0
    radial_points: list[RadialProfilePoint] = []

    drho = 1.0 / RADIAL_SHELLS
    for idx in range(RADIAL_SHELLS):
        rho = (idx + 0.5) * drho
        one_minus_r2 = max(1e-6, 1.0 - rho * rho)
        n_e = n_peak_m3 * (one_minus_r2 ** ALPHA_N)
        t_kev = max(0.25, t0 * (one_minus_r2 ** ALPHA_T))

        n_d = 0.5 * f_dt * n_e
        n_t = 0.5 * f_dt * n_e
        sv = bosch_hale_dt_reactivity(t_kev)

        p_fus_dens_w_m3 = n_d * n_t * sv * E_FUS_DT_J
        p_brem_dens_w_m3 = C_BREM_SI * z_eff * (n_e ** 2) * math.sqrt(t_kev)
        # Total thermal pressure p = (n_e + n_i) * kB * T, with n_i ~ 0.9 * n_e -> ~1.9 * n_e * kB * T
        pressure_pa = 1.9 * n_e * KB_KEV_J * t_kev

        shell_weight = 2.0 * rho * drho
        p_fus_w += volume_m3 * shell_weight * p_fus_dens_w_m3
        p_brem_w += volume_m3 * shell_weight * p_brem_dens_w_m3
        w_kinetic_j += volume_m3 * shell_weight * (1.5 * pressure_pa)

        if idx % 2 == 0 or idx == RADIAL_SHELLS - 1:
            radial_points.append(
                RadialProfilePoint(
                    rho=round(rho, 3),
                    density_1e20=round(n_e / 1e20, 4),
                    temp_kev=round(t_kev, 3),
                    fusion_power_density_mw_m3=round(p_fus_dens_w_m3 / 1e6, 4),
                    pressure_kpa=round(pressure_pa / 1e3, 2),
                )
            )

    p_fus_mw = p_fus_w / 1e6
    p_alpha_mw = p_fus_mw * (E_ALPHA_DT_J / E_FUS_DT_J)
    p_brem_mw = p_brem_w / 1e6
    p_loss_mw = max(0.5, p_aux + p_alpha_mw - p_brem_mw)

    tau_e_s = compute_ipb98_tau_e(ip, bt, n20, p_loss_mw, r0, a, kappa, h98)
    stored_energy_mj = max(w_kinetic_j / 1e6, tau_e_s * p_loss_mw)

    # Energy gain Q
    energy_gain_q = p_fus_mw / p_aux
    if energy_gain_q >= 25.0:
        regime = "IGNITION"
    elif energy_gain_q >= 10.0:
        regime = "BURNING_PLASMA"
    elif energy_gain_q >= 5.0:
        regime = "HIGH_GAIN"
    elif energy_gain_q >= 1.0:
        regime = "BREAKEVEN"
    else:
        regime = "SUB_BREAKEVEN"

    # Lawson triple product n0 * T0 * tau_E (keV * s / m^3)
    triple_product = (n_peak_m3) * t0 * tau_e_s
    ign_threshold = lawson_triple_product_for_q(t0, None, z_eff)
    lawson_margin = triple_product / ign_threshold

    # MHD stability parameters
    q95 = compute_safety_factor_q95(r0, a, kappa, delta, bt, ip)
    n_greenwald = compute_greenwald_limit(ip, a)
    f_greenwald = n20 / n_greenwald

    avg_pressure_pa = (2.0 * (stored_energy_mj * 1e6)) / (3.0 * volume_m3)
    mag_pressure_pa = (bt * bt) / (2.0 * MU_0)
    beta_t_pct = 100.0 * (avg_pressure_pa / mag_pressure_pa)
    beta_n = beta_t_pct * ((a * bt) / ip)

    mhd = _compute_mhd_channels(
        q95=q95,
        greenwald_fraction=f_greenwald,
        normalized_beta_n=beta_n,
        kink_perturbation=eff.kink_perturbation,
        mitigation_mode=eff.mitigation_mode,
    )

    # Eich (2013) SOL divertor heat load q_div (MW/m^2)
    b_pol = (MU_0 * ip * 1e6) / (2.0 * math.pi * a * math.sqrt(0.5 * (1.0 + kappa * kappa)))
    lambda_q_mm = max(0.45, 0.63 * (b_pol ** -1.19))
    flux_expansion = 6.5
    grazing_sin = math.sin(math.radians(2.8))
    wetted_area_m2 = 4.0 * math.pi * r0 * (lambda_q_mm * 1e-3) * flux_expansion / grazing_sin
    base_div_rad_frac = 0.55
    eff_rad_frac = min(0.94, base_div_rad_frac + (1.0 - base_div_rad_frac) * mhd["rad_div_boost"])
    p_sol_mw = p_loss_mw * (1.0 - eff_rad_frac)
    divertor_heat_mw_m2 = p_sol_mw / max(0.5, wetted_area_m2)

    risk_score = mhd["mitigated_risk"]
    if risk_score >= 65.0:
        mhd_status = "DISRUPTION_IMMINENT"
    elif risk_score >= 40.0:
        mhd_status = "WARNING"
    elif risk_score >= 22.0:
        mhd_status = "MARGINAL"
    else:
        mhd_status = "STABLE"

    contours = generate_miller_flux_contours(r0, a, kappa, delta)

    return PlasmaSimulationResponse(
        reactor_label=label,
        plasma_volume_m3=round(volume_m3, 2),
        inverse_aspect_ratio=round(eps, 4),
        bosch_hale_reactivity_m3_s=float(f"{bosch_hale_dt_reactivity(t0):.6e}"),
        fusion_power_mw=round(p_fus_mw, 2),
        alpha_power_mw=round(p_alpha_mw, 2),
        bremsstrahlung_mw=round(p_brem_mw, 2),
        net_loss_power_mw=round(p_loss_mw, 2),
        energy_gain_q=round(energy_gain_q, 3),
        ignition_regime=regime,
        tau_e_ipb98_s=round(tau_e_s, 3),
        stored_thermal_energy_mj=round(stored_energy_mj, 2),
        lawson_triple_product_kev_s_m3=float(f"{triple_product:.4e}"),
        lawson_ignition_threshold_kev_s_m3=float(f"{ign_threshold:.4e}"),
        lawson_margin_ratio=round(lawson_margin, 3),
        safety_factor_q95=round(q95, 3),
        greenwald_limit_1e20=round(n_greenwald, 3),
        greenwald_fraction=round(f_greenwald, 3),
        toroidal_beta_pct=round(beta_t_pct, 3),
        normalized_beta_n=round(beta_n, 3),
        troyon_limit_beta_n=round(mhd["troyon_limit"], 3),
        divertor_heat_load_mw_m2=round(divertor_heat_mw_m2, 2),
        divertor_limit_mw_m2=DIVERTOR_TUNGSTEN_LIMIT_MW_M2,
        disruption_risk_score=round(risk_score, 2),
        mhd_stability_status=mhd_status,
        kink_wobble_amplitude=round(mhd["mitigated_wobble"], 4),
        radial_profile=radial_points,
        flux_contours=contours,
    )


def compute_lawson_sweep(req: LawsonSweepRequest) -> LawsonSweepResponse:
    """Sweep temperature logarithmically to generate Q=1, Q=10, and Ignition Lawson curves + machine markers."""
    log_min = math.log10(req.t_min_kev)
    log_max = math.log10(req.t_max_kev)
    curve: list[LawsonSweepPoint] = []
    min_ign = float("inf")
    opt_temp = 15.0

    for idx in range(req.points):
        frac = idx / max(1, req.points - 1)
        temp = 10.0 ** (log_min + frac * (log_max - log_min))
        sv = bosch_hale_dt_reactivity(temp)
        q1 = lawson_triple_product_for_q(temp, 1.0, req.z_eff)
        q10 = lawson_triple_product_for_q(temp, 10.0, req.z_eff)
        ign = lawson_triple_product_for_q(temp, None, req.z_eff)
        if ign < min_ign:
            min_ign = ign
            opt_temp = temp
        curve.append(
            LawsonSweepPoint(
                temp_kev=round(temp, 3),
                reactivity_m3_s=float(f"{sv:.6e}"),
                q1_breakeven_triple_product=float(f"{q1:.4e}"),
                q10_burning_triple_product=float(f"{q10:.4e}"),
                ignition_triple_product=float(f"{ign:.4e}"),
            )
        )

    benchmarks: list[ReactorBenchmarkMarker] = []
    for preset_id in (
        ReactorPresetId.JET_DTE2,
        ReactorPresetId.SPARC_HF,
        ReactorPresetId.ITER_Q10,
        ReactorPresetId.DEMO_IGNITION,
    ):
        sim = simulate_plasma(PlasmaSimulationRequest(preset=preset_id))
        cfg = REACTOR_PRESETS[preset_id]
        benchmarks.append(
            ReactorBenchmarkMarker(
                id=preset_id.value,
                name=str(cfg["label"]),
                temp_kev=float(cfg["core_temp_kev"]),
                triple_product_kev_s_m3=sim.lawson_triple_product_kev_s_m3,
                energy_gain_q=sim.energy_gain_q,
                fusion_power_mw=sim.fusion_power_mw,
            )
        )

    return LawsonSweepResponse(
        z_eff=req.z_eff,
        optimal_ignition_temp_kev=round(opt_temp, 2),
        min_ignition_triple_product=float(f"{min_ign:.4e}"),
        curve=curve,
        benchmarks=benchmarks,
    )


def mitigate_disruption(req: DisruptionMitigationRequest) -> DisruptionMitigationResponse:
    """Evaluate unmitigated vs AI saddle-coil + MGI/SPI mitigated MHD disruption dynamics."""
    eff_plasma, _ = resolve_request_with_preset(req.plasma)

    # Always compare against unmitigated open-loop baseline
    unmitigated_req = eff_plasma.model_copy(update={"preset": None, "mitigation_mode": MitigationMode.NONE})
    baseline_sim = simulate_plasma(unmitigated_req)

    # Recompute MHD channel physics with user-specified saddle-coil current & MGI Neon inventory
    mhd = _compute_mhd_channels(
        q95=baseline_sim.safety_factor_q95,
        greenwald_fraction=baseline_sim.greenwald_fraction,
        normalized_beta_n=baseline_sim.normalized_beta_n,
        kink_perturbation=eff_plasma.kink_perturbation,
        mitigation_mode=eff_plasma.mitigation_mode,
        saddle_coil_ka=req.saddle_coil_current_ka,
        mgi_neon_kpa_m3=req.mgi_neon_kpa_m3,
    )

    # Latency penalty factor: fast AI trigger (<12 ms) achieves full mitigation; slow (>30 ms) degrades
    latency_eff = max(0.35, min(1.0, 1.0 - max(0.0, req.response_latency_ms - 10.0) * 0.015))

    baseline_risk = mhd["baseline_risk"]
    mitigated_risk = baseline_risk - (baseline_risk - mhd["mitigated_risk"]) * latency_eff
    risk_reduction_pct = ((baseline_risk - mitigated_risk) / max(1e-6, baseline_risk)) * 100.0

    baseline_wobble = mhd["baseline_wobble"]
    mitigated_wobble = baseline_wobble - (baseline_wobble - mhd["mitigated_wobble"]) * latency_eff
    kink_suppression_pct = ((baseline_wobble - mitigated_wobble) / max(1e-6, baseline_wobble)) * 100.0

    # Divertor transient thermal quench heat flux (amplified during unmitigated disruption)
    quench_spike_factor = 1.0 + 4.2 * (baseline_risk / 100.0)
    baseline_div_heat = baseline_sim.divertor_heat_load_mw_m2 * quench_spike_factor
    rad_fraction = min(0.94, 0.22 + mhd["rad_div_boost"] * 0.78 * latency_eff)
    mitigated_div_heat = baseline_div_heat * (1.0 - 0.91 * mhd["rad_div_boost"] * latency_eff) * (
        1.0 - 0.25 * mhd["kink_damping"] * latency_eff
    )

    # Runaway electron (RE) current & vessel halo force scaling with Ip
    ip_ma = eff_plasma.plasma_current_ma
    unmitigated_re_ma = ip_ma * (0.12 + 0.36 * (baseline_risk / 100.0))
    re_supp_factor = min(0.95, (0.76 * mhd["rad_div_boost"] + 0.28 * mhd["kink_damping"]) * latency_eff)
    mitigated_re_ma = max(0.05, unmitigated_re_ma * (1.0 - re_supp_factor))
    re_supp_pct = ((unmitigated_re_ma - mitigated_re_ma) / max(1e-6, unmitigated_re_ma)) * 100.0

    # Electromagnetic halo force on vacuum vessel (scales as Ip * BT)
    unmitigated_halo_mn = 0.48 * ip_ma * eff_plasma.toroidal_field_t * (0.4 + 0.7 * (baseline_risk / 100.0))
    halo_supp = min(0.82, (0.58 * mhd["rad_div_boost"] + 0.36 * mhd["kink_damping"]) * latency_eff)
    mitigated_halo_mn = max(1.2, unmitigated_halo_mn * (1.0 - halo_supp))

    if mitigated_div_heat <= 12.0 and mitigated_risk < 38.0:
        verdict = "PROTECTED"
    elif mitigated_div_heat <= 22.0 and mitigated_risk < 62.0:
        verdict = "ELEVATED_STRESS"
    else:
        verdict = "THERMAL_QUENCH_HAZARD"

    # 11-point 0..50 ms quench dynamics timeline
    timeline: list[QuenchTimelinePoint] = []
    for step in range(11):
        t_ms = step * 5.0
        # Precursor grows exponentially until thermal quench peak around 20-25 ms
        envelope = math.exp(-(((t_ms - 22.0) / 11.5) ** 2))
        unmit_heat_t = baseline_sim.divertor_heat_load_mw_m2 + (baseline_div_heat - baseline_sim.divertor_heat_load_mw_m2) * envelope
        # Mitigation kicks in smoothly after response_latency_ms
        trigger_gate = 1.0 / (1.0 + math.exp(-(t_ms - req.response_latency_ms) / 2.2))
        mit_heat_t = unmit_heat_t * (1.0 - trigger_gate * (1.0 - mitigated_div_heat / max(0.1, baseline_div_heat)))

        unmit_kink_mm = (12.0 + 185.0 * baseline_wobble) * (0.25 + 0.75 * min(1.0, t_ms / 25.0))
        mit_kink_mm = unmit_kink_mm * (1.0 - trigger_gate * (kink_suppression_pct / 100.0))
        rad_t = 0.22 + (rad_fraction - 0.22) * trigger_gate

        timeline.append(
            QuenchTimelinePoint(
                time_ms=round(t_ms, 1),
                unmitigated_heat_mw_m2=round(unmit_heat_t, 2),
                mitigated_heat_mw_m2=round(mit_heat_t, 2),
                unmitigated_kink_mm=round(unmit_kink_mm, 1),
                mitigated_kink_mm=round(mit_kink_mm, 1),
                radiated_fraction=round(rad_t, 3),
            )
        )

    return DisruptionMitigationResponse(
        mitigation_mode=eff_plasma.mitigation_mode,
        baseline_risk_score=round(baseline_risk, 2),
        mitigated_risk_score=round(mitigated_risk, 2),
        risk_reduction_pct=round(risk_reduction_pct, 2),
        baseline_kink_wobble=round(baseline_wobble, 4),
        mitigated_kink_wobble=round(mitigated_wobble, 4),
        kink_suppression_pct=round(kink_suppression_pct, 2),
        baseline_divertor_heat_mw_m2=round(baseline_div_heat, 2),
        mitigated_divertor_heat_mw_m2=round(mitigated_div_heat, 2),
        radiated_energy_fraction=round(rad_fraction, 3),
        unmitigated_runaway_current_ma=round(unmitigated_re_ma, 3),
        mitigated_runaway_current_ma=round(mitigated_re_ma, 3),
        runaway_suppression_pct=round(re_supp_pct, 2),
        unmitigated_halo_force_mn=round(unmitigated_halo_mn, 2),
        mitigated_halo_force_mn=round(mitigated_halo_mn, 2),
        effective_troyon_limit=round(mhd["troyon_limit"], 3),
        vessel_integrity_verdict=verdict,
        timeline=timeline,
    )


def _normalize_jcs(val: Any) -> Any:
    """Normalize integer-valued floats per RFC 8785 JCS so Python and JS SHA-256 match bit-for-bit."""
    if isinstance(val, float) and val.is_integer() and abs(val) < 1e15:
        return int(val)
    if isinstance(val, dict):
        return {k: _normalize_jcs(v) for k, v in val.items()}
    if isinstance(val, list):
        return [_normalize_jcs(item) for item in val]
    return val


def export_imas_discharge(req: ImasExportRequest) -> ImasExportResponse:
    """Export deterministic ITER IMAS Data Dictionary (IDS v3.41.0) plasma discharge JSON payload."""
    eff, label = resolve_request_with_preset(req.plasma)
    sim = simulate_plasma(eff)
    mit = mitigate_disruption(
        DisruptionMitigationRequest(
            plasma=eff,
            mgi_neon_kpa_m3=req.mgi_neon_kpa_m3,
            saddle_coil_current_ka=req.saddle_coil_current_ka,
        )
    )

    ids_payload: dict[str, Any] = {
        "ids_properties": {
            "comment": f"Aurora Fusion v3.0 IMAS IDS Discharge - {label}",
            "homogeneous_time": 1,
            "provider": "aurora-fusion-tokamak",
            "version_put": {"data_dictionary": "3.41.0", "access_layer": "5.3.0"},
            "shot_number": req.shot_number,
            "run_id": req.run_id,
        },
        "equilibrium": {
            "vacuum_toroidal_field": {
                "r0_m": eff.major_radius_m,
                "b0_t": eff.toroidal_field_t,
            },
            "global_quantities": {
                "ip_ma": eff.plasma_current_ma,
                "minor_radius_m": eff.minor_radius_m,
                "elongation": eff.elongation,
                "triangularity": eff.triangularity,
                "q_95": sim.safety_factor_q95,
                "beta_tor_pct": sim.toroidal_beta_pct,
                "beta_normal": sim.normalized_beta_n,
                "plasma_volume_m3": sim.plasma_volume_m3,
            },
            "separatrix_contour_points": len(sim.flux_contours[-1].points),
        },
        "core_profiles": {
            "rho_tor_norm": [pt.rho for pt in sim.radial_profile],
            "electrons_density_1e20_m3": [pt.density_1e20 for pt in sim.radial_profile],
            "t_i_average_kev": [pt.temp_kev for pt in sim.radial_profile],
            "pressure_thermal_kpa": [pt.pressure_kpa for pt in sim.radial_profile],
            "z_eff": eff.z_eff,
        },
        "summary": {
            "fusion_power_mw": sim.fusion_power_mw,
            "alpha_heating_mw": sim.alpha_power_mw,
            "aux_heating_mw": eff.aux_heating_mw,
            "bremsstrahlung_mw": sim.bremsstrahlung_mw,
            "energy_gain_q": sim.energy_gain_q,
            "ignition_regime": sim.ignition_regime,
            "tau_energy_s": sim.tau_e_ipb98_s,
            "stored_energy_mj": sim.stored_thermal_energy_mj,
            "lawson_triple_product_kev_s_m3": sim.lawson_triple_product_kev_s_m3,
            "greenwald_fraction": sim.greenwald_fraction,
            "divertor_peak_heat_flux_mw_m2": sim.divertor_heat_load_mw_m2,
        },
        "mhd_disruption_mitigation": {
            "control_mode": mit.mitigation_mode.value,
            "saddle_coil_current_ka": req.saddle_coil_current_ka,
            "mgi_neon_inventory_kpa_m3": req.mgi_neon_kpa_m3,
            "disruption_risk_score": mit.mitigated_risk_score,
            "risk_reduction_pct": mit.risk_reduction_pct,
            "kink_suppression_pct": mit.kink_suppression_pct,
            "radiated_energy_fraction": mit.radiated_energy_fraction,
            "runaway_electron_current_ma": mit.mitigated_runaway_current_ma,
            "vessel_integrity_verdict": mit.vessel_integrity_verdict,
        },
    }

    canonical_json = json.dumps(_normalize_jcs(ids_payload), sort_keys=True, separators=(",", ":"))
    digest = hashlib.sha256(canonical_json.encode("utf-8")).hexdigest()

    return ImasExportResponse(
        imas_version="3.41.0",
        shot_number=req.shot_number,
        run_id=req.run_id,
        discharge_sha256=digest,
        ids_payload=ids_payload,
    )
