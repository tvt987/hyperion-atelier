import * as THREE from 'three';
import { EURO_CORRIDOR_BANKS } from '../engine/sepaEngine';
import type { EuroCorridorPavilion } from '../engine/types';
import type {
  ClearingChoreographySnapshot,
  ConsoleDisplayMode,
} from '../engines/clearingActivityDirector';
import { DisposableRegistry } from './proceduralPbrFoundry';
import type { StageScratchPool } from './studioStageRuntime';

const VAULT_CENTER = new THREE.Vector3(0, 0, -9.6);
const OFFICER_DAIS_POS = new THREE.Vector3(-2.32, 0, 4.72);
const SHIELD_GATE_POS = new THREE.Vector3(2.28, 0, 1.98);
const AML_CAGE_ANCHOR = new THREE.Vector3(8.95, 1.65, 0.6);

function getPavilionCoords(pav: EuroCorridorPavilion): [number, number, number] {
  const x = pav.wing === 'NORTH' ? -5.65 : 5.65;
  const z = -4.6 + pav.slotIndex * 2.8;
  return [x, 0, z];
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
        header: 'TARGET2 / ISO 20022 · pacs.008',
        sub: 'SEPA INSTANT INGESTION · MOD-97 VERIFIED',
        metric: 'SLA 1.18s | 10 EURO CORRIDORS',
        badge: 'BATCH APPROVE',
      },
      NETTING: {
        accent: '#fbbf24',
        soft: '#78350f',
        header: 'TARGET2 RTGS · MULTILATERAL NET',
        sub: 'ZERO-SUM LIQUIDITY OPTIMIZER ACTIVE',
        metric: 'RELIEF -76.3% | SUM Ni = 0.00 EUR',
        badge: 'NETTING LOCK',
      },
      AML_HOLD: {
        accent: '#f87171',
        soft: '#7f1d1d',
        header: 'OFAC / EU CFSP · RR04 HOLD',
        sub: 'SHIELD GATE INTERCEPT · 4-HOP SHELL RING',
        metric: 'FLAGGED HELD | CLEAN BYPASS <1.4s',
        badge: 'QUARANTINE',
      },
      FINALITY: {
        accent: '#34d399',
        soft: '#064e3b',
        header: 'ECB TIPS · IRREVOCABLE FINALITY',
        sub: 'pacs.002 ACSC SETTLEMENT SEAL LOCKED',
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
    ctx.font = '700 20px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(cfg.header, 30, 34);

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

    // Right-hand schematic seal / radar card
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

function buildGatePlaqueTexture(registry: DisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c1527';
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 104);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(14, 16, 12, 80);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 30px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('AML · OFAC SHIELD GATE', 38, 42);
    ctx.fillStyle = '#fcd34d';
    ctx.font = '600 20px "Inter", "Segoe UI", sans-serif';
    ctx.fillText('SANCTIONS INTERCEPT · CLEAN <1.4S', 38, 80);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return registry.track(tex);
}

function buildConsoleBrandTexture(registry: DisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c1a36';
    ctx.fillRect(0, 0, 384, 96);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 376, 88);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 26px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ECB · TARGET2 DESK', 192, 36);
    ctx.fillStyle = '#93c5fd';
    ctx.font = '600 17px "Inter", "Segoe UI", sans-serif';
    ctx.fillText('ISO 20022 CLEARING OFFICER', 192, 70);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return registry.track(tex);
}

interface ShuttleTrack {
  readonly archCurve: THREE.QuadraticBezierCurve3;
  readonly netCurve: THREE.QuadraticBezierCurve3;
  readonly mesh: THREE.Group;
  readonly coreMat: THREE.MeshStandardMaterial;
  phaseOffset: number;
  baseRate: number;
}

export class LivingClearingActors {
  public readonly root = new THREE.Group();

  // Senior ECB Officer hierarchy
  private readonly officerRoot = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftEyelid: THREE.Mesh;
  private readonly rightEyelid: THREE.Mesh;
  private readonly leftShoulderGroup = new THREE.Group();
  private readonly leftElbowGroup = new THREE.Group();
  private readonly rightShoulderGroup = new THREE.Group();
  private readonly rightElbowGroup = new THREE.Group();

  // Console & dais
  private readonly daisRingMat: THREE.MeshStandardMaterial;
  private readonly consoleScreenMat: THREE.MeshStandardMaterial;
  private readonly consoleHoloMat: THREE.MeshBasicMaterial;
  private readonly consoleTextures: Readonly<Record<ConsoleDisplayMode, THREE.CanvasTexture>>;
  private activeConsoleMode: ConsoleDisplayMode = 'INGEST';

