import type {
  ExportGeoJsonResponse,
  ForecastUncertaintyResponse,
  SpreadSimulationRequest,
  SpreadSimulationResponse,
  TankerDispatchResponse,
} from "../../physics/rothermel";
import type { TranslationBundle } from "../../i18n/translations";

interface Ics209PrintReportProps {
  incidentName: string;
  params: SpreadSimulationRequest;
  sim: SpreadSimulationResponse;
  dispatch: TankerDispatchResponse;
  uncertainty: ForecastUncertaintyResponse;
  exportPkg: ExportGeoJsonResponse;
  t: TranslationBundle;
}

/**
 * Pure declarative React NWCG ICS-209 Branded A4 SitRep Print Dossier.
 * Hidden on screen, formatted cleanly under @media print with pure JSX markup.
 */
export default function Ics209PrintReport({
  incidentName,
  params,
  sim,
  dispatch,
  uncertainty,
  exportPkg,
  t,
}: Ics209PrintReportProps) {
  return (
    <article className="ics209-print-sheet" aria-hidden="true">
      <header className="ics209-header">
        <div>
          <h1>{t.ics209Title}</h1>
          <p>{t.ics209Subtitle}</p>
        </div>
        <div className="ics209-meta">
          <strong>{incidentName}</strong>
          <span>38.7420 N, 120.4180 W (Sierra Nevada)</span>
          <span>{`CAP Severity: ${exportPkg.cap_alert.severity.toUpperCase()}`}</span>
        </div>
      </header>

      <section className="ics209-grid">
        <div className="ics209-box">
          <h3>1. Fire Behavior &amp; Rothermel Physics</h3>
          <p>{`Fuel Model: ${sim.fuel_model.name_en} (SAV ${sim.fuel_model.sav_ft_inv} /ft)`}</p>
          <p>{`20-ft Wind: ${params.wind_speed_kmh} km/h @ ${params.wind_azimuth_deg} deg | Slope: ${params.slope_deg} deg | Moisture: ${params.fuel_moisture_pct}%`}</p>
          <p>{`Rate of Spread: ${sim.rate_of_spread_m_min.toFixed(2)} m/min (${sim.rate_of_spread_km_h.toFixed(2)} km/h) | L/B Ratio: ${sim.length_to_breadth_ratio.toFixed(2)}`}</p>
          <p>{`Byram Intensity: ${sim.byram_intensity_kw_m.toFixed(0)} kW/m | Flame Length: ${sim.flame_length_m.toFixed(2)} m | Spotting: ${sim.spotting_distance_m.toFixed(0)} m`}</p>
        </div>

        <div className="ics209-box">
          <h3>2. Forecast Envelope &amp; Containment</h3>
          <p>{`P10 / P50 / P90 Area (${params.duration_minutes} min): ${uncertainty.p10_final_area_ha.toFixed(1)} / ${uncertainty.p50_final_area_ha.toFixed(1)} / ${uncertainty.p90_final_area_ha.toFixed(1)} ha`}</p>
          <p>{`Phos-Chek Contained Area: ${sim.final_area_contained_ha.toFixed(1)} ha | Hectares Saved: ${sim.hectares_saved.toFixed(1)} ha`}</p>
          <p>{`Barrier Effectiveness: ${sim.containment_effectiveness_pct.toFixed(1)}% (Level ${params.retardant_coverage_level} @ ${params.retardant_drop_distance_m} m)`}</p>
          <p>{`Evacuation Buffer: ${exportPkg.cap_alert.evacuation_radius_m.toFixed(0)} m | Suppression Class: ${sim.suppression_class}`}</p>
        </div>
      </section>

      <section className="ics209-box">
        <h3>3. Aerial Tanker Dispatch Manifest ({dispatch.strategy})</h3>
        <table className="ics209-table">
          <thead>
            <tr>
              <th>Aircraft</th>
              <th>Role</th>
              <th>Sorties</th>
              <th>Retardant (L)</th>
              <th>Line (m)</th>
              <th>1st Drop ETA</th>
              <th>Cost (USD)</th>
            </tr>
          </thead>
          <tbody>
            {dispatch.allocations.map((a) => (
              <tr key={a.aircraft_id}>
                <td>{a.model_name}</td>
                <td>{a.role}</td>
                <td>{a.sorties}</td>
                <td>{a.total_retardant_liters.toLocaleString()}</td>
                <td>{`${a.total_line_length_m.toFixed(0)} m`}</td>
                <td>{`${a.eta_first_drop_min.toFixed(1)} min`}</td>
                <td>{`$${a.estimated_cost_usd.toLocaleString()}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>{`Recommendation: ${dispatch.tactical_recommendation}`}</p>
      </section>

      <footer className="ics209-footer">
        <span>{`Spread SHA-256: ${sim.sha256_digest}`}</span>
        <span>{`GeoJSON SHA-256: ${exportPkg.sha256_digest}`}</span>
      </footer>
    </article>
  );
}
