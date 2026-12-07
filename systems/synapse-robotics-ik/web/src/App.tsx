import { Suspense, lazy, startTransition, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ROBOTICS_PRESETS,
  SELECTABLE_WAYPOINTS,
  compareIkSolvers,
  computeJointDynamics,
  exportUrdfAndRos2,
  planTrajectory,
  solveInverseKinematics,
  type RoboticsPreset,
  type RoboticsScenarioInput,
  type SelectableWaypoint,
  type Vec3,
  type WaypointId,
} from './engine/roboticsEngine';
import { isLiveApiQueryEnabled, probeSameOriginApiHealth, type ApiConnectionMode } from './engine/apiClient';
import { TRANSLATIONS, type Locale } from './i18n/translations';
import type { CameraPreset, CleanroomLightingMode } from './graphics/cleanroomWorkcellEngine';
import type { ViewportInteractionTool } from './components/Robotics3DViewport';
import type { InspectorSection } from './components/RightCadInspector';

const Robotics3DViewport = lazy(() => import('./components/Robotics3DViewport'));
const KinematicTreePanel = lazy(() => import('./components/KinematicTreePanel'));
const TrajectoryOscilloscopeDock = lazy(() => import('./components/TrajectoryOscilloscopeDock'));
const RightCadInspector = lazy(() => import('./components/RightCadInspector'));
const loadProjectDocsDrawer = () => import('./components/ProjectDocsDrawer');
const ProjectDocsDrawer = lazy(loadProjectDocsDrawer);

const INSPECTOR_ORDER: readonly InspectorSection[] = [
  'ikDiff',
  'optimizer',
  'torqueT06',
  'exportCert',
];

