import React, { useMemo } from "react";
import {
  REACTOR_PRESETS,
  simulatePlasma,
  type DisruptionMitigationResult,
  type PlasmaSimulationParams,
  type PlasmaSimulationResult,
  type ReactorPresetId,
} from "../engine/tokamakPhysics";
import type { TranslationCatalog } from "../i18n/translations";
import { LawsonAnalyticsTab } from "./LawsonAnalyticsTab";
import { MhdControlTab } from "./MhdControlTab";
import { ImasExportTab } from "./ImasExportTab";

export type DeepModuleId = "lawson" | "compare" | "mhd" | "imas";

interface DeepWorkbenchProps {
  activeModule: DeepModuleId;
  onSelectModule: (m: DeepModuleId) => void;
  params: PlasmaSimulationParams;
  result: PlasmaSimulationResult;
  mitigation: DisruptionMitigationResult;
  mgiNeonKpaM3: number;
  saddleCoilCurrentKa: number;
  responseLatencyMs: number;
  onSelectPreset: (id: ReactorPresetId) => void;
  onUpdateParams: (patch: Partial<PlasmaSimulationParams>) => void;
  onChangeMgi: (val: number) => void;
  onChangeSaddleCoil: (val: number) => void;
  onChangeLatency: (val: number) => void;
  onInjectFault: () => void;
  onEngageHybrid: () => void;
  t: TranslationCatalog;
}

const COMPARE_IDS: readonly ReactorPresetId[] = [
  "ITER_Q10",
  "SPARC_HF",
  "JET_DTE2",
  "DEMO_IGNITION",
];

function formatSci(val: number): string {
  const exp = Math.floor(Math.log10(Math.max(1e-30, val)));
  const mant = val / Math.pow(10, exp);
  return `${mant.toFixed(2)}e${exp}`;
}

