import type { Language, ProtocolInvariant } from '../engine/types';
import type { Translations } from '../i18n/translations';

interface HeaderBarProps {
  t: Translations;
  lang: Language;
  onLangChange: (lang: Language) => void;
  invariant: ProtocolInvariant;
  showShortcuts: boolean;
  onToggleShortcuts: () => void;
}

export function HeaderBar({
  t,
  lang,
  onLangChange,
  invariant,
  showShortcuts,
  onToggleShortcuts
}: HeaderBarProps) {
  return (
    <header className="top-header">
      <div className="top-header-inner">
        <div className="brand-block">
          <div className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
              <polygon
                points="12,2 21,7 21,17 12,22 3,17 3,7"
                stroke="#f5b841"
                strokeWidth="1.8"
              />
              <polygon points="12,6.5 16.5,12 12,17.5 7.5,12" fill="#10b981" />
            </svg>
          </div>
          <div className="brand-text">
            <h1 className="brand-title">
              <span>{t.brandTitle}</span>
              <span className="version-pill">3f+1</span>
            </h1>
            <p className="brand-subtitle">{t.brandSubtitle}</p>
          </div>
        </div>

        <div className="header-controls">
          <div className="invariant-strip">
            <span className="invariant-chip">
              n=<strong>{invariant.validatorCount}</strong> · f=<strong>{invariant.maxFaultsF}</strong> · QC&gt;=
              <strong>{invariant.quorumThreshold}</strong>
            </span>
            <span className="invariant-chip twin-chip">{t.twinModeBadge}</span>
            <span className={`invariant-chip ${invariant.safetyProven ? 'safe' : 'breach'}`}>
              {invariant.safetyProven ? t.safetyProven : t.safetyBreach}
            </span>
          </div>

          <div className="lang-toggle" role="group" aria-label="Language switch">
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => onLangChange('en')}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'vi' ? 'active' : ''}`}
              onClick={() => onLangChange('vi')}
            >
              VI
            </button>
          </div>

          <button
            type="button"
            className={`shortcut-trigger-btn ${showShortcuts ? 'active' : ''}`}
            onClick={onToggleShortcuts}
            aria-label={t.shortcutsTitle}
            title={t.shortcutsTitle}
          >
            ?
          </button>
        </div>
      </div>
    </header>
  );
}
