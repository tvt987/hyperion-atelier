import { describe, expect, it } from 'vitest';
import {
  ATTENUATION_DISTANCES_KM,
  SCENARIO_PRESETS,
  classifyNehrpSoil,
  computeBuildingIsolation,
  computeEarlyWarning,
  computeGmpeSite,
  computeMomentMagnitude,
  escapeXml,
  exportQuakeMLAndShakeMap,
  sha256Hex,
  simulateRupture,
  type SeismicScenarioInput,
} from './seismicPhysics';

const DEFAULT_INPUT: SeismicScenarioInput = SCENARIO_PRESETS[0].input;

describe('Hanks & Kanamori Moment Magnitude & Rupture Source', () => {
  it('computes exact Hanks-Kanamori Mw from fault geometry and shear modulus', () => {
    const { areaKm2, m0Nm, m0DynCm, mw } = computeMomentMagnitude(65, 18, 2.8, 32);
    const expectedM0Nm = 32e9 * (65_000 * 18_000) * 2.8;
    const expectedM0Dyn = expectedM0Nm * 1e7;
    const expectedMw = (2 / 3) * Math.log10(expectedM0Dyn) - 10.7;

    expect(areaKm2).toBeCloseTo(1170, 6);
    expect(m0Nm).toBeCloseTo(expectedM0Nm, -10);
    expect(m0DynCm).toBeCloseTo(expectedM0Dyn, -17);
    expect(mw).toBeCloseTo(expectedMw, 8);
    expect(mw).toBeGreaterThan(7.25);
    expect(mw).toBeLessThan(7.38);
  });

  it('increases Mw by exactly 2/3 for a 10x increase in average slip', () => {
    const a = computeMomentMagnitude(50, 15, 1.0, 30);
    const b = computeMomentMagnitude(50, 15, 10.0, 30);
    expect(b.mw - a.mw).toBeCloseTo(2 / 3, 8);
  });

  it('scales radiated seismic energy as 10^(1.5 * Mw + 4.8)', () => {
    const small = simulateRupture({ ...DEFAULT_INPUT, faultLengthKm: 20, faultWidthKm: 10, averageSlipM: 0.8 });
    const large = simulateRupture({ ...DEFAULT_INPUT, faultLengthKm: 200, faultWidthKm: 50, averageSlipM: 6.0 });
    const dm = large.momentMagnitude - small.momentMagnitude;
    expect(large.radiatedEnergyJ / small.radiatedEnergyJ).toBeCloseTo(10 ** (1.5 * dm), -2);
  });

  it('computes rupture duration from fault length and 0.8*Vs rupture speed', () => {
    const res = simulateRupture({ ...DEFAULT_INPUT, faultLengthKm: 84, vsKmS: 3.5 });
    expect(res.ruptureDurationS).toBeCloseTo(84 / (0.8 * 3.5), 1);
  });

  it('computes positive Brune stress drop proportional to slip', () => {
    const low = simulateRupture({ ...DEFAULT_INPUT, averageSlipM: 1.0 });
    const high = simulateRupture({ ...DEFAULT_INPUT, averageSlipM: 4.0 });
    expect(low.stressDropMpa).toBeGreaterThan(0);
    expect(high.stressDropMpa / low.stressDropMpa).toBeCloseTo(4.0, 1);
  });

  it.each([
    [1600, 'NEHRP A'],
    [820, 'NEHRP B'],
    [450, 'NEHRP C'],
    [260, 'NEHRP D'],
    [150, 'NEHRP E'],
  ])('classifies Vs30=%d m/s into %s', (vs30, prefix) => {
    expect(classifyNehrpSoil(vs30).startsWith(prefix)).toBe(true);
  });

  it.each(SCENARIO_PRESETS.map((p) => [p.id, p]))(
    'evaluates preset scenario %s cleanly with valid metrics',
    (_id, preset) => {
      const rup = simulateRupture(preset.input);
      const eew = computeEarlyWarning(preset.input, rup.momentMagnitude);
      const iso = computeBuildingIsolation(preset.input, rup.pgaG, rup.momentMagnitude);
      expect(rup.momentMagnitude).toBeGreaterThan(6.5);
      expect(rup.pgaG).toBeGreaterThan(0.05);
      expect(eew.pArrivalS).toBeLessThan(eew.sArrivalS);
      expect(iso.driftReductionPct).toBeGreaterThan(60);
    }
  );
});

