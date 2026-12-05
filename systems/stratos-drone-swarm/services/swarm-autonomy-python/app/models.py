from __future__ import annotations

from enum import Enum
from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator


class FormationType(str, Enum):
    V_WEDGE = "v_wedge"
    GEODESIC_DOME = "geodesic_dome"
    SEARCH_GRID = "search_grid"
    ORBIT_RING = "orbit_ring"


class NavMode(str, Enum):
    GPS_FUSED = "GPS_FUSED"
    UWB_SLAM_FALLBACK = "UWB_SLAM_FALLBACK"
    DEAD_RECKONING_GUARD = "DEAD_RECKONING_GUARD"


class ConsensusRole(str, Enum):
    LEADER = "LEADER"
    FOLLOWER = "FOLLOWER"
    CANDIDATE = "CANDIDATE"
    QUARANTINED = "QUARANTINED"


class Vec3(BaseModel):
    x: float = 0.0
    y: float = 0.0
    z: float = 0.0


class JammingConfig(BaseModel):
    enabled: bool = True
    center: Vec3 = Field(default_factory=lambda: Vec3(x=12.0, y=38.0, z=4.0))
    radius_m: float = Field(default=26.0, ge=8.0, le=80.0)
    power_dbm: float = Field(default=44.0, ge=15.0, le=65.0)
    activation_step: int = Field(default=12, ge=0, le=200)


class SwarmSimulationRequest(BaseModel):
    drone_count: int = Field(default=32, ge=16, le=64)
    formation: FormationType = FormationType.V_WEDGE
    steps: int = Field(default=48, ge=10, le=120)
    dt: float = Field(default=0.15, ge=0.05, le=0.5)
    safety_radius_m: float = Field(default=4.2, ge=2.0, le=12.0)
    max_speed_mps: float = Field(default=14.0, ge=5.0, le=28.0)
    uwb_range_m: float = Field(default=46.0, ge=20.0, le=90.0)
    jamming: JammingConfig = Field(default_factory=JammingConfig)
    byzantine_count: int = Field(default=2, ge=0, le=12)
    forced_byzantine_indices: list[int] = Field(default_factory=list)
    seed: int = Field(default=51042, ge=1, le=2_147_483_647)

    @field_validator("byzantine_count")
    @classmethod
    def validate_byzantine_bound(cls, v: int, info: Any) -> int:
        drone_count = info.data.get("drone_count", 32)
        if v >= drone_count:
            raise ValueError("byzantine_count must be strictly less than drone_count")
        return v


class InjectJammingRequest(BaseModel):
    drone_count: int = Field(default=32, ge=16, le=64)
    formation: FormationType = FormationType.V_WEDGE
    jamming_center: Vec3 = Field(default_factory=lambda: Vec3(x=10.0, y=38.0, z=2.0))
    jamming_radius_m: float = Field(default=28.0, ge=8.0, le=80.0)
    jamming_power_dbm: float = Field(default=48.0, ge=15.0, le=65.0)
    byzantine_count: int = Field(default=3, ge=0, le=12)
    safety_radius_m: float = Field(default=4.2, ge=2.0, le=12.0)
    steps: int = Field(default=40, ge=12, le=100)
    seed: int = Field(default=51042, ge=1, le=2_147_483_647)


class ExportMavlinkRequest(BaseModel):
    drone_count: int = Field(default=32, ge=16, le=64)
    formation: FormationType = FormationType.V_WEDGE
    home_lat: float = Field(default=37.4275, ge=-89.9, le=89.9)
    home_lon: float = Field(default=-122.1697, ge=-180.0, le=180.0)
    home_alt_m: float = Field(default=12.0, ge=-100.0, le=5000.0)
    cruise_speed_mps: float = Field(default=12.0, ge=4.0, le=25.0)
    jamming: JammingConfig = Field(default_factory=JammingConfig)
    safety_radius_m: float = Field(default=4.2, ge=2.0, le=12.0)
    byzantine_count: int = Field(default=2, ge=0, le=12)
    seed: int = Field(default=51042, ge=1, le=2_147_483_647)


class DroneState(BaseModel):
    id: str
    index: int
    position: Vec3
    velocity: Vec3
    target_slot: Vec3
    speed_mps: float
    min_neighbor_dist_m: float
    orca_adjusted: bool
    nav_mode: NavMode
    gps_rmse_cm: float
    uwb_rmse_cm: float
    uwb_links: int
    jam_js_db: float
    battery_pct: float
    power_watts: float
    endurance_min: float
    role: ConsensusRole
    is_byzantine: bool
    is_jammed: bool
    uwb_residual_m: float
    trust_score: float


