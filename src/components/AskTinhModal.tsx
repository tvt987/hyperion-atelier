import { useEffect, useRef, useState } from 'react';
import {
  analyzeJdFit,
  ARCHITECTURE_BRIEF_PRESETS,
  probeChromeBuiltInAI,
  queryDigitalTwin,
  queryDigitalTwinLocal,
  SAMPLE_SENIOR_JD,
  type BuiltInAiProbe,
  type JdFitReport,
  type TwinAnswer,
} from '../engines/aiTwinEngine';
import { tactileAudio } from '../engines/tactileAudio';

interface AskTinhModalProps {
  open: boolean;
  lang: 'en' | 'vi';
  initialTab?: 'twin' | 'jd';
  initialBrief?: string;
  onClose: () => void;
  onEngineProbe?: (probe: BuiltInAiProbe) => void;
  onInspectWork?: (workId: string) => void;
}

const PROMPT_CHIPS = [
  '139K RPS .NET 10',
  'MCP / A2A Stack',
  'Rate & Overlap',
  'Live Flagships',
];

export function AskTinhModal({
  open,
  lang,
  initialTab = 'twin',
  initialBrief = '',
  onClose,
  onEngineProbe,
  onInspectWork,
}: AskTinhModalProps) {
  const [tab, setTab] = useState<'twin' | 'jd'>(initialTab);
  const [probe, setProbe] = useState<BuiltInAiProbe>({
    engine: 'local-hybrid-rag',
    status: 'unavailable',
    label: 'LOCAL HYBRID RAG · 0ms',
  });
  const [query, setQuery] = useState('');
  const [thinking, setThinking] = useState(false);
  const [answer, setAnswer] = useState<TwinAnswer>(() =>
    queryDigitalTwinLocal('139K RPS .NET 10')
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadedProposal, setDownloadedProposal] = useState<boolean>(false);

  const [jdText, setJdText] = useState(initialBrief);
  const [jdReport, setJdReport] = useState<JdFitReport | null>(() =>
    initialBrief.trim() ? analyzeJdFit(initialBrief) : null
  );

  const inputRef = useRef<HTMLInputElement | null>(null);
  const reqSeqRef = useRef<number>(0);

  useEffect(() => {
    void probeChromeBuiltInAI().then((res) => {
      setProbe(res);
      onEngineProbe?.(res);
    });
  }, [onEngineProbe]);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    if (initialBrief.trim()) {
      setJdText(initialBrief);
      setJdReport(analyzeJdFit(initialBrief));
    }
  }, [open, initialTab, initialBrief]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      if (tab === 'twin') inputRef.current?.focus({ preventScroll: true });
    }, 30);

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, open, tab]);

  if (!open) return null;

  const runTwinQuery = async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    tactileAudio.playLatch();
    setQuery(clean);
    const seq = ++reqSeqRef.current;

    const immediate = queryDigitalTwinLocal(clean);
    setAnswer(immediate);

    if (probe.engine === 'chrome-nano') {
      setThinking(true);
      try {
        const res = await queryDigitalTwin(clean);
        if (reqSeqRef.current === seq) {
          setAnswer(res);
        }
      } finally {
        if (reqSeqRef.current === seq) {
          setThinking(false);
        }
      }
    }
  };

  const runJdMatch = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    tactileAudio.playChordPulse();
    setJdReport(analyzeJdFit(clean));
  };

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    tactileAudio.playTick(1520);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleDownloadProposal = (markdown: string) => {
    tactileAudio.playLatch();
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'TVT_Architecture_Proposal.md';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloadedProposal(true);
    window.setTimeout(() => setDownloadedProposal(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ask AI Digital Twin & Smart Architecture Matcher"
      data-testid="ask-tinh-modal"
      onClick={onClose}
      className="fixed inset-0 z-[115] bg-black/75 backdrop-blur-md flex items-start justify-center pt-[4vh] sm:pt-[6vh] px-3 sm:px-4 pb-6 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ overscrollBehavior: 'contain' }}
        className="liquid-glass w-full max-w-3xl rounded-3xl overflow-hidden text-[var(--fg-primary)]"
      >
        {/* Header Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2 font-mono-tech">
          <div className="flex items-center gap-2.5">
            <span
              style={{
                backgroundColor:
                  probe.engine === 'chrome-nano' ? 'var(--signal-ok)' : 'var(--accent)',
              }}
              className="w-2 h-2 rounded-full"
            />
            <span className="text-xs font-bold tracking-wider uppercase">
              TVT // AI TWIN OS
            </span>
            <span
              data-testid="ai-engine-badge"
              className="px-2 py-0.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] text-[10px] font-semibold text-[var(--fg-secondary)]"
            >
              {probe.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center p-0.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] text-[10.5px]">
              <button
                type="button"
                data-testid="tab-ask-twin"
                onClick={() => {
                  tactileAudio.playTick(1360);
                  setTab('twin');
                }}
                style={{
                  backgroundColor: tab === 'twin' ? 'var(--fg-primary)' : 'transparent',
                  color: tab === 'twin' ? 'var(--bg-primary)' : 'var(--fg-secondary)',
                }}
                className="px-3 py-1 rounded-full font-semibold transition cursor-pointer"
              >
                {lang === 'vi' ? 'Hỏi Twin' : 'Ask Digital Twin'}
              </button>
              <button
                type="button"
                data-testid="tab-jd-matcher"
                onClick={() => {
                  tactileAudio.playTick(1460);
                  setTab('jd');
                }}
                style={{
                  backgroundColor: tab === 'jd' ? 'var(--fg-primary)' : 'transparent',
                  color: tab === 'jd' ? 'var(--bg-primary)' : 'var(--fg-secondary)',
                }}
                className="px-3 py-1 rounded-full font-semibold transition cursor-pointer"
              >
                {lang === 'vi' ? 'Khớp Kiến Trúc & JD' : 'Architecture Matcher'}
              </button>
            </div>
            <button
              type="button"
              data-testid="ask-ai-close"
              onClick={onClose}
              className="px-2.5 py-1 rounded-full border border-[var(--hairline)] text-[10px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] transition cursor-pointer"
            >
              ESC
            </button>
          </div>
        </div>

        {/* TAB 1: ASK DIGITAL TWIN */}
        {tab === 'twin' && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {PROMPT_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  data-testid={`twin-chip-${chip.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                  onClick={() => void runTwinQuery(chip)}
                  className="px-3 py-1.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] hover:border-[var(--accent)] font-mono-tech text-[11px] text-[var(--fg-primary)] transition cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>

            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                void runTwinQuery(query);
              }}
              className="flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                data-testid="twin-query-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === 'vi'
                    ? 'Từ khóa: .NET 10, MCP, RAG, NVL72, SPIFFE, rate, flagship...'
                    : 'Keywords: .NET 10, MCP, RAG, NVL72, SPIFFE, rate, flagships...'
                }
                className="flex-1 px-4 py-2.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] focus:border-[var(--accent)] focus:outline-none font-mono-tech text-xs text-[var(--fg-primary)] placeholder:text-[var(--fg-muted)]"
              />
              <button
                type="submit"
                data-testid="twin-query-submit"
                style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                className="px-4 py-2.5 rounded-full font-mono-tech text-xs font-semibold hover:opacity-90 transition cursor-pointer shrink-0"
              >
                {thinking ? '...' : 'Query →'}
              </button>
            </form>

            {answer && (
              <div
                data-testid="twin-answer-panel"
                className="p-4 rounded-2xl bg-[var(--bg-panel)] border border-[var(--hairline)] space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="font-display text-lg font-bold text-[var(--fg-primary)]">
                    {answer.title}
                  </strong>
                  <span className="font-mono-tech text-[10px] text-[var(--signal-ok)] shrink-0">
                    {answer.engineLabel}
                  </span>
                </div>

                {answer.nanoSynthesis && (
                  <div className="px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--hairline)] font-mono-tech text-[11px] text-[var(--fg-secondary)]">
                    {answer.nanoSynthesis}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {answer.metrics.map((m) => (
                    <div
                      key={m}
                      className="px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--hairline)] font-mono-tech text-[11px] font-semibold text-[var(--fg-primary)]"
                    >
                      {m}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {answer.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--hairline)] font-mono-tech text-[10.5px] text-[var(--fg-secondary)]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>

                <div className="pt-2 border-t border-[var(--hairline)] flex flex-wrap gap-2 font-mono-tech text-[11px]">
                  {answer.actions.map((act) =>
                    act.href ? (
                      <a
                        key={act.label}
                        href={act.href}
                        target="_blank"
                        rel="noreferrer"
                        style={
                          act.accent
                            ? { backgroundColor: 'var(--accent)', color: '#ffffff' }
                            : undefined
                        }
                        className={`px-3.5 py-1.5 rounded-full font-semibold transition ${
                          act.accent
                            ? 'hover:opacity-90'
                            : 'bg-[var(--bg-elevated)] border border-[var(--hairline)] text-[var(--fg-primary)] hover:border-[var(--accent)]'
                        }`}
                      >
                        {act.label}
                      </a>
                    ) : (
                      <button
                        key={act.label}
                        type="button"
                        onClick={() => act.copyText && handleCopy(`act-${act.copyText}`, act.copyText)}
                        style={
                          act.accent
                            ? { backgroundColor: 'var(--accent)', color: '#ffffff' }
                            : undefined
                        }
                        className="px-3.5 py-1.5 rounded-full font-semibold hover:opacity-90 transition cursor-pointer inline-flex items-center gap-1.5"
                      >
                        {copiedKey === `act-${act.copyText}` ? (
                          <>
                            <span>Copied</span>
                            <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                              <path d="M3 8.5l3.2 3.2L13 4.8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </>
                        ) : (
                          act.label
                        )}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SMART ARCHITECTURE MATCHER & PROPOSAL EXPORT */}
        {tab === 'jd' && (
          <div className="p-4 sm:p-5 space-y-3.5 max-h-[78vh] overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px]">
              <span className="text-[var(--fg-secondary)]">
                {lang === 'vi'
                  ? 'Dán JD hoặc chọn nhanh 4 kịch bản -> Xếp hạng Top 5 / 64 Hệ Thống & Xuất Đề Xuất Markdown'
                  : 'Paste JD/Brief or pick a preset -> Ranks Top 5 of 64 Live Systems + Markdown Proposal Export'}
              </span>
              <button
                type="button"
                data-testid="btn-load-sample-jd"
                onClick={() => {
                  setJdText(SAMPLE_SENIOR_JD);
                  runJdMatch(SAMPLE_SENIOR_JD);
                }}
                className="px-3 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] hover:border-[var(--accent)] text-[var(--fg-primary)] font-semibold transition cursor-pointer"
              >
                Load Sample Senior AI/Fullstack JD
              </button>
            </div>

            {/* 4 Instant Quick-Brief Presets */}
            <div
              data-testid="arch-brief-presets"
              className="flex flex-wrap gap-1.5 font-mono-tech text-[10.5px]"
            >
              {ARCHITECTURE_BRIEF_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`preset-brief-${preset.id}`}
                  onClick={() => {
                    setJdText(preset.brief);
                    runJdMatch(preset.brief);
                  }}
                  className="px-3 py-1.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline-strong)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--fg-primary)] font-semibold transition cursor-pointer"
                >
                  {lang === 'vi' ? preset.labelVi : preset.labelEn}
                </button>
              ))}
            </div>

            <textarea
              data-testid="jd-textarea"
              rows={3}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste role requirements or project brief (.NET 10, FastAPI, 5,000 RPS, RAG, Zero-Trust SPIFFE, 3D Robotics, K8s...)"
              className="w-full p-3.5 rounded-2xl bg-[var(--bg-panel)] border border-[var(--hairline)] focus:border-[var(--accent)] focus:outline-none font-mono-tech text-xs text-[var(--fg-primary)] placeholder:text-[var(--fg-muted)] resize-none"
            />

            <div className="flex items-center justify-end">
              <button
                type="button"
                data-testid="btn-analyze-jd"
                onClick={() => runJdMatch(jdText)}
                style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                className="px-5 py-2 rounded-full font-mono-tech text-xs font-semibold hover:opacity-90 transition cursor-pointer"
              >
                {lang === 'vi' ? 'Xếp Hạng Top 5 Hệ Thống →' : 'Rank Top 5 Systems & Build Proposal →'}
              </button>
            </div>

            {jdReport && (
              <div
                data-testid="jd-fit-report"
                className="p-4 rounded-2xl bg-[var(--bg-panel)] border border-[var(--hairline)] space-y-4"
              >
                {/* Fit Score + Export Action Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-baseline gap-3">
                    <strong
                      data-testid="jd-fit-score"
                      style={{ color: 'var(--signal-ok)' }}
                      className="font-display text-4xl font-extrabold tabular-nums"
                    >
                      {jdReport.fitScorePct}%
                    </strong>
                    <span className="font-mono-tech text-[11px] uppercase text-[var(--fg-secondary)]">
                      FIT · {jdReport.recommendedCv.titleEn}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 font-mono-tech text-[10.5px]">
                    <button
                      type="button"
                      data-testid="jd-copy-proposal"
                      onClick={() => handleCopy('proposal', jdReport.proposalMarkdown)}
                      style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                      className="px-3 py-1.5 rounded-full font-semibold hover:opacity-90 transition cursor-pointer inline-flex items-center gap-1.5"
                    >
                      {copiedKey === 'proposal' ? (
                        <>
                          <span>Proposal Copied</span>
                          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                            <path d="M3 8.5l3.2 3.2L13 4.8" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </>
                      ) : (
                        'Copy Markdown Proposal'
                      )}
                    </button>

                    <button
                      type="button"
                      data-testid="jd-download-proposal"
                      onClick={() => handleDownloadProposal(jdReport.proposalMarkdown)}
                      className="px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--hairline-strong)] hover:border-[var(--accent)] text-[var(--fg-primary)] font-semibold transition cursor-pointer"
                    >
                      {downloadedProposal ? 'Downloaded .md' : 'Download .md'}
                    </button>

                    <a
                      data-testid="jd-download-cv"
                      href={jdReport.recommendedCv.href}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--hairline)] hover:border-[var(--accent)] text-[var(--fg-primary)] font-semibold transition"
                    >
                      CV PDF ↗
                    </a>

                    <button
                      type="button"
                      data-testid="jd-copy-pitch"
                      onClick={() => handleCopy('pitch', jdReport.tailoredPitch)}
                      className="px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--hairline)] hover:border-[var(--accent)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] font-semibold transition cursor-pointer"
                    >
                      {copiedKey === 'pitch' ? 'Pitch Copied' : 'Copy Pitch'}
                    </button>
                  </div>
                </div>

                {/* Matched Skills Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {jdReport.matchedSkills.map((sk) => (
                    <span
                      key={sk}
                      style={{ color: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
                      className="px-2.5 py-1 rounded-full font-mono-tech text-[10.5px] font-semibold"
                    >
                      {sk}
                    </span>
                  ))}
                </div>

                {/* Top 5 Ranked Proven Live Systems from 64-System Catalog */}
                <div className="pt-2.5 border-t border-[var(--hairline)] space-y-2">
                  <div className="flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
                    <span>
                      {lang === 'vi'
                        ? 'Top 5 Hệ Thống Live Tương Đồng Nhất (Trong 64 Hệ Thống)'
                        : 'Top 5 Proven Live Reference Systems (Ranked from 64-System Catalog)'}
                    </span>
                    <span>VERIFIED CI</span>
                  </div>

                  <div data-testid="jd-top5-systems" className="space-y-1.5">
                    {jdReport.topSystems.map((match, idx) => (
                      <div
                        key={match.work.id}
                        data-testid={`jd-ranked-system-${idx + 1}`}
                        className="px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--hairline)] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 font-mono-tech text-[11px]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            style={{ color: 'var(--accent)' }}
                            className="font-bold shrink-0 tabular-nums"
                          >
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--fg-primary)] truncate">
                              {match.work.title}{' '}
                              <span className="text-[10px] font-normal text-[var(--fg-muted)]">
                                ({match.work.version})
                              </span>
                            </div>
                            <div className="text-[10px] text-[var(--fg-secondary)] truncate">
                              {match.work.highlightMetric}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 text-[10px]">
                          <span
                            style={{ color: 'var(--signal-ok)' }}
                            className="px-2 py-0.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] font-bold tabular-nums"
                          >
                            {match.scorePct}%
                          </span>
                          <span className="hidden md:inline px-2 py-0.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] text-[var(--fg-secondary)] tabular-nums">
                            {match.work.ciBadge}
                          </span>
                          {onInspectWork && (
                            <button
                              type="button"
                              onClick={() => {
                                tactileAudio.playLatch();
                                onClose();
                                onInspectWork(match.work.id);
                              }}
                              className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline-strong)] hover:border-[var(--accent)] text-[var(--fg-primary)] font-semibold transition cursor-pointer"
                            >
                              Live Inspect
                            </button>
                          )}
                          <a
                            href={match.work.liveUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-1 rounded-full border border-[var(--hairline)] text-[var(--fg-secondary)] hover:text-[var(--accent)] transition"
                          >
                            ↗
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
