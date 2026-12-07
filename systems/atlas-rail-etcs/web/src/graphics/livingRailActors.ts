import * as THREE from 'three';
import {
  CATENARY_CONTACT_WIRE_Y,
  getRailPhaseSpec,
  writeDroneKinematics,
  type DroneKinematicsSnapshot,
  type RailActivityPhaseId,
  type RailDirectorState,
} from '../engine/railActivityDirector';
import type { DisposableRegistry } from './proceduralPbrFoundry';

export const SIGNAL_GANTRY_POS = { x: 6.75, y: 0.0, z: 5.5 } as const;
export const ACTIVE_BALISE_XS: readonly number[] = [-34, -18, -2, 6.75, 22, 38];

const RF_PULSE_RING_COUNT = 4;

interface LivingRailActorsMaterials {
  readonly concreteMat: THREE.MeshStandardMaterial;
  readonly steelMat: THREE.MeshStandardMaterial;
  readonly darkSteelMat: THREE.MeshStandardMaterial;
}

interface BaliseBeaconNode {
  readonly x: number;
  readonly trackZ: number;
  readonly isTrack1: boolean;
  readonly capMesh: THREE.Mesh;
  readonly capMat: THREE.MeshBasicMaterial;
  readonly ringMesh: THREE.Mesh;
  readonly beamMesh: THREE.Mesh;
  readonly beamMat: THREE.MeshBasicMaterial;
}

interface SignalGantryRigParts {
  readonly root: THREE.Group;
  readonly lampRedMat: THREE.MeshBasicMaterial;
  readonly lampAmberMat: THREE.MeshBasicMaterial;
  readonly lampGreenMat: THREE.MeshBasicMaterial;
  readonly lampHaloMat: THREE.MeshBasicMaterial;
  readonly lampHaloTrack1: THREE.Mesh;
  readonly lampHaloTrack2: THREE.Mesh;
  readonly towerBeaconMat: THREE.MeshBasicMaterial;
  readonly cabinetStatusMat: THREE.MeshBasicMaterial;
  readonly rfEmitterWorldPos: THREE.Vector3;
  readonly rfEmitterHead: THREE.Group;
  readonly rfBeamMesh: THREE.Mesh;
  readonly rfBeamMat: THREE.MeshBasicMaterial;
  readonly rfPulseRings: readonly THREE.Mesh[];
  readonly rfPulseMats: readonly THREE.MeshBasicMaterial[];
  readonly cabRecvHalo: THREE.Mesh;
  readonly cabRecvHaloMat: THREE.MeshBasicMaterial;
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
  readonly wireScanBarMesh: THREE.Mesh;
  readonly wireScanBarMat: THREE.MeshBasicMaterial;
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

interface GeometryPart {
  readonly geo: THREE.BufferGeometry;
  readonly pos?: readonly [number, number, number];
  readonly rot?: readonly [number, number, number];
}

/**
 * Merges static same-material sub-geometries at init time into 1 lean draw call (60 FPS SwiftShader parity).
 */
function mergeStaticParts(parts: readonly GeometryPart[]): THREE.BufferGeometry {
  const nonIndexed: THREE.BufferGeometry[] = [];
  let totalVerts = 0;

  for (let pIdx = 0; pIdx < parts.length; pIdx++) {
    const part = parts[pIdx];
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    if (part.rot) {
      g.rotateX(part.rot[0]);
      g.rotateY(part.rot[1]);
      g.rotateZ(part.rot[2]);
    }
    if (part.pos) {
      g.translate(part.pos[0], part.pos[1], part.pos[2]);
    }
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    totalVerts += g.getAttribute('position').count;
    nonIndexed.push(g);
    part.geo.dispose();
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (let i = 0; i < nonIndexed.length; i++) {
    const g = nonIndexed[i];
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let v = 0; v < pos.count; v++) {
      const i3 = (offset + v) * 3;
      const i2 = (offset + v) * 2;
      positions[i3] = pos.getX(v);
      positions[i3 + 1] = pos.getY(v);
      positions[i3 + 2] = pos.getZ(v);
      normals[i3] = norm ? norm.getX(v) : 0;
      normals[i3 + 1] = norm ? norm.getY(v) : 1;
      normals[i3 + 2] = norm ? norm.getZ(v) : 0;
      uvs[i2] = uv ? uv.getX(v) : 0;
      uvs[i2 + 1] = uv ? uv.getY(v) : 0;
    }
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return merged;
}

/**
 * Living World 3D Non-Human Interactive Railway Infrastructure for Atlas Rail ETCS:
 * - Articulated Swiss SBB Cantilever Signal & GSM-R / RBC Wayside Transponder Gantry grounded
 *   on a cantilevered concrete viaduct refuge deck: brushed-steel & Swiss-red lattice truss spanning
 *   both high-speed tracks, dual 3-aspect illuminated LED ETCS Signal Heads, high-contrast LED Speed
 *   Matrix Board, RBC-SBB-GOT-01 wayside interlocking cabinet with live braking-curve display,
 *   and GSM-R directional RF mast pulsing live Movement-Authority radio arcs straight into the
 *   passing Frecciarossa ETR 1000 cab roof.
 * - Track-Bed Golden Eurobalise Transponders (BG-764 directly beneath gantry + corridor beacons)
 *   firing golden-amber & cyan optical interrogation flashes as bullet trains pass overhead.
 * - Upgraded Alpine Catenary-Inspection Heli-Drone with ducted twin rotors sweeping its volumetric
 *   amber thermal/LiDAR scan cone directly along the 25 kV catenary contact wire & Frecciarossa pantograph.
 *
 * Strictly 0 point lights, standard PBR materials only, and 0 per-frame allocations!
 */
export class LivingRailActorsRig {
  public readonly group = new THREE.Group();
  public readonly clickableMeshes: THREE.Object3D[] = [];

  private readonly gantry: SignalGantryRigParts;
  private readonly drone: PatrolDroneRigParts;
  private readonly balises: BaliseBeaconNode[] = [];
  private readonly track1Z: number;
  private readonly track2Z: number;

  private readonly matrixCanvas: HTMLCanvasElement | null;
  private readonly matrixCtx: CanvasRenderingContext2D | null;
  private readonly matrixTexture: THREE.CanvasTexture | null;
  private readonly matrixScreenMat: THREE.MeshBasicMaterial;

  private readonly consoleCanvas: HTMLCanvasElement | null;
  private readonly consoleCtx: CanvasRenderingContext2D | null;
  private readonly consoleTexture: THREE.CanvasTexture | null;
  private readonly consoleScreenMat: THREE.MeshBasicMaterial;

  private lastRenderedPhase: RailActivityPhaseId | null = null;
  private lastScreenRedrawSec = -10;
  private isDisposed = false;

  // Pre-allocated scratch objects (0 allocations inside update()!)
  private readonly droneSnap: DroneKinematicsSnapshot = {
    x: -10.5,
    y: 10.95,
    z: 0.65,
    yaw: 0,
    pitch: 0,
    roll: 0,
    targetX: -10.5,
    targetY: CATENARY_CONTACT_WIRE_Y,
    targetZ: -2.35,
    rotorSpinRad: 0,
  };
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpDown = new THREE.Vector3(0, -1, 0);
  private readonly tmpFwd = new THREE.Vector3(0, 0, 1);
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
    this.track1Z = track1Z;
    this.track2Z = track2Z;

    // 1. Procedural CanvasTextures for (a) Overhead ETCS LED Aspect Matrix & (b) Wayside RBC Braking Curve Display
    if (typeof document !== 'undefined') {
      const mCanvas = document.createElement('canvas');
      mCanvas.width = 512;
      mCanvas.height = 256;
      this.matrixCanvas = mCanvas;
      this.matrixCtx = mCanvas.getContext('2d');
      const mTex = new THREE.CanvasTexture(mCanvas);
      mTex.colorSpace = THREE.SRGBColorSpace;
      mTex.minFilter = THREE.LinearFilter;
      mTex.magFilter = THREE.LinearFilter;
      mTex.generateMipmaps = false;
      this.matrixTexture = mTex;
      registry.track(mTex);
      this.matrixScreenMat = new THREE.MeshBasicMaterial({ map: mTex });

      const cCanvas = document.createElement('canvas');
      cCanvas.width = 512;
      cCanvas.height = 256;
      this.consoleCanvas = cCanvas;
      this.consoleCtx = cCanvas.getContext('2d');
      const cTex = new THREE.CanvasTexture(cCanvas);
      cTex.colorSpace = THREE.SRGBColorSpace;
      cTex.minFilter = THREE.LinearFilter;
      cTex.magFilter = THREE.LinearFilter;
      cTex.generateMipmaps = false;
      this.consoleTexture = cTex;
      registry.track(cTex);
      this.consoleScreenMat = new THREE.MeshBasicMaterial({ map: cTex });
    } else {
      this.matrixCanvas = null;
      this.matrixCtx = null;
      this.matrixTexture = null;
      this.matrixScreenMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });

      this.consoleCanvas = null;
      this.consoleCtx = null;
      this.consoleTexture = null;
      this.consoleScreenMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
    }

