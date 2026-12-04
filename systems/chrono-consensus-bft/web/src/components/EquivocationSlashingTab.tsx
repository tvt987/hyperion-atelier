import { computeCorrelatedSlashPercent } from '../engine/bftEngine';
import type {
  AttackType,
  ByzantineInjectionResult,
  RoundExecutionResult
} from '../engine/types';
import type { Translations } from '../i18n/translations';

interface EquivocationSlashingTabProps {
  t: Translations;
  round: RoundExecutionResult;
  lastInjection: ByzantineInjectionResult | null;
  attackType: AttackType;
  onAttackTypeChange: (attack: AttackType) => void;
  onExecuteAttack: () => void;
}

export default function EquivocationSlashingTab({
  t,
  round,
  lastInjection,
  attackType,
  onAttackTypeChange,
  onExecuteAttack
}: EquivocationSlashingTabProps) {
  const f = round.protocolInvariant.maxFaultsF;
  const maxK = Math.max(f + 2, 5);
  const curvePoints: Array<{ k: number; pct: number }> = [];
  for (let k = 1; k <= maxK; k++) {
    curvePoints.push({ k, pct: computeCorrelatedSlashPercent(k, f) });
  }

  const activeK = lastInjection?.fraudProofs.length ?? 0;

  return (
    <div className="viewport-column">
      {/* Attack Vector Selector + Pacemaker Summary */}
      <div className="charts-grid">
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <span className="panel-title-dot crimson" />
              {t.attackControlTitle}
            </h2>
            <span className="badge badge-crimson">5% - 33% SLASH</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <label htmlFor="attack-vector-select" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              {t.attackTypeLabel}
            </label>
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

            {lastInjection && (
              <div
                className="mono"
                style={{
                  background: 'var(--bg-well)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '7px',
                  padding: '10px',
                  fontSize: '11.5px',
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '6px'
                }}
              >
                <div>
                  Equivocators:{' '}
                  <strong style={{ color: 'var(--crimson)' }}>
                    {lastInjection.slashingSummary.totalEquivocators}
                  </strong>
                </div>
                <div>
                  Slash Rate:{' '}
                  <strong style={{ color: 'var(--gold)' }}>
                    {lastInjection.slashingSummary.correlatedSlashPercent}%
                  </strong>
                </div>
                <div>
                  Burned:{' '}
                  <strong style={{ color: 'var(--crimson)' }}>
                    {lastInjection.slashingSummary.totalBurnedStake.toLocaleString('en-US')} CHR
                  </strong>
                </div>
                <div>
                  Safety:{' '}
                  <strong
                    style={{
                      color: lastInjection.slashingSummary.safetyPreserved
                        ? 'var(--emerald)'
                        : 'var(--crimson)'
                    }}
                  >
                    {lastInjection.slashingSummary.safetyPreserved ? 'PRESERVED' : 'FORK RISK'}
                  </strong>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <span className="panel-title-dot gold" />
              {t.pacemakerSummaryTitle}
            </h2>
            <span
              className={`badge ${
                !round.pacemaker.triggered
                  ? 'badge-emerald'
                  : round.pacemaker.recovered
                    ? 'badge-gold'
                    : 'badge-crimson'
              }`}
            >
              {!round.pacemaker.triggered
                ? 'NOMINAL'
                : round.pacemaker.recovered
                  ? 'RECOVERED'
                  : 'HALTED'}
            </span>
          </div>

          <p style={{ margin: '0 0 10px', fontSize: '12px', color: 'var(--text-secondary)' }}>
            {!round.pacemaker.triggered
              ? t.pacemakerIdle
              : round.pacemaker.recovered
                ? t.pacemakerRecovered
                : t.pacemakerHalted}
          </p>

          <div
            className="mono"
            style={{
              background: 'var(--bg-well)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '7px',
              padding: '10px',
              fontSize: '11.5px',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '7px'
            }}
          >
            <div>
              View:{' '}
              <strong>
                V{round.pacemaker.originalView} -&gt; V{round.pacemaker.effectiveView}
              </strong>
            </div>
            <div>
              Timeout: <strong style={{ color: 'var(--gold)' }}>{round.pacemaker.timeoutMs} ms</strong>
            </div>
            <div>
              Leader:{' '}
              <strong>
                {round.pacemaker.originalLeaderId} -&gt; {round.pacemaker.activeLeaderId}
              </strong>
            </div>
            <div>
              NEW_VIEW:{' '}
              <strong>
                {round.pacemaker.newViewVotesCount}/{round.pacemaker.requiredThreshold}
              </strong>
            </div>
            <div style={{ gridColumn: '1 / -1', color: '#a5b4fc', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              TC: {round.pacemaker.timeoutCertificateHash || 'DORMANT (No view-change required)'}
            </div>
          </div>
        </section>
      </div>

      {/* Correlated Slashing Curve SVG */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="panel-title-dot crimson" />
            {t.slashingCurveTitle}
          </h2>
          <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
            Epoch threshold f = {f}
          </span>
        </div>

        <svg
          viewBox="0 0 760 200"
          className="svg-chart"
          role="img"
          aria-label="Correlated slashing penalty curve from 5 percent to 33 percent"
        >
          {[5, 12, 19, 26, 33].map((pct) => {
            const y = 165 - ((pct - 0) / 36) * 135;
            return (
              <g key={`grid-${pct}`}>
                <line x1="60" y1={y} x2="730" y2={y} stroke="rgba(148,163,184,0.12)" />
                <text x="52" y={y + 4} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="monospace">
                  {pct}%
                </text>
              </g>
            );
          })}

          <polyline
            fill="none"
            stroke="#EF4444"
            strokeWidth="2.5"
            points={curvePoints
              .map((pt, idx) => {
                const x = 90 + (idx / Math.max(1, curvePoints.length - 1)) * 610;
                const y = 165 - (pt.pct / 36) * 135;
                return `${x},${y}`;
              })
              .join(' ')}
          />

          {curvePoints.map((pt, idx) => {
            const x = 90 + (idx / Math.max(1, curvePoints.length - 1)) * 610;
            const y = 165 - (pt.pct / 36) * 135;
            const isCurrent = pt.k === activeK;
            const beyondF = pt.k > f;
            return (
              <g key={`slash-pt-${pt.k}`}>
                <circle
                  cx={x}
                  cy={y}
                  r={isCurrent ? 7 : 4.5}
                  fill={isCurrent ? '#F59E0B' : beyondF ? '#EF4444' : '#10B981'}
                  stroke="#0B0F17"
                  strokeWidth="2"
                />
                <text
                  x={x}
                  y={y - 11}
                  textAnchor="middle"
                  fill={isCurrent ? '#F59E0B' : '#CBD5E1'}
                  fontSize="10"
                  fontFamily="monospace"
                  fontWeight={isCurrent ? '700' : '500'}
                >
                  {pt.pct}%
                </text>
                <text
                  x={x}
                  y="186"
                  textAnchor="middle"
                  fill={beyondF ? '#FCA5A5' : '#94A3B8'}
                  fontSize="10"
                  fontFamily="monospace"
                >
                  k={pt.k}
                  {pt.k === f ? ' (f)' : pt.k === f + 1 ? ' (>f)' : ''}
                </text>
              </g>
            );
          })}
        </svg>
      </section>

      {/* Fraud Proofs Side-by-Side Inspector */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="panel-title-dot crimson" />
            {t.fraudProofsTitle}
          </h2>
          <span className="badge badge-crimson">
            {lastInjection?.fraudProofs.length ?? 0} PROOFS
          </span>
        </div>

        {!lastInjection || lastInjection.fraudProofs.length === 0 ? (
          <p
            style={{
              margin: 0,
              padding: '14px',
              borderRadius: '8px',
              background: 'var(--bg-well)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
              fontSize: '12.5px'
            }}
          >
            {t.noFraudProofs}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {lastInjection.fraudProofs.map((proof) => (
              <div key={proof.evidenceHash} className="phase-card">
                <div className="panel-header" style={{ marginBottom: '6px' }}>
                  <div className="mono" style={{ fontSize: '12.5px', fontWeight: 700 }}>
                    {proof.validatorId} — {proof.moniker}{' '}
                    <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                      (H{proof.height} / V{proof.view} / {proof.phase})
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <span className="badge badge-crimson">{t.verifiedConflict}</span>
                    <span className="badge badge-gold">
                      -{proof.slashPercent}% (-{proof.slashedStake.toLocaleString('en-US')} CHR)
                    </span>
                  </div>
                </div>

                <div className="mono" style={{ fontSize: '11px', color: '#a5b4fc' }}>
                  Evidence: {proof.evidenceHash} | PubKey: {proof.blsPublicKey.slice(0, 26)}...
                </div>

                <div className="fraud-grid">
                  <div className="vote-box">
                    <div style={{ fontSize: '11px', color: 'var(--emerald)', fontWeight: 700, marginBottom: '5px' }}>
                      {t.voteALabel}
                    </div>
                    <div className="mono" style={{ fontSize: '11px', color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                      Hash: {proof.voteA.blockHash}
                    </div>
                    <div className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '3px' }}>
                      Sig: {proof.voteA.partialSignature}
                    </div>
                  </div>

                  <div className="vote-box conflict">
                    <div style={{ fontSize: '11px', color: 'var(--crimson)', fontWeight: 700, marginBottom: '5px' }}>
                      {t.voteBLabel}
                    </div>
                    <div className="mono" style={{ fontSize: '11px', color: '#fca5a5', wordBreak: 'break-all' }}>
                      Hash: {proof.voteB.blockHash}
                    </div>
                    <div className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '3px' }}>
                      Sig: {proof.voteB.partialSignature}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Validator Stake & Quarantine Ledger */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="panel-title-dot" />
            {t.validatorLedgerTitle}
          </h2>
          <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
            Total Active: {round.protocolInvariant.totalActiveStake.toLocaleString('en-US')} CHR
          </span>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Moniker</th>
                <th>Status</th>
                <th>Initial Stake</th>
                <th>Slash %</th>
                <th>Burned</th>
                <th>Current Stake</th>
                <th>BLS Key</th>
              </tr>
            </thead>
            <tbody>
              {round.validators.map((v) => (
                <tr key={v.validatorId}>
                  <td className="mono" style={{ fontWeight: 700 }}>
                    {v.validatorId}
                  </td>
                  <td>{v.moniker}</td>
                  <td>
                    <span
                      className={`badge ${
                        v.status === 'LEADER'
                          ? 'badge-gold'
                          : v.status === 'HONEST'
                            ? 'badge-emerald'
                            : v.status === 'SILENT'
                              ? 'badge-indigo'
                              : 'badge-crimson'
                      }`}
                    >
                      {v.status}
                    </span>
                  </td>
                  <td className="mono">{v.initialStake.toLocaleString('en-US')}</td>
                  <td className="mono" style={{ color: v.slashPercent > 0 ? 'var(--crimson)' : 'var(--text-muted)' }}>
                    {v.slashPercent.toFixed(1)}%
                  </td>
                  <td className="mono" style={{ color: v.slashedAmount > 0 ? 'var(--crimson)' : 'var(--text-muted)' }}>
                    {v.slashedAmount > 0 ? `-${v.slashedAmount.toLocaleString('en-US')}` : '0'}
                  </td>
                  <td className="mono" style={{ fontWeight: 600 }}>
                    {v.currentStake.toLocaleString('en-US')}
                  </td>
                  <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                    {v.blsPublicKey.slice(0, 18)}...
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
