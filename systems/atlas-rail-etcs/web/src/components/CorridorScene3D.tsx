import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  BrakingCurveResponse,
  CameraPreset,
  CorridorCapacityResponse,
  CorridorSimulationConfig,
} from '../engine/types';
import type { TranslationDictionary } from '../i18n/translations';

interface CorridorScene3DProps {
  config: CorridorSimulationConfig;
  braking: BrakingCurveResponse;
  capacity: CorridorCapacityResponse;
  isPlaying: boolean;
  onTogglePlay: () => void;
  resetCameraToken: number;
  onResetCamera: () => void;
  t: TranslationDictionary;
}

interface TrainRig {
  group: THREE.Group;
  ribbon: THREE.Mesh;
  eoaBar: THREE.Mesh;
  regenArc: THREE.Mesh;
  trackZ: number;
  direction: 1 | -1;
  x: number;
  isBraking: boolean;
}

interface PulseParticle {
  mesh: THREE.Mesh;
  trackZ: number;
  x: number;
  velocity: number;
}

function buildStreamlinedTrain(isBraking: boolean, direction: 1 | -1): TrainRig {
  const group = new THREE.Group();

  const whiteBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.12,
  });
  const sbbRedMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.35,
    metalness: 0.15,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.15,
    metalness: 0.65,
  });
  const bogieMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.7,
    metalness: 0.35,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.75,
  });

  // Main streamlined fuselage (3 articulated high-speed cars)
  const carLengths = [5.2, 5.4, 5.2];
  const carOffsets = [-5.5, 0, 5.5];

  carOffsets.forEach((offsetX, idx) => {
    const len = carLengths[idx];
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, 1.25, 1.08), whiteBodyMat);
    body.position.set(offsetX, 0.92, 0);
    group.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(len - 0.15, 0.22, 0.92), whiteBodyMat);
    roof.position.set(offsetX, 1.62, 0);
    group.add(roof);

    // SBB Signal Red waist livery stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.17, 1.12), sbbRedMat);
    stripe.position.set(offsetX, 0.64, 0);
    group.add(stripe);

    // Continuous dark passenger window band
    const windows = new THREE.Mesh(new THREE.BoxGeometry(len - 0.35, 0.36, 1.11), glassMat);
    windows.position.set(offsetX, 1.12, 0);
    group.add(windows);

    // Underfloor bogie skirt
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(len - 0.6, 0.28, 0.92), bogieMat);
    skirt.position.set(offsetX, 0.22, 0);
    group.add(skirt);

    // Inter-car bellows coupling
    if (idx < 2) {
      const joint = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.16, 0.96), bogieMat);
      joint.position.set(offsetX + 2.75, 0.9, 0);
      group.add(joint);
    }
  });

  // Aerodynamic tapered bullet noses on front & rear
  const noseGeo = new THREE.ConeGeometry(0.68, 2.5, 4);
  noseGeo.rotateY(Math.PI / 4);
  noseGeo.scale(1.0, 0.92, 0.8);

  const frontNose = new THREE.Mesh(noseGeo, whiteBodyMat);
  frontNose.rotation.z = -Math.PI / 2;
  frontNose.position.set(9.2, 0.85, 0);
  group.add(frontNose);

  const frontStripe = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 0.88), sbbRedMat);
  frontStripe.position.set(8.8, 0.64, 0);
  group.add(frontStripe);

  const frontWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.32, 0.86), glassMat);
  frontWindshield.position.set(8.55, 1.18, 0);
  frontWindshield.rotation.z = -0.35;
  group.add(frontWindshield);

  const rearNose = new THREE.Mesh(noseGeo, whiteBodyMat);
  rearNose.rotation.z = Math.PI / 2;
  rearNose.position.set(-9.2, 0.85, 0);
  group.add(rearNose);

  // LED headlights & red taillights oriented by direction
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  const leadX = direction === 1 ? 10.2 : -10.2;
  const rearX = direction === 1 ? -10.2 : 10.2;

  [-0.25, 0.25].forEach((lz) => {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), headMat);
    hl.position.set(leadX, 0.72, lz);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), tailMat);
    tl.position.set(rearX, 0.72, lz);
    group.add(tl);
  });

  // Roof 25 kV AC Pantograph arm reaching overhead catenary
  const pantoBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.65), metalMat);
  pantoBase.position.set(0, 1.78, 0);
  group.add(pantoBase);

  const pantoLower = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.08), sbbRedMat);
  pantoLower.position.set(-0.22, 2.18, 0);
  pantoLower.rotation.z = -0.45;
  group.add(pantoLower);

  const pantoUpper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.08), sbbRedMat);
  pantoUpper.position.set(0.06, 2.55, 0);
  pantoUpper.rotation.z = 0.45;
  group.add(pantoUpper);

  const pantoHead = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.96), metalMat);
  pantoHead.position.set(0.28, 2.86, 0);
  group.add(pantoHead);

  // Moving-Block Safety Envelope Ribbon projecting ahead of train nose
  const ribbonColor = isBraking ? 0xd97706 : 0x059669;
  const ribbonMat = new THREE.MeshBasicMaterial({
    color: ribbonColor,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 1.38), ribbonMat);
  ribbon.position.set(direction * 18, 0.12, 0);
  group.add(ribbon);

  // Transverse EOA (End of Authority) target marker bar
  const eoaMat = new THREE.MeshBasicMaterial({
    color: isBraking ? 0xdc2626 : 0x059669,
    transparent: true,
    opacity: 0.88,
  });
  const eoaBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.65, 1.65), eoaMat);
  eoaBar.position.set(direction * 26, 0.36, 0);
  group.add(eoaBar);

  // Regenerative Braking Pantograph Energy Halo
  const regenArcMat = new THREE.MeshBasicMaterial({
    color: 0x059669,
    transparent: true,
    opacity: isBraking ? 0.78 : 0.0,
    wireframe: false,
  });
  const regenArc = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.07, 10, 24), regenArcMat);
  regenArc.rotation.x = Math.PI / 2;
  regenArc.position.set(0.25, 2.72, 0);
  group.add(regenArc);

  return {
    group,
    ribbon,
    eoaBar,
    regenArc,
    trackZ: 0,
    direction,
    x: 0,
    isBraking,
  };
}

