"""FastAPI application entrypoint for QuakeSeismic v4.0 Seismology & Isolation Twin."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.physics import (
    compute_building_isolation,
    compute_early_warning,
    export_quakeml_and_shakemap,
    optimize_base_isolation,
    simulate_rupture,
    utc_now_iso,
)
from app.schemas import (
    BuildingIsolationRequest,
    BuildingIsolationResponse,
    EarlyWarningRequest,
    EarlyWarningResponse,
    ExportQuakeMLRequest,
    ExportQuakeMLResponse,
    HealthResponse,
    OptimizeIsolationRequest,
    OptimizeIsolationResponse,
    RuptureRequest,
    RuptureResponse,
)

app = FastAPI(
    title="QuakeSeismic v4.0 — Tectonic Rupture, EEW & Base-Isolation Twin API",
    version="4.0.0",
    description=(
        "Deterministic seismology & structural dynamics API implementing Hanks-Kanamori Mw, "
        "P/S-wave Earthquake Early Warning lead-time physics, Vs30 GMPE ShakeMap attenuation, "
        "MDOF Fixed-Base vs Lead-Rubber Base Isolation, Pareto LRB Optimization, and "
        "QuakeML 1.2 / GeoJSON export."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4159",
        "http://127.0.0.1:4159",
        "https://tvt987.github.io",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.get("/api/v1/health", response_model=HealthResponse, tags=["Observatory"])
def get_health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="quake-seismic-physics",
        version="4.0.0",
        standards=[
            "Hanks-Kanamori Moment Magnitude (1979)",
            "NGA-West2 Calibrated Vs30 GMPE & Worden MMI (2012)",
            "ASCE 7 / FEMA 356 Lead-Rubber Base Isolation MDOF",
            "QuakeML 1.2 XML & RFC 7946 GeoJSON ShakeMap",
        ],
        timestamp_utc=utc_now_iso(),
    )


@app.post("/api/v1/simulate-rupture", response_model=RuptureResponse, tags=["Seismology"])
def post_simulate_rupture(payload: RuptureRequest) -> RuptureResponse:
    return simulate_rupture(payload)


@app.post("/api/v1/early-warning", response_model=EarlyWarningResponse, tags=["Early Warning"])
def post_early_warning(payload: EarlyWarningRequest) -> EarlyWarningResponse:
    return compute_early_warning(payload)


@app.post(
    "/api/v1/building-isolation",
    response_model=BuildingIsolationResponse,
    tags=["Structural Dynamics"],
)
def post_building_isolation(payload: BuildingIsolationRequest) -> BuildingIsolationResponse:
    return compute_building_isolation(payload)


@app.post(
    "/api/v1/optimize-isolation",
    response_model=OptimizeIsolationResponse,
    tags=["Structural Dynamics"],
)
def post_optimize_isolation(payload: OptimizeIsolationRequest) -> OptimizeIsolationResponse:
    return optimize_base_isolation(payload)


@app.post("/api/v1/export-quakeml", response_model=ExportQuakeMLResponse, tags=["Export"])
def post_export_quakeml(payload: ExportQuakeMLRequest) -> ExportQuakeMLResponse:
    return export_quakeml_and_shakemap(payload)
