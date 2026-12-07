import * as THREE from 'three';
import type { SeismicDirectorSnapshot } from '../engine/seismicActivityDirector';
import type { DisposableRegistry } from './proceduralPbrFoundry';
import { evaluateBasinElevation } from './seismicShaders';

export interface LivingSeismicActorsMaterials {
  readonly concreteMat: THREE.Material;
  readonly travertineMat: THREE.Material;
  readonly titaniumMat: THREE.Material;
  readonly bronzeMat: THREE.Material;
  readonly leadCollarMat: THREE.MeshStandardMaterial;
}

export interface TowerDynamicMeta {
  readonly stationBaseX: number;
  readonly towerFixedZ: number;
  readonly towerLrbZ: number;
  readonly plazaY: number;
  readonly activeStories: number;
  readonly storyStepH: number;
  readonly fixedRoofDisp: number;
  readonly lrbBearingDisp: number;
  readonly lrbSuperDisp: number;
}

const OBS_DECK_X = 19.6;
const OBS_DECK_Y = 1.48;
const OBS_DECK_Z = 16.2;
const VIADUCT_Z = 18.2;
const VIADUCT_DECK_Y = 2.9;
const SIGNAL_GANTRY_X = 8.8;

function markIgnoreSightline(root: THREE.Object3D): void {
  root.traverse((obj) => {
    obj.userData.ignoreSightline = true;
  });
}

export class LivingSeismicActors {
  public readonly rootGroup = new THREE.Group();

  private readonly leadCollarMat: THREE.MeshStandardMaterial;
  private readonly isSwiftShader: boolean;

  // Automated JMA Borehole Seismometer Observatory Tower & Phased-Array EEW Broadcast Beacon
  private readonly eewDishGroup = new THREE.Group();
  private readonly eewDishTiltGroup = new THREE.Group();
  private readonly eewPulseRings: THREE.Mesh[] = [];
  private readonly eewPulseMats: THREE.MeshBasicMaterial[] = [];
  private readonly eewBeamMesh: THREE.Mesh;
  private readonly eewBeamMat: THREE.MeshBasicMaterial;
  private readonly seismicLockBeaconMat: THREE.MeshStandardMaterial;
  private readonly seismicLockHaloMat: THREE.MeshBasicMaterial;
  private readonly seismicLockHaloMesh: THREE.Mesh;
  private readonly boreholeRingMat: THREE.MeshStandardMaterial;
  private readonly phasedArrayPanelMat: THREE.MeshStandardMaterial;
  private readonly fiberBarMat: THREE.MeshStandardMaterial;
  private readonly monolithAccentMat: THREE.MeshStandardMaterial;
  private readonly triaxialBarZ: THREE.Mesh;
  private readonly triaxialBarN: THREE.Mesh;
  private readonly triaxialBarE: THREE.Mesh;

  // Illuminated procedural CanvasTexture 3-axis tri-waveform telemetry monolith
  private readonly consoleCtx: CanvasRenderingContext2D | null;
  private readonly consoleTexture: THREE.CanvasTexture | null;
  private lastConsoleDrawSec = -10;
  private lastConsolePhase = '';

  // Elevated Shinkansen Bullet Train, Commuter Shuttle & Automated Emergency-Brake Signal Gantry
  private readonly shinkansenGroup = new THREE.Group();
  private readonly shuttleGroup = new THREE.Group();
  private readonly brakeGlowMat: THREE.MeshStandardMaterial;
  private readonly brakeHaloMat: THREE.MeshBasicMaterial;
  private readonly shinkansenBrakeHalo: THREE.Mesh;
  private readonly shuttleBrakeHalo: THREE.Mesh;
  private readonly viaductBeaconMat: THREE.MeshStandardMaterial;
  private readonly gantryMatrixMat: THREE.MeshStandardMaterial;
  private readonly gantryGreenLensMat: THREE.MeshStandardMaterial;
  private readonly gantryAmberLensMat: THREE.MeshStandardMaterial;
  private readonly gantryRedLensMat: THREE.MeshStandardMaterial;
  private readonly brakeArcGroup = new THREE.Group();
  private readonly brakeArcMeshes: THREE.Mesh[] = [];
  private readonly brakeArcMats: THREE.MeshStandardMaterial[] = [];
  private readonly brakeRailStripMat: THREE.MeshStandardMaterial;
  private readonly brakeCarpetMat: THREE.MeshBasicMaterial;
  private readonly brakeArcOffsets = [0.35, 1.05, 1.75, 2.45] as const;

  // Skyscraper Base-Isolation Gold Dampers & Rooftop TMD Actuators
  private readonly lrbMoatHaloMesh: THREE.Mesh;
  private readonly lrbMoatHaloMat: THREE.MeshStandardMaterial;
  private readonly lrbTmdGroup = new THREE.Group();
  private readonly lrbTmdMassMesh: THREE.Mesh;
  private readonly lrbTmdMat: THREE.MeshStandardMaterial;
  private readonly fixedAlertHaloMesh: THREE.Mesh;
  private readonly fixedAlertHaloMat: THREE.MeshStandardMaterial;

  // Autonomous Structural-Inspection Quadcopter Drone w/ S-Wave & Post-Quake LiDAR Cone
  private readonly droneGroup = new THREE.Group();
  private readonly droneRotors: THREE.Mesh[] = [];
  private readonly droneBeaconMat: THREE.MeshStandardMaterial;
  private readonly droneScanCone: THREE.Mesh;
  private readonly droneScanMat: THREE.MeshBasicMaterial;
  private readonly droneScanSweepRing: THREE.Mesh;
  private readonly droneScanSweepMat: THREE.MeshBasicMaterial;
  private readonly droneRingMesh: THREE.Mesh;
  private readonly droneRingMat: THREE.MeshBasicMaterial;

  // Pre-allocated scratch colors (zero per-frame allocations!)
  private readonly colorEmerald = new THREE.Color('#10b981');
  private readonly colorEmeraldEmissive = new THREE.Color('#059669');
  private readonly colorGold = new THREE.Color('#fbbf24');
  private readonly colorGoldEmissive = new THREE.Color('#f59e0b');
  private readonly colorCyan = new THREE.Color('#06b6d4');
  private readonly colorSkyCyan = new THREE.Color('#38bdf8');
  private readonly colorAmber = new THREE.Color('#f59e0b');
  private readonly colorCrimson = new THREE.Color('#f43f5e');
  private readonly colorDarkOff = new THREE.Color('#1e293b');
  private readonly colorSlateDim = new THREE.Color('#334155');
  private readonly tmpColorA = new THREE.Color();
  private readonly tmpColorB = new THREE.Color();

  private isDisposed = false;

