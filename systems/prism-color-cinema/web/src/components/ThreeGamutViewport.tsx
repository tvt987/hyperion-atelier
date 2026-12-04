import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  buildGamutHullGeometryData,
  ColorSpaceId,
  GradePipelineResult,
  SPACE_SPECS,
} from "../engine/colorScience";
import { TranslationStrings } from "../i18n/translations";

export type CameraPresetId = "GAMUT" | "LUT_LATTICE" | "CHROMATICITY";

export interface GamutLayerVisibility {
  sRGB: boolean;
  DisplayP3: boolean;
  Rec2020: boolean;
  ACEScg: boolean;
  lattice: boolean;
  patches: boolean;
}

interface ThreeGamutViewportProps {
  pipeline: GradePipelineResult;
  cameraPreset: CameraPresetId;
  cameraResetSignal?: number;
  isPlaying: boolean;
  fpsPillRef?: React.RefObject<HTMLSpanElement | null>;
  layers: GamutLayerVisibility;
  t: TranslationStrings;
}

const CAMERA_TARGETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  GAMUT: { pos: [3.35, 1.85, 3.65], target: [0, 0.05, 0] },
  LUT_LATTICE: { pos: [2.15, 0.85, 2.35], target: [0, 0.0, 0] },
  CHROMATICITY: { pos: [0.02, 5.15, 0.02], target: [0, 0, 0] },
};

const HULL_STYLE: Record<ColorSpaceId, { color: number; opacity: number; wireOpacity: number }> = {
  sRGB: { color: 0xe5e7eb, opacity: 0.04, wireOpacity: 0.24 },
  DisplayP3: { color: 0xec4899, opacity: 0.055, wireOpacity: 0.26 },
  Rec2020: { color: 0x06b6d4, opacity: 0.055, wireOpacity: 0.26 },
  ACEScg: { color: 0xf59e0b, opacity: 0.05, wireOpacity: 0.3 },
};

interface SceneHandles {
  hullGroups: Record<ColorSpaceId, THREE.Group>;
  latticePoints: THREE.Points;
  latticeLines: THREE.LineSegments;
  latticeGroup: THREE.Group;
  patchGroup: THREE.Group;
  patchPoints: THREE.Points;
  patchShiftLines: THREE.LineSegments;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  desiredCamPos: THREE.Vector3;
  desiredTarget: THREE.Vector3;
  shouldLerpCam: boolean;
}

/** Clean SVG 2D OKLab isometric fallback when WebGL context is unavailable. */
const FallbackGamutSvg: React.FC<{
  pipeline: GradePipelineResult;
  layers: GamutLayerVisibility;
  t: TranslationStrings;
}> = ({ pipeline, layers, t }) => {
  const project = (ok: readonly [number, number, number]): [number, number] => {
    const x = 320 + ok[1] * 480 - ok[2] * 180;
    const y = 340 - ok[0] * 250 + ok[2] * 95;
    return [x, y];
  };

  return (
    <div className="webgl-fallback-wrap">
      <svg viewBox="0 0 640 400" className="fallback-svg" role="img" aria-label={t.viewportTitle}>
        <rect x="0" y="0" width="640" height="400" fill="#0C0D0F" />
        <ellipse cx="320" cy="325" rx="230" ry="52" fill="none" stroke="#272B33" strokeDasharray="4 4" />
        <line x1="320" y1="60" x2="320" y2="345" stroke="#E5E7EB" strokeOpacity="0.45" strokeWidth="1.2" />
        {layers.ACEScg && (
          <polygon
            points="320,68 535,195 365,335 125,210"
            fill="#F59E0B"
            fillOpacity="0.09"
            stroke="#F59E0B"
            strokeWidth="1.5"
          />
        )}
        {layers.Rec2020 && (
          <polygon
            points="320,76 508,196 355,326 148,208"
            fill="#06B6D4"
            fillOpacity="0.08"
            stroke="#06B6D4"
            strokeWidth="1.4"
          />
        )}
        {layers.DisplayP3 && (
          <polygon
            points="320,86 472,198 346,316 178,206"
            fill="#EC4899"
            fillOpacity="0.08"
            stroke="#EC4899"
            strokeWidth="1.4"
          />
        )}
        {layers.sRGB && (
          <polygon
            points="320,96 445,200 338,308 202,205"
            fill="none"
            stroke="#E5E7EB"
            strokeWidth="1.2"
          />
        )}
        {layers.lattice &&
          pipeline.lattice
            .filter((_, idx) => idx % 3 === 0)
            .map((v) => {
              const [px, py] = project(v.oklabPos);
              const r = Math.round(v.previewSrgb[0] * 255);
              const g = Math.round(v.previewSrgb[1] * 255);
              const b = Math.round(v.previewSrgb[2] * 255);
              return (
                <circle
                  key={v.index}
                  cx={px}
                  cy={py}
                  r={v.outOfGamut ? 3.2 : 2.3}
                  fill={`rgb(${r},${g},${b})`}
                  stroke={v.outOfGamut ? "#EC4899" : "none"}
                  strokeWidth={0.8}
                />
              );
            })}
        <text x="16" y="384" fill="#9CA3AF" fontSize="11" fontFamily="JetBrains Mono, monospace">
          {t.fallbackViewportNote}
        </text>
      </svg>
    </div>
  );
};

