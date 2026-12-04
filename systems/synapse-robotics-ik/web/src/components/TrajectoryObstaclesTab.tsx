import React from 'react';
import type {
  PlanTrajectoryResult,
  RoboticsScenarioInput,
  TrajectoryProfile,
} from '../engine/roboticsEngine';
import type { Translations } from '../i18n/translations';

interface TrajectoryObstaclesTabProps {
  input: RoboticsScenarioInput;
  trajectory: PlanTrajectoryResult;
  onUpdateInput: (patch: Partial<RoboticsScenarioInput>) => void;
  t: Translations;
}

const JOINT_COLORS = ['#2563EB', '#059669', '#EA580C', '#7C3AED', '#0891B2', '#DC2626'] as const;
const JOINT_LABELS = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'] as const;

const TrajectoryObstaclesTab: React.FC<TrajectoryObstaclesTabProps> = ({
  input,
  trajectory,
  onUpdateInput,
  t,
}) => {
  const wps = trajectory.waypoints;
  const chartW = 640;
  const chartH = 240;
  const padL = 52;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  // 1. Angle range across all 6 joints
  let minAngle = -180;
  let maxAngle = 180;
  if (wps.length > 0) {
    let lo = 999;
    let hi = -999;
    for (const wp of wps) {
      for (const q of wp.jointsDeg) {
        if (q < lo) lo = q;
        if (q > hi) hi = q;
      }
    }
    const span = Math.max(30, hi - lo);
    minAngle = Math.max(-185, Math.floor((lo - span * 0.12) / 10) * 10);
    maxAngle = Math.min(185, Math.ceil((hi + span * 0.12) / 10) * 10);
  }

  // 2. Velocity range across all 6 joints
  let maxAbsVel = 25;
  for (const wp of wps) {
    for (const v of wp.jointVelocitiesDegS) {
      if (Math.abs(v) > maxAbsVel) maxAbsVel = Math.abs(v);
    }
  }
  maxAbsVel = Math.ceil(maxAbsVel / 10) * 10;

  // 3. Clearance range
  let minClr = Math.min(-0.04, trajectory.minClearanceM - 0.02);
  let maxClr = 0.25;
  for (const wp of wps) {
    if (wp.clearanceM > maxClr) maxClr = wp.clearanceM;
    if (wp.clearanceM < minClr) minClr = wp.clearanceM;
  }
  maxClr = Math.ceil(maxClr * 20) / 20 + 0.02;

  const mapX = (timeS: number) =>
    padL + (trajectory.durationS > 0 ? (timeS / trajectory.durationS) * plotW : 0);

  const mapY = (val: number, lo: number, hi: number) =>
    padT + plotH - ((val - lo) / Math.max(1e-6, hi - lo)) * plotH;

  const anglePaths = JOINT_LABELS.map((_, j) =>
    wps
      .map((wp, idx) => {
        const x = mapX(wp.timeS).toFixed(1);
        const y = mapY(wp.jointsDeg[j], minAngle, maxAngle).toFixed(1);
        return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
      })
      .join(' ')
  );

  const velPaths = JOINT_LABELS.map((_, j) =>
    wps
      .map((wp, idx) => {
        const x = mapX(wp.timeS).toFixed(1);
        const y = mapY(wp.jointVelocitiesDegS[j], -maxAbsVel, maxAbsVel).toFixed(1);
        return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
      })
      .join(' ')
  );

  const clearancePath = wps
    .map((wp, idx) => {
      const x = mapX(wp.timeS).toFixed(1);
      const y = mapY(wp.clearanceM, minClr, maxClr).toFixed(1);
      return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
    })
    .join(' ');

  const zeroVelY = mapY(0, -maxAbsVel, maxAbsVel);
  const zeroClrY = mapY(0, minClr, maxClr);

  const updateObstacleAxis = (axis: 0 | 1 | 2, val: number) => {
    const next: [number, number, number] = [...input.obstacleCenter];
    next[axis] = val;
    onUpdateInput({ obstacleCenter: next });
  };

  return (
    <div className="rob-analytics-grid">
      <section className="rob-card rob-full-span" aria-label={t.trajectoryTab.title}>
        <div className="rob-viewport-toolbar">
          <div>
            <h2 className="rob-card-title">{t.trajectoryTab.title}</h2>
            <p className="rob-card-sub">{t.trajectoryTab.subtitle}</p>
          </div>
          <div className="rob-btn-group">
            {(['quintic', 'cubic'] as TrajectoryProfile[]).map((prof) => (
              <button
                key={prof}
                type="button"
                className={`rob-tool-btn ${input.profile === prof ? 'active' : ''}`}
                onClick={() => onUpdateInput({ profile: prof })}
              >
                {prof === 'quintic' ? t.controls.profileQuintic : t.controls.profileCubic}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`rob-status-banner ${trajectory.collisionFree ? '' : 'danger'}`}
          style={{ marginTop: 10 }}
        >
          <span>
            {trajectory.collisionFree ? t.trajectoryTab.collisionFree : t.trajectoryTab.collisionRisk}
          </span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
            {t.trajectoryTab.minClearance}: {(trajectory.minClearanceM * 1000).toFixed(1)} mm |{' '}
            {t.trajectoryTab.peakVel}: {trajectory.peakJointVelocityDegS.toFixed(1)} deg/s |{' '}
            {t.trajectoryTab.viaPoint}: ({trajectory.viaControlPoint[0].toFixed(2)},{' '}
            {trajectory.viaControlPoint[1].toFixed(2)}, {trajectory.viaControlPoint[2].toFixed(2)}m)
          </span>
        </div>
      </section>

      {/* Joint Angle Profiles Chart */}
      <section className="rob-card" aria-label={t.trajectoryTab.anglesChartTitle}>
        <h3 className="rob-card-title">{t.trajectoryTab.anglesChartTitle}</h3>
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="rob-svg-chart"
          style={{ marginTop: 10 }}
          role="img"
          aria-label={t.trajectoryTab.anglesChartTitle}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const y = padT + f * plotH;
            const val = maxAngle - f * (maxAngle - minAngle);
            return (
              <g key={f}>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#DCE3EC" strokeWidth="1" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="monospace">
                  {val.toFixed(0)}
                </text>
              </g>
            );
          })}
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const x = padL + f * plotW;
            const ts = f * trajectory.durationS;
            return (
              <g key={f}>
                <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="#EDF2F7" strokeWidth="1" />
                <text x={x} y={chartH - 10} textAnchor="middle" fontSize="10" fill="#64748B" fontFamily="monospace">
                  {ts.toFixed(1)}s
                </text>
              </g>
            );
          })}
          {anglePaths.map((d, j) => (
            <path
              key={JOINT_LABELS[j]}
              d={d}
              fill="none"
              stroke={JOINT_COLORS[j]}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>
        <div className="rob-chart-legend">
          {JOINT_LABELS.map((lbl, j) => (
            <span key={lbl} className="rob-swatch">
              <span className="rob-swatch-dot" style={{ background: JOINT_COLORS[j] }} />
              {lbl}
            </span>
          ))}
        </div>
      </section>

      {/* Joint Velocity Profiles Chart */}
      <section className="rob-card" aria-label={t.trajectoryTab.velocitiesChartTitle}>
        <h3 className="rob-card-title">{t.trajectoryTab.velocitiesChartTitle}</h3>
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="rob-svg-chart"
          style={{ marginTop: 10 }}
          role="img"
          aria-label={t.trajectoryTab.velocitiesChartTitle}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const y = padT + f * plotH;
            const val = maxAbsVel - f * (2 * maxAbsVel);
            return (
              <g key={f}>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#DCE3EC" strokeWidth="1" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="monospace">
                  {val.toFixed(0)}
                </text>
              </g>
            );
          })}
          <line x1={padL} y1={zeroVelY} x2={chartW - padR} y2={zeroVelY} stroke="#94A3B8" strokeWidth="1.2" strokeDasharray="4 3" />
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const x = padL + f * plotW;
            const ts = f * trajectory.durationS;
            return (
              <text key={f} x={x} y={chartH - 10} textAnchor="middle" fontSize="10" fill="#64748B" fontFamily="monospace">
                {ts.toFixed(1)}s
              </text>
            );
          })}
          {velPaths.map((d, j) => (
            <path
              key={JOINT_LABELS[j]}
              d={d}
              fill="none"
              stroke={JOINT_COLORS[j]}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>
        <div className="rob-chart-legend">
          {JOINT_LABELS.map((lbl, j) => (
            <span key={lbl} className="rob-swatch">
              <span className="rob-swatch-dot" style={{ background: JOINT_COLORS[j] }} />
              {lbl}
            </span>
          ))}
        </div>
      </section>

      {/* Signed Obstacle Clearance Chart */}
      <section className="rob-card" aria-label={t.trajectoryTab.clearanceChartTitle}>
        <h3 className="rob-card-title">{t.trajectoryTab.clearanceChartTitle}</h3>
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="rob-svg-chart"
          style={{ marginTop: 10 }}
          role="img"
          aria-label={t.trajectoryTab.clearanceChartTitle}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const y = padT + f * plotH;
            const val = maxClr - f * (maxClr - minClr);
            return (
              <g key={f}>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#DCE3EC" strokeWidth="1" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="monospace">
                  {val.toFixed(2)}m
                </text>
              </g>
            );
          })}
          <line
            x1={padL}
            y1={zeroClrY}
            x2={chartW - padR}
            y2={zeroClrY}
            stroke="#DC2626"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />
          <text x={chartW - padR - 4} y={zeroClrY - 5} textAnchor="end" fontSize="10" fill="#DC2626" fontFamily="monospace" fontWeight="700">
            0.00m SHELL LIMIT
          </text>
          <path
            d={clearancePath}
            fill="none"
            stroke={trajectory.collisionFree ? '#059669' : '#DC2626'}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {[0, 0.5, 1].map((f) => (
            <text
              key={f}
              x={padL + f * plotW}
              y={chartH - 10}
              textAnchor="middle"
              fontSize="10"
              fill="#64748B"
              fontFamily="monospace"
            >
              {(f * trajectory.durationS).toFixed(1)}s
            </text>
          ))}
        </svg>
      </section>

      {/* 3D Spherical Obstacle Geometry Controls */}
      <section className="rob-card" aria-label={t.trajectoryTab.obstacleControlsTitle}>
        <h3 className="rob-card-title">{t.trajectoryTab.obstacleControlsTitle}</h3>
        <div className="rob-control-stack" style={{ marginTop: 10 }}>
          <div className="rob-slider-grid-3">
            <label className="rob-control-group">
              <span className="rob-control-row">
                <span>{t.trajectoryTab.obsX}</span>
                <span className="rob-control-val">{input.obstacleCenter[0].toFixed(2)}</span>
              </span>
              <input
                type="range"
                className="rob-range"
                min={0.18}
                max={0.68}
                step={0.01}
                value={input.obstacleCenter[0]}
                onChange={(e) => updateObstacleAxis(0, Number(e.target.value))}
              />
            </label>

            <label className="rob-control-group">
              <span className="rob-control-row">
                <span>{t.trajectoryTab.obsY}</span>
                <span className="rob-control-val">{input.obstacleCenter[1].toFixed(2)}</span>
              </span>
              <input
                type="range"
                className="rob-range"
                min={-0.32}
                max={0.32}
                step={0.01}
                value={input.obstacleCenter[1]}
                onChange={(e) => updateObstacleAxis(1, Number(e.target.value))}
              />
            </label>

            <label className="rob-control-group">
              <span className="rob-control-row">
                <span>{t.trajectoryTab.obsZ}</span>
                <span className="rob-control-val">{input.obstacleCenter[2].toFixed(2)}</span>
              </span>
              <input
                type="range"
                className="rob-range"
                min={0.18}
                max={0.68}
                step={0.01}
                value={input.obstacleCenter[2]}
                onChange={(e) => updateObstacleAxis(2, Number(e.target.value))}
              />
            </label>
          </div>

          <div className="rob-slider-grid-3">
            <label className="rob-control-group">
              <span className="rob-control-row">
                <span>{t.trajectoryTab.obsRadius}</span>
                <span className="rob-control-val">{input.obstacleRadiusM.toFixed(3)}</span>
              </span>
              <input
                type="range"
                className="rob-range"
                min={0.04}
                max={0.22}
                step={0.005}
                value={input.obstacleRadiusM}
                onChange={(e) => onUpdateInput({ obstacleRadiusM: Number(e.target.value) })}
              />
            </label>

            <label className="rob-control-group">
              <span className="rob-control-row">
                <span>{t.trajectoryTab.obsMargin}</span>
                <span className="rob-control-val">{input.safetyMarginM.toFixed(3)}</span>
              </span>
              <input
                type="range"
                className="rob-range"
                min={0.01}
                max={0.12}
                step={0.005}
                value={input.safetyMarginM}
                onChange={(e) => onUpdateInput({ safetyMarginM: Number(e.target.value) })}
              />
            </label>

            <label className="rob-control-group">
              <span className="rob-control-row">
                <span>{t.controls.durationS}</span>
                <span className="rob-control-val">{input.durationS.toFixed(1)}s</span>
              </span>
              <input
                type="range"
                className="rob-range"
                min={1.0}
                max={8.0}
                step={0.2}
                value={input.durationS}
                onChange={(e) => onUpdateInput({ durationS: Number(e.target.value) })}
              />
            </label>
          </div>

          <div className="rob-joint-grid">
            <div className="rob-joint-cell">
              <span className="rob-joint-id">{t.trajectoryTab.startLabel}</span>
              <span className="rob-joint-deg">
                {input.startPosition[0].toFixed(2)}, {input.startPosition[1].toFixed(2)}, {input.startPosition[2].toFixed(2)}
              </span>
            </div>
            <div className="rob-joint-cell">
              <span className="rob-joint-id">{t.trajectoryTab.goalLabel}</span>
              <span className="rob-joint-deg">
                {input.goalPosition[0].toFixed(2)}, {input.goalPosition[1].toFixed(2)}, {input.goalPosition[2].toFixed(2)}
              </span>
            </div>
            <div className="rob-joint-cell">
              <span className="rob-joint-id">{t.kpis.pathLength}</span>
              <span className="rob-joint-deg">{trajectory.pathLengthM.toFixed(3)} m</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default TrajectoryObstaclesTab;
