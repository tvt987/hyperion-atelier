import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { SpreadSimulationRequest, SpreadSimulationResponse } from "../physics/rothermel";
import type { TranslationBundle } from "../i18n/translations";
import { PauseIcon, PlayIcon, ShieldIcon } from "./Icons";

export type CameraPreset = "OVERVIEW" | "RIDGE" | "THERMAL";

interface TerrainScene3DProps {
  params: SpreadSimulationRequest;
  sim: SpreadSimulationResponse;
  t: TranslationBundle;
  isPlaying: boolean;
  onTogglePlay: () => void;
  cameraResetSignal?: number;
  onToggleRetardant: () => void;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  OVERVIEW: { pos: [21, 24, 24], target: [0.5, 2.2, -0.5] },
  RIDGE: { pos: [-16, 11.5, 21], target: [4, 3.0, -4] },
  THERMAL: { pos: [0.5, 35, 6], target: [1, 1.0, -1] },
};

/** Procedural Sierra Nevada canyon heightfield synchronized with terrain slope angle. */
function sampleElevation(x: number, z: number, slopeDeg: number): number {
  const slopeGain = 0.25 + (slopeDeg / 45.0) * 1.15;
  // Base rising ridge toward +X / -Z (NE canyon slope)
  const directionalSlope = (x * 0.14 - z * 0.14) * slopeGain;
  // Carved central gorge + flanking peaks
  const canyonGorge = -2.4 * Math.exp(-Math.pow((x + z) * 0.12, 2));
  const ridgeA = 2.6 * Math.sin(x * 0.17 + 0.6) * Math.cos(z * 0.15 - 0.3);
  const ridgeB = 1.15 * Math.sin(x * 0.37 - z * 0.29) + 0.55 * Math.cos(x * 0.61 + z * 0.52);
  const base = directionalSlope + canyonGorge + ridgeA + ridgeB;
  return Math.max(-3.5, base + 2.4);
}

/** Synchronized SVG topographic fallback when WebGL context cannot be initialized. */
function TopographicSvgFallback({
  params,
  sim,
  t,
}: {
  params: SpreadSimulationRequest;
  sim: SpreadSimulationResponse;
  t: TranslationBundle;
}) {
  const azRad = ((params.wind_azimuth_deg - 90) * Math.PI) / 180;
  const scale = 150 / Math.max(sim.final_head_distance_uncontained_m, 900);
  const rxU = Math.max(18, sim.final_head_distance_uncontained_m * scale * 0.55);
  const ryU = Math.max(12, rxU / Math.max(sim.length_to_breadth_ratio, 1.0));
  const rxC = Math.max(14, sim.final_head_distance_contained_m * scale * 0.55);
  const ryC = Math.max(10, rxC / Math.max(sim.length_to_breadth_ratio, 1.0));
  const dropPx = Math.min(185, params.retardant_drop_distance_m * scale);
  const cx = 240;
  const cy = 220;
  const angleDeg = params.wind_azimuth_deg - 90;

  return (
    <div className="webgl-fallback-shell" role="img" aria-label={t.webglFallbackTitle}>
      <svg viewBox="0 0 640 400" className="fallback-svg">
        <defs>
          <radialGradient id="emberGlowFallback" cx="45%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.88" />
            <stop offset="55%" stopColor="#F97316" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#F97316" stopOpacity="0.06" />
          </radialGradient>
        </defs>
        <rect width="640" height="400" fill="#0E1114" />
        {[40, 80, 120, 160, 200, 240, 280].map((r) => (
          <ellipse
            key={r}
            cx="330"
            cy="205"
            rx={r * 1.45}
            ry={r * 0.72}
            fill="none"
            stroke="#22C55E"
            strokeOpacity="0.16"
            strokeWidth="1"
            strokeDasharray="6 4"
          />
        ))}
        <g transform={`translate(${cx}, ${cy}) rotate(${angleDeg})`}>
          <ellipse
            cx={rxU * 0.65}
            cy={0}
            rx={rxU}
            ry={ryU}
            fill="url(#emberGlowFallback)"
            stroke="#F97316"
            strokeWidth="2"
            strokeDasharray="6 4"
          />
          <ellipse
            cx={rxC * 0.65}
            cy={0}
            rx={rxC}
            ry={ryC}
            fill="#F97316"
            fillOpacity="0.32"
            stroke="#FBBF24"
            strokeWidth="2.2"
          />
          {params.retardant_deployed && (
            <path
              d={`M ${dropPx - 14} ${-ryU * 1.15} Q ${dropPx + 14} 0 ${dropPx - 14} ${ryU * 1.15}`}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="6"
              strokeLinecap="round"
            />
          )}
          <circle cx="0" cy="0" r="5" fill="#FBBF24" stroke="#0E1114" strokeWidth="2" />
        </g>
        <line
          x1="70"
          y1="70"
          x2={70 + Math.cos(azRad) * 44}
          y2={70 + Math.sin(azRad) * 44}
          stroke="#38BDF8"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <text x="20" y="34" fill="#F1F5F9" fontSize="13" fontFamily="JetBrains Mono, monospace">
          {t.webglFallbackTitle}
        </text>
        <text x="20" y="52" fill="#94A3B8" fontSize="11" fontFamily="Space Grotesk, sans-serif">
          {t.webglFallbackSubtitle}
        </text>
      </svg>
    </div>
  );
}

