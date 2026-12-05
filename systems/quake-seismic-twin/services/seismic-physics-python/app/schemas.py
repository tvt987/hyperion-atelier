"""Pydantic v2 request and response schemas for QuakeSeismic v3.0 API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator

FaultType = Literal["strike_slip", "reverse", "normal"]
AlertTier = Literal["CRITICAL_SHUTDOWN", "STRONG_WARNING", "ADVISORY", "MONITORING"]
DamageState = Literal[
    "OPERATIONAL",
    "IMMEDIATE_OCCUPANCY",
    "LIFE_SAFETY",
    "COLLAPSE_PREVENTION",
    "STRUCTURAL_FAILURE",
]


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    standards: list[str]
    timestamp_utc: str


class RuptureRequest(BaseModel):
    event_name: str = Field(default="San Andreas Strike-Slip", min_length=1, max_length=120)
    fault_length_km: float = Field(default=65.0, ge=5.0, le=500.0)
    fault_width_km: float = Field(default=18.0, ge=4.0, le=150.0)
    average_slip_m: float = Field(default=2.8, ge=0.05, le=30.0)
    shear_modulus_gpa: float = Field(default=32.0, ge=15.0, le=50.0)
    focal_depth_km: float = Field(default=12.0, ge=2.0, le=100.0)
    epicentral_distance_km: float = Field(default=38.0, ge=2.0, le=250.0)
    vs30_m_s: float = Field(default=260.0, ge=120.0, le=1500.0)
    fault_type: FaultType = Field(default="strike_slip")
    vp_km_s: float = Field(default=6.0, ge=4.5, le=8.0)
    vs_km_s: float = Field(default=3.5, ge=2.4, le=4.8)
    latitude: float = Field(default=37.7749, ge=-90.0, le=90.0)
    longitude: float = Field(default=-122.4194, ge=-180.0, le=180.0)

    @model_validator(mode="after")
    def validate_wave_velocities(self) -> "RuptureRequest":
        if self.vp_km_s <= self.vs_km_s * 1.35:
            raise ValueError("P-wave velocity (vp_km_s) must exceed 1.35 * S-wave velocity (vs_km_s)")
        return self


class AttenuationPoint(BaseModel):
    distance_km: float
    hypocentral_distance_km: float
    pga_g: float
    pga_rock_g: float
    pgv_cm_s: float
    mmi: float
    mmi_roman: str
    eew_lead_time_s: float


class RuptureResponse(BaseModel):
    event_name: str
    fault_type: FaultType
    rupture_area_km2: float
    seismic_moment_nm: float
    seismic_moment_dyn_cm: float
    moment_magnitude: float
    radiated_energy_j: float
    tnt_equivalent_kt: float
    rupture_duration_s: float
    stress_drop_mpa: float
    hypocentral_distance_km: float
    site_amplification_factor: float
    pga_rock_g: float
    pga_g: float
    pgv_cm_s: float
    mmi: float
    mmi_roman: str
    shaking_label: str
    soil_class_nehrp: str
    attenuation_profile: list[AttenuationPoint]


class EarlyWarningRequest(BaseModel):
    epicentral_distance_km: float = Field(default=38.0, ge=2.0, le=250.0)
    focal_depth_km: float = Field(default=12.0, ge=2.0, le=100.0)
    vp_km_s: float = Field(default=6.0, ge=4.5, le=8.0)
    vs_km_s: float = Field(default=3.5, ge=2.4, le=4.8)
    moment_magnitude: float = Field(default=7.0, ge=4.0, le=9.5)
    vs30_m_s: float = Field(default=260.0, ge=120.0, le=1500.0)
    fault_type: FaultType = Field(default="strike_slip")
    detection_latency_s: float = Field(default=2.5, ge=0.5, le=10.0)

    @model_validator(mode="after")
    def validate_wave_velocities(self) -> "EarlyWarningRequest":
        if self.vp_km_s <= self.vs_km_s * 1.35:
            raise ValueError("P-wave velocity (vp_km_s) must exceed 1.35 * S-wave velocity (vs_km_s)")
        return self


class SeismogramSample(BaseModel):
    time_s: float
    z_g: float
    n_g: float
    e_g: float


class MitigationAction(BaseModel):
    system_id: str
    label: str
    required_lead_s: float
    status: Literal["TRIGGERED", "BLIND_ZONE", "STANDBY"]
    margin_s: float


class EarlyWarningResponse(BaseModel):
    hypocentral_distance_km: float
    p_arrival_s: float
    s_arrival_s: float
    surface_arrival_s: float
    sp_interval_s: float
    detection_latency_s: float
    net_warning_lead_s: float
    blind_zone_radius_km: float
    in_blind_zone: bool
    pga_g: float
    pgv_cm_s: float
    mmi: float
    mmi_roman: str
    alert_tier: AlertTier
    mitigation_actions: list[MitigationAction]
    seismogram: list[SeismogramSample]


class BuildingIsolationRequest(BaseModel):
    pga_g: float = Field(default=0.25, ge=0.01, le=2.5)
    moment_magnitude: float = Field(default=7.0, ge=4.0, le=9.5)
    vs30_m_s: float = Field(default=260.0, ge=120.0, le=1500.0)
    stories: int = Field(default=10, ge=3, le=24)
    story_height_m: float = Field(default=3.6, ge=2.8, le=5.0)
    story_mass_tons: float = Field(default=420.0, ge=100.0, le=2000.0)
    isolator_period_s: float = Field(default=2.6, ge=1.8, le=3.8)
    isolator_damping_ratio: float = Field(default=0.20, ge=0.08, le=0.35)


class StoryResponse(BaseModel):
    story: int
    elevation_m: float
    fixed_displacement_cm: float
    isolated_displacement_cm: float
    fixed_drift_pct: float
    isolated_drift_pct: float
    fixed_floor_accel_g: float
    isolated_floor_accel_g: float


class SpectrumPoint(BaseModel):
    period_s: float
    sa_fixed_damping_g: float
    sa_isolated_damping_g: float


class BuildingIsolationResponse(BaseModel):
    stories: int
    total_height_m: float
    fixed_period_s: float
    isolated_period_s: float
    period_shift_ratio: float
    corner_period_tc_s: float
    sa_fixed_g: float
    sa_isolated_g: float
    fixed_base_shear_kn: float
    isolated_base_shear_kn: float
    base_shear_reduction_pct: float
    fixed_peak_drift_pct: float
    isolated_peak_drift_pct: float
    drift_reduction_pct: float
    fixed_peak_roof_accel_g: float
    isolated_peak_roof_accel_g: float
    accel_reduction_pct: float
    isolator_displacement_cm: float
    moat_clearance_required_cm: float
    fixed_damage_state: DamageState
    isolated_damage_state: DamageState
    story_profiles: list[StoryResponse]
    response_spectrum: list[SpectrumPoint]


class ExportQuakeMLRequest(BaseModel):
    rupture: RuptureRequest = Field(default_factory=RuptureRequest)
    detection_latency_s: float = Field(default=2.5, ge=0.5, le=10.0)
    stories: int = Field(default=10, ge=3, le=24)
    isolator_period_s: float = Field(default=2.6, ge=1.8, le=3.8)
    isolator_damping_ratio: float = Field(default=0.20, ge=0.08, le=0.35)
    origin_time_utc: str = Field(default="2026-12-04T08:30:00Z", min_length=10, max_length=40)


class ExportQuakeMLResponse(BaseModel):
    event_id: str
    moment_magnitude: float
    mmi_roman: str
    pga_g: float
    sha256_digest: str
    quakeml_sha256: str
    quakeml_xml: str
    geojson_shakemap: dict


class OptimizeIsolationRequest(BaseModel):
    pga_g: float = Field(default=0.278, ge=0.01, le=2.5)
    moment_magnitude: float = Field(default=7.31, ge=4.0, le=9.5)
    vs30_m_s: float = Field(default=260.0, ge=120.0, le=1500.0)
    stories: int = Field(default=10, ge=3, le=24)
    story_height_m: float = Field(default=3.6, ge=2.8, le=5.0)
    story_mass_tons: float = Field(default=420.0, ge=100.0, le=2000.0)
    max_moat_clearance_cm: float = Field(default=48.0, ge=10.0, le=180.0)


class OptimizeIsolationPoint(BaseModel):
    period_s: float
    damping_ratio: float
    isolated_peak_drift_pct: float
    drift_reduction_pct: float
    isolator_displacement_cm: float
    moat_clearance_required_cm: float
    feasible: bool


class OptimizeIsolationResponse(BaseModel):
    max_moat_clearance_cm: float
    optimal_period_s: float
    optimal_damping_ratio: float
    optimal_drift_pct: float
    optimal_drift_reduction_pct: float
    optimal_moat_clearance_cm: float
    feasible_count: int
    candidates: list[OptimizeIsolationPoint]
