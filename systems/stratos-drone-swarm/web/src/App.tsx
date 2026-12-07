import { Suspense, lazy, startTransition, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { AlpineAtmospherePreset } from './graphics/stratosShaders';
import { DEFAULT_SIM_REQUEST, runSwarmSimulation } from './engine/swarmPhysics';
import type {
  CameraPreset,
  FormationType,
  Language,
  SwarmSimulationRequest,
  Vec3,
} from './engine/types';
import { TRANSLATIONS } from './i18n/translations';

const TacticalAirspaceScene = lazy(() => import('./components/TacticalAirspaceScene'));
const WorkbenchDeepLabs = lazy(() => import('./components/WorkbenchDeepLabs'));
const loadProjectDocsDrawer = () => import('./components/ProjectDocsDrawer');
const ProjectDocsDrawer = lazy(loadProjectDocsDrawer);

const FORMATIONS: readonly FormationType[] = [
  'v_wedge',
  'geodesic_dome',
  'search_grid',
  'orbit_ring',
];

const JAM_SECTORS: ReadonlyArray<{ id: 'center' | 'east' | 'apex'; x: number; y: number; z: number }> = [
  { id: 'center', x: 0, y: 36, z: 0 },
  { id: 'east', x: 12, y: 38, z: 4 },
  { id: 'apex', x: 2, y: 40, z: -26 },
];

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [config, setConfig] = useState<SwarmSimulationRequest>(DEFAULT_SIM_REQUEST);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('CANYON_HERO');
  const [atmospherePreset, setAtmospherePreset] = useState<AlpineAtmospherePreset>('predawn');
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [liveMotion, setLiveMotion] = useState<boolean>(true);
  const [showUwbLinks, setShowUwbLinks] = useState<boolean>(true);
  const [showLidarAndWind, setShowLidarAndWind] = useState<boolean>(true);
  const [vioCutawayActive, setVioCutawayActive] = useState<boolean>(false);
  const [selectedDroneIdx, setSelectedDroneIdx] = useState<number | null>(null);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);
  const [deepWorkbenchMounted, setDeepWorkbenchMounted] = useState<boolean>(false);
  const deepSentinelRef = useRef<HTMLDivElement | null>(null);

  const t = TRANSLATIONS[lang];
  const deferredConfig = useDeferredValue(config);
  const simulation = useMemo(() => runSwarmSimulation(deferredConfig), [deferredConfig]);

  // Pause WebGL background stage when modal/dialog is open (v2 runtime hook)
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: showShortcuts || docsOpen } }),
    );
  }, [showShortcuts, docsOpen]);

  // Lazy ?replay= URL verification (0 B T=0 bundle delta unless ?replay= is present)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.search.includes('replay=')) return;
    const token = new URLSearchParams(window.location.search).get('replay');
    if (!token) return;
    let cancelled = false;
    void import('./engine/deterministicReplayCodec').then(async ({ decodeAndVerifyReplayToken }) => {
      if (cancelled) return;
      const res = await decodeAndVerifyReplayToken(token);
      const p = res.payload;
      if (cancelled || !res.valid || !p || p.appId !== 'stratos-drone-swarm') return;
      const state = p.params;
      startTransition(() => {
        setConfig((prev) => ({
          ...prev,
          seed: p.seed >>> 0,
          drone_count:
            typeof state.drone_count === 'number'
              ? Math.max(16, Math.min(64, Math.round(state.drone_count)))
              : prev.drone_count,
          formation:
            typeof state.formation === 'string' && FORMATIONS.includes(state.formation as FormationType)
              ? (state.formation as FormationType)
              : prev.formation,
          safety_radius_m:
            typeof state.safety_radius_m === 'number'
              ? Math.max(2.5, Math.min(7.5, state.safety_radius_m))
              : prev.safety_radius_m,
          uwb_range_m:
            typeof state.uwb_range_m === 'number'
              ? Math.max(20, Math.min(80, state.uwb_range_m))
              : prev.uwb_range_m,
          byzantine_count:
            typeof state.byzantine_count === 'number'
              ? Math.max(0, Math.min(10, Math.round(state.byzantine_count)))
              : prev.byzantine_count,
          jamming: {
            ...prev.jamming,
            enabled: typeof state.jam_enabled === 'boolean' ? state.jam_enabled : prev.jamming.enabled,
            radius_m:
              typeof state.jam_r === 'number'
                ? Math.max(14, Math.min(42, state.jam_r))
                : prev.jamming.radius_m,
            power_dbm:
              typeof state.jam_p === 'number'
                ? Math.max(24, Math.min(60, state.jam_p))
                : prev.jamming.power_dbm,
            center: {
              x: typeof state.jam_x === 'number' ? state.jam_x : prev.jamming.center.x,
              y: typeof state.jam_y === 'number' ? state.jam_y : prev.jamming.center.y,
              z: typeof state.jam_z === 'number' ? state.jam_z : prev.jamming.center.z,
            },
          },
        }));
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Defer below-the-fold WorkbenchDeepLabs until scrolled near (0 B T=0 cost + smooth wheel settle)
  useEffect(() => {
    if (deepWorkbenchMounted) return;
    const node = deepSentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setDeepWorkbenchMounted(true);
      return;
    }
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    let lastWheelAt = 0;
    const onWheel = () => {
      lastWheelAt = performance.now();
    };
    window.addEventListener('wheel', onWheel, { passive: true });
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const delay = performance.now() - lastWheelAt < 220 ? 260 : 0;
        settleTimer = setTimeout(() => {
          startTransition(() => setDeepWorkbenchMounted(true));
        }, delay);
      },
      { rootMargin: '360px 0px' },
    );
    io.observe(node);
    return () => {
      io.disconnect();
      window.removeEventListener('wheel', onWheel);
      if (settleTimer !== null) clearTimeout(settleTimer);
    };
  }, [deepWorkbenchMounted]);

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

      if (event.key === '1') {
        setCameraPreset('CANYON_HERO');
      } else if (event.key === '2') {
        setCameraPreset('CHASE');
      } else if (event.key === '3') {
        setCameraPreset('JAMMER_MACRO');
      } else if (event.key === '4') {
        setCameraPreset('TOP_DOWN');
      } else if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        setLiveMotion((v) => !v);
      } else if (event.key === 'r' || event.key === 'R') {
        setCameraPreset('CANYON_HERO');
        setCameraResetSignal((n) => n + 1);
      } else if (event.key === 'l' || event.key === 'L') {
        setLang((prev) => (prev === 'en' ? 'vi' : 'en'));
      } else if (event.key === '?' || (event.key === '/' && event.shiftKey)) {
        event.preventDefault();
        setShowShortcuts((prev) => !prev);
      } else if (event.key === 'Escape') {
        setShowShortcuts(false);
        setSelectedDroneIdx(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [docsOpen]);

  const handleConfigPatch = (patch: Partial<SwarmSimulationRequest>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handlePresetConfigPatch = (patch: Partial<SwarmSimulationRequest>) => {
    startTransition(() => {
      setConfig((prev) => ({ ...prev, ...patch }));
    });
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

  const handlePresetJammingPatch = (patch: Partial<SwarmSimulationRequest['jamming']>) => {
    startTransition(() => {
      setConfig((prev) => ({
        ...prev,
        jamming: {
          ...prev.jamming,
          ...patch,
          center: patch.center ? { ...patch.center } : prev.jamming.center,
        },
      }));
    });
  };

  const handleCameraPresetChange = (preset: CameraPreset) => {
    startTransition(() => {
      setCameraPreset(preset);
    });
  };

  const handleAtmosphereChange = (preset: AlpineAtmospherePreset) => {
    startTransition(() => {
      setAtmospherePreset(preset);
    });
  };

  const handleVioCutawayToggle = () => {
    startTransition(() => {
      setVioCutawayActive((v) => !v);
    });
  };

  const handleRepositionJammer = (center: Vec3) => {
    startTransition(() => {
      setConfig((prev) => ({
        ...prev,
        jamming: {
          ...prev.jamming,
          enabled: true,
          center,
        },
      }));
    });
  };

  const handleToggleDroneByzantine = (droneIdx: number) => {
    setSelectedDroneIdx(droneIdx);
    startTransition(() => {
      setConfig((prev) => {
        const current = new Set(prev.forced_byzantine_indices ?? []);
        if (current.has(droneIdx)) {
          current.delete(droneIdx);
        } else {
          current.add(droneIdx);
        }
        return {
          ...prev,
          forced_byzantine_indices: Array.from(current).sort((a, b) => a - b),
        };
      });
    });
  };

  const handleReseed = () => {
    startTransition(() => {
      setConfig((prev) => ({
        ...prev,
        forced_byzantine_indices: [],
        seed: ((prev.seed * 1103 + 7919) % 899999) + 10000,
      }));
    });
  };

  const handleInjectPeakAttack = () => {
    setVioCutawayActive(true);
    startTransition(() => {
      setConfig((prev) => ({
        ...prev,
        byzantine_count: Math.min(
          Math.max(4, prev.byzantine_count),
          Math.floor((prev.drone_count - 1) / 3),
        ),
        jamming: {
          ...prev.jamming,
          enabled: true,
          center: { x: 4, y: 38, z: -4 },
          radius_m: 32,
          power_dbm: 54,
          activation_step: 8,
        },
      }));
    });
  };

  const activeSector =
    Math.abs(config.jamming.center.x) < 2 && Math.abs(config.jamming.center.z) < 2
      ? 'center'
      : config.jamming.center.z < -15
        ? 'apex'
        : 'east';

  const analytics = simulation.analytics;

  return (
    <div className="stratos-shell">
      {/* Compact <= 50px Tactical Olive-Charcoal Masthead */}
      <header className="tactical-header">
        <div className="brand-cluster">
          <div className="brand-emblem" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 64 64" fill="none">
              <circle cx="32" cy="32" r="24" stroke="#34D399" strokeOpacity="0.55" strokeWidth="2.5" />
              <path d="M16 20 L48 44 M48 20 L16 44" stroke="#EDF3EE" strokeWidth="3.2" strokeLinecap="round" />
              <circle cx="16" cy="20" r="5.5" stroke="#34D399" strokeWidth="2.4" />
              <circle cx="48" cy="20" r="5.5" stroke="#38BDF8" strokeWidth="2.4" />
              <circle cx="16" cy="44" r="5.5" stroke="#38BDF8" strokeWidth="2.4" />
              <circle cx="48" cy="44" r="5.5" stroke="#34D399" strokeWidth="2.4" />
              <polygon points="32,23 38,32 32,41 26,32" fill="#34D399" />
            </svg>
          </div>
          <div className="brand-inline">
            <span className="brand-code">{t.appCode}</span>
            <h1 className="brand-title">{t.appTitle}</h1>
            <span className="engine-pill">{t.engineBadge}</span>
          </div>
        </div>

        <div className="header-right">
          <div className="live-strip" aria-label="Live C2 Telemetry">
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
              <span className="strip-label">{t.statusBar.lambda2}</span>
              <span className={`strip-val ${analytics.mesh_connected ? 'lime' : 'red'}`}>
                {analytics.algebraic_connectivity_lambda2.toFixed(2)}
              </span>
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
            className={`docs-launcher-btn ${docsOpen ? 'active' : ''}`}
            data-testid="project-docs-launcher"
            onPointerEnter={() => {
              void loadProjectDocsDrawer();
            }}
            onFocus={() => {
              void loadProjectDocsDrawer();
            }}
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: true } }),
              );
              void loadProjectDocsDrawer();
              setDocsOpen(true);
            }}
            aria-haspopup="dialog"
            aria-expanded={docsOpen}
            title={t.docs.launcherTitle}
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3 2.5h6.5L13 6v7.5H3V2.5Z"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M9.5 2.5V6H13M5.5 8.5h5M5.5 11h3.5"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
            </svg>
            <span>{t.docs.launcherLabel}</span>
          </button>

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

      <main className="stratos-main">
        {/* Hero Above-the-Fold Persistent 3D Alpine Canyon Stage (>= 64% x 600px) + C2 Deck */}
        <section className="airspace-layout" aria-label="3D Alpine Canyon Swarm Airspace">
          <Suspense
            fallback={<div className="loading-panel">INITIALIZING 3D ALPINE CANYON ENGINE...</div>}
          >
            <TacticalAirspaceScene
              drones={simulation.drones}
              uwbLinks={simulation.uwb_links}
              formation={deferredConfig.formation}
              jamming={deferredConfig.jamming}
              safetyRadiusM={deferredConfig.safety_radius_m}
              uwbRangeM={deferredConfig.uwb_range_m}
              liveMotion={liveMotion}
              showUwbLinks={showUwbLinks}
              showLidarAndWind={showLidarAndWind}
              vioCutawayActive={vioCutawayActive}
              atmospherePreset={atmospherePreset}
              cameraPreset={cameraPreset}
              selectedDroneIdx={selectedDroneIdx}
              cameraResetSignal={cameraResetSignal}
              externalPaused={showShortcuts || docsOpen}
              onCameraPresetChange={handleCameraPresetChange}
              onAtmosphereChange={handleAtmosphereChange}
              onVioCutawayToggle={handleVioCutawayToggle}
              onRepositionJammer={handleRepositionJammer}
              onToggleDroneByzantine={handleToggleDroneByzantine}
              t={t}
            />
          </Suspense>

          {/* Tactical Olive-Charcoal C2 Control Deck (Zero-Ellipsis EN & VI) */}
          <aside className="tactical-card control-deck" aria-label={t.controls.missionDeck}>
            <div className="card-heading" style={{ marginBottom: 0 }}>
              <h2 className="card-title">{t.controls.missionDeck}</h2>
              <span className={`badge ${config.jamming.enabled ? 'red' : 'lime'}`}>
                {config.jamming.enabled ? t.controls.jammingActive : t.controls.jammingStandby}
              </span>
            </div>

            <div className="control-section">
              <div className="control-label-row">
                <span>{t.controls.formationHeading}</span>
                <span className="control-val">{t.formations[config.formation].short}</span>
              </div>
              <div className="formation-grid">
                {FORMATIONS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`formation-btn ${config.formation === f ? 'active' : ''}`}
                    onClick={() => handlePresetConfigPatch({ formation: f })}
                  >
                    <span className="formation-code">{t.formations[f].short}</span>
                    <span className="formation-name">{t.formations[f].label}</span>
                  </button>
                ))}
              </div>
              <p className="formation-desc">{t.formations[config.formation].role}</p>
            </div>

            <div className="slider-pair">
              <div className="control-section">
                <div className="control-label-row">
                  <label htmlFor="fleet-slider">{t.controls.fleetSize}</label>
                  <span className="control-val">{config.drone_count}</span>
                </div>
                <input
                  id="fleet-slider"
                  type="range"
                  min={16}
                  max={64}
                  step={4}
                  value={config.drone_count}
                  onChange={(e) => {
                    const count = Number(e.target.value);
                    handleConfigPatch({
                      drone_count: count,
                      byzantine_count: Math.min(config.byzantine_count, Math.floor((count - 1) / 3)),
                    });
                  }}
                  className="tac-slider"
                />
              </div>

              <div className="control-section">
                <div className="control-label-row">
                  <label htmlFor="safety-slider">{t.controls.safetyEnvelope}</label>
                  <span className="control-val">{config.safety_radius_m.toFixed(1)}m</span>
                </div>
                <input
                  id="safety-slider"
                  type="range"
                  min={2.5}
                  max={7.5}
                  step={0.1}
                  value={config.safety_radius_m}
                  onChange={(e) => handleConfigPatch({ safety_radius_m: Number(e.target.value) })}
                  className="tac-slider"
                />
              </div>
            </div>

            <div className="control-section">
              <div className="control-label-row">
                <span>{t.controls.rfJammingDome}</span>
                <span className={`control-val ${config.jamming.enabled ? 'crimson-txt' : 'emerald-txt'}`}>
                  {config.jamming.power_dbm.toFixed(0)} dBm / {config.jamming.radius_m.toFixed(0)}m
                </span>
              </div>
              <div className="toggle-row">
                <button
                  type="button"
                  className={`tac-btn ${config.jamming.enabled ? 'red' : 'lime'}`}
                  onClick={() => handlePresetJammingPatch({ enabled: !config.jamming.enabled })}
                >
                  {config.jamming.enabled ? t.controls.jammingActive : t.controls.jammingStandby}
                </button>
                <button
                  type="button"
                  className={`tac-btn ${showUwbLinks ? 'cyan' : ''}`}
                  onClick={() => setShowUwbLinks((v) => !v)}
                >
                  {t.controls.uwbLinksToggle}
                </button>
                <button
                  type="button"
                  className={`tac-btn ${showLidarAndWind ? 'lime' : ''}`}
                  onClick={() => setShowLidarAndWind((v) => !v)}
                >
                  {t.controls.lidarWindToggle}
                </button>
              </div>
            </div>

            <div className="slider-pair">
              <div className="control-section">
                <div className="control-label-row">
                  <label htmlFor="jam-power-slider">{t.controls.jammerPower}</label>
                  <span className="control-val">{config.jamming.power_dbm.toFixed(0)} dBm</span>
                </div>
                <input
                  id="jam-power-slider"
                  type="range"
                  min={24}
                  max={60}
                  step={2}
                  value={config.jamming.power_dbm}
                  onChange={(e) => handleJammingPatch({ power_dbm: Number(e.target.value) })}
                  className="tac-slider"
                />
              </div>

              <div className="control-section">
                <div className="control-label-row">
                  <label htmlFor="jam-radius-slider">{t.controls.jammerRadius}</label>
                  <span className="control-val">{config.jamming.radius_m.toFixed(0)}m</span>
                </div>
                <input
                  id="jam-radius-slider"
                  type="range"
                  min={14}
                  max={42}
                  step={2}
                  value={config.jamming.radius_m}
                  onChange={(e) => handleJammingPatch({ radius_m: Number(e.target.value) })}
                  className="tac-slider"
                />
              </div>
            </div>

            <div className="control-section">
              <div className="control-label-row">
                <span>{t.controls.jammerSector}</span>
                <span className="control-val">
                  ({config.jamming.center.x}, {config.jamming.center.z})
                </span>
              </div>
              <div className="sector-pills">
                {JAM_SECTORS.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    className={`mini-pill ${activeSector === sec.id ? 'active' : ''}`}
                    onClick={() =>
                      handlePresetJammingPatch({ enabled: true, center: { x: sec.x, y: sec.y, z: sec.z } })
                    }
                  >
                    {sec.id === 'center'
                      ? t.controls.sectorCenter
                      : sec.id === 'east'
                        ? t.controls.sectorEast
                        : t.controls.sectorApex}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-section">
              <div className="control-label-row">
                <label htmlFor="byz-slider">{t.controls.byzantineSpoofers}</label>
                <span className="control-val">
                  {simulation.consensus.quarantined_nodes} / {simulation.consensus.max_byzantine_tolerable} max
                </span>
              </div>
              <input
                id="byz-slider"
                type="range"
                min={0}
                max={10}
                step={1}
                value={config.byzantine_count}
                onChange={(e) =>
                  handleConfigPatch({
                    byzantine_count: Number(e.target.value),
                    forced_byzantine_indices: [],
                  })
                }
                className="tac-slider"
              />
            </div>

            {/* Live Parity Readout Strip */}
            <div className="sidebar-parity-strip">
              <div className="parity-cell">
                <span className="parity-lbl">HUNGARIAN</span>
                <span className="parity-val cyan">-{analytics.hungarian_savings_pct.toFixed(1)}%</span>
              </div>
              <div className="parity-cell">
                <span className="parity-lbl">LAMBDA-2</span>
                <span className="parity-val lime">{analytics.algebraic_connectivity_lambda2.toFixed(2)}</span>
              </div>
              <div className="parity-cell">
                <span className="parity-lbl">CBF SAFE</span>
                <span className="parity-val lime">{analytics.cbf_safe_pairs_pct.toFixed(0)}%</span>
              </div>
            </div>

            <div className="toggle-row" style={{ marginTop: 'auto' }}>
              <button
                type="button"
                className={`tac-btn ${liveMotion ? 'lime' : 'amber'}`}
                onClick={() => setLiveMotion((v) => !v)}
              >
                {liveMotion ? t.controls.running : t.controls.paused}
              </button>
              <button type="button" className="tac-btn red" onClick={handleInjectPeakAttack}>
                {t.controls.injectByzantineBtn}
              </button>
              <button type="button" className="tac-btn" onClick={handleReseed}>
                {t.controls.reseedMission}
              </button>
            </div>
          </aside>
        </section>

        {/* Below-the-Fold Deep Labs — SINGLE 'workbench-deep' Lazy Chunk (Rule 5 <= 5 T=0 Chunks) */}
        <div ref={deepSentinelRef} style={{ minHeight: 880 }}>
          {deepWorkbenchMounted ? (
            <Suspense
              fallback={
                <div className="loading-panel" style={{ minHeight: 900 }}>
                  LOADING AUTONOMY WORKBENCH...
                </div>
              }
            >
              <WorkbenchDeepLabs
                config={deferredConfig}
                simulation={simulation}
                onInjectPeakAttack={handleInjectPeakAttack}
                t={t}
              />
            </Suspense>
          ) : (
            <div className="loading-panel" style={{ minHeight: 880 }}>
              SCROLL FOR DEEP AUTONOMY TELEMETRY &amp; MAVLINK EXPORT...
            </div>
          )}
        </div>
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

      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            isOpen={docsOpen}
            lang={lang}
            onClose={() => setDocsOpen(false)}
          />
        </Suspense>
      )}

      <footer className="stratos-footer">
        <span>{t.footer.architectureNote}</span>
        <span>{t.footer.deterministicParity}</span>
      </footer>
    </div>
  );
}