describe('GMPE Attenuation, Vs30 Basin Amplification & MMI ShakeMap', () => {
  it('monotonically attenuates PGA, PGV and MMI across 5-200 km', () => {
    const rup = simulateRupture(DEFAULT_INPUT);
    expect(rup.attenuationProfile).toHaveLength(ATTENUATION_DISTANCES_KM.length);
    for (let i = 0; i < rup.attenuationProfile.length - 1; i++) {
      expect(rup.attenuationProfile[i].pgaG).toBeGreaterThan(rup.attenuationProfile[i + 1].pgaG);
      expect(rup.attenuationProfile[i].pgvCmS).toBeGreaterThan(rup.attenuationProfile[i + 1].pgvCmS);
      expect(rup.attenuationProfile[i].mmi).toBeGreaterThanOrEqual(rup.attenuationProfile[i + 1].mmi);
    }
  });

  it('amplifies soft alluvial basin soil relative to 760 m/s reference rock', () => {
    const soft = computeGmpeSite(7.2, 35, 12, 220, 'strike_slip');
    const rock = computeGmpeSite(7.2, 35, 12, 760, 'strike_slip');
    const hard = computeGmpeSite(7.2, 35, 12, 1150, 'strike_slip');
    expect(soft.siteAmplificationFactor).toBeGreaterThan(1.35);
    expect(rock.siteAmplificationFactor).toBeCloseTo(1.0, 5);
    expect(hard.siteAmplificationFactor).toBeLessThan(1.0);
    expect(soft.pgaG).toBeGreaterThan(rock.pgaG);
    expect(rock.pgaG).toBeGreaterThan(hard.pgaG);
  });

  it('ranks fault mechanism PGA as reverse > strike_slip > normal', () => {
    const rev = computeGmpeSite(7.1, 30, 12, 360, 'reverse');
    const ss = computeGmpeSite(7.1, 30, 12, 360, 'strike_slip');
    const norm = computeGmpeSite(7.1, 30, 12, 360, 'normal');
    expect(rev.pgaG).toBeGreaterThan(ss.pgaG);
    expect(ss.pgaG).toBeGreaterThan(norm.pgaG);
  });

  it('reduces near-field PGA when focal depth increases', () => {
    const shallow = computeGmpeSite(7.0, 10, 5, 360, 'strike_slip');
    const deep = computeGmpeSite(7.0, 10, 55, 360, 'strike_slip');
    expect(shallow.pgaG).toBeGreaterThan(deep.pgaG * 2);
  });

  it('clamps MMI strictly to [1, 10] with matching Roman numerals', () => {
    const weak = computeGmpeSite(4.2, 240, 40, 1100, 'normal');
    const extreme = computeGmpeSite(9.1, 5, 8, 160, 'reverse');
    expect(weak.mmi).toBeGreaterThanOrEqual(1);
    expect(extreme.mmi).toBeLessThanOrEqual(10);
    expect(['I', 'II', 'III']).toContain(weak.mmiRoman);
    expect(['IX', 'X']).toContain(extreme.mmiRoman);
  });

  it('exhibits nonlinear soil damping at high rock PGA', () => {
    const mod = computeGmpeSite(6.0, 60, 12, 200, 'strike_slip');
    const severe = computeGmpeSite(8.5, 8, 8, 200, 'reverse');
    expect(severe.siteAmplificationFactor).toBeLessThan(mod.siteAmplificationFactor);
  });
});

