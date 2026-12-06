import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ECOSYSTEM_MANIFEST } from '../data/atelierContent';
import { PRO_TOOLS_CATALOG, TOOLS_BASE_URL } from '../data/proToolsCatalog';
import { tactileAudio } from '../engines/tactileAudio';

export type CommandCategory = 'all' | 'apps' | 'tools' | 'actions';

export interface CommandItem {
  id: string;
  code: string;
  group: string;
  category?: Exclude<CommandCategory, 'all'>;
  label: string;
  hint: string;
  searchKeywords?: string;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  items: CommandItem[];
  lang: 'en' | 'vi';
}

/**
 * Deterministic multi-token + subsequence fuzzy ranker for 63 Live Web Apps + 30 Pro Tools.
 * Returns 0 when non-matching, or higher positive score for closer matches.
 */
export function scoreFuzzyCommand(item: CommandItem, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;

  const label = item.label.toLowerCase();
  const group = item.group.toLowerCase();
  const hint = item.hint.toLowerCase();
  const extra = (item.searchKeywords ?? '').toLowerCase();
  const code = item.code.toLowerCase();
  const haystack = `${label} ${group} ${hint} ${extra} ${code}`;

  if (label.startsWith(q)) return 120;
  if (label.includes(q)) return 95;
  if (haystack.includes(q)) return 75;

  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1 && tokens.every((t) => haystack.includes(t))) {
    return 65 + tokens.length * 4;
  }

  // Subsequence fuzzy match (e.g., "k8sgpu", "tkmk", "crn")
  let qi = 0;
  let consecutive = 0;
  let bestStreak = 0;
  for (let i = 0; i < haystack.length && qi < q.length; i++) {
    if (haystack[i] === q[qi]) {
      qi += 1;
      consecutive += 1;
      if (consecutive > bestStreak) bestStreak = consecutive;
    } else {
      consecutive = 0;
    }
  }
  if (qi === q.length) {
    return 24 + bestStreak * 6;
  }

  return 0;
}

export function buildProToolCommandItems(lang: 'en' | 'vi'): CommandItem[] {
  return PRO_TOOLS_CATALOG.map((tool, idx) => ({
    id: `tool-${tool.slug}`,
    code: `T${String(idx + 1).padStart(2, '0')}`,
    group: `PRO TOOL · ${tool.group}`,
    category: 'tools',
    label: `${lang === 'vi' ? tool.titleVi : tool.titleEn} ↗`,
    hint: `#/${tool.slug}`,
    searchKeywords: `${tool.slug} ${tool.titleEn} ${tool.titleVi} ${tool.keywords} pro tool free`,
    onSelect: () => window.open(`${TOOLS_BASE_URL}#/${tool.slug}`, '_blank', 'noopener,noreferrer'),
  }));
}

