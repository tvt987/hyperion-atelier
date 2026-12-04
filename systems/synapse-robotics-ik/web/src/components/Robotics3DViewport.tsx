import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  SELECTABLE_WAYPOINTS,
  forwardKinematics,
  type PlanTrajectoryResult,
  type RoboticsScenarioInput,
  type SelectableWaypoint,
  type SolveIKResult,
  type Vec3,
} from '../engine/roboticsEngine';
import type { Translations } from '../i18n/translations';

type CameraPreset = 'cell' | 'wrist' | 'top';
type PlaybackMode = 'sweep' | 'target';

interface Robotics3DViewportProps {
  input: RoboticsScenarioInput;
  ikResult: SolveIKResult;
  trajectory: PlanTrajectoryResult;
  paused: boolean;
  onTogglePaused: () => void;
  resetCameraToken: number;
  onResetCamera: () => void;
  onSelectWaypoint: (wp: SelectableWaypoint) => void;
  t: Translations;
}

// Proper rigid rotation mapping Robotics Z-up (x, y, z) -> Three.js Y-up (x, z, -y)
function robToThree(p: readonly [number, number, number], out: THREE.Vector3): THREE.Vector3 {
  return out.set(p[0], p[2], -p[1]);
}

function getCameraPose(
  preset: CameraPreset,
  eeRob: Vec3
): { pos: [number, number, number]; target: [number, number, number] } {
  const eeThreeX = eeRob[0];
  const eeThreeY = eeRob[2];
  const eeThreeZ = -eeRob[1];

  if (preset === 'wrist') {
    return {
      pos: [eeThreeX + 0.56, eeThreeY + 0.34, eeThreeZ + 0.62],
      target: [eeThreeX, eeThreeY, eeThreeZ],
    };
  }
  if (preset === 'top') {
    return {
      pos: [0.34, 1.85, 0.08],
      target: [0.34, 0.32, 0.0],
    };
  }
  return {
    pos: [1.12, 0.86, 1.14],
    target: [0.26, 0.34, 0.0],
  };
}

function disposeThreeScene(scene: THREE.Scene): void {
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  const disposeMaterial = (material: THREE.Material) => {
    if (disposedMaterials.has(material)) return;
    disposedMaterials.add(material);
    for (const value of Object.values(material as unknown as Record<string, unknown>)) {
      if (
        value &&
        typeof value === 'object' &&
        'isTexture' in value &&
        (value as { isTexture?: boolean }).isTexture
      ) {
        const tex = value as THREE.Texture;
        if (!disposedTextures.has(tex)) {
          disposedTextures.add(tex);
          tex.dispose();
        }
      }
    }
    material.dispose();
  };

  scene.traverse((obj) => {
    if ('geometry' in obj && obj.geometry && typeof (obj.geometry as THREE.BufferGeometry).dispose === 'function') {
      const geo = obj.geometry as THREE.BufferGeometry;
      if (!disposedGeometries.has(geo)) {
        disposedGeometries.add(geo);
        geo.dispose();
      }
    }
    if ('material' in obj && obj.material) {
      const mat = obj.material as THREE.Material | THREE.Material[];
      if (Array.isArray(mat)) {
        mat.forEach(disposeMaterial);
      } else {
        disposeMaterial(mat);
      }
    }
  });
}

