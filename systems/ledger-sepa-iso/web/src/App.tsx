import {
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  EURO_CORRIDOR_BANKS,
  clearPayment,
  screenAmlGraph,
  solveMultilateralNetting,
} from './engine/sepaEngine';
import { buildNettingBatch, buildScenarioTransfers, type NettingBatchKey } from './engine/presets';
import type {
  CameraPreset,
  ClearPaymentRequest,
  ClearingStageMode,
  EuroCorridorPavilion,
  Lang,
  ScenarioPreset,
  StageLightingMode,
  TabKey,
} from './engine/types';
import { TRANSLATIONS } from './i18n/translations';
import type { ClearingActivityPhase } from './engines/clearingActivityDirector';

// Deferred lazy chunks (0 B fetched at T=0; streamed cleanly on mount or demand)
const ClearingHub3D = lazy(() => import('./components/ClearingHub3D'));
const DeepWorkbench = lazy(() => import('./components/DeepWorkbench'));
const ProjectDocsDrawer = lazy(() => import('./components/ProjectDocsDrawer'));

const TAB_ORDER: readonly TabKey[] = ['netting', 'pipeline', 'hub3d', 'isoXml'];
const NORTH_BANKS = EURO_CORRIDOR_BANKS.filter((b) => b.wing === 'NORTH');
const SOUTH_BANKS = EURO_CORRIDOR_BANKS.filter((b) => b.wing === 'SOUTH');

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [stageMode, setStageMode] = useState<ClearingStageMode>('GROSS_CLEARING');
  const [activityPhase, setActivityPhase] = useState<ClearingActivityPhase>('PACS008_INGEST');
  const [autoCycle, setAutoCycle] = useState(true);
  const [tourActive, setTourActive] = useState(false);
  const [tourStopIndex, setTourStopIndex] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [lightingMode, setLightingMode] = useState<StageLightingMode>('DAYLIGHT');
  const [cutawayActive, setCutawayActive] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('PROMENADE');
  const [isPlaying, setIsPlaying] = useState(true);
  const [resetCameraToken, setResetCameraToken] = useState(0);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);

  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('netting');

  const [scenario, setScenario] = useState<ScenarioPreset>('normal');
  const [autoQuarantine, setAutoQuarantine] = useState(true);
  const [batchKey, setBatchKey] = useState<NettingBatchKey>('frankfurt_peak');
  const [selectedBankBic, setSelectedBankBic] = useState<string>(EURO_CORRIDOR_BANKS[0].bic);
  const pickTurnRef = useRef<'debtor' | 'creditor'>('creditor');

  const [paymentForm, setPaymentForm] = useState<ClearPaymentRequest>({
    messageId: 'MSG-SCT-20261205-001',
    endToEndId: 'E2E-DEUT-BNPA-001',
    debtorName: 'Siemens Mobility GmbH',
    debtorIban: EURO_CORRIDOR_BANKS[0].sampleIban,
    debtorBic: EURO_CORRIDOR_BANKS[0].bic,
    creditorName: 'Airbus Operations SAS',
    creditorIban: EURO_CORRIDOR_BANKS[1].sampleIban,
    creditorBic: EURO_CORRIDOR_BANKS[1].bic,
    amountEur: 64_500.0,
    currency: 'EUR',
    remittanceInfo: 'INV-2026-4410 Euro High-Speed Traction Modules',
    networkLoadFactor: 1.0,
    enforceSctInstLimit: true,
  });

  const [execNonce, setExecNonce] = useState(0);

  const t = TRANSLATIONS[lang];

  // React 19 concurrent deferral: keep slider/input/preset INP < 16ms while heavy ISO/AML/Netting solvers settle
  const deferredScenario = useDeferredValue(scenario);
  const deferredAutoQuarantine = useDeferredValue(autoQuarantine);
  const deferredPaymentForm = useDeferredValue(paymentForm);
  const deferredExecNonce = useDeferredValue(execNonce);
  const deferredBatchKey = useDeferredValue(batchKey);

  const transfers = useMemo(() => buildScenarioTransfers(deferredScenario), [deferredScenario]);
  const amlResult = useMemo(
    () => screenAmlGraph(transfers, 0.80, 10_000.0, deferredAutoQuarantine),
    [transfers, deferredAutoQuarantine],
  );

  const clearResult = useMemo(() => {
    void deferredExecNonce;
    return clearPayment(deferredPaymentForm);
  }, [deferredPaymentForm, deferredExecNonce]);

  const nettingResult = useMemo(
    () => solveMultilateralNetting(buildNettingBatch(deferredBatchKey)),
    [deferredBatchKey],
  );

  const totalScenarioVolumeEur = useMemo(
    () => transfers.reduce((s, e) => s + e.amountEur, 0),
    [transfers],
  );

  const quarantinedTxSet = useMemo(() => new Set(amlResult.quarantinedTxIds), [amlResult]);

  const handleResetCamera = useCallback(() => {
    setTourActive(false);
    setTourStopIndex(0);
    setCutawayActive(false);
    setCameraPreset('PROMENADE');
    setResetCameraToken((n) => n + 1);
  }, []);

  const handleToggleTour = useCallback(() => {
    setTourActive((prev) => {
      const next = !prev;
      if (next) {
        setAutoCycle(false);
        setCutawayActive(false);
        setTourStopIndex(0);
      }
      return next;
    });
  }, []);

  const handleTourSync = useCallback((next: { active: boolean; stopIndex: number }) => {
    setTourActive(next.active);
    setTourStopIndex(next.stopIndex);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((v) => !v);
  }, []);

  const handleToggleCutaway = useCallback(() => {
    setTourActive(false);
    setCutawayActive((prev) => {
      const next = !prev;
      setCameraPreset(next ? 'TIPS_VAULT' : 'PROMENADE');
      return next;
    });
  }, []);

  const openDeepWorkbenchAtTab = useCallback((tab: TabKey, switchNetting3D = false) => {
    startTransition(() => {
      setWorkbenchOpen(true);
      setActiveTab(tab);
      if (switchNetting3D) {
        setTourActive(false);
        setCutawayActive(false);
        setStageMode('MULTILATERAL_NETTING');
        setCameraPreset('NETTING_CONDUIT');
      }
    });
  }, []);

  const handlePickPavilion = useCallback((pav: EuroCorridorPavilion) => {
    startTransition(() => {
      setSelectedBankBic(pav.bic);
      setStageMode('GROSS_CLEARING');
      setPaymentForm((prev) => {
        if (pickTurnRef.current === 'debtor' || pav.bic === prev.creditorBic) {
          pickTurnRef.current = 'creditor';
          return {
            ...prev,
            debtorName: `${pav.city} Corporate Treasury`,
            debtorBic: pav.bic,
            debtorIban: pav.sampleIban,
            amountEur: 58_400.0,
            networkLoadFactor: 1.0,
            enforceSctInstLimit: true,
          };
        }
        pickTurnRef.current = 'debtor';
        return {
          ...prev,
          creditorName: `${pav.city} Clearing Partner`,
          creditorBic: pav.bic,
          creditorIban: pav.sampleIban,
          amountEur: 58_400.0,
          networkLoadFactor: 1.0,
          enforceSctInstLimit: true,
        };
      });
      setExecNonce((n) => n + 1);
    });
  }, []);

  const handleSelectActivityPhase = useCallback((phase: ClearingActivityPhase) => {
    startTransition(() => {
      setTourActive(false);
      setActivityPhase(phase);
      setAutoCycle(false);
      setCutawayActive(false);
      if (phase === 'LIQUIDITY_NET') {
        setStageMode('MULTILATERAL_NETTING');
        setScenario('normal');
        setCameraPreset('NETTING_CONDUIT');
      } else if (phase === 'AML_SCREEN') {
        setStageMode('AML_QUARANTINE');
        setScenario('layering_ring');
        setCameraPreset('AML_CAGE');
      } else if (phase === 'TIPS_FINALITY') {
        setStageMode('GROSS_CLEARING');
        setScenario('normal');
        setCameraPreset('PROMENADE');
      } else {
        setStageMode('GROSS_CLEARING');
        setScenario('normal');
        setCameraPreset('PROMENADE');
      }
    });
  }, []);

  const handleSelectStageMode = useCallback((mode: ClearingStageMode) => {
    startTransition(() => {
      setTourActive(false);
      setStageMode(mode);
      setAutoCycle(false);
      if (mode === 'MULTILATERAL_NETTING') {
        setCutawayActive(false);
        setActivityPhase('LIQUIDITY_NET');
        setCameraPreset('NETTING_CONDUIT');
      } else if (mode === 'AML_QUARANTINE') {
        setCutawayActive(false);
        setActivityPhase('AML_SCREEN');
        setScenario('layering_ring');
        setCameraPreset('AML_CAGE');
      } else {
        setActivityPhase('PACS008_INGEST');
        setScenario('normal');
        setCameraPreset('PROMENADE');
      }
    });
  }, []);

  const triggerDispatchNormal = () => {
    startTransition(() => {
      setTourActive(false);
      setStageMode('GROSS_CLEARING');
      setActivityPhase('PACS008_INGEST');
      setAutoCycle(false);
      setScenario('normal');
      setCutawayActive(false);
      setCameraPreset('PROMENADE');
      setPaymentForm((prev) => ({
        ...prev,
        debtorName: 'Siemens Mobility GmbH',
        creditorName: 'Airbus Operations SAS',
        amountEur: 64_500.0,
        currency: 'EUR',
        networkLoadFactor: 1.0,
        enforceSctInstLimit: true,
      }));
      setExecNonce((n) => n + 1);
    });
  };

  const triggerMultilateralNetting = () => {
    startTransition(() => {
      setTourActive(false);
      setBatchKey('frankfurt_peak');
      setStageMode('MULTILATERAL_NETTING');
      setActivityPhase('LIQUIDITY_NET');
      setAutoCycle(false);
      setCutawayActive(false);
      setCameraPreset('NETTING_CONDUIT');
    });
  };

  const triggerOverLimitAm02 = () => {
    startTransition(() => {
      setTourActive(false);
      setStageMode('GROSS_CLEARING');
      setActivityPhase('PACS008_INGEST');
      setAutoCycle(false);
      setCutawayActive(false);
      setCameraPreset('PROMENADE');
      setPaymentForm((prev) => ({
        ...prev,
        debtorName: 'Siemens Mobility GmbH',
        creditorName: 'Airbus Operations SAS',
        amountEur: 100_001.0,
        currency: 'EUR',
        networkLoadFactor: 1.0,
        enforceSctInstLimit: true,
      }));
      setExecNonce((n) => n + 1);
    });
  };

  const triggerTimeoutTm01 = () => {
    startTransition(() => {
      setTourActive(false);
      setStageMode('GROSS_CLEARING');
      setActivityPhase('PACS008_INGEST');
      setAutoCycle(false);
      setCutawayActive(false);
      setCameraPreset('PROMENADE');
      setPaymentForm((prev) => ({
        ...prev,
        debtorName: 'Siemens Mobility GmbH',
        creditorName: 'Airbus Operations SAS',
        amountEur: 42_000.0,
        currency: 'EUR',
        networkLoadFactor: 14.5,
        enforceSctInstLimit: true,
      }));
      setExecNonce((n) => n + 1);
    });
  };

  const triggerFourHopAmlRr04 = () => {
    startTransition(() => {
      setTourActive(false);
      setAutoQuarantine(true);
      setScenario('layering_ring');
      setStageMode('AML_QUARANTINE');
      setActivityPhase('AML_SCREEN');
      setAutoCycle(false);
      setCutawayActive(false);
      setCameraPreset('AML_CAGE');
    });
  };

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
        setDocsOpen(false);
        return;
      }
      if (docsOpen) {
        return;
      }
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const idx = Number(e.key) - 1;
        startTransition(() => {
          setWorkbenchOpen(true);
          setActiveTab(TAB_ORDER[idx]);
        });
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
      if (e.key === 't' || e.key === 'T') {
        handleToggleTour();
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        handleToggleSound();
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        startTransition(() => setLang((prev) => (prev === 'en' ? 'vi' : 'en')));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetCamera, handleToggleTour, handleToggleSound, docsOpen]);

  const isSettled = clearResult.pacs002Status === 'ACSC';

  return (
    <div className="sepa-shell">
      <header className="sepa-topbar">
        <div className="sepa-topbar-inner">
          <div className="brand-block">
            <div className="brand-emblem" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="3" width="18" height="18" rx="3" stroke="#FAF9F6" strokeWidth="1.8" />
                <path d="M7 9h10M7 12h7M7 15h10" stroke="#FDE68A" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <div className="brand-copy">
              <div className="brand-title-row">
                <h1 className="brand-title">{t.brandTitle}</h1>
                <span className="pill-badge pill-blue">{t.badgeScheme}</span>
              </div>
            </div>
          </div>

          <div className="topbar-controls">
            <span className="pill-badge pill-emerald">
              <span className="status-dot" />
              {t.badgeLive}
            </span>
            <button
              type="button"
              data-testid="project-docs-launcher"
              className={`docs-launcher-btn ${docsOpen ? 'active' : ''}`}
              onClick={() => {
                setShowShortcuts(false);
                setDocsOpen(true);
              }}
              aria-haspopup="dialog"
              aria-expanded={docsOpen}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path d="M8 8h8M8 12h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <span>{t.docsLauncherLabel}</span>
            </button>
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
                onClick={() => startTransition(() => setLang('en'))}
              >
                EN
              </button>
              <button
                type="button"
                className={`lang-btn ${lang === 'vi' ? 'active' : ''}`}
                onClick={() => startTransition(() => setLang('vi'))}
              >
                VI
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="sepa-main">
        {/* Above-the-Fold Hero Stage (>=68% 3D Euro-Corridor Promenade + Right Command Desk) */}
        <section className="hero-stage-split" aria-label="Frankfurt ECB Euro-Corridor 3D Clearing Stage">
          <Suspense
            fallback={
              <div className="stage-hero-card stage-boot-shell" aria-busy="true">
                <div className="canvas-3d-frame stage-boot-canvas mono">
                  Initializing Frankfurt ECB Euro-Corridor 3D Stage...
                </div>
              </div>
            }
          >
            <ClearingHub3D
              lang={lang}
              docsOpen={docsOpen}
              stageMode={stageMode}
              onSelectStageMode={handleSelectStageMode}
              activityPhase={activityPhase}
              onSelectActivityPhase={handleSelectActivityPhase}
              onAutoAdvancePhase={setActivityPhase}
              autoCycle={autoCycle}
              onToggleAutoCycle={() => setAutoCycle((v) => !v)}
              tourActive={tourActive}
              tourStopIndex={tourStopIndex}
              onToggleTour={handleToggleTour}
              onTourSync={handleTourSync}
              soundEnabled={soundEnabled}
              onToggleSound={handleToggleSound}
              paymentCueToken={execNonce}
              lightingMode={lightingMode}
              onToggleLighting={() =>
                setLightingMode((prev) => (prev === 'DAYLIGHT' ? 'NIGHT_AUDIT' : 'DAYLIGHT'))
              }
              cutawayActive={cutawayActive}
              onToggleCutaway={handleToggleCutaway}
              cameraPreset={cameraPreset}
              onSelectCamera={(cam) => {
                setTourActive(false);
                setCameraPreset(cam);
              }}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((v) => !v)}
              resetCameraToken={resetCameraToken}
              onResetCamera={handleResetCamera}
              debtorBic={paymentForm.debtorBic}
              creditorBic={paymentForm.creditorBic}
              lastStatus={clearResult.pacs002Status}
              lastReasonCode={clearResult.isoReasonCode}
              lastLatencyMs={clearResult.totalLatencyMs}
              amlQuarantined={amlResult.quarantineActivated}
              nettingSavingsPct={nettingResult.multilateralSavingsPct}
              selectedBankBic={selectedBankBic}
              onPickPavilion={handlePickPavilion}
              onOpenDeepWorkbench={() => openDeepWorkbenchAtTab('netting', true)}
              t={t}
            />
          </Suspense>

          <aside className="corridor-desk-card" aria-label={t.console.title}>
            <div className="desk-head">
              <h2 className="desk-title">{t.console.title}</h2>
              <p className="desk-sub">{t.console.subtitle}</p>
            </div>

            {/* Compact 2x2 Live Telemetry KPIs */}
            <div className="desk-kpi-grid">
              <div className="desk-kpi">
                <div className="desk-kpi-label">{t.kpi.e2eLatency}</div>
                <div className={`desk-kpi-val mono ${clearResult.meetsHardEpcLimit ? 'val-blue' : 'val-crimson'}`}>
                  {clearResult.totalLatencyMs.toFixed(0)} ms
                </div>
              </div>
              <div className="desk-kpi">
                <div className="desk-kpi-label">{t.kpi.liquiditySaved}</div>
                <div className="desk-kpi-val mono val-gold">
                  -{nettingResult.multilateralSavingsPct.toFixed(1)}%
                </div>
              </div>
              <div className="desk-kpi">
                <div className="desk-kpi-label">{t.kpi.amlQuarantine}</div>
                <div className={`desk-kpi-val mono ${amlResult.quarantineActivated ? 'val-crimson' : 'val-emerald'}`}>
                  {amlResult.quarantinedTxIds.length} TX · {amlResult.isoReasonCode ?? 'OK'}
                </div>
              </div>
              <div className="desk-kpi">
                <div className="desk-kpi-label">{t.kpi.settledVolume}</div>
                <div className="desk-kpi-val mono val-emerald">
                  EUR {(totalScenarioVolumeEur / 1_000).toFixed(1)}k
                </div>
              </div>
            </div>

            {/* 2x5 Euro-Corridor Bank Pavilions Selector */}
            <div className="desk-section">
              <div className="desk-section-label">{t.console.northWing}</div>
              <div className="corridor-wing-row">
                {NORTH_BANKS.map((b) => {
                  const isDbtr = paymentForm.debtorBic === b.bic;
                  const isCdtr = paymentForm.creditorBic === b.bic;
                  return (
                    <button
                      key={b.bic}
                      type="button"
                      className={`bank-pav-btn ${isDbtr ? 'is-dbtr' : isCdtr ? 'is-cdtr' : ''}`}
                      onClick={() => handlePickPavilion(b)}
                      title={`${b.name} (${b.city}) — ${b.bic}`}
                    >
                      <span className="mono">{b.countryCode}</span>
                      <small>{isDbtr ? t.console.originTag : isCdtr ? t.console.benefTag : b.shortCode}</small>
                    </button>
                  );
                })}
              </div>

              <div className="desk-section-label" style={{ marginTop: 6 }}>{t.console.southWing}</div>
              <div className="corridor-wing-row">
                {SOUTH_BANKS.map((b) => {
                  const isDbtr = paymentForm.debtorBic === b.bic;
                  const isCdtr = paymentForm.creditorBic === b.bic;
                  return (
                    <button
                      key={b.bic}
                      type="button"
                      className={`bank-pav-btn ${isDbtr ? 'is-dbtr' : isCdtr ? 'is-cdtr' : ''}`}
                      onClick={() => handlePickPavilion(b)}
                      title={`${b.name} (${b.city}) — ${b.bic}`}
                    >
                      <span className="mono">{b.countryCode}</span>
                      <small>{isDbtr ? t.console.originTag : isCdtr ? t.console.benefTag : b.shortCode}</small>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 1-Click SEPA Rulebook & Netting Stress Triggers */}
            <div className="desk-section">
              <div className="desk-section-label">{t.console.triggersLabel}</div>
              <div className="trigger-stack">
                <button type="button" className="btn btn-primary btn-compact" onClick={triggerDispatchNormal}>
                  {t.console.trigDispatch}
                </button>
                <button type="button" className="btn btn-gold btn-compact" onClick={triggerMultilateralNetting}>
                  {t.console.trigNetting}
                </button>
                <div className="trigger-row-2">
                  <button type="button" className="btn btn-compact" onClick={triggerOverLimitAm02}>
                    {t.console.trigAm02}
                  </button>
                  <button type="button" className="btn btn-compact" onClick={triggerTimeoutTm01}>
                    {t.console.trigTm01}
                  </button>
                </div>
                <button type="button" className="btn btn-crimson btn-compact" onClick={triggerFourHopAmlRr04}>
                  {t.console.trigRr04}
                </button>
              </div>
            </div>

            {/* Live pacs.002 Clearing Receipt */}
            <div className={`desk-receipt ${isSettled ? 'receipt-ok' : 'receipt-rjct'}`}>
              <div className="desk-receipt-row">
                <span className="desk-section-label" style={{ margin: 0 }}>{t.console.receiptLabel}</span>
                <span className={`pill-badge ${isSettled ? 'pill-emerald' : 'pill-crimson'}`}>
                  {clearResult.pacs002Status}
                  {clearResult.isoReasonCode ? ` · ${clearResult.isoReasonCode}` : ' · <1.8s'}
                </span>
              </div>
              <div className="mono desk-receipt-meta">
                EUR {clearResult.amountEur.toLocaleString('en-US', { minimumFractionDigits: 2 })} | Mod-97:{' '}
                {clearResult.debtorIbanCheck.mod97Remainder}/{clearResult.creditorIbanCheck.mod97Remainder} | Sum Ni: 0.00
              </div>
            </div>
          </aside>
        </section>

        {/* Below-the-Fold Deferred Deep Workbench Section */}
        <section id="deep-workbench-section" className="workbench-anchor-section">
          {!workbenchOpen ? (
            <div className="workbench-launcher-card">
              <div className="workbench-launcher-copy">
                <h2 className="panel-title">{t.console.workbenchTeaserTitle}</h2>
                <p className="panel-subtitle">{t.console.workbenchTeaserSub}</p>
              </div>
              <div className="workbench-launcher-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openDeepWorkbenchAtTab('netting', true)}
                >
                  {t.tabs.netting}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => openDeepWorkbenchAtTab('pipeline', false)}
                >
                  {t.tabs.pipeline}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => openDeepWorkbenchAtTab('hub3d', false)}
                >
                  {t.tabs.hub3d}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => openDeepWorkbenchAtTab('isoXml', false)}
                >
                  {t.tabs.isoXml}
                </button>
              </div>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="loading-box">
                  Loading ISO 20022 Clearing, Netting &amp; AML Deep Workbench...
                </div>
              }
            >
              <DeepWorkbench
                activeTab={activeTab}
                onSelectTab={(tab) => startTransition(() => setActiveTab(tab))}
                paymentForm={paymentForm}
                onChangePaymentForm={setPaymentForm}
                clearResult={clearResult}
                onExecutePayment={() => setExecNonce((n) => n + 1)}
                batchKey={batchKey}
                onSelectBatch={(batch) => startTransition(() => setBatchKey(batch))}
                nettingResult={nettingResult}
                transfers={transfers}
                amlResult={amlResult}
                scenario={scenario}
                onSelectScenario={(next) => {
                  startTransition(() => {
                    setTourActive(false);
                    setScenario(next);
                    if (next === 'layering_ring' || next === 'smurfing_burst') {
                      setStageMode('AML_QUARANTINE');
                      setCameraPreset('AML_CAGE');
                    } else {
                      setStageMode('GROSS_CLEARING');
                      setCameraPreset('PROMENADE');
                    }
                  });
                }}
                autoQuarantine={autoQuarantine}
                onToggleQuarantine={() => startTransition(() => setAutoQuarantine((v) => !v))}
                quarantinedTxSet={quarantinedTxSet}
                t={t}
              />
            </Suspense>
          )}
        </section>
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
            <li><kbd>T</kbd><span>{t.shortcuts.toggleTour}</span></li>
            <li><kbd>M</kbd><span>{t.shortcuts.toggleSound}</span></li>
            <li><kbd>R</kbd><span>{t.shortcuts.resetCam}</span></li>
            <li><kbd>L</kbd><span>{t.shortcuts.toggleLang}</span></li>
            <li><kbd>?</kbd><span>{t.shortcuts.toggleHelp}</span></li>
          </ul>
          <div className="shortcut-foot">{t.shortcuts.closeHint}</div>
        </aside>
      )}

      <Suspense fallback={null}>
        {docsOpen && (
          <ProjectDocsDrawer open={docsOpen} onClose={() => setDocsOpen(false)} lang={lang} />
        )}
      </Suspense>
    </div>
  );
}
