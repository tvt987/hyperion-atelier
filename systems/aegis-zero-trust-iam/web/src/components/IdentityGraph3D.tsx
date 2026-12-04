import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ENTERPRISE_EDGES, ENTERPRISE_NODES } from "../engine/presets";
import type {
  BreachSimulationResponse,
  CameraPreset,
  IdentityNode,
} from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface IdentityGraph3DProps {
  breachActive: boolean;
  simulation: BreachSimulationResponse;
  cameraPreset: CameraPreset;
  cameraResetNonce: number;
  onCameraPresetChange: (preset: CameraPreset) => void;
  t: TranslationPack;
}

interface NodePosition3D {
  x: number;
  y: number;
  z: number;
  angle: number;
}

const CAMERA_TARGETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  graph: { pos: [0, 14.2, 19.4], target: [0, -0.35, 0.2] },
  "breach-ring": { pos: [9.8, 7.6, 10.6], target: [1.8, 0.7, 1.2] },
  "crown-vault": { pos: [0, 6.4, 7.8], target: [0, 1.0, 0] },
};

const RING_RADII: Record<number, number> = {
  0: 9.6,
  1: 6.9,
  2: 4.5,
  3: 2.35,
  4: 0.92,
};

function computeNodePositions(nodes: readonly IdentityNode[]): Map<string, NodePosition3D> {
  const byRing = new Map<number, IdentityNode[]>();
  for (const node of nodes) {
    const arr = byRing.get(node.ring);
    if (arr) arr.push(node);
    else byRing.set(node.ring, [node]);
  }

  const posMap = new Map<string, NodePosition3D>();
  for (const [ring, list] of byRing.entries()) {
    const radius = RING_RADII[ring] ?? 4.5;
    const phaseOffset = ring === 0 ? -Math.PI * 0.12 : ring === 1 ? Math.PI * 0.25 : ring === 2 ? Math.PI * 0.1 : ring === 3 ? Math.PI * 0.125 : Math.PI / 6;
    const baseY = ring === 4 ? 0.55 : ring === 3 ? 0.36 : ring === 2 ? 0.22 : ring === 1 ? 0.14 : 0.08;
    list.forEach((node, idx) => {
      const angle = phaseOffset + (idx / list.length) * Math.PI * 2;
      posMap.set(node.id, {
        x: Math.cos(angle) * radius,
        y: baseY,
        z: Math.sin(angle) * radius,
        angle,
      });
    });
  }
  return posMap;
}

function createVaultLabelSprite(
  text: string,
  accentHex: string,
  isDarkBadge = false
): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = isDarkBadge ? "rgba(15, 23, 42, 0.94)" : "rgba(255, 255, 255, 0.96)";
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 92, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(46, 56, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "700 34px 'JetBrains Mono', monospace";
    ctx.fillStyle = isDarkBadge ? "#FFFFFF" : "#0F172A";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 74, 58, 412);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.95, 0.64, 1);
  return sprite;
}

function disposeObjectTree(scene: THREE.Scene): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  scene.traverse((obj) => {
    if ("geometry" in obj && obj.geometry instanceof THREE.BufferGeometry) {
      geometries.add(obj.geometry);
    }
    if ("material" in obj && obj.material) {
      const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of matList) {
        if (mat instanceof THREE.Material) {
          materials.add(mat);
          const record = mat as unknown as Record<string, unknown>;
          for (const key of ["map", "alphaMap", "roughnessMap", "metalnessMap", "emissiveMap"]) {
            const tex = record[key];
            if (tex instanceof THREE.Texture) {
              textures.add(tex);
            }
          }
        }
      }
    }
  });

  for (const tex of textures) tex.dispose();
  for (const mat of materials) mat.dispose();
  for (const geo of geometries) geo.dispose();
}

