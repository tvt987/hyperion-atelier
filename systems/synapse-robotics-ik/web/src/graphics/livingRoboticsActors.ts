import * as THREE from 'three';
import { DisposableRegistry } from './proceduralPbrFoundry';
import type { CleanroomLightingMode } from './cleanroomWorkcellEngine';
import {
  ACTIVITY_PHASE_MAP,
  CONVEYOR_END_Z,
  CONVEYOR_START_Z,
  METROLOGY_STATION_Z,
  WORKPIECE_SLOT_COUNT,
  type AmrShuttleMode,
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
const AMR_ROLLER_COUNT = 6;
const AMR_FOUP_WAFERS = 4;
const PILLAR_DIODE_ROWS = 8;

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
// Sculpted Industrial Geometry Builders (AMR Chassis, Telecentric Lens Barrel)
// ---------------------------------------------------------------------------
function createRoundedChassisGeometry(
  width: number,
  depth: number,
  height: number,
  cornerR: number
): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const r = Math.min(cornerR, hw * 0.45, hd * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, height - 0.024),
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0.012, 0);
  geo.computeVertexNormals();
  return geo;
}

function createTelecentricLensGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.002, 0.0),
    new THREE.Vector2(0.021, 0.0),
    new THREE.Vector2(0.022, 0.008),
    new THREE.Vector2(0.019, 0.012),
    new THREE.Vector2(0.019, 0.036),
    new THREE.Vector2(0.023, 0.042),
    new THREE.Vector2(0.023, 0.060),
    new THREE.Vector2(0.018, 0.068),
    new THREE.Vector2(0.018, 0.080),
    new THREE.Vector2(0.002, 0.080),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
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
  cobotUtilPct: number,
  amrLiftMm: number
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
  ctx.fillText('AMR-07 / ISO-15066', 14, 28);

  // Active Phase Pill
  const phaseLabel =
    phaseId === 'conveyor_feed'
      ? '01 AMR FEED'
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

  // Right Column: ISO-15066 Safety & Vision / AMR Cards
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

  // Card 2: Vision Gantry QC & AMR Scissor Lift Stroke
  ctx.fillStyle = phaseId === 'qc_pass' ? 'rgba(16, 185, 129, 0.26)' : '#101f38';
  ctx.fillRect(rx, 150, rw, 84);
  ctx.strokeStyle = phaseId === 'qc_pass' ? '#10b981' : '#0ea5e9';
  ctx.lineWidth = 3;
  ctx.strokeRect(rx, 150, rw, 84);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('VISION QC | AMR', rx + 10, 170);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px monospace';
  ctx.fillText(`+/-${repeatabilityMm.toFixed(3)}mm`, rx + 10, 200);
  ctx.fillStyle = phaseId === 'qc_pass' ? '#34d399' : '#38bdf8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`LIFT +${Math.round(amrLiftMm)}mm`, rx + 10, 222);

  // Bottom Status Bar
  ctx.fillStyle = '#0d1b33';
  ctx.fillRect(14, h - 42, w - 28, 28);
  ctx.fillStyle = spec.accentHex;
  ctx.fillRect(14, h - 42, 8, 28);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 13px monospace';
  const statusLine =
    phaseId === 'conveyor_feed'
      ? 'AMR-07 DOCKED | WAFER LIFT HANDOFF'
      : phaseId === 'six_dof_pick'
        ? 'VISION GANTRY LOCK | 6-DOF SERVO PICK'
        : phaseId === 'iso_safe_guard'
          ? 'LASER CURTAIN AMBER | AMR SAFE HOLD'
          : '0.02mm QC PASS | AMR PALLET RECEIVE';
  ctx.fillText(statusLine, 30, h - 23);

  texture.needsUpdate = true;
}

function drawAmrDisplayScreen(
  ctx: CanvasRenderingContext2D | null,
  texture: THREE.Texture,
  phaseId: RoboticsActivityPhaseId,
  mode: AmrShuttleMode,
  liftMm: number
): void {
  if (!ctx) return;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const spec = ACTIVITY_PHASE_MAP[phaseId];

  ctx.fillStyle = '#071324';
  ctx.fillRect(0, 0, w, h);

  // Top Header Accent
  ctx.fillStyle = spec.accentHex;
  ctx.fillRect(0, 0, w, 30);
  ctx.fillStyle = '#04101d';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(`AMR-07  ISO-5  [${spec.code}]`, 12, 21);

  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 38, w - 16, h - 46);

  const modeLabel =
    mode === 'feed_dock'
      ? 'WAFER FEED DOCK'
      : mode === 'pick_sync'
        ? 'COBOT SYNC READY'
        : mode === 'iso_hold'
          ? 'ISO-15066 HOLD'
          : 'QC PALLET LOAD';

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(modeLabel, 18, 66);

  ctx.fillStyle = spec.accentHex;
  ctx.font = 'bold 22px monospace';
  ctx.fillText(`LIFT +${Math.round(liftMm)} mm`, 18, 98);

  // Cleanroom LiDAR & FOUP status bars
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('FOUP 4/4  LIDAR 360', 18, 124);

  const barPct = Math.max(0.15, Math.min(1, liftMm / 300));
  ctx.fillStyle = '#172a46';
  ctx.fillRect(172, 112, 66, 14);
  ctx.fillStyle = spec.accentHex;
  ctx.fillRect(172, 112, Math.round(66 * barPct), 14);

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
  ctx.fillText('ISO-5 LIGHTS-OUT QC VERIFIED', w / 2, 42);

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
// Main Wave 21C Lights-Out ISO-5 Cleanroom Robotics Actors Assembly
// Pure autonomous robotics | Emissive PBR lighting | Heavily Instanced for 60 FPS!
// ---------------------------------------------------------------------------
export class LivingRoboticsActors {
  public readonly root: THREE.Group;
  private readonly registry: DisposableRegistry;

  // 1. Cleanroom AMR Docking Bay, Magnetic Guideway & Telemetry Monitor Console
  private readonly boothHeaderMat: THREE.MeshStandardMaterial;
  private readonly guideRailMat: THREE.MeshStandardMaterial;
  private readonly monitorCanvas: {
    canvas: HTMLCanvasElement | null;
    ctx: CanvasRenderingContext2D | null;
    texture: THREE.Texture;
  };
  private readonly monitorMat: THREE.MeshStandardMaterial;

  // 2. Primary Non-Human Actor: Autonomous Mobile AMR/AGV Wafer-Pallet Shuttle & Scissor Lift
  private readonly amrRoot: THREE.Group;
  private readonly amrWheelsInstanced: THREE.InstancedMesh;
  private readonly amrStatusMat: THREE.MeshStandardMaterial;
  private readonly amrLidarLeft: THREE.Mesh;
  private readonly amrLidarRight: THREE.Mesh;
  private readonly amrFloorFanMat: THREE.MeshBasicMaterial;
  private readonly amrScissorArmsInstanced: THREE.InstancedMesh;
  private readonly amrScissorPinsInstanced: THREE.InstancedMesh;
  private readonly amrBallScrewCol: THREE.Mesh;
  private readonly amrCarriageGroup: THREE.Group;
  private readonly amrRollersInstanced: THREE.InstancedMesh;
  private readonly amrFoupWafersInstanced: THREE.InstancedMesh;
  private readonly amrFoupWaferMat: THREE.MeshStandardMaterial;
  private readonly amrDeckLidarLeft: THREE.Mesh;
  private readonly amrDeckLidarRight: THREE.Mesh;
  private readonly amrScreenCanvas: {
    canvas: HTMLCanvasElement | null;
    ctx: CanvasRenderingContext2D | null;
    texture: THREE.Texture;
  };
  private readonly amrScreenMat: THREE.MeshStandardMaterial;
  private readonly amrHandoffBeam: THREE.Mesh;
  private readonly amrHandoffBeamMat: THREE.MeshBasicMaterial;

