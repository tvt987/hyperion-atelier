# ADR-002: SPIFFE/SPIRE Short-Lived mTLS SVID Rotation & Blast-Radius Containment

- **Status:** Accepted
- **Date:** 2026-12-04
- **System:** Aegis Zero-Trust IAM (`aegis-zero-trust-iam` v3.0)
- **Authors:** Security Architecture Team

## Context

Traditional perimeter VPN architectures rely on flat RFC1918 east-west network trust combined with long-lived static API keys (often rotated every 90 days or longer) and phishable MFA methods (SMS OTP, RFC 6238 TOTP). When an adversary phishes a single contractor or engineer using an Adversary-in-the-Middle (AiTM) reverse proxy (e.g., Evilginx2), the stolen session enables multi-hop lateral traversal across internal microservices and crown-jewel databases over an industry-average dwell time exceeding 200 days.

## Decision

1. **SPIFFE/SPIRE Cryptographic Workload Identity (15-Minute X.509 SVIDs):**
   - Every gateway, microservice, and vault workload receives a cryptographically attested SPIFFE ID (`spiffe://aegis.corp/ns/<namespace>/sa/<workload>`) via SPIRE Agent (`k8s_psat + tpm_devid`).
   - X.509 SVIDs are issued with an aggressive **15-minute TTL** (`900s`) and automatically rotated in memory at 50% TTL (`450s`).
   - Compared to static 90-day API keys (`129,600 min`), 15-minute SVIDs cut the maximum credential exposure window by **8,640x (`-99.988%`)**. Under an exponential attacker lateral-pivot hazard model (median pivot 45 min), mean exploitation probability drops from `100%` (static 90d key) to `10.9%` (15m SVID) even before ReBAC policy denial.

2. **FIDO2 / WebAuthn Phishing-Resistant Passkey Step-Up (NIST SP 800-63B AAL3):**
   - Administrative bastions, PCI cardholder vaults, and Citadel HSMs (`vault:kms-root-hsm`, `vault:spire-ca-root`, `vault:webauthn-hsm`) enforce hardware-bound WebAuthn Passkeys (`clientDataJSON.origin` cryptographically signed by ECDSA P-256 hardware key).
   - Phishable credentials (`sms-otp` at 18.5/100 phishing resistance; `totp` at 46.0/100) are cryptographically rejected at the step-up gate.

3. **Attack-Graph BFS Blast-Radius Verification:**
   - The `BreachGraphEngine` models the 27-node enterprise identity graph (5 edge identities, 4 gateways, 7 microservices, 8 crown-jewel data vaults, 3 central cryptographic Citadel HSMs — 22 infrastructure assets and 11 crown-jewel assets).
   - Every lateral hop is evaluated under three independent Zero-Trust gates: **SPIFFE mTLS Peer Policy**, **FIDO2 Passkey Step-Up**, and **Zanzibar ReBAC Check**.
   - Comparing **Flat Perimeter VPN** (`22/22` reachable infrastructure assets, `11/11` crown jewels) against **Zero-Trust SPIFFE + ReBAC** cuts reachable infrastructure blast radius for compromised contractor credentials (`user:dave`) from `22 -> 2` (**`-90.9%` / `-91%`**, `0/11` crown jewels) and restricts privileged engineering accounts (`user:bob`, `user:carol`) to `1/11` scoped crown-jewel vault (**`-90.9%` / `-91%`** crown-jewel blast-radius reduction).

4. **Executable Policy-as-Code Export:**
   - The control plane exports synchronized **OpenFGA 1.1 DSL**, **OPA Rego v1**, and **SPIFFE Trust Bundle JSON** artifacts directly from live topology parameters so policy changes propagate cleanly into CI/CD GitOps pipelines.

## Consequences

- **Positive:** Lateral movement is halted deterministically at the nearest SPIFFE/ReBAC containment boundary, reducing mean breach containment from months to seconds (`~6.5s` automated SVID revocation).
- **Positive:** Eliminates secret sprawl — zero static bearer tokens or long-lived service passwords stored in environment variables or config files.
- **Trade-off:** Requires redundant SPIRE Server HA deployments with hardware-backed upstream Root CA protection and strict NTP clock synchronization across workload nodes.
