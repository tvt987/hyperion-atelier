import type {
  DispatchStrategy,
  SpreadSimulationRequest,
  TankerDispatchResponse,
} from "../physics/rothermel";
import type { TranslationBundle } from "../i18n/translations";
import { AircraftIcon, ShieldIcon } from "./Icons";

interface TankerTabProps {
  params: SpreadSimulationRequest;
  baseDistanceKm: number;
  strategy: DispatchStrategy;
  dispatch: TankerDispatchResponse;
  t: TranslationBundle;
  onUpdateParams: (patch: Partial<SpreadSimulationRequest>) => void;
  onChangeBaseDistance: (km: number) => void;
  onChangeStrategy: (s: DispatchStrategy) => void;
}

export default function TankerTab({
  params,
  baseDistanceKm,
  strategy,
  dispatch,
  t,
  onUpdateParams,
  onChangeBaseDistance,
  onChangeStrategy,
}: TankerTabProps) {
  const statusClass =
    dispatch.containment_status === "HOLDING_HIGH"
      ? "badge-sage"
      : dispatch.containment_status === "MARGINAL_REINFORCE"
        ? "badge-amber"
        : "badge-danger";

  const statusText =
    dispatch.containment_status === "HOLDING_HIGH"
      ? t.statusHoldingHigh
      : dispatch.containment_status === "MARGINAL_REINFORCE"
        ? t.statusMarginal
        : t.statusBreachLikely;

  const holdPct = Math.max(0, Math.min(100, dispatch.barrier_holding_probability_pct));
  const breachPct = Math.max(0, Math.min(100, dispatch.spotting_breach_risk_pct));

  return (
    <section className="tab-section">
      <div className="section-heading">
        <h2>{t.tankerHeader}</h2>
        <p>{t.tankerSub}</p>
      </div>

      {/* Strategy & Aerial Controls */}
      <div className="dispatch-top-grid">
        <article className="panel-card">
          <div className="card-header">
            <h3>{t.strategyLabel}</h3>
            <span className={`status-badge ${statusClass}`}>{statusText}</span>
          </div>

          <div className="strategy-selector" role="radiogroup" aria-label={t.strategyLabel}>
            {(
              [
                ["BALANCED", t.stratBalanced],
                ["VLAT_HEAVY", t.stratVlatHeavy],
                ["RAPID_ATTACK", t.stratRapidAttack],
              ] as [DispatchStrategy, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`strat-btn ${strategy === key ? "strat-btn-active" : ""}`}
                onClick={() => onChangeStrategy(key)}
              >
                <AircraftIcon className="icon-xs" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="dispatch-sliders">
            <label className="control-item">
              <div className="control-head">
                <span>{t.dropDistanceLabel}</span>
                <strong className="mono">{`${params.retardant_drop_distance_m} m`}</strong>
              </div>
              <input
                type="range"
                min={200}
                max={2200}
                step={20}
                value={params.retardant_drop_distance_m}
                onChange={(e) => onUpdateParams({ retardant_drop_distance_m: Number(e.target.value) })}
              />
            </label>

            <label className="control-item">
              <div className="control-head">
                <span>{t.coverageLevelLabel}</span>
                <strong className="mono">{`L${params.retardant_coverage_level} (${dispatch.phos_chek_liters_per_m2.toFixed(2)} L/m2)`}</strong>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={1}
                value={params.retardant_coverage_level}
                onChange={(e) => onUpdateParams({ retardant_coverage_level: Number(e.target.value) })}
              />
            </label>

            <label className="control-item">
              <div className="control-head">
                <span>{t.baseDistanceLabel}</span>
                <strong className="mono">{`${baseDistanceKm} km`}</strong>
              </div>
              <input
                type="range"
                min={10}
                max={200}
                step={5}
                value={baseDistanceKm}
                onChange={(e) => onChangeBaseDistance(Number(e.target.value))}
              />
            </label>
          </div>
        </article>

        {/* Probability Gauges & Key Mission Telemetry */}
        <article className="panel-card">
          <div className="card-header">
            <h3>{t.holdingProb}</h3>
            <span className="mono-chip chip-cyan">{`${dispatch.total_sorties} SORTIES`}</span>
          </div>

          <div className="gauge-stack">
            <div className="gauge-row">
              <div className="gauge-head">
                <span>{t.holdingProb}</span>
                <strong className="mono text-cyan">{`${holdPct.toFixed(1)}%`}</strong>
              </div>
              <svg viewBox="0 0 320 12" preserveAspectRatio="none" className="meter-svg" aria-hidden="true">
                <rect x="0" y="0" width="320" height="12" rx="6" fill="#0E1114" />
                <rect x="0" y="0" width={(320 * holdPct) / 100} height="12" rx="6" fill="#38BDF8" />
              </svg>
            </div>

            <div className="gauge-row">
              <div className="gauge-head">
                <span>{t.spottingBreach}</span>
                <strong className="mono text-amber">{`${breachPct.toFixed(1)}%`}</strong>
              </div>
              <svg viewBox="0 0 320 12" preserveAspectRatio="none" className="meter-svg" aria-hidden="true">
                <rect x="0" y="0" width="320" height="12" rx="6" fill="#0E1114" />
                <rect x="0" y="0" width={(320 * breachPct) / 100} height="12" rx="6" fill="#F97316" />
              </svg>
            </div>
          </div>

          <div className="mini-kpi-grid">
            <div className="mini-kpi">
              <span>{t.requiredLine}</span>
              <strong className="mono">{`${dispatch.required_line_length_m.toFixed(0)} m`}</strong>
            </div>
            <div className="mini-kpi">
              <span>{t.deployedLine}</span>
              <strong className="mono text-cyan">{`${dispatch.deployed_line_length_m.toFixed(0)} m`}</strong>
            </div>
            <div className="mini-kpi">
              <span>{t.fireArrivalEta}</span>
              <strong className="mono text-ember">{`${dispatch.fire_arrival_eta_min.toFixed(1)} min`}</strong>
            </div>
            <div className="mini-kpi">
              <span>{t.arrivalMargin}</span>
              <strong className={`mono ${dispatch.arrival_margin_min >= 0 ? "text-sage" : "text-ember"}`}>
                {`${dispatch.arrival_margin_min >= 0 ? "+" : ""}${dispatch.arrival_margin_min.toFixed(1)} min`}
              </strong>
            </div>
            <div className="mini-kpi">
              <span>{t.coverageReqVsApplied}</span>
              <strong className="mono">{`L${dispatch.required_coverage_level} / L${dispatch.applied_coverage_level}`}</strong>
            </div>
            <div className="mini-kpi">
              <span>{t.totalRetardant}</span>
              <strong className="mono text-cyan">{`${dispatch.total_retardant_liters.toLocaleString()} L`}</strong>
            </div>
          </div>
        </article>
      </div>

      {/* Tactical Recommendation */}
      <article className="advisory-banner">
        <ShieldIcon className="icon-md text-cyan" />
        <div>
          <h4>{t.recommendationTitle}</h4>
          <p>{dispatch.tactical_recommendation}</p>
        </div>
        <div className="advisory-cost">
          <span>{t.missionCost}</span>
          <strong className="mono">{`$${dispatch.total_mission_cost_usd.toLocaleString()}`}</strong>
        </div>
      </article>

      {/* Fleet Manifest Table */}
      <article className="panel-card">
        <div className="card-header">
          <h3>{t.fleetManifestTitle}</h3>
          <span className="mono-chip chip-slate">{`SHA ${dispatch.sha256_digest.slice(0, 14)}`}</span>
        </div>
        <div className="table-wrap">
          <table className="tactical-table">
            <thead>
              <tr>
                <th>{t.colAircraft}</th>
                <th>{t.colRole}</th>
                <th>{t.colSorties}</th>
                <th>{t.colVolume}</th>
                <th>{t.colLinePerDrop}</th>
                <th>{t.colTotalLine}</th>
                <th>{t.colEta}</th>
                <th>{t.colCost}</th>
              </tr>
            </thead>
            <tbody>
              {dispatch.allocations.map((a) => (
                <tr key={a.aircraft_id}>
                  <td><strong>{a.model_name}</strong></td>
                  <td>{a.role}</td>
                  <td className="mono">{a.sorties}</td>
                  <td className="mono text-cyan">{a.total_retardant_liters.toLocaleString()}</td>
                  <td className="mono">{`${a.line_length_per_drop_m.toFixed(0)} m`}</td>
                  <td className="mono text-sage">{`${a.total_line_length_m.toFixed(0)} m`}</td>
                  <td className="mono">{`${a.eta_first_drop_min.toFixed(1)} min`}</td>
                  <td className="mono">{`$${a.estimated_cost_usd.toLocaleString()}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}
