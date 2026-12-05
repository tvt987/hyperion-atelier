from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Sequence

UWB_RX_SENSITIVITY_DBM = -94.0
UWB_FSPL_REF_DB = 48.0
UWB_JAM_ATTENUATION_DB = 6.5

BATTERY_CAPACITY_WH = 222.0
HOVER_POWER_W = 248.0
AVIONICS_BASE_W = 28.0
UWB_FALLBACK_EXTRA_W = 14.0


@dataclass(frozen=True)
class HungarianResult:
    assignment: list[int]
    total_cost: float


@dataclass(frozen=True)
class SlotAssignmentSummary:
    assignment: list[int]
    hungarian_total_cost_m: float
    naive_total_cost_m: float
    savings_pct: float


@dataclass(frozen=True)
class RfLinkBudgetResult:
    distance_m: float
    fspl_db: float
    rssi_dbm: float
    link_margin_db: float
    connected: bool


@dataclass(frozen=True)
class AlgebraicConnectivityResult:
    node_count: int
    edge_count: int
    lambda2: float
    max_eigenvalue: float
    avg_degree: float
    connected: bool


@dataclass(frozen=True)
class CbfSafetySummary:
    min_separation_m: float
    min_barrier_h: float
    min_cbf_margin: float
    safe_pairs_pct: float
    total_pairs: int


@dataclass(frozen=True)
class EndurancePoint:
    ground_speed_mps: float
    airspeed_mps: float
    power_watts: float
    remaining_wh: float
    endurance_min: float
    range_km: float
    wh_per_km: float


def _round_half_up(value: float, digits: int) -> float:
    """Matches JS Math.round(v * 10**d) / 10**d behavior for exact cross-language parity."""
    factor = 10.0**digits
    scaled = value * factor
    if scaled >= 0.0:
        return math.floor(scaled + 0.5) / factor
    return math.ceil(scaled - 0.5) / factor


def solve_hungarian_assignment(cost_matrix: Sequence[Sequence[float]]) -> HungarianResult:
    """Exact O(N^3) Kuhn-Munkres (Hungarian) optimal assignment solver (1:1 TS parity)."""
    n = len(cost_matrix)
    if n == 0:
        return HungarianResult(assignment=[], total_cost=0.0)

    u = [0.0] * (n + 1)
    v = [0.0] * (n + 1)
    p = [0] * (n + 1)
    way = [0] * (n + 1)

    for i in range(1, n + 1):
        p[0] = i
        j0 = 0
        minv = [math.inf] * (n + 1)
        used = [False] * (n + 1)

        while True:
            used[j0] = True
            i0 = p[j0]
            delta = math.inf
            j1 = 0
            for j in range(1, n + 1):
                if used[j]:
                    continue
                cur = cost_matrix[i0 - 1][j - 1] - u[i0] - v[j]
                if cur < minv[j]:
                    minv[j] = cur
                    way[j] = j0
                if minv[j] < delta:
                    delta = minv[j]
                    j1 = j

            for j in range(n + 1):
                if used[j]:
                    u[p[j]] += delta
                    v[j] -= delta
                else:
                    minv[j] -= delta
            j0 = j1
            if p[j0] == 0:
                break

        while True:
            j1 = way[j0]
            p[j0] = p[j1]
            j0 = j1
            if j0 == 0:
                break

    assignment = [0] * n
    for j in range(1, n + 1):
        if 1 <= p[j] <= n:
            assignment[p[j] - 1] = j - 1

    total_cost = sum(cost_matrix[i][assignment[i]] for i in range(n))
    return HungarianResult(assignment=assignment, total_cost=_round_half_up(total_cost, 4))


def assign_formation_slots_hungarian(
    positions: Sequence[tuple[float, float, float]],
    slots: Sequence[tuple[float, float, float]],
) -> SlotAssignmentSummary:
    """Compute optimal Hungarian formation-slot assignment vs naive index pairing."""
    n = min(len(positions), len(slots))
    if n == 0:
        return SlotAssignmentSummary(
            assignment=[],
            hungarian_total_cost_m=0.0,
            naive_total_cost_m=0.0,
            savings_pct=0.0,
        )

    matrix: list[list[float]] = []
    naive_cost = 0.0
    for i in range(n):
        row: list[float] = []
        for j in range(n):
            dx = positions[i][0] - slots[j][0]
            dy = positions[i][1] - slots[j][1]
            dz = positions[i][2] - slots[j][2]
            d = math.sqrt(dx * dx + dy * dy + dz * dz)
            row.append(d)
            if i == j:
                naive_cost += d
        matrix.append(row)

    res = solve_hungarian_assignment(matrix)
    savings_pct = ((naive_cost - res.total_cost) / naive_cost) * 100.0 if naive_cost > 1e-6 else 0.0
    return SlotAssignmentSummary(
        assignment=res.assignment,
        hungarian_total_cost_m=_round_half_up(res.total_cost, 3),
        naive_total_cost_m=_round_half_up(naive_cost, 3),
        savings_pct=_round_half_up(max(0.0, savings_pct), 2),
    )


