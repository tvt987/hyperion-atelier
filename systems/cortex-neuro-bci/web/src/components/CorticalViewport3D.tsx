import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { ChannelTelemetry, MentalState, NeuralArc } from "../engine/neuroDsp";
import type { Translations } from "../i18n/translations";

export type CameraPreset = "cortex" | "motor" | "top";

interface CorticalViewport3DProps {
  channels: ChannelTelemetry[];
  arcs: NeuralArc[];
  mentalState: MentalState;
  selectedChannel: string;
  onSelectChannel: (name: string) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  cameraResetSignal?: number;
  t: Translations;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  cortex: { pos: [2.58, 1.78, 2.68], target: [0, 0.24, 0] },
  motor: { pos: [0.06, 2.35, 2.55], target: [0, 0.34, 0] },
  top: { pos: [0.0, 3.65, 0.24], target: [0, 0.15, 0] },
};

const COLOR_TEAL = new THREE.Color("#0d9488");
const COLOR_VIOLET = new THREE.Color("#6d28d9");
const COLOR_CORAL = new THREE.Color("#e11d48");

function activityToColor(activity: number): THREE.Color {
  const clamped = Math.max(0, Math.min(1, activity));
  if (clamped < 0.5) {
    return COLOR_TEAL.clone().lerp(COLOR_VIOLET, clamped * 2.0);
  }
  return COLOR_VIOLET.clone().lerp(COLOR_CORAL, (clamped - 0.5) * 2.0);
}

function activityToHex(activity: number): string {
  return `#${activityToColor(activity).getHexString()}`;
}

function arcBandColor(band: NeuralArc["band"]): number {
  if (band === "p300") return 0xe11d48;
  if (band === "mu") return 0x0d9488;
  if (band === "gamma") return 0x4f46e5;
  return 0x6d28d9;
}

