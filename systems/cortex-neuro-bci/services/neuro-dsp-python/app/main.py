"""FastAPI REST Service for Cortex Neuro BCI v3.0 — 64-Channel EEG Neural DSP Engine."""

from __future__ import annotations

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware

from app.dsp_engine import (
    MONTAGE_64,
    analyze_eeg,
    analyze_spike_sorting,
    butterworth_bandpass_response,
    decode_kalman_cursor,
    decode_motor_imagery,
    export_bids_metadata,
    run_p300_speller,
)
from app.models import (
    AnalyzeEegRequest,
    AnalyzeEegResponse,
    ButterworthRequest,
    ButterworthResponse,
    ExportBidsRequest,
    ExportBidsResponse,
    HealthResponse,
    KalmanCursorRequest,
    KalmanCursorResponse,
    MotorImageryRequest,
    MotorImageryResponse,
    P300SpellerRequest,
    P300SpellerResponse,
    SpikeSortingRequest,
    SpikeSortingResponse,
)

app = FastAPI(
    title="Cortex Neuro BCI v3.0 — 64-Channel EEG Neural DSP API",
    version="3.0.0",
    description=(
        "Deterministic 64-channel 10-10 EEG neural signal processing service providing "
        "zero-phase bandpass/notch filtering, Welch FFT spectral bandpower decomposition, "
        "Common Spatial Patterns (CSP) motor imagery decoding, P300 speller ERP extraction, "
        "and BIDS v1.9.0 / EDF+ metadata export."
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


@app.middleware("http")
async def add_security_headers(request, call_next):
    response: Response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


@app.get("/api/v1/health", response_model=HealthResponse, tags=["System"])
def get_health() -> HealthResponse:
    return HealthResponse(
        service="cortex-neuro-bci-dsp",
        version="3.0.0",
        status="healthy",
        channel_count=len(MONTAGE_64),
        sampling_rate_hz=256,
        montage="International 10-10 (64-Channel)",
        paradigms=["resting_state", "motor_imagery_csp", "p300_oddball_speller"],
        deterministic_engine=True,
    )


@app.post("/api/v1/analyze-eeg", response_model=AnalyzeEegResponse, tags=["Spectral DSP"])
def post_analyze_eeg(payload: AnalyzeEegRequest) -> AnalyzeEegResponse:
    result = analyze_eeg(
        mental_state=payload.mental_state,
        sampling_rate_hz=payload.sampling_rate_hz,
        duration_sec=payload.duration_sec,
        bandpass_low_hz=payload.bandpass_low_hz,
        bandpass_high_hz=payload.bandpass_high_hz,
        notch_hz=payload.notch_hz,
        enable_filters=payload.enable_filters,
        noise_level=payload.noise_level,
        line_noise_uv=payload.line_noise_uv,
        seed=payload.seed,
        artifact_channels=payload.artifact_channels,
    )
    return AnalyzeEegResponse(**result)


@app.post("/api/v1/butterworth-response", response_model=ButterworthResponse, tags=["Spectral DSP"])
def post_butterworth_response(payload: ButterworthRequest) -> ButterworthResponse:
    result = butterworth_bandpass_response(
        low_hz=payload.low_hz,
        high_hz=payload.high_hz,
        fs=payload.sampling_rate_hz,
        notch_hz=payload.notch_hz,
    )
    return ButterworthResponse(**result)


@app.post("/api/v1/kalman-cursor", response_model=KalmanCursorResponse, tags=["Prosthetic Decoder"])
def post_kalman_cursor(payload: KalmanCursorRequest) -> KalmanCursorResponse:
    result = decode_kalman_cursor(
        target_angle_deg=payload.target_angle_deg,
        target_radius_mm=payload.target_radius_mm,
        steps=payload.steps,
        dt_sec=payload.dt_sec,
        noise_level=payload.noise_level,
        seed=payload.seed,
    )
    return KalmanCursorResponse(**result)


@app.post("/api/v1/spike-sorting", response_model=SpikeSortingResponse, tags=["Intracortical Array"])
def post_spike_sorting(payload: SpikeSortingRequest) -> SpikeSortingResponse:
    result = analyze_spike_sorting(
        mental_state=payload.mental_state,
        noise_level=payload.noise_level,
        thread_count=payload.thread_count,
        sites_per_thread=payload.sites_per_thread,
        seed=payload.seed,
    )
    return SpikeSortingResponse(**result)


@app.post("/api/v1/decode-motor-imagery", response_model=MotorImageryResponse, tags=["Motor Imagery CSP"])
def post_decode_motor_imagery(payload: MotorImageryRequest) -> MotorImageryResponse:
    result = decode_motor_imagery(
        intended_class=payload.intended_class,
        trial_duration_sec=payload.trial_duration_sec,
        noise_level=payload.noise_level,
        bandpass_low_hz=payload.bandpass_low_hz,
        bandpass_high_hz=payload.bandpass_high_hz,
        seed=payload.seed,
    )
    return MotorImageryResponse(**result)


@app.post("/api/v1/p300-speller", response_model=P300SpellerResponse, tags=["P300 Speller"])
def post_p300_speller(payload: P300SpellerRequest) -> P300SpellerResponse:
    result = run_p300_speller(
        target_symbol=payload.target_symbol,
        flash_repetitions=payload.flash_repetitions,
        stimulus_soa_ms=payload.stimulus_soa_ms,
        noise_level=payload.noise_level,
        seed=payload.seed,
    )
    return P300SpellerResponse(**result)


@app.post("/api/v1/export-bids", response_model=ExportBidsResponse, tags=["BIDS Export"])
def post_export_bids(payload: ExportBidsRequest) -> ExportBidsResponse:
    result = export_bids_metadata(
        subject_id=payload.subject_id,
        session_id=payload.session_id,
        task_name=payload.task_name,
        sampling_rate_hz=payload.sampling_rate_hz,
        bandpass_low_hz=payload.bandpass_low_hz,
        bandpass_high_hz=payload.bandpass_high_hz,
        notch_hz=payload.notch_hz,
        mental_state=payload.mental_state,
        seed=payload.seed,
    )
    return ExportBidsResponse(**result)
