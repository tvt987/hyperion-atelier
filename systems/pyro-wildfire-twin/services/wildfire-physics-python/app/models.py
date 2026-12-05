"""Pydantic v2 schemas for PyroTwin v3.0 Rothermel Wildfire Physics & Tanker Dispatch API."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field

FuelModelId = Literal[
    "FM1_SHORT_GRASS",
    "FM4_CHAPARRAL",
    "FM8_TIMBER_LITTER",
    "FM12_SLASH",
]

DispatchStrategy = Literal["BALANCED", "VLAT_HEAVY", "RAPID_ATTACK"]


class FuelModelSpec(BaseModel):
    id: FuelModelId
    anderson_code: int
    name_en: str
    name_vi: str
    category: str
    w0_lb_ft2: float = Field(..., gt=0, description="Ovendry fine fuel load (lb/ft^2)")
    w0_kg_m2: float = Field(..., gt=0, description="Ovendry fine fuel load (kg/m^2)")
    sav_ft_inv: float = Field(..., gt=0, description="Surface-area-to-volume ratio sigma (1/ft)")
    bed_depth_ft: float = Field(..., gt=0, description="Fuel bed depth delta (ft)")
    bed_depth_m: float = Field(..., gt=0, description="Fuel bed depth delta (m)")
    moisture_extinction: float = Field(..., gt=0, lt=1, description="Moisture of extinction M_x (fraction)")
    heat_content_btu_lb: float = Field(..., gt=0, description="Low heat content h (Btu/lb)")
    particle_density_lb_ft3: float = Field(..., gt=0, description="Ovendry particle density rho_p (lb/ft^3)")
    wind_adjustment_factor: float = Field(..., gt=0, le=1, description="20-ft to midflame wind adjustment factor")
    typical_behavior: str


class SpreadSimulationRequest(BaseModel):
    fuel_model_id: FuelModelId = Field(default="FM4_CHAPARRAL")
    wind_speed_kmh: float = Field(default=24.0, ge=0.0, le=100.0, description="20-ft open wind speed (km/h)")
    wind_azimuth_deg: float = Field(default=45.0, ge=0.0, le=360.0, description="Downwind spread heading (deg)")
    slope_deg: float = Field(default=16.0, ge=0.0, le=45.0, description="Terrain slope inclination (deg)")
    fuel_moisture_pct: float = Field(default=7.0, ge=2.0, le=40.0, description="Dead fine fuel moisture (%)")
    ambient_temp_c: float = Field(default=34.0, ge=0.0, le=55.0, description="Ambient dry-bulb temperature (C)")
    relative_humidity_pct: float = Field(default=18.0, ge=5.0, le=95.0, description="Ambient relative humidity (%)")
    duration_minutes: int = Field(default=120, ge=10, le=360, description="Simulation duration (minutes)")
    retardant_deployed: bool = Field(default=True, description="Whether aerial Phos-Chek retardant barrier is active")
    retardant_drop_distance_m: float = Field(
        default=680.0, ge=150.0, le=3000.0, description="Retardant corridor distance downwind from ignition (m)"
    )
    retardant_coverage_level: int = Field(
        default=5, ge=1, le=8, description="USFS Phos-Chek coverage level (1-8 gal/100ft^2)"
    )


class RothermelIntermediates(BaseModel):
    net_fuel_load_lb_ft2: float
    bulk_density_lb_ft3: float
    packing_ratio_beta: float
    optimum_packing_ratio: float
    relative_packing_ratio: float
    reaction_velocity_per_min: float
    moisture_damping_eta_m: float
    mineral_damping_eta_s: float
    reaction_intensity_btu_ft2_min: float
    reaction_intensity_kw_m2: float
    propagating_flux_ratio_xi: float
    midflame_wind_ft_min: float
    midflame_wind_kmh: float
    wind_coefficient_phi_w: float
    slope_coefficient_phi_s: float
    effective_heating_number: float
    heat_of_preignition_btu_lb: float
    residence_time_min: float
    heat_per_unit_area_kj_m2: float


class TimelinePoint(BaseModel):
    minute: int
    head_distance_uncontained_m: float
    head_distance_contained_m: float
    burned_area_uncontained_ha: float
    burned_area_contained_ha: float
    perimeter_uncontained_m: float
    perimeter_contained_m: float
    hectares_saved: float


class SpreadSimulationResponse(BaseModel):
    fuel_model: FuelModelSpec
    extinguished: bool
    rate_of_spread_m_min: float
    rate_of_spread_km_h: float
    backing_ros_m_min: float
    flanking_ros_m_min: float
    byram_intensity_kw_m: float
    flame_length_m: float
    spotting_distance_m: float
    spot_ignition_probability: float
    length_to_breadth_ratio: float
    suppression_class: Literal["DIRECT_HAND", "DOZER_SEAT", "LAT_VLAT_INDIRECT", "EXTREME_CROWN"]
    final_head_distance_uncontained_m: float
    final_head_distance_contained_m: float
    final_area_uncontained_ha: float
    final_area_contained_ha: float
    hectares_saved: float
    containment_effectiveness_pct: float
    intermediates: RothermelIntermediates
    timeline: list[TimelinePoint]
    sha256_digest: str


class TankerDispatchRequest(BaseModel):
    fuel_model_id: FuelModelId = Field(default="FM4_CHAPARRAL")
    wind_speed_kmh: float = Field(default=24.0, ge=0.0, le=100.0)
    slope_deg: float = Field(default=16.0, ge=0.0, le=45.0)
    fuel_moisture_pct: float = Field(default=7.0, ge=2.0, le=40.0)
    ambient_temp_c: float = Field(default=34.0, ge=0.0, le=55.0)
    relative_humidity_pct: float = Field(default=18.0, ge=5.0, le=95.0)
    retardant_drop_distance_m: float = Field(default=680.0, ge=150.0, le=3000.0)
    retardant_coverage_level: int = Field(default=5, ge=1, le=8)
    airtanker_base_distance_km: float = Field(default=48.0, ge=5.0, le=250.0)
    strategy: DispatchStrategy = Field(default="BALANCED")


class TankerAllocation(BaseModel):
    aircraft_id: str
    model_name: str
    role: str
    sorties: int
    capacity_liters: int
    total_retardant_liters: int
    swath_width_m: float
    line_length_per_drop_m: float
    total_line_length_m: float
    eta_first_drop_min: float
    turnaround_min: float
    estimated_cost_usd: int


class TankerDispatchResponse(BaseModel):
    strategy: DispatchStrategy
    required_line_length_m: float
    deployed_line_length_m: float
    required_coverage_level: int
    applied_coverage_level: int
    phos_chek_liters_per_m2: float
    fire_arrival_eta_min: float
    first_drop_eta_min: float
    arrival_margin_min: float
    spotting_breach_risk_pct: float
    barrier_holding_probability_pct: float
    containment_status: Literal["HOLDING_HIGH", "MARGINAL_REINFORCE", "BREACH_LIKELY"]
    total_sorties: int
    total_retardant_liters: int
    total_mission_cost_usd: int
    allocations: list[TankerAllocation]
    tactical_recommendation: str
    sha256_digest: str


class ExportGeoJsonRequest(SpreadSimulationRequest):
    origin_lat: float = Field(default=38.7420, ge=-80.0, le=80.0)
    origin_lon: float = Field(default=-120.4180, ge=-180.0, le=180.0)
    incident_name: str = Field(default="SIERRA-RIDGE-048", min_length=3, max_length=64)


class CapAlertMetadata(BaseModel):
    identifier: str
    sender: str
    status: Literal["Actual", "Exercise"]
    msg_type: Literal["Alert"]
    event: str
    urgency: Literal["Immediate", "Expected", "Future"]
    severity: Literal["Extreme", "Severe", "Moderate", "Minor"]
    certainty: Literal["Observed", "Likely"]
    evacuation_radius_m: float
    headline: str
    instruction: str


class ExportGeoJsonResponse(BaseModel):
    incident_name: str
    cap_alert: CapAlertMetadata
    geojson: dict
    summary: dict
    sha256_digest: str


class HealthResponse(BaseModel):
    status: Literal["healthy"]
    service: str
    version: str
    engine: str
    fuel_models_loaded: int


class UncertaintyBandPoint(BaseModel):
    minute: int
    p10_head_m: float
    p50_head_m: float
    p90_head_m: float
    p10_area_ha: float
    p50_area_ha: float
    p90_area_ha: float
    p50_contained_area_ha: float


class ForecastUncertaintyResponse(BaseModel):
    fuel_model_id: FuelModelId
    p10_ros_m_min: float
    p50_ros_m_min: float
    p90_ros_m_min: float
    p10_final_area_ha: float
    p50_final_area_ha: float
    p90_final_area_ha: float
    p50_contained_area_ha: float
    bands: list[UncertaintyBandPoint]
    sha256_digest: str
