import { DEFAULT_REBAC_TUPLES, DEFAULT_TRUST_DOMAIN } from "./presets";
import type {
  CaveatContext,
  ProofStep,
  RebacCheckRequest,
  RebacCheckResponse,
  RelationTuple,
} from "./types";

const COMPUTED_IMPLIED_BY: Record<string, readonly string[]> = {
  viewer: ["editor", "owner", "operator", "admin"],
  editor: ["owner", "admin"],
  operator: ["admin", "owner"],
  auditor: ["owner", "admin"],
  admin: ["owner", "quorum_signer"],
  invoke: ["owner", "admin"],
};

const TTU_PARENT_RELATION_MAP: Record<string, string> = {
  viewer: "viewer",
  auditor: "viewer",
  operator: "operator",
};

interface EvalState {
  tuples: readonly RelationTuple[];
  context: CaveatContext;
  maxDepth: number;
  activeStack: Set<string>;
  visitedCount: number;
  maxDepthReached: number;
  cycleDetected: boolean;
  cyclesBroken: number;
  lastCaveatFailure: string | null;
}

export function checkCaveat(
  condition: string | null | undefined,
  context: CaveatContext
): { passed: boolean; failureReason: string | null } {
  if (!condition || !condition.trim()) {
    return { passed: true, failureReason: null };
  }

  const normalized = condition.trim().toLowerCase();
  if (normalized === "valid_spiffe_svid") {
    if (!context.mtlsVerified) {
      return { passed: false, failureReason: "CAVEAT_FAILED_MTLS_UNVERIFIED" };
    }
    if (context.svidTtlMinutes > 60) {
      return {
        passed: false,
        failureReason: `CAVEAT_FAILED_SVID_TTL_EXCEEDED_${context.svidTtlMinutes}M`,
      };
    }
    return { passed: true, failureReason: null };
  }

  if (normalized === "passkey_aal3") {
    if (!context.mtlsVerified) {
      return { passed: false, failureReason: "CAVEAT_FAILED_MTLS_UNVERIFIED" };
    }
    if (!context.passkeyVerified) {
      return { passed: false, failureReason: "CAVEAT_FAILED_FIDO2_PASSKEY_REQUIRED" };
    }
    return { passed: true, failureReason: null };
  }

  return { passed: true, failureReason: null };
}

function evaluateRecursive(
  subject: string,
  relation: string,
  objectId: string,
  depth: number,
  state: EvalState,
  trace: ProofStep[]
): boolean {
  if (depth > state.maxDepth) {
    return false;
  }

  if (depth > state.maxDepthReached) {
    state.maxDepthReached = depth;
  }

  const visitKey = `${objectId}#${relation}`;
  if (state.activeStack.has(visitKey)) {
    state.cycleDetected = true;
    state.cyclesBroken += 1;
    return false;
  }

  state.activeStack.add(visitKey);
  state.visitedCount += 1;

  try {
    const matchingTuples = state.tuples.filter(
      (t) => t.objectId === objectId && t.relation === relation
    );

    // 1. Direct tuple match
    for (const tuple of matchingTuples) {
      if (tuple.subject === subject) {
        const caveat = checkCaveat(tuple.condition, state.context);
        if (!caveat.passed) {
          state.lastCaveatFailure = caveat.failureReason;
          continue;
        }

        trace.push({
          stepIndex: trace.length + 1,
          ruleType: tuple.condition ? "caveat_verified_tuple" : "direct_tuple",
          sourceNode: subject,
          relation,
          targetNode: objectId,
          detail: tuple.condition
            ? `Direct tuple verified with caveat [${tuple.condition}] (mTLS=${state.context.mtlsVerified}, TTL=${state.context.svidTtlMinutes}m, Passkey=${state.context.passkeyVerified})`
            : `Direct Zanzibar tuple (${subject}, ${relation}, ${objectId})`,
        });
        return true;
      }
    }

    // 2. Userset reference rewrite (e.g., group:payments-eng#member)
    for (const tuple of matchingTuples) {
      const hashIdx = tuple.subject.indexOf("#");
      if (hashIdx <= 0 || hashIdx >= tuple.subject.length - 1) {
        continue;
      }

      const caveat = checkCaveat(tuple.condition, state.context);
      if (!caveat.passed) {
        state.lastCaveatFailure = caveat.failureReason;
        continue;
      }

      const usersetObject = tuple.subject.slice(0, hashIdx);
      const usersetRelation = tuple.subject.slice(hashIdx + 1);
      const branchTrace: ProofStep[] = [];

      if (
        evaluateRecursive(
          subject,
          usersetRelation,
          usersetObject,
          depth + 1,
          state,
          branchTrace
        )
      ) {
        for (const step of branchTrace) {
          trace.push({ ...step, stepIndex: trace.length + 1 });
        }
        trace.push({
          stepIndex: trace.length + 1,
          ruleType: "userset_rewrite",
          sourceNode: tuple.subject,
          relation,
          targetNode: objectId,
          detail: tuple.condition
            ? `Userset ${tuple.subject} grants ${relation} on ${objectId} with caveat [${tuple.condition}]`
            : `Userset ${tuple.subject} grants ${relation} on ${objectId}`,
        });
        return true;
      }
    }

    // 3. Computed userset relation hierarchy
    const strongerRelations = COMPUTED_IMPLIED_BY[relation];
    if (strongerRelations) {
      for (const stronger of strongerRelations) {
        const branchTrace: ProofStep[] = [];
        if (evaluateRecursive(subject, stronger, objectId, depth + 1, state, branchTrace)) {
          for (const step of branchTrace) {
            trace.push({ ...step, stepIndex: trace.length + 1 });
          }
          trace.push({
            stepIndex: trace.length + 1,
            ruleType: "computed_userset",
            sourceNode: objectId,
            relation: `${stronger} -> ${relation}`,
            targetNode: objectId,
            detail: `Schema rewrite: relation '${stronger}' implies '${relation}' on ${objectId}`,
          });
          return true;
        }
      }
    }

    // 4. Tuple-to-Userset (TTU) via parent link
    const parentCheckRelation = TTU_PARENT_RELATION_MAP[relation];
    if (parentCheckRelation) {
      const parentTuples = state.tuples.filter(
        (t) => t.objectId === objectId && t.relation === "parent"
      );

      for (const parentTuple of parentTuples) {
        const branchTrace: ProofStep[] = [];
        if (
          evaluateRecursive(
            subject,
            parentCheckRelation,
            parentTuple.subject,
            depth + 1,
            state,
            branchTrace
          )
        ) {
          for (const step of branchTrace) {
            trace.push({ ...step, stepIndex: trace.length + 1 });
          }
          trace.push({
            stepIndex: trace.length + 1,
            ruleType: "tuple_to_userset",
            sourceNode: parentTuple.subject,
            relation: `parent.${parentCheckRelation} -> ${relation}`,
            targetNode: objectId,
            detail: `TTU inheritance: ${parentTuple.subject} is parent of ${objectId}, propagating '${parentCheckRelation}' -> '${relation}'`,
          });
          return true;
        }
      }
    }

    return false;
  } finally {
    state.activeStack.delete(visitKey);
  }
}