  // 3. Secondary Non-Human Actor A: Overhead Machine-Vision Optical Inspection Gantry
  private readonly visionBridgeGroup: THREE.Group;
  private readonly visionPodGroup: THREE.Group;
  private readonly visionRingLightMat: THREE.MeshStandardMaterial;
  private readonly visionConeMat: THREE.MeshBasicMaterial;
  private readonly visionConeLeft: THREE.Mesh;
  private readonly visionConeRight: THREE.Mesh;
  private readonly visionCrosshairGroup: THREE.Group;
  private readonly visionCrosshairOuter: THREE.Mesh;
  private readonly visionCrosshairInner: THREE.Mesh;
  private readonly visionScanLine: THREE.Mesh;
  private readonly visionCrosshairMat: THREE.MeshStandardMaterial;

  // 4. Illuminated Precision Cleanroom Belt Conveyor & Workpieces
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

  // 5. Secondary Non-Human Actor B: Twin Automated ISO-15066 Laser Curtain Emitter Pillars
  private readonly curtainMat: THREE.ShaderMaterial;
  private readonly laserBarsMat: THREE.MeshStandardMaterial;
  private readonly laserBarsInstanced: THREE.InstancedMesh;
  private readonly pillarDiodeMat: THREE.MeshStandardMaterial;
  private readonly stanchionBeaconMat: THREE.MeshStandardMaterial;

  // 6. Emerald Sub-0.02mm Repeatability Verified Crown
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
  private readonly xAxisVec = new THREE.Vector3(1, 0, 0);
  private readonly zAxisVec = new THREE.Vector3(0, 0, 1);
  private readonly qTmp = new THREE.Quaternion();
  private readonly qTmp2 = new THREE.Quaternion();
  private readonly qIdent = new THREE.Quaternion();
  private readonly qRot90X = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  private readonly qRot90Z = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  private readonly mInst = new THREE.Matrix4();
  private readonly tmpCol = new THREE.Color();
  private readonly cyanCol = new THREE.Color('#0ea5e9');
  private readonly cobaltCol = new THREE.Color('#2563eb');
  private readonly amberCol = new THREE.Color('#ea580c');
  private readonly amberBrightCol = new THREE.Color('#f59e0b');
  private readonly emeraldCol = new THREE.Color('#10b981');

  private lastMonitorSig = '';
  private lastAmrScreenSig = '';
  private lightingMode: CleanroomLightingMode = 'daylight';

