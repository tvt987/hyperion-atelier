"""FastAPI application for PyroTwin v3.0 Wildfire Physics & Aerial Containment Engine."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .models import (
    ExportGeoJsonRequest,
    ExportGeoJsonResponse,
    ForecastUncertaintyResponse,
    FuelModelSpec,
    HealthResponse,
    SpreadSimulationRequest,
    SpreadSimulationResponse,
    TankerDispatchRequest,
    TankerDispatchResponse,
)
from .physics import (
    compute_forecast_uncertainty,
    dispatch_tankers,
    export_incident_geojson,
    list_fuel_models,
    simulate_spread,
)

app = FastAPI(
    title="PyroTwin v3.0 Wildfire Physics & Aerial Dispatch API",
    version="3.0.0",
    description=(
        "Rothermel (1972) surface wildfire spread physics across Anderson fuel models, "
        "Byram fireline intensity, spotting ember transport, VLAT/LAT Phos-Chek aerial containment "
        "dispatch optimization, and RFC 7946 GeoJSON / CAP v1.2 incident export."
    ),
    openapi_url="/api/v1/openapi.json",
    docs_url="/api/v1/docs",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "https://tvt987.github.io",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.get("/api/v1/health", response_model=HealthResponse, tags=["System"])
def get_health() -> HealthResponse:
    return HealthResponse(
        status="healthy",
        service="wildfire-physics-python",
        version="3.0.0",
        engine="Rothermel-1972-Albini-1976-Byram-1959",
        fuel_models_loaded=len(list_fuel_models()),
    )


@app.get("/api/v1/fuel-models", response_model=list[FuelModelSpec], tags=["Fuel Models"])
def get_fuel_models() -> list[FuelModelSpec]:
    return list_fuel_models()


@app.post("/api/v1/simulate-spread", response_model=SpreadSimulationResponse, tags=["Simulation"])
def post_simulate_spread(payload: SpreadSimulationRequest) -> SpreadSimulationResponse:
    return simulate_spread(payload)


@app.post("/api/v1/dispatch-tankers", response_model=TankerDispatchResponse, tags=["Aerial Dispatch"])
def post_dispatch_tankers(payload: TankerDispatchRequest) -> TankerDispatchResponse:
    return dispatch_tankers(payload)


@app.post("/api/v1/export-geojson", response_model=ExportGeoJsonResponse, tags=["Export"])
def post_export_geojson(payload: ExportGeoJsonRequest) -> ExportGeoJsonResponse:
    return export_incident_geojson(payload)


@app.post("/api/v1/forecast-uncertainty", response_model=ForecastUncertaintyResponse, tags=["Simulation"])
def post_forecast_uncertainty(payload: SpreadSimulationRequest) -> ForecastUncertaintyResponse:
    return compute_forecast_uncertainty(payload)
