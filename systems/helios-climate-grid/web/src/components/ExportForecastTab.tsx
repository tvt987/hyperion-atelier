import { useMemo, useState } from "react";
import {
  buildForecastExport,
  type AtmosphereParams,
  type GridBalanceParams,
  type WakeArrayParams,
} from "../engine/climatePhysics";
import type { CopyBundle } from "../data/i18n";

interface ExportForecastTabProps {
  atmosphereParams: AtmosphereParams;
  wakeParams: WakeArrayParams;
  gridParams: GridBalanceParams;
  copy: CopyBundle;
}

function triggerFileDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export default function ExportForecastTab({
  atmosphereParams,
  wakeParams,
  gridParams,
  copy,
}: ExportForecastTabProps) {
  const [scenarioName, setScenarioName] = useState("HELIOS-NORTH-SEA-2026");
  const [originLat, setOriginLat] = useState(54.15);
  const [originLon, setOriginLon] = useState(2.85);
  const [copied, setCopied] = useState(false);

  const bundle = useMemo(
    () =>
      buildForecastExport(
        scenarioName.trim() || "HELIOS-NORTH-SEA-2026",
        originLat,
        originLon,
        atmosphereParams,
        wakeParams,
        gridParams
      ),
    [scenarioName, originLat, originLon, atmosphereParams, wakeParams, gridParams]
  );

  const netcdfPretty = useMemo(() => JSON.stringify(bundle.netcdfMetadata, null, 2), [bundle]);
  const geojsonPretty = useMemo(() => JSON.stringify(bundle.geojson, null, 2), [bundle]);

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(bundle, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="tab-grid-two">
      <div className="obs-card">
        <div className="card-head-row">
          <h2 className="card-heading">{copy.controls.exportTitle}</h2>
          <span className="pill-badge pill-teal">CF-1.10 / RFC 7946</span>
        </div>

        <div className="export-form-grid">
          <label className="text-field">
            <span>{copy.controls.scenarioName}</span>
            <input
              type="text"
              value={scenarioName}
              maxLength={64}
              onChange={(e) => setScenarioName(e.target.value)}
            />
          </label>
          <label className="text-field">
            <span>{copy.controls.originLat}</span>
            <input
              type="number"
              min={-70}
              max={70}
              step={0.05}
              value={originLat}
              onChange={(e) => setOriginLat(Number(e.target.value) || 0)}
            />
          </label>
          <label className="text-field">
            <span>{copy.controls.originLon}</span>
            <input
              type="number"
              min={-180}
              max={180}
              step={0.05}
              value={originLon}
              onChange={(e) => setOriginLon(Number(e.target.value) || 0)}
            />
          </label>
        </div>

        <div className="action-bar-row">
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              triggerFileDownload(`${bundle.scenarioName.toLowerCase()}.geojson`, geojsonPretty, "application/geo+json")
            }
          >
            {copy.actions.downloadGeojson}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              triggerFileDownload(`${bundle.scenarioName.toLowerCase()}-netcdf-cf110.json`, netcdfPretty, "application/json")
            }
          >
            {copy.actions.downloadNetcdf}
          </button>
          <button type="button" className="btn-ghost" onClick={handleCopyAll}>
            {copied ? copy.actions.copied : copy.actions.copyJson}
          </button>
        </div>

        <h3 className="sub-heading">{copy.tables.netcdfHeaderTitle}</h3>
        <pre className="code-preview">{netcdfPretty}</pre>
      </div>

      <div className="obs-card">
        <div className="card-head-row">
          <h2 className="card-heading">{copy.tables.geojsonPreviewTitle}</h2>
          <span className="pill-badge pill-cyan">{bundle.summary.featureCount} Features</span>
        </div>
        <pre className="code-preview code-preview-tall">{geojsonPretty}</pre>
      </div>
    </div>
  );
}
