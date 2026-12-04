import { useEffect, useState } from 'react';
import type { Locale } from '../engine/types';
import type { TranslationDictionary } from '../i18n/translations';

interface SwissStationHeaderProps {
  t: TranslationDictionary;
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
  showShortcuts: boolean;
  onToggleShortcuts: () => void;
}

export function SwissStationHeader({
  t,
  locale,
  onLocaleChange,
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
  const minAngle = 14 * 6 + seconds * 0.1;
  const hourAngle = 8 * 30 + 14 * 0.5;

  return (
    <header className="swiss-header">
      <div className="swiss-header-inner">
        <div className="brand-group">
          <div className="sbb-clock-wrap" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="48" height="48">
              <circle cx="32" cy="32" r="29" fill="#FFFFFF" stroke="#111827" strokeWidth="3.5" />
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
                    strokeWidth={isMajor ? 2.8 : 2}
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
                strokeWidth="3.4"
                strokeLinecap="square"
                transform={`rotate(${hourAngle} 32 32)`}
              />
              <line
                x1="32"
                y1="38"
                x2="32"
                y2="11"
                stroke="#111827"
                strokeWidth="2.6"
                strokeLinecap="square"
                transform={`rotate(${minAngle} 32 32)`}
              />
              <g transform={`rotate(${secAngle} 32 32)`}>
                <line x1="32" y1="40" x2="32" y2="15" stroke="#DC2626" strokeWidth="1.6" />
                <circle cx="32" cy="15" r="3.1" fill="#DC2626" />
                <circle cx="32" cy="32" r="2" fill="#DC2626" />
              </g>
            </svg>
          </div>
          <div className="brand-text">
            <div className="brand-title-row">
              <h1 className="brand-title">{t.appTitle}</h1>
              <span className="sbb-badge sbb-badge-live">
                <span className="status-dot" />
                {t.rbcBadge}
              </span>
              <span className="sbb-badge">{t.baselineTag}</span>
            </div>
            <p className="brand-subtitle">{t.appSubtitle}</p>
          </div>
        </div>

        <div className="header-actions">
          <div className="corridor-pill">{t.corridorName}</div>
          <button
            type="button"
            className={`shortcut-trigger ${showShortcuts ? 'active' : ''}`}
            onClick={onToggleShortcuts}
            aria-expanded={showShortcuts}
            aria-label={t.shortcuts.title}
            title={`${t.shortcuts.title} (?)`}
          >
            <kbd>?</kbd>
            <span>{t.shortcuts.buttonLabel}</span>
          </button>
          <div className="lang-toggle" role="group" aria-label="Language switch">
            <button
              type="button"
              className={`lang-btn ${locale === 'en' ? 'active' : ''}`}
              onClick={() => onLocaleChange('en')}
              aria-pressed={locale === 'en'}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn ${locale === 'vi' ? 'active' : ''}`}
              onClick={() => onLocaleChange('vi')}
              aria-pressed={locale === 'vi'}
            >
              VI
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
