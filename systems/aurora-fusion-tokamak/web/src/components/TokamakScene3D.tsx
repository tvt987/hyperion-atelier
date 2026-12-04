import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type {
  MitigationMode,
  PlasmaSimulationParams,
  PlasmaSimulationResult,
} from "../engine/tokamakPhysics";
import type { TranslationCatalog } from "../i18n/translations";

export type CameraPreset = "TORUS" | "CUTAWAY" | "POLOIDAL";

interface TokamakScene3DProps {
  params: PlasmaSimulationParams;
  result: PlasmaSimulationResult;
  cameraPreset: CameraPreset;
  isPlaying: boolean;
  resetCameraToken: number;
  fpsRef?: React.RefObject<HTMLSpanElement | null>;
  t: TranslationCatalog;
}

interface PlasmaGeometryMeta {
  geometry: THREE.BufferGeometry;
  basePositions: Float32Array;
  toroidalAngles: Float32Array;
  poloidalAngles: Float32Array;
  radialFactors: Float32Array;
}

const MAJOR_SCALE = 3.15;
const NUM_TF_COILS = 18;
const TOROIDAL_SEGS = 76;
const POLOIDAL_SEGS = 28;
const PARTICLE_COUNT = 260;

function buildMillerTorusGeometry(
  majorR: number,
  minorA: number,
  kappa: number,
  delta: number,
  radialScale: number
): PlasmaGeometryMeta {
  const vertCount = (TOROIDAL_SEGS + 1) * (POLOIDAL_SEGS + 1);
  const positions = new Float32Array(vertCount * 3);
  const basePositions = new Float32Array(vertCount * 3);
  const toroidalAngles = new Float32Array(vertCount);
  const poloidalAngles = new Float32Array(vertCount);
  const radialFactors = new Float32Array(vertCount);
  const colors = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const a = minorA * radialScale;
  const asinDelta = Math.asin(Math.min(0.85, delta));

  let ptr = 0;
  for (let i = 0; i <= TOROIDAL_SEGS; i++) {
    const phi = (i / TOROIDAL_SEGS) * Math.PI * 2;
    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);

    for (let j = 0; j <= POLOIDAL_SEGS; j++) {
      const theta = (j / POLOIDAL_SEGS) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const rLocal = majorR + a * Math.cos(theta + asinDelta * sinT);
      let yLocal = kappa * a * sinT;
      if (sinT < -0.65) {
        const pull = Math.pow((-sinT - 0.65) / 0.35, 1.5);
        yLocal -= 0.14 * a * pull;
      }

      const x = rLocal * cosPhi;
      const z = rLocal * sinPhi;

      const idx3 = ptr * 3;
      positions[idx3] = x;
      positions[idx3 + 1] = yLocal;
      positions[idx3 + 2] = z;

      basePositions[idx3] = x;
      basePositions[idx3 + 1] = yLocal;
      basePositions[idx3 + 2] = z;

      toroidalAngles[ptr] = phi;
      poloidalAngles[ptr] = theta;
      radialFactors[ptr] = radialScale;

      // Subtle poloidal color gradient: hotter magenta inboard/midplane, plasma violet outboard
      const outboardFactor = 0.5 + 0.5 * Math.cos(theta);
      colors[idx3] = 0.66 + 0.27 * (1 - outboardFactor); // R
      colors[idx3 + 1] = 0.28 + 0.08 * outboardFactor; // G
      colors[idx3 + 2] = 0.96 - 0.35 * (1 - outboardFactor); // B
      ptr++;
    }
  }

  const stride = POLOIDAL_SEGS + 1;
  for (let i = 0; i < TOROIDAL_SEGS; i++) {
    for (let j = 0; j < POLOIDAL_SEGS; j++) {
      const aIdx = i * stride + j;
      const bIdx = (i + 1) * stride + j;
      const cIdx = (i + 1) * stride + (j + 1);
      const dIdx = i * stride + (j + 1);
      indices.push(aIdx, bIdx, dIdx);
      indices.push(bIdx, cIdx, dIdx);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return {
    geometry,
    basePositions,
    toroidalAngles,
    poloidalAngles,
    radialFactors,
  };
}

function buildDCoilCurve(
  phi: number,
  majorR: number,
  minorA: number,
  kappa: number,
  delta: number
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const coilA = minorA * 1.48;
  const coilKappa = kappa * 1.18;
  const asinDelta = Math.asin(Math.min(0.85, delta * 1.1));
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const steps = 36;

  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const sinT = Math.sin(theta);
    // Princeton-D straight inner leg clamping
    let r = majorR + coilA * Math.cos(theta + asinDelta * sinT);
    const minInnerR = Math.max(0.88, majorR - coilA * 0.86);
    if (r < minInnerR) {
      r = minInnerR;
    }
    const y = coilKappa * coilA * sinT;
    pts.push(new THREE.Vector3(r * cosPhi, y, r * sinPhi));
  }
  return new THREE.CatmullRomCurve3(pts, true, "centripetal", 0.35);
}

