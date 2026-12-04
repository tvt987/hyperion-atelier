import type { ProtocolInvariant } from '../engine/types';
import type { Translations } from '../i18n/translations';

interface ControlRailProps {
  t: Translations;
  validatorCount: number;
  onValidatorCountChange: (n: number) => void;
  networkDelayMs: number;
  onNetworkDelayChange: (ms: number) => void;
  equivocatingCount: number;
  onEquivocatingCountChange: (k: number) => void;
  silentLeader: boolean;
  onSilentLeaderChange: (silent: boolean) => void;
  targetLeader: boolean;
  onTargetLeaderChange: (target: boolean) => void;
  invariant: ProtocolInvariant;
  onAdvanceRound: () => void;
  onTriggerPacemaker: () => void;
  onInjectEquivocation: () => void;
  onResetGenesis: () => void;
  onApplyPreset: (preset: 'nominal' | 'silent' | 'coalition' | 'stress') => void;
}

export function ControlRail({
  t,
  validatorCount,
  onValidatorCountChange,
  networkDelayMs,
  onNetworkDelayChange,
  equivocatingCount,
  onEquivocatingCountChange,
  silentLeader,
  onSilentLeaderChange,
  targetLeader,
  onTargetLeaderChange,
  invariant,
  onAdvanceRound,
  onTriggerPacemaker,
  onInjectEquivocation,
  onResetGenesis,
  onApplyPreset
}: ControlRailProps) {
  const activeRatioPct = Math.min(
    100,
    Math.round((invariant.activeValidatorCount / invariant.validatorCount) * 100)
  );
  const meterColor = !invariant.safetyProven
    ? 'var(--crimson)'
    : invariant.livenessPossible
      ? 'var(--emerald)'
      : 'var(--gold)';

  return (
    <aside className="control-rail">
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="panel-title-dot" />
            {t.controlTitle}
          </h2>
          <span className="badge badge-indigo">3f+1</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="control-group">
            <div className="control-label-row">
              <label htmlFor="validator-count-slider">{t.validatorCountLabel}</label>
              <span className="control-value">
                {validatorCount} (f={invariant.maxFaultsF}, QC={invariant.quorumThreshold})
              </span>
            </div>
            <input
              id="validator-count-slider"
              className="range-slider"
              type="range"
              min={7}
              max={22}
              step={1}
              value={validatorCount}
              onChange={(e) => onValidatorCountChange(Number(e.target.value))}
            />
          </div>

          <div className="control-group">
            <div className="control-label-row">
              <label htmlFor="network-delay-slider">{t.networkDelayLabel}</label>
              <span className="control-value">{networkDelayMs} ms</span>
            </div>
            <input
              id="network-delay-slider"
              className="range-slider"
              type="range"
              min={40}
              max={480}
              step={10}
              value={networkDelayMs}
              onChange={(e) => onNetworkDelayChange(Number(e.target.value))}
            />
          </div>

          <div className="control-group">
            <div className="control-label-row">
              <label htmlFor="byzantine-count-slider">{t.byzantineCoalitionLabel}</label>
              <span className="control-value">
                k={equivocatingCount} ({Math.round((equivocatingCount / validatorCount) * 100)}%)
              </span>
            </div>
            <input
              id="byzantine-count-slider"
              className="range-slider"
              type="range"
              min={1}
              max={Math.min(validatorCount - 1, invariant.maxFaultsF + 3)}
              step={1}
              value={equivocatingCount}
              onChange={(e) => onEquivocatingCountChange(Number(e.target.value))}
            />
          </div>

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

          <div className="action-stack">
            <button type="button" className="btn btn-primary" onClick={onAdvanceRound}>
              {t.btnAdvanceRound}
            </button>
            <button type="button" className="btn btn-gold" onClick={onTriggerPacemaker}>
              {t.btnTriggerPacemaker}
            </button>
            <button type="button" className="btn btn-crimson" onClick={onInjectEquivocation}>
              {t.btnInjectEquivocation}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onResetGenesis}>
              {t.btnResetGenesis}
            </button>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="panel-title-dot gold" />
            {t.quorumGaugeTitle}
          </h2>
          <span className="mono" style={{ fontSize: '12px', color: meterColor, fontWeight: 700 }}>
            {activeRatioPct}%
          </span>
        </div>

        <div className="quorum-meter">
          <div className="meter-caption">
            <span>{t.activeStakeCaption}</span>
            <strong className="mono" style={{ color: 'var(--text-primary)' }}>
              {invariant.activeValidatorCount} / {invariant.validatorCount}
            </strong>
          </div>
          <div className="meter-track" aria-hidden="true">
            <div
              className="meter-fill"
              style={{ width: `${activeRatioPct}%`, backgroundColor: meterColor }}
            />
            <div className="meter-threshold" />
          </div>
          <div className="meter-caption">
            <span>{t.thresholdCaption}</span>
            <span className="mono">
              {invariant.stakeQuorumThreshold.toLocaleString('en-US')} CHR
            </span>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="panel-title-dot indigo" />
            {t.presetsTitle}
          </h2>
        </div>

        <div className="preset-grid">
          <button type="button" className="preset-btn" onClick={() => onApplyPreset('nominal')}>
            <span>{t.presetNominal}</span>
            <span className="preset-tag emerald">SAFE</span>
          </button>
          <button type="button" className="preset-btn" onClick={() => onApplyPreset('silent')}>
            <span>{t.presetSilent}</span>
            <span className="preset-tag gold">V+1</span>
          </button>
          <button type="button" className="preset-btn" onClick={() => onApplyPreset('coalition')}>
            <span>{t.presetCoalition}</span>
            <span className="preset-tag crimson">SLASH</span>
          </button>
          <button type="button" className="preset-btn" onClick={() => onApplyPreset('stress')}>
            <span>{t.presetStress}</span>
            <span className="preset-tag crimson">k&gt;f</span>
          </button>
        </div>
      </section>
    </aside>
  );
}
