from __future__ import annotations

import hashlib
import json
import math
from typing import Any

from .models import ExportMavlinkRequest, ExportMavlinkResponse, SwarmSimulationRequest
from .physics import run_swarm_simulation

EARTH_RADIUS_M = 6_378_137.0

# Standard MAVLink v2 command IDs
MAV_CMD_NAV_WAYPOINT = 16
MAV_CMD_NAV_LOITER_TURNS = 18
MAV_CMD_NAV_RETURN_TO_LAUNCH = 20
MAV_CMD_NAV_TAKEOFF = 22
MAV_CMD_DO_CHANGE_SPEED = 178
MAV_CMD_DO_SET_ROI_LOCATION = 195


def enu_to_wgs84(
    east_m: float,
    up_m: float,
    north_m: float,
    home_lat: float,
    home_lon: float,
    home_alt_m: float,
) -> tuple[float, float, float]:
    """Convert local tactical ENU meters (x=East, y=Up, z=North) to WGS-84 (lat, lon, alt_amsl)."""
    lat_rad = math.radians(home_lat)
    d_lat = (north_m / EARTH_RADIUS_M) * (180.0 / math.pi)
    cos_lat = max(0.01, math.cos(lat_rad))
    d_lon = (east_m / (EARTH_RADIUS_M * cos_lat)) * (180.0 / math.pi)
    return (
        round(home_lat + d_lat, 7),
        round(home_lon + d_lon, 7),
        round(home_alt_m + up_m, 2),
    )


