import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CLINICAL_8_LEADS,
  MONTAGE_64,
  MONTAGE_BY_NAME,
  MOTOR_CSP_CHANNELS,
  P300_MATRIX,
  analyzeEeg,
  applyEegFilterChain,
  computeWolpawItr,
  decodeMotorImagery,
  exportBidsMetadata,
  fftRadix2,
  formatChannelsTsv,
  formatEventsTsv,
  integrateBandpowers,
  jacobiEigenSymmetric,
  mulberry32,
  runP300Speller,
  welchPsd,
} from "../engine/neuroDsp";
import { TRANSLATIONS } from "../i18n/translations";

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (entry !== "tests" && entry !== "node_modules" && entry !== "dist") {
        results.push(...collectSourceFiles(full));
      }
    } else if (entry.endsWith(".ts") || entry.endsWith(".tsx") || entry.endsWith(".css")) {
      results.push(full);
    }
  }
  return results;
}

describe("1. Python-to-TypeScript 1:1 Golden Parity Vectors", () => {
  it("matches Python Mulberry32 PRNG stream to 10 decimal places", () => {
    const rng = mulberry32(42);
    const expected = [0.6011037519, 0.448290559, 0.8524657935, 0.6697340414, 0.1748138987];
    expected.forEach((exp) => {
      expect(Math.abs(rng() - exp)).toBeLessThan(1e-9);
    });
  });

  it("matches Python analyze_eeg global bandpowers for left_hand seed=42", () => {
    const res = analyzeEeg({ mental_state: "left_hand", seed: 42 });
    expect(Math.abs(res.global_bandpower_uv2.delta - 18.3749)).toBeLessThan(0.01);
    expect(Math.abs(res.global_bandpower_uv2.theta - 14.5417)).toBeLessThan(0.01);
    expect(Math.abs(res.global_bandpower_uv2.alpha - 31.173)).toBeLessThan(0.01);
    expect(Math.abs(res.global_bandpower_uv2.beta - 6.6578)).toBeLessThan(0.01);
    expect(Math.abs(res.global_bandpower_uv2.gamma - 0.8895)).toBeLessThan(0.01);
  });

  it("matches Python 50Hz notch attenuation dB and C4 telemetry", () => {
    const res = analyzeEeg({ mental_state: "left_hand", seed: 42 });
    expect(Math.abs(res.notch_attenuation_db - 59.76)).toBeLessThan(0.05);
    const c4 = res.channels.find((c) => c.name === "C4")!;
    expect(c4.erd_pct).toBeCloseTo(-53.96, 2);
    expect(c4.rms_uv).toBeCloseTo(7.87, 2);
  });

  it("matches Python Motor Imagery CSP classification, laterality, log-var & ITR", () => {
    const mi = decodeMotorImagery({ intended_class: "left_hand", seed: 108 });
    expect(mi.predicted_class).toBe("left_hand");
    expect(mi.laterality_index).toBeCloseTo(0.7559, 3);
    expect(mi.itr_bits_per_min).toBeCloseTo(18.04, 2);
    expect(mi.csp_log_variance[0]).toBeCloseTo(-1.1114, 2);
    expect(mi.csp_log_variance[2]).toBeCloseTo(-2.1927, 2);
  });

  it("matches Python P300 Speller decoded symbol, amplitude, latency & ITR", () => {
    const p300 = runP300Speller({ target_symbol: "C", flash_repetitions: 6, seed: 300 });
    expect(p300.decoded_symbol).toBe("C");
    expect(p300.peak_amplitude_uv).toBeCloseTo(12.236, 2);
    expect(p300.peak_latency_ms).toBeCloseTo(288.28, 2);
    expect(p300.itr_bits_per_min).toBeCloseTo(24.1, 2);
  });
});

