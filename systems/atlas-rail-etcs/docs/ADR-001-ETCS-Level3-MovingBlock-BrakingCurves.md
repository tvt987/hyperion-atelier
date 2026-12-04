# ADR-001: ETCS Level-3 Moving-Block Signaling & UNISIG SUBSET-026 Braking Curves

## Status
Accepted (Baseline 3 R2 Digital Twin Architecture)

## Context
High-speed European railway corridors (e.g., Gotthard Base Tunnel, LGV Sud-Est, Milan-Bologna AV) operating at `250-320 km/h` hit structural capacity ceilings under legacy track-circuit fixed-block signaling (ETCS Level-2). Fixed-block detection quantizes End of Authority (EOA) updates to discrete track-circuit boundaries (`1,500-2,500 m`), introducing an entire extra occupied block plus quantization overhang into minimum headway separation.

Atlas Rail ETCS v3.0 requires a deterministic, mathematically verifiable braking-supervision and traction-resistance engine mirrored 1:1 between the `.NET 10` Minimal API backend (`EtcsPhysicsEngine.cs`) and the browser-side TypeScript twin (`etcsEngine.ts`).

## Decision
1. **Davis Traction & Aerodynamic Resistance with Exact Trigonometric Gradient:**
   Model longitudinal running resistance as:
   `F_r(v, theta) = A + B*v + C*v^2 + m*g*sin(theta)`
   where `sin(theta) = gradePermille / sqrt(1000^2 + gradePermille^2)` rather than small-angle approximations, preserving accuracy across steep Alpine grades up to `+/- 40 permille`.
2. **UNISIG SUBSET-026 Four-Curve Supervision Hierarchy:**
   Solve exact closed-form kinematic braking speed envelopes as a function of distance `d` to EOA:
   - **EBI (Emergency Brake Intervention):** Uses `a_eb_eff = max(a_sb_eff + 0.15, a_eb * mu + g*sin(theta))`, `t_eb = 2.0 s` build-up, and `d_svl = 150 m` supervised danger-point overlap.
   - **SBI (Service Brake Intervention):** Uses `a_sb_eff = a_sb * mu + g*sin(theta)` (`0.9 m/s^2` nominal service deceleration) with `t_sbi = 2.5 s`.
   - **Warning (W) & Permitted (P):** Add sequential driver reaction margins (`2.0 s` auditory warning + `4.0 s` DMI indication), strictly enforcing `0 <= v_P(d) <= v_W(d) <= v_SBI(d) <= v_EBI(d)` at every spatial sample.
3. **UIC 406 Headway Comparison (L2 Fixed-Block vs L3 Moving-Block):**
   - Level-2 quantizes braking distance onto `blockLengthM` sections plus one occupied block and `14 s` track-circuit release + `6 s` RBC confirmation.
   - Level-3 leverages continuous Train Integrity Monitoring System (TIMS) rear-end reporting and FRMCS/RBC updates (`4 s + 3 s`) with a `200 m` continuous safety envelope.
   - At the default `300 km/h` Frecciarossa ETR 1000 corridor configuration (`2,200 m` legacy blocks, `0.9 m/s^2` service decel), Moving-Block elevates theoretical corridor throughput from `20.81` to `29.55 trains/hour/track` (`+42.03%`).

## Consequences
- Both backend xUnit (`>= 55` tests) and frontend Vitest (`>= 45` tests) assert bit-for-bit parity on golden vectors and strict safety invariants (`v_P <= v_W <= v_SBI <= v_EBI`).
- Changing adhesion (`dry / wet / frost`), gradient, or block length propagates deterministically into braking curves, 3D safety-envelope ribbon length, and timetable headway bounds.
