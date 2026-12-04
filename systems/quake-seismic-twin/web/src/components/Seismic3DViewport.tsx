import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  BuildingIsolationResult,
  EarlyWarningResult,
  RuptureResult,
  SeismicScenarioInput,
} from '../engine/seismicPhysics';
import type { Translations } from '../i18n/translations';

type CameraPreset = 'basin' | 'fault' | 'skyline';

interface Seismic3DViewportProps {
  input: SeismicScenarioInput;
  rupture: RuptureResult;
  eew: EarlyWarningResult;
  isolation: BuildingIsolationResult;
  paused: boolean;
  onTogglePaused: () => void;
  onSetPaused: (next: boolean) => void;
  resetCameraToken: number;
  onResetCamera: () => void;
  t: Translations;
}

function getCameraPose(
  preset: CameraPreset,
  stationX: number
): { pos: [number, number, number]; target: [number, number, number] } {
  if (preset === 'fault') {
    return {
      pos: [-10.2, 5.2, 11.4],
      target: [EPICENTER_X + 0.8, -1.3, 0.0],
    };
  }
  if (preset === 'skyline') {
    return {
      pos: [stationX + 4.4, 4.2, 7.2],
      target: [stationX, 2.0, 0.0],
    };
  }
  return {
    pos: [10.8, 10.6, 16.4],
    target: [0.6, 0.8, 0.0],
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

function mapStationX(epicentralDistanceKm: number): number {
  // Epicenter sits at x = -5.4; station maps smoothly from x = 0.8 to x = 7.4
  const norm = Math.min(1, Math.max(0, (epicentralDistanceKm - 5) / 195));
  return 1.0 + norm * 6.2;
}

const EPICENTER_X = -5.4;

function buildTowerMeshGroup(
  stories: number,
  isIsolated: boolean
): {
  root: THREE.Group;
  floors: THREE.Mesh[];
  frameBars: THREE.Mesh[];
  bearings: THREE.Mesh[];
  superstructure: THREE.Group;
} {
  const root = new THREE.Group();
  const superstructure = new THREE.Group();
  const floors: THREE.Mesh[] = [];
  const frameBars: THREE.Mesh[] = [];
  const bearings: THREE.Mesh[] = [];

  const visualFloors = Math.min(14, Math.max(4, Math.round(stories * 0.72)));
  const floorH = 0.34;
  const width = 1.45;
  const depth = 1.45;

  if (isIsolated) {
    // Concrete seismic moat base rim
    const moatMat = new THREE.MeshStandardMaterial({
      color: 0x334e4a,
      roughness: 0.75,
      metalness: 0.15,
    });
    const moatMesh = new THREE.Mesh(new THREE.BoxGeometry(width + 0.55, 0.12, depth + 0.55), moatMat);
    moatMesh.position.y = 0.06;
    root.add(moatMesh);

    // 4 Lead-Rubber Bearing (LRB) isolator cylinders with amber lead core band
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.55,
      metalness: 0.25,
    });
    const leadBandMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.35,
      metalness: 0.6,
    });
    const offsets = [
      [-0.48, -0.48],
      [0.48, -0.48],
      [-0.48, 0.48],
      [0.48, 0.48],
    ];
    for (const [bx, bz] of offsets) {
      const bearing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.28, 16), rubberMat);
      bearing.position.set(bx, 0.24, bz);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.06, 16), leadBandMat);
      bearing.add(ring);
      root.add(bearing);
      bearings.push(bearing);
    }
    superstructure.position.y = 0.38;
  } else {
    // Fixed-base concrete pedestal anchored straight into soil
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.85,
      metalness: 0.08,
    });
    const ped = new THREE.Mesh(new THREE.BoxGeometry(width + 0.32, 0.2, depth + 0.32), pedMat);
    ped.position.y = 0.1;
    root.add(ped);
    superstructure.position.y = 0.2;
  }

  const slabColor = isIsolated ? 0x0f766e : 0x334155;
  const glassColor = isIsolated ? 0xcdf0ea : 0xfce7eb;

  for (let i = 0; i < visualFloors; i++) {
    const floorGroup = new THREE.Mesh(
      new THREE.BoxGeometry(width, floorH * 0.82, depth),
      new THREE.MeshStandardMaterial({
        color: glassColor,
        roughness: 0.35,
        metalness: 0.12,
        transparent: true,
        opacity: 0.92,
      })
    );
    floorGroup.position.y = i * floorH + floorH * 0.5;

    const slabBand = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.08, 0.085, depth + 0.08),
      new THREE.MeshStandardMaterial({
        color: slabColor,
        roughness: 0.42,
        metalness: 0.2,
      })
    );
    slabBand.position.y = floorH * 0.41;
    floorGroup.add(slabBand);
    frameBars.push(slabBand);

    superstructure.add(floorGroup);
    floors.push(floorGroup);
  }

  // Roof observatory beacon cap (positioned in local coordinates of top floor)
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.56, 0.14, depth * 0.56),
    new THREE.MeshStandardMaterial({
      color: isIsolated ? 0x0f766e : 0xe11d48,
      roughness: 0.38,
      metalness: 0.3,
    })
  );
  roofCap.position.y = floorH * 0.52;
  floors[floors.length - 1].add(roofCap);

  root.add(superstructure);
  return { root, floors, frameBars, bearings, superstructure };
}

