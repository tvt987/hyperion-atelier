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

function markIgnoreSightline(root: THREE.Object3D): void {
  root.traverse((obj) => {
    obj.userData.ignoreSightline = true;
  });
}

export class LivingSeismicActors {
  public readonly rootGroup = new THREE.Group();

  private readonly leadCollarMat: THREE.MeshStandardMaterial;
  private readonly isSwiftShader: boolean;

  // Chief Seismologist articulated rig
  private readonly operatorRoot = new THREE.Group();
  private readonly operatorTorsoPivot = new THREE.Group();
  private readonly operatorHeadGroup = new THREE.Group();
  private readonly leftEyelidMesh: THREE.Mesh;
  private readonly rightEyelidMesh: THREE.Mesh;
  private readonly leftBrowMesh: THREE.Mesh;
  private readonly rightBrowMesh: THREE.Mesh;
  private readonly rightShoulderPivot = new THREE.Group();
  private readonly rightElbowPivot = new THREE.Group();
  private readonly leftShoulderPivot = new THREE.Group();
  private readonly leftElbowPivot = new THREE.Group();

  // Illuminated procedural CanvasTexture P/S-wave seismogram console
  private readonly consoleCtx: CanvasRenderingContext2D | null;
  private readonly consoleTexture: THREE.CanvasTexture | null;
  private readonly eewButtonMat: THREE.MeshStandardMaterial;
  private readonly eewDishGroup = new THREE.Group();
  private readonly eewMastBeaconMat: THREE.MeshStandardMaterial;
  private readonly eewPulseRings: THREE.Mesh[] = [];
  private readonly eewPulseMat: THREE.MeshBasicMaterial;
  private lastConsoleDrawSec = -10;
  private lastConsolePhase = '';

  // Elevated Shinkansen Bullet Train & Commuter Shuttle
  private readonly shinkansenGroup = new THREE.Group();
  private readonly shuttleGroup = new THREE.Group();
  private readonly brakeGlowMat: THREE.MeshStandardMaterial;
  private readonly brakeHaloMat: THREE.MeshBasicMaterial;
  private readonly shinkansenBrakeHalo: THREE.Mesh;
  private readonly shuttleBrakeHalo: THREE.Mesh;
  private readonly viaductBeaconMat: THREE.MeshStandardMaterial;

  // Skyscraper Base-Isolation Gold Dampers & Rooftop TMD Actuators
  private readonly lrbMoatHaloMesh: THREE.Mesh;
  private readonly lrbMoatHaloMat: THREE.MeshStandardMaterial;
  private readonly lrbTmdGroup = new THREE.Group();
  private readonly lrbTmdMassMesh: THREE.Mesh;
  private readonly lrbTmdMat: THREE.MeshStandardMaterial;
  private readonly fixedAlertHaloMesh: THREE.Mesh;
  private readonly fixedAlertHaloMat: THREE.MeshStandardMaterial;

  // Post-Quake Structural Inspection Recon Drone
  private readonly droneGroup = new THREE.Group();
  private readonly droneRotors: THREE.Mesh[] = [];
  private readonly droneBeaconMat: THREE.MeshStandardMaterial;
  private readonly droneScanCone: THREE.Mesh;
  private readonly droneScanMat: THREE.MeshBasicMaterial;
  private readonly droneRingMesh: THREE.Mesh;
  private readonly droneRingMat: THREE.MeshBasicMaterial;

  // Pre-allocated scratch colors (zero per-frame allocations!)
  private readonly colorEmerald = new THREE.Color('#10b981');
  private readonly colorEmeraldEmissive = new THREE.Color('#059669');
  private readonly colorGold = new THREE.Color('#fbbf24');
  private readonly colorGoldEmissive = new THREE.Color('#f59e0b');
  private readonly colorCyan = new THREE.Color('#06b6d4');
  private readonly colorAmber = new THREE.Color('#f59e0b');
  private readonly colorCrimson = new THREE.Color('#f43f5e');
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

