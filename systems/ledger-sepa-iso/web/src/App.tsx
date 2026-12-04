import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  EURO_PARTICIPANTS,
  clearPayment,
  screenAmlGraph,
  solveMultilateralNetting
} from './engine/sepaEngine';
import { buildNettingBatch, buildScenarioTransfers, type NettingBatchKey } from './engine/presets';
import type { CameraPreset, ClearPaymentRequest, Lang, ScenarioPreset, TabKey } from './engine/types';
import { TRANSLATIONS } from './i18n/translations';

const Hub3DTab = lazy(() => import('./components/Hub3DTab'));
const SctPipelineTab = lazy(() => import('./components/SctPipelineTab'));
const LiquidityNettingTab = lazy(() => import('./components/LiquidityNettingTab'));
const IsoXmlExportTab = lazy(() => import('./components/IsoXmlExportTab'));

const TAB_ORDER: readonly TabKey[] = ['hub3d', 'pipeline', 'netting', 'isoXml'];

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [activeTab, setActiveTab] = useState<TabKey>('hub3d');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('NETWORK');
  const [isPlaying, setIsPlaying] = useState(true);
  const [resetCameraToken, setResetCameraToken] = useState(0);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [scenario, setScenario] = useState<ScenarioPreset>('layering_ring');
  const [autoQuarantine, setAutoQuarantine] = useState(true);
  const [batchKey, setBatchKey] = useState<NettingBatchKey>('frankfurt_peak');

  const [paymentForm, setPaymentForm] = useState<ClearPaymentRequest>({
    messageId: 'MSG-SCT-20261204-001',
    endToEndId: 'E2E-DEUT-BNPA-001',
    debtorName: 'Siemens Mobility GmbH',
    debtorIban: EURO_PARTICIPANTS[0].sampleIban,
    debtorBic: EURO_PARTICIPANTS[0].bic,
    creditorName: 'Airbus Operations SAS',
    creditorIban: EURO_PARTICIPANTS[2].sampleIban,
    creditorBic: EURO_PARTICIPANTS[2].bic,
    amountEur: 64_500.0,
    currency: 'EUR',
    remittanceInfo: 'INV-2026-4410 Euro High-Speed Traction Modules',
    networkLoadFactor: 1.0,
    enforceSctInstLimit: true
  });

  const [execNonce, setExecNonce] = useState(0);

  const t = TRANSLATIONS[lang];

  const transfers = useMemo(() => buildScenarioTransfers(scenario), [scenario]);
  const amlResult = useMemo(
    () => screenAmlGraph(transfers, 0.80, 10000.0, autoQuarantine),
    [transfers, autoQuarantine]
  );

  const clearResult = useMemo(() => {
    void execNonce;
    return clearPayment(paymentForm);
  }, [paymentForm, execNonce]);

  const nettingResult = useMemo(
    () => solveMultilateralNetting(buildNettingBatch(batchKey)),
    [batchKey]
  );

  const totalScenarioVolumeEur = useMemo(
    () => transfers.reduce((s, e) => s + e.amountEur, 0),
    [transfers]
  );

  const quarantinedTxSet = useMemo(() => new Set(amlResult.quarantinedTxIds), [amlResult]);

  const handleResetCamera = useCallback(() => {
    setCameraPreset('NETWORK');
    setResetCameraToken((n) => n + 1);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable))
      ) {
        return;
      }

      if (e.key === 'Escape') {
        setShowShortcuts(false);
        return;
      }
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const idx = Number(e.key) - 1;
        setActiveTab(TAB_ORDER[idx]);
        return;
      }
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        setIsPlaying((v) => !v);
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        handleResetCamera();
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        setLang((prev) => (prev === 'en' ? 'vi' : 'en'));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetCamera]);

  const handleScenarioClick = (next: ScenarioPreset) => {
    setScenario(next);
    if (next === 'layering_ring' || next === 'smurfing_burst') {
      setCameraPreset('AML_RING');
    } else if (next === 'normal') {
      setCameraPreset('NETWORK');
    }
  };

  return (
    <div className="sepa-shell">
      <header className="sepa-topbar">
        <div className="sepa-topbar-inner">
          <div className="brand-block">
            <div className="brand-emblem" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="8.5" stroke="#FAF9F6" strokeWidth="1.6" />
                <circle cx="12" cy="12" r="3" fill="#FDE68A" />
                <path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22" stroke="#6EE7B7" strokeWidth="1.6" />
              </svg>
            </div>
            <div className="brand-copy">
              <div className="brand-title-row">
                <h1 className="brand-title">{t.brandTitle}</h1>
                <span className="pill-badge pill-blue">{t.badgeScheme}</span>
              </div>
              <p className="brand-subtitle">{t.brandSubtitle}</p>
            </div>
          </div>

          <div className="topbar-controls">
            <span className="pill-badge pill-emerald">
              <span className="status-dot" />
              {t.badgeLive}
            </span>
            <button
              type="button"
              className={`shortcut-trigger ${showShortcuts ? 'active' : ''}`}
              onClick={() => setShowShortcuts((v) => !v)}
              aria-expanded={showShortcuts}
              aria-label={t.shortcuts.title}
              title={`${t.shortcuts.title} (?)`}
            >
              <kbd>?</kbd>
              <span>{t.shortcuts.buttonLabel}</span>
            </button>
            <div className="lang-toggle" role="group" aria-label="Language switcher">
              <button
                type="button"
                className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
                onClick={() => setLang('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={`lang-btn ${lang === 'vi' ? 'active' : ''}`}
                onClick={() => setLang('vi')}
              >
                VI
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="sepa-main">
        <section className="kpi-grid" aria-label="Key Clearing Metrics">
          <div className="kpi-card">
            <div className="kpi-label">{t.kpi.e2eLatency}</div>
            <div className={`kpi-value ${clearResult.meetsTargetSla ? 'val-blue' : 'val-crimson'}`}>
              {clearResult.totalLatencyMs.toFixed(0)} ms
            </div>
            <div className="kpi-sub">{t.kpi.targetSlaSub}</div>
          </div>

          <div className="kpi-card accent-emerald">
            <div className="kpi-label">{t.kpi.liquiditySaved}</div>
            <div className="kpi-value val-emerald">
              {nettingResult.multilateralSavingsPct.toFixed(1)}%
            </div>
            <div className="kpi-sub">
              {t.kpi.nettingSub} (EUR {(nettingResult.liquiditySavedVsGrossEur / 1_000_000).toFixed(1)}M)
            </div>
          </div>

          <div className={`kpi-card ${amlResult.quarantinedTxIds.length > 0 ? 'accent-crimson' : 'accent-emerald'}`}>
            <div className="kpi-label">{t.kpi.amlQuarantine}</div>
            <div className={`kpi-value ${amlResult.quarantinedTxIds.length > 0 ? 'val-crimson' : 'val-emerald'}`}>
              {amlResult.quarantinedTxIds.length} TX / {amlResult.compositeRiskScore.toFixed(0)}
            </div>
            <div className="kpi-sub">{t.kpi.amlSub} ({amlResult.riskTier})</div>
          </div>

          <div className="kpi-card accent-gold">
            <div className="kpi-label">{t.kpi.settledVolume}</div>
            <div className="kpi-value val-gold">
              EUR {(totalScenarioVolumeEur / 1_000).toFixed(1)}k
            </div>
            <div className="kpi-sub">{t.kpi.volumeSub} ({transfers.length} TXs)</div>
          </div>
        </section>

        <nav className="tab-nav" role="tablist" aria-label="Workbench Views">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'hub3d'}
            className={`tab-btn ${activeTab === 'hub3d' ? 'active' : ''}`}
            onClick={() => setActiveTab('hub3d')}
          >
            {t.tabs.hub3d}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pipeline'}
            className={`tab-btn ${activeTab === 'pipeline' ? 'active' : ''}`}
            onClick={() => setActiveTab('pipeline')}
          >
            {t.tabs.pipeline}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'netting'}
            className={`tab-btn ${activeTab === 'netting' ? 'active' : ''}`}
            onClick={() => setActiveTab('netting')}
          >
            {t.tabs.netting}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'isoXml'}
            className={`tab-btn ${activeTab === 'isoXml' ? 'active' : ''}`}
            onClick={() => setActiveTab('isoXml')}
          >
            {t.tabs.isoXml}
          </button>
        </nav>

        {activeTab === 'hub3d' && (
          <Suspense fallback={<div className="loading-box">Loading Frankfurt 3D Clearing &amp; AML Topology...</div>}>
            <Hub3DTab
              transfers={transfers}
              amlResult={amlResult}
              cameraPreset={cameraPreset}
              onSelectCamera={setCameraPreset}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((v) => !v)}
              resetCameraToken={resetCameraToken}
              onResetCamera={handleResetCamera}
              scenario={scenario}
              onSelectScenario={handleScenarioClick}
              autoQuarantine={autoQuarantine}
              onToggleQuarantine={() => setAutoQuarantine((v) => !v)}
              quarantinedTxSet={quarantinedTxSet}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === 'pipeline' && (
          <Suspense fallback={<div className="loading-box">Loading SCT Inst Pipeline...</div>}>
            <SctPipelineTab
              form={paymentForm}
              onChangeForm={setPaymentForm}
              result={clearResult}
              onExecute={() => setExecNonce((n) => n + 1)}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === 'netting' && (
          <Suspense fallback={<div className="loading-box">Loading TARGET2/TIPS Liquidity Netting Solver...</div>}>
            <LiquidityNettingTab
              batchKey={batchKey}
              onSelectBatch={setBatchKey}
              netting={nettingResult}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === 'isoXml' && (
          <Suspense fallback={<div className="loading-box">Loading ISO 20022 XML Exporter...</div>}>
            <IsoXmlExportTab activePayment={paymentForm} t={t} />
          </Suspense>
        )}
      </main>

      <footer className="sepa-footer">{t.footer}</footer>

      {showShortcuts && (
        <aside className="shortcut-popover" role="dialog" aria-label={t.shortcuts.title}>
          <div className="shortcut-popover-head">
            <strong>{t.shortcuts.title}</strong>
            <button
              type="button"
              className="shortcut-close-btn"
              onClick={() => setShowShortcuts(false)}
              aria-label="Close"
            >
              ESC
            </button>
          </div>
          <ul className="shortcut-list">
            <li><kbd>1-4</kbd><span>{t.shortcuts.tabs}</span></li>
            <li><kbd>Space</kbd><span>{t.shortcuts.playPause}</span></li>
            <li><kbd>R</kbd><span>{t.shortcuts.resetCam}</span></li>
            <li><kbd>L</kbd><span>{t.shortcuts.toggleLang}</span></li>
            <li><kbd>?</kbd><span>{t.shortcuts.toggleHelp}</span></li>
          </ul>
          <div className="shortcut-foot">{t.shortcuts.closeHint}</div>
        </aside>
      )}
    </div>
  );
}
