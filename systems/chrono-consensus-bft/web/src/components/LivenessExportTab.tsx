import { useMemo, useState } from 'react';
import { exportEvidenceBundle } from '../engine/evidenceExport';
import { analyzePartitionMatrix } from '../engine/partitionMatrix';
import type { RoundExecutionResult } from '../engine/types';
import type { Translations } from '../i18n/translations';
import { AnalyticsCharts } from './AnalyticsCharts';

interface LivenessExportTabProps {
  t: Translations;
  round: RoundExecutionResult;
  networkDelayMs: number;
  equivocatingCount: number;
  targetLeader: boolean;
  seed: number;
}

type ExportViewMode = 'genesis' | 'evidence' | 'full';

export default function LivenessExportTab({
  t,
  round,
  networkDelayMs,
  equivocatingCount,
  targetLeader,
  seed
}: LivenessExportTabProps) {
  const [exportMode, setExportMode] = useState<ExportViewMode>('genesis');
  const [copied, setCopied] = useState<boolean>(false);

  const n = round.protocolInvariant.validatorCount;
  const view = round.pacemaker.effectiveView;
  const height = round.phases[0]?.height ?? 100;

  const matrix = useMemo(
    () =>
      analyzePartitionMatrix({
        validatorCount: n,
        networkDelayMs,
        maxValidatorsForCurve: 40
      }),
    [n, networkDelayMs]
  );

  const exportBundle = useMemo(
    () =>
      exportEvidenceBundle({
        validatorCount: n,
        chainId: 'chrono-bft-mainnet-1',
        view,
        height,
        equivocatingCount,
        targetLeader,
        seed
      }),
    [n, view, height, equivocatingCount, targetLeader, seed]
  );

  const formattedJson = useMemo(() => {
    if (exportMode === 'genesis') {
      return JSON.stringify(exportBundle.cometBftGenesis, null, 2);
    }
    if (exportMode === 'evidence') {
      return JSON.stringify(
        {
          format_version: exportBundle.formatVersion,
          bundle_checksum_sha256: exportBundle.bundleChecksumSha256,
          duplicate_vote_evidence: exportBundle.slashingEvidenceBundle
        },
        null,
        2
      );
    }
    return JSON.stringify(exportBundle, null, 2);
  }, [exportBundle, exportMode]);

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
    const filename =
      exportMode === 'genesis'
        ? `chrono-bft-genesis-n${n}.json`
        : exportMode === 'evidence'
          ? `chrono-bft-slashing-evidence-h${height}.json`
          : `chrono-bft-full-bundle-h${height}.json`;
    const blob = new Blob([formattedJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="viewport-column">
      {/* Formal Quorum Intersection Proof */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="panel-title-dot" />
            {t.intersectionProofTitle}
          </h2>
          <span className="badge badge-emerald">
            HONEST OVERLAP &gt;= {matrix.invariantProof.honestOverlapLowerBound}
          </span>
        </div>

        <div
          className="mono"
          style={{
            background: 'var(--bg-well)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: '8px',
            padding: '12px 14px',
            fontSize: '12.5px',
            color: 'var(--emerald)'
          }}
        >
          {matrix.invariantProof.formula}
        </div>
      </section>

      {/* Dual Analytical SVG Charts */}
      <AnalyticsCharts
        matrix={matrix}
        currentN={n}
        currentByzantineCount={round.protocolInvariant.byzantineCount}
        latencyTitle={t.latencyChartTitle}
        phaseTitle={t.phaseChartTitle}
      />

      {/* CometBFT / HotStuff Genesis & Slashing Evidence JSON Exporter */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <span className="panel-title-dot indigo" />
              {t.exporterTitle}
            </h2>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
              {t.checksumLabel}: <span style={{ color: '#a5b4fc' }}>{exportBundle.bundleChecksumSha256.slice(0, 32)}...</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-indigo" onClick={handleCopy}>
              {copied ? t.btnCopied : t.btnCopyJson}
            </button>
            <button type="button" className="btn btn-primary" onClick={handleDownload}>
              {t.btnDownloadJson}
            </button>
          </div>
        </div>

        <div className="camera-group" style={{ marginBottom: '10px' }} role="group" aria-label="JSON export bundle view">
          <button
            type="button"
            className={`cam-btn ${exportMode === 'genesis' ? 'active' : ''}`}
            onClick={() => setExportMode('genesis')}
          >
            {t.exportGenesisTab}
          </button>
          <button
            type="button"
            className={`cam-btn ${exportMode === 'evidence' ? 'active' : ''}`}
            onClick={() => setExportMode('evidence')}
          >
            {t.exportEvidenceTab} ({exportBundle.slashingEvidenceBundle.length})
          </button>
          <button
            type="button"
            className={`cam-btn ${exportMode === 'full' ? 'active' : ''}`}
            onClick={() => setExportMode('full')}
          >
            {t.exportFullTab}
          </button>
        </div>

        <pre className="json-viewer">{formattedJson}</pre>
      </section>
    </div>
  );
}
