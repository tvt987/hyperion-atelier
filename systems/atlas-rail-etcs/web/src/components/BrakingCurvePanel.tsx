import type { BrakingCurveResponse } from '../engine/types';
import type { TranslationDictionary } from '../i18n/translations';

interface BrakingCurvePanelProps {
  readonly braking: BrakingCurveResponse;
  readonly t: TranslationDictionary;
}

export default function BrakingCurvePanel({ braking, t }: BrakingCurvePanelProps) {
  const width = 460;
  const height = 225;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxDist = braking.curvePoints[braking.curvePoints.length - 1]?.distanceToEoaM || 6000;
  const maxSpeed = Math.max(360, Math.ceil((braking.cruiseSpeedKmh + 30) / 40) * 40);

  const mapX = (distM: number) => padL + ((maxDist - distM) / maxDist) * plotW;
  const mapY = (speedKmh: number) => padT + (1 - speedKmh / maxSpeed) * plotH;

  const toPolyline = (selector: (pt: BrakingCurveResponse['curvePoints'][number]) => number) =>
    braking.curvePoints
      .slice()
      .reverse()
      .map((pt) => `${mapX(pt.distanceToEoaM).toFixed(1)},${mapY(selector(pt)).toFixed(1)}`)
      .join(' ');

  const davis = braking.davisResistance;
  const maxTerm = Math.max(
    1,
    Math.abs(davis.rollingKn),
    Math.abs(davis.mechanicalKn),
    Math.abs(davis.aerodynamicKn),
    Math.abs(davis.gradientKn),
  );

  const davisRows = [
    { label: t.braking.rollingTerm, val: davis.rollingKn, color: '#4B5563' },
    { label: t.braking.mechanicalTerm, val: davis.mechanicalKn, color: '#1D4ED8' },
    { label: t.braking.aeroTerm, val: davis.aerodynamicKn, color: '#DC2626' },
    { label: t.braking.gradientTerm, val: davis.gradientKn, color: '#D97706' },
  ];

  const yTicks = [0, 100, 200, 300, maxSpeed].filter((v, idx, arr) => v <= maxSpeed && arr.indexOf(v) === idx);
  const xTicks = [maxDist, maxDist * 0.5, 0];

  return (
    <div className="drawer-stack" data-testid="panel-braking">
      <section className="drawer-card">
        <div className="drawer-card-head">
          <div>
            <h3 className="drawer-card-title">{t.braking.heading}</h3>
            <p className="drawer-card-sub">{t.braking.subtitle}</p>
          </div>
          <span className="status-chip chip-emerald">{braking.etcsLevel}</span>
        </div>

        <div className="chart-box">
          <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label={t.braking.chartTitle}>
            <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />
            {yTicks.map((sp) => {
              const y = mapY(sp);
              return (
                <g key={`y-${sp}`}>
                  <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E5E7EB" strokeWidth="1" />
                  <text x={padL - 6} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#4B5563" fontFamily="monospace">
                    {sp.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {xTicks.map((dist) => {
              const x = mapX(dist);
              return (
                <g key={`x-${dist}`}>
                  <line x1={x} y1={padT} x2={x} y2={height - padB} stroke="#E5E7EB" strokeWidth="1" />
                  <text x={x} y={height - padB + 14} textAnchor="middle" fontSize="9.5" fill="#4B5563" fontFamily="monospace">
                    {Math.round(dist)}m
                  </text>
                </g>
              );
            })}

            <line x1={mapX(0)} y1={padT} x2={mapX(0)} y2={height - padB} stroke="#DC2626" strokeWidth="1.6" strokeDasharray="4 3" />
            <text x={mapX(0) - 5} y={padT + 11} textAnchor="end" fontSize="8.5" fontWeight="700" fill="#DC2626">
              EOA 0m
            </text>

            <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke="#9CA3AF" strokeWidth="1" />

            <polyline fill="none" stroke="#1D4ED8" strokeWidth="1.8" strokeDasharray="5 3" points={toPolyline((p) => p.fixedBlockTargetKmh)} />
            <polyline fill="none" stroke="#DC2626" strokeWidth="2.2" points={toPolyline((p) => p.ebiKmh)} />
            <polyline fill="none" stroke="#EA580C" strokeWidth="1.8" strokeDasharray="4 2" points={toPolyline((p) => p.sbiKmh)} />
            <polyline fill="none" stroke="#D97706" strokeWidth="1.6" points={toPolyline((p) => p.warningKmh)} />
            <polyline fill="none" stroke="#059669" strokeWidth="2.6" points={toPolyline((p) => p.permittedKmh)} />

            <text x={padL + plotW / 2} y={height - 5} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#111827">
              {t.braking.xAxis}
            </text>
          </svg>
        </div>

        <div className="mini-legend">
          <span><i style={{ backgroundColor: '#059669' }} />{t.braking.curvePermitted}</span>
          <span><i style={{ backgroundColor: '#D97706' }} />{t.braking.curveWarning}</span>
          <span><i style={{ backgroundColor: '#EA580C' }} />{t.braking.curveSbi}</span>
          <span><i style={{ backgroundColor: '#DC2626' }} />{t.braking.curveEbi}</span>
          <span><i style={{ backgroundColor: '#1D4ED8' }} />{t.braking.curveFixedBlock}</span>
        </div>
      </section>

      <section className="drawer-card">
        <div className="drawer-card-head">
          <h3 className="drawer-card-title">{t.braking.spacingCompareTitle}</h3>
          <span className="status-chip chip-emerald">-{braking.spacingSavingsPercent.toFixed(1)}%</span>
        </div>
        <div className="metrics-grid-2">
          <div className="metric-tile">
            <div className="metric-tile-label">{t.braking.l2Spacing}</div>
            <div className="metric-tile-val tabular cobalt">{braking.l2FixedBlockSpacingM.toFixed(0)} m</div>
          </div>
          <div className="metric-tile">
            <div className="metric-tile-label">{t.braking.l3Spacing}</div>
            <div className="metric-tile-val tabular emerald">{braking.l3MovingBlockSpacingM.toFixed(0)} m</div>
          </div>
          <div className="metric-tile">
            <div className="metric-tile-label">{t.braking.effServiceDecel}</div>
            <div className="metric-tile-val tabular">{braking.effectiveServiceDecelMs2.toFixed(3)} m/s^2</div>
          </div>
          <div className="metric-tile">
            <div className="metric-tile-label">{t.braking.effEmergencyDecel}</div>
            <div className="metric-tile-val tabular crimson">{braking.effectiveEmergencyDecelMs2.toFixed(3)} m/s^2</div>
          </div>
        </div>
      </section>

      <section className="drawer-card">
        <div className="drawer-card-head">
          <h3 className="drawer-card-title">{t.braking.davisTitle}</h3>
          <span className="status-chip chip-cobalt">{davis.tractionPowerMw.toFixed(2)} MW</span>
        </div>
        <div className="davis-bars">
          {davisRows.map((row) => {
            const pct = Math.min(100, (Math.abs(row.val) / maxTerm) * 100);
            return (
              <div key={row.label}>
                <div className="control-label-row">
                  <span>{row.label}</span>
                  <span className="control-value tabular" style={{ color: row.color }}>
                    {row.val >= 0 ? '+' : ''}
                    {row.val.toFixed(2)} kN
                  </span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${pct}%`, backgroundColor: row.color }} />
                </div>
              </div>
            );
          })}
        </div>
        <div className="metrics-grid-3" style={{ marginTop: 10 }}>
          <div className="metric-tile">
            <div className="metric-tile-label">{t.braking.totalResistance}</div>
            <div className="metric-tile-val tabular">{davis.totalResistanceKn.toFixed(1)} kN</div>
          </div>
          <div className="metric-tile">
            <div className="metric-tile-label">{t.braking.tractionPower}</div>
            <div className="metric-tile-val tabular cobalt">{davis.tractionPowerMw.toFixed(2)} MW</div>
          </div>
          <div className="metric-tile">
            <div className="metric-tile-label">{t.braking.powerUtil}</div>
            <div className="metric-tile-val tabular">{davis.powerUtilizationPercent.toFixed(1)}%</div>
          </div>
        </div>
      </section>
    </div>
  );
}