export const DeepWorkbench: React.FC<DeepWorkbenchProps> = ({
  activeModule,
  onSelectModule,
  params,
  result,
  mitigation,
  mgiNeonKpaM3,
  saddleCoilCurrentKa,
  responseLatencyMs,
  onSelectPreset,
  onUpdateParams,
  onChangeMgi,
  onChangeSaddleCoil,
  onChangeLatency,
  onInjectFault,
  onEngageHybrid,
  t,
}) => {
  const compareRows = useMemo(
    () =>
      COMPARE_IDS.map((id) => {
        const def = REACTOR_PRESETS[id];
        const sim = simulatePlasma(def.params);
        return { id, def, sim };
      }),
    [],
  );

  const handlePrintA4 = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  return (
    <section id="deep-workbench" className="deep-workbench-section">
      <div className="deep-workbench-nav">
        <div className="deep-tab-group" role="tablist" aria-label="Deep Physics Modules">
          {(
            [
              ["lawson", t.tabs.lawson],
              ["compare", t.tabs.compare],
              ["mhd", t.tabs.mhd],
              ["imas", t.tabs.imas],
            ] as Array<[DeepModuleId, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeModule === id}
              className={activeModule === id ? "deep-tab-btn active" : "deep-tab-btn"}
              onClick={() => onSelectModule(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <button type="button" className="btn btn-sm btn-orange" onClick={handlePrintA4}>
          {t.actions.printReport}
        </button>
      </div>

      {activeModule === "lawson" && (
        <LawsonAnalyticsTab params={params} result={result} t={t} />
      )}

      {activeModule === "compare" && (
        <div className="tab-grid-analytics">
          <div className="section-banner">
            <div>
              <h2>{t.compareSection.title}</h2>
              <p>{t.compareSection.subtitle}</p>
            </div>
            <div className="banner-metrics">
              <div className="mini-stat">
                <span>Active Reactor</span>
                <strong className="text-violet">{result.reactorLabel}</strong>
              </div>
              <div className="mini-stat">
                <span>Divertor Margin</span>
                <strong
                  className={
                    result.divertorHeatLoadMwM2 > result.divertorLimitMwM2
                      ? "text-danger"
                      : "text-cyan"
                  }
                >
                  {result.divertorHeatLoadMwM2.toFixed(2)} / 10 MW/m^2
                </strong>
              </div>
            </div>
          </div>

          <article className="diag-card">
            <div className="table-scroll">
              <table className="diag-table">
                <thead>
                  <tr>
                    <th>Tokamak Machine</th>
                    <th>R0 / a (m)</th>
                    <th>B_T (T)</th>
                    <th>I_p (MA)</th>
                    <th>P_fus (MW)</th>
                    <th>Gain Q</th>
                    <th>q95</th>
                    <th>f_G</th>
                    <th>q_div (MW/m^2)</th>
                    <th>Lawson nT*tau</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {compareRows.map(({ id, def, sim }) => {
                    const isCur = params.preset === id;
                    return (
                      <tr key={id} className={isCur ? "row-active" : ""}>
                        <td>
                          <strong>{def.shortName}</strong>
                        </td>
                        <td className="mono">
                          {def.params.majorRadiusM.toFixed(2)} / {def.params.minorRadiusM.toFixed(2)}
                        </td>
                        <td className="mono text-cyan">{def.params.toroidalFieldT.toFixed(2)}</td>
                        <td className="mono">{def.params.plasmaCurrentMa.toFixed(1)}</td>
                        <td className="mono text-magenta">{sim.fusionPowerMw.toFixed(1)}</td>
                        <td className="mono text-violet">{sim.energyGainQ.toFixed(2)}</td>
                        <td className="mono">{sim.safetyFactorQ95.toFixed(2)}</td>
                        <td className="mono">{sim.greenwaldFraction.toFixed(3)}</td>
                        <td
                          className={`mono ${
                            sim.divertorHeatLoadMwM2 > 10 ? "text-danger" : "text-orange"
                          }`}
                        >
                          {sim.divertorHeatLoadMwM2.toFixed(2)}
                        </td>
                        <td className="mono text-cyan">
                          {formatSci(sim.lawsonTripleProductKevSM3)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`btn btn-xs ${isCur ? "btn-cyan" : "btn-ghost"}`}
                            onClick={() => onSelectPreset(id)}
                          >
                            {isCur ? t.compareSection.activeTag : t.compareSection.loadBtn}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </article>
        </div>
      )}

      {activeModule === "mhd" && (
        <MhdControlTab
          params={params}
          result={result}
          mitigation={mitigation}
          mgiNeonKpaM3={mgiNeonKpaM3}
          saddleCoilCurrentKa={saddleCoilCurrentKa}
          responseLatencyMs={responseLatencyMs}
          onUpdateParams={onUpdateParams}
          onChangeMgi={onChangeMgi}
          onChangeSaddleCoil={onChangeSaddleCoil}
          onChangeLatency={onChangeLatency}
          onInjectFault={onInjectFault}
          onEngageHybrid={onEngageHybrid}
          t={t}
        />
      )}

      {activeModule === "imas" && (
        <ImasExportTab
          params={params}
          mgiNeonKpaM3={mgiNeonKpaM3}
          saddleCoilCurrentKa={saddleCoilCurrentKa}
          responseLatencyMs={responseLatencyMs}
          t={t}
        />
      )}

      {/* Printable A4 Tokamak Pulse Report Header/Summary (shown cleanly via @media print) */}
      <div className="a4-print-summary" aria-hidden="true">
        <h2>Aurora Fusion — A4 Tokamak Discharge Pulse Report</h2>
        <p>
          Reactor: {result.reactorLabel} | R0={params.majorRadiusM}m, a={params.minorRadiusM}m,
          B_T={params.toroidalFieldT}T, I_p={params.plasmaCurrentMa}MA
        </p>
        <p>
          P_fus={result.fusionPowerMw.toFixed(2)} MW | Q={result.energyGainQ.toFixed(3)} |
          tau_E={result.tauEIpb98S.toFixed(3)} s | q95={result.safetyFactorQ95.toFixed(3)} |
          f_G={result.greenwaldFraction.toFixed(3)} | beta_N={result.normalizedBetaN.toFixed(3)} |
          q_div={result.divertorHeatLoadMwM2.toFixed(2)} MW/m^2
        </p>
      </div>
    </section>
  );
};

export default DeepWorkbench;
