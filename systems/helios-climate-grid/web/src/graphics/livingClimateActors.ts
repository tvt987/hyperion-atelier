import * as THREE from 'three';
import { DisposableRegistry } from './proceduralPbrFoundry';
import {
  HELIPAD_CENTER_X,
  HELIPAD_CENTER_Z,
  HELIPAD_DECK_TOP_Y,
  HVDC_W2W_LANDING_X,
  HVDC_W2W_LANDING_Y,
  HVDC_W2W_LANDING_Z,
  type ClimateActivityPhase,
  type ClimateChoreographySnapshot,
  type HapiGuidanceMode,
  type HelipadRingColorMode,
} from '../engines/climateActivityDirector';

export interface LivingClimateActorsOptions {
  readonly hvdcGroup: THREE.Group;
  readonly offshoreGroup: THREE.Group;
  readonly hvdcWorldPos: THREE.Vector3;
  readonly registry: DisposableRegistry;
}

interface CollectorPathEntry {
  curve: THREE.CatmullRomCurve3;
  mesh: THREE.Mesh;
}

const CRANE_BASE_X = 0.28;
const CRANE_BASE_Y = 3.96;
const CRANE_BASE_Z = 2.72;
const CRANE_MAIN_BOOM_LEN = 2.65;
const CRANE_KNUCKLE_JIB_LEN = 2.05;

const SOV_GANGWAY_PIVOT_LOCAL_X = 0.0;
const SOV_GANGWAY_PIVOT_LOCAL_Y = 2.42;
const SOV_GANGWAY_PIVOT_LOCAL_Z = -0.52;
const SOV_GANGWAY_BASE_LEN = 2.25;

/** Normalize ExtrudeGeometry UVs cleanly to eliminate stretching. */
function normalizeBoxUVs(geo: THREE.BufferGeometry, scale = 0.35): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getZ(i) + pos.getX(i) * 0.4) * scale + 0.5, pos.getY(i) * scale + 0.5);
  }
  uv.needsUpdate = true;
}

