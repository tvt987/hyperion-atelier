import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  MONTAGE_64,
  type ChannelTelemetry,
  type MentalState,
  type NeuralArc,
} from "../engine/neuroDsp";
import {
  NEURO_ACTIVITY_PHASES,
  NeuroActivityDirector,
  type NeuroActivityPhaseId,
} from "../engines/neuroActivityDirector";
import {
  NEURO_CAMERA_PRESETS,
  buildNeuroCortexScene,
  type BuiltNeuroCortexScene,
  type NeuroCameraPreset,
} from "../graphics/buildNeuroCortexScene";
import type { NeuroLightingMode } from "../graphics/proceduralPmrem";
import { StudioStageRuntime } from "../graphics/studioStageRuntime";
import type { Translations } from "../i18n/translations";

export type CameraPreset = NeuroCameraPreset;

interface CorticalViewport3DProps {
  channels: ChannelTelemetry[];
  arcs: NeuralArc[];
  mentalState: MentalState;
  selectedChannel: string;
  artifactChannels: string[];
  onSelectChannel: (name: string) => void;
  onToggleArtifact: (name: string) => void;
  lightingMode: NeuroLightingMode;
  onToggleLighting: () => void;
  cameraPreset: NeuroCameraPreset;
  onChangeCameraPreset: (preset: NeuroCameraPreset) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  cameraResetSignal?: number;
  t: Translations;
}

const COLOR_TEAL = "#0d9488";
const COLOR_VIOLET = "#6d28d9";
const COLOR_CORAL = "#e11d48";

function activityToHex(activity: number): string {
  if (activity < 0.36) return COLOR_TEAL;
  if (activity < 0.68) return COLOR_VIOLET;
  return COLOR_CORAL;
}

