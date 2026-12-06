import { startTransition, useEffect, useMemo, useState } from 'react';
import {
  buildCascadeDeepLink,
  DEFAULT_CASCADE_INPUT,
  encodeCascadeState,
  evaluateFederatedCascade,
  readInitialCascadeFromUrl,
  type CascadeScenarioInput,
  type ImoCiiRating,
} from '../engines/federatedCascadeKernel';
import { tactileAudio } from '../engines/tactileAudio';

interface GlobalCrisisWarRoomDrawerProps {
  open: boolean;
  lang: 'en' | 'vi';
  onClose: () => void;
}

const CII_COLORS: Record<ImoCiiRating, string> = {
  A: '#22c55e',
  B: '#84cc16',
  C: '#f59e0b',
  D: '#f97316',
  E: '#ef4444',
};

export function GlobalCrisisWarRoomDrawer({
  open,
  lang,
  onClose,
}: GlobalCrisisWarRoomDrawerProps) {
  const [input, setInput] = useState<CascadeScenarioInput>(() => readInitialCascadeFromUrl().state);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const cascade = useMemo(() => evaluateFederatedCascade(input), [input]);

  if (!open) return null;

  const updateField = <K extends keyof CascadeScenarioInput>(key: K, val: CascadeScenarioInput[K]) => {
    startTransition(() => {
      setInput((prev) => ({ ...prev, [key]: val }));
    });
  };

  const handleCopyShareLink = () => {
    const token = encodeCascadeState(input);
    const url = `${window.location.origin}${window.location.pathname}?cascade=${encodeURIComponent(token)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    tactileAudio.playLatch();
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleReset = () => {
    tactileAudio.playTick(1320);
    startTransition(() => {
      setInput({ ...DEFAULT_CASCADE_INPUT });
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === 'vi'
          ? 'Phòng Tác Chiến Liên Hợp 4 Miền Hyperion v20.0'
          : 'Hyperion v20.0 4-Domain Crisis War-Room'
      }
      data-testid="crisis-war-room-drawer"
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-black/75 flex justify-end"
    >
      <aside
        onClick={(ev) => ev.stopPropagation()}
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderLeft: '1px solid var(--hairline-strong)',
          overscrollBehavior: 'contain',
        }}
        className="w-full max-w-[680px] h-full overflow-y-auto p-5 sm:p-6 flex flex-col gap-5 text-[var(--fg-primary)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-3.5 border-b border-[var(--hairline)]">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 font-mono-tech text-[10.5px] uppercase tracking-[0.18em] text-[var(--accent)] font-bold">
              <span
                style={{ backgroundColor: input.redSeaCrisisActive ? '#ef4444' : 'var(--signal-ok)' }}
                className="w-2 h-2 rounded-full shrink-0"
              />
              <span>HYPERION v20.0 // FEDERATED 4-DOMAIN CASCADE</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight">
              {lang === 'vi'
                ? 'Phòng Tác Chiến Đứt Cáp & Tuyến Vận Tải Biển Đỏ'
                : 'Global Crisis War-Room: Subsea → Maritime → CBAM → HFT'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 font-mono-tech text-[10.5px]">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="px-2.5 py-1.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline-strong)] hover:border-[var(--accent)] font-semibold transition cursor-pointer"
            >
              {copiedLink ? 'Copied ?cascade=' : 'Share ?cascade='}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-2.5 py-1.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] transition cursor-pointer"
            >
              Reset
            </button>
            <button
              type="button"
              data-testid="btn-close-war-room"
              onClick={onClose}
              className="px-2.5 py-1.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] font-bold cursor-pointer"
            >
              ESC
            </button>
          </div>
        </div>

        {/* Scenario Control Deck */}
        <div className="p-4 rounded-2xl bg-[var(--bg-panel)] border border-[var(--hairline)] space-y-3.5 font-mono-tech text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--hairline)]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="toggle-red-sea-crisis"
                aria-pressed={input.redSeaCrisisActive}
                onClick={() => {
                  tactileAudio.playLatch();
                  updateField('redSeaCrisisActive', !input.redSeaCrisisActive);
                }}
                style={{
                  backgroundColor: input.redSeaCrisisActive ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: input.redSeaCrisisActive ? '#ffffff' : 'var(--fg-primary)',
                  borderColor: input.redSeaCrisisActive ? 'transparent' : 'var(--hairline-strong)',
                }}
                className="px-3.5 py-1.5 rounded-full border font-semibold transition cursor-pointer"
              >
                {input.redSeaCrisisActive
                  ? lang === 'vi'
                    ? 'Đang Bật: Cắt Cáp Bab el-Mandeb + Vòng Mũi Hảo Vọng'
                    : 'ACTIVE: Bab el-Mandeb Severed + Cape Reroute'
                  : lang === 'vi'
                  ? 'Bình Thường: Tuyến Kênh Đào Suez (10.000 nm)'
                  : 'CALM BASELINE: Suez Corridor (10,000 nm)'}
              </button>
            </div>

            <button
              type="button"
              aria-pressed={input.useDefaultMarkup2026}
              onClick={() => {
                tactileAudio.playTick(1420);
                updateField('useDefaultMarkup2026', !input.useDefaultMarkup2026);
              }}
              style={{
                borderColor: input.useDefaultMarkup2026 ? 'var(--accent)' : 'var(--hairline)',
                color: input.useDefaultMarkup2026 ? 'var(--accent)' : 'var(--fg-secondary)',
              }}
              className="px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] border text-[11px] font-semibold transition cursor-pointer"
            >
              CBAM +10% Default: {input.useDefaultMarkup2026 ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
            <label className="space-y-1">
              <div className="flex justify-between text-[var(--fg-secondary)]">
                <span>SMF-28 Optical Detour</span>
                <strong className="text-[var(--fg-primary)] tabular-nums">
                  {input.opticalDetourKm.toLocaleString('en-US')} km
                </strong>
              </div>
              <input
                type="range"
                min={0}
                max={22000}
                step={250}
                value={input.opticalDetourKm}
                onChange={(e) => updateField('opticalDetourKm', Number(e.target.value))}
                className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[var(--fg-secondary)]">
                <span>Vessel Speed (Admiralty v³)</span>
                <strong className="text-[var(--fg-primary)] tabular-nums">
                  {input.vesselSpeedKnots.toFixed(1)} kn
                </strong>
              </div>
              <input
                type="range"
                min={12}
                max={22}
                step={0.5}
                value={input.vesselSpeedKnots}
                onChange={(e) => updateField('vesselSpeedKnots', Number(e.target.value))}
                className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[var(--fg-secondary)]">
                <span>EU ETS Carbon Price</span>
                <strong className="text-[var(--fg-primary)] tabular-nums">
                  EUR {input.euEtsPriceEur.toFixed(2)}/t
                </strong>
              </div>
              <input
                type="range"
                min={50}
                max={150}
                step={1}
                value={input.euEtsPriceEur}
                onChange={(e) => updateField('euEtsPriceEur', Number(e.target.value))}
                className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[var(--fg-secondary)]">
                <span>Markowitz Risk Aversion (λ)</span>
                <strong className="text-[var(--fg-primary)] tabular-nums">
                  {input.riskAversionLambda.toFixed(1)}
                </strong>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                step={0.5}
                value={input.riskAversionLambda}
                onChange={(e) => updateField('riskAversionLambda', Number(e.target.value))}
                className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* 4-Domain Cascade Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 font-mono-tech text-xs">
          {/* 1. Subsea Optical */}
          <div className="p-4 rounded-2xl bg-[var(--bg-panel)] border border-[var(--hairline)] flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
                <span>01 // SUBSEA SMF-28</span>
                <span className="text-[#38bdf8] font-bold">n_g = 1.4682</span>
              </div>
              <div className="text-lg font-bold tabular-nums">
                {cascade.subsea.totalRttMs.toFixed(2)} ms RTT{' '}
                <span className="text-xs text-[var(--accent)]">
                  (+{cascade.subsea.deltaRttMs.toFixed(2)} ms)
                </span>
              </div>
              <div className="text-[11px] text-[var(--fg-secondary)] tabular-nums">
                +{cascade.subsea.extraEdfaSpans} EDFA spans · OSNR -{cascade.subsea.osnrPenaltyDb.toFixed(2)} dB
              </div>
            </div>
            <a
              href={buildCascadeDeepLink('meridian-subsea-cable', input)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
            >
              Handoff → Meridian Subsea Twin ↗
            </a>
          </div>

          {/* 2. Maritime Logistics */}
          <div className="p-4 rounded-2xl bg-[var(--bg-panel)] border border-[var(--hairline)] flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
                <span>02 // MARITIME VLSFO</span>
                <span className="text-[#f59e0b] font-bold uppercase">{cascade.logistics.route}</span>
              </div>
              <div className="text-lg font-bold tabular-nums">
                {cascade.logistics.transitDays.toFixed(1)} d{' '}
                <span className="text-xs text-[var(--accent)]">
                  (+{cascade.logistics.deltaTransitDays.toFixed(1)} d)
                </span>
              </div>
              <div className="text-[11px] text-[var(--fg-secondary)] tabular-nums">
                {Math.round(cascade.logistics.voyageFuelVlsfoTonnes).toLocaleString('en-US')} t VLSFO (+
                {Math.round(cascade.logistics.deltaFuelVlsfoTonnes).toLocaleString('en-US')} t ·{' '}
                {cascade.logistics.waveDragFactor.toFixed(2)}x drag)
              </div>
            </div>
            <a
              href={buildCascadeDeepLink('meridian-logistics', input)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
            >
              Handoff → Meridian Logistics ↗
            </a>
          </div>

          {/* 3. Carbon & EU CBAM */}
          <div className="p-4 rounded-2xl bg-[var(--bg-panel)] border border-[var(--hairline)] flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
                <span>03 // IMO CII &amp; EU CBAM</span>
                <span
                  style={{ color: CII_COLORS[cascade.esg.ciiRating] }}
                  className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--hairline)] font-bold"
                >
                  IMO CII: {cascade.esg.ciiRating}
                </span>
              </div>
              <div className="text-lg font-bold tabular-nums">
                EUR {Math.round(cascade.esg.cbamTaxLiabilityEur).toLocaleString('en-US')}
              </div>
              <div className="text-[11px] text-[var(--fg-secondary)] tabular-nums">
                +{Math.round(cascade.esg.deltaVoyageCo2Tonnes).toLocaleString('en-US')} t CO2 ·{' '}
                {cascade.esg.attainedCiiGCo2PerDwtNm.toFixed(2)} /{' '}
                {cascade.esg.requiredCiiGCo2PerDwtNm.toFixed(2)} gCO2/dwt·nm
              </div>
            </div>
            <a
              href={buildCascadeDeepLink('carbon-trace-esg', input)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
            >
              Handoff → CarbonTrace ESG ↗
            </a>
          </div>

          {/* 4. FinTech & HFT */}
          <div className="p-4 rounded-2xl bg-[var(--bg-panel)] border border-[var(--hairline)] flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
                <span>04 // SIMPLEX &amp; L3 HFT</span>
                <span className="text-[#34d399] font-bold tabular-nums">
                  Σw = {cascade.fintech.weightSum.toFixed(4)}
                </span>
              </div>
              <div className="text-lg font-bold tabular-nums">
                Sharpe {cascade.fintech.sharpeRatio.toFixed(2)} · {cascade.fintech.l3SpreadTicks} ticks
              </div>
              <div className="text-[11px] text-[var(--fg-secondary)] tabular-nums">
                E[R] {cascade.fintech.expectedAnnualReturnPct.toFixed(2)}% · Vol{' '}
                {cascade.fintech.annualizedVolPct.toFixed(2)}% · Spread {cascade.fintech.l3SpreadBps.toFixed(1)} bps
              </div>
            </div>
            <a
              href={buildCascadeDeepLink('zenith-wealth-fintech', input)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
            >
              Handoff → Zenith Wealth Quant ↗
            </a>
          </div>
        </div>

        {/* Euclidean Capped-Simplex Portfolio Allocation Breakdown */}
        <div className="p-4 rounded-2xl bg-[var(--bg-panel)] border border-[var(--hairline)] space-y-2.5 font-mono-tech text-[11px]">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
            <span>KKT EUCLIDEAN CAPPED-SIMPLEX PROJECTION (T-BILL CAP &lt;= 15.0%)</span>
            <span>56-STEP BISECTION</span>
          </div>
          <div className="space-y-2">
            {cascade.fintech.assetLabels.map((label, idx) => {
              const pct = cascade.fintech.weights[idx] * 100;
              return (
                <div key={label} className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 truncate text-[var(--fg-secondary)]">{label}</span>
                  <div className="col-span-6 h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div
                      style={{
                        width: `${Math.min(100, Math.max(0, pct)).toFixed(1)}%`,
                        backgroundColor: idx === 4 ? '#38bdf8' : 'var(--accent)',
                      }}
                      className="h-full rounded-full"
                    />
                  </div>
                  <span className="col-span-2 text-right font-semibold tabular-nums">
                    {pct.toFixed(1)}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
}
