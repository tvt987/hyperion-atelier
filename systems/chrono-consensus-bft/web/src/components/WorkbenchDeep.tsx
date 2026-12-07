import { startTransition, useDeferredValue, useMemo, useState } from 'react';
import { computeCorrelatedSlashPercent } from '../engine/bftEngine';
import { exportEvidenceBundle } from '../engine/evidenceExport';
import {
  DEFAULT_HLC_MAX_DRIFT_MS,
  mergeHlcRemote,
  simulateConsensusHlcTrace
} from '../engine/hlc';
import { analyzePartitionMatrix } from '../engine/partitionMatrix';
import type {
  AttackType,
  ByzantineInjectionResult,
  HlcTimestamp,
  PartitionSplitPct,
  RoundExecutionResult
} from '../engine/types';
import type { Translations } from '../i18n/translations';
import { LatencyScalingChart, SafetyLivenessPhaseChart } from './AnalyticsCharts';

export type WorkbenchSection = 'pipeline' | 'scaling_hlc' | 'slashing' | 'partition_export';

interface WorkbenchDeepProps {
  t: Translations;
  round: RoundExecutionResult;
  lastInjection: ByzantineInjectionResult | null;
  selectedValidatorId: string;
  onSelectValidator: (id: string) => void;
  activePhaseIndex: number;
  onActivePhaseChange: (idx: number) => void;
  attackType: AttackType;
  onAttackTypeChange: (attack: AttackType) => void;
  onExecuteAttack: () => void;
  networkDelayMs: number;
  equivocatingCount: number;
  targetLeader: boolean;
  partitionSplitPct: PartitionSplitPct;
  seed: number;
  hlcHead: HlcTimestamp;
}

function getStageStroke(stage: string): string {
  switch (stage) {
    case 'DECIDED':
      return '#10b981';
    case 'COMMITTED':
      return '#f5b841';
    case 'PRE_COMMITTED':
      return '#6366f1';
    default:
      return '#ef4444';
  }
}

