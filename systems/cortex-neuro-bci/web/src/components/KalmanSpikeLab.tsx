import React from "react";
import type {
  ButterworthResult,
  KalmanCursorResult,
  SpikeSortingResult,
} from "../engine/neuroDsp";
import type { Translations } from "../i18n/translations";

interface KalmanSpikeLabProps {
  kalman: KalmanCursorResult;
  targetAngleDeg: number;
  onChangeTargetAngle: (deg: number) => void;
  spikes: SpikeSortingResult;
  butterworth: ButterworthResult;
  t: Translations;
}

const REACH_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;
const UNIT_COLORS = ["#6d28d9", "#0d9488", "#e11d48"] as const;

const KalmanSpikeLab: React.FC<KalmanSpikeLabProps> = ({
  kalman,
  targetAngleDeg,
  onChangeTargetAngle,
  spikes,
  butterworth,
  t,
}) => {
  // 2D Prosthetic Cursor Trajectory SVG mapping (-110..+110 mm -> 320x280)
  const kW = 320;
  const kH = 270;
  const kCx = kW / 2;
  const kCy = kH / 2;
  const kScale = 1.05;
  const toKx = (mm: number) => kCx + mm * kScale;
  const toKy = (mm: number) => kCy - mm * kScale;

  const truePts = kalman.trajectory
    .map((pt) => `${toKx(pt.true_x).toFixed(1)},${toKy(pt.true_y).toFixed(1)}`)
    .join(" ");
  const decPts = kalman.trajectory
    .map((pt) => `${toKx(pt.decoded_x).toFixed(1)},${toKy(pt.decoded_y).toFixed(1)}`)
    .join(" ");
  const lastPt = kalman.trajectory[kalman.trajectory.length - 1];

  // Spike Waveform SVG mapping (0..2.4ms, -115..+65 uV -> 360x210)
  const sW = 360;
  const sH = 210;
  const sPadL = 42;
  const sPadR = 14;
  const sPadT = 18;
  const sPadB = 26;
  const sPlotW = sW - sPadL - sPadR;
  const sPlotH = sH - sPadT - sPadB;
  const sx = (ms: number) => sPadL + (ms / 2.4) * sPlotW;
  const sy = (uv: number) => sPadT + sPlotH * (1 - (uv - -115) / 180);

  // Butterworth IIR magnitude response curve (-60..+5 dB across 0..80 Hz)
  const bW = 640;
  const bH = 190;
  const bPadL = 48;
  const bPadR = 18;
  const bPadT = 18;
  const bPadB = 28;
  const bPlotW = bW - bPadL - bPadR;
  const bPlotH = bH - bPadT - bPadB;
  const bx = (hz: number) => bPadL + (Math.min(80, hz) / 80) * bPlotW;
  const by = (db: number) => {
    const clamped = Math.max(-55, Math.min(4, db));
    return bPadT + bPlotH * (1 - (clamped - -55) / 59);
  };
  const singleDbPts = butterworth.response_curve
    .map((pt) => `${bx(pt.freq_hz).toFixed(1)},${by(pt.single_pass_db).toFixed(1)}`)
    .join(" ");
  const zeroDbPts = butterworth.response_curve
    .map((pt) => `${bx(pt.freq_hz).toFixed(1)},${by(pt.zero_phase_db).toFixed(1)}`)
    .join(" ");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="grid-two-col">
        {/* Left: 2D ReFIT-Kalman Prosthetic Cursor Decoder */}
        <div className="lab-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <h3 className="card-title">{t.kalman.title}</h3>
              <p className="card-subtitle">{t.kalman.subtitle}</p>
            </div>
            <span className={`badge ${kalman.target_acquired ? "badge--teal" : "badge--coral"}`}>
              {kalman.target_acquired ? t.kalman.targetAcquired : t.kalman.targetMissed}
            </span>
          </div>

          <div className="pill-bar" role="group" aria-label={t.kalman.targetDirection}>
            {REACH_ANGLES.map((deg) => (
              <button
                key={deg}
                type="button"
                className={`filter-pill ${targetAngleDeg === deg ? "active" : ""}`}
                onClick={() => onChangeTargetAngle(deg)}
              >
                {deg} deg
              </button>
            ))}
          </div>

          <div className="svg-chart-wrap" style={{ display: "flex", justifyContent: "center", padding: "6px" }}>
            <svg viewBox={`0 0 ${kW} ${kH}`} style={{ width: "100%", maxWidth: "320px", height: "auto" }} role="img" aria-label={t.kalman.title}>
              <rect x="0" y="0" width={kW} height={kH} fill="#ffffff" />
              {[40, 80, 105].map((r) => (
                <circle key={r} cx={kCx} cy={kCy} r={r * kScale} fill="none" stroke="#e2e8f0" strokeDasharray="3 3" />
              ))}
              <line x1={kCx - 115} y1={kCy} x2={kCx + 115} y2={kCy} stroke="#e2e8f0" />
              <line x1={kCx} y1={kCy - 115} x2={kCx} y2={kCy + 115} stroke="#e2e8f0" />

              {REACH_ANGLES.map((deg) => {
                const rad = (deg * Math.PI) / 180;
                const rx = toKx(80 * Math.cos(rad));
                const ry = toKy(80 * Math.sin(rad));
                const active = deg === targetAngleDeg;
                return (
                  <g key={deg} onClick={() => onChangeTargetAngle(deg)} style={{ cursor: "pointer" }}>
                    <circle
                      cx={rx}
                      cy={ry}
                      r={active ? 11 : 7}
                      fill={active ? "rgba(109, 40, 217, 0.16)" : "#f8fafc"}
                      stroke={active ? "#6d28d9" : "#94a3b8"}
                      strokeWidth={active ? 2 : 1.2}
                    />
                  </g>
                );
              })}

              {/* Ground-truth minimum-jerk intent path */}
              <polyline fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeDasharray="4 3" points={truePts} />
              {/* Decoded Kalman state-space trajectory */}
              <polyline fill="none" stroke="#6d28d9" strokeWidth="2.4" points={decPts} />
              <circle cx={kCx} cy={kCy} r="4" fill="#0f172a" />
              {lastPt && (
                <circle
                  cx={toKx(lastPt.decoded_x)}
                  cy={toKy(lastPt.decoded_y)}
                  r="5.5"
                  fill="#0d9488"
                  stroke="#ffffff"
                  strokeWidth="1.8"
                />
              )}
            </svg>
          </div>

          <div className="mini-stat-grid mini-stat-grid--4">
            <div className="mini-stat">
              <div className="mini-stat-label">{t.kalman.kalmanGainVel}</div>
              <div className="mini-stat-val">{kalman.steady_state_gain_vel.toFixed(3)}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">{t.kalman.trajectoryMse}</div>
              <div className="mini-stat-val">{kalman.trajectory_mse_mm2.toFixed(1)} mm2</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">{t.kalman.mseReduction}</div>
              <div className="mini-stat-val" style={{ color: "var(--accent-teal)" }}>
                -{kalman.mse_reduction_pct.toFixed(1)}%
              </div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">{t.kalman.endpointErr}</div>
              <div className="mini-stat-val">{kalman.endpoint_error_mm.toFixed(2)} mm</div>
            </div>
          </div>
        </div>

        {/* Right: 1024-Ch Micro-Thread Spike Sorting & SNR */}
        <div className="lab-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <h3 className="card-title">{t.kalman.spikeTitle}</h3>
              <p className="card-subtitle">{t.kalman.spikeSubtitle}</p>
            </div>
            <span className="badge badge--violet">{spikes.total_sites} SITES · 20 kHz</span>
          </div>

          <div className="svg-chart-wrap">
            <svg viewBox={`0 0 ${sW} ${sH}`} className="svg-chart" role="img" aria-label={t.kalman.spikeTitle}>
              <rect x="0" y="0" width={sW} height={sH} fill="#ffffff" />
              {[-100, -50, 0, 50].map((uv) => (
                <g key={uv}>
                  <line x1={sPadL} y1={sy(uv)} x2={sW - sPadR} y2={sy(uv)} stroke={uv === 0 ? "#cbd5e1" : "#f1f5f9"} />
                  <text x={sPadL - 6} y={sy(uv) + 3} textAnchor="end" fontSize="9" fontFamily="monospace" fill="#475569">
                    {uv}
                  </text>
                </g>
              ))}
              {/* Quiroga -4*sigma_MAD spike detection threshold */}
              <line
                x1={sPadL}
                y1={sy(spikes.detection_threshold_uv)}
                x2={sW - sPadR}
                y2={sy(spikes.detection_threshold_uv)}
                stroke="#e11d48"
                strokeWidth="1.2"
                strokeDasharray="4 3"
              />
              <text
                x={sW - sPadR - 4}
                y={sy(spikes.detection_threshold_uv) - 4}
                textAnchor="end"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="monospace"
                fill="#e11d48"
              >
                -4 MAD ({spikes.detection_threshold_uv.toFixed(1)} uV)
              </text>

              {spikes.units.map((unit, idx) => {
                const pts = unit.mean_waveform_uv
                  .map((v, i) => `${sx(spikes.waveform_time_ms[i]).toFixed(1)},${sy(v).toFixed(1)}`)
                  .join(" ");
                return (
                  <polyline
                    key={unit.unit_id}
                    fill="none"
                    stroke={UNIT_COLORS[idx % UNIT_COLORS.length]}
                    strokeWidth="2.1"
                    points={pts}
                  />
                );
              })}

              {[0, 0.6, 1.2, 1.8, 2.4].map((ms) => (
                <text key={ms} x={sx(ms)} y={sH - 8} textAnchor="middle" fontSize="9" fontFamily="monospace" fill="#475569">
                  {ms.toFixed(1)} ms
                </text>
              ))}
            </svg>
          </div>

          <div className="mini-stat-grid mini-stat-grid--4">
            <div className="mini-stat">
              <div className="mini-stat-label">{t.kalman.arraySites}</div>
              <div className="mini-stat-val">{spikes.active_yield_pct.toFixed(1)}%</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">{t.kalman.meanSnr}</div>
              <div className="mini-stat-val" style={{ color: "var(--accent-violet)" }}>
                {spikes.mean_snr_db.toFixed(1)} dB
              </div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">{t.kalman.madFloor}</div>
              <div className="mini-stat-val">{spikes.noise_sigma_mad_uv.toFixed(2)} uV</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">{t.kalman.popItr}</div>
              <div className="mini-stat-val" style={{ color: "var(--accent-teal)" }}>
                {spikes.population_itr_bits_per_min.toFixed(1)} bpm
              </div>
            </div>
          </div>

          <div className="table-scroll">
            <table className="clinical-table">
              <thead>
                <tr>
                  <th>Unit</th>
                  <th>Cell Class</th>
                  <th>P2P (uV)</th>
                  <th>SNR (dB)</th>
                  <th>Rate (Hz)</th>
                  <th>ISI %</th>
                </tr>
              </thead>
              <tbody>
                {spikes.units.map((u, idx) => (
                  <tr key={u.unit_id}>
                    <td className="mono" style={{ fontWeight: 700, color: UNIT_COLORS[idx % UNIT_COLORS.length] }}>
                      {u.unit_id}
                    </td>
                    <td>{u.cell_class}</td>
                    <td className="mono">{u.peak_to_peak_uv.toFixed(1)}</td>
                    <td className="mono" style={{ fontWeight: 700 }}>{u.snr_db.toFixed(2)}</td>
                    <td className="mono">{u.firing_rate_hz.toFixed(1)}</td>
                    <td className="mono">{u.isi_violation_pct.toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom full-width card: 2nd-Order Butterworth IIR Frequency Response */}
      <div className="lab-card">
        <div className="card-header">
          <div>
            <h3 className="card-title">{t.kalman.butterTitle}</h3>
            <p className="card-subtitle">{t.kalman.butterSubtitle}</p>
          </div>
          <div className="stage-header-badges">
            <span className="badge badge--violet">
              {butterworth.low_hz}-{butterworth.high_hz} Hz ({butterworth.cutoff_low_single_db.toFixed(2)} dB @ f_L)
            </span>
            <span className="badge badge--teal">0.0 samp group delay</span>
          </div>
        </div>
        <div className="svg-chart-wrap">
          <svg viewBox={`0 0 ${bW} ${bH}`} className="svg-chart" role="img" aria-label={t.kalman.butterTitle}>
            <rect x="0" y="0" width={bW} height={bH} fill="#ffffff" />
            {[0, -3, -20, -40].map((db) => (
              <g key={db}>
                <line
                  x1={bPadL}
                  y1={by(db)}
                  x2={bW - bPadR}
                  y2={by(db)}
                  stroke={db === -3 ? "#e11d48" : "#e2e8f0"}
                  strokeDasharray={db === -3 ? "3 3" : undefined}
                />
                <text x={bPadL - 6} y={by(db) + 3} textAnchor="end" fontSize="9" fontFamily="monospace" fill="#475569">
                  {db} dB
                </text>
              </g>
            ))}
            {[0, 10, 20, 30, 40, 50, 60, 70, 80].map((hz) => (
              <text key={hz} x={bx(hz)} y={bH - 8} textAnchor="middle" fontSize="9" fontFamily="monospace" fill="#475569">
                {hz} Hz
              </text>
            ))}
            <polyline fill="none" stroke="#0d9488" strokeWidth="1.8" strokeDasharray="4 2" points={singleDbPts} />
            <polyline fill="none" stroke="#6d28d9" strokeWidth="2.2" points={zeroDbPts} />
          </svg>
        </div>
      </div>
    </div>
  );
};

export default KalmanSpikeLab;
