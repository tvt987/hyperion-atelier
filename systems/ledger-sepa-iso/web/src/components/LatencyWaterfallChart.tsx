import type { ClearPaymentResponse } from '../engine/types';
import type { Dictionary } from '../i18n/translations';

interface LatencyWaterfallChartProps {
  result: ClearPaymentResponse;
  t: Dictionary;
}

export default function LatencyWaterfallChart({ result, t }: LatencyWaterfallChartProps) {
  const stageLabels: Record<string, string> = {
    originator_psp: t.pipeline.stageOriginator,
    iso_pacs008: t.pipeline.stageIsoParse,
    aml_sanctions: t.pipeline.stageSanctions,
    tips_rtgs: t.pipeline.stageTips,
    beneficiary_credit: t.pipeline.stageBeneficiary
  };

  const width = 680;
  const height = 278;
  const padLeft = 175;
  const padRight = 76;
  const padTop = 34;
  const plotW = width - padLeft - padRight;
  const rowH = 38;

  const maxAxisMs = Math.max(2200, Math.ceil((result.totalLatencyMs + 300) / 500) * 500);
  const toX = (ms: number) => padLeft + (Math.min(ms, maxAxisMs) / maxAxisMs) * plotW;

  const targetX = toX(result.targetSlaMs);
  const ticks = [0, 500, 1000, 1500, 1800, maxAxisMs].filter((v, i, arr) => v <= maxAxisMs && arr.indexOf(v) === i);

  let running = 0;

  return (
    <div className="svg-chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label={t.pipeline.waterfallTitle}>
        <rect x="0" y="0" width={width} height={height} fill="#FAF9F6" rx="10" stroke="#E5E2DC" />

        {/* Vertical Grid & Ticks */}
        {ticks.map((ms) => {
          const x = toX(ms);
          const isSla = ms === result.targetSlaMs;
          return (
            <g key={ms}>
              <line
                x1={x}
                y1={padTop}
                x2={x}
                y2={height - 34}
                stroke={isSla ? '#B45309' : '#E5E2DC'}
                strokeWidth={isSla ? 1.8 : 1}
                strokeDasharray={isSla ? '5 4' : '2 3'}
              />
              <text
                x={x}
                y={height - 16}
                textAnchor="middle"
                fontSize="10"
                fontFamily="Consolas, monospace"
                fontWeight={isSla ? '700' : '500'}
                fill={isSla ? '#B45309' : '#687282'}
              >
                {ms} ms
              </text>
            </g>
          );
        })}

        {/* SLA Target Marker Header */}
        <rect x={targetX - 58} y="8" width="116" height="18" rx="4" fill="#FFFBEB" stroke="#FDE68A" />
        <text x={targetX} y="20" textAnchor="middle" fontSize="9.5" fontWeight="700" fontFamily="Consolas, monospace" fill="#B45309">
          {t.pipeline.slaTargetLabel}
        </text>

        {/* EPC Hard Limit Badge */}
        <rect x={width - 148} y="8" width="136" height="18" rx="4" fill="#ECFDF5" stroke="#A7F3D0" />
        <text x={width - 80} y="20" textAnchor="middle" fontSize="9.5" fontWeight="700" fontFamily="Consolas, monospace" fill="#047857">
          {t.pipeline.epcLimitLabel}
        </text>

        {/* Waterfall Bars */}
        {result.latencyWaterfall.map((stage, idx) => {
          const y = padTop + 10 + idx * rowH;
          const startX = toX(running);
          const endX = toX(stage.cumulativeMs);
          const barW = Math.max(stage.durationMs > 0 ? 6 : 2, endX - startX);
          running = stage.cumulativeMs;

          let fill = '#1E3A8A';
          if (stage.status === 'SETTLED') fill = '#047857';
          else if (stage.status === 'QUARANTINED' || stage.status === 'REJECTED' || stage.status === 'RJCT_SENT' || stage.status === 'INSUFFICIENT_LIQ') fill = '#BE123C';
          else if (stage.status === 'SKIPPED' || stage.status === 'ABORTED') fill = '#CBD5E1';

          return (
            <g key={stage.stageKey}>
              <text
                x={padLeft - 10}
                y={y + 15}
                textAnchor="end"
                fontSize="11"
                fontWeight="600"
                fill="#141923"
                fontFamily="Segoe UI, sans-serif"
              >
                {stageLabels[stage.stageKey] ?? stage.label}
              </text>

              <rect x={padLeft} y={y + 2} width={plotW} height="20" rx="4" fill="#F3F1EC" />
              <rect x={startX} y={y + 2} width={barW} height="20" rx="4" fill={fill} />

              <text
                x={Math.min(endX + 8, width - 64)}
                y={y + 16}
                fontSize="10.5"
                fontWeight="700"
                fontFamily="Consolas, monospace"
                fill={fill === '#CBD5E1' ? '#687282' : fill}
              >
                {stage.durationMs > 0 ? `+${stage.durationMs.toFixed(0)}ms` : 'SKIP'}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
