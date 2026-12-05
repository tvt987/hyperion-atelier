import type {
  PolicyEvaluationRequest,
  PolicyEvaluationResponse,
  PolicyRule,
} from "./types";

export const DEFAULT_POLICY_RULES: readonly PolicyRule[] = [
  {
    id: "DENY-CONTRACTOR-CROWN-VAULTS",
    description: "Explicit deny: external contractors can never access crown vaults or Citadel HSMs",
    effect: "DENY",
    subjectPattern: "group:external-contractors",
    action: "*",
    resourcePattern: "vault:*",
  },
  {
    id: "DENY-WORKLOAD-HSM-QUORUM",
    description: "Explicit deny: autonomous CI workloads cannot sign Citadel HSM quorum operations",
    effect: "DENY",
    subjectPattern: "group:ci-workloads",
    action: "quorum_signer",
    resourcePattern: "vault:*",
  },
  {
    id: "ALLOW-HSM-QUORUM-AAL3",
    description: "Allow HSM quorum signing with verified mTLS, <=15m SVID, and FIDO2 AAL3 hardware passkey",
    effect: "ALLOW",
    subjectPattern: "group:hsm-quorum",
    action: "quorum_signer",
    resourcePattern: "vault:*",
    requireMtls: true,
    maxSvidTtlMinutes: 15,
    requirePasskeyAal3: true,
    minTrustLevel: 3,
  },
  {
    id: "ALLOW-PAYMENTS-LEDGER-MTLS",
    description: "Allow payments engineering services/users with verified SPIFFE mTLS <= 60m",
    effect: "ALLOW",
    subjectPattern: "group:payments-eng",
    action: "viewer",
    resourcePattern: "vault:ledger-db",
    requireMtls: true,
    maxSvidTtlMinutes: 60,
    requirePasskeyAal3: false,
    minTrustLevel: 2,
  },
  {
    id: "ALLOW-PAYMENTS-LEDGER-EDIT",
    description: "Allow payments engineers to edit settlement ledger core with SPIFFE mTLS",
    effect: "ALLOW",
    subjectPattern: "group:payments-eng",
    action: "editor",
    resourcePattern: "svc:ledger-core",
    requireMtls: true,
    maxSvidTtlMinutes: 60,
    requirePasskeyAal3: false,
    minTrustLevel: 2,
  },
  {
    id: "ALLOW-SOC-AUDIT-WORM",
    description: "Allow SOC analysts read/audit access to immutable WORM compliance store",
    effect: "ALLOW",
    subjectPattern: "group:soc-analysts",
    action: "auditor",
    resourcePattern: "vault:audit-worm",
    requireMtls: true,
    maxSvidTtlMinutes: 60,
    requirePasskeyAal3: false,
    minTrustLevel: 2,
  },
  {
    id: "ALLOW-CONTRACTOR-PORTAL",
    description: "Allow external contractors read-only customer portal via Edge PEP",
    effect: "ALLOW",
    subjectPattern: "group:external-contractors",
    action: "viewer",
    resourcePattern: "svc:customer-portal",
    requireMtls: true,
    maxSvidTtlMinutes: 30,
    requirePasskeyAal3: false,
    minTrustLevel: 1,
  },
  {
    id: "ALLOW-SRE-OPERATOR-MESH",
    description: "Allow Platform SRE operational control over services and secret KV",
    effect: "ALLOW",
    subjectPattern: "group:platform-sre",
    action: "operator",
    resourcePattern: "vault:secret-kv",
    requireMtls: true,
    maxSvidTtlMinutes: 60,
    requirePasskeyAal3: false,
    minTrustLevel: 2,
  },
];

function matchesPattern(pattern: string, value: string): boolean {
  const p = pattern.trim();
  if (p === "*") return true;
  if (p.endsWith("*")) {
    return value.startsWith(p.slice(0, -1));
  }
  return p === value;
}

function matchesSubject(pattern: string, subject: string, groups: readonly string[]): boolean {
  const p = pattern.trim();
  if (p === "*") return true;
  if (p === subject) return true;
  if (p.startsWith("group:")) {
    return groups.includes(p);
  }
  return matchesPattern(p, subject);
}

/**
 * Deterministic RBAC/ABAC + Zanzibar ReBAC policy engine with strict
 * Explicit-Deny > Explicit-Allow > Default-Deny evaluation precedence.
 */
