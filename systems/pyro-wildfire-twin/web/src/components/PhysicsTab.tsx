import { useMemo } from "react";
import {
  FUEL_MODEL_LIST,
  computeRosWindCurve,
  simulateSpread,
  type SpreadSimulationRequest,
  type SpreadSimulationResponse,
  type SuppressionClass,
} from "../physics/rothermel";
import type { Locale, TranslationBundle } from "../i18n/translations";

interface PhysicsTabProps {
  params: SpreadSimulationRequest;
  sim: SpreadSimulationResponse;
  locale: Locale;
  t: TranslationBundle;
}

function suppressionLabel(cls: SuppressionClass, t: TranslationBundle): string {
  switch (cls) {
    case "DIRECT_HAND":
      return t.supDirectHand;
    case "DOZER_SEAT":
      return t.supDozerSeat;
    case "LAT_VLAT_INDIRECT":
      return t.supLatVlat;
    default:
      return t.supExtremeCrown;
  }
}

export default function PhysicsTab({ params, sim, locale, t }: PhysicsTabProps) {
  const rosCurve = useMemo(
    () =>
      computeRosWindCurve(
        params.fuel_model_id,
        params.fuel_moisture_pct,
        params.ambient_temp_c,
        params.relative_humidity_pct,
      ),
    [params.fuel_model_id, params.fuel_moisture_pct, params.ambient_temp_c, params.relative_humidity_pct],
  );

  const modelMatrix = useMemo(
    () =>
      FUEL_MODEL_LIST.map((fm) => ({
        spec: fm,
        result: simulateSpread({ ...params, fuel_model_id: fm.id }),
      })),
    [params],
  );

  // Chart 1: ROS vs Wind Speed across 3 slope regimes
  const chartW = 540;
  const chartH = 250;
  const padL = 52;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const maxRos = Math.max(
    10,
    ...rosCurve.map((pt) => pt.slope30),
    sim.rate_of_spread_m_min * 1.12,
  );
  const xWind = (w: number) => padL + (w / 72) * plotW;
  const yRos = (r: number) => padT + plotH - (Math.min(r, maxRos) / maxRos) * plotH;

  const pathFor = (key: "slope0" | "slope15" | "slope30") =>
    rosCurve.map((pt, idx) => `${idx === 0 ? "M" : "L"} ${xWind(pt.windKmh).toFixed(1)} ${yRos(pt[key]).toFixed(1)}`).join(" ");

  // Chart 2: Burned Hectares vs Time (Uncontained vs Phos-Chek Contained)
  const maxHa = Math.max(
    1,
    ...sim.timeline.map((pt) => pt.burned_area_uncontained_ha),
  );
  const xMin = (m: number) => padL + (m / Math.max(params.duration_minutes, 1)) * plotW;
  const yHa = (ha: number) => padT + plotH - (Math.min(ha, maxHa) / maxHa) * plotH;

  const pathUncontained = sim.timeline
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${xMin(pt.minute).toFixed(1)} ${yHa(pt.burned_area_uncontained_ha).toFixed(1)}`)
    .join(" ");

  const pathContained = sim.timeline
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${xMin(pt.minute).toFixed(1)} ${yHa(pt.burned_area_contained_ha).toFixed(1)}`)
    .join(" ");

  const savedPolygon = [
    ...sim.timeline.map((pt) => `${xMin(pt.minute).toFixed(1)},${yHa(pt.burned_area_uncontained_ha).toFixed(1)}`),
    ...[...sim.timeline]
      .reverse()
      .map((pt) => `${xMin(pt.minute).toFixed(1)},${yHa(pt.burned_area_contained_ha).toFixed(1)}`),
  ].join(" ");

  const im = sim.intermediates;
  const intermediateCards = [
    { symbol: "I_R", label: "Reaction Intensity", val: `${im.reaction_intensity_kw_m2.toFixed(1)} kW/m2`, accent: "ember" },
    { symbol: "phi_w", label: "Wind Factor", val: im.wind_coefficient_phi_w.toFixed(3), accent: "amber" },
    { symbol: "phi_s", label: "Slope Factor", val: im.slope_coefficient_phi_s.toFixed(3), accent: "amber" },
    { symbol: "eta_M", label: "Moisture Damping", val: im.moisture_damping_eta_m.toFixed(4), accent: "cyan" },
    { symbol: "eta_s", label: "Mineral Damping", val: im.mineral_damping_eta_s.toFixed(4), accent: "sage" },
    { symbol: "beta / beta_op", label: "Rel. Packing Ratio", val: im.relative_packing_ratio.toFixed(3), accent: "slate" },
    { symbol: "xi", label: "Propagating Flux", val: im.propagating_flux_ratio_xi.toFixed(5), accent: "ember" },
    { symbol: "H_A", label: "Heat / Unit Area", val: `${im.heat_per_unit_area_kj_m2.toFixed(0)} kJ/m2`, accent: "ember" },
    { symbol: "Q_ig", label: "Heat of Preignition", val: `${im.heat_of_preignition_btu_lb.toFixed(1)} Btu/lb`, accent: "amber" },
    { symbol: "t_r", label: "Flame Residence", val: `${im.residence_time_min.toFixed(3)} min`, accent: "slate" },
    { symbol: "U_mid", label: "Midflame Wind", val: `${im.midflame_wind_kmh.toFixed(1)} km/h`, accent: "cyan" },
    { symbol: "L / B", label: "Ellipse Ratio", val: `${sim.length_to_breadth_ratio.toFixed(2)} : 1`, accent: "sage" },
  ];

  return (
    <section className="tab-section">
      <div className="section-heading">
        <h2>{t.physicsHeader}</h2>
        <p>{t.physicsSub}</p>
      </div>

      <div className="charts-grid">
        {/* SVG Chart 1: Rate of Spread vs Wind Speed across Slopes */}
        <article className="panel-card">
          <div className="card-header">
            <div>
              <h3>{t.chartRosTitle}</h3>
              <p className="card-sub">{t.chartRosSubtitle}</p>
            </div>
            <span className="mono-chip chip-ember">{`${sim.rate_of_spread_m_min.toFixed(1)} m/min`}</span>
          </div>

          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="analytical-svg" role="img" aria-label={t.chartRosTitle}>
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = padT + plotH * (1 - frac);
              const val = maxRos * frac;
              return (
                <g key={frac}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#262E38" strokeWidth="1" />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    {val.toFixed(0)}
                  </text>
                </g>
              );
            })}
            {[0, 16, 32, 48, 64, 72].map((w) => (
              <text key={w} x={xWind(w)} y={chartH - 10} textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {`${w} km/h`}
              </text>
            ))}

            <path d={pathFor("slope0")} fill="none" stroke="#22C55E" strokeWidth="2.2" />
            <path d={pathFor("slope15")} fill="none" stroke="#FBBF24" strokeWidth="2.4" />
            <path d={pathFor("slope30")} fill="none" stroke="#F97316" strokeWidth="2.6" />

            <line
              x1={xWind(Math.min(72, params.wind_speed_kmh))}
              y1={padT}
              x2={xWind(Math.min(72, params.wind_speed_kmh))}
              y2={padT + plotH}
              stroke="#38BDF8"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
            <circle
              cx={xWind(Math.min(72, params.wind_speed_kmh))}
              cy={yRos(sim.rate_of_spread_m_min)}
              r="5.5"
              fill="#38BDF8"
              stroke="#0E1114"
              strokeWidth="2"
            />
          </svg>

          <div className="chart-legend">
            <span><i className="dot dot-sage" />{t.legendSlope0}</span>
            <span><i className="dot dot-amber" />{t.legendSlope15}</span>
            <span><i className="dot dot-ember" />{t.legendSlope30}</span>
            <span><i className="dot dot-cyan" />{t.legendLivePoint}</span>
          </div>
        </article>

        {/* SVG Chart 2: Burned Hectares vs Time */}
        <article className="panel-card">
          <div className="card-header">
            <div>
              <h3>{t.chartAreaTitle}</h3>
              <p className="card-sub">{t.chartAreaSubtitle}</p>
            </div>
            <span className="mono-chip chip-cyan">{`-${sim.hectares_saved.toFixed(1)} ha`}</span>
          </div>

          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="analytical-svg" role="img" aria-label={t.chartAreaTitle}>
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = padT + plotH * (1 - frac);
              const val = maxHa * frac;
              return (
                <g key={frac}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#262E38" strokeWidth="1" />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    {val >= 100 ? val.toFixed(0) : val.toFixed(1)}
                  </text>
                </g>
              );
            })}
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const m = Math.round(params.duration_minutes * f);
              return (
                <text key={f} x={xMin(m)} y={chartH - 10} textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {`${m}m`}
                </text>
              );
            })}

            {params.retardant_deployed && (
              <polygon points={savedPolygon} fill="#38BDF8" fillOpacity="0.16" />
            )}
            <path d={pathUncontained} fill="none" stroke="#F97316" strokeWidth="2.6" strokeDasharray="6 3" />
            <path d={pathContained} fill="none" stroke="#38BDF8" strokeWidth="2.8" />
          </svg>

          <div className="chart-legend">
            <span><i className="dot dot-ember" />{t.legendUncontained}</span>
            <span><i className="dot dot-cyan" />{t.legendContained}</span>
            <span><i className="dot dot-sage" />{t.legendSavedBand}</span>
          </div>
        </article>
      </div>

      {/* Intermediate State Vector Grid */}
      <article className="panel-card">
        <div className="card-header">
          <h3>{t.intermediatesTitle}</h3>
          <span className="mono-chip chip-slate">{sim.fuel_model.id}</span>
        </div>
        <div className="intermediates-grid">
          {intermediateCards.map((item) => (
            <div key={item.symbol} className={`metric-cell accent-${item.accent}`}>
              <span className="metric-symbol">{item.symbol}</span>
              <strong className="metric-val">{item.val}</strong>
              <span className="metric-lbl">{item.label}</span>
            </div>
          ))}
        </div>
      </article>

      {/* Comparative Anderson 4-Model Matrix */}
      <article className="panel-card">
        <div className="card-header">
          <h3>{t.fuelMatrixTitle}</h3>
          <span className="mono-chip chip-amber">{`W ${params.wind_speed_kmh} km/h | S ${params.slope_deg} deg | M ${params.fuel_moisture_pct}%`}</span>
        </div>
        <div className="table-wrap">
          <table className="tactical-table">
            <thead>
              <tr>
                <th>{t.colFuelModel}</th>
                <th>{t.colLoad}</th>
                <th>{t.colSav}</th>
                <th>{t.colRos}</th>
                <th>{t.colByram}</th>
                <th>{t.colFlame}</th>
                <th>{t.colClass}</th>
              </tr>
            </thead>
            <tbody>
              {modelMatrix.map(({ spec, result }) => (
                <tr key={spec.id} className={spec.id === params.fuel_model_id ? "row-active" : ""}>
                  <td>{locale === "vi" ? spec.name_vi : spec.name_en}</td>
                  <td className="mono">{`${spec.w0_kg_m2.toFixed(2)} kg/m2`}</td>
                  <td className="mono">{`${spec.sav_ft_inv.toFixed(0)} /ft`}</td>
                  <td className="mono text-ember">{result.rate_of_spread_m_min.toFixed(2)}</td>
                  <td className="mono text-amber">{result.byram_intensity_kw_m.toFixed(0)}</td>
                  <td className="mono">{result.flame_length_m.toFixed(2)}</td>
                  <td>{suppressionLabel(result.suppression_class, t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}
