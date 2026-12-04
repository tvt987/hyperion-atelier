from __future__ import annotations

import math

from app.mavlink import (
    MAV_CMD_DO_CHANGE_SPEED,
    MAV_CMD_DO_SET_ROI_LOCATION,
    MAV_CMD_NAV_LOITER_TURNS,
    MAV_CMD_NAV_RETURN_TO_LAUNCH,
    MAV_CMD_NAV_TAKEOFF,
    MAV_CMD_NAV_WAYPOINT,
    enu_to_wgs84,
    export_mavlink_mission,
)
from app.models import ExportMavlinkRequest, FormationType, JammingConfig, Vec3


def test_enu_to_wgs84_origin_is_home() -> None:
    lat, lon, alt = enu_to_wgs84(0.0, 0.0, 0.0, 37.4275, -122.1697, 12.0)
    assert math.isclose(lat, 37.4275, abs_tol=1e-7)
    assert math.isclose(lon, -122.1697, abs_tol=1e-7)
    assert math.isclose(alt, 12.0, abs_tol=1e-3)


def test_enu_to_wgs84_north_and_east_deltas() -> None:
    lat_n, lon_n, alt_n = enu_to_wgs84(0.0, 40.0, 111.319, 0.0, 0.0, 10.0)
    assert math.isclose(lat_n, 0.001, abs_tol=1e-5)
    assert math.isclose(lon_n, 0.0, abs_tol=1e-7)
    assert math.isclose(alt_n, 50.0, abs_tol=1e-2)

    lat_e, lon_e, _ = enu_to_wgs84(111.319, 0.0, 0.0, 0.0, 0.0, 10.0)
    assert math.isclose(lat_e, 0.0, abs_tol=1e-7)
    assert math.isclose(lon_e, 0.001, abs_tol=1e-5)


def test_export_mavlink_qgc_plan_structure_and_commands() -> None:
    req = ExportMavlinkRequest(drone_count=32, formation=FormationType.V_WEDGE)
    res = export_mavlink_mission(req)
    assert res.format == "QGroundControl.plan"
    assert res.mavlink_dialect == "common-v2"
    assert len(res.checksum_sha256) == 64

    plan = res.qgc_plan
    assert plan["fileType"] == "Plan"
    assert plan["groundStation"] == "QGroundControl"
    items = plan["mission"]["items"]
    assert len(items) == res.waypoint_count
    assert items[0]["command"] == MAV_CMD_NAV_TAKEOFF
    assert items[1]["command"] == MAV_CMD_DO_CHANGE_SPEED
    assert any(it["command"] == MAV_CMD_NAV_WAYPOINT for it in items)
    assert any(it["command"] == MAV_CMD_DO_SET_ROI_LOCATION for it in items)
    assert items[-1]["command"] == MAV_CMD_NAV_RETURN_TO_LAUNCH


def test_export_mavlink_includes_loiter_for_orbit_and_dome() -> None:
    orbit = export_mavlink_mission(ExportMavlinkRequest(formation=FormationType.ORBIT_RING))
    dome = export_mavlink_mission(ExportMavlinkRequest(formation=FormationType.GEODESIC_DOME))
    wedge = export_mavlink_mission(ExportMavlinkRequest(formation=FormationType.V_WEDGE))

    assert any(it["command"] == MAV_CMD_NAV_LOITER_TURNS for it in orbit.qgc_plan["mission"]["items"])
    assert any(it["command"] == MAV_CMD_NAV_LOITER_TURNS for it in dome.qgc_plan["mission"]["items"])
    assert not any(it["command"] == MAV_CMD_NAV_LOITER_TURNS for it in wedge.qgc_plan["mission"]["items"])


def test_export_mavlink_nfz_geofence_toggles_with_jamming() -> None:
    with_jam = export_mavlink_mission(
        ExportMavlinkRequest(
            jamming=JammingConfig(enabled=True, center=Vec3(x=10.0, y=38.0, z=5.0), radius_m=28.0)
        )
    )
    no_jam = export_mavlink_mission(
        ExportMavlinkRequest(jamming=JammingConfig(enabled=False))
    )
    assert with_jam.geofence_nfz_included is True
    assert len(with_jam.qgc_plan["geoFence"]["circles"]) == 1
    assert with_jam.qgc_plan["geoFence"]["circles"][0]["inclusion"] is False
    assert no_jam.geofence_nfz_included is False
    assert len(no_jam.qgc_plan["geoFence"]["circles"]) == 0


def test_export_mavlink_checksum_is_deterministic() -> None:
    req = ExportMavlinkRequest(drone_count=24, formation=FormationType.SEARCH_GRID, seed=4242)
    r1 = export_mavlink_mission(req)
    r2 = export_mavlink_mission(req)
    assert r1.checksum_sha256 == r2.checksum_sha256
    assert r1.qgc_plan == r2.qgc_plan


def test_export_mavlink_excludes_quarantined_drones_from_waypoints() -> None:
    res = export_mavlink_mission(ExportMavlinkRequest(drone_count=20, byzantine_count=3))
    meta = res.qgc_plan["stratosSwarmMeta"]
    assert meta["quarantinedNodes"] == 3
    assert meta["healthyNodes"] == 17
    wp_labels = [
        it["label"]
        for it in res.qgc_plan["mission"]["items"]
        if it["command"] == MAV_CMD_NAV_WAYPOINT
    ]
    assert len(wp_labels) == 16
    assert all("DEAD_RECKONING" not in lbl for lbl in wp_labels)
