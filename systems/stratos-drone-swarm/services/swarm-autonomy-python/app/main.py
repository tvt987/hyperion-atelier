from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import __version__
from .mavlink import export_mavlink_mission
from .models import (
    ExportMavlinkRequest,
    ExportMavlinkResponse,
    FormationType,
    FormationsCatalogResponse,
    HealthResponse,
    InjectJammingRequest,
    InjectJammingResponse,
    SwarmSimulationRequest,
    SwarmSimulationResponse,
)
from .physics import get_formations_catalog, run_jamming_injection, run_swarm_simulation

app = FastAPI(
    title="Stratos Drone Swarm Autonomy API",
    version=__version__,
    description=(
        "Deterministic 3D Reynolds Boids + ORCA collision avoidance, "
        "GPS-denied UWB SLAM multilateration covariance, Raft/Gossip Byzantine isolation, "
        "and MAVLink/QGroundControl mission exporter."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://tvt987.github.io",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@app.get("/api/v1/health", response_model=HealthResponse, tags=["System"])
def get_health() -> HealthResponse:
    return HealthResponse(
        status="operational",
        service="stratos-swarm-autonomy",
        engine_version=__version__,
        supported_formations=list(FormationType),
        min_drones=16,
        max_drones=64,
        deterministic_prng="LCG-32(1664525,1013904223)",
        capabilities=[
            "reynolds-boids-3d",
            "orca-reciprocal-velocity-obstacles",
            "uwb-multilateration-ekf-slam",
            "raft-gossip-byzantine-isolation",
            "mavlink-v2-qgroundcontrol-export",
        ],
    )


@app.get("/api/v1/formations", response_model=FormationsCatalogResponse, tags=["Formations"])
def list_formations() -> FormationsCatalogResponse:
    return get_formations_catalog()


@app.post("/api/v1/simulate-swarm", response_model=SwarmSimulationResponse, tags=["Simulation"])
def simulate_swarm(payload: SwarmSimulationRequest) -> SwarmSimulationResponse:
    return run_swarm_simulation(payload)


@app.post("/api/v1/inject-jamming", response_model=InjectJammingResponse, tags=["Anti-Jamming"])
def inject_jamming(payload: InjectJammingRequest) -> InjectJammingResponse:
    return run_jamming_injection(payload)


@app.post("/api/v1/export-mavlink", response_model=ExportMavlinkResponse, tags=["MAVLink"])
def export_mavlink(payload: ExportMavlinkRequest) -> ExportMavlinkResponse:
    return export_mavlink_mission(payload)
