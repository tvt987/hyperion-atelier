import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { EURO_CORRIDOR_BANKS } from '../engine/sepaEngine';
import type {
  CameraPreset,
  ClearingStageMode,
  EuroCorridorPavilion,
  Lang,
  StageLightingMode,
} from '../engine/types';
import type { Dictionary } from '../i18n/translations';
import {
  CLEARING_PHASE_META,
  CLEARING_PHASE_ORDER,
  type ClearingActivityPhase,
} from '../engines/clearingActivityDirector';
import { SEPA_GUIDED_TOUR_STOPS } from '../engines/sepaGuidedTour';
import { SepaAudioFoley } from '../engines/sepaAudioFoley';
import { FrankfurtSepaStageScene } from '../graphics/frankfurtSepaScene';
import { StudioStageRuntime } from '../graphics/studioStageRuntime';

export interface ClearingHub3DProps {
  lang: Lang;
  docsOpen: boolean;
  stageMode: ClearingStageMode;
  onSelectStageMode: (mode: ClearingStageMode) => void;
  activityPhase: ClearingActivityPhase;
  onSelectActivityPhase: (phase: ClearingActivityPhase) => void;
  onAutoAdvancePhase: (phase: ClearingActivityPhase) => void;
  autoCycle: boolean;
  onToggleAutoCycle: () => void;
  tourActive: boolean;
  tourStopIndex: number;
  onToggleTour: () => void;
  onTourSync: (next: { active: boolean; stopIndex: number }) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  paymentCueToken: number;
  lightingMode: StageLightingMode;
  onToggleLighting: () => void;
  cutawayActive: boolean;
  onToggleCutaway: () => void;
  cameraPreset: CameraPreset;
  onSelectCamera: (cam: CameraPreset) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  resetCameraToken: number;
  onResetCamera: () => void;
  debtorBic: string;
  creditorBic: string;
  lastStatus: 'ACSC' | 'ACCP' | 'RJCT';
  lastReasonCode: string | null;
  lastLatencyMs: number;
  amlQuarantined: boolean;
  nettingSavingsPct: number;
  selectedBankBic: string;
  onPickPavilion: (pav: EuroCorridorPavilion) => void;
  onOpenDeepWorkbench: () => void;
  t: Dictionary;
}

