/**
 * Exact 1:1 TypeScript digital twin of services/wildfire-physics-python/app/physics.py
 * Rothermel (1972) INT-115 surface fire spread + Albini (1976) + Byram (1959) + Phos-Chek LC95A dispatch.
 */

import { canonicalSha256 } from "./sha256";

export type FuelModelId =
  | "FM1_SHORT_GRASS"
  | "FM4_CHAPARRAL"
  | "FM8_TIMBER_LITTER"
  | "FM12_SLASH";

export type DispatchStrategy = "BALANCED" | "VLAT_HEAVY" | "RAPID_ATTACK";

export type SuppressionClass =
  | "DIRECT_HAND"
  | "DOZER_SEAT"
  | "LAT_VLAT_INDIRECT"
  | "EXTREME_CROWN";

export type ContainmentStatus =
  | "HOLDING_HIGH"
  | "MARGINAL_REINFORCE"
  | "BREACH_LIKELY";

export interface FuelModelSpec {
  id: FuelModelId;
  anderson_code: number;
  name_en: string;
  name_vi: string;
  category: string;
  w0_lb_ft2: number;
  w0_kg_m2: number;
  sav_ft_inv: number;
  bed_depth_ft: number;
  bed_depth_m: number;
  moisture_extinction: number;
  heat_content_btu_lb: number;
  particle_density_lb_ft3: number;
  wind_adjustment_factor: number;
  typical_behavior: string;
}

export interface SpreadSimulationRequest {
  fuel_model_id: FuelModelId;
  wind_speed_kmh: number;
  wind_azimuth_deg: number;
  slope_deg: number;
  fuel_moisture_pct: number;
  ambient_temp_c: number;
  relative_humidity_pct: number;
  duration_minutes: number;
  retardant_deployed: boolean;
  retardant_drop_distance_m: number;
  retardant_coverage_level: number;
}

export interface RothermelIntermediates {
  net_fuel_load_lb_ft2: number;
  bulk_density_lb_ft3: number;
  packing_ratio_beta: number;
  optimum_packing_ratio: number;
  relative_packing_ratio: number;
  reaction_velocity_per_min: number;
  moisture_damping_eta_m: number;
  mineral_damping_eta_s: number;
  reaction_intensity_btu_ft2_min: number;
  reaction_intensity_kw_m2: number;
  propagating_flux_ratio_xi: number;
  midflame_wind_ft_min: number;
  midflame_wind_kmh: number;
  wind_coefficient_phi_w: number;
  slope_coefficient_phi_s: number;
  effective_heating_number: number;
  heat_of_preignition_btu_lb: number;
  residence_time_min: number;
  heat_per_unit_area_kj_m2: number;
}

export interface TimelinePoint {
  minute: number;
  head_distance_uncontained_m: number;
  head_distance_contained_m: number;
  burned_area_uncontained_ha: number;
  burned_area_contained_ha: number;
  perimeter_uncontained_m: number;
  perimeter_contained_m: number;
  hectares_saved: number;
}

export interface SpreadSimulationResponse {
  fuel_model: FuelModelSpec;
  extinguished: boolean;
  rate_of_spread_m_min: number;
  rate_of_spread_km_h: number;
  backing_ros_m_min: number;
  flanking_ros_m_min: number;
  byram_intensity_kw_m: number;
  flame_length_m: number;
  spotting_distance_m: number;
  spot_ignition_probability: number;
  length_to_breadth_ratio: number;
  suppression_class: SuppressionClass;
  final_head_distance_uncontained_m: number;
  final_head_distance_contained_m: number;
  final_area_uncontained_ha: number;
  final_area_contained_ha: number;
  hectares_saved: number;
  containment_effectiveness_pct: number;
  intermediates: RothermelIntermediates;
  timeline: TimelinePoint[];
  sha256_digest: string;
}

export interface TankerDispatchRequest {
  fuel_model_id: FuelModelId;
  wind_speed_kmh: number;
  slope_deg: number;
  fuel_moisture_pct: number;
  ambient_temp_c: number;
  relative_humidity_pct: number;
  retardant_drop_distance_m: number;
  retardant_coverage_level: number;
  airtanker_base_distance_km: number;
  strategy: DispatchStrategy;
}

export interface TankerAllocation {
  aircraft_id: string;
  model_name: string;
  role: string;
  sorties: number;
  capacity_liters: number;
  total_retardant_liters: number;
  swath_width_m: number;
  line_length_per_drop_m: number;
  total_line_length_m: number;
  eta_first_drop_min: number;
  turnaround_min: number;
  estimated_cost_usd: number;
}

export interface TankerDispatchResponse {
  strategy: DispatchStrategy;
  required_line_length_m: number;
  deployed_line_length_m: number;
  required_coverage_level: number;
  applied_coverage_level: number;
  phos_chek_liters_per_m2: number;
  fire_arrival_eta_min: number;
  first_drop_eta_min: number;
  arrival_margin_min: number;
  spotting_breach_risk_pct: number;
  barrier_holding_probability_pct: number;
  containment_status: ContainmentStatus;
  total_sorties: number;
  total_retardant_liters: number;
  total_mission_cost_usd: number;
  allocations: TankerAllocation[];
  tactical_recommendation: string;
  sha256_digest: string;
}

export interface ExportGeoJsonRequest extends SpreadSimulationRequest {
  origin_lat: number;
  origin_lon: number;
  incident_name: string;
}

export interface CapAlertMetadata {
  identifier: string;
  sender: string;
  status: "Actual" | "Exercise";
  msg_type: "Alert";
  event: string;
  urgency: "Immediate" | "Expected" | "Future";
  severity: "Extreme" | "Severe" | "Moderate" | "Minor";
  certainty: "Observed" | "Likely";
  evacuation_radius_m: number;
  headline: string;
  instruction: string;
}

export interface GeoJsonFeature {
  type: "Feature";
  id: string;
  properties: Record<string, unknown>;
  geometry:
    | { type: "Point"; coordinates: [number, number] }
    | { type: "LineString"; coordinates: [number, number][] }
    | { type: "Polygon"; coordinates: [number, number][][] };
}

export interface ExportGeoJsonResponse {
  incident_name: string;
  cap_alert: CapAlertMetadata;
  geojson: {
    type: "FeatureCollection";
    name: string;
    features: GeoJsonFeature[];
  };
  summary: Record<string, unknown>;
  sha256_digest: string;
}

