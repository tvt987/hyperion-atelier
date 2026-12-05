import React from 'react';
import type {
  EarlyWarningResult,
  RuptureResult,
  SeismicScenarioInput,
} from '../engine/seismicPhysics';
import type { Translations } from '../i18n/translations';

export interface SeismogramEewTabProps {
  input: SeismicScenarioInput;
  rupture: RuptureResult;
  eew: EarlyWarningResult;
  ruptureClockS: number;
  onUpdateInput: (patch: Partial<SeismicScenarioInput>) => void;
  t: Translations;
}

export const SeismogramEewTab: React.FC<SeismogramEewTabProps> = ({
  input,
  rupture,
  eew,
  ruptureClockS,
  onUpdateInput,
  t,
}) => {
  // 1. Live 3-Component Seismogram SVG (with synced 0-45s playhead cursor)
  const sW = 336;
  const sH = 196;
  const padL = 34;
  const padR = 10;
  const padT = 20;
  const padB = 22;
  const plotW = sW - padL - padR;
  const plotH = sH - padT - padB;

  const maxTime = eew.seismogram[eew.seismogram.length - 1]?.timeS || 45;
  const maxAmp = Math.max(
    0.05,
    ...eew.seismogram.map((s) => Math.max(Math.abs(s.zG), Math.abs(s.nG), Math.abs(s.eG))),
  );
  const mapX = (sec: number) => padL + (Math.min(Math.max(sec, 0), maxTime) / maxTime) * plotW;

  const buildTrace = (sel: (s: (typeof eew.seismogram)[number]) => number, lane: number) => {
    const laneH = plotH / 3;
    const cy = padT + laneH * (lane + 0.5);
    const sy = (laneH * 0.42) / maxAmp;
    return eew.seismogram
      .map((s, idx) => `${idx === 0 ? 'M' : 'L'}${mapX(s.timeS).toFixed(1)},${(cy - sel(s) * sy).toFixed(1)}`)
      .join(' ');
  };

  const pX = mapX(eew.pArrivalS);
  const sX = mapX(eew.sArrivalS);
  const detectX = mapX(Math.min(eew.pArrivalS + eew.detectionLatencyS, eew.sArrivalS));
  const playX = mapX(ruptureClockS);

  // 2. GMPE Attenuation Chart SVG (5-200 km)
  const aW = 336;
  const aH = 152;
  const aPadL = 38;
  const aPadR = 28;
  const aPadT = 16;
  const aPadB = 24;
  const aPlotW = aW - aPadL - aPadR;
  const aPlotH = aH - aPadT - aPadB;
  const maxPga = Math.max(0.25, ...rupture.attenuationProfile.map((p) => p.pgaG)) * 1.12;
  const mapKmX = (km: number) => aPadL + ((km - 5) / 195) * aPlotW;
  const mapG = (g: number) => aPadT + aPlotH - (Math.min(g, maxPga) / maxPga) * aPlotH;
  const mapMmi = (mmi: number) => aPadT + aPlotH - ((mmi - 1) / 9) * aPlotH;

  const soilPath = rupture.attenuationProfile
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${mapKmX(p.distanceKm).toFixed(1)},${mapG(p.pgaG).toFixed(1)}`)
    .join(' ');
  const rockPath = rupture.attenuationProfile
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${mapKmX(p.distanceKm).toFixed(1)},${mapG(p.pgaRockG).toFixed(1)}`)
    .join(' ');
  const mmiPath = rupture.attenuationProfile
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${mapKmX(p.distanceKm).toFixed(1)},${mapMmi(p.mmi).toFixed(1)}`)
    .join(' ');
  const stX = mapKmX(Math.min(200, Math.max(5, input.epicentralDistanceKm)));
  const stY = mapG(rupture.pgaG);

  const alertTone =
    eew.alertTier === 'CRITICAL_SHUTDOWN'
      ? 'coral'
      : eew.alertTier === 'STRONG_WARNING'
        ? 'amber'
        : eew.alertTier === 'ADVISORY'
          ? 'indigo'
          : 'teal';

  const eewIssueTime = eew.pArrivalS + eew.detectionLatencyS;
  const sCountdown = Math.max(0, eew.sArrivalS - ruptureClockS);

  return (
    <div className="dw-stack">
      {/* 3-Component Live Synced Seismogram */}
      <section className="dw-card">
        <div className="dw-card-head">
          <div>
            <h3 className="dw-title">{t.eew.seismogramTitle}</h3>
            <p className="dw-sub">{t.eew.seismogramSubtitle}</p>
          </div>
          <span className={`obs-pill ${alertTone}`}>{t.eew.alertTiers[eew.alertTier]}</span>
        </div>

        <svg viewBox={`0 0 ${sW} ${sH}`} className="obs-svg-frame" role="img" aria-label={t.eew.seismogramTitle}>
          <rect x={pX} y={padT} width={Math.max(0, sX - pX)} height={plotH} fill="#eef2ff" opacity="0.82" />
          {!eew.inBlindZone && sX > detectX && (
            <rect x={detectX} y={padT} width={Math.max(0, sX - detectX)} height={plotH} fill="#fef3c7" opacity="0.82" />
          )}
          {[0, 1, 2].map((lane) => {
            const laneH = plotH / 3;
            const cy = padT + laneH * (lane + 0.5);
            const labels = [t.eew.channelZ, t.eew.channelN, t.eew.channelE];
            return (
              <g key={lane}>
                <line x1={padL} y1={cy} x2={sW - padR} y2={cy} stroke="#cbd9d4" strokeDasharray="2 3" />
                <text x={4} y={cy + 3} fontFamily="monospace" fontSize="9.5" fontWeight="700" fill="#3f5753">
                  {labels[lane]}
                </text>
              </g>
            );
          })}
          {[0, 15, 30, 45].map((sec) => (
            <text
              key={sec}
              x={mapX(sec)}
              y={sH - 6}
              textAnchor="middle"
              fontFamily="monospace"
              fontSize="9"
              fill="#627a75"
            >
              {sec}s
            </text>
          ))}
          <path d={buildTrace((s) => s.zG, 0)} fill="none" stroke="#4f46e5" strokeWidth="1.4" />
          <path d={buildTrace((s) => s.nG, 1)} fill="none" stroke="#0f766e" strokeWidth="1.4" />
          <path d={buildTrace((s) => s.eG, 2)} fill="none" stroke="#e11d48" strokeWidth="1.4" />

          <line x1={pX} y1={padT} x2={pX} y2={sH - padB} stroke="#4f46e5" strokeWidth="1.5" strokeDasharray="4 2" />
          <text x={pX + 3} y={13} fontFamily="monospace" fontSize="9" fontWeight="700" fill="#4f46e5">
            {t.eew.pArrival} {eew.pArrivalS.toFixed(1)}s
          </text>
          <line x1={sX} y1={padT} x2={sX} y2={sH - padB} stroke="#e11d48" strokeWidth="1.7" />
          <text x={sX + 3} y={13} fontFamily="monospace" fontSize="9" fontWeight="700" fill="#e11d48">
            {t.eew.sArrival} {eew.sArrivalS.toFixed(1)}s
          </text>

          {/* Live Synchronized Playhead Cursor */}
          <line x1={playX} y1={padT - 2} x2={playX} y2={sH - padB} stroke="#0f172a" strokeWidth="1.8" />
          <circle cx={playX} cy={padT - 2} r="3" fill="#d97706" />
        </svg>

        <div className="dw-kv-grid-4">
          <div className="dw-kv">
            <span>{t.eew.hypocentralDist}</span>
            <strong>{eew.hypocentralDistanceKm.toFixed(1)} km</strong>
          </div>
          <div className="dw-kv">
            <span>{t.eew.spInterval}</span>
            <strong>{eew.spIntervalS.toFixed(1)} s</strong>
          </div>
          <div className="dw-kv">
            <span>{t.eew.netLeadTime}</span>
            <strong>{eew.netWarningLeadS.toFixed(1)} s</strong>
          </div>
          <div className="dw-kv">
            <span>{t.eew.blindZoneRadius}</span>
            <strong>{eew.blindZoneRadiusKm.toFixed(1)} km</strong>
          </div>
        </div>

        <div className="dw-slider-row">
          <div className="obs-slider-head">
            <span>{t.controls.detectionLatency}</span>
            <span className="obs-slider-val">{input.detectionLatencyS.toFixed(1)} s</span>
          </div>
          <input
            type="range"
            className="obs-range"
            min={0.5}
            max={6.0}
            step={0.1}
            value={input.detectionLatencyS}
            onChange={(e) => onUpdateInput({ detectionLatencyS: Number(e.target.value) })}
          />
        </div>
      </section>

      {/* Automated EEW Critical Infrastructure Shutdown Countdown */}
      <section className="dw-card">
        <div className="dw-card-head">
          <h3 className="dw-title">{t.eew.mitigationTitle}</h3>
          <span className="obs-pill indigo">
            S-hit {sCountdown > 0 ? `-${sCountdown.toFixed(1)}s` : 'NOW'}
          </span>
        </div>
        <div className="obs-table-wrap">
          <table className="obs-table dw-compact-table">
            <thead>
              <tr>
                <th>{t.eew.colSystem}</th>
                <th>{t.eew.colRequiredLead}</th>
                <th>{t.eew.colMargin}</th>
                <th>{t.eew.colStatus}</th>
              </tr>
            </thead>
            <tbody>
              {eew.mitigationActions.map((act) => {
                const scrammedNow = act.status === 'TRIGGERED' && ruptureClockS >= eewIssueTime;
                const pillCls =
                  act.status === 'TRIGGERED' ? 'teal' : act.status === 'BLIND_ZONE' ? 'coral' : 'amber';
                const statusText = scrammedNow
                  ? t.eew.statusActiveNow
                  : act.status === 'TRIGGERED'
                    ? t.eew.statusTriggered
                    : act.status === 'BLIND_ZONE'
                      ? t.eew.statusBlindZone
                      : t.eew.statusStandby;
                return (
                  <tr key={act.systemId}>
                    <td className="dw-text-cell">{t.eew.systems[act.systemId] ?? act.label}</td>
                    <td>{act.requiredLeadS.toFixed(1)}s</td>
                    <td>{act.marginS >= 0 ? `+${act.marginS.toFixed(1)}s` : `${act.marginS.toFixed(1)}s`}</td>
                    <td>
                      <span className={`obs-pill ${pillCls}`}>{statusText}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* GMPE PGA Attenuation & MMI Curve */}
      <section className="dw-card">
        <div className="dw-card-head">
          <h3 className="dw-title">{t.eew.attenuationTitle}</h3>
          <span className="obs-pill amber">x{rupture.siteAmplificationFactor.toFixed(2)} Vs30</span>
        </div>
        <svg viewBox={`0 0 ${aW} ${aH}`} className="obs-svg-frame" role="img" aria-label={t.eew.attenuationTitle}>
          {[0, 0.5, 1].map((f) => {
            const y = aPadT + aPlotH * (1 - f);
            return (
              <g key={f}>
                <line x1={aPadL} y1={y} x2={aW - aPadR} y2={y} stroke="#e4eeec" />
                <text x={aPadL - 4} y={y + 3} textAnchor="end" fontFamily="monospace" fontSize="8.5" fill="#e11d48">
                  {(f * maxPga).toFixed(2)}g
                </text>
                <text x={aW - aPadR + 4} y={y + 3} fontFamily="monospace" fontSize="8.5" fill="#d97706">
                  {(1 + f * 9).toFixed(0)}
                </text>
              </g>
            );
          })}
          {[5, 50, 100, 150, 200].map((km) => (
            <text
              key={km}
              x={mapKmX(km)}
              y={aH - 6}
              textAnchor="middle"
              fontFamily="monospace"
              fontSize="8.5"
              fill="#627a75"
            >
              {km}km
            </text>
          ))}
          <path d={rockPath} fill="none" stroke="#0f766e" strokeWidth="1.6" strokeDasharray="4 3" />
          <path d={soilPath} fill="none" stroke="#e11d48" strokeWidth="2.1" />
          <path d={mmiPath} fill="none" stroke="#d97706" strokeWidth="1.6" />
          <line x1={stX} y1={aPadT} x2={stX} y2={aH - aPadB} stroke="#4f46e5" strokeWidth="1.2" strokeDasharray="3 2" />
          <circle cx={stX} cy={stY} r="4" fill="#4f46e5" stroke="#ffffff" strokeWidth="1.5" />
        </svg>
        <div className="dw-legend-row">
          <span>
            <i style={{ background: '#e11d48' }} />
            {t.eew.soilPgaCurve}
          </span>
          <span>
            <i style={{ background: '#0f766e' }} />
            {t.eew.rockPgaCurve}
          </span>
          <span>
            <i style={{ background: '#d97706' }} />
            {t.eew.mmiCurve}
          </span>
        </div>
      </section>
    </div>
  );
};

export default SeismogramEewTab;