/** Creates a high-contrast procedural offshore 'H' Helipad CanvasTexture (512x512). */
function createHelipadCanvasTexture(reg: DisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Non-slip dark emerald-slate marine helideck surface
    const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
    grad.addColorStop(0, '#134e4a');
    grad.addColorStop(0.7, '#0f3d3e');
    grad.addColorStop(1, '#0b2930');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle non-slip deck grid seams
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 2;
    for (let i = 32; i < 512; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Outer white safety perimeter ring
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(256, 256, 232, 0, Math.PI * 2);
    ctx.stroke();

    // High-visibility ICAO yellow Touchdown/Positioning Marking (TD/PM) aiming circle
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(256, 256, 174, 0, Math.PI * 2);
    ctx.stroke();

    // Bold crisp white 'H' offshore helipad marking
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(172, 152, 34, 208);
    ctx.fillRect(306, 152, 34, 208);
    ctx.fillRect(172, 238, 168, 36);

    // Stencil deck rating & identifier
    ctx.fillStyle = '#fef08a';
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('12t  HELIOS-01', 256, 114);
    ctx.fillStyle = '#99f6e4';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText('HVDC DECK', 256, 420);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  reg.track(tex);
  return tex;
}

/** Creates a softly feathered gradient alpha texture for aerodynamic amber gale wind streaks. */
function createWindStreakTexture(reg: DisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 32);
    const hGrad = ctx.createLinearGradient(0, 0, 128, 0);
    hGrad.addColorStop(0.0, 'rgba(251, 191, 36, 0.0)');
    hGrad.addColorStop(0.25, 'rgba(251, 191, 36, 0.85)');
    hGrad.addColorStop(0.72, 'rgba(254, 243, 199, 1.0)');
    hGrad.addColorStop(1.0, 'rgba(245, 158, 11, 0.0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 8, 128, 16);

    // Soft core filament
    const coreGrad = ctx.createLinearGradient(0, 0, 128, 0);
    coreGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
    coreGrad.addColorStop(0.55, 'rgba(255, 251, 235, 0.95)');
    coreGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(0, 13, 128, 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  reg.track(tex);
  return tex;
}

/** Creates a feathered whitewater foam texture for the Autonomous SOV twin stern wake ribbons. */
function createWakeFoamTexture(reg: DisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);

    // Longitudinal wake taper (bright turbulent wash near azimuth thrusters -> soft seafoam fade astern)
    const lenGrad = ctx.createLinearGradient(0, 0, 256, 0);
    lenGrad.addColorStop(0.0, 'rgba(224, 247, 250, 0.92)');
    lenGrad.addColorStop(0.24, 'rgba(186, 230, 253, 0.72)');
    lenGrad.addColorStop(0.65, 'rgba(125, 211, 252, 0.34)');
    lenGrad.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');

    // Transverse feathered crest mask
    for (let y = 0; y < 64; y++) {
      const ny = (y / 63) * 2 - 1;
      const edgeFade = Math.max(0, 1 - ny * ny);
      ctx.globalAlpha = Math.pow(edgeFade, 1.35);
      ctx.fillStyle = lenGrad;
      ctx.fillRect(0, y, 256, 1);
    }

    // Crisp aerated whitewater foam eddies along centerline
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < 24; i++) {
      const fx = 10 + i * 9.5;
      const fy = 32 + Math.sin(i * 1.9) * 11;
      const rw = 10 + (i % 4) * 4;
      const rh = 3.5 + (i % 3) * 1.5;
      const alpha = Math.max(0.08, 0.72 * (1 - fx / 256));
      ctx.fillStyle = `rgba(248, 250, 252, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(fx, fy, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  reg.track(tex);
  return tex;
}

/** Renders the procedural illuminated SCADA Grid Inertia & Offshore Hardware Telemetry screen (512x320). */
function paintScadaConsoleCanvas(
  ctx: CanvasRenderingContext2D,
  phase: ClimateActivityPhase,
  windMs: number,
  parkMw: number,
  socPct: number,
): void {
  const w = 512;
  const h = 320;
  ctx.fillStyle = '#041122';
  ctx.fillRect(0, 0, w, h);

  // Subtle cyan SCADA telemetry grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 24; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 44);
    ctx.lineTo(x, h - 16);
    ctx.stroke();
  }
  for (let y = 56; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(w - 16, y);
    ctx.stroke();
  }

  // Top header bar
  ctx.fillStyle = '#09223c';
  ctx.fillRect(0, 0, w, 44);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('HELIOS SCADA // DOGGER BANK HVDC', 16, 28);

  const badgeCfg: Record<
    ClimateActivityPhase,
    { label: string; bg: string; fg: string; freq: string; deckStatus: string }
  > = {
    approach: {
      label: 'HAPI GLIDE ON',
      bg: '#065f46',
      fg: '#6ee7b7',
      freq: '50.01 Hz',
      deckStatus: 'CRANE: CLEAR  |  SOV: DP2 INBOUND',
    },
    touchdown: {
      label: 'W2W + PAD LOCK',
      bg: '#047857',
      fg: '#a7f3d0',
      freq: '50.00 Hz',
      deckStatus: 'CRANE: STOWED  |  SOV W2W: LOCKED',
    },
    gale_feather: {
      label: 'GALE 11 FEATHER',
      bg: '#92400e',
      fg: '#fde68a',
      freq: '49.94 Hz',
      deckStatus: 'CRANE: CRADLE  |  SOV: STAND-OFF',
    },
    clean_dispatch: {
      label: '100% CLEAN HVDC',
      bg: '#059669',
      fg: '#ecfdf5',
      freq: '50.00 Hz',
      deckStatus: 'CRANE: HOISTING  |  SOV W2W: LIVE',
    },
  };
  const cfg = badgeCfg[phase];
  ctx.fillStyle = cfg.bg;
  ctx.fillRect(328, 8, 170, 28);
  ctx.fillStyle = cfg.fg;
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(cfg.label, 413, 27);

  // KPI strip
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('GRID INERTIA', 18, 72);
  ctx.fillText('LIDAR INFLOW', 176, 72);
  ctx.fillText('HVDC EXPORT', 346, 72);

  ctx.fillStyle = phase === 'gale_feather' ? '#fbbf24' : '#34d399';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText(cfg.freq, 18, 102);

  const shownWind = phase === 'gale_feather' ? 28.4 : windMs;
  ctx.fillStyle = phase === 'gale_feather' ? '#f97316' : '#7dd3fc';
  ctx.fillText(`${shownWind.toFixed(1)} m/s`, 176, 102);

  const shownMw =
    phase === 'gale_feather'
      ? parkMw * 0.14
      : phase === 'clean_dispatch'
        ? parkMw * 1.18
        : parkMw;
  ctx.fillStyle = '#5eead4';
  ctx.fillText(`${shownMw.toFixed(0)} MW`, 346, 102);

  // Wind Forecast & Inertia Waveform Box
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 122, 290, 118);

  ctx.strokeStyle = phase === 'gale_feather' ? '#fbbf24' : '#2dd4bf';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i <= 28; i++) {
    const px = 26 + (i / 28) * 274;
    const amp = phase === 'gale_feather' ? 28 : 16;
    const base = phase === 'clean_dispatch' ? 166 : 186;
    const py =
      base -
      Math.sin(i * 0.42 + (phase === 'clean_dispatch' ? 1.0 : 0)) * amp -
      Math.cos(i * 0.19) * 10;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // 4x5 Offshore Turbine Array Status Matrix on right
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText('20-WTG ARRAY', 328, 138);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 5; c++) {
      const rx = 328 + c * 33;
      const ry = 148 + r * 23;
      ctx.fillStyle =
        phase === 'gale_feather'
          ? '#f59e0b'
          : phase === 'clean_dispatch'
            ? '#10b981'
            : '#2dd4bf';
      ctx.fillRect(rx, ry, 25, 16);
    }
  }

  // Bottom BESS SoC & Offshore Hardware Interlock ribbon
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText(`BESS ${socPct.toFixed(0)}%  |  ${cfg.deckStatus}`, 18, 272);

  ctx.fillStyle = '#0f2942';
  ctx.fillRect(18, 284, 476, 18);
  ctx.fillStyle = phase === 'gale_feather' ? '#f59e0b' : '#10b981';
  ctx.fillRect(18, 284, Math.max(24, (476 * Math.min(100, Math.max(10, socPct))) / 100), 18);
}

/**
 * Manages ALL Wave 21B Context-Authentic Non-Human Interactive Actors in the North Sea Offshore scene:
 *  - Upgraded glowing emerald-amber 'H' Helipad with Automated HAPI Optical Glide-Slope Beacon & HSL Masts
 *  - Illuminated SCADA Telemetry Mezzanine & Spinning Doppler LiDAR / 3-Cup Anemometer Weather Mast + Windsock
 *  - Primary Non-Human Actor: Articulated Offshore Knuckle-Boom Pedestal Crane (high-vis amber & slate,
 *    hydraulic luffing cylinders, knuckle jib, aviation beacon, gravity-stabilized hoist & HVDC spares pod)
 *  - Secondary Non-Human Actor: Autonomous DP2 Offshore Service Operation Vessel (SOV) with Ulstein X-BOW hull,
 *    panoramic bridge, spinning X-band radar, twin animated water wake ribbons & Active Motion-Compensated
 *    Walk-to-Work Gangway latching cleanly onto the HVDC starboard boat-landing reception frame!
 *  - Airbus H145 Twin-Rotor Offshore Maintenance Helicopter (coast-orange livery, flush skids, Fenestron tail)
 *  - 36 Luminous Cyan-Emerald HVDC Power Pulses, Amber Gale Wind Streaks & Emerald Net-Zero Grid Halo
 *
 * Strictly ZERO cartoon human figures, ZERO THREE.PointLight, ZERO per-frame allocations, complete dispose().
 */
export class LivingClimateActorsRig {
  private readonly hvdcGroup: THREE.Group;
  private readonly offshoreGroup: THREE.Group;
  private readonly hvdcWorldPos: THREE.Vector3;
  private readonly reg: DisposableRegistry;

  // Helipad, perimeter lights & Automated HAPI Optical Glide-Slope Beacon
  private readonly helipadGroup = new THREE.Group();
  private readonly helipadGlowRingMat: THREE.MeshBasicMaterial;
  private readonly helipadStrobeMat: THREE.MeshStandardMaterial;
  private readonly hapiLensEmeraldMat: THREE.MeshStandardMaterial;
  private readonly hapiLensAmberMat: THREE.MeshStandardMaterial;
  private readonly hapiGlideBeamEmeraldMat: THREE.MeshBasicMaterial;
  private readonly hapiGlideBeamAmberMat: THREE.MeshBasicMaterial;
  private readonly hapiBeamGroup = new THREE.Group();
  private readonly windsockPivot = new THREE.Group();

  // SCADA console screen + Spinning Doppler LiDAR / 3-Cup Anemometer Weather Mast
  private readonly scadaCanvas: HTMLCanvasElement;
  private readonly scadaCtx: CanvasRenderingContext2D | null;
  private readonly scadaTexture: THREE.CanvasTexture;
  private lastScadaSig = '';
  private readonly anemometerPivot = new THREE.Group();
  private readonly windVanePivot = new THREE.Group();
  private readonly lidarHeadPivot = new THREE.Group();
  private readonly lidarBeamMat: THREE.MeshBasicMaterial;
  private readonly lidarLensMat: THREE.MeshStandardMaterial;
  private anemometerAngle = 0;
  private lidarAngle = 0;

  // Primary Non-Human Actor: Articulated Offshore Knuckle-Boom Pedestal Crane
  private readonly craneRoot = new THREE.Group();
  private readonly craneTurretPivot = new THREE.Group();
  private readonly craneMainBoomPivot = new THREE.Group();
  private readonly craneKnucklePivot = new THREE.Group();
  private readonly craneHoistPivot = new THREE.Group();
  private readonly craneHoistCableMesh: THREE.Mesh;
  private readonly craneHookAssembly = new THREE.Group();
  private readonly craneCargoPodGroup = new THREE.Group();
  private readonly cranePistonLeftPivot = new THREE.Group();
  private readonly cranePistonRightPivot = new THREE.Group();
  private readonly cranePistonLeftRod: THREE.Mesh;
  private readonly cranePistonRightRod: THREE.Mesh;
  private readonly craneTipBeaconMat: THREE.MeshStandardMaterial;

  // Starboard HVDC Walk-to-Work Boat-Landing Reception Beacon
  private readonly w2wTargetBeaconMat: THREE.MeshStandardMaterial;

  // Secondary Non-Human Actor: Autonomous DP2 Offshore Service Operation Vessel (SOV)
  private readonly sovRoot = new THREE.Group();
  private readonly sovRadarPivot = new THREE.Group();
  private readonly sovGangwayTurret = new THREE.Group();
  private readonly sovGangwayLuff = new THREE.Group();
  private readonly sovGangwayTelescope = new THREE.Group();
  private readonly sovGangwayLedMat: THREE.MeshStandardMaterial;
  private readonly sovDp2BeaconMat: THREE.MeshStandardMaterial;
  private readonly sovWakeMat: THREE.MeshBasicMaterial;
  private readonly sovWakeLeftMesh: THREE.Mesh;
  private readonly sovWakeRightMesh: THREE.Mesh;
  private sovRadarAngle = 0;
  private lastSovPosX = 9.0;
  private lastSovPosZ = 4.5;
  private lastSovHeadingYaw = -2.58;
  private lastSovWakeStrength = 0.85;

  // Airbus H145 Offshore Maintenance Helicopter hierarchy
  private readonly helicopterRoot = new THREE.Group();
  private readonly mainRotorPivot = new THREE.Group();
  private readonly tailRotorPivot = new THREE.Group();
  private readonly rotorBlurMat: THREE.MeshBasicMaterial;
  private readonly landingBeamMat: THREE.MeshBasicMaterial;
  private readonly strobeWhiteMat: THREE.MeshStandardMaterial;
  private mainRotorAngle = 0;
  private tailRotorAngle = 0;

  // HVDC collector power cables + 36 luminous cyan-emerald energy pulses
  private readonly collectorGroup = new THREE.Group();
  private readonly collectorPaths: CollectorPathEntry[] = [];
  private readonly collectorCableMat: THREE.MeshStandardMaterial;
  private readonly hvdcPulseInst: THREE.InstancedMesh;
  private readonly hvdcPulseMat: THREE.MeshBasicMaterial;
  private readonly pulseCount = 36;
  private readonly pulseOffsets = new Float32Array(36);
  private readonly pulsePathIndex = new Uint8Array(36);
  private pulseClock = 0;

  // Amber Gale-Warning Wind Streaks (Phase 3)
  private readonly galeGroup = new THREE.Group();
  private readonly galeStreakMat: THREE.MeshBasicMaterial;
  private readonly galeMeshes: THREE.Mesh[] = [];
  private readonly galeBasePos: Float32Array;
  private readonly galeSpeeds: Float32Array;

  // Emerald Net-Zero Balanced Grid Halo (Phase 4)
  private readonly cleanHaloGroup = new THREE.Group();
  private readonly cleanHaloInnerMat: THREE.MeshBasicMaterial;
  private readonly cleanHaloOuterMat: THREE.MeshBasicMaterial;
  private readonly cleanBessAuraMat: THREE.MeshBasicMaterial;
  private readonly cleanRingInnerMesh: THREE.Mesh;
  private readonly cleanRingOuterMesh: THREE.Mesh;

  // Scratch allocations (ZERO per-frame new THREE.*)
  private readonly tmpObj = new THREE.Object3D();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpColor = new THREE.Color();

  public constructor(options: LivingClimateActorsOptions) {
    this.hvdcGroup = options.hvdcGroup;
    this.offshoreGroup = options.offshoreGroup;
    this.hvdcWorldPos = options.hvdcWorldPos.clone();
    this.reg = options.registry;

    // 1. Upgraded Glowing Green-Ringed 'H' Helipad + Automated HAPI Optical Glide-Slope Beacon & Windsock
    this.helipadGlowRingMat = new THREE.MeshBasicMaterial({
      color: '#22c55e',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.helipadStrobeMat = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      emissive: '#22c55e',
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.1,
    });
    this.hapiLensEmeraldMat = new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: '#10b981',
      emissiveIntensity: 2.6,
      roughness: 0.15,
      metalness: 0.15,
    });
    this.hapiLensAmberMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.15,
    });
    this.hapiGlideBeamEmeraldMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hapiGlideBeamAmberMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.reg.trackMany([
      this.helipadGlowRingMat,
      this.helipadStrobeMat,
      this.hapiLensEmeraldMat,
      this.hapiLensAmberMat,
      this.hapiGlideBeamEmeraldMat,
      this.hapiGlideBeamAmberMat,
    ]);
    this.buildHelipadAndHapiBeacon();

    // 2. Illuminated SCADA Operations Deck + Spinning Doppler LiDAR & 3-Cup Anemometer Weather Mast
    this.scadaCanvas = document.createElement('canvas');
    this.scadaCanvas.width = 512;
    this.scadaCanvas.height = 320;
    this.scadaCtx = this.scadaCanvas.getContext('2d');
    if (this.scadaCtx) {
      paintScadaConsoleCanvas(this.scadaCtx, 'approach', 9.8, 155.9, 64.0);
    }
    this.scadaTexture = new THREE.CanvasTexture(this.scadaCanvas);
    this.scadaTexture.colorSpace = THREE.SRGBColorSpace;
    this.scadaTexture.needsUpdate = true;
    this.lidarBeamMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.lidarLensMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 2.4,
      roughness: 0.12,
      metalness: 0.4,
    });
    this.reg.trackMany([this.scadaTexture, this.lidarBeamMat, this.lidarLensMat]);
    this.buildScadaDeckAndWeatherMast();

    // 3. Primary Non-Human Actor: Articulated Offshore Knuckle-Boom Pedestal Crane
    this.craneTipBeaconMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 2.3,
      roughness: 0.2,
      metalness: 0.1,
    });
    this.reg.track(this.craneTipBeaconMat);
    const craneParts = this.buildOffshorePedestalCrane();
    this.craneHoistCableMesh = craneParts.hoistCableMesh;
    this.cranePistonLeftRod = craneParts.pistonLeftRod;
    this.cranePistonRightRod = craneParts.pistonRightRod;

    // 4. Starboard HVDC Walk-to-Work Boat-Landing Reception Balcony
    this.w2wTargetBeaconMat = new THREE.MeshStandardMaterial({
      color: '#2dd4bf',
      emissive: '#14b8a6',
      emissiveIntensity: 2.1,
      roughness: 0.2,
      metalness: 0.2,
    });
    this.reg.track(this.w2wTargetBeaconMat);
    this.buildStarboardW2wLandingFrame();

    // 5. Secondary Non-Human Actor: Autonomous DP2 Offshore Service Operation Vessel (SOV) + W2W Gangway
    this.sovGangwayLedMat = new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: '#10b981',
      emissiveIntensity: 2.0,
      roughness: 0.22,
      metalness: 0.15,
    });
    this.sovDp2BeaconMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.2,
    });
    const wakeFoamTex = createWakeFoamTexture(this.reg);
    this.sovWakeMat = new THREE.MeshBasicMaterial({
      map: wakeFoamTex,
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.reg.trackMany([this.sovGangwayLedMat, this.sovDp2BeaconMat, this.sovWakeMat]);
    const sovParts = this.buildAutonomousSovVessel();
    this.sovWakeLeftMesh = sovParts.wakeLeftMesh;
    this.sovWakeRightMesh = sovParts.wakeRightMesh;

    // 6. Airbus H145-Style Twin-Rotor Offshore Maintenance Helicopter
    this.rotorBlurMat = new THREE.MeshBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.landingBeamMat = new THREE.MeshBasicMaterial({
      color: '#fef3c7',
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.strobeWhiteMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#f8fafc',
      emissiveIntensity: 2.6,
      roughness: 0.15,
      metalness: 0.1,
    });
    this.reg.trackMany([this.rotorBlurMat, this.landingBeamMat, this.strobeWhiteMat]);
    this.buildAirbusH145Helicopter();

    // 7. Dynamic HVDC Collector Cables & Luminous Power Pulses
    this.collectorCableMat = new THREE.MeshStandardMaterial({
      color: '#0e7490',
      emissive: '#06b6d4',
      emissiveIntensity: 0.65,
      roughness: 0.35,
      metalness: 0.55,
    });
    const pulseGeo = new THREE.SphereGeometry(0.32, 10, 8);
    pulseGeo.scale(1.9, 0.72, 0.72);
    this.hvdcPulseMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.94,
    });
    this.reg.trackMany([this.collectorCableMat, pulseGeo, this.hvdcPulseMat]);
    this.hvdcPulseInst = new THREE.InstancedMesh(pulseGeo, this.hvdcPulseMat, this.pulseCount);
    this.hvdcPulseInst.frustumCulled = false;
    this.offshoreGroup.add(this.collectorGroup, this.hvdcPulseInst);
    for (let i = 0; i < this.pulseCount; i++) {
      this.pulseOffsets[i] = (i / this.pulseCount) % 1.0;
      this.pulsePathIndex[i] = i % 6;
    }

    // 8. Amber Gale-Warning Wind Streaks (Phase 3)
    const streakTex = createWindStreakTexture(this.reg);
    this.galeStreakMat = new THREE.MeshBasicMaterial({
      map: streakTex,
      color: '#fbbf24',
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.reg.track(this.galeStreakMat);
    const streakCount = 18;
    this.galeBasePos = new Float32Array(streakCount * 3);
    this.galeSpeeds = new Float32Array(streakCount);
    this.buildGaleWindStreaks(streakCount);

    // 9. Emerald Net-Zero Balanced Grid Halo (Phase 4)
    this.cleanHaloInnerMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.cleanHaloOuterMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    this.cleanBessAuraMat = new THREE.MeshBasicMaterial({
      color: '#2dd4bf',
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.reg.trackMany([this.cleanHaloInnerMat, this.cleanHaloOuterMat, this.cleanBessAuraMat]);
    const { innerMesh, outerMesh } = this.buildCleanGridHalo();
    this.cleanRingInnerMesh = innerMesh;
    this.cleanRingOuterMesh = outerMesh;
  }

  /** Returns pre-allocated world-space (x, z, waterHeadingRad, wakeStrength) for North Sea Kelvin wake shader. */
  public getSovWorldWakeTuple(out: THREE.Vector4): THREE.Vector4 {
    const sternShift = 2.0;
    const bowDirX = Math.sin(this.lastSovHeadingYaw);
    const bowDirZ = Math.cos(this.lastSovHeadingYaw);
    const worldX = this.hvdcWorldPos.x + this.lastSovPosX - bowDirX * sternShift;
    const worldZ = this.hvdcWorldPos.z + this.lastSovPosZ - bowDirZ * sternShift;
    const waterShaderHeading = Math.atan2(bowDirZ, bowDirX);
    out.set(worldX, worldZ, waterShaderHeading, this.lastSovWakeStrength);
    return out;
  }

  private buildHelipadAndHapiBeacon(): void {
    this.helipadGroup.position.set(HELIPAD_CENTER_X, HELIPAD_DECK_TOP_Y - 0.14, HELIPAD_CENTER_Z);
    this.hvdcGroup.add(this.helipadGroup);

    const padTex = createHelipadCanvasTexture(this.reg);
    const sideMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.55,
      metalness: 0.55,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: padTex,
      roughness: 0.62,
      metalness: 0.12,
      emissive: '#064e3b',
      emissiveIntensity: 0.22,
    });
    const yellowStrutMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.42,
      metalness: 0.35,
    });
    const safetyNetMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.5,
      metalness: 0.65,
    });
    const orangeSockMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#9a3412',
      emissiveIntensity: 0.22,
      roughness: 0.48,
      metalness: 0.05,
    });
    const whiteSockMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.42,
      metalness: 0.05,
    });
    this.reg.trackMany([
      sideMat,
      topMat,
      yellowStrutMat,
      safetyNetMat,
      orangeSockMat,
      whiteSockMat,
    ]);

    // Circular helideck plate (height = 0.28 -> top at local +0.14 == HELIPAD_DECK_TOP_Y!)
    const padGeo = new THREE.CylinderGeometry(2.55, 2.48, 0.28, 32);
    const padMesh = new THREE.Mesh(padGeo, [sideMat, topMat, sideMat]);
    padMesh.castShadow = true;
    padMesh.receiveShadow = true;
    this.helipadGroup.add(padMesh);

    // Glowing Perimeter Halo Ring sitting flush at top rim (+0.15)
    const glowRingGeo = new THREE.RingGeometry(2.38, 2.58, 48);
    glowRingGeo.rotateX(-Math.PI / 2);
    const glowRing = new THREE.Mesh(glowRingGeo, this.helipadGlowRingMat);
    glowRing.position.y = 0.15;
    this.helipadGroup.add(glowRing);

    // Outer cantilevered safety-net perimeter rim
    const netGeo = new THREE.TorusGeometry(2.74, 0.048, 8, 36);
    netGeo.rotateX(Math.PI / 2);
    const netRing = new THREE.Mesh(netGeo, safetyNetMat);
    netRing.position.y = 0.08;
    this.helipadGroup.add(netRing);

    // 12 Emissive Perimeter Touchdown Strobe Lights
    const strobeGeo = new THREE.SphereGeometry(0.085, 8, 6);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const strobe = new THREE.Mesh(strobeGeo, this.helipadStrobeMat);
      strobe.position.set(Math.cos(a) * 2.48, 0.18, Math.sin(a) * 2.48);
      this.helipadGroup.add(strobe);
    }

    // 4 Corner Helideck Status Light (HSL) Vertical Repeater Masts
    const hslPoleGeo = new THREE.CylinderGeometry(0.036, 0.042, 0.62, 8);
    const hslLensGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.14, 10);
    const hslAngles = [0.65, 2.35, 3.85, 5.45];
    for (const ang of hslAngles) {
      const hx = Math.cos(ang) * 2.68;
      const hz = Math.sin(ang) * 2.68;
      const pole = new THREE.Mesh(hslPoleGeo, yellowStrutMat);
      pole.position.set(hx, 0.36, hz);
      const lens = new THREE.Mesh(hslLensGeo, this.helipadStrobeMat);
      lens.position.set(hx, 0.70, hz);
      this.helipadGroup.add(pole, lens);
    }

    // Automated HAPI (Helicopter Approach Path Indicator) Optical Glide-Slope Beacon Array
    const hapiGroup = new THREE.Group();
    hapiGroup.position.set(-2.12, 0.14, 1.18);
    // Aim directly across the 'H' helideck toward the approaching Airbus H145 (+X, +Y, -Z)
    hapiGroup.rotation.y = 1.98;
    this.helipadGroup.add(hapiGroup);

    const hapiPostGeo = new THREE.CylinderGeometry(0.075, 0.10, 0.56, 10);
    const hapiPost = new THREE.Mesh(hapiPostGeo, yellowStrutMat);
    hapiPost.position.set(0, 0.28, 0);

    const hapiHousingGeo = new THREE.BoxGeometry(0.86, 0.32, 0.42);
    const hapiHousing = new THREE.Mesh(hapiHousingGeo, sideMat);
    hapiHousing.position.set(0, 0.64, 0);
    hapiHousing.castShadow = true;

    const hapiVisorGeo = new THREE.BoxGeometry(0.92, 0.05, 0.56);
    const hapiVisor = new THREE.Mesh(hapiVisorGeo, yellowStrutMat);
    hapiVisor.position.set(0, 0.82, 0.05);

    const hapiLensGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.06, 12);
    hapiLensGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const lx = -0.27 + i * 0.18;
      const mat = i % 2 === 0 ? this.hapiLensEmeraldMat : this.hapiLensAmberMat;
      const lens = new THREE.Mesh(hapiLensGeo, mat);
      lens.position.set(lx, 0.64, 0.22);
      hapiGroup.add(lens);
    }

    // Sleek Dual-Zone Emerald + Amber Precision Optical Glide-Slope Guidance Beams (ZERO PointLights!)
    this.hapiBeamGroup.position.set(0, 0.65, 0.24);
    this.hapiBeamGroup.rotation.x = -0.34; // Tilted cleanly upward along +20 deg helicopter approach glide slope!
    hapiGroup.add(this.hapiBeamGroup);

    const emeraldBeamGeo = new THREE.ConeGeometry(0.36, 4.6, 12, 1, true);
    emeraldBeamGeo.rotateX(-Math.PI / 2);
    emeraldBeamGeo.translate(0, 0, 2.3);
    const emeraldBeam = new THREE.Mesh(emeraldBeamGeo, this.hapiGlideBeamEmeraldMat);
    emeraldBeam.position.set(-0.14, 0.04, 0);

    const amberBeamGeo = new THREE.ConeGeometry(0.24, 3.9, 10, 1, true);
    amberBeamGeo.rotateX(-Math.PI / 2);
    amberBeamGeo.translate(0, 0, 1.95);
    const amberBeam = new THREE.Mesh(amberBeamGeo, this.hapiGlideBeamAmberMat);
    amberBeam.position.set(0.18, -0.04, 0);

    this.hapiBeamGroup.add(emeraldBeam, amberBeam);
    hapiGroup.add(hapiPost, hapiHousing, hapiVisor);

    // Illuminated High-Vis Helideck Windsock on Starboard-Back Rim
    const sockPoleGeo = new THREE.CylinderGeometry(0.032, 0.044, 1.55, 8);
    const sockPole = new THREE.Mesh(sockPoleGeo, yellowStrutMat);
    sockPole.position.set(-1.35, 0.88, -2.18);
    this.helipadGroup.add(sockPole);

    this.windsockPivot.position.set(-1.35, 1.62, -2.18);
    this.helipadGroup.add(this.windsockPivot);

    const sockBandGeo = new THREE.CylinderGeometry(0.075, 0.115, 0.24, 12, 1, true);
    sockBandGeo.rotateZ(-Math.PI / 2);
    for (let s = 0; s < 5; s++) {
      const scale = 1.0 - s * 0.13;
      const band = new THREE.Mesh(sockBandGeo, s % 2 === 0 ? orangeSockMat : whiteSockMat);
      band.position.set(0.16 + s * 0.22, 0, 0);
      band.scale.set(1.0, scale, scale);
      this.windsockPivot.add(band);
    }

    // Yellow Structural Support Trusses bracing helideck down to substation deck
    const strutGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.1, 8);
    const strutCoords: ReadonlyArray<readonly [number, number, number, number]> = [
      [-1.35, -1.25, 0.25, -0.35],
      [1.15, -1.35, -0.32, -0.25],
      [-1.35, 1.25, 0.25, 0.35],
      [1.15, 1.35, -0.32, 0.25],
    ];
    for (const [sx, sz, rz, rx] of strutCoords) {
      const strut = new THREE.Mesh(strutGeo, yellowStrutMat);
      strut.position.set(sx, -1.45, sz);
      strut.rotation.set(rx, 0, rz);
      this.helipadGroup.add(strut);
    }

    this.reg.trackMany([
      padGeo,
      glowRingGeo,
      netGeo,
      strobeGeo,
      hslPoleGeo,
      hslLensGeo,
      hapiPostGeo,
      hapiHousingGeo,
      hapiVisorGeo,
      hapiLensGeo,
      emeraldBeamGeo,
      amberBeamGeo,
      sockPoleGeo,
      sockBandGeo,
      strutGeo,
    ]);
  }

  private buildScadaDeckAndWeatherMast(): void {
    const deckGroup = new THREE.Group();
    deckGroup.position.set(-1.65, 6.45, 2.35);
    this.hvdcGroup.add(deckGroup);

    const gratingMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.62,
      metalness: 0.52,
    });
    const yellowRailMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.42,
      metalness: 0.32,
    });
    const consoleMetalMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.38,
      metalness: 0.72,
    });
    const brushedSilverMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.28,
      metalness: 0.78,
    });
    const consoleGlowTrimMat = new THREE.MeshStandardMaterial({
      color: '#2dd4bf',
      emissive: '#14b8a6',
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.2,
    });
    const screenMat = new THREE.MeshBasicMaterial({
      map: this.scadaTexture,
    });
    this.reg.trackMany([
      gratingMat,
      yellowRailMat,
      consoleMetalMat,
      brushedSilverMat,
      consoleGlowTrimMat,
      screenMat,
    ]);

    // Catwalk Steel Mezzanine Deck (top at local +0.09 == hvdc y = 6.54!)
    const catwalkGeo = new THREE.BoxGeometry(5.1, 0.18, 2.75);
    const catwalk = new THREE.Mesh(catwalkGeo, gratingMat);
    catwalk.receiveShadow = true;
    catwalk.castShadow = true;
    deckGroup.add(catwalk);

    // Underside cantilever yellow I-beams
    const beamGeo = new THREE.BoxGeometry(0.22, 2.75, 0.22);
    for (const bx of [-2.1, 0.0, 2.1]) {
      const beam = new THREE.Mesh(beamGeo, yellowRailMat);
      beam.position.set(bx, -1.42, 0.95);
      deckGroup.add(beam);
    }

    // Authentic Marine Offshore Handrails along sides & front deck rim
    const postGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.88, 6);
    const railSideGeo = new THREE.CylinderGeometry(0.032, 0.032, 2.65, 6);
    railSideGeo.rotateX(Math.PI / 2);
    const railFrontGeo = new THREE.CylinderGeometry(0.032, 0.032, 4.96, 6);
    railFrontGeo.rotateZ(Math.PI / 2);

    for (const sideX of [-2.48, 2.48]) {
      const topRail = new THREE.Mesh(railSideGeo, yellowRailMat);
      topRail.position.set(sideX, 0.94, 0);
      const midRail = new THREE.Mesh(railSideGeo, yellowRailMat);
      midRail.position.set(sideX, 0.52, 0);
      deckGroup.add(topRail, midRail);
      for (const pz of [-1.25, 0, 1.25]) {
        const post = new THREE.Mesh(postGeo, yellowRailMat);
        post.position.set(sideX, 0.52, pz);
        deckGroup.add(post);
      }
    }
    const frontTopRail = new THREE.Mesh(railFrontGeo, yellowRailMat);
    frontTopRail.position.set(0, 0.94, 1.32);
    const frontMidRail = new THREE.Mesh(railFrontGeo, yellowRailMat);
    frontMidRail.position.set(0, 0.52, 1.32);
    deckGroup.add(frontTopRail, frontMidRail);
    for (const fx of [-1.25, 0.0, 1.25]) {
      const post = new THREE.Mesh(postGeo, yellowRailMat);
      post.position.set(fx, 0.52, 1.32);
      deckGroup.add(post);
    }
    const frontToeGeo = new THREE.BoxGeometry(5.04, 0.12, 0.06);
    const frontToe = new THREE.Mesh(frontToeGeo, yellowRailMat);
    frontToe.position.set(0, 0.16, 1.34);
    deckGroup.add(frontToe);

    // Illuminated Outdoor Weatherproof SCADA Telemetry Cabinet (Left-Center of Mezzanine, clear of crane!)
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(-0.98, 0.09, -0.34);
    consoleGroup.rotation.y = -0.34;
    consoleGroup.scale.setScalar(0.84);
    deckGroup.add(consoleGroup);

    const pedestalGeo = new THREE.BoxGeometry(1.38, 0.92, 0.68);
    const pedestal = new THREE.Mesh(pedestalGeo, consoleMetalMat);
    pedestal.position.set(0, 0.46, 0);
    pedestal.castShadow = true;

    const deskLipGeo = new THREE.BoxGeometry(1.48, 0.12, 0.82);
    const deskLip = new THREE.Mesh(deskLipGeo, consoleMetalMat);
    deskLip.position.set(0, 0.92, 0.08);
    deskLip.rotation.x = 0.16;

    const statusBarGeo = new THREE.BoxGeometry(1.34, 0.055, 0.06);
    const statusBar = new THREE.Mesh(statusBarGeo, consoleGlowTrimMat);
    statusBar.position.set(0, 0.98, 0.44);

    const hoodGeo = new THREE.BoxGeometry(1.66, 1.06, 0.16);
    const hood = new THREE.Mesh(hoodGeo, consoleMetalMat);
    hood.position.set(0, 1.48, -0.06);
    hood.rotation.x = -0.14;
    hood.castShadow = true;

    const screenGeo = new THREE.PlaneGeometry(1.52, 0.94);
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(0, 1.48, 0.032);
    screen.rotation.x = -0.14;

    consoleGroup.add(pedestal, deskLip, statusBar, hood, screen);

    // Spinning Anemometer & Doppler LiDAR Offshore Weather Mast (Front-Left Corner of Mezzanine)
    const mastGroup = new THREE.Group();
    mastGroup.position.set(-2.08, 0.09, 0.78);
    deckGroup.add(mastGroup);

    const mastBaseGeo = new THREE.CylinderGeometry(0.24, 0.30, 0.16, 12);
    const mastBase = new THREE.Mesh(mastBaseGeo, consoleMetalMat);
    mastBase.position.y = 0.08;

    const mastLowerGeo = new THREE.CylinderGeometry(0.11, 0.15, 1.45, 10);
    const mastLower = new THREE.Mesh(mastLowerGeo, yellowRailMat);
    mastLower.position.y = 0.84;
    mastLower.castShadow = true;

    const mastUpperGeo = new THREE.CylinderGeometry(0.075, 0.105, 1.45, 10);
    const mastUpper = new THREE.Mesh(mastUpperGeo, brushedSilverMat);
    mastUpper.position.y = 2.18;
    mastUpper.castShadow = true;

    // Horizontal met-ocean sensor cross-arm
    const crossArmGeo = new THREE.CylinderGeometry(0.034, 0.034, 1.18, 8);
    crossArmGeo.rotateZ(Math.PI / 2);
    const crossArm = new THREE.Mesh(crossArmGeo, consoleMetalMat);
    crossArm.position.y = 2.08;

    // Spinning 3-Cup Marine Anemometer on Left Cross-Arm Tip
    this.anemometerPivot.position.set(-0.56, 2.20, 0);
    mastGroup.add(this.anemometerPivot);
    const anemHubGeo = new THREE.CylinderGeometry(0.048, 0.052, 0.18, 8);
    const anemHub = new THREE.Mesh(anemHubGeo, consoleMetalMat);
    this.anemometerPivot.add(anemHub);

    const anemArmGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.32, 6);
    anemArmGeo.rotateZ(Math.PI / 2);
    const anemCupGeo = new THREE.SphereGeometry(0.068, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
    for (let c = 0; c < 3; c++) {
      const spoke = new THREE.Group();
      spoke.rotation.y = (c * Math.PI * 2) / 3;
      const arm = new THREE.Mesh(anemArmGeo, brushedSilverMat);
      arm.position.set(0.16, 0.04, 0);
      const cup = new THREE.Mesh(anemCupGeo, yellowRailMat);
      cup.position.set(0.32, 0.04, 0);
      cup.rotation.z = -Math.PI / 2;
      spoke.add(arm, cup);
      this.anemometerPivot.add(spoke);
    }

    // Wind-Vane Arrow on Right Cross-Arm Tip
    this.windVanePivot.position.set(0.56, 2.20, 0);
    mastGroup.add(this.windVanePivot);
    const vaneRodGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.52, 6);
    vaneRodGeo.rotateX(Math.PI / 2);
    const vaneFinGeo = new THREE.BoxGeometry(0.024, 0.18, 0.22);
    const vaneTipGeo = new THREE.ConeGeometry(0.045, 0.14, 8);
    vaneTipGeo.rotateX(Math.PI / 2);
    const vaneRod = new THREE.Mesh(vaneRodGeo, brushedSilverMat);
    const vaneFin = new THREE.Mesh(vaneFinGeo, yellowRailMat);
    vaneFin.position.set(0, 0.02, -0.22);
    const vaneTip = new THREE.Mesh(vaneTipGeo, consoleGlowTrimMat);
    vaneTip.position.set(0, 0, 0.28);
    this.windVanePivot.add(vaneRod, vaneFin, vaneTip);

    // Rotating Doppler LiDAR Atmospheric Wind Profiler Turret atop Mast
    this.lidarHeadPivot.position.set(0, 2.94, 0);
    mastGroup.add(this.lidarHeadPivot);

    const lidarBaseGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.24, 14);
    const lidarBase = new THREE.Mesh(lidarBaseGeo, consoleMetalMat);
    const lidarDomeGeo = new THREE.SphereGeometry(0.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const lidarDome = new THREE.Mesh(lidarDomeGeo, brushedSilverMat);
    lidarDome.position.y = 0.12;
    const lidarCollarGeo = new THREE.TorusGeometry(0.185, 0.024, 8, 20);
    lidarCollarGeo.rotateX(Math.PI / 2);
    const lidarCollar = new THREE.Mesh(lidarCollarGeo, this.lidarLensMat);
    lidarCollar.position.y = 0.08;
    const lidarApertureGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.06, 12);
    lidarApertureGeo.rotateX(Math.PI / 2);
    const lidarAperture = new THREE.Mesh(lidarApertureGeo, this.lidarLensMat);
    lidarAperture.position.set(0, 0.04, 0.18);

    // Sleek Precision Doppler LiDAR Laser Scan Fan + Centerline Optical Ray (ZERO PointLights!)
    const lidarConeGeo = new THREE.ConeGeometry(0.24, 3.2, 12, 1, true);
    lidarConeGeo.rotateX(-Math.PI / 2);
    lidarConeGeo.translate(0, 0, 1.6);
    const lidarCone = new THREE.Mesh(lidarConeGeo, this.lidarBeamMat);
    lidarCone.position.set(0, 0.04, 0.20);
    lidarCone.rotation.x = -0.12;

    const lidarRayGeo = new THREE.CylinderGeometry(0.014, 0.014, 3.1, 6);
    lidarRayGeo.rotateX(Math.PI / 2);
    lidarRayGeo.translate(0, 0, 1.55);
    const lidarRay = new THREE.Mesh(lidarRayGeo, this.lidarLensMat);
    lidarRay.position.set(0, 0.04, 0.20);
    lidarRay.rotation.x = -0.12;

    this.lidarHeadPivot.add(lidarBase, lidarDome, lidarCollar, lidarAperture, lidarCone, lidarRay);
    mastGroup.add(mastBase, mastLower, mastUpper, crossArm);

    this.reg.trackMany([
      catwalkGeo,
      beamGeo,
      postGeo,
      railSideGeo,
      railFrontGeo,
      frontToeGeo,
      pedestalGeo,
      deskLipGeo,
      statusBarGeo,
      hoodGeo,
      screenGeo,
      mastBaseGeo,
      mastLowerGeo,
      mastUpperGeo,
      crossArmGeo,
      anemHubGeo,
      anemArmGeo,
      anemCupGeo,
      vaneRodGeo,
      vaneFinGeo,
      vaneTipGeo,
      lidarBaseGeo,
      lidarDomeGeo,
      lidarCollarGeo,
      lidarApertureGeo,
      lidarConeGeo,
      lidarRayGeo,
    ]);
  }

  /**
   * Builds the Primary Non-Human Interactive Actor on the HVDC Platform:
   * Sculpted High-Vis Amber & Marine-Slate Articulated Offshore Knuckle-Boom Pedestal Crane.
   */
  private buildOffshorePedestalCrane(): {
    hoistCableMesh: THREE.Mesh;
    pistonLeftRod: THREE.Mesh;
    pistonRightRod: THREE.Mesh;
  } {
    this.craneRoot.position.set(CRANE_BASE_X, CRANE_BASE_Y, CRANE_BASE_Z);
    this.hvdcGroup.add(this.craneRoot);

    const craneAmberMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#78350f',
      emissiveIntensity: 0.14,
      roughness: 0.34,
      metalness: 0.28,
    });
    const craneYellowMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.38,
      metalness: 0.24,
    });
    const craneSlateMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.44,
      metalness: 0.68,
    });
    const craneDarkMetalMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.38,
      metalness: 0.78,
    });
    const chromeRodMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.14,
      metalness: 0.92,
    });
    const cabGlassMat = new THREE.MeshStandardMaterial({
      color: '#0c2742',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.22,
      roughness: 0.08,
      metalness: 0.88,
    });
    const cargoTealMat = new THREE.MeshStandardMaterial({
      color: '#0d9488',
      emissive: '#14b8a6',
      emissiveIntensity: 0.28,
      roughness: 0.36,
      metalness: 0.42,
    });
    this.reg.trackMany([
      craneAmberMat,
      craneYellowMat,
      craneSlateMat,
      craneDarkMetalMat,
      chromeRodMat,
      cabGlassMat,
      cargoTealMat,
    ]);

    // 1. Heavy Marine Steel Crane Pedestal Column (rises from main deck 3.96 through mezzanine 6.54 to 6.94)
    const baseFlangeGeo = new THREE.CylinderGeometry(0.68, 0.78, 0.24, 16);
    const baseFlange = new THREE.Mesh(baseFlangeGeo, craneDarkMetalMat);
    baseFlange.position.y = 0.12;

    const pedestalGeo = new THREE.CylinderGeometry(0.46, 0.56, 2.86, 18);
    const pedestal = new THREE.Mesh(pedestalGeo, craneSlateMat);
    pedestal.position.y = 1.54;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;

    const deckCollarGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.16, 18);
    const deckCollar = new THREE.Mesh(deckCollarGeo, craneAmberMat);
    deckCollar.position.y = 2.60;

    const slewRingGeo = new THREE.CylinderGeometry(0.54, 0.54, 0.16, 18);
    const slewRing = new THREE.Mesh(slewRingGeo, craneDarkMetalMat);
    slewRing.position.y = 2.94;

    this.craneRoot.add(baseFlange, pedestal, deckCollar, slewRing);

    // 2. Slewing Turret Machinery House, Remote-Ops Glass Cab & Winch Drum
    this.craneTurretPivot.position.set(0, 3.02, 0);
    this.craneRoot.add(this.craneTurretPivot);

    const turretDeckGeo = new THREE.BoxGeometry(1.18, 0.22, 1.48);
    const turretDeck = new THREE.Mesh(turretDeckGeo, craneSlateMat);
    turretDeck.position.set(0, 0.11, -0.10);
    turretDeck.castShadow = true;

    const machineryHouseGeo = new THREE.BoxGeometry(1.04, 0.72, 1.02);
    const machineryHouse = new THREE.Mesh(machineryHouseGeo, craneAmberMat);
    machineryHouse.position.set(0, 0.56, -0.42);
    machineryHouse.castShadow = true;

    const counterweightBandGeo = new THREE.BoxGeometry(1.08, 0.16, 0.36);
    const counterweightBand = new THREE.Mesh(counterweightBandGeo, craneDarkMetalMat);
    counterweightBand.position.set(0, 0.42, -0.82);

    // Twin Heavy A-Frame Main Boom Hinge Cheek Plates
    const cheekGeo = new THREE.BoxGeometry(0.14, 0.78, 0.58);
    for (const cx of [-0.28, 0.28]) {
      const cheek = new THREE.Mesh(cheekGeo, craneAmberMat);
      cheek.position.set(cx, 0.58, -0.02);
      cheek.castShadow = true;
      this.craneTurretPivot.add(cheek);
    }

    // Hydraulic Cable Winch Drum behind cheek plates
    const winchGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.46, 14);
    winchGeo.rotateZ(Math.PI / 2);
    const winch = new THREE.Mesh(winchGeo, craneDarkMetalMat);
    winch.position.set(0, 0.56, -0.58);

    // Compact Panoramic Remote-Ops Operator Cab mounted on Turret Flank
    const cabFrameGeo = new THREE.BoxGeometry(0.46, 0.72, 0.78);
    const cabFrame = new THREE.Mesh(cabFrameGeo, craneSlateMat);
    cabFrame.position.set(0.68, 0.54, 0.12);
    cabFrame.castShadow = true;

    const cabGlassGeo = new THREE.BoxGeometry(0.48, 0.44, 0.62);
    const cabGlass = new THREE.Mesh(cabGlassGeo, cabGlassMat);
    cabGlass.position.set(0.68, 0.62, 0.22);

    const cabRoofGeo = new THREE.BoxGeometry(0.52, 0.08, 0.84);
    const cabRoof = new THREE.Mesh(cabRoofGeo, craneAmberMat);
    cabRoof.position.set(0.68, 0.92, 0.12);

    this.craneTurretPivot.add(
      turretDeck,
      machineryHouse,
      counterweightBand,
      winch,
      cabFrame,
      cabGlass,
      cabRoof,
    );

    // Twin Chrome Hydraulic Luffing Cylinders anchored cleanly at turret front lugs
    const barrelGeo = new THREE.CylinderGeometry(0.072, 0.078, 1.05, 10);
    barrelGeo.rotateX(Math.PI / 2);
    barrelGeo.translate(0, 0, 0.52);
    const rodGeo = new THREE.CylinderGeometry(0.042, 0.042, 1.0, 10);
    rodGeo.rotateX(Math.PI / 2);
    rodGeo.translate(0, 0, 0.5);

    const buildPiston = (sideX: number, pivot: THREE.Group): THREE.Mesh => {
      pivot.position.set(sideX, 0.22, 0.44);
      const barrel = new THREE.Mesh(barrelGeo, craneDarkMetalMat);
      const rod = new THREE.Mesh(rodGeo, chromeRodMat);
      rod.position.set(0, 0, 0.65);
      pivot.add(barrel, rod);
      this.craneTurretPivot.add(pivot);
      return rod;
    };
    const pistonLeftRod = buildPiston(-0.26, this.cranePistonLeftPivot);
    const pistonRightRod = buildPiston(0.26, this.cranePistonRightPivot);

    // 3. Primary Luffing Box-Girder Boom (+Z = length CRANE_MAIN_BOOM_LEN)
    this.craneMainBoomPivot.position.set(0, 0.86, -0.02);
    this.craneTurretPivot.add(this.craneMainBoomPivot);

    const hingePinGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.72, 12);
    hingePinGeo.rotateZ(Math.PI / 2);
    const mainHingePin = new THREE.Mesh(hingePinGeo, chromeRodMat);

    const mainBoomGeo = new THREE.BoxGeometry(0.42, 0.36, CRANE_MAIN_BOOM_LEN);
    mainBoomGeo.translate(0, 0, CRANE_MAIN_BOOM_LEN * 0.5);
    const mainBoom = new THREE.Mesh(mainBoomGeo, craneAmberMat);
    mainBoom.castShadow = true;

    const mainBoomStripeGeo = new THREE.BoxGeometry(0.45, 0.11, CRANE_MAIN_BOOM_LEN * 0.78);
    mainBoomStripeGeo.translate(0, 0, CRANE_MAIN_BOOM_LEN * 0.5);
    const mainBoomStripe = new THREE.Mesh(mainBoomStripeGeo, craneSlateMat);

    // Knuckle Apex Aviation Obstruction Beacon (Amber/Red Strobe)
    const beaconPoleGeo = new THREE.CylinderGeometry(0.026, 0.03, 0.30, 6);
    const beaconPole = new THREE.Mesh(beaconPoleGeo, craneDarkMetalMat);
    beaconPole.position.set(0, 0.28, CRANE_MAIN_BOOM_LEN - 0.08);
    const tipBeaconGeo = new THREE.SphereGeometry(0.09, 10, 8);
    const tipBeacon = new THREE.Mesh(tipBeaconGeo, this.craneTipBeaconMat);
    tipBeacon.position.set(0, 0.44, CRANE_MAIN_BOOM_LEN - 0.08);

    this.craneMainBoomPivot.add(mainHingePin, mainBoom, mainBoomStripe, beaconPole, tipBeacon);

    // 4. Secondary Articulated Knuckle Jib (+Z = length CRANE_KNUCKLE_JIB_LEN)
    this.craneKnucklePivot.position.set(0, 0, CRANE_MAIN_BOOM_LEN);
    this.craneMainBoomPivot.add(this.craneKnucklePivot);

    const knuckleJointGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.52, 14);
    knuckleJointGeo.rotateZ(Math.PI / 2);
    const knuckleJoint = new THREE.Mesh(knuckleJointGeo, craneDarkMetalMat);

    const jibGeo = new THREE.BoxGeometry(0.30, 0.26, CRANE_KNUCKLE_JIB_LEN);
    jibGeo.translate(0, 0, CRANE_KNUCKLE_JIB_LEN * 0.5);
    const jibMesh = new THREE.Mesh(jibGeo, craneYellowMat);
    jibMesh.castShadow = true;

    const jibTipGeo = new THREE.BoxGeometry(0.34, 0.30, 0.34);
    const jibTip = new THREE.Mesh(jibTipGeo, craneSlateMat);
    jibTip.position.set(0, 0, CRANE_KNUCKLE_JIB_LEN);

    const sheaveGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.09, 14);
    sheaveGeo.rotateZ(Math.PI / 2);
    const sheave = new THREE.Mesh(sheaveGeo, craneAmberMat);
    sheave.position.set(0, -0.06, CRANE_KNUCKLE_JIB_LEN + 0.08);

    this.craneKnucklePivot.add(knuckleJoint, jibMesh, jibTip, sheave);

    // 5. Gravity-Stabilized Wire-Rope Hoist, Offshore Hook Block & HVDC Spares Telemetry Pod
    this.craneHoistPivot.position.set(0, -0.08, CRANE_KNUCKLE_JIB_LEN + 0.08);
    this.craneKnucklePivot.add(this.craneHoistPivot);

    const cableGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.0, 6);
    cableGeo.translate(0, -0.5, 0);
    const hoistCableMesh = new THREE.Mesh(cableGeo, chromeRodMat);
    this.craneHoistPivot.add(hoistCableMesh);

    this.craneHoistPivot.add(this.craneHookAssembly);
    const hookBlockGeo = new THREE.BoxGeometry(0.22, 0.28, 0.16);
    const hookBlock = new THREE.Mesh(hookBlockGeo, craneYellowMat);
    hookBlock.position.y = -0.12;
    const hookStripeGeo = new THREE.BoxGeometry(0.23, 0.08, 0.17);
    const hookStripe = new THREE.Mesh(hookStripeGeo, craneDarkMetalMat);
    hookStripe.position.y = -0.12;
    const hookCurveGeo = new THREE.TorusGeometry(0.09, 0.028, 8, 14, Math.PI * 1.35);
    const hookCurve = new THREE.Mesh(hookCurveGeo, craneDarkMetalMat);
    hookCurve.position.set(0, -0.32, 0);
    hookCurve.rotation.z = Math.PI * 0.85;
    this.craneHookAssembly.add(hookBlock, hookStripe, hookCurve);

    // Compact Offshore HVDC Telemetry Spares Module suspended smoothly during Phase 4 cargo_transfer!
    this.craneCargoPodGroup.position.set(0, -0.68, 0);
    const podBoxGeo = new THREE.BoxGeometry(0.68, 0.46, 0.56);
    const podBox = new THREE.Mesh(podBoxGeo, cargoTealMat);
    podBox.castShadow = true;
    const podFrameGeo = new THREE.BoxGeometry(0.72, 0.08, 0.60);
    const podFrameTop = new THREE.Mesh(podFrameGeo, craneAmberMat);
    podFrameTop.position.y = 0.22;
    const podFrameBot = new THREE.Mesh(podFrameGeo, craneDarkMetalMat);
    podFrameBot.position.y = -0.22;
    this.craneCargoPodGroup.add(podBox, podFrameTop, podFrameBot);
    this.craneHookAssembly.add(this.craneCargoPodGroup);

    this.reg.trackMany([
      baseFlangeGeo,
      pedestalGeo,
      deckCollarGeo,
      slewRingGeo,
      turretDeckGeo,
      machineryHouseGeo,
      counterweightBandGeo,
      cheekGeo,
      winchGeo,
      cabFrameGeo,
      cabGlassGeo,
      cabRoofGeo,
      barrelGeo,
      rodGeo,
      hingePinGeo,
      mainBoomGeo,
      mainBoomStripeGeo,
      beaconPoleGeo,
      tipBeaconGeo,
      knuckleJointGeo,
      jibGeo,
      jibTipGeo,
      sheaveGeo,
      cableGeo,
      hookBlockGeo,
      hookStripeGeo,
      hookCurveGeo,
      podBoxGeo,
      podFrameGeo,
    ]);

    return { hoistCableMesh, pistonLeftRod, pistonRightRod };
  }

  /** Builds the HVDC Starboard Boat-Landing & Walk-to-Work Gangway Reception Frame. */
  private buildStarboardW2wLandingFrame(): void {
    const landingGroup = new THREE.Group();
    landingGroup.position.set(HVDC_W2W_LANDING_X, 0, HVDC_W2W_LANDING_Z);
    this.hvdcGroup.add(landingGroup);

    const yellowFenderMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.42,
      metalness: 0.34,
    });
    const steelDeckMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.56,
      metalness: 0.58,
    });
    const rubberBumperMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.78,
      metalness: 0.12,
    });
    this.reg.trackMany([yellowFenderMat, steelDeckMat, rubberBumperMat]);

    // Twin vertical offshore boat-landing bumper tubes from waterline to sub-deck
    const fenderTubeGeo = new THREE.CylinderGeometry(0.14, 0.16, 4.45, 10);
    for (const fz of [-0.52, 0.52]) {
      const tube = new THREE.Mesh(fenderTubeGeo, yellowFenderMat);
      tube.position.set(0.14, 1.85, fz);
      tube.castShadow = true;
      landingGroup.add(tube);
    }

    // Horizontal steel boarding ladder rungs between fender tubes
    const rungGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.04, 6);
    rungGeo.rotateX(Math.PI / 2);
    for (let r = 0; r < 6; r++) {
      const rung = new THREE.Mesh(rungGeo, rubberBumperMat);
      rung.position.set(0.14, 0.55 + r * 0.55, 0);
      landingGroup.add(rung);
    }

    // Cantilevered Walk-to-Work Reception Balcony at exact HVDC_W2W_LANDING_Y
    const balconyGeo = new THREE.BoxGeometry(0.86, 0.18, 1.56);
    const balcony = new THREE.Mesh(balconyGeo, steelDeckMat);
    balcony.position.set(0.12, HVDC_W2W_LANDING_Y - 0.09, 0);
    balcony.receiveShadow = true;

    // Yellow Gate Archway & Illuminated W2W Gangway Lock Target Beacon
    const gatePostGeo = new THREE.CylinderGeometry(0.042, 0.042, 1.12, 8);
    for (const gz of [-0.66, 0.66]) {
      const post = new THREE.Mesh(gatePostGeo, yellowFenderMat);
      post.position.set(0.46, HVDC_W2W_LANDING_Y + 0.54, gz);
      landingGroup.add(post);
    }
    const targetPadGeo = new THREE.BoxGeometry(0.14, 0.52, 0.96);
    const targetPad = new THREE.Mesh(targetPadGeo, rubberBumperMat);
    targetPad.position.set(0.52, HVDC_W2W_LANDING_Y + 0.14, 0);

    const beaconGeo = new THREE.BoxGeometry(0.12, 0.14, 1.18);
    const beacon = new THREE.Mesh(beaconGeo, this.w2wTargetBeaconMat);
    beacon.position.set(0.46, HVDC_W2W_LANDING_Y + 1.10, 0);

    landingGroup.add(balcony, targetPad, beacon);

    this.reg.trackMany([fenderTubeGeo, rungGeo, balconyGeo, gatePostGeo, targetPadGeo, beaconGeo]);
  }

  /**
   * Builds the Secondary Non-Human Interactive Actor:
   * Autonomous DP2 Offshore Service Operation Vessel (SOV) with Ulstein X-BOW hull,
   * panoramic white-and-orange superstructure, spinning X-band marine radar, twin water wake ribbons,
   * and Active Motion-Compensated Walk-to-Work (Ampelmann-style) Telescopic Gangway!
   */
  private buildAutonomousSovVessel(): {
    wakeLeftMesh: THREE.Mesh;
    wakeRightMesh: THREE.Mesh;
  } {
    this.hvdcGroup.add(this.sovRoot);

    const sovOrangeMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#7c2d12',
      emissiveIntensity: 0.15,
      roughness: 0.28,
      metalness: 0.22,
    });
    const sovWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.26,
      metalness: 0.16,
    });
    const sovNavyMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.42,
      metalness: 0.52,
    });
    const sovDeckMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.62,
      metalness: 0.32,
    });
    const sovBridgeGlassMat = new THREE.MeshStandardMaterial({
      color: '#0c2742',
      emissive: '#0284c7',
      emissiveIntensity: 0.26,
      roughness: 0.08,
      metalness: 0.90,
    });
    const sovYellowMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.4,
      metalness: 0.25,
    });
    const sovTealMat = new THREE.MeshStandardMaterial({
      color: '#0d9488',
      roughness: 0.36,
      metalness: 0.35,
    });
    const navRedMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 2.3,
      roughness: 0.2,
    });
    const navGreenMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#22c55e',
      emissiveIntensity: 2.3,
      roughness: 0.2,
    });
    this.reg.trackMany([
      sovOrangeMat,
      sovWhiteMat,
      sovNavyMat,
      sovDeckMat,
      sovBridgeGlassMat,
      sovYellowMat,
      sovTealMat,
      navRedMat,
      navGreenMat,
    ]);

    // 1. Sleek Wave-Piercing Ulstein X-BOW Maritime Hull Planform
    // Note: rotateX(-PI/2) maps 2D (x, y) -> 3D (x, +depth, -y), so y = -3.48 maps to +Z (BOW) and y = +3.05 maps to -Z (STERN)!
    const planShape = new THREE.Shape();
    planShape.moveTo(-1.04, 3.05);
    planShape.lineTo(1.04, 3.05);
    planShape.lineTo(1.12, -1.35);
    planShape.quadraticCurveTo(1.06, -2.58, 0.0, -3.52); // Sharp Ulstein X-BOW waterline prow (+Z!)
    planShape.quadraticCurveTo(-1.06, -2.58, -1.12, -1.35);
    planShape.closePath();

    // Lower marine navy boot-top hull (y = -0.32 .. +0.36)
    const lowerHullGeo = new THREE.ExtrudeGeometry(planShape, {
      depth: 0.68,
      bevelEnabled: true,
      bevelSize: 0.05,
      bevelThickness: 0.05,
      bevelSegments: 1,
    });
    lowerHullGeo.rotateX(-Math.PI / 2);
    normalizeBoxUVs(lowerHullGeo, 0.28);
    const lowerHull = new THREE.Mesh(lowerHullGeo, sovNavyMat);
    lowerHull.position.y = -0.32;
    lowerHull.receiveShadow = true;

    // High-Vis Offshore Rescue Orange Main Freeboard Hull (y = 0.36 .. 1.24)
    const upperHullGeo = new THREE.ExtrudeGeometry(planShape, {
      depth: 0.86,
      bevelEnabled: true,
      bevelSize: 0.045,
      bevelThickness: 0.045,
      bevelSegments: 1,
    });
    upperHullGeo.rotateX(-Math.PI / 2);
    normalizeBoxUVs(upperHullGeo, 0.28);
    const upperHull = new THREE.Mesh(upperHullGeo, sovOrangeMat);
    upperHull.position.y = 0.36;
    upperHull.castShadow = true;
    upperHull.receiveShadow = true;

    // Crisp Arctic-White Waterline Plimsoll Trim Band along Hull Flanks
    const stripeGeo = new THREE.BoxGeometry(2.32, 0.12, 4.35);
    const hullStripe = new THREE.Mesh(stripeGeo, sovWhiteMat);
    hullStripe.position.set(0, 0.56, -0.78);

    // Sculpted Raised Inverted X-BOW Forecastle Sheer Block (seamless contour over +Z bow!)
    const bowCapShape = new THREE.Shape();
    bowCapShape.moveTo(-1.02, -0.92);
    bowCapShape.lineTo(1.02, -0.92);
    bowCapShape.quadraticCurveTo(0.96, -2.35, 0.0, -3.26);
    bowCapShape.quadraticCurveTo(-0.96, -2.35, -1.02, -0.92);
    bowCapShape.closePath();
    const xBowGeo = new THREE.ExtrudeGeometry(bowCapShape, {
      depth: 0.54,
      bevelEnabled: true,
      bevelSize: 0.06,
      bevelThickness: 0.06,
      bevelSegments: 1,
    });
    xBowGeo.rotateX(-Math.PI / 2);
    normalizeBoxUVs(xBowGeo, 0.32);
    const xBow = new THREE.Mesh(xBowGeo, sovOrangeMat);
    xBow.position.y = 1.22;

    // Aft Working Cargo Deck & Safety Bulwarks
    const cargoDeckGeo = new THREE.BoxGeometry(1.96, 0.10, 3.42);
    const cargoDeck = new THREE.Mesh(cargoDeckGeo, sovDeckMat);
    cargoDeck.position.set(0, 1.27, -1.28);
    cargoDeck.receiveShadow = true;

    const bulwarkSideGeo = new THREE.BoxGeometry(0.10, 0.32, 3.35);
    for (const bx of [-0.98, 0.98]) {
      const bulwark = new THREE.Mesh(bulwarkSideGeo, sovWhiteMat);
      bulwark.position.set(bx, 1.44, -1.32);
      this.sovRoot.add(bulwark);
    }

    // Two Offshore HVDC Spares Equipment Containers lashed on Aft Deck
    const containerGeo = new THREE.BoxGeometry(0.66, 0.56, 1.18);
    const containerA = new THREE.Mesh(containerGeo, sovTealMat);
    containerA.position.set(-0.46, 1.60, -2.18);
    const containerB = new THREE.Mesh(containerGeo, sovYellowMat);
    containerB.position.set(0.46, 1.60, -2.18);

    // 2. Terraced Arctic-White Multi-Deck Accommodation Block & 360-Degree DP2 Bridge
    const tier1Geo = new THREE.BoxGeometry(1.88, 0.84, 1.88);
    const tier1 = new THREE.Mesh(tier1Geo, sovWhiteMat);
    tier1.position.set(0, 1.68, 1.32);

    const tier1WinGeo = new THREE.BoxGeometry(1.94, 0.22, 1.44);
    const tier1Win = new THREE.Mesh(tier1WinGeo, sovBridgeGlassMat);
    tier1Win.position.set(0, 1.78, 1.38);

    const bridgeBlockGeo = new THREE.BoxGeometry(1.76, 0.68, 1.36);
    const bridgeBlock = new THREE.Mesh(bridgeBlockGeo, sovWhiteMat);
    bridgeBlock.position.set(0, 2.42, 1.48);
    bridgeBlock.castShadow = true;

    // Cantilevered Panoramic DP2 Bridge Wings + Wraparound Dark Sapphire Glass
    const bridgeWingGeo = new THREE.BoxGeometry(2.44, 0.24, 0.64);
    const bridgeWing = new THREE.Mesh(bridgeWingGeo, sovWhiteMat);
    bridgeWing.position.set(0, 2.26, 1.68);
    const bridgeGlassGeo = new THREE.BoxGeometry(2.38, 0.34, 1.16);
    const bridgeGlass = new THREE.Mesh(bridgeGlassGeo, sovBridgeGlassMat);
    bridgeGlass.position.set(0, 2.48, 1.60);
    const bridgeCapGeo = new THREE.BoxGeometry(1.86, 0.10, 1.48);
    const bridgeCap = new THREE.Mesh(bridgeCapGeo, sovOrangeMat);
    bridgeCap.position.set(0, 2.78, 1.48);

    // Bridge Roof Integrated Radar & VSAT Telemetry Mast
    const radarMastGeo = new THREE.CylinderGeometry(0.06, 0.11, 0.96, 8);
    const radarMast = new THREE.Mesh(radarMastGeo, sovWhiteMat);
    radarMast.position.set(0, 3.26, 1.42);

    this.sovRadarPivot.position.set(0, 3.74, 1.42);
    const radarBarGeo = new THREE.BoxGeometry(0.92, 0.08, 0.12);
    const radarBar = new THREE.Mesh(radarBarGeo, sovOrangeMat);
    this.sovRadarPivot.add(radarBar);

    const radomeGeo = new THREE.SphereGeometry(0.18, 10, 8);
    for (const rx of [-0.54, 0.54]) {
      const dome = new THREE.Mesh(radomeGeo, sovWhiteMat);
      dome.position.set(rx, 2.98, 1.24);
      this.sovRoot.add(dome);
    }

    // Marine Navigation Beacons (Port Red, Starboard Green, DP2 Cyan Telemetry Strip)
    const navGeo = new THREE.SphereGeometry(0.065, 8, 6);
    const portNav = new THREE.Mesh(navGeo, navRedMat);
    portNav.position.set(1.22, 2.38, 1.72);
    const stbdNav = new THREE.Mesh(navGeo, navGreenMat);
    stbdNav.position.set(-1.22, 2.38, 1.72);
    const dp2StripGeo = new THREE.BoxGeometry(1.68, 0.06, 0.08);
    const dp2Strip = new THREE.Mesh(dp2StripGeo, this.sovDp2BeaconMat);
    dp2Strip.position.set(0, 2.86, 2.22);

    this.sovRoot.add(
      lowerHull,
      upperHull,
      hullStripe,
      xBow,
      cargoDeck,
      containerA,
      containerB,
      tier1,
      tier1Win,
      bridgeBlock,
      bridgeWing,
      bridgeGlass,
      bridgeCap,
      radarMast,
      this.sovRadarPivot,
      portNav,
      stbdNav,
      dp2Strip,
    );

    // 3. Motion-Compensated Walk-to-Work (Ampelmann-Style) Pedestal Tower & Telescopic Gangway Bridge
    const w2wPedestalGeo = new THREE.CylinderGeometry(0.42, 0.52, 1.16, 10);
    const w2wPedestal = new THREE.Mesh(w2wPedestalGeo, sovOrangeMat);
    w2wPedestal.position.set(
      SOV_GANGWAY_PIVOT_LOCAL_X,
      1.84,
      SOV_GANGWAY_PIVOT_LOCAL_Z,
    );
    w2wPedestal.castShadow = true;
    const w2wCollarGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.14, 12);
    const w2wCollar = new THREE.Mesh(w2wCollarGeo, sovNavyMat);
    w2wCollar.position.set(
      SOV_GANGWAY_PIVOT_LOCAL_X,
      2.36,
      SOV_GANGWAY_PIVOT_LOCAL_Z,
    );
    this.sovRoot.add(w2wPedestal, w2wCollar);

    this.sovGangwayTurret.position.set(
      SOV_GANGWAY_PIVOT_LOCAL_X,
      SOV_GANGWAY_PIVOT_LOCAL_Y,
      SOV_GANGWAY_PIVOT_LOCAL_Z,
    );
    this.sovRoot.add(this.sovGangwayTurret);

    const turretHouseGeo = new THREE.BoxGeometry(0.76, 0.58, 0.84);
    const turretHouse = new THREE.Mesh(turretHouseGeo, sovWhiteMat);
    turretHouse.position.y = 0.22;
    this.sovGangwayTurret.add(turretHouse);

    // Luffing Outer Gangway Truss Bridge (+Z = outreach axis)
    this.sovGangwayLuff.position.set(0, 0.24, 0);
    this.sovGangwayTurret.add(this.sovGangwayLuff);

    const outerDeckGeo = new THREE.BoxGeometry(0.56, 0.10, SOV_GANGWAY_BASE_LEN);
    outerDeckGeo.translate(0, 0, SOV_GANGWAY_BASE_LEN * 0.5);
    const outerDeck = new THREE.Mesh(outerDeckGeo, sovNavyMat);

    const outerRailGeo = new THREE.BoxGeometry(0.06, 0.34, SOV_GANGWAY_BASE_LEN);
    outerRailGeo.translate(0, 0.18, SOV_GANGWAY_BASE_LEN * 0.5);
    for (const rx of [-0.26, 0.26]) {
      const rail = new THREE.Mesh(outerRailGeo, sovWhiteMat);
      rail.position.x = rx;
      this.sovGangwayLuff.add(rail);
    }
    const outerTopBarGeo = new THREE.BoxGeometry(0.58, 0.055, SOV_GANGWAY_BASE_LEN);
    outerTopBarGeo.translate(0, 0.35, SOV_GANGWAY_BASE_LEN * 0.5);
    const outerTopBar = new THREE.Mesh(outerTopBarGeo, sovOrangeMat);
    this.sovGangwayLuff.add(outerDeck, outerTopBar);

    // Inner Telescoping Stabilized Walkway Boom + Glowing Emerald/Amber Alignment Strip & Docking Bumper Claw
    this.sovGangwayLuff.add(this.sovGangwayTelescope);
    const innerLen = 2.2;
    const innerDeckGeo = new THREE.BoxGeometry(0.44, 0.09, innerLen);
    innerDeckGeo.translate(0, 0.02, innerLen * 0.5);
    const innerDeck = new THREE.Mesh(innerDeckGeo, sovDeckMat);

    const innerRailGeo = new THREE.BoxGeometry(0.05, 0.28, innerLen);
    innerRailGeo.translate(0, 0.16, innerLen * 0.5);
    for (const rx of [-0.20, 0.20]) {
      const rail = new THREE.Mesh(innerRailGeo, sovYellowMat);
      rail.position.x = rx;
      this.sovGangwayTelescope.add(rail);
    }

    const innerLedGeo = new THREE.BoxGeometry(0.48, 0.048, innerLen * 0.94);
    innerLedGeo.translate(0, 0.30, innerLen * 0.5);
    const innerLed = new THREE.Mesh(innerLedGeo, this.sovGangwayLedMat);

    const bumperGeo = new THREE.BoxGeometry(0.62, 0.36, 0.16);
    const bumper = new THREE.Mesh(bumperGeo, sovNavyMat);
    bumper.position.set(0, 0.12, innerLen);

    this.sovGangwayTelescope.add(innerDeck, innerLed, bumper);

    // 4. Twin Animated Seafoam Water Wake Ribbons trailing astern (-Z) from twin azimuth thrusters!
    const wakeGeo = new THREE.PlaneGeometry(5.6, 0.95);
    wakeGeo.rotateX(-Math.PI / 2);
    // Align texture UV +X along stern trail (-Z) so foam starts bright at transom and fades smoothly astern!
    wakeGeo.rotateY(Math.PI / 2);
    wakeGeo.translate(0, 0, -2.8);

    const wakeLeftMesh = new THREE.Mesh(wakeGeo, this.sovWakeMat);
    wakeLeftMesh.position.set(0.58, 0.16, -2.95);
    wakeLeftMesh.rotation.y = -0.19;

    const wakeRightMesh = new THREE.Mesh(wakeGeo, this.sovWakeMat);
    wakeRightMesh.position.set(-0.58, 0.16, -2.95);
    wakeRightMesh.rotation.y = 0.19;

    this.sovRoot.add(wakeLeftMesh, wakeRightMesh);

    this.reg.trackMany([
      lowerHullGeo,
      upperHullGeo,
      stripeGeo,
      xBowGeo,
      cargoDeckGeo,
      bulwarkSideGeo,
      containerGeo,
      tier1Geo,
      tier1WinGeo,
      bridgeBlockGeo,
      bridgeWingGeo,
      bridgeGlassGeo,
      bridgeCapGeo,
      radarMastGeo,
      radarBarGeo,
      radomeGeo,
      navGeo,
      dp2StripGeo,
      w2wPedestalGeo,
      w2wCollarGeo,
      turretHouseGeo,
      outerDeckGeo,
      outerRailGeo,
      outerTopBarGeo,
      innerDeckGeo,
      innerRailGeo,
      innerLedGeo,
      bumperGeo,
      wakeGeo,
    ]);

    return { wakeLeftMesh, wakeRightMesh };
  }

  /**
   * Builds an Airbus H145-style Twin-Rotor Offshore Maintenance Helicopter.
   * Local axes: +Z = Forward Nose, +Y = Up, skid bottom surface at EXACT y = 0.000!
   */
  private buildAirbusH145Helicopter(): void {
    this.hvdcGroup.add(this.helicopterRoot);

    const coastOrangeMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#7c2d12',
      emissiveIntensity: 0.14,
      roughness: 0.24,
      metalness: 0.22,
    });
    const arcticWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.26,
      metalness: 0.18,
    });
    const darkSlateMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.42,
      metalness: 0.65,
    });
    const canopyGlassMat = new THREE.MeshStandardMaterial({
      color: '#0c2742',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.18,
      roughness: 0.08,
      metalness: 0.88,
    });
    const carbonBladeMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.32,
      metalness: 0.55,
    });
    const tipYellowMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#ca8a04',
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.15,
    });
    const stripeCyanMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      emissive: '#0369a1',
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.25,
    });
    const navRedMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 2.4,
      roughness: 0.2,
    });
    const navGreenMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#22c55e',
      emissiveIntensity: 2.4,
      roughness: 0.2,
    });

    this.reg.trackMany([
      coastOrangeMat,
      arcticWhiteMat,
      darkSlateMat,
      canopyGlassMat,
      carbonBladeMat,
      tipYellowMat,
      stripeCyanMat,
      navRedMat,
      navGreenMat,
    ]);

    // 1. Twin Landing Skids (exact bottom tangent at local y = 0.000!)
    const skidTubeGeo = new THREE.CylinderGeometry(0.065, 0.065, 2.38, 10);
    skidTubeGeo.rotateX(Math.PI / 2);
    const skidTipGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.32, 8);
    const skidStrutGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.62, 8);

    for (const sx of [-0.66, 0.66]) {
      const skid = new THREE.Mesh(skidTubeGeo, darkSlateMat);
      skid.position.set(sx, 0.065, 0.10);
      skid.castShadow = true;

      const tip = new THREE.Mesh(skidTipGeo, darkSlateMat);
      tip.position.set(sx, 0.16, 1.36);
      tip.rotation.x = 0.72;

      for (const sz of [-0.45, 0.62]) {
        const strut = new THREE.Mesh(skidStrutGeo, darkSlateMat);
        strut.position.set(sx * 0.84, 0.34, sz);
        strut.rotation.z = sx > 0 ? 0.34 : -0.34;
        this.helicopterRoot.add(strut);
      }
      this.helicopterRoot.add(skid, tip);
    }

    // 2. Sculpted Aerodynamic Fuselage Silhouette
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-1.28, 0.56);
    hullShape.lineTo(1.22, 0.52);
    hullShape.quadraticCurveTo(1.88, 0.58, 1.94, 0.82);
    hullShape.quadraticCurveTo(1.85, 1.18, 1.05, 1.44);
    hullShape.lineTo(-0.98, 1.44);
    hullShape.quadraticCurveTo(-1.42, 1.34, -1.52, 0.92);
    hullShape.quadraticCurveTo(-1.48, 0.64, -1.28, 0.56);

    const fuselageGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 1.08,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.14,
      bevelThickness: 0.14,
    });
    fuselageGeo.translate(0, 0, -0.54);
    fuselageGeo.rotateY(-Math.PI / 2);
    normalizeBoxUVs(fuselageGeo, 0.32);
    fuselageGeo.computeVertexNormals();
    const fuselageMesh = new THREE.Mesh(fuselageGeo, arcticWhiteMat);
    fuselageMesh.castShadow = true;
    fuselageMesh.receiveShadow = true;
    this.helicopterRoot.add(fuselageMesh);

    // High-Vis Coast Orange Upper Fuselage Cowling + Nose Cap + Belly Stripe
    const upperCowlingGeo = new THREE.BoxGeometry(1.18, 0.34, 2.38);
    const upperCowling = new THREE.Mesh(upperCowlingGeo, coastOrangeMat);
    upperCowling.position.set(0, 1.38, -0.06);
    upperCowling.castShadow = true;

    const noseCapGeo = new THREE.SphereGeometry(0.46, 16, 12);
    const noseCap = new THREE.Mesh(noseCapGeo, coastOrangeMat);
    noseCap.scale.set(1.28, 0.72, 1.15);
    noseCap.position.set(0, 0.78, 1.66);

    const bellyGeo = new THREE.BoxGeometry(1.12, 0.18, 2.55);
    const belly = new THREE.Mesh(bellyGeo, darkSlateMat);
    belly.position.set(0, 0.52, 0.15);

    const sideBandGeo = new THREE.BoxGeometry(1.38, 0.18, 1.92);
    const sideBandOrange = new THREE.Mesh(sideBandGeo, coastOrangeMat);
    sideBandOrange.position.set(0, 0.74, -0.05);

    const sideBandCyanGeo = new THREE.BoxGeometry(1.39, 0.065, 1.75);
    const sideBandCyan = new THREE.Mesh(sideBandCyanGeo, stripeCyanMat);
    sideBandCyan.position.set(0, 0.86, -0.04);

    // Wraparound Dark Sapphire Glass Cockpit Canopy + Side Cabin Windows
    const canopyGeo = new THREE.SphereGeometry(0.70, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.64);
    const canopy = new THREE.Mesh(canopyGeo, canopyGlassMat);
    canopy.scale.set(1.04, 0.78, 1.38);
    canopy.position.set(0, 1.04, 1.18);
    canopy.rotation.x = 0.24;

    const sideWinGeo = new THREE.BoxGeometry(1.44, 0.34, 0.96);
    const sideWin = new THREE.Mesh(sideWinGeo, canopyGlassMat);
    sideWin.position.set(0, 1.11, -0.14);

    const cockpitSideDoorGeo = new THREE.BoxGeometry(1.42, 0.36, 0.66);
    const cockpitSideDoor = new THREE.Mesh(cockpitSideDoorGeo, canopyGlassMat);
    cockpitSideDoor.position.set(0, 1.08, 0.86);

    // Twin Upper Turboshaft Engine Nacelles + Exhaust Pipes (Signature H145 profile)
    const turbinePodGeo = new THREE.CylinderGeometry(0.20, 0.22, 1.12, 12);
    turbinePodGeo.rotateX(Math.PI / 2);
    const exhaustGeo = new THREE.CylinderGeometry(0.085, 0.10, 0.26, 8);
    exhaustGeo.rotateX(Math.PI / 2);
    for (const tx of [-0.28, 0.28]) {
      const pod = new THREE.Mesh(turbinePodGeo, coastOrangeMat);
      pod.position.set(tx, 1.56, -0.12);
      const exhaust = new THREE.Mesh(exhaustGeo, darkSlateMat);
      exhaust.position.set(tx, 1.54, -0.74);
      this.helicopterRoot.add(pod, exhaust);
    }

    // Side Offshore Rescue Winch Hoist Arm
    const hoistGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.42, 8);
    hoistGeo.rotateZ(Math.PI / 2);
    const hoist = new THREE.Mesh(hoistGeo, darkSlateMat);
    hoist.position.set(0.76, 1.24, 0.34);

    this.helicopterRoot.add(
      upperCowling,
      noseCap,
      belly,
      sideBandOrange,
      sideBandCyan,
      canopy,
      sideWin,
      cockpitSideDoor,
      hoist,
    );

    // 3. Tapered Offshore Orange-White Tail Boom + Swept Vertical Fin + Shrouded Fenestron Tail Rotor
    const tailBoomGeo = new THREE.CylinderGeometry(0.11, 0.26, 2.38, 12);
    tailBoomGeo.rotateX(Math.PI / 2);
    const tailBoom = new THREE.Mesh(tailBoomGeo, coastOrangeMat);
    tailBoom.position.set(0, 1.14, -2.35);
    tailBoom.castShadow = true;

    const tailWhiteBandGeo = new THREE.CylinderGeometry(0.16, 0.21, 0.72, 12);
    tailWhiteBandGeo.rotateX(Math.PI / 2);
    const tailWhiteBand = new THREE.Mesh(tailWhiteBandGeo, arcticWhiteMat);
    tailWhiteBand.position.set(0, 1.14, -2.02);

    const hStabGeo = new THREE.BoxGeometry(1.18, 0.055, 0.28);
    const hStab = new THREE.Mesh(hStabGeo, coastOrangeMat);
    hStab.position.set(0, 1.14, -2.68);
    const endPlateGeo = new THREE.BoxGeometry(0.045, 0.32, 0.32);
    for (const ex of [-0.59, 0.59]) {
      const ep = new THREE.Mesh(endPlateGeo, arcticWhiteMat);
      ep.position.set(ex, 1.14, -2.68);
      this.helicopterRoot.add(ep);
    }

    const finGeo = new THREE.BoxGeometry(0.13, 0.86, 0.52);
    const fin = new THREE.Mesh(finGeo, coastOrangeMat);
    fin.position.set(0, 1.68, -3.52);
    fin.rotation.x = -0.34;
    fin.castShadow = true;

    const fenestronShroudGeo = new THREE.TorusGeometry(0.32, 0.075, 10, 24);
    fenestronShroudGeo.rotateY(Math.PI / 2);
    const fenestronShroud = new THREE.Mesh(fenestronShroudGeo, arcticWhiteMat);
    fenestronShroud.position.set(0, 1.24, -3.48);

    this.tailRotorPivot.position.set(0, 1.24, -3.48);
    const tailBladeGeo = new THREE.BoxGeometry(0.035, 0.48, 0.065);
    const tailBladeA = new THREE.Mesh(tailBladeGeo, carbonBladeMat);
    const tailBladeB = new THREE.Mesh(tailBladeGeo, carbonBladeMat);
    tailBladeB.rotation.x = Math.PI / 2;
    this.tailRotorPivot.add(tailBladeA, tailBladeB);

    this.helicopterRoot.add(
      tailBoom,
      tailWhiteBand,
      hStab,
      fin,
      fenestronShroud,
      this.tailRotorPivot,
    );

    // 4. Main Rotor Mast + Spinning 4-Blade Carbon Main Rotor + Motion Blur Disc
    const mastGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.48, 12);
    const mast = new THREE.Mesh(mastGeo, darkSlateMat);
    mast.position.set(0, 1.72, 0.06);
    this.helicopterRoot.add(mast);

    this.mainRotorPivot.position.set(0, 1.94, 0.06);
    this.helicopterRoot.add(this.mainRotorPivot);

    const hubCapGeo = new THREE.CylinderGeometry(0.19, 0.21, 0.12, 14);
    const hubCap = new THREE.Mesh(hubCapGeo, darkSlateMat);
    this.mainRotorPivot.add(hubCap);

    const mainBladeGeo = new THREE.BoxGeometry(0.14, 0.028, 2.15);
    const mainTipGeo = new THREE.BoxGeometry(0.145, 0.032, 0.26);
    for (let b = 0; b < 4; b++) {
      const arm = new THREE.Group();
      arm.rotation.y = (b * Math.PI) / 2;
      const blade = new THREE.Mesh(mainBladeGeo, carbonBladeMat);
      blade.position.set(0, 0, 1.18);
      blade.castShadow = true;
      const tip = new THREE.Mesh(mainTipGeo, tipYellowMat);
      tip.position.set(0, 0, 2.26);
      arm.add(blade, tip);
      this.mainRotorPivot.add(arm);
    }

    const blurDiscGeo = new THREE.RingGeometry(0.36, 2.38, 36);
    blurDiscGeo.rotateX(-Math.PI / 2);
    const blurDisc = new THREE.Mesh(blurDiscGeo, this.rotorBlurMat);
    blurDisc.position.y = 0.015;
    this.mainRotorPivot.add(blurDisc);

    // 5. Aviation Navigation Strobe Beacons + Soft Landing Searchlight Cone (ZERO PointLights!)
    const navGeo = new THREE.SphereGeometry(0.06, 8, 6);
    const portLight = new THREE.Mesh(navGeo, navRedMat);
    portLight.position.set(-0.72, 0.84, 0.25);
    const stbdLight = new THREE.Mesh(navGeo, navGreenMat);
    stbdLight.position.set(0.72, 0.84, 0.25);
    const tailStrobe = new THREE.Mesh(navGeo, this.strobeWhiteMat);
    tailStrobe.position.set(0, 2.12, -3.68);
    const noseLens = new THREE.Mesh(navGeo, this.strobeWhiteMat);
    noseLens.position.set(0, 0.62, 1.98);

    const beamGeo = new THREE.ConeGeometry(0.55, 2.25, 14, 1, true);
    beamGeo.translate(0, -1.12, 0);
    const landingBeam = new THREE.Mesh(beamGeo, this.landingBeamMat);
    landingBeam.position.set(0, 0.54, 1.82);
    landingBeam.rotation.x = -0.35;

    this.helicopterRoot.add(portLight, stbdLight, tailStrobe, noseLens, landingBeam);

    // Harmonious maritime scale matching the 2.55-radius helideck & offshore crane
    this.helicopterRoot.scale.setScalar(0.96);

    this.reg.trackMany([
      skidTubeGeo,
      skidTipGeo,
      skidStrutGeo,
      fuselageGeo,
      upperCowlingGeo,
      noseCapGeo,
      bellyGeo,
      sideBandGeo,
      sideBandCyanGeo,
      canopyGeo,
      sideWinGeo,
      cockpitSideDoorGeo,
      turbinePodGeo,
      exhaustGeo,
      hoistGeo,
      tailBoomGeo,
      tailWhiteBandGeo,
      hStabGeo,
      endPlateGeo,
      finGeo,
      fenestronShroudGeo,
      tailBladeGeo,
      mastGeo,
      hubCapGeo,
      mainBladeGeo,
      mainTipGeo,
      blurDiscGeo,
      navGeo,
      beamGeo,
    ]);
  }

  private buildGaleWindStreaks(count: number): void {
    const streakGeo = new THREE.PlaneGeometry(14.5, 0.68);
    this.reg.track(streakGeo);

    let seed = 77421;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967295;
    };

    for (let i = 0; i < count; i++) {
      const bx = -46.0 + rand() * 82.0;
      const by = 4.2 + rand() * 11.2;
      const bz = -18.0 + rand() * 62.0;
      this.galeBasePos[i * 3] = bx;
      this.galeBasePos[i * 3 + 1] = by;
      this.galeBasePos[i * 3 + 2] = bz;
      this.galeSpeeds[i] = 24.0 + rand() * 18.0;

      const mesh = new THREE.Mesh(streakGeo, this.galeStreakMat);
      mesh.position.set(bx, by, bz);
      mesh.rotation.x = -0.35 + (rand() - 0.5) * 0.25;
      mesh.scale.set(0.75 + rand() * 0.75, 0.8 + rand() * 0.5, 1.0);
      this.galeMeshes.push(mesh);
      this.galeGroup.add(mesh);
    }

    this.galeGroup.visible = false;
    this.offshoreGroup.add(this.galeGroup);
  }

  private buildCleanGridHalo(): { innerMesh: THREE.Mesh; outerMesh: THREE.Mesh } {
    this.hvdcGroup.add(this.cleanHaloGroup);

    const innerGeo = new THREE.RingGeometry(5.6, 6.15, 48);
    innerGeo.rotateX(-Math.PI / 2);
    const innerMesh = new THREE.Mesh(innerGeo, this.cleanHaloInnerMat);
    innerMesh.position.set(0.2, 0.36, 0.2);

    const outerGeo = new THREE.RingGeometry(7.2, 7.62, 56);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMesh = new THREE.Mesh(outerGeo, this.cleanHaloOuterMat);
    outerMesh.position.set(0.2, 0.34, 0.2);

    // Radiant vertical emerald energy sheath enveloping the LFP BESS energy column
    const bessAuraGeo = new THREE.CylinderGeometry(0.95, 1.15, 3.1, 20, 1, true);
    const bessAura = new THREE.Mesh(bessAuraGeo, this.cleanBessAuraMat);
    bessAura.position.set(2.9, 5.2, -1.65);

    this.cleanHaloGroup.add(innerMesh, outerMesh, bessAura);
    this.reg.trackMany([innerGeo, outerGeo, bessAuraGeo]);
    return { innerMesh, outerMesh };
  }

  /**
   * Rebuilds the 6 glowing HVDC collector cables linking the nearest wind turbines to the HVDC Substation.
   * Called strictly on layout change (NEVER inside rAF!).
   */
  public syncTurbineCollectorLinks(
    turbineX: Float32Array,
    turbineZ: Float32Array,
    count: number,
  ): void {
    for (const entry of this.collectorPaths) {
      entry.mesh.geometry.dispose();
      this.collectorGroup.remove(entry.mesh);
    }
    this.collectorPaths.length = 0;

    if (count <= 0) return;

    const ranked: Array<{ idx: number; distSq: number }> = [];
    for (let i = 0; i < count; i++) {
      const dx = turbineX[i] - this.hvdcWorldPos.x;
      const dz = turbineZ[i] - this.hvdcWorldPos.z;
      ranked.push({ idx: i, distSq: dx * dx + dz * dz });
    }
    ranked.sort((a, b) => a.distSq - b.distSq);

    const linkCount = Math.min(6, ranked.length);
    for (let k = 0; k < linkCount; k++) {
      const idx = ranked[k].idx;
      const tx = turbineX[idx];
      const tz = turbineZ[idx];
      const sx = this.hvdcWorldPos.x + (k % 2 === 0 ? -1.4 : 1.4);
      const sz = this.hvdcWorldPos.z - 2.6;
      const mx = (tx + sx) * 0.5;
      const mz = (tz + sz) * 0.5;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(tx, 1.55, tz),
        new THREE.Vector3(tx * 0.72 + sx * 0.28, 0.95, tz * 0.72 + sz * 0.28),
        new THREE.Vector3(mx, 1.35 + (k % 3) * 0.25, mz),
        new THREE.Vector3(sx, 3.65, sz),
      ]);
      const tubeGeo = new THREE.TubeGeometry(curve, 22, 0.095, 6, false);
      const mesh = new THREE.Mesh(tubeGeo, this.collectorCableMat);
      this.collectorGroup.add(mesh);
      this.collectorPaths.push({ curve, mesh });
    }

    for (let i = 0; i < this.pulseCount; i++) {
      this.pulsePathIndex[i] = i % Math.max(1, this.collectorPaths.length);
    }
  }

  /** Updates the illuminated SCADA CanvasTexture ONLY when phase or headline KPIs change cleanly. */
  public syncScadaReadout(
    phase: ClimateActivityPhase,
    windMs: number,
    parkMw: number,
    socPct: number,
  ): void {
    const sig = `${phase}|${windMs.toFixed(1)}|${Math.round(parkMw)}|${Math.round(socPct)}`;
    if (sig === this.lastScadaSig || !this.scadaCtx) return;
    this.lastScadaSig = sig;
    paintScadaConsoleCanvas(this.scadaCtx, phase, windMs, parkMw, socPct);
    this.scadaTexture.needsUpdate = true;
  }

  /**
   * Zero-allocation per-frame animation update driven by ClimateActivityDirector snapshot.
   */
  public update(dt: number, snapshot: Readonly<ClimateChoreographySnapshot>): void {
    const simTime = snapshot.simTimeSec;

    // 1. Update Airbus H145 Helicopter pose + twin rotor spin + beacons
    this.helicopterRoot.position.set(snapshot.heliPosX, snapshot.heliPosY, snapshot.heliPosZ);
    this.helicopterRoot.rotation.set(
      snapshot.heliPitchRad,
      snapshot.heliYawRad,
      snapshot.heliRollRad,
      'YXZ',
    );
    if (dt > 0) {
      this.mainRotorAngle =
        (this.mainRotorAngle + dt * (2.6 + snapshot.heliMainRotorRpmNorm * 22.0)) % (Math.PI * 2);
      this.tailRotorAngle =
        (this.tailRotorAngle + dt * (4.0 + snapshot.heliTailRotorRpmNorm * 36.0)) % (Math.PI * 2);
    }
    this.mainRotorPivot.rotation.y = this.mainRotorAngle;
    this.tailRotorPivot.rotation.x = this.tailRotorAngle;
    this.rotorBlurMat.opacity = snapshot.heliRotorBlurOpacity;
    this.landingBeamMat.opacity = snapshot.heliLandingLightIntensity * 0.055;
    const strobePulse = Math.sin(simTime * 8.5) > 0.55 ? 3.2 : 0.7;
    this.strobeWhiteMat.emissiveIntensity = strobePulse;

    // 2. Primary Non-Human Actor: Articulated Offshore Knuckle-Boom Pedestal Crane kinematics
    this.craneTurretPivot.rotation.y = snapshot.craneSlewYawRad;
    this.craneMainBoomPivot.rotation.x = -snapshot.craneMainBoomPitchRad;
    this.craneKnucklePivot.rotation.x = -snapshot.craneKnucklePitchRad;
    // Counter-rotate hoist pivot so wire rope & cargo pod ALWAYS hang vertically under gravity!
    this.craneHoistPivot.rotation.x =
      snapshot.craneMainBoomPitchRad + snapshot.craneKnucklePitchRad;
    const hoistDrop = Math.max(0.18, snapshot.craneHoistDropM);
    this.craneHoistCableMesh.scale.y = hoistDrop;
    this.craneHookAssembly.position.y = -hoistDrop;
    this.craneCargoPodGroup.visible = snapshot.craneMode === 'cargo_transfer';

    // Exact analytic hydraulic piston pitch & rod extension between turret lug (0,0.22,0.44) & mid-boom lug!
    const midAttachDist = 1.28;
    const targetY = 0.86 + Math.sin(snapshot.craneMainBoomPitchRad) * midAttachDist - 0.14;
    const targetZ = -0.02 + Math.cos(snapshot.craneMainBoomPitchRad) * midAttachDist;
    const pistonDy = targetY - 0.22;
    const pistonDz = targetZ - 0.44;
    const pistonPitch = Math.atan2(pistonDy, Math.max(0.05, pistonDz));
    const pistonLen = Math.hypot(pistonDy, pistonDz);
    const rodLen = Math.max(0.25, pistonLen - 0.65);
    this.cranePistonLeftPivot.rotation.x = -pistonPitch;
    this.cranePistonRightPivot.rotation.x = -pistonPitch;
    this.cranePistonLeftRod.scale.z = rodLen;
    this.cranePistonRightRod.scale.z = rodLen;

    if (snapshot.craneBeaconAlert) {
      this.craneTipBeaconMat.color.set('#f59e0b');
      this.craneTipBeaconMat.emissive.set('#f97316');
      this.craneTipBeaconMat.emissiveIntensity = 1.6 + Math.sin(simTime * 9.5) * 1.4;
    } else if (snapshot.craneMode === 'cargo_transfer') {
      this.craneTipBeaconMat.color.set('#34d399');
      this.craneTipBeaconMat.emissive.set('#10b981');
      this.craneTipBeaconMat.emissiveIntensity = 2.0 + Math.sin(simTime * 4.0) * 0.6;
    } else {
      this.craneTipBeaconMat.color.set('#fbbf24');
      this.craneTipBeaconMat.emissive.set('#f59e0b');
      this.craneTipBeaconMat.emissiveIntensity = 1.5 + Math.sin(simTime * 3.5) * 0.5;
    }

    // 3. Automated HAPI Optical Glide-Slope Beacon, Helipad Perimeter, Doppler LiDAR & Windsock
    this.applyHelipadColorMode(snapshot.helipadRingColorMode, simTime);
    this.applyHapiGuidanceMode(snapshot.hapiMode, snapshot.hapiGlideBeamOpacity, simTime);

    if (dt > 0) {
      this.anemometerAngle =
        (this.anemometerAngle + dt * (2.8 + snapshot.anemometerSpinNorm * 7.6)) % (Math.PI * 2);
      this.lidarAngle =
        (this.lidarAngle + dt * (1.1 + snapshot.lidarScanSpinNorm * 2.2)) % (Math.PI * 2);
    }
    this.anemometerPivot.rotation.y = this.anemometerAngle;
    this.windVanePivot.rotation.y = 0.25 + Math.sin(simTime * 1.9) * 0.08 * snapshot.galeWindSpeedFactor;
    this.lidarHeadPivot.rotation.y = this.lidarAngle;

    if (snapshot.phase === 'gale_feather') {
      this.lidarBeamMat.color.set('#fbbf24');
      this.lidarLensMat.color.set('#fbbf24');
      this.lidarLensMat.emissive.set('#f59e0b');
      this.lidarBeamMat.opacity = 0.14;
    } else if (snapshot.phase === 'clean_dispatch') {
      this.lidarBeamMat.color.set('#34d399');
      this.lidarLensMat.color.set('#34d399');
      this.lidarLensMat.emissive.set('#10b981');
      this.lidarBeamMat.opacity = 0.13;
    } else {
      this.lidarBeamMat.color.set('#38bdf8');
      this.lidarLensMat.color.set('#38bdf8');
      this.lidarLensMat.emissive.set('#0ea5e9');
      this.lidarBeamMat.opacity = 0.11;
    }
    this.windsockPivot.rotation.y = 0.48 + Math.sin(simTime * 4.5) * 0.08;
    this.windsockPivot.rotation.z = -snapshot.windsockDroopRad;

    // 4. Secondary Non-Human Actor: Autonomous DP2 Offshore SOV + Active Motion-Compensated W2W Gangway
    this.lastSovPosX = snapshot.sovPosX;
    this.lastSovPosZ = snapshot.sovPosZ;
    this.lastSovHeadingYaw = snapshot.sovHeadingYawRad;
    this.lastSovWakeStrength = snapshot.sovWakeIntensity;

    this.sovRoot.position.set(snapshot.sovPosX, snapshot.sovHeaveY, snapshot.sovPosZ);
    this.sovRoot.rotation.set(
      snapshot.sovPitchRad,
      snapshot.sovHeadingYawRad,
      snapshot.sovRollRad,
      'YXZ',
    );
    this.sovRoot.updateMatrix();

    if (dt > 0) {
      this.sovRadarAngle = (this.sovRadarAngle + dt * 3.4) % (Math.PI * 2);
    }
    this.sovRadarPivot.rotation.y = this.sovRadarAngle;

    // Active Motion-Compensated Walk-to-Work Gangway: locks flush onto HVDC starboard reception deck!
    this.tmpVecA
      .set(SOV_GANGWAY_PIVOT_LOCAL_X, SOV_GANGWAY_PIVOT_LOCAL_Y, SOV_GANGWAY_PIVOT_LOCAL_Z)
      .applyMatrix4(this.sovRoot.matrix);
    this.tmpVecB.set(HVDC_W2W_LANDING_X + 0.42, HVDC_W2W_LANDING_Y + 0.16, HVDC_W2W_LANDING_Z);
    this.tmpVecC.copy(this.tmpVecB).sub(this.tmpVecA);
    this.tmpQuat.copy(this.sovRoot.quaternion).invert();
    this.tmpVecC.applyQuaternion(this.tmpQuat);

    const dockYaw = Math.atan2(this.tmpVecC.x, this.tmpVecC.z);
    const horizDist = Math.hypot(this.tmpVecC.x, this.tmpVecC.z);
    const dockPitch = Math.atan2(this.tmpVecC.y, Math.max(0.1, horizDist));
    const dockSpan = Math.hypot(horizDist, this.tmpVecC.y);

    // Smoothly slew turret first (0..0.45), then telescope bridge out to kiss HVDC reception pad (0.25..1.0)!
    const ext = snapshot.sovGangwayExtend;
    const slewU = Math.min(1, ext / 0.45);
    const slewEase = slewU * slewU * (3 - 2 * slewU);
    const teleU = Math.max(0, Math.min(1, (ext - 0.20) / 0.80));
    const teleEase = teleU * teleU * (3 - 2 * teleU);

    // Shortest-angle blend from aft transit stow (Math.PI) to live HVDC reception bearing (dockYaw)
    let yawDelta = ((dockYaw - Math.PI + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.sovGangwayTurret.rotation.y = Math.PI + yawDelta * slewEase;
    this.sovGangwayLuff.rotation.x = -(0.08 + (dockPitch - 0.08) * slewEase);

    const desiredTelescopeOut = Math.max(0.0, Math.min(2.15, dockSpan - SOV_GANGWAY_BASE_LEN - 0.12));
    this.sovGangwayTelescope.position.z = 0.06 + desiredTelescopeOut * teleEase;

    if (snapshot.sovGangwayLocked) {
      this.sovGangwayLedMat.color.set('#34d399');
      this.sovGangwayLedMat.emissive.set('#10b981');
      this.sovGangwayLedMat.emissiveIntensity = 2.5;
      this.w2wTargetBeaconMat.color.set('#34d399');
      this.w2wTargetBeaconMat.emissive.set('#10b981');
      this.w2wTargetBeaconMat.emissiveIntensity = 2.8;
      this.sovDp2BeaconMat.color.set('#34d399');
      this.sovDp2BeaconMat.emissive.set('#10b981');
    } else if (snapshot.phase === 'gale_feather') {
      this.sovGangwayLedMat.color.set('#fbbf24');
      this.sovGangwayLedMat.emissive.set('#f59e0b');
      this.sovGangwayLedMat.emissiveIntensity = 1.6 + Math.sin(simTime * 8.0) * 1.0;
      this.w2wTargetBeaconMat.color.set('#fbbf24');
      this.w2wTargetBeaconMat.emissive.set('#f59e0b');
      this.w2wTargetBeaconMat.emissiveIntensity = 1.5 + Math.sin(simTime * 8.0) * 1.1;
      this.sovDp2BeaconMat.color.set('#fbbf24');
      this.sovDp2BeaconMat.emissive.set('#f59e0b');
    } else {
      this.sovGangwayLedMat.color.set('#38bdf8');
      this.sovGangwayLedMat.emissive.set('#0ea5e9');
      this.sovGangwayLedMat.emissiveIntensity = 1.8;
      this.w2wTargetBeaconMat.color.set('#2dd4bf');
      this.w2wTargetBeaconMat.emissive.set('#14b8a6');
      this.w2wTargetBeaconMat.emissiveIntensity = 1.9 + Math.sin(simTime * 4.0) * 0.5;
      this.sovDp2BeaconMat.color.set('#38bdf8');
      this.sovDp2BeaconMat.emissive.set('#0ea5e9');
    }

    // Twin Animated Seafoam Water Wake Ribbons behind SOV stern
    const wakeScaleZ = 0.58 + snapshot.sovWakeIntensity * 0.72 + Math.sin(simTime * 4.4) * 0.05;
    const wakeScaleX = 0.85 + snapshot.sovWakeIntensity * 0.35;
    this.sovWakeLeftMesh.scale.set(wakeScaleX, 1.0, wakeScaleZ);
    this.sovWakeRightMesh.scale.set(wakeScaleX, 1.0, wakeScaleZ);
    this.sovWakeMat.opacity = 0.28 + snapshot.sovWakeIntensity * 0.58;

    // 5. Update Luminous Cyan-Emerald HVDC Power Pulses gliding along collector cables
    const pathCount = this.collectorPaths.length;
    if (pathCount > 0) {
      if (dt > 0) {
        this.pulseClock += dt * snapshot.hvdcPulseSpeed;
      }
      if (snapshot.phase === 'gale_feather') {
        this.hvdcPulseMat.color.set('#fbbf24');
        this.collectorCableMat.emissive.set('#d97706');
      } else if (snapshot.phase === 'clean_dispatch') {
        this.hvdcPulseMat.color.set('#34d399');
        this.collectorCableMat.emissive.set('#10b981');
      } else {
        this.hvdcPulseMat.color.set('#2dd4bf');
        this.collectorCableMat.emissive.set('#06b6d4');
      }
      this.hvdcPulseMat.opacity = 0.35 + snapshot.hvdcPulseIntensity * 0.62;
      this.collectorCableMat.emissiveIntensity = 0.3 + snapshot.hvdcPulseIntensity * 0.85;

      for (let i = 0; i < this.pulseCount; i++) {
        const entry = this.collectorPaths[this.pulsePathIndex[i] % pathCount];
        const u = (this.pulseOffsets[i] + this.pulseClock) % 1.0;
        const uNext = Math.min(0.999, u + 0.02);
        entry.curve.getPointAt(u, this.tmpVecA);
        entry.curve.getPointAt(uNext, this.tmpVecB);
        this.tmpObj.position.copy(this.tmpVecA);
        this.tmpObj.lookAt(this.tmpVecB);
        const s = 0.72 + Math.sin(u * Math.PI) * 0.55;
        this.tmpObj.scale.set(s, s, s);
        this.tmpObj.updateMatrix();
        this.hvdcPulseInst.setMatrixAt(i, this.tmpObj.matrix);
      }
      this.hvdcPulseInst.instanceMatrix.needsUpdate = true;
    }

    // 6. Update Amber Gale-Warning Wind Streaks (Phase 3)
    const galeVisible = snapshot.galeStreakOpacity > 0.02;
    this.galeGroup.visible = galeVisible;
    if (galeVisible) {
      this.galeStreakMat.opacity = snapshot.galeStreakOpacity;
      for (let i = 0; i < this.galeMeshes.length; i++) {
        const m = this.galeMeshes[i];
        const bx = this.galeBasePos[i * 3];
        const by = this.galeBasePos[i * 3 + 1];
        const bz = this.galeBasePos[i * 3 + 2];
        const span = 88.0;
        const shiftedX = ((bx + simTime * this.galeSpeeds[i] + 48.0) % span) - 48.0;
        m.position.set(shiftedX, by + Math.sin(simTime * 3.8 + i) * 0.35, bz);
      }
    }

    // 7. Update Emerald Net-Zero Balanced Grid Halo (Phase 4)
    const haloOp = snapshot.cleanHaloOpacity;
    this.cleanHaloGroup.visible = haloOp > 0.02;
    if (this.cleanHaloGroup.visible) {
      const breathe = 1.0 + Math.sin(simTime * 2.6) * 0.055;
      const outerBreathe = 1.0 + Math.sin(simTime * 2.6 - 0.9) * 0.07;
      this.cleanRingInnerMesh.scale.set(breathe, 1, breathe);
      this.cleanRingOuterMesh.scale.set(outerBreathe, 1, outerBreathe);
      this.cleanHaloInnerMat.opacity = haloOp * 0.72;
      this.cleanHaloOuterMat.opacity = haloOp * 0.52;
      this.cleanBessAuraMat.opacity = haloOp * 0.44;
    }
  }

  private applyHapiGuidanceMode(
    mode: HapiGuidanceMode,
    beamOpacity: number,
    simTime: number,
  ): void {
    const beamVisible = beamOpacity > 0.02;
    this.hapiBeamGroup.visible = beamVisible;
    const sweep = 0.85 + Math.sin(simTime * 5.2) * 0.15;

    if (mode === 'deck_closed_amber') {
      const flash = Math.sin(simTime * 8.5) > 0 ? 3.1 : 0.6;
      this.hapiLensEmeraldMat.color.set('#fbbf24');
      this.hapiLensEmeraldMat.emissive.set('#f59e0b');
      this.hapiLensEmeraldMat.emissiveIntensity = flash;
      this.hapiLensAmberMat.emissiveIntensity = flash;
      this.hapiGlideBeamEmeraldMat.opacity = 0;
      this.hapiGlideBeamAmberMat.opacity = 0;
    } else if (mode === 'deck_locked') {
      this.hapiLensEmeraldMat.color.set('#34d399');
      this.hapiLensEmeraldMat.emissive.set('#10b981');
      this.hapiLensEmeraldMat.emissiveIntensity = 2.9;
      this.hapiLensAmberMat.emissiveIntensity = 0.8;
      this.hapiGlideBeamEmeraldMat.opacity = beamOpacity * 0.12;
      this.hapiGlideBeamAmberMat.opacity = beamOpacity * 0.04;
    } else if (mode === 'departure_clear') {
      this.hapiLensEmeraldMat.color.set('#34d399');
      this.hapiLensEmeraldMat.emissive.set('#10b981');
      this.hapiLensEmeraldMat.emissiveIntensity = 2.6 * sweep;
      this.hapiLensAmberMat.emissiveIntensity = 1.4;
      this.hapiGlideBeamEmeraldMat.opacity = beamOpacity * 0.14 * sweep;
      this.hapiGlideBeamAmberMat.opacity = beamOpacity * 0.05;
    } else {
      // 'glide_active'
      this.hapiLensEmeraldMat.color.set('#34d399');
      this.hapiLensEmeraldMat.emissive.set('#10b981');
      this.hapiLensEmeraldMat.emissiveIntensity = 2.8 * sweep;
      this.hapiLensAmberMat.emissiveIntensity = 2.2 * sweep;
      this.hapiGlideBeamEmeraldMat.opacity = beamOpacity * 0.15 * sweep;
      this.hapiGlideBeamAmberMat.opacity = beamOpacity * 0.09 * sweep;
    }
  }

  private applyHelipadColorMode(mode: HelipadRingColorMode, simTime: number): void {
    const pulse = 0.78 + Math.sin(simTime * 4.2) * 0.22;
    if (mode === 'gale_amber') {
      this.tmpColor.set('#f59e0b');
      this.helipadGlowRingMat.color.copy(this.tmpColor);
      this.helipadStrobeMat.color.set('#fbbf24');
      this.helipadStrobeMat.emissive.set('#f59e0b');
      this.helipadStrobeMat.emissiveIntensity = 1.6 + Math.sin(simTime * 7.5) * 1.1;
      this.helipadGlowRingMat.opacity = 0.72 + Math.sin(simTime * 7.5) * 0.22;
    } else if (mode === 'touchdown_lock') {
      this.tmpColor.set('#34d399');
      this.helipadGlowRingMat.color.copy(this.tmpColor);
      this.helipadStrobeMat.color.set('#6ee7b7');
      this.helipadStrobeMat.emissive.set('#10b981');
      this.helipadStrobeMat.emissiveIntensity = 2.6;
      this.helipadGlowRingMat.opacity = 0.96;
    } else if (mode === 'clean_emerald') {
      this.tmpColor.set('#10b981');
      this.helipadGlowRingMat.color.copy(this.tmpColor);
      this.helipadStrobeMat.color.set('#34d399');
      this.helipadStrobeMat.emissive.set('#10b981');
      this.helipadStrobeMat.emissiveIntensity = 2.4 * pulse;
      this.helipadGlowRingMat.opacity = 0.92;
    } else {
      // 'approach_green'
      this.tmpColor.set('#22c55e');
      this.helipadGlowRingMat.color.copy(this.tmpColor);
      this.helipadStrobeMat.color.set('#4ade80');
      this.helipadStrobeMat.emissive.set('#22c55e');
      this.helipadStrobeMat.emissiveIntensity = 2.1 * pulse;
      this.helipadGlowRingMat.opacity = 0.86 * pulse;
    }
  }

  public dispose(): void {
    for (const entry of this.collectorPaths) {
      entry.mesh.geometry.dispose();
      this.collectorGroup.remove(entry.mesh);
    }
    this.collectorPaths.length = 0;
  }
}
