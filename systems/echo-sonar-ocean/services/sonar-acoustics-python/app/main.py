"""FastAPI application exposing the Echo Sonar v3.0 Underwater Acoustics & AUV API."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .engine import (
    compute_auv_swath_and_budget,
    compute_sound_speed_profile,
    export_bathymetry_bundle,
    trace_acoustic_rays,
)
from .models import (
    AuvSwathRequest,
    AuvSwathResponse,
    ExportBathymetryRequest,
    ExportBathymetryResponse,
    HealthResponse,
    RayTraceRequest,
    RayTraceResponse,
    SoundSpeedRequest,
    SoundSpeedResponse,
)

app = FastAPI(
    title="Echo Sonar v3.0 — Deep-Sea Acoustics & Multibeam AUV API",
    version="3.0.0",
    description=(
        "Real-time underwater acoustics engine featuring Mackenzie (1981) sound speed profiles, "
        "Snell's law RK4 SOFAR ray tracing, Thorp (1967) active sonar budget, and multibeam "
        "AUV bathymetric swath survey & GeoTIFF/XYZ exporter."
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
    allow_headers=["Content-Type"],
)


@app.get("/api/v1/health", response_model=HealthResponse, tags=["System"])
def get_health() -> HealthResponse:
    return HealthResponse(
        service="echo-sonar-acoustics",
        version="3.0.0",
        status="ok",
        physics_models=[
            "Mackenzie-1981-SSP",
            "Snell-RK4-SOFAR-RayTracer",
            "Thorp-1967-Absorption",
            "Urick-Active-Sonar-Budget",
            "Multibeam-AUV-Bathymetry",
        ],
        endpoints=[
            "/api/v1/health",
            "/api/v1/sound-speed",
            "/api/v1/trace-rays",
            "/api/v1/auv-swath",
            "/api/v1/export-bathymetry",
        ],
    )


@app.post("/api/v1/sound-speed", response_model=SoundSpeedResponse, tags=["Acoustics"])
def post_sound_speed(request: SoundSpeedRequest) -> SoundSpeedResponse:
    return compute_sound_speed_profile(request)


@app.post("/api/v1/trace-rays", response_model=RayTraceResponse, tags=["Acoustics"])
def post_trace_rays(request: RayTraceRequest) -> RayTraceResponse:
    return trace_acoustic_rays(request)


@app.post("/api/v1/auv-swath", response_model=AuvSwathResponse, tags=["Sonar & AUV"])
def post_auv_swath(request: AuvSwathRequest) -> AuvSwathResponse:
    return compute_auv_swath_and_budget(request)


@app.post("/api/v1/export-bathymetry", response_model=ExportBathymetryResponse, tags=["Export"])
def post_export_bathymetry(request: ExportBathymetryRequest) -> ExportBathymetryResponse:
    return export_bathymetry_bundle(request)
