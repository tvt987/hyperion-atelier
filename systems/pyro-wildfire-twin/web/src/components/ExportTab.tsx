import { useMemo, useState } from "react";
import {
  exportIncidentGeoJson,
  type SpreadSimulationRequest,
  type SpreadSimulationResponse,
} from "../physics/rothermel";
import type { TranslationBundle } from "../i18n/translations";
import { CopyIcon, ExportIcon, ShieldIcon } from "./Icons";

interface ExportTabProps {
  params: SpreadSimulationRequest;
  sim: SpreadSimulationResponse;
  t: TranslationBundle;
}

function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export default function ExportTab({ params, sim, t }: ExportTabProps) {
  const [incidentName, setIncidentName] = useState("SIERRA-RIDGE-048");
  const [copied, setCopied] = useState(false);

  const exportPkg = useMemo(
    () =>
      exportIncidentGeoJson({
        ...params,
        incident_name: incidentName.trim().length >= 3 ? incidentName.trim() : "SIERRA-RIDGE-048",
        origin_lat: 38.742,
        origin_lon: -120.418,
      }),
    [params, incidentName],
  );

  // Project GeoJSON lon/lat into crisp 460x310 SVG vector viewport
  const svgOverlay = useMemo(() => {
    const allCoords: [number, number][] = [];
    for (const f of exportPkg.geojson.features) {
      if (f.geometry.type === "Point") {
        allCoords.push(f.geometry.coordinates);
      } else if (f.geometry.type === "LineString") {
        allCoords.push(...f.geometry.coordinates);
      } else if (f.geometry.type === "Polygon") {
        allCoords.push(...f.geometry.coordinates[0]);
      }
    }
    const lons = allCoords.map((c) => c[0]);
    const lats = allCoords.map((c) => c[1]);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const span = Math.max(maxLon - minLon, maxLat - minLat, 0.004);
    const pad = 30;
    const w = 460;
    const h = 300;
    const cxLon = (minLon + maxLon) / 2;
    const cyLat = (minLat + maxLat) / 2;
    const scale = Math.min(w - pad * 2, h - pad * 2) / span;

    const proj = ([lon, lat]: [number, number]): [number, number] => [
      w / 2 + (lon - cxLon) * scale,
      h / 2 - (lat - cyLat) * scale,
    ];

    const toPoints = (coords: [number, number][]) =>
      coords.map((c) => proj(c).map((n) => n.toFixed(1)).join(",")).join(" ");

    const origin = exportPkg.geojson.features[0].geometry.type === "Point"
      ? proj(exportPkg.geojson.features[0].geometry.coordinates)
      : [w / 2, h / 2];

    const uncontained = exportPkg.geojson.features[1].geometry.type === "Polygon"
      ? toPoints(exportPkg.geojson.features[1].geometry.coordinates[0])
      : "";
    const contained = exportPkg.geojson.features[2].geometry.type === "Polygon"
      ? toPoints(exportPkg.geojson.features[2].geometry.coordinates[0])
      : "";
    const corridor = exportPkg.geojson.features[3].geometry.type === "LineString"
      ? toPoints(exportPkg.geojson.features[3].geometry.coordinates)
      : "";
    const spotting = exportPkg.geojson.features[4].geometry.type === "Polygon"
      ? toPoints(exportPkg.geojson.features[4].geometry.coordinates[0])
      : "";

    return { origin, uncontained, contained, corridor, spotting };
  }, [exportPkg]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(exportPkg.geojson, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const severityClass =
    exportPkg.cap_alert.severity === "Extreme"
      ? "badge-danger"
      : exportPkg.cap_alert.severity === "Severe"
        ? "badge-ember"
        : exportPkg.cap_alert.severity === "Moderate"
          ? "badge-amber"
          : "badge-sage";

  const nwcgTiers = [
    { id: "DIRECT_HAND", range: "< 350 kW/m", label: t.supDirectHand },
    { id: "DOZER_SEAT", range: "350 - 1,700 kW/m", label: t.supDozerSeat },
    { id: "LAT_VLAT_INDIRECT", range: "1,700 - 3,500 kW/m", label: t.supLatVlat },
    { id: "EXTREME_CROWN", range: "> 3,500 kW/m", label: t.supExtremeCrown },
  ];

  return (
    <section className="tab-section">
      <div className="section-heading">
        <h2>{t.exportHeader}</h2>
        <p>{t.exportSub}</p>
      </div>

      {/* CAP v1.2 Alert + NWCG Hauling Chart */}
      <div className="dispatch-top-grid">
        <article className="panel-card">
          <div className="card-header">
            <h3>{t.capAlertTitle}</h3>
            <span className={`status-badge ${severityClass}`}>{exportPkg.cap_alert.severity.toUpperCase()}</span>
          </div>

          <div className="incident-input-row">
            <label className="text-field">
              <span>{t.incidentNameLabel}</span>
              <input
                type="text"
                value={incidentName}
                maxLength={48}
                onChange={(e) => setIncidentName(e.target.value)}
              />
            </label>
            <div className="text-field">
              <span>{t.originCoordsLabel}</span>
              <div className="static-field mono">38.7420 N, 120.4180 W</div>
            </div>
          </div>

          <div className="cap-alert-box">
            <div className="cap-meta-row">
              <span>{`${t.capSeverity}: `}<strong>{exportPkg.cap_alert.severity}</strong></span>
              <span>{`${t.capUrgency}: `}<strong>{exportPkg.cap_alert.urgency}</strong></span>
              <span>{`${t.capEvacRadius}: `}<strong className="mono">{`${exportPkg.cap_alert.evacuation_radius_m.toFixed(0)} m`}</strong></span>
            </div>
            <p className="cap-headline">{exportPkg.cap_alert.headline}</p>
            <p className="cap-instruction">{exportPkg.cap_alert.instruction}</p>
          </div>

          <div className="sha-box">
            <ShieldIcon className="icon-sm text-sage" />
            <div>
              <span className="sha-label">{t.shaParityLabel}</span>
              <code className="sha-code">{exportPkg.sha256_digest}</code>
            </div>
          </div>
        </article>

        <article className="panel-card">
          <div className="card-header">
            <h3>{t.tacticalMapTitle}</h3>
            <span className="mono-chip chip-cyan">RFC 7946</span>
          </div>
          <p className="card-sub">{t.tacticalMapSub}</p>

          <svg viewBox="0 0 460 300" className="tactical-map-svg" role="img" aria-label={t.tacticalMapTitle}>
            <rect width="460" height="300" fill="#0B0E11" rx="8" />
            {[60, 120, 180, 240].map((y) => (
              <line key={y} x1="0" y1={y} x2="460" y2={y} stroke="#1B222C" strokeWidth="1" />
            ))}
            {[90, 180, 270, 360].map((x) => (
              <line key={x} x1={x} y1="0" x2={x} y2="300" stroke="#1B222C" strokeWidth="1" />
            ))}
            <polygon
              points={svgOverlay.uncontained}
              fill="#F97316"
              fillOpacity="0.18"
              stroke="#F97316"
              strokeWidth="2"
              strokeDasharray="6 4"
            />
            <polygon
              points={svgOverlay.contained}
              fill="#22C55E"
              fillOpacity="0.24"
              stroke="#22C55E"
              strokeWidth="2.2"
            />
            <polygon
              points={svgOverlay.spotting}
              fill="#FBBF24"
              fillOpacity="0.16"
              stroke="#FBBF24"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            {params.retardant_deployed && (
              <polyline
                points={svgOverlay.corridor}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
            )}
            <circle
              cx={svgOverlay.origin[0]}
              cy={svgOverlay.origin[1]}
              r="5"
              fill="#FBBF24"
              stroke="#0E1114"
              strokeWidth="2"
            />
          </svg>
        </article>
      </div>

      {/* NWCG Suppression Envelope */}
      <article className="panel-card">
        <div className="card-header">
          <h3>{t.nwcgEnvelopeTitle}</h3>
          <span className="mono-chip chip-ember">{`${sim.byram_intensity_kw_m.toFixed(0)} kW/m | ${sim.flame_length_m.toFixed(2)} m`}</span>
        </div>
        <div className="nwcg-grid">
          {nwcgTiers.map((tier) => (
            <div
              key={tier.id}
              className={`nwcg-tier ${sim.suppression_class === tier.id ? "nwcg-tier-active" : ""}`}
            >
              <span className="mono nwcg-range">{tier.range}</span>
              <strong>{tier.label}</strong>
            </div>
          ))}
        </div>
      </article>

      {/* Payload Preview + Actions */}
      <article className="panel-card">
        <div className="card-header">
          <h3>{t.payloadTitle}</h3>
          <div className="export-actions">
            <button type="button" className="hud-btn" onClick={handleCopy}>
              <CopyIcon className="icon-xs" />
              <span>{copied ? t.copiedGeoJson : t.copyGeoJson}</span>
            </button>
            <button
              type="button"
              className="hud-btn hud-btn-cyan"
              onClick={() => downloadJsonFile(`${exportPkg.incident_name.toLowerCase()}.geojson`, exportPkg.geojson)}
            >
              <ExportIcon className="icon-xs" />
              <span>{t.downloadGeoJson}</span>
            </button>
            <button
              type="button"
              className="hud-btn hud-btn-ember"
              onClick={() => downloadJsonFile(`${exportPkg.incident_name.toLowerCase()}.cap.json`, exportPkg.cap_alert)}
            >
              <ExportIcon className="icon-xs" />
              <span>{t.downloadCap}</span>
            </button>
          </div>
        </div>
        <pre className="json-preview">
          {JSON.stringify(
            {
              incident_name: exportPkg.incident_name,
              sha256_digest: exportPkg.sha256_digest,
              cap_alert: exportPkg.cap_alert,
              summary: exportPkg.summary,
              geojson_layers: exportPkg.geojson.features.map((f) => ({
                id: f.id,
                geometry_type: f.geometry.type,
                properties: f.properties,
              })),
            },
            null,
            2,
          )}
        </pre>
      </article>
    </section>
  );
}
