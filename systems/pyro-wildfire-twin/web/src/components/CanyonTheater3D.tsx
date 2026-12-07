import { useEffect, useRef, useState } from "react";
import {
  SierraCanyonEngine,
  type SierraCanyonState,
  type TacticalCameraPreset,
  type TerrainClickPayload,
  type TerrainClickTool,
} from "../engines/sierraCanyonEngine";
import {
  WILDFIRE_ACTIVITY_PHASES,
  type WildfireActivityPhaseId,
} from "../engines/wildfireActivityDirector";
import type { ProjectedCalloutPin, TacticalOverlayMode, TvtStageMetrics } from "../graphics";
import {
  evaluateSpreadAtMinute,
  type SpreadSimulationRequest,
  type SpreadSimulationResponse,
} from "../physics/rothermel";
import type { TranslationBundle } from "../i18n/translations";

export interface CanyonTheater3DProps {
  params: SpreadSimulationRequest;
  sim: SpreadSimulationResponse;
  forecastMinute: number;
  timeOfDayHours: number;
  overlayMode: TacticalOverlayMode;
  cameraPreset: TacticalCameraPreset;
  clickTool: TerrainClickTool;
  ignitionXZ: readonly [number, number];
  retardantAnchorXZ: readonly [number, number] | null;
  isPlaying: boolean;
  activityPhase: WildfireActivityPhaseId;
  autoCycle: boolean;
  tourActive: boolean;
  tourStopIndex: number;
  soundEnabled: boolean;
  docsOpen: boolean;
  cameraResetSignal: number;
  lastActionToast: string | null;
  t: TranslationBundle;
  onTerrainClick: (hit: TerrainClickPayload) => void;
  onSelectActivityPhase: (phase: WildfireActivityPhaseId, fromAuto?: boolean) => void;
  onToggleAutoCycle: () => void;
  onTourStateChange: (active: boolean, stopIndex: number) => void;
  onMetricsUpdate?: (metrics: TvtStageMetrics) => void;
}

/** Clean deterministic SVG fallback if hardware/software WebGL context fails to initialize. */
function TopographicSvgFallback({
  params,
  sim,
  t,
}: {
  params: SpreadSimulationRequest;
  sim: SpreadSimulationResponse;
  t: TranslationBundle;
}) {
  const scale = 150 / Math.max(sim.final_head_distance_uncontained_m, 900);
  const rxU = Math.max(20, sim.final_head_distance_uncontained_m * scale * 0.55);
  const ryU = Math.max(12, rxU / Math.max(sim.length_to_breadth_ratio, 1.0));
  const rxC = Math.max(15, sim.final_head_distance_contained_m * scale * 0.55);
  const ryC = Math.max(10, rxC / Math.max(sim.length_to_breadth_ratio, 1.0));
  const dropPx = Math.min(185, params.retardant_drop_distance_m * scale);
  const angleDeg = params.wind_azimuth_deg - 90;

  return (
    <div className="webgl-fallback-shell" role="img" aria-label={t.webglFallbackTitle}>
      <svg viewBox="0 0 640 400" className="fallback-svg">
        <rect width="640" height="400" fill="#0e1114" />
        {[50, 100, 150, 200, 250].map((r) => (
          <ellipse
            key={r}
            cx="320"
            cy="210"
            rx={r * 1.4}
            ry={r * 0.72}
            fill="none"
            stroke="#22c55e"
            strokeOpacity="0.18"
            strokeWidth="1"
            strokeDasharray="6 4"
          />
        ))}
        <g transform={`translate(240, 220) rotate(${angleDeg})`}>
          <ellipse cx={rxU * 0.65} cy={0} rx={rxU} ry={ryU} fill="#f97316" fillOpacity="0.22" stroke="#f97316" strokeWidth="2" strokeDasharray="6 4" />
          <ellipse cx={rxC * 0.65} cy={0} rx={rxC} ry={ryC} fill="#fbbf24" fillOpacity="0.34" stroke="#fbbf24" strokeWidth="2" />
          {params.retardant_deployed && (
            <path d={`M ${dropPx - 14} ${-ryU * 1.15} Q ${dropPx + 14} 0 ${dropPx - 14} ${ryU * 1.15}`} fill="none" stroke="#ec4899" strokeWidth="6" strokeLinecap="round" />
          )}
          <circle cx="0" cy="0" r="5" fill="#fbbf24" stroke="#0e1114" strokeWidth="2" />
        </g>
        <text x="20" y="34" fill="#f1f5f9" fontSize="13" fontFamily="JetBrains Mono, monospace">
          {t.webglFallbackTitle}
        </text>
        <text x="20" y="52" fill="#94a3b8" fontSize="11" fontFamily="Space Grotesk, sans-serif">
          {t.webglFallbackSubtitle}
        </text>
      </svg>
    </div>
  );
}

