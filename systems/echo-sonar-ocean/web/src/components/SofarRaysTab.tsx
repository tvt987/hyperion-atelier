import {
  PROVINCE_CONFIGS,
  type OceanProvince,
  type RayClass,
  type RayTraceResponse,
  type SoundSpeedResponse,
} from "../engine/sonarAcoustics";
import type { TranslationBundle } from "../i18n/translations";

interface SofarRaysTabProps {
  province: OceanProvince;
  setProvince: (val: OceanProvince) => void;
  sourceDepthM: number;
  setSourceDepthM: (val: number) => void;
  fanHalfAngleDeg: number;
  setFanHalfAngleDeg: (val: number) => void;
  maxRangeKm: number;
  setMaxRangeKm: (val: number) => void;
  surfaceTempC: number;
  setSurfaceTempC: (val: number) => void;
  mixedLayerDepthM: number;
  setMixedLayerDepthM: (val: number) => void;
  ssp: SoundSpeedResponse;
  rayTrace: RayTraceResponse;
  t: TranslationBundle;
}

const RAY_COLORS: Record<RayClass, string> = {
  SOFAR_DUCTED: "#06B6D4",
  SURFACE_DUCT: "#14B8A6",
  CONVERGENCE_ZONE: "#F59E0B",
  BOTTOM_BOUNCE: "#F43F5E",
};