describe("2. 64-Channel International 10-10 Montage Geometry", () => {
  it("contains exactly 64 uniquely named clinical electrodes", () => {
    expect(MONTAGE_64).toHaveLength(64);
    const names = new Set(MONTAGE_64.map((e) => e.name));
    expect(names.size).toBe(64);
  });

  it("places every electrode on the unit spherical scalp manifold", () => {
    for (const el of MONTAGE_64) {
      const norm = Math.sqrt(el.x * el.x + el.y * el.y + el.z * el.z);
      expect(Math.abs(norm - 1.0)).toBeLessThan(1e-4);
    }
  });

  it("anchors Cz at the superior vertex (0, 1, 0)", () => {
    const cz = MONTAGE_BY_NAME.Cz;
    expect(Math.abs(cz.x)).toBeLessThan(1e-5);
    expect(Math.abs(cz.y - 1.0)).toBeLessThan(1e-5);
    expect(Math.abs(cz.z)).toBeLessThan(1e-5);
  });

  it("maintains exact bilateral C3/C4 symmetry", () => {
    const c3 = MONTAGE_BY_NAME.C3;
    const c4 = MONTAGE_BY_NAME.C4;
    expect(c3.x).toBeLessThan(0);
    expect(c4.x).toBeGreaterThan(0);
    expect(Math.abs(c3.x + c4.x)).toBeLessThan(1e-5);
    expect(Math.abs(c3.y - c4.y)).toBeLessThan(1e-5);
  });

  it("covers all 6 anatomical cortical lobes", () => {
    const lobes = new Set(MONTAGE_64.map((e) => e.lobe));
    expect(lobes.has("Prefrontal")).toBe(true);
    expect(lobes.has("Frontal")).toBe(true);
    expect(lobes.has("Motor")).toBe(true);
    expect(lobes.has("Parietal")).toBe(true);
    expect(lobes.has("Occipital")).toBe(true);
    expect(lobes.has("Temporal")).toBe(true);
  });

  it("defines 8 valid clinical leads and 8 symmetric motor CSP leads", () => {
    expect(CLINICAL_8_LEADS).toHaveLength(8);
    expect(MOTOR_CSP_CHANNELS).toHaveLength(8);
    for (const name of [...CLINICAL_8_LEADS, ...MOTOR_CSP_CHANNELS]) {
      expect(MONTAGE_BY_NAME[name]).toBeDefined();
    }
    const leftCount = MOTOR_CSP_CHANNELS.filter((n) => MONTAGE_BY_NAME[n].hemisphere === "L").length;
    const rightCount = MOTOR_CSP_CHANNELS.filter((n) => MONTAGE_BY_NAME[n].hemisphere === "R").length;
    expect(leftCount).toBe(4);
    expect(rightCount).toBe(4);
  });
});

