import React, { useMemo, useState } from 'react';
import { optimizeBaseIsolation } from '../engine/seismicAnalytics';
import type {
  BuildingIsolationResult,
  RuptureResult,
  SeismicScenarioInput,
} from '../engine/seismicPhysics';
import type { Translations } from '../i18n/translations';

export interface BaseIsolationTabProps {
  input: SeismicScenarioInput;
  rupture: RuptureResult;
  isolation: BuildingIsolationResult;
  onUpdateInput: (patch: Partial<SeismicScenarioInput>) => void;
  t: Translations;
}

export const BaseIsolationTab: React.FC<BaseIsolationTabProps> = ({
  input,
  rupture,
  isolation,
  onUpdateInput,
  t,
}) => {
  const [maxMoatCm, setMaxMoatCm] = useState(48);

  const optResult = useMemo(
    () => optimizeBaseIsolation(input, rupture.pgaG, rupture.momentMagnitude, maxMoatCm),
    [input, rupture.pgaG, rupture.momentMagnitude, maxMoatCm],
  );

  const dW = 336;
  const dH = 166;
  const dPadL = 32;
  const dPadR = 12;
  const dPadT = 18;
  const dPadB = 24;
  const dPlotW = dW - dPadL - dPadR;
  const dPlotH = dH - dPadT - dPadB;
  const maxDrift = Math.max(2.3, isolation.fixedPeakDriftPct * 1.15);
  const mapDX = (pct: number) => dPadL + (Math.min(pct, maxDrift) / maxDrift) * dPlotW;
  const mapSY = (story: number) => dPadT + dPlotH - ((story - 0.5) / isolation.stories) * dPlotH;

  const fixedDriftPath = isolation.storyProfiles
    .map((s, i) => `${i === 0 ? 'M' : 'L'}${mapDX(s.fixedDriftPct).toFixed(1)},${mapSY(s.story).toFixed(1)}`)
    .join(' ');
  const isoDriftPath = isolation.storyProfiles
    .map((s, i) => `${i === 0 ? 'M' : 'L'}${mapDX(s.isolatedDriftPct).toFixed(1)},${mapSY(s.story).toFixed(1)}`)
    .join(' ');

  const spW = 336;
  const spH = 152;
  const spPadL = 36;
  const spPadR = 12;
  const spPadT = 16;
  const spPadB = 24;
  const spPlotW = spW - spPadL - spPadR;
  const spPlotH = spH - spPadT - spPadB;
  const maxSa = Math.max(0.4, ...isolation.responseSpectrum.map((p) => p.saFixedDampingG)) * 1.12;
  const mapPX = (sec: number) => spPadL + (sec / 4.0) * spPlotW;
  const mapSaY = (g: number) => spPadT + spPlotH - (Math.min(g, maxSa) / maxSa) * spPlotH;

  const specFixed = isolation.responseSpectrum
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${mapPX(p.periodS).toFixed(1)},${mapSaY(p.saFixedDampingG).toFixed(1)}`)
    .join(' ');
  const specIso = isolation.responseSpectrum
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${mapPX(p.periodS).toFixed(1)},${mapSaY(p.saIsolatedDampingG).toFixed(1)}`)
    .join(' ');

  const damageTone = (s: BuildingIsolationResult['fixedDamageState']) =>
    s === 'OPERATIONAL' || s === 'IMMEDIATE_OCCUPANCY'
      ? 'teal'
      : s === 'LIFE_SAFETY'
        ? 'amber'
        : 'coral';

  return (
    <div className="dw-stack">
      <section className="dw-card">
        <div className="dw-card-head">
          <h3 className="dw-title">{t.isolation.headerTitle}</h3>
          <span className="obs-pill teal">-{isolation.driftReductionPct.toFixed(1)}%</span>
        </div>

        <div className="dw-compare-pair">
          <div className="dw-tower-box fixed">
            <div className="dw-tower-head">
              <strong>{t.isolation.fixedBaseCard}</strong>
              <span className={`obs-pill ${damageTone(isolation.fixedDamageState)}`}>
                {t.isolation.damageStates[isolation.fixedDamageState]}
              </span>
            </div>
            <div className="dw-tower-stats">
              <div>
                <span>{t.isolation.peakDriftLabel}</span>
                <strong style={{ color: '#e11d48' }}>{isolation.fixedPeakDriftPct.toFixed(2)}%</strong>
              </div>
              <div>
                <span>{t.isolation.periodLabel}</span>
                <strong>{isolation.fixedPeriodS.toFixed(2)}s</strong>
              </div>
              <div>
                <span>{t.isolation.baseShearLabel}</span>
                <strong>{Math.round(isolation.fixedBaseShearKn).toLocaleString()} kN</strong>
              </div>
              <div>
                <span>{t.isolation.roofAccelLabel}</span>
                <strong>{isolation.fixedPeakRoofAccelG.toFixed(2)}g</strong>
              </div>
            </div>
          </div>

          <div className="dw-tower-box isolated">
            <div className="dw-tower-head">
              <strong>{t.isolation.baseIsolatedCard}</strong>
              <span className={`obs-pill ${damageTone(isolation.isolatedDamageState)}`}>
                {t.isolation.damageStates[isolation.isolatedDamageState]}
              </span>
            </div>
            <div className="dw-tower-stats">
              <div>
                <span>{t.isolation.peakDriftLabel}</span>
                <strong style={{ color: '#0f766e' }}>{isolation.isolatedPeakDriftPct.toFixed(2)}%</strong>
              </div>
              <div>
                <span>{t.isolation.periodLabel}</span>
                <strong>
                  {isolation.isolatedPeriodS.toFixed(2)}s ({isolation.periodShiftRatio.toFixed(1)}x)
                </strong>
              </div>
              <div>
                <span>{t.isolation.bearingDispLabel}</span>
                <strong>{isolation.isolatorDisplacementCm.toFixed(1)} cm</strong>
              </div>
              <div>
                <span>{t.isolation.moatClearanceLabel}</span>
                <strong>{isolation.moatClearanceRequiredCm.toFixed(1)} cm</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="dw-card">
        <div className="dw-card-head">
          <h3 className="dw-title">{t.isolation.optimizerTitle}</h3>
          <button
            type="button"
            data-testid="btn-apply-optimal-lrb"
            className="obs-tool-btn active"
            onClick={() =>
              onUpdateInput({
                isolatorPeriodS: optResult.optimalPeriodS,
                isolatorDampingRatio: optResult.optimalDampingRatio,
              })
            }
          >
            {t.isolation.applyOptimalBtn}
          </button>
        </div>

        <div className="dw-slider-row">
          <div className="obs-slider-head">
            <span>{t.isolation.moatBudgetLabel}</span>
            <span className="obs-slider-val">{maxMoatCm} cm</span>
          </div>
          <input
            type="range"
            className="obs-range"
            min={24}
            max={90}
            step={2}
            value={maxMoatCm}
            onChange={(e) => setMaxMoatCm(Number(e.target.value))}
          />
        </div>

        <div className="dw-kv-grid-3">
          <div className="dw-kv">
            <span>{t.isolation.optimalPairLabel}</span>
            <strong>
              {optResult.optimalPeriodS.toFixed(1)}s / {(optResult.optimalDampingRatio * 100).toFixed(0)}%
            </strong>
          </div>
          <div className="dw-kv">
            <span>{t.isolation.peakDriftLabel}</span>
            <strong style={{ color: '#0f766e' }}>
              {optResult.optimalDriftPct.toFixed(2)}% (-{optResult.optimalDriftReductionPct.toFixed(0)}%)
            </strong>
          </div>
          <div className="dw-kv">
            <span>{t.isolation.moatClearanceLabel}</span>
            <strong>{optResult.optimalMoatClearanceCm.toFixed(1)} cm</strong>
          </div>
        </div>
      </section>

      <section className="dw-card">
        <div className="dw-card-head">
          <h3 className="dw-title">{t.isolation.driftChartTitle}</h3>
        </div>
        <svg viewBox={`0 0 ${dW} ${dH}`} className="obs-svg-frame" role="img" aria-label={t.isolation.driftChartTitle}>
          {[0, 0.7, 1.4, 2.0].filter((v) => v <= maxDrift).map((v) => (
            <g key={v}>
              <line x1={mapDX(v)} y1={dPadT} x2={mapDX(v)} y2={dH - dPadB} stroke="#e4eeec" />
              <text x={mapDX(v)} y={dH - 6} textAnchor="middle" fontFamily="monospace" fontSize="8.5" fill="#627a75">
                {v.toFixed(1)}%
              </text>
            </g>
          ))}
          <line x1={mapDX(0.7)} y1={dPadT} x2={mapDX(0.7)} y2={dH - dPadB} stroke="#0f766e" strokeDasharray="3 2" strokeWidth="1.2" />
          <text x={mapDX(0.7) + 3} y={12} fontFamily="monospace" fontSize="8.5" fontWeight="700" fill="#0f766e">
            {t.isolation.limitIO}
          </text>
          <line x1={mapDX(2.0)} y1={dPadT} x2={mapDX(2.0)} y2={dH - dPadB} stroke="#d97706" strokeDasharray="3 2" strokeWidth="1.2" />
          <text x={mapDX(2.0) - 3} y={12} textAnchor="end" fontFamily="monospace" fontSize="8.5" fontWeight="700" fill="#d97706">
            {t.isolation.limitLS}
          </text>
          {isolation.storyProfiles
            .filter((_, i) => i === 0 || i === isolation.stories - 1 || i === Math.floor(isolation.stories / 2))
            .map((s) => (
              <text key={s.story} x={dPadL - 4} y={mapSY(s.story) + 3} textAnchor="end" fontFamily="monospace" fontSize="8.5" fill="#3f5753">
                F{s.story}
              </text>
            ))}
          <path d={fixedDriftPath} fill="none" stroke="#e11d48" strokeWidth="2.2" />
          <path d={isoDriftPath} fill="none" stroke="#0f766e" strokeWidth="2.2" />
        </svg>
      </section>

      <section className="dw-card">
        <div className="dw-card-head">
          <h3 className="dw-title">{t.isolation.spectrumTitle}</h3>
        </div>
        <svg viewBox={`0 0 ${spW} ${spH}`} className="obs-svg-frame" role="img" aria-label={t.isolation.spectrumTitle}>
          {[0, 0.5, 1].map((f) => {
            const y = spPadT + spPlotH * (1 - f);
            return (
              <g key={f}>
                <line x1={spPadL} y1={y} x2={spW - spPadR} y2={y} stroke="#e4eeec" />
                <text x={spPadL - 4} y={y + 3} textAnchor="end" fontFamily="monospace" fontSize="8.5" fill="#627a75">
                  {(f * maxSa).toFixed(2)}g
                </text>
              </g>
            );
          })}
          {[0, 1, 2, 3, 4].map((sec) => (
            <text key={sec} x={mapPX(sec)} y={spH - 6} textAnchor="middle" fontFamily="monospace" fontSize="8.5" fill="#627a75">
              {sec}s
            </text>
          ))}
          <path d={specFixed} fill="none" stroke="#e11d48" strokeWidth="2" />
          <path d={specIso} fill="none" stroke="#0f766e" strokeWidth="2" strokeDasharray="5 3" />
          <circle cx={mapPX(Math.min(4, isolation.fixedPeriodS))} cy={mapSaY(isolation.saFixedG)} r="4.5" fill="#e11d48" stroke="#fff" strokeWidth="1.5" />
          <circle cx={mapPX(Math.min(4, isolation.isolatedPeriodS))} cy={mapSaY(isolation.saIsolatedG)} r="4.5" fill="#0f766e" stroke="#fff" strokeWidth="1.5" />
        </svg>
      </section>

      <section className="dw-card">
        <div className="dw-card-head">
          <h3 className="dw-title">{t.isolation.tableTitle}</h3>
        </div>
        <div className="obs-table-wrap dw-scroll-table">
          <table className="obs-table dw-compact-table">
            <thead>
              <tr>
                <th>{t.isolation.colStory}</th>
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
                  <td style={{ color: row.fixedDriftPct >= 1.2 ? '#e11d48' : undefined, fontWeight: 700 }}>
                    {row.fixedDriftPct.toFixed(2)}%
                  </td>
                  <td style={{ color: '#0f766e', fontWeight: 700 }}>{row.isolatedDriftPct.toFixed(2)}%</td>
                  <td>{row.fixedFloorAccelG.toFixed(2)}</td>
                  <td>{row.isolatedFloorAccelG.toFixed(2)}</td>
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
