import * as THREE from "three";
import type { LivingAbyssalKinematics } from "../engine/abyssalActivityDirector";

/**
 * Wave 21A Context-Authentic Non-Human Living World 3D Actors for Echo Sonar Ocean:
 *  1. Autonomous Benthic Acoustic Lander Tripod seated on the Mariana basalt ridge
 *     (3 splayed titanium legs + mud-mats, 3 amber syntactic buoyancy spheres, ruggedized
 *     CanvasTexture hydrophone waterfall modem, 360-deg rotating 4-arm hydrophone array,
 *     flashing optical recovery strobe beacon & 3-DOF hydraulic sediment-core sampler arm).
 *  2. Wingman HUGIN-6000 AUV flying in synchronized dual-swath formation alongside the
 *     lead yellow AUV, with live seafloor-conforming secondary MBES swath curtain &
 *     inter-AUV USBL acoustic sync beam.
 *  3. Bioluminescent Deep-Sea Manta Ray + Bioluminescent Abyssal Giant Squid + Animated
 *     School of 24 Deep-Sea Lanternfish (2 InstancedMesh calls) gliding through the SOFAR
 *     duct and reacting with shimmering bioluminescent pulse ripples when the 128-beam
 *     multibeam sonar sweeps past.
 *  4. Active Multibeam Sonar Ping Wavefront Rings, Phase 4 Emerald Seabed Telemetry
 *     Beacon Lock-In Rig & Dynamic Lander Acoustic Uplink Beam.
 *
 * Pure emissive + directional/hemisphere shading, ZERO human figures, ZERO per-frame
 * heap allocations, and exhaustive GPU dispose().
 */

export interface LivingAbyssalSharedMaterials {
  readonly titaniumMat: THREE.MeshStandardMaterial;
  readonly compositeAmberMat: THREE.MeshStandardMaterial;
  readonly obsidianMat: THREE.MeshStandardMaterial;
  readonly bronzeMat: THREE.MeshStandardMaterial;
  readonly cyanGlowMat: THREE.MeshBasicMaterial;
}

export type GroundElevationSampler = (worldX: number, worldZ: number) => number;

interface LanternFishSeed {
  readonly offsetAngle: number;
  readonly radius: number;
  readonly verticalOffset: number;
  readonly speedMul: number;
  readonly scale: number;
  readonly phase: number;
  readonly followSquid: boolean;
}

interface SquidArmPivot {
  readonly root: THREE.Group;
  readonly tip: THREE.Group;
  readonly phaseOffset: number;
  readonly baseAngle: number;
  readonly isTentacle: boolean;
}

const LANTERN_FISH_COUNT = 24;
const PING_RING_COUNT = 3;
const WINGMAN_SWATH_SAMPLES = 16;

function createLanderHydrophoneTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Deep oceanographic hydrophone spectrogram backdrop
  ctx.fillStyle = "#031424";
  ctx.fillRect(0, 0, 256, 128);

  // Multibeam bathymetric waterfall scanlines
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

  // Right-side SOFAR hydrophone trace pane
  ctx.fillStyle = "#051d33";
  ctx.fillRect(182, 16, 66, 90);
  ctx.strokeStyle = "#14b8a6";
  ctx.lineWidth = 1.4;
  ctx.strokeRect(182, 16, 66, 90);

  // Three curved SOFAR duct acoustic rays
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
  ctx.fillText("BENTHIC HYDROPHONE 128B", 8, 10);
  ctx.fillStyle = "#34d399";
  ctx.fillText("USBL SYNC", 184, 10);

  // Bottom bar telemetry meter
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

/** Connects two local 3D points cleanly with a scaled & oriented cylinder strut. */
function orientStrutBetween(
  mesh: THREE.Mesh,
  start: THREE.Vector3,
  end: THREE.Vector3,
  upAxis: THREE.Vector3
): void {
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  mesh.position.addVectors(start, end).multiplyScalar(0.5);
  if (len > 1e-4) {
    dir.multiplyScalar(1 / len);
    mesh.quaternion.setFromUnitVectors(upAxis, dir);
    mesh.scale.set(1, len, 1);
  }
}

export class LivingAbyssalWorld {
  public readonly root = new THREE.Group();
  public readonly landerGroup = new THREE.Group();
  public readonly landerHitMesh: THREE.Mesh;
  public readonly wingmanGroup = new THREE.Group();
  public readonly wingmanHitMesh: THREE.Mesh;
  public readonly mantaGroup = new THREE.Group();
  public readonly mantaHitMesh: THREE.Mesh;
  public readonly squidGroup = new THREE.Group();
  public readonly squidHitMesh: THREE.Mesh;

  // Autonomous Benthic Acoustic Lander Tripod animation handles
  private readonly landerHydrophoneArray: THREE.Group;
  private readonly landerAcousticRing: THREE.Mesh;
  private readonly landerAcousticRingMat: THREE.MeshBasicMaterial;
  private readonly landerStrobeMat: THREE.MeshBasicMaterial;
  private readonly landerStrobeHalo: THREE.Mesh;
  private readonly landerStrobeHaloMat: THREE.MeshBasicMaterial;
  private readonly landerArmTurret: THREE.Group;
  private readonly landerArmBoom: THREE.Group;
  private readonly landerArmForearm: THREE.Group;
  private readonly landerCoreSample: THREE.Mesh;
  private readonly landerCoreLaserRing: THREE.Mesh;
  private readonly landerCoreLaserMat: THREE.MeshBasicMaterial;
  private readonly landerStatusLedMat: THREE.MeshBasicMaterial;
  private readonly consoleScanBar: THREE.Mesh;
  private readonly consoleScreenMat: THREE.MeshBasicMaterial;

  // Wingman HUGIN-6000 AUV & Dual-Swath Formation handles
  private readonly wingmanPropeller: THREE.Group;
  private readonly wingmanStrobeMat: THREE.MeshBasicMaterial;
  private readonly wingmanSwathGeo: THREE.BufferGeometry;
  private readonly wingmanSwathMat: THREE.MeshBasicMaterial;
  private readonly wingmanSwathMesh: THREE.Mesh;
  private readonly wingmanSwathEdgeGeo: THREE.BufferGeometry;
  private readonly wingmanSwathEdgeMat: THREE.LineBasicMaterial;
  private readonly wingmanSwathEdge: THREE.Line;
  private readonly auvSyncBeamMesh: THREE.Mesh;
  private readonly auvSyncBeamMat: THREE.MeshBasicMaterial;

  // Bioluminescent Manta Ray & Swath-Reactive Shimmer Ripple handles
  private readonly mantaLeftInnerWing: THREE.Group;
  private readonly mantaLeftOuterWing: THREE.Group;
  private readonly mantaRightInnerWing: THREE.Group;
  private readonly mantaRightOuterWing: THREE.Group;
  private readonly mantaTailSeg1: THREE.Group;
  private readonly mantaTailSeg2: THREE.Group;
  private readonly mantaBiolumMat: THREE.MeshBasicMaterial;
  private readonly mantaBioHaloGroup: THREE.Group;
  private readonly mantaBioHaloMat: THREE.MeshBasicMaterial;
  private readonly mantaShimmerRing: THREE.Mesh;
  private readonly mantaShimmerMat: THREE.MeshBasicMaterial;

  // Bioluminescent Abyssal Giant Squid & Swath-Reactive Shimmer handles
  private readonly squidMantleGroup: THREE.Group;
  private readonly squidLeftFin: THREE.Group;
  private readonly squidRightFin: THREE.Group;
  private readonly squidArms: SquidArmPivot[] = [];
  private readonly squidBiolumMat: THREE.MeshBasicMaterial;
  private readonly squidShimmerRing: THREE.Mesh;
  private readonly squidShimmerMat: THREE.MeshBasicMaterial;

  // Bioluminescent Lanternfish School (2 InstancedMesh draw calls)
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