function SwissCorridorSvgFallback({
  config,
  braking,
  t,
}: {
  config: CorridorSimulationConfig;
  braking: BrakingCurveResponse;
  t: TranslationDictionary;
}) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 20 }}>
      <svg viewBox="0 0 920 340" className="chart-svg" role="img" aria-label={t.scene3d.heading}>
        <rect x="0" y="0" width="920" height="340" fill="#EDF2F7" />
        <polygon points="0,340 160,210 340,260 560,185 780,255 920,200 920,340" fill="#DCE5EE" />
        {/* Viaduct deck and piers */}
        <rect x="20" y="185" width="880" height="24" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="1.5" />
        {[120, 290, 460, 630, 800].map((px) => (
          <rect key={px} x={px - 10} y="209" width="20" height="120" fill="#CBD5E1" stroke="#94A3B8" />
        ))}
        {/* 25 kV catenary wire */}
        <line x1="20" y1="120" x2="900" y2="120" stroke="#1D4ED8" strokeWidth="2" />
        {[110, 270, 430, 590, 750, 870].map((mx) => (
          <g key={mx}>
            <line x1={mx} y1="112" x2={mx} y2="185" stroke="#64748B" strokeWidth="3" />
            <line x1={mx - 8} y1="120" x2={mx + 8} y2="120" stroke="#475569" strokeWidth="2" />
          </g>
        ))}
        {/* Moving-block ribbon */}
        <rect
          x="335"
          y="174"
          width={config.etcsLevel === 'L3' ? 235 : 340}
          height="10"
          rx="2"
          fill={config.etcsLevel === 'L3' ? '#059669' : '#D97706'}
          opacity="0.55"
        />
        {/* Streamlined EMU bullet train */}
        <path d="M120,178 L310,178 L336,168 L314,154 L120,154 Z" fill="#FFFFFF" stroke="#111827" strokeWidth="2" />
        <line x1="124" y1="170" x2="328" y2="170" stroke="#DC2626" strokeWidth="4" />
        <rect x="145" y="159" width="150" height="6" fill="#1E293B" />
        {/* Regen pulse */}
        {config.regenPulseActive && (
          <g>
            <circle cx="220" cy="120" r="8" fill="#059669" opacity="0.8" />
            <circle cx="380" cy="120" r="6" fill="#059669" opacity="0.6" />
            <circle cx="520" cy="120" r="5" fill="#1D4ED8" opacity="0.6" />
          </g>
        )}
        <text x="28" y="34" fill="#111827" fontSize="14" fontWeight="700">
          {t.scene3d.fallbackNotice}
        </text>
        <text x="28" y="56" fill="#4B5563" fontSize="12">
          {braking.trainName} | {config.etcsLevel} | {config.cruiseSpeedKmh} km/h | {braking.l3MovingBlockSpacingM} m
        </text>
      </svg>
    </div>
  );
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

