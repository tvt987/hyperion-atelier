import type {
  SonarBudgetResult,
  SpreadingMode,
} from "../engine/sonarAcoustics";
import type { TranslationBundle } from "../i18n/translations";

interface SonarBudgetTabProps {
  frequencyKhz: number;
  setFrequencyKhz: (val: number) => void;
  sourceLevelDb: number;
  setSourceLevelDb: (val: number) => void;
  targetStrengthDb: number;
  setTargetStrengthDb: (val: number) => void;
  seaState: number;
  setSeaState: (val: number) => void;
  directivityIndexDb: number;
  setDirectivityIndexDb: (val: number) => void;
  detectionThresholdDb: number;
  setDetectionThresholdDb: (val: number) => void;
  targetRangeM: number;
  setTargetRangeM: (val: number) => void;
  spreadingMode: SpreadingMode;
  setSpreadingMode: (val: SpreadingMode) => void;
  budget: SonarBudgetResult;
  t: TranslationBundle;
}

export default function SonarBudgetTab({
  frequencyKhz,
  setFrequencyKhz,
  sourceLevelDb,
  setSourceLevelDb,
  targetStrengthDb,
  setTargetStrengthDb,
  seaState,
  setSeaState,
  directivityIndexDb,
  setDirectivityIndexDb,
  detectionThresholdDb,
  setDetectionThresholdDb,
  targetRangeM,
  setTargetRangeM,
  spreadingMode,
  setSpreadingMode,
  budget,
  t,
}: SonarBudgetTabProps) {
  // Chart 1: SNR vs Range (viewBox 560 x 300)
  const curve = budget.snrCurve;
  const maxR = curve[curve.length - 1]?.rangeM ?? 2000;
  const snrVals = curve.map((p) => p.snrDb);
  const minSnr = Math.min(-25, Math.floor((Math.min(...snrVals) - 5) / 10) * 10);
  const maxSnr = Math.max(45, Math.ceil((Math.max(...snrVals) + 5) / 10) * 10);

  const sx = (r: number) => 60 + (r / maxR) * 472;
  const sy = (db: number) => 24 + ((maxSnr - db) / Math.max(20, maxSnr - minSnr)) * 224;

  const snrPath = curve
    .map((pt, i) => `${i === 0 ? "M" : "L"}${sx(pt.rangeM).toFixed(1)},${sy(pt.snrDb).toFixed(1)}`)
    .join(" ");

  const dtY = sy(detectionThresholdDb);
  const clampedTargetX = sx(Math.min(maxR, budget.targetRangeM));
  const clampedTargetY = sy(Math.max(minSnr, Math.min(maxSnr, budget.snrDb)));

  // Chart 2: Thorp Absorption & Max Range across 12-400 kHz (viewBox 560 x 300)
  const trade = budget.frequencyTradeoff;
  const maxAbs = Math.max(95, ...trade.map((p) => p.absorptionDbPerKm));
  const maxTradeR = Math.max(1000, ...trade.map((p) => p.maxDetectionRangeM));

  const fx = (f: number) => 60 + ((f - 12) / (400 - 12)) * 440;
  const fyAbs = (a: number) => 248 - (a / maxAbs) * 220;
  const fyRng = (r: number) => 248 - (r / maxTradeR) * 220;

  const absPath = trade
    .map((p, i) => `${i === 0 ? "M" : "L"}${fx(p.frequencyKhz).toFixed(1)},${fyAbs(p.absorptionDbPerKm).toFixed(1)}`)
    .join(" ");

  const rngPath = trade
    .map((p, i) => `${i === 0 ? "M" : "L"}${fx(p.frequencyKhz).toFixed(1)},${fyRng(p.maxDetectionRangeM).toFixed(1)}`)
    .join(" ");

  return (
    <section className="tab-stack">
      <div className="panel equation-banner">
        <div className="equation-head">
          <div>
            <h2 className="panel-title">{t.tab3.equationTitle}</h2>
            <p className="panel-sub">{t.tab3.equationSubtitle}</p>
          </div>
          <span
            className={`status-badge mono ${
              budget.detected ? "status-ok" : "status-alert"
            }`}
          >
            {budget.detected ? t.tab3.statusDetected : t.tab3.statusLost}
          </span>
        </div>

        <div className="equation-breakdown mono">
          <div className="eq-term">
            <span className="eq-k">SL</span>
            <span className="eq-v">{sourceLevelDb.toFixed(1)}</span>
          </div>
          <span className="eq-op">-</span>
          <div className="eq-term">
            <span className="eq-k">2*TL</span>
            <span className="eq-v accent-coral">
              {(2 * budget.transmissionLossDb).toFixed(1)}
            </span>
          </div>
          <span className="eq-op">+</span>
          <div className="eq-term">
            <span className="eq-k">TS</span>
            <span className="eq-v">{targetStrengthDb.toFixed(1)}</span>
          </div>
          <span className="eq-op">-</span>
          <div className="eq-term">
            <span className="eq-k">(NL - DI)</span>
            <span className="eq-v accent-amber">
              {budget.noiseMinusDiDb.toFixed(1)}
            </span>
          </div>
          <span className="eq-op">=</span>
          <div className="eq-term eq-term-result">
            <span className="eq-k">SNR</span>
            <span className="eq-v accent-cyan">{budget.snrDb.toFixed(1)} dB</span>
          </div>
          <span className="eq-op">vs</span>
          <div className="eq-term">
            <span className="eq-k">DT</span>
            <span className="eq-v">{detectionThresholdDb.toFixed(1)} dB</span>
          </div>
        </div>
      </div>

      <div className="panel controls-strip">
        <h3 className="panel-title">{t.tab3.controlsTitle}</h3>
        <div className="controls-grid-4">
          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab3.frequencyLabel}</span>
              <span className="control-val mono">{frequencyKhz} kHz</span>
            </div>
            <input
              type="range"
              min={12}
              max={400}
              step={4}
              value={frequencyKhz}
              onChange={(e) => setFrequencyKhz(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab3.sourceLevelLabel}</span>
              <span className="control-val mono">{sourceLevelDb} dB</span>
            </div>
            <input
              type="range"
              min={195}
              max={240}
              step={1}
              value={sourceLevelDb}
              onChange={(e) => setSourceLevelDb(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab3.targetStrengthLabel}</span>
              <span className="control-val mono">{targetStrengthDb} dB</span>
            </div>
            <input
              type="range"
              min={-30}
              max={15}
              step={1}
              value={targetStrengthDb}
              onChange={(e) => setTargetStrengthDb(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab3.targetRangeLabel}</span>
              <span className="control-val mono">{targetRangeM} m</span>
            </div>
            <input
              type="range"
              min={60}
              max={4500}
              step={20}
              value={targetRangeM}
              onChange={(e) => setTargetRangeM(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab3.seaStateLabel}</span>
              <span className="control-val mono">SS {seaState}</span>
            </div>
            <input
              type="range"
              min={0}
              max={6}
              step={1}
              value={seaState}
              onChange={(e) => setSeaState(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab3.directivityLabel}</span>
              <span className="control-val mono">{directivityIndexDb} dB</span>
            </div>
            <input
              type="range"
              min={10}
              max={35}
              step={1}
              value={directivityIndexDb}
              onChange={(e) => setDirectivityIndexDb(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-head">
              <span className="control-label">{t.tab3.thresholdLabel}</span>
              <span className="control-val mono">{detectionThresholdDb} dB</span>
            </div>
            <input
              type="range"
              min={6}
              max={22}
              step={1}
              value={detectionThresholdDb}
              onChange={(e) => setDetectionThresholdDb(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <span className="control-label">{t.tab3.spreadingLabel}</span>
            <select
              className="select-input"
              value={spreadingMode}
              onChange={(e) => setSpreadingMode(e.target.value as SpreadingMode)}
            >
              <option value="SPHERICAL">{t.spreading.SPHERICAL}</option>
              <option value="DUCTED">{t.spreading.DUCTED}</option>
            </select>
          </label>
        </div>
      </div>

      <div className="kpi-grid-4">
        <div className="kpi-card">
          <span className="kpi-label">{t.tab3.kpiAbsorption}</span>
          <span className="kpi-value mono accent-coral">
            {budget.absorptionDbPerKm.toFixed(2)} dB/km
          </span>
          <span className="kpi-meta mono">
            WENZ N0 {budget.ambientNoiseSpectralDb.toFixed(1)} dB
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t.tab3.kpiMaxRange}</span>
          <span className="kpi-value mono accent-cyan">
            {budget.maxDetectionRangeM.toFixed(0)} m
          </span>
          <span className="kpi-meta mono">
            1-WAY TL {budget.transmissionLossDb.toFixed(1)} dB
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t.tab3.kpiSnr}</span>
          <span className="kpi-value mono accent-teal">
            {budget.snrDb.toFixed(1)} dB
          </span>
          <span className="kpi-meta mono">EL {budget.echoLevelDb.toFixed(1)} dB</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">{t.tab3.kpiSignalExcess}</span>
          <span
            className={`kpi-value mono ${
              budget.signalExcessDb >= 0 ? "accent-teal" : "accent-coral"
            }`}
          >
            {budget.signalExcessDb >= 0 ? "+" : ""}
            {budget.signalExcessDb.toFixed(1)} dB
          </span>
          <span className="kpi-meta mono">DT {detectionThresholdDb} dB</span>
        </div>
      </div>

      <div className="charts-grid-2">
        <div className="panel chart-panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">{t.tab3.snrChartTitle}</h3>
              <p className="panel-sub">{t.tab3.snrChartSubtitle}</p>
            </div>
          </div>
          <svg
            viewBox="0 0 560 300"
            className="chart-svg"
            role="img"
            aria-label={t.tab3.snrChartTitle}
          >
            <rect x="0" y="0" width="560" height="300" rx="8" fill="#06121C" />
            {[0, 0.25, 0.5, 0.75, 1].map((g) => {
              const db = maxSnr - g * (maxSnr - minSnr);
              const y = sy(db);
              return (
                <g key={g}>
                  <line
                    x1="60"
                    y1={y}
                    x2="532"
                    y2={y}
                    stroke="#132D42"
                    strokeDasharray="3 4"
                  />
                  <text
                    x="52"
                    y={y + 4}
                    textAnchor="end"
                    fill="#6E94AD"
                    fontSize="10"
                    fontFamily="JetBrains Mono"
                  >
                    {db.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const r = f * maxR;
              const x = sx(r);
              return (
                <g key={f}>
                  <line x1={x} y1="24" x2={x} y2="248" stroke="#102638" />
                  <text
                    x={x}
                    y="268"
                    textAnchor="middle"
                    fill="#6E94AD"
                    fontSize="10"
                    fontFamily="JetBrains Mono"
                  >
                    {r.toFixed(0)}m
                  </text>
                </g>
              );
            })}

            {/* Detection threshold horizontal line */}
            <line
              x1="60"
              y1={dtY}
              x2="532"
              y2={dtY}
              stroke="#F59E0B"
              strokeDasharray="6 4"
              strokeWidth="1.6"
            />
            <text
              x="68"
              y={dtY - 7}
              textAnchor="start"
              fill="#F59E0B"
              fontSize="10"
              fontFamily="JetBrains Mono"
            >
              {t.tab3.thresholdLine} ({detectionThresholdDb} dB)
            </text>

            {/* Max detection range vertical marker */}
            {budget.maxDetectionRangeM <= maxR && (
              <g>
                <line
                  x1={sx(budget.maxDetectionRangeM)}
                  y1="24"
                  x2={sx(budget.maxDetectionRangeM)}
                  y2="248"
                  stroke="#14B8A6"
                  strokeDasharray="4 3"
                  strokeWidth="1.4"
                />
                <text
                  x={Math.min(480, sx(budget.maxDetectionRangeM) + 6)}
                  y="40"
                  fill="#14B8A6"
                  fontSize="10"
                  fontFamily="JetBrains Mono"
                >
                  Rmax {budget.maxDetectionRangeM.toFixed(0)}m
                </text>
              </g>
            )}

            {/* SNR curve */}
            <path d={snrPath} fill="none" stroke="#06B6D4" strokeWidth="2.8" />

            {/* Current operating point */}
            <circle
              cx={clampedTargetX}
              cy={clampedTargetY}
              r="5.5"
              fill={budget.detected ? "#14B8A6" : "#F43F5E"}
              stroke="#E6F4F9"
              strokeWidth="1.5"
            />

            <text
              x="296"
              y="289"
              textAnchor="middle"
              fill="#8FB3C8"
              fontSize="11"
              fontFamily="Space Grotesk"
            >
              {t.tab3.axisRangeM}
            </text>
          </svg>
        </div>

        <div className="panel chart-panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">{t.tab3.freqChartTitle}</h3>
              <p className="panel-sub">{t.tab3.freqChartSubtitle}</p>
            </div>
          </div>
          <svg
            viewBox="0 0 560 300"
            className="chart-svg"
            role="img"
            aria-label={t.tab3.freqChartTitle}
          >
            <rect x="0" y="0" width="560" height="300" rx="8" fill="#06121C" />
            {[0, 0.25, 0.5, 0.75, 1].map((g) => {
              const aVal = maxAbs * (1 - g);
              const rVal = maxTradeR * (1 - g);
              const y = 28 + g * 220;
              return (
                <g key={g}>
                  <line
                    x1="60"
                    y1={y}
                    x2="500"
                    y2={y}
                    stroke="#132D42"
                    strokeDasharray="3 4"
                  />
                  <text
                    x="52"
                    y={y + 4}
                    textAnchor="end"
                    fill="#F43F5E"
                    fontSize="10"
                    fontFamily="JetBrains Mono"
                  >
                    {aVal.toFixed(0)}
                  </text>
                  <text
                    x="508"
                    y={y + 4}
                    textAnchor="start"
                    fill="#14B8A6"
                    fontSize="10"
                    fontFamily="JetBrains Mono"
                  >
                    {(rVal / 1000).toFixed(1)}k
                  </text>
                </g>
              );
            })}

            {[12, 100, 200, 300, 400].map((fk) => (
              <g key={fk}>
                <line x1={fx(fk)} y1="28" x2={fx(fk)} y2="248" stroke="#102638" />
                <text
                  x={fx(fk)}
                  y="268"
                  textAnchor="middle"
                  fill="#6E94AD"
                  fontSize="10"
                  fontFamily="JetBrains Mono"
                >
                  {fk}
                </text>
              </g>
            ))}

            {/* Active frequency cursor */}
            <line
              x1={fx(frequencyKhz)}
              y1="28"
              x2={fx(frequencyKhz)}
              y2="248"
              stroke="#F59E0B"
              strokeDasharray="4 3"
              strokeWidth="1.5"
            />

            {/* Curves: Coral = Absorption dB/km, Teal = Max Detection Range */}
            <path d={absPath} fill="none" stroke="#F43F5E" strokeWidth="2.6" />
            <path d={rngPath} fill="none" stroke="#14B8A6" strokeWidth="2.6" />

            <circle
              cx={fx(frequencyKhz)}
              cy={fyAbs(budget.absorptionDbPerKm)}
              r="5"
              fill="#F43F5E"
              stroke="#E6F4F9"
              strokeWidth="1.4"
            />
            <circle
              cx={fx(frequencyKhz)}
              cy={fyRng(budget.maxDetectionRangeM)}
              r="5"
              fill="#14B8A6"
              stroke="#E6F4F9"
              strokeWidth="1.4"
            />

            <text
              x="280"
              y="289"
              textAnchor="middle"
              fill="#8FB3C8"
              fontSize="11"
              fontFamily="Space Grotesk"
            >
              {t.tab3.axisFreqKhz} — {t.tab3.axisAbsDbKm} (Left) / Max Range m (Right)
            </text>
          </svg>
        </div>
      </div>
    </section>
  );
}
