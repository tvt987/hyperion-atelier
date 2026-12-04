# ADR-001: SEPA Instant (<10s SCT Inst) ISO 20022 Clearing Pipeline & ISO 13616 IBAN Mod-97

## Status
Accepted (2026-12-04)

## Context
The European Payments Council (EPC) SEPA Instant Credit Transfer (SCT Inst) scheme and the EU Instant Payments Regulation (Regulation (EU) 2024/886) mandate 24/7/365 real-time euro clearing with an absolute end-to-end settlement timeout of **10 seconds (10,000 ms)** and a single-transfer scheme ceiling of **EUR 100,000.00**. Production clearing gateways operating on Eurosystem TARGET Instant Payment Settlement (TIPS) target sub-**1.8 second** median end-to-end finality (`pacs.008` origination -> sanctions screening -> TIPS RTGS reservation -> beneficiary credit -> `pacs.002` `ACSC` confirmation).

To eliminate downstream clearing rejects (`AC01`, `RC01`, `AM02`, `RR04`), syntactic and mathematical account validation must execute at the originator edge in microseconds before committing prefunded TIPS liquidity.

## Decision
1. **Streaming ISO 13616 Mod-97-10 IBAN Engine**:
   - Normalize input by removing whitespace/hyphens and upper-casing ASCII characters.
   - Enforce per-country exact SEPA length specifications across 12 Eurozone registries (`DE=22`, `FR=27`, `NL=18`, `ES=24`, `IT=27`, `BE=16`, `AT=20`, `IE=22`, `LU=20`, `FI=18`, `PT=25`, `GR=27`).
   - Rearrange first 4 characters to the tail, expand `A..Z` to `10..35`, and evaluate `remainder = (remainder * 10 + digit) % 97` without arbitrary-precision heap allocations. Valid IBANs strictly satisfy `mod 97 == 1`.
   - Generator computes check digits deterministically as `98 - (BBAN + CC + "00") mod 97`.
2. **ISO 9362 BIC/SWIFT Validation**:
   - Validate 8-character or 11-character BIC structure (`4 alpha bank + 2 alpha country + 2 alnum location + optional 3 alnum branch`), canonicalizing 8-char BICs with `XXX` head-office suffix.
3. **Deterministic 5-Stage Latency Waterfall & ISO External Reason Codes**:
   - Model every payment across 5 discrete clearing stages (`originator_psp`, `iso_pacs008`, `aml_sanctions`, `tips_rtgs`, `beneficiary_credit`).
   - Emit authoritative ISO 20022 `pacs.002.001.10` status codes (`ACSC` settled vs `RJCT` rejected) with standard external status reason codes (`AC01` invalid IBAN, `RC01` invalid BIC, `AC03` invalid currency, `AM02` over limit, `AM04` insufficient TIPS liquidity, `AM09` invalid amount, `RR04` regulatory sanctions quarantine, `TM01` >10s timeout).
4. **Strict XML Serialization (`pacs.008.001.08` & `camt.053.001.08`)**:
   - Serialize XML using DOM/XDocument tree builders rather than string concatenation to prevent XML injection and guarantee well-formed UTF-8 payloads with exact `CtrlSum`, `NbOfTxs`, `LclInstrm/Cd=INST`, `ChrgBr=SLEV`, and SHA-256 payload digest.

## Consequences
- Zero unescaped XML defects and 100% reproducible Mod-97 parity between the `.NET 10` clearing API and the TypeScript interactive digital twin.
- Deterministic latency waterfall exposes SLA margins against both the internal `1,800 ms` target and the hard `10,000 ms` EPC timeout.
