import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EURO_CORRIDOR_BANKS } from '../engine/sepaEngine';
import type { EuroCorridorPavilion } from '../engine/types';
import type {
  ClearingChoreographySnapshot,
  ConsoleDisplayMode,
} from '../engines/clearingActivityDirector';
import { DisposableRegistry } from './proceduralPbrFoundry';
import type { StageScratchPool } from './studioStageRuntime';

const VAULT_CENTER = new THREE.Vector3(0, 0, -9.6);
const PRISM_DAIS_POS = new THREE.Vector3(-2.15, 0, 4.05);
const NETTING_PRESS_POS = new THREE.Vector3(0, 0, -1.65);
const SHIELD_GATE_POS = new THREE.Vector3(2.48, 0, 2.52);
const AML_CAGE_ANCHOR = new THREE.Vector3(8.95, 1.65, 0.6);

// Elevated Eurosystem Clearing Rail Loop geometry parameters (clean 0.54m+ clearance from pavilions & plinths)
const RAIL_HALF_W = 4.05;
const RAIL_HALF_D = 6.45;
const RAIL_CORNER_R = 1.65;
const RAIL_ELEVATION_Y = 1.05;

function getPavilionCoords(pav: EuroCorridorPavilion): [number, number, number] {
  const x = pav.wing === 'NORTH' ? -5.65 : 5.65;
  const z = -4.6 + pav.slotIndex * 2.8;
  return [x, 0, z];
}

/**
 * Samples a closed, C1-smooth rounded-rectangle Eurosystem clearing rail track at normalized u in [0, 1).
 * Zero allocations: writes directly into outPos and outTangent.
 */
function sampleClearingRailLoop(
  rawU: number,
  radialOffset: number,
  y: number,
  outPos: THREE.Vector3,
  outTangent?: THREE.Vector3,
): void {
  const sx = RAIL_HALF_W - RAIL_CORNER_R;
  const sz = RAIL_HALF_D - RAIL_CORNER_R;
  const r = RAIL_CORNER_R + radialOffset;
  const hw = RAIL_HALF_W + radialOffset;
  const hd = RAIL_HALF_D + radialOffset;

  const segBack = sx * 2;
  const segSide = sz * 2;
  const segArc = (Math.PI * 0.5) * r;
  const perimeter = segBack * 2 + segSide * 2 + segArc * 4;

  const u = ((rawU % 1) + 1) % 1;
  let d = u * perimeter;

  let x = 0;
  let z = 0;
  let tx = 1;
  let tz = 0;

  if (d < segBack) {
    // 0. Back straight (z = -hd, x: -sx -> +sx)
    x = -sx + d;
    z = -hd;
    tx = 1;
    tz = 0;
  } else if ((d -= segBack) < segArc) {
    // 1. Back-Right arc around (+sx, -sz), angle -PI/2 -> 0
    const a = -Math.PI * 0.5 + d / r;
    x = sx + Math.cos(a) * r;
    z = -sz + Math.sin(a) * r;
    tx = -Math.sin(a);
    tz = Math.cos(a);
  } else if ((d -= segArc) < segSide) {
    // 2. Right straight (x = +hw, z: -sz -> +sz)
    x = hw;
    z = -sz + d;
    tx = 0;
    tz = 1;
  } else if ((d -= segSide) < segArc) {
    // 3. Front-Right arc around (+sx, +sz), angle 0 -> +PI/2
    const a = d / r;
    x = sx + Math.cos(a) * r;
    z = sz + Math.sin(a) * r;
    tx = -Math.sin(a);
    tz = Math.cos(a);
  } else if ((d -= segArc) < segBack) {
    // 4. Front straight (z = +hd, x: +sx -> -sx)
    x = sx - d;
    z = hd;
    tx = -1;
    tz = 0;
  } else if ((d -= segBack) < segArc) {
    // 5. Front-Left arc around (-sx, +sz), angle +PI/2 -> PI
    const a = Math.PI * 0.5 + d / r;
    x = -sx + Math.cos(a) * r;
    z = sz + Math.sin(a) * r;
    tx = -Math.sin(a);
    tz = Math.cos(a);
  } else if ((d -= segArc) < segSide) {
    // 6. Left straight (x = -hw, z: +sz -> -sz)
    x = -hw;
    z = sz - d;
    tx = 0;
    tz = -1;
  } else {
    // 7. Back-Left arc around (-sx, -sz), angle PI -> 3*PI/2
    d -= segSide;
    const a = Math.PI + d / r;
    x = -sx + Math.cos(a) * r;
    z = -sz + Math.sin(a) * r;
    tx = -Math.sin(a);
    tz = Math.cos(a);
  }

  outPos.set(x, y, z);
  if (outTangent) {
    outTangent.set(tx, 0, tz).normalize();
  }
}

/**
 * Builds a precision 12-tooth brass reduction gear BufferGeometry with beveled faces and central bore.
 */
function buildToothedGearGeometry(
  outerRadius: number,
  rootRadius: number,
  boreRadius: number,
  teeth: number,
  thickness: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.62;
    const a4 = a0 + step * 0.78;

    const p0x = Math.cos(a0) * rootRadius;
    const p0y = Math.sin(a0) * rootRadius;
    if (i === 0) {
      shape.moveTo(p0x, p0y);
    } else {
      shape.lineTo(p0x, p0y);
    }
    shape.lineTo(Math.cos(a1) * rootRadius, Math.sin(a1) * rootRadius);
    shape.lineTo(Math.cos(a2) * outerRadius, Math.sin(a2) * outerRadius);
    shape.lineTo(Math.cos(a3) * outerRadius, Math.sin(a3) * outerRadius);
    shape.lineTo(Math.cos(a4) * rootRadius, Math.sin(a4) * rootRadius);
  }
  shape.closePath();

  const bore = new THREE.Path();
  bore.absarc(0, 0, boreRadius, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function buildConsoleScreenTexture(
  registry: DisposableRegistry,
  mode: ConsoleDisplayMode,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Deep ECB obsidian navy base
    ctx.fillStyle = '#081224';
    ctx.fillRect(0, 0, 512, 256);

    const palette: Record<
      ConsoleDisplayMode,
      { accent: string; soft: string; header: string; sub: string; metric: string; badge: string }
    > = {
      INGEST: {
        accent: '#38bdf8',
        soft: '#1e3a8a',
        header: 'TARGET2 / ISO 20022 · RAIL INGEST',
        sub: '4 PNEUMATIC SHUTTLES · MOD-97 VERIFIED',
        metric: 'SLA 1.18s | 10 EURO CORRIDORS',
        badge: 'RAIL ACTIVE',
      },
      NETTING: {
        accent: '#fbbf24',
        soft: '#78350f',
        header: 'NETTING PRESS · MULTILATERAL',
        sub: 'HYDRAULIC JAWS · ESCAPEMENT LOCKED',
        metric: 'RELIEF -76.3% | SUM Ni = 0.00 EUR',
        badge: 'NETTING -76%',
      },
      AML_HOLD: {
        accent: '#f87171',
        soft: '#7f1d1d',
        header: 'OPTICAL AML PRISM · RR04 INTERLOCK',
        sub: 'GIMBAL SCANNER · 4-HOP SHELL RING',
        metric: 'INTERLOCK ON | CLEAN BYPASS <1.4s',
        badge: 'QUARANTINE',
      },
      FINALITY: {
        accent: '#34d399',
        soft: '#064e3b',
        header: 'TARGET2 / TIPS · FINALITY SEAL',
        sub: 'pacs.002 ACSC IRREVOCABLE LOCK',
        metric: 'FINALITY 1.24s | 100% ATOMIC',
        badge: 'ACSC SEALED',
      },
    };

    const cfg = palette[mode];

    // Outer frame & subtle technical grid
    ctx.strokeStyle = cfg.accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 500, 244);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    for (let x = 48; x < 500; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 56);
      ctx.lineTo(x, 244);
      ctx.stroke();
    }
    for (let y = 80; y < 244; y += 36) {
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(498, y);
      ctx.stroke();
    }

    // Header band
    ctx.fillStyle = cfg.soft;
    ctx.fillRect(10, 10, 492, 46);
    ctx.fillStyle = cfg.accent;
    ctx.fillRect(10, 10, 10, 46);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 18px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(cfg.header, 28, 34);

    // Status pill top right
    ctx.fillStyle = cfg.accent;
    ctx.fillRect(368, 18, 124, 30);
    ctx.fillStyle = '#071120';
    ctx.font = '800 13px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(cfg.badge, 430, 34);

    // Subtitle
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 14px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(cfg.sub, 24, 78);

    // Domain telemetry visualization bars
    const bars =
      mode === 'NETTING'
        ? [0.92, 0.44, 0.24, 0.86, 0.36, 0.22, 0.78, 0.28]
        : mode === 'AML_HOLD'
          ? [0.42, 0.88, 0.96, 0.35, 0.92, 0.48, 0.38, 0.74]
          : mode === 'FINALITY'
            ? [0.85, 0.92, 0.95, 0.90, 0.96, 0.94, 0.98, 0.95]
            : [0.58, 0.76, 0.64, 0.84, 0.72, 0.90, 0.68, 0.82];

    for (let i = 0; i < bars.length; i++) {
      const bx = 26 + i * 38;
      const bh = Math.round(bars[i] * 92);
      const by = 196 - bh;
      ctx.fillStyle = i % 2 === 0 ? cfg.accent : '#60a5fa';
      if (mode === 'AML_HOLD' && (i === 1 || i === 2 || i === 4)) {
        ctx.fillStyle = '#ef4444';
      } else if (mode === 'NETTING' && i % 2 === 1) {
        ctx.fillStyle = '#38bdf8';
      }
      ctx.fillRect(bx, by, 24, bh);
    }

    // Right-hand optical reticle dial
    ctx.strokeStyle = cfg.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(416, 146, 44, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(416, 146, 26, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = cfg.accent;
    ctx.font = '800 16px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      mode === 'AML_HOLD' ? 'RR04' : mode === 'NETTING' ? '-76%' : mode === 'FINALITY' ? 'ACSC' : 'ISO',
      416,
      147,
    );

    // Bottom metric footer
    ctx.textAlign = 'left';
    ctx.fillStyle = cfg.accent;
    ctx.font = '700 15px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(cfg.metric, 24, 226);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return registry.track(tex);
}

