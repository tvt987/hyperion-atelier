"""Deterministic 64-Channel EEG Neural DSP Engine (Cortex Neuro BCI v3.0).

Implements:
- International 10-10 / 10-20 64-electrode spherical scalp montage
- Deterministic Mulberry32 PRNG + Box-Muller Gaussian synthesis
- Zero-phase forward-backward RBJ biquad bandpass (0.5-45 Hz) & 50/60 Hz notch cascade
- Radix-2 Cooley-Tukey FFT with Hann-windowed Welch PSD & 5-band decomposition
- Ramoser (2000) Common Spatial Patterns (CSP) with 8x8 Jacobi eigensolver & Wolpaw ITR
- Farwell-Donchin 6x6 P300 oddball ERP epoch averaging (-200ms..+800ms) & symbol decoder
- BIDS v1.9.0 / EDF+ metadata & SHA-256 checksum exporter
"""

from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass
from typing import Dict, List, Sequence, Tuple

TWO_PI = 2.0 * math.pi


@dataclass(frozen=True)
class ElectrodeSpec:
    index: int
    name: str
    lobe: str
    hemisphere: str  # "L", "M", "R"
    az_deg: float
    el_deg: float
    x: float
    y: float
    z: float


# 64 standardized International 10-10 / 10-20 EEG channels:
# (name, lobe, hemisphere, azimuth_deg [0=anterior, +90=right, -90=left, 180=posterior], elevation_deg [90=Cz vertex])
_RAW_MONTAGE_64: Tuple[Tuple[str, str, str, float, float], ...] = (
    # Prefrontal (3)
    ("Fp1", "Prefrontal", "L", -18.0, 12.0),
    ("Fpz", "Prefrontal", "M", 0.0, 12.0),
    ("Fp2", "Prefrontal", "R", 18.0, 12.0),
    # Anterior Frontal (5)
    ("AF7", "Prefrontal", "L", -36.0, 14.0),
    ("AF3", "Prefrontal", "L", -24.0, 30.0),
    ("AFz", "Prefrontal", "M", 0.0, 31.0),
    ("AF4", "Prefrontal", "R", 24.0, 30.0),
    ("AF8", "Prefrontal", "R", 36.0, 14.0),
    # Frontal (9)
    ("F7", "Frontal", "L", -54.0, 12.0),
    ("F5", "Frontal", "L", -46.0, 31.0),
    ("F3", "Frontal", "L", -36.0, 46.0),
    ("F1", "Frontal", "L", -20.0, 52.0),
    ("Fz", "Frontal", "M", 0.0, 54.0),
    ("F2", "Frontal", "R", 20.0, 52.0),
    ("F4", "Frontal", "R", 36.0, 46.0),
    ("F6", "Frontal", "R", 46.0, 31.0),
    ("F8", "Frontal", "R", 54.0, 12.0),
    # Frontocentral / Premotor (9)
    ("FT7", "Temporal", "L", -72.0, 12.0),
    ("FC5", "Motor", "L", -68.0, 32.0),
    ("FC3", "Motor", "L", -60.0, 52.0),
    ("FC1", "Motor", "L", -40.0, 68.0),
    ("FCz", "Motor", "M", 0.0, 72.0),
    ("FC2", "Motor", "R", 40.0, 68.0),
    ("FC4", "Motor", "R", 60.0, 52.0),
    ("FC6", "Motor", "R", 68.0, 32.0),
    ("FT8", "Temporal", "R", 72.0, 12.0),
    # Central / Primary Motor Strip + Temporal (9)
    ("T7", "Temporal", "L", -90.0, 12.0),
    ("C5", "Motor", "L", -90.0, 32.0),
    ("C3", "Motor", "L", -90.0, 52.0),
    ("C1", "Motor", "L", -90.0, 72.0),
    ("Cz", "Motor", "M", 0.0, 90.0),
    ("C2", "Motor", "R", 90.0, 72.0),
    ("C4", "Motor", "R", 90.0, 52.0),
    ("C6", "Motor", "R", 90.0, 32.0),
    ("T8", "Temporal", "R", 90.0, 12.0),
    # Centroparietal / Sensorimotor (9)
    ("TP7", "Temporal", "L", -108.0, 12.0),
    ("CP5", "Motor", "L", -112.0, 32.0),
    ("CP3", "Motor", "L", -120.0, 52.0),
    ("CP1", "Parietal", "L", -140.0, 68.0),
    ("CPz", "Parietal", "M", 180.0, 72.0),
    ("CP2", "Parietal", "R", 140.0, 68.0),
    ("CP4", "Motor", "R", 120.0, 52.0),
    ("CP6", "Motor", "R", 112.0, 32.0),
    ("TP8", "Temporal", "R", 108.0, 12.0),
    # Parietal / P300 Hub (9)
    ("P7", "Parietal", "L", -126.0, 12.0),
    ("P5", "Parietal", "L", -134.0, 31.0),
    ("P3", "Parietal", "L", -144.0, 46.0),
    ("P1", "Parietal", "L", -160.0, 52.0),
    ("Pz", "Parietal", "M", 180.0, 54.0),
    ("P2", "Parietal", "R", 160.0, 52.0),
    ("P4", "Parietal", "R", 144.0, 46.0),
    ("P6", "Parietal", "R", 134.0, 31.0),
    ("P8", "Parietal", "R", 126.0, 12.0),
    # Parieto-Occipital (5)
    ("PO7", "Occipital", "L", -144.0, 14.0),
    ("PO3", "Occipital", "L", -156.0, 30.0),
    ("POz", "Occipital", "M", 180.0, 31.0),
    ("PO4", "Occipital", "R", 156.0, 30.0),
    ("PO8", "Occipital", "R", 144.0, 14.0),
    # Occipital (3)
    ("O1", "Occipital", "L", -162.0, 12.0),
    ("Oz", "Occipital", "M", 180.0, 12.0),
    ("O2", "Occipital", "R", 162.0, 12.0),
    # Inion & Anterior Temporal (3)
    ("Iz", "Occipital", "M", 180.0, -4.0),
    ("FT9", "Temporal", "L", -68.0, -4.0),
    ("FT10", "Temporal", "R", 68.0, -4.0),
)


def _build_montage() -> Tuple[ElectrodeSpec, ...]:
    specs: List[ElectrodeSpec] = []
    for idx, (name, lobe, hemi, az_deg, el_deg) in enumerate(_RAW_MONTAGE_64):
        az = math.radians(az_deg)
        el = math.radians(el_deg)
        r_h = math.cos(el)
        x = round(r_h * math.sin(az), 5)
        y = round(math.sin(el), 5)
        z = round(r_h * math.cos(az), 5)
        specs.append(ElectrodeSpec(idx, name, lobe, hemi, az_deg, el_deg, x, y, z))
    return tuple(specs)


MONTAGE_64: Tuple[ElectrodeSpec, ...] = _build_montage()
MONTAGE_BY_NAME: Dict[str, ElectrodeSpec] = {e.name: e for e in MONTAGE_64}

