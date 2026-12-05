/**
 * Deterministic 64-Channel EEG Neural DSP Engine — Exact 1:1 TypeScript Twin
 * Matches services/neuro-dsp-python/app/dsp_engine.py bit-for-bit on PRNG,
 * International 10-10 montage, zero-phase RBJ biquad filtering, Welch FFT PSD,
 * Ramoser (2000) 8x8 CSP decoding, Wolpaw ITR, P300 oddball ERP & BIDS v1.9.0 export.
 */

export type MentalState = "rest" | "left_hand" | "right_hand" | "p300_target" | "focus_gamma";
export type NotchFreq = 50 | 60;
export type ParadigmName = "motor_imagery" | "p300_speller" | "resting_state";
export type Hemisphere = "L" | "M" | "R";
export type ArcBand = "mu" | "beta" | "p300" | "gamma";

export interface ElectrodeSpec {
  readonly index: number;
  readonly name: string;
  readonly lobe: string;
  readonly hemisphere: Hemisphere;
  readonly azDeg: number;
  readonly elDeg: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface BandPowers {
  delta: number;
  theta: number;
  alpha: number;
  beta: number;
  gamma: number;
}

export interface ChannelTelemetry {
  index: number;
  name: string;
  lobe: string;
  hemisphere: Hemisphere;
  x: number;
  y: number;
  z: number;
  rms_uv: number;
  alpha_power: number;
  beta_power: number;
  erd_pct: number;
  p300_uv: number;
  impedance_kohm: number;
  normalized_activity: number;
  status: "good" | "warning";
}

export interface PsdPoint {
  freq_hz: number;
  power_uv2_hz: number;
  raw_power_uv2_hz: number;
}

export interface WaveformLead {
  channel: string;
  lobe: string;
  rms_uv: number;
  samples_uv: number[];
}

export interface NeuralArc {
  source: string;
  target: string;
  strength: number;
  band: ArcBand;
}

export interface AnalyzeEegParams {
  mental_state?: MentalState;
  sampling_rate_hz?: number;
  duration_sec?: number;
  bandpass_low_hz?: number;
  bandpass_high_hz?: number;
  notch_hz?: NotchFreq;
  enable_filters?: boolean;
  noise_level?: number;
  line_noise_uv?: number;
  seed?: number;
  artifact_channels?: ReadonlyArray<string>;
}

export interface AnalyzeEegResult {
  mental_state: MentalState;
  sampling_rate_hz: number;
  sample_count: number;
  channel_count: number;
  filters_applied: boolean;
  bandpass_hz: [number, number];
  notch_hz: NotchFreq;
  notch_attenuation_db: number;
  mean_impedance_kohm: number;
  signal_quality_pct: number;
  dominant_band: keyof BandPowers;
  peak_alpha_freq_hz: number;
  global_bandpower_uv2: BandPowers;
  relative_bandpower_pct: BandPowers;
  psd_curve: PsdPoint[];
  waveform_time_ms: number[];
  waveform_leads: WaveformLead[];
  channels: ChannelTelemetry[];
  neural_arcs: NeuralArc[];
}

export interface MotorImageryParams {
  intended_class?: "left_hand" | "right_hand" | "rest";
  trial_duration_sec?: number;
  noise_level?: number;
  bandpass_low_hz?: number;
  bandpass_high_hz?: number;
  seed?: number;
}

export interface CspFilterWeight {
  channel: string;
  weight_left_mi: number;
  weight_right_mi: number;
  erd_pct: number;
}

export interface MotorImageryResult {
  intended_class: "left_hand" | "right_hand" | "rest";
  predicted_class: "left_hand" | "right_hand" | "rest";
  is_correct: boolean;
  probabilities: Record<"left_hand" | "right_hand" | "rest", number>;
  c3_mu_erd_pct: number;
  c4_mu_erd_pct: number;
  c3_beta_erd_pct: number;
  c4_beta_erd_pct: number;
  laterality_index: number;
  csp_log_variance: number[];
  csp_weights: CspFilterWeight[];
  estimated_accuracy: number;
  itr_bits_per_min: number;
  trial_duration_sec: number;
}

export interface P300SpellerParams {
  target_symbol?: string;
  flash_repetitions?: number;
  stimulus_soa_ms?: number;
  noise_level?: number;
  seed?: number;
}

export interface ErpSample {
  time_ms: number;
  target_uv: number;
  nontarget_uv: number;
}

export interface P300SpellerResult {
  matrix: string[][];
  target_symbol: string;
  decoded_symbol: string;
  target_row: number;
  target_col: number;
  decoded_row: number;
  decoded_col: number;
  is_correct: boolean;
  confidence: number;
  peak_amplitude_uv: number;
  peak_latency_ms: number;
  snr_db: number;
  flash_repetitions: number;
  stimulus_soa_ms: number;
  selection_time_sec: number;
  speller_accuracy: number;
  itr_bits_per_min: number;
  row_scores: number[];
  col_scores: number[];
  erp_waveform: ErpSample[];
  topography_pz_uv: number;
}

export interface ExportBidsParams {
  subject_id?: string;
  session_id?: string;
  task_name?: ParadigmName;
  sampling_rate_hz?: number;
  bandpass_low_hz?: number;
  bandpass_high_hz?: number;
  notch_hz?: NotchFreq;
  mental_state?: MentalState;
  seed?: number;
}

export interface BidsChannelRow {
  name: string;
  type: string;
  units: string;
  low_cutoff: number;
  high_cutoff: number;
  notch: number;
  sampling_frequency: number;
  impedance_kohm: number;
  status: "good" | "bad";
}

export interface BidsEventRow {
  onset_sec: number;
  duration_sec: number;
  trial_type: string;
  value: number;
}

export interface EdfPlusHeader {
  format_version: string;
  patient_id: string;
  recording_id: string;
  num_signals: number;
  sampling_rate_hz: number;
  physical_dimension: string;
  digital_min: number;
  digital_max: number;
  physical_min_uv: number;
  physical_max_uv: number;
  prefiltering: string;
}

export interface ExportBidsResult {
  bids_version: string;
  dataset_name: string;
  eeg_json_filename: string;
  channels_tsv_filename: string;
  events_tsv_filename: string;
  eeg_sidecar: Record<string, unknown>;
  channels: BidsChannelRow[];
  events: BidsEventRow[];
  edf_plus_header: EdfPlusHeader;
  good_channel_count: number;
  bad_channel_count: number;
  sha256_checksum: string;
}

const TWO_PI = 2.0 * Math.PI;

function roundTo(val: number, digits: number): number {
  const factor = Math.pow(10, digits);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

const RAW_MONTAGE_64: ReadonlyArray<readonly [string, string, Hemisphere, number, number]> = [
  // Prefrontal (3)
  ["Fp1", "Prefrontal", "L", -18.0, 12.0],
  ["Fpz", "Prefrontal", "M", 0.0, 12.0],
  ["Fp2", "Prefrontal", "R", 18.0, 12.0],
  // Anterior Frontal (5)
  ["AF7", "Prefrontal", "L", -36.0, 14.0],
  ["AF3", "Prefrontal", "L", -24.0, 30.0],
  ["AFz", "Prefrontal", "M", 0.0, 31.0],
  ["AF4", "Prefrontal", "R", 24.0, 30.0],
  ["AF8", "Prefrontal", "R", 36.0, 14.0],
  // Frontal (9)
  ["F7", "Frontal", "L", -54.0, 12.0],
  ["F5", "Frontal", "L", -46.0, 31.0],
  ["F3", "Frontal", "L", -36.0, 46.0],
  ["F1", "Frontal", "L", -20.0, 52.0],
  ["Fz", "Frontal", "M", 0.0, 54.0],
  ["F2", "Frontal", "R", 20.0, 52.0],
  ["F4", "Frontal", "R", 36.0, 46.0],
  ["F6", "Frontal", "R", 46.0, 31.0],
  ["F8", "Frontal", "R", 54.0, 12.0],
  // Frontocentral / Premotor (9)
  ["FT7", "Temporal", "L", -72.0, 12.0],
  ["FC5", "Motor", "L", -68.0, 32.0],
  ["FC3", "Motor", "L", -60.0, 52.0],
  ["FC1", "Motor", "L", -40.0, 68.0],
  ["FCz", "Motor", "M", 0.0, 72.0],
  ["FC2", "Motor", "R", 40.0, 68.0],
  ["FC4", "Motor", "R", 60.0, 52.0],
  ["FC6", "Motor", "R", 68.0, 32.0],
  ["FT8", "Temporal", "R", 72.0, 12.0],
  // Central / Primary Motor Strip + Temporal (9)
  ["T7", "Temporal", "L", -90.0, 12.0],
  ["C5", "Motor", "L", -90.0, 32.0],
  ["C3", "Motor", "L", -90.0, 52.0],
  ["C1", "Motor", "L", -90.0, 72.0],
  ["Cz", "Motor", "M", 0.0, 90.0],
  ["C2", "Motor", "R", 90.0, 72.0],
  ["C4", "Motor", "R", 90.0, 52.0],
  ["C6", "Motor", "R", 90.0, 32.0],
  ["T8", "Temporal", "R", 90.0, 12.0],
  // Centroparietal / Sensorimotor (9)
  ["TP7", "Temporal", "L", -108.0, 12.0],
  ["CP5", "Motor", "L", -112.0, 32.0],
  ["CP3", "Motor", "L", -120.0, 52.0],
  ["CP1", "Parietal", "L", -140.0, 68.0],
  ["CPz", "Parietal", "M", 180.0, 72.0],
  ["CP2", "Parietal", "R", 140.0, 68.0],
  ["CP4", "Motor", "R", 120.0, 52.0],
  ["CP6", "Motor", "R", 112.0, 32.0],
  ["TP8", "Temporal", "R", 108.0, 12.0],
  // Parietal / P300 Hub (9)
  ["P7", "Parietal", "L", -126.0, 12.0],
  ["P5", "Parietal", "L", -134.0, 31.0],
  ["P3", "Parietal", "L", -144.0, 46.0],
  ["P1", "Parietal", "L", -160.0, 52.0],
  ["Pz", "Parietal", "M", 180.0, 54.0],
  ["P2", "Parietal", "R", 160.0, 52.0],
  ["P4", "Parietal", "R", 144.0, 46.0],
  ["P6", "Parietal", "R", 134.0, 31.0],
  ["P8", "Parietal", "R", 126.0, 12.0],
  // Parieto-Occipital (5)
  ["PO7", "Occipital", "L", -144.0, 14.0],
  ["PO3", "Occipital", "L", -156.0, 30.0],
  ["POz", "Occipital", "M", 180.0, 31.0],
  ["PO4", "Occipital", "R", 156.0, 30.0],
  ["PO8", "Occipital", "R", 144.0, 14.0],
  // Occipital (3)
  ["O1", "Occipital", "L", -162.0, 12.0],
  ["Oz", "Occipital", "M", 180.0, 12.0],
  ["O2", "Occipital", "R", 162.0, 12.0],
  // Inion & Anterior Temporal (3)
  ["Iz", "Occipital", "M", 180.0, -4.0],
  ["FT9", "Temporal", "L", -68.0, -4.0],
  ["FT10", "Temporal", "R", 68.0, -4.0],
];

export const MONTAGE_64: ReadonlyArray<ElectrodeSpec> = RAW_MONTAGE_64.map(
  ([name, lobe, hemisphere, azDeg, elDeg], index) => {
    const az = (azDeg * Math.PI) / 180.0;
    const el = (elDeg * Math.PI) / 180.0;
    const rH = Math.cos(el);
    return {
      index,
      name,
      lobe,
      hemisphere,
      azDeg,
      elDeg,
      x: roundTo(rH * Math.sin(az), 5),
      y: roundTo(Math.sin(el), 5),
      z: roundTo(rH * Math.cos(az), 5),
    };
  },
);

export const MONTAGE_BY_NAME: Readonly<Record<string, ElectrodeSpec>> = Object.fromEntries(
  MONTAGE_64.map((e) => [e.name, e]),
);

export const CLINICAL_8_LEADS: ReadonlyArray<string> = ["Fp1", "Fp2", "C3", "Cz", "C4", "P3", "Pz", "O1"];
export const MOTOR_CSP_CHANNELS: ReadonlyArray<string> = ["FC3", "FC4", "C5", "C3", "C4", "C6", "CP3", "CP4"];

export const P300_MATRIX: ReadonlyArray<ReadonlyArray<string>> = [
  ["A", "B", "C", "D", "E", "F"],
  ["G", "H", "I", "J", "K", "L"],
  ["M", "N", "O", "P", "Q", "R"],
  ["S", "T", "U", "V", "W", "X"],
  ["Y", "Z", "1", "2", "3", "4"],
  ["5", "6", "7", "8", "9", "_"],
];

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    const u = Math.imul(t ^ (t >>> 7), t | 61) >>> 0;
    t = (t ^ ((t + u) >>> 0)) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296.0;
  };
}