describe("3. Zero-Phase Biquad Filters, Radix-2 FFT & Welch PSD", () => {
  it("attenuates 50 Hz mains interference by > 25 dB", () => {
    const fs = 256;
    const sig = Array.from({ length: 512 }, (_, i) => 20 * Math.sin((2 * Math.PI * 50 * i) / fs));
    const filt = applyEegFilterChain(sig, fs, 0.5, 45, 50);
    const rawRms = Math.sqrt(sig.slice(64, 448).reduce((a, v) => a + v * v, 0) / 384);
    const filtRms = Math.sqrt(filt.slice(64, 448).reduce((a, v) => a + v * v, 0) / 384);
    const attDb = 20 * Math.log10(rawRms / Math.max(filtRms, 1e-9));
    expect(attDb).toBeGreaterThan(25);
  });

  it("attenuates 60 Hz mains interference by > 25 dB", () => {
    const fs = 256;
    const sig = Array.from({ length: 512 }, (_, i) => 20 * Math.sin((2 * Math.PI * 60 * i) / fs));
    const filt = applyEegFilterChain(sig, fs, 0.5, 80, 60);
    const rawRms = Math.sqrt(sig.slice(64, 448).reduce((a, v) => a + v * v, 0) / 384);
    const filtRms = Math.sqrt(filt.slice(64, 448).reduce((a, v) => a + v * v, 0) / 384);
    const attDb = 20 * Math.log10(rawRms / Math.max(filtRms, 1e-9));
    expect(attDb).toBeGreaterThan(25);
  });

  it("preserves 10 Hz alpha passband amplitude", () => {
    const fs = 256;
    const sig = Array.from({ length: 512 }, (_, i) => 15 * Math.sin((2 * Math.PI * 10 * i) / fs));
    const filt = applyEegFilterChain(sig, fs, 0.5, 45, 50);
    const rawRms = Math.sqrt(sig.slice(64, 448).reduce((a, v) => a + v * v, 0) / 384);
    const filtRms = Math.sqrt(filt.slice(64, 448).reduce((a, v) => a + v * v, 0) / 384);
    expect(filtRms / rawRms).toBeGreaterThan(0.85);
    expect(filtRms / rawRms).toBeLessThan(1.05);
  });

  it("removes DC baseline offset via 0.5 Hz high-pass", () => {
    const fs = 256;
    const sig = Array.from({ length: 512 }, (_, i) => 40 + 10 * Math.sin((2 * Math.PI * 10 * i) / fs));
    const filt = applyEegFilterChain(sig, fs, 0.5, 45, 50);
    const meanAbs = Math.abs(filt.slice(64, 448).reduce((a, v) => a + v, 0) / 384);
    expect(meanAbs).toBeLessThan(2.5);
  });

  it("suppresses 90 Hz high-frequency EMG via 35 Hz low-pass", () => {
    const fs = 256;
    const sig = Array.from({ length: 512 }, (_, i) => 15 * Math.sin((2 * Math.PI * 90 * i) / fs));
    const filt = applyEegFilterChain(sig, fs, 0.5, 35, 50);
    const rawRms = Math.sqrt(sig.slice(64, 448).reduce((a, v) => a + v * v, 0) / 384);
    const filtRms = Math.sqrt(filt.slice(64, 448).reduce((a, v) => a + v * v, 0) / 384);
    expect(filtRms).toBeLessThan(0.12 * rawRms);
  });

  it("maintains zero phase lag on Gaussian ERP pulse", () => {
    const center = 256;
    const sig = Array.from({ length: 512 }, (_, i) => 10 * Math.exp(-Math.pow(i - center, 2) / (2 * 144)));
    const filt = applyEegFilterChain(sig, 256, 0.5, 45, 50);
    let peakIdx = 0;
    for (let i = 1; i < filt.length; i += 1) {
      if (filt[i] > filt[peakIdx]) peakIdx = i;
    }
    expect(Math.abs(peakIdx - center)).toBeLessThanOrEqual(1);
  });

  it("recovers exact frequency bin in radix-2 Cooley-Tukey FFT", () => {
    const n = 256;
    const reIn = Array.from({ length: n }, (_, i) => Math.cos((2 * Math.PI * 14 * i) / n));
    const [reOut, imOut] = fftRadix2(reIn, new Array(n).fill(0));
    const mags = reOut.slice(0, n / 2).map((r, k) => Math.hypot(r, imOut[k]));
    const peakBin = mags.indexOf(Math.max(...mags));
    expect(peakBin).toBe(14);
    expect(Math.abs(mags[14] - 128)).toBeLessThan(1e-6);
  });

  it("localizes Alpha peak and integrates Beta/Gamma cleanly via Welch PSD", () => {
    const fs = 256;
    const sig = Array.from(
      { length: 512 },
      (_, i) => 8 * Math.sin((2 * Math.PI * 22 * i) / fs) + 8 * Math.sin((2 * Math.PI * 40 * i) / fs),
    );
    const [freqs, psd] = welchPsd(sig, fs, 256);
    const bp = integrateBandpowers(freqs, psd);
    expect(bp.beta).toBeGreaterThan(20);
    expect(bp.gamma).toBeGreaterThan(20);
    expect(bp.alpha).toBeLessThan(2);
  });

  it("preserves trace and eigenvector orthonormality in Jacobi eigensolver", () => {
    const mat = [
      [4.0, 1.0, 0.5, 0.0],
      [1.0, 3.0, 0.2, 0.1],
      [0.5, 0.2, 2.5, 0.4],
      [0.0, 0.1, 0.4, 1.5],
    ];
    const [evals, evecs] = jacobiEigenSymmetric(mat);
    expect(evals.reduce((a, b) => a + b, 0)).toBeCloseTo(11.0, 5);
    for (let c = 0; c < 4; c += 1) {
      const norm = Math.sqrt(evecs.reduce((a, row) => a + row[c] * row[c], 0));
      expect(norm).toBeCloseTo(1.0, 5);
    }
  });
});

