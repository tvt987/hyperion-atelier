import * as THREE from 'three';
import type {
  ConsensusActivityPhaseId,
  ConsensusActivitySnapshot
} from '../engines/consensusActivityDirector';
import type { RoundExecutionResult, StudioLightingMode } from '../engine/types';
import type { DisposableRegistry } from './proceduralPbrFoundry';
import type { StageScratchPool } from './studioStageRuntime';

export interface LivingActorValidatorAnchor {
  readonly validatorId: string;
  readonly x: number;
  readonly z: number;
  readonly baseY: number;
  readonly topY: number;
  readonly angle: number;
  readonly isMinorityPartition: boolean;
  readonly isLeader: boolean;
  readonly isQuarantined: boolean;
  readonly isHonest: boolean;
}

export interface LivingActorsSyncContext {
  readonly anchors: readonly LivingActorValidatorAnchor[];
  readonly round: RoundExecutionResult;
  readonly lightingMode: StudioLightingMode;
  readonly zigguratCenter: THREE.Vector3;
}

interface QcShuttleRig {
  readonly group: THREE.Group;
  readonly halo: THREE.Mesh;
  readonly phaseOffset: number;
  readonly speedBias: number;
  readonly arcLift: number;
}

interface HonestShieldRig {
  readonly group: THREE.Group;
  readonly plateMat: THREE.MeshBasicMaterial;
  readonly rimMat: THREE.MeshBasicMaterial;
}

const MAX_QC_SHUTTLES = 6;
const MAX_HONEST_SHIELDS = 22;
const MAX_AEGIS_LINK_VERTS = MAX_HONEST_SHIELDS * 2 * 3;

function tagTree(root: THREE.Object3D, key: 'isHeroSubject' | 'losIgnore', val = true): void {
  root.traverse((obj) => {
    obj.userData[key] = val;
  });
}

