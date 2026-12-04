# Stratos Drone Swarm v3.0

**Autonomous 3D Boids/ORCA Drone Swarm Formation, GPS-Denied UWB SLAM Localization & Anti-Jamming Consensus Twin**

- **Live Tactical Airspace Twin:** `https://tvt987.github.io/stratos-drone-swarm/`
- **Backend Autonomy Service:** Python 3.12 + FastAPI + Pydantic v2 (`services/swarm-autonomy-python`)
- **Frontend 3D Twin:** React 19 + TypeScript + Vite 6 + Three.js (`web/`)
- **API Specification:** OpenAPI 3.1.0 (`openapi/openapi.yaml`)

---

## Architecture Overview

Stratos models a contested tactical airspace of `16` to `64` autonomous quadrotor UAVs with exact `1:1` deterministic mathematical parity (shared 32-bit LCG PRNG `1664525 * s + 1013904223`) between the FastAPI backend engine and the browser WebGL digital twin:

1. **3D Reynolds Boids + ORCA Reciprocal Velocity Obstacles (`physics.py` / `swarmPhysics.ts`):**
   - 4 tactical formations: **V-Wedge Tactical Echelon**, **Geodesic Defense Dome** (Fibonacci hemisphere), **SAR Search Grid** (dual-altitude checkerboard), and **Counter-Rotating Orbit Ring**.
   - Truncated 3D ORCA half-plane projection over time horizon `tau = 2.4 s`, scaling from `0.52` cooperative responsibility against healthy peers to `1.00` unilateral avoidance against quarantined Byzantine UAVs.
   - Real-time tangential + radial rerouting around pulsing RF jamming spheres with positive altitude climb bias to maintain UWB line-of-sight.
   - Aerodynamic quadrotor propulsion & avionics battery endurance model (`6S LiPo 222 Wh`, including `+14 W` active UWB ranging load under GPS denial).

2. **GPS-Denied UWB Multilateration SLAM & 3x3 Position Covariance (`uwb_slam.py` / `uwbSlam.ts`):**
   - Models narrowband GPS L1 C/A (`1575.42 MHz`, `-130 dBm`) Jammer-to-Signal ratio (`J/S`) degradation vs `6.5 GHz` Ultra-Wideband DS-TWR (`500 MHz` impulse bandwidth, `29.5 dB` narrowband jammer rejection).
   - Assembles weighted Fisher Information Matrix `I = H^T W H + P_imu^-1` from 4 ground base anchors + up to 8 nearest healthy airborne peers, computing exact analytical 3x3 inverse `(P_xx, P_yy, P_zz)`, 3D RMSE (`cm`), and `GDOP / HDOP / VDOP`.
   - Seamless mode transition: `GPS_FUSED -> UWB_SLAM_FALLBACK -> DEAD_RECKONING_GUARD`.

3. **Decentralized Raft-Gossip Formation Consensus & Byzantine Isolation (`consensus.py` / `consensus.ts`):**
   - Cross-verifies every UAV's advertised position against physical-layer UWB DS-TWR ranging residuals (`2.40 m` anomaly threshold over `2` consecutive rounds).
   - Quarantines Byzantine spoofers without falsely isolating honest UAVs experiencing RF GPS jamming, enforces BFT quorum bound `f <= floor((N - 1) / 3)`, and performs deterministic Raft leader failover on compromised leaders.

4. **MAVLink v2 / QGroundControl `.plan` Mission Exporter (`mavlink.py` / `mavlinkExport.ts`):**
   - Converts local tactical ENU trajectories and RF jamming NFZ spheres into WGS-84 QGroundControl `.plan` JSON (`MAV_CMD_NAV_TAKEOFF`, `DO_CHANGE_SPEED`, `NAV_WAYPOINT`, `DO_SET_ROI_LOCATION`, `NAV_LOITER_TURNS`, `NAV_RETURN_TO_LAUNCH`), embedding NFZ exclusion circles, rally points, and deterministic SHA-256 integrity digests.

---

## REST API Endpoints (`openapi/openapi.yaml`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Service health, deterministic PRNG metadata, and supported formations |
| `GET` | `/api/v1/formations` | Tactical 3D formation catalog, geometry formulas, and 16-slot previews |
| `POST` | `/api/v1/simulate-swarm` | Run deterministic 16-64 UAV Boids + ORCA + UWB SLAM + Consensus simulation |
| `POST` | `/api/v1/inject-jamming` | Compare clean baseline vs contested RF jamming + Byzantine attack delta |
| `POST` | `/api/v1/export-mavlink` | Export QGroundControl `.plan` JSON with WGS-84 waypoints & NFZ geofence |

---

## Local Development & Verification

### Backend (Python 3.12 FastAPI)
```bash
cd services/swarm-autonomy-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --reload --port 8051
```

### Frontend (React 19 + Vite 6 + Three.js)
```bash
cd web
npm ci
npm test
npm run build
npm run dev
```

### Docker Compose
```bash
docker compose up --build
```

---

## Architecture Decision Records

- [ADR-001: 3D ORCA Collision Avoidance & Multi-Tier Formation Control](docs/ADR-001-ORCA-Collision-Avoidance-And-Formation-Control.md)
- [ADR-002: GPS-Denied UWB Multilateration SLAM & Anti-Jamming Raft/Gossip Consensus](docs/ADR-002-GPS-Denied-UWB-SLAM-Consensus.md)

## Security & Design Standards

- **Tactical Airspace Dark** (`#090D12` radar slate, `#111822` telemetry panels, `#22C55E` Radar Lime, `#06B6D4` Telemetry Cyan, `#F59E0B` Jamming Amber, `#EF4444` NFZ Red).
- Strict OWASP CSP `<meta>` (`script-src 'self'`, zero `unsafe-eval`, zero external runtime requests), zero UI emojis, full **EN / VI** bilingual switch, `replaceChildren()` WebGL mount with clean SVG radar fallback.
