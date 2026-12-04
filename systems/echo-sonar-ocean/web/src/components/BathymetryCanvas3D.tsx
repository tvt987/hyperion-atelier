import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  seabedDepthM,
  traceAcousticRays,
  type SitePreset,
} from "../engine/sonarAcoustics";
import type { TranslationBundle } from "../i18n/translations";

export type CameraPreset = "TRENCH" | "AUV_CHASE" | "TOP_DOWN";

interface BathymetryCanvas3DProps {
  sitePreset: SitePreset;
  auvAltitudeM: number;
  swathAngleDeg: number;
  auvSpeedMs: number;
  cameraPreset: CameraPreset;
  cameraResetSignal?: number;
  scanning: boolean;
  fpsPillRef?: RefObject<HTMLSpanElement | null>;
  t: TranslationBundle;
}

const WORLD_EXTENT_M = 1200;
const SCENE_SPAN = 26;
const METERS_TO_SCENE = SCENE_SPAN / WORLD_EXTENT_M;

function depthToSceneY(depthM: number): number {
  // Map deep trench (~3850m) near Y = -3.8 and hydrothermal seamount (~2450m) near Y = +2.8
  return ((3220 - depthM) / 1400) * 6.4;
}

function bathymetryColor(depthM: number): THREE.Color {
  // Abyssal trench (#09203F) -> Cyan (#06B6D4) -> Teal (#14B8A6) -> Amber (#F59E0B) -> Ridge Coral (#F43F5E)
  const norm = Math.max(0, Math.min(1, (3820 - depthM) / 1360));
  const c = new THREE.Color();
  if (norm < 0.28) {
    const f = norm / 0.28;
    c.setRGB(0.03 + f * 0.02, 0.14 + f * 0.28, 0.30 + f * 0.32);
  } else if (norm < 0.56) {
    const f = (norm - 0.28) / 0.28;
    c.setRGB(0.05 + f * 0.03, 0.42 + f * 0.30, 0.62 + f * 0.16);
  } else if (norm < 0.80) {
    const f = (norm - 0.56) / 0.24;
    c.setRGB(0.08 + f * 0.88, 0.72 - f * 0.10, 0.65 - f * 0.58);
  } else {
    const f = (norm - 0.80) / 0.20;
    c.setRGB(0.96, 0.62 - f * 0.37, 0.07 + f * 0.30);
  }
  return c;
}

