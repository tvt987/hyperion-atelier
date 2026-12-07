import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { StudioStageRuntime, type ProjectedCalloutPin } from '../graphics';
import {
  HeliosSceneEngine,
  type CameraPreset,
  type HeliosSceneSyncState,
  type LightingPreset,
  type PickHitResult,
  type TourSyncEvent,
} from '../engines/heliosSceneEngine';
import {
  CLIMATE_ACTIVITY_PHASES,
  type ClimateActivityPhase,
} from '../engines/climateActivityDirector';
import type { ClimateTourStopId } from '../engines/climateTourDirector';
import { ClimateAudioFoley } from '../engines/climateAudioFoley';
import type {
  AtmosphereParams,
  AtmosphereResult,
  GridBalanceResult,
  WakeArrayParams,
  WakeArrayResult,
} from '../engine/climatePhysics';
import type { CopyBundle } from '../data/i18n';

export interface HeliosClimateStage3DProps {
  cameraPreset: CameraPreset;
  lightingPreset: LightingPreset;
  activityPhase: ClimateActivityPhase;
  autoCycle: boolean;
  tourActive: boolean;
  tourStopIndex: number;
  tourStopId: ClimateTourStopId;
  audioEnabled: boolean;
  audioPaused: boolean;
  dispatchHour: number;
  forecastDay: number;
  showWakeDiff: boolean;
  isPlaying: boolean;
  resetToken: number;
  selectedTurbineId: string | null;
  selectedOrbitalTarget: 'cyclone' | 'north-sea-hub' | null;
  drawerOpen: boolean;
  atmosphereParams: AtmosphereParams;
  atmosphereResult: AtmosphereResult;
  wakeParams: WakeArrayParams;
  wakeResult: WakeArrayResult;
  gridResult: GridBalanceResult;
  copy: CopyBundle;
  onPickHit: (hit: PickHitResult) => void;
  onSelectPhase: (phase: ClimateActivityPhase) => void;
  onToggleAutoCycle: () => void;
  onToggleTour: () => void;
  onAudioEnabledChange: (enabled: boolean) => void;
  onAutoPhaseAdvance?: (phase: ClimateActivityPhase) => void;
  onTourStateChange?: (ev: TourSyncEvent) => void;
  onHoverChange?: (id: string | null) => void;
}

