"""Comprehensive pytest suite (64 tests) for Cortex Neuro BCI v3.0 FastAPI & DSP Engine."""

from __future__ import annotations

import math
from pathlib import Path

import pytest
import yaml
from fastapi.testclient import TestClient

from app.dsp_engine import (
    CLINICAL_8_LEADS,
    MONTAGE_64,
    MONTAGE_BY_NAME,
    MOTOR_CSP_CHANNELS,
    P300_MATRIX,
    _jacobi_eigen_symmetric,
    analyze_eeg,
    apply_eeg_filter_chain,
    compute_wolpaw_itr,
    decode_motor_imagery,
    export_bids_metadata,
    fft_radix2,
    integrate_bandpowers,
    mulberry32,
    run_p300_speller,
    welch_psd,
)
from app.main import app

client = TestClient(app)


# ============================================================================
# 1. 64-Channel 10-10 Montage Geometry & Determinism (10 tests)
# ============================================================================

def test_montage_has_exact_64_unique_channels():
    assert len(MONTAGE_64) == 64
    names = [e.name for e in MONTAGE_64]
    assert len(set(names)) == 64


def test_montage_lies_on_unit_head_sphere():
    for el in MONTAGE_64:
        r = math.sqrt(el.x * el.x + el.y * el.y + el.z * el.z)
        assert abs(r - 1.0) < 1e-4, f"{el.name} radius={r}"


def test_montage_cz_is_superior_vertex():
    cz = MONTAGE_BY_NAME["Cz"]
    assert abs(cz.x) < 1e-5
    assert abs(cz.y - 1.0) < 1e-5
    assert abs(cz.z) < 1e-5
    assert cz.hemisphere == "M"


def test_montage_c3_c4_bilateral_symmetry():
    c3 = MONTAGE_BY_NAME["C3"]
    c4 = MONTAGE_BY_NAME["C4"]
    assert c3.x < 0 and c4.x > 0
    assert abs(c3.x + c4.x) < 1e-5
    assert abs(c3.y - c4.y) < 1e-5
    assert abs(c3.z - c4.z) < 1e-5


def test_montage_covers_all_anatomical_lobes():
    lobes = {e.lobe for e in MONTAGE_64}
    assert {"Prefrontal", "Frontal", "Motor", "Parietal", "Occipital", "Temporal"}.issubset(lobes)


def test_clinical_8_leads_exist_in_montage():
    assert len(CLINICAL_8_LEADS) == 8
    for name in CLINICAL_8_LEADS:
        assert name in MONTAGE_BY_NAME


def test_motor_csp_channels_symmetric_left_right():
    assert len(MOTOR_CSP_CHANNELS) == 8
    left = [MONTAGE_BY_NAME[c] for c in MOTOR_CSP_CHANNELS if MONTAGE_BY_NAME[c].hemisphere == "L"]
    right = [MONTAGE_BY_NAME[c] for c in MOTOR_CSP_CHANNELS if MONTAGE_BY_NAME[c].hemisphere == "R"]
    assert len(left) == 4 and len(right) == 4


def test_mulberry32_deterministic_repeatability():
    r1 = mulberry32(42)
    r2 = mulberry32(42)
    seq1 = [r1() for _ in range(10)]
    seq2 = [r2() for _ in range(10)]
    assert seq1 == seq2
    assert all(0.0 <= v < 1.0 for v in seq1)


def test_mulberry32_distinct_seeds_diverge():
    r1 = mulberry32(42)
    r2 = mulberry32(43)
    assert [r1() for _ in range(5)] != [r2() for _ in range(5)]


def test_p300_matrix_is_6x6_unique_symbols():
    assert len(P300_MATRIX) == 6
    flat = [ch for row in P300_MATRIX for ch in row]
    assert len(flat) == 36
    assert len(set(flat)) == 36


# ============================================================================
# 2. DSP Filters, Radix-2 FFT & Welch PSD Verification (12 tests)
# ============================================================================

def test_biquad_notch_50hz_attenuates_mains_hum():
    fs = 256.0
    n = 512
    sig = [20.0 * math.sin(2.0 * math.pi * 50.0 * i / fs) for i in range(n)]
    filt = apply_eeg_filter_chain(sig, fs, 0.5, 45.0, 50.0)
    raw_rms = math.sqrt(sum(v * v for v in sig[64:448]) / 384)
    filt_rms = math.sqrt(sum(v * v for v in filt[64:448]) / 384)
    att_db = 20.0 * math.log10(raw_rms / max(filt_rms, 1e-9))
    assert att_db > 25.0