export interface UncertaintyBandPoint {
  minute: number;
  p10_head_m: number;
  p50_head_m: number;
  p90_head_m: number;
  p10_area_ha: number;
  p50_area_ha: number;
  p90_area_ha: number;
  p50_contained_area_ha: number;
}

export interface ForecastUncertaintyResponse {
  fuel_model_id: FuelModelId;
  p10_ros_m_min: number;
  p50_ros_m_min: number;
  p90_ros_m_min: number;
  p10_final_area_ha: number;
  p50_final_area_ha: number;
  p90_final_area_ha: number;
  p50_contained_area_ha: number;
  bands: UncertaintyBandPoint[];
  sha256_digest: string;
}

export interface InstantaneousSpreadState {
  minute: number;
  headUncontainedM: number;
  headContainedM: number;
  backUncontainedM: number;
  backContainedM: number;
  areaUncontainedHa: number;
  areaContainedHa: number;
  hectaresSaved: number;
  barrierEngaged: boolean;
}

export const MINERAL_TOTAL_ST = 0.0555;
export const MINERAL_EFFECTIVE_SE = 0.010;
export const KMH_TO_FT_MIN = 54.68066491688539;
export const FT_MIN_TO_M_MIN = 0.3048;
export const BTU_FT2_MIN_TO_KW_M2 = 0.18927518;
export const BTU_FT2_TO_KJ_M2 = 11.3565267;
export const PHOS_CHEK_L_PER_M2_PER_LEVEL = 0.40746;
export const EARTH_METERS_PER_DEG_LAT = 111320.0;

export const DEFAULT_SIMULATION_PARAMS: SpreadSimulationRequest = {
  fuel_model_id: "FM4_CHAPARRAL",
  wind_speed_kmh: 24.0,
  wind_azimuth_deg: 45.0,
  slope_deg: 16.0,
  fuel_moisture_pct: 7.0,
  ambient_temp_c: 34.0,
  relative_humidity_pct: 18.0,
  duration_minutes: 120,
  retardant_deployed: true,
  retardant_drop_distance_m: 680.0,
  retardant_coverage_level: 5,
};

export const FUEL_MODELS: Record<FuelModelId, FuelModelSpec> = {
  FM1_SHORT_GRASS: {
    id: "FM1_SHORT_GRASS",
    anderson_code: 1,
    name_en: "Anderson FM1 - Short Grass",
    name_vi: "Anderson FM1 - Cỏ Ngắn Khô",
    category: "Grass",
    w0_lb_ft2: 0.034,
    w0_kg_m2: 0.166,
    sav_ft_inv: 3500.0,
    bed_depth_ft: 1.0,
    bed_depth_m: 0.305,
    moisture_extinction: 0.12,
    heat_content_btu_lb: 8000.0,
    particle_density_lb_ft3: 32.0,
    wind_adjustment_factor: 0.40,
    typical_behavior:
      "Rapid flash spread driven by wind; fine fuel cures quickly and reacts immediately to gusts.",
  },
  FM4_CHAPARRAL: {
    id: "FM4_CHAPARRAL",
    anderson_code: 4,
    name_en: "Anderson FM4 - Chaparral",
    name_vi: "Anderson FM4 - Bụi Rậm Chaparral",
    category: "Shrub",
    w0_lb_ft2: 0.230,
    w0_kg_m2: 1.123,
    sav_ft_inv: 1739.0,
    bed_depth_ft: 2.5,
    bed_depth_m: 0.762,
    moisture_extinction: 0.20,
    heat_content_btu_lb: 8000.0,
    particle_density_lb_ft3: 32.0,
    wind_adjustment_factor: 0.32,
    typical_behavior:
      "High-intensity fast-moving crown-shrub front with tall flame lengths and severe ember spotting.",
  },
  FM8_TIMBER_LITTER: {
    id: "FM8_TIMBER_LITTER",
    anderson_code: 8,
    name_en: "Anderson FM8 - Closed Timber Litter",
    name_vi: "Anderson FM8 - Thảm Lá Rừng Kín",
    category: "Timber",
    w0_lb_ft2: 0.230,
    w0_kg_m2: 1.123,
    sav_ft_inv: 1889.0,
    bed_depth_ft: 0.2,
    bed_depth_m: 0.061,
    moisture_extinction: 0.30,
    heat_content_btu_lb: 8000.0,
    particle_density_lb_ft3: 32.0,
    wind_adjustment_factor: 0.25,
    typical_behavior:
      "Compact slow-burning understory needle litter; low flame height unless wind penetrates canopy.",
  },
  FM12_SLASH: {
    id: "FM12_SLASH",
    anderson_code: 12,
    name_en: "Anderson FM12 - Medium Logging Slash",
    name_vi: "Anderson FM12 - Cành Khô Khai Thác Gỗ",
    category: "Slash",
    w0_lb_ft2: 0.260,
    w0_kg_m2: 1.269,
    sav_ft_inv: 1150.0,
    bed_depth_ft: 1.4,
    bed_depth_m: 0.427,
    moisture_extinction: 0.20,
    heat_content_btu_lb: 8000.0,
    particle_density_lb_ft3: 32.0,
    wind_adjustment_factor: 0.25,
    typical_behavior:
      "Heavy continuous woody debris producing sustained Byram fireline intensity and long-range spotting.",
  },
};

export const FUEL_MODEL_LIST: FuelModelSpec[] = [
  FUEL_MODELS.FM1_SHORT_GRASS,
  FUEL_MODELS.FM4_CHAPARRAL,
  FUEL_MODELS.FM8_TIMBER_LITTER,
  FUEL_MODELS.FM12_SLASH,
];

interface TankerSpec {
  aircraft_id: string;
  model_name: string;
  role: string;
  capacity_liters: number;
  cruise_kmh: number;
  swath_width_m: number;
  turnaround_min: number;
  cost_per_sortie_usd: number;
}

