import { Suspense, lazy, useRef } from 'react';
import type { CameraPreset, GraphTransferEdge, ScenarioPreset, ScreenAmlResponse } from '../engine/types';
import type { Dictionary } from '../i18n/translations';

const ClearingHub3D = lazy(() => import('./ClearingHub3D'));

interface Hub3DTabProps {
  transfers: readonly GraphTransferEdge[];
  amlResult: ScreenAmlResponse;
  cameraPreset: CameraPreset;
  onSelectCamera: (cam: CameraPreset) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  resetCameraToken: number;
  onResetCamera: () => void;
  scenario: ScenarioPreset;
  onSelectScenario: (next: ScenarioPreset) => void;
  autoQuarantine: boolean;
  onToggleQuarantine: () => void;
  quarantinedTxSet: ReadonlySet<string>;
  t: Dictionary;
}

export default function Hub3DTab({
  transfers,
  amlResult,
  cameraPreset,
  onSelectCamera,
  isPlaying,
  onTogglePlay,
  resetCameraToken,
  onResetCamera,
  scenario,
  onSelectScenario,
  autoQuarantine,
  onToggleQuarantine,
  quarantinedTxSet,
  t
}: Hub3DTabProps) {
  const fpsRef = useRef<HTMLSpanElement | null>(null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="grid-2-asym">
        <div className="panel-card">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">{t.hub3d.viewportTitle}</h2>
              <p className="panel-subtitle">{t.hub3d.viewportCaption}</p>
            </div>
            <div className="stage-telemetry-pill" aria-label="WebGL Frame Telemetry">
              <span className={`telemetry-dot ${isPlaying ? 'live' : 'paused'}`} />
              <span ref={fpsRef} className="mono">
                {isPlaying ? '60 FPS · 16.7ms · LIVE' : '0 FPS · PAUSED'}
              </span>
            </div>
          </div>

          <div className="control-strip">
            <div className="btn-group">
              <span className="group-label">{t.hub3d.cameraLabel}</span>
              <button
                type="button"
                className={`btn btn-chip ${cameraPreset === 'NETWORK' ? 'active' : ''}`}
                onClick={() => onSelectCamera('NETWORK')}
              >
                {t.hub3d.camNetwork}
              </button>
              <button
                type="button"
                className={`btn btn-chip ${cameraPreset === 'AML_RING' ? 'active' : ''}`}
                onClick={() => onSelectCamera('AML_RING')}
              >
                {t.hub3d.camAmlRing}
              </button>
              <button
                type="button"
                className={`btn btn-chip ${cameraPreset === 'TIPS_HUB' ? 'active' : ''}`}
                onClick={() => onSelectCamera('TIPS_HUB')}
              >
                {t.hub3d.camTipsHub}
              </button>
              <button
                type="button"
                className="btn"
                onClick={onTogglePlay}
                aria-pressed={!isPlaying}
              >
                {isPlaying ? t.hub3d.btnPause : t.hub3d.btnPlay}
              </button>
              <button
                type="button"
                className="btn"
                onClick={onResetCamera}
              >
                {t.hub3d.btnResetCam}
              </button>
            </div>

            <button
              type="button"
              className={`btn ${autoQuarantine ? 'btn-crimson' : 'btn-gold'}`}
              onClick={onToggleQuarantine}
            >
              {autoQuarantine ? t.hub3d.quarantineToggleOn : t.hub3d.quarantineToggleOff}
            </button>
          </div>

          <div className="control-strip" style={{ marginTop: -6 }}>
            <div className="btn-group">
              <span className="group-label">{t.hub3d.scenarioLabel}</span>
              <button
                type="button"
                className={`btn btn-chip ${scenario === 'normal' ? 'active' : ''}`}
                onClick={() => onSelectScenario('normal')}
              >
                {t.hub3d.scenNormal}
              </button>
              <button
                type="button"
                className={`btn btn-chip-danger ${scenario === 'layering_ring' ? 'active' : ''}`}
                onClick={() => onSelectScenario('layering_ring')}
              >
                {t.hub3d.scenLayering}
              </button>
              <button
                type="button"
                className={`btn btn-chip-danger ${scenario === 'smurfing_burst' ? 'active' : ''}`}
                onClick={() => onSelectScenario('smurfing_burst')}
              >
                {t.hub3d.scenSmurfing}
              </button>
              <button
                type="button"
                className={`btn btn-chip-danger ${scenario === 'sanctions_fuzzy' ? 'active' : ''}`}
                onClick={() => onSelectScenario('sanctions_fuzzy')}
              >
                {t.hub3d.scenSanctions}
              </button>
            </div>
          </div>

          <Suspense fallback={<div className="loading-box">Initializing Frankfurt 3D Clearing Hub...</div>}>
            <ClearingHub3D
              transfers={transfers}
              amlResult={amlResult}
              cameraPreset={cameraPreset}
              isPlaying={isPlaying}
              resetCameraToken={resetCameraToken}
              fpsRef={fpsRef}
              t={t}
            />
          </Suspense>

          <div className="canvas-legend-bar">
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#1E3A8A' }} />
              {t.hub3d.legendTips}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#047857' }} />
              {t.hub3d.legendSettled}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#BE123C' }} />
              {t.hub3d.legendQuarantined}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#B45309' }} />
              {t.hub3d.legendShell}
            </span>
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">{t.hub3d.amlPanelTitle}</h2>
              <p className="panel-subtitle mono">Engine latency: {amlResult.processingMs.toFixed(1)} ms</p>
            </div>
            <span
              className={`pill-badge ${
                amlResult.riskTier === 'CLEAR'
                  ? 'pill-emerald'
                  : amlResult.riskTier === 'REVIEW'
                  ? 'pill-gold'
                  : 'pill-crimson'
              }`}
            >
              {amlResult.riskTier}
            </span>
          </div>

          <div className="aml-stat-grid">
            <div className="mini-stat">
              <div className="mini-stat-label">{t.hub3d.amlRiskScore}</div>
              <div className="mini-stat-val mono" style={{ color: amlResult.compositeRiskScore >= 50 ? '#BE123C' : '#047857' }}>
                {amlResult.compositeRiskScore.toFixed(1)} / 100
              </div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">{t.hub3d.quarantinedTxCount}</div>
              <div className="mini-stat-val mono" style={{ color: amlResult.quarantinedTxIds.length > 0 ? '#BE123C' : '#1E3A8A' }}>
                {amlResult.quarantinedTxIds.length} / {amlResult.evaluatedTransfers}
              </div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">{t.hub3d.sanctionsHits}</div>
              <div className="mini-stat-val mono">{amlResult.sanctionsHits.length}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">{t.hub3d.layeringCycles} / {t.hub3d.smurfingBursts}</div>
              <div className="mini-stat-val mono">{amlResult.layeringCycles.length} / {amlResult.smurfingBursts.length}</div>
            </div>
          </div>

          {amlResult.sanctionsHits.length === 0 &&
            amlResult.layeringCycles.length === 0 &&
            amlResult.smurfingBursts.length === 0 && (
              <div className="alert-box alert-emerald">{t.hub3d.noThreats}</div>
            )}

          {amlResult.sanctionsHits.map((hit) => (
            <div key={`${hit.inputName}-${hit.matchedEntity}`} className="alert-box alert-crimson">
              <div style={{ fontWeight: 700 }}>{hit.watchlistSource} ({hit.programCode}) — {(hit.compositeScore * 100).toFixed(1)}%</div>
              <div className="mono" style={{ fontSize: '0.73rem', marginTop: 3 }}>
                Input: &quot;{hit.inputName}&quot; {'->'} {hit.matchedEntity}
              </div>
            </div>
          ))}

          {amlResult.layeringCycles.map((cyc) => (
            <div key={cyc.ringId} className="alert-box alert-crimson">
              <div style={{ fontWeight: 700 }}>
                {cyc.ringId}: {cyc.hopCount}-Hop Shell Cycle | Retention {(cyc.retentionRatio * 100).toFixed(1)}% | {cyc.elapsedSeconds}s
              </div>
              <div className="mono" style={{ fontSize: '0.72rem', marginTop: 3, wordBreak: 'break-word' }}>
                {cyc.bicPath.map((b) => b.slice(0, 6)).join(' -> ')} (EUR {cyc.cycleVolumeEur.toLocaleString('en-US')})
              </div>
            </div>
          ))}

          {amlResult.smurfingBursts.map((burst) => (
            <div key={burst.burstId} className="alert-box alert-gold">
              <div style={{ fontWeight: 700 }}>
                {burst.burstId}: {burst.splitCount} Splits {'<'} EUR 10,000 in {burst.windowSeconds}s
              </div>
              <div className="mono" style={{ fontSize: '0.72rem', marginTop: 3 }}>
                Collector: {burst.targetName} | Aggregate EUR {burst.aggregateAmountEur.toLocaleString('en-US')} (Avg EUR {burst.averageTicketEur.toLocaleString('en-US')})
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="panel-card">
        <div className="panel-header">
          <h3 className="panel-title">{t.hub3d.txLedgerTitle}</h3>
          <span className="pill-badge pill-blue">{transfers.length} INSTRUCTIONS</span>
        </div>
        <div className="table-scroll">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>{t.hub3d.colTxId}</th>
                <th>{t.hub3d.colRoute}</th>
                <th>{t.hub3d.colParties}</th>
                <th>{t.hub3d.colAmount}</th>
                <th>{t.hub3d.colDisposition}</th>
              </tr>
            </thead>
            <tbody>
              {transfers.map((tx) => {
                const isQ = quarantinedTxSet.has(tx.txId);
                const isThreatTx = tx.txId.startsWith('AML-');
                return (
                  <tr key={tx.txId}>
                    <td className="mono" style={{ fontWeight: 700 }}>{tx.txId}</td>
                    <td className="mono" style={{ color: '#1E3A8A' }}>
                      {tx.debtorBic.slice(0, 6)} {'->'} {tx.creditorBic.slice(0, 6)}
                    </td>
                    <td>
                      {tx.debtorName} {'->'} {tx.creditorName}
                    </td>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      EUR {tx.amountEur.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td>
                      {isQ ? (
                        <span className="pill-badge pill-crimson">{t.hub3d.statusQuarantined}</span>
                      ) : isThreatTx ? (
                        <span className="pill-badge pill-gold">{t.hub3d.statusFlagged}</span>
                      ) : (
                        <span className="pill-badge pill-emerald">{t.hub3d.statusSettled}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
