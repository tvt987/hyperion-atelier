import { lazy, Suspense, useRef } from "react";
import type {
  AuvSwathResponse,
  SitePreset,
} from "../engine/sonarAcoustics";
import type { TranslationBundle } from "../i18n/translations";
import type { CameraPreset } from "./BathymetryCanvas3D";

const BathymetryCanvas3D = lazy(() => import("./BathymetryCanvas3D"));

interface Swath3DTabProps {
  sitePreset: SitePreset;
  setSitePreset: (val: SitePreset) => void;
  auvAltitudeM: number;
  setAuvAltitudeM: (val: number) => void;
  swathAngleDeg: number;
  setSwathAngleDeg: (val: number) => void;
  frequencyKhz: number;
  setFrequencyKhz: (val: number) => void;
  auvSpeedMs: number;
  setAuvSpeedMs: (val: number) => void;
  cameraPreset: CameraPreset;
  setCameraPreset: (val: CameraPreset) => void;
  cameraResetSignal: number;
  scanning: boolean;
  onToggleScanning: () => void;
  auvResult: AuvSwathResponse;
  t: TranslationBundle;
}

export default function Swath3DTab({
  sitePreset,
  setSitePreset,
  auvAltitudeM,
  setAuvAltitudeM,
  swathAngleDeg,
  setSwathAngleDeg,
  frequencyKhz,
  setFrequencyKhz,
  auvSpeedMs,
  setAuvSpeedMs,
  cameraPreset,
  setCameraPreset,
  cameraResetSignal,
  scanning,
  onToggleScanning,
  auvResult,
  t,
}: Swath3DTabProps) {
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);

  const { swathGeometry, sonarBudget } = auvResult;
  const beams = swathGeometry.beams;
  const shallowestSeabed = Math.min(...beams.map((b) => b.seabedDepthM));
  const visualAuvDepth = Math.min(swathGeometry.auvDepthM, shallowestSeabed - 160);
  const minDepth = visualAuvDepth - 60;
  const maxDepth = Math.max(...beams.map((b) => b.seabedDepthM)) + 45;
  const maxAcross = Math.max(
    100,
    ...beams.map((b) => Math.abs(b.acrossTrackM))
  );

  const mapX = (acrossM: number) => 56 + ((acrossM + maxAcross) / (2 * maxAcross)) * 468;
  const mapY = (depthM: number) =>
    22 + ((depthM - minDepth) / Math.max(120, maxDepth - minDepth)) * 150;

  const seabedPath = beams
    .map((b, i) => `${i === 0 ? "M" : "L"}${mapX(b.acrossTrackM).toFixed(1)},${mapY(b.seabedDepthM).toFixed(1)}`)
    .join(" ");

  const firstBeam = beams[0];
  const lastBeam = beams[beams.length - 1];
  const auvSvgX = mapX(0);
  const auvSvgY = mapY(visualAuvDepth);

  return (
    <section className="tab-grid-3d">
      <div className="panel viewport-panel">
        <div className="panel-head viewport-head">
          <div>
            <h2 className="panel-title">{t.tab1.viewportTitle}</h2>
            <p className="panel-sub">{t.tab1.viewportSubtitle}</p>
          </div>
          <div className="camera-toolbar" role="group" aria-label="Camera Presets">
            <span
              className="fps-telemetry-pill"
              data-testid="fps-telemetry-pill"
              aria-label={t.shortcuts.fpsLabel}
            >
              <span className="fps-dot" />
              <span ref={fpsPillRef}>60 FPS | 16.7 ms</span>
            </span>
            {(
              [
                ["TRENCH", t.cameras.trench],
                ["AUV_CHASE", t.cameras.auvChase],
                ["TOP_DOWN", t.cameras.topDown],
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                className={`cam-btn ${cameraPreset === preset ? "active" : ""}`}
                onClick={() => setCameraPreset(preset)}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className="cam-btn cam-btn-amber"
              onClick={onToggleScanning}
            >
              {scanning ? t.cameras.pause : t.cameras.resume}
            </button>
          </div>
        </div>

        <div className="viewport-stage">
          <Suspense
            fallback={
              <div className="canvas-loading">
                <span className="mono">INITIALIZING 3D BATHYMETRIC MESH...</span>
              </div>
            }
          >
            <BathymetryCanvas3D
              sitePreset={sitePreset}
              auvAltitudeM={auvAltitudeM}
              swathAngleDeg={swathAngleDeg}
              auvSpeedMs={auvSpeedMs}
              cameraPreset={cameraPreset}
              cameraResetSignal={cameraResetSignal}
              scanning={scanning}
              fpsPillRef={fpsPillRef}
              t={t}
            />
          </Suspense>
          <div className="viewport-hud-overlay">
            <span className="hud-chip">
              ALT <strong className="mono">{auvAltitudeM}m</strong>
            </span>
            <span className="hud-chip">
              SWATH <strong className="mono">{swathAngleDeg} deg</strong>
            </span>
            <span className="hud-chip">
              AUV DEPTH <strong className="mono">{swathGeometry.auvDepthM.toFixed(0)}m</strong>
            </span>
            <span className="hud-chip">
              THORP <strong className="mono">{sonarBudget.absorptionDbPerKm.toFixed(1)} dB/km</strong>
            </span>
          </div>
        </div>

        <div className="legend-row">
          <span className="legend-item">
            <span className="swatch swatch-trench" />
            {t.tab1.legendTrench}
          </span>
          <span className="legend-item">
            <span className="swatch swatch-ridge" />
            {t.tab1.legendSeamount}
          </span>
          <span className="legend-item">
            <span className="swatch swatch-cyan" />
            {t.tab1.legendSwath}
          </span>
          <span className="legend-item">
            <span className="swatch swatch-amber" />
            {t.tab1.legendSofar}
          </span>
        </div>

        <div className="kpi-grid-4">
          <div className="kpi-card">
            <span className="kpi-label">{t.tab1.kpiSwathWidth}</span>
            <span className="kpi-value mono accent-cyan">
              {swathGeometry.swathWidthM.toFixed(1)} m
            </span>
            <span className="kpi-meta mono">
              {swathGeometry.swathToAltitudeRatio.toFixed(2)}x H
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">{t.tab1.kpiResolution}</span>
            <span className="kpi-value mono accent-teal">
              {swathGeometry.nadirFootprintAcrossM.toFixed(2)} /{" "}
              {swathGeometry.outerFootprintAcrossM.toFixed(2)} m
            </span>
            <span className="kpi-meta mono">
              GRAZING {swathGeometry.outerGrazingAngleDeg.toFixed(0)} deg
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">{t.tab1.kpiPingRate}</span>
            <span className="kpi-value mono accent-amber">
              {swathGeometry.maxPingRateHz.toFixed(2)} Hz
            </span>
            <span className="kpi-meta mono">
              SPACING {swathGeometry.alongTrackPingSpacingM.toFixed(2)} m
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">{t.tab1.kpiCoverageRate}</span>
            <span className="kpi-value mono">
              {swathGeometry.areaCoverageRateKm2Hr.toFixed(2)} km2/h
            </span>
            <span className="kpi-meta mono">
              ENDURANCE {swathGeometry.enduranceHours.toFixed(1)} h
            </span>
          </div>
        </div>
      </div>

      <div className="side-column">
        <div className="panel controls-panel">
          <h3 className="panel-title">{t.tab1.controlsTitle}</h3>

          <label className="control-field">
            <span className="control-label">{t.tab1.siteLabel}</span>
            <select
              className="select-input"
              value={sitePreset}
              onChange={(e) => setSitePreset(e.target.value as SitePreset)}
            >
              <option value="MARIANA_HYDROTHERMAL">{t.sites.MARIANA_HYDROTHERMAL}</option>
              <option value="MID_ATLANTIC_RIDGE">{t.sites.MID_ATLANTIC_RIDGE}</option>
              <option value="SUBMARINE_CANYON">{t.sites.SUBMARINE_CANYON}</option>
            </select>
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab1.altitudeLabel}</span>
              <span className="control-val mono">{auvAltitudeM} m</span>
            </div>
            <input
              type="range"
              min={40}
              max={300}
              step={5}
              value={auvAltitudeM}
              onChange={(e) => setAuvAltitudeM(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab1.swathAngleLabel}</span>
              <span className="control-val mono">{swathAngleDeg} deg</span>
            </div>
            <input
              type="range"
              min={60}
              max={150}
              step={2}
              value={swathAngleDeg}
              onChange={(e) => setSwathAngleDeg(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab1.frequencyLabel}</span>
              <span className="control-val mono">{frequencyKhz} kHz</span>
            </div>
            <input
              type="range"
              min={12}
              max={400}
              step={4}
              value={frequencyKhz}
              onChange={(e) => setFrequencyKhz(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab1.auvSpeedLabel}</span>
              <span className="control-val mono">{auvSpeedMs.toFixed(1)} m/s</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={4.0}
              step={0.1}
              value={auvSpeedMs}
              onChange={(e) => setAuvSpeedMs(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="panel chart-panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">{t.tab1.profileTitle}</h3>
              <p className="panel-sub">{t.tab1.profileSubtitle}</p>
            </div>
          </div>

          <svg
            viewBox="0 0 560 210"
            className="chart-svg"
            role="img"
            aria-label={t.tab1.profileTitle}
          >
            <rect x="0" y="0" width="560" height="210" rx="8" fill="#06121C" />
            {[0, 0.25, 0.5, 0.75, 1].map((g) => {
              const y = 26 + g * 144;
              const d = minDepth + g * (maxDepth - minDepth);
              return (
                <g key={g}>
                  <line
                    x1="56"
                    y1={y}
                    x2="524"
                    y2={y}
                    stroke="#132D42"
                    strokeDasharray="3 4"
                  />
                  <text
                    x="50"
                    y={y + 4}
                    textAnchor="end"
                    fill="#6E94AD"
                    fontSize="10"
                    fontFamily="JetBrains Mono"
                  >
                    {d.toFixed(0)}m
                  </text>
                </g>
              );
            })}

            {/* Translucent sonar swath fan polygon */}
            <polygon
              points={`${auvSvgX.toFixed(1)},${auvSvgY.toFixed(1)} ${beams
                .map(
                  (b) =>
                    `${mapX(b.acrossTrackM).toFixed(1)},${mapY(b.seabedDepthM).toFixed(1)}`
                )
                .join(" ")}`}
              fill="rgba(6, 182, 212, 0.14)"
              stroke="rgba(6, 182, 212, 0.45)"
              strokeWidth="1"
            />

            {/* Outer & nadir ray guides */}
            <line
              x1={auvSvgX}
              y1={auvSvgY}
              x2={mapX(firstBeam.acrossTrackM)}
              y2={mapY(firstBeam.seabedDepthM)}
              stroke="#06B6D4"
              strokeDasharray="4 3"
              strokeWidth="1.2"
            />
            <line
              x1={auvSvgX}
              y1={auvSvgY}
              x2={mapX(lastBeam.acrossTrackM)}
              y2={mapY(lastBeam.seabedDepthM)}
              stroke="#06B6D4"
              strokeDasharray="4 3"
              strokeWidth="1.2"
            />
            <line
              x1={auvSvgX}
              y1={auvSvgY}
              x2={auvSvgX}
              y2={mapY(swathGeometry.nadirSeabedDepthM)}
              stroke="#F59E0B"
              strokeDasharray="3 3"
              strokeWidth="1.2"
            />

            {/* Seafloor bathymetric curve */}
            <path d={seabedPath} fill="none" stroke="#14B8A6" strokeWidth="2.6" />

            {/* Sampled beam hit dots colored by SNR */}
            {beams
              .filter((_, i) => i % 2 === 0)
              .map((b) => (
                <circle
                  key={b.beamIndex}
                  cx={mapX(b.acrossTrackM)}
                  cy={mapY(b.seabedDepthM)}
                  r="2.6"
                  fill={b.beamSnrDb >= 12 ? "#06B6D4" : "#F43F5E"}
                />
              ))}

            {/* AUV marker */}
            <polygon
              points={`${auvSvgX},${auvSvgY - 6} ${auvSvgX + 7},${auvSvgY + 4} ${auvSvgX - 7},${auvSvgY + 4}`}
              fill="#F59E0B"
            />
            <text
              x={auvSvgX + 12}
              y={auvSvgY + 3}
              fill="#F59E0B"
              fontSize="10"
              fontFamily="JetBrains Mono"
            >
              AUV ({swathGeometry.auvDepthM.toFixed(0)}m)
            </text>

            {/* Across-track axis labels */}
            <text
              x="56"
              y="194"
              fill="#8FB3C8"
              fontSize="10"
              fontFamily="JetBrains Mono"
            >
              -{maxAcross.toFixed(0)}m ({t.tab1.outerTag})
            </text>
            <text
              x="290"
              y="194"
              textAnchor="middle"
              fill="#8FB3C8"
              fontSize="10"
              fontFamily="JetBrains Mono"
            >
              0m ({t.tab1.nadirTag})
            </text>
            <text
              x="524"
              y="194"
              textAnchor="end"
              fill="#8FB3C8"
              fontSize="10"
              fontFamily="JetBrains Mono"
            >
              +{maxAcross.toFixed(0)}m
            </text>
          </svg>
        </div>
      </div>
    </section>
  );
}
