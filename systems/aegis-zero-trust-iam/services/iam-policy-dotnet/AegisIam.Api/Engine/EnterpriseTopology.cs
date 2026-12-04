using AegisIam.Api.Models;

namespace AegisIam.Api.Engine;

public static class EnterpriseTopology
{
    public const string DefaultTrustDomain = "aegis.corp";

    public static IReadOnlyList<IdentityNode> Nodes { get; } =
    [
        // Ring 0: Edge Identities (5)
        new("user:dave", "Dave (External Contractor)", "edge-identity", 0, "spiffe://aegis.corp/ns/edge/sa/contractor-dave", false, 20, "sms-otp", "viewer", false, 0),
        new("user:bob", "Bob (Payments Engineer)", "edge-identity", 0, "spiffe://aegis.corp/ns/edge/sa/eng-bob", false, 45, "platform-passkey", "viewer", false, 0),
        new("user:carol", "Carol (SOC Analyst)", "edge-identity", 0, "spiffe://aegis.corp/ns/edge/sa/soc-carol", false, 40, "totp", "viewer", false, 0),
        new("user:alice", "Alice (Principal SRE)", "edge-identity", 0, "spiffe://aegis.corp/ns/edge/sa/sre-alice", false, 65, "fido2-hardware-passkey", "viewer", false, 0),
        new("workload:ci-runner", "CI/CD OIDC Runner", "edge-identity", 0, "spiffe://aegis.corp/ns/ci/sa/runner", false, 50, "spiffe-svid", "viewer", false, 0),

        // Ring 1: Zero-Trust Policy Gateways (4 Infrastructure Assets)
        new("gw:edge-envoy", "Envoy mTLS Edge PEP", "gateway", 1, "spiffe://aegis.corp/ns/ingress/sa/edge-envoy", false, 62, "spiffe-svid", "invoke", false, 180_000),
        new("gw:api-payments", "Payments Zero-Trust GW", "gateway", 1, "spiffe://aegis.corp/ns/ingress/sa/api-payments", false, 78, "spiffe-svid", "invoke", false, 340_000),
        new("gw:admin-bastion", "Passkey Admin Bastion", "gateway", 1, "spiffe://aegis.corp/ns/ingress/sa/admin-bastion", false, 88, "fido2-hardware-passkey", "invoke", true, 520_000),
        new("gw:ci-relay", "Artifact OIDC Relay GW", "gateway", 1, "spiffe://aegis.corp/ns/ci/sa/ci-relay", false, 70, "spiffe-svid", "invoke", false, 290_000),

        // Ring 2: Microservices Mesh (7 Infrastructure Assets)
        new("svc:customer-portal", "Customer Portal Service", "microservice", 2, "spiffe://aegis.corp/ns/app/sa/customer-portal", false, 55, "spiffe-svid", "viewer", false, 210_000),
        new("svc:ledger-core", "Settlement Ledger Core", "microservice", 2, "spiffe://aegis.corp/ns/fin/sa/ledger-core", false, 90, "spiffe-svid", "editor", false, 680_000),
        new("svc:fx-clearing", "FX Clearing Engine", "microservice", 2, "spiffe://aegis.corp/ns/fin/sa/fx-clearing", false, 88, "spiffe-svid", "editor", false, 610_000),
        new("svc:card-tokenizer", "PCI Card Tokenizer", "microservice", 2, "spiffe://aegis.corp/ns/pci/sa/card-tokenizer", false, 95, "spiffe-svid", "operator", true, 920_000),
        new("svc:identity-broker", "SPIRE / WebAuthn Broker", "microservice", 2, "spiffe://aegis.corp/ns/iam/sa/identity-broker", false, 94, "spiffe-svid", "operator", false, 850_000),
        new("svc:audit-indexer", "Immutable Audit Indexer", "microservice", 2, "spiffe://aegis.corp/ns/sec/sa/audit-indexer", false, 75, "spiffe-svid", "viewer", false, 320_000),
        new("svc:deploy-controller", "Signed Artifact Deployer", "microservice", 2, "spiffe://aegis.corp/ns/ops/sa/deploy-controller", false, 84, "spiffe-svid", "operator", false, 490_000),

        // Ring 3: Crown-Jewel Data Vaults (8 Infrastructure Assets, Crown Jewels)
        new("vault:ledger-db", "Core Financial Ledger DB", "crown-vault", 3, "spiffe://aegis.corp/ns/vault/sa/ledger-db", true, 98, "spiffe-svid", "viewer", false, 2_400_000),
        new("vault:pci-cards", "PCI-DSS Cardholder Vault", "crown-vault", 3, "spiffe://aegis.corp/ns/vault/sa/pci-cards", true, 99, "spiffe-svid", "admin", true, 3_600_000),
        new("vault:pii-directory", "Customer PII Directory", "crown-vault", 3, "spiffe://aegis.corp/ns/vault/sa/pii-directory", true, 96, "spiffe-svid", "viewer", true, 1_950_000),
        new("vault:audit-worm", "WORM Compliance Store", "crown-vault", 3, "spiffe://aegis.corp/ns/vault/sa/audit-worm", true, 92, "spiffe-svid", "auditor", false, 1_100_000),
        new("vault:fx-settlement", "SWIFT / FX Settlement DB", "crown-vault", 3, "spiffe://aegis.corp/ns/vault/sa/fx-settlement", true, 97, "spiffe-svid", "editor", true, 2_750_000),
        new("vault:customer-kyc", "KYC Biometric Archive", "crown-vault", 3, "spiffe://aegis.corp/ns/vault/sa/customer-kyc", true, 95, "spiffe-svid", "viewer", true, 1_850_000),
        new("vault:secret-kv", "Production Secrets KV", "crown-vault", 3, "spiffe://aegis.corp/ns/vault/sa/secret-kv", true, 97, "spiffe-svid", "operator", false, 2_100_000),
        new("vault:billing-warehouse", "Treasury Billing Warehouse", "crown-vault", 3, "spiffe://aegis.corp/ns/vault/sa/billing-warehouse", true, 93, "spiffe-svid", "viewer", true, 1_450_000),

        // Ring 4: Central Cryptographic Citadel HSMs (3 Infrastructure Assets, Crown Jewels)
        new("vault:kms-root-hsm", "Root KMS Master HSM", "citadel-hsm", 4, "spiffe://aegis.corp/ns/hsm/sa/kms-root", true, 100, "fido2-hardware-passkey", "quorum_signer", true, 5_500_000),
        new("vault:spire-ca-root", "SPIFFE Trust Root CA", "citadel-hsm", 4, "spiffe://aegis.corp/ns/hsm/sa/spire-ca-root", true, 100, "fido2-hardware-passkey", "quorum_signer", true, 4_800_000),
        new("vault:webauthn-hsm", "WebAuthn Attestation HSM", "citadel-hsm", 4, "spiffe://aegis.corp/ns/hsm/sa/webauthn-hsm", true, 99, "fido2-hardware-passkey", "quorum_signer", true, 3_900_000),
    ];

