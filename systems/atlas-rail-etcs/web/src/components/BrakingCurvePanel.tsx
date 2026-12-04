import type { BrakingCurveResponse } from '../engine/types';
import type { TranslationDictionary } from '../i18n/translations';

interface BrakingCurvePanelProps {
  braking: BrakingCurveResponse;
  t: TranslationDictionary;
}

export default function BrakingCurvePanel({ braking, t }: BrakingCurvePanelProps) {
  const width = 820;
  const height = 340;
  const padL = 62;
  const padR = 24;
  const padT = 24;
  const padB = 48;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxDist = braking.curvePoints[braking.curvePoints.length - 1]?.distanceToEoaM || 6000;
  const maxSpeed = Math.max(360, Math.ceil((braking.cruiseSpeedKmh + 30) / 40) * 40);

  // Plot Distance-to-EOA decreasing left->right (Approach on left, EOA = 0m on right)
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

  const yTicks = [0, 80, 160, 240, 320, maxSpeed].filter((v, idx, arr) => v <= maxSpeed && arr.indexOf(v) === idx);
  const xTicks = [maxDist, maxDist * 0.75, maxDist * 0.5, maxDist * 0.25, 0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.braking.heading}</h2>
            <p className="panel-subtitle">{t.braking.subtitle}</p>
          </div>
          <span className="status-chip chip-emerald">
            {braking.etcsLevel} | {braking.trainName}
          </span>
        </div>

        <div className="panel-body">
          <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 8, color: '#111827' }}>
            {t.braking.chartTitle}
          </div>
          <div className="chart-box">
            <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label={t.braking.chartTitle}>
              <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />
              {/* Swiss Coordinate Grid */}
              {yTicks.map((sp) => {
                const y = mapY(sp);
                return (
                  <g key={`y-${sp}`}>
                    <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E5E7EB" strokeWidth="1" />
                    <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#4B5563" fontFamily="monospace">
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
                    <text
                      x={x}
                      y={height - padB + 18}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#4B5563"
                      fontFamily="monospace"
                    >
                      {Math.round(dist)} m
                    </text>
                  </g>
                );
              })}

              {/* EOA Vertical Red Line */}
              <line
                x1={mapX(0)}
                y1={padT}
                x2={mapX(0)}
                y2={height - padB}
                stroke="#DC2626"
                strokeWidth="2"
                strokeDasharray="4 3"
              />
              <text x={mapX(0) - 6} y={padT + 14} textAnchor="end" fontSize="10" fontWeight="700" fill="#DC2626">
                EOA (0 m)
              </text>

              {/* Axes Frame */}
              <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke="#9CA3AF" strokeWidth="1.2" />

              {/* L2 Fixed-Block Stepped Target */}
              <polyline
                fill="none"
                stroke="#1D4ED8"
                strokeWidth="2"
                strokeDasharray="6 4"
                points={toPolyline((p) => p.fixedBlockTargetKmh)}
              />

              {/* EBI Curve */}
              <polyline
                fill="none"
                stroke="#DC2626"
                strokeWidth="2.5"
                points={toPolyline((p) => p.ebiKmh)}
              />

              {/* SBI Curve */}
              <polyline
                fill="none"
                stroke="#EA580C"
                strokeWidth="2"
                strokeDasharray="5 3"
                points={toPolyline((p) => p.sbiKmh)}
              />

              {/* Warning Curve */}
              <polyline
                fill="none"
                stroke="#D97706"
                strokeWidth="1.8"
                points={toPolyline((p) => p.warningKmh)}
              />

              {/* Permitted Curve */}
              <polyline
                fill="none"
                stroke="#059669"
                strokeWidth="3"
                points={toPolyline((p) => p.permittedKmh)}
              />

              {/* Axis Labels */}
              <text
                x={padL + plotW / 2}
                y={height - 8}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#111827"
              >
                {t.braking.xAxis}
              </text>
              <text
                x="18"
                y={padT + plotH / 2}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#111827"
                transform={`rotate(-90 18 ${padT + plotH / 2})`}
              >
                {t.braking.yAxis}
              </text>
            </svg>
          </div>

          <div className="legend-strip" style={{ borderTop: '1px solid #D8DCE2', borderBottom: 'none', marginTop: 10 }}>
            <span className="legend-item">
              <span className="swatch" style={{ backgroundColor: '#DC2626' }} />
              {t.braking.curveEbi}
            </span>
            <span className="legend-item">
              <span className="swatch" style={{ backgroundColor: '#EA580C' }} />
              {t.braking.curveSbi}
            </span>
            <span className="legend-item">
              <span className="swatch" style={{ backgroundColor: '#D97706' }} />
              {t.braking.curveWarning}
            </span>
            <span className="legend-item">
              <span className="swatch" style={{ backgroundColor: '#059669' }} />
              {t.braking.curvePermitted}
            </span>
            <span className="legend-item">
              <span className="swatch" style={{ backgroundColor: '#1D4ED8' }} />
              {t.braking.curveFixedBlock}
            </span>
          </div>
        </div>
      </section>

      <div className="metrics-grid-2">
        <section className="panel-card">
          <div className="panel-header">
            <h3 className="panel-title">{t.braking.davisTitle}</h3>
            <span className="status-chip chip-cobalt">F_r = A + Bv + Cv^2 + mg*sin</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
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
            <div className="metrics-grid-3" style={{ marginTop: 6 }}>
              <div className="metric-tile">
                <div className="metric-tile-label">{t.braking.totalResistance}</div>
                <div className="metric-tile-val tabular">{davis.totalResistanceKn.toFixed(2)} kN</div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">{t.braking.tractionPower}</div>
                <div className="metric-tile-val tabular" style={{ color: '#1D4ED8' }}>
                  {davis.tractionPowerMw.toFixed(2)} MW
                </div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">{t.braking.powerUtil}</div>
                <div className="metric-tile-val tabular">{davis.powerUtilizationPercent.toFixed(1)}%</div>
              </div>
            </div>
          </div>
        </section>

        <section className="panel-card">
          <div className="panel-header">
            <h3 className="panel-title">{t.braking.spacingCompareTitle}</h3>
            <span className="status-chip chip-emerald">-{braking.spacingSavingsPercent.toFixed(1)}%</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="metrics-grid-2">
              <div className="metric-tile">
                <div className="metric-tile-label">{t.braking.l2Spacing}</div>
                <div className="metric-tile-val tabular" style={{ color: '#1D4ED8' }}>
                  {braking.l2FixedBlockSpacingM.toFixed(0)} m
                </div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">{t.braking.l3Spacing}</div>
                <div className="metric-tile-val tabular" style={{ color: '#059669' }}>
                  {braking.l3MovingBlockSpacingM.toFixed(0)} m
                </div>
              </div>
            </div>

            <div className="metrics-grid-2">
              <div className="metric-tile">
                <div className="metric-tile-label">{t.braking.effServiceDecel}</div>
                <div className="metric-tile-val tabular">{braking.effectiveServiceDecelMs2.toFixed(3)} m/s^2</div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">{t.braking.effEmergencyDecel}</div>
                <div className="metric-tile-val tabular" style={{ color: '#DC2626' }}>
                  {braking.effectiveEmergencyDecelMs2.toFixed(3)} m/s^2
                </div>
              </div>
            </div>

            <div className="metrics-grid-2">
              <div className="metric-tile">
                <div className="metric-tile-label">{t.kpi.serviceBrakingDist}</div>
                <div className="metric-tile-val tabular">{braking.serviceBrakingDistanceM.toFixed(0)} m</div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">{t.braking.spacingSaved}</div>
                <div className="metric-tile-val tabular" style={{ color: '#059669' }}>
                  {(braking.l2FixedBlockSpacingM - braking.l3MovingBlockSpacingM).toFixed(0)} m
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
