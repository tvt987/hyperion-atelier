import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_BUTTERWORTH_FREQS_HZ,
  analyzeEeg,
  analyzeSpikeSorting,
  butterworthBandpassResponse,
  computeWolpawItr,
  decodeKalmanCursor,
  decodeMotorImagery,
  exportBidsMetadata,
  mulberry32,
  runP300Speller,
} from "../engine/neuroDsp";
import {
  createCorticalTopographyMaterial,
  createDipoleFieldVolumeMaterial,
  createNeuroCradleHaloMaterial,
  createWhiteMatterConnectomeMaterial,
} from "../graphics/corticalShaders";
import {
  DisposableRegistry,
  createBrushedMetalPbr,
  createCopperPcbPbr,
  createCorticalGyriPbr,
  createForgedCarbonPbr,
  createPorcelainAlabasterPbr,
} from "../graphics/proceduralPbrFoundry";
import {
  clampDeltaTime,
  createScratchPool,
  dampFactor,
  dampValue,
  detectRenderTier,
} from "../graphics/studioStageRuntime";
import { NEURO_CAMERA_PRESETS } from "../graphics/buildNeuroCortexScene";
import { TRANSLATIONS } from "../i18n/translations";

const REPO_ROOT = resolve(__dirname, "../../..");
const WEB_ROOT = resolve(__dirname, "../..");
const GOLDEN = JSON.parse(
  readFileSync(resolve(REPO_ROOT, "tests/golden_vectors.json"), "utf-8"),
);