export const ThreeGamutViewport: React.FC<ThreeGamutViewportProps> = ({
  pipeline,
  cameraPreset,
  cameraResetSignal = 0,
  isPlaying,
  fpsPillRef,
  layers,
  t,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<SceneHandles | null>(null);
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const [webglError, setWebglError] = useState(false);

  // Mount Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 320);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x0c0d0f, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0c0d0f, 0.055);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    camera.position.set(...CAMERA_TARGETS.GAMUT.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.8;
    controls.maxDistance = 11.5;
    controls.target.set(...CAMERA_TARGETS.GAMUT.target);

    // Subtle studio lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    const keyLight = new THREE.DirectionalLight(0xfff5e4, 0.85);
    keyLight.position.set(4, 6, 4);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x06b6d4, 0.45);
    rimLight.position.set(-5, 2, -4);
    scene.add(rimLight);

    // Polar OKLCh reference floor reticle + D65 neutral luminance spine
    const reticleGroup = new THREE.Group();
    const ringMat = new THREE.LineBasicMaterial({ color: 0x272b33, transparent: true, opacity: 0.75 });
    for (const radius of [0.65, 1.3, 1.95, 2.55]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 72; i++) {
        const th = (i / 72) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(th) * radius, -1.42, Math.sin(th) * radius));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      reticleGroup.add(new THREE.Line(g, ringMat));
    }
    // Cross axes (OKLab a* red-green & b* yellow-blue)
    const axisA = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-2.6, -1.42, 0),
        new THREE.Vector3(2.6, -1.42, 0),
      ]),
      new THREE.LineBasicMaterial({ color: 0xec4899, transparent: true, opacity: 0.35 }),
    );
    const axisB = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -1.42, -2.6),
        new THREE.Vector3(0, -1.42, 2.6),
      ]),
      new THREE.LineBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.35 }),
    );
    const spine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -1.42, 0),
        new THREE.Vector3(0, 1.52, 0),
      ]),
      new THREE.LineBasicMaterial({ color: 0xe5e7eb, transparent: true, opacity: 0.65 }),
    );
    reticleGroup.add(axisA, axisB, spine);
    scene.add(reticleGroup);

    // 4 Volumetric OKLab Gamut Hulls (sRGB, Display P3, Rec.2020, ACEScg)
    const hullGroups = {} as Record<ColorSpaceId, THREE.Group>;
    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];

    for (const sp of ["sRGB", "DisplayP3", "Rec2020", "ACEScg"] as ColorSpaceId[]) {
      const group = new THREE.Group();
      const { positions, colors } = buildGamutHullGeometryData(sp, 6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      disposableGeos.push(geo);

      const style = HULL_STYLE[sp];
      const fillMat = new THREE.MeshBasicMaterial({
        color: style.color,
        transparent: true,
        opacity: style.opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const wireMat = new THREE.MeshBasicMaterial({
        color: style.color,
        wireframe: true,
        transparent: true,
        opacity: style.wireOpacity,
        depthWrite: false,
      });
      disposableMats.push(fillMat, wireMat);

      group.add(new THREE.Mesh(geo, fillMat));
      group.add(new THREE.Mesh(geo, wireMat));
      hullGroups[sp] = group;
      scene.add(group);
    }

    // Deformable 9x9x9 RGB LUT Lattice (729 nodes + 1944 connecting lattice edges)
    const latticeGroup = new THREE.Group();
    const gridN = 9;
    const nodeCount = gridN * gridN * gridN;
    const nodePosArr = new Float32Array(nodeCount * 3);
    const nodeColArr = new Float32Array(nodeCount * 3);
    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute("position", new THREE.BufferAttribute(nodePosArr, 3));
    ptGeo.setAttribute("color", new THREE.BufferAttribute(nodeColArr, 3));
    const ptMat = new THREE.PointsMaterial({
      size: 0.105,
      vertexColors: true,
      transparent: true,
      opacity: 0.98,
      sizeAttenuation: true,
    });
    const latticePoints = new THREE.Points(ptGeo, ptMat);
    disposableGeos.push(ptGeo);
    disposableMats.push(ptMat);

    // Edges along R, G, B axes: 3 * 8 * 9 * 9 = 1944 segments -> 3888 vertices
    const edgeVertCount = 3 * (gridN - 1) * gridN * gridN * 2;
    const edgePosArr = new Float32Array(edgeVertCount * 3);
    const edgeColArr = new Float32Array(edgeVertCount * 3);
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute("position", new THREE.BufferAttribute(edgePosArr, 3));
    edgeGeo.setAttribute("color", new THREE.BufferAttribute(edgeColArr, 3));
    const edgeMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
    });
    const latticeLines = new THREE.LineSegments(edgeGeo, edgeMat);
    disposableGeos.push(edgeGeo);
    disposableMats.push(edgeMat);

    latticeGroup.add(latticeLines, latticePoints);
    scene.add(latticeGroup);

    // 24 MacBeth ColorChecker 3D displacement needles + graded points
    const patchGroup = new THREE.Group();
    const patchPtPos = new Float32Array(24 * 3);
    const patchPtCol = new Float32Array(24 * 3);
    const patchPtGeo = new THREE.BufferGeometry();
    patchPtGeo.setAttribute("position", new THREE.BufferAttribute(patchPtPos, 3));
    patchPtGeo.setAttribute("color", new THREE.BufferAttribute(patchPtCol, 3));
    const patchPtMat = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      sizeAttenuation: true,
    });
    const patchPoints = new THREE.Points(patchPtGeo, patchPtMat);

    const patchLinePos = new Float32Array(24 * 2 * 3);
    const patchLineGeo = new THREE.BufferGeometry();
    patchLineGeo.setAttribute("position", new THREE.BufferAttribute(patchLinePos, 3));
    const patchLineMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.85,
    });
    const patchShiftLines = new THREE.LineSegments(patchLineGeo, patchLineMat);
    disposableGeos.push(patchPtGeo, patchLineGeo);
    disposableMats.push(patchPtMat, patchLineMat);

    patchGroup.add(patchShiftLines, patchPoints);
    scene.add(patchGroup);

    const handles: SceneHandles = {
      hullGroups,
      latticePoints,
      latticeLines,
      latticeGroup,
      patchGroup,
      patchPoints,
      patchShiftLines,
      camera,
      controls,
      desiredCamPos: new THREE.Vector3(...CAMERA_TARGETS.GAMUT.pos),
      desiredTarget: new THREE.Vector3(...CAMERA_TARGETS.GAMUT.target),
      shouldLerpCam: false,
    };
    handlesRef.current = handles;

    const onPointerDown = () => {
      handles.shouldLerpCam = false;
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    controls.addEventListener("start", onPointerDown);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 260);
      const h = Math.max(container.clientHeight, 300);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let isRunning = false;
    let isDisposed = false;
    let isDocumentVisible = !document.hidden;
    let isViewportVisible = true;
    let lastTime = performance.now();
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
        window.cancelAnimationFrame(rafId);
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
      rafId = window.requestAnimationFrame(animate);
    };

    const animate = (now: number) => {
      if (!shouldRun()) {
        stopLoop();
        return;
      }
      rafId = window.requestAnimationFrame(animate);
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

      const motionScale = prefersReducedMotion ? 0.18 : 1.0;

      if (handles.shouldLerpCam) {
        const camAlpha = prefersReducedMotion ? 0.65 : 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(handles.desiredCamPos, camAlpha);
        controls.target.lerp(handles.desiredTarget, camAlpha);
        if (
          camera.position.distanceTo(handles.desiredCamPos) < 0.02 &&
          controls.target.distanceTo(handles.desiredTarget) < 0.02
        ) {
          handles.shouldLerpCam = false;
        }
      } else if (isPlayingRef.current) {
        // Gentle frame-rate-independent studio turntable rotation on gamut assembly
        const speed = 0.085 * dt * motionScale;
        for (const g of Object.values(hullGroups)) {
          g.rotation.y += speed;
        }
        latticeGroup.rotation.y += speed;
        patchGroup.rotation.y += speed;
        reticleGroup.rotation.y += speed;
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
        { threshold: 0.05 },
      );
      intersectionObserver.observe(container);
    }

    startLoop();

    return () => {
      isDisposed = true;
      stopLoop();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      intersectionObserver?.disconnect();
      reducedMotionQuery?.removeEventListener?.("change", handleReducedMotionChange);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      controls.removeEventListener("start", onPointerDown);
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
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      renderer.dispose();
      container.replaceChildren();
      handlesRef.current = null;
    };
  }, []);

  // Update camera preset smoothly
  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;
    const cfg = CAMERA_TARGETS[cameraPreset];
    h.desiredCamPos.set(...cfg.pos);
    h.desiredTarget.set(...cfg.target);
    h.shouldLerpCam = true;
  }, [cameraPreset, cameraResetSignal]);

  // Update visibility layers
  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;
    h.hullGroups.sRGB.visible = layers.sRGB;
    h.hullGroups.DisplayP3.visible = layers.DisplayP3;
    h.hullGroups.Rec2020.visible = layers.Rec2020;
    h.hullGroups.ACEScg.visible = layers.ACEScg;
    h.latticeGroup.visible = layers.lattice;
    h.patchGroup.visible = layers.patches;
  }, [layers]);

  // Deform 9x9x9 LUT lattice & 24 ColorChecker displacement needles in-place
  useEffect(() => {
    const h = handlesRef.current;
    if (!h || pipeline.lattice.length === 0) return;

    const gridN = 9;
    const nodePosAttr = h.latticePoints.geometry.getAttribute("position") as THREE.BufferAttribute;
    const nodeColAttr = h.latticePoints.geometry.getAttribute("color") as THREE.BufferAttribute;
    const nodePos = nodePosAttr.array as Float32Array;
    const nodeCol = nodeColAttr.array as Float32Array;

    const toStudio = (ok: readonly [number, number, number]): [number, number, number] => [
      ok[1] * 4.2,
      (ok[0] - 0.5) * 2.8,
      ok[2] * 4.2,
    ];

    for (let i = 0; i < pipeline.lattice.length; i++) {
      const v = pipeline.lattice[i];
      const [sx, sy, sz] = toStudio(v.oklabPos);
      const o = i * 3;
      nodePos[o] = sx;
      nodePos[o + 1] = sy;
      nodePos[o + 2] = sz;
      // Color each lattice node by its true graded RGB spectrum
      nodeCol[o] = Math.min(1.0, v.previewSrgb[0] * 1.06 + 0.04);
      nodeCol[o + 1] = Math.min(1.0, v.previewSrgb[1] * 1.06 + 0.04);
      nodeCol[o + 2] = Math.min(1.0, v.previewSrgb[2] * 1.06 + 0.04);
    }
    nodePosAttr.needsUpdate = true;
    nodeColAttr.needsUpdate = true;

    // Update lattice connecting line segments
    const edgePosAttr = h.latticeLines.geometry.getAttribute("position") as THREE.BufferAttribute;
    const edgeColAttr = h.latticeLines.geometry.getAttribute("color") as THREE.BufferAttribute;
    const edgePos = edgePosAttr.array as Float32Array;
    const edgeCol = edgeColAttr.array as Float32Array;

    let ptr = 0;
    const pushEdge = (i1: number, i2: number) => {
      const o1 = i1 * 3;
      const o2 = i2 * 3;
      edgePos[ptr] = nodePos[o1];
      edgePos[ptr + 1] = nodePos[o1 + 1];
      edgePos[ptr + 2] = nodePos[o1 + 2];
      edgeCol[ptr] = nodeCol[o1];
      edgeCol[ptr + 1] = nodeCol[o1 + 1];
      edgeCol[ptr + 2] = nodeCol[o1 + 2];
      ptr += 3;
      edgePos[ptr] = nodePos[o2];
      edgePos[ptr + 1] = nodePos[o2 + 1];
      edgePos[ptr + 2] = nodePos[o2 + 2];
      edgeCol[ptr] = nodeCol[o2];
      edgeCol[ptr + 1] = nodeCol[o2 + 1];
      edgeCol[ptr + 2] = nodeCol[o2 + 2];
      ptr += 3;
    };

    const idxOf = (ir: number, ig: number, ib: number) => ib * gridN * gridN + ig * gridN + ir;
    for (let ib = 0; ib < gridN; ib++) {
      for (let ig = 0; ig < gridN; ig++) {
        for (let ir = 0; ir < gridN; ir++) {
          const cur = idxOf(ir, ig, ib);
          if (ir + 1 < gridN) pushEdge(cur, idxOf(ir + 1, ig, ib));
          if (ig + 1 < gridN) pushEdge(cur, idxOf(ir, ig + 1, ib));
          if (ib + 1 < gridN) pushEdge(cur, idxOf(ir, ig, ib + 1));
        }
      }
    }
    edgePosAttr.needsUpdate = true;
    edgeColAttr.needsUpdate = true;

    // Update 24 MacBeth ColorChecker vectors in OKLab
    const pPosAttr = h.patchPoints.geometry.getAttribute("position") as THREE.BufferAttribute;
    const pColAttr = h.patchPoints.geometry.getAttribute("color") as THREE.BufferAttribute;
    const pLineAttr = h.patchShiftLines.geometry.getAttribute("position") as THREE.BufferAttribute;
    const pPos = pPosAttr.array as Float32Array;
    const pCol = pColAttr.array as Float32Array;
    const pLine = pLineAttr.array as Float32Array;

    for (let i = 0; i < pipeline.patches.length; i++) {
      const p = pipeline.patches[i];
      const refRad = (p.referenceOklch[2] * Math.PI) / 180;
      const grdRad = (p.gradedOklch[2] * Math.PI) / 180;
      const refOk: [number, number, number] = [
        p.referenceOklch[0],
        p.referenceOklch[1] * Math.cos(refRad),
        p.referenceOklch[1] * Math.sin(refRad),
      ];
      const grdOk: [number, number, number] = [
        p.gradedOklch[0],
        p.gradedOklch[1] * Math.cos(grdRad),
        p.gradedOklch[1] * Math.sin(grdRad),
      ];
      const [rx, ry, rz] = toStudio(refOk);
      const [gx, gy, gz] = toStudio(grdOk);
      const po = i * 3;
      pPos[po] = gx;
      pPos[po + 1] = gy;
      pPos[po + 2] = gz;
      pCol[po] = p.gradedSrgb[0];
      pCol[po + 1] = p.gradedSrgb[1];
      pCol[po + 2] = p.gradedSrgb[2];

      const lo = i * 6;
      pLine[lo] = rx;
      pLine[lo + 1] = ry;
      pLine[lo + 2] = rz;
      pLine[lo + 3] = gx;
      pLine[lo + 4] = gy;
      pLine[lo + 5] = gz;
    }
    pPosAttr.needsUpdate = true;
    pColAttr.needsUpdate = true;
    pLineAttr.needsUpdate = true;
  }, [pipeline]);

  if (webglError) {
    return <FallbackGamutSvg pipeline={pipeline} layers={layers} t={t} />;
  }

  return (
    <div className="three-viewport-shell">
      <div ref={containerRef} className="three-canvas-mount" />
      <div className="viewport-hud-bottom">
        <div className="hud-legend">
          <span className="legend-pill">
            <i className="swatch-dot" style={{ backgroundColor: SPACE_SPECS.ACEScg.hexColor }} />
            ACEScg AP1
          </span>
          <span className="legend-pill">
            <i className="swatch-dot" style={{ backgroundColor: SPACE_SPECS.Rec2020.hexColor }} />
            Rec.2020
          </span>
          <span className="legend-pill">
            <i className="swatch-dot" style={{ backgroundColor: SPACE_SPECS.DisplayP3.hexColor }} />
            Display P3
          </span>
          <span className="legend-pill">
            <i className="swatch-dot" style={{ backgroundColor: SPACE_SPECS.sRGB.hexColor }} />
            sRGB
          </span>
        </div>
        <span className="hud-hint">{t.viewportHint}</span>
      </div>
    </div>
  );
};
