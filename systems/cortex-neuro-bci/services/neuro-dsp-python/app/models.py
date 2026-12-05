"""Pydantic v2 request and response schemas for Cortex Neuro BCI v3.0."""

from __future__ import annotations

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


MentalState = Literal["rest", "left_hand", "right_hand", "p300_target", "focus_gamma"]
NotchFreq = Literal[50, 60]
ParadigmName = Literal["motor_imagery", "p300_speller", "resting_state"]


class HealthResponse(BaseModel):
    service: str
    version: str
    status: Literal["healthy"]
    channel_count: int
    sampling_rate_hz: int
    montage: str
    paradigms: List[str]
    deterministic_engine: bool


class AnalyzeEegRequest(BaseModel):
    mental_state: MentalState = Field(default="left_hand", description="Simulated cortical mental state")
    sampling_rate_hz: int = Field(default=256, ge=128, le=512, description="EEG sampling rate in Hz")
    duration_sec: float = Field(default=2.0, ge=1.0, le=4.0, description="Epoch length in seconds")
    bandpass_low_hz: float = Field(default=0.5, ge=0.1, le=10.0, description="High-pass cutoff frequency")
    bandpass_high_hz: float = Field(default=45.0, ge=20.0, le=100.0, description="Low-pass cutoff frequency")
    notch_hz: NotchFreq = Field(default=50, description="Powerline notch filter frequency (50 or 60 Hz)")
    enable_filters: bool = Field(default=True, description="Apply zero-phase bandpass and notch filters")
    noise_level: float = Field(default=0.35, ge=0.05, le=2.0, description="Sensor thermal/EMG noise multiplier")
    line_noise_uv: float = Field(default=12.0, ge=0.0, le=50.0, description="Injected powerline hum amplitude in uV")
    seed: int = Field(default=42, ge=1, le=999999, description="Deterministic PRNG seed")
    artifact_channels: List[str] = Field(default_factory=list, description="Electrode names with injected contact/mains fault")

    @field_validator("bandpass_high_hz")
    @classmethod
    def validate_bandpass_order(cls, value: float, info) -> float:
        low = info.data.get("bandpass_low_hz", 0.5)
        if value <= low + 5.0:
            raise ValueError("bandpass_high_hz must exceed bandpass_low_hz by at least 5.0 Hz")
        return value


class BandPowers(BaseModel):
    delta: float
    theta: float
    alpha: float
    beta: float
    gamma: float


class ChannelTelemetry(BaseModel):
    index: int
    name: str
    lobe: str
    hemisphere: Literal["L", "M", "R"]
    x: float
    y: float
    z: float
    rms_uv: float
    alpha_power: float
    beta_power: float
    erd_pct: float
    p300_uv: float
    impedance_kohm: float
    normalized_activity: float
    status: Literal["good", "warning"]


class PsdPoint(BaseModel):
    freq_hz: float
    power_uv2_hz: float
    raw_power_uv2_hz: float


class WaveformLead(BaseModel):
    channel: str
    lobe: str
    rms_uv: float
    samples_uv: List[float]


class NeuralArc(BaseModel):
    source: str
    target: str
    strength: float
    band: Literal["mu", "beta", "p300", "gamma"]


class AnalyzeEegResponse(BaseModel):
    mental_state: MentalState
    sampling_rate_hz: int
    sample_count: int
    channel_count: int
    filters_applied: bool
    bandpass_hz: List[float]
    notch_hz: int
    notch_attenuation_db: float
    mean_impedance_kohm: float
    signal_quality_pct: float
    dominant_band: str
    peak_alpha_freq_hz: float
    global_bandpower_uv2: BandPowers
    relative_bandpower_pct: BandPowers
    psd_curve: List[PsdPoint]
    waveform_time_ms: List[float]
    waveform_leads: List[WaveformLead]
    channels: List[ChannelTelemetry]
    neural_arcs: List[NeuralArc]