    // 2. Primary Non-Human Actor: Articulated Swiss SBB Cantilever Signal & GSM-R / RBC Wayside Transponder Gantry
    this.gantry = this.buildSwissSignalGantry(materials, track1Z, track2Z);
    this.group.add(
      this.gantry.root,
      this.gantry.rfBeamMesh,
      this.gantry.cabRecvHalo,
      ...this.gantry.rfPulseRings,
    );

    // 3. Secondary Non-Human Actor: Upgraded Alpine Catenary-Inspection Heli-Drone
    this.drone = this.buildCatenaryInspectionDrone(materials.darkSteelMat, materials.steelMat);
    this.group.add(this.drone.root, this.drone.targetRingMesh, this.drone.wireScanBarMesh);

    // 4. Track-Bed Golden Eurobalise Optical Interrogation Nodes (including twin BG-764 beneath gantry)
    this.buildActiveEurobalises(track1Z, track2Z);

    this.drawOverheadLedMatrix('cruise', 300, 0);
    this.drawWaysideRbcDisplay('cruise', 300, 0);
    scene.add(this.group);
  }

  private buildSwissSignalGantry(
    materials: LivingRailActorsMaterials,
    track1Z: number,
    track2Z: number,
  ): SignalGantryRigParts {
    const root = new THREE.Group();
    root.name = 'sbb-cantilever-signal-gantry';
    root.position.set(SIGNAL_GANTRY_POS.x, SIGNAL_GANTRY_POS.y, SIGNAL_GANTRY_POS.z);

    // Local Z coordinates matching world tracks relative to SIGNAL_GANTRY_POS.z (5.5)
    const t1LocalZ = track1Z - SIGNAL_GANTRY_POS.z; // -7.85
    const t2LocalZ = track2Z - SIGNAL_GANTRY_POS.z; // -3.15
    const midTracksZ = (t1LocalZ + t2LocalZ) * 0.5; // -5.50
    const towerX = -0.65;
    const towerZ = 0.88;

    const sbbRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.34,
      metalness: 0.16,
    });
    const swissWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.32,
      metalness: 0.08,
    });

    // --- 1. Merged Cantilevered Concrete Viaduct Refuge Deck & Under-Deck Haunch Corbels (1 draw call!) ---
    const concreteParts: GeometryPart[] = [
      // Main wayside refuge slab flush with viaduct curb (y = -0.52 .. +0.08)
      { geo: new THREE.BoxGeometry(4.9, 0.6, 2.55), pos: [0.15, -0.22, 1.0] },
      // Heavy sloped concrete haunch corbel brackets anchoring solidly into viaduct spandrel wall
      { geo: new THREE.BoxGeometry(0.68, 2.15, 2.05), pos: [-1.55, -1.32, 0.62], rot: [0.44, 0, 0] },
      { geo: new THREE.BoxGeometry(0.68, 2.15, 2.05), pos: [0.15, -1.32, 0.62], rot: [0.44, 0, 0] },
      { geo: new THREE.BoxGeometry(0.68, 2.15, 2.05), pos: [1.85, -1.32, 0.62], rot: [0.44, 0, 0] },
      // Rear structural tie-in beam flush against viaduct parapet face
      { geo: new THREE.BoxGeometry(5.1, 1.85, 0.45), pos: [0.15, -1.15, -0.18] },
      // Reinforced concrete plinth pad under lattice tower baseplate
      { geo: new THREE.BoxGeometry(1.56, 0.24, 1.56), pos: [towerX, 0.14, towerZ] },
    ];
    const concreteMesh = new THREE.Mesh(mergeStaticParts(concreteParts), materials.concreteMat);
    concreteMesh.castShadow = true;
    concreteMesh.receiveShadow = true;
    concreteMesh.userData.entityId = 'etcs-signal-gantry';
    concreteMesh.userData.ignoreSightline = true;
    this.clickableMeshes.push(concreteMesh);
    root.add(concreteMesh);

    // --- 2. Merged Brushed-Steel Lattice Tower, Cantilever Signal Bridge, Guardrails & GSM-R Spire (1 draw call!) ---
    const steelParts: GeometryPart[] = [];

    // Vertical open-lattice tower: 4 corner H-chords (y = 0.24 .. 9.65)
    const colH = 9.42;
    const colCy = 0.24 + colH * 0.5;
    const halfCol = 0.48;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        steelParts.push({
          geo: new THREE.BoxGeometry(0.14, colH, 0.14),
          pos: [towerX + sx * halfCol, colCy, towerZ + sz * halfCol],
        });
      }
    }
    // Horizontal collar rings & crisp diagonal lattice braces up the vertical tower
    for (let bay = 0; bay < 6; bay++) {
      const y0 = 0.55 + bay * 1.48;
      const yMid = y0 + 0.74;
      const diagLen = Math.hypot(halfCol * 2, 1.48);
      const diagTilt = Math.atan2(halfCol * 2, 1.48);
      // Horizontal perimeter girts
      steelParts.push(
        { geo: new THREE.BoxGeometry(1.06, 0.08, 0.08), pos: [towerX, y0, towerZ + halfCol] },
        { geo: new THREE.BoxGeometry(1.06, 0.08, 0.08), pos: [towerX, y0, towerZ - halfCol] },
        { geo: new THREE.BoxGeometry(0.08, 0.08, 1.06), pos: [towerX - halfCol, y0, towerZ] },
        { geo: new THREE.BoxGeometry(0.08, 0.08, 1.06), pos: [towerX + halfCol, y0, towerZ] },
      );
      // Alternating diagonal lattice web braces on all 4 tower sides
      const dir = bay % 2 === 0 ? 1 : -1;
      steelParts.push(
        { geo: new THREE.BoxGeometry(0.06, diagLen, 0.06), pos: [towerX, yMid, towerZ + halfCol], rot: [0, 0, dir * diagTilt] },
        { geo: new THREE.BoxGeometry(0.06, diagLen, 0.06), pos: [towerX, yMid, towerZ - halfCol], rot: [0, 0, -dir * diagTilt] },
        { geo: new THREE.BoxGeometry(0.06, diagLen, 0.06), pos: [towerX - halfCol, yMid, towerZ], rot: [dir * diagTilt, 0, 0] },
        { geo: new THREE.BoxGeometry(0.06, diagLen, 0.06), pos: [towerX + halfCol, yMid, towerZ], rot: [-dir * diagTilt, 0, 0] },
      );
    }

    // Horizontal cantilever signal truss spanning NORTH across Track 2 & Track 1 (lz = +1.35 .. -9.45, ly = 8.15 .. 9.35)
    const spanStartZ = towerZ + 0.52;
    const spanEndZ = t1LocalZ - 1.6;
    const spanLen = spanStartZ - spanEndZ;
    const spanCz = (spanStartZ + spanEndZ) * 0.5;
    const botY = 8.15;
    const topY = 9.35;
    const halfW = 0.50;

    // 4 continuous horizontal cantilever main chords
    for (const sx of [-1, 1]) {
      steelParts.push(
        { geo: new THREE.BoxGeometry(0.14, 0.14, spanLen), pos: [towerX + sx * halfW, botY, spanCz] },
        { geo: new THREE.BoxGeometry(0.14, 0.14, spanLen), pos: [towerX + sx * halfW, topY, spanCz] },
      );
    }
    // Triangulated truss web bays along cantilever span
    const trussBays = 8;
    const bayStepZ = spanLen / trussBays;
    const webDiagLen = Math.hypot(bayStepZ, topY - botY);
    const webDiagAngle = Math.atan2(bayStepZ, topY - botY);
    for (let b = 0; b <= trussBays; b++) {
      const bz = spanStartZ - b * bayStepZ;
      steelParts.push(
        { geo: new THREE.BoxGeometry(1.12, 0.09, 0.09), pos: [towerX, botY, bz] },
        { geo: new THREE.BoxGeometry(1.12, 0.09, 0.09), pos: [towerX, topY, bz] },
        { geo: new THREE.BoxGeometry(0.08, topY - botY, 0.08), pos: [towerX - halfW, (botY + topY) * 0.5, bz] },
        { geo: new THREE.BoxGeometry(0.08, topY - botY, 0.08), pos: [towerX + halfW, (botY + topY) * 0.5, bz] },
      );
      if (b < trussBays) {
        const bzMid = bz - bayStepZ * 0.5;
        const dir = b % 2 === 0 ? 1 : -1;
        steelParts.push(
          { geo: new THREE.BoxGeometry(0.065, webDiagLen, 0.065), pos: [towerX - halfW, (botY + topY) * 0.5, bzMid], rot: [dir * webDiagAngle, 0, 0] },
          { geo: new THREE.BoxGeometry(0.065, webDiagLen, 0.065), pos: [towerX + halfW, (botY + topY) * 0.5, bzMid], rot: [-dir * webDiagAngle, 0, 0] },
        );
      }
    }

    // Heavy diagonal knee-brace struts tying tower (y=5.65) to cantilever underside (y=8.15, z=-2.15)
    for (const sx of [-1, 1]) {
      steelParts.push({
        geo: new THREE.BoxGeometry(0.14, 3.65, 0.14),
        pos: [towerX + sx * 0.44, 6.88, towerZ - 1.55],
        rot: [0.80, 0, 0],
      });
    }

    // Top maintenance catwalk railing atop cantilever bridge (ly = 9.35 .. 10.2)
    steelParts.push(
      { geo: new THREE.BoxGeometry(0.06, 0.06, spanLen), pos: [towerX + halfW, 10.18, spanCz] },
      { geo: new THREE.BoxGeometry(0.06, 0.06, spanLen), pos: [towerX - halfW, 10.18, spanCz] },
    );
    for (let r = 0; r <= 6; r++) {
      const rz = spanStartZ - (r / 6) * spanLen;
      steelParts.push(
        { geo: new THREE.BoxGeometry(0.055, 0.86, 0.055), pos: [towerX + halfW, 9.76, rz] },
        { geo: new THREE.BoxGeometry(0.055, 0.86, 0.055), pos: [towerX - halfW, 9.76, rz] },
      );
    }

    // Wayside concrete refuge deck safety guardrails (south, east & west edges)
    const railPosts: ReadonlyArray<readonly [number, number]> = [
      [-2.2, 2.18],
      [-0.65, 2.18],
      [0.95, 2.18],
      [2.5, 2.18],
      [2.5, 1.0],
      [2.5, -0.15],
      [-2.2, 1.0],
      [-2.2, -0.15],
    ];
    for (let i = 0; i < railPosts.length; i++) {
      steelParts.push({
        geo: new THREE.BoxGeometry(0.07, 1.08, 0.07),
        pos: [railPosts[i][0], 0.62, railPosts[i][1]],
      });
    }
    steelParts.push(
      { geo: new THREE.BoxGeometry(4.76, 0.065, 0.065), pos: [0.15, 1.14, 2.18] },
      { geo: new THREE.BoxGeometry(4.76, 0.045, 0.045), pos: [0.15, 0.64, 2.18] },
      { geo: new THREE.BoxGeometry(0.065, 0.065, 2.4), pos: [2.5, 1.14, 1.01] },
      { geo: new THREE.BoxGeometry(0.065, 0.065, 2.4), pos: [-2.2, 1.14, 1.01] },
    );

    // Tapered GSM-R / RBC Telemetry Spire rising atop vertical tower (y = 9.65 .. 13.4) + directional microwave dish
    steelParts.push(
      { geo: new THREE.CylinderGeometry(0.085, 0.155, 3.75, 10), pos: [towerX, 11.52, towerZ] },
      // Cross-arm mounting booms for GSM-R 3-sector panel antennas
      { geo: new THREE.BoxGeometry(1.15, 0.08, 0.08), pos: [towerX, 12.15, towerZ] },
      { geo: new THREE.BoxGeometry(0.08, 0.08, 1.15), pos: [towerX, 12.15, towerZ] },
      // RBC directional microwave relay dish aimed toward Gotthard Portal (+X)
      { geo: new THREE.CylinderGeometry(0.46, 0.14, 0.22, 14), pos: [towerX + 0.34, 10.85, towerZ], rot: [0, 0, -Math.PI * 0.5] },
      // Fiber-optic stainless conduit bridge from RBC cabinet to gantry tower
      { geo: new THREE.CylinderGeometry(0.065, 0.065, 1.85, 8), pos: [0.22, 0.55, 0.88], rot: [0, 0, Math.PI * 0.5] },
      { geo: new THREE.CylinderGeometry(0.055, 0.055, 1.85, 8), pos: [0.22, 0.36, 0.88], rot: [0, 0, Math.PI * 0.5] },
    );

    const steelTrussMesh = new THREE.Mesh(mergeStaticParts(steelParts), materials.steelMat);
    steelTrussMesh.castShadow = true;
    steelTrussMesh.receiveShadow = true;
    steelTrussMesh.userData.entityId = 'etcs-signal-gantry';
    steelTrussMesh.userData.ignoreSightline = true;
    this.clickableMeshes.push(steelTrussMesh);
    root.add(steelTrussMesh);

    // --- 3. Merged Dark Anodized Signal Heads, Anti-Glare Visors, LED Matrix Housing, GSM-R Panels & RBC Cabinet (1 draw call!) ---
    const darkParts: GeometryPart[] = [];
    const sigFaceX = towerX - 0.66; // -1.31 local X (facing -X oncoming Track 1 & hero camera)

    // Track 1 & Track 2 ETCS 3-Aspect Signal Head housings + deep circular anti-glare hoods
    for (const tz of [t1LocalZ, t2LocalZ]) {
      // Main dark signal head body (y = 6.95 .. 8.85, strictly clear of 6.38 m messenger wire!)
      darkParts.push(
        { geo: new THREE.BoxGeometry(0.48, 1.92, 1.06), pos: [sigFaceX + 0.14, 7.9, tz] },
        // Mounting yoke brackets connecting signal head up into cantilever bottom chord
        { geo: new THREE.BoxGeometry(0.18, 0.42, 0.18), pos: [sigFaceX + 0.38, 8.75, tz - 0.34] },
        { geo: new THREE.BoxGeometry(0.18, 0.42, 0.18), pos: [sigFaceX + 0.38, 8.75, tz + 0.34] },
      );
      // 3 deep circular anti-glare sun visors per signal head (top Red, mid Amber, bottom Green)
      for (const ly of [8.44, 7.9, 7.36]) {
        darkParts.push({
          geo: new THREE.CylinderGeometry(0.24, 0.24, 0.32, 12, 1, true),
          pos: [sigFaceX - 0.22, ly, tz],
          rot: [0, 0, Math.PI * 0.5],
        });
      }
    }

    // Central Overhead LED ETCS Speed & Aspect Matrix Cabinet (between Track 1 & Track 2, lz = midTracksZ)
    darkParts.push({
      geo: new THREE.BoxGeometry(0.42, 1.44, 2.86),
      pos: [sigFaceX + 0.16, 8.15, midTracksZ],
    });

    // GSM-R 3-Sector Vertical RF Antenna Panels atop mast
    darkParts.push(
      { geo: new THREE.BoxGeometry(0.16, 1.28, 0.32), pos: [towerX - 0.58, 12.15, towerZ] },
      { geo: new THREE.BoxGeometry(0.16, 1.28, 0.32), pos: [towerX + 0.58, 12.15, towerZ] },
      { geo: new THREE.BoxGeometry(0.32, 1.28, 0.16), pos: [towerX, 12.15, towerZ - 0.58] },
      { geo: new THREE.BoxGeometry(0.32, 1.28, 0.16), pos: [towerX, 12.15, towerZ + 0.58] },
    );

    // Wayside RBC-SBB-GOT-01 Weatherproof Interlocking Cabinet seated on refuge deck (angled toward hero camera!)
    const cabX = 1.28;
    const cabZ = 0.88;
    const cabYaw = -0.54;
    darkParts.push(
      { geo: new THREE.BoxGeometry(1.72, 2.26, 0.98), pos: [cabX, 1.21, cabZ], rot: [0, cabYaw, 0] },
      // Sloped Alpine snow-shedding weather roof cap
      { geo: new THREE.BoxGeometry(1.88, 0.16, 1.18), pos: [cabX, 2.38, cabZ], rot: [0.14, cabYaw, 0] },
      // Base steel plinth skirt
      { geo: new THREE.BoxGeometry(1.80, 0.18, 1.06), pos: [cabX, 0.17, cabZ], rot: [0, cabYaw, 0] },
    );

    const darkHousingMesh = new THREE.Mesh(mergeStaticParts(darkParts), materials.darkSteelMat);
    darkHousingMesh.castShadow = true;
    darkHousingMesh.receiveShadow = true;
    darkHousingMesh.userData.entityId = 'etcs-signal-gantry';
    darkHousingMesh.userData.ignoreSightline = true;
    this.clickableMeshes.push(darkHousingMesh);
    root.add(darkHousingMesh);

    // --- 4. Merged Swiss SBB Red Architectural Accents, Signal Mastschild & Crest Plate (1 draw call!) ---
    const redParts: GeometryPart[] = [
      // Crisp Swiss SBB Red perimeter trim band wrapping wayside concrete refuge deck
      { geo: new THREE.BoxGeometry(4.98, 0.16, 2.62), pos: [0.15, -0.02, 1.0] },
      // Swiss SBB Red cantilever upper chord accent fascia & north end-cap
      { geo: new THREE.BoxGeometry(0.18, 0.22, spanLen + 0.1), pos: [towerX - halfW - 0.04, topY + 0.04, spanCz] },
      { geo: new THREE.BoxGeometry(1.22, 1.32, 0.16), pos: [towerX, (botY + topY) * 0.5, spanEndZ - 0.06] },
      // Iconic Swiss SBB vertical Red-White-Red Signal Mastschild cleanly on tower west (-X) face
      { geo: new THREE.BoxGeometry(0.08, 2.75, 0.52), pos: [towerX - halfCol - 0.06, 4.1, towerZ] },
      // Single clean Swiss SBB Red-Cross emblem plaque on south (+Z) face of tower (no duplicate corner squares!)
      { geo: new THREE.BoxGeometry(0.92, 0.92, 0.10), pos: [towerX, 6.55, towerZ + halfCol + 0.06] },
    ];
    const redTrimMesh = new THREE.Mesh(mergeStaticParts(redParts), sbbRedMat);
    redTrimMesh.userData.entityId = 'etcs-signal-gantry';
    redTrimMesh.userData.ignoreSightline = true;
    this.clickableMeshes.push(redTrimMesh);
    root.add(redTrimMesh);

    // --- 5. Merged Swiss White Perimeter Target Borders, Mastschild Stripe & Swiss Cross (1 draw call!) ---
    const whiteParts: GeometryPart[] = [
      // White perimeter target frames around Track 1 & Track 2 ETCS Aspect Signal Heads
      { geo: new THREE.BoxGeometry(0.06, 2.08, 1.22), pos: [sigFaceX - 0.04, 7.9, t1LocalZ] },
      { geo: new THREE.BoxGeometry(0.06, 2.08, 1.22), pos: [sigFaceX - 0.04, 7.9, t2LocalZ] },
      // White horizontal bar interrupting the Swiss Red Mastschild (authentic Red-White-Red SBB marking)
      { geo: new THREE.BoxGeometry(0.10, 0.92, 0.54), pos: [towerX - halfCol - 0.07, 4.1, towerZ] },
      // Crisp White Swiss cross on the single tower SBB crest plaque
      { geo: new THREE.BoxGeometry(0.58, 0.19, 0.12), pos: [towerX, 6.55, towerZ + halfCol + 0.08] },
      { geo: new THREE.BoxGeometry(0.19, 0.58, 0.12), pos: [towerX, 6.55, towerZ + halfCol + 0.08] },
    ];
    const whiteFrameMesh = new THREE.Mesh(mergeStaticParts(whiteParts), swissWhiteMat);
    whiteFrameMesh.userData.ignoreSightline = true;
    root.add(whiteFrameMesh);

    // --- 6. Dynamic High-Contrast 3-Aspect LED Optical Signal Lenses & Illuminated Matrices ---
    const lampRedMat = new THREE.MeshBasicMaterial({ color: 0x221014 });
    const lampAmberMat = new THREE.MeshBasicMaterial({ color: 0x261d0f });
    const lampGreenMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const lampHaloMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Dark recessed backing plates inside white borders so active lenses pop at 100% contrast
    const lensBackGeo = new THREE.BoxGeometry(0.08, 1.94, 1.08);
    const lensBackMat = new THREE.MeshBasicMaterial({ color: 0x090f19 });
    const lensGeo = new THREE.CircleGeometry(0.21, 16);
    lensGeo.rotateY(-Math.PI * 0.5);
    const rearLensGeo = new THREE.CircleGeometry(0.19, 14);
    rearLensGeo.rotateY(Math.PI * 0.5);
    const haloGeo = new THREE.RingGeometry(0.23, 0.40, 20);
    haloGeo.rotateY(-Math.PI * 0.5);

    const buildSignalOptics = (tz: number, includeEastRear: boolean): THREE.Mesh => {
      const back = new THREE.Mesh(lensBackGeo, lensBackMat);
      back.position.set(sigFaceX - 0.06, 7.9, tz);
      back.userData.ignoreSightline = true;
      root.add(back);

      const redLens = new THREE.Mesh(lensGeo, lampRedMat);
      redLens.position.set(sigFaceX - 0.14, 8.44, tz);
      const amberLens = new THREE.Mesh(lensGeo, lampAmberMat);
      amberLens.position.set(sigFaceX - 0.14, 7.90, tz);
      const greenLens = new THREE.Mesh(lensGeo, lampGreenMat);
      greenLens.position.set(sigFaceX - 0.14, 7.36, tz);

      const halo = new THREE.Mesh(haloGeo, lampHaloMat);
      halo.position.set(sigFaceX - 0.165, 7.36, tz);
      halo.userData.ignoreSightline = true;
      root.add(redLens, amberLens, greenLens, halo);

      if (includeEastRear) {
        const rearRed = new THREE.Mesh(rearLensGeo, lampRedMat);
        rearRed.position.set(sigFaceX + 0.42, 8.44, tz);
        const rearAmber = new THREE.Mesh(rearLensGeo, lampAmberMat);
        rearAmber.position.set(sigFaceX + 0.42, 7.90, tz);
        const rearGreen = new THREE.Mesh(rearLensGeo, lampGreenMat);
        rearGreen.position.set(sigFaceX + 0.42, 7.36, tz);
        root.add(rearRed, rearAmber, rearGreen);
      }

      return halo;
    };

    const lampHaloTrack1 = buildSignalOptics(t1LocalZ, false);
    const lampHaloTrack2 = buildSignalOptics(t2LocalZ, true);

    // Overhead Illuminated LED ETCS Speed & Aspect Matrix Screen (proud by 0.06m to prevent any z-fighting!)
    const matrixPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.68, 1.28), this.matrixScreenMat);
    matrixPlane.rotation.y = -Math.PI * 0.5;
    matrixPlane.position.set(sigFaceX - 0.11, 8.15, midTracksZ);
    matrixPlane.userData.ignoreSightline = true;
    root.add(matrixPlane);

    // Wayside RBC Interlocking Cabinet Illuminated Braking-Curve Screen + Status LED Bar
    const cabScreenGroup = new THREE.Group();
    cabScreenGroup.position.set(cabX, 1.48, cabZ);
    cabScreenGroup.rotation.y = cabYaw;

    const rbcScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.74), this.consoleScreenMat);
    rbcScreenMesh.position.set(0, 0.16, 0.505);
    rbcScreenMesh.userData.ignoreSightline = true;

    const cabinetStatusMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const statusBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.075, 0.04), cabinetStatusMat);
    statusBar.position.set(0, -0.34, 0.505);
    statusBar.userData.ignoreSightline = true;

    cabScreenGroup.add(rbcScreenMesh, statusBar);
    root.add(cabScreenGroup);

    // 360-degree ETCS Aspect Beacon Ring atop GSM-R Spire (zero PointLights!)
    const towerBeaconMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const beaconRing = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.34, 14), towerBeaconMat);
    beaconRing.position.set(towerX, 13.52, towerZ);
    beaconRing.userData.ignoreSightline = true;
    root.add(beaconRing);

    // --- 7. Articulated GSM-R Directional RF Emitter Head + Live Movement-Authority Radio Arcs ---
    const rfEmitterHead = new THREE.Group();
    rfEmitterHead.position.set(towerX, 11.45, towerZ);
    const rfPod = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), materials.darkSteelMat);
    const rfAperture = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.10, 0.24, 12), materials.steelMat);
    rfAperture.rotation.x = Math.PI * 0.5;
    rfAperture.position.set(0, 0, 0.24);
    const rfEmitterLed = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), towerBeaconMat);
    rfEmitterLed.position.set(0, 0, 0.365);
    rfEmitterHead.add(rfPod, rfAperture, rfEmitterLed);
    root.add(rfEmitterHead);

    const rfEmitterWorldPos = new THREE.Vector3(
      SIGNAL_GANTRY_POS.x + towerX,
      SIGNAL_GANTRY_POS.y + 11.45,
      SIGNAL_GANTRY_POS.z + towerZ,
    );

    // Translucent additive GSM-R carrier cone (narrow 0.14m at emitter z=0, fans to 0.86m at cab roof z=1!)
    const rfBeamGeo = new THREE.CylinderGeometry(0.86, 0.14, 1.0, 12, 1, true);
    rfBeamGeo.rotateX(Math.PI * 0.5);
    rfBeamGeo.translate(0, 0, 0.5);
    const rfBeamMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const rfBeamMesh = new THREE.Mesh(rfBeamGeo, rfBeamMat);
    rfBeamMesh.position.copy(rfEmitterWorldPos);
    rfBeamMesh.userData.ignoreSightline = true;

    // 4 animated concentric RF Movement-Authority pulse rings traveling from GSM-R mast to Frecciarossa cab roof
    const rfPulseGeo = new THREE.TorusGeometry(0.75, 0.055, 8, 22);
    const rfPulseRings: THREE.Mesh[] = [];
    const rfPulseMats: THREE.MeshBasicMaterial[] = [];
    for (let i = 0; i < RF_PULSE_RING_COUNT; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pMesh = new THREE.Mesh(rfPulseGeo, pMat);
      pMesh.userData.ignoreSightline = true;
      rfPulseRings.push(pMesh);
      rfPulseMats.push(pMat);
    }

    // Cab-roof GSM-R reception halo riding atop active Frecciarossa bullet train roof
    const cabHaloGeo = new THREE.RingGeometry(0.65, 1.15, 22);
    cabHaloGeo.rotateX(-Math.PI * 0.5);
    const cabRecvHaloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cabRecvHalo = new THREE.Mesh(cabHaloGeo, cabRecvHaloMat);
    cabRecvHalo.position.set(0, 3.82, track1Z);
    cabRecvHalo.userData.ignoreSightline = true;

    return {
      root,
      lampRedMat,
      lampAmberMat,
      lampGreenMat,
      lampHaloMat,
      lampHaloTrack1,
      lampHaloTrack2,
      towerBeaconMat,
      cabinetStatusMat,
      rfEmitterWorldPos,
      rfEmitterHead,
      rfBeamMesh,
      rfBeamMat,
      rfPulseRings,
      rfPulseMats,
      cabRecvHalo,
      cabRecvHaloMat,
    };
  }

  private buildCatenaryInspectionDrone(
    darkSteelMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
  ): PatrolDroneRigParts {
    const root = new THREE.Group();
    root.name = 'alpine-catenary-heli-drone';
    root.position.set(-10.5, 10.95, 0.65);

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
    const statusLedMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    // Aerodynamic Swiss Alpine Catenary-Inspection Heli-Drone fuselage (~3.0 m wingspan)
    const fuselage = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 12), whiteBodyMat);
    fuselage.scale.set(0.84, 0.50, 1.78);
    fuselage.castShadow = true;
    fuselage.userData.entityId = 'alpine-patrol-drone';
    fuselage.userData.ignoreSightline = true;
    this.clickableMeshes.push(fuselage);

    // Merged Swiss SBB red aerodynamic dorsal stripe, vertical tail fin & twin wingtip winglets (1 draw call!)
    const redTrimGeo = mergeStaticParts([
      { geo: new THREE.BoxGeometry(1.08, 0.14, 1.42), pos: [0, 0.14, -0.05] },
      { geo: new THREE.BoxGeometry(0.08, 0.60, 0.72), pos: [0, 0.28, -1.16], rot: [-0.28, 0, 0] },
      { geo: new THREE.BoxGeometry(0.07, 0.38, 0.42), pos: [-1.62, 0.24, 0.05], rot: [0, 0, 0.18] },
      { geo: new THREE.BoxGeometry(0.07, 0.38, 0.42), pos: [1.62, 0.24, 0.05], rot: [0, 0, -0.18] },
    ]);
    const redTrimMesh = new THREE.Mesh(redTrimGeo, redAccentMat);
    redTrimMesh.userData.entityId = 'alpine-patrol-drone';
    redTrimMesh.userData.ignoreSightline = true;
    this.clickableMeshes.push(redTrimMesh);

    // Merged carbon cross-boom, twin ducted rotor shrouds, front optical visor, twin landing skids & top RTK dome (1 draw call!)
    const shroudGeo = new THREE.TorusGeometry(0.84, 0.065, 8, 20);
    shroudGeo.rotateX(Math.PI * 0.5);
    const carbonFrameGeo = mergeStaticParts([
      { geo: new THREE.BoxGeometry(3.05, 0.11, 0.24), pos: [0, 0.16, 0.05] },
      { geo: shroudGeo.clone(), pos: [-1.38, 0.34, 0.05] },
      { geo: shroudGeo, pos: [1.38, 0.34, 0.05] },
      { geo: new THREE.SphereGeometry(0.42, 12, 10), pos: [0, 0.04, 0.78] },
      // Twin landing skids + vertical struts
      { geo: new THREE.CylinderGeometry(0.035, 0.035, 1.48, 8), pos: [-0.52, -0.46, 0.04], rot: [Math.PI * 0.5, 0, 0] },
      { geo: new THREE.CylinderGeometry(0.035, 0.035, 1.48, 8), pos: [0.52, -0.46, 0.04], rot: [Math.PI * 0.5, 0, 0] },
      { geo: new THREE.BoxGeometry(0.05, 0.32, 0.06), pos: [-0.46, -0.32, 0.35], rot: [0, 0, -0.22] },
      { geo: new THREE.BoxGeometry(0.05, 0.32, 0.06), pos: [-0.46, -0.32, -0.35], rot: [0, 0, -0.22] },
      { geo: new THREE.BoxGeometry(0.05, 0.32, 0.06), pos: [0.46, -0.32, 0.35], rot: [0, 0, 0.22] },
      { geo: new THREE.BoxGeometry(0.05, 0.32, 0.06), pos: [0.46, -0.32, -0.35], rot: [0, 0, 0.22] },
      // Top RTK/GNSS positioning mast
      { geo: new THREE.CylinderGeometry(0.12, 0.09, 0.20, 10), pos: [0, 0.44, -0.18] },
    ]);
    const carbonFrameMesh = new THREE.Mesh(carbonFrameGeo, darkSteelMat);
    carbonFrameMesh.userData.ignoreSightline = true;

    const ledStripL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.20), statusLedMat);
    ledStripL.position.set(-1.54, 0.16, 0.05);
    const ledStripR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.20), statusLedMat);
    ledStripR.position.set(1.54, 0.16, 0.05);

    root.add(fuselage, redTrimMesh, carbonFrameMesh, ledStripL, ledStripR);

    // Twin spinning counter-rotating rotors inside ducted shrouds
    const buildRotor = (xPos: number): THREE.Group => {
      const rGroup = new THREE.Group();
      rGroup.position.set(xPos, 0.34, 0.05);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 10), steelMat);
      const bladeA = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.024, 0.10), darkSteelMat);
      bladeA.position.y = 0.05;
      const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.024, 1.48), darkSteelMat);
      bladeB.position.y = 0.05;
      const blurDisc = new THREE.Mesh(new THREE.CircleGeometry(0.76, 18), rotorDiscMat);
      blurDisc.rotation.x = -Math.PI * 0.5;
      blurDisc.position.y = 0.055;
      rGroup.add(hub, bladeA, bladeB, blurDisc);
      root.add(rGroup);
      return rGroup;
    };

    const leftRotor = buildRotor(-1.38);
    const rightRotor = buildRotor(1.38);

    // Articulated underside dual-lens Thermal/LiDAR gimbal & volumetric amber scan cone
    const gimbalPivot = new THREE.Group();
    gimbalPivot.position.set(0, -0.36, 0.28);
    const gimbalPod = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), darkSteelMat);
    const thermalLens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 12), statusLedMat);
    thermalLens.position.set(-0.08, -0.18, 0.04);
    const lidarLens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.10, 12), steelMat);
    lidarLens.position.set(0.10, -0.18, 0.04);
    gimbalPivot.add(gimbalPod, thermalLens, lidarLens);

    // Open translucent volumetric amber thermal/LiDAR precision scan cone (apex at 0, extends to y = -1)
    const coneGeo = new THREE.ConeGeometry(1.48, 1.0, 18, 1, true);
    coneGeo.translate(0, -0.5, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beamMesh = new THREE.Mesh(coneGeo, beamMat);
    beamMesh.userData.ignoreSightline = true;
    gimbalPivot.add(beamMesh);
    root.add(gimbalPivot);

    // Glowing LiDAR scan target halo tracking the 25 kV catenary wire & Frecciarossa pantograph (y = 5.35 m)
    const targetRingGeo = new THREE.RingGeometry(0.95, 1.65, 24);
    targetRingGeo.rotateX(-Math.PI * 0.5);
    const targetRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const targetRingMesh = new THREE.Mesh(targetRingGeo, targetRingMat);
    targetRingMesh.position.set(-10.5, CATENARY_CONTACT_WIRE_Y, -2.35);
    targetRingMesh.userData.ignoreSightline = true;

    // Illuminated thermal scan bar tracing right along the 25 kV catenary contact wire
    const wireScanBarMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const wireScanBarMesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.18), wireScanBarMat);
    wireScanBarMesh.position.set(-10.5, CATENARY_CONTACT_WIRE_Y, -2.35);
    wireScanBarMesh.userData.ignoreSightline = true;

    return {
      root,
      leftRotor,
      rightRotor,
      gimbalPivot,
      beamMesh,
      beamMat,
      targetRingMesh,
      targetRingMat,
      wireScanBarMesh,
      wireScanBarMat,
      statusLedMat,
    };
  }

  private buildActiveEurobalises(track1Z: number, track2Z: number): void {
    const capGeo = new THREE.BoxGeometry(0.84, 0.16, 0.60);
    const ringGeo = new THREE.TorusGeometry(1.05, 0.085, 8, 22);
    ringGeo.rotateX(Math.PI * 0.5);
    const beamGeo = new THREE.CylinderGeometry(0.22, 0.62, 2.85, 12, 1, true);
    beamGeo.translate(0, 1.425, 0);

    const specs: Array<{ x: number; trackZ: number; isTrack1: boolean }> = [];
    for (let i = 0; i < ACTIVE_BALISE_XS.length; i++) {
      const bx = ACTIVE_BALISE_XS[i];
      if (Math.abs(bx - SIGNAL_GANTRY_POS.x) < 0.01) {
        // Twin hero BG-764 Eurobalises directly underneath the SBB Cantilever Signal Gantry on BOTH tracks!
        specs.push({ x: bx, trackZ: track1Z, isTrack1: true });
        specs.push({ x: bx, trackZ: track2Z, isTrack1: false });
      } else {
        const isTrack1 = i % 2 === 0;
        specs.push({ x: bx, trackZ: isTrack1 ? track1Z : track2Z, isTrack1 });
      }
    }

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const capMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.position.set(sp.x, 0.12, sp.trackZ);
      capMesh.userData.ignoreSightline = true;

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ringMesh = new THREE.Mesh(ringGeo, beamMat);
      ringMesh.position.set(sp.x, 0.22, sp.trackZ);
      ringMesh.userData.ignoreSightline = true;

      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.set(sp.x, 0.16, sp.trackZ);
      beamMesh.userData.ignoreSightline = true;

      this.group.add(capMesh, ringMesh, beamMesh);
      this.balises.push({
        x: sp.x,
        trackZ: sp.trackZ,
        isTrack1: sp.isTrack1,
        capMesh,
        capMat,
        ringMesh,
        beamMesh,
        beamMat,
      });
    }
  }

  private drawOverheadLedMatrix(
    phase: RailActivityPhaseId,
    cruiseSpeedKmh: number,
    elapsedSec: number,
  ): void {
    const ctx = this.matrixCtx;
    const canvas = this.matrixCanvas;
    if (!ctx || !canvas || !this.matrixTexture) return;

    const spec = getRailPhaseSpec(phase);
    const w = canvas.width;
    const h = canvas.height;
    const accentHex =
      phase === 'auto-brake'
        ? '#ef4444'
        : phase === 'balise-handover'
          ? '#f59e0b'
          : '#10b981';

    // Deep matte-black Swiss LED matrix housing (clean crisp contrast without moire grid lines)
    ctx.fillStyle = '#040914';
    ctx.fillRect(0, 0, w, h);

    // Top high-contrast Swiss ETCS aspect status bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, w, 48);
    ctx.fillStyle = '#040812';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('SBB ETCS L3 · RBC-GOT-01', 18, 34);
    ctx.fillText(`P${spec.code}`, w - 66, 34);

    // Huge bold illuminated LED speed / aspect readout (ultra-legible from Viaduct & Cab POV!)
    const dynamicSpeed =
      phase === 'cruise'
        ? `${Math.round(cruiseSpeedKmh)} KM/H`
        : spec.gantryAspectLabel;
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 94px monospace';
    ctx.fillText(dynamicSpeed, 18, 152);

    // Glowing GSM-R signal bars on right side
    const barActive = 3 + Math.floor((Math.sin(elapsedSec * 4.0) + 1) * 1.1);
    for (let b = 0; b < 4; b++) {
      const bh = 24 + b * 15;
      ctx.fillStyle = b < barActive ? '#38bdf8' : 'rgba(56, 189, 248, 0.22)';
      ctx.fillRect(w - 86 + b * 18, 152 - bh, 12, bh);
    }

    // Bottom ETCS sub-status ticker
    ctx.fillStyle = '#0d1b2f';
    ctx.fillRect(14, 178, w - 28, 62);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 178, w - 28, 62);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(spec.gantrySubLabel, 26, 220);

    this.matrixTexture.needsUpdate = true;
  }

  private drawWaysideRbcDisplay(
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

    ctx.fillStyle = '#071529';
    ctx.fillRect(0, 0, w, h);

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
    ctx.fillText('RBC-SBB-GOT-01 WAYSIDE', 20, 26);

    ctx.fillStyle = accentHex;
    ctx.fillRect(w - 156, 8, 144, 24);
    ctx.fillStyle = '#050b16';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`PHASE ${spec.code}`, w - 124, 25);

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

    ctx.fillStyle = 'rgba(15, 37, 68, 0.88)';
    ctx.fillRect(352, 54, 144, 152);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(352, 54, 144, 152);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('GSM-R MA SPEED', 362, 78);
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
    ctx.fillText(spec.gantryAspectLabel, 366, 194);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(spec.consoleStatusCode, 20, h - 10);

    this.consoleTexture.needsUpdate = true;
  }

  /**
   * Updates all 3D Non-Human Living World Railway Actors in place with ZERO heap allocations!
   */
  public update(input: LivingActorsUpdateInput): void {
    if (this.isDisposed) return;

    const { director, leadTrainX, westTrainX, cruiseSpeedKmh, nightFactor, elapsedSec } = input;
    const spec = getRailPhaseSpec(director.phase);

    // Redraw CanvasTextures ONLY on phase change or once every 0.9s (zero per-frame canvas overhead!)
    if (
      this.lastRenderedPhase !== director.phase ||
      elapsedSec - this.lastScreenRedrawSec > 0.9
    ) {
      this.lastRenderedPhase = director.phase;
      this.lastScreenRedrawSec = elapsedSec;
      this.drawOverheadLedMatrix(director.phase, cruiseSpeedKmh, elapsedSec);
      this.drawWaysideRbcDisplay(director.phase, cruiseSpeedKmh, elapsedSec);
    }

    // 1. SBB Cantilever Signal Gantry 3-Aspect LED Signal Heads & Tower Beacon
    const g = this.gantry;
    const isEbi = director.phase === 'auto-brake';
    const isHandover = director.phase === 'balise-handover';
    const isClear = director.phase === 'clear-block';

    const ebiStrobe = 0.72 + 0.28 * Math.sin(elapsedSec * 9.5);
    const amberPulse = 0.78 + 0.22 * Math.sin(elapsedSec * 5.2);
    const greenSteady = 0.88 + 0.12 * Math.sin(elapsedSec * 2.8);

    // Dim inactive LED optics to dark smoked glass; drive active aspect vivid & luminous
    g.lampRedMat.color.setHex(isEbi ? 0xff2e3b : 0x221014).multiplyScalar(isEbi ? ebiStrobe : 1.0);
    g.lampAmberMat.color.setHex(isHandover ? 0xffb01f : 0x261d0f).multiplyScalar(isHandover ? amberPulse : 1.0);
    g.lampGreenMat.color
      .setHex(!isEbi && !isHandover ? (isClear ? 0x34f59a : 0x10d981) : 0x0d211b)
      .multiplyScalar(!isEbi && !isHandover ? greenSteady : 1.0);

    // Move additive aspect halo onto whichever of the 3 lenses is currently active
    const activeLensY = isEbi ? 8.44 : isHandover ? 7.90 : 7.36;
    g.lampHaloTrack1.position.y = activeLensY;
    g.lampHaloTrack2.position.y = activeLensY;
    const haloScale = 0.94 + 0.14 * Math.sin(elapsedSec * (isEbi ? 9.5 : 4.2));
    g.lampHaloTrack1.scale.set(haloScale, haloScale, 1);
    g.lampHaloTrack2.scale.set(haloScale, haloScale, 1);
    g.lampHaloMat.color.setHex(spec.signalColorHex);
    g.lampHaloMat.opacity = (isEbi ? 0.65 : isHandover ? 0.56 : 0.45) + nightFactor * 0.22;

    const beaconPulse = 0.74 + 0.26 * Math.sin(elapsedSec * (isEbi ? 9.2 : 3.4));
    g.towerBeaconMat.color.setHex(spec.signalColorHex).multiplyScalar(beaconPulse + nightFactor * 0.22);
    g.cabinetStatusMat.color.setHex(spec.signalColorHex);

    // 2. Articulated GSM-R / RBC RF Mast pulsing live Movement-Authority Radio Arcs straight into Frecciarossa cab roof!
    const leadCabX = leadTrainX + 11.2;
    const westCabX = westTrainX - 11.2;
    const distLead = Math.abs(leadCabX - SIGNAL_GANTRY_POS.x);
    const distWest = Math.abs(westCabX - SIGNAL_GANTRY_POS.x);
    const useLeadCab = isEbi || distLead <= distWest;
    const targetCabX = Math.max(-34, Math.min(46, useLeadCab ? leadCabX : westCabX));
    const targetCabZ = useLeadCab ? this.track1Z : this.track2Z;
    const targetCabY = 3.74;

    // Aim articulated GSM-R emitter head & carrier cone straight at active Frecciarossa cab roof (0 allocations!)
    this.tmpVecA.copy(g.rfEmitterWorldPos);
    this.tmpVecB.set(targetCabX, targetCabY, targetCabZ).sub(this.tmpVecA);
    const rfDist = Math.max(4.0, this.tmpVecB.length());
    this.tmpVecC.copy(this.tmpVecB).divideScalar(rfDist);
    this.tmpQuat.setFromUnitVectors(this.tmpFwd, this.tmpVecC);

    g.rfEmitterHead.quaternion.copy(this.tmpQuat);
    g.rfBeamMesh.position.copy(this.tmpVecA);
    g.rfBeamMesh.quaternion.copy(this.tmpQuat);
    g.rfBeamMesh.scale.set(1.0 + director.gantryRfPulseBlend * 0.35, 1.0 + director.gantryRfPulseBlend * 0.35, rfDist);

    const rfHex = isEbi ? 0xef4444 : isHandover ? 0xfbbf24 : isClear ? 0x34d399 : 0x38bdf8;
    const rfCadence = isEbi ? 1.85 : isHandover ? 1.35 : isClear ? 1.15 : 0.78;
    g.rfBeamMat.color.setHex(rfHex);
    g.rfBeamMat.opacity = (0.10 + director.gantryRfPulseBlend * 0.11 + nightFactor * 0.08) * (0.85 + 0.15 * Math.sin(elapsedSec * 7.0));

    // Propagate 4 concentric Movement-Authority RF wave rings along the beam straight into the Frecciarossa cab roof
    for (let i = 0; i < RF_PULSE_RING_COUNT; i++) {
      const u = (elapsedSec * rfCadence + i / RF_PULSE_RING_COUNT) % 1.0;
      const ring = g.rfPulseRings[i];
      const mat = g.rfPulseMats[i];
      ring.position.set(
        this.tmpVecA.x + this.tmpVecB.x * u,
        this.tmpVecA.y + this.tmpVecB.y * u,
        this.tmpVecA.z + this.tmpVecB.z * u,
      );
      ring.quaternion.copy(this.tmpQuat);
      const rScale = 0.36 + u * (1.28 + director.gantryRfPulseBlend * 0.35);
      ring.scale.set(rScale, rScale, 1);
      // Smooth fade-in from mast & fade-out as pulse enters cab roof antenna
      const env = Math.sin(u * Math.PI);
      mat.color.setHex(rfHex);
      mat.opacity = env * (0.48 + director.gantryRfPulseBlend * 0.36 + nightFactor * 0.14);
    }

    // Cab-roof GSM-R reception halo riding atop active Frecciarossa roof
    g.cabRecvHalo.position.set(targetCabX, targetCabY + 0.08, targetCabZ);
    const cabHaloScale = 0.85 + 0.28 * Math.sin(elapsedSec * 6.5);
    g.cabRecvHalo.scale.set(cabHaloScale, cabHaloScale, 1);
    g.cabRecvHaloMat.color.setHex(rfHex);
    g.cabRecvHaloMat.opacity = 0.45 + director.gantryRfPulseBlend * 0.35;

    // 3. Upgraded Alpine Catenary-Inspection Heli-Drone sweeping volumetric amber thermal/LiDAR cone along 25 kV wire & pantograph
    const snap = writeDroneKinematics(director, leadTrainX, this.droneSnap);
    this.drone.root.position.set(snap.x, snap.y, snap.z);
    this.drone.root.rotation.set(snap.pitch, snap.yaw, snap.roll);
    this.drone.leftRotor.rotation.y = snap.rotorSpinRad;
    this.drone.rightRotor.rotation.y = -snap.rotorSpinRad * 1.06;

    const beamHex =
      spec.droneScanMode === 'crimson'
        ? 0xf97316
        : spec.droneScanMode === 'emerald'
          ? 0x10b981
          : 0xf59e0b;
    this.drone.statusLedMat.color.setHex(beamHex);
    this.drone.beamMat.color.setHex(beamHex);
    const beamPulse = 0.86 + 0.14 * Math.sin(elapsedSec * 6.5);
    this.drone.beamMat.opacity =
      (0.16 + director.droneBeamIntensity * 0.22 + nightFactor * 0.12) * beamPulse;

    // Target halo & illuminated thermal scan bar locked onto the 25 kV catenary wire & Frecciarossa pantograph (y = 5.35 m)
    this.drone.targetRingMesh.position.set(snap.targetX, snap.targetY, snap.targetZ);
    const ringScale = 0.82 + 0.22 * Math.sin(elapsedSec * 5.2) + director.droneBeamIntensity * 0.26;
    this.drone.targetRingMesh.scale.set(ringScale, ringScale, 1);
    this.drone.targetRingMat.color.setHex(beamHex);
    this.drone.targetRingMat.opacity = (0.42 + director.droneBeamIntensity * 0.40) * beamPulse;

    this.drone.wireScanBarMesh.position.set(snap.targetX, snap.targetY, snap.targetZ);
    this.drone.wireScanBarMesh.scale.set(0.85 + 0.3 * Math.sin(elapsedSec * 7.2), 1, 1);
    this.drone.wireScanBarMat.color.setHex(spec.droneScanMode === 'emerald' ? 0x34d399 : 0xfde047);
    this.drone.wireScanBarMat.opacity = (0.50 + director.droneBeamIntensity * 0.38) * beamPulse;

    // Aim volumetric thermal/LiDAR cone directly from drone gimbal onto 25 kV catenary wire / pantograph (0 allocations!)
    this.tmpVecA.set(snap.x, snap.y - 0.36, snap.z);
    this.tmpVecB.set(snap.targetX, snap.targetY, snap.targetZ).sub(this.tmpVecA);
    const beamDist = Math.max(2.0, this.tmpVecB.length());
    this.tmpVecB.divideScalar(beamDist);
    this.tmpInvQuat.copy(this.drone.root.quaternion).invert();
    this.tmpQuat.setFromUnitVectors(this.tmpDown, this.tmpVecB);
    this.drone.gimbalPivot.quaternion.copy(this.tmpInvQuat).multiply(this.tmpQuat);
    this.drone.beamMesh.scale.set(
      0.66 + director.droneBeamIntensity * 0.34,
      beamDist,
      0.66 + director.droneBeamIntensity * 0.34,
    );

    // 4. Track-Bed Golden Eurobalise Optical Interrogation Flashes when Frecciarossa bullet trains pass overhead
    for (let i = 0; i < this.balises.length; i++) {
      const b = this.balises[i];
      const trainX = b.isTrack1 ? leadTrainX : westTrainX;
      const dist = Math.abs(trainX - b.x);
      // Train length is ~31 m (half-length 15.5 m): trigger bright optical interrogation flash whenever passing overhead!
      const prox = dist < 16.5 ? 1 - dist / 16.5 : 0;
      const isGantryBalise = Math.abs(b.x - SIGNAL_GANTRY_POS.x) < 0.01;
      const wave = 0.5 + 0.5 * Math.sin(director.baliseWavePhase - i * 0.72);

      let beamOpacity = 0.0;
      let capHex = 0xfacc15;
      let beamHexCol = 0xfbbf24;

      if (isHandover) {
        beamOpacity = Math.max(prox * 0.76, wave * (isGantryBalise ? 0.58 : 0.44));
        capHex = 0xfde047;
        beamHexCol = prox > 0.25 ? 0xfbbf24 : 0x38bdf8;
      } else if (isEbi) {
        beamOpacity = Math.max(prox * 0.78, wave * 0.48);
        capHex = 0xef4444;
        beamHexCol = prox > 0.3 ? 0xfbbf24 : 0xef4444;
      } else if (isClear) {
        beamOpacity = Math.max(prox * 0.62, wave * 0.38);
        capHex = 0x22c55e;
        beamHexCol = 0x10b981;
      } else {
        beamOpacity = Math.max(prox * 0.68, isGantryBalise ? 0.18 + wave * 0.16 : wave * 0.08);
        capHex = prox > 0.15 ? 0xfef08a : 0xfacc15;
        beamHexCol = prox > 0.2 ? 0xfbbf24 : 0x38bdf8;
      }

      this.tmpColor.setHex(capHex);
      b.capMat.color.copy(this.tmpColor);
      b.beamMat.color.setHex(beamHexCol);
      b.beamMat.opacity = beamOpacity;
      const visible = beamOpacity > 0.03;
      b.beamMesh.visible = visible;
      b.ringMesh.visible = visible;
      const pulseScale = 0.80 + wave * 0.38 + prox * 0.48;
      b.beamMesh.scale.set(pulseScale, 0.55 + beamOpacity * 0.85, pulseScale);
      b.ringMesh.scale.set(pulseScale * 1.18, pulseScale * 1.18, 1);
    }
  }

  public getDroneWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.drone.root.position);
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.matrixTexture?.dispose();
    this.consoleTexture?.dispose();
  }
}
