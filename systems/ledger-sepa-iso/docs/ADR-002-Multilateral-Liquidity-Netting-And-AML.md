# ADR-002: Multilateral TARGET2/TIPS Liquidity Netting & Real-Time AML Graph Screening

## Status
Accepted (2026-12-04)

## Context
Real-time gross settlement (RTGS) eliminates settlement credit risk, yet funding every individual interbank leg on a gross basis ties up hundreds of millions of euros in central bank reserves. Meanwhile, instant `<10s` clearing also compresses the compliance window available to intercept sanctioned counterparties, multi-hop shell-account layering rings, and sub-threshold smurfing bursts before settlement becomes irrevocable.

## Decision
1. **Multilateral Netting Solver with Zero-Sum Conservation Proof**:
   - For any set of directed interbank payment obligations $(u \to v, a_{uv})$, compute three benchmarks simultaneously:
     - **Gross Liquidity Requirement**: $L_{\text{gross}} = \sum a_{uv}$.
     - **Bilateral Net Liquidity**: $L_{\text{bilateral}} = \sum_{u < v} |\sum a_{uv} - \sum a_{vu}|$.
     - **Multilateral Net Liquidity (TARGET2/TIPS)**: For each bank $i$, net position $N_i = \sum_{\text{in}} a_{\cdot i} - \sum_{\text{out}} a_{i\cdot}$, with total funding requirement $L_{\text{multi}} = \sum_{N_i < 0} |N_i|$.
   - Enforce and verify the algebraic conservation invariant $\sum_i N_i = 0.00\text{ EUR}$ on every netting batch.
   - Extract 2-bank bilateral pairs and 3-bank triangular offsetting loops to explain the `62%–78%` intraday liquidity reduction achieved across European Tier-1 banks.
2. **Composite Fuzzy Watchlist Screening (OFAC SDN & EU CFSP)**:
   - Normalize entity names and strip corporate legal suffixes (`LTD`, `GMBH`, `SA`, `AG`, `SPV`, `DAC`) before scoring.
   - Blend **Jaro-Winkler similarity (55%)** and **normalized Levenshtein distance (45%)** so transposed characters, omitted letters, and phonetic obfuscations trigger `RR04` quarantine at configurable threshold (`>= 0.80`) without false-positiving clean European corporates.
3. **Graph Topology Cycle & Smurfing Burst Detection**:
   - Execute bounded elementary cycle search (3 to 5 hops) over directed IBAN transfer graphs, flagging closed rings whose minimum-to-maximum leg amount retention ratio is `>= 72%` (indicative of pass-through shell layering).
   - Group sub-threshold transfers (`78%..100%` of the `EUR 10,000` reporting ceiling) by beneficiary IBAN within a 15-minute window (`<= 900s`), automatically quarantining bursts of `>= 3` splits aggregating `> EUR 22,000`.
   - Surface all quarantined IBANs and transaction IDs directly to the 3D interbank topology visualizer for immediate visual isolation.

## Consequences
- Treasury teams quantify exact TARGET2/TIPS reserve savings (`62%–78%`) alongside mathematical zero-sum verification.
- Compliance officers observe sanctions hits, layering rings, and smurfing bursts quarantined inside the real-time `<10s` clearing loop.