export default function TerrainScene3D({
  params,
  sim,
  t,
  isPlaying,
  onTogglePlay,
  cameraResetSignal = 0,
  onToggleRetardant,
}: TerrainScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const [preset, setPreset] = useState<CameraPreset>("OVERVIEW");
  const [webglFailed, setWebglFailed] = useState<boolean>(false);

  const stateRef = useRef({
    params,
    sim,
    isPlaying,
    targetCamPos: new THREE.Vector3(...CAMERA_PRESETS.OVERVIEW.pos),
    targetCamLook: new THREE.Vector3(...CAMERA_PRESETS.OVERVIEW.target),
    lerpCamera: false,
  });

  useEffect(() => {
    stateRef.current.params = params;
    stateRef.current.sim = sim;
  }, [params, sim]);

  useEffect(() => {
    stateRef.current.isPlaying = isPlaying;
  }, [isPlaying]);

  const selectPreset = (next: CameraPreset) => {
    setPreset(next);
    stateRef.current.targetCamPos.set(...CAMERA_PRESETS[next].pos);
    stateRef.current.targetCamLook.set(...CAMERA_PRESETS[next].target);
    stateRef.current.lerpCamera = true;
  };

  useEffect(() => {
    if (cameraResetSignal > 0) {
      selectPreset("OVERVIEW");
    }
  }, [cameraResetSignal]);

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

    const width = container.clientWidth || 860;
    const height = container.clientHeight || 460;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x0e1114, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0e1114, 0.0135);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 220);
    camera.position.set(...CAMERA_PRESETS.OVERVIEW.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minDistance = 12;
    controls.maxDistance = 62;
    controls.target.set(...CAMERA_PRESETS.OVERVIEW.target);
    controls.update();

    const stopLerp = () => {
      stateRef.current.lerpCamera = false;
    };
    controls.addEventListener("start", stopLerp);

    // Tactical atmospheric lighting
    const hemiLight = new THREE.HemisphereLight(0x88b4d8, 0x16221c, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffe7c4, 1.05);
    sunLight.position.set(22, 34, 14);
    scene.add(sunLight);

    const fireGlowLight = new THREE.PointLight(0xf97316, 4.2, 34, 1.5);
    fireGlowLight.position.set(0, 5.5, 0);
    scene.add(fireGlowLight);

    const retardantLight = new THREE.PointLight(0x38bdf8, 2.4, 24, 1.7);
    retardantLight.position.set(5, 4.0, -5);
    scene.add(retardantLight);

    // 1. Elevated Topographic Canyon Mesh (92 x 92 heightfield with live vertex thermal shading)
    const TERRAIN_SIZE = 44;
    const SEGMENTS = 88;
    const terrainGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, SEGMENTS, SEGMENTS);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const vertexCount = posAttr.count;
    const colorArray = new Float32Array(vertexCount * 3);
    terrainGeo.setAttribute("color", new THREE.BufferAttribute(colorArray, 3));

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.06,
      flatShading: false,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    scene.add(terrainMesh);

    // Subtle elevation wireframe contour lattice overlay
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      wireframe: true,
      transparent: true,
      opacity: 0.065,
    });
    const wireOverlay = new THREE.Mesh(terrainGeo, wireMat);
    wireOverlay.position.y = 0.035;
    scene.add(wireOverlay);

    // Subtle base topographic coordinate plinth grid
    const gridHelper = new THREE.GridHelper(TERRAIN_SIZE, 22, 0x263241, 0x18202a);
    gridHelper.position.y = -3.6;
    scene.add(gridHelper);

    // 2. Glowing Cyan Aerial Phos-Chek Retardant Barrier Ribbon + Curtain
    const RETARDANT_SEGS = 44;
    const corridorLineGeo = new THREE.BufferGeometry();
    const corridorPositions = new Float32Array((RETARDANT_SEGS + 1) * 3);
    corridorLineGeo.setAttribute("position", new THREE.BufferAttribute(corridorPositions, 3));
    const corridorMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.96,
    });
    const corridorLine = new THREE.Line(corridorLineGeo, corridorMat);
    scene.add(corridorLine);

    // Translucent cyan Phos-Chek energy curtain hugging canyon terrain
    const curtainGeo = new THREE.PlaneGeometry(1, 1, RETARDANT_SEGS, 1);
    const curtainMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const curtainMesh = new THREE.Mesh(curtainGeo, curtainMat);
    scene.add(curtainMesh);

    // Vivid glowing Ember Firefront perimeter ribbon hugging terrain contours
    const FRONT_SEGS = 64;
    const fireFrontGeo = new THREE.BufferGeometry();
    fireFrontGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((FRONT_SEGS + 1) * 3), 3));
    const fireFrontMat = new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.96,
    });
    const fireFrontLoop = new THREE.Line(fireFrontGeo, fireFrontMat);
    scene.add(fireFrontLoop);

    // 3. Animated Ember & Spotting Particle Plume
    const EMBER_COUNT = 260;
    const emberPos = new Float32Array(EMBER_COUNT * 3);
    const emberCol = new Float32Array(EMBER_COUNT * 3);
    const emberPhase = new Float32Array(EMBER_COUNT);
    const emberSpread = new Float32Array(EMBER_COUNT);

    for (let i = 0; i < EMBER_COUNT; i += 1) {
      emberPhase[i] = (i * 0.6180339887) % 1.0;
      emberSpread[i] = (((i * 1.324717957) % 1.0) - 0.5) * 2.0;
      const isHot = i % 3 === 0;
      emberCol[i * 3] = 0.99;
      emberCol[i * 3 + 1] = isHot ? 0.78 : 0.45;
      emberCol[i * 3 + 2] = isHot ? 0.18 : 0.08;
    }

    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute("position", new THREE.BufferAttribute(emberPos, 3));
    emberGeo.setAttribute("color", new THREE.BufferAttribute(emberCol, 3));
    const emberMat = new THREE.PointsMaterial({
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const emberPoints = new THREE.Points(emberGeo, emberMat);
    scene.add(emberPoints);

    // 4. Wind Streamline Ribbons over Canyon
    const STREAM_COUNT = 7;
    const STREAM_PTS = 24;
    const streamLines: THREE.Line[] = [];
    for (let s = 0; s < STREAM_COUNT; s += 1) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(STREAM_PTS * 3), 3));
      const mat = new THREE.LineBasicMaterial({
        color: s % 2 === 0 ? 0x38bdf8 : 0xfbbf24,
        transparent: true,
        opacity: 0.36,
      });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      streamLines.push(line);
    }

    // 5. Stylized VLAT DC-10 Air Tanker Orbiting Drop Corridor
    const tankerGroup = new THREE.Group();
    const fuselage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 2.5, 10),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.3, roughness: 0.4 }),
    );
    fuselage.rotation.x = Math.PI / 2;
    tankerGroup.add(fuselage);

    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.07, 0.58),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.45 }),
    );
    wing.position.set(0, 0, -0.15);
    tankerGroup.add(wing);

    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.06, 0.32),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.35 }),
    );
    tail.position.set(0, 0.14, 1.05);
    tankerGroup.add(tail);

    const tailFin = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.58, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.35 }),
    );
    tailFin.position.set(0, 0.32, 1.05);
    tankerGroup.add(tailFin);

    scene.add(tankerGroup);

    // Ignition origin marker beacon
    const originBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 1.4, 12),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 }),
    );
    scene.add(originBeacon);

    const IGNITION_X = -6.5;
    const IGNITION_Z = 6.5;

    let simCycle = 0.62;
    let simTimeMs = 0;
    let lastSlope = -1;
    let frameId = 0;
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

    const updateTerrainGeometry = (slopeDeg: number) => {
      for (let i = 0; i < vertexCount; i += 1) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const vy = sampleElevation(vx, vz, slopeDeg);
        posAttr.setY(i, vy);
      }
      posAttr.needsUpdate = true;
      terrainGeo.computeVertexNormals();
      lastSlope = slopeDeg;
    };

    const shouldRun = () => !isDisposed && isDocumentVisible && isViewportVisible;

    const stopLoop = () => {
      if (frameId) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }
      isRunning = false;
      if (fpsPillRef.current && !isDisposed) {
        fpsPillRef.current.textContent = isDocumentVisible ? "IDLE | OFFSCREEN" : "PAUSED | HIDDEN";
      }
    };

    const startLoop = () => {
      if (isRunning || !shouldRun()) return;
      isRunning = true;
      lastTime = performance.now();
      fpsLastSample = lastTime;
      fpsFrames = 0;
      frameId = window.requestAnimationFrame(animate);
    };

    const animate = (now: number) => {
      if (!shouldRun()) {
        stopLoop();
        return;
      }
      frameId = window.requestAnimationFrame(animate);
      const rawDeltaMs = Math.max(0, now - lastTime);
      const dt = Math.min(rawDeltaMs / 1000, 0.05);
      lastTime = now;

      // Throttled 500ms Live FPS / Frame-Time telemetry via DOM ref (zero React re-renders)
      fpsFrames += 1;
      if (rawDeltaMs > 0 && rawDeltaMs < 250) {
        avgFrameMs = avgFrameMs * 0.88 + rawDeltaMs * 0.12;
      }
      const sampleElapsed = now - fpsLastSample;
      if (sampleElapsed >= 500) {
        const fps = Math.min(240, Math.round((fpsFrames * 1000) / sampleElapsed));
        if (fpsPillRef.current) {
          fpsPillRef.current.textContent = `${fps} FPS | ${avgFrameMs.toFixed(1)} ms`;
        }
        fpsFrames = 0;
        fpsLastSample = now;
      }

      const cur = stateRef.current;
      const p = cur.params;
      const s = cur.sim;
      const motionScale = prefersReducedMotion ? 0.18 : 1.0;

      if (Math.abs(p.slope_deg - lastSlope) > 0.01) {
        updateTerrainGeometry(p.slope_deg);
      }

      if (cur.isPlaying && !s.extinguished) {
        const speedFactor = (0.055 + Math.min(0.14, s.rate_of_spread_m_min * 0.0022)) * motionScale;
        simCycle = (simCycle + dt * speedFactor) % 1.0;
        if (simCycle < 0.22) simCycle = 0.22;
        simTimeMs += dt * 1000 * motionScale;
      } else if (s.extinguished) {
        simCycle = 0.12;
      }

      const animTime = simTimeMs;
      const azRad = (p.wind_azimuth_deg * Math.PI) / 180.0;
      const ux = Math.sin(azRad);
      const uz = -Math.cos(azRad);
      const px = Math.cos(azRad);
      const pz = Math.sin(azRad);

      // Map physical meters into 3D canyon scene units (~1 unit = 75m)
      const sceneScale = 1.0 / 75.0;
      const dropUnits = Math.min(18.5, Math.max(3.6, p.retardant_drop_distance_m * sceneScale));
      const maxHeadUncontained = Math.min(22.0, Math.max(3.5, s.final_head_distance_uncontained_m * sceneScale * 0.45));
      const rawHead = s.extinguished ? 0.4 : maxHeadUncontained * simCycle;
      const effectiveLeak = 1.0 - s.containment_effectiveness_pct / 100.0;

      const activeHead =
        p.retardant_deployed && rawHead > dropUnits
          ? dropUnits + (rawHead - dropUnits) * effectiveLeak * 0.55
          : rawHead;
      const lb = Math.max(1.0, s.length_to_breadth_ratio);
      const activeBack = Math.max(1.2, activeHead / Math.pow(lb, 1.35));
      const semiA = Math.max(0.8, 0.5 * (activeHead + activeBack));
      const semiB = Math.max(0.7, semiA / Math.pow(lb, 0.72));
      const centerShift = 0.5 * (activeHead - activeBack);
      const pulse = prefersReducedMotion ? 0.94 : 0.85 + 0.15 * Math.sin(animTime * 0.0065);

      // Update ignition beacon position
      originBeacon.position.set(
        IGNITION_X,
        sampleElevation(IGNITION_X, IGNITION_Z, p.slope_deg) + 0.7,
        IGNITION_Z,
      );

      // Update terrain vertex thermal colors (unburned forest pine + contour rings + ember front + cyan retardant swath)
      const colAttr = terrainGeo.attributes.color as THREE.BufferAttribute;
      const halfCorridor = Math.max(5.5, semiB * 1.45);
      const intensityNorm = Math.min(1.0, s.byram_intensity_kw_m / 6500.0);

      for (let i = 0; i < vertexCount; i += 1) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);

        const dx = vx - IGNITION_X;
        const dz = vz - IGNITION_Z;
        const along = dx * ux + dz * uz;
        const across = dx * px + dz * pz;

        // Topographic elevation coloring (deep obsidian sage + subtle contour lines)
        const elevNorm = Math.max(0, Math.min(1, (vy + 3.2) / 11.5));
        const contourWave = Math.abs(((vy * 0.9) % 1.0 + 1.0) % 1.0 - 0.5);
        const contourBoost = contourWave < 0.045 ? 0.08 : 0.0;

        let r = 0.08 + elevNorm * 0.08 + contourBoost * 0.4;
        let g = 0.14 + elevNorm * 0.13 + contourBoost;
        let b = 0.12 + elevNorm * 0.07 + contourBoost * 0.5;

        // Elliptical normalized fire coordinate
        const ellipX = (along - centerShift) / semiA;
        const ellipY = across / semiB;
        const radial = Math.sqrt(ellipX * ellipX + ellipY * ellipY);

        if (!s.extinguished) {
          if (radial < 0.72) {
            // Charred ash interior with glowing ember pockets
            const hotCore = Math.max(0, 1.0 - radial / 0.72);
            const coalFlicker = 0.08 * Math.sin(vx * 1.9 + vz * 1.7 + animTime * 0.004);
            r = 0.14 + hotCore * 0.22 + Math.max(0, coalFlicker);
            g = 0.06 + hotCore * 0.07;
            b = 0.05 + hotCore * 0.02;
          } else if (radial < 1.15) {
            // Vivid incandescent Ember Orange / Thermal Amber firefront band
            const band = 1.0 - Math.abs(radial - 0.94) / 0.21;
            const flameBoost = Math.pow(Math.max(0, band), 0.72) * pulse * (0.88 + 0.12 * intensityNorm);
            r = Math.min(1.0, 1.0 * flameBoost + r * (1 - flameBoost));
            g = Math.min(1.0, (0.38 + 0.44 * flameBoost) * flameBoost + g * (1 - flameBoost));
            b = 0.05 * flameBoost + b * (1 - flameBoost);
          } else if (radial < 1.34) {
            // Thermal preheating dry halo ahead of firefront
            const heat = (1.34 - radial) / 0.19;
            r += heat * 0.42;
            g += heat * 0.16;
          }
        }

        // Glowing Cyan Phos-Chek retardant swath painted onto canyon slope
        if (p.retardant_deployed && Math.abs(across) <= halfCorridor) {
          const frac = across / halfCorridor;
          const arcDist = dropUnits - 0.55 * halfCorridor * 0.2 * frac * frac;
          const distToBarrier = Math.abs(along - arcDist);
          if (distToBarrier < 1.85) {
            const cWeight = Math.pow(1.0 - distToBarrier / 1.85, 0.75) * 0.95;
            r = r * (1 - cWeight) + 0.12 * cWeight;
            g = g * (1 - cWeight) + 0.80 * cWeight;
            b = b * (1 - cWeight) + 1.0 * cWeight;
          }
        }

        colAttr.setXYZ(i, r, g, b);
      }
      colAttr.needsUpdate = true;

      // Update Fire glow light at head of advancing firefront
      const headX = IGNITION_X + activeHead * ux;
      const headZ = IGNITION_Z + activeHead * uz;
      const headY = sampleElevation(headX, headZ, p.slope_deg);
      fireGlowLight.position.set(headX, headY + 3.2, headZ);
      fireGlowLight.intensity = s.extinguished ? 0.2 : (3.4 + 2.8 * intensityNorm) * pulse;

      // Update Firefront perimeter loop hugging terrain
      fireFrontLoop.visible = !s.extinguished;
      if (!s.extinguished) {
        const ffPos = fireFrontGeo.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k <= FRONT_SEGS; k += 1) {
          const theta = (k / FRONT_SEGS) * Math.PI * 2;
          const al = centerShift + semiA * Math.cos(theta);
          const ac = semiB * Math.sin(theta);
          const fx = IGNITION_X + al * ux + ac * px;
          const fz = IGNITION_Z + al * uz + ac * pz;
          const fy = sampleElevation(fx, fz, p.slope_deg) + 0.32 + 0.12 * Math.sin(theta * 6 + animTime * 0.008);
          ffPos.setXYZ(k, fx, fy, fz);
        }
        ffPos.needsUpdate = true;
      }

      // Update Cyan Phos-Chek corridor ribbon & energy curtain
      corridorLine.visible = p.retardant_deployed;
      curtainMesh.visible = p.retardant_deployed;
      tankerGroup.visible = p.retardant_deployed;
      retardantLight.visible = p.retardant_deployed;

      if (p.retardant_deployed) {
        const linePos = corridorLineGeo.attributes.position as THREE.BufferAttribute;
        const cPos = curtainGeo.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k <= RETARDANT_SEGS; k += 1) {
          const frac = (k / RETARDANT_SEGS) * 2.0 - 1.0;
          const arcAlong = dropUnits - 0.55 * halfCorridor * 0.2 * frac * frac;
          const ac = frac * halfCorridor;
          const cx = IGNITION_X + arcAlong * ux + ac * px;
          const cz = IGNITION_Z + arcAlong * uz + ac * pz;
          const cy = sampleElevation(cx, cz, p.slope_deg);
          linePos.setXYZ(k, cx, cy + 0.35, cz);

          // Top and bottom vertices of PlaneGeometry(1, 1, RETARDANT_SEGS, 1)
          const topIdx = k;
          const botIdx = RETARDANT_SEGS + 1 + k;
          cPos.setXYZ(topIdx, cx, cy + 2.35 + 0.3 * Math.sin(animTime * 0.004 + k * 0.4), cz);
          cPos.setXYZ(botIdx, cx, cy + 0.08, cz);
        }
        linePos.needsUpdate = true;
        cPos.needsUpdate = true;

        const retCenterX = IGNITION_X + dropUnits * ux;
        const retCenterZ = IGNITION_Z + dropUnits * uz;
        retardantLight.position.set(
          retCenterX,
          sampleElevation(retCenterX, retCenterZ, p.slope_deg) + 3.5,
          retCenterZ,
        );

        // Animate VLAT DC-10 Air Tanker flying along retardant corridor
        const passFrac = Math.sin(animTime * 0.00075);
        const dirSign = Math.cos(animTime * 0.00075) >= 0 ? 1 : -1;
        const ac = passFrac * halfCorridor * 1.15;
        const arcAlong = dropUnits - 0.55 * halfCorridor * 0.2 * passFrac * passFrac;
        const tx = IGNITION_X + arcAlong * ux + ac * px;
        const tz = IGNITION_Z + arcAlong * uz + ac * pz;
        const ty = sampleElevation(tx, tz, p.slope_deg) + 5.2;
        tankerGroup.position.set(tx, ty, tz);
        const headingAngle = Math.atan2(px * dirSign, pz * dirSign);
        tankerGroup.rotation.set(0, headingAngle, -0.18 * passFrac);
      }

      // Update Ember Spotting Plume drifting downwind
      const ePos = emberGeo.attributes.position as THREE.BufferAttribute;
      const windSpeedFactor = 0.25 + (p.wind_speed_kmh / 50.0) * 1.2;
      const spotReachUnits = Math.min(11.0, Math.max(1.2, s.spotting_distance_m * sceneScale));
      for (let i = 0; i < EMBER_COUNT; i += 1) {
        if (s.extinguished) {
          ePos.setXYZ(i, IGNITION_X, -20, IGNITION_Z);
          continue;
        }
        const life = (emberPhase[i] + animTime * 0.00028 * windSpeedFactor) % 1.0;
        const angleOnFront = emberSpread[i] * 1.25;
        const spawnAlong = centerShift + semiA * Math.cos(angleOnFront);
        const spawnAcross = semiB * Math.sin(angleOnFront);
        const drift = life * spotReachUnits;
        const ex = IGNITION_X + (spawnAlong + drift) * ux + spawnAcross * px;
        const ez = IGNITION_Z + (spawnAlong + drift) * uz + spawnAcross * pz;
        const groundY = sampleElevation(ex, ez, p.slope_deg);
        const lift = Math.sin(life * Math.PI) * (2.6 + s.flame_length_m * 0.42);
        ePos.setXYZ(i, ex, groundY + 0.28 + lift, ez);
      }
      ePos.needsUpdate = true;

      // Update Wind Streamline Ribbons
      const windFlowT = animTime * 0.0012 * (0.4 + p.wind_speed_kmh / 35.0);
      streamLines.forEach((line, idx) => {
        const attr = line.geometry.attributes.position as THREE.BufferAttribute;
        const lateral = ((idx / (STREAM_COUNT - 1)) - 0.5) * 28.0;
        for (let j = 0; j < STREAM_PTS; j += 1) {
          const frac = j / (STREAM_PTS - 1);
          const along = -18.0 + frac * 36.0;
          const wx = along * ux + lateral * px;
          const wz = along * uz + lateral * pz;
          const wy = sampleElevation(wx, wz, p.slope_deg) + 3.4 + 0.55 * Math.sin(frac * 9.0 - windFlowT + idx);
          attr.setXYZ(j, wx, wy, wz);
        }
        attr.needsUpdate = true;
      });

      if (cur.lerpCamera) {
        const camAlpha = prefersReducedMotion ? 0.65 : 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(cur.targetCamPos, camAlpha);
        controls.target.lerp(cur.targetCamLook, camAlpha);
        if (
          camera.position.distanceTo(cur.targetCamPos) < 0.08 &&
          controls.target.distanceTo(cur.targetCamLook) < 0.08
        ) {
          cur.lerpCamera = false;
        }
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

    updateTerrainGeometry(stateRef.current.params.slope_deg);
    startLoop();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 860;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      isDisposed = true;
      stopLoop();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      intersectionObserver?.disconnect();
      reducedMotionQuery?.removeEventListener?.("change", handleReducedMotionChange);
      window.removeEventListener("resize", handleResize);
      controls.removeEventListener("start", stopLerp);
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
  }, []);

  return (
    <div className="viewport-panel">
      <div className="viewport-toolbar">
        <div className="preset-group" role="group" aria-label="Camera Presets">
          {(["OVERVIEW", "RIDGE", "THERMAL"] as CameraPreset[]).map((key) => (
            <button
              key={key}
              type="button"
              className={`hud-btn ${preset === key ? "hud-btn-active" : ""}`}
              onClick={() => selectPreset(key)}
            >
              {key === "OVERVIEW" ? t.camOverview : key === "RIDGE" ? t.camRidge : t.camThermal}
            </button>
          ))}
        </div>

        <div className="viewport-actions">
          <span
            className="fps-telemetry-pill"
            data-testid="fps-telemetry-pill"
            aria-label={t.fpsLabel}
          >
            <span className="fps-dot" />
            <span ref={fpsPillRef}>60 FPS | 16.7 ms</span>
          </span>

          <button
            type="button"
            className="hud-btn"
            onClick={onTogglePlay}
          >
            {isPlaying ? <PauseIcon /> : <PlayIcon />}
            <span>{isPlaying ? t.pauseSim : t.playSim}</span>
          </button>

          <button
            type="button"
            className={`hud-btn ${params.retardant_deployed ? "hud-btn-cyan" : "hud-btn-ember"}`}
            onClick={onToggleRetardant}
          >
            <ShieldIcon className="icon-xs" />
            <span>{params.retardant_deployed ? t.recallRetardant : t.deployRetardant}</span>
          </button>
        </div>
      </div>

      <div className="viewport-stage">
        {webglFailed ? (
          <TopographicSvgFallback params={params} sim={sim} t={t} />
        ) : (
          <div ref={mountRef} className="webgl-mount" aria-label="3D Wildfire Canyon Twin" />
        )}

        <div className="viewport-hud-overlay">
          <span className={`status-pill ${params.retardant_deployed ? "pill-cyan" : "pill-ember"}`}>
            {params.retardant_deployed ? t.retardantActiveTag : t.retardantStandbyTag}
          </span>
          <span className="status-pill pill-slate">
            {`WIND ${params.wind_speed_kmh} KM/H @ ${params.wind_azimuth_deg} DEG | SLOPE ${params.slope_deg} DEG`}
          </span>
        </div>

        <div className="viewport-caption">{t.sceneCaption}</div>
      </div>
    </div>
  );
}