function createObservatoryConsoleCanvas(): {
  canvas: HTMLCanvasElement | null;
  texture: THREE.CanvasTexture | null;
} {
  if (typeof document === 'undefined') {
    return { canvas: null, texture: null };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { canvas, texture };
}

export class LivingConsensusActorsRig {
  public readonly root = new THREE.Group();

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly consoleCanvas: HTMLCanvasElement | null;
  private readonly consoleTexture: THREE.CanvasTexture | null;

  // 1. Sculpted 3D Consensus Protocol Architect + Illuminated Observatory Console
  private readonly stationGroup = new THREE.Group();
  private readonly architectGroup = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftEyelid: THREE.Mesh;
  private readonly rightEyelid: THREE.Mesh;
  private readonly leftBrow: THREE.Mesh;
  private readonly rightBrow: THREE.Mesh;
  private readonly leftShoulderPivot = new THREE.Group();
  private readonly leftElbowPivot = new THREE.Group();
  private readonly rightShoulderPivot = new THREE.Group();
  private readonly rightElbowPivot = new THREE.Group();
  private readonly consoleAccentBarMat: THREE.MeshBasicMaterial;
  private readonly stylusTipMat: THREE.MeshBasicMaterial;

  // 2. Golden Leader-Baton + Signed Quorum Certificate Shuttles
  private readonly leaderBatonGroup = new THREE.Group();
  private readonly batonRingA: THREE.Mesh;
  private readonly batonRingB: THREE.Mesh;
  private readonly batonCoreMat: THREE.MeshStandardMaterial;
  private readonly qcShuttles: QcShuttleRig[] = [];

  // 3. Rogue Equivocating Byzantine Node Trap + Honest 2f+1 Emerald Shields
  private readonly byzantineTrapGroup = new THREE.Group();
  private readonly forgedShardLeft: THREE.Mesh;
  private readonly forgedShardRight: THREE.Mesh;
  private readonly forgedForkRing: THREE.Mesh;
  private readonly containmentCageUpper = new THREE.Group();
  private readonly containmentCageLower = new THREE.Group();
  private readonly containmentCageShell: THREE.Mesh;
  private readonly containmentGyroA: THREE.Mesh;
  private readonly containmentGyroB: THREE.Mesh;
  private readonly rogueTetherLine: THREE.Line;
  private readonly rogueTetherPositions = new Float32Array(6);

  private readonly honestShieldGroup = new THREE.Group();
  private readonly honestShieldPool: HonestShieldRig[] = [];
  private readonly honestAegisLinkLine: THREE.LineSegments;
  private readonly honestAegisLinkMat: THREE.LineBasicMaterial;
  private readonly honestAegisLinkPositions = new Float32Array(MAX_AEGIS_LINK_VERTS);

  // 4. Emerald Finalized Block Crown Seal
  private readonly finalityCrownGroup = new THREE.Group();
  private readonly finalityOuterRing = new THREE.Group();
  private readonly finalityInnerDisc: THREE.Mesh;
  private readonly finalityAuraBeams: THREE.Mesh;

  // Cached consensus anchors (updated only on discrete syncContext)
  private honestAnchors: LivingActorValidatorAnchor[] = [];
  private leaderAnchor: LivingActorValidatorAnchor | null = null;
  private rogueAnchor: LivingActorValidatorAnchor | null = null;
  private zigguratCenter = new THREE.Vector3(0, 0, -0.55);
  private lastConsoleSignature = '';
  private lastRoundSummary = { view: 4, height: 104, active: 11, total: 13, quorum: 9, committed: true };

  // Pre-allocated scratch vectors (0 per-frame heap allocations!)
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpC = new THREE.Vector3();
  private readonly tmpD = new THREE.Vector3();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpNext = new THREE.Vector3();

  public constructor(registry?: DisposableRegistry) {
    this.root.name = 'LivingConsensusActorsRig';

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.ownedGeometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.ownedMaterials.push(m);
      return m;
    };

    // Shared Palette Materials (ZERO PointLights — pure PBR + subtle crisp emissives!)
    const carbonMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161f33,
        roughness: 0.42,
        metalness: 0.56
      })
    );
    const brassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6b64c,
        emissive: 0x453008,
        emissiveIntensity: 0.24,
        roughness: 0.24,
        metalness: 0.88
      })
    );
    const titaniumMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa5b4cc,
        roughness: 0.30,
        metalness: 0.84
      })
    );
    const coatMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a2f57,
        emissive: 0x0c1730,
        emissiveIntensity: 0.25,
        roughness: 0.58,
        metalness: 0.14
      })
    );
    const trouserMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x111c34,
        roughness: 0.66,
        metalness: 0.08
      })
    );
    const bootMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0d1220,
        roughness: 0.34,
        metalness: 0.42
      })
    );
    const ivoryShirtMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf7f2e7,
        emissive: 0x2c271e,
        emissiveIntensity: 0.20,
        roughness: 0.64,
        metalness: 0.04
      })
    );
    const tieMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8c233a,
        emissive: 0x2a0810,
        emissiveIntensity: 0.22,
        roughness: 0.42,
        metalness: 0.16
      })
    );
    const skinMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4c7a4,
        emissive: 0x3b2113,
        emissiveIntensity: 0.22,
        roughness: 0.54,
        metalness: 0.04
      })
    );
    const hairMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1f2538,
        emissive: 0x090c14,
        emissiveIntensity: 0.12,
        roughness: 0.46,
        metalness: 0.12
      })
    );
    const silverHairMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9aa8bf,
        roughness: 0.44,
        metalness: 0.22
      })
    );
    const scleraMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xdbeafe,
        emissiveIntensity: 0.32,
        roughness: 0.18,
        metalness: 0.02
      })
    );
    const irisMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d3a62,
        roughness: 0.22,
        metalness: 0.08
      })
    );
    const pupilMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x060912 }));
    const catchlightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const browMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1b1724, roughness: 0.65 }));
    const smileMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd46960,
        emissive: 0x4f1c18,
        emissiveIntensity: 0.28,
        roughness: 0.42
      })
    );
    const blushMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe68d80,
        transparent: true,
        opacity: 0.36,
        depthWrite: false
      })
    );
    const glassesLensMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    const emeraldGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 0.85,
        roughness: 0.22,
        metalness: 0.35
      })
    );
    const cyanGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.85,
        roughness: 0.20,
        metalness: 0.30
      })
    );
    const crimsonShardMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xff1f36,
        emissiveIntensity: 1.15,
        roughness: 0.18,
        metalness: 0.32
      })
    );
    const amberCageBarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf97316,
        emissiveIntensity: 0.92,
        roughness: 0.24,
        metalness: 0.72
      })
    );

    // =========================================================================
    // 1. OBSERVATORY COMMAND DAIS + ILLUMINATED BYZANTINE FAULT CONSOLE
    // Positioned cleanly on open front-right gallery terrace (zero HUD overlap!)
    // =========================================================================
    this.stationGroup.position.set(3.48, 0.0, 3.68);
    this.stationGroup.rotation.y = -0.32;
    this.stationGroup.scale.setScalar(1.12);
    this.root.add(this.stationGroup);

    const daisBase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.42, 1.54, 0.16, 8)),
      carbonMat
    );
    daisBase.position.y = 0.08;
    daisBase.receiveShadow = true;
    daisBase.castShadow = true;
    this.stationGroup.add(daisBase);

    const daisRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.43, 0.036, 8, 32)),
      brassMat
    );
    daisRim.rotation.x = Math.PI / 2;
    daisRim.position.y = 0.165;
    this.stationGroup.add(daisRim);

    // Low sleek waist-high Observatory Console Deck (never obscures torso or face!)
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(-0.34, 0.16, 0.56);
    consoleGroup.rotation.y = 0.24;
    this.stationGroup.add(consoleGroup);

    const legGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 0.96, 10));
    const legL = new THREE.Mesh(legGeo, titaniumMat);
    legL.position.set(-0.44, 0.48, 0);
    legL.castShadow = true;
    consoleGroup.add(legL);

    const legR = new THREE.Mesh(legGeo, titaniumMat);
    legR.position.set(0.44, 0.48, 0);
    legR.castShadow = true;
    consoleGroup.add(legR);

    const deskBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.24, 0.12, 0.56)),
      carbonMat
    );
    deskBody.position.set(0, 0.98, 0);
    deskBody.rotation.x = 0.24;
    deskBody.castShadow = true;
    consoleGroup.add(deskBody);

    const deskTrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.28, 0.035, 0.59)),
      brassMat
    );
    deskTrim.position.set(0, 0.93, 0.01);
    deskTrim.rotation.x = 0.24;
    consoleGroup.add(deskTrim);

    // Illuminated cryptographic switch rows on console deck
    this.consoleAccentBarMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf5b841 }));
    const keyStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.92, 0.025, 0.14)),
      this.consoleAccentBarMat
    );
    keyStrip.position.set(0, 1.05, 0.04);
    keyStrip.rotation.x = 0.24;
    consoleGroup.add(keyStrip);

    const padColors = [0x10b981, 0x38bdf8, 0xf5b841, 0xef4444];
    const padGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.026, 0.11));
    for (let i = 0; i < padColors.length; i++) {
      const padMat = trackMat(new THREE.MeshBasicMaterial({ color: padColors[i] }));
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(-0.33 + i * 0.22, 1.07, -0.11);
      pad.rotation.x = 0.24;
      consoleGroup.add(pad);
    }

    // Raised Procedural CanvasTexture HotStuff/PBFT Quorum Monitor positioned cleanly to Architect's left
    const screenArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.036, 0.046, 0.62, 10)),
      brassMat
    );
    screenArm.position.set(-0.62, 1.24, -0.08);
    screenArm.rotation.z = 0.16;
    consoleGroup.add(screenArm);

    const monitorPivot = new THREE.Group();
    monitorPivot.position.set(-0.72, 1.56, -0.06);
    monitorPivot.rotation.set(-0.08, 0.28, 0);
    consoleGroup.add(monitorPivot);

    const bezelMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.22, 0.72, 0.075)),
      carbonMat
    );
    bezelMesh.castShadow = true;
    monitorPivot.add(bezelMesh);

    const bezelFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.26, 0.76, 0.045)),
      brassMat
    );
    bezelFrame.position.z = -0.018;
    monitorPivot.add(bezelFrame);

    const createdCanvas = createObservatoryConsoleCanvas();
    this.consoleCanvas = createdCanvas.canvas;
    this.consoleTexture = createdCanvas.texture;
    if (this.consoleTexture && registry) {
      registry.track(this.consoleTexture);
    }

    const screenMat = trackMat(
      new THREE.MeshBasicMaterial(
        this.consoleTexture
          ? { map: this.consoleTexture, color: 0xffffff }
          : { color: 0x12223d }
      )
    );
    const screenPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.14, 0.64)), screenMat);
    screenPlane.position.z = 0.041;
    monitorPivot.add(screenPlane);

    // Subtle back readout glow strip on rear of console display
    const rearStatusStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.84, 0.045, 0.02)),
      this.consoleAccentBarMat
    );
    rearStatusStrip.position.set(0, 0.26, -0.045);
    monitorPivot.add(rearStatusStrip);

    // =========================================================================
    // 2. SCULPTED 3D CONSENSUS PROTOCOL ARCHITECT / CHIEF VALIDATOR OPERATOR
    // =========================================================================
    this.architectGroup.position.set(0.22, 0.16, -0.06);
    this.stationGroup.add(this.architectGroup);

    // Polished Boots & Tailored Midnight-Navy Trousers (feet firmly planted at y = 0)
    const bootGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.14, 0.28));
    const bootTrimGeo = trackGeo(new THREE.BoxGeometry(0.17, 0.032, 0.29));
    const legUpperGeo = trackGeo(new THREE.CapsuleGeometry(0.092, 0.44, 6, 12));
    const legLowerGeo = trackGeo(new THREE.CapsuleGeometry(0.076, 0.42, 6, 12));

    for (const side of [-1, 1] as const) {
      const lx = side * 0.155;
      const boot = new THREE.Mesh(bootGeo, bootMat);
      boot.position.set(lx, 0.07, 0.04);
      boot.castShadow = true;
      this.architectGroup.add(boot);

      const bTrim = new THREE.Mesh(bootTrimGeo, brassMat);
      bTrim.position.set(lx, 0.025, 0.04);
      this.architectGroup.add(bTrim);

      const lowerLeg = new THREE.Mesh(legLowerGeo, trouserMat);
      lowerLeg.position.set(lx, 0.39, 0.0);
      lowerLeg.castShadow = true;
      this.architectGroup.add(lowerLeg);

      const upperLeg = new THREE.Mesh(legUpperGeo, trouserMat);
      upperLeg.position.set(lx, 0.86, 0.0);
      upperLeg.castShadow = true;
      this.architectGroup.add(upperLeg);
    }

    // Pelvis / Waist Anchor + Flared Midnight-Blue Coat Tails
    const waistMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.26, 14)),
      coatMat
    );
    waistMesh.position.set(0, 1.12, 0);
    waistMesh.scale.set(1.12, 1.0, 0.82);
    waistMesh.castShadow = true;
    this.architectGroup.add(waistMesh);

    // Open-front architectural coat tails flanking legs
    const tailGeo = trackGeo(new THREE.CylinderGeometry(0.27, 0.36, 0.42, 16, 1, false, Math.PI * 0.18, Math.PI * 1.64));
    const coatTails = new THREE.Mesh(tailGeo, coatMat);
    coatTails.position.set(0, 0.90, -0.02);
    coatTails.rotation.y = Math.PI;
    coatTails.scale.set(1.12, 1.0, 0.86);
    coatTails.castShadow = true;
    this.architectGroup.add(coatTails);

    // Brass belt buckle & waist trim
    const belt = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.255, 0.255, 0.055, 16)),
      bootMat
    );
    belt.position.set(0, 1.22, 0);
    belt.scale.set(1.12, 1.0, 0.83);
    this.architectGroup.add(belt);

    const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.075, 0.05)), brassMat);
    buckle.position.set(0, 1.22, 0.21);
    this.architectGroup.add(buckle);

    // Breathing Upper Torso Group
    this.torsoGroup.position.set(0, 1.24, 0);
    this.architectGroup.add(this.torsoGroup);

    // Tailored Midnight-Blue Observatory Coat Chest
    const chestMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32, 0.245, 0.78, 16)),
      coatMat
    );
    chestMesh.position.set(0, 0.39, 0);
    chestMesh.scale.set(1.15, 1.0, 0.76);
    chestMesh.castShadow = true;
    this.torsoGroup.add(chestMesh);

    // Structured Shoulders
    const shoulderBar = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.125, 0.56, 6, 12)),
      coatMat
    );
    shoulderBar.rotation.z = Math.PI / 2;
    shoulderBar.position.set(0, 0.73, 0);
    shoulderBar.castShadow = true;
    this.torsoGroup.add(shoulderBar);

    // Brass Epaulettes on both shoulders
    const epauletteGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.032, 0.09));
    for (const side of [-1, 1] as const) {
      const ep = new THREE.Mesh(epauletteGeo, brassMat);
      ep.position.set(side * 0.28, 0.84, 0.0);
      ep.rotation.z = -side * 0.14;
      this.torsoGroup.add(ep);
    }

    // Crisp Ivory Dress Shirt V-Front + Silk Tie + Gold Tie Bar
    const shirtFront = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.16, 0.05, 0.42, 8)),
      ivoryShirtMat
    );
    shirtFront.position.set(0, 0.59, 0.175);
    shirtFront.scale.set(1.0, 1.0, 0.35);
    this.torsoGroup.add(shirtFront);

    const shirtCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.135, 0.155, 0.10, 14)),
      ivoryShirtMat
    );
    shirtCollar.position.set(0, 0.80, 0.02);
    this.torsoGroup.add(shirtCollar);

    const tieMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.062, 0.34, 0.028)), tieMat);
    tieMesh.position.set(0, 0.59, 0.228);
    this.torsoGroup.add(tieMesh);

    const tieBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.074, 0.016, 0.036)), brassMat);
    tieBar.position.set(0, 0.58, 0.236);
    this.torsoGroup.add(tieBar);

    // Sculpted Gold-Piped Coat Lapels + Double-Breasted Brass Buttons + Chief Validator Crest
    const lapelGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.42, 0.042));
    const lapelPipingGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.43, 0.048));
    for (const side of [-1, 1] as const) {
      const lapel = new THREE.Mesh(lapelGeo, coatMat);
      lapel.position.set(side * 0.125, 0.57, 0.205);
      lapel.rotation.z = -side * 0.24;
      this.torsoGroup.add(lapel);

      const pipe = new THREE.Mesh(lapelPipingGeo, brassMat);
      pipe.position.set(side * 0.165, 0.57, 0.212);
      pipe.rotation.z = -side * 0.24;
      this.torsoGroup.add(pipe);
    }

    const buttonGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 8));
    for (let row = 0; row < 3; row++) {
      for (const side of [-1, 1] as const) {
        const btn = new THREE.Mesh(buttonGeo, brassMat);
        btn.position.set(side * 0.088, 0.14 + row * 0.11, 0.215);
        this.torsoGroup.add(btn);
      }
    }

    // Chief Validator Emerald-Gold Chest Insignia
    const crestPin = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.036, 0)), emeraldGlowMat);
    crestPin.position.set(0.18, 0.56, 0.232);
    crestPin.scale.set(1.0, 1.25, 0.45);
    this.torsoGroup.add(crestPin);

    // Neck + Expressive Articulated Head Pivot
    const neckMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.092, 0.106, 0.19, 12)),
      skinMat
    );
    neckMesh.position.set(0, 0.89, 0.01);
    this.torsoGroup.add(neckMesh);

    this.headPivot.position.set(0, 0.96, 0.01);
    this.torsoGroup.add(this.headPivot);

    // Head Cranium & Bright Open Expressive Face (+Z is front face!)
    const headMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.268, 24, 20)), skinMat);
    headMesh.position.set(0, 0.27, 0);
    headMesh.scale.set(0.94, 1.08, 0.96);
    headMesh.castShadow = true;
    this.headPivot.add(headMesh);

    // Sculpted Ears
    const earGeo = trackGeo(new THREE.SphereGeometry(0.056, 10, 10));
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.position.set(side * 0.242, 0.268, -0.02);
      ear.scale.set(0.55, 1.15, 0.78);
      this.headPivot.add(ear);
    }

    // Sculpted Warm Nose
    const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.032, 0.082, 10)), skinMat);
    nose.position.set(0, 0.262, 0.256);
    nose.rotation.x = Math.PI * 0.42;
    this.headPivot.add(nose);

    // Soft Warm Cheek Blush
    const blushGeo = trackGeo(new THREE.CircleGeometry(0.044, 14));
    for (const side of [-1, 1] as const) {
      const blush = new THREE.Mesh(blushGeo, blushMat);
      blush.position.set(side * 0.132, 0.238, 0.222);
      blush.rotation.y = side * 0.34;
      this.headPivot.add(blush);
    }

    // 3D Expressive Eyes (White Sclera + Iris + Pupil + Bright White Catchlight + Blinking Eyelids)
    const scleraGeo = trackGeo(new THREE.SphereGeometry(0.044, 14, 12));
    const irisGeo = trackGeo(new THREE.SphereGeometry(0.026, 12, 10));
    const pupilGeo = trackGeo(new THREE.SphereGeometry(0.0145, 10, 8));
    const catchGeo = trackGeo(new THREE.SphereGeometry(0.009, 8, 8));
    const eyelidGeo = trackGeo(new THREE.SphereGeometry(0.047, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48));
    const browGeo = trackGeo(new THREE.CapsuleGeometry(0.012, 0.068, 4, 8));

    const buildEye = (side: -1 | 1): { eyelid: THREE.Mesh; brow: THREE.Mesh } => {
      const ex = side * 0.088;
      const ey = 0.308;
      const ez = 0.218;

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.position.set(ex, ey, ez);
      sclera.scale.set(1.06, 0.90, 0.56);
      this.headPivot.add(sclera);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.set(ex, ey, ez + 0.018);
      iris.scale.set(1.0, 1.0, 0.55);
      this.headPivot.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(ex, ey, ez + 0.027);
      pupil.scale.set(1.0, 1.0, 0.52);
      this.headPivot.add(pupil);

      const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
      catchlight.position.set(ex + 0.014, ey + 0.013, ez + 0.036);
      this.headPivot.add(catchlight);

      // Skin-toned upper eyelid pivoted cleanly above sclera for smooth natural blinking
      const eyelid = new THREE.Mesh(eyelidGeo, skinMat);
      eyelid.position.set(ex, ey + 0.004, ez + 0.004);
      eyelid.scale.set(1.08, 0.94, 0.62);
      eyelid.rotation.x = -0.78;
      this.headPivot.add(eyelid);

      // Arched Eyebrow
      const brow = new THREE.Mesh(browGeo, browMat);
      brow.position.set(ex, ey + 0.072, ez + 0.020);
      brow.rotation.z = Math.PI / 2 - side * 0.14;
      this.headPivot.add(brow);

      return { eyelid, brow };
    };

    const leftEyeRig = buildEye(-1);
    const rightEyeRig = buildEye(1);
    this.leftEyelid = leftEyeRig.eyelid;
    this.rightEyelid = rightEyeRig.eyelid;
    this.leftBrow = leftEyeRig.brow;
    this.rightBrow = rightEyeRig.brow;

    // Golden-Rimmed Observatory Glasses (machined gold rims + bridge + temple arms + subtle lenses)
    const rimGeo = trackGeo(new THREE.TorusGeometry(0.062, 0.008, 8, 24));
    const lensGeo = trackGeo(new THREE.CircleGeometry(0.056, 18));
    const templeGeo = trackGeo(new THREE.CylinderGeometry(0.0065, 0.0065, 0.28, 6));
    templeGeo.rotateX(Math.PI / 2);

    for (const side of [-1, 1] as const) {
      const gx = side * 0.090;
      const rim = new THREE.Mesh(rimGeo, brassMat);
      rim.position.set(gx, 0.306, 0.264);
      this.headPivot.add(rim);

      const lens = new THREE.Mesh(lensGeo, glassesLensMat);
      lens.position.set(gx, 0.306, 0.263);
      this.headPivot.add(lens);

      const temple = new THREE.Mesh(templeGeo, brassMat);
      temple.position.set(side * 0.195, 0.306, 0.13);
      temple.rotation.y = side * 0.28;
      this.headPivot.add(temple);
    }

    const glassesBridge = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.0075, 0.0075, 0.056, 8)),
      brassMat
    );
    glassesBridge.rotation.z = Math.PI / 2;
    glassesBridge.position.set(0, 0.314, 0.266);
    this.headPivot.add(glassesBridge);

    // Warm Expressive Upward-Curving Smiling Mouth
    const smileArc = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.064, 0.010, 8, 18, Math.PI * 0.76)),
      smileMat
    );
    smileArc.position.set(0, 0.238, 0.238);
    smileArc.rotation.z = Math.PI * 1.12;
    this.headPivot.add(smileArc);

    // STRICTLY BACK-TILTED SCULPTED HAIR (NEVER COVERS FOREHEAD OR FACE!)
    // thetaLength = 0.46*PI, rotation.x = -0.64, z = -0.088 -> hairline stays high & strictly behind face plane!
    const hairCrown = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.288, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.46)),
      hairMat
    );
    hairCrown.position.set(0, 0.318, -0.088);
    hairCrown.rotation.x = -0.64;
    hairCrown.castShadow = true;
    this.headPivot.add(hairCrown);

    // Rear occipital hair volume (strictly behind z = -0.04)
    const hairBack = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.252, 18, 14)), hairMat);
    hairBack.position.set(0, 0.235, -0.132);
    hairBack.scale.set(0.98, 1.06, 0.86);
    hairBack.castShadow = true;
    this.headPivot.add(hairBack);

    // Swept-back side locks + distinguished silver-slate temple streaks (strictly behind glasses plane)
    const sideLockGeo = trackGeo(new THREE.CapsuleGeometry(0.062, 0.17, 6, 10));
    const silverStreakGeo = trackGeo(new THREE.CapsuleGeometry(0.024, 0.11, 4, 8));
    for (const side of [-1, 1] as const) {
      const sideLock = new THREE.Mesh(sideLockGeo, hairMat);
      sideLock.position.set(side * 0.232, 0.338, -0.072);
      sideLock.rotation.set(-0.48, 0, -side * 0.14);
      this.headPivot.add(sideLock);

      const streak = new THREE.Mesh(silverStreakGeo, silverHairMat);
      streak.position.set(side * 0.252, 0.305, -0.055);
      streak.rotation.set(-0.52, 0, -side * 0.12);
      this.headPivot.add(streak);
    }

    // Swept-back sculpted architectural pompadour crest wave (strictly above/behind hairline!)
    const crownWave = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.082, 0.21, 6, 12)),
      hairMat
    );
    crownWave.position.set(0, 0.542, -0.036);
    crownWave.rotation.x = 1.32;
    this.headPivot.add(crownWave);

    // Articulated Left Arm (operates the illuminated Observatory Console!)
    const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.076, 0.30, 6, 10));
    const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.064, 0.28, 6, 10));
    const cuffGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.068, 0.05, 10));
    const handGeo = trackGeo(new THREE.SphereGeometry(0.064, 10, 10));

    this.leftShoulderPivot.position.set(-0.37, 0.72, 0.02);
    this.torsoGroup.add(this.leftShoulderPivot);

    const leftUpper = new THREE.Mesh(upperArmGeo, coatMat);
    leftUpper.position.set(0, -0.18, 0);
    leftUpper.castShadow = true;
    this.leftShoulderPivot.add(leftUpper);

    this.leftElbowPivot.position.set(0, -0.35, 0);
    this.leftShoulderPivot.add(this.leftElbowPivot);

    const leftForearm = new THREE.Mesh(forearmGeo, coatMat);
    leftForearm.position.set(0, -0.17, 0);
    leftForearm.castShadow = true;
    this.leftElbowPivot.add(leftForearm);

    const leftCuff = new THREE.Mesh(cuffGeo, brassMat);
    leftCuff.position.set(0, -0.31, 0);
    this.leftElbowPivot.add(leftCuff);

    const leftHand = new THREE.Mesh(handGeo, skinMat);
    leftHand.position.set(0, -0.38, 0.02);
    leftHand.scale.set(0.92, 1.15, 0.75);
    this.leftElbowPivot.add(leftHand);

    // Articulated Right Arm (gestures gracefully toward Leader / Quorum / Trap / Crown!)
    this.rightShoulderPivot.position.set(0.37, 0.72, 0.02);
    this.torsoGroup.add(this.rightShoulderPivot);

    const rightUpper = new THREE.Mesh(upperArmGeo, coatMat);
    rightUpper.position.set(0, -0.18, 0);
    rightUpper.castShadow = true;
    this.rightShoulderPivot.add(rightUpper);

    this.rightElbowPivot.position.set(0, -0.35, 0);
    this.rightShoulderPivot.add(this.rightElbowPivot);

    const rightForearm = new THREE.Mesh(forearmGeo, coatMat);
    rightForearm.position.set(0, -0.17, 0);
    rightForearm.castShadow = true;
    this.rightElbowPivot.add(rightForearm);

    const rightCuff = new THREE.Mesh(cuffGeo, brassMat);
    rightCuff.position.set(0, -0.31, 0);
    this.rightElbowPivot.add(rightCuff);

    const rightHand = new THREE.Mesh(handGeo, skinMat);
    rightHand.position.set(0, -0.38, 0.02);
    rightHand.scale.set(0.92, 1.15, 0.75);
    this.rightElbowPivot.add(rightHand);

    // Sleek Burnished-Brass Protocol Director Stylus held in right hand
    const stylusShaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.016, 0.020, 0.44, 8)),
      brassMat
    );
    stylusShaft.position.set(0.02, -0.42, 0.16);
    stylusShaft.rotation.x = Math.PI * 0.44;
    this.rightElbowPivot.add(stylusShaft);

    this.stylusTipMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    const stylusTip = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.042, 0)),
      this.stylusTipMat
    );
    stylusTip.position.set(0.02, -0.45, 0.39);
    this.rightElbowPivot.add(stylusTip);

    tagTree(this.stationGroup, 'isHeroSubject', true);

    // =========================================================================
    // 3. GOLDEN LEADER-BATON + SIGNED QUORUM CERTIFICATE SHUTTLES
    // =========================================================================
    this.batonCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf5b841,
        emissiveIntensity: 1.05,
        roughness: 0.18,
        metalness: 0.65
      })
    );

    const batonShaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 1.18, 12)),
      brassMat
    );
    batonShaft.rotation.z = Math.PI / 2;
    this.leaderBatonGroup.add(batonShaft);

    const batonCore = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.24, 0)),
      this.batonCoreMat
    );
    this.leaderBatonGroup.add(batonCore);

    const batonTipGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.28, 8));
    const batonTipL = new THREE.Mesh(batonTipGeo, this.batonCoreMat);
    batonTipL.rotation.z = Math.PI / 2;
    batonTipL.position.x = -0.72;
    this.leaderBatonGroup.add(batonTipL);

    const batonTipR = new THREE.Mesh(batonTipGeo, this.batonCoreMat);
    batonTipR.rotation.z = -Math.PI / 2;
    batonTipR.position.x = 0.72;
    this.leaderBatonGroup.add(batonTipR);

    this.batonRingA = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.38, 0.032, 8, 24)),
      brassMat
    );
    this.leaderBatonGroup.add(this.batonRingA);

    this.batonRingB = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.46, 0.024, 8, 24)),
      cyanGlowMat
    );
    this.batonRingB.rotation.x = Math.PI / 2;
    this.leaderBatonGroup.add(this.batonRingB);

    tagTree(this.leaderBatonGroup, 'losIgnore', true);
    this.root.add(this.leaderBatonGroup);

    // 6 Signed Quorum Certificate Shuttles (winged brass-and-cyan BLS couriers)
    const shuttleNoseGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.42, 6));
    shuttleNoseGeo.rotateX(Math.PI / 2);
    const shuttleTailGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.24, 6));
    shuttleTailGeo.rotateX(-Math.PI / 2);
    const shuttleWingGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.028, 0.16));
    const shuttleHaloGeo = trackGeo(new THREE.TorusGeometry(0.22, 0.018, 6, 18));
    const shuttleWingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.78,
        roughness: 0.22,
        metalness: 0.42
      })
    );
    const shuttleGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xa7f3d0 }));

    for (let i = 0; i < MAX_QC_SHUTTLES; i++) {
      const g = new THREE.Group();
      const nose = new THREE.Mesh(shuttleNoseGeo, brassMat);
      nose.position.z = 0.14;
      g.add(nose);

      const tail = new THREE.Mesh(shuttleTailGeo, shuttleGlowMat);
      tail.position.z = -0.18;
      g.add(tail);

      const wings = new THREE.Mesh(shuttleWingGeo, shuttleWingMat);
      wings.position.z = -0.02;
      g.add(wings);

      const halo = new THREE.Mesh(shuttleHaloGeo, shuttleGlowMat);
      g.add(halo);

      tagTree(g, 'losIgnore', true);
      this.root.add(g);
      this.qcShuttles.push({
        group: g,
        halo,
        phaseOffset: i / MAX_QC_SHUTTLES,
        speedBias: 0.38 + (i % 3) * 0.09,
        arcLift: 1.55 + (i % 2) * 0.65
      });
    }

    // =========================================================================
    // 4. ROGUE EQUIVOCATING BYZANTINE NODE TRAP + EMERALD 2f+1 HONEST SHIELDS
    // =========================================================================
    const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.54, 0));
    this.forgedShardLeft = new THREE.Mesh(shardGeo, crimsonShardMat);
    this.forgedShardLeft.scale.set(0.68, 1.52, 0.64);
    this.forgedShardLeft.rotation.z = 0.26;
    this.byzantineTrapGroup.add(this.forgedShardLeft);

    this.forgedShardRight = new THREE.Mesh(shardGeo, crimsonShardMat);
    this.forgedShardRight.scale.set(0.68, 1.52, 0.64);
    this.forgedShardRight.rotation.z = -0.26;
    this.byzantineTrapGroup.add(this.forgedShardRight);

    this.forgedForkRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.84, 0.052, 8, 24)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b52 }))
    );
    this.forgedForkRing.rotation.x = Math.PI / 2;
    this.byzantineTrapGroup.add(this.forgedForkRing);

    // Amber/Crimson Cryptographic Slashing Containment Cage (hollow octagonal locking crowns + 8 bars)
    const cageCollarGeo = trackGeo(new THREE.TorusGeometry(1.22, 0.11, 8, 8));
    cageCollarGeo.rotateX(Math.PI / 2);
    const cageInnerLipGeo = trackGeo(new THREE.TorusGeometry(1.06, 0.055, 8, 24));
    cageInnerLipGeo.rotateX(Math.PI / 2);

    const upperCollar = new THREE.Mesh(cageCollarGeo, amberCageBarMat);
    const upperLip = new THREE.Mesh(cageInnerLipGeo, crimsonShardMat);
    upperLip.position.y = -0.06;
    this.containmentCageUpper.add(upperCollar, upperLip);
    this.byzantineTrapGroup.add(this.containmentCageUpper);

    const lowerCollar = new THREE.Mesh(cageCollarGeo, amberCageBarMat);
    const lowerLip = new THREE.Mesh(cageInnerLipGeo, crimsonShardMat);
    lowerLip.position.y = 0.06;
    this.containmentCageLower.add(lowerCollar, lowerLip);
    this.byzantineTrapGroup.add(this.containmentCageLower);

    // 8 glowing vertical cryptographic laser containment bars locked tightly between upper & lower crowns
    const barGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 2.08, 6));
    const barsGroup = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bar = new THREE.Mesh(barGeo, i % 2 === 0 ? amberCageBarMat : crimsonShardMat);
      bar.position.set(Math.cos(a) * 1.20, 0, Math.sin(a) * 1.20);
      barsGroup.add(bar);
    }
    this.byzantineTrapGroup.add(barsGroup);

    // Translucent octagonal crimson-amber containment energy membrane
    const cageShellMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.containmentCageShell = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.16, 1.16, 2.02, 8, 1, true)),
      cageShellMat
    );
    this.byzantineTrapGroup.add(this.containmentCageShell);

    // Counter-rotating amber/crimson slashing gyro rings
    this.containmentGyroA = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.48, 0.052, 8, 32)),
      amberCageBarMat
    );
    this.containmentGyroA.rotation.x = Math.PI * 0.36;
    this.byzantineTrapGroup.add(this.containmentGyroA);

    this.containmentGyroB = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.62, 0.040, 8, 32)),
      crimsonShardMat
    );
    this.containmentGyroB.rotation.z = Math.PI * 0.32;
    this.byzantineTrapGroup.add(this.containmentGyroB);

    tagTree(this.byzantineTrapGroup, 'losIgnore', true);
    this.byzantineTrapGroup.visible = false;
    this.root.add(this.byzantineTrapGroup);

    // Crimson equivocation tether linking rogue obelisk to trapped forged shard
    const tetherGeo = trackGeo(new THREE.BufferGeometry());
    tetherGeo.setAttribute('position', new THREE.BufferAttribute(this.rogueTetherPositions, 3));
    const tetherMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0xff3b52,
        transparent: true,
        opacity: 0.85
      })
    );
    this.rogueTetherLine = new THREE.Line(tetherGeo, tetherMat);
    this.rogueTetherLine.frustumCulled = false;
    this.rogueTetherLine.userData.losIgnore = true;
    this.rogueTetherLine.visible = false;
    this.root.add(this.rogueTetherLine);

    // Pre-allocated pool of 22 Emerald Hexagonal Aegis Shields for honest 2f+1 pillars
    const shieldPlateGeo = trackGeo(new THREE.CircleGeometry(0.64, 6));
    const shieldRimGeo = trackGeo(new THREE.RingGeometry(0.56, 0.70, 6));
    for (let i = 0; i < MAX_HONEST_SHIELDS; i++) {
      const sg = new THREE.Group();
      const plateMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x10b981,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      const rimMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.90,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      const plate = new THREE.Mesh(shieldPlateGeo, plateMat);
      const rim = new THREE.Mesh(shieldRimGeo, rimMat);
      sg.add(plate, rim);
      sg.visible = false;
      tagTree(sg, 'losIgnore', true);
      this.honestShieldGroup.add(sg);
      this.honestShieldPool.push({ group: sg, plateMat, rimMat });
    }
    this.root.add(this.honestShieldGroup);

    // Continuous Emerald Aegis Protection Link Ribbon chaining honest 2f+1 pillars together
    const aegisGeo = trackGeo(new THREE.BufferGeometry());
    aegisGeo.setAttribute('position', new THREE.BufferAttribute(this.honestAegisLinkPositions, 3));
    aegisGeo.setDrawRange(0, 0);
    this.honestAegisLinkMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.85
      })
    );
    this.honestAegisLinkLine = new THREE.LineSegments(aegisGeo, this.honestAegisLinkMat);
    this.honestAegisLinkLine.frustumCulled = false;
    this.honestAegisLinkLine.userData.losIgnore = true;
    this.root.add(this.honestAegisLinkLine);

    // =========================================================================
    // 5. EMERALD FINALIZED BLOCK CROWN SEAL (Crowning Ziggurat Apex on Phase 4)
    // =========================================================================
    const crownTorus = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.48, 0.092, 10, 36)),
      brassMat
    );
    crownTorus.rotation.x = Math.PI / 2;
    this.finalityOuterRing.add(crownTorus);

    const crownEmeraldBand = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.36, 0.052, 8, 36)),
      emeraldGlowMat
    );
    crownEmeraldBand.rotation.x = Math.PI / 2;
    this.finalityOuterRing.add(crownEmeraldBand);

    // 8 Sculpted Emerald-Gold Crown Keystone Finials
    const finialGeo = trackGeo(new THREE.OctahedronGeometry(0.18, 0));
    const finialPinGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.06, 0.42, 6));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rx = Math.cos(a) * 1.48;
      const rz = Math.sin(a) * 1.48;
      const pin = new THREE.Mesh(finialPinGeo, brassMat);
      pin.position.set(rx, 0.22, rz);
      this.finalityOuterRing.add(pin);

      const gem = new THREE.Mesh(finialGeo, emeraldGlowMat);
      gem.position.set(rx, 0.50, rz);
      gem.scale.set(0.82, 1.45, 0.82);
      this.finalityOuterRing.add(gem);
    }
    this.finalityCrownGroup.add(this.finalityOuterRing);

    // Counter-rotating Emerald Finality Sigil Disc
    const discMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.finalityInnerDisc = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.88, 1.32, 32)),
      discMat
    );
    this.finalityInnerDisc.rotation.x = -Math.PI / 2;
    this.finalityCrownGroup.add(this.finalityInnerDisc);

    // Ascending translucent emerald finality aura cylinder
    const auraMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.finalityAuraBeams = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.18, 1.46, 1.95, 16, 1, true)),
      auraMat
    );
    this.finalityAuraBeams.position.y = 0.96;
    this.finalityCrownGroup.add(this.finalityAuraBeams);

    tagTree(this.finalityCrownGroup, 'losIgnore', true);
    this.finalityCrownGroup.visible = false;
    this.root.add(this.finalityCrownGroup);

    // Initial procedural console canvas paint
    this.repaintConsoleDisplay('LEADER_PROPOSE', 'OBSIDIAN_QUORUM');
  }

  public syncContext(ctx: LivingActorsSyncContext): void {
    this.zigguratCenter.copy(ctx.zigguratCenter);
    this.leaderAnchor = ctx.anchors.find((a) => a.isLeader) ?? ctx.anchors[0] ?? null;
    this.honestAnchors = ctx.anchors.filter(
      (a) => (a.isHonest || a.isLeader) && !a.isQuarantined && !a.isMinorityPartition
    );

    // Choose quarantined validator for Byzantine Trap; fallback to prominent front-left pillar if 0 quarantined
    const quarantined = ctx.anchors.find((a) => a.isQuarantined);
    if (quarantined) {
      this.rogueAnchor = quarantined;
    } else if (ctx.anchors.length > 0) {
      const fallbackIdx = Math.min(ctx.anchors.length - 1, Math.floor(ctx.anchors.length * 0.78));
      this.rogueAnchor = ctx.anchors[fallbackIdx];
    } else {
      this.rogueAnchor = null;
    }

    this.lastRoundSummary = {
      view: ctx.round.pacemaker.effectiveView,
      height: ctx.round.threeChain[ctx.round.threeChain.length - 1]?.height ?? 104,
      active: ctx.round.protocolInvariant.activeValidatorCount,
      total: ctx.round.protocolInvariant.validatorCount,
      quorum: ctx.round.protocolInvariant.quorumThreshold,
      committed: ctx.round.metrics.committed
    };

    // Position Honest 2f+1 Aegis Shields & Aegis Link Ribbon vertices cleanly (zero per-frame alloc)
    let linkFloats = 0;
    const activeHonest = this.honestAnchors;
    for (let i = 0; i < MAX_HONEST_SHIELDS; i++) {
      const shieldRig = this.honestShieldPool[i];
      if (i < activeHonest.length) {
        const a = activeHonest[i];
        // Place hexagonal shield slightly inward from the pillar toward the central Ziggurat
        this.tmpA.set(a.x, a.topY - 0.35, a.z);
        this.tmpB.set(this.zigguratCenter.x, a.topY - 0.35, this.zigguratCenter.z);
        this.tmpC.subVectors(this.tmpB, this.tmpA).normalize();
        shieldRig.group.position.set(
          a.x + this.tmpC.x * 0.72,
          a.topY - 0.32,
          a.z + this.tmpC.z * 0.72
        );
        shieldRig.group.lookAt(this.tmpB);

        if (i + 1 < activeHonest.length && linkFloats + 6 <= MAX_AEGIS_LINK_VERTS) {
          const next = activeHonest[i + 1];
          this.honestAegisLinkPositions[linkFloats] = a.x;
          this.honestAegisLinkPositions[linkFloats + 1] = a.topY + 0.16;
          this.honestAegisLinkPositions[linkFloats + 2] = a.z;
          this.honestAegisLinkPositions[linkFloats + 3] = next.x;
          this.honestAegisLinkPositions[linkFloats + 4] = next.topY + 0.16;
          this.honestAegisLinkPositions[linkFloats + 5] = next.z;
          linkFloats += 6;
        }
      } else {
        shieldRig.group.visible = false;
      }
    }

    const posAttr = this.honestAegisLinkLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    this.honestAegisLinkLine.geometry.setDrawRange(0, linkFloats / 3);
  }

  public update(
    elapsedSec: number,
    snapshot: ConsensusActivitySnapshot,
    lightingMode: StudioLightingMode,
    scratch: StageScratchPool
  ): void {
    const w = snapshot.weights;
    const motion = snapshot.reducedMotion ? 0.25 : 1.0;

    // 1. Repaint Console CanvasTexture ONLY on discrete phase/round/lighting change!
    this.repaintConsoleDisplay(snapshot.phaseId, lightingMode);

    // Console accent bar & stylus glow color aligned with active phase
    this.consoleAccentBarMat.color.set(snapshot.phaseSpec.accentHex);
    this.stylusTipMat.color.set(snapshot.phaseSpec.accentHex);

    // 2. Animate Sculpted 3D Protocol Architect (breathing, blinking, gaze, console typing, phase gestures!)
    const breath = Math.sin(elapsedSec * 2.15) * 0.014 * motion;
    this.torsoGroup.position.y = 1.24 + breath;
    this.torsoGroup.scale.y = 1.0 + breath * 0.45;
    this.torsoGroup.rotation.y = w.architectHeadYaw * 0.35;

    // Expressive head tracking + subtle confident nods
    const nod = Math.sin(elapsedSec * 1.9 + snapshot.phaseIndex) * 0.042 * motion;
    this.headPivot.rotation.y = w.architectHeadYaw * 0.85;
    this.headPivot.rotation.x = -w.architectHeadPitch + nod;
    this.headPivot.rotation.z = Math.sin(elapsedSec * 1.1) * 0.03 * motion;

    // Natural human blinking every ~3.4 seconds (brief 140ms blink pulse)
    const blinkCycle = elapsedSec % 3.4;
    const blinkAmt =
      blinkCycle > 3.24 ? Math.sin(((blinkCycle - 3.24) / 0.16) * Math.PI) : 0;
    const eyelidRot = -0.82 + blinkAmt * 0.92;
    this.leftEyelid.rotation.x = eyelidRot;
    this.rightEyelid.rotation.x = eyelidRot;

    // Subtle eyebrow expressiveness (slightly lifted on Finality, focused on Byzantine Trap)
    const browLift = w.finalityWeight * 0.012 - w.trapWeight * 0.008;
    this.leftBrow.position.y = 0.380 + browLift;
    this.rightBrow.position.y = 0.380 + browLift;

    // Left arm operating illuminated Observatory Console keys cleanly
    const typingOsc = Math.sin(elapsedSec * (4.6 + w.architectConsoleActivity * 3.8)) * 0.09 * motion;
    this.leftShoulderPivot.rotation.set(-0.68 + typingOsc * 0.45, 0.08, -0.26);
    this.leftElbowPivot.rotation.set(-0.56 - typingOsc * 0.85, 0.06, 0.10);

    // Right arm expressive open choreography gesturing toward active consensus focal point!
    const gestureWave = Math.sin(elapsedSec * 2.4) * 0.10 * motion;
    const rightPitch =
      -0.82 * w.proposeWeight -
      0.74 * w.voteWeight -
      1.18 * w.trapWeight -
      1.58 * w.finalityWeight +
      gestureWave;
    const rightRoll =
      0.66 * w.proposeWeight +
      0.58 * w.voteWeight +
      0.46 * w.trapWeight +
      0.56 * w.finalityWeight;
    this.rightShoulderPivot.rotation.set(rightPitch, -0.14 - w.trapWeight * 0.25, rightRoll);
    this.rightElbowPivot.rotation.set(-0.42 + w.trapWeight * 0.16 + gestureWave * 0.5, 0, -0.14);

    // 3. Animate Golden Leader-Baton (Phase 1 arc flight -> Phase 2 orbit -> Phase 3 guard -> Phase 4 crown dock)
    const leader = this.leaderAnchor;
    const apexX = this.zigguratCenter.x;
    const apexY = 4.95;
    const apexZ = this.zigguratCenter.z;

    if (leader) {
      const start = this.tmpA.set(leader.x, leader.topY + 0.92, leader.z);
      const end = this.tmpB.set(apexX, apexY, apexZ);
      const u = w.batonFlightU;

      // Parabolic proposal flight position
      this.tmpPos.lerpVectors(start, end, u);
      this.tmpPos.y += Math.sin(u * Math.PI) * 2.15;

      // Orbit position around Ziggurat Apex (Phases 2 & 3)
      const orbitAngle = elapsedSec * (1.25 + w.voteWeight * 0.65);
      const orbitR = 1.95;
      this.tmpC.set(
        apexX + Math.cos(orbitAngle) * orbitR,
        apexY + 0.32 + Math.sin(elapsedSec * 2.2) * 0.18,
        apexZ + Math.sin(orbitAngle) * orbitR
      );

      // Finality docked position directly above Ziggurat Crown Seal
      this.tmpD.set(apexX, 5.42 + Math.sin(elapsedSec * 2.0) * 0.08, apexZ);

      const bx =
        this.tmpPos.x * w.proposeWeight +
        this.tmpC.x * (w.voteWeight + w.trapWeight) +
        this.tmpD.x * w.finalityWeight;
      const by =
        this.tmpPos.y * w.proposeWeight +
        this.tmpC.y * (w.voteWeight + w.trapWeight) +
        this.tmpD.y * w.finalityWeight;
      const bz =
        this.tmpPos.z * w.proposeWeight +
        this.tmpC.z * (w.voteWeight + w.trapWeight) +
        this.tmpD.z * w.finalityWeight;

      this.leaderBatonGroup.position.set(bx, by, bz);
      this.leaderBatonGroup.rotation.set(
        w.finalityWeight * (Math.PI / 2) * 0.25,
        elapsedSec * 1.15,
        w.finalityWeight * (Math.PI / 2)
      );
      const bScale = 0.92 + w.proposeWeight * 0.28 + w.finalityWeight * 0.14;
      this.leaderBatonGroup.scale.setScalar(bScale);
      this.batonRingA.rotation.x = elapsedSec * 2.4;
      this.batonRingB.rotation.y = -elapsedSec * 3.1;
      this.batonCoreMat.emissiveIntensity = 0.85 + 0.55 * w.proposeWeight + 0.35 * Math.sin(elapsedSec * 4.0);
      this.leaderBatonGroup.visible = true;
    } else {
      this.leaderBatonGroup.visible = false;
    }

    // 4. Animate Signed Quorum Certificate Shuttles racing between Leader and Honest Replicas
    const peers = this.honestAnchors;
    if (leader && peers.length >= 2) {
      for (let i = 0; i < this.qcShuttles.length; i++) {
        const shuttle = this.qcShuttles[i];
        let peer = peers[(i * 2 + 1) % peers.length];
        if (peer.validatorId === leader.validatorId) {
          peer = peers[(i * 2 + 2) % peers.length];
        }

        const speed = shuttle.speedBias * w.shuttleSpeedMultiplier * motion;
        const cycle = (elapsedSec * speed + shuttle.phaseOffset) % 1;

        if (w.finalityWeight > 0.65) {
          // Celebratory ascending orbital sweep around the Emerald Finalized Block Crown Seal
          const theta = elapsedSec * 1.15 + (i / this.qcShuttles.length) * Math.PI * 2;
          const r = 2.65 + (i % 2) * 0.55;
          const y = 3.85 + Math.sin(theta * 2.0 + i) * 0.55;
          this.tmpPos.set(apexX + Math.cos(theta) * r, y, apexZ + Math.sin(theta) * r);
          const nextTheta = theta + 0.08;
          this.tmpNext.set(
            apexX + Math.cos(nextTheta) * r,
            3.85 + Math.sin(nextTheta * 2.0 + i) * 0.55,
            apexZ + Math.sin(nextTheta) * r
          );
        } else {
          // Bidirectional Pre-Prepare (Leader -> Replica) and 2f+1 Prepare/Commit (Replica -> Leader)
          const inbound = w.voteWeight > 0.45 && i % 2 === 1;
          const fromAnchor = inbound ? peer : leader;
          const toAnchor = inbound ? leader : peer;

          this.tmpA.set(fromAnchor.x, fromAnchor.topY + 0.52, fromAnchor.z);
          this.tmpB.set(toAnchor.x, toAnchor.topY + 0.52, toAnchor.z);

          this.tmpPos.lerpVectors(this.tmpA, this.tmpB, cycle);
          this.tmpPos.y += Math.sin(cycle * Math.PI) * shuttle.arcLift;

          const uNext = Math.min(1, cycle + 0.03);
          this.tmpNext.lerpVectors(this.tmpA, this.tmpB, uNext);
          this.tmpNext.y += Math.sin(uNext * Math.PI) * shuttle.arcLift;
        }

        shuttle.group.position.copy(this.tmpPos);
        shuttle.group.lookAt(this.tmpNext);
        shuttle.halo.rotation.z = elapsedSec * 4.2 + i;
        const sScale = 0.88 + w.voteWeight * 0.30 + w.proposeWeight * 0.14;
        shuttle.group.scale.setScalar(sScale);
        shuttle.group.visible = true;
      }
    } else {
      for (let i = 0; i < this.qcShuttles.length; i++) {
        this.qcShuttles[i].group.visible = false;
      }
    }

    // 5. Animate Rogue Equivocating Byzantine Node Trap (Phase 3) + Honest 2f+1 Emerald Shields
    const trapVisible = w.trapWeight > 0.025 && this.rogueAnchor !== null;
    this.byzantineTrapGroup.visible = trapVisible;
    this.rogueTetherLine.visible = trapVisible;

    if (trapVisible && this.rogueAnchor) {
      const ra = this.rogueAnchor;
      // Intercept forged double-vote shard prominently in open front-left corridor (100% unobstructed Hero view!)
      const trapX = -3.35;
      const trapZ = 1.68;
      const trapY = 2.68 + Math.sin(elapsedSec * 3.1) * 0.10 * motion;

      this.byzantineTrapGroup.position.set(trapX, trapY, trapZ);
      const trapScale = 0.28 + 0.84 * w.trapWeight;
      this.byzantineTrapGroup.scale.setScalar(trapScale);

      // Crimson Forged Double-Vote Shard trembling & attempting to fork apart inside containment cage
      const forkGap = 0.24 + w.rogueForkSplit * 0.32 + Math.sin(elapsedSec * 14.0) * 0.04 * motion;
      this.forgedShardLeft.position.set(-forkGap, Math.sin(elapsedSec * 9.0) * 0.05, 0);
      this.forgedShardRight.position.set(forkGap, -Math.sin(elapsedSec * 9.0) * 0.05, 0);
      this.forgedShardLeft.rotation.y = elapsedSec * 3.6;
      this.forgedShardRight.rotation.y = -elapsedSec * 3.6;
      this.forgedForkRing.rotation.z = elapsedSec * 4.4;

      // Hollow Amber/Crimson Containment Crowns locked flush against the 8 vertical laser bars!
      const clampOffset = 1.02 + (1 - w.cageLockProgress) * 0.28;
      this.containmentCageUpper.position.y = clampOffset;
      this.containmentCageLower.position.y = -clampOffset;
      this.containmentCageUpper.rotation.y = elapsedSec * 1.25;
      this.containmentCageLower.rotation.y = -elapsedSec * 1.25;
      this.containmentCageShell.rotation.y = elapsedSec * 0.75;
      this.containmentGyroA.rotation.y = elapsedSec * 2.2;
      this.containmentGyroB.rotation.x = -elapsedSec * 1.85;

      // Update crimson equivocation tether from rogue pillar apex to trapped forged shard
      this.rogueTetherPositions[0] = ra.x;
      this.rogueTetherPositions[1] = ra.topY + 0.32;
      this.rogueTetherPositions[2] = ra.z;
      this.rogueTetherPositions[3] = trapX;
      this.rogueTetherPositions[4] = trapY;
      this.rogueTetherPositions[5] = trapZ;
      const tetherPosAttr = this.rogueTetherLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      tetherPosAttr.needsUpdate = true;
    }

    // Honest 2f+1 Emerald Aegis Shields + Linked Emerald Ribbon
    const shieldLevel = w.honestShieldIntensity;
    const showShields = shieldLevel > 0.05 && this.honestAnchors.length > 0;
    this.honestAegisLinkLine.visible = showShields;
    this.honestAegisLinkMat.opacity = Math.min(0.92, shieldLevel * 0.88);

    const pulse = 0.88 + 0.12 * Math.sin(elapsedSec * 3.6);
    for (let i = 0; i < this.honestAnchors.length && i < MAX_HONEST_SHIELDS; i++) {
      const rig = this.honestShieldPool[i];
      rig.group.visible = showShields;
      if (showShields) {
        const s = 0.45 + 0.62 * shieldLevel;
        rig.group.scale.setScalar(s);
        rig.plateMat.opacity = 0.08 + 0.24 * shieldLevel * pulse;
        rig.rimMat.opacity = 0.25 + 0.72 * shieldLevel * pulse;
      }
    }

    // 6. Animate Emerald Finalized Block Crown Seal crowning the Ziggurat Core on Phase 4
    const showCrown = w.crownSealDescent > 0.03;
    this.finalityCrownGroup.visible = showCrown;
    if (showCrown) {
      const crownY = 6.55 - w.crownSealDescent * 1.88 + Math.sin(elapsedSec * 2.1) * 0.06 * motion;
      this.finalityCrownGroup.position.set(apexX, crownY, apexZ);
      const crownScale = 0.35 + 0.68 * w.crownSealDescent;
      this.finalityCrownGroup.scale.setScalar(crownScale);
      this.finalityOuterRing.rotation.y = elapsedSec * 0.68;
      this.finalityInnerDisc.rotation.z = -elapsedSec * 1.15;
      this.finalityAuraBeams.rotation.y = elapsedSec * 0.42;
    }

    // Keep scratch parameter explicitly referenced without unused warning
    void scratch;
  }

  private repaintConsoleDisplay(phaseId: ConsensusActivityPhaseId, lightingMode: StudioLightingMode): void {
    const s = this.lastRoundSummary;
    const sig = `${phaseId}|${lightingMode}|${s.view}|${s.height}|${s.active}|${s.total}|${s.committed ? 1 : 0}`;
    if (sig === this.lastConsoleSignature) return;
    this.lastConsoleSignature = sig;

    if (!this.consoleCanvas || !this.consoleTexture) return;
    const ctx = this.consoleCanvas.getContext('2d');
    if (!ctx) return;

    const W = this.consoleCanvas.width;
    const H = this.consoleCanvas.height;

    const accent =
      phaseId === 'LEADER_PROPOSE'
        ? '#f5b841'
        : phaseId === 'QUORUM_VOTE'
          ? '#38bdf8'
          : phaseId === 'BYZANTINE_TRAP'
            ? '#ef4444'
            : '#10b981';

    const phaseTitle =
      phaseId === 'LEADER_PROPOSE'
        ? '01 LEADER PROPOSE'
        : phaseId === 'QUORUM_VOTE'
          ? '02 2f+1 BLS VOTE'
          : phaseId === 'BYZANTINE_TRAP'
            ? '03 BYZANTINE TRAP'
            : '04 FINALITY LOCK';

    const statusLine =
      phaseId === 'LEADER_PROPOSE'
        ? 'PRE-PREPARE BATON DISPATCHED'
        : phaseId === 'QUORUM_VOTE'
          ? 'AGGREGATING 2f+1 BLS SIGNATURES'
          : phaseId === 'BYZANTINE_TRAP'
            ? 'DOUBLE-VOTE CAGED · HONEST SHIELD ON'
            : 'DETERMINISTIC 3-CHAIN SEAL LOCKED';

    // Crisp Observatory Console Background
    ctx.fillStyle = '#091022';
    ctx.fillRect(0, 0, W, H);

    // Outer technical frame
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    // Header band
    ctx.fillStyle = '#111b36';
    ctx.fillRect(14, 14, W - 28, 46);
    ctx.fillStyle = accent;
    ctx.fillRect(14, 14, 10, 46);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 21px Consolas, "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHRONO-BFT // QUORUM OPS', 34, 38);

    // Phase pill badge right
    ctx.fillStyle = accent;
    ctx.fillRect(W - 210, 21, 188, 32);
    ctx.fillStyle = '#070b16';
    ctx.font = '700 15px Consolas, "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(phaseTitle, W - 116, 37);

    // Left mini validator quorum ring diagram
    const cx = 112;
    const cy = 166;
    const ringR = 64;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Inner quorum shield circle
    ctx.strokeStyle = phaseId === 'BYZANTINE_TRAP' || phaseId === 'FINALITY_LOCK' ? '#10b981' : accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.stroke();

    const nodeCount = Math.max(4, Math.min(16, s.total));
    const rogueCount = Math.max(phaseId === 'BYZANTINE_TRAP' ? 2 : 0, s.total - s.active);
    for (let i = 0; i < nodeCount; i++) {
      const a = (i / nodeCount) * Math.PI * 2 - Math.PI / 2;
      const nx = cx + Math.cos(a) * ringR;
      const ny = cy + Math.sin(a) * ringR;
      const isLeader = i === 0;
      const isRogue = i >= nodeCount - rogueCount;
      ctx.fillStyle = isLeader ? '#f5b841' : isRogue ? '#ef4444' : '#10b981';
      ctx.beginPath();
      ctx.arc(nx, ny, isLeader ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 16px Consolas, "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${s.active}/${s.total}`, cx, cy - 5);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 12px Consolas, "Courier New", monospace';
    ctx.fillText(`QC>=${s.quorum}`, cx, cy + 14);

    // Right live telemetry readout block
    const rx = 212;
    ctx.textAlign = 'left';
    ctx.fillStyle = accent;
    ctx.font = '700 15px Consolas, "Courier New", monospace';
    ctx.fillText(statusLine, rx, 96);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 15px Consolas, "Courier New", monospace';
    ctx.fillText(`VIEW V${s.view}  |  HEIGHT #${s.height}`, rx, 130);
    ctx.fillText(`HONEST 2f+1 : ${s.active} NODES`, rx, 158);
    ctx.fillText(
      phaseId === 'BYZANTINE_TRAP' ? 'SLASH CAGE  : LOCKED' : 'HOTSTUFF QC : LINEAR O(n)',
      rx,
      186
    );

    // Quorum bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(rx, 212, 272, 18);
    const ratio = Math.min(1, s.active / Math.max(1, s.total));
    ctx.fillStyle = phaseId === 'BYZANTINE_TRAP' ? '#10b981' : accent;
    ctx.fillRect(rx, 212, Math.round(272 * ratio), 18);

    // 2/3 threshold marker
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(rx + Math.round(272 * 0.667), 208, 3, 26);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 12px Consolas, "Courier New", monospace';
    ctx.fillText('CHIEF VALIDATOR OBSERVATORY · LIVE TELEMETRY', rx, 254);

    this.consoleTexture.needsUpdate = true;
  }

  public dispose(): void {
    if (this.consoleTexture) {
      this.consoleTexture.dispose();
    }
    for (const g of this.ownedGeometries) {
      g.dispose();
    }
    for (const m of this.ownedMaterials) {
      m.dispose();
    }
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
  }
}