function gaussianSample(rng: () => number): number {
  const u1 = Math.max(rng(), 1e-12);
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(TWO_PI * u2);
}

type BiquadCoeffs = readonly [number, number, number, number, number];

function biquadCoeffs(
  filterType: "highpass" | "lowpass" | "notch",
  freqHz: number,
  fs: number,
  q: number,
): BiquadCoeffs {
  const clampedF = Math.max(0.05, Math.min(freqHz, 0.48 * fs));
  const w0 = (TWO_PI * clampedF) / fs;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const alpha = sinW0 / (2.0 * q);

  let b0 = 1.0;
  let b1 = 0.0;
  let b2 = 0.0;
  const a0 = 1.0 + alpha;
  const a1 = -2.0 * cosW0;
  const a2 = 1.0 - alpha;

  if (filterType === "highpass") {
    b0 = (1.0 + cosW0) * 0.5;
    b1 = -(1.0 + cosW0);
    b2 = (1.0 + cosW0) * 0.5;
  } else if (filterType === "lowpass") {
    b0 = (1.0 - cosW0) * 0.5;
    b1 = 1.0 - cosW0;
    b2 = (1.0 - cosW0) * 0.5;
  } else {
    b0 = 1.0;
    b1 = -2.0 * cosW0;
    b2 = 1.0;
  }

  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

function applyBiquadDf2(samples: ReadonlyArray<number>, coeffs: BiquadCoeffs): number[] {
  const [b0, b1, b2, a1, a2] = coeffs;
  const denom = 1.0 + a1 + a2;
  const gDc = Math.abs(denom) > 1e-12 ? (b0 + b1 + b2) / denom : 0.0;
  const x0 = samples.length > 0 ? samples[0] : 0.0;
  let z2 = (b2 - a2 * gDc) * x0;
  let z1 = (b1 - a1 * gDc) * x0 + z2;
  const out = new Array<number>(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const x = samples[i];
    const y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    out[i] = y;
  }
  return out;
}

export function filtfiltBiquad(samples: ReadonlyArray<number>, coeffs: BiquadCoeffs): number[] {
  const n = samples.length;
  if (n < 4) return [...samples];
  const pad = Math.min(48, n - 1);
  const padded = new Array<number>(n + 2 * pad);
  for (let i = 0; i < pad; i += 1) {
    padded[i] = samples[pad - i];
  }
  for (let i = 0; i < n; i += 1) {
    padded[pad + i] = samples[i];
  }
  for (let i = 0; i < pad; i += 1) {
    padded[pad + n + i] = samples[n - 2 - i];
  }
  const fwd = applyBiquadDf2(padded, coeffs);
  const revIn = new Array<number>(fwd.length);
  for (let i = 0; i < fwd.length; i += 1) {
    revIn[i] = fwd[fwd.length - 1 - i];
  }
  const revOut = applyBiquadDf2(revIn, coeffs);
  const out = new Array<number>(n);
  for (let i = 0; i < n; i += 1) {
    out[i] = revOut[revOut.length - 1 - (pad + i)];
  }
  return out;
}

export function applyEegFilterChain(
  samples: ReadonlyArray<number>,
  fs: number,
  lowHz = 0.5,
  highHz = 45.0,
  notchHz = 50.0,
): number[] {
  const nt = biquadCoeffs("notch", notchHz, fs, 6.0);
  const lp = biquadCoeffs("lowpass", highHz, fs, 0.7071067811865476);
  const hp = biquadCoeffs("highpass", lowHz, fs, 0.7071067811865476);
  let y = filtfiltBiquad(samples, nt);
  y = filtfiltBiquad(y, lp);
  y = filtfiltBiquad(y, hp);
  return y;
}

export function fftRadix2(real: ReadonlyArray<number>, imag: ReadonlyArray<number>): [number[], number[]] {
  const n = real.length;
  const re = [...real];
  const im = [...imag];

  let j = 0;
  for (let i = 1; i < n; i += 1) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let length = 2; length <= n; length <<= 1) {
    const half = length >> 1;
    const angle = -TWO_PI / length;
    const wLenRe = Math.cos(angle);
    const wLenIm = Math.sin(angle);
    for (let start = 0; start < n; start += length) {
      let wRe = 1.0;
      let wIm = 0.0;
      for (let k = 0; k < half; k += 1) {
        const uRe = re[start + k];
        const uIm = im[start + k];
        const vRe = re[start + k + half] * wRe - im[start + k + half] * wIm;
        const vIm = re[start + k + half] * wIm + im[start + k + half] * wRe;
        re[start + k] = uRe + vRe;
        im[start + k] = uIm + vIm;
        re[start + k + half] = uRe - vRe;
        im[start + k + half] = uIm - vIm;
        const nxtRe = wRe * wLenRe - wIm * wLenIm;
        const nxtIm = wRe * wLenIm + wIm * wLenRe;
        wRe = nxtRe;
        wIm = nxtIm;
      }
    }
  }
  return [re, im];
}

export function welchPsd(samples: ReadonlyArray<number>, fs: number, nperseg = 256): [number[], number[]] {
  const n = samples.length;
  const hop = nperseg >> 1;
  const hann = new Array<number>(nperseg);
  let winNorm = 0.0;
  for (let i = 0; i < nperseg; i += 1) {
    const w = 0.5 * (1.0 - Math.cos((TWO_PI * i) / (nperseg - 1)));
    hann[i] = w;
    winNorm += w * w;
  }

  const halfBins = (nperseg >> 1) + 1;
  const accum = new Array<number>(halfBins).fill(0.0);
  const starts: number[] = [];
  for (let s = 0; s < Math.max(1, n - nperseg + 1); s += hop) {
    starts.push(s);
  }
  if (starts.length === 0) starts.push(0);

  const zeros = new Array<number>(nperseg).fill(0.0);
  for (const start of starts) {
    const seg = new Array<number>(nperseg).fill(0.0);
    const segLen = Math.min(nperseg, n - start);
    let meanVal = 0.0;
    for (let i = 0; i < segLen; i += 1) meanVal += samples[start + i];
    meanVal /= Math.max(1, segLen);
    for (let i = 0; i < segLen; i += 1) {
      seg[i] = (samples[start + i] - meanVal) * hann[i];
    }
    const [re, im] = fftRadix2(seg, zeros);
    for (let k = 0; k < halfBins; k += 1) {
      const mag2 = re[k] * re[k] + im[k] * im[k];
      const scale = k === 0 || k === halfBins - 1 ? 1.0 : 2.0;
      accum[k] += (scale * mag2) / (fs * winNorm);
    }
  }

  const numSegs = starts.length;
  const df = fs / nperseg;
  const freqs = new Array<number>(halfBins);
  const psd = new Array<number>(halfBins);
  for (let k = 0; k < halfBins; k += 1) {
    freqs[k] = roundTo(k * df, 4);
    psd[k] = accum[k] / numSegs;
  }
  return [freqs, psd];
}

export function integrateBandpowers(freqs: ReadonlyArray<number>, psd: ReadonlyArray<number>): BandPowers {
  const df = freqs.length > 1 ? freqs[1] - freqs[0] : 1.0;
  let delta = 0.0;
  let theta = 0.0;
  let alpha = 0.0;
  let beta = 0.0;
  let gamma = 0.0;
  for (let i = 0; i < freqs.length; i += 1) {
    const f = freqs[i];
    const p = psd[i];
    if (f >= 0.5 && f < 4.0) delta += p * df;
    else if (f >= 4.0 && f < 8.0) theta += p * df;
    else if (f >= 8.0 && f < 13.0) alpha += p * df;
    else if (f >= 13.0 && f < 30.0) beta += p * df;
    else if (f >= 30.0 && f <= 80.0) gamma += p * df;
  }
  return {
    delta: roundTo(delta, 4),
    theta: roundTo(theta, 4),
    alpha: roundTo(alpha, 4),
    beta: roundTo(beta, 4),
    gamma: roundTo(gamma, 4),
  };
}

