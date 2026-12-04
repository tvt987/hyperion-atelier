import type { WakeArrayParams, WakeArrayResult } from "../engine/climatePhysics";
import type { CopyBundle } from "../data/i18n";

interface WakePhysicsTabProps {
  params: WakeArrayParams;
  result: WakeArrayResult;
  onChange: (next: WakeArrayParams) => void;
  onFocusOffshore3D: () => void;
  copy: CopyBundle;
}

export default function WakePhysicsTab({
  params,
  result,
  onChange,
  onFocusOffshore3D,
  copy,
}: WakePhysicsTabProps) {
  const update = <K extends keyof WakeArrayParams>(key: K, value: WakeArrayParams[K]) => {
    onChange({ ...params, [key]: value });
  };

  return (
    <div className="tab-grid-two">
      <div className="obs-card">
        <div className="card-head-row">
          <h2 className="card-heading">{copy.controls.wakeTitle}</h2>
          <button type="button" className="btn-secondary" onClick={onFocusOffshore3D}>
            {copy.camera.offshore} 3D
          </button>
        </div>

        <div className="toggle-pair-row">
          <div className="segmented-control" role="group" aria-label="Offshore Array Geometry">
            <button
              type="button"
              className={`seg-btn ${params.layout === "aligned" ? "seg-btn-active" : ""}`}
              onClick={() => update("layout", "aligned")}
            >
              {copy.controls.layoutAligned}
            </button>
            <button
              type="button"
              className={`seg-btn ${params.layout === "staggered" ? "seg-btn-active" : ""}`}
              onClick={() => update("layout", "staggered")}
            >
              {copy.controls.layoutStaggered}
            </button>
          </div>

          <button
            type="button"
            className={`toggle-pill ${params.yawSteeringEnabled ? "toggle-pill-on" : "toggle-pill-off"}`}
            onClick={() => update("yawSteeringEnabled", !params.yawSteeringEnabled)}
            aria-pressed={params.yawSteeringEnabled}
          >
            {params.yawSteeringEnabled ? copy.controls.yawSteeringOn : copy.controls.yawSteeringOff}
          </button>
        </div>

        <div className="slider-grid">
          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.freestreamWind}</span>
              <strong>{params.freestreamWindMs.toFixed(1)} m/s</strong>
            </div>
            <input
              type="range"
              min={3.5}
              max={24.0}
              step={0.1}
              value={params.freestreamWindMs}
              onChange={(e) => update("freestreamWindMs", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.yawAngle}</span>
              <strong>{params.yawAngleDeg.toFixed(1)} deg</strong>
            </div>
            <input
              type="range"
              min={0}
              max={28}
              step={0.5}
              value={params.yawAngleDeg}
              onChange={(e) => update("yawAngleDeg", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.streamwiseSpacing}</span>
              <strong>{params.streamwiseSpacingD.toFixed(1)} D</strong>
            </div>
            <input
              type="range"
              min={3.5}
              max={10.5}
              step={0.1}
              value={params.streamwiseSpacingD}
              onChange={(e) => update("streamwiseSpacingD", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.wakeDecay}</span>
              <strong>{params.wakeDecayK.toFixed(3)}</strong>
            </div>
            <input
              type="range"
              min={0.025}
              max={0.10}
              step={0.002}
              value={params.wakeDecayK}
              onChange={(e) => update("wakeDecayK", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.thrustCoeff}</span>
              <strong>{params.thrustCoeffCt.toFixed(2)}</strong>
            </div>
            <input
              type="range"
              min={0.3}
              max={0.92}
              step={0.01}
              value={params.thrustCoeffCt}
              onChange={(e) => update("thrustCoeffCt", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.powerCoeff}</span>
              <strong>{params.powerCoeffCp.toFixed(2)}</strong>
            </div>
            <input
              type="range"
              min={0.25}
              max={0.68}
              step={0.01}
              value={params.powerCoeffCp}
              onChange={(e) => update("powerCoeffCp", Number(e.target.value))}
            />
          </label>

          <label className="slider-field slider-field-wide">
            <div className="slider-meta">
              <span>{copy.controls.windDirection}</span>
              <strong>{params.windDirectionDeg.toFixed(0)} deg</strong>
            </div>
            <input
              type="range"
              min={-35}
              max={35}
              step={1}
              value={params.windDirectionDeg}
              onChange={(e) => update("windDirectionDeg", Number(e.target.value))}
            />
          </label>
        </div>

        <div className="mini-kpi-grid">
          <div className="mini-kpi">
            <span>{copy.kpi.arrayOutput}</span>
            <strong className="val-cyan">{result.totalPowerMw.toFixed(2)} MW</strong>
            <small>CF {result.capacityFactorPct.toFixed(1)}% / {result.installedCapacityMw} MW</small>
          </div>
          <div className="mini-kpi">
            <span>{copy.kpi.yawSteeringGain}</span>
            <strong className="val-teal">+{result.yawSteeringAepGainPct.toFixed(2)}%</strong>
            <small>Active vs Baseline: +{result.totalGainVsAlignedPct.toFixed(2)}%</small>
          </div>
          <div className="mini-kpi">
            <span>{copy.kpi.aepGain}</span>
            <strong className="val-gold">+{result.aepGainGwh.toFixed(1)} GWh/yr</strong>
            <small>Total AEP {result.annualEnergyGwh.toFixed(0)} GWh</small>
          </div>
          <div className="mini-kpi">
            <span>{copy.kpi.betzStatus}</span>
            <strong className={result.betzCapped ? "val-coral" : "val-teal"}>
              Cp {result.effectiveCp.toFixed(3)}
            </strong>
            <small>{result.betzCapped ? copy.status.betzEnforced : copy.status.betzNominal}</small>
          </div>
        </div>
      </div>

      <div className="obs-card">
        <div className="card-head-row">
          <h2 className="card-heading">{copy.tables.turbineMatrixTitle}</h2>
          <span className="pill-badge pill-cyan">
            {result.turbineCount} WTG | Loss {result.wakeLossPct.toFixed(1)}%
          </span>
        </div>

        <div className="table-scroll">
          <table className="telemetry-table">
            <thead>
              <tr>
                <th>{copy.tables.turbineId}</th>
                <th>{copy.tables.rowCol}</th>
                <th>{copy.tables.yaw}</th>
                <th>{copy.tables.inflow}</th>
                <th>{copy.tables.deficit}</th>
                <th>{copy.tables.power}</th>
                <th>{copy.tables.deflection}</th>
              </tr>
            </thead>
            <tbody>
              {result.turbines.map((t) => (
                <tr key={t.turbineId}>
                  <td className="mono-strong">{t.turbineId}</td>
                  <td>R{t.row + 1}-C{t.col + 1}</td>
                  <td className={t.yawDeg > 0 ? "val-cyan" : ""}>{t.yawDeg.toFixed(1)} deg</td>
                  <td>{t.inflowMs.toFixed(2)} m/s</td>
                  <td className={t.wakeDeficitPct > 15 ? "val-coral" : t.wakeDeficitPct > 6 ? "val-gold" : "val-teal"}>
                    -{t.wakeDeficitPct.toFixed(1)}%
                  </td>
                  <td className="mono-strong">{t.powerMw.toFixed(2)} MW</td>
                  <td>{t.wakeDeflectionM.toFixed(0)} m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
