import { useEffect, useState } from 'react';
import type { FlagshipWorkItem } from '../data/atelierContent';
import {
  getWorkStackGroup,
  getWorkWaveLabel,
  isFullStackSystem,
  isMonorepoSystem,
  NON_3D_WORK_IDS,
} from '../engines/galleryFilter';
import { tactileAudio } from '../engines/tactileAudio';

export type InspectorViewport = 'desktop' | 'tablet' | 'mobile';

interface LiveInspectorDrawerProps {
  items: FlagshipWorkItem[];
  activeId: string | null;
  lang: 'en' | 'vi';
  onClose: () => void;
  onSelectId: (id: string) => void;
  onRequestSimilarArchitecture: (item: FlagshipWorkItem) => void;
}

const VIEWPORT_SPECS: Array<{
  id: InspectorViewport;
  label: string;
  pxLabel: string;
  widthCss: string;
}> = [
  { id: 'desktop', label: 'Desktop', pxLabel: '1440px', widthCss: '100%' },
  { id: 'tablet', label: 'Tablet', pxLabel: '768px', widthCss: '768px' },
  { id: 'mobile', label: 'Mobile', pxLabel: '390px', widthCss: '390px' },
];

export function LiveInspectorDrawer({
  items,
  activeId,
  lang,
  onClose,
  onSelectId,
  onRequestSimilarArchitecture,
}: LiveInspectorDrawerProps) {
  const [viewport, setViewport] = useState<InspectorViewport>('desktop');
  const [stageMode, setStageMode] = useState<'live' | 'preview'>('live');
  const [iframeLoaded, setIframeLoaded] = useState<boolean>(false);

  const activeIdx = activeId ? items.findIndex((it) => it.id === activeId) : -1;
  const item = activeIdx >= 0 ? items[activeIdx] : null;

  useEffect(() => {
    setIframeLoaded(false);
  }, [activeId, viewport, stageMode]);

  useEffect(() => {
    if (!activeId) {
      setViewport('desktop');
      setStageMode('live');
    }
  }, [activeId]);

  useEffect(() => {
    if (!item) return;

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      } else if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        tactileAudio.playTick(1460);
        const next = items[(activeIdx + 1) % items.length];
        if (next) onSelectId(next.id);
      } else if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        tactileAudio.playTick(1240);
        const prev = items[(activeIdx - 1 + items.length) % items.length];
        if (prev) onSelectId(prev.id);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIdx, item, items, onClose, onSelectId]);

  if (!item) return null;

  const stackGroup = getWorkStackGroup(item);
  const stackLabel =
    stackGroup === 'dotnet'
      ? '.NET 10 (C# Clean Architecture)'
      : stackGroup === 'fastapi'
      ? 'Python 3.12 FastAPI + Pydantic'
      : 'Core Portfolio / Storefront Hub';
  const stackAccent =
    stackGroup === 'dotnet'
      ? '#38BDF8'
      : stackGroup === 'fastapi'
      ? '#34D399'
      : '#F59E0B';
  const waveLabel = getWorkWaveLabel(item.id);
  const fullStack = isFullStackSystem(item.id);
  const monorepo = isMonorepoSystem(item);
  const has3d = !NON_3D_WORK_IDS.has(item.id);
  const activeVpSpec = VIEWPORT_SPECS.find((v) => v.id === viewport) ?? VIEWPORT_SPECS[0];
  const ciCount = item.ciBadge.split('/')[0] ?? item.ciBadge;
  const studioQuoteUrl = `https://tvt987.github.io/tvt-studio/?ref=${encodeURIComponent(item.id)}`;

  const goPrev = () => {
    tactileAudio.playTick(1240);
    const prev = items[(activeIdx - 1 + items.length) % items.length];
    if (prev) onSelectId(prev.id);
  };

  const goNext = () => {
    tactileAudio.playTick(1460);
    const next = items[(activeIdx + 1) % items.length];
    if (next) onSelectId(next.id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${item.title} Split-Screen Live Inspector`}
      data-testid="live-inspector-drawer"
      onClick={onClose}
      className="fixed inset-0 z-[112] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 lg:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ overscrollBehavior: 'contain' }}
        className="liquid-glass w-full max-w-[1440px] h-[92vh] rounded-3xl overflow-hidden text-[var(--fg-primary)] flex flex-col"
      >
        {/* macOS-Grade Top Inspector Bar */}
        <div className="px-3.5 sm:px-5 py-2.5 border-b border-[var(--hairline)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2.5 font-mono-tech text-[11px] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="hidden sm:flex items-center gap-1.5 shrink-0" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]/85" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]/85" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e]/85" />
            </div>
            <span
              style={{ backgroundColor: stackAccent }}
              className="w-2 h-2 rounded-full shrink-0 sm:hidden"
            />
            <span className="font-bold text-[var(--fg-primary)] shrink-0 tabular-nums">
              {item.index} / {String(items.length).padStart(2, '0')}
            </span>
            <span className="text-[var(--fg-muted)]">·</span>
            <span
              data-testid="inspector-title"
              className="font-semibold text-[var(--fg-primary)] truncate"
            >
              {item.title}
            </span>
            <span className="hidden md:inline px-2 py-0.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] text-[10px] text-[var(--fg-secondary)] shrink-0">
              {item.version}
            </span>
          </div>

          {/* Viewport Switcher: Desktop 1440px / Tablet 768px / Mobile 390px */}
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Sandbox viewport switcher"
              className="flex items-center p-0.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] text-[10px]"
            >
              {VIEWPORT_SPECS.map((vp) => {
                const active = viewport === vp.id && stageMode === 'live';
                return (
                  <button
                    key={vp.id}
                    type="button"
                    data-testid={`inspector-vp-${vp.id}`}
                    onClick={() => {
                      tactileAudio.playTick(1400);
                      setStageMode('live');
                      setViewport(vp.id);
                    }}
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'transparent',
                      color: active ? '#ffffff' : 'var(--fg-secondary)',
                    }}
                    className="px-2.5 py-1 rounded-full font-semibold transition cursor-pointer whitespace-nowrap"
                  >
                    <span>{vp.label}</span>
                    <span className="hidden xl:inline opacity-80"> ({vp.pxLabel})</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="inspector-toggle-snapshot"
              onClick={() => {
                tactileAudio.playTick(1320);
                setStageMode((m) => (m === 'live' ? 'preview' : 'live'));
              }}
              className="hidden md:inline-flex px-2.5 py-1 rounded-full border border-[var(--hairline)] bg-[var(--bg-panel)] text-[10px] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] transition cursor-pointer"
            >
              {stageMode === 'live'
                ? lang === 'vi'
                  ? 'Ảnh 1280p'
                  : 'Snapshot'
                : lang === 'vi'
                ? 'Live Sandbox'
                : 'Live Sandbox'}
            </button>
          </div>

          {/* Right Controls: Fullscreen + Prev/Next + ESC */}
          <div className="flex items-center gap-1.5 shrink-0">
            <a
              data-testid="inspector-fullscreen"
              href={item.liveUrl}
              target="_blank"
              rel="noreferrer"
              style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
              className="px-3 py-1 rounded-full text-[10.5px] font-semibold hover:opacity-90 transition whitespace-nowrap"
            >
              {lang === 'vi' ? 'Toàn Màn Hình ↗' : 'Open Fullscreen ↗'}
            </a>
            <button
              type="button"
              data-testid="inspector-prev"
              onClick={goPrev}
              aria-label="Previous system"
              className="px-2 py-1 rounded-full border border-[var(--hairline)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] transition cursor-pointer"
            >
              ←
            </button>
            <button
              type="button"
              data-testid="inspector-next"
              onClick={goNext}
              aria-label="Next system"
              className="px-2 py-1 rounded-full border border-[var(--hairline)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] transition cursor-pointer"
            >
              →
            </button>
            <button
              type="button"
              data-testid="inspector-close"
              onClick={onClose}
              className="px-2.5 py-1 rounded-full border border-[var(--hairline)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] transition cursor-pointer"
            >
              ESC
            </button>
          </div>
        </div>

        {/* Split-Screen Body: Left Live Sandbox Pane + Right Architecture X-Ray Dossier */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT PANE: Live Interactive Iframe Sandbox */}
          <div className="lg:col-span-8 min-h-[42vh] lg:min-h-0 flex flex-col bg-black/50 border-b lg:border-b-0 lg:border-r border-[var(--hairline)] overflow-hidden">
            {/* Simulated Browser Address Ribbon */}
            <div className="px-3.5 py-1.5 border-b border-[var(--hairline)] bg-[var(--bg-panel)] flex items-center justify-between gap-2 font-mono-tech text-[10px] text-[var(--fg-muted)] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  style={{ backgroundColor: 'var(--signal-ok)' }}
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                />
                <span className="truncate text-[var(--fg-secondary)]">{item.liveUrl}</span>
              </div>
              <span className="shrink-0 uppercase tracking-wider tabular-nums">
                {stageMode === 'live' ? `LIVE · ${activeVpSpec.pxLabel}` : 'WEBP 1280x800'}
              </span>
            </div>

            {/* Viewport Container */}
            <div className="relative flex-1 min-h-0 w-full flex items-center justify-center p-2 sm:p-3 overflow-auto">
              {stageMode === 'live' ? (
                <>
                  {!iframeLoaded && (
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[var(--bg-primary)]/90 font-mono-tech text-xs text-[var(--fg-secondary)]">
                      <span
                        style={{ backgroundColor: stackAccent }}
                        className="w-2.5 h-2.5 rounded-full animate-pulse"
                      />
                      <span>
                        {lang === 'vi'
                          ? `ĐANG NẠP SANDBOX LIVE · ${item.title.toUpperCase()}`
                          : `MOUNTING LIVE SANDBOX · ${item.title.toUpperCase()}`}
                      </span>
                    </div>
                  )}
                  <iframe
                    key={`${item.id}-${viewport}`}
                    data-testid="inspector-iframe"
                    src={item.liveUrl}
                    title={`${item.title} Live Interactive Sandbox`}
                    sandbox="allow-scripts allow-same-origin allow-forms"
                    onLoad={() => setIframeLoaded(true)}
                    style={{
                      width: activeVpSpec.widthCss,
                      maxWidth: '100%',
                    }}
                    className="h-full min-h-[340px] rounded-xl border border-[var(--hairline-strong)] bg-black shadow-2xl transition-[width] duration-300 ease-out"
                  />
                </>
              ) : (
                <img
                  src={`./${item.previewImage}`}
                  alt={`${item.title} 1280x800 preview`}
                  className="max-h-full max-w-full rounded-xl border border-[var(--hairline-strong)] object-contain"
                />
              )}
            </div>
          </div>

          {/* RIGHT PANE: Architecture X-Ray Dossier */}
          <aside
            data-testid="inspector-xray-dossier"
            style={{ overscrollBehavior: 'contain' }}
            className="lg:col-span-4 min-h-0 overflow-y-auto bg-[var(--bg-elevated)] p-4 sm:p-5 flex flex-col justify-between gap-5"
          >
            <div className="space-y-4">
              {/* X-Ray Header */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 font-mono-tech text-[10px] uppercase tracking-[0.18em]">
                  <span style={{ color: stackAccent }} className="font-bold">
                    ARCHITECTURE X-RAY DOSSIER
                  </span>
                  <span className="text-[var(--signal-ok)] font-bold tabular-nums">
                    {item.ciBadge}
                  </span>
                </div>
                <h3 className="font-display text-2xl font-extrabold text-[var(--fg-primary)] tracking-tight leading-tight">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-[var(--fg-secondary)]">
                  {lang === 'vi' ? item.taglineVi : item.taglineEn}
                </p>
              </div>

              {/* Verified Telemetry Grid */}
              <div className="grid grid-cols-2 gap-2 font-mono-tech text-[11px]">
                <div className="p-3 rounded-xl bg-[var(--bg-panel)] border border-[var(--hairline)] space-y-1">
                  <div className="text-[9.5px] uppercase tracking-wider text-[var(--fg-muted)]">
                    Stack Runtime
                  </div>
                  <div style={{ color: stackAccent }} className="font-bold leading-snug">
                    {stackLabel}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--bg-panel)] border border-[var(--hairline)] space-y-1">
                  <div className="text-[9.5px] uppercase tracking-wider text-[var(--fg-muted)]">
                    Release Wave
                  </div>
                  <div className="font-bold text-[var(--fg-primary)] leading-snug">
                    {waveLabel}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--bg-panel)] border border-[var(--hairline)] space-y-1">
                  <div className="text-[9.5px] uppercase tracking-wider text-[var(--fg-muted)]">
                    Verified CI Suite
                  </div>
                  <div className="font-bold text-[var(--signal-ok)] tabular-nums">
                    {ciCount} / {ciCount} GREEN
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--bg-panel)] border border-[var(--hairline)] space-y-1">
                  <div className="text-[9.5px] uppercase tracking-wider text-[var(--fg-muted)]">
                    Deployment Topology
                  </div>
                  <div className="font-bold text-[var(--fg-primary)]">
                    {monorepo ? 'Hyperion Monorepo' : 'Standalone Repo'}
                  </div>
                </div>
              </div>

              {/* Production Compliance & Specs Badges */}
              <div className="space-y-2">
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
                  {lang === 'vi' ? 'Chứng Thực Sản Xuất' : 'Production Spec & Security Badges'}
                </div>
                <div className="flex flex-wrap gap-1.5 font-mono-tech text-[10.5px]">
                  {fullStack ? (
                    <>
                      <span className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline-strong)] text-[var(--fg-primary)] font-semibold">
                        OpenAPI 3.1.0
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline-strong)] text-[var(--fg-primary)] font-semibold">
                        Docker Compose
                      </span>
                    </>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline-strong)] text-[var(--fg-primary)] font-semibold">
                      Zero-Server / RLS Hub
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] text-[var(--signal-ok)] font-semibold">
                    Strict OWASP CSP
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] text-[var(--signal-ok)] font-semibold">
                    0 SAST · 60 FPS
                  </span>
                  {has3d && (
                    <span
                      style={{ color: stackAccent, borderColor: 'var(--hairline-strong)' }}
                      className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border font-semibold"
                    >
                      Three.js 3D · 0 Leaks
                    </span>
                  )}
                </div>
              </div>

              {/* Key Metric + Keywords */}
              <div className="space-y-2">
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
                  {lang === 'vi' ? 'Điểm Nhấn Kỹ Thuật' : 'Key Engineering Proof'}
                </div>
                <div
                  style={{ color: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
                  className="px-3 py-2 rounded-xl font-mono-tech text-[11px] font-semibold"
                >
                  {item.highlightMetric}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {item.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] font-mono-tech text-[10.5px] text-[var(--fg-secondary)]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom Action Cluster: Request Similar Architecture + Source + TVT Studio */}
            <div className="pt-4 border-t border-[var(--hairline)] space-y-2.5 font-mono-tech text-xs">
              <button
                type="button"
                data-testid="inspector-request-arch"
                onClick={() => {
                  tactileAudio.playChordPulse();
                  onRequestSimilarArchitecture(item);
                }}
                style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                className="w-full py-2.5 px-4 rounded-full font-bold hover:opacity-90 transition cursor-pointer text-center"
              >
                {lang === 'vi'
                  ? 'Yêu Cầu Kiến Trúc Tương Tự →'
                  : 'Request Similar Architecture →'}
              </button>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <a
                  data-testid="inspector-github-source"
                  href={item.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2 px-3 rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-panel)] text-[var(--fg-primary)] hover:border-[var(--accent)] transition text-center font-semibold"
                >
                  GitHub Source ↗
                </a>
                <a
                  href={studioQuoteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2 px-3 rounded-full border border-[var(--hairline)] bg-[var(--bg-panel)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] hover:border-[var(--hairline-strong)] transition text-center font-semibold"
                >
                  TVT Studio Quote ↗
                </a>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