function buildPlaqueTexture(
  registry: DisposableRegistry,
  title: string,
  subtitle: string,
  borderHex: string,
  accentHex: string,
  width = 512,
  height = 112,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c162b';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, width - 8, height - 8);
    ctx.fillStyle = accentHex;
    ctx.fillRect(14, 16, 12, height - 32);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${Math.round(height * 0.27)}px "JetBrains Mono", Consolas, monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 38, Math.round(height * 0.37));
    ctx.fillStyle = borderHex;
    ctx.font = `600 ${Math.round(height * 0.18)}px "Inter", "Segoe UI", sans-serif`;
    ctx.fillText(subtitle, 38, Math.round(height * 0.72));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return registry.track(tex);
}

interface OverheadShuttleTrack {
  readonly archCurve: THREE.QuadraticBezierCurve3;
  readonly netCurve: THREE.QuadraticBezierCurve3;
  readonly mesh: THREE.Group;
  readonly coreMat: THREE.MeshStandardMaterial;
  phaseOffset: number;
  baseRate: number;
}

interface RailShuttleUnit {
  readonly mesh: THREE.Group;
  readonly chevronMat: THREE.MeshStandardMaterial;
  phaseOffset: number;
  baseRate: number;
}

interface GearSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly dir: 1 | -1;
  readonly ratio: number;
}

const NETTING_GEAR_SPECS: readonly GearSpec[] = [
  // Front meshed reduction gear pairs (left & right gantry drive)
  { x: -0.96, y: 2.52, z: 0.84, scale: 1.0, dir: 1, ratio: 1.0 },
  { x: -0.44, y: 2.52, z: 0.84, scale: 0.66, dir: -1, ratio: 1.5 },
  { x: 0.96, y: 2.52, z: 0.84, scale: 1.0, dir: -1, ratio: 1.0 },
  { x: 0.44, y: 2.52, z: 0.84, scale: 0.66, dir: 1, ratio: 1.5 },
  // Rear meshed reduction gear pairs
  { x: -0.96, y: 2.52, z: -0.84, scale: 1.0, dir: -1, ratio: 1.0 },
  { x: -0.44, y: 2.52, z: -0.84, scale: 0.66, dir: 1, ratio: 1.5 },
  { x: 0.96, y: 2.52, z: -0.84, scale: 1.0, dir: 1, ratio: 1.0 },
  { x: 0.44, y: 2.52, z: -0.84, scale: 0.66, dir: -1, ratio: 1.5 },
] as const;

export class LivingClearingActors {
  public readonly root = new THREE.Group();

  // Interactive raycast proxy targets (invisible bounding volumes, 0 extra draw calls)
  public readonly prismHitProxy: THREE.Mesh;
  public readonly nettingPressHitProxy: THREE.Mesh;

  // 1. Primary Foreground Hero: Rotating Optical AML Graph-Scanner Prism & ISO 20022 Compliance Pedestal
  private readonly prismPedestalRoot = new THREE.Group();
  private readonly prismOuterVernierGroup = new THREE.Group();
  private readonly prismGimbalOuterGroup = new THREE.Group();
  private readonly prismGimbalInnerGroup = new THREE.Group();
  private readonly prismCrystalGroup = new THREE.Group();
  private readonly prismLaserFanGroup = new THREE.Group();
  private readonly prismSapphireMat: THREE.MeshStandardMaterial;
  private readonly prismCoreMat: THREE.MeshStandardMaterial;
  private readonly prismLaserSheetMat: THREE.MeshBasicMaterial;
  private readonly prismLaserBeamMat: THREE.MeshBasicMaterial;
  private readonly prismInterlockBeamMat: THREE.MeshBasicMaterial;
  private readonly prismInterlockBeamMesh: THREE.Mesh;

  // Dais perimeter telemetry ring & TARGET2 compliance console
  private readonly daisRingMat: THREE.MeshStandardMaterial;
  private readonly consoleScreenMat: THREE.MeshStandardMaterial;
  private readonly consoleHoloMat: THREE.MeshBasicMaterial;
  private readonly consoleTextures: Readonly<Record<ConsoleDisplayMode, THREE.CanvasTexture>>;
  private activeConsoleMode: ConsoleDisplayMode = 'INGEST';

  // 2. Dynamic Mobile Actors: Elevated Eurosystem Clearing Rail Track + 4 Brass & Porcelain Rail-Shuttles
  private readonly railShuttles: RailShuttleUnit[] = [];
  private readonly railInductionMat: THREE.MeshStandardMaterial;
  private readonly overheadShuttles: OverheadShuttleTrack[] = [];

  // 3. Interactive Settlement Hero: Mechanical Bilateral-to-Multilateral Netting Press & Liquidity Balance Escapement
  private readonly nettingPressRoot = new THREE.Group();
  private readonly pressPlatenGroup = new THREE.Group();
  private readonly pressLeftJawGroup = new THREE.Group();
  private readonly pressRightJawGroup = new THREE.Group();
  private readonly pressGearsInstanced: THREE.InstancedMesh;
  private readonly pressEscapementBeamGroup = new THREE.Group();
  private readonly pressEscapementLeftPan = new THREE.Group();
  private readonly pressEscapementRightPan = new THREE.Group();
  private readonly pressRingGroup = new THREE.Group();
  private readonly pressRingMats: THREE.MeshStandardMaterial[] = [];
  private readonly pressScaleBarMat: THREE.MeshStandardMaterial;

  // 4. Sanctions / AML Optical Compliance Shield Gate + Rotating Rings + Laser Scanner
  private readonly shieldGateRoot = new THREE.Group();
  private readonly amlOuterRingGroup = new THREE.Group();
  private readonly amlInnerRingGroup = new THREE.Group();
  private readonly amlOuterRingMat: THREE.MeshStandardMaterial;
  private readonly amlInnerRingMat: THREE.MeshStandardMaterial;
  private readonly amlScannerGroup = new THREE.Group();
  private readonly amlScannerSheetMat: THREE.MeshBasicMaterial;
  private readonly amlScannerBeamMat: THREE.MeshBasicMaterial;
  private readonly flaggedCapsuleGroup = new THREE.Group();
  private readonly flaggedCoreMat: THREE.MeshStandardMaterial;
  private readonly quarantineTetherMat: THREE.MeshBasicMaterial;
  private readonly quarantineTetherMesh: THREE.Mesh;
  private readonly flaggedApproachCurve: THREE.QuadraticBezierCurve3;

  // 5. Emerald Instant Finality Seal Crown atop ECB TIPS Vault
  private readonly finalityCrownRoot = new THREE.Group();
  private readonly finalitySpinGroup = new THREE.Group();
  private readonly finalitySealMat: THREE.MeshStandardMaterial;
  private readonly finalityChevronMat: THREE.MeshStandardMaterial;
  private readonly finalityPulseRing: THREE.Mesh;
  private readonly finalityPulseMat: THREE.MeshBasicMaterial;
  private readonly vaultEmeraldInnerMat: THREE.MeshStandardMaterial;

  // Pre-allocated scratch helpers (ZERO per-frame allocations)
  private readonly tmpPosA = new THREE.Vector3();
  private readonly tmpPosB = new THREE.Vector3();
  private readonly tmpPosC = new THREE.Vector3();
  private readonly tmpPosD = new THREE.Vector3();
  private readonly tmpLookTarget = new THREE.Vector3();
  private readonly tmpColorA = new THREE.Color();
  private readonly tmpColorB = new THREE.Color();
  private readonly gearDummy = new THREE.Object3D();

  private readonly colCobalt = new THREE.Color('#0284c7');
  private readonly colRoyalSapphire = new THREE.Color('#1d4ed8');
  private readonly colGold = new THREE.Color('#d99b26');
  private readonly colEmerald = new THREE.Color('#059669');
  private readonly colCrimson = new THREE.Color('#ef4444');
  private readonly colAmber = new THREE.Color('#f59e0b');
  private readonly colSlateStandby = new THREE.Color('#38bdf8');

