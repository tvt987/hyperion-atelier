import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  adjustSlotAroundJamming,
  computeOrcaVelocity3d,
  generateFormationSlots,
} from '../engine/swarmPhysics';
import type {
  CameraPreset,
  DroneState,
  FormationType,
  JammingConfig,
  UwbMeshLink,
} from '../engine/types';
import { UWB_GROUND_ANCHORS, type Tuple3 } from '../engine/uwbSlam';
import type { Translations } from '../i18n/translations';

interface TacticalAirspaceSceneProps {
  drones: DroneState[];
  uwbLinks: UwbMeshLink[];
  formation: FormationType;
  jamming: JammingConfig;
  safetyRadiusM: number;
  uwbRangeM: number;
  liveMotion: boolean;
  showUwbLinks: boolean;
  cameraPreset: CameraPreset;
  cameraResetSignal?: number;
  onCameraPresetChange: (preset: CameraPreset) => void;
  t: Translations;
}

const COLOR_LIME = 0x22c55e;
const COLOR_CYAN = 0x06b6d4;
const COLOR_AMBER = 0xf59e0b;
const COLOR_RED = 0xef4444;

function buildQuadrotorMesh(drone: DroneState): {
  group: THREE.Group;
  rotors: THREE.Mesh[];
  coreMat: THREE.MeshBasicMaterial;
  haloMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const statusHex =
    drone.role === 'QUARANTINED'
      ? COLOR_RED
      : drone.nav_mode === 'UWB_SLAM_FALLBACK'
        ? COLOR_CYAN
        : drone.orca_adjusted
          ? COLOR_AMBER
          : COLOR_LIME;

  // Central carbon fuselage
  const bodyGeo = new THREE.BoxGeometry(1.35, 0.42, 1.55);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.65,
    roughness: 0.3,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  group.add(body);

  // Diagonal X-frame arms
  const armGeo = new THREE.BoxGeometry(3.2, 0.14, 0.22);
  const armMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.5,
    roughness: 0.4,
  });
  const arm1 = new THREE.Mesh(armGeo, armMat);
  arm1.rotation.y = Math.PI / 4;
  group.add(arm1);

  const arm2 = new THREE.Mesh(armGeo, armMat);
  arm2.rotation.y = -Math.PI / 4;
  group.add(arm2);

  // Glowing tactical status core
  const coreGeo = new THREE.SphereGeometry(0.48, 12, 10);
  const coreMat = new THREE.MeshBasicMaterial({ color: statusHex });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 0.28;
  group.add(core);

  // 4 spinning rotor discs
  const rotors: THREE.Mesh[] = [];
  const rotorGeo = new THREE.RingGeometry(0.32, 0.85, 16);
  const rotorMat = new THREE.MeshBasicMaterial({
    color: statusHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.58,
  });
  const offsets: Array<[number, number]> = [
    [1.08, 1.08],
    [-1.08, 1.08],
    [1.08, -1.08],
    [-1.08, -1.08],
  ];
  for (const [rx, rz] of offsets) {
    const disc = new THREE.Mesh(rotorGeo, rotorMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(rx, 0.18, rz);
    group.add(disc);
    rotors.push(disc);
  }

  // Leader or Quarantined ring halo
  const haloGeo = new THREE.TorusGeometry(2.15, 0.11, 8, 28);
  const haloMat = new THREE.MeshBasicMaterial({
    color: drone.role === 'QUARANTINED' ? COLOR_RED : COLOR_AMBER,
    transparent: true,
    opacity: drone.role === 'LEADER' || drone.role === 'QUARANTINED' ? 0.92 : 0.0,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.rotation.x = Math.PI / 2;
  group.add(haloMesh);

  group.position.set(drone.position.x, drone.position.y, drone.position.z);
  group.scale.setScalar(1.32);
  return { group, rotors, coreMat, haloMesh };
}

function createRadarCircle(radius: number, color: number, opacity: number): THREE.LineLoop {
  const pts: THREE.Vector3[] = [];
  const segments = 96;
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(theta) * radius, 0.15, Math.sin(theta) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.LineLoop(geo, mat);
}

function SvgRadarFallback({
  drones,
  uwbLinks,
  jamming,
  showUwbLinks,
  t,
}: {
  drones: DroneState[];
  uwbLinks: UwbMeshLink[];
  jamming: JammingConfig;
  showUwbLinks: boolean;
  t: Translations;
}) {
  const mapCoord = (v: number) => 220 + v * 2.15;
  const droneMap = useMemo(() => {
    const m = new Map<string, DroneState>();
    for (const d of drones) m.set(d.id, d);
    return m;
  }, [drones]);

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#06090D' }}>
      <svg viewBox="0 0 440 440" style={{ width: '100%', height: '100%', maxHeight: '460px' }} role="img" aria-label={t.scene.webglFallbackNote}>
        <rect width="440" height="440" fill="#06090D" />
        {[55, 110, 165].map((r) => (
          <circle key={r} cx="220" cy="220" r={r} fill="none" stroke="#06B6D4" strokeOpacity="0.22" strokeDasharray="4 4" />
        ))}
        <line x1="20" y1="220" x2="420" y2="220" stroke="#94A3B8" strokeOpacity="0.16" />
        <line x1="220" y1="20" x2="220" y2="420" stroke="#94A3B8" strokeOpacity="0.16" />

        {UWB_GROUND_ANCHORS.map((a, idx) => (
          <rect
            key={idx}
            x={mapCoord(a[0]) - 4}
            y={mapCoord(a[2]) - 4}
            width="8"
            height="8"
            fill="#06B6D4"
            fillOpacity="0.85"
          />
        ))}

        {jamming.enabled && (
          <g>
            <circle
              cx={mapCoord(jamming.center.x)}
              cy={mapCoord(jamming.center.z)}
              r={jamming.radius_m * 2.15}
              fill="#EF4444"
              fillOpacity="0.16"
              stroke="#EF4444"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
          </g>
        )}

        {showUwbLinks &&
          uwbLinks.slice(0, 180).map((lk, idx) => {
            const s = droneMap.get(lk.source_id);
            const d = droneMap.get(lk.target_id);
            if (!s || !d) return null;
            return (
              <line
                key={idx}
                x1={mapCoord(s.position.x)}
                y1={mapCoord(s.position.z)}
                x2={mapCoord(d.position.x)}
                y2={mapCoord(d.position.z)}
                stroke={lk.healthy ? '#06B6D4' : '#EF4444'}
                strokeOpacity={lk.healthy ? 0.28 : 0.18}
                strokeWidth="0.9"
              />
            );
          })}

        {drones.map((d) => {
          const cx = mapCoord(d.position.x);
          const cy = mapCoord(d.position.z);
          const fill =
            d.role === 'QUARANTINED'
              ? '#EF4444'
              : d.nav_mode === 'UWB_SLAM_FALLBACK'
                ? '#06B6D4'
                : '#22C55E';
          return (
            <g key={d.id}>
              {d.role === 'LEADER' && (
                <circle cx={cx} cy={cy} r="7.5" fill="none" stroke="#F59E0B" strokeWidth="1.5" />
              )}
              <circle cx={cx} cy={cy} r="3.8" fill={fill} />
            </g>
          );
        })}
        <text x="220" y="428" textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="monospace">
          {t.scene.webglFallbackNote}
        </text>
      </svg>
    </div>
  );
}

export default function TacticalAirspaceScene({
  drones,
  uwbLinks,
  formation,
  jamming,
  safetyRadiusM,
  uwbRangeM,
  liveMotion,
  showUwbLinks,
  cameraPreset,
  cameraResetSignal = 0,
  onCameraPresetChange,
  t,
}: TacticalAirspaceSceneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Mutable live refs so animation loop updates seamlessly without rebuilding WebGL context
  const liveConfigRef = useRef({
    formation,
    jamming,
    safetyRadiusM,
    uwbRangeM,
    liveMotion,
    showUwbLinks,
    cameraPreset,
  });
  liveConfigRef.current = {
    formation,
    jamming,
    safetyRadiusM,
    uwbRangeM,
    liveMotion,
    showUwbLinks,
    cameraPreset,
  };

  const presetChangedRef = useRef(true);
  useEffect(() => {
    presetChangedRef.current = true;
  }, [cameraPreset, cameraResetSignal]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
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

    setWebglFailed(false);
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(300, container.clientHeight);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x070b10, 1);
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070b10, 0.0021);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 650);
    camera.position.set(104, 86, 118);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 26;
    controls.maxDistance = 260;
    controls.target.set(0, 32, 6);
    controls.update();

    const handleControlsStart = () => {
      presetChangedRef.current = false;
    };
    controls.addEventListener('start', handleControlsStart);

    // Tactical lighting
    const ambient = new THREE.AmbientLight(0xb8d4f0, 0.72);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.15);
    keyLight.position.set(55, 110, 40);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x22c55e, 0.45);
    rimLight.position.set(-70, 45, -60);
    scene.add(rimLight);

    // Tactical Airspace Floor Grid & Radar Rings
    const grid = new THREE.GridHelper(180, 24, 0x164e63, 0x112031);
    grid.position.y = 0;
    scene.add(grid);

    scene.add(createRadarCircle(28, COLOR_CYAN, 0.30));
    scene.add(createRadarCircle(54, COLOR_CYAN, 0.24));
    scene.add(createRadarCircle(80, COLOR_LIME, 0.22));

    // Perimeter UWB Base Anchors (4 beacons + vertical scan lines)
    const anchorGroup = new THREE.Group();
    const anchorConeGeo = new THREE.OctahedronGeometry(1.75, 0);
    const anchorMat = new THREE.MeshBasicMaterial({ color: COLOR_CYAN });
    const pylonGeo = new THREE.CylinderGeometry(0.16, 0.24, 4.0, 8);
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
    for (const [ax, ay, az] of UWB_GROUND_ANCHORS) {
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(ax, ay * 0.5, az);
      anchorGroup.add(pylon);
      const beacon = new THREE.Mesh(anchorConeGeo, anchorMat);
      beacon.position.set(ax, ay + 1.2, az);
      anchorGroup.add(beacon);

      const beamPts = [new THREE.Vector3(ax, ay + 1.2, az), new THREE.Vector3(ax, 58, az)];
      const beamGeo = new THREE.BufferGeometry().setFromPoints(beamPts);
      const beamMat = new THREE.LineBasicMaterial({
        color: COLOR_CYAN,
        transparent: true,
        opacity: 0.14,
      });
      anchorGroup.add(new THREE.Line(beamGeo, beamMat));
    }
    scene.add(anchorGroup);

    // Pulsing Crimson RF Jamming Sphere Group
    const jamGroup = new THREE.Group();
    const jamOuterGeo = new THREE.IcosahedronGeometry(1.0, 2);
    const jamOuterMat = new THREE.MeshBasicMaterial({
      color: COLOR_RED,
      wireframe: true,
      transparent: true,
      opacity: 0.44,
    });
    const jamOuter = new THREE.Mesh(jamOuterGeo, jamOuterMat);
    jamGroup.add(jamOuter);

    const jamInnerGeo = new THREE.SphereGeometry(0.92, 24, 18);
    const jamInnerMat = new THREE.MeshBasicMaterial({
      color: COLOR_RED,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const jamInner = new THREE.Mesh(jamInnerGeo, jamInnerMat);
    jamGroup.add(jamInner);

    const jamPulseRingGeo = new THREE.TorusGeometry(1.04, 0.025, 8, 64);
    const jamPulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      transparent: true,
      opacity: 0.78,
    });
    const jamPulseRing = new THREE.Mesh(jamPulseRingGeo, jamPulseRingMat);
    jamPulseRing.rotation.x = Math.PI / 2;
    jamGroup.add(jamPulseRing);
    scene.add(jamGroup);

    // Ground NFZ footprint ring under jammer
    const jamFloorRing = createRadarCircle(1.0, COLOR_RED, 0.65);
    scene.add(jamFloorRing);

    // Build Quadrotor Meshes
    const droneCount = drones.length;
    const droneMeshes = drones.map((d) => {
      const built = buildQuadrotorMesh(d);
      scene.add(built.group);
      return built;
    });

    // Live kinetic state buffers initialized from deterministic simulation output
    const livePos: Tuple3[] = drones.map((d) => [d.position.x, d.position.y, d.position.z]);
    const liveVel: Tuple3[] = drones.map((d) => [d.velocity.x, d.velocity.y, d.velocity.z]);
    const quarantinedFlags: boolean[] = drones.map((d) => d.role === 'QUARANTINED');
    const leaderIndex = Math.max(
      0,
      drones.findIndex((d) => d.role === 'LEADER')
    );

    // Dynamic Altitude Drop-lines (1 vertical line per UAV)
    const dropPositions = new Float32Array(droneCount * 2 * 3);
    const dropGeo = new THREE.BufferGeometry();
    dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPositions, 3));
    const dropMat = new THREE.LineBasicMaterial({
      color: 0x334155,
      transparent: true,
      opacity: 0.36,
    });
    const dropLines = new THREE.LineSegments(dropGeo, dropMat);
    scene.add(dropLines);

    // Dynamic Glowing UWB Mesh Links
    const maxLinks = 420;
    const linkPositions = new Float32Array(maxLinks * 2 * 3);
    const linkGeo = new THREE.BufferGeometry();
    linkGeo.setAttribute('position', new THREE.BufferAttribute(linkPositions, 3));
    const linkMat = new THREE.LineBasicMaterial({
      color: COLOR_CYAN,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
    });
    const uwbLines = new THREE.LineSegments(linkGeo, linkMat);
    scene.add(uwbLines);

    // Leader Gossip Broadcast Links (Radar Lime)
    const gossipPositions = new Float32Array(droneCount * 2 * 3);
    const gossipGeo = new THREE.BufferGeometry();
    gossipGeo.setAttribute('position', new THREE.BufferAttribute(gossipPositions, 3));
    const gossipMat = new THREE.LineBasicMaterial({
      color: COLOR_LIME,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
    });
    const gossipLines = new THREE.LineSegments(gossipGeo, gossipMat);
    scene.add(gossipLines);

    let simTime = 7.2;
    let simAnimMs = 0;
    let frameId = 0;
    let isRunning = false;
    let isDisposed = false;
    let isDocumentVisible = !document.hidden;
    let isViewportVisible = true;
    let lastTs = performance.now();
    let fpsFrames = 0;
    let fpsLastSample = performance.now();
    let avgFrameMs = 16.7;

    const reducedMotionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReducedMotion = reducedMotionQuery?.matches ?? false;
    const handleReducedMotionChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotion = ev.matches;
    };
    reducedMotionQuery?.addEventListener?.('change', handleReducedMotionChange);

    const shouldRun = () => !isDisposed && isDocumentVisible && isViewportVisible;

    const stopLoop = () => {
      if (frameId) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
      isRunning = false;
      if (fpsPillRef.current && !isDisposed) {
        fpsPillRef.current.textContent = isDocumentVisible ? 'IDLE | OFFSCREEN' : 'PAUSED | HIDDEN';
      }
    };

    const startLoop = () => {
      if (isRunning || !shouldRun()) return;
      isRunning = true;
      lastTs = performance.now();
      fpsLastSample = lastTs;
      fpsFrames = 0;
      frameId = requestAnimationFrame(animate);
    };

    const animate = (now: number) => {
      if (!shouldRun()) {
        stopLoop();
        return;
      }
      frameId = requestAnimationFrame(animate);
      const rawDeltaMs = Math.max(0, now - lastTs);
      const dt = Math.min(rawDeltaMs / 1000, 0.05);
      const rawDt = Math.max(0.001, dt);
      lastTs = now;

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

      const cfg = liveConfigRef.current;
      const motionScale = prefersReducedMotion ? 0.18 : 1.0;
      if (cfg.liveMotion) {
        simAnimMs += dt * 1000 * motionScale;
      }
      const jamC: Tuple3 = [cfg.jamming.center.x, cfg.jamming.center.y, cfg.jamming.center.z];

      // Update Jamming Sphere transform + pulse animation
      jamGroup.visible = cfg.jamming.enabled;
      jamFloorRing.visible = cfg.jamming.enabled;
      if (cfg.jamming.enabled) {
        const pulse = prefersReducedMotion ? 1.0 : 1.0 + 0.035 * Math.sin(simAnimMs * 0.0042);
        jamGroup.position.set(jamC[0], jamC[1], jamC[2]);
        jamGroup.scale.setScalar(cfg.jamming.radius_m * pulse);
        jamOuter.rotation.y = simAnimMs * 0.00045;
        jamOuter.rotation.x = simAnimMs * 0.00022;
        jamPulseRing.scale.setScalar(0.85 + 0.35 * ((simAnimMs * 0.0007) % 1));
        jamPulseRingMat.opacity = 0.85 * (1.0 - ((simAnimMs * 0.0007) % 1));

        jamFloorRing.position.set(jamC[0], 0.22, jamC[2]);
        jamFloorRing.scale.set(cfg.jamming.radius_m, 1, cfg.jamming.radius_m);
      }

      if (cfg.liveMotion) {
        simTime += rawDt * motionScale;
        const stepDt = Math.min(0.12, rawDt * 1.45 * motionScale);
        const rawSlots = generateFormationSlots(cfg.formation, droneCount, simTime);
        const targets = rawSlots.map((slot) =>
          adjustSlotAroundJamming(slot, cfg.jamming.enabled, jamC, cfg.jamming.radius_m)
        );

        const nextVel: Tuple3[] = [];
        for (let i = 0; i < droneCount; i++) {
          const pi = livePos[i];
          const vi = liveVel[i];
          const ti = targets[i];

          const dx = ti[0] - pi[0];
          const dy = ti[1] - pi[1];
          const dz = ti[2] - pi[2];
          const dT = Math.sqrt(dx * dx + dy * dy + dz * dz);
          let vpx = dT > 0.01 ? (dx / dT) * Math.min(14.0, dT * 1.05) : 0;
          let vpy = dT > 0.01 ? (dy / dT) * Math.min(14.0, dT * 1.05) : 0;
          let vpz = dT > 0.01 ? (dz / dT) * Math.min(14.0, dT * 1.05) : 0;

          if (cfg.jamming.enabled) {
            const fx = pi[0] - jamC[0];
            const fy = pi[1] - jamC[1];
            const fz = pi[2] - jamC[2];
            const dJ = Math.sqrt(fx * fx + fy * fy + fz * fz);
            const guardR = cfg.jamming.radius_m * 1.18;
            if (dJ < guardR && dJ > 0.01) {
              const ux = fx / dJ;
              const uy = fy / dJ;
              const uz = fz / dJ;
              const urg = (guardR - dJ) / guardR;
              vpx += ux * (11 * urg + 3.5) - uz * (5.2 * urg + 1.5);
              vpy += uy * (11 * urg + 3.5) + 2.0 * urg;
              vpz += uz * (11 * urg + 3.5) + ux * (5.2 * urg + 1.5);
            }
          }

          if (quarantinedFlags[i]) {
            vpx = Math.sin(simTime * 0.8 + i) * 1.8;
            vpy = (18.0 - pi[1]) * 0.4;
            vpz = Math.cos(simTime * 0.8 + i) * 1.8;
          }

          const orca = computeOrcaVelocity3d(
            i,
            livePos,
            liveVel,
            [vpx, vpy, vpz],
            quarantinedFlags,
            cfg.safetyRadiusM,
            14.5,
            stepDt
          );

          const blend = 1 - Math.exp(-15 * rawDt);
          nextVel.push([
            vi[0] + (orca.velocity[0] - vi[0]) * blend,
            vi[1] + (orca.velocity[1] - vi[1]) * blend,
            vi[2] + (orca.velocity[2] - vi[2]) * blend,
          ]);
        }

        for (let i = 0; i < droneCount; i++) {
          liveVel[i] = nextVel[i];
          livePos[i] = [
            livePos[i][0] + nextVel[i][0] * stepDt,
            Math.max(8.5, livePos[i][1] + nextVel[i][1] * stepDt),
            livePos[i][2] + nextVel[i][2] * stepDt,
          ];
        }
      }

      // Sync drone meshes, spinning rotors, status colors, and drop lines
      let cx = 0;
      let cy = 0;
      let cz = 0;
      for (let i = 0; i < droneCount; i++) {
        const p = livePos[i];
        const v = liveVel[i];
        cx += p[0];
        cy += p[1];
        cz += p[2];

        const dm = droneMeshes[i];
        dm.group.position.set(p[0], p[1], p[2]);
        // Subtle pitch/bank tilt into velocity vector
        dm.group.rotation.z = THREE.MathUtils.clamp(-v[0] * 0.025, -0.32, 0.32);
        dm.group.rotation.x = THREE.MathUtils.clamp(v[2] * 0.025, -0.32, 0.32);

        const rotorStep = cfg.liveMotion ? 24 * dt * motionScale : 0;
        for (let r = 0; r < dm.rotors.length; r++) {
          dm.rotors[r].rotation.z += (r % 2 === 0 ? 1 : -1) * rotorStep;
        }

        // Dynamic live UWB fallback color transition near jamming dome
        if (quarantinedFlags[i]) {
          dm.coreMat.color.setHex(COLOR_RED);
          dm.haloMesh.rotation.z = simAnimMs * 0.002;
        } else if (cfg.jamming.enabled) {
          const dj = Math.hypot(p[0] - jamC[0], p[1] - jamC[1], p[2] - jamC[2]);
          if (dj < cfg.jamming.radius_m * 1.48) {
            dm.coreMat.color.setHex(COLOR_CYAN);
          } else {
            dm.coreMat.color.setHex(COLOR_LIME);
          }
        } else {
          dm.coreMat.color.setHex(COLOR_LIME);
        }

        const base = i * 6;
        dropPositions[base] = p[0];
        dropPositions[base + 1] = p[1];
        dropPositions[base + 2] = p[2];
        dropPositions[base + 3] = p[0];
        dropPositions[base + 4] = 0.05;
        dropPositions[base + 5] = p[2];
      }
      dropGeo.attributes.position.needsUpdate = true;

      // Update UWB Mesh Links dynamically
      uwbLines.visible = cfg.showUwbLinks;
      gossipLines.visible = cfg.showUwbLinks;
      if (cfg.showUwbLinks) {
        let linkIdx = 0;
        const rangeSq = cfg.uwbRangeM * cfg.uwbRangeM;
        for (let i = 0; i < droneCount && linkIdx < maxLinks; i++) {
          if (quarantinedFlags[i]) continue;
          let addedForNode = 0;
          for (let j = i + 1; j < droneCount && linkIdx < maxLinks && addedForNode < 4; j++) {
            if (quarantinedFlags[j]) continue;
            const dx = livePos[i][0] - livePos[j][0];
            const dy = livePos[i][1] - livePos[j][1];
            const dz = livePos[i][2] - livePos[j][2];
            if (dx * dx + dy * dy + dz * dz <= rangeSq) {
              const offset = linkIdx * 6;
              linkPositions[offset] = livePos[i][0];
              linkPositions[offset + 1] = livePos[i][1];
              linkPositions[offset + 2] = livePos[i][2];
              linkPositions[offset + 3] = livePos[j][0];
              linkPositions[offset + 4] = livePos[j][1];
              linkPositions[offset + 5] = livePos[j][2];
              linkIdx += 1;
              addedForNode += 1;
            }
          }
        }
        linkGeo.setDrawRange(0, linkIdx * 2);
        linkGeo.attributes.position.needsUpdate = true;

        // Leader gossip fan-out to nearest healthy followers
        const lp = livePos[leaderIndex] ?? [0, 40, 0];
        let gIdx = 0;
        for (let i = 0; i < droneCount; i++) {
          if (i === leaderIndex || quarantinedFlags[i]) continue;
          const off = gIdx * 6;
          gossipPositions[off] = lp[0];
          gossipPositions[off + 1] = lp[1];
          gossipPositions[off + 2] = lp[2];
          gossipPositions[off + 3] = livePos[i][0];
          gossipPositions[off + 4] = livePos[i][1];
          gossipPositions[off + 5] = livePos[i][2];
          gIdx += 1;
        }
        gossipGeo.setDrawRange(0, gIdx * 2);
        gossipGeo.attributes.position.needsUpdate = true;
      }

      // Smooth Frame-Rate-Independent Camera Preset Positioning
      const invN = 1 / Math.max(1, droneCount);
      const centroid = new THREE.Vector3(cx * invN, cy * invN, cz * invN);
      if (presetChangedRef.current) {
        let desiredPos: THREE.Vector3;
        let desiredTarget: THREE.Vector3;
        if (cfg.cameraPreset === 'TOP-DOWN') {
          desiredPos = new THREE.Vector3(0, 152, 6);
          desiredTarget = new THREE.Vector3(0, 26, 0);
        } else if (cfg.cameraPreset === 'CHASE') {
          const lp = livePos[leaderIndex] ?? [0, 42, -30];
          desiredPos = new THREE.Vector3(lp[0] - 28, lp[1] + 18, lp[2] - 42);
          desiredTarget = centroid.clone();
        } else {
          desiredPos = new THREE.Vector3(104, 86, 118);
          desiredTarget = new THREE.Vector3(0, 32, 6);
        }

        const camAlpha = prefersReducedMotion ? 0.65 : 1 - Math.exp(-8.0 * dt);
        camera.position.lerp(desiredPos, camAlpha);
        controls.target.lerp(desiredTarget, camAlpha);
        if (
          camera.position.distanceTo(desiredPos) < 0.8 &&
          controls.target.distanceTo(desiredTarget) < 0.8
        ) {
          presetChangedRef.current = false;
        }
      } else if (cfg.cameraPreset === 'CHASE') {
        controls.target.lerp(centroid, 1 - Math.exp(-3.5 * dt));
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
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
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
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(300, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      isDisposed = true;
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      intersectionObserver?.disconnect();
      reducedMotionQuery?.removeEventListener?.('change', handleReducedMotionChange);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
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
  }, [drones]);

  const presets: CameraPreset[] = ['AIRSPACE', 'CHASE', 'TOP-DOWN'];

  return (
    <div className="viewport-frame">
      {webglFailed ? (
        <SvgRadarFallback
          drones={drones}
          uwbLinks={uwbLinks}
          jamming={jamming}
          showUwbLinks={showUwbLinks}
          t={t}
        />
      ) : (
        <div ref={hostRef} className="viewport-canvas-host" aria-label={t.scene.viewportTag} />
      )}

      <div className="viewport-hud-top">
        <div className="hud-top-left">
          <div className="hud-tag">{t.scene.viewportTag}</div>
          <span
            className="fps-telemetry-pill"
            data-testid="fps-telemetry-pill"
            aria-label={t.shortcuts.fpsLabel}
          >
            <span className="fps-dot" />
            <span ref={fpsPillRef}>60 FPS | 16.7 ms</span>
          </span>
        </div>
        <div className="camera-bar" role="group" aria-label="Camera Presets">
          <span className="cam-prefix">{t.scene.cameraLabel}</span>
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              className={`cam-btn ${cameraPreset === p ? 'active' : ''}`}
              onClick={() => onCameraPresetChange(p)}
            >
              {t.cameras[p]}
            </button>
          ))}
        </div>
      </div>

      <div className="viewport-hud-bottom">
        <div className="hud-legend">
          <span className="legend-item">
            <span className="dot lime" />
            {t.scene.legendHealthy}
          </span>
          <span className="legend-item">
            <span className="dot cyan" />
            {t.scene.legendUwbFallback}
          </span>
          <span className="legend-item">
            <span className="dot amber" />
            {t.scene.legendLeader}
          </span>
          <span className="legend-item">
            <span className="dot red" />
            {t.scene.legendQuarantined}
          </span>
          <span className="legend-item">
            <span className="dot red" style={{ opacity: 0.45 }} />
            {t.scene.legendJammer}
          </span>
        </div>
      </div>
    </div>
  );
}
