import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { optimizeBaseIsolation } from './seismicAnalytics';
import {
  computeBuildingIsolation,
  computeEarlyWarning,
  computeGmpeSite,
  exportQuakeMLAndShakeMap,
  simulateRupture,
  type FaultType,
  type SeismicScenarioInput,
} from './seismicPhysics';

interface GoldenScenario {
  id: string;
  input: {
    event_name: string;
    fault_length_km: number;
    fault_width_km: number;
    average_slip_m: number;
    shear_modulus_gpa: number;
    focal_depth_km: number;
    epicentral_distance_km: number;
    vs30_m_s: number;
    fault_type: FaultType;
    vp_km_s: number;
    vs_km_s: number;
    latitude: number;
    longitude: number;
    detection_latency_s: number;
    stories: number;
    story_height_m: number;
    story_mass_tons: number;
    isolator_period_s: number;
    isolator_damping_ratio: number;
    max_moat_clearance_cm: number;
    origin_time_utc: string;
  };
  expected: {
    rupture_area_km2: number;
    seismic_moment_nm: number;
    moment_magnitude: number;
    radiated_energy_j: number;
    rupture_duration_s: number;
    stress_drop_mpa: number;
    hypocentral_distance_km: number;
    site_amplification_factor: number;
    pga_rock_g: number;
    pga_g: number;
    pgv_cm_s: number;
    mmi: number;
    mmi_roman: string;
    p_arrival_s: number;
    s_arrival_s: number;
    surface_arrival_s: number;
    sp_interval_s: number;
    net_warning_lead_s: number;
    blind_zone_radius_km: number;
    in_blind_zone: boolean;
    alert_tier: string;
    fixed_period_s: number;
    isolated_period_s: number;
    period_shift_ratio: number;
    fixed_peak_drift_pct: number;
    isolated_peak_drift_pct: number;
    drift_reduction_pct: number;
    base_shear_reduction_pct: number;
    isolator_displacement_cm: number;
    moat_clearance_required_cm: number;
    fixed_damage_state: string;
    isolated_damage_state: string;
    optimal_period_s: number;
    optimal_damping_ratio: number;
    optimal_drift_pct: number;
    optimal_moat_clearance_cm: number;
    quakeml_sha256: string;
  };
}

interface GoldenFile {
  version: string;
  invariants: {
    vs30_monotonic_pair: {
      moment_magnitude: number;
      epicentral_distance_km: number;
      focal_depth_km: number;
      fault_type: FaultType;
      soft_vs30_m_s: number;
      rock_vs30_m_s: number;
      hard_vs30_m_s: number;
    };
    lrb_min_drift_reduction_pct_at_tb_ge_2_5: number;
  };
  scenarios: GoldenScenario[];
}

const GOLDEN_PATH = resolve(__dirname, '../../../tests/golden_vectors.json');
const GOLDEN: GoldenFile = JSON.parse(readFileSync(GOLDEN_PATH, 'utf-8'));

function toScenarioInput(raw: GoldenScenario['input']): SeismicScenarioInput {
  return {
    eventName: raw.event_name,
    faultLengthKm: raw.fault_length_km,
    faultWidthKm: raw.fault_width_km,
    averageSlipM: raw.average_slip_m,
    shearModulusGpa: raw.shear_modulus_gpa,
    focalDepthKm: raw.focal_depth_km,
    epicentralDistanceKm: raw.epicentral_distance_km,
    vs30Ms: raw.vs30_m_s,
    faultType: raw.fault_type,
    vpKmS: raw.vp_km_s,
    vsKmS: raw.vs_km_s,
    latitude: raw.latitude,
    longitude: raw.longitude,
    detectionLatencyS: raw.detection_latency_s,
    stories: raw.stories,
    storyHeightM: raw.story_height_m,
    storyMassTons: raw.story_mass_tons,
    isolatorPeriodS: raw.isolator_period_s,
    isolatorDampingRatio: raw.isolator_damping_ratio,
    originTimeUtc: raw.origin_time_utc,
  };
}

