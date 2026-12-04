import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type {
  AllReduceResponse,
  CollectiveAlgo,
  InterconnectId,
  ParallelismMfuResponse,
  StragglerEttrResponse,
} from "../engine/fabricEngine";
import { INTERCONNECT_SPECS } from "../engine/fabricEngine";
import type { TranslationCatalog } from "../i18n/translations";

export type CameraPreset = "SUPERPOD" | "NVSWITCH" | "RING-FLOW";
export type CollectiveVisualMode = "AUTO" | "RING" | "DOUBLE_BINARY_TREE";

interface SuperPodFabric3DProps {
  t: TranslationCatalog;
  isPlaying: boolean;
  onTogglePlay: () => void;
  cameraPreset: CameraPreset;
  onSelectPreset: (preset: CameraPreset) => void;
  resetSignal: number;
  collectiveMode: CollectiveVisualMode;
  onCollectiveModeChange: (mode: CollectiveVisualMode) => void;
  interconnect: InterconnectId;
  onInterconnectChange: (ic: InterconnectId) => void;
  autoFailoverEnabled: boolean;
  onToggleAutoFailover: () => void;
  stragglerSeverityPct: number;
  onStragglerSeverityChange: (val: number) => void;
  allReduce: AllReduceResponse;
  parallelism: ParallelismMfuResponse;
  ettr: StragglerEttrResponse;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  SUPERPOD: {
    pos: new THREE.Vector3(0.5, 5.6, 13.8),
    target: new THREE.Vector3(0, 2.85, 0),
  },
  NVSWITCH: {
    pos: new THREE.Vector3(-4.1, 3.15, 5.8),
    target: new THREE.Vector3(-1.8, 2.7, 0.1),
  },
  "RING-FLOW": {
    pos: new THREE.Vector3(5.4, 8.2, 8.8),
    target: new THREE.Vector3(0.2, 4.35, 0),
  },
};

function disposeObjectTree(scene: THREE.Scene): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === "function") {
      geometries.add(mesh.geometry);
    }
    const rawMat = mesh.material;
    if (rawMat) {
      const matList = Array.isArray(rawMat) ? rawMat : [rawMat];
      for (const mat of matList) {
        materials.add(mat);
        const std = mat as THREE.MeshStandardMaterial;
        const candidates = [
          std.map,
          std.emissiveMap,
          std.normalMap,
          std.roughnessMap,
          std.metalnessMap,
          std.alphaMap,
          std.aoMap,
        ];
        for (const tex of candidates) {
          if (tex) {
            textures.add(tex);
          }
        }
      }
    }
  });

  textures.forEach((tex) => tex.dispose());
  materials.forEach((mat) => mat.dispose());
  geometries.forEach((geo) => geo.dispose());
}