export default function CorridorScene3D({
  config,
  braking,
  capacity,
  isPlaying,
  onTogglePlay,
  resetCameraToken,
  onResetCamera,
  t,
}: CorridorScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsRef = useRef<HTMLSpanElement | null>(null);
  const cameraPresetRef = useRef<CameraPreset>('corridor');
  const corridorReturnRef = useRef<boolean>(false);
  const camTransitionRef = useRef<boolean>(false);
  const configRef = useRef(config);
  const brakingRef = useRef(braking);
  const isPlayingRef = useRef(isPlaying);
  const reducedMotionRef = useRef(false);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('corridor');
  const [webglFailed, setWebglFailed] = useState(false);

  isPlayingRef.current = isPlaying;

  useEffect(() => {
    configRef.current = config;
    brakingRef.current = braking;
  }, [config, braking]);

  useEffect(() => {
    cameraPresetRef.current = cameraPreset;
    camTransitionRef.current = true;
  }, [cameraPreset]);

  useEffect(() => {
    if (resetCameraToken > 0) {
      setCameraPreset('corridor');
      cameraPresetRef.current = 'corridor';
      corridorReturnRef.current = true;
      camTransitionRef.current = true;
    }
  }, [resetCameraToken]);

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
    const host = mountRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(host.clientWidth, 320);
    const height = Math.max(host.clientHeight, 300);

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    host.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeaf0f6);
    scene.fog = new THREE.Fog(0xeaf0f6, 95, 220);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 420);
    camera.position.set(20, 15.5, 25);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 7.2, 0);
    controls.minDistance = 8;
    controls.maxDistance = 82;
    controls.maxPolarAngle = Math.PI * 0.48;

    // Swiss Daylight Architectural Lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
    sunLight.position.set(36, 52, 28);
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
    fillLight.position.set(-30, 22, -24);
    scene.add(fillLight);

    // Alpine Valley Terrain + Swiss Grid
    const terrainGeo = new THREE.PlaneGeometry(240, 140, 48, 28);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const valley = Math.abs(vz) < 10 ? 0 : Math.pow((Math.abs(vz) - 10) / 18, 1.35) * 4.5;
      const ridge = Math.sin(vx * 0.055) * 1.8 + Math.cos(vz * 0.08 + vx * 0.02) * 1.4;
      posAttr.setY(i, valley + (Math.abs(vz) > 12 ? ridge : -0.8));
    }
    terrainGeo.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xdce5ee,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    scene.add(terrain);

    const gridHelper = new THREE.GridHelper(200, 40, 0xbfc6d0, 0xd8dce2);
    gridHelper.position.y = -0.35;
    scene.add(gridHelper);

    // Reinforced Concrete Twin-Track Box-Girder Viaduct
    const viaductLen = 176;
    const deckY = 6.5;
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75, metalness: 0.05 });
    const concreteDarkMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82, metalness: 0.05 });
    const ballastMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.92 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.3, metalness: 0.8 });
    const gantryMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.65 });
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x1d4ed8 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(viaductLen, 0.9, 8.6), concreteMat);
    deck.position.set(0, deckY - 0.45, 0);
    scene.add(deck);

    const boxGirder = new THREE.Mesh(new THREE.BoxGeometry(viaductLen, 1.35, 5.2), concreteDarkMat);
    boxGirder.position.set(0, deckY - 1.5, 0);
    scene.add(boxGirder);

    // Side acoustic parapets + SBB red kilometer marker rail
    [-4.15, 4.15].forEach((pz) => {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(viaductLen, 0.82, 0.3), concreteMat);
      parapet.position.set(0, deckY + 0.36, pz);
      scene.add(parapet);
    });

    // Tapered Concrete Piers
    for (let px = -72; px <= 72; px += 24) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.6, 4.2), concreteDarkMat);
      pier.position.set(px, deckY - 5.2, 0);
      scene.add(pier);

      const pierCap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 5.8), concreteMat);
      pierCap.position.set(px, deckY - 2.15, 0);
      scene.add(pierCap);
    }

    // Twin Slab Tracks + 4 Steel Rails + Concrete Sleepers
    const trackZPositions = [-1.7, 1.7];
    trackZPositions.forEach((tz) => {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(viaductLen, 0.14, 2.3), ballastMat);
      slab.position.set(0, deckY + 0.05, tz);
      scene.add(slab);

      [-0.55, 0.55].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(viaductLen, 0.1, 0.08), railMat);
        rail.position.set(0, deckY + 0.16, tz + rz);
        scene.add(rail);
      });
    });

    // Overhead 25 kV AC Catenary Gantry Portals + Contact Wires
    const fixedBlockMarkers: THREE.Mesh[] = [];
    for (let gx = -76; gx <= 76; gx += 19) {
      const leftMast = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.2, 0.24), gantryMat);
      leftMast.position.set(gx, deckY + 2.6, -4.1);
      scene.add(leftMast);

      const rightMast = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.2, 0.24), gantryMat);
      rightMast.position.set(gx, deckY + 2.6, 4.1);
      scene.add(rightMast);

      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 8.5), gantryMat);
      crossBeam.position.set(gx, deckY + 4.8, 0);
      scene.add(crossBeam);

      // Wayside Fixed-Block L2 Signal Aspect Beacon on gantry
      const signalMat = new THREE.MeshBasicMaterial({ color: gx % 38 === 0 ? 0xdc2626 : 0xd97706 });
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.65, 0.32), signalMat);
      beacon.position.set(gx, deckY + 3.4, -3.55);
      scene.add(beacon);
      fixedBlockMarkers.push(beacon);
    }

    // Continuous 25 kV Catenary Contact & Messenger Wires
    trackZPositions.forEach((tz) => {
      const contactWire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, viaductLen, 6), wireMat);
      contactWire.rotation.z = Math.PI / 2;
      contactWire.position.set(0, deckY + 3.05, tz);
      scene.add(contactWire);

      const messengerWire = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, viaductLen, 6), gantryMat);
      messengerWire.rotation.z = Math.PI / 2;
      messengerWire.position.set(0, deckY + 4.0, tz);
      scene.add(messengerWire);
    });

    // Build 4 High-Speed EMU Bullet Trains (2 Eastbound on -1.7, 2 Westbound on +1.7)
    // Spaced heroically so both emerald cruising and amber regenerative-braking envelopes frame the center viaduct
    const trainConfigs: Array<{ trackZ: number; dir: 1 | -1; x: number; braking: boolean }> = [
      { trackZ: -1.7, dir: 1, x: -38, braking: false },
      { trackZ: -1.7, dir: 1, x: 6, braking: true },
      { trackZ: 1.7, dir: -1, x: 42, braking: false },
      { trackZ: 1.7, dir: -1, x: -10, braking: true },
    ];

    const trains: TrainRig[] = trainConfigs.map((cfg) => {
      const rig = buildStreamlinedTrain(cfg.braking, cfg.dir);
      rig.trackZ = cfg.trackZ;
      rig.x = cfg.x;
      rig.group.position.set(cfg.x, deckY + 0.18, cfg.trackZ);
      scene.add(rig.group);
      return rig;
    });

    // 25 kV Catenary Regenerative Energy Pulses
    const pulseParticles: PulseParticle[] = [];
    const pulseGeo = new THREE.SphereGeometry(0.32, 12, 12);
    for (let i = 0; i < 16; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x059669 : 0x1d4ed8,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(pulseGeo, pMat);
      const tz = i < 8 ? -1.7 : 1.7;
      const startX = -70 + (i % 8) * 20;
      mesh.position.set(startX, deckY + 3.08, tz);
      scene.add(mesh);
      pulseParticles.push({
        mesh,
        trackZ: tz,
        x: startX,
        velocity: i < 8 ? -28 : 28,
      });
    }

    controls.addEventListener('start', () => {
      corridorReturnRef.current = false;
      camTransitionRef.current = false;
    });

    const desiredPos = new THREE.Vector3(20, 15.5, 25);
    const desiredLook = new THREE.Vector3(0, deckY + 0.8, 0);
    const homePos = new THREE.Vector3(20, 15.5, 25);
    const homeLook = new THREE.Vector3(0, deckY + 0.8, 0);
    const topDownPos = new THREE.Vector3(0, 44, 15);
    const topDownLook = new THREE.Vector3(0, deckY, 0);

    let animId = 0;
    let isRunning = false;
    let isTabHidden = document.hidden;
    let isInView = true;
    let lastFrameMs = performance.now();
    let simTime = 0;
    let fpsSampleStart = lastFrameMs;
    let fpsFrameCount = 0;

    const updateTelemetryBadge = (text: string) => {
      if (fpsRef.current) {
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
      const simDt = isPlayingRef.current ? dt * motionScale : 0;
      simTime += simDt;
      const elapsed = simTime;
      const curCfg = configRef.current;
      const curBraking = brakingRef.current;

      const worldSpeed = (curCfg.cruiseSpeedKmh / 300.0) * 16.0;
      const isL3 = curCfg.etcsLevel === 'L3';
      const spacingScale = isL3
        ? Math.max(10, Math.min(28, curBraking.l3MovingBlockSpacingM / 250.0))
        : Math.max(18, Math.min(40, curBraking.l2FixedBlockSpacingM / 250.0));

      // Toggle visibility of fixed-block wayside signals
      fixedBlockMarkers.forEach((marker, idx) => {
        marker.visible = !isL3;
        if (!isL3) {
          const mat = marker.material as THREE.MeshBasicMaterial;
          const phase = Math.floor(elapsed + idx) % 3;
          mat.color.setHex(phase === 0 ? 0xdc2626 : phase === 1 ? 0xd97706 : 0x059669);
        }
      });

      // Animate EMU trains and their Moving-Block ribbons
      trains.forEach((rig, idx) => {
        const speedFactor = rig.isBraking && curCfg.regenPulseActive ? 0.78 : 1.0;
        rig.x += rig.direction * worldSpeed * speedFactor * simDt;
        if (rig.direction === 1 && rig.x > 74) rig.x = -74;
        if (rig.direction === -1 && rig.x < -74) rig.x = 74;
        rig.group.position.x = rig.x;

        const ribbonLen = spacingScale * (rig.isBraking ? 0.85 : 1.05);
        rig.ribbon.scale.x = ribbonLen;
        rig.ribbon.position.x = rig.direction * (10.5 + ribbonLen / 2);
        rig.eoaBar.position.x = rig.direction * (10.5 + ribbonLen);

        const rMat = rig.ribbon.material as THREE.MeshBasicMaterial;
        if (isL3) {
          rMat.color.setHex(rig.isBraking ? 0xd97706 : 0x059669);
          rMat.opacity = 0.28 + 0.1 * Math.sin(elapsed * 4.0 + idx);
        } else {
          rMat.color.setHex(0x1d4ed8);
          rMat.opacity = 0.22;
        }

        const arcMat = rig.regenArc.material as THREE.MeshBasicMaterial;
        const showRegen = rig.isBraking && curCfg.regenPulseActive;
        arcMat.opacity = showRegen ? 0.45 + 0.4 * Math.abs(Math.sin(elapsed * 6.0 + idx)) : 0.0;
        const pulseScale = reducedMotionRef.current ? 1.0 : 1.0 + 0.35 * Math.sin(elapsed * 6.0 + idx);
        rig.regenArc.scale.set(pulseScale, pulseScale, 1.0);
      });

      // Animate 25 kV catenary regenerative energy packets
      pulseParticles.forEach((p, idx) => {
        p.mesh.visible = curCfg.regenPulseActive;
        if (curCfg.regenPulseActive) {
          p.x += p.velocity * simDt;
          if (p.x > 78) p.x = -78;
          if (p.x < -78) p.x = 78;
          p.mesh.position.x = p.x;
          const s = reducedMotionRef.current ? 1.0 : 0.85 + 0.35 * Math.sin(elapsed * 8.0 + idx);
          p.mesh.scale.setScalar(s);
        }
      });

      // Silky frame-rate-independent exponential Camera Preset Transitions
      const preset = cameraPresetRef.current;
      const camAlpha = reducedMotionRef.current ? 1 : 1 - Math.exp(-6.5 * dt);
      if (preset === 'cab') {
        const leadTrain = trains[0];
        desiredPos.set(leadTrain.x - 11.5, deckY + 4.4, leadTrain.trackZ + 0.35);
        desiredLook.set(leadTrain.x + 24, deckY + 1.4, leadTrain.trackZ);
        camera.position.lerp(desiredPos, camAlpha);
        controls.target.lerp(desiredLook, camAlpha);
      } else if (preset === 'topdown' && camTransitionRef.current) {
        camera.position.lerp(topDownPos, camAlpha);
        controls.target.lerp(topDownLook, camAlpha);
        if (
          camera.position.distanceToSquared(topDownPos) < 0.0004 &&
          controls.target.distanceToSquared(topDownLook) < 0.0004
        ) {
          camTransitionRef.current = false;
        }
      } else if (corridorReturnRef.current) {
        camera.position.lerp(homePos, camAlpha);
        controls.target.lerp(homeLook, camAlpha);
        if (
          camera.position.distanceToSquared(homePos) < 0.0004 &&
          controls.target.distanceToSquared(homeLook) < 0.0004
        ) {
          corridorReturnRef.current = false;
          camTransitionRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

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
        { threshold: 0.05 },
      );
      observer.observe(host);
    }

    startLoop();

    const handleResize = () => {
      if (!host) return;
      const w = Math.max(host.clientWidth, 300);
      const h = Math.max(host.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      observer?.disconnect();
      window.removeEventListener('resize', handleResize);
      stopLoop();
      controls.dispose();
      disposeThreeScene(scene);
      renderer.dispose();
      host.replaceChildren();
    };
  }, []);

  const handleCameraSelect = (preset: CameraPreset) => {
    setCameraPreset(preset);
    camTransitionRef.current = true;
    if (preset === 'corridor') {
      corridorReturnRef.current = true;
    }
  };

  return (
    <section className="panel-card" aria-label={t.scene3d.heading}>
      <div className="panel-header">
        <div>
          <h2 className="panel-title">{t.scene3d.heading}</h2>
          <p className="panel-subtitle">{t.scene3d.subtitle}</p>
        </div>
        <div className="camera-bar" role="group" aria-label="3D Camera presets">
          <div className="stage-telemetry-pill" aria-label="WebGL Frame Telemetry">
            <span className={`telemetry-dot ${isPlaying ? 'live' : 'paused'}`} />
            <span ref={fpsRef} className="tabular">
              {isPlaying ? '60 FPS · 16.7ms · LIVE' : '0 FPS · PAUSED'}
            </span>
          </div>
          <button
            type="button"
            className={`cam-btn ${cameraPreset === 'corridor' ? 'active' : ''}`}
            onClick={() => handleCameraSelect('corridor')}
          >
            {t.scene3d.camCorridor}
          </button>
          <button
            type="button"
            className={`cam-btn ${cameraPreset === 'cab' ? 'active' : ''}`}
            onClick={() => handleCameraSelect('cab')}
          >
            {t.scene3d.camCab}
          </button>
          <button
            type="button"
            className={`cam-btn ${cameraPreset === 'topdown' ? 'active' : ''}`}
            onClick={() => handleCameraSelect('topdown')}
          >
            {t.scene3d.camTopdown}
          </button>
          <button
            type="button"
            className="cam-btn"
            onClick={onTogglePlay}
            aria-pressed={!isPlaying}
          >
            {isPlaying ? t.scene3d.btnPause : t.scene3d.btnPlay}
          </button>
          <button
            type="button"
            className="cam-btn"
            onClick={onResetCamera}
          >
            {t.scene3d.btnResetCam}
          </button>
        </div>
      </div>

      <div className="viewport-stage">
        {webglFailed ? (
          <SwissCorridorSvgFallback config={config} braking={braking} t={t} />
        ) : (
          <div ref={mountRef} className="viewport-canvas-host" />
        )}
        <div className="viewport-overlay-hud">
          <div className="hud-row tabular">
            <span>
              <span className="hud-tag">EMU:</span>
              {braking.trainName}
            </span>
            <span>
              <span className="hud-tag">ETCS:</span>
              {config.etcsLevel === 'L3' ? 'L3 MOVING-BLOCK' : 'L2 FIXED-BLOCK'}
            </span>
            <span>
              <span className="hud-tag">V:</span>
              {config.cruiseSpeedKmh.toFixed(0)} km/h
            </span>
            <span>
              <span className="hud-tag">25 kV:</span>
              {capacity.regenerativeBraking.catenaryVoltageKv.toFixed(2)} kV
            </span>
          </div>
        </div>
      </div>

      <div className="legend-strip">
        <span className="legend-item">
          <span className="swatch" style={{ backgroundColor: '#059669' }} />
          {t.scene3d.legendMovingBlock}
        </span>
        <span className="legend-item">
          <span className="swatch" style={{ backgroundColor: '#D97706' }} />
          {t.scene3d.legendBrakingEnvelope}
        </span>
        <span className="legend-item">
          <span className="swatch" style={{ backgroundColor: '#1D4ED8' }} />
          {t.scene3d.legendRegenPulse}
        </span>
        <span className="legend-item">
          <span className="swatch" style={{ backgroundColor: '#DC2626' }} />
          {t.scene3d.legendFixedBlock}
        </span>
      </div>

      <div className="metrics-grid-4">
        <div className="metric-tile">
          <div className="metric-tile-label">{t.scene3d.activeTrains}</div>
          <div className="metric-tile-val tabular">4 EMU / 2 Tracks</div>
        </div>
        <div className="metric-tile">
          <div className="metric-tile-label">{t.scene3d.spacingLabel}</div>
          <div className="metric-tile-val tabular" style={{ color: '#059669' }}>
            {(config.etcsLevel === 'L3'
              ? braking.l3MovingBlockSpacingM
              : braking.l2FixedBlockSpacingM
            ).toLocaleString('en-US', { maximumFractionDigits: 0 })}{' '}
            m
          </div>
        </div>
        <div className="metric-tile">
          <div className="metric-tile-label">{t.scene3d.davisDragLabel}</div>
          <div className="metric-tile-val tabular">
            {braking.davisResistance.totalResistanceKn.toFixed(1)} kN
          </div>
        </div>
        <div className="metric-tile">
          <div className="metric-tile-label">{t.scene3d.tractionPowerLabel}</div>
          <div className="metric-tile-val tabular" style={{ color: '#1D4ED8' }}>
            {braking.davisResistance.tractionPowerMw.toFixed(2)} MW
          </div>
        </div>
      </div>
    </section>
  );
}