  public constructor(registry: DisposableRegistry) {
    this.root.name = 'LivingClearingWorld';
    this.root.userData.isHeroSubject = true;

    // Pre-generate crisp console screen textures for all 4 choreography phases (0 per-frame redraw)
    this.consoleTextures = {
      INGEST: buildConsoleScreenTexture(registry, 'INGEST'),
      NETTING: buildConsoleScreenTexture(registry, 'NETTING'),
      AML_HOLD: buildConsoleScreenTexture(registry, 'AML_HOLD'),
      FINALITY: buildConsoleScreenTexture(registry, 'FINALITY'),
    };

    // Shared Frankfurt Eurosystem museum-grade architectural PBR materials
    const travertineMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#ebe4d6',
        roughness: 0.48,
        metalness: 0.06,
      }),
    );
    const warmMarbleTrimMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#ded5c3',
        roughness: 0.42,
        metalness: 0.08,
      }),
    );
    const porcelainMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#faf7f0',
        emissive: '#f5efe2',
        emissiveIntensity: 0.08,
        roughness: 0.18,
        metalness: 0.08,
      }),
    );
    const champagneBrassMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#d8a444',
        roughness: 0.22,
        metalness: 0.90,
      }),
    );
    const brushedSteelMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#cfd8e3',
        roughness: 0.24,
        metalness: 0.86,
      }),
    );
    const obsidianSteelMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#162238',
        roughness: 0.30,
        metalness: 0.78,
      }),
    );
    const proxyMat = registry.track(new THREE.MeshBasicMaterial({ visible: false }));

    // -------------------------------------------------------------------------
    // 1. PRIMARY FOREGROUND HERO: ROTATING OPTICAL AML GRAPH-SCANNER PRISM
    //    & ISO 20022 COMPLIANCE PEDESTAL + TARGET2 CONSOLE
    // -------------------------------------------------------------------------
    this.prismPedestalRoot.position.copy(PRISM_DAIS_POS);
    this.prismPedestalRoot.rotation.y = 0.34;
    this.prismPedestalRoot.userData.isHeroSubject = true;
    this.root.add(this.prismPedestalRoot);

    const daisLower = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(1.12, 1.18, 0.12, 8)),
      travertineMat,
    );
    daisLower.position.y = 0.06;
    daisLower.receiveShadow = true;
    daisLower.castShadow = true;
    this.prismPedestalRoot.add(daisLower);

    const daisUpper = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(1.02, 1.07, 0.08, 8)),
      brushedSteelMat,
    );
    daisUpper.position.y = 0.16;
    daisUpper.receiveShadow = true;
    this.prismPedestalRoot.add(daisUpper);

    this.daisRingMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 0.88,
        roughness: 0.22,
        metalness: 0.35,
      }),
    );
    const daisRing = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(1.05, 0.024, 8, 36)),
      this.daisRingMat,
    );
    daisRing.rotation.x = Math.PI / 2;
    daisRing.position.y = 0.20;
    this.prismPedestalRoot.add(daisRing);

    // Stepped Travertine Marble & Champagne-Gold Optical Prism Instrument Plinth
    const prismPlinthGroup = new THREE.Group();
    prismPlinthGroup.position.set(-0.38, 0.20, -0.06);
    prismPlinthGroup.userData.isHeroSubject = true;
    this.prismPedestalRoot.add(prismPlinthGroup);

    const plinthFoot = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.46, 0.52, 0.20, 8)),
      travertineMat,
    );
    plinthFoot.position.y = 0.10;
    plinthFoot.castShadow = true;
    plinthFoot.receiveShadow = true;
    prismPlinthGroup.add(plinthFoot);

    const plinthGoldCollarLow = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.42, 0.45, 0.07, 8)),
      champagneBrassMat,
    );
    plinthGoldCollarLow.position.y = 0.235;
    prismPlinthGroup.add(plinthGoldCollarLow);

    const plinthColumn = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.32, 0.36, 0.72, 8)),
      travertineMat,
    );
    plinthColumn.position.y = 0.63;
    plinthColumn.castShadow = true;
    plinthColumn.receiveShadow = true;
    prismPlinthGroup.add(plinthColumn);

    // 4 recessed obsidian & brass vertical architectural flutes on pedestal shaft
    const fluteGeo = registry.track(new THREE.BoxGeometry(0.065, 0.64, 0.04));
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const flute = new THREE.Mesh(fluteGeo, obsidianSteelMat);
      flute.position.set(Math.cos(ang) * 0.32, 0.63, Math.sin(ang) * 0.32);
      flute.rotation.y = -ang + Math.PI / 2;
      prismPlinthGroup.add(flute);
    }

    const plinthDeck = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.44, 0.36, 0.14, 8)),
      warmMarbleTrimMat,
    );
    plinthDeck.position.y = 1.06;
    plinthDeck.castShadow = true;
    prismPlinthGroup.add(plinthDeck);

    const plinthBrassCrown = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.42, 0.028, 10, 32)),
      champagneBrassMat,
    );
    plinthBrassCrown.rotation.x = Math.PI / 2;
    plinthBrassCrown.position.y = 1.13;
    prismPlinthGroup.add(plinthBrassCrown);

    // Engraved Pedestal Front Plaque (ISO 20022 OPTICAL AML PRISM)
    const prismPlaqueTex = buildPlaqueTexture(
      registry,
      'OPTICAL AML PRISM',
      'ISO 20022 GRAPH SCANNER',
      '#d8a444',
      '#38bdf8',
      384,
      96,
    );
    const prismPlaqueMesh = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(0.46, 0.13)),
      registry.track(new THREE.MeshBasicMaterial({ map: prismPlaqueTex })),
    );
    prismPlaqueMesh.position.set(0, 0.64, 0.355);
    prismPlinthGroup.add(prismPlaqueMesh);

    // Dual-Axis Brushed-Brass Gimbal Yoke Cradle rising from plinth deck
    const yokeBase = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.18, 0.24, 0.14, 16)),
      obsidianSteelMat,
    );
    yokeBase.position.y = 1.20;
    prismPlinthGroup.add(yokeBase);

    const yokeCrossbar = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(1.08, 0.08, 0.12)),
      champagneBrassMat,
    );
    yokeCrossbar.position.y = 1.30;
    yokeCrossbar.castShadow = true;
    prismPlinthGroup.add(yokeCrossbar);

    const yokeArmGeo = registry.track(new THREE.BoxGeometry(0.085, 0.72, 0.11));
    const trunnionGeo = registry.track(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 16));
    trunnionGeo.rotateZ(Math.PI / 2);
    for (const side of [-1, 1] as const) {
      const arm = new THREE.Mesh(yokeArmGeo, champagneBrassMat);
      arm.position.set(side * 0.52, 1.64, 0);
      arm.castShadow = true;
      prismPlinthGroup.add(arm);

      const hub = new THREE.Mesh(trunnionGeo, obsidianSteelMat);
      hub.position.set(side * 0.52, 1.98, 0);
      prismPlinthGroup.add(hub);
    }

    // Counter-Rotating Outer Horizontal Azimuth Vernier Ring + 16 Brass Graduation Index Pins (InstancedMesh)
    this.prismOuterVernierGroup.position.set(0, 1.34, 0);
    prismPlinthGroup.add(this.prismOuterVernierGroup);

    const outerVernierTorus = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.56, 0.024, 10, 40)),
      champagneBrassMat,
    );
    outerVernierTorus.rotation.x = Math.PI / 2;
    this.prismOuterVernierGroup.add(outerVernierTorus);

    const vernierPinGeo = registry.track(new THREE.BoxGeometry(0.022, 0.055, 0.062));
    const vernierPinsInstanced = new THREE.InstancedMesh(vernierPinGeo, champagneBrassMat, 16);
    const pinDummy = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      pinDummy.position.set(Math.cos(ang) * 0.56, 0.025, Math.sin(ang) * 0.56);
      pinDummy.rotation.set(0, -ang, 0);
      pinDummy.scale.setScalar(i % 4 === 0 ? 1.25 : 0.85);
      pinDummy.updateMatrix();
      vernierPinsInstanced.setMatrixAt(i, pinDummy.matrix);
    }
    vernierPinsInstanced.instanceMatrix.needsUpdate = true;
    this.prismOuterVernierGroup.add(vernierPinsInstanced);

    // Outer Pitched Gimbal Ring (suspended at y = 1.98 between trunnions)
    this.prismGimbalOuterGroup.position.set(0, 1.98, 0);
    prismPlinthGroup.add(this.prismGimbalOuterGroup);

    const gimbalOuterRing = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.47, 0.032, 12, 42)),
      champagneBrassMat,
    );
    this.prismGimbalOuterGroup.add(gimbalOuterRing);

    // Inner Counter-Rotating Calibration Gimbal Ring with 8 luminous reticle notches
    this.prismGimbalInnerGroup.rotation.y = Math.PI * 0.25;
    this.prismGimbalOuterGroup.add(this.prismGimbalInnerGroup);

    const gimbalInnerRing = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.38, 0.022, 10, 36)),
      brushedSteelMat,
    );
    gimbalInnerRing.rotation.x = Math.PI / 2;
    this.prismGimbalInnerGroup.add(gimbalInnerRing);

    const notchGeo = registry.track(new THREE.BoxGeometry(0.032, 0.032, 0.07));
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const notch = new THREE.Mesh(notchGeo, this.daisRingMat);
      notch.position.set(Math.cos(ang) * 0.38, 0, Math.sin(ang) * 0.38);
      notch.rotation.y = -ang;
      this.prismGimbalInnerGroup.add(notch);
    }

    // Precision Faceted Sapphire-and-Gold Optical Prism Turret (nested at center of gimbal)
    this.prismGimbalOuterGroup.add(this.prismCrystalGroup);

    this.prismSapphireMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        emissive: '#1d4ed8',
        emissiveIntensity: 0.42,
        roughness: 0.12,
        metalness: 0.38,
        flatShading: true,
        transparent: true,
        opacity: 0.88,
      }),
    );
    const outerSapphireCrystal = new THREE.Mesh(
      registry.track(new THREE.OctahedronGeometry(0.28, 0)),
      this.prismSapphireMat,
    );
    outerSapphireCrystal.scale.set(0.84, 1.44, 0.84);
    outerSapphireCrystal.castShadow = true;
    this.prismCrystalGroup.add(outerSapphireCrystal);

    // Hexagonal equatorial sapphire optical band for jeweler-grade faceted silhouette
    const equatorPrism = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.245, 0.245, 0.22, 6)),
      this.prismSapphireMat,
    );
    this.prismCrystalGroup.add(equatorPrism);

    // Luminous Inner Refractive Optical Core
    this.prismCoreMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#60a5fa',
        emissive: '#38bdf8',
        emissiveIntensity: 1.45,
        roughness: 0.10,
        metalness: 0.25,
        flatShading: true,
      }),
    );
    const innerPrismCore = new THREE.Mesh(
      registry.track(new THREE.OctahedronGeometry(0.145, 0)),
      this.prismCoreMat,
    );
    innerPrismCore.scale.set(0.86, 1.42, 0.86);
    this.prismCrystalGroup.add(innerPrismCore);

    // Champagne-gold filigree equatorial bezel + top/bottom condenser lens finials
    const prismEquatorBezel = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.265, 0.018, 8, 6)),
      champagneBrassMat,
    );
    prismEquatorBezel.rotation.x = Math.PI / 2;
    this.prismCrystalGroup.add(prismEquatorBezel);

    const condenserCapGeo = registry.track(new THREE.CylinderGeometry(0.055, 0.095, 0.09, 6));
    const topCondenser = new THREE.Mesh(condenserCapGeo, champagneBrassMat);
    topCondenser.position.y = 0.42;
    this.prismCrystalGroup.add(topCondenser);

    const botCondenser = new THREE.Mesh(condenserCapGeo, champagneBrassMat);
    botCondenser.position.y = -0.42;
    botCondenser.rotation.x = Math.PI;
    this.prismCrystalGroup.add(botCondenser);

    // Collimated Cobalt/Emerald Optical Laser-Sheet Scanning Fan (sweeping incoming pacs.008 rail-shuttles)
    this.prismLaserFanGroup.position.set(0, 1.98, 0);
    prismPlinthGroup.add(this.prismLaserFanGroup);

    this.prismLaserSheetMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const laserFanShape = new THREE.Shape();
    laserFanShape.moveTo(0, 0);
    laserFanShape.lineTo(2.95, 0.62);
    laserFanShape.lineTo(2.95, -0.62);
    laserFanShape.closePath();
    const laserFanGeo = registry.track(new THREE.ShapeGeometry(laserFanShape));

    const fanHorizontal = new THREE.Mesh(laserFanGeo, this.prismLaserSheetMat);
    fanHorizontal.rotation.x = Math.PI / 2;
    fanHorizontal.rotation.z = -0.35;
    this.prismLaserFanGroup.add(fanHorizontal);

    const fanVertical = new THREE.Mesh(laserFanGeo, this.prismLaserSheetMat);
    fanVertical.rotation.y = 0.35;
    this.prismLaserFanGroup.add(fanVertical);

    this.prismLaserBeamMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    const mainCollimatorBeam = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.016, 0.032, 3.05, 8)),
      this.prismLaserBeamMat,
    );
    mainCollimatorBeam.rotation.z = -Math.PI / 2;
    mainCollimatorBeam.position.set(1.52, 0, 0);
    mainCollimatorBeam.rotation.y = 0.35;
    this.prismLaserFanGroup.add(mainCollimatorBeam);

    // Collimated Amber/Crimson Anomaly Interlock Beam linking Optical AML Prism -> Shield Gate
    const prismWorldEmit = new THREE.Vector3(-2.53, 2.18, 4.12);
    const gateWorldRecv = new THREE.Vector3(SHIELD_GATE_POS.x, 1.68, SHIELD_GATE_POS.z);
    const interlockMid = prismWorldEmit.clone().lerp(gateWorldRecv, 0.5);
    interlockMid.y += 0.28;
    const interlockCurve = new THREE.QuadraticBezierCurve3(prismWorldEmit, interlockMid, gateWorldRecv);
    this.prismInterlockBeamMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );
    this.prismInterlockBeamMesh = new THREE.Mesh(
      registry.track(new THREE.TubeGeometry(interlockCurve, 24, 0.052, 8, false)),
      this.prismInterlockBeamMat,
    );
    this.prismInterlockBeamMesh.visible = false;
    this.root.add(this.prismInterlockBeamMesh);

    // Invisible raycast proxy covering the Prism Pedestal & TARGET2 Console
    this.prismHitProxy = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.35, 2.85, 2.25)),
      proxyMat,
    );
    this.prismHitProxy.position.set(PRISM_DAIS_POS.x, 1.42, PRISM_DAIS_POS.z);
    this.root.add(this.prismHitProxy);

    // -------------------------------------------------------------------------
    // ILLUMINATED TARGET2 / ISO 20022 OPTICAL TELEMETRY CONSOLE (companion desk)
    // -------------------------------------------------------------------------
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(0.50, 0.20, 0.28);
    consoleGroup.rotation.y = -0.34;
    consoleGroup.userData.isHeroSubject = true;
    this.prismPedestalRoot.add(consoleGroup);

    const consoleBase = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.92, 0.86, 0.44)),
      obsidianSteelMat,
    );
    consoleBase.position.y = 0.43;
    consoleBase.castShadow = true;
    consoleBase.receiveShadow = true;
    consoleGroup.add(consoleBase);

    const consoleMarbleFoot = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.98, 0.08, 0.50)),
      travertineMat,
    );
    consoleMarbleFoot.position.y = 0.04;
    consoleGroup.add(consoleMarbleFoot);

    // Brushed champagne-gold pedestal accent trim
    const trimStripe = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.98, 0.05, 0.48)),
      champagneBrassMat,
    );
    trimStripe.position.y = 0.87;
    consoleGroup.add(trimStripe);

    // Front console optical telemetry nameplate
    const consoleBrandTex = buildPlaqueTexture(
      registry,
      'ECB · TARGET2 DESK',
      'ISO 20022 OPTICAL TELEMETRY',
      '#d8a444',
      '#38bdf8',
      384,
      96,
    );
    const consoleBrandMesh = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(0.82, 0.21)),
      registry.track(new THREE.MeshBasicMaterial({ map: consoleBrandTex })),
    );
    consoleBrandMesh.position.set(0, 0.52, 0.226);
    consoleGroup.add(consoleBrandMesh);

    // Angled Touchscreen Bezel + Pre-rendered Procedural CanvasTexture Live Display
    const screenFrame = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(1.06, 0.60, 0.06)),
      brushedSteelMat,
    );
    screenFrame.position.set(0, 1.16, 0.02);
    screenFrame.rotation.x = -0.42;
    screenFrame.castShadow = true;
    consoleGroup.add(screenFrame);

    this.consoleScreenMat = registry.track(
      new THREE.MeshStandardMaterial({
        map: this.consoleTextures.INGEST,
        emissive: '#ffffff',
        emissiveMap: this.consoleTextures.INGEST,
        emissiveIntensity: 0.74,
        roughness: 0.22,
        metalness: 0.1,
      }),
    );
    const screenFace = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(0.98, 0.52)),
      this.consoleScreenMat,
    );
    screenFace.position.set(0, 1.176, 0.054);
    screenFace.rotation.x = -0.42;
    consoleGroup.add(screenFace);

    // Sleek holographic status fin on outer right edge of console
    this.consoleHoloMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.66,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const holoFin = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(0.30, 0.46)),
      this.consoleHoloMat,
    );
    holoFin.position.set(0.66, 1.36, -0.02);
    holoFin.rotation.y = -0.35;
    consoleGroup.add(holoFin);

    // -------------------------------------------------------------------------
    // 2. DYNAMIC MOBILE ACTORS: ELEVATED EUROSYSTEM CLEARING RAIL TRACKS
    //    + 4 HERO BRUSHED-BRASS & IVORY-PORCELAIN PNEUMATIC CLEARING SHUTTLES
    //    + 10 OVERHEAD INTERBANK pacs.008 TELEMETRY SHUTTLES
    // -------------------------------------------------------------------------
    const railGroup = new THREE.Group();
    railGroup.userData.isHeroSubject = true;
    this.root.add(railGroup);

    // Build continuous twin brushed-brass rails + luminous centerline induction guideway
    const sampleCount = 128;
    const innerPts: THREE.Vector3[] = [];
    const outerPts: THREE.Vector3[] = [];
    const centerPts: THREE.Vector3[] = [];
    const pSample = new THREE.Vector3();

    for (let i = 0; i < sampleCount; i++) {
      const u = i / sampleCount;
      sampleClearingRailLoop(u, -0.145, RAIL_ELEVATION_Y, pSample);
      innerPts.push(pSample.clone());
      sampleClearingRailLoop(u, 0.145, RAIL_ELEVATION_Y, pSample);
      outerPts.push(pSample.clone());
      sampleClearingRailLoop(u, 0, RAIL_ELEVATION_Y - 0.032, pSample);
      centerPts.push(pSample.clone());
    }

    const innerRailGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(innerPts, true),
      140,
      0.036,
      8,
      true,
    );
    const outerRailGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(outerPts, true),
      140,
      0.036,
      8,
      true,
    );

    // Radial docking spur rails connecting all 10 commercial bank vaults straight into the rail loop
    const spurParts: THREE.BufferGeometry[] = [innerRailGeo, outerRailGeo];
    for (const pav of EURO_CORRIDOR_BANKS) {
      const [px, , pz] = getPavilionCoords(pav);
      const railX = pav.wing === 'NORTH' ? -RAIL_HALF_W : RAIL_HALF_W;
      const bankEdgeX = pav.wing === 'NORTH' ? px + 0.96 : px - 0.96;
      const clampedZ = Math.max(-RAIL_HALF_D + RAIL_CORNER_R, Math.min(RAIL_HALF_D - RAIL_CORNER_R, pz));
      const spurLen = Math.abs(bankEdgeX - railX);
      const midX = (bankEdgeX + railX) * 0.5;
      for (const dz of [-0.11, 0.11]) {
        const bar = new THREE.BoxGeometry(spurLen, 0.045, 0.045);
        bar.translate(midX, RAIL_ELEVATION_Y - 0.01, clampedZ + dz);
        spurParts.push(bar);
      }
    }
    const mergedBrassRails = registry.track(mergeGeometries(spurParts, false));
    for (const sp of spurParts) sp.dispose();
    const brassRailsMesh = new THREE.Mesh(mergedBrassRails, champagneBrassMat);
    brassRailsMesh.castShadow = true;
    brassRailsMesh.receiveShadow = true;
    railGroup.add(brassRailsMesh);

    this.railInductionMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#38bdf8',
        emissiveIntensity: 0.85,
        roughness: 0.24,
        metalness: 0.55,
      }),
    );
    const centerInductionGeo = registry.track(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(centerPts, true), 140, 0.052, 6, true),
    );
    const centerInductionMesh = new THREE.Mesh(centerInductionGeo, this.railInductionMat);
    railGroup.add(centerInductionMesh);

    // 24 Travertine & Brushed-Brass Track Stanchion Pylons (1 InstancedMesh draw call)
    const stanchionFootGeo = new THREE.CylinderGeometry(0.11, 0.145, 0.18, 8);
    stanchionFootGeo.translate(0, 0.09, 0);
    const stanchionPostGeo = new THREE.CylinderGeometry(0.048, 0.058, RAIL_ELEVATION_Y - 0.16, 8);
    stanchionPostGeo.translate(0, 0.18 + (RAIL_ELEVATION_Y - 0.16) * 0.5, 0);
    const stanchionCrossGeo = new THREE.BoxGeometry(0.42, 0.06, 0.11);
    stanchionCrossGeo.translate(0, RAIL_ELEVATION_Y - 0.04, 0);
    const stanchionGeo = registry.track(
      mergeGeometries([stanchionFootGeo, stanchionPostGeo, stanchionCrossGeo], false),
    );
    stanchionFootGeo.dispose();
    stanchionPostGeo.dispose();
    stanchionCrossGeo.dispose();

    const stanchionCount = 24;
    const stanchionsInstanced = new THREE.InstancedMesh(stanchionGeo, travertineMat, stanchionCount);
    stanchionsInstanced.castShadow = true;
    stanchionsInstanced.receiveShadow = true;
    const stDummy = new THREE.Object3D();
    const stPos = new THREE.Vector3();
    const stTan = new THREE.Vector3();
    for (let i = 0; i < stanchionCount; i++) {
      sampleClearingRailLoop(i / stanchionCount, 0, 0, stPos, stTan);
      stDummy.position.copy(stPos);
      stDummy.rotation.set(0, Math.atan2(stTan.x, stTan.z), 0);
      stDummy.scale.setScalar(1);
      stDummy.updateMatrix();
      stanchionsInstanced.setMatrixAt(i, stDummy.matrix);
    }
    stanchionsInstanced.instanceMatrix.needsUpdate = true;
    railGroup.add(stanchionsInstanced);

    // 4 Bespoke Hero Brushed-Brass & Ivory-Porcelain Pneumatic Clearing Rail-Shuttles
    const railHullGeo = registry.track(new THREE.CapsuleGeometry(0.185, 0.68, 8, 16));
    railHullGeo.rotateX(Math.PI / 2);
    const railNoseGeo = registry.track(new THREE.ConeGeometry(0.178, 0.28, 14));
    railNoseGeo.rotateX(Math.PI / 2);
    const railTailGeo = registry.track(new THREE.ConeGeometry(0.165, 0.24, 14));
    railTailGeo.rotateX(-Math.PI / 2);
    const railBandGeo = registry.track(new THREE.TorusGeometry(0.194, 0.024, 8, 22));
    const railCanopyGeo = registry.track(new THREE.BoxGeometry(0.20, 0.075, 0.52));
    const railBogieGeo = registry.track(new THREE.BoxGeometry(0.32, 0.075, 0.66));
    const railChevronGeo = registry.track(new THREE.BoxGeometry(0.43, 0.064, 0.095));

    const railPhaseOffsets = [0.06, 0.31, 0.56, 0.81] as const;
    for (let i = 0; i < railPhaseOffsets.length; i++) {
      const shuttleGroup = new THREE.Group();
      shuttleGroup.userData.isHeroSubject = true;

      const hull = new THREE.Mesh(railHullGeo, porcelainMat);
      hull.scale.set(1.06, 0.86, 1.0);
      hull.castShadow = true;
      shuttleGroup.add(hull);

      const nose = new THREE.Mesh(railNoseGeo, champagneBrassMat);
      nose.position.z = 0.50;
      nose.scale.set(1.04, 0.84, 1.0);
      shuttleGroup.add(nose);

      const tail = new THREE.Mesh(railTailGeo, champagneBrassMat);
      tail.position.z = -0.48;
      tail.scale.set(1.04, 0.84, 1.0);
      shuttleGroup.add(tail);

      for (const bz of [-0.22, 0.22]) {
        const band = new THREE.Mesh(railBandGeo, champagneBrassMat);
        band.position.z = bz;
        band.scale.set(1.04, 0.86, 1.0);
        shuttleGroup.add(band);
      }

      const canopy = new THREE.Mesh(railCanopyGeo, obsidianSteelMat);
      canopy.position.set(0, 0.145, 0.02);
      shuttleGroup.add(canopy);

      const bogie = new THREE.Mesh(railBogieGeo, obsidianSteelMat);
      bogie.position.set(0, -0.155, 0);
      shuttleGroup.add(bogie);

      const chevronMat = registry.track(
        new THREE.MeshStandardMaterial({
          color: '#10b981',
          emissive: '#34d399',
          emissiveIntensity: 1.15,
          roughness: 0.16,
          metalness: 0.45,
        }),
      );
      for (const cz of [-0.15, 0.0, 0.15]) {
        const chev = new THREE.Mesh(railChevronGeo, chevronMat);
        chev.position.set(0, 0.018, cz);
        shuttleGroup.add(chev);
      }

      this.root.add(shuttleGroup);
      this.railShuttles.push({
        mesh: shuttleGroup,
        chevronMat,
        phaseOffset: railPhaseOffsets[i],
        baseRate: 0.062,
      });
    }

    // 10 Overhead Interbank pacs.008 Telemetry Capsules (harmonized porcelain & champagne-gold brass)
    const skyBodyGeo = registry.track(new THREE.CapsuleGeometry(0.135, 0.40, 6, 12));
    skyBodyGeo.rotateX(Math.PI / 2);
    const skyRingGeo = registry.track(new THREE.TorusGeometry(0.172, 0.026, 8, 18));
    const skyNoseGeo = registry.track(new THREE.ConeGeometry(0.12, 0.20, 10));
    skyNoseGeo.rotateX(Math.PI / 2);
    const skyTrailGeo = registry.track(new THREE.ConeGeometry(0.10, 0.36, 8));
    skyTrailGeo.rotateX(-Math.PI / 2);

    EURO_CORRIDOR_BANKS.forEach((pav, idx) => {
      const [px, , pz] = getPavilionCoords(pav);

      const archStart = new THREE.Vector3(px, 4.18, pz);
      const archEnd = new THREE.Vector3(
        (pav.wing === 'NORTH' ? -1.4 : 1.4) + (idx % 2) * 0.25,
        4.25,
        -8.45,
      );
      const archMid = archStart.clone().lerp(archEnd, 0.5);
      archMid.y += 2.05 + (idx % 3) * 0.35;
      archMid.x *= 0.55;
      const archCurve = new THREE.QuadraticBezierCurve3(archStart, archMid, archEnd);

      const netStart = new THREE.Vector3(px * 0.78, 0.72, pz);
      const netMid = new THREE.Vector3(0, 1.18, pz * 0.32 - 1.65);
      const netEnd = new THREE.Vector3(0, 1.15, -7.85);
      const netCurve = new THREE.QuadraticBezierCurve3(netStart, netMid, netEnd);

      const coreMat = registry.track(
        new THREE.MeshStandardMaterial({
          color: '#0284c7',
          emissive: '#0ea5e9',
          emissiveIntensity: 0.78,
          roughness: 0.18,
          metalness: 0.52,
        }),
      );

      const shuttleGroup = new THREE.Group();
      shuttleGroup.userData.isHeroSubject = true;

      const body = new THREE.Mesh(skyBodyGeo, porcelainMat);
      shuttleGroup.add(body);

      const ringFront = new THREE.Mesh(skyRingGeo, champagneBrassMat);
      ringFront.position.z = 0.12;
      shuttleGroup.add(ringFront);

      const ringBack = new THREE.Mesh(skyRingGeo, champagneBrassMat);
      ringBack.position.z = -0.12;
      shuttleGroup.add(ringBack);

      const nose = new THREE.Mesh(skyNoseGeo, champagneBrassMat);
      nose.position.z = 0.32;
      shuttleGroup.add(nose);

      const trail = new THREE.Mesh(skyTrailGeo, coreMat);
      trail.position.z = -0.36;
      shuttleGroup.add(trail);

      this.root.add(shuttleGroup);
      this.overheadShuttles.push({
        archCurve,
        netCurve,
        mesh: shuttleGroup,
        coreMat,
        phaseOffset: (idx * 0.137) % 1,
        baseRate: 0.22 + (idx % 3) * 0.045,
      });
    });

    // -------------------------------------------------------------------------
    // 3. INTERACTIVE SETTLEMENT HERO: MECHANICAL BILATERAL-TO-MULTILATERAL
    //    NETTING PRESS & LIQUIDITY BALANCE ESCAPEMENT
    // -------------------------------------------------------------------------
    this.nettingPressRoot.position.copy(NETTING_PRESS_POS);
    this.nettingPressRoot.userData.isHeroSubject = true;
    this.root.add(this.nettingPressRoot);

    // Split Travertine & Obsidian Settlement Plinth (central channel open for golden netting spine)
    const plinthSideGeo = registry.track(new THREE.BoxGeometry(0.92, 0.24, 2.08));
    for (const side of [-1, 1] as const) {
      const sidePad = new THREE.Mesh(plinthSideGeo, travertineMat);
      sidePad.position.set(side * 1.18, 0.12, 0);
      sidePad.castShadow = true;
      sidePad.receiveShadow = true;
      this.nettingPressRoot.add(sidePad);

      const goldCurb = new THREE.Mesh(
        registry.track(new THREE.BoxGeometry(0.96, 0.05, 2.12)),
        champagneBrassMat,
      );
      goldCurb.position.set(side * 1.18, 0.255, 0);
      this.nettingPressRoot.add(goldCurb);
    }

    // 4 Open-Sightline Gantry Bridge Piers (travertine + obsidian cores + brass capitals)
    const pressPierGeo = registry.track(new THREE.BoxGeometry(0.28, 2.74, 0.28));
    const pierCapGeo = registry.track(new THREE.BoxGeometry(0.36, 0.12, 0.36));
    const pierOffsets: readonly [number, number][] = [
      [-1.32, -0.78],
      [1.32, -0.78],
      [-1.32, 0.78],
      [1.32, 0.78],
    ];
    for (const [px, pz] of pierOffsets) {
      const pier = new THREE.Mesh(pressPierGeo, travertineMat);
      pier.position.set(px, 1.62, pz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      this.nettingPressRoot.add(pier);

      const cap = new THREE.Mesh(pierCapGeo, champagneBrassMat);
      cap.position.set(px, 2.94, pz);
      this.nettingPressRoot.add(cap);
    }

    // Horizontal polished steel lateral jaw guide rails spanning left & right piers
    const guideRodGeo = registry.track(new THREE.CylinderGeometry(0.032, 0.032, 2.68, 10));
    guideRodGeo.rotateZ(Math.PI / 2);
    for (const gz of [-0.46, 0.46]) {
      const rod = new THREE.Mesh(guideRodGeo, brushedSteelMat);
      rod.position.set(0, 1.24, gz);
      this.nettingPressRoot.add(rod);
    }

    // Overhead Champagne-Gold & Obsidian Netting Press Crown Bridge
    const crownBeam = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(3.16, 0.34, 1.88)),
      obsidianSteelMat,
    );
    crownBeam.position.set(0, 3.12, 0);
    crownBeam.castShadow = true;
    this.nettingPressRoot.add(crownBeam);

    const crownBrassBand = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(3.24, 0.075, 1.94)),
      champagneBrassMat,
    );
    crownBrassBand.position.set(0, 3.29, 0);
    this.nettingPressRoot.add(crownBrassBand);

    // Readable Front Architectural Signboard on Press Bridge
    const pressPlaqueTex = buildPlaqueTexture(
      registry,
      'MULTILATERAL NETTING PRESS',
      'BILATERAL -> NET COMPRESSION -76.3%',
      '#d8a444',
      '#10b981',
      512,
      104,
    );
    const pressPlaque = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(2.44, 0.44)),
      registry.track(new THREE.MeshBasicMaterial({ map: pressPlaqueTex })),
    );
    pressPlaque.position.set(0, 3.12, 0.955);
    this.nettingPressRoot.add(pressPlaque);

    // 8 Counter-Rotating Toothed Brass Reduction Gears (1 InstancedMesh draw call!)
    const gearGeo = registry.track(buildToothedGearGeometry(0.32, 0.25, 0.075, 12, 0.095));
    this.pressGearsInstanced = new THREE.InstancedMesh(
      gearGeo,
      champagneBrassMat,
      NETTING_GEAR_SPECS.length,
    );
    this.pressGearsInstanced.castShadow = true;
    this.nettingPressRoot.add(this.pressGearsInstanced);

    // Synchronized Upper Hydraulic Press Platen (descends physically during Netting compression)
    this.pressPlatenGroup.position.set(0, 2.38, 0);
    this.nettingPressRoot.add(this.pressPlatenGroup);

    const pistonGeo = registry.track(new THREE.CylinderGeometry(0.068, 0.068, 1.15, 12));
    for (const px of [-0.52, 0.52]) {
      const piston = new THREE.Mesh(pistonGeo, brushedSteelMat);
      piston.position.set(px, 0.56, 0);
      this.pressPlatenGroup.add(piston);
    }

    const platenPlate = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.86, 0.92, 0.16, 8)),
      champagneBrassMat,
    );
    platenPlate.castShadow = true;
    this.pressPlatenGroup.add(platenPlate);

    const platenCore = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.62, 0.66, 0.20, 8)),
      obsidianSteelMat,
    );
    platenCore.position.y = 0.06;
    this.pressPlatenGroup.add(platenCore);

    // Twin Opposing Lateral Bilateral-to-Multilateral Compressing Jaws (slide inward symmetrically)
    const jawHousingGeo = registry.track(new THREE.BoxGeometry(0.24, 0.72, 1.18));
    const jawCaliperGeo = registry.track(new THREE.BoxGeometry(0.14, 0.54, 0.96));
    const jawRibGeo = registry.track(new THREE.BoxGeometry(0.06, 0.62, 1.06));

    const buildPressJaw = (side: -1 | 1, jawGroup: THREE.Group): void => {
      jawGroup.position.set(side * 0.96, 1.24, 0);
      this.nettingPressRoot.add(jawGroup);

      const housing = new THREE.Mesh(jawHousingGeo, obsidianSteelMat);
      housing.castShadow = true;
      jawGroup.add(housing);

      const caliper = new THREE.Mesh(jawCaliperGeo, champagneBrassMat);
      caliper.position.x = -side * 0.15;
      jawGroup.add(caliper);

      const rib = new THREE.Mesh(jawRibGeo, brushedSteelMat);
      rib.position.x = side * 0.13;
      jawGroup.add(rib);
    };
    buildPressJaw(-1, this.pressLeftJawGroup);
    buildPressJaw(1, this.pressRightJawGroup);

    // 3 Concentric Luminous Emerald/Gold Netting-Compression Rings inside press chamber
    this.pressRingGroup.position.set(0, 1.24, 0);
    this.nettingPressRoot.add(this.pressRingGroup);
    const ringRadii = [0.74, 0.54, 0.34] as const;
    for (let i = 0; i < ringRadii.length; i++) {
      const rMat = registry.track(
        new THREE.MeshStandardMaterial({
          color: '#10b981',
          emissive: '#34d399',
          emissiveIntensity: 0.85,
          roughness: 0.18,
          metalness: 0.55,
        }),
      );
      const rMesh = new THREE.Mesh(
        registry.track(new THREE.TorusGeometry(ringRadii[i], 0.036 - i * 0.005, 10, 32)),
        rMat,
      );
      rMesh.rotation.x = Math.PI / 2;
      rMesh.position.y = (i - 1) * 0.18;
      this.pressRingGroup.add(rMesh);
      this.pressRingMats.push(rMat);
    }

    // Recessed floor luminous liquidity compression scale bar
    this.pressScaleBarMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#d99b26',
        emissive: '#fbbf24',
        emissiveIntensity: 0.9,
        roughness: 0.22,
        metalness: 0.4,
      }),
    );
    const scaleBar = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(1.42, 0.055, 0.18)),
      this.pressScaleBarMat,
    );
    scaleBar.position.set(0, 0.04, 1.02);
    this.nettingPressRoot.add(scaleBar);

    // Liquidity Balance Escapement mounted atop the Netting Press Crown (Sum Ni = 0.00 EUR)
    const fulcrumSpire = new THREE.Mesh(
      registry.track(new THREE.ConeGeometry(0.14, 0.62, 6)),
      champagneBrassMat,
    );
    fulcrumSpire.position.set(0, 3.60, 0);
    this.nettingPressRoot.add(fulcrumSpire);

    this.pressEscapementBeamGroup.position.set(0, 3.84, 0);
    this.nettingPressRoot.add(this.pressEscapementBeamGroup);

    const balanceBeam = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.14, 0.075, 0.095)),
      champagneBrassMat,
    );
    this.pressEscapementBeamGroup.add(balanceBeam);

    const zeroSumJewel = new THREE.Mesh(
      registry.track(new THREE.OctahedronGeometry(0.12, 0)),
      this.pressRingMats[2],
    );
    zeroSumJewel.position.set(0, 0.14, 0);
    this.pressEscapementBeamGroup.add(zeroSumJewel);

    const panRodGeo = registry.track(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8));
    const panBowlGeo = registry.track(new THREE.CylinderGeometry(0.22, 0.13, 0.09, 12));
    const panWeightGeo = registry.track(new THREE.OctahedronGeometry(0.095, 0));

    const buildEscapementPan = (side: -1 | 1, panGroup: THREE.Group): void => {
      panGroup.position.set(side * 0.98, -0.02, 0);
      this.pressEscapementBeamGroup.add(panGroup);

      const rod = new THREE.Mesh(panRodGeo, brushedSteelMat);
      rod.position.y = -0.17;
      panGroup.add(rod);

      const bowl = new THREE.Mesh(panBowlGeo, champagneBrassMat);
      bowl.position.y = -0.35;
      panGroup.add(bowl);

      const jewel = new THREE.Mesh(panWeightGeo, this.pressRingMats[0]);
      jewel.position.y = -0.26;
      panGroup.add(jewel);
    };
    buildEscapementPan(-1, this.pressEscapementLeftPan);
    buildEscapementPan(1, this.pressEscapementRightPan);

    // Invisible raycast proxy covering the Mechanical Netting Press
    this.nettingPressHitProxy = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(3.2, 4.1, 2.2)),
      proxyMat,
    );
    this.nettingPressHitProxy.position.set(NETTING_PRESS_POS.x, 2.05, NETTING_PRESS_POS.z);
    this.root.add(this.nettingPressHitProxy);

    // -------------------------------------------------------------------------
    // 4. SANCTIONS / AML OPTICAL SHIELD GATE + ROTATING RING + LASER SCANNER
    //    (Harmonized Travertine Marble, Obsidian Steel & Champagne-Gold Brass)
    // -------------------------------------------------------------------------
    this.shieldGateRoot.position.copy(SHIELD_GATE_POS);
    this.shieldGateRoot.rotation.y = -0.28;
    this.shieldGateRoot.userData.isHeroSubject = true;
    this.root.add(this.shieldGateRoot);

    const gateBase = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.38, 0.20, 1.18)),
      travertineMat,
    );
    gateBase.position.y = 0.10;
    gateBase.receiveShadow = true;
    gateBase.castShadow = true;
    this.shieldGateRoot.add(gateBase);

    const gateBaseTrim = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.44, 0.045, 1.24)),
      champagneBrassMat,
    );
    gateBaseTrim.position.y = 0.215;
    this.shieldGateRoot.add(gateBaseTrim);

    const pylonGeo = registry.track(new THREE.BoxGeometry(0.24, 3.00, 0.42));
    const pylonMarbleSideGeo = registry.track(new THREE.BoxGeometry(0.08, 2.94, 0.46));
    for (const side of [-1, 1] as const) {
      const pylon = new THREE.Mesh(pylonGeo, obsidianSteelMat);
      pylon.position.set(side * 1.04, 1.62, 0);
      pylon.castShadow = true;
      this.shieldGateRoot.add(pylon);

      const marbleClad = new THREE.Mesh(pylonMarbleSideGeo, travertineMat);
      marbleClad.position.set(side * 1.16, 1.62, 0);
      this.shieldGateRoot.add(marbleClad);

      const trim = new THREE.Mesh(
        registry.track(new THREE.BoxGeometry(0.06, 2.86, 0.46)),
        champagneBrassMat,
      );
      trim.position.set(side * 0.90, 1.62, 0);
      this.shieldGateRoot.add(trim);
    }

    const headerBeam = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.56, 0.30, 0.50)),
      obsidianSteelMat,
    );
    headerBeam.position.set(0, 3.20, 0);
    headerBeam.castShadow = true;
    this.shieldGateRoot.add(headerBeam);

    const headerBrassCap = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.62, 0.06, 0.54)),
      champagneBrassMat,
    );
    headerBrassCap.position.set(0, 3.37, 0);
    this.shieldGateRoot.add(headerBrassCap);

    const gatePlaqueTex = buildPlaqueTexture(
      registry,
      'AML · OFAC SHIELD GATE',
      'SANCTIONS INTERCEPT · CLEAN <1.4S',
      '#f59e0b',
      '#dc2626',
      512,
      112,
    );
    const gatePlaqueMesh = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.32, 0.50, 0.08)),
      registry.track(new THREE.MeshBasicMaterial({ map: gatePlaqueTex })),
    );
    gatePlaqueMesh.position.set(0, 3.68, 0.04);
    this.shieldGateRoot.add(gatePlaqueMesh);

    // Rotating Outer Amber Compliance Inspection Ring + 8 Sensor Vanes
    this.amlOuterRingGroup.position.set(0, 1.68, 0);
    this.shieldGateRoot.add(this.amlOuterRingGroup);

    this.amlOuterRingMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#f59e0b',
        emissiveIntensity: 0.85,
        roughness: 0.22,
        metalness: 0.72,
      }),
    );
    const outerRingMesh = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.84, 0.052, 10, 32)),
      this.amlOuterRingMat,
    );
    this.amlOuterRingGroup.add(outerRingMesh);

    const sensorVaneGeo = registry.track(new THREE.BoxGeometry(0.09, 0.18, 0.09));
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const vane = new THREE.Mesh(sensorVaneGeo, this.amlOuterRingMat);
      vane.position.set(Math.cos(ang) * 0.84, Math.sin(ang) * 0.84, 0);
      vane.rotation.z = ang;
      this.amlOuterRingGroup.add(vane);
    }

    // Counter-Rotating Inner Crimson Reticle Ring + 4 Targeting Brackets
    this.amlInnerRingGroup.position.set(0, 1.68, 0);
    this.shieldGateRoot.add(this.amlInnerRingGroup);

    this.amlInnerRingMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#dc2626',
        emissiveIntensity: 0.95,
        roughness: 0.20,
        metalness: 0.65,
      }),
    );
    const innerRingMesh = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.64, 0.042, 10, 28)),
      this.amlInnerRingMat,
    );
    this.amlInnerRingGroup.add(innerRingMesh);

    const bracketGeo = registry.track(new THREE.BoxGeometry(0.18, 0.055, 0.14));
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const br = new THREE.Mesh(bracketGeo, this.amlInnerRingMat);
      br.position.set(Math.cos(ang) * 0.58, Math.sin(ang) * 0.58, 0);
      br.rotation.z = ang;
      this.amlInnerRingGroup.add(br);
    }

    // Sweeping Compliance Laser Scanner
    this.amlScannerGroup.position.set(0, 1.68, 0);
    this.shieldGateRoot.add(this.amlScannerGroup);

    this.amlScannerSheetMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#dc2626',
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const scanSheet = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(1.76, 0.78)),
      this.amlScannerSheetMat,
    );
    scanSheet.rotation.x = Math.PI / 2;
    this.amlScannerGroup.add(scanSheet);

    this.amlScannerBeamMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      }),
    );
    const scanBar = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.028, 0.028, 1.82, 8)),
      this.amlScannerBeamMat,
    );
    scanBar.rotation.z = Math.PI / 2;
    this.amlScannerGroup.add(scanBar);

    const cornerBeamGeo = registry.track(new THREE.CylinderGeometry(0.015, 0.015, 1.48, 6));
    const cornerSpecs: readonly [number, number, number][] = [
      [-0.46, 0.48, -0.78],
      [0.46, 0.48, 0.78],
      [-0.46, -0.48, 0.78],
      [0.46, -0.48, -0.78],
    ];
    for (const [bx, by, rotZ] of cornerSpecs) {
      const cBeam = new THREE.Mesh(cornerBeamGeo, this.amlScannerBeamMat);
      cBeam.position.set(bx, 1.68 + by, 0);
      cBeam.rotation.z = rotZ;
      this.shieldGateRoot.add(cBeam);
    }

    // Flagged Crimson Transfer Capsule intercepted mid-archway during Phase 3
    this.flaggedCoreMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        emissive: '#ef4444',
        emissiveIntensity: 1.35,
        roughness: 0.22,
        metalness: 0.45,
      }),
    );
    const flaggedBody = new THREE.Mesh(
      registry.track(new THREE.CapsuleGeometry(0.20, 0.52, 8, 16)),
      this.flaggedCoreMat,
    );
    flaggedBody.rotation.x = Math.PI / 2;
    this.flaggedCapsuleGroup.add(flaggedBody);

    const collarGeo = registry.track(new THREE.TorusGeometry(0.24, 0.036, 8, 20));
    for (const cz of [-0.16, 0.16]) {
      const collar = new THREE.Mesh(collarGeo, this.amlOuterRingMat);
      collar.position.z = cz;
      this.flaggedCapsuleGroup.add(collar);
    }
    this.shieldGateRoot.add(this.flaggedCapsuleGroup);

    this.flaggedApproachCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0.45, 1.55, 2.35),
      new THREE.Vector3(0.18, 1.72, 1.15),
      new THREE.Vector3(0, 1.68, 0),
    );

    // Crimson Quarantine Tether Conduit linking Shield Gate to RR04 AML Cage
    const tetherMid = SHIELD_GATE_POS.clone()
      .add(new THREE.Vector3(0, 1.68, 0))
      .lerp(AML_CAGE_ANCHOR, 0.5);
    tetherMid.y += 1.25;
    const tetherCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(SHIELD_GATE_POS.x, 1.68, SHIELD_GATE_POS.z),
      tetherMid,
      AML_CAGE_ANCHOR.clone(),
    );
    this.quarantineTetherMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#dc2626',
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );
    this.quarantineTetherMesh = new THREE.Mesh(
      registry.track(new THREE.TubeGeometry(tetherCurve, 26, 0.082, 8, false)),
      this.quarantineTetherMat,
    );
    this.root.add(this.quarantineTetherMesh);

    // -------------------------------------------------------------------------
    // 5. EMERALD INSTANT FINALITY SEAL CROWN (atop ECB Clearing Vault)
    // -------------------------------------------------------------------------
    this.finalityCrownRoot.position.copy(VAULT_CENTER);
    this.finalityCrownRoot.userData.isHeroSubject = true;
    this.root.add(this.finalityCrownRoot);

    this.finalitySpinGroup.position.set(0, 7.12, 0);
    this.finalityCrownRoot.add(this.finalitySpinGroup);

    this.finalitySealMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#059669',
        emissiveIntensity: 0.75,
        roughness: 0.18,
        metalness: 0.62,
      }),
    );
    const sealRing = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(2.18, 0.082, 12, 42)),
      this.finalitySealMat,
    );
    sealRing.rotation.x = Math.PI / 2;
    this.finalitySpinGroup.add(sealRing);

    this.finalityChevronMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#34d399',
        emissive: '#10b981',
        emissiveIntensity: 0.95,
        roughness: 0.22,
        metalness: 0.55,
      }),
    );
    const chevronGeo = registry.track(new THREE.OctahedronGeometry(0.165, 0));
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const chev = new THREE.Mesh(chevronGeo, this.finalityChevronMat);
      chev.position.set(Math.cos(ang) * 2.46, 0.14, Math.sin(ang) * 2.46);
      chev.scale.set(0.85, 1.45, 0.85);
      this.finalitySpinGroup.add(chev);
    }

    this.finalityPulseMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#34d399',
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.finalityPulseRing = new THREE.Mesh(
      registry.track(new THREE.RingGeometry(2.05, 2.38, 40)),
      this.finalityPulseMat,
    );
    this.finalityPulseRing.rotation.x = -Math.PI / 2;
    this.finalityPulseRing.position.set(0, 7.10, 0);
    this.finalityCrownRoot.add(this.finalityPulseRing);

    this.vaultEmeraldInnerMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#34d399',
        emissiveIntensity: 0.65,
        roughness: 0.20,
        metalness: 0.55,
      }),
    );
    const vaultInnerRing = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(1.42, 0.052, 10, 32)),
      this.vaultEmeraldInnerMat,
    );
    vaultInnerRing.rotation.x = Math.PI / 2;
    vaultInnerRing.position.set(0, 5.45, 0);
    this.finalityCrownRoot.add(vaultInnerRing);

    // Initialize gear instance transforms immediately so Frame 0 is 100% populated
    this.updateNettingPressGears(0);
  }

  private updateNettingPressGears(spinRad: number): void {
    for (let i = 0; i < NETTING_GEAR_SPECS.length; i++) {
      const gs = NETTING_GEAR_SPECS[i];
      this.gearDummy.position.set(gs.x, gs.y, gs.z);
      this.gearDummy.rotation.set(0, 0, spinRad * gs.dir * gs.ratio + (gs.dir < 0 ? 0.26 : 0));
      this.gearDummy.scale.setScalar(gs.scale);
      this.gearDummy.updateMatrix();
      this.pressGearsInstanced.setMatrixAt(i, this.gearDummy.matrix);
    }
    this.pressGearsInstanced.instanceMatrix.needsUpdate = true;
  }

  public update(
    snap: ClearingChoreographySnapshot,
    elapsedSec: number,
    _scratch: StageScratchPool,
  ): void {
    const prism = snap.prism;
    const press = snap.nettingPress;
    const alert = snap.amlAlertIntensity;

    // -------------------------------------------------------------------------
    // 1. ROTATING OPTICAL AML GRAPH-SCANNER PRISM & TARGET2 CONSOLE
    // -------------------------------------------------------------------------
    this.prismOuterVernierGroup.rotation.y = -prism.vernierCounterSpinRad;
    this.prismGimbalOuterGroup.rotation.x = prism.gimbalPitchRad;
    this.prismGimbalOuterGroup.rotation.z = prism.gimbalRollRad;
    this.prismGimbalInnerGroup.rotation.y = prism.vernierCounterSpinRad * 1.35;
    this.prismCrystalGroup.rotation.y = prism.azimuthSpinRad;
    this.prismCrystalGroup.position.y = Math.sin(elapsedSec * 2.2) * 0.032;

    this.prismLaserFanGroup.rotation.y = prism.laserSweepAngle;

    // Swap pre-rendered Console CanvasTexture strictly on phase change (0 per-frame redraw!)
    if (this.activeConsoleMode !== prism.consoleScreenMode) {
      this.activeConsoleMode = prism.consoleScreenMode;
      const nextTex = this.consoleTextures[this.activeConsoleMode];
      this.consoleScreenMat.map = nextTex;
      this.consoleScreenMat.emissiveMap = nextTex;
      this.consoleScreenMat.needsUpdate = true;
    }

    // Phase-driven optical color spectrum: Cobalt (Ingest) -> Gold (Netting) -> Amber/Crimson (AML) -> Emerald (Finality)
    if (alert > 0.5) {
      this.tmpColorA.copy(this.colAmber).lerp(this.colCrimson, 0.55 + 0.35 * Math.sin(elapsedSec * 8.0));
    } else if (snap.finalityWeight > 0.5) {
      this.tmpColorA.copy(this.colEmerald);
    } else if (snap.nettingWeight > 0.5) {
      this.tmpColorA.copy(this.colGold);
    } else {
      this.tmpColorA.copy(this.colCobalt);
    }

    this.daisRingMat.color.copy(this.tmpColorA);
    this.daisRingMat.emissive.copy(this.tmpColorA);
    this.consoleHoloMat.color.copy(this.tmpColorA);
    this.consoleHoloMat.opacity = 0.56 + Math.sin(elapsedSec * 3.1) * 0.14;

    this.tmpColorB.copy(this.colRoyalSapphire).lerp(this.tmpColorA, 0.45 + alert * 0.45);
    this.prismSapphireMat.color.copy(this.tmpColorB);
    this.prismSapphireMat.emissive.copy(this.tmpColorA);
    this.prismSapphireMat.emissiveIntensity = 0.38 + prism.prismCorePulse * 0.55;

    this.prismCoreMat.color.copy(this.tmpColorA);
    this.prismCoreMat.emissive.copy(this.tmpColorA);
    this.prismCoreMat.emissiveIntensity = 0.95 + prism.prismCorePulse * 0.95;

    this.prismLaserSheetMat.color.copy(this.tmpColorA);
    this.prismLaserSheetMat.opacity = 0.18 + alert * 0.24 + snap.ingestWeight * 0.10;
    this.prismLaserBeamMat.color.copy(this.tmpColorA);
    this.prismLaserBeamMat.opacity = 0.65 + alert * 0.30;

    // Interlock beam from Prism to AML Shield Gate flares amber/crimson on sanctions/AML anomaly
    const interlockVisible = prism.interlockFlare > 0.05;
    this.prismInterlockBeamMesh.visible = interlockVisible;
    if (interlockVisible) {
      this.tmpColorB.copy(this.colAmber).lerp(this.colCrimson, 0.45 + 0.35 * Math.sin(elapsedSec * 9.5));
      this.prismInterlockBeamMat.color.copy(this.tmpColorB);
      this.prismInterlockBeamMat.opacity =
        prism.interlockFlare * (0.76 + 0.20 * Math.sin(elapsedSec * 10.0));
    }

    // -------------------------------------------------------------------------
    // 2. AUTOMATED HIGH-SPEED EURO CLEARING RAIL-SHUTTLES + OVERHEAD CAPSULES
    // -------------------------------------------------------------------------
    this.tmpColorB.copy(this.colCobalt).lerp(this.colGold, snap.shuttleGoldMix);
    this.tmpColorB.lerp(this.colEmerald, snap.shuttleEmeraldMix);

    this.railInductionMat.color.copy(this.tmpColorB);
    this.railInductionMat.emissive.copy(this.tmpColorB);
    this.railInductionMat.emissiveIntensity = 0.72 + 0.28 * Math.sin(elapsedSec * 3.4);

    for (let i = 0; i < this.railShuttles.length; i++) {
      const rs = this.railShuttles[i];
      const u = (elapsedSec * rs.baseRate * snap.railShuttleSpeed + rs.phaseOffset) % 1;
      sampleClearingRailLoop(u, 0, RAIL_ELEVATION_Y + 0.19, this.tmpPosA, this.tmpPosB);
      rs.mesh.position.copy(this.tmpPosA);
      this.tmpLookTarget.copy(this.tmpPosA).add(this.tmpPosB);
      rs.mesh.lookAt(this.tmpLookTarget);

      // Pulse emerald/gold status chevrons brightly as RTGS transfers clear <10s
      const pulse = 0.78 + 0.52 * Math.sin(elapsedSec * 5.2 + i * 1.57);
      rs.chevronMat.color.copy(this.tmpColorB);
      rs.chevronMat.emissive.copy(this.tmpColorB);
      rs.chevronMat.emissiveIntensity = pulse;
    }

    const netMix = snap.nettingWeight;
    for (let i = 0; i < this.overheadShuttles.length; i++) {
      const st = this.overheadShuttles[i];
      const u = (elapsedSec * st.baseRate * snap.shuttleSpeed + st.phaseOffset) % 1;
      const uNext = Math.min(0.999, u + 0.015);

      st.archCurve.getPoint(u, this.tmpPosA);
      st.archCurve.getPoint(uNext, this.tmpPosB);

      if (netMix > 0.005) {
        st.netCurve.getPoint(u, this.tmpPosC);
        st.netCurve.getPoint(uNext, this.tmpPosD);
        this.tmpPosA.lerp(this.tmpPosC, netMix);
        this.tmpPosB.lerp(this.tmpPosD, netMix);
      }

      st.mesh.position.copy(this.tmpPosA);
      this.tmpLookTarget.copy(this.tmpPosB);
      st.mesh.lookAt(this.tmpLookTarget);

      st.coreMat.color.copy(this.tmpColorB);
      st.coreMat.emissive.copy(this.tmpColorB);
      st.coreMat.emissiveIntensity = 0.85 + 0.45 * Math.sin(elapsedSec * 4.0 + i);
    }

    // -------------------------------------------------------------------------
    // 3. MECHANICAL BILATERAL-TO-MULTILATERAL NETTING PRESS & ESCAPEMENT
    // -------------------------------------------------------------------------
    // Upper hydraulic platen descends smoothly (2.44m open -> 1.62m compressed)
    this.pressPlatenGroup.position.y = 2.44 - press.platenDrop * 0.82;
    // Lateral bilateral jaws compress inward symmetrically (+/-1.00m open -> +/-0.48m net)
    const jawX = 1.00 - press.jawClosure * 0.52;
    this.pressLeftJawGroup.position.x = -jawX;
    this.pressRightJawGroup.position.x = jawX;

    // Update all 8 counter-rotating toothed brass reduction gears via InstancedMesh
    this.updateNettingPressGears(press.gearSpinRad);

    // Zero-sum Liquidity Balance Escapement beam tilt (pans hang vertically via counter-rotation)
    this.pressEscapementBeamGroup.rotation.z = press.escapementTiltRad;
    this.pressEscapementLeftPan.rotation.z = -press.escapementTiltRad;
    this.pressEscapementRightPan.rotation.z = -press.escapementTiltRad;

    // Concentric luminous netting-compression rings contract radially & glow emerald/gold
    this.pressRingGroup.scale.set(
      press.compressionRingScale,
      1.0 - press.platenDrop * 0.28,
      press.compressionRingScale,
    );
    this.pressRingGroup.rotation.y = elapsedSec * (0.65 + snap.nettingWeight * 1.45);

    this.tmpColorA.copy(this.colCobalt).lerp(this.colGold, snap.nettingWeight);
    this.tmpColorA.lerp(this.colEmerald, Math.min(1, snap.finalityWeight * 0.95 + snap.nettingWeight * 0.45));
    for (let i = 0; i < this.pressRingMats.length; i++) {
      const rm = this.pressRingMats[i];
      rm.color.copy(this.tmpColorA);
      rm.emissive.copy(this.tmpColorA);
      rm.emissiveIntensity =
        press.ringGlowIntensity * (0.85 + 0.25 * Math.sin(elapsedSec * 4.4 + i * 1.2));
    }
    this.pressScaleBarMat.color.copy(this.tmpColorA);
    this.pressScaleBarMat.emissive.copy(this.tmpColorA);
    this.pressScaleBarMat.emissiveIntensity = 0.65 + press.jawClosure * 0.95;

    // -------------------------------------------------------------------------
    // 4. SANCTIONS / AML OPTICAL COMPLIANCE SHIELD GATE + LASER SCANNER
    // -------------------------------------------------------------------------
    this.amlOuterRingGroup.rotation.z = snap.amlRingSpinRad;
    this.amlOuterRingGroup.rotation.y = Math.sin(elapsedSec * 1.4) * (0.14 + alert * 0.24);
    this.amlInnerRingGroup.rotation.z = -snap.amlRingSpinRad * 1.45;
    this.amlInnerRingGroup.rotation.x = Math.cos(elapsedSec * 1.8) * (0.12 + alert * 0.28);

    this.tmpColorA.copy(this.colSlateStandby).lerp(this.colAmber, alert);
    this.amlOuterRingMat.color.copy(this.tmpColorA);
    this.amlOuterRingMat.emissive.copy(this.tmpColorA);
    this.amlOuterRingMat.emissiveIntensity = 0.45 + alert * 1.25;

    this.tmpColorA.copy(this.colCobalt).lerp(this.colCrimson, alert);
    this.amlInnerRingMat.color.copy(this.tmpColorA);
    this.amlInnerRingMat.emissive.copy(this.tmpColorA);
    this.amlInnerRingMat.emissiveIntensity = 0.40 + alert * 1.40;

    this.amlScannerGroup.position.y = 1.68 + snap.amlScannerSweep * 0.58;
    this.amlScannerSheetMat.opacity = 0.08 + alert * 0.42;
    this.amlScannerBeamMat.opacity = 0.14 + alert * 0.82;

    const capVisible = snap.flaggedCapsuleIntensity > 0.04;
    this.flaggedCapsuleGroup.visible = capVisible;
    if (capVisible) {
      const tPos = Math.max(0, Math.min(1, snap.flaggedCapsuleT));
      this.flaggedApproachCurve.getPoint(tPos, this.tmpPosA);
      const tremor = tPos > 0.85 ? Math.sin(elapsedSec * 18.0) * 0.022 : 0;
      this.flaggedCapsuleGroup.position.set(
        this.tmpPosA.x + tremor,
        this.tmpPosA.y + Math.sin(elapsedSec * 4.5) * 0.04,
        this.tmpPosA.z,
      );
      this.flaggedCapsuleGroup.rotation.y = Math.sin(elapsedSec * 3.0) * 0.14;
      const capScale = 0.4 + 0.6 * snap.flaggedCapsuleIntensity;
      this.flaggedCapsuleGroup.scale.setScalar(capScale);
      this.flaggedCoreMat.emissiveIntensity = 1.05 + 0.65 * Math.sin(elapsedSec * 8.0);
    }

    this.quarantineTetherMesh.visible = alert > 0.06;
    this.quarantineTetherMat.opacity = alert * (0.55 + 0.25 * Math.sin(elapsedSec * 7.0));

    // -------------------------------------------------------------------------
    // 5. EMERALD INSTANT FINALITY SEAL CROWN (atop ECB Clearing Vault)
    // -------------------------------------------------------------------------
    const fin = snap.finalityCrownIntensity;
    this.finalitySpinGroup.rotation.y = snap.finalityCrownSpinRad;
    this.finalitySpinGroup.position.y = 7.04 + fin * 0.24;
    const crownScale = 0.94 + fin * 0.14;
    this.finalitySpinGroup.scale.setScalar(crownScale);

    this.finalitySealMat.emissiveIntensity = 0.35 + fin * 1.55;
    this.finalityChevronMat.emissiveIntensity = 0.42 + fin * 1.65;
    this.vaultEmeraldInnerMat.emissiveIntensity = 0.28 + fin * 1.45;

    const pulseScale = 1.0 + snap.finalityPulsePhase * 0.62;
    this.finalityPulseRing.scale.setScalar(pulseScale);
    this.finalityPulseMat.opacity = (1 - snap.finalityPulsePhase) * fin * 0.72;
  }
}