function buildHelicalFieldLinePositions(
  majorR: number,
  minorA: number,
  kappa: number,
  delta: number,
  q95: number,
  phaseOffset: number,
  segments = 320
): Float32Array {
  const arr = new Float32Array((segments + 1) * 3);
  const asinDelta = Math.asin(Math.min(0.85, delta));
  const turns = Math.max(2.0, Math.min(5.0, q95));
  const safeQ = Math.max(1.2, q95);
  const rTube = minorA * 1.03;

  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    const phi = frac * Math.PI * 2 * turns;
    const theta = phaseOffset + phi / safeQ;
    const sinT = Math.sin(theta);
    const rLocal = majorR + rTube * Math.cos(theta + asinDelta * sinT);
    const yLocal = kappa * rTube * sinT;

    arr[i * 3] = rLocal * Math.cos(phi);
    arr[i * 3 + 1] = yLocal;
    arr[i * 3 + 2] = rLocal * Math.sin(phi);
  }
  return arr;
}

function getCameraTarget(preset: CameraPreset): {
  pos: THREE.Vector3;
  look: THREE.Vector3;
} {
  if (preset === "CUTAWAY") {
    return {
      pos: new THREE.Vector3(6.8, 2.55, 5.6),
      look: new THREE.Vector3(0.65, -0.1, 0.15),
    };
  }
  if (preset === "POLOIDAL") {
    return {
      pos: new THREE.Vector3(3.15, 0.35, 7.3),
      look: new THREE.Vector3(3.15, -0.15, 0.0),
    };
  }
  return {
    pos: new THREE.Vector3(7.6, 5.1, 7.6),
    look: new THREE.Vector3(0, -0.18, 0),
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
        typeof value === "object" &&
        "isTexture" in value &&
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
    if ("geometry" in obj && obj.geometry && typeof (obj.geometry as THREE.BufferGeometry).dispose === "function") {
      const geo = obj.geometry as THREE.BufferGeometry;
      if (!disposedGeometries.has(geo)) {
        disposedGeometries.add(geo);
        geo.dispose();
      }
    }
    if ("material" in obj && obj.material) {
      const mat = obj.material as THREE.Material | THREE.Material[];
      if (Array.isArray(mat)) {
        mat.forEach(disposeMaterial);
      } else {
        disposeMaterial(mat);
      }
    }
  });
}

