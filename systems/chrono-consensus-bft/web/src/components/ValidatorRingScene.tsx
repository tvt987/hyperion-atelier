import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  CameraPreset,
  RoundExecutionResult,
  ValidatorState
} from '../engine/types';
import type { Translations } from '../i18n/translations';

interface ValidatorRingSceneProps {
  t: Translations;
  round: RoundExecutionResult;
  selectedValidatorId: string;
  onSelectValidator: (id: string) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  cameraResetSignal?: number;
}

interface BeamTracker {
  curve: THREE.QuadraticBezierCurve3;
  orbs: Array<{ mesh: THREE.Mesh; offset: number; speed: number }>;
}

interface LightningTracker {
  line: THREE.Line;
  start: THREE.Vector3;
  end: THREE.Vector3;
  phaseOffset: number;
}

function getStatusColorHex(status: ValidatorState['status']): number {
  switch (status) {
    case 'LEADER':
      return 0xf59e0b;
    case 'HONEST':
      return 0x10b981;
    case 'SILENT':
      return 0x6366f1;
    case 'BYZANTINE':
    case 'TOMBSTONED':
      return 0xef4444;
  }
}

function getStatusBadgeClass(status: ValidatorState['status']): string {
  switch (status) {
    case 'LEADER':
      return 'badge badge-gold';
    case 'HONEST':
      return 'badge badge-emerald';
    case 'SILENT':
      return 'badge badge-indigo';
    case 'BYZANTINE':
    case 'TOMBSTONED':
      return 'badge badge-crimson';
  }
}

function updateLightningGeometry(
  geometry: THREE.BufferGeometry,
  start: THREE.Vector3,
  end: THREE.Vector3,
  time: number,
  seed: number
): void {
  const segments = 10;
  const positions = new Float32Array((segments + 1) * 3);
  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    const x = THREE.MathUtils.lerp(start.x, end.x, frac);
    const y = THREE.MathUtils.lerp(start.y, end.y, frac) + Math.sin(frac * Math.PI) * 1.1;
    const z = THREE.MathUtils.lerp(start.z, end.z, frac);
    const amp = i === 0 || i === segments ? 0 : 0.34;
    const jx = Math.sin(time * 18 + i * 2.9 + seed) * amp;
    const jy = Math.cos(time * 22 + i * 3.7 + seed) * amp * 0.7;
    const jz = Math.sin(time * 16 + i * 4.1 + seed) * amp;

    positions[i * 3] = x + jx;
    positions[i * 3 + 1] = y + jy;
    positions[i * 3 + 2] = z + jz;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.attributes.position.needsUpdate = true;
}