describe('Shared Cross-Language Golden Vectors (tests/golden_vectors.json)', () => {
  it('verifies GMPE Vs30 monotonic site amplification invariant (soft > rock > hard)', () => {
    const p = GOLDEN.invariants.vs30_monotonic_pair;
    const soft = computeGmpeSite(
      p.moment_magnitude,
      p.epicentral_distance_km,
      p.focal_depth_km,
      p.soft_vs30_m_s,
      p.fault_type,
    );
    const rock = computeGmpeSite(
      p.moment_magnitude,
      p.epicentral_distance_km,
      p.focal_depth_km,
      p.rock_vs30_m_s,
      p.fault_type,
    );
    const hard = computeGmpeSite(
      p.moment_magnitude,
      p.epicentral_distance_km,
      p.focal_depth_km,
      p.hard_vs30_m_s,
      p.fault_type,
    );
    expect(soft.pgaG).toBeGreaterThan(rock.pgaG);
    expect(rock.pgaG).toBeGreaterThan(hard.pgaG);
    expect(soft.siteAmplificationFactor).toBeGreaterThan(1.0);
    expect(rock.siteAmplificationFactor).toBeCloseTo(1.0, 5);
    expect(hard.siteAmplificationFactor).toBeLessThan(1.0);
  });

  describe.each(GOLDEN.scenarios)('Scenario: $id', (scenario) => {
    const inp = toScenarioInput(scenario.input);
    const exp = scenario.expected;

    it('matches Hanks-Kanamori Mw, Brune stress drop, and GMPE site outputs', () => {
      const rup = simulateRupture(inp);
      expect(rup.ruptureAreaKm2).toBeCloseTo(exp.rupture_area_km2, 2);
      expect(rup.seismicMomentNm).toBeCloseTo(exp.seismic_moment_nm, -12);
      expect(rup.momentMagnitude).toBeCloseTo(exp.moment_magnitude, 2);
      expect(rup.ruptureDurationS).toBeCloseTo(exp.rupture_duration_s, 1);
      expect(rup.stressDropMpa).toBeCloseTo(exp.stress_drop_mpa, 2);
      expect(rup.hypocentralDistanceKm).toBeCloseTo(exp.hypocentral_distance_km, 2);
      expect(rup.siteAmplificationFactor).toBeCloseTo(exp.site_amplification_factor, 3);
      expect(rup.pgaRockG).toBeCloseTo(exp.pga_rock_g, 3);
      expect(rup.pgaG).toBeCloseTo(exp.pga_g, 3);
      expect(rup.pgvCmS).toBeCloseTo(exp.pgv_cm_s, 1);
      expect(rup.mmi).toBeCloseTo(exp.mmi, 2);
      expect(rup.mmiRoman).toBe(exp.mmi_roman);
    });

    it('matches P/S wave arrival kinematics and EEW lead time / blind zone', () => {
      const rup = simulateRupture(inp);
      const eew = computeEarlyWarning(inp, rup.momentMagnitude);
      expect(eew.pArrivalS).toBeCloseTo(exp.p_arrival_s, 2);
      expect(eew.sArrivalS).toBeCloseTo(exp.s_arrival_s, 2);
      expect(eew.surfaceArrivalS).toBeCloseTo(exp.surface_arrival_s, 2);
      expect(eew.spIntervalS).toBeCloseTo(exp.sp_interval_s, 2);
      expect(eew.netWarningLeadS).toBeCloseTo(exp.net_warning_lead_s, 2);
      expect(eew.blindZoneRadiusKm).toBeCloseTo(exp.blind_zone_radius_km, 2);
      expect(eew.inBlindZone).toBe(exp.in_blind_zone);
      expect(eew.alertTier).toBe(exp.alert_tier);
    });

    it('matches Fixed-Base vs LRB Base Isolation and enforces >= 60% drift cut at Tb >= 2.5s', () => {
      const rup = simulateRupture(inp);
      const iso = computeBuildingIsolation(inp, rup.pgaG, rup.momentMagnitude);
      expect(iso.fixedPeriodS).toBeCloseTo(exp.fixed_period_s, 3);
      expect(iso.isolatedPeriodS).toBeCloseTo(exp.isolated_period_s, 3);
      expect(iso.periodShiftRatio).toBeCloseTo(exp.period_shift_ratio, 2);
      expect(iso.fixedPeakDriftPct).toBeCloseTo(exp.fixed_peak_drift_pct, 3);
      expect(iso.isolatedPeakDriftPct).toBeCloseTo(exp.isolated_peak_drift_pct, 3);
      expect(iso.driftReductionPct).toBeCloseTo(exp.drift_reduction_pct, 1);
      expect(iso.baseShearReductionPct).toBeCloseTo(exp.base_shear_reduction_pct, 1);
      expect(iso.isolatorDisplacementCm).toBeCloseTo(exp.isolator_displacement_cm, 2);
      expect(iso.moatClearanceRequiredCm).toBeCloseTo(exp.moat_clearance_required_cm, 2);
      expect(iso.fixedDamageState).toBe(exp.fixed_damage_state);
      expect(iso.isolatedDamageState).toBe(exp.isolated_damage_state);
      if (inp.isolatorPeriodS >= 2.5) {
        expect(iso.driftReductionPct).toBeGreaterThanOrEqual(
          GOLDEN.invariants.lrb_min_drift_reduction_pct_at_tb_ge_2_5,
        );
      }
    });

    it('matches LRB Pareto moat-vs-drift optimizer and exact QuakeML 1.2 SHA-256 digest', () => {
      const rup = simulateRupture(inp);
      const eew = computeEarlyWarning(inp, rup.momentMagnitude);
      const iso = computeBuildingIsolation(inp, rup.pgaG, rup.momentMagnitude);
      const opt = optimizeBaseIsolation(
        inp,
        rup.pgaG,
        rup.momentMagnitude,
        scenario.input.max_moat_clearance_cm,
      );
      expect(opt.optimalPeriodS).toBeCloseTo(exp.optimal_period_s, 2);
      expect(opt.optimalDampingRatio).toBeCloseTo(exp.optimal_damping_ratio, 2);
      expect(opt.optimalDriftPct).toBeCloseTo(exp.optimal_drift_pct, 3);
      expect(opt.optimalMoatClearanceCm).toBeCloseTo(exp.optimal_moat_clearance_cm, 2);

      const exported = exportQuakeMLAndShakeMap(inp, rup, eew, iso);
      expect(exported.quakemlSha256).toBe(exp.quakeml_sha256);
    });
  });
});
