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
  readonly quenchLevel?: number;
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
const DT_PELLET_COUNT = 12;
const MGI_SHARD_COUNT = 18;
const ELM_FILAMENT_COUNT = 18;
const CROWN_BEACON_COUNT = 12;

// Grounded world coordinates on diagnostic titanium floor deck (y = -3.35m)
const FLOOR_WORLD_Y = -3.35;
// Primary Actor: ITER Multi-Purpose Remote-Handling Cask & Articulated Boom (front-left equatorial bay)
// Radial distance = hypot(2.65, 6.38) = 6.91m (clears 5.95m cryostat & 6.42m hazard ring!)
// Azimuth = +67.4 deg (cleanly framed inside Hero viewport & aligned between TF Coils #3 [60 deg] & #4 [80 deg]!)
const RH_CASK_WORLD_POS = new THREE.Vector3(2.65, FLOOR_WORLD_Y, 6.38);
const RH_TARGET_DIVERTOR = new THREE.Vector3(1.12, FLOOR_WORLD_Y, 2.72);

// Secondary Actor: Cryogenic D-T Fuel Pellet Injector Launcher (right-front equatorial port, phi = -12 deg)
const PELLET_PORT_PHI = (-12 * Math.PI) / 180;
const PELLET_MUZZLE_WORLD = new THREE.Vector3(5.48, -0.32, -0.96);
const PELLET_IMPACT_WORLD = new THREE.Vector3(3.18, -0.06, 0.38);

// Oscillating MGI Shattered-Pellet Mitigation Emitter (upper-right cutaway rim beside MGI valve)
const MGI_EMITTER_WORLD_POS = new THREE.Vector3(5.38, 1.44, -1.62);
const MGI_QUENCH_TARGET_WORLD = new THREE.Vector3(3.12, 0.42, -0.14);