export function CommandPaletteModal({
  open,
  onClose,
  items,
  lang,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [scope, setScope] = useState<CommandCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const allItems = useMemo(() => {
    const proToolItems = buildProToolCommandItems(lang);
    return [...items, ...proToolItems];
  }, [items, lang]);

  const counts = useMemo(() => {
    let apps = 0;
    let tools = 0;
    let actions = 0;
    for (const it of allItems) {
      if (it.category === 'apps' || it.group === 'LIVE APPS') apps += 1;
      else if (it.category === 'tools' || it.group.startsWith('PRO TOOL')) tools += 1;
      else actions += 1;
    }
    return { all: allItems.length, apps, tools, actions };
  }, [allItems]);

  const filtered = useMemo(() => {
    const scoped = allItems.filter((it) => {
      if (scope === 'all') return true;
      if (scope === 'apps') return it.category === 'apps' || it.group === 'LIVE APPS';
      if (scope === 'tools') return it.category === 'tools' || it.group.startsWith('PRO TOOL');
      return it.category !== 'apps' && it.category !== 'tools' && it.group !== 'LIVE APPS' && !it.group.startsWith('PRO TOOL');
    });

    const q = deferredQuery.trim();
    if (!q) return scoped;

    return scoped
      .map((item) => ({ item, score: scoreFuzzyCommand(item, q) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item);
  }, [allItems, deferredQuery, scope]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setScope('all');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 20);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, scope]);

  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      } else if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
        tactileAudio.playTick(1320);
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
        tactileAudio.playTick(1180);
      } else if (ev.key === 'Enter' && filtered[activeIndex]) {
        ev.preventDefault();
        tactileAudio.playLatch();
        filtered[activeIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, filtered, onClose, open]);

  if (!open) return null;

  const tabs: Array<{ id: CommandCategory; label: string }> = [
    { id: 'all', label: lang === 'vi' ? `Tất Cả (${counts.all})` : `All (${counts.all})` },
    { id: 'apps', label: lang === 'vi' ? `${ECOSYSTEM_MANIFEST.totalLiveWorks} Web Live (${counts.apps})` : `Live Apps (${counts.apps})` },
    { id: 'tools', label: lang === 'vi' ? `${ECOSYSTEM_MANIFEST.proToolsCount} Pro Tools (${counts.tools})` : `Pro Tools (${counts.tools})` },
    { id: 'actions', label: lang === 'vi' ? `Lệnh & CV (${counts.actions})` : `Actions & CV (${counts.actions})` },
  ];

  return (
    <div
      data-testid="command-palette-backdrop"
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-black/70 flex items-start justify-center pt-[9vh] px-4"
    >
      <div
        data-testid="command-palette-dialog"
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass w-full max-w-2xl rounded-2xl overflow-hidden"
      >
        {/* Search Input Header */}
        <div className="flex items-center px-4 py-3.5 hairline-b gap-3">
          <span
            style={{ color: 'var(--accent)' }}
            className="font-mono-tech text-xs font-bold shrink-0"
          >
            [CMD // K]
          </span>
          <input
            ref={inputRef}
            data-testid="command-palette-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'vi'
                ? `Tìm mờ ${ECOSYSTEM_MANIFEST.totalLiveWorks} Web Live + ${ECOSYSTEM_MANIFEST.proToolsCount} Pro Tools (chaos, slo, nvl72, spiffe, pkce, cv)...`
                : `Fuzzy search ${ECOSYSTEM_MANIFEST.totalLiveWorks} Live Apps + ${ECOSYSTEM_MANIFEST.proToolsCount} Pro Tools (chaos, slo, nvl72, spiffe, pkce, cv)...`
            }
            className="w-full bg-transparent text-sm text-[var(--fg-primary)] placeholder:text-[var(--fg-muted)] focus:outline-none font-mono-tech"
          />
          <button
            type="button"
            onClick={onClose}
            className="font-mono-tech text-[10px] px-2 py-1 hairline-box text-[var(--fg-muted)] hover:text-[var(--fg-primary)] cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Scope Filter Pills */}
        <div className="px-4 py-2 hairline-b bg-[var(--bg-elevated)] flex flex-wrap items-center gap-1.5 font-mono-tech text-[10px]">
          {tabs.map((tab) => {
            const active = scope === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`cmd-scope-${tab.id}`}
                onClick={() => {
                  tactileAudio.playTick(1420);
                  setScope(tab.id);
                }}
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-panel)',
                  color: active ? '#ffffff' : 'var(--fg-secondary)',
                  borderColor: active ? 'transparent' : 'var(--hairline)',
                }}
                className="px-2.5 py-1 rounded-full border font-semibold transition cursor-pointer"
              >
                {tab.label}
              </button>
            );
          })}
          <span className="ml-auto text-[var(--fg-muted)] tabular-nums">
            {filtered.length} {lang === 'vi' ? 'kết quả' : 'matches'}
          </span>
        </div>

        {/* Filtered Action Rows */}
        <div
          style={{ overscrollBehavior: 'contain' }}
          className="max-h-[52vh] overflow-y-auto divide-y divide-[var(--hairline)]"
        >
          {filtered.length === 0 ? (
            <div className="px-5 py-8 text-center font-mono-tech text-xs text-[var(--fg-muted)]">
              NO MATCHING LIVE APPS, PRO TOOLS, OR COMMANDS FOUND
            </div>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    tactileAudio.playLatch();
                    item.onSelect();
                    onClose();
                  }}
                  style={{
                    backgroundColor: selected ? 'var(--accent-soft)' : 'transparent',
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      style={{ color: selected ? 'var(--accent)' : 'var(--fg-muted)' }}
                      className="font-mono-tech text-[11px] font-semibold shrink-0"
                    >
                      [{item.code}]
                    </span>
                    <div className="truncate">
                      <span className="text-sm font-medium text-[var(--fg-primary)] block truncate">
                        {item.label}
                      </span>
                      <span className="font-mono-tech text-[10px] text-[var(--fg-muted)] uppercase">
                        {item.group}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono-tech text-[10px] text-[var(--fg-secondary)] shrink-0">
                    {item.hint}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Keyboard Legend */}
        <div className="px-4 py-2.5 hairline-t bg-[var(--bg-elevated)] flex items-center justify-between font-mono-tech text-[10px] text-[var(--fg-muted)]">
          <span>
            UP / DOWN TO NAVIGATE · ENTER TO EXECUTE · {ECOSYSTEM_MANIFEST.totalLiveWorks} APPS + {ECOSYSTEM_MANIFEST.proToolsCount} TOOLS
          </span>
          <span>TRUONG VAN TINH // LIVING PORTFOLIO OS {ECOSYSTEM_MANIFEST.osVersion}</span>
        </div>
      </div>
    </div>
  );
}
