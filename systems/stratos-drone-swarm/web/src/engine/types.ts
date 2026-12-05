export type FormationType = 'v_wedge' | 'geodesic_dome' | 'search_grid' | 'orbit_ring';

export type NavMode = 'GPS_FUSED' | 'UWB_SLAM_FALLBACK' | 'DEAD_RECKONING_GUARD';

export type ConsensusRole = 'LEADER' | 'FOLLOWER' | 'CANDIDATE' | 'QUARANTINED';

export type CameraPreset = 'CANYON_HERO' | 'CHASE' | 'JAMMER_MACRO' | 'TOP_DOWN';

export type Language = 'en' | 'vi';

export type TabId = 'airspace' | 'orca-slam' | 'consensus' | 'mavlink';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface JammingConfig {
  enabled: boolean;
  center: Vec3;
  radius_m: number;
  power_dbm: number;
  activation_step: number;
}

export interface SwarmSimulationRequest {
  drone_count: number;
  formation: FormationType;
  steps: number;
  dt: number;
  safety_radius_m: number;
  max_speed_mps: number;
  uwb_range_m: number;
  jamming: JammingConfig;
  byzantine_count: number;
  forced_byzantine_indices?: number[];
  seed: number;
}

export interface InjectJammingRequest {
  drone_count: number;
  formation: FormationType;
  jamming_center: Vec3;
  jamming_radius_m: number;
  jamming_power_dbm: number;
  byzantine_count: number;
  safety_radius_m: number;
  steps: number;
  seed: number;
}

export interface ExportMavlinkRequest {
  drone_count: number;
  formation: FormationType;
  home_lat: number;
  home_lon: number;
  home_alt_m: number;
  cruise_speed_mps: number;
  jamming: JammingConfig;
  safety_radius_m: number;
  byzantine_count: number;
  seed: number;
}

export interface DroneState {
  id: string;
  index: number;
  position: Vec3;
  velocity: Vec3;
  target_slot: Vec3;
  speed_mps: number;
  min_neighbor_dist_m: number;
  orca_adjusted: boolean;
  nav_mode: NavMode;
  gps_rmse_cm: number;
  uwb_rmse_cm: number;
  uwb_links: number;
  jam_js_db: number;
  battery_pct: number;
  power_watts: number;
  endurance_min: number;
  role: ConsensusRole;
  is_byzantine: boolean;
  is_jammed: boolean;
  uwb_residual_m: number;
  trust_score: number;
}

export interface UwbMeshLink {
  source_id: string;
  target_id: string;
  distance_m: number;
  rssi_dbm: number;
  healthy: boolean;
}

export interface TelemetryStep {
  step: number;
  time_s: number;
  jamming_active: boolean;
  min_separation_m: number;
  safety_envelope_m: number;
  mean_formation_error_m: number;
  orca_interventions: number;
  gps_rmse_cm: number;
  uwb_slam_rmse_cm: number;
  uwb_fallback_count: number;
  avg_battery_pct: number;
  min_endurance_min: number;
  consensus_quorum_pct: number;
  isolated_nodes: number;
  leader_id: string;
  consensus_term: number;
}

export interface CovarianceSummary {
  p_xx_cm2: number;
  p_yy_cm2: number;
  p_zz_cm2: number;
  trace_cm2: number;
  rmse_cm: number;
  gdop: number;
  hdop: number;
  vdop: number;
  active_anchors: number;
  mesh_links_count: number;
}

export type ConsensusEventType =
  | 'HEARTBEAT'
  | 'ELECTION_TRIGGERED'
  | 'LEADER_ELECTED'
  | 'BYZANTINE_QUARANTINED'
  | 'JAMMING_REROUTE_COMMIT'
  | 'QUORUM_VERIFIED';

export interface ConsensusEvent {
  round: number;
  term: number;
  event_type: ConsensusEventType;
  actor_id: string;
  detail: string;
  quorum_votes: number;
  quorum_required: number;
}

