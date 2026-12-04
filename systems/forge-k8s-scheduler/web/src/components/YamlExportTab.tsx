import { useMemo, useState } from "react";
import { exportKubernetesManifests } from "../engine/manifestExporter";
import type {
  GpuArchitecture,
  MigProfile,
  ScoringStrategy,
} from "../engine/types";
import type { Translations } from "../i18n/translations";

interface YamlExportTabProps {
  scenarioId: string;
  scoringStrategy: ScoringStrategy;
  t: Translations;
}

export default function YamlExportTab({
  scenarioId,
  scoringStrategy,
  t,
}: YamlExportTabProps) {
  const [namespace, setNamespace] = useState("ml-training");
  const [podGroupName, setPodGroupName] = useState("llama3-70b-fsdp-gang");
  const [minMember, setMinMember] = useState(2);
  const [gpusPerPod, setGpusPerPod] = useState(8);
  const [gpuArch, setGpuArch] = useState<GpuArchitecture>("H100_80GB");
  const [migProfile, setMigProfile] = useState<MigProfile>("Mig1g10gb");
  const [consolidateAfter, setConsolidateAfter] = useState(30);
  const [enableSpot, setEnableSpot] = useState(true);
  const [copied, setCopied] = useState(false);

  const exported = useMemo(
    () =>
      exportKubernetesManifests({
        scenarioId,
        namespace,
        podGroupName,
        minMember,
        gpusPerPod,
        gpuArch,
        inferenceMigProfile: migProfile,
        scoringStrategy,
        enableSpotConsolidation: enableSpot,
        consolidateAfterSeconds: consolidateAfter,
      }),
    [
      scenarioId,
      namespace,
      podGroupName,
      minMember,
      gpusPerPod,
      gpuArch,
      migProfile,
      scoringStrategy,
      enableSpot,
      consolidateAfter,
    ]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exported.combinedYaml);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([exported.combinedYaml], {
      type: "text/yaml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${podGroupName || "forge-k8s"}-manifests.yaml`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="tab-stack">
      <div className="panel-card">
        <div className="panel-header">
          <div>
            <h2 className="panel-title-lg">{t.yamlTab.title}</h2>
            <p className="panel-sub">{t.yamlTab.subtitle}</p>
          </div>
          <div className="yaml-actions">
            <button type="button" className="btn-primary" onClick={handleCopy}>
              {copied ? t.yamlTab.copiedBtn : t.yamlTab.copyBtn}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleDownload}
            >
              {t.yamlTab.downloadBtn}
            </button>
          </div>
        </div>

        <div className="yaml-form-grid">
          <div className="form-field">
            <label htmlFor="yaml-ns">{t.yamlTab.namespaceLabel}</label>
            <input
              id="yaml-ns"
              type="text"
              value={namespace}
              onChange={(e) => setNamespace(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="yaml-pg">{t.yamlTab.podGroupLabel}</label>
            <input
              id="yaml-pg"
              type="text"
              value={podGroupName}
              onChange={(e) => setPodGroupName(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="yaml-min">{t.yamlTab.minMemberLabel}</label>
            <input
              id="yaml-min"
              type="number"
              min={1}
              max={16}
              value={minMember}
              onChange={(e) => setMinMember(Number(e.target.value))}
            />
          </div>

          <div className="form-field">
            <label htmlFor="yaml-gpus">{t.yamlTab.gpusPerPodLabel}</label>
            <input
              id="yaml-gpus"
              type="number"
              min={1}
              max={8}
              value={gpusPerPod}
              onChange={(e) => setGpusPerPod(Number(e.target.value))}
            />
          </div>

          <div className="form-field">
            <label htmlFor="yaml-arch">{t.yamlTab.gpuArchLabel}</label>
            <select
              id="yaml-arch"
              value={gpuArch}
              onChange={(e) => setGpuArch(e.target.value as GpuArchitecture)}
            >
              <option value="H100_80GB">H100-80GB (p5.48xlarge NVLink 4.0)</option>
              <option value="B200_192GB">B200-192GB (p6-b200 NVLink 5.0)</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="yaml-mig">{t.yamlTab.migProfileLabel}</label>
            <select
              id="yaml-mig"
              value={migProfile}
              onChange={(e) => setMigProfile(e.target.value as MigProfile)}
            >
              <option value="Mig1g10gb">nvidia.com/mig-1g.10gb (7 slices/GPU)</option>
              <option value="Mig3g40gb">nvidia.com/mig-3g.40gb (2 slices/GPU)</option>
              <option value="None">nvidia.com/gpu (Full Accelerator)</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="yaml-consolidate">
              {t.yamlTab.consolidateAfterLabel}
            </label>
            <input
              id="yaml-consolidate"
              type="number"
              min={10}
              max={600}
              value={consolidateAfter}
              onChange={(e) => setConsolidateAfter(Number(e.target.value))}
            />
          </div>

          <div className="form-field checkbox-align">
            <label className="switch-pill">
              <input
                type="checkbox"
                checked={enableSpot}
                onChange={(e) => setEnableSpot(e.target.checked)}
              />
              <span>{t.yamlTab.enableSpotLabel}</span>
            </label>
          </div>
        </div>
      </div>

      {/* Included API Objects Strip */}
      <div className="panel-card">
        <h3 className="panel-title">{t.yamlTab.docsIncludedTitle}</h3>
        <div className="doc-chip-grid">
          {exported.documents.map((doc) => (
            <div key={`${doc.kind}-${doc.name}`} className="doc-chip">
              <span className="pill-azure">{doc.kind}</span>
              <strong className="mono">{doc.name}</strong>
              <span className="mono muted-sm">{doc.apiVersion}</span>
            </div>
          ))}
        </div>

        <pre className="yaml-code-block">
          <code>{exported.combinedYaml}</code>
        </pre>
      </div>
    </div>
  );
}