class MotorImageryRequest(BaseModel):
    intended_class: Literal["left_hand", "right_hand", "rest"] = Field(
        default="left_hand", description="Target motor imagery task"
    )
    trial_duration_sec: float = Field(default=4.0, ge=1.5, le=8.0, description="Trial window duration in seconds")
    noise_level: float = Field(default=0.35, ge=0.05, le=2.0, description="Noise scaling factor")
    bandpass_low_hz: float = Field(default=8.0, ge=4.0, le=12.0, description="Mu/Beta CSP low cutoff")
    bandpass_high_hz: float = Field(default=30.0, ge=18.0, le=45.0, description="Mu/Beta CSP high cutoff")
    seed: int = Field(default=108, ge=1, le=999999, description="Deterministic trial seed")


class CspFilterWeight(BaseModel):
    channel: str
    weight_left_mi: float
    weight_right_mi: float
    erd_pct: float


class MotorImageryResponse(BaseModel):
    intended_class: str
    predicted_class: Literal["left_hand", "right_hand", "rest"]
    is_correct: bool
    probabilities: Dict[str, float]
    c3_mu_erd_pct: float
    c4_mu_erd_pct: float
    c3_beta_erd_pct: float
    c4_beta_erd_pct: float
    laterality_index: float
    csp_log_variance: List[float]
    csp_weights: List[CspFilterWeight]
    estimated_accuracy: float
    itr_bits_per_min: float
    trial_duration_sec: float


class P300SpellerRequest(BaseModel):
    target_symbol: str = Field(default="C", min_length=1, max_length=1, description="Target symbol in 6x6 matrix")
    flash_repetitions: int = Field(default=6, ge=1, le=15, description="Number of row/column flash repetitions")
    stimulus_soa_ms: int = Field(default=175, ge=100, le=300, description="Stimulus Onset Asynchrony in ms")
    noise_level: float = Field(default=0.45, ge=0.05, le=2.0, description="Background EEG noise level")
    seed: int = Field(default=300, ge=1, le=999999, description="Deterministic ERP seed")

    @field_validator("target_symbol")
    @classmethod
    def validate_symbol(cls, value: str) -> str:
        upper = value.upper()
        valid = "ABCDEFGHIJKLMNOPQRSTUVWXYZ123456789_"
        if upper not in valid:
            raise ValueError(f"target_symbol must be one of {valid}")
        return upper


class ErpSample(BaseModel):
    time_ms: float
    target_uv: float
    nontarget_uv: float


class P300SpellerResponse(BaseModel):
    matrix: List[List[str]]
    target_symbol: str
    decoded_symbol: str
    target_row: int
    target_col: int
    decoded_row: int
    decoded_col: int
    is_correct: bool
    confidence: float
    peak_amplitude_uv: float
    peak_latency_ms: float
    snr_db: float
    flash_repetitions: int
    stimulus_soa_ms: int
    selection_time_sec: float
    speller_accuracy: float
    itr_bits_per_min: float
    row_scores: List[float]
    col_scores: List[float]
    erp_waveform: List[ErpSample]
    topography_pz_uv: float


class ExportBidsRequest(BaseModel):
    subject_id: str = Field(default="sub-01", pattern=r"^sub-[A-Za-z0-9]+$")
    session_id: str = Field(default="ses-01", pattern=r"^ses-[A-Za-z0-9]+$")
    task_name: ParadigmName = Field(default="motor_imagery")
    sampling_rate_hz: int = Field(default=256, ge=128, le=512)
    bandpass_low_hz: float = Field(default=0.5, ge=0.1, le=10.0)
    bandpass_high_hz: float = Field(default=45.0, ge=20.0, le=100.0)
    notch_hz: NotchFreq = Field(default=50)
    mental_state: MentalState = Field(default="left_hand")
    seed: int = Field(default=42, ge=1, le=999999)


class BidsChannelRow(BaseModel):
    name: str
    type: str
    units: str
    low_cutoff: float
    high_cutoff: float
    notch: int
    sampling_frequency: int
    impedance_kohm: float
    status: Literal["good", "bad"]


class BidsEventRow(BaseModel):
    onset_sec: float
    duration_sec: float
    trial_type: str
    value: int


