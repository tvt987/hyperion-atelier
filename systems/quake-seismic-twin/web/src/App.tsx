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
  detectInitialApiMode,
  evaluateCoreSimulationMetrics,
  evaluateExportBundleOnly,
  fetchSimulationBundle,
  probeSameOriginHealth,
  type ApiConnectionMode,
  type SeismicSimulationBundle,
} from './engine/apiClient';
import type {
  DiurnalPresetId,
  SeismicCameraPreset,
  SeismicProbeMode,
} from './engine/seismicBasin3dEngine';
import {
  SCENARIO_PRESETS,
  type FaultType,
  type ScenarioPreset,
  type SeismicScenarioInput,
} from './engine/seismicPhysics';
import type { SeismicOverlayMode } from './graphics';
import { TRANSLATIONS, type DrawerPanelId, type Locale } from './i18n/translations';

const Seismic3DViewport = lazy(() => import('./components/Seismic3DViewport'));
const ObservatoryWorkbenchDrawer = lazy(() => import('./components/ObservatoryWorkbenchDrawer'));
const loadProjectDocsDrawer = () => import('./components/ProjectDocsDrawer');
const ProjectDocsDrawer = lazy(loadProjectDocsDrawer);

const DRAWER_KEYS: readonly DrawerPanelId[] = ['eew', 'lrb', 'compare', 'export'];
const CAMERA_PRESETS: readonly SeismicCameraPreset[] = ['basin', 'fault', 'lrb', 'aerial'];
const SKY_PRESETS: readonly DiurnalPresetId[] = ['dawn', 'coastal', 'golden', 'night'];
const OVERLAY_MODES: readonly SeismicOverlayMode[] = ['wavefield', 'shakemap', 'vs30', 'xray'];
const PROBE_MODES: readonly SeismicProbeMode[] = ['epicenter', 'station', 'inspect'];
const FAULT_TYPES: readonly FaultType[] = ['strike_slip', 'reverse', 'normal'];