export default function BathymetryCanvas3D({
  sitePreset,
  auvAltitudeM,
  swathAngleDeg,
  auvSpeedMs,
  cameraPreset,
  cameraResetSignal = 0,
  scanning,
  fpsPillRef,
  t,
}: BathymetryCanvas3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const paramsRef = useRef({
    sitePreset,
    auvAltitudeM,
    swathAngleDeg,
    auvSpeedMs,
    cameraPreset,
    cameraResetSignal,
    scanning,
  });
  paramsRef.current = {
    sitePreset,
    auvAltitudeM,
    swathAngleDeg,
    auvSpeedMs,
    cameraPreset,
    cameraResetSignal,
    scanning,
  };

  const fallbackProfile = useMemo(() => {
    const pts: Array<{ x: number; depth: number }> = [];
    for (let i = 0; i <= 48; i++) {
      const xm = -580 + (1160 * i) / 48;
      pts.push({ x: xm, depth: seabedDepthM(xm, 0, sitePreset) });
    }
    return pts;
  }, [sitePreset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(320, container.clientWidth || 860);
    const height = Math.max(320, container.clientHeight || 460);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x040d14, 1);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040d14);
    scene.fog = new THREE.FogExp2(0x040d14, 0.0155);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 200);
    camera.position.set(17.5, 11.2, 18.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxDistance = 52;
    controls.minDistance = 7;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.set(0, 0.3, 0);

    // Lighting: abyssal pelagic ambiance + directional bathymetric hillshade + hydrothermal glow
    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x04121f, 0.85);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xe0f2fe, 1.35);
    dirLight.position.set(14, 22, 12);
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x06b6d4, 0.75);
    rimLight.position.set(-16, 10, -14);
    scene.add(rimLight);

    const ventLight = new THREE.PointLight(0xf43f5e, 1.8, 16);
    ventLight.position.set(205 * METERS_TO_SCENE, 3.4, -35 * METERS_TO_SCENE);
    scene.add(ventLight);

    // 1. Bathymetric 3D Elevation Mesh + Contour Wireframe
    const segs = 72;
    const terrainGeo = new THREE.PlaneGeometry(SCENE_SPAN, SCENE_SPAN, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
      const sx = posAttr.getX(i);
      const sz = posAttr.getZ(i);
      const xm = sx / METERS_TO_SCENE;
      const ym = sz / METERS_TO_SCENE;
      const depth = seabedDepthM(xm, ym, sitePreset);
      posAttr.setY(i, depthToSceneY(depth));
      const col = bathymetryColor(depth);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    terrainGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.68,
      metalness: 0.12,
      flatShading: false,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    scene.add(terrainMesh);

    const wireGeo = terrainGeo.clone();
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    wireMesh.position.y = 0.03;
    scene.add(wireMesh);

    // Reference bathymetric base frame & ocean surface lid
    const baseGrid = new THREE.GridHelper(SCENE_SPAN + 2, 14, 0x0e4d6b, 0x0a2538);
    baseGrid.position.y = -4.25;
    scene.add(baseGrid);

    const surfaceGeo = new THREE.PlaneGeometry(SCENE_SPAN + 2, SCENE_SPAN + 2, 16, 16);
    surfaceGeo.rotateX(-Math.PI / 2);
    const surfaceMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.045,
      wireframe: true,
    });
    const surfaceLid = new THREE.Mesh(surfaceGeo, surfaceMat);
    surfaceLid.position.y = 8.4;
    scene.add(surfaceLid);

    // 2. Hydrothermal Vent Plume Particles
    const plumeCount = 90;
    const plumePositions = new Float32Array(plumeCount * 3);
    const plumeCenterX =
      sitePreset === "MARIANA_HYDROTHERMAL"
        ? 205 * METERS_TO_SCENE
        : sitePreset === "MID_ATLANTIC_RIDGE"
        ? 0
        : -60 * METERS_TO_SCENE;
    const plumeCenterZ =
      sitePreset === "MARIANA_HYDROTHERMAL" ? -35 * METERS_TO_SCENE : 0;
    const plumeBaseY = depthToSceneY(
      seabedDepthM(
        plumeCenterX / METERS_TO_SCENE,
        plumeCenterZ / METERS_TO_SCENE,
        sitePreset
      )
    );
    for (let i = 0; i < plumeCount; i++) {
      const h = (i / plumeCount) * 4.4;
      const spread = 0.25 + h * 0.22;
      const ang = i * 2.39996;
      plumePositions[i * 3] = plumeCenterX + Math.cos(ang) * spread;
      plumePositions[i * 3 + 1] = plumeBaseY + h;
      plumePositions[i * 3 + 2] = plumeCenterZ + Math.sin(ang) * spread;
    }
    const plumeGeo = new THREE.BufferGeometry();
    plumeGeo.setAttribute("position", new THREE.BufferAttribute(plumePositions, 3));
    const plumeMat = new THREE.PointsMaterial({
      color: 0xf59e0b,
      size: 0.16,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const plumePoints = new THREE.Points(plumeGeo, plumeMat);
    scene.add(plumePoints);

    // 3. Bending 3D Pelagic SOFAR Acoustic Rays overhead
    const sofarTrace = traceAcousticRays({
      province: "PACIFIC_TEMPERATE",
      sourceDepthM: 1020,
      maxDepthM: 4000,
      maxRangeKm: 40,
      fanHalfAngleDeg: 11,
      numRays: 7,
      stepM: 160,
    });
    const sofarGroup = new THREE.Group();
    const rayPulseMeshes: Array<{
      mesh: THREE.Mesh;
      curve: THREE.CatmullRomCurve3;
      phase: number;
    }> = [];
    const pulseGeo = new THREE.SphereGeometry(0.11, 10, 10);

    sofarTrace.rays.forEach((ray, idx) => {
      const zSlice = -9.5 + idx * 3.15;
      const pts3 = ray.points
        .filter((_, pIdx) => pIdx % 3 === 0 || pIdx === ray.points.length - 1)
        .map((pt) => {
          const sx = -SCENE_SPAN * 0.48 + (pt.rangeKm / 40) * SCENE_SPAN * 0.96;
          // Map pelagic water column [0..3500m] into upper scene band [8.1..3.7]
          const sy = 8.1 - (pt.depthM / 3500) * 4.2;
          return new THREE.Vector3(sx, sy, zSlice);
        });
      if (pts3.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(pts3);
      const curvePts = curve.getPoints(64);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(curvePts);
      const isCenter = idx === 3;
      const rayColor =
        ray.rayClass === "SOFAR_DUCTED"
          ? isCenter
            ? 0xf59e0b
            : 0x06b6d4
          : 0x14b8a6;
      const lineMat = new THREE.LineBasicMaterial({
        color: rayColor,
        transparent: true,
        opacity: isCenter ? 0.85 : 0.46,
      });
      sofarGroup.add(new THREE.Line(lineGeo, lineMat));

      const pulseMat = new THREE.MeshBasicMaterial({ color: rayColor });
      const pulse = new THREE.Mesh(pulseGeo, pulseMat);
      sofarGroup.add(pulse);
      rayPulseMeshes.push({ mesh: pulse, curve, phase: idx * 0.17 });
    });
    scene.add(sofarGroup);

    // 4. Hovering Torpedo AUV Assembly
    const auvGroup = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.42,
      roughness: 0.3,
      emissive: 0x451a03,
      emissiveIntensity: 0.35,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x0f2537,
      metalness: 0.65,
      roughness: 0.25,
    });
    const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });

    const bodyGeo = new THREE.CapsuleGeometry(0.32, 1.85, 8, 18);
    bodyGeo.rotateX(Math.PI / 2);
    const bodyMesh = new THREE.Mesh(bodyGeo, hullMat);
    auvGroup.add(bodyMesh);

    const noseGeo = new THREE.SphereGeometry(0.31, 14, 14);
    const noseMesh = new THREE.Mesh(noseGeo, darkMat);
    noseMesh.position.z = 1.05;
    noseMesh.scale.set(0.95, 0.95, 1.35);
    auvGroup.add(noseMesh);

    const transducerGeo = new THREE.BoxGeometry(0.46, 0.12, 0.82);
    const transducerMesh = new THREE.Mesh(transducerGeo, cyanGlowMat);
    transducerMesh.position.set(0, -0.32, 0.1);
    auvGroup.add(transducerMesh);

    const finGeo = new THREE.BoxGeometry(1.15, 0.05, 0.38);
    const hFin = new THREE.Mesh(finGeo, darkMat);
    hFin.position.set(0, 0, -0.95);
    auvGroup.add(hFin);

    const vFinGeo = new THREE.BoxGeometry(0.05, 0.88, 0.38);
    const vFin = new THREE.Mesh(vFinGeo, darkMat);
    vFin.position.set(0, 0, -0.95);
    auvGroup.add(vFin);

    const strobeGeo = new THREE.SphereGeometry(0.11, 10, 10);
    const strobeMesh = new THREE.Mesh(strobeGeo, cyanGlowMat);
    strobeMesh.position.set(0, 0.39, -0.15);
    auvGroup.add(strobeMesh);

    const auvLight = new THREE.PointLight(0x06b6d4, 2.6, 12);
    auvLight.position.set(0, -0.4, 0);
    auvGroup.add(auvLight);
    scene.add(auvGroup);

    // 5. Dynamic Multibeam Sonar Swath Fan + Seafloor Scan Line + Beam Filaments
    const swathSamples = 40;
    const fanPositions = new Float32Array(swathSamples * 3 * 3);
    const fanGeo = new THREE.BufferGeometry();
    fanGeo.setAttribute("position", new THREE.BufferAttribute(fanPositions, 3));
    const fanMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fanMesh = new THREE.Mesh(fanGeo, fanMat);
    scene.add(fanMesh);

    const scanLinePositions = new Float32Array((swathSamples + 1) * 3);
    const scanLineGeo = new THREE.BufferGeometry();
    scanLineGeo.setAttribute("position", new THREE.BufferAttribute(scanLinePositions, 3));
    const scanLineMat = new THREE.LineBasicMaterial({ color: 0x67e8f9 });
    const scanLine = new THREE.Line(scanLineGeo, scanLineMat);
    scene.add(scanLine);

    const filamentCount = 13;
    const filamentPositions = new Float32Array(filamentCount * 2 * 3);
    const filamentGeo = new THREE.BufferGeometry();
    filamentGeo.setAttribute("position", new THREE.BufferAttribute(filamentPositions, 3));
    const filamentMat = new THREE.LineBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.78,
    });
    const filamentLines = new THREE.LineSegments(filamentGeo, filamentMat);
    scene.add(filamentLines);

    // Track line showing AUV survey trajectory hovering safely above trench & seamount
    const visualTrackY = (d: number, alt: number) =>
      Math.max(depthToSceneY(d) + 2.3 + (alt / 300) * 1.4, 2.9 + (alt / 300) * 1.3);
    const trackPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const ym = -480 + (960 * i) / 40;
      const xm = 45 * Math.sin(ym / 280);
      const d = seabedDepthM(xm, ym, sitePreset);
      trackPts.push(
        new THREE.Vector3(
          xm * METERS_TO_SCENE,
          visualTrackY(d, auvAltitudeM),
          ym * METERS_TO_SCENE
        )
      );
    }
    const trackGeo = new THREE.BufferGeometry().setFromPoints(trackPts);
    const trackMat = new THREE.LineDashedMaterial({
      color: 0xf59e0b,
      dashSize: 0.45,
      gapSize: 0.3,
      transparent: true,
      opacity: 0.55,
    });
    const trackLine = new THREE.Line(trackGeo, trackMat);
    trackLine.computeLineDistances();
    scene.add(trackLine);

    let lastCamPreset: CameraPreset = paramsRef.current.cameraPreset;
    let lastResetSignal = paramsRef.current.cameraResetSignal;
    let lerpCamera = false;
    const targetCamPos = new THREE.Vector3(17.2, 10.6, 18.2);
    const targetCamLook = new THREE.Vector3(0, 0.2, 0);
    const chasePos = new THREE.Vector3();
    const chaseLook = new THREE.Vector3();

    const handleControlsStart = () => {
      lerpCamera = false;
    };
    controls.addEventListener("start", handleControlsStart);

    const queueCameraPresetLerp = (preset: CameraPreset, auvPos: THREE.Vector3) => {
      if (preset === "TRENCH") {
        targetCamPos.set(17.2, 10.6, 18.2);
        targetCamLook.set(0, 0.2, 0);
      } else if (preset === "AUV_CHASE") {
        targetCamPos.set(auvPos.x - 5.2, auvPos.y + 3.4, auvPos.z - 8.2);
        targetCamLook.set(auvPos.x + 1.2, auvPos.y - 1.2, auvPos.z + 4.5);
      } else {
        targetCamPos.set(0.01, 28.5, 0.01);
        targetCamLook.set(0, 0, 0);
      }
      lerpCamera = true;
    };

    let animPhase = 0.28;
    let simAnimMs = 0;
    let lastTime = performance.now();
    let rafId = 0;
    let isRunning = false;
    let isDisposed = false;
    let isDocumentVisible = !document.hidden;
    let isViewportVisible = true;
    let fpsFrames = 0;
    let fpsLastSample = performance.now();
    let avgFrameMs = 16.7;

    const reducedMotionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let prefersReducedMotion = reducedMotionQuery?.matches ?? false;
    const handleReducedMotionChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotion = ev.matches;
    };
    reducedMotionQuery?.addEventListener?.("change", handleReducedMotionChange);

    const shouldRun = () => !isDisposed && isDocumentVisible && isViewportVisible;

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      isRunning = false;
      if (fpsPillRef?.current && !isDisposed) {
        fpsPillRef.current.textContent = isDocumentVisible ? "IDLE | OFFSCREEN" : "PAUSED | HIDDEN";
      }
    };

    const startLoop = () => {
      if (isRunning || !shouldRun()) return;
      isRunning = true;
      lastTime = performance.now();
      fpsLastSample = lastTime;
      fpsFrames = 0;
      rafId = requestAnimationFrame(animate);
    };

    const animate = (now: number) => {
      if (!shouldRun()) {
        stopLoop();
        return;
      }
      rafId = requestAnimationFrame(animate);
      const rawDeltaMs = Math.max(0, now - lastTime);
      const dt = Math.min(rawDeltaMs / 1000, 0.05);
      lastTime = now;

      fpsFrames += 1;
      if (rawDeltaMs > 0 && rawDeltaMs < 250) {
        avgFrameMs = avgFrameMs * 0.88 + rawDeltaMs * 0.12;
      }
      const sampleElapsed = now - fpsLastSample;
      if (sampleElapsed >= 500) {
        const fps = Math.min(240, Math.round((fpsFrames * 1000) / sampleElapsed));
        if (fpsPillRef?.current) {
          fpsPillRef.current.textContent = `${fps} FPS | ${avgFrameMs.toFixed(1)} ms`;
        }
        fpsFrames = 0;
        fpsLastSample = now;
      }

      const cur = paramsRef.current;
      const motionScale = prefersReducedMotion ? 0.18 : 1.0;
      if (cur.scanning) {
        animPhase = (animPhase + dt * (0.042 * cur.auvSpeedMs) * motionScale) % 1;
        simAnimMs += dt * 1000 * motionScale;
      }

      // Ping-pong AUV smoothly along Y corridor [-440, +440] m
      const u = animPhase < 0.5 ? animPhase * 2 : (1 - animPhase) * 2;
      const forwardDir = animPhase < 0.5 ? 1 : -1;
      const auvYM = -440 + u * 880;
      const auvXM = 45 * Math.sin(auvYM / 280);
      const nadirDepth = seabedDepthM(auvXM, auvYM, cur.sitePreset);

      const ax = auvXM * METERS_TO_SCENE;
      const ay = visualTrackY(nadirDepth, cur.auvAltitudeM);
      const az = auvYM * METERS_TO_SCENE;
      auvGroup.position.set(ax, ay, az);
      auvGroup.rotation.y = forwardDir > 0 ? 0 : Math.PI;
      auvGroup.rotation.z = prefersReducedMotion ? 0 : Math.sin(simAnimMs * 0.002) * 0.03;

      // Update live volumetric multibeam sonar fan hitting actual 3D seabed elevation
      const halfAngleRad = ((cur.swathAngleDeg * 0.5) * Math.PI) / 180;
      const halfWidthM = Math.min(560, Math.max(240, cur.auvAltitudeM * Math.tan(halfAngleRad) * 1.45));
      const fArr = (fanGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const lArr = (scanLineGeo.attributes.position as THREE.BufferAttribute)
        .array as Float32Array;
      const filArr = (filamentGeo.attributes.position as THREE.BufferAttribute)
        .array as Float32Array;

      const originY = ay - 0.34;
      const hitPoints: Array<[number, number, number]> = [];
      for (let i = 0; i <= swathSamples; i++) {
        const frac = -1 + (2 * i) / swathSamples;
        const hxM = Math.max(-590, Math.min(590, auvXM + frac * halfWidthM));
        const hd = seabedDepthM(hxM, auvYM, cur.sitePreset);
        const sx = hxM * METERS_TO_SCENE;
        const sy = depthToSceneY(hd) + 0.08;
        hitPoints.push([sx, sy, az]);
        lArr[i * 3] = sx;
        lArr[i * 3 + 1] = sy;
        lArr[i * 3 + 2] = az;
      }

      for (let i = 0; i < swathSamples; i++) {
        const base = i * 9;
        fArr[base] = ax;
        fArr[base + 1] = originY;
        fArr[base + 2] = az;
        fArr[base + 3] = hitPoints[i][0];
        fArr[base + 4] = hitPoints[i][1];
        fArr[base + 5] = hitPoints[i][2];
        fArr[base + 6] = hitPoints[i + 1][0];
        fArr[base + 7] = hitPoints[i + 1][1];
        fArr[base + 8] = hitPoints[i + 1][2];
      }

      for (let k = 0; k < filamentCount; k++) {
        const sampleIdx = Math.round((k / (filamentCount - 1)) * swathSamples);
        const hp = hitPoints[sampleIdx];
        const b = k * 6;
        filArr[b] = ax;
        filArr[b + 1] = originY;
        filArr[b + 2] = az;
        filArr[b + 3] = hp[0];
        filArr[b + 4] = hp[1];
        filArr[b + 5] = hp[2];
      }

      fanGeo.attributes.position.needsUpdate = true;
      scanLineGeo.attributes.position.needsUpdate = true;
      filamentGeo.attributes.position.needsUpdate = true;

      // Animate hydrothermal vent particles upward
      const pArr = (plumeGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const plumeStep = cur.scanning ? dt * 0.55 * motionScale : 0;
      for (let i = 0; i < plumeCount; i++) {
        let py = pArr[i * 3 + 1] + plumeStep;
        if (py > plumeBaseY + 4.4) py = plumeBaseY + 0.1;
        pArr[i * 3 + 1] = py;
      }
      plumeGeo.attributes.position.needsUpdate = true;

      // Animate acoustic pulses sliding along SOFAR waveguide rays
      for (const item of rayPulseMeshes) {
        const tPulse = (simAnimMs * 0.00014 + item.phase) % 1;
        const pt = item.curve.getPointAt(tPulse);
        item.mesh.position.copy(pt);
      }

      // Silky exponential camera preset lerp (zero hard .set() snaps)
      if (cur.cameraPreset !== lastCamPreset || cur.cameraResetSignal !== lastResetSignal) {
        queueCameraPresetLerp(cur.cameraPreset, auvGroup.position);
        lastCamPreset = cur.cameraPreset;
        lastResetSignal = cur.cameraResetSignal;
      }

      if (lerpCamera) {
        const camAlpha = prefersReducedMotion ? 0.65 : 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(targetCamPos, camAlpha);
        controls.target.lerp(targetCamLook, camAlpha);
        if (
          camera.position.distanceTo(targetCamPos) < 0.06 &&
          controls.target.distanceTo(targetCamLook) < 0.06
        ) {
          lerpCamera = false;
        }
      } else if (cur.cameraPreset === "AUV_CHASE" && cur.scanning) {
        chasePos.set(ax - 5.2, ay + 3.2, az - 7.8 * forwardDir);
        chaseLook.set(ax, ay - 1.1, az + 3.0 * forwardDir);
        const chaseAlpha = prefersReducedMotion ? 0.45 : 1 - Math.exp(-3.8 * dt);
        camera.position.lerp(chasePos, chaseAlpha);
        controls.target.lerp(chaseLook, chaseAlpha);
      }

      controls.update();
      renderer.render(scene, camera);
    };

    const handleVisibilityChange = () => {
      isDocumentVisible = !document.hidden;
      if (isDocumentVisible) {
        startLoop();
      } else {
        stopLoop();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          isViewportVisible = entry ? entry.isIntersecting : true;
          if (isViewportVisible) {
            startLoop();
          } else {
            stopLoop();
          }
        },
        { threshold: 0.05 }
      );
      intersectionObserver.observe(container);
    }

    startLoop();

    const resizeObserver = new ResizeObserver(() => {
      if (!mountRef.current) return;
      const nextW = Math.max(300, mountRef.current.clientWidth);
      const nextH = Math.max(300, mountRef.current.clientHeight);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH, false);
    });
    resizeObserver.observe(container);

    return () => {
      isDisposed = true;
      stopLoop();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      intersectionObserver?.disconnect();
      reducedMotionQuery?.removeEventListener?.("change", handleReducedMotionChange);
      resizeObserver.disconnect();
      controls.removeEventListener("start", handleControlsStart);
      controls.dispose();
      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Line ||
          obj instanceof THREE.LineSegments ||
          obj instanceof THREE.LineLoop ||
          obj instanceof THREE.Points
        ) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      renderer.dispose();
      container.replaceChildren();
    };
  }, [sitePreset, auvAltitudeM]);

  if (webglFailed) {
    const minD = Math.min(...fallbackProfile.map((p) => p.depth));
    const maxD = Math.max(...fallbackProfile.map((p) => p.depth));
    const pointsAttr = fallbackProfile
      .map((p, idx) => {
        const x = 40 + (idx / (fallbackProfile.length - 1)) * 720;
        const y = 70 + ((p.depth - minD) / Math.max(1, maxD - minD)) * 210;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

    return (
      <div className="canvas-fallback">
        <div className="fallback-header">
          <strong>{t.tab1.fallbackTitle}</strong>
          <span>{t.tab1.fallbackNote}</span>
        </div>
        <svg
          viewBox="0 0 800 320"
          className="fallback-svg"
          role="img"
          aria-label={t.tab1.fallbackTitle}
        >
          <rect x="0" y="0" width="800" height="320" fill="#040D14" />
          <polygon
            points={`400,48 160,260 640,260`}
            fill="rgba(6, 182, 212, 0.16)"
            stroke="#06B6D4"
            strokeDasharray="5 4"
          />
          <polyline
            points={pointsAttr}
            fill="none"
            stroke="#14B8A6"
            strokeWidth="3"
          />
          <circle cx="400" cy="48" r="7" fill="#F59E0B" />
          <text x="415" y="52" fill="#E6F4F9" fontSize="12" fontFamily="JetBrains Mono">
            AUV ALT {auvAltitudeM}m | SWATH {swathAngleDeg} deg
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="bathymetry-canvas-mount"
      aria-label={t.tab1.viewportTitle}
    />
  );
}
