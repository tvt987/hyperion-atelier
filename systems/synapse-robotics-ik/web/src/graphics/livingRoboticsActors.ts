import * as THREE from 'three';
import { DisposableRegistry } from './proceduralPbrFoundry';
import type { CleanroomLightingMode } from './cleanroomWorkcellEngine';
import {
  ACTIVITY_PHASE_MAP,
  CONVEYOR_END_Z,
  CONVEYOR_START_Z,
  METROLOGY_STATION_Z,
  WORKPIECE_SLOT_COUNT,
  type RoboticsActivityPhaseId,
  type RoboticsActivityState,
} from '../engines/roboticsActivityDirector';

const CONVEYOR_X = 0.84;
const CONVEYOR_TOP_Y = 0.072;
const CONVEYOR_LEN = 0.98;
const CONVEYOR_WIDTH = 0.21;
const SLAT_COUNT = 14;
const CROWN_TICK_COUNT = 24;
const LASER_BAR_ROWS = 5;

// ---------------------------------------------------------------------------
// Custom GLSL Shader #6: ISO-15066 Collaborative Safety Laser Curtain
// Uses NormalBlending so safety amber/cyan beams pop cleanly in bright daylight!
// ---------------------------------------------------------------------------
function createIsoSafetyCurtainMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uAlertMix: { value: 0 },
      uOpacity: { value: 0.14 },
      uStandbyColor: { value: new THREE.Color('#0284c7') },
      uAlertColor: { value: new THREE.Color('#ea580c') },
      uAccentColor: { value: new THREE.Color('#f59e0b') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAlertMix;
      uniform float uOpacity;
      uniform vec3 uStandbyColor;
      uniform vec3 uAlertColor;
      uniform vec3 uAccentColor;
      varying vec2 vUv;

      void main() {
        float beamCount = 8.0;
        float beamWave = pow(max(0.0, sin(vUv.y * beamCount * 3.14159)), 8.0);
        float sweep = 0.62 + 0.38 * sin(vUv.y * 16.0 - uTime * (3.0 + uAlertMix * 4.5));
        float edgeMask = smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x);
        float topBottom = smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        float pulse = 0.84 + 0.16 * sin(uTime * (2.6 + uAlertMix * 5.0));

        vec3 baseCol = mix(uStandbyColor, uAlertColor, uAlertMix);
        vec3 col = mix(baseCol, uAccentColor, 0.35 * beamWave) * pulse;

        float pattern = mix(0.12, 0.24, uAlertMix) + 0.76 * beamWave * sweep;
        float alpha = clamp(uOpacity * pattern * edgeMask * topBottom * mix(0.32, 0.62, uAlertMix), 0.0, 0.66);

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = 'IsoSafetyCurtainGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// Procedural CanvasTexture Telemetry Displays (Zero External Assets!)
// ---------------------------------------------------------------------------
function createDynamicCanvasTexture(
  width: number,
  height: number,
  registry: DisposableRegistry
): { canvas: HTMLCanvasElement | null; ctx: CanvasRenderingContext2D | null; texture: THREE.Texture } {
  if (typeof document === 'undefined') {
    const data = new Uint8Array([14, 24, 42, 255]);
    const fallback = new THREE.DataTexture(data, 1, 1);
    fallback.needsUpdate = true;
    registry.track(fallback);
    return { canvas: null, ctx: null, texture: fallback };
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  registry.track(texture);
  return { canvas, ctx, texture };
}

function drawMonitorTelemetry(
  ctx: CanvasRenderingContext2D | null,
  texture: THREE.Texture,
  phaseId: RoboticsActivityPhaseId,
  forceLimitN: number,
  safeSpeedMmS: number,
  repeatabilityMm: number,
  cobotUtilPct: number
): void {
  if (!ctx) return;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const spec = ACTIVITY_PHASE_MAP[phaseId];

  // Crisp slate-obsidian background
  ctx.fillStyle = '#091426';
  ctx.fillRect(0, 0, w, h);

  // Precision calibration grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 24; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 44);
    ctx.lineTo(x, h - 14);
    ctx.stroke();
  }
  for (let y = 56; y < h - 14; y += 28) {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(w - 14, y);
    ctx.stroke();
  }

  // Top Header Strip
  ctx.fillStyle = '#11223d';
  ctx.fillRect(0, 0, w, 44);
  ctx.fillStyle = spec.accentHex;
  ctx.fillRect(0, 40, w, 4);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('JACOBIAN / ISO-15066', 14, 28);

  // Active Phase Pill
  const phaseLabel =
    phaseId === 'conveyor_feed'
      ? '01 FEED'
      : phaseId === 'six_dof_pick'
        ? '02 6-DOF PICK'
        : phaseId === 'iso_safe_guard'
          ? '03 ISO GUARD'
          : '04 0.02mm QC';
  ctx.fillStyle = spec.accentHex;
  ctx.fillRect(w - 166, 8, 152, 26);
  ctx.fillStyle = '#06101f';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(phaseLabel, w - 156, 26);

  // Left Column: 6-Axis Joint Torque Bars
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('6-AXIS TORQUE LOAD', 16, 66);

  const jointLoads = [0.34, 0.62, 0.48, 0.28, 0.22, 0.16];
  const loadMult =
    phaseId === 'iso_safe_guard' ? 0.46 : phaseId === 'six_dof_pick' ? 1.15 : 0.88;
  for (let j = 0; j < 6; j++) {
    const y = 78 + j * 30;
    const pct = Math.min(0.96, Math.max(0.1, jointLoads[j] * loadMult * (0.7 + cobotUtilPct / 150)));
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`J${j + 1}`, 16, y + 14);

    ctx.fillStyle = '#162744';
    ctx.fillRect(46, y + 2, 178, 16);

    ctx.fillStyle =
      phaseId === 'iso_safe_guard'
        ? '#f59e0b'
        : phaseId === 'qc_pass'
          ? '#10b981'
          : pct > 0.72
            ? '#38bdf8'
            : '#2563eb';
    ctx.fillRect(46, y + 2, Math.round(178 * pct), 16);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`${Math.round(pct * 100)}%`, 230, y + 14);
  }

  // Right Column: ISO-15066 Safety & Metrology Cards
  const rx = 278;
  const rw = w - rx - 14;

  // Card 1: ISO-15066 Force Limit
  ctx.fillStyle = phaseId === 'iso_safe_guard' ? 'rgba(245, 158, 11, 0.28)' : '#101f38';
  ctx.fillRect(rx, 58, rw, 80);
  ctx.strokeStyle = phaseId === 'iso_safe_guard' ? '#f59e0b' : '#2563eb';
  ctx.lineWidth = 3;
  ctx.strokeRect(rx, 58, rw, 80);

  ctx.fillStyle = phaseId === 'iso_safe_guard' ? '#fde68a' : '#93c5fd';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('ISO-15066 LIMIT', rx + 10, 78);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(`${Math.round(forceLimitN)} N`, rx + 10, 110);
  ctx.fillStyle = phaseId === 'iso_safe_guard' ? '#fbbf24' : '#38bdf8';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`TCP ${Math.round(safeSpeedMmS)} mm/s`, rx + 10, 130);

  // Card 2: Repeatability & QC Stamp
  ctx.fillStyle = phaseId === 'qc_pass' ? 'rgba(16, 185, 129, 0.26)' : '#101f38';
  ctx.fillRect(rx, 150, rw, 84);
  ctx.strokeStyle = phaseId === 'qc_pass' ? '#10b981' : '#0ea5e9';
  ctx.lineWidth = 3;
  ctx.strokeRect(rx, 150, rw, 84);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('REPEATABILITY', rx + 10, 170);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 25px monospace';
  ctx.fillText(`+/-${repeatabilityMm.toFixed(3)}mm`, rx + 10, 200);
  ctx.fillStyle = phaseId === 'qc_pass' ? '#34d399' : '#94a3b8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(phaseId === 'qc_pass' ? 'ZERO-DEFECT PASS' : 'ISO-4 METROLOGY', rx + 10, 222);

  // Bottom Status Bar
  ctx.fillStyle = '#0d1b33';
  ctx.fillRect(14, h - 42, w - 28, 28);
  ctx.fillStyle = spec.accentHex;
  ctx.fillRect(14, h - 42, 8, 28);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 13px monospace';
  const statusLine =
    phaseId === 'conveyor_feed'
      ? 'BELT FEED ACTIVE | OPTICAL GATE READY'
      : phaseId === 'six_dof_pick'
        ? '6-DOF IK LOCKED | LASER SERVO PICK'
        : phaseId === 'iso_safe_guard'
          ? 'CURTAIN ACTIVE | SAFE TORQUE THROTTLE'
          : 'ALL WAFERS PASSED | 0.02mm CERTIFIED';
  ctx.fillText(statusLine, 30, h - 23);

  texture.needsUpdate = true;
}

