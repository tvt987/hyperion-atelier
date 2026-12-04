from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Sequence

from .models import CovarianceSummary, NavMode, UwbMeshLink, Vec3

# 4 fixed ground tactical UWB base anchors (ENU meters: x=East, y=Altitude/Up, z=North)
UWB_GROUND_ANCHORS: tuple[tuple[float, float, float], ...] = (
    (-68.0, 4.0, -68.0),
    (68.0, 4.0, -68.0),
    (68.0, 4.0, 68.0),
    (-68.0, 4.0, 68.0),
)

# Physical constants
GPS_SIGNAL_RX_DBM = -130.0
UWB_PROCESSING_GAIN_DB = 29.5  # 500 MHz UWB bandwidth + narrowband pulse gating rejection vs GPS L1
GPS_NOMINAL_RMSE_CM = 42.0
UWB_NOMINAL_RANGE_STD_M = 0.048  # 4.8 cm DS-TWR nominal ranging noise
JAM_FALLBACK_JS_THRESHOLD_DB = 18.0


@dataclass(frozen=True)
class DroneLocalizationMetrics:
    nav_mode: NavMode
    gps_rmse_cm: float
    uwb_rmse_cm: float
    uwb_links: int
    jam_js_db: float
    is_jammed: bool
    p_xx_cm2: float
    p_yy_cm2: float
    p_zz_cm2: float
    gdop: float
    hdop: float
    vdop: float