export function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [lightingMode, setLightingMode] = useState<CleanroomLightingMode>('daylight');
  const [activePresetId, setActivePresetId] = useState<RoboticsPreset['id']>('cleanroom_pick');
  const [input, setInput] = useState<RoboticsScenarioInput>(ROBOTICS_PRESETS[0].input);
  const [apiMode, setApiMode] = useState<ApiConnectionMode>('deterministic-twin');

  // Persistent CAD/CAE Workbench States (3D Viewport NEVER unmounts!)
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [inspectorSection, setInspectorSection] = useState<InspectorSection>('ikDiff');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('cell');
  const [resetCameraToken, setResetCameraToken] = useState(0);
  const [paused, setPaused] = useState(false);
  const [playbackMode, setPlaybackMode] = useState<'sweep' | 'target'>('sweep');
  const [scrubProgress, setScrubProgress] = useState(0.42);
  const [thermalCutaway, setThermalCutaway] = useState(false);
  const [showSolverDiff, setShowSolverDiff] = useState(false);
  const [showEllipsoid, setShowEllipsoid] = useState(true);
  const [showSdfShell, setShowSdfShell] = useState(true);
  const [interactionTool, setInteractionTool] = useState<ViewportInteractionTool>('orbit');
  const [selectedJointIndex, setSelectedJointIndex] = useState<number | null>(null);
  const [activeWaypointId, setActiveWaypointId] = useState<WaypointId | null>('wp_inspect');
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);

  // Zero-error API probe: ONLY auto-probes when explicit ?api=live query flag is set
  useEffect(() => {
    if (!isLiveApiQueryEnabled()) return;
    let active = true;
    probeSameOriginApiHealth(1200).then((status) => {
      if (active) setApiMode(status.mode);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleOpenDocs = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: true } }));
    }
    void loadProjectDocsDrawer();
    setDocsOpen(true);
  }, []);

  const handleCloseDocs = useCallback(() => {
    setDocsOpen(false);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }));
    }
  }, []);

  const handleResetCamera = useCallback(() => {
    setCameraPreset('cell');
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
        if (docsOpen) handleCloseDocs();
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
        setInspectorSection(INSPECTOR_ORDER[Number(e.key) - 1]);
        setRightCollapsed(false);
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
      if (e.key === 't' || e.key === 'T') {
        setThermalCutaway((v) => !v);
        return;
      }
      if (e.key === 'd' || e.key === 'D') {
        setShowSolverDiff((v) => !v);
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        setLightingMode((m) => (m === 'daylight' ? 'nightshift' : 'daylight'));
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        setLocale((prev) => (prev === 'en' ? 'vi' : 'en'));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetCamera, docsOpen, handleCloseDocs]);

  const t = TRANSLATIONS[locale];

  // Wave 19E Zero-Lag INP Hardening: defer heavy IK/trajectory/dynamics solves so slider & button paints stay <16ms
  const deferredInput = useDeferredValue(input);
  const deferredShowSolverDiff = useDeferredValue(showSolverDiff);

  const solverComparison = useMemo(
    () =>
      compareIkSolvers({
        targetPosition: deferredInput.targetPosition,
        targetEulerDeg: deferredInput.targetEulerDeg,
        damping: deferredInput.damping,
        orientationWeight: deferredInput.orientationWeight,
      }),
    [
      deferredInput.targetPosition,
      deferredInput.targetEulerDeg,
      deferredInput.damping,
      deferredInput.orientationWeight,
    ]
  );

  const ikResult = useMemo(
    () =>
      deferredInput.solverMode === 'dls' ? solverComparison.dls : solverComparison.fabrikHybrid,
    [deferredInput.solverMode, solverComparison]
  );

  const ghostIkResult = useMemo(
    () =>
      deferredInput.solverMode === 'dls' ? solverComparison.fabrikHybrid : solverComparison.dls,
    [deferredInput.solverMode, solverComparison]
  );

  const trajectory = useMemo(
    () =>
      planTrajectory({
        startPosition: deferredInput.startPosition,
        goalPosition: deferredInput.goalPosition,
        obstacleCenter: deferredInput.obstacleCenter,
        obstacleRadiusM: deferredInput.obstacleRadiusM,
        safetyMarginM: deferredInput.safetyMarginM,
        durationS: deferredInput.durationS,
        samples: deferredInput.samples,
        profile: deferredInput.profile,
        payloadKg: deferredInput.payloadKg,
        solverMode: deferredInput.solverMode,
        damping: deferredInput.damping,
        ambientTempC: deferredInput.ambientTempC,
      }),
    [
      deferredInput.startPosition,
      deferredInput.goalPosition,
      deferredInput.obstacleCenter,
      deferredInput.obstacleRadiusM,
      deferredInput.safetyMarginM,
      deferredInput.durationS,
      deferredInput.samples,
      deferredInput.profile,
      deferredInput.payloadKg,
      deferredInput.solverMode,
      deferredInput.damping,
      deferredInput.ambientTempC,
    ]
  );

  const ghostTrajectory = useMemo(() => {
    if (!deferredShowSolverDiff) return null;
    const altSolver = deferredInput.solverMode === 'dls' ? 'fabrik_hybrid' : 'dls';
    return planTrajectory({
      startPosition: deferredInput.startPosition,
      goalPosition: deferredInput.goalPosition,
      obstacleCenter: deferredInput.obstacleCenter,
      obstacleRadiusM: deferredInput.obstacleRadiusM,
      safetyMarginM: deferredInput.safetyMarginM,
      durationS: deferredInput.durationS,
      samples: 25,
      profile: deferredInput.profile,
      payloadKg: deferredInput.payloadKg,
      solverMode: altSolver,
      damping: deferredInput.damping,
      ambientTempC: deferredInput.ambientTempC,
    });
  }, [
    deferredShowSolverDiff,
    deferredInput.solverMode,
    deferredInput.startPosition,
    deferredInput.goalPosition,
    deferredInput.obstacleCenter,
    deferredInput.obstacleRadiusM,
    deferredInput.safetyMarginM,
    deferredInput.durationS,
    deferredInput.profile,
    deferredInput.payloadKg,
    deferredInput.damping,
    deferredInput.ambientTempC,
  ]);

  const dynamics = useMemo(
    () =>
      computeJointDynamics(
        ikResult.jointsDeg,
        deferredInput.payloadKg,
        undefined,
        undefined,
        deferredInput.ambientTempC
      ),
    [ikResult.jointsDeg, deferredInput.payloadKg, deferredInput.ambientTempC]
  );

  const exportBundle = useMemo(
    () => exportUrdfAndRos2(ikResult.jointsDeg, deferredInput.payloadKg, trajectory, deferredInput.robotName),
    [ikResult.jointsDeg, deferredInput.payloadKg, trajectory, deferredInput.robotName]
  );

  const handleSelectPreset = useCallback((preset: RoboticsPreset) => {
    startTransition(() => {
      setActivePresetId(preset.id);
      setInput({
        ...preset.input,
        targetPosition: [...preset.input.targetPosition],
        targetEulerDeg: [...preset.input.targetEulerDeg],
        startPosition: [...preset.input.startPosition],
        goalPosition: [...preset.input.goalPosition],
        obstacleCenter: [...preset.input.obstacleCenter],
      });
    });
  }, []);

  const handleUpdateInput = useCallback((patch: Partial<RoboticsScenarioInput>) => {
    setInput((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectWaypoint = useCallback((wp: SelectableWaypoint) => {
    startTransition(() => {
      setActiveWaypointId(wp.id);
      setPlaybackMode('target');
      setInput((prev) => ({
        ...prev,
        targetPosition: [...wp.position],
        targetEulerDeg: [...wp.eulerDeg],
      }));
    });
  }, []);

  const handleStepNextWaypoint = useCallback(() => {
    const curIdx = SELECTABLE_WAYPOINTS.findIndex((w) => w.id === activeWaypointId);
    const nextWp = SELECTABLE_WAYPOINTS[(curIdx + 1) % SELECTABLE_WAYPOINTS.length];
    handleSelectWaypoint(nextWp);
  }, [activeWaypointId, handleSelectWaypoint]);

  const handleMoveTarget3D = useCallback((pos: Vec3) => {
    startTransition(() => {
      setActiveWaypointId(null);
      setPlaybackMode('target');
      setInput((prev) => ({ ...prev, targetPosition: pos }));
    });
  }, []);

  const handleMoveObstacle3D = useCallback((pos: Vec3) => {
    startTransition(() => {
      setInput((prev) => ({ ...prev, obstacleCenter: pos }));
    });
  }, []);

  const handleProbeApi = useCallback(() => {
    // Only fires network call if explicitly triggered in non-GitHub Pages runtime
    if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) {
      setApiMode('deterministic-twin');
      return;
    }
    probeSameOriginApiHealth(900).then((res) => setApiMode(res.mode));
  }, []);

  // Touch solveInverseKinematics import reference for clean tree verification
  void solveInverseKinematics;

  const singStatus = ikResult.manipulability.singularityStatus;
  const liveDotClass =
    singStatus === 'critical' ? 'crit' : singStatus === 'caution' ? 'warn' : '';

  return (
    <div className={`cad-workbench-root ${lightingMode === 'nightshift' ? 'theme-night' : 'theme-daylight'}`}>
      {/* Top Precision CAD/CAE Workcell Toolbar (50px compact!) */}
      <header className="cad-topbar">
        <div className="cad-brand-cluster">
          <div className="cad-logo-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 20h16M8 20v-5l6-6 4 3.5"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="8" cy="15" r="2" fill="#FFFFFF" />
              <circle cx="14" cy="9" r="2" fill="#FFFFFF" />
              <circle cx="18" cy="12.5" r="2.2" fill="#34D399" />
            </svg>
          </div>
          <div className="cad-brand-text">
            <h1 className="cad-title">{t.appTitle}</h1>
            <span className="cad-badge">{t.badgeStandard}</span>
          </div>
        </div>

        {/* Workcell Scenario Presets */}
        <div className="cad-preset-bar" role="group" aria-label={t.presetLabel}>
          {ROBOTICS_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`cad-preset-pill ${activePresetId === preset.id ? 'active' : ''}`}
              onClick={() => handleSelectPreset(preset)}
            >
              {t.presets[preset.id]}
            </button>
          ))}
        </div>

        {/* Camera Presets + Lighting Theme + Twin Status + Lang */}
        <div className="cad-topbar-right">
          <div className="cad-cam-group" role="group" aria-label="Camera Presets">
            {(
              [
                ['cell', t.viewport.camCell],
                ['wrist', t.viewport.camWrist],
                ['top', t.viewport.camTop],
                ['iso', t.viewport.camIso],
              ] as Array<[CameraPreset, string]>
            ).map(([presetKey, label]) => (
              <button
                key={presetKey}
                type="button"
                className={`cad-cam-btn ${cameraPreset === presetKey ? 'active' : ''}`}
                onClick={() => setCameraPreset(presetKey)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`cad-lighting-btn ${lightingMode === 'nightshift' ? 'night' : ''}`}
            onClick={() => setLightingMode((m) => (m === 'daylight' ? 'nightshift' : 'daylight'))}
            data-testid="toggle-lighting-mode"
          >
            {lightingMode === 'daylight' ? t.lightingNightShift : t.lightingDaylight}
          </button>

          <button
            type="button"
            className={`cad-api-badge ${apiMode === 'live' ? 'live' : 'twin'}`}
            onClick={handleProbeApi}
            title="API / Deterministic Twin Mode"
          >
            <span className={`cad-live-dot ${liveDotClass}`} />
            <span>{apiMode === 'live' ? t.apiModeLive : t.apiModeTwin}</span>
          </button>

          <button
            type="button"
            className={`cad-docs-launcher-btn ${docsOpen ? 'active' : ''}`}
            onPointerEnter={() => {
              void loadProjectDocsDrawer();
            }}
            onFocus={() => {
              void loadProjectDocsDrawer();
            }}
            onClick={handleOpenDocs}
            aria-haspopup="dialog"
            aria-expanded={docsOpen}
            title={t.docsLauncher}
            data-testid="project-docs-launcher"
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3.5 2h6l3 3v9a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M9.5 2v3h3M5.5 8.5h5M5.5 11.2h3.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
            <span>{t.docsLauncher}</span>
          </button>

          <button
            type="button"
            className={`cad-shortcut-btn ${showShortcuts ? 'active' : ''}`}
            onClick={() => setShowShortcuts((v) => !v)}
            aria-expanded={showShortcuts}
            title={`${t.shortcuts.title} (?)`}
          >
            <kbd>?</kbd>
          </button>

          <div className="cad-lang-toggle" role="group" aria-label="Language">
            <button
              type="button"
              className={locale === 'en' ? 'active' : ''}
              onClick={() => setLocale('en')}
            >
              EN
            </button>
            <button
              type="button"
              className={locale === 'vi' ? 'active' : ''}
              onClick={() => setLocale('vi')}
            >
              VI
            </button>
          </div>
        </div>
      </header>

      {/* Main Persistent CAD/CAE 3-Column Stage (Canvas NEVER unmounts!) */}
      <main className="cad-stage-grid">
        <Suspense fallback={<div className="cad-loading-rail" />}>
          <KinematicTreePanel
            collapsed={leftCollapsed}
            onToggleCollapse={() => setLeftCollapsed((v) => !v)}
            dynamics={dynamics}
            ikResult={ikResult}
            trajectory={trajectory}
            input={input}
            selectedJointIndex={selectedJointIndex}
            onSelectJoint={setSelectedJointIndex}
            activeWaypointId={activeWaypointId}
            onSelectWaypoint={handleSelectWaypoint}
            onStepNextWaypoint={handleStepNextWaypoint}
            onFocusObstacle={() => {
              setInteractionTool('drag-obstacle');
              setInspectorSection('ikDiff');
              setRightCollapsed(false);
            }}
            t={t}
          />
        </Suspense>

        <Suspense fallback={<div className="cad-loading-stage">{t.loadingChunk}</div>}>
          <Robotics3DViewport
            input={input}
            ikResult={ikResult}
            ghostIkResult={ghostIkResult}
            dynamics={dynamics}
            trajectory={trajectory}
            ghostTrajectory={ghostTrajectory}
            lightingMode={lightingMode}
            cameraPreset={cameraPreset}
            resetCameraToken={resetCameraToken}
            paused={paused}
            playbackMode={playbackMode}
            scrubProgress={scrubProgress}
            onScrubProgressChange={setScrubProgress}
            thermalCutaway={thermalCutaway}
            onToggleThermalCutaway={() => setThermalCutaway((v) => !v)}
            showSolverDiff={showSolverDiff}
            onToggleSolverDiff={() => setShowSolverDiff((v) => !v)}
            showEllipsoid={showEllipsoid}
            onToggleEllipsoid={() => setShowEllipsoid((v) => !v)}
            showSdfShell={showSdfShell}
            onToggleSdfShell={() => setShowSdfShell((v) => !v)}
            interactionTool={interactionTool}
            onChangeInteractionTool={setInteractionTool}
            selectedJointIndex={selectedJointIndex}
            onSelectJoint={setSelectedJointIndex}
            activeWaypointId={activeWaypointId}
            onSelectWaypoint={handleSelectWaypoint}
            onMoveTarget3D={handleMoveTarget3D}
            onMoveObstacle3D={handleMoveObstacle3D}
            onSelectCameraPreset={setCameraPreset}
            docsOpen={docsOpen}
            t={t}
          />
        </Suspense>

        <Suspense fallback={<div className="cad-loading-rail" />}>
          <RightCadInspector
            collapsed={rightCollapsed}
            onToggleCollapse={() => setRightCollapsed((v) => !v)}
            activeSection={inspectorSection}
            onChangeSection={(sec) => {
              startTransition(() => {
                setInspectorSection(sec);
                if (sec === 'ikDiff') {
                  setShowSolverDiff(true);
                }
              });
            }}
            input={input}
            onUpdateInput={handleUpdateInput}
            ikResult={ikResult}
            solverComparison={solverComparison}
            dynamics={dynamics}
            exportBundle={exportBundle}
            showSolverDiff={showSolverDiff}
            onToggleSolverDiff={() => setShowSolverDiff((v) => !v)}
            thermalCutaway={thermalCutaway}
            onToggleThermalCutaway={() => setThermalCutaway((v) => !v)}
            t={t}
          />
        </Suspense>
      </main>

      {/* Persistent Bottom Minimum-Jerk Trajectory Scrubber & 6-Axis Oscilloscope */}
      <Suspense fallback={<div className="cad-loading-dock" />}>
        <TrajectoryOscilloscopeDock
          trajectory={trajectory}
          profile={input.profile}
          onChangeProfile={(prof) => handleUpdateInput({ profile: prof })}
          paused={paused}
          onTogglePaused={() => setPaused((v) => !v)}
          playbackMode={playbackMode}
          onChangePlaybackMode={setPlaybackMode}
          scrubProgress={scrubProgress}
          onScrubProgressChange={setScrubProgress}
          selectedJointIndex={selectedJointIndex}
          onSelectJoint={setSelectedJointIndex}
          t={t}
        />
      </Suspense>

      {showShortcuts && (
        <div
          className="cad-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t.shortcuts.title}
          onClick={() => setShowShortcuts(false)}
        >
          <div className="cad-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cad-modal-head">
              <div>
                <h2>{t.shortcuts.title}</h2>
                <p>{t.shortcuts.subtitle}</p>
              </div>
              <button type="button" className="cad-chip-btn" onClick={() => setShowShortcuts(false)}>
                {t.shortcuts.close}
              </button>
            </div>
            <ul className="cad-shortcut-list">
              <li><span>{t.shortcuts.keys.tabs}</span><kbd>1 - 4</kbd></li>
              <li><span>{t.shortcuts.keys.space}</span><kbd>Space</kbd></li>
              <li><span>{t.shortcuts.keys.reset}</span><kbd>R</kbd></li>
              <li><span>{t.shortcuts.keys.thermal}</span><kbd>T</kbd></li>
              <li><span>{t.shortcuts.keys.diff}</span><kbd>D</kbd></li>
              <li><span>{t.shortcuts.keys.lighting}</span><kbd>N</kbd></li>
              <li><span>{t.shortcuts.keys.lang}</span><kbd>L</kbd></li>
              <li><span>{t.shortcuts.keys.help}</span><kbd>?</kbd></li>
              <li><span>{t.shortcuts.keys.esc}</span><kbd>Esc</kbd></li>
            </ul>
          </div>
        </div>
      )}
      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            open={docsOpen}
            onClose={handleCloseDocs}
            lightingMode={lightingMode}
            locale={locale}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
