import type { Language, ProtocolInvariant } from '../engine/types';
import type { Translations } from '../i18n/translations';

interface HeaderBarProps {
  t: Translations;
  lang: Language;
  onLangChange: (lang: Language) => void;
  invariant: ProtocolInvariant;
  showShortcuts: boolean;
  onToggleShortcuts: () => void;
  docsOpen: boolean;
  onToggleDocs: () => void;
}

export function HeaderBar({
  t,
  lang,
  onLangChange,
  invariant,
  showShortcuts,
  onToggleShortcuts,
  docsOpen,
  onToggleDocs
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
            className={`docs-launcher-btn mono ${docsOpen ? 'active' : ''}`}
            onClick={onToggleDocs}
            aria-label={t.docsLauncherTitle}
            aria-expanded={docsOpen}
            title={t.docsLauncherTitle}
            data-testid="project-docs-launcher"
          >
            <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
              <path
                d="M3 2.5h6.5L13 6v7.5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1Z"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path d="M9.5 2.5V6H13" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
              <path d="M4.8 8.6h6.4M4.8 11.2h4.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
            <span>{t.docsLauncherLabel}</span>
          </button>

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
