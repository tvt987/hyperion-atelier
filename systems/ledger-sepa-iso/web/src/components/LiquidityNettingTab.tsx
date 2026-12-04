import type { NettingBatchKey } from '../engine/presets';
import type { NetLiquidityResponse } from '../engine/types';
import type { Dictionary } from '../i18n/translations';
import LiquidityComparisonChart from './LiquidityComparisonChart';

interface LiquidityNettingTabProps {
  batchKey: NettingBatchKey;
  onSelectBatch: (batch: NettingBatchKey) => void;
  netting: NetLiquidityResponse;
  t: Dictionary;
}

function fmtEurM(val: number): string {
  return `EUR ${(val / 1_000_000).toFixed(2)}M`;
}

export default function LiquidityNettingTab({ batchKey, onSelectBatch, netting, t }: LiquidityNettingTabProps) {
  const roleLabel = (role: string) => {
    if (role === 'NET_PAYER') return t.netting.rolePayer;
    if (role === 'NET_RECEIVER') return t.netting.roleReceiver;
    return t.netting.roleBalanced;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel-card">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.netting.title}</h2>
            <p className="panel-subtitle">{t.netting.subtitle}</p>
          </div>
          <span className="pill-badge pill-emerald">
            {t.netting.zeroSumBadge}: {t.netting.zeroSumVerified}
          </span>
        </div>

        <div className="control-strip">
          <div className="btn-group">
            <span className="group-label">{t.netting.batchLabel}</span>
            <button
              type="button"
              className={`btn btn-chip ${batchKey === 'frankfurt_peak' ? 'active' : ''}`}
              onClick={() => onSelectBatch('frankfurt_peak')}
            >
              {t.netting.batchFrankfurt}
            </button>
            <button
              type="button"
              className={`btn btn-chip ${batchKey === 'eurozone_rush' ? 'active' : ''}`}
              onClick={() => onSelectBatch('eurozone_rush')}
            >
              {t.netting.batchEurozone}
            </button>
            <button
              type="button"
              className={`btn btn-chip ${batchKey === 'gridlock_ring' ? 'active' : ''}`}
              onClick={() => onSelectBatch('gridlock_ring')}
            >
              {t.netting.batchGridlock}
            </button>
          </div>
          <span className="pill-badge pill-gold">
            {netting.obligationCount} TXs | {netting.activeBankCount} BANKS | -{netting.multilateralSavingsPct.toFixed(1)}%
          </span>
        </div>

        <div className="grid-2-asym">
          <div>
            <h3 className="panel-title" style={{ fontSize: '0.96rem' }}>{t.netting.chartTitle}</h3>
            <p className="panel-subtitle" style={{ marginBottom: 10 }}>{t.netting.chartSubtitle}</p>
            <LiquidityComparisonChart netting={netting} t={t} />
          </div>

          <div>
            <h3 className="panel-title" style={{ fontSize: '0.96rem' }}>{t.netting.loopsTitle}</h3>
            <p className="panel-subtitle" style={{ marginBottom: 10 }}>{t.netting.loopsSubtitle}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {netting.eliminatedLoops.slice(0, 6).map((loop, idx) => (
                <div key={`${loop.bankCycle.join('-')}-${idx}`} className="mini-stat" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div className="mono" style={{ fontSize: '0.73rem', color: '#1E3A8A', fontWeight: 700 }}>
                    {loop.bankCycle.map((b) => b.slice(0, 4)).join(' -> ')}
                  </div>
                  <span className="pill-badge pill-emerald">
                    {fmtEurM(loop.eliminatedFlowEur)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="panel-card">
        <div className="panel-header">
          <h3 className="panel-title">{t.netting.tableTitle}</h3>
          <span className="pill-badge pill-blue">
            {t.netting.savedLabel}: {fmtEurM(netting.liquiditySavedVsGrossEur)}
          </span>
        </div>

        <div className="table-scroll">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>{t.netting.colBank}</th>
                <th>{t.netting.colCountry}</th>
                <th>{t.netting.colGrossOut}</th>
                <th>{t.netting.colGrossIn}</th>
                <th>{t.netting.colMultiNet}</th>
                <th>{t.netting.colLiqFreed}</th>
                <th>{t.netting.colRole}</th>
              </tr>
            </thead>
            <tbody>
              {netting.bankPositions.map((row) => (
                <tr key={row.bic}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{row.bankName}</div>
                    <div className="mono" style={{ fontSize: '0.72rem', color: '#687282' }}>{row.bic}</div>
                  </td>
                  <td className="mono">{row.countryCode}</td>
                  <td className="mono">{fmtEurM(row.grossOutflowEur)}</td>
                  <td className="mono">{fmtEurM(row.grossInflowEur)}</td>
                  <td
                    className="mono"
                    style={{
                      fontWeight: 700,
                      color: row.multilateralNetPositionEur < 0 ? '#BE123C' : row.multilateralNetPositionEur > 0 ? '#047857' : '#434B59'
                    }}
                  >
                    {row.multilateralNetPositionEur >= 0 ? '+' : '-'}{fmtEurM(Math.abs(row.multilateralNetPositionEur))}
                  </td>
                  <td className="mono" style={{ color: '#047857', fontWeight: 600 }}>
                    {fmtEurM(row.liquidityFreedEur)} ({row.liquiditySavingsPct.toFixed(0)}%)
                  </td>
                  <td>
                    <span
                      className={`pill-badge ${
                        row.settlementRole === 'NET_PAYER'
                          ? 'pill-crimson'
                          : row.settlementRole === 'NET_RECEIVER'
                          ? 'pill-emerald'
                          : 'pill-blue'
                      }`}
                    >
                      {roleLabel(row.settlementRole)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
