import React, { useMemo } from "react";
import {
  computeLawsonSweep,
  type PlasmaSimulationParams,
  type PlasmaSimulationResult,
} from "../engine/tokamakPhysics";
import type { TranslationCatalog } from "../i18n/translations";
import { LawsonChartSvg } from "./LawsonChartSvg";
import { PoloidalFluxSvg } from "./PoloidalFluxSvg";

interface LawsonAnalyticsTabProps {
  params: PlasmaSimulationParams;
  result: PlasmaSimulationResult;
  t: TranslationCatalog;
}

function formatSci(val: number): string {
  const exp = Math.floor(Math.log10(Math.max(1e-30, val)));
  const mant = val / Math.pow(10, exp);
  return `${mant.toFixed(2)}e${exp}`;
}

export const LawsonAnalyticsTab: React.FC<LawsonAnalyticsTabProps> = ({
  params,
  result,
  t,
}) => {
  const sweep = useMemo(
    () => computeLawsonSweep(3.0, 60.0, 36, params.zEff),
    [params.zEff]
  );

  const maxFusionDens = Math.max(
    0.1,
    ...result.radialProfile.map((p) => p.fusionPowerDensityMwM3)
  );
  const totalPowerBar = Math.max(
    1,
    result.fusionPowerMw + params.auxHeatingMw
  );

  return (
    <section className="tab-grid-analytics">
      <div className="section-banner">
        <div>
          <h2>{t.lawsonSection.title}</h2>
          <p>{t.lawsonSection.subtitle}</p>
        </div>
        <div className="banner-metrics">
          <div className="mini-stat">
            <span>{t.lawsonSection.optimalTemp}</span>
            <strong className="text-amber">
              {sweep.optimalIgnitionTempKev.toFixed(2)} keV
            </strong>
          </div>
          <div className="mini-stat">
            <span>{t.lawsonSection.minThreshold}</span>
            <strong className="text-magenta">
              {formatSci(sweep.minIgnitionTripleProduct)}
            </strong>
          </div>
          <div className="mini-stat">
            <span>{t.kpi.energyGain}</span>
            <strong className="text-violet">
              Q = {result.energyGainQ.toFixed(2)}
            </strong>
          </div>
        </div>
      </div>

      <div className="analytics-two-col">
        <article className="diag-card">
          <header className="diag-card-head">
            <h3>{t.lawsonSection.curveTitle}</h3>
            <span className="pill pill-violet">Z_eff = {params.zEff.toFixed(2)}</span>
          </header>
          <LawsonChartSvg sweep={sweep} params={params} result={result} t={t} />
        </article>

        <article className="diag-card">
          <header className="diag-card-head">
            <h3>{t.lawsonSection.poloidalTitle}</h3>
            <span className="pill pill-cyan">
              V = {result.plasmaVolumeM3.toFixed(1)} m^3
            </span>
          </header>
          <PoloidalFluxSvg params={params} result={result} t={t} />
        </article>
      </div>

      <div className="analytics-two-col">
        <article className="diag-card">
          <header className="diag-card-head">
            <h3>{t.lawsonSection.radialTitle}</h3>
            <span className="pill pill-magenta">
              &lt;sigma*v&gt; = {result.boschHaleReactivityM3S.toExponential(2)} m^3/s
            </span>
          </header>
          <div className="table-scroll">
            <table className="diag-table">
              <thead>
                <tr>
                  <th>rho</th>
                  <th>T_i (keV)</th>
                  <th>n_e (10^20)</th>
                  <th>p (kPa)</th>
                  <th>P_fus (MW/m^3)</th>
                </tr>
              </thead>
              <tbody>
                {result.radialProfile.map((pt) => (
                  <tr key={pt.rho}>
                    <td className="mono">{pt.rho.toFixed(2)}</td>
                    <td className="mono text-magenta">{pt.tempKev.toFixed(2)}</td>
                    <td className="mono text-cyan">{pt.density1e20.toFixed(3)}</td>
                    <td className="mono">{pt.pressureKpa.toFixed(1)}</td>
                    <td>
                      <div className="inline-bar-cell">
                        <span className="mono">{pt.fusionPowerDensityMwM3.toFixed(2)}</span>
                        <div className="inline-bar-track">
                          <div
                            className="inline-bar-fill"
                            style={{
                              width: `${Math.min(
                                100,
                                (pt.fusionPowerDensityMwM3 / maxFusionDens) * 100
                              ).toFixed(1)}%`,
                            }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="diag-card">
          <header className="diag-card-head">
            <h3>{t.lawsonSection.powerBalanceTitle}</h3>
            <span className="pill pill-cyan">H98 = {params.h98Factor.toFixed(2)}</span>
          </header>
          <div className="power-balance-list">
            <div className="power-row">
              <div className="power-row-head">
                <span>{t.kpi.fusionPower}</span>
                <strong className="text-magenta">{result.fusionPowerMw.toFixed(2)} MW</strong>
              </div>
              <div className="meter-track">
                <div
                  className="meter-fill meter-fill-magenta"
                  style={{ width: `${Math.min(100, (result.fusionPowerMw / totalPowerBar) * 100).toFixed(1)}%` }}
                />
              </div>
            </div>

            <div className="power-row">
              <div className="power-row-head">
                <span>{t.kpi.alphaHeating} (3.52 MeV He-4)</span>
                <strong className="text-violet">{result.alphaPowerMw.toFixed(2)} MW</strong>
              </div>
              <div className="meter-track">
                <div
                  className="meter-fill meter-fill-violet"
                  style={{ width: `${Math.min(100, (result.alphaPowerMw / totalPowerBar) * 100).toFixed(1)}%` }}
                />
              </div>
            </div>

            <div className="power-row">
              <div className="power-row-head">
                <span>{t.controls.auxHeating}</span>
                <strong className="text-cyan">{params.auxHeatingMw.toFixed(1)} MW</strong>
              </div>
              <div className="meter-track">
                <div
                  className="meter-fill meter-fill-cyan"
                  style={{ width: `${Math.min(100, (params.auxHeatingMw / totalPowerBar) * 100).toFixed(1)}%` }}
                />
              </div>
            </div>

            <div className="power-row">
              <div className="power-row-head">
                <span>Bremsstrahlung Radiation Loss</span>
                <strong className="text-amber">{result.bremsstrahlungMw.toFixed(2)} MW</strong>
              </div>
              <div className="meter-track">
                <div
                  className="meter-fill meter-fill-amber"
                  style={{ width: `${Math.min(100, (result.bremsstrahlungMw / totalPowerBar) * 100).toFixed(1)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="kpi-subgrid">
            <div className="sub-kpi">
              <span>{t.kpi.confinementTime}</span>
              <strong>{result.tauEIpb98S.toFixed(3)} s</strong>
            </div>
            <div className="sub-kpi">
              <span>Stored Thermal W_th</span>
              <strong>{result.storedThermalEnergyMj.toFixed(1)} MJ</strong>
            </div>
            <div className="sub-kpi">
              <span>Lawson Margin Ratio</span>
              <strong className={result.lawsonMarginRatio >= 1 ? "text-magenta" : "text-cyan"}>
                {result.lawsonMarginRatio.toFixed(2)}x
              </strong>
            </div>
            <div className="sub-kpi">
              <span>Toroidal Beta</span>
              <strong>{result.toroidalBetaPct.toFixed(2)}%</strong>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
};

export default LawsonAnalyticsTab;
