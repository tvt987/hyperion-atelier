import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ROBOTICS_PRESETS,
  computeJointDynamics,
  exportUrdfAndRos2,
  planTrajectory,
  solveInverseKinematics,
  type RoboticsPreset,
  type RoboticsScenarioInput,
  type SelectableWaypoint,
  type SolverMode,
} from './engine/roboticsEngine';
import { TRANSLATIONS, type Locale } from './i18n/translations';

const Robotics3DViewport = lazy(() => import('./components/Robotics3DViewport'));
const TrajectoryObstaclesTab = lazy(() => import('./components/TrajectoryObstaclesTab'));
const TorqueSingularityTab = lazy(() => import('./components/TorqueSingularityTab'));
const UrdfRos2ExportTab = lazy(() => import('./components/UrdfRos2ExportTab'));

type TabKey = 'arm3d' | 'trajectory' | 'torque' | 'exportUrdf';
const TAB_ORDER: readonly TabKey[] = ['arm3d', 'trajectory', 'torque', 'exportUrdf'];

export function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [activeTab, setActiveTab] = useState<TabKey>('arm3d');
  const [activePresetId, setActivePresetId] = useState<RoboticsPreset['id']>('cleanroom_pick');
  const [input, setInput] = useState<RoboticsScenarioInput>(ROBOTICS_PRESETS[0].input);
  const [paused, setPaused] = useState(false);
  const [resetCameraToken, setResetCameraToken] = useState(0);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const handleResetCamera = useCallback(() => {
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
        setActiveTab(TAB_ORDER[Number(e.key) - 1]);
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
  }, [handleResetCamera]);

  const t = TRANSLATIONS[locale];

  const ikResult = useMemo(
    () =>
      solveInverseKinematics({
        targetPosition: input.targetPosition,
        targetEulerDeg: input.targetEulerDeg,
        solverMode: input.solverMode,
        damping: input.damping,
        orientationWeight: input.orientationWeight,
      }),
    [
      input.targetPosition,
      input.targetEulerDeg,
      input.solverMode,
      input.damping,
      input.orientationWeight,
    ]
  );

  const trajectory = useMemo(
    () =>
      planTrajectory({
        startPosition: input.startPosition,
        goalPosition: input.goalPosition,
        obstacleCenter: input.obstacleCenter,
        obstacleRadiusM: input.obstacleRadiusM,
        safetyMarginM: input.safetyMarginM,
        durationS: input.durationS,
        samples: input.samples,
        profile: input.profile,
        payloadKg: input.payloadKg,
        solverMode: input.solverMode,
        damping: input.damping,
      }),
    [
      input.startPosition,
      input.goalPosition,
      input.obstacleCenter,
      input.obstacleRadiusM,
      input.safetyMarginM,
      input.durationS,
      input.samples,
      input.profile,
      input.payloadKg,
      input.solverMode,
      input.damping,
    ]
  );

  const dynamics = useMemo(
    () => computeJointDynamics(ikResult.jointsDeg, input.payloadKg, undefined, undefined, input.ambientTempC),
    [ikResult.jointsDeg, input.payloadKg, input.ambientTempC]
  );

  const exportBundle = useMemo(
    () => exportUrdfAndRos2(ikResult.jointsDeg, input.payloadKg, trajectory, input.robotName),
    [ikResult.jointsDeg, input.payloadKg, trajectory, input.robotName]
  );

  const handleSelectPreset = (preset: RoboticsPreset) => {
    setActivePresetId(preset.id);
    setInput({
      ...preset.input,
      targetPosition: [...preset.input.targetPosition],
      targetEulerDeg: [...preset.input.targetEulerDeg],
      startPosition: [...preset.input.startPosition],
      goalPosition: [...preset.input.goalPosition],
      obstacleCenter: [...preset.input.obstacleCenter],
    });
  };

  const handleUpdateInput = useCallback((patch: Partial<RoboticsScenarioInput>) => {
    setInput((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectWaypoint = useCallback((wp: SelectableWaypoint) => {
    setInput((prev) => ({
      ...prev,
      targetPosition: [...wp.position],
      targetEulerDeg: [...wp.eulerDeg],
    }));
  }, []);

  const updateTargetAxis = (axis: 0 | 1 | 2, val: number) => {
    const next: [number, number, number] = [...input.targetPosition];
    next[axis] = val;
    handleUpdateInput({ targetPosition: next });
  };

  const updateTargetYaw = (yawDeg: number) => {
    const next: [number, number, number] = [...input.targetEulerDeg];
    next[2] = yawDeg;
    handleUpdateInput({ targetEulerDeg: next });
  };

  const singStatus = ikResult.manipulability.singularityStatus;
  const liveDotClass =
    singStatus === 'critical' ? 'crit' : singStatus === 'caution' ? 'warn' : '';
  const peakTempC = Math.max(...dynamics.joints.map((j) => j.windingTempC));

  return (
    <div className="rob-shell">
      <header className="rob-header">
        <div className="rob-header-top">
          <div className="rob-brand">
            <div className="rob-logo-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 20h16M8 20v-5l6-6 4 3.5"
                  stroke="#FFFFFF"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="8" cy="15" r="2" fill="#FFFFFF" />
                <circle cx="14" cy="9" r="2" fill="#FFFFFF" />
                <circle cx="18" cy="12.5" r="2.2" fill="#34D399" />
              </svg>
            </div>
            <div className="rob-title-group">
              <div className="rob-title-row">
                <h1 className="rob-title">{t.appTitle}</h1>
                <span className="rob-badge">{t.badgeStandard}</span>
              </div>
              <p className="rob-subtitle">{t.appSubtitle}</p>
            </div>
          </div>

          <div className="rob-header-actions">
            <div className="rob-live-strip" aria-label="Live Robotics Telemetry">
              <span className={`rob-live-dot ${liveDotClass}`} />
              <span>
                ERR {ikResult.positionErrorMm.toFixed(2)}mm | w={ikResult.manipulability.yoshikawaW.toFixed(4)} |{' '}
                {dynamics.peakTorqueNm.toFixed(1)}Nm | CLR {(trajectory.minClearanceM * 1000).toFixed(0)}mm
              </span>
            </div>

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

            <div className="rob-lang-toggle" role="group" aria-label="Language toggle">
              <button
                type="button"
                className={`rob-lang-btn ${locale === 'en' ? 'active' : ''}`}
                onClick={() => setLocale('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={`rob-lang-btn ${locale === 'vi' ? 'active' : ''}`}
                onClick={() => setLocale('vi')}
              >
                VI
              </button>
            </div>
          </div>
        </div>

        <div className="rob-subbar">
          <nav className="rob-tabs" aria-label="Robotics Lab Modules">
            {(
              [
                ['arm3d', t.tabs.arm3d],
                ['trajectory', t.tabs.trajectory],
                ['torque', t.tabs.torque],
                ['exportUrdf', t.tabs.exportUrdf],
              ] as Array<[TabKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`rob-tab-btn ${activeTab === key ? 'active' : ''}`}
                onClick={() => setActiveTab(key)}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="rob-preset-row" aria-label={t.presetLabel}>
            <span className="rob-preset-label">{t.presetLabel}:</span>
            {ROBOTICS_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`rob-preset-btn ${activePresetId === preset.id ? 'active' : ''}`}
                onClick={() => handleSelectPreset(preset)}
              >
                {t.presets[preset.id]}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Primary KPI Strip */}
      <section className="rob-kpi-grid" aria-label="Key Robotics Telemetry">
        <article className="rob-kpi-card" style={{ '--kpi-accent': '#2563EB' } as React.CSSProperties}>
          <span className="rob-kpi-label">{t.kpis.ikResidual}</span>
          <span className="rob-kpi-value">{ikResult.positionErrorMm.toFixed(2)} mm</span>
          <span className="rob-kpi-meta">
            {ikResult.converged ? t.kpis.ikConverged : t.kpis.ikClamped} ({ikResult.iterations} iter)
          </span>
        </article>

        <article
          className="rob-kpi-card"
          style={
            {
              '--kpi-accent':
                singStatus === 'critical'
                  ? '#DC2626'
                  : singStatus === 'caution'
                    ? '#EA580C'
                    : '#059669',
            } as React.CSSProperties
          }
        >
          <span className="rob-kpi-label">{t.kpis.manipulability}</span>
          <span className="rob-kpi-value">{ikResult.manipulability.yoshikawaW.toFixed(4)}</span>
          <span className="rob-kpi-meta">
            {t.kpis.condNumber}: {ikResult.manipulability.conditionNumber.toFixed(1)} |{' '}
            {t.singularityLabels[singStatus]}
          </span>
        </article>

        <article
          className="rob-kpi-card"
          style={
            { '--kpi-accent': trajectory.collisionFree ? '#059669' : '#DC2626' } as React.CSSProperties
          }
        >
          <span className="rob-kpi-label">{t.kpis.clearance}</span>
          <span className="rob-kpi-value">{(trajectory.minClearanceM * 1000).toFixed(1)} mm</span>
          <span className="rob-kpi-meta">
            {trajectory.detourApplied ? t.kpis.detourActive : t.kpis.directPath}
          </span>
        </article>

        <article
          className="rob-kpi-card"
          style={
            {
              '--kpi-accent': dynamics.maxUtilizationPct >= 80 ? '#DC2626' : '#EA580C',
            } as React.CSSProperties
          }
        >
          <span className="rob-kpi-label">{t.kpis.peakTorque}</span>
          <span className="rob-kpi-value">{dynamics.peakTorqueNm.toFixed(1)} N.m</span>
          <span className="rob-kpi-meta">
            Util {dynamics.maxUtilizationPct.toFixed(0)}% | {t.kpis.thermalPeak}: {peakTempC.toFixed(1)} C
          </span>
        </article>

        <article className="rob-kpi-card" style={{ '--kpi-accent': '#2563EB' } as React.CSSProperties}>
          <span className="rob-kpi-label">{t.kpis.cycleDuration}</span>
          <span className="rob-kpi-value">{trajectory.durationS.toFixed(1)} s</span>
          <span className="rob-kpi-meta">
            {t.kpis.pathLength}: {trajectory.pathLengthM.toFixed(3)} m ({input.profile})
          </span>
        </article>
      </section>

      {/* Active Tab Content */}
      <main>
        <Suspense fallback={<div className="rob-loading-box">{t.loadingChunk}</div>}>
          {activeTab === 'arm3d' && (
            <div className="rob-main-grid">
              <Robotics3DViewport
                input={input}
                ikResult={ikResult}
                trajectory={trajectory}
                paused={paused}
                onTogglePaused={() => setPaused((v) => !v)}
                resetCameraToken={resetCameraToken}
                onResetCamera={handleResetCamera}
                onSelectWaypoint={handleSelectWaypoint}
                t={t}
              />

              <aside className="rob-card" aria-label={t.controls.panelTitle}>
                <h2 className="rob-card-title">{t.controls.panelTitle}</h2>
                <p className="rob-card-sub">{t.controls.panelSubtitle}</p>

                <div className="rob-control-stack" style={{ marginTop: 12 }}>
                  <div className="rob-control-group">
                    <span className="rob-control-row">{t.controls.solverMode}</span>
                    <div className="rob-segmented">
                      {(['dls', 'fabrik_hybrid'] as SolverMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          className={`rob-seg-btn ${input.solverMode === mode ? 'active' : ''}`}
                          onClick={() => handleUpdateInput({ solverMode: mode })}
                        >
                          {mode === 'dls' ? t.controls.solverDls : t.controls.solverFabrik}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="rob-control-group">
                    <span className="rob-control-row">
                      <span>{t.controls.targetX}</span>
                      <span className="rob-control-val">{input.targetPosition[0].toFixed(3)} m</span>
                    </span>
                    <input
                      type="range"
                      className="rob-range"
                      min={0.18}
                      max={0.82}
                      step={0.01}
                      value={input.targetPosition[0]}
                      onChange={(e) => updateTargetAxis(0, Number(e.target.value))}
                    />
                  </label>

                  <label className="rob-control-group">
                    <span className="rob-control-row">
                      <span>{t.controls.targetY}</span>
                      <span className="rob-control-val">{input.targetPosition[1].toFixed(3)} m</span>
                    </span>
                    <input
                      type="range"
                      className="rob-range"
                      min={-0.55}
                      max={0.55}
                      step={0.01}
                      value={input.targetPosition[1]}
                      onChange={(e) => updateTargetAxis(1, Number(e.target.value))}
                    />
                  </label>

                  <label className="rob-control-group">
                    <span className="rob-control-row">
                      <span>{t.controls.targetZ}</span>
                      <span className="rob-control-val">{input.targetPosition[2].toFixed(3)} m</span>
                    </span>
                    <input
                      type="range"
                      className="rob-range"
                      min={0.12}
                      max={0.84}
                      step={0.01}
                      value={input.targetPosition[2]}
                      onChange={(e) => updateTargetAxis(2, Number(e.target.value))}
                    />
                  </label>

                  <label className="rob-control-group">
                    <span className="rob-control-row">
                      <span>{t.controls.targetYaw}</span>
                      <span className="rob-control-val">{input.targetEulerDeg[2].toFixed(0)} deg</span>
                    </span>
                    <input
                      type="range"
                      className="rob-range"
                      min={-120}
                      max={120}
                      step={2}
                      value={input.targetEulerDeg[2]}
                      onChange={(e) => updateTargetYaw(Number(e.target.value))}
                    />
                  </label>

                  <label className="rob-control-group">
                    <span className="rob-control-row">
                      <span>{t.controls.dampingLambda}</span>
                      <span className="rob-control-val">{input.damping.toFixed(3)}</span>
                    </span>
                    <input
                      type="range"
                      className="rob-range"
                      min={0.01}
                      max={0.2}
                      step={0.005}
                      value={input.damping}
                      onChange={(e) => handleUpdateInput({ damping: Number(e.target.value) })}
                    />
                  </label>

                  <label className="rob-control-group">
                    <span className="rob-control-row">
                      <span>{t.controls.payloadMass}</span>
                      <span className="rob-control-val">{input.payloadKg.toFixed(1)} kg</span>
                    </span>
                    <input
                      type="range"
                      className="rob-range"
                      min={0}
                      max={10}
                      step={0.5}
                      value={input.payloadKg}
                      onChange={(e) => handleUpdateInput({ payloadKg: Number(e.target.value) })}
                    />
                  </label>

                  <div className="rob-control-group" style={{ marginTop: 4 }}>
                    <span className="rob-control-row">{t.controls.jointReadoutTitle}</span>
                    <div className="rob-joint-grid">
                      {ikResult.jointsDeg.map((deg, idx) => (
                        <div key={idx} className="rob-joint-cell">
                          <span className="rob-joint-id">J{idx + 1}</span>
                          <span className="rob-joint-deg">{deg.toFixed(1)} deg</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          )}

          {activeTab === 'trajectory' && (
            <TrajectoryObstaclesTab
              input={input}
              trajectory={trajectory}
              onUpdateInput={handleUpdateInput}
              t={t}
            />
          )}

          {activeTab === 'torque' && (
            <TorqueSingularityTab
              input={input}
              ikResult={ikResult}
              dynamics={dynamics}
              onUpdateInput={handleUpdateInput}
              t={t}
            />
          )}

          {activeTab === 'exportUrdf' && (
            <UrdfRos2ExportTab
              input={input}
              exportBundle={exportBundle}
              onUpdateInput={handleUpdateInput}
              t={t}
            />
          )}
        </Suspense>
      </main>

      <footer className="rob-footer">
        <span>{t.footerMeta}</span>
        <span>Precision Robotics Ceramic Daylight | 60 FPS WebGL Twin</span>
      </footer>

      {showShortcuts && (
        <div
          className="rob-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t.shortcuts.title}
          onClick={() => setShowShortcuts(false)}
        >
          <div className="rob-modal" onClick={(e) => e.stopPropagation()}>
            <div className="rob-viewport-toolbar">
              <div>
                <h2 className="rob-card-title">{t.shortcuts.title}</h2>
                <p className="rob-card-sub">{t.shortcuts.subtitle}</p>
              </div>
              <button
                type="button"
                className="rob-tool-btn"
                onClick={() => setShowShortcuts(false)}
              >
                {t.shortcuts.close}
              </button>
            </div>
            <ul className="rob-shortcut-list">
              <li className="rob-shortcut-item">
                <span>{t.shortcuts.keys.tabs}</span>
                <kbd>1 - 4</kbd>
              </li>
              <li className="rob-shortcut-item">
                <span>{t.shortcuts.keys.space}</span>
                <kbd>Space</kbd>
              </li>
              <li className="rob-shortcut-item">
                <span>{t.shortcuts.keys.reset}</span>
                <kbd>R</kbd>
              </li>
              <li className="rob-shortcut-item">
                <span>{t.shortcuts.keys.lang}</span>
                <kbd>L</kbd>
              </li>
              <li className="rob-shortcut-item">
                <span>{t.shortcuts.keys.help}</span>
                <kbd>?</kbd>
              </li>
              <li className="rob-shortcut-item">
                <span>{t.shortcuts.keys.esc}</span>
                <kbd>Esc</kbd>
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
