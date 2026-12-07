import { startTransition, useDeferredValue, useMemo, useState } from "react";
import { computeBlastGraphRiskScore } from "../engine/breachGraphTwin";
import { evaluatePolicyPrecedence } from "../engine/policyPrecedenceTwin";
import { verifySvidChain } from "../engine/spiffeAuthTwin";
import type {
  BreachSimulationResponse,
  RelationTuple,
  SvidRotationResponse,
} from "../engine/types";
import type { TranslationPack } from "../i18n/translations";
import BreachBlastRadiusTab from "./BreachBlastRadiusTab";
import PolicyExportTab from "./PolicyExportTab";
import ZanzibarRebacTab from "./ZanzibarRebacTab";

export type WorkbenchSection = "rebac" | "precedence" | "breach" | "export";

export interface WorkbenchDeepProps {
  activeSection: WorkbenchSection;
  onSectionChange: (section: WorkbenchSection) => void;
  simulation: BreachSimulationResponse;
  svidRotation: SvidRotationResponse;
  svidTtlMinutes: number;
  customTuples: RelationTuple[];
  onAddTuple: (tuple: RelationTuple) => void;
  onResetTuples: () => void;
  t: TranslationPack;
}

export default function WorkbenchDeep({
  activeSection,
  onSectionChange,
  simulation,
  svidRotation,
  svidTtlMinutes,
  customTuples,
  onAddTuple,
  onResetTuples,
  t,
}: WorkbenchDeepProps) {
  const [polSubject, setPolSubject] = useState("user:dave");
  const [polGroups, setPolGroups] = useState("group:external-contractors,group:payments-eng");
  const [polAction, setPolAction] = useState("viewer");
  const [polResource, setPolResource] = useState("vault:ledger-db");
  const [polMtls, setPolMtls] = useState(true);
  const [polPasskey, setPolPasskey] = useState(true);
  const [polTtl, setPolTtl] = useState(15);
  const [polRebac, setPolRebac] = useState(true);

  const [chainSpiffeId, setChainSpiffeId] = useState("spiffe://aegis.corp/ns/fin/sa/ledger-core");
  const [chainRoot, setChainRoot] = useState("aegis-root-ca-p384");
  const [chainTtlMin, setChainTtlMin] = useState(15);
  const [chainElapsedSec, setChainElapsedSec] = useState(500);
  const [chainRevoked, setChainRevoked] = useState(false);

  const deferredPolSubject = useDeferredValue(polSubject);
  const deferredPolGroups = useDeferredValue(polGroups);
  const deferredPolAction = useDeferredValue(polAction);
  const deferredPolResource = useDeferredValue(polResource);
  const deferredChainSpiffeId = useDeferredValue(chainSpiffeId);

  const policyDecision = useMemo(
    () =>
      evaluatePolicyPrecedence({
        subject: deferredPolSubject,
        groups: deferredPolGroups
          .split(",")
          .map((g) => g.trim())
          .filter(Boolean),
        action: deferredPolAction,
        resource: deferredPolResource,
        mtlsVerified: polMtls,
        svidTtlMinutes: polTtl,
        passkeyVerified: polPasskey,
        trustLevel: polPasskey ? 3 : polMtls ? 2 : 1,
        rebacAllowed: polRebac,
        requireRebac: true,
      }),
    [
      deferredPolSubject,
      deferredPolGroups,
      deferredPolAction,
      deferredPolResource,
      polMtls,
      polPasskey,
      polTtl,
      polRebac,
    ],
  );

  const chainVerdict = useMemo(() => {
    const issued = 1760000000;
    const expires = issued + chainTtlMin * 60;
    return verifySvidChain({
      spiffeId: deferredChainSpiffeId,
      expectedTrustDomain: "aegis.corp",
      issuedAtEpochSec: issued,
      expiresAtEpochSec: expires,
      nowEpochSec: issued + chainElapsedSec,
      maxAllowedTtlMinutes: 60,
      chainCertTrustAnchors: ["leaf-workload", "spire-intermediate-eu1", chainRoot],
      pinnedRootAnchor: "aegis-root-ca-p384",
      serialNumber: "0A:1B:2C:3D:4E:5F:60:71",
      revokedSerials: chainRevoked ? ["0A:1B:2C:3D:4E:5F:60:71"] : ["FF:EE:DD:CC:BB:AA:99:88"],
    });
  }, [deferredChainSpiffeId, chainRoot, chainTtlMin, chainElapsedSec, chainRevoked]);

  const activeRiskScore = useMemo(
    () => computeBlastGraphRiskScore(simulation.activeMetrics),
    [simulation],
  );
  const flatRiskScore = useMemo(
    () => computeBlastGraphRiskScore(simulation.flatVpnBaseline),
    [simulation],
  );

  const applyPrecedencePreset = (kind: "deny" | "hsm" | "stale" | "revoked") => {
    startTransition(() => {
      if (kind === "deny") {
        setPolSubject("user:dave");
        setPolGroups("group:external-contractors,group:payments-eng");
        setPolAction("viewer");
        setPolResource("vault:ledger-db");
        setPolMtls(true);
        setPolPasskey(true);
        setPolTtl(15);
        setPolRebac(true);
        setChainRevoked(false);
      } else if (kind === "hsm") {
        setPolSubject("user:alice");
        setPolGroups("group:platform-sre,group:hsm-quorum");
        setPolAction("quorum_signer");
        setPolResource("vault:kms-root-hsm");
        setPolMtls(true);
        setPolPasskey(true);
        setPolTtl(15);
        setPolRebac(true);
        setChainSpiffeId("spiffe://aegis.corp/ns/hsm/sa/kms-root");
        setChainRoot("aegis-root-ca-p384");
        setChainTtlMin(15);
        setChainElapsedSec(300);
        setChainRevoked(false);
      } else if (kind === "stale") {
        setPolSubject("user:alice");
        setPolGroups("group:hsm-quorum");
        setPolAction("quorum_signer");
        setPolResource("vault:kms-root-hsm");
        setPolMtls(true);
        setPolPasskey(true);
        setPolTtl(30);
        setPolRebac(true);
        setChainTtlMin(120);
        setChainElapsedSec(300);
        setChainRevoked(false);
      } else {
        setChainSpiffeId("spiffe://aegis.corp/ns/fin/sa/ledger-core");
        setChainRoot("aegis-root-ca-p384");
        setChainTtlMin(15);
        setChainElapsedSec(240);
        setChainRevoked(true);
      }
    });
  };

  return (
    <section
      id="deep-workbench"
      className="workbench-shell"
      aria-label="Zero-Trust Engineering Workbench"
    >
      <div className="workbench-header-bar">
        <div className="workbench-nav" role="tablist" aria-label="Engineering workbench modules">
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === "rebac"}
            className={`wb-tab-btn ${activeSection === "rebac" ? "active" : ""}`}
            onClick={() => onSectionChange("rebac")}
          >
            {t.tabs.rebac}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === "precedence"}
            className={`wb-tab-btn ${activeSection === "precedence" ? "active" : ""}`}
            onClick={() => onSectionChange("precedence")}
          >
            {t.tabs.precedence}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === "breach"}
            className={`wb-tab-btn ${activeSection === "breach" ? "active" : ""}`}
            onClick={() => onSectionChange("breach")}
          >
            {t.tabs.breach}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === "export"}
            className={`wb-tab-btn ${activeSection === "export" ? "active" : ""}`}
            onClick={() => onSectionChange("export")}
          >
            {t.tabs.policyExport}
          </button>
        </div>

        <div className="workbench-meta-strip">
          <span className="wb-risk-pill">
            {t.precedence.blastRiskScoreLabel}:{" "}
            <strong className={activeRiskScore > 30 ? "val-crimson" : "val-emerald"}>
              {activeRiskScore.toFixed(1)}
            </strong>{" "}
            / {flatRiskScore.toFixed(1)} VPN
          </span>
          <button type="button" className="btn-secondary" onClick={() => window.print()}>
            {t.exportTab.printAuditPdf}
          </button>
        </div>
      </div>

      {activeSection === "rebac" && (
        <ZanzibarRebacTab
          customTuples={customTuples}
          onAddTuple={onAddTuple}
          onResetTuples={onResetTuples}
          t={t}
        />
      )}

      {activeSection === "precedence" && (
        <div className="tab-stack">
          <div className="section-intro vault-card">
            <div>
              <h2>{t.precedence.title}</h2>
              <p className="muted-copy">{t.precedence.subtitle}</p>
            </div>
            <div className="preset-pill-row">
              <button
                type="button"
                className="btn-outline-crimson"
                onClick={() => applyPrecedencePreset("deny")}
              >
                {t.precedence.presetExplicitDeny}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => applyPrecedencePreset("hsm")}
              >
                {t.precedence.presetAllowHsm}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => applyPrecedencePreset("stale")}
              >
                {t.precedence.presetStaleTtl}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => applyPrecedencePreset("revoked")}
              >
                {t.precedence.presetRevokedChain}
              </button>
            </div>
          </div>

          <div className="two-col-grid">
            <section className="vault-card">
              <div className="card-header-row">
                <h3>{t.precedence.policyResultTitle}</h3>
                <span
                  className={`metric-pill ${
                    policyDecision.effect === "ALLOW" ? "pill-emerald" : "pill-crimson"
                  }`}
                >
                  {policyDecision.precedenceOutcome}
                </span>
              </div>

              <div className="form-grid-3" style={{ marginTop: "10px" }}>
                <label className="field-block">
                  <span>Subject</span>
                  <input value={polSubject} onChange={(e) => setPolSubject(e.target.value)} />
                </label>
                <label className="field-block">
                  <span>Action</span>
                  <input value={polAction} onChange={(e) => setPolAction(e.target.value)} />
                </label>
                <label className="field-block">
                  <span>Resource</span>
                  <input value={polResource} onChange={(e) => setPolResource(e.target.value)} />
                </label>
              </div>

              <label className="field-block" style={{ marginTop: "10px" }}>
                <span>Active Principal Groups (comma-separated)</span>
                <input value={polGroups} onChange={(e) => setPolGroups(e.target.value)} />
              </label>

              <div className="caveat-bar">
                <label className="checkbox-pill">
                  <input
                    type="checkbox"
                    checked={polMtls}
                    onChange={(e) => setPolMtls(e.target.checked)}
                  />
                  <span>mTLS</span>
                </label>
                <label className="checkbox-pill">
                  <input
                    type="checkbox"
                    checked={polPasskey}
                    onChange={(e) => setPolPasskey(e.target.checked)}
                  />
                  <span>Passkey AAL3</span>
                </label>
                <label className="checkbox-pill">
                  <input
                    type="checkbox"
                    checked={polRebac}
                    onChange={(e) => setPolRebac(e.target.checked)}
                  />
                  <span>ReBAC OK</span>
                </label>
                <label className="inline-number-field">
                  <span>TTL</span>
                  <select value={polTtl} onChange={(e) => setPolTtl(Number(e.target.value))}>
                    <option value={15}>15m</option>
                    <option value={30}>30m</option>
                    <option value={60}>60m</option>
                    <option value={120}>120m</option>
                  </select>
                </label>
              </div>

              <div
                className={`decision-banner ${
                  policyDecision.effect === "ALLOW" ? "decision-allow" : "decision-deny"
                }`}
              >
                <div className="decision-top-row">
                  <span className="decision-badge">{policyDecision.effect}</span>
                  <span className="mono-text">{policyDecision.winningRuleId ?? "FAIL-CLOSED"}</span>
                </div>
                <p className="decision-summary mono-text">{policyDecision.summary}</p>
                <div className="decision-meta-row">
                  <span>Deny hits: {policyDecision.matchedDenyRules.length}</span>
                  <span>Allow hits: {policyDecision.matchedAllowRules.length}</span>
                  <span>
                    Failed ABAC: {policyDecision.failedAbacConstraints.join(", ") || "NONE"}
                  </span>
                </div>
              </div>
            </section>

            <section className="vault-card">
              <div className="card-header-row">
                <h3>{t.precedence.svidChainTitle}</h3>
                <span
                  className={`metric-pill ${
                    chainVerdict.valid ? "pill-emerald" : "pill-crimson"
                  }`}
                >
                  {chainVerdict.reasonCode}
                </span>
              </div>

              <div className="control-fields" style={{ marginTop: "10px" }}>
                <label className="field-block">
                  <span>Workload SPIFFE SAN URI</span>
                  <input
                    value={chainSpiffeId}
                    onChange={(e) => setChainSpiffeId(e.target.value)}
                  />
                </label>
                <div className="form-grid-3">
                  <label className="field-block">
                    <span>Root CA Anchor</span>
                    <select value={chainRoot} onChange={(e) => setChainRoot(e.target.value)}>
                      <option value="aegis-root-ca-p384">aegis-root-ca-p384</option>
                      <option value="mitm-rogue-ca">mitm-rogue-ca</option>
                    </select>
                  </label>
                  <label className="field-block">
                    <span>Cert TTL (min)</span>
                    <select
                      value={chainTtlMin}
                      onChange={(e) => setChainTtlMin(Number(e.target.value))}
                    >
                      <option value={15}>15m (Optimal)</option>
                      <option value={60}>60m (Ceiling)</option>
                      <option value={120}>120m (Violation)</option>
                    </select>
                  </label>
                  <label className="field-block">
                    <span>Elapsed (sec)</span>
                    <select
                      value={chainElapsedSec}
                      onChange={(e) => setChainElapsedSec(Number(e.target.value))}
                    >
                      <option value={300}>300s (Fresh)</option>
                      <option value={500}>500s (Renew)</option>
                      <option value={950}>950s (Expired)</option>
                    </select>
                  </label>
                </div>
                <label className="checkbox-pill">
                  <input
                    type="checkbox"
                    checked={chainRevoked}
                    onChange={(e) => setChainRevoked(e.target.checked)}
                  />
                  <span>Simulate Revoked Certificate Serial (CRL / OCSP Hit)</span>
                </label>
              </div>

              <div
                className={`decision-banner ${
                  chainVerdict.valid ? "decision-allow" : "decision-deny"
                }`}
              >
                <div className="decision-top-row">
                  <span className="decision-badge">
                    {chainVerdict.valid ? "VERIFIED" : "REJECTED"}
                  </span>
                  <span className="mono-text">
                    {chainVerdict.needsRotation ? "ROTATION DUE" : "WITHIN WINDOW"}
                  </span>
                </div>
                <p className="decision-summary mono-text">
                  Domain={chainVerdict.trustDomain ?? "invalid"} | ns=
                  {chainVerdict.workloadNamespace ?? "-"} | sa={chainVerdict.serviceAccount ?? "-"} |
                  TTL={chainVerdict.ttlMinutes}m | Rem={chainVerdict.remainingSeconds}s | Depth=
                  {chainVerdict.chainDepth}
                </p>
              </div>
            </section>
          </div>
        </div>
      )}

      {activeSection === "breach" && (
        <BreachBlastRadiusTab
          simulation={simulation}
          svidRotation={svidRotation}
          t={t}
        />
      )}

      {activeSection === "export" && (
        <PolicyExportTab
          svidTtlMinutes={svidTtlMinutes}
          customTuples={customTuples}
          t={t}
        />
      )}
    </section>
  );
}