  public constructor(
    scene: THREE.Scene,
    registry: DisposableRegistry,
    isSwiftShader: boolean,
    mats: LivingSeismicActorsMaterials,
  ) {
    this.isSwiftShader = isSwiftShader;
    this.leadCollarMat = mats.leadCollarMat;
    this.rootGroup.name = 'LivingSeismicWorld';

    // Shared sculptural PBR materials (scene Hemisphere/Directional + emissive only)
    const darkSlateMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#182232', roughness: 0.56, metalness: 0.38 }),
    );
    const consoleChassisMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.56 }),
    );
    const jmaAmberPaintMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#d97706',
        emissive: '#92400e',
        emissiveIntensity: 0.22,
        roughness: 0.34,
        metalness: 0.48,
      }),
    );
    const glassRailMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        roughness: 0.14,
        metalness: 0.12,
        transparent: true,
        opacity: 0.34,
      }),
    );

    this.seismicLockBeaconMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#059669',
        emissiveIntensity: 1.05,
        roughness: 0.18,
        metalness: 0.22,
      }),
    );
    this.seismicLockHaloMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#34d399',
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    this.boreholeRingMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.72,
        roughness: 0.24,
        metalness: 0.45,
      }),
    );
    this.phasedArrayPanelMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#0ea5e9',
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.32,
      }),
    );
    this.fiberBarMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 0.65,
        roughness: 0.22,
        metalness: 0.25,
      }),
    );
    this.monolithAccentMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.75,
        roughness: 0.24,
        metalness: 0.3,
      }),
    );
    this.eewBeamMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#06b6d4',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );

    this.brakeGlowMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#334155',
        emissive: '#f43f5e',
        emissiveIntensity: 0.0,
        roughness: 0.28,
        metalness: 0.45,
      }),
    );
    this.brakeHaloMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#fb7185',
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    this.viaductBeaconMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#475569',
        emissive: '#06b6d4',
        emissiveIntensity: 0.15,
        roughness: 0.28,
        metalness: 0.4,
      }),
    );
    this.gantryMatrixMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#059669',
        emissiveIntensity: 0.68,
        roughness: 0.24,
        metalness: 0.3,
      }),
    );
    this.gantryGreenLensMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 1.15,
        roughness: 0.18,
      }),
    );
    this.gantryAmberLensMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        emissive: '#f59e0b',
        emissiveIntensity: 0.04,
        roughness: 0.18,
      }),
    );
    this.gantryRedLensMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        emissive: '#f43f5e',
        emissiveIntensity: 0.04,
        roughness: 0.18,
      }),
    );
    this.brakeRailStripMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#f43f5e',
        emissiveIntensity: 0.0,
        roughness: 0.22,
        metalness: 0.3,
      }),
    );
    this.brakeCarpetMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#f43f5e',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );

    // 1. Procedural CanvasTexture for live 3-axis BHZ/BHN/BHE tri-waveform telemetry monolith
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      this.consoleCtx = canvas.getContext('2d');
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      this.consoleTexture = registry.track(tex);
    } else {
      this.consoleCtx = null;
      this.consoleTexture = null;
    }

    // Build Waterfront Observatory Pad + Automated JMA Borehole Observatory Tower + 3-Axis Telemetry Monolith
    const deckRefs = this.buildObservatoryDeck(
      registry,
      mats,
      darkSlateMat,
      consoleChassisMat,
      jmaAmberPaintMat,
      glassRailMat,
    );
    this.eewBeamMesh = deckRefs.eewBeamMesh;
    this.seismicLockHaloMesh = deckRefs.seismicLockHaloMesh;
    this.triaxialBarZ = deckRefs.triaxialBarZ;
    this.triaxialBarN = deckRefs.triaxialBarN;
    this.triaxialBarE = deckRefs.triaxialBarE;
    this.rootGroup.add(deckRefs.deck);

    // Build Elevated Shinkansen Bullet Train Viaduct, Automated Emergency-Brake Signal Gantry & Trains
    const trainRefs = this.buildViaductAndTrains(
      registry,
      mats,
      darkSlateMat,
      jmaAmberPaintMat,
    );
    this.shinkansenBrakeHalo = trainRefs.shinkansenBrakeHalo;
    this.shuttleBrakeHalo = trainRefs.shuttleBrakeHalo;

    // Build LRB Gold Damper Energy Halo, Rooftop TMD & Fixed-Base Alert Ring
    this.lrbMoatHaloMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0.25,
        roughness: 0.25,
        metalness: 0.65,
        transparent: true,
        opacity: 0.72,
      }),
    );
    const moatHaloGeo = registry.track(new THREE.TorusGeometry(3.22, 0.11, 10, 40));
    moatHaloGeo.rotateX(Math.PI / 2);
    this.lrbMoatHaloMesh = new THREE.Mesh(moatHaloGeo, this.lrbMoatHaloMat);
    this.lrbMoatHaloMesh.userData.ignoreSightline = true;
    this.rootGroup.add(this.lrbMoatHaloMesh);

    this.lrbTmdMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.35,
        roughness: 0.26,
        metalness: 0.72,
      }),
    );
    const tmdFrame = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.3, 0.16, 1.35)),
      mats.titaniumMat,
    );
    tmdFrame.position.y = 0.08;
    this.lrbTmdGroup.add(tmdFrame);
    this.lrbTmdMassMesh = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.46, 0.52, 0.42, 16)),
      this.lrbTmdMat,
    );
    this.lrbTmdMassMesh.position.y = 0.36;
    this.lrbTmdGroup.add(this.lrbTmdMassMesh);
    markIgnoreSightline(this.lrbTmdGroup);
    this.rootGroup.add(this.lrbTmdGroup);

    this.fixedAlertHaloMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#f43f5e',
        emissive: '#e11d48',
        emissiveIntensity: 0.25,
        roughness: 0.25,
        metalness: 0.5,
        transparent: true,
        opacity: 0.18,
      }),
    );
    const fixedHaloGeo = registry.track(new THREE.TorusGeometry(2.85, 0.09, 10, 36));
    fixedHaloGeo.rotateX(Math.PI / 2);
    this.fixedAlertHaloMesh = new THREE.Mesh(fixedHaloGeo, this.fixedAlertHaloMat);
    this.fixedAlertHaloMesh.userData.ignoreSightline = true;
    this.rootGroup.add(this.fixedAlertHaloMesh);

    // Build Autonomous Structural-Inspection Quadcopter Drone with Upgraded LiDAR Cone
    this.droneBeaconMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 1.0,
        roughness: 0.2,
        metalness: 0.3,
      }),
    );
    this.droneScanMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    this.droneScanSweepMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    this.droneRingMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#34d399',
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    const droneRefs = this.buildInspectionDrone(registry, mats.titaniumMat, darkSlateMat);
    this.droneScanCone = droneRefs.scanCone;
    this.droneScanSweepRing = droneRefs.sweepRing;
    this.droneRingMesh = droneRefs.ringMesh;
    this.rootGroup.add(this.droneGroup);

    markIgnoreSightline(this.rootGroup);
    scene.add(this.rootGroup);
    this.redrawSeismogramConsole(0, 'transit', 270, false);
  }

  private buildObservatoryDeck(
    registry: DisposableRegistry,
    mats: LivingSeismicActorsMaterials,
    darkSlateMat: THREE.Material,
    consoleChassisMat: THREE.Material,
    jmaAmberPaintMat: THREE.Material,
    glassRailMat: THREE.Material,
  ): {
    readonly deck: THREE.Group;
    readonly eewBeamMesh: THREE.Mesh;
    readonly seismicLockHaloMesh: THREE.Mesh;
    readonly triaxialBarZ: THREE.Mesh;
    readonly triaxialBarN: THREE.Mesh;
    readonly triaxialBarE: THREE.Mesh;
  } {
    const deck = new THREE.Group();
    deck.position.set(OBS_DECK_X, OBS_DECK_Y, OBS_DECK_Z);

    // Main architectural cantilevered marine pier deck slab
    const mainSlab = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(5.8, 0.34, 5.0)),
      mats.travertineMat,
    );
    mainSlab.position.set(0, -0.05, 0);
    mainSlab.receiveShadow = true;
    mainSlab.castShadow = !this.isSwiftShader;
    deck.add(mainSlab);

    // Brushed titanium fascia rim trim
    const rimTrim = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(5.96, 0.12, 5.16)),
      mats.titaniumMat,
    );
    rimTrim.position.set(0, 0.12, 0);
    deck.add(rimTrim);

    // Anti-slip dark observatory equipment pad
    const floorPad = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(5.2, 0.04, 4.4)),
      darkSlateMat,
    );
    floorPad.position.set(0, 0.15, 0);
    floorPad.receiveShadow = true;
    deck.add(floorPad);

    // Connecting concrete access walkway anchored seamlessly into coastal seawall with deep piers
    const walkway = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.15, 0.34, 2.1)),
      mats.concreteMat,
    );
    walkway.position.set(-3.1, -0.08, -0.25);
    walkway.receiveShadow = true;
    deck.add(walkway);

    // 6 concrete marine pilings planted firmly into seabed/seawall
    const pilingGeo = registry.track(new THREE.CylinderGeometry(0.28, 0.36, 4.4, 10));
    for (const [px, pz] of [
      [-2.2, -1.9],
      [2.2, -1.9],
      [-2.2, 1.9],
      [2.2, 1.9],
      [-3.55, -0.95],
      [-3.55, 0.45],
    ] as const) {
      const piling = new THREE.Mesh(pilingGeo, mats.concreteMat);
      piling.position.set(px, -2.3, pz);
      deck.add(piling);
    }

    // Perimeter safety balustrade along North & East bay edges
    const railPostGeo = registry.track(new THREE.CylinderGeometry(0.035, 0.035, 0.82, 8));
    for (const px of [-2.65, -0.9, 0.9, 2.65]) {
      const postN = new THREE.Mesh(railPostGeo, mats.titaniumMat);
      postN.position.set(px, 0.54, -2.35);
      deck.add(postN);
    }
    for (const pz of [-2.35, -0.8, 0.8, 2.35]) {
      const postE = new THREE.Mesh(railPostGeo, mats.titaniumMat);
      postE.position.set(2.75, 0.54, pz);
      deck.add(postE);
    }
    const topBarN = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(5.5, 0.05, 0.05)),
      mats.titaniumMat,
    );
    topBarN.position.set(0, 0.95, -2.35);
    deck.add(topBarN);
    const topBarE = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.05, 0.05, 4.75)),
      mats.titaniumMat,
    );
    topBarE.position.set(2.75, 0.95, 0);
    deck.add(topBarE);
    const glassPanelN = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(5.35, 0.65, 0.03)),
      glassRailMat,
    );
    glassPanelN.position.set(0, 0.54, -2.35);
    deck.add(glassPanelN);
    const glassPanelE = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.03, 0.65, 4.6)),
      glassRailMat,
    );
    glassPanelE.position.set(2.75, 0.54, 0);
    deck.add(glassPanelE);

    // Autonomous Drone Helipad marking on NE deck corner (local x=+1.85, z=-1.35 -> world 21.45, 14.85)
    const heliRingGeo = registry.track(new THREE.RingGeometry(0.68, 0.82, 24));
    heliRingGeo.rotateX(-Math.PI / 2);
    const heliRingMat = registry.track(
      new THREE.MeshBasicMaterial({ color: '#14b8a6', side: THREE.DoubleSide }),
    );
    const heliRing = new THREE.Mesh(heliRingGeo, heliRingMat);
    heliRing.position.set(1.85, 0.185, -1.35);
    deck.add(heliRing);

    const hBarMat = registry.track(new THREE.MeshBasicMaterial({ color: '#e2e8f0' }));
    const hLeft = new THREE.Mesh(registry.track(new THREE.BoxGeometry(0.1, 0.01, 0.62)), hBarMat);
    hLeft.position.set(1.63, 0.19, -1.35);
    const hRight = new THREE.Mesh(registry.track(new THREE.BoxGeometry(0.1, 0.01, 0.62)), hBarMat);
    hRight.position.set(2.07, 0.19, -1.35);
    const hCross = new THREE.Mesh(registry.track(new THREE.BoxGeometry(0.46, 0.01, 0.1)), hBarMat);
    hCross.position.set(1.85, 0.19, -1.35);
    deck.add(hLeft, hRight, hCross);

    // Primary Non-Human Hero Actor: Automated JMA Borehole Seismometer Observatory Tower & Phased-Array EEW Beacon
    const towerRefs = this.buildBoreholeObservatoryTower(
      registry,
      mats,
      darkSlateMat,
      consoleChassisMat,
      jmaAmberPaintMat,
    );
    deck.add(towerRefs.towerGroup);

    // Illuminated 3-Axis Tri-Waveform Telemetry Monolith (angled SE toward viewer!)
    const monolithRefs = this.buildTelemetryMonolith(
      registry,
      mats,
      darkSlateMat,
      consoleChassisMat,
      jmaAmberPaintMat,
    );
    deck.add(monolithRefs.monolithGroup);

    // Compact GEONET GNSS Geodetic Crustal-Deformation Reference Pillar (NW corner, zero obstruction)
    const gnssGroup = new THREE.Group();
    gnssGroup.position.set(-2.22, 0.17, -1.38);
    const gnssBase = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.22, 0.28, 1.38, 12)),
      mats.concreteMat,
    );
    gnssBase.position.y = 0.69;
    gnssGroup.add(gnssBase);
    const gnssChokeRing = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.32, 0.3, 0.09, 16)),
      mats.bronzeMat,
    );
    gnssChokeRing.position.y = 1.42;
    gnssGroup.add(gnssChokeRing);
    const gnssDome = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.25, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      mats.travertineMat,
    );
    gnssDome.position.y = 1.46;
    gnssGroup.add(gnssDome);
    const gnssLed = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.24, 0.025, 8, 20)),
      this.fiberBarMat,
    );
    gnssLed.rotation.x = Math.PI * 0.5;
    gnssLed.position.y = 1.35;
    gnssGroup.add(gnssLed);
    deck.add(gnssGroup);

    return {
      deck,
      eewBeamMesh: towerRefs.eewBeamMesh,
      seismicLockHaloMesh: towerRefs.seismicLockHaloMesh,
      triaxialBarZ: monolithRefs.barZ,
      triaxialBarN: monolithRefs.barN,
      triaxialBarE: monolithRefs.barE,
    };
  }

  private buildBoreholeObservatoryTower(
    registry: DisposableRegistry,
    mats: LivingSeismicActorsMaterials,
    darkSlateMat: THREE.Material,
    consoleChassisMat: THREE.Material,
    jmaAmberPaintMat: THREE.Material,
  ): {
    readonly towerGroup: THREE.Group;
    readonly eewBeamMesh: THREE.Mesh;
    readonly seismicLockHaloMesh: THREE.Mesh;
  } {
    const towerGroup = new THREE.Group();
    towerGroup.position.set(0.88, 0.17, 0.48);

    // 1. Sub-Deck Deep Borehole Steel Casing plunging cleanly into bay bedrock
    const subCasing = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.24, 0.24, 4.4, 12)),
      mats.titaniumMat,
    );
    subCasing.position.y = -2.35;
    towerGroup.add(subCasing);

    // Bolted Borehole Wellhead Collar & Illuminated Sensor Status Ring
    const wellheadPlinth = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.76, 0.86, 0.24, 16)),
      mats.titaniumMat,
    );
    wellheadPlinth.position.y = 0.12;
    wellheadPlinth.castShadow = !this.isSwiftShader;
    wellheadPlinth.receiveShadow = true;
    towerGroup.add(wellheadPlinth);

    const boreholeRingGeo = registry.track(new THREE.TorusGeometry(0.8, 0.048, 8, 28));
    boreholeRingGeo.rotateX(Math.PI * 0.5);
    const boreholeRing = new THREE.Mesh(boreholeRingGeo, this.boreholeRingMat);
    boreholeRing.position.y = 0.24;
    towerGroup.add(boreholeRing);

    // 8 structural anchor bolt caps around wellhead flange
    const boltGeo = registry.track(new THREE.CylinderGeometry(0.042, 0.042, 0.07, 6));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bolt = new THREE.Mesh(boltGeo, darkSlateMat);
      bolt.position.set(Math.cos(a) * 0.68, 0.26, Math.sin(a) * 0.68);
      towerGroup.add(bolt);
    }

    // 2. Lower Armored Brushed-Steel & JMA Amber Seismic Equipment Vault (y = 0.24..1.44)
    const lowerCore = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.58, 0.68, 1.12, 8)),
      mats.titaniumMat,
    );
    lowerCore.position.y = 0.8;
    lowerCore.rotation.y = Math.PI * 0.125;
    lowerCore.castShadow = !this.isSwiftShader;
    towerGroup.add(lowerCore);

    // Dark recessed heat-sink louver band + high-visibility JMA amber telemetry collar
    const louverBand = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.615, 0.64, 0.34, 8)),
      consoleChassisMat,
    );
    louverBand.position.y = 0.66;
    louverBand.rotation.y = Math.PI * 0.125;
    towerGroup.add(louverBand);

    const amberCollar = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.605, 0.618, 0.22, 8)),
      jmaAmberPaintMat,
    );
    amberCollar.position.y = 1.06;
    amberCollar.rotation.y = Math.PI * 0.125;
    towerGroup.add(amberCollar);

    // 4 vertical glowing fiber-optic telemetry strips along equipment vault corners
    const fiberGeo = registry.track(new THREE.BoxGeometry(0.055, 0.88, 0.055));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const bar = new THREE.Mesh(fiberGeo, this.fiberBarMat);
      bar.position.set(Math.cos(a) * 0.62, 0.82, Math.sin(a) * 0.62);
      towerGroup.add(bar);
    }

    // Mid-level flanged equipment collar plate
    const midPlate = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.68, 0.62, 0.12, 12)),
      darkSlateMat,
    );
    midPlate.position.y = 1.4;
    towerGroup.add(midPlate);

    // 3. Open-Truss Lattice Section & 4-Sided Phased-Array Microwave Collar (y = 1.46..2.46)
    const strutGeo = registry.track(new THREE.CylinderGeometry(0.045, 0.058, 1.05, 8));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const strut = new THREE.Mesh(strutGeo, mats.titaniumMat);
      strut.position.set(Math.cos(a) * 0.44, 1.94, Math.sin(a) * 0.44);
      strut.rotation.z = Math.cos(a) * 0.1;
      strut.rotation.x = -Math.sin(a) * 0.1;
      towerGroup.add(strut);
    }

    const waveguideCore = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.16, 0.2, 1.08, 12)),
      mats.bronzeMat,
    );
    waveguideCore.position.y = 1.94;
    towerGroup.add(waveguideCore);

    // 4 Phased-Array EEW Radome Panels around upper lattice
    const arrayFrameGeo = registry.track(new THREE.BoxGeometry(0.46, 0.56, 0.08));
    const arrayFaceGeo = registry.track(new THREE.BoxGeometry(0.36, 0.46, 0.04));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const panelHolder = new THREE.Group();
      panelHolder.position.set(Math.cos(a) * 0.44, 1.92, Math.sin(a) * 0.44);
      panelHolder.rotation.y = -a + Math.PI * 0.5;
      const frame = new THREE.Mesh(arrayFrameGeo, consoleChassisMat);
      const face = new THREE.Mesh(arrayFaceGeo, this.phasedArrayPanelMat);
      face.position.z = 0.042;
      panelHolder.add(frame, face);
      towerGroup.add(panelHolder);
    }

    // Upper Azimuth Turret Platform
    const topDeckPlate = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.56, 0.5, 0.14, 14)),
      mats.titaniumMat,
    );
    topDeckPlate.position.y = 2.48;
    towerGroup.add(topDeckPlate);

    const upperAmberTrim = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.54, 0.036, 8, 24)),
      jmaAmberPaintMat,
    );
    upperAmberTrim.rotation.x = Math.PI * 0.5;
    upperAmberTrim.position.y = 2.52;
    towerGroup.add(upperAmberTrim);

    // 4. Rotating VHF/Microwave EEW Broadcast Dish Assembly (y = 2.86, aims directly toward Shinkansen viaduct!)
    this.eewDishGroup.position.set(0, 2.86, 0);
    towerGroup.add(this.eewDishGroup);

    const azimuthDrum = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.24, 0.28, 0.26, 12)),
      consoleChassisMat,
    );
    azimuthDrum.position.y = -0.22;
    this.eewDishGroup.add(azimuthDrum);

    // Side elevation yoke brackets
    const yokeArmGeo = registry.track(new THREE.BoxGeometry(0.08, 0.42, 0.14));
    for (const side of [-1, 1]) {
      const yoke = new THREE.Mesh(yokeArmGeo, mats.titaniumMat);
      yoke.position.set(side * 0.26, -0.02, 0);
      this.eewDishGroup.add(yoke);
    }

    this.eewDishTiltGroup.position.set(0, 0.08, 0.14);
    this.eewDishGroup.add(this.eewDishTiltGroup);

    // Deep sculpted parabolic EEW dish opening along +Z
    const dishBowl = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.72, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.36)),
      mats.travertineMat,
    );
    dishBowl.rotation.x = Math.PI * 0.5;
    dishBowl.position.z = -0.34;
    this.eewDishTiltGroup.add(dishBowl);

    const dishBackPod = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.22, 0.28, 0.28, 12)),
      jmaAmberPaintMat,
    );
    dishBackPod.rotation.x = Math.PI * 0.5;
    dishBackPod.position.z = -0.38;
    this.eewDishTiltGroup.add(dishBackPod);

    const dishRim = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.65, 0.036, 8, 28)),
      mats.bronzeMat,
    );
    dishRim.position.z = 0.04;
    this.eewDishTiltGroup.add(dishRim);

    // Central microwave feedhorn + glowing cyan/amber waveguide tip
    const dishFeed = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.036, 0.055, 0.62, 10)),
      mats.titaniumMat,
    );
    dishFeed.rotation.x = Math.PI * 0.5;
    dishFeed.position.z = 0.28;
    this.eewDishTiltGroup.add(dishFeed);

    const emitterTip = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.09, 10, 8)),
      this.boreholeRingMat,
    );
    emitterTip.position.z = 0.6;
    this.eewDishTiltGroup.add(emitterTip);

    // 4 Concentric Pulsing Cyan P-Wave Early-Warning Broadcast Rings radiating toward Shinkansen Viaduct!
    const pulseGeo = registry.track(new THREE.TorusGeometry(0.46, 0.04, 8, 28));
    for (let i = 0; i < 4; i++) {
      const ringMat = registry.track(
        new THREE.MeshBasicMaterial({
          color: '#06b6d4',
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      );
      const ring = new THREE.Mesh(pulseGeo, ringMat);
      ring.position.z = 0.65 + i * 2.4;
      ring.visible = false;
      this.eewDishTiltGroup.add(ring);
      this.eewPulseRings.push(ring);
      this.eewPulseMats.push(ringMat);
    }

    // Subtle translucent cyan directional microwave telemetry beam cone projecting toward Signal Gantry RX dish
    const beamGeo = registry.track(new THREE.ConeGeometry(0.95, 11.0, 18, 1, true));
    beamGeo.translate(0, -5.5, 0);
    beamGeo.rotateX(-Math.PI * 0.5);
    const eewBeamMesh = new THREE.Mesh(beamGeo, this.eewBeamMat);
    eewBeamMesh.position.z = 0.62;
    eewBeamMesh.visible = false;
    this.eewDishTiltGroup.add(eewBeamMesh);

    // 5. Crown Glowing Green/Red Seismic-Lock Status Beacon inside Titanium Fresnel Cage (y = 3.5..4.15)
    const crownMast = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.065, 0.09, 0.92, 10)),
      mats.titaniumMat,
    );
    crownMast.position.set(0, 3.02, -0.34);
    towerGroup.add(crownMast);

    const lanternBase = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.28, 0.24, 0.14, 12)),
      consoleChassisMat,
    );
    lanternBase.position.set(0, 3.52, -0.34);
    towerGroup.add(lanternBase);

    const lanternCore = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.25, 16, 12)),
      this.seismicLockBeaconMat,
    );
    lanternCore.position.set(0, 3.78, -0.34);
    towerGroup.add(lanternCore);

    const cageRodGeo = registry.track(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 6));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const rod = new THREE.Mesh(cageRodGeo, mats.titaniumMat);
      rod.position.set(Math.cos(a) * 0.28, 3.78, -0.34 + Math.sin(a) * 0.28);
      towerGroup.add(rod);
    }

    const lanternCap = new THREE.Mesh(
      registry.track(new THREE.ConeGeometry(0.3, 0.2, 12)),
      consoleChassisMat,
    );
    lanternCap.position.set(0, 4.12, -0.34);
    towerGroup.add(lanternCap);

    const lightningRod = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.014, 0.024, 0.45, 6)),
      mats.titaniumMat,
    );
    lightningRod.position.set(0, 4.42, -0.34);
    towerGroup.add(lightningRod);

    const lockHaloGeo = registry.track(new THREE.TorusGeometry(0.42, 0.048, 8, 28));
    lockHaloGeo.rotateX(Math.PI * 0.5);
    const seismicLockHaloMesh = new THREE.Mesh(lockHaloGeo, this.seismicLockHaloMat);
    seismicLockHaloMesh.position.set(0, 3.78, -0.34);
    towerGroup.add(seismicLockHaloMesh);

    return { towerGroup, eewBeamMesh, seismicLockHaloMesh };
  }

  private buildTelemetryMonolith(
    registry: DisposableRegistry,
    mats: LivingSeismicActorsMaterials,
    darkSlateMat: THREE.Material,
    consoleChassisMat: THREE.Material,
    jmaAmberPaintMat: THREE.Material,
  ): {
    readonly monolithGroup: THREE.Group;
    readonly barZ: THREE.Mesh;
    readonly barN: THREE.Mesh;
    readonly barE: THREE.Mesh;
  } {
    const monolithGroup = new THREE.Group();
    monolithGroup.position.set(-1.12, 0.17, 0.78);
    monolithGroup.rotation.y = 0.44;

    // Armored stepped outdoor telemetry plinth
    const baseFoot = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.58, 0.18, 0.76)),
      mats.titaniumMat,
    );
    baseFoot.position.set(0, 0.09, 0);
    baseFoot.receiveShadow = true;
    monolithGroup.add(baseFoot);

    const pedestal = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.38, 0.72, 0.56)),
      consoleChassisMat,
    );
    pedestal.position.set(0, 0.54, 0);
    pedestal.castShadow = !this.isSwiftShader;
    monolithGroup.add(pedestal);

    // High-visibility JMA amber equipment band & glowing status accent bar
    const plinthBand = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.42, 0.12, 0.6)),
      jmaAmberPaintMat,
    );
    plinthBand.position.set(0, 0.86, 0);
    monolithGroup.add(plinthBand);

    const statusStrip = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.32, 0.055, 0.055)),
      this.monolithAccentMat,
    );
    statusStrip.position.set(0, 0.64, 0.295);
    monolithGroup.add(statusStrip);

    // Main Wide Illuminated 3-Axis Tri-Waveform Monolith Housing (angled cleanly toward SE camera)
    const bezel = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.52, 1.24, 0.22)),
      consoleChassisMat,
    );
    bezel.position.set(0, 1.56, -0.02);
    bezel.rotation.x = -0.1;
    bezel.castShadow = !this.isSwiftShader;
    monolithGroup.add(bezel);

    // Protective architectural titanium sun-visor hood over monolith top
    const hood = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.6, 0.08, 0.42)),
      mats.titaniumMat,
    );
    hood.position.set(0, 2.21, 0.03);
    hood.rotation.x = -0.05;
    monolithGroup.add(hood);

    const screenMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: this.consoleTexture,
        emissive: '#ffffff',
        emissiveMap: this.consoleTexture,
        emissiveIntensity: 0.96,
        roughness: 0.2,
        metalness: 0.08,
      }),
    );
    const screenPlane = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(2.04, 1.02)),
      screenMat,
    );
    screenPlane.position.set(-0.14, 1.56, 0.095);
    screenPlane.rotation.x = -0.1;
    monolithGroup.add(screenPlane);

    // Physical 3-Axis Borehole Seismometer Vertical Level Bars (Z / N / E) on right bezel edge
    const meterBack = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.28, 1.02, 0.04)),
      darkSlateMat,
    );
    meterBack.position.set(1.06, 1.56, 0.082);
    meterBack.rotation.x = -0.1;
    monolithGroup.add(meterBack);

    const barGeo = registry.track(new THREE.BoxGeometry(0.052, 0.86, 0.035));
    barGeo.translate(0, 0.43, 0);

    const makeTriaxialBar = (hex: string, localX: number) => {
      const mat = registry.track(
        new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 1.15,
          roughness: 0.2,
        }),
      );
      const bar = new THREE.Mesh(barGeo, mat);
      bar.position.set(localX, 1.12, 0.142);
      bar.rotation.x = -0.1;
      bar.scale.y = 0.25;
      monolithGroup.add(bar);
      return bar;
    };

    const barZ = makeTriaxialBar('#38bdf8', 0.985);
    const barN = makeTriaxialBar('#f59e0b', 1.06);
    const barE = makeTriaxialBar('#10b981', 1.135);

    return { monolithGroup, barZ, barN, barE };
  }

  private buildViaductAndTrains(
    registry: DisposableRegistry,
    mats: LivingSeismicActorsMaterials,
    darkSlateMat: THREE.Material,
    jmaAmberPaintMat: THREE.Material,
  ): {
    readonly shinkansenBrakeHalo: THREE.Mesh;
    readonly shuttleBrakeHalo: THREE.Mesh;
  } {
    const viaductGroup = new THREE.Group();
    viaductGroup.position.set(0, 0, VIADUCT_Z);
    this.rootGroup.add(viaductGroup);

    // Continuous architectural concrete box-girder viaduct spanning X=[-15.2..+15.2]
    const deckBox = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(30.8, 0.56, 2.55)),
      mats.concreteMat,
    );
    deckBox.position.set(0, VIADUCT_DECK_Y - 0.28, 0);
    deckBox.receiveShadow = true;
    deckBox.castShadow = !this.isSwiftShader;
    viaductGroup.add(deckBox);

    // Acoustic concrete parapet curbs along North & South viaduct rims
    const curbGeo = registry.track(new THREE.BoxGeometry(30.8, 0.34, 0.14));
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeo, mats.travertineMat);
      curb.position.set(0, VIADUCT_DECK_Y + 0.14, side * 1.24);
      viaductGroup.add(curb);
    }

    // Dual track ballast strip & 4 brushed steel rails
    const ballast = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(30.6, 0.05, 2.2)),
      darkSlateMat,
    );
    ballast.position.set(0, VIADUCT_DECK_Y + 0.02, 0);
    viaductGroup.add(ballast);

    const railGeo = registry.track(new THREE.BoxGeometry(30.6, 0.05, 0.06));
    for (const rz of [-0.74, -0.32, 0.32, 0.74]) {
      const rail = new THREE.Mesh(railGeo, mats.titaniumMat);
      rail.position.set(0, VIADUCT_DECK_Y + 0.06, rz);
      viaductGroup.add(rail);
    }

    // 9 tapered viaduct piers grounded deeply into basin terrain (ZERO floating!)
    const pierXs = [-13.2, -9.9, -6.6, -3.3, 0.0, 3.3, 6.6, 9.9, 13.2];
    const pierCapGeo = registry.track(new THREE.BoxGeometry(0.95, 0.32, 2.25));
    for (const px of pierXs) {
      const groundY = evaluateBasinElevation(px, VIADUCT_Z);
      const topY = VIADUCT_DECK_Y - 0.52;
      const pierH = Math.max(1.2, topY - (groundY - 0.9));
      const pierCol = new THREE.Mesh(
        registry.track(new THREE.BoxGeometry(0.72, pierH, 1.25)),
        mats.concreteMat,
      );
      pierCol.position.set(px, topY - pierH * 0.5, 0);
      pierCol.castShadow = !this.isSwiftShader;
      viaductGroup.add(pierCol);

      const pierCap = new THREE.Mesh(pierCapGeo, mats.travertineMat);
      pierCap.position.set(px, topY - 0.1, 0);
      viaductGroup.add(pierCap);
    }

    // Western Foothill Tunnel Portal (X=-15.35) embedded cleanly into western coastal hills
    const portalWall = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(1.15, 2.35, 3.35)),
      mats.concreteMat,
    );
    portalWall.position.set(-15.35, VIADUCT_DECK_Y + 0.65, 0);
    viaductGroup.add(portalWall);

    const portalOpening = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(1.22, 1.48, 2.18)),
      darkSlateMat,
    );
    portalOpening.position.set(-15.35, VIADUCT_DECK_Y + 0.72, 0);
    viaductGroup.add(portalOpening);

    // Eastern Waterfront Open Architectural Station Canopy (X=+14.0)
    const canopyRoof = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.8, 0.16, 3.05)),
      mats.travertineMat,
    );
    canopyRoof.position.set(14.0, VIADUCT_DECK_Y + 2.25, 0);
    viaductGroup.add(canopyRoof);

    const canopyAccent = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.84, 0.08, 3.1)),
      mats.titaniumMat,
    );
    canopyAccent.position.set(14.0, VIADUCT_DECK_Y + 2.16, 0);
    viaductGroup.add(canopyAccent);

    const canopyColGeo = registry.track(new THREE.CylinderGeometry(0.075, 0.09, 2.18, 8));
    for (const cx of [12.9, 15.1]) {
      for (const cz of [-1.25, 1.25]) {
        const col = new THREE.Mesh(canopyColGeo, mats.titaniumMat);
        col.position.set(cx, VIADUCT_DECK_Y + 1.1, cz);
        viaductGroup.add(col);
      }
    }

    // Track end buffer stops on East terminus
    const bufferGeo = registry.track(new THREE.BoxGeometry(0.28, 0.42, 0.72));
    for (const bz of [-0.53, 0.53]) {
      const buf = new THREE.Mesh(bufferGeo, darkSlateMat);
      buf.position.set(15.25, VIADUCT_DECK_Y + 0.25, bz);
      viaductGroup.add(buf);
    }

    // 6 Standard Overhead Catenary Gantry Portals + Dual EEW Warning Beacons (leaving X=+8.8 for Hero Signal Gantry)
    const gantryPostGeo = registry.track(new THREE.CylinderGeometry(0.055, 0.068, 2.15, 8));
    const gantryCrossGeo = registry.track(new THREE.BoxGeometry(0.1, 0.1, 2.65));
    const beaconGeo = registry.track(new THREE.SphereGeometry(0.155, 10, 8));
    for (const gx of [-11.5, -7.7, -3.8, 0.0, 4.0, 11.6]) {
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(gantryPostGeo, mats.titaniumMat);
        post.position.set(gx, VIADUCT_DECK_Y + 1.05, side * 1.22);
        viaductGroup.add(post);
      }
      const cross = new THREE.Mesh(gantryCrossGeo, mats.titaniumMat);
      cross.position.set(gx, VIADUCT_DECK_Y + 2.08, 0);
      viaductGroup.add(cross);

      for (const bz of [-0.72, 0.72]) {
        const beacon = new THREE.Mesh(beaconGeo, this.viaductBeaconMat);
        beacon.position.set(gx, VIADUCT_DECK_Y + 2.28, bz);
        viaductGroup.add(beacon);
      }
    }

    // Secondary Non-Human Actor: Sculpted Automated Shinkansen Emergency-Brake Signal Gantry (X = +7.4)
    this.buildEmergencyBrakeSignalGantry(
      viaductGroup,
      registry,
      mats,
      darkSlateMat,
      jmaAmberPaintMat,
    );

    // Dynamic Flashing Amber/Crimson Track-Side Braking Arcs right ahead of the decelerating Shinkansen train!
    this.buildShinkansenBrakingArcs(viaductGroup, registry);

    // Flagship 3-Car Shinkansen Urban Bullet Train (South Track Z = +0.53 local)
    const pearlBodyMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.24, metalness: 0.22 }),
    );
    const shinkansenTealMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#0d9488',
        emissive: '#0f766e',
        emissiveIntensity: 0.2,
        roughness: 0.28,
        metalness: 0.45,
      }),
    );
    const shuttleIndigoMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#4f46e5',
        emissive: '#3730a3',
        emissiveIntensity: 0.2,
        roughness: 0.3,
        metalness: 0.4,
      }),
    );
    const cabinWindowMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fde68a',
        emissiveIntensity: 0.58,
        roughness: 0.16,
        metalness: 0.3,
      }),
    );
    const cockpitMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.75 }),
    );
    const headlightMat = registry.track(
      new THREE.MeshBasicMaterial({ color: '#fef9c3' }),
    );

    this.shinkansenGroup.position.set(-1.2, VIADUCT_DECK_Y + 0.11, 0.53);
    viaductGroup.add(this.shinkansenGroup);

    const carOffsets = [-2.85, 0, 2.85];
    const carBodyGeo = registry.track(new THREE.BoxGeometry(2.55, 0.66, 0.68));
    const carRoofGeo = registry.track(new THREE.BoxGeometry(2.5, 0.14, 0.58));
    const stripeGeo = registry.track(new THREE.BoxGeometry(2.57, 0.1, 0.7));
    const winStripGeo = registry.track(new THREE.BoxGeometry(2.22, 0.17, 0.71));
    const brakeBarGeo = registry.track(new THREE.BoxGeometry(2.42, 0.11, 0.73));
    const bogieGeo = registry.track(new THREE.BoxGeometry(0.62, 0.18, 0.52));

    for (let i = 0; i < carOffsets.length; i++) {
      const cx = carOffsets[i];
      const body = new THREE.Mesh(carBodyGeo, pearlBodyMat);
      body.position.set(cx, 0.44, 0);
      body.castShadow = !this.isSwiftShader;
      this.shinkansenGroup.add(body);

      const roof = new THREE.Mesh(carRoofGeo, pearlBodyMat);
      roof.position.set(cx, 0.8, 0);
      this.shinkansenGroup.add(roof);

      const stripe = new THREE.Mesh(stripeGeo, shinkansenTealMat);
      stripe.position.set(cx, 0.34, 0);
      this.shinkansenGroup.add(stripe);

      const winStrip = new THREE.Mesh(winStripGeo, cabinWindowMat);
      winStrip.position.set(cx, 0.56, 0);
      this.shinkansenGroup.add(winStrip);

      // Underbody regenerative magnetic emergency brake strip
      const brakeBar = new THREE.Mesh(brakeBarGeo, this.brakeGlowMat);
      brakeBar.position.set(cx, 0.16, 0);
      this.shinkansenGroup.add(brakeBar);

      for (const bx of [-0.72, 0.72]) {
        const bogie = new THREE.Mesh(bogieGeo, darkSlateMat);
        bogie.position.set(cx + bx, 0.1, 0);
        this.shinkansenGroup.add(bogie);
      }
    }

    // Flexible dark gangway bellows between cars
    const couplerGeo = registry.track(new THREE.BoxGeometry(0.32, 0.56, 0.58));
    for (const gx of [-1.425, 1.425]) {
      const coupler = new THREE.Mesh(couplerGeo, darkSlateMat);
      coupler.position.set(gx, 0.44, 0);
      this.shinkansenGroup.add(coupler);
    }

    // Sculpted aerodynamic Shinkansen duckbill nosecones at front (+X) & rear (-X)
    const noseLowerGeo = registry.track(new THREE.ConeGeometry(0.36, 1.38, 12));
    noseLowerGeo.rotateZ(-Math.PI * 0.5);
    const noseFront = new THREE.Mesh(noseLowerGeo, pearlBodyMat);
    noseFront.scale.set(1.0, 0.85, 0.94);
    noseFront.position.set(4.78, 0.34, 0);
    this.shinkansenGroup.add(noseFront);

    const noseCockpit = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.75, 0.28, 0.52)),
      cockpitMat,
    );
    noseCockpit.position.set(4.32, 0.58, 0);
    noseCockpit.rotation.z = -0.34;
    this.shinkansenGroup.add(noseCockpit);

    const noseRear = new THREE.Mesh(noseLowerGeo, pearlBodyMat);
    noseRear.rotation.y = Math.PI;
    noseRear.scale.set(1.0, 0.85, 0.94);
    noseRear.position.set(-4.78, 0.34, 0);
    this.shinkansenGroup.add(noseRear);

    // Twin warm LED headlights on lead nose
    const hlGeo = registry.track(new THREE.SphereGeometry(0.065, 8, 6));
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(hlGeo, headlightMat);
      hl.position.set(5.15, 0.32, side * 0.16);
      this.shinkansenGroup.add(hl);
    }

    // Roof single-arm pantograph on center coach
    const pantoArm = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.75, 0.05, 0.36)),
      mats.titaniumMat,
    );
    pantoArm.position.set(0, 1.05, 0);
    pantoArm.rotation.z = 0.28;
    this.shinkansenGroup.add(pantoArm);
    const pantoShoe = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.14, 0.04, 0.52)),
      mats.bronzeMat,
    );
    pantoShoe.position.set(0.28, 1.24, 0);
    this.shinkansenGroup.add(pantoShoe);

    // Additive under-rail magnetic regenerative brake glow halo beneath Shinkansen
    const shinkansenBrakeHalo = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(9.6, 1.45)),
      this.brakeHaloMat,
    );
    shinkansenBrakeHalo.rotation.x = -Math.PI * 0.5;
    shinkansenBrakeHalo.position.set(0, 0.03, 0);
    this.shinkansenGroup.add(shinkansenBrakeHalo);

    // Opposite-Track 2-Car Commuter Viaduct Shuttle (North Track Z = -0.53 local)
    this.shuttleGroup.position.set(-5.4, VIADUCT_DECK_Y + 0.11, -0.53);
    viaductGroup.add(this.shuttleGroup);

    const shuttleBodyGeo = registry.track(new THREE.BoxGeometry(2.15, 0.62, 0.62));
    const shuttleStripeGeo = registry.track(new THREE.BoxGeometry(2.18, 0.11, 0.64));
    const shuttleWinGeo = registry.track(new THREE.BoxGeometry(1.88, 0.18, 0.65));
    const shuttleBrakeGeo = registry.track(new THREE.BoxGeometry(2.05, 0.1, 0.67));

    for (const sx of [-1.18, 1.18]) {
      const sBody = new THREE.Mesh(shuttleBodyGeo, pearlBodyMat);
      sBody.position.set(sx, 0.42, 0);
      this.shuttleGroup.add(sBody);

      const sStripe = new THREE.Mesh(shuttleStripeGeo, shuttleIndigoMat);
      sStripe.position.set(sx, 0.31, 0);
      this.shuttleGroup.add(sStripe);

      const sWin = new THREE.Mesh(shuttleWinGeo, cabinWindowMat);
      sWin.position.set(sx, 0.54, 0);
      this.shuttleGroup.add(sWin);

      const sBrake = new THREE.Mesh(shuttleBrakeGeo, this.brakeGlowMat);
      sBrake.position.set(sx, 0.14, 0);
      this.shuttleGroup.add(sBrake);
    }

    const shuttleCab = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.45, 0.36, 0.56)),
      cockpitMat,
    );
    shuttleCab.position.set(-2.32, 0.48, 0);
    shuttleCab.rotation.z = 0.22;
    this.shuttleGroup.add(shuttleCab);

    const shuttleBrakeHalo = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(5.0, 1.2)),
      this.brakeHaloMat,
    );
    shuttleBrakeHalo.rotation.x = -Math.PI * 0.5;
    shuttleBrakeHalo.position.set(0, 0.03, 0);
    this.shuttleGroup.add(shuttleBrakeHalo);

    return { shinkansenBrakeHalo, shuttleBrakeHalo };
  }

  private buildEmergencyBrakeSignalGantry(
    viaductGroup: THREE.Group,
    registry: DisposableRegistry,
    mats: LivingSeismicActorsMaterials,
    darkSlateMat: THREE.Material,
    jmaAmberPaintMat: THREE.Material,
  ): void {
    const gantry = new THREE.Group();
    gantry.position.set(SIGNAL_GANTRY_X, VIADUCT_DECK_Y, 0);
    viaductGroup.add(gantry);

    // Heavy twin A-frame brushed-steel truss towers flanking both tracks
    const mainLegGeo = registry.track(new THREE.BoxGeometry(0.18, 2.75, 0.18));
    const braceGeo = registry.track(new THREE.BoxGeometry(0.12, 2.65, 0.12));
    for (const side of [-1, 1]) {
      const zLeg = side * 1.28;
      for (const ox of [-0.26, 0.26]) {
        const leg = new THREE.Mesh(mainLegGeo, mats.titaniumMat);
        leg.position.set(ox, 1.38, zLeg);
        leg.rotation.z = ox > 0 ? 0.06 : -0.06;
        gantry.add(leg);
      }
      const brace = new THREE.Mesh(braceGeo, jmaAmberPaintMat);
      brace.position.set(0, 1.38, zLeg);
      brace.rotation.z = 0.22 * side;
      gantry.add(brace);
    }

    // Overhead signal truss box bridge
    const bridgeBox = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.68, 0.54, 2.86)),
      darkSlateMat,
    );
    bridgeBox.position.set(0, 2.52, 0);
    bridgeBox.castShadow = !this.isSwiftShader;
    gantry.add(bridgeBox);

    const bridgeTopTrim = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.74, 0.09, 2.92)),
      jmaAmberPaintMat,
    );
    bridgeTopTrim.position.set(0, 2.82, 0);
    gantry.add(bridgeTopTrim);

    // Illuminated LED Matrix Emergency Brake Strip on BOTH East (+X) and West (-X) faces
    const matrixGeo = registry.track(new THREE.BoxGeometry(0.05, 0.28, 1.75));
    for (const side of [-1, 1]) {
      const matrix = new THREE.Mesh(matrixGeo, this.gantryMatrixMat);
      matrix.position.set(side * 0.355, 2.52, 0);
      gantry.add(matrix);
    }

    // Dual 3-Aspect Vertical Railway Signal Heads (Emerald / Amber / Crimson) on East & West gantry faces
    const housingGeo = registry.track(new THREE.BoxGeometry(0.2, 0.66, 0.26));
    const lensGeo = registry.track(new THREE.CylinderGeometry(0.072, 0.072, 0.05, 10));
    lensGeo.rotateZ(Math.PI * 0.5);

    for (const faceDir of [-1, 1]) {
      for (const trackZ of [-0.55, 0.55]) {
        const housing = new THREE.Mesh(housingGeo, darkSlateMat);
        housing.position.set(faceDir * 0.42, 2.18, trackZ);
        gantry.add(housing);

        const greenLens = new THREE.Mesh(lensGeo, this.gantryGreenLensMat);
        greenLens.position.set(faceDir * 0.52, 2.38, trackZ);
        gantry.add(greenLens);

        const amberLens = new THREE.Mesh(lensGeo, this.gantryAmberLensMat);
        amberLens.position.set(faceDir * 0.52, 2.18, trackZ);
        gantry.add(amberLens);

        const redLens = new THREE.Mesh(lensGeo, this.gantryRedLensMat);
        redLens.position.set(faceDir * 0.52, 1.98, trackZ);
        gantry.add(redLens);
      }
    }

    // Overhead Microwave EEW Receiver Dish aimed directly East (+X) toward JMA Borehole Observatory Tower
    const rxMast = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.045, 0.06, 0.46, 8)),
      mats.titaniumMat,
    );
    rxMast.position.set(0.18, 3.08, 0.45);
    gantry.add(rxMast);

    const rxDish = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.38)),
      mats.travertineMat,
    );
    rxDish.rotation.z = -Math.PI * 0.5;
    rxDish.position.set(0.12, 3.3, 0.45);
    gantry.add(rxDish);

    // Twin overhead strobe beacons
    const topBeaconGeo = registry.track(new THREE.SphereGeometry(0.17, 12, 10));
    for (const bz of [-1.05, 1.05]) {
      const b = new THREE.Mesh(topBeaconGeo, this.viaductBeaconMat);
      b.position.set(0, 3.04, bz);
      gantry.add(b);
    }
  }

  private buildShinkansenBrakingArcs(
    viaductGroup: THREE.Group,
    registry: DisposableRegistry,
  ): void {
    this.brakeArcGroup.position.set(4.1, VIADUCT_DECK_Y + 0.08, 0.53);
    this.brakeArcGroup.visible = false;
    viaductGroup.add(this.brakeArcGroup);

    // 4 curved overhead track-side braking arches projecting directly ahead of the decelerating Shinkansen nose
    const arcGeo = registry.track(new THREE.TorusGeometry(0.72, 0.064, 8, 24, Math.PI));
    arcGeo.rotateY(Math.PI * 0.5);

    for (let i = 0; i < this.brakeArcOffsets.length; i++) {
      const mat = registry.track(
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? '#f59e0b' : '#e11d48',
          emissive: i % 2 === 0 ? '#d97706' : '#e11d48',
          emissiveIntensity: 1.5,
          roughness: 0.2,
          transparent: true,
          opacity: 0.94,
        }),
      );
      const arch = new THREE.Mesh(arcGeo, mat);
      arch.position.set(this.brakeArcOffsets[i], 0.06, 0);
      this.brakeArcGroup.add(arch);
      this.brakeArcMeshes.push(arch);
      this.brakeArcMats.push(mat);
    }

    // Twin parallel track-side glowing braking warning strips flanking the South Shinkansen rails
    const stripGeo = registry.track(new THREE.BoxGeometry(2.65, 0.07, 0.1));
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(stripGeo, this.brakeRailStripMat);
      strip.position.set(1.4, 0.04, side * 0.44);
      this.brakeArcGroup.add(strip);
    }

    // Additive braking corridor glow carpet on track ballast directly ahead of nose
    const carpet = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(2.85, 1.15)),
      this.brakeCarpetMat,
    );
    carpet.rotation.x = -Math.PI * 0.5;
    carpet.position.set(1.4, 0.025, 0);
    this.brakeArcGroup.add(carpet);
  }

  private buildInspectionDrone(
    registry: DisposableRegistry,
    titaniumMat: THREE.Material,
    darkSlateMat: THREE.Material,
  ): {
    readonly scanCone: THREE.Mesh;
    readonly sweepRing: THREE.Mesh;
    readonly ringMesh: THREE.Mesh;
  } {
    this.droneGroup.scale.setScalar(1.3);

    const shellMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28, metalness: 0.34 }),
    );
    const rotorDiscMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#a7f3d0',
        transparent: true,
        opacity: 0.46,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    // Central aerodynamic carbon-ceramic quadcopter fuselage
    const hull = new THREE.Mesh(
      registry.track(new THREE.OctahedronGeometry(0.34, 1)),
      shellMat,
    );
    hull.scale.set(1.25, 0.5, 1.08);
    this.droneGroup.add(hull);

    // Glowing telemetry status canopy dome
    const topDome = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.16, 12, 8)),
      this.droneBeaconMat,
    );
    topDome.position.set(0, 0.16, 0);
    this.droneGroup.add(topDome);

    // Twin carbon landing skids so drone rests cleanly on observatory helipad
    const skidBarGeo = registry.track(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6));
    skidBarGeo.rotateX(Math.PI * 0.5);
    const skidStrutGeo = registry.track(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 6));
    for (const side of [-1, 1]) {
      const skid = new THREE.Mesh(skidBarGeo, darkSlateMat);
      skid.position.set(side * 0.34, -0.25, 0);
      this.droneGroup.add(skid);
      for (const sz of [-0.2, 0.2]) {
        const strut = new THREE.Mesh(skidStrutGeo, titaniumMat);
        strut.position.set(side * 0.28, -0.15, sz);
        strut.rotation.z = side * -0.28;
        this.droneGroup.add(strut);
      }
    }

    // Articulated forward optical / LiDAR structural inspection turret pod
    const gimbal = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.14, 12, 10)),
      darkSlateMat,
    );
    gimbal.position.set(0, -0.14, 0.25);
    this.droneGroup.add(gimbal);

    const lens = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.068, 0.068, 0.07, 10)),
      this.droneBeaconMat,
    );
    lens.rotation.x = Math.PI * 0.5;
    lens.position.set(0, -0.14, 0.36);
    this.droneGroup.add(lens);

    // 4 diagonal carbon booms + motor pods + spinning rotor discs
    const armGeo = registry.track(new THREE.BoxGeometry(0.76, 0.055, 0.07));
    const motorGeo = registry.track(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 10));
    const rotorGeo = registry.track(new THREE.RingGeometry(0.05, 0.32, 16));
    rotorGeo.rotateX(-Math.PI / 2);
    const bladeGeo = registry.track(new THREE.BoxGeometry(0.58, 0.014, 0.055));

    const angles = [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.25, -Math.PI * 0.75];
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const arm = new THREE.Mesh(armGeo, darkSlateMat);
      arm.rotation.y = a;
      arm.position.set(Math.cos(a) * 0.34, 0.03, Math.sin(a) * 0.34);
      this.droneGroup.add(arm);

      const mx = Math.cos(a) * 0.62;
      const mz = Math.sin(a) * 0.62;
      const motor = new THREE.Mesh(motorGeo, titaniumMat);
      motor.position.set(mx, 0.07, mz);
      this.droneGroup.add(motor);

      const rotorDisc = new THREE.Mesh(rotorGeo, rotorDiscMat);
      rotorDisc.position.set(mx, 0.145, mz);
      const blade = new THREE.Mesh(bladeGeo, darkSlateMat);
      rotorDisc.add(blade);
      this.droneGroup.add(rotorDisc);
      this.droneRotors.push(rotorDisc);
    }

    // Upgraded Volumetric Scanning LiDAR Cone projecting forward-downward toward LRB Skyscrapers
    const coneGeo = registry.track(new THREE.ConeGeometry(1.42, 4.9, 20, 1, true));
    coneGeo.translate(0, -2.45, 0);
    const scanCone = new THREE.Mesh(coneGeo, this.droneScanMat);
    scanCone.position.set(0, -0.14, 0.34);
    scanCone.rotation.x = -Math.PI * 0.36;
    this.droneGroup.add(scanCone);

    // Animated horizontal LiDAR laser scan ring gliding continuously down the volumetric cone
    const sweepRingGeo = registry.track(new THREE.TorusGeometry(1.0, 0.045, 8, 28));
    sweepRingGeo.rotateX(Math.PI * 0.5);
    const sweepRing = new THREE.Mesh(sweepRingGeo, this.droneScanSweepMat);
    sweepRing.position.set(0, -2.2, 0);
    scanCone.add(sweepRing);

    // Subtle glowing aerial telemetry locator ring beneath drone
    const ringGeo = registry.track(new THREE.TorusGeometry(0.72, 0.032, 8, 28));
    ringGeo.rotateX(Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, this.droneRingMat);
    ringMesh.position.set(0, -0.28, 0);
    this.droneGroup.add(ringMesh);

    return { scanCone, sweepRing, ringMesh };
  }

  private redrawSeismogramConsole(
    elapsedSec: number,
    phase: string,
    speedKmh: number,
    eewSent: boolean,
  ): void {
    const ctx = this.consoleCtx;
    const tex = this.consoleTexture;
    if (!ctx || !tex) return;

    const w = 512;
    const h = 256;
    ctx.fillStyle = '#07111f';
    ctx.fillRect(0, 0, w, h);

    // Technical waveform oscilloscope grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1;
    for (let x = 24; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 42);
      ctx.lineTo(x, h - 46);
      ctx.stroke();
    }
    for (let y = 52; y < h - 44; y += 34) {
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(w - 14, y);
      ctx.stroke();
    }

    // Header telemetry bar
    const bannerColor =
      phase === 'eew_brake'
        ? '#f59e0b'
        : phase === 'swave_dampen'
          ? '#f43f5e'
          : phase === 'drone_inspect'
            ? '#10b981'
            : '#0ea5e9';
    ctx.fillStyle = bannerColor;
    ctx.fillRect(0, 0, w, 34);

    ctx.fillStyle = '#06101c';
    ctx.font = 'bold 15px monospace';
    const headerTitle =
      phase === 'eew_brake'
        ? 'JMA BOREHOLE TK-09 :: EEW PHASED-ARRAY TX'
        : phase === 'swave_dampen'
          ? 'JMA BOREHOLE TK-09 :: SEISMIC LOCK + LIDAR'
          : phase === 'drone_inspect'
            ? 'JMA BOREHOLE TK-09 :: ALL-CLEAR VERIFIED'
            : 'JMA BOREHOLE TK-09 :: 3-AXIS BHZ/BHN/BHE';
    ctx.fillText(headerTitle, 14, 23);

    // 3-axis real-time Z / N / E borehole seismogram waveforms
    const amp =
      phase === 'swave_dampen'
        ? 26
        : phase === 'eew_brake'
          ? 14
          : phase === 'drone_inspect'
            ? 3.5
            : 4.5;
    const freq = phase === 'eew_brake' ? 0.32 : phase === 'swave_dampen' ? 0.19 : 0.12;
    const channels: ReadonlyArray<readonly [string, number, string, number]> = [
      ['BHZ', 74, '#38bdf8', 0.0],
      ['BHN', 124, '#f59e0b', 1.7],
      ['BHE', 174, '#10b981', 3.1],
    ];

    for (const [label, cy, color, ph] of channels) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(label, 14, cy + 4);

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 58; x <= w - 18; x += 4) {
        const u = (x - 58) / (w - 76);
        const envelope =
          phase === 'eew_brake'
            ? u > 0.42
              ? 1.0
              : 0.22
            : phase === 'swave_dampen'
              ? 0.55 + 0.45 * Math.sin(u * Math.PI)
              : 0.5;
        const wave =
          Math.sin(x * freq + elapsedSec * 9.0 + ph) * 0.65 +
          Math.sin(x * freq * 2.3 - elapsedSec * 14.0 + ph) * 0.35;
        const y = cy + wave * amp * envelope;
        if (x === 58) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Bottom status strip: Shinkansen speed & Signal Gantry / LiDAR state
    ctx.fillStyle = '#0f1d33';
    ctx.fillRect(14, h - 38, w - 28, 28);
    ctx.strokeStyle = bannerColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(14, h - 38, w - 28, 28);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px monospace';
    const railText =
      speedKmh <= 2
        ? 'SHINKANSEN: 0 KM/H [SAFE STOP]'
        : eewSent
          ? `SHINKANSEN: ${speedKmh} KM/H [E-BRAKE]`
          : `SHINKANSEN: ${speedKmh} KM/H [CRUISE]`;
    ctx.fillText(railText, 22, h - 19);

    ctx.fillStyle = bannerColor;
    ctx.fillText(
      phase === 'drone_inspect'
        ? 'DRONE: LIDAR OK'
        : phase === 'swave_dampen'
          ? 'LIDAR: LRB SCAN'
          : phase === 'eew_brake'
            ? 'GANTRY: E-BRAKE'
            : 'BEACON: NOMINAL',
      334,
      h - 19,
    );

    tex.needsUpdate = true;
  }

  public update(
    elapsedSec: number,
    snapshot: Readonly<SeismicDirectorSnapshot>,
    towerMeta: TowerDynamicMeta,
  ): void {
    if (this.isDisposed) return;

    const { train, drone, station, dampers, phase } = snapshot;
    const pulseFast = 0.5 + 0.5 * Math.sin(elapsedSec * 9.5);

    // 1. Automated JMA Borehole Seismometer Observatory Tower & Phased-Array EEW Broadcast Beacon
    this.eewDishGroup.rotation.y = station.dishAzimuthRad;
    this.eewDishTiltGroup.rotation.x = station.dishElevationRad;

    // Physical 3-axis triaxial borehole telemetry bar meters beside the monolith screen
    this.triaxialBarZ.scale.y = Math.max(0.12, Math.min(1.0, station.boreholeTelemetryLevelZ));
    this.triaxialBarN.scale.y = Math.max(0.12, Math.min(1.0, station.boreholeTelemetryLevelN));
    this.triaxialBarE.scale.y = Math.max(0.12, Math.min(1.0, station.boreholeTelemetryLevelE));

    const beaconScale = 1.0 + 0.14 * Math.sin(elapsedSec * 5.2);
    this.seismicLockHaloMesh.scale.set(beaconScale, beaconScale, 1);

    if (station.seismicLockState === 'eew_broadcast') {
      // Vivid glowing RED seismic-lock beacon + crisp saturated CYAN P-Wave EEW rings toward Shinkansen viaduct!
      this.seismicLockBeaconMat.color.copy(this.colorCrimson);
      this.seismicLockBeaconMat.emissive.copy(this.colorCrimson);
      this.seismicLockBeaconMat.emissiveIntensity = 1.45 + pulseFast * 0.65;
      this.seismicLockHaloMat.color.copy(this.colorCrimson);
      this.seismicLockHaloMat.opacity = 0.68 + pulseFast * 0.24;

      this.boreholeRingMat.color.copy(this.colorSkyCyan);
      this.boreholeRingMat.emissive.copy(this.colorCyan);
      this.boreholeRingMat.emissiveIntensity = 1.15 + pulseFast * 0.5;

      this.phasedArrayPanelMat.emissive.copy(this.colorSkyCyan);
      this.phasedArrayPanelMat.emissiveIntensity = 0.7 + pulseFast * 0.75;
      this.fiberBarMat.color.copy(this.colorAmber);
      this.fiberBarMat.emissive.copy(this.colorAmber);
      this.fiberBarMat.emissiveIntensity = 1.05 + pulseFast * 0.55;
      this.monolithAccentMat.color.copy(this.colorAmber);
      this.monolithAccentMat.emissive.copy(this.colorAmber);
      this.monolithAccentMat.emissiveIntensity = 1.15;

      // Crisp cyan P-Wave Early-Warning rings flying directly from JMA dish to Shinkansen Signal Gantry RX dish!
      this.eewBeamMesh.visible = true;
      this.eewBeamMat.color.copy(this.colorCyan);
      this.eewBeamMat.opacity = 0.14 + pulseFast * 0.06;
      for (let i = 0; i < this.eewPulseRings.length; i++) {
        const u = (elapsedSec * 0.95 + i * 0.25) % 1.0;
        const ring = this.eewPulseRings[i];
        const ringMat = this.eewPulseMats[i];
        ring.visible = true;
        ring.position.z = 0.68 + u * 10.6;
        ring.scale.setScalar(0.5 + u * 1.45);
        ringMat.color.copy(i % 2 === 0 ? this.colorCyan : this.colorSkyCyan);
        ringMat.opacity = Math.max(0.18, (1 - u * 0.62) * 0.94);
      }
    } else if (station.seismicLockState === 'seismic_lock') {
      // S-Wave active seismic lock: glowing crimson beacon & pulsing amber borehole ring
      this.seismicLockBeaconMat.color.copy(this.colorCrimson);
      this.seismicLockBeaconMat.emissive.copy(this.colorCrimson);
      this.seismicLockBeaconMat.emissiveIntensity = 1.35 + pulseFast * 0.5;
      this.seismicLockHaloMat.color.copy(this.colorCrimson);
      this.seismicLockHaloMat.opacity = 0.58 + pulseFast * 0.22;

      this.boreholeRingMat.color.copy(this.colorCrimson);
      this.boreholeRingMat.emissive.copy(this.colorCrimson);
      this.boreholeRingMat.emissiveIntensity = 1.25;

      this.phasedArrayPanelMat.emissive.copy(this.colorAmber);
      this.phasedArrayPanelMat.emissiveIntensity = 0.65;
      this.fiberBarMat.color.copy(this.colorCrimson);
      this.fiberBarMat.emissive.copy(this.colorCrimson);
      this.fiberBarMat.emissiveIntensity = 1.05;
      this.monolithAccentMat.color.copy(this.colorCrimson);
      this.monolithAccentMat.emissive.copy(this.colorCrimson);
      this.monolithAccentMat.emissiveIntensity = 1.1;

      this.eewBeamMesh.visible = false;
      for (let i = 0; i < this.eewPulseRings.length; i++) this.eewPulseRings[i].visible = false;
    } else if (station.seismicLockState === 'all_clear') {
      // Steady bright emerald green seismic-lock cleared beacon
      this.seismicLockBeaconMat.color.copy(this.colorEmerald);
      this.seismicLockBeaconMat.emissive.copy(this.colorEmerald);
      this.seismicLockBeaconMat.emissiveIntensity = 1.25;
      this.seismicLockHaloMat.color.copy(this.colorEmerald);
      this.seismicLockHaloMat.opacity = 0.55;

      this.boreholeRingMat.color.copy(this.colorEmerald);
      this.boreholeRingMat.emissive.copy(this.colorEmeraldEmissive);
      this.boreholeRingMat.emissiveIntensity = 0.95;

      this.phasedArrayPanelMat.emissive.copy(this.colorEmerald);
      this.phasedArrayPanelMat.emissiveIntensity = 0.45;
      this.fiberBarMat.color.copy(this.colorEmerald);
      this.fiberBarMat.emissive.copy(this.colorEmerald);
      this.fiberBarMat.emissiveIntensity = 0.9;
      this.monolithAccentMat.color.copy(this.colorEmerald);
      this.monolithAccentMat.emissive.copy(this.colorEmeraldEmissive);
      this.monolithAccentMat.emissiveIntensity = 0.95;

      this.eewBeamMesh.visible = false;
      for (let i = 0; i < this.eewPulseRings.length; i++) this.eewPulseRings[i].visible = false;
    } else {
      // Nominal standby: bright green seismic-lock beacon + subtle cyan borehole telemetry glow
      this.seismicLockBeaconMat.color.copy(this.colorEmerald);
      this.seismicLockBeaconMat.emissive.copy(this.colorEmeraldEmissive);
      this.seismicLockBeaconMat.emissiveIntensity = 1.05;
      this.seismicLockHaloMat.color.copy(this.colorEmerald);
      this.seismicLockHaloMat.opacity = 0.36;

      this.boreholeRingMat.color.copy(this.colorSkyCyan);
      this.boreholeRingMat.emissive.copy(this.colorCyan);
      this.boreholeRingMat.emissiveIntensity = 0.68;

      this.phasedArrayPanelMat.emissive.copy(this.colorCyan);
      this.phasedArrayPanelMat.emissiveIntensity = 0.32;
      this.fiberBarMat.color.copy(this.colorSkyCyan);
      this.fiberBarMat.emissive.copy(this.colorCyan);
      this.fiberBarMat.emissiveIntensity = 0.68;
      this.monolithAccentMat.color.copy(this.colorSkyCyan);
      this.monolithAccentMat.emissive.copy(this.colorCyan);
      this.monolithAccentMat.emissiveIntensity = 0.72;

      this.eewBeamMesh.visible = false;
      for (let i = 0; i < this.eewPulseRings.length; i++) this.eewPulseRings[i].visible = false;
    }

    // Throttle CanvasTexture seismogram monolith redraws (~6.5 Hz or on phase change) for 0 lag
    if (
      phase !== this.lastConsolePhase ||
      elapsedSec - this.lastConsoleDrawSec >= 0.15
    ) {
      this.lastConsolePhase = phase;
      this.lastConsoleDrawSec = elapsedSec;
      this.redrawSeismogramConsole(
        elapsedSec,
        phase,
        train.shinkansenSpeedKmh,
        train.eewBeaconsActive,
      );
    }

    // 2. Elevated Shinkansen Bullet Train, Automated Emergency-Brake Signal Gantry & Flashing Braking Arcs
    this.shinkansenGroup.position.x = train.shinkansenX;
    this.shuttleGroup.position.x = train.shuttleX;

    const brakeGlow = train.brakeIntensity;
    this.brakeGlowMat.emissiveIntensity = brakeGlow * 1.9;
    this.brakeGlowMat.color.copy(
      brakeGlow > 0.15
        ? this.tmpColorA.copy(this.colorSlateDim).lerp(this.colorCrimson, brakeGlow)
        : this.colorSlateDim,
    );
    this.brakeHaloMat.opacity = brakeGlow * (0.48 + 0.18 * pulseFast);
    this.shinkansenBrakeHalo.visible = brakeGlow > 0.05;
    this.shuttleBrakeHalo.visible = brakeGlow > 0.05;

    // Automated Shinkansen Emergency-Brake Signal Gantry Aspect Heads & LED Matrix
    if (train.signalGantryAlertActive) {
      const flashAmber = Math.sin(elapsedSec * 10.5) > 0;
      this.viaductBeaconMat.color.copy(flashAmber ? this.colorAmber : this.colorCrimson);
      this.viaductBeaconMat.emissive.copy(this.viaductBeaconMat.color);
      this.viaductBeaconMat.emissiveIntensity = 1.5;

      this.gantryMatrixMat.color.copy(flashAmber ? this.colorAmber : this.colorCrimson);
      this.gantryMatrixMat.emissive.copy(this.gantryMatrixMat.color);
      this.gantryMatrixMat.emissiveIntensity = 1.45 + pulseFast * 0.45;

      this.gantryGreenLensMat.color.copy(this.colorDarkOff);
      this.gantryGreenLensMat.emissiveIntensity = 0.02;

      const amberOn = phase === 'eew_brake' && flashAmber;
      this.gantryAmberLensMat.color.copy(amberOn ? this.colorAmber : this.colorDarkOff);
      this.gantryAmberLensMat.emissiveIntensity = amberOn ? 1.7 : 0.1;

      const redOn = phase === 'swave_dampen' || !flashAmber;
      this.gantryRedLensMat.color.copy(redOn ? this.colorCrimson : this.colorDarkOff);
      this.gantryRedLensMat.emissiveIntensity = redOn ? 1.85 : 0.18;
    } else if (phase === 'drone_inspect') {
      this.viaductBeaconMat.color.copy(this.colorEmerald);
      this.viaductBeaconMat.emissive.copy(this.colorEmerald);
      this.viaductBeaconMat.emissiveIntensity = 0.95;

      this.gantryMatrixMat.color.copy(this.colorEmerald);
      this.gantryMatrixMat.emissive.copy(this.colorEmerald);
      this.gantryMatrixMat.emissiveIntensity = 1.05;

      this.gantryGreenLensMat.color.copy(this.colorEmerald);
      this.gantryGreenLensMat.emissiveIntensity = 1.45;
      this.gantryAmberLensMat.color.copy(this.colorDarkOff);
      this.gantryAmberLensMat.emissiveIntensity = 0.02;
      this.gantryRedLensMat.color.copy(this.colorDarkOff);
      this.gantryRedLensMat.emissiveIntensity = 0.02;
    } else {
      this.viaductBeaconMat.color.copy(this.colorSlateDim);
      this.viaductBeaconMat.emissive.copy(this.colorCyan);
      this.viaductBeaconMat.emissiveIntensity = 0.18;

      this.gantryMatrixMat.color.copy(this.colorEmerald);
      this.gantryMatrixMat.emissive.copy(this.colorEmeraldEmissive);
      this.gantryMatrixMat.emissiveIntensity = 0.68;

      this.gantryGreenLensMat.color.copy(this.colorEmerald);
      this.gantryGreenLensMat.emissiveIntensity = 1.15;
      this.gantryAmberLensMat.color.copy(this.colorDarkOff);
      this.gantryAmberLensMat.emissiveIntensity = 0.02;
      this.gantryRedLensMat.color.copy(this.colorDarkOff);
      this.gantryRedLensMat.emissiveIntensity = 0.02;
    }

    // Dynamic Flashing Amber/Crimson Track-Side Braking Arcs right ahead of decelerating Shinkansen nose
    const arcsIntensity = train.brakingArcsIntensity;
    if (arcsIntensity > 0.05) {
      const noseAnchorX = Math.max(-6.2, Math.min(10.6, train.shinkansenX + 5.25));
      this.brakeArcGroup.visible = true;
      this.brakeArcGroup.position.x = noseAnchorX;

      for (let i = 0; i < this.brakeArcMeshes.length; i++) {
        const arch = this.brakeArcMeshes[i];
        const worldArchX = noseAnchorX + this.brakeArcOffsets[i];
        arch.visible = worldArchX <= 14.3;
        if (!arch.visible) continue;

        // Cascade strobe wave running forward from train nose toward the Signal Gantry
        const wave = 0.5 + 0.5 * Math.sin(elapsedSec * 12.0 - i * 1.15);
        const isAmber = (i + Math.floor(elapsedSec * 4.5)) % 2 === 0;
        const mat = this.brakeArcMats[i];
        mat.color.copy(isAmber ? this.colorAmber : this.colorCrimson);
        mat.emissive.copy(mat.color);
        mat.emissiveIntensity = arcsIntensity * (1.1 + wave * 1.15);
        mat.opacity = arcsIntensity * (0.58 + wave * 0.36);
        const archScale = 0.94 + wave * 0.1;
        arch.scale.set(1, archScale, archScale);
      }

      this.brakeRailStripMat.color.copy(pulseFast > 0.5 ? this.colorAmber : this.colorCrimson);
      this.brakeRailStripMat.emissive.copy(this.brakeRailStripMat.color);
      this.brakeRailStripMat.emissiveIntensity = arcsIntensity * (1.35 + pulseFast * 0.65);
      this.brakeCarpetMat.color.copy(pulseFast > 0.5 ? this.colorAmber : this.colorCrimson);
      this.brakeCarpetMat.opacity = arcsIntensity * (0.34 + pulseFast * 0.16);
    } else {
      this.brakeArcGroup.visible = false;
    }

    // 3. Skyscraper LRB Gold Damper Glow & Rooftop TMD Kinetic Counter-Mass
    const goldBlend = dampers.lrbGoldGlow;
    this.tmpColorA.copy(this.colorEmerald).lerp(this.colorGold, goldBlend);
    this.tmpColorB.copy(this.colorEmeraldEmissive).lerp(this.colorGoldEmissive, goldBlend);
    this.leadCollarMat.color.copy(this.tmpColorA);
    this.leadCollarMat.emissive.copy(this.tmpColorB);
    this.leadCollarMat.emissiveIntensity =
      0.55 + goldBlend * 1.35 + dampers.allClearEmeraldGlow * 0.55;

    this.lrbMoatHaloMesh.position.set(
      towerMeta.stationBaseX,
      towerMeta.plazaY + 0.95,
      towerMeta.towerLrbZ,
    );
    this.lrbMoatHaloMat.color.copy(
      dampers.allClearEmeraldGlow > 0.4 ? this.colorEmerald : this.colorGold,
    );
    this.lrbMoatHaloMat.emissive.copy(this.lrbMoatHaloMat.color);
    this.lrbMoatHaloMat.emissiveIntensity =
      0.22 + goldBlend * 1.45 + dampers.allClearEmeraldGlow * 0.85;
    this.lrbMoatHaloMat.opacity = Math.min(
      0.92,
      0.18 + goldBlend * 0.72 + dampers.allClearEmeraldGlow * 0.42,
    );

    const totalTowerH = towerMeta.activeStories * towerMeta.storyStepH;
    this.lrbTmdGroup.position.set(
      towerMeta.stationBaseX + towerMeta.lrbBearingDisp + towerMeta.lrbSuperDisp,
      towerMeta.plazaY + 1.62 + totalTowerH + 1.28,
      towerMeta.towerLrbZ + towerMeta.lrbBearingDisp * 0.2,
    );
    this.lrbTmdMassMesh.position.x = dampers.tmdStrokeX;
    this.lrbTmdMat.color.copy(
      dampers.allClearEmeraldGlow > 0.4 ? this.colorEmerald : this.colorGold,
    );
    this.lrbTmdMat.emissive.copy(this.lrbTmdMat.color);
    this.lrbTmdMat.emissiveIntensity = 0.3 + goldBlend * 1.4 + dampers.allClearEmeraldGlow * 0.6;

    this.fixedAlertHaloMesh.position.set(
      towerMeta.stationBaseX + towerMeta.fixedRoofDisp,
      towerMeta.plazaY + 1.15 + totalTowerH,
      towerMeta.towerFixedZ + towerMeta.fixedRoofDisp * 0.14,
    );
    this.fixedAlertHaloMat.color.copy(
      dampers.allClearEmeraldGlow > 0.4 ? this.colorEmerald : this.colorCrimson,
    );
    this.fixedAlertHaloMat.emissive.copy(this.fixedAlertHaloMat.color);
    this.fixedAlertHaloMat.emissiveIntensity =
      0.2 + dampers.fixedAlertPulse * 1.4 + dampers.allClearEmeraldGlow * 0.9;
    this.fixedAlertHaloMat.opacity = Math.min(
      0.9,
      0.12 + dampers.fixedAlertPulse * 0.76 + dampers.allClearEmeraldGlow * 0.52,
    );

    // 4. Autonomous Structural-Inspection Quadcopter Drone & Sweeping LiDAR Scan Cone (S-Wave + Post-Quake!)
    this.droneGroup.position.set(drone.x, drone.y, drone.z);
    this.droneGroup.rotation.set(drone.pitch, drone.yaw, drone.roll);

    for (let i = 0; i < this.droneRotors.length; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      this.droneRotors[i].rotation.y = elapsedSec * drone.rotorSpinRate * dir;
    }

    this.droneBeaconMat.color.set(drone.beaconColorHex);
    this.droneBeaconMat.emissive.set(drone.beaconColorHex);
    this.droneBeaconMat.emissiveIntensity = 1.05 + 0.35 * Math.sin(elapsedSec * 7.0);

    const showLidar = drone.scanBeamActive && drone.scanBeamOpacity > 0.03;
    this.droneScanCone.visible = showLidar;
    if (showLidar) {
      this.droneScanMat.color.set(drone.scanBeamColorHex);
      this.droneScanMat.opacity = drone.scanBeamOpacity * 0.4;

      // Glide horizontal LiDAR scan ring down the volumetric cone length
      const sweepU = drone.lidarSweepPhase;
      this.droneScanSweepRing.position.y = -0.35 - sweepU * 4.45;
      const ringRadius = 0.16 + sweepU * 1.24;
      this.droneScanSweepRing.scale.set(ringRadius, ringRadius, 1);
      this.droneScanSweepMat.color.set(drone.scanBeamColorHex);
      this.droneScanSweepMat.opacity = drone.scanBeamOpacity * (0.85 - sweepU * 0.25);
    }

    this.droneRingMat.color.set(drone.beaconColorHex);
    this.droneRingMat.opacity = phase === 'transit' ? 0.28 : 0.62;
    const ringPulse = 1.0 + 0.12 * Math.sin(elapsedSec * 4.5);
    this.droneRingMesh.scale.set(ringPulse, ringPulse, 1);
  }

  public dispose(): void {
    this.isDisposed = true;
  }
}
