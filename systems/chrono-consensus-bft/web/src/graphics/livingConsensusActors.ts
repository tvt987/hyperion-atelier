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

interface LaserBeamRig {
  readonly group: THREE.Group;
  readonly outerMat: THREE.MeshBasicMaterial;
  readonly coreMat: THREE.MeshBasicMaterial;
  readonly impactFlare: THREE.Mesh;
  readonly flareMat: THREE.MeshBasicMaterial;
}

interface RelaySatelliteRig {
  readonly group: THREE.Group;
  readonly gyroRing: THREE.Mesh;
  readonly coreMat: THREE.MeshStandardMaterial;
  readonly toNodeBeam: LaserBeamRig;
  readonly toApexBeam: LaserBeamRig;
  readonly orbitRadius: number;
  readonly baseHeight: number;
  readonly phaseOffset: number;
  readonly orbitSpeed: number;
  readonly bobAmp: number;
}

interface SlashingCageRig {
  readonly group: THREE.Group;
  readonly upperRing: THREE.Group;
  readonly lowerRing: THREE.Group;
  readonly midGyroRing: THREE.Mesh;
  readonly outerGyroRing: THREE.Mesh;
  readonly barsGroup: THREE.Group;
  readonly shellMesh: THREE.Mesh;
  readonly jaws: THREE.Mesh[];
  readonly shardLeft: THREE.Mesh;
  readonly shardRight: THREE.Mesh;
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

const CARRIAGE_TRACK_RADIUS = 3.24;
const CARRIAGE_TRACK_Y = 2.95;
const MAX_RELAY_SATELLITES = 2;
const MAX_SLASHING_CAGES = 4;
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

function wrapAngleDelta(target: number, current: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

export class LivingConsensusActorsRig {
  public readonly root = new THREE.Group();

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly consoleCanvas: HTMLCanvasElement | null;
  private readonly consoleTexture: THREE.CanvasTexture | null;

  // 1. Quorum-Telemetry Pedestal & Illuminated CHRONO-BFT // QUORUM OPS Console Dais
  private readonly stationGroup = new THREE.Group();
  private readonly pedestalEscapementWheel = new THREE.Group();
  private readonly pedestalTourbillonOuter: THREE.Mesh;
  private readonly pedestalTourbillonInner: THREE.Mesh;
  private readonly pedestalCoreCrystal: THREE.Mesh;
  private readonly pedestalCoreMat: THREE.MeshStandardMaterial;
  private readonly pedestalTurretPivot = new THREE.Group();
  private readonly pedestalEmitterTip = new THREE.Object3D();
  private readonly consoleAccentBarMat: THREE.MeshBasicMaterial;
  private readonly pedestalUplinkBeam: LaserBeamRig;

  // 2. Primary Actor: Orbiting Horological Brass Leader-Baton Carriage & Twin Pacemaker Rail
  private readonly carriageTrackGroup = new THREE.Group();
  private readonly carriageGroup = new THREE.Group();
  private readonly carriageWheels: THREE.Mesh[] = [];
  private readonly carriageTurretPivot = new THREE.Group();
  private readonly carriageBatonRingA: THREE.Mesh;
  private readonly carriageBatonRingB: THREE.Mesh;
  private readonly carriageBatonCoreMat: THREE.MeshStandardMaterial;
  private readonly carriageAccentMat: THREE.MeshBasicMaterial;
  private readonly carriageEmitterTip = new THREE.Object3D();
  private readonly carriageApexTip = new THREE.Object3D();
  private readonly carriageTargetBeam: LaserBeamRig;
  private readonly carriageApexBeam: LaserBeamRig;
  private carriageAngle = 0.62;
  private lastElapsedSec = 0;

  // 3. Secondary Actor: 2 Autonomous Quorum-Beam Relay Satellites + 6 Signed QC Shuttles
  private readonly relaySatellites: RelaySatelliteRig[] = [];
  private readonly qcShuttles: QcShuttleRig[] = [];

  // 4. Secondary Actor: Mechanical Byzantine-Slashing Containment Cages + Honest 2f+1 Emerald Shields
  private readonly slashingCages: SlashingCageRig[] = [];
  private readonly honestShieldGroup = new THREE.Group();
  private readonly honestShieldPool: HonestShieldRig[] = [];
  private readonly honestAegisLinkLine: THREE.LineSegments;
  private readonly honestAegisLinkMat: THREE.LineBasicMaterial;
  private readonly honestAegisLinkPositions = new Float32Array(MAX_AEGIS_LINK_VERTS);

  // 5. Emerald Finalized Block Crown Seal
  private readonly finalityCrownGroup = new THREE.Group();
  private readonly finalityOuterRing = new THREE.Group();
  private readonly finalityInnerDisc: THREE.Mesh;
  private readonly finalityAuraBeams: THREE.Mesh;

  // Cached consensus anchors (updated only on discrete syncContext)
  private honestAnchors: LivingActorValidatorAnchor[] = [];
  private leaderAnchor: LivingActorValidatorAnchor | null = null;
  private rogueAnchors: LivingActorValidatorAnchor[] = [];
  private zigguratCenter = new THREE.Vector3(0, 0, -0.55);
  private lastConsoleSignature = '';
  private lastRoundSummary = { view: 4, height: 104, active: 11, total: 13, quorum: 9, committed: true };

  // Pre-allocated scratch vectors (0 per-frame heap allocations!)
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpC = new THREE.Vector3();
  private readonly tmpD = new THREE.Vector3();
  private readonly tmpE = new THREE.Vector3();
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

    // Shared Horological Brass, Obsidian, Titanium & Sapphire Materials (ZERO PointLights!)
    const obsidianMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x151e33,
        roughness: 0.38,
        metalness: 0.60
      })
    );
    const brassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe8b950,
        emissive: 0x4a3408,
        emissiveIntensity: 0.26,
        roughness: 0.22,
        metalness: 0.90
      })
    );
    const antiqueBronzeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb98234,
        emissive: 0x2d1b04,
        emissiveIntensity: 0.18,
        roughness: 0.30,
        metalness: 0.86
      })
    );
    const titaniumMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xaab9d1,
        roughness: 0.28,
        metalness: 0.86
      })
    );
    const sapphireMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.92,
        roughness: 0.14,
        metalness: 0.34
      })
    );
    const emeraldGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 0.92,
        roughness: 0.18,
        metalness: 0.32
      })
    );
    const crimsonSlashMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xff1e38,
        emissiveIntensity: 1.18,
        roughness: 0.18,
        metalness: 0.38
      })
    );
    const amberInterlockMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf97316,
        emissiveIntensity: 0.88,
        roughness: 0.22,
        metalness: 0.78
      })
    );

    // Shared Laser Beam Geometries (unit length along +Z for O(1) scale/lookAt orientation)
    const beamOuterGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.056, 1.0, 8, 1, true));
    beamOuterGeo.rotateX(Math.PI / 2);
    const beamCoreGeo = trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 1.0, 6, 1, true));
    beamCoreGeo.rotateX(Math.PI / 2);
    const beamFlareGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 0));

    const createBeamRig = (initialColor: number): LaserBeamRig => {
      const group = new THREE.Group();
      const outerMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: initialColor,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      const coreMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.90,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      const outerMesh = new THREE.Mesh(beamOuterGeo, outerMat);
      const coreMesh = new THREE.Mesh(beamCoreGeo, coreMat);
      group.add(outerMesh, coreMesh);
      tagTree(group, 'losIgnore', true);
      group.visible = false;
      this.root.add(group);

      const flareMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: initialColor,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      const impactFlare = new THREE.Mesh(beamFlareGeo, flareMat);
      impactFlare.userData.losIgnore = true;
      impactFlare.visible = false;
      this.root.add(impactFlare);

      return { group, outerMat, coreMat, impactFlare, flareMat };
    };

    // =========================================================================
    // 1. QUORUM-TELEMETRY PEDESTAL & ILLUMINATED CHRONO-BFT // QUORUM OPS DESK
    // Positioned cleanly on open front-right gallery terrace (zero HUD overlap!)
    // =========================================================================
    this.stationGroup.position.set(3.48, 0.0, 3.68);
    this.stationGroup.rotation.y = -0.34;
    this.stationGroup.scale.setScalar(1.10);
    this.root.add(this.stationGroup);

    const daisBase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.42, 1.54, 0.16, 8)),
      obsidianMat
    );
    daisBase.position.y = 0.08;
    daisBase.receiveShadow = true;
    daisBase.castShadow = true;
    this.stationGroup.add(daisBase);

    const daisRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.43, 0.038, 8, 32)),
      brassMat
    );
    daisRim.rotation.x = Math.PI / 2;
    daisRim.position.y = 0.165;
    this.stationGroup.add(daisRim);

    const daisInnerInlay = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.92, 0.018, 6, 32)),
      antiqueBronzeMat
    );
    daisInnerInlay.rotation.x = Math.PI / 2;
    daisInnerInlay.position.y = 0.164;
    this.stationGroup.add(daisInnerInlay);

    // Illuminated CHRONO-BFT // QUORUM OPS Console Desk on front-left of dais
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(-0.36, 0.16, 0.50);
    consoleGroup.rotation.y = 0.24;
    this.stationGroup.add(consoleGroup);

    const legGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 0.94, 10));
    const legL = new THREE.Mesh(legGeo, titaniumMat);
    legL.position.set(-0.44, 0.47, 0);
    legL.castShadow = true;
    consoleGroup.add(legL);

    const legR = new THREE.Mesh(legGeo, titaniumMat);
    legR.position.set(0.44, 0.47, 0);
    legR.castShadow = true;
    consoleGroup.add(legR);

    const deskBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.24, 0.12, 0.56)),
      obsidianMat
    );
    deskBody.position.set(0, 0.96, 0);
    deskBody.rotation.x = 0.24;
    deskBody.castShadow = true;
    consoleGroup.add(deskBody);

    const deskTrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.28, 0.035, 0.59)),
      brassMat
    );
    deskTrim.position.set(0, 0.91, 0.01);
    deskTrim.rotation.x = 0.24;
    consoleGroup.add(deskTrim);

    this.consoleAccentBarMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf5b841 }));
    const keyStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.92, 0.025, 0.14)),
      this.consoleAccentBarMat
    );
    keyStrip.position.set(0, 1.03, 0.04);
    keyStrip.rotation.x = 0.24;
    consoleGroup.add(keyStrip);

    const padColors = [0x10b981, 0x38bdf8, 0xf5b841, 0xef4444];
    const padGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.026, 0.11));
    for (let i = 0; i < padColors.length; i++) {
      const padMat = trackMat(new THREE.MeshBasicMaterial({ color: padColors[i] }));
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(-0.33 + i * 0.22, 1.05, -0.11);
      pad.rotation.x = 0.24;
      consoleGroup.add(pad);
    }

    const screenArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.036, 0.046, 0.62, 10)),
      brassMat
    );
    screenArm.position.set(-0.60, 1.22, -0.08);
    screenArm.rotation.z = 0.16;
    consoleGroup.add(screenArm);

    const monitorPivot = new THREE.Group();
    monitorPivot.position.set(-0.70, 1.54, -0.06);
    monitorPivot.rotation.set(-0.08, 0.26, 0);
    consoleGroup.add(monitorPivot);

    const bezelMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.24, 0.74, 0.075)),
      obsidianMat
    );
    bezelMesh.castShadow = true;
    monitorPivot.add(bezelMesh);

    const bezelFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.28, 0.78, 0.045)),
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
    const screenPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.16, 0.65)), screenMat);
    screenPlane.position.z = 0.041;
    monitorPivot.add(screenPlane);

    const rearStatusStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.84, 0.045, 0.02)),
      this.consoleAccentBarMat
    );
    rearStatusStrip.position.set(0, 0.26, -0.045);
    monitorPivot.add(rearStatusStrip);

    // Sculpted Horological Brass & Sapphire Quorum-Telemetry Chronometer Pedestal (replaces cartoon figure!)
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.set(0.32, 0.16, -0.14);
    this.stationGroup.add(pedestalGroup);

    const pedBaseLower = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.46, 0.56, 0.22, 8)),
      obsidianMat
    );
    pedBaseLower.position.y = 0.11;
    pedBaseLower.castShadow = true;
    pedestalGroup.add(pedBaseLower);

    const pedBaseCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.42, 0.48, 0.12, 8)),
      brassMat
    );
    pedBaseCollar.position.y = 0.28;
    pedestalGroup.add(pedBaseCollar);

    const pedMidPlinth = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.30, 0.36, 0.16, 8)),
      obsidianMat
    );
    pedMidPlinth.position.y = 0.42;
    pedestalGroup.add(pedMidPlinth);

    // 4 Fluted Brass Column Struts surrounding a luminous sapphire-emerald causal conduit
    const pedStrutGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.040, 0.94, 8));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const strut = new THREE.Mesh(pedStrutGeo, brassMat);
      strut.position.set(Math.cos(a) * 0.25, 0.95, Math.sin(a) * 0.25);
      strut.castShadow = true;
      pedestalGroup.add(strut);
    }

    const pedFiberCore = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.94, 12)),
      sapphireMat
    );
    pedFiberCore.position.y = 0.95;
    pedestalGroup.add(pedFiberCore);

    const pedUpperCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.38, 0.32, 0.14, 8)),
      obsidianMat
    );
    pedUpperCap.position.y = 1.44;
    pedestalGroup.add(pedUpperCap);

    // Horizontal Rotating Brass Horological Escapement Wheel (12 machined teeth!)
    this.pedestalEscapementWheel.position.y = 1.54;
    const escRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.42, 0.036, 8, 28)),
      brassMat
    );
    escRing.rotation.x = Math.PI / 2;
    this.pedestalEscapementWheel.add(escRing);

    const escHub = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12)),
      titaniumMat
    );
    this.pedestalEscapementWheel.add(escHub);

    const escSpokeGeo = trackGeo(new THREE.BoxGeometry(0.80, 0.028, 0.042));
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(escSpokeGeo, antiqueBronzeMat);
      sp.rotation.y = (i / 3) * Math.PI;
      this.pedestalEscapementWheel.add(sp);
    }

    const escToothGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.06, 0.12));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tooth = new THREE.Mesh(escToothGeo, brassMat);
      tooth.position.set(Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48);
      tooth.rotation.y = -a;
      this.pedestalEscapementWheel.add(tooth);
    }
    pedestalGroup.add(this.pedestalEscapementWheel);

    // Counter-Rotating Brass Tourbillon Astrolabe Gimbal Cradle + Glowing Sapphire Reference Prism
    this.pedestalTourbillonOuter = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.40, 0.032, 8, 32)),
      brassMat
    );
    this.pedestalTourbillonOuter.position.y = 1.98;
    pedestalGroup.add(this.pedestalTourbillonOuter);

    this.pedestalTourbillonInner = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.30, 0.024, 8, 28)),
      titaniumMat
    );
    this.pedestalTourbillonInner.position.y = 1.98;
    pedestalGroup.add(this.pedestalTourbillonInner);

    this.pedestalCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.05,
        roughness: 0.14,
        metalness: 0.35
      })
    );
    this.pedestalCoreCrystal = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.18, 1)),
      this.pedestalCoreMat
    );
    this.pedestalCoreCrystal.position.y = 1.98;
    this.pedestalCoreCrystal.scale.set(0.92, 1.32, 0.92);
    pedestalGroup.add(this.pedestalCoreCrystal);

    // Articulated Top Brass Optical Uplink Emitter Turret (aims dynamically at Leader-Baton Carriage!)
    const pedCrownStem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 0.24, 10)),
      brassMat
    );
    pedCrownStem.position.y = 2.40;
    pedestalGroup.add(pedCrownStem);

    this.pedestalTurretPivot.position.set(0, 2.52, 0);
    pedestalGroup.add(this.pedestalTurretPivot);

    const pedTurretHousing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.28, 10)),
      obsidianMat
    );
    pedTurretHousing.rotation.x = Math.PI / 2;
    this.pedestalTurretPivot.add(pedTurretHousing);

    const pedTurretRearCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.135, 0.085, 0.12, 10)),
      brassMat
    );
    pedTurretRearCap.rotation.x = Math.PI / 2;
    pedTurretRearCap.position.z = -0.18;
    this.pedestalTurretPivot.add(pedTurretRearCap);

    const pedRearGem = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.055, 0)),
      this.pedestalCoreMat
    );
    pedRearGem.position.z = -0.25;
    this.pedestalTurretPivot.add(pedRearGem);

    const pedTurretNozzle = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.105, 0.26, 10)),
      brassMat
    );
    pedTurretNozzle.rotation.x = Math.PI / 2;
    pedTurretNozzle.position.z = 0.22;
    this.pedestalTurretPivot.add(pedTurretNozzle);

    const pedLensCrystal = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.088, 0)),
      this.pedestalCoreMat
    );
    pedLensCrystal.position.z = 0.38;
    this.pedestalTurretPivot.add(pedLensCrystal);

    this.pedestalEmitterTip.position.set(0, 0, 0.42);
    this.pedestalTurretPivot.add(this.pedestalEmitterTip);

    tagTree(this.stationGroup, 'isHeroSubject', true);
    this.pedestalUplinkBeam = createBeamRig(0x38bdf8);

    // =========================================================================
    // 2. PRIMARY ACTOR: ORBITING HOROLOGICAL BRASS LEADER-BATON CARRIAGE
    //    Gliding on Twin Golden Pacemaker Outer Track Rails & Aiming QC Laser Beams!
    // =========================================================================
    this.carriageTrackGroup.position.copy(this.zigguratCenter);
    this.root.add(this.carriageTrackGroup);

    // Twin precision-machined burnished-brass monorail rings + sapphire magnetic guide core
    const trackRailGeo = trackGeo(new THREE.TorusGeometry(CARRIAGE_TRACK_RADIUS, 0.048, 10, 72));
    const upperRail = new THREE.Mesh(trackRailGeo, brassMat);
    upperRail.rotation.x = Math.PI / 2;
    upperRail.position.y = CARRIAGE_TRACK_Y + 0.10;
    this.carriageTrackGroup.add(upperRail);

    const lowerRail = new THREE.Mesh(trackRailGeo, antiqueBronzeMat);
    lowerRail.rotation.x = Math.PI / 2;
    lowerRail.position.y = CARRIAGE_TRACK_Y - 0.10;
    this.carriageTrackGroup.add(lowerRail);

    const guideStrip = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(CARRIAGE_TRACK_RADIUS, 0.018, 6, 72)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399 }))
    );
    guideStrip.rotation.x = Math.PI / 2;
    guideStrip.position.y = CARRIAGE_TRACK_Y;
    this.carriageTrackGroup.add(guideStrip);

    // 16 Radial Brass Track Cross-Ties (InstancedMesh -> 1 draw call!)
    const tieGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.045, 0.065));
    const tieMesh = new THREE.InstancedMesh(tieGeo, brassMat, 16);
    const tmpDummy = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      tmpDummy.position.set(
        Math.cos(a) * (CARRIAGE_TRACK_RADIUS - 0.24),
        CARRIAGE_TRACK_Y - 0.08,
        Math.sin(a) * (CARRIAGE_TRACK_RADIUS - 0.24)
      );
      tmpDummy.rotation.set(0, -a, 0);
      tmpDummy.scale.set(1, 1, 1);
      tmpDummy.updateMatrix();
      tieMesh.setMatrixAt(i, tmpDummy.matrix);
    }
    tieMesh.instanceMatrix.needsUpdate = true;
    this.carriageTrackGroup.add(tieMesh);

    // 4 Slender Architectural Fluted-Brass Track Support Stanchions grounded onto Forum Disc
    const stanchionGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.062, 2.86, 8));
    const shoeGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.14, 8));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const sx = Math.cos(a) * (CARRIAGE_TRACK_RADIUS + 0.08);
      const sz = Math.sin(a) * (CARRIAGE_TRACK_RADIUS + 0.08);

      const post = new THREE.Mesh(stanchionGeo, antiqueBronzeMat);
      post.position.set(sx, 1.48, sz);
      this.carriageTrackGroup.add(post);

      const shoe = new THREE.Mesh(shoeGeo, brassMat);
      shoe.position.set(sx, 0.12, sz);
      this.carriageTrackGroup.add(shoe);
    }
    tagTree(this.carriageTrackGroup, 'isHeroSubject', true);

    // Sculpted Horological Brass Leader-Baton Carriage Chassis (gliding smoothly on twin brass rails!)
    this.carriageAccentMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399 }));
    this.carriageBatonCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf5b841,
        emissiveIntensity: 1.12,
        roughness: 0.16,
        metalness: 0.58
      })
    );

    // Main obsidian & chamfered-brass curved saddle housing
    const saddleCore = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.56, 0.36, 1.04)),
      obsidianMat
    );
    saddleCore.castShadow = true;
    this.carriageGroup.add(saddleCore);

    const clampPlateGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.085, 1.14));
    const upperClamp = new THREE.Mesh(clampPlateGeo, brassMat);
    upperClamp.position.y = 0.18;
    this.carriageGroup.add(upperClamp);

    const lowerClamp = new THREE.Mesh(clampPlateGeo, antiqueBronzeMat);
    lowerClamp.position.y = -0.18;
    this.carriageGroup.add(lowerClamp);

    // Aerodynamic Brass Fore & Aft Prow Cones
    const prowGeo = trackGeo(new THREE.ConeGeometry(0.20, 0.38, 6));
    const foreProw = new THREE.Mesh(prowGeo, brassMat);
    foreProw.rotation.x = Math.PI / 2;
    foreProw.position.z = 0.72;
    this.carriageGroup.add(foreProw);

    const aftProw = new THREE.Mesh(prowGeo, brassMat);
    aftProw.rotation.x = -Math.PI / 2;
    aftProw.position.z = -0.72;
    this.carriageGroup.add(aftProw);

    // Luminous Emerald-Gold Side Telemetry Inlay Bars
    const sideStripGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.10, 0.78));
    for (const side of [-1, 1] as const) {
      const strip = new THREE.Mesh(sideStripGeo, this.carriageAccentMat);
      strip.position.set(side * 0.295, 0, 0);
      this.carriageGroup.add(strip);
    }

    // 4 Spinning Machined-Brass Flanged Bogie Guide Wheels gripping upper & lower Pacemaker rails!
    const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.135, 0.135, 0.12, 14));
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelHubGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 8));
    wheelHubGeo.rotateZ(Math.PI / 2);
    const wheelSpecs: Array<[number, number]> = [
      [0.20, 0.38],
      [0.20, -0.38],
      [-0.20, 0.38],
      [-0.20, -0.38]
    ];
    for (const [wy, wz] of wheelSpecs) {
      const wheel = new THREE.Mesh(wheelGeo, brassMat);
      wheel.position.set(0.0, wy, wz);
      const hub = new THREE.Mesh(wheelHubGeo, titaniumMat);
      wheel.add(hub);
      this.carriageGroup.add(wheel);
      this.carriageWheels.push(wheel);
    }

    // Articulated Brass Escapement Turret + Sapphire Leader-Baton Emitter mounted atop Carriage!
    const turretPedestal = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.30, 0.38, 0.16, 12)),
      brassMat
    );
    turretPedestal.position.y = 0.28;
    this.carriageGroup.add(turretPedestal);

    this.carriageTurretPivot.position.set(0, 0.56, 0);
    this.carriageGroup.add(this.carriageTurretPivot);

    // Twin sculpted brass gimbal yoke cheeks cradling the Leader-Baton
    const yokeGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.34, 0.14));
    for (const side of [-1, 1] as const) {
      const cheek = new THREE.Mesh(yokeGeo, brassMat);
      cheek.position.set(side * 0.26, -0.08, 0);
      this.carriageTurretPivot.add(cheek);
    }

    // Horizontal Machined-Brass & Sapphire Leader-Baton Optical Emitter Barrel (+Z aim axis!)
    const batonBarrel = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.095, 0.125, 0.92, 12)),
      brassMat
    );
    batonBarrel.rotation.x = Math.PI / 2;
    batonBarrel.position.z = 0.12;
    this.carriageTurretPivot.add(batonBarrel);

    const batonCoreCrystal = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.22, 0)),
      this.carriageBatonCoreMat
    );
    batonCoreCrystal.scale.set(1.0, 1.0, 1.35);
    this.carriageTurretPivot.add(batonCoreCrystal);

    // Front Faceted Sapphire Laser Aperture Tip (+Z) & Rear Relay Prism (-Z)
    const tipPrismGeo = trackGeo(new THREE.ConeGeometry(0.115, 0.28, 8));
    const frontSapphireTip = new THREE.Mesh(tipPrismGeo, sapphireMat);
    frontSapphireTip.rotation.x = Math.PI / 2;
    frontSapphireTip.position.z = 0.70;
    this.carriageTurretPivot.add(frontSapphireTip);

    const rearGoldTip = new THREE.Mesh(tipPrismGeo, this.carriageBatonCoreMat);
    rearGoldTip.rotation.x = -Math.PI / 2;
    rearGoldTip.position.z = -0.46;
    this.carriageTurretPivot.add(rearGoldTip);

    // Counter-Rotating Brass & Sapphire Escapement Balance Rings encircling the Leader-Baton!
    this.carriageBatonRingA = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.36, 0.032, 8, 28)),
      brassMat
    );
    this.carriageTurretPivot.add(this.carriageBatonRingA);

    this.carriageBatonRingB = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.46, 0.024, 8, 28)),
      sapphireMat
    );
    this.carriageBatonRingB.rotation.y = Math.PI / 2;
    this.carriageTurretPivot.add(this.carriageBatonRingB);

    this.carriageEmitterTip.position.set(0, 0, 0.82);
    this.carriageTurretPivot.add(this.carriageEmitterTip);

    this.carriageApexTip.position.set(0, 0.24, -0.35);
    this.carriageTurretPivot.add(this.carriageApexTip);

    tagTree(this.carriageGroup, 'isHeroSubject', true);
    this.root.add(this.carriageGroup);

    this.carriageTargetBeam = createBeamRig(0x34d399);
    this.carriageApexBeam = createBeamRig(0xf5b841);

    // =========================================================================
    // 3. SECONDARY ACTOR: 2 AUTONOMOUS QUORUM-BEAM RELAY SATELLITES
    //    + 6 SIGNED QUORUM CERTIFICATE BLS SHUTTLES
    // =========================================================================
    const satHubGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.34, 8));
    const satCapGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.22, 8));
    const satWingFrameGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.042, 0.26));
    const satWingPanelGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.050, 0.19));
    const satGyroGeo = trackGeo(new THREE.TorusGeometry(0.38, 0.028, 8, 28));
    const satCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 0));

    const satConfigs = [
      { orbitRadius: 4.25, baseHeight: 4.95, phaseOffset: 0.45, orbitSpeed: 0.34, bobAmp: 0.24 },
      { orbitRadius: 4.48, baseHeight: 5.32, phaseOffset: Math.PI + 0.45, orbitSpeed: 0.34, bobAmp: 0.22 }
    ];

    for (let i = 0; i < MAX_RELAY_SATELLITES; i++) {
      const cfg = satConfigs[i];
      const satGroup = new THREE.Group();

      const hub = new THREE.Mesh(satHubGeo, obsidianMat);
      satGroup.add(hub);

      const topCap = new THREE.Mesh(satCapGeo, brassMat);
      topCap.position.y = 0.28;
      satGroup.add(topCap);

      const botCap = new THREE.Mesh(satCapGeo, brassMat);
      botCap.rotation.x = Math.PI;
      botCap.position.y = -0.28;
      satGroup.add(botCap);

      // Dual Swept Brass-Framed Cyan Optical Collector Wings
      for (const side of [-1, 1] as const) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(side * 0.56, 0.02, 0);
        wingPivot.rotation.z = side * 0.18;

        const wFrame = new THREE.Mesh(satWingFrameGeo, brassMat);
        const wPanel = new THREE.Mesh(satWingPanelGeo, sapphireMat);
        wingPivot.add(wFrame, wPanel);
        satGroup.add(wingPivot);
      }

      const gyroRing = new THREE.Mesh(satGyroGeo, brassMat);
      gyroRing.rotation.x = Math.PI * 0.38;
      satGroup.add(gyroRing);

      const coreMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          emissive: 0x38bdf8,
          emissiveIntensity: 1.05,
          roughness: 0.16,
          metalness: 0.35
        })
      );
      const satCore = new THREE.Mesh(satCoreGeo, coreMat);
      satCore.position.y = -0.36;
      satGroup.add(satCore);

      tagTree(satGroup, 'losIgnore', true);
      this.root.add(satGroup);

      this.relaySatellites.push({
        group: satGroup,
        gyroRing,
        coreMat,
        toNodeBeam: createBeamRig(0x38bdf8),
        toApexBeam: createBeamRig(0x34d399),
        ...cfg
      });
    }

    // 6 Signed Quorum Certificate Shuttles (winged brass-and-cyan BLS couriers)
    const shuttleNoseGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.34, 6));
    shuttleNoseGeo.rotateX(Math.PI / 2);
    const shuttleTailGeo = trackGeo(new THREE.ConeGeometry(0.085, 0.20, 6));
    shuttleTailGeo.rotateX(-Math.PI / 2);
    const shuttleWingGeo = trackGeo(new THREE.BoxGeometry(0.44, 0.024, 0.13));
    const shuttleHaloGeo = trackGeo(new THREE.TorusGeometry(0.18, 0.015, 6, 16));
    const shuttleGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xa7f3d0 }));

    for (let i = 0; i < MAX_QC_SHUTTLES; i++) {
      const g = new THREE.Group();
      const nose = new THREE.Mesh(shuttleNoseGeo, brassMat);
      nose.position.z = 0.11;
      g.add(nose);

      const tail = new THREE.Mesh(shuttleTailGeo, shuttleGlowMat);
      tail.position.z = -0.14;
      g.add(tail);

      const wings = new THREE.Mesh(shuttleWingGeo, sapphireMat);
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
        arcLift: 1.45 + (i % 2) * 0.55
      });
    }

    // =========================================================================
    // 4. SECONDARY ACTOR: MECHANICAL BYZANTINE-SLASHING CONTAINMENT CAGES (POOL OF 4)
    //    Counter-Rotating Brass & Crimson Interlock Rings Dropping Directly onto
    //    Equivocating Byzantine Validator Monoliths during `03 Byzantine Trap`!
    // =========================================================================
    const cageBrassCollarGeo = trackGeo(new THREE.TorusGeometry(0.98, 0.082, 8, 8));
    cageBrassCollarGeo.rotateX(Math.PI / 2);
    const cageCrimsonLipGeo = trackGeo(new THREE.TorusGeometry(0.84, 0.048, 8, 24));
    cageCrimsonLipGeo.rotateX(Math.PI / 2);
    const cageGyroInnerGeo = trackGeo(new THREE.TorusGeometry(1.14, 0.050, 8, 28));
    const cageGyroOuterGeo = trackGeo(new THREE.TorusGeometry(1.26, 0.036, 8, 28));
    const cageJawGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.16));
    const cageBarGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 2.32, 6));
    const cageShellGeo = trackGeo(new THREE.CylinderGeometry(0.92, 0.92, 2.26, 8, 1, true));
    const cageShardGeo = trackGeo(new THREE.OctahedronGeometry(0.28, 0));

    const cageShellMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );

    for (let c = 0; c < MAX_SLASHING_CAGES; c++) {
      const cageGroup = new THREE.Group();

      // Upper Counter-Rotating Brass & Crimson Locking Crown + 4 Hydraulic Clamping Jaws
      const upperRing = new THREE.Group();
      const uCollar = new THREE.Mesh(cageBrassCollarGeo, brassMat);
      const uLip = new THREE.Mesh(cageCrimsonLipGeo, crimsonSlashMat);
      uLip.position.y = -0.05;
      upperRing.add(uCollar, uLip);

      const jaws: THREE.Mesh[] = [];
      for (let j = 0; j < 4; j++) {
        const a = (j / 4) * Math.PI * 2;
        const jaw = new THREE.Mesh(cageJawGeo, j % 2 === 0 ? brassMat : amberInterlockMat);
        jaw.position.set(Math.cos(a) * 0.92, -0.04, Math.sin(a) * 0.92);
        jaw.rotation.y = -a;
        upperRing.add(jaw);
        jaws.push(jaw);
      }
      cageGroup.add(upperRing);

      // Lower Counter-Rotating Brass & Crimson Base Interlock Ring
      const lowerRing = new THREE.Group();
      const lCollar = new THREE.Mesh(cageBrassCollarGeo, brassMat);
      const lLip = new THREE.Mesh(cageCrimsonLipGeo, crimsonSlashMat);
      lLip.position.y = 0.05;
      lowerRing.add(lCollar, lLip);
      cageGroup.add(lowerRing);

      // Counter-Rotating Tilted Brass & Crimson Slashing Gyro Interlock Rings
      const midGyroRing = new THREE.Mesh(cageGyroInnerGeo, amberInterlockMat);
      midGyroRing.rotation.x = Math.PI * 0.34;
      cageGroup.add(midGyroRing);

      const outerGyroRing = new THREE.Mesh(cageGyroOuterGeo, crimsonSlashMat);
      outerGyroRing.rotation.z = Math.PI * 0.30;
      cageGroup.add(outerGyroRing);

      // 6 Vertical Brass-and-Crimson Slashing Containment Bars encasing the monolith shaft
      const barsGroup = new THREE.Group();
      for (let b = 0; b < 6; b++) {
        const a = (b / 6) * Math.PI * 2;
        const bar = new THREE.Mesh(cageBarGeo, b % 2 === 0 ? brassMat : crimsonSlashMat);
        bar.position.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95);
        barsGroup.add(bar);
      }
      cageGroup.add(barsGroup);

      // Translucent Crimson Octagonal Containment Field Shell
      const shellMesh = new THREE.Mesh(cageShellGeo, cageShellMat);
      cageGroup.add(shellMesh);

      // Twin Conflicting Double-Vote Fork Shards trapped above the locked monolith prism
      const shardLeft = new THREE.Mesh(cageShardGeo, crimsonSlashMat);
      shardLeft.scale.set(0.68, 1.48, 0.68);
      shardLeft.rotation.z = 0.24;
      shardLeft.position.y = 1.38;
      cageGroup.add(shardLeft);

      const shardRight = new THREE.Mesh(cageShardGeo, crimsonSlashMat);
      shardRight.scale.set(0.68, 1.48, 0.68);
      shardRight.rotation.z = -0.24;
      shardRight.position.y = 1.38;
      cageGroup.add(shardRight);

      tagTree(cageGroup, 'losIgnore', true);
      cageGroup.visible = false;
      this.root.add(cageGroup);

      this.slashingCages.push({
        group: cageGroup,
        upperRing,
        lowerRing,
        midGyroRing,
        outerGyroRing,
        barsGroup,
        shellMesh,
        jaws,
        shardLeft,
        shardRight
      });
    }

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
    this.carriageTrackGroup.position.copy(this.zigguratCenter);

    this.leaderAnchor = ctx.anchors.find((a) => a.isLeader) ?? ctx.anchors[0] ?? null;
    this.honestAnchors = ctx.anchors.filter(
      (a) => (a.isHonest || a.isLeader) && !a.isQuarantined && !a.isMinorityPartition
    );

    // Target ALL equivocating/quarantined Byzantine validator monoliths directly (up to 4);
    // fall back to a prominent non-leader pillar if 0 are quarantined when testing Phase 3.
    const quarantinedList = ctx.anchors.filter((a) => a.isQuarantined);
    if (quarantinedList.length > 0) {
      this.rogueAnchors = quarantinedList.slice(0, MAX_SLASHING_CAGES);
    } else if (ctx.anchors.length > 0) {
      const fallbackIdx = Math.min(ctx.anchors.length - 1, Math.floor(ctx.anchors.length * 0.35));
      this.rogueAnchors = [ctx.anchors[fallbackIdx]];
    } else {
      this.rogueAnchors = [];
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
    const rawStep = elapsedSec - this.lastElapsedSec;
    const stepDt = rawStep > 0 && rawStep < 0.25 ? rawStep : 0.016;
    this.lastElapsedSec = elapsedSec;

    // 1. Repaint Console CanvasTexture ONLY on discrete phase/round/lighting change!
    this.repaintConsoleDisplay(snapshot.phaseId, lightingMode);
    this.consoleAccentBarMat.color.set(snapshot.phaseSpec.accentHex);

    const apexX = this.zigguratCenter.x;
    const apexY = 4.38;
    const apexZ = this.zigguratCenter.z;
    const primaryRogue = this.rogueAnchors[0] ?? null;

    // 2. Animate Orbiting Horological Brass Leader-Baton Carriage along Golden Pacemaker Track
    let targetCarriageAngle = this.carriageAngle;
    if (w.voteWeight > 0.5) {
      // Continuous smooth sweep around the full 360-deg Pacemaker track during 02 2f+1 Vote
      this.carriageAngle += stepDt * w.carriageOrbitSpeed * 0.92 * motion;
      targetCarriageAngle = this.carriageAngle;
    } else if (w.trapWeight > 0.5 && primaryRogue) {
      // Pivot Carriage cleanly to confront the primary equivocating Byzantine monolith
      targetCarriageAngle = Math.atan2(primaryRogue.z - apexZ, primaryRogue.x - apexX);
      this.carriageAngle += wrapAngleDelta(targetCarriageAngle, this.carriageAngle) * Math.min(1, stepDt * 4.5);
    } else if (w.finalityWeight > 0.5) {
      // Ceremonial front-center lock directly facing the viewer below the Finality Crown
      targetCarriageAngle = Math.PI * 0.5;
      this.carriageAngle += wrapAngleDelta(targetCarriageAngle, this.carriageAngle) * Math.min(1, stepDt * 4.2);
    } else {
      // Phase 01 Leader Propose: graceful horological glide along the front-right Pacemaker sector
      // right beside the CHRONO-BFT // QUORUM OPS Console Pedestal!
      targetCarriageAngle = 0.62 + Math.sin(elapsedSec * 0.65 * motion) * 0.28;
      this.carriageAngle += wrapAngleDelta(targetCarriageAngle, this.carriageAngle) * Math.min(1, stepDt * 3.8);
    }

    const cx = apexX + Math.cos(this.carriageAngle) * CARRIAGE_TRACK_RADIUS;
    const cz = apexZ + Math.sin(this.carriageAngle) * CARRIAGE_TRACK_RADIUS;
    this.carriageGroup.position.set(cx, CARRIAGE_TRACK_Y, cz);
    // Align carriage tangentially along the circular Pacemaker track (+X outward, +Z forward)
    this.carriageGroup.rotation.set(0, -this.carriageAngle, 0);

    // Spin the 4 machined-brass flanged bogie guide wheels in sync with track velocity
    const wheelSpin = elapsedSec * (2.6 + w.carriageOrbitSpeed * 3.4) * motion;
    for (let i = 0; i < this.carriageWheels.length; i++) {
      this.carriageWheels[i].rotation.x = i < 2 ? wheelSpin : -wheelSpin;
    }

    // Spin counter-rotating brass & sapphire escapement rings around the Leader-Baton core
    this.carriageBatonRingA.rotation.z = elapsedSec * 2.4 * motion;
    this.carriageBatonRingB.rotation.x = -elapsedSec * 3.1 * motion;

    // Pick live Carriage QC laser beam target monolith & beam hue by active phase
    let activeTargetAnchor = this.leaderAnchor;
    let targetBeamHex = 0x34d399; // Crystalline Emerald-Gold default
    let apexBeamHex = 0xf5b841;

    if (w.trapWeight > 0.5 && primaryRogue) {
      activeTargetAnchor = primaryRogue;
      targetBeamHex = 0xef4444;
      apexBeamHex = 0xf97316;
    } else if (w.voteWeight > 0.5 && this.honestAnchors.length > 0) {
      const scanIdx = Math.floor(elapsedSec * 1.45) % this.honestAnchors.length;
      activeTargetAnchor = this.honestAnchors[scanIdx];
      targetBeamHex = 0x34d399;
      apexBeamHex = 0x38bdf8;
    } else if (w.finalityWeight > 0.5) {
      targetBeamHex = 0x10b981;
      apexBeamHex = 0x34d399;
    }

    // Aim Carriage Sapphire Leader-Baton Turret directly at active validator monolith (or Ziggurat Crown in Phase 4)
    if (w.finalityWeight > 0.65) {
      this.tmpA.set(apexX, 5.15, apexZ);
    } else if (activeTargetAnchor) {
      this.tmpA.set(activeTargetAnchor.x, activeTargetAnchor.topY + 0.26, activeTargetAnchor.z);
    } else {
      this.tmpA.set(apexX, apexY, apexZ);
    }
    this.carriageGroup.updateMatrixWorld(true);
    this.carriageTurretPivot.lookAt(this.tmpA);
    this.carriageTurretPivot.updateMatrixWorld(true);

    // Update Carriage accent strips & baton crystal glow
    this.carriageAccentMat.color.setHex(targetBeamHex);
    this.carriageBatonCoreMat.emissive.setHex(w.trapWeight > 0.5 ? 0xef4444 : w.finalityWeight > 0.5 ? 0x10b981 : 0xf5b841);
    this.carriageBatonCoreMat.emissiveIntensity =
      0.95 + 0.45 * w.proposeWeight + 0.30 * Math.sin(elapsedSec * 4.2);

    // Project Crystalline Emerald-Gold Quorum Certificate Laser Beams from Carriage!
    this.carriageEmitterTip.getWorldPosition(this.tmpB);
    this.carriageApexTip.getWorldPosition(this.tmpC);
    const beamPulse = (0.80 + 0.20 * Math.sin(elapsedSec * 5.2)) * w.relayBeamIntensity;
    this.updateBeamRig(
      this.carriageTargetBeam,
      this.tmpB,
      this.tmpA,
      targetBeamHex,
      beamPulse,
      1.24,
      w.trapWeight > 0.5 ? 0xfef2f2 : 0xfef08a
    );

    this.tmpD.set(apexX, apexY + 0.08, apexZ);
    this.updateBeamRig(this.carriageApexBeam, this.tmpC, this.tmpD, apexBeamHex, beamPulse * 0.90, 0.92, 0xfef3c7);

    // 3. Animate Horological Quorum-Telemetry Chronometer Pedestal & Uplink Sync Beam to Carriage
    const escSpeed = (0.85 + w.consoleActivity * 1.45) * motion;
    this.pedestalEscapementWheel.rotation.y = elapsedSec * escSpeed;
    this.pedestalTourbillonOuter.rotation.y = elapsedSec * 1.15 * motion;
    this.pedestalTourbillonOuter.rotation.x = Math.PI * 0.25 + Math.sin(elapsedSec * 0.9) * 0.32 * motion;
    this.pedestalTourbillonInner.rotation.z = -elapsedSec * 1.75 * motion;
    this.pedestalTourbillonInner.rotation.y = -elapsedSec * 0.95 * motion;
    this.pedestalCoreCrystal.rotation.y = elapsedSec * 2.2 * motion;

    const pedHex =
      w.trapWeight > 0.5 ? 0xef4444 : w.finalityWeight > 0.5 ? 0x10b981 : w.proposeWeight > 0.5 ? 0xf5b841 : 0x38bdf8;
    this.pedestalCoreMat.emissive.setHex(pedHex);
    this.pedestalCoreMat.emissiveIntensity = 0.85 + 0.38 * Math.sin(elapsedSec * 3.6);

    // Swivel Pedestal Optical Uplink Turret to track the Brass Leader-Baton Carriage in real time
    this.tmpE.set(cx, CARRIAGE_TRACK_Y + 0.42, cz);
    this.stationGroup.updateMatrixWorld(true);
    this.pedestalTurretPivot.lookAt(this.tmpE);
    this.pedestalTurretPivot.updateMatrixWorld(true);
    this.pedestalEmitterTip.getWorldPosition(this.tmpPos);
    this.updateBeamRig(this.pedestalUplinkBeam, this.tmpPos, this.tmpE, pedHex, beamPulse * 0.72, 0.75);

    // 4. Animate 2 Autonomous Quorum-Beam Relay Satellites & Live Quorum Relay Lasers
    const peers = this.honestAnchors;
    for (let i = 0; i < this.relaySatellites.length; i++) {
      const sat = this.relaySatellites[i];
      const satSpeed = sat.orbitSpeed * (1.0 + w.voteWeight * 0.55 + w.trapWeight * 0.25) * motion;
      const orbitA = elapsedSec * satSpeed + sat.phaseOffset;
      const sx = apexX + Math.cos(orbitA) * sat.orbitRadius;
      const sz = apexZ + Math.sin(orbitA) * sat.orbitRadius;
      const sy = sat.baseHeight + Math.sin(elapsedSec * 1.6 + i * 2.1) * sat.bobAmp * motion;

      sat.group.position.set(sx, sy, sz);
      // Orient satellite tangent to orbit while banking subtly inward
      this.tmpNext.set(
        apexX + Math.cos(orbitA + 0.12) * sat.orbitRadius,
        sy,
        apexZ + Math.sin(orbitA + 0.12) * sat.orbitRadius
      );
      sat.group.lookAt(this.tmpNext);
      sat.gyroRing.rotation.z = elapsedSec * (2.8 + i * 0.6) * motion;

      const satHex = w.trapWeight > 0.5 ? 0xf97316 : w.finalityWeight > 0.5 ? 0x10b981 : 0x38bdf8;
      sat.coreMat.emissive.setHex(satHex);

      // Select validator monolith to relay for this satellite
      let satTarget: LivingActorValidatorAnchor | null = null;
      if (w.trapWeight > 0.5 && this.rogueAnchors.length > 0) {
        satTarget = this.rogueAnchors[i % this.rogueAnchors.length];
      } else if (peers.length > 0) {
        const offsetIdx = i === 0 ? 0 : Math.floor(peers.length * 0.5);
        const stepIdx = Math.floor(elapsedSec * (w.voteWeight > 0.5 ? 1.2 : 0.45));
        satTarget = peers[(offsetIdx + stepIdx) % peers.length];
      }

      this.tmpPos.set(sx, sy - 0.36, sz);
      if (satTarget) {
        this.tmpA.set(satTarget.x, satTarget.topY + 0.26, satTarget.z);
        this.updateBeamRig(
          sat.toNodeBeam,
          this.tmpPos,
          this.tmpA,
          w.trapWeight > 0.5 ? 0xef4444 : 0x38bdf8,
          beamPulse * (w.voteWeight > 0.5 || w.trapWeight > 0.5 ? 0.92 : 0.62),
          0.72
        );
      } else {
        sat.toNodeBeam.group.visible = false;
        sat.toNodeBeam.impactFlare.visible = false;
      }

      this.tmpD.set(apexX, apexY + 0.15, apexZ);
      this.updateBeamRig(
        sat.toApexBeam,
        this.tmpPos,
        this.tmpD,
        w.finalityWeight > 0.5 ? 0x34d399 : 0xf5b841,
        beamPulse * 0.68,
        0.64
      );
    }

    // 5. Animate 6 Signed Quorum Certificate Shuttles racing between Leader and Honest Replicas
    const leader = this.leaderAnchor;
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
          const theta = elapsedSec * 1.15 + (i / this.qcShuttles.length) * Math.PI * 2;
          const r = 2.65 + (i % 2) * 0.55;
          const y = 3.85 + Math.sin(theta * 2.0 + i) * 0.50;
          this.tmpPos.set(apexX + Math.cos(theta) * r, y, apexZ + Math.sin(theta) * r);
          const nextTheta = theta + 0.08;
          this.tmpNext.set(
            apexX + Math.cos(nextTheta) * r,
            3.85 + Math.sin(nextTheta * 2.0 + i) * 0.50,
            apexZ + Math.sin(nextTheta) * r
          );
        } else {
          const inbound = w.voteWeight > 0.45 && i % 2 === 1;
          const fromAnchor = inbound ? peer : leader;
          const toAnchor = inbound ? leader : peer;

          this.tmpA.set(fromAnchor.x, fromAnchor.topY + 0.48, fromAnchor.z);
          this.tmpB.set(toAnchor.x, toAnchor.topY + 0.48, toAnchor.z);

          this.tmpPos.lerpVectors(this.tmpA, this.tmpB, cycle);
          this.tmpPos.y += Math.sin(cycle * Math.PI) * shuttle.arcLift;

          const uNext = Math.min(1, cycle + 0.03);
          this.tmpNext.lerpVectors(this.tmpA, this.tmpB, uNext);
          this.tmpNext.y += Math.sin(uNext * Math.PI) * shuttle.arcLift;
        }

        shuttle.group.position.copy(this.tmpPos);
        shuttle.group.lookAt(this.tmpNext);
        shuttle.halo.rotation.z = elapsedSec * 4.2 + i;
        const sScale = 0.80 + w.voteWeight * 0.28 + w.proposeWeight * 0.12;
        shuttle.group.scale.setScalar(sScale);
        shuttle.group.visible = true;
      }
    } else {
      for (let i = 0; i < this.qcShuttles.length; i++) {
        this.qcShuttles[i].group.visible = false;
      }
    }

    // 6. Animate Mechanical Byzantine-Slashing Containment Cages locking DIRECTLY onto
    //    Equivocating Byzantine Validator Monoliths during `03 Byzantine Trap`!
    const trapVisible = w.trapWeight > 0.025 && this.rogueAnchors.length > 0;
    for (let c = 0; c < this.slashingCages.length; c++) {
      const cage = this.slashingCages[c];
      const anchor = c < this.rogueAnchors.length ? this.rogueAnchors[c] : null;
      const showCage = trapVisible && anchor !== null;
      cage.group.visible = showCage;

      if (showCage && anchor) {
        // Cage descends cleanly from overhead standby and locks directly over the equivocating monolith!
        const shaftMidY = (anchor.baseY + anchor.topY) * 0.5 + 0.35;
        const dropOffset = (1 - w.cageLockProgress) * 2.85;
        cage.group.position.set(anchor.x, shaftMidY + dropOffset, anchor.z);
        const cageScale = 0.65 + 0.38 * w.trapWeight;
        cage.group.scale.setScalar(cageScale);

        // Upper & lower brass-and-crimson interlock rings clamp tight & counter-rotate briskly
        const ringHalfSpan = 1.12 + (1 - w.cageLockProgress) * 0.45;
        cage.upperRing.position.y = ringHalfSpan;
        cage.lowerRing.position.y = -ringHalfSpan;
        cage.upperRing.rotation.y = elapsedSec * 1.95 * motion + c;
        cage.lowerRing.rotation.y = -elapsedSec * 1.95 * motion - c;

        // 4 Radial Brass Hydraulic Locking Jaws clamp radially inward onto the validator shaft!
        const jawRadius = 1.04 - w.cageLockProgress * 0.34;
        for (let j = 0; j < cage.jaws.length; j++) {
          const ja = (j / 4) * Math.PI * 2;
          cage.jaws[j].position.set(Math.cos(ja) * jawRadius, -0.04, Math.sin(ja) * jawRadius);
        }

        // Counter-rotating brass & crimson slashing gyro rings + energy membrane
        cage.midGyroRing.rotation.y = elapsedSec * 2.6 * motion;
        cage.outerGyroRing.rotation.x = -elapsedSec * 2.1 * motion;
        cage.barsGroup.rotation.y = -elapsedSec * 0.55 * motion;
        cage.shellMesh.rotation.y = elapsedSec * 0.85 * motion;

        // Trapped double-vote conflicting fork shards trembling inside upper crown
        const forkGap = 0.16 + w.rogueForkSplit * 0.24 + Math.sin(elapsedSec * 14.0) * 0.03 * motion;
        cage.shardLeft.position.set(-forkGap, 1.38 + Math.sin(elapsedSec * 9.0) * 0.04, 0);
        cage.shardRight.position.set(forkGap, 1.38 - Math.sin(elapsedSec * 9.0) * 0.04, 0);
        cage.shardLeft.rotation.y = elapsedSec * 3.8;
        cage.shardRight.rotation.y = -elapsedSec * 3.8;
      }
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

    // 7. Animate Emerald Finalized Block Crown Seal crowning the Ziggurat Core on Phase 4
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

    void scratch;
  }

  private updateBeamRig(
    beam: LaserBeamRig,
    from: THREE.Vector3,
    to: THREE.Vector3,
    hexColor: number,
    opacity: number,
    radiusScale = 1.0,
    coreColor = 0xffffff
  ): void {
    const dist = from.distanceTo(to);
    if (dist < 0.05 || opacity <= 0.02) {
      beam.group.visible = false;
      beam.impactFlare.visible = false;
      return;
    }
    beam.group.visible = true;
    beam.group.position.lerpVectors(from, to, 0.5);
    beam.group.lookAt(to);
    beam.group.scale.set(radiusScale, radiusScale, dist);
    beam.outerMat.color.setHex(hexColor);
    beam.outerMat.opacity = Math.min(0.64, opacity * 0.46);
    beam.coreMat.color.setHex(coreColor);
    beam.coreMat.opacity = Math.min(0.95, opacity * 0.90);

    beam.impactFlare.visible = true;
    beam.impactFlare.position.copy(to);
    beam.impactFlare.scale.setScalar(0.68 + opacity * 0.48);
    beam.flareMat.color.setHex(hexColor);
    beam.flareMat.opacity = Math.min(0.90, opacity * 0.82);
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
        ? 'BRASS CARRIAGE · QC BEAM LOCKED'
        : phaseId === 'QUORUM_VOTE'
          ? 'RELAY SAT LINK · 2f+1 BLS AGG'
          : phaseId === 'BYZANTINE_TRAP'
            ? 'SLASHING CAGE · INTERLOCK ACTIVE'
            : 'DETERMINISTIC 3-CHAIN SEAL LOCKED';

    ctx.fillStyle = '#091022';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    ctx.fillStyle = '#111b36';
    ctx.fillRect(14, 14, W - 28, 46);
    ctx.fillStyle = accent;
    ctx.fillRect(14, 14, 10, 46);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 21px Consolas, "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHRONO-BFT // QUORUM OPS', 34, 38);

    ctx.fillStyle = accent;
    ctx.fillRect(W - 210, 21, 188, 32);
    ctx.fillStyle = '#070b16';
    ctx.font = '700 15px Consolas, "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(phaseTitle, W - 116, 37);

    const cx = 112;
    const cy = 166;
    const ringR = 64;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();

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
      phaseId === 'BYZANTINE_TRAP' ? 'SLASH CAGE  : INTERLOCKED' : 'HOTSTUFF QC : LINEAR O(n)',
      rx,
      186
    );

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(rx, 212, 272, 18);
    const ratio = Math.min(1, s.active / Math.max(1, s.total));
    ctx.fillStyle = phaseId === 'BYZANTINE_TRAP' ? '#10b981' : accent;
    ctx.fillRect(rx, 212, Math.round(272 * ratio), 18);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(rx + Math.round(272 * 0.667), 208, 3, 26);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 12px Consolas, "Courier New", monospace';
    ctx.fillText('HOROLOGICAL QUORUM AUTOMATON · LIVE TELEMETRY', rx, 254);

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