export default function CanyonTheater3D({
  params,
  sim,
  forecastMinute,
  timeOfDayHours,
  overlayMode,
  cameraPreset,
  clickTool,
  ignitionXZ,
  retardantAnchorXZ,
  isPlaying,
  activityPhase,
  autoCycle,
  tourActive,
  tourStopIndex,
  soundEnabled,
  docsOpen,
  cameraResetSignal,
  lastActionToast,
  t,
  onTerrainClick,
  onSelectActivityPhase,
  onToggleAutoCycle,
  onTourStateChange,
  onMetricsUpdate,
}: CanyonTheater3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SierraCanyonEngine | null>(null);
  const onClickRef = useRef(onTerrainClick);
  const onMetricsRef = useRef(onMetricsUpdate);
  const onPhaseRef = useRef(onSelectActivityPhase);
  const onTourRef = useRef(onTourStateChange);
  const [webglFailed, setWebglFailed] = useState(false);
  const [hoverPins, setHoverPins] = useState<ProjectedCalloutPin[]>([]);
  const [viewportDims, setViewportDims] = useState<[number, number]>([1180, 796]);

  onClickRef.current = onTerrainClick;
  onMetricsRef.current = onMetricsUpdate;
  onPhaseRef.current = onSelectActivityPhase;
  onTourRef.current = onTourStateChange;

  const liveSnapshot = evaluateSpreadAtMinute(sim, params, forecastMinute);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const initialState: SierraCanyonState = {
      params,
      sim,
      forecastMinute,
      timeOfDayHours,
      overlayMode,
      cameraPreset,
      clickTool,
      ignitionXZ,
      retardantAnchorXZ,
      isPlaying,
      activityPhase,
      autoCycle,
      tourActive,
      tourStopIndex,
      soundEnabled,
      docsOpen,
    };

    try {
      const engine = new SierraCanyonEngine(el, initialState, {
        onTerrainClick: (hit) => onClickRef.current(hit),
        onHoverCallout: (pins) => setHoverPins(pins),
        onMetrics: (m) => onMetricsRef.current?.(m),
        onActivityPhaseChange: (phase) => onPhaseRef.current(phase, true),
        onTourStateChange: (active, stopIdx) => onTourRef.current(active, stopIdx),
      });
      engineRef.current = engine;
    } catch {
      setWebglFailed(true);
      return;
    }

    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setViewportDims([Math.round(r.width), Math.round(r.height)]);
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      engineRef.current?.dispose();
      engineRef.current = null;
    };
    // Mount WebGL theater strictly ONCE so switching drawers/tools NEVER unmounts <canvas>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.updateState({
      params,
      sim,
      forecastMinute,
      timeOfDayHours,
      overlayMode,
      cameraPreset,
      clickTool,
      ignitionXZ,
      retardantAnchorXZ,
      isPlaying,
      activityPhase,
      autoCycle,
      tourActive,
      tourStopIndex,
      soundEnabled,
      docsOpen,
    });
  }, [
    params,
    sim,
    forecastMinute,
    timeOfDayHours,
    overlayMode,
    cameraPreset,
    clickTool,
    ignitionXZ,
    retardantAnchorXZ,
    isPlaying,
    activityPhase,
    autoCycle,
    tourActive,
    tourStopIndex,
    soundEnabled,
    docsOpen,
  ]);

  useEffect(() => {
    if (cameraResetSignal > 0) {
      engineRef.current?.resetCamera();
    }
  }, [cameraResetSignal]);

  const clickHintText =
    clickTool === "retardant"
      ? t.clickHintRetardant
      : clickTool === "ignition"
        ? t.clickHintIgnition
        : t.clickHintWind;

  const activeTourStopLabel =
    tourStopIndex === 0
      ? t.tourStopCommand
      : tourStopIndex === 1
        ? t.tourStopAirtanker
        : tourStopIndex === 2
          ? t.tourStopHelicopter
          : t.tourStopBasin;

  return (
    <section
      className="theater-stage"
      aria-label={t.stageAriaLabel}
      data-testid="canyon-theater-stage"
    >
      {webglFailed ? (
        <TopographicSvgFallback params={params} sim={sim} t={t} />
      ) : (
        <div
          ref={containerRef}
          className={`theater-canvas-host cursor-tool-${clickTool}`}
        />
      )}

      {/* Top-Left Frosted Tactical Telemetry HUD (>= 7:1 ink contrast across all lighting modes) */}
      <div className="hud-telemetry-strip" aria-label={t.hudTelemetryLabel}>
        <div className="hud-metric">
          <span className="hud-metric-lbl">{t.kpiRos}</span>
          <strong className="hud-metric-val text-ember mono" data-testid="hud-ros">
            {`${sim.rate_of_spread_m_min.toFixed(1)} m/min`}
          </strong>
        </div>
        <div className="hud-divider" />
        <div className="hud-metric">
          <span className="hud-metric-lbl">{t.kpiByram}</span>
          <strong className="hud-metric-val text-amber mono" data-testid="hud-byram">
            {`${sim.byram_intensity_kw_m.toFixed(0)} kW/m`}
          </strong>
        </div>
        <div className="hud-divider" />
        <div className="hud-metric">
          <span className="hud-metric-lbl">{t.kpiFlame}</span>
          <strong className="hud-metric-val mono" data-testid="hud-flame">
            {`${sim.flame_length_m.toFixed(2)} m`}
          </strong>
        </div>
        <div className="hud-divider" />
        <div className="hud-metric">
          <span className="hud-metric-lbl">{t.kpiSaved}</span>
          <strong className="hud-metric-val text-magenta mono" data-testid="hud-saved">
            {`${liveSnapshot.hectaresSaved.toFixed(1)} ha`}
          </strong>
        </div>
        <div className="hud-divider" />
        <div className="hud-metric">
          <span className="hud-metric-lbl">{t.kpiContainment}</span>
          <strong className="hud-metric-val text-sage mono" data-testid="hud-hold">
            {`${sim.containment_effectiveness_pct.toFixed(0)}%`}
          </strong>
        </div>
      </div>

      {/* Bottom-Left Tactical Badges + Wave 18 4-Phase Living World Choreography Bar */}
      <div className="hud-bottom-stack">
        <div className="hud-bottom-left">
          <span className={`hud-pill ${params.retardant_deployed ? "hud-pill-magenta" : "hud-pill-ember"}`}>
            {params.retardant_deployed ? t.retardantActiveTag : t.retardantStandbyTag}
          </span>
          {tourActive && (
            <span className="hud-pill hud-pill-tour" data-testid="guided-tour-badge">
              {`${t.tourActivePrefix} ${activeTourStopLabel}`}
            </span>
          )}
          <span className="hud-pill hud-pill-neutral">{clickHintText}</span>
          {lastActionToast && (
            <span className="hud-pill hud-pill-cyan" data-testid="terrain-action-toast">
              {lastActionToast}
            </span>
          )}
        </div>

        <nav
          className="choreography-bar"
          aria-label={t.choreoBarLabel}
          data-testid="wildfire-choreography-bar"
        >
          <div className="choreo-phase-group" role="group" aria-label={t.choreoBarLabel}>
            {WILDFIRE_ACTIVITY_PHASES.map((spec) => {
              const label =
                spec.id === "recon"
                  ? t.choreoPhaseRecon
                  : spec.id === "airtanker"
                    ? t.choreoPhaseAirtanker
                    : spec.id === "wind_gust"
                      ? t.choreoPhaseWindGust
                      : t.choreoPhaseLineHeld;
              const isActive = activityPhase === spec.id;
              return (
                <button
                  key={spec.id}
                  type="button"
                  data-testid={`choreo-phase-${spec.id}`}
                  aria-pressed={isActive}
                  className={`choreo-btn choreo-accent-${spec.accent} ${isActive ? "choreo-btn-active" : ""}`}
                  onClick={() => onSelectActivityPhase(spec.id)}
                >
                  <span className="choreo-dot" aria-hidden="true" />
                  <span className="choreo-label">{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="choreo-auto-toggle"
            aria-pressed={autoCycle}
            title={t.choreoAutoCycleTitle}
            className={`choreo-auto-btn ${autoCycle ? "choreo-auto-active" : ""}`}
            onClick={onToggleAutoCycle}
          >
            <svg
              className="icon-xs"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
            <span>{t.choreoAutoCycle}</span>
          </button>
        </nav>
      </div>

      {/* Zero-Inline-Style Vector Hover Callout Overlay (Anti-Label-Soup: hover-only) */}
      {hoverPins.length > 0 && (
        <svg
          className="hud-callout-svg"
          viewBox={`0 0 ${viewportDims[0]} ${viewportDims[1]}`}
          aria-hidden="true"
        >
          {hoverPins.map((pin) => (
            <g key={pin.id}>
              <line
                x1={pin.anchorX}
                y1={pin.anchorY}
                x2={pin.cardX}
                y2={pin.cardY + pin.heightPx * 0.5}
                stroke="#f97316"
                strokeWidth="1.4"
                strokeDasharray="3 3"
              />
              <circle cx={pin.anchorX} cy={pin.anchorY} r="4.5" fill="#fbbf24" stroke="#0b121c" strokeWidth="2" />
              <rect
                x={pin.cardX}
                y={pin.cardY}
                width={pin.widthPx + 36}
                height={pin.heightPx}
                rx="8"
                fill="#0b121c"
                fillOpacity="0.90"
                stroke="#38bdf8"
                strokeOpacity="0.55"
                strokeWidth="1"
              />
              <text
                x={pin.cardX + 10}
                y={pin.cardY + 18}
                fill="#f8fafc"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="Space Grotesk, sans-serif"
              >
                {pin.title}
              </text>
              {pin.subtitle && (
                <text
                  x={pin.cardX + 10}
                  y={pin.cardY + 35}
                  fill="#cbd5e1"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pin.subtitle}
                </text>
              )}
            </g>
          ))}
        </svg>
      )}
    </section>
  );
}
