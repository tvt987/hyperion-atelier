import { useCallback, useEffect, useRef, useState } from 'react';
import { AlpineCorridor3DEngine } from '../engine/alpineCorridor3dEngine';
import type { RailActivityPhaseId } from '../engine/railActivityDirector';
import type { RailTourStopId } from '../engine/railCinematicTour';
import type {
  BrakingCurveResponse,
  CameraPreset,
  CorridorCapacityResponse,
  CorridorSimulationConfig,
  InjectedIncident,
  SelectedSceneEntity,
  TrackClickTool,
} from '../engine/types';
import type { ProjectedCalloutPin, TvtStageMetrics } from '../graphics';
import type { TranslationDictionary } from '../i18n/translations';
import { EtcsCabDmiOverlay, type CabDmiTelemetryHandle } from './EtcsCabDmiOverlay';

interface CorridorScene3DProps {
  readonly config: CorridorSimulationConfig;
  readonly braking: BrakingCurveResponse;
  readonly capacity: CorridorCapacityResponse;
  readonly cameraPreset: CameraPreset;
  readonly isPlaying: boolean;
  readonly activityPhase: RailActivityPhaseId;
  readonly autoCycleActivity: boolean;
  readonly onSelectActivityPhase: (phase: RailActivityPhaseId) => void;
  readonly onSyncActivityPhase: (phase: RailActivityPhaseId) => void;
  readonly onToggleAutoCycle: () => void;
  readonly onExitCabForTour?: () => void;
  readonly audioSuppressed?: boolean;
  readonly resetCameraToken: number;
  readonly zoomRequest?: { readonly token: number; readonly factor: number };
  readonly clickTool: TrackClickTool;
  readonly activeIncident: InjectedIncident | null;
  readonly selectedEntity: SelectedSceneEntity | null;
  readonly onSelectEntity: (entity: SelectedSceneEntity) => void;
  readonly onClearIncident: () => void;
  readonly t: TranslationDictionary;
}

function resolveTourStopTitle(stopId: RailTourStopId, t: TranslationDictionary): string {
  if (stopId === 'engineer-console') return t.tour.stops.engineerConsole;
  if (stopId === 'drone-portal') return t.tour.stops.dronePortal;
  if (stopId === 'corridor-panorama') return t.tour.stops.corridorPanorama;
  return t.tour.stops.viaductBullet;
}

function resolveLightingBadge(hours: number, t: TranslationDictionary): string {
  if (hours < 8.5) return t.scene3d.lightDawn;
  if (hours < 15.25) return t.scene3d.lightNoon;
  if (hours < 18.75) return t.scene3d.lightDusk;
  return t.scene3d.lightNight;
}