export function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [activePresetId, setActivePresetId] = useState<ScenarioPreset['id']>('san_andreas');
  const [input, setInput] = useState<SeismicScenarioInput>(SCENARIO_PRESETS[0].input);
  const [simInput, setSimInput] = useState<SeismicScenarioInput>(SCENARIO_PRESETS[0].input);
  const [overlayMode, setOverlayMode] = useState<SeismicOverlayMode>('wavefield');
  const [probeMode, setProbeMode] = useState<SeismicProbeMode>('epicenter');
  const [cameraPreset, setCameraPreset] = useState<SeismicCameraPreset>('basin');
  const [diurnalPreset, setDiurnalPreset] = useState<DiurnalPresetId>('coastal');
  const [ruptureClockS, setRuptureClockS] = useState<number>(4.4);
  const [paused, setPaused] = useState(false);
  const [resetCameraToken, setResetCameraToken] = useState(0);
  const [leftRailOpen, setLeftRailOpen] = useState(true);
  const [activeDrawer, setActiveDrawer] = useState<DrawerPanelId | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [apiMode, setApiMode] = useState<ApiConnectionMode>(() => detectInitialApiMode());
  const [liveBundle, setLiveBundle] = useState<SeismicSimulationBundle | null>(null);

  const liveClockRef = useRef<number>(4.4);
  const dockClockRef = useRef<HTMLSpanElement | null>(null);
  const dockScrubberRef = useRef<HTMLInputElement | null>(null);
  const scrubTimerRef = useRef<number | null>(null);
  const deferredInput = useDeferredValue(simInput);
  const deferredClockS = useDeferredValue(ruptureClockS);

  useEffect(
    () => () => {
      if (scrubTimerRef.current !== null) {
        window.clearTimeout(scrubTimerRef.current);
      }
    },
    [],
  );

  // Pause background WebGL stage when modal/shortcuts/docs dialog is open (v2 runtime hook)
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: showShortcuts || docsOpen } }),
    );
  }, [showShortcuts, docsOpen]);

  // Idle prefetch of lazy Docs Reader strictly after initial 3D frame settles so click opens in <16ms
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => {
        void loadProjectDocsDrawer();
      }, { timeout: 2600 });
      return () => win.cancelIdleCallback?.(idleId);
    }
    const timer = window.setTimeout(() => {
      void loadProjectDocsDrawer();
    }, 2400);
    return () => window.clearTimeout(timer);
  }, []);

  // Lazy ?replay= QuakeML 1.2 proof verification (0 B T=0 delta unless ?replay= is present)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.search.includes('replay=')) return;
    const token = new URLSearchParams(window.location.search).get('replay');
    if (!token) return;
    let cancelled = false;
    void import('./engine/deterministicReplayCodec')
      .then(async ({ decodeAndVerifyReplayToken }) => {
        if (cancelled) return;
        const res = await decodeAndVerifyReplayToken(token);
        const p = res.payload;
        if (cancelled || !res.valid || !p || p.appId !== 'quake-seismic-twin') return;
        const s = p.params;
        startTransition(() => {
          setInput((prev) => {
            const next: SeismicScenarioInput = {
              ...prev,
              faultType:
                typeof s.faultType === 'string' && FAULT_TYPES.includes(s.faultType as FaultType)
                  ? (s.faultType as FaultType)
                  : prev.faultType,
              faultLengthKm:
                typeof s.faultLengthKm === 'number'
                  ? Math.max(10, Math.min(400, s.faultLengthKm))
                  : prev.faultLengthKm,
              faultWidthKm:
                typeof s.faultWidthKm === 'number'
                  ? Math.max(5, Math.min(120, s.faultWidthKm))
                  : prev.faultWidthKm,
              averageSlipM:
                typeof s.averageSlipM === 'number'
                  ? Math.max(0.2, Math.min(20, s.averageSlipM))
                  : prev.averageSlipM,
              focalDepthKm:
                typeof s.focalDepthKm === 'number'
                  ? Math.max(3, Math.min(65, s.focalDepthKm))
                  : prev.focalDepthKm,
              epicentralDistanceKm:
                typeof s.epicentralDistanceKm === 'number'
                  ? Math.max(5, Math.min(200, s.epicentralDistanceKm))
                  : prev.epicentralDistanceKm,
              vs30Ms:
                typeof s.vs30Ms === 'number'
                  ? Math.max(150, Math.min(1150, s.vs30Ms))
                  : prev.vs30Ms,
              stories:
                typeof s.stories === 'number'
                  ? Math.max(3, Math.min(24, Math.round(s.stories)))
                  : prev.stories,
              isolatorPeriodS:
                typeof s.isolatorPeriodS === 'number'
                  ? Math.max(1.8, Math.min(3.6, s.isolatorPeriodS))
                  : prev.isolatorPeriodS,
              isolatorDampingRatio:
                typeof s.isolatorDampingRatio === 'number'
                  ? Math.max(0.1, Math.min(0.32, s.isolatorDampingRatio))
                  : prev.isolatorDampingRatio,
            };
            setSimInput(next);
            return next;
          });
        });
      })
      .catch(() => {
        // Ignore malformed external tokens cleanly
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (apiMode === 'live-api') {
      void probeSameOriginHealth('live-api').then((info) => {
        if (info.mode !== 'live-api') {
          setApiMode('deterministic-twin');
        }
      });
    }
  }, [apiMode]);

  useEffect(() => {
    if (apiMode !== 'live-api') {
      setLiveBundle(null);
      return;
    }
    let cancelled = false;
    void fetchSimulationBundle(deferredInput, 'live-api').then((res) => {
      if (!cancelled) {
        if (res.mode !== 'live-api') setApiMode('deterministic-twin');
        setLiveBundle(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [apiMode, deferredInput]);

  const handleResetCamera = useCallback(() => {
    setCameraPreset('basin');
    setResetCameraToken((n) => n + 1);
  }, []);

  const handleOpenDrawer = useCallback((panel: DrawerPanelId) => {
    startTransition(() => {
      setRuptureClockS(Math.round(liveClockRef.current * 10) / 10);
      setActiveDrawer((prev) => (prev === panel ? null : panel));
    });
  }, []);

  const handleDirectorPhaseClock = useCallback((nextClockS: number) => {
    liveClockRef.current = nextClockS;
    startTransition(() => {
      setRuptureClockS(nextClockS);
    });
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
        setDocsOpen(false);
        setActiveDrawer(null);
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
        setActiveDrawer(DRAWER_KEYS[Number(e.key) - 1]);
        return;
      }
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        setPaused((v) => !v);
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        handleResetCamera();
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        setLocale((prev) => (prev === 'en' ? 'vi' : 'en'));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetCamera, docsOpen]);

  const t = TRANSLATIONS[locale];

  const coreMetrics = useMemo(
    () => evaluateCoreSimulationMetrics(deferredInput),
    [deferredInput],
  );
  const rupture = apiMode === 'live-api' && liveBundle ? liveBundle.rupture : coreMetrics.rupture;
  const eew = apiMode === 'live-api' && liveBundle ? liveBundle.eew : coreMetrics.eew;
  const isolation =
    apiMode === 'live-api' && liveBundle ? liveBundle.isolation : coreMetrics.isolation;

  const exportBundle = useMemo(() => {
    if (apiMode === 'live-api' && liveBundle) return liveBundle.exportBundle;
    if (activeDrawer === null) {
      return {
        eventId: '',
        momentMagnitude: coreMetrics.rupture.momentMagnitude,
        mmiRoman: coreMetrics.rupture.mmiRoman,
        pgaG: coreMetrics.rupture.pgaG,
        sha256Digest: '',
        quakemlSha256: '',
        quakemlXml: '',
        geojsonShakeMap: {
          type: 'FeatureCollection' as const,
          name: '',
          metadata: {
            generated_by: 'QuakeSeismic Twin v4.0',
            standard: 'RFC 7946 / USGS ShakeMap Compatible',
            event_id: '',
            moment_magnitude: coreMetrics.rupture.momentMagnitude,
          },
          features: [],
        },
      };
    }
    return evaluateExportBundleOnly(deferredInput, coreMetrics);
  }, [activeDrawer, apiMode, liveBundle, deferredInput, coreMetrics]);

  const handleSelectPreset = useCallback((preset: ScenarioPreset) => {
    if (scrubTimerRef.current !== null) {
      window.clearTimeout(scrubTimerRef.current);
      scrubTimerRef.current = null;
    }
    setActivePresetId(preset.id);
    setInput({ ...preset.input });
    liveClockRef.current = 13.2;
    startTransition(() => {
      setSimInput({ ...preset.input });
      setRuptureClockS(13.2);
    });
  }, []);

  const handleUpdateInput = useCallback((patch: Partial<SeismicScenarioInput>) => {
    setInput((prev) => {
      const next = { ...prev, ...patch };
      if (scrubTimerRef.current !== null) {
        window.clearTimeout(scrubTimerRef.current);
        scrubTimerRef.current = null;
      }
      if ('faultType' in patch && Object.keys(patch).length === 1) {
        startTransition(() => setSimInput(next));
      } else {
        scrubTimerRef.current = window.setTimeout(() => {
          scrubTimerRef.current = null;
          startTransition(() => setSimInput(next));
        }, 140);
      }
      return next;
    });
  }, []);

  const handleCrustInject = useCallback(
    (patch: Partial<SeismicScenarioInput>, restartWave = false) => {
      if (scrubTimerRef.current !== null) {
        window.clearTimeout(scrubTimerRef.current);
        scrubTimerRef.current = null;
      }
      setInput((prev) => {
        const next = { ...prev, ...patch };
        startTransition(() => {
          setSimInput(next);
          if (restartWave) {
            liveClockRef.current = 2.0;
            setRuptureClockS(2.0);
            setPaused(false);
          }
        });
        return next;
      });
    },
    [],
  );

  return (
    <div className="obs-shell">
      {/* Compact <= 50px Single-Row Observatory Masthead */}
      <header className="obs-masthead">
        <div className="obs-brand-compact">
          <div className="obs-logo-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M2 13h4l2-5 3 10 3-14 3 12 2-5 1.5 2H22"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h1 className="obs-title">{t.appTitle}</h1>
          <span className="obs-badge">{t.badgeStandard}</span>
        </div>

        <div className="obs-telemetry-ribbon" aria-label="Live Seismic Telemetry">
          <span className="obs-kpi-chip amber">Mw {rupture.momentMagnitude.toFixed(2)}</span>
          <span className="obs-kpi-chip coral">{rupture.pgaG.toFixed(3)}g</span>
          <span className="obs-kpi-chip">MMI {rupture.mmiRoman}</span>
          <span className="obs-kpi-chip indigo">EEW {eew.netWarningLeadS.toFixed(1)}s</span>
          <span className="obs-kpi-chip teal">LRB -{isolation.driftReductionPct.toFixed(0)}%</span>
        </div>

        <div className="obs-preset-strip" role="group" aria-label="Fault Scenarios">
          {SCENARIO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`preset-${preset.id}`}
              className={`obs-preset-btn ${activePresetId === preset.id ? 'active' : ''}`}
              onClick={() => handleSelectPreset(preset)}
            >
              {t.presetCodes[preset.id]}
            </button>
          ))}
        </div>

        <div className="obs-masthead-right">
          <span
            className={`obs-api-pill ${apiMode === 'live-api' ? 'live' : 'twin'}`}
            data-testid="api-mode-badge"
          >
            {apiMode === 'live-api' ? t.apiLive : t.apiDeterministic}
          </span>

          <button
            type="button"
            className={`obs-docs-launcher-btn ${docsOpen ? 'active' : ''}`}
            data-testid="project-docs-launcher"
            onPointerEnter={() => void loadProjectDocsDrawer()}
            onFocus={() => void loadProjectDocsDrawer()}
            onClick={() => {
              setShowShortcuts(false);
              setDocsOpen((v) => !v);
            }}
            aria-expanded={docsOpen}
            aria-haspopup="dialog"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M8 7h8M8 11h8M8 15h5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            <span>{t.docsLauncher}</span>
          </button>

          <button
            type="button"
            className="obs-icon-btn"
            data-testid="btn-toggle-shortcuts"
            onClick={() => setShowShortcuts((v) => !v)}
            aria-expanded={showShortcuts}
            title={t.shortcuts.title}
          >
            ?
          </button>

          <div className="obs-lang-toggle" role="group" aria-label="Language">
            <button
              type="button"
              data-testid="lang-en"
              className={`obs-lang-btn ${locale === 'en' ? 'active' : ''}`}
              onClick={() => setLocale('en')}
            >
              EN
            </button>
            <button
              type="button"
              data-testid="lang-vi"
              className={`obs-lang-btn ${locale === 'vi' ? 'active' : ''}`}
              onClick={() => setLocale('vi')}
            >
              VI
            </button>
          </div>
        </div>
      </header>

      {/* Persistent Archetype A3 Mission Command Theater (3D Canvas NEVER Unmounts!) */}
      <main className="obs-theater">
        {/* Left Collapsible Fault & Site Control Rail (258px) */}
        <aside
          className={`obs-left-rail ${leftRailOpen ? 'open' : 'collapsed'}`}
          aria-label={t.viewport.railTitle}
        >
          <div className="obs-rail-head">
            <span className="obs-rail-title">{t.viewport.railTitle}</span>
            <button
              type="button"
              data-testid="btn-collapse-left-rail"
              className="obs-rail-toggle-btn"
              onClick={() => setLeftRailOpen(false)}
            >
              {t.collapseRail}
            </button>
          </div>

          <div className="obs-rail-scroll">
            <div className="obs-rail-block">
              <div className="obs-rail-label">{t.viewport.probeTitle}</div>
              <div className="obs-seg-3">
                {PROBE_MODES.map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    data-testid={`probe-${pm}`}
                    className={`obs-seg-btn ${probeMode === pm ? 'active' : ''}`}
                    onClick={() => setProbeMode(pm)}
                  >
                    {t.viewport.probes[pm]}
                  </button>
                ))}
              </div>
            </div>

            <div className="obs-rail-block">
              <div className="obs-rail-label">{t.viewport.overlayTitle}</div>
              <div className="obs-seg-2">
                {OVERLAY_MODES.map((ov) => (
                  <button
                    key={ov}
                    type="button"
                    data-testid={`overlay-${ov}`}
                    className={`obs-seg-btn ${overlayMode === ov ? 'active' : ''}`}
                    onClick={() => startTransition(() => setOverlayMode(ov))}
                  >
                    {t.viewport.overlays[ov]}
                  </button>
                ))}
              </div>
            </div>

            <div className="obs-rail-block">
              <div className="obs-rail-label">{t.controls.faultMechanism}</div>
              <div className="obs-seg-3">
                {FAULT_TYPES.map((ft) => (
                  <button
                    key={ft}
                    type="button"
                    data-testid={`fault-${ft}`}
                    className={`obs-seg-btn ${input.faultType === ft ? 'active' : ''}`}
                    onClick={() => handleUpdateInput({ faultType: ft })}
                  >
                    {t.controls.faultTypes[ft]}
                  </button>
                ))}
              </div>
            </div>

            <div className="obs-rail-sliders">
              <label className="obs-rail-slider">
                <div className="obs-slider-head">
                  <span>{t.controls.faultLength}</span>
                  <span className="obs-slider-val">{input.faultLengthKm} km</span>
                </div>
                <input
                  type="range"
                  className="obs-range"
                  min={10}
                  max={400}
                  step={5}
                  value={input.faultLengthKm}
                  onChange={(e) => handleUpdateInput({ faultLengthKm: Number(e.target.value) })}
                />
              </label>

              <label className="obs-rail-slider">
                <div className="obs-slider-head">
                  <span>{t.controls.averageSlip}</span>
                  <span className="obs-slider-val">{input.averageSlipM.toFixed(1)} m</span>
                </div>
                <input
                  type="range"
                  className="obs-range"
                  min={0.2}
                  max={20}
                  step={0.2}
                  value={input.averageSlipM}
                  onChange={(e) => handleUpdateInput({ averageSlipM: Number(e.target.value) })}
                />
              </label>

              <label className="obs-rail-slider">
                <div className="obs-slider-head">
                  <span>{t.controls.focalDepth}</span>
                  <span className="obs-slider-val">{input.focalDepthKm} km</span>
                </div>
                <input
                  type="range"
                  className="obs-range"
                  min={3}
                  max={65}
                  step={1}
                  value={input.focalDepthKm}
                  onChange={(e) => handleUpdateInput({ focalDepthKm: Number(e.target.value) })}
                />
              </label>

              <label className="obs-rail-slider">
                <div className="obs-slider-head">
                  <span>{t.controls.epicentralDistance}</span>
                  <span className="obs-slider-val">{input.epicentralDistanceKm} km</span>
                </div>
                <input
                  type="range"
                  className="obs-range"
                  min={5}
                  max={200}
                  step={1}
                  value={input.epicentralDistanceKm}
                  onChange={(e) =>
                    handleUpdateInput({ epicentralDistanceKm: Number(e.target.value) })
                  }
                />
              </label>

              <label className="obs-rail-slider">
                <div className="obs-slider-head">
                  <span>{t.controls.vs30Soil}</span>
                  <span className="obs-slider-val">{input.vs30Ms} m/s</span>
                </div>
                <input
                  type="range"
                  className="obs-range"
                  min={150}
                  max={1150}
                  step={10}
                  value={input.vs30Ms}
                  onChange={(e) => handleUpdateInput({ vs30Ms: Number(e.target.value) })}
                />
              </label>

              <label className="obs-rail-slider">
                <div className="obs-slider-head">
                  <span>{t.controls.stories}</span>
                  <span className="obs-slider-val">{input.stories} F</span>
                </div>
                <input
                  type="range"
                  className="obs-range"
                  min={3}
                  max={24}
                  step={1}
                  value={input.stories}
                  onChange={(e) => handleUpdateInput({ stories: Number(e.target.value) })}
                />
              </label>

              <label className="obs-rail-slider">
                <div className="obs-slider-head">
                  <span>{t.controls.isolatorPeriod}</span>
                  <span className="obs-slider-val">{input.isolatorPeriodS.toFixed(2)} s</span>
                </div>
                <input
                  type="range"
                  className="obs-range"
                  min={1.8}
                  max={3.6}
                  step={0.05}
                  value={input.isolatorPeriodS}
                  onChange={(e) => handleUpdateInput({ isolatorPeriodS: Number(e.target.value) })}
                />
              </label>

              <label className="obs-rail-slider">
                <div className="obs-slider-head">
                  <span>{t.controls.isolatorDamping}</span>
                  <span className="obs-slider-val">
                    {(input.isolatorDampingRatio * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  className="obs-range"
                  min={0.1}
                  max={0.32}
                  step={0.01}
                  value={input.isolatorDampingRatio}
                  onChange={(e) =>
                    handleUpdateInput({ isolatorDampingRatio: Number(e.target.value) })
                  }
                />
              </label>
            </div>

            <div className="obs-mini-grid">
              <div className="obs-mini-tile">
                <span>{t.controls.seismicMoment}</span>
                <strong>{rupture.seismicMomentNm.toExponential(1)} N-m</strong>
              </div>
              <div className="obs-mini-tile">
                <span>{t.controls.stressDrop}</span>
                <strong>{rupture.stressDropMpa.toFixed(1)} MPa</strong>
              </div>
              <div className="obs-mini-tile">
                <span>{t.controls.radiatedEnergy}</span>
                <strong>{rupture.radiatedEnergyJ.toExponential(1)} J</strong>
              </div>
              <div className="obs-mini-tile">
                <span>{t.controls.soilClass}</span>
                <strong>{rupture.soilClassNehrp.split(' ')[0]} {rupture.soilClassNehrp.split(' ')[1]}</strong>
              </div>
            </div>
          </div>
        </aside>

        {!leftRailOpen && (
          <button
            type="button"
            data-testid="btn-expand-left-rail"
            className="obs-rail-expand-pill"
            onClick={() => setLeftRailOpen(true)}
          >
            {t.expandRail}
          </button>
        )}

        {/* Persistent Full-Bleed 3D Stratified Basin Canvas */}
        <div className="obs-stage-center">
          <Suspense fallback={<div className="obs-loading">Initializing 3D Crustal Basin...</div>}>
            <Seismic3DViewport
              input={deferredInput}
              rupture={rupture}
              eew={eew}
              isolation={isolation}
              overlayMode={overlayMode}
              probeMode={probeMode}
              cameraPreset={cameraPreset}
              diurnalPreset={diurnalPreset}
              ruptureClockS={ruptureClockS}
              liveClockRef={liveClockRef}
              dockClockRef={dockClockRef}
              dockScrubberRef={dockScrubberRef}
              paused={paused}
              docsOpen={docsOpen || showShortcuts}
              resetCameraToken={resetCameraToken}
              activeDrawer={activeDrawer}
              onCrustInject={handleCrustInject}
              onOpenDrawer={handleOpenDrawer}
              onDirectorPhaseClock={handleDirectorPhaseClock}
              t={t}
            />
          </Suspense>
        </div>

        {/* Collapsible Right Analytical Workbench Drawer (single lazy workbench-deep chunk) */}
        {activeDrawer !== null && (
          <Suspense fallback={<aside className="obs-right-drawer obs-loading">Loading Lab...</aside>}>
            <ObservatoryWorkbenchDrawer
              activePanel={activeDrawer}
              activePresetId={activePresetId}
              input={input}
              rupture={rupture}
              eew={eew}
              isolation={isolation}
              exportBundle={exportBundle}
              ruptureClockS={deferredClockS}
              onSelectPanel={(panel) => startTransition(() => setActiveDrawer(panel))}
              onClose={() => setActiveDrawer(null)}
              onUpdateInput={handleUpdateInput}
              onSelectPreset={handleSelectPreset}
              t={t}
            />
          </Suspense>
        )}
      </main>

      {/* Persistent 52px Bottom Rupture Scrubber, Camera & Diurnal Dock */}
      <footer className="obs-dock">
        <div className="obs-dock-group obs-dock-scrubber">
          <button
            type="button"
            data-testid="btn-play-pause"
            className="obs-dock-btn primary"
            onClick={() => {
              setPaused((v) => !v);
              startTransition(() => {
                setRuptureClockS(Math.round(liveClockRef.current * 10) / 10);
              });
            }}
          >
            {paused ? t.viewport.play : t.viewport.pause}
          </button>
          <button
            type="button"
            data-testid="btn-replay-rupture"
            className="obs-dock-btn"
            onClick={() => {
              liveClockRef.current = 0;
              setPaused(false);
              startTransition(() => setRuptureClockS(0));
            }}
          >
            {t.viewport.replay}
          </button>
          <input
            ref={dockScrubberRef}
            type="range"
            aria-label="Rupture Replay Time"
            data-testid="rupture-scrubber"
            className="obs-dock-range"
            min={0}
            max={45}
            step={0.2}
            defaultValue={ruptureClockS}
            onChange={(e) => {
              const v = Number(e.target.value);
              liveClockRef.current = v;
              setPaused(true);
              startTransition(() => setRuptureClockS(v));
            }}
          />
          <span ref={dockClockRef} className="obs-dock-clock">
            {t.viewport.waveClock}
            {ruptureClockS.toFixed(1)}s
          </span>
        </div>

        <div className="obs-dock-group" role="group" aria-label="Camera Presets">
          {CAMERA_PRESETS.map((cam) => (
            <button
              key={cam}
              type="button"
              data-testid={`cam-${cam}`}
              className={`obs-dock-btn ${cameraPreset === cam ? 'active' : ''}`}
              onClick={() => startTransition(() => setCameraPreset(cam))}
            >
              {t.viewport.cameras[cam]}
            </button>
          ))}
          <button
            type="button"
            data-testid="btn-reset-cam"
            className="obs-dock-btn"
            onClick={handleResetCamera}
          >
            {t.viewport.resetCam}
          </button>
        </div>

        <div className="obs-dock-group" role="group" aria-label="Diurnal Lighting">
          {SKY_PRESETS.map((sky) => (
            <button
              key={sky}
              type="button"
              data-testid={`sky-${sky}`}
              className={`obs-dock-btn ${diurnalPreset === sky ? 'active' : ''}`}
              onClick={() => startTransition(() => setDiurnalPreset(sky))}
            >
              {t.viewport.skyPresets[sky]}
            </button>
          ))}
        </div>
      </footer>

      {showShortcuts && (
        <aside className="shortcut-popover" role="dialog" aria-label={t.shortcuts.title}>
          <div className="shortcut-popover-head">
            <strong>{t.shortcuts.title}</strong>
            <button
              type="button"
              className="shortcut-close-btn"
              onClick={() => setShowShortcuts(false)}
            >
              ESC
            </button>
          </div>
          <ul className="shortcut-list">
            <li>
              <kbd>1-4</kbd>
              <span>{t.shortcuts.tabs}</span>
            </li>
            <li>
              <kbd>Space</kbd>
              <span>{t.shortcuts.playPause}</span>
            </li>
            <li>
              <kbd>R</kbd>
              <span>{t.shortcuts.resetCam}</span>
            </li>
            <li>
              <kbd>L</kbd>
              <span>{t.shortcuts.toggleLang}</span>
            </li>
            <li>
              <kbd>?</kbd>
              <span>{t.shortcuts.toggleHelp}</span>
            </li>
          </ul>
          <div className="shortcut-foot">{t.shortcuts.closeHint}</div>
        </aside>
      )}

      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            open={docsOpen}
            locale={locale}
            onClose={() => setDocsOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