  // Luminous Euro Liquidity Shuttles (pacs.008 capsules)
  private readonly shuttles: ShuttleTrack[] = [];

  // Sanctions / AML Compliance Shield Gate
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

  // Emerald Instant Finality Seal Crown
  private readonly finalityCrownRoot = new THREE.Group();
  private readonly finalitySpinGroup = new THREE.Group();
  private readonly finalitySealMat: THREE.MeshStandardMaterial;
  private readonly finalityChevronMat: THREE.MeshStandardMaterial;
  private readonly finalityPulseRing: THREE.Mesh;
  private readonly finalityPulseMat: THREE.MeshBasicMaterial;
  private readonly vaultEmeraldInnerMat: THREE.MeshStandardMaterial;

  // Pre-allocated scratch helpers (ZERO per-frame allocations)
  private readonly tmpArchPos = new THREE.Vector3();
  private readonly tmpArchNext = new THREE.Vector3();
  private readonly tmpNetPos = new THREE.Vector3();
  private readonly tmpNetNext = new THREE.Vector3();
  private readonly tmpLookTarget = new THREE.Vector3();
  private readonly tmpColorA = new THREE.Color();
  private readonly tmpColorB = new THREE.Color();

  private readonly colCobalt = new THREE.Color('#0284c7');
  private readonly colGold = new THREE.Color('#d97706');
  private readonly colEmerald = new THREE.Color('#059669');
  private readonly colCrimson = new THREE.Color('#ef4444');
  private readonly colAmber = new THREE.Color('#f59e0b');
  private readonly colSlateStandby = new THREE.Color('#38bdf8');

