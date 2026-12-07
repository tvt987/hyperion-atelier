import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  optimizeCycleSafetyMargin,
  type JointDynamicsResult,
  type RoboticsScenarioInput,
  type SolveIKResult,
  type SolverComparisonResult,
  type SolverMode,
  type UrdfRos2ExportBundle,
} from '../engine/roboticsEngine';
import type { Translations } from '../i18n/translations';

export type InspectorSection = 'ikDiff' | 'optimizer' | 'torqueT06' | 'exportCert';

export interface RightCadInspectorProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeSection: InspectorSection;
  onChangeSection: (section: InspectorSection) => void;
  input: RoboticsScenarioInput;
  onUpdateInput: (patch: Partial<RoboticsScenarioInput>) => void;
  ikResult: SolveIKResult;
  solverComparison: SolverComparisonResult;
  dynamics: JointDynamicsResult;
  exportBundle: UrdfRos2ExportBundle;
  showSolverDiff: boolean;
  onToggleSolverDiff: () => void;
  thermalCutaway: boolean;
  onToggleThermalCutaway: () => void;
  t: Translations;
}

type ExportSubTab = 'urdf' | 'yaml' | 'ros2' | 'dh' | 'report';

const RightCadInspector: React.FC<RightCadInspectorProps> = ({
  collapsed,
  onToggleCollapse,
  activeSection,
  onChangeSection,
  input,
  onUpdateInput,
  ikResult,
  solverComparison,
  dynamics,
  exportBundle,
  showSolverDiff,
  onToggleSolverDiff,
  thermalCutaway,
  onToggleThermalCutaway,
  t,
}) => {
  const [maxUtilLimitPct, setMaxUtilLimitPct] = useState(85);
  const [maxWindingTempC, setMaxWindingTempC] = useState(90);
  const [minClearanceMm, setMinClearanceMm] = useState(20);
  const [exportTab, setExportTab] = useState<ExportSubTab>('urdf');
  const [copied, setCopied] = useState(false);

  const deferredInput = useDeferredValue(input);
  const deferredMaxUtil = useDeferredValue(maxUtilLimitPct);
  const deferredMaxTemp = useDeferredValue(maxWindingTempC);
  const deferredMinClearance = useDeferredValue(minClearanceMm);

  const optimizerResult = useMemo(
    () =>
      optimizeCycleSafetyMargin({
        startPosition: deferredInput.startPosition,
        goalPosition: deferredInput.goalPosition,
        obstacleCenter: deferredInput.obstacleCenter,
        obstacleRadiusM: deferredInput.obstacleRadiusM,
        safetyMarginM: deferredInput.safetyMarginM,
        payloadKg: deferredInput.payloadKg,
        ambientTempC: deferredInput.ambientTempC,
        profile: deferredInput.profile,
        solverMode: deferredInput.solverMode,
        damping: deferredInput.damping,
        maxUtilLimitPct: deferredMaxUtil,
        maxWindingTempC: deferredMaxTemp,
        minClearanceMm: deferredMinClearance,
      }),
    [
      deferredInput.startPosition,
      deferredInput.goalPosition,
      deferredInput.obstacleCenter,
      deferredInput.obstacleRadiusM,
      deferredInput.safetyMarginM,
      deferredInput.payloadKg,
      deferredInput.ambientTempC,
      deferredInput.profile,
      deferredInput.solverMode,
      deferredInput.damping,
      deferredMaxUtil,
      deferredMaxTemp,
      deferredMinClearance,
    ]
  );

  const updateTargetAxis = (axis: 0 | 1 | 2, val: number) => {
    const next: [number, number, number] = [...input.targetPosition];
    next[axis] = val;
    onUpdateInput({ targetPosition: next });
  };

  const updateObstacleAxis = (axis: 0 | 1 | 2, val: number) => {
    const next: [number, number, number] = [...input.obstacleCenter];
    next[axis] = val;
    onUpdateInput({ obstacleCenter: next });
  };

  const updateTargetYaw = (yawDeg: number) => {
    const next: [number, number, number] = [...input.targetEulerDeg];
    next[2] = yawDeg;
    onUpdateInput({ targetEulerDeg: next });
  };

  const activeExportText =
    exportTab === 'urdf'
      ? exportBundle.urdfXml
      : exportTab === 'yaml'
        ? exportBundle.ros2MoveitYaml
        : exportTab === 'ros2'
          ? exportBundle.ros2MoveitJson
          : exportBundle.commissioningReportMd;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeExportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (collapsed) {
    return (
      <aside className="cad-rail-collapsed right" aria-label={t.controls.panelTitle}>
        <button
          type="button"
          className="cad-rail-toggle-btn"
          onClick={onToggleCollapse}
          aria-label="Expand Inspector"
          title="Expand Inspector"
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className="cad-rail-vertical-label">{t.controls.panelTitle}</span>
      </aside>
    );
  }

  const manip = dynamics.manipulability;
  const maxSigma = Math.max(1.2, ...manip.singularValues);

  return (
    <aside className="cad-right-inspector" aria-label={t.controls.panelTitle}>
      <div className="cad-panel-head">
        <span className="cad-panel-title">{t.controls.panelTitle}</span>
        <button
          type="button"
          className="cad-icon-btn"
          onClick={onToggleCollapse}
          aria-label="Collapse Inspector"
          title="Collapse Inspector"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      {/* Persistent Inspector Section Switcher (NEVER unmounts 3D canvas!) */}
      <div className="cad-inspector-tabs" role="tablist" aria-label="CAD Inspector Modules">
        {(
          [
            ['ikDiff', t.inspectorTabs.ikDiff],
            ['optimizer', t.inspectorTabs.optimizer],
            ['torqueT06', t.inspectorTabs.torqueT06],
            ['exportCert', t.inspectorTabs.exportCert],
          ] as Array<[InspectorSection, string]>
        ).map(([secKey, label]) => (
          <button
            key={secKey}
            type="button"
            role="tab"
            aria-selected={activeSection === secKey}
            className={`cad-insp-tab ${activeSection === secKey ? 'active' : ''}`}
            onClick={() => onChangeSection(secKey)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="cad-inspector-scroll">
        {/* SECTION 1: IK Controls + DLS vs FABRIK+DLS Hybrid A/B Solver Diff */}
        {activeSection === 'ikDiff' && (
          <div className="cad-insp-stack">
            <div className="cad-insp-block">
              <div className="cad-insp-block-head">
                <span>{t.controls.abDiffTitle}</span>
                <button
                  type="button"
                  className={`cad-chip-btn ${showSolverDiff ? 'active-diff' : ''}`}
                  onClick={onToggleSolverDiff}
                >
                  {t.controls.abToggleGhost}
                </button>
              </div>
              <div className="cad-ab-table">
                <div className="cad-ab-row head">
                  <span>Metric</span>
                  <span>DLS LM</span>
                  <span>FABRIK+DLS</span>
                </div>
                <div className="cad-ab-row">
                  <span>{t.controls.abResidual}</span>
                  <span>{solverComparison.dls.positionErrorMm.toFixed(2)}mm</span>
                  <span>{solverComparison.fabrikHybrid.positionErrorMm.toFixed(2)}mm</span>
                </div>
                <div className="cad-ab-row">
                  <span>{t.controls.abIterations}</span>
                  <span>{solverComparison.dls.iterations}</span>
                  <span>{solverComparison.fabrikHybrid.iterations}</span>
                </div>
                <div className="cad-ab-row">
                  <span>{t.controls.abCondK}</span>
                  <span>{solverComparison.dls.manipulability.conditionNumber.toFixed(1)}</span>
                  <span>{solverComparison.fabrikHybrid.manipulability.conditionNumber.toFixed(1)}</span>
                </div>
                <div className="cad-ab-row">
                  <span>{t.controls.abYoshikawa}</span>
                  <span>{solverComparison.dls.manipulability.yoshikawaW.toFixed(4)}</span>
                  <span>{solverComparison.fabrikHybrid.manipulability.yoshikawaW.toFixed(4)}</span>
                </div>
              </div>
              <div className="cad-ab-footer">
                <span>
                  {t.controls.abMaxJointDelta}: <strong>{solverComparison.maxJointDeltaDeg.toFixed(1)} deg</strong>
                </span>
                <span className="cad-rec-pill">
                  {t.controls.abRecommended}:{' '}
                  {solverComparison.recommendedSolver === 'dls' ? 'DLS' : 'FABRIK'}
                </span>
              </div>
            </div>

            <div className="cad-insp-block">
              <span className="cad-insp-label">{t.controls.solverMode}</span>
              <div className="cad-segmented">
                {(['dls', 'fabrik_hybrid'] as SolverMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`cad-seg-btn ${input.solverMode === mode ? 'active' : ''}`}
                    onClick={() => onUpdateInput({ solverMode: mode })}
                  >
                    {mode === 'dls' ? t.controls.solverDls : t.controls.solverFabrik}
                  </button>
                ))}
              </div>
            </div>

            <div className="cad-insp-block">
              <span className="cad-insp-label">{t.controls.targetSection}</span>
              <label className="cad-slider-field">
                <span>
                  {t.controls.targetX} <strong>{input.targetPosition[0].toFixed(3)}</strong>
                </span>
                <input
                  type="range"
                  min={0.18}
                  max={0.82}
                  step={0.01}
                  value={input.targetPosition[0]}
                  onChange={(e) => updateTargetAxis(0, Number(e.target.value))}
                />
              </label>
              <label className="cad-slider-field">
                <span>
                  {t.controls.targetY} <strong>{input.targetPosition[1].toFixed(3)}</strong>
                </span>
                <input
                  type="range"
                  min={-0.55}
                  max={0.55}
                  step={0.01}
                  value={input.targetPosition[1]}
                  onChange={(e) => updateTargetAxis(1, Number(e.target.value))}
                />
              </label>
              <label className="cad-slider-field">
                <span>
                  {t.controls.targetZ} <strong>{input.targetPosition[2].toFixed(3)}</strong>
                </span>
                <input
                  type="range"
                  min={0.12}
                  max={0.84}
                  step={0.01}
                  value={input.targetPosition[2]}
                  onChange={(e) => updateTargetAxis(2, Number(e.target.value))}
                />
              </label>
              <label className="cad-slider-field">
                <span>
                  {t.controls.targetYaw} <strong>{input.targetEulerDeg[2].toFixed(0)} deg</strong>
                </span>
                <input
                  type="range"
                  min={-120}
                  max={120}
                  step={2}
                  value={input.targetEulerDeg[2]}
                  onChange={(e) => updateTargetYaw(Number(e.target.value))}
                />
              </label>
              <label className="cad-slider-field">
                <span>
                  {t.controls.dampingLambda} <strong>{input.damping.toFixed(3)}</strong>
                </span>
                <input
                  type="range"
                  min={0.01}
                  max={0.2}
                  step={0.005}
                  value={input.damping}
                  onChange={(e) => onUpdateInput({ damping: Number(e.target.value) })}
                />
              </label>
            </div>

            <div className="cad-insp-block">
              <span className="cad-insp-label">{t.controls.obstacleSection}</span>
              <div className="cad-slider-row-2">
                <label className="cad-slider-field">
                  <span>
                    {t.controls.obsX} <strong>{input.obstacleCenter[0].toFixed(2)}</strong>
                  </span>
                  <input
                    type="range"
                    min={0.20}
                    max={0.68}
                    step={0.01}
                    value={input.obstacleCenter[0]}
                    onChange={(e) => updateObstacleAxis(0, Number(e.target.value))}
                  />
                </label>
                <label className="cad-slider-field">
                  <span>
                    {t.controls.obsY} <strong>{input.obstacleCenter[1].toFixed(2)}</strong>
                  </span>
                  <input
                    type="range"
                    min={-0.32}
                    max={0.32}
                    step={0.01}
                    value={input.obstacleCenter[1]}
                    onChange={(e) => updateObstacleAxis(1, Number(e.target.value))}
                  />
                </label>
              </div>
              <div className="cad-slider-row-2">
                <label className="cad-slider-field">
                  <span>
                    {t.controls.obstacleRadius} <strong>{(input.obstacleRadiusM * 1000).toFixed(0)}mm</strong>
                  </span>
                  <input
                    type="range"
                    min={0.04}
                    max={0.20}
                    step={0.005}
                    value={input.obstacleRadiusM}
                    onChange={(e) => onUpdateInput({ obstacleRadiusM: Number(e.target.value) })}
                  />
                </label>
                <label className="cad-slider-field">
                  <span>
                    {t.controls.safetyMargin} <strong>{(input.safetyMarginM * 1000).toFixed(0)}mm</strong>
                  </span>
                  <input
                    type="range"
                    min={0.01}
                    max={0.10}
                    step={0.005}
                    value={input.safetyMarginM}
                    onChange={(e) => onUpdateInput({ safetyMarginM: Number(e.target.value) })}
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 2: Payload (0.5-12 kg) & Cycle-Time Safety-Margin Optimizer */}
        {activeSection === 'optimizer' && (
          <div className="cad-insp-stack">
            <div className="cad-insp-block">
              <div className="cad-insp-block-head">
                <span>{t.optimizer.title}</span>
                <span
                  className={`cad-tree-pill ${optimizerResult.allConstraintsSatisfied ? 'safe' : 'danger'}`}
                >
                  {optimizerResult.allConstraintsSatisfied
                    ? t.optimizer.feasibleBadge
                    : t.optimizer.constrainedBadge}
                </span>
              </div>
              <p className="cad-insp-sub">{t.optimizer.subtitle}</p>

              <label className="cad-slider-field">
                <span>
                  {t.controls.payloadMass} <strong>{input.payloadKg.toFixed(1)} kg</strong>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={12.0}
                  step={0.5}
                  value={input.payloadKg}
                  onChange={(e) => onUpdateInput({ payloadKg: Number(e.target.value) })}
                />
              </label>

              <label className="cad-slider-field">
                <span>
                  {t.controls.ambientTemp} <strong>{input.ambientTempC.toFixed(0)} C</strong>
                </span>
                <input
                  type="range"
                  min={18}
                  max={48}
                  step={1}
                  value={input.ambientTempC}
                  onChange={(e) => onUpdateInput({ ambientTempC: Number(e.target.value) })}
                />
              </label>

              <div className="cad-slider-row-2">
                <label className="cad-slider-field">
                  <span>
                    {t.optimizer.maxUtilLabel} <strong>{maxUtilLimitPct}%</strong>
                  </span>
                  <input
                    type="range"
                    min={50}
                    max={98}
                    step={1}
                    value={maxUtilLimitPct}
                    onChange={(e) => setMaxUtilLimitPct(Number(e.target.value))}
                  />
                </label>
                <label className="cad-slider-field">
                  <span>
                    {t.optimizer.maxTempLabel} <strong>{maxWindingTempC}C</strong>
                  </span>
                  <input
                    type="range"
                    min={65}
                    max={105}
                    step={1}
                    value={maxWindingTempC}
                    onChange={(e) => setMaxWindingTempC(Number(e.target.value))}
                  />
                </label>
              </div>

              <label className="cad-slider-field">
                <span>
                  {t.optimizer.minClearanceLabel} <strong>{minClearanceMm} mm</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={80}
                  step={5}
                  value={minClearanceMm}
                  onChange={(e) => setMinClearanceMm(Number(e.target.value))}
                />
              </label>

              <div className="cad-opt-highlight">
                <div>
                  <span className="cad-opt-lbl">{t.optimizer.optimalCycleLabel}</span>
                  <strong className="cad-opt-val">{optimizerResult.optimalDurationS.toFixed(1)} s</strong>
                  <span className="cad-opt-meta">
                    {optimizerResult.optimalPeakTorqueNm.toFixed(1)} Nm |{' '}
                    {optimizerResult.optimalMaxUtilPct.toFixed(0)}% |{' '}
                    {optimizerResult.optimalPeakTempC.toFixed(1)}C
                  </span>
                </div>
                <button
                  type="button"
                  className="cad-apply-opt-btn"
                  onClick={() => onUpdateInput({ durationS: optimizerResult.optimalDurationS })}
                >
                  {t.optimizer.applyOptimalBtn}
                </button>
              </div>
            </div>

            {/* Pareto Frontier SVG Chart */}
            <div className="cad-insp-block">
              <span className="cad-insp-label">{t.optimizer.frontierChartTitle}</span>
              <svg viewBox="0 0 264 114" className="cad-mini-svg" role="img" aria-label={t.optimizer.frontierChartTitle}>
                <line x1="28" y1="12" x2="28" y2="92" stroke="#64748b" strokeWidth="1" />
                <line x1="28" y1="92" x2="254" y2="92" stroke="#64748b" strokeWidth="1" />
                <line
                  x1="28"
                  y1={92 - (maxUtilLimitPct / 120) * 78}
                  x2="254"
                  y2={92 - (maxUtilLimitPct / 120) * 78}
                  stroke="#ea580c"
                  strokeWidth="1.2"
                  strokeDasharray="4 3"
                />
                <polyline
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2"
                  points={optimizerResult.candidates
                    .map((c, idx) => {
                      const x = 36 + (idx / Math.max(1, optimizerResult.candidates.length - 1)) * 208;
                      const y = 92 - (Math.min(120, c.maxUtilizationPct) / 120) * 78;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
                {optimizerResult.candidates.map((c, idx) => {
                  const x = 36 + (idx / Math.max(1, optimizerResult.candidates.length - 1)) * 208;
                  const y = 92 - (Math.min(120, c.maxUtilizationPct) / 120) * 78;
                  const isOpt = c.durationS === optimizerResult.optimalDurationS;
                  return (
                    <g key={c.durationS}>
                      <circle
                        cx={x}
                        cy={y}
                        r={isOpt ? 5 : 3.2}
                        fill={isOpt ? '#10b981' : c.feasible ? '#2563eb' : '#dc2626'}
                        stroke="#ffffff"
                        strokeWidth={isOpt ? 1.5 : 0.8}
                      />
                      <text x={x} y="106" textAnchor="middle" fontSize="8.5" fontFamily="monospace" fill="#64748b">
                        {c.durationS.toFixed(1)}s
                      </text>
                    </g>
                  );
                })}
                <text x="24" y="18" textAnchor="end" fontSize="8.5" fontFamily="monospace" fill="#64748b">
                  120%
                </text>
                <text x="24" y="94" textAnchor="end" fontSize="8.5" fontFamily="monospace" fill="#64748b">
                  0%
                </text>
              </svg>

              <div className="cad-opt-table">
                <div className="cad-opt-trow head">
                  <span>{t.optimizer.colDur}</span>
                  <span>{t.optimizer.colTorque}</span>
                  <span>{t.optimizer.colUtil}</span>
                  <span>{t.optimizer.colTemp}</span>
                  <span>{t.optimizer.colScore}</span>
                </div>
                {optimizerResult.candidates.map((c) => (
                  <button
                    key={c.durationS}
                    type="button"
                    className={`cad-opt-trow ${c.durationS === optimizerResult.optimalDurationS ? 'optimal' : ''} ${!c.feasible ? 'infeasible' : ''}`}
                    onClick={() => onUpdateInput({ durationS: c.durationS })}
                  >
                    <span>{c.durationS.toFixed(1)}s</span>
                    <span>{c.peakTorqueNm.toFixed(1)}</span>
                    <span>{c.maxUtilizationPct.toFixed(0)}%</span>
                    <span>{c.peakWindingTempC.toFixed(0)}C</span>
                    <span>{c.safetyMarginScore.toFixed(0)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SECTION 3: Torque Utilization, Class-F Thermal, Spectrum & T_06 */}
        {activeSection === 'torqueT06' && (
          <div className="cad-insp-stack">
            <div className="cad-insp-block">
              <div className="cad-insp-block-head">
                <span>{t.torquePanel.torqueChartTitle}</span>
                <button
                  type="button"
                  className={`cad-chip-btn ${thermalCutaway ? 'active-thermal' : ''}`}
                  onClick={onToggleThermalCutaway}
                >
                  {t.torquePanel.thermalCutawayTrigger}
                </button>
              </div>
              <div className="cad-power-row">
                <span>{t.torquePanel.powerSummary}</span>
                <strong>{dynamics.totalElectricalPowerW.toFixed(1)} W</strong>
              </div>
              <div className="cad-thermal-list">
                {dynamics.joints.map((j) => {
                  const color =
                    j.status === 'overload'
                      ? '#dc2626'
                      : j.status === 'elevated'
                        ? '#ea580c'
                        : '#2563eb';
                  return (
                    <div key={j.id} className="cad-thermal-item">
                      <span className="cad-mono-id">{j.id}</span>
                      <div className="cad-bar-track">
                        <div
                          className="cad-bar-fill"
                          style={{
                            width: `${Math.min(100, Math.max(4, j.utilizationPct))}%`,
                            background: color,
                          }}
                        />
                      </div>
                      <span className="cad-mono-val">
                        {Math.abs(j.totalTorqueNm).toFixed(1)}Nm ({j.windingTempC.toFixed(0)}C)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="cad-insp-block">
              <span className="cad-insp-label">{t.torquePanel.spectrumTitle}</span>
              <div className="cad-spectrum-bars">
                {manip.singularValues.map((sv, idx) => {
                  const pct = Math.max(6, Math.min(100, (sv / maxSigma) * 100));
                  const fill = sv < 0.03 ? '#dc2626' : sv < 0.08 ? '#ea580c' : '#059669';
                  return (
                    <div key={idx} className="cad-spectrum-col">
                      <div className="cad-spectrum-track">
                        <div className="cad-spectrum-fill" style={{ height: `${pct}%`, background: fill }} />
                      </div>
                      <span className="cad-spectrum-lbl">s{idx + 1}</span>
                      <span className="cad-spectrum-num">{sv.toFixed(2)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="cad-insp-block">
              <span className="cad-insp-label">{t.torquePanel.matrixTitle}</span>
              <div className="cad-matrix-grid">
                {ikResult.endEffectorTransform.flatMap((row, rIdx) =>
                  row.map((val, cIdx) => (
                    <div key={`${rIdx}-${cIdx}`} className="cad-matrix-cell">
                      {val.toFixed(3)}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* SECTION 4: Production Export (URDF XML, ROS 2 MoveIt YAML/JSON, DH, Commissioning Report) */}
        {activeSection === 'exportCert' && (
          <div className="cad-insp-stack">
            <div className="cad-insp-block">
              <span className="cad-insp-label">{t.exportPanel.title}</span>
              <label className="cad-text-field">
                <span>{t.exportPanel.robotNameLabel}</span>
                <input
                  type="text"
                  value={input.robotName}
                  onChange={(e) => onUpdateInput({ robotName: e.target.value })}
                />
              </label>

              <div className="cad-export-subtabs">
                {(
                  [
                    ['urdf', t.exportPanel.tabUrdf],
                    ['yaml', t.exportPanel.tabYaml],
                    ['ros2', t.exportPanel.tabRos2],
                    ['dh', t.exportPanel.tabDh],
                    ['report', t.exportPanel.tabReport],
                  ] as Array<[ExportSubTab, string]>
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={`cad-chip-btn ${exportTab === k ? 'active' : ''}`}
                    onClick={() => setExportTab(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="cad-export-actions">
                {exportTab !== 'dh' && (
                  <button type="button" className="cad-chip-btn" onClick={handleCopy}>
                    {copied ? t.exportPanel.copiedBtn : t.exportPanel.copyBtn}
                  </button>
                )}
                <button
                  type="button"
                  className="cad-chip-btn primary"
                  onClick={() =>
                    triggerDownload(exportBundle.urdfXml, `${exportBundle.robotName}.urdf`, 'application/xml')
                  }
                >
                  {t.exportPanel.downloadUrdf}
                </button>
                <button
                  type="button"
                  className="cad-chip-btn"
                  onClick={() =>
                    triggerDownload(
                      exportBundle.ros2MoveitYaml,
                      `${exportBundle.robotName}_moveit.yaml`,
                      'text/yaml'
                    )
                  }
                >
                  {t.exportPanel.downloadYaml}
                </button>
                <button
                  type="button"
                  className="cad-chip-btn"
                  onClick={() =>
                    triggerDownload(
                      exportBundle.commissioningReportMd,
                      `${exportBundle.robotName}_commissioning_report.md`,
                      'text/markdown'
                    )
                  }
                >
                  {t.exportPanel.downloadReport}
                </button>
              </div>

              {exportTab === 'dh' ? (
                <div className="cad-dh-wrap">
                  <table className="cad-dh-table">
                    <thead>
                      <tr>
                        <th>{t.exportPanel.dhJoint}</th>
                        <th>{t.exportPanel.dhA}</th>
                        <th>{t.exportPanel.dhD}</th>
                        <th>{t.exportPanel.dhAlpha}</th>
                        <th>{t.exportPanel.dhPeak}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {exportBundle.dhTable.map((row) => (
                        <tr key={row.joint}>
                          <td>{row.joint}</td>
                          <td>{row.aM.toFixed(3)}</td>
                          <td>{row.dM.toFixed(3)}</td>
                          <td>{row.alphaDeg.toFixed(0)}</td>
                          <td>{row.peakTorqueNm.toFixed(0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <pre className="cad-code-preview">{activeExportText}</pre>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

export default RightCadInspector;
