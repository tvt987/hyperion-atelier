import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { ControlRail } from './components/ControlRail';
import { HeaderBar } from './components/HeaderBar';
import { computeMaxFaults, injectByzantine, runRound } from './engine/bftEngine';
import type {
  ActiveTab,
  AttackType,
  ByzantineInjectionResult,
  Language,
  RoundExecutionResult
} from './engine/types';
import { getTranslations } from './i18n/translations';

const ValidatorRingScene = lazy(() => import('./components/ValidatorRingScene'));
const ThreeChainPipelineTab = lazy(() => import('./components/ThreeChainPipelineTab'));
const EquivocationSlashingTab = lazy(() => import('./components/EquivocationSlashingTab'));
const LivenessExportTab = lazy(() => import('./components/LivenessExportTab'));

export function App() {
  const [lang, setLang] = useState<Language>('en');
  const [activeTab, setActiveTab] = useState<ActiveTab>('ring');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);

  const [validatorCount, setValidatorCount] = useState<number>(13);
  const [networkDelayMs, setNetworkDelayMs] = useState<number>(120);
  const [view, setView] = useState<number>(4);
  const [height, setHeight] = useState<number>(104);
  const [seed] = useState<number>(42);

  const [silentLeader, setSilentLeader] = useState<boolean>(false);
  const [equivocatingCount, setEquivocatingCount] = useState<number>(2);
  const [targetLeader, setTargetLeader] = useState<boolean>(true);
  const [attackType, setAttackType] = useState<AttackType>('EQUIVOCATION');
  const [consecutiveTimeouts, setConsecutiveTimeouts] = useState<number>(0);

  const [lastInjection, setLastInjection] = useState<ByzantineInjectionResult | null>(() =>
    injectByzantine({
      validatorCount: 13,
      view: 4,
      height: 104,
      equivocatingCount: 2,
      targetLeader: false,
      attackType: 'EQUIVOCATION',
      networkDelayMs: 120,
      seed: 42
    })
  );

  const [activeMode, setActiveMode] = useState<'round' | 'attack'>('attack');
  const [selectedValidatorId, setSelectedValidatorId] = useState<string>('VLD-04');

  const t = useMemo(() => getTranslations(lang), [lang]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      if (event.key === '1') {
        setActiveTab('ring');
      } else if (event.key === '2') {
        setActiveTab('pipeline');
      } else if (event.key === '3') {
        setActiveTab('slashing');
      } else if (event.key === '4') {
        setActiveTab('liveness');
      } else if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (event.key === 'r' || event.key === 'R') {
        setCameraResetSignal((n) => n + 1);
      } else if (event.key === 'l' || event.key === 'L') {
        setLang((prev) => (prev === 'en' ? 'vi' : 'en'));
      } else if (event.key === '?' || (event.key === '/' && event.shiftKey)) {
        event.preventDefault();
        setShowShortcuts((prev) => !prev);
      } else if (event.key === 'Escape') {
        setShowShortcuts(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const currentRound: RoundExecutionResult = useMemo(() => {
    if (activeMode === 'attack' && lastInjection) {
      return lastInjection.postAttackRound;
    }
    return runRound({
      validatorCount,
      view,
      height,
      networkDelayMs,
      silentLeader,
      byzantineCount: 0,
      consecutiveTimeouts,
      seed
    });
  }, [
    activeMode,
    lastInjection,
    validatorCount,
    view,
    height,
    networkDelayMs,
    silentLeader,
    consecutiveTimeouts,
    seed
  ]);

  const handleValidatorCountChange = (nextN: number) => {
    setValidatorCount(nextN);
    const maxK = Math.min(nextN - 1, computeMaxFaults(nextN) + 3);
    const safeK = Math.min(equivocatingCount, maxK);
    setEquivocatingCount(safeK);
    setSelectedValidatorId('VLD-01');
    if (activeMode === 'attack') {
      setLastInjection(
        injectByzantine({
          validatorCount: nextN,
          view,
          height,
          equivocatingCount: safeK,
          targetLeader,
          attackType,
          networkDelayMs,
          seed
        })
      );
    }
  };

  const handleAdvanceRound = () => {
    const nextView = view + 1;
    const nextHeight = height + 1;
    setView(nextView);
    setHeight(nextHeight);
    setSilentLeader(false);
    setConsecutiveTimeouts(0);
    setActiveMode('round');
    setLastInjection(null);
    const leaderIdx = ((nextView - 1) % validatorCount) + 1;
    setSelectedValidatorId(`VLD-${String(leaderIdx).padStart(2, '0')}`);
  };

  const handleTriggerPacemaker = () => {
    const nextTimeout = Math.min(4, consecutiveTimeouts + 1);
    setSilentLeader(true);
    setConsecutiveTimeouts(nextTimeout);
    setActiveMode('round');
    setLastInjection(null);
  };

  const handleInjectEquivocation = () => {
    const res = injectByzantine({
      validatorCount,
      view,
      height,
      equivocatingCount,
      targetLeader,
      attackType,
      networkDelayMs,
      seed
    });
    setLastInjection(res);
    setActiveMode('attack');
    if (res.fraudProofs.length > 0) {
      setSelectedValidatorId(res.fraudProofs[0].validatorId);
    }
  };

  const handleResetGenesis = () => {
    setValidatorCount(13);
    setNetworkDelayMs(120);
    setView(1);
    setHeight(100);
    setSilentLeader(false);
    setConsecutiveTimeouts(0);
    setEquivocatingCount(2);
    setTargetLeader(true);
    setAttackType('EQUIVOCATION');
    setLastInjection(null);
    setActiveMode('round');
    setSelectedValidatorId('VLD-01');
  };

  const handleApplyPreset = (preset: 'nominal' | 'silent' | 'coalition' | 'stress') => {
    if (preset === 'nominal') {
      setSilentLeader(false);
      setConsecutiveTimeouts(0);
      setActiveMode('round');
      setLastInjection(null);
      return;
    }
    if (preset === 'silent') {
      setSilentLeader(true);
      setConsecutiveTimeouts(1);
      setActiveMode('round');
      setLastInjection(null);
      return;
    }
    if (preset === 'coalition') {
      const k = Math.min(2, computeMaxFaults(validatorCount));
      setEquivocatingCount(k);
      setTargetLeader(true);
      setAttackType('EQUIVOCATION');
      const res = injectByzantine({
        validatorCount,
        view,
        height,
        equivocatingCount: k,
        targetLeader: true,
        attackType: 'EQUIVOCATION',
        networkDelayMs,
        seed
      });
      setLastInjection(res);
      setActiveMode('attack');
      return;
    }
    // Stress preset: k = f + 1 (exceeds Byzantine safety wall)
    const breachK = Math.min(validatorCount - 1, computeMaxFaults(validatorCount) + 1);
    setEquivocatingCount(breachK);
    setTargetLeader(true);
    setAttackType('EQUIVOCATION');
    const res = injectByzantine({
      validatorCount,
      view,
      height,
      equivocatingCount: breachK,
      targetLeader: true,
      attackType: 'EQUIVOCATION',
      networkDelayMs,
      seed
    });
    setLastInjection(res);
    setActiveMode('attack');
  };

  return (
    <div className="app-shell">
      <HeaderBar
        t={t}
        lang={lang}
        onLangChange={setLang}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        invariant={currentRound.protocolInvariant}
        showShortcuts={showShortcuts}
        onToggleShortcuts={() => setShowShortcuts((prev) => !prev)}
      />

      <main className="workspace">
        <ControlRail
          t={t}
          validatorCount={validatorCount}
          onValidatorCountChange={handleValidatorCountChange}
          networkDelayMs={networkDelayMs}
          onNetworkDelayChange={(ms) => {
            setNetworkDelayMs(ms);
            if (activeMode === 'attack') {
              setLastInjection(
                injectByzantine({
                  validatorCount,
                  view,
                  height,
                  equivocatingCount,
                  targetLeader,
                  attackType,
                  networkDelayMs: ms,
                  seed
                })
              );
            }
          }}
          equivocatingCount={equivocatingCount}
          onEquivocatingCountChange={setEquivocatingCount}
          silentLeader={silentLeader}
          onSilentLeaderChange={(val) => {
            setSilentLeader(val);
            setActiveMode('round');
            setLastInjection(null);
          }}
          targetLeader={targetLeader}
          onTargetLeaderChange={setTargetLeader}
          invariant={currentRound.protocolInvariant}
          onAdvanceRound={handleAdvanceRound}
          onTriggerPacemaker={handleTriggerPacemaker}
          onInjectEquivocation={handleInjectEquivocation}
          onResetGenesis={handleResetGenesis}
          onApplyPreset={handleApplyPreset}
        />

        <Suspense fallback={<div className="lazy-fallback">LOADING CONSENSUS MODULE...</div>}>
          {activeTab === 'ring' && (
            <ValidatorRingScene
              t={t}
              round={currentRound}
              selectedValidatorId={selectedValidatorId}
              onSelectValidator={setSelectedValidatorId}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((prev) => !prev)}
              cameraResetSignal={cameraResetSignal}
            />
          )}
          {activeTab === 'pipeline' && <ThreeChainPipelineTab t={t} round={currentRound} />}
          {activeTab === 'slashing' && (
            <EquivocationSlashingTab
              t={t}
              round={currentRound}
              lastInjection={lastInjection}
              attackType={attackType}
              onAttackTypeChange={setAttackType}
              onExecuteAttack={handleInjectEquivocation}
            />
          )}
          {activeTab === 'liveness' && (
            <LivenessExportTab
              t={t}
              round={currentRound}
              networkDelayMs={networkDelayMs}
              equivocatingCount={equivocatingCount}
              targetLeader={targetLeader}
              seed={seed}
            />
          )}
        </Suspense>
      </main>

      {showShortcuts && (
        <aside
          className="shortcut-legend-pill"
          role="dialog"
          aria-label={t.shortcutsTitle}
          data-testid="shortcut-legend"
        >
          <div className="shortcut-legend-head">
            <span>{t.shortcutsTitle}</span>
            <button
              type="button"
              className="shortcut-close-btn"
              onClick={() => setShowShortcuts(false)}
              aria-label={t.shortcutClose}
            >
              ESC
            </button>
          </div>
          <div className="shortcut-legend-grid">
            <div className="shortcut-item"><kbd>1-4</kbd><span>{t.shortcutTabs}</span></div>
            <div className="shortcut-item"><kbd>Space</kbd><span>{t.shortcutPlayPause}</span></div>
            <div className="shortcut-item"><kbd>R</kbd><span>{t.shortcutResetCam}</span></div>
            <div className="shortcut-item"><kbd>L</kbd><span>{t.shortcutLanguage}</span></div>
            <div className="shortcut-item"><kbd>?</kbd><span>{t.shortcutToggleLegend}</span></div>
          </div>
        </aside>
      )}

      <footer className="footer-bar">
        <span>{t.footerLeft}</span>
        <span className="mono">{t.footerRight}</span>
      </footer>
    </div>
  );
}

export default App;