function spatialGain(el: ElectrodeSpec, cx: number, cy: number, cz: number, sigma = 0.48): number {
  const dx = el.x - cx;
  const dy = el.y - cy;
  const dz = el.z - cz;
  const dist2 = dx * dx + dy * dy + dz * dz;
  return Math.exp(-dist2 / (2.0 * sigma * sigma));
}

function synthesizeChannelSignal(
  el: ElectrodeSpec,
  mentalState: MentalState,
  fs: number,
  nSamples: number,
  noiseLevel: number,
  lineNoiseUv: number,
  notchHz: number,
  seed: number,
): { samples: number[]; erdPct: number; p300Uv: number } {
  const rng = mulberry32((seed * 1009 + el.index * 7919 + 17) >>> 0);

  const wOccipital = spatialGain(el, 0.0, 0.22, -0.96, 0.52);
  const wFrontal = spatialGain(el, 0.0, 0.45, 0.85, 0.58);
  const wLeftMotor = spatialGain(el, -0.62, 0.78, 0.0, 0.34);
  const wRightMotor = spatialGain(el, 0.62, 0.78, 0.0, 0.34);
  const wParietal = spatialGain(el, 0.0, 0.81, -0.58, 0.48);

  const deltaAmp = 4.5 + 4.8 * wFrontal;
  let thetaAmp = 3.8 + 5.2 * wFrontal;
  let alphaOccAmp = 6.0 + 13.5 * wOccipital;
  let muLeftAmp = 9.5 * wLeftMotor;
  let muRightAmp = 9.5 * wRightMotor;
  let betaLeftAmp = 5.4 * wLeftMotor + 2.1;
  let betaRightAmp = 5.4 * wRightMotor + 2.1;
  let gammaAmp = 1.8 + 1.4 * wFrontal;

  let erdPct = 0.0;
  let p300Amp = 0.0;

  if (mentalState === "rest") {
    alphaOccAmp *= 1.38;
    muLeftAmp *= 1.12;
    muRightAmp *= 1.12;
    erdPct = 4.0 * (wLeftMotor + wRightMotor);
  } else if (mentalState === "left_hand") {
    muRightAmp *= 0.44;
    betaRightAmp *= 0.52;
    muLeftAmp *= 1.16;
    betaLeftAmp *= 1.1;
    alphaOccAmp *= 0.82;
    erdPct = -54.0 * wRightMotor + 15.0 * wLeftMotor;
  } else if (mentalState === "right_hand") {
    muLeftAmp *= 0.44;
    betaLeftAmp *= 0.52;
    muRightAmp *= 1.16;
    betaRightAmp *= 1.1;
    alphaOccAmp *= 0.82;
    erdPct = -54.0 * wLeftMotor + 15.0 * wRightMotor;
  } else if (mentalState === "p300_target") {
    alphaOccAmp *= 0.78;
    thetaAmp *= 1.25;
    p300Amp = 14.2 * wParietal;
    erdPct = -16.0 * wParietal;
  } else if (mentalState === "focus_gamma") {
    alphaOccAmp *= 0.62;
    betaLeftAmp *= 1.32;
    betaRightAmp *= 1.32;
    gammaAmp = 6.2 + 5.8 * (0.5 * wFrontal + 0.5 * wParietal);
    erdPct = -24.0 * (0.5 * wLeftMotor + 0.5 * wRightMotor);
  }

  const phDelta = rng() * TWO_PI;
  const phTheta = rng() * TWO_PI;
  const phAlpha = rng() * TWO_PI;
  const phMuL = rng() * TWO_PI;
  const phMuR = rng() * TWO_PI;
  const phBetaL = rng() * TWO_PI;
  const phBetaR = rng() * TWO_PI;
  const phGamma = rng() * TWO_PI;
  const phLine = rng() * TWO_PI;
  const driftAmp = 14.0 * (0.4 + 0.6 * rng());

  const samples = new Array<number>(nSamples);
  const invFs = 1.0 / fs;
  let pinkState = 0.0;

  for (let i = 0; i < nSamples; i += 1) {
    const t = i * invFs;
    const drift = driftAmp * Math.sin(TWO_PI * 0.14 * t + phDelta);
    let sig =
      deltaAmp * Math.sin(TWO_PI * 2.0 * t + phDelta) +
      thetaAmp * Math.sin(TWO_PI * 6.0 * t + phTheta) +
      alphaOccAmp * Math.sin(TWO_PI * 9.0 * t + phAlpha) +
      muLeftAmp * Math.sin(TWO_PI * 12.0 * t + phMuL) +
      muRightAmp * Math.sin(TWO_PI * 12.0 * t + phMuR) +
      betaLeftAmp * Math.sin(TWO_PI * 19.0 * t + phBetaL) +
      betaRightAmp * Math.sin(TWO_PI * 24.0 * t + phBetaR) +
      gammaAmp * Math.sin(TWO_PI * 40.0 * t + phGamma);

    if (p300Amp > 0.1) {
      const dt1 = t - 0.5;
      const dt2 = t - 1.5;
      sig +=
        p300Amp *
        (Math.exp(-(dt1 * dt1) / (2.0 * 0.048 * 0.048)) +
          Math.exp(-(dt2 * dt2) / (2.0 * 0.048 * 0.048)));
    }

    const mains = lineNoiseUv * Math.sin(TWO_PI * notchHz * t + phLine);
    const wn = gaussianSample(rng);
    pinkState = 0.85 * pinkState + 0.15 * wn;
    const noise = noiseLevel * (4.2 * pinkState + 2.4 * wn);

    samples[i] = drift + sig + mains + noise;
  }

  return { samples, erdPct: roundTo(erdPct, 2), p300Uv: roundTo(p300Amp, 2) };
}

function channelImpedanceKohm(el: ElectrodeSpec, seed: number): number {
  const rng = mulberry32((seed * 3571 + el.index * 131 + 91) >>> 0);
  let base = 3.2 + 5.8 * rng();
  if (el.name === "FT9" || el.name === "FT10" || el.name === "Iz") {
    base += 4.2;
  }
  return roundTo(base, 2);
}

function computeNeuralArcs(mentalState: MentalState): NeuralArc[] {
  if (mentalState === "left_hand") {
    return [
      { source: "C4", target: "FC4", strength: 0.94, band: "mu" },
      { source: "C4", target: "CP4", strength: 0.89, band: "beta" },
      { source: "C4", target: "Cz", strength: 0.82, band: "mu" },
      { source: "C4", target: "C3", strength: 0.76, band: "beta" },
      { source: "FC4", target: "FCz", strength: 0.71, band: "mu" },
      { source: "CP4", target: "Pz", strength: 0.64, band: "beta" },
    ];
  }
  if (mentalState === "right_hand") {
    return [
      { source: "C3", target: "FC3", strength: 0.94, band: "mu" },
      { source: "C3", target: "CP3", strength: 0.89, band: "beta" },
      { source: "C3", target: "Cz", strength: 0.82, band: "mu" },
      { source: "C3", target: "C4", strength: 0.76, band: "beta" },
      { source: "FC3", target: "FCz", strength: 0.71, band: "mu" },
      { source: "CP3", target: "Pz", strength: 0.64, band: "beta" },
    ];
  }
  if (mentalState === "p300_target") {
    return [
      { source: "Pz", target: "CPz", strength: 0.96, band: "p300" },
      { source: "Pz", target: "P3", strength: 0.88, band: "p300" },
      { source: "Pz", target: "P4", strength: 0.88, band: "p300" },
      { source: "CPz", target: "Cz", strength: 0.84, band: "p300" },
      { source: "Cz", target: "Fz", strength: 0.75, band: "p300" },
      { source: "Oz", target: "Pz", strength: 0.79, band: "p300" },
    ];
  }
  if (mentalState === "focus_gamma") {
    return [
      { source: "Fz", target: "F3", strength: 0.91, band: "gamma" },
      { source: "Fz", target: "F4", strength: 0.91, band: "gamma" },
      { source: "F3", target: "P3", strength: 0.84, band: "gamma" },
      { source: "F4", target: "P4", strength: 0.84, band: "gamma" },
      { source: "FCz", target: "Pz", strength: 0.78, band: "beta" },
    ];
  }
  return [
    { source: "Oz", target: "O1", strength: 0.9, band: "mu" },
    { source: "Oz", target: "O2", strength: 0.9, band: "mu" },
    { source: "POz", target: "Pz", strength: 0.76, band: "mu" },
    { source: "O1", target: "PO3", strength: 0.72, band: "mu" },
    { source: "O2", target: "PO4", strength: 0.72, band: "mu" },
  ];
}

