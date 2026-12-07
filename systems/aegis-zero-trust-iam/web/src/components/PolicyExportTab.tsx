import { startTransition, useDeferredValue, useMemo, useState } from "react";
import { exportPolicyBundle } from "../engine/policyExporter";
import type { RelationTuple } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface PolicyExportTabProps {
  svidTtlMinutes: number;
  customTuples: RelationTuple[];
  t: TranslationPack;
}

type ExportFormat = "openfga" | "rego" | "spiffe";

export default function PolicyExportTab({
  svidTtlMinutes,
  customTuples,
  t,
}: PolicyExportTabProps) {
  const [trustDomain, setTrustDomain] = useState("aegis.corp");
  const [maxTtl, setMaxTtl] = useState(Math.min(svidTtlMinutes, 60));
  const [requireFido2, setRequireFido2] = useState(true);
  const [enforceMtls, setEnforceMtls] = useState(true);
  const [activeFormat, setActiveFormat] = useState<ExportFormat>("openfga");
  const [copied, setCopied] = useState(false);

  const deferredTrustDomain = useDeferredValue(trustDomain);
  const deferredMaxTtl = useDeferredValue(maxTtl);
  const deferredCustomTuples = useDeferredValue(customTuples);

  const bundle = useMemo(
    () =>
      exportPolicyBundle({
        trustDomain: deferredTrustDomain,
        maxSvidTtlMinutes: deferredMaxTtl,
        requireFido2ForCrownJewels: requireFido2,
        enforceMtls,
        additionalTuples: deferredCustomTuples,
      }),
    [deferredTrustDomain, deferredMaxTtl, requireFido2, enforceMtls, deferredCustomTuples],
  );

  const activeContent =
    activeFormat === "openfga"
      ? bundle.openFgaDsl
      : activeFormat === "rego"
        ? bundle.opaRegoV1
        : bundle.spiffeTrustBundleJson;

  const activeFilename =
    activeFormat === "openfga"
      ? "aegis-zanzibar.fga"
      : activeFormat === "rego"
        ? "aegis-zerotrust.rego"
        : "spiffe-trust-bundle.json";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([activeContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = activeFilename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="tab-stack">
      <div className="section-intro vault-card">
        <div>
          <h2>{t.exportTab.title}</h2>
          <p className="muted-copy">{t.exportTab.subtitle}</p>
        </div>
        <span className="metric-pill pill-navy">
          {bundle.tupleCount} Tuples | TTL &lt;= {bundle.maxSvidTtlMinutes}m
        </span>
      </div>

      <section className="vault-card">
        <div className="export-controls-grid">
          <label className="field-block">
            <span>{t.exportTab.trustDomainLabel}</span>
            <input
              type="text"
              value={trustDomain}
              onChange={(e) => setTrustDomain(e.target.value)}
              placeholder="aegis.corp"
            />
          </label>

          <label className="field-block">
            <span>{t.exportTab.maxSvidTtlLabel}</span>
            <select value={maxTtl} onChange={(e) => setMaxTtl(Number(e.target.value))}>
              <option value={5}>5 min (Ultra-High Security)</option>
              <option value={15}>15 min (Zero-Trust Standard)</option>
              <option value={30}>30 min (Balanced Mesh)</option>
              <option value={60}>60 min (OIDC Ceiling)</option>
            </select>
          </label>

          <label className="checkbox-pill">
            <input
              type="checkbox"
              checked={requireFido2}
              onChange={(e) => setRequireFido2(e.target.checked)}
            />
            <span>{t.exportTab.requireFido2Label}</span>
          </label>

          <label className="checkbox-pill">
            <input
              type="checkbox"
              checked={enforceMtls}
              onChange={(e) => setEnforceMtls(e.target.checked)}
            />
            <span>{t.exportTab.enforceMtlsLabel}</span>
          </label>
        </div>

        <div className="export-subtab-bar">
          <div className="subtab-buttons" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeFormat === "openfga"}
              className={`subtab-btn ${activeFormat === "openfga" ? "active" : ""}`}
              onClick={() => startTransition(() => setActiveFormat("openfga"))}
            >
              {t.exportTab.tabOpenFga}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeFormat === "rego"}
              className={`subtab-btn ${activeFormat === "rego" ? "active" : ""}`}
              onClick={() => startTransition(() => setActiveFormat("rego"))}
            >
              {t.exportTab.tabRego}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeFormat === "spiffe"}
              className={`subtab-btn ${activeFormat === "spiffe" ? "active" : ""}`}
              onClick={() => startTransition(() => setActiveFormat("spiffe"))}
            >
              {t.exportTab.tabSpiffe}
            </button>
          </div>

          <div className="export-actions">
            <button type="button" className="btn-secondary" onClick={handleCopy}>
              {copied ? t.exportTab.copiedBtn : t.exportTab.copyBtn}
            </button>
            <button type="button" className="btn-primary" onClick={handleDownload}>
              {t.exportTab.downloadBtn} ({activeFilename})
            </button>
          </div>
        </div>

        <pre className="policy-code-viewer">
          <code>{activeContent}</code>
        </pre>
      </section>
    </div>
  );
}