export default function HeliosClimateStage3D(props: HeliosClimateStage3DProps) {
  const {
    cameraPreset,
    lightingPreset,
    activityPhase,
    autoCycle,
    tourActive,
    tourStopIndex,
    tourStopId,
    audioEnabled,
    audioPaused,
    dispatchHour,
    forecastDay,
    showWakeDiff,
    isPlaying,
    resetToken,
    selectedTurbineId,
    selectedOrbitalTarget,
    drawerOpen,
    atmosphereParams,
    atmosphereResult,
    wakeParams,
    wakeResult,
    gridResult,
    copy,
    onPickHit,
    onSelectPhase,
    onToggleAutoCycle,
    onToggleTour,
    onAudioEnabledChange,
    onAutoPhaseAdvance,
    onTourStateChange,
    onHoverChange,
  } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const fpsNodeRef = useRef<HTMLSpanElement | null>(null);
  const engineRef = useRef<HeliosSceneEngine | null>(null);
  const runtimeRef = useRef<StudioStageRuntime | null>(null);
  const audioFoleyRef = useRef<ClimateAudioFoley | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  const lastPinSigRef = useRef<string>('');
  const onPickRef = useRef(onPickHit);
  const onHoverRef = useRef(onHoverChange);
  const onAutoPhaseRef = useRef(onAutoPhaseAdvance);
  const onTourChangeRef = useRef(onTourStateChange);
  onPickRef.current = onPickHit;
  onHoverRef.current = onHoverChange;
  onAutoPhaseRef.current = onAutoPhaseAdvance;
  onTourChangeRef.current = onTourStateChange;

  const [webglFailed, setWebglFailed] = useState(false);
  const [calloutPins, setCalloutPins] = useState<ProjectedCalloutPin[]>([]);

  // Latest sync state ref for initialization
  const latestStateRef = useRef<HeliosSceneSyncState>({
    cameraPreset,
    lightingPreset,
    activityPhase,
    autoCycle,
    tourActive,
    dispatchHour,
    forecastDay,
    showWakeDiff,
    isPlaying,
    selectedTurbineId,
    hoveredTargetId: null,
    selectedOrbitalTarget,
    drawerOpen,
    atmosphereParams,
    atmosphereResult,
    wakeParams,
    wakeResult,
    gridResult,
  });
  latestStateRef.current = {
    cameraPreset,
    lightingPreset,
    activityPhase,
    autoCycle,
    tourActive,
    dispatchHour,
    forecastDay,
    showWakeDiff,
    isPlaying,
    selectedTurbineId,
    hoveredTargetId: hoveredIdRef.current,
    selectedOrbitalTarget,
    drawerOpen,
    atmosphereParams,
    atmosphereResult,
    wakeParams,
    wakeResult,
    gridResult,
  };

  // Mount ONCE and keep WebGL context persistently alive across all mode/drawer switches!
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let runtime: StudioStageRuntime | null = null;
    let engine: HeliosSceneEngine | null = null;
    const audioFoley = new ClimateAudioFoley();
    audioFoleyRef.current = audioFoley;
    let lastHudUpdateMs = 0;
    let lastAudioUpdateMs = 0;
    let lastHoverCheckMs = 0;
    let cachedLeft = 0;
    let cachedTop = 0;
    let cachedWidth = 1180;
    let cachedHeight = 720;

    const syncCachedBounds = () => {
      const r = container.getBoundingClientRect();
      if (r.width >= 4 && r.height >= 4) {
        cachedLeft = r.left;
        cachedTop = r.top;
        cachedWidth = r.width;
        cachedHeight = r.height;
      }
    };

    try {
      syncCachedBounds();
      const scene = new THREE.Scene();
      const aspect = Math.max(0.5, cachedWidth / Math.max(1, cachedHeight));
      const camera = new THREE.PerspectiveCamera(40, aspect, 0.25, 1100);

      runtime = new StudioStageRuntime({
        container,
        scene,
        camera,
        hasRaycast: true,
        enablePostBloomOnHighGpu: false,
        swiftshaderMinFrameIntervalMs: 150,
        swiftshaderMaxDpr: 1.0,
        antialias: true,
        onResize: (w, h) => {
          cachedWidth = w;
          cachedHeight = h;
          const r = container.getBoundingClientRect();
          cachedLeft = r.left;
          cachedTop = r.top;
        },
      });

      engine = new HeliosSceneEngine(runtime);
      engine.setAutoPhaseChangeListener((nextPhase) => {
        onAutoPhaseRef.current?.(nextPhase);
      });
      engine.setTourChangeListener((ev) => {
        onTourChangeRef.current?.(ev);
      });
      engine.syncState(latestStateRef.current);

      runtimeRef.current = runtime;
      engineRef.current = engine;

      // Render 1 synchronous initial frame so metrics & first paint are instant
      runtime.renderSingleFrame(0.016);
      if (fpsNodeRef.current) {
        const hud = runtime.getUnifiedHudTelemetry();
        fpsNodeRef.current.textContent = `${hud.displayedFps} FPS \u00B7 ${hud.displayedMs.toFixed(1)}ms | ${hud.tierLabel}`;
      }

      runtime.start((dt, elapsedSec, scratch) => {
        if (!engine || !runtime) return;
        engine.updateFrame(dt, elapsedSec, scratch);

        const now = performance.now();
        if (audioFoley.isEnabled() && now - lastAudioUpdateMs >= 100) {
          lastAudioUpdateMs = now;
          audioFoley.updateTelemetry(engine.getFoleyTelemetry());
        }

        if (now - lastHudUpdateMs >= 500) {
          lastHudUpdateMs = now;
          if (fpsNodeRef.current) {
            const hud = runtime.getUnifiedHudTelemetry();
            fpsNodeRef.current.textContent = hud.paused
              ? `0 FPS \u00B7 PAUSED | ${hud.tierLabel}`
              : `${hud.displayedFps} FPS \u00B7 ${hud.displayedMs.toFixed(1)}ms | ${hud.tierLabel}`;
          }

          const pins = engine.projectCallouts(cachedWidth || 960, cachedHeight || 640);
          const pinSig = pins
            .map((p) => `${p.id}:${Math.round(p.cardX)}:${Math.round(p.cardY)}:${p.title}`)
            .join('|');
          if (pinSig !== lastPinSigRef.current) {
            lastPinSigRef.current = pinSig;
            setCalloutPins(pins);
          }
        }
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    // Pointer orbit, Ctrl+wheel zoom & throttled raycast click-vs-drag interaction
    let isDragging = false;
    let downX = 0;
    let downY = 0;
    let prevX = 0;
    let prevY = 0;
    let movedDist = 0;

    const getNdc = (ev: PointerEvent | MouseEvent): [number, number] | null => {
      if (cachedWidth < 4 || cachedHeight < 4) return null;
      const nx = ((ev.clientX - cachedLeft) / cachedWidth) * 2 - 1;
      const ny = -((ev.clientY - cachedTop) / cachedHeight) * 2 + 1;
      return [nx, ny];
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (ev.button !== 0) return;
      syncCachedBounds();
      isDragging = true;
      downX = ev.clientX;
      downY = ev.clientY;
      prevX = ev.clientX;
      prevY = ev.clientY;
      movedDist = 0;
      container.setPointerCapture?.(ev.pointerId);
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (!engine || !runtime) return;
      if (isDragging) {
        const dx = ev.clientX - prevX;
        const dy = ev.clientY - prevY;
        movedDist += Math.hypot(dx, dy);
        prevX = ev.clientX;
        prevY = ev.clientY;
        engine.applyOrbitDrag(dx, dy);
        runtime.requestImmediateFrame();
        return;
      }

      const now = performance.now();
      if (now - lastHoverCheckMs < 55) return;
      lastHoverCheckMs = now;

      const ndc = getNdc(ev);
      if (!ndc) return;
      const hit = engine.pickAtNdc(ndc[0], ndc[1], runtime.scratch);
      const nextId = hit ? hit.id : null;
      if (nextId !== hoveredIdRef.current) {
        hoveredIdRef.current = nextId;
        container.style.cursor = nextId ? 'pointer' : 'grab';
        onHoverRef.current?.(nextId);
        latestStateRef.current.hoveredTargetId = nextId;
        setCalloutPins(engine.projectCallouts(cachedWidth || 960, cachedHeight || 640));
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      container.releasePointerCapture?.(ev.pointerId);
      const totalMove = Math.max(movedDist, Math.hypot(ev.clientX - downX, ev.clientY - downY));
      if (totalMove < 6 && engine && runtime) {
        const ndc = getNdc(ev);
        if (ndc) {
          const hit = engine.pickAtNdc(ndc[0], ndc[1], runtime.scratch);
          if (hit) {
            onPickRef.current(hit);
          }
        }
      }
    };

    // Rule 12: never trap bare mouse-wheel page scroll; zoom strictly on Ctrl/Meta/Alt + wheel
    const onWheel = (ev: WheelEvent) => {
      if (!engine || !runtime) return;
      if (!(ev.ctrlKey || ev.metaKey || ev.altKey)) return;
      ev.preventDefault();
      engine.applyZoom(ev.deltaY);
      runtime.requestImmediateFrame();
    };

    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', onPointerUp);
    container.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointercancel', onPointerUp);
      container.removeEventListener('wheel', onWheel);
      audioFoley.dispose();
      audioFoleyRef.current = null;
      engine?.dispose();
      runtime?.dispose();
      engineRef.current = null;
      runtimeRef.current = null;
    };
  }, []);

  // Auto-silence Web Audio Foley whenever Docs/Shortcuts pause WebGL or user disables sound
  useEffect(() => {
    audioFoleyRef.current?.setExternalPaused(audioPaused);
  }, [audioPaused]);

  useEffect(() => {
    if (!audioEnabled && audioFoleyRef.current?.isEnabled()) {
      audioFoleyRef.current.setEnabled(false);
    }
  }, [audioEnabled]);

  const handleToggleAudioFoley = () => {
    const foley = audioFoleyRef.current;
    if (!foley) {
      onAudioEnabledChange(false);
      return;
    }
    const next = foley.setEnabled(!audioEnabled);
    if (next && engineRef.current) {
      foley.updateTelemetry(engineRef.current.getFoleyTelemetry());
    }
    onAudioEnabledChange(next);
  };

  // Sync reactive simulation/camera/lighting state into mounted 3D engine without blocking main-thread paint!
  useEffect(() => {
    const engine = engineRef.current;
    const runtime = runtimeRef.current;
    if (!engine || !runtime) return;
    engine.syncState(latestStateRef.current);
    if (audioFoleyRef.current?.isEnabled()) {
      audioFoleyRef.current.updateTelemetry(engine.getFoleyTelemetry());
    }
    runtime.requestImmediateFrame();
    const { width, height } = runtime.getContainerSize();
    const pins = engine.projectCallouts(width || 960, height || 640);
    const pinSig = pins
      .map((p) => `${p.id}:${Math.round(p.cardX)}:${Math.round(p.cardY)}:${p.title}`)
      .join('|');
    if (pinSig !== lastPinSigRef.current) {
      lastPinSigRef.current = pinSig;
      setCalloutPins(pins);
    }
  }, [
    cameraPreset,
    lightingPreset,
    activityPhase,
    autoCycle,
    tourActive,
    dispatchHour,
    forecastDay,
    showWakeDiff,
    isPlaying,
    selectedTurbineId,
    selectedOrbitalTarget,
    drawerOpen,
    atmosphereParams,
    atmosphereResult,
    wakeParams,
    wakeResult,
    gridResult,
  ]);

  // Reset user orbit angles cleanly when Reset is triggered
  useEffect(() => {
    if (resetToken > 0) {
      engineRef.current?.resetOrbit();
      runtimeRef.current?.renderSingleFrame(0.016);
    }
  }, [resetToken]);

  const isOrbital = cameraPreset === 'horizon' || cameraPreset === 'cyclone';
  const cameraLabel = copy.camera[cameraPreset];
  const lightingLabel = copy.lighting[lightingPreset];
  const activeHourPt = gridResult.hourly[Math.max(0, Math.min(23, dispatchHour))];

  return (
    <div className="stage-theater-wrap" data-testid="helios-3d-theater">
      {webglFailed ? (
        <div className="webgl-fallback-box">
          <h3>{copy.status.webglFallbackTitle}</h3>
          <p>{copy.status.webglFallbackDesc}</p>
        </div>
      ) : (
        <div ref={containerRef} className="stage-canvas-host" aria-label="Helios 3D Climate & Wind Theater" />
      )}

      {/* Top-Left Minimal Stage Context, Lighting & Active Tour Stop Pill */}
      <div className="stage-hud-top-left" data-testid="stage-context-pill">
        <span className="hud-live-dot" aria-hidden="true" />
        <span className="hud-context-camera">{cameraLabel}</span>
        <span className="hud-sep">|</span>
        <span className="hud-context-light">{lightingLabel}</span>
        {tourActive && (
          <>
            <span className="hud-sep">|</span>
            <span className="hud-context-tour" data-testid="hud-tour-stop-label">
              {copy.director.tourActivePrefix} {tourStopIndex + 1}/4 &middot; {copy.director.tourStops[tourStopId]}
            </span>
          </>
        )}
        {showWakeDiff && !isOrbital && (
          <>
            <span className="hud-sep">|</span>
            <span className="hud-context-diff">{copy.dock.wakeDiffActive}</span>
          </>
        )}
      </div>

      {/* Top-Right Real CPU Frame Timing Pill (ref-updated, zero continuous React setState in rAF) */}
      <div className="stage-hud-top-right" data-testid="stage-fps-pill">
        <span ref={fpsNodeRef} className="hud-mono-readout">
          60 FPS &middot; 1.8ms | SW
        </span>
      </div>

      {/* Hover / Selected Non-Overlapping Precision Callout Pins */}
      {calloutPins.length > 0 && (
        <div className="stage-callouts-layer" aria-hidden="true">
          {calloutPins.map((pin) => (
            <div
              key={pin.id}
              className={`stage-callout-card stage-callout-${pin.role}`}
              style={{
                transform: `translate3d(${Math.round(pin.cardX)}px, ${Math.round(pin.cardY)}px, 0)`,
                width: `${pin.widthPx}px`,
              }}
            >
              <div className="callout-head">
                <span className="callout-title">{pin.title}</span>
                {pin.badge && <span className="callout-badge">{pin.badge}</span>}
              </div>
              {pin.subtitle && <div className="callout-sub">{pin.subtitle}</div>}
            </div>
          ))}
        </div>
      )}

      {/* Compact 4-Phase Interactive Living World Choreography Bar + Auto-Cycle Toggle */}
      <div
        className={`stage-director-bar ${drawerOpen ? 'stage-director-shifted' : ''}`}
        role="group"
        aria-label={copy.director.ariaLabel}
        data-testid="director-bar"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="director-phases-row">
          {CLIMATE_ACTIVITY_PHASES.map((phase) => {
            const isActive = activityPhase === phase;
            const accentClass =
              phase === 'gale_feather'
                ? 'director-phase-amber'
                : phase === 'clean_dispatch'
                  ? 'director-phase-emerald'
                  : 'director-phase-teal';
            return (
              <button
                key={phase}
                type="button"
                className={`director-phase-btn ${isActive ? `director-phase-active ${accentClass}` : ''}`}
                aria-pressed={isActive}
                data-testid={`phase-${phase}`}
                onClick={() => onSelectPhase(phase)}
              >
                <span className={`director-phase-dot ${isActive ? 'director-phase-dot-live' : ''}`} aria-hidden="true" />
                <span className="director-phase-label">{copy.director.phases[phase]}</span>
              </button>
            );
          })}
          <div className="director-tools-group">
            <button
              type="button"
              className={`director-auto-btn ${autoCycle ? 'director-auto-active' : ''}`}
              aria-pressed={autoCycle}
              data-testid="btn-auto-cycle"
              onClick={onToggleAutoCycle}
            >
              <svg className="director-auto-svg" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M13 8a5 5 0 1 1-1.46-3.54M13 3v2.5h-2.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>{autoCycle ? copy.director.autoOn : copy.director.autoOff}</span>
            </button>

            <button
              type="button"
              className={`director-tour-btn ${tourActive ? 'director-tour-active' : ''}`}
              aria-pressed={tourActive}
              data-testid="btn-guided-tour"
              onClick={onToggleTour}
            >
              <svg className="director-auto-svg" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="3.2" cy="11.5" r="1.7" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="12.8" cy="4.5" r="1.7" stroke="currentColor" strokeWidth="1.4" />
                <path
                  d="M4.8 10.6C7 9.4 7.4 6.2 11.2 5.1"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
              <span>
                {tourActive
                  ? `${copy.director.tourActivePrefix} ${tourStopIndex + 1}/4`
                  : copy.director.tourIdle}
              </span>
            </button>

            <button
              type="button"
              className={`director-sound-btn ${audioEnabled ? 'director-sound-active' : ''}`}
              aria-pressed={audioEnabled}
              data-testid="btn-audio-foley"
              onClick={handleToggleAudioFoley}
            >
              <svg className="director-auto-svg" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M2.5 6.2h2.4l3.1-2.6v8.8L4.9 9.8H2.5V6.2Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                {audioEnabled ? (
                  <>
                    <path
                      d="M10.4 5.7a3.2 3.2 0 0 1 0 4.6"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M12.3 3.9a5.6 5.6 0 0 1 0 8.2"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <path
                    d="M10.4 5.8 13.8 10.2M13.8 5.8 10.4 10.2"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <span>{audioEnabled ? copy.director.soundOn : copy.director.soundOff}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom-Left Compact Telemetry Strip (Zero Overlap, >= 7:1 Frosted Ink) */}
      <div className="stage-hud-bottom-left" data-testid="stage-telemetry-strip">
        {isOrbital ? (
          <>
            <span className="hud-chip">
              <i className="hud-dot hud-dot-cyan" />
              {copy.hud.jetCore}: <strong>{atmosphereResult.geostrophicWindMs.toFixed(1)} m/s</strong>
            </span>
            <span className="hud-chip">
              <i className="hud-dot hud-dot-coral" />
              {copy.hud.cycloneVmax}: <strong>{atmosphereResult.hollandPeakWindMs.toFixed(1)} m/s</strong>
            </span>
            <span className="hud-chip">
              <i className="hud-dot hud-dot-gold" />
              {copy.hud.rossbyPhase}: <strong>{atmosphereResult.rossbyPhaseSpeedMs.toFixed(1)} m/s</strong>
            </span>
            <span className="hud-chip hud-hint-chip">{copy.hud.orbitalPickHint}</span>
          </>
        ) : (
          <>
            <span className="hud-chip">
              <i className="hud-dot hud-dot-teal" />
              {copy.hud.parkOutput}: <strong>{wakeResult.totalPowerMw.toFixed(1)} MW</strong>
            </span>
            <span className="hud-chip">
              <i className="hud-dot hud-dot-gold" />
              {copy.hud.yawGain}: <strong>+{wakeResult.yawSteeringAepGainPct.toFixed(2)}%</strong>
            </span>
            <span className="hud-chip">
              <i className="hud-dot hud-dot-cyan" />
              {copy.hud.bessSoc}: <strong>{activeHourPt ? activeHourPt.socPct.toFixed(1) : '45.0'}%</strong>
            </span>
            <span className="hud-chip hud-hint-chip">{copy.hud.offshorePickHint}</span>
          </>
        )}
      </div>
    </div>
  );
}
