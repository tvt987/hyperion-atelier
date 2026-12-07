import { startTransition, useDeferredValue, useMemo, useState } from 'react';
import { EURO_PARTICIPANTS, exportIso20022Bundle } from '../engine/sepaEngine';
import { buildDefaultIsoPayments } from '../engine/presets';
import type { ClearPaymentRequest } from '../engine/types';
import type { Dictionary } from '../i18n/translations';

interface IsoXmlExportTabProps {
  activePayment: ClearPaymentRequest;
  t: Dictionary;
}

function renderXmlLine(line: string, lineIdx: number) {
  if (line.trimStart().startsWith('<?xml')) {
    return (
      <div key={lineIdx}>
        <span className="xml-decl">{line}</span>
      </div>
    );
  }
  const match = /^(\s*)(<\/?[A-Za-z0-9:_-]+)([^>]*)(>)(.*?)(<\/[A-Za-z0-9:_-]+>)?$/.exec(line);
  if (!match) {
    return <div key={lineIdx}>{line}</div>;
  }
  const [, indent, openTag, attrs, openClose, innerVal, closeTag] = match;
  return (
    <div key={lineIdx}>
      <span>{indent}</span>
      <span className="xml-tag">{openTag}</span>
      {attrs && <span className="xml-attr">{attrs}</span>}
      <span className="xml-tag">{openClose}</span>
      {innerVal && <span className="xml-val">{innerVal}</span>}
      {closeTag && <span className="xml-tag">{closeTag}</span>}
    </div>
  );
}

export default function IsoXmlExportTab({ activePayment, t }: IsoXmlExportTabProps) {
  const [schemaMode, setSchemaMode] = useState<'pacs008' | 'camt053'>('pacs008');
  const [includeActive, setIncludeActive] = useState(true);
  const [copied, setCopied] = useState(false);

  const deferredPayment = useDeferredValue(activePayment);
  const deferredIncludeActive = useDeferredValue(includeActive);
  const deferredSchemaMode = useDeferredValue(schemaMode);

  const bundle = useMemo(() => {
    const basePayments = buildDefaultIsoPayments();
    const payments = deferredIncludeActive ? [deferredPayment, ...basePayments] : basePayments;
    const owner = EURO_PARTICIPANTS[0];
    return exportIso20022Bundle(
      owner.bic,
      owner.sampleIban,
      14_850_000.0,
      payments,
      'PACS008-TIPS-20261204-001',
      'CAMT053-ECB-20261204-001'
    );
  }, [deferredPayment, deferredIncludeActive]);

  const activeXml = deferredSchemaMode === 'pacs008' ? bundle.pacs008Xml : bundle.camt053Xml;
  const activeLines = useMemo(() => activeXml.split('\n'), [activeXml]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeXml);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([activeXml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = schemaMode === 'pacs008' ? `${bundle.pacs008MessageId}.xml` : `${bundle.camt053StatementId}.xml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="panel-card">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">{t.isoXml.title}</h2>
          <p className="panel-subtitle">{t.isoXml.subtitle}</p>
        </div>
        <div className="btn-group">
          <button type="button" className="btn" onClick={handleCopy}>
            {copied ? t.isoXml.btnCopied : t.isoXml.btnCopy}
          </button>
          <button type="button" className="btn btn-primary" onClick={handleDownload}>
            {t.isoXml.btnDownload}
          </button>
        </div>
      </div>

      <div className="control-strip">
        <div className="btn-group">
          <button
            type="button"
            className={`btn btn-chip ${schemaMode === 'pacs008' ? 'active' : ''}`}
            onClick={() => startTransition(() => setSchemaMode('pacs008'))}
          >
            {t.isoXml.schemaPacs}
          </button>
          <button
            type="button"
            className={`btn btn-chip ${schemaMode === 'camt053' ? 'active' : ''}`}
            onClick={() => startTransition(() => setSchemaMode('camt053'))}
          >
            {t.isoXml.schemaCamt}
          </button>
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={includeActive}
            onChange={(e) => {
              const checked = e.target.checked;
              startTransition(() => setIncludeActive(checked));
            }}
          />
          <span>{t.isoXml.includeCurrentPayment}</span>
        </label>
      </div>

      <div className="meta-grid">
        <div className="mini-stat">
          <div className="mini-stat-label">{t.isoXml.metaMsgId}</div>
          <div className="mini-stat-val mono" style={{ fontSize: '0.84rem' }}>
            {schemaMode === 'pacs008' ? bundle.pacs008MessageId : bundle.camt053StatementId}
          </div>
        </div>
        <div className="mini-stat">
          <div className="mini-stat-label">{t.isoXml.metaCtrlSum}</div>
          <div className="mini-stat-val mono" style={{ fontSize: '0.96rem', color: '#1E3A8A' }}>
            EUR {bundle.controlSumEur.toLocaleString('en-US', { minimumFractionDigits: 2 })} ({bundle.transactionCount} TX)
          </div>
        </div>
        <div className="mini-stat">
          <div className="mini-stat-label">{t.isoXml.metaClosing}</div>
          <div className="mini-stat-val mono" style={{ fontSize: '0.96rem', color: '#047857' }}>
            EUR {bundle.closingBalanceEur.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      <div className="xml-viewer" role="region" aria-label={schemaMode === 'pacs008' ? t.isoXml.schemaPacs : t.isoXml.schemaCamt}>
        {activeLines.map((line, idx) => renderXmlLine(line, idx))}
      </div>

      <div style={{ marginTop: 14 }}>
        <div className="mini-stat-label">{t.isoXml.complianceChecksTitle}</div>
        <div className="checklist-grid">
          <div className="check-pill"><span className="check-dot" />{t.isoXml.checkInst}</div>
          <div className="check-pill"><span className="check-dot" />{t.isoXml.checkSlev}</div>
          <div className="check-pill"><span className="check-dot" />{t.isoXml.checkMod97}</div>
          <div className="check-pill"><span className="check-dot" />{t.isoXml.checkUtf8}</div>
        </div>
        <div className="mono" style={{ marginTop: 10, fontSize: '0.72rem', color: '#687282', wordBreak: 'break-all' }}>
          {t.isoXml.metaSchema}: {schemaMode === 'pacs008' ? bundle.pacs008Schema : bundle.camt053Schema} | {t.isoXml.metaSha256}: {bundle.pacs008Sha256}
        </div>
      </div>
    </div>
  );
}
