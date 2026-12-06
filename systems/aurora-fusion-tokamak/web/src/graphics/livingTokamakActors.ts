import * as THREE from "three";
import {
  getPhaseSpec,
  type TokamakActivityPhaseId,
  type TokamakDirectorSnapshot,
} from "../engines/tokamakActivityDirector";
import type { Locale } from "../i18n/translations";

export interface LivingTokamakActorsOptions {
  readonly lowCostTier: boolean;
}

export interface LivingActorsFrameContext {
  readonly snapshot: Readonly<TokamakDirectorSnapshot>;
  readonly energyGainQ: number;
  readonly coreTempKev: number;
  readonly toroidalFieldT: number;
  readonly safetyFactorQ95: number;
  readonly locale: Locale;
}

interface IonPulseBeamSpec {
  readonly start: THREE.Vector3;
  readonly end: THREE.Vector3;
  readonly dir: THREE.Vector3;
  readonly length: number;
}

const PACKETS_PER_BEAM = 8;
const TOTAL_ION_PACKETS = PACKETS_PER_BEAM * 2;
const ELM_FILAMENT_COUNT = 18;
const CROWN_BEACON_COUNT = 12;

// Platform world coordinates: front-left beside the 90 deg cutaway window,
// radius = 6.90m (clears 5.95m cryostat, 6.18m pedestal, 6.42m hazard ring & bottom HUD!)
const GALLERY_WORLD_POS = new THREE.Vector3(2.45, -0.88, 6.45);
const GALLERY_ROT_Y = 1.95; // +Z local faces 3/4 toward HERO cam; +X local points directly at Tokamak core!
const FLOOR_WORLD_Y = -3.35;

