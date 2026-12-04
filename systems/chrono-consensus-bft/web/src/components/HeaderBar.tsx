import type { ActiveTab, Language, ProtocolInvariant } from '../engine/types';
import type { Translations } from '../i18n/translations';

interface HeaderBarProps {
  t: Translations;
  lang: Language;
  onLangChange: (lang: Language) => void;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  invariant: ProtocolInvariant;
  showShortcuts: boolean;
  onToggleShortcuts: () => void;
}

export function HeaderBar({
  t,
  lang,
  onLangChange,
  activeTab,
  onTabChange,
  invariant,
  showShortcuts,
  onToggleShortcuts
}: HeaderBarProps) {
  const tabs: Array<{ id: ActiveTab; num: string; label: string }> = [
    { id: 'ring', num: '01', label: t.tabRing },
    { id: 'pipeline', num: '02', label: t.tabPipeline },
    { id: 'slashing', num: '03', label: t.tabSlashing },
    { id: 'liveness', num: '04', label: t.tabLiveness }
  ];

  return (
    <>
      <header className="top-header">
        <div className="top-header-inner">
          <div className="brand-block">
            <div className="brand-mark" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <polygon
                  points="12,2 21,7 21,17 12,22 3,17 3,7"
                  stroke="#10B981"
                  strokeWidth="1.8"
                  fill="rgba(16, 185, 129, 0.1)"
                />
                <polygon points="12,6.5 16.5,12 12,17.5 7.5,12" fill="#F59E0B" />
              </svg>
            </div>
            <div>
              <h1 className="brand-title">
                {t.brandTitle}
                <span className="version-pill">v3.0 BFT</span>
              </h1>
              <p className="brand-subtitle">{t.brandSubtitle}</p>
            </div>
          </div>

          <div className="invariant-strip">
            <span className="invariant-chip">
              n=<strong>{invariant.validatorCount}</strong>
            </span>
            <span className="invariant-chip">
              f=<strong>{invariant.maxFaultsF}</strong>
            </span>
            <span className="invariant-chip">
              QC&gt;=<strong>{invariant.quorumThreshold}</strong>
            </span>
            <span className={`invariant-chip ${invariant.safetyProven ? 'safe' : 'breach'}`}>
              {invariant.safetyProven ? t.safetyProven : t.safetyBreach}
            </span>

            <button
              type="button"
              className={`shortcut-trigger-btn ${showShortcuts ? 'active' : ''}`}
              onClick={onToggleShortcuts}
              aria-expanded={showShortcuts}
              aria-label={t.shortcutsTitle}
              title={`${t.shortcutsTitle} (?)`}
            >
              ?
            </button>

            <div className="lang-toggle" role="group" aria-label="Language toggle">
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
          </div>
        </div>
      </header>

      <nav className="tab-bar-wrap" aria-label="Primary observatory views">
        <div className="tab-bar">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => onTabChange(tab.id)}
            >
              <span className="tab-num">{tab.num}</span>
              <span className="tab-label-text">{tab.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