  // Dynamic Lander Acoustic Telemetry Uplink Beam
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
  private readonly scratchColorC = new THREE.Color();
  private readonly wingmanHitX = new Float32Array(WINGMAN_SWATH_SAMPLES + 1);
  private readonly wingmanHitY = new Float32Array(WINGMAN_SWATH_SAMPLES + 1);
  private schoolTime = 0;

  public constructor(shared: LivingAbyssalSharedMaterials) {
    this.root.name = "wave21a-abyssal-robotics-ecosystem";

    const invisibleHitMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      })
    );

    // =========================================================================
    // 1. AUTONOMOUS BENTHIC ACOUSTIC LANDER TRIPOD (SEABED OBSERVATORY RIG)
    // =========================================================================
    this.landerGroup.name = "autonomous-benthic-acoustic-lander";

    const unitCylGeo = this.trackGeo(new THREE.CylinderGeometry(0.058, 0.068, 1.0, 10));
    const braceCylGeo = this.trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 1.0, 8));
    const shockSleeveGeo = this.trackGeo(new THREE.CylinderGeometry(0.088, 0.082, 0.44, 10));
    const mudMatGeo = this.trackGeo(new THREE.CylinderGeometry(0.32, 0.39, 0.09, 14));
    const mudRimGeo = this.trackGeo(new THREE.TorusGeometry(0.35, 0.024, 8, 18));
    mudRimGeo.rotateX(Math.PI / 2);

    const legAngles = [Math.PI / 6, (Math.PI * 5) / 6, (Math.PI * 3) / 2];
    const legTopPts: THREE.Vector3[] = [];
    const legMidPts: THREE.Vector3[] = [];
    const upAxis = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < 3; i++) {
      const a = legAngles[i];
      const topPt = new THREE.Vector3(Math.cos(a) * 0.88, 1.44, Math.sin(a) * 0.88);
      const footPt = new THREE.Vector3(Math.cos(a) * 1.66, 0.06, Math.sin(a) * 1.66);
      const midPt = new THREE.Vector3().lerpVectors(footPt, topPt, 0.48);
      legTopPts.push(topPt);
      legMidPts.push(midPt);

      const legStrut = new THREE.Mesh(unitCylGeo, shared.titaniumMat);
      orientStrutBetween(legStrut, footPt, topPt, upAxis);
      this.landerGroup.add(legStrut);

      const sleeve = new THREE.Mesh(shockSleeveGeo, shared.obsidianMat);
      sleeve.position.lerpVectors(footPt, topPt, 0.36);
      sleeve.quaternion.copy(legStrut.quaternion);
      this.landerGroup.add(sleeve);

      const mudMat = new THREE.Mesh(mudMatGeo, shared.obsidianMat);
      mudMat.position.set(footPt.x, 0.05, footPt.z);
      this.landerGroup.add(mudMat);

      const mudRim = new THREE.Mesh(mudRimGeo, shared.titaniumMat);
      mudRim.position.set(footPt.x, 0.095, footPt.z);
      this.landerGroup.add(mudRim);
    }

    // Structural triangular cross-braces tying all 3 tripod legs cleanly
    for (let i = 0; i < 3; i++) {
      const next = (i + 1) % 3;
      const brace = new THREE.Mesh(braceCylGeo, shared.titaniumMat);
      orientStrutBetween(brace, legMidPts[i], legMidPts[next], upAxis);
      this.landerGroup.add(brace);
    }

    // Main hexagonal titanium-obsidian instrument chassis deck
    const deckGeo = this.trackGeo(new THREE.CylinderGeometry(1.16, 1.24, 0.24, 6));
    const deckMesh = new THREE.Mesh(deckGeo, shared.obsidianMat);
    deckMesh.position.y = 1.46;
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    this.landerGroup.add(deckMesh);

    // Machined titanium bumper guard ring around upper deck
    const guardRingGeo = this.trackGeo(new THREE.TorusGeometry(1.20, 0.038, 10, 24));
    guardRingGeo.rotateX(Math.PI / 2);
    const guardRing = new THREE.Mesh(guardRingGeo, shared.titaniumMat);
    guardRing.position.y = 1.58;
    this.landerGroup.add(guardRing);

    // Central subsea titanium battery pressure cylinder & ballast release frame underneath
    const batteryGeo = this.trackGeo(new THREE.CylinderGeometry(0.46, 0.50, 0.72, 16));
    const batteryCyl = new THREE.Mesh(batteryGeo, shared.titaniumMat);
    batteryCyl.position.y = 0.98;
    this.landerGroup.add(batteryCyl);

    const ballastGeo = this.trackGeo(new THREE.BoxGeometry(0.62, 0.24, 0.62));
    const ballastBlock = new THREE.Mesh(ballastGeo, shared.obsidianMat);
    ballastBlock.position.y = 0.48;
    this.landerGroup.add(ballastBlock);

    // 3 Iconic High-Vis Amber Syntactic Glass Buoyancy Spheres in Titanium Hardhat Rings
    const floatGeo = this.trackGeo(new THREE.SphereGeometry(0.34, 16, 12));
    const floatBeltGeo = this.trackGeo(new THREE.TorusGeometry(0.35, 0.026, 8, 20));
    floatBeltGeo.rotateX(Math.PI / 2);
    const floatCollarGeo = this.trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.14, 12));
    for (let i = 0; i < 3; i++) {
      const a = legAngles[i];
      const fx = Math.cos(a) * 0.86;
      const fz = Math.sin(a) * 0.86;

      const pedestal = new THREE.Mesh(floatCollarGeo, shared.titaniumMat);
      pedestal.position.set(fx, 1.63, fz);
      this.landerGroup.add(pedestal);

      const floatSphere = new THREE.Mesh(floatGeo, shared.compositeAmberMat);
      floatSphere.position.set(fx, 1.96, fz);
      floatSphere.castShadow = true;
      this.landerGroup.add(floatSphere);

      const belt = new THREE.Mesh(floatBeltGeo, shared.obsidianMat);
      belt.position.set(fx, 1.96, fz);
      this.landerGroup.add(belt);
    }

    // Ruggedized Subsea Acoustic Modem & Hydrophone Waterfall Display facing +Z (3/4 toward camera)
    const modemGroup = new THREE.Group();
    modemGroup.position.set(-0.22, 1.72, 0.78);

    const modemBoxGeo = this.trackGeo(new THREE.BoxGeometry(0.96, 0.48, 0.24));
    const modemBox = new THREE.Mesh(modemBoxGeo, shared.obsidianMat);
    modemBox.rotation.x = -0.24;
    modemGroup.add(modemBox);

    const waterfallTex = createLanderHydrophoneTexture();
    if (waterfallTex) {
      this.ownedTextures.push(waterfallTex);
    }
    this.consoleScreenMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: waterfallTex ?? undefined,
      })
    );
    const screenGeo = this.trackGeo(new THREE.PlaneGeometry(0.86, 0.36));
    const screenMesh = new THREE.Mesh(screenGeo, this.consoleScreenMat);
    screenMesh.position.set(0, 0.02, 0.128);
    screenMesh.rotation.x = -0.24;
    modemGroup.add(screenMesh);

    const scanBarGeo = this.trackGeo(new THREE.PlaneGeometry(0.84, 0.036));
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
    this.consoleScanBar.position.set(0, 0.02, 0.136);
    this.consoleScanBar.rotation.x = -0.24;
    modemGroup.add(this.consoleScanBar);

    this.landerStatusLedMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    const ledGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.034, 0.04));
    for (let i = 0; i < 3; i++) {
      const led = new THREE.Mesh(ledGeo, i === 1 ? this.landerStatusLedMat : shared.cyanGlowMat);
      led.position.set(-0.26 + i * 0.26, -0.21, 0.16);
      modemGroup.add(led);
    }
    this.landerGroup.add(modemGroup);

    // Central 360-deg Rotating 4-Arm Hydrophone Cross-Array Mast
    const mastGeo = this.trackGeo(new THREE.CylinderGeometry(0.085, 0.13, 1.48, 12));
    const mast = new THREE.Mesh(mastGeo, shared.titaniumMat);
    mast.position.y = 2.30;
    this.landerGroup.add(mast);

    const mastCollarGeo = this.trackGeo(new THREE.CylinderGeometry(0.20, 0.24, 0.22, 14));
    const mastCollar = new THREE.Mesh(mastCollarGeo, shared.obsidianMat);
    mastCollar.position.y = 1.66;
    this.landerGroup.add(mastCollar);

    this.landerHydrophoneArray = new THREE.Group();
    this.landerHydrophoneArray.position.y = 3.04;

    const hubGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.21, 0.24, 14));
    this.landerHydrophoneArray.add(new THREE.Mesh(hubGeo, shared.obsidianMat));

    const domeCapGeo = this.trackGeo(new THREE.SphereGeometry(0.17, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55));
    const domeCap = new THREE.Mesh(domeCapGeo, shared.cyanGlowMat);
    domeCap.position.y = 0.11;
    this.landerHydrophoneArray.add(domeCap);

    const armBoomGeo = this.trackGeo(new THREE.CylinderGeometry(0.026, 0.032, 0.96, 8));
    armBoomGeo.rotateZ(Math.PI / 2);
    const hydroPodGeo = this.trackGeo(new THREE.CylinderGeometry(0.072, 0.062, 0.28, 12));
    const hydroRingGeo = this.trackGeo(new THREE.TorusGeometry(0.085, 0.018, 6, 16));
    hydroRingGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const armGrp = new THREE.Group();
      armGrp.rotation.y = a;

      const boom = new THREE.Mesh(armBoomGeo, shared.titaniumMat);
      boom.position.x = 0.50;
      armGrp.add(boom);

      const pod = new THREE.Mesh(hydroPodGeo, shared.bronzeMat);
      pod.position.set(0.96, 0.04, 0);
      armGrp.add(pod);

      const ring = new THREE.Mesh(hydroRingGeo, shared.cyanGlowMat);
      ring.position.set(0.96, 0.04, 0);
      armGrp.add(ring);

      this.landerHydrophoneArray.add(armGrp);
    }
    this.landerGroup.add(this.landerHydrophoneArray);

    // Expanding Cyan Acoustic Listening Wavefront Ring around Hydrophone Mast
    const acousticRingGeo = this.trackGeo(new THREE.TorusGeometry(1.0, 0.032, 8, 36));
    acousticRingGeo.rotateX(Math.PI / 2);
    this.landerAcousticRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38e8ff,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.landerAcousticRing = new THREE.Mesh(acousticRingGeo, this.landerAcousticRingMat);
    this.landerAcousticRing.position.y = 3.04;
    this.landerGroup.add(this.landerAcousticRing);

    // Flashing Deep-Sea Optical Recovery Strobe Beacon Mast (ZERO PointLights!)
    const strobePoleGeo = this.trackGeo(new THREE.CylinderGeometry(0.026, 0.038, 1.56, 8));
    const strobePole = new THREE.Mesh(strobePoleGeo, shared.titaniumMat);
    strobePole.position.set(-0.56, 2.34, -0.44);
    this.landerGroup.add(strobePole);

    const strobeGuardGeo = this.trackGeo(new THREE.TorusGeometry(0.11, 0.016, 6, 14));
    const strobeGuard = new THREE.Mesh(strobeGuardGeo, shared.obsidianMat);
    strobeGuard.position.set(-0.56, 3.16, -0.44);
    this.landerGroup.add(strobeGuard);

    this.landerStrobeMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    const strobeBulbGeo = this.trackGeo(new THREE.SphereGeometry(0.095, 12, 10));
    const strobeBulb = new THREE.Mesh(strobeBulbGeo, this.landerStrobeMat);
    strobeBulb.position.set(-0.56, 3.18, -0.44);
    this.landerGroup.add(strobeBulb);

    this.landerStrobeHaloMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const strobeHaloGeo = this.trackGeo(new THREE.SphereGeometry(0.28, 12, 10));
    this.landerStrobeHalo = new THREE.Mesh(strobeHaloGeo, this.landerStrobeHaloMat);
    this.landerStrobeHalo.position.set(-0.56, 3.18, -0.44);
    this.landerGroup.add(this.landerStrobeHalo);

    // Articulated 3-DOF Hydraulic Sediment-Core Sampler Arm (forward-center bay between front tripod legs)
    this.landerArmTurret = new THREE.Group();
    this.landerArmTurret.position.set(0.28, 1.38, 0.86);

    const turretGeo = this.trackGeo(new THREE.CylinderGeometry(0.15, 0.17, 0.18, 12));
    this.landerArmTurret.add(new THREE.Mesh(turretGeo, shared.titaniumMat));

    this.landerArmBoom = new THREE.Group();
    this.landerArmBoom.position.set(0, -0.04, 0.08);

    const boomArmGeo = this.trackGeo(new THREE.BoxGeometry(0.10, 0.11, 0.76));
    boomArmGeo.translate(0, 0, 0.36);
    this.landerArmBoom.add(new THREE.Mesh(boomArmGeo, shared.compositeAmberMat));

    const elbowJointGeo = this.trackGeo(new THREE.SphereGeometry(0.085, 10, 8));
    const elbowJoint = new THREE.Mesh(elbowJointGeo, shared.titaniumMat);
    elbowJoint.position.set(0, 0, 0.74);
    this.landerArmBoom.add(elbowJoint);

    this.landerArmForearm = new THREE.Group();
    this.landerArmForearm.position.set(0, 0, 0.74);

    const pistonHeadGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.13, 0.22, 12));
    pistonHeadGeo.translate(0, -0.11, 0);
    this.landerArmForearm.add(new THREE.Mesh(pistonHeadGeo, shared.obsidianMat));

    // Translucent polycarbonate sediment coring tube
    const tubeGlassMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x7ceeff,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    const tubeGeo = this.trackGeo(new THREE.CylinderGeometry(0.105, 0.105, 0.74, 14, 1, true));
    tubeGeo.translate(0, -0.58, 0);
    this.landerArmForearm.add(new THREE.Mesh(tubeGeo, tubeGlassMat));

    // Machined titanium cutting shoe at base of core barrel
    const shoeGeo = this.trackGeo(new THREE.CylinderGeometry(0.115, 0.095, 0.11, 14));
    shoeGeo.translate(0, -0.96, 0);
    this.landerArmForearm.add(new THREE.Mesh(shoeGeo, shared.titaniumMat));

    // Internal basalt sediment core sample column (grows as corer plunges in SEABED_LOCK)
    const sampleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b4b32,
        emissive: 0x26170b,
        emissiveIntensity: 0.28,
        roughness: 0.85,
        metalness: 0.1,
      })
    );
    const sampleGeo = this.trackGeo(new THREE.CylinderGeometry(0.086, 0.086, 0.62, 12));
    sampleGeo.translate(0, 0.31, 0);
    this.landerCoreSample = new THREE.Mesh(sampleGeo, sampleMat);
    this.landerCoreSample.position.y = -0.92;
    this.landerArmForearm.add(this.landerCoreSample);

    // Emerald laser-altimeter target ring at core contact
    const laserRingGeo = this.trackGeo(new THREE.TorusGeometry(0.28, 0.022, 8, 24));
    laserRingGeo.rotateX(Math.PI / 2);
    this.landerCoreLaserMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.landerCoreLaserRing = new THREE.Mesh(laserRingGeo, this.landerCoreLaserMat);
    this.landerCoreLaserRing.position.y = -1.0;
    this.landerArmForearm.add(this.landerCoreLaserRing);

    this.landerArmBoom.add(this.landerArmForearm);
    this.landerArmTurret.add(this.landerArmBoom);
    this.landerGroup.add(this.landerArmTurret);

    // Generous raycast hit cylinder for Benthic Lander inspection
    const landerHitGeo = this.trackGeo(new THREE.CylinderGeometry(1.75, 1.95, 3.6, 12));
    this.landerHitMesh = new THREE.Mesh(landerHitGeo, invisibleHitMat);
    this.landerHitMesh.position.y = 1.75;
    this.landerHitMesh.userData.assetId = "lander";
    this.landerGroup.add(this.landerHitMesh);
    this.root.add(this.landerGroup);

    // =========================================================================
    // 2. WINGMAN HUGIN-6000 AUV (SYNCHRONIZED DUAL-SWATH FORMATION)
    // =========================================================================
    this.wingmanGroup.name = "wingman-hugin-6000-auv";

    const wingmanHullMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x14919b,
        emissive: 0x093a47,
        emissiveIntensity: 0.34,
        roughness: 0.30,
        metalness: 0.56,
      })
    );
    const tealGlowMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x2dd4bf }));
    this.wingmanStrobeMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));

    // Sculpted Lathe torpedo hull matching lead HUGIN-6000 silhouette (0.92x sleek scale)
    const hullProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.0, -1.36),
      new THREE.Vector2(0.10, -1.21),
      new THREE.Vector2(0.20, -0.96),
      new THREE.Vector2(0.29, -0.62),
      new THREE.Vector2(0.34, -0.22),
      new THREE.Vector2(0.35, 0.30),
      new THREE.Vector2(0.33, 0.72),
      new THREE.Vector2(0.26, 1.03),
      new THREE.Vector2(0.16, 1.22),
      new THREE.Vector2(0.05, 1.32),
      new THREE.Vector2(0.0, 1.35),
    ];
    const wingHullGeo = this.trackGeo(new THREE.LatheGeometry(hullProfile, 22));
    wingHullGeo.rotateX(Math.PI / 2);
    const wingHullMesh = new THREE.Mesh(wingHullGeo, wingmanHullMat);
    wingHullMesh.castShadow = true;
    this.wingmanGroup.add(wingHullMesh);

    // Machined titanium payload collar + amber recovery visibility stripe
    const wingCollarGeo = this.trackGeo(new THREE.CylinderGeometry(0.358, 0.358, 0.52, 22));
    wingCollarGeo.rotateX(Math.PI / 2);
    const wingCollar = new THREE.Mesh(wingCollarGeo, shared.titaniumMat);
    wingCollar.position.z = 0.42;
    this.wingmanGroup.add(wingCollar);

    const wingmanStripeGeo = this.trackGeo(new THREE.CylinderGeometry(0.352, 0.352, 0.18, 20));
    wingmanStripeGeo.rotateX(Math.PI / 2);
    const wingmanStripe = new THREE.Mesh(wingmanStripeGeo, shared.compositeAmberMat);
    wingmanStripe.position.z = -0.34;
    this.wingmanGroup.add(wingmanStripe);

    // Under-belly MBES phased-array transducer gondola (ExtrudeGeometry w/ normalized UVs)
    const podShape = new THREE.Shape();
    podShape.moveTo(-0.20, 0);
    podShape.lineTo(0.20, 0);
    podShape.lineTo(0.14, -0.16);
    podShape.lineTo(-0.14, -0.16);
    podShape.closePath();
    const wingPodGeo = normalizeExtrudeUvs(
      this.trackGeo(
        new THREE.ExtrudeGeometry(podShape, {
          depth: 0.96,
          bevelEnabled: true,
          bevelThickness: 0.025,
          bevelSize: 0.02,
          bevelSegments: 2,
        })
      ),
      0.85
    );
    wingPodGeo.translate(0, -0.24, -0.42);
    this.wingmanGroup.add(new THREE.Mesh(wingPodGeo, shared.obsidianMat));

    const wingArrayGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 0.04, 0.84));
    const wingArray = new THREE.Mesh(wingArrayGeo, tealGlowMat);
    wingArray.position.set(0, -0.41, 0.06);
    this.wingmanGroup.add(wingArray);

    // 4 Beveled X-tail control hydrofoils @ +/-45 deg
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.49, -0.11);
    finShape.lineTo(0.42, -0.40);
    finShape.lineTo(0, -0.31);
    finShape.closePath();
    const wingFinGeo = normalizeExtrudeUvs(
      this.trackGeo(
        new THREE.ExtrudeGeometry(finShape, {
          depth: 0.028,
          bevelEnabled: true,
          bevelThickness: 0.01,
          bevelSize: 0.008,
          bevelSegments: 2,
        })
      ),
      0.9
    );
    wingFinGeo.translate(0.12, 0.15, -0.014);
    wingFinGeo.rotateY(Math.PI / 2);
    const xAngles = [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.25, -Math.PI * 0.75];
    for (const ang of xAngles) {
      const fin = new THREE.Mesh(wingFinGeo, shared.obsidianMat);
      fin.position.set(0, 0, -0.96);
      fin.rotation.z = ang;
      this.wingmanGroup.add(fin);
    }

    // Shrouded Kort nozzle + spinning 5-blade bronze propeller
    const shroudPts = [
      new THREE.Vector2(0.22, -0.14),
      new THREE.Vector2(0.27, -0.07),
      new THREE.Vector2(0.27, 0.07),
      new THREE.Vector2(0.23, 0.14),
      new THREE.Vector2(0.20, 0.07),
      new THREE.Vector2(0.20, -0.07),
      new THREE.Vector2(0.22, -0.14),
    ];
    const shroudGeo = this.trackGeo(new THREE.LatheGeometry(shroudPts, 20));
    shroudGeo.rotateX(Math.PI / 2);
    const shroudMesh = new THREE.Mesh(shroudGeo, shared.titaniumMat);
    shroudMesh.position.z = -1.30;
    this.wingmanGroup.add(shroudMesh);

    this.wingmanPropeller = new THREE.Group();
    this.wingmanPropeller.position.z = -1.30;
    const wHubGeo = this.trackGeo(new THREE.ConeGeometry(0.06, 0.22, 10));
    wHubGeo.rotateX(-Math.PI / 2);
    this.wingmanPropeller.add(new THREE.Mesh(wHubGeo, shared.bronzeMat));
    const wBladeGeo = this.trackGeo(new THREE.BoxGeometry(0.028, 0.17, 0.065));
    for (let i = 0; i < 5; i++) {
      const blade = new THREE.Mesh(wBladeGeo, shared.bronzeMat);
      const a = (i / 5) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 0.10, Math.sin(a) * 0.10, 0);
      blade.rotation.z = a;
      blade.rotation.y = 0.42;
      this.wingmanPropeller.add(blade);
    }
    this.wingmanGroup.add(this.wingmanPropeller);

    // Dorsal USBL acoustic sync mast + subtle forward LED beams
    const wMastGeo = this.trackGeo(new THREE.CylinderGeometry(0.024, 0.036, 0.32, 8));
    const wMast = new THREE.Mesh(wMastGeo, shared.titaniumMat);
    wMast.position.set(0, 0.44, -0.20);
    this.wingmanGroup.add(wMast);

    const wStrobeGeo = this.trackGeo(new THREE.SphereGeometry(0.062, 10, 8));
    const wStrobe = new THREE.Mesh(wStrobeGeo, this.wingmanStrobeMat);
    wStrobe.position.set(0, 0.62, -0.20);
    this.wingmanGroup.add(wStrobe);

    const wBeamGeo = this.trackGeo(new THREE.ConeGeometry(0.36, 1.9, 12, 1, true));
    wBeamGeo.rotateX(-Math.PI / 2);
    wBeamGeo.translate(0, 0, 0.98);
    const wBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    for (const side of [-1, 1]) {
      const beam = new THREE.Mesh(wBeamGeo, wBeamMat);
      beam.position.set(side * 0.20, -0.12, 0.98);
      beam.rotation.x = 0.22;
      this.wingmanGroup.add(beam);
    }

    const wingHitGeo = this.trackGeo(new THREE.BoxGeometry(1.4, 1.25, 3.1));
    this.wingmanHitMesh = new THREE.Mesh(wingHitGeo, invisibleHitMat);
    this.wingmanHitMesh.userData.assetId = "wingman";
    this.wingmanGroup.add(this.wingmanHitMesh);
    this.root.add(this.wingmanGroup);

    // Synchronized Wingman Secondary Multibeam Swath Curtain + Bottom Contour Edge
    const wFanPos = new Float32Array(WINGMAN_SWATH_SAMPLES * 3 * 3);
    this.wingmanSwathGeo = this.trackGeo(new THREE.BufferGeometry());
    this.wingmanSwathGeo.setAttribute("position", new THREE.BufferAttribute(wFanPos, 3));
    this.wingmanSwathMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.20,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.wingmanSwathMesh = new THREE.Mesh(this.wingmanSwathGeo, this.wingmanSwathMat);
    this.root.add(this.wingmanSwathMesh);

    const wEdgePos = new Float32Array((WINGMAN_SWATH_SAMPLES + 1) * 3);
    this.wingmanSwathEdgeGeo = this.trackGeo(new THREE.BufferGeometry());
    this.wingmanSwathEdgeGeo.setAttribute("position", new THREE.BufferAttribute(wEdgePos, 3));
    this.wingmanSwathEdgeMat = this.trackMat(
      new THREE.LineBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.82,
      })
    );
    this.wingmanSwathEdge = new THREE.Line(this.wingmanSwathEdgeGeo, this.wingmanSwathEdgeMat);
    this.root.add(this.wingmanSwathEdge);

    // Inter-AUV USBL Acoustic Formation Sync Link Beam
    const syncCylGeo = this.trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 1.0, 6, 1, true));
    this.auvSyncBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.auvSyncBeamMesh = new THREE.Mesh(syncCylGeo, this.auvSyncBeamMat);
    this.root.add(this.auvSyncBeamMesh);

    // =========================================================================
    // 3. GIANT BIOLUMINESCENT DEEP-SEA MANTA RAY + SWATH SHIMMER RIPPLE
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

    const mantaBodyGeo = this.trackGeo(new THREE.SphereGeometry(0.62, 18, 12));
    const mantaBody = new THREE.Mesh(mantaBodyGeo, mantaDorsalMat);
    mantaBody.scale.set(1.12, 0.25, 1.55);
    this.mantaGroup.add(mantaBody);

    const mantaBellyGeo = this.trackGeo(new THREE.SphereGeometry(0.56, 14, 10));
    const mantaBelly = new THREE.Mesh(mantaBellyGeo, mantaBellyMat);
    mantaBelly.position.set(0, -0.055, 0.04);
    mantaBelly.scale.set(1.0, 0.20, 1.38);
    this.mantaGroup.add(mantaBelly);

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

    const chevGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.028, 0.075));
    for (let i = 0; i < 4; i++) {
      const chev = new THREE.Mesh(chevGeo, this.mantaBiolumMat);
      chev.position.set(0, 0.15 - i * 0.014, 0.42 - i * 0.28);
      chev.scale.x = 1.0 - i * 0.16;
      this.mantaGroup.add(chev);
    }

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

    // Bio-Contact Sonar Tracking Halo Ring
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

    // Swath-Reactive Bioluminescent Shimmer Ripple Ring
    const shimmerRingGeo = this.trackGeo(new THREE.TorusGeometry(1.0, 0.04, 8, 36));
    shimmerRingGeo.rotateX(Math.PI / 2);
    this.mantaShimmerMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x67f8ff,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.mantaShimmerRing = new THREE.Mesh(shimmerRingGeo, this.mantaShimmerMat);
    this.root.add(this.mantaShimmerRing);

    const mantaHitGeo = this.trackGeo(new THREE.BoxGeometry(4.2, 0.9, 3.2));
    this.mantaHitMesh = new THREE.Mesh(mantaHitGeo, invisibleHitMat);
    this.mantaHitMesh.userData.assetId = "manta";
    this.mantaGroup.add(this.mantaHitMesh);
    this.root.add(this.mantaGroup);

    // =========================================================================
    // 4. BIOLUMINESCENT ABYSSAL GIANT SQUID (SOFAR DUCT CEPHALOPOD)
    // =========================================================================
    this.squidGroup.name = "bioluminescent-giant-squid";
    this.squidGroup.scale.setScalar(1.18);

    const squidMantleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b6cb7,
        emissive: 0x1e4e8c,
        emissiveIntensity: 0.85,
        roughness: 0.30,
        metalness: 0.24,
      })
    );
    this.squidBiolumMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x7df9ff,
        transparent: true,
        opacity: 0.92,
      })
    );

    this.squidMantleGroup = new THREE.Group();

    // Sculpted streamlined torpedo mantle (+Z is mantle apex / swimming direction)
    const mantlePts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 1.25),
      new THREE.Vector2(0.11, 1.02),
      new THREE.Vector2(0.24, 0.66),
      new THREE.Vector2(0.32, 0.18),
      new THREE.Vector2(0.31, -0.36),
      new THREE.Vector2(0.26, -0.78),
      new THREE.Vector2(0.22, -0.92),
    ];
    const mantleGeo = this.trackGeo(new THREE.LatheGeometry(mantlePts, 18));
    mantleGeo.rotateX(Math.PI / 2);
    this.squidMantleGroup.add(new THREE.Mesh(mantleGeo, squidMantleMat));

    // Longitudinal bioluminescent photophore strips along mantle
    const ribGeo = this.trackGeo(new THREE.BoxGeometry(0.032, 0.032, 1.48));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const rib = new THREE.Mesh(ribGeo, this.squidBiolumMat);
      rib.position.set(Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0.02);
      this.squidMantleGroup.add(rib);
    }

    // Twin undulating arrowhead lateral mantle fins (ExtrudeGeometry w/ planar UVs)
    const squidFinShape = new THREE.Shape();
    squidFinShape.moveTo(0, 0.56);
    squidFinShape.lineTo(0.68, 0.06);
    squidFinShape.lineTo(0.46, -0.44);
    squidFinShape.lineTo(0, -0.34);
    squidFinShape.closePath();
    const squidFinGeo = normalizeExtrudeUvs(
      this.trackGeo(
        new THREE.ExtrudeGeometry(squidFinShape, {
          depth: 0.035,
          bevelEnabled: true,
          bevelThickness: 0.012,
          bevelSize: 0.01,
          bevelSegments: 2,
        })
      ),
      0.8
    );
    squidFinGeo.rotateX(-Math.PI / 2);
    squidFinGeo.translate(0, -0.018, 0);

    this.squidLeftFin = new THREE.Group();
    this.squidLeftFin.position.set(-0.14, 0.02, 0.54);
    const lFinMesh = new THREE.Mesh(squidFinGeo, squidMantleMat);
    lFinMesh.scale.x = -1;
    this.squidLeftFin.add(lFinMesh);

    this.squidRightFin = new THREE.Group();
    this.squidRightFin.position.set(0.14, 0.02, 0.54);
    const rFinMesh = new THREE.Mesh(squidFinGeo, squidMantleMat);
    this.squidRightFin.add(rFinMesh);
    this.squidMantleGroup.add(this.squidLeftFin, this.squidRightFin);
    this.squidGroup.add(this.squidMantleGroup);

    // Sculpted cephalopod head & twin luminous deep-sea eyes
    const headGeo = this.trackGeo(new THREE.SphereGeometry(0.24, 14, 10));
    const squidHead = new THREE.Mesh(headGeo, squidMantleMat);
    squidHead.position.set(0, 0, -1.04);
    squidHead.scale.set(1.05, 0.92, 1.15);
    this.squidGroup.add(squidHead);

    const sqEyeGeo = this.trackGeo(new THREE.SphereGeometry(0.068, 10, 8));
    const sqEyeMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sqEyeGeo, sqEyeMat);
      eye.position.set(side * 0.21, 0.03, -1.02);
      this.squidGroup.add(eye);
    }

    // 6 Articulated Trailing Arms + 2 Longer Bioluminescent Feeding Tentacles
    const armSeg1Geo = this.trackGeo(new THREE.CylinderGeometry(0.026, 0.044, 0.95, 7));
    armSeg1Geo.rotateX(Math.PI / 2);
    armSeg1Geo.translate(0, 0, -0.475);

    const armSeg2Geo = this.trackGeo(new THREE.CylinderGeometry(0.010, 0.026, 0.95, 6));
    armSeg2Geo.rotateX(Math.PI / 2);
    armSeg2Geo.translate(0, 0, -0.475);

    const tentacleClubGeo = this.trackGeo(new THREE.SphereGeometry(0.055, 8, 6));

    for (let i = 0; i < 8; i++) {
      const isTentacle = i === 0 || i === 4;
      const ang = (i / 8) * Math.PI * 2;
      const rootPivot = new THREE.Group();
      rootPivot.position.set(Math.cos(ang) * 0.14, Math.sin(ang) * 0.12, -1.22);

      const seg1 = new THREE.Mesh(armSeg1Geo, squidMantleMat);
      if (isTentacle) seg1.scale.set(0.85, 0.85, 1.35);
      rootPivot.add(seg1);

      const tipPivot = new THREE.Group();
      tipPivot.position.set(0, 0, isTentacle ? -1.24 : -0.92);
      const seg2 = new THREE.Mesh(armSeg2Geo, squidMantleMat);
      if (isTentacle) seg2.scale.set(0.85, 0.85, 1.38);
      tipPivot.add(seg2);

      // Glowing bioluminescent photophore tip on feeding tentacles & alternating arms
      if (isTentacle || i % 2 === 1) {
        const club = new THREE.Mesh(tentacleClubGeo, this.squidBiolumMat);
        club.position.set(0, 0, isTentacle ? -1.26 : -0.88);
        club.scale.set(0.75, 0.75, 1.75);
        tipPivot.add(club);
      }

      rootPivot.add(tipPivot);
      this.squidGroup.add(rootPivot);
      this.squidArms.push({
        root: rootPivot,
        tip: tipPivot,
        phaseOffset: i * 0.78,
        baseAngle: ang,
        isTentacle,
      });
    }

    // Swath-Reactive Giant Squid Bioluminescent Shimmer Ring
    this.squidShimmerMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.squidShimmerRing = new THREE.Mesh(shimmerRingGeo, this.squidShimmerMat);
    this.root.add(this.squidShimmerRing);

    const squidHitGeo = this.trackGeo(new THREE.BoxGeometry(1.8, 1.1, 4.4));
    this.squidHitMesh = new THREE.Mesh(squidHitGeo, invisibleHitMat);
    this.squidHitMesh.position.z = -0.7;
    this.squidHitMesh.userData.assetId = "squid";
    this.squidGroup.add(this.squidHitMesh);
    this.root.add(this.squidGroup);

    // =========================================================================
    // 5. ANIMATED SCHOOL OF 24 DEEP-SEA LANTERNFISH (2 INSTANCED DRAW CALLS)
    // =========================================================================
    const fishBodyGeo = this.trackGeo(new THREE.OctahedronGeometry(0.12, 0));
    fishBodyGeo.scale(0.52, 0.68, 2.05);
    const fishBodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x164e63,
        emissive: 0x0b3a4f,
        emissiveIntensity: 0.48,
        roughness: 0.34,
        metalness: 0.42,
      })
    );
    this.fishBodyInstanced = new THREE.InstancedMesh(fishBodyGeo, fishBodyMat, LANTERN_FISH_COUNT);

    const fishGlowGeo = this.trackGeo(new THREE.SphereGeometry(0.056, 8, 6));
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
        radius: 1.4 + ((i * 37) % 10) * 0.23,
        verticalOffset: (((i * 19) % 11) - 5) * 0.16,
        speedMul: 0.78 + ((i * 13) % 7) * 0.08,
        scale: 0.70 + ((i * 23) % 6) * 0.11,
        phase: i * 0.68,
        followSquid: i >= 16,
      });
    }
    this.root.add(this.fishBodyInstanced, this.fishGlowInstanced);

    // =========================================================================
    // 6. ACTIVE MULTIBEAM SONAR PING WAVEFRONT RINGS (AUV -> SEABED)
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
    // 7. PHASE 4 EMERALD SEABED TELEMETRY BEACON LOCK-IN RIG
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
    // 8. DYNAMIC BENTHIC LANDER ACOUSTIC TELEMETRY UPLINK BEAM
    // =========================================================================
    const beamCylGeo = this.trackGeo(new THREE.CylinderGeometry(0.032, 0.068, 1.0, 8, 1, true));
    this.uplinkBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.34,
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

  private orientLinkBeam(
    mesh: THREE.Mesh,
    start: THREE.Vector3,
    end: THREE.Vector3
  ): number {
    this.scratchDir.subVectors(end, start);
    const len = this.scratchDir.length();
    if (len > 0.2) {
      this.scratchMid.addVectors(start, end).multiplyScalar(0.5);
      mesh.position.copy(this.scratchMid);
      this.scratchDir.multiplyScalar(1 / len);
      this.scratchQuat.setFromUnitVectors(this.scratchUp, this.scratchDir);
      mesh.quaternion.copy(this.scratchQuat);
      mesh.scale.set(1.0, len, 1.0);
    }
    return len;
  }

  /**
   * Zero-allocation per-frame update of all Wave 21A Non-Human Abyssal Actors.
   */
  public update(
    dt: number,
    elapsedSec: number,
    k: LivingAbyssalKinematics,
    auvPos: THREE.Vector3,
    auvYaw: number,
    auvGroundY: number,
    beaconPos: THREE.Vector3,
    landerGroundY: number,
    swathHalfWidthScene: number,
    swathVisible: boolean,
    sampleGroundY: GroundElevationSampler
  ): void {
    // 1. Autonomous Benthic Acoustic Lander Tripod (seated solidly on seabed ridge)
    this.landerGroup.position.set(k.landerPosX, landerGroundY - 0.06, k.landerPosZ);
    this.landerGroup.rotation.set(0, 0.65, 0);

    // Rotating 4-arm hydrophone array & expanding listening wavefront ring
    this.landerHydrophoneArray.rotation.y = k.landerHydrophoneYaw;
    const arPhase = k.landerAcousticRingPhase;
    const arRadius = 0.65 + arPhase * 2.45;
    this.landerAcousticRing.scale.set(arRadius, 1.0, arRadius);
    this.landerAcousticRingMat.opacity =
      Math.sin(arPhase * Math.PI) * k.landerAcousticRingOpacity * 0.72;
    this.landerAcousticRing.visible = this.landerAcousticRingMat.opacity > 0.025;

    // Flashing optical recovery strobe beacon (pure emissive/additive, ZERO PointLights)
    this.scratchColorA.setHex(0xb45309);
    this.scratchColorB.setHex(0xfef9c3);
    this.landerStrobeMat.color.copy(this.scratchColorA).lerp(this.scratchColorB, k.landerStrobeIntensity);
    const haloScale = 0.65 + k.landerStrobeIntensity * 1.15;
    this.landerStrobeHalo.scale.setScalar(haloScale);
    this.landerStrobeHaloMat.opacity = k.landerStrobeIntensity * 0.56;

    // Articulated 3-DOF hydraulic sediment-core sampler arm
    const deploy = k.landerCorerDeploy;
    this.landerArmTurret.rotation.y = k.landerArmTurretYaw;
    // Boom lowers smoothly from horizontal (+0.15 rad) down to +0.52 rad as corer plunges
    const boomPitch = 0.14 + deploy * 0.44;
    this.landerArmBoom.rotation.x = boomPitch;
    // Forearm counter-rotates cleanly so the sediment coring barrel plunges strictly vertical!
    this.landerArmForearm.rotation.x = -boomPitch;
    // Internal sediment core rises inside clear barrel as deploy approaches 1.0
    const sampleFill = Math.max(0.14, 0.18 + deploy * 0.78);
    this.landerCoreSample.scale.set(1, sampleFill, 1);
    this.landerCoreLaserMat.opacity = 0.20 + deploy * 0.72;
    this.landerCoreLaserRing.scale.setScalar(0.82 + 0.25 * deploy);

    // Lander hydrophone waterfall telemetry console & phase LEDs
    const screenBright = 0.74 + 0.26 * Math.min(1, k.consolePulse);
    this.consoleScreenMat.color.setRGB(screenBright, Math.min(1, screenBright * 1.04), 1.0);
    this.consoleScanBar.position.y = 0.02 + k.consoleScanPos * 0.13;

    if (k.activePhase === "SEABED_LOCK") {
      this.landerStatusLedMat.color.setHex(0x10b981);
    } else if (k.activePhase === "BIO_CONTACT") {
      this.landerStatusLedMat.color.setHex(0x2dd4bf);
    } else if (k.activePhase === "MULTIBEAM_PING") {
      this.landerStatusLedMat.color.setHex(0x67e8f9);
    } else {
      this.landerStatusLedMat.color.setHex(0xf59e0b);
    }

    // 2. Wingman HUGIN-6000 AUV flying in Synchronized Dual-Swath Formation
    const forwardSign = Math.cos(auvYaw) >= 0 ? 1 : -1;
    const wx = Math.max(-10.8, Math.min(10.8, auvPos.x + k.wingmanOffsetX));
    const wz = Math.max(-10.8, Math.min(10.8, auvPos.z + k.wingmanOffsetZ * forwardSign));
    const wGroundY = sampleGroundY(wx, wz);
    const wy = Math.max(wGroundY + 2.1, auvPos.y + k.wingmanOffsetY);

    this.wingmanGroup.position.set(wx, wy, wz);
    this.wingmanGroup.rotation.set(k.auvPitchOffset * 0.8, auvYaw, k.wingmanRoll);
    this.wingmanPropeller.rotation.z = k.wingmanPropSpinRad;

    const wStrobePulse = 0.55 + 0.45 * Math.sin(elapsedSec * 5.6 + 1.4);
    this.wingmanStrobeMat.color.setRGB(0.25 + 0.45 * wStrobePulse, 0.85 + 0.15 * wStrobePulse, 1.0);

    // Update Wingman synchronized secondary multibeam swath curtain conforming to seabed (zero alloc)
    this.wingmanSwathMesh.visible = swathVisible;
    this.wingmanSwathEdge.visible = swathVisible;
    if (swathVisible) {
      const wHalf = Math.min(4.6, swathHalfWidthScene * 0.62);
      const fanArr = (this.wingmanSwathGeo.attributes.position as THREE.BufferAttribute)
        .array as Float32Array;
      const edgeArr = (this.wingmanSwathEdgeGeo.attributes.position as THREE.BufferAttribute)
        .array as Float32Array;
      const wOriginY = wy - 0.41;

      for (let i = 0; i <= WINGMAN_SWATH_SAMPLES; i++) {
        const frac = -1 + (2 * i) / WINGMAN_SWATH_SAMPLES;
        const sx = Math.max(-12.5, Math.min(12.5, wx + frac * wHalf));
        const sy = sampleGroundY(sx, wz) + 0.09;
        this.wingmanHitX[i] = sx;
        this.wingmanHitY[i] = sy;
        edgeArr[i * 3] = sx;
        edgeArr[i * 3 + 1] = sy;
        edgeArr[i * 3 + 2] = wz;
      }

      for (let i = 0; i < WINGMAN_SWATH_SAMPLES; i++) {
        const b = i * 9;
        fanArr[b] = wx;
        fanArr[b + 1] = wOriginY;
        fanArr[b + 2] = wz;
        fanArr[b + 3] = this.wingmanHitX[i];
        fanArr[b + 4] = this.wingmanHitY[i];
        fanArr[b + 5] = wz;
        fanArr[b + 6] = this.wingmanHitX[i + 1];
        fanArr[b + 7] = this.wingmanHitY[i + 1];
        fanArr[b + 8] = wz;
      }
      this.wingmanSwathGeo.attributes.position.needsUpdate = true;
      this.wingmanSwathEdgeGeo.attributes.position.needsUpdate = true;
      this.wingmanSwathMat.opacity = 0.14 + 0.16 * k.wingmanSwathOpacity;
      this.wingmanSwathEdgeMat.opacity = 0.55 + 0.35 * k.wingmanSwathOpacity;
    }

    // Inter-AUV USBL Formation Sync Link Beam (Lead dorsal mast <-> Wingman dorsal mast)
    this.scratchStart.set(auvPos.x, auvPos.y + 0.62, auvPos.z - 0.2 * forwardSign);
    this.scratchEnd.set(wx, wy + 0.58, wz - 0.18 * forwardSign);
    const syncLen = this.orientLinkBeam(this.auvSyncBeamMesh, this.scratchStart, this.scratchEnd);
    this.auvSyncBeamMesh.visible = syncLen > 0.25;
    this.auvSyncBeamMat.opacity = 0.24 + 0.26 * k.wingmanSwathOpacity * (0.65 + 0.35 * Math.sin(elapsedSec * 6.0));

    // 3. Bioluminescent Deep-Sea Manta Ray + Swath-Reactive Shimmer Pulse Ripple
    this.mantaGroup.position.set(k.mantaPosX, k.mantaPosY, k.mantaPosZ);
    this.mantaGroup.rotation.set(k.mantaPitch, k.mantaYaw, k.mantaRoll);

    const mantaSwathDistZ = Math.abs(k.mantaPosZ - auvPos.z);
    const mantaSwathReact = Math.exp(-((mantaSwathDistZ / 3.8) ** 2));
    const mantaShimmerBoost = Math.min(1, k.mantaBiolumGlow + mantaSwathReact * 0.42);

    const flapInner = Math.sin(k.mantaWingPhase) * (0.34 + mantaSwathReact * 0.06);
    const flapOuter = Math.sin(k.mantaWingPhase - 0.88) * (0.42 + mantaSwathReact * 0.08);
    this.mantaLeftInnerWing.rotation.z = -flapInner;
    this.mantaLeftOuterWing.rotation.z = -flapOuter;
    this.mantaRightInnerWing.rotation.z = flapInner;
    this.mantaRightOuterWing.rotation.z = flapOuter;

    this.mantaTailSeg1.rotation.y = Math.sin(k.mantaWingPhase * 0.75) * 0.16;
    this.mantaTailSeg2.rotation.y = Math.sin(k.mantaWingPhase * 0.75 - 0.9) * 0.24;

    this.scratchColorA.setHex(0x14b8a6);
    this.scratchColorB.setHex(0x7cf8ff);
    this.scratchColorC.setHex(0xc4b5fd);
    this.mantaBiolumMat.color
      .copy(this.scratchColorA)
      .lerp(this.scratchColorB, mantaShimmerBoost)
      .lerp(this.scratchColorC, mantaSwathReact * 0.32);
    this.mantaBiolumMat.opacity = 0.52 + 0.48 * mantaShimmerBoost;

    this.mantaBioHaloMat.opacity = k.bioLockOpacity * (0.48 + 0.18 * Math.sin(elapsedSec * 4.2));
    this.mantaBioHaloGroup.visible = k.bioLockOpacity > 0.03;
    this.mantaBioHaloGroup.rotation.y = elapsedSec * 0.95;

    // Expanding Manta Swath-Reactive Shimmer Ripple Ring
    const mRippleP = (elapsedSec * 0.62) % 1;
    const mRippleDrive = Math.max(mantaSwathReact, k.bioLockOpacity * 0.85);
    this.mantaShimmerRing.position.set(k.mantaPosX, k.mantaPosY, k.mantaPosZ);
    const mRad = 1.2 + mRippleP * 2.8;
    this.mantaShimmerRing.scale.set(mRad, 1.0, mRad);
    this.mantaShimmerMat.opacity = Math.sin(mRippleP * Math.PI) * mRippleDrive * 0.55;
    this.mantaShimmerRing.visible = this.mantaShimmerMat.opacity > 0.025;

    // 4. Bioluminescent Abyssal Giant Squid gliding through SOFAR Duct + Swath Shimmer
    this.squidGroup.position.set(k.squidPosX, k.squidPosY, k.squidPosZ);
    this.squidGroup.rotation.set(k.squidPitch, k.squidYaw, k.squidRoll);

    const squidSwathDistZ = Math.abs(k.squidPosZ - auvPos.z);
    const squidSwathReact = Math.exp(-((squidSwathDistZ / 4.2) ** 2));
    const squidGlow = Math.min(1, k.squidBiolumGlow + squidSwathReact * 0.38);

    // Jet-propulsion mantle radial contraction & axial elongation
    const mantlePulse = k.squidMantlePulse;
    const mantleRadial = 1.0 - mantlePulse * 0.11;
    const mantleAxial = 1.0 + mantlePulse * 0.09;
    this.squidMantleGroup.scale.set(mantleRadial, mantleRadial, mantleAxial);

    const finWave = Math.sin(k.squidTentaclePhase * 1.15) * 0.34;
    this.squidLeftFin.rotation.z = -finWave;
    this.squidRightFin.rotation.z = finWave;

    for (let i = 0; i < this.squidArms.length; i++) {
      const arm = this.squidArms[i];
      const wave1 = Math.sin(k.squidTentaclePhase - arm.phaseOffset) * (arm.isTentacle ? 0.24 : 0.18);
      const wave2 = Math.sin(k.squidTentaclePhase - arm.phaseOffset - 1.1) * (arm.isTentacle ? 0.32 : 0.24);
      arm.root.rotation.x = wave1 * Math.sin(arm.baseAngle) + Math.cos(k.squidTentaclePhase * 0.5 + i) * 0.08;
      arm.root.rotation.y = wave1 * Math.cos(arm.baseAngle);
      arm.tip.rotation.x = wave2 * 0.85;
      arm.tip.rotation.y = wave2 * 0.65;
    }

    this.scratchColorA.setHex(0x38bdf8);
    this.scratchColorB.setHex(0xa78bfa);
    this.squidBiolumMat.color
      .copy(this.scratchColorA)
      .lerp(this.scratchColorB, 0.32 + 0.52 * squidSwathReact + 0.16 * Math.sin(elapsedSec * 4.5));
    this.squidBiolumMat.opacity = 0.54 + 0.46 * squidGlow;

    const sqRippleP = (elapsedSec * 0.54 + 0.45) % 1;
    const sqRippleDrive = Math.max(squidSwathReact, k.bioLockOpacity * 0.8);
    this.squidShimmerRing.position.set(k.squidPosX, k.squidPosY, k.squidPosZ);
    const sqRad = 0.9 + sqRippleP * 2.6;
    this.squidShimmerRing.scale.set(sqRad, 1.0, sqRad);
    this.squidShimmerMat.opacity = Math.sin(sqRippleP * Math.PI) * sqRippleDrive * 0.52;
    this.squidShimmerRing.visible = this.squidShimmerMat.opacity > 0.025;

    // 5. Bioluminescent School of 24 Deep-Sea Lanternfish (Zero-GC InstancedMesh updates)
    this.schoolTime += dt * (k.schoolSpeedScale + mantaSwathReact * 0.45);
    this.fishGlowMat.opacity = 0.56 + 0.44 * Math.min(1, k.schoolGlow + mantaSwathReact * 0.3);
    const st = this.schoolTime;
    for (let i = 0; i < LANTERN_FISH_COUNT; i++) {
      const s = this.fishSeeds[i];
      const anchorX = s.followSquid ? k.squidPosX : k.mantaPosX;
      const anchorY = s.followSquid ? k.squidPosY : k.mantaPosY;
      const anchorZ = s.followSquid ? k.squidPosZ : k.mantaPosZ;

      const ang = s.offsetAngle + st * 0.55 * s.speedMul;
      const fx = anchorX + Math.cos(ang) * s.radius;
      const fy = anchorY + s.verticalOffset + Math.sin(st * 1.4 + s.phase) * 0.26;
      const fz = anchorZ + Math.sin(ang) * (s.radius * 0.78);
      const yaw = Math.atan2(-Math.sin(ang) * s.radius, Math.cos(ang) * s.radius * 0.78);

      this.scratchDummy.position.set(fx, fy, fz);
      this.scratchDummy.rotation.set(0, yaw, Math.sin(st * 4.0 + s.phase) * 0.12);
      this.scratchDummy.scale.setScalar(s.scale);
      this.scratchDummy.updateMatrix();
      this.fishBodyInstanced.setMatrixAt(i, this.scratchDummy.matrix);

      // Bioluminescent photophore shimmer pulsing as sonar sweeps past
      const fishSwathPulse = 0.85 + 0.35 * Math.sin(elapsedSec * 5.5 + s.phase) + mantaSwathReact * 0.25;
      this.scratchDummy.position.set(
        fx + Math.sin(yaw) * 0.16 * s.scale,
        fy + 0.06 * s.scale,
        fz + Math.cos(yaw) * 0.16 * s.scale
      );
      this.scratchDummy.scale.setScalar(s.scale * fishSwathPulse);
      this.scratchDummy.updateMatrix();
      this.fishGlowInstanced.setMatrixAt(i, this.scratchDummy.matrix);
    }
    this.fishBodyInstanced.instanceMatrix.needsUpdate = true;
    this.fishGlowInstanced.instanceMatrix.needsUpdate = true;

    // 6. Active Multibeam Sonar Ping Wavefront Rings descending from AUV -> Seabed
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

    // 7. Phase 4 Emerald Seabed Telemetry Beacon Lock-In Rig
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

    // 8. Dynamic Benthic Lander Hydrophone Mast -> Active Target Acoustic Uplink Beam
    this.scratchStart.set(k.landerPosX, landerGroundY + 3.04, k.landerPosZ);
    if (k.uplinkTarget === "MANTA") {
      this.scratchEnd.set(k.mantaPosX, k.mantaPosY, k.mantaPosZ);
      this.uplinkBeamMat.color.setHex(0x2dd4bf);
    } else if (k.uplinkTarget === "BEACON") {
      this.scratchEnd.set(beaconPos.x, beaconPos.y + 1.15, beaconPos.z);
      this.uplinkBeamMat.color.setHex(0x10b981);
    } else {
      this.scratchEnd.set(wx, wy + 0.12, wz);
      this.uplinkBeamMat.color.setHex(0x22d3ee);
    }

    const beamLen = this.orientLinkBeam(this.uplinkBeamMesh, this.scratchStart, this.scratchEnd);
    if (beamLen > 0.25 && k.uplinkBeamOpacity > 0.03) {
      this.uplinkBeamMat.opacity =
        k.uplinkBeamOpacity * (0.40 + 0.16 * Math.sin(elapsedSec * 5.2));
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