export const Seismic3DViewport: React.FC<Seismic3DViewportProps> = ({
  input,
  rupture,
  eew,
  isolation,
  paused,
  onTogglePaused,
  onSetPaused,
  resetCameraToken,
  onResetCamera,
  t,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsRef = useRef<HTMLSpanElement | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('basin');
  const [webglFailed, setWebglFailed] = useState(false);
  const [clockS, setClockS] = useState<number>(() => Number((eew.sArrivalS + 0.9).toFixed(1)));

  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const presetRef = useRef<CameraPreset>(cameraPreset);
  presetRef.current = cameraPreset;

  const reducedMotionRef = useRef(false);
  const simClockRef = useRef<number>(eew.sArrivalS + 0.9);
  const cameraRequestRef = useRef<CameraPreset | null>(null);

  const stationX = useMemo(
    () => mapStationX(input.epicentralDistanceKm),
    [input.epicentralDistanceKm]
  );

  // Sync smooth exponential camera transitions when preset changes
  const handleSelectCamera = (preset: CameraPreset) => {
    setCameraPreset(preset);
    cameraRequestRef.current = preset;
  };

  useEffect(() => {
    if (resetCameraToken > 0) {
      setCameraPreset('basin');
      presetRef.current = 'basin';
      cameraRequestRef.current = 'basin';
    }
  }, [resetCameraToken]);

  useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
    if (!mq) return;
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener?.('change', onChange);
    return () => {
      mq.removeEventListener?.('change', onChange);
    };
  }, []);

  const handleReplay = () => {
    simClockRef.current = 0.0;
    setClockS(0.0);
    onSetPaused(false);
  };

  useEffect(() => {
    // Keep simulation visually engaging when scenario changes
    simClockRef.current = eew.sArrivalS + 0.9;
    setClockS(Number(simClockRef.current.toFixed(1)));
  }, [eew.sArrivalS, input.eventName]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    setWebglFailed(false);
    const width = container.clientWidth || 720;
    const height = container.clientHeight || 460;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef5f3);
    scene.fog = new THREE.Fog(0xeef5f3, 34, 72);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 160);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 6.5;
    controls.maxDistance = 38;

    const initialPose = getCameraPose(presetRef.current, stationX);
    camera.position.set(...initialPose.pos);
    controls.target.set(...initialPose.target);
    controls.update();

    const desiredCamPos = new THREE.Vector3(...initialPose.pos);
    const desiredTarget = new THREE.Vector3(...initialPose.target);
    let camTransitioning = false;

    controls.addEventListener('start', () => {
      camTransitioning = false;
    });

    // Bright Observatory Daylight Lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbdad5, 1.15);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfffdf8, 1.35);
    dirLight.position.set(14, 22, 12);
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0xc7d2fe, 0.45);
    rimLight.position.set(-16, 8, -10);
    scene.add(rimLight);

    // Stratified 3D Geological Basin Cutaway
    const basinGroup = new THREE.Group();
    const soilTint = input.vs30Ms < 300 ? 0xd9e8e2 : input.vs30Ms < 650 ? 0xdce6e0 : 0xd3ddd9;

    const topAlluvium = new THREE.Mesh(
      new THREE.BoxGeometry(22.0, 0.55, 13.0),
      new THREE.MeshStandardMaterial({ color: soilTint, roughness: 0.88, metalness: 0.04 })
    );
    topAlluvium.position.y = -0.28;
    basinGroup.add(topAlluvium);

    const midSediment = new THREE.Mesh(
      new THREE.BoxGeometry(22.0, 1.35, 13.0),
      new THREE.MeshStandardMaterial({ color: 0xddd6c7, roughness: 0.92, metalness: 0.02 })
    );
    midSediment.position.y = -1.23;
    basinGroup.add(midSediment);

    const deepBedrock = new THREE.Mesh(
      new THREE.BoxGeometry(22.0, 2.3, 13.0),
      new THREE.MeshStandardMaterial({ color: 0xb6c5c0, roughness: 0.95, metalness: 0.05 })
    );
    deepBedrock.position.y = -3.05;
    basinGroup.add(deepBedrock);

    const gridHelper = new THREE.GridHelper(22, 22, 0x99bab1, 0xcde0da);
    gridHelper.position.y = 0.015;
    gridHelper.scale.z = 13 / 22;
    basinGroup.add(gridHelper);
    scene.add(basinGroup);

    // Dipping Tectonic Fault Plane & Rupture Trace
    const faultDipRad =
      input.faultType === 'reverse'
        ? THREE.MathUtils.degToRad(36)
        : input.faultType === 'normal'
          ? THREE.MathUtils.degToRad(56)
          : THREE.MathUtils.degToRad(86);

    const faultLenScene = Math.min(11.4, Math.max(4.5, (input.faultLengthKm / 320) * 10.5 + 3.6));
    const faultPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, faultLenScene),
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        transparent: true,
        opacity: 0.24,
        roughness: 0.4,
        side: THREE.DoubleSide,
      })
    );
    faultPlane.rotation.y = Math.PI / 2;
    faultPlane.rotation.z = Math.PI / 2 - faultDipRad;
    faultPlane.position.set(EPICENTER_X, -2.0, 0);
    scene.add(faultPlane);

    // Surface fault rupture scar line
    const ruptureTrace = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.05, faultLenScene),
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0x92400e,
        emissiveIntensity: 0.35,
      })
    );
    ruptureTrace.position.set(EPICENTER_X, 0.03, 0);
    scene.add(ruptureTrace);

    // Hypocenter Orb inside Crust & Epicenter Target Beacon
    const scaledDepthY = -Math.min(3.8, Math.max(0.7, (input.focalDepthKm / 60) * 3.4 + 0.5));
    const hypocenterOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 24, 24),
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0xd97706,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      })
    );
    hypocenterOrb.position.set(EPICENTER_X, scaledDepthY, 0);
    scene.add(hypocenterOrb);

    const focalColumn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, Math.abs(scaledDepthY), 10),
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        transparent: true,
        opacity: 0.7,
      })
    );
    focalColumn.position.set(EPICENTER_X, scaledDepthY * 0.5, 0);
    scene.add(focalColumn);

    const epicenterMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.48, 32),
      new THREE.MeshBasicMaterial({ color: 0xd97706, side: THREE.DoubleSide })
    );
    epicenterMarker.rotation.x = -Math.PI / 2;
    epicenterMarker.position.set(EPICENTER_X, 0.045, 0);
    scene.add(epicenterMarker);

    // Animated Expanding P-Wave (Indigo #4F46E5) & S-Wave (Coral #E11D48) Concentric Rings
    const makeWaveRing = (color: number, innerRatio: number, opacity: number, yPos: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(innerRatio, 1.0, 96), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(EPICENTER_X, yPos, 0);
      scene.add(mesh);
      return { mesh, mat };
    };

    const pWavePrimary = makeWaveRing(0x4f46e5, 0.965, 0.92, 0.09);
    const pWaveTrail = makeWaveRing(0x6366f1, 0.98, 0.42, 0.085);
    const sWavePrimary = makeWaveRing(0xe11d48, 0.94, 0.92, 0.105);
    const sWaveTrail = makeWaveRing(0xf43f5e, 0.975, 0.46, 0.095);

    // Station Pad + Side-by-Side Fixed-Base vs Base-Isolated Towers
    const padMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.08, 6.2),
      new THREE.MeshStandardMaterial({ color: 0xe2ece9, roughness: 0.8 })
    );
    padMesh.position.set(stationX, 0.04, 0);
    scene.add(padMesh);

    const fixedTower = buildTowerMeshGroup(input.stories, false);
    fixedTower.root.position.set(stationX, 0.06, 1.55);
    scene.add(fixedTower.root);

    const isolatedTower = buildTowerMeshGroup(input.stories, true);
    isolatedTower.root.position.set(stationX, 0.06, -1.55);
    scene.add(isolatedTower.root);

    // Distance Vector Beam from Epicenter to Station
    const spanDist = stationX - EPICENTER_X;
    const rayLine = new THREE.Mesh(
      new THREE.BoxGeometry(spanDist, 0.025, 0.06),
      new THREE.MeshBasicMaterial({ color: 0x0f766e, transparent: true, opacity: 0.45 })
    );
    rayLine.position.set(EPICENTER_X + spanDist * 0.5, 0.03, 0);
    scene.add(rayLine);

    const stationDistScene = Math.max(1.5, stationX - EPICENTER_X);
    const sceneKmPerUnit = Math.max(1.0, input.epicentralDistanceKm / stationDistScene);
    const loopDurationS = Math.max(eew.sArrivalS + 14.0, 22.0);

    const fixedCoral = new THREE.Color(0xe11d48);
    const fixedSlate = new THREE.Color(0x334155);
    const workingColor = new THREE.Color();

    let animId = 0;
    let isRunning = false;
    let isTabHidden = document.hidden;
    let isInView = true;
    let lastTs = performance.now();
    let uiSyncAccum = 0;
    let fpsSampleStart = lastTs;
    let fpsFrameCount = 0;

    const updateTelemetryBadge = (text: string) => {
      if (fpsRef.current) {
        fpsRef.current.textContent = text;
      }
    };

    const animate = (now: number) => {
      if (!isRunning || document.hidden || !isInView) {
        isRunning = false;
        return;
      }
      animId = requestAnimationFrame(animate);
      const delta = Math.max(0, (now - lastTs) / 1000);
      lastTs = now;
      const dt = Math.min(delta, 0.05);

      if (cameraRequestRef.current) {
        const nextPose = getCameraPose(cameraRequestRef.current, stationX);
        desiredCamPos.set(...nextPose.pos);
        desiredTarget.set(...nextPose.target);
        camTransitioning = true;
        cameraRequestRef.current = null;
      }

      if (camTransitioning) {
        const alpha = reducedMotionRef.current ? 1 : 1 - Math.exp(-6.5 * dt);
        camera.position.lerp(desiredCamPos, alpha);
        controls.target.lerp(desiredTarget, alpha);
        if (
          camera.position.distanceToSquared(desiredCamPos) < 0.0004 &&
          controls.target.distanceToSquared(desiredTarget) < 0.0004
        ) {
          camera.position.copy(desiredCamPos);
          controls.target.copy(desiredTarget);
          camTransitioning = false;
        }
      }

      const motionScale = reducedMotionRef.current ? 0.2 : 1.0;
      if (!pausedRef.current) {
        simClockRef.current = (simClockRef.current + dt * 2.15 * motionScale) % loopDurationS;
        uiSyncAccum += dt;
        if (uiSyncAccum >= 0.12) {
          uiSyncAccum = 0;
          setClockS(Number(simClockRef.current.toFixed(1)));
        }
      }

      const tSim = simClockRef.current;

      // Pulse hypocenter orb
      const hypoPulse = reducedMotionRef.current ? 1.0 : 1 + 0.14 * Math.sin(now * 0.006);
      hypocenterOrb.scale.setScalar(hypoPulse);

      // Update P-wave and S-wave wavefront radii from physical velocities
      const pRadiusScene = Math.max(0.25, (tSim * input.vpKmS) / sceneKmPerUnit);
      const sRadiusScene = Math.max(0.2, (tSim * input.vsKmS) / sceneKmPerUnit);

      const updateRing = (
        ring: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial },
        radius: number,
        maxRadius: number,
        baseOpacity: number
      ) => {
        if (radius > maxRadius || radius < 0.22) {
          ring.mesh.visible = false;
          return;
        }
        ring.mesh.visible = true;
        ring.mesh.scale.set(radius, radius, 1);
        const fade = Math.max(0.12, 1 - radius / maxRadius);
        ring.mat.opacity = baseOpacity * fade;
      };

      const maxRingR = 16.5;
      updateRing(pWavePrimary, pRadiusScene, maxRingR, 0.92);
      updateRing(pWaveTrail, Math.max(0.2, pRadiusScene - 0.85), maxRingR, 0.42);
      updateRing(sWavePrimary, sRadiusScene, maxRingR, 0.95);
      updateRing(sWaveTrail, Math.max(0.2, sRadiusScene - 1.15), maxRingR, 0.48);

      // Animate Fixed-Base vs Base-Isolated Building Structural Sway
      const pArrived = tSim >= eew.pArrivalS;
      const sArrived = tSim >= eew.sArrivalS;

      let groundShakeFixed = 0;
      let bearingGlide = 0;
      let superDriftIso = 0;

      const intensityScale = Math.min(1.35, Math.max(0.32, rupture.pgaG * 2.1));

      if (pArrived && !sArrived) {
        const tauP = tSim - eew.pArrivalS;
        const pTremor = Math.sin(tauP * 19.0) * Math.exp(-tauP * 0.18) * 0.055 * intensityScale;
        groundShakeFixed = pTremor;
        bearingGlide = pTremor * 0.3;
        superDriftIso = pTremor * 0.25;
      } else if (sArrived) {
        const tauS = tSim - eew.sArrivalS;
        const envS = (1 - Math.exp(-tauS * 3.0)) * Math.exp(-tauS * 0.12);
        const omegaFixed = (2 * Math.PI) / Math.max(0.35, isolation.fixedPeriodS);
        const omegaIso = (2 * Math.PI) / Math.max(1.8, isolation.isolatedPeriodS);

        groundShakeFixed = Math.sin(tauS * omegaFixed * 1.15) * envS * 0.58 * intensityScale;
        bearingGlide = Math.sin(tauS * omegaIso * 1.15) * envS * 0.34 * intensityScale;
        const driftScale = Math.max(0.15, 1 - isolation.driftReductionPct / 100);
        superDriftIso = Math.sin(tauS * omegaIso * 1.15) * envS * 0.58 * intensityScale * driftScale;
      }

      // Fixed-Base floors flex aggressively along cantilever mode shape
      const nFixed = fixedTower.floors.length;
      const stressRatio = Math.min(1, Math.abs(groundShakeFixed) * 2.1);
      for (let i = 0; i < nFixed; i++) {
        const phi = Math.sin((0.5 * Math.PI * (i + 1)) / nFixed);
        fixedTower.floors[i].position.x = groundShakeFixed * phi;
        fixedTower.floors[i].rotation.z = -groundShakeFixed * 0.16 * phi;
        const mat = fixedTower.frameBars[i].material as THREE.MeshStandardMaterial;
        workingColor.copy(fixedSlate).lerp(fixedCoral, stressRatio);
        mat.color.copy(workingColor);
      }

      // Base-Isolated tower glides smoothly on LRB bearings with minimal inter-story distortion
      isolatedTower.superstructure.position.x = bearingGlide;
      for (const bearing of isolatedTower.bearings) {
        bearing.rotation.z = -bearingGlide * 0.65;
      }
      const nIso = isolatedTower.floors.length;
      for (let i = 0; i < nIso; i++) {
        const phi = Math.sin((0.5 * Math.PI * (i + 1)) / nIso);
        isolatedTower.floors[i].position.x = superDriftIso * phi;
        isolatedTower.floors[i].rotation.z = -superDriftIso * 0.04 * phi;
      }

      controls.update();
      renderer.render(scene, camera);

      fpsFrameCount += 1;
      const sampleElapsed = now - fpsSampleStart;
      if (sampleElapsed >= 500) {
        const fps = Math.round((fpsFrameCount * 1000) / sampleElapsed);
        const frameMs = sampleElapsed / Math.max(1, fpsFrameCount);
        const modeTag = pausedRef.current ? 'PAUSED' : reducedMotionRef.current ? 'REDUCED' : 'LIVE';
        updateTelemetryBadge(`${fps} FPS · ${frameMs.toFixed(1)}ms · ${modeTag}`);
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
      updateTelemetryBadge('0 FPS · IDLE');
    };

    const handleVisibilityChange = () => {
      isTabHidden = document.hidden;
      if (isTabHidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInView = entry.isIntersecting;
          if (!isInView) {
            stopLoop();
          } else {
            startLoop();
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(container);
    }

    startLoop();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      observer?.disconnect();
      window.removeEventListener('resize', handleResize);
      stopLoop();
      controls.dispose();
      disposeThreeScene(scene);
      renderer.dispose();
      container.replaceChildren();
    };
  }, [
    input.epicentralDistanceKm,
    input.faultLengthKm,
    input.faultType,
    input.focalDepthKm,
    input.stories,
    input.vpKmS,
    input.vs30Ms,
    input.vsKmS,
    stationX,
    eew.pArrivalS,
    eew.sArrivalS,
    rupture.pgaG,
    isolation.fixedPeriodS,
    isolation.isolatedPeriodS,
    isolation.driftReductionPct,
  ]);

  const stationStatus =
    clockS >= eew.sArrivalS
      ? { cls: 'status-s', label: t.viewport.stationStatusS }
      : clockS >= eew.pArrivalS
        ? { cls: 'status-p', label: t.viewport.stationStatusP }
        : { cls: 'status-waiting', label: t.viewport.stationStatusWaiting };

  return (
    <section className="obs-card obs-viewport-card" aria-label={t.viewport.title}>
      <div className="obs-viewport-toolbar">
        <div>
          <h2 className="obs-card-title">{t.viewport.title}</h2>
          <p className="obs-card-sub">{t.viewport.subtitle}</p>
        </div>
        <div className="obs-btn-group">
          <div className="stage-telemetry-pill" aria-label="WebGL Frame Telemetry">
            <span className={`telemetry-dot ${paused ? 'paused' : 'live'}`} />
            <span ref={fpsRef}>
              {paused ? '0 FPS · PAUSED' : '60 FPS · 16.7ms · LIVE'}
            </span>
          </div>
          <button
            type="button"
            className={`obs-tool-btn ${cameraPreset === 'basin' ? 'active' : ''}`}
            onClick={() => handleSelectCamera('basin')}
          >
            {t.viewport.camBasin}
          </button>
          <button
            type="button"
            className={`obs-tool-btn ${cameraPreset === 'fault' ? 'active' : ''}`}
            onClick={() => handleSelectCamera('fault')}
          >
            {t.viewport.camFault}
          </button>
          <button
            type="button"
            className={`obs-tool-btn ${cameraPreset === 'skyline' ? 'active' : ''}`}
            onClick={() => handleSelectCamera('skyline')}
          >
            {t.viewport.camSkyline}
          </button>
          <button type="button" className="obs-tool-btn" onClick={onTogglePaused} aria-pressed={paused}>
            {paused ? t.viewport.resume : t.viewport.pause}
          </button>
          <button type="button" className="obs-tool-btn" onClick={onResetCamera}>
            {t.viewport.resetCam}
          </button>
          <button type="button" className="obs-tool-btn primary" onClick={handleReplay}>
            {t.viewport.replay}
          </button>
        </div>
      </div>

      <div className="obs-canvas-stage">
        {webglFailed ? (
          <svg
            viewBox="0 0 800 460"
            className="obs-canvas-mount"
            role="img"
            aria-label={t.viewport.fallbackBanner}
          >
            <rect width="800" height="460" fill="#EFF6F4" />
            <rect x="40" y="250" width="720" height="42" fill="#D9E8E2" stroke="#99BAB1" />
            <rect x="40" y="292" width="720" height="58" fill="#DDD6C7" stroke="#B6C5C0" />
            <rect x="40" y="350" width="720" height="72" fill="#B6C5C0" stroke="#99BAB1" />
            <line x1="210" y1="250" x2="250" y2="415" stroke="#D97706" strokeWidth="4" />
            <circle cx="232" cy="340" r="12" fill="#D97706" />
            <ellipse cx="210" cy="252" rx="185" ry="42" fill="none" stroke="#4F46E5" strokeWidth="3" />
            <ellipse cx="210" cy="252" rx="115" ry="26" fill="none" stroke="#E11D48" strokeWidth="4" />
            <rect x="520" y="135" width="54" height="115" fill="#FCE7EB" stroke="#E11D48" strokeWidth="2.5" />
            <rect x="615" y="130" width="54" height="108" fill="#CDF0EA" stroke="#0F766E" strokeWidth="2.5" />
            <rect x="612" y="238" width="60" height="12" fill="#1E293B" />
            <text x="56" y="42" fill="#0F1F1D" fontFamily="monospace" fontSize="14" fontWeight="700">
              {t.viewport.fallbackBanner}
            </text>
            <text x="515" y="122" fill="#9F1239" fontFamily="monospace" fontSize="11" fontWeight="700">
              {t.viewport.fixedTower}
            </text>
            <text x="605" y="118" fill="#0F766E" fontFamily="monospace" fontSize="11" fontWeight="700">
              {t.viewport.isolatedTower}
            </text>
          </svg>
        ) : (
          <div ref={mountRef} className="obs-canvas-mount" data-testid="seismic-3d-mount" />
        )}

        <div className="obs-hud-top-left">
          <div className={`obs-hud-pill ${stationStatus.cls}`}>
            <span>{stationStatus.label}</span>
          </div>
          <div className="obs-hud-pill">
            <span>
              {t.viewport.waveClock}: T+{clockS.toFixed(1)}s | P={eew.pArrivalS.toFixed(1)}s | S=
              {eew.sArrivalS.toFixed(1)}s
            </span>
          </div>
        </div>

        <div className="obs-hud-bottom">
          <div className="obs-legend-bar">
            <span className="obs-swatch">
              <span className="obs-swatch-dot" style={{ background: '#D97706' }} />
              {t.viewport.epicenterLabel}
            </span>
            <span className="obs-swatch">
              <span className="obs-swatch-dot" style={{ background: '#4F46E5' }} />
              {t.viewport.pWaveLabel}
            </span>
            <span className="obs-swatch">
              <span className="obs-swatch-dot" style={{ background: '#E11D48' }} />
              {t.viewport.sWaveLabel} / {t.viewport.fixedTower}
            </span>
            <span className="obs-swatch">
              <span className="obs-swatch-dot" style={{ background: '#0F766E' }} />
              {t.viewport.isolatedTower} (-{isolation.driftReductionPct.toFixed(1)}%)
            </span>
          </div>
          <div className="obs-hud-pill">{t.viewport.dragHint}</div>
        </div>
      </div>
    </section>
  );
};

export default Seismic3DViewport;
