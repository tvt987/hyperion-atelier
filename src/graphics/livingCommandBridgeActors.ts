import * as THREE from 'three';
import {
  BRIDGE_ACTIVITY_PHASES,
  LIVE_SYSTEM_PROBE_SPECS,
  type BridgeDirectorState,
  type LiveSystemProbeSpec,
} from '../engines/hyperionActivityDirector';

export interface SatelliteHitPayload {
  satelliteId: string;
  labelEn: string;
  labelVi: string;
  metric: string;
  workId: string;
  systemsCount: number;
  colorHex: string;
}

export interface LivingCommandBridgeHandle {
  root: THREE.Group;
  satelliteHitTargets: THREE.Mesh[];
  update: (
    director: BridgeDirectorState,
    elapsedSec: number,
    dt: number,
    isPaper: boolean,
    isReducedMotion: boolean,
    hoveredSatelliteId: string | null
  ) => void;
  dispose: () => void;
}

interface ProbeDroneRig {
  spec: LiveSystemProbeSpec;
  group: THREE.Group;
  chassisMesh: THREE.Mesh;
  coreGemMesh: THREE.Mesh;
  gimbalRing: THREE.Mesh;
  hitSphere: THREE.Mesh;
  auraMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  worldPos: THREE.Vector3;
}

interface TelemetryWingRig {
  side: -1 | 1;
  anchor: THREE.Group;
  lowerStrutPivot: THREE.Group;
  upperStrutPivot: THREE.Group;
  wingPanelGroup: THREE.Group;
  upperLouver: THREE.Mesh;
  lowerLouver: THREE.Mesh;
  calibrationArmBase: THREE.Group;
  calibrationArmFore: THREE.Group;
  emitterTip: THREE.Mesh;
  emitterWorldPos: THREE.Vector3;
  baseYaw: number;
}

function createWingCanvasTexture(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return { canvas, ctx, texture };
}

function paintTelemetryWingCanvas(
  ctx: CanvasRenderingContext2D | null,
  texture: THREE.CanvasTexture,
  side: 'left' | 'right',
  phaseIndex: 0 | 1 | 2 | 3,
  pulseTick: number,
  isPaper: boolean
): void {
  if (!ctx) return;
  const phase = BRIDGE_ACTIVITY_PHASES[phaseIndex];
  const w = 512;
  const h = 288;

  // Deep obsidian-sapphire frosted telemetry glass backing
  ctx.fillStyle = isPaper ? '#0d1522' : '#070c16';
  ctx.fillRect(0, 0, w, h);

  // Subtle translucent architectural frosted scanlines
  ctx.fillStyle = 'rgba(186, 230, 253, 0.032)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 1);
  }

  // Champagne-gold outer precision bezel + luminous phase inner hairline
  ctx.strokeStyle = '#e6c17a';
  ctx.lineWidth = 3;
  ctx.strokeRect(7, 7, w - 14, h - 14);
  ctx.strokeStyle = phase.accentHex;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(13, 13, w - 26, h - 26);

  // Top Header Strip with crisp emerald live beacon
  ctx.fillStyle = 'rgba(230, 193, 122, 0.08)';
  ctx.fillRect(16, 16, w - 32, 34);

  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(30, 33, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 13.5px monospace';
  ctx.fillText('68 LIVE SYSTEMS · 60 FPS · 100% CI GREEN', 44, 38);

  // Phase Headline + Active Tag Badge
  ctx.fillStyle = phase.accentHex;
  ctx.font = 'bold 19px monospace';
  ctx.fillText(phase.consoleHeadline, 24, 78);

  ctx.fillStyle = phase.accentHex;
  ctx.fillRect(w - 166, 58, 142, 22);
  ctx.fillStyle = '#06080e';
  ctx.font = 'bold 10.5px monospace';
  ctx.fillText(phase.consoleTag.slice(0, 20), w - 158, 73);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(phase.consoleMetricA, 24, 100);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(phase.consoleMetricB, 254, 100);

  if (side === 'left') {
    // Left Wing: 68-System Live Constellation Matrix (17 cols x 4 rows = 68 live micro-nodes)
    const cols = 17;
    const rows = 4;
    const cellW = 24;
    const cellH = 16;
    const startX = 24;
    const startY = 116;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const idx = r * cols + c;
        const wave = (idx + pulseTick) % 9 === 0;
        if (phaseIndex === 3) {
          ctx.fillStyle = wave ? '#fde047' : '#22c55e';
        } else if (phaseIndex === 2) {
          ctx.fillStyle = wave ? '#ffffff' : idx % 3 === 0 ? '#fb923c' : '#38bdf8';
        } else if (phaseIndex === 1) {
          ctx.fillStyle = wave ? '#ffffff' : idx % 2 === 0 ? '#38bdf8' : '#818cf8';
        } else {
          ctx.fillStyle = wave ? '#f59e0b' : idx % 5 === 0 ? '#38bdf8' : '#22c55e';
        }
        ctx.globalAlpha = wave ? 1.0 : 0.74;
        ctx.fillRect(startX + c * (cellW + 3), startY + r * (cellH + 4), cellW, cellH);
      }
    }
    ctx.globalAlpha = 1.0;

    // Live Throughput Spectral Bars
    const barBaseY = 248;
    const barCount = 28;
    const barW = 13;
    for (let i = 0; i < barCount; i += 1) {
      const waveVal = Math.abs(Math.sin(i * 0.45 + pulseTick * 0.85));
      const boost = phaseIndex === 2 ? 0.94 : phaseIndex === 1 ? 0.72 : 0.52;
      const hBar = Math.max(8, Math.round((14 + waveVal * 32) * boost));
      ctx.fillStyle =
        phaseIndex === 2
          ? i % 2 === 0
            ? '#fb923c'
            : '#f59e0b'
          : phaseIndex === 3
          ? '#22c55e'
          : '#38bdf8';
      ctx.fillRect(24 + i * (barW + 3.5), barBaseY - hBar, barW, hBar);
    }
  } else {
    // Right Wing: 6-Probe Fleet Lock Diagnostics & Optical Gyroscope Alignment Telemetry
    const startY = 122;
    const rowH = 21;
    for (let i = 0; i < LIVE_SYSTEM_PROBE_SPECS.length; i += 1) {
      const p = LIVE_SYSTEM_PROBE_SPECS[i];
      const ry = startY + i * rowH;

      ctx.fillStyle = p.colorHex;
      ctx.fillRect(24, ry - 9, 8, 10);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(p.labelEn.toUpperCase().padEnd(16, ' '), 40, ry);

      // Dynamic signal lock progress bar
      const barX = 186;
      const barMaxW = 224;
      const pulse = 0.78 + 0.22 * Math.sin(pulseTick * 0.9 + i * 1.1);
      const fillRatio = phaseIndex === 3 ? 0.98 : Math.min(0.96, 0.62 + pulse * 0.32);

      ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.fillRect(barX, ry - 9, barMaxW, 10);
      ctx.fillStyle = phaseIndex === 3 ? '#22c55e' : p.colorHex;
      ctx.fillRect(barX, ry - 9, Math.round(barMaxW * fillRatio), 10);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 10.5px monospace';
      ctx.fillText(`${String(p.systemsCount).padStart(2, '0')} SYS`, 422, ry);
    }
  }

  // Bottom Telemetry Footer Rail
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 10.5px monospace';
  ctx.fillText('HYPERION NEURAL-CORE · 24-TICK VERNIER · 0 WEBGL LEAKS', 24, 270);

  texture.needsUpdate = true;
}

