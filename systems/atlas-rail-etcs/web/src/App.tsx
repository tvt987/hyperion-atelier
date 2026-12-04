import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { SwissStationHeader } from './components/SwissStationHeader';
import {
  computeBrakingCurve,
  computeCorridorCapacity,
  computeTimetableRecovery,
  DEFAULT_CONFIG,
  exportRailMl,
  FLEET_CATALOG,
  GOTTHARD_STATIONS,
} from './engine/etcsEngine';
import type { AdhesionMode, CorridorSimulationConfig, Locale, TabId } from './engine/types';
import { TRANSLATIONS } from './i18n/translations';

const CorridorScene3D = lazy(() => import('./components/CorridorScene3D'));
const BrakingCurvePanel = lazy(() => import('./components/BrakingCurvePanel'));
const RegenGridPanel = lazy(() => import('./components/RegenGridPanel'));
const TimetableExportPanel = lazy(() => import('./components/TimetableExportPanel'));

const TAB_ORDER: readonly TabId[] = ['corridor', 'braking', 'regen', 'timetable'];

export function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [activeTab, setActiveTab] = useState<TabId>('corridor');
  const [config, setConfig] = useState<CorridorSimulationConfig>(DEFAULT_CONFIG);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [resetCameraToken, setResetCameraToken] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);

  const handleResetCamera = useCallback(() => {
    setResetCameraToken((n) => n + 1);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable))
      ) {
        return;
      }

      if (e.key === 'Escape') {
        setShowShortcuts(false);
        return;
      }
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        setActiveTab(TAB_ORDER[Number(e.key) - 1]);
        return;
      }
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        setIsPlaying((v) => !v);
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        handleResetCamera();
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        setLocale((prev) => (prev === 'en' ? 'vi' : 'en'));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetCamera]);

  const t = TRANSLATIONS[locale];

  const braking = useMemo(
    () =>
      computeBrakingCurve({
        trainId: config.trainId,
        cruiseSpeedKmh: config.cruiseSpeedKmh,
        targetSpeedKmh: config.targetSpeedKmh,
        gradePermille: config.gradePermille,
        adhesionMode: config.adhesionMode,
        serviceDecelMs2: config.serviceDecelMs2,
        emergencyDecelMs2: config.emergencyDecelMs2,
        blockLengthM: config.blockLengthM,
        etcsLevel: config.etcsLevel,
      }),
    [config],
  );

  const capacity = useMemo(
    () =>
      computeCorridorCapacity({
        trainId: config.trainId,
        cruiseSpeedKmh: config.cruiseSpeedKmh,
        gradePermille: config.gradePermille,
        adhesionMode: config.adhesionMode,
        serviceDecelMs2: config.serviceDecelMs2,
        blockLengthM: config.blockLengthM,
        dailyTrains: config.dailyTrains,
        stopsPerTrip: config.stopsPerTrip,
        corridorLengthKm: 180.0,
        gridReceptivity: config.gridReceptivity,
      }),
    [config],
  );

  const timetable = useMemo(
    () =>
      computeTimetableRecovery({
        trainId: config.trainId,
        cruiseSpeedKmh: config.cruiseSpeedKmh,
        gradePermille: config.gradePermille,
        serviceDecelMs2: config.serviceDecelMs2,
        blockLengthM: config.blockLengthM,
        scheduledHeadwayMin: config.scheduledHeadwayMin,
        disruptedTrainIndex: config.disruptedTrainIndex,
        disruptionStationIndex: config.disruptionStationIndex,
        primaryDelayMin: config.primaryDelayMin,
      }),
    [config],
  );

  const railMl = useMemo(
    () =>
      exportRailMl({
        trainId: config.trainId,
        cruiseSpeedKmh: config.cruiseSpeedKmh,
        gradePermille: config.gradePermille,
        adhesionMode: config.adhesionMode,
        serviceDecelMs2: config.serviceDecelMs2,
        emergencyDecelMs2: config.emergencyDecelMs2,
        blockLengthM: config.blockLengthM,
        etcsLevel: config.etcsLevel,
        primaryDelayMin: config.primaryDelayMin,
        disruptedTrainIndex: config.disruptedTrainIndex,
        disruptionStationIndex: config.disruptionStationIndex,
        dailyTrains: config.dailyTrains,
        gridReceptivity: config.gridReceptivity,
      }),
    [config],
  );

  const updateConfig = <K extends keyof CorridorSimulationConfig>(key: K, value: CorridorSimulationConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const activeThroughput = config.etcsLevel === 'L3' ? capacity.l3TrainsPerHour : capacity.l2TrainsPerHour;

  return (
    <>
      <SwissStationHeader
        t={t}
        locale={locale}
        onLocaleChange={setLocale}
        showShortcuts={showShortcuts}
        onToggleShortcuts={() => setShowShortcuts((v) => !v)}
      />

      <section className="kpi-strip" aria-label="Corridor KPI summary">
        <div className="kpi-strip-inner tabular">
          <div className="kpi-cell">
            <div className="kpi-label">{t.kpi.headwayThroughput}</div>
            <div className="kpi-value cobalt">
              {activeThroughput.toFixed(1)} {t.kpi.trainsPerHourUnit}
            </div>
            <div className="kpi-meta">
              {config.etcsLevel === 'L3'
                ? `${capacity.l3HeadwaySec.toFixed(0)} s headway`
                : `${capacity.l2HeadwaySec.toFixed(0)} s headway`}
            </div>
          </div>
          <div className="kpi-cell">
            <div className="kpi-label">{t.kpi.movingBlockBoost}</div>
            <div className="kpi-value emerald">+{capacity.throughputBoostPercent.toFixed(1)}%</div>
            <div className="kpi-meta">
              +{capacity.extraTrainsPerHour.toFixed(1)} {t.kpi.trainsPerHourUnit} {t.kpi.vsLevel2}
            </div>
          </div>
          <div className="kpi-cell">
            <div className="kpi-label">{t.kpi.serviceBrakingDist}</div>
            <div className="kpi-value">{braking.serviceBrakingDistanceM.toFixed(0)} m</div>
            <div className="kpi-meta">EBI: {braking.emergencyBrakingDistanceM.toFixed(0)} m</div>
          </div>
          <div className="kpi-cell">
            <div className="kpi-label">{t.kpi.dailyRegenMwh}</div>
            <div className="kpi-value emerald">
              {capacity.regenerativeBraking.dailyCorridorRecoveryMwh.toFixed(1)} MWh
            </div>
            <div className="kpi-meta">{capacity.regenerativeBraking.recoveredPerStopKwh.toFixed(0)} kWh / stop</div>
          </div>
          <div className="kpi-cell">
            <div className="kpi-label">{t.kpi.delayReduction}</div>
            <div className="kpi-value amber">-{timetable.delayReductionPercent.toFixed(1)}%</div>
            <div className="kpi-meta">SBB SLA: {timetable.punctualitySlaL3Percent.toFixed(0)}%</div>
          </div>
          <div className="kpi-cell">
            <div className="kpi-label">{t.kpi.catenaryVoltage}</div>
            <div className="kpi-value cobalt">{capacity.regenerativeBraking.catenaryVoltageKv.toFixed(2)} kV</div>
            <div className="kpi-meta">Peak: {capacity.regenerativeBraking.peakRegenPowerMw.toFixed(1)} MW</div>
          </div>
        </div>
      </section>

      <nav className="tab-rail" aria-label="Primary workspace tabs">
        <div className="tab-rail-inner" role="tablist">
          {(
            [
              ['corridor', t.tabs.corridor],
              ['braking', t.tabs.braking],
              ['regen', t.tabs.regen],
              ['timetable', t.tabs.timetable],
            ] as Array<[TabId, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              className={`tab-button ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>

      <main className="workspace-main">
        <aside className="panel-card" aria-label={t.controls.title}>
          <div className="panel-header">
            <h2 className="panel-title">{t.controls.title}</h2>
            <span className="status-chip chip-red">SBB / ERTMS</span>
          </div>
          <div className="panel-body controls-stack">
            <div className="control-group">
              <label className="control-label-row" htmlFor="train-select">
                <span>{t.controls.rollingStock}</span>
              </label>
              <select
                id="train-select"
                className="swiss-select"
                value={config.trainId}
                onChange={(e) => updateConfig('trainId', e.target.value)}
              >
                {FLEET_CATALOG.map((train) => (
                  <option key={train.id} value={train.id}>
                    {train.name} ({train.massTonnes} t)
                  </option>
                ))}
              </select>
            </div>

            <div className="control-group">
              <span className="control-label-row">{t.controls.signalingMode}</span>
              <div className="segmented-pair">
                <button
                  type="button"
                  className={`seg-btn ${config.etcsLevel === 'L3' ? 'active-emerald' : ''}`}
                  onClick={() => updateConfig('etcsLevel', 'L3')}
                >
                  {t.controls.level3Moving}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${config.etcsLevel === 'L2' ? 'active-cobalt' : ''}`}
                  onClick={() => updateConfig('etcsLevel', 'L2')}
                >
                  {t.controls.level2Fixed}
                </button>
              </div>
            </div>

            <div className="control-group">
              <div className="control-label-row">
                <label htmlFor="speed-slider">{t.controls.cruiseSpeed}</label>
                <span className="control-value tabular">{config.cruiseSpeedKmh.toFixed(0)} km/h</span>
              </div>
              <input
                id="speed-slider"
                type="range"
                className="swiss-range"
                min={140}
                max={350}
                step={5}
                value={config.cruiseSpeedKmh}
                onChange={(e) => updateConfig('cruiseSpeedKmh', Number(e.target.value))}
              />
            </div>

            <div className="control-group">
              <div className="control-label-row">
                <label htmlFor="grade-slider">{t.controls.gradient}</label>
                <span className="control-value tabular">
                  {config.gradePermille > 0 ? '+' : ''}
                  {config.gradePermille.toFixed(1)} ‰
                </span>
              </div>
              <input
                id="grade-slider"
                type="range"
                className="swiss-range"
                min={-25}
                max={25}
                step={0.5}
                value={config.gradePermille}
                onChange={(e) => updateConfig('gradePermille', Number(e.target.value))}
              />
            </div>

            <div className="control-group">
              <span className="control-label-row">{t.controls.adhesion}</span>
              <div className="segmented-triple">
                {(
                  [
                    ['dry', t.controls.adhesionDry],
                    ['wet', t.controls.adhesionWet],
                    ['frost', t.controls.adhesionFrost],
                  ] as Array<[AdhesionMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`seg-btn ${config.adhesionMode === mode ? 'active-cobalt' : ''}`}
                    onClick={() => updateConfig('adhesionMode', mode)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-group">
              <div className="control-label-row">
                <label htmlFor="service-decel-slider">{t.controls.serviceDecel}</label>
                <span className="control-value tabular">{config.serviceDecelMs2.toFixed(2)} m/s^2</span>
              </div>
              <input
                id="service-decel-slider"
                type="range"
                className="swiss-range"
                min={0.6}
                max={1.15}
                step={0.05}
                value={config.serviceDecelMs2}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setConfig((prev) => ({
                    ...prev,
                    serviceDecelMs2: val,
                    emergencyDecelMs2: Math.max(prev.emergencyDecelMs2, val + 0.15),
                  }));
                }}
              />
            </div>

            <div className="control-group">
              <div className="control-label-row">
                <label htmlFor="block-slider">{t.controls.fixedBlockLen}</label>
                <span className="control-value tabular">{config.blockLengthM.toFixed(0)} m</span>
              </div>
              <input
                id="block-slider"
                type="range"
                className="swiss-range"
                min={1000}
                max={3500}
                step={100}
                value={config.blockLengthM}
                onChange={(e) => updateConfig('blockLengthM', Number(e.target.value))}
              />
            </div>

            <div className="control-group">
              <div className="control-label-row">
                <label htmlFor="receptivity-slider">{t.controls.gridReceptivity}</label>
                <span className="control-value tabular">{(config.gridReceptivity * 100).toFixed(0)}%</span>
              </div>
              <input
                id="receptivity-slider"
                type="range"
                className="swiss-range"
                min={0.45}
                max={0.98}
                step={0.01}
                value={config.gridReceptivity}
                onChange={(e) => updateConfig('gridReceptivity', Number(e.target.value))}
              />
            </div>

            <div className="control-group">
              <div className="control-label-row">
                <label htmlFor="delay-slider">{t.controls.primaryDelay}</label>
                <span className="control-value tabular" style={{ color: '#DC2626' }}>
                  +{config.primaryDelayMin.toFixed(1)} min
                </span>
              </div>
              <input
                id="delay-slider"
                type="range"
                className="swiss-range"
                min={0}
                max={18}
                step={0.5}
                value={config.primaryDelayMin}
                onChange={(e) => updateConfig('primaryDelayMin', Number(e.target.value))}
              />
            </div>

            <div className="control-group">
              <label className="control-label-row" htmlFor="station-select">
                <span>{t.controls.disruptionStation}</span>
              </label>
              <select
                id="station-select"
                className="swiss-select"
                value={config.disruptionStationIndex}
                onChange={(e) => updateConfig('disruptionStationIndex', Number(e.target.value))}
              >
                {GOTTHARD_STATIONS.slice(0, 4).map((st, idx) => (
                  <option key={st.code} value={idx}>
                    {st.code} - {st.name} (km {st.kilometer})
                  </option>
                ))}
              </select>
            </div>

            <div className="control-group">
              <span className="control-label-row">{t.controls.regenPulse}</span>
              <div className="segmented-pair">
                <button
                  type="button"
                  className={`seg-btn ${config.regenPulseActive ? 'active-emerald' : ''}`}
                  onClick={() => updateConfig('regenPulseActive', true)}
                >
                  {t.controls.regenActive}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${!config.regenPulseActive ? 'active-amber' : ''}`}
                  onClick={() => updateConfig('regenPulseActive', false)}
                >
                  {t.controls.regenStandby}
                </button>
              </div>
            </div>

            <button type="button" className="reset-btn" onClick={() => setConfig(DEFAULT_CONFIG)}>
              {t.controls.resetDefaults}
            </button>
          </div>
        </aside>

        <div style={{ minWidth: 0 }}>
          <Suspense fallback={<div className="panel-card loading-box">Loading Swiss ETCS Corridor Telemetry...</div>}>
            {activeTab === 'corridor' && (
              <CorridorScene3D
                config={config}
                braking={braking}
                capacity={capacity}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying((v) => !v)}
                resetCameraToken={resetCameraToken}
                onResetCamera={handleResetCamera}
                t={t}
              />
            )}
            {activeTab === 'braking' && <BrakingCurvePanel braking={braking} t={t} />}
            {activeTab === 'regen' && <RegenGridPanel capacity={capacity} t={t} />}
            {activeTab === 'timetable' && <TimetableExportPanel timetable={timetable} railMl={railMl} t={t} />}
          </Suspense>
        </div>
      </main>

      <footer className="swiss-footer">
        <div className="swiss-footer-inner">
          <span>{t.footer.specNote}</span>
          <span>{t.footer.parityNote}</span>
        </div>
      </footer>

      {showShortcuts && (
        <aside className="shortcut-popover" role="dialog" aria-label={t.shortcuts.title}>
          <div className="shortcut-popover-head">
            <strong>{t.shortcuts.title}</strong>
            <button
              type="button"
              className="shortcut-close-btn"
              onClick={() => setShowShortcuts(false)}
              aria-label="Close"
            >
              ESC
            </button>
          </div>
          <ul className="shortcut-list">
            <li><kbd>1-4</kbd><span>{t.shortcuts.tabs}</span></li>
            <li><kbd>Space</kbd><span>{t.shortcuts.playPause}</span></li>
            <li><kbd>R</kbd><span>{t.shortcuts.resetCam}</span></li>
            <li><kbd>L</kbd><span>{t.shortcuts.toggleLang}</span></li>
            <li><kbd>?</kbd><span>{t.shortcuts.toggleHelp}</span></li>
          </ul>
          <div className="shortcut-foot">{t.shortcuts.closeHint}</div>
        </aside>
      )}
    </>
  );
}

export default App;