CLINICAL_8_LEADS: Tuple[str, ...] = ("Fp1", "Fp2", "C3", "Cz", "C4", "P3", "Pz", "O1")
MOTOR_CSP_CHANNELS: Tuple[str, ...] = ("FC3", "FC4", "C5", "C3", "C4", "C6", "CP3", "CP4")

P300_MATRIX: Tuple[Tuple[str, ...], ...] = (
    ("A", "B", "C", "D", "E", "F"),
    ("G", "H", "I", "J", "K", "L"),
    ("M", "N", "O", "P", "Q", "R"),
    ("S", "T", "U", "V", "W", "X"),
    ("Y", "Z", "1", "2", "3", "4"),
    ("5", "6", "7", "8", "9", "_"),
)


def mulberry32(seed: int):
    """Exact 32-bit unsigned Mulberry32 PRNG matching TypeScript Math.imul parity."""
    state = seed & 0xFFFFFFFF

    def next_float() -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & 0xFFFFFFFF
        t = state
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        u = ((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF
        t = (t ^ ((t + u) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0

    return next_float


def gaussian_sample(rng) -> float:
    u1 = max(rng(), 1e-12)
    u2 = rng()
    return math.sqrt(-2.0 * math.log(u1)) * math.cos(TWO_PI * u2)


def _biquad_coeffs(filter_type: str, freq_hz: float, fs: float, q: float) -> Tuple[float, float, float, float, float]:
    """Robert Bristow-Johnson biquad filter coefficients (b0, b1, b2, a1, a2) normalized by a0."""
    clamped_f = max(0.05, min(freq_hz, 0.48 * fs))
    w0 = TWO_PI * clamped_f / fs
    cos_w0 = math.cos(w0)
    sin_w0 = math.sin(w0)
    alpha = sin_w0 / (2.0 * q)

    if filter_type == "highpass":
        b0 = (1.0 + cos_w0) * 0.5
        b1 = -(1.0 + cos_w0)
        b2 = (1.0 + cos_w0) * 0.5
        a0 = 1.0 + alpha
        a1 = -2.0 * cos_w0
        a2 = 1.0 - alpha
    elif filter_type == "lowpass":
        b0 = (1.0 - cos_w0) * 0.5
        b1 = 1.0 - cos_w0
        b2 = (1.0 - cos_w0) * 0.5
        a0 = 1.0 + alpha
        a1 = -2.0 * cos_w0
        a2 = 1.0 - alpha
    elif filter_type == "notch":
        b0 = 1.0
        b1 = -2.0 * cos_w0
        b2 = 1.0
        a0 = 1.0 + alpha
        a1 = -2.0 * cos_w0
        a2 = 1.0 - alpha
    else:
        raise ValueError(f"Unsupported biquad type: {filter_type}")

    return (b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0)


def _apply_biquad_df2(samples: Sequence[float], coeffs: Tuple[float, float, float, float, float]) -> List[float]:
    b0, b1, b2, a1, a2 = coeffs
    # Exact DC steady-state initialization (Likhterov-Kopeika / scipy lfilter_zi)
    denom = 1.0 + a1 + a2
    g_dc = (b0 + b1 + b2) / denom if abs(denom) > 1e-12 else 0.0
    x0 = samples[0] if samples else 0.0
    z2 = (b2 - a2 * g_dc) * x0
    z1 = (b1 - a1 * g_dc) * x0 + z2
    out: List[float] = [0.0] * len(samples)
    for i, x in enumerate(samples):
        y = b0 * x + z1
        z1 = b1 * x - a1 * y + z2
        z2 = b2 * x - a2 * y
        out[i] = y
    return out


def filtfilt_biquad(samples: Sequence[float], coeffs: Tuple[float, float, float, float, float]) -> List[float]:
    """Zero-phase forward-backward biquad filter with mirror-reflection edge padding."""
    n = len(samples)
    if n < 4:
        return list(samples)
    pad = min(48, n - 1)
    left_pad = [samples[pad - i] for i in range(pad)]
    right_pad = [samples[n - 2 - i] for i in range(pad)]
    padded = left_pad + list(samples) + right_pad
    fwd = _apply_biquad_df2(padded, coeffs)
    rev = _apply_biquad_df2(fwd[::-1], coeffs)[::-1]
    return rev[pad : pad + n]


def apply_eeg_filter_chain(
    samples: Sequence[float],
    fs: float,
    low_hz: float = 0.5,
    high_hz: float = 45.0,
    notch_hz: float = 50.0,
) -> List[float]:
    """Apply zero-phase mains notch, low-pass anti-EMG, and high-pass drift-removal cascade."""
    nt = _biquad_coeffs("notch", notch_hz, fs, 6.0)
    lp = _biquad_coeffs("lowpass", high_hz, fs, 0.7071067811865476)
    hp = _biquad_coeffs("highpass", low_hz, fs, 0.7071067811865476)
    y = filtfilt_biquad(samples, nt)
    y = filtfilt_biquad(y, lp)
    y = filtfilt_biquad(y, hp)
    return y


def fft_radix2(real: List[float], imag: List[float]) -> Tuple[List[float], List[float]]:
    """In-place iterative Cooley-Tukey radix-2 FFT (power-of-2 length)."""
    n = len(real)
    re = list(real)
    im = list(imag)

    # Bit-reversal permutation
    j = 0
    for i in range(1, n):
        bit = n >> 1
        while j & bit:
            j ^= bit
            bit >>= 1
        j ^= bit
        if i < j:
            re[i], re[j] = re[j], re[i]
            im[i], im[j] = im[j], im[i]

    length = 2
    while length <= n:
        half = length >> 1
        angle = -TWO_PI / length
        w_len_re = math.cos(angle)
        w_len_im = math.sin(angle)
        for start in range(0, n, length):
            w_re = 1.0
            w_im = 0.0
            for k in range(half):
                u_re = re[start + k]
                u_im = im[start + k]
                v_re = re[start + k + half] * w_re - im[start + k + half] * w_im
                v_im = re[start + k + half] * w_im + im[start + k + half] * w_re
                re[start + k] = u_re + v_re
                im[start + k] = u_im + v_im
                re[start + k + half] = u_re - v_re
                im[start + k + half] = u_im - v_im
                nxt_re = w_re * w_len_re - w_im * w_len_im
                nxt_im = w_re * w_len_im + w_im * w_len_re
                w_re = nxt_re
                w_im = nxt_im
        length <<= 1

    return re, im


def welch_psd(samples: Sequence[float], fs: float, nperseg: int = 256) -> Tuple[List[float], List[float]]:
    """Compute single-sided Hann-windowed Welch Power Spectral Density (uV^2/Hz)."""
    n = len(samples)
    hop = nperseg // 2
    hann = [0.5 * (1.0 - math.cos(TWO_PI * i / (nperseg - 1))) for i in range(nperseg)]
    win_norm = sum(w * w for w in hann)
    half_bins = nperseg // 2 + 1
    accum = [0.0] * half_bins

    starts = list(range(0, max(1, n - nperseg + 1), hop))
    if not starts:
        starts = [0]

    for start in starts:
        seg = [0.0] * nperseg
        seg_len = min(nperseg, n - start)
        mean_val = sum(samples[start : start + seg_len]) / max(1, seg_len)
        for i in range(seg_len):
            seg[i] = (samples[start + i] - mean_val) * hann[i]
        re, im = fft_radix2(seg, [0.0] * nperseg)
        for k in range(half_bins):
            mag2 = re[k] * re[k] + im[k] * im[k]
            scale = 1.0 if (k == 0 or k == half_bins - 1) else 2.0
            accum[k] += (scale * mag2) / (fs * win_norm)

    num_segs = float(len(starts))
    df = fs / nperseg
    freqs = [round(k * df, 4) for k in range(half_bins)]
    psd = [accum[k] / num_segs for k in range(half_bins)]
    return freqs, psd


def integrate_bandpowers(freqs: Sequence[float], psd: Sequence[float]) -> Dict[str, float]:
    """Integrate Welch PSD into clinical EEG bands (uV^2)."""
    df = freqs[1] - freqs[0] if len(freqs) > 1 else 1.0
    bands = {"delta": 0.0, "theta": 0.0, "alpha": 0.0, "beta": 0.0, "gamma": 0.0}
    for f, p in zip(freqs, psd):
        if 0.5 <= f < 4.0:
            bands["delta"] += p * df
        elif 4.0 <= f < 8.0:
            bands["theta"] += p * df
        elif 8.0 <= f < 13.0:
            bands["alpha"] += p * df
        elif 13.0 <= f < 30.0:
            bands["beta"] += p * df
        elif 30.0 <= f <= 80.0:
            bands["gamma"] += p * df
    return {k: round(v, 4) for k, v in bands.items()}


def _spatial_gain(el: ElectrodeSpec, cx: float, cy: float, cz: float, sigma: float = 0.48) -> float:
    dx = el.x - cx
    dy = el.y - cy
    dz = el.z - cz
    dist2 = dx * dx + dy * dy + dz * dz
    return math.exp(-dist2 / (2.0 * sigma * sigma))


def _synthesize_channel_signal(
    el: ElectrodeSpec,
    mental_state: str,
    fs: int,
    n_samples: int,
    noise_level: float,
    line_noise_uv: float,
    notch_hz: int,
    seed: int,
) -> Tuple[List[float], float, float]:
    """Generate physiologically accurate synthetic EEG trace for one 10-10 electrode.

    Returns (raw_samples_uv, expected_erd_pct, expected_p300_uv).
    """
    rng = mulberry32((seed * 1009 + el.index * 7919 + 17) & 0xFFFFFFFF)

    # Spatial proximity kernels to canonical cortical hubs
    w_occipital = _spatial_gain(el, 0.0, 0.22, -0.96, 0.52)
    w_frontal = _spatial_gain(el, 0.0, 0.45, 0.85, 0.58)
    w_left_motor = _spatial_gain(el, -0.62, 0.78, 0.0, 0.34)   # C3 hub (controls right hand)
    w_right_motor = _spatial_gain(el, 0.62, 0.78, 0.0, 0.34)   # C4 hub (controls left hand)
    w_parietal = _spatial_gain(el, 0.0, 0.81, -0.58, 0.48)     # Pz/CPz hub (P300 dipole)

    # Baseline rhythmic amplitudes (uV)
    delta_amp = 4.5 + 4.8 * w_frontal
    theta_amp = 3.8 + 5.2 * w_frontal
    alpha_occ_amp = 6.0 + 13.5 * w_occipital
    mu_left_amp = 9.5 * w_left_motor
    mu_right_amp = 9.5 * w_right_motor
    beta_left_amp = 5.4 * w_left_motor + 2.1
    beta_right_amp = 5.4 * w_right_motor + 2.1
    gamma_amp = 1.8 + 1.4 * w_frontal

    erd_pct = 0.0
    p300_amp = 0.0

    if mental_state == "rest":
        alpha_occ_amp *= 1.38
        mu_left_amp *= 1.12
        mu_right_amp *= 1.12
        erd_pct = 4.0 * (w_left_motor + w_right_motor)
    elif mental_state == "left_hand":
        # Contralateral Right motor cortex (C4) desynchronizes strongly (ERD < 0)
        # Ipsilateral Left motor cortex (C3) exhibits mild ERS (> 0)
        mu_right_amp *= 0.44
        beta_right_amp *= 0.52
        mu_left_amp *= 1.16
        beta_left_amp *= 1.10
        alpha_occ_amp *= 0.82
        erd_pct = -54.0 * w_right_motor + 15.0 * w_left_motor
    elif mental_state == "right_hand":
        # Contralateral Left motor cortex (C3) desynchronizes strongly (ERD < 0)
        mu_left_amp *= 0.44
        beta_left_amp *= 0.52
        mu_right_amp *= 1.16
        beta_right_amp *= 1.10
        alpha_occ_amp *= 0.82
        erd_pct = -54.0 * w_left_motor + 15.0 * w_right_motor
    elif mental_state == "p300_target":
        alpha_occ_amp *= 0.78
        theta_amp *= 1.25
        p300_amp = 14.2 * w_parietal
        erd_pct = -16.0 * w_parietal
    elif mental_state == "focus_gamma":
        alpha_occ_amp *= 0.62
        beta_left_amp *= 1.32
        beta_right_amp *= 1.32
        gamma_amp = 6.2 + 5.8 * (0.5 * w_frontal + 0.5 * w_parietal)
        erd_pct = -24.0 * (0.5 * w_left_motor + 0.5 * w_right_motor)

    # Deterministic per-channel phase offsets
    ph_delta = rng() * TWO_PI
    ph_theta = rng() * TWO_PI
    ph_alpha = rng() * TWO_PI
    ph_mu_l = rng() * TWO_PI
    ph_mu_r = rng() * TWO_PI
    ph_beta_l = rng() * TWO_PI
    ph_beta_r = rng() * TWO_PI
    ph_gamma = rng() * TWO_PI
    ph_line = rng() * TWO_PI
    drift_amp = 14.0 * (0.4 + 0.6 * rng())

    samples: List[float] = [0.0] * n_samples
    inv_fs = 1.0 / fs
    pink_state = 0.0

    for i in range(n_samples):
        t = i * inv_fs
        # Low-frequency electrode DC drift (0.14 Hz) removed by 0.5 Hz high-pass
        drift = drift_amp * math.sin(TWO_PI * 0.14 * t + ph_delta)
        sig = (
            delta_amp * math.sin(TWO_PI * 2.0 * t + ph_delta)
            + theta_amp * math.sin(TWO_PI * 6.0 * t + ph_theta)
            + alpha_occ_amp * math.sin(TWO_PI * 9.0 * t + ph_alpha)
            + mu_left_amp * math.sin(TWO_PI * 12.0 * t + ph_mu_l)
            + mu_right_amp * math.sin(TWO_PI * 12.0 * t + ph_mu_r)
            + beta_left_amp * math.sin(TWO_PI * 19.0 * t + ph_beta_l)
            + beta_right_amp * math.sin(TWO_PI * 24.0 * t + ph_beta_r)
            + gamma_amp * math.sin(TWO_PI * 40.0 * t + ph_gamma)
        )
        # Optional P300 evoked dipole wave repeating at t=0.5s & t=1.5s (+300ms post-cue)
        if p300_amp > 0.1:
            dt1 = t - 0.50
            dt2 = t - 1.50
            sig += p300_amp * (
                math.exp(-(dt1 * dt1) / (2.0 * 0.048 * 0.048))
                + math.exp(-(dt2 * dt2) / (2.0 * 0.048 * 0.048))
            )

        # Mains hum interference (50 Hz or 60 Hz) removed by Notch filter
        mains = line_noise_uv * math.sin(TWO_PI * notch_hz * t + ph_line)

        # Colored 1/f + white sensor noise
        wn = gaussian_sample(rng)
        pink_state = 0.85 * pink_state + 0.15 * wn
        noise = noise_level * (4.2 * pink_state + 2.4 * wn)

        samples[i] = drift + sig + mains + noise

    return samples, round(erd_pct, 2), round(p300_amp, 2)


def _channel_impedance_kohm(el: ElectrodeSpec, seed: int) -> float:
    rng = mulberry32((seed * 3571 + el.index * 131 + 91) & 0xFFFFFFFF)
    # Typical clinical Ag/AgCl wet-gel cap impedance 2.8 - 11.5 kOhm; occasional fringe channel ~14-18 kOhm
    base = 3.2 + 5.8 * rng()
    if el.name in ("FT9", "FT10", "Iz"):
        base += 4.2
    return round(base, 2)


def _compute_neural_arcs(mental_state: str) -> List[Dict[str, object]]:
    if mental_state == "left_hand":
        return [
            {"source": "C4", "target": "FC4", "strength": 0.94, "band": "mu"},
            {"source": "C4", "target": "CP4", "strength": 0.89, "band": "beta"},
            {"source": "C4", "target": "Cz", "strength": 0.82, "band": "mu"},
            {"source": "C4", "target": "C3", "strength": 0.76, "band": "beta"},
            {"source": "FC4", "target": "FCz", "strength": 0.71, "band": "mu"},
            {"source": "CP4", "target": "Pz", "strength": 0.64, "band": "beta"},
        ]
    if mental_state == "right_hand":
        return [
            {"source": "C3", "target": "FC3", "strength": 0.94, "band": "mu"},
            {"source": "C3", "target": "CP3", "strength": 0.89, "band": "beta"},
            {"source": "C3", "target": "Cz", "strength": 0.82, "band": "mu"},
            {"source": "C3", "target": "C4", "strength": 0.76, "band": "beta"},
            {"source": "FC3", "target": "FCz", "strength": 0.71, "band": "mu"},
            {"source": "CP3", "target": "Pz", "strength": 0.64, "band": "beta"},
        ]
    if mental_state == "p300_target":
        return [
            {"source": "Pz", "target": "CPz", "strength": 0.96, "band": "p300"},
            {"source": "Pz", "target": "P3", "strength": 0.88, "band": "p300"},
            {"source": "Pz", "target": "P4", "strength": 0.88, "band": "p300"},
            {"source": "CPz", "target": "Cz", "strength": 0.84, "band": "p300"},
            {"source": "Cz", "target": "Fz", "strength": 0.75, "band": "p300"},
            {"source": "Oz", "target": "Pz", "strength": 0.79, "band": "p300"},
        ]
    if mental_state == "focus_gamma":
        return [
            {"source": "Fz", "target": "F3", "strength": 0.91, "band": "gamma"},
            {"source": "Fz", "target": "F4", "strength": 0.91, "band": "gamma"},
            {"source": "F3", "target": "P3", "strength": 0.84, "band": "gamma"},
            {"source": "F4", "target": "P4", "strength": 0.84, "band": "gamma"},
            {"source": "FCz", "target": "Pz", "strength": 0.78, "band": "beta"},
        ]
    # Resting state occipital alpha coherence
    return [
        {"source": "Oz", "target": "O1", "strength": 0.90, "band": "mu"},
        {"source": "Oz", "target": "O2", "strength": 0.90, "band": "mu"},
        {"source": "POz", "target": "Pz", "strength": 0.76, "band": "mu"},
        {"source": "O1", "target": "PO3", "strength": 0.72, "band": "mu"},
        {"source": "O2", "target": "PO4", "strength": 0.72, "band": "mu"},
    ]


def analyze_eeg(
    mental_state: str = "left_hand",
    sampling_rate_hz: int = 256,
    duration_sec: float = 2.0,
    bandpass_low_hz: float = 0.5,
    bandpass_high_hz: float = 45.0,
    notch_hz: int = 50,
    enable_filters: bool = True,
    noise_level: float = 0.35,
    line_noise_uv: float = 12.0,
    seed: int = 42,
) -> Dict[str, object]:
    """Run full 64-channel EEG DSP pipeline (filtering, Welch PSD, topography & 8-lead strip)."""
    n_samples = int(round(sampling_rate_hz * duration_sec))
    nperseg = 256 if sampling_rate_hz >= 256 else 128

    channels_out: List[Dict[str, object]] = []
    waveform_leads: List[Dict[str, object]] = []
    global_psd_filt: List[float] = []
    global_psd_raw: List[float] = []
    freqs_ref: List[float] = []

    raw_signals_8: Dict[str, List[float]] = {}
    filt_signals_8: Dict[str, List[float]] = {}

    for el in MONTAGE_64:
        raw, erd_pct, p300_uv = _synthesize_channel_signal(
            el=el,
            mental_state=mental_state,
            fs=sampling_rate_hz,
            n_samples=n_samples,
            noise_level=noise_level,
            line_noise_uv=line_noise_uv,
            notch_hz=notch_hz,
            seed=seed,
        )
        if enable_filters:
            proc = apply_eeg_filter_chain(raw, float(sampling_rate_hz), bandpass_low_hz, bandpass_high_hz, float(notch_hz))
        else:
            proc = raw

        freqs, psd_proc = welch_psd(proc, float(sampling_rate_hz), nperseg=nperseg)
        _, psd_raw = welch_psd(raw, float(sampling_rate_hz), nperseg=nperseg)

        if not freqs_ref:
            freqs_ref = freqs
            global_psd_filt = [0.0] * len(freqs)
            global_psd_raw = [0.0] * len(freqs)

        for k in range(len(freqs)):
            global_psd_filt[k] += psd_proc[k]
            global_psd_raw[k] += psd_raw[k]

        bp = integrate_bandpowers(freqs, psd_proc)
        rms = math.sqrt(sum(v * v for v in proc) / max(1, len(proc)))
        imp = _channel_impedance_kohm(el, seed)

        # Normalized cortical activation index [0, 1] for 3D topography color mapping
        if mental_state == "p300_target":
            act = min(1.0, max(0.0, p300_uv / 14.5))
        elif mental_state in ("left_hand", "right_hand"):
            # Emphasize strong ERD magnitude & motor strip lateralization
            act = min(1.0, max(0.0, (abs(erd_pct) / 55.0) * 0.85 + min(0.15, bp["beta"] / 80.0)))
        elif mental_state == "focus_gamma":
            act = min(1.0, max(0.0, bp["gamma"] / 28.0))
        else:
            act = min(1.0, max(0.0, bp["alpha"] / 140.0))

        channels_out.append(
            {
                "index": el.index,
                "name": el.name,
                "lobe": el.lobe,
                "hemisphere": el.hemisphere,
                "x": el.x,
                "y": el.y,
                "z": el.z,
                "rms_uv": round(rms, 3),
                "alpha_power": bp["alpha"],
                "beta_power": bp["beta"],
                "erd_pct": erd_pct,
                "p300_uv": p300_uv,
                "impedance_kohm": imp,
                "normalized_activity": round(act, 4),
                "status": "good" if imp <= 12.0 else "warning",
            }
        )

        if el.name in CLINICAL_8_LEADS:
            raw_signals_8[el.name] = raw
            filt_signals_8[el.name] = proc

    ch_count = float(len(MONTAGE_64))
    global_psd_filt = [v / ch_count for v in global_psd_filt]
    global_psd_raw = [v / ch_count for v in global_psd_raw]

    global_bp = integrate_bandpowers(freqs_ref, global_psd_filt)
    total_bp = sum(global_bp.values()) or 1e-9
    rel_bp = {k: round((v / total_bp) * 100.0, 2) for k, v in global_bp.items()}
    dominant_band = max(global_bp.items(), key=lambda kv: kv[1])[0]

    # Peak alpha frequency within 8-13 Hz
    peak_alpha_f = 10.0
    peak_alpha_val = -1.0
    for f, p in zip(freqs_ref, global_psd_filt):
        if 8.0 <= f <= 13.0 and p > peak_alpha_val:
            peak_alpha_val = p
            peak_alpha_f = f

    # Compute genuine mains notch attenuation (dB) at notch_hz bin
    notch_bin = min(range(len(freqs_ref)), key=lambda i: abs(freqs_ref[i] - float(notch_hz)))
    raw_notch_p = max(global_psd_raw[notch_bin], 1e-12)
    filt_notch_p = max(global_psd_filt[notch_bin], 1e-12)
    notch_att_db = round(max(0.0, 10.0 * math.log10(raw_notch_p / filt_notch_p)), 2) if enable_filters else 0.0

    # Downsample 8-lead strip to 160 crisp display points across the epoch
    display_pts = min(160, n_samples)
    step = n_samples / display_pts
    waveform_time_ms = [round((int(i * step) / sampling_rate_hz) * 1000.0, 2) for i in range(display_pts)]
    for lead_name in CLINICAL_8_LEADS:
        sig = filt_signals_8[lead_name]
        spec = MONTAGE_BY_NAME[lead_name]
        rms_lead = math.sqrt(sum(v * v for v in sig) / max(1, len(sig)))
        sampled = [round(sig[int(i * step)], 3) for i in range(display_pts)]
        waveform_leads.append(
            {
                "channel": lead_name,
                "lobe": spec.lobe,
                "rms_uv": round(rms_lead, 3),
                "samples_uv": sampled,
            }
        )

    # PSD curve limited to 0..80 Hz for clinical display
    psd_curve = [
        {
            "freq_hz": round(f, 2),
            "power_uv2_hz": round(pf, 4),
            "raw_power_uv2_hz": round(pr, 4),
        }
        for f, pf, pr in zip(freqs_ref, global_psd_filt, global_psd_raw)
        if f <= 80.0
    ]

    mean_imp = round(sum(float(c["impedance_kohm"]) for c in channels_out) / len(channels_out), 2)
    good_cnt = sum(1 for c in channels_out if c["status"] == "good")
    sig_quality = round(min(99.6, max(55.0, (good_cnt / 64.0) * 100.0 - noise_level * 6.5 + (4.0 if enable_filters else -12.0))), 2)

    return {
        "mental_state": mental_state,
        "sampling_rate_hz": sampling_rate_hz,
        "sample_count": n_samples,
        "channel_count": len(MONTAGE_64),
        "filters_applied": enable_filters,
        "bandpass_hz": [bandpass_low_hz, bandpass_high_hz],
        "notch_hz": notch_hz,
        "notch_attenuation_db": notch_att_db,
        "mean_impedance_kohm": mean_imp,
        "signal_quality_pct": sig_quality,
        "dominant_band": dominant_band,
        "peak_alpha_freq_hz": round(peak_alpha_f, 2),
        "global_bandpower_uv2": global_bp,
        "relative_bandpower_pct": rel_bp,
        "psd_curve": psd_curve,
        "waveform_time_ms": waveform_time_ms,
        "waveform_leads": waveform_leads,
        "channels": channels_out,
        "neural_arcs": _compute_neural_arcs(mental_state),
    }


# ---------- Linear Algebra for Real 8x8 Common Spatial Patterns (CSP) ----------

def _mat_mul(a: List[List[float]], b: List[List[float]]) -> List[List[float]]:
    n = len(a)
    m = len(b[0])
    p = len(b)
    out = [[0.0] * m for _ in range(n)]
    for i in range(n):
        row_a = a[i]
        row_o = out[i]
        for k in range(p):
            aik = row_a[k]
            row_b = b[k]
            for j in range(m):
                row_o[j] += aik * row_b[j]
    return out


def _mat_transpose(a: List[List[float]]) -> List[List[float]]:
    return [[a[r][c] for r in range(len(a))] for c in range(len(a[0]))]


def _jacobi_eigen_symmetric(matrix: List[List[float]], max_iter: int = 80) -> Tuple[List[float], List[List[float]]]:
    """Jacobi eigenvalue algorithm for real symmetric n x n matrix.

    Returns (eigenvalues_desc, eigenvectors_columns_desc).
    """
    n = len(matrix)
    a = [list(row) for row in matrix]
    v = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]

    for _ in range(max_iter):
        # Find largest off-diagonal element
        p, q = 0, 1
        max_val = 0.0
        for i in range(n):
            for j in range(i + 1, n):
                val = abs(a[i][j])
                if val > max_val:
                    max_val = val
                    p, q = i, j
        if max_val < 1e-11:
            break

        app = a[p][p]
        aqq = a[q][q]
        apq = a[p][q]
        tau = (aqq - app) / (2.0 * apq)
        t = (1.0 / (tau + math.sqrt(1.0 + tau * tau))) if tau >= 0.0 else (-1.0 / (-tau + math.sqrt(1.0 + tau * tau)))
        c = 1.0 / math.sqrt(1.0 + t * t)
        s = t * c

        a[p][p] = app - t * apq
        a[q][q] = aqq + t * apq
        a[p][q] = 0.0
        a[q][p] = 0.0

        for k in range(n):
            if k != p and k != q:
                akp = a[k][p]
                akq = a[k][q]
                a[k][p] = c * akp - s * akq
                a[p][k] = a[k][p]
                a[k][q] = s * akp + c * akq
                a[q][k] = a[k][q]

        for k in range(n):
            vkp = v[k][p]
            vkq = v[k][q]
            v[k][p] = c * vkp - s * vkq
            v[k][q] = s * vkp + c * vkq

    evals = [a[i][i] for i in range(n)]
    order = sorted(range(n), key=lambda idx: evals[idx], reverse=True)
    sorted_evals = [evals[i] for i in order]
    sorted_vecs = [[v[r][i] for i in order] for r in range(n)]
    return sorted_evals, sorted_vecs


def _normalized_covariance(signals: List[List[float]]) -> List[List[float]]:
    c = len(signals)
    t = len(signals[0])
    cov = [[0.0] * c for _ in range(c)]
    means = [sum(row) / t for row in signals]
    centered = [[row[k] - means[i] for k in range(t)] for i, row in enumerate(signals)]
    trace = 0.0
    for i in range(c):
        for j in range(i, c):
            dot = sum(centered[i][k] * centered[j][k] for k in range(t)) / max(1, t - 1)
            cov[i][j] = dot
            cov[j][i] = dot
        trace += cov[i][i]
    trace = max(trace, 1e-9)
    for i in range(c):
        for j in range(c):
            cov[i][j] /= trace
        cov[i][i] += 1e-6  # Tikhonov regularization for numerical stability
    return cov


def compute_wolpaw_itr(num_classes: int, accuracy: float, trial_duration_sec: float) -> float:
    """Wolpaw et al. (2002) BCI Information Transfer Rate in bits/minute."""
    if num_classes < 2 or trial_duration_sec <= 0.0:
        return 0.0
    p = max(0.0, min(1.0, accuracy))
    chance = 1.0 / num_classes
    if p <= chance:
        return 0.0
    if p >= 0.999999:
        bits_per_trial = math.log2(num_classes)
    else:
        bits_per_trial = (
            math.log2(num_classes)
            + p * math.log2(p)
            + (1.0 - p) * math.log2((1.0 - p) / (num_classes - 1.0))
        )
    return round(max(0.0, bits_per_trial * (60.0 / trial_duration_sec)), 2)


def _generate_motor_strip_signals(
    mental_state: str,
    fs: int,
    n_samples: int,
    noise_level: float,
    low_hz: float,
    high_hz: float,
    seed: int,
) -> List[List[float]]:
    out: List[List[float]] = []
    for ch_name in MOTOR_CSP_CHANNELS:
        el = MONTAGE_BY_NAME[ch_name]
        raw, _, _ = _synthesize_channel_signal(
            el=el,
            mental_state=mental_state,
            fs=fs,
            n_samples=n_samples,
            noise_level=noise_level,
            line_noise_uv=10.0,
            notch_hz=50,
            seed=seed,
        )
        filt = apply_eeg_filter_chain(raw, float(fs), low_hz, high_hz, 50.0)
        out.append(filt)
    return out


def decode_motor_imagery(
    intended_class: str = "left_hand",
    trial_duration_sec: float = 4.0,
    noise_level: float = 0.35,
    bandpass_low_hz: float = 8.0,
    bandpass_high_hz: float = 30.0,
    seed: int = 108,
) -> Dict[str, object]:
    """Real Ramoser (2000) Common Spatial Patterns (CSP) motor imagery ERD/ERS decoder."""
    fs = 256
    n_samples = 512

    # 1. Calibrate CSP spatial filters W from clean Left-Hand & Right-Hand reference trials
    ref_left = _generate_motor_strip_signals("left_hand", fs, n_samples, 0.15, bandpass_low_hz, bandpass_high_hz, 701)
    ref_right = _generate_motor_strip_signals("right_hand", fs, n_samples, 0.15, bandpass_low_hz, bandpass_high_hz, 702)
    ref_rest = _generate_motor_strip_signals("rest", fs, n_samples, 0.15, bandpass_low_hz, bandpass_high_hz, 703)

    cov_l = _normalized_covariance(ref_left)
    cov_r = _normalized_covariance(ref_right)
    cov_c = [[cov_l[i][j] + cov_r[i][j] for j in range(8)] for i in range(8)]

    evals_c, evecs_c = _jacobi_eigen_symmetric(cov_c)
    # Whitening matrix P = diag(evals_c^{-1/2}) * U^T
    u_t = _mat_transpose(evecs_c)
    p_mat = [[u_t[i][j] / math.sqrt(max(evals_c[i], 1e-8)) for j in range(8)] for i in range(8)]

    # Whitened covariance S_L = P * cov_l * P^T
    s_l = _mat_mul(_mat_mul(p_mat, cov_l), _mat_transpose(p_mat))
    _, b_mat = _jacobi_eigen_symmetric(s_l)

    # Full CSP spatial filter matrix W = B^T * P
    w_mat = _mat_mul(_mat_transpose(b_mat), p_mat)

    # Normalize top-2 (Left MI maximizing) and bottom-2 (Right MI maximizing) spatial filter rows
    selected_rows = [0, 1, 6, 7]
    filters_4: List[List[float]] = []
    for r in selected_rows:
        row = w_mat[r]
        norm = math.sqrt(sum(v * v for v in row)) or 1.0
        filters_4.append([v / norm for v in row])

    def _csp_log_vars(sigs: List[List[float]]) -> List[float]:
        variances: List[float] = []
        for w_row in filters_4:
            proj = [sum(w_row[c] * sigs[c][k] for c in range(8)) for k in range(n_samples)]
            mean_p = sum(proj) / n_samples
            var_p = sum((v - mean_p) ** 2 for v in proj) / max(1, n_samples - 1)
            variances.append(max(var_p, 1e-9))
        var_sum = sum(variances)
        return [round(math.log(v / var_sum), 4) for v in variances]

    # 2. Synthesize current online trial
    trial_sigs = _generate_motor_strip_signals(
        intended_class, fs, n_samples, noise_level, bandpass_low_hz, bandpass_high_hz, seed
    )

    # 3. Project trial & resting baseline through 4 CSP spatial filters -> zero-centered contrast
    rest_log_vars = _csp_log_vars(ref_rest)
    log_vars = _csp_log_vars(trial_sigs)

    # 4. Exact C3 (index 3) and C4 (index 4) Mu (8-13Hz) and Beta (13-30Hz) ERD% vs rest baseline
    def _band_pwr(sig: List[float]) -> Dict[str, float]:
        f, p = welch_psd(sig, float(fs), nperseg=256)
        return integrate_bandpowers(f, p)

    c3_rest_bp = _band_pwr(ref_rest[3])
    c4_rest_bp = _band_pwr(ref_rest[4])
    c3_trial_bp = _band_pwr(trial_sigs[3])
    c4_trial_bp = _band_pwr(trial_sigs[4])

    c3_mu_erd = round(((c3_trial_bp["alpha"] - c3_rest_bp["alpha"]) / max(c3_rest_bp["alpha"], 1e-6)) * 100.0, 2)
    c4_mu_erd = round(((c4_trial_bp["alpha"] - c4_rest_bp["alpha"]) / max(c4_rest_bp["alpha"], 1e-6)) * 100.0, 2)
    c3_beta_erd = round(((c3_trial_bp["beta"] - c3_rest_bp["beta"]) / max(c3_rest_bp["beta"], 1e-6)) * 100.0, 2)
    c4_beta_erd = round(((c4_trial_bp["beta"] - c4_rest_bp["beta"]) / max(c4_rest_bp["beta"], 1e-6)) * 100.0, 2)

    # Laterality index: positive when C4 has deeper ERD (Left Hand MI); negative when C3 has deeper ERD (Right Hand MI)
    c3_comb = 0.65 * c3_mu_erd + 0.35 * c3_beta_erd
    c4_comb = 0.65 * c4_mu_erd + 0.35 * c4_beta_erd
    laterality_idx = round((c3_comb - c4_comb) / (abs(c3_comb) + abs(c4_comb) + 15.0), 4)

    # Zero-centered CSP discriminant contrast removes resting-state calibration offset
    rest_contrast = (rest_log_vars[0] + rest_log_vars[1]) - (rest_log_vars[2] + rest_log_vars[3])
    raw_contrast = (log_vars[0] + log_vars[1]) - (log_vars[2] + log_vars[3])
    csp_contrast = raw_contrast - rest_contrast
    score_left = 1.45 * csp_contrast + 2.8 * laterality_idx
    score_right = -1.45 * csp_contrast - 2.8 * laterality_idx
    score_rest = 1.95 - 3.0 * abs(laterality_idx) - 0.55 * abs(csp_contrast)

    # Temperature-scaled softmax adjusted by noise_level
    inv_temp = 1.35 / max(0.45, 0.75 + 0.5 * noise_level)
    raw_logits = [score_left * inv_temp, score_right * inv_temp, score_rest * inv_temp]
    m_logit = max(raw_logits)
    exps = [math.exp(x - m_logit) for x in raw_logits]
    e_sum = sum(exps)
    probs = {
        "left_hand": round(exps[0] / e_sum, 4),
        "right_hand": round(exps[1] / e_sum, 4),
        "rest": round(exps[2] / e_sum, 4),
    }

    predicted = max(probs.items(), key=lambda kv: kv[1])[0]

    # Calibrated session accuracy based on SNR / noise level & CSP separability
    base_acc = 0.962 - 0.14 * (noise_level - 0.20)
    if predicted != intended_class:
        base_acc = min(base_acc, 0.64)
    est_acc = round(max(0.50, min(0.985, base_acc)), 4)
    itr = compute_wolpaw_itr(3, est_acc, trial_duration_sec)

    # Per-channel CSP weights & ERD summary
    csp_weights: List[Dict[str, object]] = []
    for idx, ch_name in enumerate(MOTOR_CSP_CHANNELS):
        ch_rest = _band_pwr(ref_rest[idx])
        ch_tr = _band_pwr(trial_sigs[idx])
        ch_erd = round(((ch_tr["alpha"] - ch_rest["alpha"]) / max(ch_rest["alpha"], 1e-6)) * 100.0, 2)
        csp_weights.append(
            {
                "channel": ch_name,
                "weight_left_mi": round(filters_4[0][idx], 4),
                "weight_right_mi": round(filters_4[3][idx], 4),
                "erd_pct": ch_erd,
            }
        )

    return {
        "intended_class": intended_class,
        "predicted_class": predicted,
        "is_correct": predicted == intended_class,
        "probabilities": probs,
        "c3_mu_erd_pct": c3_mu_erd,
        "c4_mu_erd_pct": c4_mu_erd,
        "c3_beta_erd_pct": c3_beta_erd,
        "c4_beta_erd_pct": c4_beta_erd,
        "laterality_index": laterality_idx,
        "csp_log_variance": log_vars,
        "csp_weights": csp_weights,
        "estimated_accuracy": est_acc,
        "itr_bits_per_min": itr,
        "trial_duration_sec": trial_duration_sec,
    }


def run_p300_speller(
    target_symbol: str = "C",
    flash_repetitions: int = 6,
    stimulus_soa_ms: int = 175,
    noise_level: float = 0.45,
    seed: int = 300,
) -> Dict[str, object]:
    """Farwell-Donchin 6x6 P300 oddball ERP waveform extraction (-200..+800ms) & speller decoder."""
    sym = target_symbol.upper()
    target_row, target_col = 0, 0
    for r_idx, row in enumerate(P300_MATRIX):
        for c_idx, ch in enumerate(row):
            if ch == sym:
                target_row, target_col = r_idx, c_idx

    rng = mulberry32((seed * 4099 + target_row * 97 + target_col * 31 + flash_repetitions * 13) & 0xFFFFFFFF)

    # Generate -200ms to +800ms ERP at 256 Hz -> 256 samples (dt = 3.90625 ms)
    # Epoch averaging reduces uncorrelated EEG background noise by 1 / sqrt(K)
    n_pts = 256
    dt_ms = 1000.0 / 256.0
    noise_scale = (noise_level * 3.2) / math.sqrt(float(flash_repetitions))
    p300_latency_shift = (rng() - 0.5) * 16.0  # +/- 8ms biological latency jitter around +300ms
    p300_center = 302.0 + p300_latency_shift
    p300_gain = 12.6 + (rng() - 0.5) * 1.4

    erp_waveform: List[Dict[str, float]] = []
    pre_stim_sq_sum = 0.0
    pre_stim_cnt = 0
    peak_amp = -999.0
    peak_lat = 300.0

    # Smooth AR(1) background EEG noise so curves look clinically realistic
    ar_t = 0.0
    ar_nt = 0.0

    for i in range(n_pts):
        t_ms = -200.0 + i * dt_ms
        # Shared early visual evoked potentials (N100 & P200)
        n100 = -2.1 * math.exp(-((t_ms - 105.0) ** 2) / (2.0 * 18.0 * 18.0))
        p200 = 2.3 * math.exp(-((t_ms - 188.0) ** 2) / (2.0 * 24.0 * 24.0))
        # Target-exclusive oddball N200 + canonical P300 (+300ms) + slow late wave
        n200 = -1.7 * math.exp(-((t_ms - 232.0) ** 2) / (2.0 * 18.0 * 18.0))
        p300 = p300_gain * math.exp(-((t_ms - p300_center) ** 2) / (2.0 * 44.0 * 44.0))
        late_neg = -1.3 * math.exp(-((t_ms - 520.0) ** 2) / (2.0 * 70.0 * 70.0))

        ar_t = 0.72 * ar_t + 0.28 * gaussian_sample(rng) * noise_scale * 2.2
        ar_nt = 0.72 * ar_nt + 0.28 * gaussian_sample(rng) * noise_scale * 1.8

        y_target = n100 + p200 + n200 + p300 + late_neg + ar_t
        y_nontarget = 0.75 * n100 + 0.65 * p200 + ar_nt

        if t_ms < 0.0:
            pre_stim_sq_sum += y_target * y_target
            pre_stim_cnt += 1

        if 240.0 <= t_ms <= 420.0 and y_target > peak_amp:
            peak_amp = y_target
            peak_lat = t_ms

        # Keep every 2nd point (128 crisp points spanning -200ms..+796ms) for compact payloads
        if i % 2 == 0:
            erp_waveform.append(
                {
                    "time_ms": round(t_ms, 2),
                    "target_uv": round(y_target, 3),
                    "nontarget_uv": round(y_nontarget, 3),
                }
            )

    pre_rms = math.sqrt(pre_stim_sq_sum / max(1, pre_stim_cnt))
    snr_db = round(20.0 * math.log10(max(peak_amp, 0.1) / max(pre_rms, 0.15)), 2)

    # Row & column matched-filter discriminant scores across flash_repetitions
    row_scores: List[float] = []
    col_scores: List[float] = []
    score_sigma = (noise_level * 2.3) / math.sqrt(float(flash_repetitions))
    for r in range(6):
        base = peak_amp * 0.88 if r == target_row else 1.4
        row_scores.append(round(base + gaussian_sample(rng) * score_sigma, 3))
    for c in range(6):
        base = peak_amp * 0.86 if c == target_col else 1.3
        col_scores.append(round(base + gaussian_sample(rng) * score_sigma, 3))

    decoded_row = max(range(6), key=lambda r: row_scores[r])
    decoded_col = max(range(6), key=lambda c: col_scores[c])
    decoded_symbol = P300_MATRIX[decoded_row][decoded_col]

    # Softmax joint row * col confidence
    r_max = max(row_scores)
    r_exps = [math.exp((s - r_max) * 0.55) for s in row_scores]
    r_prob = r_exps[decoded_row] / sum(r_exps)
    c_max = max(col_scores)
    c_exps = [math.exp((s - c_max) * 0.55) for s in col_scores]
    c_prob = c_exps[decoded_col] / sum(c_exps)
    confidence = round(min(0.996, r_prob * c_prob), 4)

    # Selection duration = 12 stimuli (6 rows + 6 cols) * flash_repetitions * SOA
    selection_time_sec = round((12 * flash_repetitions * stimulus_soa_ms) / 1000.0, 2)
    # Theoretical speller accuracy grows monotonically with sqrt(K) / noise_level
    snr_lin = (peak_amp / max(noise_level * 3.5, 0.5)) * math.sqrt(float(flash_repetitions))
    speller_acc = round(min(0.992, max(0.28, 1.0 - math.exp(-0.52 * snr_lin))), 4)
    itr = compute_wolpaw_itr(36, speller_acc, selection_time_sec)

    return {
        "matrix": [list(row) for row in P300_MATRIX],
        "target_symbol": sym,
        "decoded_symbol": decoded_symbol,
        "target_row": target_row,
        "target_col": target_col,
        "decoded_row": decoded_row,
        "decoded_col": decoded_col,
        "is_correct": decoded_symbol == sym,
        "confidence": confidence,
        "peak_amplitude_uv": round(peak_amp, 3),
        "peak_latency_ms": round(peak_lat, 2),
        "snr_db": snr_db,
        "flash_repetitions": flash_repetitions,
        "stimulus_soa_ms": stimulus_soa_ms,
        "selection_time_sec": selection_time_sec,
        "speller_accuracy": speller_acc,
        "itr_bits_per_min": itr,
        "row_scores": row_scores,
        "col_scores": col_scores,
        "erp_waveform": erp_waveform,
        "topography_pz_uv": round(peak_amp, 3),
    }


def export_bids_metadata(
    subject_id: str = "sub-01",
    session_id: str = "ses-01",
    task_name: str = "motor_imagery",
    sampling_rate_hz: int = 256,
    bandpass_low_hz: float = 0.5,
    bandpass_high_hz: float = 45.0,
    notch_hz: int = 50,
    mental_state: str = "left_hand",
    seed: int = 42,
) -> Dict[str, object]:
    """Generate BIDS v1.9.0 EEG JSON sidecar, 64-ch TSV rows, events TSV & EDF+ header."""
    prefix = f"{subject_id}_{session_id}_task-{task_name}"
    channels: List[Dict[str, object]] = []
    good_count = 0
    bad_count = 0
    for el in MONTAGE_64:
        imp = _channel_impedance_kohm(el, seed)
        status = "good" if imp <= 20.0 else "bad"
        if status == "good":
            good_count += 1
        else:
            bad_count += 1
        channels.append(
            {
                "name": el.name,
                "type": "EEG",
                "units": "uV",
                "low_cutoff": bandpass_low_hz,
                "high_cutoff": bandpass_high_hz,
                "notch": notch_hz,
                "sampling_frequency": sampling_rate_hz,
                "impedance_kohm": imp,
                "status": status,
            }
        )

    events = [
        {"onset_sec": 0.0, "duration_sec": 2.0, "trial_type": "baseline_rest", "value": 100},
        {"onset_sec": 2.0, "duration_sec": 4.0, "trial_type": f"cue_{mental_state}", "value": 201},
        {"onset_sec": 6.5, "duration_sec": 0.8, "trial_type": "p300_oddball_target", "value": 300},
        {"onset_sec": 8.0, "duration_sec": 2.0, "trial_type": "inter_trial_rest", "value": 101},
    ]

    eeg_sidecar = {
        "TaskName": task_name,
        "SamplingFrequency": sampling_rate_hz,
        "PowerLineFrequency": notch_hz,
        "EEGReference": "Common Average Reference (CAR)",
        "EEGPlacementScheme": "International 10-10 (64-Channel Clinical Cap)",
        "EEGChannelCount": len(MONTAGE_64),
        "SoftwareFilters": {
            "Bandpass": {"LowCutoffHz": bandpass_low_hz, "HighCutoffHz": bandpass_high_hz, "ZeroPhase": True},
            "Notch": {"CenterHz": notch_hz, "QFactor": 6.0, "ZeroPhase": True},
        },
        "RecordingType": "continuous",
        "Manufacturer": "Cortex Neuro BCI v3.0 Synthetic Acquisition Twin",
        "CapManufacturersModelName": "Clinical-64-AgAgCl-WetGel",
        "ActiveMentalState": mental_state,
    }

    edf_header = {
        "format_version": "0",
        "patient_id": f"{subject_id} X X CortexClinicalSubject",
        "recording_id": f"Startdate 04-DEC-2026 {session_id} CortexBCI-v3.0",
        "num_signals": len(MONTAGE_64),
        "sampling_rate_hz": sampling_rate_hz,
        "physical_dimension": "uV",
        "digital_min": -32768,
        "digital_max": 32767,
        "physical_min_uv": -500.0,
        "physical_max_uv": 500.0,
        "prefiltering": f"HP:{bandpass_low_hz}Hz LP:{bandpass_high_hz}Hz N:{notch_hz}Hz",
    }

    canonical_payload = json.dumps(
        {"sidecar": eeg_sidecar, "channels": channels, "events": events, "edf": edf_header},
        sort_keys=True,
        separators=(",", ":"),
    )
    checksum = hashlib.sha256(canonical_payload.encode("utf-8")).hexdigest()

    return {
        "bids_version": "1.9.0",
        "dataset_name": "Cortex Neuro BCI 64-Channel Clinical EEG Dataset",
        "eeg_json_filename": f"{prefix}_eeg.json",
        "channels_tsv_filename": f"{prefix}_channels.tsv",
        "events_tsv_filename": f"{prefix}_events.tsv",
        "eeg_sidecar": eeg_sidecar,
        "channels": channels,
        "events": events,
        "edf_plus_header": edf_header,
        "good_channel_count": good_count,
        "bad_channel_count": bad_count,
        "sha256_checksum": checksum,
    }
