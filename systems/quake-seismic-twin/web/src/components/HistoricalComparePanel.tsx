import React, { useMemo } from 'react';
import { compareHistoricalScenarios } from '../engine/seismicAnalytics';
import { SCENARIO_PRESETS, type ScenarioPreset } from '../engine/seismicPhysics';
import type { Translations } from '../i18n/translations';

export interface HistoricalComparePanelProps {
  activePresetId: ScenarioPreset['id'];
  onSelectPreset: (preset: ScenarioPreset) => void;
  t: Translations;
}

export const HistoricalComparePanel: React.FC<HistoricalComparePanelProps> = ({
  activePresetId,
  onSelectPreset,
  t,
}) => {
  const summaries = useMemo(() => compareHistoricalScenarios(), []);

  return (
    <div className="dw-stack">
      <section className="dw-card">
        <div className="dw-card-head">
          <div>
            <h3 className="dw-title">{t.compare.title}</h3>
            <p className="dw-sub">{t.compare.subtitle}</p>
          </div>
        </div>

        <div className="dw-compare-list">
          {summaries.map((item) => {
            const preset = SCENARIO_PRESETS.find((p) => p.id === item.id)!;
            const isActive = activePresetId === item.id;
            const fixedBarW = Math.min(100, (item.fixedPeakDriftPct / 3.2) * 100);
            const isoBarW = Math.min(100, (item.isolatedPeakDriftPct / 3.2) * 100);

            return (
              <article key={item.id} className={`dw-hist-card ${isActive ? 'active' : ''}`}>
                <div className="dw-hist-head">
                  <div>
                    <strong>{t.presetFull[item.id]}</strong>
                    <span className="dw-hist-meta">
                      Mw {item.momentMagnitude.toFixed(2)} | {item.pgaG.toFixed(3)}g | MMI{' '}
                      {item.mmiRoman} | EEW {item.netWarningLeadS.toFixed(1)}s
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`obs-tool-btn ${isActive ? 'active' : ''}`}
                    onClick={() => onSelectPreset(preset)}
                  >
                    {isActive ? t.compare.activeTag : t.compare.loadBtn}
                  </button>
                </div>

                <div className="dw-drift-bars">
                  <div className="dw-bar-row">
                    <span>Fixed {item.fixedPeakDriftPct.toFixed(2)}%</span>
                    <div className="dw-bar-track">
                      <div className="dw-bar-fill fixed" style={{ width: `${fixedBarW}%` }} />
                    </div>
                  </div>
                  <div className="dw-bar-row">
                    <span>
                      LRB {item.isolatedPeakDriftPct.toFixed(2)}% (-{item.driftReductionPct.toFixed(0)}%)
                    </span>
                    <div className="dw-bar-track">
                      <div className="dw-bar-fill isolated" style={{ width: `${isoBarW}%` }} />
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default HistoricalComparePanel;