export const TANKER_CATALOG: Record<string, TankerSpec> = {
  VLAT_DC10: {
    aircraft_id: "VLAT_DC10",
    model_name: "DC-10-30 Air Tanker (VLAT)",
    role: "Heavy Anchor Retardant Wall",
    capacity_liters: 35580,
    cruise_kmh: 590.0,
    swath_width_m: 30.0,
    turnaround_min: 22.0,
    cost_per_sortie_usd: 18500,
  },
  LAT_BAE146: {
    aircraft_id: "LAT_BAE146",
    model_name: "BAe-146 / RJ85 (LAT)",
    role: "Canyon Flank & Ridge Line",
    capacity_liters: 11356,
    cruise_kmh: 510.0,
    swath_width_m: 22.0,
    turnaround_min: 16.0,
    cost_per_sortie_usd: 8200,
  },
  SEAT_AT802: {
    aircraft_id: "SEAT_AT802",
    model_name: "AT-802F Fire Boss (SEAT)",
    role: "Initial Attack & Spot Suppression",
    capacity_liters: 3028,
    cruise_kmh: 310.0,
    swath_width_m: 15.0,
    turnaround_min: 11.0,
    cost_per_sortie_usd: 2900,
  },
  HELI_CH47: {
    aircraft_id: "HELI_CH47",
    model_name: "CH-47D Helitanker (Type-1)",
    role: "Precision Gorge & Hot-Spot Mopup",
    capacity_liters: 10000,
    cruise_kmh: 240.0,
    swath_width_m: 18.0,
    turnaround_min: 9.0,
    cost_per_sortie_usd: 6400,
  },
};

export function rFixed(value: number, digits = 4): number {
  const factor = Math.pow(10, digits);
  const res =
    value >= 0.0
      ? Math.floor(value * factor + 0.5 + 1e-12) / factor
      : -Math.floor(-value * factor + 0.5 + 1e-12) / factor;
  return res === 0 ? 0 : res;
}

function fmt(value: number, digits: number): string {
  return rFixed(value, digits).toFixed(digits);
}

export function clamp(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, val));
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180.0;
}

interface CoreResult {
  extinguished: boolean;
  ros_m_min: number;
  ros_km_h: number;
  backing_ros_m_min: number;
  flanking_ros_m_min: number;
  byram_kw_m: number;
  flame_length_m: number;
  spotting_m: number;
  spot_prob: number;
  lb_ratio: number;
  suppression_class: SuppressionClass;
  intermediates: RothermelIntermediates;
}

export function computeRothermelCore(
  fuel: FuelModelSpec,
  windSpeedKmh: number,
  slopeDeg: number,
  fuelMoisturePct: number,
  ambientTempC: number,
  relativeHumidityPct: number,
): CoreResult {
  const w0 = fuel.w0_lb_ft2;
  const sigma = fuel.sav_ft_inv;
  const delta = fuel.bed_depth_ft;
  const mx = fuel.moisture_extinction;
  const h = fuel.heat_content_btu_lb;
  const rhoP = fuel.particle_density_lb_ft3;
  const mf = fuelMoisturePct / 100.0;

  const wn = w0 * (1.0 - MINERAL_TOTAL_ST);
  const rhoB = w0 / delta;
  const beta = rhoB / rhoP;
  const betaOp = 3.348 * Math.pow(sigma, -0.8189);
  const rBeta = beta / betaOp;

  const sigma15 = Math.pow(sigma, 1.5);
  const gammaMax = sigma15 / (495.0 + 0.0594 * sigma15);
  const aExp = 133.0 * Math.pow(sigma, -0.7913);
  const gammaPrime = gammaMax * Math.pow(rBeta, aExp) * Math.exp(aExp * (1.0 - rBeta));

  const rm = Math.min(mf / mx, 1.0);
  let etaM = Math.max(0.0, 1.0 - 2.59 * rm + 5.11 * Math.pow(rm, 2) - 3.52 * Math.pow(rm, 3));
  const extinguished = mf >= mx || etaM <= 1e-6;
  if (extinguished) {
    etaM = 0.0;
  }
  const etaS = Math.min(1.0, 0.174 * Math.pow(MINERAL_EFFECTIVE_SE, -0.19));

  const irImp = gammaPrime * wn * h * etaM * etaS;
  const irSi = irImp * BTU_FT2_MIN_TO_KW_M2;

  const xi =
    Math.exp((0.792 + 0.681 * Math.pow(sigma, 0.5)) * (beta + 0.1)) / (192.0 + 0.2595 * sigma);

  const midflameKmh = windSpeedKmh * fuel.wind_adjustment_factor;
  const midflameFtMin = midflameKmh * KMH_TO_FT_MIN;
  const effectiveUFtMin = irImp > 0.0 ? Math.min(midflameFtMin, 0.9 * irImp) : 0.0;
  const cWind = 7.47 * Math.exp(-0.133 * Math.pow(sigma, 0.55));
  const bWind = 0.02526 * Math.pow(sigma, 0.54);
  const eWind = 0.715 * Math.exp(-3.59e-4 * sigma);
  const phiW =
    effectiveUFtMin > 0.0
      ? cWind * Math.pow(effectiveUFtMin, bWind) * Math.pow(rBeta, -eWind)
      : 0.0;

  const tanSlope = Math.tan(toRadians(slopeDeg));
  const phiS = 5.275 * Math.pow(beta, -0.3) * Math.pow(tanSlope, 2);

  const eps = Math.exp(-138.0 / sigma);
  const qIg = 250.0 + 1116.0 * mf;
  const rosFtMin = extinguished
    ? 0.0
    : (irImp * xi * (1.0 + phiW + phiS)) / (rhoB * eps * qIg);
  const rosMMin = rosFtMin * FT_MIN_TO_M_MIN;
  const rosKmH = rosMMin * 0.06;

  const tR = 384.0 / sigma;
  const haImp = irImp * tR;
  const haSi = haImp * BTU_FT2_TO_KJ_M2;
  const byramKwM = (haSi * rosMMin) / 60.0;
  const flameLengthM = byramKwM > 0.0 ? 0.0775 * Math.pow(byramKwM, 0.46) : 0.0;

  const lbRatio = clamp(1.0 + 0.0012 * Math.pow(windSpeedKmh, 2.15), 1.0, 8.0);
  const backingRos = rosMMin > 0.0 ? rosMMin / Math.pow(lbRatio, 2) : 0.0;
  const flankingRos = rosMMin > 0.0 ? rosMMin / lbRatio : 0.0;

  const windMs = windSpeedKmh / 3.6;
  const spottingM =
    byramKwM < 100.0 || extinguished
      ? 0.0
      : clamp(
          14.5 * Math.pow(byramKwM / 1000.0, 0.38) * Math.pow(windMs, 1.15) * (1.0 + 0.45 * tanSlope),
          0.0,
          4500.0,
        );

  const spotProb = extinguished
    ? 0.0
    : clamp(
        0.95 - 0.011 * relativeHumidityPct - 0.022 * fuelMoisturePct + 0.008 * (ambientTempC - 20.0),
        0.05,
        0.98,
      );

  let suppressionClass: SuppressionClass;
  if (byramKwM < 350.0) {
    suppressionClass = "DIRECT_HAND";
  } else if (byramKwM < 1700.0) {
    suppressionClass = "DOZER_SEAT";
  } else if (byramKwM < 3500.0) {
    suppressionClass = "LAT_VLAT_INDIRECT";
  } else {
    suppressionClass = "EXTREME_CROWN";
  }

  const intermediates: RothermelIntermediates = {
    net_fuel_load_lb_ft2: rFixed(wn, 4),
    bulk_density_lb_ft3: rFixed(rhoB, 4),
    packing_ratio_beta: rFixed(beta, 6),
    optimum_packing_ratio: rFixed(betaOp, 6),
    relative_packing_ratio: rFixed(rBeta, 4),
    reaction_velocity_per_min: rFixed(gammaPrime, 4),
    moisture_damping_eta_m: rFixed(etaM, 4),
    mineral_damping_eta_s: rFixed(etaS, 4),
    reaction_intensity_btu_ft2_min: rFixed(irImp, 2),
    reaction_intensity_kw_m2: rFixed(irSi, 2),
    propagating_flux_ratio_xi: rFixed(xi, 5),
    midflame_wind_ft_min: rFixed(midflameFtMin, 2),
    midflame_wind_kmh: rFixed(midflameKmh, 2),
    wind_coefficient_phi_w: rFixed(phiW, 4),
    slope_coefficient_phi_s: rFixed(phiS, 4),
    effective_heating_number: rFixed(eps, 4),
    heat_of_preignition_btu_lb: rFixed(qIg, 2),
    residence_time_min: rFixed(tR, 4),
    heat_per_unit_area_kj_m2: rFixed(haSi, 2),
  };

  return {
    extinguished,
    ros_m_min: rosMMin,
    ros_km_h: rosKmH,
    backing_ros_m_min: backingRos,
    flanking_ros_m_min: flankingRos,
    byram_kw_m: byramKwM,
    flame_length_m: flameLengthM,
    spotting_m: spottingM,
    spot_prob: spotProb,
    lb_ratio: lbRatio,
    suppression_class: suppressionClass,
    intermediates,
  };
}

