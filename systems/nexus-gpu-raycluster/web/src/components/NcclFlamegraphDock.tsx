import type { ExtendedCollectiveAlgo } from "../engine/fabricEngine";
import type { NcclFlameSpan, StepReplaySnapshot } from "../engine/clusterTopologyEngine";
import type { TranslationCatalog } from "../i18n/translations";

interface NcclFlamegraphDockProps {
  t: TranslationCatalog;
  spans: NcclFlameSpan[];
  replay: StepReplaySnapshot;
  activeAlgo: ExtendedCollectiveAlgo;
  onSelectAlgo: (algo: ExtendedCollectiveAlgo) => void;
  seed: number;
  onSeedChange: (seed: number) => void;
  step: number;
  onStepChange: (step: number) => void;
  stepAutoPlay: boolean;
  onToggleStepPlay: () => void;
  selectedRackIndex: number | null;
  onSelectRack: (rackIndex: number) => void;
}

const PRESET_SEEDS = [42, 1337, 2026];

export default function NcclFlamegraphDock({
  t,
  spans,
  replay,
  activeAlgo,
  onSelectAlgo,
  seed,
  onSeedChange,
  step,
  onStepChange,
  stepAutoPlay,
  onToggleStepPlay,
  selectedRackIndex,
  onSelectRack,
}: NcclFlamegraphDockProps) {
  const maxEndMs = Math.max(
    10,
    ...spans.map((s) => s.startMs + s.durationMs)
  );

  const svgW = 860;
  const svgH = 128;
  const leftAxisW = 64;
  const rightPad = 14;
  const topPad = 8;
  const laneH = 22;
  const laneGap = 5;
  const plotW = svgW - leftAxisW - rightPad;

  const toX = (ms: number) => leftAxisW + (ms / maxEndMs) * plotW;

  return (
    <section className="noc-flamegraph-dock" aria-label={t.flamegraph.title}>
      <div className="dock-top-bar">
        <div className="dock-title-group">
          <h2 className="dock-title">{t.flamegraph.title}</h2>
          <div className="algo-chip-row" role="group" aria-label="Collective Algorithm">
            {(
              [
                ["RING", t.flamegraph.algoRing],
                ["DOUBLE_BINARY_TREE", t.flamegraph.algoTree],
                ["HIERARCHICAL_NVLS", t.flamegraph.algoNvls],
              ] as const
            ).map(([algo, label]) => (
              <button
                key={algo}
                type="button"
                className={`dock-chip-btn ${activeAlgo === algo ? "active" : ""}`}
                onClick={() => onSelectAlgo(algo)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="dock-metrics-strip">
          <span className="dock-metric">
            <span className="dock-metric-lbl">{t.flamegraph.barrierStall}</span>
            <strong className={replay.barrierStallMs > 15 ? "val-crimson" : "val-emerald"}>
              {replay.barrierStallMs.toFixed(1)} ms
            </strong>
          </span>
          <span className="dock-metric">
            <span className="dock-metric-lbl">{t.flamegraph.lastCkpt}</span>
            <strong className="val-cyan">#{replay.lastCheckpointStep}</strong>
          </span>
          <span className="dock-metric">
            <span className="dock-metric-lbl">{t.flamegraph.rollbackLoss}</span>
            <strong className={replay.rollbackStepsLost > 0 ? "val-crimson" : "val-emerald"}>
              {replay.rollbackStepsLost} steps
            </strong>
          </span>
        </div>
      </div>

      {/* Live 4-Rack NCCL Collective Waterfall SVG */}
      <div className="flamegraph-svg-wrap">
        <svg
          className="flamegraph-svg"
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-label={t.flamegraph.title}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const x = leftAxisW + frac * plotW;
            return (
              <g key={frac}>
                <line
                  x1={x}
                  y1={topPad}
                  x2={x}
                  y2={svgH - 18}
                  stroke="rgba(148,163,184,0.14)"
                  strokeDasharray="3 3"
                />
                <text
                  x={x}
                  y={svgH - 4}
                  textAnchor={frac === 1 ? "end" : "middle"}
                  fill="#94a3b8"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {(maxEndMs * frac).toFixed(0)} ms
                </text>
              </g>
            );
          })}

          {replay.racks.map((rack, rIdx) => {
            const y = topPad + rIdx * (laneH + laneGap);
            const isSel = selectedRackIndex === rIdx;
            const laneSpans = spans.filter((s) => s.rackIndex === rIdx);

            return (
              <g
                key={rack.rackId}
                className="flame-lane"
                onClick={() => onSelectRack(rIdx)}
                style={{ cursor: "pointer" }}
              >
                <rect
                  x={2}
                  y={y}
                  width={svgW - 4}
                  height={laneH}
                  rx={4}
                  fill={isSel ? "rgba(245,158,11,0.09)" : "rgba(15,23,42,0.52)"}
                  stroke={isSel ? "rgba(245,158,11,0.45)" : "rgba(148,163,184,0.09)"}
                />
                <text
                  x={10}
                  y={y + 14.5}
                  fill={isSel ? "#f59e0b" : "#cbd5e1"}
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {rack.rackId}
                </text>

                {laneSpans.map((sp) => {
                  const sx = toX(sp.startMs);
                  const sw = Math.max(4, (sp.durationMs / maxEndMs) * plotW - 1.5);
                  return (
                    <g key={sp.id}>
                      <rect
                        x={sx}
                        y={y + 2}
                        width={sw}
                        height={laneH - 4}
                        rx={3}
                        fill={sp.colorHex}
                        fillOpacity={sp.phase === "BARRIER_STALL" ? 0.88 : 0.82}
                      />
                      {sw > 58 && (
                        <text
                          x={sx + 5}
                          y={y + 14}
                          fill="#090b10"
                          fontSize="9"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {sp.label} ({sp.durationMs.toFixed(0)}ms)
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Deterministic Training-Step Seed Replay & Event Scrubber (Step 0..1000) */}
      <div className="scrubber-row">
        <div className="scrubber-controls">
          <button
            type="button"
            className={`dock-chip-btn ${stepAutoPlay ? "active" : ""}`}
            onClick={onToggleStepPlay}
          >
            {stepAutoPlay ? t.flamegraph.pauseStep : t.flamegraph.autoPlayStep}
          </button>

          <label className="seed-select-wrap">
            <span>{t.flamegraph.seedLabel}</span>
            <select
              aria-label={t.flamegraph.seedLabel}
              className="mini-select"
              value={seed}
              onChange={(e) => onSeedChange(Number(e.target.value))}
            >
              {PRESET_SEEDS.map((s) => (
                <option key={s} value={s}>
                  #{s}
                </option>
              ))}
            </select>
          </label>

          <span className="step-counter">
            {t.flamegraph.stepLabel} <strong>{step}</strong> / 1000
          </span>
        </div>

        <div className="scrubber-track-wrap">
          <input
            type="range"
            aria-label={t.flamegraph.stepLabel}
            className="scrubber-range"
            min={0}
            max={1000}
            step={5}
            value={step}
            onChange={(e) => onStepChange(Number(e.target.value))}
          />
          <div className="event-markers-row">
            {replay.events.map((evt) => (
              <button
                key={`${evt.step}-${evt.targetId}`}
                type="button"
                className={`event-pin severity-${evt.severity.toLowerCase()} ${
                  Math.abs(step - evt.step) <= 15 ? "active" : ""
                }`}
                onClick={() => onStepChange(evt.step)}
                title={evt.summary}
              >
                S{evt.step}: {evt.targetId}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
