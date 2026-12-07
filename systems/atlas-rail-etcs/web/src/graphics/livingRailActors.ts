import * as THREE from 'three';
import {
  getRailPhaseSpec,
  writeDroneKinematics,
  type DroneKinematicsSnapshot,
  type RailActivityPhaseId,
  type RailDirectorState,
} from '../engine/railActivityDirector';
import type { DisposableRegistry } from './proceduralPbrFoundry';

export const DISPATCH_PLATFORM_POS = { x: -18.1, y: 5.25, z: 36.6 } as const;
export const ACTIVE_BALISE_XS: readonly number[] = [-34, -18, -2, 14, 30, 46];

interface LivingRailActorsMaterials {
  readonly concreteMat: THREE.MeshStandardMaterial;
  readonly steelMat: THREE.MeshStandardMaterial;
  readonly darkSteelMat: THREE.MeshStandardMaterial;
}

interface BaliseBeaconNode {
  readonly x: number;
  readonly trackZ: number;
  readonly capMesh: THREE.Mesh;
  readonly capMat: THREE.MeshBasicMaterial;
  readonly ringMesh: THREE.Mesh;
  readonly beamMesh: THREE.Mesh;
  readonly beamMat: THREE.MeshBasicMaterial;
}

interface EngineerRigParts {
  readonly root: THREE.Group;
  readonly torsoPivot: THREE.Group;
  readonly headPivot: THREE.Group;
  readonly leftEyebrow: THREE.Mesh;
  readonly rightEyebrow: THREE.Mesh;
  readonly leftEyelid: THREE.Mesh;
  readonly rightEyelid: THREE.Mesh;
  readonly leftShoulder: THREE.Group;
  readonly leftElbow: THREE.Group;
  readonly rightShoulder: THREE.Group;
  readonly rightElbow: THREE.Group;
  readonly wandLampMat: THREE.MeshBasicMaterial;
  readonly micLedMat: THREE.MeshBasicMaterial;
}

interface PatrolDroneRigParts {
  readonly root: THREE.Group;
  readonly leftRotor: THREE.Group;
  readonly rightRotor: THREE.Group;
  readonly gimbalPivot: THREE.Group;
  readonly beamMesh: THREE.Mesh;
  readonly beamMat: THREE.MeshBasicMaterial;
  readonly targetRingMesh: THREE.Mesh;
  readonly targetRingMat: THREE.MeshBasicMaterial;
  readonly statusLedMat: THREE.MeshBasicMaterial;
}

export interface LivingActorsUpdateInput {
  readonly director: RailDirectorState;
  readonly leadTrainX: number;
  readonly westTrainX: number;
  readonly cruiseSpeedKmh: number;
  readonly nightFactor: number;
  readonly elapsedSec: number;
}

/**
 * Living World 3D Actors for Atlas Rail ETCS:
 * - Grounded Swiss Alpine Dispatch & ETCS Level-3 Control Platform with illuminated CanvasTexture console
 * - Sculpted 3D Swiss ETCS Rail Signalling Chief Engineer (open bright smiling face, 3D sclera/iris/pupil/catchlights,
 *   back-tilted hair NEVER covering face, navy-scarlet uniform with hi-vis trim & headset, articulated arms & LED paddle)
 * - Dynamic Trackside Eurobalise RF Uplink Beacons pulsing under passing trains & handover choreography
 * - Alpine Inspection Heli-Drone sweeping emerald/amber/crimson volumetric safety beams along the catenary arc
 *
 * Strictly 0 point lights, standard PBR materials only, and 0 per-frame allocations!
 */
export class LivingRailActorsRig {
  public readonly group = new THREE.Group();
  public readonly clickableMeshes: THREE.Object3D[] = [];

  private readonly engineer: EngineerRigParts;
  private readonly drone: PatrolDroneRigParts;
  private readonly balises: BaliseBeaconNode[] = [];
  private readonly towerBeaconMat: THREE.MeshBasicMaterial;
  private readonly consoleKeyEmeraldMat: THREE.MeshBasicMaterial;
  private readonly consoleKeyAlertMat: THREE.MeshBasicMaterial;
  private readonly consoleCanvas: HTMLCanvasElement | null;
  private readonly consoleCtx: CanvasRenderingContext2D | null;
  private readonly consoleTexture: THREE.CanvasTexture | null;
  private readonly consoleScreenMat: THREE.MeshBasicMaterial;

  private lastRenderedPhase: RailActivityPhaseId | null = null;
  private lastConsoleRedrawSec = -10;
  private isDisposed = false;

  // Pre-allocated scratch objects (0 allocations inside update()!)
  private readonly droneSnap: DroneKinematicsSnapshot = {
    x: 6,
    y: 10.6,
    z: 5.5,
    yaw: 0,
    pitch: 0,
    roll: 0,
    targetX: 6,
    targetY: 0.25,
    targetZ: 0,
    rotorSpinRad: 0,
  };
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpDown = new THREE.Vector3(0, -1, 0);
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpInvQuat = new THREE.Quaternion();
  private readonly tmpColor = new THREE.Color();

  public constructor(
    scene: THREE.Scene,
    materials: LivingRailActorsMaterials,
    registry: DisposableRegistry,
    track1Z: number,
    track2Z: number,
  ) {
    this.group.name = 'living-rail-actors-root';

    // Procedural CanvasTexture for the illuminated ETCS-3 braking curve console (512x256, zero external assets)
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      this.consoleCanvas = canvas;
      this.consoleCtx = ctx;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      this.consoleTexture = tex;
      registry.track(tex);
      this.consoleScreenMat = new THREE.MeshBasicMaterial({ map: tex });
    } else {
      this.consoleCanvas = null;
      this.consoleCtx = null;
      this.consoleTexture = null;
      this.consoleScreenMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
    }

    this.towerBeaconMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    this.consoleKeyEmeraldMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    this.consoleKeyAlertMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    const platformGroup = this.buildDispatchPlatform(materials);
    this.engineer = this.buildChiefEngineer();
    platformGroup.add(this.engineer.root);
    this.group.add(platformGroup);

    this.drone = this.buildPatrolDrone(materials.darkSteelMat, materials.steelMat);
    this.group.add(this.drone.root, this.drone.targetRingMesh);