export function analyzeEeg(params: AnalyzeEegParams = {}): AnalyzeEegResult {
  const mentalState: MentalState = params.mental_state ?? "left_hand";
  const samplingRateHz = params.sampling_rate_hz ?? 256;
  const durationSec = params.duration_sec ?? 2.0;
  const bandpassLowHz = params.bandpass_low_hz ?? 0.5;
  const bandpassHighHz = params.bandpass_high_hz ?? 45.0;
  const notchHz: NotchFreq = params.notch_hz ?? 50;
  const enableFilters = params.enable_filters ?? true;
  const noiseLevel = params.noise_level ?? 0.35;
  const lineNoiseUv = params.line_noise_uv ?? 12.0;
  const seed = params.seed ?? 42;
  const artifactSet = new Set(params.artifact_channels ?? []);

  const nSamples = Math.round(samplingRateHz * durationSec);
  const nperseg = samplingRateHz >= 256 ? 256 : 128;

  const channelsOut: ChannelTelemetry[] = [];
  const waveformLeads: WaveformLead[] = [];
  let globalPsdFilt: number[] = [];
  let globalPsdRaw: number[] = [];
  let freqsRef: number[] = [];
  const filtSignals8: Record<string, number[]> = {};

  for (const el of MONTAGE_64) {
    const hasArtifact = artifactSet.has(el.name);
    const chNoise = noiseLevel + (hasArtifact ? 0.95 : 0.0);
    const chLine = lineNoiseUv + (hasArtifact ? 38.0 : 0.0);
    const { samples: raw, erdPct, p300Uv } = synthesizeChannelSignal(
      el,
      mentalState,
      samplingRateHz,
      nSamples,
      chNoise,
      chLine,
      notchHz,
      seed,
    );
    const proc = enableFilters
      ? applyEegFilterChain(raw, samplingRateHz, bandpassLowHz, bandpassHighHz, notchHz)
      : raw;

    const [freqs, psdProc] = welchPsd(proc, samplingRateHz, nperseg);
    const [, psdRaw] = welchPsd(raw, samplingRateHz, nperseg);

    if (freqsRef.length === 0) {
      freqsRef = freqs;
      globalPsdFilt = new Array<number>(freqs.length).fill(0.0);
      globalPsdRaw = new Array<number>(freqs.length).fill(0.0);
    }
    for (let k = 0; k < freqs.length; k += 1) {
      globalPsdFilt[k] += psdProc[k];
      globalPsdRaw[k] += psdRaw[k];
    }

    const bp = integrateBandpowers(freqs, psdProc);
    let sqSum = 0.0;
    for (let i = 0; i < proc.length; i += 1) sqSum += proc[i] * proc[i];
    const rms = Math.sqrt(sqSum / Math.max(1, proc.length));
    const imp = roundTo(channelImpedanceKohm(el, seed) + (hasArtifact ? 16.5 : 0.0), 2);

    let act = 0.0;
    if (mentalState === "p300_target") {
      act = Math.min(1.0, Math.max(0.0, p300Uv / 14.5));
    } else if (mentalState === "left_hand" || mentalState === "right_hand") {
      act = Math.min(1.0, Math.max(0.0, (Math.abs(erdPct) / 55.0) * 0.85 + Math.min(0.15, bp.beta / 80.0)));
    } else if (mentalState === "focus_gamma") {
      act = Math.min(1.0, Math.max(0.0, bp.gamma / 28.0));
    } else {
      act = Math.min(1.0, Math.max(0.0, bp.alpha / 140.0));
    }

    channelsOut.push({
      index: el.index,
      name: el.name,
      lobe: el.lobe,
      hemisphere: el.hemisphere,
      x: el.x,
      y: el.y,
      z: el.z,
      rms_uv: roundTo(rms, 3),
      alpha_power: bp.alpha,
      beta_power: bp.beta,
      erd_pct: erdPct,
      p300_uv: p300Uv,
      impedance_kohm: imp,
      normalized_activity: roundTo(act, 4),
      status: imp <= 12.0 ? "good" : "warning",
    });

    if (CLINICAL_8_LEADS.includes(el.name)) {
      filtSignals8[el.name] = proc;
    }
  }

  const chCount = MONTAGE_64.length;
  globalPsdFilt = globalPsdFilt.map((v) => v / chCount);
  globalPsdRaw = globalPsdRaw.map((v) => v / chCount);

  const globalBp = integrateBandpowers(freqsRef, globalPsdFilt);
  const totalBp = globalBp.delta + globalBp.theta + globalBp.alpha + globalBp.beta + globalBp.gamma || 1e-9;
  const relBp: BandPowers = {
    delta: roundTo((globalBp.delta / totalBp) * 100.0, 2),
    theta: roundTo((globalBp.theta / totalBp) * 100.0, 2),
    alpha: roundTo((globalBp.alpha / totalBp) * 100.0, 2),
    beta: roundTo((globalBp.beta / totalBp) * 100.0, 2),
    gamma: roundTo((globalBp.gamma / totalBp) * 100.0, 2),
  };

  const bandEntries = Object.entries(globalBp) as Array<[keyof BandPowers, number]>;
  const dominantBand = bandEntries.reduce((best, cur) => (cur[1] > best[1] ? cur : best))[0];

  let peakAlphaF = 10.0;
  let peakAlphaVal = -1.0;
  for (let i = 0; i < freqsRef.length; i += 1) {
    if (freqsRef[i] >= 8.0 && freqsRef[i] <= 13.0 && globalPsdFilt[i] > peakAlphaVal) {
      peakAlphaVal = globalPsdFilt[i];
      peakAlphaF = freqsRef[i];
    }
  }

  let notchBin = 0;
  let bestDist = Infinity;
  for (let i = 0; i < freqsRef.length; i += 1) {
    const d = Math.abs(freqsRef[i] - notchHz);
    if (d < bestDist) {
      bestDist = d;
      notchBin = i;
    }
  }
  const rawNotchP = Math.max(globalPsdRaw[notchBin], 1e-12);
  const filtNotchP = Math.max(globalPsdFilt[notchBin], 1e-12);
  const notchAttDb = enableFilters ? roundTo(Math.max(0.0, 10.0 * Math.log10(rawNotchP / filtNotchP)), 2) : 0.0;

  const displayPts = Math.min(160, nSamples);
  const step = nSamples / displayPts;
  const waveformTimeMs: number[] = [];
  for (let i = 0; i < displayPts; i += 1) {
    waveformTimeMs.push(roundTo((Math.floor(i * step) / samplingRateHz) * 1000.0, 2));
  }
  for (const leadName of CLINICAL_8_LEADS) {
    const sig = filtSignals8[leadName];
    const spec = MONTAGE_BY_NAME[leadName];
    let sq = 0.0;
    for (let i = 0; i < sig.length; i += 1) sq += sig[i] * sig[i];
    const rmsLead = Math.sqrt(sq / Math.max(1, sig.length));
    const sampled: number[] = [];
    for (let i = 0; i < displayPts; i += 1) {
      sampled.push(roundTo(sig[Math.floor(i * step)], 3));
    }
    waveformLeads.push({
      channel: leadName,
      lobe: spec.lobe,
      rms_uv: roundTo(rmsLead, 3),
      samples_uv: sampled,
    });
  }

  const psdCurve: PsdPoint[] = [];
  for (let i = 0; i < freqsRef.length; i += 1) {
    if (freqsRef[i] <= 80.0) {
      psdCurve.push({
        freq_hz: roundTo(freqsRef[i], 2),
        power_uv2_hz: roundTo(globalPsdFilt[i], 4),
        raw_power_uv2_hz: roundTo(globalPsdRaw[i], 4),
      });
    }
  }

  const meanImp = roundTo(
    channelsOut.reduce((acc, c) => acc + c.impedance_kohm, 0) / channelsOut.length,
    2,
  );
  const goodCnt = channelsOut.filter((c) => c.status === "good").length;
  const sigQuality = roundTo(
    Math.min(99.6, Math.max(55.0, (goodCnt / 64.0) * 100.0 - noiseLevel * 6.5 + (enableFilters ? 4.0 : -12.0))),
    2,
  );

  return {
    mental_state: mentalState,
    sampling_rate_hz: samplingRateHz,
    sample_count: nSamples,
    channel_count: MONTAGE_64.length,
    filters_applied: enableFilters,
    bandpass_hz: [bandpassLowHz, bandpassHighHz],
    notch_hz: notchHz,
    notch_attenuation_db: notchAttDb,
    mean_impedance_kohm: meanImp,
    signal_quality_pct: sigQuality,
    dominant_band: dominantBand,
    peak_alpha_freq_hz: roundTo(peakAlphaF, 2),
    global_bandpower_uv2: globalBp,
    relative_bandpower_pct: relBp,
    psd_curve: psdCurve,
    waveform_time_ms: waveformTimeMs,
    waveform_leads: waveformLeads,
    channels: channelsOut,
    neural_arcs: computeNeuralArcs(mentalState),
  };
}

// ---------- Linear Algebra for Real 8x8 Common Spatial Patterns (CSP) ----------

function matMul(a: number[][], b: number[][]): number[][] {
  const n = a.length;
  const m = b[0].length;
  const p = b.length;
  const out = Array.from({ length: n }, () => new Array<number>(m).fill(0.0));
  for (let i = 0; i < n; i += 1) {
    for (let k = 0; k < p; k += 1) {
      const aik = a[i][k];
      for (let j = 0; j < m; j += 1) {
        out[i][j] += aik * b[k][j];
      }
    }
  }
  return out;
}

function matTranspose(a: number[][]): number[][] {
  const rows = a.length;
  const cols = a[0].length;
  return Array.from({ length: cols }, (_, c) => Array.from({ length: rows }, (__, r) => a[r][c]));
}

export function jacobiEigenSymmetric(matrix: number[][], maxIter = 80): [number[], number[][]] {
  const n = matrix.length;
  const a = matrix.map((row) => [...row]);
  const v: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j): number => (i === j ? 1.0 : 0.0)),
  );

  for (let iter = 0; iter < maxIter; iter += 1) {
    let p = 0;
    let q = 1;
    let maxVal = 0.0;
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const val = Math.abs(a[i][j]);
        if (val > maxVal) {
          maxVal = val;
          p = i;
          q = j;
        }
      }
    }
    if (maxVal < 1e-11) break;

    const app = a[p][p];
    const aqq = a[q][q];
    const apq = a[p][q];
    const tau = (aqq - app) / (2.0 * apq);
    const t = tau >= 0.0 ? 1.0 / (tau + Math.sqrt(1.0 + tau * tau)) : -1.0 / (-tau + Math.sqrt(1.0 + tau * tau));
    const c = 1.0 / Math.sqrt(1.0 + t * t);
    const s = t * c;

    a[p][p] = app - t * apq;
    a[q][q] = aqq + t * apq;
    a[p][q] = 0.0;
    a[q][p] = 0.0;

    for (let k = 0; k < n; k += 1) {
      if (k !== p && k !== q) {
        const akp = a[k][p];
        const akq = a[k][q];
        a[k][p] = c * akp - s * akq;
        a[p][k] = a[k][p];
        a[k][q] = s * akp + c * akq;
        a[q][k] = a[k][q];
      }
    }
    for (let k = 0; k < n; k += 1) {
      const vkp = v[k][p];
      const vkq = v[k][q];
      v[k][p] = c * vkp - s * vkq;
      v[k][q] = s * vkp + c * vkq;
    }
  }

  const evals = Array.from({ length: n }, (_, i) => a[i][i]);
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => evals[y] - evals[x]);
  const sortedEvals = order.map((i) => evals[i]);
  const sortedVecs = Array.from({ length: n }, (_, r) => order.map((i) => v[r][i]));
  return [sortedEvals, sortedVecs];
}

