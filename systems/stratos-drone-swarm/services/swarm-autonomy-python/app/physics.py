from __future__ import annotations

import math
from typing import Sequence

from . import __version__
from .analytics import (
    assign_formation_slots_hungarian,
    compute_algebraic_connectivity_lambda2,
    evaluate_battery_endurance,
    evaluate_cbf_barrier_margins,
)
from .consensus import build_consensus_summary, init_consensus_state, step_consensus_round
from .models import (
    DroneState,
    FormationSpec,
    FormationType,
    FormationsCatalogResponse,
    InjectJammingRequest,
    InjectJammingResponse,
    JammingConfig,
    NavMode,
    SwarmAnalyticsSummary,
    SwarmSimulationRequest,
    SwarmSimulationResponse,
    TelemetryStep,
    Vec3,
)
from .uwb_slam import evaluate_uwb_slam_network

# Physical UAV parameters (6S 22.2V 10Ah tactical quadrotor = 222 Wh)
BATTERY_CAPACITY_WH = 222.0
HOVER_POWER_W = 248.0
AVIONICS_BASE_W = 28.0
UWB_FALLBACK_EXTRA_W = 14.0
FLOOR_ALTITUDE_M = 8.0
ORCA_TIME_HORIZON_S = 2.4
ORCA_NEIGHBOR_DIST_M = 18.0
MAX_ACCEL_MPS2 = 14.0
GOLDEN_ANGLE = 2.399963229728653


class DeterministicRng:
    """32-bit LCG PRNG yielding bit-identical sequences in Python and TypeScript."""

    def __init__(self, seed: int) -> None:
        self._state = seed & 0xFFFFFFFF

    def next_float(self) -> float:
        self._state = (1664525 * self._state + 1013904223) & 0xFFFFFFFF
        return self._state / 4294967296.0

    def next_signed(self) -> float:
        return self.next_float() * 2.0 - 1.0