function ellipseAreaPerimeter(headM: number, backM: number, lbRatio: number): [number, number] {
  const a = 0.5 * (headM + backM);
  const b = lbRatio > 0.0 ? a / lbRatio : a;
  if (a <= 0.0 || b <= 0.0) {
    return [0.0, 0.0];
  }
  const areaHa = (Math.PI * a * b) / 10000.0;
  const perimeterM = Math.PI * (3.0 * (a + b) - Math.sqrt((3.0 * a + b) * (a + 3.0 * b)));
  return [areaHa, perimeterM];
}

function computeBarrierEffectiveness(
  flameLengthM: number,
  spottingM: number,
  coverageLevel: number,
  retardantDeployed: boolean,
): number {
  if (!retardantDeployed) {
    return 0.0;
  }
  const reqCoverage = Math.trunc(clamp(Math.ceil(1.2 + flameLengthM * 1.1), 2, 8));
  const covRatio = clamp(coverageLevel / reqCoverage, 0.25, 1.15);
  const spotPenalty = spottingM > 90.0 ? clamp((spottingM - 90.0) / 1800.0, 0.0, 0.32) : 0.0;
  return clamp(0.84 * covRatio - spotPenalty, 0.20, 0.96);
}

export function simulateSpread(
  input: Partial<SpreadSimulationRequest> = {},
): SpreadSimulationResponse {
  const req: SpreadSimulationRequest = { ...DEFAULT_SIMULATION_PARAMS, ...input };
  const fuel = FUEL_MODELS[req.fuel_model_id];
  const core = computeRothermelCore(
    fuel,
    req.wind_speed_kmh,
    req.slope_deg,
    req.fuel_moisture_pct,
    req.ambient_temp_c,
    req.relative_humidity_pct,
  );

  const ros = core.ros_m_min;
  const backRos = core.backing_ros_m_min;
  const lb = core.lb_ratio;
  const eff = computeBarrierEffectiveness(
    core.flame_length_m,
    core.spotting_m,
    req.retardant_coverage_level,
    req.retardant_deployed,
  );
  const postBarrierLeak = 1.0 - eff;

  const steps = 12;
  const timeline: TimelinePoint[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const minute = Math.trunc(rFixed((req.duration_minutes * i) / steps, 0));
    const headU = ros * minute;
    const backU = backRos * minute;
    const [areaU, perimU] = ellipseAreaPerimeter(headU, backU, lb);

    let headC = headU;
    let areaC = areaU;
    let perimC = perimU;

    if (req.retardant_deployed && headU > req.retardant_drop_distance_m) {
      const excess = headU - req.retardant_drop_distance_m;
      headC = req.retardant_drop_distance_m + excess * postBarrierLeak;
      const backC = backU * (0.45 + 0.55 * postBarrierLeak);
      [areaC, perimC] = ellipseAreaPerimeter(headC, backC, lb);
    }

    const saved = Math.max(0.0, areaU - areaC);
    timeline.push({
      minute,
      head_distance_uncontained_m: rFixed(headU, 2),
      head_distance_contained_m: rFixed(headC, 2),
      burned_area_uncontained_ha: rFixed(areaU, 3),
      burned_area_contained_ha: rFixed(areaC, 3),
      perimeter_uncontained_m: rFixed(perimU, 2),
      perimeter_contained_m: rFixed(perimC, 2),
      hectares_saved: rFixed(saved, 3),
    });
  }

  const finalPt = timeline[timeline.length - 1];
  const digestPayload = {
    area_c: fmt(finalPt.burned_area_contained_ha, 3),
    area_u: fmt(finalPt.burned_area_uncontained_ha, 3),
    byram: fmt(core.byram_kw_m, 2),
    flame: fmt(core.flame_length_m, 3),
    fuel: req.fuel_model_id,
    moisture: fmt(req.fuel_moisture_pct, 2),
    ros: fmt(ros, 4),
    slope: fmt(req.slope_deg, 2),
    wind: fmt(req.wind_speed_kmh, 2),
  };

  return {
    fuel_model: fuel,
    extinguished: core.extinguished,
    rate_of_spread_m_min: rFixed(ros, 4),
    rate_of_spread_km_h: rFixed(core.ros_km_h, 4),
    backing_ros_m_min: rFixed(backRos, 4),
    flanking_ros_m_min: rFixed(core.flanking_ros_m_min, 4),
    byram_intensity_kw_m: rFixed(core.byram_kw_m, 2),
    flame_length_m: rFixed(core.flame_length_m, 3),
    spotting_distance_m: rFixed(core.spotting_m, 2),
    spot_ignition_probability: rFixed(core.spot_prob, 4),
    length_to_breadth_ratio: rFixed(lb, 3),
    suppression_class: core.suppression_class,
    final_head_distance_uncontained_m: finalPt.head_distance_uncontained_m,
    final_head_distance_contained_m: finalPt.head_distance_contained_m,
    final_area_uncontained_ha: finalPt.burned_area_uncontained_ha,
    final_area_contained_ha: finalPt.burned_area_contained_ha,
    hectares_saved: finalPt.hectares_saved,
    containment_effectiveness_pct: rFixed(eff * 100.0, 2),
    intermediates: core.intermediates,
    timeline,
    sha256_digest: canonicalSha256(digestPayload),
  };
}

