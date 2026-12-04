import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { DEFAULT_SIM_REQUEST, runSwarmSimulation } from './engine/swarmPhysics';
import type { CameraPreset, Language, SwarmSimulationRequest, TabId } from './engine/types';
import { TRANSLATIONS } from './i18n/translations';

const AirspaceSwarmTab = lazy(() => import('./components/AirspaceSwarmTab'));
const OrcaUwbSlamTab = lazy(() => import('./components/OrcaUwbSlamTab'));
const AntiJammingConsensusTab = lazy(() => import('./components/AntiJammingConsensusTab'));
const MavlinkExportTab = lazy(() => import('./components/MavlinkExportTab'));

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [activeTab, setActiveTab] = useState<TabId>('airspace');
  const [config, setConfig] = useState<SwarmSimulationRequest>(DEFAULT_SIM_REQUEST);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('AIRSPACE');
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [liveMotion, setLiveMotion] = useState<boolean>(true);
  const [showUwbLinks, setShowUwbLinks] = useState<boolean>(true);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);

  const t = TRANSLATIONS[lang];
  const simulation = useMemo(() => runSwarmSimulation(config), [config]);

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
        setActiveTab('airspace');
      } else if (event.key === '2') {
        setActiveTab('orca-slam');
      } else if (event.key === '3') {
        setActiveTab('consensus');
      } else if (event.key === '4') {
        setActiveTab('mavlink');
      } else if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        setLiveMotion((v) => !v);
      } else if (event.key === 'r' || event.key === 'R') {
        setCameraPreset('AIRSPACE');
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

  const handleConfigPatch = (patch: Partial<SwarmSimulationRequest>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleJammingPatch = (patch: Partial<SwarmSimulationRequest['jamming']>) => {
    setConfig((prev) => ({
      ...prev,
      jamming: {
        ...prev.jamming,
        ...patch,
        center: patch.center ? { ...patch.center } : prev.jamming.center,
      },
    }));
  };

  const handleReseed = () => {
    setConfig((prev) => ({ ...prev, seed: ((prev.seed * 1103 + 7919) % 899999) + 10000 }));
  };

  const handleInjectPeakAttack = () => {
    setConfig((prev) => ({
      ...prev,
      byzantine_count: Math.min(Math.max(3, prev.byzantine_count), Math.floor((prev.drone_count - 1) / 3)),
      jamming: {
        ...prev.jamming,
        enabled: true,
        center: { x: 4, y: 40, z: -4 },
        radius_m: 30,
        power_dbm: 54,
        activation_step: 8,
      },
    }));
  };

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: 'airspace', label: t.tabs.airspace },
    { id: 'orca-slam', label: t.tabs.orcaSlam },
    { id: 'consensus', label: t.tabs.consensus },
    { id: 'mavlink', label: t.tabs.mavlink },
  ];

  return (
    <div className="stratos-shell">
      <header className="tactical-header">
        <div className="brand-cluster">
          <div className="brand-emblem" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 64 64" fill="none">
              <circle cx="32" cy="32" r="24" stroke="#22C55E" strokeOpacity="0.45" strokeWidth="2.5" />
              <path d="M18 18 L46 46 M46 18 L18 46" stroke="#E2E8F0" strokeWidth="3.2" strokeLinecap="round" />
              <circle cx="18" cy="18" r="6" stroke="#22C55E" strokeWidth="2.6" />
              <circle cx="46" cy="18" r="6" stroke="#06B6D4" strokeWidth="2.6" />
              <circle cx="18" cy="46" r="6" stroke="#06B6D4" strokeWidth="2.6" />
              <circle cx="46" cy="46" r="6" stroke="#22C55E" strokeWidth="2.6" />
              <polygon points="32,24 38,32 32,40 26,32" fill="#22C55E" />
            </svg>
          </div>
          <div className="brand-meta">
            <div className="brand-kicker">
              <span>{t.appCode}</span>
              <span className="engine-pill">{t.engineBadge}</span>
            </div>
            <h1 className="brand-title">{t.appTitle}</h1>
            <p className="brand-subtitle">{t.appSubtitle}</p>
          </div>
        </div>

        <div className="header-right">
          <div className="live-strip" aria-label="Live Status Telemetry">
            <div className="strip-chip">
              <span className="strip-label">{t.statusBar.fleet}</span>
              <span className="strip-val cyan">{simulation.drone_count} UAV</span>
            </div>
            <div className="strip-chip">
              <span className="strip-label">{t.statusBar.minSep}</span>
              <span className={`strip-val ${simulation.collision_free ? 'lime' : 'red'}`}>
                {simulation.min_separation_overall_m.toFixed(2)}m
              </span>
            </div>
            <div className="strip-chip">
              <span className="strip-label">{t.statusBar.uwbRmse}</span>
              <span className="strip-val cyan">{simulation.uwb_slam_rmse_final_cm.toFixed(1)}cm</span>
            </div>
            <div className="strip-chip">
              <span className="strip-label">{t.statusBar.quorum}</span>
              <span className={`strip-val ${simulation.consensus.quorum_safe ? 'lime' : 'red'}`}>
                {simulation.consensus.quorum_safe ? t.statusBar.safe : t.statusBar.degraded}
              </span>
            </div>
          </div>

          <button
            type="button"
            className={`shortcut-trigger-btn ${showShortcuts ? 'active' : ''}`}
            onClick={() => setShowShortcuts((prev) => !prev)}
            aria-expanded={showShortcuts}
            aria-label={t.shortcuts.title}
            title={`${t.shortcuts.title} (?)`}
          >
            ?
          </button>

          <div className="lang-switch" role="group" aria-label="Language Switcher">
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
      </header>

      <nav className="tab-rail" role="tablist" aria-label="Swarm Telemetry Modules">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main>
        <Suspense fallback={<div className="loading-panel">LOADING TACTICAL MODULE...</div>}>
          {activeTab === 'airspace' && (
            <AirspaceSwarmTab
              config={config}
              simulation={simulation}
              cameraPreset={cameraPreset}
              cameraResetSignal={cameraResetSignal}
              liveMotion={liveMotion}
              showUwbLinks={showUwbLinks}
              onCameraPresetChange={setCameraPreset}
              onLiveMotionToggle={() => setLiveMotion((v) => !v)}
              onUwbLinksToggle={() => setShowUwbLinks((v) => !v)}
              onConfigPatch={handleConfigPatch}
              onJammingPatch={handleJammingPatch}
              onReseed={handleReseed}
              t={t}
            />
          )}
          {activeTab === 'orca-slam' && <OrcaUwbSlamTab simulation={simulation} t={t} />}
          {activeTab === 'consensus' && (
            <AntiJammingConsensusTab
              config={config}
              simulation={simulation}
              onInjectPeakAttack={handleInjectPeakAttack}
              t={t}
            />
          )}
          {activeTab === 'mavlink' && <MavlinkExportTab config={config} t={t} />}
        </Suspense>
      </main>

      {showShortcuts && (
        <aside
          className="shortcut-legend-pill"
          role="dialog"
          aria-label={t.shortcuts.title}
          data-testid="shortcut-legend"
        >
          <div className="shortcut-legend-head">
            <span>{t.shortcuts.title}</span>
            <button
              type="button"
              className="shortcut-close-btn"
              onClick={() => setShowShortcuts(false)}
              aria-label={t.shortcuts.close}
            >
              ESC
            </button>
          </div>
          <div className="shortcut-legend-grid">
            <div className="shortcut-item"><kbd>1-4</kbd><span>{t.shortcuts.tabs}</span></div>
            <div className="shortcut-item"><kbd>Space</kbd><span>{t.shortcuts.playPause}</span></div>
            <div className="shortcut-item"><kbd>R</kbd><span>{t.shortcuts.resetCam}</span></div>
            <div className="shortcut-item"><kbd>L</kbd><span>{t.shortcuts.language}</span></div>
            <div className="shortcut-item"><kbd>?</kbd><span>{t.shortcuts.toggleLegend}</span></div>
          </div>
        </aside>
      )}

      <footer className="stratos-footer">
        <span>{t.footer.architectureNote}</span>
        <span>{t.footer.deterministicParity}</span>
      </footer>
    </div>
  );
}
