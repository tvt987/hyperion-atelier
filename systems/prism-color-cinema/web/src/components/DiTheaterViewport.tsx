import React, { useEffect, useImperativeHandle, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GradePipelineResult, SPACE_SPECS } from "../engine/colorScience";
import {
  CinemaActivityDirector,
  CinemaActivityPhaseId,
  getCinemaPhaseSpec,
} from "../engines/cinemaActivityDirector";
import {
  CINEMA_GUIDED_TOUR_STOPS,
  CinemaGuidedTour,
  CinemaTourStopSpec,
  Vec3Tuple,
} from "../engines/cinemaGuidedTour";
import {
  buildDiTheaterScene,
  DI_CAMERA_PRESETS,
  DiCameraPresetId,
  DiLayerVisibility,
  DiTheaterSceneHandles,
} from "../graphics/buildDiTheaterScene";
import { DarkroomLightingMode } from "../graphics/darkroomPmrem";
import { dampVector3, StudioStageRuntime } from "../graphics/studioStageRuntime";
import { Lang, TranslationStrings } from "../i18n/translations";

export interface DiViewportHandle {
  zoomBy(factor: number): void;
  resetCamera(): void;
}

interface DiTheaterViewportProps {
  pipeline: GradePipelineResult;
  cameraPreset: DiCameraPresetId;
  cameraResetSignal: number;
  lightingMode: DarkroomLightingMode;
  wipeX: number;
  halation: number;
  filmGrain: number;
  selectedPatchIdx: number;
  isPlaying: boolean;
  activityPhase: CinemaActivityPhaseId;
  autoCycle: boolean;
  tourActive: boolean;
  tourStopIndex: number;
  layers: DiLayerVisibility;
  fpsPillRef: React.RefObject<HTMLSpanElement | null>;
  calloutRef: React.RefObject<HTMLDivElement | null>;
  onWipeChange: (nextWipeX: number) => void;
  onSelectPatch: (patchIdx: number) => void;
  onFocusTrackball: (wheel: "lift" | "gamma" | "gain") => void;
  onTourStopChange: (nextStopIndex: number, stop: CinemaTourStopSpec) => void;
  onCancelTour: () => void;
  lang: Lang;
  t: TranslationStrings;
}

