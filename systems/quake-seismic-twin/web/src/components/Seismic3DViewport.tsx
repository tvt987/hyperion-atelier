import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  StudioStageRuntime,
  type ProjectedCalloutPin,
  type SeismicOverlayMode,
  type TvtStageMetrics,
} from '../graphics';
import {
  DIURNAL_PRESET_HOURS,
  SEISMIC_CAMERA_PRESETS,
  SeismicBasin3DEngine,
  type DiurnalPresetId,
  type SeismicCameraPreset,
  type SeismicProbeMode,
} from '../engine/seismicBasin3dEngine';
import {
  SEISMIC_ACTIVITY_PHASES,
  SeismicActivityDirector,
  getRecommendedClockForPhase,
  type SeismicActivityPhaseId,
} from '../engine/seismicActivityDirector';
import { SeismicAudioFoley } from '../engine/seismicAudioFoley';
import {
  SEISMIC_GUIDED_TOUR_STOPS,
  SeismicGuidedTourController,
  type SeismicTourStopId,
} from '../engine/seismicGuidedTour';
import type {
  BuildingIsolationResult,
  EarlyWarningResult,
  RuptureResult,
  SeismicScenarioInput,
} from '../engine/seismicPhysics';
import type { DrawerPanelId, Translations } from '../i18n/translations';

export interface Seismic3DViewportProps {
  input: SeismicScenarioInput;
  rupture: RuptureResult;
  eew: EarlyWarningResult;
  isolation: BuildingIsolationResult;
  overlayMode: SeismicOverlayMode;
  probeMode: SeismicProbeMode;
  cameraPreset: SeismicCameraPreset;
  diurnalPreset: DiurnalPresetId;
  ruptureClockS: number;
  liveClockRef: React.MutableRefObject<number>;
  dockClockRef: React.RefObject<HTMLSpanElement | null>;
  dockScrubberRef: React.RefObject<HTMLInputElement | null>;
  paused: boolean;
  docsOpen?: boolean;
  resetCameraToken: number;
  activeDrawer: DrawerPanelId | null;
  onCrustInject: (patch: Partial<SeismicScenarioInput>, restartWave?: boolean) => void;
  onOpenDrawer: (panel: DrawerPanelId) => void;
  onDirectorPhaseClock: (nextClockS: number) => void;
  t: Translations;
}

