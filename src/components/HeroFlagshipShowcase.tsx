import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ECOSYSTEM_MANIFEST,
  VERIFIED_API_BENCHMARKS,
  type FlagshipWorkItem,
} from '../data/atelierContent';
import { BRIDGE_ACTIVITY_PHASES } from '../engines/hyperionActivityDirector';
import { hyperionAudioFoley } from '../engines/hyperionAudioFoley';
import { tactileAudio } from '../engines/tactileAudio';
import type { AtelierTheme } from '../engines/themeTransition';
import type { HeroStageMode } from './HeroShowcaseStage3D';

const HeroShowcaseStage3D = lazy(() =>
  import('./HeroShowcaseStage3D').then((m) => ({ default: m.HeroShowcaseStage3D }))
);

interface HeroFlagshipShowcaseProps {
  works: FlagshipWorkItem[];
  lang: 'en' | 'vi';
  theme?: AtelierTheme;
  onInspect: (workId: string) => void;
}

const WAVE11_CHAMPION_IDS = [
  'aurora-fusion-tokamak',
  'vortex-cfd-aero',
  'chronos-horology',
  'velox-ev-motors',
  'aeroforge-digital-twin',
  'helix-protein-forge',
  'atlas-rail-etcs',
  'kinetix-proptech',
  'aether-acoustics',
  'stratos-drone-swarm',
  'helios-climate-grid',
  'gridpulse-vpp-energy',
];