export default function CorridorScene3D({
  config,
  braking,
  capacity,
  cameraPreset,
  isPlaying,
  activityPhase,
  autoCycleActivity,
  onSelectActivityPhase,
  onSyncActivityPhase,
  onToggleAutoCycle,
  onExitCabForTour,
  audioSuppressed = false,
  resetCameraToken,
  zoomRequest,
  clickTool,
  activeIncident,
  selectedEntity,
  onSelectEntity,
  onClearIncident,
  t,
}: CorridorScene3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AlpineCorridor3DEngine | null>(null);
  const perfHudRef = useRef<HTMLSpanElement | null>(null);
  const cabDmiRef = useRef<CabDmiTelemetryHandle | null>(null);
  const onSelectRef = useRef(onSelectEntity);
  onSelectRef.current = onSelectEntity;
  const onSyncPhaseRef = useRef(onSyncActivityPhase);
  onSyncPhaseRef.current = onSyncActivityPhase;

  const [webglFailed, setWebglFailed] = useState(false);
  const [callouts, setCallouts] = useState<ProjectedCalloutPin[]>([]);
  const [tourActive, setTourActive] = useState(false);
  const [tourStopIndex, setTourStopIndex] = useState(0);
  const [tourStopId, setTourStopId] = useState<RailTourStopId>('viaduct-bullet');
  const [soundEnabled, setSoundEnabled] = useState(false);

  // Mount AlpineCorridor3DEngine ONCE (zero unmount across workbench drawer changes!)
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    try {
      const engine = new AlpineCorridor3DEngine(
        host,
        {
          config,
          braking,
          capacity,
          cameraPreset,
          isPlaying,
          activeIncident,
          selectedEntityId: selectedEntity?.id ?? null,
          activityPhase,
          autoCycleActivity,
          audioSuppressed,
        },
        {
          onSelectEntity: (entity) => onSelectRef.current(entity),
          onActivityPhaseChange: (phase) => onSyncPhaseRef.current(phase),
          onTourStateChange: (active, stopIdx, stopId) => {
            setTourActive(active);
            setTourStopIndex(stopIdx);
            setTourStopId(stopId);
          },
          onAudioStateChange: (enabled) => setSoundEnabled(enabled),
          onCallouts: (pins) => setCallouts(pins),
          onTelemetry: (metrics: TvtStageMetrics, cpuMs: number) => {
            if (perfHudRef.current) {
              const tier = metrics.renderTier === 'high-gpu' ? 'GPU' : 'SW';
              if (metrics.paused) {
                perfHudRef.current.textContent = `PAUSED · 0ms · ${tier}`;
              } else {
                const clampedFps = Math.min(60, Math.max(1, Math.round(metrics.fpsRolling)));
                perfHudRef.current.textContent = `${clampedFps} FPS · ${cpuMs.toFixed(1)}ms · ${tier}`;
              }
            }
          },
          onCabSpeedTick: (speed, eoa, regen) => {
            cabDmiRef.current?.updateLiveTelemetry(speed, eoa, regen);
          },
        },
      );
      engineRef.current = engine;
      setWebglFailed(false);

      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglFailed(true);
      return undefined;
    }
    // Mount lifecycle intentionally bound once to keep persistent 3D theater alive
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push reactive state diffs cleanly without re-creating WebGL context
  useEffect(() => {
    engineRef.current?.syncState({
      config,
      braking,
      capacity,
      cameraPreset,
      isPlaying,
      activeIncident,
      selectedEntityId: selectedEntity?.id ?? null,
      activityPhase,
      autoCycleActivity,
      audioSuppressed,
    });
  }, [
    config,
    braking,
    capacity,
    cameraPreset,
    isPlaying,
    activeIncident,
    selectedEntity,
    activityPhase,
    autoCycleActivity,
    audioSuppressed,
  ]);

  const handleToggleTour = useCallback(() => {
    const next = !tourActive;
    if (next && cameraPreset === 'cab') {
      onExitCabForTour?.();
    }
    engineRef.current?.setTourActive(next);
  }, [tourActive, cameraPreset, onExitCabForTour]);

  const handleNextTourStop = useCallback(() => {
    if (cameraPreset === 'cab') {
      onExitCabForTour?.();
    }
    engineRef.current?.nextTourStop();
  }, [cameraPreset, onExitCabForTour]);

  const handleStopTour = useCallback(() => {
    engineRef.current?.setTourActive(false);
  }, []);

  const handleToggleSound = useCallback(() => {
    const next = !soundEnabled;
    const actual = engineRef.current?.setSoundEnabled(next) ?? false;
    setSoundEnabled(actual);
  }, [soundEnabled]);

  useEffect(() => {
    engineRef.current?.applyCameraPreset(cameraPreset, false);
  }, [cameraPreset]);

  useEffect(() => {
    if (resetCameraToken > 0) {
      engineRef.current?.resetCamera();
    }
  }, [resetCameraToken]);

  useEffect(() => {
    if (zoomRequest && zoomRequest.token > 0) {
      engineRef.current?.zoomBy(zoomRequest.factor);
    }
  }, [zoomRequest]);

  const lightingLabel = resolveLightingBadge(config.timeOfDayHours, t);
  const modeLabel = config.abSplitCompare
    ? t.scene3d.modeAbSplit
    : config.etcsLevel === 'L3'
      ? t.scene3d.modeL3
      : t.scene3d.modeL2;

  return (
    <div className="stage-theater-wrap" data-testid="alpine-3d-stage">
      {/* Persistent Full-Bleed WebGL Canvas Host */}
      <div
        ref={hostRef}
        className="stage-canvas-host"
        role="img"
        aria-label={t.scene3d.heading}
      />

      {webglFailed && (
        <div className="stage-fallback-notice">
          <strong>{t.scene3d.fallbackNotice}</strong>
        </div>
      )}

      {/* Top-Left Frosted High-Contrast Mission Telemetry Pill */}
      <div className="stage-hud-tl" data-testid="hud-status-pill">
        <span className="hud-pill-primary">
          <span className={`hud-dot ${activeIncident ? 'dot-alert' : 'dot-ok'}`} />
          <strong>{braking.trainName}</strong>
        </span>
        <span className="hud-sep">|</span>
        <span className="hud-tag">{modeLabel}</span>
        <span className="hud-sep hud-hide-narrow">|</span>
        <span className="hud-tag hud-hide-narrow" data-testid="hud-lighting-label">{lightingLabel}</span>
        <span className="hud-sep hud-hide-mobile">|</span>
        <span ref={perfHudRef} className="hud-tag hud-hide-mobile tabular">
          60 FPS · 1.8ms · SW
        </span>
      </div>

      {/* Top-Right Compact Physics & Incident Telemetry Pill */}
      <div className="stage-hud-tr tabular">
        <span className="hud-metric">
          <span className="hud-metric-k">{t.scene3d.hudSpacing}</span>
          <strong>
            {(config.etcsLevel === 'L3'
              ? braking.l3MovingBlockSpacingM
              : braking.l2FixedBlockSpacingM
            ).toFixed(0)}m
          </strong>
        </span>
        <span className="hud-sep">|</span>
        <span className="hud-metric">
          <span className="hud-metric-k">25 kV</span>
          <strong className="hud-cyan">{capacity.regenerativeBraking.catenaryVoltageKv.toFixed(2)} kV</strong>
        </span>
        <span className="hud-sep hud-hide-narrow">|</span>
        <span className="hud-metric hud-hide-narrow">
          <span className="hud-metric-k">mu</span>
          <strong>{braking.adhesionFactor.toFixed(2)}</strong>
        </span>
      </div>

      {/* Active 3D Click Tool Hint, Guided Tour Banner & Incident Alert Strip */}
      <div className={`stage-hud-bl ${cameraPreset === 'cab' ? 'is-cab-pov' : ''}`}>
        {activeIncident ? (
          <div className="incident-alert-chip" data-testid="active-incident-banner">
            <span className="incident-badge">{activeIncident.kind.toUpperCase()}</span>
            <span>
              {activeIncident.targetLabel} (km {activeIncident.kmPosition.toFixed(1)})
              {activeIncident.speedLimitKmh ? ` · TSR ${activeIncident.speedLimitKmh} km/h` : ''}
            </span>
            <button type="button" className="incident-clear-btn" onClick={onClearIncident}>
              {t.scene3d.clearIncident}
            </button>
          </div>
        ) : tourActive ? (
          <div className="tour-banner-chip" data-testid="active-tour-banner">
            <span className="tour-step-badge tabular">
              {t.tour.activePrefix} {tourStopIndex + 1}/4
            </span>
            <span className="tour-step-title">{resolveTourStopTitle(tourStopId, t)}</span>
            <button
              type="button"
              className="tour-mini-btn"
              onClick={handleNextTourStop}
              data-testid="btn-tour-next"
            >
              {t.tour.nextLabel}
            </button>
            <button
              type="button"
              className="tour-mini-btn is-stop"
              onClick={handleStopTour}
              data-testid="btn-tour-stop"
            >
              {t.tour.stopLabel}
            </button>
          </div>
        ) : (
          <div className="tool-hint-chip">
            <span className="tool-hint-dot" />
            <span>{t.scene3d.clickHintPrefix}</span>
            <strong>{t.tools[clickTool]}</strong>
          </div>
        )}
      </div>

      {/* Wave 18/19E Interactive 4-Phase Living World Choreography Bar + Guided Tour & Procedural Audio Pills */}
      <div
        className="stage-choreo-bar"
        role="group"
        aria-label={t.activity.ariaLabel}
        data-testid="rail-choreography-bar"
      >
        {(
          [
            ['cruise', t.activity.cruise, 'tone-emerald'],
            ['balise-handover', t.activity.baliseHandover, 'tone-amber'],
            ['auto-brake', t.activity.autoBrake, 'tone-crimson'],
            ['clear-block', t.activity.clearBlock, 'tone-emerald'],
          ] as ReadonlyArray<readonly [RailActivityPhaseId, string, string]>
        ).map(([phaseId, label, toneClass]) => (
          <button
            key={phaseId}
            type="button"
            className={`choreo-phase-btn ${activityPhase === phaseId ? `is-active ${toneClass}` : ''}`}
            aria-pressed={activityPhase === phaseId}
            onClick={() => onSelectActivityPhase(phaseId)}
            data-testid={`btn-phase-${phaseId}`}
          >
            <span className={`choreo-dot ${toneClass}`} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}

        <span className="choreo-sep" aria-hidden="true" />

        <button
          type="button"
          className={`choreo-auto-btn ${autoCycleActivity ? 'is-active' : ''}`}
          aria-pressed={autoCycleActivity}
          onClick={onToggleAutoCycle}
          data-testid="btn-phase-auto-cycle"
        >
          <svg
            className="choreo-auto-icon"
            width="12"
            height="12"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M13.5 8A5.5 5.5 0 0 1 3.7 11.4M2.5 8A5.5 5.5 0 0 1 12.3 4.6"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M12.5 2.5V5.2H9.8M3.5 13.5V10.8H6.2"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{t.activity.autoCycle}</span>
        </button>

        <span className="choreo-sep" aria-hidden="true" />

        <button
          type="button"
          className={`choreo-tour-btn ${tourActive ? 'is-active' : ''}`}
          aria-pressed={tourActive}
          aria-label={t.tour.ariaLabel}
          title={t.tour.ariaLabel}
          onClick={handleToggleTour}
          data-testid="btn-cinematic-tour"
        >
          <svg
            className="choreo-auto-icon"
            width="12"
            height="12"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <rect x="2" y="4" width="8.5" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
            <path d="M10.5 6.8L14 4.8v6.4l-3.5-2" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
          <span className="tabular">
            {tourActive ? `${t.tour.activePrefix} ${tourStopIndex + 1}/4` : t.tour.button}
          </span>
        </button>

        <button
          type="button"
          className={`choreo-sound-btn ${soundEnabled ? 'is-active' : ''}`}
          aria-pressed={soundEnabled}
          aria-label={t.audio.ariaLabel}
          title={t.audio.ariaLabel}
          onClick={handleToggleSound}
          data-testid="btn-audio-foley"
        >
          <svg
            className="choreo-auto-icon"
            width="12"
            height="12"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2.5 6.2H5.2L8.6 3.5V12.5L5.2 9.8H2.5V6.2Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {soundEnabled ? (
              <path
                d="M10.8 5.5A3.4 3.4 0 0 1 10.8 10.5M12.6 3.8A5.8 5.8 0 0 1 12.6 12.2"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M10.8 6L14 10M14 6L10.8 10"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            )}
          </svg>
          <span>{soundEnabled ? t.audio.soundOn : t.audio.soundOff}</span>
        </button>
      </div>

      {/* Live Circular ETCS Driver Machine Interface Speedometer in Cab POV */}
      {cameraPreset === 'cab' && (
        <EtcsCabDmiOverlay
          ref={cabDmiRef}
          initialSpeedKmh={config.cruiseSpeedKmh}
          initialDistEoaM={braking.serviceBrakingDistanceM}
          initialRegenMw={config.regenPulseActive ? capacity.regenerativeBraking.peakRegenPowerMw * 0.78 : 0}
          braking={braking}
          capacity={capacity}
          activeIncident={activeIncident}
        />
      )}

      {/* Hover / Selected 3D-to-2D Projected Callout Pins (Zero Label Soup!) */}
      {callouts.length > 0 && (
        <div className="callout-overlay-layer" aria-hidden="true">
          {callouts.map((pin) => (
            <div
              key={pin.id}
              className={`callout-pin-card ${pin.role === 'selected' ? 'is-selected' : ''}`}
              style={{
                transform: `translate3d(${Math.round(pin.cardX)}px, ${Math.round(pin.cardY)}px, 0)`,
                width: `${pin.widthPx}px`,
              }}
            >
              <div className="callout-pin-head">
                <span className="callout-pin-title">{pin.title}</span>
                {pin.badge && <span className="callout-pin-badge">{pin.badge}</span>}
              </div>
              {pin.subtitle && <div className="callout-pin-sub tabular">{pin.subtitle}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