class EdfPlusHeader(BaseModel):
    format_version: str
    patient_id: str
    recording_id: str
    num_signals: int
    sampling_rate_hz: int
    physical_dimension: str
    digital_min: int
    digital_max: int
    physical_min_uv: float
    physical_max_uv: float
    prefiltering: str


class ExportBidsResponse(BaseModel):
    bids_version: str
    dataset_name: str
    eeg_json_filename: str
    channels_tsv_filename: str
    events_tsv_filename: str
    eeg_sidecar: Dict[str, object]
    channels: List[BidsChannelRow]
    events: List[BidsEventRow]
    edf_plus_header: EdfPlusHeader
    good_channel_count: int
    bad_channel_count: int
    sha256_checksum: str


class ButterworthRequest(BaseModel):
    low_hz: float = Field(default=8.0, ge=0.2, le=20.0)
    high_hz: float = Field(default=30.0, ge=15.0, le=95.0)
    sampling_rate_hz: float = Field(default=256.0, ge=128.0, le=512.0)
    notch_hz: Optional[float] = Field(default=50.0)


class ButterworthPoint(BaseModel):
    freq_hz: float
    magnitude_linear: float
    single_pass_db: float
    zero_phase_db: float
    zero_phase_group_delay_samples: float


class ButterworthResponse(BaseModel):
    order: int
    sampling_rate_hz: float
    low_hz: float
    high_hz: float
    notch_hz: Optional[float]
    center_freq_hz: float
    center_gain_db: float
    cutoff_low_single_db: float
    cutoff_high_single_db: float
    cutoff_low_zero_phase_db: float
    cutoff_high_zero_phase_db: float
    notch_rejection_db: float
    response_curve: List[ButterworthPoint]


class KalmanCursorRequest(BaseModel):
    target_angle_deg: float = Field(default=45.0, ge=0.0, le=360.0)
    target_radius_mm: float = Field(default=80.0, ge=20.0, le=150.0)
    steps: int = Field(default=40, ge=10, le=120)
    dt_sec: float = Field(default=0.05, ge=0.01, le=0.2)
    noise_level: float = Field(default=0.35, ge=0.05, le=2.0)
    seed: int = Field(default=2026, ge=1, le=999999)


class KalmanTrajectoryStep(BaseModel):
    t_sec: float
    true_x: float
    true_y: float
    decoded_x: float
    decoded_y: float
    vx: float
    vy: float
    gain_vel: float


class KalmanCursorResponse(BaseModel):
    target_angle_deg: float
    target_x_mm: float
    target_y_mm: float
    steps: int
    dt_sec: float
    steady_state_gain_pos: float
    steady_state_gain_vel: float
    trace_covariance_p: float
    trajectory_mse_mm2: float
    raw_obs_mse_mm2: float
    mse_reduction_pct: float
    velocity_r2: float
    endpoint_error_mm: float
    target_acquired: bool
    trajectory: List[KalmanTrajectoryStep]


class SpikeSortingRequest(BaseModel):
    mental_state: MentalState = Field(default="left_hand")
    noise_level: float = Field(default=0.35, ge=0.05, le=2.0)
    thread_count: int = Field(default=64, ge=8, le=128)
    sites_per_thread: int = Field(default=16, ge=4, le=32)
    seed: int = Field(default=1024, ge=1, le=999999)


class SpikePcaPoint(BaseModel):
    pc1: float
    pc2: float


class SortedUnitTelemetry(BaseModel):
    unit_id: str
    cell_class: str
    peak_to_peak_uv: float
    trough_uv: float
    snr_db: float
    firing_rate_hz: float
    isi_violation_pct: float
    isolation_distance: float
    mean_waveform_uv: List[float]
    pca_points: List[SpikePcaPoint]


class SpikeSortingResponse(BaseModel):
    mental_state: MentalState
    sampling_rate_hz: int
    thread_count: int
    sites_per_thread: int
    total_sites: int
    active_yield_pct: float
    noise_sigma_mad_uv: float
    detection_threshold_uv: float
    mean_snr_db: float
    sorted_units_count: int
    population_accuracy: float
    population_itr_bits_per_min: float
    waveform_time_ms: List[float]
    units: List[SortedUnitTelemetry]
