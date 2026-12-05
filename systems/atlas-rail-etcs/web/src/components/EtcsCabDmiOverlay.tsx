import { forwardRef, useImperativeHandle, useRef } from 'react';
import type { BrakingCurveResponse, CorridorCapacityResponse, InjectedIncident } from '../engine/types';

export interface CabDmiTelemetryHandle {
  updateLiveTelemetry: (speedKmh: number, distEoaM: number, regenMw: number) => void;
}

interface EtcsCabDmiOverlayProps {
  readonly initialSpeedKmh: number;
  readonly initialDistEoaM: number;
  readonly initialRegenMw: number;
  readonly braking: BrakingCurveResponse;
  readonly capacity: CorridorCapacityResponse;
  readonly activeIncident: InjectedIncident | null;
}

const MAX_DIAL = 360;
const START_DEG = -128;
const SWEEP_DEG = 256;
const DIAL_CX = 104;
const DIAL_CY = 94;
const DIAL_R = 72;

function speedToDeg(v: number): number {
  return START_DEG + (Math.max(0, Math.min(MAX_DIAL, v)) / MAX_DIAL) * SWEEP_DEG;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
}

const MAJOR_TICKS = [0, 40, 80, 120, 160, 200, 240, 280, 320, 360] as const;

export const EtcsCabDmiOverlay = forwardRef<CabDmiTelemetryHandle, EtcsCabDmiOverlayProps>(
  function EtcsCabDmiOverlay(
    {
      initialSpeedKmh,
      initialDistEoaM,
      initialRegenMw,
      braking,
      capacity,
      activeIncident,
    },
    ref,
  ) {
    const needleGroupRef = useRef<SVGGElement | null>(null);
    const speedTextRef = useRef<SVGTextElement | null>(null);
    const regenLineRef = useRef<HTMLSpanElement | null>(null);
    const eoaFillRef = useRef<HTMLDivElement | null>(null);
    const eoaValRef = useRef<HTMLDivElement | null>(null);

    const serviceDistRef = useRef(braking.serviceBrakingDistanceM);
    serviceDistRef.current = braking.serviceBrakingDistanceM;
    const busKvRef = useRef(capacity.regenerativeBraking.catenaryVoltageKv);
    busKvRef.current = capacity.regenerativeBraking.catenaryVoltageKv;

    // Field-Hardening Rule 9: direct DOM ref mutation (zero React setState inside rAF!)
    useImperativeHandle(ref, () => ({
      updateLiveTelemetry(speedKmh: number, distEoaM: number, regenMw: number) {
        if (needleGroupRef.current) {
          needleGroupRef.current.setAttribute(
            'transform',
            `rotate(${speedToDeg(speedKmh).toFixed(1)} ${DIAL_CX} ${DIAL_CY})`,
          );
        }
        if (speedTextRef.current) {
          speedTextRef.current.textContent = String(Math.round(speedKmh));
        }
        const ratio = Math.max(0.05, Math.min(1, distEoaM / Math.max(serviceDistRef.current, 1000)));
        if (eoaFillRef.current) {
          eoaFillRef.current.style.height = `${Math.round(ratio * 100)}%`;
        }
        if (eoaValRef.current) {
          eoaValRef.current.textContent = `${Math.round(distEoaM)}m`;
        }
        if (regenLineRef.current) {
          const regenTag = regenMw > 0 ? `+${regenMw.toFixed(1)} MW` : 'TRACTION';
          regenLineRef.current.textContent = `${busKvRef.current.toFixed(2)} kV · ${regenTag}`;
        }
      },
    }));

    const permittedKmh =
      activeIncident?.kind === 'tsr'
        ? Math.min(braking.cruiseSpeedKmh, activeIncident.speedLimitKmh ?? 120)
        : braking.cruiseSpeedKmh;
    const warningKmh = Math.min(MAX_DIAL, permittedKmh + 10);
    const ebiKmh = Math.min(MAX_DIAL, permittedKmh + 20);

    const needleDeg = speedToDeg(initialSpeedKmh);
    const isIntervention = activeIncident?.kind === 'ebi';
    const eoaRatio = Math.max(
      0.05,
      Math.min(1, initialDistEoaM / Math.max(braking.serviceBrakingDistanceM, 1000)),
    );

    return (
      <div className="cab-dmi-overlay" aria-label="ETCS Driver Machine Interface" data-testid="cab-dmi-overlay">
        <div className="cab-dmi-top">
          <div className="cab-dmi-eoa">
            <div className="cab-dmi-eoa-label">EOA</div>
            <div className="cab-dmi-eoa-track">
              <div
                ref={eoaFillRef}
                className={`cab-dmi-eoa-fill ${isIntervention ? 'is-alert' : ''}`}
                style={{ height: `${Math.round(eoaRatio * 100)}%` }}
              />
            </div>
            <div ref={eoaValRef} className="cab-dmi-eoa-val tabular">
              {Math.round(initialDistEoaM)}m
            </div>
          </div>

          <svg
            className="cab-dmi-svg"
            viewBox="0 0 208 172"
            width="160"
            height="132"
            role="img"
            aria-label="ETCS DMI Speedometer"
          >
            <circle cx={DIAL_CX} cy={DIAL_CY} r="84" fill="#071122" stroke="#334155" strokeWidth="2.2" />

            {/* Dial background arc */}
            <path
              d={describeArc(DIAL_CX, DIAL_CY, DIAL_R, START_DEG, START_DEG + SWEEP_DEG)}
              fill="none"
              stroke="#1e293b"
              strokeWidth="8.5"
              strokeLinecap="round"
            />

            {/* UNISIG Permitted Green Arc */}
            <path
              d={describeArc(DIAL_CX, DIAL_CY, DIAL_R, START_DEG, speedToDeg(permittedKmh))}
              fill="none"
              stroke="#10b981"
              strokeWidth="7.5"
            />

            {/* Warning Amber Hook */}
            <path
              d={describeArc(DIAL_CX, DIAL_CY, DIAL_R, speedToDeg(permittedKmh), speedToDeg(warningKmh))}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="8.5"
            />

            {/* SBI / EBI Intervention Crimson Hook */}
            <path
              d={describeArc(DIAL_CX, DIAL_CY, DIAL_R, speedToDeg(warningKmh), speedToDeg(ebiKmh))}
              fill="none"
              stroke="#ef4444"
              strokeWidth="9.5"
            />

            {/* Tick marks & speed labels (clean spacing, zero collision with footer!) */}
            {MAJOR_TICKS.map((val) => {
              const deg = speedToDeg(val);
              const pOuter = polarToCartesian(DIAL_CX, DIAL_CY, 64, deg);
              const pInner = polarToCartesian(DIAL_CX, DIAL_CY, 56, deg);
              const pLabel = polarToCartesian(DIAL_CX, DIAL_CY, 45, deg);
              return (
                <g key={val}>
                  <line
                    x1={pOuter.x}
                    y1={pOuter.y}
                    x2={pInner.x}
                    y2={pInner.y}
                    stroke="#cbd5e1"
                    strokeWidth="1.6"
                  />
                  <text
                    x={pLabel.x}
                    y={pLabel.y + 3}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#cbd5e1"
                    fontFamily="monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Speedometer Needle */}
            <g ref={needleGroupRef} transform={`rotate(${needleDeg.toFixed(1)} ${DIAL_CX} ${DIAL_CY})`}>
              <polygon
                points={`${DIAL_CX - 3},${DIAL_CY + 4} ${DIAL_CX + 3},${DIAL_CY + 4} ${DIAL_CX + 1},${DIAL_CY - 62} ${DIAL_CX - 1},${DIAL_CY - 62}`}
                fill={isIntervention ? '#ef4444' : '#f8fafc'}
              />
              <circle
                cx={DIAL_CX}
                cy={DIAL_CY}
                r="14"
                fill="#0f172a"
                stroke={isIntervention ? '#ef4444' : '#38bdf8'}
                strokeWidth="2.4"
              />
            </g>

            {/* Center digital speed readout */}
            <text
              ref={speedTextRef}
              x={DIAL_CX}
              y={DIAL_CY + 4}
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              fill="#ffffff"
              fontFamily="monospace"
            >
              {Math.round(initialSpeedKmh)}
            </text>
            <text
              x={DIAL_CX}
              y={DIAL_CY + 30}
              textAnchor="middle"
              fontSize="8"
              fontWeight="700"
              fill="#94a3b8"
              fontFamily="monospace"
            >
              km/h
            </text>
          </svg>
        </div>

        {/* Dedicated crisp footer strip below dial — zero overlap with 0 / 360 ticks! */}
        <div className="cab-dmi-footer tabular">
          <span className={`cab-dmi-mode ${isIntervention ? 'is-alert' : ''}`}>
            ETCS {braking.etcsLevel} · {isIntervention ? 'EBI TRIP' : 'FS'}
          </span>
          <span ref={regenLineRef} className="cab-dmi-power">
            {capacity.regenerativeBraking.catenaryVoltageKv.toFixed(2)} kV ·{' '}
            {initialRegenMw > 0 ? `+${initialRegenMw.toFixed(1)} MW` : 'TRACTION'}
          </span>
        </div>
      </div>
    );
  },
);
