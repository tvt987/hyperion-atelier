import type { GridBalanceParams, GridBalanceResult } from "../engine/climatePhysics";
import type { CopyBundle } from "../data/i18n";
import { GridDispatchChart } from "./ForecastCharts";

interface DispatchGridTabProps {
  params: GridBalanceParams;
  result: GridBalanceResult;
  onChange: (next: GridBalanceParams) => void;
  copy: CopyBundle;
}

export default function DispatchGridTab({
  params,
  result,
  onChange,
  copy,
}: DispatchGridTabProps) {
  const update = <K extends keyof GridBalanceParams>(key: K, value: GridBalanceParams[K]) => {
    onChange({ ...params, [key]: value });
  };

  return (
    <div className="tab-grid-two">
      <div className="obs-card">
        <div className="card-head-row">
          <h2 className="card-heading">{copy.controls.dispatchTitle}</h2>
          <span className="pill-badge pill-teal">{copy.status.grades[result.gridStabilityGrade]}</span>
        </div>

        <div className="slider-grid">
          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.windCapacity}</span>
              <strong>{params.windCapacityGw.toFixed(1)} GW</strong>
            </div>
            <input
              type="range"
              min={1.0}
              max={18.0}
              step={0.2}
              value={params.windCapacityGw}
              onChange={(e) => update("windCapacityGw", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.solarCapacity}</span>
              <strong>{params.solarCapacityGw.toFixed(1)} GW</strong>
            </div>
            <input
              type="range"
              min={0.0}
              max={15.0}
              step={0.2}
              value={params.solarCapacityGw}
              onChange={(e) => update("solarCapacityGw", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.bessPower}</span>
              <strong>{params.bessPowerGw.toFixed(1)} GW</strong>
            </div>
            <input
              type="range"
              min={0.2}
              max={8.0}
              step={0.1}
              value={params.bessPowerGw}
              onChange={(e) => update("bessPowerGw", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.bessEnergy}</span>
              <strong>{params.bessEnergyGwh.toFixed(1)} GWh</strong>
            </div>
            <input
              type="range"
              min={1.0}
              max={36.0}
              step={0.5}
              value={params.bessEnergyGwh}
              onChange={(e) => update("bessEnergyGwh", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.peakDemand}</span>
              <strong>{params.peakDemandGw.toFixed(1)} GW</strong>
            </div>
            <input
              type="range"
              min={4.0}
              max={24.0}
              step={0.2}
              value={params.peakDemandGw}
              onChange={(e) => update("peakDemandGw", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.cloudCover}</span>
              <strong>{params.cloudCoverPct.toFixed(0)}%</strong>
            </div>
            <input
              type="range"
              min={0}
              max={95}
              step={1}
              value={params.cloudCoverPct}
              onChange={(e) => update("cloudCoverPct", Number(e.target.value))}
            />
          </label>

          <label className="slider-field slider-field-wide">
            <div className="slider-meta">
              <span>{copy.controls.applyWakeGain}</span>
              <strong>+{params.wakeSteeringBoostPct.toFixed(2)}%</strong>
            </div>
            <input
              type="range"
              min={0}
              max={45}
              step={0.25}
              value={params.wakeSteeringBoostPct}
              onChange={(e) => update("wakeSteeringBoostPct", Number(e.target.value))}
            />
          </label>
        </div>

        <div className="mini-kpi-grid">
          <div className="mini-kpi">
            <span>{copy.kpi.renewableShare}</span>
            <strong className="val-teal">{result.renewablePenetrationPct.toFixed(1)}%</strong>
            <small>Wind {result.totalWindGwh.toFixed(1)} + PV {result.totalSolarGwh.toFixed(1)} GWh</small>
          </div>
          <div className="mini-kpi">
            <span>{copy.kpi.curtailmentRate}</span>
            <strong className={result.curtailmentRatePct > 12 ? "val-coral" : "val-cyan"}>
              {result.curtailmentRatePct.toFixed(2)}%
            </strong>
            <small>{result.totalCurtailmentGwh.toFixed(2)} GWh curtailed</small>
          </div>
          <div className="mini-kpi">
            <span>{copy.kpi.avoidedCo2}</span>
            <strong className="val-gold">{result.avoidedCo2Kt.toFixed(1)} kt</strong>
            <small>Firming {result.totalResidualFirmingGwh.toFixed(1)} GWh</small>
          </div>
          <div className="mini-kpi">
            <span>{copy.kpi.freqMargin}</span>
            <strong className="val-teal">+/- {result.maxFrequencyDeviationMhz.toFixed(1)} mHz</strong>
            <small>BESS {result.bessCycles.toFixed(2)} cyc | End SoC {result.endSocPct.toFixed(0)}%</small>
          </div>
        </div>
      </div>

      <GridDispatchChart grid={result} copy={copy} />
    </div>
  );
}