def test_biquad_notch_60hz_attenuates_us_mains_hum():
    fs = 256.0
    n = 512
    sig = [20.0 * math.sin(2.0 * math.pi * 60.0 * i / fs) for i in range(n)]
    filt = apply_eeg_filter_chain(sig, fs, 0.5, 80.0, 60.0)
    raw_rms = math.sqrt(sum(v * v for v in sig[64:448]) / 384)
    filt_rms = math.sqrt(sum(v * v for v in filt[64:448]) / 384)
    att_db = 20.0 * math.log10(raw_rms / max(filt_rms, 1e-9))
    assert att_db > 25.0


def test_biquad_bandpass_preserves_10hz_alpha():
    fs = 256.0
    n = 512
    sig = [15.0 * math.sin(2.0 * math.pi * 10.0 * i / fs) for i in range(n)]
    filt = apply_eeg_filter_chain(sig, fs, 0.5, 45.0, 50.0)
    # Interior window avoids edge transient
    raw_rms = math.sqrt(sum(v * v for v in sig[64:448]) / 384)
    filt_rms = math.sqrt(sum(v * v for v in filt[64:448]) / 384)
    ratio = filt_rms / raw_rms
    assert 0.85 <= ratio <= 1.05


def test_biquad_highpass_suppresses_dc_baseline_drift():
    fs = 256.0
    n = 512
    sig = [40.0 + 10.0 * math.sin(2.0 * math.pi * 10.0 * i / fs) for i in range(n)]
    filt = apply_eeg_filter_chain(sig, fs, 0.5, 45.0, 50.0)
    mean_abs = abs(sum(filt[64:448]) / 384)
    assert mean_abs < 2.5


def test_biquad_lowpass_attenuates_high_freq_emg():
    fs = 256.0
    n = 512
    sig = [15.0 * math.sin(2.0 * math.pi * 90.0 * i / fs) for i in range(n)]
    filt = apply_eeg_filter_chain(sig, fs, 0.5, 35.0, 50.0)
    raw_rms = math.sqrt(sum(v * v for v in sig[64:448]) / 384)
    filt_rms = math.sqrt(sum(v * v for v in filt[64:448]) / 384)
    assert filt_rms < 0.12 * raw_rms


def test_filtfilt_preserves_zero_phase_pulse_peak():
    fs = 256.0
    n = 512
    center = 256
    sig = [10.0 * math.exp(-((i - center) ** 2) / (2.0 * 12.0 * 12.0)) for i in range(n)]
    filt = apply_eeg_filter_chain(sig, fs, 0.5, 45.0, 50.0)
    peak_idx = max(range(n), key=lambda i: filt[i])
    assert abs(peak_idx - center) <= 1


