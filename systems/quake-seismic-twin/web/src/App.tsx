import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  SCENARIO_PRESETS,
  computeBuildingIsolation,
  computeEarlyWarning,
  exportQuakeMLAndShakeMap,
  simulateRupture,
  type FaultType,
  type ScenarioPreset,
  type SeismicScenarioInput,
} from './engine/seismicPhysics';
import { TRANSLATIONS, type Locale } from './i18n/translations';

const Seismic3DViewport = lazy(() => import('./components/Seismic3DViewport'));
const SeismogramEewTab = lazy(() => import('./components/SeismogramEewTab'));
const BaseIsolationTab = lazy(() => import('./components/BaseIsolationTab'));
const QuakeMLExportTab = lazy(() => import('./components/QuakeMLExportTab'));

type TabKey = 'fault3d' | 'seismogram' | 'isolation' | 'quakeml';
const TAB_ORDER: readonly TabKey[] = ['fault3d', 'seismogram', 'isolation', 'quakeml'];

export function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [activeTab, setActiveTab] = useState<TabKey>('fault3d');
  const [activePresetId, setActivePresetId] = useState<ScenarioPreset['id']>('san_andreas');
  const [input, setInput] = useState<SeismicScenarioInput>(SCENARIO_PRESETS[0].input);
  const [paused, setPaused] = useState(false);
  const [resetCameraToken, setResetCameraToken] = useState(0);
  const [showShortcuts, setShowShortcuts] = useState(false);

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
        setPaused((v) => !v);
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

  const rupture = useMemo(() => simulateRupture(input), [input]);
  const eew = useMemo(
    () => computeEarlyWarning(input, rupture.momentMagnitude),
    [input, rupture.momentMagnitude]
  );
  const isolation = useMemo(
    () => computeBuildingIsolation(input, rupture.pgaG, rupture.momentMagnitude),
    [input, rupture.pgaG, rupture.momentMagnitude]
  );
  const exportBundle = useMemo(
    () => exportQuakeMLAndShakeMap(input, rupture, eew, isolation),
    [input, rupture, eew, isolation]
  );

  const handleSelectPreset = (preset: ScenarioPreset) => {
    setActivePresetId(preset.id);
    setInput({ ...preset.input });
  };

  const handleUpdateInput = (patch: Partial<SeismicScenarioInput>) => {
    setInput((prev) => ({ ...prev, ...patch }));
  };

  const faultTypes: FaultType[] = ['strike_slip', 'reverse', 'normal'];

  return (
    <div className="obs-shell">
      <header className="obs-header">
        <div className="obs-header-top">
          <div className="obs-brand">
            <div className="obs-logo-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M2 13h4l2-5 3 10 3-14 3 12 2-5 1.5 2H22"
                  stroke="#FFFFFF"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="obs-title-group">
              <div className="obs-title-row">
                <h1 className="obs-title">{t.appTitle}</h1>
                <span className="obs-badge">{t.badgeStandard}</span>
              </div>
              <p className="obs-subtitle">{t.appSubtitle}</p>
            </div>
          </div>

          <div className="obs-header-actions">
            <div className="obs-live-strip" aria-label="Live Seismic Telemetry">
              <span className="obs-live-dot" />
              <span>
                Mw {rupture.momentMagnitude.toFixed(2)} | PGA {rupture.pgaG.toFixed(3)}g | MMI{' '}
                {rupture.mmiRoman} | EEW {eew.netWarningLeadS.toFixed(1)}s
              </span>
            </div>

            <button
              type="button"
              className={`shortcut-trigger ${showShortcuts ? 'active' : ''}`}
              onClick={() => setShowShortcuts((v) => !v)}
              aria-expanded={showShortcuts}
              aria-label={t.shortcuts.title}
              title={`${t.shortcuts.title} (?)`}
            >
              <kbd>?</kbd>
              <span>{t.shortcuts.buttonLabel}</span>
            </button>

            <div className="obs-lang-toggle" role="group" aria-label="Language toggle">
              <button
                type="button"
                className={`obs-lang-btn ${locale === 'en' ? 'active' : ''}`}
                onClick={() => setLocale('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={`obs-lang-btn ${locale === 'vi' ? 'active' : ''}`}
                onClick={() => setLocale('vi')}
              >
                VI
              </button>
            </div>
          </div>
        </div>

        <div className="obs-subbar">
          <nav className="obs-tabs" aria-label="Observatory Modules">
            {(
              [
                ['fault3d', t.tabs.fault3d],
                ['seismogram', t.tabs.seismogram],
                ['isolation', t.tabs.isolation],
                ['quakeml', t.tabs.quakeml],
              ] as Array<[TabKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`obs-tab-btn ${activeTab === key ? 'active' : ''}`}
                onClick={() => setActiveTab(key)}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="obs-preset-row" aria-label={t.presetLabel}>
            <span className="obs-preset-label">{t.presetLabel}:</span>
            {SCENARIO_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`obs-preset-btn ${activePresetId === preset.id ? 'active' : ''}`}
                onClick={() => handleSelectPreset(preset)}
              >
                {t.presets[preset.id]}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Observatory Primary KPI Ribbon */}
      <section className="obs-kpi-grid" aria-label="Key Seismology Telemetry">
        <article className="obs-kpi-card" style={{ '--kpi-accent': '#D97706' } as React.CSSProperties}>
          <span className="obs-kpi-label">{t.kpis.momentMagnitude}</span>
          <span className="obs-kpi-value">Mw {rupture.momentMagnitude.toFixed(2)}</span>
          <span className="obs-kpi-meta">
            {t.kpis.ruptureDuration}: {rupture.ruptureDurationS.toFixed(1)}s
          </span>
        </article>

        <article className="obs-kpi-card" style={{ '--kpi-accent': '#E11D48' } as React.CSSProperties}>
          <span className="obs-kpi-label">{t.kpis.pga}</span>
          <span className="obs-kpi-value">{rupture.pgaG.toFixed(3)} g</span>
          <span className="obs-kpi-meta">
            {t.kpis.pgv}: {rupture.pgvCmS.toFixed(1)} cm/s
          </span>
        </article>

        <article className="obs-kpi-card" style={{ '--kpi-accent': '#D97706' } as React.CSSProperties}>
          <span className="obs-kpi-label">{t.kpis.mmiIntensity}</span>
          <span className="obs-kpi-value">
            MMI {rupture.mmiRoman} ({rupture.mmi.toFixed(1)})
          </span>
          <span className="obs-kpi-meta">
            {t.shakingLabels[rupture.shakingLabel] ?? rupture.shakingLabel} | x
            {rupture.siteAmplificationFactor.toFixed(2)}
          </span>
        </article>

        <article className="obs-kpi-card" style={{ '--kpi-accent': '#4F46E5' } as React.CSSProperties}>
          <span className="obs-kpi-label">{t.kpis.eewLead}</span>
          <span className="obs-kpi-value">{eew.netWarningLeadS.toFixed(1)} s</span>
          <span className="obs-kpi-meta">
            S-P: {eew.spIntervalS.toFixed(1)}s | {t.eew.alertTiers[eew.alertTier]}
          </span>
        </article>

        <article className="obs-kpi-card" style={{ '--kpi-accent': '#0F766E' } as React.CSSProperties}>
          <span className="obs-kpi-label">{t.kpis.driftReduction}</span>
          <span className="obs-kpi-value">-{isolation.driftReductionPct.toFixed(1)}%</span>
          <span className="obs-kpi-meta">
            {isolation.fixedPeakDriftPct.toFixed(2)}% -&gt; {isolation.isolatedPeakDriftPct.toFixed(2)}%
          </span>
        </article>
      </section>

      <main>
        {activeTab === 'fault3d' && (
          <div className="obs-workspace-3d">
            <Suspense fallback={<div className="obs-loading">Initializing 3D Seismic Basin...</div>}>
              <Seismic3DViewport
                input={input}
                rupture={rupture}
                eew={eew}
                isolation={isolation}
                paused={paused}
                onTogglePaused={() => setPaused((p) => !p)}
                onSetPaused={setPaused}
                resetCameraToken={resetCameraToken}
                onResetCamera={handleResetCamera}
                t={t}
              />
            </Suspense>

            <aside className="obs-card obs-controls-card" aria-label={t.controls.sectionTitle}>
              <div>
                <h2 className="obs-card-title">{t.controls.sectionTitle}</h2>
                <p className="obs-card-sub">{rupture.eventName}</p>
              </div>

              <div>
                <div className="obs-slider-head" style={{ marginBottom: 6 }}>
                  <span>{t.controls.faultMechanism}</span>
                  <span className="obs-slider-val">{t.controls.faultTypes[input.faultType]}</span>
                </div>
                <div className="obs-seg-group">
                  {faultTypes.map((ft) => (
                    <button
                      key={ft}
                      type="button"
                      className={`obs-seg-btn ${input.faultType === ft ? 'active' : ''}`}
                      onClick={() => handleUpdateInput({ faultType: ft })}
                    >
                      {t.controls.faultTypes[ft]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="obs-slider-grid">
                <div className="obs-slider-item">
                  <div className="obs-slider-head">
                    <span>{t.controls.faultLength}</span>
                    <span className="obs-slider-val">{input.faultLengthKm} km</span>
                  </div>
                  <input
                    type="range"
                    className="obs-range"
                    min={10}
                    max={400}
                    step={5}
                    value={input.faultLengthKm}
                    onChange={(e) => handleUpdateInput({ faultLengthKm: Number(e.target.value) })}
                  />
                </div>

                <div className="obs-slider-item">
                  <div className="obs-slider-head">
                    <span>{t.controls.faultWidth}</span>
                    <span className="obs-slider-val">{input.faultWidthKm} km</span>
                  </div>
                  <input
                    type="range"
                    className="obs-range"
                    min={6}
                    max={110}
                    step={2}
                    value={input.faultWidthKm}
                    onChange={(e) => handleUpdateInput({ faultWidthKm: Number(e.target.value) })}
                  />
                </div>

                <div className="obs-slider-item">
                  <div className="obs-slider-head">
                    <span>{t.controls.averageSlip}</span>
                    <span className="obs-slider-val">{input.averageSlipM.toFixed(1)} m</span>
                  </div>
                  <input
                    type="range"
                    className="obs-range"
                    min={0.2}
                    max={20.0}
                    step={0.2}
                    value={input.averageSlipM}
                    onChange={(e) => handleUpdateInput({ averageSlipM: Number(e.target.value) })}
                  />
                </div>

                <div className="obs-slider-item">
                  <div className="obs-slider-head">
                    <span>{t.controls.focalDepth}</span>
                    <span className="obs-slider-val">{input.focalDepthKm} km</span>
                  </div>
                  <input
                    type="range"
                    className="obs-range"
                    min={3}
                    max={65}
                    step={1}
                    value={input.focalDepthKm}
                    onChange={(e) => handleUpdateInput({ focalDepthKm: Number(e.target.value) })}
                  />
                </div>

                <div className="obs-slider-item">
                  <div className="obs-slider-head">
                    <span>{t.controls.epicentralDistance}</span>
                    <span className="obs-slider-val">{input.epicentralDistanceKm} km</span>
                  </div>
                  <input
                    type="range"
                    className="obs-range"
                    min={5}
                    max={200}
                    step={1}
                    value={input.epicentralDistanceKm}
                    onChange={(e) =>
                      handleUpdateInput({ epicentralDistanceKm: Number(e.target.value) })
                    }
                  />
                </div>

                <div className="obs-slider-item">
                  <div className="obs-slider-head">
                    <span>{t.controls.vs30Soil}</span>
                    <span className="obs-slider-val">{input.vs30Ms} m/s</span>
                  </div>
                  <input
                    type="range"
                    className="obs-range"
                    min={150}
                    max={1150}
                    step={10}
                    value={input.vs30Ms}
                    onChange={(e) => handleUpdateInput({ vs30Ms: Number(e.target.value) })}
                  />
                </div>

                <div className="obs-slider-item">
                  <div className="obs-slider-head">
                    <span>{t.controls.stories}</span>
                    <span className="obs-slider-val">{input.stories} F</span>
                  </div>
                  <input
                    type="range"
                    className="obs-range"
                    min={3}
                    max={24}
                    step={1}
                    value={input.stories}
                    onChange={(e) => handleUpdateInput({ stories: Number(e.target.value) })}
                  />
                </div>

                <div className="obs-slider-item">
                  <div className="obs-slider-head">
                    <span>{t.controls.isolatorPeriod}</span>
                    <span className="obs-slider-val">{input.isolatorPeriodS.toFixed(2)} s</span>
                  </div>
                  <input
                    type="range"
                    className="obs-range"
                    min={1.8}
                    max={3.6}
                    step={0.05}
                    value={input.isolatorPeriodS}
                    onChange={(e) => handleUpdateInput({ isolatorPeriodS: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="obs-mini-metrics">
                <div className="obs-mini-item">
                  <span className="obs-mini-label">{t.controls.seismicMoment}</span>
                  <span className="obs-mini-val">{rupture.seismicMomentNm.toExponential(2)} N-m</span>
                </div>
                <div className="obs-mini-item">
                  <span className="obs-mini-label">{t.controls.radiatedEnergy}</span>
                  <span className="obs-mini-val">{rupture.radiatedEnergyJ.toExponential(2)} J</span>
                </div>
                <div className="obs-mini-item">
                  <span className="obs-mini-label">{t.controls.stressDrop}</span>
                  <span className="obs-mini-val">{rupture.stressDropMpa.toFixed(2)} MPa</span>
                </div>
                <div className="obs-mini-item">
                  <span className="obs-mini-label">{t.controls.soilClass}</span>
                  <span className="obs-mini-val">{rupture.soilClassNehrp}</span>
                </div>
              </div>
            </aside>
          </div>
        )}

        {activeTab === 'seismogram' && (
          <Suspense fallback={<div className="obs-loading">Loading Seismogram &amp; EEW...</div>}>
            <SeismogramEewTab
              input={input}
              rupture={rupture}
              eew={eew}
              onUpdateInput={handleUpdateInput}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === 'isolation' && (
          <Suspense fallback={<div className="obs-loading">Loading Base Isolation Twin...</div>}>
            <BaseIsolationTab
              input={input}
              isolation={isolation}
              onUpdateInput={handleUpdateInput}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === 'quakeml' && (
          <Suspense fallback={<div className="obs-loading">Loading QuakeML &amp; ShakeMap...</div>}>
            <QuakeMLExportTab exportBundle={exportBundle} rupture={rupture} t={t} />
          </Suspense>
        )}
      </main>

      <footer className="obs-footer">
        <span>{t.footerNote}</span>
        <span>
          Vp {input.vpKmS.toFixed(1)} km/s | Vs {input.vsKmS.toFixed(2)} km/s | Vs30 {input.vs30Ms} m/s
        </span>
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
    </div>
  );
}

export default App;
