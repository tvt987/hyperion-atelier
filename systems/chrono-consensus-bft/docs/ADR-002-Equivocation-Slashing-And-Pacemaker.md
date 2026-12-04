# ADR-002: Byzantine Equivocation Slashing (5%–33%) & Pacemaker View-Change

- **Status:** Accepted
- **Date:** 2026-12-04
- **Context:** `tvt987/chrono-consensus-bft` v3.0 Institutional BFT Consensus Lab

## 1. Context & Threat Model

Byzantine validators threaten BFT networks through two distinct fault vectors:
1. **Omission / Silent Leader (Liveness Fault):** The elected leader for view $v$ crashes, censors proposals, or suffers an asymmetric network partition.
2. **Equivocation / Double-Signing (Safety Attack):** A malicious validator signs two conflicting block hashes $H_A \neq H_B$ for the same `(height, view, phase)` tuple in an attempt to forge two diverging Quorum Certificates across partitioned honest subsets.

## 2. Architectural Decisions

### Decision A: Exponential Backoff Pacemaker with `TimeoutCertificate (TC)`
When the active leader $L(v)$ fails to broadcast a valid proposal within $\Delta_v$:
$$\Delta_v = (3 \cdot \Delta_{\text{net}}) \cdot 1.5^{\min(6, c - 1)}$$
where $c$ is the consecutive timeout counter. Replicas transmit signed `NEW_VIEW(v, highQC)` messages to the successor leader $L(v + 1)$ (skipping tombstoned validators). Once $\ge 2f + 1$ `NEW_VIEW` messages accumulate, the successor aggregates a deterministic `TimeoutCertificate (TC)` and safely resumes proposing on top of the highest observed `highQC`.

### Decision B: Automatic Fraud-Proof Verification & Correlated Slashing (`5%`–`33%`)
Every vote is indexed by `(validatorId, height, view, phase)`. Receiving two distinct valid signatures over $H_A \neq H_B$ immediately emits a cryptographic `EquivocationFraudProof` (`tendermint/DuplicateVoteEvidence` compatible) with deterministic evidence hash `0xevd_<sha256>`.

To deter coordinated Byzantine cartels without over-penalizing an isolated operator misconfiguration, Chrono BFT applies a **correlated slashing curve** strictly bounded to `[5.0%, 33.0%]`:
$$\text{slashPct}(k, f) = \begin{cases} 5.0\% & \text{if } k = 1 \\ \operatorname{clamp}\!\left(5.0 + 28.0 \cdot \min\!\left(1, \frac{k - 1}{\max(1, f)}\right),\ 5.0,\ 33.0\right) & \text{if } k > 1 \end{cases}$$

- **Isolated equivocation ($k = 1$):** `5.0%` stake burn + permanent tombstoning (matching Cosmos Hub / CometBFT baseline).
- **Correlated coalition ($1 < k \le f$):** Scales linearly up to `26%`–`33%` as coalition size approaches the safety boundary $f$.
- **Safety-breach cartel ($k > f$):** Hits maximum `33.0%` correlated burn, raises `ForkRiskDetected`, and halts unsafe commits.

## 3. Consequences

- **Accountable Safety:** Even if a coalition $k > f$ attempts to force a fork, cryptographic `DuplicateVoteEvidence` bundles are immediately exportable in CometBFT ABCI JSON format with SHA-256 bundle checksums for governance forensics and on-chain slashing.
- **Zero-Manual Recovery:** Under any single or multi-validator equivocation where $k \le f$, Pacemaker rotates away from any compromised leader and commits the round within one view-change cycle.