export function dispatchTankers(
  input: Partial<TankerDispatchRequest> = {},
): TankerDispatchResponse {
  const req: TankerDispatchRequest = {
    fuel_model_id: input.fuel_model_id ?? "FM4_CHAPARRAL",
    wind_speed_kmh: input.wind_speed_kmh ?? 24.0,
    slope_deg: input.slope_deg ?? 16.0,
    fuel_moisture_pct: input.fuel_moisture_pct ?? 7.0,
    ambient_temp_c: input.ambient_temp_c ?? 34.0,
    relative_humidity_pct: input.relative_humidity_pct ?? 18.0,
    retardant_drop_distance_m: input.retardant_drop_distance_m ?? 680.0,
    retardant_coverage_level: input.retardant_coverage_level ?? 5,
    airtanker_base_distance_km: input.airtanker_base_distance_km ?? 48.0,
    strategy: input.strategy ?? "BALANCED",
  };

  const fuel = FUEL_MODELS[req.fuel_model_id];
  const core = computeRothermelCore(
    fuel,
    req.wind_speed_kmh,
    req.slope_deg,
    req.fuel_moisture_pct,
    req.ambient_temp_c,
    req.relative_humidity_pct,
  );

  const ros = core.ros_m_min;
  const lb = core.lb_ratio;
  const flameM = core.flame_length_m;
  const spottingM = core.spotting_m;

  const fireArrivalEta = ros > 0.05 ? req.retardant_drop_distance_m / ros : 999.0;
  const headAtDrop = req.retardant_drop_distance_m;
  const backAtDrop = headAtDrop / Math.pow(lb, 2);
  const aDrop = 0.5 * (headAtDrop + backAtDrop);
  const bDrop = aDrop / lb;
  const requiredLineM = Math.max(240.0, 2.0 * bDrop * 1.25);

  const reqCoverage = Math.trunc(clamp(Math.ceil(1.2 + flameM * 1.1), 2, 8));
  const appliedLM2 = req.retardant_coverage_level * PHOS_CHEK_L_PER_M2_PER_LEVEL;

  const linePerDrop = (aircraftKey: string): number => {
    const spec = TANKER_CATALOG[aircraftKey];
    return spec.capacity_liters / (spec.swath_width_m * appliedLM2);
  };

  const firstEta = (aircraftKey: string): number => {
    const spec = TANKER_CATALOG[aircraftKey];
    const dist = req.airtanker_base_distance_km * (aircraftKey === "HELI_CH47" ? 0.40 : 1.0);
    return 4.5 + (dist / spec.cruise_kmh) * 60.0;
  };

  const counts: Record<string, number> = {
    VLAT_DC10: 0,
    LAT_BAE146: 0,
    SEAT_AT802: 0,
    HELI_CH47: 0,
  };
  let remaining = requiredLineM;

  if (req.strategy === "VLAT_HEAVY") {
    const vlatLen = linePerDrop("VLAT_DC10");
    const vlatSorties = Math.max(1, Math.min(4, Math.ceil((remaining * 0.85) / vlatLen)));
    counts.VLAT_DC10 = vlatSorties;
    remaining = Math.max(0.0, remaining - vlatSorties * vlatLen);
    if (remaining > 0.0) {
      const latLen = linePerDrop("LAT_BAE146");
      counts.LAT_BAE146 = Math.max(1, Math.ceil(remaining / latLen));
    }
  } else if (req.strategy === "RAPID_ATTACK") {
    const heliLen = linePerDrop("HELI_CH47");
    const seatLen = linePerDrop("SEAT_AT802");
    const latLen = linePerDrop("LAT_BAE146");
    counts.HELI_CH47 = 2;
    remaining = Math.max(0.0, remaining - 2 * heliLen);
    counts.SEAT_AT802 = 2;
    remaining = Math.max(0.0, remaining - 2 * seatLen);
    if (remaining > 0.0) {
      counts.LAT_BAE146 = Math.max(1, Math.ceil(remaining / latLen));
    }
  } else {
    const vlatLen = linePerDrop("VLAT_DC10");
    const latLen = linePerDrop("LAT_BAE146");
    const heliLen = linePerDrop("HELI_CH47");
    if (core.byram_kw_m >= 1500.0 || requiredLineM >= 520.0) {
      const rawVlat = Math.floor((remaining * 0.65) / vlatLen) || 1;
      counts.VLAT_DC10 = Math.max(1, Math.min(3, rawVlat));
      remaining = Math.max(0.0, remaining - counts.VLAT_DC10 * vlatLen);
    }
    if (remaining > 0.0) {
      counts.LAT_BAE146 = Math.max(1, Math.min(4, Math.ceil((remaining * 0.75) / latLen)));
      remaining = Math.max(0.0, remaining - counts.LAT_BAE146 * latLen);
    }
    if (remaining > 0.0 || spottingM > 100.0) {
      counts.HELI_CH47 = remaining > 0.0 ? Math.max(1, Math.ceil(remaining / heliLen)) : 1;
    }
    if (core.byram_kw_m < 1200.0 && counts.VLAT_DC10 === 0) {
      counts.SEAT_AT802 = 1;
    }
  }

  const allocations: TankerAllocation[] = [];
  let deployedLine = 0.0;
  let totalLiters = 0;
  let totalCost = 0;
  let totalSorties = 0;
  let earliestEta = 999.0;

  for (const key of ["VLAT_DC10", "LAT_BAE146", "SEAT_AT802", "HELI_CH47"] as const) {
    const sorties = counts[key];
    if (sorties <= 0) {
      continue;
    }
    const spec = TANKER_CATALOG[key];
    const lDrop = linePerDrop(key);
    const lTot = lDrop * sorties;
    const eta = firstEta(key);
    const liters = spec.capacity_liters * sorties;
    const cost = spec.cost_per_sortie_usd * sorties;
    deployedLine += lTot;
    totalLiters += liters;
    totalCost += cost;
    totalSorties += sorties;
    earliestEta = Math.min(earliestEta, eta);
    allocations.push({
      aircraft_id: spec.aircraft_id,
      model_name: spec.model_name,
      role: spec.role,
      sorties,
      capacity_liters: spec.capacity_liters,
      total_retardant_liters: liters,
      swath_width_m: spec.swath_width_m,
      line_length_per_drop_m: rFixed(lDrop, 2),
      total_line_length_m: rFixed(lTot, 2),
      eta_first_drop_min: rFixed(eta, 2),
      turnaround_min: spec.turnaround_min,
      estimated_cost_usd: cost,
    });
  }

  const arrivalMargin = fireArrivalEta - earliestEta;
  const timingScore =
    arrivalMargin >= 8.0 ? 1.0 : clamp(0.35 + (arrivalMargin / 12.0) * 0.65, 0.10, 1.0);
  const lineRatio = clamp(deployedLine / requiredLineM, 0.25, 1.05);
  const covRatio = clamp(req.retardant_coverage_level / reqCoverage, 0.30, 1.08);
  let spottingBreachRisk =
    spottingM > 60.0 ? clamp((spottingM / 650.0) * core.spot_prob * 100.0, 2.0, 78.0) : 2.0;
  if (counts.HELI_CH47 > 0) {
    spottingBreachRisk = Math.max(2.0, spottingBreachRisk * 0.78);
  }

  const holdProb = clamp(
    (0.40 * timingScore + 0.30 * Math.min(1.0, lineRatio) + 0.30 * Math.min(1.0, covRatio)) * 100.0 -
      spottingBreachRisk * 0.38,
    8.0,
    97.0,
  );

  let status: ContainmentStatus;
  let rec: string;
  if (holdProb >= 72.0 && arrivalMargin >= 2.0) {
    status = "HOLDING_HIGH";
    rec = `Anchor Phos-Chek LC95A Level-${req.retardant_coverage_level} corridor at ${Math.trunc(req.retardant_drop_distance_m)}m downwind; fleet arrives ${rFixed(arrivalMargin, 1)} min ahead of head fire with strong containment margin.`;
  } else if (holdProb >= 48.0) {
    status = "MARGINAL_REINFORCE";
    rec = `Marginal barrier hold (${rFixed(holdProb, 1)}%). Increase coverage to Level-${reqCoverage}, extend drop standoff distance, or dispatch additional VLAT DC-10 flank sortie for ember spotting.`;
  } else {
    status = "BREACH_LIKELY";
    rec = `High breach risk due to firefront ETA (${rFixed(fireArrivalEta, 1)} min) or extreme intensity (${rFixed(core.byram_kw_m, 0)} kW/m). Reposition indirect retardant anchor further downwind immediately.`;
  }

  const digestPayload = {
    cost: totalCost,
    dep_line: fmt(deployedLine, 2),
    fuel: req.fuel_model_id,
    hold_prob: fmt(holdProb, 2),
    liters: totalLiters,
    req_line: fmt(requiredLineM, 2),
    strategy: req.strategy,
  };

  return {
    strategy: req.strategy,
    required_line_length_m: rFixed(requiredLineM, 2),
    deployed_line_length_m: rFixed(deployedLine, 2),
    required_coverage_level: reqCoverage,
    applied_coverage_level: req.retardant_coverage_level,
    phos_chek_liters_per_m2: rFixed(appliedLM2, 3),
    fire_arrival_eta_min: rFixed(Math.min(fireArrivalEta, 999.0), 2),
    first_drop_eta_min: rFixed(earliestEta, 2),
    arrival_margin_min: rFixed(clamp(arrivalMargin, -999.0, 999.0), 2),
    spotting_breach_risk_pct: rFixed(spottingBreachRisk, 2),
    barrier_holding_probability_pct: rFixed(holdProb, 2),
    containment_status: status,
    total_sorties: totalSorties,
    total_retardant_liters: totalLiters,
    total_mission_cost_usd: totalCost,
    allocations,
    tactical_recommendation: rec,
    sha256_digest: canonicalSha256(digestPayload),
  };
}