    public static IReadOnlyList<TopologyEdge> Edges { get; } =
    [
        // Edge Identities -> Gateways
        new("user:dave", "gw:edge-envoy", "HTTPS/TLS1.3", true, "invoke", true),
        new("user:dave", "gw:api-payments", "mTLS/SPIFFE", true, "invoke", true),
        new("user:bob", "gw:api-payments", "mTLS/SPIFFE", true, "invoke", true),
        new("user:bob", "gw:edge-envoy", "HTTPS/TLS1.3", true, "invoke", true),
        new("user:carol", "gw:edge-envoy", "HTTPS/TLS1.3", true, "invoke", true),
        new("user:carol", "gw:admin-bastion", "FIDO2+mTLS", true, "invoke", true),
        new("user:alice", "gw:admin-bastion", "FIDO2+mTLS", true, "invoke", true),
        new("user:alice", "gw:api-payments", "mTLS/SPIFFE", true, "invoke", true),
        new("workload:ci-runner", "gw:ci-relay", "OIDC+SPIFFE", true, "invoke", true),
        new("workload:ci-runner", "gw:admin-bastion", "mTLS/SPIFFE", true, "invoke", true),

        // Lateral Gateway peering (reachable in Flat VPN, gated in Zero-Trust)
        new("gw:edge-envoy", "gw:api-payments", "L4-Flat-Bridge", true, "invoke", true),
        new("gw:api-payments", "gw:admin-bastion", "L4-Flat-Bridge", true, "invoke", true),
        new("gw:admin-bastion", "gw:ci-relay", "L4-Flat-Bridge", true, "invoke", true),

        // Gateways -> Microservices
        new("gw:edge-envoy", "svc:customer-portal", "mTLS/SPIFFE", true, "viewer", true),
        new("gw:edge-envoy", "svc:audit-indexer", "mTLS/SPIFFE", true, "viewer", true),
        new("gw:edge-envoy", "svc:ledger-core", "mTLS/SPIFFE", true, "editor", true),
        new("gw:api-payments", "svc:ledger-core", "mTLS/SPIFFE", true, "editor", true),
        new("gw:api-payments", "svc:fx-clearing", "mTLS/SPIFFE", true, "editor", true),
        new("gw:api-payments", "svc:card-tokenizer", "mTLS/SPIFFE", true, "operator", true),
        new("gw:admin-bastion", "svc:identity-broker", "mTLS/SPIFFE", true, "operator", true),
        new("gw:admin-bastion", "svc:deploy-controller", "mTLS/SPIFFE", true, "operator", true),
        new("gw:ci-relay", "svc:deploy-controller", "mTLS/SPIFFE", true, "operator", true),

        // East-West Microservice mesh (flat in VPN, micro-segmented in Zero-Trust)
        new("svc:customer-portal", "svc:ledger-core", "gRPC/mTLS", true, "editor", true),
        new("svc:customer-portal", "svc:audit-indexer", "gRPC/mTLS", true, "viewer", true),
        new("svc:ledger-core", "svc:fx-clearing", "gRPC/mTLS", true, "editor", true),
        new("svc:ledger-core", "svc:card-tokenizer", "gRPC/mTLS", true, "operator", true),
        new("svc:identity-broker", "svc:deploy-controller", "gRPC/mTLS", true, "operator", true),

        // Microservices -> Crown-Jewel Data Vaults
        new("svc:customer-portal", "vault:pii-directory", "mTLS/SPIFFE", true, "viewer", true),
        new("svc:customer-portal", "vault:customer-kyc", "mTLS/SPIFFE", true, "viewer", true),
        new("svc:ledger-core", "vault:ledger-db", "mTLS/SPIFFE", true, "viewer", true),
        new("svc:ledger-core", "vault:billing-warehouse", "mTLS/SPIFFE", true, "viewer", true),
        new("svc:fx-clearing", "vault:fx-settlement", "mTLS/SPIFFE", true, "editor", true),
        new("svc:card-tokenizer", "vault:pci-cards", "mTLS/SPIFFE", true, "admin", true),
        new("svc:audit-indexer", "vault:audit-worm", "mTLS/SPIFFE", true, "auditor", true),
        new("svc:identity-broker", "vault:secret-kv", "mTLS/SPIFFE", true, "operator", true),
        new("svc:deploy-controller", "vault:secret-kv", "mTLS/SPIFFE", true, "operator", true),

        // Vaults / Services -> Central Cryptographic Citadel HSMs
        new("svc:identity-broker", "vault:spire-ca-root", "HSM/PKCS11+mTLS", true, "quorum_signer", true),
        new("svc:identity-broker", "vault:webauthn-hsm", "HSM/PKCS11+mTLS", true, "quorum_signer", true),
        new("svc:card-tokenizer", "vault:kms-root-hsm", "HSM/PKCS11+mTLS", true, "quorum_signer", true),
        new("vault:secret-kv", "vault:kms-root-hsm", "HSM/PKCS11+mTLS", true, "quorum_signer", true),
        new("vault:ledger-db", "vault:kms-root-hsm", "HSM/PKCS11+mTLS", true, "quorum_signer", true),
        new("vault:pci-cards", "vault:webauthn-hsm", "HSM/PKCS11+mTLS", true, "quorum_signer", true),
    ];