export const DiTheaterViewport = React.forwardRef<DiViewportHandle, DiTheaterViewportProps>(
  (
    {
      pipeline,
      cameraPreset,
      cameraResetSignal,
      lightingMode,
      wipeX,
      halation,
      filmGrain,
      selectedPatchIdx,
      isPlaying,
      activityPhase,
      autoCycle,
      tourActive,
      tourStopIndex,
      layers,
      fpsPillRef,
      calloutRef,
      onWipeChange,
      onSelectPatch,
      onFocusTrackball,
      onTourStopChange,
      onCancelTour,
      lang,
      t,
    },
    ref,
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const runtimeRef = useRef<StudioStageRuntime | null>(null);
    const sceneHandlesRef = useRef<DiTheaterSceneHandles | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const directorRef = useRef<CinemaActivityDirector>(
      new CinemaActivityDirector(activityPhase, false),
    );
    const tourRef = useRef<CinemaGuidedTour>(new CinemaGuidedTour());
    const tourPosTupleRef = useRef<Vec3Tuple>([...DI_CAMERA_PRESETS.DUAL_HERO.pos]);
    const tourTargetTupleRef = useRef<Vec3Tuple>([...DI_CAMERA_PRESETS.DUAL_HERO.target]);
    const desiredCamPosRef = useRef(new THREE.Vector3(...DI_CAMERA_PRESETS.DUAL_HERO.pos));
    const desiredTargetRef = useRef(new THREE.Vector3(...DI_CAMERA_PRESETS.DUAL_HERO.target));
    const shouldLerpRef = useRef(false);

    const isPlayingRef = useRef(isPlaying);
    isPlayingRef.current = isPlaying;
    const onWipeChangeRef = useRef(onWipeChange);
    onWipeChangeRef.current = onWipeChange;
    const onSelectPatchRef = useRef(onSelectPatch);
    onSelectPatchRef.current = onSelectPatch;
    const onFocusTrackballRef = useRef(onFocusTrackball);
    onFocusTrackballRef.current = onFocusTrackball;
    const onTourStopChangeRef = useRef(onTourStopChange);
    onTourStopChangeRef.current = onTourStopChange;
    const onCancelTourRef = useRef(onCancelTour);
    onCancelTourRef.current = onCancelTour;

    const [webglUnavailable, setWebglUnavailable] = useState(false);

    useImperativeHandle(ref, () => ({
      zoomBy(factor: number): void {
        const runtime = runtimeRef.current;
        const controls = controlsRef.current;
        if (!runtime || !controls) return;
        if (tourRef.current.isActive()) {
          tourRef.current.stop();
          onCancelTourRef.current();
        }
        shouldLerpRef.current = false;
        const offset = runtime.scratch.vec3A.copy(runtime.camera.position).sub(controls.target);
        const nextLen = Math.min(11.5, Math.max(2.3, offset.length() * factor));
        offset.setLength(nextLen);
        runtime.camera.position.copy(controls.target).add(offset);
        controls.update();
        runtime.requestImmediateRender();
      },
      resetCamera(): void {
        if (tourRef.current.isActive()) {
          tourRef.current.stop();
          onCancelTourRef.current();
        }
        const cfg = DI_CAMERA_PRESETS.DUAL_HERO;
        desiredCamPosRef.current.set(...cfg.pos);
        desiredTargetRef.current.set(...cfg.target);
        shouldLerpRef.current = true;
        runtimeRef.current?.requestImmediateRender();
      },
    }));

    // Mount single persistent WebGL2 StudioStageRuntime ONCE
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(41, 16 / 10, 0.1, 48);
      camera.position.set(...DI_CAMERA_PRESETS.DUAL_HERO.pos);

      let runtime: StudioStageRuntime;
      try {
        runtime = new StudioStageRuntime({
          container,
          scene,
          camera,
          hasRaycast: true,
          swiftshaderMinFrameIntervalMs: 145,
          swiftshaderMaxDpr: 1.0,
          onHudFrameStats: (fpsClamped, cpuMs, tier) => {
            // Rule 9: Direct DOM ref mutation only (ZERO React setState inside rAF!)
            if (fpsPillRef.current) {
              const badge = tier === "high-gpu" ? "GPU" : "SW";
              fpsPillRef.current.textContent = `${fpsClamped} FPS · ${cpuMs.toFixed(1)}ms | ${badge}`;
            }
          },
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      runtimeRef.current = runtime;

      const controls = new OrbitControls(camera, runtime.renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      // Rule 12 CRITICAL: NEVER let OrbitControls swallow bare wheel events!
      controls.enableZoom = false;
      controls.minDistance = 2.3;
      controls.maxDistance = 11.5;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.minPolarAngle = 0.18;
      controls.target.set(...DI_CAMERA_PRESETS.DUAL_HERO.target);
      controls.update();
      controlsRef.current = controls;

      const handles = buildDiTheaterScene(
        scene,
        runtime.renderer,
        runtime.registry,
        runtime.renderTier === "balanced-swiftshader",
      );
      sceneHandlesRef.current = handles;

      // Sync initial grade & living actors pose immediately so Frame 1 renders true calibrated state
      handles.syncGradeState(
        pipeline,
        wipeX,
        halation,
        filmGrain,
        selectedPatchIdx,
        lightingMode,
        layers,
        runtime.renderer,
      );
      directorRef.current.step(0.016, true, 1.0);
      handles.updateAnimatedUniforms(0, 0.016, false, 1.0, directorRef.current.getSnapshot());

      // Rule 12 Modifier-Gated Wheel Zoom: bare wheel scrolls page natively (0 preventDefault!)
      const canvasEl = runtime.renderer.domElement;
      const handleWheel = (ev: WheelEvent) => {
        if (!(ev.ctrlKey || ev.metaKey || ev.altKey)) {
          return;
        }
        ev.preventDefault();
        if (tourRef.current.isActive()) {
          tourRef.current.stop();
          onCancelTourRef.current();
        }
        shouldLerpRef.current = false;
        const factor = ev.deltaY > 0 ? 1.1 : 0.9;
        const offset = runtime.scratch.vec3A.copy(camera.position).sub(controls.target);
        const nextLen = Math.min(11.5, Math.max(2.3, offset.length() * factor));
        offset.setLength(nextLen);
        camera.position.copy(controls.target).add(offset);
        controls.update();
        runtime.requestImmediateRender();
      };
      canvasEl.addEventListener("wheel", handleWheel, { passive: false });

      // Direct 3D Raycast Interactions (Wipe Bar Drag + 24 ColorChecker Patches + Trackballs)
      let draggingWipe = false;
      let pointerDownX = 0;
      let pointerDownY = 0;

      const raycastCanvas = (clientX: number, clientY: number) => {
        const rect = canvasEl.getBoundingClientRect();
        runtime.scratch.vec2A.set(
          ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1,
          -((clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1,
        );
        runtime.scratch.raycaster.setFromCamera(runtime.scratch.vec2A, camera);
      };

      const onPointerDown = (ev: PointerEvent) => {
        if (tourRef.current.isActive()) {
          tourRef.current.stop();
          onCancelTourRef.current();
        }
        shouldLerpRef.current = false;
        pointerDownX = ev.clientX;
        pointerDownY = ev.clientY;
        raycastCanvas(ev.clientX, ev.clientY);

        const wallHits = runtime.scratch.raycaster.intersectObject(handles.wallMesh, false);
        if (wallHits.length > 0 && wallHits[0].uv) {
          const uv = wallHits[0].uv;
          const curWipe = Number(handles.wallMaterial.uniforms.uWipeX.value);
          // If grabbing near the wipe bar on upper cinema plate, drag wipe smoothly without orbiting
          if (uv.y >= 0.21 && Math.abs(uv.x - curWipe) < 0.12) {
            draggingWipe = true;
            controls.enabled = false;
            onWipeChangeRef.current(Math.max(0.05, Math.min(0.95, uv.x)));
          }
        }
      };

      const onPointerMove = (ev: PointerEvent) => {
        if (!draggingWipe) return;
        raycastCanvas(ev.clientX, ev.clientY);
        const wallHits = runtime.scratch.raycaster.intersectObject(handles.wallMesh, false);
        if (wallHits.length > 0 && wallHits[0].uv) {
          onWipeChangeRef.current(Math.max(0.05, Math.min(0.95, wallHits[0].uv.x)));
        }
      };

      const onPointerUp = (ev: PointerEvent) => {
        if (draggingWipe) {
          draggingWipe = false;
          controls.enabled = true;
          return;
        }
        const moveDist = Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY);
        if (moveDist > 7) return;

        raycastCanvas(ev.clientX, ev.clientY);

        // 1. Check 24 MacBeth ColorChecker 3D beacons in OKLab gamut space
        const beaconHits = runtime.scratch.raycaster.intersectObject(handles.patchInstanced, false);
        if (beaconHits.length > 0 && typeof beaconHits[0].instanceId === "number") {
          onSelectPatchRef.current(beaconHits[0].instanceId);
          return;
        }

        // 2. Check 4K Wall (lower 20.5% ColorChecker strip OR click-to-reposition wipe)
        const wallHits = runtime.scratch.raycaster.intersectObject(handles.wallMesh, false);
        if (wallHits.length > 0 && wallHits[0].uv) {
          const uv = wallHits[0].uv;
          if (uv.y < 0.205 && uv.x > 0.015 && uv.x < 0.985) {
            const gridU = (uv.x - 0.015) / 0.97;
            const gridV = (uv.y / 0.205 - 0.05) / 0.89;
            const col = Math.min(11, Math.max(0, Math.floor(gridU * 12)));
            const row = 1 - Math.min(1, Math.max(0, Math.floor(gridV * 2)));
            onSelectPatchRef.current(row * 12 + col);
          } else if (uv.y >= 0.21) {
            onWipeChangeRef.current(Math.max(0.05, Math.min(0.95, uv.x)));
          }
          return;
        }

        // 3. Check 3 physical grading console trackballs
        const tbHits = runtime.scratch.raycaster.intersectObjects(
          handles.trackballMeshes as unknown as THREE.Object3D[],
          false,
        );
        if (tbHits.length > 0) {
          const name = tbHits[0].object.name;
          if (name === "trackball-lift") onFocusTrackballRef.current("lift");
          else if (name === "trackball-gamma") onFocusTrackballRef.current("gamma");
          else if (name === "trackball-gain") onFocusTrackballRef.current("gain");
        }
      };

      canvasEl.addEventListener("pointerdown", onPointerDown);
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);

      const reducedMotionQuery =
        typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)")
          : null;
      let prefersReducedMotion = reducedMotionQuery?.matches ?? false;
      const handleMotionChange = (ev: MediaQueryListEvent) => {
        prefersReducedMotion = ev.matches;
      };
      reducedMotionQuery?.addEventListener?.("change", handleMotionChange);

      runtime.start((dt, elapsedSec, _scratch, wallDtSec) => {
        const motionScale = prefersReducedMotion ? 0.18 : 1.0;

        if (tourRef.current.isActive()) {
          const stepRes = tourRef.current.sample(
            wallDtSec,
            tourPosTupleRef.current,
            tourTargetTupleRef.current,
            motionScale,
          );
          camera.position.set(
            tourPosTupleRef.current[0],
            tourPosTupleRef.current[1],
            tourPosTupleRef.current[2],
          );
          controls.target.set(
            tourTargetTupleRef.current[0],
            tourTargetTupleRef.current[1],
            tourTargetTupleRef.current[2],
          );
          if (stepRes.stopChanged) {
            onTourStopChangeRef.current(stepRes.stopIndex, stepRes.stop);
          }
        } else if (shouldLerpRef.current) {
          const speed = prefersReducedMotion ? 16.0 : 8.5;
          dampVector3(camera.position, desiredCamPosRef.current, speed, dt);
          dampVector3(controls.target, desiredTargetRef.current, speed, dt);
          if (
            camera.position.distanceTo(desiredCamPosRef.current) < 0.015 &&
            controls.target.distanceTo(desiredTargetRef.current) < 0.015
          ) {
            camera.position.copy(desiredCamPosRef.current);
            controls.target.copy(desiredTargetRef.current);
            shouldLerpRef.current = false;
          }
        }

        directorRef.current.step(dt, isPlayingRef.current, motionScale);
        handles.updateAnimatedUniforms(
          elapsedSec,
          dt,
          isPlayingRef.current,
          motionScale,
          directorRef.current.getSnapshot(),
        );
        controls.update();
      });

      return () => {
        canvasEl.removeEventListener("wheel", handleWheel);
        canvasEl.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        reducedMotionQuery?.removeEventListener?.("change", handleMotionChange);
        tourRef.current.stop();
        controls.dispose();
        handles.dispose();
        runtime.dispose();
        runtimeRef.current = null;
        sceneHandlesRef.current = null;
        controlsRef.current = null;
      };
    }, []);

    // Sync 4-Stop Guided Cinematic Camera Tour state without setState inside rAF
    useEffect(() => {
      const runtime = runtimeRef.current;
      const controls = controlsRef.current;
      if (!tourActive) {
        tourRef.current.stop();
        return;
      }
      if (!runtime || !controls) return;
      shouldLerpRef.current = false;
      const camPos: Vec3Tuple = [
        runtime.camera.position.x,
        runtime.camera.position.y,
        runtime.camera.position.z,
      ];
      const tgtPos: Vec3Tuple = [controls.target.x, controls.target.y, controls.target.z];
      if (!tourRef.current.isActive() || tourRef.current.getCurrentStopIndex() !== tourStopIndex) {
        tourRef.current.start(camPos, tgtPos, tourStopIndex);
      }
      runtime.requestImmediateRender();
    }, [tourActive, tourStopIndex]);

    // Sync external React choreography phase cleanly to director without setState in rAF
    useEffect(() => {
      directorRef.current.setPhase(activityPhase, false);
      // Warm-step discrete phase switch so SwiftShader captures decisive new actor pose immediately
      const handles = sceneHandlesRef.current;
      if (handles) {
        for (let i = 0; i < 14; i++) {
          directorRef.current.step(0.05, true, 1.0);
        }
        handles.updateAnimatedUniforms(
          directorRef.current.getSnapshot().totalTimeSec,
          0.032,
          false,
          1.0,
          directorRef.current.getSnapshot(),
        );
      }
      runtimeRef.current?.requestImmediateRender();
    }, [activityPhase, autoCycle]);

    // Glide camera smoothly on camera preset change (yields cleanly while Guided Tour is active)
    useEffect(() => {
      if (tourActive) return;
      const cfg = DI_CAMERA_PRESETS[cameraPreset];
      desiredCamPosRef.current.set(...cfg.pos);
      desiredTargetRef.current.set(...cfg.target);
      shouldLerpRef.current = true;
      runtimeRef.current?.requestImmediateRender();
    }, [cameraPreset, cameraResetSignal, tourActive]);

    // Sync discrete grading / wipe / lighting / layer state to GPU uniforms & instanced buffers
    useEffect(() => {
      const handles = sceneHandlesRef.current;
      const runtime = runtimeRef.current;
      if (!handles || !runtime) return;

      handles.syncGradeState(
        pipeline,
        wipeX,
        halation,
        filmGrain,
        selectedPatchIdx,
        lightingMode,
        layers,
        runtime.renderer,
      );
      runtime.invalidateShadows();
      runtime.requestImmediateRender();

      // Rule 7: Refresh 3D callout subtitle dynamically on every discrete state mutation
      if (calloutRef.current) {
        const patch = pipeline.patches[selectedPatchIdx] ?? pipeline.patches[0];
        calloutRef.current.textContent = `#${String(patch.index).padStart(2, "0")} ${patch.name} · dE00 ${patch.deltaE2000.toFixed(2)} · Wipe ${Math.round(wipeX * 100)}%`;
      }
    }, [pipeline, wipeX, halation, filmGrain, selectedPatchIdx, lightingMode, layers, calloutRef]);

    if (webglUnavailable) {
      return (
        <div className="webgl-fallback-box">
          <p>{t.fallbackViewportNote}</p>
        </div>
      );
    }

    const activePhaseSpec = getCinemaPhaseSpec(activityPhase);
    const activeTourStop =
      CINEMA_GUIDED_TOUR_STOPS[tourStopIndex] ?? CINEMA_GUIDED_TOUR_STOPS[0];

    return (
      <div className="di-stage-shell">
        <div ref={containerRef} className="di-canvas-mount" />

        {/* Subtle Split-Wipe & Spatial Stage Labels (Zero blur per Rule 11) */}
        <div className="stage-hud-top-left" aria-live="polite">
          <span className="stage-chip chip-log">ACEScct RAW</span>
          <span className="stage-chip chip-aces">ACES 2.0 GRADED</span>
          <span className="stage-chip chip-phase" data-testid="stage-phase-pill">
            <i className="swatch-dot" style={{ backgroundColor: activePhaseSpec.accentHex }} />
            {lang === "en" ? activePhaseSpec.labelEn : activePhaseSpec.labelVi}
          </span>
          {tourActive && (
            <span className="stage-chip chip-tour" data-testid="stage-tour-pill">
              <i className="swatch-dot" style={{ backgroundColor: "#38bdf8" }} />
              {t.tourActivePrefix} {activeTourStop.code}/04 ·{" "}
              {lang === "en" ? activeTourStop.shortLabelEn : activeTourStop.shortLabelVi}
            </span>
          )}
          <div ref={calloutRef} className="stage-chip chip-callout" data-testid="stage-callout">
            #02 Light Skin · dE00 0.00 · Wipe {Math.round(wipeX * 100)}%
          </div>
        </div>

        <div className="stage-hud-bottom">
          <div className="stage-gamut-legend">
            <span className="stage-pill">
              <i className="swatch-dot" style={{ backgroundColor: SPACE_SPECS.ACEScg.hexColor }} />
              ACEScg AP1
            </span>
            <span className="stage-pill">
              <i className="swatch-dot" style={{ backgroundColor: SPACE_SPECS.Rec2020.hexColor }} />
              Rec.2020
            </span>
            <span className="stage-pill">
              <i className="swatch-dot" style={{ backgroundColor: SPACE_SPECS.DisplayP3.hexColor }} />
              Display P3
            </span>
            <span className="stage-pill">
              <i className="swatch-dot" style={{ backgroundColor: SPACE_SPECS.sRGB.hexColor }} />
              sRGB
            </span>
          </div>
          <span className="stage-hint">{t.viewportHint}</span>
        </div>
      </div>
    );
  },
);

DiTheaterViewport.displayName = "DiTheaterViewport";

export default DiTheaterViewport;