def _vec_sub(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _vec_add(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _vec_scale(a: tuple[float, float, float], s: float) -> tuple[float, float, float]:
    return (a[0] * s, a[1] * s, a[2] * s)


def _vec_dot(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _vec_norm(a: tuple[float, float, float]) -> float:
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def _clamp_vec(a: tuple[float, float, float], max_len: float) -> tuple[float, float, float]:
    n = _vec_norm(a)
    if n <= max_len or n <= 1e-9:
        return a
    s = max_len / n
    return (a[0] * s, a[1] * s, a[2] * s)


def generate_formation_slots(
    formation: FormationType,
    drone_count: int,
    time_s: float = 0.0,
) -> list[tuple[float, float, float]]:
    """Generate deterministic 3D tactical target coordinates (ENU meters) for 16..64 drones."""
    slots: list[tuple[float, float, float]] = []

    if formation == FormationType.V_WEDGE:
        # Multi-tier tactical V-Wedge chevron with altitude echelon staggering
        for i in range(drone_count):
            if i == 0:
                slots.append((0.0, 44.0, -34.0))
                continue
            tier = (i - 1) // 2 + 1
            side = -1.0 if (i % 2 == 1) else 1.0
            wing_span = 8.4
            sweep_back = 6.8
            # Secondary rear chevron layer above 24 drones to keep footprint compact
            layer = 0 if tier <= 12 else 1
            eff_tier = tier if layer == 0 else (tier - 12)
            x = side * eff_tier * wing_span * (0.78 if layer == 1 else 1.0)
            z = -34.0 + eff_tier * sweep_back + layer * 16.0
            y = 44.0 - (eff_tier % 3) * 3.2 + layer * 8.5
            slots.append((round(x, 3), round(y, 3), round(z, 3)))

    elif formation == FormationType.GEODESIC_DOME:
        # Fibonacci hemisphere protective dome over tactical center
        radius = 44.0 + max(0, drone_count - 32) * 0.25
        base_y = 20.0
        for i in range(drone_count):
            t = (i + 0.5) / drone_count
            # Hemisphere elevation angle from 12 deg to 82 deg
            sin_elev = 0.20 + 0.78 * t
            cos_elev = math.sqrt(max(0.01, 1.0 - sin_elev * sin_elev))
            theta = i * GOLDEN_ANGLE + time_s * 0.08
            x = radius * cos_elev * math.cos(theta)
            z = radius * cos_elev * math.sin(theta)
            y = base_y + radius * sin_elev
            slots.append((round(x, 3), round(y, 3), round(z, 3)))

    elif formation == FormationType.SEARCH_GRID:
        # Dual-altitude checkerboard SAR coverage matrix
        cols = math.ceil(math.sqrt(drone_count))
        rows = math.ceil(drone_count / cols)
        spacing = 12.5
        for i in range(drone_count):
            r = i // cols
            c = i % cols
            x = (c - (cols - 1) / 2.0) * spacing
            z = (r - (rows - 1) / 2.0) * spacing
            y = 36.0 + (7.0 if ((r + c) % 2 == 0) else 0.0)
            slots.append((round(x, 3), round(y, 3), round(z, 3)))

    else:  # ORBIT_RING
        # Counter-rotating dual concentric defensive perimeter rings
        inner_count = drone_count // 2
        outer_count = drone_count - inner_count
        for i in range(drone_count):
            if i < inner_count:
                angle = (2.0 * math.pi * i) / max(1, inner_count) + time_s * 0.22
                r = 34.0
                y = 34.0 + 2.5 * math.sin(angle * 2.0)
            else:
                idx = i - inner_count
                angle = (2.0 * math.pi * idx) / max(1, outer_count) - time_s * 0.16
                r = 52.0
                y = 46.0 + 2.5 * math.cos(angle * 2.0)
            x = r * math.cos(angle)
            z = r * math.sin(angle)
            slots.append((round(x, 3), round(y, 3), round(z, 3)))

    return slots


def adjust_slot_around_jamming(
    slot: tuple[float, float, float],
    jam_enabled: bool,
    jam_center: tuple[float, float, float],
    jam_radius_m: float,
) -> tuple[float, float, float]:
    """Deflect formation slot smoothly outside the crimson RF jamming dome."""
    if not jam_enabled:
        return slot
    diff = _vec_sub(slot, jam_center)
    dist = _vec_norm(diff)
    clearance = jam_radius_m + 6.5
    if dist >= clearance:
        return slot
    if dist < 1e-4:
        direction = (0.0, 0.75, 0.66)
    else:
        direction = (diff[0] / dist, diff[1] / dist, diff[2] / dist)
    # Slight climb bias to maintain UWB line-of-sight over the RF jamming dome
    pushed = (
        jam_center[0] + direction[0] * clearance,
        max(FLOOR_ALTITUDE_M + 6.0, jam_center[1] + max(direction[1], 0.25) * clearance),
        jam_center[2] + direction[2] * clearance,
    )
    return pushed


def compute_orca_velocity_3d(
    idx: int,
    positions: Sequence[tuple[float, float, float]],
    velocities: Sequence[tuple[float, float, float]],
    v_pref: tuple[float, float, float],
    quarantined: Sequence[bool],
    safety_radius_m: float,
    max_speed_mps: float,
    dt: float,
) -> tuple[tuple[float, float, float], bool]:
    """3D Reciprocal Velocity Obstacle (ORCA) half-plane projection solver."""
    pi = positions[idx]
    vi = velocities[idx]
    # Hard combined ORCA envelope slightly wider than nominal safety threshold
    r_comb = safety_radius_m * 1.15
    v_new = v_pref
    adjusted = False

    # Collect ORCA half-planes (point_on_plane, outward_normal)
    planes: list[tuple[tuple[float, float, float], tuple[float, float, float]]] = []

    for j in range(len(positions)):
        if j == idx:
            continue
        p_rel = _vec_sub(positions[j], pi)
        dist_sq = _vec_dot(p_rel, p_rel)
        if dist_sq > ORCA_NEIGHBOR_DIST_M * ORCA_NEIGHBOR_DIST_M:
            continue

        dist = math.sqrt(max(1e-8, dist_sq))
        v_rel = _vec_sub(vi, velocities[j])
        inv_tau = 1.0 / ORCA_TIME_HORIZON_S

        if dist > r_comb:
            # Non-colliding: truncated velocity obstacle at time horizon tau
            w = _vec_sub(v_rel, _vec_scale(p_rel, inv_tau))
            w_len = _vec_norm(w)
            unit_p = _vec_scale(p_rel, 1.0 / dist)
            dot_wp = _vec_dot(w, unit_p)
            cutoff_r = r_comb * inv_tau

            # Check if relative velocity approaches within VO cone
            if dot_wp < 0.0 and (dot_wp * dot_wp) > (w_len * w_len) * (1.0 - (r_comb / dist) ** 2):
                # Project onto cutoff sphere
                if w_len > 1e-6:
                    n = _vec_scale(w, 1.0 / w_len)
                else:
                    n = _vec_scale(unit_p, -1.0)
                u = _vec_scale(n, cutoff_r - w_len)
            else:
                # Project onto cone lateral surface
                # Lateral outward normal orthogonal to p_rel toward w
                perp = _vec_sub(w, _vec_scale(unit_p, dot_wp))
                perp_len = _vec_norm(perp)
                if perp_len > 1e-6:
                    leg_dir = _vec_scale(perp, 1.0 / perp_len)
                else:
                    # Deterministic fallback perpendicular vector
                    leg_dir = (0.0, 1.0, 0.0) if abs(unit_p[1]) < 0.9 else (1.0, 0.0, 0.0)
                sin_a = min(0.99, r_comb / dist)
                cos_a = math.sqrt(max(1e-6, 1.0 - sin_a * sin_a))
                n = _vec_add(_vec_scale(leg_dir, cos_a), _vec_scale(unit_p, -sin_a))
                n_len = _vec_norm(n)
                n = _vec_scale(n, 1.0 / max(1e-6, n_len))
                proj = _vec_dot(v_rel, n)
                if proj < 0.0:
                    u = _vec_scale(n, -proj + 0.15)
                else:
                    continue
        else:
            # Encroachment emergency separation over single tick
            inv_dt = 1.0 / max(dt, 0.05)
            n = _vec_scale(p_rel, -1.0 / dist)
            penetration_v = (r_comb - dist) * inv_dt + 1.8
            u = _vec_scale(n, penetration_v)

        # Reciprocal 0.5 share for cooperative peers; 1.0 full avoidance against quarantined/unresponsive UAV
        responsibility = 1.0 if quarantined[j] else 0.52
        plane_point = _vec_add(vi, _vec_scale(u, responsibility))
        planes.append((plane_point, n))

    # Iterative sequential projection onto violated ORCA half-planes
    for _ in range(2):
        for plane_point, normal in planes:
            signed_dist = _vec_dot(_vec_sub(v_new, plane_point), normal)
            if signed_dist < 0.0:
                v_new = _vec_add(v_new, _vec_scale(normal, -signed_dist + 0.05))
                adjusted = True

    v_new = _clamp_vec(v_new, max_speed_mps)
    return v_new, adjusted


def compute_quadrotor_power_watts(speed_mps: float, uwb_fallback: bool) -> float:
    """Aerodynamic quadrotor propulsion + avionics power draw (Watts)."""
    propulsion = HOVER_POWER_W * (1.0 + 0.0022 * speed_mps * speed_mps) + 0.045 * (speed_mps**3)
    avionics = AVIONICS_BASE_W + (UWB_FALLBACK_EXTRA_W if uwb_fallback else 0.0)
    return propulsion + avionics


def get_formations_catalog() -> FormationsCatalogResponse:
    specs = [
        FormationSpec(
            id=FormationType.V_WEDGE,
            name="V-Wedge Tactical Echelon",
            tactical_role="Forward penetration & aerodynamic downwash-staggered reconnaissance corridor.",
            geometry_formula="x_k = +/- k*8.4m, z_k = -34 + k*6.8m, y_k = 44 - (k mod 3)*3.2m",
            recommended_safety_m=4.2,
            altitude_band_m=(32.0, 54.0),
            max_recommended_drones=64,
            sample_slots_16=[
                Vec3(x=p[0], y=p[1], z=p[2])
                for p in generate_formation_slots(FormationType.V_WEDGE, 16, 0.0)
            ],
        ),
        FormationSpec(
            id=FormationType.GEODESIC_DOME,
            name="Geodesic Defense Dome",
            tactical_role="360-degree hemispheric RF/optical coverage shield over high-value asset.",
            geometry_formula="Fibonacci lattice: theta_k = k*2.39996rad, sin(el) = 0.20 + 0.78*(k+0.5)/N",
            recommended_safety_m=4.5,
            altitude_band_m=(28.0, 68.0),
            max_recommended_drones=64,
            sample_slots_16=[
                Vec3(x=p[0], y=p[1], z=p[2])
                for p in generate_formation_slots(FormationType.GEODESIC_DOME, 16, 0.0)
            ],
        ),
        FormationSpec(
            id=FormationType.SEARCH_GRID,
            name="SAR Search Grid",
            tactical_role="Wide-area synthetic aperture radar & EO/IR checkerboard sweep.",
            geometry_formula="Grid(r,c): dx=dz=12.5m, y(r,c) = 36 + 7*((r+c) mod 2)m",
            recommended_safety_m=4.0,
            altitude_band_m=(36.0, 44.0),
            max_recommended_drones=64,
            sample_slots_16=[
                Vec3(x=p[0], y=p[1], z=p[2])
                for p in generate_formation_slots(FormationType.SEARCH_GRID, 16, 0.0)
            ],
        ),
        FormationSpec(
            id=FormationType.ORBIT_RING,
            name="Counter-Rotating Orbit Ring",
            tactical_role="Persistent dual-altitude loiter perimeter with continuous cross-range UWB geometry.",
            geometry_formula="Inner R=34m (+0.22 rad/s, y=34m); Outer R=52m (-0.16 rad/s, y=46m)",
            recommended_safety_m=4.4,
            altitude_band_m=(31.0, 49.0),
            max_recommended_drones=64,
            sample_slots_16=[
                Vec3(x=p[0], y=p[1], z=p[2])
                for p in generate_formation_slots(FormationType.ORBIT_RING, 16, 0.0)
            ],
        ),
    ]
    return FormationsCatalogResponse(formations=specs)


def run_swarm_simulation(req: SwarmSimulationRequest) -> SwarmSimulationResponse:
    """Execute deterministic multi-agent Boids + 3D ORCA + UWB SLAM + Raft/Gossip simulation."""
    rng = DeterministicRng(req.seed)
    n = req.drone_count
    drone_ids = [f"UAV-{i + 1:02d}" for i in range(n)]

    # Deterministic selection of Byzantine indices (spread across fleet, never colliding with index 0 unless > 1)
    byzantine_indices: set[int] = set()
    if req.byzantine_count > 0:
        stride = max(2, n // (req.byzantine_count + 1))
        for k in range(req.byzantine_count):
            idx = ((k + 1) * stride) % n
            while idx in byzantine_indices:
                idx = (idx + 1) % n
            byzantine_indices.add(idx)
    for forced_idx in req.forced_byzantine_indices:
        if 0 <= forced_idx < n:
            byzantine_indices.add(forced_idx)

    # Initial launch formation: staggered perimeter approach lattice well above safety radius
    init_cols = math.ceil(math.sqrt(n))
    positions: list[tuple[float, float, float]] = []
    velocities: list[tuple[float, float, float]] = []
    battery_wh: list[float] = []

    for i in range(n):
        r = i // init_cols
        c = i % init_cols
        px = (c - (init_cols - 1) / 2.0) * 11.0 + rng.next_signed() * 1.4
        pz = -56.0 + r * 11.0 + rng.next_signed() * 1.4
        py = 24.0 + ((r + c) % 3) * 4.5 + rng.next_float() * 1.5
        positions.append((px, py, pz))
        velocities.append((rng.next_signed() * 1.2, 0.2, 2.5 + rng.next_float() * 1.0))
        # Slight realistic initial SoC spread 94% - 99%
        battery_wh.append(BATTERY_CAPACITY_WH * (0.94 + 0.05 * rng.next_float()))

    consensus_state = init_consensus_state(n, byzantine_indices)
    jam_center = (req.jamming.center.x, req.jamming.center.y, req.jamming.center.z)

    telemetry: list[TelemetryStep] = []
    min_sep_overall = 999.0
    total_orca_interventions = 0

    last_loc_metrics = []
    last_links = []
    last_cov = None
    last_roles = []
    last_orca_flags = [False] * n
    last_power_w = [HOVER_POWER_W + AVIONICS_BASE_W] * n
    last_targets = generate_formation_slots(req.formation, n, 0.0)

    for step in range(req.steps):
        time_s = round((step + 1) * req.dt, 3)
        jam_active = req.jamming.enabled and (step >= req.jamming.activation_step)

        raw_targets = generate_formation_slots(req.formation, n, time_s)
        targets = [
            adjust_slot_around_jamming(slot, jam_active, jam_center, req.jamming.radius_m)
            for slot in raw_targets
        ]
        last_targets = targets

        # Evaluate UWB SLAM network & RF jamming state before control step
        loc_metrics, uwb_links, cov_summary = evaluate_uwb_slam_network(
            positions=positions,
            drone_ids=drone_ids,
            quarantined_flags=consensus_state.quarantined,
            uwb_range_m=req.uwb_range_m,
            jam_enabled=jam_active,
            jam_center=jam_center,
            jam_radius_m=req.jamming.radius_m,
            jam_power_dbm=req.jamming.power_dbm,
        )
        jammed_flags = [m.is_jammed for m in loc_metrics]
        battery_pcts = [(b / BATTERY_CAPACITY_WH) * 100.0 for b in battery_wh]
        step_noise = [rng.next_signed() for _ in range(n)]

        # Run decentralized Raft/Gossip consensus round
        roles, quorum_votes, _quorum_req = step_consensus_round(
            state=consensus_state,
            round_num=step + 1,
            drone_ids=drone_ids,
            jammed_flags=jammed_flags,
            byzantine_indices=byzantine_indices,
            battery_pcts=battery_pcts,
            jamming_active=jam_active,
            step_noise=step_noise,
        )

        # Compute Reynolds Boids + Formation Attraction + Jamming Dome Repulsion -> 3D ORCA
        next_velocities: list[tuple[float, float, float]] = []
        orca_flags: list[bool] = []
        step_orca_count = 0

        for i in range(n):
            pi = positions[i]
            vi = velocities[i]
            ti = targets[i]

            # 1. Formation attraction spring
            to_target = _vec_sub(ti, pi)
            dist_t = _vec_norm(to_target)
            if dist_t > 1e-4:
                desired_speed = min(req.max_speed_mps, dist_t * 0.92)
                v_form = _vec_scale(to_target, desired_speed / dist_t)
            else:
                v_form = (0.0, 0.0, 0.0)

            # 2. Reynolds Boids (Cohesion, Alignment, Separation)
            coh_sum = (0.0, 0.0, 0.0)
            align_sum = (0.0, 0.0, 0.0)
            sep_sum = (0.0, 0.0, 0.0)
            neigh_count = 0

            for j in range(n):
                if j == i:
                    continue
                diff = _vec_sub(positions[j], pi)
                d = _vec_norm(diff)
                if d < 17.0 and d > 1e-4:
                    neigh_count += 1
                    coh_sum = _vec_add(coh_sum, positions[j])
                    align_sum = _vec_add(align_sum, velocities[j])
                    if d < req.safety_radius_m * 1.9:
                        push_strength = ((req.safety_radius_m * 1.9 - d) / d) * 3.1
                        sep_sum = _vec_sub(sep_sum, _vec_scale(diff, push_strength))

            if neigh_count > 0:
                inv_c = 1.0 / neigh_count
                centroid = _vec_scale(coh_sum, inv_c)
                v_coh = _vec_scale(_vec_sub(centroid, pi), 0.14)
                v_align = _vec_scale(_vec_scale(align_sum, inv_c), 0.22)
            else:
                v_coh = (0.0, 0.0, 0.0)
                v_align = (0.0, 0.0, 0.0)

            # 3. RF Jamming Sphere Repulsion + Tangential Rerouting
            v_jam_avoid = (0.0, 0.0, 0.0)
            if jam_active:
                from_jam = _vec_sub(pi, jam_center)
                d_jam = _vec_norm(from_jam)
                guard_r = req.jamming.radius_m * 1.18
                if d_jam < guard_r:
                    unit_out = (
                        _vec_scale(from_jam, 1.0 / d_jam) if d_jam > 1e-4 else (0.0, 1.0, 0.0)
                    )
                    # Tangential swirl around Y-axis prevents head-on stagnation
                    tangent = (-unit_out[2], 0.35, unit_out[0])
                    t_norm = max(1e-4, _vec_norm(tangent))
                    tangent = _vec_scale(tangent, 1.0 / t_norm)
                    urgency = (guard_r - d_jam) / max(guard_r, 1.0)
                    v_jam_avoid = _vec_add(
                        _vec_scale(unit_out, 11.5 * urgency + 3.5),
                        _vec_scale(tangent, 5.5 * urgency + 1.8),
                    )

            # Combine preferred velocity
            v_pref = _vec_add(_vec_add(v_form, v_coh), _vec_add(v_align, sep_sum))
            v_pref = _vec_add(v_pref, v_jam_avoid)

            # Quarantined Byzantine nodes drift mildly to a safe holding altitude away from swarm core
            if consensus_state.quarantined[i]:
                hold_target = (pi[0] * 1.02, max(16.0, pi[1] - 0.5), pi[2] * 1.02)
                v_pref = _clamp_vec(_vec_sub(hold_target, pi), 4.5)

            v_pref = _clamp_vec(v_pref, req.max_speed_mps)

            # 4. 3D ORCA Reciprocal Velocity Obstacle Projection
            v_orca, was_adjusted = compute_orca_velocity_3d(
                idx=i,
                positions=positions,
                velocities=velocities,
                v_pref=v_pref,
                quarantined=consensus_state.quarantined,
                safety_radius_m=req.safety_radius_m,
                max_speed_mps=req.max_speed_mps,
                dt=req.dt,
            )
            if was_adjusted:
                step_orca_count += 1

            # Acceleration clamp for realistic multirotor flight dynamics
            dv = _vec_sub(v_orca, vi)
            dv = _clamp_vec(dv, MAX_ACCEL_MPS2 * req.dt)
            v_cmd = _clamp_vec(_vec_add(vi, dv), req.max_speed_mps)

            next_velocities.append(v_cmd)
            orca_flags.append(was_adjusted)

        # Integrate positions and battery energy consumption
        next_positions: list[tuple[float, float, float]] = []
        power_list: list[float] = []
        for i in range(n):
            v_cmd = next_velocities[i]
            nx = positions[i][0] + v_cmd[0] * req.dt
            ny = max(FLOOR_ALTITUDE_M, positions[i][1] + v_cmd[1] * req.dt)
            nz = positions[i][2] + v_cmd[2] * req.dt
            next_positions.append((nx, ny, nz))

            spd = _vec_norm(v_cmd)
            pwr = compute_quadrotor_power_watts(
                spd, loc_metrics[i].nav_mode == NavMode.UWB_SLAM_FALLBACK
            )
            power_list.append(pwr)
            # Energy drain Wh = Power(W) * dt(s) / 3600
            battery_wh[i] = max(0.0, battery_wh[i] - (pwr * req.dt / 3600.0))

        # Safety hard-clearance relaxation pass if two UAVs ever step within 92% of safety envelope
        for i in range(n):
            for j in range(i + 1, n):
                diff = _vec_sub(next_positions[j], next_positions[i])
                d = _vec_norm(diff)
                hard_min = req.safety_radius_m * 0.96
                if d < hard_min:
                    if d < 1e-5:
                        n_vec = (1.0, 0.0, 0.0)
                    else:
                        n_vec = _vec_scale(diff, 1.0 / d)
                    shift = 0.5 * (hard_min - d + 0.05)
                    pi_new = _vec_sub(next_positions[i], _vec_scale(n_vec, shift))
                    pj_new = _vec_add(next_positions[j], _vec_scale(n_vec, shift))
                    next_positions[i] = (pi_new[0], max(FLOOR_ALTITUDE_M, pi_new[1]), pi_new[2])
                    next_positions[j] = (pj_new[0], max(FLOOR_ALTITUDE_M, pj_new[1]), pj_new[2])
                    step_orca_count += 1

        positions = next_positions
        velocities = next_velocities
        total_orca_interventions += step_orca_count

        # Compute step telemetry metrics
        min_sep_step = 999.0
        for i in range(n):
            for j in range(i + 1, n):
                d = _vec_norm(_vec_sub(positions[j], positions[i]))
                if d < min_sep_step:
                    min_sep_step = d
        min_sep_overall = min(min_sep_overall, min_sep_step)

        form_errors = [
            _vec_norm(_vec_sub(positions[i], targets[i]))
            for i in range(n)
            if not consensus_state.quarantined[i]
        ]
        mean_form_err = sum(form_errors) / max(1, len(form_errors))

        active_gps_rmses = [loc_metrics[i].gps_rmse_cm for i in range(n) if not consensus_state.quarantined[i]]
        active_uwb_rmses = [loc_metrics[i].uwb_rmse_cm for i in range(n) if not consensus_state.quarantined[i]]
        mean_gps_rmse = sum(active_gps_rmses) / max(1, len(active_gps_rmses))
        mean_uwb_rmse = sum(active_uwb_rmses) / max(1, len(active_uwb_rmses))
        fallback_cnt = sum(1 for m in loc_metrics if m.nav_mode == NavMode.UWB_SLAM_FALLBACK)
        isolated_cnt = sum(1 for q in consensus_state.quarantined if q)

        avg_bat_pct = sum((b / BATTERY_CAPACITY_WH) * 100.0 for b in battery_wh) / n
        endurances = [(battery_wh[i] / max(1.0, power_list[i])) * 60.0 for i in range(n)]
        min_endurance = min(endurances)

        telemetry.append(
            TelemetryStep(
                step=step + 1,
                time_s=time_s,
                jamming_active=jam_active,
                min_separation_m=round(min_sep_step, 3),
                safety_envelope_m=req.safety_radius_m,
                mean_formation_error_m=round(mean_form_err, 3),
                orca_interventions=step_orca_count,
                gps_rmse_cm=round(mean_gps_rmse, 2),
                uwb_slam_rmse_cm=round(mean_uwb_rmse, 2),
                uwb_fallback_count=fallback_cnt,
                avg_battery_pct=round(avg_bat_pct, 3),
                min_endurance_min=round(min_endurance, 2),
                consensus_quorum_pct=round((quorum_votes / n) * 100.0, 2),
                isolated_nodes=isolated_cnt,
                leader_id=drone_ids[consensus_state.leader_idx],
                consensus_term=consensus_state.term,
            )
        )

        last_loc_metrics = loc_metrics
        last_links = uwb_links
        last_cov = cov_summary
        last_roles = roles
        last_orca_flags = orca_flags
        last_power_w = power_list

    # Final localization refresh at final positions
    final_jam = req.jamming.enabled and ((req.steps - 1) >= req.jamming.activation_step)
    last_loc_metrics, last_links, last_cov = evaluate_uwb_slam_network(
        positions=positions,
        drone_ids=drone_ids,
        quarantined_flags=consensus_state.quarantined,
        uwb_range_m=req.uwb_range_m,
        jam_enabled=final_jam,
        jam_center=jam_center,
        jam_radius_m=req.jamming.radius_m,
        jam_power_dbm=req.jamming.power_dbm,
    )

    # Assemble final per-drone telemetry records
    drone_states: list[DroneState] = []
    for i in range(n):
        min_neigh = 999.0
        for j in range(n):
            if j == i:
                continue
            d = _vec_norm(_vec_sub(positions[j], positions[i]))
            if d < min_neigh:
                min_neigh = d
        spd = _vec_norm(velocities[i])
        bat_pct = (battery_wh[i] / BATTERY_CAPACITY_WH) * 100.0
        endurance_min = (battery_wh[i] / max(1.0, last_power_w[i])) * 60.0
        m = last_loc_metrics[i]
        drone_states.append(
            DroneState(
                id=drone_ids[i],
                index=i,
                position=Vec3(
                    x=round(positions[i][0], 3),
                    y=round(positions[i][1], 3),
                    z=round(positions[i][2], 3),
                ),
                velocity=Vec3(
                    x=round(velocities[i][0], 3),
                    y=round(velocities[i][1], 3),
                    z=round(velocities[i][2], 3),
                ),
                target_slot=Vec3(
                    x=round(last_targets[i][0], 3),
                    y=round(last_targets[i][1], 3),
                    z=round(last_targets[i][2], 3),
                ),
                speed_mps=round(spd, 3),
                min_neighbor_dist_m=round(min_neigh, 3),
                orca_adjusted=last_orca_flags[i],
                nav_mode=m.nav_mode,
                gps_rmse_cm=m.gps_rmse_cm,
                uwb_rmse_cm=m.uwb_rmse_cm,
                uwb_links=m.uwb_links,
                jam_js_db=m.jam_js_db,
                battery_pct=round(bat_pct, 2),
                power_watts=round(last_power_w[i], 1),
                endurance_min=round(endurance_min, 1),
                role=last_roles[i],
                is_byzantine=(i in byzantine_indices),
                is_jammed=m.is_jammed,
                uwb_residual_m=consensus_state.uwb_residuals_m[i],
                trust_score=consensus_state.trust_scores[i],
            )
        )

    final_jammed_flags = [m.is_jammed for m in last_loc_metrics]
    consensus_summary = build_consensus_summary(consensus_state, drone_ids, final_jammed_flags)

    final_step = telemetry[-1]
    uwb_gain = round(final_step.gps_rmse_cm / max(1.0, final_step.uwb_slam_rmse_cm), 2)

    id_to_idx = {drone_ids[i]: i for i in range(n)}
    active_map: dict[int, int] = {}
    for i in range(n):
        if not consensus_state.quarantined[i]:
            active_map[i] = len(active_map)
    healthy_edges: list[tuple[int, int]] = []
    for lk in last_links:
        if not lk.healthy:
            continue
        u = id_to_idx.get(lk.source_id)
        v = id_to_idx.get(lk.target_id)
        if u is None or v is None:
            continue
        au = active_map.get(u)
        av = active_map.get(v)
        if au is not None and av is not None:
            healthy_edges.append((au, av))

    graph_conn = compute_algebraic_connectivity_lambda2(len(active_map), healthy_edges)
    hungarian_summary = assign_formation_slots_hungarian(positions, last_targets)
    cbf_summary = evaluate_cbf_barrier_margins(positions, velocities, req.safety_radius_m)
    hover_end = evaluate_battery_endurance(0.0, final_step.avg_battery_pct, final_jam)
    cruise_end = evaluate_battery_endurance(10.0, final_step.avg_battery_pct, final_jam)

    analytics = SwarmAnalyticsSummary(
        algebraic_connectivity_lambda2=graph_conn.lambda2,
        mesh_connected=graph_conn.connected,
        avg_uwb_degree=graph_conn.avg_degree,
        hungarian_total_cost_m=hungarian_summary.hungarian_total_cost_m,
        naive_assignment_cost_m=hungarian_summary.naive_total_cost_m,
        hungarian_savings_pct=hungarian_summary.savings_pct,
        cbf_min_barrier_h=cbf_summary.min_barrier_h,
        cbf_safe_pairs_pct=cbf_summary.safe_pairs_pct,
        hover_endurance_min=hover_end.endurance_min,
        cruise_endurance_min=cruise_end.endurance_min,
        cruise_range_km=cruise_end.range_km,
    )

    assert last_cov is not None
    return SwarmSimulationResponse(
        engine_version=__version__,
        formation=req.formation,
        drone_count=n,
        steps_executed=req.steps,
        dt=req.dt,
        seed=req.seed,
        safety_radius_m=req.safety_radius_m,
        collision_free=(min_sep_overall >= req.safety_radius_m * 0.85),
        min_separation_overall_m=round(min_sep_overall, 3),
        total_orca_interventions=total_orca_interventions,
        final_formation_error_m=final_step.mean_formation_error_m,
        gps_rmse_final_cm=final_step.gps_rmse_cm,
        uwb_slam_rmse_final_cm=final_step.uwb_slam_rmse_cm,
        uwb_improvement_ratio=uwb_gain,
        avg_battery_pct=round(final_step.avg_battery_pct, 2),
        fleet_endurance_min=round(final_step.min_endurance_min, 1),
        analytics=analytics,
        uwb_covariance=last_cov,
        consensus=consensus_summary,
        drones=drone_states,
        uwb_links=last_links,
        telemetry=telemetry,
    )


def run_jamming_injection(req: InjectJammingRequest) -> InjectJammingResponse:
    """Compare clean baseline against RF jamming + Byzantine attack on identical seed."""
    baseline_req = SwarmSimulationRequest(
        drone_count=req.drone_count,
        formation=req.formation,
        steps=req.steps,
        safety_radius_m=req.safety_radius_m,
        jamming=JammingConfig(
            enabled=False,
            center=req.jamming_center,
            radius_m=req.jamming_radius_m,
            power_dbm=req.jamming_power_dbm,
            activation_step=0,
        ),
        byzantine_count=0,
        seed=req.seed,
    )
    jammed_req = SwarmSimulationRequest(
        drone_count=req.drone_count,
        formation=req.formation,
        steps=req.steps,
        safety_radius_m=req.safety_radius_m,
        jamming=JammingConfig(
            enabled=True,
            center=req.jamming_center,
            radius_m=req.jamming_radius_m,
            power_dbm=req.jamming_power_dbm,
            activation_step=max(4, req.steps // 4),
        ),
        byzantine_count=req.byzantine_count,
        seed=req.seed,
    )

    base_res = run_swarm_simulation(baseline_req)
    jam_res = run_swarm_simulation(jammed_req)

    quarantined_ids = [d.id for d in jam_res.drones if d.role.value == "QUARANTINED"]
    fallback_count = sum(1 for d in jam_res.drones if d.nav_mode == NavMode.UWB_SLAM_FALLBACK)
    gain_x = round(jam_res.gps_rmse_final_cm / max(1.0, jam_res.uwb_slam_rmse_final_cm), 2)

    return InjectJammingResponse(
        formation=req.formation,
        drone_count=req.drone_count,
        jamming_center=req.jamming_center,
        jamming_radius_m=req.jamming_radius_m,
        jamming_power_dbm=req.jamming_power_dbm,
        baseline_min_separation_m=base_res.min_separation_overall_m,
        jammed_min_separation_m=jam_res.min_separation_overall_m,
        collision_free_under_jamming=jam_res.collision_free,
        orca_reroute_interventions=jam_res.total_orca_interventions,
        baseline_gps_rmse_cm=base_res.gps_rmse_final_cm,
        jammed_gps_rmse_cm=jam_res.gps_rmse_final_cm,
        jammed_uwb_slam_rmse_cm=jam_res.uwb_slam_rmse_final_cm,
        localization_resilience_gain_x=gain_x,
        drones_in_uwb_fallback=fallback_count,
        quarantined_byzantine_ids=quarantined_ids,
        leader_failover_occurred=(jam_res.consensus.term > 1),
        active_leader_id=jam_res.consensus.leader_id,
        consensus_term=jam_res.consensus.term,
        quorum_safe=jam_res.consensus.quorum_safe,
        uwb_covariance=jam_res.uwb_covariance,
        telemetry=jam_res.telemetry,
    )
