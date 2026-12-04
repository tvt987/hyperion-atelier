import React from 'react';
import type { BuildingIsolationResult, SeismicScenarioInput } from '../engine/seismicPhysics';
import type { Translations } from '../i18n/translations';

interface BaseIsolationTabProps {
  input: SeismicScenarioInput;
  isolation: BuildingIsolationResult;
  onUpdateInput: (patch: Partial<SeismicScenarioInput>) => void;
  t: Translations;
}

export const BaseIsolationTab: React.FC<BaseIsolationTabProps> = ({
  input,
  isolation,
  onUpdateInput,
  t,
}) => {
  // 1. Inter-Story Drift Profile Chart (SVG)
  const dWidth = 640;
  const dHeight = 310;
  const dPadL = 56;
  const dPadR = 24;
  const dPadT = 26;
  const dPadB = 40;
  const dPlotW = dWidth - dPadL - dPadR;
  const dPlotH = dHeight - dPadT - dPadB;

  const maxDrift = Math.max(2.4, isolation.fixedPeakDriftPct * 1.15);
  const mapDriftX = (pct: number) => dPadL + (Math.min(pct, maxDrift) / maxDrift) * dPlotW;
  const mapStoryY = (story: number) =>
    dPadT + dPlotH - ((story - 0.5) / isolation.stories) * dPlotH;

  const fixedDriftPath = isolation.storyProfiles
    .map((s, idx) => `${idx === 0 ? 'M' : 'L'}${mapDriftX(s.fixedDriftPct).toFixed(1)},${mapStoryY(s.story).toFixed(1)}`)
    .join(' ');
  const isoDriftPath = isolation.storyProfiles
    .map((s, idx) => `${idx === 0 ? 'M' : 'L'}${mapDriftX(s.isolatedDriftPct).toFixed(1)},${mapStoryY(s.story).toFixed(1)}`)
    .join(' ');

  // 2. Response Spectrum Sa(T) SVG
  const spWidth = 640;
  const spHeight = 310;
  const spPadL = 58;
  const spPadR = 24;
  const spPadT = 26;
  const spPadB = 40;
  const spPlotW = spWidth - spPadL - spPadR;
  const spPlotH = spHeight - spPadT - spPadB;

  const maxSa = Math.max(0.4, ...isolation.responseSpectrum.map((p) => p.saFixedDampingG)) * 1.12;
  const mapPeriodX = (sec: number) => spPadL + (sec / 4.0) * spPlotW;
  const mapSaY = (g: number) => spPadT + spPlotH - (Math.min(g, maxSa) / maxSa) * spPlotH;

  const specFixedPath = isolation.responseSpectrum
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${mapPeriodX(pt.periodS).toFixed(1)},${mapSaY(pt.saFixedDampingG).toFixed(1)}`)
    .join(' ');
  const specIsoPath = isolation.responseSpectrum
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${mapPeriodX(pt.periodS).toFixed(1)},${mapSaY(pt.saIsolatedDampingG).toFixed(1)}`)
    .join(' ');

  const damageTone = (state: BuildingIsolationResult['fixedDamageState']) => {
    if (state === 'OPERATIONAL' || state === 'IMMEDIATE_OCCUPANCY') return 'teal';
    if (state === 'LIFE_SAFETY') return 'amber';
    return 'coral';
  };

  return (
    <div className="obs-stack">
      {/* Side-by-Side Comparison Header & Tuning */}
      <section className="obs-card obs-stack" style={{ gap: 14 }}>
        <div className="obs-card-head" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="obs-card-title">{t.isolation.headerTitle}</h2>
            <p className="obs-card-sub">{t.isolation.headerSubtitle}</p>
          </div>
          <span className="obs-pill teal">
            -{isolation.driftReductionPct.toFixed(1)}% {t.kpis.driftReduction}
          </span>
        </div>

        <div className="obs-grid-3">
          <div className="obs-slider-item">
            <div className="obs-slider-head">
              <span>{t.controls.stories}</span>
              <span className="obs-slider-val">
                {input.stories}F ({isolation.totalHeightM.toFixed(0)} m)
              </span>
            </div>
            <input
              type="range"
              className="obs-range"
              min={3}
              max={24}
              step={1}
              value={input.stories}
              onChange={(e) => onUpdateInput({ stories: Number(e.target.value) })}
            />
          </div>
          <div className="obs-slider-item">
            <div className="obs-slider-head">
              <span>{t.controls.isolatorPeriod}</span>
              <span className="obs-slider-val">{input.isolatorPeriodS.toFixed(2)} s</span>
            </div>
            <input
              type="range"
              className="obs-range"
              min={1.8}
              max={3.6}
              step={0.05}
              value={input.isolatorPeriodS}
              onChange={(e) => onUpdateInput({ isolatorPeriodS: Number(e.target.value) })}
            />
          </div>
          <div className="obs-slider-item">
            <div className="obs-slider-head">
              <span>{t.controls.isolatorDamping}</span>
              <span className="obs-slider-val">{(input.isolatorDampingRatio * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              className="obs-range"
              min={0.1}
              max={0.32}
              step={0.01}
              value={input.isolatorDampingRatio}
              onChange={(e) => onUpdateInput({ isolatorDampingRatio: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="obs-grid-2">
          <div className="obs-compare-card fixed">
            <div className="obs-card-head" style={{ marginBottom: 0 }}>
              <h3 className="obs-card-title">{t.isolation.fixedBaseCard}</h3>
              <span className={`obs-pill ${damageTone(isolation.fixedDamageState)}`}>
                {t.isolation.damageStates[isolation.fixedDamageState]}
              </span>
            </div>
            <div className="obs-stat-list">
              <div className="obs-stat-row">
                <span className="obs-mini-label">{t.isolation.periodLabel}</span>
                <span className="obs-mini-val">{isolation.fixedPeriodS.toFixed(3)} s</span>
              </div>
              <div className="obs-stat-row">
                <span className="obs-mini-label">{t.isolation.peakDriftLabel}</span>
                <span className="obs-mini-val" style={{ color: '#E11D48' }}>
                  {isolation.fixedPeakDriftPct.toFixed(3)}%
                </span>
              </div>
              <div className="obs-stat-row">
                <span className="obs-mini-label">{t.isolation.baseShearLabel}</span>
                <span className="obs-mini-val">{isolation.fixedBaseShearKn.toLocaleString()} kN</span>
              </div>
              <div className="obs-stat-row">
                <span className="obs-mini-label">{t.isolation.roofAccelLabel}</span>
                <span className="obs-mini-val">{isolation.fixedPeakRoofAccelG.toFixed(3)} g</span>
              </div>
            </div>
          </div>

          <div className="obs-compare-card isolated">
            <div className="obs-card-head" style={{ marginBottom: 0 }}>
              <h3 className="obs-card-title">{t.isolation.baseIsolatedCard}</h3>
              <span className={`obs-pill ${damageTone(isolation.isolatedDamageState)}`}>
                {t.isolation.damageStates[isolation.isolatedDamageState]}
              </span>
            </div>
            <div className="obs-stat-list">
              <div className="obs-stat-row">
                <span className="obs-mini-label">{t.isolation.periodLabel}</span>
                <span className="obs-mini-val">
                  {isolation.isolatedPeriodS.toFixed(3)} s ({isolation.periodShiftRatio.toFixed(1)}x)
                </span>
              </div>
              <div className="obs-stat-row">
                <span className="obs-mini-label">{t.isolation.peakDriftLabel}</span>
                <span className="obs-mini-val" style={{ color: '#0F766E' }}>
                  {isolation.isolatedPeakDriftPct.toFixed(3)}% (-{isolation.driftReductionPct.toFixed(1)}%)
                </span>
              </div>
              <div className="obs-stat-row">
                <span className="obs-mini-label">{t.isolation.baseShearLabel}</span>
                <span className="obs-mini-val">
                  {isolation.isolatedBaseShearKn.toLocaleString()} kN (-{isolation.baseShearReductionPct.toFixed(0)}%)
                </span>
              </div>
              <div className="obs-stat-row">
                <span className="obs-mini-label">{t.isolation.bearingDispLabel}</span>
                <span className="obs-mini-val">
                  {isolation.isolatorDisplacementCm.toFixed(1)} cm (Moat {isolation.moatClearanceRequiredCm.toFixed(1)} cm)
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Analytical SVG Charts */}
      <div className="obs-grid-2">
        <section className="obs-card">
          <div className="obs-card-head">
            <div>
              <h3 className="obs-card-title">{t.isolation.driftChartTitle}</h3>
              <p className="obs-card-sub">{t.isolation.driftChartSubtitle}</p>
            </div>
          </div>
          <svg viewBox={`0 0 ${dWidth} ${dHeight}`} className="obs-svg-frame" role="img" aria-label={t.isolation.driftChartTitle}>
            {/* Gridlines */}
            {[0, 0.5, 1.0, 1.5, 2.0, 2.5].filter((v) => v <= maxDrift).map((v) => {
              const x = mapDriftX(v);
              return (
                <g key={v}>
                  <line x1={x} y1={dPadT} x2={x} y2={dHeight - dPadB} stroke="#E4EEEC" />
                  <text
                    x={x}
                    y={dHeight - dPadB + 16}
                    textAnchor="middle"
                    fontFamily="monospace"
                    fontSize="10"
                    fill="#627A75"
                  >
                    {v.toFixed(1)}%
                  </text>
                </g>
              );
            })}

            {/* ASCE 7 Thresholds: IO 0.7% & Life Safety 2.0% */}
            <line
              x1={mapDriftX(0.7)}
              y1={dPadT}
              x2={mapDriftX(0.7)}
              y2={dHeight - dPadB}
              stroke="#0F766E"
              strokeDasharray="4 3"
              strokeWidth="1.5"
            />
            <text
              x={mapDriftX(0.7) + 4}
              y={dPadT + 12}
              fontFamily="monospace"
              fontSize="9.5"
              fontWeight="700"
              fill="#0F766E"
            >
              {t.isolation.limitIO}
            </text>

            <line
              x1={mapDriftX(2.0)}
              y1={dPadT}
              x2={mapDriftX(2.0)}
              y2={dHeight - dPadB}
              stroke="#D97706"
              strokeDasharray="4 3"
              strokeWidth="1.6"
            />
            <text
              x={mapDriftX(2.0) - 4}
              y={dPadT + 12}
              textAnchor="end"
              fontFamily="monospace"
              fontSize="9.5"
              fontWeight="700"
              fill="#D97706"
            >
              {t.isolation.limitLS}
            </text>

            {/* Story labels */}
            {isolation.storyProfiles
              .filter((_, i) => i === 0 || i === isolation.stories - 1 || (i + 1) % Math.max(2, Math.floor(isolation.stories / 5)) === 0)
              .map((s) => {
                const y = mapStoryY(s.story);
                return (
                  <text
                    key={s.story}
                    x={dPadL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontFamily="monospace"
                    fontSize="10"
                    fill="#3F5753"
                  >
                    F{s.story}
                  </text>
                );
              })}

            <path d={fixedDriftPath} fill="none" stroke="#E11D48" strokeWidth="2.8" />
            <path d={isoDriftPath} fill="none" stroke="#0F766E" strokeWidth="2.8" />
            {isolation.storyProfiles.map((s) => (
              <g key={s.story}>
                <circle cx={mapDriftX(s.fixedDriftPct)} cy={mapStoryY(s.story)} r="3.2" fill="#E11D48" />
                <circle cx={mapDriftX(s.isolatedDriftPct)} cy={mapStoryY(s.story)} r="3.2" fill="#0F766E" />
              </g>
            ))}
          </svg>
        </section>

        <section className="obs-card">
          <div className="obs-card-head">
            <div>
              <h3 className="obs-card-title">{t.isolation.spectrumTitle}</h3>
              <p className="obs-card-sub">{t.isolation.spectrumSubtitle}</p>
            </div>
          </div>
          <svg viewBox={`0 0 ${spWidth} ${spHeight}`} className="obs-svg-frame" role="img" aria-label={t.isolation.spectrumTitle}>
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const y = spPadT + spPlotH * (1 - f);
              return (
                <g key={f}>
                  <line x1={spPadL} y1={y} x2={spWidth - spPadR} y2={y} stroke="#E4EEEC" />
                  <text
                    x={spPadL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontFamily="monospace"
                    fontSize="10"
                    fill="#627A75"
                  >
                    {(f * maxSa).toFixed(2)}g
                  </text>
                </g>
              );
            })}
            {[0, 1, 2, 3, 4].map((sec) => {
              const x = mapPeriodX(sec);
              return (
                <g key={sec}>
                  <line x1={x} y1={spPadT} x2={x} y2={spHeight - spPadB} stroke="#E4EEEC" />
                  <text
                    x={x}
                    y={spHeight - spPadB + 16}
                    textAnchor="middle"
                    fontFamily="monospace"
                    fontSize="10"
                    fill="#627A75"
                  >
                    {sec.toFixed(1)}s
                  </text>
                </g>
              );
            })}

            <path d={specFixedPath} fill="none" stroke="#E11D48" strokeWidth="2.4" />
            <path d={specIsoPath} fill="none" stroke="#0F766E" strokeWidth="2.4" strokeDasharray="6 3" />

            {/* Operating Period Dots */}
            <circle
              cx={mapPeriodX(Math.min(4, isolation.fixedPeriodS))}
              cy={mapSaY(isolation.saFixedG)}
              r="6"
              fill="#E11D48"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
            <text
              x={mapPeriodX(Math.min(4, isolation.fixedPeriodS)) + 9}
              y={mapSaY(isolation.saFixedG) + 4}
              fontFamily="monospace"
              fontSize="10"
              fontWeight="700"
              fill="#9F1239"
            >
              T_fixed={isolation.fixedPeriodS.toFixed(2)}s
            </text>

            <circle
              cx={mapPeriodX(Math.min(4, isolation.isolatedPeriodS))}
              cy={mapSaY(isolation.saIsolatedG)}
              r="6"
              fill="#0F766E"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
            <text
              x={mapPeriodX(Math.min(4, isolation.isolatedPeriodS)) - 8}
              y={mapSaY(isolation.saIsolatedG) - 10}
              textAnchor="end"
              fontFamily="monospace"
              fontSize="10"
              fontWeight="700"
              fill="#0F766E"
            >
              T_iso={isolation.isolatedPeriodS.toFixed(2)}s
            </text>
          </svg>
        </section>
      </div>

      {/* Per-Story Telemetry Schedule */}
      <section className="obs-card">
        <div className="obs-card-head">
          <h3 className="obs-card-title">{t.isolation.tableTitle}</h3>
          <span className="obs-pill indigo">
            {t.isolation.periodShiftLabel}: {isolation.periodShiftRatio.toFixed(2)}x
          </span>
        </div>
        <div className="obs-table-wrap">
          <table className="obs-table">
            <thead>
              <tr>
                <th>{t.isolation.colStory}</th>
                <th>{t.isolation.colElev}</th>
                <th>{t.isolation.colFixedDisp}</th>
                <th>{t.isolation.colIsoDisp}</th>
                <th>{t.isolation.colFixedDrift}</th>
                <th>{t.isolation.colIsoDrift}</th>
                <th>{t.isolation.colFixedAccel}</th>
                <th>{t.isolation.colIsoAccel}</th>
              </tr>
            </thead>
            <tbody>
              {[...isolation.storyProfiles].reverse().map((row) => (
                <tr key={row.story}>
                  <td>F{row.story}</td>
                  <td>{row.elevationM.toFixed(1)}</td>
                  <td>{row.fixedDisplacementCm.toFixed(2)}</td>
                  <td>{row.isolatedDisplacementCm.toFixed(2)}</td>
                  <td style={{ color: row.fixedDriftPct >= 1.5 ? '#E11D48' : undefined, fontWeight: 700 }}>
                    {row.fixedDriftPct.toFixed(3)}%
                  </td>
                  <td style={{ color: '#0F766E', fontWeight: 700 }}>{row.isolatedDriftPct.toFixed(3)}%</td>
                  <td>{row.fixedFloorAccelG.toFixed(3)}</td>
                  <td>{row.isolatedFloorAccelG.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default BaseIsolationTab;