function normalizedCovariance(signals: number[][]): number[][] {
  const c = signals.length;
  const t = signals[0].length;
  const cov = Array.from({ length: c }, () => new Array<number>(c).fill(0.0));
  const centered = signals.map((row) => {
    const mean = row.reduce((a, b) => a + b, 0) / t;
    return row.map((v) => v - mean);
  });
  let trace = 0.0;
  for (let i = 0; i < c; i += 1) {
    for (let j = i; j < c; j += 1) {
      let dot = 0.0;
      for (let k = 0; k < t; k += 1) dot += centered[i][k] * centered[j][k];
      dot /= Math.max(1, t - 1);
      cov[i][j] = dot;
      cov[j][i] = dot;
    }
    trace += cov[i][i];
  }
  const safeTrace = Math.max(trace, 1e-9);
  for (let i = 0; i < c; i += 1) {
    for (let j = 0; j < c; j += 1) cov[i][j] /= safeTrace;
    cov[i][i] += 1e-6;
  }
  return cov;
}

export function computeWolpawItr(numClasses: number, accuracy: number, trialDurationSec: number): number {
  if (numClasses < 2 || trialDurationSec <= 0.0) return 0.0;
  const p = Math.max(0.0, Math.min(1.0, accuracy));
  const chance = 1.0 / numClasses;
  if (p <= chance) return 0.0;
  let bitsPerTrial: number;
  if (p >= 0.999999) {
    bitsPerTrial = Math.log2(numClasses);
  } else {
    bitsPerTrial =
      Math.log2(numClasses) + p * Math.log2(p) + (1.0 - p) * Math.log2((1.0 - p) / (numClasses - 1.0));
  }
  return roundTo(Math.max(0.0, bitsPerTrial * (60.0 / trialDurationSec)), 2);
}

function generateMotorStripSignals(
  mentalState: MentalState,
  fs: number,
  nSamples: number,
  noiseLevel: number,
  lowHz: number,
  highHz: number,
  seed: number,
): number[][] {
  return MOTOR_CSP_CHANNELS.map((chName) => {
    const el = MONTAGE_BY_NAME[chName];
    const { samples: raw } = synthesizeChannelSignal(el, mentalState, fs, nSamples, noiseLevel, 10.0, 50, seed);
    return applyEegFilterChain(raw, fs, lowHz, highHz, 50.0);
  });
}

export function decodeMotorImagery(params: MotorImageryParams = {}): MotorImageryResult {
  const intendedClass = params.intended_class ?? "left_hand";
  const trialDurationSec = params.trial_duration_sec ?? 4.0;
  const noiseLevel = params.noise_level ?? 0.35;
  const bandpassLowHz = params.bandpass_low_hz ?? 8.0;
  const bandpassHighHz = params.bandpass_high_hz ?? 30.0;
  const seed = params.seed ?? 108;

  const fs = 256;
  const nSamples = 512;

  const refLeft = generateMotorStripSignals("left_hand", fs, nSamples, 0.15, bandpassLowHz, bandpassHighHz, 701);
  const refRight = generateMotorStripSignals("right_hand", fs, nSamples, 0.15, bandpassLowHz, bandpassHighHz, 702);
  const refRest = generateMotorStripSignals("rest", fs, nSamples, 0.15, bandpassLowHz, bandpassHighHz, 703);

  const covL = normalizedCovariance(refLeft);
  const covR = normalizedCovariance(refRight);
  const covC = Array.from({ length: 8 }, (_, i) => Array.from({ length: 8 }, (__, j) => covL[i][j] + covR[i][j]));

  const [evalsC, evecsC] = jacobiEigenSymmetric(covC);
  const uT = matTranspose(evecsC);
  const pMat = Array.from({ length: 8 }, (_, i) =>
    Array.from({ length: 8 }, (__, j) => uT[i][j] / Math.sqrt(Math.max(evalsC[i], 1e-8))),
  );

  const sL = matMul(matMul(pMat, covL), matTranspose(pMat));
  const [, bMat] = jacobiEigenSymmetric(sL);
  const wMat = matMul(matTranspose(bMat), pMat);

  const selectedRows = [0, 1, 6, 7];
  const filters4 = selectedRows.map((r) => {
    const row = wMat[r];
    const norm = Math.sqrt(row.reduce((a, v) => a + v * v, 0)) || 1.0;
    return row.map((v) => v / norm);
  });

  const cspLogVars = (sigs: number[][]): number[] => {
    const vars = filters4.map((wRow) => {
      const proj = new Array<number>(nSamples);
      let meanP = 0.0;
      for (let k = 0; k < nSamples; k += 1) {
        let sum = 0.0;
        for (let c = 0; c < 8; c += 1) sum += wRow[c] * sigs[c][k];
        proj[k] = sum;
        meanP += sum;
      }
      meanP /= nSamples;
      let varP = 0.0;
      for (let k = 0; k < nSamples; k += 1) {
        const d = proj[k] - meanP;
        varP += d * d;
      }
      return Math.max(varP / Math.max(1, nSamples - 1), 1e-9);
    });
    const varSum = vars.reduce((a, b) => a + b, 0);
    return vars.map((v) => roundTo(Math.log(v / varSum), 4));
  };

  const trialSigs = generateMotorStripSignals(
    intendedClass,
    fs,
    nSamples,
    noiseLevel,
    bandpassLowHz,
    bandpassHighHz,
    seed,
  );

  const restLogVars = cspLogVars(refRest);
  const logVars = cspLogVars(trialSigs);

  const bandPwr = (sig: number[]): BandPowers => {
    const [f, p] = welchPsd(sig, fs, 256);
    return integrateBandpowers(f, p);
  };

  const c3RestBp = bandPwr(refRest[3]);
  const c4RestBp = bandPwr(refRest[4]);
  const c3TrialBp = bandPwr(trialSigs[3]);
  const c4TrialBp = bandPwr(trialSigs[4]);

  const c3MuErd = roundTo(((c3TrialBp.alpha - c3RestBp.alpha) / Math.max(c3RestBp.alpha, 1e-6)) * 100.0, 2);
  const c4MuErd = roundTo(((c4TrialBp.alpha - c4RestBp.alpha) / Math.max(c4RestBp.alpha, 1e-6)) * 100.0, 2);
  const c3BetaErd = roundTo(((c3TrialBp.beta - c3RestBp.beta) / Math.max(c3RestBp.beta, 1e-6)) * 100.0, 2);
  const c4BetaErd = roundTo(((c4TrialBp.beta - c4RestBp.beta) / Math.max(c4RestBp.beta, 1e-6)) * 100.0, 2);

  const c3Comb = 0.65 * c3MuErd + 0.35 * c3BetaErd;
  const c4Comb = 0.65 * c4MuErd + 0.35 * c4BetaErd;
  const lateralityIdx = roundTo((c3Comb - c4Comb) / (Math.abs(c3Comb) + Math.abs(c4Comb) + 15.0), 4);

  const restContrast = restLogVars[0] + restLogVars[1] - (restLogVars[2] + restLogVars[3]);
  const rawContrast = logVars[0] + logVars[1] - (logVars[2] + logVars[3]);
  const cspContrast = rawContrast - restContrast;

  const scoreLeft = 1.45 * cspContrast + 2.8 * lateralityIdx;
  const scoreRight = -1.45 * cspContrast - 2.8 * lateralityIdx;
  const scoreRest = 1.95 - 3.0 * Math.abs(lateralityIdx) - 0.55 * Math.abs(cspContrast);

  const invTemp = 1.35 / Math.max(0.45, 0.75 + 0.5 * noiseLevel);
  const rawLogits = [scoreLeft * invTemp, scoreRight * invTemp, scoreRest * invTemp];
  const mLogit = Math.max(...rawLogits);
  const exps = rawLogits.map((x) => Math.exp(x - mLogit));
  const eSum = exps.reduce((a, b) => a + b, 0);

  const probs: Record<"left_hand" | "right_hand" | "rest", number> = {
    left_hand: roundTo(exps[0] / eSum, 4),
    right_hand: roundTo(exps[1] / eSum, 4),
    rest: roundTo(exps[2] / eSum, 4),
  };

  const probEntries = Object.entries(probs) as Array<["left_hand" | "right_hand" | "rest", number]>;
  const predicted = probEntries.reduce((best, cur) => (cur[1] > best[1] ? cur : best))[0];

  let baseAcc = 0.962 - 0.14 * (noiseLevel - 0.2);
  if (predicted !== intendedClass) baseAcc = Math.min(baseAcc, 0.64);
  const estAcc = roundTo(Math.max(0.5, Math.min(0.985, baseAcc)), 4);
  const itr = computeWolpawItr(3, estAcc, trialDurationSec);

  const cspWeights: CspFilterWeight[] = MOTOR_CSP_CHANNELS.map((chName, idx) => {
    const chRest = bandPwr(refRest[idx]);
    const chTr = bandPwr(trialSigs[idx]);
    const chErd = roundTo(((chTr.alpha - chRest.alpha) / Math.max(chRest.alpha, 1e-6)) * 100.0, 2);
    return {
      channel: chName,
      weight_left_mi: roundTo(filters4[0][idx], 4),
      weight_right_mi: roundTo(filters4[3][idx], 4),
      erd_pct: chErd,
    };
  });

  return {
    intended_class: intendedClass,
    predicted_class: predicted,
    is_correct: predicted === intendedClass,
    probabilities: probs,
    c3_mu_erd_pct: c3MuErd,
    c4_mu_erd_pct: c4MuErd,
    c3_beta_erd_pct: c3BetaErd,
    c4_beta_erd_pct: c4BetaErd,
    laterality_index: lateralityIdx,
    csp_log_variance: logVars,
    csp_weights: cspWeights,
    estimated_accuracy: estAcc,
    itr_bits_per_min: itr,
    trial_duration_sec: trialDurationSec,
  };
}

