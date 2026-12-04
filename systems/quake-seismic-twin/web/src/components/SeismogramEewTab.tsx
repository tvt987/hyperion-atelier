import React from 'react';
import type {
  EarlyWarningResult,
  RuptureResult,
  SeismicScenarioInput,
} from '../engine/seismicPhysics';
import type { Translations } from '../i18n/translations';

interface SeismogramEewTabProps {
  input: SeismicScenarioInput;
  rupture: RuptureResult;
  eew: EarlyWarningResult;
  onUpdateInput: (patch: Partial<SeismicScenarioInput>) => void;
  t: Translations;
}

export const SeismogramEewTab: React.FC<SeismogramEewTabProps> = ({
  input,
  rupture,
  eew,
  onUpdateInput,
  t,
}) => {
  // 1. 3-Component Seismogram SVG geometry
  const sWidth = 860;
  const sHeight = 320;
  const sPadL = 122;
  const sPadR = 24;
  const sPadT = 26;
  const sPadB = 34;
  const plotW = sWidth - sPadL - sPadR;
  const plotH = sHeight - sPadT - sPadB;

  const maxTime = eew.seismogram[eew.seismogram.length - 1]?.timeS || 40;
  const maxAmp = Math.max(
    0.05,
    ...eew.seismogram.map((s) => Math.max(Math.abs(s.zG), Math.abs(s.nG), Math.abs(s.eG)))
  );

  const mapTimeX = (timeS: number) => sPadL + (timeS / maxTime) * plotW;

  const buildTracePath = (selector: (s: (typeof eew.seismogram)[number]) => number, laneIdx: number) => {
    const laneH = plotH / 3;
    const centerY = sPadT + laneH * (laneIdx + 0.5);
    const scaleY = (laneH * 0.42) / maxAmp;
    return eew.seismogram
      .map((sample, idx) => {
        const x = mapTimeX(sample.timeS).toFixed(1);
        const y = (centerY - selector(sample) * scaleY).toFixed(1);
        return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
      })
      .join(' ');
  };

  const zPath = buildTracePath((s) => s.zG, 0);
  const nPath = buildTracePath((s) => s.nG, 1);
  const ePath = buildTracePath((s) => s.eG, 2);

  const pX = mapTimeX(Math.min(eew.pArrivalS, maxTime));
  const sX = mapTimeX(Math.min(eew.sArrivalS, maxTime));
  const detectX = mapTimeX(Math.min(eew.pArrivalS + eew.detectionLatencyS, eew.sArrivalS));

  // 2. PGA Attenuation & MMI Intensity SVG geometry (5-200 km)
  const aWidth = 680;
  const aHeight = 300;
  const aPadL = 58;
  const aPadR = 54;
  const aPadT = 24;
  const aPadB = 42;
  const aPlotW = aWidth - aPadL - aPadR;
  const aPlotH = aHeight - aPadT - aPadB;

  const maxPga = Math.max(0.25, ...rupture.attenuationProfile.map((p) => p.pgaG)) * 1.12;
  const mapDistX = (km: number) => aPadL + ((km - 5) / 195) * aPlotW;
  const mapPgaY = (g: number) => aPadT + aPlotH - (Math.min(g, maxPga) / maxPga) * aPlotH;
  const mapMmiY = (mmi: number) => aPadT + aPlotH - ((mmi - 1) / 9) * aPlotH;

  const soilPgaPath = rupture.attenuationProfile
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${mapDistX(pt.distanceKm).toFixed(1)},${mapPgaY(pt.pgaG).toFixed(1)}`)
    .join(' ');
  const rockPgaPath = rupture.attenuationProfile
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${mapDistX(pt.distanceKm).toFixed(1)},${mapPgaY(pt.pgaRockG).toFixed(1)}`)
    .join(' ');
  const mmiPath = rupture.attenuationProfile
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${mapDistX(pt.distanceKm).toFixed(1)},${mapMmiY(pt.mmi).toFixed(1)}`)
    .join(' ');

  const stationClampedKm = Math.min(200, Math.max(5, input.epicentralDistanceKm));
  const stationMarkerX = mapDistX(stationClampedKm);
  const stationMarkerY = mapPgaY(rupture.pgaG);

  const alertTone =
    eew.alertTier === 'CRITICAL_SHUTDOWN'
      ? 'coral'
      : eew.alertTier === 'STRONG_WARNING'
        ? 'amber'
        : eew.alertTier === 'ADVISORY'
          ? 'indigo'
          : 'teal';

  return (
    <div className="obs-stack">
      {/* 3-Component Seismogram */}
      <section className="obs-card">
        <div className="obs-card-head">
          <div>
            <h2 className="obs-card-title">{t.eew.seismogramTitle}</h2>
            <p className="obs-card-sub">{t.eew.seismogramSubtitle}</p>
          </div>
          <div className="obs-btn-group">
            <span className="obs-pill indigo">
              {t.eew.pArrival}: {eew.pArrivalS.toFixed(1)}s
            </span>
            <span className="obs-pill amber">
              {t.eew.warningWindow}: {eew.netWarningLeadS.toFixed(1)}s
            </span>
            <span className="obs-pill coral">
              {t.eew.sArrival}: {eew.sArrivalS.toFixed(1)}s
            </span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${sWidth} ${sHeight}`}
          className="obs-svg-frame"
          role="img"
          aria-label={t.eew.seismogramTitle}
        >
          {/* Shaded EEW Warning Window */}
          <rect
            x={pX}
            y={sPadT}
            width={Math.max(0, sX - pX)}
            height={plotH}
            fill="#EEF2FF"
            opacity="0.72"
          />
          {!eew.inBlindZone && sX > detectX && (
            <rect
              x={detectX}
              y={sPadT}
              width={Math.max(0, sX - detectX)}
              height={plotH}
              fill="#FEF3C7"
              opacity="0.72"
            />
          )}

          {/* Horizontal lane dividers & baselines */}
          {[0, 1, 2].map((lane) => {
            const laneH = plotH / 3;
            const cy = sPadT + laneH * (lane + 0.5);
            const topY = sPadT + laneH * lane;
            const labels = [t.eew.channelZ, t.eew.channelN, t.eew.channelE];
            return (
              <g key={lane}>
                {lane > 0 && (
                  <line x1={sPadL} y1={topY} x2={sWidth - sPadR} y2={topY} stroke="#DCE7E3" />
                )}
                <line
                  x1={sPadL}
                  y1={cy}
                  x2={sWidth - sPadR}
                  y2={cy}
                  stroke="#C4D6D0"
                  strokeDasharray="3 4"
                />
                <text
                  x={10}
                  y={cy + 4}
                  fontFamily="monospace"
                  fontSize="11"
                  fontWeight="700"
                  fill="#3F5753"
                >
                  {labels[lane]}
                </text>
              </g>
            );
          })}

          {/* Time grid ticks */}
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map((frac) => {
            const tx = sPadL + frac * plotW;
            const sec = frac * maxTime;
            return (
              <g key={frac}>
                <line x1={tx} y1={sPadT} x2={tx} y2={sHeight - sPadB} stroke="#E4EEEC" />
                <text
                  x={tx}
                  y={sHeight - 12}
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize="10.5"
                  fill="#627A75"
                >
                  {sec.toFixed(0)}s
                </text>
              </g>
            );
          })}

          {/* Traces */}
          <path d={zPath} fill="none" stroke="#4F46E5" strokeWidth="1.65" />
          <path d={nPath} fill="none" stroke="#0F766E" strokeWidth="1.65" />
          <path d={ePath} fill="none" stroke="#E11D48" strokeWidth="1.65" />

          {/* P-wave & S-wave vertical onset markers */}
          <line
            x1={pX}
            y1={sPadT}
            x2={pX}
            y2={sHeight - sPadB}
            stroke="#4F46E5"
            strokeWidth="2"
            strokeDasharray="5 3"
          />
          <text
            x={pX + 4}
            y={sPadT - 7}
            fontFamily="monospace"
            fontSize="10.5"
            fontWeight="700"
            fill="#4F46E5"
          >
            P ({eew.pArrivalS.toFixed(1)}s)
          </text>

          <line
            x1={sX}
            y1={sPadT}
            x2={sX}
            y2={sHeight - sPadB}
            stroke="#E11D48"
            strokeWidth="2.2"
          />
          <text
            x={sX + 4}
            y={sPadT - 7}
            fontFamily="monospace"
            fontSize="10.5"
            fontWeight="700"
            fill="#E11D48"
          >
            S ({eew.sArrivalS.toFixed(1)}s)
          </text>

          <text
            x={sWidth - sPadR}
            y={sPadT - 7}
            textAnchor="end"
            fontFamily="monospace"
            fontSize="10.5"
            fill="#627A75"
          >
            Peak +/-{maxAmp.toFixed(3)} g
          </text>
        </svg>
      </section>

      {/* Bottom 2-Column Analytics: Attenuation Chart + EEW Kinematics & Protection Matrix */}
      <div className="obs-grid-2">
        <section className="obs-card">
          <div className="obs-card-head">
            <div>
              <h2 className="obs-card-title">{t.eew.attenuationTitle}</h2>
              <p className="obs-card-sub">{t.eew.attenuationSubtitle}</p>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${aWidth} ${aHeight}`}
            className="obs-svg-frame"
            role="img"
            aria-label={t.eew.attenuationTitle}
          >
            {/* Horizontal Gridlines */}
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const y = aPadT + aPlotH * (1 - f);
              const gVal = f * maxPga;
              const mmiVal = 1 + f * 9;
              return (
                <g key={f}>
                  <line x1={aPadL} y1={y} x2={aWidth - aPadR} y2={y} stroke="#E4EEEC" />
                  <text
                    x={aPadL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontFamily="monospace"
                    fontSize="10"
                    fill="#E11D48"
                  >
                    {gVal.toFixed(2)}g
                  </text>
                  <text
                    x={aWidth - aPadR + 8}
                    y={y + 4}
                    textAnchor="start"
                    fontFamily="monospace"
                    fontSize="10"
                    fill="#D97706"
                  >
                    {mmiVal.toFixed(1)}
                  </text>
                </g>
              );
            })}

            {/* Distance X ticks */}
            {[5, 40, 80, 120, 160, 200].map((km) => {
              const x = mapDistX(km);
              return (
                <g key={km}>
                  <line x1={x} y1={aPadT} x2={x} y2={aHeight - aPadB} stroke="#E4EEEC" />
                  <text
                    x={x}
                    y={aHeight - aPadB + 16}
                    textAnchor="middle"
                    fontFamily="monospace"
                    fontSize="10"
                    fill="#627A75"
                  >
                    {km} km
                  </text>
                </g>
              );
            })}

            {/* Curves */}
            <path d={rockPgaPath} fill="none" stroke="#0F766E" strokeWidth="2" strokeDasharray="6 4" />
            <path d={soilPgaPath} fill="none" stroke="#E11D48" strokeWidth="2.5" />
            <path d={mmiPath} fill="none" stroke="#D97706" strokeWidth="2.2" />

            {/* Active Station Marker */}
            <line
              x1={stationMarkerX}
              y1={aPadT}
              x2={stationMarkerX}
              y2={aHeight - aPadB}
              stroke="#4F46E5"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            <circle cx={stationMarkerX} cy={stationMarkerY} r="5.5" fill="#4F46E5" stroke="#FFFFFF" strokeWidth="2" />

            {/* Axis Titles */}
            <text
              x={aPadL + aPlotW / 2}
              y={aHeight - 8}
              textAnchor="middle"
              fontFamily="sans-serif"
              fontSize="11"
              fontWeight="700"
              fill="#3F5753"
            >
              {t.eew.distanceAxis}
            </text>
            <text x={aPadL} y={14} fontFamily="monospace" fontSize="10.5" fontWeight="700" fill="#E11D48">
              {t.eew.pgaAxis}
            </text>
            <text
              x={aWidth - aPadR}
              y={14}
              textAnchor="end"
              fontFamily="monospace"
              fontSize="10.5"
              fontWeight="700"
              fill="#D97706"
            >
              {t.eew.mmiAxis}
            </text>
          </svg>

          <div className="obs-legend-bar" style={{ marginTop: 10 }}>
            <span className="obs-swatch">
              <span className="obs-swatch-dot" style={{ background: '#E11D48' }} />
              {t.eew.soilPgaCurve} ({input.vs30Ms} m/s)
            </span>
            <span className="obs-swatch">
              <span className="obs-swatch-dot" style={{ background: '#0F766E' }} />
              {t.eew.rockPgaCurve}
            </span>
            <span className="obs-swatch">
              <span className="obs-swatch-dot" style={{ background: '#D97706' }} />
              {t.eew.mmiCurve}
            </span>
            <span className="obs-swatch">
              <span className="obs-swatch-dot" style={{ background: '#4F46E5' }} />
              {t.eew.stationMarker} ({input.epicentralDistanceKm} km)
            </span>
          </div>
        </section>

        <section className="obs-card obs-stack" style={{ gap: 12 }}>
          <div className="obs-card-head" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="obs-card-title">{t.eew.kinematicsTitle}</h2>
              <p className="obs-card-sub">{t.eew.mitigationSubtitle}</p>
            </div>
            <span className={`obs-pill ${alertTone}`}>{t.eew.alertTiers[eew.alertTier]}</span>
          </div>

          <div className="obs-slider-grid">
            <div className="obs-slider-item">
              <div className="obs-slider-head">
                <span>{t.controls.epicentralDistance}</span>
                <span className="obs-slider-val">{input.epicentralDistanceKm} km</span>
              </div>
              <input
                type="range"
                className="obs-range"
                min={5}
                max={200}
                step={1}
                value={input.epicentralDistanceKm}
                onChange={(e) => onUpdateInput({ epicentralDistanceKm: Number(e.target.value) })}
              />
            </div>
            <div className="obs-slider-item">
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
          </div>

          <div className="obs-mini-metrics" style={{ borderTop: 'none', paddingTop: 0 }}>
            <div className="obs-mini-item">
              <span className="obs-mini-label">{t.eew.hypocentralDist}</span>
              <span className="obs-mini-val">{eew.hypocentralDistanceKm.toFixed(1)} km</span>
            </div>
            <div className="obs-mini-item">
              <span className="obs-mini-label">{t.eew.spInterval}</span>
              <span className="obs-mini-val">{eew.spIntervalS.toFixed(2)} s</span>
            </div>
            <div className="obs-mini-item">
              <span className="obs-mini-label">{t.eew.blindZoneRadius}</span>
              <span className="obs-mini-val">{eew.blindZoneRadiusKm.toFixed(1)} km</span>
            </div>
            <div className="obs-mini-item">
              <span className="obs-mini-label">{t.eew.surfaceWaveArrival}</span>
              <span className="obs-mini-val">T+{eew.surfaceArrivalS.toFixed(1)} s</span>
            </div>
          </div>

          <div className="obs-table-wrap">
            <table className="obs-table">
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
                  const pillCls =
                    act.status === 'TRIGGERED'
                      ? 'teal'
                      : act.status === 'BLIND_ZONE'
                        ? 'coral'
                        : 'amber';
                  const statusText =
                    act.status === 'TRIGGERED'
                      ? t.eew.statusTriggered
                      : act.status === 'BLIND_ZONE'
                        ? t.eew.statusBlindZone
                        : t.eew.statusStandby;
                  return (
                    <tr key={act.systemId}>
                      <td style={{ fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
                        {t.eew.systems[act.systemId] ?? act.label}
                      </td>
                      <td>{act.requiredLeadS.toFixed(1)} s</td>
                      <td>{act.marginS >= 0 ? `+${act.marginS.toFixed(1)} s` : `${act.marginS.toFixed(1)} s`}</td>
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
      </div>
    </div>
  );
};

export default SeismogramEewTab;
