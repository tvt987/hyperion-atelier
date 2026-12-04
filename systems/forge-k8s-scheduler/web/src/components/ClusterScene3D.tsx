import { type RefObject, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { NodeAllocationSnapshot } from "../engine/types";
import type { Translations } from "../i18n/translations";

export type CameraPreset = "CLUSTER" | "NVLINK" | "TOPDOWN";

interface ClusterScene3DProps {
  nodes: NodeAllocationSnapshot[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  isConsolidatedMode: boolean;
  cameraPreset: CameraPreset;
  autoOrbit: boolean;
  isPlaying: boolean;
  resetCameraToken: number;
  fpsRef?: RefObject<HTMLSpanElement | null>;
  t: Translations;
}

const CAMERA_VIEWS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  CLUSTER: { pos: [7.2, 4.9, 8.5], target: [0, 2.3, 0] },
  NVLINK: { pos: [-2.4, 3.1, 5.6], target: [-1.2, 2.15, 0] },
  TOPDOWN: { pos: [0.01, 12.2, 3.2], target: [0, 1.5, 0] },
};

const RACK_X_POSITIONS: Record<string, number> = {
  "rack-01": -4.35,
  "rack-02": -1.45,
  "rack-03": 1.45,
  "rack-04": 4.35,
};

const NODE_Y_OFFSETS: Record<string, number> = {
  "gpu-h100-a1": 2.95,
  "gpu-h100-a2": 1.15,
  "gpu-h100-b1": 2.95,
  "gpu-h100-b2": 1.15,
  "gpu-b200-c1": 2.95,
  "gpu-b200-c2": 1.15,
  "gpu-h100-d1": 2.95,
  "gpu-h100-d2": 1.15,
};

function disposeObjectTree(root: THREE.Object3D): void {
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

  root.traverse((obj) => {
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

export default function ClusterScene3D({
  nodes,
  selectedNodeId,
  onSelectNode,
  isConsolidatedMode,
  cameraPreset,
  autoOrbit,
  isPlaying,
  resetCameraToken,
  fpsRef,
  t,
}: ClusterScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const nodesRef = useRef(nodes);
  const selectedRef = useRef(selectedNodeId);
  const consolidatedRef = useRef(isConsolidatedMode);
  const presetRef = useRef(cameraPreset);
  const autoOrbitRef = useRef(autoOrbit);
  const isPlayingRef = useRef(isPlaying);
  const resetTokenRef = useRef(resetCameraToken);
  const onSelectRef = useRef(onSelectNode);
  const reducedMotionRef = useRef(false);

  nodesRef.current = nodes;
  selectedRef.current = selectedNodeId;
  consolidatedRef.current = isConsolidatedMode;
  presetRef.current = cameraPreset;
  autoOrbitRef.current = autoOrbit;
  isPlayingRef.current = isPlaying;
  resetTokenRef.current = resetCameraToken;
  onSelectRef.current = onSelectNode;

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

  const rebuildSceneMeshesRef = useRef<(() => void) | null>(null);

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
    const height = Math.max(360, container.clientHeight || 480);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x0d1017, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0d1017, 0.028);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    const initView = CAMERA_VIEWS[presetRef.current];
    camera.position.set(...initView.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4.5;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.target.set(...initView.target);
    controls.update();

    // Lighting tailored to Cloud Platform Graphite
    scene.add(new THREE.AmbientLight(0xcbd5e1, 0.72));

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 1.4);
    keyLight.position.set(10, 16, 12);
    scene.add(keyLight);

    const azureRim = new THREE.PointLight(0x3b82f6, 2.2, 26);
    azureRim.position.set(-7, 6, 7);
    scene.add(azureRim);

    const emeraldRim = new THREE.PointLight(0x10b981, 2.0, 26);
    emeraldRim.position.set(7, 5.5, -5);
    scene.add(emeraldRim);

    // Datacenter Raised Floor + Architectural Grid
    const floorGeo = new THREE.PlaneGeometry(34, 24);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f17,
      roughness: 0.88,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    scene.add(floor);

    const grid = new THREE.GridHelper(24, 24, 0x263248, 0x161f2e);
    grid.position.y = 0.01;
    scene.add(grid);

    // Static Rack Enclosures (4 tall industrial GPU cabinets)
    const rackPostGeo = new THREE.BoxGeometry(0.11, 4.7, 0.11);
    const rackFrameMat = new THREE.MeshStandardMaterial({
      color: 0x2a374d,
      metalness: 0.65,
      roughness: 0.32,
    });
    const rackCapGeo = new THREE.BoxGeometry(2.38, 0.16, 1.95);
    const rackBaseGeo = new THREE.BoxGeometry(2.48, 0.14, 2.08);
    const torSwitchGeo = new THREE.BoxGeometry(2.22, 0.24, 1.65);

    const rackEntries = Object.entries(RACK_X_POSITIONS);
    for (const [rackId, rx] of rackEntries) {
      const rackGroup = new THREE.Group();
      rackGroup.position.set(rx, 0, 0);

      const baseMesh = new THREE.Mesh(rackBaseGeo, rackFrameMat);
      baseMesh.position.y = 0.07;
      rackGroup.add(baseMesh);

      const capMesh = new THREE.Mesh(rackCapGeo, rackFrameMat);
      capMesh.position.y = 4.72;
      rackGroup.add(capMesh);

      const postOffsets: Array<[number, number]> = [
        [-1.12, -0.88],
        [1.12, -0.88],
        [-1.12, 0.88],
        [1.12, 0.88],
      ];
      for (const [px, pz] of postOffsets) {
        const post = new THREE.Mesh(rackPostGeo, rackFrameMat);
        post.position.set(px, 2.38, pz);
        rackGroup.add(post);
      }

      // Top-of-Rack InfiniBand / NVSwitch Spine Unit
      const isBlackwellRack = rackId === "rack-03";
      const torMat = new THREE.MeshStandardMaterial({
        color: isBlackwellRack ? 0x12262e : 0x151e2e,
        emissive: isBlackwellRack ? 0x10b981 : 0x3b82f6,
        emissiveIntensity: 0.35,
        metalness: 0.6,
        roughness: 0.3,
      });
      const torMesh = new THREE.Mesh(torSwitchGeo, torMat);
      torMesh.position.y = 4.46;
      rackGroup.add(torMesh);

      // Front status LED bar on Top-of-Rack switch
      const ledGeo = new THREE.BoxGeometry(2.04, 0.045, 0.05);
      const ledMat = new THREE.MeshStandardMaterial({
        color: isBlackwellRack ? 0x10b981 : 0x3b82f6,
        emissive: isBlackwellRack ? 0x10b981 : 0x3b82f6,
        emissiveIntensity: 1.5,
      });
      const led = new THREE.Mesh(ledGeo, ledMat);
      led.position.set(0, 4.46, 0.84);
      rackGroup.add(led);

      scene.add(rackGroup);
    }

    // Dynamic Node & GPU Workload Layer
    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    const animatedBlocks: Array<{
      mesh: THREE.Mesh;
      targetY: number;
      targetScaleY: number;
      baseEmissive: number;
      pulsePhase: number;
      isWarning: boolean;
    }> = [];
    const clickableMeshes: THREE.Object3D[] = [];

    const disposeDynamic = () => {
      while (dynamicGroup.children.length > 0) {
        const child = dynamicGroup.children[0];
        dynamicGroup.remove(child);
        disposeObjectTree(child);
      }
      animatedBlocks.length = 0;
      clickableMeshes.length = 0;
    };

    const buildDynamicCluster = () => {
      disposeDynamic();
      const currentNodes = nodesRef.current;
      const selectedId = selectedRef.current;
      const consolidated = consolidatedRef.current;

      // Track vertical NVLink domain links between upper/lower active nodes in same rack
      const rackActiveCounts = new Map<string, number>();

      for (const node of currentNodes) {
        const rx = RACK_X_POSITIONS[node.rackId] ?? 0;
        const ny = NODE_Y_OFFSETS[node.nodeId] ?? 1.2;
        const isOff = node.powerState === "PoweredDown";
        const isSelected = node.nodeId === selectedId;
        const isBlackwell = node.gpuArch === "B200_192GB";
        const isSpot = node.capacityType === "Spot";
        const isFragmentedTray =
          !consolidated &&
          !isOff &&
          node.allocatedPhysicalGpus > 0 &&
          node.gpuUtilizationPct < 75;

        if (!isOff && node.assignedPodIds.length > 0) {
          rackActiveCounts.set(
            node.rackId,
            (rackActiveCounts.get(node.rackId) ?? 0) + 1
          );
        }

        const trayGroup = new THREE.Group();
        trayGroup.position.set(rx, ny, 0);

        // Server Blade Chassis (2U/4U SXM5/SXM6 Tray)
        const chassisGeo = new THREE.BoxGeometry(2.14, 0.24, 1.66);
        const chassisMat = new THREE.MeshStandardMaterial({
          color: isOff ? 0x101520 : isSelected ? 0x22304a : 0x182131,
          emissive: isSelected ? 0x3b82f6 : 0x000000,
          emissiveIntensity: isSelected ? 0.35 : 0,
          transparent: isOff,
          opacity: isOff ? 0.38 : 1.0,
          metalness: 0.65,
          roughness: 0.35,
        });
        const chassis = new THREE.Mesh(chassisGeo, chassisMat);
        chassis.userData = { nodeId: node.nodeId };
        trayGroup.add(chassis);
        clickableMeshes.push(chassis);

        // Front Bezel Status Strip (Emerald=Active Optimal, Amber=Spot, Crimson=Fragmented, Dark Slate=PoweredDown)
        const bezelColor = isOff
          ? 0x334155
          : isFragmentedTray
            ? 0xef4444
            : isSpot
              ? 0xf59e0b
              : isBlackwell
                ? 0x10b981
                : 0x3b82f6;
        const bezelGeo = new THREE.BoxGeometry(2.04, 0.06, 0.05);
        const bezelMat = new THREE.MeshStandardMaterial({
          color: bezelColor,
          emissive: bezelColor,
          emissiveIntensity: isOff ? 0.08 : 1.35,
        });
        const bezel = new THREE.Mesh(bezelGeo, bezelMat);
        bezel.position.set(0, -0.04, 0.84);
        bezel.userData = { nodeId: node.nodeId };
        trayGroup.add(bezel);
        clickableMeshes.push(bezel);

        // Selection Outline Frame
        if (isSelected) {
          const ringGeo = new THREE.EdgesGeometry(
            new THREE.BoxGeometry(2.26, 1.24, 1.78)
          );
          const ringMat = new THREE.LineBasicMaterial({ color: 0x3b82f6 });
          const ring = new THREE.LineSegments(ringGeo, ringMat);
          ring.position.y = 0.44;
          trayGroup.add(ring);
        }

        // NVLink Crossbar Fabric Rail inside active trays
        if (!isOff && node.allocatedPhysicalGpus >= 2) {
          const fabricGeo = new THREE.BoxGeometry(1.76, 0.04, 0.14);
          const fabricColor = isFragmentedTray ? 0xef4444 : 0x10b981;
          const fabricMat = new THREE.MeshStandardMaterial({
            color: fabricColor,
            emissive: fabricColor,
            emissiveIntensity: isFragmentedTray ? 0.7 : 1.25,
            roughness: 0.2,
          });
          const fabricRail = new THREE.Mesh(fabricGeo, fabricMat);
          fabricRail.position.set(0, 0.15, 0);
          trayGroup.add(fabricRail);
        }

        // 8 Physical GPU Sockets arranged 4 columns x 2 rows
        for (const slot of node.gpuSlots) {
          const col = slot.slotIndex % 4;
          const row = Math.floor(slot.slotIndex / 4);
          const sx = -0.72 + col * 0.48;
          const sz = row === 0 ? -0.36 : 0.36;

          // Physical SXM Socket Pedestal
          const padGeo = new THREE.BoxGeometry(0.38, 0.06, 0.48);
          const padMat = new THREE.MeshStandardMaterial({
            color: isOff ? 0x0f141e : 0x202b3d,
            transparent: isOff,
            opacity: isOff ? 0.35 : 1.0,
            metalness: 0.5,
            roughness: 0.5,
          });
          const pad = new THREE.Mesh(padGeo, padMat);
          pad.position.set(sx, 0.15, sz);
          pad.userData = { nodeId: node.nodeId };
          trayGroup.add(pad);
          clickableMeshes.push(pad);

          if (isOff) continue;

          if (slot.mode === "Idle") {
            // Subtle idle socket indicator; crimson ring if tray is fragmented
            const idleGeo = new THREE.BoxGeometry(0.3, 0.06, 0.38);
            const idleMat = new THREE.MeshStandardMaterial({
              color: isFragmentedTray ? 0x451a22 : 0x1b2434,
              emissive: isFragmentedTray ? 0xef4444 : 0x1e293b,
              emissiveIntensity: isFragmentedTray ? 0.55 : 0.15,
              roughness: 0.6,
            });
            const idleMesh = new THREE.Mesh(idleGeo, idleMat);
            idleMesh.position.set(sx, 0.21, sz);
            idleMesh.userData = { nodeId: node.nodeId };
            trayGroup.add(idleMesh);
            clickableMeshes.push(idleMesh);
            continue;
          }

          if (slot.mode === "FullGpu") {
            const podColor = isBlackwell
              ? 0x10b981
              : isSpot
                ? 0x38bdf8
                : 0x3b82f6;
            const blockH = isBlackwell ? 0.78 : 0.64;
            const blockGeo = new THREE.BoxGeometry(0.33, blockH, 0.42);
            const blockMat = new THREE.MeshStandardMaterial({
              color: podColor,
              emissive: podColor,
              emissiveIntensity: 0.68,
              metalness: 0.25,
              roughness: 0.22,
            });
            const block = new THREE.Mesh(blockGeo, blockMat);
            block.position.set(sx, 0.22 + blockH / 2 + 0.16, sz);
            block.scale.y = 0.25;
            block.userData = { nodeId: node.nodeId };
            trayGroup.add(block);
            clickableMeshes.push(block);

            animatedBlocks.push({
              mesh: block,
              targetY: 0.19 + blockH / 2,
              targetScaleY: 1.0,
              baseEmissive: 0.68,
              pulsePhase: slot.slotIndex * 0.65 + rx,
              isWarning: false,
            });
          } else {
            // MIG Sub-Slices stacked inside the single GPU socket (Amber #F59E0B)
            const sliceCount = Math.max(1, slot.usedSlices);
            const sliceH = slot.mode === "Mig3g40gb" ? 0.24 : 0.085;
            const gap = 0.025;
            const isStrandedSingleMig = !consolidated && sliceCount === 1;

            for (let k = 0; k < sliceCount; k++) {
              const sGeo = new THREE.BoxGeometry(0.32, sliceH, 0.4);
              const sColor = isStrandedSingleMig ? 0xef4444 : 0xf59e0b;
              const sMat = new THREE.MeshStandardMaterial({
                color: sColor,
                emissive: sColor,
                emissiveIntensity: 0.78,
                metalness: 0.2,
                roughness: 0.25,
              });
              const sMesh = new THREE.Mesh(sGeo, sMat);
              const targetY = 0.21 + sliceH / 2 + k * (sliceH + gap);
              sMesh.position.set(sx, targetY + 0.12, sz);
              sMesh.scale.y = 0.4;
              sMesh.userData = { nodeId: node.nodeId };
              trayGroup.add(sMesh);
              clickableMeshes.push(sMesh);

              animatedBlocks.push({
                mesh: sMesh,
                targetY,
                targetScaleY: 1.0,
                baseEmissive: 0.78,
                pulsePhase: k * 0.5 + slot.slotIndex,
                isWarning: isStrandedSingleMig,
              });
            }
          }
        }

        dynamicGroup.add(trayGroup);
      }

      // Vertical NVLink Spine Interconnect Risers when both nodes in a rack run active gang workloads
      for (const [rackId, activeCount] of rackActiveCounts.entries()) {
        if (activeCount < 2) continue;
        const rx = RACK_X_POSITIONS[rackId] ?? 0;
        const riserGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.95, 10);
        const riserMat = new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x10b981,
          emissiveIntensity: 1.4,
        });
        for (const rz of [-0.74, 0.74]) {
          const riser = new THREE.Mesh(riserGeo, riserMat);
          riser.position.set(rx + 1.04, 2.05, rz);
          dynamicGroup.add(riser);
        }
      }
    };

    rebuildSceneMeshesRef.current = buildDynamicCluster;
    buildDynamicCluster();

    // Pointer click raycasting to select any 3D GPU node
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(
        ev.clientX - pointerDownPos.x,
        ev.clientY - pointerDownPos.y
      );
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const hitNodeId = hits[0].object.userData?.nodeId as string | undefined;
        if (hitNodeId) {
          onSelectRef.current(hitNodeId);
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);

    // Camera transition state
    let lastPreset = presetRef.current;
    let lastResetToken = resetTokenRef.current;
    let camTransitioning = false;
    const desiredCamPos = new THREE.Vector3(...CAMERA_VIEWS[lastPreset].pos);
    const desiredTarget = new THREE.Vector3(...CAMERA_VIEWS[lastPreset].target);

    controls.addEventListener("start", () => {
      camTransitioning = false;
    });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, entry.contentRect.width);
        const h = Math.max(340, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let animId = 0;
    let isRunning = false;
    let isTabHidden = document.hidden;
    let isInView = true;
    let lastFrameMs = performance.now();
    let simTime = 0;
    let fpsSampleStart = lastFrameMs;
    let fpsFrameCount = 0;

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
      if (isPlayingRef.current) {
        simTime += dt * motionScale;
      }
      const elapsed = simTime;

      if (presetRef.current !== lastPreset || resetTokenRef.current !== lastResetToken) {
        lastPreset = presetRef.current;
        lastResetToken = resetTokenRef.current;
        desiredCamPos.set(...CAMERA_VIEWS[lastPreset].pos);
        desiredTarget.set(...CAMERA_VIEWS[lastPreset].target);
        camTransitioning = true;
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

      controls.autoRotate = autoOrbitRef.current && isPlayingRef.current && !reducedMotionRef.current;
      controls.autoRotateSpeed = 0.75;
      controls.update();

      // Smooth frame-rate-independent snap-in animation + subtle telemetry pulse on GPU pods
      const snapAlpha = reducedMotionRef.current ? 1 : 1 - Math.exp(-9.0 * dt);
      for (const item of animatedBlocks) {
        item.mesh.position.y += (item.targetY - item.mesh.position.y) * snapAlpha;
        item.mesh.scale.y += (item.targetScaleY - item.mesh.scale.y) * snapAlpha;
        const mat = item.mesh.material as THREE.MeshStandardMaterial;
        const amp = reducedMotionRef.current ? 0 : item.isWarning ? 0.35 : 0.12;
        const speed = item.isWarning ? 4.5 : 2.1;
        mat.emissiveIntensity =
          item.baseEmissive + Math.sin(elapsed * speed + item.pulsePhase) * amp;
      }

      renderer.render(scene, camera);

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

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      observer?.disconnect();
      stopLoop();
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      controls.dispose();
      disposeDynamic();
      scene.traverse((obj) => {
        if ("geometry" in obj && obj.geometry && typeof (obj.geometry as THREE.BufferGeometry).dispose === "function") {
          (obj.geometry as THREE.BufferGeometry).dispose();
        }
        if ("material" in obj && obj.material) {
          const m = obj.material as THREE.Material | THREE.Material[];
          if (Array.isArray(m)) {
            m.forEach((mat) => mat.dispose());
          } else {
            m.dispose();
          }
        }
      });
      renderer.dispose();
      container.replaceChildren();
    };
  }, [fpsRef]);

  useEffect(() => {
    rebuildSceneMeshesRef.current?.();
  }, [nodes, selectedNodeId, isConsolidatedMode]);

  if (webglFailed) {
    return (
      <div className="scene-fallback">
        <div className="scene-fallback-title">{t.scene.fallbackTitle}</div>
        <svg
          viewBox="0 0 800 320"
          className="fallback-svg"
          role="img"
          aria-label={t.scene.title}
        >
          <rect x="0" y="0" width="800" height="320" fill="#0D1017" rx="8" />
          {nodes.map((node, idx) => {
            const rackIdx = Math.floor(idx / 2);
            const rowIdx = idx % 2;
            const x = 30 + rackIdx * 190;
            const y = 36 + rowIdx * 136;
            const isOff = node.powerState === "PoweredDown";
            return (
              <g
                key={node.nodeId}
                transform={`translate(${x}, ${y})`}
                onClick={() => onSelectNode(node.nodeId)}
                style={{ cursor: "pointer" }}
              >
                <rect
                  width="170"
                  height="112"
                  rx="6"
                  fill={isOff ? "#10151F" : "#151B26"}
                  stroke={
                    node.nodeId === selectedNodeId
                      ? "#3B82F6"
                      : isOff
                        ? "#232D3F"
                        : "#2D3B52"
                  }
                  strokeWidth={node.nodeId === selectedNodeId ? "2" : "1"}
                  opacity={isOff ? 0.55 : 1}
                />
                <text
                  x="10"
                  y="22"
                  fill="#E2E8F0"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  {node.nodeId}
                </text>
                <text
                  x="160"
                  y="22"
                  textAnchor="end"
                  fill={isOff ? "#64748B" : "#10B981"}
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {isOff ? "OFF" : `${node.gpuUtilizationPct.toFixed(0)}%`}
                </text>
                {node.gpuSlots.map((slot) => {
                  const cx = 12 + (slot.slotIndex % 4) * 38;
                  const cy = 36 + Math.floor(slot.slotIndex / 4) * 32;
                  const fill =
                    isOff || slot.mode === "Idle"
                      ? "#1E293B"
                      : slot.mode === "FullGpu"
                        ? node.gpuArch === "B200_192GB"
                          ? "#10B981"
                          : "#3B82F6"
                        : "#F59E0B";
                  return (
                    <rect
                      key={slot.slotIndex}
                      x={cx}
                      y={cy}
                      width="32"
                      height="24"
                      rx="3"
                      fill={fill}
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="three-viewport"
      aria-label={t.scene.title}
    />
  );
}
