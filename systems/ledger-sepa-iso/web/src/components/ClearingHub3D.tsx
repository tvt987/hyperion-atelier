import { type RefObject, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EURO_PARTICIPANTS, normalizeCode } from '../engine/sepaEngine';
import type { CameraPreset, GraphTransferEdge, ScreenAmlResponse } from '../engine/types';
import type { Dictionary } from '../i18n/translations';

interface ClearingHub3DProps {
  transfers: readonly GraphTransferEdge[];
  amlResult: ScreenAmlResponse;
  cameraPreset: CameraPreset;
  isPlaying: boolean;
  resetCameraToken: number;
  fpsRef?: RefObject<HTMLSpanElement | null>;
  t: Dictionary;
}

interface PacketRunner {
  curve: THREE.QuadraticBezierCurve3;
  mesh: THREE.Mesh;
  speed: number;
  offset: number;
  isQuarantined: boolean;
}

const CAMERA_TARGETS: Record<CameraPreset, { pos: [number, number, number]; look: [number, number, number] }> = {
  NETWORK: { pos: [0.6, 13.8, 18.4], look: [0.8, 0.2, 0.6] },
  AML_RING: { pos: [8.8, 7.6, 10.6], look: [3.6, 0.7, 3.0] },
  TIPS_HUB: { pos: [0, 5.2, 8.4], look: [0, 1.1, 0] }
};

function createBankBadgeSprite(bic: string, city: string, colorHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(6, 6, 244, 60, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = colorHex;
    ctx.font = '700 22px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(bic.slice(0, 6), 128, 33);

    ctx.fillStyle = '#434B59';
    ctx.font = '600 16px Segoe UI, sans-serif';
    ctx.fillText(city.toUpperCase(), 128, 54);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.85, 0.54, 1);
  return sprite;
}

