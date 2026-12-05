export type ArchitectureMode = "flat-vpn" | "partial-rbac" | "zero-trust-spiffe-rebac";

export type AuthMethodId =
  | "fido2-hardware-passkey"
  | "platform-passkey"
  | "spiffe-svid"
  | "totp"
  | "sms-otp"
  | "static-api-key";

export type CameraPreset = "graph" | "breach-ring" | "crown-vault" | "top-down";

export type LightingAtmosphere = "daylight" | "audit-dusk";

export type PolicyEffect = "ALLOW" | "DENY";

export type PolicyPrecedenceOutcome =
  | "EXPLICIT_DENY"
  | "EXPLICIT_ALLOW"
  | "REBAC_DENIED"
  | "DEFAULT_DENY";

export interface PolicyRule {
  id: string;
  description: string;
  effect: PolicyEffect;
  subjectPattern: string;
  action: string;
  resourcePattern: string;
  requireMtls?: boolean;
  maxSvidTtlMinutes?: number;
  requirePasskeyAal3?: boolean;
  minTrustLevel?: number;
}

export interface PolicyEvaluationRequest {
  subject: string;
  groups?: string[];
  action: string;
  resource: string;
  mtlsVerified: boolean;
  svidTtlMinutes: number;
  passkeyVerified: boolean;
  trustLevel: number;
  rebacAllowed: boolean;
  requireRebac?: boolean;
  rules?: PolicyRule[];
}

export interface PolicyEvaluationResponse {
  effect: PolicyEffect;
  precedenceOutcome: PolicyPrecedenceOutcome;
  winningRuleId: string | null;
  matchedDenyRules: string[];
  matchedAllowRules: string[];
  failedAbacConstraints: string[];
  summary: string;
}

export interface SvidChainVerificationRequest {
  spiffeId: string;
  expectedTrustDomain: string;
  issuedAtEpochSec: number;
  expiresAtEpochSec: number;
  nowEpochSec: number;
  maxAllowedTtlMinutes?: number;
  chainCertTrustAnchors: string[];
  pinnedRootAnchor: string;
  serialNumber: string;
  revokedSerials?: string[];
}

export interface SvidChainVerificationResponse {
  valid: boolean;
  reasonCode: string;
  trustDomain: string | null;
  workloadNamespace: string | null;
  serviceAccount: string | null;
  ttlMinutes: number;
  remainingSeconds: number;
  needsRotation: boolean;
  chainDepth: number;
}

export type NodeTier =
  | "edge-identity"
  | "gateway"
  | "microservice"
  | "crown-vault"
  | "citadel-hsm";

export interface RelationTuple {
  subject: string;
  relation: string;
  objectId: string;
  condition?: string | null;
}

export interface CaveatContext {
  mtlsVerified: boolean;
  svidTtlMinutes: number;
  passkeyVerified: boolean;
  trustDomain: string;
}

export interface RebacCheckRequest {
  subject: string;
  relation: string;
  objectId: string;
  additionalTuples?: RelationTuple[];
  replaceDefaultTuples?: boolean;
  context?: Partial<CaveatContext>;
  maxDepth?: number;
}

export interface ProofStep {
  stepIndex: number;
  ruleType:
    | "direct_tuple"
    | "caveat_verified_tuple"
    | "userset_rewrite"
    | "computed_userset"
    | "tuple_to_userset";
  sourceNode: string;
  relation: string;
  targetNode: string;
  detail: string;
}

export interface RebacCheckResponse {
  allowed: boolean;
  subject: string;
  relation: string;
  objectId: string;
  visitedCount: number;
  maxDepthReached: number;
  cycleDetected: boolean;
  cyclesBroken: number;
  evaluationLatencyUs: number;
  decisionSummary: string;
  deniedReason: string | null;
  proofTrace: ProofStep[];
}

export interface IdentityNode {
  id: string;
  label: string;
  tier: NodeTier;
  ring: number;
  spiffeId: string;
  isCrownJewel: boolean;
  criticalityScore: number;
  defaultAuthMethod: AuthMethodId;
  requiredRelation: string;
  requiresPasskeyStepUp: boolean;
  estimatedBreachImpactUsd: number;
}