describe('P-Wave / S-Wave Kinematics & Earthquake Early Warning (EEW)', () => {
  it('satisfies exact delta_t = R * (1/Vs - 1/Vp) arrival physics', () => {
    const inp: SeismicScenarioInput = {
      ...DEFAULT_INPUT,
      epicentralDistanceKm: 40,
      focalDepthKm: 30,
      vpKmS: 6.0,
      vsKmS: 3.5,
      detectionLatencyS: 2.5,
    };
    const eew = computeEarlyWarning(inp, 7.2);
    const expectedSp = 50 * (1 / 3.5 - 1 / 6.0);
    expect(eew.hypocentralDistanceKm).toBeCloseTo(50, 2);
    expect(eew.pArrivalS).toBeCloseTo(50 / 6.0, 1);
    expect(eew.sArrivalS).toBeCloseTo(50 / 3.5, 1);
    expect(eew.spIntervalS).toBeCloseTo(expectedSp, 1);
    expect(eew.netWarningLeadS).toBeCloseTo(expectedSp - 2.5, 1);
    expect(eew.pArrivalS).toBeLessThan(eew.sArrivalS);
    expect(eew.sArrivalS).toBeLessThan(eew.surfaceArrivalS);
  });

  it('flags epicentral blind zone when detection latency exceeds S-P interval', () => {
    const eew = computeEarlyWarning(
      { ...DEFAULT_INPUT, epicentralDistanceKm: 5, focalDepthKm: 6, detectionLatencyS: 3.5 },
      7.1
    );
    expect(eew.inBlindZone).toBe(true);
    expect(eew.netWarningLeadS).toBe(0);
    expect(eew.mitigationActions.every((a) => a.status === 'BLIND_ZONE')).toBe(true);
  });

  it('triggers all 5 industrial mitigation systems at sufficient warning margin', () => {
    const eew = computeEarlyWarning(
      { ...DEFAULT_INPUT, epicentralDistanceKm: 75, focalDepthKm: 12, detectionLatencyS: 2.0 },
      7.8
    );
    expect(eew.inBlindZone).toBe(false);
    expect(eew.netWarningLeadS).toBeGreaterThan(6.5);
    expect(eew.mitigationActions).toHaveLength(5);
    expect(eew.mitigationActions.every((a) => a.status === 'TRIGGERED')).toBe(true);
  });

  it('places industrial mitigation on STANDBY when shaking is below MMI 4.0', () => {
    const eew = computeEarlyWarning(
      { ...DEFAULT_INPUT, epicentralDistanceKm: 200, focalDepthKm: 40, vs30Ms: 950 },
      4.6
    );
    expect(eew.alertTier).toBe('MONITORING');
    expect(eew.mitigationActions.every((a) => a.status === 'STANDBY')).toBe(true);
  });

  it('synthesizes 180-sample 3-component Z/N/E seismogram with distinct P and S phases', () => {
    const eew = computeEarlyWarning(DEFAULT_INPUT, 7.31);
    expect(eew.seismogram).toHaveLength(180);
    const preP = eew.seismogram.filter((s) => s.timeS < eew.pArrivalS - 0.5);
    const pWin = eew.seismogram.filter((s) => s.timeS >= eew.pArrivalS && s.timeS < eew.sArrivalS);
    const sWin = eew.seismogram.filter((s) => s.timeS >= eew.sArrivalS);
    const maxPre = Math.max(...preP.map((s) => Math.abs(s.nG)));
    const maxPZ = Math.max(...pWin.map((s) => Math.abs(s.zG)));
    const maxSN = Math.max(...sWin.map((s) => Math.abs(s.nG)));
    expect(maxPZ).toBeGreaterThan(maxPre * 5);
    expect(maxSN).toBeGreaterThan(maxPZ * 2.5);
  });

  it('increases raw S-P lead time monotonically across attenuation distances', () => {
    const rup = simulateRupture(DEFAULT_INPUT);
    for (let i = 0; i < rup.attenuationProfile.length - 1; i++) {
      expect(rup.attenuationProfile[i].eewLeadTimeS).toBeLessThan(
        rup.attenuationProfile[i + 1].eewLeadTimeS
      );
    }
  });
});