function createCorticalHemisphereGeometry(side: -1 | 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.84, 36, 28);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Flatten medial wall facing longitudinal fissure
    if (side === -1 && x > 0.14) x = 0.14 + (x - 0.14) * 0.25;
    if (side === 1 && x < -0.14) x = -0.14 + (x + 0.14) * 0.25;

    // Anatomical elongation front-to-back (z) and slight parietal height
    x *= 0.56;
    y *= 0.78;
    z *= 1.06;

    // Subtle organic gyral/sulcal cortical ridges
    const gyri =
      0.022 * Math.sin(x * 13.0 + z * 9.0) * Math.cos(y * 11.0 - z * 7.0) +
      0.014 * Math.cos(z * 16.0 + y * 8.0);

    const len = Math.sqrt(x * x + y * y + z * z) || 1.0;
    x += (x / len) * gyri + side * 0.31;
    y += (y / len) * gyri + 0.24;
    z += (z / len) * gyri;

    // Taper inferior brainstem base smoothly
    if (y < -0.05) {
      x *= 0.88;
      z *= 0.92;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

const FallbackSvgTopography: React.FC<{
  channels: ChannelTelemetry[];
  arcs: NeuralArc[];
  selectedChannel: string;
  onSelectChannel: (name: string) => void;
  t: Translations;
}> = ({ channels, arcs, selectedChannel, onSelectChannel, t }) => {
  const byName = new Map(channels.map((c) => [c.name, c]));
  const project = (c: ChannelTelemetry) => {
    const px = 210 + c.x * 138;
    const py = 185 - c.z * 138;
    return { px, py };
  };

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "16px" }}>
      <div style={{ fontSize: "12px", fontWeight: 700, color: "#111827", marginBottom: "2px" }}>{t.viewport.fallbackTitle}</div>
      <div style={{ fontSize: "11px", color: "#6b7280", marginBottom: "6px" }}>{t.viewport.fallbackSubtitle}</div>
      <svg viewBox="0 0 420 365" style={{ width: "100%", maxWidth: "400px", height: "auto" }} role="img" aria-label={t.viewport.fallbackTitle}>
        <polygon points="210,16 196,42 224,42" fill="#e5e7eb" stroke="#9ca3af" strokeWidth="1.5" />
        <ellipse cx="52" cy="185" rx="12" ry="30" fill="#f3f4f6" stroke="#9ca3af" strokeWidth="1.5" />
        <ellipse cx="368" cy="185" rx="12" ry="30" fill="#f3f4f6" stroke="#9ca3af" strokeWidth="1.5" />
        <circle cx="210" cy="185" r="152" fill="#ffffff" stroke="#d1d5db" strokeWidth="2" />
        <line x1="210" y1="33" x2="210" y2="337" stroke="#e5e7eb" strokeDasharray="4 4" />
        <line x1="58" y1="185" x2="362" y2="185" stroke="#e5e7eb" strokeDasharray="4 4" />
        {arcs.map((arc) => {
          const s = byName.get(arc.source);
          const d = byName.get(arc.target);
          if (!s || !d) return null;
          const p1 = project(s);
          const p2 = project(d);
          const stroke = `#${arcBandColor(arc.band).toString(16).padStart(6, "0")}`;
          return (
            <line
              key={`${arc.source}-${arc.target}`}
              x1={p1.px}
              y1={p1.py}
              x2={p2.px}
              y2={p2.py}
              stroke={stroke}
              strokeWidth={1.6 + arc.strength * 1.8}
              strokeOpacity="0.65"
            />
          );
        })}
        {channels.map((c) => {
          const { px, py } = project(c);
          const isSel = c.name === selectedChannel;
          return (
            <g key={c.name} onClick={() => onSelectChannel(c.name)} style={{ cursor: "pointer" }}>
              <circle
                cx={px}
                cy={py}
                r={isSel ? 8.5 : 5.5 + c.normalized_activity * 2.5}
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
  onSelectChannel,
  isPlaying,
  onTogglePlay,
  cameraResetSignal = 0,
  t,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const [preset, setPreset] = useState<CameraPreset>("cortex");
  const [webglFailed, setWebglFailed] = useState(false);

  const presetRef = useRef<CameraPreset>("cortex");
  const channelsRef = useRef<ChannelTelemetry[]>(channels);
  const arcsRef = useRef<NeuralArc[]>(arcs);
  const selectedRef = useRef<string>(selectedChannel);
  const onSelectRef = useRef(onSelectChannel);
  const isPlayingRef = useRef<boolean>(isPlaying);

  presetRef.current = preset;
  channelsRef.current = channels;
  arcsRef.current = arcs;
  selectedRef.current = selectedChannel;
  onSelectRef.current = onSelectChannel;
  isPlayingRef.current = isPlaying;

  // Dynamic scene refs updated smoothly without recreating WebGL context
  const sensorMeshesRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const haloMeshesRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const arcGroupRef = useRef<THREE.Group | null>(null);
  const arcPulsesRef = useRef<Array<{ mesh: THREE.Mesh; curve: THREE.QuadraticBezierCurve3; speed: number; phase: number }>>([]);
  const targetCamPosRef = useRef(new THREE.Vector3(...CAMERA_PRESETS.cortex.pos));
  const targetLookAtRef = useRef(new THREE.Vector3(...CAMERA_PRESETS.cortex.target));
  const cameraLerpActiveRef = useRef(false);

  const applyPreset = (next: CameraPreset) => {
    setPreset(next);
    const cfg = CAMERA_PRESETS[next];
    targetCamPosRef.current.set(...cfg.pos);
    targetLookAtRef.current.set(...cfg.target);
    cameraLerpActiveRef.current = true;
  };

  useEffect(() => {
    if (cameraResetSignal > 0) {
      applyPreset("cortex");
    }
  }, [cameraResetSignal]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    if (!gl) {
      renderer.dispose();
      setWebglFailed(true);
      return;
    }

    const width = Math.max(300, host.clientWidth);
    const height = Math.max(280, host.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    host.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(...CAMERA_PRESETS.cortex.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.0;
    controls.maxDistance = 5.5;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.target.set(...CAMERA_PRESETS.cortex.target);
    const handleControlsStart = () => {
      cameraLerpActiveRef.current = false;
    };
    controls.addEventListener("start", handleControlsStart);

    // Clinical daylight 3-point studio illumination
    const ambient = new THREE.AmbientLight(0xffffff, 1.35);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xf8faff, 1.45);
    keyLight.position.set(3.5, 5.0, 3.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.75);
    fillLight.position.set(-4.0, 2.2, -2.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xede9fe, 0.7);
    rimLight.position.set(0.0, 3.0, -4.5);
    scene.add(rimLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Sterile clinical stereo reference platform ring
    const baseRingGeo = new THREE.RingGeometry(1.36, 1.42, 72);
    baseRingGeo.rotateX(-Math.PI / 2);
    const baseRingMat = new THREE.MeshBasicMaterial({
      color: 0xd1d5db,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
    baseRing.position.y = -0.34;
    rootGroup.add(baseRing);

    const gridHelper = new THREE.PolarGridHelper(1.36, 8, 4, 64, 0xdbe3ee, 0xe5e7eb);
    gridHelper.position.y = -0.35;
    rootGroup.add(gridHelper);

    // Dual cerebral hemisphere cortical meshes
    const brainMat = new THREE.MeshStandardMaterial({
      color: 0xd9e1ef,
      roughness: 0.56,
      metalness: 0.06,
      transparent: true,
      opacity: 0.88,
    });
    const leftHemi = new THREE.Mesh(createCorticalHemisphereGeometry(-1), brainMat);
    const rightHemi = new THREE.Mesh(createCorticalHemisphereGeometry(1), brainMat);
    rootGroup.add(leftHemi, rightHemi);

    // Translucent clinical glass scalp shell (radius 1.12, centered at y=0.14)
    const SCALP_R = 1.12;
    const SCALP_Y = 0.14;
    const scalpGeo = new THREE.SphereGeometry(SCALP_R, 42, 32);
    const scalpMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0.0,
      transparent: true,
      opacity: 0.22,
      transmission: 0.25,
      depthWrite: false,
    });
    const scalpShell = new THREE.Mesh(scalpGeo, scalpMat);
    scalpShell.position.y = SCALP_Y;
    rootGroup.add(scalpShell);

    // Subtle clinical meridian rings (sagittal + coronal motor strip + equatorial 10-20 belt)
    const meridianMat = new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.7 });
    const motorStripMat = new THREE.LineBasicMaterial({ color: 0x6d28d9, transparent: true, opacity: 0.45 });

    const buildArcRing = (points: THREE.Vector3[], mat: THREE.LineBasicMaterial) => {
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      return new THREE.Line(geo, mat);
    };

    const sagittalPts: THREE.Vector3[] = [];
    const coronalPts: THREE.Vector3[] = [];
    const equatorPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i += 1) {
      const a = (i / 64) * Math.PI * 2;
      const rM = SCALP_R + 0.008;
      if (i <= 32) {
        const theta = -0.15 + (i / 32) * (Math.PI + 0.3);
        sagittalPts.push(new THREE.Vector3(0, SCALP_Y + Math.sin(theta) * rM, Math.cos(theta) * rM));
        coronalPts.push(new THREE.Vector3(Math.cos(theta) * rM, SCALP_Y + Math.sin(theta) * rM, 0));
      }
      equatorPts.push(new THREE.Vector3(Math.cos(a) * rM * 0.98, SCALP_Y + 0.22, Math.sin(a) * rM * 0.98));
    }
    rootGroup.add(
      buildArcRing(sagittalPts, meridianMat),
      buildArcRing(coronalPts, motorStripMat),
      buildArcRing(equatorPts, meridianMat),
    );

    // Nasion (anterior +Z orientation nose cone)
    const nasionGeo = new THREE.ConeGeometry(0.11, 0.22, 4);
    nasionGeo.rotateX(Math.PI / 2);
    const nasionMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.1 });
    const nasion = new THREE.Mesh(nasionGeo, nasionMat);
    nasion.position.set(0, SCALP_Y + 0.04, SCALP_R + 0.08);
    rootGroup.add(nasion);

    // 64 International 10-10 Electrode Sensors
    const sensorGroup = new THREE.Group();
    rootGroup.add(sensorGroup);
    const sensorGeo = new THREE.SphereGeometry(0.044, 16, 16);
    const collarGeo = new THREE.TorusGeometry(0.056, 0.011, 8, 20);
    const haloGeo = new THREE.RingGeometry(0.068, 0.095, 24);
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.55 });

    const sensorMap = new Map<string, THREE.Mesh>();
    const haloMap = new Map<string, THREE.Mesh>();
    const clickableMeshes: THREE.Mesh[] = [];

    for (const ch of channelsRef.current) {
      const normal = new THREE.Vector3(ch.x, ch.y, ch.z).normalize();
      const pos = normal.clone().multiplyScalar(SCALP_R + 0.028);
      pos.y += SCALP_Y;

      const mat = new THREE.MeshStandardMaterial({
        color: activityToColor(ch.normalized_activity),
        emissive: activityToColor(ch.normalized_activity),
        emissiveIntensity: 0.25 + ch.normalized_activity * 0.55,
        roughness: 0.25,
        metalness: 0.15,
      });
      const sphere = new THREE.Mesh(sensorGeo, mat);
      sphere.position.copy(pos);
      sphere.userData = { channelName: ch.name };
      sensorGroup.add(sphere);
      sensorMap.set(ch.name, sphere);
      clickableMeshes.push(sphere);

      const collar = new THREE.Mesh(collarGeo, collarMat);
      collar.position.copy(pos);
      collar.lookAt(pos.clone().add(normal));
      sensorGroup.add(collar);

      const haloMat = new THREE.MeshBasicMaterial({
        color: activityToColor(ch.normalized_activity),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: ch.normalized_activity > 0.52 ? 0.55 : 0.0,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.copy(pos.clone().add(normal.clone().multiplyScalar(0.01)));
      halo.lookAt(pos.clone().add(normal.clone().multiplyScalar(2.0)));
      sensorGroup.add(halo);
      haloMap.set(ch.name, halo);
    }

    sensorMeshesRef.current = sensorMap;
    haloMeshesRef.current = haloMap;

    const arcGroup = new THREE.Group();
    rootGroup.add(arcGroup);
    arcGroupRef.current = arcGroup;

    // Raycaster for interactive electrode selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const name = hits[0].object.userData.channelName as string | undefined;
        if (name) onSelectRef.current(name);
      }
    };
    renderer.domElement.addEventListener("pointerdown", handlePointerDown);

    const handleResize = () => {
      if (!host) return;
      const w = Math.max(280, host.clientWidth);
      const h = Math.max(260, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    let rafId = 0;
    let isRunning = false;
    let isDisposed = false;
    let isDocumentVisible = !document.hidden;
    let isViewportVisible = true;
    let lastTime = performance.now();
    let simElapsed = 0;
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
        if (fpsPillRef.current) {
          fpsPillRef.current.textContent = `${fps} FPS | ${avgFrameMs.toFixed(1)} ms`;
        }
        fpsFrames = 0;
        fpsLastSample = now;
      }

      const motionScale = prefersReducedMotion ? 0.18 : 1.0;
      if (isPlayingRef.current) {
        simElapsed += dt * motionScale;
      }

      if (cameraLerpActiveRef.current) {
        const camAlpha = prefersReducedMotion ? 0.65 : 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(targetCamPosRef.current, camAlpha);
        controls.target.lerp(targetLookAtRef.current, camAlpha);
        if (
          camera.position.distanceTo(targetCamPosRef.current) < 0.02 &&
          controls.target.distanceTo(targetLookAtRef.current) < 0.02
        ) {
          cameraLerpActiveRef.current = false;
        }
      }

      // Gentle cortical breathing micro-oscillation on electrode halos & traveling arc pulses
      for (const ch of channelsRef.current) {
        const halo = haloMap.get(ch.name);
        if (halo) {
          const isSel = ch.name === selectedRef.current;
          const mat = halo.material as THREE.MeshBasicMaterial;
          if (isSel || ch.normalized_activity > 0.5) {
            const pulse = prefersReducedMotion ? 1.04 : 1.0 + 0.24 * Math.sin(simElapsed * 4.2 + ch.index * 0.3);
            halo.scale.set(pulse, pulse, 1.0);
            mat.opacity = isSel ? 0.85 : Math.min(0.75, ch.normalized_activity * 0.72);
          } else {
            mat.opacity = 0.0;
          }
        }
      }

      for (const p of arcPulsesRef.current) {
        const u = (simElapsed * p.speed + p.phase) % 1.0;
        const pt = p.curve.getPointAt(u);
        p.mesh.position.copy(pt);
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
      intersectionObserver.observe(host);
    }

    startLoop();

    return () => {
      isDisposed = true;
      stopLoop();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      intersectionObserver?.disconnect();
      reducedMotionQuery?.removeEventListener?.("change", handleReducedMotionChange);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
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
      host.replaceChildren();
    };
  }, []);

  // Dynamically update 64 electrode colors & firing inter-hemispheric neural arcs when state/DSP updates
  useEffect(() => {
    if (webglFailed) return;
    const SCALP_R = 1.12;
    const SCALP_Y = 0.14;
    const byName = new Map(channels.map((c) => [c.name, c]));

    for (const ch of channels) {
      const mesh = sensorMeshesRef.current.get(ch.name);
      const halo = haloMeshesRef.current.get(ch.name);
      const col = activityToColor(ch.normalized_activity);
      const isSel = ch.name === selectedChannel;
      if (mesh) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.color.copy(col);
        mat.emissive.copy(col);
        mat.emissiveIntensity = isSel ? 0.95 : 0.22 + ch.normalized_activity * 0.6;
        const s = isSel ? 1.48 : 0.92 + ch.normalized_activity * 0.36;
        mesh.scale.set(s, s, s);
      }
      if (halo) {
        const hMat = halo.material as THREE.MeshBasicMaterial;
        hMat.color.copy(isSel ? new THREE.Color("#111827") : col);
      }
    }

    const arcGroup = arcGroupRef.current;
    if (!arcGroup) return;

    while (arcGroup.children.length > 0) {
      const child = arcGroup.children.pop();
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
    arcPulsesRef.current = [];

    const pulseGeo = new THREE.SphereGeometry(0.032, 12, 12);
    arcs.forEach((arc, idx) => {
      const src = byName.get(arc.source);
      const dst = byName.get(arc.target);
      if (!src || !dst) return;

      const p0 = new THREE.Vector3(src.x, src.y, src.z).normalize().multiplyScalar(SCALP_R + 0.032);
      p0.y += SCALP_Y;
      const p2 = new THREE.Vector3(dst.x, dst.y, dst.z).normalize().multiplyScalar(SCALP_R + 0.032);
      p2.y += SCALP_Y;
      const midDir = p0
        .clone()
        .add(p2)
        .multiplyScalar(0.5)
        .sub(new THREE.Vector3(0, SCALP_Y, 0))
        .normalize();
      const lift = SCALP_R + 0.17 + arc.strength * 0.13;
      const p1 = midDir.multiplyScalar(lift);
      p1.y += SCALP_Y;

      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      const colorHex = arcBandColor(arc.band);
      const tubeGeo = new THREE.TubeGeometry(curve, 28, 0.008 + arc.strength * 0.006, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.65,
      });
      arcGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

      const pulseMat = new THREE.MeshBasicMaterial({ color: colorHex });
      const pulseMesh = new THREE.Mesh(pulseGeo.clone(), pulseMat);
      arcGroup.add(pulseMesh);
      arcPulsesRef.current.push({
        mesh: pulseMesh,
        curve,
        speed: 0.48 + arc.strength * 0.35,
        phase: (idx * 0.19) % 1.0,
      });
    });
    pulseGeo.dispose();
  }, [channels, arcs, selectedChannel, mentalState, webglFailed]);

  const activeInfo = channels.find((c) => c.name === selectedChannel) ?? channels[28];

  return (
    <div className="lab-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">{t.viewport.title}</h2>
          <p className="card-subtitle">{t.viewport.subtitle}</p>
        </div>
        <div className="stage-header-badges">
          <span
            className="fps-telemetry-pill"
            data-testid="fps-telemetry-pill"
            aria-label={t.viewport.fpsLabel}
          >
            <span className="fps-dot" />
            <span ref={fpsPillRef}>60 FPS | 16.7 ms</span>
          </span>
          <span className="badge badge--violet">{t.states[mentalState]}</span>
        </div>
      </div>

      <div className="viewport-frame">
        {webglFailed ? (
          <FallbackSvgTopography
            channels={channels}
            arcs={arcs}
            selectedChannel={selectedChannel}
            onSelectChannel={onSelectChannel}
            t={t}
          />
        ) : (
          <div ref={hostRef} className="viewport-canvas-host" />
        )}

        <div className="viewport-overlay-top">
          <div className="preset-group" role="group" aria-label="Camera Presets">
            <button
              type="button"
              className={`preset-btn ${preset === "cortex" ? "active" : ""}`}
              onClick={() => applyPreset("cortex")}
            >
              {t.viewport.presetCortex}
            </button>
            <button
              type="button"
              className={`preset-btn ${preset === "motor" ? "active" : ""}`}
              onClick={() => applyPreset("motor")}
            >
              {t.viewport.presetMotor}
            </button>
            <button
              type="button"
              className={`preset-btn ${preset === "top" ? "active" : ""}`}
              onClick={() => applyPreset("top")}
            >
              {t.viewport.presetTopDown}
            </button>
            <button
              type="button"
              className={`preset-btn ${!isPlaying ? "active" : ""}`}
              onClick={onTogglePlay}
            >
              {isPlaying ? t.viewport.pauseSim : t.viewport.playSim}
            </button>
          </div>

          {activeInfo && (
            <div className="sensor-chip">
              <strong>{activeInfo.name}</strong>
              <span>{activeInfo.lobe}</span>
              <span>ERD {activeInfo.erd_pct > 0 ? `+${activeInfo.erd_pct}` : activeInfo.erd_pct}%</span>
              <span>{activeInfo.impedance_kohm} kOhm</span>
            </div>
          )}
        </div>
      </div>

      <div className="viewport-footer-bar">
        <div className="colorbar-legend">
          <span>{t.viewport.legendLow}</span>
          <span className="colorbar-strip" />
          <span>{t.viewport.legendMid}</span>
          <span>/</span>
          <span>{t.viewport.legendHigh}</span>
        </div>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ink-muted)" }}>
          {t.viewport.dragHint}
        </span>
      </div>

      {activeInfo && (
        <div className="mini-stat-grid mini-stat-grid--4" style={{ marginTop: "12px" }}>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.viewport.selectedSensor}</div>
            <div className="mini-stat-val" style={{ color: "var(--accent-violet)" }}>
              {activeInfo.name} ({activeInfo.hemisphere})
            </div>
          </div>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.viewport.erd}</div>
            <div
              className="mini-stat-val"
              style={{ color: activeInfo.erd_pct < -15 ? "var(--accent-coral)" : "var(--accent-teal)" }}
            >
              {activeInfo.erd_pct > 0 ? `+${activeInfo.erd_pct.toFixed(1)}` : activeInfo.erd_pct.toFixed(1)}%
            </div>
          </div>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.viewport.alphaPwr}</div>
            <div className="mini-stat-val">{activeInfo.alpha_power.toFixed(1)} uV2</div>
          </div>
          <div className="mini-stat">
            <div className="mini-stat-label">{t.viewport.impedance}</div>
            <div className="mini-stat-val">{activeInfo.impedance_kohm.toFixed(2)} kOhm</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CorticalViewport3D;
