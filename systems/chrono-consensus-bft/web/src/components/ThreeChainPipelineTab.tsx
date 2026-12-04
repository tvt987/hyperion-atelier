import type { RoundExecutionResult } from '../engine/types';
import type { Translations } from '../i18n/translations';

interface ThreeChainPipelineTabProps {
  t: Translations;
  round: RoundExecutionResult;
}

function getStageStroke(stage: string): string {
  switch (stage) {
    case 'DECIDED':
      return '#10B981';
    case 'COMMITTED':
      return '#F59E0B';
    case 'PRE_COMMITTED':
      return '#6366F1';
    default:
      return '#EF4444';
  }
}

export default function ThreeChainPipelineTab({ t, round }: ThreeChainPipelineTabProps) {
  return (
    <div className="viewport-column">
      {/* 3-Chain Pipelined Block DAG SVG */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="panel-title-dot" />
            {t.threeChainTitle}
          </h2>
          <span className={`badge ${round.metrics.committed ? 'badge-emerald' : 'badge-crimson'}`}>
            {round.metrics.committed ? 'LOCKED & FINALIZED' : 'SAFENODE HALTED'}
          </span>
        </div>

        <svg
          viewBox="0 0 880 186"
          className="svg-chart"
          role="img"
          aria-label="HotStuff 3-Chain Block Lineage"
        >
          {round.threeChain.map((blk, idx) => {
            const x = 18 + idx * 218;
            const y = 26;
            const stroke = getStageStroke(blk.pipelineStage);
            return (
              <g key={`${blk.height}-${blk.view}`}>
                {idx > 0 && (
                  <g>
                    <line
                      x1={x - 30}
                      y1={y + 62}
                      x2={x}
                      y2={y + 62}
                      stroke={stroke}
                      strokeWidth="2.2"
                    />
                    <polygon
                      points={`${x},${y + 62} ${x - 8},${y + 57} ${x - 8},${y + 67}`}
                      fill={stroke}
                    />
                  </g>
                )}

                <rect
                  x={x}
                  y={y}
                  width="188"
                  height="132"
                  rx="8"
                  fill="#0D131F"
                  stroke={stroke}
                  strokeWidth="1.6"
                />
                <rect x={x} y={y} width="188" height="28" rx="8" fill={stroke} fillOpacity="0.16" />
                <text
                  x={x + 12}
                  y={y + 18}
                  fill={stroke}
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {blk.pipelineStage}
                </text>
                <text
                  x={x + 176}
                  y={y + 18}
                  textAnchor="end"
                  fill="#94A3B8"
                  fontSize="10.5"
                  fontFamily="monospace"
                >
                  H{blk.height} / V{blk.view}
                </text>

                <text x={x + 12} y={y + 52} fill="#94A3B8" fontSize="10" fontFamily="monospace">
                  PROPOSER: {blk.proposerId}
                </text>
                <text x={x + 12} y={y + 74} fill="#F1F5F9" fontSize="10.5" fontFamily="monospace">
                  BLK: {blk.blockHash.slice(0, 16)}..
                </text>
                <text x={x + 12} y={y + 96} fill="#CBD5E1" fontSize="10" fontFamily="monospace">
                  QC: {blk.qcHash.slice(0, 17)}..
                </text>
                <text
                  x={x + 12}
                  y={y + 118}
                  fill={blk.finalized ? '#10B981' : '#EF4444'}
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

      {/* 4 Quorum Certificate Phase Cards */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="panel-title-dot gold" />
            {t.qcPhasesTitle}
          </h2>
          <span className="mono" style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
            Total: {round.metrics.hotStuffMessages} msgs ({round.metrics.finalityLatencyMs} ms)
          </span>
        </div>

        <div className="phase-grid">
          {round.phases.map((qc) => (
            <div key={qc.phase} className="phase-card">
              <div className="panel-header" style={{ marginBottom: '8px' }}>
                <span className="mono" style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>
                  {qc.phase}
                </span>
                <span className={`badge ${qc.quorumMet ? 'badge-emerald' : 'badge-crimson'}`}>
                  {qc.quorumMet ? t.quorumMet : t.quorumFailed}
                </span>
              </div>

              <div
                className="mono"
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '6px',
                  fontSize: '11.5px',
                  color: 'var(--text-secondary)'
                }}
              >
                <div>
                  {t.signersLabel}:{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {qc.signerCount}/{qc.requiredCount} req
                  </strong>
                </div>
                <div>
                  Latency: <strong style={{ color: 'var(--gold)' }}>{qc.phaseLatencyMs} ms</strong>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  {t.stakeLabel}:{' '}
                  <strong style={{ color: 'var(--emerald)' }}>
                    {qc.signedStake.toLocaleString('en-US')}
                  </strong>{' '}
                  / {qc.requiredStake.toLocaleString('en-US')} CHR
                </div>
                <div
                  style={{
                    gridColumn: '1 / -1',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                  title={qc.blsAggregateSignature}
                >
                  {t.aggSigLabel}: <span style={{ color: '#a5b4fc' }}>{qc.blsAggregateSignature}</span>
                </div>
              </div>

              <div style={{ marginTop: '8px', fontSize: '10.5px', color: 'var(--text-muted)' }}>
                {t.bitmaskLabel}
              </div>
              <div className="bitmask-row" aria-label={`${qc.phase} signer bitmask`}>
                {qc.signerBitmask.split('').map((bit, idx) => (
                  <span key={`${qc.phase}-b-${idx}`} className={`bit-cell ${bit === '1' ? 'on' : 'off'}`}>
                    {bit}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Deterministic Consensus Audit Ledger */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="panel-title-dot indigo" />
            {t.eventLedgerTitle}
          </h2>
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
              {round.events.map((ev) => {
                const badgeClass =
                  ev.severity === 'SUCCESS'
                    ? 'badge-emerald'
                    : ev.severity === 'WARN'
                      ? 'badge-gold'
                      : ev.severity === 'CRITICAL'
                        ? 'badge-crimson'
                        : 'badge-indigo';
                return (
                  <tr key={`${ev.step}-${ev.phase}`}>
                    <td className="mono">{ev.step}</td>
                    <td className="mono">{ev.elapsedMs.toFixed(1)}</td>
                    <td>
                      <span className={`badge ${badgeClass}`}>{ev.phase}</span>
                    </td>
                    <td className="mono">{ev.actorId}</td>
                    <td>{ev.action}</td>
                    <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                      {ev.digest.length > 22 ? `${ev.digest.slice(0, 22)}...` : ev.digest}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