export function runP300Speller(params: P300SpellerParams = {}): P300SpellerResult {
  const sym = (params.target_symbol ?? "C").toUpperCase();
  const flashRepetitions = params.flash_repetitions ?? 6;
  const stimulusSoaMs = params.stimulus_soa_ms ?? 175;
  const noiseLevel = params.noise_level ?? 0.45;
  const seed = params.seed ?? 300;

  let targetRow = 0;
  let targetCol = 0;
  for (let r = 0; r < 6; r += 1) {
    for (let c = 0; c < 6; c += 1) {
      if (P300_MATRIX[r][c] === sym) {
        targetRow = r;
        targetCol = c;
      }
    }
  }

  const rng = mulberry32((seed * 4099 + targetRow * 97 + targetCol * 31 + flashRepetitions * 13) >>> 0);

  const nPts = 256;
  const dtMs = 1000.0 / 256.0;
  const noiseScale = (noiseLevel * 3.2) / Math.sqrt(flashRepetitions);
  const p300LatencyShift = (rng() - 0.5) * 16.0;
  const p300Center = 302.0 + p300LatencyShift;
  const p300Gain = 12.6 + (rng() - 0.5) * 1.4;

  const erpWaveform: ErpSample[] = [];
  let preStimSqSum = 0.0;
  let preStimCnt = 0;
  let peakAmp = -999.0;
  let peakLat = 300.0;
  let arT = 0.0;
  let arNt = 0.0;

  for (let i = 0; i < nPts; i += 1) {
    const tMs = -200.0 + i * dtMs;
    const n100 = -2.1 * Math.exp(-Math.pow(tMs - 105.0, 2) / (2.0 * 18.0 * 18.0));
    const p200 = 2.3 * Math.exp(-Math.pow(tMs - 188.0, 2) / (2.0 * 24.0 * 24.0));
    const n200 = -1.7 * Math.exp(-Math.pow(tMs - 232.0, 2) / (2.0 * 18.0 * 18.0));
    const p300 = p300Gain * Math.exp(-Math.pow(tMs - p300Center, 2) / (2.0 * 44.0 * 44.0));
    const lateNeg = -1.3 * Math.exp(-Math.pow(tMs - 520.0, 2) / (2.0 * 70.0 * 70.0));

    arT = 0.72 * arT + 0.28 * gaussianSample(rng) * noiseScale * 2.2;
    arNt = 0.72 * arNt + 0.28 * gaussianSample(rng) * noiseScale * 1.8;

    const yTarget = n100 + p200 + n200 + p300 + lateNeg + arT;
    const yNontarget = 0.75 * n100 + 0.65 * p200 + arNt;

    if (tMs < 0.0) {
      preStimSqSum += yTarget * yTarget;
      preStimCnt += 1;
    }
    if (tMs >= 240.0 && tMs <= 420.0 && yTarget > peakAmp) {
      peakAmp = yTarget;
      peakLat = tMs;
    }
    if (i % 2 === 0) {
      erpWaveform.push({
        time_ms: roundTo(tMs, 2),
        target_uv: roundTo(yTarget, 3),
        nontarget_uv: roundTo(yNontarget, 3),
      });
    }
  }

  const preRms = Math.sqrt(preStimSqSum / Math.max(1, preStimCnt));
  const snrDb = roundTo(20.0 * Math.log10(Math.max(peakAmp, 0.1) / Math.max(preRms, 0.15)), 2);

  const rowScores: number[] = [];
  const colScores: number[] = [];
  const scoreSigma = (noiseLevel * 2.3) / Math.sqrt(flashRepetitions);
  for (let r = 0; r < 6; r += 1) {
    const base = r === targetRow ? peakAmp * 0.88 : 1.4;
    rowScores.push(roundTo(base + gaussianSample(rng) * scoreSigma, 3));
  }
  for (let c = 0; c < 6; c += 1) {
    const base = c === targetCol ? peakAmp * 0.86 : 1.3;
    colScores.push(roundTo(base + gaussianSample(rng) * scoreSigma, 3));
  }

  let decodedRow = 0;
  let decodedCol = 0;
  for (let r = 1; r < 6; r += 1) {
    if (rowScores[r] > rowScores[decodedRow]) decodedRow = r;
  }
  for (let c = 1; c < 6; c += 1) {
    if (colScores[c] > colScores[decodedCol]) decodedCol = c;
  }
  const decodedSymbol = P300_MATRIX[decodedRow][decodedCol];

  const rMax = Math.max(...rowScores);
  const rExps = rowScores.map((s) => Math.exp((s - rMax) * 0.55));
  const rProb = rExps[decodedRow] / rExps.reduce((a, b) => a + b, 0);
  const cMax = Math.max(...colScores);
  const cExps = colScores.map((s) => Math.exp((s - cMax) * 0.55));
  const cProb = cExps[decodedCol] / cExps.reduce((a, b) => a + b, 0);
  const confidence = roundTo(Math.min(0.996, rProb * cProb), 4);

  const selectionTimeSec = roundTo((12 * flashRepetitions * stimulusSoaMs) / 1000.0, 2);
  const snrLin = (peakAmp / Math.max(noiseLevel * 3.5, 0.5)) * Math.sqrt(flashRepetitions);
  const spellerAcc = roundTo(Math.min(0.992, Math.max(0.28, 1.0 - Math.exp(-0.52 * snrLin))), 4);
  const itr = computeWolpawItr(36, spellerAcc, selectionTimeSec);

  return {
    matrix: P300_MATRIX.map((row) => [...row]),
    target_symbol: sym,
    decoded_symbol: decodedSymbol,
    target_row: targetRow,
    target_col: targetCol,
    decoded_row: decodedRow,
    decoded_col: decodedCol,
    is_correct: decodedSymbol === sym,
    confidence,
    peak_amplitude_uv: roundTo(peakAmp, 3),
    peak_latency_ms: roundTo(peakLat, 2),
    snr_db: snrDb,
    flash_repetitions: flashRepetitions,
    stimulus_soa_ms: stimulusSoaMs,
    selection_time_sec: selectionTimeSec,
    speller_accuracy: spellerAcc,
    itr_bits_per_min: itr,
    row_scores: rowScores,
    col_scores: colScores,
    erp_waveform: erpWaveform,
    topography_pz_uv: roundTo(peakAmp, 3),
  };
}

// Pure synchronous FIPS 180-4 SHA-256 for deterministic BIDS integrity checksums
function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const k = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + k[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, "0")).join("");
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function exportBidsMetadata(params: ExportBidsParams = {}): ExportBidsResult {
  const subjectId = params.subject_id ?? "sub-01";
  const sessionId = params.session_id ?? "ses-01";
  const taskName: ParadigmName = params.task_name ?? "motor_imagery";
  const samplingRateHz = params.sampling_rate_hz ?? 256;
  const bandpassLowHz = params.bandpass_low_hz ?? 0.5;
  const bandpassHighHz = params.bandpass_high_hz ?? 45.0;
  const notchHz: NotchFreq = params.notch_hz ?? 50;
  const mentalState: MentalState = params.mental_state ?? "left_hand";
  const seed = params.seed ?? 42;

  const prefix = `${subjectId}_${sessionId}_task-${taskName}`;
  const channels: BidsChannelRow[] = [];
  let goodCount = 0;
  let badCount = 0;

  for (const el of MONTAGE_64) {
    const imp = channelImpedanceKohm(el, seed);
    const status = imp <= 20.0 ? "good" : "bad";
    if (status === "good") goodCount += 1;
    else badCount += 1;
    channels.push({
      name: el.name,
      type: "EEG",
      units: "uV",
      low_cutoff: bandpassLowHz,
      high_cutoff: bandpassHighHz,
      notch: notchHz,
      sampling_frequency: samplingRateHz,
      impedance_kohm: imp,
      status,
    });
  }

  const events: BidsEventRow[] = [
    { onset_sec: 0.0, duration_sec: 2.0, trial_type: "baseline_rest", value: 100 },
    { onset_sec: 2.0, duration_sec: 4.0, trial_type: `cue_${mentalState}`, value: 201 },
    { onset_sec: 6.5, duration_sec: 0.8, trial_type: "p300_oddball_target", value: 300 },
    { onset_sec: 8.0, duration_sec: 2.0, trial_type: "inter_trial_rest", value: 101 },
  ];

  const eegSidecar: Record<string, unknown> = {
    TaskName: taskName,
    SamplingFrequency: samplingRateHz,
    PowerLineFrequency: notchHz,
    EEGReference: "Common Average Reference (CAR)",
    EEGPlacementScheme: "International 10-10 (64-Channel Clinical Cap)",
    EEGChannelCount: MONTAGE_64.length,
    SoftwareFilters: {
      Bandpass: { LowCutoffHz: bandpassLowHz, HighCutoffHz: bandpassHighHz, ZeroPhase: true },
      Notch: { CenterHz: notchHz, QFactor: 6.0, ZeroPhase: true },
    },
    RecordingType: "continuous",
    Manufacturer: "Cortex Neuro BCI v3.0 Synthetic Acquisition Twin",
    CapManufacturersModelName: "Clinical-64-AgAgCl-WetGel",
    ActiveMentalState: mentalState,
  };

  const edfHeader: EdfPlusHeader = {
    format_version: "0",
    patient_id: `${subjectId} X X CortexClinicalSubject`,
    recording_id: `Startdate 04-DEC-2026 ${sessionId} CortexBCI-v3.0`,
    num_signals: MONTAGE_64.length,
    sampling_rate_hz: samplingRateHz,
    physical_dimension: "uV",
    digital_min: -32768,
    digital_max: 32767,
    physical_min_uv: -500.0,
    physical_max_uv: 500.0,
    prefiltering: `HP:${bandpassLowHz}Hz LP:${bandpassHighHz}Hz N:${notchHz}Hz`,
  };

  const digest = sha256Hex(
    canonicalJson({ sidecar: eegSidecar, channels, events, edf: edfHeader }),
  );

  return {
    bids_version: "1.9.0",
    dataset_name: "Cortex Neuro BCI 64-Channel Clinical EEG Dataset",
    eeg_json_filename: `${prefix}_eeg.json`,
    channels_tsv_filename: `${prefix}_channels.tsv`,
    events_tsv_filename: `${prefix}_events.tsv`,
    eeg_sidecar: eegSidecar,
    channels,
    events,
    edf_plus_header: edfHeader,
    good_channel_count: goodCount,
    bad_channel_count: badCount,
    sha256_checksum: digest,
  };
}

