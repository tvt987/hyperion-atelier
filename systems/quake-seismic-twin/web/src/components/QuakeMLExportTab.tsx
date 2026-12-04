import React, { useMemo, useState } from 'react';
import type { QuakeMLExportResult, RuptureResult } from '../engine/seismicPhysics';
import type { Translations } from '../i18n/translations';

interface QuakeMLExportTabProps {
  exportBundle: QuakeMLExportResult;
  rupture: RuptureResult;
  t: Translations;
}

function downloadBlob(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const QuakeMLExportTab: React.FC<QuakeMLExportTabProps> = ({
  exportBundle,
  rupture,
  t,
}) => {
  const [copiedTarget, setCopiedTarget] = useState<'xml' | 'geojson' | null>(null);

  const prettyGeoJson = useMemo(
    () => JSON.stringify(exportBundle.geojsonShakeMap, null, 2),
    [exportBundle.geojsonShakeMap]
  );

  const handleCopy = async (target: 'xml' | 'geojson', content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 1800);
    } catch {
      setCopiedTarget(null);
    }
  };

  const contourRows = rupture.attenuationProfile.filter((pt) =>
    [10, 20, 40, 80, 150].includes(pt.distanceKm)
  );

  return (
    <div className="obs-stack">
      <section className="obs-card obs-stack" style={{ gap: 12 }}>
        <div className="obs-card-head" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="obs-card-title">{t.exportTab.title}</h2>
            <p className="obs-card-sub">{t.exportTab.subtitle}</p>
          </div>
          <span className="obs-pill teal">QuakeML 1.2 + RFC 7946</span>
        </div>

        <div className="obs-digest-bar">
          <span>
            <strong>{t.exportTab.eventId}:</strong> {exportBundle.eventId}
          </span>
          <span>
            <strong>{t.exportTab.sha256}:</strong> {exportBundle.sha256Digest}
          </span>
        </div>
      </section>

      <div className="obs-grid-2">
        <section className="obs-card obs-stack" style={{ gap: 10 }}>
          <div className="obs-card-head" style={{ marginBottom: 0 }}>
            <h3 className="obs-card-title">{t.exportTab.quakemlTitle}</h3>
            <div className="obs-btn-group">
              <button
                type="button"
                className="obs-tool-btn"
                onClick={() => handleCopy('xml', exportBundle.quakemlXml)}
              >
                {copiedTarget === 'xml' ? t.exportTab.copied : t.exportTab.copyXml}
              </button>
              <button
                type="button"
                className="obs-tool-btn active"
                onClick={() =>
                  downloadBlob('quakeseismic-event.xml', exportBundle.quakemlXml, 'application/xml')
                }
              >
                {t.exportTab.downloadXml}
              </button>
            </div>
          </div>
          <pre className="obs-code-block">{exportBundle.quakemlXml}</pre>
        </section>

        <section className="obs-card obs-stack" style={{ gap: 10 }}>
          <div className="obs-card-head" style={{ marginBottom: 0 }}>
            <h3 className="obs-card-title">{t.exportTab.geojsonTitle}</h3>
            <div className="obs-btn-group">
              <button
                type="button"
                className="obs-tool-btn"
                onClick={() => handleCopy('geojson', prettyGeoJson)}
              >
                {copiedTarget === 'geojson' ? t.exportTab.copied : t.exportTab.copyGeojson}
              </button>
              <button
                type="button"
                className="obs-tool-btn active"
                onClick={() =>
                  downloadBlob(
                    'quakeseismic-shakemap.geojson',
                    prettyGeoJson,
                    'application/geo+json'
                  )
                }
              >
                {t.exportTab.downloadGeojson}
              </button>
            </div>
          </div>
          <pre className="obs-code-block">{prettyGeoJson}</pre>
        </section>
      </div>

      <div className="obs-grid-2">
        <section className="obs-card">
          <div className="obs-card-head">
            <h3 className="obs-card-title">{t.exportTab.contoursTitle}</h3>
            <span className="obs-pill amber">MMI {rupture.mmiRoman}</span>
          </div>
          <div className="obs-table-wrap">
            <table className="obs-table">
              <thead>
                <tr>
                  <th>{t.exportTab.colRadius}</th>
                  <th>{t.exportTab.colPga}</th>
                  <th>{t.exportTab.colPgv}</th>
                  <th>{t.exportTab.colMmi}</th>
                  <th>{t.exportTab.colEew}</th>
                </tr>
              </thead>
              <tbody>
                {contourRows.map((pt) => (
                  <tr key={pt.distanceKm}>
                    <td>{pt.distanceKm} km</td>
                    <td>{pt.pgaG.toFixed(4)} g</td>
                    <td>{pt.pgvCmS.toFixed(1)}</td>
                    <td>
                      {pt.mmiRoman} ({pt.mmi.toFixed(1)})
                    </td>
                    <td>{pt.eewLeadTimeS.toFixed(2)} s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="obs-card obs-stack" style={{ gap: 10 }}>
          <div className="obs-card-head" style={{ marginBottom: 0 }}>
            <div>
              <h3 className="obs-card-title">{t.exportTab.apiTitle}</h3>
              <p className="obs-card-sub">{t.exportTab.apiSubtitle}</p>
            </div>
          </div>
          <div className="obs-table-wrap">
            <table className="obs-table">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Endpoint</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>GET</td>
                  <td>/api/v1/health</td>
                  <td style={{ fontFamily: 'var(--font-sans)' }}>Service &amp; standards telemetry</td>
                </tr>
                <tr>
                  <td>POST</td>
                  <td>/api/v1/simulate-rupture</td>
                  <td style={{ fontFamily: 'var(--font-sans)' }}>Hanks-Kanamori Mw &amp; Vs30 GMPE</td>
                </tr>
                <tr>
                  <td>POST</td>
                  <td>/api/v1/early-warning</td>
                  <td style={{ fontFamily: 'var(--font-sans)' }}>P/S arrivals, EEW lead &amp; Z/N/E</td>
                </tr>
                <tr>
                  <td>POST</td>
                  <td>/api/v1/building-isolation</td>
                  <td style={{ fontFamily: 'var(--font-sans)' }}>MDOF Fixed vs LRB Isolation</td>
                </tr>
                <tr>
                  <td>POST</td>
                  <td>/api/v1/export-quakeml</td>
                  <td style={{ fontFamily: 'var(--font-sans)' }}>QuakeML 1.2 + GeoJSON + SHA-256</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};

export default QuakeMLExportTab;
