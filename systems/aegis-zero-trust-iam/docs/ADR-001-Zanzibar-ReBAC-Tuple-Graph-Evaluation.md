# ADR-001: Google Zanzibar / OpenFGA ReBAC Relation-Tuple Graph Evaluation

- **Status:** Accepted
- **Date:** 2026-12-04
- **System:** Aegis Zero-Trust IAM (`aegis-zero-trust-iam` v3.0)
- **Authors:** Security Architecture Team

## Context

Coarse-grained Role-Based Access Control (RBAC) breaks down in high-scale microservice and multi-tenant banking/enterprise architectures. Static role explosion forces teams into overly permissive wildcard roles (`role:prod-engineer`), which turns a single compromised workstation or contractor account into full east-west lateral movement across payment ledgers, PII directories, and cryptographic HSM vaults.

To achieve fine-grained, auditable, sub-millisecond authorization decisions that align with Google Zanzibar and CNCF OpenFGA, Aegis models authorization as a directed relation-tuple graph `(subject, relation, object)` augmented with contextual cryptographic caveats.

## Decision

1. **Canonical Relation-Tuple Data Model:**
   Every permission fact is represented as `(Subject, Relation, ObjectId, Condition?)`, supporting:
   - **Direct tuples:** `(user:alice, owner, org:aegis)`
   - **Userset references:** `(group:payments-eng#member, editor, svc:ledger-core)` enabling transitive nested group resolution (`group:payments-eng#member -> group:engineering-all`).
   - **Computed userset hierarchies:** Schema rewrite rules expand stronger relations monotonically (`owner -> editor -> viewer`, `quorum_signer -> admin -> operator`) without duplicating tuples.
   - **Tuple-to-Userset (TTU) propagation:** Objects linked by a `parent` relation inherit scoped read/operator grants (`svc:ledger-core -> parent -> vault:ledger-db`), while high-security HSM operations (`quorum_signer`) explicitly prohibit implicit inheritance.

2. **Contextual Cryptographic Caveats:**
   Tuples optionally carry condition guards (`valid_spiffe_svid`, `passkey_aal3`) evaluated at traversal time against live request metadata (`mtlsVerified`, `svidTtlMinutes <= 60`, `passkeyVerified`). A tuple match fails closed if the underlying mTLS certificate is stale or FIDO2 WebAuthn hardware attestation is absent.

3. **Deterministic Cycle Guard & Proof Trace:**
   Cyclic group memberships (`group:a#member -> group:b#member -> group:a#member`) are common operational hazards in enterprise directories. The evaluator maintains a per-branch active visitation set (`objectId#relation`) and bounded recursion depth (`maxDepth <= 32`). On cycle encounter, traversal terminates cleanly without stack overflow, increments `cyclesBroken`, flags `cycleDetected = true`, and continues inspecting alternative acyclic derivation paths. Every allowed decision emits an ordered `ProofTrace` suitable for SOC forensics and regulatory audits.

4. **1:1 Backend / Browser Digital Twin Parity:**
   Both the `.NET 10` policy engine (`ZanzibarRebacEngine.cs`) and the TypeScript client twin (`zanzibarTwin.ts`) execute identical rewrite precedence (direct -> userset -> computed -> TTU), caveat checks, and cycle-guard semantics.

## Consequences

- **Positive:** Eliminates role explosion, prevents privilege escalation via accidental inheritance into Citadel HSMs, and guarantees deterministic termination on cyclic directories.
- **Positive:** Every `Check(subject, relation, object)` yields an exact cryptographic proof trace for compliance reporting (SOC 2, PCI-DSS, ISO 27001).
- **Trade-off:** Deeply nested userset graphs increase traversal hops; production deployments cache hot `(object#relation)` subtrees with Zookie snapshot consistency tokens.