export const Seismic3DViewport: React.FC<Seismic3DViewportProps> = React.memo(({
  input,
  rupture,
  eew,
  isolation,
  overlayMode,
  probeMode,
  cameraPreset,
  diurnalPreset,
  ruptureClockS,
  liveClockRef,
  dockClockRef,
  dockScrubberRef,
  paused,
  docsOpen = false,
  resetCameraToken,
  activeDrawer,
  onCrustInject,
  onOpenDrawer,
  onDirectorPhaseClock,
  t,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const metricsTextRef = useRef<HTMLSpanElement | null>(null);
  const clockTextRef = useRef<HTMLSpanElement | null>(null);
  const phasePillRef = useRef<HTMLDivElement | null>(null);
  const phaseLabelRef = useRef<HTMLSpanElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [calloutPins, setCalloutPins] = useState<ProjectedCalloutPin[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activityPhase, setActivityPhase] = useState<SeismicActivityPhaseId>('transit');
  const [autoCycle, setAutoCycle] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [tourStopIndex, setTourStopIndex] = useState(0);
  const [tourStopId, setTourStopId] = useState<SeismicTourStopId>('eew_station');
  const [soundEnabled, setSoundEnabled] = useState(false);

  const engineRef = useRef<SeismicBasin3DEngine | null>(null);
  const runtimeRef = useRef<StudioStageRuntime | null>(null);
  const directorRef = useRef<SeismicActivityDirector>(new SeismicActivityDirector('transit', false));
  const tourRef = useRef<SeismicGuidedTourController>(new SeismicGuidedTourController());
  const audioRef = useRef<SeismicAudioFoley | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const camTargetPosRef = useRef(new THREE.Vector3().fromArray(SEISMIC_CAMERA_PRESETS.basin.pos));
  const camTargetLookRef = useRef(new THREE.Vector3().fromArray(SEISMIC_CAMERA_PRESETS.basin.target));
  const tourOutPosRef = useRef(new THREE.Vector3());
  const tourOutTargetRef = useRef(new THREE.Vector3());
  const lastTourWallMsRef = useRef(0);
  const camAnimatingRef = useRef(false);
  const didMountCamPresetRef = useRef(false);
  const lastShadowKeyRef = useRef('');

  const pausedRef = useRef(paused);
  const docsOpenRef = useRef(docsOpen);
  const probeModeRef = useRef(probeMode);
  const hoveredIdRef = useRef(hoveredId);
  const selectedIdRef = useRef(selectedId);
  const eewRef = useRef(eew);
  const rupturePgaRef = useRef(rupture.pgaG);
  const tViewportRef = useRef(t.viewport);
  const onCrustInjectRef = useRef(onCrustInject);
  const onOpenDrawerRef = useRef(onOpenDrawer);
  const onDirectorPhaseClockRef = useRef(onDirectorPhaseClock);

  pausedRef.current = paused;
  docsOpenRef.current = docsOpen;
  probeModeRef.current = probeMode;
  hoveredIdRef.current = hoveredId;
  selectedIdRef.current = selectedId;
  eewRef.current = eew;
  rupturePgaRef.current = rupture.pgaG;
  tViewportRef.current = t.viewport;
  onCrustInjectRef.current = onCrustInject;
  onOpenDrawerRef.current = onOpenDrawer;
  onDirectorPhaseClockRef.current = onDirectorPhaseClock;

  const syncPhaseAndClock = useCallback((phase: SeismicActivityPhaseId, triggerCue = true) => {
    const director = directorRef.current;
    director.setPhase(phase, true);
    setActivityPhase(phase);
    setAutoCycle(false);
    const nextClock = getRecommendedClockForPhase(
      phase,
      eewRef.current.pArrivalS,
      eewRef.current.sArrivalS,
    );
    liveClockRef.current = nextClock;
    engineRef.current?.setRuptureClock(nextClock);
    onDirectorPhaseClockRef.current(nextClock);
    if (triggerCue) {
      audioRef.current?.triggerPhaseCue(phase);
    }
    runtimeRef.current?.requestImmediateFrame();
  }, [liveClockRef]);

  const handleSelectPhase = useCallback((phase: SeismicActivityPhaseId) => {
    syncPhaseAndClock(phase, true);
  }, [syncPhaseAndClock]);

  const handleToggleAutoCycle = useCallback(() => {
    const next = directorRef.current.toggleAutoCycle();
    setAutoCycle(next);
    if (next && tourRef.current.isActive()) {
      tourRef.current.stop();
      setTourActive(false);
    }
    runtimeRef.current?.requestImmediateFrame();
  }, []);

  const handleToggleTour = useCallback(() => {
    const tour = tourRef.current;
    if (tour.isActive()) {
      tour.stop();
      setTourActive(false);
      runtimeRef.current?.requestImmediateFrame();
      return;
    }
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const startPos = camera
      ? camera.position
      : camTargetPosRef.current;
    const startTarget = controls
      ? controls.target
      : camTargetLookRef.current;
    camAnimatingRef.current = false;
    const stop = tour.start(startPos, startTarget, 0);
    lastTourWallMsRef.current = performance.now();
    setTourActive(true);
    setTourStopIndex(stop.index);
    setTourStopId(stop.id);
    syncPhaseAndClock(stop.phase, true);
  }, [syncPhaseAndClock]);

  const handleNextTourStop = useCallback(() => {
    const tour = tourRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const startPos = camera ? camera.position : camTargetPosRef.current;
    const startTarget = controls ? controls.target : camTargetLookRef.current;
    camAnimatingRef.current = false;
    const stop = tour.nextStop(startPos, startTarget);
    lastTourWallMsRef.current = performance.now();
    setTourActive(true);
    setTourStopIndex(stop.index);
    setTourStopId(stop.id);
    syncPhaseAndClock(stop.phase, true);
  }, [syncPhaseAndClock]);

  const handleToggleSound = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = audio.toggle(directorRef.current.phase);
    setSoundEnabled(next);
  }, []);

  const reprojectCallouts = useCallback(() => {
    const engine = engineRef.current;
    const camera = cameraRef.current;
    const container = mountRef.current;
    if (!engine || !camera || !container) return;
    if (hoveredIdRef.current === null && selectedIdRef.current === null) {
      setCalloutPins((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const cw = container.clientWidth || 1000;
    const ch = container.clientHeight || 640;
    setCalloutPins(engine.projectCalloutPins(camera, cw, ch));
  }, []);

  const handleDollyZoom = useCallback((factor: number) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const runtime = runtimeRef.current;
    if (!camera || !controls) return;
    camAnimatingRef.current = false;
    if (tourRef.current.cancelOnUserInput()) {
      setTourActive(false);
    }
    const offset = runtime
      ? runtime.scratch.vec3A.copy(camera.position).sub(controls.target)
      : camera.position.clone().sub(controls.target);
    const nextLen = Math.max(
      controls.minDistance,
      Math.min(controls.maxDistance, offset.length() * factor),
    );
    offset.setLength(nextLen);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  }, []);

  // Auto-silence procedural audio when Docs drawer or simulation pause activates
  useEffect(() => {
    audioRef.current?.setSilenceReason('docs', Boolean(docsOpen));
  }, [docsOpen]);

  useEffect(() => {
    audioRef.current?.setSilenceReason('sim', paused);
  }, [paused]);

  // Trigger silky camera lerp whenever preset or reset token changes (cancels active tour cleanly)
  useEffect(() => {
    if (didMountCamPresetRef.current && tourRef.current.cancelOnUserInput()) {
      setTourActive(false);
    }
    didMountCamPresetRef.current = true;
    const spec = SEISMIC_CAMERA_PRESETS[cameraPreset];
    camTargetPosRef.current.fromArray(spec.pos);
    camTargetLookRef.current.fromArray(spec.target);
    camAnimatingRef.current = true;
  }, [cameraPreset, resetCameraToken]);

  // Discrete scrubber / preset clock jump (zero shadow re-bake!)
  useEffect(() => {
    liveClockRef.current = ruptureClockS;
    engineRef.current?.setRuptureClock(ruptureClockS);
    const label = `${tViewportRef.current.waveClock}${ruptureClockS.toFixed(1)}s`;
    if (clockTextRef.current) clockTextRef.current.textContent = label;
    if (dockClockRef.current) dockClockRef.current.textContent = label;
    if (dockScrubberRef.current) dockScrubberRef.current.value = ruptureClockS.toFixed(1);
  }, [ruptureClockS, liveClockRef, dockClockRef, dockScrubberRef]);

  // Mount persistent WebGL2 stage ONCE (zero unmount across drawer/scenario changes!)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let runtime: StudioStageRuntime;
    let engine: SeismicBasin3DEngine;
    let controls: OrbitControls;

    try {
      const scene = new THREE.Scene();
      const initW = Math.max(container.clientWidth || 1000, 300);
      const initH = Math.max(container.clientHeight || 640, 300);
      const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.4, 700);
      camera.position.fromArray(SEISMIC_CAMERA_PRESETS.basin.pos);
      cameraRef.current = camera;

      let cachedRect = container.getBoundingClientRect();
      runtime = new StudioStageRuntime({
        container,
        scene,
        camera,
        hasRaycast: true,
        preserveDrawingBuffer: false,
        swiftshaderMaxDpr: 0.5,
        swiftshaderMinFrameIntervalMs: 380,
        enablePostBloomOnHighGpu: false,
        onResize: (w, h) => {
          const r = container.getBoundingClientRect();
          cachedRect = { ...r, left: r.left, top: r.top, width: w, height: h } as DOMRect;
        },
        onTelemetry: (m: TvtStageMetrics) => {
          const el = metricsTextRef.current;
          if (!el) return;
          const tier = m.renderTier === 'high-gpu' ? 'GPU' : 'SW';
          if (m.paused) {
            el.textContent = `PAUSED | 0ms | ${tier}`;
            return;
          }
          const fps = Math.min(60, Math.round(m.fpsRolling));
          const cpu = m.cpuFrameMs !== undefined ? m.cpuFrameMs.toFixed(1) : '1.4';
          el.textContent = `${fps} FPS | ${cpu}ms | ${tier}`;
        },
      });

      engine = new SeismicBasin3DEngine(
        runtime.renderer,
        runtime.registry,
        runtime.renderTier === 'balanced-swiftshader',
      );

      // Attach built scene graph onto runtime.scene
      runtime.scene.fog = engine.scene.fog;
      while (engine.scene.children.length > 0) {
        runtime.scene.add(engine.scene.children[0]);
      }
      runtime.scene.environment = engine.scene.environment;
      runtime.scene.environmentIntensity = engine.scene.environmentIntensity;
      // Point engine.scene alias so SkyDiurnalPMREM updates target the live runtime.scene
      Object.defineProperty(engine, 'scene', { value: runtime.scene, writable: false });
      engine.applyAtmosphere(DIURNAL_PRESET_HOURS.coastal);

      controls = new OrbitControls(camera, runtime.renderer.domElement);
      controlsRef.current = controls;
      controls.target.fromArray(SEISMIC_CAMERA_PRESETS.basin.target);
      controls.enableDamping = true;
      controls.dampingFactor = 0.065;
      // Rule 12 (Anti-Scroll-Trap): Disable bare-wheel zoom hijacking so mouse wheel
      // scrolls the page natively; zoom 3D camera only on Ctrl/Meta/Alt+Wheel or +/- buttons.
      controls.enableZoom = false;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.minDistance = 6.2;
      controls.maxDistance = 115;
      controls.update();

      const audioFoley = new SeismicAudioFoley({ autoAttachLifecycle: true });
      audioFoley.setSilenceReason('docs', docsOpenRef.current);
      audioFoley.setSilenceReason('sim', pausedRef.current);
      audioRef.current = audioFoley;

      let lastOrbitPinMs = 0;
      let isOrbitDragging = false;
      const stopCamAnim = () => {
        camAnimatingRef.current = false;
        if (tourRef.current.cancelOnUserInput()) {
          setTourActive(false);
        }
        isOrbitDragging = true;
      };
      const endOrbitDrag = () => {
        isOrbitDragging = false;
      };
      const onOrbitChange = () => {
        if (hoveredIdRef.current === null && selectedIdRef.current === null) return;
        const now = performance.now();
        if (now - lastOrbitPinMs < 180) return;
        lastOrbitPinMs = now;
        const size = runtime.getContainerSize();
        setCalloutPins(engine.projectCalloutPins(camera, size.width || 1000, size.height || 640));
      };
      controls.addEventListener('start', stopCamAnim);
      controls.addEventListener('end', endOrbitDrag);
      controls.addEventListener('change', onOrbitChange);

      // Direct 3D raycast hover & click-crust fault/epicenter/tower injection
      const domEl = runtime.renderer.domElement;
      let downX = 0;
      let downY = 0;
      let lastHoverCheckMs = 0;

      const onPointerDown = (ev: PointerEvent) => {
        cachedRect = domEl.getBoundingClientRect();
        downX = ev.clientX;
        downY = ev.clientY;
      };

      const onPointerMove = (ev: PointerEvent) => {
        if (isOrbitDragging) return;
        const now = performance.now();
        if (now - lastHoverCheckMs < 50) return;
        lastHoverCheckMs = now;
        const rect = cachedRect;
        if (rect.width <= 0 || rect.height <= 0) return;
        const ndcX = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        const pick = engine.pickSceneAtNdc(ndcX, ndcY, camera, runtime.scratch, false);
        const nextHover =
          pick.kind === 'tower-fixed'
            ? 'tower-fixed'
            : pick.kind === 'tower-lrb'
              ? 'tower-lrb'
              : pick.kind === 'fault'
                ? 'epicenter'
                : null;
        if (nextHover !== hoveredIdRef.current) {
          setHoveredId(nextHover);
        }
      };

      const onPointerUp = (ev: PointerEvent) => {
        if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 6) return;
        const rect = domEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const ndcX = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        const pick = engine.pickSceneAtNdc(ndcX, ndcY, camera, runtime.scratch);

        if (pick.kind === 'tower-fixed') {
          setSelectedId('tower-fixed');
          if (probeModeRef.current === 'inspect') onOpenDrawerRef.current('lrb');
          return;
        }
        if (pick.kind === 'tower-lrb') {
          setSelectedId('tower-lrb');
          if (probeModeRef.current === 'inspect') onOpenDrawerRef.current('lrb');
          return;
        }
        if (pick.kind === 'fault' && pick.focalDepthKm !== undefined) {
          setSelectedId('epicenter');
          onCrustInjectRef.current(
            {
              focalDepthKm: pick.focalDepthKm,
              ...(pick.epicentralDistanceKm !== undefined
                ? { epicentralDistanceKm: pick.epicentralDistanceKm }
                : {}),
            },
            true,
          );
          return;
        }
        if (pick.kind === 'crust' && pick.epicentralDistanceKm !== undefined) {
          setSelectedId('epicenter');
          if (probeModeRef.current === 'station' && pick.vs30Ms !== undefined) {
            onCrustInjectRef.current(
              { epicentralDistanceKm: pick.epicentralDistanceKm, vs30Ms: pick.vs30Ms },
              false,
            );
          } else {
            onCrustInjectRef.current(
              {
                epicentralDistanceKm: pick.epicentralDistanceKm,
                ...(pick.vs30Ms !== undefined ? { vs30Ms: pick.vs30Ms } : {}),
              },
              true,
            );
          }
        }
      };

      // Rule 12: Modifier-only wheel zoom (bare wheel bubbles natively to page scroll!)
      const onCanvasWheel = (ev: WheelEvent) => {
        if (!(ev.ctrlKey || ev.metaKey || ev.altKey)) return;
        ev.preventDefault();
        camAnimatingRef.current = false;
        if (tourRef.current.cancelOnUserInput()) {
          setTourActive(false);
        }
        const zoomFactor = ev.deltaY > 0 ? 1.09 : 0.92;
        const offset = runtime.scratch.vec3A.copy(camera.position).sub(controls.target);
        const nextLen = Math.max(
          controls.minDistance,
          Math.min(controls.maxDistance, offset.length() * zoomFactor),
        );
        offset.setLength(nextLen);
        camera.position.copy(controls.target).add(offset);
        controls.update();
      };

      domEl.addEventListener('pointerdown', onPointerDown);
      domEl.addEventListener('pointermove', onPointerMove);
      domEl.addEventListener('pointerup', onPointerUp);
      domEl.addEventListener('wheel', onCanvasWheel, { passive: false });

      engineRef.current = engine;
      runtimeRef.current = runtime;

      let lastPhaseCode = -1;
      const motionScale = prefersReducedMotion ? 0.25 : 1.0;

      // Rule 9: ZERO continuous React setState calls inside requestAnimationFrame!
      // All live clock, scrubber, and phase-badge readouts mutate direct DOM refs cleanly.
      runtime.start((rawDt, elapsedSec) => {
        const dt = Math.min(rawDt, 0.05);

        if (!pausedRef.current) {
          let nextClock = liveClockRef.current + dt * 1.15 * motionScale;
          if (nextClock > 45) nextClock = 0;
          liveClockRef.current = nextClock;

          const clockLabel = `${tViewportRef.current.waveClock}${nextClock.toFixed(1)}s`;
          if (clockTextRef.current) clockTextRef.current.textContent = clockLabel;
          if (dockClockRef.current) dockClockRef.current.textContent = clockLabel;
          if (dockScrubberRef.current) dockScrubberRef.current.value = nextClock.toFixed(1);

          const curEew = eewRef.current;
          const phaseCode =
            nextClock >= curEew.sArrivalS ? 2 : nextClock >= curEew.pArrivalS ? 1 : 0;
          if (phaseCode !== lastPhaseCode) {
            lastPhaseCode = phaseCode;
            if (phasePillRef.current) {
              phasePillRef.current.className =
                phaseCode === 2
                  ? 'obs-frosted-pill status-s'
                  : phaseCode === 1
                    ? 'obs-frosted-pill status-p'
                    : 'obs-frosted-pill status-waiting';
            }
            if (phaseLabelRef.current) {
              phaseLabelRef.current.textContent =
                phaseCode === 2
                  ? tViewportRef.current.stationStatusS
                  : phaseCode === 1
                    ? tViewportRef.current.stationStatusP
                    : tViewportRef.current.stationStatusWaiting;
            }
          }
        }

        if (tourRef.current.isActive()) {
          const nowWallMs = performance.now();
          const wallDt =
            lastTourWallMsRef.current > 0
              ? Math.max(0, (nowWallMs - lastTourWallMsRef.current) * 0.001)
              : dt;
          lastTourWallMsRef.current = nowWallMs;

          const tourStep = tourRef.current.step(
            wallDt,
            tourOutPosRef.current,
            tourOutTargetRef.current,
            prefersReducedMotion,
          );
          camera.position.copy(tourOutPosRef.current);
          controls.target.copy(tourOutTargetRef.current);

          if (tourStep.stopChangedThisStep) {
            setTourStopIndex(tourStep.stopIndex);
            setTourStopId(tourStep.stop.id);
            if (directorRef.current.phase !== tourStep.stop.phase) {
              directorRef.current.setPhase(tourStep.stop.phase, true);
              const stopClock = getRecommendedClockForPhase(
                tourStep.stop.phase,
                eewRef.current.pArrivalS,
                eewRef.current.sArrivalS,
              );
              liveClockRef.current = stopClock;
              setActivityPhase(tourStep.stop.phase);
              onDirectorPhaseClockRef.current(stopClock);
              audioFoley.triggerPhaseCue(tourStep.stop.phase);
            }
          }
        } else if (camAnimatingRef.current) {
          const alpha = 1 - Math.exp(-6.5 * dt);
          camera.position.lerp(camTargetPosRef.current, alpha);
          controls.target.lerp(camTargetLookRef.current, alpha);
          if (
            camera.position.distanceTo(camTargetPosRef.current) < 0.08 &&
            controls.target.distanceTo(camTargetLookRef.current) < 0.08
          ) {
            camAnimatingRef.current = false;
          }
        }

        const directorSnapshot = pausedRef.current
          ? directorRef.current.getSnapshot()
          : directorRef.current.step(dt, prefersReducedMotion);

        if (directorSnapshot.phaseChangedThisStep) {
          const autoClock = getRecommendedClockForPhase(
            directorSnapshot.phase,
            eewRef.current.pArrivalS,
            eewRef.current.sArrivalS,
          );
          liveClockRef.current = autoClock;
          setActivityPhase(directorSnapshot.phase);
          onDirectorPhaseClockRef.current(autoClock);
          audioFoley.triggerPhaseCue(directorSnapshot.phase);
        }

        audioFoley.update({
          phase: directorSnapshot.phase,
          pgaG: rupturePgaRef.current,
          ruptureClockS: liveClockRef.current,
          pArrivalS: eewRef.current.pArrivalS,
          sArrivalS: eewRef.current.sArrivalS,
          shinkansenSpeedKmh: directorSnapshot.train.shinkansenSpeedKmh,
          brakeIntensity: directorSnapshot.train.brakeIntensity,
          safeStopAchieved: directorSnapshot.train.safeStopAchieved,
          elapsedSec,
        });

        controls.update();
        engine.updateFrame(elapsedSec, liveClockRef.current, directorSnapshot);
      });

      return () => {
        controls.removeEventListener('start', stopCamAnim);
        controls.removeEventListener('end', endOrbitDrag);
        controls.removeEventListener('change', onOrbitChange);
        domEl.removeEventListener('pointerdown', onPointerDown);
        domEl.removeEventListener('pointermove', onPointerMove);
        domEl.removeEventListener('pointerup', onPointerUp);
        domEl.removeEventListener('wheel', onCanvasWheel);
        audioFoley.dispose();
        audioRef.current = null;
        controls.dispose();
        engine.dispose();
        runtime.dispose();
        engineRef.current = null;
        runtimeRef.current = null;
        cameraRef.current = null;
        controlsRef.current = null;
      };
    } catch {
      setWebglFailed(true);
      return undefined;
    }
  }, [liveClockRef, dockClockRef, dockScrubberRef]);

  // Dirty-checked scene sync strictly on discrete state changes (never on rAF clock tick!)
  useEffect(() => {
    const engine = engineRef.current;
    const runtime = runtimeRef.current;
    if (!engine) return;
    engine.syncStateToScene({
      input,
      rupture,
      eew,
      isolation,
      overlayMode,
      timeOfDayHours: DIURNAL_PRESET_HOURS[diurnalPreset],
      elapsedS: liveClockRef.current,
      hoveredTargetId: hoveredId,
      selectedTargetId: selectedId,
    });
    const shadowKey =
      runtime?.renderTier === 'balanced-swiftshader'
        ? diurnalPreset
        : `${diurnalPreset}|${input.stories}`;
    if (shadowKey !== lastShadowKeyRef.current) {
      lastShadowKeyRef.current = shadowKey;
      runtime?.invalidateShadows();
    }
    runtime?.requestImmediateFrame();
    reprojectCallouts();
  }, [
    input,
    rupture,
    eew,
    isolation,
    overlayMode,
    diurnalPreset,
    hoveredId,
    selectedId,
    liveClockRef,
    reprojectCallouts,
  ]);

  const phaseStatus =
    ruptureClockS >= eew.sArrivalS
      ? { cls: 'status-s', label: t.viewport.stationStatusS }
      : ruptureClockS >= eew.pArrivalS
        ? { cls: 'status-p', label: t.viewport.stationStatusP }
        : { cls: 'status-waiting', label: t.viewport.stationStatusWaiting };

  const drawerTabs: readonly DrawerPanelId[] = ['eew', 'lrb', 'compare', 'export'];

  return (
    <section className="obs-stage-viewport" aria-label="3D Stratified Coastal Seismic Basin">
      <div className="obs-canvas-mount" ref={mountRef} />

      {webglFailed && (
        <div className="obs-fallback-box">
          <strong>{t.viewport.fallbackBanner}</strong>
          <span>
            Mw {rupture.momentMagnitude.toFixed(2)} | PGA {rupture.pgaG.toFixed(3)}g | MMI{' '}
            {rupture.mmiRoman} | LRB -{isolation.driftReductionPct.toFixed(1)}%
          </span>
        </div>
      )}

      {/* Top-Left High-Contrast Architectural HUD (>= 7:1 contrast, zero) */}
      <div className="obs-hud-tl">
        <div ref={phasePillRef} className={`obs-frosted-pill ${phaseStatus.cls}`}>
          <span className="obs-status-dot" />
          <span ref={phaseLabelRef}>{phaseStatus.label}</span>
          <span className="obs-hud-sep">|</span>
          <span ref={clockTextRef}>
            {t.viewport.waveClock}
            {ruptureClockS.toFixed(1)}s
          </span>
          <span className="obs-hud-sep">|</span>
          <span data-testid="hud-sky-mood">{t.viewport.skyMoodLabels[diurnalPreset]}</span>
        </div>
        <div className="obs-frosted-pill muted">
          <span ref={metricsTextRef}>60 FPS | 1.8ms | SW</span>
          <span className="obs-hud-sep">|</span>
          <span data-testid="living-world-status" className={`obs-live-tag phase-${activityPhase}`}>
            {t.viewport.livingWorld.statusTags[activityPhase]}
          </span>
          <span className="obs-hud-sep">|</span>
          <span>{t.viewport.probeHint[probeMode]}</span>
        </div>
        {tourActive && (
          <div className="obs-tour-caption" data-testid="guided-tour-caption">
            <span>
              {t.viewport.tour.activeLabel} {tourStopIndex + 1}/{SEISMIC_GUIDED_TOUR_STOPS.length}
            </span>
            <span className="obs-hud-sep">|</span>
            <span>{t.viewport.tour.stops[tourStopId]}</span>
            <button
              type="button"
              data-testid="btn-tour-next"
              className="obs-tour-caption-next"
              onClick={handleNextTourStop}
            >
              {t.viewport.tour.nextStop}
            </button>
          </div>
        )}
      </div>

      {/* Top-Right Quick Deep Workbench Launch Strip */}
      <div className="obs-hud-tr" role="toolbar" aria-label="Analytical Workbenches">
        {drawerTabs.map((panel) => (
          <button
            key={panel}
            type="button"
            data-testid={`hud-drawer-${panel}`}
            className={`obs-hud-drawer-btn ${activeDrawer === panel ? 'active' : ''}`}
            onClick={() => onOpenDrawer(panel)}
          >
            {t.drawerTabs[panel]}
          </button>
        ))}
      </div>

      {/* Hover/Click-Only Precision 3D Callout Pins (Dynamic Subtitles, Zero Label Soup) */}
      {calloutPins.length > 0 && (
        <div className="obs-callout-layer" aria-hidden="true">
          <svg className="obs-callout-svg">
            {calloutPins.map((pin) => (
              <g key={pin.id}>
                <line
                  x1={pin.anchorX}
                  y1={pin.anchorY}
                  x2={pin.cardX + 12}
                  y2={pin.cardY + pin.heightPx}
                  stroke="#38bdf8"
                  strokeWidth="1.5"
                />
                <circle
                  cx={pin.anchorX}
                  cy={pin.anchorY}
                  r="4"
                  fill="#f59e0b"
                  stroke="#0b1628"
                  strokeWidth="1.5"
                />
              </g>
            ))}
          </svg>
          {calloutPins.map((pin) => (
            <div
              key={pin.id}
              className="obs-callout-card"
              style={{ left: pin.cardX, top: pin.cardY, minWidth: pin.widthPx }}
            >
              <div className="obs-callout-head">
                <strong>{pin.title}</strong>
                {pin.badge && <span className="obs-callout-badge">{pin.badge}</span>}
              </div>
              {pin.subtitle && <div className="obs-callout-sub">{pin.subtitle}</div>}
            </div>
          ))}
        </div>
      )}

      {/* Compact 4-Phase Living World Choreography Bar + Auto-Cycle Toggle */}
      <div
        className="obs-director-bar"
        role="toolbar"
        aria-label={t.viewport.livingWorld.ariaLabel}
        data-testid="living-world-director"
      >
        {SEISMIC_ACTIVITY_PHASES.map((phaseId) => {
          const active = activityPhase === phaseId;
          return (
            <button
              key={phaseId}
              type="button"
              data-testid={`phase-${phaseId}`}
              className={`obs-phase-btn phase-${phaseId} ${active ? 'active' : ''}`}
              aria-pressed={active}
              onClick={() => handleSelectPhase(phaseId)}
            >
              <span className="obs-phase-dot" aria-hidden="true" />
              <span>{t.viewport.livingWorld.phases[phaseId]}</span>
            </button>
          );
        })}
        <button
          type="button"
          data-testid="btn-auto-cycle"
          className={`obs-auto-btn ${autoCycle ? 'active' : ''}`}
          aria-pressed={autoCycle}
          onClick={handleToggleAutoCycle}
        >
          {autoCycle ? t.viewport.livingWorld.autoOn : t.viewport.livingWorld.autoOff}
        </button>
        <button
          type="button"
          data-testid="btn-guided-tour"
          className={`obs-tour-btn ${tourActive ? 'active' : ''}`}
          aria-pressed={tourActive}
          onClick={handleToggleTour}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M3 7h4l2-2h6l2 2h4v12H3V7Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="13" r="3.2" stroke="currentColor" strokeWidth="2" />
          </svg>
          <span>
            {tourActive
              ? `${t.viewport.tour.activeLabel} ${tourStopIndex + 1}/${SEISMIC_GUIDED_TOUR_STOPS.length}`
              : t.viewport.tour.start}
          </span>
        </button>
        <button
          type="button"
          data-testid="btn-audio-toggle"
          className={`obs-sound-btn ${soundEnabled ? 'active' : ''}`}
          aria-pressed={soundEnabled}
          title={t.viewport.sound.ariaToggle}
          onClick={handleToggleSound}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4 9v6h4l5 4V5L8 9H4Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {soundEnabled ? (
              <path
                d="M16.5 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M17 9l4 6M21 9l-4 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            )}
          </svg>
          <span>{soundEnabled ? t.viewport.sound.on : t.viewport.sound.off}</span>
        </button>
      </div>

      {/* Bottom-Left Wavefront & Dual-Tower Legend */}
      <div className="obs-hud-bl">
        <div className="obs-frosted-legend">
          <span className="obs-swatch">
            <span className="obs-swatch-dot" style={{ background: '#6366f1' }} />
            {t.viewport.pWaveShort} ({eew.pArrivalS.toFixed(1)}s)
          </span>
          <span className="obs-swatch">
            <span className="obs-swatch-dot" style={{ background: '#f43f5e' }} />
            {t.viewport.sWaveShort} ({eew.sArrivalS.toFixed(1)}s)
          </span>
          <span className="obs-swatch">
            <span className="obs-swatch-dot" style={{ background: '#e11d48' }} />
            {t.viewport.fixedTower} ({isolation.fixedPeakDriftPct.toFixed(2)}%)
          </span>
          <span className="obs-swatch">
            <span className="obs-swatch-dot" style={{ background: '#10b981' }} />
            {t.viewport.isolatedTower} (-{isolation.driftReductionPct.toFixed(0)}%)
          </span>
        </div>
      </div>

      {/* Bottom-Right Rule 12 Non-Hijacking Zoom Controls (+ / - & Ctrl+Scroll hint) */}
      <div className="obs-hud-br" role="group" aria-label="3D Camera Zoom">
        <button
          type="button"
          data-testid="btn-zoom-in"
          className="obs-hud-zoom-btn"
          onClick={() => handleDollyZoom(0.84)}
          title="Zoom In (Ctrl + Scroll)"
          aria-label="Zoom In"
        >
          +
        </button>
        <button
          type="button"
          data-testid="btn-zoom-out"
          className="obs-hud-zoom-btn"
          onClick={() => handleDollyZoom(1.18)}
          title="Zoom Out (Ctrl + Scroll)"
          aria-label="Zoom Out"
        >
          -
        </button>
      </div>
    </section>
  );
});

export default Seismic3DViewport;
