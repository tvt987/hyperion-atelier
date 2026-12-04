import React from "react";
import type {
  PlasmaSimulationParams,
  PlasmaSimulationResult,
} from "../engine/tokamakPhysics";
import type { TranslationCatalog } from "../i18n/translations";

interface PoloidalFluxSvgProps {
  params: PlasmaSimulationParams;
  result: PlasmaSimulationResult;
  t: TranslationCatalog;
  compact?: boolean;
}

export const PoloidalFluxSvg: React.FC<PoloidalFluxSvgProps> = ({
  params,
  result,
  t,
  compact = false,
}) => {
  const width = compact ? 360 : 420;
  const height = compact ? 260 : 340;
  const r0 = params.majorRadiusM;
  const a = params.minorRadiusM;
  const kappa = params.elongation;

  const rMin = r0 - a * 1.45;
  const rMax = r0 + a * 1.45;
  const zSpan = a * kappa * 1.42;

  const padL = 42;
  const padR = 24;
  const padT = 22;
  const padB = 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const mapR = (r: number) => padL + ((r - rMin) / (rMax - rMin)) * plotW;
  const mapZ = (z: number) => padT + ((zSpan - z) / (2 * zSpan)) * plotH;

  const xPointR = r0 - 0.35 * a * params.triangularity;
  const xPointZ = -a * kappa * 1.15;
  const divertorY = mapZ(xPointZ - 0.2 * a);

  const heatPct = Math.min(
    100,
    (result.divertorHeatLoadMwM2 / (result.divertorLimitMwM2 * 2.0)) * 100
  );
  const heatExceeded = result.divertorHeatLoadMwM2 > result.divertorLimitMwM2;

  return (
    <div className="poloidal-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="analytics-svg"
        role="img"
        aria-label={t.lawsonSection.poloidalTitle}
      >
        <defs>
          <radialGradient id="fluxGlow" cx="50%" cy="48%" r="50%">
            <stop offset="0%" stopColor="#EC4899" stopOpacity="0.48" />
            <stop offset="60%" stopColor="#A855F7" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#07080F" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          fill="#090B16"
          stroke="#1E2540"
          strokeWidth="1"
        />

        {/* Magnetic axis crosshairs */}
        <line
          x1={mapR(r0)}
          y1={padT}
          x2={mapR(r0)}
          y2={padT + plotH}
          stroke="#1E293B"
          strokeDasharray="3 4"
        />
        <line
          x1={padL}
          y1={mapZ(0)}
          x2={padL + plotW}
          y2={mapZ(0)}
          stroke="#1E293B"
          strokeDasharray="3 4"
        />

        {/* Nested Miller D-shaped flux surfaces */}
        {result.fluxContours
          .slice()
          .reverse()
          .map((contour, idx) => {
            const d = contour.points
              .map(
                (pt, i) =>
                  `${i === 0 ? "M" : "L"}${mapR(pt[0]).toFixed(1)},${mapZ(
                    pt[1]
                  ).toFixed(1)}`
              )
              .join(" ");
            const isSeparatrix = contour.rho >= 0.99;
            const strokeColor = isSeparatrix
              ? "#06B6D4"
              : idx === 1
              ? "#A855F7"
              : idx === 2
              ? "#C084FC"
              : "#EC4899";
            return (
              <path
                key={contour.rho}
                d={`${d} Z`}
                fill={isSeparatrix ? "url(#fluxGlow)" : "none"}
                stroke={strokeColor}
                strokeWidth={isSeparatrix ? 2.1 : 1.35}
                opacity={isSeparatrix ? 0.95 : 0.78}
              />
            );
          })}

        {/* Lower Single-Null X-Point & Divertor Strike Legs */}
        <line
          x1={mapR(xPointR)}
          y1={mapZ(xPointZ)}
          x2={mapR(xPointR - 0.35 * a)}
          y2={divertorY}
          stroke={heatExceeded ? "#F43F5E" : "#F59E0B"}
          strokeWidth="2.2"
        />
        <line
          x1={mapR(xPointR)}
          y1={mapZ(xPointZ)}
          x2={mapR(xPointR + 0.42 * a)}
          y2={divertorY}
          stroke={heatExceeded ? "#F43F5E" : "#F59E0B"}
          strokeWidth="2.2"
        />

        {/* Tungsten Divertor Cassette Targets */}
        <path
          d={`M ${mapR(xPointR - 0.55 * a)} ${divertorY + 2} L ${mapR(
            xPointR - 0.1 * a
          )} ${divertorY - 4} L ${mapR(xPointR + 0.05 * a)} ${
            divertorY - 10
          } L ${mapR(xPointR + 0.2 * a)} ${divertorY - 4} L ${mapR(
            xPointR + 0.6 * a
          )} ${divertorY + 2}`}
          fill="none"
          stroke={heatExceeded ? "#F43F5E" : "#F59E0B"}
          strokeWidth="3.5"
          strokeLinecap="round"
        />

        {/* Magnetic Axis Dot */}
        <circle
          cx={mapR(r0 + 0.08 * a)}
          cy={mapZ(0)}
          r="3.8"
          fill="#FFFFFF"
          stroke="#EC4899"
          strokeWidth="2"
        />

        {/* Axis labels */}
        <text
          x={mapR(r0)}
          y={height - 10}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="10.5"
        >
          Major Radius R (R0 = {r0.toFixed(2)} m, a = {a.toFixed(2)} m)
        </text>
        <text
          x={padL + 8}
          y={padT + 15}
          fill="#06B6D4"
          fontSize="10.5"
          fontWeight="600"
        >
          kappa={kappa.toFixed(2)} | delta={params.triangularity.toFixed(2)}
        </text>
        <text
          x={padL + plotW - 8}
          y={padT + 15}
          textAnchor="end"
          fill={heatExceeded ? "#F43F5E" : "#F59E0B"}
          fontSize="10.5"
          fontWeight="700"
        >
          q_div: {result.divertorHeatLoadMwM2.toFixed(2)} MW/m^2
        </text>
      </svg>

      {/* Divertor Tungsten Monoblock Thermal Load Bar */}
      <div className="divertor-meter">
        <div className="divertor-meter-head">
          <span>{t.kpi.divertorHeat}</span>
          <strong className={heatExceeded ? "text-danger" : "text-cyan"}>
            {result.divertorHeatLoadMwM2.toFixed(2)} / {result.divertorLimitMwM2.toFixed(0)} MW/m^2
          </strong>
        </div>
        <div className="meter-track">
          <div
            className={`meter-fill ${heatExceeded ? "meter-fill-danger" : "meter-fill-amber"}`}
            style={{ width: `${heatPct.toFixed(1)}%` }}
          />
          <div className="meter-limit-tick" style={{ left: "50%" }} />
        </div>
        <div className="meter-caption">{t.lawsonSection.divertorLimitLabel}</div>
      </div>
    </div>
  );
};