export function formatChannelsTsv(channels: ReadonlyArray<BidsChannelRow>): string {
  const header = "name\ttype\tunits\tlow_cutoff\thigh_cutoff\tnotch\tsampling_frequency\timpedance_kohm\tstatus";
  const rows = channels.map(
    (c) =>
      `${c.name}\t${c.type}\t${c.units}\t${c.low_cutoff}\t${c.high_cutoff}\t${c.notch}\t${c.sampling_frequency}\t${c.impedance_kohm}\t${c.status}`,
  );
  return [header, ...rows].join("\n");
}

export function formatEventsTsv(events: ReadonlyArray<BidsEventRow>): string {
  const header = "onset\tduration\ttrial_type\tvalue";
  const rows = events.map((e) => `${e.onset_sec}\t${e.duration_sec}\t${e.trial_type}\t${e.value}`);
  return [header, ...rows].join("\n");
}

// ---------- Wave 11 Clinical Neuro-BCI Extensions (1:1 Parity w/ Python) ----------

export interface ButterworthPoint {
  freq_hz: number;
  magnitude_linear: number;
  single_pass_db: number;
  zero_phase_db: number;
  zero_phase_group_delay_samples: number;
}

export interface ButterworthParams {
  low_hz?: number;
  high_hz?: number;
  sampling_rate_hz?: number;
  notch_hz?: number | null;
  eval_freqs_hz?: ReadonlyArray<number>;
}

export interface ButterworthResult {
  order: number;
  sampling_rate_hz: number;
  low_hz: number;
  high_hz: number;
  notch_hz: number | null;
  center_freq_hz: number;
  center_gain_db: number;
  cutoff_low_single_db: number;
  cutoff_high_single_db: number;
  cutoff_low_zero_phase_db: number;
  cutoff_high_zero_phase_db: number;
  notch_rejection_db: number;
  response_curve: ButterworthPoint[];
}

export interface KalmanCursorParams {
  target_angle_deg?: number;
  target_radius_mm?: number;
  steps?: number;
  dt_sec?: number;
  noise_level?: number;
  seed?: number;
}

export interface KalmanTrajectoryStep {
  t_sec: number;
  true_x: number;
  true_y: number;
  decoded_x: number;
  decoded_y: number;
  vx: number;
  vy: number;
  gain_vel: number;
}

export interface KalmanCursorResult {
  target_angle_deg: number;
  target_x_mm: number;
  target_y_mm: number;
  steps: number;
  dt_sec: number;
  steady_state_gain_pos: number;
  steady_state_gain_vel: number;
  trace_covariance_p: number;
  trajectory_mse_mm2: number;
  raw_obs_mse_mm2: number;
  mse_reduction_pct: number;
  velocity_r2: number;
  endpoint_error_mm: number;
  target_acquired: boolean;
  trajectory: KalmanTrajectoryStep[];
}

export interface SpikeSortingParams {
  mental_state?: MentalState;
  noise_level?: number;
  thread_count?: number;
  sites_per_thread?: number;
  seed?: number;
}

export interface SpikePcaPoint {
  pc1: number;
  pc2: number;
}

export interface SortedUnitTelemetry {
  unit_id: string;
  cell_class: string;
  peak_to_peak_uv: number;
  trough_uv: number;
  snr_db: number;
  firing_rate_hz: number;
  isi_violation_pct: number;
  isolation_distance: number;
  mean_waveform_uv: number[];
  pca_points: SpikePcaPoint[];
}

export interface SpikeSortingResult {
  mental_state: MentalState;
  sampling_rate_hz: number;
  thread_count: number;
  sites_per_thread: number;
  total_sites: number;
  active_yield_pct: number;
  noise_sigma_mad_uv: number;
  detection_threshold_uv: number;
  mean_snr_db: number;
  sorted_units_count: number;
  population_accuracy: number;
  population_itr_bits_per_min: number;
  waveform_time_ms: number[];
  units: SortedUnitTelemetry[];
}

export const DEFAULT_BUTTERWORTH_FREQS_HZ: ReadonlyArray<number> = [
  0.5, 2.0, 4.0, 8.0, 10.0, 12.0, 16.0, 20.0, 30.0, 40.0, 50.0, 60.0, 80.0,
];

function evalBiquadMagSq(coeffs: BiquadCoeffs, freqHz: number, fs: number): number {
  const [b0, b1, b2, a1, a2] = coeffs;
  const w = (TWO_PI * freqHz) / fs;
  const c1 = Math.cos(w);
  const s1 = Math.sin(w);
  const c2 = Math.cos(2.0 * w);
  const s2 = Math.sin(2.0 * w);
  const numRe = b0 + b1 * c1 + b2 * c2;
  const numIm = -(b1 * s1 + b2 * s2);
  const denRe = 1.0 + a1 * c1 + a2 * c2;
  const denIm = -(a1 * s1 + a2 * s2);
  const numMag2 = numRe * numRe + numIm * numIm;
  const denMag2 = Math.max(denRe * denRe + denIm * denIm, 1e-18);
  return numMag2 / denMag2;
}

export function butterworthBandpassResponse(params: ButterworthParams = {}): ButterworthResult {
  const lowHz = params.low_hz ?? 8.0;
  const highHz = params.high_hz ?? 30.0;
  const fs = params.sampling_rate_hz ?? 256.0;
  const notchHz = params.notch_hz === undefined ? 50.0 : params.notch_hz;
  const evalFreqs = params.eval_freqs_hz ?? DEFAULT_BUTTERWORTH_FREQS_HZ;

  const qButter = 0.7071067811865476;
  const hp = biquadCoeffs("highpass", lowHz, fs, qButter);
  const lp = biquadCoeffs("lowpass", highHz, fs, qButter);
  const nt = notchHz !== null && notchHz > 0 ? biquadCoeffs("notch", notchHz, fs, 6.0) : null;

  const evalPoint = (f: number): ButterworthPoint => {
    let mag2 = evalBiquadMagSq(hp, f, fs) * evalBiquadMagSq(lp, f, fs);
    if (nt !== null) {
      mag2 *= evalBiquadMagSq(nt, f, fs);
    }
    const mag = Math.sqrt(Math.max(mag2, 1e-18));
    const singleDb = 20.0 * Math.log10(Math.max(mag, 1e-9));
    const zeroPhaseDb = 2.0 * singleDb;
    return {
      freq_hz: roundTo(f, 3),
      magnitude_linear: roundTo(mag, 6),
      single_pass_db: roundTo(singleDb, 4),
      zero_phase_db: roundTo(zeroPhaseDb, 4),
      zero_phase_group_delay_samples: 0.0,
    };
  };

  const points = evalFreqs.map((f) => evalPoint(f));
  const lowPt = evalPoint(lowHz);
  const highPt = evalPoint(highHz);
  const midF = Math.sqrt(lowHz * highHz);
  const midPt = evalPoint(midF);
  const notchRejDb =
    notchHz !== null && notchHz > 0 ? roundTo(Math.max(0.0, -evalPoint(notchHz).zero_phase_db), 4) : 0.0;

  return {
    order: 2,
    sampling_rate_hz: fs,
    low_hz: lowHz,
    high_hz: highHz,
    notch_hz: notchHz,
    center_freq_hz: roundTo(midF, 4),
    center_gain_db: midPt.single_pass_db,
    cutoff_low_single_db: lowPt.single_pass_db,
    cutoff_high_single_db: highPt.single_pass_db,
    cutoff_low_zero_phase_db: lowPt.zero_phase_db,
    cutoff_high_zero_phase_db: highPt.zero_phase_db,
    notch_rejection_db: notchRejDb,
    response_curve: points,
  };
}