export function HeroFlagshipShowcase({
  works,
  lang,
  theme = 'obsidian',
  onInspect,
}: HeroFlagshipShowcaseProps) {
  const featured = useMemo(
    () =>
      WAVE11_CHAMPION_IDS.map((id) => works.find((w) => w.id === id)).filter(
        (w): w is FlagshipWorkItem => Boolean(w)
      ),
    [works]
  );

  const [stageMode, setStageMode] = useState<HeroStageMode>('monoliths');
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedBenchIdx, setSelectedBenchIdx] = useState(0);
  const [bridgePhaseIndex, setBridgePhaseIndex] = useState<0 | 1 | 2 | 3>(0);
  const [bridgeAutoCycle, setBridgeAutoCycle] = useState(false);
  const [bridgeGuidedTour, setBridgeGuidedTour] = useState(false);
  const [bridgeSoundEnabled, setBridgeSoundEnabled] = useState<boolean>(() =>
    hyperionAudioFoley.isEnabled()
  );

  useEffect(() => {
    return hyperionAudioFoley.subscribe(setBridgeSoundEnabled);
  }, []);

  const current = featured[activeIndex] ?? works[0];
  const activeBench = VERIFIED_API_BENCHMARKS[selectedBenchIdx] ?? VERIFIED_API_BENCHMARKS[0];
  const activeBridgePhase = BRIDGE_ACTIVITY_PHASES[bridgePhaseIndex] ?? BRIDGE_ACTIVITY_PHASES[0];

  if (!current) return null;

  const handleSelectBridgePhase = (nextIdx: 0 | 1 | 2 | 3) => {
    tactileAudio.playTick(1460);
    setBridgePhaseIndex(nextIdx);
    setBridgeAutoCycle(false);
    if (stageMode !== 'monoliths') {
      setStageMode('monoliths');
    }
    hyperionAudioFoley.playPhaseTransition(nextIdx);
  };

  const handleToggleAutoCycle = () => {
    tactileAudio.playLatch();
    const next = !bridgeAutoCycle;
    setBridgeAutoCycle(next);
    if (next && stageMode !== 'monoliths') {
      setStageMode('monoliths');
    }
  };

  const handleToggleGuidedTour = () => {
    tactileAudio.playLatch();
    const next = !bridgeGuidedTour;
    setBridgeGuidedTour(next);
    if (next && stageMode !== 'monoliths') {
      setStageMode('monoliths');
    }
    hyperionAudioFoley.playTourToggle(next);
  };

  const handleToggleBridgeSound = () => {
    const next = hyperionAudioFoley.toggle();
    setBridgeSoundEnabled(next);
  };

  const handleSwitchMode = (next: HeroStageMode) => {
    if (next === stageMode) return;
    tactileAudio.playLatch();
    if (next === 'api') {
      const matchedIdx = VERIFIED_API_BENCHMARKS.findIndex(
        (b) => b.workId === current.id
      );
      if (matchedIdx >= 0) {
        setSelectedBenchIdx(matchedIdx);
      }
    }
    setStageMode(next);
  };

  return (
    <div
      data-testid="hero-flagship-showcase"
      className="rounded-3xl bg-[var(--bg-elevated)] border border-[var(--hairline-strong)] overflow-hidden shadow-[var(--card-shadow)] flex flex-col"
    >
      {/* Top Minimal Chrome + Persistent WebGL2 3-Mode Stage Switcher */}
      <div className="px-3.5 sm:px-4 py-2.5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-panel)]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            style={{ backgroundColor: 'var(--signal-ok)' }}
            className="w-2 h-2 rounded-full shrink-0"
          />
          <span className="font-mono-tech text-[11px] font-semibold text-[var(--fg-primary)] truncate">
            {stageMode === 'api'
              ? `${activeBench.service} · ${activeBench.runtime} · ${activeBench.p50Ms}ms`
              : stageMode === 'galaxy'
              ? lang === 'vi'
                ? `${ECOSYSTEM_MANIFEST.totalLiveWorks} App Live · Thiên Hà 3D`
                : `${ECOSYSTEM_MANIFEST.totalLiveWorks} Live Apps · 3D Orrery`
              : `${current.title} · ${current.version}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="bridge-sound-toggle"
            aria-pressed={bridgeSoundEnabled}
            onClick={handleToggleBridgeSound}
            style={{
              backgroundColor: bridgeSoundEnabled ? 'var(--accent)' : 'var(--bg-primary)',
              color: bridgeSoundEnabled ? '#ffffff' : 'var(--fg-secondary)',
              borderColor: bridgeSoundEnabled ? 'transparent' : 'var(--hairline-strong)',
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-mono-tech text-[10px] font-semibold whitespace-nowrap transition cursor-pointer"
          >
            <svg
              width="11"
              height="11"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                d="M2.5 6H5.5L9 3V13L5.5 10H2.5V6Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              {bridgeSoundEnabled ? (
                <path
                  d="M11.5 5.2C12.5 6.1 12.5 9.9 11.5 10.8M13.5 3.6C15.2 5.4 15.2 10.6 13.5 12.4"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M11.5 6L14.5 10M14.5 6L11.5 10"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              )}
            </svg>
            <span>
              {lang === 'vi'
                ? bridgeSoundEnabled
                  ? 'Âm: BẬT'
                  : 'Âm: TẮT'
                : bridgeSoundEnabled
                ? 'Sound: ON'
                : 'Sound: OFF'}
            </span>
          </button>

          <div
            role="tablist"
            aria-label={
              lang === 'vi'
                ? 'Chế độ sân khấu WebGL2'
                : 'WebGL2 hero stage mode switcher'
            }
            className="flex items-center p-0.5 rounded-full bg-[var(--bg-primary)] border border-[var(--hairline-strong)] font-mono-tech text-[10px] shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={stageMode === 'monoliths'}
              data-testid="hero-mode-live"
              onClick={() => handleSwitchMode('monoliths')}
              style={{
                backgroundColor:
                  stageMode === 'monoliths' ? 'var(--fg-primary)' : 'transparent',
                color:
                  stageMode === 'monoliths'
                    ? 'var(--bg-primary)'
                    : 'var(--fg-secondary)',
              }}
              className="px-2.5 py-1 rounded-full font-semibold whitespace-nowrap transition cursor-pointer"
            >
              {lang === 'vi' ? '3D Monolith' : 'Monoliths'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={stageMode === 'galaxy'}
              data-testid="hero-mode-galaxy"
              onClick={() => handleSwitchMode('galaxy')}
              style={{
                backgroundColor:
                  stageMode === 'galaxy' ? 'var(--fg-primary)' : 'transparent',
                color:
                  stageMode === 'galaxy'
                    ? 'var(--bg-primary)'
                    : 'var(--fg-secondary)',
              }}
              className="px-2.5 py-1 rounded-full font-semibold whitespace-nowrap transition cursor-pointer"
            >
              {lang === 'vi'
                ? `${ECOSYSTEM_MANIFEST.totalLiveWorks} Sao 3D`
                : `${ECOSYSTEM_MANIFEST.totalLiveWorks}-Star`}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={stageMode === 'api'}
              data-testid="hero-mode-api"
              onClick={() => handleSwitchMode('api')}
              style={{
                backgroundColor:
                  stageMode === 'api' ? 'var(--accent)' : 'transparent',
                color: stageMode === 'api' ? '#ffffff' : 'var(--fg-secondary)',
              }}
              className="px-2.5 py-1 rounded-full font-semibold whitespace-nowrap transition cursor-pointer"
            >
              {lang === 'vi' ? 'API Proof' : 'API Proof'}
            </button>
          </div>
        </div>
      </div>

      {/* ONE Persistent Three.js WebGL2 Hero Stage (Zero static <img> overlay!) */}
      <div className="relative w-full h-[296px] sm:h-[316px] 2xl:h-[366px] overflow-hidden bg-[#080a10] border-b border-[var(--hairline)]">
        <Suspense
          fallback={
            <div className="w-full h-full flex items-center justify-center bg-[#080a10] font-mono-tech text-[11px] text-[#9c9ca6]">
              {lang === 'vi'
                ? 'Đang khởi tạo WebGL2 Lõi Gyroscope Command Bridge...'
                : 'Initializing WebGL2 Hyperion Neural-Core Command Bridge...'}
            </div>
          }
        >
          <HeroShowcaseStage3D
            works={works}
            featured={featured}
            activeIndex={activeIndex}
            stageMode={stageMode}
            selectedBenchIdx={selectedBenchIdx}
            theme={theme}
            lang={lang}
            bridgePhaseIndex={bridgePhaseIndex}
            bridgeAutoCycle={bridgeAutoCycle}
            bridgeGuidedTour={bridgeGuidedTour}
            onBridgePhaseChange={(nextIdx) => setBridgePhaseIndex(nextIdx)}
            onSelectFeaturedIndex={(idx) => {
              tactileAudio.playTick(1380);
              setActiveIndex(idx);
            }}
            onSelectAnyWork={(workId) => {
              tactileAudio.playLatch();
              onInspect(workId);
            }}
            onSelectBenchIdx={(idx) => {
              tactileAudio.playTick(1440);
              setSelectedBenchIdx(idx);
            }}
          />
        </Suspense>

        {/* Crisp Solid Top-Right Verified CI Pill */}
        <div className="absolute top-3 right-3 pointer-events-none">
          <span className="px-2.5 py-1 rounded-full bg-[#090b10]/90 border border-white/15 font-mono-tech text-[10px] font-semibold text-[#22c55e]">
            {stageMode === 'api'
              ? `HTTP 200 · P50 ${activeBench.p50Ms}ms`
              : current.ciBadge}
          </span>
        </div>

        {/* Bottom-Right Direct Action Pills (Solid surface, zero!) */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onInspect(stageMode === 'api' ? activeBench.workId : current.id)}
            className="px-3 py-1.5 rounded-full bg-[#090b10]/92 hover:bg-black text-white border border-white/25 font-mono-tech text-[10.5px] font-semibold whitespace-nowrap transition cursor-pointer"
          >
            {lang === 'vi' ? 'Xem Live' : 'Inspect'}
          </button>
          <a
            href={stageMode === 'api' ? activeBench.liveUrl : current.liveUrl}
            target="_blank"
            rel="noreferrer"
            style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
            className="px-3 py-1.5 rounded-full font-mono-tech text-[10.5px] font-semibold shadow-md whitespace-nowrap hover:opacity-90 transition"
          >
            {lang === 'vi' ? 'Mở App ↗' : 'Open Live ↗'}
          </a>
        </div>
      </div>

      {/* Wave 19 Compact 4-Phase Living Command Bridge Choreography + Auto + Guided Tour Bar */}
      <div
        data-testid="bridge-choreography-bar"
        className="px-3 sm:px-3.5 py-2 border-b border-[var(--hairline)] bg-[var(--bg-panel)] flex flex-col gap-1.5 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
          <div
            role="group"
            aria-label={
              lang === 'vi'
                ? 'Điều phối 4 pha Trạm Chỉ Huy 68 Hệ Thống'
                : '4-Phase Living 68-System Command Bridge Choreography'
            }
            className="flex flex-wrap items-center gap-1 min-w-0"
          >
            {BRIDGE_ACTIVITY_PHASES.map((phase) => {
              const isSelected = stageMode === 'monoliths' && bridgePhaseIndex === phase.index;
              return (
                <button
                  key={phase.id}
                  type="button"
                  data-testid={`bridge-phase-${phase.index}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectBridgePhase(phase.index)}
                  style={{
                    backgroundColor: isSelected ? 'var(--fg-primary)' : 'var(--bg-primary)',
                    color: isSelected ? 'var(--bg-primary)' : 'var(--fg-secondary)',
                    borderColor: isSelected ? phase.accentHex : 'var(--hairline)',
                  }}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full border font-mono-tech text-[10px] font-semibold whitespace-nowrap transition cursor-pointer"
                >
                  <span
                    style={{ backgroundColor: phase.accentHex }}
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                  />
                  <span>{lang === 'vi' ? phase.labelVi : phase.labelEn}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0 font-mono-tech text-[10px]">
            <button
              type="button"
              data-testid="bridge-auto-toggle"
              aria-pressed={bridgeAutoCycle}
              onClick={handleToggleAutoCycle}
              style={{
                backgroundColor: bridgeAutoCycle ? 'var(--accent)' : 'var(--bg-primary)',
                color: bridgeAutoCycle ? '#ffffff' : 'var(--fg-secondary)',
                borderColor: bridgeAutoCycle ? 'transparent' : 'var(--hairline-strong)',
              }}
              className="px-2 py-1 rounded-full border font-semibold whitespace-nowrap transition cursor-pointer"
            >
              {lang === 'vi'
                ? bridgeAutoCycle
                  ? 'Tự Động: BẬT'
                  : 'Tự Động: TẮT'
                : bridgeAutoCycle
                ? 'Auto: ON'
                : 'Auto: OFF'}
            </button>
            <button
              type="button"
              data-testid="bridge-tour-toggle"
              aria-pressed={bridgeGuidedTour}
              onClick={handleToggleGuidedTour}
              style={{
                backgroundColor: bridgeGuidedTour ? '#0284c7' : 'var(--bg-primary)',
                color: bridgeGuidedTour ? '#ffffff' : 'var(--fg-secondary)',
                borderColor: bridgeGuidedTour ? 'transparent' : 'var(--hairline-strong)',
              }}
              className="px-2 py-1 rounded-full border font-semibold whitespace-nowrap transition cursor-pointer"
            >
              {lang === 'vi'
                ? bridgeGuidedTour
                  ? 'Tour 3D: BẬT'
                  : 'Tour 3D: TẮT'
                : bridgeGuidedTour
                ? 'Tour: ON'
                : 'Tour: OFF'}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 font-mono-tech text-[10px] text-[var(--fg-muted)] min-w-0">
          <span data-testid="bridge-phase-caption" className="truncate">
            {bridgeGuidedTour
              ? lang === 'vi'
                ? activeBridgePhase.tourCaptionVi
                : activeBridgePhase.tourCaptionEn
              : lang === 'vi'
              ? activeBridgePhase.statusVi
              : activeBridgePhase.statusEn}
          </span>
          <span
            style={{ color: activeBridgePhase.accentHex }}
            className="font-semibold whitespace-nowrap shrink-0"
          >
            {activeBridgePhase.consoleMetricA}
          </span>
        </div>
      </div>

      {/* Bottom Interactive Champion Carousel OR Live API Telemetry Deck */}
      <div className="p-3 sm:p-3.5 flex flex-col justify-between gap-2">
        {stageMode === 'api' ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px]">
              <span className="font-semibold text-[var(--fg-primary)]">
                {activeBench.endpoint}
              </span>
              <span style={{ color: 'var(--signal-ok)' }} className="font-semibold tabular-nums">
                P50 {activeBench.p50Ms}ms · P95 {activeBench.p95Ms}ms · P99 {activeBench.p99Ms}ms
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Verified API benchmarks">
              {VERIFIED_API_BENCHMARKS.map((b, idx) => {
                const isActive = idx === selectedBenchIdx;
                return (
                  <button
                    key={b.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      tactileAudio.playTick(1420);
                      setSelectedBenchIdx(idx);
                    }}
                    style={{
                      backgroundColor: isActive ? 'var(--accent)' : 'var(--bg-panel)',
                      color: isActive ? '#ffffff' : 'var(--fg-secondary)',
                      borderColor: isActive ? 'transparent' : 'var(--hairline)',
                    }}
                    className="px-2.5 py-1 rounded-full border font-mono-tech text-[10px] font-semibold whitespace-nowrap transition cursor-pointer"
                  >
                    {b.service} ({b.p50Ms}ms)
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[var(--fg-secondary)] line-clamp-2 leading-relaxed">
              {lang === 'vi' ? current.taglineVi : current.taglineEn}
            </p>
            <div
              className="flex flex-wrap gap-1.5"
              role="tablist"
              aria-label="Wave 11 AAA Champions"
            >
              {featured.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      tactileAudio.playTick(1380);
                      setActiveIndex(idx);
                      if (stageMode !== 'monoliths') setStageMode('monoliths');
                    }}
                    style={{
                      backgroundColor: isActive ? 'var(--fg-primary)' : 'var(--bg-panel)',
                      color: isActive ? 'var(--bg-primary)' : 'var(--fg-secondary)',
                      borderColor: isActive ? 'transparent' : 'var(--hairline)',
                    }}
                    className="px-2.5 py-1 rounded-full border font-mono-tech text-[10px] font-semibold whitespace-nowrap transition cursor-pointer"
                  >
                    {item.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[10.5px] text-[var(--fg-muted)]">
          <span>Wave 11 AAA · Ex-Con Cung · 700+ Stores · 5,000+ RPS</span>
          <a
            href="https://tvt987.github.io/tvt-studio/"
            target="_blank"
            rel="noreferrer"
            className="text-[var(--accent)] font-semibold hover:underline"
          >
            TVT Studio {ECOSYSTEM_MANIFEST.studioVersion} ↗
          </a>
        </div>
      </div>
    </div>
  );
}