export function createLivingCommandBridgeActors(
  isSwiftShader: boolean
): LivingCommandBridgeHandle {
  const root = new THREE.Group();
  root.name = 'living-command-bridge';

  const seg = isSwiftShader ? 12 : 20;
  const ringSeg = isSwiftShader ? 36 : 72;
  const ownedGeoms: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeoms.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  // =========================================================================
  // SHARED LUXURY INSTRUMENT MATERIALS
  // Sculpted obsidian carbon, satin champagne-gold brass, brushed titanium,
  // crystalline optical glass & luminous cyan/emerald/gold accents
  // (0 MeshPhysicalMaterial, 0 PointLight!)
  // =========================================================================
  const obsidianCarbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111723,
      roughness: 0.28,
      metalness: 0.86,
    })
  );

  const brushedTitaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2d384f,
      roughness: 0.22,
      metalness: 0.94,
    })
  );

  const champagneGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6c17a,
      emissive: 0x7c5416,
      emissiveIntensity: 0.38,
      roughness: 0.18,
      metalness: 0.94,
    })
  );

  const burnishedBrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a44a,
      emissive: 0x925410,
      emissiveIntensity: 0.48,
      roughness: 0.20,
      metalness: 0.92,
    })
  );

  const crystallineGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb8eeff,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.46,
      roughness: 0.12,
      metalness: 0.22,
      transparent: true,
      opacity: 0.44,
    })
  );

  const frostedWingGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a2c44,
      emissive: 0x0d3654,
      emissiveIntensity: 0.42,
      roughness: 0.24,
      metalness: 0.36,
      transparent: true,
      opacity: 0.62,
    })
  );

  const neuralCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.15,
      roughness: 0.16,
      metalness: 0.52,
      flatShading: true,
    })
  );

  const coreGeodesicWireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      wireframe: true,
      transparent: true,
      opacity: 0.62,
    })
  );

  const fluxHaloEmeraldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  const fluxHaloCyanMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  const emitterColumnMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  const emitterRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  const opticalLensMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.25,
      roughness: 0.14,
      metalness: 0.35,
    })
  );

  // =========================================================================
  // 1. PRIMARY CENTERPIECE HERO ACTOR:
  //    FLOATING HOLOGRAPHIC NEURAL-CORE GYROSCOPE (`HyperionNeuralGyroCore`)
  //    Anchored solidly on the central foreground Command Plinth (0, -1.33, 2.06)
  // =========================================================================
  const gyroCoreRoot = new THREE.Group();
  gyroCoreRoot.name = 'HyperionNeuralGyroCore';
  gyroCoreRoot.position.set(0, -1.33, 1.88);
  root.add(gyroCoreRoot);

  // Stepped Obsidian-Carbon & Champagne-Gold Magnetic Levitation Command Plinth
  const plinthBaseDisc = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.42, 0.50, 0.085, seg + 12)),
    obsidianCarbonMat
  );
  plinthBaseDisc.position.set(0, 0.0425, 0);
  plinthBaseDisc.receiveShadow = true;
  gyroCoreRoot.add(plinthBaseDisc);

  const plinthGoldCollar = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.44, 0.016, 8, ringSeg)),
    champagneGoldMat
  );
  plinthGoldCollar.rotation.x = Math.PI / 2;
  plinthGoldCollar.position.set(0, 0.086, 0);
  gyroCoreRoot.add(plinthGoldCollar);

  const plinthUpperWell = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.28, 0.36, 0.065, seg + 10)),
    brushedTitaniumMat
  );
  plinthUpperWell.position.set(0, 0.115, 0);
  gyroCoreRoot.add(plinthUpperWell);

  const levitationEmitterRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.265, 0.013, 8, ringSeg)),
    fluxHaloCyanMat
  );
  levitationEmitterRing.rotation.x = Math.PI / 2;
  levitationEmitterRing.position.set(0, 0.15, 0);
  gyroCoreRoot.add(levitationEmitterRing);

  // 3 Cantilevered Obsidian & Champagne-Gold Stabilizer Pylons around plinth rim (120 deg)
  const pylonBodyGeom = trackGeom(new THREE.BoxGeometry(0.052, 0.19, 0.064));
  const pylonTipGeom = trackGeom(new THREE.OctahedronGeometry(0.026, 0));
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const pylonGroup = new THREE.Group();
    pylonGroup.rotation.y = a;

    const pylon = new THREE.Mesh(pylonBodyGeom, obsidianCarbonMat);
    pylon.position.set(0, 0.155, 0.365);
    pylon.rotation.x = -0.32;
    pylonGroup.add(pylon);

    const pylonCap = new THREE.Mesh(pylonTipGeom, champagneGoldMat);
    pylonCap.position.set(0, 0.25, 0.33);
    pylonGroup.add(pylonCap);

    gyroCoreRoot.add(pylonGroup);
  }

  // Upward Holographic Telemetry Emitter Column rising from emitter well through the core
  const emitterColumnGroup = new THREE.Group();
  emitterColumnGroup.name = 'HolographicTelemetryEmitterColumn';
  emitterColumnGroup.position.set(0, 0.56, 0);
  gyroCoreRoot.add(emitterColumnGroup);

  const emitterColumnMesh = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.056, 0.185, 0.84, seg + 4, 1, true)),
    emitterColumnMat
  );
  emitterColumnGroup.add(emitterColumnMesh);

  // 3 Rising Holographic Scan Rings pulsing upward along the telemetry column
  const risingScanRings: THREE.Mesh[] = [];
  const scanRingGeom = trackGeom(new THREE.TorusGeometry(0.145, 0.006, 6, ringSeg));
  for (let i = 0; i < 3; i += 1) {
    const sr = new THREE.Mesh(scanRingGeom, emitterRingMat);
    sr.rotation.x = Math.PI / 2;
    sr.position.y = -0.36 + i * 0.28;
    emitterColumnGroup.add(sr);
    risingScanRings.push(sr);
  }

  // Levitating 3-Axis Armillary Gyroscope Assembly
  const gyroFloatGroup = new THREE.Group();
  gyroFloatGroup.position.set(0, 0.59, 0);
  gyroCoreRoot.add(gyroFloatGroup);

  // Axis 1: outerGimbal (brushed titanium & champagne-gold bearing ring + trunnions)
  const outerGimbal = new THREE.Group();
  outerGimbal.name = 'outerGimbal';
  gyroFloatGroup.add(outerGimbal);

  const outerGimbalRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.415, 0.022, 10, ringSeg)),
    champagneGoldMat
  );
  outerGimbal.add(outerGimbalRing);

  const outerBevelRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.442, 0.0085, 8, ringSeg)),
    brushedTitaniumMat
  );
  outerGimbal.add(outerBevelRing);

  const trunnionGeom = trackGeom(new THREE.CylinderGeometry(0.022, 0.022, 0.072, 10));
  for (const side of [-1, 1] as const) {
    const trunnion = new THREE.Mesh(trunnionGeom, burnishedBrassMat);
    trunnion.rotation.z = Math.PI / 2;
    trunnion.position.set(side * 0.375, 0, 0);
    outerGimbal.add(trunnion);
  }

  // Axis 2: midGimbal (nested brushed titanium & satin brass gimbal + 4 cardinal optics)
  const midGimbal = new THREE.Group();
  midGimbal.name = 'midGimbal';
  outerGimbal.add(midGimbal);

  const midGimbalRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.335, 0.017, 10, ringSeg)),
    brushedTitaniumMat
  );
  midGimbalRing.rotation.y = Math.PI / 2;
  midGimbal.add(midGimbalRing);

  const midBrassTrim = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.318, 0.007, 8, ringSeg)),
    champagneGoldMat
  );
  midBrassTrim.rotation.y = Math.PI / 2;
  midGimbal.add(midBrassTrim);

  const cardinalNodeGeom = trackGeom(new THREE.OctahedronGeometry(0.022, 0));
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    const node = new THREE.Mesh(cardinalNodeGeom, opticalLensMat);
    node.position.set(0, Math.cos(a) * 0.335, Math.sin(a) * 0.335);
    midGimbal.add(node);
  }

  // Axis 3: innerVernierRing with 24 InstancedMesh brass index ticks (1 draw call!)
  const innerVernierRing = new THREE.Group();
  innerVernierRing.name = 'innerVernierRing';
  midGimbal.add(innerVernierRing);

  const vernierMainTorus = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.252, 0.013, 8, ringSeg)),
    champagneGoldMat
  );
  innerVernierRing.add(vernierMainTorus);

  const vernierTickCount = 24;
  const vernierTickGeom = trackGeom(new THREE.BoxGeometry(0.009, 0.030, 0.014));
  const vernierTicksInstanced = new THREE.InstancedMesh(
    vernierTickGeom,
    burnishedBrassMat,
    vernierTickCount
  );
  vernierTicksInstanced.name = 'innerVernierTicks24';
  const tickDummy = new THREE.Object3D();
  for (let i = 0; i < vernierTickCount; i += 1) {
    const angle = (i / vernierTickCount) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const r = 0.252;
    tickDummy.position.set(Math.cos(angle) * r, Math.sin(angle) * r, 0);
    tickDummy.rotation.set(0, 0, angle - Math.PI / 2);
    tickDummy.scale.set(isMajor ? 1.45 : 1.0, isMajor ? 1.38 : 0.85, isMajor ? 1.35 : 1.0);
    tickDummy.updateMatrix();
    vernierTicksInstanced.setMatrixAt(i, tickDummy.matrix);
  }
  vernierTicksInstanced.instanceMatrix.needsUpdate = true;
  innerVernierRing.add(vernierTicksInstanced);

  // Faceted Crystalline Hyperion Neural Polyhedron Core + Optical Glass Cage
  const neuralPolyCoreGroup = new THREE.Group();
  neuralPolyCoreGroup.name = 'HyperionNeuralPolyhedronCore';
  gyroFloatGroup.add(neuralPolyCoreGroup);

  const neuralCoreMesh = new THREE.Mesh(
    trackGeom(new THREE.IcosahedronGeometry(0.132, 0)),
    neuralCoreMat
  );
  neuralPolyCoreGroup.add(neuralCoreMesh);

  const neuralGlassShell = new THREE.Mesh(
    trackGeom(new THREE.OctahedronGeometry(0.176, 0)),
    crystallineGlassMat
  );
  neuralPolyCoreGroup.add(neuralGlassShell);

  const neuralGeodesicCage = new THREE.Mesh(
    trackGeom(new THREE.IcosahedronGeometry(0.190, 0)),
    coreGeodesicWireMat
  );
  neuralPolyCoreGroup.add(neuralGeodesicCage);

  // Dual Counter-Rotating Emerald & Cyan Optical Flux Halos
  const fluxHaloEmerald = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.468, 0.0085, 6, ringSeg)),
    fluxHaloEmeraldMat
  );
  fluxHaloEmerald.rotation.set(Math.PI * 0.36, 0.24, 0);
  gyroFloatGroup.add(fluxHaloEmerald);

  const fluxHaloCyan = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.508, 0.0075, 6, ringSeg)),
    fluxHaloCyanMat
  );
  fluxHaloCyan.rotation.set(-Math.PI * 0.34, -0.28, 0.18);
  gyroFloatGroup.add(fluxHaloCyan);

  // =========================================================================
  // 2. ARTICULATED BRIDGE FRAMING:
  //    TWIN ARTICULATED TELEMETRY HUD WINGS & DUAL OPTICAL CALIBRATION ARMS
  //    Flanking the Neural-Core plinth symmetrically on Left & Right
  // =========================================================================
  const hudWingsGroup = new THREE.Group();
  hudWingsGroup.name = 'ArticulatedTelemetryHudWings';
  root.add(hudWingsGroup);

  const wingTexLeft = createWingCanvasTexture();
  const wingTexRight = createWingCanvasTexture();
  paintTelemetryWingCanvas(wingTexLeft.ctx, wingTexLeft.texture, 'left', 0, 0, false);
  paintTelemetryWingCanvas(wingTexRight.ctx, wingTexRight.texture, 'right', 0, 0, false);

  const wingScreenMatLeft = trackMat(new THREE.MeshBasicMaterial({ map: wingTexLeft.texture }));
  const wingScreenMatRight = trackMat(new THREE.MeshBasicMaterial({ map: wingTexRight.texture }));

  const wingBaseGeom = trackGeom(new THREE.CylinderGeometry(0.22, 0.28, 0.068, seg + 6));
  const wingBaseRingGeom = trackGeom(new THREE.TorusGeometry(0.245, 0.012, 8, ringSeg));
  const lowerStrutGeom = trackGeom(new THREE.BoxGeometry(0.068, 0.38, 0.072));
  const servoDrumGeom = trackGeom(new THREE.CylinderGeometry(0.056, 0.056, 0.105, seg));
  const upperStrutRailGeom = trackGeom(new THREE.BoxGeometry(0.036, 0.36, 0.044));
  const wingChassisGeom = trackGeom(new THREE.BoxGeometry(0.96, 0.56, 0.038));
  const wingGoldBezelGeom = trackGeom(new THREE.BoxGeometry(0.99, 0.586, 0.020));
  const wingScreenPlaneGeom = trackGeom(new THREE.PlaneGeometry(0.90, 0.506));
  const wingLouverGeom = trackGeom(new THREE.BoxGeometry(0.76, 0.065, 0.014));
  const calArmSegAGeom = trackGeom(new THREE.CylinderGeometry(0.022, 0.028, 0.32, 10));
  const calArmSegBGeom = trackGeom(new THREE.CylinderGeometry(0.015, 0.020, 0.28, 10));
  const calEmitterTipGeom = trackGeom(new THREE.OctahedronGeometry(0.034, 0));

  const wingRigs: TelemetryWingRig[] = [];

  for (const side of [-1, 1] as const) {
    const anchor = new THREE.Group();
    anchor.name = side === -1 ? 'TelemetryHudWingLeft' : 'TelemetryHudWingRight';
    const baseYaw = side === -1 ? 0.44 : -0.44;
    anchor.position.set(side * 1.74, -1.33, 1.56);
    anchor.rotation.y = baseYaw;
    hudWingsGroup.add(anchor);

    const basePedestal = new THREE.Mesh(wingBaseGeom, obsidianCarbonMat);
    basePedestal.position.set(0, 0.034, 0);
    basePedestal.receiveShadow = true;
    anchor.add(basePedestal);

    const baseRing = new THREE.Mesh(wingBaseRingGeom, champagneGoldMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.set(0, 0.068, 0);
    anchor.add(baseRing);

    // Multi-Jointed Mechanical Servo Struts
    const lowerStrutPivot = new THREE.Group();
    lowerStrutPivot.position.set(0, 0.072, -0.02);
    anchor.add(lowerStrutPivot);

    const lowerStrut = new THREE.Mesh(lowerStrutGeom, brushedTitaniumMat);
    lowerStrut.position.set(0, 0.19, 0);
    lowerStrut.castShadow = true;
    lowerStrutPivot.add(lowerStrut);

    const servoDrum = new THREE.Mesh(servoDrumGeom, champagneGoldMat);
    servoDrum.rotation.z = Math.PI / 2;
    servoDrum.position.set(0, 0.38, 0);
    lowerStrutPivot.add(servoDrum);

    const upperStrutPivot = new THREE.Group();
    upperStrutPivot.position.set(0, 0.38, 0);
    lowerStrutPivot.add(upperStrutPivot);

    for (const railSide of [-1, 1] as const) {
      const rail = new THREE.Mesh(upperStrutRailGeom, brushedTitaniumMat);
      rail.position.set(railSide * 0.058, 0.17, 0);
      upperStrutPivot.add(rail);
    }

    // Frosted-Glass & Champagne-Gold Telemetry Wing Display Panel
    const wingPanelGroup = new THREE.Group();
    wingPanelGroup.position.set(0, 0.40, 0.06);
    upperStrutPivot.add(wingPanelGroup);

    const chassis = new THREE.Mesh(wingChassisGeom, obsidianCarbonMat);
    chassis.castShadow = true;
    wingPanelGroup.add(chassis);

    const goldBezel = new THREE.Mesh(wingGoldBezelGeom, champagneGoldMat);
    goldBezel.position.set(0, 0, -0.008);
    wingPanelGroup.add(goldBezel);

    const screenMesh = new THREE.Mesh(
      wingScreenPlaneGeom,
      side === -1 ? wingScreenMatLeft : wingScreenMatRight
    );
    screenMesh.position.set(0, 0, 0.022);
    wingPanelGroup.add(screenMesh);

    // Articulated Frosted-Glass Wing Louvers (top & bottom aero-fins that fan open on calibration)
    const upperLouver = new THREE.Mesh(wingLouverGeom, frostedWingGlassMat);
    upperLouver.position.set(0, 0.335, 0.015);
    wingPanelGroup.add(upperLouver);

    const lowerLouver = new THREE.Mesh(wingLouverGeom, frostedWingGlassMat);
    lowerLouver.position.set(0, -0.335, 0.015);
    wingPanelGroup.add(lowerLouver);

    // Dual Optical Calibration Arm mounted on inboard shoulder aiming at the Neural-Core
    const calibrationArmBase = new THREE.Group();
    calibrationArmBase.name = side === -1 ? 'OpticalCalibrationArmLeft' : 'OpticalCalibrationArmRight';
    calibrationArmBase.position.set(-side * 0.24, 0.12, 0.08);
    anchor.add(calibrationArmBase);

    const calJointA = new THREE.Mesh(cardinalNodeGeom, champagneGoldMat);
    calibrationArmBase.add(calJointA);

    const armSegA = new THREE.Mesh(calArmSegAGeom, brushedTitaniumMat);
    armSegA.position.set(0, 0.16, 0);
    calibrationArmBase.add(armSegA);

    const calibrationArmFore = new THREE.Group();
    calibrationArmFore.position.set(0, 0.32, 0);
    calibrationArmBase.add(calibrationArmFore);

    const calJointB = new THREE.Mesh(cardinalNodeGeom, burnishedBrassMat);
    calibrationArmFore.add(calJointB);

    const armSegB = new THREE.Mesh(calArmSegBGeom, champagneGoldMat);
    armSegB.position.set(0, 0.14, 0);
    calibrationArmFore.add(armSegB);

    const emitterTip = new THREE.Mesh(calEmitterTipGeom, opticalLensMat);
    emitterTip.position.set(0, 0.295, 0);
    calibrationArmFore.add(emitterTip);

    wingRigs.push({
      side,
      anchor,
      lowerStrutPivot,
      upperStrutPivot,
      wingPanelGroup,
      upperLouver,
      lowerLouver,
      calibrationArmBase,
      calibrationArmFore,
      emitterTip,
      emitterWorldPos: new THREE.Vector3(),
      baseYaw,
    });
  }

  // =========================================================================
  // 3. DYNAMIC ORBITAL ACTORS:
  //    6 ORBITING LIVE-SYSTEM TELEMETRY PROBE DRONES (`LiveSystemProbeFleet`)
  // =========================================================================
  const probeFleetGroup = new THREE.Group();
  probeFleetGroup.name = 'LiveSystemProbeFleet';
  root.add(probeFleetGroup);

  const probeGimbalGeom = trackGeom(
    new THREE.TorusGeometry(0.195, 0.013, 6, isSwiftShader ? 22 : 36)
  );
  const probeVaneGeom = trackGeom(new THREE.BoxGeometry(0.11, 0.014, 0.044));
  const probeGemGeom = trackGeom(new THREE.OctahedronGeometry(0.068, 0));
  const probeHitGeom = trackGeom(new THREE.SphereGeometry(0.255, 10, 8));

  const probeRigs: ProbeDroneRig[] = [];
  const satelliteHitTargets: THREE.Mesh[] = [];

  for (const spec of LIVE_SYSTEM_PROBE_SPECS) {
    const group = new THREE.Group();
    group.name = `probe-${spec.id}`;
    const baseColor = new THREE.Color(spec.colorHex);

    let chassisGeom: THREE.BufferGeometry;
    if (spec.shape === 'octahedron') {
      chassisGeom = trackGeom(new THREE.OctahedronGeometry(0.132, 0));
    } else if (spec.shape === 'dual-prism') {
      chassisGeom = trackGeom(new THREE.BoxGeometry(0.162, 0.162, 0.162));
    } else if (spec.shape === 'delta-gyro') {
      chassisGeom = trackGeom(new THREE.ConeGeometry(0.128, 0.23, 4));
    } else if (spec.shape === 'icosa-vault') {
      chassisGeom = trackGeom(new THREE.IcosahedronGeometry(0.128, 0));
    } else if (spec.shape === 'bipyramid') {
      chassisGeom = trackGeom(new THREE.OctahedronGeometry(0.125, 1));
    } else {
      chassisGeom = trackGeom(new THREE.CylinderGeometry(0.116, 0.116, 0.165, 6));
    }

    // Faceted dark obsidian-carbon outer fuselage
    const chassisMesh = new THREE.Mesh(chassisGeom, obsidianCarbonMat);
    group.add(chassisMesh);

    // Glowing crystalline domain core gem nested in the probe
    const coreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 1.15,
        roughness: 0.18,
        metalness: 0.52,
        flatShading: true,
      })
    );
    const coreGemMesh = new THREE.Mesh(probeGemGeom, coreMat);
    coreGemMesh.position.set(0, 0.118, 0);
    group.add(coreGemMesh);

    // Champagne-gold equatorial stabilizer ring + twin micro-sensor vanes
    const gimbalRing = new THREE.Mesh(probeGimbalGeom, champagneGoldMat);
    gimbalRing.rotation.x = Math.PI * 0.42;
    group.add(gimbalRing);

    for (const vSide of [-1, 1] as const) {
      const vane = new THREE.Mesh(probeVaneGeom, burnishedBrassMat);
      vane.position.set(vSide * 0.19, 0, 0);
      vane.rotation.z = vSide * 0.22;
      gimbalRing.add(vane);
    }

    // Translucent optical aura sphere doubling as clean raycast hitbox
    const auraMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    const hitSphere = new THREE.Mesh(probeHitGeom, auraMat);
    const payload: SatelliteHitPayload = {
      satelliteId: spec.id,
      labelEn: spec.labelEn,
      labelVi: spec.labelVi,
      metric: spec.metric,
      workId: spec.workId,
      systemsCount: spec.systemsCount,
      colorHex: spec.colorHex,
    };
    hitSphere.userData = { satellite: payload };
    group.add(hitSphere);
    satelliteHitTargets.push(hitSphere);

    probeFleetGroup.add(group);
    probeRigs.push({
      spec,
      group,
      chassisMesh,
      coreGemMesh,
      gimbalRing,
      hitSphere,
      auraMat,
      coreMat,
      baseColor,
      worldPos: new THREE.Vector3(),
    });
  }

  // =========================================================================
  // 4. OPTICAL TELEMETRY TETHERS + 24 INSTANCED PHOTONIC DATA SHUTTLES
  // =========================================================================
  // 6 probe->core tethers + 6 hexagonal inter-probe links + 2 optical calibration arm beams
  const totalBeamSegments = LIVE_SYSTEM_PROBE_SPECS.length * 2 + 2;
  const beamPositions = new Float32Array(totalBeamSegments * 2 * 3);
  const beamGeom = trackGeom(new THREE.BufferGeometry());
  const beamPosAttr = new THREE.BufferAttribute(beamPositions, 3);
  beamGeom.setAttribute('position', beamPosAttr);

  const beamMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );
  const telemetryBeams = new THREE.LineSegments(beamGeom, beamMat);
  root.add(telemetryBeams);

  const shuttlesPerProbe = 4;
  const shuttleCount = LIVE_SYSTEM_PROBE_SPECS.length * shuttlesPerProbe;
  const shuttleGeom = trackGeom(new THREE.OctahedronGeometry(0.040, 0));
  const shuttleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
    })
  );
  const shuttleInstanced = new THREE.InstancedMesh(shuttleGeom, shuttleMat, shuttleCount);
  const tmpColor = new THREE.Color();
  const emeraldColor = new THREE.Color('#22c55e');
  const coralColor = new THREE.Color('#fb923c');
  const champagneColor = new THREE.Color('#f59e0b');
  const cyanColor = new THREE.Color('#38bdf8');
  const phaseCoreColors = [champagneColor, cyanColor, coralColor, emeraldColor];

  for (let i = 0; i < shuttleCount; i += 1) {
    const pIdx = Math.floor(i / shuttlesPerProbe);
    tmpColor.set(LIVE_SYSTEM_PROBE_SPECS[pIdx].colorHex);
    shuttleInstanced.setColorAt(i, tmpColor);
  }
  if (shuttleInstanced.instanceColor) shuttleInstanced.instanceColor.needsUpdate = true;
  root.add(shuttleInstanced);

  // =========================================================================
  // 5. SYNCHRONIZED CONVERGENCE SCAN ARCS (Phase 03 Calibration & Phase 04 Lock)
  // =========================================================================
  const convergenceScanGroup = new THREE.Group();
  convergenceScanGroup.name = 'OpticalConvergenceScanArcs';
  convergenceScanGroup.position.set(0, -0.74, 1.88);
  convergenceScanGroup.visible = false;
  root.add(convergenceScanGroup);

  const scanArcMatA = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const scanArcMatB = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  // Twin sweeping convergence scan arcs projecting between Left & Right Calibration Arms over the core
  const scanArcLeft = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(1.18, 0.014, 8, ringSeg, Math.PI * 0.72)),
    scanArcMatA
  );
  scanArcLeft.rotation.set(0.18, 0.0, Math.PI * 0.14);
  convergenceScanGroup.add(scanArcLeft);

  const scanArcRight = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(1.32, 0.011, 8, ringSeg, Math.PI * 0.78)),
    scanArcMatB
  );
  scanArcRight.rotation.set(-0.22, 0.16, Math.PI * 0.11);
  convergenceScanGroup.add(scanArcRight);

  const calibrationFieldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      wireframe: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );
  const calibrationFieldMesh = new THREE.Mesh(
    trackGeom(new THREE.IcosahedronGeometry(0.76, 1)),
    calibrationFieldMat
  );
  convergenceScanGroup.add(calibrationFieldMesh);

  // =========================================================================
  // 6. PHASE 04: 68-SYSTEM EQUILIBRIUM CROWN HALO (Emerald-Gold Zenith Halo)
  // =========================================================================
  const equilibriumCrownGroup = new THREE.Group();
  equilibriumCrownGroup.name = 'EquilibriumCrownHalo';
  equilibriumCrownGroup.position.set(0, 1.50, 0.38);
  equilibriumCrownGroup.visible = false;
  root.add(equilibriumCrownGroup);

  const crownEmeraldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.96,
      roughness: 0.18,
      metalness: 0.80,
      transparent: true,
      opacity: 0.0,
    })
  );

  const crownGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6c17a,
      emissive: 0xb45309,
      emissiveIntensity: 0.84,
      roughness: 0.18,
      metalness: 0.92,
      transparent: true,
      opacity: 0.0,
    })
  );

  const crownOuterRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(1.44, 0.020, 8, ringSeg)),
    crownEmeraldMat
  );
  crownOuterRing.rotation.x = Math.PI / 2;
  equilibriumCrownGroup.add(crownOuterRing);

  const crownInnerRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(1.16, 0.015, 8, ringSeg)),
    crownGoldMat
  );
  crownInnerRing.rotation.x = Math.PI / 2;
  crownInnerRing.position.y = 0.06;
  equilibriumCrownGroup.add(crownInnerRing);

  const crownPipGeom = trackGeom(new THREE.OctahedronGeometry(0.050, 0));
  const crownPipCount = 12;
  for (let i = 0; i < crownPipCount; i += 1) {
    const a = (i / crownPipCount) * Math.PI * 2;
    const pip = new THREE.Mesh(crownPipGeom, i % 2 === 0 ? crownEmeraldMat : crownGoldMat);
    pip.position.set(Math.cos(a) * 1.3, 0.05, Math.sin(a) * 1.3);
    equilibriumCrownGroup.add(pip);
  }

  // Pre-allocated scratch variables for ZERO per-frame allocations!
  const gyroWorldCenter = new THREE.Vector3(0, -0.74, 1.88);
  const shuttleDummy = new THREE.Object3D();
  const tmpPos = new THREE.Vector3();
  const targetCoreColor = new THREE.Color('#f59e0b');

  let orbitPhaseAccum = 0;
  let shuttlePhaseAccum = 0;
  let gyroSpinAccum = 0;
  let lastPaintedPhase = -1;
  let lastPaintedPaper = false;
  let wingPulseTimer = 0;
  let wingPulseTick = 0;
  let lastBeamMode = -1;

  const update = (
    director: BridgeDirectorState,
    elapsedSec: number,
    dt: number,
    isPaper: boolean,
    isReducedMotion: boolean,
    hoveredSatelliteId: string | null
  ) => {
    const phase = BRIDGE_ACTIVITY_PHASES[director.phaseIndex];
    const motionDt = isReducedMotion ? 0 : dt;

    orbitPhaseAccum += motionDt * phase.orbitSpeed;
    shuttlePhaseAccum += motionDt * phase.shuttleSpeed;
    gyroSpinAccum += motionDt * director.gyroSpinBlend;

    // -----------------------------------------------------------------------
    // A. Floating Holographic Neural-Core Gyroscope Kinematics & Spectrum
    // -----------------------------------------------------------------------
    const floatBob = isReducedMotion ? 0 : Math.sin(elapsedSec * 1.9) * 0.022;
    gyroFloatGroup.position.y = 0.59 + floatBob;
    gyroWorldCenter.set(
      gyroCoreRoot.position.x,
      gyroCoreRoot.position.y + gyroFloatGroup.position.y,
      gyroCoreRoot.position.z
    );

    // 3-Axis Nested Mechanical Armillary Gyroscope Spin
    const tiltBias = director.probeSweepBlend * 0.24 - director.calibrationBlend * 0.16;
    outerGimbal.rotation.y = gyroSpinAccum * 0.72;
    outerGimbal.rotation.x = tiltBias + Math.sin(gyroSpinAccum * 0.55) * 0.18;

    midGimbal.rotation.x = gyroSpinAccum * 1.12;
    midGimbal.rotation.z = Math.cos(gyroSpinAccum * 0.78) * 0.22;

    innerVernierRing.rotation.z = -gyroSpinAccum * 1.65;
    innerVernierRing.rotation.y = Math.sin(gyroSpinAccum * 0.92) * 0.28;

    // Faceted Crystalline Polyhedron Core + Glass Shell Counter-Rotation
    neuralCoreMesh.rotation.y = gyroSpinAccum * 1.45;
    neuralCoreMesh.rotation.x = gyroSpinAccum * 0.85;
    neuralGlassShell.rotation.y = -gyroSpinAccum * 1.05;
    neuralGlassShell.rotation.z = gyroSpinAccum * 0.62;
    neuralGeodesicCage.rotation.x = -gyroSpinAccum * 0.82;
    neuralGeodesicCage.rotation.y = gyroSpinAccum * 0.96;

    // Smooth Spectrum Shift Across the 4 Choreography Phases
    targetCoreColor.copy(phaseCoreColors[director.phaseIndex]);
    const colorLerp = isReducedMotion ? 1 : Math.min(1, dt * 4.5);
    neuralCoreMat.color.lerp(targetCoreColor, colorLerp);
    neuralCoreMat.emissive.lerp(targetCoreColor, colorLerp);
    neuralCoreMat.emissiveIntensity =
      1.08 +
      director.calibrationBlend * 0.24 +
      director.equilibriumBlend * 0.22 +
      (isReducedMotion ? 0 : Math.sin(elapsedSec * 3.4) * 0.08);

    emitterColumnMat.color.lerp(targetCoreColor, colorLerp);
    emitterColumnMat.opacity =
      (isPaper ? 0.09 : 0.13) +
      director.calibrationBlend * 0.06 +
      director.equilibriumBlend * 0.06;
    emitterRingMat.color.lerp(targetCoreColor, colorLerp);
    opticalLensMat.color.lerp(targetCoreColor, colorLerp);
    opticalLensMat.emissive.lerp(targetCoreColor, colorLerp);

    // Dual Counter-Rotating Optical Flux Halos
    fluxHaloEmerald.rotation.z = gyroSpinAccum * 1.35;
    fluxHaloEmerald.rotation.y = 0.24 + Math.sin(elapsedSec * 0.8) * 0.18;
    fluxHaloCyan.rotation.z = -gyroSpinAccum * 1.18;
    fluxHaloCyan.rotation.x = -Math.PI * 0.34 + Math.cos(elapsedSec * 0.72) * 0.14;
    const haloScale = 1.0 + director.probeSweepBlend * 0.08 + director.equilibriumBlend * 0.10;
    fluxHaloEmerald.scale.setScalar(haloScale);
    fluxHaloCyan.scale.setScalar(haloScale);

    // Upward Holographic Telemetry Scan Rings
    for (let i = 0; i < risingScanRings.length; i += 1) {
      const sr = risingScanRings[i];
      const u = isReducedMotion ? i / risingScanRings.length : (elapsedSec * 0.42 + i / 3) % 1;
      sr.position.y = -0.38 + u * 0.78;
      const rScale = 1.15 - u * 0.65;
      sr.scale.setScalar(rScale);
    }

    // -----------------------------------------------------------------------
    // B. Articulated Telemetry HUD Wings & Dual Optical Calibration Arms
    // -----------------------------------------------------------------------
    const deploy = director.wingDeployBlend;
    const cal = director.calibrationBlend;
    const eq = director.equilibriumBlend;

    for (let i = 0; i < wingRigs.length; i += 1) {
      const w = wingRigs[i];
      const breathe = isReducedMotion ? 0 : Math.sin(elapsedSec * 1.45 + i * Math.PI) * 0.018;

      // Wings gracefully unfold outward & angle inward toward the Neural-Core on calibration
      w.anchor.rotation.y = w.baseYaw + w.side * (-0.16 * deploy - 0.14 * cal);
      w.lowerStrutPivot.rotation.x = -0.14 + deploy * 0.10;
      w.upperStrutPivot.rotation.x = 0.12 - deploy * 0.14 + breathe;
      w.wingPanelGroup.rotation.x = -0.26 + deploy * 0.14;

      // Frosted-glass aero-louvers fan open smoothly during deep inspection & calibration
      const louverOpen = 0.08 + deploy * 0.24 + cal * 0.28;
      w.upperLouver.rotation.x = -louverOpen;
      w.upperLouver.position.y = 0.325 + deploy * 0.032;
      w.lowerLouver.rotation.x = louverOpen;
      w.lowerLouver.position.y = -0.325 - deploy * 0.032;

      // Dual Optical Calibration Arms smoothly aim toward the floating Neural-Core
      const armSweep = isReducedMotion ? 0 : Math.sin(elapsedSec * 2.2 + i * 1.2) * 0.05 * cal;
      w.calibrationArmBase.rotation.z = w.side * (0.28 + deploy * 0.18 + cal * 0.22 + armSweep);
      w.calibrationArmBase.rotation.x = 0.14 + cal * 0.18;
      w.calibrationArmFore.rotation.z = w.side * (0.34 + cal * 0.36 + eq * 0.18);
      w.calibrationArmFore.rotation.x = 0.18 - cal * 0.10;

      // Compute emitter tip world position for live optical convergence beam tethers
      w.anchor.updateWorldMatrix(true, true);
      w.emitterTip.getWorldPosition(w.emitterWorldPos);
    }

    // Throttled Procedural Wing Glass Canvas Repaint (~1.5 Hz + instant on phase/theme change)
    wingPulseTimer += dt;
    const phaseOrThemeChanged =
      director.phaseIndex !== lastPaintedPhase || isPaper !== lastPaintedPaper;
    if (phaseOrThemeChanged || (!isReducedMotion && wingPulseTimer >= 0.68)) {
      wingPulseTimer = 0;
      wingPulseTick += 1;
      lastPaintedPhase = director.phaseIndex;
      lastPaintedPaper = isPaper;
      paintTelemetryWingCanvas(
        wingTexLeft.ctx,
        wingTexLeft.texture,
        'left',
        director.phaseIndex,
        wingPulseTick,
        isPaper
      );
      paintTelemetryWingCanvas(
        wingTexRight.ctx,
        wingTexRight.texture,
        'right',
        director.phaseIndex,
        wingPulseTick,
        isPaper
      );
    }

    // -----------------------------------------------------------------------
    // C. 6 Orbiting Live-System Telemetry Probe Drones + Optical Tethers + 24 Shuttles
    // -----------------------------------------------------------------------
    const sweep = director.probeSweepBlend;
    const eqAlign = director.equilibriumBlend;

    for (let i = 0; i < probeRigs.length; i += 1) {
      const rig = probeRigs[i];
      const sp = rig.spec;

      const harmonicAngle = (i / probeRigs.length) * Math.PI * 2 + orbitPhaseAccum * 0.62;
      const baseAngle = sp.phaseOffset + orbitPhaseAccum;
      const angle = baseAngle + (harmonicAngle - baseAngle) * eqAlign * 0.55;

      // Periodic macro-inspection swoop toward the Neural-Core during active phases
      const swoopWave = Math.max(0, Math.sin(angle * 1.5 + i * 1.05));
      const swoopPull = 1.0 - sweep * 0.24 * swoopWave - director.calibrationBlend * 0.10;

      const rx = sp.orbitRadiusX * swoopPull;
      const rz = sp.orbitRadiusZ * swoopPull;
      const x = Math.cos(angle) * rx;
      const z = Math.sin(angle) * rz + 0.18 + sweep * 0.26 * swoopWave;
      const swoopY = sp.orbitY * (1 - sweep * 0.28 * swoopWave) - 0.08 * sweep * swoopWave;
      const y =
        swoopY +
        Math.sin(angle * 2 + sp.phaseOffset) * 0.16 +
        (eqAlign * (0.94 - swoopY)) * 0.48;

      rig.worldPos.set(x, y, z);
      rig.group.position.copy(rig.worldPos);

      // Self-stabilizing obsidian chassis + counter-spinning champagne-gold gimbal ring
      rig.chassisMesh.rotation.y = elapsedSec * (0.85 + i * 0.14);
      rig.chassisMesh.rotation.x = sp.tiltRad + Math.sin(elapsedSec * 0.6 + i) * 0.16;
      rig.coreGemMesh.rotation.y = -elapsedSec * 1.8;
      rig.gimbalRing.rotation.z = -elapsedSec * (1.35 + director.calibrationBlend * 1.9);

      const isHovered = hoveredSatelliteId === sp.id;
      const targetScale = isHovered ? 1.32 : 1.0 + sweep * 0.14 * swoopWave;
      rig.group.scale.setScalar(targetScale);
      rig.auraMat.opacity = isHovered ? 0.34 : 0.12 + sweep * 0.10;
      rig.coreMat.emissiveIntensity = isHovered ? 1.65 : 1.05 + director.calibrationBlend * 0.45;

      // Optical Tether Segment i: Probe Drone -> Floating Neural-Core Gyroscope
      const rOff = i * 6;
      beamPositions[rOff] = rig.worldPos.x;
      beamPositions[rOff + 1] = rig.worldPos.y;
      beamPositions[rOff + 2] = rig.worldPos.z;
      beamPositions[rOff + 3] = gyroWorldCenter.x;
      beamPositions[rOff + 4] = gyroWorldCenter.y;
      beamPositions[rOff + 5] = gyroWorldCenter.z;
    }

    // Hexagonal Inter-Probe Constellation Links (6..11) during Probe Sweep & Equilibrium Lock
    const showHexLinks = sweep > 0.16 || eqAlign > 0.16;
    for (let i = 0; i < probeRigs.length; i += 1) {
      const mOff = (probeRigs.length + i) * 6;
      const a = probeRigs[i].worldPos;
      const b = probeRigs[(i + 1) % probeRigs.length].worldPos;
      if (showHexLinks) {
        beamPositions[mOff] = a.x;
        beamPositions[mOff + 1] = a.y;
        beamPositions[mOff + 2] = a.z;
        beamPositions[mOff + 3] = b.x;
        beamPositions[mOff + 4] = b.y;
        beamPositions[mOff + 5] = b.z;
      } else {
        beamPositions[mOff] = gyroWorldCenter.x;
        beamPositions[mOff + 1] = gyroWorldCenter.y;
        beamPositions[mOff + 2] = gyroWorldCenter.z;
        beamPositions[mOff + 3] = gyroWorldCenter.x;
        beamPositions[mOff + 4] = gyroWorldCenter.y;
        beamPositions[mOff + 5] = gyroWorldCenter.z;
      }
    }

    // Dual Optical Calibration Arm Convergence Beams (12..13): Left & Right Arms -> Neural-Core
    for (let i = 0; i < wingRigs.length; i += 1) {
      const cOff = (probeRigs.length * 2 + i) * 6;
      const tipPos = wingRigs[i].emitterWorldPos;
      beamPositions[cOff] = tipPos.x;
      beamPositions[cOff + 1] = tipPos.y;
      beamPositions[cOff + 2] = tipPos.z;
      beamPositions[cOff + 3] = gyroWorldCenter.x;
      beamPositions[cOff + 4] = gyroWorldCenter.y;
      beamPositions[cOff + 5] = gyroWorldCenter.z;
    }
    beamPosAttr.needsUpdate = true;

    beamMat.opacity = Math.min(0.84, (isPaper ? 0.36 : 0.46) * phase.beamIntensity);
    if (lastBeamMode !== director.phaseIndex) {
      lastBeamMode = director.phaseIndex;
      beamMat.color.set(phase.accentHex);
    }

    // Update 24 Instanced Photonic Data Shuttles streaming into the Neural-Core (0 allocations!)
    let colorDirty = false;
    for (let s = 0; s < probeRigs.length; s += 1) {
      const probePos = probeRigs[s].worldPos;
      for (let k = 0; k < shuttlesPerProbe; k += 1) {
        const idx = s * shuttlesPerProbe + k;
        const t = (shuttlePhaseAccum + s * 0.17 + k / shuttlesPerProbe) % 1;
        tmpPos.lerpVectors(probePos, gyroWorldCenter, t);
        tmpPos.y += Math.sin(t * Math.PI) * 0.22;
        const pulseScale = 0.70 + Math.sin(t * Math.PI) * (0.65 + cal * 0.45);
        shuttleDummy.position.copy(tmpPos);
        shuttleDummy.rotation.set(elapsedSec * 2.4, elapsedSec * 3.0, 0);
        shuttleDummy.scale.setScalar(pulseScale);
        shuttleDummy.updateMatrix();
        shuttleInstanced.setMatrixAt(idx, shuttleDummy.matrix);

        if (director.phaseIndex === 3) {
          tmpColor.copy(k % 2 === 0 ? emeraldColor : champagneColor);
          shuttleInstanced.setColorAt(idx, tmpColor);
          colorDirty = true;
        } else if (director.phaseIndex === 2) {
          tmpColor.copy(k % 2 === 0 ? coralColor : cyanColor);
          shuttleInstanced.setColorAt(idx, tmpColor);
          colorDirty = true;
        } else if (phaseOrThemeChanged) {
          shuttleInstanced.setColorAt(idx, probeRigs[s].baseColor);
          colorDirty = true;
        }
      }
    }
    shuttleInstanced.instanceMatrix.needsUpdate = true;
    if (colorDirty && shuttleInstanced.instanceColor) {
      shuttleInstanced.instanceColor.needsUpdate = true;
    }

    // -----------------------------------------------------------------------
    // D. Synchronized Convergence Scan Arcs (Phase 03 Calibration & Phase 04 Lock)
    // -----------------------------------------------------------------------
    const scanStrength = Math.max(cal, eq * 0.72);
    if (scanStrength > 0.02) {
      convergenceScanGroup.visible = true;
      convergenceScanGroup.position.copy(gyroWorldCenter);
      convergenceScanGroup.scale.setScalar(0.84 + scanStrength * 0.20);

      scanArcMatA.color.copy(eq > cal ? emeraldColor : coralColor);
      scanArcMatB.color.copy(eq > cal ? champagneColor : cyanColor);
      calibrationFieldMat.color.copy(eq > cal ? emeraldColor : coralColor);

      scanArcLeft.rotation.y = elapsedSec * 1.15;
      scanArcLeft.rotation.x = 0.22 + Math.sin(elapsedSec * 1.6) * 0.14;
      scanArcMatA.opacity = scanStrength * 0.76;

      scanArcRight.rotation.y = -elapsedSec * 0.92;
      scanArcRight.rotation.x = -0.24 + Math.cos(elapsedSec * 1.35) * 0.14;
      scanArcMatB.opacity = scanStrength * 0.68;

      calibrationFieldMesh.rotation.y = elapsedSec * 0.62;
      calibrationFieldMesh.rotation.z = Math.sin(elapsedSec * 1.2) * 0.12;
      calibrationFieldMat.opacity =
        cal * (isPaper ? 0.16 : 0.24) * (0.86 + 0.14 * Math.sin(elapsedSec * 6.5));
    } else {
      convergenceScanGroup.visible = false;
    }

    // -----------------------------------------------------------------------
    // E. Phase 04: 68-System Equilibrium Crown Halo (Emerald-Gold Zenith Halo)
    // -----------------------------------------------------------------------
    if (eq > 0.015) {
      equilibriumCrownGroup.visible = true;
      equilibriumCrownGroup.position.y = 1.38 + eq * 0.22 + Math.sin(elapsedSec * 1.8) * 0.02;
      equilibriumCrownGroup.scale.setScalar(0.76 + eq * 0.24);
      equilibriumCrownGroup.rotation.y = elapsedSec * 0.46;
      crownEmeraldMat.opacity = eq * 0.94;
      crownGoldMat.opacity = eq * 0.92;
    } else {
      equilibriumCrownGroup.visible = false;
    }
  };

  const dispose = () => {
    wingTexLeft.texture.dispose();
    wingTexRight.texture.dispose();
    for (const g of ownedGeoms) {
      g.dispose();
    }
    for (const m of ownedMats) {
      m.dispose();
    }
    ownedGeoms.length = 0;
    ownedMats.length = 0;
  };

  return {
    root,
    satelliteHitTargets,
    update,
    dispose,
  };
}
