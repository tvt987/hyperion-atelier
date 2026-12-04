import type { CorridorCapacityResponse } from '../engine/types';
import type { TranslationDictionary } from '../i18n/translations';

interface RegenGridPanelProps {
  capacity: CorridorCapacityResponse;
  t: TranslationDictionary;
}

export default function RegenGridPanel({ capacity, t }: RegenGridPanelProps) {
  const regen = capacity.regenerativeBraking;
  const sweep = capacity.speedSweep;

  const width = 820;
  const height = 300;
  const padL = 56;
  const padR = 24;
  const padT = 26;
  const padB = 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxTph = Math.max(45, Math.ceil(Math.max(...sweep.map((s) => s.l3TrainsPerHour)) / 5) * 5 + 5);
  const groupW = plotW / sweep.length;
  const barW = Math.min(26, groupW * 0.34);

  const mapY = (tph: number) => padT + (1 - tph / maxTph) * plotH;
  const yTicks = [0, 10, 20, 30, 40, maxTph].filter((v, i, a) => v <= maxTph && a.indexOf(v) === i);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.regen.heading}</h2>
            <p className="panel-subtitle">{t.regen.subtitle}</p>
          </div>
          <span className="status-chip chip-emerald">+{capacity.throughputBoostPercent.toFixed(1)}% L3 BOOST</span>
        </div>

        <div className="panel-body">
          <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 8, color: '#111827' }}>
            {t.regen.headwayChartTitle}
          </div>
          <div className="chart-box">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="chart-svg"
              role="img"
              aria-label={t.regen.headwayChartTitle}
            >
              <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />
              {yTicks.map((val) => {
                const y = mapY(val);
                return (
                  <g key={val}>
                    <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E5E7EB" strokeWidth="1" />
                    <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#4B5563" fontFamily="monospace">
                      {val}
                    </text>
                  </g>
                );
              })}

              {sweep.map((pt, idx) => {
                const cx = padL + idx * groupW + groupW / 2;
                const yL2 = mapY(pt.l2TrainsPerHour);
                const yL3 = mapY(pt.l3TrainsPerHour);
                const hL2 = height - padB - yL2;
                const hL3 = height - padB - yL3;
                const isSelected = Math.abs(pt.speedKmh - capacity.cruiseSpeedKmh) < 12;

                return (
                  <g key={pt.speedKmh}>
                    {isSelected && (
                      <rect
                        x={cx - groupW * 0.44}
                        y={padT}
                        width={groupW * 0.88}
                        height={plotH}
                        fill="#ECFDF5"
                        opacity="0.7"
                      />
                    )}
                    <rect x={cx - barW - 2} y={yL2} width={barW} height={hL2} fill="#1D4ED8" rx="1" />
                    <rect x={cx + 2} y={yL3} width={barW} height={hL3} fill="#059669" rx="1" />
                    <text
                      x={cx}
                      y={yL3 - 6}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#059669"
                      fontFamily="monospace"
                    >
                      +{pt.boostPercent.toFixed(0)}%
                    </text>
                    <text
                      x={cx}
                      y={height - padB + 17}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={isSelected ? '800' : '600'}
                      fill={isSelected ? '#111827' : '#4B5563'}
                      fontFamily="monospace"
                    >
                      {pt.speedKmh}
                    </text>
                  </g>
                );
              })}

              <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke="#9CA3AF" strokeWidth="1.2" />
              <text
                x={padL + plotW / 2}
                y={height - 8}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#111827"
              >
                Corridor Speed (km/h)
              </text>
            </svg>
          </div>

          <div className="legend-strip" style={{ borderTop: '1px solid #D8DCE2', borderBottom: 'none', marginTop: 10 }}>
            <span className="legend-item">
              <span className="swatch" style={{ backgroundColor: '#1D4ED8' }} />
              {t.regen.l2HeadwayLabel}: {capacity.l2TrainsPerHour.toFixed(2)} ({capacity.l2HeadwaySec.toFixed(0)} s)
            </span>
            <span className="legend-item">
              <span className="swatch" style={{ backgroundColor: '#059669' }} />
              {t.regen.l3HeadwayLabel}: {capacity.l3TrainsPerHour.toFixed(2)} ({capacity.l3HeadwaySec.toFixed(0)} s)
            </span>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <h3 className="panel-title">{t.regen.energyFlowTitle}</h3>
          <span className="status-chip chip-emerald">{t.regen.en50163Status}</span>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="metrics-grid-4" style={{ padding: 0 }}>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.regen.kineticPerStop}</div>
              <div className="metric-tile-val tabular">{regen.kineticEnergyPerStopKwh.toFixed(1)} kWh</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.regen.dragLossPerStop}</div>
              <div className="metric-tile-val tabular" style={{ color: '#DC2626' }}>
                -{regen.dragLossPerStopKwh.toFixed(1)} kWh
              </div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.regen.gradePotential}</div>
              <div className="metric-tile-val tabular" style={{ color: '#D97706' }}>
                {regen.potentialEnergyPerStopKwh >= 0 ? '+' : ''}
                {regen.potentialEnergyPerStopKwh.toFixed(1)} kWh
              </div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.regen.recoveredPerStop}</div>
              <div className="metric-tile-val tabular" style={{ color: '#059669' }}>
                +{regen.recoveredPerStopKwh.toFixed(1)} kWh
              </div>
            </div>
          </div>

          <div className="metrics-grid-3">
            <div className="metric-tile">
              <div className="metric-tile-label">{t.regen.dailyRecovery}</div>
              <div className="metric-tile-val tabular" style={{ color: '#059669' }}>
                {regen.dailyCorridorRecoveryMwh.toFixed(2)} MWh/d
              </div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.regen.annualRecovery}</div>
              <div className="metric-tile-val tabular" style={{ color: '#1D4ED8' }}>
                {regen.annualCorridorRecoveryGwh.toFixed(2)} GWh/yr
              </div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.regen.co2Avoided}</div>
              <div className="metric-tile-val tabular">
                {regen.co2AvoidedTonnesPerYear.toLocaleString('en-US', { maximumFractionDigits: 0 })} t/yr
              </div>
            </div>
          </div>

          <div className="metrics-grid-3">
            <div className="metric-tile">
              <div className="metric-tile-label">{t.regen.peakRegenPower}</div>
              <div className="metric-tile-val tabular" style={{ color: '#059669' }}>
                {regen.peakRegenPowerMw.toFixed(2)} MW
              </div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.regen.catenaryVoltage}</div>
              <div className="metric-tile-val tabular" style={{ color: '#1D4ED8' }}>
                {regen.catenaryVoltageKv.toFixed(2)} kV AC
              </div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">{t.regen.netTripSavings}</div>
              <div className="metric-tile-val tabular">{regen.netEnergySavingsPercent.toFixed(1)}%</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
