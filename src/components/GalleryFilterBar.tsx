import {
  PORTFOLIO_AUDIT_SUMMARY,
  type WorkCategory,
} from '../data/atelierContent';
import {
  buildStackWavePills,
  type GalleryStackWaveFilter,
} from '../engines/galleryFilter';
import { tactileAudio } from '../engines/tactileAudio';

interface CategoryOption {
  id: WorkCategory;
  labelEn: string;
  labelVi: string;
}

interface GalleryFilterBarProps {
  lang: 'en' | 'vi';
  categories: CategoryOption[];
  category: WorkCategory;
  stackWave: GalleryStackWaveFilter;
  searchQuery: string;
  stackWaveCounts: Record<GalleryStackWaveFilter, number>;
  filteredCount: number;
  totalCount: number;
  onCategoryChange: (next: WorkCategory) => void;
  onStackWaveChange: (next: GalleryStackWaveFilter) => void;
  onSearchChange: (next: string) => void;
  onResetFilters: () => void;
}

export function GalleryFilterBar({
  lang,
  categories,
  category,
  stackWave,
  searchQuery,
  stackWaveCounts,
  filteredCount,
  totalCount,
  onCategoryChange,
  onStackWaveChange,
  onSearchChange,
  onResetFilters,
}: GalleryFilterBarProps) {
  const stackWavePills = buildStackWavePills(stackWaveCounts);
  const hasActiveFilters =
    category !== 'all' || stackWave !== 'all' || searchQuery.trim().length > 0;

  return (
    <div className="mb-8 space-y-3.5">
      {/* Live Ecosystem Audit Proof Banner */}
      <div
        data-testid="ecosystem-audit-banner"
        className="px-3.5 sm:px-4 py-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--hairline-strong)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
      >
        <div className="flex items-center gap-2 font-mono-tech text-[10.5px] uppercase tracking-[0.16em] text-[var(--fg-secondary)] shrink-0">
          <span
            style={{ backgroundColor: 'var(--signal-ok)' }}
            className="w-2 h-2 rounded-full shrink-0"
          />
          <span className="font-semibold text-[var(--fg-primary)]">
            {lang === 'vi' ? 'Kiểm Toán Hệ Sinh Thái Live' : 'Live Ecosystem Audit Proof'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono-tech text-[10.5px] sm:text-[11px] min-w-0">
          <span
            style={{ color: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
            className="px-2.5 py-1 rounded-full font-bold"
          >
            {PORTFOLIO_AUDIT_SUMMARY.versionBadge}
          </span>
          <span className="hidden sm:inline text-[var(--fg-muted)]" aria-hidden="true">
            ·
          </span>
          <span
            style={{ color: 'var(--signal-ok)' }}
            className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] font-semibold"
          >
            {lang === 'vi'
              ? PORTFOLIO_AUDIT_SUMMARY.smoothnessProofVi
              : PORTFOLIO_AUDIT_SUMMARY.smoothnessProofEn}
          </span>
          <span className="hidden sm:inline text-[var(--fg-muted)]" aria-hidden="true">
            ·
          </span>
          <span
            style={{ color: 'var(--signal-ok)' }}
            className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] font-semibold"
          >
            {lang === 'vi'
              ? PORTFOLIO_AUDIT_SUMMARY.zeroWebglLeaksVi
              : PORTFOLIO_AUDIT_SUMMARY.zeroWebglLeaksEn}
          </span>
          <span className="hidden sm:inline text-[var(--fg-muted)]" aria-hidden="true">
            ·
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] font-semibold text-[var(--fg-primary)]">
            {PORTFOLIO_AUDIT_SUMMARY.openApiDockerValid}
          </span>
          <span className="hidden sm:inline text-[var(--fg-muted)]" aria-hidden="true">
            ·
          </span>
          <span
            style={{ color: 'var(--signal-ok)' }}
            className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] font-semibold tabular-nums"
          >
            {lang === 'vi'
              ? PORTFOLIO_AUDIT_SUMMARY.verifiedTestsSummaryVi
              : PORTFOLIO_AUDIT_SUMMARY.verifiedTestsSummary}
          </span>
          <span className="hidden sm:inline text-[var(--fg-muted)]" aria-hidden="true">
            ·
          </span>
          <a
            href="https://tvt987.github.io/tvt-tools/"
            target="_blank"
            rel="noreferrer"
            style={{
              color: 'var(--accent)',
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
            }}
            className="px-2.5 py-1 rounded-full border font-semibold hover:opacity-90 transition"
          >
            {PORTFOLIO_AUDIT_SUMMARY.proToolsSummary} ↗
          </a>
        </div>
      </div>

      {/* Instant Search + Stack/Wave + Vertical Category Filter Bar */}
      <div
        data-testid="gallery-filter-bar"
        className="p-3.5 sm:p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--hairline)] space-y-3"
      >
        {/* Row 1: Instant Keyword / Tech Search Input + Live Match Count */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex-1 min-w-0 flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[var(--bg-panel)] border border-[var(--hairline)] focus-within:border-[var(--accent)] transition">
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              className="text-[var(--fg-muted)] shrink-0"
              aria-hidden="true"
            >
              <circle cx="7" cy="7" r="4.75" />
              <path d="M10.75 10.75L14 14" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              data-testid="gallery-search-input"
              value={searchQuery}
              onChange={(ev) => onSearchChange(ev.target.value)}
              aria-label={
                lang === 'vi'
                  ? 'Tìm nhanh hệ thống theo từ khóa hoặc công nghệ'
                  : 'Search flagship apps by keyword or tech stack'
              }
              placeholder={
                lang === 'vi'
                  ? 'Tìm theo từ khóa, stack, giao thức (.NET 10, FastAPI, Three.js, NVL72, 6-DOF, SPIFFE, Wind, HFT)...'
                  : 'Search by keyword, tech, protocol (.NET 10, FastAPI, Three.js, NVL72, 6-DOF, SPIFFE, Wind, HFT)...'
              }
              className="w-full min-w-0 bg-transparent outline-none font-mono-tech text-xs text-[var(--fg-primary)] placeholder:text-[var(--fg-muted)]"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                data-testid="gallery-search-clear"
                aria-label={lang === 'vi' ? 'Xóa từ khóa tìm kiếm' : 'Clear search query'}
                onClick={() => {
                  tactileAudio.playTick(1280);
                  onSearchChange('');
                }}
                className="p-0.5 rounded-full text-[var(--fg-muted)] hover:text-[var(--fg-primary)] transition cursor-pointer shrink-0"
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 font-mono-tech text-[11px] shrink-0">
            <span
              data-testid="gallery-match-count"
              className="px-3 py-1.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] text-[var(--fg-secondary)] tabular-nums"
            >
              {lang === 'vi' ? 'Hiển thị' : 'Showing'}{' '}
              <strong className="text-[var(--fg-primary)]">{filteredCount}</strong> / {totalCount}
            </span>

            {hasActiveFilters && (
              <button
                type="button"
                data-testid="gallery-reset-filters"
                onClick={() => {
                  tactileAudio.playLatch();
                  onResetFilters();
                }}
                className="px-3 py-1.5 rounded-full border border-[var(--hairline-strong)] text-[var(--fg-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] font-semibold transition cursor-pointer"
              >
                {lang === 'vi' ? 'Đặt Lại' : 'Reset'}
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Quick Stack & Wave Filter Pills */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-[var(--hairline)]">
          <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[var(--fg-muted)] sm:w-[92px] shrink-0">
            Stack / Wave
          </span>
          <div
            role="group"
            aria-label={lang === 'vi' ? 'Lọc theo Stack và Wave' : 'Filter by Stack and Wave'}
            className="flex flex-wrap gap-1.5 min-w-0"
          >
            {stackWavePills.map((pill) => {
              const active = stackWave === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  data-testid={`stack-wave-pill-${pill.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    tactileAudio.playTick(1460);
                    onStackWaveChange(pill.id);
                  }}
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-panel)',
                    color: active ? '#FFFFFF' : 'var(--fg-secondary)',
                    borderColor: active ? 'transparent' : 'var(--hairline)',
                  }}
                  className="px-3 py-1.5 rounded-full border font-mono-tech text-[11px] font-semibold hover:border-[var(--hairline-strong)] transition cursor-pointer"
                >
                  {lang === 'vi' ? pill.labelVi : pill.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 3: Vertical Category Filter Pills */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-[var(--hairline)]">
          <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[var(--fg-muted)] sm:w-[92px] shrink-0">
            {lang === 'vi' ? 'Lĩnh Vực' : 'Vertical'}
          </span>
          <div
            role="group"
            aria-label={lang === 'vi' ? 'Lọc theo lĩnh vực' : 'Filter by vertical category'}
            className="flex flex-wrap gap-1.5 min-w-0"
          >
            {categories.map((c) => {
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  data-testid={`category-pill-${c.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    tactileAudio.playTick(1400);
                    onCategoryChange(c.id);
                  }}
                  style={{
                    backgroundColor: active ? 'var(--fg-primary)' : 'var(--bg-panel)',
                    color: active ? 'var(--bg-primary)' : 'var(--fg-secondary)',
                    borderColor: active ? 'transparent' : 'var(--hairline)',
                  }}
                  className="px-3 py-1.5 rounded-full border font-mono-tech text-[11px] font-semibold hover:border-[var(--hairline-strong)] transition cursor-pointer"
                >
                  {lang === 'vi' ? c.labelVi : c.labelEn}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
