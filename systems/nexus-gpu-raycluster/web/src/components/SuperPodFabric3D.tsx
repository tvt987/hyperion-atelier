import { useEffect, useRef, useState } from "react";
import type { ProjectedCalloutPin } from "../graphics";
import {
  mountSuperPodHall3D,
  type CameraPreset,
  type HallLightingMode,
  type PickedHardwareTarget,
  type SuperPodHallController,
} from "../engine/superpodHall3dEngine";
import type { ExtendedCollectiveAlgo } from "../engine/fabricEngine";
import type { StepReplaySnapshot } from "../engine/clusterTopologyEngine";
import type { SuperPodActivityPhase } from "../engine/superpodActivityDirector";
import type { GuidedTourStatus } from "../engine/superpodGuidedTour";
import type { Lang, TranslationCatalog } from "../i18n/translations";

export type { CameraPreset, HallLightingMode, PickedHardwareTarget };

interface SuperPodFabric3DProps {
  t: TranslationCatalog;
  lang: Lang;
  docsOpen: boolean;
  isPlaying: boolean;
  onTogglePlay: () => void;
  cameraPreset: CameraPreset;
  onSelectPreset: (preset: CameraPreset) => void;
  resetSignal: number;
  lightingMode: HallLightingMode;
  onLightingModeChange: (mode: HallLightingMode) => void;
  cutawayEnabled: boolean;
  onToggleCutaway: () => void;
  activeAlgo: ExtendedCollectiveAlgo;
  autoFailoverEnabled: boolean;
  selectedBladeId: string | null;
  selectedRackIndex: number | null;
  selectedLinkId: string | null;
  replay: StepReplaySnapshot;
  activityPhase: SuperPodActivityPhase;
  autoCycleActivity: boolean;
  onSelectActivityPhase: (phase: SuperPodActivityPhase) => void;
  onToggleAutoCycle: () => void;
  onActivityPhaseAutoAdvance: (phase: SuperPodActivityPhase) => void;
  onPickHardware: (target: PickedHardwareTarget) => void;
}