    public static IReadOnlyList<RelationTuple> DefaultTuples { get; } =
    [
        // Group memberships
        new("user:dave", "member", "group:external-contractors"),
        new("user:bob", "member", "group:payments-eng"),
        new("user:carol", "member", "group:soc-analysts"),
        new("user:alice", "member", "group:platform-sre"),
        new("user:alice", "member", "group:hsm-quorum"),
        new("workload:ci-runner", "member", "group:ci-workloads"),

        // Nested group hierarchy (shows transitive userset rewriting)
        new("group:payments-eng#member", "member", "group:engineering-all"),
        new("group:platform-sre#member", "member", "group:engineering-all"),

        // Gateway invocation policies
        new("group:external-contractors#member", "invoke", "gw:edge-envoy", "valid_spiffe_svid"),
        new("group:soc-analysts#member", "invoke", "gw:edge-envoy", "valid_spiffe_svid"),
        new("group:payments-eng#member", "invoke", "gw:api-payments", "valid_spiffe_svid"),
        new("group:platform-sre#member", "invoke", "gw:admin-bastion", "passkey_aal3"),
        new("group:ci-workloads#member", "invoke", "gw:ci-relay", "valid_spiffe_svid"),

        // Microservice least-privilege ReBAC tuples
        new("group:external-contractors#member", "viewer", "svc:customer-portal", "valid_spiffe_svid"),
        new("group:payments-eng#member", "editor", "svc:ledger-core", "valid_spiffe_svid"),
        new("group:soc-analysts#member", "viewer", "svc:audit-indexer", "valid_spiffe_svid"),
        new("group:platform-sre#member", "operator", "svc:identity-broker", "valid_spiffe_svid"),
        new("group:platform-sre#member", "operator", "svc:deploy-controller", "valid_spiffe_svid"),
        new("group:ci-workloads#member", "operator", "svc:deploy-controller", "valid_spiffe_svid"),

        // Tuple-to-Userset (TTU) parent ownership links
        new("svc:ledger-core", "parent", "vault:ledger-db"),
        new("svc:audit-indexer", "parent", "vault:audit-worm"),
        new("svc:identity-broker", "parent", "vault:secret-kv"),

        // Direct & Userset Crown-Jewel vault policies
        new("group:payments-eng#member", "viewer", "vault:ledger-db", "valid_spiffe_svid"),
        new("group:soc-analysts#member", "auditor", "vault:audit-worm", "valid_spiffe_svid"),
        new("group:platform-sre#member", "operator", "vault:secret-kv", "valid_spiffe_svid"),
        new("group:hsm-quorum#member", "quorum_signer", "vault:spire-ca-root", "passkey_aal3"),
        new("group:hsm-quorum#member", "quorum_signer", "vault:kms-root-hsm", "passkey_aal3"),

        // Organization root audit inheritance
        new("user:alice", "owner", "org:aegis"),
        new("org:aegis", "parent", "svc:audit-indexer"),
    ];

    public static IdentityNode? FindNode(string nodeId) =>
        Nodes.FirstOrDefault(n => string.Equals(n.Id, nodeId, StringComparison.OrdinalIgnoreCase));

    public static int InfrastructureAssetCount => Nodes.Count(n => n.Ring >= 1);

    public static int CrownJewelCount => Nodes.Count(n => n.IsCrownJewel);
}