export default function WorkbenchDeep({
  t,
  round,
  lastInjection,
  selectedValidatorId,
  onSelectValidator,
  activePhaseIndex,
  onActivePhaseChange,
  attackType,
  onAttackTypeChange,
  onExecuteAttack,
  networkDelayMs,
  equivocatingCount,
  targetLeader,
  partitionSplitPct,
  seed,
  hlcHead
}: WorkbenchDeepProps) {
  const [section, setSection] = useState<WorkbenchSection>('pipeline');
  const [remoteSkewMs, setRemoteSkewMs] = useState<number>(420);
  const [exportMode, setExportMode] = useState<'genesis' | 'evidence' | 'full'>('genesis');
  const [copied, setCopied] = useState<boolean>(false);

  const deferredSkewMs = useDeferredValue(remoteSkewMs);
  const deferredExportMode = useDeferredValue(exportMode);

  const n = round.protocolInvariant.validatorCount;
  const f = round.protocolInvariant.maxFaultsF;
  const view = round.pacemaker.effectiveView;
  const height = round.phases[0]?.height ?? 100;

  const selectedValidator = useMemo(
    () =>
      round.validators.find((v) => v.validatorId === selectedValidatorId) ??
      round.validators.find((v) => v.isLeader) ??
      round.validators[0],
    [round.validators, selectedValidatorId]
  );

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

  const hlcTrace = useMemo(
    () =>
      simulateConsensusHlcTrace(
        round.pacemaker.activeLeaderId,
        round.validators.map((v) => v.validatorId),
        hlcHead.physicalMs,
        networkDelayMs
      ),
    [round.pacemaker.activeLeaderId, round.validators, hlcHead.physicalMs, networkDelayMs]
  );

  const hlcProbe = useMemo(() => {
    const wallNowMs = hlcHead.physicalMs;
    const remoteTs: HlcTimestamp = {
      physicalMs: wallNowMs + deferredSkewMs,
      logical: 5,
      nodeId: selectedValidator?.validatorId ?? 'VLD-02'
    };
    try {
      const result = mergeHlcRemote({
        local: hlcHead,
        remote: remoteTs,
        wallNowMs,
        maxDriftMs: DEFAULT_HLC_MAX_DRIFT_MS
      });
      return { ok: true as const, result, error: '' };
    } catch (err) {
      return {
        ok: false as const,
        result: null,
        error: err instanceof Error ? err.message : 'Clock skew rejected'
      };
    }
  }, [hlcHead, deferredSkewMs, selectedValidator?.validatorId]);

  const formattedJson = useMemo(() => {
    if (deferredExportMode === 'genesis') {
      return JSON.stringify(exportBundle.cometBftGenesis, null, 2);
    }
    if (deferredExportMode === 'evidence') {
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
  }, [exportBundle, deferredExportMode]);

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

  const slashCurvePoints = useMemo(() => {
    const maxK = Math.max(f + 2, 5);
    const pts: Array<{ k: number; pct: number }> = [];
    for (let k = 1; k <= maxK; k++) {
      pts.push({ k, pct: computeCorrelatedSlashPercent(k, f) });
    }
    return pts;
  }, [f]);

  const activeK = lastInjection?.fraudProofs.length ?? 0;

  return (
    <section id="workbench-deep-section" className="workbench-deep-wrap" aria-label={t.workbenchTitle}>
      {/* Live KPI Telemetry Strip (below the fold, never crowds hero canvas!) */}
      <div className="kpi-grid">
        <article className="kpi-card">
          <div className="kpi-label">{t.kpiLatency}</div>
          <div className="kpi-value" style={{ color: 'var(--emerald)' }}>
            {round.metrics.finalityLatencyMs.toFixed(1)} ms
          </div>
          <div className="kpi-sub mono">PBFT est. {round.metrics.pbftEstimatedLatencyMs.toFixed(0)} ms</div>
        </article>

        <article className="kpi-card">
          <div className="kpi-label">{t.kpiVotingPower}</div>
          <div className="kpi-value" style={{ color: 'var(--gold)' }}>
            {round.protocolInvariant.activeValidatorCount}/{n}
          </div>
          <div className="kpi-sub mono">
            QC &gt;= {round.protocolInvariant.quorumThreshold} · Split {partitionSplitPct}/{100 - partitionSplitPct}
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-label">{t.kpiComplexity}</div>
          <div className="kpi-value" style={{ color: '#93c5fd' }}>
            {round.metrics.messageSpeedupRatio}x
          </div>
          <div className="kpi-sub mono">
            O(n) {round.metrics.hotStuffMessages} vs O(n^2) {round.metrics.pbftMessages}
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-label">{t.kpiEpochView}</div>
          <div className="kpi-value">
            H{height} / V{view}
          </div>
          <div className="kpi-sub mono">Leader {round.pacemaker.activeLeaderId}</div>
        </article>
      </div>

      {/* Selected Validator Cryptographic Dossier */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <span className="panel-title-dot gold" />
              {t.inspectorTitle}
            </h2>
            <p className="panel-hint">{t.inspectorHint}</p>
          </div>
          <span className={`badge ${selectedValidator.isQuarantined ? 'badge-crimson' : selectedValidator.isLeader ? 'badge-gold' : 'badge-emerald'}`}>
            {selectedValidator.validatorId} · {selectedValidator.status}
          </span>
        </div>

        <div className="validator-chip-grid" role="list" aria-label="Validator roster">
          {round.validators.map((v) => (
            <button
              key={v.validatorId}
              type="button"
              className={`val-chip ${v.validatorId === selectedValidator.validatorId ? 'selected' : ''}`}
              onClick={() => onSelectValidator(v.validatorId)}
            >
              <span className={`status-dot ${v.status}`} />
              <span>{v.validatorId}</span>
            </button>
          ))}
        </div>

        <div className="dossier-grid">
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldValidator}</div>
            <div className="dossier-val">{selectedValidator.validatorId} — {selectedValidator.moniker}</div>
          </div>
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldStatus}</div>
            <div className="dossier-val">{selectedValidator.status} ({selectedValidator.lastPhaseVoted})</div>
          </div>
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldStake}</div>
            <div className="dossier-val">
              {selectedValidator.currentStake.toLocaleString('en-US')} / {selectedValidator.initialStake.toLocaleString('en-US')} CHR
            </div>
          </div>
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldSlashed}</div>
            <div className="dossier-val" style={{ color: selectedValidator.slashPercent > 0 ? '#fca5a5' : 'var(--emerald)' }}>
              {selectedValidator.slashPercent > 0
                ? `-${selectedValidator.slashPercent}% (-${selectedValidator.slashedAmount.toLocaleString('en-US')} CHR)`
                : '0.0% (Clean)'}
            </div>
          </div>
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldBlsKey}</div>
            <div className="dossier-val" title={selectedValidator.blsPublicKey}>{selectedValidator.blsPublicKey}</div>
          </div>
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldLastSig}</div>
            <div className="dossier-val">{selectedValidator.partialSignature || 'NO_VOTE'}</div>
          </div>
        </div>
      </section>

      {/* Deep Analytical Workbench Section Switcher */}
      <div className="workbench-header-bar">
        <div>
          <h2 className="workbench-heading">{t.workbenchTitle}</h2>
          <p className="workbench-sub">{t.workbenchSubtitle}</p>
        </div>
        <div className="workbench-nav" role="tablist" aria-label={t.workbenchTitle}>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'pipeline'}
            className={`wb-tab ${section === 'pipeline' ? 'active' : ''}`}
            onClick={() => startTransition(() => setSection('pipeline'))}
          >
            {t.secPipeline}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'scaling_hlc'}
            className={`wb-tab ${section === 'scaling_hlc' ? 'active' : ''}`}
            onClick={() => startTransition(() => setSection('scaling_hlc'))}
          >
            {t.secScalingHlc}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'slashing'}
            className={`wb-tab ${section === 'slashing' ? 'active' : ''}`}
            onClick={() => startTransition(() => setSection('slashing'))}
          >
            {t.secSlashing}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'partition_export'}
            className={`wb-tab ${section === 'partition_export' ? 'active' : ''}`}
            onClick={() => startTransition(() => setSection('partition_export'))}
          >
            {t.secPartitionExport}
          </button>
        </div>
      </div>

      {/* SECTION 1: 3-Chain QC Pipeline Stepper & Audit Ledger */}
      {section === 'pipeline' && (
        <div className="viewport-column">
          <section className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <span className="panel-title-dot" />
                {t.threeChainTitle}
              </h3>
              <span className={`badge ${round.metrics.committed ? 'badge-emerald' : 'badge-crimson'}`}>
                {round.metrics.committed ? 'LOCKED & FINALIZED' : 'SAFENODE HALTED'}
              </span>
            </div>

            <svg viewBox="0 0 880 182" className="svg-chart" role="img" aria-label={t.threeChainTitle}>
              {round.threeChain.map((blk, idx) => {
                const x = 16 + idx * 218;
                const y = 22;
                const stroke = getStageStroke(blk.pipelineStage);
                return (
                  <g key={`${blk.height}-${blk.view}`}>
                    {idx > 0 && (
                      <g>
                        <line x1={x - 30} y1={y + 62} x2={x} y2={y + 62} stroke={stroke} strokeWidth="2.2" />
                        <polygon points={`${x},${y + 62} ${x - 8},${y + 57} ${x - 8},${y + 67}`} fill={stroke} />
                      </g>
                    )}
                    <rect x={x} y={y} width="188" height="132" rx="8" fill="#0d1322" stroke={stroke} strokeWidth="1.6" />
                    <rect x={x} y={y} width="188" height="28" rx="8" fill={stroke} fillOpacity="0.18" />
                    <text x={x + 12} y={y + 18} fill={stroke} fontSize="11" fontWeight="700" fontFamily="monospace">
                      {blk.pipelineStage}
                    </text>
                    <text x={x + 176} y={y + 18} textAnchor="end" fill="#94a3b8" fontSize="10.5" fontFamily="monospace">
                      H{blk.height}/V{blk.view}
                    </text>
                    <text x={x + 12} y={y + 52} fill="#94a3b8" fontSize="10" fontFamily="monospace">
                      PROPOSER: {blk.proposerId}
                    </text>
                    <text x={x + 12} y={y + 74} fill="#f1f5f9" fontSize="10.5" fontFamily="monospace">
                      BLK: {blk.blockHash.slice(0, 14)}
                    </text>
                    <text x={x + 12} y={y + 96} fill="#cbd5e1" fontSize="10" fontFamily="monospace">
                      QC: {blk.qcHash.slice(0, 15)}
                    </text>
                    <text
                      x={x + 12}
                      y={y + 118}
                      fill={blk.finalized ? '#10b981' : '#ef4444'}
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="monospace"
                    >
                      {blk.finalized ? 'INSTANT FINALITY' : 'UNFINALIZED'}
                    </text>
                  </g>
                );
              })}
            </svg>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <span className="panel-title-dot gold" />
                {t.qcPhasesTitle}
              </h3>
              <span className="mono sub-meta">
                {round.metrics.hotStuffMessages} msgs · {round.metrics.finalityLatencyMs} ms
              </span>
            </div>

            <div className="phase-grid">
              {round.phases.map((qc, idx) => (
                <button
                  key={qc.phase}
                  type="button"
                  className={`phase-card phase-selectable ${activePhaseIndex === idx ? 'phase-active' : ''}`}
                  onClick={() => onActivePhaseChange(idx)}
                >
                  <div className="panel-header" style={{ marginBottom: '8px' }}>
                    <span className="mono" style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>
                      {idx + 1}. {qc.phase}
                    </span>
                    <span className={`badge ${qc.quorumMet ? 'badge-emerald' : 'badge-crimson'}`}>
                      {qc.quorumMet ? t.quorumMet : t.quorumFailed}
                    </span>
                  </div>
                  <div className="mono phase-meta-grid">
                    <div>{t.signersLabel}: <strong>{qc.signerCount}/{qc.requiredCount}</strong></div>
                    <div>Latency: <strong style={{ color: 'var(--gold)' }}>{qc.phaseLatencyMs} ms</strong></div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      {t.stakeLabel}: <strong style={{ color: 'var(--emerald)' }}>{qc.signedStake.toLocaleString('en-US')}</strong> / {qc.requiredStake.toLocaleString('en-US')}
                    </div>
                  </div>
                  <div className="bitmask-row" aria-label={`${qc.phase} signer bitmask`}>
                    {qc.signerBitmask.split('').map((bit, bIdx) => (
                      <span key={`${qc.phase}-b-${bIdx}`} className={`bit-cell ${bit === '1' ? 'on' : 'off'}`}>
                        {bit}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <span className="panel-title-dot indigo" />
                {t.eventLedgerTitle}
              </h3>
              <span className="badge badge-indigo">{round.events.length} EVENTS</span>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>t (ms)</th>
                    <th>Phase</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Digest</th>
                  </tr>
                </thead>
                <tbody>
                  {round.events.map((ev) => (
                    <tr key={`${ev.step}-${ev.phase}`}>
                      <td className="mono">{ev.step}</td>
                      <td className="mono">{ev.elapsedMs.toFixed(1)}</td>
                      <td><span className="badge badge-indigo">{ev.phase}</span></td>
                      <td className="mono">{ev.actorId}</td>
                      <td>{ev.action}</td>
                      <td className="mono sub-meta">{ev.digest.slice(0, 20)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 2: HotStuff O(n) vs PBFT O(n^2) Scaling + Hybrid Logical Clock (HLC) Lab */}
      {section === 'scaling_hlc' && (
        <div className="viewport-column">
          <div className="charts-grid">
            <LatencyScalingChart matrix={matrix} currentN={n} title={t.latencyChartTitle} />

            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <span className="panel-title-dot gold" />
                  {t.hlcLabTitle}
                </h3>
                <span className={`badge ${hlcProbe.ok ? 'badge-emerald' : 'badge-crimson'}`}>
                  {hlcProbe.ok ? t.hlcGuardSafe : t.hlcGuardRejected}
                </span>
              </div>

              <div className="control-group" style={{ marginBottom: '12px' }}>
                <label className="control-label-row" htmlFor="hlc-skew-range">
                  <span>{t.hlcSkewLabel}</span>
                  <span className="control-value" style={{ color: Math.abs(remoteSkewMs) > DEFAULT_HLC_MAX_DRIFT_MS ? '#fca5a5' : 'var(--gold)' }}>
                    {remoteSkewMs >= 0 ? `+${remoteSkewMs}` : remoteSkewMs} ms
                  </span>
                </label>
                <input
                  id="hlc-skew-range"
                  type="range"
                  min={-5000}
                  max={75000}
                  step={500}
                  value={remoteSkewMs}
                  onChange={(e) => setRemoteSkewMs(Number(e.target.value))}
                  className="range-slider"
                />
              </div>

              {hlcProbe.ok && hlcProbe.result ? (
                <div className="hlc-result-box mono">
                  <div>Merged HLC: <strong style={{ color: 'var(--emerald)' }}>{hlcProbe.result.compact}</strong></div>
                  <div>Branch: <strong style={{ color: 'var(--gold)' }}>{hlcProbe.result.branchTaken}</strong></div>
                  <div>Drift: <strong>{hlcProbe.result.driftMs} ms</strong> (limit 60,000 ms)</div>
                  <div>Causal Digest: <span style={{ color: '#93c5fd' }}>{hlcProbe.result.causalDigest}</span></div>
                  <div>Monotonic &gt; Local &amp; Remote: <strong style={{ color: 'var(--emerald)' }}>TRUE</strong></div>
                </div>
              ) : (
                <div className="hlc-result-box error mono">
                  <div>BYZANTINE CLOCK-SKEW DEFENSE TRIGGERED</div>
                  <div>{hlcProbe.error}</div>
                </div>
              )}

              <div className="table-scroll" style={{ marginTop: '12px' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Hop</th>
                      <th>Route</th>
                      <th>Merged HLC</th>
                      <th>Branch</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hlcTrace.map((st) => (
                      <tr key={st.hop}>
                        <td className="mono">#{st.hop}</td>
                        <td className="mono">{st.senderId} -&gt; {st.receiverId}</td>
                        <td className="mono">{st.result.compact}</td>
                        <td className="mono sub-meta">{st.result.branchTaken}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* SECTION 3: Equivocation Fraud Proofs, Correlated Slashing & Pacemaker */}
      {section === 'slashing' && (
        <div className="viewport-column">
          <div className="charts-grid">
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <span className="panel-title-dot crimson" />
                  {t.attackControlTitle}
                </h3>
                <span className="badge badge-crimson">5% - 33% SLASH</span>
              </div>
              <div className="control-group">
                <label htmlFor="attack-vector-select" className="control-label-row">{t.attackTypeLabel}</label>
                <select
                  id="attack-vector-select"
                  className="select-input"
                  value={attackType}
                  onChange={(e) => onAttackTypeChange(e.target.value as AttackType)}
                >
                  <option value="EQUIVOCATION">{t.attackEquivocation}</option>
                  <option value="SILENT_LEADER">{t.attackSilent}</option>
                  <option value="COMBINED">{t.attackCombined}</option>
                </select>
                <button type="button" className="btn btn-crimson" onClick={onExecuteAttack}>
                  {t.btnInjectEquivocation}
                </button>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <span className="panel-title-dot gold" />
                  {t.pacemakerSummaryTitle}
                </h3>
                <span className={`badge ${!round.pacemaker.triggered ? 'badge-emerald' : round.pacemaker.recovered ? 'badge-gold' : 'badge-crimson'}`}>
                  {!round.pacemaker.triggered ? 'NOMINAL' : round.pacemaker.recovered ? 'RECOVERED' : 'HALTED'}
                </span>
              </div>
              <p className="panel-hint" style={{ marginBottom: '10px' }}>
                {!round.pacemaker.triggered ? t.pacemakerIdle : round.pacemaker.recovered ? t.pacemakerRecovered : t.pacemakerHalted}
              </p>
              <div className="hlc-result-box mono">
                <div>View: <strong>V{round.pacemaker.originalView} -&gt; V{round.pacemaker.effectiveView}</strong></div>
                <div>Leader: <strong>{round.pacemaker.originalLeaderId} -&gt; {round.pacemaker.activeLeaderId}</strong></div>
                <div>Timeout: <strong style={{ color: 'var(--gold)' }}>{round.pacemaker.timeoutMs} ms</strong></div>
                <div>NEW_VIEW: <strong>{round.pacemaker.newViewVotesCount}/{round.pacemaker.requiredThreshold}</strong></div>
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <span className="panel-title-dot crimson" />
                {t.slashingCurveTitle}
              </h3>
              <span className="mono sub-meta">f = {f}</span>
            </div>
            <svg viewBox="0 0 760 190" className="svg-chart" role="img" aria-label={t.slashingCurveTitle}>
              {[5, 12, 19, 26, 33].map((pct) => {
                const y = 158 - (pct / 36) * 130;
                return (
                  <g key={`sg-${pct}`}>
                    <line x1="56" y1={y} x2="730" y2={y} stroke="rgba(148,163,184,0.12)" />
                    <text x="48" y={y + 4} textAnchor="end" fill="#64748b" fontSize="10" fontFamily="monospace">{pct}%</text>
                  </g>
                );
              })}
              <polyline
                fill="none"
                stroke="#ef4444"
                strokeWidth="2.4"
                points={slashCurvePoints
                  .map((pt, idx) => {
                    const x = 88 + (idx / Math.max(1, slashCurvePoints.length - 1)) * 612;
                    const y = 158 - (pt.pct / 36) * 130;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
              {slashCurvePoints.map((pt, idx) => {
                const x = 88 + (idx / Math.max(1, slashCurvePoints.length - 1)) * 612;
                const y = 158 - (pt.pct / 36) * 130;
                const isCur = pt.k === activeK;
                return (
                  <g key={`sp-${pt.k}`}>
                    <circle cx={x} cy={y} r={isCur ? 6.5 : 4.2} fill={isCur ? '#f5b841' : pt.k > f ? '#ef4444' : '#10b981'} />
                    <text x={x} y={y - 10} textAnchor="middle" fill={isCur ? '#f5b841' : '#cbd5e1'} fontSize="10" fontFamily="monospace">
                      {pt.pct}%
                    </text>
                    <text x={x} y="178" textAnchor="middle" fill={pt.k > f ? '#fca5a5' : '#94a3b8'} fontSize="10" fontFamily="monospace">
                      k={pt.k}
                    </text>
                  </g>
                );
              })}
            </svg>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <span className="panel-title-dot crimson" />
                {t.fraudProofsTitle}
              </h3>
              <span className="badge badge-crimson">{lastInjection?.fraudProofs.length ?? 0} PROOFS</span>
            </div>
            {!lastInjection || lastInjection.fraudProofs.length === 0 ? (
              <p className="empty-notice">{t.noFraudProofs}</p>
            ) : (
              <div className="viewport-column">
                {lastInjection.fraudProofs.map((proof) => (
                  <div key={proof.evidenceHash} className="phase-card">
                    <div className="panel-header" style={{ marginBottom: '6px' }}>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {proof.validatorId} — {proof.moniker} (H{proof.height}/V{proof.view}/{proof.phase})
                      </span>
                      <span className="badge badge-gold">
                        -{proof.slashPercent}% (-{proof.slashedStake.toLocaleString('en-US')} CHR)
                      </span>
                    </div>
                    <div className="fraud-grid">
                      <div className="vote-box">
                        <div className="vote-title emerald">{t.voteALabel}</div>
                        <div className="mono sub-meta">{proof.voteA.blockHash}</div>
                      </div>
                      <div className="vote-box conflict">
                        <div className="vote-title crimson">{t.voteBLabel}</div>
                        <div className="mono sub-meta">{proof.voteB.blockHash}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 4: Network Partition Phase Matrix & CometBFT / A4 PDF Export */}
      {section === 'partition_export' && (
        <div className="viewport-column">
          <section className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <span className="panel-title-dot" />
                {t.intersectionProofTitle}
              </h3>
              <span className="badge badge-emerald">
                OVERLAP &gt;= {matrix.invariantProof.honestOverlapLowerBound} HONEST
              </span>
            </div>
            <div className="proof-banner mono">{matrix.invariantProof.formula}</div>
          </section>

          <div className="charts-grid">
            <SafetyLivenessPhaseChart
              matrix={matrix}
              currentByzantineCount={round.protocolInvariant.byzantineCount}
              title={t.phaseChartTitle}
            />
            <LatencyScalingChart matrix={matrix} currentN={n} title={t.latencyChartTitle} />
          </div>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">
                  <span className="panel-title-dot indigo" />
                  {t.exporterTitle}
                </h3>
                <div className="mono sub-meta" style={{ marginTop: '4px' }}>
                  {t.checksumLabel}: {exportBundle.bundleChecksumSha256.slice(0, 32)}
                </div>
              </div>
              <div className="toolbar-cluster">
                <button type="button" className="btn btn-indigo" onClick={handleCopy}>
                  {copied ? t.btnCopied : t.btnCopyJson}
                </button>
                <button type="button" className="btn btn-primary" onClick={handleDownload}>
                  {t.btnDownloadJson}
                </button>
                <button type="button" className="btn btn-gold" onClick={() => window.print()}>
                  {t.btnPrintProof}
                </button>
              </div>
            </div>

            <div className="camera-group" style={{ marginBottom: '10px' }} role="group" aria-label="Export mode">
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

            <pre className="json-viewer scroll-contain">{formattedJson}</pre>
          </section>
        </div>
      )}
    </section>
  );
}