describe("1. Shared tests/golden_vectors.json 1:1 Python-TS Numerical Parity", () => {
  it("loads schema v11.0.0 golden_vectors.json for cortex-neuro-bci", () => {
    expect(GOLDEN.schema_version).toBe("11.0.0");
    expect(GOLDEN.system).toBe("cortex-neuro-bci");
  });

  it("matches Mulberry32 PRNG seed=42 exact 5-sample vector", () => {
    const rng = mulberry32(42);
    const actual = Array.from({ length: 5 }, () => Number(rng().toFixed(10)));
    expect(actual).toEqual(GOLDEN.prng_mulberry32_seed42);
  });

  it("matches Welch PSD delta/theta/alpha/beta/gamma bandpower for left_hand seed=42", () => {
    const res = analyzeEeg({ mental_state: "left_hand", seed: 42 });
    const exp = GOLDEN.welch_psd_eeg_left_hand_seed42;
    expect(res.global_bandpower_uv2.delta).toBeCloseTo(exp.global_bandpower_uv2.delta, 3);
    expect(res.global_bandpower_uv2.theta).toBeCloseTo(exp.global_bandpower_uv2.theta, 3);
    expect(res.global_bandpower_uv2.alpha).toBeCloseTo(exp.global_bandpower_uv2.alpha, 3);
    expect(res.global_bandpower_uv2.beta).toBeCloseTo(exp.global_bandpower_uv2.beta, 3);
    expect(res.global_bandpower_uv2.gamma).toBeCloseTo(exp.global_bandpower_uv2.gamma, 3);
  });

  it("matches notch attenuation dB, peak alpha frequency & signal quality pct", () => {
    const res = analyzeEeg({ mental_state: "left_hand", seed: 42 });
    const exp = GOLDEN.welch_psd_eeg_left_hand_seed42;
    expect(res.notch_attenuation_db).toBeCloseTo(exp.notch_attenuation_db, 2);
    expect(res.peak_alpha_freq_hz).toBeCloseTo(exp.peak_alpha_freq_hz, 2);
    expect(res.signal_quality_pct).toBeCloseTo(exp.signal_quality_pct, 2);
  });

  it("matches contralateral C3/C4 Mu-ERD sign flip across left_hand and right_hand", () => {
    const left = analyzeEeg({ mental_state: "left_hand", seed: 42 });
    const right = analyzeEeg({ mental_state: "right_hand", seed: 42 });
    const c4L = left.channels.find((c) => c.name === "C4")!;
    const c3L = left.channels.find((c) => c.name === "C3")!;
    const c3R = right.channels.find((c) => c.name === "C3")!;
    const c4R = right.channels.find((c) => c.name === "C4")!;
    expect(c4L.erd_pct).toBeCloseTo(GOLDEN.welch_psd_eeg_left_hand_seed42.c4_erd_pct, 2);
    expect(c3L.erd_pct).toBeCloseTo(GOLDEN.welch_psd_eeg_left_hand_seed42.c3_erd_pct, 2);
    expect(c4L.rms_uv).toBeCloseTo(GOLDEN.welch_psd_eeg_left_hand_seed42.c4_rms_uv, 2);
    expect(c3R.erd_pct).toBeCloseTo(GOLDEN.contralateral_erd_right_hand_seed42.c3_erd_pct, 2);
    expect(c4R.erd_pct).toBeCloseTo(GOLDEN.contralateral_erd_right_hand_seed42.c4_erd_pct, 2);
  });

  it("matches focus_gamma global gamma & alpha bandpowers", () => {
    const res = analyzeEeg({ mental_state: "focus_gamma", seed: 42 });
    expect(res.global_bandpower_uv2.gamma).toBeCloseTo(GOLDEN.focus_gamma_bandpower_seed42.gamma_uv2, 3);
    expect(res.global_bandpower_uv2.alpha).toBeCloseTo(GOLDEN.focus_gamma_bandpower_seed42.alpha_uv2, 3);
  });

  it("matches artifact injection impedance fault & notch rejection on C4", () => {
    const res = analyzeEeg({ mental_state: "left_hand", seed: 42, artifact_channels: ["C4"] });
    const c4 = res.channels.find((c) => c.name === "C4")!;
    expect(c4.impedance_kohm).toBeCloseTo(GOLDEN.artifact_injection_c4_seed42.c4_impedance_kohm, 2);
    expect(c4.status).toBe(GOLDEN.artifact_injection_c4_seed42.c4_status);
    expect(res.notch_attenuation_db).toBeCloseTo(GOLDEN.artifact_injection_c4_seed42.notch_attenuation_db, 2);
  });

  it("matches Butterworth 8-30 Hz + 50 Hz notch IIR response vector exactly", () => {
    const bw = butterworthBandpassResponse({ low_hz: 8.0, high_hz: 30.0, sampling_rate_hz: 256.0, notch_hz: 50.0 });
    const exp = GOLDEN.butterworth_bandpass_8_30_notch50;
    expect(bw.center_freq_hz).toBeCloseTo(exp.center_freq_hz, 4);
    expect(bw.center_gain_db).toBeCloseTo(exp.center_gain_db, 4);
    expect(bw.cutoff_low_single_db).toBeCloseTo(exp.cutoff_low_single_db, 4);
    expect(bw.cutoff_high_single_db).toBeCloseTo(exp.cutoff_high_single_db, 4);
    expect(bw.cutoff_low_zero_phase_db).toBeCloseTo(exp.cutoff_low_zero_phase_db, 4);
    expect(bw.cutoff_high_zero_phase_db).toBeCloseTo(exp.cutoff_high_zero_phase_db, 4);
    expect(bw.notch_rejection_db).toBeCloseTo(exp.notch_rejection_db, 2);
    const p16 = bw.response_curve.find((p) => p.freq_hz === 16.0)!;
    const p2 = bw.response_curve.find((p) => p.freq_hz === 2.0)!;
    expect(p16.magnitude_linear).toBeCloseTo(exp.gain_16hz_linear, 5);
    expect(p2.single_pass_db).toBeCloseTo(exp.gain_2hz_db, 3);
  });

  it("matches Motor Imagery Ramoser 8x8 CSP decoding parity for left & right hand", () => {
    const left = decodeMotorImagery({ intended_class: "left_hand", seed: 108 });
    const right = decodeMotorImagery({ intended_class: "right_hand", seed: 108 });
    const exp = GOLDEN.motor_imagery_csp_seed108;
    expect(left.predicted_class).toBe(exp.left_predicted);
    expect(left.laterality_index).toBeCloseTo(exp.left_laterality_index, 4);
    expect(left.c4_mu_erd_pct).toBeCloseTo(exp.left_c4_mu_erd_pct, 2);
    expect(left.itr_bits_per_min).toBeCloseTo(exp.left_itr_bits_per_min, 2);
    exp.left_csp_log_variance.forEach((v: number, idx: number) => {
      expect(left.csp_log_variance[idx]).toBeCloseTo(v, 3);
    });
    expect(right.predicted_class).toBe(exp.right_predicted);
    expect(right.laterality_index).toBeCloseTo(exp.right_laterality_index, 4);
    expect(right.c3_mu_erd_pct).toBeCloseTo(exp.right_c3_mu_erd_pct, 2);
  });

  it("matches Farwell-Donchin P300 Speller symbol, peak, latency, SNR & ITR", () => {
    const res = runP300Speller({ target_symbol: "C", flash_repetitions: 6, seed: 300 });
    const exp = GOLDEN.p300_speller_C_seed300;
    expect(res.decoded_symbol).toBe(exp.decoded_symbol);
    expect(res.peak_amplitude_uv).toBeCloseTo(exp.peak_amplitude_uv, 3);
    expect(res.peak_latency_ms).toBeCloseTo(exp.peak_latency_ms, 2);
    expect(res.snr_db).toBeCloseTo(exp.snr_db, 2);
    expect(res.itr_bits_per_min).toBeCloseTo(exp.itr_bits_per_min, 2);
  });

  it("matches 2D ReFIT-Kalman Cursor Decoder 45deg gain, covariance, MSE & endpoint parity", () => {
    const kf = decodeKalmanCursor({
      target_angle_deg: 45.0,
      target_radius_mm: 80.0,
      steps: 40,
      dt_sec: 0.05,
      noise_level: 0.35,
      seed: 2026,
    });
    const exp = GOLDEN.kalman_cursor_45deg_seed2026;
    expect(kf.steady_state_gain_pos).toBeCloseTo(exp.steady_state_gain_pos, 5);
    expect(kf.steady_state_gain_vel).toBeCloseTo(exp.steady_state_gain_vel, 5);
    expect(kf.trace_covariance_p).toBeCloseTo(exp.trace_covariance_p, 3);
    expect(kf.trajectory_mse_mm2).toBeCloseTo(exp.trajectory_mse_mm2, 3);
    expect(kf.raw_obs_mse_mm2).toBeCloseTo(exp.raw_obs_mse_mm2, 3);
    expect(kf.mse_reduction_pct).toBeCloseTo(exp.mse_reduction_pct, 2);
    expect(kf.velocity_r2).toBeCloseTo(exp.velocity_r2, 4);
    expect(kf.endpoint_error_mm).toBeCloseTo(exp.endpoint_error_mm, 3);
    expect(kf.target_acquired).toBe(exp.target_acquired);
  });

  it("matches 2D ReFIT-Kalman Cursor Decoder 180deg noisy parity", () => {
    const kf = decodeKalmanCursor({
      target_angle_deg: 180.0,
      target_radius_mm: 80.0,
      steps: 40,
      dt_sec: 0.05,
      noise_level: 0.55,
      seed: 2026,
    });
    const exp = GOLDEN.kalman_cursor_180deg_noisy_seed2026;
    expect(kf.steady_state_gain_vel).toBeCloseTo(exp.steady_state_gain_vel, 5);
    expect(kf.trajectory_mse_mm2).toBeCloseTo(exp.trajectory_mse_mm2, 3);
    expect(kf.raw_obs_mse_mm2).toBeCloseTo(exp.raw_obs_mse_mm2, 3);
    expect(kf.mse_reduction_pct).toBeCloseTo(exp.mse_reduction_pct, 2);
    expect(kf.velocity_r2).toBeCloseTo(exp.velocity_r2, 4);
    expect(kf.target_acquired).toBe(exp.target_acquired);
  });

  it("matches 1024-ch Micro-Thread Spike-Sorting SNR, Quiroga MAD & ITR parity", () => {
    const sp = analyzeSpikeSorting({
      mental_state: "left_hand",
      noise_level: 0.35,
      thread_count: 64,
      sites_per_thread: 16,
      seed: 1024,
    });
    const exp = GOLDEN.spike_sorting_1024ch_left_hand_seed1024;
    expect(sp.total_sites).toBe(exp.total_sites);
    expect(sp.noise_sigma_mad_uv).toBeCloseTo(exp.noise_sigma_mad_uv, 4);
    expect(sp.detection_threshold_uv).toBeCloseTo(exp.detection_threshold_uv, 3);
    expect(sp.mean_snr_db).toBeCloseTo(exp.mean_snr_db, 3);
    expect(sp.population_itr_bits_per_min).toBeCloseTo(exp.population_itr_bits_per_min, 2);
    expect(sp.units[0].snr_db).toBeCloseTo(exp.unit1_snr_db, 3);
    expect(sp.units[0].peak_to_peak_uv).toBeCloseTo(exp.unit1_peak_to_peak_uv, 3);
    expect(sp.units[1].snr_db).toBeCloseTo(exp.unit2_snr_db, 3);
    expect(sp.units[2].snr_db).toBeCloseTo(exp.unit3_snr_db, 3);
  });

  it("matches Wolpaw ITR benchmark matrix & BIDS SHA-256 digest", () => {
    const cases = GOLDEN.wolpaw_itr_cases;
    expect(computeWolpawItr(2, 1.0, 3.0)).toBeCloseTo(cases.n2_p100_3s, 2);
    expect(computeWolpawItr(4, 0.9, 4.0)).toBeCloseTo(cases.n4_p90_4s, 2);
    expect(computeWolpawItr(8, 0.936, 1.5)).toBeCloseTo(cases.n8_p936_1_5s, 2);
    expect(computeWolpawItr(36, 0.95, 12.0)).toBeCloseTo(cases.n36_p95_12s, 2);
    const bids = exportBidsMetadata({
      subject_id: "sub-01",
      session_id: "ses-01",
      task_name: "motor_imagery",
      seed: 42,
    });
    expect(bids.sha256_checksum).toBe(GOLDEN.bids_sha256_sub01_ses01_seed42);
  });
});

