"""Pydantic v2 schemas for Aurora Fusion v3.0 Tokamak Plasma Physics API."""

from __future__ import annotations

from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field


class ReactorPresetId(str, Enum):
    ITER_Q10 = "ITER_Q10"
    SPARC_HF = "SPARC_HF"
    JET_DTE2 = "JET_DTE2"
    DEMO_IGNITION = "DEMO_IGNITION"
    ITER_MHD_FAULT = "ITER_MHD_FAULT"


class MitigationMode(str, Enum):
    NONE = "NONE"
    MAGNETIC_FEEDBACK = "MAGNETIC_FEEDBACK"
    MGI_SHATTERED_PELLET = "MGI_SHATTERED_PELLET"
    HYBRID_AI_MGI = "HYBRID_AI_MGI"


class PlasmaSimulationRequest(BaseModel):
    preset: ReactorPresetId | None = Field(
        default=None,
        description="Optional named tokamak preset to override defaults before custom fields",
    )
    major_radius_m: float = Field(default=6.2, ge=1.2, le=12.0, description="Major radius R0 (m)")
    minor_radius_m: float = Field(default=2.0, ge=0.35, le=4.0, description="Minor radius a (m)")
    elongation: float = Field(default=1.70, ge=1.0, le=2.4, description="Plasma elongation kappa")
    triangularity: float = Field(default=0.33, ge=0.0, le=0.75, description="Plasma triangularity delta")
    toroidal_field_t: float = Field(default=5.3, ge=1.5, le=18.0, description="On-axis toroidal field BT (T)")
    plasma_current_ma: float = Field(default=15.0, ge=0.5, le=30.0, description="Plasma current Ip (MA)")
    electron_density_1e20: float = Field(
        default=1.01, ge=0.1, le=8.0, description="Line-averaged electron density n_e (10^20 m^-3)"
    )
    core_temp_kev: float = Field(default=18.2, ge=2.0, le=60.0, description="Core ion temperature Ti0 (keV)")
    aux_heating_mw: float = Field(default=50.0, ge=1.0, le=200.0, description="Auxiliary heating power P_aux (MW)")
    h98_factor: float = Field(default=1.00, ge=0.5, le=1.6, description="H-mode confinement multiplier H98(y,2)")
    z_eff: float = Field(default=1.65, ge=1.0, le=3.5, description="Effective ion charge Z_eff")
    mitigation_mode: MitigationMode = Field(
        default=MitigationMode.HYBRID_AI_MGI, description="Active MHD disruption control mode"
    )
    kink_perturbation: float = Field(
        default=0.18, ge=0.0, le=1.0, description="External MHD kink seed perturbation amplitude (0..1)"
    )


class RadialProfilePoint(BaseModel):
    rho: float
    density_1e20: float
    temp_kev: float
    fusion_power_density_mw_m3: float
    pressure_kpa: float


class FluxSurfaceContour(BaseModel):
    rho: float
    points: list[tuple[float, float]]


class PlasmaSimulationResponse(BaseModel):
    reactor_label: str
    plasma_volume_m3: float
    inverse_aspect_ratio: float
    bosch_hale_reactivity_m3_s: float
    fusion_power_mw: float
    alpha_power_mw: float
    bremsstrahlung_mw: float
    net_loss_power_mw: float
    energy_gain_q: float
    ignition_regime: Literal["SUB_BREAKEVEN", "BREAKEVEN", "HIGH_GAIN", "BURNING_PLASMA", "IGNITION"]
    tau_e_ipb98_s: float
    stored_thermal_energy_mj: float
    lawson_triple_product_kev_s_m3: float
    lawson_ignition_threshold_kev_s_m3: float
    lawson_margin_ratio: float
    safety_factor_q95: float
    greenwald_limit_1e20: float
    greenwald_fraction: float
    toroidal_beta_pct: float
    normalized_beta_n: float
    troyon_limit_beta_n: float
    divertor_heat_load_mw_m2: float
    divertor_limit_mw_m2: float
    disruption_risk_score: float
    mhd_stability_status: Literal["STABLE", "MARGINAL", "WARNING", "DISRUPTION_IMMINENT"]
    kink_wobble_amplitude: float
    radial_profile: list[RadialProfilePoint]
    flux_contours: list[FluxSurfaceContour]


