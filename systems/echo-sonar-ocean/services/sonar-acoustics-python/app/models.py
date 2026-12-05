"""Pydantic v2 request and response models for Echo Sonar v3.0 API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


OceanProvince = Literal[
    "PACIFIC_TEMPERATE",
    "NORTH_ATLANTIC_DEEP",
    "EQUATORIAL_TRENCH",
    "POLAR_ARCTIC_DUCT",
]

SitePreset = Literal[
    "MARIANA_HYDROTHERMAL",
    "MID_ATLANTIC_RIDGE",
    "SUBMARINE_CANYON",
]

SpreadingMode = Literal["SPHERICAL", "DUCTED"]

RayClass = Literal[
    "SOFAR_DUCTED",
    "SURFACE_DUCT",
    "CONVERGENCE_ZONE",
    "BOTTOM_BOUNCE",
]


class HealthResponse(BaseModel):
    service: str
    version: str
    status: Literal["ok"]
    physics_models: list[str]
    endpoints: list[str]


class SoundSpeedRequest(BaseModel):
    province: OceanProvince = "PACIFIC_TEMPERATE"
    max_depth_m: float = Field(default=4000.0, ge=500.0, le=8000.0)
    depth_step_m: float = Field(default=100.0, ge=25.0, le=500.0)
    surface_temp_c: float | None = Field(default=None, ge=-2.0, le=30.0)
    surface_salinity_psu: float | None = Field(default=None, ge=25.0, le=40.0)
    mixed_layer_depth_m: float | None = Field(default=None, ge=10.0, le=400.0)
    thermocline_scale_m: float | None = Field(default=None, ge=100.0, le=1200.0)


class SoundSpeedSample(BaseModel):
    depth_m: float
    temperature_c: float
    salinity_psu: float
    sound_speed_ms: float
    gradient_s_inv: float


class SoundSpeedResponse(BaseModel):
    province: OceanProvince
    surface_speed_ms: float
    bottom_speed_ms: float
    sofar_axis_depth_m: float
    sofar_min_speed_ms: float
    sonic_layer_depth_m: float
    thermocline_max_gradient_s_inv: float
    critical_depth_m: float | None
    samples: list[SoundSpeedSample]


class RayTraceRequest(BaseModel):
    province: OceanProvince = "PACIFIC_TEMPERATE"
    source_depth_m: float = Field(default=950.0, ge=10.0, le=3800.0)
    max_depth_m: float = Field(default=4000.0, ge=1000.0, le=8000.0)
    max_range_km: float = Field(default=40.0, ge=5.0, le=80.0)
    fan_half_angle_deg: float = Field(default=14.0, ge=2.0, le=28.0)
    num_rays: int = Field(default=15, ge=3, le=31)
    step_m: float = Field(default=100.0, ge=25.0, le=250.0)
    surface_temp_c: float | None = Field(default=None, ge=-2.0, le=30.0)
    surface_salinity_psu: float | None = Field(default=None, ge=25.0, le=40.0)
    mixed_layer_depth_m: float | None = Field(default=None, ge=10.0, le=400.0)
    thermocline_scale_m: float | None = Field(default=None, ge=100.0, le=1200.0)


class RayPoint(BaseModel):
    range_km: float
    depth_m: float


class TracedRay(BaseModel):
    launch_angle_deg: float
    snell_parameter: float
    max_snell_drift: float
    ray_class: RayClass
    turning_points: int
    surface_bounces: int
    bottom_bounces: int
    min_depth_m: float
    max_depth_m: float
    travel_time_s: float
    points: list[RayPoint]


class ShadowZoneSummary(BaseModel):
    detected: bool
    start_range_km: float
    end_range_km: float
    depth_band_min_m: float
    depth_band_max_m: float
    shadow_fraction: float


class RayTraceResponse(BaseModel):
    province: OceanProvince
    source_depth_m: float
    source_sound_speed_ms: float
    sofar_axis_depth_m: float
    sofar_min_speed_ms: float
    sofar_trapped_count: int
    sofar_trapped_ratio: float
    bottom_bounce_count: int
    max_snell_invariant_drift: float
    shadow_zone: ShadowZoneSummary
    rays: list[TracedRay]


class AuvSwathRequest(BaseModel):
    site_preset: SitePreset = "MARIANA_HYDROTHERMAL"
    frequency_khz: float = Field(default=120.0, ge=12.0, le=400.0)
    source_level_db: float = Field(default=224.0, ge=180.0, le=245.0)
    target_strength_db: float = Field(default=-12.0, ge=-40.0, le=25.0)
    sea_state: int = Field(default=3, ge=0, le=6)
    bandwidth_hz: float = Field(default=4000.0, ge=100.0, le=50000.0)
    directivity_index_db: float = Field(default=22.0, ge=0.0, le=40.0)
    detection_threshold_db: float = Field(default=12.0, ge=3.0, le=30.0)
    target_range_m: float = Field(default=600.0, ge=20.0, le=12000.0)
    spreading_mode: SpreadingMode = "SPHERICAL"
    auv_altitude_m: float = Field(default=120.0, ge=25.0, le=400.0)
    swath_angle_deg: float = Field(default=120.0, ge=40.0, le=155.0)
    num_beams: int = Field(default=256, ge=32, le=512)
    beamwidth_across_deg: float = Field(default=1.0, ge=0.3, le=3.0)
    beamwidth_along_deg: float = Field(default=1.2, ge=0.3, le=3.5)
    auv_speed_ms: float = Field(default=2.0, ge=0.5, le=4.5)
    overlap_pct: float = Field(default=20.0, ge=0.0, le=50.0)
    battery_kwh: float = Field(default=48.0, ge=5.0, le=200.0)
    auv_y_m: float = Field(default=0.0, ge=-600.0, le=600.0)
    local_sound_speed_ms: float = Field(default=1508.0, ge=1440.0, le=1580.0)


class SnrRangePoint(BaseModel):
    range_m: float
    transmission_loss_db: float
    echo_level_db: float
    snr_db: float
    signal_excess_db: float


class FrequencyTradeoffPoint(BaseModel):
    frequency_khz: float
    absorption_db_per_km: float
    ambient_noise_db: float
    max_detection_range_m: float


class SonarBudgetResult(BaseModel):
    frequency_khz: float
    absorption_db_per_km: float
    ambient_noise_spectral_db: float
    ambient_noise_level_db: float
    noise_minus_di_db: float
    target_range_m: float
    transmission_loss_db: float
    echo_level_db: float
    snr_db: float
    signal_excess_db: float
    detected: bool
    max_detection_range_m: float
    snr_curve: list[SnrRangePoint]
    frequency_tradeoff: list[FrequencyTradeoffPoint]


class BeamSounding(BaseModel):
    beam_index: int
    beam_angle_deg: float
    across_track_m: float
    seabed_depth_m: float
    slant_range_m: float
    footprint_across_m: float
    beam_snr_db: float
    backscatter_db: float


class SwathGeometryResult(BaseModel):
    site_preset: SitePreset
    auv_altitude_m: float
    auv_depth_m: float
    nadir_seabed_depth_m: float
    swath_angle_deg: float
    swath_width_m: float
    swath_to_altitude_ratio: float
    outer_slant_range_m: float
    outer_grazing_angle_deg: float
    nadir_footprint_across_m: float
    outer_footprint_across_m: float
    nadir_footprint_along_m: float
    max_ping_rate_hz: float
    along_track_ping_spacing_m: float
    area_coverage_rate_km2_hr: float
    endurance_hours: float
    max_survey_area_km2: float
    propulsion_power_w: float
    beams: list[BeamSounding]


class AuvSwathResponse(BaseModel):
    sonar_budget: SonarBudgetResult
    swath_geometry: SwathGeometryResult


class ExportBathymetryRequest(BaseModel):
    site_preset: SitePreset = "MARIANA_HYDROTHERMAL"
    grid_size: int = Field(default=24, ge=8, le=64)
    extent_m: float = Field(default=1200.0, ge=400.0, le=4000.0)
    origin_lat_deg: float = Field(default=11.3733, ge=-85.0, le=85.0)
    origin_lon_deg: float = Field(default=142.5917, ge=-180.0, le=180.0)
    auv_altitude_m: float = Field(default=120.0, ge=25.0, le=400.0)
    swath_angle_deg: float = Field(default=120.0, ge=40.0, le=155.0)
    overlap_pct: float = Field(default=20.0, ge=0.0, le=50.0)


class GeoTiffMetadata(BaseModel):
    driver: Literal["GTiff"]
    crs_epsg: str
    crs_wkt: str
    width: int
    height: int
    pixel_size_m: float
    geotransform: list[float]
    nodata_value: float
    dtype: Literal["Float32"]
    vertical_datum: str
    units: Literal["meters_below_msl"]


class BathymetryStats(BaseModel):
    min_depth_m: float
    max_depth_m: float
    mean_depth_m: float
    std_dev_m: float
    relief_m: float
    sounding_count: int


class TrackWaypoint(BaseModel):
    line_id: int
    x_m: float
    y_m: float
    lat_deg: float
    lon_deg: float
    auv_depth_m: float


class ExportBathymetryResponse(BaseModel):
    site_preset: SitePreset
    geotiff_metadata: GeoTiffMetadata
    stats: BathymetryStats
    elevation_grid_m: list[list[float]]
    survey_track: list[TrackWaypoint]
    xyz_preview_lines: list[str]
    xyz_total_points: int


BeaconVerdict = Literal[
    "SOFAR_DUCT_HIT",
    "DIRECT_OR_BOUNCE_HIT",
    "ACOUSTIC_SHADOW_ZONE",
]


class MunkBenchmarkRequest(BaseModel):
    province: OceanProvince = "PACIFIC_TEMPERATE"
    max_depth_m: float = Field(default=4000.0, ge=500.0, le=8000.0)
    depth_step_m: float = Field(default=100.0, ge=25.0, le=500.0)
    c_axis_ms: float = Field(default=1500.0, ge=1450.0, le=1540.0)
    z_axis_m: float = Field(default=1300.0, ge=400.0, le=2500.0)
    scale_depth_m: float = Field(default=1300.0, ge=400.0, le=2500.0)
    epsilon: float = Field(default=0.00737, ge=0.001, le=0.02)


class MunkSample(BaseModel):
    depth_m: float
    munk_speed_ms: float
    munk_gradient_s_inv: float
    mackenzie_speed_ms: float
    delta_ms: float


class MunkBenchmarkResponse(BaseModel):
    province: OceanProvince
    c_axis_ms: float
    z_axis_m: float
    scale_depth_m: float
    epsilon: float
    rms_delta_ms: float
    max_abs_delta_ms: float
    samples: list[MunkSample]


class BeaconEvalRequest(BaseModel):
    province: OceanProvince = "PACIFIC_TEMPERATE"
    source_depth_m: float = Field(default=980.0, ge=10.0, le=3800.0)
    target_range_km: float = Field(default=18.0, ge=0.5, le=60.0)
    target_depth_m: float = Field(default=1050.0, ge=20.0, le=4000.0)
    max_depth_m: float = Field(default=4000.0, ge=1000.0, le=8000.0)
    fan_half_angle_deg: float = Field(default=13.0, ge=2.0, le=28.0)
    num_rays: int = Field(default=15, ge=3, le=31)
    frequency_khz: float = Field(default=12.0, ge=1.0, le=400.0)
    source_level_db: float = Field(default=224.0, ge=180.0, le=245.0)
    target_strength_db: float = Field(default=-10.0, ge=-40.0, le=25.0)
    sea_state: int = Field(default=3, ge=0, le=6)
    directivity_index_db: float = Field(default=22.0, ge=0.0, le=40.0)
    detection_threshold_db: float = Field(default=12.0, ge=3.0, le=30.0)
    surface_temp_c: float | None = Field(default=None, ge=-2.0, le=30.0)
    mixed_layer_depth_m: float | None = Field(default=None, ge=10.0, le=400.0)


class BeaconEvalResponse(BaseModel):
    province: OceanProvince
    target_range_km: float
    target_depth_m: float
    verdict: BeaconVerdict
    min_ray_miss_m: float
    closest_ray_class: RayClass
    closest_launch_angle_deg: float
    arrival_time_s: float
    slant_range_m: float
    transmission_loss_db: float
    signal_excess_db: float
    detected: bool
    max_snell_invariant_drift: float