class UwbMeshLink(BaseModel):
    source_id: str
    target_id: str
    distance_m: float
    rssi_dbm: float
    healthy: bool


class TelemetryStep(BaseModel):
    step: int
    time_s: float
    jamming_active: bool
    min_separation_m: float
    safety_envelope_m: float
    mean_formation_error_m: float
    orca_interventions: int
    gps_rmse_cm: float
    uwb_slam_rmse_cm: float
    uwb_fallback_count: int
    avg_battery_pct: float
    min_endurance_min: float
    consensus_quorum_pct: float
    isolated_nodes: int
    leader_id: str
    consensus_term: int


class CovarianceSummary(BaseModel):
    p_xx_cm2: float
    p_yy_cm2: float
    p_zz_cm2: float
    trace_cm2: float
    rmse_cm: float
    gdop: float
    hdop: float
    vdop: float
    active_anchors: int
    mesh_links_count: int


class ConsensusEvent(BaseModel):
    round: int
    term: int
    event_type: Literal[
        "HEARTBEAT",
        "ELECTION_TRIGGERED",
        "LEADER_ELECTED",
        "BYZANTINE_QUARANTINED",
        "JAMMING_REROUTE_COMMIT",
        "QUORUM_VERIFIED",
    ]
    actor_id: str
    detail: str
    quorum_votes: int
    quorum_required: int


class ConsensusSummary(BaseModel):
    protocol: str
    term: int
    leader_id: str
    formation_epoch: int
    total_nodes: int
    healthy_nodes: int
    jammed_nodes: int
    quarantined_nodes: int
    max_byzantine_tolerable: int
    quorum_required: int
    quorum_achieved: int
    quorum_safe: bool
    gossip_convergence_ms: float
    events: list[ConsensusEvent]


class SwarmAnalyticsSummary(BaseModel):
    algebraic_connectivity_lambda2: float
    mesh_connected: bool
    avg_uwb_degree: float
    hungarian_total_cost_m: float
    naive_assignment_cost_m: float
    hungarian_savings_pct: float
    cbf_min_barrier_h: float
    cbf_safe_pairs_pct: float
    hover_endurance_min: float
    cruise_endurance_min: float
    cruise_range_km: float


class SwarmSimulationResponse(BaseModel):
    engine_version: str
    formation: FormationType
    drone_count: int
    steps_executed: int
    dt: float
    seed: int
    safety_radius_m: float
    collision_free: bool
    min_separation_overall_m: float
    total_orca_interventions: int
    final_formation_error_m: float
    gps_rmse_final_cm: float
    uwb_slam_rmse_final_cm: float
    uwb_improvement_ratio: float
    avg_battery_pct: float
    fleet_endurance_min: float
    analytics: SwarmAnalyticsSummary
    uwb_covariance: CovarianceSummary
    consensus: ConsensusSummary
    drones: list[DroneState]
    uwb_links: list[UwbMeshLink]
    telemetry: list[TelemetryStep]


class InjectJammingResponse(BaseModel):
    formation: FormationType
    drone_count: int
    jamming_center: Vec3
    jamming_radius_m: float
    jamming_power_dbm: float
    baseline_min_separation_m: float
    jammed_min_separation_m: float
    collision_free_under_jamming: bool
    orca_reroute_interventions: int
    baseline_gps_rmse_cm: float
    jammed_gps_rmse_cm: float
    jammed_uwb_slam_rmse_cm: float
    localization_resilience_gain_x: float
    drones_in_uwb_fallback: int
    quarantined_byzantine_ids: list[str]
    leader_failover_occurred: bool
    active_leader_id: str
    consensus_term: int
    quorum_safe: bool
    uwb_covariance: CovarianceSummary
    telemetry: list[TelemetryStep]


class FormationSpec(BaseModel):
    id: FormationType
    name: str
    tactical_role: str
    geometry_formula: str
    recommended_safety_m: float
    altitude_band_m: tuple[float, float]
    max_recommended_drones: int
    sample_slots_16: list[Vec3]


class FormationsCatalogResponse(BaseModel):
    formations: list[FormationSpec]


class HealthResponse(BaseModel):
    status: str
    service: str
    engine_version: str
    supported_formations: list[FormationType]
    min_drones: int
    max_drones: int
    deterministic_prng: str
    capabilities: list[str]


class ExportMavlinkResponse(BaseModel):
    format: str
    mavlink_dialect: str
    checksum_sha256: str
    waypoint_count: int
    geofence_nfz_included: bool
    formation: FormationType
    leader_id: str
    consensus_term: int
    qgc_plan: dict[str, Any]