def export_mavlink_mission(req: ExportMavlinkRequest) -> ExportMavlinkResponse:
    """Generate deterministic QGroundControl .plan JSON with MAVLink v2 mission items & NFZ geofence."""
    sim = run_swarm_simulation(
        SwarmSimulationRequest(
            drone_count=req.drone_count,
            formation=req.formation,
            steps=36,
            dt=0.15,
            safety_radius_m=req.safety_radius_m,
            jamming=req.jamming,
            byzantine_count=req.byzantine_count,
            seed=req.seed,
        )
    )

    items: list[dict[str, Any]] = []
    seq = 1

    # 1. Takeoff to tactical assembly altitude
    takeoff_lat, takeoff_lon, takeoff_alt = enu_to_wgs84(
        0.0, 26.0, -45.0, req.home_lat, req.home_lon, req.home_alt_m
    )
    items.append(
        {
            "AMSLAltAboveTerrain": None,
            "Altitude": 26.0,
            "AltitudeMode": 1,
            "autoContinue": True,
            "command": MAV_CMD_NAV_TAKEOFF,
            "doJumpId": seq,
            "frame": 3,
            "params": [15.0, 0.0, 0.0, None, takeoff_lat, takeoff_lon, 26.0],
            "type": "SimpleItem",
            "label": "SWARM_ASSEMBLY_TAKEOFF",
        }
    )
    seq += 1

    # 2. Set tactical cruise speed
    items.append(
        {
            "autoContinue": True,
            "command": MAV_CMD_DO_CHANGE_SPEED,
            "doJumpId": seq,
            "frame": 2,
            "params": [1.0, round(req.cruise_speed_mps, 2), -1.0, 0.0, 0.0, 0.0, 0.0],
            "type": "SimpleItem",
            "label": "SET_ORCA_CRUISE_SPEED",
        }
    )
    seq += 1

    # 3. Export waypoints for active non-quarantined UAV formation anchors (leader first, up to 16 key nodes)
    healthy_drones = [d for d in sim.drones if d.role.value != "QUARANTINED"]
    healthy_drones.sort(key=lambda d: (0 if d.role.value == "LEADER" else 1, d.index))
    selected = healthy_drones[: min(16, len(healthy_drones))]

    for d in selected:
        lat, lon, _amsl = enu_to_wgs84(
            d.position.x,
            d.position.y,
            d.position.z,
            req.home_lat,
            req.home_lon,
            req.home_alt_m,
        )
        items.append(
            {
                "AMSLAltAboveTerrain": None,
                "Altitude": round(d.position.y, 2),
                "AltitudeMode": 1,
                "autoContinue": True,
                "command": MAV_CMD_NAV_WAYPOINT,
                "doJumpId": seq,
                "frame": 3,
                "params": [
                    0.0,
                    round(req.safety_radius_m * 0.5, 2),
                    0.0,
                    None,
                    lat,
                    lon,
                    round(d.position.y, 2),
                ],
                "type": "SimpleItem",
                "label": f"{d.id}_{d.nav_mode.value}",
            }
        )
        seq += 1

    # 4. Region-of-interest & perimeter loiter if orbit_ring or geodesic_dome
    roi_lat, roi_lon, _ = enu_to_wgs84(
        0.0, 0.0, 0.0, req.home_lat, req.home_lon, req.home_alt_m
    )
    items.append(
        {
            "autoContinue": True,
            "command": MAV_CMD_DO_SET_ROI_LOCATION,
            "doJumpId": seq,
            "frame": 3,
            "params": [0.0, 0.0, 0.0, 0.0, roi_lat, roi_lon, 0.0],
            "type": "SimpleItem",
            "label": "TACTICAL_SECTOR_ROI",
        }
    )
    seq += 1

    if req.formation.value in ("orbit_ring", "geodesic_dome"):
        items.append(
            {
                "AMSLAltAboveTerrain": None,
                "Altitude": 40.0,
                "AltitudeMode": 1,
                "autoContinue": True,
                "command": MAV_CMD_NAV_LOITER_TURNS,
                "doJumpId": seq,
                "frame": 3,
                "params": [2.0, 0.0, 38.0, 0.0, roi_lat, roi_lon, 40.0],
                "type": "SimpleItem",
                "label": "PERIMETER_ORBIT_HOLD",
            }
        )
        seq += 1

    # 5. Safe Return-to-Launch
    items.append(
        {
            "autoContinue": True,
            "command": MAV_CMD_NAV_RETURN_TO_LAUNCH,
            "doJumpId": seq,
            "frame": 2,
            "params": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
            "type": "SimpleItem",
            "label": "SWARM_RTL_RECOVERY",
        }
    )

    # Bounding tactical airspace geofence polygon (+/- 110m box)
    corners_enu = [(-110.0, 0.0, -110.0), (110.0, 0.0, -110.0), (110.0, 0.0, 110.0), (-110.0, 0.0, 110.0)]
    fence_polygon = [
        list(enu_to_wgs84(e, u, n, req.home_lat, req.home_lon, req.home_alt_m)[:2])
        for (e, u, n) in corners_enu
    ]

    fence_circles: list[dict[str, Any]] = []
    if req.jamming.enabled:
        jam_lat, jam_lon, _ = enu_to_wgs84(
            req.jamming.center.x,
            req.jamming.center.y,
            req.jamming.center.z,
            req.home_lat,
            req.home_lon,
            req.home_alt_m,
        )
        fence_circles.append(
            {
                "circle": {
                    "center": [jam_lat, jam_lon],
                    "radius": round(req.jamming.radius_m, 2),
                },
                "inclusion": False,
                "version": 1,
                "label": "RF_JAMMING_NFZ_EXCLUSION",
            }
        )

    rally_lat, rally_lon, _ = enu_to_wgs84(
        -55.0, 22.0, -55.0, req.home_lat, req.home_lon, req.home_alt_m
    )

    qgc_plan: dict[str, Any] = {
        "fileType": "Plan",
        "groundStation": "QGroundControl",
        "version": 1,
        "geoFence": {
            "circles": fence_circles,
            "polygons": [
                {
                    "inclusion": True,
                    "polygon": fence_polygon,
                    "version": 1,
                }
            ],
            "version": 2,
        },
        "mission": {
            "cruiseSpeed": round(req.cruise_speed_mps, 2),
            "firmwareType": 12,  # PX4 Pro
            "globalPlanAltitudeMode": 1,
            "hoverSpeed": 5.0,
            "items": items,
            "plannedHomePosition": [
                round(req.home_lat, 7),
                round(req.home_lon, 7),
                round(req.home_alt_m, 2),
            ],
            "vehicleType": 2,  # MAV_TYPE_QUADROTOR
            "version": 2,
        },
        "rallyPoints": {
            "points": [[rally_lat, rally_lon, round(req.home_alt_m + 22.0, 2)]],
            "version": 2,
        },
        "stratosSwarmMeta": {
            "engineVersion": sim.engine_version,
            "formation": req.formation.value,
            "droneCount": req.drone_count,
            "healthyNodes": sim.consensus.healthy_nodes,
            "quarantinedNodes": sim.consensus.quarantined_nodes,
            "leaderId": sim.consensus.leader_id,
            "consensusTerm": sim.consensus.term,
            "orcaSafetyRadiusM": req.safety_radius_m,
            "minSeparationAchievedM": sim.min_separation_overall_m,
            "uwbSlamRmseCm": sim.uwb_slam_rmse_final_cm,
            "gpsDeniedFallbackCapable": True,
        },
    }

    canonical_json = json.dumps(qgc_plan, sort_keys=True, separators=(",", ":"))
    checksum = hashlib.sha256(canonical_json.encode("utf-8")).hexdigest()

    return ExportMavlinkResponse(
        format="QGroundControl.plan",
        mavlink_dialect="common-v2",
        checksum_sha256=checksum,
        waypoint_count=len(items),
        geofence_nfz_included=len(fence_circles) > 0,
        formation=req.formation,
        leader_id=sim.consensus.leader_id,
        consensus_term=sim.consensus.term,
        qgc_plan=qgc_plan,
    )