    // Shared sculptural materials (scene Hemisphere/Directional + emissive PBR only)
    const darkSlateMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#182232', roughness: 0.58, metalness: 0.35 }),
    );
    const consoleChassisMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.52 }),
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

    this.eewButtonMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#0284c7',
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.2,
      }),
    );
    this.eewMastBeaconMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 0.75,
        roughness: 0.22,
        metalness: 0.3,
      }),
    );
    this.eewPulseMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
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

    // 1. Procedural CanvasTexture for live 3-axis P/S-wave seismogram command console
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

    // Build JMA/USGS Waterfront Seismic Observatory Deck & Console
    const obsDeck = this.buildObservatoryDeck(
      registry,
      mats,
      darkSlateMat,
      consoleChassisMat,
      glassRailMat,
    );
    this.rootGroup.add(obsDeck);

    // Build Sculpted 3D Chief Seismologist & EEW Operator standing cleanly on deck
    const faceRig = this.buildChiefSeismologist(registry, mats.titaniumMat);
    this.leftEyelidMesh = faceRig.leftEyelid;
    this.rightEyelidMesh = faceRig.rightEyelid;
    this.leftBrowMesh = faceRig.leftBrow;
    this.rightBrowMesh = faceRig.rightBrow;
    obsDeck.add(this.operatorRoot);

    // Build Elevated Shinkansen Bullet Train Viaduct, 3-Car Shinkansen & Commuter Shuttle
    const trainRefs = this.buildViaductAndTrains(registry, mats, darkSlateMat);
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

    // Build Post-Quake Structural Inspection Recon Drone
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
        color: '#10b981',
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
    glassRailMat: THREE.Material,
  ): THREE.Group {
    const deck = new THREE.Group();
    deck.position.set(OBS_DECK_X, OBS_DECK_Y, OBS_DECK_Z);

    // Main architectural cantilevered pier deck slab
    const mainSlab = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(5.8, 0.34, 5.0)),
      mats.travertineMat,
    );
    mainSlab.position.set(0, -0.05, 0);
    mainSlab.receiveShadow = true;
    mainSlab.castShadow = !this.isSwiftShader;
    deck.add(mainSlab);

    // Titanium fascia rim trim
    const rimTrim = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(5.96, 0.12, 5.16)),
      mats.titaniumMat,
    );
    rimTrim.position.set(0, 0.12, 0);
    deck.add(rimTrim);

    // Anti-slip dark observatory floor pad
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

    // 4 concrete marine pilings + 2 walkway shore abutment piers planted firmly into seabed/seawall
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

    // Perimeter low safety parapet along bay edges (keeps Chief Seismologist 100% open)
    const railPostGeo = registry.track(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 8));
    for (const px of [-2.65, -0.9, 0.9, 2.65]) {
      const postN = new THREE.Mesh(railPostGeo, mats.titaniumMat);
      postN.position.set(px, 0.56, -2.35);
      deck.add(postN);
    }
    for (const pz of [-2.35, -0.8, 0.8, 2.35]) {
      const postE = new THREE.Mesh(railPostGeo, mats.titaniumMat);
      postE.position.set(2.75, 0.56, pz);
      deck.add(postE);
    }
    const topBarN = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(5.5, 0.05, 0.05)),
      mats.titaniumMat,
    );
    topBarN.position.set(0, 0.98, -2.35);
    deck.add(topBarN);
    const topBarE = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.05, 0.05, 4.75)),
      mats.titaniumMat,
    );
    topBarE.position.set(2.75, 0.98, 0);
    deck.add(topBarE);
    const glassPanelN = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(5.35, 0.68, 0.03)),
      glassRailMat,
    );
    glassPanelN.position.set(0, 0.56, -2.35);
    deck.add(glassPanelN);
    const glassPanelE = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.03, 0.68, 4.6)),
      glassRailMat,
    );
    glassPanelE.position.set(2.75, 0.56, 0);
    deck.add(glassPanelE);

    // Drone Helipad marking on bright clear NE deck corner (local x=+1.85, z=-1.35 -> world 21.45, 14.85)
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

    // Illuminated Curved 3-Screen JMA/USGS Seismic Command Console (placed deck-left/front-left so
    // Chief Seismologist standing at deck-right is 100% unobstructed and both read heroically!)
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(-0.78, 0.17, 0.88);
    consoleGroup.rotation.y = 0.52;

    const pedestal = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.15, 0.92, 0.72)),
      consoleChassisMat,
    );
    pedestal.position.set(0, 0.46, 0);
    pedestal.castShadow = !this.isSwiftShader;
    consoleGroup.add(pedestal);

    const deskTop = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.38, 0.1, 0.94)),
      mats.titaniumMat,
    );
    deskTop.position.set(0, 0.96, 0.06);
    consoleGroup.add(deskTop);

    // Glowing console strip trim
    const deskAccent = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.26, 0.05, 0.06)),
      registry.track(
        new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.75,
          roughness: 0.25,
        }),
      ),
    );
    deskAccent.position.set(0, 0.96, 0.52);
    consoleGroup.add(deskAccent);

    // Oversized physical EEW Emergency Broadcast Button on right edge of console deck
    const btnHousing = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.17, 0.2, 0.08, 16)),
      darkSlateMat,
    );
    btnHousing.position.set(0.76, 1.05, 0.22);
    consoleGroup.add(btnHousing);

    const eewButton = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.13, 0.14, 0.09, 16)),
      this.eewButtonMat,
    );
    eewButton.position.set(0.76, 1.11, 0.22);
    consoleGroup.add(eewButton);

    // Main Wide Illuminated Real-Time P/S-Wave Seismogram Display Screen (facing SE viewer!)
    const monitorFrame = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(2.18, 1.12, 0.1)),
      consoleChassisMat,
    );
    monitorFrame.position.set(-0.08, 1.62, -0.18);
    monitorFrame.rotation.x = -0.14;
    consoleGroup.add(monitorFrame);

    const screenMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: this.consoleTexture,
        emissive: '#ffffff',
        emissiveMap: this.consoleTexture,
        emissiveIntensity: 0.95,
        roughness: 0.22,
        metalness: 0.08,
      }),
    );
    const screenPlane = new THREE.Mesh(
      registry.track(new THREE.PlaneGeometry(2.04, 0.98)),
      screenMat,
    );
    screenPlane.position.set(-0.08, 1.62, -0.122);
    screenPlane.rotation.x = -0.14;
    consoleGroup.add(screenPlane);

    // Back-side display glow housing so console looks finished from 360-degree orbit
    const monitorStand = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.08, 0.12, 0.58, 10)),
      mats.titaniumMat,
    );
    monitorStand.position.set(-0.08, 1.18, -0.2);
    consoleGroup.add(monitorStand);
    deck.add(consoleGroup);

    // EEW Microwave Telemetry Broadcast Mast & Parabolic Dish on SW deck corner
    const mastPole = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.075, 0.12, 3.65, 10)),
      mats.titaniumMat,
    );
    mastPole.position.set(-2.35, 1.98, 1.75);
    deck.add(mastPole);

    const mastBeacon = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.2, 14, 10)),
      this.eewMastBeaconMat,
    );
    mastBeacon.position.set(-2.35, 3.88, 1.75);
    deck.add(mastBeacon);

    this.eewDishGroup.position.set(-2.35, 3.2, 1.75);
    this.eewDishGroup.rotation.y = -Math.PI * 0.62;
    const dishBowl = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.55, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.36)),
      mats.travertineMat,
    );
    dishBowl.rotation.x = Math.PI * 0.5;
    this.eewDishGroup.add(dishBowl);
    const dishFeed = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.03, 0.04, 0.52, 8)),
      mats.bronzeMat,
    );
    dishFeed.rotation.x = Math.PI * 0.5;
    dishFeed.position.z = 0.25;
    this.eewDishGroup.add(dishFeed);

    // Concentric EEW Radio Broadcast Pulse Rings radiating from parabolic dish in Phase 2
    const pulseGeo = registry.track(new THREE.TorusGeometry(0.62, 0.045, 8, 28));
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(pulseGeo, this.eewPulseMat);
      ring.position.z = 0.55 + i * 0.7;
      this.eewDishGroup.add(ring);
      this.eewPulseRings.push(ring);
    }
    deck.add(this.eewDishGroup);

    return deck;
  }

  private buildChiefSeismologist(
    registry: DisposableRegistry,
    titaniumMat: THREE.Material,
  ): {
    readonly leftEyelid: THREE.Mesh;
    readonly rightEyelid: THREE.Mesh;
    readonly leftBrow: THREE.Mesh;
    readonly rightBrow: THREE.Mesh;
  } {
    // Positioned in clear front-right spotlight on the Observatory Deck, 3/4 facing SE camera
    this.operatorRoot.position.set(1.05, 0.17, 0.42);
    this.operatorRoot.rotation.y = 0.22;
    this.operatorRoot.scale.setScalar(1.48);

    const skinMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#f2c7a4',
        emissive: '#3d2212',
        emissiveIntensity: 0.14,
        roughness: 0.52,
        metalness: 0.02,
      }),
    );
    const blushMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#e59a8d',
        roughness: 0.65,
        metalness: 0.0,
        transparent: true,
        opacity: 0.45,
      }),
    );
    const hairMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#241c1a', roughness: 0.62, metalness: 0.06 }),
    );
    const scleraMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#f1f5f9',
        emissiveIntensity: 0.22,
        roughness: 0.18,
      }),
    );
    const irisMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.22, metalness: 0.1 }),
    );
    const pupilMat = registry.track(new THREE.MeshBasicMaterial({ color: '#090d16' }));
    const catchlightMat = registry.track(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    const mouthMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#c86460', roughness: 0.44 }),
    );
    const lensMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: '#7dd3fc',
        emissiveIntensity: 0.14,
        roughness: 0.08,
        metalness: 0.2,
        transparent: true,
        opacity: 0.36,
      }),
    );
    const ivoryShirtMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.62, metalness: 0.02 }),
    );
    const navyVestMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#0f2942', roughness: 0.56, metalness: 0.08 }),
    );
    const amberStripeMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.34,
        roughness: 0.32,
        metalness: 0.28,
      }),
    );
    const trouserMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72, metalness: 0.04 }),
    );
    const bootMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45, metalness: 0.15 }),
    );
    const lanyardMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#14b8a6',
        emissive: '#0d9488',
        emissiveIntensity: 0.25,
        roughness: 0.35,
      }),
    );

    // Legs & boots firmly planted at local y = 0
    const legGeo = registry.track(new THREE.CylinderGeometry(0.082, 0.072, 0.78, 12));
    const bootGeo = registry.track(new THREE.BoxGeometry(0.13, 0.11, 0.23));
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, trouserMat);
      leg.position.set(side * 0.115, 0.45, 0);
      leg.castShadow = !this.isSwiftShader;
      this.operatorRoot.add(leg);

      const boot = new THREE.Mesh(bootGeo, bootMat);
      boot.position.set(side * 0.115, 0.055, 0.04);
      this.operatorRoot.add(boot);
    }

    // Pelvis / hip joint
    const pelvis = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.36, 0.16, 0.22)),
      trouserMat,
    );
    pelvis.position.set(0, 0.85, 0);
    this.operatorRoot.add(pelvis);

    // Articulated upper torso pivot
    this.operatorTorsoPivot.position.set(0, 0.92, 0);
    this.operatorRoot.add(this.operatorTorsoPivot);

    // Crisp ivory collared shirt torso core
    const shirtCore = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.18, 0.155, 0.56, 14)),
      ivoryShirtMat,
    );
    shirtCore.position.set(0, 0.29, 0);
    shirtCore.scale.set(1.18, 1.0, 0.78);
    shirtCore.castShadow = !this.isSwiftShader;
    this.operatorTorsoPivot.add(shirtCore);

    // Crisp upturned shirt collar
    const collar = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.095, 0.025, 8, 16)),
      ivoryShirtMat,
    );
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, 0.57, 0.01);
    this.operatorTorsoPivot.add(collar);

    // Tailored Navy-Slate JMA/USGS Seismic Operations Vest (open V-front panels showing ivory shirt!)
    const vestBack = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.41, 0.5, 0.14)),
      navyVestMat,
    );
    vestBack.position.set(0, 0.28, -0.075);
    this.operatorTorsoPivot.add(vestBack);

    for (const side of [-1, 1]) {
      const vestFrontPanel = new THREE.Mesh(
        registry.track(new THREE.BoxGeometry(0.155, 0.48, 0.16)),
        navyVestMat,
      );
      vestFrontPanel.position.set(side * 0.132, 0.27, 0.055);
      this.operatorTorsoPivot.add(vestFrontPanel);

      // High-visibility amber shoulder stripe
      const shoulderReflector = new THREE.Mesh(
        registry.track(new THREE.BoxGeometry(0.11, 0.04, 0.28)),
        amberStripeMat,
      );
      shoulderReflector.position.set(side * 0.145, 0.535, 0);
      this.operatorTorsoPivot.add(shoulderReflector);

      // High-visibility amber waist reflector band
      const waistReflector = new THREE.Mesh(
        registry.track(new THREE.BoxGeometry(0.165, 0.055, 0.175)),
        amberStripeMat,
      );
      waistReflector.position.set(side * 0.132, 0.12, 0.055);
      this.operatorTorsoPivot.add(waistReflector);
    }

    // Back horizontal amber safety band
    const backAmberBand = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.42, 0.055, 0.03)),
      amberStripeMat,
    );
    backAmberBand.position.set(0, 0.12, -0.14);
    this.operatorTorsoPivot.add(backAmberBand);

    // Observatory ID Badge on teal lanyard
    const badgeCard = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.08, 0.11, 0.015)),
      ivoryShirtMat,
    );
    badgeCard.position.set(0.0, 0.31, 0.145);
    this.operatorTorsoPivot.add(badgeCard);
    const badgeHeader = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.082, 0.03, 0.018)),
      lanyardMat,
    );
    badgeHeader.position.set(0.0, 0.355, 0.146);
    this.operatorTorsoPivot.add(badgeHeader);

    // Shoulder EEW tactical field radio clip on left chest
    const radioBox = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.055, 0.1, 0.045)),
      bootMat,
    );
    radioBox.position.set(-0.145, 0.41, 0.145);
    this.operatorTorsoPivot.add(radioBox);
    const radioLed = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.013, 8, 6)),
      lanyardMat,
    );
    radioLed.position.set(-0.145, 0.445, 0.168);
    this.operatorTorsoPivot.add(radioLed);

    // Neck
    const neck = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.068, 0.078, 0.12, 12)),
      skinMat,
    );
    neck.position.set(0, 0.61, 0);
    this.operatorTorsoPivot.add(neck);

    // Expressive Sculpted 3D Head Group (open bright +Z face, ZERO hair over forehead/eyes!)
    this.operatorHeadGroup.position.set(0, 0.78, 0.01);
    this.operatorTorsoPivot.add(this.operatorHeadGroup);

    const headSphere = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.215, 22, 16)),
      skinMat,
    );
    headSphere.scale.set(0.95, 1.06, 0.98);
    headSphere.castShadow = !this.isSwiftShader;
    this.operatorHeadGroup.add(headSphere);

    // Sculpted ears
    const earGeo = registry.track(new THREE.SphereGeometry(0.042, 10, 8));
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.55, 1.15, 0.78);
      ear.position.set(side * 0.198, -0.01, -0.02);
      this.operatorHeadGroup.add(ear);
    }

    // STRICTLY BACK-TILTED HAIR CAP (thetaLength=0.46*PI, rotation.x=-0.62, z=-0.065 -> 100% open face!)
    const hairCap = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.232, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.46)),
      hairMat,
    );
    hairCap.position.set(0, 0.045, -0.065);
    hairCap.rotation.x = -0.62;
    this.operatorHeadGroup.add(hairCap);

    // Rear hair nape & neat low bun strictly behind the head (z <= -0.09)
    const hairBackCrown = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.205, 16, 12)),
      hairMat,
    );
    hairBackCrown.position.set(0, -0.01, -0.095);
    hairBackCrown.scale.set(0.96, 0.95, 0.72);
    this.operatorHeadGroup.add(hairBackCrown);

    const hairBun = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.095, 14, 10)),
      hairMat,
    );
    hairBun.position.set(0, -0.03, -0.245);
    this.operatorHeadGroup.add(hairBun);

    // Distinct 3D Eyes: white sclera + dark iris + jet pupil + bright white catchlight + blinking eyelid
    const scleraGeo = registry.track(new THREE.SphereGeometry(0.034, 12, 10));
    const irisGeo = registry.track(new THREE.SphereGeometry(0.022, 10, 8));
    const pupilGeo = registry.track(new THREE.SphereGeometry(0.012, 8, 8));
    const catchGeo = registry.track(new THREE.SphereGeometry(0.0068, 6, 6));
    const eyelidGeo = registry.track(new THREE.BoxGeometry(0.072, 0.045, 0.026));
    const browGeo = registry.track(new THREE.BoxGeometry(0.074, 0.014, 0.016));

    const buildEye = (side: -1 | 1) => {
      const ex = side * 0.072;
      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.0, 0.88, 0.52);
      sclera.position.set(ex, 0.024, 0.194);
      this.operatorHeadGroup.add(sclera);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.scale.set(1.0, 1.0, 0.42);
      iris.position.set(ex, 0.024, 0.208);
      this.operatorHeadGroup.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.scale.set(1.0, 1.0, 0.4);
      pupil.position.set(ex, 0.024, 0.214);
      this.operatorHeadGroup.add(pupil);

      const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
      catchlight.position.set(ex + 0.008, 0.032, 0.219);
      this.operatorHeadGroup.add(catchlight);

      const eyelid = new THREE.Mesh(eyelidGeo, skinMat);
      eyelid.position.set(ex, 0.048, 0.206);
      eyelid.scale.y = 0.05;
      this.operatorHeadGroup.add(eyelid);

      const brow = new THREE.Mesh(browGeo, hairMat);
      brow.position.set(ex, 0.078, 0.198);
      brow.rotation.z = side * -0.1;
      this.operatorHeadGroup.add(brow);

      // Subtle warm blush cheek
      const cheek = new THREE.Mesh(
        registry.track(new THREE.SphereGeometry(0.036, 8, 8)),
        blushMat,
      );
      cheek.scale.set(1.2, 0.7, 0.35);
      cheek.position.set(side * 0.105, -0.036, 0.178);
      this.operatorHeadGroup.add(cheek);

      return { eyelid, brow };
    };

    const leftEye = buildEye(-1);
    const rightEye = buildEye(1);

    // Sculpted Nose
    const nose = new THREE.Mesh(
      registry.track(new THREE.ConeGeometry(0.024, 0.068, 10)),
      skinMat,
    );
    nose.rotation.x = Math.PI * 0.38;
    nose.position.set(0, -0.016, 0.216);
    this.operatorHeadGroup.add(nose);

    // Expressive Warm Smiling Mouth
    const smile = new THREE.Mesh(
      registry.track(new THREE.TorusGeometry(0.044, 0.0105, 8, 14, Math.PI * 0.72)),
      mouthMat,
    );
    smile.position.set(0, -0.062, 0.195);
    smile.rotation.z = Math.PI * 1.14;
    this.operatorHeadGroup.add(smile);

    // Rimless Observatory Glasses (thin titanium bridge + sleek translucent lenses + temples)
    const lensGeo = registry.track(new THREE.BoxGeometry(0.088, 0.052, 0.008));
    const topRimGeo = registry.track(new THREE.BoxGeometry(0.09, 0.007, 0.012));
    const templeGeo = registry.track(new THREE.BoxGeometry(0.008, 0.008, 0.23));
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.position.set(side * 0.072, 0.024, 0.23);
      this.operatorHeadGroup.add(lens);

      const topRim = new THREE.Mesh(topRimGeo, titaniumMat);
      topRim.position.set(side * 0.072, 0.051, 0.23);
      this.operatorHeadGroup.add(topRim);

      const temple = new THREE.Mesh(templeGeo, titaniumMat);
      temple.position.set(side * 0.125, 0.036, 0.115);
      temple.rotation.y = side * -0.18;
      this.operatorHeadGroup.add(temple);
    }
    const bridge = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.054, 0.008, 0.012)),
      titaniumMat,
    );
    bridge.position.set(0, 0.036, 0.232);
    this.operatorHeadGroup.add(bridge);

    // Single-ear EEW Observatory Communications Headset on left ear (clear of face/mouth)
    const earCup = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.046, 0.046, 0.028, 12)),
      bootMat,
    );
    earCup.rotation.z = Math.PI * 0.5;
    earCup.position.set(-0.218, -0.005, -0.015);
    this.operatorHeadGroup.add(earCup);
    const micBoom = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.005, 0.005, 0.18, 6)),
      titaniumMat,
    );
    micBoom.rotation.x = Math.PI * 0.42;
    micBoom.rotation.z = -0.32;
    micBoom.position.set(-0.168, -0.055, 0.075);
    this.operatorHeadGroup.add(micBoom);

    // Articulated Arms (Right Arm reaches to console EEW button / directs drone; Left Arm cues radio)
    const upperArmGeo = registry.track(new THREE.CylinderGeometry(0.058, 0.052, 0.3, 10));
    const forearmGeo = registry.track(new THREE.CylinderGeometry(0.046, 0.038, 0.27, 10));
    const handGeo = registry.track(new THREE.SphereGeometry(0.044, 10, 8));

    const buildArm = (
      side: -1 | 1,
      shoulderPivot: THREE.Group,
      elbowPivot: THREE.Group,
    ) => {
      shoulderPivot.position.set(side * 0.255, 0.49, 0.01);
      this.operatorTorsoPivot.add(shoulderPivot);

      const upperArm = new THREE.Mesh(upperArmGeo, ivoryShirtMat);
      upperArm.position.set(0, -0.14, 0);
      shoulderPivot.add(upperArm);

      elbowPivot.position.set(0, -0.28, 0);
      shoulderPivot.add(elbowPivot);

      const forearm = new THREE.Mesh(forearmGeo, skinMat);
      forearm.position.set(0, -0.13, 0);
      elbowPivot.add(forearm);

      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.scale.set(0.85, 1.1, 0.72);
      hand.position.set(0, -0.28, 0.01);
      elbowPivot.add(hand);
    };

    // Facing +Z: character's anatomical Right arm is at local -X (right beside the console!),
    // and character's anatomical Left arm is at local +X.
    buildArm(-1, this.rightShoulderPivot, this.rightElbowPivot);
    buildArm(1, this.leftShoulderPivot, this.leftElbowPivot);

    return {
      leftEyelid: leftEye.eyelid,
      rightEyelid: rightEye.eyelid,
      leftBrow: leftEye.brow,
      rightBrow: rightEye.brow,
    };
  }

  private buildViaductAndTrains(
    registry: DisposableRegistry,
    mats: LivingSeismicActorsMaterials,
    darkSlateMat: THREE.Material,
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

    // Eastern Waterfront Open Architectural Station Canopy (X=+14.3, sleek non-blocking silhouette!)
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

    // 7 Overhead Catenary Gantry Portals + Dual EEW Warning Beacons
    const gantryPostGeo = registry.track(new THREE.CylinderGeometry(0.055, 0.068, 2.15, 8));
    const gantryCrossGeo = registry.track(new THREE.BoxGeometry(0.1, 0.1, 2.65));
    const beaconGeo = registry.track(new THREE.SphereGeometry(0.155, 10, 8));
    for (const gx of [-11.5, -7.7, -3.8, 0.0, 3.8, 7.7, 11.5]) {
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

    this.shinkansenGroup.position.set(0.8, VIADUCT_DECK_Y + 0.11, 0.53);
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

  private buildInspectionDrone(
    registry: DisposableRegistry,
    titaniumMat: THREE.Material,
    darkSlateMat: THREE.Material,
  ): {
    readonly scanCone: THREE.Mesh;
    readonly ringMesh: THREE.Mesh;
  } {
    this.droneGroup.scale.setScalar(1.48);

    const shellMat = registry.track(
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28, metalness: 0.32 }),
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

    // Central aerodynamic carbon-ceramic drone fuselage
    const hull = new THREE.Mesh(
      registry.track(new THREE.OctahedronGeometry(0.34, 1)),
      shellMat,
    );
    hull.scale.set(1.25, 0.52, 1.05);
    this.droneGroup.add(hull);

    // Glowing telemetry status canopy dome
    const topDome = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.16, 12, 8)),
      this.droneBeaconMat,
    );
    topDome.position.set(0, 0.16, 0);
    this.droneGroup.add(topDome);

    // Forward optical / LiDAR structural inspection gimbal pod
    const gimbal = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.13, 12, 10)),
      darkSlateMat,
    );
    gimbal.position.set(0, -0.15, 0.24);
    this.droneGroup.add(gimbal);

    const lens = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10)),
      this.droneBeaconMat,
    );
    lens.rotation.x = Math.PI * 0.5;
    lens.position.set(0, -0.15, 0.34);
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

    // Volumetric translucent emerald LiDAR facade scan cone projecting forward-downward
    const coneGeo = registry.track(new THREE.ConeGeometry(1.25, 4.2, 18, 1, true));
    coneGeo.translate(0, -2.1, 0);
    const scanCone = new THREE.Mesh(coneGeo, this.droneScanMat);
    scanCone.position.set(0, -0.15, 0.32);
    scanCone.rotation.x = -Math.PI * 0.38;
    this.droneGroup.add(scanCone);

    // Subtle glowing aerial telemetry locator ring beneath drone
    const ringGeo = registry.track(new THREE.TorusGeometry(0.72, 0.032, 8, 28));
    ringGeo.rotateX(Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, this.droneRingMat);
    ringMesh.position.set(0, -0.26, 0);
    this.droneGroup.add(ringMesh);

    return { scanCone, ringMesh };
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

    // Subtle technical grid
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
    ctx.font = 'bold 16px monospace';
    const headerTitle =
      phase === 'eew_brake'
        ? 'JMA / USGS EEW :: P-WAVE RAIL E-BRAKE SENT'
        : phase === 'swave_dampen'
          ? 'JMA / USGS EEW :: S-WAVE LRB DAMPERS ACTIVE'
          : phase === 'drone_inspect'
            ? 'JMA / USGS EEW :: DRONE ALL-CLEAR VERIFIED'
            : 'JMA / USGS SEISMIC OBSERVATORY :: LIVE Z/N/E';
    ctx.fillText(headerTitle, 14, 23);

    // 3-axis real-time Z / N / E seismogram waveforms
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
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let x = 58; x <= w - 18; x += 4) {
        const u = (x - 58) / (w - 76);
        const envelope =
          phase === 'eew_brake'
            ? u > 0.45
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

    // Bottom status strip: Shinkansen speed & EEW brake status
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
    ctx.fillText(railText, 24, h - 19);

    ctx.fillStyle = bannerColor;
    ctx.fillText(
      phase === 'drone_inspect'
        ? 'DRONE: LIDAR OK'
        : phase === 'swave_dampen'
          ? 'LRB: GOLD SHEAR'
          : phase === 'eew_brake'
            ? 'EEW: BROADCAST'
            : 'STATUS: NOMINAL',
      336,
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

    const { train, drone, operator, dampers, phase } = snapshot;

    // 1. Chief Seismologist natural breathing, blinking, head tracking & console arm choreography
    const breath = Math.sin(operator.breathPhase);
    this.operatorTorsoPivot.position.y = 0.92 + breath * 0.008;
    this.operatorTorsoPivot.rotation.x = operator.torsoLean;
    this.operatorHeadGroup.rotation.y = operator.headYaw;
    this.operatorHeadGroup.rotation.x = operator.headPitch;

    const lidScale = 0.05 + operator.blinkClosed * 0.92;
    this.leftEyelidMesh.scale.y = lidScale;
    this.rightEyelidMesh.scale.y = lidScale;

    const browAlertLift =
      phase === 'eew_brake' ? 0.008 : phase === 'swave_dampen' ? 0.005 : 0.0;
    this.leftBrowMesh.position.y = 0.078 + browAlertLift;
    this.rightBrowMesh.position.y = 0.078 + browAlertLift;

    // Right arm (-X side, closest to console) reaches smoothly toward the glowing EEW button / monitor
    this.rightShoulderPivot.rotation.x = -0.38 - operator.rightArmRaise * 0.95;
    this.rightShoulderPivot.rotation.z = -0.18 - operator.rightArmReach * 0.36;
    this.rightElbowPivot.rotation.x = -0.35 - operator.rightArmReach * 0.52;

    // Left arm (+X side) holds natural field-ops posture / raises toward headset in Phase 2
    this.leftShoulderPivot.rotation.x = -0.22 - operator.leftArmRaise * 0.85;
    this.leftShoulderPivot.rotation.z = 0.08 + operator.leftArmRaise * 0.12;
    this.leftElbowPivot.rotation.x = -0.32 - operator.leftArmRaise * 0.95;

    // 2. Illuminated EEW Console Button, Mast Beacon & Radio Pulse Rings
    const pulseFast = 0.5 + 0.5 * Math.sin(elapsedSec * 9.5);
    if (phase === 'eew_brake') {
      this.eewButtonMat.color.copy(this.colorAmber);
      this.eewButtonMat.emissive.copy(this.colorCrimson);
      this.eewButtonMat.emissiveIntensity = 0.9 + pulseFast * 0.9;

      this.eewMastBeaconMat.color.copy(pulseFast > 0.5 ? this.colorCyan : this.colorAmber);
      this.eewMastBeaconMat.emissive.copy(this.eewMastBeaconMat.color);
      this.eewMastBeaconMat.emissiveIntensity = 1.45;

      this.eewPulseMat.color.copy(pulseFast > 0.5 ? this.colorCyan : this.colorAmber);
      this.eewPulseMat.opacity = 0.68;
      for (let i = 0; i < this.eewPulseRings.length; i++) {
        const u = ((elapsedSec * 1.35 + i * 0.33) % 1.0);
        const ring = this.eewPulseRings[i];
        ring.visible = true;
        ring.position.z = 0.45 + u * 4.4;
        ring.scale.setScalar(0.6 + u * 2.4);
      }
    } else if (phase === 'swave_dampen') {
      this.eewButtonMat.color.copy(this.colorCrimson);
      this.eewButtonMat.emissive.copy(this.colorCrimson);
      this.eewButtonMat.emissiveIntensity = 0.75 + pulseFast * 0.5;
      this.eewMastBeaconMat.color.copy(this.colorCrimson);
      this.eewMastBeaconMat.emissive.copy(this.colorCrimson);
      this.eewMastBeaconMat.emissiveIntensity = 1.15;
      this.eewPulseMat.opacity = 0;
      for (let i = 0; i < this.eewPulseRings.length; i++) this.eewPulseRings[i].visible = false;
    } else if (phase === 'drone_inspect') {
      this.eewButtonMat.color.copy(this.colorEmerald);
      this.eewButtonMat.emissive.copy(this.colorEmeraldEmissive);
      this.eewButtonMat.emissiveIntensity = 0.95;
      this.eewMastBeaconMat.color.copy(this.colorEmerald);
      this.eewMastBeaconMat.emissive.copy(this.colorEmerald);
      this.eewMastBeaconMat.emissiveIntensity = 1.1;
      this.eewPulseMat.opacity = 0;
      for (let i = 0; i < this.eewPulseRings.length; i++) this.eewPulseRings[i].visible = false;
    } else {
      this.eewButtonMat.color.copy(this.colorCyan);
      this.eewButtonMat.emissive.copy(this.colorCyan);
      this.eewButtonMat.emissiveIntensity = 0.52;
      this.eewMastBeaconMat.color.copy(this.colorCyan);
      this.eewMastBeaconMat.emissive.copy(this.colorCyan);
      this.eewMastBeaconMat.emissiveIntensity = 0.62;
      this.eewPulseMat.opacity = 0;
      for (let i = 0; i < this.eewPulseRings.length; i++) this.eewPulseRings[i].visible = false;
    }

    // Throttle CanvasTexture seismogram console redraws (~6.5 Hz or on phase change) for 0 lag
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

    // 3. Elevated Shinkansen Bullet Train, Commuter Shuttle & Viaduct EEW Strobe Beacons
    this.shinkansenGroup.position.x = train.shinkansenX;
    this.shuttleGroup.position.x = train.shuttleX;

    const brakeGlow = train.brakeIntensity;
    this.brakeGlowMat.emissiveIntensity = brakeGlow * 1.9;
    this.brakeGlowMat.color.copy(
      brakeGlow > 0.15 ? this.tmpColorA.copy(this.colorSlateDim).lerp(this.colorCrimson, brakeGlow) : this.colorSlateDim,
    );
    this.brakeHaloMat.opacity = brakeGlow * (0.48 + 0.18 * pulseFast);
    this.shinkansenBrakeHalo.visible = brakeGlow > 0.05;
    this.shuttleBrakeHalo.visible = brakeGlow > 0.05;

    if (train.eewBeaconsActive) {
      const flashAmber = Math.sin(elapsedSec * 10.0) > 0;
      this.viaductBeaconMat.color.copy(flashAmber ? this.colorAmber : this.colorCyan);
      this.viaductBeaconMat.emissive.copy(this.viaductBeaconMat.color);
      this.viaductBeaconMat.emissiveIntensity = 1.45;
    } else if (phase === 'drone_inspect') {
      this.viaductBeaconMat.color.copy(this.colorEmerald);
      this.viaductBeaconMat.emissive.copy(this.colorEmerald);
      this.viaductBeaconMat.emissiveIntensity = 0.95;
    } else {
      this.viaductBeaconMat.color.copy(this.colorSlateDim);
      this.viaductBeaconMat.emissive.copy(this.colorCyan);
      this.viaductBeaconMat.emissiveIntensity = 0.16;
    }

    // 4. Skyscraper LRB Gold Damper Glow & Rooftop TMD Kinetic Counter-Mass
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

    // 5. Post-Quake Structural Inspection Recon Drone & Emerald LiDAR Facade Scan Fan
    this.droneGroup.position.set(drone.x, drone.y, drone.z);
    this.droneGroup.rotation.set(drone.pitch, drone.yaw, drone.roll);

    for (let i = 0; i < this.droneRotors.length; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      this.droneRotors[i].rotation.y = elapsedSec * drone.rotorSpinRate * dir;
    }

    this.droneBeaconMat.color.set(drone.beaconColorHex);
    this.droneBeaconMat.emissive.set(drone.beaconColorHex);
    this.droneBeaconMat.emissiveIntensity = 1.05 + 0.35 * Math.sin(elapsedSec * 7.0);

    this.droneScanCone.visible = drone.scanBeamActive && drone.scanBeamOpacity > 0.03;
    this.droneScanMat.opacity = drone.scanBeamOpacity * 0.42;

    this.droneRingMat.color.set(drone.beaconColorHex);
    this.droneRingMat.opacity = phase === 'transit' ? 0.28 : 0.62;
    const ringPulse = 1.0 + 0.12 * Math.sin(elapsedSec * 4.5);
    this.droneRingMesh.scale.set(ringPulse, ringPulse, 1);
  }

  public dispose(): void {
    this.isDisposed = true;
  }
}