  public constructor(registry: DisposableRegistry) {
    this.root.name = 'LivingClearingWorld';
    this.root.userData.isHeroSubject = true;

    // Pre-generate crisp console screen textures for all 4 choreography phases
    this.consoleTextures = {
      INGEST: buildConsoleScreenTexture(registry, 'INGEST'),
      NETTING: buildConsoleScreenTexture(registry, 'NETTING'),
      AML_HOLD: buildConsoleScreenTexture(registry, 'AML_HOLD'),
      FINALITY: buildConsoleScreenTexture(registry, 'FINALITY'),
    };

    // -------------------------------------------------------------------------
    // 1. EXECUTIVE CLEARING DAIS + SCULPTED SENIOR FRANKFURT ECB OFFICER + CONSOLE
    // -------------------------------------------------------------------------
    const daisGroup = new THREE.Group();
    daisGroup.position.copy(OFFICER_DAIS_POS);
    daisGroup.rotation.y = 0.34;
    daisGroup.userData.isHeroSubject = true;
    this.root.add(daisGroup);

    const daisStoneMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#e8e3d9',
        roughness: 0.52,
        metalness: 0.08,
      }),
    );
    const goldTrimMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#d9a441',
        roughness: 0.24,
        metalness: 0.90,
      }),
    );
    const brushedSilverMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#cfd8e3',
        roughness: 0.26,
        metalness: 0.86,
      }),
    );
    const consoleObsidianMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#111c33',
        roughness: 0.34,
        metalness: 0.72,
      }),
    );

    const daisLower = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(1.12, 1.18, 0.12, 8)),
      daisStoneMat,
    );
    daisLower.position.y = 0.06;
    daisLower.receiveShadow = true;
    daisLower.castShadow = true;
    daisGroup.add(daisLower);

    const daisUpper = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(1.02, 1.07, 0.08, 8)),
      brushedSilverMat,
    );
    daisUpper.position.y = 0.15;
    daisUpper.receiveShadow = true;
    daisGroup.add(daisUpper);

    this.daisRingMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.3,
      }),
    );
    const daisRing = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(1.05, 0.024, 8, 32)),
      this.daisRingMat,
    );
    daisRing.rotation.x = Math.PI / 2;
    daisRing.position.y = 0.19;
    daisGroup.add(daisRing);

    // Sculpted Senior Frankfurt ECB Treasury & SEPA Clearing Officer
    this.officerRoot.position.set(-0.36, 0.19, -0.14);
    this.officerRoot.rotation.y = 0.12;
    this.officerRoot.scale.setScalar(1.42);
    this.officerRoot.userData.isHeroSubject = true;
    daisGroup.add(this.officerRoot);

    const blazerMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#162952',
        roughness: 0.62,
        metalness: 0.08,
      }),
    );
    const lapelMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#1e3a73',
        roughness: 0.56,
        metalness: 0.10,
      }),
    );
    const trouserMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#13203d',
        roughness: 0.72,
        metalness: 0.04,
      }),
    );
    const shoeMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#18181b',
        roughness: 0.28,
        metalness: 0.22,
      }),
    );
    const ivoryShirtMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#faf8f2',
        emissive: '#f5efe2',
        emissiveIntensity: 0.06,
        roughness: 0.50,
        metalness: 0.02,
      }),
    );
    const cobaltTieMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#1d4ed8',
        emissive: '#1e40af',
        emissiveIntensity: 0.18,
        roughness: 0.34,
        metalness: 0.14,
      }),
    );
    const skinMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#f4c8a6',
        emissive: '#593520',
        emissiveIntensity: 0.16,
        roughness: 0.56,
        metalness: 0.02,
      }),
    );
    const hairMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#344054',
        roughness: 0.68,
        metalness: 0.08,
      }),
    );
    const silverHairAccentMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.58,
        metalness: 0.16,
      }),
    );
    const scleraMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#e2e8f0',
        emissiveIntensity: 0.22,
        roughness: 0.18,
        metalness: 0.0,
      }),
    );
    const irisMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#1e3a5f',
        roughness: 0.14,
        metalness: 0.1,
      }),
    );
    const pupilMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#090d16',
        roughness: 0.1,
        metalness: 0.0,
      }),
    );
    const catchlightMat = registry.track(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    const browMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#2b3648',
        roughness: 0.65,
      }),
    );
    const smileLipMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#c76e60',
        emissive: '#5a261f',
        emissiveIntensity: 0.14,
        roughness: 0.45,
      }),
    );
    const smileTeethMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#fffcf5',
        emissive: '#ffffff',
        emissiveIntensity: 0.15,
        roughness: 0.25,
      }),
    );
    const glassLensMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      }),
    );

    // Polished Oxford shoes + tailored navy trousers (planted cleanly at y = 0)
    const shoeGeo = registry.track(new THREE.BoxGeometry(0.105, 0.068, 0.20));
    const calfGeo = registry.track(new THREE.CylinderGeometry(0.066, 0.056, 0.42, 12));
    const thighGeo = registry.track(new THREE.CylinderGeometry(0.082, 0.068, 0.40, 12));
    for (const side of [-1, 1] as const) {
      const lx = side * 0.095;
      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.position.set(lx, 0.034, 0.032);
      shoe.castShadow = true;
      this.officerRoot.add(shoe);

      const calf = new THREE.Mesh(calfGeo, trouserMat);
      calf.position.set(lx, 0.27, 0);
      calf.castShadow = true;
      this.officerRoot.add(calf);

      const thigh = new THREE.Mesh(thighGeo, trouserMat);
      thigh.position.set(lx, 0.64, 0);
      thigh.castShadow = true;
      this.officerRoot.add(thigh);
    }

    const pelvis = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.155, 0.165, 0.14, 14)),
      trouserMat,
    );
    pelvis.position.set(0, 0.84, 0);
    pelvis.scale.set(1.06, 1.0, 0.72);
    this.officerRoot.add(pelvis);

    // Animated Upper Body (breathing + executive torso yaw)
    this.torsoGroup.position.set(0, 0.88, 0);
    this.officerRoot.add(this.torsoGroup);

    // Tailored Navy Banking Blazer Jacket
    const chestGeo = registry.track(new THREE.CylinderGeometry(0.205, 0.158, 0.50, 16));
    const chestMesh = new THREE.Mesh(chestGeo, blazerMat);
    chestMesh.position.set(0, 0.26, 0);
    chestMesh.scale.set(1.10, 1.0, 0.68);
    chestMesh.castShadow = true;
    this.torsoGroup.add(chestMesh);

    const jacketSkirt = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.165, 0.185, 0.17, 14)),
      blazerMat,
    );
    jacketSkirt.position.set(0, 0.02, 0);
    jacketSkirt.scale.set(1.08, 1.0, 0.70);
    this.torsoGroup.add(jacketSkirt);

    // Crisp Ivory Dress Shirt V-Front & Collar
    const shirtFront = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.125, 0.34, 0.04)),
      ivoryShirtMat,
    );
    shirtFront.position.set(0, 0.34, 0.116);
    this.torsoGroup.add(shirtFront);

    const shirtCollar = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.082, 0.092, 0.065, 14)),
      ivoryShirtMat,
    );
    shirtCollar.position.set(0, 0.515, 0.006);
    this.torsoGroup.add(shirtCollar);

    // Sculpted Blazer Notch Lapels + Gold ECB Pin
    const lapelGeo = registry.track(new THREE.BoxGeometry(0.058, 0.28, 0.026));
    for (const side of [-1, 1] as const) {
      const lapel = new THREE.Mesh(lapelGeo, lapelMat);
      lapel.position.set(side * 0.066, 0.36, 0.128);
      lapel.rotation.z = side * -0.22;
      lapel.rotation.y = side * 0.14;
      this.torsoGroup.add(lapel);
    }

    const lapelPin = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.015, 0.015, 0.01, 12)),
      goldTrimMat,
    );
    lapelPin.rotation.x = Math.PI / 2;
    lapelPin.position.set(0.082, 0.40, 0.144);
    this.torsoGroup.add(lapelPin);

    // Royal Cobalt Silk Tie (Windsor knot + tapered blade + gold tie bar)
    const tieKnot = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.036, 0.038, 0.026)),
      cobaltTieMat,
    );
    tieKnot.position.set(0, 0.475, 0.138);
    this.torsoGroup.add(tieKnot);

    const tieBlade = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.044, 0.26, 0.018)),
      cobaltTieMat,
    );
    tieBlade.position.set(0, 0.33, 0.142);
    this.torsoGroup.add(tieBlade);

    const tieBar = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.048, 0.008, 0.022)),
      goldTrimMat,
    );
    tieBar.position.set(0, 0.34, 0.148);
    this.torsoGroup.add(tieBar);

    // Sculpted Neck
    const neck = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.062, 0.072, 0.11, 12)),
      skinMat,
    );
    neck.position.set(0, 0.56, 0.005);
    this.torsoGroup.add(neck);

    // -------------------------------------------------------------------------
    // EXPRESSIVE OPEN BRIGHT SMILING 3D HEAD (Hair strictly back-tilted!)
    // -------------------------------------------------------------------------
    this.headGroup.position.set(0, 0.695, 0.01);
    this.torsoGroup.add(this.headGroup);

    const cranium = new THREE.Mesh(registry.track(new THREE.SphereGeometry(0.150, 22, 18)), skinMat);
    cranium.scale.set(0.95, 1.07, 0.98);
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    const earGeo = registry.track(new THREE.SphereGeometry(0.028, 10, 8));
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.55, 1.15, 0.85);
      ear.position.set(side * 0.142, -0.006, -0.012);
      this.headGroup.add(ear);
    }

    // Back-tilted executive hair dome (thetaLength = PI * 0.46 <= PI * 0.5, rotation.x = -0.60, z = -0.058)
    // Forehead, eyebrows, eyes, glasses, nose, and smiling mouth remain 100% OPEN and unobstructed!
    const hairCap = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.158, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.46)),
      hairMat,
    );
    hairCap.position.set(0, 0.036, -0.058);
    hairCap.rotation.x = -0.60;
    hairCap.scale.set(0.98, 1.02, 1.02);
    this.headGroup.add(hairCap);

    const backHairVolume = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.140, 16, 12)),
      hairMat,
    );
    backHairVolume.position.set(0, 0.005, -0.072);
    backHairVolume.scale.set(0.96, 0.96, 0.68);
    this.headGroup.add(backHairVolume);

    // Subtle distinguished silver temple accents strictly behind z = -0.015
    const templeGeo = registry.track(new THREE.BoxGeometry(0.022, 0.058, 0.056));
    for (const side of [-1, 1] as const) {
      const temple = new THREE.Mesh(templeGeo, silverHairAccentMat);
      temple.position.set(side * 0.136, 0.018, -0.038);
      this.headGroup.add(temple);
    }

    // 3D Eyes: White Sclera + Dark Iris + Pupil + Bright White Catchlight + Eyelids
    const scleraGeo = registry.track(new THREE.SphereGeometry(0.025, 14, 10));
    const irisGeo = registry.track(new THREE.SphereGeometry(0.0145, 12, 10));
    const pupilGeo = registry.track(new THREE.SphereGeometry(0.0085, 10, 8));
    const catchGeo = registry.track(new THREE.SphereGeometry(0.0046, 8, 8));
    const lidGeo = registry.track(
      new THREE.SphereGeometry(0.0275, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    );
    const browGeo = registry.track(new THREE.TorusGeometry(0.027, 0.0052, 6, 12, Math.PI * 0.58));

    const eyelids: THREE.Mesh[] = [];
    for (const side of [-1, 1] as const) {
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(side * 0.049, 0.021, 0.125);
      this.headGroup.add(eyeSocket);

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.06, 0.92, 0.62);
      eyeSocket.add(sclera);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.scale.set(1.0, 1.0, 0.48);
      iris.position.set(0, 0, 0.012);
      eyeSocket.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.scale.set(1.0, 1.0, 0.45);
      pupil.position.set(0, 0, 0.016);
      eyeSocket.add(pupil);

      const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
      catchlight.position.set(0.0058, 0.0058, 0.019);
      eyeSocket.add(catchlight);

      const lid = new THREE.Mesh(lidGeo, skinMat);
      lid.scale.set(1.08, 0.96, 0.68);
      lid.rotation.x = -0.82; // Tucked up and wide open by default
      eyeSocket.add(lid);
      eyelids.push(lid);

      // Arched Expressive Eyebrows (cleanly proud of cranium forehead surface)
      const brow = new THREE.Mesh(browGeo, browMat);
      brow.position.set(side * 0.049, 0.056, 0.135);
      brow.rotation.z = Math.PI * 0.21;
      this.headGroup.add(brow);
    }
    this.leftEyelid = eyelids[1];
    this.rightEyelid = eyelids[0];

    // Sculpted Nose
    const noseBridge = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.010, 0.015, 0.046, 8)),
      skinMat,
    );
    noseBridge.position.set(0, 0.002, 0.148);
    noseBridge.rotation.x = -0.18;
    this.headGroup.add(noseBridge);

    const noseTip = new THREE.Mesh(registry.track(new THREE.SphereGeometry(0.015, 10, 8)), skinMat);
    noseTip.position.set(0, -0.014, 0.155);
    this.headGroup.add(noseTip);

    // Warm Confident Executive Smile (cleanly proud of lower-face surface)
    const smileArc = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.032, 0.0068, 8, 16, Math.PI * 0.78)),
      smileLipMat,
    );
    smileArc.position.set(0, -0.046, 0.141);
    smileArc.rotation.z = Math.PI + Math.PI * 0.11;
    this.headGroup.add(smileArc);

    const smileHighlight = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.025, 0.0040, 6, 12, Math.PI * 0.66)),
      smileTeethMat,
    );
    smileHighlight.position.set(0, -0.044, 0.144);
    smileHighlight.rotation.z = Math.PI + Math.PI * 0.17;
    this.headGroup.add(smileHighlight);

    // Refined Gold-Rimmed Executive Glasses (frames + bridge + temples + subtle clear lenses)
    const rimGeo = registry.track(new THREE.TorusGeometry(0.035, 0.0045, 8, 22));
    const lensGeo = registry.track(new THREE.CircleGeometry(0.032, 18));
    const templeArmGeo = registry.track(new THREE.BoxGeometry(0.0048, 0.0058, 0.162));
    for (const side of [-1, 1] as const) {
      const rim = new THREE.Mesh(rimGeo, goldTrimMat);
      rim.position.set(side * 0.050, 0.021, 0.156);
      rim.scale.set(1.06, 0.86, 1.0);
      this.headGroup.add(rim);

      const lens = new THREE.Mesh(lensGeo, glassLensMat);
      lens.position.set(side * 0.050, 0.021, 0.156);
      lens.scale.set(1.04, 0.84, 1.0);
      this.headGroup.add(lens);

      const templeArm = new THREE.Mesh(templeArmGeo, goldTrimMat);
      templeArm.position.set(side * 0.090, 0.023, 0.076);
      templeArm.rotation.y = side * -0.18;
      this.headGroup.add(templeArm);
    }
    const glassesBridge = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.028, 0.0052, 0.0052)),
      goldTrimMat,
    );
    glassesBridge.position.set(0, 0.024, 0.158);
    this.headGroup.add(glassesBridge);

    // Articulated Left & Right Arms (blazer sleeves + ivory cuffs + sculpted hands)
    const shoulderCapGeo = registry.track(new THREE.SphereGeometry(0.068, 12, 10));
    const upperArmGeo = registry.track(new THREE.CylinderGeometry(0.058, 0.050, 0.28, 12));
    const foreArmGeo = registry.track(new THREE.CylinderGeometry(0.048, 0.042, 0.25, 12));
    const cuffGeo = registry.track(new THREE.CylinderGeometry(0.044, 0.044, 0.032, 10));
    const handGeo = registry.track(new THREE.BoxGeometry(0.052, 0.092, 0.034));

    const buildArm = (
      side: -1 | 1,
      shoulderGroup: THREE.Group,
      elbowGroup: THREE.Group,
    ): void => {
      shoulderGroup.position.set(side * 0.235, 0.455, 0);
      this.torsoGroup.add(shoulderGroup);

      const cap = new THREE.Mesh(shoulderCapGeo, blazerMat);
      shoulderGroup.add(cap);

      const upper = new THREE.Mesh(upperArmGeo, blazerMat);
      upper.position.set(0, -0.145, 0);
      upper.castShadow = true;
      shoulderGroup.add(upper);

      elbowGroup.position.set(0, -0.285, 0);
      shoulderGroup.add(elbowGroup);

      const fore = new THREE.Mesh(foreArmGeo, blazerMat);
      fore.position.set(0, -0.125, 0);
      fore.castShadow = true;
      elbowGroup.add(fore);

      const cuff = new THREE.Mesh(cuffGeo, ivoryShirtMat);
      cuff.position.set(0, -0.255, 0);
      elbowGroup.add(cuff);

      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.set(0, -0.315, 0.012);
      elbowGroup.add(hand);
    };

    // Note: in local +Z facing frame, +X is Officer's LEFT, -X is Officer's RIGHT
    buildArm(1, this.leftShoulderGroup, this.leftElbowGroup);
    buildArm(-1, this.rightShoulderGroup, this.rightElbowGroup);

    // -------------------------------------------------------------------------
    // ILLUMINATED TARGET2 / ISO 20022 CLEARING CONSOLE
    // -------------------------------------------------------------------------
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(0.42, 0.19, 0.30);
    consoleGroup.rotation.y = -0.36;
    consoleGroup.userData.isHeroSubject = true;
    daisGroup.add(consoleGroup);

    const consoleBase = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.96, 0.88, 0.46)),
      consoleObsidianMat,
    );
    consoleBase.position.y = 0.44;
    consoleBase.castShadow = true;
    consoleBase.receiveShadow = true;
    consoleGroup.add(consoleBase);

    // Brushed gold pedestal accent stripes
    const trimStripe = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(1.0, 0.05, 0.50)),
      goldTrimMat,
    );
    trimStripe.position.y = 0.89;
    consoleGroup.add(trimStripe);

    // Front console nameplate
    const consoleBrandTex = buildConsoleBrandTexture(registry);
    const consoleBrandMesh = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(0.84, 0.22)),
      registry.track(new THREE.MeshBasicMaterial({ map: consoleBrandTex })),
    );
    consoleBrandMesh.position.set(0, 0.52, 0.236);
    consoleGroup.add(consoleBrandMesh);

    // Angled Touchscreen Bezel + Procedural CanvasTexture Live Display
    const screenFrame = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(1.10, 0.62, 0.06)),
      brushedSilverMat,
    );
    screenFrame.position.set(0, 1.18, 0.02);
    screenFrame.rotation.x = -0.42;
    screenFrame.castShadow = true;
    consoleGroup.add(screenFrame);

    this.consoleScreenMat = registry.track(
      new THREE.MeshStandardMaterial({
        map: this.consoleTextures.INGEST,
        emissive: '#ffffff',
        emissiveMap: this.consoleTextures.INGEST,
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.1,
      }),
    );
    const screenFace = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(1.02, 0.54)),
      this.consoleScreenMat,
    );
    screenFace.position.set(0, 1.196, 0.054);
    screenFace.rotation.x = -0.42;
    consoleGroup.add(screenFace);

    // Sleek holographic status fin on outer right edge of console
    this.consoleHoloMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const holoFin = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(0.32, 0.48)),
      this.consoleHoloMat,
    );
    holoFin.position.set(0.68, 1.38, -0.02);
    holoFin.rotation.y = -0.35;
    consoleGroup.add(holoFin);

    // -------------------------------------------------------------------------
    // 2. LUMINOUS EURO LIQUIDITY SHUTTLES (pacs.008 INSTANT TRANSFER CAPSULES)
    // -------------------------------------------------------------------------
    const shuttleBodyGeo = registry.track(new THREE.CapsuleGeometry(0.145, 0.44, 6, 14));
    shuttleBodyGeo.rotateX(Math.PI / 2);
    const shuttleRingGeo = registry.track(new THREE.TorusGeometry(0.185, 0.028, 8, 20));
    const shuttleNoseGeo = registry.track(new THREE.ConeGeometry(0.13, 0.22, 10));
    shuttleNoseGeo.rotateX(Math.PI / 2);
    const shuttleTrailGeo = registry.track(new THREE.ConeGeometry(0.11, 0.42, 8));
    shuttleTrailGeo.rotateX(-Math.PI / 2);

    EURO_CORRIDOR_BANKS.forEach((pav, idx) => {
      const [px, , pz] = getPavilionCoords(pav);

      // High interbank pacs.008 arch trajectory matching frankfurtSepaScene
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

      // Multilateral netting trajectory converging toward central golden spine & ECB Vault
      const netStart = new THREE.Vector3(px * 0.78, 0.72, pz);
      const netMid = new THREE.Vector3(0, 0.96, pz * 0.4 - 2.2);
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

      const body = new THREE.Mesh(shuttleBodyGeo, coreMat);
      shuttleGroup.add(body);

      const ringFront = new THREE.Mesh(shuttleRingGeo, goldTrimMat);
      ringFront.position.z = 0.13;
      shuttleGroup.add(ringFront);

      const ringBack = new THREE.Mesh(shuttleRingGeo, goldTrimMat);
      ringBack.position.z = -0.13;
      shuttleGroup.add(ringBack);

      const nose = new THREE.Mesh(shuttleNoseGeo, goldTrimMat);
      nose.position.z = 0.34;
      shuttleGroup.add(nose);

      const trail = new THREE.Mesh(shuttleTrailGeo, coreMat);
      trail.position.z = -0.40;
      shuttleGroup.add(trail);

      this.root.add(shuttleGroup);
      this.shuttles.push({
        archCurve,
        netCurve,
        mesh: shuttleGroup,
        coreMat,
        phaseOffset: (idx * 0.137) % 1,
        baseRate: 0.22 + (idx % 3) * 0.045,
      });
    });

    // -------------------------------------------------------------------------
    // 3. SANCTIONS / AML COMPLIANCE SHIELD GATE + ROTATING RING + LASER SCANNER
    // -------------------------------------------------------------------------
    this.shieldGateRoot.position.copy(SHIELD_GATE_POS);
    this.shieldGateRoot.rotation.y = -0.28;
    this.shieldGateRoot.userData.isHeroSubject = true;
    this.root.add(this.shieldGateRoot);

    const gateMetalMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.32,
        metalness: 0.84,
      }),
    );

    const gateBase = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.38, 0.20, 1.18)),
      gateMetalMat,
    );
    gateBase.position.y = 0.10;
    gateBase.receiveShadow = true;
    gateBase.castShadow = true;
    this.shieldGateRoot.add(gateBase);

    const pylonGeo = registry.track(new THREE.BoxGeometry(0.24, 3.02, 0.42));
    for (const side of [-1, 1] as const) {
      const pylon = new THREE.Mesh(pylonGeo, gateMetalMat);
      pylon.position.set(side * 1.04, 1.62, 0);
      pylon.castShadow = true;
      this.shieldGateRoot.add(pylon);

      const trim = new THREE.Mesh(
        registry.track(new THREE.BoxGeometry(0.06, 2.86, 0.46)),
        goldTrimMat,
      );
      trim.position.set(side * 0.90, 1.62, 0);
      this.shieldGateRoot.add(trim);
    }

    const headerBeam = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.44, 0.30, 0.48)),
      gateMetalMat,
    );
    headerBeam.position.set(0, 3.20, 0);
    headerBeam.castShadow = true;
    this.shieldGateRoot.add(headerBeam);

    const gatePlaqueTex = buildGatePlaqueTexture(registry);
    const gatePlaqueMesh = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.32, 0.50, 0.08)),
      registry.track(new THREE.MeshBasicMaterial({ map: gatePlaqueTex })),
    );
    gatePlaqueMesh.position.set(0, 3.64, 0.04);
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

    // Sweeping Compliance Laser Scanner (crisp daylight-visible crimson scan plane + twin laser emitter bars + corner target beams)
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

    // 4 converging corner compliance laser beams targeting the intercepted capsule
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
    // 4. EMERALD INSTANT FINALITY SEAL CROWN (atop ECB Clearing Vault)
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
  }

  public update(
    snap: ClearingChoreographySnapshot,
    elapsedSec: number,
    _scratch: StageScratchPool,
  ): void {
    const off = snap.officer;

    // 1. Senior ECB Officer smooth anatomical animation
    this.torsoGroup.position.y = 0.88 + off.breathOffset;
    this.torsoGroup.rotation.y = off.torsoYaw;
    this.torsoGroup.rotation.x = off.torsoPitch;

    this.headGroup.rotation.y = off.headYaw;
    this.headGroup.rotation.x = off.headPitch;
    this.headGroup.rotation.z = off.headTilt;

    // Natural blink eyelid articulation (-0.82 wide open -> +0.33 closed)
    const lidAngle = -0.82 + off.blinkClose * 1.15;
    this.leftEyelid.rotation.x = lidAngle;
    this.rightEyelid.rotation.x = lidAngle;

    this.leftShoulderGroup.rotation.set(off.leftShoulderX, 0, off.leftShoulderZ);
    this.leftElbowGroup.rotation.set(off.leftElbowX, 0, 0);
    this.rightShoulderGroup.rotation.set(off.rightShoulderX, 0, off.rightShoulderZ);
    this.rightElbowGroup.rotation.set(off.rightElbowX, 0, 0);

    // Swap pre-rendered Console CanvasTexture strictly on phase change (0 per-frame redraw!)
    if (this.activeConsoleMode !== off.consoleScreenMode) {
      this.activeConsoleMode = off.consoleScreenMode;
      const nextTex = this.consoleTextures[this.activeConsoleMode];
      this.consoleScreenMat.map = nextTex;
      this.consoleScreenMat.emissiveMap = nextTex;
      this.consoleScreenMat.needsUpdate = true;
    }

    // Accent color synchronization across dais ring + console holographic fin
    if (snap.amlAlertIntensity > 0.5) {
      this.tmpColorA.copy(this.colCrimson);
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
    this.consoleHoloMat.opacity = 0.58 + Math.sin(elapsedSec * 3.1) * 0.14;

    // 2. Luminous Euro Liquidity Shuttles (pacs.008 capsules along interbank arches / netting conduits)
    const netMix = snap.nettingWeight;
    this.tmpColorB.copy(this.colCobalt).lerp(this.colGold, snap.shuttleGoldMix);
    this.tmpColorB.lerp(this.colEmerald, snap.shuttleEmeraldMix);

    for (let i = 0; i < this.shuttles.length; i++) {
      const st = this.shuttles[i];
      const u = (elapsedSec * st.baseRate * snap.shuttleSpeed + st.phaseOffset) % 1;
      const uNext = Math.min(0.999, u + 0.015);

      st.archCurve.getPoint(u, this.tmpArchPos);
      st.archCurve.getPoint(uNext, this.tmpArchNext);

      if (netMix > 0.005) {
        st.netCurve.getPoint(u, this.tmpNetPos);
        st.netCurve.getPoint(uNext, this.tmpNetNext);
        this.tmpArchPos.lerp(this.tmpNetPos, netMix);
        this.tmpArchNext.lerp(this.tmpNetNext, netMix);
      }

      st.mesh.position.copy(this.tmpArchPos);
      this.tmpLookTarget.copy(this.tmpArchNext);
      st.mesh.lookAt(this.tmpLookTarget);

      st.coreMat.color.copy(this.tmpColorB);
      st.coreMat.emissive.copy(this.tmpColorB);
      st.coreMat.emissiveIntensity = 0.85 + 0.45 * Math.sin(elapsedSec * 4.0 + i);
    }

    // 3. Sanctions / AML Compliance Shield Gate + Rotating Inspection Ring & Laser Scanner
    const alert = snap.amlAlertIntensity;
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

    // Laser scanner sweeps briskly across the intercepted crimson transfer capsule
    this.amlScannerGroup.position.y = 1.68 + snap.amlScannerSweep * 0.58;
    this.amlScannerSheetMat.opacity = 0.08 + alert * 0.42;
    this.amlScannerBeamMat.opacity = 0.14 + alert * 0.82;

    // Flagged Crimson Transfer Capsule approaches and locks inside the Shield Gate archway
    const capVisible = snap.flaggedCapsuleIntensity > 0.04;
    this.flaggedCapsuleGroup.visible = capVisible;
    if (capVisible) {
      const tPos = Math.max(0, Math.min(1, snap.flaggedCapsuleT));
      this.flaggedApproachCurve.getPoint(tPos, this.tmpArchPos);
      // Subtle containment tremor once trapped inside archway
      const tremor = tPos > 0.85 ? Math.sin(elapsedSec * 18.0) * 0.022 : 0;
      this.flaggedCapsuleGroup.position.set(
        this.tmpArchPos.x + tremor,
        this.tmpArchPos.y + Math.sin(elapsedSec * 4.5) * 0.04,
        this.tmpArchPos.z,
      );
      this.flaggedCapsuleGroup.rotation.y = Math.sin(elapsedSec * 3.0) * 0.14;
      const capScale = 0.4 + 0.6 * snap.flaggedCapsuleIntensity;
      this.flaggedCapsuleGroup.scale.setScalar(capScale);
      this.flaggedCoreMat.emissiveIntensity = 1.05 + 0.65 * Math.sin(elapsedSec * 8.0);
    }

    this.quarantineTetherMesh.visible = alert > 0.06;
    this.quarantineTetherMat.opacity = alert * (0.55 + 0.25 * Math.sin(elapsedSec * 7.0));

    // 4. Emerald Instant Finality Seal Crown illuminating the ECB Clearing Vault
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
