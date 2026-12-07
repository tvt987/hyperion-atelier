import { Suspense, lazy, startTransition, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ControlRail } from './components/ControlRail';
import { HeaderBar } from './components/HeaderBar';
import { computeMaxFaults, injectByzantine, runRound } from './engine/bftEngine';
import { tickHlcLocal } from './engine/hlc';
import type {
  AttackType,
  ByzantineInjectionResult,
  CameraPreset,
  HlcTimestamp,
  Language,
  PartitionSplitPct,
  ProtocolMeshMode,
  RoundExecutionResult,
  StudioLightingMode
} from './engine/types';
import { getTranslations } from './i18n/translations';

const ConsensusObservatoryStage = lazy(() => import('./components/ConsensusObservatoryStage'));
const WorkbenchDeep = lazy(() => import('./components/WorkbenchDeep'));
const ProjectDocsDrawer = lazy(() => import('./components/ProjectDocsDrawer'));

const GENESIS_WALL_MS = 1_764_800_000_000;

export function App() {
  const [lang, setLang] = useState<Language>('en');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('HERO');
  const [lightingMode, setLightingMode] = useState<StudioLightingMode>('OBSIDIAN_QUORUM');
  const [protocolMeshMode, setProtocolMeshMode] = useState<ProtocolMeshMode>('HOTSTUFF_LINEAR');
  const [partitionSplitPct, setPartitionSplitPct] = useState<PartitionSplitPct>(100);
  const [activePhaseIndex, setActivePhaseIndex] = useState<number>(3);
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [tourToggleSignal, setTourToggleSignal] = useState<number>(0);
  const [soundToggleSignal, setSoundToggleSignal] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);

  const [mountDeepWorkbench, setMountDeepWorkbench] = useState<boolean>(false);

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
  const [manualSlashedIds, setManualSlashedIds] = useState<string[]>([]);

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
  const [hlcHead, setHlcHead] = useState<HlcTimestamp>({
    physicalMs: GENESIS_WALL_MS + 4_000,
    logical: 1,
    nodeId: 'VLD-04'
  });

  // Wave 19E: Defer heavy HotStuff/QC/Byzantine slider & preset computations for <16ms INP
  const deferredValidatorCount = useDeferredValue(validatorCount);
  const deferredNetworkDelayMs = useDeferredValue(networkDelayMs);
  const deferredEquivocatingCount = useDeferredValue(equivocatingCount);
  const deferredPartitionSplitPct = useDeferredValue(partitionSplitPct);

  const t = useMemo(() => getTranslations(lang), [lang]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      startTransition(() => {
        setMountDeepWorkbench(true);
      });
    }, 220);
    const prefetchDocsTimer = window.setTimeout(() => {
      void import('./components/ProjectDocsDrawer');
    }, 650);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(prefetchDocsTimer);
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: docsOpen } })
    );
  }, [docsOpen]);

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
      if (docsOpen) {
        if (event.key === 'Escape') {
          setDocsOpen(false);
        }
        return;
      }

      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (event.key === 'r' || event.key === 'R') {
        setCameraPreset('HERO');
        setCameraResetSignal((n) => n + 1);
      } else if (event.key === 't' || event.key === 'T') {
        setTourToggleSignal((n) => n + 1);
      } else if (event.key === 'm' || event.key === 'M') {
        setSoundToggleSignal((n) => n + 1);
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
  }, [docsOpen]);

  const currentRound: RoundExecutionResult = useMemo(() => {
    if (activeMode === 'attack' && lastInjection && manualSlashedIds.length === 0) {
      return lastInjection.postAttackRound;
    }
    return runRound({
      validatorCount: deferredValidatorCount,
      view,
      height,
      networkDelayMs: deferredNetworkDelayMs,
      silentLeader,
      byzantineCount: manualSlashedIds.length,
      consecutiveTimeouts,
      seed,
      slashedValidatorIds: manualSlashedIds.length > 0 ? manualSlashedIds : null
    });
  }, [
    activeMode,
    lastInjection,
    manualSlashedIds,
    deferredValidatorCount,
    view,
    height,
    deferredNetworkDelayMs,
    silentLeader,
    consecutiveTimeouts,
    seed
  ]);

  const deferredRound = useDeferredValue(currentRound);
  const deferredLastInjection = useDeferredValue(lastInjection);

  const advanceHlc = (actorId: string, stepMs = 140) => {
    setHlcHead((prev) =>
      tickHlcLocal({ ...prev, nodeId: actorId }, prev.physicalMs + stepMs)
    );
  };

  const handleValidatorCountChange = (nextN: number) => {
    setValidatorCount(nextN);
    const maxK = Math.min(nextN - 1, computeMaxFaults(nextN) + 3);
    const safeK = Math.min(equivocatingCount, maxK);
    startTransition(() => {
      setManualSlashedIds([]);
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
    });
  };

  const handleNetworkDelayChange = (ms: number) => {
    setNetworkDelayMs(ms);
    if (activeMode === 'attack' && manualSlashedIds.length === 0) {
      startTransition(() => {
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
      });
    }
  };

  const handleAdvanceRound = () => {
    const nextView = view + 1;
    const nextHeight = height + 1;
    const leaderId = `VLD-${String(((nextView - 1) % validatorCount) + 1).padStart(2, '0')}`;
    startTransition(() => {
      setView(nextView);
      setHeight(nextHeight);
      setSilentLeader(false);
      setConsecutiveTimeouts(0);
      setManualSlashedIds([]);
      setActiveMode('round');
      setLastInjection(null);
      setActivePhaseIndex(3);
      setSelectedValidatorId(leaderId);
      advanceHlc(leaderId, networkDelayMs);
    });
  };

  const handleTriggerPacemaker = () => {
    const nextTimeout = Math.min(4, consecutiveTimeouts + 1);
    startTransition(() => {
      setSilentLeader(true);
      setConsecutiveTimeouts(nextTimeout);
      setManualSlashedIds([]);
      setActiveMode('round');
      setLastInjection(null);
      setActivePhaseIndex(1);
      advanceHlc(currentRound.pacemaker.activeLeaderId, networkDelayMs * 3);
    });
  };

  const handleInjectEquivocation = () => {
    startTransition(() => {
      setManualSlashedIds([]);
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
      setActivePhaseIndex(2);
      setPartitionSplitPct(100);
      setProtocolMeshMode('PBFT_QUADRATIC');
      setCameraPreset('LEADER_STAR');
      if (res.fraudProofs.length > 0) {
        setSelectedValidatorId(res.fraudProofs[0].validatorId);
        advanceHlc(res.fraudProofs[0].validatorId, 95);
      }
    });
  };

  const handleSlashSelectedValidator = (validatorId: string) => {
    const alreadyQuarantined = currentRound.validators.find(
      (v) => v.validatorId === validatorId
    )?.isQuarantined;

    const currentSlashed = currentRound.validators
      .filter((v) => v.isQuarantined)
      .map((v) => v.validatorId);

    const nextList = alreadyQuarantined
      ? currentSlashed.filter((id) => id !== validatorId)
      : Array.from(new Set([...currentSlashed, validatorId]));

    startTransition(() => {
      setManualSlashedIds(nextList);
      setActiveMode('round');
      advanceHlc(validatorId, 75);
    });
  };

  const handleResetGenesis = () => {
    startTransition(() => {
      setValidatorCount(13);
      setNetworkDelayMs(120);
      setView(1);
      setHeight(100);
      setSilentLeader(false);
      setConsecutiveTimeouts(0);
      setEquivocatingCount(2);
      setTargetLeader(true);
      setAttackType('EQUIVOCATION');
      setManualSlashedIds([]);
      setPartitionSplitPct(100);
      setProtocolMeshMode('HOTSTUFF_LINEAR');
      setLightingMode('OBSIDIAN_QUORUM');
      setCameraPreset('HERO');
      setLastInjection(null);
      setActiveMode('round');
      setSelectedValidatorId('VLD-01');
      setActivePhaseIndex(3);
      setHlcHead({ physicalMs: GENESIS_WALL_MS, logical: 0, nodeId: 'VLD-01' });
    });
  };

  const handleApplyPreset = (preset: 'nominal' | 'silent' | 'coalition' | 'stress') => {
    startTransition(() => {
      setManualSlashedIds([]);
      if (preset === 'nominal') {
        setSilentLeader(false);
        setConsecutiveTimeouts(0);
        setPartitionSplitPct(100);
        setActiveMode('round');
        setLastInjection(null);
        setActivePhaseIndex(3);
        return;
      }
      if (preset === 'silent') {
        setSilentLeader(true);
        setConsecutiveTimeouts(1);
        setActiveMode('round');
        setLastInjection(null);
        setActivePhaseIndex(1);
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
    });
  };

  const handleJumpToWorkbench = () => {
    startTransition(() => {
      setMountDeepWorkbench(true);
    });
    const el = document.getElementById('workbench-deep-section');
    if (el) {
      el.scrollIntoView({ behavior: 'instant', block: 'start' });
    }
  };

  const stageFallback = (
    <section
      className={`stage-card stage-skeleton-card ${lightingMode === 'SWISS_DAYLIGHT' ? 'daylight-frame' : ''}`}
      aria-label={t.stageTitle}
    >
      <div className="stage-toolbar stage-skeleton-bar" aria-hidden="true" />
      <div className="stage-canvas-wrap stage-skeleton-viewport">
        <div className="webgl-fallback-notice mono">{t.stageLoading}</div>
      </div>
    </section>
  );

  return (
    <div className={`app-shell ${lightingMode === 'SWISS_DAYLIGHT' ? 'theme-daylight' : ''}`}>
      <HeaderBar
        t={t}
        lang={lang}
        onLangChange={setLang}
        invariant={currentRound.protocolInvariant}
        showShortcuts={showShortcuts}
        onToggleShortcuts={() => setShowShortcuts((prev) => !prev)}
        docsOpen={docsOpen}
        onToggleDocs={() => {
          setShowShortcuts(false);
          setDocsOpen((prev) => !prev);
        }}
      />

      <main className="main-container">
        <div className="hero-workspace">
          <ControlRail
            t={t}
            validatorCount={validatorCount}
            onValidatorCountChange={handleValidatorCountChange}
            networkDelayMs={networkDelayMs}
            onNetworkDelayChange={handleNetworkDelayChange}
            equivocatingCount={equivocatingCount}
            onEquivocatingCountChange={setEquivocatingCount}
            partitionSplitPct={partitionSplitPct}
            onPartitionSplitChange={(pct) => {
              startTransition(() => setPartitionSplitPct(pct));
            }}
            silentLeader={silentLeader}
            onSilentLeaderChange={(val) => {
              startTransition(() => {
                setSilentLeader(val);
                setManualSlashedIds([]);
                setActiveMode('round');
                setLastInjection(null);
              });
            }}
            targetLeader={targetLeader}
            onTargetLeaderChange={setTargetLeader}
            invariant={currentRound.protocolInvariant}
            onAdvanceRound={handleAdvanceRound}
            onTriggerPacemaker={handleTriggerPacemaker}
            onInjectEquivocation={handleInjectEquivocation}
            onResetGenesis={handleResetGenesis}
            onJumpToWorkbench={handleJumpToWorkbench}
            onApplyPreset={handleApplyPreset}
          />

          <Suspense fallback={stageFallback}>
            <ConsensusObservatoryStage
              t={t}
              lang={lang}
              round={currentRound}
              selectedValidatorId={selectedValidatorId}
              onSelectValidator={setSelectedValidatorId}
              onSlashSelectedValidator={handleSlashSelectedValidator}
              cameraPreset={cameraPreset}
              onCameraPresetChange={setCameraPreset}
              lightingMode={lightingMode}
              onLightingModeChange={(mode) => startTransition(() => setLightingMode(mode))}
              protocolMeshMode={protocolMeshMode}
              onProtocolMeshModeChange={(mode) => startTransition(() => setProtocolMeshMode(mode))}
              partitionSplitPct={partitionSplitPct}
              onPartitionSplitChange={(pct) => startTransition(() => setPartitionSplitPct(pct))}
              activePhaseIndex={activePhaseIndex}
              onActivePhaseChange={setActivePhaseIndex}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((prev) => !prev)}
              cameraResetSignal={cameraResetSignal}
              tourToggleSignal={tourToggleSignal}
              soundToggleSignal={soundToggleSignal}
              docsOpen={docsOpen}
              hlcHead={hlcHead}
            />
          </Suspense>
        </div>

        {mountDeepWorkbench ? (
          <Suspense fallback={<div className="lazy-fallback mono">INITIALIZING PROTOCOL WORKBENCH...</div>}>
            <WorkbenchDeep
              t={t}
              round={deferredRound}
              lastInjection={deferredLastInjection}
              selectedValidatorId={selectedValidatorId}
              onSelectValidator={setSelectedValidatorId}
              activePhaseIndex={activePhaseIndex}
              onActivePhaseChange={setActivePhaseIndex}
              attackType={attackType}
              onAttackTypeChange={setAttackType}
              onExecuteAttack={handleInjectEquivocation}
              networkDelayMs={deferredNetworkDelayMs}
              equivocatingCount={deferredEquivocatingCount}
              targetLeader={targetLeader}
              partitionSplitPct={deferredPartitionSplitPct}
              seed={seed}
              hlcHead={hlcHead}
            />
          </Suspense>
        ) : (
          <div className="workbench-placeholder" aria-hidden="true" />
        )}
      </main>

      {showShortcuts && (
        <aside
          className="shortcut-legend-pill scroll-contain"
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
            <div className="shortcut-item"><kbd>Space</kbd><span>{t.shortcutPlayPause}</span></div>
            <div className="shortcut-item"><kbd>T</kbd><span>{t.shortcutTour}</span></div>
            <div className="shortcut-item"><kbd>M</kbd><span>{t.shortcutSound}</span></div>
            <div className="shortcut-item"><kbd>R</kbd><span>{t.shortcutResetCam}</span></div>
            <div className="shortcut-item"><kbd>L</kbd><span>{t.shortcutLanguage}</span></div>
            <div className="shortcut-item"><kbd>?</kbd><span>{t.shortcutToggleLegend}</span></div>
          </div>
        </aside>
      )}

      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            isOpen={docsOpen}
            onClose={() => setDocsOpen(false)}
            lang={lang}
            isDaylight={lightingMode === 'SWISS_DAYLIGHT'}
          />
        </Suspense>
      )}

      <footer className="footer-bar">
        <span>{t.footerLeft}</span>
        <span className="mono">{t.footerRight}</span>
      </footer>
    </div>
  );
}

export default App;
