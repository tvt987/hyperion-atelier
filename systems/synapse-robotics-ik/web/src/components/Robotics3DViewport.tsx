import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  HoverCalloutManager,
  MeasurementRulerTool,
  StudioStageRuntime,
  type CalloutAnchor,
  type ProjectedCalloutPin,
  type ProjectedMeasurement,
} from '../graphics';
import {
  CleanroomWorkcellScene,
  getCameraPose,
  robToThree,
  threeToRob,
  type CameraPreset,
  type CleanroomLightingMode,
  type InteractiveHitTarget,
} from '../graphics/cleanroomWorkcellEngine';
import {
  COBOT_JOINTS,
  MAX_WINDING_TEMP_C,
  SELECTABLE_WAYPOINTS,
  clamp,
  type JointDynamicsEntry,
  type JointDynamicsResult,
  type PlanTrajectoryResult,
  type RoboticsScenarioInput,
  type SelectableWaypoint,
  type SolveIKResult,
  type Vec3,
  type WaypointId,
} from '../engine/roboticsEngine';
import {
  ROBOTICS_ACTIVITY_PHASES,
  createInitialActivityState,
  selectActivityPhaseInPlace,
  stepRoboticsActivityInPlace,
  type RoboticsActivityPhaseId,
} from '../engines/roboticsActivityDirector';
import {
  ROBOTICS_GUIDED_TOUR_STOPS,
  cancelGuidedTourInPlace,
  createInitialGuidedTourState,
  startGuidedTourInPlace,
  stepGuidedTourInPlace,
  type GuidedTourStopSpec,
} from '../engines/roboticsGuidedTour';
import { RoboticsAudioFoley } from '../engines/roboticsAudioFoley';
import type { Translations } from '../i18n/translations';

export type ViewportInteractionTool = 'orbit' | 'drag-target' | 'drag-obstacle' | 'ruler';

export interface Robotics3DViewportProps {
  input: RoboticsScenarioInput;
  ikResult: SolveIKResult;
  ghostIkResult: SolveIKResult | null;
  dynamics: JointDynamicsResult;
  trajectory: PlanTrajectoryResult;
  ghostTrajectory: PlanTrajectoryResult | null;
  lightingMode: CleanroomLightingMode;
  cameraPreset: CameraPreset;
  resetCameraToken: number;
  paused: boolean;
  playbackMode: 'sweep' | 'target';
  scrubProgress: number;
  onScrubProgressChange: (nextPhase: number) => void;
  thermalCutaway: boolean;
  onToggleThermalCutaway: () => void;
  showSolverDiff: boolean;
  onToggleSolverDiff: () => void;
  showEllipsoid: boolean;
  onToggleEllipsoid: () => void;
  showSdfShell: boolean;
  onToggleSdfShell: () => void;
  interactionTool: ViewportInteractionTool;
  onChangeInteractionTool: (tool: ViewportInteractionTool) => void;
  selectedJointIndex: number | null;
  onSelectJoint: (jointIdx: number | null) => void;
  activeWaypointId: WaypointId | null;
  onSelectWaypoint: (wp: SelectableWaypoint) => void;
  onMoveTarget3D: (pos: Vec3) => void;
  onMoveObstacle3D: (pos: Vec3) => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  docsOpen?: boolean;
  t: Translations;
}

