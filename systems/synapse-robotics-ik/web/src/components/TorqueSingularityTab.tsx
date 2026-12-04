import React from 'react';
import type {
  JointDynamicsResult,
  RoboticsScenarioInput,
  SolveIKResult,
} from '../engine/roboticsEngine';
import type { Translations } from '../i18n/translations';

interface TorqueSingularityTabProps {
  input: RoboticsScenarioInput;
  ikResult: SolveIKResult;
  dynamics: JointDynamicsResult;
  onUpdateInput: (patch: Partial<RoboticsScenarioInput>) => void;
  t: Translations;
}

const TorqueSingularityTab: React.FC<TorqueSingularityTabProps> = ({
  input,
  ikResult,
  dynamics,
  onUpdateInput,
  t,
}) => {
  const chartW = 640;
  const chartH = 250;
  const padL = 48;
  const padR = 24;
  const padT = 22;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const manip = dynamics.manipulability;
  const maxSigma = Math.max(1.2, ...manip.singularValues);

  return (
    <div className="rob-analytics-grid">
      {/* Header + Payload Slider */}
      <section className="rob-card rob-full-span" aria-label={t.torqueTab.title}>
        <div className="rob-viewport-toolbar">
          <div>
            <h2 className="rob-card-title">{t.torqueTab.title}</h2>
            <p className="rob-card-sub">{t.torqueTab.subtitle}</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 185 }}>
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
                onChange={(e) => onUpdateInput({ payloadKg: Number(e.target.value) })}
              />
            </label>
            <div className="rob-joint-cell" style={{ minWidth: 140 }}>
              <span className="rob-joint-id">{t.torqueTab.powerSummary}</span>
              <span className="rob-joint-deg">{dynamics.totalElectricalPowerW.toFixed(1)} W</span>
            </div>
          </div>
        </div>
      </section>

      {/* Joint Torque Utilization vs Servo Peak Limit SVG Chart */}
      <section className="rob-card" aria-label={t.torqueTab.torqueChartTitle}>
        <h3 className="rob-card-title">{t.torqueTab.torqueChartTitle}</h3>
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="rob-svg-chart"
          style={{ marginTop: 10 }}
          role="img"
          aria-label={t.torqueTab.torqueChartTitle}
        >
          {[0, 25, 50, 75, 100].map((pct) => {
            const y = padT + plotH - (pct / 100) * plotH;
            return (
              <g key={pct}>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#DCE3EC" strokeWidth="1" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="monospace">
                  {pct}%
                </text>
              </g>
            );
          })}

          {dynamics.joints.map((j, idx) => {
            const slotW = plotW / 6;
            const barW = Math.min(46, slotW * 0.56);
            const cx = padL + slotW * idx + slotW * 0.5;
            const clampedPct = Math.min(100, j.utilizationPct);
            const barH = (clampedPct / 100) * plotH;
            const y = padT + plotH - barH;
            const fill =
              j.status === 'overload'
                ? '#DC2626'
                : j.status === 'elevated'
                  ? '#EA580C'
                  : '#2563EB';
            return (
              <g key={j.id}>
                <rect x={cx - barW / 2} y={padT} width={barW} height={plotH} rx="4" fill="#F1F5F9" />
                <rect x={cx - barW / 2} y={y} width={barW} height={Math.max(3, barH)} rx="4" fill={fill} />
                <text
                  x={cx}
                  y={Math.max(padT + 12, y - 6)}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#0F172A"
                  fontFamily="monospace"
                  fontWeight="700"
                >
                  {Math.abs(j.totalTorqueNm).toFixed(1)}
                </text>
                <text
                  x={cx}
                  y={chartH - 12}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#334155"
                  fontFamily="monospace"
                  fontWeight="700"
                >
                  {j.id} ({j.peakLimitNm}Nm)
                </text>
              </g>
            );
          })}

          <line
            x1={padL}
            y1={padT + plotH - 0.65 * plotH}
            x2={chartW - padR}
            y2={padT + plotH - 0.65 * plotH}
            stroke="#EA580C"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />
          <rect
            x={chartW - padR - 134}
            y={padT + plotH - 0.65 * plotH - 17}
            width="130"
            height="14"
            rx="3"
            fill="#FFFFFF"
            fillOpacity="0.92"
          />
          <text
            x={chartW - padR - 8}
            y={padT + plotH - 0.65 * plotH - 7}
            textAnchor="end"
            fontSize="10"
            fill="#EA580C"
            fontFamily="monospace"
            fontWeight="700"
          >
            {t.torqueTab.continuousThreshold}
          </text>
        </svg>
      </section>

      {/* Yoshikawa Singular Value Spectrum SVG Chart */}
      <section className="rob-card" aria-label={t.torqueTab.spectrumTitle}>
        <h3 className="rob-card-title">{t.torqueTab.spectrumTitle}</h3>
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="rob-svg-chart"
          style={{ marginTop: 10 }}
          role="img"
          aria-label={t.torqueTab.spectrumTitle}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const y = padT + f * plotH;
            const val = maxSigma * (1 - f);
            return (
              <g key={f}>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#DCE3EC" strokeWidth="1" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="monospace">
                  {val.toFixed(2)}
                </text>
              </g>
            );
          })}

          {manip.singularValues.map((sv, idx) => {
            const slotW = plotW / 6;
            const barW = Math.min(44, slotW * 0.52);
            const cx = padL + slotW * idx + slotW * 0.5;
            const barH = (sv / maxSigma) * plotH;
            const y = padT + plotH - barH;
            const fill = sv < 0.03 ? '#DC2626' : sv < 0.08 ? '#EA580C' : '#059669';
            return (
              <g key={idx}>
                <rect x={cx - barW / 2} y={y} width={barW} height={Math.max(3, barH)} rx="4" fill={fill} />
                <text
                  x={cx}
                  y={Math.max(padT + 12, y - 6)}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#0F172A"
                  fontFamily="monospace"
                  fontWeight="700"
                >
                  {sv.toFixed(3)}
                </text>
                <text
                  x={cx}
                  y={chartH - 12}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#334155"
                  fontFamily="monospace"
                  fontWeight="700"
                >
                  s{idx + 1}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="rob-chart-legend">
          <span>
            w = {manip.yoshikawaW.toFixed(5)} | k = {manip.conditionNumber.toFixed(2)} |{' '}
            {t.torqueTab.ellipsoidSummary}: [{manip.ellipsoidRadii.map((r) => r.toFixed(3)).join(', ')}]
          </span>
        </div>
      </section>

      {/* Thermal Winding Load & 4x4 Homogeneous Transform Matrix */}
      <section className="rob-card" aria-label={t.torqueTab.thermalTitle}>
        <h3 className="rob-card-title">{t.torqueTab.thermalTitle}</h3>
        <div style={{ marginTop: 12 }}>
          {dynamics.joints.map((j) => {
            const pct = Math.min(100, j.thermalLoadPct);
            const color =
              j.thermalLoadPct >= 85 ? '#DC2626' : j.thermalLoadPct >= 60 ? '#EA580C' : '#059669';
            return (
              <div key={j.id} className="rob-thermal-row">
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 12 }}>
                  {j.id}
                </span>
                <div className="rob-bar-track">
                  <div className="rob-bar-fill" style={{ width: `${Math.max(3, pct)}%`, background: color }} />
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, textAlign: 'right' }}>
                  {j.windingTempC.toFixed(1)}C ({j.thermalLoadPct.toFixed(0)}%)
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rob-card" aria-label={t.torqueTab.matrixTitle}>
        <h3 className="rob-card-title">{t.torqueTab.matrixTitle}</h3>
        <p className="rob-card-sub">
          TCP: [{ikResult.endEffectorPosition.map((c) => c.toFixed(4)).join(', ')}] m | ZYX: [
          {ikResult.endEffectorEulerDeg.map((a) => a.toFixed(1)).join(', ')}] deg
        </p>
        <div className="rob-matrix-grid">
          {ikResult.endEffectorTransform.flatMap((row, rIdx) =>
            row.map((val, cIdx) => (
              <div key={`${rIdx}-${cIdx}`} className="rob-matrix-cell">
                {val.toFixed(4)}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Full 6-Joint Torque Breakdown Table */}
      <section className="rob-card rob-full-span" aria-label="Per-Joint Dynamics Telemetry Table">
        <div className="rob-table-wrap">
          <table className="rob-table">
            <thead>
              <tr>
                <th>{t.torqueTab.colJoint}</th>
                <th>{t.torqueTab.colAngle}</th>
                <th>{t.torqueTab.colGravity}</th>
                <th>{t.torqueTab.colPayload}</th>
                <th>{t.torqueTab.colTotal}</th>
                <th>{t.torqueTab.colLimit}</th>
                <th>{t.torqueTab.colUtil}</th>
                <th>{t.torqueTab.colTemp}</th>
                <th>{t.torqueTab.colStatus}</th>
              </tr>
            </thead>
            <tbody>
              {dynamics.joints.map((j) => (
                <tr key={j.id}>
                  <td className="mono">{j.name}</td>
                  <td className="mono">{j.angleDeg.toFixed(2)} deg</td>
                  <td className="mono">{j.gravityTorqueNm.toFixed(2)} N.m</td>
                  <td className="mono">{j.payloadTorqueNm.toFixed(2)} N.m</td>
                  <td className="mono">{j.totalTorqueNm.toFixed(2)} N.m</td>
                  <td className="mono">{j.peakLimitNm.toFixed(0)} N.m</td>
                  <td className="mono">{j.utilizationPct.toFixed(1)}%</td>
                  <td className="mono">{j.windingTempC.toFixed(1)} C</td>
                  <td>
                    <span className={`rob-pill ${j.status}`}>{t.torqueStatusLabels[j.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default TorqueSingularityTab;
