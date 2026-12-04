import type { AtmosphereParams, AtmosphereResult } from "../engine/climatePhysics";
import type { CopyBundle } from "../data/i18n";
import { EnsembleSkillChart } from "./ForecastCharts";

interface AtmosphereControlsTabProps {
  params: AtmosphereParams;
  result: AtmosphereResult;
  onChange: (next: AtmosphereParams) => void;
  copy: CopyBundle;
}

export default function AtmosphereControlsTab({
  params,
  result,
  onChange,
  copy,
}: AtmosphereControlsTabProps) {
  const update = <K extends keyof AtmosphereParams>(key: K, value: AtmosphereParams[K]) => {
    onChange({ ...params, [key]: value });
  };

  return (
    <div className="atmo-right-stack">
      <EnsembleSkillChart atmosphere={result} copy={copy} />

      <div className="obs-card obs-card-compact">
        <div className="card-head-row">
          <h2 className="card-heading">{copy.controls.atmosphereTitle}</h2>
          <span className="pill-badge pill-coral">{result.cycloneCategory.replace(/_/g, " ")}</span>
        </div>

        <div className="slider-grid">
          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.latitude}</span>
              <strong>{params.latitudeDeg.toFixed(0)} deg</strong>
            </div>
            <input
              type="range"
              min={-70}
              max={70}
              step={1}
              value={params.latitudeDeg}
              onChange={(e) => update("latitudeDeg", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.pressureGradient}</span>
              <strong>{params.pressureGradientHpaPer100km.toFixed(1)}</strong>
            </div>
            <input
              type="range"
              min={0.5}
              max={5.5}
              step={0.1}
              value={params.pressureGradientHpaPer100km}
              onChange={(e) => update("pressureGradientHpaPer100km", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.rossbyWave}</span>
              <strong>m = {params.rossbyWavenumber}</strong>
            </div>
            <input
              type="range"
              min={2}
              max={8}
              step={1}
              value={params.rossbyWavenumber}
              onChange={(e) => update("rossbyWavenumber", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.cyclonePressure}</span>
              <strong>{params.cycloneCentralPressureHpa.toFixed(0)} hPa</strong>
            </div>
            <input
              type="range"
              min={885}
              max={1008}
              step={1}
              value={params.cycloneCentralPressureHpa}
              onChange={(e) => update("cycloneCentralPressureHpa", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.jetBaseSpeed}</span>
              <strong>{params.jetBaseSpeedMs.toFixed(0)} m/s</strong>
            </div>
            <input
              type="range"
              min={16}
              max={85}
              step={1}
              value={params.jetBaseSpeedMs}
              onChange={(e) => update("jetBaseSpeedMs", Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <div className="slider-meta">
              <span>{copy.controls.ensembleMembers}</span>
              <strong>{params.ensembleMembers}</strong>
            </div>
            <input
              type="range"
              min={10}
              max={160}
              step={5}
              value={params.ensembleMembers}
              onChange={(e) => update("ensembleMembers", Number(e.target.value))}
            />
          </label>
        </div>

        <div className="inline-stats-bar">
          <span>
            f = <strong>{(result.coriolisFRadS * 1e4).toFixed(3)}e-4 s-1</strong>
          </span>
          <span>
            c_p = <strong>{result.rossbyPhaseSpeedMs.toFixed(1)} m/s</strong>
          </span>
          <span>
            lambda = <strong>{result.rossbyWavelengthKm.toFixed(0)} km</strong>
          </span>
          <span>
            RMW = <strong>{result.cycloneRmwKm.toFixed(0)} km</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
