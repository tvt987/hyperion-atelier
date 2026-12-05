import React, { useMemo, useState } from 'react';
import {
  type PlanTrajectoryResult,
  type TrajectoryProfile,
} from '../engine/roboticsEngine';
import type { Translations } from '../i18n/translations';

export type OscilloscopeChannel = 'angle' | 'velocity' | 'torque' | 'jerk' | 'temp' | 'clearance';

export interface TrajectoryOscilloscopeDockProps {
  trajectory: PlanTrajectoryResult;
  profile: TrajectoryProfile;
  onChangeProfile: (p: TrajectoryProfile) => void;
  paused: boolean;
  onTogglePaused: () => void;
  playbackMode: 'sweep' | 'target';
  onChangePlaybackMode: (m: 'sweep' | 'target') => void;
  scrubProgress: number;
  onScrubProgressChange: (nextPhase: number) => void;
  selectedJointIndex: number | null;
  onSelectJoint: (jointIdx: number | null) => void;
  t: Translations;
}

const JOINT_COLORS = ['#2563eb', '#059669', '#ea580c', '#8b5cf6', '#06b6d4', '#ec4899'] as const;
const JOINT_IDS = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'] as const;

const TrajectoryOscilloscopeDock: React.FC<TrajectoryOscilloscopeDockProps> = ({
  trajectory,
  profile,
  onChangeProfile,
  paused,
  onTogglePaused,
  playbackMode,
  onChangePlaybackMode,
  scrubProgress,
  onScrubProgressChange,
  selectedJointIndex,
  onSelectJoint,
  t,
}) => {
  const [channel, setChannel] = useState<OscilloscopeChannel>('torque');

  const wps = trajectory.waypoints;
  const activeIdx = Math.min(
    Math.max(0, Math.round(scrubProgress * Math.max(1, wps.length - 1))),
    Math.max(0, wps.length - 1)
  );
  const activeWp = wps[activeIdx];

  const chartW = 1040;
  const chartH = 128;
  const padL = 48;
  const padR = 16;
  const padT = 12;
  const padB = 22;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const { paths, yMin, yMax, zeroLineVal, limitLineVal, limitLabel, unitSuffix } = useMemo(() => {
    let lo = 0;
    let hi = 1;
    let zeroVal: number | null = null;
    let limVal: number | null = null;
    let limLbl = '';
    let unit = '';

    if (channel === 'clearance') {
      lo = Math.min(-0.03, trajectory.minClearanceM - 0.02);
      hi = Math.max(0.22, ...wps.map((w) => w.clearanceM)) + 0.02;
      limVal = 0;
      limLbl = t.oscilloscope.shellLimit;
      unit = 'm';
    } else if (channel === 'angle') {
      const vals = wps.flatMap((w) => w.jointsDeg);
      lo = Math.floor((Math.min(...vals, -90) - 10) / 10) * 10;
      hi = Math.ceil((Math.max(...vals, 90) + 10) / 10) * 10;
      zeroVal = 0;
      unit = 'deg';
    } else if (channel === 'velocity') {
      const maxAbs = Math.max(20, ...wps.flatMap((w) => w.jointVelocitiesDegS.map(Math.abs)));
      lo = -Math.ceil(maxAbs / 10) * 10;
      hi = -lo;
      zeroVal = 0;
      unit = 'deg/s';
    } else if (channel === 'torque') {
      const maxAbs = Math.max(18, ...wps.flatMap((w) => w.jointTorquesNm.map(Math.abs)));
      lo = -Math.ceil(maxAbs / 10) * 10;
      hi = -lo;
      zeroVal = 0;
      unit = 'Nm';
    } else if (channel === 'jerk') {
      const maxAbs = Math.max(80, ...wps.flatMap((w) => w.jointJerksDegS3.map(Math.abs)));
      lo = -Math.ceil(maxAbs / 50) * 50;
      hi = -lo;
      zeroVal = 0;
      unit = 'd/s3';
    } else {
      const temps = wps.flatMap((w) => w.jointWindingTempsC);
      lo = 24;
      hi = Math.max(60, Math.ceil((Math.max(...temps, 40) + 8) / 10) * 10);
      limVal = hi >= 105 ? 110 : null;
      limLbl = t.oscilloscope.thermalLimit;
      unit = 'C';
    }

    const mapX = (timeS: number) =>
      padL + (trajectory.durationS > 0 ? (timeS / trajectory.durationS) * plotW : 0);
    const mapY = (val: number) =>
      padT + plotH - ((val - lo) / Math.max(1e-6, hi - lo)) * plotH;

    if (channel === 'clearance') {
      const d = wps
        .map((w, i) => `${i === 0 ? 'M' : 'L'} ${mapX(w.timeS).toFixed(1)} ${mapY(w.clearanceM).toFixed(1)}`)
        .join(' ');
      return {
        paths: [{ id: 'CLR', color: trajectory.collisionFree ? '#059669' : '#dc2626', d, jointIdx: -1 }],
        yMin: lo,
        yMax: hi,
        zeroLineVal: zeroVal,
        limitLineVal: limVal,
        limitLabel: limLbl,
        unitSuffix: unit,
      };
    }

    const jointPaths = JOINT_IDS.map((id, j) => {
      const d = wps
        .map((w, i) => {
          const val =
            channel === 'angle'
              ? w.jointsDeg[j]
              : channel === 'velocity'
                ? w.jointVelocitiesDegS[j]
                : channel === 'torque'
                  ? w.jointTorquesNm[j]
                  : channel === 'jerk'
                    ? w.jointJerksDegS3[j]
                    : w.jointWindingTempsC[j];
          return `${i === 0 ? 'M' : 'L'} ${mapX(w.timeS).toFixed(1)} ${mapY(val).toFixed(1)}`;
        })
        .join(' ');
      return { id, color: JOINT_COLORS[j], d, jointIdx: j };
    });

    return {
      paths: jointPaths,
      yMin: lo,
      yMax: hi,
      zeroLineVal: zeroVal,
      limitLineVal: limVal,
      limitLabel: limLbl,
      unitSuffix: unit,
    };
  }, [channel, wps, trajectory, plotW, plotH, t.oscilloscope.shellLimit, t.oscilloscope.thermalLimit]);

  const mapY = (val: number) =>
    padT + plotH - ((val - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;
  const cursorX = padL + scrubProgress * plotW;

  const stepFrame = (delta: number) => {
    const maxIdx = Math.max(1, wps.length - 1);
    const nextIdx = Math.min(maxIdx, Math.max(0, activeIdx + delta));
    onScrubProgressChange(nextIdx / maxIdx);
  };

  const channelButtons: Array<[OscilloscopeChannel, string]> = [
    ['torque', t.oscilloscope.channelTorque],
    ['angle', t.oscilloscope.channelAngle],
    ['velocity', t.oscilloscope.channelVel],
    ['jerk', t.oscilloscope.channelJerk],
    ['temp', t.oscilloscope.channelTemp],
    ['clearance', t.oscilloscope.channelClearance],
  ];

  return (
    <section className="cad-bottom-dock" aria-label={t.oscilloscope.title}>
      {/* Transport & Scrubber Bar */}
      <div className="cad-transport-bar">
        <div className="cad-transport-left">
          <button
            type="button"
            className={`cad-transport-btn primary ${!paused ? 'playing' : ''}`}
            onClick={onTogglePaused}
          >
            {paused ? t.viewport.resume : t.viewport.pause}
          </button>
          <button
            type="button"
            className="cad-transport-btn"
            onClick={() => stepFrame(-1)}
            aria-label={t.oscilloscope.stepBack}
            title={t.oscilloscope.stepBack}
          >
            -1
          </button>
          <button
            type="button"
            className="cad-transport-btn"
            onClick={() => stepFrame(1)}
            aria-label={t.oscilloscope.stepForward}
            title={t.oscilloscope.stepForward}
          >
            +1
          </button>
          <div className="cad-segmented-mini">
            <button
              type="button"
              className={playbackMode === 'sweep' ? 'active' : ''}
              onClick={() => onChangePlaybackMode('sweep')}
            >
              {t.viewport.modeSweep}
            </button>
            <button
              type="button"
              className={playbackMode === 'target' ? 'active' : ''}
              onClick={() => onChangePlaybackMode('target')}
            >
              {t.viewport.modeTarget}
            </button>
          </div>
          <div className="cad-segmented-mini">
            <button
              type="button"
              className={profile === 'quintic' ? 'active' : ''}
              onClick={() => onChangeProfile('quintic')}
            >
              {t.controls.profileQuintic}
            </button>
            <button
              type="button"
              className={profile === 'cubic' ? 'active' : ''}
              onClick={() => onChangeProfile('cubic')}
            >
              {t.controls.profileCubic}
            </button>
          </div>
        </div>

        {/* Interactive Transient Scrubber Slider */}
        <label className="cad-scrubber-wrap">
          <span className="cad-scrubber-time">
            T+{(scrubProgress * trajectory.durationS).toFixed(2)}s / {trajectory.durationS.toFixed(1)}s
          </span>
          <input
            type="range"
            className="cad-scrubber-range"
            aria-label="Trajectory time scrubber"
            min={0}
            max={1}
            step={0.01}
            value={scrubProgress}
            onChange={(e) => {
              onChangePlaybackMode('sweep');
              onScrubProgressChange(Number(e.target.value));
            }}
          />
        </label>

        {/* Channel Switcher */}
        <div className="cad-channel-tabs" role="tablist" aria-label="Oscilloscope channels">
          {channelButtons.map(([key, lbl]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={channel === key}
              className={`cad-channel-btn ${channel === key ? 'active' : ''}`}
              onClick={() => setChannel(key)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Live 6-Axis Oscilloscope SVG Plot + Live Playhead Readouts */}
      <div className="cad-scope-body">
        <div className="cad-scope-canvas-wrap">
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="cad-scope-svg"
            preserveAspectRatio="none"
            role="img"
            aria-label={t.oscilloscope.title}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const y = padT + f * plotH;
              const val = yMax - f * (yMax - yMin);
              return (
                <g key={f}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} className="cad-scope-grid" />
                  <text x={padL - 6} y={y + 3.5} textAnchor="end" className="cad-scope-axis">
                    {channel === 'clearance' ? val.toFixed(2) : val.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const x = padL + f * plotW;
              return (
                <g key={f}>
                  <line x1={x} y1={padT} x2={x} y2={padT + plotH} className="cad-scope-grid-v" />
                  <text x={x} y={chartH - 5} textAnchor="middle" className="cad-scope-axis">
                    {(f * trajectory.durationS).toFixed(1)}s
                  </text>
                </g>
              );
            })}

            {zeroLineVal !== null && (
              <line
                x1={padL}
                y1={mapY(zeroLineVal)}
                x2={chartW - padR}
                y2={mapY(zeroLineVal)}
                stroke="#64748b"
                strokeWidth="1"
                strokeDasharray="4 3"
              />
            )}

            {limitLineVal !== null && (
              <g>
                <line
                  x1={padL}
                  y1={mapY(limitLineVal)}
                  x2={chartW - padR}
                  y2={mapY(limitLineVal)}
                  stroke="#dc2626"
                  strokeWidth="1.4"
                  strokeDasharray="5 3"
                />
                <text
                  x={chartW - padR - 4}
                  y={Math.max(padT + 10, mapY(limitLineVal) - 4)}
                  textAnchor="end"
                  fontSize="9.5"
                  fontFamily="monospace"
                  fontWeight="700"
                  fill="#dc2626"
                >
                  {limitLabel}
                </text>
              </g>
            )}

            {paths.map((p) => {
              const isDimmed =
                selectedJointIndex !== null &&
                p.jointIdx >= 0 &&
                p.jointIdx !== selectedJointIndex;
              const isBold = selectedJointIndex !== null && p.jointIdx === selectedJointIndex;
              return (
                <path
                  key={p.id}
                  d={p.d}
                  fill="none"
                  stroke={p.color}
                  strokeWidth={isBold ? 3.0 : channel === 'clearance' ? 2.6 : 1.9}
                  strokeOpacity={isDimmed ? 0.24 : 0.96}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}

            {/* Live Vertical Playhead Cursor */}
            <line
              x1={cursorX}
              y1={padT}
              x2={cursorX}
              y2={padT + plotH}
              stroke="#10b981"
              strokeWidth="1.8"
            />
            <circle cx={cursorX} cy={padT} r="3.2" fill="#10b981" />
          </svg>
        </div>

        {/* Live Playhead Numeric Readout Strip */}
        <div className="cad-scope-readout-col">
          <div className="cad-scope-kpi-pair">
            <span>{t.oscilloscope.peakJerkLabel}</span>
            <strong>{trajectory.peakJointJerkDegS3.toFixed(0)} d/s3</strong>
          </div>
          <div className="cad-scope-kpi-pair">
            <span>{t.oscilloscope.energyLabel}</span>
            <strong>{trajectory.totalEnergyJ.toFixed(1)} J</strong>
          </div>
          <div className="cad-scope-joint-pills">
            {JOINT_IDS.map((jid, j) => {
              const val = activeWp
                ? channel === 'angle'
                  ? activeWp.jointsDeg[j]
                  : channel === 'velocity'
                    ? activeWp.jointVelocitiesDegS[j]
                    : channel === 'torque'
                      ? activeWp.jointTorquesNm[j]
                      : channel === 'jerk'
                        ? activeWp.jointJerksDegS3[j]
                        : channel === 'temp'
                          ? activeWp.jointWindingTempsC[j]
                          : activeWp.clearanceM
                : 0;
              const isSel = selectedJointIndex === j;
              return (
                <button
                  key={jid}
                  type="button"
                  className={`cad-scope-joint-pill ${isSel ? 'selected' : ''}`}
                  onClick={() => onSelectJoint(isSel ? null : j)}
                >
                  <span className="cad-swatch-dot" style={{ background: JOINT_COLORS[j] }} />
                  <span className="cad-scope-jid">{jid}</span>
                  <span className="cad-scope-jval">
                    {channel === 'clearance' ? (val * 1000).toFixed(0) + 'mm' : val.toFixed(1) + unitSuffix}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export default TrajectoryOscilloscopeDock;