export interface TopologyEdge {
  from: string;
  to: string;
  protocol: string;
  mtlsRequired: boolean;
  requiredRelation: string;
  flatVpnAllowed: boolean;
}

export interface BreachSimulationRequest {
  compromisedIdentityId: string;
  architectureMode?: ArchitectureMode;
  authMethod?: AuthMethodId;
  svidTtlMinutes?: number;
  requireMtls?: boolean;
  enforceRebac?: boolean;
  enforcePasskeyStepUp?: boolean;
  customTuples?: RelationTuple[];
}

export interface ReachableAsset {
  nodeId: string;
  label: string;
  tier: NodeTier;
  isCrownJewel: boolean;
  hopDistance: number;
  attackPath: string[];
  riskImpactUsd: number;
}

export interface BlockedLateralEdge {
  from: string;
  to: string;
  policyGate: string;
  blockReason: string;
  attemptedHop: number;
}

export interface ModeBlastMetrics {
  mode: ArchitectureMode;
  totalInfrastructureAssets: number;
  reachableAssets: number;
  totalCrownJewels: number;
  reachableCrownJewels: number;
  exposureScorePercent: number;
  estimatedBreachCostUsd: number;
  meanContainmentSeconds: number;
  compromisedNodes: ReachableAsset[];
  blockedEdges: BlockedLateralEdge[];
}

export interface BreachSimulationResponse {
  compromisedIdentityId: string;
  activeArchitectureMode: ArchitectureMode;
  authMethod: AuthMethodId;
  svidTtlMinutes: number;
  activeMetrics: ModeBlastMetrics;
  flatVpnBaseline: ModeBlastMetrics;
  zeroTrustComparison: ModeBlastMetrics;
  totalAssetReductionPercent: number;
  crownJewelReductionPercent: number;
  avoidedLossUsd: number;
  phishingResistanceScore: number;
  initialAuthBlockedByPasskey: boolean;
}

export interface CredentialExposureProfile {
  profileId: string;
  label: string;
  ttlMinutes: number;
  meanRemainingExposureMinutes: number;
  rotationsPerDay: number;
  exploitationProbabilityPercent: number;
  exposureReductionVsStaticPercent: number;
  reductionFactorVsStatic: number;
  riskTier: "ZERO-TRUST-OPTIMAL" | "LOW-EXPOSURE" | "ELEVATED" | "CRITICAL-STATIC";
}

export interface AuthMethodPhishingScore {
  methodId: AuthMethodId;
  label: string;
  nistAalLevel: string;
  phishingResistanceScore: number;
  aitmProxyResistancePercent: number;
  credentialStuffingResistancePercent: number;
  simSwapResistancePercent: number;
  cryptographicOriginBound: boolean;
  cryptographicMechanism: string;
}

export interface SvidBundleMetadata {
  spiffeId: string;
  trustDomain: string;
  signatureAlgorithm: string;
  x509TtlSeconds: number;
  renewalTriggerSeconds: number;
  jwtSvidTtlSeconds: number;
  attestationPlugin: string;
  serialFingerprint: string;
}

export interface SvidRotationRequest {
  activeSvidTtlMinutes?: number;
  staticKeyTtlDays?: number;
  attackerMedianPivotMinutes?: number;
  trustDomain?: string;
  workloadNamespace?: string;
  serviceAccount?: string;
}

export interface SvidRotationResponse {
  trustDomain: string;
  activeSvidTtlMinutes: number;
  activeReductionFactorVsStatic: number;
  activeExposureReductionPercent: number;
  activeExploitationProbabilityPercent: number;
  staticExploitationProbabilityPercent: number;
  sampleSvid: SvidBundleMetadata;
  exposureProfiles: CredentialExposureProfile[];
  authMethodComparison: AuthMethodPhishingScore[];
}

export interface PolicyExportRequest {
  trustDomain?: string;
  maxSvidTtlMinutes?: number;
  requireFido2ForCrownJewels?: boolean;
  enforceMtls?: boolean;
  additionalTuples?: RelationTuple[];
}

export interface PolicyExportResponse {
  trustDomain: string;
  maxSvidTtlMinutes: number;
  tupleCount: number;
  openFgaDsl: string;
  opaRegoV1: string;
  spiffeTrustBundleJson: string;
}
