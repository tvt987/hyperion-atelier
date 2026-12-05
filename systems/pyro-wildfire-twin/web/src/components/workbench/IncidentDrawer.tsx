import { useMemo, useState } from "react";
import {
  FUEL_MODEL_LIST,
  computeRosWindCurve,
  dispatchTankers,
  exportIncidentGeoJson,
  simulateSpread,
  type DispatchStrategy,
  type ForecastUncertaintyResponse,
  type FuelModelId,
  type SpreadSimulationRequest,
  type SpreadSimulationResponse,
  type TankerDispatchResponse,
} from "../../physics/rothermel";
import type { Locale, TranslationBundle } from "../../i18n/translations";
import {
  AircraftIcon,
  ChartIcon,
  CopyIcon,
  ExportIcon,
  LayersIcon,
  PrinterIcon,
  ShieldIcon,
} from "../Icons";
import Ics209PrintReport from "./Ics209PrintReport";

export type DrawerPanelId = "physics" | "tankers" | "fuels" | "export";

interface IncidentDrawerProps {
  activePanel: DrawerPanelId;
  params: SpreadSimulationRequest;
  sim: SpreadSimulationResponse;
  uncertainty: ForecastUncertaintyResponse;
  dispatch: TankerDispatchResponse;
  forecastMinute: number;
  baseDistanceKm: number;
  strategy: DispatchStrategy;
  locale: Locale;
  t: TranslationBundle;
  onSelectPanel: (panel: DrawerPanelId) => void;
  onClose: () => void;
  onUpdateParams: (patch: Partial<SpreadSimulationRequest>) => void;
  onChangeBaseDistance: (km: number) => void;
  onChangeStrategy: (s: DispatchStrategy) => void;
}

