import { Suspense, lazy, useMemo, useState } from 'react';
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
  const [liveMotion, setLiveMotion] = useState<boolean>(true);
  const [showUwbLinks, setShowUwbLinks] = useState<boolean>(true);

  const t = TRANSLATIONS[lang];
  const simulation = useMemo(() => runSwarmSimulation(config), [config]);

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

      <footer className="stratos-footer">
        <span>{t.footer.architectureNote}</span>
        <span>{t.footer.deterministicParity}</span>
      </footer>
    </div>
  );
}
