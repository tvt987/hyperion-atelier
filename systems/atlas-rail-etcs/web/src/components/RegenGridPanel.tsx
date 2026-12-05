import { useMemo } from 'react';
import { buildFleetComparatorRows } from '../engine/exportGenerators';
import type { CorridorCapacityResponse, CorridorSimulationConfig } from '../engine/types';
import type { TranslationDictionary } from '../i18n/translations';

interface RegenGridPanelProps {
  readonly config: CorridorSimulationConfig;
  readonly capacity: CorridorCapacityResponse;
  readonly onSelectTrain: (trainId: string) => void;
  readonly t: TranslationDictionary;
}

export default function RegenGridPanel({ config, capacity, onSelectTrain, t }: RegenGridPanelProps) {
  const regen = capacity.regenerativeBraking;
  const sweep = capacity.speedSweep;
  const fleetRows = useMemo(() => buildFleetComparatorRows(config), [config]);

  const width = 460;
  const height = 205;
  const padL = 36;
  const padR = 12;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxTph = Math.max(45, Math.ceil(Math.max(...sweep.map((s) => s.l3TrainsPerHour)) / 5) * 5 + 5);
  const groupW = plotW / sweep.length;
  const barW = Math.min(18, groupW * 0.36);

  const mapY = (tph: number) => padT + (1 - tph / maxTph) * plotH;
  const yTicks = [0, 15, 30, maxTph].filter((v, i, a) => v <= maxTph && a.indexOf(v) === i);

  return (
    <div className="drawer-stack" data-testid="panel-regen">
      <section className="drawer-card">
        <div className="drawer-card-head">
          <div>
            <h3 className="drawer-card-title">{t.regen.heading}</h3>
            <p className="drawer-card-sub">{t.regen.subtitle}</p>
          </div>
          <span className="status-chip chip-emerald">+{capacity.throughputBoostPercent.toFixed(1)}% L3</span>
        </div>

        <div className="chart-box">
          <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label={t.regen.headwayChartTitle}>
            <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />
            {yTicks.map((val) => {
              const y = mapY(val);
              return (
                <g key={val}>
                  <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E5E7EB" strokeWidth="1" />
                  <text x={padL - 5} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#4B5563" fontFamily="monospace">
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
                      x={cx - groupW * 0.45}
                      y={padT}
                      width={groupW * 0.9}
                      height={plotH}
                      fill="#ECFDF5"
                      opacity="0.85"
                    />
                  )}
                  <rect x={cx - barW - 1} y={yL2} width={barW} height={hL2} fill="#1D4ED8" rx="1" />
                  <rect x={cx + 1} y={yL3} width={barW} height={hL3} fill="#059669" rx="1" />
                  <text x={cx} y={yL3 - 4} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#059669" fontFamily="monospace">
                    +{pt.boostPercent.toFixed(0)}%
                  </text>
                  <text
                    x={cx}
                    y={height - padB + 14}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight={isSelected ? '800' : '600'}
                    fill={isSelected ? '#111827' : '#4B5563'}
                    fontFamily="monospace"
                  >
                    {pt.speedKmh}
                  </text>
                </g>
              );
            })}
            <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke="#9CA3AF" strokeWidth="1" />
          </svg>
        </div>

        <div className="mini-legend">
          <span>
            <i style={{ backgroundColor: '#1D4ED8' }} />
            {t.regen.l2HeadwayLabel}: {capacity.l2TrainsPerHour.toFixed(2)}
          </span>
          <span>
            <i style={{ backgroundColor: '#059669' }} />
            {t.regen.l3HeadwayLabel}: {capacity.l3TrainsPerHour.toFixed(2)}
          </span>
        </div>
      </section>

      <section className="drawer-card">
        <div className="drawer-card-head">
          <h3 className="drawer-card-title">{t.regen.energyFlowTitle}</h3>
          <span className="status-chip chip-emerald">{t.regen.en50163Status}</span>
        </div>

        <div className="metrics-grid-3">
          <div className="metric-tile">
            <div className="metric-tile-label">{t.regen.recoveredPerStop}</div>
            <div className="metric-tile-val tabular emerald">+{regen.recoveredPerStopKwh.toFixed(0)} kWh</div>
          </div>
          <div className="metric-tile">
            <div className="metric-tile-label">{t.regen.dailyRecovery}</div>
            <div className="metric-tile-val tabular emerald">{regen.dailyCorridorRecoveryMwh.toFixed(1)} MWh</div>
          </div>
          <div className="metric-tile">
            <div className="metric-tile-label">{t.regen.catenaryVoltage}</div>
            <div className="metric-tile-val tabular cobalt">{regen.catenaryVoltageKv.toFixed(2)} kV</div>
          </div>
          <div className="metric-tile">
            <div className="metric-tile-label">{t.regen.peakRegenPower}</div>
            <div className="metric-tile-val tabular">{regen.peakRegenPowerMw.toFixed(2)} MW</div>
          </div>
          <div className="metric-tile">
            <div className="metric-tile-label">{t.regen.annualRecovery}</div>
            <div className="metric-tile-val tabular cobalt">{regen.annualCorridorRecoveryGwh.toFixed(2)} GWh</div>
          </div>
          <div className="metric-tile">
            <div className="metric-tile-label">{t.regen.co2Avoided}</div>
            <div className="metric-tile-val tabular">{Math.round(regen.co2AvoidedTonnesPerYear).toLocaleString('en-US')} t</div>
          </div>
        </div>
      </section>

      <section className="drawer-card">
        <div className="drawer-card-head">
          <h3 className="drawer-card-title">{t.regen.fleetTitle}</h3>
          <span className="status-chip chip-cobalt">4 EMU</span>
        </div>
        <div className="table-scroll">
          <table className="swiss-table tabular">
            <thead>
              <tr>
                <th>{t.regen.colFleet}</th>
                <th>{t.regen.colBrake}</th>
                <th>{t.regen.colL3Tph}</th>
                <th>{t.regen.colRegen}</th>
              </tr>
            </thead>
            <tbody>
              {fleetRows.map((row) => (
                <tr
                  key={row.id}
                  className={row.id === config.trainId ? 'row-selected' : 'row-clickable'}
                  onClick={() => onSelectTrain(row.id)}
                >
                  <td style={{ fontWeight: 700 }}>{row.name.split(' ').slice(0, 2).join(' ')}</td>
                  <td>{row.serviceBrakeM.toFixed(0)}m</td>
                  <td className="emerald" style={{ fontWeight: 700 }}>{row.l3Tph.toFixed(1)}</td>
                  <td className="cobalt" style={{ fontWeight: 700 }}>{row.dailyRegenMwh.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