export const TokamakScene3D: React.FC<TokamakScene3DProps> = ({
  params,
  result,
  cameraPreset,
  isPlaying,
  resetCameraToken,
  fpsRef,
  t,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const mq = typeof window !== "undefined" ? window.matchMedia?.("(prefers-reduced-motion: reduce)") : null;
    if (!mq) return;
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener?.("change", onChange);
    return () => {
      mq.removeEventListener?.("change", onChange);
    };
  }, []);

  // Live mutable physics state read smoothly inside requestAnimationFrame
  const liveRef = useRef<{
    wobbleTarget: number;
    wobbleCurrent: number;
    q95: number;
    energyGainQ: number;
    disruptionRisk: number;
    divertorHeat: number;
    mitigationMode: MitigationMode;
    cameraPreset: CameraPreset;
    resetCameraToken: number;
    elongation: number;
    triangularity: number;
    aspect: number;
    rebuildGeometry: boolean;
  }>({
    wobbleTarget: result.kinkWobbleAmplitude,
    wobbleCurrent: result.kinkWobbleAmplitude,
    q95: result.safetyFactorQ95,
    energyGainQ: result.energyGainQ,
    disruptionRisk: result.disruptionRiskScore,
    divertorHeat: result.divertorHeatLoadMwM2,
    mitigationMode: params.mitigationMode,
    cameraPreset,
    resetCameraToken,
    elongation: params.elongation,
    triangularity: params.triangularity,
    aspect: Math.min(0.45, Math.max(0.24, params.minorRadiusM / params.majorRadiusM)),
    rebuildGeometry: false,
  });

  useEffect(() => {
    const newAspect = Math.min(
      0.45,
      Math.max(0.24, params.minorRadiusM / params.majorRadiusM)
    );
    const shapeChanged =
      Math.abs(liveRef.current.elongation - params.elongation) > 0.02 ||
      Math.abs(liveRef.current.triangularity - params.triangularity) > 0.02 ||
      Math.abs(liveRef.current.aspect - newAspect) > 0.01 ||
      Math.abs(liveRef.current.q95 - result.safetyFactorQ95) > 0.05;

    liveRef.current.wobbleTarget = result.kinkWobbleAmplitude;
    liveRef.current.q95 = result.safetyFactorQ95;
    liveRef.current.energyGainQ = result.energyGainQ;
    liveRef.current.disruptionRisk = result.disruptionRiskScore;
    liveRef.current.divertorHeat = result.divertorHeatLoadMwM2;
    liveRef.current.mitigationMode = params.mitigationMode;
    liveRef.current.cameraPreset = cameraPreset;
    liveRef.current.resetCameraToken = resetCameraToken;
    liveRef.current.elongation = params.elongation;
    liveRef.current.triangularity = params.triangularity;
    liveRef.current.aspect = newAspect;
    if (shapeChanged) {
      liveRef.current.rebuildGeometry = true;
    }
  }, [params, result, cameraPreset, resetCameraToken]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      container.replaceChildren();
      setWebglFailed(true);
      return;
    }

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(320, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07080f);
    scene.fog = new THREE.FogExp2(0x07080f, 0.032);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    const initCam = getCameraTarget(liveRef.current.cameraPreset);
    camera.position.copy(initCam.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4.2;
    controls.maxDistance = 20.0;
    controls.maxPolarAngle = Math.PI * 0.85;
    controls.target.copy(initCam.look);
    controls.update();

    // Lighting rig: Cryo cyan key + violet ambient + dynamic plasma core light
    const ambient = new THREE.AmbientLight(0x2d325a, 1.35);
    scene.add(ambient);

    const keyCyan = new THREE.DirectionalLight(0x38bdf8, 1.8);
    keyCyan.position.set(8, 11, 7);
    scene.add(keyCyan);

    const rimViolet = new THREE.DirectionalLight(0xa855f7, 1.45);
    rimViolet.position.set(-9, 5, -8);
    scene.add(rimViolet);

    const plasmaLight = new THREE.PointLight(0xec4899, 5.2, 18, 1.4);
    plasmaLight.position.set(0, 0.3, 0);
    scene.add(plasmaLight);

    // Cryostat Hall Polar Telemetry Floor Grid
    const polarGrid = new THREE.PolarGridHelper(7.4, 18, 6, 72, 0x1e2942, 0x151a30);
    polarGrid.position.y = -2.85;
    scene.add(polarGrid);

    const tokamakGroup = new THREE.Group();
    scene.add(tokamakGroup);

    // Central Solenoid (CS) Column
    const csGroup = new THREE.Group();
    const csCoreGeo = new THREE.CylinderGeometry(0.68, 0.68, 4.9, 32);
    const csCoreMat = new THREE.MeshStandardMaterial({
      color: 0x151b2e,
      metalness: 0.82,
      roughness: 0.28,
    });
    const csCore = new THREE.Mesh(csCoreGeo, csCoreMat);
    csGroup.add(csCore);

    const csRingMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.72,
      metalness: 0.6,
      roughness: 0.2,
    });
    for (let i = -3; i <= 3; i++) {
      const ringGeo = new THREE.TorusGeometry(0.73, 0.04, 12, 48);
      const ring = new THREE.Mesh(ringGeo, csRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = i * 0.64;
      csGroup.add(ring);
    }
    tokamakGroup.add(csGroup);

    // Outer Poloidal Field (PF) Superconducting Equilibrium Rings
    const pfSpecs: Array<{ r: number; y: number; tube: number }> = [
      { r: 2.35, y: 2.55, tube: 0.085 },
      { r: 4.55, y: 2.15, tube: 0.095 },
      { r: 5.55, y: 1.05, tube: 0.11 },
      { r: 5.55, y: -1.05, tube: 0.11 },
      { r: 4.55, y: -2.15, tube: 0.095 },
      { r: 2.35, y: -2.55, tube: 0.085 },
    ];
    const pfMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0891b2,
      emissiveIntensity: 0.34,
      metalness: 0.8,
      roughness: 0.25,
    });
    for (const pf of pfSpecs) {
      const pfMesh = new THREE.Mesh(
        new THREE.TorusGeometry(pf.r, pf.tube, 14, 72),
        pfMat
      );
      pfMesh.rotation.x = Math.PI / 2;
      pfMesh.position.y = pf.y;
      tokamakGroup.add(pfMesh);
    }

    // 6 Outboard 3D RWM Saddle Control Coils (glowing Superconducting Cyan when feedback engaged)
    const saddleMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
      metalness: 0.5,
      roughness: 0.2,
    });
    const saddleGroup = new THREE.Group();
    for (let idx = 0; idx < 6; idx++) {
      const angle = (idx / 6) * Math.PI * 2 + Math.PI / 6;
      const saddleGeo = new THREE.TorusGeometry(0.56, 0.036, 10, 28);
      const saddleMesh = new THREE.Mesh(saddleGeo, saddleMat);
      const rSaddle = 5.05;
      saddleMesh.position.set(
        rSaddle * Math.cos(angle),
        0,
        rSaddle * Math.sin(angle)
      );
      saddleMesh.lookAt(0, 0, 0);
      saddleGroup.add(saddleMesh);
    }
    tokamakGroup.add(saddleGroup);

    // Lower Tungsten Divertor Cassette Ring
    const divertorMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.22,
      metalness: 0.72,
      roughness: 0.35,
    });
    const divertorRing = new THREE.Mesh(
      new THREE.TorusGeometry(MAJOR_SCALE * 0.92, 0.24, 14, 72),
      divertorMat
    );
    divertorRing.rotation.x = Math.PI / 2;
    divertorRing.position.y = -2.18;
    tokamakGroup.add(divertorRing);

    // Dynamic geometry containers (rebuilt cleanly if elongation/aspect/q95 shifts)
    const minorAInit = MAJOR_SCALE * liveRef.current.aspect;

    // 18 Superconducting D-Shaped Toroidal Field (TF) Coils
    const tfCoilGroups: Array<{ group: THREE.Group; phi: number }> = [];
    const tfCasingMat = new THREE.MeshStandardMaterial({
      color: 0x2c3a56,
      metalness: 0.74,
      roughness: 0.3,
    });
    const tfSuperMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.85,
      metalness: 0.5,
      roughness: 0.16,
    });

    const tfContainer = new THREE.Group();
    tokamakGroup.add(tfContainer);

    const buildCoils = (minorA: number, kappa: number, delta: number) => {
      while (tfContainer.children.length > 0) {
        const ch = tfContainer.children[0];
        ch.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
          }
        });
        tfContainer.remove(ch);
      }
      tfCoilGroups.length = 0;

      for (let i = 0; i < NUM_TF_COILS; i++) {
        const phi = (i / NUM_TF_COILS) * Math.PI * 2;
        const curve = buildDCoilCurve(phi, MAJOR_SCALE, minorA, kappa, delta);
        const coilSub = new THREE.Group();
        const outerTube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 52, 0.11, 10, true),
          tfCasingMat
        );
        const innerStripCurve = buildDCoilCurve(
          phi,
          MAJOR_SCALE,
          minorA * 0.95,
          kappa * 0.97,
          delta
        );
        const superRibbon = new THREE.Mesh(
          new THREE.TubeGeometry(innerStripCurve, 48, 0.032, 8, true),
          tfSuperMat
        );
        coilSub.add(outerTube);
        coilSub.add(superRibbon);
        tfContainer.add(coilSub);
        tfCoilGroups.push({ group: coilSub, phi });
      }
    };
    buildCoils(minorAInit, liveRef.current.elongation, liveRef.current.triangularity);

    // Luminous D-T Plasma Torus (Inner Incandescent Magenta Core + Outer Violet Confinement Shell + MGI Shroud)
    let coreMeta = buildMillerTorusGeometry(
      MAJOR_SCALE,
      minorAInit,
      liveRef.current.elongation,
      liveRef.current.triangularity,
      0.56
    );
    let shellMeta = buildMillerTorusGeometry(
      MAJOR_SCALE,
      minorAInit,
      liveRef.current.elongation,
      liveRef.current.triangularity,
      0.98
    );
    let mgiMeta = buildMillerTorusGeometry(
      MAJOR_SCALE,
      minorAInit,
      liveRef.current.elongation,
      liveRef.current.triangularity,
      1.12
    );

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const shellMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      vertexColors: true,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const mgiMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    const coreMesh = new THREE.Mesh(coreMeta.geometry, coreMat);
    const shellMesh = new THREE.Mesh(shellMeta.geometry, shellMat);
    const mgiMesh = new THREE.Mesh(mgiMeta.geometry, mgiMat);
    tokamakGroup.add(coreMesh);
    tokamakGroup.add(shellMesh);
    tokamakGroup.add(mgiMesh);

    // Helical Magnetic Field Lines (exact 1/q95 twist pitch)
    const fieldLinesGroup = new THREE.Group();
    tokamakGroup.add(fieldLinesGroup);
    const fieldLineMatPrimary = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const fieldLineMatSecondary = new THREE.LineBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
    });

    const rebuildFieldLines = (
      minorA: number,
      kappa: number,
      delta: number,
      q95: number
    ) => {
      while (fieldLinesGroup.children.length > 0) {
        const line = fieldLinesGroup.children[0] as THREE.Line;
        line.geometry.dispose();
        fieldLinesGroup.remove(line);
      }
      const phases = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
      phases.forEach((phase, idx) => {
        const geo = new THREE.BufferGeometry();
        const pts = buildHelicalFieldLinePositions(
          MAJOR_SCALE,
          minorA,
          kappa,
          delta,
          q95,
          phase
        );
        geo.setAttribute("position", new THREE.BufferAttribute(pts, 3));
        const mat = idx % 2 === 0 ? fieldLineMatPrimary : fieldLineMatSecondary;
        fieldLinesGroup.add(new THREE.Line(geo, mat));
      });
    };
    rebuildFieldLines(
      minorAInit,
      liveRef.current.elongation,
      liveRef.current.triangularity,
      liveRef.current.q95
    );

    // Streaming D-T Plasma & Alpha Particles orbiting along helical flux lines
    const particlePhis = new Float32Array(PARTICLE_COUNT);
    const particleThetas = new Float32Array(PARTICLE_COUNT);
    const particleRadii = new Float32Array(PARTICLE_COUNT);
    const particleSpeeds = new Float32Array(PARTICLE_COUNT);
    const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
    const particleColors = new Float32Array(PARTICLE_COUNT * 3);

    // Deterministic seeded PRNG so visual frame is crisp & reproducible
    let seed = 134173;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particlePhis[i] = rand() * Math.PI * 2;
      particleThetas[i] = rand() * Math.PI * 2;
      particleRadii[i] = 0.25 + rand() * 0.72;
      particleSpeeds[i] = 0.9 + rand() * 1.4;

      const kind = i % 3;
      if (kind === 0) {
        particleColors[i * 3] = 0.93;
        particleColors[i * 3 + 1] = 0.28;
        particleColors[i * 3 + 2] = 0.6;
      } else if (kind === 1) {
        particleColors[i * 3] = 0.66;
        particleColors[i * 3 + 1] = 0.33;
        particleColors[i * 3 + 2] = 0.97;
      } else {
        particleColors[i * 3] = 0.02;
        particleColors[i * 3 + 1] = 0.71;
        particleColors[i * 3 + 2] = 0.83;
      }
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(particlePositions, 3)
    );
    particleGeo.setAttribute(
      "color",
      new THREE.BufferAttribute(particleColors, 3)
    );
    const particleMat = new THREE.PointsMaterial({
      size: 0.13,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particleCloud = new THREE.Points(particleGeo, particleMat);
    tokamakGroup.add(particleCloud);

    const applyKinkDeformation = (
      meta: PlasmaGeometryMeta,
      timeSec: number,
      wobble: number
    ) => {
      const posAttr = meta.geometry.getAttribute(
        "position"
      ) as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = meta.basePositions;
      const phis = meta.toroidalAngles;
      const thetas = meta.poloidalAngles;
      const amp = wobble * 0.52;
      const breathe = 1.0 + 0.018 * Math.sin(timeSec * 3.4);

      for (let i = 0; i < phis.length; i++) {
        const phi = phis[i];
        const theta = thetas[i];
        // Coupled m=2/n=1 and m=3/n=1 external kink helical instability wave
        const kinkRadial =
          amp *
          (0.68 * Math.sin(2.0 * theta - phi - timeSec * 5.2) +
            0.32 * Math.cos(3.0 * theta - 2.0 * phi + timeSec * 3.8));
        const kinkVert =
          amp * 0.65 * Math.cos(2.0 * theta - phi - timeSec * 4.9);

        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];
        const cosPhi = Math.cos(phi);
        const sinPhi = Math.sin(phi);

        arr[i * 3] = bx * breathe + kinkRadial * cosPhi;
        arr[i * 3 + 1] = by * breathe + kinkVert;
        arr[i * 3 + 2] = bz * breathe + kinkRadial * sinPhi;
      }
      posAttr.needsUpdate = true;
    };

    let activePreset: CameraPreset = liveRef.current.cameraPreset;
    let lastResetToken = liveRef.current.resetCameraToken;
    let camTransitioning = false;
    let camTarget = getCameraTarget(activePreset);
    controls.addEventListener("start", () => {
      camTransitioning = false;
    });

    let animId = 0;
    let isRunning = false;
    let isTabHidden = document.hidden;
    let isInView = true;
    let lastFrameMs = performance.now();
    let simTime = 0;
    let fpsSampleStart = lastFrameMs;
    let fpsFrameCount = 0;

    const colViolet = new THREE.Color(0xa855f7);
    const colMagenta = new THREE.Color(0xec4899);
    const colAmber = new THREE.Color(0xf59e0b);
    const colQuenchRed = new THREE.Color(0xf43f5e);
    const colCyan = new THREE.Color(0x06b6d4);
    const colSlate = new THREE.Color(0x334155);

    const updateTelemetryBadge = (text: string) => {
      if (fpsRef?.current) {
        fpsRef.current.textContent = text;
      }
    };

    const animate = (now: number) => {
      if (!isRunning || document.hidden || !isInView) {
        isRunning = false;
        return;
      }
      animId = requestAnimationFrame(animate);
      const delta = Math.max(0, (now - lastFrameMs) / 1000);
      lastFrameMs = now;
      const dt = Math.min(delta, 0.05);
      const motionScale = reducedMotionRef.current ? 0.18 : 1.0;
      const simDt = isPlayingRef.current ? dt * motionScale : 0;
      simTime += simDt;
      const elapsed = simTime;
      const state = liveRef.current;

      // Smoothly damp kink wobble when AI+MGI mitigation engages
      state.wobbleCurrent +=
        (state.wobbleTarget - state.wobbleCurrent) * (1 - Math.exp(-4.5 * dt));

      // Rebuild geometry cleanly if machine shaping or q95 changed
      if (state.rebuildGeometry) {
        state.rebuildGeometry = false;
        const minorA = MAJOR_SCALE * state.aspect;
        buildCoils(minorA, state.elongation, state.triangularity);

        coreMeta.geometry.dispose();
        shellMeta.geometry.dispose();
        mgiMeta.geometry.dispose();

        coreMeta = buildMillerTorusGeometry(
          MAJOR_SCALE,
          minorA,
          state.elongation,
          state.triangularity,
          0.56
        );
        shellMeta = buildMillerTorusGeometry(
          MAJOR_SCALE,
          minorA,
          state.elongation,
          state.triangularity,
          0.98
        );
        mgiMeta = buildMillerTorusGeometry(
          MAJOR_SCALE,
          minorA,
          state.elongation,
          state.triangularity,
          1.12
        );

        coreMesh.geometry = coreMeta.geometry;
        shellMesh.geometry = shellMeta.geometry;
        mgiMesh.geometry = mgiMeta.geometry;

        rebuildFieldLines(minorA, state.elongation, state.triangularity, state.q95);
      }

      // Silky frame-rate-independent exponential camera transition on preset change or reset
      if (state.cameraPreset !== activePreset || state.resetCameraToken !== lastResetToken) {
        activePreset = state.cameraPreset;
        lastResetToken = state.resetCameraToken;
        camTarget = getCameraTarget(activePreset);
        camTransitioning = true;
      }
      if (camTransitioning) {
        const alpha = reducedMotionRef.current ? 1 : 1 - Math.exp(-6.5 * dt);
        camera.position.lerp(camTarget.pos, alpha);
        controls.target.lerp(camTarget.look, alpha);
        if (
          camera.position.distanceToSquared(camTarget.pos) < 0.0004 &&
          controls.target.distanceToSquared(camTarget.look) < 0.0004
        ) {
          camera.position.copy(camTarget.pos);
          controls.target.copy(camTarget.look);
          camTransitioning = false;
        }
      }

      // Toggle front sector TF coils in CUTAWAY / POLOIDAL modes to expose glowing D-shaped core
      const hideSector = activePreset === "CUTAWAY" || activePreset === "POLOIDAL";
      for (const coil of tfCoilGroups) {
        const frontArc = coil.phi > 0.15 && coil.phi < Math.PI * 0.62;
        coil.group.visible = !(hideSector && frontArc);
      }

      // Apply live helical MHD kink deformation
      applyKinkDeformation(coreMeta, elapsed, state.wobbleCurrent * 0.72);
      applyKinkDeformation(shellMeta, elapsed, state.wobbleCurrent);

      // Dynamic Plasma Colorimetry: Burning Violet/Magenta vs Quench Amber/Crimson on Disruption
      const stressT = Math.min(1, Math.max(0, (state.disruptionRisk - 25) / 65));
      coreMat.color.copy(colMagenta).lerp(colAmber, stressT * 0.85);
      shellMat.color.copy(colViolet).lerp(colQuenchRed, stressT * 0.72);
      plasmaLight.color.copy(colMagenta).lerp(colAmber, stressT * 0.8);
      plasmaLight.intensity =
        4.6 + Math.min(3.0, state.energyGainQ * 0.14) + 0.55 * Math.sin(elapsed * 4.0);

      // 3D Saddle-Coil Magnetic Feedback glow
      const magActive =
        state.mitigationMode === "MAGNETIC_FEEDBACK" ||
        state.mitigationMode === "HYBRID_AI_MGI";
      saddleMat.emissiveIntensity = magActive
        ? 1.15 + 0.35 * Math.sin(elapsed * 6.0)
        : 0.12;
      saddleMat.color.copy(magActive ? colCyan : colSlate);

      // MGI/SPI Neon Radiative Shield Shroud pulse
      const mgiActive =
        state.mitigationMode === "MGI_SHATTERED_PELLET" ||
        state.mitigationMode === "HYBRID_AI_MGI";
      mgiMat.opacity = mgiActive
        ? 0.075 + 0.03 * Math.sin(elapsed * 5.0)
        : 0.0;

      // Divertor tungsten heat load thermal glow
      const divGlow = Math.min(1.8, Math.max(0.15, state.divertorHeat / 8.0));
      divertorMat.emissiveIntensity = divGlow;
      divertorMat.emissive
        .copy(colAmber)
        .lerp(colQuenchRed, Math.min(1, Math.max(0, (state.divertorHeat - 8) / 15)));

      // Helical magnetic field lines subtle drift
      fieldLinesGroup.rotation.y = elapsed * 0.14;

      // Animate streaming fusion plasma particles along helical flux paths
      const minorA = MAJOR_SCALE * state.aspect;
      const asinDelta = Math.asin(Math.min(0.85, state.triangularity));
      const safeQ = Math.max(1.2, state.q95);
      const pAttr = particleGeo.getAttribute("position") as THREE.BufferAttribute;
      const pArr = pAttr.array as Float32Array;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const dPhi = simDt * particleSpeeds[i] * 1.45;
        particlePhis[i] = (particlePhis[i] + dPhi) % (Math.PI * 2);
        particleThetas[i] = (particleThetas[i] + dPhi / safeQ) % (Math.PI * 2);

        const phi = particlePhis[i];
        const theta = particleThetas[i];
        const sinT = Math.sin(theta);
        const rSub = minorA * particleRadii[i];
        const kinkR =
          state.wobbleCurrent * 0.35 * Math.sin(2 * theta - phi - elapsed * 5.2);
        const rLocal =
          MAJOR_SCALE + rSub * Math.cos(theta + asinDelta * sinT) + kinkR;
        const yLocal = state.elongation * rSub * sinT;

        pArr[i * 3] = rLocal * Math.cos(phi);
        pArr[i * 3 + 1] = yLocal;
        pArr[i * 3 + 2] = rLocal * Math.sin(phi);
      }
      pAttr.needsUpdate = true;

      controls.update();
      renderer!.render(scene, camera);

      fpsFrameCount += 1;
      const sampleElapsed = now - fpsSampleStart;
      if (sampleElapsed >= 500) {
        const fps = Math.round((fpsFrameCount * 1000) / sampleElapsed);
        const frameMs = sampleElapsed / Math.max(1, fpsFrameCount);
        const modeTag = !isPlayingRef.current ? "PAUSED" : reducedMotionRef.current ? "REDUCED" : "LIVE";
        updateTelemetryBadge(`${fps} FPS · ${frameMs.toFixed(1)}ms · ${modeTag}`);
        fpsSampleStart = now;
        fpsFrameCount = 0;
      }
    };

    const startLoop = () => {
      if (isRunning || isTabHidden || !isInView) return;
      isRunning = true;
      lastFrameMs = performance.now();
      fpsSampleStart = lastFrameMs;
      fpsFrameCount = 0;
      animId = requestAnimationFrame(animate);
    };

    const stopLoop = () => {
      if (!isRunning) return;
      isRunning = false;
      cancelAnimationFrame(animId);
      animId = 0;
      updateTelemetryBadge("0 FPS · IDLE");
    };

    const handleVisibilityChange = () => {
      isTabHidden = document.hidden;
      if (isTabHidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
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
      if (!container || !renderer) return;
      const w = Math.max(280, container.clientWidth);
      const h = Math.max(300, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      observer?.disconnect();
      window.removeEventListener("resize", handleResize);
      stopLoop();
      controls.dispose();
      disposeThreeScene(scene);
      renderer?.dispose();
      container.replaceChildren();
    };
  }, [fpsRef]);

  if (webglFailed) {
    return (
      <div className="tokamak-fallback" role="img" aria-label={t.sceneHud.fallbackTitle}>
        <svg viewBox="0 0 640 400" className="fallback-svg">
          <defs>
            <radialGradient id="plasmaCoreGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#EC4899" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#A855F7" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#07080F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="640" height="400" fill="#07080F" />
          <ellipse cx="320" cy="200" rx="225" ry="125" fill="none" stroke="#06B6D4" strokeWidth="2.5" strokeDasharray="8 6" opacity="0.65" />
          <ellipse cx="320" cy="200" rx="175" ry="96" fill="none" stroke="url(#plasmaCoreGrad)" strokeWidth="44" />
          <ellipse cx="320" cy="200" rx="175" ry="96" fill="none" stroke="#EC4899" strokeWidth="5" opacity="0.9" />
          <ellipse cx="320" cy="200" rx="72" ry="42" fill="#07080F" stroke="#06B6D4" strokeWidth="2" />
          <text x="320" y="34" textAnchor="middle" fill="#E2E8F0" fontSize="14" fontWeight="600">
            {t.sceneHud.fallbackTitle} | q95 = {result.safetyFactorQ95.toFixed(2)} | Q = {result.energyGainQ.toFixed(2)}
          </text>
          <text x="320" y="376" textAnchor="middle" fill="#94A3B8" fontSize="12">
            {t.sceneHud.fallbackSub}
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className="tokamak-canvas-shell">
      <div ref={mountRef} className="tokamak-canvas-mount" />
      <div className="tokamak-hud-bottom">
        <span className="hud-chip hud-chip-cyan">
          {t.sceneHud.helicalPitch}: <strong>{result.safetyFactorQ95.toFixed(2)}</strong>
        </span>
        <span className="hud-chip hud-chip-violet">{t.sceneHud.coilsLabel}</span>
        <span className="hud-chip hud-chip-muted">{t.sceneHud.dragHint}</span>
      </div>
    </div>
  );
};

export default TokamakScene3D;