export function evaluatePolicyPrecedence(
  request: PolicyEvaluationRequest
): PolicyEvaluationResponse {
  const rules = request.rules && request.rules.length > 0 ? request.rules : DEFAULT_POLICY_RULES;
  const groups = request.groups ?? [];
  const requireRebac = request.requireRebac ?? true;

  const matchedDenyRules: string[] = [];
  const matchedAllowRules: string[] = [];
  const failedAbacConstraints: string[] = [];
  const failedConstraintSet = new Set<string>();

  const recordFailure = (code: string) => {
    if (!failedConstraintSet.has(code)) {
      failedConstraintSet.add(code);
      failedAbacConstraints.push(code);
    }
  };

  // Phase 1: Explicit DENY scan (highest precedence — overrides any ALLOW or ReBAC grant)
  for (const rule of rules) {
    if (rule.effect !== "DENY") continue;
    if (
      matchesSubject(rule.subjectPattern, request.subject, groups) &&
      matchesPattern(rule.action, request.action) &&
      matchesPattern(rule.resourcePattern, request.resource)
    ) {
      matchedDenyRules.push(rule.id);
    }
  }

  // Phase 2: Candidate ALLOW scan with ABAC attribute verification
  for (const rule of rules) {
    if (rule.effect !== "ALLOW") continue;
    if (
      !matchesSubject(rule.subjectPattern, request.subject, groups) ||
      !matchesPattern(rule.action, request.action) ||
      !matchesPattern(rule.resourcePattern, request.resource)
    ) {
      continue;
    }

    let constraintsOk = true;
    if (rule.requireMtls && !request.mtlsVerified) {
      recordFailure("MTLS_REQUIRED");
      constraintsOk = false;
    }
    if (
      rule.maxSvidTtlMinutes !== undefined &&
      rule.maxSvidTtlMinutes > 0 &&
      request.svidTtlMinutes > rule.maxSvidTtlMinutes
    ) {
      recordFailure("SVID_TTL_EXCEEDED");
      constraintsOk = false;
    }
    if (rule.requirePasskeyAal3 && !request.passkeyVerified) {
      recordFailure("PASSKEY_AAL3_REQUIRED");
      constraintsOk = false;
    }
    if (rule.minTrustLevel !== undefined && request.trustLevel < rule.minTrustLevel) {
      recordFailure("INSUFFICIENT_TRUST_LEVEL");
      constraintsOk = false;
    }

    if (constraintsOk) {
      matchedAllowRules.push(rule.id);
    }
  }

  // Precedence 1: Explicit Deny ALWAYS wins
  if (matchedDenyRules.length > 0) {
    return {
      effect: "DENY",
      precedenceOutcome: "EXPLICIT_DENY",
      winningRuleId: matchedDenyRules[0],
      matchedDenyRules,
      matchedAllowRules,
      failedAbacConstraints,
      summary: `EXPLICIT DENY (${matchedDenyRules[0]}): overrides ${matchedAllowRules.length} allow rule(s) for ${request.subject} -> ${request.action} on ${request.resource}.`,
    };
  }

  // Precedence 2: Mandatory Zanzibar ReBAC relation check
  if (requireRebac && !request.rebacAllowed) {
    return {
      effect: "DENY",
      precedenceOutcome: "REBAC_DENIED",
      winningRuleId: null,
      matchedDenyRules,
      matchedAllowRules,
      failedAbacConstraints,
      summary: `REBAC DENIED: ${request.subject} lacks verified Zanzibar relation '${request.action}' on ${request.resource}.`,
    };
  }

  // Precedence 3: Verified Explicit Allow
  if (matchedAllowRules.length > 0) {
    return {
      effect: "ALLOW",
      precedenceOutcome: "EXPLICIT_ALLOW",
      winningRuleId: matchedAllowRules[0],
      matchedDenyRules,
      matchedAllowRules,
      failedAbacConstraints: [],
      summary: `ALLOWED (${matchedAllowRules[0]}): ${request.subject} authorized for '${request.action}' on ${request.resource} under zero-trust ABAC + ReBAC.`,
    };
  }

  // Precedence 4: Fail-Closed Default Deny
  return {
    effect: "DENY",
    precedenceOutcome: "DEFAULT_DENY",
    winningRuleId: null,
    matchedDenyRules,
    matchedAllowRules,
    failedAbacConstraints,
    summary:
      failedAbacConstraints.length > 0
        ? `DEFAULT DENY: ABAC constraints failed (${failedAbacConstraints.join(", ")}) for ${request.subject} on ${request.resource}.`
        : `DEFAULT DENY: No matching RBAC/ABAC allow rule for ${request.subject} -> ${request.action} on ${request.resource}.`,
  };
}