function createProceduralConsoleTexture(lowCostTier = false): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  texture: THREE.CanvasTexture;
} {
  const scale = lowCostTier ? 0.5 : 1.0;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(512 * scale);
  canvas.height = Math.round(256 * scale);
  const ctx = canvas.getContext("2d");
  if (ctx && scale !== 1.0) {
    ctx.scale(scale, scale);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return { canvas, ctx, texture };
}

function redrawConsoleCanvas(
  ctx: CanvasRenderingContext2D | null,
  texture: THREE.CanvasTexture,
  phaseId: TokamakActivityPhaseId,
  energyGainQ: number,
  coreTempKev: number,
  toroidalFieldT: number,
  safetyFactorQ95: number,
  locale: Locale,
): void {
  if (!ctx) return;
  const spec = getPhaseSpec(phaseId);
  const w = 512;
  const h = 256;

  // Deep obsidian-plum telemetry background
  ctx.fillStyle = "#0b0818";
  ctx.fillRect(0, 0, w, h);

  // Subtle diagnostic grid
  ctx.strokeStyle = "rgba(168, 117, 255, 0.16)";
  ctx.lineWidth = 1;
  for (let x = 32; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 32; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Outer glowing border
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Header strip
  ctx.fillStyle = "rgba(26, 19, 48, 0.94)";
  ctx.fillRect(6, 6, w - 12, 46);

  ctx.fillStyle = spec.accentHex;
  ctx.fillRect(16, 18, 12, 22);

  ctx.font = "bold 22px Consolas, monospace";
  ctx.fillStyle = "#f7f4ff";
  const headerText = locale === "vi" ? spec.consoleTagVi : spec.consoleTagEn;
  ctx.fillText(`PHASE ${spec.stepCode} | ${headerText}`, 38, 36);

  // Left card: Poloidal D-section magnetic equilibrium icon
  ctx.fillStyle = "rgba(16, 12, 34, 0.92)";
  ctx.fillRect(16, 64, 152, 174);
  ctx.strokeStyle = "rgba(38, 217, 232, 0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 64, 152, 174);

  const cx = 92;
  const cy = 148;
  for (let ring = 3; ring >= 1; ring--) {
    ctx.beginPath();
    const rx = ring * 16;
    const ry = ring * 24;
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle =
      ring === 1 ? "#ffd066" : ring === 2 ? spec.accentHex : "rgba(168, 117, 255, 0.72)";
    ctx.lineWidth = ring === 1 ? 3 : 2;
    ctx.stroke();
  }
  ctx.font = "bold 14px Consolas, monospace";
  ctx.fillStyle = "#7ceef8";
  ctx.fillText(`q95 = ${safetyFactorQ95.toFixed(2)}`, 42, 228);

  // Right upper metrics bar: Q-Factor, T_i, B_T
  const metricCards = [
    { label: "GAIN Q", val: energyGainQ.toFixed(1), col: "#34d399" },
    { label: "CORE Ti", val: `${Math.round(coreTempKev * 11.6)}M C`, col: "#ff7ab6" },
    { label: "FIELD Bt", val: `${toroidalFieldT.toFixed(1)} T`, col: "#38e8ff" },
  ];
  for (let i = 0; i < metricCards.length; i++) {
    const bx = 182 + i * 106;
    ctx.fillStyle = "rgba(20, 14, 40, 0.95)";
    ctx.fillRect(bx, 64, 98, 66);
    ctx.strokeStyle = "rgba(167, 139, 250, 0.36)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, 64, 98, 66);

    ctx.font = "bold 12px Consolas, monospace";
    ctx.fillStyle = "#b8aed6";
    ctx.fillText(metricCards[i].label, bx + 8, 84);

    ctx.font = "bold 20px Consolas, monospace";
    ctx.fillStyle = metricCards[i].col;
    ctx.fillText(metricCards[i].val, bx + 8, 114);
  }

  // Right lower oscilloscope: MHD / NBI / Q-lock waveform
  ctx.fillStyle = "rgba(14, 10, 28, 0.96)";
  ctx.fillRect(182, 142, 310, 96);
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(182, 142, 310, 96);

  // Waveform curve tailored to active phase
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const u = i / 60;
    const x = 190 + u * 294;
    let amp = 0;
    if (phaseId === "coil_charge") {
      amp = (1 - Math.exp(-u * 3.4)) * 24 + Math.sin(u * 18) * 3;
    } else if (phaseId === "nbi_heating") {
      amp = 10 + Math.sin(u * 26) * 16 + Math.cos(u * 11) * 10;
    } else if (phaseId === "elm_stabilize") {
      const decay = Math.exp(-u * 2.4);
      amp = Math.sin(u * 42) * 30 * decay;
    } else {
      amp = 18 + Math.sin(u * 14) * 5;
    }
    const y = 196 - amp;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Bottom bar label inside scope
  ctx.font = "bold 13px Consolas, monospace";
  ctx.fillStyle = "#d9d2f0";
  const scopeLabel =
    phaseId === "coil_charge"
      ? "SUPERCONDUCTING COIL RAMP: NOMINAL"
      : phaseId === "nbi_heating"
        ? "NBI-1 + NBI-2 INJECTION: 150M C PEAK"
        : phaseId === "elm_stabilize"
          ? "MHD ELM PERTURBATION: ACTIVE CLAMP"
          : "LAWSON IGNITION SEAL: Q > 10 LOCKED";
  ctx.fillText(scopeLabel, 192, 228);

  texture.needsUpdate = true;
}

/**
 * Wave 18 Living World & Interactive Actors Rig for Aurora Fusion Tokamak.
 * Zero THREE.PointLight, zero per-frame allocations, complete GPU disposal.
 */
export class LivingTokamakActorsRig {
  public readonly root = new THREE.Group();

  // Articulated Chief Plasma Physicist pivots
  private readonly physicistBodyPivot = new THREE.Group();
  private readonly physicistTorsoGroup = new THREE.Group();
  private readonly physicistHeadPivot = new THREE.Group();
  private readonly leftShoulderPivot = new THREE.Group();
  private readonly leftElbowPivot = new THREE.Group();
  private readonly rightShoulderPivot = new THREE.Group();
  private readonly rightElbowPivot = new THREE.Group();
  private readonly leftEyelid: THREE.Mesh;
  private readonly rightEyelid: THREE.Mesh;
  private readonly insigniaCoreMat: THREE.MeshBasicMaterial;
  private readonly deckEdgeMat: THREE.MeshBasicMaterial;

  // Procedural CanvasTexture Console Display
  private readonly consoleCtx: CanvasRenderingContext2D | null;
  private readonly consoleTexture: THREE.CanvasTexture;
  private lastConsoleKey = "";

  // Dual Tangential NBI Ion Beams & Instanced Pulse Packets
  private readonly beamSpecs: readonly IonPulseBeamSpec[];
  private readonly nbiCoreMeshes: THREE.Mesh[] = [];
  private readonly nbiHaloMeshes: THREE.Mesh[] = [];
  private readonly nbiCoreMat: THREE.MeshBasicMaterial;
  private readonly nbiHaloMat: THREE.MeshBasicMaterial;
  private readonly nbi2RingMat: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
  private readonly ionPacketInst: THREE.InstancedMesh;
  private readonly ionPacketMat: THREE.MeshBasicMaterial;

  // Autonomous Cryostat Magnetic-Flux Inspection Drone
  private readonly droneGroup = new THREE.Group();
  private readonly droneRotors: THREE.Mesh[] = [];
  private readonly droneScanCone: THREE.Mesh;
  private readonly droneScanConeMat: THREE.MeshBasicMaterial;
  private readonly droneScanRing: THREE.Mesh;
  private readonly droneScanRingMat: THREE.MeshBasicMaterial;
  private readonly droneEyeMat: THREE.MeshBasicMaterial;

  // MHD ELM Disruption Stabilizer Ring + Active Magnetic Feedback Arcs
  private readonly elmGroup = new THREE.Group();
  private readonly elmRingMat: THREE.MeshBasicMaterial;
  private readonly elmFilamentInst: THREE.InstancedMesh;
  private readonly elmFilamentMat: THREE.MeshBasicMaterial;
  private readonly elmFeedbackArcs: THREE.Mesh[] = [];
  private readonly elmFeedbackMat: THREE.MeshBasicMaterial;

  // Q > 10 Emerald-Gold Burning Plasma Crown Seal
  private readonly crownGroup = new THREE.Group();
  private readonly crownOuterRing: THREE.Mesh;
  private readonly crownInnerRing: THREE.Mesh;
  private readonly crownOuterMat: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
  private readonly crownInnerMat: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
  private readonly crownHaloMat: THREE.MeshBasicMaterial;
  private readonly crownBeaconInst: THREE.InstancedMesh;
  private readonly crownBeaconMat: THREE.MeshBasicMaterial;

  // Pre-allocated scratch math objects (ZERO per-frame heap allocations!)
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchTarget = new THREE.Vector3();
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchMat4 = new THREE.Matrix4();
  private readonly scratchAxisY = new THREE.Vector3(0, 1, 0);
  private readonly scratchAxisUp = new THREE.Vector3(0, 1, 0);
  private readonly scratchColorA = new THREE.Color();
  private readonly scratchColorB = new THREE.Color();

  private readonly disposables: Array<{ dispose(): void }> = [];
  private disposed = false;

  public constructor(options: LivingTokamakActorsOptions) {
    const lowCost = options.lowCostTier;
    const segScale = lowCost ? 0.68 : 1.0;
    const radial = (n: number) => Math.max(6, Math.round(n * segScale));

    // Wave 19A Adaptive Material Factory:
    // Full PBR IBL MeshStandardMaterial on real GPU; crisp low-JIT Phong/Lambert on SwiftShader.
    const makeMetalMat = (cfg: {
      color: number;
      emissive?: number;
      emissiveIntensity?: number;
      metalness: number;
      roughness: number;
      transparent?: boolean;
      opacity?: number;
      depthWrite?: boolean;
      shininess?: number;
      specular?: number;
    }): THREE.MeshStandardMaterial | THREE.MeshPhongMaterial => {
      if (lowCost) {
        return this.track(
          new THREE.MeshPhongMaterial({
            color: cfg.color,
            emissive: cfg.emissive ?? 0x000000,
            emissiveIntensity: cfg.emissiveIntensity ?? 1.0,
            specular: cfg.specular ?? 0x8ea4cc,
            shininess: cfg.shininess ?? Math.max(18, Math.round((1 - cfg.roughness) * 95)),
            transparent: cfg.transparent ?? false,
            opacity: cfg.opacity ?? 1.0,
            depthWrite: cfg.depthWrite ?? true,
          }),
        );
      }
      return this.track(
        new THREE.MeshStandardMaterial({
          color: cfg.color,
          emissive: cfg.emissive ?? 0x000000,
          emissiveIntensity: cfg.emissiveIntensity ?? 1.0,
          metalness: cfg.metalness,
          roughness: cfg.roughness,
          transparent: cfg.transparent ?? false,
          opacity: cfg.opacity ?? 1.0,
          depthWrite: cfg.depthWrite ?? true,
        }),
      );
    };

    const makeSoftMat = (cfg: {
      color: number;
      emissive?: number;
      emissiveIntensity?: number;
      roughness: number;
      metalness?: number;
    }): THREE.MeshStandardMaterial | THREE.MeshLambertMaterial => {
      if (lowCost) {
        return this.track(
          new THREE.MeshLambertMaterial({
            color: cfg.color,
            emissive: cfg.emissive ?? 0x000000,
            emissiveIntensity: cfg.emissiveIntensity ?? 1.0,
          }),
        );
      }
      return this.track(
        new THREE.MeshStandardMaterial({
          color: cfg.color,
          emissive: cfg.emissive ?? 0x000000,
          emissiveIntensity: cfg.emissiveIntensity ?? 1.0,
          roughness: cfg.roughness,
          metalness: cfg.metalness ?? 0.05,
        }),
      );
    };

    this.root.name = "LivingTokamakActorsRoot";

    // Shared architectural materials (NO PointLights — pure PBR/Phong + emissive accents)
    const darkTitaniumMat = makeMetalMat({
      color: 0x262238,
      metalness: 0.78,
      roughness: 0.36,
      specular: 0x625a86,
    });
    const brushedSilverMat = makeMetalMat({
      color: 0xaab4d4,
      metalness: 0.85,
      roughness: 0.24,
      specular: 0xdbe6ff,
    });
    const glassRailMat = makeMetalMat({
      color: 0x4dd2ff,
      emissive: 0x165e88,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.24,
      roughness: 0.14,
      metalness: 0.15,
      depthWrite: false,
      specular: 0x99ecff,
    });

    // =========================================================================
    // 1. ELEVATED REACTOR OBSERVATION GALLERY & ILLUMINATED MHD CONSOLE
    // =========================================================================
    const galleryGroup = new THREE.Group();
    galleryGroup.position.copy(GALLERY_WORLD_POS);
    galleryGroup.rotation.y = GALLERY_ROT_Y;
    this.root.add(galleryGroup);

    const deckWidth = 2.75;
    const deckDepth = 2.05;
    const deckThickness = 0.14;
    const stanchionHeight = GALLERY_WORLD_POS.y - FLOOR_WORLD_Y; // 2.30m down to floorDeck (-3.35)

    // Main mezzanine deck slab (top surface at local y = 0.0)
    const deckMesh = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(deckWidth, deckThickness, deckDepth)),
      darkTitaniumMat,
    );
    deckMesh.position.set(0.05, -deckThickness * 0.5, 0.08);
    deckMesh.receiveShadow = true;
    galleryGroup.add(deckMesh);

    // Subtle non-slip inner grate inlay
    const grateMat = makeMetalMat({
      color: 0x1a162b,
      metalness: 0.65,
      roughness: 0.52,
      specular: 0x453d64,
    });
    const deckGrate = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(deckWidth - 0.22, 0.02, deckDepth - 0.22)),
      grateMat,
    );
    deckGrate.position.set(0.05, 0.005, 0.08);
    galleryGroup.add(deckGrate);

    // Illuminated perimeter edge strip (reacts to active choreography phase)
    this.deckEdgeMat = this.track(new THREE.MeshBasicMaterial({ color: 0x26d9e8 }));
    const frontTrim = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(deckWidth + 0.04, 0.05, 0.04)),
      this.deckEdgeMat,
    );
    frontTrim.position.set(0.05, -0.05, 0.08 + deckDepth * 0.5);
    const leftTrim = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.04, 0.05, deckDepth + 0.04)),
      this.deckEdgeMat,
    );
    leftTrim.position.set(0.05 + deckWidth * 0.5, -0.05, 0.08);
    const rightTrim = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.04, 0.05, deckDepth + 0.04)),
      this.deckEdgeMat,
    );
    rightTrim.position.set(0.05 - deckWidth * 0.5, -0.05, 0.08);
    galleryGroup.add(frontTrim, leftTrim, rightTrim);

    // 4 Grounded Structural Support Columns + Anchor Footplates flush with floorDeck (batched InstancedMesh!)
    const colGeo = this.track(new THREE.CylinderGeometry(0.085, 0.105, stanchionHeight, 10));
    const footGeo = this.track(new THREE.CylinderGeometry(0.24, 0.28, 0.1, 12));
    const colOffsets: ReadonlyArray<readonly [number, number]> = [
      [-1.12, -0.76],
      [1.22, -0.76],
      [-1.12, 0.92],
      [1.22, 0.92],
    ];
    const colInst = new THREE.InstancedMesh(colGeo, darkTitaniumMat, colOffsets.length);
    const footInst = new THREE.InstancedMesh(footGeo, brushedSilverMat, colOffsets.length);
    this.scratchQuat.identity();
    this.scratchScale.set(1, 1, 1);
    for (let i = 0; i < colOffsets.length; i++) {
      const [cx, cz] = colOffsets[i];
      this.scratchPos.set(cx, -deckThickness - stanchionHeight * 0.5 + 0.07, cz);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      colInst.setMatrixAt(i, this.scratchMat4);
      this.scratchPos.set(cx, -stanchionHeight + 0.05, cz);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      footInst.setMatrixAt(i, this.scratchMat4);
    }
    colInst.instanceMatrix.needsUpdate = true;
    footInst.instanceMatrix.needsUpdate = true;
    galleryGroup.add(colInst, footInst);

    // Back & Tokamak-side Tempered Sapphire Glass Balustrade (batched InstancedMesh posts!)
    const postGeo = this.track(new THREE.CylinderGeometry(0.028, 0.028, 1.02, 8));
    const railPostCoords: ReadonlyArray<readonly [number, number]> = [
      [-1.22, -0.86],
      [0.05, -0.86],
      [1.34, -0.86],
      [1.34, 0.08],
      [1.34, 1.02],
    ];
    const postInst = new THREE.InstancedMesh(postGeo, brushedSilverMat, railPostCoords.length);
    for (let i = 0; i < railPostCoords.length; i++) {
      const [px, pz] = railPostCoords[i];
      this.scratchPos.set(px, 0.51, pz);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      postInst.setMatrixAt(i, this.scratchMat4);
    }
    postInst.instanceMatrix.needsUpdate = true;
    galleryGroup.add(postInst);
    const backRailBar = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.032, 0.032, 2.58, 8)),
      brushedSilverMat,
    );
    backRailBar.rotation.z = Math.PI / 2;
    backRailBar.position.set(0.06, 1.02, -0.86);
    const sideRailBar = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.032, 0.032, 1.9, 8)),
      brushedSilverMat,
    );
    sideRailBar.rotation.x = Math.PI / 2;
    sideRailBar.position.set(1.34, 1.02, 0.08);
    const backGlass = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(2.52, 0.84, 0.03)),
      glassRailMat,
    );
    backGlass.position.set(0.06, 0.52, -0.86);
    const sideGlass = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.03, 0.84, 1.84)),
      glassRailMat,
    );
    sideGlass.position.set(1.34, 0.52, 0.08);
    galleryGroup.add(backRailBar, sideRailBar, backGlass, sideGlass);

    // -------------------------------------------------------------------------
    // Illuminated Magnetic Confinement Console + Procedural CanvasTexture Screen
    // Placed on Physicist's front-left (+X, +Z) facing cleanly toward HERO camera!
    // -------------------------------------------------------------------------
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(0.68, 0.0, 0.46);
    consoleGroup.rotation.y = -0.26; // Crisp angle facing both Physicist & HERO camera!
    galleryGroup.add(consoleGroup);

    const consoleBase = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.16, 0.88, 0.56)),
      darkTitaniumMat,
    );
    consoleBase.position.set(0, 0.44, 0);
    consoleGroup.add(consoleBase);

    // Slanted illuminated touch-deck surface
    const deskTop = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.24, 0.08, 0.68)),
      brushedSilverMat,
    );
    deskTop.position.set(0, 0.9, 0.06);
    deskTop.rotation.x = 0.24;
    consoleGroup.add(deskTop);

    const keyPadMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x38e8ff }),
    );
    const keyPadMagentaMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0xf45d9b }),
    );
    for (let k = 0; k < 4; k++) {
      const strip = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.22, 0.018, 0.16)),
        k === 1 ? keyPadMagentaMat : keyPadMat,
      );
      strip.position.set(-0.38 + k * 0.25, 0.955, 0.14);
      strip.rotation.x = 0.24;
      consoleGroup.add(strip);
    }

    // Dual Display Monitor Hood + Crisp Procedural 512x256 CanvasTexture Screen
    const monitorFrame = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.28, 0.68, 0.07)),
      darkTitaniumMat,
    );
    monitorFrame.position.set(0, 1.32, -0.18);
    monitorFrame.rotation.x = -0.22;
    consoleGroup.add(monitorFrame);

    const monitorStalk = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.18, 0.36, 0.12)),
      brushedSilverMat,
    );
    monitorStalk.position.set(0, 1.0, -0.14);
    consoleGroup.add(monitorStalk);

    const { ctx: cCtx, texture: cTex } = createProceduralConsoleTexture(lowCost);
    this.consoleCtx = cCtx;
    this.consoleTexture = this.track(cTex);
    const screenMat = this.track(
      new THREE.MeshBasicMaterial({
        map: this.consoleTexture,
      }),
    );
    const screenMesh = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(1.18, 0.59)),
      screenMat,
    );
    screenMesh.position.set(0, 1.32, -0.14);
    screenMesh.rotation.x = -0.22;
    consoleGroup.add(screenMesh);

    // =========================================================================
    // 2. SCULPTED 3D CHIEF PLASMA PHYSICIST (Expressive Open Face, Back-Tilted Hair)
    // =========================================================================
    this.physicistBodyPivot.position.set(-0.24, 0.0, 0.04);
    // Gentle body angle slightly toward console & hero camera
    this.physicistBodyPivot.rotation.y = -0.14;
    galleryGroup.add(this.physicistBodyPivot);

    const skinMat = makeSoftMat({
      color: 0xf4c7a7,
      emissive: 0x452618,
      emissiveIntensity: 0.24,
      roughness: 0.46,
      metalness: 0.04,
    });
    const labCoatMat = makeSoftMat({
      color: 0xf0f4ff,
      emissive: 0x262c4a,
      emissiveIntensity: 0.28,
      roughness: 0.44,
      metalness: 0.08,
    });
    const indigoSuitMat = makeSoftMat({
      color: 0x221d46,
      emissive: 0x100d24,
      emissiveIntensity: 0.22,
      roughness: 0.52,
      metalness: 0.18,
    });
    const bootMat = makeMetalMat({
      color: 0x161428,
      roughness: 0.35,
      metalness: 0.45,
      specular: 0x404468,
    });
    const hairMat = makeMetalMat({
      color: 0x2a1b34,
      emissive: 0x100817,
      emissiveIntensity: 0.16,
      roughness: 0.38,
      metalness: 0.15,
      specular: 0x5c4272,
    });
    const goldBadgeMat = makeMetalMat({
      color: 0xffc857,
      emissive: 0xc27b14,
      emissiveIntensity: 0.45,
      metalness: 0.88,
      roughness: 0.22,
      specular: 0xffe49e,
    });

    // Boots & Tailored Indigo Trousers (grounded flush at y = 0.0!)
    const legGeo = this.track(new THREE.CylinderGeometry(0.086, 0.068, 0.88, radial(12)));
    const bootGeo = this.track(new THREE.BoxGeometry(0.145, 0.12, 0.26));
    const bootTrimMat = this.track(new THREE.MeshBasicMaterial({ color: 0x26d9e8 }));
    for (const side of [-1, 1] as const) {
      const lx = side * 0.125;
      const boot = new THREE.Mesh(bootGeo, bootMat);
      boot.position.set(lx, 0.06, 0.04);
      this.physicistBodyPivot.add(boot);

      const bootTrim = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.15, 0.025, 0.265)),
        bootTrimMat,
      );
      bootTrim.position.set(lx, 0.02, 0.04);
      this.physicistBodyPivot.add(bootTrim);

      const leg = new THREE.Mesh(legGeo, indigoSuitMat);
      leg.position.set(lx, 0.54, 0.0);
      this.physicistBodyPivot.add(leg);
    }

    // Upper Body / Torso Pivot (at hip y = 0.96 for smooth lean & natural breathing)
    this.physicistTorsoGroup.position.set(0, 0.96, 0);
    this.physicistBodyPivot.add(this.physicistTorsoGroup);

    // Inner Cadarache Indigo Turtleneck Tunic
    const tunicMesh = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.175, 0.165, 0.68, radial(14))),
      indigoSuitMat,
    );
    tunicMesh.scale.set(1.12, 1.0, 0.78);
    tunicMesh.position.set(0, 0.34, 0);
    this.physicistTorsoGroup.add(tunicMesh);

    // Crisp White-Indigo Fusion Lab Coat (open front V-frame showing indigo tunic + tailored flaps)
    const coatBack = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.205, 0.235, 0.84, radial(16), 1, false, Math.PI * 0.24, Math.PI * 1.52)),
      labCoatMat,
    );
    coatBack.scale.set(1.12, 1.0, 0.84);
    coatBack.position.set(0, 0.24, -0.01);
    this.physicistTorsoGroup.add(coatBack);

    // Left & right tailored white coat front lapels + indigo piping
    const coatFlapGeo = this.track(new THREE.BoxGeometry(0.16, 0.82, 0.06));
    const lapelPipeGeo = this.track(new THREE.BoxGeometry(0.024, 0.78, 0.068));
    for (const side of [-1, 1] as const) {
      const flap = new THREE.Mesh(coatFlapGeo, labCoatMat);
      flap.position.set(side * 0.135, 0.23, 0.138);
      flap.rotation.y = side * -0.14;
      this.physicistTorsoGroup.add(flap);

      const pipe = new THREE.Mesh(lapelPipeGeo, indigoSuitMat);
      pipe.position.set(side * 0.065, 0.24, 0.148);
      pipe.rotation.y = side * -0.14;
      this.physicistTorsoGroup.add(pipe);
    }

    // Crisp Sculpted Shoulder Yoke & High Collar
    const shoulderYoke = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.49, 0.14, 0.24)),
      labCoatMat,
    );
    shoulderYoke.position.set(0, 0.61, -0.01);
    this.physicistTorsoGroup.add(shoulderYoke);

    const collarRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.115, 0.032, 8, radial(16), Math.PI * 1.45)),
      labCoatMat,
    );
    collarRing.rotation.x = Math.PI / 2;
    collarRing.rotation.z = Math.PI * 0.78;
    collarRing.position.set(0, 0.69, -0.02);
    this.physicistTorsoGroup.add(collarRing);

    // Waist Utility Belt + Dosimeter Badge
    const beltMesh = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.195, 0.195, 0.06, radial(16))),
      indigoSuitMat,
    );
    beltMesh.scale.set(1.12, 1.0, 0.82);
    beltMesh.position.set(0, 0.12, 0);
    this.physicistTorsoGroup.add(beltMesh);

    // Golden Plasma Insignia Badge on Left Chest (+X side)
    const insigniaRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.044, 0.011, 8, 16)),
      goldBadgeMat,
    );
    insigniaRing.position.set(0.135, 0.51, 0.178);
    insigniaRing.rotation.y = -0.12;
    this.physicistTorsoGroup.add(insigniaRing);

    this.insigniaCoreMat = this.track(new THREE.MeshBasicMaterial({ color: 0xf45d9b }));
    const insigniaCore = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.024, 10, 8)),
      this.insigniaCoreMat,
    );
    insigniaCore.position.set(0.135, 0.51, 0.184);
    this.physicistTorsoGroup.add(insigniaCore);

    const namePlate = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.095, 0.028, 0.014)),
      goldBadgeMat,
    );
    namePlate.position.set(-0.135, 0.5, 0.175);
    namePlate.rotation.y = 0.12;
    this.physicistTorsoGroup.add(namePlate);

    // -------------------------------------------------------------------------
    // Neck & Sculpted Expressive Head Pivot (y = 0.70 relative to torso -> 1.66 above deck!)
    // -------------------------------------------------------------------------
    const neckMesh = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.072, 0.082, 0.13, radial(12))),
      skinMat,
    );
    neckMesh.position.set(0, 0.72, 0.01);
    this.physicistTorsoGroup.add(neckMesh);

    this.physicistHeadPivot.position.set(0, 0.76, 0.01);
    this.physicistTorsoGroup.add(this.physicistHeadPivot);

    // Head cranium centered at local y = 0.19 (total world height ~ 2.15 above deck!)
    const headCenterY = 0.19;
    const headMesh = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.195, radial(22), radial(18))),
      skinMat,
    );
    headMesh.scale.set(0.95, 1.07, 0.98);
    headMesh.position.set(0, headCenterY, 0);
    this.physicistHeadPivot.add(headMesh);

    // Ears + sleek cyan comms headset mic
    const earGeo = this.track(new THREE.SphereGeometry(0.036, 10, 8));
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.55, 1.0, 0.8);
      ear.position.set(side * 0.184, headCenterY - 0.005, -0.01);
      this.physicistHeadPivot.add(ear);
    }
    const commsPod = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 8)),
      brushedSilverMat,
    );
    commsPod.rotation.z = Math.PI / 2;
    commsPod.position.set(-0.205, headCenterY - 0.01, -0.005);
    this.physicistHeadPivot.add(commsPod);

    // 3D Expressive Eyes (White Sclera + Rich Sapphire-Espresso Iris + Pupil + Bright White Catchlight!)
    const scleraMat = makeSoftMat({
      color: 0xffffff,
      emissive: 0xdbe7ff,
      emissiveIntensity: 0.42,
      roughness: 0.18,
    });
    const irisMat = makeSoftMat({
      color: 0x263f73,
      emissive: 0x162b54,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    const pupilMat = this.track(new THREE.MeshBasicMaterial({ color: 0x090b12 }));
    const catchlightMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const browMat = makeSoftMat({ color: 0x24162b, roughness: 0.65 });

    const scleraGeo = this.track(new THREE.SphereGeometry(0.032, 12, 10));
    const irisGeo = this.track(new THREE.SphereGeometry(0.02, 10, 8));
    const pupilGeo = this.track(new THREE.SphereGeometry(0.011, 8, 8));
    const catchGeo = this.track(new THREE.SphereGeometry(0.0065, 8, 6));
    const eyelidGeo = this.track(
      new THREE.SphereGeometry(0.0345, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    );
    const browGeo = this.track(new THREE.TorusGeometry(0.038, 0.0072, 6, 12, Math.PI * 0.72));

    const buildEye = (side: -1 | 1): THREE.Mesh => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.068, headCenterY + 0.018, 0.168);

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.06, 0.94, 0.56);
      eyeGroup.add(sclera);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.scale.set(1.0, 1.0, 0.48);
      iris.position.set(0, 0, 0.015);
      eyeGroup.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.scale.set(1.0, 1.0, 0.45);
      pupil.position.set(0, 0, 0.02);
      eyeGroup.add(pupil);

      const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
      catchlight.position.set(0.008, 0.009, 0.024);
      eyeGroup.add(catchlight);

      const eyelid = new THREE.Mesh(eyelidGeo, skinMat);
      eyelid.scale.set(1.08, 0.05, 0.62); // Open by default!
      eyelid.position.set(0, 0.028, 0.003);
      eyeGroup.add(eyelid);

      const brow = new THREE.Mesh(browGeo, browMat);
      brow.position.set(0, 0.044, 0.005);
      brow.rotation.z = Math.PI * 0.14 + side * -0.06;
      eyeGroup.add(brow);

      this.physicistHeadPivot.add(eyeGroup);
      return eyelid;
    };

    this.leftEyelid = buildEye(1);
    this.rightEyelid = buildEye(-1);

    // Sculpted Nose
    const noseTip = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.017, 10, 8)),
      skinMat,
    );
    noseTip.scale.set(0.85, 1.05, 1.0);
    noseTip.position.set(0, headCenterY - 0.014, 0.194);
    this.physicistHeadPivot.add(noseTip);

    // Bright Warm Expressive Smile (U-curve turned upward cleanly above chin!)
    const lipMat = makeSoftMat({
      color: 0xe86b7a,
      emissive: 0x8a2838,
      emissiveIntensity: 0.48,
      roughness: 0.32,
    });
    const smileArc = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.032, 0.0072, 8, 16, Math.PI * 0.78)),
      lipMat,
    );
    smileArc.position.set(0, headCenterY - 0.044, 0.175);
    smileArc.rotation.z = Math.PI * 1.11; // Opens upward into a bright friendly smile!
    this.physicistHeadPivot.add(smileArc);

    const teethGlow = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.032, 0.009, 0.01)),
      catchlightMat,
    );
    teethGlow.position.set(0, headCenterY - 0.064, 0.176);
    this.physicistHeadPivot.add(teethGlow);

    // Protective Sapphire Laser-Safety Eyewear (ultra-clear translucent lenses — eyes shine through!)
    const safetyLensMat = makeMetalMat({
      color: 0x38d0ff,
      emissive: 0x1890e8,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.24,
      roughness: 0.1,
      metalness: 0.2,
      depthWrite: false,
      specular: 0x99ecff,
    });
    const sapphireRimMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x56dcff }),
    );
    const eyewearGroup = new THREE.Group();
    eyewearGroup.position.set(0, headCenterY + 0.018, 0.205);
    const lensGeo = this.track(new THREE.BoxGeometry(0.095, 0.056, 0.012));
    for (const side of [-1, 1] as const) {
      const lens = new THREE.Mesh(lensGeo, safetyLensMat);
      lens.position.set(side * 0.068, 0, 0);
      lens.rotation.y = side * -0.14;
      eyewearGroup.add(lens);

      const topRim = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.104, 0.011, 0.016)),
        sapphireRimMat,
      );
      topRim.position.set(side * 0.068, 0.031, 0.002);
      topRim.rotation.y = side * -0.14;
      eyewearGroup.add(topRim);

      const bottomRim = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.096, 0.007, 0.014)),
        brushedSilverMat,
      );
      bottomRim.position.set(side * 0.068, -0.029, 0.002);
      bottomRim.rotation.y = side * -0.14;
      eyewearGroup.add(bottomRim);

      const templeArm = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.01, 0.012, 0.21)),
        brushedSilverMat,
      );
      templeArm.position.set(side * 0.165, 0.018, -0.105);
      templeArm.rotation.y = side * -0.18;
      eyewearGroup.add(templeArm);
    }
    const bridgeBar = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.048, 0.011, 0.014)),
      brushedSilverMat,
    );
    bridgeBar.position.set(0, 0.018, 0.006);
    eyewearGroup.add(bridgeBar);
    this.physicistHeadPivot.add(eyewearGroup);

    // Hair Cap — STRICTLY BACK-TILTED (thetaLength <= 0.46*PI, rotation.x = -0.62, z = -0.055)
    // Mathematically guarantees 100% open bright forehead, eyebrows, eyes & smiling face!
    const hairCap = new THREE.Mesh(
      this.track(
        new THREE.SphereGeometry(0.212, radial(20), radial(14), 0, Math.PI * 2, 0, Math.PI * 0.46),
      ),
      hairMat,
    );
    hairCap.position.set(0, headCenterY + 0.025, -0.055);
    hairCap.rotation.x = -0.62;
    this.physicistHeadPivot.add(hairCap);

    // Rear hair mass & sleek sculpted chignon bun (strictly behind head, z <= -0.14)
    const rearHair = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.175, radial(16), radial(12))),
      hairMat,
    );
    rearHair.scale.set(0.98, 0.96, 0.78);
    rearHair.position.set(0, headCenterY + 0.01, -0.095);
    this.physicistHeadPivot.add(rearHair);

    const hairBun = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.092, radial(14), radial(10))),
      hairMat,
    );
    hairBun.position.set(0, headCenterY - 0.015, -0.235);
    this.physicistHeadPivot.add(hairBun);

    const hairClip = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.072, 0.012, 6, 14)),
      goldBadgeMat,
    );
    hairClip.position.set(0, headCenterY - 0.015, -0.195);
    this.physicistHeadPivot.add(hairClip);

    // -------------------------------------------------------------------------
    // Articulated Left (+X, toward Tokamak & Console) and Right (-X) Arms
    // -------------------------------------------------------------------------
    const upperArmGeo = this.track(new THREE.CylinderGeometry(0.062, 0.054, 0.34, radial(10)));
    const forearmGeo = this.track(new THREE.CylinderGeometry(0.052, 0.044, 0.32, radial(10)));
    const cuffGeo = this.track(new THREE.CylinderGeometry(0.052, 0.05, 0.055, radial(10)));
    const handGeo = this.track(new THREE.SphereGeometry(0.05, 10, 8));

    const buildArm = (
      side: -1 | 1,
      shoulderPivot: THREE.Group,
      elbowPivot: THREE.Group,
    ) => {
      shoulderPivot.position.set(side * 0.255, 0.6, 0.0);
      this.physicistTorsoGroup.add(shoulderPivot);

      const shoulderCap = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(0.068, 10, 8)),
        labCoatMat,
      );
      shoulderPivot.add(shoulderCap);

      const upperArm = new THREE.Mesh(upperArmGeo, labCoatMat);
      upperArm.position.set(0, -0.17, 0);
      shoulderPivot.add(upperArm);

      elbowPivot.position.set(0, -0.34, 0);
      shoulderPivot.add(elbowPivot);

      const forearm = new THREE.Mesh(forearmGeo, labCoatMat);
      forearm.position.set(0, -0.16, 0);
      elbowPivot.add(forearm);

      const cuff = new THREE.Mesh(cuffGeo, indigoSuitMat);
      cuff.position.set(0, -0.31, 0);
      elbowPivot.add(cuff);

      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.scale.set(0.85, 1.15, 0.68);
      hand.position.set(0, -0.37, 0.015);
      elbowPivot.add(hand);
    };

    buildArm(1, this.leftShoulderPivot, this.leftElbowPivot);
    buildArm(-1, this.rightShoulderPivot, this.rightElbowPivot);

    // Compact Luminous Handheld Fusion Diagnostic Tablet in Right Hand!
    const tabletFrame = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.24, 0.17, 0.02)),
      darkTitaniumMat,
    );
    tabletFrame.position.set(0.03, -0.37, 0.08);
    tabletFrame.rotation.x = -0.75;
    this.rightElbowPivot.add(tabletFrame);
    const tabletScreen = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(0.21, 0.14)),
      this.deckEdgeMat,
    );
    tabletScreen.position.set(0.03, -0.362, 0.088);
    tabletScreen.rotation.x = -0.75;
    this.rightElbowPivot.add(tabletScreen);

    // =========================================================================
    // 3. DUAL TANGENTIAL NBI-2 INJECTOR & SUPERHEATED D-T ION BEAMS + PACKETS
    // =========================================================================
    const nbi2Phi = (-62 * Math.PI) / 180;
    const nbi2Group = new THREE.Group();
    nbi2Group.rotation.y = -nbi2Phi;
    this.root.add(nbi2Group);

    const nbi2Flange = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.36, 1.48, 1.38)),
      darkTitaniumMat,
    );
    nbi2Flange.position.set(5.96, 0.05, 0);
    nbi2Group.add(nbi2Flange);

    const nbi2Duct = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(2.55, 1.12, 1.02)),
      brushedSilverMat,
    );
    nbi2Duct.position.set(7.24, 0.05, 0);
    nbi2Group.add(nbi2Duct);

    // Grounded support leg meeting floorDeck at y = -3.35
    const nbi2Leg = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.46, 2.86, 0.84)),
      darkTitaniumMat,
    );
    nbi2Leg.position.set(7.72, -1.92, 0);
    nbi2Group.add(nbi2Leg);

    this.nbi2RingMat = makeMetalMat({
      color: 0xff8c38,
      emissive: 0xf45d9b,
      emissiveIntensity: 1.1,
      roughness: 0.25,
      metalness: 0.5,
      specular: 0xffc690,
    });
    const accRingGeo = this.track(new THREE.TorusGeometry(0.66, 0.048, 6, 18));
    accRingGeo.rotateY(Math.PI / 2);
    const accRingXs = [6.35, 7.25, 8.15];
    const accRingInst = new THREE.InstancedMesh(accRingGeo, this.nbi2RingMat, accRingXs.length);
    this.scratchQuat.identity();
    this.scratchScale.set(1, 1, 1);
    for (let i = 0; i < accRingXs.length; i++) {
      this.scratchPos.set(accRingXs[i], 0.05, 0);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      accRingInst.setMatrixAt(i, this.scratchMat4);
    }
    accRingInst.instanceMatrix.needsUpdate = true;
    nbi2Group.add(accRingInst);

    // Dual Tangential Superheated D-T Ion Beam Paths into the open cutaway plasma core
    const buildBeamSpec = (start: THREE.Vector3, end: THREE.Vector3): IonPulseBeamSpec => {
      const dir = new THREE.Vector3().subVectors(end, start);
      const length = dir.length();
      dir.normalize();
      return { start, end, dir, length };
    };

    this.beamSpecs = [
      // Beam 1 from existing NBI-1 (phi=114 deg) tangentially into left-front burning plasma
      buildBeamSpec(new THREE.Vector3(-2.35, 0.05, 5.25), new THREE.Vector3(1.65, 0.05, 2.72)),
      // Beam 2 from new NBI-2 (phi=-62 deg) tangentially into right-front burning plasma
      buildBeamSpec(new THREE.Vector3(2.68, 0.05, -5.02), new THREE.Vector3(3.05, 0.05, 0.92)),
    ];

    this.nbiCoreMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xffd86b,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.nbiHaloMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xff4596,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );

    const beamUnitQuat = new THREE.Quaternion();
    for (const bSpec of this.beamSpecs) {
      const mid = new THREE.Vector3().addVectors(bSpec.start, bSpec.end).multiplyScalar(0.5);
      beamUnitQuat.setFromUnitVectors(this.scratchAxisY, bSpec.dir);

      const coreCyl = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.085, 0.14, bSpec.length, radial(12), 1, true)),
        this.nbiCoreMat,
      );
      coreCyl.position.copy(mid);
      coreCyl.quaternion.copy(beamUnitQuat);
      this.root.add(coreCyl);
      this.nbiCoreMeshes.push(coreCyl);

      const haloCyl = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.22, 0.38, bSpec.length, radial(14), 1, true)),
        this.nbiHaloMat,
      );
      haloCyl.position.copy(mid);
      haloCyl.quaternion.copy(beamUnitQuat);
      this.root.add(haloCyl);
      this.nbiHaloMeshes.push(haloCyl);
    }

    // 16 Instanced Glowing D-T Ion Pulse Packets racing into the plasma core (1 draw call!)
    this.ionPacketMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xffe48a,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const packetGeo = this.track(new THREE.CapsuleGeometry(0.095, 0.42, 4, 8));
    this.ionPacketInst = new THREE.InstancedMesh(packetGeo, this.ionPacketMat, TOTAL_ION_PACKETS);
    this.ionPacketInst.frustumCulled = false;
    this.root.add(this.ionPacketInst);

    // =========================================================================
    // 4. AUTONOMOUS CRYOSTAT MAGNETIC-FLUX INSPECTION DRONE
    // =========================================================================
    this.root.add(this.droneGroup);

    const droneChassis = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.28, 0.34, 0.18, 8)),
      brushedSilverMat,
    );
    this.droneGroup.add(droneChassis);

    const droneDome = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      darkTitaniumMat,
    );
    droneDome.position.y = 0.08;
    this.droneGroup.add(droneDome);

    this.droneEyeMat = this.track(new THREE.MeshBasicMaterial({ color: 0x38f2ff }));
    const droneEye = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.09, 10, 8)),
      this.droneEyeMat,
    );
    droneEye.position.set(0, -0.02, 0.28);
    this.droneGroup.add(droneEye);

    const rotorRingMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x26d9e8,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const armGeo = this.track(new THREE.BoxGeometry(0.38, 0.045, 0.065));
    const ductGeo = this.track(new THREE.TorusGeometry(0.16, 0.026, 6, 14));
    ductGeo.rotateX(Math.PI / 2);
    const thrusterGeo = this.track(new THREE.TorusGeometry(0.135, 0.016, 6, 12));
    thrusterGeo.rotateX(Math.PI / 2);
    const bladeGeo = this.track(new THREE.BoxGeometry(0.26, 0.015, 0.04));

    const armInst = new THREE.InstancedMesh(armGeo, darkTitaniumMat, 4);
    const ductInst = new THREE.InstancedMesh(ductGeo, brushedSilverMat, 4);
    const thrusterInst = new THREE.InstancedMesh(thrusterGeo, rotorRingMat, 4);
    this.scratchScale.set(1, 1, 1);

    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      this.scratchPos.set(Math.cos(ang) * 0.34, 0.01, Math.sin(ang) * 0.34);
      this.scratchQuat.setFromAxisAngle(this.scratchAxisY, -ang);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      armInst.setMatrixAt(i, this.scratchMat4);

      this.scratchQuat.identity();
      this.scratchPos.set(Math.cos(ang) * 0.52, 0.02, Math.sin(ang) * 0.52);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      ductInst.setMatrixAt(i, this.scratchMat4);

      this.scratchPos.set(Math.cos(ang) * 0.52, -0.01, Math.sin(ang) * 0.52);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      thrusterInst.setMatrixAt(i, this.scratchMat4);

      const blade = new THREE.Mesh(bladeGeo, rotorRingMat);
      blade.position.set(Math.cos(ang) * 0.52, 0.03, Math.sin(ang) * 0.52);
      this.droneGroup.add(blade);
      this.droneRotors.push(blade);
    }
    armInst.instanceMatrix.needsUpdate = true;
    ductInst.instanceMatrix.needsUpdate = true;
    thrusterInst.instanceMatrix.needsUpdate = true;
    this.droneGroup.add(armInst, ductInst, thrusterInst);

    // Translucent Cyan Magnetic-Flux Diagnostic Scan Cone projecting forward-down (+Z local)
    this.droneScanConeMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x26e8ff,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const coneGeo = this.track(new THREE.ConeGeometry(0.88, 2.75, radial(16), 1, true));
    // Apex at (0,0,0), base projecting along +Z
    coneGeo.translate(0, -1.375, 0);
    coneGeo.rotateX(-Math.PI / 2);
    this.droneScanCone = new THREE.Mesh(coneGeo, this.droneScanConeMat);
    this.droneScanCone.position.set(0, -0.02, 0.3);
    this.droneGroup.add(this.droneScanCone);

    this.droneScanRingMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x6cf6ff,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.droneScanRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.56, 0.022, 6, 20)),
      this.droneScanRingMat,
    );
    this.droneScanRing.position.set(0, -0.02, 1.95);
    this.droneGroup.add(this.droneScanRing);

    // =========================================================================
    // 5. MHD ELM DISRUPTION STABILIZER RING & ACTIVE MAGNETIC FEEDBACK ARCS
    // =========================================================================
    this.root.add(this.elmGroup);

    this.elmRingMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xff8c38,
        transparent: true,
        opacity: 0.15,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const elmMainRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(4.36, 0.048, 8, radial(48))),
      this.elmRingMat,
    );
    elmMainRing.rotation.x = Math.PI / 2;
    this.elmGroup.add(elmMainRing);

    for (const cy of [-1.86, 1.86]) {
      const collar = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(3.45, 0.036, 6, radial(40))),
        this.elmRingMat,
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = cy;
      this.elmGroup.add(collar);
    }

    // 18 Instanced Amber ELM Warning Filament Spikes around outboard plasma midplane
    this.elmFilamentMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xffa030,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const filamentGeo = this.track(new THREE.ConeGeometry(0.11, 0.72, 6));
    filamentGeo.rotateZ(-Math.PI / 2); // Tip points radially outward along +X
    this.elmFilamentInst = new THREE.InstancedMesh(
      filamentGeo,
      this.elmFilamentMat,
      ELM_FILAMENT_COUNT,
    );
    this.elmFilamentInst.frustumCulled = false;
    this.elmGroup.add(this.elmFilamentInst);

    // 6 Cyan Active Magnetic Feedback Arcs clamping the ELM ring inward
    this.elmFeedbackMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x26f0e8,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const arcGeo = this.track(new THREE.TorusGeometry(0.68, 0.036, 6, 16, Math.PI * 0.85));
    for (let i = 0; i < 6; i++) {
      const phi = (i / 6) * Math.PI * 2 + 0.32;
      const arc = new THREE.Mesh(arcGeo, this.elmFeedbackMat);
      arc.position.set(Math.cos(phi) * 4.52, 0, Math.sin(phi) * 4.52);
      arc.rotation.y = -phi + Math.PI / 2;
      this.elmGroup.add(arc);
      this.elmFeedbackArcs.push(arc);
    }

    // =========================================================================
    // 6. Q > 10 EMERALD-GOLD BURNING PLASMA CROWN SEAL (y = +3.55 above lid!)
    // =========================================================================
    this.crownGroup.position.set(0, 3.55, 0);
    this.root.add(this.crownGroup);

    this.crownOuterMat = makeMetalMat({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.25,
      metalness: 0.82,
      roughness: 0.2,
      transparent: true,
      opacity: 0.25,
      specular: 0x99ffd8,
    });
    this.crownInnerMat = makeMetalMat({
      color: 0xffd166,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      metalness: 0.88,
      roughness: 0.18,
      transparent: true,
      opacity: 0.28,
      specular: 0xffe8a6,
    });
    this.crownOuterRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(3.15, 0.072, 8, radial(48))),
      this.crownOuterMat,
    );
    this.crownOuterRing.rotation.x = Math.PI / 2;
    this.crownGroup.add(this.crownOuterRing);

    this.crownInnerRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(2.15, 0.056, 8, radial(40))),
      this.crownInnerMat,
    );
    this.crownInnerRing.rotation.x = Math.PI / 2;
    this.crownInnerRing.position.y = 0.22;
    this.crownGroup.add(this.crownInnerRing);

    // Shimmering Vertical Emerald-Gold Alpha Ignition Halo
    this.crownHaloMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x45f2b0,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const crownHalo = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(2.95, 3.28, 0.92, radial(36), 1, true)),
      this.crownHaloMat,
    );
    crownHalo.position.y = 0.26;
    this.crownGroup.add(crownHalo);

    // 12 Instanced Emerald-Gold Harmonic Ignition Lock Beacons (1 draw call!)
    this.crownBeaconMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xffdf7a,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const beaconGeo = this.track(new THREE.OctahedronGeometry(0.16, 0));
    this.crownBeaconInst = new THREE.InstancedMesh(
      beaconGeo,
      this.crownBeaconMat,
      CROWN_BEACON_COUNT,
    );
    this.crownBeaconInst.frustumCulled = false;
    this.crownGroup.add(this.crownBeaconInst);
  }

  private track<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  /**
   * Mutates all Living World actor transforms & emissives in-place (ZERO per-frame heap allocations!).
   */
  public update(ctx: LivingActorsFrameContext): void {
    if (this.disposed) return;
    const s = ctx.snapshot;
    const t = s.totalTimeSec;
    const spec = getPhaseSpec(s.activePhase);

    // 1. Update Procedural CanvasTexture Console ONLY when phase/locale/Q bucket changes
    const qBucket = Math.round(ctx.energyGainQ * 5);
    const tBucket = Math.round(ctx.coreTempKev * 2);
    const consoleKey = `${s.activePhase}|${ctx.locale}|${qBucket}|${tBucket}`;
    if (consoleKey !== this.lastConsoleKey) {
      this.lastConsoleKey = consoleKey;
      redrawConsoleCanvas(
        this.consoleCtx,
        this.consoleTexture,
        s.activePhase,
        ctx.energyGainQ,
        ctx.coreTempKev,
        ctx.toroidalFieldT,
        ctx.safetyFactorQ95,
        ctx.locale,
      );
    }

    // Accent strip & Physicist golden plasma insignia glow match active phase
    this.deckEdgeMat.color.set(spec.accentHex);
    this.insigniaCoreMat.color.set(spec.accentHex);

    // 2. Chief Plasma Physicist Articulation, Natural Breathing & Periodic Blinking
    const breath = Math.sin(s.physicistBreathPhase);
    this.physicistTorsoGroup.scale.set(1 + breath * 0.012, 1 + breath * 0.014, 1 + breath * 0.015);
    this.physicistTorsoGroup.rotation.x = s.physicistTorsoLean;
    this.physicistTorsoGroup.rotation.z = Math.sin(t * 0.85) * 0.02;

    this.physicistHeadPivot.rotation.y = s.physicistHeadYaw;
    this.physicistHeadPivot.rotation.x = s.physicistHeadPitch;

    // Eyelids stay open (>95% of time), smooth brief blink without distorting face
    const blinkScaleY = 0.05 + s.physicistBlinkAmount * 0.95;
    this.leftEyelid.scale.y = blinkScaleY;
    this.rightEyelid.scale.y = blinkScaleY;

    // Left Arm (+X side, reaching console in Phase 1 / lifting high pointing at Tokamak Core in Phases 2 & 4!)
    this.leftShoulderPivot.rotation.x = -0.3 - s.physicistLeftArmRaise * 1.48;
    this.leftShoulderPivot.rotation.z = 0.14 + s.physicistLeftArmSweep * 1.15;
    this.leftElbowPivot.rotation.x = -0.62 + s.physicistLeftArmRaise * 0.52;

    // Right Arm (-X side, presenting illuminated fusion diagnostic tablet / engaging controls)
    const typingOsc = Math.sin(t * 5.2) * 0.04 * s.physicistRightArmConsole;
    this.rightShoulderPivot.rotation.x = -0.45 - s.physicistRightArmConsole * 0.52 + typingOsc;
    this.rightShoulderPivot.rotation.z = -0.14 - s.physicistRightArmConsole * 0.12;
    this.rightElbowPivot.rotation.x = -0.82 - s.physicistRightArmConsole * 0.32;

    // 3. Dual Tangential NBI Superheated D-T Ion Beams & Instanced Pulse Packets
    const nbi = s.nbiBeamPower;
    const beamPulse = 0.85 + 0.15 * Math.sin(t * 9.5);
    this.nbiCoreMat.opacity = (0.04 + nbi * 0.92) * beamPulse;
    this.nbiHaloMat.opacity = (0.02 + nbi * 0.62) * beamPulse;
    this.nbi2RingMat.emissiveIntensity = 0.35 + nbi * 2.1;

    const beamRadiusScale = 0.42 + nbi * 1.12;
    for (let i = 0; i < this.nbiCoreMeshes.length; i++) {
      this.nbiCoreMeshes[i].scale.set(beamRadiusScale, 1, beamRadiusScale);
      this.nbiHaloMeshes[i].scale.set(beamRadiusScale * 1.24, 1, beamRadiusScale * 1.24);
    }

    this.ionPacketMat.opacity = Math.min(1.0, 0.04 + nbi * 0.98);
    let instIdx = 0;
    for (let b = 0; b < this.beamSpecs.length; b++) {
      const bSpec = this.beamSpecs[b];
      this.scratchQuat.setFromUnitVectors(this.scratchAxisY, bSpec.dir);
      for (let p = 0; p < PACKETS_PER_BEAM; p++) {
        const u = (s.pulsePacketPhase + p / PACKETS_PER_BEAM + b * 0.37) % 1.0;
        this.scratchPos.copy(bSpec.start).lerp(bSpec.end, u);
        // Enlarge packets gracefully in the center of the beam and fade at endpoints
        const envelope = Math.sin(u * Math.PI);
        const sc = (0.35 + nbi * 1.15) * (0.4 + 0.75 * envelope);
        this.scratchScale.set(sc, sc * 1.25, sc);
        this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
        this.ionPacketInst.setMatrixAt(instIdx++, this.scratchMat4);
      }
    }
    this.ionPacketInst.instanceMatrix.needsUpdate = true;

    // 4. Autonomous Cryostat Magnetic-Flux Inspection Drone
    const cosPhi = Math.cos(s.droneOrbitPhi);
    const sinPhi = Math.sin(s.droneOrbitPhi);
    this.droneGroup.position.set(
      cosPhi * s.droneOrbitRadius,
      s.droneAltitudeY,
      sinPhi * s.droneOrbitRadius,
    );
    // Point drone nose & cyan diagnostic scan cone directly onto toroidal TF coils / plasma core
    this.scratchTarget.set(cosPhi * 3.15, 0.35, sinPhi * 3.15);
    this.droneGroup.lookAt(this.scratchTarget);

    for (let i = 0; i < this.droneRotors.length; i++) {
      this.droneRotors[i].rotation.y = i % 2 === 0 ? s.droneRotorAngle : -s.droneRotorAngle;
    }
    const scanPulse = 0.8 + 0.2 * Math.sin(t * 7.2);
    this.droneScanConeMat.opacity = (0.1 + s.droneScanIntensity * 0.24) * scanPulse;
    this.droneScanRingMat.opacity = (0.25 + s.droneScanIntensity * 0.65) * scanPulse;
    const scanSlide = 1.05 + ((t * 0.85) % 1.0) * 1.65;
    this.droneScanRing.position.z = scanSlide;
    const ringSc = 0.45 + (scanSlide / 2.75) * 0.9;
    this.droneScanRing.scale.set(ringSc, ringSc, 1);

    // Shift drone diagnostic beam hue cleanly per phase (cyan -> gold-cyan -> amber-cyan -> emerald)
    if (s.activePhase === "ignition_q10") {
      this.droneScanConeMat.color.setHex(0x34f5a8);
      this.droneScanRingMat.color.setHex(0xffdf7a);
      this.droneEyeMat.color.setHex(0x34f5a8);
    } else if (s.activePhase === "elm_stabilize") {
      this.droneScanConeMat.color.setHex(0xffb44c);
      this.droneScanRingMat.color.setHex(0x26f0e8);
      this.droneEyeMat.color.setHex(0xffa438);
    } else {
      this.droneScanConeMat.color.setHex(0x26e8ff);
      this.droneScanRingMat.color.setHex(0x78f6ff);
      this.droneEyeMat.color.setHex(0x38f2ff);
    }

    // 5. MHD ELM Disruption Stabilizer Ring & Active Magnetic Feedback Clamp
    const elm = s.elmAlertLevel;
    const clamp = s.elmFeedbackClamp;
    this.elmRingMat.opacity = 0.08 + elm * 0.72 + s.coilChargeGlow * 0.16;
    this.scratchColorA.setHex(0x26d9e8);
    this.scratchColorB.setHex(0xff7824);
    this.elmRingMat.color.copy(this.scratchColorA).lerp(this.scratchColorB, elm);

    this.elmFilamentMat.opacity = Math.max(0, elm * 0.92);
    const dampMod = 1.0 - clamp * 0.35 * (0.5 + 0.5 * Math.sin(t * 7.0));
    for (let i = 0; i < ELM_FILAMENT_COUNT; i++) {
      const phi = (i / ELM_FILAMENT_COUNT) * Math.PI * 2 + t * 0.45;
      const spikeWave = 0.55 + 0.45 * Math.sin(phi * 3.0 - t * 8.0);
      const yOff = Math.sin(phi * 2.0 + t * 4.5) * 0.38 * elm;
      const rOut = 4.38 + spikeWave * 0.16 * elm;
      this.scratchPos.set(Math.cos(phi) * rOut, yOff, Math.sin(phi) * rOut);
      this.scratchQuat.setFromAxisAngle(this.scratchAxisUp, -phi);
      const sx = Math.max(0.001, elm * (0.5 + 0.95 * spikeWave) * dampMod);
      const syz = Math.max(0.001, elm * (0.6 + 0.45 * spikeWave));
      this.scratchScale.set(sx, syz, syz);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.elmFilamentInst.setMatrixAt(i, this.scratchMat4);
    }
    this.elmFilamentInst.instanceMatrix.needsUpdate = true;

    this.elmFeedbackMat.opacity = clamp * (0.22 + elm * 0.65);
    for (let i = 0; i < this.elmFeedbackArcs.length; i++) {
      const pulseArc = 0.88 + 0.2 * Math.sin(t * 8.0 + i * 1.1);
      this.elmFeedbackArcs[i].scale.set(pulseArc, pulseArc, pulseArc);
    }

    // 6. Q > 10 Emerald-Gold Burning Plasma Crown Seal
    const crown = s.ignitionCrownGlow;
    this.crownGroup.visible = crown > 0.04;
    if (this.crownGroup.visible) {
      const crownPulse = 0.9 + 0.1 * Math.sin(t * 4.2);
      this.crownOuterRing.rotation.z = t * (0.25 + crown * 0.65);
      this.crownInnerRing.rotation.z = -t * (0.35 + crown * 0.95);
      this.crownGroup.position.y = 3.55 + Math.sin(t * 2.0) * 0.07 * crown;

      this.crownOuterMat.opacity = 0.12 + crown * 0.86;
      this.crownOuterMat.emissiveIntensity = (0.25 + crown * 1.75) * crownPulse;
      this.crownInnerMat.opacity = 0.15 + crown * 0.85;
      this.crownInnerMat.emissiveIntensity = (0.3 + crown * 1.9) * crownPulse;
      this.crownHaloMat.opacity = crown * 0.36 * crownPulse;
      this.crownBeaconMat.opacity = 0.1 + crown * 0.9;

      for (let i = 0; i < CROWN_BEACON_COUNT; i++) {
        const ang = (i / CROWN_BEACON_COUNT) * Math.PI * 2 + t * 0.55;
        const bob = Math.sin(t * 3.2 + i * 0.8) * 0.11 * crown;
        this.scratchPos.set(Math.cos(ang) * 2.68, 0.16 + bob, Math.sin(ang) * 2.68);
        this.scratchQuat.setFromAxisAngle(this.scratchAxisUp, -ang + t * 1.4);
        const sc = 0.35 + crown * 0.95;
        this.scratchScale.set(sc * 0.72, sc * 1.35, sc * 0.72);
        this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
        this.crownBeaconInst.setMatrixAt(i, this.scratchMat4);
      }
      this.crownBeaconInst.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
  }
}