export default function SuperPodFabric3D({
  t,
  isPlaying,
  onTogglePlay,
  cameraPreset,
  onSelectPreset,
  resetSignal,
  collectiveMode,
  onCollectiveModeChange,
  interconnect,
  onInterconnectChange,
  autoFailoverEnabled,
  onToggleAutoFailover,
  stragglerSeverityPct,
  onStragglerSeverityChange,
  allReduce,
  parallelism,
  ettr,
}: SuperPodFabric3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsRef = useRef<HTMLSpanElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const activeAlgo: CollectiveAlgo =
    collectiveMode === "AUTO" ? allReduce.recommendedAlgorithm : collectiveMode;

  const stateRef = useRef({
    isPlaying,
    activeAlgo,
    autoFailoverEnabled,
    stragglerSeverityPct,
    cameraPreset,
    transitionActive: false,
    targetPos: CAMERA_PRESETS.SUPERPOD.pos.clone(),
    targetLook: CAMERA_PRESETS.SUPERPOD.target.clone(),
  });

  useEffect(() => {
    stateRef.current.isPlaying = isPlaying;
    stateRef.current.activeAlgo = activeAlgo;
    stateRef.current.autoFailoverEnabled = autoFailoverEnabled;
    stateRef.current.stragglerSeverityPct = stragglerSeverityPct;
  }, [isPlaying, activeAlgo, autoFailoverEnabled, stragglerSeverityPct]);

  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraPreset];
    stateRef.current.cameraPreset = cameraPreset;
    stateRef.current.targetPos.copy(preset.pos);
    stateRef.current.targetLook.copy(preset.target);
    stateRef.current.transitionActive = true;
  }, [cameraPreset, resetSignal]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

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

    const width = Math.max(mount.clientWidth, 320);
    const height = Math.max(mount.clientHeight, 300);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x090b10, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    mount.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x090b10, 0.026);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.copy(CAMERA_PRESETS.SUPERPOD.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 4.2;
    controls.maxDistance = 24;
    controls.target.copy(CAMERA_PRESETS.SUPERPOD.target);
    controls.update();

    const onControlStart = () => {
      stateRef.current.transitionActive = false;
    };
    controls.addEventListener("start", onControlStart);

    // Lighting — Datacenter Cryo-Copper Studio Rig
    const ambient = new THREE.AmbientLight(0x8fa8c8, 0.72);
    scene.add(ambient);

    const keyCopper = new THREE.DirectionalLight(0xf59e0b, 1.35);
    keyCopper.position.copy(new THREE.Vector3(-8, 12, 9));
    scene.add(keyCopper);

    const fillCyan = new THREE.DirectionalLight(0x06b6d4, 1.15);
    fillCyan.position.copy(new THREE.Vector3(9, 10, -6));
    scene.add(fillCyan);

    const underCoolant = new THREE.PointLight(0x10b981, 2.2, 16);
    underCoolant.position.copy(new THREE.Vector3(0, 0.9, 2.5));
    scene.add(underCoolant);

    // Datacenter Obsidian Floor & Cryo-Grid
    const floorGeo = new THREE.PlaneGeometry(34, 24);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f17,
      roughness: 0.72,
      metalness: 0.35,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const grid = new THREE.GridHelper(28, 28, 0x1e293b, 0x121826);
    grid.position.y = 0.01;
    scene.add(grid);

    // Emerald Underfloor Liquid-Cooling CDU Trench
    const trenchGeo = new THREE.BoxGeometry(14.8, 0.06, 1.6);
    const trenchMat = new THREE.MeshStandardMaterial({
      color: 0x064e3b,
      emissive: 0x10b981,
      emissiveIntensity: 0.62,
      roughness: 0.25,
      metalness: 0.6,
    });
    const trench = new THREE.Mesh(trenchGeo, trenchMat);
    trench.position.copy(new THREE.Vector3(0, 0.03, 0));
    scene.add(trench);

    // Shared Materials & Geometries for 4 NVL72 SuperPOD Cabinets
    const rackXs = [-5.4, -1.8, 1.8, 5.4];
    const chassisGeo = new THREE.BoxGeometry(2.35, 5.2, 1.65);
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x121724,
      roughness: 0.36,
      metalness: 0.78,
    });
    const edgeWireGeo = new THREE.EdgesGeometry(chassisGeo);
    const edgeWireMat = new THREE.LineBasicMaterial({
      color: 0x334155,
      transparent: true,
      opacity: 0.75,
    });

    const bladeGeo = new THREE.BoxGeometry(2.06, 0.32, 1.46);
    const normalBladeMat = new THREE.MeshStandardMaterial({
      color: 0x1a2234,
      emissive: 0x0f172a,
      emissiveIntensity: 0.4,
      roughness: 0.32,
      metalness: 0.82,
    });

    const ledStripGeo = new THREE.BoxGeometry(1.75, 0.045, 0.05);
    const cyanLedMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });

    const nvswitchGeo = new THREE.BoxGeometry(2.14, 0.56, 1.56);
    const copperBackplaneMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.18,
      roughness: 0.22,
      metalness: 0.72,
    });

    const copperBevelGeo = new THREE.BoxGeometry(0.11, 4.95, 0.14);
    const copperBusGeo = new THREE.BoxGeometry(0.14, 4.7, 0.14);
    const coolantPipeGeo = new THREE.CylinderGeometry(0.065, 0.065, 5.15, 12);
    const coolantMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.55,
    });

    const stragglerBladeMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xec4899,
      emissiveIntensity: 1.85,
      roughness: 0.2,
      metalness: 0.5,
    });

    const hotSpareBladeMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.6,
    });

    const stragglerHaloGeo = new THREE.RingGeometry(1.38, 1.56, 36);
    const stragglerHaloMat = new THREE.MeshBasicMaterial({
      color: 0xec4899,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const stragglerHalo = new THREE.Mesh(stragglerHaloGeo, stragglerHaloMat);
    stragglerHalo.rotation.x = -Math.PI / 2;
    stragglerHalo.position.copy(new THREE.Vector3(rackXs[2], 0.08, 0));
    scene.add(stragglerHalo);

    const bladeYs = [0.65, 1.12, 1.59, 2.06, 3.38, 3.85, 4.32, 4.79];

    for (let r = 0; r < rackXs.length; r++) {
      const rx = rackXs[r];
      const rackGroup = new THREE.Group();
      rackGroup.position.copy(new THREE.Vector3(rx, 0, 0));

      const cabinet = new THREE.Mesh(chassisGeo, chassisMat);
      cabinet.position.y = 2.62;
      rackGroup.add(cabinet);

      const frameLines = new THREE.LineSegments(edgeWireGeo, edgeWireMat);
      frameLines.position.y = 2.62;
      rackGroup.add(frameLines);

      // Central NVLink 5.0 Copper NVSwitch Tray (flush-front luminous copper bay)
      const nvSwitch = new THREE.Mesh(nvswitchGeo, copperBackplaneMat);
      nvSwitch.position.copy(new THREE.Vector3(0, 2.72, 0.16));
      rackGroup.add(nvSwitch);

      // Front-edge Copper NVLink 5.0 Busbar Bevels + Rear Backplane Busbars
      for (const fx of [-1.14, 1.14]) {
        const frontBus = new THREE.Mesh(copperBevelGeo, copperBackplaneMat);
        frontBus.position.copy(new THREE.Vector3(fx, 2.64, 0.8));
        rackGroup.add(frontBus);
      }
      for (const bx of [-0.62, 0.62]) {
        const bus = new THREE.Mesh(copperBusGeo, copperBackplaneMat);
        bus.position.copy(new THREE.Vector3(bx, 2.65, -0.84));
        rackGroup.add(bus);
      }

      // Twin Emerald Liquid-Cooling Manifolds flanking rack
      for (const px of [-1.24, 1.24]) {
        const pipe = new THREE.Mesh(coolantPipeGeo, coolantMat);
        pipe.position.copy(new THREE.Vector3(px, 2.6, 0.35));
        rackGroup.add(pipe);
      }

      // 8 GPU Compute Blades (4 lower, 4 upper)
      for (let b = 0; b < bladeYs.length; b++) {
        const isStraggler = r === 2 && b === 5;
        const isHotSpare = r === 3 && b === 2;
        const mat = isStraggler
          ? stragglerBladeMat
          : isHotSpare
            ? hotSpareBladeMat
            : normalBladeMat;
        const blade = new THREE.Mesh(bladeGeo, mat);
        blade.position.copy(new THREE.Vector3(0, bladeYs[b], 0.14));
        rackGroup.add(blade);

        if (!isStraggler && !isHotSpare) {
          const strip = new THREE.Mesh(ledStripGeo, cyanLedMat);
          strip.position.copy(new THREE.Vector3(0, bladeYs[b], 0.89));
          rackGroup.add(strip);
        }
      }

      scene.add(rackGroup);
    }

    // Overhead InfiniBand XDR Optical Leaf-Spine Switches
    const spineGeo = new THREE.BoxGeometry(3.2, 0.48, 1.25);
    const spineMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.42,
      roughness: 0.28,
      metalness: 0.85,
    });
    const spinePositions = [new THREE.Vector3(-2.6, 6.75, 0), new THREE.Vector3(2.6, 6.75, 0)];
    for (const sp of spinePositions) {
      const spineMesh = new THREE.Mesh(spineGeo, spineMat);
      spineMesh.position.copy(sp);
      scene.add(spineMesh);
    }

    // Ring-AllReduce Optical Fiber Conduits (Cyan)
    const ringGroup = new THREE.Group();
    const ringCurves: THREE.QuadraticBezierCurve3[] = [
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(rackXs[0], 5.25, 0),
        new THREE.Vector3(-3.6, 6.35, 0.6),
        new THREE.Vector3(rackXs[1], 5.25, 0)
      ),
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(rackXs[1], 5.25, 0),
        new THREE.Vector3(0, 6.35, 0.6),
        new THREE.Vector3(rackXs[2], 5.25, 0)
      ),
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(rackXs[2], 5.25, 0),
        new THREE.Vector3(3.6, 6.35, 0.6),
        new THREE.Vector3(rackXs[3], 5.25, 0)
      ),
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(rackXs[3], 5.25, 0),
        new THREE.Vector3(0, 7.6, -1.1),
        new THREE.Vector3(rackXs[0], 5.25, 0)
      ),
    ];

    const ringTubeMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.05,
      transparent: true,
      opacity: 0.78,
      roughness: 0.2,
    });
    for (const c of ringCurves) {
      const tubeGeo = new THREE.TubeGeometry(c, 32, 0.055, 8, false);
      ringGroup.add(new THREE.Mesh(tubeGeo, ringTubeMat));
    }
    scene.add(ringGroup);

    // Double-Binary-Tree Optical Conduits (Cyan Tree A + Copper Tree B)
    const treeGroup = new THREE.Group();
    const treeACurves: THREE.QuadraticBezierCurve3[] = rackXs.map(
      (rx) =>
        new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(rx, 5.25, 0.25),
          new THREE.Vector3((rx + spinePositions[0].x) * 0.5, 6.9, 0.8),
          new THREE.Vector3(spinePositions[0].x, 6.55, 0.25)
        )
    );
    const treeBCurves: THREE.QuadraticBezierCurve3[] = rackXs.map(
      (rx) =>
        new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(rx, 5.25, -0.25),
          new THREE.Vector3((rx + spinePositions[1].x) * 0.5, 6.9, -0.8),
          new THREE.Vector3(spinePositions[1].x, 6.55, -0.25)
        )
    );
    const treeBTubeMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      transparent: true,
      opacity: 0.76,
      roughness: 0.22,
    });
    for (const c of treeACurves) {
      treeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c, 28, 0.05, 8, false), ringTubeMat));
    }
    for (const c of treeBCurves) {
      treeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c, 28, 0.05, 8, false), treeBTubeMat));
    }
    scene.add(treeGroup);

    // Emerald Failover Bypass Arc (Rack 2 -> Hot-Spare Rack 4 when Auto-Failover armed)
    const bypassCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(rackXs[1], 5.28, 0.55),
      new THREE.Vector3(1.8, 7.1, 1.8),
      new THREE.Vector3(rackXs[3], 5.28, 0.55)
    );
    const bypassMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.88,
      roughness: 0.15,
    });
    const bypassTube = new THREE.Mesh(
      new THREE.TubeGeometry(bypassCurve, 36, 0.068, 8, false),
      bypassMat
    );
    scene.add(bypassTube);

    // Animated Gradient Packet Orbs (Pooled lightweight spheres)
    const packetGeo = new THREE.SphereGeometry(0.145, 12, 12);
    const packetCyanMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    const packetCopperMat = new THREE.MeshBasicMaterial({ color: 0xfcd34d });
    const packetEmeraldMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });

    const ringPackets: Array<{ mesh: THREE.Mesh; curveIdx: number; phase: number }> = [];
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(packetGeo, packetCyanMat);
      ringGroup.add(m);
      ringPackets.push({ mesh: m, curveIdx: i % 4, phase: (i / 16) % 1 });
    }

    const treePackets: Array<{ mesh: THREE.Mesh; curve: THREE.QuadraticBezierCurve3; phase: number; dir: number }> = [];
    treeACurves.forEach((curve, idx) => {
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(packetGeo, packetCyanMat);
        treeGroup.add(m);
        treePackets.push({ mesh: m, curve, phase: (idx * 0.22 + k * 0.5) % 1, dir: 1 });
      }
    });
    treeBCurves.forEach((curve, idx) => {
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(packetGeo, packetCopperMat);
        treeGroup.add(m);
        treePackets.push({ mesh: m, curve, phase: (idx * 0.25 + k * 0.5) % 1, dir: -1 });
      }
    });

    const bypassPackets: Array<{ mesh: THREE.Mesh; phase: number }> = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(packetGeo, packetEmeraldMat);
      scene.add(m);
      bypassPackets.push({ mesh: m, phase: i * 0.25 });
    }

    // Wave 9 Smoothness Lifecycle: Reduced-motion + visibilitychange + IntersectionObserver
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = reducedMotionQuery.matches;
    const onReducedMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotion = ev.matches;
    };
    reducedMotionQuery.addEventListener("change", onReducedMotionChange);

    let isVisible = true;
    let isHidden = document.hidden;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let fpsFrames = 0;
    let fpsAccumMs = 0;
    let fpsLastStamp = performance.now();
    const tmpPoint = new THREE.Vector3();

    const shouldAnimate = () => !isHidden && isVisible;

    const renderFrame = (now: number) => {
      if (!shouldAnimate()) {
        rafId = 0;
        return;
      }

      const rawMs = Math.max(now - lastTime, 0);
      const dt = Math.min(rawMs / 1000, 0.05);
      lastTime = now;

      // Smooth exponential camera preset lerp
      if (stateRef.current.transitionActive) {
        const alpha = reducedMotion ? 1 : 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(stateRef.current.targetPos, alpha);
        controls.target.lerp(stateRef.current.targetLook, alpha);
        if (
          camera.position.distanceTo(stateRef.current.targetPos) < 0.025 &&
          controls.target.distanceTo(stateRef.current.targetLook) < 0.025
        ) {
          stateRef.current.transitionActive = false;
        }
      }

      controls.update();

      const st = stateRef.current;
      const motionScale = reducedMotion ? 0.15 : st.isPlaying ? 1.0 : 0.0;
      const stragglerDrag = st.autoFailoverEnabled
        ? 1.0
        : Math.max(0.24, 1.0 / (1.0 + st.stragglerSeverityPct / 95.0));

      elapsed += dt * motionScale;

      // Toggle Ring vs Double-Binary-Tree optical fabric
      const showTree = st.activeAlgo === "DOUBLE_BINARY_TREE";
      ringGroup.visible = !showTree;
      treeGroup.visible = showTree;

      // Straggler Magenta Flash vs Auto-Drain Emerald Failover
      if (st.autoFailoverEnabled) {
        stragglerBladeMat.color.setHex(0x475569);
        stragglerBladeMat.emissive.setHex(0x334155);
        stragglerBladeMat.emissiveIntensity = 0.3;
        stragglerHalo.visible = false;

        hotSpareBladeMat.emissive.setHex(0x10b981);
        hotSpareBladeMat.emissiveIntensity = 1.25 + 0.35 * Math.sin(elapsed * 4.0);
        bypassTube.visible = true;
        for (const bp of bypassPackets) {
          bp.mesh.visible = true;
          bp.phase = (bp.phase + dt * 0.55 * motionScale) % 1;
          bypassCurve.getPoint(bp.phase, tmpPoint);
          bp.mesh.position.copy(tmpPoint);
        }
      } else {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 7.5);
        stragglerBladeMat.color.setHex(0xec4899);
        stragglerBladeMat.emissive.setHex(0xec4899);
        stragglerBladeMat.emissiveIntensity = 1.15 + pulse * 1.45;
        stragglerHalo.visible = true;
        stragglerHaloMat.opacity = 0.35 + pulse * 0.55;
        const haloScale = 0.94 + pulse * 0.14;
        stragglerHalo.scale.set(haloScale, haloScale, 1);

        hotSpareBladeMat.emissive.setHex(0x064e3b);
        hotSpareBladeMat.emissiveIntensity = 0.35;
        bypassTube.visible = false;
        for (const bp of bypassPackets) {
          bp.mesh.visible = false;
        }
      }

      // Pulse NVLink Copper Backplanes subtly
      copperBackplaneMat.emissiveIntensity = 0.78 + 0.22 * Math.sin(elapsed * 2.4);

      // Advance optical gradient packets
      const packetSpeed = 0.52 * stragglerDrag * motionScale;
      if (!showTree) {
        for (const p of ringPackets) {
          p.phase = (p.phase + dt * packetSpeed) % 1;
          ringCurves[p.curveIdx].getPoint(p.phase, tmpPoint);
          p.mesh.position.copy(tmpPoint);
        }
      } else {
        for (const p of treePackets) {
          p.phase = (p.phase + dt * packetSpeed * 1.12) % 1;
          const u = p.dir > 0 ? p.phase : 1 - p.phase;
          p.curve.getPoint(u, tmpPoint);
          p.mesh.position.copy(tmpPoint);
        }
      }

      renderer.render(scene, camera);

      // Throttled 500ms DOM-ref FPS / Frame-Time Telemetry Pill (Zero React re-renders)
      fpsFrames += 1;
      fpsAccumMs += Math.min(Math.max(rawMs, 1), 250);
      if (now - fpsLastStamp >= 500) {
        const avgMs = fpsAccumMs / Math.max(1, fpsFrames);
        const fps = Math.min(120, Math.round(1000 / Math.max(avgMs, 1)));
        if (fpsRef.current) {
          fpsRef.current.textContent = `${fps} FPS | ${avgMs.toFixed(1)} ms`;
        }
        fpsFrames = 0;
        fpsAccumMs = 0;
        fpsLastStamp = now;
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    const startLoop = () => {
      if (!rafId && shouldAnimate()) {
        lastTime = performance.now();
        fpsLastStamp = lastTime;
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      isHidden = document.hidden;
      if (isHidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((entry) => entry.isIntersecting);
        if (isVisible) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(mount);

    const resizeObserver = new ResizeObserver(() => {
      const nextW = Math.max(mount.clientWidth, 320);
      const nextH = Math.max(mount.clientHeight, 300);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(nextW, nextH);
    });
    resizeObserver.observe(mount);

    startLoop();

    return () => {
      stopLoop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotionQuery.removeEventListener("change", onReducedMotionChange);
      controls.removeEventListener("start", onControlStart);
      observer.disconnect();
      resizeObserver.disconnect();
      controls.dispose();
      disposeObjectTree(scene);
      renderer.renderLists.dispose();
      renderer.dispose();
      mount.replaceChildren();
    };
  }, []);

  const activeBusBw =
    activeAlgo === "DOUBLE_BINARY_TREE" ? allReduce.treeBusBwGbs : allReduce.ringBusBwGbs;
  const activeLatency =
    activeAlgo === "DOUBLE_BINARY_TREE"
      ? allReduce.treeTotalLatencyMs
      : allReduce.ringTotalLatencyMs;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* KPI Telemetry Strip */}
      <div className="kpi-grid">
        <div className="kpi-card copper">
          <span className="kpi-label">{t.viewport.kpiBusBw}</span>
          <span className="kpi-value">{activeBusBw.toFixed(1)} GB/s</span>
          <span className="kpi-meta">
            {activeAlgo === "DOUBLE_BINARY_TREE" ? "Double-Binary-Tree" : "Ring-AllReduce"}
          </span>
        </div>
        <div className="kpi-card cyan">
          <span className="kpi-label">{t.viewport.kpiStepLatency}</span>
          <span className="kpi-value">{activeLatency.toFixed(2)} ms</span>
          <span className="kpi-meta">
            {allReduce.gpuCount} GPUs | {allReduce.messageSizeMb} MB
          </span>
        </div>
        <div className={`kpi-card ${autoFailoverEnabled ? "emerald" : "magenta"}`}>
          <span className="kpi-label">{t.viewport.kpiGoodputEttr}</span>
          <span className="kpi-value">{ettr.goodputEttrPct.toFixed(1)}%</span>
          <span className="kpi-meta">
            Tail x{ettr.tailAmplificationRatio.toFixed(2)} | MTBF {ettr.clusterMtbfHours.toFixed(1)}h
          </span>
        </div>
        <div className="kpi-card emerald">
          <span className="kpi-label">{t.viewport.kpiMfu}</span>
          <span className="kpi-value">{parallelism.mfuPct.toFixed(1)}%</span>
          <span className="kpi-meta">
            {parallelism.achievedTflopsPerGpu.toFixed(0)} / {parallelism.gpuPeakTflops.toFixed(0)} TFLOPs
          </span>
        </div>
      </div>

      {/* Main 3D Stage + Control Deck */}
      <div className="superpod-layout">
        <section className="viewport-card" aria-label={t.viewport.sceneTitle}>
          <div className="viewport-toolbar">
            <div>
              <h2 className="panel-title">{t.viewport.sceneTitle}</h2>
              <p className="panel-subtitle">{t.viewport.sceneSubtitle}</p>
            </div>
            <div className="cam-btn-group">
              {(["SUPERPOD", "NVSWITCH", "RING-FLOW"] as CameraPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`pill-btn ${cameraPreset === preset ? "active" : ""}`}
                  onClick={() => onSelectPreset(preset)}
                >
                  {preset === "SUPERPOD"
                    ? t.viewport.camSuperpod
                    : preset === "NVSWITCH"
                      ? t.viewport.camNvswitch
                      : t.viewport.camRingFlow}
                </button>
              ))}
              <button
                type="button"
                className={`pill-btn ${isPlaying ? "cyan-active" : ""}`}
                onClick={onTogglePlay}
              >
                {isPlaying ? t.viewport.pause : t.viewport.play}
              </button>
            </div>
          </div>

          <div className="viewport-stage">
            <div
              className={`blade-hud-pill ${autoFailoverEnabled ? "drained" : "throttled"}`}
            >
              <span className="status-dot" />
              <span>
                NODE-2 / BLADE-5:{" "}
                {autoFailoverEnabled
                  ? t.viewport.bladeStatusDrained
                  : t.viewport.bladeStatusThrottled}
              </span>
            </div>

            <div className="fps-pill" aria-live="off">
              <span>{t.viewport.fpsLabel}</span>
              <span ref={fpsRef}>60 FPS | 16.7 ms</span>
            </div>

            {webglFailed ? (
              <div style={{ padding: "24px", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: "12px" }}>
                <svg viewBox="0 0 640 280" width="100%" height="230" aria-label={t.viewport.fallbackTitle}>
                  <rect x="0" y="0" width="640" height="280" rx="10" fill="#090B10" />
                  <path d="M 110 75 Q 320 12 530 75" fill="none" stroke="#06B6D4" strokeWidth="3" />
                  <path d="M 110 75 Q 215 35 250 75 Q 320 35 390 75 Q 460 35 530 75" fill="none" stroke="#06B6D4" strokeWidth="2.5" strokeDasharray="6 4" />
                  {autoFailoverEnabled && (
                    <path d="M 250 75 Q 390 22 530 75" fill="none" stroke="#10B981" strokeWidth="3.5" />
                  )}
                  {[70, 210, 350, 490].map((x, idx) => (
                    <g key={x} transform={`translate(${x}, 75)`}>
                      <rect width="80" height="165" rx="6" fill="#121622" stroke="#334155" strokeWidth="1.5" />
                      <rect x="6" y="72" width="68" height="20" rx="3" fill="#F59E0B" />
                      <rect x="6" y="18" width="68" height="14" rx="2" fill={idx === 2 && !autoFailoverEnabled ? "#EC4899" : "#1E293B"} />
                      <rect x="6" y="128" width="68" height="14" rx="2" fill={idx === 3 && autoFailoverEnabled ? "#10B981" : "#1E293B"} />
                      <line x1="-5" y1="6" x2="-5" y2="158" stroke="#10B981" strokeWidth="3" />
                      <text x="40" y="182" fill="#94A3B8" fontSize="11" textAnchor="middle" fontFamily="monospace">
                        NVL72-{idx + 1}
                      </text>
                    </g>
                  ))}
                </svg>
                <p style={{ margin: 0, fontSize: "0.78rem", color: "#94A3B8" }}>{t.viewport.fallbackBody}</p>
              </div>
            ) : (
              <div ref={mountRef} className="viewport-canvas-mount" />
            )}
          </div>

          <div className="viewport-legend">
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#F59E0B" }} />
              {t.viewport.rackLegendCopper}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#06B6D4" }} />
              {t.viewport.rackLegendCyan}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#10B981" }} />
              {t.viewport.rackLegendEmerald}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#EC4899" }} />
              {t.viewport.rackLegendMagenta}
            </span>
          </div>
        </section>

        {/* Live Telemetry & Interactive Control Deck */}
        <aside className="control-deck" aria-label="Fabric Live Controls">
          <div className="control-group">
            <div className="control-label-row">
              <span>{t.viewport.autoFailoverLabel}</span>
              <span className="control-val" style={{ color: autoFailoverEnabled ? "#10B981" : "#EC4899" }}>
                {autoFailoverEnabled ? "ON" : "OFF"}
              </span>
            </div>
            <button
              type="button"
              className={`toggle-btn ${autoFailoverEnabled ? "on" : "off"}`}
              onClick={onToggleAutoFailover}
            >
              {autoFailoverEnabled ? t.viewport.autoFailoverOn : t.viewport.autoFailoverOff}
            </button>
          </div>

          <div className="control-group">
            <div className="control-label-row">
              <span>{t.viewport.collectiveMode}</span>
              <span className="control-val" style={{ color: "#06B6D4" }}>
                {activeAlgo === "DOUBLE_BINARY_TREE" ? "TREE" : "RING"}
              </span>
            </div>
            <div className="segmented-row">
              {(["AUTO", "RING", "DOUBLE_BINARY_TREE"] as CollectiveVisualMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`pill-btn ${collectiveMode === mode ? "cyan-active" : ""}`}
                  onClick={() => onCollectiveModeChange(mode)}
                >
                  {mode === "AUTO"
                    ? t.viewport.modeAuto
                    : mode === "RING"
                      ? t.viewport.modeRing
                      : t.viewport.modeTree}
                </button>
              ))}
            </div>
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="viewport-ic-select">
              <span>{t.viewport.interconnectLabel}</span>
              <span className="control-val">{allReduce.effectiveInterNodeRailGbs.toFixed(1)} GB/s</span>
            </label>
            <select
              id="viewport-ic-select"
              className="select-input"
              value={interconnect}
              onChange={(e) => onInterconnectChange(e.target.value as InterconnectId)}
            >
              {(Object.keys(INTERCONNECT_SPECS) as InterconnectId[]).map((id) => (
                <option key={id} value={id}>
                  {INTERCONNECT_SPECS[id].label}
                </option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <label className="control-label-row" htmlFor="viewport-straggler-range">
              <span>{t.viewport.stragglerSeverityLabel}</span>
              <span className="control-val" style={{ color: "#EC4899" }}>
                +{stragglerSeverityPct}%
              </span>
            </label>
            <input
              id="viewport-straggler-range"
              className="range-input"
              type="range"
              min={0}
              max={200}
              step={5}
              value={stragglerSeverityPct}
              onChange={(e) => onStragglerSeverityChange(Number(e.target.value))}
            />
          </div>

          <div
            style={{
              background: "#0D111A",
              border: "1px solid rgba(148,163,184,0.14)",
              borderRadius: "8px",
              padding: "12px",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
            }}
          >
            <div className="metric-row">
              <span>NVLink 5.0 Bi-Dir</span>
              <span className="metric-num" style={{ color: "#F59E0B" }}>
                {allReduce.nvlinkBidirectionalGbs.toFixed(0)} GB/s
              </span>
            </div>
            <div className="metric-row">
              <span>Ring vs Tree Delta</span>
              <span className="metric-num" style={{ color: "#06B6D4" }}>
                +{allReduce.speedupPct.toFixed(1)}%
              </span>
            </div>
            <div className="metric-row">
              <span>Failover ETTR Gain</span>
              <span className="metric-num" style={{ color: "#10B981" }}>
                +{ettr.ettrGainFromFailoverPct.toFixed(1)}%
              </span>
            </div>
            <div className="metric-row">
              <span>HBM / GPU</span>
              <span className="metric-num">
                {parallelism.vramPerGpuGb.toFixed(1)} / {parallelism.hbmCapacityGb.toFixed(0)} GB
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