def test_fft_radix2_recovers_pure_sine_bin():
    n = 256
    fs = 256.0
    freq = 12.0
    re_in = [math.cos(2.0 * math.pi * freq * i / fs) for i in range(n)]
    re_out, im_out = fft_radix2(re_in, [0.0] * n)
    mags = [math.hypot(r, im) for r, im in zip(re_out[: n // 2], im_out[: n // 2])]
    peak_bin = max(range(len(mags)), key=lambda k: mags[k])
    assert peak_bin == 12
    assert abs(mags[12] - 128.0) < 1e-6


def test_welch_psd_localizes_alpha_peak():
    fs = 256.0
    sig = [12.0 * math.sin(2.0 * math.pi * 10.0 * i / fs) for i in range(512)]
    freqs, psd = welch_psd(sig, fs, nperseg=256)
    peak_idx = max(range(len(psd)), key=lambda k: psd[k])
    assert abs(freqs[peak_idx] - 10.0) <= 1.0


def test_welch_psd_localizes_beta_and_gamma_peaks():
    fs = 256.0
    sig = [
        8.0 * math.sin(2.0 * math.pi * 22.0 * i / fs) + 8.0 * math.sin(2.0 * math.pi * 40.0 * i / fs)
        for i in range(512)
    ]
    freqs, psd = welch_psd(sig, fs, nperseg=256)
    bp = integrate_bandpowers(freqs, psd)
    assert bp["beta"] > 20.0
    assert bp["gamma"] > 20.0
    assert bp["alpha"] < 2.0


def test_bandpower_integration_all_five_bands_non_negative():
    res = analyze_eeg(mental_state="rest", seed=42)
    bp = res["global_bandpower_uv2"]
    assert set(bp.keys()) == {"delta", "theta", "alpha", "beta", "gamma"}
    assert all(v >= 0.0 for v in bp.values())


def test_relative_bandpowers_sum_to_100_percent():
    for state in ("rest", "left_hand", "right_hand", "p300_target", "focus_gamma"):
        res = analyze_eeg(mental_state=state, seed=42)
        total = sum(res["relative_bandpower_pct"].values())
        assert 99.8 <= total <= 100.2


def test_jacobi_eigensolver_orthonormal_and_accurate():
    mat = [
        [4.0, 1.0, 0.5, 0.0],
        [1.0, 3.0, 0.2, 0.1],
        [0.5, 0.2, 2.5, 0.4],
        [0.0, 0.1, 0.4, 1.5],
    ]
    evals, evecs = _jacobi_eigen_symmetric(mat)
    assert evals == sorted(evals, reverse=True)
    # Trace invariance: sum of eigenvalues == trace
    assert abs(sum(evals) - 11.0) < 1e-6
    # Column unit norms
    for c in range(4):
        norm = math.sqrt(sum(evecs[r][c] ** 2 for r in range(4)))
        assert abs(norm - 1.0) < 1e-6


# ============================================================================
# 3. 64-Channel EEG Synthesis & Cortical State Physics (10 tests)
# ============================================================================

def test_analyze_eeg_returns_64_channels_and_8_leads():
    res = analyze_eeg(mental_state="left_hand", seed=42)
    assert res["channel_count"] == 64
    assert len(res["channels"]) == 64
    assert len(res["waveform_leads"]) == 8
    assert len(res["waveform_time_ms"]) == len(res["waveform_leads"][0]["samples_uv"])


def test_analyze_eeg_rest_has_highest_occipital_alpha():
    rest = analyze_eeg(mental_state="rest", seed=42)
    gamma = analyze_eeg(mental_state="focus_gamma", seed=42)
    assert rest["global_bandpower_uv2"]["alpha"] > gamma["global_bandpower_uv2"]["alpha"]
    assert 8.0 <= rest["peak_alpha_freq_hz"] <= 13.0


def test_analyze_eeg_focus_gamma_elevates_gamma_power():
    rest = analyze_eeg(mental_state="rest", seed=42)
    gamma = analyze_eeg(mental_state="focus_gamma", seed=42)
    assert gamma["global_bandpower_uv2"]["gamma"] > rest["global_bandpower_uv2"]["gamma"] * 2.0


def test_analyze_eeg_left_hand_triggers_contralateral_c4_erd():
    res = analyze_eeg(mental_state="left_hand", seed=42)
    ch_map = {c["name"]: c for c in res["channels"]}
    assert ch_map["C4"]["erd_pct"] < -30.0
    assert ch_map["C3"]["erd_pct"] > 0.0


def test_analyze_eeg_right_hand_triggers_contralateral_c3_erd():
    res = analyze_eeg(mental_state="right_hand", seed=42)
    ch_map = {c["name"]: c for c in res["channels"]}
    assert ch_map["C3"]["erd_pct"] < -30.0
    assert ch_map["C4"]["erd_pct"] > 0.0


def test_analyze_eeg_p300_target_peaks_at_parietal_pz():
    res = analyze_eeg(mental_state="p300_target", seed=42)
    ch_map = {c["name"]: c for c in res["channels"]}
    assert ch_map["Pz"]["p300_uv"] > 10.0
    assert ch_map["Pz"]["p300_uv"] > ch_map["Fp1"]["p300_uv"] * 2.0


def test_analyze_eeg_filter_toggle_shows_notch_suppression():
    filtered = analyze_eeg(mental_state="left_hand", enable_filters=True, line_noise_uv=15.0, notch_hz=50, seed=42)
    unfiltered = analyze_eeg(mental_state="left_hand", enable_filters=False, line_noise_uv=15.0, notch_hz=50, seed=42)
    assert filtered["notch_attenuation_db"] > 20.0
    assert unfiltered["notch_attenuation_db"] == 0.0
    assert filtered["signal_quality_pct"] > unfiltered["signal_quality_pct"]


def test_analyze_eeg_60hz_notch_also_suppresses_60hz_hum():
    res = analyze_eeg(mental_state="rest", enable_filters=True, line_noise_uv=18.0, notch_hz=60, bandpass_high_hz=70.0, seed=42)
    assert res["notch_hz"] == 60
    assert res["notch_attenuation_db"] > 15.0


def test_analyze_eeg_neural_arcs_reference_valid_electrodes():
    for state in ("rest", "left_hand", "right_hand", "p300_target", "focus_gamma"):
        res = analyze_eeg(mental_state=state, seed=42)
        assert len(res["neural_arcs"]) >= 5
        for arc in res["neural_arcs"]:
            assert arc["source"] in MONTAGE_BY_NAME
            assert arc["target"] in MONTAGE_BY_NAME
            assert 0.0 < arc["strength"] <= 1.0


def test_analyze_eeg_is_strictly_deterministic():
    r1 = analyze_eeg(mental_state="right_hand", seed=77)
    r2 = analyze_eeg(mental_state="right_hand", seed=77)
    assert r1 == r2


# ============================================================================
# 4. Motor Imagery CSP Decoder & Wolpaw ITR (10 tests)
# ============================================================================

def test_csp_decodes_left_hand_correctly():
    res = decode_motor_imagery(intended_class="left_hand", noise_level=0.35, seed=108)
    assert res["predicted_class"] == "left_hand"
    assert res["is_correct"] is True
    assert res["c4_mu_erd_pct"] < -25.0
    assert res["laterality_index"] > 0.25


def test_csp_decodes_right_hand_correctly():
    res = decode_motor_imagery(intended_class="right_hand", noise_level=0.35, seed=108)
    assert res["predicted_class"] == "right_hand"
    assert res["is_correct"] is True
    assert res["c3_mu_erd_pct"] < -25.0
    assert res["laterality_index"] < -0.25


def test_csp_decodes_rest_state_correctly():
    res = decode_motor_imagery(intended_class="rest", noise_level=0.35, seed=108)
    assert res["predicted_class"] == "rest"
    assert res["is_correct"] is True
    assert abs(res["laterality_index"]) < 0.25


def test_csp_probabilities_sum_to_one():
    for cls in ("left_hand", "right_hand", "rest"):
        res = decode_motor_imagery(intended_class=cls, seed=108)
        p_sum = sum(res["probabilities"].values())
        assert abs(p_sum - 1.0) < 1e-3


def test_csp_returns_four_log_variance_features_and_eight_weights():
    res = decode_motor_imagery(intended_class="left_hand", seed=108)
    assert len(res["csp_log_variance"]) == 4
    assert len(res["csp_weights"]) == 8
    assert all(w["channel"] in MOTOR_CSP_CHANNELS for w in res["csp_weights"])


def test_csp_higher_noise_reduces_accuracy_and_itr():
    clean = decode_motor_imagery(intended_class="left_hand", noise_level=0.2, seed=108)
    noisy = decode_motor_imagery(intended_class="left_hand", noise_level=1.4, seed=108)
    assert clean["estimated_accuracy"] > noisy["estimated_accuracy"]
    assert clean["itr_bits_per_min"] > noisy["itr_bits_per_min"]


def test_wolpaw_itr_zero_at_chance_level():
    assert compute_wolpaw_itr(2, 0.5, 4.0) == 0.0
    assert compute_wolpaw_itr(3, 0.33, 4.0) == 0.0
    assert compute_wolpaw_itr(36, 1.0 / 36.0, 10.0) == 0.0


def test_wolpaw_itr_perfect_accuracy_matches_exact_log2():
    # N=2 -> 1 bit / 3s = 20 bits/min
    assert abs(compute_wolpaw_itr(2, 1.0, 3.0) - 20.0) < 0.01
    # N=4 -> 2 bits / 6s = 20 bits/min
    assert abs(compute_wolpaw_itr(4, 1.0, 6.0) - 20.0) < 0.01


def test_wolpaw_itr_monotonic_with_accuracy():
    i70 = compute_wolpaw_itr(3, 0.70, 4.0)
    i85 = compute_wolpaw_itr(3, 0.85, 4.0)
    i95 = compute_wolpaw_itr(3, 0.95, 4.0)
    assert 0.0 < i70 < i85 < i95


def test_csp_shorter_trial_increases_itr():
    fast = decode_motor_imagery(intended_class="left_hand", trial_duration_sec=2.0, seed=108)
    slow = decode_motor_imagery(intended_class="left_hand", trial_duration_sec=6.0, seed=108)
    assert fast["itr_bits_per_min"] > slow["itr_bits_per_min"] * 2.5


# ============================================================================
# 5. P300 Speller ERP Pipeline (-200ms..+800ms) (8 tests)
# ============================================================================

def test_p300_decodes_target_symbol_and_coordinates():
    for sym in ("A", "C", "M", "Z", "9", "_"):
        res = run_p300_speller(target_symbol=sym, flash_repetitions=6, noise_level=0.45, seed=300)
        assert res["decoded_symbol"] == sym
        assert res["is_correct"] is True
        assert res["matrix"][res["decoded_row"]][res["decoded_col"]] == sym


def test_p300_peak_latency_near_300ms():
    res = run_p300_speller(target_symbol="C", flash_repetitions=8, noise_level=0.35, seed=300)
    assert 265.0 <= res["peak_latency_ms"] <= 345.0
    assert res["peak_amplitude_uv"] > 8.0


def test_p300_waveform_spans_minus200_to_plus800ms():
    res = run_p300_speller(target_symbol="C", flash_repetitions=6, seed=300)
    wf = res["erp_waveform"]
    assert len(wf) == 128
    assert wf[0]["time_ms"] == -200.0
    assert wf[-1]["time_ms"] > 780.0


def test_p300_target_exceeds_nontarget_at_300ms():
    res = run_p300_speller(target_symbol="K", flash_repetitions=6, noise_level=0.4, seed=300)
    around_300 = [pt for pt in res["erp_waveform"] if 280.0 <= pt["time_ms"] <= 320.0]
    mean_t = sum(pt["target_uv"] for pt in around_300) / len(around_300)
    mean_nt = sum(pt["nontarget_uv"] for pt in around_300) / len(around_300)
    assert mean_t > mean_nt + 6.0


def test_p300_more_flash_repetitions_improve_snr_and_accuracy():
    low_rep = run_p300_speller(target_symbol="C", flash_repetitions=2, noise_level=0.6, seed=300)
    high_rep = run_p300_speller(target_symbol="C", flash_repetitions=12, noise_level=0.6, seed=300)
    assert high_rep["speller_accuracy"] > low_rep["speller_accuracy"]
    assert high_rep["selection_time_sec"] > low_rep["selection_time_sec"]


def test_p300_scores_have_length_6_and_positive_itr():
    res = run_p300_speller(target_symbol="E", flash_repetitions=5, stimulus_soa_ms=150, seed=300)
    assert len(res["row_scores"]) == 6
    assert len(res["col_scores"]) == 6
    assert res["itr_bits_per_min"] > 10.0


def test_p300_snr_db_positive_under_clinical_conditions():
    res = run_p300_speller(target_symbol="P", flash_repetitions=6, noise_level=0.4, seed=300)
    assert res["snr_db"] > 8.0


def test_p300_deterministic_replay():
    r1 = run_p300_speller(target_symbol="T", flash_repetitions=7, seed=555)
    r2 = run_p300_speller(target_symbol="T", flash_repetitions=7, seed=555)
    assert r1 == r2


# ============================================================================
# 6. BIDS v1.9.0 / EDF+ Metadata Export & FastAPI REST Endpoints (14 tests)
# ============================================================================

def test_bids_export_contains_64_channels_and_valid_checksum():
    res = export_bids_metadata(subject_id="sub-07", session_id="ses-02", task_name="motor_imagery", seed=42)
    assert res["bids_version"] == "1.9.0"
    assert res["eeg_json_filename"] == "sub-07_ses-02_task-motor_imagery_eeg.json"
    assert res["channels_tsv_filename"] == "sub-07_ses-02_task-motor_imagery_channels.tsv"
    assert res["events_tsv_filename"] == "sub-07_ses-02_task-motor_imagery_events.tsv"
    assert len(res["channels"]) == 64
    assert res["good_channel_count"] + res["bad_channel_count"] == 64
    assert len(res["sha256_checksum"]) == 64


def test_bids_export_edf_plus_header_fields():
    res = export_bids_metadata(bandpass_low_hz=1.0, bandpass_high_hz=40.0, notch_hz=60)
    hdr = res["edf_plus_header"]
    assert hdr["num_signals"] == 64
    assert hdr["physical_dimension"] == "uV"
    assert "N:60Hz" in hdr["prefiltering"]


def test_api_health_endpoint_200_and_security_headers():
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "healthy"
    assert body["channel_count"] == 64
    assert body["sampling_rate_hz"] == 256
    assert resp.headers["x-content-type-options"] == "nosniff"
    assert resp.headers["x-frame-options"] == "DENY"


def test_api_analyze_eeg_endpoint_success():
    resp = client.post(
        "/api/v1/analyze-eeg",
        json={
            "mental_state": "left_hand",
            "sampling_rate_hz": 256,
            "duration_sec": 2.0,
            "bandpass_low_hz": 0.5,
            "bandpass_high_hz": 45.0,
            "notch_hz": 50,
            "enable_filters": True,
            "noise_level": 0.35,
            "line_noise_uv": 12.0,
            "seed": 42,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["channel_count"] == 64
    assert len(body["waveform_leads"]) == 8
    assert body["notch_attenuation_db"] > 15.0


def test_api_analyze_eeg_rejects_invalid_bandpass_order():
    resp = client.post(
        "/api/v1/analyze-eeg",
        json={"bandpass_low_hz": 10.0, "bandpass_high_hz": 12.0},
    )
    assert resp.status_code == 422


def test_api_analyze_eeg_rejects_invalid_notch_frequency():
    resp = client.post("/api/v1/analyze-eeg", json={"notch_hz": 55})
    assert resp.status_code == 422


def test_api_decode_motor_imagery_endpoint_left_and_right():
    for cls in ("left_hand", "right_hand", "rest"):
        resp = client.post(
            "/api/v1/decode-motor-imagery",
            json={"intended_class": cls, "trial_duration_sec": 4.0, "noise_level": 0.35, "seed": 108},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["predicted_class"] == cls
        assert body["itr_bits_per_min"] > 0.0


def test_api_decode_motor_imagery_rejects_invalid_class():
    resp = client.post("/api/v1/decode-motor-imagery", json={"intended_class": "tongue"})
    assert resp.status_code == 422


def test_api_p300_speller_endpoint_success():
    resp = client.post(
        "/api/v1/p300-speller",
        json={"target_symbol": "m", "flash_repetitions": 6, "stimulus_soa_ms": 175, "noise_level": 0.45, "seed": 300},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["target_symbol"] == "M"
    assert body["decoded_symbol"] == "M"
    assert body["is_correct"] is True


def test_api_p300_speller_rejects_invalid_symbol():
    resp = client.post("/api/v1/p300-speller", json={"target_symbol": "$"})
    assert resp.status_code == 422


def test_api_export_bids_endpoint_success():
    resp = client.post(
        "/api/v1/export-bids",
        json={
            "subject_id": "sub-01",
            "session_id": "ses-01",
            "task_name": "p300_speller",
            "notch_hz": 60,
            "mental_state": "p300_target",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["bids_version"] == "1.9.0"
    assert len(body["channels"]) == 64
    assert body["eeg_sidecar"]["PowerLineFrequency"] == 60


def test_api_export_bids_rejects_malformed_subject_id():
    resp = client.post("/api/v1/export-bids", json={"subject_id": "patient_01"})
    assert resp.status_code == 422


def test_openapi_yaml_spec_valid_310_and_all_five_paths():
    root = Path(__file__).resolve().parents[3]
    spec_path = root / "openapi" / "openapi.yaml"
    if not spec_path.exists():
        pytest.skip("openapi/openapi.yaml created in next step")
    doc = yaml.safe_load(spec_path.read_text(encoding="utf-8"))
    assert doc["openapi"] == "3.1.0"
    paths = set(doc["paths"].keys())
    expected = {
        "/api/v1/health",
        "/api/v1/analyze-eeg",
        "/api/v1/decode-motor-imagery",
        "/api/v1/p300-speller",
        "/api/v1/export-bids",
    }
    assert expected.issubset(paths)


def test_docker_compose_yaml_valid():
    root = Path(__file__).resolve().parents[3]
    dc_path = root / "docker-compose.yml"
    if not dc_path.exists():
        pytest.skip("docker-compose.yml created in next step")
    doc = yaml.safe_load(dc_path.read_text(encoding="utf-8"))
    assert "services" in doc
    assert "neuro-dsp-python" in doc["services"]