describe("2. Butterworth IIR, ReFIT-Kalman & 1024-Ch Spike-Sorting Physical Invariants", () => {
  it("evaluates all 13 default Butterworth frequencies with 0.0 zero-phase group delay", () => {
    const bw = butterworthBandpassResponse({ low_hz: 8, high_hz: 30, sampling_rate_hz: 256, notch_hz: 50 });
    expect(bw.response_curve).toHaveLength(DEFAULT_BUTTERWORTH_FREQS_HZ.length);
    for (const pt of bw.response_curve) {
      expect(pt.zero_phase_group_delay_samples).toBe(0);
      expect(pt.zero_phase_db).toBeCloseTo(pt.single_pass_db * 2, 2);
    }
  });

  it("produces -3 dB cutoff edges and sharp stopband rolloff without notch", () => {
    const bw = butterworthBandpassResponse({ low_hz: 8, high_hz: 30, sampling_rate_hz: 256, notch_hz: null });
    expect(bw.cutoff_low_single_db).toBeGreaterThan(-3.6);
    expect(bw.cutoff_low_single_db).toBeLessThan(-2.6);
    expect(bw.cutoff_high_single_db).toBeGreaterThan(-3.6);
    expect(bw.cutoff_high_single_db).toBeLessThan(-2.6);
    expect(bw.notch_rejection_db).toBe(0);
  });

  it("achieves > 60 dB rejection at 60 Hz when US notch is enabled", () => {
    const bw = butterworthBandpassResponse({ low_hz: 0.5, high_hz: 70, sampling_rate_hz: 256, notch_hz: 60 });
    expect(bw.notch_rejection_db).toBeGreaterThan(60);
  });

  it("decreases Kalman steady-state velocity gain monotonically as sensor noise rises", () => {
    const low = decodeKalmanCursor({ target_angle_deg: 0, noise_level: 0.15 });
    const mid = decodeKalmanCursor({ target_angle_deg: 0, noise_level: 0.50 });
    const high = decodeKalmanCursor({ target_angle_deg: 0, noise_level: 1.10 });
    expect(high.steady_state_gain_vel).toBeLessThan(mid.steady_state_gain_vel);
    expect(mid.steady_state_gain_vel).toBeLessThan(low.steady_state_gain_vel);
    expect(low.steady_state_gain_vel).toBeLessThan(1.0);
    expect(high.steady_state_gain_vel).toBeGreaterThan(0.0);
  });

  it("suppresses trajectory MSE by > 50% across all 8 radial prosthetic reach angles", () => {
    for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) {
      const kf = decodeKalmanCursor({ target_angle_deg: deg, noise_level: 0.35, seed: 2026 });
      expect(kf.trajectory).toHaveLength(40);
      expect(kf.trajectory_mse_mm2).toBeLessThan(kf.raw_obs_mse_mm2);
      expect(kf.mse_reduction_pct).toBeGreaterThan(50);
      expect(kf.target_acquired).toBe(true);
    }
  });

  it("maintains positive-definite Kalman covariance trace across all step counts", () => {
    const shortKf = decodeKalmanCursor({ steps: 15, dt_sec: 0.05 });
    const longKf = decodeKalmanCursor({ steps: 60, dt_sec: 0.05 });
    expect(shortKf.trace_covariance_p).toBeGreaterThan(0);
    expect(longKf.trace_covariance_p).toBeGreaterThan(0);
  });

  it("scales 1024-ch micro-thread total sites and maintains high SNR at clinical noise", () => {
    const sp = analyzeSpikeSorting({ thread_count: 64, sites_per_thread: 16, noise_level: 0.3 });
    expect(sp.total_sites).toBe(1024);
    expect(sp.units).toHaveLength(3);
    expect(sp.mean_snr_db).toBeGreaterThan(16);
    expect(sp.detection_threshold_uv).toBeCloseTo(-4 * sp.noise_sigma_mad_uv, 2);
  });

  it("modulates Layer-V pyramidal and fast-spiking firing rates across mental states", () => {
    const rest = analyzeSpikeSorting({ mental_state: "rest", seed: 1024 });
    const motor = analyzeSpikeSorting({ mental_state: "left_hand", seed: 1024 });
    const gamma = analyzeSpikeSorting({ mental_state: "focus_gamma", seed: 1024 });
    expect(motor.units[0].firing_rate_hz).toBeGreaterThan(rest.units[0].firing_rate_hz * 1.5);
    expect(gamma.units[1].firing_rate_hz).toBeGreaterThan(rest.units[1].firing_rate_hz * 1.5);
  });

  it("produces 48-sample 2.4ms action potential waveforms & 12 PCA points per unit", () => {
    const sp = analyzeSpikeSorting();
    expect(sp.waveform_time_ms).toHaveLength(48);
    for (const u of sp.units) {
      expect(u.mean_waveform_uv).toHaveLength(48);
      expect(u.pca_points).toHaveLength(12);
      expect(u.trough_uv).toBeLessThan(-35);
      expect(u.isolation_distance).toBeGreaterThan(10);
    }
  });

  it("degrades spike SNR and population ITR monotonically when noise increases", () => {
    const clean = analyzeSpikeSorting({ noise_level: 0.2 });
    const noisy = analyzeSpikeSorting({ noise_level: 1.3 });
    expect(clean.mean_snr_db).toBeGreaterThan(noisy.mean_snr_db + 4);
    expect(clean.population_itr_bits_per_min).toBeGreaterThan(noisy.population_itr_bits_per_min);
    expect(clean.active_yield_pct).toBeGreaterThan(noisy.active_yield_pct);
  });

  it("elevates channel impedance and marks status warning on multi-lead artifact injection", () => {
    const clean = analyzeEeg({ seed: 42, artifact_channels: [] });
    const faulted = analyzeEeg({ seed: 42, artifact_channels: ["C3", "Pz"] });
    const c3Clean = clean.channels.find((c) => c.name === "C3")!;
    const c3Fault = faulted.channels.find((c) => c.name === "C3")!;
    const pzFault = faulted.channels.find((c) => c.name === "Pz")!;
    expect(c3Fault.impedance_kohm).toBeGreaterThan(c3Clean.impedance_kohm + 15);
    expect(c3Fault.status).toBe("warning");
    expect(pzFault.status).toBe("warning");
  });
});