describe("4. Cortical Mental States & 64-Channel Telemetry", () => {
  it("returns 64 channels, 8 leads, PSD curve, and neural arcs", () => {
    const res = analyzeEeg({ mental_state: "left_hand" });
    expect(res.channel_count).toBe(64);
    expect(res.channels).toHaveLength(64);
    expect(res.waveform_leads).toHaveLength(8);
    expect(res.psd_curve.length).toBeGreaterThan(70);
    expect(res.neural_arcs.length).toBeGreaterThanOrEqual(5);
  });

  it("produces contralateral C4 ERD for left_hand and C3 ERD for right_hand", () => {
    const left = analyzeEeg({ mental_state: "left_hand" });
    const right = analyzeEeg({ mental_state: "right_hand" });
    const c4L = left.channels.find((c) => c.name === "C4")!;
    const c3L = left.channels.find((c) => c.name === "C3")!;
    const c3R = right.channels.find((c) => c.name === "C3")!;
    const c4R = right.channels.find((c) => c.name === "C4")!;
    expect(c4L.erd_pct).toBeLessThan(-30);
    expect(c3L.erd_pct).toBeGreaterThan(0);
    expect(c3R.erd_pct).toBeLessThan(-30);
    expect(c4R.erd_pct).toBeGreaterThan(0);
  });

  it("elevates resting occipital alpha and cognitive focus_gamma appropriately", () => {
    const rest = analyzeEeg({ mental_state: "rest" });
    const gamma = analyzeEeg({ mental_state: "focus_gamma" });
    expect(rest.global_bandpower_uv2.alpha).toBeGreaterThan(gamma.global_bandpower_uv2.alpha);
    expect(gamma.global_bandpower_uv2.gamma).toBeGreaterThan(rest.global_bandpower_uv2.gamma * 2);
  });

  it("concentrates P300 dipole at parietal Pz during p300_target state", () => {
    const res = analyzeEeg({ mental_state: "p300_target" });
    const pz = res.channels.find((c) => c.name === "Pz")!;
    const fp1 = res.channels.find((c) => c.name === "Fp1")!;
    expect(pz.p300_uv).toBeGreaterThan(10);
    expect(pz.p300_uv).toBeGreaterThan(fp1.p300_uv * 2);
  });

  it("sums relative bandpower percentages to 100% across all 5 states", () => {
    for (const st of ["rest", "left_hand", "right_hand", "p300_target", "focus_gamma"] as const) {
      const res = analyzeEeg({ mental_state: st });
      const sum =
        res.relative_bandpower_pct.delta +
        res.relative_bandpower_pct.theta +
        res.relative_bandpower_pct.alpha +
        res.relative_bandpower_pct.beta +
        res.relative_bandpower_pct.gamma;
      expect(sum).toBeGreaterThan(99.8);
      expect(sum).toBeLessThan(100.2);
    }
  });

  it("improves signal quality and notch rejection when DSP filters are enabled", () => {
    const on = analyzeEeg({ enable_filters: true, line_noise_uv: 15, notch_hz: 50 });
    const off = analyzeEeg({ enable_filters: false, line_noise_uv: 15, notch_hz: 50 });
    expect(on.notch_attenuation_db).toBeGreaterThan(20);
    expect(off.notch_attenuation_db).toBe(0);
    expect(on.signal_quality_pct).toBeGreaterThan(off.signal_quality_pct);
  });

  it("supports 60 Hz US mains notch suppression", () => {
    const res = analyzeEeg({ enable_filters: true, notch_hz: 60, bandpass_high_hz: 70, line_noise_uv: 18 });
    expect(res.notch_hz).toBe(60);
    expect(res.notch_attenuation_db).toBeGreaterThan(15);
  });

  it("is strictly deterministic across repeated invocations", () => {
    expect(analyzeEeg({ mental_state: "focus_gamma", seed: 77 })).toEqual(
      analyzeEeg({ mental_state: "focus_gamma", seed: 77 }),
    );
  });
});