const Robotics3DViewport: React.FC<Robotics3DViewportProps> = ({
  input,
  ikResult,
  trajectory,
  paused,
  onTogglePaused,
  resetCameraToken,
  onResetCamera,
  onSelectWaypoint,
  t,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsRef = useRef<HTMLSpanElement | null>(null);
  const hudSweepRef = useRef<HTMLSpanElement | null>(null);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('cell');
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('sweep');
  const [webglFailed, setWebglFailed] = useState(false);

  const pausedRef = useRef(paused);
  const playbackModeRef = useRef<PlaybackMode>(playbackMode);
  const reducedMotionRef = useRef(false);
  const onSelectWaypointRef = useRef(onSelectWaypoint);

  const camTargetPosRef = useRef(new THREE.Vector3(1.18, 0.92, 1.18));
  const camTargetLookRef = useRef(new THREE.Vector3(0.24, 0.38, 0.0));
  const camTransitioningRef = useRef(false);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    playbackModeRef.current = playbackMode;
  }, [playbackMode]);

  useEffect(() => {
    onSelectWaypointRef.current = onSelectWaypoint;
  }, [onSelectWaypoint]);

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

  const triggerCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    const pose = getCameraPose(preset, ikResult.endEffectorPosition);
    camTargetPosRef.current.set(pose.pos[0], pose.pos[1], pose.pos[2]);
    camTargetLookRef.current.set(pose.target[0], pose.target[1], pose.target[2]);
    camTransitioningRef.current = true;
  };

  useEffect(() => {
    if (resetCameraToken > 0) {
      triggerCameraPreset('cell');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetCameraToken]);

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

    const initW = container.clientWidth || 760;
    const initH = container.clientHeight || 470;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf3f6fb);
    scene.fog = new THREE.Fog(0xf3f6fb, 3.6, 8.2);

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.05, 25);
    const initialPose = getCameraPose('cell', ikResult.endEffectorPosition);
    const initCamVec = new THREE.Vector3(initialPose.pos[0], initialPose.pos[1], initialPose.pos[2]);
    const initLookVec = new THREE.Vector3(initialPose.target[0], initialPose.target[1], initialPose.target[2]);
    camera.position.copy(initCamVec);
    camTargetPosRef.current.copy(initCamVec);
    camTargetLookRef.current.copy(initLookVec);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.45;
    controls.maxDistance = 3.6;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.copy(initLookVec);
    controls.update();

    const handleControlStart = () => {
      camTransitioningRef.current = false;
    };
    controls.addEventListener('start', handleControlStart);

    // Cleanroom Daylight Studio Lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xd8e2ee, 1.18);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(2.4, 3.6, 2.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 9;
    keyLight.shadow.camera.left = -1.6;
    keyLight.shadow.camera.right = 1.6;
    keyLight.shadow.camera.top = 1.6;
    keyLight.shadow.camera.bottom = -1.6;
    keyLight.shadow.bias = -0.0008;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rimLight.position.set(-2.2, 1.8, -1.6);
    scene.add(rimLight);

    // Ceramic Workcell Floor & Precision Grid
    const floorGeo = new THREE.PlaneGeometry(5.5, 5.5);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xf7f9fc,
      roughness: 0.78,
      metalness: 0.04,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const grid = new THREE.GridHelper(2.4, 24, 0x94a3b8, 0xdce3ec);
    grid.position.y = 0.001;
    scene.add(grid);

    // Workspace Reach Envelope Rings on Floor (0.45m, 0.75m, 0.90m)
    const ringMatOuter = new THREE.MeshBasicMaterial({
      color: 0x2563eb,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });
    for (const radius of [0.45, 0.75, 0.9]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.004, radius + 0.004, 64), ringMatOuter);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.002;
      scene.add(ring);
    }

    // Robot Machined Pedestal Base
    const baseGroup = new THREE.Group();
    const darkTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.34,
      metalness: 0.62,
    });
    const anodizedAluminumMat = new THREE.MeshStandardMaterial({
      color: 0xe6ecf4,
      roughness: 0.26,
      metalness: 0.52,
    });
    const servoCobaltMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.45,
    });
    const emeraldLaserMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      emissive: 0x10b981,
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.2,
    });

    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.165, 0.036, 36), darkTitaniumMat);
    basePlate.position.y = 0.018;
    basePlate.castShadow = true;
    basePlate.receiveShadow = true;
    baseGroup.add(basePlate);

    const baseCobaltRing = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.008, 12, 48), servoCobaltMat);
    baseCobaltRing.rotation.x = Math.PI / 2;
    baseCobaltRing.position.y = 0.036;
    baseGroup.add(baseCobaltRing);

    const baseColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.105, 0.12, 32), anodizedAluminumMat);
    baseColumn.position.y = 0.095;
    baseColumn.castShadow = true;
    baseGroup.add(baseColumn);
    scene.add(baseGroup);

    // 6 Articulated Servo Joint Housings (J1..J6) with Cobalt Harmonic Rings
    const jointMeshes: THREE.Group[] = [];
    const jointRadii = [0.068, 0.066, 0.056, 0.044, 0.041, 0.036];
    const jointWidths = [0.095, 0.105, 0.09, 0.075, 0.068, 0.052];
    for (let j = 0; j < 6; j++) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(jointRadii[j], jointRadii[j], jointWidths[j], 28),
        darkTitaniumMat
      );
      body.castShadow = true;
      grp.add(body);

      const capTop = new THREE.Mesh(
        new THREE.CylinderGeometry(jointRadii[j] * 0.72, jointRadii[j] * 0.72, jointWidths[j] + 0.01, 24),
        anodizedAluminumMat
      );
      grp.add(capTop);

      const cobaltBand = new THREE.Mesh(
        new THREE.TorusGeometry(jointRadii[j] + 0.002, 0.0065, 10, 32),
        servoCobaltMat
      );
      cobaltBand.rotation.x = Math.PI / 2;
      cobaltBand.position.y = jointWidths[j] * 0.3;
      grp.add(cobaltBand);

      const cobaltBandBottom = cobaltBand.clone();
      cobaltBandBottom.position.y = -jointWidths[j] * 0.3;
      grp.add(cobaltBandBottom);

      scene.add(grp);
      jointMeshes.push(grp);
    }

    // 6 Articulated Anodized Aluminum Link Cylinders (unit height = 1 along Y, scaled dynamically)
    const linkMeshes: THREE.Group[] = [];
    const linkRadii = [0.048, 0.046, 0.039, 0.031, 0.028, 0.024];
    for (let k = 0; k < 6; k++) {
      const linkGrp = new THREE.Group();
      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(linkRadii[k] * 0.92, linkRadii[k], 1.0, 24),
        anodizedAluminumMat
      );
      tube.castShadow = true;
      tube.receiveShadow = true;
      linkGrp.add(tube);

      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(linkRadii[k] * 0.98, linkRadii[k] * 0.98, 0.14, 24),
        servoCobaltMat
      );
      linkGrp.add(stripe);

      scene.add(linkGrp);
      linkMeshes.push(linkGrp);
    }

    // Parallel-Jaw Servo Gripper & Emerald Laser Tool Center Point (TCP)
    const gripperGroup = new THREE.Group();
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.026, 24), darkTitaniumMat);
    flange.rotation.x = Math.PI / 2;
    gripperGroup.add(flange);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.024, 0.022), darkTitaniumMat);
    rail.position.z = 0.022;
    gripperGroup.add(rail);

    const jawL = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.02, 0.068), anodizedAluminumMat);
    jawL.position.set(-0.032, 0, 0.056);
    gripperGroup.add(jawL);

    const jawR = jawL.clone();
    jawR.position.x = 0.032;
    gripperGroup.add(jawR);

    const laserEmitter = new THREE.Mesh(new THREE.SphereGeometry(0.015, 16, 16), emeraldLaserMat);
    laserEmitter.position.z = 0.035;
    gripperGroup.add(laserEmitter);

    const laserBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0038, 0.0038, 0.11, 12),
      new THREE.MeshBasicMaterial({ color: 0x059669, transparent: true, opacity: 0.88 })
    );
    laserBeam.rotation.x = Math.PI / 2;
    laserBeam.position.z = 0.09;
    gripperGroup.add(laserBeam);

    const laserHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.026, 0.0035, 10, 28),
      emeraldLaserMat
    );
    laserHalo.position.z = 0.145;
    gripperGroup.add(laserHalo);
    scene.add(gripperGroup);

    // Yoshikawa Manipulability Ellipsoid Wireframe centered at TCP
    const ellipColor =
      ikResult.manipulability.singularityStatus === 'critical'
        ? 0xdc2626
        : ikResult.manipulability.singularityStatus === 'caution'
          ? 0xea580c
          : 0x059669;
    const ellipsoidMat = new THREE.MeshBasicMaterial({
      color: ellipColor,
      wireframe: true,
      transparent: true,
      opacity: 0.34,
    });
    const ellipsoidMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), ellipsoidMat);
    scene.add(ellipsoidMesh);

    // Translucent Torque Orange 3D Obstacle Avoidance Sphere + Safety Envelope
    const obsCenterThree = robToThree(input.obstacleCenter, new THREE.Vector3());
    const obsCore = new THREE.Mesh(
      new THREE.SphereGeometry(input.obstacleRadiusM, 32, 24),
      new THREE.MeshStandardMaterial({
        color: 0xea580c,
        emissive: 0xc2410c,
        emissiveIntensity: 0.18,
        roughness: 0.32,
        metalness: 0.12,
        transparent: true,
        opacity: 0.52,
      })
    );
    obsCore.position.copy(obsCenterThree);
    obsCore.castShadow = true;
    scene.add(obsCore);

    const obsSafety = new THREE.Mesh(
      new THREE.SphereGeometry(input.obstacleRadiusM + input.safetyMarginM, 28, 20),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        wireframe: true,
        transparent: true,
        opacity: 0.35,
      })
    );
    obsSafety.position.copy(obsCenterThree);
    scene.add(obsSafety);

    const obsFootprint = new THREE.Mesh(
      new THREE.RingGeometry(
        Math.max(0.02, input.obstacleRadiusM + input.safetyMarginM - 0.008),
        input.obstacleRadiusM + input.safetyMarginM,
        48
      ),
      new THREE.MeshBasicMaterial({ color: 0xea580c, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    obsFootprint.rotation.x = -Math.PI / 2;
    obsFootprint.position.set(obsCenterThree.x, 0.003, obsCenterThree.z);
    scene.add(obsFootprint);

    // Live Curved Trajectory Ribbon (TubeGeometry along waypoints)
    const ribbonPoints = trajectory.waypoints.map((wp) =>
      robToThree(wp.endEffectorPosition, new THREE.Vector3())
    );
    if (ribbonPoints.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(ribbonPoints);
      const ribbonGeo = new THREE.TubeGeometry(curve, Math.max(40, ribbonPoints.length * 2), 0.008, 10, false);
      const ribbonMat = new THREE.MeshStandardMaterial({
        color: trajectory.collisionFree ? 0x2563eb : 0xdc2626,
        emissive: trajectory.collisionFree ? 0x1d4ed8 : 0xb91c1c,
        emissiveIntensity: 0.35,
        roughness: 0.3,
        metalness: 0.2,
      });
      const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
      scene.add(ribbonMesh);
    }

    // Active IK Target Crosshair Beacon (Emerald Ring + Core)
    const targetBeacon = new THREE.Group();
    const tgtThree = robToThree(input.targetPosition, new THREE.Vector3());
    targetBeacon.position.copy(tgtThree);
    const tgtCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), emeraldLaserMat);
    targetBeacon.add(tgtCore);
    const tgtRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.044, 0.004, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0x059669 })
    );
    tgtRing.rotation.x = Math.PI / 2;
    targetBeacon.add(tgtRing);
    scene.add(targetBeacon);

    // Selectable 3D Target Waypoint Beacons (clickable via Raycaster)
    const interactiveBeacons: THREE.Mesh[] = [];
    for (const wp of SELECTABLE_WAYPOINTS) {
      const wpPos = robToThree(wp.position, new THREE.Vector3());
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.003, 0.003, Math.max(0.05, wpPos.y), 8),
        new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 })
      );
      stem.position.set(wpPos.x, wpPos.y * 0.5, wpPos.z);
      scene.add(stem);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 18, 14),
        new THREE.MeshStandardMaterial({
          color: 0x2563eb,
          emissive: 0x1d4ed8,
          emissiveIntensity: 0.25,
          roughness: 0.3,
          metalness: 0.3,
        })
      );
      beacon.position.copy(wpPos);
      beacon.userData = { waypoint: wp };
      scene.add(beacon);
      interactiveBeacons.push(beacon);
    }

    // Pointer click raycasting on waypoint beacons
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };
    const handlePointerUp = (ev: PointerEvent) => {
      const moveDist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (moveDist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveBeacons, false);
      if (hits.length > 0 && hits[0].object.userData?.waypoint) {
        onSelectWaypointRef.current(hits[0].object.userData.waypoint as SelectableWaypoint);
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Pre-allocated scratch vectors/matrices for 0-GC 60 FPS animation loop
    const upVec = new THREE.Vector3(0, 1, 0);
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vDir = new THREE.Vector3();
    const vMid = new THREE.Vector3();
    const vAxis = new THREE.Vector3();
    const qTmp = new THREE.Quaternion();
    const mRot = new THREE.Matrix4();
    const eX = new THREE.Vector3();
    const eY = new THREE.Vector3();
    const eZ = new THREE.Vector3();

    const applyRobotPose = (jointsDeg: readonly number[]) => {
      const fk = forwardKinematics(jointsDeg);
      const pts = fk.jointPositions;
      const axes = fk.jointAxes;

      for (let j = 0; j < 6; j++) {
        robToThree(pts[j], vA);
        robToThree(axes[j], vAxis).normalize();
        jointMeshes[j].position.copy(vA);
        qTmp.setFromUnitVectors(upVec, vAxis);
        jointMeshes[j].quaternion.copy(qTmp);
      }

      for (let k = 0; k < 6; k++) {
        robToThree(pts[k], vA);
        robToThree(pts[k + 1], vB);
        vDir.subVectors(vB, vA);
        const segLen = vDir.length();
        if (segLen < 0.004) {
          linkMeshes[k].visible = false;
        } else {
          linkMeshes[k].visible = true;
          vMid.addVectors(vA, vB).multiplyScalar(0.5);
          linkMeshes[k].position.copy(vMid);
          linkMeshes[k].scale.set(1, segLen, 1);
          vDir.divideScalar(segLen);
          qTmp.setFromUnitVectors(upVec, vDir);
          linkMeshes[k].quaternion.copy(qTmp);
        }
      }

      // Align Gripper to exact T_06 frame
      const R = fk.endEffectorRotation;
      robToThree([R[0][0], R[1][0], R[2][0]], eX).normalize();
      robToThree([R[0][1], R[1][1], R[2][1]], eY).normalize();
      robToThree([R[0][2], R[1][2], R[2][2]], eZ).normalize();
      mRot.makeBasis(eX, eY, eZ);
      robToThree(pts[6], vA);
      gripperGroup.position.copy(vA);
      gripperGroup.quaternion.setFromRotationMatrix(mRot);

      // Update Yoshikawa Manipulability Ellipsoid at TCP
      ellipsoidMesh.position.copy(vA);
      const radii = ikResult.manipulability.ellipsoidRadii;
      const ax = ikResult.manipulability.ellipsoidAxes;
      robToThree(ax[0], eX).normalize();
      robToThree(ax[1], eY).normalize();
      eZ.crossVectors(eX, eY).normalize();
      mRot.makeBasis(eX, eY, eZ);
      ellipsoidMesh.quaternion.setFromRotationMatrix(mRot);
      ellipsoidMesh.scale.set(
        Math.max(0.03, radii[0] * 0.22),
        Math.max(0.03, radii[1] * 0.22),
        Math.max(0.03, radii[2] * 0.22)
      );
    };

    // Initial pose render
    applyRobotPose(ikResult.jointsDeg);

    // Wave 9 60 FPS Animation Loop with visibilitychange + IntersectionObserver + clamped dt
    let animId = 0;
    let isRunning = false;
    let isTabHidden = document.hidden;
    let isInView = true;
    let lastTs = performance.now();
    let sweepTime = trajectory.durationS * 0.42;
    let fpsSampleStart = lastTs;
    let fpsFrameCount = 0;

    const updateTelemetryBadge = (text: string) => {
      if (fpsRef.current) fpsRef.current.textContent = text;
    };

    const animate = (now: number) => {
      if (!isRunning) return;
      animId = requestAnimationFrame(animate);

      const rawDt = Math.max(0, (now - lastTs) / 1000);
      const dt = Math.min(rawDt, 0.05);
      lastTs = now;

      // Smooth exponential camera preset lerp
      if (camTransitioningRef.current) {
        const alpha = 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(camTargetPosRef.current, alpha);
        controls.target.lerp(camTargetLookRef.current, alpha);
        if (
          camera.position.distanceTo(camTargetPosRef.current) < 0.006 &&
          controls.target.distanceTo(camTargetLookRef.current) < 0.006
        ) {
          camTransitioningRef.current = false;
        }
      }

      const canAnimate = !pausedRef.current && !reducedMotionRef.current;
      if (canAnimate && playbackModeRef.current === 'sweep' && trajectory.waypoints.length >= 2) {
        sweepTime += dt;
        const cycle = Math.max(0.2, trajectory.durationS);
        const rawMod = ((sweepTime % (cycle * 2)) + cycle * 2) % (cycle * 2);
        const pingPong = rawMod / cycle;
        const phase = Math.max(0, Math.min(1, pingPong <= 1 ? pingPong : 2 - pingPong));
        const maxIdx = trajectory.waypoints.length - 1;
        const fIdx = phase * maxIdx;
        const i0 = Math.max(0, Math.min(maxIdx, Math.floor(fIdx)));
        const i1 = Math.min(maxIdx, i0 + 1);
        const frac = fIdx - i0;
        const q0 = trajectory.waypoints[i0].jointsDeg;
        const q1 = trajectory.waypoints[i1].jointsDeg;
        const interpQ = [
          q0[0] + (q1[0] - q0[0]) * frac,
          q0[1] + (q1[1] - q0[1]) * frac,
          q0[2] + (q1[2] - q0[2]) * frac,
          q0[3] + (q1[3] - q0[3]) * frac,
          q0[4] + (q1[4] - q0[4]) * frac,
          q0[5] + (q1[5] - q0[5]) * frac,
        ];
        applyRobotPose(interpQ);
        if (hudSweepRef.current) {
          hudSweepRef.current.textContent = `T+${(phase * cycle).toFixed(2)}s / ${cycle.toFixed(1)}s`;
        }
      } else {
        applyRobotPose(ikResult.jointsDeg);
      }

      // Gentle beacon pulse
      if (canAnimate) {
        tgtCore.rotation.y += dt * 1.4;
        laserHalo.rotation.z += dt * 2.2;
      }

      controls.update();
      renderer.render(scene, camera);

      fpsFrameCount += 1;
      const sampleElapsed = now - fpsSampleStart;
      if (sampleElapsed >= 500) {
        const fps = Math.round((fpsFrameCount * 1000) / sampleElapsed);
        const frameMs = sampleElapsed / Math.max(1, fpsFrameCount);
        const modeTag = pausedRef.current ? 'PAUSED' : reducedMotionRef.current ? 'REDUCED' : 'LIVE';
        updateTelemetryBadge(`${fps} FPS | ${frameMs.toFixed(1)}ms | ${modeTag}`);
        fpsSampleStart = now;
        fpsFrameCount = 0;
      }
    };

    const startLoop = () => {
      if (isRunning || isTabHidden || !isInView) return;
      isRunning = true;
      lastTs = performance.now();
      fpsSampleStart = lastTs;
      fpsFrameCount = 0;
      animId = requestAnimationFrame(animate);
    };

    const stopLoop = () => {
      if (!isRunning) return;
      isRunning = false;
      cancelAnimationFrame(animId);
      animId = 0;
      updateTelemetryBadge('0 FPS | IDLE');
    };

    const handleVisibilityChange = () => {
      isTabHidden = document.hidden;
      if (isTabHidden) stopLoop();
      else startLoop();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInView = entry.isIntersecting;
          if (!isInView) stopLoop();
          else startLoop();
        },
        { threshold: 0.05 }
      );
      observer.observe(container);
    }

    startLoop();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 470;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      observer?.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', handleControlStart);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      stopLoop();
      controls.dispose();
      disposeThreeScene(scene);
      renderer.dispose();
      container.replaceChildren();
    };
  }, [input, ikResult, trajectory]);

  const singClass = `status-${ikResult.manipulability.singularityStatus}`;

  return (
    <section className="rob-card rob-viewport-card" aria-label={t.viewport.title}>
      <div className="rob-viewport-toolbar">
        <div>
          <h2 className="rob-card-title">{t.viewport.title}</h2>
          <p className="rob-card-sub">{t.viewport.subtitle}</p>
        </div>
        <div className="rob-btn-group">
          <div className="stage-telemetry-pill" aria-label="WebGL Frame Telemetry">
            <span className={`telemetry-dot ${paused ? 'paused' : 'live'}`} />
            <span ref={fpsRef}>{paused ? '0 FPS | PAUSED' : '60 FPS | 16.7ms | LIVE'}</span>
          </div>
          <button
            type="button"
            className={`rob-tool-btn ${cameraPreset === 'cell' ? 'active' : ''}`}
            onClick={() => triggerCameraPreset('cell')}
          >
            {t.viewport.camCell}
          </button>
          <button
            type="button"
            className={`rob-tool-btn ${cameraPreset === 'wrist' ? 'active' : ''}`}
            onClick={() => triggerCameraPreset('wrist')}
          >
            {t.viewport.camWrist}
          </button>
          <button
            type="button"
            className={`rob-tool-btn ${cameraPreset === 'top' ? 'active' : ''}`}
            onClick={() => triggerCameraPreset('top')}
          >
            {t.viewport.camTop}
          </button>
          <button
            type="button"
            className={`rob-tool-btn emerald ${playbackMode === 'sweep' ? 'active' : ''}`}
            onClick={() => setPlaybackMode((m) => (m === 'sweep' ? 'target' : 'sweep'))}
          >
            {playbackMode === 'sweep' ? t.viewport.modeSweep : t.viewport.modeTarget}
          </button>
          <button type="button" className="rob-tool-btn" onClick={onTogglePaused} aria-pressed={paused}>
            {paused ? t.viewport.resume : t.viewport.pause}
          </button>
          <button type="button" className="rob-tool-btn" onClick={onResetCamera}>
            {t.viewport.resetCam}
          </button>
        </div>
      </div>

      <div className="rob-waypoint-strip">
        <span className="rob-preset-label">{t.viewport.waypointsLabel}:</span>
        {SELECTABLE_WAYPOINTS.map((wp) => (
          <button
            key={wp.id}
            type="button"
            className="rob-preset-btn"
            title={`(${wp.position[0].toFixed(2)}, ${wp.position[1].toFixed(2)}, ${wp.position[2].toFixed(2)}m)`}
            onClick={() => {
              setPlaybackMode('target');
              onSelectWaypoint(wp);
            }}
          >
            {t.viewport.waypoints[wp.id]}
          </button>
        ))}
      </div>

      <div className="rob-canvas-stage">
        {webglFailed ? (
          <svg
            viewBox="0 0 800 470"
            className="rob-canvas-mount"
            role="img"
            aria-label={t.viewport.fallbackBanner}
          >
            <rect width="800" height="470" fill="#F3F6FB" />
            <line x1="60" y1="390" x2="740" y2="390" stroke="#94A3B8" strokeWidth="2" />
            <rect x="210" y="362" width="84" height="28" rx="4" fill="#1E293B" />
            <line x1="252" y1="362" x2="310" y2="218" stroke="#CBD5E1" strokeWidth="18" strokeLinecap="round" />
            <line x1="310" y1="218" x2="486" y2="236" stroke="#E2E8F0" strokeWidth="14" strokeLinecap="round" />
            <line x1="486" y1="236" x2="544" y2="294" stroke="#94A3B8" strokeWidth="10" strokeLinecap="round" />
            <circle cx="252" cy="340" r="14" fill="#2563EB" />
            <circle cx="310" cy="218" r="14" fill="#2563EB" />
            <circle cx="486" cy="236" r="12" fill="#2563EB" />
            <circle cx="544" cy="294" r="10" fill="#059669" />
            <circle cx="430" cy="316" r="46" fill="#EA580C" fillOpacity="0.32" stroke="#EA580C" strokeWidth="2" />
            <path d="M 330 310 Q 430 165 552 292" fill="none" stroke="#2563EB" strokeWidth="3.5" strokeDasharray="6 4" />
            <text x="48" y="42" fill="#0F172A" fontFamily="monospace" fontSize="14" fontWeight="700">
              {t.viewport.fallbackBanner}
            </text>
          </svg>
        ) : (
          <div ref={mountRef} className="rob-canvas-mount" data-testid="robotics-3d-mount" />
        )}

        <div className="rob-hud-top-left">
          <div className={`rob-hud-pill ${singClass}`}>
            <span>
              {t.singularityLabels[ikResult.manipulability.singularityStatus]} | w ={' '}
              {ikResult.manipulability.yoshikawaW.toFixed(4)} | k ={' '}
              {ikResult.manipulability.conditionNumber.toFixed(1)}
            </span>
          </div>
          <div className="rob-hud-pill">
            <span ref={hudSweepRef}>
              {playbackMode === 'sweep'
                ? `T+0.00s / ${trajectory.durationS.toFixed(1)}s`
                : `TCP (${ikResult.endEffectorPosition[0].toFixed(3)}, ${ikResult.endEffectorPosition[1].toFixed(3)}, ${ikResult.endEffectorPosition[2].toFixed(3)})m`}
            </span>
          </div>
        </div>

        <div className="rob-hud-bottom">
          <div className="rob-legend-bar">
            <span className="rob-swatch">
              <span className="rob-swatch-dot" style={{ background: '#2563EB' }} />
              {t.viewport.legendArm}
            </span>
            <span className="rob-swatch">
              <span className="rob-swatch-dot" style={{ background: '#059669' }} />
              {t.viewport.legendLaser}
            </span>
            <span className="rob-swatch">
              <span className="rob-swatch-dot" style={{ background: '#EA580C' }} />
              {t.viewport.legendObstacle}
            </span>
            <span className="rob-swatch">
              <span className="rob-swatch-dot" style={{ background: '#1D4ED8' }} />
              {t.viewport.legendRibbon}
            </span>
          </div>
          <div className="rob-hud-pill">{t.viewport.dragHint}</div>
        </div>
      </div>
    </section>
  );
};

export default Robotics3DViewport;