export default function ClearingHub3D({
  lang,
  docsOpen,
  stageMode,
  onSelectStageMode,
  activityPhase,
  onSelectActivityPhase,
  onAutoAdvancePhase,
  autoCycle,
  onToggleAutoCycle,
  tourActive,
  tourStopIndex,
  onToggleTour,
  onTourSync,
  soundEnabled,
  onToggleSound,
  paymentCueToken,
  lightingMode,
  onToggleLighting,
  cutawayActive,
  onToggleCutaway,
  cameraPreset,
  onSelectCamera,
  isPlaying,
  onTogglePlay,
  resetCameraToken,
  onResetCamera,
  debtorBic,
  creditorBic,
  lastStatus,
  lastReasonCode,
  lastLatencyMs,
  amlQuarantined,
  nettingSavingsPct,
  selectedBankBic,
  onPickPavilion,
  onOpenDeepWorkbench,
  t,
}: ClearingHub3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsSpanRef = useRef<HTMLSpanElement | null>(null);
  const runtimeRef = useRef<StudioStageRuntime | null>(null);
  const stageSceneRef = useRef<FrankfurtSepaStageScene | null>(null);
  const audioFoleyRef = useRef<SepaAudioFoley | null>(null);
  const prevPhaseForAudioRef = useRef<ClearingActivityPhase>(activityPhase);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    movedPx: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    movedPx: 0,
  });

  const callbacksRef = useRef({
    onPickPavilion,
    onSelectStageMode,
    onSelectCamera,
    onToggleCutaway,
    onAutoAdvancePhase,
    onTourSync,
  });
  callbacksRef.current = {
    onPickPavilion,
    onSelectStageMode,
    onSelectCamera,
    onToggleCutaway,
    onAutoAdvancePhase,
    onTourSync,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Opt-in foley engine: muted by default, creates ZERO AudioContext until user toggles Sound: ON
    const foley = new SepaAudioFoley();
    audioFoleyRef.current = foley;

    // Boot temporary placeholder scene/camera then attach FrankfurtSepaStageScene
    const bootRuntime = new StudioStageRuntime({
      container,
      scene: new FrankfurtSepaStageScenePlaceholder(),
      camera: new FrankfurtPerspectivePlaceholder(),
      fpsElement: fpsSpanRef.current,
      hasRaycast: true,
      swiftshaderMinFrameIntervalMs: 145,
      swiftshaderMaxDpr: 1.0,
    });

    const sepaScene = new FrankfurtSepaStageScene(
      bootRuntime.renderer,
      bootRuntime.registry,
      bootRuntime.renderTier === 'balanced-swiftshader',
    );
    sepaScene.setOnActivityPhaseChange((nextPhase) => {
      prevPhaseForAudioRef.current = nextPhase;
      audioFoleyRef.current?.onPhaseTransition(nextPhase);
      callbacksRef.current.onAutoAdvancePhase(nextPhase);
    });
    sepaScene.setOnTourCallbacks({
      onStopChange: (stop) => {
        audioFoleyRef.current?.triggerTourStopCue(stop.index);
        callbacksRef.current.onTourSync({ active: true, stopIndex: stop.index });
      },
      onCancel: () => {
        callbacksRef.current.onTourSync({ active: false, stopIndex: 0 });
      },
    });
    sepaScene.setOnChoreographyTick((dt, snap, lighting) => {
      audioFoleyRef.current?.update(dt, snap, lighting);
    });

    bootRuntime.scene = sepaScene.scene;
    bootRuntime.camera = sepaScene.camera;
    bootRuntime.setHeroBounds(sepaScene.heroAnchor, sepaScene.heroRadius);
    bootRuntime.resize();
    bootRuntime.invalidateShadows();

    runtimeRef.current = bootRuntime;
    stageSceneRef.current = sepaScene;

    bootRuntime.start((dt, elapsedSec, scratch) => {
      sepaScene.update(dt, elapsedSec, scratch);
    });

    // Rule 12: modifier-gated wheel zoom ONLY (bare wheel NEVER calls preventDefault!)
    // Also cancels active Guided Tour gracefully on manual wheel interaction.
    const canvasEl = bootRuntime.renderer.domElement;
    const onWheel = (e: WheelEvent) => {
      if (sepaScene.isGuidedTourActive()) {
        sepaScene.stopGuidedTour('manual_wheel');
      }
      if (!(e.ctrlKey || e.metaKey || e.altKey)) {
        return;
      }
      e.preventDefault();
      const step = e.deltaY > 0 ? 0.08 : -0.08;
      sepaScene.addZoomSteps(step);
    };
    canvasEl.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      canvasEl.removeEventListener('wheel', onWheel);
      foley.dispose();
      audioFoleyRef.current = null;
      sepaScene.disposeExtra();
      bootRuntime.dispose();
      runtimeRef.current = null;
      stageSceneRef.current = null;
    };
  }, []);

  // Dirty-checked state synchronization (Rule 10: invalidateShadows strictly on lighting/cutaway changes)
  useEffect(() => {
    const rt = runtimeRef.current;
    const sc = stageSceneRef.current;
    if (!rt || !sc) return;

    const { invalidateShadow } = sc.syncState(
      {
        stageMode,
        lightingMode,
        cutawayActive,
        cameraPreset,
        debtorBic,
        creditorBic,
        lastStatus,
        lastReasonCode,
        amlQuarantined,
        nettingSavingsPct,
        activityPhase,
        autoCycle,
      },
      rt.renderer,
    );
    if (invalidateShadow) {
      rt.invalidateShadows();
    }
  }, [
    stageMode,
    lightingMode,
    cutawayActive,
    cameraPreset,
    debtorBic,
    creditorBic,
    lastStatus,
    lastReasonCode,
    amlQuarantined,
    nettingSavingsPct,
    activityPhase,
    autoCycle,
  ]);

  // Synchronize 4-Stop Guided Cinematic Camera Tour state
  useEffect(() => {
    const sc = stageSceneRef.current;
    if (!sc) return;
    if (tourActive && !sc.isGuidedTourActive()) {
      sc.startGuidedTour(tourStopIndex);
    } else if (!tourActive && sc.isGuidedTourActive()) {
      sc.stopGuidedTour('user_toggle');
    }
  }, [tourActive, tourStopIndex]);

  // Synchronize opt-in Web Audio Foley playback & auto-silence gates
  useEffect(() => {
    audioFoleyRef.current?.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    audioFoleyRef.current?.setDocsOpen(docsOpen);
  }, [docsOpen]);

  useEffect(() => {
    runtimeRef.current?.setPaused(!isPlaying);
    audioFoleyRef.current?.setSimulationPaused(!isPlaying);
  }, [isPlaying]);

  useEffect(() => {
    if (prevPhaseForAudioRef.current !== activityPhase) {
      prevPhaseForAudioRef.current = activityPhase;
      audioFoleyRef.current?.onPhaseTransition(activityPhase);
    }
  }, [activityPhase]);

  useEffect(() => {
    if (paymentCueToken > 0) {
      audioFoleyRef.current?.triggerPaymentCue(lastStatus === 'ACSC');
    }
  }, [paymentCueToken, lastStatus]);

  useEffect(() => {
    if (resetCameraToken > 0) {
      stageSceneRef.current?.resetView();
    }
  }, [resetCameraToken]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      movedPx: 0,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.movedPx += Math.hypot(dx, dy);

    if (st.movedPx > 2) {
      stageSceneRef.current?.addOrbitDelta(-dx * 0.0052, -dy * 0.0038);
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    st.active = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);

    // Treat < 6px movement as a crisp 3D raycast pick
    if (st.movedPx < 6 && mountRef.current && stageSceneRef.current && runtimeRef.current) {
      const rect = mountRef.current.getBoundingClientRect();
      const ndcX = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      const ndcY = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);
      const picked = stageSceneRef.current.pickAtNdc(ndcX, ndcY, runtimeRef.current.scratch);
      if (picked?.kind === 'pavilion') {
        callbacksRef.current.onPickPavilion(picked.hit.pavilion);
      } else if (picked?.kind === 'aml_cage' || picked?.kind === 'aml_prism') {
        callbacksRef.current.onSelectStageMode('AML_QUARANTINE');
        callbacksRef.current.onSelectCamera('AML_CAGE');
      } else if (picked?.kind === 'netting_press') {
        callbacksRef.current.onSelectStageMode('MULTILATERAL_NETTING');
        callbacksRef.current.onSelectCamera('NETTING_CONDUIT');
      } else if (picked?.kind === 'vault') {
        callbacksRef.current.onSelectCamera('TIPS_VAULT');
        callbacksRef.current.onToggleCutaway();
      }
    }
  };

  const activePavilion =
    EURO_CORRIDOR_BANKS.find((b) => b.bic === selectedBankBic) ??
    EURO_CORRIDOR_BANKS.find((b) => b.bic === debtorBic) ??
    EURO_CORRIDOR_BANKS[0];
  const debtorPav = EURO_CORRIDOR_BANKS.find((b) => b.bic === debtorBic) ?? EURO_CORRIDOR_BANKS[0];
  const creditorPav = EURO_CORRIDOR_BANKS.find((b) => b.bic === creditorBic) ?? EURO_CORRIDOR_BANKS[1];

  const modeBadgeLabel =
    stageMode === 'MULTILATERAL_NETTING'
      ? `${t.stageHud.modeNetting} (-${nettingSavingsPct.toFixed(1)}%)`
      : stageMode === 'AML_QUARANTINE'
        ? `${t.stageHud.modeAml} (RR04)`
        : `${t.stageHud.modeGross} (${lastStatus}${lastReasonCode ? `:${lastReasonCode}` : ''})`;

  const lightingStatusLabel =
    lightingMode === 'DAYLIGHT' ? t.stageHud.statusDaylight : t.stageHud.statusNight;

  const activeTourStop =
    SEPA_GUIDED_TOUR_STOPS[
      ((tourStopIndex % SEPA_GUIDED_TOUR_STOPS.length) + SEPA_GUIDED_TOUR_STOPS.length) %
        SEPA_GUIDED_TOUR_STOPS.length
    ];
  const activeTourStopLabel = lang === 'vi' ? activeTourStop.labelVi : activeTourStop.labelEn;
  const tourButtonLabel = tourActive
    ? `${t.stageHud.btnTourActivePrefix} ${activeTourStop.index + 1}/${SEPA_GUIDED_TOUR_STOPS.length}`
    : t.stageHud.btnTour;

  return (
    <div className={`stage-hero-card ${lightingMode === 'NIGHT_AUDIT' ? 'is-night' : ''}`}>
      {/* Slim Architectural Top HUD Bar */}
      <div className="stage-hud-topbar">
        <div className="stage-hud-group" role="group" aria-label="Clearing Stage Modes">
          <button
            type="button"
            className={`hud-chip ${stageMode === 'GROSS_CLEARING' ? 'active-cobalt' : ''}`}
            onClick={() => onSelectStageMode('GROSS_CLEARING')}
          >
            {t.stageHud.modeGross}
          </button>
          <button
            type="button"
            className={`hud-chip ${stageMode === 'MULTILATERAL_NETTING' ? 'active-gold' : ''}`}
            onClick={() => onSelectStageMode('MULTILATERAL_NETTING')}
          >
            {t.stageHud.modeNetting}
          </button>
          <button
            type="button"
            className={`hud-chip ${stageMode === 'AML_QUARANTINE' ? 'active-crimson' : ''}`}
            onClick={() => onSelectStageMode('AML_QUARANTINE')}
          >
            {t.stageHud.modeAml}
          </button>
        </div>

        <div className="stage-hud-group">
          <button
            type="button"
            data-testid="lighting-toggle-btn"
            className={`hud-chip ${lightingMode === 'NIGHT_AUDIT' ? 'active-cobalt' : ''}`}
            onClick={onToggleLighting}
          >
            {lightingMode === 'DAYLIGHT' ? t.stageHud.btnNightAudit : t.stageHud.btnDaylight}
          </button>
          <button
            type="button"
            data-testid="cutaway-toggle-btn"
            className={`hud-chip ${cutawayActive ? 'active-gold' : ''}`}
            onClick={onToggleCutaway}
          >
            {t.stageHud.btnCutaway}
          </button>
          <button
            type="button"
            data-testid="workbench-jump-btn"
            className="hud-chip hud-chip-workbench"
            onClick={onOpenDeepWorkbench}
          >
            {t.stageHud.btnDeepWorkbench}
          </button>
          <div className="stage-telemetry-pill" aria-label="WebGL Frame Telemetry">
            <span className={`telemetry-dot ${isPlaying ? 'live' : 'paused'}`} />
            <span ref={fpsSpanRef} className="mono">
              WARMUP | SW
            </span>
          </div>
        </div>
      </div>

      {/* Live WebGL2 3D Viewport (>=64% desktop width, >=580px height — ZERO top HTML overlays occluding 3D signboards!) */}
      <div
        className="canvas-3d-frame"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div ref={mountRef} className="canvas-3d-mount" />

        {/* Camera Zoom +/- & Play/Reset Controls (Rule 12 modifier-gated zoom companion) */}
        <div className="canvas-overlay-bottom-right">
          <button
            type="button"
            className="zoom-ctrl-btn mono"
            aria-label="Zoom in 3D camera"
            title="Zoom In (+ / Ctrl+Scroll)"
            onClick={() => stageSceneRef.current?.addZoomSteps(-0.12)}
          >
            +
          </button>
          <button
            type="button"
            className="zoom-ctrl-btn mono"
            aria-label="Zoom out 3D camera"
            title="Zoom Out (- / Ctrl+Scroll)"
            onClick={() => stageSceneRef.current?.addZoomSteps(0.12)}
          >
            -
          </button>
          <button
            type="button"
            className="zoom-ctrl-btn"
            onClick={onTogglePlay}
            aria-pressed={!isPlaying}
          >
            {isPlaying ? t.hub3d.btnPause : t.hub3d.btnPlay}
          </button>
          <button type="button" className="zoom-ctrl-btn" onClick={onResetCamera}>
            {t.hub3d.btnResetCam}
          </button>
        </div>
      </div>

      {/* Wave 18 Living World 4-Phase Interactive Choreography Bar + Auto-Cycle Toggle */}
      <div className="living-director-bar" role="region" aria-label={t.director.barLabel}>
        <div className="living-director-phases" role="group" aria-label={t.director.barLabel}>
          {CLEARING_PHASE_ORDER.map((phaseKey) => {
            const meta = CLEARING_PHASE_META[phaseKey];
            const label =
              phaseKey === 'PACS008_INGEST'
                ? t.director.phase1
                : phaseKey === 'LIQUIDITY_NET'
                  ? t.director.phase2
                  : phaseKey === 'AML_SCREEN'
                    ? t.director.phase3
                    : t.director.phase4;
            const isActive = activityPhase === phaseKey;
            return (
              <button
                key={phaseKey}
                type="button"
                data-testid={`director-phase-${meta.stepCode}`}
                aria-pressed={isActive}
                className={`director-phase-btn ${isActive ? `is-active accent-${meta.accent}` : ''}`}
                onClick={() => onSelectActivityPhase(phaseKey)}
              >
                <span className={`director-dot dot-${meta.accent}`} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <div className="director-utility-group" role="group" aria-label="Tour, Audio & Auto-Cycle Controls">
          <button
            type="button"
            data-testid="guided-tour-toggle"
            aria-pressed={tourActive}
            className={`director-auto-btn director-tour-btn mono ${tourActive ? 'is-on' : ''}`}
            onClick={onToggleTour}
            title={tourActive ? activeTourStopLabel : `${t.stageHud.btnTour} (T)`}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
              <path d="M15.5 8.5 13.4 13.4 8.5 15.5 10.6 10.6 15.5 8.5Z" fill="currentColor" />
            </svg>
            <span>{tourButtonLabel}</span>
          </button>
          <button
            type="button"
            data-testid="audio-foley-toggle"
            aria-pressed={soundEnabled}
            className={`director-auto-btn director-sound-btn mono ${soundEnabled ? 'is-on' : ''}`}
            onClick={onToggleSound}
            title={`${soundEnabled ? t.stageHud.btnSoundOn : t.stageHud.btnSoundOff} (M)`}
          >
            {soundEnabled ? (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 9.5h4l5-4v13l-5-4H4v-5Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 9.5h4l5-4v13l-5-4H4v-5Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M16.5 9.5 21 14M21 9.5 16.5 14"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            )}
            <span>{soundEnabled ? t.stageHud.btnSoundOn : t.stageHud.btnSoundOff}</span>
          </button>
          <button
            type="button"
            data-testid="director-auto-toggle"
            aria-pressed={autoCycle}
            className={`director-auto-btn mono ${autoCycle ? 'is-on' : ''}`}
            onClick={onToggleAutoCycle}
          >
            <span className={`director-auto-dot ${autoCycle ? 'live' : ''}`} aria-hidden="true" />
            <span>{autoCycle ? t.director.autoOn : t.director.autoOff}</span>
          </button>
        </div>
      </div>

      {/* Bottom Architectural Status, Dynamic Pavilion Callout & Camera Strip */}
      <div className="stage-hud-bottombar">
        <div className="callout-readout mono">
          <span className="callout-tag">
            {tourActive ? `TOUR ${activeTourStop.code}/04` : `${activePavilion.countryCode} · ${activePavilion.shortCode}`}
          </span>
          <span data-testid="hud-active-state-pill">
            {tourActive
              ? `${activeTourStopLabel} · ${lightingStatusLabel} · ${modeBadgeLabel}`
              : `${lightingStatusLabel} · ${modeBadgeLabel} · ${cutawayActive ? 'CUT:ON' : 'CUT:OFF'} | ${debtorPav.shortCode} -> ${creditorPav.shortCode} (${lastLatencyMs.toFixed(0)}ms)`}
          </span>
        </div>

        <div className="stage-hud-group" role="group" aria-label="Camera Angles">
          <button
            type="button"
            className={`hud-cam-btn ${cameraPreset === 'PROMENADE' || cameraPreset === 'NETWORK' ? 'active' : ''}`}
            onClick={() => onSelectCamera('PROMENADE')}
          >
            {t.stageHud.camPromenade}
          </button>
          <button
            type="button"
            className={`hud-cam-btn ${cameraPreset === 'TIPS_VAULT' || cameraPreset === 'TIPS_HUB' ? 'active' : ''}`}
            onClick={() => onSelectCamera('TIPS_VAULT')}
          >
            {t.stageHud.camEcbCore}
          </button>
          <button
            type="button"
            className={`hud-cam-btn ${cameraPreset === 'NETTING_CONDUIT' ? 'active' : ''}`}
            onClick={() => onSelectCamera('NETTING_CONDUIT')}
          >
            {t.stageHud.camNetting}
          </button>
          <button
            type="button"
            className={`hud-cam-btn ${cameraPreset === 'AML_CAGE' || cameraPreset === 'AML_RING' ? 'active' : ''}`}
            onClick={() => onSelectCamera('AML_CAGE')}
          >
            {t.stageHud.camAmlCage}
          </button>
          <span className="zoom-hint-label mono">{t.stageHud.scrollHint}</span>
        </div>
      </div>
    </div>
  );
}

// Lightweight constructors used for zero-cost StudioStageRuntime initialization before attaching FrankfurtSepaStageScene
import * as THREE from 'three';
class FrankfurtSepaStageScenePlaceholder extends THREE.Scene {}
class FrankfurtPerspectivePlaceholder extends THREE.PerspectiveCamera {
  constructor() {
    super(42, 1.6, 0.2, 120);
  }
}