def compute_rf_link_budget(
    distance_m: float,
    uwb_range_m: float,
    jam_enabled: bool,
    mid_dist_to_jam_m: float,
    jam_radius_m: float,
    rx_sensitivity_dbm: float = UWB_RX_SENSITIVITY_DBM,
) -> RfLinkBudgetResult:
    """UWB 6.5 GHz free-space RF path-loss & jamming dome link margin evaluator."""
    safe_dist = max(1.0, distance_m)
    fspl_db = UWB_FSPL_REF_DB + 20.0 * math.log10(safe_dist)
    jam_loss = UWB_JAM_ATTENUATION_DB if (jam_enabled and mid_dist_to_jam_m < jam_radius_m) else 0.0
    rssi_dbm = -fspl_db - jam_loss
    margin_db = rssi_dbm - rx_sensitivity_dbm
    connected = (distance_m <= uwb_range_m) and (margin_db >= 0.0)
    return RfLinkBudgetResult(
        distance_m=_round_half_up(distance_m, 3),
        fspl_db=_round_half_up(fspl_db, 3),
        rssi_dbm=_round_half_up(rssi_dbm, 2),
        link_margin_db=_round_half_up(margin_db, 2),
        connected=connected,
    )


def compute_algebraic_connectivity_lambda2(
    node_count: int,
    edges: Sequence[tuple[int, int] | tuple[int, int, float]],
) -> AlgebraicConnectivityResult:
    """Deterministic cyclic Jacobi eigensolver returning Fiedler eigenvalue lambda_2 of L = D - A."""
    if node_count <= 1:
        return AlgebraicConnectivityResult(
            node_count=node_count,
            edge_count=0,
            lambda2=0.0,
            max_eigenvalue=0.0,
            avg_degree=0.0,
            connected=(node_count == 1),
        )

    n = node_count
    lap = [[0.0] * n for _ in range(n)]
    valid_edges = 0

    for edge in edges:
        i = int(edge[0])
        j = int(edge[1])
        w = float(edge[2]) if len(edge) >= 3 else 1.0
        if i < 0 or j < 0 or i >= n or j >= n or i == j or w <= 0.0:
            continue
        if lap[i][j] == 0.0:
            lap[i][j] = -w
            lap[j][i] = -w
            lap[i][i] += w
            lap[j][j] += w
            valid_edges += 1

    max_sweeps = 48
    eps = 1e-10
    for _ in range(max_sweeps):
        max_off = 0.0
        for p in range(n - 1):
            for q in range(p + 1, n):
                apq = lap[p][q]
                abs_apq = abs(apq)
                if abs_apq > max_off:
                    max_off = abs_apq
                if abs_apq <= eps:
                    continue

                app = lap[p][p]
                aqq = lap[q][q]
                tau = (aqq - app) / (2.0 * apq)
                if tau >= 0.0:
                    t = 1.0 / (tau + math.sqrt(1.0 + tau * tau))
                else:
                    t = -1.0 / (-tau + math.sqrt(1.0 + tau * tau))
                c = 1.0 / math.sqrt(1.0 + t * t)
                s = t * c

                lap[p][p] = app - t * apq
                lap[q][q] = aqq + t * apq
                lap[p][q] = 0.0
                lap[q][p] = 0.0

                for r in range(n):
                    if r == p or r == q:
                        continue
                    arp = lap[r][p]
                    arq = lap[r][q]
                    nrp = c * arp - s * arq
                    nrq = s * arp + c * arq
                    lap[r][p] = nrp
                    lap[p][r] = nrp
                    lap[r][q] = nrq
                    lap[q][r] = nrq
        if max_off <= eps:
            break

    eig_vals = sorted(0.0 if abs(lap[i][i]) < 1e-9 else lap[i][i] for i in range(n))
    lambda2 = max(0.0, eig_vals[1]) if n >= 2 else 0.0
    max_eig = max(0.0, eig_vals[-1]) if n >= 1 else 0.0
    avg_degree = (2.0 * valid_edges) / n

    return AlgebraicConnectivityResult(
        node_count=n,
        edge_count=valid_edges,
        lambda2=_round_half_up(lambda2, 4),
        max_eigenvalue=_round_half_up(max_eig, 4),
        avg_degree=_round_half_up(avg_degree, 3),
        connected=(lambda2 > 1e-5),
    )


