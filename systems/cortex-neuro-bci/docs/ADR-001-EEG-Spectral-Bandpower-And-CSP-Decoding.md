# ADR-001: 64-Channel EEG Spectral Bandpower Decomposition & Common Spatial Patterns (CSP) Decoding

- **Status:** Accepted
- **Date:** 2026-12-04
- **Authors:** Truong Van Tinh (Cortex Neuro BCI Architecture)

## Context
Clinical non-invasive Brain-Computer Interfaces (BCI) operating over a 64-channel International 10-10 scalp montage must simultaneously suppress sub-0.5 Hz electrode polarization drift, high-frequency electromyographic (EMG) interference, and 50/60 Hz AC powerline hum while preserving zero phase distortion across sensorimotor Mu (`8-13 Hz`) and Beta (`13-30 Hz`) rhythms. Furthermore, static deployments on GitHub Pages require an exact deterministic browser twin matching the FastAPI Python DSP backend without numerical divergence.

## Decision
1. **Zero-Phase Forward-Backward Biquad Cascade (`filtfilt`)**:
   - Use Robert Bristow-Johnson (RBJ) 2nd-order Butterworth high-pass (`0.5 Hz`, `Q = 0.7071`), low-pass (`45.0 Hz`, `Q = 0.7071`), and mains notch (`50/60 Hz`, `Q = 6.0`) biquad sections applied forward and backward with odd-reflection edge padding (`pad = 48`).
   - Guarantees zero group delay so Event-Related Potential (ERP) peaks remain anchored at their true physiological latency while yielding `> 25 dB` steady-state mains hum rejection.
2. **Hann-Windowed Welch FFT Power Spectral Density**:
   - Implement an explicit iterative Cooley-Tukey radix-2 FFT (`nperseg = 256`, `50%` overlap at `fs = 256 Hz`, `df = 1.0 Hz`) identically in Python 3.12 and TypeScript.
   - Decompose PSD across clinical bands: Delta (`0.5-4 Hz`), Theta (`4-8 Hz`), Alpha/Mu (`8-13 Hz`), Beta (`13-30 Hz`), and Gamma (`30-80 Hz`).
3. **Ramoser (2000) Common Spatial Patterns (CSP) via 8x8 Jacobi Eigensolver**:
   - Extract spatial covariance matrices across 8 bilaterally symmetric motor-strip electrodes (`FC3, FC4, C5, C3, C4, C6, CP3, CP4`).
   - Solve the generalized eigenvalue problem via whitening of composite covariance `Sigma_c = Sigma_L + Sigma_R` using a pure deterministic symmetric Jacobi eigensolver, extracting top-2 and bottom-2 spatial filters `W` and zero-centered log-variance contrast features.
   - Pair CSP features with contralateral C3/C4 Mu & Beta Event-Related Desynchronization (ERD%) and compute Wolpaw et al. (2002) Information Transfer Rate (`ITR` in `bits/min`).

## Consequences
- **1:1 Backend-Frontend Parity:** Pure algorithmic implementation eliminates SciPy/NumPy vs JS numeric drift; parity tests verify identical Mulberry32 PRNG streams, Welch PSD bins, CSP weights, and Wolpaw ITR across Python and TypeScript.
- **Sub-100ms End-to-End Decoding:** Deterministic 64-channel synthesis, filtering, and Welch FFT execute rapidly in both FastAPI and browser runtimes without WebAssembly overhead.
- **Clinical Interpretability:** Exposing per-channel C3/C4 ERD%, CSP spatial weights, and Laterality Index enables immediate verification of contralateral motor cortex activation.
