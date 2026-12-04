"""FastAPI application for Aurora Fusion v3.0 Tokamak Plasma Physics Service."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.models import (
    DisruptionMitigationRequest,
    DisruptionMitigationResponse,
    HealthResponse,
    ImasExportRequest,
    ImasExportResponse,
    LawsonSweepRequest,
    LawsonSweepResponse,
    PlasmaSimulationRequest,
    PlasmaSimulationResponse,
    ReactorPresetId,
)
from app.physics import (
    compute_lawson_sweep,
    export_imas_discharge,
    mitigate_disruption,
    simulate_plasma,
)

app = FastAPI(
    title="Aurora Fusion Tokamak Physics API",
    version="3.0.0",
    description=(
        "ITER/SPARC D-T Magnetic Confinement Tokamak Plasma Physics, Bosch-Hale Reactivity, "
        "Lawson Triple-Product Ignition, IPB98(y,2) Confinement, MHD Disruption Mitigation & IMAS Exporter."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/api/v1/health", response_model=HealthResponse, tags=["Health"])
def get_health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="aurora-fusion-tokamak-physics",
        version="3.0.0",
        physics_models=[
            "Bosch-Hale-1992-DT-Reactivity",
            "Lawson-Triple-Product-Bremsstrahlung",
            "IPB98(y,2)-H-Mode-Scaling",
            "Greenwald-Troyon-q95-MHD-Stability",
            "Eich-2013-SOL-Divertor-Heat-Flux",
            "AI-SaddleCoil-MGI-Disruption-Control",
            "ITER-IMAS-IDS-3.41.0",
        ],
        presets_available=[preset.value for preset in ReactorPresetId],
    )


@app.post("/api/v1/simulate-plasma", response_model=PlasmaSimulationResponse, tags=["Plasma Physics"])
def post_simulate_plasma(req: PlasmaSimulationRequest) -> PlasmaSimulationResponse:
    return simulate_plasma(req)


@app.post("/api/v1/lawson-sweep", response_model=LawsonSweepResponse, tags=["Lawson Ignition"])
def post_lawson_sweep(req: LawsonSweepRequest) -> LawsonSweepResponse:
    return compute_lawson_sweep(req)


@app.post("/api/v1/mitigate-disruption", response_model=DisruptionMitigationResponse, tags=["MHD Control"])
def post_mitigate_disruption(req: DisruptionMitigationRequest) -> DisruptionMitigationResponse:
    return mitigate_disruption(req)


@app.post("/api/v1/export-imas", response_model=ImasExportResponse, tags=["IMAS Export"])
def post_export_imas(req: ImasExportRequest) -> ImasExportResponse:
    return export_imas_discharge(req)