describe('MDOF Building Response: Fixed-Base vs Lead-Rubber Base Isolation', () => {
  it('achieves ~72% peak inter-story drift reduction on canonical San Andreas M7.3', () => {
    const rup = simulateRupture(DEFAULT_INPUT);
    const iso = computeBuildingIsolation(DEFAULT_INPUT, rup.pgaG, rup.momentMagnitude);
    expect(iso.driftReductionPct).toBeGreaterThanOrEqual(68);
    expect(iso.driftReductionPct).toBeLessThanOrEqual(76);
    expect(iso.isolatedPeakDriftPct).toBeLessThan(iso.fixedPeakDriftPct);
    expect(iso.isolatedBaseShearKn).toBeLessThan(iso.fixedBaseShearKn);
    expect(iso.isolatedPeakRoofAccelG).toBeLessThan(iso.fixedPeakRoofAccelG);
    expect(iso.periodShiftRatio).toBeGreaterThan(3.0);
  });

  it('trades higher drift reduction for larger isolator displacement when Tb increases', () => {
    const stiff = computeBuildingIsolation({ ...DEFAULT_INPUT, isolatorPeriodS: 2.0 }, 0.35, 7.2);
    const soft = computeBuildingIsolation({ ...DEFAULT_INPUT, isolatorPeriodS: 3.4 }, 0.35, 7.2);
    expect(soft.driftReductionPct).toBeGreaterThan(stiff.driftReductionPct);
    expect(soft.isolatorDisplacementCm).toBeGreaterThan(stiff.isolatorDisplacementCm);
    expect(soft.moatClearanceRequiredCm).toBeCloseTo(soft.isolatorDisplacementCm * 1.25, 1);
  });

  it('reduces isolator bearing stroke when LRB damping ratio increases', () => {
    const low = computeBuildingIsolation({ ...DEFAULT_INPUT, isolatorDampingRatio: 0.1 }, 0.35, 7.2);
    const high = computeBuildingIsolation({ ...DEFAULT_INPUT, isolatorDampingRatio: 0.28 }, 0.35, 7.2);
    expect(high.isolatorDisplacementCm).toBeLessThan(low.isolatorDisplacementCm);
    expect(high.saIsolatedG).toBeLessThan(low.saIsolatedG);
  });

  it.each([4, 10, 18, 24])('generates accurate story profiles for %d-story towers', (stories) => {
    const iso = computeBuildingIsolation({ ...DEFAULT_INPUT, stories }, 0.32, 7.3);
    expect(iso.storyProfiles).toHaveLength(stories);
    expect(iso.totalHeightM).toBeCloseTo(stories * DEFAULT_INPUT.storyHeightM, 2);
    for (let i = 0; i < stories - 1; i++) {
      expect(iso.storyProfiles[i].fixedDisplacementCm).toBeLessThan(
        iso.storyProfiles[i + 1].fixedDisplacementCm
      );
    }
  });

  it('produces 40-point damped elastic response spectrum with isolated curve strictly lower', () => {
    const iso = computeBuildingIsolation(DEFAULT_INPUT, 0.3, 7.3);
    expect(iso.responseSpectrum).toHaveLength(40);
    expect(iso.responseSpectrum[0].periodS).toBeCloseTo(0.1, 2);
    expect(iso.responseSpectrum[39].periodS).toBeCloseTo(4.0, 2);
    expect(iso.responseSpectrum.every((p) => p.saIsolatedDampingG < p.saFixedDampingG)).toBe(true);
  });

  it('improves FEMA 356 damage state under strong shaking', () => {
    const iso = computeBuildingIsolation({ ...DEFAULT_INPUT, stories: 12 }, 0.65, 7.8);
    const order = [
      'OPERATIONAL',
      'IMMEDIATE_OCCUPANCY',
      'LIFE_SAFETY',
      'COLLAPSE_PREVENTION',
      'STRUCTURAL_FAILURE',
    ];
    expect(order.indexOf(iso.isolatedDamageState)).toBeLessThan(order.indexOf(iso.fixedDamageState));
  });
});