describe("5. Motor Imagery CSP Decoder & Wolpaw ITR", () => {
  it("correctly classifies left_hand, right_hand, and rest trials", () => {
    for (const cls of ["left_hand", "right_hand", "rest"] as const) {
      const res = decodeMotorImagery({ intended_class: cls, noise_level: 0.35, seed: 108 });
      expect(res.predicted_class).toBe(cls);
      expect(res.is_correct).toBe(true);
    }
  });

  it("yields opposite laterality index signs for left vs right hand imagery", () => {
    const left = decodeMotorImagery({ intended_class: "left_hand" });
    const right = decodeMotorImagery({ intended_class: "right_hand" });
    expect(left.laterality_index).toBeGreaterThan(0.25);
    expect(right.laterality_index).toBeLessThan(-0.25);
  });

  it("returns 3 posterior probabilities summing to 1.0", () => {
    const res = decodeMotorImagery({ intended_class: "right_hand" });
    const sum = res.probabilities.left_hand + res.probabilities.right_hand + res.probabilities.rest;
    expect(Math.abs(sum - 1.0)).toBeLessThan(1e-3);
  });

  it("returns 4 CSP log-variance features and 8 channel spatial weights", () => {
    const res = decodeMotorImagery({ intended_class: "left_hand" });
    expect(res.csp_log_variance).toHaveLength(4);
    expect(res.csp_weights).toHaveLength(8);
  });

  it("reduces accuracy and ITR under elevated EMG/sensor noise", () => {
    const clean = decodeMotorImagery({ intended_class: "left_hand", noise_level: 0.2 });
    const noisy = decodeMotorImagery({ intended_class: "left_hand", noise_level: 1.4 });
    expect(clean.estimated_accuracy).toBeGreaterThan(noisy.estimated_accuracy);
    expect(clean.itr_bits_per_min).toBeGreaterThan(noisy.itr_bits_per_min);
  });

  it("computes exact Wolpaw ITR boundaries at chance and perfect accuracy", () => {
    expect(computeWolpawItr(2, 0.5, 4.0)).toBe(0.0);
    expect(computeWolpawItr(3, 0.33, 4.0)).toBe(0.0);
    expect(computeWolpawItr(36, 1 / 36, 10.0)).toBe(0.0);
    expect(computeWolpawItr(2, 1.0, 3.0)).toBeCloseTo(20.0, 2);
    expect(computeWolpawItr(4, 1.0, 6.0)).toBeCloseTo(20.0, 2);
  });

  it("increases ITR proportionally when trial window duration shrinks", () => {
    const fast = decodeMotorImagery({ intended_class: "left_hand", trial_duration_sec: 2.0 });
    const slow = decodeMotorImagery({ intended_class: "left_hand", trial_duration_sec: 6.0 });
    expect(fast.itr_bits_per_min).toBeGreaterThan(slow.itr_bits_per_min * 2.5);
  });
});