def _dist3(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    dx = a[0] - b[0]
    dy = a[1] - b[1]
    dz = a[2] - b[2]
    return math.sqrt(dx * dx + dy * dy + dz * dz)


def compute_jamming_js_db(
    pos: tuple[float, float, float],
    jam_enabled: bool,
    jam_center: tuple[float, float, float],
    jam_radius_m: float,
    jam_power_dbm: float,
) -> float:
    """Compute Jammer-to-Signal ratio (J/S in dB) at GPS L1 (1575.42 MHz)."""
    if not jam_enabled:
        return -12.0
    d = max(1.5, _dist3(pos, jam_center))
    # Free-space path loss at 1.575 GHz: FSPL(dB) = 36.4 + 20*log10(d_m)
    fspl_db = 36.4 + 20.0 * math.log10(d)
    # Effective directional dome rolloff outside tactical jamming envelope
    extra_attenuation = 0.0
    if d > jam_radius_m:
        ratio = (d - jam_radius_m) / max(jam_radius_m, 1.0)
        extra_attenuation = 22.0 * (ratio**1.35)
    rx_jam_dbm = jam_power_dbm - fspl_db - extra_attenuation
    # Scale to realistic tactical GPS receiver J/S (reference calibration offset -82 dB)
    js_db = (rx_jam_dbm - GPS_SIGNAL_RX_DBM) - 82.0
    return max(-12.0, min(62.0, js_db))


def invert_3x3_symmetric(
    a00: float,
    a01: float,
    a02: float,
    a11: float,
    a12: float,
    a22: float,
) -> tuple[float, float, float]:
    """Return diagonal (P_xx, P_yy, P_zz) of the analytical inverse of a 3x3 symmetric SPD matrix."""
    c00 = a11 * a22 - a12 * a12
    c01 = -(a01 * a22 - a12 * a02)
    c02 = a01 * a12 - a11 * a02
    c11 = a00 * a22 - a02 * a02
    c22 = a00 * a11 - a01 * a01

    det = a00 * c00 + a01 * c01 + a02 * c02
    if det <= 1e-12:
        return (1.0, 1.0, 1.0)
    inv_det = 1.0 / det
    return (
        max(1e-6, c00 * inv_det),
        max(1e-6, c11 * inv_det),
        max(1e-6, c22 * inv_det),
    )


def evaluate_uwb_slam_network(
    positions: Sequence[tuple[float, float, float]],
    drone_ids: Sequence[str],
    quarantined_flags: Sequence[bool],
    uwb_range_m: float,
    jam_enabled: bool,
    jam_center: tuple[float, float, float],
    jam_radius_m: float,
    jam_power_dbm: float,
) -> tuple[list[DroneLocalizationMetrics], list[UwbMeshLink], CovarianceSummary]:
    """Compute UWB multilateration EKF 3x3 covariance, GPS vs UWB RMSE, and active mesh links."""
    n = len(positions)
    links: list[UwbMeshLink] = []
    peer_neighbors: list[list[int]] = [[] for _ in range(n)]

    # Build peer-to-peer UWB DS-TWR mesh edges
    for i in range(n):
        for j in range(i + 1, n):
            d = _dist3(positions[i], positions[j])
            if d <= uwb_range_m:
                healthy_edge = not (quarantined_flags[i] or quarantined_flags[j])
                # UWB 6.5 GHz approximate RSSI (dBm)
                rssi = -48.0 - 20.0 * math.log10(max(1.0, d))
                if jam_enabled:
                    mid = (
                        0.5 * (positions[i][0] + positions[j][0]),
                        0.5 * (positions[i][1] + positions[j][1]),
                        0.5 * (positions[i][2] + positions[j][2]),
                    )
                    if _dist3(mid, jam_center) < jam_radius_m:
                        rssi -= 6.5
                links.append(
                    UwbMeshLink(
                        source_id=drone_ids[i],
                        target_id=drone_ids[j],
                        distance_m=round(d, 3),
                        rssi_dbm=round(rssi, 2),
                        healthy=healthy_edge,
                    )
                )
                if healthy_edge:
                    peer_neighbors[i].append(j)
                    peer_neighbors[j].append(i)

    metrics_list: list[DroneLocalizationMetrics] = []
    sum_pxx = 0.0
    sum_pyy = 0.0
    sum_pzz = 0.0
    sum_gdop = 0.0
    sum_hdop = 0.0
    sum_vdop = 0.0
    healthy_count = 0

    for i in range(n):
        p = positions[i]
        js_db = compute_jamming_js_db(p, jam_enabled, jam_center, jam_radius_m, jam_power_dbm)
        is_jammed = jam_enabled and (js_db >= JAM_FALLBACK_JS_THRESHOLD_DB)

        # GPS L1 RMSE degradation model under RF jamming
        if js_db <= 10.0:
            gps_rmse_cm = GPS_NOMINAL_RMSE_CM + max(0.0, js_db) * 1.1
        else:
            excess_db = js_db - 10.0
            gps_rmse_cm = min(2200.0, GPS_NOMINAL_RMSE_CM * (10.0 ** (excess_db / 26.5)))

        # UWB DS-TWR ranging noise stays tight due to 500 MHz UWB impulse processing gain
        effective_uwb_jam_db = max(0.0, js_db - UWB_PROCESSING_GAIN_DB)
        sigma_r_m = UWB_NOMINAL_RANGE_STD_M * (1.0 + 0.095 * effective_uwb_jam_db)

        # Build weighted Information Matrix I = H^T W H + prior_imu
        # Small IMU barometric / inertial prior prevents singularity when coplanar
        i00 = 1.8
        i01 = 0.0
        i02 = 0.0
        i11 = 4.2  # baro + optical flow vertical prior
        i12 = 0.0
        i22 = 1.8

        g00 = 0.05
        g01 = 0.0
        g02 = 0.0
        g11 = 0.12
        g12 = 0.0
        g22 = 0.05

        total_uwb_links = 0

        # 1. Ground base anchors (always reachable within 165m UWB high-gain anchor range)
        for anchor in UWB_GROUND_ANCHORS:
            dx = p[0] - anchor[0]
            dy = p[1] - anchor[1]
            dz = p[2] - anchor[2]
            dist = max(0.5, math.sqrt(dx * dx + dy * dy + dz * dz))
            if dist <= 170.0:
                ux, uy, uz = dx / dist, dy / dist, dz / dist
                # Anchor sigma grows slightly with distance
                anchor_sigma = sigma_r_m * (1.0 + 0.004 * dist)
                w = 1.0 / (anchor_sigma * anchor_sigma)
                i00 += w * ux * ux
                i01 += w * ux * uy
                i02 += w * ux * uz
                i11 += w * uy * uy
                i12 += w * uy * uz
                i22 += w * uz * uz
                g00 += ux * ux
                g01 += ux * uy
                g02 += ux * uz
                g11 += uy * uy
                g12 += uy * uz
                g22 += uz * uz
                total_uwb_links += 1

        # 2. Peer-to-peer cooperative SLAM links (up to 8 nearest healthy neighbors)
        peers = peer_neighbors[i]
        if len(peers) > 8:
            peers = sorted(peers, key=lambda idx: _dist3(p, positions[idx]))[:8]
        for j in peers:
            pj = positions[j]
            dx = p[0] - pj[0]
            dy = p[1] - pj[1]
            dz = p[2] - pj[2]
            dist = max(0.5, math.sqrt(dx * dx + dy * dy + dz * dz))
            ux, uy, uz = dx / dist, dy / dist, dz / dist
            # Peer cooperative range carries slightly wider uncertainty than fixed anchor
            peer_sigma = sigma_r_m * 1.45
            w = 1.0 / (peer_sigma * peer_sigma)
            i00 += w * ux * ux
            i01 += w * ux * uy
            i02 += w * ux * uz
            i11 += w * uy * uy
            i12 += w * uy * uz
            i22 += w * uz * uz
            g00 += ux * ux
            g01 += ux * uy
            g02 += ux * uz
            g11 += uy * uy
            g12 += uy * uz
            g22 += uz * uz
            total_uwb_links += 1

        # If GPS is healthy (not jammed), fuse weak GPS prior too
        if not is_jammed:
            gps_sigma_m = gps_rmse_cm / 100.0
            w_gps = 1.0 / (gps_sigma_m * gps_sigma_m)
            i00 += w_gps
            i11 += w_gps * 0.6
            i22 += w_gps

        p_xx_m2, p_yy_m2, p_zz_m2 = invert_3x3_symmetric(i00, i01, i02, i11, i12, i22)
        d_xx, d_yy, d_zz = invert_3x3_symmetric(g00, g01, g02, g11, g12, g22)

        p_xx_cm2 = p_xx_m2 * 10000.0
        p_yy_cm2 = p_yy_m2 * 10000.0
        p_zz_cm2 = p_zz_m2 * 10000.0
        uwb_rmse_cm = math.sqrt(p_xx_cm2 + p_yy_cm2 + p_zz_cm2)
        gdop = math.sqrt(d_xx + d_yy + d_zz)
        hdop = math.sqrt(d_xx + d_zz)
        vdop = math.sqrt(d_yy)

        if quarantined_flags[i] or total_uwb_links < 3:
            nav_mode = NavMode.DEAD_RECKONING_GUARD
        elif is_jammed:
            nav_mode = NavMode.UWB_SLAM_FALLBACK
        else:
            nav_mode = NavMode.GPS_FUSED

        metrics_list.append(
            DroneLocalizationMetrics(
                nav_mode=nav_mode,
                gps_rmse_cm=round(gps_rmse_cm, 2),
                uwb_rmse_cm=round(uwb_rmse_cm, 2),
                uwb_links=total_uwb_links,
                jam_js_db=round(js_db, 2),
                is_jammed=is_jammed,
                p_xx_cm2=round(p_xx_cm2, 2),
                p_yy_cm2=round(p_yy_cm2, 2),
                p_zz_cm2=round(p_zz_cm2, 2),
                gdop=round(gdop, 3),
                hdop=round(hdop, 3),
                vdop=round(vdop, 3),
            )
        )

        if not quarantined_flags[i]:
            sum_pxx += p_xx_cm2
            sum_pyy += p_yy_cm2
            sum_pzz += p_zz_cm2
            sum_gdop += gdop
            sum_hdop += hdop
            sum_vdop += vdop
            healthy_count += 1

    denom = max(1, healthy_count)
    mean_pxx = sum_pxx / denom
    mean_pyy = sum_pyy / denom
    mean_pzz = sum_pzz / denom
    trace = mean_pxx + mean_pyy + mean_pzz

    cov_summary = CovarianceSummary(
        p_xx_cm2=round(mean_pxx, 2),
        p_yy_cm2=round(mean_pyy, 2),
        p_zz_cm2=round(mean_pzz, 2),
        trace_cm2=round(trace, 2),
        rmse_cm=round(math.sqrt(trace), 2),
        gdop=round(sum_gdop / denom, 3),
        hdop=round(sum_hdop / denom, 3),
        vdop=round(sum_vdop / denom, 3),
        active_anchors=len(UWB_GROUND_ANCHORS),
        mesh_links_count=len(links),
    )

    return metrics_list, links, cov_summary
