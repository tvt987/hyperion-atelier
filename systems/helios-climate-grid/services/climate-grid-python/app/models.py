"""Pydantic v2 request and response schemas for Helios Climate Grid API v4.0."""

from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field, model_validator


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    betz_limit: float
    earth_omega_rad_s: float


class AtmosphereRequest(BaseModel):
    latitude_deg: float = Field(default=45.0, ge=-80.0, le=80.0)
    pressure_gradient_hpa_per_100km: float = Field(default=2.2, ge=0.2, le=12.0)
    altitude_km: float = Field(default=10.5, ge=0.0, le=16.0)
    rossby_wavenumber: int = Field(default=5, ge=2, le=9)
    meridional_wavenumber: float = Field(default=1.2, ge=0.2, le=4.0)
    cyclone_central_pressure_hpa: float = Field(default=948.0, ge=870.0, le=1013.0)
    ambient_pressure_hpa: float = Field(default=1013.25, ge=990.0, le=1035.0)
    ensemble_members: int = Field(default=51, ge=10, le=200)
    jet_base_speed_ms: float = Field(default=48.0, ge=15.0, le=95.0)


class EnsembleDaySkill(BaseModel):
    lead_day: int
    nwp_rmse_m: float
    ai_rmse_m: float
    nwp_acc: float
    ai_acc: float
    nwp_crps_m: float
    ai_crps_m: float
    acc_gain: float
    ai_spread_m: float = 0.0


class HollandRadialPoint(BaseModel):
    radius_km: float
    wind_ms: float
    pressure_hpa: float


class AtmosphereResponse(BaseModel):
    latitude_deg: float
    air_density_kg_m3: float
    coriolis_f_rad_s: float
    coriolis_deflection: Literal["RIGHT_NORTHERN", "LEFT_SOUTHERN"]
    geostrophic_wind_ms: float
    geostrophic_wind_kmh: float
    rossby_beta_m_s: float
    rossby_wavelength_km: float
    rossby_phase_speed_ms: float
    jetstream_curvature_e6: float
    synoptic_regime: Literal[
        "BLOCKING_OMEGA",
        "RETROGRADING_TROUGH",
        "ZONAL_JET_SURGE",
        "PROGRESSIVE_ROSSBY",
    ]
    cyclone_pressure_deficit_hpa: float
    cyclone_peak_wind_ms: float
    cyclone_peak_wind_kmh: float
    cyclone_rmw_km: float
    cyclone_category: str
    holland_b: float
    holland_peak_wind_ms: float
    cyclone_radial_profile: list[HollandRadialPoint]
    ensemble_skill: list[EnsembleDaySkill]
    nwp_skillful_days: float
    ai_skillful_days: float
    skill_horizon_gain_days: float
    day5_rmse_reduction_pct: float


class WakeArrayRequest(BaseModel):
    freestream_wind_ms: float = Field(default=9.8, ge=3.0, le=28.0)
    rows: int = Field(default=4, ge=2, le=8)
    cols: int = Field(default=5, ge=2, le=8)
    rotor_diameter_m: float = Field(default=236.0, ge=80.0, le=280.0)
    streamwise_spacing_d: float = Field(default=6.2, ge=3.0, le=12.0)
    crosswind_spacing_d: float = Field(default=4.5, ge=2.5, le=10.0)
    wake_decay_k: float = Field(default=0.05, ge=0.02, le=0.12)
    thrust_coeff_ct: float = Field(default=0.82, ge=0.10, le=0.95)
    power_coeff_cp: float = Field(default=0.48, ge=0.10, le=0.75)
    rated_power_mw: float = Field(default=15.0, ge=2.0, le=25.0)
    air_density_kg_m3: float = Field(default=1.225, ge=0.90, le=1.40)
    layout: Literal["aligned", "staggered"] = Field(default="aligned")
    yaw_steering_enabled: bool = Field(default=True)
    yaw_angle_deg: float = Field(default=18.5, ge=0.0, le=30.0)
    wind_direction_deg: float = Field(default=0.0, ge=-45.0, le=45.0)


class TurbineState(BaseModel):
    turbine_id: str
    row: int
    col: int
    x_m: float
    y_m: float
    yaw_deg: float
    inflow_ms: float
    wake_deficit_pct: float
    power_mw: float
    wake_cone_end_radius_m: float
    wake_deflection_m: float


