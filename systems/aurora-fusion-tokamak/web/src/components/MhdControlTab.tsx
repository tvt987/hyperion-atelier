import React from "react";
import type {
  DisruptionMitigationResult,
  MitigationMode,
  PlasmaSimulationParams,
  PlasmaSimulationResult,
} from "../engine/tokamakPhysics";
import type { TranslationCatalog } from "../i18n/translations";
import { QuenchTimelineSvg } from "./QuenchTimelineSvg";

interface MhdControlTabProps {
  params: PlasmaSimulationParams;
  result: PlasmaSimulationResult;
  mitigation: DisruptionMitigationResult;
  mgiNeonKpaM3: number;
  saddleCoilCurrentKa: number;
  responseLatencyMs: number;
  onUpdateParams: (patch: Partial<PlasmaSimulationParams>) => void;
  onChangeMgi: (val: number) => void;
  onChangeSaddleCoil: (val: number) => void;
  onChangeLatency: (val: number) => void;
  onInjectFault: () => void;
  onEngageHybrid: () => void;
  t: TranslationCatalog;
}

const MODES: MitigationMode[] = [
  "NONE",
  "MAGNETIC_FEEDBACK",
  "MGI_SHATTERED_PELLET",
  "HYBRID_AI_MGI",
];

export const MhdControlTab: React.FC<MhdControlTabProps> = ({
  params,
  result,
  mitigation,
  mgiNeonKpaM3,
  saddleCoilCurrentKa,
  responseLatencyMs,
  onUpdateParams,
  onChangeMgi,
  onChangeSaddleCoil,
  onChangeLatency,
  onInjectFault,
  onEngageHybrid,
  t,
}) => {
  const verdictClass =
    mitigation.vesselIntegrityVerdict === "PROTECTED"
      ? "pill-cyan"
      : mitigation.vesselIntegrityVerdict === "ELEVATED_STRESS"
      ? "pill-amber"
      : "pill-danger";

  const q95Pct = Math.min(100, Math.max(8, (result.safetyFactorQ95 / 5.0) * 100));
  const gwPct = Math.min(100, (result.greenwaldFraction / 1.25) * 100);
  const betaPct = Math.min(100, (result.normalizedBetaN / 4.2) * 100);

  return (
    <section className="tab-grid-analytics">
      <div className="section-banner">
        <div>
          <h2>{t.mhdSection.title}</h2>
          <p>{t.mhdSection.subtitle}</p>
        </div>
        <div className="banner-actions">
          <button type="button" className="btn btn-amber" onClick={onInjectFault}>
            {t.actions.injectFault}
          </button>
          <button type="button" className="btn btn-cyan" onClick={onEngageHybrid}>
            {t.actions.engageHybrid}
          </button>
        </div>
      </div>

      <div className="mhd-score-strip">
        <div className="score-tile">
          <span>{t.mhdSection.riskReduction}</span>
          <strong className="text-cyan">-{mitigation.riskReductionPct.toFixed(1)}%</strong>
          <small>
            {mitigation.baselineRiskScore.toFixed(1)} -&gt;{" "}
            {mitigation.mitigatedRiskScore.toFixed(1)} / 100
          </small>
        </div>
        <div className="score-tile">
          <span>{t.mhdSection.kinkSuppression}</span>
          <strong className="text-violet">-{mitigation.kinkSuppressionPct.toFixed(1)}%</strong>
          <small>
            {(mitigation.baselineKinkWobble * 100).toFixed(1)}% -&gt;{" "}
            {(mitigation.mitigatedKinkWobble * 100).toFixed(1)}%
          </small>
        </div>
        <div className="score-tile">
          <span>{t.mhdSection.runawayCurrent}</span>
          <strong className="text-magenta">
            {mitigation.mitigatedRunawayCurrentMa.toFixed(2)} MA
          </strong>
          <small>
            Base {mitigation.unmitigatedRunawayCurrentMa.toFixed(2)} MA (-
            {mitigation.runawaySuppressionPct.toFixed(0)}%)
          </small>
        </div>
        <div className="score-tile">
          <span>{t.mhdSection.haloForce}</span>
          <strong className="text-amber">
            {mitigation.mitigatedHaloForceMn.toFixed(1)} MN
          </strong>
          <small>Base {mitigation.unmitigatedHaloForceMn.toFixed(1)} MN</small>
        </div>
        <div className="score-tile">
          <span>{t.mhdSection.radiatedFraction}</span>
          <strong className="text-cyan">
            {(mitigation.radiatedEnergyFraction * 100).toFixed(1)}%
          </strong>
          <small>
            {t.mhdSection.troyonCeiling}: {mitigation.effectiveTroyonLimit.toFixed(2)}
          </small>
        </div>
      </div>

      <div className="analytics-two-col">
        <article className="diag-card">
          <header className="diag-card-head">
            <h3>{t.mhdSection.controlsTitle}</h3>
            <span className={`pill ${verdictClass}`}>
              {t.verdicts[mitigation.vesselIntegrityVerdict]}
            </span>
          </header>

          <div className="mode-grid">
            {MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                className={`mode-btn ${
                  params.mitigationMode === mode ? "mode-btn-active" : ""
                }`}
                onClick={() => onUpdateParams({ mitigationMode: mode })}
              >
                {t.mitigationModes[mode]}
              </button>
            ))}
          </div>

          <div className="slider-stack">
            <label className="slider-item">
              <div className="slider-head">
                <span>{t.controls.saddleCoilCurrent}</span>
                <strong className="mono text-cyan">
                  {saddleCoilCurrentKa.toFixed(0)} kA
                </strong>
              </div>
              <input
                type="range"
                min={0}
                max={120}
                step={2}
                value={saddleCoilCurrentKa}
                onChange={(e) => onChangeSaddleCoil(Number(e.target.value))}
              />
            </label>

            <label className="slider-item">
              <div className="slider-head">
                <span>{t.controls.mgiInventory}</span>
                <strong className="mono text-violet">
                  {mgiNeonKpaM3.toFixed(1)} kPa*m^3
                </strong>
              </div>
              <input
                type="range"
                min={0}
                max={15}
                step={0.5}
                value={mgiNeonKpaM3}
                onChange={(e) => onChangeMgi(Number(e.target.value))}
              />
            </label>

            <label className="slider-item">
              <div className="slider-head">
                <span>{t.controls.aiLatency}</span>
                <strong className="mono text-amber">
                  {responseLatencyMs.toFixed(1)} ms
                </strong>
              </div>
              <input
                type="range"
                min={2}
                max={55}
                step={0.5}
                value={responseLatencyMs}
                onChange={(e) => onChangeLatency(Number(e.target.value))}
              />
            </label>

            <label className="slider-item">
              <div className="slider-head">
                <span>{t.controls.kinkSeed}</span>
                <strong className="mono text-magenta">
                  {(params.kinkPerturbation * 100).toFixed(0)}%
                </strong>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={params.kinkPerturbation}
                onChange={(e) =>
                  onUpdateParams({
                    preset: null,
                    kinkPerturbation: Number(e.target.value),
                  })
                }
              />
            </label>
          </div>
        </article>

        <article className="diag-card">
          <header className="diag-card-head">
            <h3>{t.mhdSection.timelineTitle}</h3>
            <span className="pill pill-amber">
              Peak {mitigation.baselineDivertorHeatMwM2.toFixed(1)} -&gt;{" "}
              {mitigation.mitigatedDivertorHeatMwM2.toFixed(1)} MW/m^2
            </span>
          </header>
          <QuenchTimelineSvg
            mitigation={mitigation}
            responseLatencyMs={responseLatencyMs}
            t={t}
          />
        </article>
      </div>

      <article className="diag-card">
        <header className="diag-card-head">
          <h3>{t.mhdSection.envelopeTitle}</h3>
          <span className="pill pill-violet">
            {t.stability[result.mhdStabilityStatus]}
          </span>
        </header>
        <div className="envelope-bars">
          <div className="env-item">
            <div className="env-head">
              <span>{t.kpi.safetyFactor} (safe &gt; 2.5)</span>
              <strong
                className={
                  result.safetyFactorQ95 < 2.4 ? "text-danger" : "text-cyan"
                }
              >
                q95 = {result.safetyFactorQ95.toFixed(2)}
              </strong>
            </div>
            <div className="meter-track">
              <div
                className={`meter-fill ${
                  result.safetyFactorQ95 < 2.4
                    ? "meter-fill-danger"
                    : "meter-fill-cyan"
                }`}
                style={{ width: `${q95Pct.toFixed(1)}%` }}
              />
              <div className="meter-limit-tick" style={{ left: "50%" }} />
            </div>
          </div>

          <div className="env-item">
            <div className="env-head">
              <span>{t.kpi.greenwaldFrac} (limit &lt; 1.00)</span>
              <strong
                className={
                  result.greenwaldFraction >= 0.95 ? "text-danger" : "text-violet"
                }
              >
                f_G = {result.greenwaldFraction.toFixed(3)} (n_G ={" "}
                {result.greenwaldLimit1e20.toFixed(2)})
              </strong>
            </div>
            <div className="meter-track">
              <div
                className={`meter-fill ${
                  result.greenwaldFraction >= 0.95
                    ? "meter-fill-danger"
                    : "meter-fill-violet"
                }`}
                style={{ width: `${gwPct.toFixed(1)}%` }}
              />
              <div className="meter-limit-tick" style={{ left: "80%" }} />
            </div>
          </div>

          <div className="env-item">
            <div className="env-head">
              <span>
                {t.kpi.normalizedBeta} (ceiling {mitigation.effectiveTroyonLimit.toFixed(2)})
              </span>
              <strong
                className={
                  result.normalizedBetaN > mitigation.effectiveTroyonLimit
                    ? "text-danger"
                    : "text-magenta"
                }
              >
                beta_N = {result.normalizedBetaN.toFixed(2)}
              </strong>
            </div>
            <div className="meter-track">
              <div
                className={`meter-fill ${
                  result.normalizedBetaN > mitigation.effectiveTroyonLimit
                    ? "meter-fill-danger"
                    : "meter-fill-magenta"
                }`}
                style={{ width: `${betaPct.toFixed(1)}%` }}
              />
              <div
                className="meter-limit-tick"
                style={{
                  left: `${Math.min(
                    95,
                    (mitigation.effectiveTroyonLimit / 4.2) * 100
                  ).toFixed(1)}%`,
                }}
              />
            </div>
          </div>
        </div>
      </article>
    </section>
  );
};

export default MhdControlTab;