function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export default function IncidentDrawer({
  activePanel,
  params,
  sim,
  uncertainty,
  dispatch,
  forecastMinute,
  baseDistanceKm,
  strategy,
  locale,
  t,
  onSelectPanel,
  onClose,
  onUpdateParams,
  onChangeBaseDistance,
  onChangeStrategy,
}: IncidentDrawerProps) {
  const [incidentName, setIncidentName] = useState("SIERRA-RIDGE-048");
  const [copied, setCopied] = useState(false);

  const rosCurve = useMemo(
    () =>
      computeRosWindCurve(
        params.fuel_model_id,
        params.fuel_moisture_pct,
        params.ambient_temp_c,
        params.relative_humidity_pct,
      ),
    [
      params.fuel_model_id,
      params.fuel_moisture_pct,
      params.ambient_temp_c,
      params.relative_humidity_pct,
    ],
  );

  const fuelMatrix = useMemo(
    () =>
      FUEL_MODEL_LIST.map((spec) => ({
        spec,
        result: simulateSpread({ ...params, fuel_model_id: spec.id }),
      })),
    [params],
  );

  const doctrineMatrix = useMemo(() => {
    const strategies: DispatchStrategy[] = ["BALANCED", "VLAT_HEAVY", "RAPID_ATTACK"];
    return strategies.map((strat) => {
      const res = dispatchTankers({
        fuel_model_id: params.fuel_model_id,
        wind_speed_kmh: params.wind_speed_kmh,
        slope_deg: params.slope_deg,
        fuel_moisture_pct: params.fuel_moisture_pct,
        ambient_temp_c: params.ambient_temp_c,
        relative_humidity_pct: params.relative_humidity_pct,
        retardant_drop_distance_m: params.retardant_drop_distance_m,
        retardant_coverage_level: params.retardant_coverage_level,
        airtanker_base_distance_km: baseDistanceKm,
        strategy: strat,
      });
      const costPerHa =
        sim.hectares_saved > 0.5 ? res.total_mission_cost_usd / sim.hectares_saved : res.total_mission_cost_usd;
      return { strategy: strat, res, costPerHa };
    });
  }, [params, baseDistanceKm, sim.hectares_saved]);

  const exportPkg = useMemo(
    () =>
      exportIncidentGeoJson({
        ...params,
        incident_name: incidentName.trim().length >= 3 ? incidentName.trim() : "SIERRA-RIDGE-048",
        origin_lat: 38.742,
        origin_lon: -120.418,
      }),
    [params, incidentName],
  );

  // SVG Chart 1: 0-240m P10-P50-P90 Uncertainty Fan + Phos-Chek Contained Area
  const cw = 308;
  const ch = 166;
  const padL = 38;
  const padR = 10;
  const padT = 12;
  const padB = 24;
  const pw = cw - padL - padR;
  const ph = ch - padT - padB;
  const maxHa = Math.max(5, ...uncertainty.bands.map((b) => b.p90_area_ha));
  const maxDur = Math.max(params.duration_minutes, 1);
  const xMin = (m: number) => padL + (Math.min(m, maxDur) / maxDur) * pw;
  const yHa = (ha: number) => padT + ph - (Math.min(ha, maxHa) / maxHa) * ph;

  const p10p90Poly = [
    ...uncertainty.bands.map((b) => `${xMin(b.minute).toFixed(1)},${yHa(b.p90_area_ha).toFixed(1)}`),
    ...[...uncertainty.bands]
      .reverse()
      .map((b) => `${xMin(b.minute).toFixed(1)},${yHa(b.p10_area_ha).toFixed(1)}`),
  ].join(" ");
  const p50Path = uncertainty.bands
    .map((b, i) => `${i === 0 ? "M" : "L"} ${xMin(b.minute).toFixed(1)} ${yHa(b.p50_area_ha).toFixed(1)}`)
    .join(" ");
  const containedPath = uncertainty.bands
    .map(
      (b, i) =>
        `${i === 0 ? "M" : "L"} ${xMin(b.minute).toFixed(1)} ${yHa(b.p50_contained_area_ha).toFixed(1)}`,
    )
    .join(" ");

  // SVG Chart 2: ROS vs Wind across Slopes
  const maxRos = Math.max(10, ...rosCurve.map((pt) => pt.slope30), sim.rate_of_spread_m_min * 1.1);
  const xW = (w: number) => padL + (w / 72) * pw;
  const yR = (r: number) => padT + ph - (Math.min(r, maxRos) / maxRos) * ph;
  const rosPath = (k: "slope0" | "slope15" | "slope30") =>
    rosCurve.map((pt, i) => `${i === 0 ? "M" : "L"} ${xW(pt.windKmh).toFixed(1)} ${yR(pt[k]).toFixed(1)}`).join(" ");

  // RFC 7946 Vector Footprint Preview
  const geoSvg = useMemo(() => {
    const coords: [number, number][] = [];
    for (const f of exportPkg.geojson.features) {
      if (f.geometry.type === "Point") coords.push(f.geometry.coordinates);
      else if (f.geometry.type === "LineString") coords.push(...f.geometry.coordinates);
      else if (f.geometry.type === "Polygon") coords.push(...f.geometry.coordinates[0]);
    }
    const lons = coords.map((c) => c[0]);
    const lats = coords.map((c) => c[1]);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const span = Math.max(maxLon - minLon, maxLat - minLat, 0.004);
    const w = 304;
    const h = 178;
    const scale = Math.min(w - 36, h - 36) / span;
    const cx = (minLon + maxLon) / 2;
    const cy = (minLat + maxLat) / 2;
    const proj = ([lon, lat]: [number, number]): [number, number] => [
      w / 2 + (lon - cx) * scale,
      h / 2 - (lat - cy) * scale,
    ];
    const pts = (arr: [number, number][]) =>
      arr.map((c) => proj(c).map((n) => n.toFixed(1)).join(",")).join(" ");

    const origin =
      exportPkg.geojson.features[0].geometry.type === "Point"
        ? proj(exportPkg.geojson.features[0].geometry.coordinates)
        : [w / 2, h / 2];
    const uncont =
      exportPkg.geojson.features[1].geometry.type === "Polygon"
        ? pts(exportPkg.geojson.features[1].geometry.coordinates[0])
        : "";
    const cont =
      exportPkg.geojson.features[2].geometry.type === "Polygon"
        ? pts(exportPkg.geojson.features[2].geometry.coordinates[0])
        : "";
    const line =
      exportPkg.geojson.features[3].geometry.type === "LineString"
        ? pts(exportPkg.geojson.features[3].geometry.coordinates)
        : "";
    const spot =
      exportPkg.geojson.features[4].geometry.type === "Polygon"
        ? pts(exportPkg.geojson.features[4].geometry.coordinates[0])
        : "";
    return { origin, uncont, cont, line, spot };
  }, [exportPkg]);

  const handleCopyGeoJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(exportPkg.geojson, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const im = sim.intermediates;
  const stateVector = [
    { k: "I_R", v: `${im.reaction_intensity_kw_m2.toFixed(0)} kW/m2` },
    { k: "phi_w", v: im.wind_coefficient_phi_w.toFixed(2) },
    { k: "phi_s", v: im.slope_coefficient_phi_s.toFixed(2) },
    { k: "eta_M", v: im.moisture_damping_eta_m.toFixed(3) },
    { k: "eta_s", v: im.mineral_damping_eta_s.toFixed(3) },
    { k: "beta/op", v: im.relative_packing_ratio.toFixed(2) },
    { k: "xi", v: im.propagating_flux_ratio_xi.toFixed(4) },
    { k: "H_A", v: `${im.heat_per_unit_area_kj_m2.toFixed(0)} kJ/m2` },
    { k: "Q_ig", v: `${im.heat_of_preignition_btu_lb.toFixed(0)} Btu` },
    { k: "t_r", v: `${im.residence_time_min.toFixed(2)} m` },
    { k: "U_mid", v: `${im.midflame_wind_kmh.toFixed(1)} km/h` },
    { k: "L/B", v: `${sim.length_to_breadth_ratio.toFixed(2)}:1` },
  ];

  const holdPct = Math.max(0, Math.min(100, dispatch.barrier_holding_probability_pct));
  const breachPct = Math.max(0, Math.min(100, dispatch.spotting_breach_risk_pct));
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

  const nwcgTiers = [
    { id: "DIRECT_HAND", range: "< 350", label: t.supDirectHand },
    { id: "DOZER_SEAT", range: "350-1700", label: t.supDozerSeat },
    { id: "LAT_VLAT_INDIRECT", range: "1700-3500", label: t.supLatVlat },
    { id: "EXTREME_CROWN", range: "> 3500", label: t.supExtremeCrown },
  ];

  return (
    <>
      <aside
        className="command-drawer"
        aria-label={t.physicsHeader}
        data-testid="incident-command-drawer"
      >
        <div className="drawer-tabs-row">
          <div className="drawer-tabs-group" role="tablist">
            {(
              [
                ["physics", t.drawerPhysics, ChartIcon],
                ["tankers", t.drawerTankers, AircraftIcon],
                ["fuels", t.drawerFuels, LayersIcon],
                ["export", t.drawerExport, ExportIcon],
              ] as const
            ).map(([id, label, IconComp]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activePanel === id}
                data-testid={`drawer-tab-${id}`}
                className={`drawer-tab-btn ${activePanel === id ? "drawer-tab-active" : ""}`}
                onClick={() => onSelectPanel(id)}
              >
                <IconComp className="icon-xs" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="drawer-close-btn"
            onClick={onClose}
            aria-label={t.drawerClose}
            data-testid="drawer-close-btn"
          >
            X
          </button>
        </div>

        <div className="drawer-scroll-body">
          {activePanel === "physics" && (
            <div className="drawer-stack" data-testid="panel-physics">
              <div className="drawer-head-block">
                <h2>{t.physicsHeader}</h2>
                <p>{t.physicsSub}</p>
              </div>

              {/* Chart 1: 0-240m P10-P50-P90 Uncertainty Fan */}
              <div className="drawer-card">
                <div className="drawer-card-head">
                  <h3>{t.chartUncertaintyTitle}</h3>
                  <span className="mono-chip chip-magenta">{`-${sim.hectares_saved.toFixed(0)} ha`}</span>
                </div>
                <svg viewBox={`0 0 ${cw} ${ch}`} className="drawer-svg" role="img" aria-label={t.chartUncertaintyTitle}>
                  {[0, 0.5, 1].map((f) => {
                    const y = padT + ph * (1 - f);
                    return (
                      <g key={f}>
                        <line x1={padL} y1={y} x2={cw - padR} y2={y} stroke="#243041" strokeWidth="1" />
                        <text x={padL - 5} y={y + 3} textAnchor="end" fill="#94a3b8" fontSize="9" fontFamily="JetBrains Mono, monospace">
                          {(maxHa * f).toFixed(0)}
                        </text>
                      </g>
                    );
                  })}
                  {[0, 0.5, 1].map((f) => {
                    const m = Math.round(maxDur * f);
                    return (
                      <text key={f} x={xMin(m)} y={ch - 6} textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="JetBrains Mono, monospace">
                        {`${m}m`}
                      </text>
                    );
                  })}
                  <polygon points={p10p90Poly} fill="#f97316" fillOpacity="0.22" />
                  <path d={p50Path} fill="none" stroke="#f97316" strokeWidth="2.1" strokeDasharray="5 3" />
                  <path d={containedPath} fill="none" stroke="#ec4899" strokeWidth="2.4" />
                  <line
                    x1={xMin(forecastMinute)}
                    y1={padT}
                    x2={xMin(forecastMinute)}
                    y2={padT + ph}
                    stroke="#38bdf8"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                </svg>
                <div className="drawer-legend">
                  <span><i className="dot dot-ember" />{t.legendUncontained}</span>
                  <span><i className="dot dot-magenta" />{t.legendContained}</span>
                  <span><i className="dot dot-amber" />{t.legendP10P90}</span>
                </div>
                <div className="drawer-mini-row mono">
                  <span>{`P10 ${uncertainty.p10_final_area_ha.toFixed(0)} ha`}</span>
                  <span>{`P50 ${uncertainty.p50_final_area_ha.toFixed(0)} ha`}</span>
                  <span className="text-ember">{`P90 ${uncertainty.p90_final_area_ha.toFixed(0)} ha`}</span>
                </div>
              </div>

              {/* Chart 2: ROS vs Wind across Slopes */}
              <div className="drawer-card">
                <div className="drawer-card-head">
                  <h3>{t.chartRosTitle}</h3>
                  <span className="mono-chip chip-ember">{`${sim.rate_of_spread_m_min.toFixed(1)} m/m`}</span>
                </div>
                <svg viewBox={`0 0 ${cw} ${ch}`} className="drawer-svg" role="img" aria-label={t.chartRosTitle}>
                  {[0, 0.5, 1].map((f) => {
                    const y = padT + ph * (1 - f);
                    return (
                      <g key={f}>
                        <line x1={padL} y1={y} x2={cw - padR} y2={y} stroke="#243041" strokeWidth="1" />
                        <text x={padL - 5} y={y + 3} textAnchor="end" fill="#94a3b8" fontSize="9" fontFamily="JetBrains Mono, monospace">
                          {(maxRos * f).toFixed(0)}
                        </text>
                      </g>
                    );
                  })}
                  {[0, 24, 48, 72].map((w) => (
                    <text key={w} x={xW(w)} y={ch - 6} textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="JetBrains Mono, monospace">
                      {`${w}k`}
                    </text>
                  ))}
                  <path d={rosPath("slope0")} fill="none" stroke="#22c55e" strokeWidth="1.9" />
                  <path d={rosPath("slope15")} fill="none" stroke="#fbbf24" strokeWidth="2.1" />
                  <path d={rosPath("slope30")} fill="none" stroke="#f97316" strokeWidth="2.3" />
                  <circle cx={xW(Math.min(72, params.wind_speed_kmh))} cy={yR(sim.rate_of_spread_m_min)} r="4.5" fill="#38bdf8" stroke="#0b121c" strokeWidth="1.5" />
                </svg>
                <div className="drawer-legend">
                  <span><i className="dot dot-sage" />{t.legendSlope0}</span>
                  <span><i className="dot dot-amber" />{t.legendSlope15}</span>
                  <span><i className="dot dot-ember" />{t.legendSlope30}</span>
                </div>
              </div>

              {/* 12-Param State Vector */}
              <div className="drawer-card">
                <div className="drawer-card-head">
                  <h3>{t.intermediatesTitle}</h3>
                  <span className="mono-chip chip-slate">{`FM${sim.fuel_model.anderson_code}`}</span>
                </div>
                <div className="vector-grid">
                  {stateVector.map((item) => (
                    <div key={item.k} className="vector-cell">
                      <span className="vector-k">{item.k}</span>
                      <strong className="vector-v mono">{item.v}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activePanel === "tankers" && (
            <div className="drawer-stack" data-testid="panel-tankers">
              <div className="drawer-head-block">
                <div className="drawer-card-head">
                  <h2>{t.tankerHeader}</h2>
                  <span className={`status-badge ${statusClass}`}>{statusText}</span>
                </div>
                <p>{t.tankerSub}</p>
              </div>

              {/* 3-Doctrine Cost vs Hold Selector */}
              <div className="drawer-card">
                <div className="drawer-card-head">
                  <h3>{t.stratCompareTitle}</h3>
                  <span className="mono-chip chip-magenta">{`${dispatch.total_sorties} SORTIES`}</span>
                </div>
                <div className="doctrine-grid" role="radiogroup" aria-label={t.strategyLabel}>
                  {doctrineMatrix.map((d) => {
                    const label =
                      d.strategy === "BALANCED"
                        ? t.stratBalanced
                        : d.strategy === "VLAT_HEAVY"
                          ? t.stratVlatHeavy
                          : t.stratRapidAttack;
                    return (
                      <button
                        key={d.strategy}
                        type="button"
                        data-testid={`doctrine-${d.strategy}`}
                        className={`doctrine-card ${strategy === d.strategy ? "doctrine-active" : ""}`}
                        onClick={() => onChangeStrategy(d.strategy)}
                      >
                        <strong>{label}</strong>
                        <span className="mono">{`$${(d.res.total_mission_cost_usd / 1000).toFixed(1)}k`}</span>
                        <span className="mono text-sage">{`${d.res.barrier_holding_probability_pct.toFixed(0)}% hold`}</span>
                        <span className="mono text-muted">{`$${d.costPerHa.toFixed(0)}/ha`}</span>
                      </button>
                    );
                  })}
                </div>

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

                <div className="gauge-stack">
                  <div className="gauge-row">
                    <div className="gauge-head">
                      <span>{t.holdingProb}</span>
                      <strong className="mono text-cyan">{`${holdPct.toFixed(1)}%`}</strong>
                    </div>
                    <svg viewBox="0 0 280 9" preserveAspectRatio="none" className="meter-svg" aria-hidden="true">
                      <rect x="0" y="0" width="280" height="9" rx="4.5" fill="#0d131d" />
                      <rect x="0" y="0" width={(280 * holdPct) / 100} height="9" rx="4.5" fill="#38bdf8" />
                    </svg>
                  </div>
                  <div className="gauge-row">
                    <div className="gauge-head">
                      <span>{t.spottingBreach}</span>
                      <strong className="mono text-amber">{`${breachPct.toFixed(1)}%`}</strong>
                    </div>
                    <svg viewBox="0 0 280 9" preserveAspectRatio="none" className="meter-svg" aria-hidden="true">
                      <rect x="0" y="0" width="280" height="9" rx="4.5" fill="#0d131d" />
                      <rect x="0" y="0" width={(280 * breachPct) / 100} height="9" rx="4.5" fill="#f97316" />
                    </svg>
                  </div>
                </div>

                <div className="mini-stat-grid">
                  <div>
                    <span>{t.requiredLine}</span>
                    <strong className="mono">{`${dispatch.required_line_length_m.toFixed(0)} m`}</strong>
                  </div>
                  <div>
                    <span>{t.deployedLine}</span>
                    <strong className="mono text-magenta">{`${dispatch.deployed_line_length_m.toFixed(0)} m`}</strong>
                  </div>
                  <div>
                    <span>{t.fireArrivalEta}</span>
                    <strong className="mono text-ember">{`${dispatch.fire_arrival_eta_min.toFixed(1)} m`}</strong>
                  </div>
                  <div>
                    <span>{t.arrivalMargin}</span>
                    <strong className={`mono ${dispatch.arrival_margin_min >= 0 ? "text-sage" : "text-ember"}`}>
                      {`${dispatch.arrival_margin_min >= 0 ? "+" : ""}${dispatch.arrival_margin_min.toFixed(1)} m`}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Fleet Sortie Manifest */}
              <div className="drawer-card">
                <div className="drawer-card-head">
                  <h3>{t.fleetManifestTitle}</h3>
                  <span className="mono-chip chip-slate">{`$${dispatch.total_mission_cost_usd.toLocaleString()}`}</span>
                </div>
                <div className="compact-table-wrap">
                  <table className="compact-table">
                    <thead>
                      <tr>
                        <th>{t.colAircraft}</th>
                        <th>{t.colSorties}</th>
                        <th>{t.colTotalLine}</th>
                        <th>{t.colEta}</th>
                        <th>{t.colCost}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dispatch.allocations.map((a) => (
                        <tr key={a.aircraft_id}>
                          <td>{a.aircraft_id.replace("_", " ")}</td>
                          <td className="mono">{a.sorties}</td>
                          <td className="mono text-sage">{`${a.total_line_length_m.toFixed(0)}m`}</td>
                          <td className="mono">{`${a.eta_first_drop_min.toFixed(0)}m`}</td>
                          <td className="mono">{`$${(a.estimated_cost_usd / 1000).toFixed(1)}k`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="advisory-note">{dispatch.tactical_recommendation}</p>
              </div>
            </div>
          )}

          {activePanel === "fuels" && (
            <div className="drawer-stack" data-testid="panel-fuels">
              <div className="drawer-head-block">
                <h2>{t.fuelMatrixTitle}</h2>
                <p>{t.fuelMatrixSub}</p>
              </div>

              <div className="fuel-compare-list">
                {fuelMatrix.map(({ spec, result }) => {
                  const active = spec.id === params.fuel_model_id;
                  const byramBar = Math.min(100, (result.byram_intensity_kw_m / 12000) * 100);
                  const mxPct = spec.moisture_extinction * 100;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      data-testid={`compare-fuel-${spec.id}`}
                      className={`fuel-compare-card ${active ? "fuel-compare-active" : ""}`}
                      onClick={() => onUpdateParams({ fuel_model_id: spec.id as FuelModelId })}
                    >
                      <div className="drawer-card-head">
                        <strong>
                          {locale === "vi"
                            ? spec.name_vi.replace(/^Anderson /, "")
                            : spec.name_en.replace(/^Anderson /, "")}
                        </strong>
                        <span className="mono-chip chip-ember">{`${result.rate_of_spread_m_min.toFixed(1)} m/m`}</span>
                      </div>
                      <div className="fuel-metrics-line mono">
                        <span>{`Byram ${result.byram_intensity_kw_m.toFixed(0)} kW/m`}</span>
                        <span>{`Flame ${result.flame_length_m.toFixed(2)} m`}</span>
                        <span>{`Mx ${mxPct.toFixed(0)}%`}</span>
                      </div>
                      <svg viewBox="0 0 280 6" preserveAspectRatio="none" className="meter-svg" aria-hidden="true">
                        <rect x="0" y="0" width="280" height="6" rx="3" fill="#0d131d" />
                        <rect x="0" y="0" width={(280 * byramBar) / 100} height="6" rx="3" fill={active ? "#f97316" : "#fbbf24"} />
                      </svg>
                    </button>
                  );
                })}
              </div>

              <div className="drawer-card">
                <div className="drawer-card-head">
                  <h3>{t.nwcgEnvelopeTitle}</h3>
                  <span className="mono-chip chip-amber">{`${sim.byram_intensity_kw_m.toFixed(0)} kW/m`}</span>
                </div>
                <div className="nwcg-compact-grid">
                  {nwcgTiers.map((tier) => (
                    <div
                      key={tier.id}
                      className={`nwcg-pill ${sim.suppression_class === tier.id ? "nwcg-pill-active" : ""}`}
                    >
                      <span className="mono">{tier.range}</span>
                      <strong>{tier.label}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activePanel === "export" && (
            <div className="drawer-stack" data-testid="panel-export">
              <div className="drawer-head-block">
                <h2>{t.exportHeader}</h2>
                <p>{t.exportSub}</p>
              </div>

              <div className="drawer-card">
                <div className="drawer-card-head">
                  <h3>{t.tacticalMapTitle}</h3>
                  <span className="mono-chip chip-cyan">RFC 7946</span>
                </div>
                <svg viewBox="0 0 304 178" className="drawer-svg" role="img" aria-label={t.tacticalMapTitle}>
                  <rect width="304" height="178" fill="#090d14" rx="6" />
                  {[44, 88, 132].map((y) => (
                    <line key={y} x1="0" y1={y} x2="304" y2={y} stroke="#1a2433" strokeWidth="1" />
                  ))}
                  {[76, 152, 228].map((x) => (
                    <line key={x} x1={x} y1="0" x2={x} y2="178" stroke="#1a2433" strokeWidth="1" />
                  ))}
                  <polygon points={geoSvg.uncont} fill="#f97316" fillOpacity="0.18" stroke="#f97316" strokeWidth="1.6" strokeDasharray="5 3" />
                  <polygon points={geoSvg.cont} fill="#22c55e" fillOpacity="0.22" stroke="#22c55e" strokeWidth="1.8" />
                  <polygon points={geoSvg.spot} fill="#fbbf24" fillOpacity="0.14" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 3" />
                  {params.retardant_deployed && (
                    <polyline points={geoSvg.line} fill="none" stroke="#ec4899" strokeWidth="3.6" strokeLinecap="round" />
                  )}
                  <circle cx={geoSvg.origin[0]} cy={geoSvg.origin[1]} r="4" fill="#fbbf24" stroke="#090d14" strokeWidth="1.5" />
                </svg>

                <label className="text-field">
                  <span>{t.incidentNameLabel}</span>
                  <input
                    type="text"
                    value={incidentName}
                    maxLength={42}
                    onChange={(e) => setIncidentName(e.target.value)}
                  />
                </label>

                <div className="cap-compact-box">
                  <div className="drawer-card-head">
                    <strong>{`${t.capSeverity}: ${exportPkg.cap_alert.severity}`}</strong>
                    <span className="mono">{`${exportPkg.cap_alert.evacuation_radius_m.toFixed(0)} m`}</span>
                  </div>
                  <p>{exportPkg.cap_alert.headline}</p>
                </div>

                <div className="export-btn-grid">
                  <button
                    type="button"
                    className="btn-action btn-magenta"
                    data-testid="btn-download-geojson"
                    onClick={() =>
                      downloadJsonFile(
                        `${exportPkg.incident_name.toLowerCase()}.geojson`,
                        exportPkg.geojson,
                      )
                    }
                  >
                    <ExportIcon className="icon-xs" />
                    <span>{t.downloadGeoJson}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-action"
                    data-testid="btn-download-cap"
                    onClick={() =>
                      downloadJsonFile(
                        `${exportPkg.incident_name.toLowerCase()}.cap.json`,
                        exportPkg.cap_alert,
                      )
                    }
                  >
                    <ExportIcon className="icon-xs" />
                    <span>{t.downloadCap}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-action"
                    onClick={handleCopyGeoJson}
                  >
                    <CopyIcon className="icon-xs" />
                    <span>{copied ? t.copiedGeoJson : t.copyGeoJson}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-action btn-cyan"
                    data-testid="btn-print-ics209"
                    onClick={() => window.print()}
                  >
                    <PrinterIcon className="icon-xs" />
                    <span>{t.printIcs209}</span>
                  </button>
                </div>

                <div className="sha-compact">
                  <ShieldIcon className="icon-xs text-sage" />
                  <div>
                    <span>{t.shaParityLabel}</span>
                    <code className="mono" data-testid="export-sha256">
                      {exportPkg.sha256_digest}
                    </code>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      <Ics209PrintReport
        incidentName={incidentName}
        params={params}
        sim={sim}
        dispatch={dispatch}
        uncertainty={uncertainty}
        exportPkg={exportPkg}
        t={t}
      />
    </>
  );
}
