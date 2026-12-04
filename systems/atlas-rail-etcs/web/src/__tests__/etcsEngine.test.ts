import { describe, expect, it } from 'vitest';
import {
  computeBrakingCurve,
  computeCorridorCapacity,
  computeDavisResistance,
  computeSinTheta,
  computeTimetableRecovery,
  DEFAULT_CONFIG,
  exportRailMl,
  FLEET_CATALOG,
  formatMinutesAsClock,
  GOTTHARD_STATIONS,
  normalizeEtcsLevel,
  resolveAdhesionFactor,
  resolveTrain,
  roundN,
  sha256Hex,
} from '../engine/etcsEngine';

describe('ETCS Physics Engine - Fleet, Corridor & Primitives', () => {
  it('contains 4 European high-speed EMU rolling stock profiles', () => {
    expect(FLEET_CATALOG).toHaveLength(4);
    expect(FLEET_CATALOG.map((f) => f.id)).toEqual([
      'FRECCIAROSSA-1000',
      'SBB-GIRUNO-EC250',
      'TGV-M-AVELIA',
      'ICE4-BR412',
    ]);
  });

  it('defines 5 Gotthard-Alpine corridor stations spanning 180 km', () => {
    expect(GOTTHARD_STATIONS).toHaveLength(5);
    expect(GOTTHARD_STATIONS[0].code).toBe('ZUE');
    expect(GOTTHARD_STATIONS[4].code).toBe('LUG');
    expect(GOTTHARD_STATIONS[4].kilometer).toBe(180);
  });

  it('resolves rolling stock case-insensitively and defaults on empty string', () => {
    expect(resolveTrain('').id).toBe('FRECCIAROSSA-1000');
    expect(resolveTrain('sbb-giruno-ec250').id).toBe('SBB-GIRUNO-EC250');
    expect(resolveTrain('tgv-m-avelia').id).toBe('TGV-M-AVELIA');
    expect(resolveTrain('ice4-br412').id).toBe('ICE4-BR412');
  });

  it('throws on unknown rolling stock id', () => {
    expect(() => resolveTrain('UNKNOWN-EMU')).toThrow(/Unknown rolling stock/);
  });

  it('resolves adhesion factors for dry, wet, and frost rail states', () => {
    expect(resolveAdhesionFactor('dry')).toBe(1.0);
    expect(resolveAdhesionFactor('wet')).toBe(0.88);
    expect(resolveAdhesionFactor('frost')).toBe(0.78);
    expect(() => resolveAdhesionFactor('grease')).toThrow(/Unsupported adhesion/);
  });

  it('normalizes ETCS levels L2 and L3 and rejects L1', () => {
    expect(normalizeEtcsLevel('l2')).toBe('L2');
    expect(normalizeEtcsLevel('L3')).toBe('L3');
    expect(() => normalizeEtcsLevel('L1')).toThrow(/Unsupported ETCS level/);
  });

  it('computes exact trigonometric sin(theta) from permille track grade', () => {
    expect(computeSinTheta(0)).toBe(0);
    expect(computeSinTheta(10)).toBeCloseTo(10 / Math.sqrt(1_000_100), 10);
    expect(computeSinTheta(-25)).toBeCloseTo(-25 / Math.sqrt(1_000_625), 10);
  });

  it('formats dispatch minutes into HH:MM:SS Swiss clock notation', () => {
    expect(formatMinutesAsClock(480)).toBe('08:00:00');
    expect(formatMinutesAsClock(495.5)).toBe('08:15:30');
    expect(formatMinutesAsClock(539.999)).toBe('09:00:00');
  });

  it('computes exact FIPS 180-4 SHA-256 digests', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('rounds away from zero identically to .NET MidpointRounding.AwayFromZero', () => {
    expect(roundN(2.345, 2)).toBe(2.35);
    expect(roundN(-2.345, 2)).toBe(-2.35);
    expect(roundN(0, 2)).toBe(0);
  });
});

describe('ETCS Physics Engine - Davis Aerodynamic Drag & Braking Curves', () => {
  it('computes Davis resistance F_r = A + B*v + C*v^2 + m*g*sin(theta) at 300 km/h', () => {
    const train = resolveTrain('FRECCIAROSSA-1000');
    const davis = computeDavisResistance(train, 300, 0);
    expect(davis.rollingKn).toBe(4.5);
    expect(davis.mechanicalKn).toBe(5.167);
    expect(davis.aerodynamicKn).toBe(50.0);
    expect(davis.gradientKn).toBe(0);
    expect(davis.totalResistanceKn).toBe(59.667);
    expect(davis.tractionPowerMw).toBe(4.972);
  });

  it('increases traction resistance and power on +12.5 permille Alpine climb', () => {
    const train = resolveTrain('FRECCIAROSSA-1000');
    const flat = computeDavisResistance(train, 300, 0);
    const climb = computeDavisResistance(train, 300, 12.5);
    expect(climb.gradientKn).toBeGreaterThan(55);
    expect(climb.totalResistanceKn).toBeGreaterThan(flat.totalResistanceKn + 55);
    expect(climb.tractionPowerMw).toBeGreaterThan(flat.tractionPowerMw);
  });

  it('enforces strict UNISIG SUBSET-026 hierarchy P <= W <= SBI <= EBI at all 41 points', () => {
    const curve = computeBrakingCurve({});
    expect(curve.curvePoints).toHaveLength(41);
    expect(curve.curvePoints[0].distanceToEoaM).toBe(0);
    expect(curve.curvePoints[0].permittedKmh).toBe(0);
    expect(curve.curvePoints[0].ebiKmh).toBeGreaterThan(0);

    for (const pt of curve.curvePoints) {
      expect(pt.permittedKmh).toBeLessThanOrEqual(pt.warningKmh + 1e-6);
      expect(pt.warningKmh).toBeLessThanOrEqual(pt.sbiKmh + 1e-6);
      expect(pt.sbiKmh).toBeLessThanOrEqual(pt.ebiKmh + 1e-6);
      expect(pt.fixedBlockTargetKmh).toBeLessThanOrEqual(pt.permittedKmh + 1e-6);
    }
  });

  it('produces monotonically non-decreasing speed envelopes as distance to EOA grows', () => {
    const curve = computeBrakingCurve({ cruiseSpeedKmh: 300 });
    for (let i = 1; i < curve.curvePoints.length; i++) {
      expect(curve.curvePoints[i].distanceToEoaM).toBeGreaterThan(curve.curvePoints[i - 1].distanceToEoaM);
      expect(curve.curvePoints[i].permittedKmh).toBeGreaterThanOrEqual(curve.curvePoints[i - 1].permittedKmh);
      expect(curve.curvePoints[i].ebiKmh).toBeGreaterThanOrEqual(curve.curvePoints[i - 1].ebiKmh);
    }
  });

  it('computes shorter emergency braking distance than service braking distance', () => {
    const curve = computeBrakingCurve({ cruiseSpeedKmh: 300, serviceDecelMs2: 0.9, emergencyDecelMs2: 1.2 });
    expect(curve.emergencyBrakingDistanceM).toBeLessThan(curve.serviceBrakingDistanceM);
    expect(curve.serviceBrakingDistanceM).toBe(4566.4);
    expect(curve.emergencyBrakingDistanceM).toBe(2910.2);
  });

  it('lengthens braking distance under wet and frost wheel-rail adhesion', () => {
    const dry = computeBrakingCurve({ adhesionMode: 'dry' });
    const wet = computeBrakingCurve({ adhesionMode: 'wet' });
    const frost = computeBrakingCurve({ adhesionMode: 'frost' });
    expect(wet.serviceBrakingDistanceM).toBeGreaterThan(dry.serviceBrakingDistanceM);
    expect(frost.serviceBrakingDistanceM).toBeGreaterThan(wet.serviceBrakingDistanceM);
  });

  it('lengthens braking distance on downhill grades and shortens it on uphill grades', () => {
    const up = computeBrakingCurve({ gradePermille: 15 });
    const flat = computeBrakingCurve({ gradePermille: 0 });
    const down = computeBrakingCurve({ gradePermille: -15 });
    expect(up.serviceBrakingDistanceM).toBeLessThan(flat.serviceBrakingDistanceM);
    expect(down.serviceBrakingDistanceM).toBeGreaterThan(flat.serviceBrakingDistanceM);
  });

  it('respects non-zero target speed restriction floor at EOA', () => {
    const slow = computeBrakingCurve({ cruiseSpeedKmh: 300, targetSpeedKmh: 160 });
    expect(slow.curvePoints[0].permittedKmh).toBe(160);
    expect(slow.serviceBrakingDistanceM).toBeLessThan(computeBrakingCurve({ cruiseSpeedKmh: 300 }).serviceBrakingDistanceM);
  });

  it('shows major inter-train spacing savings for L3 Moving-Block vs L2 Fixed-Block', () => {
    const curve = computeBrakingCurve({});
    expect(curve.l2FixedBlockSpacingM).toBe(9002);
    expect(curve.l3MovingBlockSpacingM).toBe(4968.4);
    expect(curve.spacingSavingsPercent).toBeGreaterThan(44);
  });

  it('rejects out-of-range braking curve parameters', () => {
    expect(() => computeBrakingCurve({ cruiseSpeedKmh: 45 })).toThrow(RangeError);
    expect(() => computeBrakingCurve({ cruiseSpeedKmh: 300, targetSpeedKmh: 310 })).toThrow(RangeError);
    expect(() => computeBrakingCurve({ serviceDecelMs2: 0.2 })).toThrow(RangeError);
    expect(() => computeBrakingCurve({ serviceDecelMs2: 1.1, emergencyDecelMs2: 0.9 })).toThrow(RangeError);
    expect(() => computeBrakingCurve({ blockLengthM: 200 })).toThrow(RangeError);
  });
});

describe('ETCS Physics Engine - Corridor Headway & 25 kV Regenerative Braking', () => {
  it('delivers +42.03% Moving-Block corridor throughput boost at 300 km/h baseline', () => {
    const cap = computeCorridorCapacity({});
    expect(cap.l2TrainsPerHour).toBe(20.81);
    expect(cap.l3TrainsPerHour).toBe(29.55);
    expect(cap.throughputBoostPercent).toBe(42.03);
    expect(cap.l3HeadwaySec).toBeLessThan(cap.l2HeadwaySec);
    expect(cap.speedSweep).toHaveLength(8);
  });

  it('scales L2 advantage higher with longer legacy fixed-block sections', () => {
    const b1200 = computeCorridorCapacity({ blockLengthM: 1200 });
    const b3200 = computeCorridorCapacity({ blockLengthM: 3200 });
    expect(b3200.throughputBoostPercent).toBeGreaterThan(b1200.throughputBoostPercent);
    expect(b3200.l3TrainsPerHour).toBe(b1200.l3TrainsPerHour);
  });

  it('recovers realistic kinetic energy into 25 kV catenary grid within EN 50163 voltage limits', () => {
    const cap = computeCorridorCapacity({});
    const r = cap.regenerativeBraking;
    expect(r.kineticEnergyPerStopKwh).toBeGreaterThan(r.recoveredPerStopKwh);
    expect(r.dragLossPerStopKwh).toBeGreaterThan(25);
    expect(r.recoveredPerStopKwh).toBeGreaterThan(250);
    expect(r.dailyCorridorRecoveryMwh).toBeGreaterThan(140);
    expect(r.catenaryVoltageKv).toBeGreaterThanOrEqual(25.0);
    expect(r.catenaryVoltageKv).toBeLessThanOrEqual(27.5);
    expect(r.co2AvoidedTonnesPerYear).toBeGreaterThan(10000);
  });

  it('increases regenerative braking yield on descending Alpine gradients', () => {
    const down = computeCorridorCapacity({ gradePermille: -12 });
    const flat = computeCorridorCapacity({ gradePermille: 0 });
    const up = computeCorridorCapacity({ gradePermille: 12 });
    expect(down.regenerativeBraking.recoveredPerStopKwh).toBeGreaterThan(flat.regenerativeBraking.recoveredPerStopKwh);
    expect(flat.regenerativeBraking.recoveredPerStopKwh).toBeGreaterThan(up.regenerativeBraking.recoveredPerStopKwh);
  });

  it('improves daily MWh recovery and reduces voltage rise when grid receptivity increases', () => {
    const low = computeCorridorCapacity({ gridReceptivity: 0.5 });
    const high = computeCorridorCapacity({ gridReceptivity: 0.95 });
    expect(high.regenerativeBraking.dailyCorridorRecoveryMwh).toBeGreaterThan(low.regenerativeBraking.dailyCorridorRecoveryMwh);
    expect(high.regenerativeBraking.catenaryVoltageKv).toBeLessThanOrEqual(low.regenerativeBraking.catenaryVoltageKv);
  });

  it('rejects invalid corridor capacity input ranges', () => {
    expect(() => computeCorridorCapacity({ cruiseSpeedKmh: 50 })).toThrow(RangeError);
    expect(() => computeCorridorCapacity({ serviceDecelMs2: 0.2 })).toThrow(RangeError);
    expect(() => computeCorridorCapacity({ blockLengthM: 100 })).toThrow(RangeError);
    expect(() => computeCorridorCapacity({ dailyTrains: 2 })).toThrow(RangeError);
    expect(() => computeCorridorCapacity({ stopsPerTrip: 0 })).toThrow(RangeError);
    expect(() => computeCorridorCapacity({ gridReceptivity: 0.1 })).toThrow(RangeError);
  });
});

describe('ETCS Physics Engine - Timetable Recovery & RailML 3.2 Export', () => {
  it('simulates 8 trains across 5 stations with strictly monotonic passage times', () => {
    const tt = computeTimetableRecovery({});
    expect(tt.trains).toHaveLength(8);
    expect(tt.corridorStations).toHaveLength(5);
    expect(tt.disruptedTrainNumber).toBe('IC-502');
    expect(tt.disruptionStationCode).toBe('ZUG');

    for (const train of tt.trains) {
      expect(train.stations).toHaveLength(5);
      for (let s = 1; s < 5; s++) {
        expect(train.stations[s].scheduledMin).toBeGreaterThan(train.stations[s - 1].scheduledMin);
        expect(train.stations[s].level2Min).toBeGreaterThan(train.stations[s - 1].level2Min);
        expect(train.stations[s].level3Min).toBeGreaterThan(train.stations[s - 1].level3Min);
      }
    }
  });

  it('mitigates cascading knock-on delays under ETCS Level-3 Moving-Block', () => {
    const tt = computeTimetableRecovery({ scheduledHeadwayMin: 4.0, primaryDelayMin: 9.0 });
    expect(tt.minHeadwayL3Min).toBeLessThan(tt.minHeadwayL2Min);
    expect(tt.totalKnockOnDelayL3Min).toBeLessThan(tt.totalKnockOnDelayL2Min);
    expect(tt.delayReductionPercent).toBeGreaterThan(30);
    expect(tt.punctualitySlaL3Percent).toBeGreaterThanOrEqual(tt.punctualitySlaL2Percent);
  });

  it('yields 100% punctuality when primary delay is zero', () => {
    const tt = computeTimetableRecovery({ primaryDelayMin: 0 });
    expect(tt.totalKnockOnDelayL2Min).toBe(0);
    expect(tt.totalKnockOnDelayL3Min).toBe(0);
    expect(tt.punctualitySlaL2Percent).toBe(100);
    expect(tt.punctualitySlaL3Percent).toBe(100);
  });

  it('enforces minimum safe inter-train headway at every station', () => {
    const tt = computeTimetableRecovery({ scheduledHeadwayMin: 3.5, primaryDelayMin: 10.0 });
    for (let i = 1; i < tt.trains.length; i++) {
      for (let s = 0; s < 5; s++) {
        expect(tt.trains[i].stations[s].level2Min - tt.trains[i - 1].stations[s].level2Min).toBeGreaterThanOrEqual(
          tt.minHeadwayL2Min - 0.02,
        );
        expect(tt.trains[i].stations[s].level3Min - tt.trains[i - 1].stations[s].level3Min).toBeGreaterThanOrEqual(
          tt.minHeadwayL3Min - 0.02,
        );
      }
    }
  });

  it('rejects invalid timetable recovery parameters', () => {
    expect(() => computeTimetableRecovery({ cruiseSpeedKmh: 90 })).toThrow(RangeError);
    expect(() => computeTimetableRecovery({ scheduledHeadwayMin: 1 })).toThrow(RangeError);
    expect(() => computeTimetableRecovery({ primaryDelayMin: -2 })).toThrow(RangeError);
  });

  it('exports deterministic RailML 3.2 + ETCS Packet 15 JSON with SHA-256 checksum', () => {
    const exp1 = exportRailMl({});
    const exp2 = exportRailMl({});
    expect(exp1.schema).toBe('railml-3.2+etcs-packet15');
    expect(exp1.corridorId).toBe('CH-SBB-GOT-HSR-01');
    expect(exp1.movementAuthorities).toHaveLength(6);
    expect(exp1.recoveredTimetable).toHaveLength(8);
    expect(exp1.checksumSha256).toHaveLength(64);
    expect(exp1.checksumSha256).toBe('6dbebea1c8dc3485115fd97d628bbc8294befffd4415d12a5edba7af97e9a0ce');
    expect(exp1.checksumSha256).toBe(exp2.checksumSha256);
    expect(exp1.movementAuthorities.filter((m) => m.regenCatenaryKw > 0)).toHaveLength(2);
  });

  it('produces distinct RailML checksum and higher throughput for L3 vs L2', () => {
    const l2 = exportRailMl({ etcsLevel: 'L2' });
    const l3 = exportRailMl({ etcsLevel: 'L3' });
    expect(l3.checksumSha256).not.toBe(l2.checksumSha256);
    expect(l3.corridorThroughputTrainsPerHour).toBeGreaterThan(l2.corridorThroughputTrainsPerHour);
    expect(l3.movementAuthorities[0].safeSeparationM).toBeLessThan(l2.movementAuthorities[0].safeSeparationM);
  });

  it('exports valid defaults matching CorridorSimulationConfig', () => {
    expect(DEFAULT_CONFIG.trainId).toBe('FRECCIAROSSA-1000');
    expect(DEFAULT_CONFIG.etcsLevel).toBe('L3');
    expect(DEFAULT_CONFIG.cruiseSpeedKmh).toBe(300);
    expect(DEFAULT_CONFIG.serviceDecelMs2).toBe(0.9);
    expect(DEFAULT_CONFIG.emergencyDecelMs2).toBe(1.2);
  });
});