describe("6. Farwell-Donchin P300 Speller & ERP Waveform", () => {
  it("provides a 6x6 grid with 36 unique symbols", () => {
    expect(P300_MATRIX).toHaveLength(6);
    const flat = P300_MATRIX.flat();
    expect(flat).toHaveLength(36);
    expect(new Set(flat).size).toBe(36);
  });

  it("decodes target symbols across matrix corners and center", () => {
    for (const sym of ["A", "C", "M", "Z", "9", "_"]) {
      const res = runP300Speller({ target_symbol: sym, flash_repetitions: 6, noise_level: 0.45, seed: 300 });
      expect(res.decoded_symbol).toBe(sym);
      expect(res.is_correct).toBe(true);
      expect(res.matrix[res.decoded_row][res.decoded_col]).toBe(sym);
    }
  });

  it("extracts ERP waveform spanning -200ms to +800ms with +300ms peak latency", () => {
    const res = runP300Speller({ target_symbol: "C", flash_repetitions: 8, noise_level: 0.35, seed: 300 });
    expect(res.erp_waveform).toHaveLength(128);
    expect(res.erp_waveform[0].time_ms).toBe(-200);
    expect(res.erp_waveform[res.erp_waveform.length - 1].time_ms).toBeGreaterThan(780);
    expect(res.peak_latency_ms).toBeGreaterThanOrEqual(265);
    expect(res.peak_latency_ms).toBeLessThanOrEqual(345);
    expect(res.peak_amplitude_uv).toBeGreaterThan(8.0);
  });

  it("separates target oddball curve significantly above non-target around +300ms", () => {
    const res = runP300Speller({ target_symbol: "K", flash_repetitions: 6, noise_level: 0.4 });
    const win = res.erp_waveform.filter((pt) => pt.time_ms >= 280 && pt.time_ms <= 320);
    const meanT = win.reduce((a, p) => a + p.target_uv, 0) / win.length;
    const meanNt = win.reduce((a, p) => a + p.nontarget_uv, 0) / win.length;
    expect(meanT).toBeGreaterThan(meanNt + 6.0);
  });

  it("improves speller accuracy with increased flash repetitions K", () => {
    const k2 = runP300Speller({ target_symbol: "C", flash_repetitions: 2, noise_level: 0.6 });
    const k12 = runP300Speller({ target_symbol: "C", flash_repetitions: 12, noise_level: 0.6 });
    expect(k12.speller_accuracy).toBeGreaterThan(k2.speller_accuracy);
    expect(k12.selection_time_sec).toBeGreaterThan(k2.selection_time_sec);
  });

  it("reports positive SNR and 36-class Wolpaw ITR", () => {
    const res = runP300Speller({ target_symbol: "E", flash_repetitions: 5, stimulus_soa_ms: 150 });
    expect(res.snr_db).toBeGreaterThan(8.0);
    expect(res.itr_bits_per_min).toBeGreaterThan(10.0);
    expect(res.row_scores).toHaveLength(6);
    expect(res.col_scores).toHaveLength(6);
  });
});