describe('QuakeML 1.2 XML, GeoJSON ShakeMap & SHA-256 Verification', () => {
  it('matches NIST FIPS 180-4 SHA-256 test vectors exactly', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
  });

  it('escapes XML special characters cleanly', () => {
    expect(escapeXml(`Fault <A & B> "C" 'D'`)).toBe(
      'Fault &lt;A &amp; B&gt; &quot;C&quot; &apos;D&apos;'
    );
  });

  it('exports valid QuakeML 1.2 XML, RFC 7946 GeoJSON contours and deterministic SHA-256', () => {
    const rup = simulateRupture(DEFAULT_INPUT);
    const eew = computeEarlyWarning(DEFAULT_INPUT, rup.momentMagnitude);
    const iso = computeBuildingIsolation(DEFAULT_INPUT, rup.pgaG, rup.momentMagnitude);
    const exp1 = exportQuakeMLAndShakeMap(DEFAULT_INPUT, rup, eew, iso);
    const exp2 = exportQuakeMLAndShakeMap(DEFAULT_INPUT, rup, eew, iso);

    expect(exp1.sha256Digest).toHaveLength(64);
    expect(exp1.sha256Digest).toBe(exp2.sha256Digest);
    expect(exp1.quakemlXml).toContain('xmlns="http://quakeml.org/xmlns/bed/1.2"');
    expect(exp1.quakemlXml).toContain('<type>Mw</type>');
    expect(exp1.geojsonShakeMap.type).toBe('FeatureCollection');
    expect(exp1.geojsonShakeMap.features).toHaveLength(8);

    const polygons = exp1.geojsonShakeMap.features.filter((f) => f.geometry.type === 'Polygon');
    expect(polygons).toHaveLength(5);
    for (const poly of polygons) {
      const ring = (poly.geometry.coordinates as number[][][])[0];
      expect(ring).toHaveLength(25);
      expect(ring[0]).toEqual(ring[ring.length - 1]);
    }
  });
});

describe('1:1 FastAPI Numerical Parity & Boundary Resilience', () => {
  it.each([
    [5, 0.45, 0.95],
    [15, 0.3, 0.72],
    [40, 0.16, 0.42],
    [100, 0.04, 0.14],
    [200, 0.01, 0.05],
  ])('matches calibrated NGA-West2 San Andreas PGA envelope at %d km', (distKm, minG, maxG) => {
    const rup = simulateRupture({ ...DEFAULT_INPUT, epicentralDistanceKm: distKm });
    expect(rup.pgaG).toBeGreaterThanOrEqual(minG);
    expect(rup.pgaG).toBeLessThanOrEqual(maxG);
  });

  it.each([
    ['grid_substation', 1.5],
    ['fab_lithography', 2.0],
    ['gas_pipeline', 3.0],
    ['hsr_braking', 4.0],
    ['hospital_elevators', 5.0],
  ])('evaluates mitigation threshold accurately for %s (%d s)', (systemId, reqLead) => {
    const eew = computeEarlyWarning(
      { ...DEFAULT_INPUT, epicentralDistanceKm: 62, focalDepthKm: 12, detectionLatencyS: 2.5 },
      7.3
    );
    const act = eew.mitigationActions.find((a) => a.systemId === systemId);
    expect(act).toBeDefined();
    expect(act!.requiredLeadS).toBe(reqLead);
    expect(act!.marginS).toBeCloseTo(eew.netWarningLeadS - reqLead, 1);
  });

  it('produces identical San Andreas default figures to FastAPI backend', () => {
    const rup = simulateRupture(DEFAULT_INPUT);
    const eew = computeEarlyWarning(DEFAULT_INPUT, rup.momentMagnitude);
    const iso = computeBuildingIsolation(DEFAULT_INPUT, rup.pgaG, rup.momentMagnitude);

    expect(rup.momentMagnitude).toBeCloseTo(7.31, 2);
    expect(rup.ruptureAreaKm2).toBe(1170);
    expect(rup.hypocentralDistanceKm).toBeCloseTo(39.85, 2);
    expect(eew.pArrivalS).toBeCloseTo(6.64, 2);
    expect(eew.sArrivalS).toBeCloseTo(11.39, 2);
    expect(eew.spIntervalS).toBeCloseTo(4.74, 2);
    expect(iso.fixedPeriodS).toBeCloseTo(0.645, 3);
    expect(iso.isolatedPeriodS).toBeCloseTo(2.679, 3);
  });
});

