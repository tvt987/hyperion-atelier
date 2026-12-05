"""FastAPI application for Helios Climate Grid v4.0."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.models import (
    AtmosphereRequest,
    AtmosphereResponse,
    ExportForecastRequest,
    ExportForecastResponse,
    GridBalanceRequest,
    GridBalanceResponse,
    HealthResponse,
    WakeArrayRequest,
    WakeArrayResponse,
)
from app.physics import (
    BETZ_LIMIT,
    EARTH_OMEGA_RAD_S,
    balance_grid,
    export_forecast,
    simulate_atmosphere,
    simulate_wake_array,
)

app = FastAPI(
    title="Helios Climate Grid API",
    version="4.0.0",
    description=(
        "Planetary atmospheric circulation, Holland (1980) cyclone gradient winds, "
        "10-day AI graph-ensemble skill, Jensen-Jimenez offshore wind wake steering, "
        "and 24h multi-GW Hydro + LFP BESS renewable grid balancing."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4264",
        "http://127.0.0.1:4264",
        "https://tvt987.github.io",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@app.get("/api/v1/health", response_model=HealthResponse, tags=["Health"])
def get_health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="helios-climate-grid-python",
        version="4.0.0",
        betz_limit=round(BETZ_LIMIT, 6),
        earth_omega_rad_s=EARTH_OMEGA_RAD_S,
    )


@app.post("/api/v1/simulate-atmosphere", response_model=AtmosphereResponse, tags=["Atmosphere"])
def post_simulate_atmosphere(payload: AtmosphereRequest) -> AtmosphereResponse:
    return simulate_atmosphere(payload)


@app.post("/api/v1/wake-array", response_model=WakeArrayResponse, tags=["Offshore Wake"])
def post_wake_array(payload: WakeArrayRequest) -> WakeArrayResponse:
    return simulate_wake_array(payload)


@app.post("/api/v1/balance-grid", response_model=GridBalanceResponse, tags=["Grid Dispatch"])
def post_balance_grid(payload: GridBalanceRequest) -> GridBalanceResponse:
    return balance_grid(payload)


@app.post("/api/v1/export-forecast", response_model=ExportForecastResponse, tags=["Export"])
def post_export_forecast(payload: ExportForecastRequest) -> ExportForecastResponse:
    return export_forecast(payload)