function offsetLonLat(
  originLon: number,
  originLat: number,
  eastM: number,
  northM: number,
): [number, number] {
  const cosLat = Math.max(0.15, Math.cos(toRadians(originLat)));
  const lon = originLon + eastM / (EARTH_METERS_PER_DEG_LAT * cosLat);
  const lat = originLat + northM / EARTH_METERS_PER_DEG_LAT;
  return [rFixed(lon, 6), rFixed(lat, 6)];
}

function ellipseRing(
  originLon: number,
  originLat: number,
  headM: number,
  backM: number,
  lbRatio: number,
  azimuthDeg: number,
  segments = 36,
): [number, number][] {
  const a = Math.max(15.0, 0.5 * (headM + backM));
  const b = Math.max(10.0, a / lbRatio);
  const centerShift = 0.5 * (headM - backM);
  const azRad = toRadians(azimuthDeg);
  const ux = Math.sin(azRad);
  const uy = Math.cos(azRad);
  const px = Math.cos(azRad);
  const py = -Math.sin(azRad);

  const ring: [number, number][] = [];
  for (let i = 0; i < segments; i += 1) {
    const theta = (2.0 * Math.PI * i) / segments;
    const along = centerShift + a * Math.cos(theta);
    const across = b * Math.sin(theta);
    const east = along * ux + across * px;
    const north = along * uy + across * py;
    ring.push(offsetLonLat(originLon, originLat, east, north));
  }
  ring.push([ring[0][0], ring[0][1]]);
  return ring;
}