  public constructor() {
    this.root = new THREE.Group();
    this.root.name = 'living-robotics-world-actors';
    this.registry = new DisposableRegistry();

    // Shared Industrial Cleanroom Materials
    const ceramicWhiteMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#eef4fb',
        roughness: 0.30,
        metalness: 0.24,
      })
    );
    const tiMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d4dee9',
        roughness: 0.30,
        metalness: 0.84,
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
        roughness: 0.26,
        metalness: 0.68,
      })
    );
    const safetyTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#b45309',
        emissiveIntensity: 0.22,
        roughness: 0.36,
        metalness: 0.35,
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
        color: '#243449',
        roughness: 0.84,
        metalness: 0.08,
      })
    );
    const foupGlassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        roughness: 0.12,
        metalness: 0.22,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    const sapphireLensMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#0284c7',
        emissiveIntensity: 0.42,
        roughness: 0.08,
        metalness: 0.92,
      })
    );

    const unitBoxGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const unitCylGeo = this.trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 14));

    // =======================================================================
    // 1. LIGHTS-OUT AMR DOCKING BAY, MAGNETIC GUIDEWAY & TELEMETRY CONSOLE
    // =======================================================================
    const dockBayGroup = new THREE.Group();
    dockBayGroup.name = 'cleanroom-amr-dock-bay';

    // Grounded ESD Cleanroom AGV Corridor Mat (y = -0.756 on lab floor y = -0.76)
    const floorMatMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.64, 0.008, 0.78)),
      esdMat
    );
    floorMatMesh.position.set(0.46, -0.756, -1.04);
    floorMatMesh.receiveShadow = true;
    dockBayGroup.add(floorMatMesh);

    // Illuminated Magnetic AGV Guidance Rails + Alignment Chevrons (1 InstancedMesh!)
    this.guideRailMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.85,
        roughness: 0.24,
      })
    );
    const guideTracksInst = new THREE.InstancedMesh(unitBoxGeo, this.guideRailMat, 6);
    this.setBoxInstance(guideTracksInst, 0, 0.38, -0.750, -0.84, 1.38, 0.006, 0.018);
    this.setBoxInstance(guideTracksInst, 1, 0.38, -0.750, -1.24, 1.38, 0.006, 0.018);
    for (let i = 0; i < 4; i++) {
      this.setBoxInstance(guideTracksInst, 2 + i, 0.02 + i * 0.22, -0.750, -1.04, 0.014, 0.006, 0.36);
    }
    guideTracksInst.instanceMatrix.needsUpdate = true;
    dockBayGroup.add(guideTracksInst);

    // Rear Brushed-Titanium Cleanroom Docking Portal Columns & Dynamic Status Header
    const colGeo = this.trackGeo(new THREE.BoxGeometry(0.038, 1.84, 0.038));
    const leftCol = new THREE.Mesh(colGeo, tiMat);
    leftCol.position.set(-0.14, 0.16, -1.34);
    leftCol.castShadow = true;
    dockBayGroup.add(leftCol);

    const rightCol = new THREE.Mesh(colGeo, tiMat);
    rightCol.position.set(1.22, 0.16, -1.34);
    rightCol.castShadow = true;
    dockBayGroup.add(rightCol);

    const headerBar = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.40, 0.048, 0.046)),
      obsidianMat
    );
    headerBar.position.set(0.54, 1.07, -1.34);
    dockBayGroup.add(headerBar);

    this.boothHeaderMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 1.25,
        roughness: 0.2,
      })
    );
    const headerLightStrip = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.32, 0.020, 0.050)),
      this.boothHeaderMat
    );
    headerLightStrip.position.set(0.54, 1.055, -1.334);
    dockBayGroup.add(headerLightStrip);

    // Unobstructed Autonomous Telemetry Monitor Console (100% clear right of AMR Docking Bay!)
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(0.84, -0.76, -0.96);
    consoleGroup.rotation.y = -0.15;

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

    dockBayGroup.add(consoleGroup);
    this.root.add(dockBayGroup);

    // =======================================================================
    // 2. PRIMARY NON-HUMAN ACTOR: AUTONOMOUS MOBILE AMR/AGV WAFER-PALLET
    //    SHUTTLE & DUAL-STAGE MOTORIZED PRECISION SCISSOR LIFT
    // =======================================================================
    this.amrRoot = new THREE.Group();
    this.amrRoot.name = 'autonomous-amr-wafer-shuttle';
    this.amrRoot.position.set(0.31, -0.76, -0.90);
    this.amrRoot.rotation.y = 0.14;

    this.amrStatusMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#0ea5e9',
        emissiveIntensity: 1.25,
        roughness: 0.18,
      })
    );

    // Sculpted Obsidian Lower Bumper Skirt + Ceramic-White Chamfered AMR Hull
    const lowerSkirt = new THREE.Mesh(
      this.trackGeo(createRoundedChassisGeometry(0.54, 0.44, 0.12, 0.07)),
      obsidianMat
    );
    lowerSkirt.position.y = 0.045;
    lowerSkirt.castShadow = true;
    lowerSkirt.receiveShadow = true;
    this.amrRoot.add(lowerSkirt);

    const ceramicHull = new THREE.Mesh(
      this.trackGeo(createRoundedChassisGeometry(0.50, 0.40, 0.34, 0.065)),
      ceramicWhiteMat
    );
    ceramicHull.position.y = 0.155;
    ceramicHull.castShadow = true;
    ceramicHull.receiveShadow = true;
    this.amrRoot.add(ceramicHull);

    // Cobalt-Blue Anodized Side Aero Shoulder Panels & 360-deg Perimeter Status Lightbar
    const cobaltCollar = new THREE.Mesh(
      this.trackGeo(createRoundedChassisGeometry(0.52, 0.42, 0.048, 0.068)),
      cobaltMat
    );
    cobaltCollar.position.y = 0.44;
    this.amrRoot.add(cobaltCollar);

    const amrLedBand = new THREE.Mesh(
      this.trackGeo(createRoundedChassisGeometry(0.532, 0.432, 0.024, 0.07)),
      this.amrStatusMat
    );
    amrLedBand.position.y = 0.39;
    this.amrRoot.add(amrLedBand);

    // 4 Recessed Cleanroom Polyurethane Drive Wheels (1 InstancedMesh!)
    const wheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.036, 18));
    wheelGeo.rotateZ(Math.PI / 2);
    this.amrWheelsInstanced = new THREE.InstancedMesh(wheelGeo, obsidianMat, 4);
    this.amrWheelsInstanced.castShadow = true;
    this.amrRoot.add(this.amrWheelsInstanced);

    // Twin Front-Corner 270-deg Safety LiDAR Scanner Turrets perched on upper AMR brow
    const lidarDrumGeo = this.trackGeo(new THREE.CylinderGeometry(0.030, 0.032, 0.052, 16));
    this.amrLidarLeft = new THREE.Mesh(lidarDrumGeo, sapphireLensMat);
    this.amrLidarLeft.position.set(-0.21, 0.515, 0.16);
    this.amrRoot.add(this.amrLidarLeft);

    this.amrLidarRight = new THREE.Mesh(lidarDrumGeo, sapphireLensMat);
    this.amrLidarRight.position.set(0.21, 0.515, 0.16);
    this.amrRoot.add(this.amrLidarRight);

    // Subtle Floor Safety-Zone LiDAR Scan Fan projecting forward from AMR base
    this.amrFloorFanMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#0ea5e9',
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const floorFanGeo = this.trackGeo(new THREE.RingGeometry(0.24, 0.44, 28, 1, -Math.PI * 0.36, Math.PI * 0.72));
    floorFanGeo.rotateX(-Math.PI / 2);
    const amrFloorFan = new THREE.Mesh(floorFanGeo, this.amrFloorFanMat);
    amrFloorFan.position.set(0, 0.012, 0.04);
    this.amrRoot.add(amrFloorFan);

    // Lower Scissor Mounting Frame Deck (y_local = 0.50 -> world y = -0.26)
    const lowerDeck = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.42, 0.024, 0.34)),
      obsidianMat
    );
    lowerDeck.position.y = 0.505;
    this.amrRoot.add(lowerDeck);

    // Dual-Stage Precision Brushed-Titanium X-Scissor Lift (8 arms + 6 cobalt pivot pins + central ball screw!)
    this.amrScissorArmsInstanced = new THREE.InstancedMesh(unitBoxGeo, tiMat, 8);
    this.amrScissorArmsInstanced.castShadow = true;
    this.amrRoot.add(this.amrScissorArmsInstanced);

    this.amrScissorPinsInstanced = new THREE.InstancedMesh(unitCylGeo, cobaltMat, 6);
    this.amrRoot.add(this.amrScissorPinsInstanced);

    this.amrBallScrewCol = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.022, 0.026, 1.0, 14)),
      cobaltMat
    );
    this.amrRoot.add(this.amrBallScrewCol);

    // Motorized Wafer-Pallet Transfer Carriage atop the Scissor Lift
    this.amrCarriageGroup = new THREE.Group();
    this.amrCarriageGroup.name = 'amr-transfer-carriage';
    this.amrCarriageGroup.position.set(0, 1.08, 0);
    this.amrRoot.add(this.amrCarriageGroup);

    const carriageBase = new THREE.Mesh(
      this.trackGeo(createRoundedChassisGeometry(0.48, 0.36, 0.072, 0.045)),
      ceramicWhiteMat
    );
    carriageBase.castShadow = true;
    carriageBase.receiveShadow = true;
    this.amrCarriageGroup.add(carriageBase);

    const carriageCobaltTrim = new THREE.Mesh(
      this.trackGeo(createRoundedChassisGeometry(0.492, 0.372, 0.022, 0.048)),
      cobaltMat
    );
    carriageCobaltTrim.position.y = 0.024;
    this.amrCarriageGroup.add(carriageCobaltTrim);

    // Front-Facing Procedural CanvasTexture AMR Telemetry LCD Display (100% readable in CELL & Tour!)
    const lcdBezel = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.28, 0.148, 0.018)),
      obsidianMat
    );
    lcdBezel.position.set(0, 0.058, 0.186);
    lcdBezel.rotation.x = -0.14;
    this.amrCarriageGroup.add(lcdBezel);

    this.amrScreenCanvas = createDynamicCanvasTexture(256, 144, this.registry);
    this.amrScreenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.amrScreenCanvas.texture,
        emissiveMap: this.amrScreenCanvas.texture,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 1.05,
        roughness: 0.18,
        metalness: 0.06,
      })
    );
    const amrLcdScreen = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(0.258, 0.126)),
      this.amrScreenMat
    );
    amrLcdScreen.position.set(0, 0.058, 0.197);
    amrLcdScreen.rotation.x = -0.14;
    this.amrCarriageGroup.add(amrLcdScreen);

    // 6 Motorized Stainless Transfer Rollers atop Carriage Bed (1 InstancedMesh!)
    const transferRollerGeo = this.trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.32, 12));
    transferRollerGeo.rotateZ(Math.PI / 2);
    this.amrRollersInstanced = new THREE.InstancedMesh(transferRollerGeo, tiMat, AMR_ROLLER_COUNT);
    this.amrCarriageGroup.add(this.amrRollersInstanced);

    // Twin Top-Corner Rotating Docking LiDAR Pods on Transfer Carriage
    const miniLidarGeo = this.trackGeo(new THREE.CylinderGeometry(0.018, 0.020, 0.036, 14));
    this.amrDeckLidarLeft = new THREE.Mesh(miniLidarGeo, sapphireLensMat);
    this.amrDeckLidarLeft.position.set(-0.20, 0.092, 0.14);
    this.amrCarriageGroup.add(this.amrDeckLidarLeft);

    this.amrDeckLidarRight = new THREE.Mesh(miniLidarGeo, sapphireLensMat);
    this.amrDeckLidarRight.position.set(0.20, 0.092, 0.14);
    this.amrCarriageGroup.add(this.amrDeckLidarRight);

    // Cleanroom 300mm Semiconductor Wafer FOUP Cassette Carrier atop Rollers
    const foupGroup = new THREE.Group();
    foupGroup.position.set(0, 0.092, -0.015);
    this.amrCarriageGroup.add(foupGroup);

    // Brushed-Titanium FOUP Exoskeleton Frame (4 corner posts + top/bottom plates in 1 InstancedMesh!)
    const foupFrameInst = new THREE.InstancedMesh(unitBoxGeo, tiMat, 6);
    this.setBoxInstance(foupFrameInst, 0, 0, 0.008, 0, 0.28, 0.016, 0.24);
    this.setBoxInstance(foupFrameInst, 1, 0, 0.242, 0, 0.28, 0.016, 0.24);
    this.setBoxInstance(foupFrameInst, 2, -0.128, 0.125, -0.108, 0.020, 0.23, 0.020);
    this.setBoxInstance(foupFrameInst, 3, 0.128, 0.125, -0.108, 0.020, 0.23, 0.020);
    this.setBoxInstance(foupFrameInst, 4, -0.128, 0.125, 0.108, 0.020, 0.23, 0.020);
    this.setBoxInstance(foupFrameInst, 5, 0.128, 0.125, 0.108, 0.020, 0.23, 0.020);
    foupFrameInst.instanceMatrix.needsUpdate = true;
    foupFrameInst.castShadow = true;
    foupGroup.add(foupFrameInst);

    // Translucent Cobalt-Tinted FOUP Cleanroom Enclosure Walls
    const foupShell = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.264, 0.222, 0.224)),
      foupGlassMat
    );
    foupShell.position.y = 0.125;
    foupGroup.add(foupShell);

    // Top FOUP Cobalt Docking Flange & 360-deg Status Beacon Ring
    const foupFlange = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.14, 0.022, 0.12)),
      cobaltMat
    );
    foupFlange.position.y = 0.262;
    foupGroup.add(foupFlange);

    const amrBeaconRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.054, 0.008, 10, 28)),
      this.amrStatusMat
    );
    amrBeaconRing.rotation.x = Math.PI / 2;
    amrBeaconRing.position.y = 0.282;
    foupGroup.add(amrBeaconRing);

    // 4 Stacked Luminous Semiconductor Silicon Wafer Platters inside FOUP (1 InstancedMesh!)
    this.amrFoupWaferMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.92,
        roughness: 0.18,
        metalness: 0.72,
      })
    );
    const foupWaferGeo = this.trackGeo(new THREE.CylinderGeometry(0.098, 0.100, 0.010, 24));
    this.amrFoupWafersInstanced = new THREE.InstancedMesh(
      foupWaferGeo,
      this.amrFoupWaferMat,
      AMR_FOUP_WAFERS
    );
    for (let i = 0; i < AMR_FOUP_WAFERS; i++) {
      this.vA.set(0, 0.048 + i * 0.048, 0);
      this.vScale.set(1, 1, 1);
      this.mInst.compose(this.vA, this.qIdent, this.vScale);
      this.amrFoupWafersInstanced.setMatrixAt(i, this.mInst);
    }
    this.amrFoupWafersInstanced.instanceMatrix.needsUpdate = true;
    foupGroup.add(this.amrFoupWafersInstanced);

    this.root.add(this.amrRoot);

    // Dynamic Optical Wafer-Handoff Transfer Link (AMR Deck <-> Workcell Conveyor / Place Nest)
    this.amrHandoffBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#0ea5e9',
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      })
    );
    this.amrHandoffBeam = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.0042, 0.0042, 1.0, 8, 1, true)),
      this.amrHandoffBeamMat
    );
    this.amrHandoffBeam.visible = false;
    this.root.add(this.amrHandoffBeam);

    // =======================================================================
    // 3. SECONDARY NON-HUMAN ACTOR A: OVERHEAD MACHINE-VISION OPTICAL
    //    INSPECTION GANTRY (Brushed-Aluminum Stereoscopic Camera Bridge)
    // =======================================================================
    const visionGantryRoot = new THREE.Group();
    visionGantryRoot.name = 'overhead-vision-inspection-gantry';

    // Fixed Brushed-Aluminum Gantry Columns & Cantilevered Dual Side-Rails (1 InstancedMesh!)
    // Anchored cleanly at rear breadboard line (Z = -0.58) at X = 0.14 & X = 1.22, Y = 0.82
    // (100% clear of 6-DOF cobot reach AND 100% clear of the Telemetry Monitor sightline!)
    const gantryTiFrame = new THREE.InstancedMesh(unitBoxGeo, tiMat, 7);
    gantryTiFrame.castShadow = true;
    // Twin vertical brushed-aluminum columns
    this.setBoxInstance(gantryTiFrame, 0, 0.14, 0.42, -0.58, 0.034, 0.84, 0.034);
    this.setBoxInstance(gantryTiFrame, 1, 1.22, 0.42, -0.58, 0.034, 0.84, 0.034);
    // Rear upper tie-beam connecting both columns
    this.setBoxInstance(gantryTiFrame, 2, 0.68, 0.82, -0.58, 1.12, 0.034, 0.034);
    // Twin forward cantilevered linear guide rails (Z = -0.58 -> +0.06 at Y = 0.82)
    this.setBoxInstance(gantryTiFrame, 3, 0.14, 0.82, -0.26, 0.032, 0.034, 0.66);
    this.setBoxInstance(gantryTiFrame, 4, 1.22, 0.82, -0.26, 0.032, 0.034, 0.66);
    // Twin diagonal aerospace gusset struts bracing the cantilever
    this.vA.set(0.14, 0.72, -0.45);
    this.qTmp.setFromAxisAngle(this.xAxisVec, 0.68);
    this.vScale.set(0.022, 0.24, 0.022);
    this.mInst.compose(this.vA, this.qTmp, this.vScale);
    gantryTiFrame.setMatrixAt(5, this.mInst);

    this.vA.set(1.22, 0.72, -0.45);
    this.mInst.compose(this.vA, this.qTmp, this.vScale);
    gantryTiFrame.setMatrixAt(6, this.mInst);
    gantryTiFrame.instanceMatrix.needsUpdate = true;
    visionGantryRoot.add(gantryTiFrame);

    // Anodized Cobalt Gantry Rail End-Caps & Column Base Flanges (1 InstancedMesh!)
    const gantryCobaltCaps = new THREE.InstancedMesh(unitBoxGeo, cobaltMat, 4);
    this.setBoxInstance(gantryCobaltCaps, 0, 0.14, 0.012, -0.58, 0.064, 0.024, 0.064);
    this.setBoxInstance(gantryCobaltCaps, 1, 1.22, 0.012, -0.58, 0.064, 0.024, 0.064);
    this.setBoxInstance(gantryCobaltCaps, 2, 0.14, 0.82, 0.075, 0.038, 0.040, 0.022);
    this.setBoxInstance(gantryCobaltCaps, 3, 1.22, 0.82, 0.075, 0.038, 0.040, 0.022);
    gantryCobaltCaps.instanceMatrix.needsUpdate = true;
    visionGantryRoot.add(gantryCobaltCaps);

    // Moving Z-Axis Cross-Bridge Beam spanning X = 0.14 .. 1.22 at Y = 0.785
    this.visionBridgeGroup = new THREE.Group();
    this.visionBridgeGroup.position.set(0, 0.785, -0.22);
    visionGantryRoot.add(this.visionBridgeGroup);

    const bridgeRailMain = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.12, 0.034, 0.044)),
      tiMat
    );
    bridgeRailMain.position.set(0.68, 0, 0);
    bridgeRailMain.castShadow = true;
    this.visionBridgeGroup.add(bridgeRailMain);

    const bridgeLinearTrack = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.04, 0.010, 0.052)),
      obsidianMat
    );
    bridgeLinearTrack.position.set(0.68, -0.014, 0);
    this.visionBridgeGroup.add(bridgeLinearTrack);

    const bridgeLedStrip = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.98, 0.008, 0.008)),
      this.amrStatusMat
    );
    bridgeLedStrip.position.set(0.68, 0.004, 0.025);
    this.visionBridgeGroup.add(bridgeLedStrip);

    const truckGeo = this.trackGeo(new THREE.BoxGeometry(0.054, 0.052, 0.088));
    const truckL = new THREE.Mesh(truckGeo, cobaltMat);
    truckL.position.set(0.14, 0.02, 0);
    this.visionBridgeGroup.add(truckL);
    const truckR = new THREE.Mesh(truckGeo, cobaltMat);
    truckR.position.set(1.22, 0.02, 0);
    this.visionBridgeGroup.add(truckR);

    // Motorized X-Axis Stereoscopic Dual-Lens Machine-Vision Camera Pod
    this.visionPodGroup = new THREE.Group();
    this.visionPodGroup.position.set(0.64, -0.056, 0);
    this.visionBridgeGroup.add(this.visionPodGroup);

    const podHousing = new THREE.Mesh(
      this.trackGeo(createRoundedChassisGeometry(0.18, 0.092, 0.064, 0.018)),
      obsidianMat
    );
    podHousing.position.y = -0.032;
    podHousing.castShadow = true;
    this.visionPodGroup.add(podHousing);

    const podTopCap = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.16, 0.014, 0.074)),
      cobaltMat
    );
    podTopCap.position.y = 0.036;
    this.visionPodGroup.add(podTopCap);

    // Twin Angled Sculpted Stereoscopic Telecentric Lenses + Coaxial Ring-Lights
    this.visionRingLightMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 1.45,
        roughness: 0.15,
      })
    );
    const lensBarrelGeo = this.trackGeo(createTelecentricLensGeometry());
    const ringLightGeo = this.trackGeo(new THREE.TorusGeometry(0.021, 0.0038, 8, 22));
    ringLightGeo.rotateX(Math.PI / 2);
    const frontGlassGeo = this.trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.004, 16));

    for (const side of [-1, 1]) {
      const lensHolder = new THREE.Group();
      lensHolder.position.set(side * 0.046, -0.032, 0);
      lensHolder.rotation.z = side * -0.09;

      const barrel = new THREE.Mesh(lensBarrelGeo, tiMat);
      barrel.rotation.x = Math.PI;
      barrel.castShadow = true;
      lensHolder.add(barrel);

      const glass = new THREE.Mesh(frontGlassGeo, sapphireLensMat);
      glass.position.y = -0.080;
      lensHolder.add(glass);

      const ringLight = new THREE.Mesh(ringLightGeo, this.visionRingLightMat);
      ringLight.position.y = -0.078;
      lensHolder.add(ringLight);

      this.visionPodGroup.add(lensHolder);
    }

    // Dual Translucent Stereoscopic Optical Laser Scan Cones projecting down onto Wafer
    this.visionConeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#10b981',
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const scanConeGeo = this.trackGeo(new THREE.ConeGeometry(0.078, 1.0, 20, 1, true));
    scanConeGeo.translate(0, -0.5, 0);

    this.visionConeLeft = new THREE.Mesh(scanConeGeo, this.visionConeMat);
    this.visionConeLeft.position.set(-0.044, -0.105, 0);
    this.visionConeLeft.rotation.z = 0.06;
    this.visionPodGroup.add(this.visionConeLeft);

    this.visionConeRight = new THREE.Mesh(scanConeGeo, this.visionConeMat);
    this.visionConeRight.position.set(0.044, -0.105, 0);
    this.visionConeRight.rotation.z = -0.06;
    this.visionPodGroup.add(this.visionConeRight);

    // Projected Emerald/Cyan Optical Verification Crosshairs & Sweeping Laser Scanline on Wafer
    this.visionCrosshairGroup = new THREE.Group();
    this.visionCrosshairGroup.position.set(0.64, 0.046, -0.22);
    visionGantryRoot.add(this.visionCrosshairGroup);

    this.visionCrosshairMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 1.55,
        roughness: 0.16,
        transparent: true,
        opacity: 0.92,
      })
    );
    this.visionCrosshairOuter = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.078, 0.0036, 8, 36)),
      this.visionCrosshairMat
    );
    this.visionCrosshairOuter.rotation.x = Math.PI / 2;
    this.visionCrosshairGroup.add(this.visionCrosshairOuter);

    this.visionCrosshairInner = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.044, 0.0028, 8, 28, Math.PI * 1.55)),
      this.visionCrosshairMat
    );
    this.visionCrosshairInner.rotation.x = Math.PI / 2;
    this.visionCrosshairGroup.add(this.visionCrosshairInner);

    // 4 Orthogonal Precision Crosshair Hairline Ticks (1 InstancedMesh!)
    const crosshairTicks = new THREE.InstancedMesh(unitBoxGeo, this.visionCrosshairMat, 4);
    this.setBoxInstance(crosshairTicks, 0, 0.062, 0.002, 0, 0.044, 0.0028, 0.0042);
    this.setBoxInstance(crosshairTicks, 1, -0.062, 0.002, 0, 0.044, 0.0028, 0.0042);
    this.setBoxInstance(crosshairTicks, 2, 0, 0.002, 0.062, 0.0042, 0.0028, 0.044);
    this.setBoxInstance(crosshairTicks, 3, 0, 0.002, -0.062, 0.0042, 0.0028, 0.044);
    crosshairTicks.instanceMatrix.needsUpdate = true;
    this.visionCrosshairGroup.add(crosshairTicks);

    // Sweeping Optical Metrology Laser Scanline
    this.visionScanLine = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.145, 0.0032, 0.0048)),
      this.visionCrosshairMat
    );
    this.visionScanLine.position.y = 0.004;
    this.visionCrosshairGroup.add(this.visionScanLine);

    this.root.add(visionGantryRoot);

    // =======================================================================
    // 4. ILLUMINATED PRECISION CLEANROOM BELT CONVEYOR + 4 WORKPIECES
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

    // Conveyor Optical Metrology Gate Arch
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
    // 5. SECONDARY NON-HUMAN ACTOR B: TWIN AUTOMATED ISO-15066 LASER CURTAIN
    //    EMITTER PILLARS + HORIZONTAL BEAM BARS + FRESNEL SAFETY CURTAINS
    // =======================================================================
    const curtainGroup = new THREE.Group();
    curtainGroup.name = 'iso-15066-safety-curtain';
    this.curtainMat = createIsoSafetyCurtainMaterial();
    this.registry.track(this.curtainMat);

    // Twin Floor-Mounted Automated ISO-15066 Laser Curtain Emitter Towers flanking the AMR Dock!
    // Grounded at (-0.08, -0.76, -0.70) and (0.62, -0.76, -0.70), framing AMR-07 with ZERO overlap on Monitor!
    const dockingPillarBodies = new THREE.InstancedMesh(unitBoxGeo, obsidianMat, 4);
    dockingPillarBodies.castShadow = true;
    this.setBoxInstance(dockingPillarBodies, 0, -0.08, -0.04, -0.70, 0.046, 1.44, 0.050);
    this.setBoxInstance(dockingPillarBodies, 1, 0.62, -0.04, -0.70, 0.046, 1.44, 0.050);
    this.setBoxInstance(dockingPillarBodies, 2, -0.08, -0.742, -0.70, 0.11, 0.036, 0.11);
    this.setBoxInstance(dockingPillarBodies, 3, 0.62, -0.742, -0.70, 0.11, 0.036, 0.11);
    dockingPillarBodies.instanceMatrix.needsUpdate = true;
    curtainGroup.add(dockingPillarBodies);

    // High-Visibility Industrial Safety-Amber Extruded Trim Sleeves on Twin Docking Pillars
    const pillarSafetyTrim = new THREE.InstancedMesh(unitBoxGeo, safetyTrimMat, 4);
    this.setBoxInstance(pillarSafetyTrim, 0, -0.104, 0.24, -0.70, 0.010, 0.76, 0.040);
    this.setBoxInstance(pillarSafetyTrim, 1, 0.644, 0.24, -0.70, 0.010, 0.76, 0.040);
    this.setBoxInstance(pillarSafetyTrim, 2, -0.08, 0.675, -0.70, 0.054, 0.022, 0.056);
    this.setBoxInstance(pillarSafetyTrim, 3, 0.62, 0.675, -0.70, 0.054, 0.022, 0.056);
    pillarSafetyTrim.instanceMatrix.needsUpdate = true;
    curtainGroup.add(pillarSafetyTrim);

    // 40 Glowing Optical Emitter Diode Lenses across ALL 5 ISO-15066 Curtain Pillars (1 InstancedMesh!)
    this.pillarDiodeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#0ea5e9',
        emissiveIntensity: 1.35,
        roughness: 0.16,
      })
    );
    const diodeGeo = this.trackGeo(new THREE.SphereGeometry(0.0072, 8, 8));
    const pillarDiodesInst = new THREE.InstancedMesh(
      diodeGeo,
      this.pillarDiodeMat,
      PILLAR_DIODE_ROWS * 5
    );
    let dIdx = 0;
    const diodePillars: ReadonlyArray<readonly [number, number, number, number]> = [
      [-0.055, 0.08, -0.70, 0.068], // Left AMR docking emitter tower (inward +X face)
      [0.595, 0.08, -0.70, 0.068],  // Right AMR docking receiver tower (inward -X face)
      [-0.462, 0.10, -0.562, 0.062], // Rear-left table stanchion
      [1.182, 0.10, -0.562, 0.062],  // Rear-right table stanchion
      [-0.462, 0.10, 0.562, 0.062],  // Front-left table stanchion
    ];
    for (const [px, yStart, pz, yStep] of diodePillars) {
      for (let r = 0; r < PILLAR_DIODE_ROWS; r++) {
        this.vA.set(px, yStart + r * yStep, pz);
        this.vScale.set(1, 1, 1);
        this.mInst.compose(this.vA, this.qIdent, this.vScale);
        pillarDiodesInst.setMatrixAt(dIdx++, this.mInst);
      }
    }
    pillarDiodesInst.instanceMatrix.needsUpdate = true;
    curtainGroup.add(pillarDiodesInst);

    // Translucent NormalBlending Fresnel Laser Curtain Planes (Back, Left, & AMR Docking Aperture!)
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

    const dockApertureCurtain = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(0.68, 0.56)),
      this.curtainMat
    );
    dockApertureCurtain.position.set(0.27, 0.34, -0.70);
    curtainGroup.add(dockApertureCurtain);

    // 20 Crisp Physical Glowing Horizontal ISO-15066 Safety Laser Beams (1 InstancedMesh = 1 draw call!)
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
      LASER_BAR_ROWS * 4
    );
    let bIdx = 0;
    for (let r = 0; r < LASER_BAR_ROWS; r++) {
      const yBeam = 0.11 + r * 0.105;
      // Back perimeter laser bar (z = -0.575, length 1.66 along X)
      this.vA.set(0.36, yBeam, -0.575);
      this.vScale.set(1, 1.66, 1);
      this.mInst.compose(this.vA, this.qRot90Z, this.vScale);
      this.laserBarsInstanced.setMatrixAt(bIdx++, this.mInst);

      // Left perimeter laser bar (x = -0.475, length 1.14 along Z)
      this.vA.set(-0.475, yBeam, 0.0);
      this.vScale.set(1, 1.14, 1);
      this.mInst.compose(this.vA, this.qRot90X, this.vScale);
      this.laserBarsInstanced.setMatrixAt(bIdx++, this.mInst);

      // Right perimeter low safety laser bar (x = 1.195, length 1.14 along Z)
      this.vA.set(1.195, Math.min(0.24, yBeam * 0.65), 0.0);
      this.vScale.set(1, 1.14, 1);
      this.mInst.compose(this.vA, this.qRot90X, this.vScale);
      this.laserBarsInstanced.setMatrixAt(bIdx++, this.mInst);

      // Twin AMR Docking Aperture horizontal safety beams (x = -0.08 .. +0.62, z = -0.70)
      this.vA.set(0.27, 0.10 + r * 0.115, -0.70);
      this.vScale.set(1, 0.68, 1);
      this.mInst.compose(this.vA, this.qRot90Z, this.vScale);
      this.laserBarsInstanced.setMatrixAt(bIdx++, this.mInst);
    }
    this.laserBarsInstanced.instanceMatrix.needsUpdate = true;
    curtainGroup.add(this.laserBarsInstanced);

    // 5 Glowing 360-deg Tri-Color Stack-Light Beacons atop ALL 5 Safety-Curtain Pillars (1 InstancedMesh!)
    this.stanchionBeaconMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 1.25,
        roughness: 0.18,
      })
    );
    const beaconGeo = this.trackGeo(new THREE.CylinderGeometry(0.024, 0.026, 0.052, 16));
    const beaconsInst = new THREE.InstancedMesh(beaconGeo, this.stanchionBeaconMat, 5);
    const beaconCoords: ReadonlyArray<readonly [number, number, number]> = [
      [-0.48, 0.646, -0.58],
      [1.20, 0.646, -0.58],
      [-0.48, 0.646, 0.58],
      [-0.08, 0.712, -0.70],
      [0.62, 0.712, -0.70],
    ];
    beaconCoords.forEach(([bx, by, bz], idx) => {
      this.vA.set(bx, by, bz);
      this.vScale.set(1, 1, 1);
      this.mInst.compose(this.vA, this.qIdent, this.vScale);
      beaconsInst.setMatrixAt(idx, this.mInst);
    });
    beaconsInst.instanceMatrix.needsUpdate = true;
    curtainGroup.add(beaconsInst);

    this.root.add(curtainGroup);

    // =======================================================================
    // 6. EMERALD SUB-0.02mm REPEATABILITY VERIFIED CROWN (Phase 4)
    // =======================================================================
    this.qcCrownGroup = new THREE.Group();
    this.qcCrownGroup.name = 'qc-verified-crown';
    this.qcCrownGroup.position.set(0.32, 0.96, 0.0);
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

    // Initialize AMR geometry instances & telemetry textures for Frame 0
    this.updateAmrScissorGeometry(0.90, 0, 0);
    drawMonitorTelemetry(
      this.monitorCanvas.ctx,
      this.monitorCanvas.texture,
      'conveyor_feed',
      150,
      920,
      0.02,
      42,
      270
    );
    drawAmrDisplayScreen(
      this.amrScreenCanvas.ctx,
      this.amrScreenCanvas.texture,
      'conveyor_feed',
      'feed_dock',
      270
    );
  }

  private setBoxInstance(
    inst: THREE.InstancedMesh,
    index: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number
  ): void {
    this.vA.set(x, y, z);
    this.vScale.set(sx, sy, sz);
    this.mInst.compose(this.vA, this.qIdent, this.vScale);
    inst.setMatrixAt(index, this.mInst);
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    return this.registry.track(geo);
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    return this.registry.track(mat);
  }

  private updateAmrScissorGeometry(
    liftNorm: number,
    wheelAngleRad: number,
    rollerSpinRad: number
  ): void {
    const baseY = 0.515;
    const liftSpan = 0.28 + Math.max(0, Math.min(1, liftNorm)) * 0.26;
    const topY = baseY + liftSpan;
    const halfStageH = liftSpan * 0.5;
    const armSpanX = 0.33;
    const barLen = Math.hypot(armSpanX, halfStageH);
    const angle = Math.atan2(halfStageH, armSpanX);

    // Update 4 cleanroom drive wheels (spinning smoothly along travel)
    this.qTmp.setFromAxisAngle(this.xAxisVec, wheelAngleRad);
    this.vScale.set(1, 1, 1);
    const wheelOffsets: ReadonlyArray<readonly [number, number]> = [
      [-0.225, -0.14],
      [0.225, -0.14],
      [-0.225, 0.14],
      [0.225, 0.14],
    ];
    for (let i = 0; i < 4; i++) {
      this.vA.set(wheelOffsets[i][0], 0.055, wheelOffsets[i][1]);
      this.mInst.compose(this.vA, this.qTmp, this.vScale);
      this.amrWheelsInstanced.setMatrixAt(i, this.mInst);
    }
    this.amrWheelsInstanced.instanceMatrix.needsUpdate = true;

    // Update 8 brushed-titanium dual-stage X-scissor arms (2 sides x 2 stages x 2 crossed bars)
    let armIdx = 0;
    for (const sideZ of [-0.125, 0.125]) {
      for (let stage = 0; stage < 2; stage++) {
        const yMid = baseY + (stage + 0.5) * halfStageH;
        // Forward-slanted arm (+angle)
        this.vA.set(0, yMid, sideZ - 0.008);
        this.qTmp.setFromAxisAngle(this.zAxisVec, angle);
        this.vScale.set(barLen, 0.022, 0.014);
        this.mInst.compose(this.vA, this.qTmp, this.vScale);
        this.amrScissorArmsInstanced.setMatrixAt(armIdx++, this.mInst);

        // Counter-slanted arm (-angle)
        this.vA.set(0, yMid, sideZ + 0.008);
        this.qTmp.setFromAxisAngle(this.zAxisVec, -angle);
        this.mInst.compose(this.vA, this.qTmp, this.vScale);
        this.amrScissorArmsInstanced.setMatrixAt(armIdx++, this.mInst);
      }
    }
    this.amrScissorArmsInstanced.instanceMatrix.needsUpdate = true;

    // Update 6 horizontal anodized-cobalt cross-axle pivot pins
    const pinPositions: ReadonlyArray<readonly [number, number]> = [
      [0, baseY + halfStageH * 0.5],
      [0, baseY + halfStageH * 1.5],
      [-armSpanX * 0.48, baseY + halfStageH],
      [armSpanX * 0.48, baseY + halfStageH],
      [-armSpanX * 0.48, topY - 0.012],
      [armSpanX * 0.48, topY - 0.012],
    ];
    this.vScale.set(0.018, 0.285, 0.018);
    for (let p = 0; p < pinPositions.length; p++) {
      this.vA.set(pinPositions[p][0], pinPositions[p][1], 0);
      this.mInst.compose(this.vA, this.qRot90X, this.vScale);
      this.amrScissorPinsInstanced.setMatrixAt(p, this.mInst);
    }
    this.amrScissorPinsInstanced.instanceMatrix.needsUpdate = true;

    // Central telescoping ball-screw lift actuator column
    this.amrBallScrewCol.position.set(0, baseY + liftSpan * 0.5, 0);
    this.amrBallScrewCol.scale.set(1, liftSpan, 1);

    // Elevate motorized wafer-pallet carriage deck & FOUP cassette cleanly
    this.amrCarriageGroup.position.y = topY;

    // Spin 6 motorized stainless transfer rollers atop carriage bed
    this.qTmp2.setFromAxisAngle(this.xAxisVec, rollerSpinRad);
    this.vScale.set(1, 1, 1);
    for (let r = 0; r < AMR_ROLLER_COUNT; r++) {
      const zOff = -0.115 + (r / (AMR_ROLLER_COUNT - 1)) * 0.23;
      this.vA.set(0, 0.080, zOff);
      this.mInst.compose(this.vA, this.qTmp2, this.vScale);
      this.amrRollersInstanced.setMatrixAt(r, this.mInst);
    }
    this.amrRollersInstanced.instanceMatrix.needsUpdate = true;
  }

  public setLightingMode(mode: CleanroomLightingMode): void {
    this.lightingMode = mode;
    this.monitorMat.emissiveIntensity = mode === 'nightshift' ? 1.2 : 0.95;
    this.amrScreenMat.emissiveIntensity = mode === 'nightshift' ? 1.3 : 1.05;
  }

  public applyActivity(
    state: RoboticsActivityState,
    elapsedSec: number,
    tcpWorldThree: THREE.Vector3,
    peakUtilPct: number
  ): void {
    const nightBoost = this.lightingMode === 'nightshift' ? 1.35 : 1.0;

    // Resolve phase accent color once (zero allocation)
    if (state.phaseId === 'iso_safe_guard') {
      this.tmpCol.copy(this.amberCol);
    } else if (state.phaseId === 'qc_pass') {
      this.tmpCol.copy(this.emeraldCol);
    } else if (state.phaseId === 'six_dof_pick') {
      this.tmpCol.copy(this.cobaltCol);
    } else {
      this.tmpCol.copy(this.cyanCol);
    }

    // 1. Update Primary Non-Human Actor: Autonomous AMR-07 Wafer-Pallet Shuttle & Scissor Lift
    const amr = state.amrShuttle;
    this.amrRoot.position.set(amr.posX, -0.76, amr.posZ);
    this.updateAmrScissorGeometry(amr.scissorLiftHeight, amr.wheelAngleRad, amr.rollerSpinRad);

    this.amrLidarLeft.rotation.y = amr.lidarSweepRad;
    this.amrLidarRight.rotation.y = -amr.lidarSweepRad;
    this.amrDeckLidarLeft.rotation.y = amr.lidarSweepRad * 1.3;
    this.amrDeckLidarRight.rotation.y = -amr.lidarSweepRad * 1.3;

    this.amrStatusMat.color.copy(this.tmpCol);
    this.amrStatusMat.emissive.copy(this.tmpCol);
    this.amrStatusMat.emissiveIntensity = (0.8 + amr.statusGlow * 0.85) * nightBoost;

    this.amrFloorFanMat.color.copy(this.tmpCol);
    this.amrFloorFanMat.opacity =
      state.phaseId === 'iso_safe_guard'
        ? 0.28 + 0.16 * Math.sin(elapsedSec * 7.5)
        : 0.18 + 0.08 * amr.dockProgress;

    this.amrFoupWaferMat.color.copy(
      state.phaseId === 'qc_pass' ? this.emeraldCol : this.cyanCol
    );
    this.amrFoupWaferMat.emissive.copy(this.amrFoupWaferMat.color);
    this.amrFoupWaferMat.emissiveIntensity =
      (state.phaseId === 'qc_pass' ? 1.35 : 0.85) * nightBoost;

    // Optical wafer-handoff transfer link (AMR FOUP deck <-> Conveyor Infeed or Place Nest)
    if (amr.handoffBeamStrength > 0.06) {
      const deckWorldY = -0.76 + this.amrCarriageGroup.position.y + 0.18;
      this.vA.set(amr.posX, deckWorldY, amr.posZ + 0.14);
      if (state.phaseId === 'qc_pass') {
        this.vB.set(0.44, 0.04, -0.28);
      } else {
        this.vB.set(CONVEYOR_X, CONVEYOR_TOP_Y + 0.03, -0.34);
      }
      this.vDir.subVectors(this.vB, this.vA);
      const dist = this.vDir.length();
      if (dist > 0.02) {
        this.amrHandoffBeam.visible = true;
        this.vMid.addVectors(this.vA, this.vB).multiplyScalar(0.5);
        this.amrHandoffBeam.position.copy(this.vMid);
        this.vDir.divideScalar(dist);
        this.qTmp.setFromUnitVectors(this.upVec, this.vDir);
        this.amrHandoffBeam.quaternion.copy(this.qTmp);
        this.amrHandoffBeam.scale.set(1, dist, 1);
        this.amrHandoffBeamMat.color.copy(
          state.phaseId === 'qc_pass' ? this.emeraldCol : this.cyanCol
        );
        this.amrHandoffBeamMat.opacity =
          amr.handoffBeamStrength * (0.45 + 0.22 * Math.sin(elapsedSec * 8.0));
      }
    } else {
      this.amrHandoffBeam.visible = false;
    }

    // 2. Update Secondary Actor A: Overhead Machine-Vision Optical Inspection Gantry
    const vg = state.visionGantry;
    const clampedZ = Math.max(-0.32, Math.min(0.04, vg.carriageZ));
    const clampedX = Math.max(0.32, Math.min(0.96, vg.carriageX));
    this.visionBridgeGroup.position.z = clampedZ;
    this.visionPodGroup.position.x = clampedX;

    const visionCol =
      state.phaseId === 'qc_pass'
        ? this.emeraldCol
        : state.phaseId === 'iso_safe_guard'
          ? this.amberBrightCol
          : this.cyanCol;

    this.visionRingLightMat.color.copy(visionCol);
    this.visionRingLightMat.emissive.copy(visionCol);
    this.visionRingLightMat.emissiveIntensity = (0.85 + vg.cameraFocusGlow * 0.95) * nightBoost;

    // Dynamically adjust scan cone height & crosshair floor plane (Place Nest y=0.042 vs Conveyor y=0.092)
    const targetPlaneY = clampedX > 0.68 ? CONVEYOR_TOP_Y + 0.022 : 0.036;
    const podLensWorldY = 0.785 - 0.056 - 0.105;
    const coneHeight = Math.max(0.25, podLensWorldY - targetPlaneY);
    this.visionConeLeft.scale.set(1, coneHeight, 1);
    this.visionConeRight.scale.set(1, coneHeight, 1);
    this.visionConeMat.color.copy(visionCol);
    this.visionConeMat.opacity =
      (0.08 + vg.crosshairIntensity * 0.14) * (0.85 + 0.15 * Math.sin(elapsedSec * 5.2));

    this.visionCrosshairGroup.position.set(clampedX, targetPlaneY, clampedZ);
    this.visionCrosshairOuter.rotation.z = vg.crosshairSpinRad;
    this.visionCrosshairInner.rotation.z = -vg.crosshairSpinRad * 1.45;
    this.visionScanLine.position.z = vg.scanSweepOffset * 0.054;
    const chScale = 0.88 + vg.crosshairIntensity * 0.18;
    this.visionCrosshairGroup.scale.setScalar(chScale);
    this.visionCrosshairMat.color.copy(visionCol);
    this.visionCrosshairMat.emissive.copy(visionCol);
    this.visionCrosshairMat.emissiveIntensity = (0.85 + vg.crosshairIntensity * 0.95) * nightBoost;
    this.visionCrosshairMat.opacity = Math.min(0.96, 0.35 + vg.crosshairIntensity * 0.60);

    // 3. Update Conveyor Rollers, 14 Instanced Belt Slats, 4 Precision Workpieces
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

    // 4. Laser Metrology Target Ring & Dynamic Closed-Loop TCP Telemetry Laser Link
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

    // 5. Secondary Actor B: Twin Automated ISO-15066 Laser Curtain Pillars, Beam Bars & Beacons
    const sc = state.safetyCurtain;
    this.curtainMat.uniforms.uTime.value = elapsedSec;
    this.curtainMat.uniforms.uAlertMix.value = sc.alertMix;
    this.curtainMat.uniforms.uOpacity.value = sc.opacity * (this.lightingMode === 'nightshift' ? 1.2 : 1.0);

    this.laserBarsMat.color.copy(this.cyanCol).lerp(this.amberCol, sc.alertMix);
    this.laserBarsMat.emissive.copy(this.cyanCol).lerp(this.amberBrightCol, sc.alertMix);
    this.laserBarsMat.emissiveIntensity = (0.45 + sc.alertMix * 1.45) * (0.8 + 0.2 * sc.beaconPulse) * nightBoost;
    this.laserBarsMat.opacity = Math.min(0.95, 0.14 + sc.alertMix * 0.78);

    this.pillarDiodeMat.color.copy(this.emeraldCol).lerp(this.amberBrightCol, sc.alertMix);
    this.pillarDiodeMat.emissive.copy(this.pillarDiodeMat.color);
    this.pillarDiodeMat.emissiveIntensity = (0.95 + sc.beaconPulse * 0.95) * nightBoost;

    this.boothHeaderMat.color.copy(this.tmpCol);
    this.boothHeaderMat.emissive.copy(this.tmpCol);
    this.boothHeaderMat.emissiveIntensity = (0.85 + sc.beaconPulse * 0.65) * nightBoost;

    this.guideRailMat.color.copy(this.tmpCol);
    this.guideRailMat.emissive.copy(this.tmpCol);
    this.guideRailMat.emissiveIntensity = (0.65 + amr.dockProgress * 0.55) * nightBoost;

    this.beltGuideMat.color.copy(this.tmpCol);
    this.beltGuideMat.emissive.copy(this.tmpCol);
    this.beltGuideMat.emissiveIntensity = (0.75 + 0.45 * sc.beaconPulse) * nightBoost;

    this.stanchionBeaconMat.color.copy(
      sc.alertMix > 0.35 ? this.amberCol : this.emeraldCol
    );
    this.stanchionBeaconMat.emissive.copy(this.stanchionBeaconMat.color);
    this.stanchionBeaconMat.emissiveIntensity = (0.85 + sc.beaconPulse * 1.15) * nightBoost;

    // 6. Emerald Sub-0.02mm Repeatability Verified Crown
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

    // 7. Throttled Procedural CanvasTexture Redraws (Zero per-frame canvas thrash!)
    const liftMm = Math.round(amr.scissorLiftHeight * 280);
    const monitorSig = `${state.phaseId}|${Math.round(state.isoForceLimitN)}|${Math.round(peakUtilPct / 5)}|${Math.round(liftMm / 20)}`;
    if (monitorSig !== this.lastMonitorSig) {
      this.lastMonitorSig = monitorSig;
      drawMonitorTelemetry(
        this.monitorCanvas.ctx,
        this.monitorCanvas.texture,
        state.phaseId,
        state.isoForceLimitN,
        state.safeSpeedMmS,
        crown.repeatabilityMm,
        peakUtilPct,
        liftMm
      );
    }

    const amrSig = `${state.phaseId}|${amr.mode}|${Math.round(liftMm / 15)}`;
    if (amrSig !== this.lastAmrScreenSig) {
      this.lastAmrScreenSig = amrSig;
      drawAmrDisplayScreen(
        this.amrScreenCanvas.ctx,
        this.amrScreenCanvas.texture,
        state.phaseId,
        amr.mode,
        liftMm
      );
    }
  }

  public dispose(): void {
    this.registry.disposeAll();
  }
}
