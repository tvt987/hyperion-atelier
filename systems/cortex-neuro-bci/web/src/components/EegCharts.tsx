import React from "react";
import type { ChannelTelemetry, ErpSample, PsdPoint, WaveformLead } from "../engine/neuroDsp";
import type { Translations } from "../i18n/translations";

export const EegWaveformStripSvg: React.FC<{
  leads: WaveformLead[];
  timeMs: number[];
  compact?: boolean;
  t: Translations;
}> = ({ leads, timeMs, compact = false, t }) => {
  const width = 760;
  const rowH = compact ? 34 : 44;
  const topPad = 20;
  const bottomPad = 24;
  const leftPad = 64;
  const rightPad = 76;
  const height = topPad + leads.length * rowH + bottomPad;
  const plotW = width - leftPad - rightPad;
  const maxT = timeMs[timeMs.length - 1] || 2000;
  const leadColors = ["#111827", "#374151", "#6d28d9", "#0d9488", "#e11d48", "#4f46e5", "#0d9488", "#6d28d9"];

  return (
    <div className="svg-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="svg-chart"
        role="img"
        aria-label={t.spectral.waveformTitle}
      >
        <rect x="0" y="0" width={width} height={height} fill="#ffffff" />
        {/* Clinical vertical time grid (every 250 ms) */}
        {[0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((frac) => {
          const x = leftPad + frac * plotW;
          const ms = Math.round(frac * maxT);
          return (
            <g key={frac}>
              <line x1={x} y1={topPad} x2={x} y2={height - bottomPad} stroke="#f3f4f6" strokeWidth="1" />
              <text
                x={x}
                y={height - 7}
                textAnchor="middle"
                fontSize="9.5"
                fontFamily="IBM Plex Mono, monospace"
                fill="#6b7280"
              >
                {ms} ms
              </text>
            </g>
          );
        })}

        {leads.map((lead, idx) => {
          const centerY = topPad + idx * rowH + rowH * 0.5;
          const scaleY = (rowH * 0.36) / 48.0;
          const pts = lead.samples_uv
            .map((v, i) => {
              const x = leftPad + (i / Math.max(1, lead.samples_uv.length - 1)) * plotW;
              const clamped = Math.max(-55, Math.min(55, v));
              const y = centerY - clamped * scaleY;
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(" ");

          return (
            <g key={lead.channel}>
              <line
                x1={leftPad}
                y1={centerY}
                x2={width - rightPad}
                y2={centerY}
                stroke="#e5e7eb"
                strokeWidth="0.8"
                strokeDasharray="2 3"
              />
              <text
                x={leftPad - 10}
                y={centerY + 4}
                textAnchor="end"
                fontSize="11"
                fontWeight="700"
                fontFamily="IBM Plex Mono, monospace"
                fill="#111827"
              >
                {lead.channel}
              </text>
              <polyline
                fill="none"
                stroke={leadColors[idx % leadColors.length]}
                strokeWidth="1.35"
                points={pts}
              />
              <text
                x={width - rightPad + 8}
                y={centerY + 3.5}
                fontSize="9.5"
                fontFamily="IBM Plex Mono, monospace"
                fill="#6b7280"
              >
                {lead.rms_uv.toFixed(1)} uV
              </text>
            </g>
          );
        })}

        {/* Scale annotation */}
        <text
          x={width - rightPad}
          y={13}
          textAnchor="end"
          fontSize="9.5"
          fontFamily="IBM Plex Mono, monospace"
          fill="#6b7280"
        >
          {t.spectral.scaleLabel}
        </text>
      </svg>
    </div>
  );
};

export const PsdSpectrumSvg: React.FC<{
  psdCurve: PsdPoint[];
  notchHz: number;
  peakAlphaHz: number;
  t: Translations;
}> = ({ psdCurve, notchHz, peakAlphaHz, t }) => {
  const width = 680;
  const height = 270;
  const padL = 52;
  const padR = 20;
  const padT = 22;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxFreq = 80.0;

  const logScale = (v: number) => Math.log10(Math.max(v, 0.01));
  const minLog = -2.0;
  const maxLog = Math.max(
    1.8,
    ...psdCurve.map((pt) => Math.max(logScale(pt.power_uv2_hz), logScale(pt.raw_power_uv2_hz))),
  );

  const fx = (f: number) => padL + (Math.min(f, maxFreq) / maxFreq) * plotW;
  const fy = (v: number) => {
    const norm = (logScale(v) - minLog) / Math.max(0.5, maxLog - minLog);
    return padT + plotH * (1 - Math.max(0, Math.min(1, norm)));
  };

  const bands = [
    { name: "Delta", f0: 0.5, f1: 4, fill: "rgba(17, 24, 39, 0.05)" },
    { name: "Theta", f0: 4, f1: 8, fill: "rgba(13, 148, 136, 0.07)" },
    { name: "Alpha/Mu", f0: 8, f1: 13, fill: "rgba(109, 40, 217, 0.11)" },
    { name: "Beta", f0: 13, f1: 30, fill: "rgba(13, 148, 136, 0.05)" },
    { name: "Gamma", f0: 30, f1: 80, fill: "rgba(225, 29, 72, 0.04)" },
  ];

  const filtPts = psdCurve.map((pt) => `${fx(pt.freq_hz).toFixed(1)},${fy(pt.power_uv2_hz).toFixed(1)}`).join(" ");
  const rawPts = psdCurve.map((pt) => `${fx(pt.freq_hz).toFixed(1)},${fy(pt.raw_power_uv2_hz).toFixed(1)}`).join(" ");
  const areaPts = `${fx(0).toFixed(1)},${(padT + plotH).toFixed(1)} ${filtPts} ${fx(maxFreq).toFixed(1)},${(padT + plotH).toFixed(1)}`;

  return (
    <div className="svg-chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label={t.spectral.psdTitle}>
        <rect x="0" y="0" width={width} height={height} fill="#ffffff" />

        {bands.map((b) => {
          const x0 = fx(b.f0);
          const x1 = fx(b.f1);
          return (
            <g key={b.name}>
              <rect x={x0} y={padT} width={x1 - x0} height={plotH} fill={b.fill} />
              <text
                x={(x0 + x1) * 0.5}
                y={padT + 12}
                textAnchor="middle"
                fontSize="9"
                fontWeight="600"
                fontFamily="IBM Plex Mono, monospace"
                fill="#4b5563"
              >
                {b.name}
              </text>
            </g>
          );
        })}

        {/* Y gridlines */}
        {[-2, -1, 0, 1, 2].map((exp) => {
          const y = fy(Math.pow(10, exp));
          if (y < padT || y > padT + plotH) return null;
          return (
            <g key={exp}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#e5e7eb" strokeWidth="0.8" />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                fontSize="9"
                fontFamily="IBM Plex Mono, monospace"
                fill="#6b7280"
              >
                10^{exp}
              </text>
            </g>
          );
        })}

        {/* X axis ticks */}
        {[0, 10, 20, 30, 40, 50, 60, 70, 80].map((hz) => (
          <g key={hz}>
            <line x1={fx(hz)} y1={padT + plotH} x2={fx(hz)} y2={padT + plotH + 4} stroke="#9ca3af" />
            <text
              x={fx(hz)}
              y={height - 12}
              textAnchor="middle"
              fontSize="9.5"
              fontFamily="IBM Plex Mono, monospace"
              fill="#6b7280"
            >
              {hz} Hz
            </text>
          </g>
        ))}

        {/* Notch vertical marker */}
        <line
          x1={fx(notchHz)}
          y1={padT}
          x2={fx(notchHz)}
          y2={padT + plotH}
          stroke="#e11d48"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />
        <text
          x={fx(notchHz) + 4}
          y={padT + 26}
          fontSize="9"
          fontWeight="700"
          fontFamily="IBM Plex Mono, monospace"
          fill="#e11d48"
        >
          {t.spectral.notchMarker} {notchHz}Hz
        </text>

        {/* Peak Alpha marker */}
        <line
          x1={fx(peakAlphaHz)}
          y1={padT}
          x2={fx(peakAlphaHz)}
          y2={padT + plotH}
          stroke="#0d9488"
          strokeWidth="1"
          strokeDasharray="2 2"
        />

        {/* Raw unfiltered dashed curve */}
        <polyline fill="none" stroke="#9ca3af" strokeWidth="1.2" strokeDasharray="4 3" points={rawPts} />
        {/* Filtered PSD fill & crisp Violet curve */}
        <polygon points={areaPts} fill="rgba(109, 40, 217, 0.12)" />
        <polyline fill="none" stroke="#6d28d9" strokeWidth="2.1" points={filtPts} />

        {/* Legend */}
        <g transform={`translate(${width - 255}, ${padT + 38})`}>
          <rect x="0" y="-10" width="230" height="22" rx="4" fill="rgba(255,255,255,0.9)" stroke="#e5e7eb" />
          <line x1="8" y1="1" x2="24" y2="1" stroke="#6d28d9" strokeWidth="2.2" />
          <text x="29" y="4" fontSize="9.5" fontFamily="IBM Plex Mono, monospace" fill="#111827">
            {t.spectral.filteredTrace}
          </text>
          <line x1="118" y1="1" x2="134" y2="1" stroke="#9ca3af" strokeWidth="1.4" strokeDasharray="3 2" />
          <text x="139" y="4" fontSize="9.5" fontFamily="IBM Plex Mono, monospace" fill="#4b5563">
            {t.spectral.rawTrace}
          </text>
        </g>
      </svg>
    </div>
  );
};

export const P300ErpCurveSvg: React.FC<{
  waveform: ErpSample[];
  peakLatencyMs: number;
  peakAmplitudeUv: number;
  t: Translations;
}> = ({ waveform, peakLatencyMs, peakAmplitudeUv, t }) => {
  const width = 620;
  const height = 240;
  const padL = 48;
  const padR = 18;
  const padT = 22;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const minT = -200;
  const maxT = 800;
  const minUv = -6;
  const maxUv = 18;

  const tx = (ms: number) => padL + ((ms - minT) / (maxT - minT)) * plotW;
  const uy = (uv: number) => padT + plotH * (1 - (uv - minUv) / (maxUv - minUv));

  const targetPts = waveform.map((pt) => `${tx(pt.time_ms).toFixed(1)},${uy(pt.target_uv).toFixed(1)}`).join(" ");
  const nonTargetPts = waveform.map((pt) => `${tx(pt.time_ms).toFixed(1)},${uy(pt.nontarget_uv).toFixed(1)}`).join(" ");

  return (
    <div className="svg-chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label={t.decoders.erpChartTitle}>
        <rect x="0" y="0" width={width} height={height} fill="#ffffff" />

        {/* P300 clinical detection window (+250..+400ms) */}
        <rect
          x={tx(250)}
          y={padT}
          width={tx(400) - tx(250)}
          height={plotH}
          fill="rgba(225, 29, 72, 0.08)"
        />
        <text
          x={(tx(250) + tx(400)) * 0.5}
          y={padT + 12}
          textAnchor="middle"
          fontSize="9"
          fontWeight="600"
          fontFamily="IBM Plex Mono, monospace"
          fill="#e11d48"
        >
          P300 (+250..400ms)
        </text>

        {/* Horizontal voltage grid */}
        {[-5, 0, 5, 10, 15].map((uv) => (
          <g key={uv}>
            <line
              x1={padL}
              y1={uy(uv)}
              x2={width - padR}
              y2={uy(uv)}
              stroke={uv === 0 ? "#9ca3af" : "#f3f4f6"}
              strokeWidth={uv === 0 ? "1.1" : "0.9"}
            />
            <text
              x={padL - 7}
              y={uy(uv) + 3.5}
              textAnchor="end"
              fontSize="9.5"
              fontFamily="IBM Plex Mono, monospace"
              fill="#6b7280"
            >
              {uv > 0 ? `+${uv}` : uv}
            </text>
          </g>
        ))}

        {/* Vertical stimulus onset (0 ms) and ticks */}
        {[-200, 0, 200, 300, 400, 600, 800].map((ms) => (
          <g key={ms}>
            <line
              x1={tx(ms)}
              y1={padT}
              x2={tx(ms)}
              y2={padT + plotH}
              stroke={ms === 0 ? "#111827" : "#f3f4f6"}
              strokeWidth={ms === 0 ? "1.2" : "0.8"}
              strokeDasharray={ms === 0 ? "4 3" : undefined}
            />
            <text
              x={tx(ms)}
              y={height - 12}
              textAnchor="middle"
              fontSize="9.5"
              fontFamily="IBM Plex Mono, monospace"
              fill={ms === 0 ? "#111827" : "#6b7280"}
            >
              {ms > 0 ? `+${ms}` : ms}
            </text>
          </g>
        ))}

        {/* Non-Target curve (Clinical Teal) */}
        <polyline fill="none" stroke="#0d9488" strokeWidth="1.6" strokeDasharray="4 2" points={nonTargetPts} />
        {/* Target Oddball curve (Evoked Coral) */}
        <polyline fill="none" stroke="#e11d48" strokeWidth="2.3" points={targetPts} />

        {/* Peak P300 callout */}
        <circle cx={tx(peakLatencyMs)} cy={uy(peakAmplitudeUv)} r="4.8" fill="#e11d48" stroke="#ffffff" strokeWidth="1.6" />
        <text
          x={tx(peakLatencyMs) + 8}
          y={uy(peakAmplitudeUv) + 3}
          fontSize="10"
          fontWeight="700"
          fontFamily="IBM Plex Mono, monospace"
          fill="#e11d48"
        >
          +{peakLatencyMs.toFixed(0)}ms ({peakAmplitudeUv.toFixed(1)} uV)
        </text>
      </svg>
    </div>
  );
};

export const ImpedanceCapSvg: React.FC<{
  channels: ChannelTelemetry[];
  selectedChannel: string;
  onSelectChannel: (name: string) => void;
  t: Translations;
}> = ({ channels, selectedChannel, onSelectChannel, t }) => {
  return (
    <div className="svg-chart-wrap" style={{ padding: "8px", display: "flex", justifyContent: "center" }}>
      <svg viewBox="0 0 380 355" style={{ width: "100%", maxWidth: "360px", height: "auto" }} role="img" aria-label={t.calibration.impedanceTitle}>
        <polygon points="190,14 177,38 203,38" fill="#f3f4f6" stroke="#9ca3af" strokeWidth="1.5" />
        <ellipse cx="42" cy="180" rx="10" ry="26" fill="#f3f4f6" stroke="#9ca3af" strokeWidth="1.4" />
        <ellipse cx="338" cy="180" rx="10" ry="26" fill="#f3f4f6" stroke="#9ca3af" strokeWidth="1.4" />
        <circle cx="190" cy="180" r="142" fill="#f9fafb" stroke="#d1d5db" strokeWidth="1.8" />
        <line x1="190" y1="38" x2="190" y2="322" stroke="#e5e7eb" strokeDasharray="3 3" />
        <line x1="48" y1="180" x2="332" y2="180" stroke="#e5e7eb" strokeDasharray="3 3" />

        {channels.map((ch) => {
          const cx = 190 + ch.x * 126;
          const cy = 180 - ch.z * 126;
          const isSel = ch.name === selectedChannel;
          const fill = ch.impedance_kohm <= 10.0 ? "#0d9488" : ch.impedance_kohm <= 12.0 ? "#6d28d9" : "#e11d48";
          return (
            <g key={ch.name} onClick={() => onSelectChannel(ch.name)} style={{ cursor: "pointer" }}>
              <circle
                cx={cx}
                cy={cy}
                r={isSel ? 8.5 : 6.2}
                fill={fill}
                stroke={isSel ? "#111827" : "#ffffff"}
                strokeWidth={isSel ? 2.2 : 1.2}
              />
              <title>{`${ch.name}: ${ch.impedance_kohm} kOhm (${ch.status})`}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
