import { useMemo, useState } from "react";
import { encodeReplayToken } from "../engine/deterministicReplayCodec";
import {
  buildForecastBundleTwin,
  probeSameOriginApiHealth,
  type ApiHealthSummary,
} from "../engine/apiClient";
import type {
  AtmosphereParams,
  AtmosphereResult,
  GridBalanceParams,
  GridBalanceResult,
  WakeArrayParams,
  WakeArrayResult,
} from "../engine/climatePhysics";
import type { CopyBundle } from "../data/i18n";
import { EnsembleSkillChart, GridDispatchChart, HollandCycloneChart } from "./ForecastCharts";

export type DrawerTabId = "ensemble" | "wake" | "dispatch" | "export";

export interface AnalyticsDrawerProps {
  open: boolean;
  activeTab: DrawerTabId;
  onSelectTab: (tab: DrawerTabId) => void;
  onClose: () => void;
  forecastDay: number;
  dispatchHour: number;
  selectedTurbineId: string | null;
  onSelectTurbine: (id: string) => void;
  onFocusOffshore: () => void;
  showWakeDiff: boolean;
  onToggleWakeDiff: () => void;
  atmosphereParams: AtmosphereParams;
  atmosphereResult: AtmosphereResult;
  wakeParams: WakeArrayParams;
  wakeResult: WakeArrayResult;
  onChangeWake: (next: WakeArrayParams) => void;
  gridParams: GridBalanceParams;
  gridResult: GridBalanceResult;
  onChangeGrid: (next: GridBalanceParams) => void;
  copy: CopyBundle;
}

function triggerDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function AnalyticsDrawer(props: AnalyticsDrawerProps) {
  const {
    open,
    activeTab,
    onSelectTab,
    onClose,
    forecastDay,
    dispatchHour,
    selectedTurbineId,
    onSelectTurbine,
    onFocusOffshore,
    showWakeDiff,
    onToggleWakeDiff,
    atmosphereParams,
    atmosphereResult,
    wakeParams,
    wakeResult,
    onChangeWake,
    gridParams,
    gridResult,
    onChangeGrid,
    copy,
  } = props;

  const [scenarioName, setScenarioName] = useState("HELIOS-NORTH-SEA-2026");
  const [originLat, setOriginLat] = useState(54.15);
  const [originLon, setOriginLon] = useState(2.85);
  const [copied, setCopied] = useState(false);
  const [replayCopied, setReplayCopied] = useState(false);
  const [replayDigest, setReplayDigest] = useState<string | null>(null);
  const [apiHealth, setApiHealth] = useState<ApiHealthSummary>({
    mode: "deterministic-twin",
    status: "ok",
    service: "helios-climate-grid-ts-twin",
    version: "4.0.0",
    parityVerified: true,
    latencyMs: 0.1,
  });

  const exportBundle = useMemo(
    () =>
      buildForecastBundleTwin(
        scenarioName,
        originLat,
        originLon,
        atmosphereParams,
        wakeParams,
        gridParams
      ),
    [scenarioName, originLat, originLon, atmosphereParams, wakeParams, gridParams]
  );

  const selectedTurbine = useMemo(
    () =>
      wakeResult.turbines.find((t) => t.turbineId === selectedTurbineId) ??
      wakeResult.turbines[0] ??
      null,
    [wakeResult.turbines, selectedTurbineId]
  );

  if (!open) return null;

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(exportBundle, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleCopyReplayLink = async () => {
    try {
      const encoded = await encodeReplayToken({
        appId: "helios-climate-grid",
        seed: 2026051,
        stepCount: 240,
        params: {
          lat: atmosphereParams.latitudeDeg,
          grad: atmosphereParams.pressureGradientHpaPer100km,
          rossbyM: atmosphereParams.rossbyWavenumber,
          jetU: atmosphereParams.jetBaseSpeedMs,
          cycloneHpa: atmosphereParams.cycloneCentralPressureHpa,
          members: atmosphereParams.ensembleMembers,
          windV0: wakeParams.freestreamWindMs,
          yawDeg: wakeParams.yawAngleDeg,
          yawOn: wakeParams.yawSteeringEnabled,
          hour: dispatchHour,
          day: forecastDay,
        },
        events: [
          { frame: 0, action: "ensemble.init", value: atmosphereParams.ensembleMembers },
          { frame: 120, action: "wake.yaw_steer", value: wakeParams.yawAngleDeg },
        ],
      });
      setReplayDigest(`${encoded.payload.prngCheck} / ${encoded.digestHex.slice(0, 16)}`);
      const url =
        typeof window !== "undefined"
          ? `${window.location.origin}${window.location.pathname}?replay=${encoded.token}`
          : `?replay=${encoded.token}`;
      await navigator.clipboard.writeText(url);
      setReplayCopied(true);
      setTimeout(() => setReplayCopied(false), 1800);
    } catch {
      setReplayCopied(false);
    }
  };

  const handleVerifyApi = async () => {
    const res = await probeSameOriginApiHealth(true);
    setApiHealth(res);
  };

  const handlePrintBrief = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  const hydroCap = gridParams.hydroCapacityGw ?? 0.0;

  return (
    <aside
      className="analytics-drawer"
      aria-label="Helios Analytical Inspector"
      data-testid="analytics-drawer"
    >
      <div className="drawer-top-bar">
        <div className="drawer-tabs-row" role="tablist" aria-label="Analytical Modules">
          {(["ensemble", "wake", "dispatch", "export"] as const).map((tabId) => (
            <button
              key={tabId}
              type="button"
              role="tab"
              aria-selected={activeTab === tabId}
              data-testid={`drawer-tab-${tabId}`}
              className={`drawer-tab-btn ${activeTab === tabId ? "drawer-tab-active" : ""}`}
              onClick={() => onSelectTab(tabId)}
            >
              {copy.drawerTabs[tabId]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="drawer-close-btn"
          onClick={onClose}
          aria-label={copy.actions.close}
          data-testid="drawer-close-btn"
        >
          x
        </button>
      </div>

      <div className="drawer-scroll-body">
        {activeTab === "ensemble" && (
          <div className="drawer-stack" data-testid="panel-ensemble">
            <EnsembleSkillChart
              atmosphere={atmosphereResult}
              activeDay={forecastDay}
              copy={copy}
            />

            <HollandCycloneChart atmosphere={atmosphereResult} copy={copy} />

            <div className="drawer-card">
              <div className="mini-kpi-grid">
                <div className="mini-kpi">
                  <span className="mini-kpi-label">{copy.kpi.coriolisParam}</span>
                  <strong className="mini-kpi-val">
                    {(atmosphereResult.coriolisFRadS * 1e4).toFixed(3)}e-4
                  </strong>
                </div>
                <div className="mini-kpi">
                  <span className="mini-kpi-label">{copy.kpi.rossbyPhase}</span>
                  <strong className="mini-kpi-val">
                    {atmosphereResult.rossbyPhaseSpeedMs.toFixed(1)} m/s
                  </strong>
                </div>
                <div className="mini-kpi">
                  <span className="mini-kpi-label">{copy.kpi.hollandPeak}</span>
                  <strong className="mini-kpi-val">
                    {atmosphereResult.hollandPeakWindMs.toFixed(1)} m/s
                  </strong>
                </div>
                <div className="mini-kpi">
                  <span className="mini-kpi-label">{copy.kpi.day5RmseDrop}</span>
                  <strong className="mini-kpi-val">
                    -{atmosphereResult.day5RmseReductionPct.toFixed(1)}%
                  </strong>
                </div>
              </div>
              <div className="regime-strip">
                <span className="pill-cyan">
                  {copy.status.regimes[atmosphereResult.synopticRegime]}
                </span>
                <span className="pill-coral">
                  {atmosphereResult.cycloneCategory.replace(/_/g, " ")}
                </span>
              </div>
            </div>
          </div>
        )}

        {activeTab === "wake" && (
          <div className="drawer-stack" data-testid="panel-wake">
            {/* 3-Strategy Active Yaw Comparator */}
            <div className="drawer-card">
              <div className="card-head">
                <h3 className="card-title">{copy.charts.strategyCompareTitle}</h3>
                <span className={wakeResult.betzCapped ? "pill-coral" : "pill-teal"}>
                  {wakeResult.betzCapped ? copy.status.betzEnforced : copy.status.betzNominal}
                </span>
              </div>
              <div className="strategy-grid">
                <div className="strategy-col">
                  <span className="strat-label">{copy.charts.stratBaseline}</span>
                  <strong className="strat-mw">{wakeResult.baselineAlignedPowerMw.toFixed(1)} MW</strong>
                  <span className="strat-delta">0.00%</span>
                </div>
                <div className="strategy-col strategy-col-highlight">
                  <span className="strat-label">{copy.charts.stratYaw}</span>
                  <strong className="strat-mw">{wakeResult.alignedYawSteeredPowerMw.toFixed(1)} MW</strong>
                  <span className="strat-delta strat-pos">
                    +{wakeResult.yawSteeringAepGainPct.toFixed(2)}%
                  </span>
                </div>
                <div className="strategy-col">
                  <span className="strat-label">{copy.charts.stratStaggered}</span>
                  <strong className="strat-mw">{wakeResult.staggeredYawSteeredPowerMw.toFixed(1)} MW</strong>
                  <span className="strat-delta strat-pos">
                    +
                    {(
                      ((wakeResult.staggeredYawSteeredPowerMw - wakeResult.baselineAlignedPowerMw) /
                        Math.max(1, wakeResult.baselineAlignedPowerMw)) *
                      100
                    ).toFixed(1)}
                    %
                  </span>
                </div>
              </div>
              <div className="drawer-action-row">
                <button
                  type="button"
                  className="mini-action-btn"
                  onClick={onFocusOffshore}
                >
                  {copy.camera.offshore}
                </button>
                <button
                  type="button"
                  className={`mini-action-btn ${showWakeDiff ? "mini-action-active" : ""}`}
                  onClick={onToggleWakeDiff}
                >
                  {copy.dock.wakeDiff}
                </button>
              </div>
            </div>

            {/* Interactive 4x5 Offshore Turbine Matrix (Click to highlight in 3D!) */}
            <div className="drawer-card">
              <div className="card-head">
                <h3 className="card-title">{copy.tables.turbineMatrixTitle}</h3>
                <span className="pill-cyan">Cp {wakeResult.effectiveCp.toFixed(3)}</span>
              </div>
              <div className="wtg-grid-matrix">
                {wakeResult.turbines.map((t) => {
                  const isSel = selectedTurbine?.turbineId === t.turbineId;
                  const ratio = Math.min(1, t.powerMw / Math.max(1, wakeParams.ratedPowerMw));
                  return (
                    <button
                      key={t.turbineId}
                      type="button"
                      className={`wtg-cell ${isSel ? "wtg-cell-selected" : ""}`}
                      onClick={() => {
                        onSelectTurbine(t.turbineId);
                        onFocusOffshore();
                      }}
                      title={`${t.turbineId}: ${t.powerMw.toFixed(2)} MW`}
                    >
                      <span className="wtg-cell-id">R{t.row + 1}C{t.col + 1}</span>
                      <strong className="wtg-cell-mw">{t.powerMw.toFixed(1)}</strong>
                      <span
                        className="wtg-cell-bar"
                        style={{ width: `${Math.round(ratio * 100)}%` }}
                      />
                    </button>
                  );
                })}
              </div>

              {selectedTurbine && (
                <div className="selected-wtg-box" data-testid="selected-turbine-readout">
                  <div className="selected-wtg-head">
                    <strong>{selectedTurbine.turbineId}</strong>
                    <span className="pill-teal">{selectedTurbine.powerMw.toFixed(2)} MW</span>
                  </div>
                  <div className="selected-wtg-stats">
                    <span>{copy.tables.yaw}: {selectedTurbine.yawDeg.toFixed(1)} deg</span>
                    <span>{copy.tables.inflow}: {selectedTurbine.inflowMs.toFixed(2)} m/s</span>
                    <span>{copy.tables.deficit}: -{selectedTurbine.wakeDeficitPct.toFixed(1)}%</span>
                    <span>{copy.tables.deflection}: {selectedTurbine.wakeDeflectionM.toFixed(0)} m</span>
                  </div>
                </div>
              )}
            </div>

            {/* Secondary Wake Aerodynamics Sliders */}
            <div className="drawer-card">
              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.streamwiseSpacing}</span>
                  <strong>{wakeParams.streamwiseSpacingD.toFixed(1)} D</strong>
                </label>
                <input
                  type="range"
                  min={3.5}
                  max={10.5}
                  step={0.1}
                  value={wakeParams.streamwiseSpacingD}
                  onChange={(e) =>
                    onChangeWake({ ...wakeParams, streamwiseSpacingD: Number(e.target.value) })
                  }
                />
              </div>
              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.wakeDecay}</span>
                  <strong>{wakeParams.wakeDecayK.toFixed(3)}</strong>
                </label>
                <input
                  type="range"
                  min={0.025}
                  max={0.10}
                  step={0.005}
                  value={wakeParams.wakeDecayK}
                  onChange={(e) =>
                    onChangeWake({ ...wakeParams, wakeDecayK: Number(e.target.value) })
                  }
                />
              </div>
              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.powerCoeff}</span>
                  <strong>{wakeParams.powerCoeffCp.toFixed(2)}</strong>
                </label>
                <input
                  type="range"
                  min={0.28}
                  max={0.72}
                  step={0.01}
                  value={wakeParams.powerCoeffCp}
                  onChange={(e) =>
                    onChangeWake({ ...wakeParams, powerCoeffCp: Number(e.target.value) })
                  }
                />
              </div>
              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.windDirection}</span>
                  <strong>{wakeParams.windDirectionDeg.toFixed(0)} deg</strong>
                </label>
                <input
                  type="range"
                  min={-35}
                  max={35}
                  step={1}
                  value={wakeParams.windDirectionDeg}
                  onChange={(e) =>
                    onChangeWake({ ...wakeParams, windDirectionDeg: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === "dispatch" && (
          <div className="drawer-stack" data-testid="panel-dispatch">
            <GridDispatchChart grid={gridResult} activeHour={dispatchHour} copy={copy} />

            <div className="drawer-card">
              <div className="mini-kpi-grid">
                <div className="mini-kpi">
                  <span className="mini-kpi-label">{copy.kpi.avoidedCo2}</span>
                  <strong className="mini-kpi-val">{gridResult.avoidedCo2Kt.toFixed(1)} kt</strong>
                </div>
                <div className="mini-kpi">
                  <span className="mini-kpi-label">{copy.kpi.bessBalance}</span>
                  <strong className="mini-kpi-val">
                    {gridResult.maxBessConservationErrorMwh.toFixed(4)} MWh
                  </strong>
                </div>
                <div className="mini-kpi">
                  <span className="mini-kpi-label">{copy.kpi.bessCycles}</span>
                  <strong className="mini-kpi-val">{gridResult.bessCycles.toFixed(2)} cyc</strong>
                </div>
                <div className="mini-kpi">
                  <span className="mini-kpi-label">{copy.kpi.freqMargin}</span>
                  <strong className="mini-kpi-val">
                    {gridResult.maxFrequencyDeviationMhz.toFixed(0)} mHz
                  </strong>
                </div>
              </div>
              <div className="regime-strip">
                <span className="pill-teal">{copy.status.bessPass}</span>
                <span className="pill-gold">
                  {copy.kpi.curtailmentRate} {gridResult.curtailmentRatePct.toFixed(1)}%
                </span>
              </div>
            </div>

            <div className="drawer-card">
              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.windCapacity}</span>
                  <strong>{gridParams.windCapacityGw.toFixed(1)} GW</strong>
                </label>
                <input
                  type="range"
                  min={1.0}
                  max={18.0}
                  step={0.2}
                  value={gridParams.windCapacityGw}
                  onChange={(e) =>
                    onChangeGrid({ ...gridParams, windCapacityGw: Number(e.target.value) })
                  }
                />
              </div>
              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.solarCapacity}</span>
                  <strong>{gridParams.solarCapacityGw.toFixed(1)} GW</strong>
                </label>
                <input
                  type="range"
                  min={0.0}
                  max={15.0}
                  step={0.2}
                  value={gridParams.solarCapacityGw}
                  onChange={(e) =>
                    onChangeGrid({ ...gridParams, solarCapacityGw: Number(e.target.value) })
                  }
                />
              </div>
              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.hydroCapacity}</span>
                  <strong>{hydroCap.toFixed(1)} GW</strong>
                </label>
                <input
                  type="range"
                  min={0.0}
                  max={5.0}
                  step={0.1}
                  value={hydroCap}
                  onChange={(e) =>
                    onChangeGrid({ ...gridParams, hydroCapacityGw: Number(e.target.value) })
                  }
                />
              </div>
              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.bessEnergy}</span>
                  <strong>{gridParams.bessEnergyGwh.toFixed(1)} GWh</strong>
                </label>
                <input
                  type="range"
                  min={2.0}
                  max={36.0}
                  step={0.5}
                  value={gridParams.bessEnergyGwh}
                  onChange={(e) =>
                    onChangeGrid({ ...gridParams, bessEnergyGwh: Number(e.target.value) })
                  }
                />
              </div>
              <div className="slider-group">
                <label className="slider-row">
                  <span>{copy.controls.cloudCover}</span>
                  <strong>{gridParams.cloudCoverPct.toFixed(0)}%</strong>
                </label>
                <input
                  type="range"
                  min={0}
                  max={95}
                  step={1}
                  value={gridParams.cloudCoverPct}
                  onChange={(e) =>
                    onChangeGrid({ ...gridParams, cloudCoverPct: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === "export" && (
          <div className="drawer-stack" data-testid="panel-export">
            <div className="drawer-card">
              <div className="card-head">
                <h3 className="card-title">{copy.controls.exportTitle}</h3>
                <span className={apiHealth.mode === "live-api" ? "pill-teal" : "pill-cyan"}>
                  {apiHealth.mode === "live-api"
                    ? copy.actions.liveApiMode
                    : copy.actions.localTwinMode}
                </span>
              </div>

              <div className="export-field-row">
                <label htmlFor="helios-scenario-input">{copy.controls.scenarioName}</label>
                <input
                  id="helios-scenario-input"
                  type="text"
                  className="text-input"
                  value={scenarioName}
                  onChange={(e) => setScenarioName(e.target.value || "HELIOS-NORTH-SEA-2026")}
                />
              </div>

              <div className="export-coords-grid">
                <div>
                  <label htmlFor="helios-lat-input">{copy.controls.originLat}</label>
                  <input
                    id="helios-lat-input"
                    type="number"
                    step={0.05}
                    className="text-input"
                    value={originLat}
                    onChange={(e) => setOriginLat(Number(e.target.value) || 54.15)}
                  />
                </div>
                <div>
                  <label htmlFor="helios-lon-input">{copy.controls.originLon}</label>
                  <input
                    id="helios-lon-input"
                    type="number"
                    step={0.05}
                    className="text-input"
                    value={originLon}
                    onChange={(e) => setOriginLon(Number(e.target.value) || 2.85)}
                  />
                </div>
              </div>

              <div className="parity-digest-box">
                <span>SHA-256 Parity (TS = FastAPI):</span>
                <code>{exportBundle.summary.sha256ParityDigest.slice(0, 24)}...</code>
              </div>

              <div className="export-btn-grid">
                <button
                  type="button"
                  className="primary-btn"
                  data-testid="btn-export-geojson"
                  onClick={() =>
                    triggerDownload(
                      `${scenarioName.toLowerCase()}.geojson`,
                      JSON.stringify(exportBundle.geojson, null, 2)
                    )
                  }
                >
                  {copy.actions.downloadGeojson}
                </button>
                <button
                  type="button"
                  className="primary-btn"
                  data-testid="btn-export-netcdf"
                  onClick={() =>
                    triggerDownload(
                      `${scenarioName.toLowerCase()}-cf110.json`,
                      JSON.stringify(exportBundle.netcdfMetadata, null, 2)
                    )
                  }
                >
                  {copy.actions.downloadNetcdf}
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={handlePrintBrief}
                  data-testid="btn-print-brief"
                >
                  {copy.actions.printBrief}
                </button>
                <button type="button" className="secondary-btn" onClick={handleCopyJson}>
                  {copied ? copy.actions.copied : copy.actions.copyJson}
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  data-testid="btn-copy-replay"
                  onClick={handleCopyReplayLink}
                >
                  {replayCopied ? copy.actions.replayCopied : copy.actions.copyReplayUrl}
                </button>
              </div>
              {replayDigest && (
                <div className="parity-digest-box" data-testid="replay-digest-readout">
                  <span>SplitMix32 / SHA-256:</span>
                  <code>{replayDigest}...</code>
                </div>
              )}

              <button
                type="button"
                className="verify-api-btn"
                onClick={handleVerifyApi}
                data-testid="btn-verify-api"
              >
                {copy.actions.syncBackend} ({apiHealth.version} · {apiHealth.latencyMs.toFixed(1)} ms)
              </button>
            </div>

            <div className="drawer-card">
              <h4 className="card-title">{copy.tables.netcdfHeaderTitle}</h4>
              <pre className="json-preview">
                {JSON.stringify(exportBundle.netcdfMetadata, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </div>

      {/* Branded A4 Print-Only Institutional Dispatch Brief (Visible strictly under @media print) */}
      <section className="print-a4-brief" aria-hidden="true">
        <h1>HELIOS CLIMATE GRID v4.0 — Institutional Synoptic & Offshore Dispatch Brief</h1>
        <p>
          Scenario: {exportBundle.scenarioName} | Generated: {exportBundle.generatedAtUtc} | SHA-256:{" "}
          {exportBundle.summary.sha256ParityDigest}
        </p>
        <table>
          <tbody>
            <tr>
              <td>Geostrophic Jet Core</td>
              <td>{atmosphereResult.geostrophicWindMs.toFixed(2)} m/s ({atmosphereResult.synopticRegime})</td>
            </tr>
            <tr>
              <td>AI 10-Day Skill Horizon (ACC &gt;= 0.60)</td>
              <td>{atmosphereResult.aiSkillfulDays.toFixed(2)} d (+{atmosphereResult.skillHorizonGainDays.toFixed(2)} d vs NWP)</td>
            </tr>
            <tr>
              <td>Holland (1980) Cyclone Eyewall Vmax</td>
              <td>{atmosphereResult.hollandPeakWindMs.toFixed(2)} m/s (RMW {atmosphereResult.cycloneRmwKm.toFixed(1)} km, B={atmosphereResult.hollandB.toFixed(2)})</td>
            </tr>
            <tr>
              <td>North Sea 20-WTG Yaw-Steered Output</td>
              <td>{wakeResult.totalPowerMw.toFixed(2)} MW (+{wakeResult.yawSteeringAepGainPct.toFixed(2)}% AEP Gain, Betz Cp={wakeResult.effectiveCp.toFixed(4)})</td>
            </tr>
            <tr>
              <td>24h Clean Grid Penetration & BESS Conservation</td>
              <td>{gridResult.renewablePenetrationPct.toFixed(2)}% Clean | {gridResult.avoidedCo2Kt.toFixed(2)} kt CO2 avoided | Max Err {gridResult.maxBessConservationErrorMwh.toFixed(6)} MWh</td>
            </tr>
          </tbody>
        </table>
      </section>
    </aside>
  );
}
