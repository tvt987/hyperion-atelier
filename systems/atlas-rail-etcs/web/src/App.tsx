import { lazy, Suspense, startTransition, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { SwissStationHeader } from './components/SwissStationHeader';
import { resolveInitialApiMode } from './engine/apiClient';
import {
  computeBrakingCurve,
  computeCorridorCapacity,
  computeTimetableRecovery,
  DEFAULT_CONFIG,
  exportRailMl,
  FLEET_CATALOG,
  GOTTHARD_STATIONS,
} from './engine/etcsEngine';
import type {
  AdhesionMode,
  CameraPreset,
  CorridorSimulationConfig,
  DrawerTabId,
  InjectedIncident,
  Locale,
  SelectedSceneEntity,
  TrackClickTool,
} from './engine/types';
import type { RailActivityPhaseId } from './engine/railActivityDirector';
import { TRANSLATIONS } from './i18n/translations';

const CorridorScene3D = lazy(() => import('./components/CorridorScene3D'));
const WorkbenchDrawer = lazy(() => import('./components/WorkbenchDrawer'));
const ProjectDocsDrawer = lazy(() => import('./components/ProjectDocsDrawer'));

const DRAWER_ORDER: readonly DrawerTabId[] = ['braking', 'regen', 'timetable', 'export'];

export function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [config, setConfig] = useState<CorridorSimulationConfig>(DEFAULT_CONFIG);
  const [simConfig, setSimConfig] = useState<CorridorSimulationConfig>(DEFAULT_CONFIG);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('viaduct');
  const [clickTool, setClickTool] = useState<TrackClickTool>('inspect');
  const [activeIncident, setActiveIncident] = useState<InjectedIncident | null>(null);
  const [selectedEntity, setSelectedEntity] = useState<SelectedSceneEntity | null>(null);
  const [leftRailOpen, setLeftRailOpen] = useState<boolean>(true);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [activeDrawerTab, setActiveDrawerTab] = useState<DrawerTabId>('braking');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [activityPhase, setActivityPhase] = useState<RailActivityPhaseId>('cruise');
  const [autoCycleActivity, setAutoCycleActivity] = useState<boolean>(false);
  const [resetCameraToken, setResetCameraToken] = useState<number>(0);
  const [zoomRequest, setZoomRequest] = useState<{ token: number; factor: number }>({ token: 0, factor: 1 });
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);
  const [apiMode] = useState(() => resolveInitialApiMode());
  const deferredConfig = useDeferredValue(simConfig);

  const applyConfigUpdate = useCallback(
    (updater: (prev: CorridorSimulationConfig) => CorridorSimulationConfig) => {
      setConfig(updater);
      startTransition(() => {
        setSimConfig(updater);
      });
    },
    [],
  );

  // Pause background WebGL stage when modal/popover is open (v2 runtime hook)
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: showShortcuts || docsOpen } }),
    );
  }, [showShortcuts, docsOpen]);

  // Lazy ?replay= UNISIG Packet 15 proof verification (0 B T=0 delta unless ?replay= is present)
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
        if (cancelled || !res.valid || !p || p.appId !== 'atlas-rail-etcs') return;
        const s = p.params;
        applyConfigUpdate((prev) => ({
          ...prev,
          trainId:
            typeof s.trainId === 'string' && FLEET_CATALOG.some((tr) => tr.id === s.trainId)
              ? s.trainId
              : prev.trainId,
          etcsLevel: s.etcsLevel === 'L2' || s.etcsLevel === 'L3' ? s.etcsLevel : prev.etcsLevel,
          cruiseSpeedKmh:
            typeof s.cruiseSpeedKmh === 'number'
              ? Math.max(140, Math.min(350, s.cruiseSpeedKmh))
              : prev.cruiseSpeedKmh,
          targetSpeedKmh:
            typeof s.targetSpeedKmh === 'number'
              ? Math.max(0, Math.min(350, s.targetSpeedKmh))
              : prev.targetSpeedKmh,
          gradePermille:
            typeof s.gradePermille === 'number'
              ? Math.max(-25, Math.min(25, s.gradePermille))
              : prev.gradePermille,
          adhesionMode:
            s.adhesionMode === 'dry' || s.adhesionMode === 'wet' || s.adhesionMode === 'frost'
              ? s.adhesionMode
              : prev.adhesionMode,
        }));
      })
      .catch(() => {
        // Ignore malformed external tokens cleanly
      });
    return () => {
      cancelled = true;
    };
  }, [applyConfigUpdate]);

  const handleResetCamera = useCallback(() => {
    setResetCameraToken((n) => n + 1);
  }, []);

  const openDrawerTab = useCallback((tab: DrawerTabId) => {
    setActiveDrawerTab(tab);
    setDrawerOpen(true);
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
        setSelectedEntity(null);
        return;
      }
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        openDrawerTab(DRAWER_ORDER[Number(e.key) - 1]);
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
        setLocale((prev) => (prev === 'en' ? 'vi' : 'en'));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetCamera, openDrawerTab]);

  const t = TRANSLATIONS[locale];

  const updateConfig = useCallback(
    <K extends keyof CorridorSimulationConfig>(key: K, value: CorridorSimulationConfig[K]) => {
      applyConfigUpdate((prev) => ({ ...prev, [key]: value }));
    },
    [applyConfigUpdate],
  );

  const handleSelect3DEntity = useCallback(
    (entity: SelectedSceneEntity) => {
      setSelectedEntity(entity);
      const kmPos =
        entity.id === 'gotthard-north-portal'
          ? 78.0
          : entity.id === 'substation-25kv'
            ? 74.2
            : 76.4;

      if (clickTool === 'ebi') {
        setActiveIncident({
          id: `ebi-${Date.now()}`,
          kind: 'ebi',
          targetId: entity.id,
          targetLabel: entity.title,
          kmPosition: kmPos,
        });
        applyConfigUpdate((prev) => ({
          ...prev,
          targetSpeedKmh: 0,
          primaryDelayMin: Math.max(prev.primaryDelayMin, 11.5),
        }));
      } else if (clickTool === 'frost') {
        setActiveIncident({
          id: `frost-${Date.now()}`,
          kind: 'frost',
          targetId: entity.id,
          targetLabel: entity.title,
          kmPosition: kmPos,
        });
        applyConfigUpdate((prev) => ({ ...prev, adhesionMode: 'frost', gradePermille: -15.0 }));
      } else if (clickTool === 'tsr') {
        setActiveIncident({
          id: `tsr-${Date.now()}`,
          kind: 'tsr',
          targetId: entity.id,
          targetLabel: entity.title,
          kmPosition: kmPos,
          speedLimitKmh: 120,
        });
        applyConfigUpdate((prev) => ({ ...prev, targetSpeedKmh: 120 }));
      }
    },
    [clickTool, applyConfigUpdate],
  );

  const handleClearIncident = useCallback(() => {
    setActiveIncident(null);
    applyConfigUpdate((prev) => ({ ...prev, targetSpeedKmh: 0, adhesionMode: 'dry', gradePermille: 0 }));
  }, [applyConfigUpdate]);

  const handleResetBaseline = useCallback(() => {
    setActiveIncident(null);
    setSelectedEntity(null);
    setClickTool('inspect');
    setActivityPhase('cruise');
    setAutoCycleActivity(false);
    applyConfigUpdate(() => DEFAULT_CONFIG);
  }, [applyConfigUpdate]);

  const handleSelectActivityPhase = useCallback((phase: RailActivityPhaseId) => {
    startTransition(() => {
      setActivityPhase(phase);
      setAutoCycleActivity(false);
    });
  }, []);

  const handleToggleAutoCycle = useCallback(() => {
    startTransition(() => {
      setAutoCycleActivity((v) => !v);
    });
  }, []);

  const handleExitCabForTour = useCallback(() => {
    setCameraPreset('viaduct');
  }, []);

  const braking = useMemo(
    () =>
      computeBrakingCurve({
        trainId: deferredConfig.trainId,
        cruiseSpeedKmh: deferredConfig.cruiseSpeedKmh,
        targetSpeedKmh: Math.min(deferredConfig.targetSpeedKmh, deferredConfig.cruiseSpeedKmh),
        gradePermille: deferredConfig.gradePermille,
        adhesionMode: deferredConfig.adhesionMode,
        serviceDecelMs2: deferredConfig.serviceDecelMs2,
        emergencyDecelMs2: deferredConfig.emergencyDecelMs2,
        blockLengthM: deferredConfig.blockLengthM,
        etcsLevel: deferredConfig.etcsLevel,
      }),
    [deferredConfig],
  );

  const capacity = useMemo(
    () =>
      computeCorridorCapacity({
        trainId: deferredConfig.trainId,
        cruiseSpeedKmh: deferredConfig.cruiseSpeedKmh,
        gradePermille: deferredConfig.gradePermille,
        adhesionMode: deferredConfig.adhesionMode,
        serviceDecelMs2: deferredConfig.serviceDecelMs2,
        blockLengthM: deferredConfig.blockLengthM,
        dailyTrains: deferredConfig.dailyTrains,
        stopsPerTrip: deferredConfig.stopsPerTrip,
        corridorLengthKm: 180.0,
        gridReceptivity: deferredConfig.gridReceptivity,
      }),
    [deferredConfig],
  );

  const timetable = useMemo(
    () =>
      computeTimetableRecovery({
        trainId: deferredConfig.trainId,
        cruiseSpeedKmh: deferredConfig.cruiseSpeedKmh,
        gradePermille: deferredConfig.gradePermille,
        serviceDecelMs2: deferredConfig.serviceDecelMs2,
        blockLengthM: deferredConfig.blockLengthM,
        scheduledHeadwayMin: deferredConfig.scheduledHeadwayMin,
        disruptedTrainIndex: deferredConfig.disruptedTrainIndex,
        disruptionStationIndex: deferredConfig.disruptionStationIndex,
        primaryDelayMin: deferredConfig.primaryDelayMin,
      }),
    [deferredConfig],
  );

  const railMl = useMemo(
    () =>
      drawerOpen
        ? exportRailMl({
            trainId: deferredConfig.trainId,
            cruiseSpeedKmh: deferredConfig.cruiseSpeedKmh,
            gradePermille: deferredConfig.gradePermille,
            adhesionMode: deferredConfig.adhesionMode,
            serviceDecelMs2: deferredConfig.serviceDecelMs2,
            emergencyDecelMs2: deferredConfig.emergencyDecelMs2,
            blockLengthM: deferredConfig.blockLengthM,
            etcsLevel: deferredConfig.etcsLevel,
            primaryDelayMin: deferredConfig.primaryDelayMin,
            disruptedTrainIndex: deferredConfig.disruptedTrainIndex,
            disruptionStationIndex: deferredConfig.disruptionStationIndex,
            dailyTrains: deferredConfig.dailyTrains,
            gridReceptivity: deferredConfig.gridReceptivity,
          })
        : null,
    [drawerOpen, deferredConfig],
  );

  const lightingPreset =
    config.timeOfDayHours < 15.25 ? 'noon' : config.timeOfDayHours < 18.75 ? 'dusk' : 'night';

  return (
    <div className="sbb-shell">
      <SwissStationHeader
        t={t}
        locale={locale}
        onLocaleChange={setLocale}
        apiMode={apiMode}
        etcsLevel={config.etcsLevel}
        capacity={capacity}
        delayReductionPercent={timetable.delayReductionPercent}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        docsOpen={docsOpen}
        onToggleDocs={() => {
          setShowShortcuts(false);
          setDocsOpen((v) => !v);
        }}
        showShortcuts={showShortcuts}
        onToggleShortcuts={() => {
          setDocsOpen(false);
          setShowShortcuts((v) => !v);
        }}
      />

      <main className="mission-theater">
        {/* Left Collapsible Rolling Stock & Corridor Control Rail */}
        <aside
          className={`left-dispatch-rail ${leftRailOpen ? '' : 'is-collapsed'}`}
          aria-label={t.controls.title}
        >
          <div className="rail-head">
            <h2 className="rail-title">{t.controls.title}</h2>
            <button
              type="button"
              className="rail-collapse-btn"
              onClick={() => setLeftRailOpen((v) => !v)}
              aria-label={t.controls.toggleRail}
              data-testid="btn-toggle-left-rail"
            >
              {leftRailOpen ? '<' : '>'}
            </button>
          </div>

          {leftRailOpen && (
            <div className="rail-scroll">
              <div className="control-group">
                <label className="control-label-row" htmlFor="train-select">
                  <span>{t.controls.rollingStock}</span>
                </label>
                <select
                  id="train-select"
                  className="swiss-select"
                  value={config.trainId}
                  onChange={(e) => updateConfig('trainId', e.target.value)}
                >
                  {FLEET_CATALOG.map((train) => (
                    <option key={train.id} value={train.id}>
                      {train.name} ({train.massTonnes}t)
                    </option>
                  ))}
                </select>
              </div>

              <div className="control-group">
                <span className="control-label-row">{t.controls.signalingMode}</span>
                <div className="segmented-triple">
                  <button
                    type="button"
                    className={`seg-btn ${!config.abSplitCompare && config.etcsLevel === 'L3' ? 'active-emerald' : ''}`}
                    onClick={() => applyConfigUpdate((p) => ({ ...p, etcsLevel: 'L3', abSplitCompare: false }))}
                    data-testid="btn-mode-l3"
                  >
                    {t.controls.level3Short}
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${!config.abSplitCompare && config.etcsLevel === 'L2' ? 'active-cobalt' : ''}`}
                    onClick={() => applyConfigUpdate((p) => ({ ...p, etcsLevel: 'L2', abSplitCompare: false }))}
                    data-testid="btn-mode-l2"
                  >
                    {t.controls.level2Short}
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${config.abSplitCompare ? 'active-amber' : ''}`}
                    onClick={() => applyConfigUpdate((p) => ({ ...p, etcsLevel: 'L3', abSplitCompare: !p.abSplitCompare }))}
                    data-testid="btn-mode-ab"
                  >
                    {t.controls.abSplitShort}
                  </button>
                </div>
              </div>

              <div className="control-group">
                <span className="control-label-row">{t.controls.clickToolLabel}</span>
                <div className="segmented-quad">
                  {(['inspect', 'ebi', 'frost', 'tsr'] as const).map((tool) => (
                    <button
                      key={tool}
                      type="button"
                      className={`seg-btn ${clickTool === tool ? (tool === 'inspect' ? 'active-cobalt' : 'active-red') : ''}`}
                      onClick={() => setClickTool(tool)}
                      data-testid={`btn-tool-${tool}`}
                    >
                      {t.tools[tool]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="control-group">
                <div className="control-label-row">
                  <label htmlFor="speed-slider">{t.controls.cruiseSpeed}</label>
                  <span className="control-value tabular">{config.cruiseSpeedKmh.toFixed(0)} km/h</span>
                </div>
                <input
                  id="speed-slider"
                  type="range"
                  className="swiss-range"
                  min={140}
                  max={350}
                  step={5}
                  value={config.cruiseSpeedKmh}
                  onChange={(e) => updateConfig('cruiseSpeedKmh', Number(e.target.value))}
                />
              </div>

              <div className="control-group">
                <div className="control-label-row">
                  <label htmlFor="grade-slider">{t.controls.gradient}</label>
                  <span className="control-value tabular">
                    {config.gradePermille > 0 ? '+' : ''}
                    {config.gradePermille.toFixed(1)} ‰
                  </span>
                </div>
                <input
                  id="grade-slider"
                  type="range"
                  className="swiss-range"
                  min={-25}
                  max={25}
                  step={0.5}
                  value={config.gradePermille}
                  onChange={(e) => updateConfig('gradePermille', Number(e.target.value))}
                />
              </div>

              <div className="control-group">
                <span className="control-label-row">{t.controls.adhesion}</span>
                <div className="segmented-triple">
                  {(
                    [
                      ['dry', t.controls.adhesionDry],
                      ['wet', t.controls.adhesionWet],
                      ['frost', t.controls.adhesionFrost],
                    ] as Array<[AdhesionMode, string]>
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      className={`seg-btn ${config.adhesionMode === mode ? 'active-cobalt' : ''}`}
                      onClick={() => updateConfig('adhesionMode', mode)}
                      data-testid={`btn-adhesion-${mode}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="control-group">
                <div className="control-label-row">
                  <label htmlFor="service-decel-slider">{t.controls.serviceDecel}</label>
                  <span className="control-value tabular">{config.serviceDecelMs2.toFixed(2)} m/s^2</span>
                </div>
                <input
                  id="service-decel-slider"
                  type="range"
                  className="swiss-range"
                  min={0.6}
                  max={1.15}
                  step={0.05}
                  value={config.serviceDecelMs2}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    applyConfigUpdate((prev) => ({
                      ...prev,
                      serviceDecelMs2: val,
                      emergencyDecelMs2: Math.max(prev.emergencyDecelMs2, val + 0.15),
                    }));
                  }}
                />
              </div>

              <div className="control-group">
                <div className="control-label-row">
                  <label htmlFor="block-slider">{t.controls.fixedBlockLen}</label>
                  <span className="control-value tabular">{config.blockLengthM.toFixed(0)} m</span>
                </div>
                <input
                  id="block-slider"
                  type="range"
                  className="swiss-range"
                  min={1000}
                  max={3500}
                  step={100}
                  value={config.blockLengthM}
                  onChange={(e) => updateConfig('blockLengthM', Number(e.target.value))}
                />
              </div>

              <div className="control-group">
                <div className="control-label-row">
                  <label htmlFor="receptivity-slider">{t.controls.gridReceptivity}</label>
                  <span className="control-value tabular">{(config.gridReceptivity * 100).toFixed(0)}%</span>
                </div>
                <input
                  id="receptivity-slider"
                  type="range"
                  className="swiss-range"
                  min={0.45}
                  max={0.98}
                  step={0.01}
                  value={config.gridReceptivity}
                  onChange={(e) => updateConfig('gridReceptivity', Number(e.target.value))}
                />
              </div>

              <div className="control-group">
                <div className="control-label-row">
                  <label htmlFor="delay-slider">{t.controls.primaryDelay}</label>
                  <span className="control-value tabular crimson">+{config.primaryDelayMin.toFixed(1)}m</span>
                </div>
                <input
                  id="delay-slider"
                  type="range"
                  className="swiss-range"
                  min={0}
                  max={18}
                  step={0.5}
                  value={config.primaryDelayMin}
                  onChange={(e) => updateConfig('primaryDelayMin', Number(e.target.value))}
                />
              </div>

              <div className="control-group">
                <label className="control-label-row" htmlFor="station-select">
                  <span>{t.controls.disruptionStation}</span>
                </label>
                <select
                  id="station-select"
                  className="swiss-select"
                  value={config.disruptionStationIndex}
                  onChange={(e) => updateConfig('disruptionStationIndex', Number(e.target.value))}
                >
                  {GOTTHARD_STATIONS.slice(0, 4).map((st, idx) => (
                    <option key={st.code} value={idx}>
                      {st.code} - {st.name}
                    </option>
                  ))}
                </select>
              </div>

              <button type="button" className="reset-btn" onClick={handleResetBaseline}>
                {t.controls.resetDefaults}
              </button>
            </div>
          )}
        </aside>

        {/* Center Persistent Full-Bleed 3D Swiss Gotthard-Alpine Gorge Stage (NEVER UNMOUNTS!) */}
        <section className="center-stage-col" aria-label={t.scene3d.heading}>
          <Suspense fallback={<div className="stage-loading">Initializing Swiss Gotthard-Alpine 3D Twin...</div>}>
            <CorridorScene3D
              config={deferredConfig}
              braking={braking}
              capacity={capacity}
              cameraPreset={cameraPreset}
              isPlaying={isPlaying}
              activityPhase={activityPhase}
              autoCycleActivity={autoCycleActivity}
              onSelectActivityPhase={handleSelectActivityPhase}
              onSyncActivityPhase={setActivityPhase}
              onToggleAutoCycle={handleToggleAutoCycle}
              onExitCabForTour={handleExitCabForTour}
              audioSuppressed={docsOpen || showShortcuts}
              resetCameraToken={resetCameraToken}
              zoomRequest={zoomRequest}
              clickTool={clickTool}
              activeIncident={activeIncident}
              selectedEntity={selectedEntity}
              onSelectEntity={handleSelect3DEntity}
              onClearIncident={handleClearIncident}
              t={t}
            />
          </Suspense>
        </section>

        {/* Right Collapsible Engineering Lab Strip or Docked Drawer */}
        {!drawerOpen || !railMl ? (
          <nav className="right-collapsed-strip" aria-label="Open Engineering Lab">
            {DRAWER_ORDER.map((tab) => (
              <button
                key={tab}
                type="button"
                className="strip-tab-btn"
                onClick={() => openDrawerTab(tab)}
                data-testid={`open-lab-${tab}`}
              >
                {t.drawerTabs[tab]}
              </button>
            ))}
          </nav>
        ) : (
          <Suspense fallback={<aside className="right-workbench-drawer drawer-loading">Loading Lab...</aside>}>
            <WorkbenchDrawer
              activeTab={activeDrawerTab}
              onSelectTab={setActiveDrawerTab}
              onClose={() => setDrawerOpen(false)}
              config={config}
              braking={braking}
              capacity={capacity}
              timetable={timetable}
              railMl={railMl}
              activeIncident={activeIncident}
              onSelectTrain={(id) => updateConfig('trainId', id)}
              t={t}
            />
          </Suspense>
        )}
      </main>

      {/* Bottom Persistent Camera, Weather, Lighting & Overlay Command Bar */}
      <footer className="bottom-command-dock" role="contentinfo">
        <div className="dock-group" role="group" aria-label="Camera presets">
          {(
            [
              ['viaduct', t.scene3d.camViaduct],
              ['cab', t.scene3d.camCab],
              ['portal', t.scene3d.camPortal],
              ['gorge', t.scene3d.camGorge],
            ] as Array<[CameraPreset, string]>
          ).map(([cam, label]) => (
            <button
              key={cam}
              type="button"
              className={`dock-btn ${cameraPreset === cam ? 'active' : ''}`}
              onClick={() => setCameraPreset(cam)}
              data-testid={`btn-cam-${cam}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="dock-divider" />

        <div className="dock-group" role="group" aria-label="Alpine lighting presets">
          <button
            type="button"
            className={`dock-btn ${lightingPreset === 'noon' ? 'active-warm' : ''}`}
            onClick={() => updateConfig('timeOfDayHours', 12.5)}
            data-testid="btn-light-noon"
          >
            {t.scene3d.btnNoon}
          </button>
          <button
            type="button"
            className={`dock-btn ${lightingPreset === 'dusk' ? 'active-warm' : ''}`}
            onClick={() => updateConfig('timeOfDayHours', 17.25)}
            data-testid="btn-light-dusk"
          >
            {t.scene3d.btnDusk}
          </button>
          <button
            type="button"
            className={`dock-btn ${lightingPreset === 'night' ? 'active-warm' : ''}`}
            onClick={() => updateConfig('timeOfDayHours', 20.75)}
            data-testid="btn-light-night"
          >
            {t.scene3d.btnNight}
          </button>
          <input
            type="range"
            aria-label="Diurnal hour"
            className="dock-time-slider"
            min={6.25}
            max={21.5}
            step={0.25}
            value={config.timeOfDayHours}
            onChange={(e) => updateConfig('timeOfDayHours', Number(e.target.value))}
          />
        </div>

        <div className="dock-divider" />

        <div className="dock-group" role="group" aria-label="Analytical overlays">
          <button
            type="button"
            className={`dock-btn ${config.abSplitCompare ? 'active-emerald' : ''}`}
            onClick={() => updateConfig('abSplitCompare', !config.abSplitCompare)}
            data-testid="btn-dock-ab"
          >
            {t.scene3d.overlayAb}
          </button>
          <button
            type="button"
            className={`dock-btn ${config.showContours ? 'active-emerald' : ''}`}
            onClick={() => updateConfig('showContours', !config.showContours)}
            data-testid="btn-dock-contours"
          >
            {t.scene3d.overlayContours}
          </button>
          <button
            type="button"
            className={`dock-btn ${config.regenPulseActive ? 'active-emerald' : ''}`}
            onClick={() => updateConfig('regenPulseActive', !config.regenPulseActive)}
            data-testid="btn-dock-regen"
          >
            {t.scene3d.overlayRegen}
          </button>
        </div>

        <div className="dock-spacer" />

        <div className="dock-group">
          <button
            type="button"
            className="dock-btn"
            onClick={() => setZoomRequest((z) => ({ token: z.token + 1, factor: 0.85 }))}
            aria-label="Zoom in (Ctrl + Wheel)"
            title="Zoom in (Ctrl + Wheel)"
            data-testid="btn-zoom-in"
          >
            +
          </button>
          <button
            type="button"
            className="dock-btn"
            onClick={() => setZoomRequest((z) => ({ token: z.token + 1, factor: 1.18 }))}
            aria-label="Zoom out (Ctrl + Wheel)"
            title="Zoom out (Ctrl + Wheel)"
            data-testid="btn-zoom-out"
          >
            -
          </button>
          <button
            type="button"
            className="dock-btn"
            onClick={() => setIsPlaying((v) => !v)}
            data-testid="btn-play-pause"
          >
            {isPlaying ? t.scene3d.btnPause : t.scene3d.btnPlay}
          </button>
          <button type="button" className="dock-btn" onClick={handleResetCamera} data-testid="btn-reset-cam">
            {t.scene3d.btnResetCam}
          </button>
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

      <Suspense fallback={null}>
        {docsOpen && (
          <ProjectDocsDrawer
            isOpen={docsOpen}
            locale={locale}
            onClose={() => setDocsOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;
