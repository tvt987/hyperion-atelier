import React, { useMemo, useState } from 'react';
import { encodeReplayToken } from '../engine/deterministicReplayCodec';
import type {
  BuildingIsolationResult,
  EarlyWarningResult,
  QuakeMLExportResult,
  RuptureResult,
  SeismicScenarioInput,
} from '../engine/seismicPhysics';
import type { Translations } from '../i18n/translations';

export interface QuakeMLExportTabProps {
  input: SeismicScenarioInput;
  exportBundle: QuakeMLExportResult;
  rupture: RuptureResult;
  eew: EarlyWarningResult;
  isolation: BuildingIsolationResult;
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
  input,
  exportBundle,
  rupture,
  eew,
  isolation,
  t,
}) => {
  const [copiedTarget, setCopiedTarget] = useState<'xml' | 'geojson' | 'replay' | null>(null);
  const [activeCodeView, setActiveCodeView] = useState<'xml' | 'geojson'>('xml');
  const [replayDigest, setReplayDigest] = useState<string | null>(null);

  const prettyGeoJson = useMemo(
    () => JSON.stringify(exportBundle.geojsonShakeMap, null, 2),
    [exportBundle.geojsonShakeMap],
  );

  const handleCopy = async (target: 'xml' | 'geojson', content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 1600);
    } catch {
      setCopiedTarget(null);
    }
  };

  const handleCopyReplayUrl = async () => {
    try {
      const encoded = await encodeReplayToken({
        appId: 'quake-seismic-twin',
        seed: 20260915,
        stepCount: 45,
        params: {
          faultType: input.faultType,
          faultLengthKm: input.faultLengthKm,
          faultWidthKm: input.faultWidthKm,
          averageSlipM: input.averageSlipM,
          focalDepthKm: input.focalDepthKm,
          epicentralDistanceKm: input.epicentralDistanceKm,
          vs30Ms: input.vs30Ms,
          stories: input.stories,
          isolatorPeriodS: input.isolatorPeriodS,
          isolatorDampingRatio: input.isolatorDampingRatio,
        },
      });
      setReplayDigest(encoded.digestHex);
      if (typeof window !== 'undefined') {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('replay', encoded.token);
        window.history.replaceState(null, '', nextUrl.toString());
        await navigator.clipboard?.writeText(nextUrl.toString());
      }
      setCopiedTarget('replay');
      window.setTimeout(() => setCopiedTarget(null), 1800);
    } catch {
      setCopiedTarget(null);
    }
  };

  const contourRows = rupture.attenuationProfile.filter((pt) =>
    [10, 20, 40, 80, 150].includes(pt.distanceKm),
  );

  return (
    <div className="dw-stack">
      <section className="dw-card">
        <div className="dw-card-head">
          <h3 className="dw-title">{t.exportTab.title}</h3>
          <button
            type="button"
            data-testid="btn-print-a4-report"
            className="obs-tool-btn active"
            onClick={() => window.print()}
          >
            {t.exportTab.printReport}
          </button>
        </div>

        <div className="dw-digest-box">
          <div>
            <strong>{t.exportTab.eventId}:</strong> {exportBundle.eventId}
          </div>
          <div>
            <strong>{t.exportTab.quakemlHash}:</strong> {replayDigest ?? exportBundle.quakemlSha256}
          </div>
        </div>

        <div className="dw-export-actions">
          <button
            type="button"
            className={`obs-tool-btn ${activeCodeView === 'xml' ? 'active' : ''}`}
            onClick={() => setActiveCodeView('xml')}
          >
            QuakeML 1.2
          </button>
          <button
            type="button"
            className={`obs-tool-btn ${activeCodeView === 'geojson' ? 'active' : ''}`}
            onClick={() => setActiveCodeView('geojson')}
          >
            GeoJSON
          </button>
          <button
            type="button"
            className="obs-tool-btn"
            onClick={handleCopyReplayUrl}
            data-testid="btn-copy-replay"
          >
            {copiedTarget === 'replay' ? t.exportTab.replayCopied : t.exportTab.copyReplayUrl}
          </button>
          <button
            type="button"
            className="obs-tool-btn"
            onClick={() =>
              handleCopy(
                activeCodeView,
                activeCodeView === 'xml' ? exportBundle.quakemlXml : prettyGeoJson,
              )
            }
          >
            {copiedTarget === activeCodeView
              ? t.exportTab.copied
              : activeCodeView === 'xml'
                ? t.exportTab.copyXml
                : t.exportTab.copyGeojson}
          </button>
          <button
            type="button"
            className="obs-tool-btn"
            onClick={() =>
              activeCodeView === 'xml'
                ? downloadBlob('quakeseismic-event.xml', exportBundle.quakemlXml, 'application/xml')
                : downloadBlob(
                    'quakeseismic-shakemap.geojson',
                    prettyGeoJson,
                    'application/geo+json',
                  )
            }
          >
            {activeCodeView === 'xml' ? t.exportTab.downloadXml : t.exportTab.downloadGeojson}
          </button>
        </div>

        <pre className="obs-code-block dw-code">
          {activeCodeView === 'xml' ? exportBundle.quakemlXml : prettyGeoJson}
        </pre>
      </section>

      <section className="dw-card">
        <div className="dw-card-head">
          <h3 className="dw-title">{t.exportTab.contoursTitle}</h3>
          <span className="obs-pill amber">MMI {rupture.mmiRoman}</span>
        </div>
        <div className="obs-table-wrap">
          <table className="obs-table dw-compact-table">
            <thead>
              <tr>
                <th>{t.exportTab.colRadius}</th>
                <th>{t.exportTab.colPga}</th>
                <th>{t.exportTab.colMmi}</th>
                <th>{t.exportTab.colEew}</th>
              </tr>
            </thead>
            <tbody>
              {contourRows.map((pt) => (
                <tr key={pt.distanceKm}>
                  <td>{pt.distanceKm} km</td>
                  <td>{pt.pgaG.toFixed(3)}g</td>
                  <td>
                    {pt.mmiRoman} ({pt.mmi.toFixed(1)})
                  </td>
                  <td>{pt.eewLeadTimeS.toFixed(1)}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Printable Branded A4 Structural Resilience Report (visible cleanly under @media print) */}
      <section className="obs-print-dossier" aria-label={t.exportTab.reportTitle}>
        <h1>QUAKESEISMIC v4.0 — {t.exportTab.reportTitle}</h1>
        <p>
          Event: {rupture.eventName} | {exportBundle.eventId} | SHA-256: {exportBundle.quakemlSha256}
        </p>
        <p>
          Mw {rupture.momentMagnitude.toFixed(2)} | PGA {rupture.pgaG.toFixed(3)}g | PGV{' '}
          {rupture.pgvCmS.toFixed(1)} cm/s | MMI {rupture.mmiRoman} ({rupture.mmi.toFixed(1)}) |
          EEW Lead {eew.netWarningLeadS.toFixed(1)}s
        </p>
        <p>
          Fixed-Base Drift {isolation.fixedPeakDriftPct.toFixed(2)}% ({isolation.fixedDamageState})
          vs LRB Base-Isolated Drift {isolation.isolatedPeakDriftPct.toFixed(2)}% (
          {isolation.isolatedDamageState}, -{isolation.driftReductionPct.toFixed(1)}% reduction,
          Moat {isolation.moatClearanceRequiredCm.toFixed(1)} cm).
        </p>
      </section>
    </div>
  );
};

export default QuakeMLExportTab;