export function exportIncidentGeoJson(
  input: Partial<ExportGeoJsonRequest> = {},
): ExportGeoJsonResponse {
  const req: ExportGeoJsonRequest = {
    ...DEFAULT_SIMULATION_PARAMS,
    origin_lat: input.origin_lat ?? 38.742,
    origin_lon: input.origin_lon ?? -120.418,
    incident_name: input.incident_name ?? "SIERRA-RIDGE-048",
    ...input,
  };
  const sim = simulateSpread(req);
  const azRad = toRadians(req.wind_azimuth_deg);
  const ux = Math.sin(azRad);
  const uy = Math.cos(azRad);
  const px = Math.cos(azRad);
  const py = -Math.sin(azRad);

  const headU = sim.final_head_distance_uncontained_m;
  const backU = sim.backing_ros_m_min * req.duration_minutes;
  const headC = sim.final_head_distance_contained_m;
  const backC = backU * (req.retardant_deployed ? 0.55 : 1.0);

  const ringUncontained = ellipseRing(
    req.origin_lon,
    req.origin_lat,
    headU,
    backU,
    sim.length_to_breadth_ratio,
    req.wind_azimuth_deg,
  );
  const ringContained = ellipseRing(
    req.origin_lon,
    req.origin_lat,
    headC,
    backC,
    sim.length_to_breadth_ratio,
    req.wind_azimuth_deg,
  );

  const halfLineM = Math.max(160.0, (headU / Math.max(sim.length_to_breadth_ratio, 1.0)) * 0.65);
  const dropD = req.retardant_drop_distance_m;
  const corridorCoords: [number, number][] = [];
  for (let k = -4; k <= 4; k += 1) {
    const frac = k / 4.0;
    const arcOffset = -0.08 * halfLineM * Math.pow(frac, 2);
    const east = (dropD + arcOffset) * ux + frac * halfLineM * px;
    const north = (dropD + arcOffset) * uy + frac * halfLineM * py;
    corridorCoords.push(offsetLonLat(req.origin_lon, req.origin_lat, east, north));
  }

  const spotCenterD = headC + Math.max(80.0, sim.spotting_distance_m * 0.65);
  const spotRx = Math.max(40.0, sim.spotting_distance_m * 0.35);
  const spotRy = Math.max(35.0, spotRx * 0.55);
  const spotRing: [number, number][] = [];
  for (let i = 0; i < 18; i += 1) {
    const theta = (2.0 * Math.PI * i) / 18;
    const along = spotCenterD + spotRx * Math.cos(theta);
    const across = spotRy * Math.sin(theta);
    spotRing.push(offsetLonLat(req.origin_lon, req.origin_lat, along * ux + across * px, along * uy + across * py));
  }
  spotRing.push([spotRing[0][0], spotRing[0][1]]);

  const features: GeoJsonFeature[] = [
    {
      type: "Feature",
      id: "ignition-origin",
      properties: {
        layer: "ignition_origin",
        fuel_model: req.fuel_model_id,
        wind_azimuth_deg: req.wind_azimuth_deg,
        slope_deg: req.slope_deg,
      },
      geometry: {
        type: "Point",
        coordinates: [rFixed(req.origin_lon, 6), rFixed(req.origin_lat, 6)],
      },
    },
    {
      type: "Feature",
      id: "perimeter-uncontained",
      properties: {
        layer: "fire_perimeter_uncontained",
        area_ha: sim.final_area_uncontained_ha,
        head_distance_m: sim.final_head_distance_uncontained_m,
        byram_intensity_kw_m: sim.byram_intensity_kw_m,
      },
      geometry: { type: "Polygon", coordinates: [ringUncontained] },
    },
    {
      type: "Feature",
      id: "perimeter-contained",
      properties: {
        layer: "fire_perimeter_contained",
        retardant_deployed: req.retardant_deployed,
        area_ha: sim.final_area_contained_ha,
        hectares_saved: sim.hectares_saved,
      },
      geometry: { type: "Polygon", coordinates: [ringContained] },
    },
    {
      type: "Feature",
      id: "retardant-corridor",
      properties: {
        layer: "retardant_corridor",
        active: req.retardant_deployed,
        drop_distance_m: req.retardant_drop_distance_m,
        coverage_level: req.retardant_coverage_level,
        agent: "Phos-Chek LC95A",
      },
      geometry: { type: "LineString", coordinates: corridorCoords },
    },
    {
      type: "Feature",
      id: "spotting-hazard-zone",
      properties: {
        layer: "spotting_hazard_zone",
        spotting_distance_m: sim.spotting_distance_m,
        spot_ignition_probability: sim.spot_ignition_probability,
      },
      geometry: { type: "Polygon", coordinates: [spotRing] },
    },
  ];

  let severity: CapAlertMetadata["severity"];
  let urgency: CapAlertMetadata["urgency"];
  if (sim.byram_intensity_kw_m >= 3500.0) {
    severity = "Extreme";
    urgency = "Immediate";
  } else if (sim.byram_intensity_kw_m >= 1700.0) {
    severity = "Severe";
    urgency = "Immediate";
  } else if (sim.byram_intensity_kw_m >= 350.0) {
    severity = "Moderate";
    urgency = "Expected";
  } else {
    severity = "Minor";
    urgency = "Future";
  }

  const evacRadiusM = rFixed(
    Math.max(500.0, sim.final_head_distance_uncontained_m + sim.spotting_distance_m * 1.2),
    1,
  );

  const capAlert: CapAlertMetadata = {
    identifier: `CAP-PYROTWIN-${req.incident_name}`,
    sender: "dispatch@pyrotwin.fire-ops.local",
    status: "Actual",
    msg_type: "Alert",
    event: "Wildfire Red Flag Containment Alert",
    urgency,
    severity,
    certainty: sim.extinguished ? "Likely" : "Observed",
    evacuation_radius_m: evacRadiusM,
    headline: `${severity.toUpperCase()} Wildfire Incident ${req.incident_name}: ROS ${sim.rate_of_spread_m_min.toFixed(1)} m/min, Byram ${sim.byram_intensity_kw_m.toFixed(0)} kW/m`,
    instruction: `Maintain aerial Phos-Chek Level-${req.retardant_coverage_level} corridor at ${Math.trunc(req.retardant_drop_distance_m)}m heading ${Math.trunc(req.wind_azimuth_deg)} deg; enforce downwind evacuation buffer of ${Math.trunc(evacRadiusM)}m.`,
  };

  const summary = {
    fuel_model_id: req.fuel_model_id,
    rate_of_spread_m_min: sim.rate_of_spread_m_min,
    byram_intensity_kw_m: sim.byram_intensity_kw_m,
    flame_length_m: sim.flame_length_m,
    spotting_distance_m: sim.spotting_distance_m,
    area_uncontained_ha: sim.final_area_uncontained_ha,
    area_contained_ha: sim.final_area_contained_ha,
    hectares_saved: sim.hectares_saved,
  };

  const digest = canonicalSha256({
    area_c: fmt(sim.final_area_contained_ha, 3),
    area_u: fmt(sim.final_area_uncontained_ha, 3),
    byram: fmt(sim.byram_intensity_kw_m, 2),
    fuel: req.fuel_model_id,
    incident: req.incident_name,
    ros: fmt(sim.rate_of_spread_m_min, 4),
    saved: fmt(sim.hectares_saved, 3),
    severity,
  });

  return {
    incident_name: req.incident_name,
    cap_alert: capAlert,
    geojson: {
      type: "FeatureCollection",
      name: req.incident_name,
      features,
    },
    summary,
    sha256_digest: digest,
  };
}

