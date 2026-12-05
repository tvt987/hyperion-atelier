"""FastAPI REST service for Prism Color Cinema v3.0."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.color_engine import (
    MACBETH_PATCHES,
    compute_gamut_coverage,
    eval_acescct_endpoint,
    eval_lut_samples,
    export_lut,
    run_grade_pipeline,
    transform_color,
)
from app.models import (
    AcescctRequest,
    AcescctResponse,
    ExportLutRequest,
    ExportLutResponse,
    GamutCoverageRequest,
    GamutCoverageResponse,
    GradePipelineRequest,
    GradePipelineResponse,
    HealthResponse,
    LutEvalRequest,
    LutEvalResponse,
    TransformColorRequest,
    TransformColorResponse,
)

app = FastAPI(
    title="Prism Color Cinema v3.0 API",
    version="3.0.0",
    description=(
        "ACES 2.0 Cinema Color Pipeline, Bradford D60/D65 Chromatic Adaptation, "
        "3D CIE-xyY / OKLab Gamut Volume, CIEDE2000 ColorChecker Audit & 33x33x33 .cube LUT Mastering Engine."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "https://tvt987.github.io",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@app.get("/api/v1/health", response_model=HealthResponse, tags=["System"])
def get_health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="prism-color-cinema",
        version="3.0.0",
        aces_pipeline="ACES 2.0 AP1 + Bradford D60/D65 + OKLab + ST 2084 PQ",
        supported_spaces=["sRGB", "DisplayP3", "Rec2020", "ACEScg"],
        supported_targets=["SDR_100", "HDR_PQ_1000", "HDR_PQ_4000"],
        colorchecker_patches=len(MACBETH_PATCHES),
    )


@app.post("/api/v1/transform-color", response_model=TransformColorResponse, tags=["Color Science"])
def post_transform_color(req: TransformColorRequest) -> TransformColorResponse:
    return transform_color(req)


@app.post("/api/v1/gamut-coverage", response_model=GamutCoverageResponse, tags=["Gamut Analysis"])
def post_gamut_coverage(req: GamutCoverageRequest) -> GamutCoverageResponse:
    return compute_gamut_coverage(req)


@app.post("/api/v1/grade-pipeline", response_model=GradePipelineResponse, tags=["Mastering Pipeline"])
def post_grade_pipeline(req: GradePipelineRequest) -> GradePipelineResponse:
    return run_grade_pipeline(req)


@app.post("/api/v1/export-lut", response_model=ExportLutResponse, tags=["LUT & CDL Export"])
def post_export_lut(req: ExportLutRequest) -> ExportLutResponse:
    return export_lut(req)


@app.post("/api/v1/acescct", response_model=AcescctResponse, tags=["Color Science"])
def post_acescct(req: AcescctRequest) -> AcescctResponse:
    return eval_acescct_endpoint(req)


@app.post("/api/v1/lut-eval", response_model=LutEvalResponse, tags=["LUT & CDL Export"])
def post_lut_eval(req: LutEvalRequest) -> LutEvalResponse:
    return eval_lut_samples(req)
