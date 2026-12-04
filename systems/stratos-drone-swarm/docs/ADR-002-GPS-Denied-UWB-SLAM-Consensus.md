# ADR-002: GPS-Denied UWB Multilateration SLAM & Anti-Jamming Raft/Gossip Consensus

- **Status:** Accepted
- **Date:** 2026-12-04
- **Owners:** Stratos Autonomy Engineering (`tvt987`)

## Context

In contested electromagnetic environments, narrowband GPS L1 C/A (`1575.42 MHz`, received at `-130 dBm`) suffers catastrophic positioning failure when subjected to localized RF jamming (`J/S > 18 dB`), pushing horizontal/vertical RMSE from `~42 cm` to `500-2200 cm`. Simultaneously, adversarial or malfunctioning nodes may inject spoofed formation coordinates or equivocating gossip messages to disrupt swarm cohesion.

## Decision

### 1. Cooperative UWB DS-TWR Multilateration & EKF Position Covariance
- Each UAV continuously performs Double-Sided Two-Way Ranging (DS-TWR) over `6.5 GHz` Ultra-Wideband (`500 MHz` impulse bandwidth, yielding `29.5 dB` narrowband jammer rejection gain) against `4` tactical perimeter ground anchors and up to `8` nearest healthy airborne mesh peers within `uwb_range_m`.
- At every tick, the autonomy engine assembles the weighted `3x3` Fisher Information Matrix `I = H^T W H + P_imu^{-1}` from unit line-of-sight direction cosines and inverse range variances, analytically inverting `I` to obtain per-axis covariance `(P_xx, P_yy, P_zz)`, 3D RMSE (`sqrt(trace(P))`), and `GDOP / HDOP / VDOP`.
- When local Jammer-to-Signal ratio exceeds `18 dB`, affected UAVs autonomously transition from `GPS_FUSED` to `UWB_SLAM_FALLBACK`, holding localization RMSE in the `7-26 cm` regime (`>10x` resilience gain over jammed GPS).

### 2. Decentralized Raft-Gossip Formation Consensus & Byzantine Quarantine
- Formation epochs and RF reroute directives are coordinated by a lightweight Raft-Gossip hybrid protocol.
- **Physical-Layer Cross-Verification:** Peers compare each UAV's gossiped 3D position against measured UWB DS-TWR neighbor distances. Nodes whose range residual exceeds `2.40 m` for `2` consecutive rounds are flagged `QUARANTINED`, removed from cooperative UWB anchors, and treated as non-cooperative `1.0` ORCA obstacles.
- **Distinguishing Jammed vs. Byzantine Nodes:** Honest UAVs operating inside the RF jamming dome experience GPS degradation (`J/S >= 18 dB`) but maintain low UWB ranging residuals (`~0.24 m`), preventing false quarantine.
- **Deterministic Leader Failover:** If the active leader becomes jammed or quarantined, followers increment the Raft term and elect the highest-trust, non-jammed, highest-battery candidate, enforcing the BFT quorum safety bound `f <= floor((N - 1) / 3)` and majority commit quorum `floor(N / 2) + 1`.

## Consequences

- **Positive:** Seamless GPS-denied flight continuity with auditable 3x3 covariance telemetry and provable Byzantine fault isolation up to `floor((N - 1) / 3)` compromised UAVs.
- **Positive:** Exported QGroundControl `.plan` MAVLink missions automatically strip quarantined nodes from flight waypoints and inject an exclusion `geoFence` circle matching the active RF jamming sphere.
- **Trade-off:** Active UWB ranging fallback increases avionics power consumption by `+14 W` per affected UAV, slightly reducing predicted battery endurance (tracked explicitly in fleet endurance telemetry).