function getParticipantPosition(bic: string): THREE.Vector3 {
  const norm = normalizeCode(bic);
  const p = EURO_PARTICIPANTS.find((b) => b.bic === norm || b.bic === `${norm}XXX`);
  if (!p) return new THREE.Vector3(0, 0, 0);
  const rad = (p.angleDeg * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(rad) * p.ringRadius, 0, Math.sin(rad) * p.ringRadius);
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

export default function ClearingHub3D({
  transfers,
  amlResult,
  cameraPreset,
  isPlaying,
  resetCameraToken,
  fpsRef,
  t
}: ClearingHub3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const initialPresetRef = useRef<CameraPreset>(cameraPreset);
  const reducedMotionRef = useRef(false);

  const cameraGoalRef = useRef<{ pos: THREE.Vector3; look: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(...CAMERA_TARGETS.NETWORK.pos),
    look: new THREE.Vector3(...CAMERA_TARGETS.NETWORK.look),
    active: false
  });

  useEffect(() => {
    initialPresetRef.current = cameraPreset;
    const target = CAMERA_TARGETS[cameraPreset];
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...target.pos),
      look: new THREE.Vector3(...target.look),
      active: true
    };
  }, [cameraPreset, resetCameraToken]);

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

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(320, container.clientHeight);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0xf6f4ee, 1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf6f4ee);
    scene.fog = new THREE.Fog(0xf6f4ee, 20, 44);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    const initCam = CAMERA_TARGETS[initialPresetRef.current];
    camera.position.set(...initCam.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minDistance = 4.5;
    controls.maxDistance = 26;
    controls.target.set(...initCam.look);
    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
    });

    // Frankfurt Daylight Studio Lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xe7e1d4, 1.05);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffaf0, 1.25);
    sun.position.set(10, 18, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0xdbeafe, 0.55);
    rim.position.set(-12, 8, -10);
    scene.add(rim);

    // Architectural Porcelain Ledger Floor & Concentric Euro Rings
    const floorGeo = new THREE.CylinderGeometry(11.4, 11.6, 0.18, 64);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xfbf9f4, roughness: 0.85, metalness: 0.04 });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.1;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const ringSpecs = [
      { r: 2.35, color: 0x1e3a8a, op: 0.35 },
      { r: 5.2, color: 0x1e3a8a, op: 0.42 },
      { r: 8.2, color: 0xb45309, op: 0.30 },
      { r: 10.6, color: 0xd4cfc4, op: 0.55 }
    ];
    for (const rs of ringSpecs) {
      const ringGeo = new THREE.RingGeometry(rs.r - 0.035, rs.r + 0.035, 96);
      const ringMat = new THREE.MeshBasicMaterial({
        color: rs.color,
        transparent: true,
        opacity: rs.op,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.01;
      scene.add(ring);
    }

    // Central ECB TIPS RTGS Settlement Citadel
    const tipsGroup = new THREE.Group();
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.72, 0.38, 8),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.15 })
    );
    plinth.position.y = 0.19;
    plinth.castShadow = true;
    tipsGroup.add(plinth);

    const coreTower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.88, 1.05, 1.65, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.28, metalness: 0.45 })
    );
    coreTower.position.y = 1.15;
    coreTower.castShadow = true;
    tipsGroup.add(coreTower);

    const goldCollar = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.075, 14, 48),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.25, metalness: 0.78 })
    );
    goldCollar.rotation.x = Math.PI / 2;
    goldCollar.position.y = 1.98;
    tipsGroup.add(goldCollar);

    const coreCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.54, 0),
      new THREE.MeshStandardMaterial({
        color: 0x047857,
        emissive: 0x047857,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.35
      })
    );
    coreCrystal.position.y = 2.65;
    tipsGroup.add(coreCrystal);

    const orbitalRingA = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.04, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.3, metalness: 0.65 })
    );
    orbitalRingA.position.y = 1.85;
    orbitalRingA.rotation.x = Math.PI * 0.38;
    tipsGroup.add(orbitalRingA);

    const orbitalRingB = new THREE.Mesh(
      new THREE.TorusGeometry(2.05, 0.032, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.25, metalness: 0.75 })
    );
    orbitalRingB.position.y = 1.85;
    orbitalRingB.rotation.x = -Math.PI * 0.34;
    orbitalRingB.rotation.z = Math.PI * 0.22;
    tipsGroup.add(orbitalRingB);

    const tipsBadge = createBankBadgeSprite('ECB TIPS', 'FRANKFURT RTGS', '#1E3A8A');
    tipsBadge.position.set(0, 3.65, 0);
    tipsGroup.add(tipsBadge);
    scene.add(tipsGroup);

    const quarantinedIbanSet = new Set(amlResult.quarantinedIbans.map(normalizeCode));
    const quarantinedTxSet = new Set(amlResult.quarantinedTxIds);
    const activeShellBics = new Set<string>();
    for (const tx of transfers) {
      activeShellBics.add(normalizeCode(tx.debtorBic));
      activeShellBics.add(normalizeCode(tx.creditorBic));
    }

    const quarantineShields: THREE.Mesh[] = [];

    // 10 Tier-1 Euro Banks + 3 Shell Nodes
    for (const bank of EURO_PARTICIPANTS) {
      const pos = getParticipantPosition(bank.bic);
      const isQuarantinedNode = quarantinedIbanSet.has(normalizeCode(bank.sampleIban));
      const isActiveShell = bank.isShellEntity && (activeShellBics.has(bank.bic) || isQuarantinedNode);

      if (bank.isShellEntity && !isActiveShell) {
        // Subtle ghost placeholder on outer perimeter when idle
        const ghost = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.34, 0.45, 6),
          new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7, transparent: true, opacity: 0.45 })
        );
        ghost.position.set(pos.x, 0.22, pos.z);
        scene.add(ghost);
        continue;
      }

      const group = new THREE.Group();
      group.position.set(pos.x, 0, pos.z);

      const towerHeight = bank.isShellEntity
        ? 1.18
        : 0.85 + ((bank.prefundedTipsLiquidityEur - 90_000_000) / 80_000_000) * 0.85;

      const baseColor = isQuarantinedNode ? 0xbe123c : bank.isShellEntity ? 0xb45309 : 0xffffff;
      const capColor = isQuarantinedNode ? 0xbe123c : 0x1e3a8a;

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.5, towerHeight, 12),
        new THREE.MeshStandardMaterial({
          color: baseColor,
          emissive: isQuarantinedNode ? 0xbe123c : 0x000000,
          emissiveIntensity: isQuarantinedNode ? 0.22 : 0,
          roughness: 0.35,
          metalness: 0.18
        })
      );
      pillar.position.y = towerHeight / 2;
      pillar.castShadow = true;
      group.add(pillar);

      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.47, 0.47, 0.14, 12),
        new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.3, metalness: 0.45 })
      );
      crown.position.y = towerHeight + 0.07;
      group.add(crown);

      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.038, 10, 32),
        new THREE.MeshStandardMaterial({
          color: isQuarantinedNode ? 0xbe123c : 0xb45309,
          roughness: 0.3,
          metalness: 0.7
        })
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.06;
      group.add(collar);

      if (isQuarantinedNode) {
        const shield = new THREE.Mesh(
          new THREE.TorusGeometry(0.95, 0.06, 12, 36),
          new THREE.MeshBasicMaterial({ color: 0xbe123c, transparent: true, opacity: 0.85 })
        );
        shield.rotation.x = Math.PI / 2;
        shield.position.y = 0.45;
        group.add(shield);
        quarantineShields.push(shield);
      }

      const badgeColor = isQuarantinedNode ? '#BE123C' : '#1E3A8A';
      const badge = createBankBadgeSprite(bank.bic, bank.city, badgeColor);
      badge.position.set(0, towerHeight + 0.88, 0);
      group.add(badge);

      // Spoke line to central TIPS hub for Tier-1 participants
      if (!bank.isShellEntity) {
        const spokeGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0.03, 0),
          new THREE.Vector3(-pos.x, 0.03, -pos.z)
        ]);
        const spokeMat = new THREE.LineBasicMaterial({ color: 0x1e3a8a, transparent: true, opacity: 0.14 });
        group.add(new THREE.Line(spokeGeo, spokeMat));
      }

      scene.add(group);
    }

    // Settlement & Quarantined AML Arcs + Animated Packets
    const packets: PacketRunner[] = [];
    const packetGeoNormal = new THREE.SphereGeometry(0.14, 14, 14);
    const packetGeoAml = new THREE.OctahedronGeometry(0.19, 0);

    transfers.forEach((tx, idx) => {
      const start = getParticipantPosition(tx.debtorBic);
      const end = getParticipantPosition(tx.creditorBic);
      if (start.distanceTo(end) < 0.1) return;

      const isQuarantined =
        quarantinedTxSet.has(tx.txId) ||
        (amlResult.sanctionsHits.length > 0 && (tx.txId.startsWith('AML-') || quarantinedIbanSet.has(normalizeCode(tx.debtorIban))));

      const mid = start.clone().add(end).multiplyScalar(0.5);
      // Route clean SEPA flows arching smoothly toward the central TIPS hub
      if (!isQuarantined) {
        mid.multiplyScalar(0.45);
        mid.y = 2.45 + (idx % 3) * 0.45;
      } else {
        mid.y = 2.95 + (idx % 2) * 0.55;
      }

      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(start.x, 1.15, start.z),
        mid,
        new THREE.Vector3(end.x, 1.15, end.z)
      );

      const tubeGeo = new THREE.TubeGeometry(curve, 40, isQuarantined ? 0.058 : 0.036, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: isQuarantined ? 0xbe123c : 0x047857,
        emissive: isQuarantined ? 0xbe123c : 0x047857,
        emissiveIntensity: isQuarantined ? 0.42 : 0.18,
        transparent: true,
        opacity: isQuarantined ? 0.92 : 0.72,
        roughness: 0.3
      });
      scene.add(new THREE.Mesh(tubeGeo, tubeMat));

      const pMesh = new THREE.Mesh(
        isQuarantined ? packetGeoAml : packetGeoNormal,
        new THREE.MeshStandardMaterial({
          color: isQuarantined ? 0xbe123c : 0x059669,
          emissive: isQuarantined ? 0xbe123c : 0x047857,
          emissiveIntensity: 0.65,
          roughness: 0.2
        })
      );
      scene.add(pMesh);
      packets.push({
        curve,
        mesh: pMesh,
        speed: isQuarantined ? 0.42 : 0.28 + (idx % 4) * 0.04,
        offset: (idx * 0.17) % 1,
        isQuarantined
      });
    });

    // If AML layering cycle is detected, add an unmistakable pulsing crimson ring halo around the shell cluster
    const cycleHalos: THREE.Mesh[] = [];
    if (amlResult.layeringCycles.length > 0 || amlResult.smurfingBursts.length > 0) {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(3.1, 0.08, 16, 72),
        new THREE.MeshBasicMaterial({ color: 0xbe123c, transparent: true, opacity: 0.76 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.set(4.1, 1.55, 3.6);
      scene.add(halo);
      cycleHalos.push(halo);
    }

    let animId = 0;
    let isRunning = false;
    let isTabHidden = document.hidden;
    let isInView = true;
    let lastFrameMs = performance.now();
    let simTime = 0;
    let fpsSampleStart = lastFrameMs;
    let fpsFrameCount = 0;
    const tempPoint = new THREE.Vector3();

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
      animId = window.requestAnimationFrame(animate);

      const delta = Math.max(0, (now - lastFrameMs) / 1000);
      lastFrameMs = now;
      const dt = Math.min(delta, 0.05);

      const motionScale = reducedMotionRef.current ? 0.18 : 1.0;
      if (isPlayingRef.current) {
        simTime += dt * motionScale;
      }
      const elapsed = simTime;

      coreCrystal.rotation.y = elapsed * 0.95;
      orbitalRingA.rotation.z = elapsed * 0.35;
      orbitalRingB.rotation.y = -elapsed * 0.45;

      for (const p of packets) {
        const u = (elapsed * p.speed + p.offset) % 1;
        p.curve.getPoint(u, tempPoint);
        p.mesh.position.copy(tempPoint);
        if (p.isQuarantined) {
          p.mesh.rotation.y = elapsed * 3.2;
        }
      }

      const pulse = reducedMotionRef.current ? 1.0 : 1 + Math.sin(elapsed * 4.5) * 0.16;
      for (const shield of quarantineShields) {
        shield.scale.set(pulse, pulse, 1);
      }
      for (const halo of cycleHalos) {
        const haloScale = reducedMotionRef.current ? 1.0 : 1 + Math.sin(elapsed * 3.2) * 0.07;
        halo.scale.set(haloScale, haloScale, 1);
        halo.rotation.z = elapsed * 0.6;
      }

      if (cameraGoalRef.current.active) {
        const alpha = reducedMotionRef.current ? 1 : 1 - Math.exp(-6.5 * dt);
        camera.position.lerp(cameraGoalRef.current.pos, alpha);
        controls.target.lerp(cameraGoalRef.current.look, alpha);
        if (
          camera.position.distanceToSquared(cameraGoalRef.current.pos) < 0.0004 &&
          controls.target.distanceToSquared(cameraGoalRef.current.look) < 0.0004
        ) {
          camera.position.copy(cameraGoalRef.current.pos);
          controls.target.copy(cameraGoalRef.current.look);
          cameraGoalRef.current.active = false;
        }
      }

      controls.update();
      renderer?.render(scene, camera);

      fpsFrameCount += 1;
      const sampleElapsed = now - fpsSampleStart;
      if (sampleElapsed >= 500) {
        const fps = Math.round((fpsFrameCount * 1000) / sampleElapsed);
        const frameMs = sampleElapsed / Math.max(1, fpsFrameCount);
        const modeTag = !isPlayingRef.current ? 'PAUSED' : reducedMotionRef.current ? 'REDUCED' : 'LIVE';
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
      animId = window.requestAnimationFrame(animate);
    };

    const stopLoop = () => {
      if (!isRunning) return;
      isRunning = false;
      window.cancelAnimationFrame(animId);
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
      if (!container || !renderer) return;
      const nw = Math.max(300, container.clientWidth);
      const nh = Math.max(300, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      observer?.disconnect();
      window.removeEventListener('resize', handleResize);
      stopLoop();
      controls.dispose();
      disposeThreeScene(scene);
      packetGeoNormal.dispose();
      packetGeoAml.dispose();
      renderer?.dispose();
      container.replaceChildren();
    };
  }, [transfers, amlResult, fpsRef]);

  if (webglFailed) {
    const quarantinedIbans = new Set(amlResult.quarantinedIbans.map(normalizeCode));
    return (
      <div className="canvas-3d-frame" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
        <svg viewBox="0 0 640 380" className="svg-chart" role="img" aria-label={t.hub3d.viewportTitle}>
          <rect x="0" y="0" width="640" height="380" fill="#FAF9F6" rx="10" />
          <circle cx="320" cy="190" r="120" fill="none" stroke="#1E3A8A" strokeOpacity="0.25" strokeDasharray="5 4" />
          <circle cx="320" cy="190" r="165" fill="none" stroke="#B45309" strokeOpacity="0.25" strokeDasharray="3 5" />
          <circle cx="320" cy="190" r="34" fill="#1E3A8A" stroke="#B45309" strokeWidth="3" />
          <text x="320" y="187" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">ECB TIPS</text>
          <text x="320" y="201" textAnchor="middle" fill="#FDE68A" fontSize="8" fontFamily="sans-serif">RTGS CORE</text>
          {EURO_PARTICIPANTS.slice(0, 10).map((b) => {
            const rad = (b.angleDeg * Math.PI) / 180;
            const cx = 320 + Math.cos(rad) * 120;
            const cy = 190 + Math.sin(rad) * 120;
            const isQ = quarantinedIbans.has(normalizeCode(b.sampleIban));
            return (
              <g key={b.bic}>
                <line x1="320" y1="190" x2={cx} y2={cy} stroke={isQ ? '#BE123C' : '#047857'} strokeWidth={isQ ? 2 : 1.2} strokeOpacity="0.55" />
                <circle cx={cx} cy={cy} r="13" fill={isQ ? '#BE123C' : '#FFFFFF'} stroke={isQ ? '#881337' : '#1E3A8A'} strokeWidth="2" />
                <text x={cx} y={cy + 3} textAnchor="middle" fontSize="7.5" fontWeight="700" fontFamily="monospace" fill={isQ ? '#FFFFFF' : '#1E3A8A'}>
                  {b.bic.slice(0, 4)}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ fontSize: '0.72rem', color: '#687282', marginTop: 4 }}>{t.hub3d.svgFallbackNote}</div>
      </div>
    );
  }

  return (
    <div className="canvas-3d-frame">
      <div ref={mountRef} className="canvas-3d-mount" aria-label={t.hub3d.viewportTitle} />
    </div>
  );
}