function drawPendantScreen(
  ctx: CanvasRenderingContext2D | null,
  texture: THREE.Texture,
  phaseId: RoboticsActivityPhaseId
): void {
  if (!ctx) return;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const spec = ACTIVITY_PHASE_MAP[phaseId];

  ctx.fillStyle = '#071324';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = spec.accentHex;
  ctx.fillRect(0, 0, w, 28);

  ctx.fillStyle = '#04101d';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`TEACH ${spec.code}`, 10, 20);

  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 36, w - 16, h - 44);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('J1-J6 SYNC', 16, 62);
  ctx.fillStyle = spec.accentHex;
  ctx.fillText(
    phaseId === 'iso_safe_guard' ? 'SAFE 65N' : phaseId === 'qc_pass' ? 'QC PASS' : 'ONLINE',
    16,
    86
  );

  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(16 + i * 32, 102, 22, 42);
    ctx.fillStyle = spec.accentHex;
    const bh = 16 + ((i * 9 + spec.index * 7) % 24);
    ctx.fillRect(16 + i * 32, 144 - bh, 22, bh);
  }
  texture.needsUpdate = true;
}

function drawCrownBadge(ctx: CanvasRenderingContext2D | null, texture: THREE.Texture): void {
  if (!ctx) return;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(6, 36, 30, 0.94)';
  ctx.fillRect(8, 8, w - 16, h - 16);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ISO-4 ZERO-DEFECT VERIFIED', w / 2, 42);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px monospace';
  ctx.fillText('+/- 0.02 mm REPEATABILITY', w / 2, 82);
  texture.needsUpdate = true;
}

interface WorkpieceActor {
  readonly root: THREE.Group;
  readonly qcRingMat: THREE.MeshStandardMaterial;
  readonly coreMat: THREE.MeshStandardMaterial;
}

// ---------------------------------------------------------------------------
// Main Wave 18 Living Robotics World Actors Assembly
// ---------------------------------------------------------------------------
export class LivingRoboticsActors {
  public readonly root: THREE.Group;
  private readonly registry: DisposableRegistry;

  // 1. Cleanroom Glass Safety Booth & Monitor Console
  private readonly boothHeaderMat: THREE.MeshStandardMaterial;
  private readonly monitorCanvas: {
    canvas: HTMLCanvasElement | null;
    ctx: CanvasRenderingContext2D | null;
    texture: THREE.Texture;
  };
  private readonly pendantCanvas: {
    canvas: HTMLCanvasElement | null;
    ctx: CanvasRenderingContext2D | null;
    texture: THREE.Texture;
  };
  private readonly monitorMat: THREE.MeshStandardMaterial;
  private readonly pendantScreenMat: THREE.MeshStandardMaterial;

  // 2. Sculpted 3D Automation & Cobot Safety Engineer
  private readonly engineerRoot: THREE.Group;
  private readonly torsoGroup: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly leftEyeGroup: THREE.Group;
  private readonly rightEyeGroup: THREE.Group;
  private readonly leftBrowMesh: THREE.Mesh;
  private readonly rightBrowMesh: THREE.Mesh;
  private readonly leftArmPivot: THREE.Group;
  private readonly rightArmPivot: THREE.Group;
  private readonly rightForearmPivot: THREE.Group;

  // 3. Illuminated Precision Cleanroom Belt Conveyor & Workpieces
  private readonly beltGuideMat: THREE.MeshStandardMaterial;
  private readonly frontRoller: THREE.Mesh;
  private readonly rearRoller: THREE.Mesh;
  private readonly beltSlatsInstanced: THREE.InstancedMesh;
  private readonly workpieces: WorkpieceActor[] = [];
  private readonly metrologyRingGroup: THREE.Group;
  private readonly metrologyOuterRing: THREE.Mesh;
  private readonly metrologyInnerRing: THREE.Mesh;
  private readonly metrologyRingMat: THREE.MeshStandardMaterial;
  private readonly gateLaserMat: THREE.MeshBasicMaterial;
  private readonly tcpSyncBeam: THREE.Mesh;
  private readonly tcpSyncBeamMat: THREE.MeshBasicMaterial;

  // 4. ISO-15066 Collaborative Safety Laser Curtain, Horizontal Laser Beams & Stanchion Beacons
  private readonly curtainMat: THREE.ShaderMaterial;
  private readonly laserBarsMat: THREE.MeshStandardMaterial;
  private readonly laserBarsInstanced: THREE.InstancedMesh;
  private readonly stanchionBeaconMat: THREE.MeshStandardMaterial;

  // 5. Emerald Sub-0.02mm Repeatability Verified Crown
  private readonly qcCrownGroup: THREE.Group;
  private readonly qcCrownOuter: THREE.Mesh;
  private readonly qcCrownInner: THREE.Mesh;
  private readonly qcCrownTicks: THREE.InstancedMesh;
  private readonly qcCrownMat: THREE.MeshStandardMaterial;
  private readonly qcBadgeMesh: THREE.Mesh;
  private readonly qcBadgeMat: THREE.MeshBasicMaterial;

  // Zero-allocation scratch objects for hot 60 FPS updates
  private readonly vA = new THREE.Vector3();
  private readonly vB = new THREE.Vector3();
  private readonly vDir = new THREE.Vector3();
  private readonly vMid = new THREE.Vector3();
  private readonly vScale = new THREE.Vector3(1, 1, 1);
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly qTmp = new THREE.Quaternion();
  private readonly qIdent = new THREE.Quaternion();
  private readonly mInst = new THREE.Matrix4();
  private readonly tmpCol = new THREE.Color();
  private readonly cyanCol = new THREE.Color('#0ea5e9');
  private readonly cobaltCol = new THREE.Color('#2563eb');
  private readonly amberCol = new THREE.Color('#ea580c');
  private readonly amberBrightCol = new THREE.Color('#f59e0b');
  private readonly emeraldCol = new THREE.Color('#10b981');

  private lastMonitorSig = '';
  private lastPendantPhase: RoboticsActivityPhaseId | null = null;
  private lightingMode: CleanroomLightingMode = 'daylight';

