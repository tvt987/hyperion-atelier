import { useMemo, useState } from "react";
import {
  PROVINCE_CONFIGS,
  buildFullXyzCsv,
  type AuvSwathResponse,
  type BeaconEvalResponse,
  type ExportBathymetryResponse,
  type MunkBenchmarkResponse,
  type OceanProvince,
  type ProvinceComparisonRow,
  type RayClass,
  type RayTraceResponse,
  type SoundSpeedResponse,
  type SpreadingMode,
} from "../engine/sonarAcoustics";
import type { DeployedBeaconState } from "../engine/abyssalSceneEngine";
import type { TranslationBundle } from "../i18n/translations";

export type WorkbenchTabId = "sofar" | "budget" | "provinces" | "export";

export interface AcousticsWorkbenchDrawerProps {
  activeTab: WorkbenchTabId;
  onSelectTab: (tab: WorkbenchTabId) => void;
  onClose: () => void;
  province: OceanProvince;
  onSelectProvince: (next: OceanProvince) => void;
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
  frequencyKhz: number;
  setFrequencyKhz: (val: number) => void;
  sourceLevelDb: number;
  setSourceLevelDb: (val: number) => void;
  targetStrengthDb: number;
  setTargetStrengthDb: (val: number) => void;
  seaState: number;
  setSeaState: (val: number) => void;
  directivityIndexDb: number;
  setDirectivityIndexDb: (val: number) => void;
  detectionThresholdDb: number;
  setDetectionThresholdDb: (val: number) => void;
  targetRangeM: number;
  setTargetRangeM: (val: number) => void;
  spreadingMode: SpreadingMode;
  setSpreadingMode: (val: SpreadingMode) => void;
  gridSize: number;
  setGridSize: (val: number) => void;
  extentM: number;
  setExtentM: (val: number) => void;
  overlapPct: number;
  setOverlapPct: (val: number) => void;
  batteryKwh: number;
  setBatteryKwh: (val: number) => void;
  ssp: SoundSpeedResponse;
  munk: MunkBenchmarkResponse;
  rayTrace: RayTraceResponse;
  auvResult: AuvSwathResponse;
  bundle: ExportBathymetryResponse;
  provinceRows: ProvinceComparisonRow[];
  beacon: DeployedBeaconState;
  beaconEval: BeaconEvalResponse;
  onTriggerShadowPreset: () => void;
  onOpenPrintReport: () => void;
  t: TranslationBundle;
}

const RAY_COLORS: Record<RayClass, string> = {
  SOFAR_DUCTED: "#22D3EE",
  SURFACE_DUCT: "#14B8A6",
  CONVERGENCE_ZONE: "#F59E0B",
  BOTTOM_BOUNCE: "#F43F5E",
};

function depthCellColor(depth: number, minD: number, maxD: number): string {
  const norm = Math.max(0, Math.min(1, (maxD - depth) / Math.max(1, maxD - minD)));
  if (norm < 0.28) return "#0B2948";
  if (norm < 0.50) return "#0E5A7A";
  if (norm < 0.72) return "#06B6D4";
  if (norm < 0.86) return "#14B8A6";
  if (norm < 0.94) return "#F59E0B";
  return "#F43F5E";
}

function triggerBlobDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export default function AcousticsWorkbenchDrawer({
  activeTab,
  onSelectTab,
  onClose,
  province,
  onSelectProvince,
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
  frequencyKhz,
  setFrequencyKhz,
  sourceLevelDb,
  setSourceLevelDb,
  targetStrengthDb,
  setTargetStrengthDb,
  seaState,
  setSeaState,
  directivityIndexDb,
  setDirectivityIndexDb,
  detectionThresholdDb,
  setDetectionThresholdDb,
  targetRangeM,
  setTargetRangeM,
  spreadingMode,
  setSpreadingMode,
  gridSize,
  setGridSize,
  extentM,
  setExtentM,
  overlapPct,
  setOverlapPct,
  batteryKwh,
  setBatteryKwh,
  ssp,
  munk,
  rayTrace,
  auvResult,
  bundle,
  provinceRows,
  beacon,
  beaconEval,
  onTriggerShadowPreset,
  onOpenPrintReport,
  t,
}: AcousticsWorkbenchDrawerProps) {
  const [showMunkOverlay, setShowMunkOverlay] = useState(true);
  const [copied, setCopied] = useState(false);

  const budget = auvResult.sonarBudget;
  const swath = auvResult.swathGeometry;

  const trackGeoJsonString = useMemo(() => {
    const metersPerDegLat = 111320.0;
    const metersPerDegLon = Math.max(
      1e-3,
      111320.0 * Math.cos((11.3733 * Math.PI) / 180.0)
    );
    const beaconLon = 142.5917 + (beacon.worldX * (1200 / 26)) / metersPerDegLon;
    const beaconLat = 11.3733 + (beacon.worldZ * (1200 / 26)) / metersPerDegLat;
    return JSON.stringify(
      {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {
              name: `EchoSonar-${bundle.sitePreset}-AUV-Track`,
              legs: bundle.surveyTrack.length / 2,
              crs: bundle.geotiffMetadata.crsEpsg,
            },
            geometry: {
              type: "LineString",
              coordinates: bundle.surveyTrack.map((wp) => [
                wp.lonDeg,
                wp.latDeg,
                -wp.auvDepthM,
              ]),
            },
          },
          {
            type: "Feature",
            properties: {
              name: "Deployed-Acoustic-Beacon",
              verdict: beaconEval.verdict,
              targetRangeKm: beaconEval.targetRangeKm,
              targetDepthM: beaconEval.targetDepthM,
              signalExcessDb: beaconEval.signalExcessDb,
            },
            geometry: {
              type: "Point",
              coordinates: [
                Number(beaconLon.toFixed(6)),
                Number(beaconLat.toFixed(6)),
                -beaconEval.targetDepthM,
              ],
            },
          },
        ],
      },
      null,
      2
    );
  }, [bundle, beacon, beaconEval]);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(
          {
            sitePreset: bundle.sitePreset,
            geotiffMetadata: bundle.geotiffMetadata,
            stats: bundle.stats,
            beaconEval,
          },
          null,
          2
        )
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  // --- SVG Chart Coordinate Helpers ---
  // 1. SSP + Munk chart (340 x 210)
  const allSpeeds = [
    ...ssp.samples.map((s) => s.soundSpeedMs),
    ...(showMunkOverlay ? munk.samples.map((s) => s.munkSpeedMs) : []),
  ];
  const minC = Math.floor((Math.min(...allSpeeds) - 6) / 10) * 10;
  const maxC = Math.ceil((Math.max(...allSpeeds) + 6) / 10) * 10;
  const sspX = (c: number) => 46 + ((c - minC) / Math.max(10, maxC - minC)) * 276;
  const sspY = (z: number) => 18 + (z / 4000) * 164;
  const sspPath = ssp.samples
    .map((s, i) => `${i === 0 ? "M" : "L"}${sspX(s.soundSpeedMs).toFixed(1)},${sspY(s.depthM).toFixed(1)}`)
    .join(" ");
  const munkPath = munk.samples
    .map((s, i) => `${i === 0 ? "M" : "L"}${sspX(s.munkSpeedMs).toFixed(1)},${sspY(s.depthM).toFixed(1)}`)
    .join(" ");

  // 2. Ray Cross-Section SVG (340 x 190)
  const rayX = (rKm: number) => 42 + (rKm / Math.max(10, maxRangeKm)) * 284;
  const rayY = (z: number) => 16 + (z / 4000) * 146;

  // 3. SNR vs Range SVG (340 x 175)
  const curve = budget.snrCurve;
  const maxCurveR = curve[curve.length - 1]?.rangeM ?? 2000;
  const snrVals = curve.map((p) => p.snrDb);
  const minSnr = Math.min(-25, Math.floor((Math.min(...snrVals) - 5) / 10) * 10);
  const maxSnr = Math.max(45, Math.ceil((Math.max(...snrVals) + 5) / 10) * 10);
  const snrX = (r: number) => 44 + (r / Math.max(100, maxCurveR)) * 280;
  const snrY = (db: number) => 16 + ((maxSnr - db) / Math.max(20, maxSnr - minSnr)) * 132;
  const snrPath = curve
    .map((p, i) => `${i === 0 ? "M" : "L"}${snrX(p.rangeM).toFixed(1)},${snrY(p.snrDb).toFixed(1)}`)
    .join(" ");

  // 4. Thorp Freq Tradeoff SVG (340 x 165)
  const trade = budget.frequencyTradeoff;
  const maxAbs = Math.max(95, ...trade.map((p) => p.absorptionDbPerKm));
  const maxTradeR = Math.max(1000, ...trade.map((p) => p.maxDetectionRangeM));
  const fx = (f: number) => 42 + ((f - 12) / (400 - 12)) * 256;
  const fyAbs = (a: number) => 136 - (a / maxAbs) * 116;
  const fyRng = (r: number) => 136 - (r / maxTradeR) * 116;
  const absPath = trade
    .map((p, i) => `${i === 0 ? "M" : "L"}${fx(p.frequencyKhz).toFixed(1)},${fyAbs(p.absorptionDbPerKm).toFixed(1)}`)
    .join(" ");
  const rngPath = trade
    .map((p, i) => `${i === 0 ? "M" : "L"}${fx(p.frequencyKhz).toFixed(1)},${fyRng(p.maxDetectionRangeM).toFixed(1)}`)
    .join(" ");

  // 5. Cross-track 33-beam seabed profile SVG (340 x 150)
  const beams = swath.beams;
  const shallowest = Math.min(...beams.map((b) => b.seabedDepthM));
  const visAuvD = Math.min(swath.auvDepthM, shallowest - 160);
  const profMinD = visAuvD - 50;
  const profMaxD = Math.max(...beams.map((b) => b.seabedDepthM)) + 40;
  const maxAcross = Math.max(100, ...beams.map((b) => Math.abs(b.acrossTrackM)));
  const px = (acc: number) => 42 + ((acc + maxAcross) / (2 * maxAcross)) * 282;
  const py = (d: number) => 16 + ((d - profMinD) / Math.max(100, profMaxD - profMinD)) * 108;
  const seabedPath = beams
    .map((b, i) => `${i === 0 ? "M" : "L"}${px(b.acrossTrackM).toFixed(1)},${py(b.seabedDepthM).toFixed(1)}`)
    .join(" ");

  // 6. WGS84 Raster Map SVG (320 x 200)
  const nGrid = bundle.geotiffMetadata.width;
  const mapSpan = 172;
  const cellPx = mapSpan / nGrid;
  const halfExt = extentM * 0.5;
  const mapX = (xm: number) => 74 + ((xm + halfExt) / extentM) * mapSpan;
  const mapY = (ym: number) => 14 + ((halfExt - ym) / extentM) * mapSpan;
  const trackPoly = bundle.surveyTrack
    .map((wp) => `${mapX(wp.xM).toFixed(1)},${mapY(wp.yM).toFixed(1)}`)
    .join(" ");

  const tabs: Array<{ id: WorkbenchTabId; label: string }> = [
    { id: "sofar", label: t.drawer.tabSofar },
    { id: "budget", label: t.drawer.tabBudget },
    { id: "provinces", label: t.drawer.tabProvinces },
    { id: "export", label: t.drawer.tabExport },
  ];

  return (
    <aside
      className="workbench-drawer"
      aria-label="Ocean Acoustics Workbench"
      data-testid="workbench-drawer"
    >
      <div className="drawer-header">
        <div className="drawer-tab-bar" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              data-testid={`drawer-tab-${tab.id}`}
              className={`drawer-tab-btn ${activeTab === tab.id ? "active" : ""}`}
              onClick={() => onSelectTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="drawer-close-btn"
          onClick={onClose}
          aria-label={t.drawer.close}
          data-testid="btn-close-drawer"
        >
          X
        </button>
      </div>

      <div className="drawer-scroll-body">
        {activeTab === "sofar" && (
          <div className="drawer-section">
            <div className="drawer-title-row">
              <div>
                <h2 className="drawer-h2">{t.drawer.sofarTitle}</h2>
                <p className="drawer-sub">{t.drawer.sofarSubtitle}</p>
              </div>
            </div>

            <div className="drawer-action-row">
              <button
                type="button"
                className="chip-btn chip-cyan"
                data-testid="btn-snap-sofar"
                onClick={() => {
                  setSourceDepthM(Math.round(ssp.sofarAxisDepthM));
                  setFanHalfAngleDeg(12);
                }}
              >
                {t.drawer.snapSofar}
              </button>
              <button
                type="button"
                className="chip-btn chip-coral"
                data-testid="btn-trigger-shadow"
                onClick={onTriggerShadowPreset}
              >
                {t.drawer.triggerShadow}
              </button>
              <button
                type="button"
                className={`chip-btn ${showMunkOverlay ? "chip-amber" : ""}`}
                onClick={() => setShowMunkOverlay((v) => !v)}
              >
                Munk {showMunkOverlay ? "ON" : "OFF"}
              </button>
            </div>

            <div className="mini-kpi-grid-4">
              <div className="mini-kpi">
                <span className="mk-lbl">{t.drawer.kpiSofarAxis}</span>
                <strong className="mk-val mono accent-amber">{ssp.sofarAxisDepthM.toFixed(0)}m</strong>
              </div>
              <div className="mini-kpi">
                <span className="mk-lbl">{t.drawer.kpiMinSpeed}</span>
                <strong className="mk-val mono accent-cyan">{ssp.sofarMinSpeedMs.toFixed(1)}</strong>
              </div>
              <div className="mini-kpi">
                <span className="mk-lbl">{t.drawer.kpiTrapped}</span>
                <strong className="mk-val mono accent-teal">
                  {(rayTrace.sofarTrappedRatio * 100).toFixed(0)}%
                </strong>
              </div>
              <div className="mini-kpi">
                <span className="mk-lbl">{t.drawer.kpiSnellDrift}</span>
                <strong className="mk-val mono">
                  {rayTrace.maxSnellInvariantDrift.toExponential(1)}
                </strong>
              </div>
            </div>

            <div className="drawer-card">
              <div className="card-head-inline">
                <span className="card-lbl">{t.drawer.sspChartTitle}</span>
                <span className="mono badge-soft">
                  {t.drawer.munkRmsLabel}: {munk.rmsDeltaMs.toFixed(1)} m/s
                </span>
              </div>
              <svg viewBox="0 0 340 200" className="drawer-svg" role="img" aria-label={t.drawer.sspChartTitle}>
                <rect x="0" y="0" width="340" height="200" rx="6" fill="#040E1A" />
                {[0, 1000, 2000, 3000, 4000].map((d) => (
                  <g key={d}>
                    <line x1="46" y1={sspY(d)} x2="322" y2={sspY(d)} stroke="#122B40" strokeDasharray="2 3" />
                    <text x="41" y={sspY(d) + 3} textAnchor="end" fill="#7CA3BD" fontSize="9" fontFamily="monospace">
                      {d}
                    </text>
                  </g>
                ))}
                <line
                  x1="46"
                  y1={sspY(ssp.sofarAxisDepthM)}
                  x2="322"
                  y2={sspY(ssp.sofarAxisDepthM)}
                  stroke="#F59E0B"
                  strokeDasharray="4 3"
                  strokeWidth="1.2"
                />
                {showMunkOverlay && (
                  <path d={munkPath} fill="none" stroke="#C084FC" strokeWidth="1.7" strokeDasharray="5 3" />
                )}
                <path d={sspPath} fill="none" stroke="#22D3EE" strokeWidth="2.3" />
                <circle cx={sspX(ssp.sofarMinSpeedMs)} cy={sspY(ssp.sofarAxisDepthM)} r="3.8" fill="#F59E0B" />
                <text x="52" y="195" fill="#22D3EE" fontSize="9" fontFamily="monospace">
                  Mackenzie ({ssp.sofarMinSpeedMs.toFixed(1)} m/s)
                </text>
                {showMunkOverlay && (
                  <text x="322" y="195" textAnchor="end" fill="#C084FC" fontSize="9" fontFamily="monospace">
                    Munk 1974 (1500 @ 1300m)
                  </text>
                )}
              </svg>
            </div>

            <div className="drawer-card">
              <div className="card-head-inline">
                <span className="card-lbl">{t.drawer.rayChartTitle}</span>
                <span className={`mono badge-soft ${rayTrace.shadowZone.detected ? "badge-coral" : "badge-teal"}`}>
                  {rayTrace.shadowZone.detected
                    ? `${t.drawer.shadowDetected} ${(rayTrace.shadowZone.shadowFraction * 100).toFixed(0)}%`
                    : t.drawer.shadowClear}
                </span>
              </div>
              <svg viewBox="0 0 340 182" className="drawer-svg" role="img" aria-label={t.drawer.rayChartTitle}>
                <rect x="0" y="0" width="340" height="182" rx="6" fill="#040E1A" />
                {rayTrace.shadowZone.detected && (
                  <rect
                    x={rayX(rayTrace.shadowZone.startRangeKm)}
                    y={rayY(rayTrace.shadowZone.depthBandMinM)}
                    width={Math.max(8, rayX(rayTrace.shadowZone.endRangeKm) - rayX(rayTrace.shadowZone.startRangeKm))}
                    height={Math.max(12, rayY(rayTrace.shadowZone.depthBandMaxM) - rayY(rayTrace.shadowZone.depthBandMinM))}
                    fill="rgba(244, 63, 94, 0.22)"
                    stroke="#F43F5E"
                    strokeDasharray="3 2"
                  />
                )}
                {[0, 1000, 2000, 3000, 4000].map((d) => (
                  <g key={d}>
                    <line x1="42" y1={rayY(d)} x2="326" y2={rayY(d)} stroke="#122B40" strokeDasharray="2 3" />
                    <text x="37" y={rayY(d) + 3} textAnchor="end" fill="#7CA3BD" fontSize="8.5" fontFamily="monospace">
                      {d}
                    </text>
                  </g>
                ))}
                <line
                  x1="42"
                  y1={rayY(ssp.sofarAxisDepthM)}
                  x2="326"
                  y2={rayY(ssp.sofarAxisDepthM)}
                  stroke="#F59E0B"
                  strokeDasharray="4 3"
                  opacity="0.65"
                />
                {rayTrace.rays.map((ray, idx) => {
                  const dPath = ray.points
                    .map((pt, pIdx) => `${pIdx === 0 ? "M" : "L"}${rayX(pt.rangeKm).toFixed(1)},${rayY(pt.depthM).toFixed(1)}`)
                    .join(" ");
                  return (
                    <path
                      key={`${ray.launchAngleDeg}-${idx}`}
                      d={dPath}
                      fill="none"
                      stroke={RAY_COLORS[ray.rayClass]}
                      strokeWidth={Math.abs(ray.launchAngleDeg) < 1 ? "1.8" : "1.1"}
                      opacity="0.86"
                    />
                  );
                })}
                {/* Source emitter diamond */}
                <polygon
                  points={`42,${rayY(sourceDepthM) - 5} 47,${rayY(sourceDepthM)} 42,${rayY(sourceDepthM) + 5} 37,${rayY(sourceDepthM)}`}
                  fill="#F59E0B"
                />
                {/* Live Deployed Target Beacon dot */}
                <circle
                  cx={rayX(Math.min(maxRangeKm, beaconEval.targetRangeKm))}
                  cy={rayY(beaconEval.targetDepthM)}
                  r="4.5"
                  fill={beaconEval.verdict === "ACOUSTIC_SHADOW_ZONE" ? "#F43F5E" : "#2DD4BF"}
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
                <text x="184" y="176" textAnchor="middle" fill="#8FB3C8" fontSize="9" fontFamily="monospace">
                  0 - {maxRangeKm} km · Beacon ({beaconEval.targetRangeKm.toFixed(1)} km, {beaconEval.targetDepthM.toFixed(0)}m)
                </text>
              </svg>
            </div>

            <div className="drawer-sliders">
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.sourceDepth}</span>
                  <strong className="mono">{sourceDepthM} m</strong>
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
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.fanAngle}</span>
                  <strong className="mono">+/- {fanHalfAngleDeg} deg</strong>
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
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.maxRange}</span>
                  <strong className="mono">{maxRangeKm} km</strong>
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
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.surfaceTemp}</span>
                  <strong className="mono">{surfaceTempC.toFixed(1)} C</strong>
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
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.mixedLayer}</span>
                  <strong className="mono">{mixedLayerDepthM} m</strong>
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
        )}

        {activeTab === "budget" && (
          <div className="drawer-section">
            <div className="drawer-title-row">
              <div>
                <h2 className="drawer-h2">{t.drawer.budgetTitle}</h2>
                <p className="drawer-sub mono">{t.drawer.budgetSubtitle}</p>
              </div>
              <span className={`verdict-pill mono ${budget.detected ? "ok" : "alert"}`}>
                {budget.detected ? t.drawer.statusDetected : t.drawer.statusLost}
              </span>
            </div>

            <div className="equation-strip mono">
              <span>SL {sourceLevelDb}</span>
              <span>- 2TL {(2 * budget.transmissionLossDb).toFixed(1)}</span>
              <span>+ TS {targetStrengthDb}</span>
              <span>- N {budget.noiseMinusDiDb.toFixed(1)}</span>
              <strong className="accent-cyan">= {budget.snrDb.toFixed(1)} dB</strong>
            </div>

            <div className="mini-kpi-grid-4">
              <div className="mini-kpi">
                <span className="mk-lbl">{t.drawer.kpiThorp}</span>
                <strong className="mk-val mono accent-coral">{budget.absorptionDbPerKm.toFixed(1)}</strong>
              </div>
              <div className="mini-kpi">
                <span className="mk-lbl">{t.drawer.kpiMaxRange}</span>
                <strong className="mk-val mono accent-cyan">{budget.maxDetectionRangeM.toFixed(0)}m</strong>
              </div>
              <div className="mini-kpi">
                <span className="mk-lbl">{t.drawer.kpiSnr}</span>
                <strong className="mk-val mono accent-teal">{budget.snrDb.toFixed(1)}</strong>
              </div>
              <div className="mini-kpi">
                <span className="mk-lbl">{t.drawer.kpiSe}</span>
                <strong className={`mk-val mono ${budget.signalExcessDb >= 0 ? "accent-teal" : "accent-coral"}`}>
                  {budget.signalExcessDb >= 0 ? "+" : ""}
                  {budget.signalExcessDb.toFixed(1)}
                </strong>
              </div>
            </div>

            <div className="drawer-card">
              <div className="card-head-inline">
                <span className="card-lbl">{t.drawer.snrChartTitle}</span>
                <span className="mono badge-soft">DT {detectionThresholdDb} dB</span>
              </div>
              <svg viewBox="0 0 340 170" className="drawer-svg" role="img" aria-label={t.drawer.snrChartTitle}>
                <rect x="0" y="0" width="340" height="170" rx="6" fill="#040E1A" />
                {[0, 0.5, 1].map((g) => {
                  const db = maxSnr - g * (maxSnr - minSnr);
                  const y = snrY(db);
                  return (
                    <g key={g}>
                      <line x1="44" y1={y} x2="324" y2={y} stroke="#122B40" strokeDasharray="2 3" />
                      <text x="38" y={y + 3} textAnchor="end" fill="#7CA3BD" fontSize="9" fontFamily="monospace">
                        {db.toFixed(0)}
                      </text>
                    </g>
                  );
                })}
                <line
                  x1="44"
                  y1={snrY(detectionThresholdDb)}
                  x2="324"
                  y2={snrY(detectionThresholdDb)}
                  stroke="#F59E0B"
                  strokeDasharray="5 3"
                  strokeWidth="1.3"
                />
                <path d={snrPath} fill="none" stroke="#22D3EE" strokeWidth="2.3" />
                <circle
                  cx={snrX(Math.min(maxCurveR, budget.targetRangeM))}
                  cy={snrY(Math.max(minSnr, Math.min(maxSnr, budget.snrDb)))}
                  r="4.5"
                  fill={budget.detected ? "#14B8A6" : "#F43F5E"}
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
                <text x="184" y="164" textAnchor="middle" fill="#8FB3C8" fontSize="9" fontFamily="monospace">
                  0 - {maxCurveR.toFixed(0)} m · Rmax {budget.maxDetectionRangeM.toFixed(0)} m
                </text>
              </svg>
            </div>

            <div className="drawer-card">
              <div className="card-head-inline">
                <span className="card-lbl">{t.drawer.freqChartTitle}</span>
                <span className="mono badge-soft">{frequencyKhz} kHz</span>
              </div>
              <svg viewBox="0 0 340 160" className="drawer-svg" role="img" aria-label={t.drawer.freqChartTitle}>
                <rect x="0" y="0" width="340" height="160" rx="6" fill="#040E1A" />
                <line x1={fx(frequencyKhz)} y1="16" x2={fx(frequencyKhz)} y2="136" stroke="#F59E0B" strokeDasharray="3 2" />
                <path d={absPath} fill="none" stroke="#F43F5E" strokeWidth="2.2" />
                <path d={rngPath} fill="none" stroke="#14B8A6" strokeWidth="2.2" />
                <circle cx={fx(frequencyKhz)} cy={fyAbs(budget.absorptionDbPerKm)} r="4" fill="#F43F5E" />
                <circle cx={fx(frequencyKhz)} cy={fyRng(budget.maxDetectionRangeM)} r="4" fill="#14B8A6" />
                <text x="42" y="152" fill="#F43F5E" fontSize="9" fontFamily="monospace">
                  Alpha dB/km
                </text>
                <text x="298" y="152" textAnchor="end" fill="#14B8A6" fontSize="9" fontFamily="monospace">
                  Max Range (m)
                </text>
              </svg>
            </div>

            <div className="drawer-sliders">
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.rail.frequency}</span>
                  <strong className="mono">{frequencyKhz} kHz</strong>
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
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.sourceLevel}</span>
                  <strong className="mono">{sourceLevelDb} dB</strong>
                </div>
                <input
                  type="range"
                  min={195}
                  max={240}
                  step={1}
                  value={sourceLevelDb}
                  onChange={(e) => setSourceLevelDb(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.targetStrength}</span>
                  <strong className="mono">{targetStrengthDb} dB</strong>
                </div>
                <input
                  type="range"
                  min={-30}
                  max={15}
                  step={1}
                  value={targetStrengthDb}
                  onChange={(e) => setTargetStrengthDb(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.targetRange}</span>
                  <strong className="mono">{targetRangeM} m</strong>
                </div>
                <input
                  type="range"
                  min={60}
                  max={4500}
                  step={20}
                  value={targetRangeM}
                  onChange={(e) => setTargetRangeM(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.seaState}</span>
                  <strong className="mono">SS {seaState}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={1}
                  value={seaState}
                  onChange={(e) => setSeaState(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.directivity}</span>
                  <strong className="mono">{directivityIndexDb} dB</strong>
                </div>
                <input
                  type="range"
                  min={10}
                  max={35}
                  step={1}
                  value={directivityIndexDb}
                  onChange={(e) => setDirectivityIndexDb(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.threshold}</span>
                  <strong className="mono">{detectionThresholdDb} dB</strong>
                </div>
                <input
                  type="range"
                  min={6}
                  max={22}
                  step={1}
                  value={detectionThresholdDb}
                  onChange={(e) => setDetectionThresholdDb(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <span className="slider-lbl-top">{t.drawer.spreadingMode}</span>
                <select
                  className="dark-select"
                  value={spreadingMode}
                  onChange={(e) => setSpreadingMode(e.target.value as SpreadingMode)}
                >
                  <option value="SPHERICAL">{t.spreading.SPHERICAL}</option>
                  <option value="DUCTED">{t.spreading.DUCTED}</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {activeTab === "provinces" && (
          <div className="drawer-section">
            <div className="drawer-title-row">
              <div>
                <h2 className="drawer-h2">{t.drawer.provincesTitle}</h2>
                <p className="drawer-sub">{t.drawer.provincesSubtitle}</p>
              </div>
            </div>

            <div className="province-compare-list">
              {provinceRows.map((row) => {
                const isActive = row.province === province;
                const cfg = PROVINCE_CONFIGS[row.province];
                return (
                  <button
                    key={row.province}
                    type="button"
                    data-testid={`compare-prov-${row.province}`}
                    className={`province-compare-card ${isActive ? "active" : ""}`}
                    onClick={() => onSelectProvince(row.province)}
                  >
                    <div className="pc-top">
                      <strong>{t.provincesShort[row.province]}</strong>
                      <span className="mono pc-badge">
                        {isActive ? t.drawer.activeTag : t.drawer.applyBtn}
                      </span>
                    </div>
                    <div className="pc-metrics mono">
                      <span>{t.drawer.colAxis}: {row.sofarAxisDepthM.toFixed(0)}m</span>
                      <span>{t.drawer.colMinC}: {row.sofarMinSpeedMs.toFixed(1)}</span>
                      <span>{t.drawer.colTrapped}: {(row.sofarTrappedRatio * 100).toFixed(0)}%</span>
                      <span>{t.drawer.colMunkRms}: {row.munkRmsDeltaMs.toFixed(1)}</span>
                    </div>
                    <div className="pc-bar-track">
                      <div
                        className="pc-bar-fill"
                        style={{ width: `${Math.max(8, Math.round(row.sofarTrappedRatio * 100))}%` }}
                      />
                    </div>
                    <div className="pc-meta mono">
                      T0 {cfg.surfaceTempC.toFixed(1)}C · MLD {cfg.mixedLayerDepthM}m · {t.drawer.colShadow} {(row.shadowFraction * 100).toFixed(0)}%
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "export" && (
          <div className="drawer-section">
            <div className="drawer-title-row">
              <div>
                <h2 className="drawer-h2">{t.drawer.exportTitle}</h2>
                <p className="drawer-sub">{t.drawer.exportSubtitle}</p>
              </div>
            </div>

            <div className="drawer-card">
              <div className="card-head-inline">
                <span className="card-lbl">{t.drawer.crossTrackTitle}</span>
                <span className="mono badge-soft">W {swath.swathWidthM.toFixed(0)}m</span>
              </div>
              <svg viewBox="0 0 340 144" className="drawer-svg" role="img" aria-label={t.drawer.crossTrackTitle}>
                <rect x="0" y="0" width="340" height="144" rx="6" fill="#040E1A" />
                <polygon
                  points={`${px(0).toFixed(1)},${py(visAuvD).toFixed(1)} ${beams
                    .map((b) => `${px(b.acrossTrackM).toFixed(1)},${py(b.seabedDepthM).toFixed(1)}`)
                    .join(" ")}`}
                  fill="rgba(34, 211, 238, 0.16)"
                  stroke="rgba(34, 211, 238, 0.45)"
                />
                <path d={seabedPath} fill="none" stroke="#14B8A6" strokeWidth="2.2" />
                <polygon
                  points={`${px(0)},${py(visAuvD) - 5} ${px(0) + 5},${py(visAuvD) + 3} ${px(0) - 5},${py(visAuvD) + 3}`}
                  fill="#F59E0B"
                />
                <text x="170" y="138" textAnchor="middle" fill="#8FB3C8" fontSize="9" fontFamily="monospace">
                  -{maxAcross.toFixed(0)}m to +{maxAcross.toFixed(0)}m · Nadir {swath.nadirSeabedDepthM.toFixed(0)}m
                </text>
              </svg>
            </div>

            <div className="drawer-card">
              <div className="card-head-inline">
                <span className="card-lbl">{t.drawer.rasterTitle}</span>
                <span className="mono badge-soft">{bundle.stats.soundingCount} pts</span>
              </div>
              <svg viewBox="0 0 320 198" className="drawer-svg" role="img" aria-label={t.drawer.rasterTitle}>
                <rect x="0" y="0" width="320" height="198" rx="6" fill="#040E1A" />
                {bundle.elevationGridM.map((row, rIdx) =>
                  row.map((depth, cIdx) => (
                    <rect
                      key={`${rIdx}-${cIdx}`}
                      x={74 + cIdx * cellPx}
                      y={14 + rIdx * cellPx}
                      width={cellPx + 0.4}
                      height={cellPx + 0.4}
                      fill={depthCellColor(depth, bundle.stats.minDepthM, bundle.stats.maxDepthM)}
                    />
                  ))
                )}
                <polyline
                  points={trackPoly}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="1.8"
                  strokeDasharray="4 2"
                />
                <circle
                  cx={mapX(Math.max(-halfExt, Math.min(halfExt, beacon.worldX * (1200 / 26))))}
                  cy={mapY(Math.max(-halfExt, Math.min(halfExt, beacon.worldZ * (1200 / 26))))}
                  r="4.2"
                  fill="#2DD4BF"
                  stroke="#040E1A"
                  strokeWidth="1.4"
                />
              </svg>
            </div>

            <div className="drawer-sliders">
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.gridSize}</span>
                  <strong className="mono">{gridSize} x {gridSize}</strong>
                </div>
                <input
                  type="range"
                  min={12}
                  max={36}
                  step={4}
                  value={gridSize}
                  onChange={(e) => setGridSize(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.extent}</span>
                  <strong className="mono">{extentM} m</strong>
                </div>
                <input
                  type="range"
                  min={600}
                  max={2400}
                  step={200}
                  value={extentM}
                  onChange={(e) => setExtentM(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.overlap}</span>
                  <strong className="mono">{overlapPct}%</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={45}
                  step={5}
                  value={overlapPct}
                  onChange={(e) => setOverlapPct(Number(e.target.value))}
                />
              </label>
              <label className="slider-row">
                <div className="slider-head">
                  <span>{t.drawer.battery}</span>
                  <strong className="mono">{batteryKwh} kWh</strong>
                </div>
                <input
                  type="range"
                  min={24}
                  max={120}
                  step={4}
                  value={batteryKwh}
                  onChange={(e) => setBatteryKwh(Number(e.target.value))}
                />
              </label>
            </div>

            <div className="export-btn-grid">
              <button
                type="button"
                className="exp-btn primary"
                data-testid="btn-export-xyz"
                onClick={() =>
                  triggerBlobDownload(
                    `echo-sonar-${bundle.sitePreset.toLowerCase()}.xyz.csv`,
                    buildFullXyzCsv(bundle),
                    "text/csv"
                  )
                }
              >
                {t.drawer.btnXyz}
              </button>
              <button
                type="button"
                className="exp-btn secondary"
                data-testid="btn-export-geojson"
                onClick={() =>
                  triggerBlobDownload(
                    `echo-sonar-${bundle.sitePreset.toLowerCase()}-track.geojson`,
                    trackGeoJsonString,
                    "application/geo+json"
                  )
                }
              >
                {t.drawer.btnGeojson}
              </button>
              <button
                type="button"
                className="exp-btn ghost"
                onClick={() =>
                  triggerBlobDownload(
                    `echo-sonar-${bundle.sitePreset.toLowerCase()}-geotiff.json`,
                    JSON.stringify(bundle, null, 2),
                    "application/json"
                  )
                }
              >
                {t.drawer.btnGeotiff}
              </button>
              <button
                type="button"
                className="exp-btn amber"
                data-testid="btn-export-pdf"
                onClick={onOpenPrintReport}
              >
                {t.drawer.btnPdf}
              </button>
              <button type="button" className="exp-btn ghost" onClick={handleCopyJson}>
                {copied ? t.drawer.copied : t.drawer.btnCopy}
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
