import { useEffect, useState } from 'react';
import type { ApiRuntimeMode, CorridorCapacityResponse, EtcsLevel, Locale } from '../engine/types';
import type { TranslationDictionary } from '../i18n/translations';

interface SwissStationHeaderProps {
  readonly t: TranslationDictionary;
  readonly locale: Locale;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly apiMode: ApiRuntimeMode;
  readonly etcsLevel: EtcsLevel;
  readonly capacity: CorridorCapacityResponse;
  readonly delayReductionPercent: number;
  readonly drawerOpen: boolean;
  readonly onToggleDrawer: () => void;
  readonly docsOpen: boolean;
  readonly onToggleDocs: () => void;
  readonly showShortcuts: boolean;
  readonly onToggleShortcuts: () => void;
}

export function SwissStationHeader({
  t,
  locale,
  onLocaleChange,
  apiMode,
  etcsLevel,
  capacity,
  delayReductionPercent,
  drawerOpen,
  onToggleDrawer,
  docsOpen,
  onToggleDocs,
  showShortcuts,
  onToggleShortcuts,
}: SwissStationHeaderProps) {
  const [seconds, setSeconds] = useState(22);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSeconds((prev) => (prev + 1) % 60);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const secAngle = seconds * 6;
  const minAngle = 30 * 6 + seconds * 0.1;
  const hourAngle = 12 * 30 + 30 * 0.5;
  const activeTph = etcsLevel === 'L3' ? capacity.l3TrainsPerHour : capacity.l2TrainsPerHour;

  return (
    <header className="swiss-masthead" role="banner">
      <div className="masthead-left">
        <div className="sbb-clock-mini" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="32" height="32">
            <circle cx="32" cy="32" r="29" fill="#FFFFFF" stroke="#111827" strokeWidth="4" />
            {Array.from({ length: 12 }).map((_, idx) => {
              const angle = idx * 30;
              const isMajor = idx % 3 === 0;
              return (
                <line
                  key={idx}
                  x1="32"
                  y1={isMajor ? 6 : 7}
                  x2="32"
                  y2={isMajor ? 14 : 12}
                  stroke="#111827"
                  strokeWidth={isMajor ? 3 : 2}
                  transform={`rotate(${angle} 32 32)`}
                />
              );
            })}
            <line
              x1="32"
              y1="36"
              x2="32"
              y2="17"
              stroke="#111827"
              strokeWidth="3.6"
              strokeLinecap="square"
              transform={`rotate(${hourAngle} 32 32)`}
            />
            <line
              x1="32"
              y1="38"
              x2="32"
              y2="11"
              stroke="#111827"
              strokeWidth="2.8"
              strokeLinecap="square"
              transform={`rotate(${minAngle} 32 32)`}
            />
            <g transform={`rotate(${secAngle} 32 32)`}>
              <line x1="32" y1="40" x2="32" y2="15" stroke="#DC2626" strokeWidth="1.8" />
              <circle cx="32" cy="15" r="3.4" fill="#DC2626" />
              <circle cx="32" cy="32" r="2.2" fill="#DC2626" />
            </g>
          </svg>
        </div>

        <div className="masthead-brand">
          <h1 className="masthead-title">{t.appTitle}</h1>
          <span className="sbb-badge sbb-badge-live">
            <span className="status-dot" />
            {t.rbcBadge}
          </span>
          <span className="sbb-badge masthead-hide-sm">{t.baselineTag}</span>
          <span
            className={`sbb-badge masthead-hide-md ${apiMode === 'live' ? 'sbb-badge-live' : 'sbb-badge-twin'}`}
            data-testid="api-mode-badge"
          >
            {apiMode === 'live' ? t.apiLive : t.apiDeterministic}
          </span>
        </div>
      </div>

      <div className="masthead-telemetry tabular" aria-label="Key Corridor Telemetry">
        <div className="mt-chip">
          <span className="mt-k">{t.kpi.headwayThroughput}</span>
          <strong className="mt-v cobalt">
            {activeTph.toFixed(1)} {t.kpi.trainsPerHourUnit}
          </strong>
        </div>
        <div className="mt-chip">
          <span className="mt-k">{t.kpi.movingBlockBoost}</span>
          <strong className="mt-v emerald">+{capacity.throughputBoostPercent.toFixed(1)}%</strong>
        </div>
        <div className="mt-chip">
          <span className="mt-k">{t.kpi.dailyRegenMwh}</span>
          <strong className="mt-v emerald">
            {capacity.regenerativeBraking.dailyCorridorRecoveryMwh.toFixed(1)} MWh
          </strong>
        </div>
        <div className="mt-chip">
          <span className="mt-k">{t.kpi.delayReduction}</span>
          <strong className="mt-v amber">-{delayReductionPercent.toFixed(1)}%</strong>
        </div>
      </div>

      <div className="masthead-actions">
        <button
          type="button"
          className={`masthead-docs-btn ${docsOpen ? 'active' : ''}`}
          onClick={onToggleDocs}
          aria-expanded={docsOpen}
          aria-label={t.controls.docsTitle}
          title={t.controls.docsTitle}
          data-testid="project-docs-launcher"
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M3 2.5A1.5 1.5 0 0 1 4.5 1h8A1.5 1.5 0 0 1 14 2.5v11a.5.5 0 0 1-.8.4l-1.9-1.4H4.5A1.5 1.5 0 0 1 3 11v-8.5Z"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path d="M5.5 5h5.5M5.5 8h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <span>{t.controls.docsButton}</span>
        </button>

        <button
          type="button"
          className={`masthead-lab-btn ${drawerOpen ? 'active' : ''}`}
          onClick={onToggleDrawer}
          data-testid="btn-toggle-lab"
        >
          {drawerOpen ? t.controls.closeLab : t.controls.openLab}
        </button>

        <button
          type="button"
          className={`shortcut-trigger ${showShortcuts ? 'active' : ''}`}
          onClick={onToggleShortcuts}
          aria-expanded={showShortcuts}
          aria-label={t.shortcuts.title}
          title={`${t.shortcuts.title} (?)`}
        >
          <kbd>?</kbd>
          <span className="masthead-hide-sm">{t.shortcuts.buttonLabel}</span>
        </button>

        <div className="lang-toggle" role="group" aria-label="Language switch">
          <button
            type="button"
            className={`lang-btn ${locale === 'en' ? 'active' : ''}`}
            onClick={() => onLocaleChange('en')}
            aria-pressed={locale === 'en'}
            data-testid="btn-lang-en"
          >
            EN
          </button>
          <button
            type="button"
            className={`lang-btn ${locale === 'vi' ? 'active' : ''}`}
            onClick={() => onLocaleChange('vi')}
            aria-pressed={locale === 'vi'}
            data-testid="btn-lang-vi"
          >
            VI
          </button>
        </div>
      </div>
    </header>
  );
}