function createProceduralTelemetryTexture(lowCostTier = false): {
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

function redrawRhTelemetryCanvas(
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

  ctx.font = "bold 20px Consolas, monospace";
  ctx.fillStyle = "#f7f4ff";
  const headerText = locale === "vi" ? spec.consoleTagVi : spec.consoleTagEn;
  ctx.fillText(`RH-${spec.stepCode} | ${headerText}`, 38, 36);

  // Left card: Poloidal D-section magnetic equilibrium + divertor scan icon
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
      ring === 1 ? "#34d399" : ring === 2 ? spec.accentHex : "rgba(168, 117, 255, 0.72)";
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

  // Right lower oscilloscope: RH Laser / D-T Pellet / MGI Quench / Q-lock waveform
  ctx.fillStyle = "rgba(14, 10, 28, 0.96)";
  ctx.fillRect(182, 142, 310, 96);
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(182, 142, 310, 96);

  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const u = i / 60;
    const x = 190 + u * 294;
    let amp = 0;
    if (phaseId === "coil_charge") {
      amp = (1 - Math.exp(-u * 3.4)) * 22 + Math.sin(u * 22) * 5;
    } else if (phaseId === "nbi_heating") {
      amp = 10 + Math.sin(u * 28) * 16 + Math.cos(u * 12) * 10;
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

  ctx.font = "bold 13px Consolas, monospace";
  ctx.fillStyle = "#d9d2f0";
  const scopeLabel =
    phaseId === "coil_charge"
      ? "RH BOOM: DEPLOYED · LASER METROLOGY"
      : phaseId === "nbi_heating"
        ? "RH CASK LOCKED · D-T PELLET + NBI"
        : phaseId === "elm_stabilize"
          ? "MGI SHATTERED PELLET: ACTIVE QUENCH"
          : "RH STOWED · BURNING PLASMA Q > 10";
  ctx.fillText(scopeLabel, 192, 228);

  texture.needsUpdate = true;
}

/**
 * Wave 21A Context-Authentic Non-Human ITER Fusion Machinery Rig.
 * Replaces human actors beside the 150M C reactor core with real ITER-grade hardware:
 * 1. Articulated ITER Multi-Purpose Remote-Handling Boom & Equatorial Containment Cask
 *    (extends to inspect beryllium/tungsten divertor tiles with an emerald laser metrology
 *     fan, then smoothly retracts behind its cask interlock before full plasma burn).
 * 2. Cryogenic D-T Fuel Pellet Injector Launcher & Dual 1 MeV NBI Turret
 *    (fires luminous cyan D-T fuel pellets into the burning magnetic torus with plasma
 *     ablation glow + tangential ion pulse packets).
 * 3. Oscillating MGI Shattered-Pellet Mitigation Emitter
 *    (sweeps and sprays cryogenic neon shard plumes during MHD disruption quench phases).
 * 4. Autonomous Cryostat Magnetic-Flux Inspection Drone, ELM Ring & Q>10 Crown Seal.
 *
 * Strictly 0 THREE.PointLight, 0 per-frame heap allocations, adaptive SW materials, full dispose().
 */
export class LivingTokamakActorsRig {
  public readonly root = new THREE.Group();

  // Primary Actor: ITER Multi-Purpose Remote-Handling Boom & Cask pivots
  private readonly rhCarriageGroup = new THREE.Group();
  private readonly rhTurretYawPivot = new THREE.Group();
  private readonly rhShoulderPivot = new THREE.Group();
  private readonly rhElbowPivot = new THREE.Group();
  private readonly rhWristPivot = new THREE.Group();
  private readonly rhUpperJaw: THREE.Mesh;
  private readonly rhLowerJaw: THREE.Mesh;
  private readonly rhLaserGroup = new THREE.Group();
  private readonly rhLaserFanMat: THREE.MeshBasicMaterial;
  private readonly rhLaserScanBar: THREE.Mesh;
  private readonly rhLaserBarMat: THREE.MeshBasicMaterial;
  private readonly rhStatusRingMat: THREE.MeshBasicMaterial;
  private readonly rhOpticLedMat: THREE.MeshBasicMaterial;

  // Procedural CanvasTexture Telemetry Display mounted on RH Cask side facing camera
  private readonly consoleCtx: CanvasRenderingContext2D | null;
  private readonly consoleTexture: THREE.CanvasTexture;
  private lastConsoleKey = "";

  // Secondary Actor A: Cryogenic D-T Fuel Pellet Injector Launcher
  private readonly pelletBarrelPivot = new THREE.Group();
  private readonly pelletBreechMesh: THREE.Mesh;
  private readonly pelletCoilMat: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
  private readonly pelletMuzzleMat: THREE.MeshBasicMaterial;
  private readonly pelletInst: THREE.InstancedMesh;
  private readonly pelletMat: THREE.MeshBasicMaterial;
  private readonly pelletImpactGroup = new THREE.Group();
  private readonly pelletImpactMat: THREE.MeshBasicMaterial;
  private readonly pelletImpactRing: THREE.Mesh;
  private readonly pelletTrajectoryDir = new THREE.Vector3();

  // Secondary Actor B: Oscillating MGI Shattered-Pellet Mitigation Emitter
  private readonly mgiTurretPivot = new THREE.Group();
  private readonly mgiNozzleGlowMat: THREE.MeshBasicMaterial;
  private readonly mgiFanCone: THREE.Mesh;
  private readonly mgiFanMat: THREE.MeshBasicMaterial;
  private readonly mgiShardInst: THREE.InstancedMesh;
  private readonly mgiShardMat: THREE.MeshBasicMaterial;
  private readonly mgiShardSpreadAngles: readonly number[];
  private readonly mgiShardElevOffsets: readonly number[];
  private readonly mgiBaseDir = new THREE.Vector3();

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
  private readonly scratchPosB = new THREE.Vector3();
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

    // Wave 19A+21A Adaptive Material Factory:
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

    this.root.name = "LivingTokamakActorsRoot";

    // Shared ITER-grade tungsten, brushed titanium, copper-gold servo & hazard chevron materials
    const darkTitaniumMat = makeMetalMat({
      color: 0x262238,
      metalness: 0.78,
      roughness: 0.36,
      specular: 0x625a86,
    });
    const tungstenArmorMat = makeMetalMat({
      color: 0x4c546e,
      emissive: 0x0d1020,
      emissiveIntensity: 0.25,
      metalness: 0.84,
      roughness: 0.32,
      specular: 0x9aaad4,
    });
    const brushedSilverMat = makeMetalMat({
      color: 0xb4c0de,
      metalness: 0.88,
      roughness: 0.22,
      specular: 0xe6f0ff,
    });
    const cryoFrostMat = makeMetalMat({
      color: 0xcbe8f6,
      emissive: 0x164a66,
      emissiveIntensity: 0.28,
      metalness: 0.72,
      roughness: 0.28,
      specular: 0xdff8ff,
    });
    const servoCopperMat = makeMetalMat({
      color: 0xd98445,
      emissive: 0x5c260a,
      emissiveIntensity: 0.35,
      metalness: 0.9,
      roughness: 0.24,
      specular: 0xffcfa3,
    });
    const hazardAmberMat = makeMetalMat({
      color: 0xff9438,
      emissive: 0x9e4208,
      emissiveIntensity: 0.42,
      metalness: 0.48,
      roughness: 0.4,
      specular: 0xffc68a,
    });

    // =========================================================================
    // 1. PRIMARY NON-HUMAN ACTOR:
    //    ARTICULATED ITER MULTI-PURPOSE REMOTE-HANDLING BOOM & EQUATORIAL CASK
    // =========================================================================
    const rhPortGroup = new THREE.Group();
    rhPortGroup.name = "IterRemoteHandlingBoom";
    rhPortGroup.position.copy(RH_CASK_WORLD_POS);
    // Orient +Z directly inward toward the open cutaway divertor cassettes
    rhPortGroup.lookAt(RH_TARGET_DIVERTOR);
    this.root.add(rhPortGroup);

    // 1A. Seismic Transfer Bogie & 4 Hydraulic Floor Rail Clamps (grounded flush at local y = 0!)
    const bogieDeck = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.66, 0.26, 1.88)),
      darkTitaniumMat,
    );
    bogieDeck.position.set(0, 0.13, -0.08);
    rhPortGroup.add(bogieDeck);

    const bogieHazardStrip = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.72, 0.08, 1.94)),
      hazardAmberMat,
    );
    bogieHazardStrip.position.set(0, 0.26, -0.08);
    rhPortGroup.add(bogieHazardStrip);

    const footGeo = this.track(new THREE.CylinderGeometry(0.16, 0.22, 0.16, 10));
    const footInst = new THREE.InstancedMesh(footGeo, brushedSilverMat, 4);
    const footCoords: ReadonlyArray<readonly [number, number]> = [
      [-0.72, -0.82],
      [0.72, -0.82],
      [-0.72, 0.68],
      [0.72, 0.68],
    ];
    this.scratchQuat.identity();
    this.scratchScale.set(1, 1, 1);
    for (let i = 0; i < footCoords.length; i++) {
      this.scratchPos.set(footCoords[i][0], 0.08, footCoords[i][1]);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      footInst.setMatrixAt(i, this.scratchMat4);
    }
    footInst.instanceMatrix.needsUpdate = true;
    rhPortGroup.add(footInst);

    // 1B. Armored Equatorial Port Shielding Cask Housing
    const caskLowerPillar = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.34, 1.38, 1.56)),
      darkTitaniumMat,
    );
    caskLowerPillar.position.set(0, 0.98, -0.1);
    rhPortGroup.add(caskLowerPillar);

    const caskUpperHood = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.48, 1.02, 1.68)),
      tungstenArmorMat,
    );
    caskUpperHood.position.set(0, 2.08, -0.08);
    rhPortGroup.add(caskUpperHood);

    // 5 Batched Dorsal Radiation-Cooling Ribs atop the Cask (InstancedMesh)
    const ribGeo = this.track(new THREE.BoxGeometry(1.36, 0.14, 0.1));
    const ribInst = new THREE.InstancedMesh(ribGeo, brushedSilverMat, 5);
    for (let i = 0; i < 5; i++) {
      this.scratchPos.set(0, 2.65, -0.68 + i * 0.3);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      ribInst.setMatrixAt(i, this.scratchMat4);
    }
    ribInst.instanceMatrix.needsUpdate = true;
    rhPortGroup.add(ribInst);

    // Front Blast-Shutter Port Aperture Ring (glows emerald when scanning, amber/cyan when sealed)
    this.rhStatusRingMat = this.track(new THREE.MeshBasicMaterial({ color: 0x34f5a8 }));
    const caskCollar = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.46, 0.055, 8, radial(20))),
      this.rhStatusRingMat,
    );
    caskCollar.position.set(0, 2.12, 0.78);
    rhPortGroup.add(caskCollar);

    const caskFrontTrim = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.52, 0.06, 0.06)),
      this.rhStatusRingMat,
    );
    caskFrontTrim.position.set(0, 1.58, 0.78);
    rhPortGroup.add(caskFrontTrim);

    // Side-Mounted Live RH Diagnostics Telemetry Display (-X side faces HERO & RH Tour camera!)
    const { ctx: cCtx, texture: cTex } = createProceduralTelemetryTexture(lowCost);
    this.consoleCtx = cCtx;
    this.consoleTexture = this.track(cTex);
    const screenFrame = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.08, 0.72, 1.32)),
      darkTitaniumMat,
    );
    screenFrame.position.set(-0.78, 1.98, -0.05);
    screenFrame.rotation.z = 0.14;
    rhPortGroup.add(screenFrame);

    const screenMat = this.track(new THREE.MeshBasicMaterial({ map: this.consoleTexture }));
    const screenMesh = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(1.22, 0.62)),
      screenMat,
    );
    // Face -X outward cleanly toward Hero camera
    screenMesh.rotation.y = -Math.PI / 2;
    screenMesh.rotation.order = "YXZ";
    screenMesh.rotation.x = -0.14;
    screenMesh.position.set(-0.835, 1.98, -0.05);
    rhPortGroup.add(screenMesh);

    // Twin Linear Deployment Guide Rails extending forward from cask throat
    const railGeo = this.track(new THREE.CylinderGeometry(0.048, 0.048, 1.68, 8));
    railGeo.rotateX(Math.PI / 2);
    const railInst = new THREE.InstancedMesh(railGeo, brushedSilverMat, 2);
    for (let i = 0; i < 2; i++) {
      this.scratchPos.set(i === 0 ? -0.34 : 0.34, 2.02, 0.74);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      railInst.setMatrixAt(i, this.scratchMat4);
    }
    railInst.instanceMatrix.needsUpdate = true;
    rhPortGroup.add(railInst);

    // 1C. Sliding Telescopic Carriage & Articulated 5-Axis Tungsten-Titanium Boom
    this.rhCarriageGroup.position.set(0, 2.38, 0.92);
    rhPortGroup.add(this.rhCarriageGroup);

    const carriageSled = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.76, 0.34, 0.76)),
      tungstenArmorMat,
    );
    this.rhCarriageGroup.add(carriageSled);

    const carriageMotorDrum = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.24, 0.24, 0.62, radial(14))),
      servoCopperMat,
    );
    carriageMotorDrum.rotation.z = Math.PI / 2;
    carriageMotorDrum.position.set(0, 0.14, 0.34);
    this.rhCarriageGroup.add(carriageMotorDrum);

    // Turret Yaw Pivot + Shoulder Pitch Pivot
    this.rhTurretYawPivot.position.set(0, 0.14, 0.36);
    this.rhCarriageGroup.add(this.rhTurretYawPivot);

    this.rhTurretYawPivot.add(this.rhShoulderPivot);

    // Dual Hydraulic Pitch Actuators flanking the primary boom
    const pistonGeo = this.track(new THREE.CylinderGeometry(0.052, 0.06, 0.78, 8));
    pistonGeo.rotateX(Math.PI / 2);
    const pistonInst = new THREE.InstancedMesh(pistonGeo, brushedSilverMat, 2);
    for (let i = 0; i < 2; i++) {
      this.scratchPos.set(i === 0 ? -0.24 : 0.24, 0.14, 0.44);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      pistonInst.setMatrixAt(i, this.scratchMat4);
    }
    pistonInst.instanceMatrix.needsUpdate = true;
    this.rhShoulderPivot.add(pistonInst);

    // Primary Heavy Tungsten-Titanium Box-Truss Boom (length = 1.24m along +Z)
    const primaryBoomCore = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.32, 0.26, 1.24)),
      tungstenArmorMat,
    );
    primaryBoomCore.position.set(0, 0, 0.62);
    this.rhShoulderPivot.add(primaryBoomCore);

    const primaryFiberStripMat = this.track(new THREE.MeshBasicMaterial({ color: 0x26e8ff }));
    const fiberStripGeo = this.track(new THREE.BoxGeometry(0.032, 0.045, 1.12));
    const fiberInst = new THREE.InstancedMesh(fiberStripGeo, primaryFiberStripMat, 2);
    for (let i = 0; i < 2; i++) {
      this.scratchPos.set(i === 0 ? -0.17 : 0.17, 0.0, 0.62);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      fiberInst.setMatrixAt(i, this.scratchMat4);
    }
    fiberInst.instanceMatrix.needsUpdate = true;
    this.rhShoulderPivot.add(fiberInst);

    // 3 Batched Structural Truss Collars along Primary Boom
    const collarGeo = this.track(new THREE.BoxGeometry(0.38, 0.32, 0.09));
    const collarInst = new THREE.InstancedMesh(collarGeo, darkTitaniumMat, 3);
    for (let i = 0; i < 3; i++) {
      this.scratchPos.set(0, 0, 0.28 + i * 0.34);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      collarInst.setMatrixAt(i, this.scratchMat4);
    }
    collarInst.instanceMatrix.needsUpdate = true;
    this.rhShoulderPivot.add(collarInst);

    // Elbow Pitch Pivot (at tip of primary boom, z = 1.24m)
    this.rhElbowPivot.position.set(0, 0, 1.24);
    this.rhShoulderPivot.add(this.rhElbowPivot);

    const elbowDrum = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.18, 0.18, 0.44, radial(14))),
      servoCopperMat,
    );
    elbowDrum.rotation.z = Math.PI / 2;
    this.rhElbowPivot.add(elbowDrum);

    // Secondary Forearm Manipulator Boom (length = 1.04m along +Z)
    const forearmBeam = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.24, 0.2, 1.04)),
      brushedSilverMat,
    );
    forearmBeam.position.set(0, 0, 0.52);
    this.rhElbowPivot.add(forearmBeam);

    const forearmSleeve = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.28, 0.24, 0.36)),
      hazardAmberMat,
    );
    forearmSleeve.position.set(0, 0, 0.48);
    this.rhElbowPivot.add(forearmSleeve);

    // Wrist Metrology Gimbal & Beryllium-Tile Inspection End-Effector (z = 1.04m)
    this.rhWristPivot.position.set(0, 0, 1.04);
    this.rhElbowPivot.add(this.rhWristPivot);

    const wristKnuckle = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.15, radial(12), radial(10))),
      servoCopperMat,
    );
    this.rhWristPivot.add(wristKnuckle);

    const metrologyHead = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.32, 0.22, 0.36)),
      darkTitaniumMat,
    );
    metrologyHead.position.set(0, 0, 0.22);
    this.rhWristPivot.add(metrologyHead);

    // Twin Optical Stereo-Metrology Emitter Pods + Emerald Laser Diode Aperture
    this.rhOpticLedMat = this.track(new THREE.MeshBasicMaterial({ color: 0x34f5a8 }));
    const laserAperture = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.068, 0.068, 0.08, 10)),
      this.rhOpticLedMat,
    );
    laserAperture.rotation.x = Math.PI / 2;
    laserAperture.position.set(0, -0.02, 0.41);
    this.rhWristPivot.add(laserAperture);

    // Dual Articulated Caliper Inspection Fingers
    const jawGeo = this.track(new THREE.BoxGeometry(0.065, 0.045, 0.28));
    this.rhUpperJaw = new THREE.Mesh(jawGeo, brushedSilverMat);
    this.rhUpperJaw.position.set(0, 0.09, 0.46);
    this.rhLowerJaw = new THREE.Mesh(jawGeo, brushedSilverMat);
    this.rhLowerJaw.position.set(0, -0.09, 0.46);
    this.rhWristPivot.add(this.rhUpperJaw, this.rhLowerJaw);

    // 1D. Emerald Laser Metrology Fan projecting cleanly onto Beryllium/Tungsten Divertor Tiles!
    this.rhLaserGroup.position.set(0, -0.02, 0.42);
    this.rhWristPivot.add(this.rhLaserGroup);

    this.rhLaserFanMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x00ff9d,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );

    // Sculpted wide emerald laser fan wedge (apex at laser aperture z=0, wide base at z=+1.85m!)
    const fanShape = new THREE.Shape();
    fanShape.moveTo(0, 0);
    fanShape.lineTo(-0.96, 1.85);
    fanShape.lineTo(0.96, 1.85);
    fanShape.closePath();
    const fanGeo = this.track(new THREE.ShapeGeometry(fanShape));
    fanGeo.rotateX(Math.PI / 2); // Lies in XZ plane spreading along +Z!

    const horizFan = new THREE.Mesh(fanGeo, this.rhLaserFanMat);
    this.rhLaserGroup.add(horizFan);

    const crossFan = new THREE.Mesh(fanGeo, this.rhLaserFanMat);
    crossFan.rotation.z = Math.PI / 2;
    crossFan.scale.set(0.46, 1, 1);
    this.rhLaserGroup.add(crossFan);

    // Twin Crisp Bright-Emerald Boundary Laser Rays framing the metrology fan cone
    const rayLen = Math.hypot(0.96, 1.85);
    const rayAngle = Math.atan2(0.96, 1.85);
    const rayGeo = this.track(new THREE.CylinderGeometry(0.018, 0.024, rayLen, 6));
    rayGeo.translate(0, rayLen * 0.5, 0);
    rayGeo.rotateX(Math.PI / 2);
    this.rhLaserBarMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x7effc8,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    for (const side of [-1, 1] as const) {
      const edgeRay = new THREE.Mesh(rayGeo, this.rhLaserBarMat);
      edgeRay.rotation.y = side * rayAngle;
      this.rhLaserGroup.add(edgeRay);
    }

    // Bright Sweeping Emerald Metrology Scan Line + Target Ring across the divertor tile footprint
    this.rhLaserScanBar = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.52, 0.055, 0.07)),
      this.rhLaserBarMat,
    );
    this.rhLaserScanBar.position.set(0, 0, 1.48);
    this.rhLaserGroup.add(this.rhLaserScanBar);

    const scanFootprintRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.42, 0.032, 6, 20)),
      this.rhLaserBarMat,
    );
    scanFootprintRing.rotation.x = Math.PI / 2;
    scanFootprintRing.position.set(0, -0.02, 1.68);
    this.rhLaserGroup.add(scanFootprintRing);

    // =========================================================================
    // 2. SECONDARY NON-HUMAN ACTOR A:
    //    CRYOGENIC D-T FUEL PELLET INJECTOR LAUNCHER (Right-Front Equatorial Bay)
    // =========================================================================
    const pelletBayGroup = new THREE.Group();
    pelletBayGroup.name = "CryogenicPelletInjector";
    pelletBayGroup.rotation.y = -PELLET_PORT_PHI;
    this.root.add(pelletBayGroup);

    // Equatorial Cryostat Port Mounting Flange (flush against solid 270 deg wall at r = 5.96m)
    const pelletFlange = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.36, 1.26, 1.26)),
      darkTitaniumMat,
    );
    pelletFlange.position.set(5.96, -0.35, 0);
    pelletBayGroup.add(pelletFlange);

    // Grounded Heavy Cryo-Support Pedestal tucked cleanly inside Hero viewport (r = 6.62m!)
    const pelletPedestal = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.12, 2.52, 1.06)),
      darkTitaniumMat,
    );
    pelletPedestal.position.set(6.62, -2.09, 0);
    pelletBayGroup.add(pelletPedestal);

    const pelletFootTrim = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.26, 0.14, 1.2)),
      hazardAmberMat,
    );
    pelletFootTrim.position.set(6.62, -3.28, 0);
    pelletBayGroup.add(pelletFootTrim);

    // Twin Frosted Liquid-Helium / Frozen D-T Ice Dewar Canisters flanking the pedestal (InstancedMesh!)
    const dewarGeo = this.track(new THREE.CylinderGeometry(0.25, 0.25, 1.78, radial(14)));
    const dewarInst = new THREE.InstancedMesh(dewarGeo, cryoFrostMat, 2);
    const dewarBandGeo = this.track(new THREE.TorusGeometry(0.268, 0.034, 6, 16));
    dewarBandGeo.rotateX(Math.PI / 2);
    const cryoCyanMat = this.track(new THREE.MeshBasicMaterial({ color: 0x38f2ff }));
    const dewarBandInst = new THREE.InstancedMesh(dewarBandGeo, cryoCyanMat, 4);

    for (let i = 0; i < 2; i++) {
      const dz = i === 0 ? -0.56 : 0.56;
      this.scratchPos.set(6.68, -0.52, dz);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      dewarInst.setMatrixAt(i, this.scratchMat4);

      this.scratchPos.set(6.68, -0.1, dz);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      dewarBandInst.setMatrixAt(i * 2, this.scratchMat4);

      this.scratchPos.set(6.68, -0.92, dz);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      dewarBandInst.setMatrixAt(i * 2 + 1, this.scratchMat4);
    }
    dewarInst.instanceMatrix.needsUpdate = true;
    dewarBandInst.instanceMatrix.needsUpdate = true;
    pelletBayGroup.add(dewarInst, dewarBandInst);

    // Articulated Pneumatic / Electromagnetic Cryo-Pellet Launcher Barrel Turret
    this.pelletBarrelPivot.position.set(6.54, -0.32, 0);
    pelletBayGroup.add(this.pelletBarrelPivot);

    const launcherChassis = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.18, 0.58, 0.58)),
      tungstenArmorMat,
    );
    this.pelletBarrelPivot.add(launcherChassis);

    const barrelTube = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.15, 0.2, 1.56, radial(14))),
      brushedSilverMat,
    );
    barrelTube.rotation.z = Math.PI / 2;
    barrelTube.position.set(-0.78, 0.02, 0);
    this.pelletBarrelPivot.add(barrelTube);

    // Recoiling Cryo-Centrifuge Breech Drum on rear of launcher
    this.pelletBreechMesh = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.3, 0.3, 0.44, radial(14))),
      servoCopperMat,
    );
    this.pelletBreechMesh.rotation.z = Math.PI / 2;
    this.pelletBreechMesh.position.set(0.68, 0.02, 0);
    this.pelletBarrelPivot.add(this.pelletBreechMesh);

    // 4 Electromagnetic Cryo-Accelerator Collar Coils along barrel (InstancedMesh)
    this.pelletCoilMat = makeMetalMat({
      color: 0x38e8ff,
      emissive: 0x16b8e8,
      emissiveIntensity: 0.9,
      metalness: 0.62,
      roughness: 0.24,
      specular: 0x9ef8ff,
    });
    const pelletCoilGeo = this.track(new THREE.TorusGeometry(0.26, 0.042, 6, 16));
    pelletCoilGeo.rotateY(Math.PI / 2);
    const pelletCoilInst = new THREE.InstancedMesh(pelletCoilGeo, this.pelletCoilMat, 4);
    for (let i = 0; i < 4; i++) {
      this.scratchPos.set(-0.22 - i * 0.34, 0.02, 0);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      pelletCoilInst.setMatrixAt(i, this.scratchMat4);
    }
    pelletCoilInst.instanceMatrix.needsUpdate = true;
    this.pelletBarrelPivot.add(pelletCoilInst);

    // Luminous Cyan Muzzle Ring protruding cleanly at cutaway entry
    this.pelletMuzzleMat = this.track(new THREE.MeshBasicMaterial({ color: 0x5cf6ff }));
    const pelletMuzzleRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.2, 0.038, 6, 16)),
      this.pelletMuzzleMat,
    );
    pelletMuzzleRing.rotation.y = Math.PI / 2;
    pelletMuzzleRing.position.set(-1.54, 0.02, 0);
    this.pelletBarrelPivot.add(pelletMuzzleRing);

    // 12 Instanced Luminous Cyan Frozen D-T Fuel Pellets streaking into the glowing torus (1 draw call!)
    this.pelletTrajectoryDir.subVectors(PELLET_IMPACT_WORLD, PELLET_MUZZLE_WORLD).normalize();
    this.pelletMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x72fbff,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const dtPelletGeo = this.track(new THREE.CapsuleGeometry(0.082, 0.34, 4, 8));
    this.pelletInst = new THREE.InstancedMesh(dtPelletGeo, this.pelletMat, DT_PELLET_COUNT);
    this.pelletInst.frustumCulled = false;
    this.root.add(this.pelletInst);

    // Cyan-White Plasma Ablation Flash Halo where D-T fuel pellets enter the magnetic torus
    this.pelletImpactGroup.position.copy(PELLET_IMPACT_WORLD);
    this.pelletImpactGroup.lookAt(PELLET_MUZZLE_WORLD);
    this.root.add(this.pelletImpactGroup);

    this.pelletImpactMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x7efaff,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.pelletImpactRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.32, 0.042, 6, 18)),
      this.pelletImpactMat,
    );
    this.pelletImpactGroup.add(this.pelletImpactRing);

    const ablationCore = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.16, 10, 8)),
      this.pelletImpactMat,
    );
    this.pelletImpactGroup.add(ablationCore);

    // =========================================================================
    // 3. SECONDARY NON-HUMAN ACTOR B:
    //    OSCILLATING MGI SHATTERED-PELLET MITIGATION EMITTER (Upper-Right Rim)
    // =========================================================================
    const mgiEmitterMount = new THREE.Group();
    mgiEmitterMount.name = "OscillatingMgiEmitter";
    mgiEmitterMount.position.copy(MGI_EMITTER_WORLD_POS);
    mgiEmitterMount.lookAt(MGI_QUENCH_TARGET_WORLD);
    this.root.add(mgiEmitterMount);

    this.mgiBaseDir.subVectors(MGI_QUENCH_TARGET_WORLD, MGI_EMITTER_WORLD_POS).normalize();

    const mgiGimbalYoke = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.46, 0.44, 0.34)),
      darkTitaniumMat,
    );
    mgiEmitterMount.add(mgiGimbalYoke);

    mgiEmitterMount.add(this.mgiTurretPivot);

    const mgiBarrel = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.11, 0.17, 0.78, radial(12))),
      brushedSilverMat,
    );
    mgiBarrel.rotation.x = Math.PI / 2;
    mgiBarrel.position.set(0, 0, 0.38);
    this.mgiTurretPivot.add(mgiBarrel);

    const mgiCopperCollar = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.19, 0.036, 6, 14)),
      servoCopperMat,
    );
    mgiCopperCollar.position.set(0, 0, 0.48);
    this.mgiTurretPivot.add(mgiCopperCollar);

    this.mgiNozzleGlowMat = this.track(new THREE.MeshBasicMaterial({ color: 0x1ff5d8 }));
    const mgiNozzleRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.13, 0.028, 6, 14)),
      this.mgiNozzleGlowMat,
    );
    mgiNozzleRing.position.set(0, 0, 0.77);
    this.mgiTurretPivot.add(mgiNozzleRing);

    // Translucent Additive Shattered-Pellet Cryo-Mitigation Dispersion Fan Cone
    this.mgiFanMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x18f2cc,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const mgiConeGeo = this.track(new THREE.ConeGeometry(0.95, 2.85, radial(14), 1, true));
    mgiConeGeo.translate(0, -1.425, 0);
    mgiConeGeo.rotateX(-Math.PI / 2); // Apex at z=0, fans forward along +Z
    this.mgiFanCone = new THREE.Mesh(mgiConeGeo, this.mgiFanMat);
    this.mgiFanCone.position.set(0, 0, 0.78);
    this.mgiTurretPivot.add(this.mgiFanCone);

    // 18 Instanced Shattered Cryogenic Neon Shards spraying out of the oscillating MGI emitter
    this.mgiShardMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x62ffe4,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const shardGeo = this.track(new THREE.OctahedronGeometry(0.075, 0));
    this.mgiShardInst = new THREE.InstancedMesh(shardGeo, this.mgiShardMat, MGI_SHARD_COUNT);
    this.mgiShardInst.frustumCulled = false;
    this.mgiTurretPivot.add(this.mgiShardInst);

    const spreadAngles: number[] = [];
    const elevOffsets: number[] = [];
    for (let i = 0; i < MGI_SHARD_COUNT; i++) {
      // Deterministic golden-ratio fan distribution inside dispersion cone
      const frac = ((i * 0.6180339887) % 1.0) * 2 - 1;
      const elev = (((i * 0.3819660113 + 0.17) % 1.0) * 2 - 1) * 0.55;
      spreadAngles.push(frac * 0.68);
      elevOffsets.push(elev);
    }
    this.mgiShardSpreadAngles = spreadAngles;
    this.mgiShardElevOffsets = elevOffsets;

    // =========================================================================
    // 4. DUAL TANGENTIAL NBI-2 TURRET & SUPERHEATED D-T ION BEAMS + 16 PACKETS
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

    const buildBeamSpec = (start: THREE.Vector3, end: THREE.Vector3): IonPulseBeamSpec => {
      const dir = new THREE.Vector3().subVectors(end, start);
      const length = dir.length();
      dir.normalize();
      return { start, end, dir, length };
    };

    this.beamSpecs = [
      buildBeamSpec(new THREE.Vector3(-2.35, 0.05, 5.25), new THREE.Vector3(1.65, 0.05, 2.72)),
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
    // 5. AUTONOMOUS CRYOSTAT MAGNETIC-FLUX INSPECTION DRONE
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
    // 6. MHD ELM DISRUPTION STABILIZER RING & ACTIVE MAGNETIC FEEDBACK ARCS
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
    filamentGeo.rotateZ(-Math.PI / 2);
    this.elmFilamentInst = new THREE.InstancedMesh(
      filamentGeo,
      this.elmFilamentMat,
      ELM_FILAMENT_COUNT,
    );
    this.elmFilamentInst.frustumCulled = false;
    this.elmGroup.add(this.elmFilamentInst);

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
    // 7. Q > 10 EMERALD-GOLD BURNING PLASMA CROWN SEAL (y = +3.55 above lid!)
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
   * Mutates all ITER non-human machinery transforms & emissives in-place
   * with ZERO per-frame heap allocations.
   */
  public update(ctx: LivingActorsFrameContext): void {
    if (this.disposed) return;
    const s = ctx.snapshot;
    const t = s.totalTimeSec;
    const spec = getPhaseSpec(s.activePhase);

    // 1. Update Procedural CanvasTexture Telemetry Screen ONLY when phase/locale/Q bucket changes
    const qBucket = Math.round(ctx.energyGainQ * 5);
    const tBucket = Math.round(ctx.coreTempKev * 2);
    const consoleKey = `${s.activePhase}|${ctx.locale}|${qBucket}|${tBucket}`;
    if (consoleKey !== this.lastConsoleKey) {
      this.lastConsoleKey = consoleKey;
      redrawRhTelemetryCanvas(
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

    // 2. Primary Non-Human Actor: Articulated ITER Remote-Handling Boom & Emerald Laser Fan
    const ext = s.rhBoomExtension; // 0 = retracted inside shielding cask, 1 = deployed over divertor!
    this.rhCarriageGroup.position.z = 0.08 + ext * 0.88;
    this.rhTurretYawPivot.rotation.y = s.rhBoomSweepYaw;

    // Retracted posture folds boom cleanly up/back outside cryostat wall (r > 6.1m);
    // Extended posture arches cleanly between TF Coils #3/#4 so wrist & emerald laser fan
    // hover visibly right over the tungsten/beryllium divertor tiles!
    this.rhShoulderPivot.rotation.x = -0.96 + ext * 0.64;
    this.rhElbowPivot.rotation.x = 1.48 - ext * 0.98;
    this.rhWristPivot.rotation.x = s.rhWristPitch * 0.65;

    // Caliper fingers subtly articulate during tile metrology
    const jawSpread = 0.075 + 0.032 * ext * (0.5 + 0.5 * Math.sin(t * 2.8));
    this.rhUpperJaw.position.y = jawSpread;
    this.rhLowerJaw.position.y = -jawSpread;

    // Cask status bezel & laser aperture hue
    if (s.rhLaserScanIntensity > 0.12) {
      this.rhStatusRingMat.color.setHex(0x34f5a8);
      this.rhOpticLedMat.color.setHex(0x4effba);
    } else {
      this.rhStatusRingMat.color.set(spec.accentHex);
      this.rhOpticLedMat.color.set(spec.accentHex);
    }

    const laser = s.rhLaserScanIntensity;
    this.rhLaserGroup.visible = laser > 0.03;
    if (this.rhLaserGroup.visible) {
      const scanPulse = 0.86 + 0.14 * Math.sin(t * 11.0);
      this.rhLaserFanMat.opacity = laser * 0.62 * scanPulse;
      this.rhLaserBarMat.opacity = laser * 0.98 * scanPulse;
      const sweepFrac = 0.5 + 0.5 * Math.sin(t * 2.6);
      const scanZ = 0.78 + sweepFrac * 0.96;
      this.rhLaserScanBar.position.z = scanZ;
      this.rhLaserScanBar.scale.x = 0.45 + sweepFrac * 0.55;
    }

    // 3. Secondary Non-Human Actor A: Cryogenic D-T Fuel Pellet Injector Launcher
    const pelletPow = s.pelletInjectorPower;
    this.pelletBarrelPivot.rotation.z = Math.sin(t * 1.6) * 0.035 * pelletPow;
    this.pelletBarrelPivot.rotation.y = Math.cos(t * 1.2) * 0.025 * pelletPow;

    // Subtle mechanical recoil impulse synced with pellet firing cadence
    const recoilPulse = Math.pow(Math.max(0, Math.sin(s.pelletStreamPhase * Math.PI * 6)), 4);
    this.pelletBreechMesh.position.x = 0.68 + recoilPulse * 0.08 * pelletPow;

    const coilPulse = 0.8 + 0.2 * Math.sin(t * 12.0);
    this.pelletCoilMat.emissiveIntensity = (0.35 + pelletPow * 1.9) * coilPulse;
    this.pelletMuzzleMat.color.setHex(pelletPow > 0.6 ? 0x8cfbff : 0x26b8d4);

    // 12 Instanced Luminous Cyan D-T Fuel Pellets flying into the burning magnetic torus
    this.pelletInst.visible = pelletPow > 0.06;
    if (this.pelletInst.visible) {
      this.pelletMat.opacity = Math.min(1.0, 0.12 + pelletPow * 0.92);
      this.scratchQuat.setFromUnitVectors(this.scratchAxisY, this.pelletTrajectoryDir);
      for (let i = 0; i < DT_PELLET_COUNT; i++) {
        const u = (s.pelletStreamPhase + i / DT_PELLET_COUNT) % 1.0;
        this.scratchPos.copy(PELLET_MUZZLE_WORLD).lerp(PELLET_IMPACT_WORLD, u);
        // Subtle magnetic-field vertical deflection arc near plasma separatrix
        this.scratchPos.y += Math.sin(u * Math.PI) * 0.14;
        const env = Math.sin(u * Math.PI);
        const sc = (0.38 + pelletPow * 0.95) * (0.45 + 0.65 * env);
        this.scratchScale.set(sc, sc * 1.35, sc);
        this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
        this.pelletInst.setMatrixAt(i, this.scratchMat4);
      }
      this.pelletInst.instanceMatrix.needsUpdate = true;

      // Ablation flash halo at plasma impact boundary
      const ablationFlash = 0.65 + 0.35 * Math.sin(t * 16.0);
      this.pelletImpactGroup.visible = true;
      this.pelletImpactMat.opacity = pelletPow * 0.82 * ablationFlash;
      const impactSc = 0.65 + pelletPow * 0.72 * ablationFlash;
      this.pelletImpactRing.scale.set(impactSc, impactSc, 1);
      this.pelletImpactRing.rotation.z = t * 3.6;
    } else {
      this.pelletImpactGroup.visible = false;
    }

    // 4. Secondary Non-Human Actor B: Oscillating MGI Shattered-Pellet Mitigation Emitter
    const mgiDrive = Math.max(s.mgiEmitterActive, ctx.quenchLevel ?? 0);
    const oscAngle =
      mgiDrive > 0.15
        ? Math.abs(s.mgiEmitterSweepAngle) > 0.001
          ? s.mgiEmitterSweepAngle
          : Math.sin(t * 3.8) * 0.34 * mgiDrive
        : 0;
    this.mgiTurretPivot.rotation.y = oscAngle;
    this.mgiTurretPivot.rotation.x = Math.cos(t * 2.9) * 0.12 * mgiDrive;
    this.mgiNozzleGlowMat.color.setHex(mgiDrive > 0.35 ? 0x62ffe4 : 0x1e8f9e);

    const showMgiSpray = mgiDrive > 0.12;
    this.mgiFanCone.visible = showMgiSpray;
    this.mgiShardInst.visible = showMgiSpray;
    if (showMgiSpray) {
      const mgiPulse = 0.78 + 0.22 * Math.sin(t * 14.0);
      this.mgiFanMat.opacity = mgiDrive * 0.36 * mgiPulse;
      this.mgiShardMat.opacity = Math.min(1.0, mgiDrive * 0.96);

      for (let i = 0; i < MGI_SHARD_COUNT; i++) {
        const u = (s.mgiShardPhase + i / MGI_SHARD_COUNT) % 1.0;
        const dist = 0.85 + u * 2.55;
        const spread = u * 0.92;
        this.scratchPos.set(
          this.mgiShardSpreadAngles[i] * spread,
          this.mgiShardElevOffsets[i] * spread,
          dist,
        );
        this.scratchQuat.setFromAxisAngle(this.scratchAxisUp, t * 5.0 + i * 0.9);
        const sc = (0.45 + mgiDrive * 0.85) * (1.0 - u * 0.45);
        this.scratchScale.set(sc, sc, sc * 1.4);
        this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
        this.mgiShardInst.setMatrixAt(i, this.scratchMat4);
      }
      this.mgiShardInst.instanceMatrix.needsUpdate = true;
    }

    // 5. Dual Tangential NBI Superheated D-T Ion Beams & Instanced Pulse Packets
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
        const envelope = Math.sin(u * Math.PI);
        const sc = (0.35 + nbi * 1.15) * (0.4 + 0.75 * envelope);
        this.scratchScale.set(sc, sc * 1.25, sc);
        this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
        this.ionPacketInst.setMatrixAt(instIdx++, this.scratchMat4);
      }
    }
    this.ionPacketInst.instanceMatrix.needsUpdate = true;

    // 6. Autonomous Cryostat Magnetic-Flux Inspection Drone
    const cosPhi = Math.cos(s.droneOrbitPhi);
    const sinPhi = Math.sin(s.droneOrbitPhi);
    this.droneGroup.position.set(
      cosPhi * s.droneOrbitRadius,
      s.droneAltitudeY,
      sinPhi * s.droneOrbitRadius,
    );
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

    // 7. MHD ELM Disruption Stabilizer Ring & Active Magnetic Feedback Clamp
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

    // 8. Q > 10 Emerald-Gold Burning Plasma Crown Seal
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

    // Keep unused scratch reference clean for strict TS
    void this.scratchPosB;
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