  public constructor() {
    this.root = new THREE.Group();
    this.root.name = 'living-robotics-world-actors';
    this.registry = new DisposableRegistry();

    // Shared Industrial Materials
    const tiMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d4dee9',
        roughness: 0.34,
        metalness: 0.82,
      })
    );
    const obsidianMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.42,
        metalness: 0.68,
      })
    );
    const cobaltMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        emissive: '#1d4ed8',
        emissiveIntensity: 0.24,
        roughness: 0.28,
        metalness: 0.65,
      })
    );
    const beltMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#172030',
        roughness: 0.78,
        metalness: 0.18,
      })
    );
    const esdMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#27364d',
        roughness: 0.84,
        metalness: 0.08,
      })
    );

    // =======================================================================
    // 1. GROUNDED CLEANROOM GLASS SAFETY BOOTH & UNOBSTRUCTED MONITOR CONSOLE
    // =======================================================================
    const boothGroup = new THREE.Group();
    boothGroup.name = 'cleanroom-safety-booth';

    // Grounded ESD Floor Mat (y = -0.758 on lab floor y = -0.76)
    const floorMatMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.42, 0.008, 0.72)),
      esdMat
    );
    floorMatMesh.position.set(0.54, -0.756, -1.04);
    floorMatMesh.receiveShadow = true;
    boothGroup.add(floorMatMesh);

    const borderMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#0284c7',
        emissiveIntensity: 0.45,
        roughness: 0.3,
      })
    );
    const floorBorder = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.44, 0.005, 0.74)),
      borderMat
    );
    floorBorder.position.set(0.54, -0.758, -1.04);
    boothGroup.add(floorBorder);

    // Brushed-Titanium Cleanroom Booth Portal Columns framing Engineer + Monitor Console
    const colGeo = this.trackGeo(new THREE.BoxGeometry(0.038, 1.84, 0.038));
    const leftCol = new THREE.Mesh(colGeo, tiMat);
    leftCol.position.set(-0.08, 0.16, -1.32);
    leftCol.castShadow = true;
    boothGroup.add(leftCol);

    const rightCol = new THREE.Mesh(colGeo, tiMat);
    rightCol.position.set(1.16, 0.16, -1.32);
    rightCol.castShadow = true;
    boothGroup.add(rightCol);

    const headerBar = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.28, 0.048, 0.046)),
      obsidianMat
    );
    headerBar.position.set(0.54, 1.07, -1.32);
    boothGroup.add(headerBar);

    this.boothHeaderMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 1.25,
        roughness: 0.2,
      })
    );
    const headerLightStrip = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.20, 0.020, 0.050)),
      this.boothHeaderMat
    );
    headerLightStrip.position.set(0.54, 1.055, -1.314);
    boothGroup.add(headerLightStrip);

    // Ergonomic Console Pedestal + Unobstructed Procedural CanvasTexture Monitor (RIGHT of Engineer!)
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(0.84, -0.76, -0.94);
    consoleGroup.rotation.y = -0.14;

    const consoleBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.028, 20)),
      obsidianMat
    );
    consoleBase.position.y = 0.014;
    consoleBase.receiveShadow = true;
    consoleGroup.add(consoleBase);

    const consolePillar = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.036, 0.044, 0.80, 16)),
      tiMat
    );
    consolePillar.position.y = 0.41;
    consolePillar.castShadow = true;
    consoleGroup.add(consolePillar);

    const consoleDesk = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.42, 0.028, 0.26)),
      obsidianMat
    );
    consoleDesk.position.set(0, 0.82, 0.02);
    consoleDesk.rotation.x = 0.14;
    consoleDesk.castShadow = true;
    consoleGroup.add(consoleDesk);

    const monitorNeck = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.038, 0.26, 0.028)),
      tiMat
    );
    monitorNeck.position.set(0, 0.96, -0.05);
    consoleGroup.add(monitorNeck);

    // Monitor Bezel + Illuminated CanvasTexture Screen (world y = +0.34, 100% unobstructed!)
    const monitorFrame = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.52, 0.33, 0.024)),
      obsidianMat
    );
    monitorFrame.position.set(0, 1.11, -0.03);
    monitorFrame.rotation.x = -0.08;
    monitorFrame.castShadow = true;
    consoleGroup.add(monitorFrame);

    this.monitorCanvas = createDynamicCanvasTexture(512, 320, this.registry);
    this.monitorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.monitorCanvas.texture,
        emissiveMap: this.monitorCanvas.texture,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.95,
        roughness: 0.22,
        metalness: 0.05,
      })
    );
    const monitorScreen = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(0.488, 0.302)),
      this.monitorMat
    );
    monitorScreen.position.set(0, 1.11, -0.017);
    monitorScreen.rotation.x = -0.08;
    consoleGroup.add(monitorScreen);

    boothGroup.add(consoleGroup);
    this.root.add(boothGroup);

    // =======================================================================
    // 2. SCULPTED 3D AUTOMATION & COBOT SAFETY ENGINEER
    // Grounded at (0.34, -0.756, -1.04), angled 3/4 toward workcell & camera
    // =======================================================================
    this.engineerRoot = new THREE.Group();
    this.engineerRoot.name = 'automation-cobot-engineer';
    this.engineerRoot.position.set(0.34, -0.756, -1.04);
    this.engineerRoot.rotation.y = 0.26;

    const skinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f2c4a5',
        roughness: 0.62,
        metalness: 0.02,
      })
    );
    const blushMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ea9888',
        roughness: 0.72,
        metalness: 0.0,
      })
    );
    const hairMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2b1d17',
        roughness: 0.56,
        metalness: 0.08,
      })
    );
    // Crisp pearl-silver ESD cleanroom smock (rich silhouette contrast on daylight wall!)
    const smockMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dde6f2',
        roughness: 0.48,
        metalness: 0.12,
      })
    );
    const trouserMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#263549',
        roughness: 0.74,
        metalness: 0.06,
      })
    );
    const bootMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d8e2ee',
        roughness: 0.42,
        metalness: 0.14,
      })
    );
    const scleraMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#e2e8f0',
        emissiveIntensity: 0.16,
        roughness: 0.2,
      })
    );
    const irisMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2d1c12',
        roughness: 0.18,
      })
    );
    const pupilMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: '#050508' })
    );
    const catchlightMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: '#ffffff' })
    );
    const lipMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#c95e6a',
        roughness: 0.48,
      })
    );
    const safetyLensMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dff5ff',
        roughness: 0.06,
        metalness: 0.2,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );

    // Legs & Cleanroom ESD Anti-Static Boots (y: 0.0..0.80)
    const legGeo = this.trackGeo(new THREE.CylinderGeometry(0.062, 0.048, 0.72, 16));
    const bootGeo = this.trackGeo(new THREE.BoxGeometry(0.092, 0.068, 0.18));
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, trouserMat);
      leg.position.set(side * 0.088, 0.42, 0);
      leg.castShadow = true;
      this.engineerRoot.add(leg);

      const boot = new THREE.Mesh(bootGeo, bootMat);
      boot.position.set(side * 0.088, 0.036, 0.032);
      boot.castShadow = true;
      this.engineerRoot.add(boot);

      const soleTrim = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.096, 0.016, 0.186)),
        cobaltMat
      );
      soleTrim.position.set(side * 0.088, 0.008, 0.032);
      this.engineerRoot.add(soleTrim);
    }

    // Upper Body Pivot (at waist y = 0.78 -> world y = +0.024)
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.78, 0);
    this.engineerRoot.add(this.torsoGroup);

    // Sculpted Pearl-Silver ISO-4 Cleanroom Anti-Static Smock
    const coatSkirt = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.135, 0.175, 0.30, 22)),
      smockMat
    );
    coatSkirt.position.set(0, -0.06, 0);
    coatSkirt.scale.set(1.04, 1.0, 0.78);
    coatSkirt.castShadow = true;
    this.torsoGroup.add(coatSkirt);

    const chestSmock = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.168, 0.132, 0.46, 22)),
      smockMat
    );
    chestSmock.position.set(0, 0.28, 0);
    chestSmock.scale.set(1.06, 1.0, 0.72);
    chestSmock.castShadow = true;
    this.torsoGroup.add(chestSmock);

    // Cobalt Cleanroom Seam Placket, Shoulder Stripes & Mandarin Collar
    const placket = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.024, 0.46, 0.014)),
      cobaltMat
    );
    placket.position.set(0, 0.25, 0.114);
    this.torsoGroup.add(placket);

    const collar = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.072, 0.084, 0.058, 18)),
      cobaltMat
    );
    collar.position.set(0, 0.525, 0.002);
    this.torsoGroup.add(collar);

    const shoulderCap = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.168, 18, 12)),
      smockMat
    );
    shoulderCap.position.set(0, 0.465, 0);
    shoulderCap.scale.set(1.20, 0.44, 0.74);
    this.torsoGroup.add(shoulderCap);

    // Lanyard & Cleanroom Safety ID Badge on Left Chest
    const badgeCard = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.056, 0.074, 0.008)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }))
    );
    badgeCard.position.set(-0.078, 0.34, 0.120);
    this.torsoGroup.add(badgeCard);

    const badgeStripe = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.057, 0.019, 0.010)),
      cobaltMat
    );
    badgeStripe.position.set(-0.078, 0.365, 0.121);
    this.torsoGroup.add(badgeStripe);

    const badgeLed = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.0065, 8, 8)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#10b981',
          emissive: '#10b981',
          emissiveIntensity: 1.25,
        })
      )
    );
    badgeLed.position.set(-0.064, 0.322, 0.126);
    this.torsoGroup.add(badgeLed);

    // Neck & Expressive Sculpted 3D Head
    const neck = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.044, 0.050, 0.09, 14)),
      skinMat
    );
    neck.position.set(0, 0.565, 0);
    this.torsoGroup.add(neck);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.675, 0.008);
    this.torsoGroup.add(this.headGroup);

    const headMesh = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.104, 24, 20)),
      skinMat
    );
    headMesh.scale.set(0.91, 1.06, 0.95);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    const earGeo = this.trackGeo(new THREE.SphereGeometry(0.020, 10, 8));
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.position.set(side * 0.094, 0.004, -0.008);
      ear.scale.set(0.55, 1.15, 0.85);
      this.headGroup.add(ear);
    }

    // STRICTLY BACK-TILTED HAIR DOME (thetaLength <= 0.45*PI, rotation.x = -0.62, z = -0.024)
    // Keeps forehead, eyebrows, eyes, nose & smile 100% open & bright!
    const hairDome = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.112, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.45)),
      hairMat
    );
    hairDome.position.set(0, 0.022, -0.024);
    hairDome.rotation.x = -0.62;
    this.headGroup.add(hairDome);

    // Sleek Side Hair Locks strictly behind temples (-Z) framing ears naturally
    const sideLockGeo = this.trackGeo(new THREE.SphereGeometry(0.036, 12, 10));
    for (const side of [-1, 1]) {
      const sideLock = new THREE.Mesh(sideLockGeo, hairMat);
      sideLock.position.set(side * 0.088, 0.038, -0.026);
      sideLock.scale.set(0.55, 1.45, 1.05);
      this.headGroup.add(sideLock);
    }

    // Back Hair Bun & Cobalt Hairband behind occiput (-Z)
    const hairBun = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.056, 16, 12)),
      hairMat
    );
    hairBun.position.set(0, 0.010, -0.112);
    this.headGroup.add(hairBun);

    const hairBand = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.044, 0.007, 8, 20)),
      cobaltMat
    );
    hairBand.position.set(0, 0.010, -0.090);
    this.headGroup.add(hairBand);

    // Expressive 3D Eyes (White Sclera + Espresso Iris + Jet Pupil + Bright Catchlight)
    const buildEye = (xSign: number): THREE.Group => {
      const eg = new THREE.Group();
      eg.position.set(xSign * 0.035, 0.013, 0.088);

      const sclera = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.0155, 14, 12)),
        scleraMat
      );
      eg.add(sclera);

      const iris = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.0095, 12, 10)),
        irisMat
      );
      iris.scale.set(1.0, 1.0, 0.48);
      iris.position.set(0, 0, 0.0125);
      eg.add(iris);

      const pupil = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.0052, 10, 8)),
        pupilMat
      );
      pupil.scale.set(1.0, 1.0, 0.45);
      pupil.position.set(0, 0, 0.0160);
      eg.add(pupil);

      const catchlight = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.0034, 8, 8)),
        catchlightMat
      );
      catchlight.position.set(0.0040, 0.0044, 0.0182);
      eg.add(catchlight);

      return eg;
    };
    this.leftEyeGroup = buildEye(-1);
    this.rightEyeGroup = buildEye(1);
    this.headGroup.add(this.leftEyeGroup, this.rightEyeGroup);

    // Sculpted Arched Eyebrows
    const browGeo = this.trackGeo(new THREE.TorusGeometry(0.022, 0.0036, 6, 14, Math.PI * 0.56));
    this.leftBrowMesh = new THREE.Mesh(browGeo, hairMat);
    this.leftBrowMesh.position.set(-0.036, 0.024, 0.092);
    this.leftBrowMesh.rotation.z = Math.PI * 0.22;
    this.headGroup.add(this.leftBrowMesh);

    this.rightBrowMesh = new THREE.Mesh(browGeo, hairMat);
    this.rightBrowMesh.position.set(0.036, 0.024, 0.092);
    this.rightBrowMesh.rotation.z = Math.PI * 0.22;
    this.headGroup.add(this.rightBrowMesh);

    // Soft Sculpted Nose
    const nose = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.010, 10, 8)),
      skinMat
    );
    nose.position.set(0, -0.010, 0.102);
    nose.scale.set(0.82, 1.15, 1.12);
    this.headGroup.add(nose);

    // Warm Rosy Cheeks
    const cheekGeo = this.trackGeo(new THREE.SphereGeometry(0.013, 8, 8));
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, blushMat);
      cheek.position.set(side * 0.052, -0.016, 0.082);
      cheek.scale.set(1.25, 0.72, 0.28);
      this.headGroup.add(cheek);
    }

    // Genuine Warm Smiling Mouth
    const smile = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.022, 0.0045, 8, 16, Math.PI * 0.76)),
      lipMat
    );
    smile.position.set(0, -0.026, 0.092);
    smile.rotation.z = Math.PI * 1.12;
    this.headGroup.add(smile);

    // Clear Polycarbonate Cleanroom Safety Glasses
    const glassesGroup = new THREE.Group();
    const browFrame = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.120, 0.005, 0.006)),
      cobaltMat
    );
    browFrame.position.set(0, 0.028, 0.111);
    glassesGroup.add(browFrame);

    const noseBridge = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.018, 0.005, 0.005)),
      tiMat
    );
    noseBridge.position.set(0, 0.015, 0.111);
    glassesGroup.add(noseBridge);

    const lensGeo = this.trackGeo(new THREE.BoxGeometry(0.046, 0.027, 0.003));
    const templeGeo = this.trackGeo(new THREE.BoxGeometry(0.004, 0.005, 0.104));
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(lensGeo, safetyLensMat);
      lens.position.set(side * 0.035, 0.013, 0.111);
      glassesGroup.add(lens);

      const temple = new THREE.Mesh(templeGeo, cobaltMat);
      temple.position.set(side * 0.062, 0.018, 0.060);
      glassesGroup.add(temple);
    }
    this.headGroup.add(glassesGroup);

    // Sculpted Shoulder Joints + Articulated Left & Right Arms + Cobalt Sleeve Cuffs
    const shoulderJointGeo = this.trackGeo(new THREE.SphereGeometry(0.054, 14, 12));
    const elbowJointGeo = this.trackGeo(new THREE.SphereGeometry(0.040, 12, 10));
    const upperArmGeo = this.trackGeo(new THREE.CylinderGeometry(0.046, 0.039, 0.27, 14));
    const forearmGeo = this.trackGeo(new THREE.CylinderGeometry(0.037, 0.031, 0.24, 14));
    const cuffGeo = this.trackGeo(new THREE.CylinderGeometry(0.033, 0.032, 0.026, 14));
    const handGeo = this.trackGeo(new THREE.SphereGeometry(0.034, 12, 10));

    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(-0.178, 0.44, 0.01);
    this.torsoGroup.add(this.leftArmPivot);

    this.leftArmPivot.add(new THREE.Mesh(shoulderJointGeo, smockMat));
    const leftUpper = new THREE.Mesh(upperArmGeo, smockMat);
    leftUpper.position.set(0, -0.13, 0);
    leftUpper.castShadow = true;
    this.leftArmPivot.add(leftUpper);

    const leftForearmGroup = new THREE.Group();
    leftForearmGroup.position.set(0, -0.26, 0);
    leftForearmGroup.rotation.set(-0.82, 0, -0.24);
    this.leftArmPivot.add(leftForearmGroup);

    leftForearmGroup.add(new THREE.Mesh(elbowJointGeo, smockMat));
    const leftForearm = new THREE.Mesh(forearmGeo, smockMat);
    leftForearm.position.set(0, -0.11, 0);
    leftForearm.castShadow = true;
    leftForearmGroup.add(leftForearm);

    const leftCuff = new THREE.Mesh(cuffGeo, cobaltMat);
    leftCuff.position.set(0, -0.215, 0);
    leftForearmGroup.add(leftCuff);

    const leftHand = new THREE.Mesh(handGeo, skinMat);
    leftHand.position.set(0, -0.245, 0);
    leftForearmGroup.add(leftHand);

    // Glowing Wireless Robot Teach Pendant angled clearly toward camera & operator
    const pendantGroup = new THREE.Group();
    pendantGroup.position.set(0.095, -0.24, 0.065);
    pendantGroup.rotation.set(0.28, 0.34, -0.10);

    const pendantBody = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.17, 0.125, 0.024)),
      obsidianMat
    );
    pendantBody.castShadow = true;
    pendantGroup.add(pendantBody);

    const pendantBumper = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.182, 0.136, 0.014)),
      cobaltMat
    );
    pendantBumper.position.z = -0.005;
    pendantGroup.add(pendantBumper);

    this.pendantCanvas = createDynamicCanvasTexture(160, 160, this.registry);
    this.pendantScreenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.pendantCanvas.texture,
        emissiveMap: this.pendantCanvas.texture,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.98,
        roughness: 0.2,
      })
    );
    const pendantScreen = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(0.144, 0.098)),
      this.pendantScreenMat
    );
    pendantScreen.position.z = 0.013;
    pendantGroup.add(pendantScreen);

    const miniEstop = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.015, 12)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#dc2626',
          emissive: '#991b1b',
          emissiveIntensity: 0.55,
        })
      )
    );
    miniEstop.rotation.x = Math.PI / 2;
    miniEstop.position.set(0.070, 0.050, 0.015);
    pendantGroup.add(miniEstop);
    leftForearmGroup.add(pendantGroup);

    // Articulated Right Arm (Operates Pendant / ISO Caution Gesture / Console Verification)
    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(0.178, 0.44, 0.01);
    this.torsoGroup.add(this.rightArmPivot);

    this.rightArmPivot.add(new THREE.Mesh(shoulderJointGeo, smockMat));
    const rightUpper = new THREE.Mesh(upperArmGeo, smockMat);
    rightUpper.position.set(0, -0.13, 0);
    rightUpper.castShadow = true;
    this.rightArmPivot.add(rightUpper);

    this.rightForearmPivot = new THREE.Group();
    this.rightForearmPivot.position.set(0, -0.26, 0);
    this.rightForearmPivot.rotation.set(-0.76, 0, 0.26);
    this.rightArmPivot.add(this.rightForearmPivot);

    this.rightForearmPivot.add(new THREE.Mesh(elbowJointGeo, smockMat));
    const rightForearm = new THREE.Mesh(forearmGeo, smockMat);
    rightForearm.position.set(0, -0.11, 0);
    rightForearm.castShadow = true;
    this.rightForearmPivot.add(rightForearm);

    const rightCuff = new THREE.Mesh(cuffGeo, cobaltMat);
    rightCuff.position.set(0, -0.215, 0);
    this.rightForearmPivot.add(rightCuff);

    const rightHand = new THREE.Mesh(handGeo, skinMat);
    rightHand.position.set(0, -0.245, 0);
    this.rightForearmPivot.add(rightHand);

    this.root.add(this.engineerRoot);

    // =======================================================================
    // 3. ILLUMINATED PRECISION CLEANROOM BELT CONVEYOR + 4 WORKPIECES
    // =======================================================================
    const conveyorGroup = new THREE.Group();
    conveyorGroup.name = 'precision-cleanroom-conveyor';

    const legSupportGeo = this.trackGeo(new THREE.BoxGeometry(0.024, 0.056, 0.024));
    for (const lx of [-0.088, 0.088]) {
      for (const lz of [-0.42, 0.42]) {
        const leg = new THREE.Mesh(legSupportGeo, obsidianMat);
        leg.position.set(CONVEYOR_X + lx, 0.028, lz);
        leg.castShadow = true;
        conveyorGroup.add(leg);
      }
    }

    const railGeo = this.trackGeo(new THREE.BoxGeometry(0.018, 0.036, CONVEYOR_LEN + 0.04));
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, tiMat);
      rail.position.set(CONVEYOR_X + side * (CONVEYOR_WIDTH * 0.5 + 0.006), 0.062, 0);
      rail.castShadow = true;
      rail.receiveShadow = true;
      conveyorGroup.add(rail);
    }

    this.beltGuideMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 1.15,
        roughness: 0.2,
      })
    );
    const guideStripGeo = this.trackGeo(new THREE.BoxGeometry(0.008, 0.010, CONVEYOR_LEN));
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(guideStripGeo, this.beltGuideMat);
      strip.position.set(CONVEYOR_X + side * (CONVEYOR_WIDTH * 0.5 + 0.016), 0.072, 0);
      conveyorGroup.add(strip);
    }

    const beltBed = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(CONVEYOR_WIDTH - 0.008, 0.018, CONVEYOR_LEN)),
      beltMat
    );
    beltBed.position.set(CONVEYOR_X, CONVEYOR_TOP_Y - 0.009, 0);
    beltBed.receiveShadow = true;
    conveyorGroup.add(beltBed);

    const rollerGeo = this.trackGeo(new THREE.CylinderGeometry(0.014, 0.014, CONVEYOR_WIDTH, 16));
    rollerGeo.rotateZ(Math.PI / 2);
    this.frontRoller = new THREE.Mesh(rollerGeo, tiMat);
    this.frontRoller.position.set(CONVEYOR_X, CONVEYOR_TOP_Y - 0.008, CONVEYOR_LEN * 0.5);
    conveyorGroup.add(this.frontRoller);

    this.rearRoller = new THREE.Mesh(rollerGeo, tiMat);
    this.rearRoller.position.set(CONVEYOR_X, CONVEYOR_TOP_Y - 0.008, -CONVEYOR_LEN * 0.5);
    conveyorGroup.add(this.rearRoller);

    // 14 Instanced Moving Ribbed Conveyor Belt Slats (1 draw call!)
    const slatGeo = this.trackGeo(new THREE.BoxGeometry(CONVEYOR_WIDTH - 0.022, 0.004, 0.010));
    this.beltSlatsInstanced = new THREE.InstancedMesh(
      slatGeo,
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#334155',
          roughness: 0.65,
          metalness: 0.35,
        })
      ),
      SLAT_COUNT
    );
    conveyorGroup.add(this.beltSlatsInstanced);

    // Overhead Optical Metrology Inspection Gate Arch
    const archGroup = new THREE.Group();
    archGroup.position.set(CONVEYOR_X, 0.06, METROLOGY_STATION_Z);
    const archPostGeo = this.trackGeo(new THREE.BoxGeometry(0.020, 0.21, 0.026));
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(archPostGeo, obsidianMat);
      post.position.set(side * (CONVEYOR_WIDTH * 0.5 + 0.018), 0.105, 0);
      post.castShadow = true;
      archGroup.add(post);
    }
    const archCrossbar = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(CONVEYOR_WIDTH + 0.056, 0.024, 0.036)),
      tiMat
    );
    archCrossbar.position.set(0, 0.215, 0);
    archCrossbar.castShadow = true;
    archGroup.add(archCrossbar);

    this.gateLaserMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const gateScanFan = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(CONVEYOR_WIDTH - 0.01, 0.19)),
      this.gateLaserMat
    );
    gateScanFan.position.set(0, 0.11, 0);
    archGroup.add(gateScanFan);
    conveyorGroup.add(archGroup);

    // 4 Luminous Precision Wafer / Aerospace Actuator Workpieces
    const puckBodyGeo = this.trackGeo(new THREE.CylinderGeometry(0.044, 0.048, 0.014, 24));
    const puckCoreGeo = this.trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.018, 20));
    const qcRingGeo = this.trackGeo(new THREE.TorusGeometry(0.049, 0.0048, 10, 28));
    qcRingGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < WORKPIECE_SLOT_COUNT; i++) {
      const wpRoot = new THREE.Group();
      const body = new THREE.Mesh(puckBodyGeo, tiMat);
      body.position.y = 0.007;
      body.castShadow = true;
      body.receiveShadow = true;
      wpRoot.add(body);

      const coreMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.72,
          roughness: 0.22,
          metalness: 0.5,
        })
      );
      const core = new THREE.Mesh(puckCoreGeo, coreMat);
      core.position.y = 0.009;
      wpRoot.add(core);

      const qcRingMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#10b981',
          emissive: '#10b981',
          emissiveIntensity: 0.85,
          roughness: 0.2,
          transparent: true,
          opacity: 0.15,
        })
      );
      const qcRing = new THREE.Mesh(qcRingGeo, qcRingMat);
      qcRing.position.y = 0.015;
      wpRoot.add(qcRing);

      wpRoot.position.set(CONVEYOR_X, CONVEYOR_TOP_Y, 0);
      conveyorGroup.add(wpRoot);
      this.workpieces.push({ root: wpRoot, qcRingMat, coreMat });
    }

    // Laser Metrology Pick-and-Place Target Ring
    this.metrologyRingGroup = new THREE.Group();
    this.metrologyRingGroup.position.set(CONVEYOR_X, CONVEYOR_TOP_Y + 0.022, METROLOGY_STATION_Z);

    this.metrologyRingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#0284c7',
        emissiveIntensity: 1.25,
        roughness: 0.18,
      })
    );
    this.metrologyOuterRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.068, 0.0046, 10, 36)),
      this.metrologyRingMat
    );
    this.metrologyOuterRing.rotation.x = Math.PI / 2;
    this.metrologyRingGroup.add(this.metrologyOuterRing);

    this.metrologyInnerRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.052, 0.0032, 8, 28, Math.PI * 1.45)),
      this.metrologyRingMat
    );
    this.metrologyInnerRing.rotation.x = Math.PI / 2;
    this.metrologyRingGroup.add(this.metrologyInnerRing);

    const tickGeo = this.trackGeo(new THREE.BoxGeometry(0.016, 0.0035, 0.0045));
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, this.metrologyRingMat);
      tick.position.set(Math.cos(ang) * 0.072, 0.002, Math.sin(ang) * 0.072);
      tick.rotation.y = -ang;
      this.metrologyRingGroup.add(tick);
    }
    conveyorGroup.add(this.metrologyRingGroup);

    // Dynamic Closed-Loop Telemetry Laser Link connecting Cobot TCP -> Metrology Ring
    this.tcpSyncBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#059669',
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      })
    );
    this.tcpSyncBeam = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.0032, 0.0032, 1.0, 8, 1, true)),
      this.tcpSyncBeamMat
    );
    this.tcpSyncBeam.visible = false;
    this.root.add(this.tcpSyncBeam);

    this.root.add(conveyorGroup);

    // =======================================================================
    // 4. ISO-15066 COLLABORATIVE SAFETY LASER CURTAIN + HORIZONTAL BEAM BARS
    // =======================================================================
    const curtainGroup = new THREE.Group();
    curtainGroup.name = 'iso-15066-safety-curtain';
    this.curtainMat = createIsoSafetyCurtainMaterial();
    this.registry.track(this.curtainMat);

    // Translucent NormalBlending Fresnel laser curtain planes on back & left perimeter
    const backCurtain = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.64, 0.50)),
      this.curtainMat
    );
    backCurtain.position.set(0.36, 0.31, -0.575);
    curtainGroup.add(backCurtain);

    const leftCurtain = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.12, 0.50)),
      this.curtainMat
    );
    leftCurtain.rotation.y = Math.PI / 2;
    leftCurtain.position.set(-0.475, 0.31, 0.0);
    curtainGroup.add(leftCurtain);

    // 15 Crisp Physical Glowing Horizontal ISO-15066 Safety Laser Beams (1 InstancedMesh = 1 draw call!)
    // 5 stacked beams along Back (-Z), 5 along Left (-X), 5 along Right (+X)
    this.laserBarsMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#0284c7',
        emissiveIntensity: 0.9,
        roughness: 0.15,
        transparent: true,
        opacity: 0.25,
      })
    );
    const barUnitGeo = this.trackGeo(new THREE.CylinderGeometry(0.0038, 0.0038, 1.0, 8));
    this.laserBarsInstanced = new THREE.InstancedMesh(
      barUnitGeo,
      this.laserBarsMat,
      LASER_BAR_ROWS * 3
    );
    let bIdx = 0;
    const qX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    const qZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    for (let r = 0; r < LASER_BAR_ROWS; r++) {
      const yBeam = 0.11 + r * 0.105;
      // Back perimeter laser bar (z = -0.575, length 1.66 along X)
      this.vA.set(0.36, yBeam, -0.575);
      this.vScale.set(1, 1.66, 1);
      this.mInst.compose(this.vA, qX, this.vScale);
      this.laserBarsInstanced.setMatrixAt(bIdx++, this.mInst);

      // Left perimeter laser bar (x = -0.475, length 1.14 along Z)
      this.vA.set(-0.475, yBeam, 0.0);
      this.vScale.set(1, 1.14, 1);
      this.mInst.compose(this.vA, qZ, this.vScale);
      this.laserBarsInstanced.setMatrixAt(bIdx++, this.mInst);

      // Right perimeter low safety laser bar (x = 1.195, length 1.14 along Z)
      this.vA.set(1.195, Math.min(0.24, yBeam * 0.65), 0.0);
      this.vScale.set(1, 1.14, 1);
      this.mInst.compose(this.vA, qZ, this.vScale);
      this.laserBarsInstanced.setMatrixAt(bIdx++, this.mInst);
    }
    this.laserBarsInstanced.instanceMatrix.needsUpdate = true;
    curtainGroup.add(this.laserBarsInstanced);

    // 3 Glowing Stanchion Beacon Caps atop existing table stanchion posts
    this.stanchionBeaconMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 1.25,
        roughness: 0.18,
      })
    );
    const beaconGeo = this.trackGeo(new THREE.CylinderGeometry(0.025, 0.027, 0.044, 16));
    const beaconCoords: ReadonlyArray<readonly [number, number]> = [
      [-0.48, -0.58],
      [1.20, -0.58],
      [-0.48, 0.58],
    ];
    for (const [bx, bz] of beaconCoords) {
      const cap = new THREE.Mesh(beaconGeo, this.stanchionBeaconMat);
      cap.position.set(bx, 0.642, bz);
      curtainGroup.add(cap);
    }

    this.root.add(curtainGroup);

    // =======================================================================
    // 5. EMERALD SUB-0.02mm REPEATABILITY VERIFIED CROWN (Phase 4)
    // =======================================================================
    this.qcCrownGroup = new THREE.Group();
    this.qcCrownGroup.name = 'qc-verified-crown';
    this.qcCrownGroup.position.set(0.32, 0.86, 0.0);
    this.qcCrownGroup.visible = false;

    this.qcCrownMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#059669',
        emissive: '#10b981',
        emissiveIntensity: 1.35,
        roughness: 0.18,
        metalness: 0.45,
        transparent: true,
        opacity: 0.92,
      })
    );
    this.qcCrownOuter = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.34, 0.0085, 10, 48)),
      this.qcCrownMat
    );
    this.qcCrownOuter.rotation.x = Math.PI / 2;
    this.qcCrownGroup.add(this.qcCrownOuter);

    this.qcCrownInner = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.26, 0.0055, 8, 40)),
      this.qcCrownMat
    );
    this.qcCrownInner.rotation.x = Math.PI / 2;
    this.qcCrownGroup.add(this.qcCrownInner);

    // 24 Instanced Emerald Vernier Graduation Ticks (1 draw call!)
    const vernierTickGeo = this.trackGeo(new THREE.BoxGeometry(0.032, 0.005, 0.008));
    this.qcCrownTicks = new THREE.InstancedMesh(vernierTickGeo, this.qcCrownMat, CROWN_TICK_COUNT);
    for (let i = 0; i < CROWN_TICK_COUNT; i++) {
      const ang = (i / CROWN_TICK_COUNT) * Math.PI * 2;
      this.vA.set(Math.cos(ang) * 0.30, 0, Math.sin(ang) * 0.30);
      this.qTmp.setFromAxisAngle(this.upVec, -ang);
      this.vScale.set(i % 6 === 0 ? 1.4 : 0.8, 1, 1);
      this.mInst.compose(this.vA, this.qTmp, this.vScale);
      this.qcCrownTicks.setMatrixAt(i, this.mInst);
    }
    this.qcCrownTicks.instanceMatrix.needsUpdate = true;
    this.qcCrownGroup.add(this.qcCrownTicks);

    // Floating Verified Badge inside Crown
    const badgeCanvas = createDynamicCanvasTexture(420, 108, this.registry);
    drawCrownBadge(badgeCanvas.ctx, badgeCanvas.texture);
    this.qcBadgeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: badgeCanvas.texture,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.qcBadgeMesh = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(0.46, 0.118)),
      this.qcBadgeMat
    );
    this.qcBadgeMesh.position.set(0, 0.085, 0);
    this.qcBadgeMesh.rotation.y = 0.72;
    this.qcCrownGroup.add(this.qcBadgeMesh);

    this.root.add(this.qcCrownGroup);

    // Hydrate initial textures
    drawMonitorTelemetry(
      this.monitorCanvas.ctx,
      this.monitorCanvas.texture,
      'conveyor_feed',
      150,
      920,
      0.02,
      42
    );
    drawPendantScreen(this.pendantCanvas.ctx, this.pendantCanvas.texture, 'conveyor_feed');
    this.lastPendantPhase = 'conveyor_feed';
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    return this.registry.track(geo);
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    return this.registry.track(mat);
  }

  public setLightingMode(mode: CleanroomLightingMode): void {
    this.lightingMode = mode;
    this.monitorMat.emissiveIntensity = mode === 'nightshift' ? 1.2 : 0.95;
  }

  public applyActivity(
    state: RoboticsActivityState,
    elapsedSec: number,
    tcpWorldThree: THREE.Vector3,
    peakUtilPct: number
  ): void {
    const nightBoost = this.lightingMode === 'nightshift' ? 1.35 : 1.0;

    // 1. Update Engineer Posture, Breathing, Natural Blinking, Arms & Teach Pendant
    const eng = state.engineer;
    this.torsoGroup.position.set(0, 0.78 + eng.breatheOffsetY, eng.leanForwardZ);
    this.torsoGroup.rotation.set(eng.leanForwardZ * 1.15, eng.torsoYawRad, 0);
    this.headGroup.rotation.set(eng.headPitchRad, eng.headYawRad, 0);

    const eyeScaleY = Math.max(0.12, 1 - eng.blinkClosed * 0.88);
    this.leftEyeGroup.scale.y = eyeScaleY;
    this.rightEyeGroup.scale.y = eyeScaleY;

    const browY = 0.024 + eng.eyebrowLift * 0.008;
    this.leftBrowMesh.position.y = browY;
    this.rightBrowMesh.position.y = browY;

    this.leftArmPivot.rotation.set(eng.leftArmPitchRad, 0.14, 0.08);
    this.rightArmPivot.rotation.set(eng.rightArmPitchRad, eng.rightArmYawRad, -0.06);
    this.rightForearmPivot.rotation.set(-0.78 - eng.eyebrowLift * 0.25, 0, 0.26);

    this.pendantScreenMat.emissiveIntensity = (0.78 + eng.pendantGlow * 0.42) * nightBoost;

    // 2. Update Conveyor Rollers, 14 Instanced Belt Slats, 4 Precision Workpieces
    this.frontRoller.rotation.x = -state.rollerAngleRad;
    this.rearRoller.rotation.x = -state.rollerAngleRad;

    this.vScale.set(1, 1, 1);
    for (let i = 0; i < SLAT_COUNT; i++) {
      const u = (state.conveyorBeltOffset + i / SLAT_COUNT) % 1.0;
      const zSlat = CONVEYOR_START_Z + 0.03 + (CONVEYOR_END_Z - CONVEYOR_START_Z - 0.06) * u;
      this.vA.set(CONVEYOR_X, CONVEYOR_TOP_Y + 0.0015, zSlat);
      this.mInst.compose(this.vA, this.qIdent, this.vScale);
      this.beltSlatsInstanced.setMatrixAt(i, this.mInst);
    }
    this.beltSlatsInstanced.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.workpieces.length; i++) {
      const slot = state.workpieceSlots[i];
      const actor = this.workpieces[i];
      actor.root.position.set(CONVEYOR_X, CONVEYOR_TOP_Y + slot.liftY, slot.zPos);
      actor.root.rotation.y = elapsedSec * 0.45 + i * 0.7;
      actor.qcRingMat.opacity = Math.min(1, 0.10 + slot.qcRingGlow * 0.90);
      actor.qcRingMat.emissiveIntensity = (0.45 + slot.qcRingGlow * 1.15) * nightBoost;
      actor.coreMat.emissive.copy(slot.laserLocked ? this.emeraldCol : this.cyanCol);
      actor.coreMat.emissiveIntensity = (slot.laserLocked ? 1.15 : 0.65) * nightBoost;
    }

    // 3. Laser Metrology Target Ring & Dynamic Closed-Loop TCP Telemetry Laser Link
    const mr = state.metrologyRing;
    this.metrologyRingGroup.position.set(CONVEYOR_X, CONVEYOR_TOP_Y + 0.022, mr.targetZ);
    this.metrologyOuterRing.rotation.z = mr.spinRad;
    this.metrologyInnerRing.rotation.z = -mr.spinRad * 1.5;
    const ringScale = 0.92 + 0.14 * mr.activeIntensity;
    this.metrologyRingGroup.scale.setScalar(ringScale);
    this.metrologyRingMat.color.copy(
      state.phaseId === 'qc_pass'
        ? this.emeraldCol
        : state.phaseId === 'iso_safe_guard'
          ? this.amberCol
          : this.cyanCol
    );
    this.metrologyRingMat.emissive.copy(this.metrologyRingMat.color);
    this.metrologyRingMat.emissiveIntensity = (0.7 + mr.activeIntensity * 0.85) * nightBoost;

    this.gateLaserMat.color.copy(this.metrologyRingMat.color);
    this.gateLaserMat.opacity = 0.14 + 0.24 * mr.activeIntensity;

    if (mr.laserLinkStrength > 0.05) {
      this.vA.copy(tcpWorldThree);
      this.vB.set(CONVEYOR_X, CONVEYOR_TOP_Y + 0.028, mr.targetZ);
      this.vDir.subVectors(this.vB, this.vA);
      const dist = this.vDir.length();
      if (dist > 0.01) {
        this.tcpSyncBeam.visible = true;
        this.vMid.addVectors(this.vA, this.vB).multiplyScalar(0.5);
        this.tcpSyncBeam.position.copy(this.vMid);
        this.vDir.divideScalar(dist);
        this.qTmp.setFromUnitVectors(this.upVec, this.vDir);
        this.tcpSyncBeam.quaternion.copy(this.qTmp);
        this.tcpSyncBeam.scale.set(1, dist, 1);
        this.tcpSyncBeamMat.color.copy(
          state.phaseId === 'qc_pass' ? this.emeraldCol : this.cyanCol
        );
        this.tcpSyncBeamMat.opacity = mr.laserLinkStrength * (0.58 + 0.22 * Math.sin(elapsedSec * 9.0));
      }
    } else {
      this.tcpSyncBeam.visible = false;
    }

    // 4. ISO-15066 Collaborative Safety Laser Curtain, Crisp Laser Beam Bars & Beacons
    const sc = state.safetyCurtain;
    this.curtainMat.uniforms.uTime.value = elapsedSec;
    this.curtainMat.uniforms.uAlertMix.value = sc.alertMix;
    this.curtainMat.uniforms.uOpacity.value = sc.opacity * (this.lightingMode === 'nightshift' ? 1.2 : 1.0);

    // Physical horizontal safety laser beam bars pop vibrantly in Phase 3 (ISO Safe Guard)!
    this.laserBarsMat.color.copy(this.cyanCol).lerp(this.amberCol, sc.alertMix);
    this.laserBarsMat.emissive.copy(this.cyanCol).lerp(this.amberBrightCol, sc.alertMix);
    this.laserBarsMat.emissiveIntensity = (0.45 + sc.alertMix * 1.45) * (0.8 + 0.2 * sc.beaconPulse) * nightBoost;
    this.laserBarsMat.opacity = Math.min(0.95, 0.14 + sc.alertMix * 0.78);

    if (state.phaseId === 'iso_safe_guard') {
      this.tmpCol.copy(this.amberCol);
    } else if (state.phaseId === 'qc_pass') {
      this.tmpCol.copy(this.emeraldCol);
    } else if (state.phaseId === 'six_dof_pick') {
      this.tmpCol.copy(this.cobaltCol);
    } else {
      this.tmpCol.copy(this.cyanCol);
    }
    this.boothHeaderMat.color.copy(this.tmpCol);
    this.boothHeaderMat.emissive.copy(this.tmpCol);
    this.boothHeaderMat.emissiveIntensity = (0.85 + sc.beaconPulse * 0.65) * nightBoost;

    this.beltGuideMat.color.copy(this.tmpCol);
    this.beltGuideMat.emissive.copy(this.tmpCol);
    this.beltGuideMat.emissiveIntensity = (0.75 + 0.45 * sc.beaconPulse) * nightBoost;

    this.stanchionBeaconMat.color.copy(
      sc.alertMix > 0.35 ? this.amberCol : this.emeraldCol
    );
    this.stanchionBeaconMat.emissive.copy(this.stanchionBeaconMat.color);
    this.stanchionBeaconMat.emissiveIntensity = (0.85 + sc.beaconPulse * 1.15) * nightBoost;

    // 5. Emerald Sub-0.02mm Repeatability Verified Crown
    const crown = state.qcCrown;
    if (crown.visibility > 0.02) {
      this.qcCrownGroup.visible = true;
      const s = 0.65 + 0.35 * crown.visibility;
      this.qcCrownGroup.scale.setScalar(s);
      this.qcCrownOuter.rotation.z = crown.spinRad;
      this.qcCrownInner.rotation.z = -crown.spinRad * 1.4;
      this.qcCrownTicks.rotation.y = crown.spinRad * 0.65;
      this.qcCrownMat.opacity = crown.visibility * 0.92;
      this.qcCrownMat.emissiveIntensity = (0.95 + 0.55 * crown.pulse) * nightBoost;
      this.qcBadgeMat.opacity = crown.visibility * 0.96;
      this.qcBadgeMesh.position.y = 0.082 + Math.sin(elapsedSec * 2.4) * 0.010;
    } else {
      this.qcCrownGroup.visible = false;
    }

    // 6. Throttled Procedural CanvasTexture Redraws (Zero per-frame canvas thrash!)
    const monitorSig = `${state.phaseId}|${Math.round(state.isoForceLimitN)}|${Math.round(peakUtilPct / 5)}`;
    if (monitorSig !== this.lastMonitorSig) {
      this.lastMonitorSig = monitorSig;
      drawMonitorTelemetry(
        this.monitorCanvas.ctx,
        this.monitorCanvas.texture,
        state.phaseId,
        state.isoForceLimitN,
        state.safeSpeedMmS,
        crown.repeatabilityMm,
        peakUtilPct
      );
    }

    if (this.lastPendantPhase !== state.phaseId) {
      this.lastPendantPhase = state.phaseId;
      drawPendantScreen(this.pendantCanvas.ctx, this.pendantCanvas.texture, state.phaseId);
    }
  }

  public dispose(): void {
    this.registry.disposeAll();
  }
}
