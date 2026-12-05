import { computeMaxFaults } from '../engine/bftEngine';
import type { PartitionSplitPct, ProtocolInvariant } from '../engine/types';
import type { Translations } from '../i18n/translations';

interface ControlRailProps {
  t: Translations;
  validatorCount: number;
  onValidatorCountChange: (n: number) => void;
  networkDelayMs: number;
  onNetworkDelayChange: (ms: number) => void;
  equivocatingCount: number;
  onEquivocatingCountChange: (k: number) => void;
  partitionSplitPct: PartitionSplitPct;
  onPartitionSplitChange: (pct: PartitionSplitPct) => void;
  silentLeader: boolean;
  onSilentLeaderChange: (val: boolean) => void;
  targetLeader: boolean;
  onTargetLeaderChange: (val: boolean) => void;
  invariant: ProtocolInvariant;
  onAdvanceRound: () => void;
  onTriggerPacemaker: () => void;
  onInjectEquivocation: () => void;
  onResetGenesis: () => void;
  onJumpToWorkbench: () => void;
  onApplyPreset: (preset: 'nominal' | 'silent' | 'coalition' | 'stress') => void;
}

const PARTITION_OPTIONS: readonly PartitionSplitPct[] = [100, 70, 60, 50];

export function ControlRail({
  t,
  validatorCount,
  onValidatorCountChange,
  networkDelayMs,
  onNetworkDelayChange,
  equivocatingCount,
  onEquivocatingCountChange,
  partitionSplitPct,
  onPartitionSplitChange,
  silentLeader,
  onSilentLeaderChange,
  targetLeader,
  onTargetLeaderChange,
  invariant,
  onAdvanceRound,
  onTriggerPacemaker,
  onInjectEquivocation,
  onResetGenesis,
  onJumpToWorkbench,
  onApplyPreset
}: ControlRailProps) {
  const f = computeMaxFaults(validatorCount);
  const maxEquiv = Math.min(validatorCount - 1, f + 3);
  const honestPct = Math.min(
    100,
    Math.round(((invariant.activeValidatorCount / Math.max(1, invariant.validatorCount)) * (partitionSplitPct / 100)) * 100)
  );
  const meterColor =
    !invariant.safetyProven
      ? '#ef4444'
      : honestPct >= 67
        ? '#10b981'
        : '#f5b841';

  return (
    <aside className="control-rail panel" aria-label={t.controlTitle}>
      <div className="panel-header compact-head">
        <h2 className="panel-title">
          <span className="panel-title-dot gold" />
          {t.controlTitle}
        </h2>
        <span className="mono rail-inv">f={f} · q={invariant.quorumThreshold}</span>
      </div>

      {/* Quorum Voting Power Gauge */}
      <div className="quorum-meter">
        <div className="control-label-row">
          <span>{t.quorumGaugeTitle}</span>
          <span className="control-value" style={{ color: meterColor }}>
            {honestPct}%
          </span>
        </div>
        <div className="meter-track" role="progressbar" aria-valuenow={honestPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="meter-fill" style={{ width: `${honestPct}%`, background: meterColor }} />
          <div className="meter-threshold" title={t.thresholdCaption} />
        </div>
        <div className="meter-caption mono">
          <span>{invariant.activeValidatorCount}/{invariant.validatorCount} {t.activeStakeCaption}</span>
          <span>{t.thresholdCaption}</span>
        </div>
      </div>

      {/* Sliders */}
      <div className="control-group">
        <label className="control-label-row" htmlFor="validator-count-range">
          <span>{t.validatorCountLabel}</span>
          <span className="control-value">{validatorCount}</span>
        </label>
        <input
          id="validator-count-range"
          type="range"
          min={4}
          max={22}
          step={1}
          value={validatorCount}
          onChange={(e) => onValidatorCountChange(Number(e.target.value))}
          className="range-slider"
        />
      </div>

      <div className="control-group">
        <label className="control-label-row" htmlFor="network-delay-range">
          <span>{t.networkDelayLabel}</span>
          <span className="control-value">{networkDelayMs} ms</span>
        </label>
        <input
          id="network-delay-range"
          type="range"
          min={20}
          max={400}
          step={10}
          value={networkDelayMs}
          onChange={(e) => onNetworkDelayChange(Number(e.target.value))}
          className="range-slider"
        />
      </div>

      <div className="control-group">
        <label className="control-label-row" htmlFor="byzantine-count-range">
          <span>{t.byzantineCoalitionLabel}</span>
          <span className="control-value" style={{ color: equivocatingCount > f ? 'var(--crimson)' : 'var(--text-primary)' }}>
            {equivocatingCount} {equivocatingCount > f ? '(>f)' : `(<=f)`}
          </span>
        </label>
        <input
          id="byzantine-count-range"
          type="range"
          min={1}
          max={maxEquiv}
          step={1}
          value={Math.min(equivocatingCount, maxEquiv)}
          onChange={(e) => onEquivocatingCountChange(Number(e.target.value))}
          className="range-slider"
        />
      </div>

      {/* Network Partition Selector */}
      <div className="control-group">
        <div className="control-label-row">
          <span>{t.partitionSplitLabel}</span>
          <span className="control-value">{partitionSplitPct}/{100 - partitionSplitPct}</span>
        </div>
        <div className="partition-pill-row" role="group" aria-label={t.partitionSplitLabel}>
          {PARTITION_OPTIONS.map((pct) => (
            <button
              key={pct}
              type="button"
              className={`part-btn mono ${partitionSplitPct === pct ? 'active' : ''}`}
              onClick={() => onPartitionSplitChange(pct)}
            >
              {pct}/{100 - pct}
            </button>
          ))}
        </div>
      </div>

      {/* Toggles */}
      <div className="toggle-stack">
        <label className="toggle-row">
          <span>{t.silentLeaderToggle}</span>
          <input
            type="checkbox"
            checked={silentLeader}
            onChange={(e) => onSilentLeaderChange(e.target.checked)}
          />
        </label>
        <label className="toggle-row">
          <span>{t.targetLeaderToggle}</span>
          <input
            type="checkbox"
            checked={targetLeader}
            onChange={(e) => onTargetLeaderChange(e.target.checked)}
          />
        </label>
      </div>

      {/* Deterministic Presets */}
      <div className="control-group">
        <div className="section-mini-label">{t.presetsTitle}</div>
        <div className="preset-grid-2col">
          <button type="button" className="preset-btn" onClick={() => onApplyPreset('nominal')}>
            <span>{t.presetNominal}</span>
            <span className="preset-tag emerald">OK</span>
          </button>
          <button type="button" className="preset-btn" onClick={() => onApplyPreset('silent')}>
            <span>{t.presetSilent}</span>
            <span className="preset-tag gold">TC</span>
          </button>
          <button type="button" className="preset-btn" onClick={() => onApplyPreset('coalition')}>
            <span>{t.presetCoalition}</span>
            <span className="preset-tag crimson">k=2</span>
          </button>
          <button type="button" className="preset-btn" onClick={() => onApplyPreset('stress')}>
            <span>{t.presetStress}</span>
            <span className="preset-tag crimson">k&gt;f</span>
          </button>
        </div>
      </div>

      {/* Primary Consensus Mutation Actions */}
      <div className="action-stack">
        <button type="button" className="btn btn-primary" onClick={onAdvanceRound}>
          {t.btnAdvanceRound}
        </button>
        <button type="button" className="btn btn-crimson" onClick={onInjectEquivocation}>
          {t.btnInjectEquivocation}
        </button>
        <div className="action-row-2">
          <button type="button" className="btn btn-gold" onClick={onTriggerPacemaker}>
            {t.btnTriggerPacemaker}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onResetGenesis}>
            {t.btnResetGenesis}
          </button>
        </div>
        <button type="button" className="btn btn-indigo" onClick={onJumpToWorkbench}>
          {t.btnOpenDeepLab}
        </button>
      </div>
    </aside>
  );
}