describe("3. Procedural PBR Foundry, Custom GLSL Shaders & Studio Runtime", () => {
  it("generates >= 22 tracked PBR DataTextures across the 6 clinical material stacks", () => {
    const registry = new DisposableRegistry();
    const gyri = createCorticalGyriPbr({ size: 256, registry });
    const porcelain = createPorcelainAlabasterPbr({ size: 256, registry });
    const titanium = createBrushedMetalPbr({ size: 256, preset: "brushed-titanium", registry });
    const gold = createBrushedMetalPbr({ size: 256, preset: "champagne-gold", registry });
    const carbon = createForgedCarbonPbr({ size: 256, registry });
    const pcb = createCopperPcbPbr({ size: 256, registry });

    expect(gyri.aoMap).toBeInstanceOf(THREE.DataTexture);
    expect(porcelain.aoMap).toBeInstanceOf(THREE.DataTexture);
    expect(titanium.metalnessMap).toBeInstanceOf(THREE.DataTexture);
    expect(gold.metalnessMap).toBeInstanceOf(THREE.DataTexture);
    expect(carbon.metalnessMap).toBeInstanceOf(THREE.DataTexture);
    expect(pcb.emissiveMap).toBeInstanceOf(THREE.DataTexture);
    expect(registry.textureCount).toBeGreaterThanOrEqual(22);

    registry.disposeAll();
    expect(registry.count).toBe(0);
    expect(registry.textureCount).toBe(0);
  });

  it("produces non-uniform organic height variation in createCorticalGyriPbr", () => {
    const gyri = createCorticalGyriPbr({ size: 256 });
    expect(gyri.heightData).toBeDefined();
    let minH = 1;
    let maxH = 0;
    for (const v of gyri.heightData!) {
      if (v < minH) minH = v;
      if (v > maxH) maxH = v;
    }
    expect(maxH - minH).toBeGreaterThan(0.5);
    gyri.dispose();
  });

  it("creates all 4 unique custom GLSL ShaderMaterials with tvtCustomShader tags", () => {
    const gyri = createCorticalGyriPbr({ size: 256 });
    const m1 = createCorticalTopographyMaterial(gyri.normalMap, gyri.aoMap!);
    const m2 = createWhiteMatterConnectomeMaterial();
    const m3 = createDipoleFieldVolumeMaterial();
    const m4 = createNeuroCradleHaloMaterial();

    const tags = new Set([
      m1.userData.tvtCustomShader,
      m2.userData.tvtCustomShader,
      m3.userData.tvtCustomShader,
      m4.userData.tvtCustomShader,
    ]);
    expect(tags.size).toBe(4);
    expect(m1.vertexShader).toContain("attribute float aVoltage");
    expect(m1.fragmentShader).toContain("uGyriNormalMap");
    expect(m1.fragmentShader).not.toContain("for (int i = 0; i < 64");

    m1.dispose();
    m2.dispose();
    m3.dispose();
    m4.dispose();
    gyri.dispose();
  });

  it("detects SwiftShader software tier with 512px shadow map, DPR 1.0 & autoUpdate false", () => {
    const fakeSwGl = {
      RENDERER: 1,
      VENDOR: 2,
      getExtension: () => null,
      getParameter: (p: number) => (p === 1 ? "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))" : "Google Inc."),
    } as unknown as WebGL2RenderingContext;
    const sw = detectRenderTier(fakeSwGl);
    expect(sw.tier).toBe("balanced-swiftshader");
    expect(sw.shadowMapSize).toBe(512);
    expect(sw.shadowAutoUpdate).toBe(false);
    expect(sw.maxDpr).toBe(1.0);
    expect(sw.minFrameIntervalMs).toBeGreaterThanOrEqual(125);
  });

  it("detects hardware GPU tier with <= 1024px clamped shadows & uncapped frame interval", () => {
    const fakeGpuGl = {
      RENDERER: 1,
      VENDOR: 2,
      getExtension: () => null,
      getParameter: (p: number) => (p === 1 ? "ANGLE (NVIDIA, NVIDIA GeForce RTX 4080)" : "Google Inc."),
    } as unknown as WebGL2RenderingContext;
    const gpu = detectRenderTier(fakeGpuGl);
    expect(gpu.tier).toBe("high-gpu");
    expect(gpu.shadowMapSize).toBe(1024);
    expect(gpu.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(gpu.shadowAutoUpdate).toBe(true);
    expect(gpu.minFrameIntervalMs).toBe(0);
  });

  it("clamps negative/huge rAF delta times and computes smooth exponential damping", () => {
    expect(clampDeltaTime(-0.5)).toBe(0);
    expect(clampDeltaTime(Number.NaN)).toBe(0);
    expect(clampDeltaTime(0.016)).toBeCloseTo(0.016, 6);
    expect(clampDeltaTime(2.5)).toBe(0.05);
    expect(dampFactor(8, 0.016)).toBeGreaterThan(0.1);
    expect(dampFactor(8, 0.016)).toBeLessThan(0.2);
    expect(dampValue(0, 10, 8, 0.05)).toBeGreaterThan(3);
    const scratch = createScratchPool();
    expect(scratch.vec3A).toBeInstanceOf(THREE.Vector3);
    expect(scratch.raycaster).toBeInstanceOf(THREE.Raycaster);
  });

  it("defines all 5 neuro camera presets with finite 3D coordinates", () => {
    for (const key of ["hero", "motor", "connectome", "cutaway", "top"] as const) {
      const cfg = NEURO_CAMERA_PRESETS[key];
      expect(cfg.pos.every((n) => Number.isFinite(n))).toBe(true);
      expect(cfg.target.every((n) => Number.isFinite(n))).toBe(true);
    }
  });
});

describe("4. Wave 11 All-12 Field-Hardening Static Architecture Gates", () => {
  const viteCfg = readFileSync(resolve(WEB_ROOT, "vite.config.ts"), "utf-8");
  const indexHtml = readFileSync(resolve(WEB_ROOT, "index.html"), "utf-8");
  const stylesCss = readFileSync(resolve(WEB_ROOT, "src/styles.css"), "utf-8");
  const runtimeTs = readFileSync(resolve(WEB_ROOT, "src/graphics/studioStageRuntime.ts"), "utf-8");
  const viewportTsx = readFileSync(resolve(WEB_ROOT, "src/components/CorticalViewport3D.tsx"), "utf-8");
  const sceneTs = readFileSync(resolve(WEB_ROOT, "src/graphics/buildNeuroCortexScene.ts"), "utf-8");
  const appTsx = readFileSync(resolve(WEB_ROOT, "src/App.tsx"), "utf-8");

  it("Rule 1 & 4: uses continuous organic sculpted hemispheres, cerebellum, brainstem & grounded pedestal", () => {
    expect(sceneTs).toContain("buildSculptedHemisphereGeometry");
    expect(sceneTs).toContain("evaluateGyralFold");
    expect(sceneTs).toContain("buildSculptedCerebellumGeometry");
    expect(sceneTs).toContain("buildLoftedBrainstemGeometry");
    expect(sceneTs).toContain("LatheGeometry");
    expect(sceneTs).not.toContain("new THREE.PointLight");
  });

  it("Rule 2: caps PBR normalStrength <= 0.65 and normalScale <= 0.28", () => {
    const pbrTs = readFileSync(resolve(WEB_ROOT, "src/graphics/proceduralPbrFoundry.ts"), "utf-8");
    expect(pbrTs).toContain("Math.min(options.normalStrength ?? 0.58, 0.65)");
    expect(sceneTs).toContain("normalScale: new THREE.Vector2(0.24, 0.24)");
  });

  it("Rule 3: skips shader warmup frames & clamps displayed FPS strictly <= 60", () => {
    expect(runtimeTs).toContain("if (this.frameCounter > 2)");
    expect(runtimeTs).toContain("Math.min(60,");
  });

  it("Rule 5: enforces base './', Windows path normalization & single workbench-deep chunk", () => {
    expect(viteCfg).toContain('base: "./"');
    expect(viteCfg).toContain('id.split("\\\\").join("/")');
    expect(viteCfg).toContain('"workbench-deep"');
    expect(viteCfg).toContain('"graphics-aaa"');
    expect(appTsx).toContain('import("./components/WorkbenchDeep")');
  });

  it("Rule 10: sets preserveDrawingBuffer false, shadowMap.autoUpdate false on SW & WebGL2 fenceSync", () => {
    expect(runtimeTs).toContain("preserveDrawingBuffer: false");
    expect(runtimeTs).toContain("this.renderer.shadowMap.autoUpdate = this.activeTier === 'high-gpu'");
    expect(runtimeTs).toContain("fenceSync");
  });

  it("Rule 11: forbids backdrop-filter/backdrop-blur and feGaussianBlur across CSS & TSX", () => {
    expect(stylesCss).not.toMatch(/backdrop-filter\s*:/i);
    expect(stylesCss).not.toMatch(/className="[^"]*backdrop-blur/i);
    expect(viewportTsx).not.toMatch(/feGaussianBlur/i);
  });

  it("Rule 12: disables OrbitControls wheel zoom, gates wheel on Ctrl/Meta/Alt, uses overflow-x: clip only", () => {
    expect(viewportTsx).toContain("controls.enableZoom = false");
    expect(viewportTsx).toContain("if (!(e.ctrlKey || e.metaKey || e.altKey))");
    expect(stylesCss).toContain("overflow-x: clip");
    // Ensure html, body block does NOT contain overscroll-behavior: contain or scroll-behavior: smooth
    const htmlBodyBlock = stylesCss.slice(stylesCss.indexOf("html,\nbody"), stylesCss.indexOf(".app-shell"));
    expect(htmlBodyBlock).not.toContain("overscroll-behavior");
    expect(htmlBodyBlock).not.toContain("overflow-x: hidden");
    expect(htmlBodyBlock).not.toContain("scroll-behavior: smooth");
  });

  it("Security: enforces zero external CDN fonts/scripts in web/index.html", () => {
    expect(indexHtml).not.toContain("fonts.googleapis.com");
    expect(indexHtml).not.toContain("unpkg.com");
    expect(indexHtml).not.toContain("cdn.jsdelivr.net");
    expect(indexHtml).toContain("script-src 'self'");
    expect(indexHtml).not.toContain("unsafe-eval");
  });

  it("i18n: maintains full symmetric EN & VI keys including new Kalman, Spike & Workbench strings", () => {
    expect(Object.keys(TRANSLATIONS.vi.kalman).sort()).toEqual(Object.keys(TRANSLATIONS.en.kalman).sort());
    expect(Object.keys(TRANSLATIONS.vi.workbenchTabs).sort()).toEqual(Object.keys(TRANSLATIONS.en.workbenchTabs).sort());
    expect(TRANSLATIONS.vi.viewport.lightingDaylight).toContain("NGÀY");
    expect(TRANSLATIONS.vi.viewport.presetCutaway).toContain("CẮT");
  });
});