export interface ConsensusSummary {
  protocol: string;
  term: number;
  leader_id: string;
  formation_epoch: number;
  total_nodes: number;
  healthy_nodes: number;
  jammed_nodes: number;
  quarantined_nodes: number;
  max_byzantine_tolerable: number;
  quorum_required: number;
  quorum_achieved: number;
  quorum_safe: boolean;
  gossip_convergence_ms: number;
  events: ConsensusEvent[];
}

export interface SwarmAnalyticsSummary {
  algebraic_connectivity_lambda2: number;
  mesh_connected: boolean;
  avg_uwb_degree: number;
  hungarian_total_cost_m: number;
  naive_assignment_cost_m: number;
  hungarian_savings_pct: number;
  cbf_min_barrier_h: number;
  cbf_safe_pairs_pct: number;
  hover_endurance_min: number;
  cruise_endurance_min: number;
  cruise_range_km: number;
}

export interface SwarmSimulationResponse {
  engine_version: string;
  formation: FormationType;
  drone_count: number;
  steps_executed: number;
  dt: number;
  seed: number;
  safety_radius_m: number;
  collision_free: boolean;
  min_separation_overall_m: number;
  total_orca_interventions: number;
  final_formation_error_m: number;
  gps_rmse_final_cm: number;
  uwb_slam_rmse_final_cm: number;
  uwb_improvement_ratio: number;
  avg_battery_pct: number;
  fleet_endurance_min: number;
  analytics: SwarmAnalyticsSummary;
  uwb_covariance: CovarianceSummary;
  consensus: ConsensusSummary;
  drones: DroneState[];
  uwb_links: UwbMeshLink[];
  telemetry: TelemetryStep[];
}

export interface InjectJammingResponse {
  formation: FormationType;
  drone_count: number;
  jamming_center: Vec3;
  jamming_radius_m: number;
  jamming_power_dbm: number;
  baseline_min_separation_m: number;
  jammed_min_separation_m: number;
  collision_free_under_jamming: boolean;
  orca_reroute_interventions: number;
  baseline_gps_rmse_cm: number;
  jammed_gps_rmse_cm: number;
  jammed_uwb_slam_rmse_cm: number;
  localization_resilience_gain_x: number;
  drones_in_uwb_fallback: number;
  quarantined_byzantine_ids: string[];
  leader_failover_occurred: boolean;
  active_leader_id: string;
  consensus_term: number;
  quorum_safe: boolean;
  uwb_covariance: CovarianceSummary;
  telemetry: TelemetryStep[];
}

export interface MavlinkMissionItem {
  AMSLAltAboveTerrain?: null;
  Altitude?: number;
  AltitudeMode?: number;
  autoContinue: boolean;
  command: number;
  doJumpId: number;
  frame: number;
  params: Array<number | null>;
  type: string;
  label: string;
}

export interface QgcPlan {
  fileType: string;
  groundStation: string;
  version: number;
  geoFence: {
    circles: Array<{
      circle: { center: [number, number]; radius: number };
      inclusion: boolean;
      version: number;
      label: string;
    }>;
    polygons: Array<{
      inclusion: boolean;
      polygon: Array<[number, number]>;
      version: number;
    }>;
    version: number;
  };
  mission: {
    cruiseSpeed: number;
    firmwareType: number;
    globalPlanAltitudeMode: number;
    hoverSpeed: number;
    items: MavlinkMissionItem[];
    plannedHomePosition: [number, number, number];
    vehicleType: number;
    version: number;
  };
  rallyPoints: {
    points: Array<[number, number, number]>;
    version: number;
  };
  stratosSwarmMeta: {
    engineVersion: string;
    formation: FormationType;
    droneCount: number;
    healthyNodes: number;
    quarantinedNodes: number;
    leaderId: string;
    consensusTerm: number;
    orcaSafetyRadiusM: number;
    minSeparationAchievedM: number;
    uwbSlamRmseCm: number;
    gpsDeniedFallbackCapable: boolean;
  };
}

export interface ExportMavlinkResponse {
  format: string;
  mavlink_dialect: string;
  checksum_sha256: string;
  waypoint_count: number;
  geofence_nfz_included: boolean;
  formation: FormationType;
  leader_id: string;
  consensus_term: number;
  qgc_plan: QgcPlan;
}