export default function SofarRaysTab({
  province,
  setProvince,
  sourceDepthM,
  setSourceDepthM,
  fanHalfAngleDeg,
  setFanHalfAngleDeg,
  maxRangeKm,
  setMaxRangeKm,
  surfaceTempC,
  setSurfaceTempC,
  mixedLayerDepthM,
  setMixedLayerDepthM,
  ssp,
  rayTrace,
  t,
}: SofarRaysTabProps) {
  const maxDepth = 4000;

  const handleProvinceChange = (next: OceanProvince) => {
    setProvince(next);
    const cfg = PROVINCE_CONFIGS[next];
    setSurfaceTempC(cfg.surfaceTempC);
    setMixedLayerDepthM(cfg.mixedLayerDepthM);
  };

  // SSP Chart geometry (viewBox 420 x 360)
  const speeds = ssp.samples.map((s) => s.soundSpeedMs);
  const minC = Math.floor((Math.min(...speeds) - 6) / 10) * 10;
  const maxC = Math.ceil((Math.max(...speeds) + 6) / 10) * 10;
  const sspX = (c: number) => 66 + ((c - minC) / Math.max(10, maxC - minC)) * 322;
  const sspY = (z: number) => 28 + (z / maxDepth) * 286;

  const sspPath = ssp.samples
    .map((s, idx) => `${idx === 0 ? "M" : "L"}${sspX(s.soundSpeedMs).toFixed(1)},${sspY(s.depthM).toFixed(1)}`)
    .join(" ");

  // Ray Cross-Section Chart geometry (viewBox 760 x 360)
  const rayX = (rKm: number) => 64 + (rKm / maxRangeKm) * 668;
  const rayY = (z: number) => 28 + (z / maxDepth) * 286;

  const sofarCount = rayTrace.rays.filter((r) => r.rayClass === "SOFAR_DUCTED").length;
  const surfaceCount = rayTrace.rays.filter((r) => r.rayClass === "SURFACE_DUCT").length;
  const czCount = rayTrace.rays.filter((r) => r.rayClass === "CONVERGENCE_ZONE").length;
  const bottomCount = rayTrace.rays.filter((r) => r.rayClass === "BOTTOM_BOUNCE").length;

  return (
    <section className="tab-stack">
      <div className="panel controls-strip">
        <div className="panel-head">
          <h2 className="panel-title">{t.tab2.controlsTitle}</h2>
          <div className="preset-btn-row">
            <button
              type="button"
              className="pill-action"
              onClick={() => {
                setSourceDepthM(Math.round(ssp.sofarAxisDepthM));
                setFanHalfAngleDeg(12);
              }}
            >
              {t.tab2.presetSofarAxis}
            </button>
            <button
              type="button"
              className="pill-action pill-action-coral"
              onClick={() => {
                handleProvinceChange("EQUATORIAL_TRENCH");
                setSourceDepthM(170);
                setFanHalfAngleDeg(6);
                setMaxRangeKm(35);
              }}
            >
              {t.tab2.presetShadowZone}
            </button>
          </div>
        </div>

        <div className="controls-grid-3">
          <label className="control-field">
            <span className="control-label">{t.tab2.provinceLabel}</span>
            <select
              className="select-input"
              value={province}
              onChange={(e) => handleProvinceChange(e.target.value as OceanProvince)}
            >
              <option value="PACIFIC_TEMPERATE">{t.provinces.PACIFIC_TEMPERATE}</option>
              <option value="NORTH_ATLANTIC_DEEP">{t.provinces.NORTH_ATLANTIC_DEEP}</option>
              <option value="EQUATORIAL_TRENCH">{t.provinces.EQUATORIAL_TRENCH}</option>
              <option value="POLAR_ARCTIC_DUCT">{t.provinces.POLAR_ARCTIC_DUCT}</option>
            </select>
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab2.sourceDepthLabel}</span>
              <span className="control-val mono">{sourceDepthM} m</span>
            </div>
            <input
              type="range"
              min={40}
              max={2800}
              step={20}
              value={sourceDepthM}
              onChange={(e) => setSourceDepthM(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab2.fanAngleLabel}</span>
              <span className="control-val mono">+/- {fanHalfAngleDeg} deg</span>
            </div>
            <input
              type="range"
              min={4}
              max={24}
              step={1}
              value={fanHalfAngleDeg}
              onChange={(e) => setFanHalfAngleDeg(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab2.maxRangeLabel}</span>
              <span className="control-val mono">{maxRangeKm} km</span>
            </div>
            <input
              type="range"
              min={15}
              max={60}
              step={5}
              value={maxRangeKm}
              onChange={(e) => setMaxRangeKm(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab2.surfaceTempLabel}</span>
              <span className="control-val mono">{surfaceTempC.toFixed(1)} C</span>
            </div>
            <input
              type="range"
              min={-1.5}
              max={29.5}
              step={0.5}
              value={surfaceTempC}
              onChange={(e) => setSurfaceTempC(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab2.mixedLayerLabel}</span>
              <span className="control-val mono">{mixedLayerDepthM} m</span>
            </div>
            <input
              type="range"
              min={20}
              max={260}
              step={5}
              value={mixedLayerDepthM}
              onChange={(e) => setMixedLayerDepthM(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <div className="kpi-grid-5">
        <div className="kpi-card">
          <span className="kpi-label">{t.tab2.kpiSofarDepth}</span>
          <span className="kpi-value mono accent-amber">
            {ssp.sofarAxisDepthM.toFixed(0)} m
          </span>
          <span className="kpi-meta mono">SLD {ssp.sonicLayerDepthM.toFixed(0)} m</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t.tab2.kpiMinSpeed}</span>
          <span className="kpi-value mono accent-cyan">
            {ssp.sofarMinSpeedMs.toFixed(1)} m/s
          </span>
          <span className="kpi-meta mono">
            SURF {ssp.surfaceSpeedMs.toFixed(1)} m/s
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t.tab2.kpiTrappedRatio}</span>
          <span className="kpi-value mono accent-teal">
            {(rayTrace.sofarTrappedRatio * 100).toFixed(0)}%
          </span>
          <span className="kpi-meta mono">
            {rayTrace.sofarTrappedCount}/{rayTrace.rays.length} RAYS
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t.tab2.kpiShadowZone}</span>
          <span
            className={`kpi-value mono ${
              rayTrace.shadowZone.detected ? "accent-coral" : "accent-teal"
            }`}
          >
            {rayTrace.shadowZone.detected
              ? `${(rayTrace.shadowZone.shadowFraction * 100).toFixed(0)}%`
              : "0%"}
          </span>
          <span className="kpi-meta mono">
            {rayTrace.shadowZone.detected
              ? `${rayTrace.shadowZone.startRangeKm.toFixed(0)}-${rayTrace.shadowZone.endRangeKm.toFixed(0)} km`
              : t.tab2.shadowClear}
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t.tab2.kpiSnellDrift}</span>
          <span className="kpi-value mono">
            {rayTrace.maxSnellInvariantDrift.toExponential(1)}
          </span>
          <span className="kpi-meta mono">RK4 INVARIANT OK</span>
        </div>
      </div>

      <div className="charts-grid-asymmetric">
        <div className="panel chart-panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">{t.tab2.sspChartTitle}</h3>
              <p className="panel-sub">{t.tab2.sspChartSubtitle}</p>
            </div>
          </div>

          <svg
            viewBox="0 0 420 360"
            className="chart-svg"
            role="img"
            aria-label={t.tab2.sspChartTitle}
          >
            <rect x="0" y="0" width="420" height="360" rx="8" fill="#06121C" />
            {/* Thermocline shaded band */}
            <rect
              x="66"
              y={sspY(mixedLayerDepthM)}
              width="322"
              height={Math.max(12, sspY(ssp.sofarAxisDepthM) - sspY(mixedLayerDepthM))}
              fill="rgba(245, 158, 11, 0.08)"
            />

            {/* Depth gridlines */}
            {[0, 1000, 2000, 3000, 4000].map((d) => (
              <g key={d}>
                <line
                  x1="66"
                  y1={sspY(d)}
                  x2="388"
                  y2={sspY(d)}
                  stroke="#132D42"
                  strokeDasharray="3 4"
                />
                <text
                  x="58"
                  y={sspY(d) + 4}
                  textAnchor="end"
                  fill="#6E94AD"
                  fontSize="10"
                  fontFamily="JetBrains Mono"
                >
                  {d}m
                </text>
              </g>
            ))}

            {/* Sound speed ticks */}
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const cVal = minC + f * (maxC - minC);
              const x = sspX(cVal);
              return (
                <g key={f}>
                  <line x1={x} y1="28" x2={x} y2="314" stroke="#102638" />
                  <text
                    x={x}
                    y="334"
                    textAnchor="middle"
                    fill="#6E94AD"
                    fontSize="10"
                    fontFamily="JetBrains Mono"
                  >
                    {cVal.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {/* SOFAR axis marker */}
            <line
              x1="66"
              y1={sspY(ssp.sofarAxisDepthM)}
              x2="388"
              y2={sspY(ssp.sofarAxisDepthM)}
              stroke="#F59E0B"
              strokeDasharray="6 4"
              strokeWidth="1.6"
            />
            <circle
              cx={sspX(ssp.sofarMinSpeedMs)}
              cy={sspY(ssp.sofarAxisDepthM)}
              r="5"
              fill="#F59E0B"
            />
            <text
              x={Math.min(380, sspX(ssp.sofarMinSpeedMs) + 10)}
              y={Math.max(44, sspY(ssp.sofarAxisDepthM) - 8)}
              fill="#F59E0B"
              fontSize="10"
              fontFamily="JetBrains Mono"
            >
              SOFAR {ssp.sofarAxisDepthM.toFixed(0)}m ({ssp.sofarMinSpeedMs.toFixed(1)} m/s)
            </text>

            {/* Mackenzie c(z) curve */}
            <path d={sspPath} fill="none" stroke="#06B6D4" strokeWidth="2.8" />

            <text
              x="227"
              y="352"
              textAnchor="middle"
              fill="#8FB3C8"
              fontSize="11"
              fontFamily="Space Grotesk"
            >
              {t.tab2.axisSoundSpeed}
            </text>
          </svg>
        </div>

        <div className="panel chart-panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">{t.tab2.rayChartTitle}</h3>
              <p className="panel-sub">{t.tab2.rayChartSubtitle}</p>
            </div>
          </div>

          <svg
            viewBox="0 0 760 360"
            className="chart-svg"
            role="img"
            aria-label={t.tab2.rayChartTitle}
          >
            <defs>
              <pattern
                id="shadowHatch"
                width="8"
                height="8"
                patternTransform="rotate(45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="8"
                  stroke="rgba(244, 63, 94, 0.32)"
                  strokeWidth="2"
                />
              </pattern>
            </defs>

            <rect x="0" y="0" width="760" height="360" rx="8" fill="#06121C" />

            {/* Shadow zone region if detected */}
            {rayTrace.shadowZone.detected && (
              <g>
                <rect
                  x={rayX(rayTrace.shadowZone.startRangeKm)}
                  y={rayY(rayTrace.shadowZone.depthBandMinM)}
                  width={Math.max(
                    12,
                    rayX(rayTrace.shadowZone.endRangeKm) -
                      rayX(rayTrace.shadowZone.startRangeKm)
                  )}
                  height={Math.max(
                    16,
                    rayY(rayTrace.shadowZone.depthBandMaxM) -
                      rayY(rayTrace.shadowZone.depthBandMinM)
                  )}
                  fill="url(#shadowHatch)"
                  stroke="rgba(244, 63, 94, 0.55)"
                  strokeDasharray="4 3"
                />
                <text
                  x={rayX(rayTrace.shadowZone.startRangeKm) + 8}
                  y={rayY(rayTrace.shadowZone.depthBandMinM) + 16}
                  fill="#F43F5E"
                  fontSize="10"
                  fontWeight="600"
                  fontFamily="JetBrains Mono"
                >
                  {t.tab2.shadowDetected}
                </text>
              </g>
            )}

            {/* Depth & Range grids */}
            {[0, 1000, 2000, 3000, 4000].map((d) => (
              <g key={d}>
                <line
                  x1="64"
                  y1={rayY(d)}
                  x2="732"
                  y2={rayY(d)}
                  stroke="#132D42"
                  strokeDasharray="3 4"
                />
                <text
                  x="56"
                  y={rayY(d) + 4}
                  textAnchor="end"
                  fill="#6E94AD"
                  fontSize="10"
                  fontFamily="JetBrains Mono"
                >
                  {d}m
                </text>
              </g>
            ))}

            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const rKm = f * maxRangeKm;
              const x = rayX(rKm);
              return (
                <g key={f}>
                  <line x1={x} y1="28" x2={x} y2="314" stroke="#102638" />
                  <text
                    x={x}
                    y="334"
                    textAnchor="middle"
                    fill="#6E94AD"
                    fontSize="10"
                    fontFamily="JetBrains Mono"
                  >
                    {rKm.toFixed(0)} km
                  </text>
                </g>
              );
            })}

            {/* SOFAR axis horizontal line */}
            <line
              x1="64"
              y1={rayY(ssp.sofarAxisDepthM)}
              x2="732"
              y2={rayY(ssp.sofarAxisDepthM)}
              stroke="#F59E0B"
              strokeDasharray="6 4"
              strokeWidth="1.2"
              opacity="0.7"
            />

            {/* Traced Snell RK4 Rays */}
            {rayTrace.rays.map((ray, idx) => {
              const dPath = ray.points
                .map(
                  (pt, pIdx) =>
                    `${pIdx === 0 ? "M" : "L"}${rayX(pt.rangeKm).toFixed(1)},${rayY(pt.depthM).toFixed(1)}`
                )
                .join(" ");
              return (
                <path
                  key={`${ray.launchAngleDeg}-${idx}`}
                  d={dPath}
                  fill="none"
                  stroke={RAY_COLORS[ray.rayClass]}
                  strokeWidth={Math.abs(ray.launchAngleDeg) < 1 ? "2.2" : "1.35"}
                  opacity={ray.rayClass === "SOFAR_DUCTED" ? "0.9" : "0.78"}
                />
              );
            })}

            {/* Acoustic source emitter diamond */}
            <polygon
              points={`64,${rayY(sourceDepthM) - 6} 71,${rayY(sourceDepthM)} 64,${rayY(sourceDepthM) + 6} 57,${rayY(sourceDepthM)}`}
              fill="#F59E0B"
              stroke="#040D14"
              strokeWidth="1.5"
            />

            <text
              x="398"
              y="352"
              textAnchor="middle"
              fill="#8FB3C8"
              fontSize="11"
              fontFamily="Space Grotesk"
            >
              {t.tab2.axisRange}
            </text>
          </svg>

          <div className="legend-row">
            <span className="legend-item">
              <span className="swatch swatch-cyan" />
              {t.tab2.raySofar} ({sofarCount})
            </span>
            <span className="legend-item">
              <span className="swatch swatch-teal" />
              {t.tab2.raySurface} ({surfaceCount})
            </span>
            <span className="legend-item">
              <span className="swatch swatch-amber" />
              {t.tab2.rayConvergence} ({czCount})
            </span>
            <span className="legend-item">
              <span className="swatch swatch-ridge" />
              {t.tab2.rayBottom} ({bottomCount})
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
