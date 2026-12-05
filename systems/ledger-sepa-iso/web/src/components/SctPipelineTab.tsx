import { EURO_PARTICIPANTS, generateValidIban } from '../engine/sepaEngine';
import type { ClearPaymentRequest, ClearPaymentResponse } from '../engine/types';
import type { Dictionary } from '../i18n/translations';
import LatencyWaterfallChart from './LatencyWaterfallChart';

interface SctPipelineTabProps {
  form: ClearPaymentRequest;
  onChangeForm: (next: ClearPaymentRequest) => void;
  result: ClearPaymentResponse;
  onExecute: () => void;
  t: Dictionary;
}

const TIER1_BANKS = EURO_PARTICIPANTS.filter((b) => !b.isShellEntity);

export default function SctPipelineTab({ form, onChangeForm, result, onExecute, t }: SctPipelineTabProps) {
  const handleSelectDebtorBank = (bic: string) => {
    const bank = EURO_PARTICIPANTS.find((b) => b.bic === bic);
    if (!bank) return;
    onChangeForm({ ...form, debtorBic: bank.bic, debtorIban: bank.sampleIban });
  };

  const handleSelectCreditorBank = (bic: string) => {
    const bank = EURO_PARTICIPANTS.find((b) => b.bic === bic);
    if (!bank) return;
    onChangeForm({ ...form, creditorBic: bank.bic, creditorIban: bank.sampleIban });
  };

  const handleGenerateValidPair = () => {
    const seedA = String(Math.floor(1000000000 + Math.random() * 8999999999));
    const seedB = String(Math.floor(1000000000 + Math.random() * 8999999999));
    const db = EURO_PARTICIPANTS.find((b) => b.bic === form.debtorBic) ?? TIER1_BANKS[0];
    const cr = EURO_PARTICIPANTS.find((b) => b.bic === form.creditorBic) ?? TIER1_BANKS[2];
    onChangeForm({
      ...form,
      debtorName: 'Siemens Mobility GmbH',
      creditorName: 'Airbus Operations SAS',
      debtorIban: generateValidIban(db.countryCode, db.bankCode, seedA),
      creditorIban: generateValidIban(cr.countryCode, cr.bankCode, seedB),
      amountEur: 48_250.0,
      currency: 'EUR',
      enforceSctInstLimit: true
    });
  };

  const handleCorruptIban = () => {
    const clean = form.debtorIban.replace(/\s+/g, '');
    const badCheck = clean.slice(2, 4) === '00' ? '99' : '00';
    onChangeForm({
      ...form,
      debtorIban: `${clean.slice(0, 2)}${badCheck}${clean.slice(4)}`
    });
  };

  const handleSanctionsInject = () => {
    onChangeForm({
      ...form,
      creditorName: 'Vektr Ofshore Holding',
      debtorIban: TIER1_BANKS[0].sampleIban,
      debtorBic: TIER1_BANKS[0].bic,
      creditorIban: EURO_PARTICIPANTS[10].sampleIban,
      creditorBic: EURO_PARTICIPANTS[10].bic,
      amountEur: 34_800.0
    });
  };

  const handleOverLimitInject = () => {
    onChangeForm({
      ...form,
      debtorName: 'Siemens Mobility GmbH',
      creditorName: 'Airbus Operations SAS',
      debtorIban: TIER1_BANKS[0].sampleIban,
      debtorBic: TIER1_BANKS[0].bic,
      creditorIban: TIER1_BANKS[2].sampleIban,
      creditorBic: TIER1_BANKS[2].bic,
      amountEur: 100_001.0,
      networkLoadFactor: 1.0,
      enforceSctInstLimit: true
    });
  };

  const handleTimeoutInject = () => {
    onChangeForm({
      ...form,
      debtorName: 'Siemens Mobility GmbH',
      creditorName: 'Airbus Operations SAS',
      debtorIban: TIER1_BANKS[0].sampleIban,
      debtorBic: TIER1_BANKS[0].bic,
      creditorIban: TIER1_BANKS[2].sampleIban,
      creditorBic: TIER1_BANKS[2].bic,
      amountEur: 42_000.0,
      networkLoadFactor: 14.5,
      enforceSctInstLimit: true
    });
  };

  const isSettled = result.pacs002Status === 'ACSC';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="panel-card">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.pipeline.title}</h2>
            <p className="panel-subtitle">{t.pipeline.subtitle}</p>
          </div>
          <div className="btn-group">
            <button type="button" className="btn" onClick={handleGenerateValidPair}>{t.pipeline.btnGenValid}</button>
            <button type="button" className="btn" onClick={handleCorruptIban}>{t.pipeline.btnCorruptIban}</button>
            <button type="button" className="btn" onClick={handleSanctionsInject}>{t.pipeline.btnSanctionsTest}</button>
            <button type="button" className="btn" onClick={handleOverLimitInject}>{t.pipeline.btnOverLimit}</button>
            <button type="button" className="btn" onClick={handleTimeoutInject}>{t.console.trigTm01}</button>
          </div>
        </div>

        <div className="grid-2-eq">
          <div className="form-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="debtor-bank">{t.pipeline.debtorBank}</label>
              <select
                id="debtor-bank"
                className="field-select"
                value={form.debtorBic}
                onChange={(e) => handleSelectDebtorBank(e.target.value)}
              >
                {EURO_PARTICIPANTS.map((b) => (
                  <option key={b.bic} value={b.bic}>{b.bic} — {b.name} ({b.city})</option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="creditor-bank">{t.pipeline.creditorBank}</label>
              <select
                id="creditor-bank"
                className="field-select"
                value={form.creditorBic}
                onChange={(e) => handleSelectCreditorBank(e.target.value)}
              >
                {EURO_PARTICIPANTS.map((b) => (
                  <option key={b.bic} value={b.bic}>{b.bic} — {b.name} ({b.city})</option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="debtor-name">{t.pipeline.debtorName}</label>
              <input
                id="debtor-name"
                className="field-input"
                value={form.debtorName}
                onChange={(e) => onChangeForm({ ...form, debtorName: e.target.value })}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="creditor-name">{t.pipeline.creditorName}</label>
              <input
                id="creditor-name"
                className="field-input"
                value={form.creditorName}
                onChange={(e) => onChangeForm({ ...form, creditorName: e.target.value })}
              />
            </div>

            <div className="field-group full">
              <label className="field-label" htmlFor="debtor-iban">{t.pipeline.debtorIban}</label>
              <input
                id="debtor-iban"
                className="field-input mono"
                value={form.debtorIban}
                onChange={(e) => onChangeForm({ ...form, debtorIban: e.target.value })}
              />
            </div>

            <div className="field-group full">
              <label className="field-label" htmlFor="creditor-iban">{t.pipeline.creditorIban}</label>
              <input
                id="creditor-iban"
                className="field-input mono"
                value={form.creditorIban}
                onChange={(e) => onChangeForm({ ...form, creditorIban: e.target.value })}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="amount-eur">{t.pipeline.amountEur}</label>
              <input
                id="amount-eur"
                type="number"
                step="0.01"
                className="field-input mono"
                value={form.amountEur}
                onChange={(e) => onChangeForm({ ...form, amountEur: Number(e.target.value) || 0 })}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="load-factor">
                {t.pipeline.networkLoad}: {(form.networkLoadFactor ?? 1).toFixed(1)}x
              </label>
              <input
                id="load-factor"
                type="range"
                min="0.6"
                max="15.0"
                step="0.5"
                value={form.networkLoadFactor ?? 1.0}
                onChange={(e) => onChangeForm({ ...form, networkLoadFactor: Number(e.target.value) })}
              />
            </div>

            <div className="field-group full">
              <label className="field-label" htmlFor="remittance-info">{t.pipeline.remittance}</label>
              <input
                id="remittance-info"
                className="field-input"
                value={form.remittanceInfo ?? ''}
                onChange={(e) => onChangeForm({ ...form, remittanceInfo: e.target.value })}
              />
            </div>

            <div className="field-group full" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={form.enforceSctInstLimit ?? true}
                  onChange={(e) => onChangeForm({ ...form, enforceSctInstLimit: e.target.checked })}
                />
                <span>{t.pipeline.enforceLimit}</span>
              </label>
              <button type="button" className="btn btn-primary" onClick={onExecute}>
                {t.pipeline.btnClear}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className={`alert-box ${isSettled ? 'alert-emerald' : 'alert-crimson'}`} style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <strong>{t.pipeline.receiptTitle}</strong>
                <span className={`pill-badge ${isSettled ? 'pill-emerald' : 'pill-crimson'}`}>
                  {result.pacs002Status}{result.isoReasonCode ? ` (${result.isoReasonCode})` : ' — SETTLED'}
                </span>
              </div>
              <div className="aml-stat-grid" style={{ marginTop: 10, marginBottom: 6 }}>
                <div className="mini-stat">
                  <div className="mini-stat-label">{t.pipeline.totalLatency}</div>
                  <div className="mini-stat-val mono">{result.totalLatencyMs.toFixed(1)} ms</div>
                </div>
                <div className="mini-stat">
                  <div className="mini-stat-label">{t.pipeline.amlInline}</div>
                  <div className="mini-stat-val mono">{result.inlineAmlScore.toFixed(1)} / {result.amlTier}</div>
                </div>
              </div>
              <div className="mono" style={{ fontSize: '0.73rem', opacity: 0.9 }}>
                MsgId: {result.messageId} | TxId: {result.transactionId}
              </div>
              {result.isoReasonDescription && (
                <div style={{ marginTop: 6, fontWeight: 600 }}>{result.isoReasonDescription}</div>
              )}
            </div>

            <div className="mini-stat" style={{ background: '#FAF9F6' }}>
              <div className="mini-stat-label" style={{ marginBottom: 8 }}>{t.pipeline.ibanCheckTitle}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.78rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="mono"><strong>DBTR:</strong> {result.debtorIbanCheck.formattedIban || '(empty)'}</span>
                  <span className={`pill-badge ${result.debtorIbanCheck.isValid ? 'pill-emerald' : 'pill-crimson'}`}>
                    {result.debtorIbanCheck.isValid ? t.pipeline.validTag : `${t.pipeline.invalidTag} (rem=${result.debtorIbanCheck.mod97Remainder})`}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="mono"><strong>CDTR:</strong> {result.creditorIbanCheck.formattedIban || '(empty)'}</span>
                  <span className={`pill-badge ${result.creditorIbanCheck.isValid ? 'pill-emerald' : 'pill-crimson'}`}>
                    {result.creditorIbanCheck.isValid ? t.pipeline.validTag : `${t.pipeline.invalidTag} (rem=${result.creditorIbanCheck.mod97Remainder})`}
                  </span>
                </div>
                <div className="mono" style={{ fontSize: '0.74rem', color: '#434B59' }}>
                  BIC: {result.debtorBicCheck.normalizedBic} ({result.debtorBicCheck.isValid ? 'ISO-9362 OK' : 'RC01'}) {'->'}{' '}
                  {result.creditorBicCheck.normalizedBic} ({result.creditorBicCheck.isValid ? 'ISO-9362 OK' : 'RC01'})
                </div>
              </div>
            </div>

            <div>
              <h3 className="panel-title" style={{ fontSize: '0.96rem' }}>{t.pipeline.waterfallTitle}</h3>
              <p className="panel-subtitle" style={{ marginBottom: 10 }}>{t.pipeline.waterfallSubtitle}</p>
              <LatencyWaterfallChart result={result} t={t} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
