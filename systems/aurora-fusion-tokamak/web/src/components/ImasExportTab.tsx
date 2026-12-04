import React, { useMemo, useState } from "react";
import {
  exportImasDischarge,
  type PlasmaSimulationParams,
} from "../engine/tokamakPhysics";
import type { TranslationCatalog } from "../i18n/translations";

interface ImasExportTabProps {
  params: PlasmaSimulationParams;
  mgiNeonKpaM3: number;
  saddleCoilCurrentKa: number;
  responseLatencyMs: number;
  t: TranslationCatalog;
}

export const ImasExportTab: React.FC<ImasExportTabProps> = ({
  params,
  mgiNeonKpaM3,
  saddleCoilCurrentKa,
  responseLatencyMs,
  t,
}) => {
  const [shotNumber, setShotNumber] = useState<number>(134173);
  const [runId, setRunId] = useState<number>(1);
  const [copied, setCopied] = useState<boolean>(false);

  const imasData = useMemo(
    () =>
      exportImasDischarge(
        params,
        shotNumber,
        runId,
        mgiNeonKpaM3,
        saddleCoilCurrentKa,
        responseLatencyMs
      ),
    [params, shotNumber, runId, mgiNeonKpaM3, saddleCoilCurrentKa, responseLatencyMs]
  );

  const formattedJson = useMemo(
    () => JSON.stringify(imasData, null, 2),
    [imasData]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([formattedJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `imas_ids_shot_${shotNumber}_run_${runId}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const endpoints = [
    { method: "GET", path: "/api/v1/health", desc: "Liveness & physics model inventory" },
    { method: "POST", path: "/api/v1/simulate-plasma", desc: "1D Bosch-Hale + IPB98(y,2) equilibrium" },
    { method: "POST", path: "/api/v1/lawson-sweep", desc: "Q=1 / Q=10 / Ignition curves + markers" },
    { method: "POST", path: "/api/v1/mitigate-disruption", desc: "AI saddle-coil + MGI/SPI 0-50 ms quench" },
    { method: "POST", path: "/api/v1/export-imas", desc: "ITER IMAS IDS 3.41.0 + SHA-256 export" },
  ];

  return (
    <section className="tab-grid-analytics">
      <div className="section-banner">
        <div>
          <h2>{t.imasSection.title}</h2>
          <p>{t.imasSection.subtitle}</p>
        </div>
        <div className="banner-actions">
          <button type="button" className="btn btn-violet" onClick={handleCopy}>
            {copied ? t.actions.copied : t.actions.copyJson}
          </button>
          <button type="button" className="btn btn-cyan" onClick={handleDownload}>
            {t.actions.downloadImas}
          </button>
        </div>
      </div>

      <div className="analytics-two-col">
        <article className="diag-card">
          <header className="diag-card-head">
            <h3>IMAS IDS Metadata</h3>
            <span className="pill pill-cyan">
              {t.imasSection.schemaVersion} {imasData.imasVersion}
            </span>
          </header>

          <div className="imas-inputs-row">
            <label className="field-group">
              <span>{t.imasSection.shotNumber}</span>
              <input
                type="number"
                min={1}
                max={9999999}
                value={shotNumber}
                onChange={(e) =>
                  setShotNumber(Math.max(1, Number(e.target.value) || 1))
                }
              />
            </label>
            <label className="field-group">
              <span>{t.imasSection.runId}</span>
              <input
                type="number"
                min={1}
                max={9999}
                value={runId}
                onChange={(e) =>
                  setRunId(Math.max(1, Number(e.target.value) || 1))
                }
              />
            </label>
          </div>

          <div className="digest-box">
            <span>{t.imasSection.checksumLabel}</span>
            <code className="digest-code">{imasData.dischargeSha256}</code>
          </div>

          <h4 className="subhead">{t.imasSection.apiReferenceTitle}</h4>
          <div className="endpoint-list">
            {endpoints.map((ep) => (
              <div key={ep.path} className="endpoint-row">
                <span
                  className={`method-badge ${
                    ep.method === "GET" ? "method-get" : "method-post"
                  }`}
                >
                  {ep.method}
                </span>
                <code className="endpoint-path">{ep.path}</code>
                <span className="endpoint-desc">{ep.desc}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="diag-card">
          <header className="diag-card-head">
            <h3>{t.imasSection.payloadTitle}</h3>
            <span className="pill pill-magenta">
              Shot #{imasData.shotNumber} / Run {imasData.runId}
            </span>
          </header>
          <pre className="json-viewer">{formattedJson}</pre>
        </article>
      </div>
    </section>
  );
};

export default ImasExportTab;