def evaluate_cbf_barrier_margins(
    positions: Sequence[tuple[float, float, float]],
    velocities: Sequence[tuple[float, float, float]],
    safety_radius_m: float,
    alpha: float = 1.2,
) -> CbfSafetySummary:
    """Evaluate Control Barrier Function safety margin h_ij = ||p_i-p_j||^2 - r^2."""
    n = min(len(positions), len(velocities))
    if n < 2:
        return CbfSafetySummary(
            min_separation_m=999.0,
            min_barrier_h=999.0,
            min_cbf_margin=999.0,
            safe_pairs_pct=100.0,
            total_pairs=0,
        )

    r_eff = safety_radius_m * 0.96
    r_sq = r_eff * r_eff
    min_sep = math.inf
    min_h = math.inf
    min_margin = math.inf
    safe_pairs = 0
    total_pairs = 0

    for i in range(n):
        for j in range(i + 1, n):
            total_pairs += 1
            dx = positions[i][0] - positions[j][0]
            dy = positions[i][1] - positions[j][1]
            dz = positions[i][2] - positions[j][2]
            dvx = velocities[i][0] - velocities[j][0]
            dvy = velocities[i][1] - velocities[j][1]
            dvz = velocities[i][2] - velocities[j][2]

            dist_sq = dx * dx + dy * dy + dz * dz
            dist = math.sqrt(dist_sq)
            h = dist_sq - r_sq
            dh = 2.0 * (dx * dvx + dy * dvy + dz * dvz)
            margin = dh + alpha * h

            if dist < min_sep:
                min_sep = dist
            if h < min_h:
                min_h = h
            if margin < min_margin:
                min_margin = margin
            if h >= -1e-4:
                safe_pairs += 1

    return CbfSafetySummary(
        min_separation_m=_round_half_up(min_sep, 3),
        min_barrier_h=_round_half_up(min_h, 3),
        min_cbf_margin=_round_half_up(min_margin, 3),
        safe_pairs_pct=_round_half_up((safe_pairs / max(1, total_pairs)) * 100.0, 2),
        total_pairs=total_pairs,
    )


def evaluate_battery_endurance(
    ground_speed_mps: float,
    battery_soc_pct: float,
    uwb_vio_active: bool,
    headwind_mps: float = 0.0,
) -> EndurancePoint:
    """Multi-rotor hover/cruise battery endurance with induced/parasitic drag & UWB/VIO avionics."""
    safe_ground = max(0.0, ground_speed_mps)
    airspeed = max(0.0, safe_ground + headwind_mps)
    propulsion_w = (
        HOVER_POWER_W * (1.0 + 0.0022 * airspeed * airspeed) + 0.045 * (airspeed**3)
    )
    avionics_w = AVIONICS_BASE_W + (UWB_FALLBACK_EXTRA_W if uwb_vio_active else 0.0)
    power_w = propulsion_w + avionics_w

    clamped_soc = max(0.0, min(100.0, battery_soc_pct))
    remaining_wh = BATTERY_CAPACITY_WH * (clamped_soc / 100.0)
    endurance_min = (remaining_wh / max(1.0, power_w)) * 60.0
    range_km = (safe_ground * endurance_min * 60.0) / 1000.0
    wh_per_km = (remaining_wh / range_km) if range_km > 1e-4 else 0.0

    return EndurancePoint(
        ground_speed_mps=_round_half_up(safe_ground, 2),
        airspeed_mps=_round_half_up(airspeed, 2),
        power_watts=_round_half_up(power_w, 2),
        remaining_wh=_round_half_up(remaining_wh, 2),
        endurance_min=_round_half_up(endurance_min, 2),
        range_km=_round_half_up(range_km, 3),
        wh_per_km=_round_half_up(wh_per_km, 2),
    )
