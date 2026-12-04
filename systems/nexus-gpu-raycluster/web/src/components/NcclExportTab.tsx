import { useState } from "react";
import type { ExportNcclResponse } from "../engine/fabricEngine";
import type { TranslationCatalog } from "../i18n/translations";

interface NcclExportTabProps {
  t: TranslationCatalog;
  clusterName: string;
  onClusterNameChange: (name: string) => void;
  nvlinkDomain: string;
  checkpointMode: string;
  manifest: ExportNcclResponse;
}

type ArtifactTab = "env" | "slurm" | "json";

export default function NcclExportTab({
  t,
  clusterName,
  onClusterNameChange,
  nvlinkDomain,
  checkpointMode,
  manifest,
}: NcclExportTabProps) {
  const [artifactTab, setArtifactTab] = useState<ArtifactTab>("env");
  const [copied, setCopied] = useState(false);

  const activeContent =
    artifactTab === "env"
      ? manifest.ncclEnvContent
      : artifactTab === "slurm"
        ? manifest.slurmSbatchScript
        : manifest.topologyManifestJson;

  const activeFilename =
    artifactTab === "env"
      ? `${manifest.sanitizedClusterName}-nccl.env`
      : artifactTab === "slurm"
        ? `${manifest.sanitizedClusterName}.sbatch`
        : `${manifest.sanitizedClusterName}-manifest.json`;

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
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.exportTab.title}</h2>
            <p className="panel-subtitle">{t.exportTab.subtitle}</p>
          </div>
          <span className="version-pill">{manifest.sanitizedClusterName}</span>
        </div>

        <div className="two-col-grid" style={{ marginBottom: "16px", alignItems: "end" }}>
          <div className="control-group">
            <label className="control-label-row" htmlFor="cluster-name-input">
              <span>{t.exportTab.clusterNameLabel}</span>
              <span className="control-val">{manifest.sanitizedClusterName}</span>
            </label>
            <input
              id="cluster-name-input"
              type="text"
              className="text-input"
              value={clusterName}
              maxLength={64}
              onChange={(e) => onClusterNameChange(e.target.value)}
            />
          </div>
          <p className="panel-subtitle" style={{ margin: 0 }}>
            {t.exportTab.sanitizedNote}
          </p>
        </div>

        <div className="kpi-grid" style={{ marginBottom: "16px" }}>
          <div className="kpi-card copper">
            <span className="kpi-label">{t.exportTab.summaryNodes}</span>
            <span className="kpi-value">{manifest.nodeCount} nodes</span>
            <span className="kpi-meta">{manifest.gpusPerNode} GPUs / node</span>
          </div>
          <div className="kpi-card cyan">
            <span className="kpi-label">{t.exportTab.summaryAlgo}</span>
            <span className="kpi-value">
              {manifest.recommendedNcclAlgo === "DOUBLE_BINARY_TREE" ? "Tree" : "Ring"}
            </span>
            <span className="kpi-meta">{manifest.recommendedNcclAlgo}</span>
          </div>
          <div className="kpi-card emerald">
            <span className="kpi-label">{t.exportTab.summaryDomain}</span>
            <span className="kpi-value">{nvlinkDomain === "NVLINK5_NVL72" ? "NVL72" : "HGX8"}</span>
            <span className="kpi-meta">{nvlinkDomain}</span>
          </div>
          <div className="kpi-card emerald">
            <span className="kpi-label">{t.exportTab.summaryCheckpoint}</span>
            <span className="kpi-value">
              {checkpointMode === "ASYNC_IN_MEMORY" ? "ASYNC" : "NFS"}
            </span>
            <span className="kpi-meta">{checkpointMode}</span>
          </div>
        </div>

        <div className="panel-header" style={{ marginBottom: "10px" }}>
          <div className="cam-btn-group">
            <button
              type="button"
              className={`pill-btn ${artifactTab === "env" ? "active" : ""}`}
              onClick={() => setArtifactTab("env")}
            >
              {t.exportTab.fileEnv}
            </button>
            <button
              type="button"
              className={`pill-btn ${artifactTab === "slurm" ? "active" : ""}`}
              onClick={() => setArtifactTab("slurm")}
            >
              {t.exportTab.fileSlurm}
            </button>
            <button
              type="button"
              className={`pill-btn ${artifactTab === "json" ? "active" : ""}`}
              onClick={() => setArtifactTab("json")}
            >
              {t.exportTab.fileManifest}
            </button>
          </div>
          <div className="action-row">
            <button type="button" className="btn-ghost" onClick={handleCopy}>
              {copied ? t.exportTab.copiedBtn : t.exportTab.copyBtn}
            </button>
            <button type="button" className="btn-primary" onClick={handleDownload}>
              {t.exportTab.downloadBtn}
            </button>
          </div>
        </div>

        <pre className="code-viewer">
          <code>{activeContent}</code>
        </pre>
      </section>
    </div>
  );
}
