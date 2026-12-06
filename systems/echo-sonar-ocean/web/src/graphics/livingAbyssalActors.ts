import * as THREE from "three";
import type { LivingAbyssalKinematics } from "../engine/abyssalActivityDirector";

/**
 * Wave 18 Living World 3D Actors for Echo Sonar Ocean:
 *  1. Sculpted Illuminated Panoramic Bathysphere Observation Pod + Expressive
 *     3D Marine Acoustic Scientist Pilot operating a procedural CanvasTexture
 *     multibeam sonar waterfall console.
 *  2. Giant Bioluminescent Deep-Sea Manta Ray with articulated traveling-wave
 *     pectoral wings + bio-contact tracking halo.
 *  3. School of 18 Bioluminescent Deep-Sea Lantern Fish (2 InstancedMesh calls).
 *  4. Active Multibeam Sonar Ping Wavefront Rings, Phase 4 Emerald Seabed
 *     Telemetry Beacon Lock-In Rig & Dynamic Acoustic Uplink Beam.
 *
 * Pure emissive + directional/hemisphere shading, zero per-frame heap allocations,
 * and exhaustive GPU dispose().
 */

export interface LivingAbyssalSharedMaterials {
  readonly titaniumMat: THREE.MeshStandardMaterial;
  readonly compositeAmberMat: THREE.MeshStandardMaterial;
  readonly obsidianMat: THREE.MeshStandardMaterial;
  readonly bronzeMat: THREE.MeshStandardMaterial;
  readonly cyanGlowMat: THREE.MeshBasicMaterial;
}

interface LanternFishSeed {
  readonly offsetAngle: number;
  readonly radius: number;
  readonly verticalOffset: number;
  readonly speedMul: number;
  readonly scale: number;
  readonly phase: number;
}

const LANTERN_FISH_COUNT = 18;
const PING_RING_COUNT = 3;

function createSonarWaterfallTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Deep oceanographic sonar CRT backdrop
  ctx.fillStyle = "#031424";
  ctx.fillRect(0, 0, 256, 128);

  // Subtle bathymetric waterfall scanlines
  for (let y = 18; y < 104; y += 2) {
    const ridgePhase = Math.sin(y * 0.085) * 28;
    for (let x = 8; x < 174; x += 4) {
      const trenchDist = Math.abs(x - (62 + ridgePhase * 0.45));
      const ventDist = Math.abs(x - (132 - ridgePhase * 0.35));
      if (ventDist < 12) {
        ctx.fillStyle = ventDist < 5 ? "#fb923c" : "#d97706";
      } else if (trenchDist < 16) {
        ctx.fillStyle = "#0b3a66";
      } else {
        const wave = 0.5 + 0.5 * Math.sin(x * 0.09 + y * 0.14);
        ctx.fillStyle = wave > 0.62 ? "#22d3ee" : "#0e7490";
      }
      ctx.fillRect(x, y, 3, 1.5);
    }
  }

  // Crisp cyan sonar reticle grid
  ctx.strokeStyle = "rgba(103, 232, 249, 0.32)";
  ctx.lineWidth = 1;
  for (let gx = 8; gx <= 174; gx += 33) {
    ctx.beginPath();
    ctx.moveTo(gx, 16);
    ctx.lineTo(gx, 106);
    ctx.stroke();
  }
  for (let gy = 18; gy <= 104; gy += 22) {
    ctx.beginPath();
    ctx.moveTo(8, gy);
    ctx.lineTo(174, gy);
    ctx.stroke();
  }

  // Right-side SOFAR ray acoustic trace pane
  ctx.fillStyle = "#051d33";
  ctx.fillRect(182, 16, 66, 90);
  ctx.strokeStyle = "#14b8a6";
  ctx.lineWidth = 1.4;
  ctx.strokeRect(182, 16, 66, 90);

  // Three curved SOFAR duct rays
  const rayColors = ["#fbbf24", "#22d3ee", "#2dd4bf"];
  for (let r = 0; r < 3; r++) {
    ctx.strokeStyle = rayColors[r];
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let px = 0; px <= 62; px += 4) {
      const ry = 60 + Math.sin(px * 0.14 + r * 1.1) * (12 + r * 7);
      if (px === 0) ctx.moveTo(184 + px, ry);
      else ctx.lineTo(184 + px, ry);
    }
    ctx.stroke();
  }

  // Top telemetry header bar
  ctx.fillStyle = "#072640";
  ctx.fillRect(0, 0, 256, 13);
  ctx.fillStyle = "#67e8f9";
  ctx.font = "bold 9px monospace";
  ctx.fillText("MBES 120kHz WATERFALL", 8, 10);
  ctx.fillStyle = "#34d399";
  ctx.fillText("SOFAR LOCK", 184, 10);

  // Bottom bar indicator
  ctx.fillStyle = "#072640";
  ctx.fillRect(0, 111, 256, 17);
  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(8, 116, 52, 6);
  ctx.fillStyle = "#22d3ee";
  ctx.fillRect(66, 116, 78, 6);
  ctx.fillStyle = "#10b981";
  ctx.fillRect(150, 116, 96, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function normalizeExtrudeUvs(geo: THREE.BufferGeometry, scale = 0.7): THREE.BufferGeometry {
  const pos = geo.getAttribute("position");
  if (!pos) return geo;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = pos.getX(i) * scale + 0.5;
    uvs[i * 2 + 1] = pos.getZ(i) * scale + 0.5;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geo;
}

export class LivingAbyssalWorld {
  public readonly root = new THREE.Group();
  public readonly bathysphereGroup = new THREE.Group();
  public readonly bathysphereHitMesh: THREE.Mesh;
  public readonly mantaGroup = new THREE.Group();
  public readonly mantaHitMesh: THREE.Mesh;

  // Bathysphere & Pilot animation handles
  private readonly leftThrusterProp: THREE.Group;
  private readonly rightThrusterProp: THREE.Group;
  private readonly consoleScanBar: THREE.Mesh;
  private readonly consoleScreenMat: THREE.MeshBasicMaterial;
  private readonly spotBeamMat: THREE.MeshBasicMaterial;
  private readonly pilotTorsoGroup: THREE.Group;
  private readonly pilotHeadGroup: THREE.Group;
  private readonly pilotLeftEyelid: THREE.Mesh;
  private readonly pilotRightEyelid: THREE.Mesh;
  private readonly pilotLeftBrow: THREE.Mesh;
  private readonly pilotRightBrow: THREE.Mesh;
  private readonly pilotLeftArmPivot: THREE.Group;
  private readonly pilotRightArmPivot: THREE.Group;
  private readonly pilotChestBadgeMat: THREE.MeshBasicMaterial;

  // Manta ray & bio-contact handles
  private readonly mantaLeftInnerWing: THREE.Group;
  private readonly mantaLeftOuterWing: THREE.Group;
  private readonly mantaRightInnerWing: THREE.Group;
  private readonly mantaRightOuterWing: THREE.Group;
  private readonly mantaTailSeg1: THREE.Group;
  private readonly mantaTailSeg2: THREE.Group;
  private readonly mantaBiolumMat: THREE.MeshBasicMaterial;
  private readonly mantaBioHaloGroup: THREE.Group;
  private readonly mantaBioHaloMat: THREE.MeshBasicMaterial;

  // Bioluminescent Lantern Fish School (2 InstancedMesh draw calls)
  private readonly fishBodyInstanced: THREE.InstancedMesh;
  private readonly fishGlowInstanced: THREE.InstancedMesh;
  private readonly fishGlowMat: THREE.MeshBasicMaterial;
  private readonly fishSeeds: LanternFishSeed[] = [];

  // Multibeam Ping Wavefront Rings
  private readonly pingRings: THREE.Mesh[] = [];
  private readonly pingRingMats: THREE.MeshBasicMaterial[] = [];

  // Phase 4 Emerald Seabed Beacon Lock-In Rig
  private readonly beaconLockGroup = new THREE.Group();
  private readonly beaconOuterRing: THREE.Mesh;
  private readonly beaconInnerRing: THREE.Mesh;
  private readonly beaconPillarMesh: THREE.Mesh;
  private readonly beaconRingMat: THREE.MeshBasicMaterial;
  private readonly beaconPillarMat: THREE.MeshBasicMaterial;

  // Dynamic Acoustic Telemetry Link Beam (Bathysphere <-> active focus)
  private readonly uplinkBeamMesh: THREE.Mesh;
  private readonly uplinkBeamMat: THREE.MeshBasicMaterial;

  // Owned GPU disposables for zero-leak cleanup
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  // Pre-allocated zero-GC scratch transforms
  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchStart = new THREE.Vector3();
  private readonly scratchEnd = new THREE.Vector3();
  private readonly scratchMid = new THREE.Vector3();
  private readonly scratchDir = new THREE.Vector3();
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchColorA = new THREE.Color();
  private readonly scratchColorB = new THREE.Color();
  private schoolTime = 0;

  public constructor(shared: LivingAbyssalSharedMaterials) {
    this.root.name = "wave18-living-abyssal-world";

    // =========================================================================
    // 1. PANORAMIC BATHYSPHERE OBSERVATION POD + MARINE ACOUSTIC SCIENTIST
    // =========================================================================
    this.bathysphereGroup.name = "bathysphere-observation-pod";

    const innerCockpitMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0e2236,
        emissive: 0x0b2a42,
        emissiveIntensity: 0.42,
        roughness: 0.65,
        metalness: 0.35,
      })
    );
    const warmTrimMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x7ceeff,
      })
    );
    const amberBeaconMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
      })
    );
    const emeraldLedMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
      })
    );

    // Rear amber-composite pressure hemisphere cupping behind the pilot (+Z is open panoramic viewport!)
    const rearHullGeo = this.trackGeo(
      new THREE.SphereGeometry(1.46, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56)
    );
    rearHullGeo.rotateX(-Math.PI / 2);
    const rearHull = new THREE.Mesh(rearHullGeo, shared.compositeAmberMat);
    rearHull.position.z = 0.08;
    this.bathysphereGroup.add(rearHull);

    // Warm dark-navy interior cockpit liner bowl (gives high contrast behind pilot's illuminated face)
    const linerGeo = this.trackGeo(
      new THREE.SphereGeometry(1.36, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.54)
    );
    linerGeo.rotateX(-Math.PI / 2);
    const liner = new THREE.Mesh(linerGeo, innerCockpitMat);
    liner.position.z = 0.08;
    liner.material.side = THREE.BackSide;
    this.bathysphereGroup.add(liner);

    // Machined brushed-titanium panoramic viewport pressure bezel ring + 8 perimeter bolts
    const bezelGeo = this.trackGeo(new THREE.TorusGeometry(1.38, 0.095, 14, 36));
    const bezel = new THREE.Mesh(bezelGeo, shared.titaniumMat);
    bezel.position.z = 0.24;
    this.bathysphereGroup.add(bezel);

    // Luminous inner cockpit cyan-white accent strip lighting the panoramic frame
    const trimRingGeo = this.trackGeo(new THREE.TorusGeometry(1.28, 0.022, 8, 32));
    const trimRing = new THREE.Mesh(trimRingGeo, warmTrimMat);
    trimRing.position.z = 0.22;
    this.bathysphereGroup.add(trimRing);

    const boltGeo = this.trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.08, 8));
    boltGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const bolt = new THREE.Mesh(boltGeo, shared.obsidianMat);
      bolt.position.set(Math.cos(ang) * 1.38, Math.sin(ang) * 1.38, 0.32);
      this.bathysphereGroup.add(bolt);
    }

    // Ultra-clear subtle acrylic canopy rim hint (93.5% clear so pilot face is razor-sharp!)
    const acrylicGeo = this.trackGeo(
      new THREE.SphereGeometry(1.36, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.45)
    );
    acrylicGeo.rotateX(Math.PI / 2);
    const acrylicMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x8beeff,
        transparent: true,
        opacity: 0.065,
        depthWrite: false,
      })
    );
    const acrylicDome = new THREE.Mesh(acrylicGeo, acrylicMat);
    acrylicDome.position.z = 0.24;
    this.bathysphereGroup.add(acrylicDome);

    // Upper syntactic buoyancy crown + acoustic conning beacon
    const crownGeo = this.trackGeo(new THREE.CylinderGeometry(0.68, 0.92, 0.32, 18));
    const crown = new THREE.Mesh(crownGeo, shared.compositeAmberMat);
    crown.position.set(0, 1.46, -0.22);
    this.bathysphereGroup.add(crown);

    const hatchGeo = this.trackGeo(new THREE.CylinderGeometry(0.42, 0.48, 0.16, 16));
    const hatch = new THREE.Mesh(hatchGeo, shared.titaniumMat);
    hatch.position.set(0, 1.66, -0.22);
    this.bathysphereGroup.add(hatch);

    const mastGeo = this.trackGeo(new THREE.CylinderGeometry(0.03, 0.045, 0.42, 8));
    const mast = new THREE.Mesh(mastGeo, shared.titaniumMat);
    mast.position.set(0.32, 1.82, -0.32);
    this.bathysphereGroup.add(mast);

    const mastStrobeGeo = this.trackGeo(new THREE.SphereGeometry(0.072, 12, 10));
    const mastStrobe = new THREE.Mesh(mastStrobeGeo, amberBeaconMat);
    mastStrobe.position.set(0.32, 2.04, -0.32);
    this.bathysphereGroup.add(mastStrobe);

    // Lower landing skids + acoustic transponder sled
    const skidBarGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.12, 2.25));
    const strutGeo = this.trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 0.62, 8));
    for (const side of [-1, 1]) {
      const skid = new THREE.Mesh(skidBarGeo, shared.titaniumMat);
      skid.position.set(side * 0.98, -1.52, -0.04);
      this.bathysphereGroup.add(skid);

      const frontStrut = new THREE.Mesh(strutGeo, shared.obsidianMat);
      frontStrut.position.set(side * 0.94, -1.24, 0.52);
      frontStrut.rotation.z = side * 0.18;
      this.bathysphereGroup.add(frontStrut);

      const rearStrut = new THREE.Mesh(strutGeo, shared.obsidianMat);
      rearStrut.position.set(side * 0.94, -1.24, -0.58);
      rearStrut.rotation.z = side * 0.18;
      this.bathysphereGroup.add(rearStrut);
    }

    // Ventral acoustic telemetry emitter node (origin of dynamic uplink beam)
    const emitterGeo = this.trackGeo(new THREE.SphereGeometry(0.11, 12, 10));
    const emitter = new THREE.Mesh(emitterGeo, shared.cyanGlowMat);
    emitter.position.set(0, -1.48, 0.25);
    this.bathysphereGroup.add(emitter);

    // Twin forward LED floodlights on lower skids (sleek, subtle cones clear of pilot face)
    this.spotBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x7eeeff,
        transparent: true,
        opacity: 0.10,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const lampHousingGeo = this.trackGeo(new THREE.CylinderGeometry(0.08, 0.095, 0.22, 12));
    lampHousingGeo.rotateX(Math.PI / 2);
    const spotConeGeo = this.trackGeo(new THREE.ConeGeometry(0.36, 2.05, 12, 1, true));
    spotConeGeo.rotateX(-Math.PI / 2);
    spotConeGeo.translate(0, 0, 1.05);
    for (const side of [-1, 1]) {
      const housing = new THREE.Mesh(lampHousingGeo, shared.obsidianMat);
      housing.position.set(side * 0.98, -1.36, 0.98);
      this.bathysphereGroup.add(housing);

      const beam = new THREE.Mesh(spotConeGeo, this.spotBeamMat);
      beam.position.set(side * 0.98, -1.36, 1.06);
      beam.rotation.x = 0.28;
      beam.rotation.y = side * 0.10;
      this.bathysphereGroup.add(beam);
    }

    // Twin lateral ducted vectoring thrusters + spinning 4-blade bronze props
    const ductGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.26, 0.42, 16, 1, true));
    ductGeo.rotateX(Math.PI / 2);
    const armPylonGeo = this.trackGeo(new THREE.BoxGeometry(0.46, 0.12, 0.18));
    const propHubGeo = this.trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 10));
    propHubGeo.rotateX(Math.PI / 2);
    const propBladeGeo = this.trackGeo(new THREE.BoxGeometry(0.04, 0.22, 0.065));

    const buildThrusterProp = (): THREE.Group => {
      const prop = new THREE.Group();
      prop.add(new THREE.Mesh(propHubGeo, shared.bronzeMat));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const b = new THREE.Mesh(propBladeGeo, shared.bronzeMat);
        b.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0);
        b.rotation.z = a;
        b.rotation.y = 0.45;
        prop.add(b);
      }
      return prop;
    };

    const thrusterProps: THREE.Group[] = [];
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(armPylonGeo, shared.titaniumMat);
      pylon.position.set(side * 1.48, -0.08, -0.18);
      this.bathysphereGroup.add(pylon);

      const duct = new THREE.Mesh(ductGeo, shared.obsidianMat);
      duct.position.set(side * 1.76, -0.08, -0.18);
      this.bathysphereGroup.add(duct);

      const prop = buildThrusterProp();
      prop.position.set(side * 1.76, -0.08, -0.22);
      this.bathysphereGroup.add(prop);
      thrusterProps.push(prop);
    }
    this.leftThrusterProp = thrusterProps[0];
    this.rightThrusterProp = thrusterProps[1];

    // Illuminated Multibeam Sonar Waterfall Cockpit Console (Procedural CanvasTexture!)
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(0, -0.66, 0.66);
    const consoleBaseGeo = this.trackGeo(new THREE.BoxGeometry(1.38, 0.34, 0.56));
    const consoleBase = new THREE.Mesh(consoleBaseGeo, shared.obsidianMat);
    consoleGroup.add(consoleBase);

    const waterfallTex = createSonarWaterfallTexture();
    if (waterfallTex) {
      this.ownedTextures.push(waterfallTex);
    }
    this.consoleScreenMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: waterfallTex ?? undefined,
      })
    );
    const screenGeo = this.trackGeo(new THREE.PlaneGeometry(1.16, 0.46));
    const screenMesh = new THREE.Mesh(screenGeo, this.consoleScreenMat);
    screenMesh.position.set(0, 0.34, -0.02);
    screenMesh.rotation.x = -0.52;
    consoleGroup.add(screenMesh);

    // Bezel frame around waterfall screen
    const screenFrameGeo = this.trackGeo(new THREE.BoxGeometry(1.24, 0.52, 0.05));
    const screenFrame = new THREE.Mesh(screenFrameGeo, shared.titaniumMat);
    screenFrame.position.set(0, 0.33, -0.055);
    screenFrame.rotation.x = -0.52;
    consoleGroup.add(screenFrame);

    // Live animated translucent cyan sonar scan bar gliding across the waterfall screen
    const scanBarGeo = this.trackGeo(new THREE.PlaneGeometry(1.12, 0.045));
    const scanBarMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xa5f3fc,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.consoleScanBar = new THREE.Mesh(scanBarGeo, scanBarMat);
    this.consoleScanBar.position.set(0, 0.345, 0.002);
    this.consoleScanBar.rotation.x = -0.52;
    consoleGroup.add(this.consoleScanBar);

    // Tactile glowing status keys & mini joystick on console deck
    const keyGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.03, 0.08));
    const keyMats = [shared.cyanGlowMat, emeraldLedMat, amberBeaconMat, shared.cyanGlowMat];
    for (let i = 0; i < 4; i++) {
      const key = new THREE.Mesh(keyGeo, keyMats[i]);
      key.position.set(-0.36 + i * 0.24, 0.18, 0.16);
      consoleGroup.add(key);
    }
    const stickGeo = this.trackGeo(new THREE.CylinderGeometry(0.022, 0.032, 0.18, 8));
    const stick = new THREE.Mesh(stickGeo, shared.titaniumMat);
    stick.position.set(-0.54, 0.24, 0.06);
    stick.rotation.x = 0.15;
    consoleGroup.add(stick);
    this.bathysphereGroup.add(consoleGroup);

    // Ergonomic Captain's Seat behind the pilot
    const seatBackGeo = this.trackGeo(new THREE.BoxGeometry(0.76, 1.05, 0.14));
    const seatBack = new THREE.Mesh(seatBackGeo, shared.obsidianMat);
    seatBack.position.set(0, -0.05, -0.44);
    this.bathysphereGroup.add(seatBack);

    const headrestGeo = this.trackGeo(new THREE.BoxGeometry(0.46, 0.28, 0.16));
    const headrest = new THREE.Mesh(headrestGeo, shared.compositeAmberMat);
    headrest.position.set(0, 0.56, -0.42);
    this.bathysphereGroup.add(headrest);

    // -------------------------------------------------------------------------
    // SCULPTED EXPRESSIVE 3D MARINE ACOUSTIC SCIENTIST PILOT
    // -------------------------------------------------------------------------
    const pilotRoot = new THREE.Group();
    pilotRoot.name = "marine-acoustic-scientist-pilot";
    pilotRoot.position.set(0, -0.22, -0.04);

    // Warm well-lit human skin material (subtle warm emissive keeps face luminous underwater)
    const skinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4c5a3,
        emissive: 0x4c2d1b,
        emissiveIntensity: 0.36,
        roughness: 0.62,
        metalness: 0.04,
      })
    );
    const noseSkinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xebb48f,
        emissive: 0x452616,
        emissiveIntensity: 0.32,
        roughness: 0.65,
        metalness: 0.04,
      })
    );
    const blushMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe98f82,
        emissive: 0x4a1d19,
        emissiveIntensity: 0.28,
        roughness: 0.72,
        metalness: 0.0,
      })
    );
    const hairMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2a1c15,
        emissive: 0x120b08,
        emissiveIntensity: 0.22,
        roughness: 0.72,
        metalness: 0.08,
      })
    );
    const suitNavyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x163959,
        emissive: 0x091d33,
        emissiveIntensity: 0.28,
        roughness: 0.52,
        metalness: 0.18,
      })
    );
    const suitStripeAmberMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0x4d2d04,
        emissiveIntensity: 0.30,
        roughness: 0.42,
        metalness: 0.22,
      })
    );
    const gloveMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e2c3a,
        roughness: 0.68,
        metalness: 0.15,
      })
    );
    const scleraMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf8fdff }));
    const irisMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x1d354e }));
    const pupilMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x070a10 }));
    const catchlightMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const smileMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd96464,
        emissive: 0x521b1b,
        emissiveIntensity: 0.35,
        roughness: 0.48,
      })
    );
    this.pilotChestBadgeMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x22d3ee }));

    // Torso group (breathes smoothly)
    this.pilotTorsoGroup = new THREE.Group();
    const torsoGeo = this.trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 0.72, 18));
    const torso = new THREE.Mesh(torsoGeo, suitNavyMat);
    torso.position.y = 0.02;
    this.pilotTorsoGroup.add(torso);

    // Sculpted shoulders + high-vis amber oceanographic shoulder epaulets
    const shoulderCapGeo = this.trackGeo(new THREE.SphereGeometry(0.18, 14, 12));
    const epauletGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 0.055, 0.16));
    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(shoulderCapGeo, suitNavyMat);
      sh.position.set(side * 0.34, 0.26, 0.0);
      sh.scale.set(1.0, 0.85, 0.92);
      this.pilotTorsoGroup.add(sh);

      const ep = new THREE.Mesh(epauletGeo, suitStripeAmberMat);
      ep.position.set(side * 0.28, 0.36, 0.02);
      ep.rotation.z = -side * 0.18;
      this.pilotTorsoGroup.add(ep);
    }

    // Suit titanium pressure collar + glowing cyan chest telemetry badge
    const collarGeo = this.trackGeo(new THREE.TorusGeometry(0.20, 0.042, 10, 22));
    collarGeo.rotateX(Math.PI / 2);
    const suitCollar = new THREE.Mesh(collarGeo, shared.titaniumMat);
    suitCollar.position.set(0, 0.38, 0.02);
    this.pilotTorsoGroup.add(suitCollar);

    const badgeGeo = this.trackGeo(new THREE.BoxGeometry(0.18, 0.065, 0.03));
    const chestBadge = new THREE.Mesh(badgeGeo, this.pilotChestBadgeMat);
    chestBadge.position.set(0, 0.16, 0.33);
    this.pilotTorsoGroup.add(chestBadge);

    // Sculpted neck
    const neckGeo = this.trackGeo(new THREE.CylinderGeometry(0.105, 0.125, 0.22, 14));
    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.set(0, 0.46, 0.02);
    this.pilotTorsoGroup.add(neck);

    // Articulated Left & Right Arms reaching toward illuminated sonar console
    const upperArmGeo = this.trackGeo(new THREE.CylinderGeometry(0.095, 0.085, 0.42, 12));
    upperArmGeo.translate(0, -0.21, 0);
    const forearmGeo = this.trackGeo(new THREE.CylinderGeometry(0.082, 0.072, 0.38, 12));
    forearmGeo.translate(0, -0.19, 0);
    const cuffGeo = this.trackGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.06, 12));
    const handGeo = this.trackGeo(new THREE.SphereGeometry(0.082, 12, 10));

    const buildPilotArm = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.38, 0.26, 0.04);

      const upper = new THREE.Mesh(upperArmGeo, suitNavyMat);
      pivot.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.40, 0);
      elbow.rotation.x = -0.82;
      elbow.rotation.z = -side * 0.18;
      pivot.add(elbow);

      const fore = new THREE.Mesh(forearmGeo, suitNavyMat);
      elbow.add(fore);

      const cuff = new THREE.Mesh(cuffGeo, suitStripeAmberMat);
      cuff.position.y = -0.34;
      elbow.add(cuff);

      const hand = new THREE.Mesh(handGeo, gloveMat);
      hand.position.set(0, -0.41, 0.02);
      hand.scale.set(0.95, 0.72, 1.18);
      elbow.add(hand);

      return pivot;
    };

    this.pilotLeftArmPivot = buildPilotArm(-1);
    this.pilotRightArmPivot = buildPilotArm(1);
    this.pilotTorsoGroup.add(this.pilotLeftArmPivot, this.pilotRightArmPivot);

    // -------------------------------------------------------------------------
    // HEAD & EXPRESSIVE OPEN FACE (+Z, 100% UNOBSTRUCTED BY HAIR!)
    // -------------------------------------------------------------------------
    this.pilotHeadGroup = new THREE.Group();
    this.pilotHeadGroup.position.set(0, 0.74, 0.04);

    // Head skull (natural oval proportions)
    const headGeo = this.trackGeo(new THREE.SphereGeometry(0.34, 24, 20));
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.scale.set(0.94, 1.05, 0.96);
    this.pilotHeadGroup.add(headMesh);

    // Sculpted ears on +/-X
    const earGeo = this.trackGeo(new THREE.SphereGeometry(0.068, 10, 8));
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.position.set(side * 0.31, -0.01, -0.01);
      ear.scale.set(0.45, 1.0, 0.78);
      this.pilotHeadGroup.add(ear);
    }

    // Back-tilted hair cap strictly behind forehead (thetaLength <= 0.46*PI, rotation.x = -0.62, z = -0.09)
    // Mathematically verified: front hairline stays high above eyebrows & behind +Z face plane!
    const hairCrownGeo = this.trackGeo(
      new THREE.SphereGeometry(0.368, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.46)
    );
    const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
    hairCrown.rotation.x = -0.62;
    hairCrown.position.set(0, 0.075, -0.085);
    hairCrown.scale.set(1.03, 1.12, 1.0);
    this.pilotHeadGroup.add(hairCrown);

    // Sculpted upper crown swept hair tuft strictly at top of forehead (y=+0.32, clear of brows!)
    const crestGeo = this.trackGeo(new THREE.SphereGeometry(0.24, 14, 10));
    const hairCrest = new THREE.Mesh(crestGeo, hairMat);
    hairCrest.position.set(-0.04, 0.30, 0.04);
    hairCrest.scale.set(1.18, 0.46, 0.85);
    hairCrest.rotation.z = 0.14;
    this.pilotHeadGroup.add(hairCrest);

    // Back nape hair volume (strictly z < -0.08, NEVER approaching +Z face)
    const hairBackGeo = this.trackGeo(new THREE.SphereGeometry(0.31, 16, 12));
    const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
    hairBack.position.set(0, -0.03, -0.15);
    hairBack.scale.set(1.0, 0.94, 0.76);
    this.pilotHeadGroup.add(hairBack);

    // Neat side hair contour behind ears
    const sideLockGeo = this.trackGeo(new THREE.SphereGeometry(0.11, 10, 8));
    for (const side of [-1, 1]) {
      const lock = new THREE.Mesh(sideLockGeo, hairMat);
      lock.position.set(side * 0.27, 0.08, -0.10);
      lock.scale.set(0.65, 1.25, 0.85);
      this.pilotHeadGroup.add(lock);
    }

    // 3D Expressive Eyes (White Sclera + Dark Iris + Pupil + Bright White Catchlight + Blinking Eyelid)
    const scleraGeo = this.trackGeo(new THREE.SphereGeometry(0.056, 14, 12));
    const irisGeo = this.trackGeo(new THREE.SphereGeometry(0.036, 12, 10));
    const pupilGeo = this.trackGeo(new THREE.SphereGeometry(0.020, 10, 8));
    const catchGeo = this.trackGeo(new THREE.SphereGeometry(0.0115, 8, 6));
    const eyelidGeo = this.trackGeo(
      new THREE.SphereGeometry(0.060, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52)
    );

    const eyelids: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.108, 0.045, 0.295);

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.12, 0.96, 0.56);
      eyeGroup.add(sclera);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.set(0, 0, 0.021);
      iris.scale.set(1.0, 1.0, 0.52);
      eyeGroup.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(0, 0, 0.033);
      pupil.scale.set(1.0, 1.0, 0.5);
      eyeGroup.add(pupil);

      const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
      catchlight.position.set(0.014, 0.014, 0.041);
      eyeGroup.add(catchlight);

      const lid = new THREE.Mesh(eyelidGeo, skinMat);
      lid.position.set(0, 0.005, 0.002);
      lid.scale.set(1.14, 0.98, 0.64);
      lid.rotation.x = -0.58; // open resting angle
      eyeGroup.add(lid);
      eyelids.push(lid);

      this.pilotHeadGroup.add(eyeGroup);
    }
    this.pilotLeftEyelid = eyelids[0];
    this.pilotRightEyelid = eyelids[1];

    // Arched Eyebrows symmetrically centered above eyes
    const browGeo = this.trackGeo(new THREE.TorusGeometry(0.072, 0.015, 8, 14, Math.PI * 0.56));
    const brows: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const brow = new THREE.Mesh(browGeo, hairMat);
      brow.position.set(side * 0.108, 0.076, 0.298);
      brow.rotation.z = Math.PI * 0.22;
      this.pilotHeadGroup.add(brow);
      brows.push(brow);
    }
    this.pilotLeftBrow = brows[0];
    this.pilotRightBrow = brows[1];

    // Sculpted Nose
    const noseGeo = this.trackGeo(new THREE.SphereGeometry(0.031, 10, 8));
    const nose = new THREE.Mesh(noseGeo, noseSkinMat);
    nose.position.set(0, -0.015, 0.324);
    nose.scale.set(0.85, 1.18, 0.95);
    this.pilotHeadGroup.add(nose);

    // Friendly Smiling Mouth (U-arc curving upward at corners!)
    const smileGeo = this.trackGeo(new THREE.TorusGeometry(0.076, 0.0165, 8, 16, Math.PI * 0.68));
    const smile = new THREE.Mesh(smileGeo, smileMat);
    smile.position.set(0, -0.056, 0.294);
    smile.rotation.z = Math.PI * 1.16;
    this.pilotHeadGroup.add(smile);

    // Subtle warm cheek blush accents
    const blushGeo = this.trackGeo(new THREE.SphereGeometry(0.042, 10, 8));
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(blushGeo, blushMat);
      cheek.position.set(side * 0.165, -0.044, 0.268);
      cheek.scale.set(1.15, 0.70, 0.32);
      this.pilotHeadGroup.add(cheek);
    }

    // Oceanographic Comms Headset (crown band + dual cyan-ringed earcups + side mic boom)
    const bandGeo = this.trackGeo(new THREE.TorusGeometry(0.352, 0.022, 8, 22, Math.PI));
    const headband = new THREE.Mesh(bandGeo, shared.obsidianMat);
    headband.position.set(0, 0.04, -0.02);
    this.pilotHeadGroup.add(headband);

    const cupGeo = this.trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.048, 14));
    cupGeo.rotateZ(Math.PI / 2);
    const cupRingGeo = this.trackGeo(new THREE.TorusGeometry(0.056, 0.010, 6, 16));
    cupRingGeo.rotateY(Math.PI / 2);
    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(cupGeo, shared.obsidianMat);
      cup.position.set(side * 0.335, 0.0, -0.01);
      this.pilotHeadGroup.add(cup);

      const ring = new THREE.Mesh(cupRingGeo, shared.cyanGlowMat);
      ring.position.set(side * 0.362, 0.0, -0.01);
      this.pilotHeadGroup.add(ring);
    }

    // Side mic boom cleanly curving below right cheek, clear of mouth
    const boomGeo = this.trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 6));
    boomGeo.rotateX(Math.PI / 2);
    const boom = new THREE.Mesh(boomGeo, shared.titaniumMat);
    boom.position.set(0.28, -0.08, 0.13);
    boom.rotation.y = -0.52;
    this.pilotHeadGroup.add(boom);

    const micTipGeo = this.trackGeo(new THREE.SphereGeometry(0.018, 8, 6));
    const micTip = new THREE.Mesh(micTipGeo, shared.cyanGlowMat);
    micTip.position.set(0.19, -0.10, 0.24);
    this.pilotHeadGroup.add(micTip);

    this.pilotTorsoGroup.add(this.pilotHeadGroup);
    pilotRoot.add(this.pilotTorsoGroup);
    this.bathysphereGroup.add(pilotRoot);

    // Invisible raycast hit sphere for Bathysphere inspection
    const bathHitGeo = this.trackGeo(new THREE.SphereGeometry(1.75, 12, 10));
    const invisibleHitMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      })
    );
    this.bathysphereHitMesh = new THREE.Mesh(bathHitGeo, invisibleHitMat);
    this.bathysphereHitMesh.userData.assetId = "bathysphere";
    this.bathysphereGroup.add(this.bathysphereHitMesh);
    this.root.add(this.bathysphereGroup);

    // =========================================================================
    // 2. GIANT BIOLUMINESCENT DEEP-SEA MANTA RAY + BIO-CONTACT TRACKING HALO
    // =========================================================================
    this.mantaGroup.name = "bioluminescent-manta-ray";

    const mantaDorsalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x104c6e,
        emissive: 0x0e4f70,
        emissiveIntensity: 0.62,
        roughness: 0.36,
        metalness: 0.24,
      })
    );
    const mantaBellyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6ec2db,
        emissive: 0x1e607c,
        emissiveIntensity: 0.36,
        roughness: 0.46,
        metalness: 0.10,
      })
    );
    this.mantaBiolumMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x5efcf2,
        transparent: true,
        opacity: 0.94,
      })
    );

    // Hydrodynamic diamond body
    const mantaBodyGeo = this.trackGeo(new THREE.SphereGeometry(0.62, 18, 12));
    const mantaBody = new THREE.Mesh(mantaBodyGeo, mantaDorsalMat);
    mantaBody.scale.set(1.12, 0.25, 1.55);
    this.mantaGroup.add(mantaBody);

    const mantaBellyGeo = this.trackGeo(new THREE.SphereGeometry(0.56, 14, 10));
    const mantaBelly = new THREE.Mesh(mantaBellyGeo, mantaBellyMat);
    mantaBelly.position.set(0, -0.055, 0.04);
    mantaBelly.scale.set(1.0, 0.20, 1.38);
    this.mantaGroup.add(mantaBelly);

    // Twin forward cephalic lobes + glowing lateral eyes
    const lobeGeo = this.trackGeo(new THREE.ConeGeometry(0.09, 0.48, 8));
    lobeGeo.rotateX(Math.PI / 2);
    const mantaEyeGeo = this.trackGeo(new THREE.SphereGeometry(0.042, 8, 6));
    for (const side of [-1, 1]) {
      const lobe = new THREE.Mesh(lobeGeo, mantaDorsalMat);
      lobe.position.set(side * 0.28, -0.01, 0.96);
      lobe.rotation.y = -side * 0.16;
      this.mantaGroup.add(lobe);

      const mEye = new THREE.Mesh(mantaEyeGeo, this.mantaBiolumMat);
      mEye.position.set(side * 0.44, 0.04, 0.62);
      this.mantaGroup.add(mEye);
    }

    // Bioluminescent dorsal chevrons along spine
    const chevGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.028, 0.075));
    for (let i = 0; i < 4; i++) {
      const chev = new THREE.Mesh(chevGeo, this.mantaBiolumMat);
      chev.position.set(0, 0.15 - i * 0.014, 0.42 - i * 0.28);
      chev.scale.x = 1.0 - i * 0.16;
      this.mantaGroup.add(chev);
    }

    // Multi-segment swept articulated pectoral wings (ExtrudeGeometry w/ normalized planar UVs)
    const innerWingShape = new THREE.Shape();
    innerWingShape.moveTo(0, 0.68);
    innerWingShape.lineTo(1.18, 0.08);
    innerWingShape.lineTo(1.12, -0.58);
    innerWingShape.lineTo(0, -0.64);
    innerWingShape.closePath();
    const innerWingGeo = normalizeExtrudeUvs(
      this.trackGeo(
        new THREE.ExtrudeGeometry(innerWingShape, {
          depth: 0.075,
          bevelEnabled: true,
          bevelThickness: 0.025,
          bevelSize: 0.022,
          bevelSegments: 2,
        })
      ),
      0.6
    );
    innerWingGeo.rotateX(-Math.PI / 2);
    innerWingGeo.translate(0, -0.035, 0);

    const outerWingShape = new THREE.Shape();
    outerWingShape.moveTo(0, 0.24);
    outerWingShape.lineTo(1.02, -0.32);
    outerWingShape.lineTo(0.86, -0.54);
    outerWingShape.lineTo(0, -0.44);
    outerWingShape.closePath();
    const outerWingGeo = normalizeExtrudeUvs(
      this.trackGeo(
        new THREE.ExtrudeGeometry(outerWingShape, {
          depth: 0.046,
          bevelEnabled: true,
          bevelThickness: 0.016,
          bevelSize: 0.014,
          bevelSegments: 2,
        })
      ),
      0.7
    );
    outerWingGeo.rotateX(-Math.PI / 2);
    outerWingGeo.translate(0, -0.022, 0);

    const wingStripeGeo = this.trackGeo(new THREE.BoxGeometry(0.92, 0.026, 0.065));
    const tipStripeGeo = this.trackGeo(new THREE.BoxGeometry(0.76, 0.022, 0.048));

    const buildMantaWing = (side: -1 | 1): { inner: THREE.Group; outer: THREE.Group } => {
      const inner = new THREE.Group();
      inner.position.set(side * 0.42, 0, 0.02);

      const innerMesh = new THREE.Mesh(innerWingGeo, mantaDorsalMat);
      innerMesh.scale.x = side;
      inner.add(innerMesh);

      const stripe = new THREE.Mesh(wingStripeGeo, this.mantaBiolumMat);
      stripe.position.set(side * 0.56, 0.072, 0.14);
      stripe.rotation.y = side * 0.34;
      inner.add(stripe);

      const outer = new THREE.Group();
      outer.position.set(side * 1.12, 0, -0.14);
      const outerMesh = new THREE.Mesh(outerWingGeo, mantaDorsalMat);
      outerMesh.scale.x = side;
      outer.add(outerMesh);

      const tipStripe = new THREE.Mesh(tipStripeGeo, this.mantaBiolumMat);
      tipStripe.position.set(side * 0.46, 0.048, -0.14);
      tipStripe.rotation.y = side * 0.42;
      outer.add(tipStripe);

      inner.add(outer);
      return { inner, outer };
    };

    const leftW = buildMantaWing(-1);
    const rightW = buildMantaWing(1);
    this.mantaLeftInnerWing = leftW.inner;
    this.mantaLeftOuterWing = leftW.outer;
    this.mantaRightInnerWing = rightW.inner;
    this.mantaRightOuterWing = rightW.outer;
    this.mantaGroup.add(this.mantaLeftInnerWing, this.mantaRightInnerWing);

    // Articulated 2-segment whip tail
    const tail1Geo = this.trackGeo(new THREE.CylinderGeometry(0.024, 0.068, 0.92, 8));
    tail1Geo.rotateX(Math.PI / 2);
    tail1Geo.translate(0, 0, -0.46);
    this.mantaTailSeg1 = new THREE.Group();
    this.mantaTailSeg1.position.set(0, 0, -0.84);
    this.mantaTailSeg1.add(new THREE.Mesh(tail1Geo, mantaDorsalMat));

    const tail2Geo = this.trackGeo(new THREE.CylinderGeometry(0.008, 0.024, 0.98, 6));
    tail2Geo.rotateX(Math.PI / 2);
    tail2Geo.translate(0, 0, -0.49);
    this.mantaTailSeg2 = new THREE.Group();
    this.mantaTailSeg2.position.set(0, 0, -0.90);
    this.mantaTailSeg2.add(new THREE.Mesh(tail2Geo, mantaDorsalMat));
    this.mantaTailSeg1.add(this.mantaTailSeg2);
    this.mantaGroup.add(this.mantaTailSeg1);

    // Translucent Bio-Contact Sonar Tracking Halo Ring (blooms during BIO_CONTACT)
    this.mantaBioHaloGroup = new THREE.Group();
    this.mantaBioHaloMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const haloRingGeo = this.trackGeo(new THREE.TorusGeometry(1.92, 0.032, 8, 42));
    haloRingGeo.rotateX(Math.PI / 2);
    this.mantaBioHaloGroup.add(new THREE.Mesh(haloRingGeo, this.mantaBioHaloMat));
    const haloInnerGeo = this.trackGeo(new THREE.TorusGeometry(1.48, 0.018, 6, 32));
    haloInnerGeo.rotateX(Math.PI / 2);
    this.mantaBioHaloGroup.add(new THREE.Mesh(haloInnerGeo, this.mantaBioHaloMat));
    this.mantaGroup.add(this.mantaBioHaloGroup);

    const mantaHitGeo = this.trackGeo(new THREE.BoxGeometry(4.2, 0.9, 3.2));
    this.mantaHitMesh = new THREE.Mesh(mantaHitGeo, invisibleHitMat);
    this.mantaHitMesh.userData.assetId = "manta";
    this.mantaGroup.add(this.mantaHitMesh);
    this.root.add(this.mantaGroup);

    // =========================================================================
    // 3. SCHOOL OF 18 BIOLUMINESCENT DEEP-SEA LANTERN FISH (2 INSTANCED CALLS)
    // =========================================================================
    const fishBodyGeo = this.trackGeo(new THREE.OctahedronGeometry(0.12, 0));
    fishBodyGeo.scale(0.55, 0.72, 1.95);
    const fishBodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x164e63,
        emissive: 0x0b3a4f,
        emissiveIntensity: 0.45,
        roughness: 0.34,
        metalness: 0.42,
      })
    );
    this.fishBodyInstanced = new THREE.InstancedMesh(fishBodyGeo, fishBodyMat, LANTERN_FISH_COUNT);

    const fishGlowGeo = this.trackGeo(new THREE.SphereGeometry(0.055, 8, 6));
    this.fishGlowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.92,
      })
    );
    this.fishGlowInstanced = new THREE.InstancedMesh(fishGlowGeo, this.fishGlowMat, LANTERN_FISH_COUNT);

    for (let i = 0; i < LANTERN_FISH_COUNT; i++) {
      this.fishSeeds.push({
        offsetAngle: (i / LANTERN_FISH_COUNT) * Math.PI * 2,
        radius: 1.45 + ((i * 37) % 10) * 0.24,
        verticalOffset: (((i * 19) % 11) - 5) * 0.16,
        speedMul: 0.78 + ((i * 13) % 7) * 0.08,
        scale: 0.72 + ((i * 23) % 6) * 0.11,
        phase: i * 0.73,
      });
    }
    this.root.add(this.fishBodyInstanced, this.fishGlowInstanced);

    // =========================================================================
    // 4. ACTIVE MULTIBEAM SONAR PING WAVEFRONT RINGS (AUV -> SEABED)
    // =========================================================================
    const pingRingGeo = this.trackGeo(new THREE.TorusGeometry(1.0, 0.052, 8, 36));
    pingRingGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < PING_RING_COUNT; i++) {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: i === 1 ? 0x34d399 : 0x38e8ff,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const ring = new THREE.Mesh(pingRingGeo, mat);
      this.pingRings.push(ring);
      this.pingRingMats.push(mat);
      this.root.add(ring);
    }

    // =========================================================================
    // 5. PHASE 4 EMERALD SEABED TELEMETRY BEACON LOCK-IN RIG
    // =========================================================================
    this.beaconLockGroup.name = "seabed-emerald-lock-rig";
    this.beaconRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const lockOuterGeo = this.trackGeo(new THREE.TorusGeometry(1.45, 0.045, 8, 36));
    lockOuterGeo.rotateX(Math.PI / 2);
    this.beaconOuterRing = new THREE.Mesh(lockOuterGeo, this.beaconRingMat);
    this.beaconOuterRing.position.y = 0.85;
    this.beaconLockGroup.add(this.beaconOuterRing);

    const lockInnerGeo = this.trackGeo(new THREE.TorusGeometry(0.95, 0.034, 8, 28, Math.PI * 1.45));
    lockInnerGeo.rotateX(Math.PI / 2);
    this.beaconInnerRing = new THREE.Mesh(lockInnerGeo, this.beaconRingMat);
    this.beaconInnerRing.position.y = 1.42;
    this.beaconLockGroup.add(this.beaconInnerRing);

    const pillarGeo = this.trackGeo(new THREE.CylinderGeometry(0.16, 0.42, 5.4, 14, 1, true));
    pillarGeo.translate(0, 2.7, 0);
    this.beaconPillarMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.beaconPillarMesh = new THREE.Mesh(pillarGeo, this.beaconPillarMat);
    this.beaconPillarMesh.position.y = 0.25;
    this.beaconLockGroup.add(this.beaconPillarMesh);
    this.root.add(this.beaconLockGroup);

    // =========================================================================
    // 6. DYNAMIC BATHYSPHERE ACOUSTIC TELEMETRY UPLINK BEAM
    // =========================================================================
    const beamCylGeo = this.trackGeo(new THREE.CylinderGeometry(0.036, 0.078, 1.0, 8, 1, true));
    this.uplinkBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.uplinkBeamMesh = new THREE.Mesh(beamCylGeo, this.uplinkBeamMat);
    this.root.add(this.uplinkBeamMesh);
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.ownedGeos.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.ownedMats.push(mat);
    return mat;
  }

  /**
   * Zero-allocation per-frame update of all Wave 18 Living World actors.
   */
  public update(
    dt: number,
    elapsedSec: number,
    k: LivingAbyssalKinematics,
    auvPos: THREE.Vector3,
    auvGroundY: number,
    beaconPos: THREE.Vector3
  ): void {
    // 1. Bathysphere Pod & Thrusters & Console
    this.bathysphereGroup.position.set(k.podPosX, k.podPosY, k.podPosZ);
    this.bathysphereGroup.rotation.set(k.podPitch, k.podYaw, k.podRoll);
    this.leftThrusterProp.rotation.z = k.podThrusterSpinRad;
    this.rightThrusterProp.rotation.z = -k.podThrusterSpinRad;

    this.spotBeamMat.opacity = k.podSpotOpacity;
    const screenBright = 0.72 + 0.28 * Math.min(1, k.consolePulse);
    this.consoleScreenMat.color.setRGB(screenBright, Math.min(1, screenBright * 1.04), 1.0);
    this.consoleScanBar.position.y = 0.34 + k.consoleScanPos * 0.16;

    // 2. Sculpted Scientist Pilot Breathing, Head Tracking, Natural Blinking & Hand Gestures
    this.pilotTorsoGroup.position.y = k.pilotBreath;
    this.pilotHeadGroup.rotation.set(k.pilotHeadPitch, k.pilotHeadYaw, 0);

    // Blink angle: -0.58 open -> +0.92 closed
    const lidRot = -0.58 + k.pilotBlink * 1.50;
    this.pilotLeftEyelid.rotation.x = lidRot;
    this.pilotRightEyelid.rotation.x = lidRot;

    this.pilotLeftBrow.position.y = 0.076 + k.pilotBrowLift;
    this.pilotRightBrow.position.y = 0.076 + k.pilotBrowLift;

    this.pilotLeftArmPivot.rotation.set(k.pilotLeftArmPitch, 0.12, 0.08);
    this.pilotRightArmPivot.rotation.set(k.pilotRightArmPitch, k.pilotRightArmYaw, -0.08);

    // Subtle badge color shift by phase
    if (k.activePhase === "SEABED_LOCK") {
      this.pilotChestBadgeMat.color.setHex(0x10b981);
    } else if (k.activePhase === "BIO_CONTACT") {
      this.pilotChestBadgeMat.color.setHex(0x2dd4bf);
    } else if (k.activePhase === "MULTIBEAM_PING") {
      this.pilotChestBadgeMat.color.setHex(0x67e8f9);
    } else {
      this.pilotChestBadgeMat.color.setHex(0xf59e0b);
    }

    // 3. Bioluminescent Deep-Sea Manta Ray Traveling-Wave Wings & Bio Halo
    this.mantaGroup.position.set(k.mantaPosX, k.mantaPosY, k.mantaPosZ);
    this.mantaGroup.rotation.set(k.mantaPitch, k.mantaYaw, k.mantaRoll);

    const flapInner = Math.sin(k.mantaWingPhase) * 0.34;
    const flapOuter = Math.sin(k.mantaWingPhase - 0.88) * 0.42;
    this.mantaLeftInnerWing.rotation.z = -flapInner;
    this.mantaLeftOuterWing.rotation.z = -flapOuter;
    this.mantaRightInnerWing.rotation.z = flapInner;
    this.mantaRightOuterWing.rotation.z = flapOuter;

    this.mantaTailSeg1.rotation.y = Math.sin(k.mantaWingPhase * 0.75) * 0.16;
    this.mantaTailSeg2.rotation.y = Math.sin(k.mantaWingPhase * 0.75 - 0.9) * 0.24;

    this.scratchColorA.setHex(0x14b8a6);
    this.scratchColorB.setHex(0x67f8ff);
    this.mantaBiolumMat.color.copy(this.scratchColorA).lerp(this.scratchColorB, k.mantaBiolumGlow);
    this.mantaBiolumMat.opacity = 0.48 + 0.52 * k.mantaBiolumGlow;

    this.mantaBioHaloMat.opacity = k.bioLockOpacity * (0.48 + 0.18 * Math.sin(elapsedSec * 4.2));
    this.mantaBioHaloGroup.visible = k.bioLockOpacity > 0.03;
    this.mantaBioHaloGroup.rotation.y = elapsedSec * 0.95;

    // 4. Bioluminescent Lantern Fish School (Zero-GC InstancedMesh updates)
    this.schoolTime += dt * k.schoolSpeedScale;
    this.fishGlowMat.opacity = 0.52 + 0.48 * Math.min(1, k.schoolGlow);
    const st = this.schoolTime;
    for (let i = 0; i < LANTERN_FISH_COUNT; i++) {
      const s = this.fishSeeds[i];
      const ang = s.offsetAngle + st * 0.55 * s.speedMul;
      const fx = k.mantaPosX + Math.cos(ang) * s.radius;
      const fy = k.mantaPosY + s.verticalOffset + Math.sin(st * 1.4 + s.phase) * 0.26;
      const fz = k.mantaPosZ + Math.sin(ang) * (s.radius * 0.78);
      const yaw = Math.atan2(-Math.sin(ang) * s.radius, Math.cos(ang) * s.radius * 0.78);

      this.scratchDummy.position.set(fx, fy, fz);
      this.scratchDummy.rotation.set(0, yaw, Math.sin(st * 4.0 + s.phase) * 0.12);
      this.scratchDummy.scale.setScalar(s.scale);
      this.scratchDummy.updateMatrix();
      this.fishBodyInstanced.setMatrixAt(i, this.scratchDummy.matrix);

      // Bioluminescent photophore beacon right above fish head
      this.scratchDummy.position.set(
        fx + Math.sin(yaw) * 0.16 * s.scale,
        fy + 0.06 * s.scale,
        fz + Math.cos(yaw) * 0.16 * s.scale
      );
      this.scratchDummy.scale.setScalar(s.scale * (0.85 + 0.25 * Math.sin(elapsedSec * 5.0 + s.phase)));
      this.scratchDummy.updateMatrix();
      this.fishGlowInstanced.setMatrixAt(i, this.scratchDummy.matrix);
    }
    this.fishBodyInstanced.instanceMatrix.needsUpdate = true;
    this.fishGlowInstanced.instanceMatrix.needsUpdate = true;

    // 5. Active Multibeam Sonar Ping Wavefront Rings descending from AUV -> Seabed
    const dropSpan = Math.max(1.2, auvPos.y - 0.48 - (auvGroundY + 0.12));
    for (let i = 0; i < PING_RING_COUNT; i++) {
      const p = (k.pingWavePhase + i / PING_RING_COUNT) % 1;
      const ring = this.pingRings[i];
      const mat = this.pingRingMats[i];
      const radius = 0.45 + p * 3.85;
      ring.position.set(auvPos.x, auvPos.y - 0.48 - p * dropSpan, auvPos.z);
      ring.scale.set(radius, 1.0, radius * 0.48);
      const fadeEnvelope = Math.sin(p * Math.PI);
      mat.opacity = fadeEnvelope * k.pingRingIntensity * 0.85;
      ring.visible = mat.opacity > 0.025;
    }

    // 6. Phase 4 Emerald Seabed Telemetry Beacon Lock-In Rig
    this.beaconLockGroup.position.copy(beaconPos);
    const lockAmt = k.beaconLockProgress;
    this.beaconOuterRing.rotation.y = k.beaconRingSpinRad;
    this.beaconInnerRing.rotation.y = -k.beaconRingSpinRad * 1.45;
    const lockScale = 0.65 + 0.45 * lockAmt;
    this.beaconOuterRing.scale.setScalar(lockScale);
    this.beaconInnerRing.scale.setScalar(lockScale * (0.94 + 0.08 * Math.sin(elapsedSec * 4.5)));
    this.beaconRingMat.opacity = lockAmt * (0.58 + 0.22 * Math.sin(elapsedSec * 3.6));
    this.beaconPillarMat.opacity = Math.max(0, (lockAmt - 0.35) / 0.65) * 0.30;
    this.beaconLockGroup.visible = lockAmt > 0.12;

    // 7. Dynamic Bathysphere Acoustic Telemetry Uplink Beam (zero-alloc orientation)
    this.scratchStart.set(k.podPosX, k.podPosY - 1.42, k.podPosZ + 0.18);
    if (k.uplinkTarget === "MANTA") {
      this.scratchEnd.set(k.mantaPosX, k.mantaPosY, k.mantaPosZ);
      this.uplinkBeamMat.color.setHex(0x2dd4bf);
    } else if (k.uplinkTarget === "BEACON") {
      this.scratchEnd.set(beaconPos.x, beaconPos.y + 1.15, beaconPos.z);
      this.uplinkBeamMat.color.setHex(0x10b981);
    } else {
      this.scratchEnd.set(auvPos.x, auvPos.y + 0.15, auvPos.z);
      this.uplinkBeamMat.color.setHex(0x22d3ee);
    }

    this.scratchDir.subVectors(this.scratchEnd, this.scratchStart);
    const beamLen = this.scratchDir.length();
    if (beamLen > 0.25 && k.uplinkBeamOpacity > 0.03) {
      this.scratchMid.addVectors(this.scratchStart, this.scratchEnd).multiplyScalar(0.5);
      this.uplinkBeamMesh.position.copy(this.scratchMid);
      this.scratchDir.multiplyScalar(1 / beamLen);
      this.scratchQuat.setFromUnitVectors(this.scratchUp, this.scratchDir);
      this.uplinkBeamMesh.quaternion.copy(this.scratchQuat);
      this.uplinkBeamMesh.scale.set(1.0, beamLen, 1.0);
      this.uplinkBeamMat.opacity =
        k.uplinkBeamOpacity * (0.42 + 0.16 * Math.sin(elapsedSec * 5.2));
      this.uplinkBeamMesh.visible = true;
    } else {
      this.uplinkBeamMesh.visible = false;
    }
  }

  public dispose(): void {
    for (const geo of this.ownedGeos) {
      geo.dispose();
    }
    this.ownedGeos.length = 0;

    for (const mat of this.ownedMats) {
      mat.dispose();
    }
    this.ownedMats.length = 0;

    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures.length = 0;
  }
}