export function decodeKalmanCursor(params: KalmanCursorParams = {}): KalmanCursorResult {
  const targetAngleDeg = params.target_angle_deg ?? 45.0;
  const targetRadiusMm = params.target_radius_mm ?? 80.0;
  const steps = params.steps ?? 40;
  const dtSec = params.dt_sec ?? 0.05;
  const noiseLevel = params.noise_level ?? 0.35;
  const seed = params.seed ?? 2026;

  const rng = mulberry32((seed * 7331 + Math.round(targetAngleDeg * 17) + steps * 31) >>> 0);
  const rad = (targetAngleDeg * Math.PI) / 180.0;
  const tx = targetRadiusMm * Math.cos(rad);
  const ty = targetRadiusMm * Math.sin(rad);

  const alphaV = 0.96;
  const wP = 1.2;
  const wV = 210.0;

  const sigmaPos = 14.0 * (0.45 + noiseLevel);
  const sigmaVel = 46.0 * (0.45 + noiseLevel);
  const qP = sigmaPos * sigmaPos;
  const qV = sigmaVel * sigmaVel;

  let pxEst = 0.0;
  let pyEst = 0.0;
  let vxEst = 0.0;
  let vyEst = 0.0;
  let p00 = 16.0;
  let p01 = 0.0;
  let p11 = 400.0;

  let mseKalmanSum = 0.0;
  let mseRawSum = 0.0;

  const trueVxList: number[] = [];
  const trueVyList: number[] = [];
  const decVxList: number[] = [];
  const decVyList: number[] = [];
  const trajectory: KalmanTrajectoryStep[] = [];

  let gainPosFinal = 0.0;
  let gainVelFinal = 0.0;
  const totalDur = Math.max(dtSec * steps, 1e-6);

  for (let k = 1; k <= steps; k += 1) {
    const tau = k / steps;
    const s = 10.0 * Math.pow(tau, 3) - 15.0 * Math.pow(tau, 4) + 6.0 * Math.pow(tau, 5);
    const dsDt = (30.0 * Math.pow(tau, 2) - 60.0 * Math.pow(tau, 3) + 30.0 * Math.pow(tau, 4)) / totalDur;

    const trueX = tx * s;
    const trueY = ty * s;
    const trueVx = tx * dsDt;
    const trueVy = ty * dsDt;

    const obsX = trueX + gaussianSample(rng) * sigmaPos;
    const obsY = trueY + gaussianSample(rng) * sigmaPos;
    const obsVx = trueVx + gaussianSample(rng) * sigmaVel;
    const obsVy = trueVy + gaussianSample(rng) * sigmaVel;

    const pxPred = pxEst + dtSec * vxEst;
    const pyPred = pyEst + dtSec * vyEst;
    const vxPred = alphaV * vxEst;
    const vyPred = alphaV * vyEst;

    const pp00 = p00 + 2.0 * dtSec * p01 + dtSec * dtSec * p11 + wP;
    const pp01 = alphaV * (p01 + dtSec * p11);
    const pp11 = alphaV * alphaV * p11 + wV;

    const s00 = pp00 + qP;
    const s01 = pp01;
    const s11 = pp11 + qV;
    const det = Math.max(s00 * s11 - s01 * s01, 1e-12);
    const inv00 = s11 / det;
    const inv01 = -s01 / det;
    const inv11 = s00 / det;

    const k00 = pp00 * inv00 + pp01 * inv01;
    const k01 = pp00 * inv01 + pp01 * inv11;
    const k10 = pp01 * inv00 + pp11 * inv01;
    const k11 = pp01 * inv01 + pp11 * inv11;

    gainPosFinal = k00;
    gainVelFinal = k11;

    const exP = obsX - pxPred;
    const exV = obsVx - vxPred;
    const eyP = obsY - pyPred;
    const eyV = obsVy - vyPred;

    pxEst = pxPred + k00 * exP + k01 * exV;
    vxEst = vxPred + k10 * exP + k11 * exV;
    pyEst = pyPred + k00 * eyP + k01 * eyV;
    vyEst = vyPred + k10 * eyP + k11 * eyV;

    const n00 = (1.0 - k00) * pp00 - k01 * pp01;
    const n01 = (1.0 - k00) * pp01 - k01 * pp11;
    const n11 = -k10 * pp01 + (1.0 - k11) * pp11;
    p00 = n00;
    p01 = n01;
    p11 = n11;

    const errK = Math.pow(pxEst - trueX, 2) + Math.pow(pyEst - trueY, 2);
    const errR = Math.pow(obsX - trueX, 2) + Math.pow(obsY - trueY, 2);
    mseKalmanSum += errK;
    mseRawSum += errR;

    trueVxList.push(trueVx);
    trueVyList.push(trueVy);
    decVxList.push(vxEst);
    decVyList.push(vyEst);

    trajectory.push({
      t_sec: roundTo(k * dtSec, 3),
      true_x: roundTo(trueX, 3),
      true_y: roundTo(trueY, 3),
      decoded_x: roundTo(pxEst, 3),
      decoded_y: roundTo(pyEst, 3),
      vx: roundTo(vxEst, 3),
      vy: roundTo(vyEst, 3),
      gain_vel: roundTo(gainVelFinal, 5),
    });
  }

  const trajMse = mseKalmanSum / Math.max(1, steps);
  const rawMse = mseRawSum / Math.max(1, steps);
  const mseRed = Math.max(0.0, ((rawMse - trajMse) / Math.max(rawMse, 1e-9)) * 100.0);

  const meanTvx = trueVxList.reduce((a, b) => a + b, 0) / trueVxList.length;
  const meanTvy = trueVyList.reduce((a, b) => a + b, 0) / trueVyList.length;
  let ssTot = 0.0;
  let ssRes = 0.0;
  for (let i = 0; i < trueVxList.length; i += 1) {
    ssTot += Math.pow(trueVxList[i] - meanTvx, 2) + Math.pow(trueVyList[i] - meanTvy, 2);
    ssRes += Math.pow(decVxList[i] - trueVxList[i], 2) + Math.pow(decVyList[i] - trueVyList[i], 2);
  }
  const velR2 = Math.max(0.0, 1.0 - ssRes / Math.max(ssTot, 1e-9));

  const endpointErr = Math.hypot(pxEst - tx, pyEst - ty);
  const traceP = 2.0 * (p00 + p11);

  return {
    target_angle_deg: roundTo(targetAngleDeg, 2),
    target_x_mm: roundTo(tx, 3),
    target_y_mm: roundTo(ty, 3),
    steps,
    dt_sec: dtSec,
    steady_state_gain_pos: roundTo(gainPosFinal, 5),
    steady_state_gain_vel: roundTo(gainVelFinal, 5),
    trace_covariance_p: roundTo(traceP, 4),
    trajectory_mse_mm2: roundTo(trajMse, 4),
    raw_obs_mse_mm2: roundTo(rawMse, 4),
    mse_reduction_pct: roundTo(mseRed, 2),
    velocity_r2: roundTo(velR2, 4),
    endpoint_error_mm: roundTo(endpointErr, 3),
    target_acquired: endpointErr < 18.0,
    trajectory,
  };
}

export function analyzeSpikeSorting(params: SpikeSortingParams = {}): SpikeSortingResult {
  const mentalState: MentalState = params.mental_state ?? "left_hand";
  const noiseLevel = params.noise_level ?? 0.35;
  const threadCount = params.thread_count ?? 64;
  const sitesPerThread = params.sites_per_thread ?? 16;
  const seed = params.seed ?? 1024;

  const rng = mulberry32((seed * 2053 + threadCount * 41 + sitesPerThread * 17) >>> 0);
  const fsHz = 20000;
  const nPts = 48;
  const dtMs = 1000.0 / fsHz;

  const bgSamples: number[] = [];
  for (let i = 0; i < 256; i += 1) {
    bgSamples.push(Math.abs(gaussianSample(rng) * (6.2 * (0.45 + noiseLevel))));
  }
  bgSamples.sort((a, b) => a - b);
  const medianAbs = 0.5 * (bgSamples[127] + bgSamples[128]);
  const sigmaMad = Math.max(medianAbs / 0.6745, 0.5);
  const thresholdUv = roundTo(-4.0 * sigmaMad, 3);

  const rateScaleMap: Record<MentalState, readonly [number, number, number]> = {
    left_hand: [1.42, 1.15, 0.96],
    right_hand: [1.38, 1.12, 0.98],
    p300_target: [1.05, 1.24, 1.18],
    focus_gamma: [1.22, 1.56, 1.04],
    rest: [0.76, 0.82, 0.92],
  };
  const rateScale = rateScaleMap[mentalState];

  const specs: ReadonlyArray<
    readonly [string, string, number, number, number, number, number, number, number, number, number]
  > = [
    ["Unit-1", "Layer-V Pyramidal (RS)", -96.0, 0.72, 0.14, 38.0, 1.28, 0.24, 24.5 * rateScale[0], 0.28, 28.4],
    ["Unit-2", "Fast-Spiking Interneuron (FS)", -72.0, 0.64, 0.1, 48.0, 1.02, 0.16, 36.2 * rateScale[1], 0.42, 21.8],
    ["Unit-3", "Bursting Sensorimotor (IB)", -54.0, 0.86, 0.18, 25.0, 1.48, 0.28, 14.8 * rateScale[2], 0.61, 16.5],
  ];

  const timeMs = Array.from({ length: nPts }, (_, i) => roundTo(i * dtMs, 3));
  const unitsOut: SortedUnitTelemetry[] = [];
  let snrSum = 0.0;
  const cxArr = [-1.8, 0.4, 1.9];
  const cyArr = [1.4, -1.5, 0.6];

  specs.forEach(
    ([uid, label, negAmp, tNeg, wNeg, posAmp, tPos, wPos, baseRate, baseIsi, baseIso], uIdx) => {
      const waveform: number[] = [];
      let minV = 1e9;
      let maxV = -1e9;
      for (let i = 0; i < nPts; i += 1) {
        const t = i * dtMs;
        const depol = negAmp * Math.exp(-Math.pow(t - tNeg, 2) / (2.0 * wNeg * wNeg));
        const repol = posAmp * Math.exp(-Math.pow(t - tPos, 2) / (2.0 * wPos * wPos));
        const preBump = 8.0 * Math.exp(-Math.pow(t - (tNeg - 0.22), 2) / (2.0 * 0.09 * 0.09));
        const v = preBump + depol + repol + gaussianSample(rng) * (sigmaMad * 0.14);
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
        waveform.push(roundTo(v, 3));
      }

      const p2p = maxV - minV;
      const snrDb = 20.0 * Math.log10(Math.max(p2p, 0.1) / (2.0 * sigmaMad));
      snrSum += snrDb;
      const isoDist = Math.max(4.0, baseIso / (0.65 + noiseLevel));
      const isiViol = Math.min(4.9, baseIsi * (0.65 + noiseLevel));

      const spread = 0.22 + 0.18 * noiseLevel;
      const pcaPts: SpikePcaPoint[] = [];
      for (let p = 0; p < 12; p += 1) {
        pcaPts.push({
          pc1: roundTo(cxArr[uIdx] + gaussianSample(rng) * spread, 3),
          pc2: roundTo(cyArr[uIdx] + gaussianSample(rng) * spread, 3),
        });
      }

      unitsOut.push({
        unit_id: uid,
        cell_class: label,
        peak_to_peak_uv: roundTo(p2p, 3),
        trough_uv: roundTo(minV, 3),
        snr_db: roundTo(snrDb, 3),
        firing_rate_hz: roundTo(baseRate, 2),
        isi_violation_pct: roundTo(isiViol, 3),
        isolation_distance: roundTo(isoDist, 2),
        mean_waveform_uv: waveform,
        pca_points: pcaPts,
      });
    },
  );

  const totalSites = threadCount * sitesPerThread;
  const meanSnrDb = snrSum / unitsOut.length;
  const yieldPct = Math.min(98.5, Math.max(58.0, 94.2 - noiseLevel * 14.5));
  const popAcc = Math.min(0.992, Math.max(0.55, 0.978 - 0.12 * noiseLevel));
  const popItr = computeWolpawItr(8, popAcc, 1.5);

  return {
    mental_state: mentalState,
    sampling_rate_hz: fsHz,
    thread_count: threadCount,
    sites_per_thread: sitesPerThread,
    total_sites: totalSites,
    active_yield_pct: roundTo(yieldPct, 2),
    noise_sigma_mad_uv: roundTo(sigmaMad, 4),
    detection_threshold_uv: thresholdUv,
    mean_snr_db: roundTo(meanSnrDb, 3),
    sorted_units_count: unitsOut.length,
    population_accuracy: roundTo(popAcc, 4),
    population_itr_bits_per_min: popItr,
    waveform_time_ms: timeMs,
    units: unitsOut,
  };
}