export function checkRebac(request: RebacCheckRequest): RebacCheckResponse {
  const subject = (request.subject ?? "").trim();
  const relation = (request.relation ?? "").trim();
  const objectId = (request.objectId ?? "").trim();
  const maxDepth = Math.min(32, Math.max(1, request.maxDepth && request.maxDepth > 0 ? request.maxDepth : 16));

  const context: CaveatContext = {
    mtlsVerified: request.context?.mtlsVerified ?? true,
    svidTtlMinutes: request.context?.svidTtlMinutes ?? 15,
    passkeyVerified: request.context?.passkeyVerified ?? true,
    trustDomain: request.context?.trustDomain ?? DEFAULT_TRUST_DOMAIN,
  };

  if (!subject || !relation || !objectId) {
    return {
      allowed: false,
      subject,
      relation,
      objectId,
      visitedCount: 0,
      maxDepthReached: 0,
      cycleDetected: false,
      cyclesBroken: 0,
      evaluationLatencyUs: 12.0,
      decisionSummary: "DENIED: Subject, relation, and objectId must all be non-empty.",
      deniedReason: "INVALID_CHECK_INPUT",
      proofTrace: [],
    };
  }

  const tuples: RelationTuple[] = [
    ...(request.replaceDefaultTuples ? [] : DEFAULT_REBAC_TUPLES),
    ...(request.additionalTuples ?? []),
  ];

  const state: EvalState = {
    tuples,
    context,
    maxDepth,
    activeStack: new Set<string>(),
    visitedCount: 0,
    maxDepthReached: 0,
    cycleDetected: false,
    cyclesBroken: 0,
    lastCaveatFailure: null,
  };

  const trace: ProofStep[] = [];
  const allowed = evaluateRecursive(subject, relation, objectId, 0, state, trace);
  const evaluationLatencyUs = Number(
    (18.5 + state.visitedCount * 14.2 + state.maxDepthReached * 6.8).toFixed(1)
  );

  if (allowed) {
    return {
      allowed: true,
      subject,
      relation,
      objectId,
      visitedCount: state.visitedCount,
      maxDepthReached: state.maxDepthReached,
      cycleDetected: state.cycleDetected,
      cyclesBroken: state.cyclesBroken,
      evaluationLatencyUs,
      decisionSummary: `ALLOWED: ${subject} satisfies ${relation} on ${objectId} via ${trace.length} proof step(s) (visited ${state.visitedCount} graph nodes).`,
      deniedReason: null,
      proofTrace: trace,
    };
  }

  const deniedReason =
    state.lastCaveatFailure ??
    (state.cycleDetected ? "NO_VALID_PATH_CYCLE_GUARD_TRIGGERED" : "NO_MATCHING_RELATION_TUPLE");

  return {
    allowed: false,
    subject,
    relation,
    objectId,
    visitedCount: state.visitedCount,
    maxDepthReached: state.maxDepthReached,
    cycleDetected: state.cycleDetected,
    cyclesBroken: state.cyclesBroken,
    evaluationLatencyUs,
    decisionSummary: `DENIED: ${subject} lacks ${relation} on ${objectId} (${deniedReason}).`,
    deniedReason,
    proofTrace: [],
  };
}