export default function IdentityGraph3D({
  breachActive,
  simulation,
  cameraPreset,
  cameraResetNonce,
  onCameraPresetChange,
  t,
}: IdentityGraph3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const cameraPresetRef = useRef<CameraPreset>(cameraPreset);
  const lerpActiveRef = useRef<boolean>(true);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const nodePositions = useMemo(() => computeNodePositions(ENTERPRISE_NODES), []);

  const compromisedSet = useMemo(() => {
    const s = new Set<string>();
    if (breachActive) {
      s.add(simulation.compromisedIdentityId);
      for (const node of simulation.activeMetrics.compromisedNodes) {
        s.add(node.nodeId);
      }
    }
    return s;
  }, [breachActive, simulation]);

  const compromisedEdgeSet = useMemo(() => {
    const s = new Set<string>();
    if (breachActive) {
      for (const asset of simulation.activeMetrics.compromisedNodes) {
        for (let i = 0; i < asset.attackPath.length - 1; i += 1) {
          s.add(`${asset.attackPath[i]}->${asset.attackPath[i + 1]}`);
        }
      }
    }
    return s;
  }, [breachActive, simulation]);

  const blockedEdgeMap = useMemo(() => {
    const m = new Map<string, string>();
    if (breachActive) {
      for (const b of simulation.activeMetrics.blockedEdges) {
        m.set(`${b.from}->${b.to}`, b.policyGate);
      }
    }
    return m;
  }, [breachActive, simulation]);

  useEffect(() => {
    cameraPresetRef.current = cameraPreset;
    lerpActiveRef.current = true;
  }, [cameraPreset, cameraResetNonce]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglUnavailable(true);
      return undefined;
    }

    setWebglUnavailable(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 920, container.clientHeight || 520);
    renderer.setClearColor(0xf1f5fa, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5fa);
    scene.fog = new THREE.Fog(0xf1f5fa, 28, 52);

    const width = container.clientWidth || 920;
    const height = container.clientHeight || 520;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const initialCam = CAMERA_TARGETS[cameraPresetRef.current];
    camera.position.set(...initialCam.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.475;
    controls.minDistance = 5.0;
    controls.maxDistance = 30.0;
    controls.target.set(...initialCam.target);
    controls.update();

    const onControlStart = () => {
      lerpActiveRef.current = false;
    };
    controls.addEventListener("start", onControlStart);

    // Swiss Vault Daylight studio lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
    keyLight.position.set(12, 22, 14);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x0d9488, 0.55);
    rimLight.position.set(-14, 10, -12);
    scene.add(rimLight);

    // Architectural Swiss Vault floor deck
    const deckGeo = new THREE.CylinderGeometry(11.4, 11.8, 0.24, 72);
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.08,
    });
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.position.y = -0.16;
    scene.add(deckMesh);

    const polarGrid = new THREE.PolarGridHelper(11.1, 16, 5, 96, 0xcbd5e1, 0xe2e8f0);
    polarGrid.position.y = -0.02;
    scene.add(polarGrid);

    // Concentric engraved ring rails
    const ringColors = [0x94a3b8, 0x1e3a8a, 0x0d9488, 0x047857, 0x1e3a8a];
    Object.entries(RING_RADII).forEach(([ringKey, radius], idx) => {
      const ringGeo = new THREE.TorusGeometry(radius, ringKey === "4" ? 0.045 : 0.032, 12, 96);
      const ringMat = new THREE.MeshStandardMaterial({
        color: ringColors[idx] ?? 0x64748b,
        roughness: 0.35,
        metalness: 0.4,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = 0.02 + idx * 0.015;
      scene.add(ringMesh);
    });

    // SPIFFE + ReBAC Containment Perimeter Walls
    const isZeroTrust = simulation.activeArchitectureMode === "zero-trust-spiffe-rebac";
    const isFlatVpn = simulation.activeArchitectureMode === "flat-vpn";

    const containmentMeshes: THREE.Mesh[] = [];
    const containmentConfigs = [
      { radius: 5.75, height: isFlatVpn ? 0.14 : 1.45, color: isFlatVpn ? 0xdc2626 : 0x047857 },
      { radius: 3.38, height: isFlatVpn ? 0.14 : 1.95, color: isFlatVpn ? 0xdc2626 : 0x0d9488 },
    ];

    for (const cfg of containmentConfigs) {
      const shieldGeo = new THREE.CylinderGeometry(cfg.radius, cfg.radius, cfg.height, 64, 1, true);
      const shieldMat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: breachActive && isZeroTrust ? 0.42 : 0.16,
        transparent: true,
        opacity: isFlatVpn ? 0.12 : breachActive ? 0.24 : 0.15,
        side: THREE.DoubleSide,
        roughness: 0.2,
        metalness: 0.1,
        depthWrite: false,
      });
      const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
      shieldMesh.position.y = cfg.height / 2 + 0.04;
      scene.add(shieldMesh);
      containmentMeshes.push(shieldMesh);

      const crownRingGeo = new THREE.TorusGeometry(cfg.radius, 0.04, 12, 96);
      const crownRingMat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.5,
      });
      const crownRing = new THREE.Mesh(crownRingGeo, crownRingMat);
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.y = cfg.height + 0.04;
      scene.add(crownRing);
      containmentMeshes.push(crownRing);
    }

    // Central SPIFFE Trust Anchor Core Spire
    const coreOctaGeo = new THREE.OctahedronGeometry(0.46, 0);
    const coreColor =
      breachActive && simulation.activeMetrics.reachableCrownJewels >= 8
        ? 0xdc2626
        : 0x047857;
    const coreOctaMat = new THREE.MeshStandardMaterial({
      color: coreColor,
      emissive: coreColor,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.45,
    });
    const coreOcta = new THREE.Mesh(coreOctaGeo, coreOctaMat);
    coreOcta.position.set(0, 2.35, 0);
    scene.add(coreOcta);

    const coreHaloGeo = new THREE.TorusGeometry(0.75, 0.025, 10, 48);
    const coreHaloMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      roughness: 0.3,
      metalness: 0.6,
    });
    const coreHalo = new THREE.Mesh(coreHaloGeo, coreHaloMat);
    coreHalo.position.set(0, 2.35, 0);
    scene.add(coreHalo);

    const citadelLabel = createVaultLabelSprite(
      "CITADEL HSM (3x)",
      breachActive && simulation.activeMetrics.reachableCrownJewels >= 8
        ? "#DC2626"
        : "#047857",
      true
    );
    citadelLabel.scale.set(3.4, 0.74, 1);
    citadelLabel.position.set(0, 3.35, 0);
    scene.add(citadelLabel);

    // Architectural Nodes across all 5 concentric tiers
    const pulsingBreachHalos: THREE.Mesh[] = [];

    for (const node of ENTERPRISE_NODES) {
      const pos = nodePositions.get(node.id);
      if (!pos) continue;

      const isEntryBreach = breachActive && node.id === simulation.compromisedIdentityId;
      const isNodeCompromised = compromisedSet.has(node.id);

      let geo: THREE.BufferGeometry;
      let baseColor = 0x1e3a8a;
      let nodeHeight = 0.65;

      if (node.tier === "edge-identity") {
        geo = new THREE.CylinderGeometry(0.42, 0.48, 0.52, 8);
        baseColor = isNodeCompromised ? 0xdc2626 : 0x334155;
        nodeHeight = 0.52;
      } else if (node.tier === "gateway") {
        geo = new THREE.BoxGeometry(0.86, 0.92, 0.86);
        baseColor = isNodeCompromised ? 0xdc2626 : 0x1e3a8a;
        nodeHeight = 0.92;
      } else if (node.tier === "microservice") {
        geo = new THREE.CylinderGeometry(0.44, 0.44, 0.84, 6);
        baseColor = isNodeCompromised ? 0xdc2626 : 0x0d9488;
        nodeHeight = 0.84;
      } else if (node.tier === "crown-vault") {
        geo = new THREE.CylinderGeometry(0.36, 0.42, 1.15, 12);
        baseColor = isNodeCompromised ? 0xdc2626 : 0x1e3a8a;
        nodeHeight = 1.15;
      } else {
        geo = new THREE.CylinderGeometry(0.32, 0.38, 1.55, 6);
        baseColor = isNodeCompromised ? 0xdc2626 : 0x047857;
        nodeHeight = 1.55;
      }

      const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: isNodeCompromised ? 0xdc2626 : node.isCrownJewel ? 0x047857 : 0x0f172a,
        emissiveIntensity: isEntryBreach ? 0.5 : isNodeCompromised ? 0.3 : node.isCrownJewel ? 0.14 : 0.04,
        roughness: 0.28,
        metalness: 0.35,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x, pos.y + nodeHeight / 2, pos.z);
      scene.add(mesh);

      // Emerald / Crimson status crown cap
      const capGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.1, 16);
      const capColor = isNodeCompromised ? 0xdc2626 : 0x047857;
      const capMat = new THREE.MeshStandardMaterial({
        color: capColor,
        emissive: capColor,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.4,
      });
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.position.set(pos.x, pos.y + nodeHeight + 0.08, pos.z);
      scene.add(capMesh);

      if (isEntryBreach) {
        const alertRingGeo = new THREE.TorusGeometry(0.85, 0.055, 10, 40);
        const alertRingMat = new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0xdc2626,
          emissiveIntensity: 0.65,
          transparent: true,
          opacity: 0.85,
        });
        const alertRing = new THREE.Mesh(alertRingGeo, alertRingMat);
        alertRing.rotation.x = Math.PI / 2;
        alertRing.position.set(pos.x, pos.y + 0.2, pos.z);
        scene.add(alertRing);
        pulsingBreachHalos.push(alertRing);
      }

      // Crisp labels on Edge Identities and Gateways (Citadel HSMs share unified elevated banner)
      if (node.ring === 0 || node.ring === 1) {
        const shortName = node.id.replace(/^(user|workload|gw|vault):/, "");
        const accent = isNodeCompromised
          ? "#DC2626"
          : node.ring === 1
            ? "#1E3A8A"
            : "#0D9488";
        const sprite = createVaultLabelSprite(shortName, accent, isEntryBreach);
        sprite.position.set(pos.x, pos.y + nodeHeight + 0.65, pos.z);
        scene.add(sprite);
      }
    }

    // Edges: Verified mTLS curves, Active Crimson Attack Beams, and Blocked Containment Intercepts
    interface AnimatedPulse {
      mesh: THREE.Mesh;
      curve: THREE.QuadraticBezierCurve3;
      speed: number;
      offset: number;
      maxT: number;
    }

    const pulses: AnimatedPulse[] = [];
    const blockShockwaves: THREE.Mesh[] = [];

    const pulseGeo = new THREE.SphereGeometry(0.11, 10, 10);
    const blockedShieldGeo = new THREE.OctahedronGeometry(0.24, 0);
    const shockwaveGeo = new THREE.TorusGeometry(0.36, 0.032, 8, 28);

    ENTERPRISE_EDGES.forEach((edge, idx) => {
      const fromPos = nodePositions.get(edge.from);
      const toPos = nodePositions.get(edge.to);
      if (!fromPos || !toPos) return;

      const edgeKey = `${edge.from}->${edge.to}`;
      const isBlocked = blockedEdgeMap.has(edgeKey);
      const isAttackPath = compromisedEdgeSet.has(edgeKey);

      const startVec = new THREE.Vector3(fromPos.x, fromPos.y + 0.55, fromPos.z);
      const endVec = new THREE.Vector3(toPos.x, toPos.y + 0.55, toPos.z);
      const midVec = startVec.clone().lerp(endVec, 0.5);
      midVec.y += isAttackPath || isBlocked ? 1.15 : 0.68;

      const fullCurve = new THREE.QuadraticBezierCurve3(startVec, midVec, endVec);

      if (isBlocked) {
        // Blocked crimson beam halts dead at 56% of the path against an emerald SPIFFE/ReBAC shield
        const interceptPt = fullCurve.getPoint(0.56);
        const partialMid = startVec.clone().lerp(interceptPt, 0.5);
        partialMid.y += 0.42;
        const blockedCurve = new THREE.QuadraticBezierCurve3(startVec, partialMid, interceptPt);

        const tubeGeo = new THREE.TubeGeometry(blockedCurve, 20, 0.052, 8, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0xdc2626,
          emissiveIntensity: 0.65,
          roughness: 0.2,
        });
        scene.add(new THREE.Mesh(tubeGeo, tubeMat));

        // Emerald containment block crystal + crimson impact ring
        const shieldMat = new THREE.MeshStandardMaterial({
          color: 0x047857,
          emissive: 0x047857,
          emissiveIntensity: 0.6,
          roughness: 0.15,
          metalness: 0.4,
        });
        const blockCrystal = new THREE.Mesh(blockedShieldGeo, shieldMat);
        blockCrystal.position.copy(interceptPt);
        scene.add(blockCrystal);

        const ringMat = new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0xdc2626,
          emissiveIntensity: 0.55,
          transparent: true,
          opacity: 0.85,
        });
        const shockwave = new THREE.Mesh(shockwaveGeo, ringMat);
        shockwave.position.copy(interceptPt);
        shockwave.lookAt(startVec);
        scene.add(shockwave);
        blockShockwaves.push(shockwave);

        const packetMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
        const packet = new THREE.Mesh(pulseGeo, packetMat);
        scene.add(packet);
        pulses.push({
          mesh: packet,
          curve: blockedCurve,
          speed: 0.72,
          offset: (idx * 0.17) % 1,
          maxT: 0.96,
        });
      } else if (isAttackPath) {
        const tubeGeo = new THREE.TubeGeometry(fullCurve, 24, 0.058, 8, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0xdc2626,
          emissiveIntensity: 0.55,
          roughness: 0.2,
        });
        scene.add(new THREE.Mesh(tubeGeo, tubeMat));

        const packetMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const packet = new THREE.Mesh(pulseGeo, packetMat);
        scene.add(packet);
        pulses.push({
          mesh: packet,
          curve: fullCurve,
          speed: 0.62,
          offset: (idx * 0.13) % 1,
          maxT: 1.0,
        });
      } else {
        // Verified SPIFFE mTLS emerald/teal hairline arc
        const points = fullCurve.getPoints(22);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
        const isL4Bridge = edge.protocol === "L4-Flat-Bridge";
        const lineMat = new THREE.LineBasicMaterial({
          color: isL4Bridge ? 0xcbd5e1 : isFlatVpn ? 0x94a3b8 : 0x047857,
          transparent: true,
          opacity: isL4Bridge ? 0.3 : breachActive ? 0.34 : 0.62,
        });
        scene.add(new THREE.Line(lineGeo, lineMat));

        if (!isL4Bridge && idx % 2 === 0) {
          const packetMat = new THREE.MeshBasicMaterial({
            color: isFlatVpn ? 0x64748b : 0x0d9488,
          });
          const packet = new THREE.Mesh(pulseGeo, packetMat);
          packet.scale.setScalar(0.75);
          scene.add(packet);
          pulses.push({
            mesh: packet,
            curve: fullCurve,
            speed: 0.28,
            offset: (idx * 0.19) % 1,
            maxT: 1.0,
          });
        }
      }
    });

    // Motion & lifecycle state (Wave 9 60 FPS Standard)
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = reducedMotionQuery.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
    };
    reducedMotionQuery.addEventListener("change", onMotionChange);

    let rafId = 0;
    let isVisible = true;
    let lastTime = performance.now();
    let elapsed = 0;
    let fpsFrameCount = 0;
    let fpsWindowStart = performance.now();

    const targetVec = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();

    const animate = (now: number) => {
      if (!isVisible || document.hidden) {
        rafId = 0;
        return;
      }

      rafId = requestAnimationFrame(animate);
      const safeDt = Math.max(0, (now - lastTime) / 1000);
      const dt = Math.min(safeDt, 0.05);
      lastTime = now;

      // Smooth exponential camera preset lerp
      if (lerpActiveRef.current) {
        const presetCfg = CAMERA_TARGETS[cameraPresetRef.current];
        desiredCamPos.set(...presetCfg.pos);
        targetVec.set(...presetCfg.target);
        const alpha = reducedMotion ? 1 : 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(desiredCamPos, alpha);
        controls.target.lerp(targetVec, alpha);
        if (
          camera.position.distanceTo(desiredCamPos) < 0.025 &&
          controls.target.distanceTo(targetVec) < 0.025
        ) {
          camera.position.copy(desiredCamPos);
          controls.target.copy(targetVec);
          lerpActiveRef.current = false;
        }
      }

      if (!reducedMotion) {
        elapsed += dt;
        coreOcta.rotation.y += dt * 0.65;
        coreOcta.position.y = 2.35 + Math.sin(elapsed * 2.0) * 0.1;
        coreHalo.rotation.x = Math.PI * 0.35 + Math.sin(elapsed * 0.8) * 0.18;
        coreHalo.rotation.z += dt * 0.45;

        for (let i = 0; i < containmentMeshes.length; i += 2) {
          containmentMeshes[i].rotation.y += dt * (i === 0 ? 0.08 : -0.11);
        }

        for (const halo of pulsingBreachHalos) {
          const s = 1.0 + ((elapsed * 1.4) % 1.0) * 0.75;
          halo.scale.set(s, s, 1);
          const mat = halo.material as THREE.MeshStandardMaterial;
          mat.opacity = Math.max(0.1, 0.9 - ((elapsed * 1.4) % 1.0) * 0.8);
        }

        for (let i = 0; i < blockShockwaves.length; i += 1) {
          const sw = blockShockwaves[i];
          const phase = (elapsed * 1.8 + i * 0.27) % 1.0;
          const scale = 0.7 + phase * 1.25;
          sw.scale.set(scale, scale, 1);
          const mat = sw.material as THREE.MeshStandardMaterial;
          mat.opacity = Math.max(0.08, 0.9 - phase * 0.82);
        }

        for (const p of pulses) {
          const u = ((elapsed * p.speed + p.offset) % 1.0) * p.maxT;
          p.mesh.position.copy(p.curve.getPoint(u));
        }
      } else {
        for (const p of pulses) {
          p.mesh.position.copy(p.curve.getPoint(0.5 * p.maxT));
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Throttled 500ms DOM-ref Live FPS / Frame-Time telemetry pill (zero React re-renders)
      fpsFrameCount += 1;
      const windowMs = now - fpsWindowStart;
      if (windowMs >= 500) {
        const fps = Math.min(120, Math.round((fpsFrameCount * 1000) / windowMs));
        const frameMs = (windowMs / fpsFrameCount).toFixed(1);
        if (fpsPillRef.current) {
          fpsPillRef.current.textContent = `${fps} FPS | ${frameMs} ms`;
        }
        fpsFrameCount = 0;
        fpsWindowStart = now;
      }
    };

    const startLoop = () => {
      if (!rafId && isVisible && !document.hidden) {
        lastTime = performance.now();
        fpsWindowStart = lastTime;
        fpsFrameCount = 0;
        rafId = requestAnimationFrame(animate);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isVisible = Boolean(entry?.isIntersecting);
        if (isVisible && !document.hidden) startLoop();
        else stopLoop();
      },
      { threshold: 0.05 }
    );
    observer.observe(container);

    const onResize = () => {
      const w = container.clientWidth || 920;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    startLoop();

    return () => {
      stopLoop();
      observer.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotionQuery.removeEventListener("change", onMotionChange);
      controls.removeEventListener("start", onControlStart);
      controls.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      container.replaceChildren();
    };
  }, [breachActive, simulation, nodePositions, compromisedSet, compromisedEdgeSet, blockedEdgeMap]);

  return (
    <div className="vault-stage-card">
      <div className="stage-topbar">
        <div className="stage-status-group">
          <span
            className={`status-indicator ${
              breachActive
                ? simulation.activeArchitectureMode === "flat-vpn"
                  ? "status-critical"
                  : "status-contained"
                : "status-verified"
            }`}
          >
            {breachActive ? t.scene.breachActive : t.scene.steadyMtls}
          </span>
          <span
            className="fps-telemetry-pill"
            aria-label="Live renderer telemetry"
          >
            <span className="fps-dot" />
            <span ref={fpsPillRef}>60 FPS | 16.7 ms</span>
          </span>
        </div>

        <div className="camera-preset-group" role="group" aria-label="3D camera presets">
          <button
            type="button"
            className={`preset-btn ${cameraPreset === "graph" ? "active" : ""}`}
            onClick={() => onCameraPresetChange("graph")}
          >
            {t.scene.cameraGraph}
          </button>
          <button
            type="button"
            className={`preset-btn ${cameraPreset === "breach-ring" ? "active" : ""}`}
            onClick={() => onCameraPresetChange("breach-ring")}
          >
            {t.scene.cameraBreachRing}
          </button>
          <button
            type="button"
            className={`preset-btn ${cameraPreset === "crown-vault" ? "active" : ""}`}
            onClick={() => onCameraPresetChange("crown-vault")}
          >
            {t.scene.cameraCrownVault}
          </button>
        </div>
      </div>

      <div className="stage-viewport-wrap">
        {webglUnavailable ? (
          <div className="webgl-fallback" role="img" aria-label={t.scene.webglFallbackTitle}>
            <div className="fallback-header">
              <strong>{t.scene.webglFallbackTitle}</strong>
              <span>{t.scene.webglFallbackSub}</span>
            </div>
            <svg viewBox="0 0 640 380" className="fallback-svg">
              <rect x="0" y="0" width="640" height="380" fill="#F1F5FA" rx="10" />
              {[165, 122, 82, 46, 20].map((r, i) => (
                <circle
                  key={r}
                  cx="320"
                  cy="190"
                  r={r}
                  fill="none"
                  stroke={i === 2 ? "#047857" : "#CBD5E1"}
                  strokeWidth={i === 2 ? "2.4" : "1.2"}
                  strokeDasharray={i === 2 ? "6 4" : undefined}
                />
              ))}
              {ENTERPRISE_NODES.map((node) => {
                const pos = nodePositions.get(node.id);
                if (!pos) return null;
                const cx = 320 + pos.x * 16.2;
                const cy = 190 + pos.z * 16.2;
                const isComp = compromisedSet.has(node.id);
                const fill = isComp
                  ? "#DC2626"
                  : node.ring === 4
                    ? "#047857"
                    : node.ring === 2
                      ? "#0D9488"
                      : "#1E3A8A";
                return (
                  <g key={node.id}>
                    <circle cx={cx} cy={cy} r={node.isCrownJewel ? 6 : 5} fill={fill} />
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <div ref={mountRef} className="three-canvas-mount" />
        )}
      </div>

      <div className="stage-legend-bar">
        <span className="legend-item">
          <i className="swatch swatch-edge" />
          {t.scene.legendEdge}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-gateway" />
          {t.scene.legendGateway}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-service" />
          {t.scene.legendService}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-vault" />
          {t.scene.legendVault}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-hsm" />
          {t.scene.legendHsm}
        </span>
        <span className="legend-item">
          <i className="swatch swatch-blocked" />
          {t.scene.legendBlocked}
        </span>
      </div>
    </div>
  );
}