/** Generate ROS vs Wind curve points across three slope regimes for analytical charting. */
export function computeRosWindCurve(
  fuelModelId: FuelModelId,
  fuelMoisturePct: number,
  ambientTempC: number,
  relativeHumidityPct: number,
): { windKmh: number; slope0: number; slope15: number; slope30: number }[] {
  const fuel = FUEL_MODELS[fuelModelId];
  const winds = [0, 8, 16, 24, 32, 40, 48, 56, 64, 72];
  return winds.map((w) => ({
    windKmh: w,
    slope0: rFixed(
      computeRothermelCore(fuel, w, 0, fuelMoisturePct, ambientTempC, relativeHumidityPct).ros_m_min,
      2,
    ),
    slope15: rFixed(
      computeRothermelCore(fuel, w, 15, fuelMoisturePct, ambientTempC, relativeHumidityPct).ros_m_min,
      2,
    ),
    slope30: rFixed(
      computeRothermelCore(fuel, w, 30, fuelMoisturePct, ambientTempC, relativeHumidityPct).ros_m_min,
      2,
    ),
  }));
}

/**
 * 1:1 TypeScript digital twin of Python compute_forecast_uncertainty:
 * 10th-90th percentile wind/moisture uncertainty envelopes over 0..duration_minutes.
 */
export function computeForecastUncertainty(
  input: Partial<SpreadSimulationRequest> = {},
): ForecastUncertaintyResponse {
  const req: SpreadSimulationRequest = { ...DEFAULT_SIMULATION_PARAMS, ...input };
  const p10Req: SpreadSimulationRequest = {
    ...req,
    wind_speed_kmh: clamp(rFixed(req.wind_speed_kmh * 0.72, 2), 0.0, 100.0),
    fuel_moisture_pct: clamp(rFixed(req.fuel_moisture_pct + 1.5, 2), 2.0, 40.0),
  };
  const p90Req: SpreadSimulationRequest = {
    ...req,
    wind_speed_kmh: clamp(rFixed(req.wind_speed_kmh * 1.32, 2), 0.0, 100.0),
    fuel_moisture_pct: clamp(rFixed(req.fuel_moisture_pct - 1.5, 2), 2.0, 40.0),
  };

  const simP10 = simulateSpread(p10Req);
  const simP50 = simulateSpread(req);
  const simP90 = simulateSpread(p90Req);

  const bands: UncertaintyBandPoint[] = simP50.timeline.map((pt50, idx) => {
    const pt10 = simP10.timeline[idx];
    const pt90 = simP90.timeline[idx];
    return {
      minute: pt50.minute,
      p10_head_m: pt10.head_distance_uncontained_m,
      p50_head_m: pt50.head_distance_uncontained_m,
      p90_head_m: pt90.head_distance_uncontained_m,
      p10_area_ha: pt10.burned_area_uncontained_ha,
      p50_area_ha: pt50.burned_area_uncontained_ha,
      p90_area_ha: pt90.burned_area_uncontained_ha,
      p50_contained_area_ha: pt50.burned_area_contained_ha,
    };
  });

  const digest = canonicalSha256({
    fuel: req.fuel_model_id,
    p10_area: fmt(simP10.final_area_uncontained_ha, 3),
    p10_ros: fmt(simP10.rate_of_spread_m_min, 4),
    p50_area: fmt(simP50.final_area_uncontained_ha, 3),
    p50_ros: fmt(simP50.rate_of_spread_m_min, 4),
    p90_area: fmt(simP90.final_area_uncontained_ha, 3),
    p90_ros: fmt(simP90.rate_of_spread_m_min, 4),
  });

  return {
    fuel_model_id: req.fuel_model_id,
    p10_ros_m_min: simP10.rate_of_spread_m_min,
    p50_ros_m_min: simP50.rate_of_spread_m_min,
    p90_ros_m_min: simP90.rate_of_spread_m_min,
    p10_final_area_ha: simP10.final_area_uncontained_ha,
    p50_final_area_ha: simP50.final_area_uncontained_ha,
    p90_final_area_ha: simP90.final_area_uncontained_ha,
    p50_contained_area_ha: simP50.final_area_contained_ha,
    bands,
    sha256_digest: digest,
  };
}

/**
 * Evaluates exact elliptical fire head/backing/area state at any scrubbed forecast minute [0..240].
 */
export function evaluateSpreadAtMinute(
  sim: SpreadSimulationResponse,
  req: SpreadSimulationRequest,
  minuteInput: number,
): InstantaneousSpreadState {
  const minute = clamp(minuteInput, 0, Math.max(req.duration_minutes, 240));
  const ros = sim.rate_of_spread_m_min;
  const backRos = sim.backing_ros_m_min;
  const lb = Math.max(1.0, sim.length_to_breadth_ratio);
  const eff = sim.containment_effectiveness_pct / 100.0;
  const postBarrierLeak = 1.0 - eff;

  const headU = ros * minute;
  const backU = backRos * minute;
  const [areaU] = ellipseAreaPerimeter(headU, backU, lb);

  let headC = headU;
  let backC = backU;
  let areaC = areaU;
  let barrierEngaged = false;

  if (req.retardant_deployed && headU > req.retardant_drop_distance_m) {
    barrierEngaged = true;
    const excess = headU - req.retardant_drop_distance_m;
    headC = req.retardant_drop_distance_m + excess * postBarrierLeak;
    backC = backU * (0.45 + 0.55 * postBarrierLeak);
    [areaC] = ellipseAreaPerimeter(headC, backC, lb);
  }

  return {
    minute: rFixed(minute, 1),
    headUncontainedM: rFixed(headU, 2),
    headContainedM: rFixed(headC, 2),
    backUncontainedM: rFixed(backU, 2),
    backContainedM: rFixed(backC, 2),
    areaUncontainedHa: rFixed(areaU, 3),
    areaContainedHa: rFixed(areaC, 3),
    hectaresSaved: rFixed(Math.max(0.0, areaU - areaC), 3),
    barrierEngaged,
  };
}