const Robotics3DViewport: React.FC<Robotics3DViewportProps> = ({
  input,
  ikResult,
  ghostIkResult,
  dynamics,
  trajectory,
  ghostTrajectory,
  lightingMode,
  cameraPreset,
  resetCameraToken,
  paused,
  playbackMode,
  scrubProgress,
  onScrubProgressChange,
  thermalCutaway,
  onToggleThermalCutaway,
  showSolverDiff,
  onToggleSolverDiff,
  showEllipsoid,
  onToggleEllipsoid,
  showSdfShell,
  onToggleSdfShell,
  interactionTool,
  onChangeInteractionTool,
  selectedJointIndex,
  onSelectJoint,
  activeWaypointId,
  onSelectWaypoint,
  onMoveTarget3D,
  onMoveObstacle3D,
  onSelectCameraPreset,
  docsOpen = false,
  t,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsRef = useRef<HTMLSpanElement | null>(null);
  const hudSweepRef = useRef<HTMLSpanElement | null>(null);

  const [webglFailed, setWebglFailed] = useState(false);
  const [hoveredPin, setHoveredPin] = useState<ProjectedCalloutPin | null>(null);
  const [rulerMeasurements, setRulerMeasurements] = useState<ProjectedMeasurement[]>([]);
  const [activePhaseId, setActivePhaseId] = useState<RoboticsActivityPhaseId>('conveyor_feed');
  const [autoCycle, setAutoCycle] = useState(true);
  const [tourActive, setTourActive] = useState(false);
  const [tourStopIndex, setTourStopIndex] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);

  // Imperative refs so the 60 FPS WebGL stage NEVER tears down on state/slider edits
  const workcellRef = useRef<CleanroomWorkcellScene | null>(null);
  const runtimeRef = useRef<StudioStageRuntime | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const camTargetPosRef = useRef(new THREE.Vector3(1.62, 0.94, 1.54));
  const camTargetLookRef = useRef(new THREE.Vector3(0.30, 0.30, -0.14));
  const camTransitioningRef = useRef(false);
  const activityStateRef = useRef(createInitialActivityState('conveyor_feed', true));
  const syncedPhaseRef = useRef<RoboticsActivityPhaseId>('conveyor_feed');
  const tourStateRef = useRef(createInitialGuidedTourState(true));
  const syncedTourActiveRef = useRef(false);
  const syncedTourStopIdxRef = useRef(0);
  const tourTcpScratchRef = useRef({ x: 0.46, y: 0.42, z: 0.0 });
  const tourTcpVecRef = useRef(new THREE.Vector3(0.46, 0.42, 0.0));
  const audioFoleyRef = useRef<RoboticsAudioFoley | null>(null);
  const prevJointsRef = useRef<[number, number, number, number, number, number]>([0, 0, 0, 0, 0, 0]);
  const prevGripperClosedRef = useRef(false);
  const prevWaferLockedRef = useRef(false);
  const camEffectMountedRef = useRef(false);

  const syncPhaseForTourStop = (stop: GuidedTourStopSpec) => {
    selectActivityPhaseInPlace(activityStateRef.current, stop.linkedPhase, false);
    syncedPhaseRef.current = stop.linkedPhase;
    setActivePhaseId(stop.linkedPhase);
    stepRoboticsActivityInPlace(activityStateRef.current, 0.05, true);
    stepRoboticsActivityInPlace(activityStateRef.current, 0.05, true);
    const workcell = workcellRef.current;
    if (workcell) {
      workcell.applyLivingActivity(
        activityStateRef.current,
        activityStateRef.current.totalElapsedSec,
        stateRef.current.dynamics.maxUtilizationPct
      );
    }
    runtimeRef.current?.invalidateShadows();
    audioFoleyRef.current?.triggerPhaseChime(stop.linkedPhase);
  };

  const handleSelectActivityPhase = (phaseId: RoboticsActivityPhaseId) => {
    selectActivityPhaseInPlace(activityStateRef.current, phaseId, true);
    syncedPhaseRef.current = phaseId;
    setActivePhaseId(phaseId);
    setAutoCycle(false);
    // Warm transition a couple micro-steps & re-bake shadows so phase impact is crisp immediately
    stepRoboticsActivityInPlace(activityStateRef.current, 0.05, true);
    stepRoboticsActivityInPlace(activityStateRef.current, 0.05, true);
    const workcell = workcellRef.current;
    if (workcell) {
      workcell.applyLivingActivity(
        activityStateRef.current,
        activityStateRef.current.totalElapsedSec,
        stateRef.current.dynamics.maxUtilizationPct
      );
    }
    runtimeRef.current?.invalidateShadows();
    audioFoleyRef.current?.triggerPhaseChime(phaseId);
  };

  const handleToggleAutoCycle = () => {
    setAutoCycle((prev) => {
      const next = !prev;
      activityStateRef.current.autoCycle = next;
      return next;
    });
  };

  const startTourAtStop = (stopIdx: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    const workcell = workcellRef.current;
    const curPos = cam ? cam.position : camTargetPosRef.current;
    const curTarget = ctrl ? ctrl.target : camTargetLookRef.current;
    if (workcell) {
      workcell.getTcpWorldPositionThree(tourTcpVecRef.current);
      tourTcpScratchRef.current.x = tourTcpVecRef.current.x;
      tourTcpScratchRef.current.y = tourTcpVecRef.current.y;
      tourTcpScratchRef.current.z = tourTcpVecRef.current.z;
    }
    camTransitioningRef.current = false;
    const stop = startGuidedTourInPlace(
      tourStateRef.current,
      curPos,
      curTarget,
      tourTcpScratchRef.current,
      stopIdx
    );
    syncedTourActiveRef.current = true;
    syncedTourStopIdxRef.current = stop.index;
    setTourActive(true);
    setTourStopIndex(stop.index);
    syncPhaseForTourStop(stop);
  };

  const handleToggleTour = () => {
    if (tourStateRef.current.active) {
      cancelGuidedTourInPlace(tourStateRef.current);
      syncedTourActiveRef.current = false;
      setTourActive(false);
      return;
    }
    startTourAtStop(0);
  };

  const handleJumpTourStop = (stopIdx: number) => {
    startTourAtStop(stopIdx);
  };

  const handleToggleSound = () => {
    const foley = audioFoleyRef.current;
    if (!foley) return;
    const next = foley.toggle();
    setSoundEnabled(next);
    if (next) {
      foley.triggerPhaseChime(activityStateRef.current.phaseId);
    }
  };

  const stateRef = useRef({
    input,
    ikResult,
    ghostIkResult,
    dynamics,
    trajectory,
    ghostTrajectory,
    cameraPreset,
    paused,
    playbackMode,
    scrubProgress,
    thermalCutaway,
    showSolverDiff,
    showEllipsoid,
    showSdfShell,
    interactionTool,
    selectedJointIndex,
    activeWaypointId,
    lightingMode,
  });
  stateRef.current = {
    input,
    ikResult,
    ghostIkResult,
    dynamics,
    trajectory,
    ghostTrajectory,
    cameraPreset,
    paused,
    playbackMode,
    scrubProgress,
    thermalCutaway,
    showSolverDiff,
    showEllipsoid,
    showSdfShell,
    interactionTool,
    selectedJointIndex,
    activeWaypointId,
    lightingMode,
  };

  const callbacksRef = useRef({
    onScrubProgressChange,
    onSelectJoint,
    onSelectWaypoint,
    onMoveTarget3D,
    onMoveObstacle3D,
  });
  callbacksRef.current = {
    onScrubProgressChange,
    onSelectJoint,
    onSelectWaypoint,
    onMoveTarget3D,
    onMoveObstacle3D,
  };

  const reducedMotionRef = useRef(false);
  const sweepPhaseRef = useRef(scrubProgress);
  const dragModeRef = useRef<'none' | 'target' | 'obstacle'>('none');
  const hoveredIdRef = useRef<string | null>(null);

  useEffect(() => {
    sweepPhaseRef.current = scrubProgress;
  }, [scrubProgress]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const listener = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  // Auto-silence procedural Web Audio foley immediately when Docs drawer opens or simulation pauses
  useEffect(() => {
    audioFoleyRef.current?.setExternallyPaused(Boolean(docsOpen) || paused);
  }, [docsOpen, paused]);

  // Smooth exponential camera preset transitions (never hard .set() snaps!)
  useEffect(() => {
    if (camEffectMountedRef.current && cancelGuidedTourInPlace(tourStateRef.current)) {
      syncedTourActiveRef.current = false;
      setTourActive(false);
    }
    camEffectMountedRef.current = true;
    const pose = getCameraPose(cameraPreset, stateRef.current.ikResult.endEffectorPosition);
    camTargetPosRef.current.set(pose.pos[0], pose.pos[1], pose.pos[2]);
    camTargetLookRef.current.set(pose.target[0], pose.target[1], pose.target[2]);
    camTransitioningRef.current = true;
  }, [cameraPreset, resetCameraToken]);

  // Update cleanroom PMREM & light rig instantaneously on lighting toggle (0ms rebuild!)
  useEffect(() => {
    const workcell = workcellRef.current;
    const runtime = runtimeRef.current;
    if (!workcell || !runtime) return;
    workcell.setLightingMode(lightingMode, runtime.renderer);
    runtime.invalidateShadows();
  }, [lightingMode]);

  // Update target beacon & waypoint selection without recreating scene
  useEffect(() => {
    const workcell = workcellRef.current;
    if (!workcell) return;
    workcell.updateTargetAndWaypoints(input.targetPosition, activeWaypointId);
  }, [input.targetPosition, activeWaypointId]);

  // Update obstacle pylon & SDF volumetric dome without recreating scene
  useEffect(() => {
    const workcell = workcellRef.current;
    const runtime = runtimeRef.current;
    if (!workcell) return;
    workcell.updateObstacle(
      input.obstacleCenter,
      input.obstacleRadiusM,
      input.safetyMarginM,
      trajectory.minClearanceM
    );
    runtime?.invalidateShadows();
  }, [input.obstacleCenter, input.obstacleRadiusM, input.safetyMarginM, trajectory.minClearanceM]);

  // Update volumetric trajectory ribbons when trajectory or A/B diff changes
  useEffect(() => {
    const workcell = workcellRef.current;
    if (!workcell) return;
    workcell.updateTrajectoryRibbons(trajectory, ghostTrajectory, showSolverDiff);
  }, [trajectory, ghostTrajectory, showSolverDiff]);

  // Mount persistent StudioStageRuntime ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const initW = container.clientWidth || 916;
    const initH = container.clientHeight || 580;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.replaceChildren(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(38, initW / initH, 0.04, 24);
    cameraRef.current = camera;
    const initialPose = getCameraPose(stateRef.current.cameraPreset ?? 'cell', stateRef.current.ikResult.endEffectorPosition);
    const initCamVec = new THREE.Vector3(initialPose.pos[0], initialPose.pos[1], initialPose.pos[2]);
    const initLookVec = new THREE.Vector3(initialPose.target[0], initialPose.target[1], initialPose.target[2]);
    camera.position.copy(initCamVec);
    camTargetPosRef.current.copy(initCamVec);
    camTargetLookRef.current.copy(initLookVec);

    const isSoftware =
      /swiftshader|llvmpipe|softpipe/i.test(String(renderer.getContext().getParameter(renderer.getContext().RENDERER) ?? ''));
    const workcell = new CleanroomWorkcellScene(renderer, isSoftware ? 512 : 1024);
    workcellRef.current = workcell;

    const audioFoley = new RoboticsAudioFoley();
    audioFoley.setExternallyPaused(Boolean(docsOpen) || stateRef.current.paused);
    audioFoleyRef.current = audioFoley;

    const runtime = new StudioStageRuntime({
      container,
      scene: workcell.scene,
      camera,
      renderer,
      hasRaycast: true,
      enablePostBloomOnHighGpu: true,
      bloomOptions: { strength: 0.22, radius: 0.4, threshold: 1.08, resolutionScale: 0.5 },
    });
    runtimeRef.current = runtime;

    // Initial scene hydration
    workcell.setLightingMode(stateRef.current.lightingMode, renderer);
    workcell.updateTargetAndWaypoints(stateRef.current.input.targetPosition, stateRef.current.activeWaypointId);
    workcell.updateObstacle(
      stateRef.current.input.obstacleCenter,
      stateRef.current.input.obstacleRadiusM,
      stateRef.current.input.safetyMarginM,
      stateRef.current.trajectory.minClearanceM
    );
    workcell.updateTrajectoryRibbons(
      stateRef.current.trajectory,
      stateRef.current.ghostTrajectory,
      stateRef.current.showSolverDiff
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.42;
    controls.maxDistance = 3.5;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.target.copy(initLookVec);
    controls.update();
    controlsRef.current = controls;

    const handleControlStart = () => {
      camTransitioningRef.current = false;
      if (cancelGuidedTourInPlace(tourStateRef.current)) {
        syncedTourActiveRef.current = false;
        setTourActive(false);
      }
    };
    controls.addEventListener('start', handleControlStart);

    // Spatial Callouts + CAD Measurement Ruler
    const calloutMgr = new HoverCalloutManager();
    const rulerTool = new MeasurementRulerTool();

    // Direct 3D Raycaster Picking & Drag Plane (Target / Obstacle / Joints / Waypoints)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.38);
    const dragHitPoint = new THREE.Vector3();
    const scratchProj = new THREE.Vector3();
    const scratchObs = new THREE.Vector3();
    const dragPlaneNormal = new THREE.Vector3(0, 1, 0);
    let pointerDownClient = { x: 0, y: 0 };

    const setPointerNdc = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownClient = { x: ev.clientX, y: ev.clientY };
      setPointerNdc(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const tool = stateRef.current.interactionTool;

      if (tool === 'drag-target' || tool === 'drag-obstacle') {
        const yPlane =
          tool === 'drag-obstacle'
            ? stateRef.current.input.obstacleCenter[2]
            : stateRef.current.input.targetPosition[2];
        dragPlane.set(dragPlaneNormal, -yPlane);
        if (raycaster.ray.intersectPlane(dragPlane, dragHitPoint)) {
          const rob = threeToRob(dragHitPoint);
          if (tool === 'drag-obstacle') {
            dragModeRef.current = 'obstacle';
            controls.enabled = false;
            callbacksRef.current.onMoveObstacle3D([
              clamp(rob[0], 0.20, 0.70),
              clamp(rob[1], -0.34, 0.34),
              stateRef.current.input.obstacleCenter[2],
            ]);
          } else {
            dragModeRef.current = 'target';
            controls.enabled = false;
            callbacksRef.current.onMoveTarget3D([
              clamp(rob[0], 0.20, 0.78),
              clamp(rob[1], -0.48, 0.48),
              stateRef.current.input.targetPosition[2],
            ]);
          }
          return;
        }
      }

      const hits = raycaster.intersectObjects(workcell.raycastTargets, false);
      if (hits.length > 0) {
        const ht = hits[0].object.userData?.hitTarget as InteractiveHitTarget | undefined;
        if (ht?.kind === 'target') {
          dragModeRef.current = 'target';
          dragPlane.set(dragPlaneNormal, -stateRef.current.input.targetPosition[2]);
          controls.enabled = false;
        } else if (ht?.kind === 'obstacle') {
          dragModeRef.current = 'obstacle';
          dragPlane.set(dragPlaneNormal, -stateRef.current.input.obstacleCenter[2]);
          controls.enabled = false;
        }
      }
    };

    const handlePointerMove = (ev: PointerEvent) => {
      setPointerNdc(ev);
      raycaster.setFromCamera(pointerNdc, camera);

      if (dragModeRef.current !== 'none') {
        if (raycaster.ray.intersectPlane(dragPlane, dragHitPoint)) {
          const rob = threeToRob(dragHitPoint);
          if (dragModeRef.current === 'target') {
            callbacksRef.current.onMoveTarget3D([
              clamp(rob[0], 0.20, 0.78),
              clamp(rob[1], -0.48, 0.48),
              stateRef.current.input.targetPosition[2],
            ]);
          } else if (dragModeRef.current === 'obstacle') {
            callbacksRef.current.onMoveObstacle3D([
              clamp(rob[0], 0.20, 0.70),
              clamp(rob[1], -0.34, 0.34),
              stateRef.current.input.obstacleCenter[2],
            ]);
          }
        }
        return;
      }

      const hits = raycaster.intersectObjects(workcell.raycastTargets, false);
      if (hits.length > 0) {
        const ht = hits[0].object.userData?.hitTarget as InteractiveHitTarget | undefined;
        hoveredIdRef.current = ht?.id ?? null;
        renderer.domElement.style.cursor =
          ht?.kind === 'target' || ht?.kind === 'obstacle' ? 'grab' : 'pointer';
      } else {
        hoveredIdRef.current = null;
        renderer.domElement.style.cursor =
          stateRef.current.interactionTool === 'orbit' ? 'default' : 'crosshair';
      }
    };

    const handlePointerUp = (ev: PointerEvent) => {
      if (dragModeRef.current !== 'none') {
        dragModeRef.current = 'none';
        controls.enabled = true;
        runtime.invalidateShadows();
        return;
      }
      const moveDist = Math.hypot(ev.clientX - pointerDownClient.x, ev.clientY - pointerDownClient.y);
      if (moveDist > 6) return;

      setPointerNdc(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(workcell.raycastTargets, false);
      if (hits.length > 0) {
        const ht = hits[0].object.userData?.hitTarget as InteractiveHitTarget | undefined;
        if (ht?.kind === 'waypoint' && ht.waypoint) {
          callbacksRef.current.onSelectWaypoint(ht.waypoint);
        } else if (ht?.kind === 'joint' && typeof ht.jointIndex === 'number') {
          callbacksRef.current.onSelectJoint(ht.jointIndex);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Wave 9 visibilitychange + IntersectionObserver + 500ms throttled FPS telemetry
    let isTabHidden = document.hidden;
    let isInView = true;
    let fpsSampleStart = performance.now();
    let fpsFrameCount = 0;
    let frameWorkAccumMs = 0;
    let lastOverlaySyncMs = 0;
    let lastPoseSig = '';
    const interpQ: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
    const ghostQ: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
    // Pre-allocated zero-GC thermal dynamics buffer reused in sweep mode
    const sweepJointEntries: JointDynamicsEntry[] = COBOT_JOINTS.map((spec, idx) => ({
      jointIndex: idx + 1,
      id: spec.id,
      name: spec.name,
      rosName: spec.rosName,
      angleDeg: 0,
      gravityTorqueNm: 0,
      payloadTorqueNm: 0,
      dynamicTorqueNm: 0,
      totalTorqueNm: 0,
      peakLimitNm: spec.peakTorqueNm,
      continuousLimitNm: spec.continuousTorqueNm,
      utilizationPct: 0,
      motorCurrentA: 0,
      thermalLoadPct: 0,
      windingTempC: 28,
      status: 'nominal',
    }));
    const sweepDynamicsScratch: JointDynamicsResult = {
      payloadKg: 2.5,
      totalElectricalPowerW: 0,
      peakTorqueNm: 0,
      maxUtilizationPct: 0,
      maxThermalLoadPct: 0,
      manipulability: stateRef.current.dynamics.manipulability,
      joints: sweepJointEntries,
    };

    const handleVisibilityChange = () => {
      isTabHidden = document.hidden;
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) isInView = entry.isIntersecting;
        },
        { threshold: 0.05 }
      );
      observer.observe(container);
    }

    runtime.start((rawDt, elapsedSec) => {
      if (isTabHidden || !isInView) return;
      const frameWorkStart = performance.now();
      const dt = Math.min(rawDt, 0.05);
      const st = stateRef.current;

      // Smooth exponential camera preset lerp (1 - Math.exp(-7.5 * dt)) or 4-Stop C2 Guided Camera Tour
      if (tourStateRef.current.active) {
        workcell.getTcpWorldPositionThree(scratchProj);
        tourTcpScratchRef.current.x = scratchProj.x;
        tourTcpScratchRef.current.y = scratchProj.y;
        tourTcpScratchRef.current.z = scratchProj.z;
        const tourStep = stepGuidedTourInPlace(
          tourStateRef.current,
          dt,
          tourTcpScratchRef.current,
          camera.position,
          controls.target
        );
        if (tourStep.stopChanged) {
          selectActivityPhaseInPlace(activityStateRef.current, tourStep.stop.linkedPhase, false);
          audioFoley.triggerPhaseChime(tourStep.stop.linkedPhase);
          runtime.invalidateShadows();
        }
      } else if (camTransitioningRef.current) {
        const alpha = 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(camTargetPosRef.current, alpha);
        controls.target.lerp(camTargetLookRef.current, alpha);
        if (
          camera.position.distanceTo(camTargetPosRef.current) < 0.005 &&
          controls.target.distanceTo(camTargetLookRef.current) < 0.005
        ) {
          camTransitioningRef.current = false;
        }
      }

      const canAnimate = !st.paused && !reducedMotionRef.current;
      stepRoboticsActivityInPlace(activityStateRef.current, dt, canAnimate);

      let activeJoints: readonly number[] = st.ikResult.jointsDeg;
      let activeGhostJoints: readonly number[] | null = st.ghostIkResult?.jointsDeg ?? null;
      let activeDyn = st.dynamics;
      let gripperOpen = 0.65;

      if (st.playbackMode === 'sweep' && st.trajectory.waypoints.length >= 2) {
        const cycle = Math.max(0.4, st.trajectory.durationS);
        if (canAnimate) {
          const speedScale = activityStateRef.current.cobotSpeedScale;
          sweepPhaseRef.current = (sweepPhaseRef.current + (dt * speedScale) / cycle) % 2.0;
        }
        const phase =
          sweepPhaseRef.current <= 1.0 ? sweepPhaseRef.current : 2.0 - sweepPhaseRef.current;
        const clampedPhase = clamp(phase, 0, 1);
        const maxIdx = st.trajectory.waypoints.length - 1;
        const fIdx = clampedPhase * maxIdx;
        const i0 = Math.min(maxIdx, Math.floor(fIdx));
        const i1 = Math.min(maxIdx, i0 + 1);
        const frac = fIdx - i0;
        const w0 = st.trajectory.waypoints[i0];
        const w1 = st.trajectory.waypoints[i1];
        for (let j = 0; j < 6; j++) {
          interpQ[j] = w0.jointsDeg[j] + (w1.jointsDeg[j] - w0.jointsDeg[j]) * frac;
        }
        activeJoints = interpQ;
        gripperOpen = clampedPhase < 0.14 || clampedPhase > 0.86 ? 0.92 : 0.24;

        if (st.showSolverDiff && st.ghostTrajectory && st.ghostTrajectory.waypoints.length >= 2) {
          const gMax = st.ghostTrajectory.waypoints.length - 1;
          const gIdx = clampedPhase * gMax;
          const gi0 = Math.min(gMax, Math.floor(gIdx));
          const gi1 = Math.min(gMax, gi0 + 1);
          const gFrac = gIdx - gi0;
          const gw0 = st.ghostTrajectory.waypoints[gi0];
          const gw1 = st.ghostTrajectory.waypoints[gi1];
          for (let j = 0; j < 6; j++) {
            ghostQ[j] = gw0.jointsDeg[j] + (gw1.jointsDeg[j] - gw0.jointsDeg[j]) * gFrac;
          }
          activeGhostJoints = ghostQ;
        }

        // Reuse precomputed waypoint torques & temperatures directly (zero per-frame dynamics solve!)
        if (st.thermalCutaway) {
          const amb = st.input.ambientTempC;
          const span = Math.max(1, MAX_WINDING_TEMP_C - amb);
          for (let j = 0; j < 6; j++) {
            const tau = w0.jointTorquesNm[j] + (w1.jointTorquesNm[j] - w0.jointTorquesNm[j]) * frac;
            const temp = w0.jointWindingTempsC[j] + (w1.jointWindingTempsC[j] - w0.jointWindingTempsC[j]) * frac;
            const util = (Math.abs(tau) / COBOT_JOINTS[j].peakTorqueNm) * 100;
            const therm = clamp(((temp - amb) / span) * 100, 0, 150);
            const entry = sweepJointEntries[j];
            entry.angleDeg = interpQ[j];
            entry.totalTorqueNm = tau;
            entry.utilizationPct = util;
            entry.windingTempC = temp;
            entry.thermalLoadPct = therm;
          }
          sweepDynamicsScratch.manipulability = st.dynamics.manipulability;
          activeDyn = sweepDynamicsScratch;
        }

        if (hudSweepRef.current) {
          hudSweepRef.current.textContent = `T+${(clampedPhase * cycle).toFixed(2)}/${cycle.toFixed(1)}s`;
        }
      } else if (hudSweepRef.current) {
        hudSweepRef.current.textContent = `IK LOCK | ${st.ikResult.positionErrorMm.toFixed(2)}mm`;
      }

      // Skip redundant FK & InstancedMesh matrix rebuilds when pose & overlays are unchanged
      const poseSig =
        `${activeJoints[0].toFixed(2)}:${activeJoints[1].toFixed(2)}:${activeJoints[2].toFixed(2)}:` +
        `${activeJoints[3].toFixed(2)}:${activeJoints[4].toFixed(2)}:${activeJoints[5].toFixed(2)}|` +
        `${activeGhostJoints ? activeGhostJoints[1].toFixed(2) : 'n'}|` +
        `${st.showSolverDiff ? 1 : 0}${st.thermalCutaway ? 1 : 0}${st.showEllipsoid ? 1 : 0}${st.showSdfShell ? 1 : 0}|` +
        `${st.selectedJointIndex ?? -1}|${st.input.payloadKg}`;
      if (poseSig !== lastPoseSig) {
        lastPoseSig = poseSig;
        workcell.applyPose({
          jointsDeg: activeJoints,
          dynamics: activeDyn,
          ikResult: st.ikResult,
          ghostJointsDeg: activeGhostJoints,
          showSolverDiff: st.showSolverDiff,
          thermalCutaway: st.thermalCutaway,
          showEllipsoid: st.showEllipsoid,
          showSdfShell: st.showSdfShell,
          selectedJointIndex: st.selectedJointIndex,
          gripperOpenRatio: gripperOpen,
        });
      }

      workcell.tickShaders(elapsedSec, dt, canAnimate);
      workcell.applyLivingActivity(activityStateRef.current, elapsedSec, activeDyn.maxUtilizationPct);

      // Zero-allocation procedural Web Audio telemetry modulation (strictly no-op while muted)
      let jointAngVelDegS = 0;
      if (dt > 1e-4) {
        for (let j = 0; j < 6; j++) {
          jointAngVelDegS += Math.abs(activeJoints[j] - prevJointsRef.current[j]) / dt;
          prevJointsRef.current[j] = activeJoints[j];
        }
      }
      if (!audioFoley.isSilenced()) {
        const actState = activityStateRef.current;
        const isGripperClosed = gripperOpen < 0.5;
        if (canAnimate && isGripperClosed !== prevGripperClosedRef.current) {
          prevGripperClosedRef.current = isGripperClosed;
          audioFoley.triggerGripperClick(isGripperClosed);
        }
        const hasLockedWafer = actState.workpieceSlots.some((s) => s.laserLocked);
        if (canAnimate && hasLockedWafer && !prevWaferLockedRef.current) {
          audioFoley.triggerConveyorTick();
        }
        prevWaferLockedRef.current = hasLockedWafer;
        audioFoley.updateTelemetry({
          angularVelocityDegPerSec: canAnimate ? jointAngVelDegS : 0,
          cobotSpeedScale: actState.cobotSpeedScale,
          torqueUtilPct: activeDyn.maxUtilizationPct,
          conveyorSpeed: actState.phaseId === 'conveyor_feed' ? 0.24 : 0.08,
          phaseId: actState.phaseId,
        });
      }

      controls.update();

      // Throttle HUD FPS & Hover/Ruler 2D overlay projections to keep React idle
      const now = performance.now();
      frameWorkAccumMs += Math.max(0.1, now - frameWorkStart);
      fpsFrameCount += 1;
      const sampleElapsed = now - fpsSampleStart;
      if (sampleElapsed >= 500) {
        const modeTag = st.paused ? 'PAUSED' : reducedMotionRef.current ? 'REDUCED' : 'LIVE';
        if (fpsRef.current) {
          if (runtime.renderTier === 'balanced-swiftshader') {
            const avgWorkMs = frameWorkAccumMs / Math.max(1, fpsFrameCount);
            const simFps = Math.min(60, Math.max(1, Math.round(1000 / Math.max(16.6, avgWorkMs))));
            fpsRef.current.textContent = `${simFps} FPS | ${avgWorkMs.toFixed(1)}ms | SW`;
          } else {
            const fps = Math.round((fpsFrameCount * 1000) / sampleElapsed);
            const frameMs = sampleElapsed / Math.max(1, fpsFrameCount);
            fpsRef.current.textContent = `${fps} FPS | ${frameMs.toFixed(1)}ms | ${modeTag}`;
          }
        }
        fpsSampleStart = now;
        fpsFrameCount = 0;
        frameWorkAccumMs = 0;
      }

      if (now - lastOverlaySyncMs >= 360) {
        lastOverlaySyncMs = now;
        if (activityStateRef.current.phaseId !== syncedPhaseRef.current) {
          syncedPhaseRef.current = activityStateRef.current.phaseId;
          setActivePhaseId(activityStateRef.current.phaseId);
          audioFoley.triggerPhaseChime(activityStateRef.current.phaseId);
        }
        if (tourStateRef.current.active !== syncedTourActiveRef.current) {
          syncedTourActiveRef.current = tourStateRef.current.active;
          setTourActive(tourStateRef.current.active);
        }
        if (tourStateRef.current.stopIndex !== syncedTourStopIdxRef.current) {
          syncedTourStopIdxRef.current = tourStateRef.current.stopIndex;
          setTourStopIndex(tourStateRef.current.stopIndex);
        }
        if (!st.paused && !reducedMotionRef.current && st.playbackMode === 'sweep') {
          const ph =
            sweepPhaseRef.current <= 1.0 ? sweepPhaseRef.current : 2.0 - sweepPhaseRef.current;
          callbacksRef.current.onScrubProgressChange(Math.round(clamp(ph, 0, 1) * 50) / 50);
        }
        const w = container.clientWidth || 900;
        const h = container.clientHeight || 560;

        if (hoveredIdRef.current) {
          const anchors: CalloutAnchor[] = [];
          for (let j = 0; j < 6; j++) {
            const p = workcell.getJointWorldPositionThree(j, scratchProj);
            const jd = st.dynamics.joints[j];
            anchors.push({
              id: `J${j + 1}`,
              worldPos: [p.x, p.y, p.z],
              title: COBOT_JOINTS[j].name,
              subtitle: `${jd.angleDeg.toFixed(1)} deg | ${Math.abs(jd.totalTorqueNm).toFixed(1)} N.m`,
              badge: `${jd.utilizationPct.toFixed(0)}%`,
            });
          }
          const obsP = workcell.getObstacleWorldPositionThree(scratchProj);
          anchors.push({
            id: 'OB-1',
            worldPos: [obsP.x, obsP.y, obsP.z],
            title: 'OB-1 Optical Metrology Pylon',
            subtitle: `R=${(st.input.obstacleRadiusM * 1000).toFixed(0)}mm + ${(st.input.safetyMarginM * 1000).toFixed(0)}mm SDF`,
            badge: `CLR ${(st.trajectory.minClearanceM * 1000).toFixed(0)}mm`,
          });
          for (const wp of SELECTABLE_WAYPOINTS) {
            const wpThree = robToThree(wp.position, scratchProj);
            anchors.push({
              id: wp.id,
              worldPos: [wpThree.x, wpThree.y, wpThree.z],
              title: t.viewport.waypoints[wp.id],
              subtitle: `[${wp.position.map((v) => v.toFixed(2)).join(', ')}] m`,
              badge: 'SNAP',
            });
          }
          const pins = calloutMgr.projectVisiblePins(
            anchors,
            { hoveredId: hoveredIdRef.current, selectedId: null },
            camera,
            w,
            h
          );
          setHoveredPin(pins[0] ?? null);
        } else {
          setHoveredPin((prev) => (prev ? null : prev));
        }

        if (st.interactionTool === 'ruler') {
          rulerTool.clear();
          const tcpW = workcell.getTcpWorldPositionThree(scratchProj);
          const tcpTuple: readonly [number, number, number] = [tcpW.x, tcpW.y, tcpW.z];
          const obsW = workcell.getObstacleWorldPositionThree(scratchObs);
          rulerTool.addPin([0, 0.18, 0], tcpTuple, 'REACH');
          rulerTool.addPin(tcpTuple, [obsW.x, obsW.y, obsW.z], 'OBS-TCP');
          setRulerMeasurements(rulerTool.projectAll(camera, w, h, 'm'));
        } else {
          setRulerMeasurements((prev) => (prev.length > 0 ? [] : prev));
        }
      }
    });

    // Render immediate first frame so Hero screenshot is 100% populated on frame 0
    runtime.renderSingleFrame(0.016);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      observer?.disconnect();
      controls.removeEventListener('start', handleControlStart);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      audioFoley.dispose();
      workcell.dispose();
      runtime.dispose();
      workcell.scene.traverse(() => {
        /* Handled exhaustively by StudioStageRuntime.dispose() */
      });
      container.replaceChildren();
      workcellRef.current = null;
      runtimeRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      audioFoleyRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const singStatus = ikResult.manipulability.singularityStatus;
  const activeTourStop = ROBOTICS_GUIDED_TOUR_STOPS[tourStopIndex] ?? ROBOTICS_GUIDED_TOUR_STOPS[0];

  return (
    <section className="cad-viewport-stage" aria-label={t.viewport.title}>
      {webglFailed ? (
        <div className="cad-fallback-wrap">
          <p className="cad-fallback-banner">{t.viewport.fallbackBanner}</p>
          <svg
            viewBox="0 0 800 470"
            className="cad-fallback-svg"
            role="img"
            aria-label={t.viewport.fallbackBanner}
          >
            <rect x="0" y="0" width="800" height="470" fill="#0f172a" />
            <line x1="80" y1="390" x2="720" y2="390" stroke="#334155" strokeWidth="3" />
            {ikResult.jointPositions.slice(0, -1).map((pt, i) => {
              const next = ikResult.jointPositions[i + 1];
              const x1 = 220 + pt[0] * 420;
              const y1 = 390 - pt[2] * 360;
              const x2 = 220 + next[0] * 420;
              const y2 = 390 - next[2] * 360;
              return (
                <g key={i}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#94a3b8" strokeWidth="10" strokeLinecap="round" />
                  <circle cx={x1} cy={y1} r="8" fill="#2563eb" stroke="#f8fafc" strokeWidth="2" />
                </g>
              );
            })}
            <circle
              cx={220 + input.obstacleCenter[0] * 420}
              cy={390 - input.obstacleCenter[2] * 360}
              r={(input.obstacleRadiusM + input.safetyMarginM) * 380}
              fill="rgba(234, 88, 12, 0.22)"
              stroke="#ea580c"
              strokeWidth="2"
              strokeDasharray="6 4"
            />
          </svg>
        </div>
      ) : (
        <div ref={mountRef} className="cad-webgl-canvas-host" />
      )}

      {/* Top-Left High-Contrast HUD Telemetry & Active Guided Tour Caption */}
      <div className="cad-hud-top-left">
        <div className="cad-hud-top-left-row">
          <div className="stage-telemetry-pill" aria-label="WebGL Frame Telemetry">
            <span className={`telemetry-dot ${paused ? 'paused' : 'live'}`} />
            <span ref={fpsRef}>{paused ? '0 FPS | PAUSED' : '60 FPS | 16.7ms | LIVE'}</span>
          </div>

          <span className={`cad-hud-status status-${singStatus}`}>
            {t.singularityLabels[singStatus]} | w={ikResult.manipulability.yoshikawaW.toFixed(3)} | k=
            {ikResult.manipulability.conditionNumber.toFixed(1)}
          </span>

          <span ref={hudSweepRef} className="cad-hud-time-badge">
            T+{(scrubProgress * trajectory.durationS).toFixed(2)}/{trajectory.durationS.toFixed(1)}s
          </span>
        </div>

        {tourActive && (
          <div className="cad-tour-caption-pill" data-testid="guided-tour-caption">
            <span className="cad-tour-live-dot" aria-hidden="true" />
            <span>{t.viewport.tourStops[activeTourStop.id]}</span>
          </div>
        )}
      </div>

      {/* Top-Right 3D Layer, Guided Tour & Procedural Audio Toolbar */}
      <div className="cad-hud-top-right" role="toolbar" aria-label="3D Overlay Toggles">
        <div className="cad-hud-top-right-row">
          <button
            type="button"
            className={`cad-hud-pill-btn ${thermalCutaway ? 'active-thermal' : ''}`}
            onClick={() => {
              onToggleThermalCutaway();
              if (!thermalCutaway) onSelectCameraPreset('wrist');
            }}
            data-testid="toggle-thermal-cutaway"
          >
            {t.viewport.thermalCutawayBtn}
          </button>

          <button
            type="button"
            className={`cad-hud-pill-btn ${showSolverDiff ? 'active-diff' : ''}`}
            onClick={onToggleSolverDiff}
            data-testid="toggle-solver-diff"
          >
            {t.viewport.solverDiffBtn}
          </button>

          <button
            type="button"
            className={`cad-hud-pill-btn ${showEllipsoid ? 'active' : ''}`}
            onClick={onToggleEllipsoid}
          >
            {t.viewport.ellipsoidBtn}
          </button>

          <button
            type="button"
            className={`cad-hud-pill-btn ${showSdfShell ? 'active' : ''}`}
            onClick={onToggleSdfShell}
          >
            {t.viewport.sdfBtn}
          </button>
        </div>

        <div className="cad-hud-top-right-row cad-hud-experience-row">
          <button
            type="button"
            className={`cad-hud-pill-btn cad-hud-icon-pill ${tourActive ? 'active-tour' : ''}`}
            aria-pressed={tourActive}
            aria-label={tourActive ? t.viewport.tourStopBtn : t.viewport.tourBtn}
            title={t.viewport.tourLabel}
            onClick={handleToggleTour}
            data-testid="toggle-guided-tour"
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M2.2 4.5h7.6a1.2 1.2 0 0 1 1.2 1.2v4.6a1.2 1.2 0 0 1-1.2 1.2H2.2A1.2 1.2 0 0 1 1 10.3V5.7a1.2 1.2 0 0 1 1.2-1.2Z"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              <path
                d="M11 6.8 14.5 5v6L11 9.2"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </svg>
            <span>{tourActive ? t.viewport.tourStopBtn : t.viewport.tourBtn}</span>
          </button>

          {tourActive && (
            <div className="cad-tour-stops-inline" role="group" aria-label={t.viewport.tourLabel}>
              {ROBOTICS_GUIDED_TOUR_STOPS.map((stop) => (
                <button
                  key={stop.id}
                  type="button"
                  className={`cad-tour-step-dot ${tourStopIndex === stop.index ? 'active' : ''}`}
                  aria-pressed={tourStopIndex === stop.index}
                  title={t.viewport.tourStops[stop.id]}
                  onClick={() => handleJumpTourStop(stop.index)}
                  data-testid={`tour-stop-${stop.code}`}
                >
                  {stop.code}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            className={`cad-hud-pill-btn cad-hud-icon-pill ${soundEnabled ? 'active-sound' : ''}`}
            aria-pressed={soundEnabled}
            title={t.viewport.soundLabel}
            onClick={handleToggleSound}
            data-testid="toggle-audio-foley"
          >
            {soundEnabled ? (
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M2.5 6.2H5l3.2-2.7v9L5 9.8H2.5V6.2Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <path
                  d="M10.8 5.6a3.4 3.4 0 0 1 0 4.8M12.7 3.8a5.8 5.8 0 0 1 0 8.4"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M2.5 6.2H5l3.2-2.7v9L5 9.8H2.5V6.2Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <path
                  d="m10.8 6 3.2 4M14 6l-3.2 4"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            )}
            <span>{soundEnabled ? t.viewport.soundOn : t.viewport.soundOff}</span>
          </button>
        </div>
      </div>

      {/* Wave 18 Living World 4-Phase Interactive Choreography Director Bar */}
      <div
        className="cad-choreography-bar"
        role="toolbar"
        aria-label={t.viewport.activityLabel}
        data-testid="living-choreography-bar"
      >
        {ROBOTICS_ACTIVITY_PHASES.map((phase) => {
          const isActive = activePhaseId === phase.id;
          return (
            <button
              key={phase.id}
              type="button"
              className={`cad-choreo-btn phase-${phase.id} ${isActive ? 'active' : ''}`}
              aria-pressed={isActive}
              onClick={() => handleSelectActivityPhase(phase.id)}
              data-testid={`choreo-phase-${phase.id}`}
            >
              <span className="cad-choreo-dot" aria-hidden="true" />
              <span>{t.viewport.activityPhases[phase.id]}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={`cad-choreo-auto-btn ${autoCycle ? 'active' : ''}`}
          aria-pressed={autoCycle}
          onClick={handleToggleAutoCycle}
          data-testid="choreo-auto-toggle"
        >
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v2.8h-2.8"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{autoCycle ? t.viewport.autoCycleOn : t.viewport.autoCycleOff}</span>
        </button>
      </div>

      {/* Bottom-Left Direct 3D Interaction Mode Selector */}
      <div className="cad-hud-bottom-left" role="group" aria-label="3D Direct Manipulation Tool">
        {(
          [
            ['orbit', t.viewport.toolOrbit],
            ['drag-target', t.viewport.toolDragTarget],
            ['drag-obstacle', t.viewport.toolDragObstacle],
            ['ruler', t.viewport.toolRuler],
          ] as Array<[ViewportInteractionTool, string]>
        ).map(([modeKey, label]) => (
          <button
            key={modeKey}
            type="button"
            className={`cad-hud-mode-btn ${interactionTool === modeKey ? 'active' : ''}`}
            onClick={() => onChangeInteractionTool(modeKey)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Bottom-Right Concise Manipulation Legend */}
      <div className="cad-hud-bottom-right" aria-hidden="true">
        <span>{t.viewport.dragHint}</span>
      </div>

      {/* Hover-Only Non-Overlapping 3D Callout Pin */}
      {hoveredPin && (
        <div
          className="cad-callout-pin"
          style={{
            transform: `translate3d(${Math.round(hoveredPin.cardX)}px, ${Math.round(hoveredPin.cardY)}px, 0)`,
          }}
        >
          <div className="cad-callout-head">
            <span className="cad-callout-title">{hoveredPin.title}</span>
            {hoveredPin.badge && <span className="cad-callout-badge">{hoveredPin.badge}</span>}
          </div>
          {hoveredPin.subtitle && <div className="cad-callout-sub">{hoveredPin.subtitle}</div>}
        </div>
      )}

      {/* 3D-to-2D Projected CAD Measurement Ruler Overlay */}
      {rulerMeasurements.length > 0 && (
        <svg className="cad-ruler-overlay" aria-hidden="true">
          {rulerMeasurements.map((m) =>
            m.visible ? (
              <g key={m.id}>
                <line
                  x1={m.start2D.x}
                  y1={m.start2D.y}
                  x2={m.end2D.x}
                  y2={m.end2D.y}
                  stroke="#38bdf8"
                  strokeWidth="1.8"
                  strokeDasharray="5 3"
                />
                <circle cx={m.start2D.x} cy={m.start2D.y} r="4" fill="#38bdf8" />
                <circle cx={m.end2D.x} cy={m.end2D.y} r="4" fill="#10b981" />
                <rect
                  x={m.midpoint2D[0] - 54}
                  y={m.midpoint2D[1] - 12}
                  width="108"
                  height="22"
                  rx="4"
                  fill="rgba(11, 22, 40, 0.88)"
                  stroke="#38bdf8"
                  strokeWidth="1"
                />
                <text
                  x={m.midpoint2D[0]}
                  y={m.midpoint2D[1] + 3}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontFamily="monospace"
                  fontWeight="700"
                  fill="#f8fafc"
                >
                  {m.label}
                </text>
              </g>
            ) : null
          )}
        </svg>
      )}
    </section>
  );
};

export default Robotics3DViewport;
