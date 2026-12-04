import { describe, expect, it } from 'vitest';
import {
  MAV_CMD_DO_CHANGE_SPEED,
  MAV_CMD_DO_SET_ROI_LOCATION,
  MAV_CMD_NAV_LOITER_TURNS,
  MAV_CMD_NAV_RETURN_TO_LAUNCH,
  MAV_CMD_NAV_TAKEOFF,
  MAV_CMD_NAV_WAYPOINT,
  enuToWgs84,
  exportMavlinkMission,
  sha256Hex,
} from '../mavlinkExport';
import { DEFAULT_SIM_REQUEST } from '../swarmPhysics';

describe('mavlinkExport QGroundControl .plan & WGS-84 converter', () => {
  it('matches NIST FIPS 180-4 SHA-256 test vectors', () => {
    expect(sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });

  it('converts ENU origin and cardinal 111.319m deltas to WGS-84', () => {
    expect(enuToWgs84(0, 0, 0, 37.4275, -122.1697, 12)).toEqual([37.4275, -122.1697, 12]);
    const [latN, lonN, altN] = enuToWgs84(0, 40, 111.319, 0, 0, 10);
    expect(latN).toBeCloseTo(0.001, 5);
    expect(lonN).toBeCloseTo(0, 6);
    expect(altN).toBeCloseTo(50, 2);
  });

  it('exports valid QGroundControl .plan with standard MAV_CMD sequence', () => {
    const res = exportMavlinkMission({
      drone_count: 32,
      formation: 'v_wedge',
      home_lat: 37.4275,
      home_lon: -122.1697,
      home_alt_m: 12,
      cruise_speed_mps: 12,
      jamming: DEFAULT_SIM_REQUEST.jamming,
      safety_radius_m: 4.2,
      byzantine_count: 2,
      seed: 51042,
    });
    expect(res.format).toBe('QGroundControl.plan');
    expect(res.checksum_sha256).toHaveLength(64);
    const items = res.qgc_plan.mission.items;
    expect(items[0].command).toBe(MAV_CMD_NAV_TAKEOFF);
    expect(items[1].command).toBe(MAV_CMD_DO_CHANGE_SPEED);
    expect(items.some((i) => i.command === MAV_CMD_NAV_WAYPOINT)).toBe(true);
    expect(items.some((i) => i.command === MAV_CMD_DO_SET_ROI_LOCATION)).toBe(true);
    expect(items[items.length - 1].command).toBe(MAV_CMD_NAV_RETURN_TO_LAUNCH);
  });

  it('appends MAV_CMD_NAV_LOITER_TURNS for orbit_ring and geodesic_dome only', () => {
    const base = {
      drone_count: 24,
      home_lat: 37.4275,
      home_lon: -122.1697,
      home_alt_m: 12,
      cruise_speed_mps: 12,
      jamming: DEFAULT_SIM_REQUEST.jamming,
      safety_radius_m: 4.2,
      byzantine_count: 1,
      seed: 51042,
    };
    const orbit = exportMavlinkMission({ ...base, formation: 'orbit_ring' });
    const dome = exportMavlinkMission({ ...base, formation: 'geodesic_dome' });
    const grid = exportMavlinkMission({ ...base, formation: 'search_grid' });
    expect(orbit.qgc_plan.mission.items.some((i) => i.command === MAV_CMD_NAV_LOITER_TURNS)).toBe(true);
    expect(dome.qgc_plan.mission.items.some((i) => i.command === MAV_CMD_NAV_LOITER_TURNS)).toBe(true);
    expect(grid.qgc_plan.mission.items.some((i) => i.command === MAV_CMD_NAV_LOITER_TURNS)).toBe(false);
  });

  it('embeds NFZ exclusion circle only when RF jamming is active', () => {
    const withJam = exportMavlinkMission({
      drone_count: 24,
      formation: 'v_wedge',
      home_lat: 10.7769,
      home_lon: 106.7009,
      home_alt_m: 8,
      cruise_speed_mps: 12,
      jamming: { ...DEFAULT_SIM_REQUEST.jamming, enabled: true },
      safety_radius_m: 4.2,
      byzantine_count: 2,
      seed: 51042,
    });
    const noJam = exportMavlinkMission({
      drone_count: 24,
      formation: 'v_wedge',
      home_lat: 10.7769,
      home_lon: 106.7009,
      home_alt_m: 8,
      cruise_speed_mps: 12,
      jamming: { ...DEFAULT_SIM_REQUEST.jamming, enabled: false },
      safety_radius_m: 4.2,
      byzantine_count: 2,
      seed: 51042,
    });
    expect(withJam.geofence_nfz_included).toBe(true);
    expect(withJam.qgc_plan.geoFence.circles).toHaveLength(1);
    expect(withJam.qgc_plan.geoFence.circles[0].inclusion).toBe(false);
    expect(noJam.geofence_nfz_included).toBe(false);
    expect(noJam.qgc_plan.geoFence.circles).toHaveLength(0);
  });

  it('produces identical SHA-256 digest across repeated deterministic runs', () => {
    const req = {
      drone_count: 28,
      formation: 'search_grid' as const,
      home_lat: 37.4275,
      home_lon: -122.1697,
      home_alt_m: 12,
      cruise_speed_mps: 11.5,
      jamming: DEFAULT_SIM_REQUEST.jamming,
      safety_radius_m: 4.2,
      byzantine_count: 2,
      seed: 4242,
    };
    const r1 = exportMavlinkMission(req);
    const r2 = exportMavlinkMission(req);
    expect(r1.checksum_sha256).toBe(r2.checksum_sha256);
    expect(r1.qgc_plan).toEqual(r2.qgc_plan);
  });

  it('excludes quarantined Byzantine drones from MAVLink mission waypoints', () => {
    const res = exportMavlinkMission({
      drone_count: 20,
      formation: 'v_wedge',
      home_lat: 37.4275,
      home_lon: -122.1697,
      home_alt_m: 12,
      cruise_speed_mps: 12,
      jamming: DEFAULT_SIM_REQUEST.jamming,
      safety_radius_m: 4.2,
      byzantine_count: 3,
      seed: 51042,
    });
    expect(res.qgc_plan.stratosSwarmMeta.quarantinedNodes).toBe(3);
    expect(res.qgc_plan.stratosSwarmMeta.healthyNodes).toBe(17);
    const wpLabels = res.qgc_plan.mission.items
      .filter((i) => i.command === MAV_CMD_NAV_WAYPOINT)
      .map((i) => i.label);
    expect(wpLabels).toHaveLength(16);
    expect(wpLabels.every((lbl) => !lbl.includes('DEAD_RECKONING'))).toBe(true);
  });
});