function SvgValidatorRingFallback({
  round,
  selectedValidatorId,
  onSelectValidator
}: {
  round: RoundExecutionResult;
  selectedValidatorId: string;
  onSelectValidator: (id: string) => void;
}) {
  const cx = 360;
  const cy = 220;
  const rx = 240;
  const ry = 138;
  const n = round.validators.length;
  const leader = round.validators.find((v) => v.isLeader) ?? round.validators[0];
  const leaderAngle = (leader.index / n) * Math.PI * 2 - Math.PI / 2;
  const leaderX = cx + Math.cos(leaderAngle) * rx;
  const leaderY = cy + Math.sin(leaderAngle) * ry;

  return (
    <svg
      viewBox="0 0 720 440"
      className="svg-chart"
      style={{ width: '100%', height: '100%' }}
      role="img"
      aria-label="Architectural 3D-projected validator quorum ring"
    >
      <defs>
        <radialGradient id="bftCrystalGlow" cx="50%" cy="50%" r="50%">
          <stop
            offset="0%"
            stopColor={round.metrics.committed ? '#F59E0B' : '#EF4444'}
            stopOpacity="0.45"
          />
          <stop offset="100%" stopColor="#0B0F17" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx={cx} cy={cy} rx={rx + 28} ry={ry + 18} fill="none" stroke="rgba(148,163,184,0.14)" />
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        fill="none"
        stroke="rgba(16,185,129,0.28)"
        strokeDasharray="6 6"
      />
      <ellipse cx={cx} cy={cy} rx={96} ry={58} fill="url(#bftCrystalGlow)" />

      {/* Vote beams from honest voters to leader */}
      {round.validators.map((v) => {
        const angle = (v.index / n) * Math.PI * 2 - Math.PI / 2;
        const vx = cx + Math.cos(angle) * rx;
        const vy = cy + Math.sin(angle) * ry;

        if (v.status === 'HONEST' && round.metrics.committed) {
          return (
            <path
              key={`beam-${v.validatorId}`}
              d={`M ${vx} ${vy - 18} Q ${(vx + leaderX) / 2} ${(vy + leaderY) / 2 - 48} ${leaderX} ${leaderY - 24}`}
              fill="none"
              stroke="rgba(99, 102, 241, 0.55)"
              strokeWidth="1.6"
            />
          );
        }

        if (v.isQuarantined) {
          return (
            <path
              key={`slash-${v.validatorId}`}
              d={`M ${vx} ${vy - 16} L ${(vx + cx) / 2 + 12} ${(vy + cy) / 2 - 22} L ${(vx + cx) / 2 - 10} ${(vy + cy) / 2 + 8} L ${cx} ${cy - 12}`}
              fill="none"
              stroke="#EF4444"
              strokeWidth="2.1"
              strokeDasharray="5 3"
            />
          );
        }

        return null;
      })}

      {/* Leader to Central Crystal Commit Beam */}
      {round.metrics.committed && (
        <path
          d={`M ${leaderX} ${leaderY - 24} Q ${(leaderX + cx) / 2} ${(leaderY + cy) / 2 - 54} ${cx} ${cy - 18}`}
          fill="none"
          stroke="#F59E0B"
          strokeWidth="3.2"
        />
      )}

      {/* Central Commit Quorum Crystal */}
      <g transform={`translate(${cx}, ${cy - 16})`}>
        <polygon
          points="0,-38 30,0 0,38 -30,0"
          fill={round.metrics.committed ? 'rgba(245, 158, 11, 0.25)' : 'rgba(239, 68, 68, 0.25)'}
          stroke={round.metrics.committed ? '#F59E0B' : '#EF4444'}
          strokeWidth="2.2"
        />
        <polygon
          points="0,-24 18,0 0,24 -18,0"
          fill={round.metrics.committed ? '#F59E0B' : '#EF4444'}
          opacity="0.88"
        />
        <text
          y="54"
          textAnchor="middle"
          fill="#F1F5F9"
          fontSize="11"
          fontFamily="monospace"
          fontWeight="700"
        >
          {round.metrics.committed ? 'COMMIT QC' : 'QUORUM HALTED'}
        </text>
      </g>

      {/* Validator Monoliths */}
      {round.validators.map((v) => {
        const angle = (v.index / n) * Math.PI * 2 - Math.PI / 2;
        const vx = cx + Math.cos(angle) * rx;
        const vy = cy + Math.sin(angle) * ry;
        const barH = Math.max(16, Math.round(((v.currentStake - 6000) / 5500) * 44));
        const fill =
          v.status === 'LEADER'
            ? '#F59E0B'
            : v.status === 'HONEST'
              ? '#10B981'
              : v.status === 'SILENT'
                ? '#6366F1'
                : '#EF4444';
        const isSel = v.validatorId === selectedValidatorId;

        return (
          <g
            key={v.validatorId}
            transform={`translate(${vx}, ${vy})`}
            style={{ cursor: 'pointer' }}
            onClick={() => onSelectValidator(v.validatorId)}
          >
            {v.isQuarantined && (
              <ellipse
                cx="0"
                cy="2"
                rx="22"
                ry="11"
                fill="none"
                stroke="#EF4444"
                strokeWidth="2"
                strokeDasharray="4 3"
              />
            )}
            <rect
              x="-10"
              y={-barH}
              width="20"
              height={barH}
              rx="3"
              fill="#172030"
              stroke={isSel ? '#F1F5F9' : fill}
              strokeWidth={isSel ? '2.2' : '1.4'}
            />
            <rect x="-3" y={-barH + 3} width="6" height={Math.max(8, barH - 6)} rx="1" fill={fill} />
            <text
              y="16"
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize="9.5"
              fontFamily="monospace"
              fontWeight="600"
            >
              {v.validatorId}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function ValidatorRingScene({
  t,
  round,
  selectedValidatorId,
  onSelectValidator,
  isPlaying,
  onTogglePlay,
  cameraResetSignal = 0
}: ValidatorRingSceneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('RING');
  const [autoOrbit, setAutoOrbit] = useState<boolean>(true);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const cameraPresetRef = useRef<CameraPreset>(cameraPreset);
  const autoOrbitRef = useRef<boolean>(autoOrbit);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const cameraLerpActiveRef = useRef<boolean>(true);
  const onSelectRef = useRef(onSelectValidator);

  useEffect(() => {
    cameraPresetRef.current = cameraPreset;
    cameraLerpActiveRef.current = true;
  }, [cameraPreset]);

  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    if (cameraResetSignal > 0) {
      setCameraPreset('RING');
      cameraPresetRef.current = 'RING';
      cameraLerpActiveRef.current = true;
    }
  }, [cameraResetSignal]);

  useEffect(() => {
    onSelectRef.current = onSelectValidator;
  }, [onSelectValidator]);

  const selectedValidator = useMemo(
    () =>
      round.validators.find((v) => v.validatorId === selectedValidatorId) ??
      round.validators.find((v) => v.isLeader) ??
      round.validators[0],
    [round.validators, selectedValidatorId]
  );

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    setWebglUnavailable(false);
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(300, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0b0f17, 0.022);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(0, 10.6, 17.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxDistance = 28;
    controls.minDistance = 5.5;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.target.set(0, 1.35, 0);

    // Pause automatic camera transition if user drags manually
    let userDragging = false;
    const onControlStart = () => {
      userDragging = true;
      cameraLerpActiveRef.current = false;
      setAutoOrbit(false);
    };
    const onControlEnd = () => {
      userDragging = false;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);

    // Institutional Cryptographic Lighting
    scene.add(new THREE.HemisphereLight(0x94a3b8, 0x0b0f17, 0.95));
    const keyLight = new THREE.DirectionalLight(0xe2e8f0, 1.15);
    keyLight.position.set(8, 16, 10);
    scene.add(keyLight);

    const emeraldRim = new THREE.PointLight(0x10b981, 2.2, 26);
    emeraldRim.position.set(-9, 6, -8);
    scene.add(emeraldRim);

    const crystalColor = round.metrics.committed
      ? 0xf59e0b
      : round.protocolInvariant.safetyProven
        ? 0x6366f1
        : 0xef4444;

    const crystalLight = new THREE.PointLight(crystalColor, 3.6, 20);
    crystalLight.position.set(0, 3.2, 0);
    scene.add(crystalLight);

    // Architectural Obsidian Pedestal & Concentric Quorum Rings
    const floorGroup = new THREE.Group();
    const baseDiscGeo = new THREE.CylinderGeometry(9.6, 10.1, 0.28, 32);
    const baseDiscMat = new THREE.MeshStandardMaterial({
      color: 0x101724,
      roughness: 0.72,
      metalness: 0.35
    });
    const baseDisc = new THREE.Mesh(baseDiscGeo, baseDiscMat);
    baseDisc.position.y = -0.14;
    floorGroup.add(baseDisc);

    const ringSpecs = [
      { radius: 2.8, color: 0xf59e0b, opacity: 0.32 },
      { radius: 6.4, color: 0x10b981, opacity: 0.44 },
      { radius: 8.1, color: 0x6366f1, opacity: 0.25 }
    ];
    for (const rs of ringSpecs) {
      const rGeo = new THREE.RingGeometry(rs.radius - 0.035, rs.radius + 0.035, 96);
      const rMat = new THREE.MeshBasicMaterial({
        color: rs.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: rs.opacity
      });
      const rMesh = new THREE.Mesh(rGeo, rMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.y = 0.02;
      floorGroup.add(rMesh);
    }

    // Subtle radial azimuth lines
    const spokesMat = new THREE.LineBasicMaterial({
      color: 0x334155,
      transparent: true,
      opacity: 0.35
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const pts = [
        new THREE.Vector3(Math.cos(a) * 2.8, 0.025, Math.sin(a) * 2.8),
        new THREE.Vector3(Math.cos(a) * 8.1, 0.025, Math.sin(a) * 8.1)
      ];
      floorGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), spokesMat));
    }
    scene.add(floorGroup);

    // Central Commit Quorum Crystal
    const centerGroup = new THREE.Group();
    const centerPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.95, 0.48, 8),
      new THREE.MeshStandardMaterial({ color: 0x151e2e, metalness: 0.5, roughness: 0.45 })
    );
    centerPlinth.position.y = 0.24;
    centerGroup.add(centerPlinth);

    const crystalCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.12, 0),
      new THREE.MeshStandardMaterial({
        color: crystalColor,
        emissive: crystalColor,
        emissiveIntensity: 0.72,
        roughness: 0.18,
        metalness: 0.85
      })
    );
    crystalCore.position.y = 2.65;
    centerGroup.add(crystalCore);

    const crystalCage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.72, 1),
      new THREE.MeshBasicMaterial({
        color: 0x6366f1,
        wireframe: true,
        transparent: true,
        opacity: 0.34
      })
    );
    crystalCage.position.y = 2.65;
    centerGroup.add(crystalCage);

    const gyroRingA = new THREE.Mesh(
      new THREE.TorusGeometry(2.08, 0.032, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.55 })
    );
    gyroRingA.position.y = 2.65;
    gyroRingA.rotation.x = Math.PI / 3;
    centerGroup.add(gyroRingA);

    const gyroRingB = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.024, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.38 })
    );
    gyroRingB.position.y = 2.65;
    gyroRingB.rotation.y = Math.PI / 4;
    gyroRingB.rotation.x = -Math.PI / 4;
    centerGroup.add(gyroRingB);

    scene.add(centerGroup);

    // Build Validator Monolith Ring (n = 7..22)
    const ringRadius = 6.4;
    const n = round.validators.length;
    const clickableMeshes: THREE.Object3D[] = [];
    const quarantineHalos: THREE.Mesh[] = [];
    const silentWaves: THREE.Mesh[] = [];
    const leaderCrowns: THREE.Mesh[] = [];
    const validatorTopPositions = new Map<string, THREE.Vector3>();
    let leaderAngle = 0;

    for (const v of round.validators) {
      const angle = (v.index / n) * Math.PI * 2;
      const vx = Math.cos(angle) * ringRadius;
      const vz = Math.sin(angle) * ringRadius;

      if (v.isLeader) {
        leaderAngle = angle;
      }

      const normStake = Math.max(0.25, Math.min(1.0, (v.currentStake - 6000) / 5500));
      const monolithH = 1.25 + normStake * 1.95 + (v.isLeader ? 0.45 : 0);
      const statusHex = getStatusColorHex(v.status);

      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(vx, 0, vz);

      // Base Plinth
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.56, 0.66, 0.24, 6),
        new THREE.MeshStandardMaterial({ color: 0x162032, metalness: 0.45, roughness: 0.55 })
      );
      plinth.position.y = 0.12;
      nodeGroup.add(plinth);

      // Main Obsidian Hexagonal Shaft
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.45, monolithH, 6),
        new THREE.MeshStandardMaterial({
          color: v.isQuarantined ? 0x2a1419 : 0x1a2538,
          emissive: statusHex,
          emissiveIntensity: v.isLeader ? 0.36 : v.isQuarantined ? 0.28 : 0.14,
          metalness: 0.62,
          roughness: 0.32
        })
      );
      shaft.position.y = 0.24 + monolithH / 2;
      shaft.userData = { validatorId: v.validatorId };
      clickableMeshes.push(shaft);
      nodeGroup.add(shaft);

      // Luminous Core Seam & Top Cap
      const coreCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, monolithH + 0.16, 6),
        new THREE.MeshBasicMaterial({
          color: statusHex,
          transparent: true,
          opacity: v.status === 'SILENT' ? 0.55 : 0.92
        })
      );
      coreCrown.position.y = 0.24 + monolithH / 2 + 0.08;
      coreCrown.userData = { validatorId: v.validatorId };
      clickableMeshes.push(coreCrown);
      nodeGroup.add(coreCrown);

      // Selection ring
      if (v.validatorId === selectedValidatorId) {
        const selRing = new THREE.Mesh(
          new THREE.RingGeometry(0.74, 0.86, 32),
          new THREE.MeshBasicMaterial({
            color: 0xf1f5f9,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85
          })
        );
        selRing.rotation.x = -Math.PI / 2;
        selRing.position.y = 0.06;
        nodeGroup.add(selRing);
      }

      // Leader Golden Orbital Crown
      if (v.isLeader) {
        const lCrown = new THREE.Mesh(
          new THREE.TorusGeometry(0.68, 0.048, 10, 32),
          new THREE.MeshBasicMaterial({ color: 0xf59e0b })
        );
        lCrown.rotation.x = Math.PI / 2;
        lCrown.position.y = monolithH + 0.62;
        leaderCrowns.push(lCrown);
        nodeGroup.add(lCrown);
      }

      // Silent Leader Expanding Pacemaker Timeout Wave
      if (v.status === 'SILENT') {
        const wave = new THREE.Mesh(
          new THREE.RingGeometry(0.65, 0.78, 32),
          new THREE.MeshBasicMaterial({
            color: 0x6366f1,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.65
          })
        );
        wave.rotation.x = -Math.PI / 2;
        wave.position.y = 0.35;
        silentWaves.push(wave);
        nodeGroup.add(wave);
      }

      // Byzantine / Tombstoned Crimson Quarantine Halo
      if (v.isQuarantined) {
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.95, 0.055, 10, 32),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        halo.position.y = monolithH * 0.72 + 0.32;
        halo.rotation.x = Math.PI / 2;
        quarantineHalos.push(halo);
        nodeGroup.add(halo);

        const outerHalo = new THREE.Mesh(
          new THREE.RingGeometry(1.05, 1.18, 24),
          new THREE.MeshBasicMaterial({
            color: 0xef4444,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.48
          })
        );
        outerHalo.rotation.x = -Math.PI / 2;
        outerHalo.position.y = 0.08;
        nodeGroup.add(outerHalo);
      }

      scene.add(nodeGroup);
      validatorTopPositions.set(v.validatorId, new THREE.Vector3(vx, monolithH + 0.42, vz));
    }

    // Animated Vote Beams + Crimson Slashing Lightning
    const beams: BeamTracker[] = [];
    const lightnings: LightningTracker[] = [];
    const activeLeader = round.validators.find((v) => v.isLeader) ?? round.validators[0];
    const leaderTop = validatorTopPositions.get(activeLeader.validatorId) ?? new THREE.Vector3(ringRadius, 3, 0);
    const crystalCenter = new THREE.Vector3(0, 2.65, 0);

    const orbGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const indigoOrbMat = new THREE.MeshBasicMaterial({ color: 0x818cf8 });
    const goldOrbMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

    for (const v of round.validators) {
      const start = validatorTopPositions.get(v.validatorId);
      if (!start) continue;

      if (v.status === 'HONEST' && round.metrics.committed) {
        const mid = start.clone().lerp(leaderTop, 0.5);
        mid.y += 1.65;
        const curve = new THREE.QuadraticBezierCurve3(start, mid, leaderTop);
        const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.024, 6, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: 0x6366f1,
          transparent: true,
          opacity: 0.46
        });
        scene.add(new THREE.Mesh(tubeGeo, tubeMat));

        const orb = new THREE.Mesh(orbGeo, indigoOrbMat);
        scene.add(orb);
        beams.push({
          curve,
          orbs: [{ mesh: orb, offset: (v.index / n) % 1, speed: 0.42 }]
        });
      }

      if (v.isQuarantined) {
        const boltGeo = new THREE.BufferGeometry();
        updateLightningGeometry(boltGeo, start, crystalCenter, 0, v.index * 1.7);
        const boltMat = new THREE.LineBasicMaterial({ color: 0xef4444 });
        const boltLine = new THREE.Line(boltGeo, boltMat);
        scene.add(boltLine);
        lightnings.push({ line: boltLine, start, end: crystalCenter, phaseOffset: v.index * 1.7 });
      }
    }

    // Thick Commit Gold Aggregation Beam from Active Leader -> Commit Quorum Crystal
    if (round.metrics.committed) {
      const commitMid = leaderTop.clone().lerp(crystalCenter, 0.5);
      commitMid.y += 1.5;
      const commitCurve = new THREE.QuadraticBezierCurve3(leaderTop, commitMid, crystalCenter);
      const commitTube = new THREE.Mesh(
        new THREE.TubeGeometry(commitCurve, 28, 0.062, 8, false),
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.85
        })
      );
      scene.add(commitTube);

      const goldOrbs = [0, 0.33, 0.66].map((offset) => {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), goldOrbMat);
        scene.add(mesh);
        return { mesh, offset, speed: 0.62 };
      });
      beams.push({ curve: commitCurve, orbs: goldOrbs });
    }

    // Raycaster for validator selection on click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (ev: PointerEvent) => {
      if (!renderer) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.validatorId as string | undefined;
        if (id) {
          onSelectRef.current(id);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    // ResizeObserver
    const resizeObserver = new ResizeObserver(() => {
      if (!container || !renderer) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(280, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Target camera positions per preset
    const desiredCamPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3(0, 1.35, 0);

    let rafId = 0;
    let isRunning = false;
    let isDisposed = false;
    let isDocumentVisible = !document.hidden;
    let isViewportVisible = true;
    let lastTime = performance.now();
    let tSec = 0;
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
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      isRunning = false;
      if (fpsPillRef.current && !isDisposed) {
        fpsPillRef.current.textContent = isDocumentVisible ? 'IDLE | OFFSCREEN' : 'PAUSED | HIDDEN';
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
        if (fpsPillRef.current) {
          fpsPillRef.current.textContent = `${fps} FPS | ${avgFrameMs.toFixed(1)} ms`;
        }
        fpsFrames = 0;
        fpsLastSample = now;
      }

      const motionScale = prefersReducedMotion ? 0.18 : 1.0;
      if (isPlayingRef.current) {
        tSec += dt * motionScale;
      }

      crystalCore.rotation.y = tSec * 0.65;
      crystalCore.position.y = 2.65 + Math.sin(tSec * 2.1) * 0.16;
      crystalCage.rotation.y = -tSec * 0.35;
      crystalCage.rotation.z = tSec * 0.18;
      gyroRingA.rotation.z = tSec * 0.85;
      gyroRingB.rotation.z = -tSec * 0.6;

      for (const crown of leaderCrowns) {
        crown.rotation.z = tSec * 1.4;
      }
      for (const halo of quarantineHalos) {
        halo.rotation.z = tSec * 2.1;
        halo.position.y = 2.0 + Math.sin(tSec * 3.0) * 0.14;
      }
      for (const wave of silentWaves) {
        const pulse = 1 + ((tSec * 0.9) % 1.4);
        wave.scale.set(pulse, pulse, 1);
      }

      for (const beam of beams) {
        for (const orb of beam.orbs) {
          const u = (tSec * orb.speed + orb.offset) % 1;
          beam.curve.getPointAt(u, orb.mesh.position);
        }
      }

      for (const bolt of lightnings) {
        updateLightningGeometry(bolt.line.geometry, bolt.start, bolt.end, tSec, bolt.phaseOffset);
      }

      if (!userDragging && (cameraLerpActiveRef.current || (autoOrbitRef.current && cameraPresetRef.current === 'RING'))) {
        const preset = cameraPresetRef.current;
        if (preset === 'TOP_DOWN') {
          desiredCamPos.set(0, 18.8, 0.25);
          desiredTarget.set(0, 0, 0);
        } else if (preset === 'LEADER') {
          const camR = 11.4;
          desiredCamPos.set(
            Math.cos(leaderAngle + 0.24) * camR,
            4.8,
            Math.sin(leaderAngle + 0.24) * camR
          );
          desiredTarget.set(Math.cos(leaderAngle) * 2.2, 2.0, Math.sin(leaderAngle) * 2.2);
        } else {
          const orbitAngle = autoOrbitRef.current && !prefersReducedMotion ? 0.35 + tSec * 0.14 : 0.35;
          desiredCamPos.set(Math.sin(orbitAngle) * 17.2, 10.6, Math.cos(orbitAngle) * 17.2);
          desiredTarget.set(0, 1.35, 0);
        }

        const camAlpha = prefersReducedMotion ? 0.65 : 1 - Math.exp(-6.5 * dt);
        camera.position.lerp(desiredCamPos, camAlpha);
        controls.target.lerp(desiredTarget, camAlpha);
        if (
          cameraLerpActiveRef.current &&
          !(autoOrbitRef.current && preset === 'RING') &&
          camera.position.distanceTo(desiredCamPos) < 0.08 &&
          controls.target.distanceTo(desiredTarget) < 0.08
        ) {
          cameraLerpActiveRef.current = false;
        }
      }

      controls.update();
      renderer?.render(scene, camera);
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

    return () => {
      isDisposed = true;
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      intersectionObserver?.disconnect();
      reducedMotionQuery?.removeEventListener?.('change', handleReducedMotionChange);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      renderer?.domElement.removeEventListener('pointerdown', handlePointerDown);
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
      renderer?.dispose();
      container.replaceChildren();
    };
  }, [round, selectedValidatorId]);

  return (
    <div className="viewport-column">
      <section className="stage-card">
        <div className="stage-toolbar">
          <h2 className="panel-title">
            <span className="panel-title-dot gold" />
            {t.stageTitle}
          </h2>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              className="fps-telemetry-pill"
              data-testid="fps-telemetry-pill"
              aria-label={t.fpsLabel}
            >
              <span className="fps-dot" />
              <span ref={fpsPillRef}>60 FPS | 16.7 ms</span>
            </span>

            <div className="camera-group" role="group" aria-label="3D Camera presets">
              <button
                type="button"
                className={`cam-btn ${cameraPreset === 'RING' ? 'active' : ''}`}
                onClick={() => {
                  setCameraPreset('RING');
                  cameraLerpActiveRef.current = true;
                }}
              >
                {t.camRing}
              </button>
              <button
                type="button"
                className={`cam-btn ${cameraPreset === 'LEADER' ? 'active' : ''}`}
                onClick={() => {
                  setCameraPreset('LEADER');
                  cameraLerpActiveRef.current = true;
                }}
              >
                {t.camLeader}
              </button>
              <button
                type="button"
                className={`cam-btn ${cameraPreset === 'TOP_DOWN' ? 'active' : ''}`}
                onClick={() => {
                  setCameraPreset('TOP_DOWN');
                  cameraLerpActiveRef.current = true;
                }}
              >
                {t.camTopDown}
              </button>
            </div>

            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '5px 10px', fontSize: '11px' }}
              onClick={onTogglePlay}
            >
              {isPlaying ? t.simRunning : t.simPaused}
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '5px 10px', fontSize: '11px' }}
              onClick={() => setAutoOrbit((prev) => !prev)}
            >
              {autoOrbit ? t.autoOrbitOn : t.autoOrbitOff}
            </button>
          </div>
        </div>

        <div className="stage-canvas-wrap">
          {webglUnavailable ? (
            <SvgValidatorRingFallback
              round={round}
              selectedValidatorId={selectedValidatorId}
              onSelectValidator={onSelectValidator}
            />
          ) : (
            <div ref={hostRef} className="stage-canvas-host" />
          )}

          <div className="stage-overlay-status">
            <span style={{ color: round.metrics.committed ? 'var(--emerald)' : 'var(--crimson)' }}>
              {round.metrics.committed ? 'FINALITY: COMMITTED' : 'FINALITY: HALTED'}
            </span>
            <span style={{ color: 'var(--text-secondary)' }}>
              LEADER: <strong style={{ color: 'var(--gold)' }}>{round.pacemaker.activeLeaderId}</strong>
            </span>
            <span style={{ color: 'var(--text-secondary)' }}>
              VIEW: <strong style={{ color: 'var(--text-primary)' }}>#{round.pacemaker.effectiveView}</strong>
            </span>
          </div>

          <div className="stage-overlay-legend">
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#F59E0B' }} />
              {t.legendLeader}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#10B981' }} />
              {t.legendHonest}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#6366F1' }} />
              {t.legendVoteBeam}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#EF4444' }} />
              {t.legendSlashed}
            </span>
          </div>
        </div>
      </section>

      {/* 4 Telemetry KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">{t.kpiLatency}</div>
          <div className="kpi-value" style={{ color: 'var(--emerald)' }}>
            {round.metrics.finalityLatencyMs.toFixed(1)} ms
          </div>
          <div className="kpi-sub mono">
            PBFT est: {round.metrics.pbftEstimatedLatencyMs.toFixed(1)} ms
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">{t.kpiVotingPower}</div>
          <div className="kpi-value" style={{ color: 'var(--gold)' }}>
            {round.protocolInvariant.activeValidatorCount}/{round.protocolInvariant.validatorCount}
          </div>
          <div className="kpi-sub mono">
            QC &gt;= {round.protocolInvariant.quorumThreshold} (3f+1)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">{t.kpiComplexity}</div>
          <div className="kpi-value" style={{ color: '#a5b4fc' }}>
            {round.metrics.messageSpeedupRatio}x
          </div>
          <div className="kpi-sub mono">
            {round.metrics.hotStuffMessages} O(n) vs {round.metrics.pbftMessages} O(n^2)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">{t.kpiEpochView}</div>
          <div className="kpi-value">
            H{round.phases[0]?.height ?? 100} / V{round.pacemaker.effectiveView}
          </div>
          <div className="kpi-sub mono">
            {round.metrics.committedBlockHash
              ? round.metrics.committedBlockHash.slice(0, 18) + '...'
              : 'NO_COMMIT'}
          </div>
        </div>
      </div>

      {/* Selected Validator Cryptographic Dossier */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">
              <span className="panel-title-dot indigo" />
              {t.inspectorTitle}
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '11.5px', color: 'var(--text-muted)' }}>
              {t.inspectorHint}
            </p>
          </div>
          <span className={getStatusBadgeClass(selectedValidator.status)}>
            {selectedValidator.status}
          </span>
        </div>

        <div className="validator-chip-grid">
          {round.validators.map((v) => (
            <button
              key={v.validatorId}
              type="button"
              className={`val-chip ${v.validatorId === selectedValidator.validatorId ? 'selected' : ''}`}
              onClick={() => onSelectValidator(v.validatorId)}
            >
              <span className={`status-dot ${v.status}`} />
              {v.validatorId}
            </button>
          ))}
        </div>

        <div className="dossier-grid">
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldValidator}</div>
            <div className="dossier-val">
              {selectedValidator.validatorId} — {selectedValidator.moniker}
            </div>
          </div>
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldStake}</div>
            <div className="dossier-val">
              {selectedValidator.currentStake.toLocaleString('en-US')} /{' '}
              {selectedValidator.initialStake.toLocaleString('en-US')} CHR ({selectedValidator.stakeSharePct}%)
            </div>
          </div>
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldSlashed}</div>
            <div
              className="dossier-val"
              style={{ color: selectedValidator.slashedAmount > 0 ? 'var(--crimson)' : 'var(--emerald)' }}
            >
              {selectedValidator.slashedAmount > 0
                ? `-${selectedValidator.slashedAmount.toLocaleString('en-US')} CHR (${selectedValidator.slashPercent}%)`
                : '0 CHR (0.0%)'}
            </div>
          </div>
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldStatus}</div>
            <div className="dossier-val">
              {selectedValidator.status} (Phase: {selectedValidator.lastPhaseVoted})
            </div>
          </div>
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldBlsKey}</div>
            <div className="dossier-val" title={selectedValidator.blsPublicKey}>
              {selectedValidator.blsPublicKey}
            </div>
          </div>
          <div className="dossier-cell">
            <div className="dossier-key">{t.fieldLastSig}</div>
            <div className="dossier-val" title={selectedValidator.partialSignature || 'NONE'}>
              {selectedValidator.partialSignature || 'NONE (No valid vote cast)'}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