const FallbackSvgTopography: React.FC<{
  channels: ChannelTelemetry[];
  selectedChannel: string;
  onSelectChannel: (name: string) => void;
  t: Translations;
}> = ({ channels, selectedChannel, onSelectChannel, t }) => {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div style={{ fontSize: "13px", fontWeight: 700, color: "#111827", marginBottom: "4px" }}>
        {t.viewport.fallbackTitle}
      </div>
      <div style={{ fontSize: "11px", color: "#4b5563", marginBottom: "8px" }}>
        {t.viewport.fallbackSubtitle}
      </div>
      <svg
        viewBox="0 0 420 365"
        style={{ width: "100%", maxWidth: "400px", height: "auto" }}
        role="img"
        aria-label={t.viewport.fallbackTitle}
      >
        <circle cx="210" cy="185" r="150" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
        {channels.map((c) => {
          const px = 210 + c.x * 136;
          const py = 185 - c.z * 136;
          const isSel = c.name === selectedChannel;
          return (
            <g key={c.name} onClick={() => onSelectChannel(c.name)} style={{ cursor: "pointer" }}>
              <circle
                cx={px}
                cy={py}
                r={isSel ? 8.5 : 5.5 + c.normalized_activity * 2.2}
                fill={activityToHex(c.normalized_activity)}
                stroke={isSel ? "#111827" : "#ffffff"}
                strokeWidth={isSel ? 2.2 : 1.2}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

const CorticalViewport3D: React.FC<CorticalViewport3DProps> = ({
  channels,
  arcs,
  mentalState,
  selectedChannel,
  artifactChannels,
  onSelectChannel,
  onToggleArtifact,
  lightingMode,
  onToggleLighting,
  cameraPreset,
  onChangeCameraPreset,
  isPlaying,
  onTogglePlay,
  cameraResetSignal = 0,
  t,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const directorTelemetryRef = useRef<HTMLSpanElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Wave 18 Living World Activity Director (state changes only on phase/auto toggle; zero per-frame setState!)
  const directorRef = useRef<NeuroActivityDirector>(new NeuroActivityDirector("spike_listen", true));
  const [activePhase, setActivePhase] = useState<NeuroActivityPhaseId>("spike_listen");
  const [autoCycle, setAutoCycle] = useState<boolean>(true);
  const activePhaseRef = useRef<NeuroActivityPhaseId>("spike_listen");
  const artifactCountRef = useRef<number>(artifactChannels.length);

  const builtSceneRef = useRef<BuiltNeuroCortexScene | null>(null);
  const runtimeRef = useRef<StudioStageRuntime | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  const isPlayingRef = useRef<boolean>(isPlaying);
  const selectedRef = useRef<string>(selectedChannel);
  const onSelectRef = useRef(onSelectChannel);
  const onToggleArtifactRef = useRef(onToggleArtifact);

  isPlayingRef.current = isPlaying;
  selectedRef.current = selectedChannel;
  onSelectRef.current = onSelectChannel;
  onToggleArtifactRef.current = onToggleArtifact;
  activePhaseRef.current = activePhase;
  artifactCountRef.current = artifactChannels.length;

  const targetCamPosRef = useRef(new THREE.Vector3(...NEURO_CAMERA_PRESETS.hero.pos));
  const targetLookAtRef = useRef(new THREE.Vector3(...NEURO_CAMERA_PRESETS.hero.target));
  const cameraLerpActiveRef = useRef(false);

  const applyCameraTarget = useCallback((next: NeuroCameraPreset) => {
    const cfg = NEURO_CAMERA_PRESETS[next];
    targetCamPosRef.current.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    targetLookAtRef.current.set(cfg.target[0], cfg.target[1], cfg.target[2]);
    cameraLerpActiveRef.current = true;
  }, []);

  const handleZoomStep = useCallback((factor: number) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    cameraLerpActiveRef.current = false;
    const offset = camera.position.clone().sub(controls.target);
    const nextDist = Math.max(2.05, Math.min(8.2, offset.length() * factor));
    offset.setLength(nextDist);
    camera.position.copy(controls.target).add(offset);
    controls.update();
    runtimeRef.current?.renderImmediate();
  }, []);

  const handleSelectPhase = useCallback((nextPhase: NeuroActivityPhaseId) => {
    const director = directorRef.current;
    director.setPhase(nextPhase, true);
    activePhaseRef.current = nextPhase;
    setActivePhase(nextPhase);
    setAutoCycle(false);

    // Run 4 clamped kinematic sub-steps on manual click so target pose responds crisply even on SwiftShader
    let snap = director.getSnapshot();
    for (let i = 0; i < 4; i += 1) {
      snap = director.step(0.05, {
        isPlaying: true,
        externalArtifactCount: artifactCountRef.current,
      });
    }
    if (directorTelemetryRef.current) {
      directorTelemetryRef.current.textContent = `${snap.kinematics.decoderLatencyMs.toFixed(1)} ms · ${Math.round(snap.kinematics.decodedFiringHz)} Hz`;
    }
    const built = builtSceneRef.current;
    const runtime = runtimeRef.current;
    if (built && runtime) {
      built.updateFrame(0.05, snap.totalElapsedSec, true, snap.kinematics);
      runtime.renderImmediate();
    }
  }, []);

  const handleToggleAutoCycle = useCallback(() => {
    const next = directorRef.current.toggleAutoCycle();
    setAutoCycle(next);
  }, []);

  useEffect(() => {
    applyCameraTarget(cameraPreset);
  }, [cameraPreset, applyCameraTarget]);

  useEffect(() => {
    if (cameraResetSignal > 0) {
      onChangeCameraPreset("hero");
      applyCameraTarget("hero");
    }
  }, [cameraResetSignal, onChangeCameraPreset, applyCameraTarget]);

  // Mount persistent WebGL2 StudioStageRuntime ONCE
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = Math.max(300, host.clientWidth || 920);
    const height = Math.max(300, host.clientHeight || 600);
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    camera.position.set(...NEURO_CAMERA_PRESETS.hero.pos);
    cameraRef.current = camera;

    const scenePlaceholder = new THREE.Scene();
    let runtime: StudioStageRuntime;
    try {
      runtime = new StudioStageRuntime({
        container: host,
        scene: scenePlaceholder,
        camera,
        hasRaycast: true,
        swiftshaderMinFrameIntervalMs: 140,
        swiftshaderMaxDpr: 1.0,
        onFpsSample: (fpsClamped, cpuMs, tier) => {
          // Rule 3 & Rule 9: direct DOM mutation only, zero React setState inside rAF!
          if (fpsPillRef.current) {
            const tag = tier === "balanced-swiftshader" ? "SW" : "GPU";
            fpsPillRef.current.textContent = `${fpsClamped} FPS · ${cpuMs.toFixed(1)}ms | ${tag}`;
          }
        },
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const built = buildNeuroCortexScene(
      runtime.renderer,
      {
        channels,
        arcs,
        mentalState,
        selectedChannel,
        artifactChannels,
        lightingMode,
        cameraPreset,
        cutawayEnabled: cameraPreset === "cutaway",
        xrayEnabled: cameraPreset === "connectome",
      },
      runtime.tierProfile.shadowMapSize,
    );

    // Swap live scene root cleanly into runtime
    scenePlaceholder.background = built.scene.background;
    scenePlaceholder.environment = built.scene.environment;
    scenePlaceholder.environmentIntensity = built.scene.environmentIntensity;
    while (built.scene.children.length > 0) {
      scenePlaceholder.add(built.scene.children[0]);
    }
    // Keep built.scene synchronized by replacing its reference via children already moved;
    // re-apply PMREM directly to scenePlaceholder on state sync
    const liveScene = scenePlaceholder;
    const origSync = built.syncState;
    const syncedWrapper: BuiltNeuroCortexScene = {
      ...built,
      scene: liveScene,
      syncState(nextState, activeRenderer) {
        origSync(nextState, activeRenderer);
        liveScene.background = built.scene.background;
        if (liveScene.environment !== built.scene.environment) {
          liveScene.environment = built.scene.environment;
        }
        liveScene.environmentIntensity = built.scene.environmentIntensity;
      },
    };

    builtSceneRef.current = syncedWrapper;
    runtimeRef.current = runtime;

    const controls = new OrbitControls(camera, runtime.renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    // Rule 12 CRITICAL: Disable OrbitControls native wheel zoom so bare wheel scrolls page natively!
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minDistance = 2.05;
    controls.maxDistance = 8.2;
    controls.maxPolarAngle = Math.PI * 0.64;
    controls.target.set(...NEURO_CAMERA_PRESETS.hero.target);
    controls.update();
    controlsRef.current = controls;

    const handleControlsStart = () => {
      cameraLerpActiveRef.current = false;
    };
    controls.addEventListener("start", handleControlsStart);

    // Rule 12 Modifier-Gated Wheel Zoom: ONLY preventDefault when Ctrl/Meta/Alt is held!
    const handleWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey || e.altKey)) {
        return;
      }
      e.preventDefault();
      cameraLerpActiveRef.current = false;
      const offset = camera.position.clone().sub(controls.target);
      const factor = e.deltaY > 0 ? 1.1 : 0.91;
      const nextDist = Math.max(controls.minDistance, Math.min(controls.maxDistance, offset.length() * factor));
      offset.setLength(nextDist);
      camera.position.copy(controls.target).add(offset);
      controls.update();
    };
    runtime.renderer.domElement.addEventListener("wheel", handleWheel, { passive: false });

    // Direct 3D Raycast Click-to-Mutate on 64 Instanced Dry EEG Electrodes
    let pointerDownX = 0;
    let pointerDownY = 0;
    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownX = ev.clientX;
      pointerDownY = ev.clientY;
    };
    const handlePointerUp = (ev: PointerEvent) => {
      // Ignore orbit drags (> 6px travel)
      if (Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY) > 6) return;
      const rect = runtime.renderer.domElement.getBoundingClientRect();
      runtime.scratch.vec2A.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      runtime.scratch.vec2A.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      runtime.scratch.raycaster.setFromCamera(runtime.scratch.vec2A, camera);
      const hits = runtime.scratch.raycaster.intersectObject(built.electrodeInstancedMesh, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const spec = MONTAGE_64[hits[0].instanceId];
        if (spec) {
          if (spec.name === selectedRef.current) {
            onToggleArtifactRef.current(spec.name);
          } else {
            onSelectRef.current(spec.name);
          }
        }
      }
    };
    runtime.renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    runtime.renderer.domElement.addEventListener("pointerup", handlePointerUp);

    const reducedMotionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let prefersReducedMotion = reducedMotionQuery?.matches ?? false;
    const handleReducedMotionChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotion = ev.matches;
    };
    reducedMotionQuery?.addEventListener?.("change", handleReducedMotionChange);

    runtime.start((dt, elapsedSec) => {
      const clampedDt = Math.min(Math.max(dt, 0), 0.05);
      const motionScale = prefersReducedMotion ? 0.18 : 1.0;

      if (cameraLerpActiveRef.current) {
        const camAlpha = prefersReducedMotion ? 0.7 : 1 - Math.exp(-8.5 * Math.max(clampedDt, 0.016));
        camera.position.lerp(targetCamPosRef.current, camAlpha);
        controls.target.lerp(targetLookAtRef.current, camAlpha);
        if (
          camera.position.distanceTo(targetCamPosRef.current) < 0.015 &&
          controls.target.distanceTo(targetLookAtRef.current) < 0.015
        ) {
          camera.position.copy(targetCamPosRef.current);
          controls.target.copy(targetLookAtRef.current);
          cameraLerpActiveRef.current = false;
        }
      }

      const stepDt = clampedDt * motionScale;
      const snap = directorRef.current.step(stepDt, {
        isPlaying: isPlayingRef.current,
        externalArtifactCount: artifactCountRef.current,
      });
      if (snap.phaseId !== activePhaseRef.current) {
        activePhaseRef.current = snap.phaseId;
        setActivePhase(snap.phaseId);
      }
      if (directorTelemetryRef.current) {
        directorTelemetryRef.current.textContent = `${snap.kinematics.decoderLatencyMs.toFixed(1)} ms · ${Math.round(snap.kinematics.decodedFiringHz)} Hz`;
      }

      built.updateFrame(stepDt, elapsedSec, isPlayingRef.current, snap.kinematics);
      controls.update();
    });

    return () => {
      reducedMotionQuery?.removeEventListener?.("change", handleReducedMotionChange);
      runtime.renderer.domElement.removeEventListener("wheel", handleWheel);
      runtime.renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      runtime.renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      controls.removeEventListener("start", handleControlsStart);
      controls.dispose();
      built.dispose();
      runtime.dispose();
      builtSceneRef.current = null;
      runtimeRef.current = null;
      controlsRef.current = null;
      cameraRef.current = null;
    };
    // Intentionally mount persistent WebGL2 stage ONCE (updates flow through syncState below)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Synchronize React state changes cleanly into live 3D GPU uniforms & vertex attributes
  useEffect(() => {
    const built = builtSceneRef.current;
    const runtime = runtimeRef.current;
    if (!built || !runtime || webglFailed) return;

    built.syncState(
      {
        channels,
        arcs,
        mentalState,
        selectedChannel,
        artifactChannels,
        lightingMode,
        cameraPreset,
        cutawayEnabled: cameraPreset === "cutaway",
        xrayEnabled: cameraPreset === "connectome",
      },
      runtime.renderer,
    );
    runtime.renderImmediate();
    runtime.publishTelemetrySnapshot();
  }, [
    channels,
    arcs,
    mentalState,
    selectedChannel,
    artifactChannels,
    lightingMode,
    cameraPreset,
    webglFailed,
  ]);

  const activeInfo = channels.find((c) => c.name === selectedChannel) ?? channels[32];
  const hasActiveArtifact = activeInfo ? artifactChannels.includes(activeInfo.name) : false;
  const isDark = lightingMode === "darkfield";

  return (
    <div className={`stage-card ${isDark ? "stage-card--dark" : ""}`}>
      <div className="stage-viewport-frame" data-testid="hero-3d-stage">
        <div className="viewport-canvas-wrap">
          {webglFailed ? (
            <FallbackSvgTopography
              channels={channels}
              selectedChannel={selectedChannel}
              onSelectChannel={onSelectChannel}
              t={t}
            />
          ) : (
            <div ref={hostRef} className="viewport-canvas-host" />
          )}

          {/* Top-right steady-state FPS telemetry pill + active view/lighting badge */}
          <div className="stage-hud-telemetry">
            <span
              className="fps-telemetry-pill"
              data-testid="fps-telemetry-pill"
              aria-label={t.viewport.fpsLabel}
            >
              <span className="fps-dot" />
              <span ref={fpsPillRef}>60 FPS · 4.2ms | SW</span>
            </span>
            <span className="stage-status-pill" data-testid="stage-state-badge">
              {t.states[mentalState]} · {isDark ? t.viewport.lightingDarkfield : t.viewport.lightingDaylight}
            </span>
          </div>
        </div>

        {/* Top-left camera presets + lighting mode + zoom controls (ZERO!) */}
        <div className="stage-hud-top">
          <div className="hud-cluster" role="group" aria-label="Camera Presets">
            {(
              [
                ["hero", t.viewport.presetCortex],
                ["motor", t.viewport.presetMotor],
                ["connectome", t.viewport.presetConnectome],
                ["cutaway", t.viewport.presetCutaway],
                ["top", t.viewport.presetTopDown],
              ] as Array<[NeuroCameraPreset, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`hud-btn ${cameraPreset === id ? "active" : ""}`}
                onClick={() => onChangeCameraPreset(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="hud-cluster">
            <button
              type="button"
              className={`hud-btn ${isDark ? "active" : ""}`}
              onClick={onToggleLighting}
              data-testid="lighting-toggle-btn"
            >
              {isDark ? t.viewport.lightingDarkfield : t.viewport.lightingDaylight}
            </button>
            <button
              type="button"
              className="hud-btn hud-btn--icon"
              onClick={() => handleZoomStep(0.86)}
              aria-label="Zoom In"
              title="Zoom In (+)"
            >
              +
            </button>
            <button
              type="button"
              className="hud-btn hud-btn--icon"
              onClick={() => handleZoomStep(1.16)}
              aria-label="Zoom Out"
              title="Zoom Out (-)"
            >
              -
            </button>
            <button
              type="button"
              className={`hud-btn ${!isPlaying ? "active" : ""}`}
              onClick={onTogglePlay}
            >
              {isPlaying ? t.viewport.pauseSim : t.viewport.playSim}
            </button>
          </div>
        </div>

        {/* Bottom HUD: Dynamic Selected Electrode Callout + Colorbar + Interaction Hint */}
        <div className="stage-hud-bottom">
          {activeInfo && (
            <div className="electrode-callout-pill" data-testid="electrode-callout">
              <strong className="callout-lead">{activeInfo.name}</strong>
              <span className="callout-meta">
                {activeInfo.lobe} ({activeInfo.hemisphere})
              </span>
              <span
                className={`callout-erd ${
                  activeInfo.erd_pct < -15 ? "callout-erd--hot" : "callout-erd--cool"
                }`}
              >
                ERD {activeInfo.erd_pct > 0 ? `+${activeInfo.erd_pct.toFixed(1)}` : activeInfo.erd_pct.toFixed(1)}%
              </span>
              <span className="callout-meta">{activeInfo.impedance_kohm.toFixed(1)} kOhm</span>
              <button
                type="button"
                className={`callout-fault-btn ${hasActiveArtifact ? "active" : ""}`}
                onClick={() => onToggleArtifact(activeInfo.name)}
                data-testid="inject-artifact-btn"
              >
                {hasActiveArtifact ? t.viewport.clearArtifact : t.viewport.injectArtifact}
              </button>
            </div>
          )}

          <div className="stage-legend-pill">
            <span>{t.viewport.legendLow}</span>
            <span className="colorbar-strip" />
            <span>{t.viewport.legendHigh}</span>
          </div>
        </div>
      </div>

      {/* Wave 18 Interactive 4-Phase Living World Choreography Bar + Auto-Cycle Toggle */}
      <div
        className="neuro-director-bar"
        role="region"
        aria-label={t.director.ariaLabel}
        data-testid="neuro-director-bar"
      >
        <div className="neuro-director-phases" role="group" aria-label={t.director.ariaLabel}>
          {NEURO_ACTIVITY_PHASES.map((phase) => {
            const isSelected = activePhase === phase.id;
            return (
              <button
                key={phase.id}
                type="button"
                className={`neuro-phase-btn ${isSelected ? "active" : ""}`}
                onClick={() => handleSelectPhase(phase.id)}
                aria-pressed={isSelected}
                data-testid={`director-phase-${phase.id}`}
              >
                <span
                  className="neuro-phase-dot"
                  style={{ backgroundColor: isSelected ? "#ffffff" : phase.accentHex }}
                  aria-hidden="true"
                />
                <span>{t.director.phases[phase.id]}</span>
              </button>
            );
          })}
        </div>

        <div className="neuro-director-meta">
          <span
            className="neuro-director-telemetry"
            ref={directorTelemetryRef}
            data-testid="director-telemetry-readout"
          >
            26.5 ms · 42 Hz
          </span>
          <button
            type="button"
            className={`neuro-auto-btn ${autoCycle ? "active" : ""}`}
            onClick={handleToggleAutoCycle}
            aria-pressed={autoCycle}
            data-testid="director-auto-toggle"
          >
            <span className="neuro-auto-dot" aria-hidden="true" />
            <span>{autoCycle ? t.director.autoOn : t.director.autoOff}</span>
          </button>
        </div>
      </div>

      <div className="stage-caption-bar">
        <span className="stage-caption-title">{t.director.status[activePhase]}</span>
        <span className="stage-caption-hint">{t.viewport.dragHint}</span>
      </div>
    </div>
  );
};

export default CorticalViewport3D;