describe("5. Extended Stress, Edge-Case & Deterministic Clinical Invariants", () => {
  it.each(["rest", "left_hand", "right_hand", "p300_target", "focus_gamma"] as const)(
    "produces bounded normalized_activity [0, 1] across all 64 electrodes for mental_state=%s",
    (mentalState) => {
      const res = analyzeEeg({ mental_state: mentalState, seed: 42 });
      expect(res.channels).toHaveLength(64);
      for (const ch of res.channels) {
        expect(ch.normalized_activity).toBeGreaterThanOrEqual(0);
        expect(ch.normalized_activity).toBeLessThanOrEqual(1);
      }
    },
  );

  it.each([0, 45, 90, 135, 180, 225, 270, 315])(
    "matches exact Cartesian target coordinates on 80 mm reach circle for angle=%i deg",
    (deg) => {
      const kf = decodeKalmanCursor({ target_angle_deg: deg, target_radius_mm: 80.0, seed: 2026 });
      const rad = (deg * Math.PI) / 180;
      expect(kf.target_x_mm).toBeCloseTo(80 * Math.cos(rad), 2);
      expect(kf.target_y_mm).toBeCloseTo(80 * Math.sin(rad), 2);
      expect(kf.trajectory[kf.trajectory.length - 1].t_sec).toBeCloseTo(2.0, 2);
    },
  );

  it.each([
    [32, 16, 512],
    [64, 16, 1024],
    [128, 16, 2048],
  ])(
    "scales micro-thread array geometry (%i threads x %i sites = %i total sites) cleanly",
    (threads, sites, expectedTotal) => {
      const sp = analyzeSpikeSorting({ thread_count: threads, sites_per_thread: sites, seed: 1024 });
      expect(sp.total_sites).toBe(expectedTotal);
      expect(sp.mean_snr_db).toBeGreaterThan(15);
    },
  );

  it("preserves exact passband flatness within 1 dB at geometric center frequency across clinical bands", () => {
    for (const [lo, hi] of [
      [0.5, 45],
      [4, 30],
      [8, 30],
      [13, 45],
    ]) {
      const bw = butterworthBandpassResponse({ low_hz: lo, high_hz: hi, sampling_rate_hz: 256, notch_hz: null });
      expect(bw.center_freq_hz).toBeCloseTo(Math.sqrt(lo * hi), 3);
      expect(bw.center_gain_db).toBeGreaterThan(-1.2);
      expect(bw.center_gain_db).toBeLessThanOrEqual(0.05);
    }
  });

  it("supports setRepeat() tiling updates and safe idempotent dispose() on PBR stacks", () => {
    const stack = createPorcelainAlabasterPbr({ size: 256, repeatX: 1, repeatY: 1 });
    stack.setRepeat(3, 4);
    expect(stack.map.repeat.x).toBe(3);
    expect(stack.map.repeat.y).toBe(4);
    expect(stack.normalMap.repeat.x).toBe(3);
    expect(() => stack.dispose()).not.toThrow();
  });

  it("verifies deterministic P300 row/col scores highlight exact target row & column", () => {
    const res = runP300Speller({ target_symbol: "X", flash_repetitions: 8, noise_level: 0.3, seed: 300 });
    expect(res.decoded_symbol).toBe("X");
    expect(res.row_scores[res.target_row]).toBe(Math.max(...res.row_scores));
    expect(res.col_scores[res.target_col]).toBe(Math.max(...res.col_scores));
  });

  it("verifies Kalman velocity gain converges rapidly toward steady-state Riccati equilibrium", () => {
    const kf = decodeKalmanCursor({ target_angle_deg: 45, steps: 40, dt_sec: 0.05, noise_level: 0.35 });
    const gFirst = kf.trajectory[0].gain_vel;
    const gMid = kf.trajectory[19].gain_vel;
    const gEnd = kf.trajectory[39].gain_vel;
    expect(gFirst).toBeGreaterThan(gMid);
    expect(Math.abs(gEnd - gMid)).toBeLessThan(0.005);
  });
});
