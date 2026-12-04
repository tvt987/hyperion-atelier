# ADR-001: HotStuff 3-Chain Quorum Certificate Safety & Linear View-Change

- **Status:** Accepted
- **Date:** 2026-12-04
- **Context:** `tvt987/chrono-consensus-bft` v3.0 Institutional BFT Consensus Lab

## 1. Context & Problem Statement

Classical Practical Byzantine Fault Tolerance (PBFT) achieves safety under partial synchrony with $n \ge 3f + 1$ validators, but pays $O(n^2)$ message complexity during normal-case all-to-all Prepare/Commit broadcasts and $O(n^3)$ during view-change leader replacement. At validator set sizes $n \ge 16$, quadratic message fan-out causes tail-latency congestion and limits institutional decentralization.

Chrono BFT models a unified **HotStuff 3-Chain + Tendermint/CometBFT** state machine that delivers:
1. **$O(n)$ linear authenticator complexity** per consensus view via threshold BLS12-381 signature aggregation at the leader.
2. **Deterministic instant finality** with zero probabilistic reorgs via a strict 3-phase lock (`Prepare -> Pre-Commit -> Commit -> Decide`).
3. **1:1 cryptographic determinism** across both the `.NET 10` Minimal API backend and the browser-side TypeScript twin.

## 2. Mathematical Safety Proof (`3f + 1` Quorum Intersection)

Let $N$ be the total number of active validators with $f = \lfloor (N - 1) / 3 \rfloor$ maximum Byzantine adversaries and quorum size $q = 2f + 1$.

For any two Quorum Certificates $QC_1$ and $QC_2$ formed in the same epoch:
$$|Q_1 \cap Q_2| = |Q_1| + |Q_2| - |Q_1 \cup Q_2| \ge (2f + 1) + (2f + 1) - (3f + 1) = f + 1$$

Because at most $f$ validators are Byzantine, any pair of valid QCs **must overlap in at least one honest validator**.

### Stake-Weighted Guard
In addition to validator cardinality ($|Q| \ge 2f + 1$), Chrono BFT verifies weighted voting power:
$$\sum_{i \in Q} \text{stake}_i \ge \left\lfloor \frac{2 \cdot S_{\text{epoch}}}{3} \right\rfloor + 1$$

Genesis validator stakes are bounded within `[10,000 .. 11,000]` CHR so that for every $N \in [4, 22]$, every worst-case subset of $2f + 1$ validators strictly exceeds $\frac{2}{3} S_{\text{epoch}}$.

### Why Three Phases (`Prepare -> Pre-Commit -> Commit`)?
- **Prepare QC:** Certifies that a quorum observed the leader's proposal for view $v$.
- **Pre-Commit QC (`lockedQC`):** Establishes the Tendermint Polka / HotStuff safety lock. Honest validators refuse to vote for any conflicting branch unless justified by a higher-view QC (`SafeNode` predicate).
- **Commit QC:** Certifies that at least $f + 1$ honest validators hold `lockedQC` on the proposal, guaranteeing that no future view can assemble a conflicting `Prepare QC`.
- **Decide:** Finalizes the block deterministically and updates state root.

## 3. Consequences

- **Positive:** View-change message complexity drops from $O(n^3)$ (PBFT) to $O(n)$ (HotStuff), yielding $> 8\times$ fewer messages at $n = 16$ and $> 20\times$ at $n = 40$.
- **Trade-off:** Adds one extra half-RTT phase compared to 2-phase PBFT in the zero-fault fast path, traded deliberately for linear leader rotation and optimistic responsiveness after Global Stabilization Time (GST).
