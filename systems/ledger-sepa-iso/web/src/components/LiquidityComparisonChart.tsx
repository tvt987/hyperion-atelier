import type { NetLiquidityResponse } from '../engine/types';
import type { Dictionary } from '../i18n/translations';

interface LiquidityComparisonChartProps {
  netting: NetLiquidityResponse;
  t: Dictionary;
}

export default function LiquidityComparisonChart({ netting, t }: LiquidityComparisonChartProps) {
  const width = 680;
  const height = 270;
  const grossM = netting.grossLiquidityRequiredEur / 1_000_000;
  const bilateralM = netting.bilateralNetLiquidityRequiredEur / 1_000_000;
  const multiM = netting.multilateralNetLiquidityRequiredEur / 1_000_000;

  const maxM = Math.max(50, Math.ceil(grossM / 50) * 50);
  const padLeft = 175;
  const padRight = 98;
  const plotW = width - padLeft - padRight;

  const bars = [
    { label: t.netting.grossBar, valueM: grossM, color: '#64748B', pctText: '100.0%' },
    {
      label: t.netting.bilateralBar,
      valueM: bilateralM,
      color: '#B45309',
      pctText: `-${netting.bilateralSavingsPct.toFixed(1)}%`
    },
    {
      label: t.netting.multilateralBar,
      valueM: multiM,
      color: '#047857',
      pctText: `-${netting.multilateralSavingsPct.toFixed(1)}%`
    }
  ];

  return (
    <div className="svg-chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label={t.netting.chartTitle}>
        <rect x="0" y="0" width={width} height={height} fill="#FAF9F6" rx="10" stroke="#E5E2DC" />

        {/* Vertical axis guide lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const x = padLeft + frac * plotW;
          const val = Math.round(maxM * frac);
          return (
            <g key={frac}>
              <line x1={x} y1="26" x2={x} y2="218" stroke="#E5E2DC" strokeDasharray="3 3" />
              <text x={x} y="236" textAnchor="middle" fontSize="10" fontFamily="Consolas, monospace" fill="#687282">
                EUR {val}M
              </text>
            </g>
          );
        })}

        {/* Comparison Bars */}
        {bars.map((bar, idx) => {
          const y = 44 + idx * 58;
          const barW = Math.max(8, (bar.valueM / maxM) * plotW);
          return (
            <g key={bar.label}>
              <text x={padLeft - 12} y={y + 20} textAnchor="end" fontSize="11.5" fontWeight="700" fill="#141923">
                {bar.label}
              </text>
              <rect x={padLeft} y={y} width={plotW} height="32" rx="6" fill="#F3F1EC" />
              <rect x={padLeft} y={y} width={barW} height="32" rx="6" fill={bar.color} />

              <text
                x={padLeft + barW + 10}
                y={y + 15}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="Consolas, monospace"
                fill={bar.color}
              >
                EUR {bar.valueM.toFixed(1)}M
              </text>
              <text
                x={padLeft + barW + 10}
                y={y + 29}
                fontSize="10"
                fontWeight="600"
                fontFamily="Consolas, monospace"
                fill="#434B59"
              >
                {bar.pctText}
              </text>
            </g>
          );
        })}

        {/* Savings Highlight Ribbon */}
        <rect x="20" y="246" width={width - 40} height="18" rx="4" fill="#ECFDF5" stroke="#A7F3D0" />
        <text x={width / 2} y="259" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="Consolas, monospace" fill="#047857">
          {t.netting.savedLabel}: EUR {(netting.liquiditySavedVsGrossEur / 1_000_000).toFixed(2)}M ({netting.multilateralSavingsPct.toFixed(1)}%) | {t.netting.zeroSumVerified}
        </text>
      </svg>
    </div>
  );
}