    this.buildActiveEurobalises(track1Z, track2Z);

    this.drawConsoleScreen('cruise', 300, 0);
    scene.add(this.group);
  }

  private buildDispatchPlatform(materials: LivingRailActorsMaterials): THREE.Group {
    const plat = new THREE.Group();
    plat.position.set(DISPATCH_PLATFORM_POS.x, DISPATCH_PLATFORM_POS.y, DISPATCH_PLATFORM_POS.z);
    // Orient platform toward camera-left & viaduct overlook so face + illuminated console are front-lit & clear
    plat.rotation.y = -0.82;

    // Grounded Swiss architectural concrete support piers extending deep into the Alpine gorge slope (y=-24..0)
    const pierGeo = new THREE.CylinderGeometry(0.42, 0.62, 24.0, 10);
    const pierLeft = new THREE.Mesh(pierGeo, materials.concreteMat);
    pierLeft.position.set(-1.35, -12.35, -0.55);
    const pierRight = new THREE.Mesh(pierGeo, materials.concreteMat);
    pierRight.position.set(1.35, -12.35, -0.55);
    const pierFront = new THREE.Mesh(pierGeo, materials.concreteMat);
    pierFront.position.set(0.0, -12.35, 1.15);
    plat.add(pierLeft, pierRight, pierFront);

    // Steel truss deck apron + non-slip Swiss concrete platform floor (floor surface cleanly at y = 0.0)
    const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.36, 3.1), materials.concreteMat);
    deckSlab.position.set(0, -0.18, 0.15);
    deckSlab.castShadow = true;
    deckSlab.receiveShadow = true;
    deckSlab.userData.entityId = 'etcs-dispatch-platform';
    deckSlab.userData.ignoreSightline = true;
    this.clickableMeshes.push(deckSlab);
    plat.add(deckSlab);

    // Crimson SBB architectural trim band wrapping platform perimeter
    const sbbRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.36,
      metalness: 0.18,
    });
    const trimBand = new THREE.Mesh(new THREE.BoxGeometry(4.28, 0.12, 3.18), sbbRedMat);
    trimBand.position.set(0, -0.08, 0.15);
    trimBand.userData.ignoreSightline = true;
    plat.add(trimBand);

    // Subtle recessed deck safety border (emissive amber strip, zero PointLights!) + dark non-slip Swiss rubber work mat
    const safetyStripMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.025, 0.09), safetyStripMat);
    frontStrip.position.set(0, 0.015, 1.56);
    const workMatMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.75, 0.02, 1.85),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, metalness: 0.05 }),
    );
    workMatMesh.position.set(0.15, 0.01, 0.25);
    workMatMesh.receiveShadow = true;
    plat.add(frontStrip, workMatMesh);

    // Brushed steel guardrails on rear & right sides (keep front-left low & open so engineer silhouette is 100% clear!)
    const postGeo = new THREE.BoxGeometry(0.07, 1.02, 0.07);
    const postCoords: ReadonlyArray<readonly [number, number]> = [
      [-1.98, -1.28],
      [-0.65, -1.28],
      [0.65, -1.28],
      [1.98, -1.28],
      [1.98, 0.15],
      [1.98, 1.58],
      [-1.98, 0.15],
    ];
    for (const [px, pz] of postCoords) {
      const post = new THREE.Mesh(postGeo, materials.steelMat);
      post.position.set(px, 0.51, pz);
      post.userData.ignoreSightline = true;
      plat.add(post);
    }

    const railBackTop = new THREE.Mesh(new THREE.BoxGeometry(4.04, 0.06, 0.06), materials.steelMat);
    railBackTop.position.set(0, 1.0, -1.28);
    const railBackMid = new THREE.Mesh(new THREE.BoxGeometry(4.04, 0.04, 0.04), materials.steelMat);
    railBackMid.position.set(0, 0.52, -1.28);
    const railRightTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.94), materials.steelMat);
    railRightTop.position.set(1.98, 1.0, 0.15);
    const railLeftRear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.5), materials.steelMat);
    railLeftRear.position.set(-1.98, 1.0, -0.56);
    plat.add(railBackTop, railBackMid, railRightTop, railLeftRear);

    // Translucent laminated Alpine windbreak glass on rear railing
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.22,
      roughness: 0.14,
      metalness: 0.1,
      depthWrite: false,
    });
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(3.88, 0.86, 0.04), glassMat);
    rearGlass.position.set(0, 0.52, -1.28);
    rearGlass.userData.ignoreSightline = true;
    plat.add(rearGlass);

    // Compact RBC GSM-R Telemetry Tower Mast + Swiss SBB Crest + Live ETCS Status Beacon at rear-right corner
    const mastX = 1.66;
    const mastZ = -0.96;
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 3.05, 10), materials.darkSteelMat);
    mastPole.position.set(mastX, 1.52, mastZ);
    mastPole.userData.ignoreSightline = true;
    plat.add(mastPole);

    // Swiss SBB Red-Cross emblem plaque mounted cleanly at y = 2.45m
    const crestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.06), sbbRedMat);
    crestPlate.position.set(mastX, 2.38, mastZ + 0.08);
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.07), whiteMat);
    crossH.position.set(mastX, 2.38, mastZ + 0.09);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.07), whiteMat);
    crossV.position.set(mastX, 2.38, mastZ + 0.09);
    plat.add(crestPlate, crossH, crossV);

    // RBC GSM-R directional microwave dish aimed toward the Gotthard Portal
    const dishRim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.06, 0.14, 14), materials.steelMat);
    dishRim.rotation.x = Math.PI * 0.45;
    dishRim.rotation.z = -0.4;
    dishRim.position.set(mastX - 0.12, 2.95, mastZ - 0.12);
    plat.add(dishRim);

    // Glowing 3-aspect ETCS phase status beacon ring atop mast (zero PointLights!)
    const beaconRing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 14), this.towerBeaconMat);
    beaconRing.position.set(mastX, 3.16, mastZ);
    plat.add(beaconRing);

    // Illuminated Swiss ETCS-3 Braking-Curve Dispatch Console (angled cleanly for engineer left hand & viewer!)
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(0.58, 0, 0.46);
    consoleGroup.rotation.y = -0.34;

    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.98, 0.56), materials.darkSteelMat);
    pedestal.position.set(0, 0.49, 0);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    pedestal.userData.entityId = 'etcs-dispatch-platform';
    pedestal.userData.ignoreSightline = true;
    this.clickableMeshes.push(pedestal);
    consoleGroup.add(pedestal);

    // Sloped stainless work deck with tactile illuminated ETCS control keys
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.09, 0.72), materials.steelMat);
    deskTop.position.set(0, 1.01, 0.04);
    deskTop.rotation.x = 0.16;
    consoleGroup.add(deskTop);

    // Illuminated console buttons (emerald MA confirm + amber/crimson EBI trigger strip)
    const keyEmerald = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.12), this.consoleKeyEmeraldMat);
    keyEmerald.position.set(-0.28, 1.07, 0.2);
    keyEmerald.rotation.x = 0.16;
    const keyAlert = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.12), this.consoleKeyAlertMat);
    keyAlert.position.set(0.18, 1.07, 0.2);
    keyAlert.rotation.x = 0.16;
    consoleGroup.add(keyEmerald, keyAlert);

    // Wide high-contrast illuminated ETCS Level-3 Braking Curve Monitor tilted toward camera & engineer
    const monitorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.68, 0.08), materials.darkSteelMat);
    monitorFrame.position.set(0, 1.44, -0.14);
    monitorFrame.rotation.x = -0.22;
    monitorFrame.userData.entityId = 'etcs-dispatch-platform';
    monitorFrame.userData.ignoreSightline = true;
    this.clickableMeshes.push(monitorFrame);

    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.58), this.consoleScreenMat);
    screenMesh.position.set(0, 1.445, -0.096);
    screenMesh.rotation.x = -0.22;
    screenMesh.userData.ignoreSightline = true;

    const monitorStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.28, 10), materials.steelMat);
    monitorStalk.position.set(0, 1.14, -0.12);

    consoleGroup.add(monitorFrame, screenMesh, monitorStalk);
    plat.add(consoleGroup);

    return plat;
  }

  private buildChiefEngineer(): EngineerRigParts {
    const root = new THREE.Group();
    // Planted solidly at y = 0.0 on the platform deck, beside the ETCS console, facing 3/4 toward camera!
    root.position.set(-0.32, 0.0, 0.18);
    root.rotation.y = 0.24;

    // Materials tailored for warm readable daylight & dusk contrast
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xf4c7a5,
      emissive: new THREE.Color('#3b1f12'),
      emissiveIntensity: 0.12,
      roughness: 0.58,
      metalness: 0.02,
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0xeab693,
      emissive: new THREE.Color('#3b1f12'),
      emissiveIntensity: 0.1,
      roughness: 0.56,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x2a1b13,
      roughness: 0.78,
      metalness: 0.04,
    });
    const navyUniformMat = new THREE.MeshStandardMaterial({
      color: 0x16294a,
      roughness: 0.62,
      metalness: 0.08,
    });
    const trousersMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.68,
      metalness: 0.05,
    });
    const bootMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.48,
      metalness: 0.18,
    });
    const shirtWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.45,
      metalness: 0.02,
    });
    const sbbScarletMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.38,
      metalness: 0.12,
    });
    const hiVisAmberMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: new THREE.Color('#d97706'),
      emissiveIntensity: 0.22,
      roughness: 0.36,
      metalness: 0.08,
    });
    const reflectiveTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: new THREE.Color('#cbd5e1'),
      emissiveIntensity: 0.25,
      roughness: 0.25,
      metalness: 0.55,
    });
    const headsetMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.34,
      metalness: 0.55,
    });
    const scleraMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color('#dbeafe'),
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.0,
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: 0x1d3b66,
      emissive: new THREE.Color('#1d4ed8'),
      emissiveIntensity: 0.16,
      roughness: 0.22,
      metalness: 0.08,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050811 });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lipMat = new THREE.MeshStandardMaterial({
      color: 0xb85850,
      emissive: new THREE.Color('#4a1c19'),
      emissiveIntensity: 0.12,
      roughness: 0.48,
      metalness: 0.02,
    });
    const cheekMat = new THREE.MeshBasicMaterial({
      color: 0xe89984,
      transparent: true,
      opacity: 0.28,
    });

    // --- Grounded Boots & Legs (y = 0.0 .. 0.96) ---
    for (const side of [-1, 1]) {
      const lx = side * 0.135;
      const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.24), bootMat);
      bootSole.position.set(lx, 0.055, 0.03);
      bootSole.castShadow = true;
      const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), bootMat);
      bootToe.scale.set(0.95, 0.72, 1.15);
      bootToe.position.set(lx, 0.055, 0.135);

      const lowerLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.44, 10), trousersMat);
      lowerLeg.position.set(lx, 0.31, 0);
      lowerLeg.castShadow = true;

      const upperLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.46, 10), trousersMat);
      upperLeg.position.set(lx, 0.73, 0);
      upperLeg.castShadow = true;

      root.add(bootSole, bootToe, lowerLeg, upperLeg);
    }

    // Hips & belt with brushed steel buckle
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.185, 0.16, 14), trousersMat);
    pelvis.scale.set(1.0, 1.0, 0.68);
    pelvis.position.set(0, 0.98, 0);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.204, 0.204, 0.055, 14), bootMat);
    belt.scale.set(1.0, 1.0, 0.70);
    belt.position.set(0, 1.055, 0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.058, 0.03), reflectiveTrimMat);
    buckle.position.set(0, 1.055, 0.145);
    root.add(pelvis, belt, buckle);

    // --- Animated Upper Torso Pivot (y = 1.06) ---
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 1.06, 0);
    root.add(torsoPivot);

    // Tailored Swiss navy uniform jacket torso
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.238, 0.198, 0.52, 16), navyUniformMat);
    jacket.scale.set(1.0, 1.0, 0.68);
    jacket.position.set(0, 0.26, 0);
    jacket.castShadow = true;
    jacket.userData.entityId = 'etcs-dispatch-platform';
    jacket.userData.ignoreSightline = true;
    this.clickableMeshes.push(jacket);
    torsoPivot.add(jacket);

    // Sculpted shoulder yoke
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.25), navyUniformMat);
    yoke.position.set(0, 0.48, 0);
    torsoPivot.add(yoke);

    // Crisp white dress shirt V-front & signature SBB scarlet tie
    const shirtV = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.20, 0.04), shirtWhiteMat);
    shirtV.position.set(0, 0.44, 0.142);
    const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.045, 0.032), sbbScarletMat);
    tieKnot.position.set(0, 0.495, 0.16);
    const tieBlade = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.26, 0.025), sbbScarletMat);
    tieBlade.position.set(0, 0.35, 0.162);
    torsoPivot.add(shirtV, tieKnot, tieBlade);

    // High-visibility Alpine safety trim bands + vertical braces + Swiss emblem chest pin
    const hiVisWaist = new THREE.Mesh(new THREE.CylinderGeometry(0.214, 0.206, 0.075, 16), hiVisAmberMat);
    hiVisWaist.scale.set(1.0, 1.0, 0.70);
    hiVisWaist.position.set(0, 0.12, 0);
    const silverStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.218, 0.211, 0.032, 16), reflectiveTrimMat);
    silverStripe.scale.set(1.0, 1.0, 0.71);
    silverStripe.position.set(0, 0.12, 0);
    const leftStrap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.38, 0.295), hiVisAmberMat);
    leftStrap.position.set(0.115, 0.33, 0);
    const rightStrap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.38, 0.295), hiVisAmberMat);
    rightStrap.position.set(-0.115, 0.33, 0);
    const sbbPin = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.025), sbbScarletMat);
    sbbPin.position.set(0.115, 0.39, 0.155);
    torsoPivot.add(hiVisWaist, silverStripe, leftStrap, rightStrap, sbbPin);

    // --- Expressive Head Pivot (y = 0.56 relative to torsoPivot -> 1.62m world local) ---
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.56, 0);
    torsoPivot.add(headPivot);

    // Smooth neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.11, 12), skinMat);
    neck.position.set(0, 0.03, 0);
    headPivot.add(neck);

    // Sculpted head cranium (centered at y = 0.195 local to headPivot)
    const headCy = 0.195;
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.158, 22, 18), skinMat);
    headMesh.scale.set(0.95, 1.08, 0.97);
    headMesh.position.set(0, headCy, 0);
    headMesh.castShadow = true;
    headMesh.userData.entityId = 'etcs-dispatch-platform';
    headMesh.userData.ignoreSightline = true;
    this.clickableMeshes.push(headMesh);
    headPivot.add(headMesh);

    // Sculpted ears
    const earGeo = new THREE.SphereGeometry(0.032, 10, 8);
    const leftEar = new THREE.Mesh(earGeo, skinMat);
    leftEar.scale.set(0.55, 1.15, 0.8);
    leftEar.position.set(0.148, headCy - 0.004, 0.0);
    const rightEar = new THREE.Mesh(earGeo, skinMat);
    rightEar.scale.set(0.55, 1.15, 0.8);
    rightEar.position.set(-0.148, headCy - 0.004, 0.0);
    headPivot.add(leftEar, rightEar);

    // BACK-TILTED SCULPTED HAIR (NEVER COVERS +Z FOREHEAD OR FACE!)
    // thetaLength = PI * 0.44, tilted backward by rotation.x = -0.58 and shifted to z = -0.048!
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.163, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.44),
      hairMat,
    );
    hairCrown.scale.set(0.97, 1.06, 0.99);
    hairCrown.position.set(0, headCy + 0.034, -0.048);
    hairCrown.rotation.x = -0.58;
    headPivot.add(hairCrown);

    // Swept upper crest volume strictly behind the open forehead hairline
    const hairTopCrest = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 10), hairMat);
    hairTopCrest.scale.set(1.25, 0.56, 0.95);
    hairTopCrest.position.set(0, headCy + 0.145, -0.025);
    headPivot.add(hairTopCrest);

    // Back occipital nape hair strictly on -Z side
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 10), hairMat);
    hairBack.scale.set(0.95, 0.92, 0.72);
    hairBack.position.set(0, headCy - 0.015, -0.078);
    headPivot.add(hairBack);

    // Tidy sideburns behind temples (z = -0.015)
    const sideburnGeo = new THREE.BoxGeometry(0.026, 0.078, 0.048);
    const sbL = new THREE.Mesh(sideburnGeo, hairMat);
    sbL.position.set(0.138, headCy + 0.02, -0.022);
    const sbR = new THREE.Mesh(sideburnGeo, hairMat);
    sbR.position.set(-0.138, headCy + 0.02, -0.022);
    headPivot.add(sbL, sbR);

    // --- 3D Expressive Eyes (+Z Face): White Sclera + Deep Iris + Pupil + Bright White Catchlight ---
    const scleraGeo = new THREE.SphereGeometry(0.0235, 12, 10);
    const irisGeo = new THREE.SphereGeometry(0.0172, 12, 10);
    const pupilGeo = new THREE.SphereGeometry(0.0098, 10, 8);
    const catchGeo = new THREE.SphereGeometry(0.0048, 8, 6);
    const eyelidGeo = new THREE.SphereGeometry(0.0265, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);

    const eyeY = headCy + 0.016;
    const buildEye = (side: -1 | 1): THREE.Mesh => {
      const ex = side * 0.050;
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(ex, eyeY, 0.136);

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.04, 0.88, 0.62);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.scale.set(1.0, 1.0, 0.44);
      iris.position.set(0, 0, 0.0145);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.scale.set(1.0, 1.0, 0.42);
      pupil.position.set(0, 0, 0.0195);

      const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
      catchlight.position.set(0.006, 0.0065, 0.0235);

      const eyelid = new THREE.Mesh(eyelidGeo, skinMat);
      eyelid.scale.set(1.06, 0.96, 0.72);
      eyelid.rotation.x = -1.04; // Open by default, rotates down briefly on blink

      eyeGroup.add(sclera, iris, pupil, catchlight, eyelid);
      headPivot.add(eyeGroup);
      return eyelid;
    };

    const rightEyelid = buildEye(-1);
    const leftEyelid = buildEye(1);

    // Arched expressive eyebrows cleanly above the eyes (proud of forehead ellipsoid surface)
    const browGeo = new THREE.TorusGeometry(0.029, 0.0068, 6, 12, Math.PI * 0.66);
    const leftEyebrow = new THREE.Mesh(browGeo, hairMat);
    leftEyebrow.position.set(0.052, headCy + 0.045, 0.143);
    leftEyebrow.rotation.z = Math.PI * 0.15;
    const rightEyebrow = new THREE.Mesh(browGeo, hairMat);
    rightEyebrow.position.set(-0.052, headCy + 0.045, 0.143);
    rightEyebrow.rotation.z = Math.PI * 0.19;
    headPivot.add(leftEyebrow, rightEyebrow);

    // Sculpted 3D nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), noseMat);
    nose.scale.set(0.88, 1.18, 1.08);
    nose.position.set(0, headCy - 0.016, 0.158);
    headPivot.add(nose);

    // Subtle warm cheek blushes
    const cheekGeo = new THREE.CircleGeometry(0.022, 12);
    const cheekL = new THREE.Mesh(cheekGeo, cheekMat);
    cheekL.position.set(0.078, headCy - 0.022, 0.134);
    cheekL.rotation.y = 0.46;
    const cheekR = new THREE.Mesh(cheekGeo, cheekMat);
    cheekR.position.set(-0.078, headCy - 0.022, 0.134);
    cheekR.rotation.y = -0.46;
    headPivot.add(cheekL, cheekR);

    // Warm upturned smiling mouth (proud of ellipsoid surface so never buried inside chin!)
    const smileArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.034, 0.0078, 8, 14, Math.PI * 0.78),
      lipMat,
    );
    smileArc.position.set(0, headCy - 0.036, 0.146);
    smileArc.rotation.z = Math.PI + Math.PI * 0.11;
    const smileBright = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.0088, 0.007), shirtWhiteMat);
    smileBright.position.set(0, headCy - 0.062, 0.147);
    headPivot.add(smileArc, smileBright);

    // Sleek Swiss Dispatch Headset (over-crown band behind hairline + left earcup + slender boom mic)
    const headband = new THREE.Mesh(
      new THREE.TorusGeometry(0.165, 0.0095, 6, 20, Math.PI),
      headsetMat,
    );
    headband.position.set(0, headCy + 0.015, -0.012);
    headPivot.add(headband);

    const earCup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.026, 12), headsetMat);
    earCup.rotation.z = Math.PI / 2;
    earCup.position.set(0.164, headCy - 0.004, 0.0);
    const earRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0055, 6, 14), sbbScarletMat);
    earRing.rotation.y = Math.PI / 2;
    earRing.position.set(0.178, headCy - 0.004, 0.0);
    const boomArm = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 6), headsetMat);
    boomArm.rotation.z = Math.PI * 0.36;
    boomArm.rotation.y = -0.78;
    boomArm.position.set(0.12, headCy - 0.052, 0.088);
    const micLedMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const micPod = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), micLedMat);
    micPod.position.set(0.068, headCy - 0.072, 0.145);
    headPivot.add(earCup, earRing, boomArm, micPod);

    // --- Articulated Left Arm (operates illuminated ETCS braking-curve console!) ---
    const leftShoulder = new THREE.Group();
    leftShoulder.position.set(0.258, 0.47, 0.0);
    torsoPivot.add(leftShoulder);

    const lShoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.076, 10, 8), navyUniformMat);
    const lUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.058, 0.28, 10), navyUniformMat);
    lUpperArm.position.set(0, -0.14, 0);
    lUpperArm.castShadow = true;
    leftShoulder.add(lShoulderCap, lUpperArm);

    const leftElbow = new THREE.Group();
    leftElbow.position.set(0, -0.28, 0);
    leftShoulder.add(leftElbow);

    const lForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.26, 10), navyUniformMat);
    lForearm.position.set(0, -0.13, 0);
    const lCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.051, 0.051, 0.028, 10), hiVisAmberMat);
    lCuff.position.set(0, -0.245, 0);
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), skinMat);
    lHand.scale.set(0.85, 1.15, 0.72);
    lHand.position.set(0, -0.295, 0.01);
    leftElbow.add(lForearm, lCuff, lHand);

    // --- Articulated Right Arm + Swiss SBB Glowing LED Dispatch Signalling Paddle ---
    const rightShoulder = new THREE.Group();
    rightShoulder.position.set(-0.258, 0.47, 0.0);
    torsoPivot.add(rightShoulder);

    const rShoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.076, 10, 8), navyUniformMat);
    const rUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.058, 0.28, 10), navyUniformMat);
    rUpperArm.position.set(0, -0.14, 0);
    rUpperArm.castShadow = true;
    rightShoulder.add(rShoulderCap, rUpperArm);

    const rightElbow = new THREE.Group();
    rightElbow.position.set(0, -0.28, 0);
    rightShoulder.add(rightElbow);

    const rForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.26, 10), navyUniformMat);
    rForearm.position.set(0, -0.13, 0);
    const rCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.051, 0.051, 0.028, 10), hiVisAmberMat);
    rCuff.position.set(0, -0.245, 0);
    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), skinMat);
    rHand.scale.set(0.85, 1.15, 0.72);
    rHand.position.set(0, -0.295, 0.01);

    // Swiss SBB illuminated dispatch paddle (classic circular green/amber/crimson signal disc!)
    const wandStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.24, 8), headsetMat);
    wandStem.position.set(0, -0.37, 0.08);
    wandStem.rotation.x = Math.PI * 0.38;
    const wandRim = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.022, 16), shirtWhiteMat);
    wandRim.position.set(0, -0.45, 0.18);
    wandRim.rotation.x = Math.PI * 0.38 + Math.PI * 0.5;
    const wandLampMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const wandDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.028, 16), wandLampMat);
    wandDisc.position.set(0, -0.45, 0.18);
    wandDisc.rotation.x = Math.PI * 0.38 + Math.PI * 0.5;

    rightElbow.add(rForearm, rCuff, rHand, wandStem, wandRim, wandDisc);

    return {
      root,
      torsoPivot,
      headPivot,
      leftEyebrow,
      rightEyebrow,
      leftEyelid,
      rightEyelid,
      leftShoulder,
      leftElbow,
      rightShoulder,
      rightElbow,
      wandLampMat,
      micLedMat,
    };
  }

  private buildPatrolDrone(
    darkSteelMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
  ): PatrolDroneRigParts {
    const root = new THREE.Group();
    root.position.set(6.0, 10.6, 5.5);

    const whiteBodyMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.22,
    });
    const redAccentMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.34,
      metalness: 0.18,
    });
    const rotorDiscMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const statusLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });

    // Aerodynamic Swiss Alpine Rail Inspection Heli-Drone fuselage (~2.8m wingspan)
    const fuselage = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 12), whiteBodyMat);
    fuselage.scale.set(0.85, 0.52, 1.75);
    fuselage.castShadow = true;
    fuselage.userData.entityId = 'alpine-patrol-drone';
    fuselage.userData.ignoreSightline = true;
    this.clickableMeshes.push(fuselage);

    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), darkSteelMat);
    visor.scale.set(0.92, 0.52, 1.05);
    visor.position.set(0, 0.04, 0.72);

    const redStripe = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 1.35), redAccentMat);
    redStripe.position.set(0, 0.12, -0.05);

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.65), redAccentMat);
    tailFin.position.set(0, 0.26, -1.12);
    tailFin.rotation.x = -0.28;

    // Swept carbon rotor arms + glowing status LEDs
    const crossBoom = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.1, 0.22), darkSteelMat);
    crossBoom.position.set(0, 0.16, 0.05);

    const ledStripL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), statusLedMat);
    ledStripL.position.set(-1.42, 0.16, 0.05);
    const ledStripR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), statusLedMat);
    ledStripR.position.set(1.42, 0.16, 0.05);

    root.add(fuselage, visor, redStripe, tailFin, crossBoom, ledStripL, ledStripR);

    // Twin spinning rotors
    const buildRotor = (xPos: number): THREE.Group => {
      const rGroup = new THREE.Group();
      rGroup.position.set(xPos, 0.34, 0.05);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 10), steelMat);
      const bladeA = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.025, 0.11), darkSteelMat);
      bladeA.position.y = 0.05;
      const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 1.56), darkSteelMat);
      bladeB.position.y = 0.05;
      const blurDisc = new THREE.Mesh(new THREE.CircleGeometry(0.82, 18), rotorDiscMat);
      blurDisc.rotation.x = -Math.PI / 2;
      blurDisc.position.y = 0.055;
      rGroup.add(hub, bladeA, bladeB, blurDisc);
      root.add(rGroup);
      return rGroup;
    };

    const leftRotor = buildRotor(-1.35);
    const rightRotor = buildRotor(1.35);

    // Articulated underside LiDAR optical gimbal & volumetric safety laser scan cone
    const gimbalPivot = new THREE.Group();
    gimbalPivot.position.set(0, -0.34, 0.25);
    const gimbalPod = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), darkSteelMat);
    const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), statusLedMat);
    lensRing.position.set(0, -0.18, 0);
    gimbalPivot.add(gimbalPod, lensRing);

    // Open translucent volumetric laser cone (apex at 0, extends to y = -1; scaled dynamically to track distance!)
    const coneGeo = new THREE.ConeGeometry(2.35, 1.0, 18, 1, true);
    coneGeo.translate(0, -0.5, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beamMesh = new THREE.Mesh(coneGeo, beamMat);
    beamMesh.userData.ignoreSightline = true;
    gimbalPivot.add(beamMesh);
    root.add(gimbalPivot);

    // Grounded glowing LiDAR scan target ring tracking rail surface beneath drone cone
    const targetRingGeo = new THREE.RingGeometry(1.35, 2.25, 24);
    targetRingGeo.rotateX(-Math.PI / 2);
    const targetRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const targetRingMesh = new THREE.Mesh(targetRingGeo, targetRingMat);
    targetRingMesh.position.set(6.0, 0.28, 0.0);
    targetRingMesh.userData.ignoreSightline = true;

    return {
      root,
      leftRotor,
      rightRotor,
      gimbalPivot,
      beamMesh,
      beamMat,
      targetRingMesh,
      targetRingMat,
      statusLedMat,
    };
  }

  private buildActiveEurobalises(track1Z: number, track2Z: number): void {
    const capGeo = new THREE.BoxGeometry(0.76, 0.14, 0.56);
    const ringGeo = new THREE.TorusGeometry(0.95, 0.075, 8, 20);
    ringGeo.rotateX(Math.PI / 2);
    const beamGeo = new THREE.CylinderGeometry(0.16, 0.52, 2.8, 12, 1, true);
    beamGeo.translate(0, 1.4, 0);

    for (let i = 0; i < ACTIVE_BALISE_XS.length; i++) {
      const bx = ACTIVE_BALISE_XS[i];
      const trackZ = i % 2 === 0 ? track1Z : track2Z;

      const capMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.position.set(bx, 0.12, trackZ);
      capMesh.userData.ignoreSightline = true;

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ringMesh = new THREE.Mesh(ringGeo, beamMat);
      ringMesh.position.set(bx, 0.22, trackZ);
      ringMesh.userData.ignoreSightline = true;

      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.set(bx, 0.16, trackZ);
      beamMesh.userData.ignoreSightline = true;

      this.group.add(capMesh, ringMesh, beamMesh);
      this.balises.push({ x: bx, trackZ, capMesh, capMat, ringMesh, beamMesh, beamMat });
    }
  }

  private drawConsoleScreen(
    phase: RailActivityPhaseId,
    cruiseSpeedKmh: number,
    elapsedSec: number,
  ): void {
    const ctx = this.consoleCtx;
    const canvas = this.consoleCanvas;
    if (!ctx || !canvas || !this.consoleTexture) return;

    const spec = getRailPhaseSpec(phase);
    const w = canvas.width;
    const h = canvas.height;

    // Deep Swiss ETCS DMI dark slate background
    ctx.fillStyle = '#071529';
    ctx.fillRect(0, 0, w, h);

    // Crisp technical grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1;
    for (let gx = 32; gx < w; gx += 48) {
      ctx.beginPath();
      ctx.moveTo(gx, 46);
      ctx.lineTo(gx, h - 22);
      ctx.stroke();
    }
    for (let gy = 56; gy < h - 20; gy += 36) {
      ctx.beginPath();
      ctx.moveTo(16, gy);
      ctx.lineTo(w - 16, gy);
      ctx.stroke();
    }

    // Header bar
    const accentHex =
      phase === 'auto-brake'
        ? '#ef4444'
        : phase === 'balise-handover'
          ? '#f59e0b'
          : '#10b981';

    ctx.fillStyle = '#0f2544';
    ctx.fillRect(0, 0, w, 40);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 10, 40);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('SBB ETCS L3  RBC-GOT-01', 20, 26);

    ctx.fillStyle = accentHex;
    ctx.fillRect(w - 156, 8, 144, 24);
    ctx.fillStyle = '#050b16';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`PHASE ${spec.code}`, w - 124, 25);

    // Braking curves (Permitted emerald, Warning amber, EBI crimson)
    const drawCurve = (color: string, yTop: number, xEnd: number, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(28, yTop);
      ctx.quadraticCurveTo(xEnd * 0.62, yTop + 14, xEnd, h - 38);
      ctx.stroke();
    };
    drawCurve('#ef4444', 64, 336, 2.5);
    drawCurve('#f59e0b', 80, 314, 2.5);
    drawCurve('#10b981', 96, 290, 3.5);

    // Live moving train speed cursor on curve
    const liveSpeed = Math.round(cruiseSpeedKmh * spec.targetSpeedRatio);
    const cursorT = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(elapsedSec * 1.4));
    const cx = 42 + cursorT * 210;
    const cy = 92 + cursorT * cursorT * 102;
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Right-hand telemetry readout panel
    ctx.fillStyle = 'rgba(15, 37, 68, 0.85)';
    ctx.fillRect(352, 54, 144, 152);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(352, 54, 144, 152);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('LIVE SPEED', 366, 78);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 30px monospace';
    ctx.fillText(`${liveSpeed}`, 366, 112);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('KM/H', 438, 112);

    ctx.fillStyle = '#94a3b8';
    ctx.fillText('CATENARY 25KV', 366, 142);
    ctx.fillStyle = phase === 'auto-brake' ? '#38bdf8' : '#34d399';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(phase === 'auto-brake' ? '26.8 kV +' : '25.2 kV', 366, 166);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 11px monospace';
    ctx.fillText(spec.consoleStatusCode.slice(0, 18), 362, 194);

    // Bottom status ticker
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(spec.consoleStatusCode, 20, h - 10);

    this.consoleTexture.needsUpdate = true;
  }

  /**
   * Updates all 3D Living World actors in place with ZERO heap allocations!
   */
  public update(input: LivingActorsUpdateInput): void {
    if (this.isDisposed) return;

    const { director, leadTrainX, westTrainX, cruiseSpeedKmh, nightFactor, elapsedSec } = input;
    const spec = getRailPhaseSpec(director.phase);

    // Redraw CanvasTexture console ONLY on phase change or once every 0.9s (zero per-frame overhead!)
    if (
      this.lastRenderedPhase !== director.phase ||
      elapsedSec - this.lastConsoleRedrawSec > 0.9
    ) {
      this.lastRenderedPhase = director.phase;
      this.lastConsoleRedrawSec = elapsedSec;
      this.drawConsoleScreen(director.phase, cruiseSpeedKmh, elapsedSec);
    }

    // 1. Platform status beacon & console keys
    const beaconPulse = 0.72 + 0.28 * Math.sin(elapsedSec * (director.phase === 'auto-brake' ? 9.0 : 3.2));
    this.towerBeaconMat.color.setHex(spec.signalColorHex).multiplyScalar(beaconPulse + nightFactor * 0.25);
    this.consoleKeyAlertMat.color.setHex(
      director.phase === 'auto-brake' ? 0xef4444 : director.phase === 'balise-handover' ? 0xf59e0b : 0x38bdf8,
    );

    // 2. Sculpted Chief Engineer breathing, blinking, head tracking & choreographed arm gestures
    const eng = this.engineer;
    const breath = Math.sin(elapsedSec * 2.1);
    eng.torsoPivot.position.y = 1.06 + breath * 0.012;
    eng.torsoPivot.rotation.x = 0.03 + director.engineerConsoleBlend * 0.08 - director.engineerClearBlend * 0.05;
    eng.torsoPivot.rotation.y =
      Math.sin(elapsedSec * 0.65) * 0.06 +
      director.engineerPointBlend * -0.18 +
      director.engineerConsoleBlend * 0.1;

    // Expressive natural head movement looking smoothly between camera, console, and oncoming trains
    const targetHeadYaw =
      Math.sin(elapsedSec * 0.9) * 0.14 -
      director.engineerPointBlend * 0.26 +
      director.engineerConsoleBlend * 0.18;
    const targetHeadPitch =
      -0.02 + director.engineerConsoleBlend * 0.11 - director.engineerClearBlend * 0.08 + breath * 0.015;
    eng.headPivot.rotation.y = targetHeadYaw;
    eng.headPivot.rotation.x = targetHeadPitch;

    // Natural eye blink every 3.6 seconds (120ms blink)
    const blinkCycle = elapsedSec % 3.6;
    const isBlinking = blinkCycle > 3.46;
    const eyelidAngle = isBlinking ? 0.05 : -1.08;
    eng.leftEyelid.rotation.x = eyelidAngle;
    eng.rightEyelid.rotation.x = eyelidAngle;

    // Expressive eyebrows lift gently on alert or happy clear-block salute
    const browLift = (director.engineerPointBlend * 0.008 + director.engineerClearBlend * 0.006);
    eng.leftEyebrow.position.y = 0.195 + 0.044 + browLift;
    eng.rightEyebrow.position.y = 0.195 + 0.044 + browLift;

    // Left arm reaches gracefully to operate the illuminated ETCS console
    const consoleTap = Math.sin(elapsedSec * (director.phase === 'balise-handover' ? 7.5 : 3.2)) * 0.08;
    eng.leftShoulder.rotation.x = -0.58 - director.engineerConsoleBlend * 0.42 + consoleTap * director.engineerConsoleBlend;
    eng.leftShoulder.rotation.z = 0.18 + director.engineerConsoleBlend * 0.24;
    eng.leftElbow.rotation.x = -0.62 - director.engineerConsoleBlend * 0.34;

    // Right arm with glowing Swiss SBB dispatch paddle:
    // Cruise = poised monitor, Handover = forward check, Auto Brake = bold high crimson halt gesture toward train, Clear Block = high clearance salute!
    const saluteWave = Math.sin(elapsedSec * 5.2) * 0.16 * director.engineerClearBlend;
    const alertPulse = Math.sin(elapsedSec * 7.0) * 0.08 * director.engineerPointBlend;
    eng.rightShoulder.rotation.x =
      -0.36 -
      director.engineerPointBlend * 1.48 -
      director.engineerClearBlend * 2.08 +
      alertPulse;
    eng.rightShoulder.rotation.z =
      -0.14 -
      director.engineerPointBlend * 0.56 -
      director.engineerClearBlend * 0.36 +
      saluteWave;
    eng.rightElbow.rotation.x =
      -0.55 +
      director.engineerPointBlend * 0.44 -
      director.engineerClearBlend * 0.24;

    eng.wandLampMat.color.setHex(spec.signalColorHex);
    eng.micLedMat.color.setHex(director.phase === 'auto-brake' ? 0xf59e0b : 0x34d399);

    // 3. Alpine Inspection Heli-Drone flight arc, rotor spin, volumetric safety laser cone & grounded target ring
    const snap = writeDroneKinematics(director, leadTrainX, this.droneSnap);
    this.drone.root.position.set(snap.x, snap.y, snap.z);
    this.drone.root.rotation.set(snap.pitch, snap.yaw, snap.roll);
    this.drone.leftRotor.rotation.y = snap.rotorSpinRad;
    this.drone.rightRotor.rotation.y = -snap.rotorSpinRad * 1.06;

    const beamHex =
      spec.droneScanMode === 'crimson'
        ? 0xf59e0b
        : spec.droneScanMode === 'amber'
          ? 0xfbbf24
          : 0x10b981;
    this.drone.statusLedMat.color.setHex(spec.signalColorHex);
    this.drone.beamMat.color.setHex(beamHex);
    const beamPulse = 0.86 + 0.14 * Math.sin(elapsedSec * 6.5);
    this.drone.beamMat.opacity =
      (0.13 + director.droneBeamIntensity * 0.22 + nightFactor * 0.12) * beamPulse;

    // Grounded target scan ring right where the laser cone meets the Gotthard rails
    this.drone.targetRingMesh.position.set(snap.targetX, 0.28, snap.targetZ);
    const ringScale = 0.82 + 0.22 * Math.sin(elapsedSec * 5.0) + director.droneBeamIntensity * 0.28;
    this.drone.targetRingMesh.scale.set(ringScale, ringScale, 1);
    this.drone.targetRingMat.color.setHex(beamHex);
    this.drone.targetRingMat.opacity = (0.34 + director.droneBeamIntensity * 0.42) * beamPulse;

    // Aim volumetric cone directly from drone gimbal down to rail inspection target (zero allocations!)
    this.tmpVecA.set(snap.x, snap.y - 0.34, snap.z);
    this.tmpVecB.set(snap.targetX, snap.targetY, snap.targetZ).sub(this.tmpVecA);
    const beamDist = Math.max(2.0, this.tmpVecB.length());
    this.tmpVecB.divideScalar(beamDist);
    this.tmpInvQuat.copy(this.drone.root.quaternion).invert();
    this.tmpQuat.setFromUnitVectors(this.tmpDown, this.tmpVecB);
    this.drone.gimbalPivot.quaternion.copy(this.tmpInvQuat).multiply(this.tmpQuat);
    this.drone.beamMesh.scale.set(
      0.72 + director.droneBeamIntensity * 0.36,
      beamDist,
      0.72 + director.droneBeamIntensity * 0.36,
    );

    // 4. Trackside Eurobalise Beacons & Crisp RF Uplink Halo Rings
    for (let i = 0; i < this.balises.length; i++) {
      const b = this.balises[i];
      const trainX = i % 2 === 0 ? leadTrainX : westTrainX;
      const dist = Math.abs(trainX - b.x);
      const prox = dist < 8.5 ? 1 - dist / 8.5 : 0;
      const wave = 0.5 + 0.5 * Math.sin(director.baliseWavePhase - i * 0.72);

      let beamOpacity = 0.0;
      let capHex = 0xeab308;
      let beamHexCol = 0x38bdf8;

      if (director.phase === 'balise-handover') {
        beamOpacity = Math.max(prox * 0.62, wave * 0.42);
        capHex = 0xfbbf24;
        beamHexCol = prox > 0.25 ? 0x38bdf8 : 0xf59e0b;
      } else if (director.phase === 'auto-brake') {
        beamOpacity = Math.max(prox * 0.65, wave * 0.44);
        capHex = 0xef4444;
        beamHexCol = 0xef4444;
      } else if (director.phase === 'clear-block') {
        beamOpacity = Math.max(prox * 0.48, wave * 0.38);
        capHex = 0x22c55e;
        beamHexCol = 0x10b981;
      } else {
        beamOpacity = prox * 0.46 + wave * 0.08;
        capHex = prox > 0.2 ? 0x38bdf8 : 0xeab308;
        beamHexCol = 0x38bdf8;
      }

      this.tmpColor.setHex(capHex);
      b.capMat.color.copy(this.tmpColor);
      b.beamMat.color.setHex(beamHexCol);
      b.beamMat.opacity = beamOpacity;
      const visible = beamOpacity > 0.03;
      b.beamMesh.visible = visible;
      b.ringMesh.visible = visible;
      const pulseScale = 0.75 + wave * 0.42 + prox * 0.38;
      b.beamMesh.scale.set(pulseScale, 0.55 + beamOpacity * 0.75, pulseScale);
      b.ringMesh.scale.set(pulseScale * 1.15, pulseScale * 1.15, 1);
    }
  }

  public getDroneWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.drone.root.position);
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.consoleTexture?.dispose();
  }
}
