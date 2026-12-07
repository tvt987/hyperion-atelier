import { startTransition, useDeferredValue, useMemo, useState } from "react";
import { DEFAULT_REBAC_TUPLES, ENTERPRISE_NODES } from "../engine/presets";
import { checkRebac } from "../engine/zanzibarTwin";
import type { RelationTuple } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface ZanzibarRebacTabProps {
  customTuples: RelationTuple[];
  onAddTuple: (tuple: RelationTuple) => void;
  onResetTuples: () => void;
  t: TranslationPack;
}

const SUBJECT_OPTIONS = [
  "user:bob",
  "user:dave",
  "user:carol",
  "user:alice",
  "workload:ci-runner",
  "user:ghost",
];

const RELATION_OPTIONS = [
  "viewer",
  "editor",
  "operator",
  "auditor",
  "admin",
  "invoke",
  "quorum_signer",
  "member",
  "owner",
];

const OBJECT_OPTIONS = [
  ...ENTERPRISE_NODES.filter((n) => n.ring >= 1).map((n) => n.id),
  "group:engineering-all",
  "org:aegis",
  "vault:cycle-test",
];

export default function ZanzibarRebacTab({
  customTuples,
  onAddTuple,
  onResetTuples,
  t,
}: ZanzibarRebacTabProps) {
  const [subject, setSubject] = useState("user:bob");
  const [relation, setRelation] = useState("viewer");
  const [objectId, setObjectId] = useState("vault:ledger-db");
  const [mtlsVerified, setMtlsVerified] = useState(true);
  const [passkeyVerified, setPasskeyVerified] = useState(true);
  const [svidTtlMinutes, setSvidTtlMinutes] = useState(15);
  const [cycleDemoActive, setCycleDemoActive] = useState(false);

  const [newSub, setNewSub] = useState("user:dave");
  const [newRel, setNewRel] = useState("viewer");
  const [newObj, setNewObj] = useState("vault:audit-worm");
  const [newCond, setNewCond] = useState("valid_spiffe_svid");

  const effectiveTuples = useMemo<RelationTuple[]>(() => {
    const cycleTuples: RelationTuple[] = cycleDemoActive
      ? [
          { subject: "group:alpha#member", relation: "member", objectId: "group:beta" },
          { subject: "group:beta#member", relation: "member", objectId: "group:alpha" },
          { subject: "group:alpha#member", relation: "viewer", objectId: "vault:cycle-test" },
        ]
      : [];
    return [...customTuples, ...cycleTuples];
  }, [customTuples, cycleDemoActive]);

  const deferredSubject = useDeferredValue(subject);
  const deferredRelation = useDeferredValue(relation);
  const deferredObjectId = useDeferredValue(objectId);
  const deferredEffectiveTuples = useDeferredValue(effectiveTuples);

  const result = useMemo(
    () =>
      checkRebac({
        subject: deferredSubject,
        relation: deferredRelation,
        objectId: deferredObjectId,
        additionalTuples: deferredEffectiveTuples,
        context: {
          mtlsVerified,
          svidTtlMinutes,
          passkeyVerified,
        },
      }),
    [
      deferredSubject,
      deferredRelation,
      deferredObjectId,
      deferredEffectiveTuples,
      mtlsVerified,
      svidTtlMinutes,
      passkeyVerified,
    ],
  );

  const allDisplayedTuples = useMemo(
    () => [...DEFAULT_REBAC_TUPLES, ...effectiveTuples],
    [effectiveTuples],
  );

  const applyPreset = (preset: "bob" | "dave" | "alice" | "cycle") => {
    startTransition(() => {
      if (preset === "bob") {
        setCycleDemoActive(false);
        setSubject("user:bob");
        setRelation("viewer");
        setObjectId("vault:ledger-db");
        setMtlsVerified(true);
        setPasskeyVerified(true);
        setSvidTtlMinutes(15);
      } else if (preset === "dave") {
        setCycleDemoActive(false);
        setSubject("user:dave");
        setRelation("quorum_signer");
        setObjectId("vault:kms-root-hsm");
        setMtlsVerified(true);
        setPasskeyVerified(false);
        setSvidTtlMinutes(15);
      } else if (preset === "alice") {
        setCycleDemoActive(false);
        setSubject("user:alice");
        setRelation("quorum_signer");
        setObjectId("vault:kms-root-hsm");
        setMtlsVerified(true);
        setPasskeyVerified(true);
        setSvidTtlMinutes(15);
      } else {
        setCycleDemoActive(true);
        setSubject("user:ghost");
        setRelation("viewer");
        setObjectId("vault:cycle-test");
        setMtlsVerified(true);
        setPasskeyVerified(true);
        setSvidTtlMinutes(15);
      }
    });
  };

  const handleAddTuple = () => {
    const s = newSub.trim();
    const r = newRel.trim();
    const o = newObj.trim();
    if (!s || !r || !o) return;
    onAddTuple({
      subject: s,
      relation: r,
      objectId: o,
      condition: newCond === "none" ? null : newCond,
    });
  };

  return (
    <div className="tab-stack">
      <div className="section-intro vault-card">
        <div>
          <h2>{t.rebac.title}</h2>
          <p className="muted-copy">{t.rebac.subtitle}</p>
        </div>
        <div className="preset-pill-row">
          <button type="button" className="btn-secondary" onClick={() => applyPreset("bob")}>
            {t.rebac.presetBobTransitive}
          </button>
          <button type="button" className="btn-secondary" onClick={() => applyPreset("dave")}>
            {t.rebac.presetContractorDeny}
          </button>
          <button type="button" className="btn-secondary" onClick={() => applyPreset("alice")}>
            {t.rebac.presetAliceHsm}
          </button>
          <button type="button" className="btn-outline-crimson" onClick={() => applyPreset("cycle")}>
            {t.rebac.presetCycleTest}
          </button>
        </div>
      </div>

      <div className="two-col-grid">
        {/* Left: Check Evaluator Controls & Decision */}
        <section className="vault-card">
          <div className="form-grid-3">
            <label className="field-block">
              <span>{t.rebac.subjectLabel}</span>
              <select value={subject} onChange={(e) => setSubject(e.target.value)}>
                {SUBJECT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="field-block">
              <span>{t.rebac.relationLabel}</span>
              <select value={relation} onChange={(e) => setRelation(e.target.value)}>
                {RELATION_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="field-block">
              <span>{t.rebac.objectLabel}</span>
              <select value={objectId} onChange={(e) => setObjectId(e.target.value)}>
                {OBJECT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="caveat-bar">
            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={mtlsVerified}
                onChange={(e) => setMtlsVerified(e.target.checked)}
              />
              <span>{t.rebac.mtlsVerified}</span>
            </label>

            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={passkeyVerified}
                onChange={(e) => setPasskeyVerified(e.target.checked)}
              />
              <span>{t.rebac.passkeyAal3}</span>
            </label>

            <label className="inline-number-field">
              <span>{t.rebac.svidTtlLabel}</span>
              <select
                value={svidTtlMinutes}
                onChange={(e) => setSvidTtlMinutes(Number(e.target.value))}
              >
                <option value={15}>15m (SPIFFE Optimal)</option>
                <option value={60}>60m (OIDC Max)</option>
                <option value={1440}>1440m (24h Stale)</option>
              </select>
            </label>
          </div>

          {/* Decision Banner */}
          <div className={`decision-banner ${result.allowed ? "decision-allow" : "decision-deny"}`}>
            <div className="decision-top-row">
              <span className="decision-badge">
                {result.allowed ? t.rebac.decisionAllowed : t.rebac.decisionDenied}
              </span>
              <span className={`cycle-badge ${result.cycleDetected ? "cycle-warn" : "cycle-ok"}`}>
                {result.cycleDetected
                  ? `${t.rebac.cycleGuardActive} (${result.cyclesBroken})`
                  : t.rebac.cycleGuardClean}
              </span>
            </div>
            <p className="decision-summary mono-text">{result.decisionSummary}</p>
            <div className="decision-meta-row">
              <span>
                {t.rebac.visitedNodes}: <strong>{result.visitedCount}</strong>
              </span>
              <span>
                {t.rebac.evalLatency}: <strong>{result.evaluationLatencyUs.toFixed(1)} us</strong>
              </span>
              <span>
                Max Depth: <strong>{result.maxDepthReached}</strong>
              </span>
            </div>
          </div>

          {/* Proof Trace */}
          <div className="trace-block">
            <h3>{t.rebac.proofTraceTitle}</h3>
            {result.proofTrace.length === 0 ? (
              <div className="empty-trace mono-text">
                {result.deniedReason ?? "NO_MATCHING_RELATION_TUPLE"}
              </div>
            ) : (
              <ol className="proof-list">
                {result.proofTrace.map((step) => (
                  <li key={`${step.stepIndex}-${step.ruleType}`} className="proof-step-item">
                    <div className="proof-step-head">
                      <span className="step-num">#{step.stepIndex}</span>
                      <span className="rule-tag">{step.ruleType}</span>
                      <span className="mono-text">
                        {step.sourceNode} --[{step.relation}]--&gt; {step.targetNode}
                      </span>
                    </div>
                    <div className="proof-step-detail">{step.detail}</div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        {/* Right: Inject Tuple + Live Tuple Store */}
        <section className="vault-card">
          <div className="card-header-row">
            <h3>{t.rebac.addTupleTitle}</h3>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setCycleDemoActive(false);
                onResetTuples();
              }}
            >
              {t.rebac.resetTuplesBtn}
            </button>
          </div>

          <div className="tuple-injector-grid">
            <input
              type="text"
              value={newSub}
              onChange={(e) => setNewSub(e.target.value)}
              placeholder="user:dave or group:x#member"
              aria-label="New tuple subject"
            />
            <input
              type="text"
              value={newRel}
              onChange={(e) => setNewRel(e.target.value)}
              placeholder="viewer"
              aria-label="New tuple relation"
            />
            <input
              type="text"
              value={newObj}
              onChange={(e) => setNewObj(e.target.value)}
              placeholder="vault:audit-worm"
              aria-label="New tuple object"
            />
            <select
              value={newCond}
              onChange={(e) => setNewCond(e.target.value)}
              aria-label="New tuple condition"
            >
              <option value="valid_spiffe_svid">valid_spiffe_svid</option>
              <option value="passkey_aal3">passkey_aal3</option>
              <option value="none">No caveat</option>
            </select>
            <button type="button" className="btn-primary" onClick={handleAddTuple}>
              {t.rebac.addTupleBtn}
            </button>
          </div>

          <div className="card-header-row" style={{ marginTop: "1rem" }}>
            <h3>
              {t.rebac.activeTuplesTitle} ({allDisplayedTuples.length})
            </h3>
          </div>

          <div className="table-scroll-wrap tuple-table-wrap">
            <table className="vault-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Relation</th>
                  <th>Object</th>
                  <th>Caveat</th>
                </tr>
              </thead>
              <tbody>
                {allDisplayedTuples.map((tp, idx) => (
                  <tr key={`${tp.subject}-${tp.relation}-${tp.objectId}-${idx}`}>
                    <td className="mono-text">{tp.subject}</td>
                    <td>
                      <span className="relation-chip">{tp.relation}</span>
                    </td>
                    <td className="mono-text">{tp.objectId}</td>
                    <td className="mono-text">{tp.condition ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