class WakeArrayResponse(BaseModel):
    layout: Literal["aligned", "staggered"]
    yaw_steering_enabled: bool
    turbine_count: int
    installed_capacity_mw: float
    total_power_mw: float
    baseline_aligned_power_mw: float
    aligned_yaw_steered_power_mw: float
    staggered_yaw_steered_power_mw: float
    ideal_unwaked_power_mw: float
    wake_loss_pct: float
    yaw_steering_aep_gain_pct: float
    total_gain_vs_aligned_pct: float
    staggered_bonus_gain_pct: float
    annual_energy_gwh: float
    baseline_aep_gwh: float
    aep_gain_gwh: float
    capacity_factor_pct: float
    avg_inflow_ms: float
    min_inflow_ms: float
    max_deficit_pct: float
    betz_limit: float
    effective_cp: float
    betz_capped: bool
    turbines: list[TurbineState]


class GridBalanceRequest(BaseModel):
    wind_capacity_gw: float = Field(default=6.4, ge=0.5, le=40.0)
    solar_capacity_gw: float = Field(default=4.8, ge=0.0, le=40.0)
    hydro_capacity_gw: float = Field(default=0.0, ge=0.0, le=20.0)
    bess_power_gw: float = Field(default=2.5, ge=0.1, le=20.0)
    bess_energy_gwh: float = Field(default=10.0, ge=0.5, le=100.0)
    initial_soc_pct: float = Field(default=45.0, ge=10.0, le=95.0)
    min_soc_pct: float = Field(default=10.0, ge=5.0, le=40.0)
    max_soc_pct: float = Field(default=95.0, ge=60.0, le=100.0)
    round_trip_efficiency: float = Field(default=0.90, ge=0.70, le=0.98)
    peak_demand_gw: float = Field(default=10.8, ge=2.0, le=60.0)
    cloud_cover_pct: float = Field(default=18.0, ge=0.0, le=100.0)
    wind_capacity_factor: float = Field(default=0.62, ge=0.10, le=0.95)
    wake_steering_boost_pct: float = Field(default=11.45, ge=0.0, le=50.0)

    @model_validator(mode="after")
    def validate_soc_bounds(self) -> "GridBalanceRequest":
        if self.min_soc_pct >= self.max_soc_pct:
            raise ValueError("min_soc_pct must be strictly less than max_soc_pct")
        if not (self.min_soc_pct <= self.initial_soc_pct <= self.max_soc_pct):
            raise ValueError("initial_soc_pct must lie within [min_soc_pct, max_soc_pct]")
        return self


class HourlyDispatchPoint(BaseModel):
    hour: int
    demand_gw: float
    offshore_wind_gw: float
    solar_pv_gw: float
    hydro_gw: float = 0.0
    bess_charge_gw: float
    bess_discharge_gw: float
    curtailment_gw: float
    residual_firming_gw: float
    soc_pct: float
    soc_mwh: float
    bess_charge_mwh: float
    bess_discharge_mwh: float
    bess_conservation_error_mwh: float
    grid_frequency_hz: float


class GridBalanceResponse(BaseModel):
    hourly: list[HourlyDispatchPoint]
    total_demand_gwh: float
    total_wind_gwh: float
    total_solar_gwh: float
    total_hydro_gwh: float = 0.0
    total_bess_charged_gwh: float
    total_bess_discharged_gwh: float
    total_curtailment_gwh: float
    total_residual_firming_gwh: float
    renewable_penetration_pct: float
    curtailment_rate_pct: float
    bess_cycles: float
    avoided_co2_kt: float
    end_soc_pct: float
    max_bess_conservation_error_mwh: float
    max_frequency_deviation_mhz: float
    grid_stability_grade: Literal["OPTIMAL_TIER_1", "STABLE_NOMINAL", "RESERVE_WATCH"]


class ExportForecastRequest(BaseModel):
    scenario_name: str = Field(default="HELIOS-NORTH-SEA-2026", min_length=3, max_length=64)
    origin_lat_deg: float = Field(default=54.15, ge=-70.0, le=70.0)
    origin_lon_deg: float = Field(default=2.85, ge=-180.0, le=180.0)
    atmosphere: AtmosphereRequest = Field(default_factory=AtmosphereRequest)
    wake_array: WakeArrayRequest = Field(default_factory=WakeArrayRequest)
    grid_balance: GridBalanceRequest = Field(default_factory=GridBalanceRequest)


class ExportForecastResponse(BaseModel):
    schema_version: str
    scenario_name: str
    generated_at_utc: str
    netcdf_metadata: dict[str, Any]
    geojson: dict[str, Any]
    summary: dict[str, Any]