class LawsonSweepRequest(BaseModel):
    t_min_kev: float = Field(default=3.0, ge=1.0, le=20.0)
    t_max_kev: float = Field(default=60.0, ge=15.0, le=100.0)
    points: int = Field(default=36, ge=8, le=100)
    z_eff: float = Field(default=1.65, ge=1.0, le=3.5)


class LawsonSweepPoint(BaseModel):
    temp_kev: float
    reactivity_m3_s: float
    q1_breakeven_triple_product: float
    q10_burning_triple_product: float
    ignition_triple_product: float


class ReactorBenchmarkMarker(BaseModel):
    id: str
    name: str
    temp_kev: float
    triple_product_kev_s_m3: float
    energy_gain_q: float
    fusion_power_mw: float


class LawsonSweepResponse(BaseModel):
    z_eff: float
    optimal_ignition_temp_kev: float
    min_ignition_triple_product: float
    curve: list[LawsonSweepPoint]
    benchmarks: list[ReactorBenchmarkMarker]


class DisruptionMitigationRequest(BaseModel):
    plasma: PlasmaSimulationRequest = Field(default_factory=PlasmaSimulationRequest)
    mgi_neon_kpa_m3: float = Field(default=4.5, ge=0.0, le=15.0, description="Injected Ne/D2 gas inventory (kPa*m^3)")
    saddle_coil_current_ka: float = Field(default=45.0, ge=0.0, le=120.0, description="3D RWM saddle-coil feed-forward current (kA)")
    response_latency_ms: float = Field(default=8.5, ge=1.0, le=60.0, description="AI MHD precursor detection & coil trigger latency (ms)")


class QuenchTimelinePoint(BaseModel):
    time_ms: float
    unmitigated_heat_mw_m2: float
    mitigated_heat_mw_m2: float
    unmitigated_kink_mm: float
    mitigated_kink_mm: float
    radiated_fraction: float


class DisruptionMitigationResponse(BaseModel):
    mitigation_mode: MitigationMode
    baseline_risk_score: float
    mitigated_risk_score: float
    risk_reduction_pct: float
    baseline_kink_wobble: float
    mitigated_kink_wobble: float
    kink_suppression_pct: float
    baseline_divertor_heat_mw_m2: float
    mitigated_divertor_heat_mw_m2: float
    radiated_energy_fraction: float
    unmitigated_runaway_current_ma: float
    mitigated_runaway_current_ma: float
    runaway_suppression_pct: float
    unmitigated_halo_force_mn: float
    mitigated_halo_force_mn: float
    effective_troyon_limit: float
    vessel_integrity_verdict: Literal["PROTECTED", "ELEVATED_STRESS", "THERMAL_QUENCH_HAZARD"]
    timeline: list[QuenchTimelinePoint]


class ImasExportRequest(BaseModel):
    shot_number: int = Field(default=134173, ge=1, le=9999999)
    run_id: int = Field(default=1, ge=1, le=9999)
    plasma: PlasmaSimulationRequest = Field(default_factory=PlasmaSimulationRequest)
    mgi_neon_kpa_m3: float = Field(default=4.5, ge=0.0, le=15.0)
    saddle_coil_current_ka: float = Field(default=45.0, ge=0.0, le=120.0)


class ImasExportResponse(BaseModel):
    imas_version: str
    shot_number: int
    run_id: int
    discharge_sha256: str
    ids_payload: dict


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    physics_models: list[str]
    presets_available: list[str]
