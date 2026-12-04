# ADR-002: Farwell-Donchin P300 Evoked Potential BCI Pipeline & BIDS v1.9.0 Compliance

- **Status:** Accepted
- **Date:** 2026-12-04
- **Authors:** Truong Van Tinh (Cortex Neuro BCI Architecture)

## Context
Visual P300 oddball spellers rely on extracting a low-amplitude (`+8 to +15 uV`) centroparietal positive deflection peaking approximately `+300 ms` after rare attended stimulus onset over `Pz / CPz / Cz` embedded inside spontaneous background EEG (`20-50 uV`). Single-trial signal-to-noise ratio (SNR) is insufficient for reliable 36-class (`6x6`) character decoding without coherent epoch averaging, and clinical research workflows require interoperable BIDS / EDF+ metadata archives.

## Decision
1. **Coherent Epoch Averaging (`-200 ms .. +800 ms` Window)**:
   - Model target epochs with early visual evoked components (`N100` at `105 ms`, `P200` at `188 ms`), target-specific oddball `N200` (`232 ms`), dominant `P300` Gaussian positive deflection centered around `+300 ms`, and late negative recovery, combined with AR(1) colored EEG background noise scaled by `1 / sqrt(K)` where `K` is the number of row/column flash repetitions (`1..15`).
   - Measure pre-stimulus baseline RMS (`-200..0 ms`) against peak amplitude in the `+240..+420 ms` detection window to report clinical SNR in `dB`.
2. **Row-Column Matched-Filter Speller Decoder & Wolpaw ITR (`N = 36`)**:
   - Score all 6 rows and 6 columns independently across the standard 36-symbol Farwell-Donchin grid (`A-Z`, `1-9`, `_`) and compute joint softmax confidence alongside theoretical speller accuracy and `ITR = B(36, P) * 60 / T_sel` where `T_sel = 12 * K * SOA / 1000`.
   - Expose the `Pz` evoked dipole amplitude directly to the 3D Three.js cortical topography so P300 stimulus triggers an Evoked Coral (`#E11D48`) parietal burst and inter-hemispheric visual-parietal neural arcs (`Oz -> Pz -> CPz -> Cz -> Fz`).
3. **BIDS v1.9.0 & EDF+ Metadata Serialization**:
   - Provide `/api/v1/export-bids` and matching client export generating standard `sub-XX_ses-XX_task-*_eeg.json` sidecars, 64-channel `_channels.tsv` rows with impedance status flags (`<= 20 kOhm`), `_events.tsv` stimulus markers, EDF+ technical header records, and a canonical SHA-256 integrity checksum.

## Consequences
- **Transparent Speed-Accuracy Tradeoff:** Clinicians and engineers can sweep `flash_repetitions` and `stimulus_soa_ms` to observe the exact `sqrt(K)` SNR improvement versus selection time (`T_sel`) trade-off on Wolpaw ITR.
- **Standards Interoperability:** BIDS v1.9.0 JSON/TSV outputs integrate directly with downstream MNE-Python and EEGLAB neuroimaging pipelines.