export default function SuperPodFabric3D({
  t,
  lang,
  docsOpen,
  isPlaying,
  onTogglePlay,
  cameraPreset,
  onSelectPreset,
  resetSignal,
  lightingMode,
  onLightingModeChange,
  cutawayEnabled,
  onToggleCutaway,
  activeAlgo,
  autoFailoverEnabled,
  selectedBladeId,
  selectedRackIndex,
  selectedLinkId,
  replay,
  activityPhase,
  autoCycleActivity,
  onSelectActivityPhase,
  onToggleAutoCycle,
  onActivityPhaseAutoAdvance,
  onPickHardware,
}: SuperPodFabric3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsRef = useRef<HTMLSpanElement | null>(null);
  const controllerRef = useRef<SuperPodHallController | null>(null);
  const onPickRef = useRef(onPickHardware);
  onPickRef.current = onPickHardware;
  const onPhaseAdvanceRef = useRef(onActivityPhaseAutoAdvance);
  onPhaseAdvanceRef.current = onActivityPhaseAutoAdvance;

  const [webglFailed, setWebglFailed] = useState(false);
  const [pins, setPins] = useState<ProjectedCalloutPin[]>([]);
  const [tourStatus, setTourStatus] = useState<GuidedTourStatus | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);

  // Mount persistent WebGL SuperPOD Hall ONCE (never unmounted on drawer switches!)
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    try {
      const ctrl = mountSuperPodHall3D(
        mount,
        {
          isPlaying,
          activeAlgo,
          autoFailoverEnabled,
          lightingMode,
          cutawayEnabled,
          selectedBladeId,
          selectedRackIndex,
          selectedLinkId,
          replay,
          activityPhase,
          autoCycleActivity,
          docsOpen,
        },
        {
          onPick: (target) => onPickRef.current(target),
          onHoverChange: (_hoveredId, nextPins) => setPins(nextPins),
          onActivityPhaseChange: (nextPhase) => onPhaseAdvanceRef.current(nextPhase),
          onTourStatusChange: (status) => setTourStatus(status),
          onAudioStateChange: (enabled) => setSoundEnabled(enabled),
          onFpsSample: (fps, avgMs, tierLabel) => {
            if (fpsRef.current) {
              fpsRef.current.textContent = tierLabel
                ? `${tierLabel} | ${avgMs.toFixed(1)} ms`
                : `${fps} FPS | ${avgMs.toFixed(1)} ms`;
            }
          },
        }
      );
      controllerRef.current = ctrl;
    } catch {
      setWebglFailed(true);
      return;
    }

    return () => {
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
    // Intentionally mounted once for persistent NOC stage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync reactive simulation & selection state into live 3D controller
  useEffect(() => {
    controllerRef.current?.syncState({
      isPlaying,
      activeAlgo,
      autoFailoverEnabled,
      lightingMode,
      cutawayEnabled,
      selectedBladeId,
      selectedRackIndex,
      selectedLinkId,
      replay,
      activityPhase,
      autoCycleActivity,
      docsOpen,
    });
  }, [
    isPlaying,
    activeAlgo,
    autoFailoverEnabled,
    lightingMode,
    cutawayEnabled,
    selectedBladeId,
    selectedRackIndex,
    selectedLinkId,
    replay,
    activityPhase,
    autoCycleActivity,
    docsOpen,
  ]);

  // Smooth exponential camera preset transitions
  useEffect(() => {
    controllerRef.current?.setCameraPreset(cameraPreset, selectedBladeId);
  }, [cameraPreset, resetSignal, selectedBladeId]);

  const activeFaultBlade = replay.blades.find((b) => b.fault !== "NONE" && !b.isDrained);
  const tourActive = Boolean(tourStatus?.active);

  const livingStatusText = tourActive && tourStatus
    ? `${t.livingWorld.tourActivePrefix.toUpperCase()} ${tourStatus.stop.stepNumber}/${tourStatus.totalStops}: ${
        lang === "vi" ? tourStatus.stop.labelVi : tourStatus.stop.labelEn
      }`
    : activityPhase === "ring_allreduce"
      ? t.livingWorld.status2
      : activityPhase === "hot_spare_swap"
        ? t.livingWorld.status3
        : activityPhase === "goodput_lock"
          ? t.livingWorld.status4
          : t.livingWorld.status1;

  const phaseItems: readonly {
    id: SuperPodActivityPhase;
    label: string;
    tone: "copper" | "cyan" | "crimson" | "emerald";
  }[] = [
    { id: "tensor_train", label: t.livingWorld.phase1, tone: "copper" },
    { id: "ring_allreduce", label: t.livingWorld.phase2, tone: "cyan" },
    { id: "hot_spare_swap", label: t.livingWorld.phase3, tone: "crimson" },
    { id: "goodput_lock", label: t.livingWorld.phase4, tone: "emerald" },
  ];

  return (
    <section className="noc-stage-card" aria-label={t.viewport.sceneTitle}>
      <div className="noc-stage-viewport">
        {webglFailed ? (
          <div className="webgl-fallback">
            <h3>{t.viewport.fallbackTitle}</h3>
            <p>{t.viewport.fallbackBody}</p>
          </div>
        ) : (
          <div ref={mountRef} className="noc-canvas-mount" data-testid="superpod-3d-canvas" />
        )}

        {/* Single Unobstructed Frosted Top HUD Bar (Zero Overlap!) */}
        <div className="hud-topbar-strip">
          <div className="hud-pill-group" role="group" aria-label="Camera Presets">
            {(
              [
                ["SUPERPOD", t.viewport.camSuperpod],
                ["BLADE-MACRO", t.viewport.camBladeMacro],
                ["NVSWITCH", t.viewport.camNvswitch],
                ["RING-FLOW", t.viewport.camRingFlow],
                ["CDU-MANIFOLD", t.viewport.camCdu],
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                className={`hud-btn ${cameraPreset === preset ? "active-copper" : ""}`}
                onClick={() => onSelectPreset(preset)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`hud-btn ${cutawayEnabled ? "active-amber" : ""}`}
            onClick={onToggleCutaway}
          >
            {t.viewport.cutawayBtn}
          </button>

          <div className="hud-pill-group" role="group" aria-label="Hall Lighting">
            <button
              type="button"
              className={`hud-btn ${lightingMode === "CRYO_OPS" ? "active-cyan" : ""}`}
              onClick={() => onLightingModeChange("CRYO_OPS")}
            >
              {t.viewport.lightCryo}
            </button>
            <button
              type="button"
              className={`hud-btn ${lightingMode === "SERVICE_BAY" ? "active-copper" : ""}`}
              onClick={() => onLightingModeChange("SERVICE_BAY")}
            >
              {t.viewport.lightService}
            </button>
            <button
              type="button"
              className={`hud-btn ${lightingMode === "THERMAL_IR" ? "active-crimson" : ""}`}
              onClick={() => onLightingModeChange("THERMAL_IR")}
            >
              {t.viewport.lightThermal}
            </button>
          </div>

          <button
            type="button"
            className={`hud-btn ${isPlaying ? "active-cyan" : ""}`}
            onClick={onTogglePlay}
          >
            {isPlaying ? t.viewport.pause : t.viewport.play}
          </button>

          <div className="hud-fps-chip" aria-live="off">
            <span className="status-dot" />
            <span ref={fpsRef}>60 FPS | 16.6 ms</span>
          </div>
        </div>

        {/* Non-Overlapping Hover / Selected 3D Callout Pins */}
        <div className="hud-callout-layer" aria-hidden="true">
          {pins.map((pin) => (
            <div
              key={`${pin.role}-${pin.id}`}
              className={`hud-callout-pin role-${pin.role}`}
              style={{ transform: `translate3d(${pin.cardX.toFixed(0)}px, ${pin.cardY.toFixed(0)}px, 0)` }}
            >
              <div className="callout-head">
                <span className="callout-title">{pin.title}</span>
                {pin.badge && (
                  <span className={`callout-badge badge-${pin.badge.toLowerCase()}`}>
                    {pin.badge}
                  </span>
                )}
              </div>
              {pin.subtitle && <div className="callout-sub">{pin.subtitle}</div>}
            </div>
          ))}
        </div>

        {/* Single Clean Bottom Status & Legend Bar (Zero Overlap!) */}
        <div className="hud-bottombar-strip">
          <span
            className={`hud-status-pill ${
              activityPhase === "hot_spare_swap"
                ? "pill-critical"
                : activityPhase === "goodput_lock" || (autoFailoverEnabled && replay.activeFaultCount > 0)
                  ? "pill-emerald"
                  : activeFaultBlade
                    ? "pill-critical"
                    : "pill-nominal"
            }`}
          >
            <span className="status-dot" />
            {livingStatusText}
          </span>

          <div className="hud-legend-row">
            <span className="hud-legend-chip">
              <span className="legend-swatch" style={{ background: "#f59e0b" }} />
              {t.viewport.legendCopper}
            </span>
            <span className="hud-legend-chip">
              <span className="legend-swatch" style={{ background: "#06b6d4" }} />
              {t.viewport.legendCyan}
            </span>
            <span className="hud-legend-chip">
              <span className="legend-swatch" style={{ background: "#10b981" }} />
              {t.viewport.legendEmerald}
            </span>
            <span className="hud-legend-chip">
              <span className="legend-swatch" style={{ background: "#f43f5e" }} />
              {t.viewport.legendCrimson}
            </span>
          </div>
        </div>
      </div>

      {/* Wave 18 Compact 4-Phase Living World Choreography Bar + Auto-Cycle Toggle */}
      <div
        className="living-director-bar"
        role="toolbar"
        aria-label={t.livingWorld.barLabel}
      >
        <div className="living-director-tag">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="8" cy="8" r="6" stroke="#10B981" strokeWidth="1.6" />
            <circle cx="8" cy="8" r="2.6" fill="#F59E0B" />
          </svg>
          <span>{t.livingWorld.barLabel}</span>
        </div>

        <div className="living-director-phases" role="group" aria-label={t.livingWorld.barLabel}>
          {phaseItems.map((item) => {
            const isActive = activityPhase === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={isActive}
                className={`living-phase-btn tone-${item.tone} ${isActive ? "is-active" : ""}`}
                onClick={() => onSelectActivityPhase(item.id)}
              >
                <span className="living-phase-dot" aria-hidden="true" />
                <span className="living-phase-label">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="living-director-actions">
          <button
            type="button"
            data-testid="superpod-tour-btn"
            aria-pressed={tourActive}
            className={`living-action-pill pill-tour ${tourActive ? "is-on" : ""}`}
            onClick={() => {
              controllerRef.current?.toggleGuidedTour();
            }}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M2.5 11.5C4.5 7 7 10 9.5 6C11 3.6 12.5 4.2 13.5 3"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <circle cx="2.5" cy="11.5" r="1.6" fill="currentColor" />
              <circle cx="13.5" cy="3" r="1.6" fill="currentColor" />
            </svg>
            <span>
              {tourActive && tourStatus
                ? `${t.livingWorld.tourActivePrefix} ${tourStatus.stop.stepNumber}/${tourStatus.totalStops}`
                : t.livingWorld.tourBtn}
            </span>
          </button>

          <button
            type="button"
            data-testid="superpod-sound-btn"
            aria-pressed={soundEnabled}
            className={`living-action-pill pill-sound ${soundEnabled ? "is-on" : ""}`}
            onClick={() => {
              const next = controllerRef.current?.toggleAudioFoley() ?? false;
              setSoundEnabled(next);
            }}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M2.5 6H5.4L8.8 3.2V12.8L5.4 10H2.5V6Z"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              {soundEnabled ? (
                <path
                  d="M11 5.6C12.1 6.7 12.1 9.3 11 10.4M12.9 4C14.8 6 14.8 10 12.9 12"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M11 6L14 10M14 6L11 10"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              )}
            </svg>
            <span>{soundEnabled ? t.livingWorld.soundOn : t.livingWorld.soundOff}</span>
          </button>

          <button
            type="button"
            aria-pressed={autoCycleActivity}
            className={`living-auto-btn ${autoCycleActivity ? "is-on" : "is-off"}`}
            onClick={onToggleAutoCycle}
          >
            <span className="status-dot" aria-hidden="true" />
            <span>{autoCycleActivity ? t.livingWorld.autoCycleOn : t.livingWorld.autoCycleOff}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
