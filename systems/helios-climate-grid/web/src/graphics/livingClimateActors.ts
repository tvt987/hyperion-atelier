import * as THREE from 'three';
import { DisposableRegistry } from './proceduralPbrFoundry';
import {
  HELIPAD_CENTER_X,
  HELIPAD_CENTER_Z,
  HELIPAD_DECK_TOP_Y,
  type ClimateActivityPhase,
  type ClimateChoreographySnapshot,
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

/** Renders the procedural illuminated SCADA Grid Inertia & Wind Forecast screen onto a 512x320 Canvas. */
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
    { label: string; bg: string; fg: string; freq: string }
  > = {
    approach: { label: 'HELI APPROACH', bg: '#065f46', fg: '#6ee7b7', freq: '50.01 Hz' },
    touchdown: { label: 'PAD TOUCHDOWN', bg: '#047857', fg: '#a7f3d0', freq: '50.00 Hz' },
    gale_feather: { label: 'GALE 11 FEATHER', bg: '#92400e', fg: '#fde68a', freq: '49.94 Hz' },
    clean_dispatch: { label: '100% CLEAN HVDC', bg: '#059669', fg: '#ecfdf5', freq: '50.00 Hz' },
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
  ctx.fillText('WIND CORRIDOR', 176, 72);
  ctx.fillText('HVDC EXPORT', 346, 72);

  ctx.fillStyle = phase === 'gale_feather' ? '#fbbf24' : '#34d399';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText(cfg.freq, 18, 102);

  const shownWind = phase === 'gale_feather' ? 28.4 : windMs;
  ctx.fillStyle = phase === 'gale_feather' ? '#f97316' : '#7dd3fc';
  ctx.fillText(`${shownWind.toFixed(1)} m/s`, 176, 102);

  const shownMw = phase === 'gale_feather' ? parkMw * 0.14 : phase === 'clean_dispatch' ? parkMw * 1.18 : parkMw;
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

  // Bottom BESS SoC progress ribbon
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.fillText(`LFP BESS RESERVES: ${socPct.toFixed(1)}%   |   HELIPAD: ${phase === 'touchdown' || phase === 'gale_feather' ? 'OCCUPIED' : 'CLEAR'}`, 18, 272);

  ctx.fillStyle = '#0f2942';
  ctx.fillRect(18, 284, 476, 18);
  ctx.fillStyle = phase === 'gale_feather' ? '#f59e0b' : '#10b981';
  ctx.fillRect(18, 284, Math.max(24, (476 * Math.min(100, Math.max(10, socPct))) / 100), 18);
}

/**
 * Manages ALL Wave 18 Living World 3D actors inside the North Sea Offshore scene:
 *  - Upgraded glowing green-ringed 'H' Helipad with 12 perimeter landing strobes
 *  - Illuminated SCADA Operations Catwalk Deck & dynamic CanvasTexture Grid Inertia console
 *  - Sculpted 3D Offshore Grid Operations Engineer (expressive smiling face, 3D sclera/iris/pupil/catchlights,
 *    natural blinking, tilted-back safety hard hat, hi-vis yellow/navy parka, articulated marshaling arms & wands)
 *  - Airbus H145-style Twin-Rotor Offshore Maintenance Helicopter (high-vis orange-white coast livery,
 *    dark glass canopy with pilot silhouette, twin spinning main & fenestron tail rotors, flush skids)
 *  - Luminous Cyan-Emerald HVDC Power Pulses surging from turbines to substation
 *  - Amber Gale-Warning Wind Streaks (Phase 3) & Emerald Net-Zero Balanced Grid Halo (Phase 4)
 *
 * Strictly ZERO THREE.PointLight, ZERO per-frame allocations, complete dispose().
 */
export class LivingClimateActorsRig {
  private readonly hvdcGroup: THREE.Group;
  private readonly offshoreGroup: THREE.Group;
  private readonly hvdcWorldPos: THREE.Vector3;
  private readonly reg: DisposableRegistry;

  // Helipad & perimeter lights
  private readonly helipadGroup = new THREE.Group();
  private readonly helipadGlowRingMat: THREE.MeshBasicMaterial;
  private readonly helipadStrobeMat: THREE.MeshStandardMaterial;

  // SCADA console screen
  private readonly scadaCanvas: HTMLCanvasElement;
  private readonly scadaCtx: CanvasRenderingContext2D | null;
  private readonly scadaTexture: THREE.CanvasTexture;
  private lastScadaSig = '';

  // Sculpted Offshore Grid Operations Engineer hierarchy
  private readonly engineerRoot = new THREE.Group();
  private readonly engineerTorso = new THREE.Group();
  private readonly engineerHead = new THREE.Group();
  private readonly engineerEyesGroup = new THREE.Group();
  private readonly engineerLeftArm = new THREE.Group();
  private readonly engineerRightArm = new THREE.Group();
  private readonly engineerLeftForearm = new THREE.Group();
  private readonly engineerRightForearm = new THREE.Group();
  private readonly wandMat: THREE.MeshStandardMaterial;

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
  private readonly tmpColor = new THREE.Color();

  public constructor(options: LivingClimateActorsOptions) {
    this.hvdcGroup = options.hvdcGroup;
    this.offshoreGroup = options.offshoreGroup;
    this.hvdcWorldPos = options.hvdcWorldPos.clone();
    this.reg = options.registry;

    // 1. Upgraded Glowing Green-Ringed 'H' Helipad Platform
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
    this.reg.trackMany([this.helipadGlowRingMat, this.helipadStrobeMat]);
    this.buildHelipadAssembly();

    // 2. Illuminated SCADA Operations Catwalk Deck + Procedural CanvasTexture Console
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
    this.reg.track(this.scadaTexture);
    this.buildScadaCatwalkAndConsole();

    // 3. Sculpted 3D Offshore Grid Operations Engineer
    this.wandMat = new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#ff6b00',
      emissiveIntensity: 2.4,
      roughness: 0.2,
      metalness: 0.1,
    });
    this.reg.track(this.wandMat);
    this.buildOffshoreEngineer();

    // 4. Airbus H145-Style Twin-Rotor Offshore Maintenance Helicopter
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

    // 5. Dynamic HVDC Collector Cables & Luminous Power Pulses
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

    // 6. Amber Gale-Warning Wind Streaks (Phase 3)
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

    // 7. Emerald Net-Zero Balanced Grid Halo (Phase 4)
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

  private buildHelipadAssembly(): void {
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
    this.reg.trackMany([sideMat, topMat, yellowStrutMat, safetyNetMat]);

    // Circular helideck plate (height = 0.28 -> top at local +0.14 == HELIPAD_DECK_TOP_Y!)
    const padGeo = new THREE.CylinderGeometry(2.55, 2.48, 0.28, 32);
    const padMesh = new THREE.Mesh(padGeo, [sideMat, topMat, sideMat]);
    padMesh.castShadow = true;
    padMesh.receiveShadow = true;
    this.helipadGroup.add(padMesh);

    // Glowing Green Perimeter Halo Ring sitting flush at top rim (+0.148)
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

    // 12 Emissive Green Perimeter Touchdown Strobe Lights
    const strobeGeo = new THREE.SphereGeometry(0.085, 8, 6);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const strobe = new THREE.Mesh(strobeGeo, this.helipadStrobeMat);
      strobe.position.set(Math.cos(a) * 2.48, 0.18, Math.sin(a) * 2.48);
      this.helipadGroup.add(strobe);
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

    this.reg.trackMany([padGeo, glowRingGeo, netGeo, strobeGeo, strutGeo]);
  }

  private buildScadaCatwalkAndConsole(): void {
    const deckGroup = new THREE.Group();
    deckGroup.position.set(-1.55, 6.45, 2.35);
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
      consoleGlowTrimMat,
      screenMat,
    ]);

    // Catwalk Steel Mezzanine Deck (top at local +0.09 == world y = 6.54!)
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

    // Safety guardrails along back-left & right edges (front kept open-low at knee height so Engineer is 100% unobstructed!)
    const postGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.88, 6);
    const railSideGeo = new THREE.CylinderGeometry(0.032, 0.032, 2.65, 6);
    railSideGeo.rotateX(Math.PI / 2);
    for (const sideX of [-2.48, 2.48]) {
      const topRail = new THREE.Mesh(railSideGeo, yellowRailMat);
      topRail.position.set(sideX, 0.94, 0);
      deckGroup.add(topRail);
      for (const pz of [-1.25, 0, 1.25]) {
        const post = new THREE.Mesh(postGeo, yellowRailMat);
        post.position.set(sideX, 0.52, pz);
        deckGroup.add(post);
      }
    }
    // Low front toe-kick rail (y = 0.26) — keeps safety look while NEVER crossing Engineer's torso or face
    const frontToeGeo = new THREE.BoxGeometry(5.04, 0.12, 0.06);
    const frontToe = new THREE.Mesh(frontToeGeo, yellowRailMat);
    frontToe.position.set(0, 0.16, 1.34);
    deckGroup.add(frontToe);

    // Illuminated SCADA Grid Inertia & Wind Forecast Console on left side of catwalk
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(-1.15, 0.09, -0.22);
    consoleGroup.rotation.y = -0.32; // Angled smoothly toward both camera (-X,+Z) and Engineer!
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

    // Armored Widescreen SCADA Display Housing + Glowing Screen facing 3/4 camera (+Z)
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

    this.reg.trackMany([
      catwalkGeo,
      beamGeo,
      postGeo,
      railSideGeo,
      frontToeGeo,
      pedestalGeo,
      deskLipGeo,
      statusBarGeo,
      hoodGeo,
      screenGeo,
    ]);
  }

  /**
   * Builds the Sculpted 3D Offshore Grid Operations Engineer standing cleanly on the SCADA catwalk.
   * CRITICAL FACE CRAFT: Hair cap & safety hard-hat are tilted cleanly BACKWARD (rotation.x = -0.68 / -0.48)
   * so forehead, arched eyebrows, 3D eyes (sclera + iris + pupil + bright white catchlight), nose,
   * and upward-curved warm smiling mouth are 100% open, bright, and expressive!
   */
  private buildOffshoreEngineer(): void {
    this.engineerRoot.position.set(-0.92, 6.54, 2.48);
    this.hvdcGroup.add(this.engineerRoot);

    const bootMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.72,
      metalness: 0.15,
    });
    const navyPantMat = new THREE.MeshStandardMaterial({
      color: '#172e4f',
      roughness: 0.68,
      metalness: 0.08,
    });
    const hiVisYellowMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#713f12',
      emissiveIntensity: 0.16,
      roughness: 0.48,
      metalness: 0.06,
    });
    const reflectiveBandMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      emissive: '#cbd5e1',
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.65,
    });
    const collarOrangeMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      roughness: 0.5,
      metalness: 0.06,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: '#f4c6a0',
      emissive: '#522f18',
      emissiveIntensity: 0.18,
      roughness: 0.56,
      metalness: 0.02,
    });
    const cheekMat = new THREE.MeshStandardMaterial({
      color: '#f09c86',
      emissive: '#59231a',
      emissiveIntensity: 0.12,
      roughness: 0.65,
      metalness: 0.0,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: '#2b1d14',
      roughness: 0.75,
      metalness: 0.05,
    });
    const hardHatMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#334155',
      emissiveIntensity: 0.14,
      roughness: 0.26,
      metalness: 0.15,
    });
    const hatStripeMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      emissive: '#0284c7',
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.2,
    });
    const scleraMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e2e8f0',
      emissiveIntensity: 0.25,
      roughness: 0.2,
      metalness: 0.0,
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: '#1e3a5f',
      roughness: 0.18,
      metalness: 0.1,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: '#020617' });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const smileMat = new THREE.MeshStandardMaterial({
      color: '#b4534a',
      emissive: '#5c2320',
      emissiveIntensity: 0.15,
      roughness: 0.45,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.65,
      metalness: 0.12,
    });
    const handleMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.55,
      metalness: 0.35,
    });

    this.reg.trackMany([
      bootMat,
      navyPantMat,
      hiVisYellowMat,
      reflectiveBandMat,
      collarOrangeMat,
      skinMat,
      cheekMat,
      hairMat,
      hardHatMat,
      hatStripeMat,
      scleraMat,
      irisMat,
      pupilMat,
      catchlightMat,
      smileMat,
      gloveMat,
      handleMat,
    ]);

    // 1. Boots & Marine Work Trousers (y = 0.0 .. 0.88)
    const bootGeo = new THREE.BoxGeometry(0.16, 0.15, 0.27);
    const legGeo = new THREE.CylinderGeometry(0.095, 0.082, 0.74, 12);
    const shinBandGeo = new THREE.CylinderGeometry(0.091, 0.088, 0.06, 12);
    for (const sx of [-0.125, 0.125]) {
      const boot = new THREE.Mesh(bootGeo, bootMat);
      boot.position.set(sx, 0.075, 0.035);
      boot.castShadow = true;
      const leg = new THREE.Mesh(legGeo, navyPantMat);
      leg.position.set(sx, 0.51, 0);
      leg.castShadow = true;
      const band = new THREE.Mesh(shinBandGeo, reflectiveBandMat);
      band.position.set(sx, 0.31, 0);
      this.engineerRoot.add(boot, leg, band);
    }

    // 2. Torso Group (subtle breathing motion attached here!)
    this.engineerTorso.position.set(0, 0.88, 0);
    this.engineerRoot.add(this.engineerTorso);

    // Lower navy offshore coat skirt + upper high-vis yellow safety parka
    const pelvisGeo = new THREE.BoxGeometry(0.42, 0.22, 0.24);
    const pelvis = new THREE.Mesh(pelvisGeo, navyPantMat);
    pelvis.position.set(0, 0.08, 0);
    pelvis.castShadow = true;

    const chestGeo = new THREE.BoxGeometry(0.46, 0.44, 0.26);
    const chest = new THREE.Mesh(chestGeo, hiVisYellowMat);
    chest.position.set(0, 0.36, 0);
    chest.castShadow = true;

    // 3M Silver Reflective Safety Cross-Bands (horizontal + twin vertical harness stripes)
    const waistReflectGeo = new THREE.BoxGeometry(0.475, 0.055, 0.275);
    const waistReflect = new THREE.Mesh(waistReflectGeo, reflectiveBandMat);
    waistReflect.position.set(0, 0.25, 0);

    const chestReflectGeo = new THREE.BoxGeometry(0.475, 0.055, 0.275);
    const chestReflect = new THREE.Mesh(chestReflectGeo, reflectiveBandMat);
    chestReflect.position.set(0, 0.44, 0);

    const strapGeo = new THREE.BoxGeometry(0.055, 0.42, 0.275);
    const strapL = new THREE.Mesh(strapGeo, reflectiveBandMat);
    strapL.position.set(-0.13, 0.37, 0);
    const strapR = new THREE.Mesh(strapGeo, reflectiveBandMat);
    strapR.position.set(0.13, 0.37, 0);

    // Offshore Safety Collar & VHF Radio Handset
    const collarGeo = new THREE.TorusGeometry(0.14, 0.042, 8, 16);
    collarGeo.rotateX(Math.PI / 2);
    const collar = new THREE.Mesh(collarGeo, collarOrangeMat);
    collar.position.set(0, 0.58, 0.01);

    const radioGeo = new THREE.BoxGeometry(0.065, 0.11, 0.04);
    const radio = new THREE.Mesh(radioGeo, handleMat);
    radio.position.set(-0.15, 0.46, 0.145);

    const neckGeo = new THREE.CylinderGeometry(0.072, 0.082, 0.13, 12);
    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.set(0, 0.64, 0);

    this.engineerTorso.add(
      pelvis,
      chest,
      waistReflect,
      chestReflect,
      strapL,
      strapR,
      collar,
      radio,
      neck,
    );

    // 3. Sculpted Expressive 3D Head (open, bright, smiling, ZERO hair/hat covering front +Z face!)
    this.engineerHead.position.set(0, 0.84, 0.01);
    this.engineerTorso.add(this.engineerHead);

    const headGeo = new THREE.SphereGeometry(0.195, 22, 16);
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.scale.set(0.95, 1.07, 0.96);
    headMesh.castShadow = true;
    this.engineerHead.add(headMesh);

    // Back-tilted dark brown hair cap (strictly behind forehead — NEVER touches +Z face!)
    const hairGeo = new THREE.SphereGeometry(0.202, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44);
    const hairMesh = new THREE.Mesh(hairGeo, hairMat);
    hairMesh.position.set(0, 0.025, -0.058);
    hairMesh.rotation.x = -0.68;
    this.engineerHead.add(hairMesh);

    // Offshore White Safety Hard Hat tilted cleanly BACKWARD (thetaLength = 0.45*PI, rotation.x = -0.48)
    const hardHatGeo = new THREE.SphereGeometry(0.218, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.45);
    const hardHat = new THREE.Mesh(hardHatGeo, hardHatMat);
    hardHat.position.set(0, 0.068, -0.028);
    hardHat.rotation.x = -0.48;
    hardHat.castShadow = true;
    this.engineerHead.add(hardHat);

    // Subtle top ridge + cyan Helios stripe on hard hat crown
    const hatRidgeGeo = new THREE.BoxGeometry(0.052, 0.04, 0.25);
    const hatRidge = new THREE.Mesh(hatRidgeGeo, hatStripeMat);
    hatRidge.position.set(0, 0.255, -0.095);
    hatRidge.rotation.x = -0.44;
    this.engineerHead.add(hatRidge);

    // High angled visor brim sitting well ABOVE the eyebrows (y = +0.165)
    const visorGeo = new THREE.CylinderGeometry(0.20, 0.215, 0.022, 16, 1, false, -0.95, 1.9);
    const visor = new THREE.Mesh(visorGeo, hardHatMat);
    visor.position.set(0, 0.162, 0.048);
    visor.rotation.x = -0.36;
    this.engineerHead.add(visor);

    // Expressive 3D Eyes Group (sclera + dark iris + deep pupil + crisp white catchlight + blinking!)
    this.engineerEyesGroup.position.set(0, 0.024, 0.168);
    this.engineerHead.add(this.engineerEyesGroup);

    const scleraGeo = new THREE.SphereGeometry(0.031, 12, 10);
    const irisGeo = new THREE.SphereGeometry(0.018, 10, 8);
    const pupilGeo = new THREE.SphereGeometry(0.010, 8, 8);
    const catchGeo = new THREE.SphereGeometry(0.006, 6, 6);
    for (const ex of [-0.064, 0.064]) {
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(ex, 0, 0);

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.06, 0.92, 0.52);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.set(0, 0, 0.014);
      iris.scale.set(1.0, 1.0, 0.55);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(0, 0, 0.021);
      pupil.scale.set(1.0, 1.0, 0.45);

      const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
      catchlight.position.set(0.008, 0.008, 0.026);

      eyeSocket.add(sclera, iris, pupil, catchlight);
      this.engineerEyesGroup.add(eyeSocket);
    }

    // Arched Expressive Eyebrows
    const browGeo = new THREE.BoxGeometry(0.058, 0.013, 0.014);
    const browL = new THREE.Mesh(browGeo, hairMat);
    browL.position.set(-0.064, 0.068, 0.172);
    browL.rotation.z = 0.14;
    const browR = new THREE.Mesh(browGeo, hairMat);
    browR.position.set(0.064, 0.068, 0.172);
    browR.rotation.z = -0.14;
    this.engineerHead.add(browL, browR);

    // Sculpted Nose + Warm Rosy Cheeks
    const noseGeo = new THREE.SphereGeometry(0.024, 10, 8);
    const nose = new THREE.Mesh(noseGeo, skinMat);
    nose.position.set(0, -0.014, 0.188);
    nose.scale.set(0.85, 1.15, 0.95);
    this.engineerHead.add(nose);

    const cheekGeo = new THREE.SphereGeometry(0.028, 10, 8);
    for (const cx of [-0.092, 0.092]) {
      const cheek = new THREE.Mesh(cheekGeo, cheekMat);
      cheek.position.set(cx, -0.024, 0.148);
      cheek.scale.set(1.1, 0.72, 0.4);
      this.engineerHead.add(cheek);
    }

    // Upward-Curved Warm Smiling 3D Mouth + Subtle Bright Smile Accent
    const smileGeo = new THREE.TorusGeometry(0.044, 0.0095, 8, 16, Math.PI * 0.80);
    const smile = new THREE.Mesh(smileGeo, smileMat);
    smile.position.set(0, -0.056, 0.168);
    smile.rotation.z = Math.PI * 1.10; // Midpoint at bottom (-Y), corners curving UP into a warm smile!
    this.engineerHead.add(smile);

    const teethGeo = new THREE.BoxGeometry(0.044, 0.012, 0.01);
    const teeth = new THREE.Mesh(teethGeo, scleraMat);
    teeth.position.set(0, -0.078, 0.169);
    this.engineerHead.add(teeth);

    // Ears + Offshore Aviation Comms Headset Earcups
    const earCupGeo = new THREE.CylinderGeometry(0.046, 0.046, 0.042, 12);
    earCupGeo.rotateZ(Math.PI / 2);
    for (const ex of [-0.192, 0.192]) {
      const cup = new THREE.Mesh(earCupGeo, handleMat);
      cup.position.set(ex, 0.004, -0.012);
      this.engineerHead.add(cup);
    }

    // 4. Articulated Left & Right Arms + Forearms + Luminous Marshaling Wands
    const upperArmGeo = new THREE.CylinderGeometry(0.068, 0.062, 0.32, 10);
    upperArmGeo.translate(0, -0.15, 0);
    const cuffReflectGeo = new THREE.CylinderGeometry(0.066, 0.066, 0.045, 10);
    const forearmGeo = new THREE.CylinderGeometry(0.058, 0.052, 0.28, 10);
    forearmGeo.translate(0, -0.13, 0);
    const handGeo = new THREE.SphereGeometry(0.054, 10, 8);
    const wandHandleGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.12, 8);
    const wandTipGeo = new THREE.CylinderGeometry(0.028, 0.026, 0.34, 10);

    const buildArm = (
      side: -1 | 1,
      shoulderPivot: THREE.Group,
      forearmPivot: THREE.Group,
    ): void => {
      shoulderPivot.position.set(side * 0.285, 0.52, 0);
      this.engineerTorso.add(shoulderPivot);

      const upperArm = new THREE.Mesh(upperArmGeo, hiVisYellowMat);
      upperArm.castShadow = true;
      const band = new THREE.Mesh(cuffReflectGeo, reflectiveBandMat);
      band.position.set(0, -0.22, 0);
      shoulderPivot.add(upperArm, band);

      forearmPivot.position.set(0, -0.30, 0);
      shoulderPivot.add(forearmPivot);

      const forearm = new THREE.Mesh(forearmGeo, navyPantMat);
      forearm.castShadow = true;
      const hand = new THREE.Mesh(handGeo, gloveMat);
      hand.position.set(0, -0.28, 0);

      // Luminous Marshaling Wand extending cleanly outward along forearm (never crosses face!)
      const wandGroup = new THREE.Group();
      wandGroup.position.set(0, -0.31, 0.02);
      wandGroup.rotation.x = Math.PI; // points straight outward along the extended forearm axis
      const wHandle = new THREE.Mesh(wandHandleGeo, handleMat);
      wHandle.position.set(0, 0.05, 0);
      const wTip = new THREE.Mesh(wandTipGeo, this.wandMat);
      wTip.position.set(0, 0.28, 0);
      wandGroup.add(wHandle, wTip);

      forearmPivot.add(forearm, hand, wandGroup);
    };

    buildArm(-1, this.engineerLeftArm, this.engineerLeftForearm);
    buildArm(1, this.engineerRightArm, this.engineerRightForearm);

    // Slight heroic architectural scale (height ~2.05u) for super crisp facial & wand readability
    this.engineerRoot.scale.setScalar(1.12);

    this.reg.trackMany([
      bootGeo,
      legGeo,
      shinBandGeo,
      pelvisGeo,
      chestGeo,
      waistReflectGeo,
      chestReflectGeo,
      strapGeo,
      collarGeo,
      radioGeo,
      neckGeo,
      headGeo,
      hairGeo,
      hardHatGeo,
      hatRidgeGeo,
      visorGeo,
      scleraGeo,
      irisGeo,
      pupilGeo,
      catchGeo,
      browGeo,
      noseGeo,
      cheekGeo,
      smileGeo,
      teethGeo,
      earCupGeo,
      upperArmGeo,
      cuffReflectGeo,
      forearmGeo,
      handGeo,
      wandHandleGeo,
      wandTipGeo,
    ]);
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

    // 2. Sculpted Aerodynamic Fuselage Silhouette (ExtrudeGeometry side profile -> centered X!)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-1.28, 0.56); // Rear cabin underside
    hullShape.lineTo(1.22, 0.52); // Front cabin floor
    hullShape.quadraticCurveTo(1.88, 0.58, 1.94, 0.82); // Rounded radar nose cone
    hullShape.quadraticCurveTo(1.85, 1.18, 1.05, 1.44); // Swept windshield rake
    hullShape.lineTo(-0.98, 1.44); // Upper deck roofline
    hullShape.quadraticCurveTo(-1.42, 1.34, -1.52, 0.92); // Rear clamshell doors
    hullShape.quadraticCurveTo(-1.48, 0.64, -1.28, 0.56);

    const fuselageGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 1.08,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.14,
      bevelThickness: 0.14,
    });
    // ExtrudeGeometry builds shape in XY and extrudes along Z -> rotateY(-PI/2) puts shape X -> +Z (Nose!), depth -> X!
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

    // Diagonal High-Vis Orange & Cyan Offshore Livery Stripes along Cabin Flanks
    const sideBandGeo = new THREE.BoxGeometry(1.38, 0.18, 1.92);
    const sideBandOrange = new THREE.Mesh(sideBandGeo, coastOrangeMat);
    sideBandOrange.position.set(0, 0.74, -0.05);

    const sideBandCyanGeo = new THREE.BoxGeometry(1.39, 0.065, 1.75);
    const sideBandCyan = new THREE.Mesh(sideBandCyanGeo, stripeCyanMat);
    sideBandCyan.position.set(0, 0.86, -0.04);

    // Wraparound Dark Sapphire Glass Cockpit Canopy + Side Cabin Windows + Pilot Helmet Silhouette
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

    const pilotHelmetGeo = new THREE.SphereGeometry(0.15, 10, 8);
    const pilotHelmet = new THREE.Mesh(pilotHelmetGeo, arcticWhiteMat);
    pilotHelmet.position.set(0.22, 1.12, 0.92);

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
      pilotHelmet,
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

    // Horizontal stabilizer wing + endplates
    const hStabGeo = new THREE.BoxGeometry(1.18, 0.055, 0.28);
    const hStab = new THREE.Mesh(hStabGeo, coastOrangeMat);
    hStab.position.set(0, 1.14, -2.68);
    const endPlateGeo = new THREE.BoxGeometry(0.045, 0.32, 0.32);
    for (const ex of [-0.59, 0.59]) {
      const ep = new THREE.Mesh(endPlateGeo, arcticWhiteMat);
      ep.position.set(ex, 1.14, -2.68);
      this.helicopterRoot.add(ep);
    }

    // Swept vertical tail fin + Fenestron circular shrouded duct
    const finGeo = new THREE.BoxGeometry(0.13, 0.86, 0.52);
    const fin = new THREE.Mesh(finGeo, coastOrangeMat);
    fin.position.set(0, 1.68, -3.52);
    fin.rotation.x = -0.34;
    fin.castShadow = true;

    const fenestronShroudGeo = new THREE.TorusGeometry(0.32, 0.075, 10, 24);
    fenestronShroudGeo.rotateY(Math.PI / 2);
    const fenestronShroud = new THREE.Mesh(fenestronShroudGeo, arcticWhiteMat);
    fenestronShroud.position.set(0, 1.24, -3.48);

    // Spinning 4-blade Fenestron Tail Rotor inside shroud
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

    // Scale nicely to harmonize with the 2.55-radius helideck & 2.0u engineer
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
      pilotHelmetGeo,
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
      // Tilt slightly so ribbon catches camera cleanly from oblique elevation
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

    // Pick the 6 turbines closest to the HVDC Substation so luminous power pulses stream cleanly across view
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

    // 2. Update Sculpted Offshore Grid Operations Engineer pose, breathing, blinking & open-V marshaling arms
    this.engineerRoot.rotation.y = snapshot.engineerBodyYawRad;
    this.engineerTorso.position.y = 0.88 + snapshot.engineerBreathOffset;
    this.engineerHead.rotation.set(snapshot.engineerHeadPitchRad, snapshot.engineerHeadYawRad, 0, 'YXZ');
    this.engineerEyesGroup.scale.y = snapshot.engineerBlinkScaleY;

    // Abduct outward first around Z ('ZYX') so arms spread cleanly in an open V — NEVER blocking face!
    this.engineerLeftArm.rotation.set(snapshot.engineerLeftArmPitch, 0, snapshot.engineerLeftArmRoll, 'ZYX');
    this.engineerRightArm.rotation.set(snapshot.engineerRightArmPitch, 0, snapshot.engineerRightArmRoll, 'ZYX');
    this.engineerLeftForearm.rotation.set(-0.18, 0, snapshot.engineerLeftForearmBend, 'ZYX');
    this.engineerRightForearm.rotation.set(-0.18, 0, snapshot.engineerRightForearmBend, 'ZYX');

    if (snapshot.engineerWandMode === 'dispatch') {
      this.wandMat.color.set('#34d399');
      this.wandMat.emissive.set('#10b981');
    } else if (snapshot.engineerWandMode === 'alert') {
      this.wandMat.color.set('#fbbf24');
      this.wandMat.emissive.set('#f59e0b');
    } else {
      this.wandMat.color.set('#fb923c');
      this.wandMat.emissive.set('#ff6b00');
    }
    this.wandMat.emissiveIntensity = 0.6 + snapshot.engineerWandGlow * 2.1;

    // 3. Update Glowing Helipad Perimeter Ring & Strobe Color Mode
    this.applyHelipadColorMode(snapshot.helipadRingColorMode, simTime);

    // 4. Update Luminous Cyan-Emerald HVDC Power Pulses gliding along collector cables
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

    // 5. Update Amber Gale-Warning Wind Streaks (Phase 3)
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

    // 6. Update Emerald Net-Zero Balanced Grid Halo (Phase 4)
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