describe("7. BIDS v1.9.0 / EDF+ Metadata Export & TSV Serialization", () => {
  it("generates BIDS v1.9.0 filenames, 64 channels, events, EDF+ header & 64-hex SHA-256", () => {
    const res = exportBidsMetadata({
      subject_id: "sub-09",
      session_id: "ses-03",
      task_name: "p300_speller",
      notch_hz: 60,
    });
    expect(res.bids_version).toBe("1.9.0");
    expect(res.eeg_json_filename).toBe("sub-09_ses-03_task-p300_speller_eeg.json");
    expect(res.channels_tsv_filename).toBe("sub-09_ses-03_task-p300_speller_channels.tsv");
    expect(res.events_tsv_filename).toBe("sub-09_ses-03_task-p300_speller_events.tsv");
    expect(res.channels).toHaveLength(64);
    expect(res.good_channel_count + res.bad_channel_count).toBe(64);
    expect(res.edf_plus_header.num_signals).toBe(64);
    expect(res.edf_plus_header.prefiltering).toContain("N:60Hz");
    expect(res.sha256_checksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it("produces deterministic SHA-256 checksums for identical inputs", () => {
    const a = exportBidsMetadata({ subject_id: "sub-01", seed: 42 });
    const b = exportBidsMetadata({ subject_id: "sub-01", seed: 42 });
    const c = exportBidsMetadata({ subject_id: "sub-02", seed: 42 });
    expect(a.sha256_checksum).toBe(b.sha256_checksum);
    expect(a.sha256_checksum).not.toBe(c.sha256_checksum);
  });

  it("serializes valid TSV tables for channels (65 lines) and events (5 lines)", () => {
    const res = exportBidsMetadata();
    const chLines = formatChannelsTsv(res.channels).split("\n");
    const evLines = formatEventsTsv(res.events).split("\n");
    expect(chLines).toHaveLength(65);
    expect(chLines[0]).toContain("impedance_kohm");
    expect(evLines).toHaveLength(5);
    expect(evLines[0]).toBe("onset\tduration\ttrial_type\tvalue");
  });
});

describe("8. Bilingual EN / VI Coverage & Clinical Security Guards", () => {
  it("provides full symmetric EN and VI translation structures with non-empty values", () => {
    const checkParity = (a: Record<string, unknown>, b: Record<string, unknown>) => {
      expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
      for (const k of Object.keys(a)) {
        const va = a[k];
        const vb = b[k];
        if (typeof va === "string") {
          expect(va.trim().length).toBeGreaterThan(0);
          expect(typeof vb).toBe("string");
          expect((vb as string).trim().length).toBeGreaterThan(0);
        } else {
          checkParity(va as Record<string, unknown>, vb as Record<string, unknown>);
        }
      }
    };
    checkParity(
      TRANSLATIONS.en as unknown as Record<string, unknown>,
      TRANSLATIONS.vi as unknown as Record<string, unknown>,
    );
  });

  it("contains all 4 required bilingual tab titles", () => {
    expect(TRANSLATIONS.en.tabs.cortical).toContain("01");
    expect(TRANSLATIONS.en.tabs.spectral).toContain("02");
    expect(TRANSLATIONS.en.tabs.decoders).toContain("03");
    expect(TRANSLATIONS.en.tabs.calibration).toContain("04");
    expect(TRANSLATIONS.vi.tabs.cortical).toContain("01");
    expect(TRANSLATIONS.vi.tabs.calibration).toContain("04");
  });

  it("enforces strict OWASP CSP meta tag with zero unsafe-eval in web/index.html", () => {
    const htmlPath = resolve(__dirname, "../../index.html");
    const html = readFileSync(htmlPath, "utf-8");
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("default-src 'self'");
    expect(html).toContain("script-src 'self'");
    expect(html).toContain("object-src 'none'");
    expect(html).not.toContain("unsafe-eval");
  });

  it("has zero SAST sinks (innerHTML, dangerouslySetInnerHTML, eval, new Function) in web/src", () => {
    const srcRoot = resolve(__dirname, "..");
    const files = collectSourceFiles(srcRoot);
    expect(files.length).toBeGreaterThanOrEqual(6);
    const forbidden = [/innerHTML/, /outerHTML/, /dangerouslySetInnerHTML/, /\beval\s*\(/, /new\s+Function\s*\(/, /document\.write/];
    for (const file of files) {
      const content = readFileSync(file, "utf-8");
      for (const pattern of forbidden) {
        expect(pattern.test(content), `SAST hit ${pattern} in ${file}`).toBe(false);
      }
    }
  });

  it("uses safe replaceChildren() in StudioStageRuntime and SVG fallback inside CorticalViewport3D.tsx", () => {
    const vpPath = resolve(__dirname, "../components/CorticalViewport3D.tsx");
    const rtPath = resolve(__dirname, "../graphics/studioStageRuntime.ts");
    const content = readFileSync(vpPath, "utf-8");
    const rtContent = readFileSync(rtPath, "utf-8");
    expect(rtContent).toContain("replaceChildren(");
    expect(content).toContain("FallbackSvgTopography");
    expect(content).toContain("OrbitControls");
  });

  it("contains zero Unicode UI emojis across web/index.html and web/src", () => {
    const webRoot = resolve(__dirname, "../..");
    const files = [join(webRoot, "index.html"), ...collectSourceFiles(resolve(__dirname, ".."))];
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    for (const file of files) {
      const content = readFileSync(file, "utf-8");
      expect(emojiRe.test(content), `UI emoji found in ${file}`).toBe(false);
    }
  });
});
