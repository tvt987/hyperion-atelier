import { useMemo, useState } from "react";
import {
  buildFullXyzCsv,
  type AuvSwathResponse,
  type ExportBathymetryResponse,
} from "../engine/sonarAcoustics";
import type { TranslationBundle } from "../i18n/translations";

interface MissionExportTabProps {
  gridSize: number;
  setGridSize: (val: number) => void;
  extentM: number;
  setExtentM: (val: number) => void;
  overlapPct: number;
  setOverlapPct: (val: number) => void;
  batteryKwh: number;
  setBatteryKwh: (val: number) => void;
  auvResult: AuvSwathResponse;
  bundle: ExportBathymetryResponse;
  t: TranslationBundle;
}

function depthCellColor(depth: number, minD: number, maxD: number): string {
  const norm = Math.max(0, Math.min(1, (maxD - depth) / Math.max(1, maxD - minD)));
  if (norm < 0.3) return "#0B2948";
  if (norm < 0.52) return "#0E5A7A";
  if (norm < 0.72) return "#06B6D4";
  if (norm < 0.86) return "#14B8A6";
  if (norm < 0.94) return "#F59E0B";
  return "#F43F5E";
}

function triggerBlobDownload(filename: string, content: string, mime: string) {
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

export default function MissionExportTab({
  gridSize,
  setGridSize,
  extentM,
  setExtentM,
  overlapPct,
  setOverlapPct,
  batteryKwh,
  setBatteryKwh,
  auvResult,
  bundle,
  t,
}: MissionExportTabProps) {
  const [previewMode, setPreviewMode] = useState<"geotiff" | "xyz">("geotiff");
  const [copied, setCopied] = useState(false);

  const geotiffJsonString = useMemo(
    () =>
      JSON.stringify(
        {
          site_preset: bundle.sitePreset,
          geotiff_metadata: bundle.geotiffMetadata,
          stats: bundle.stats,
          survey_track_waypoints: bundle.surveyTrack,
          elevation_grid_sample_rows: bundle.elevationGridM.slice(0, 4),
        },
        null,
        2
      ),
    [bundle]
  );

  const trackGeoJsonString = useMemo(
    () =>
      JSON.stringify(
        {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: {
                name: `EchoSonar-${bundle.sitePreset}-AUV-Track`,
                legs: bundle.surveyTrack.length / 2,
                crs: bundle.geotiffMetadata.crsEpsg,
              },
              geometry: {
                type: "LineString",
                coordinates: bundle.surveyTrack.map((wp) => [
                  wp.lonDeg,
                  wp.latDeg,
                  -wp.auvDepthM,
                ]),
              },
            },
          ],
        },
        null,
        2
      ),
    [bundle]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(geotiffJsonString);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const n = bundle.geotiffMetadata.width;
  const cellPx = 310 / n;
  const half = extentM * 0.5;
  const mapCoordX = (xM: number) => 45 + ((xM + half) / extentM) * 310;
  const mapCoordY = (yM: number) => 25 + ((half - yM) / extentM) * 310;

  const trackPolyline = bundle.surveyTrack
    .map((wp) => `${mapCoordX(wp.xM).toFixed(1)},${mapCoordY(wp.yM).toFixed(1)}`)
    .join(" ");

  return (
    <section className="tab-stack">
      <div className="panel controls-strip">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">{t.tab4.plannerTitle}</h2>
            <p className="panel-sub">{t.tab4.plannerSubtitle}</p>
          </div>
        </div>

        <div className="controls-grid-4">
          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab4.gridSizeLabel}</span>
              <span className="control-val mono">
                {gridSize} x {gridSize}
              </span>
            </div>
            <input
              type="range"
              min={12}
              max={36}
              step={4}
              value={gridSize}
              onChange={(e) => setGridSize(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab4.extentLabel}</span>
              <span className="control-val mono">{extentM} m</span>
            </div>
            <input
              type="range"
              min={600}
              max={2400}
              step={200}
              value={extentM}
              onChange={(e) => setExtentM(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab4.overlapLabel}</span>
              <span className="control-val mono">{overlapPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={45}
              step={5}
              value={overlapPct}
              onChange={(e) => setOverlapPct(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab4.batteryLabel}</span>
              <span className="control-val mono">{batteryKwh} kWh</span>
            </div>
            <input
              type="range"
              min={24}
              max={120}
              step={4}
              value={batteryKwh}
              onChange={(e) => setBatteryKwh(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <div className="kpi-grid-4">
        <div className="kpi-card">
          <span className="kpi-label">{t.tab4.kpiEndurance}</span>
          <span className="kpi-value mono accent-amber">
            {auvResult.swathGeometry.enduranceHours.toFixed(1)} h
          </span>
          <span className="kpi-meta mono">
            DRAG {auvResult.swathGeometry.propulsionPowerW.toFixed(0)} W
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t.tab4.kpiMaxArea}</span>
          <span className="kpi-value mono accent-cyan">
            {auvResult.swathGeometry.maxSurveyAreaKm2.toFixed(2)} km2
          </span>
          <span className="kpi-meta mono">
            {auvResult.swathGeometry.areaCoverageRateKm2Hr.toFixed(2)} km2/h
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t.tab4.kpiRelief}</span>
          <span className="kpi-value mono accent-coral">
            {bundle.stats.reliefM.toFixed(0)} m
          </span>
          <span className="kpi-meta mono">
            {bundle.stats.minDepthM.toFixed(0)}-{bundle.stats.maxDepthM.toFixed(0)} m
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t.tab4.kpiSoundings}</span>
          <span className="kpi-value mono accent-teal">
            {bundle.stats.soundingCount}
          </span>
          <span className="kpi-meta mono">
            PIXEL {bundle.geotiffMetadata.pixelSizeM.toFixed(1)} m
          </span>
        </div>
      </div>

      <div className="charts-grid-2">
        <div className="panel chart-panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">{t.tab4.mapTitle}</h3>
              <p className="panel-sub">{t.tab4.mapSubtitle}</p>
            </div>
          </div>

          <svg
            viewBox="0 0 400 370"
            className="chart-svg raster-svg"
            role="img"
            aria-label={t.tab4.mapTitle}
          >
            <rect x="0" y="0" width="400" height="370" rx="8" fill="#06121C" />
            {bundle.elevationGridM.map((row, rIdx) =>
              row.map((depth, cIdx) => (
                <rect
                  key={`${rIdx}-${cIdx}`}
                  x={45 + cIdx * cellPx}
                  y={25 + rIdx * cellPx}
                  width={cellPx + 0.4}
                  height={cellPx + 0.4}
                  fill={depthCellColor(depth, bundle.stats.minDepthM, bundle.stats.maxDepthM)}
                />
              ))
            )}
            <rect
              x="45"
              y="25"
              width="310"
              height="310"
              fill="none"
              stroke="#06B6D4"
              strokeWidth="1.2"
            />
            <polyline
              points={trackPolyline}
              fill="none"
              stroke="#F59E0B"
              strokeWidth="2.2"
              strokeDasharray="6 3"
            />
            {bundle.surveyTrack.map((wp, idx) => (
              <circle
                key={`${wp.lineId}-${idx}`}
                cx={mapCoordX(wp.xM)}
                cy={mapCoordY(wp.yM)}
                r="3.2"
                fill="#E6F4F9"
                stroke="#040D14"
                strokeWidth="1"
              />
            ))}
            <text
              x="45"
              y="354"
              fill="#8FB3C8"
              fontSize="10"
              fontFamily="JetBrains Mono"
            >
              W {bundle.geotiffMetadata.geotransform[0].toFixed(4)}
            </text>
            <text
              x="355"
              y="354"
              textAnchor="end"
              fill="#8FB3C8"
              fontSize="10"
              fontFamily="JetBrains Mono"
            >
              N {bundle.geotiffMetadata.geotransform[3].toFixed(4)}
            </text>
          </svg>
        </div>

        <div className="panel export-panel">
          <div className="panel-head">
            <h3 className="panel-title">{t.tab4.exportTitle}</h3>
          </div>

          <div className="meta-chips">
            <div className="meta-chip">
              <span>{t.tab4.crsLabel}</span>
              <strong className="mono">{bundle.geotiffMetadata.crsEpsg}</strong>
            </div>
            <div className="meta-chip">
              <span>{t.tab4.pixelSizeLabel}</span>
              <strong className="mono">{bundle.geotiffMetadata.pixelSizeM.toFixed(1)} m</strong>
            </div>
            <div className="meta-chip">
              <span>{t.tab4.trackLinesLabel}</span>
              <strong className="mono">{bundle.surveyTrack.length / 2}</strong>
            </div>
            <div className="meta-chip">
              <span>{t.tab4.datumLabel}</span>
              <strong className="mono">{bundle.geotiffMetadata.verticalDatum}</strong>
            </div>
          </div>

          <div className="preview-switch">
            <button
              type="button"
              className={`cam-btn ${previewMode === "geotiff" ? "active" : ""}`}
              onClick={() => setPreviewMode("geotiff")}
            >
              {t.tab4.geotiffTab}
            </button>
            <button
              type="button"
              className={`cam-btn ${previewMode === "xyz" ? "active" : ""}`}
              onClick={() => setPreviewMode("xyz")}
            >
              {t.tab4.xyzTab}
            </button>
          </div>

          <pre className="code-preview mono">
            {previewMode === "geotiff"
              ? geotiffJsonString
              : [
                  "longitude_deg,latitude_deg,elevation_m_msl,backscatter_db",
                  ...bundle.xyzPreviewLines,
                ].join("\n")}
          </pre>

          <div className="export-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={() =>
                triggerBlobDownload(
                  `echo-sonar-${bundle.sitePreset.toLowerCase()}-geotiff.json`,
                  JSON.stringify(bundle, null, 2),
                  "application/json"
                )
              }
            >
              {t.tab4.btnDownloadGeotiffJson}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                triggerBlobDownload(
                  `echo-sonar-${bundle.sitePreset.toLowerCase()}.xyz.csv`,
                  buildFullXyzCsv(bundle),
                  "text/csv"
                )
              }
            >
              {t.tab4.btnDownloadXyz}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                triggerBlobDownload(
                  `echo-sonar-${bundle.sitePreset.toLowerCase()}-track.geojson`,
                  trackGeoJsonString,
                  "application/geo+json"
                )
              }
            >
              {t.tab4.btnDownloadGeojson}
            </button>
            <button type="button" className="btn-ghost" onClick={handleCopy}>
              {copied ? t.tab4.copiedNotice : t.tab4.btnCopyJson}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
