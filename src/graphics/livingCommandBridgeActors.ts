import * as THREE from 'three';
import {
  BRIDGE_ACTIVITY_PHASES,
  DOMAIN_SATELLITE_SPECS,
  type BridgeDirectorState,
  type DomainSatelliteSpec,
} from '../engines/hyperionActivityDirector';

export interface SatelliteHitPayload {
  satelliteId: string;
  labelEn: string;
  labelVi: string;
  metric: string;
  workId: string;
  systemsCount: number;
  colorHex: string;
}

export interface LivingCommandBridgeHandle {
  root: THREE.Group;
  satelliteHitTargets: THREE.Mesh[];
  update: (
    director: BridgeDirectorState,
    elapsedSec: number,
    dt: number,
    isPaper: boolean,
    isReducedMotion: boolean,
    hoveredSatelliteId: string | null
  ) => void;
  dispose: () => void;
}

interface SatelliteRig {
  spec: DomainSatelliteSpec;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  gimbalRing: THREE.Mesh;
  hitSphere: THREE.Mesh;
  auraMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  worldPos: THREE.Vector3;
}

function createConsoleCanvasTexture(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return { canvas, ctx, texture };
}

function paintCommandConsole(
  ctx: CanvasRenderingContext2D | null,
  texture: THREE.CanvasTexture,
  phaseIndex: 0 | 1 | 2 | 3,
  pulseTick: number,
  isPaper: boolean
): void {
  if (!ctx) return;
  const phase = BRIDGE_ACTIVITY_PHASES[phaseIndex];
  const w = 512;
  const h = 288;

  // Deep obsidian architectural screen backing
  ctx.fillStyle = isPaper ? '#0f1420' : '#070a12';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal telemetry scan lines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 1);
  }

  // Outer glowing console border matching active phase accent
  ctx.strokeStyle = phase.accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Top Header Strip
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(14, 14, w - 28, 34);

  // Live green status dot
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(28, 31, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('HYPERION BRIDGE v20.0 · 68-APP FLEET', 42, 36);

  // Active phase badge right-aligned
  ctx.fillStyle = phase.accentHex;
  ctx.fillRect(w - 156, 20, 134, 22);
  ctx.fillStyle = '#06080e';
  ctx.font = 'bold 11px monospace';
  ctx.fillText(phase.consoleTag.slice(0, 18), w - 148, 35);

  // Headline & Dual KPI Cards
  ctx.fillStyle = phase.accentHex;
  ctx.font = 'bold 21px monospace';
  ctx.fillText(phase.consoleHeadline, 22, 78);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(phase.consoleMetricA, 22, 102);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(phase.consoleMetricB, 258, 102);

  // 68-App Fleet Matrix (17 columns x 4 rows = 68 live micro-nodes)
  const cols = 17;
  const rows = 4;
  const cellW = 24;
  const cellH = 16;
  const startX = 24;
  const startY = 120;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const idx = r * cols + c;
      const wave = (idx + pulseTick) % 9 === 0;
      if (phaseIndex === 3) {
        ctx.fillStyle = wave ? '#fde047' : '#22c55e';
      } else if (phaseIndex === 2) {
        ctx.fillStyle = wave ? '#ffffff' : idx % 3 === 0 ? '#ff5a1f' : '#38bdf8';
      } else if (phaseIndex === 1) {
        ctx.fillStyle = wave ? '#ffffff' : idx % 2 === 0 ? '#38bdf8' : '#818cf8';
      } else {
        ctx.fillStyle = wave ? '#ff5a1f' : idx % 5 === 0 ? '#38bdf8' : '#22c55e';
      }
      ctx.globalAlpha = wave ? 1.0 : 0.72;
      ctx.fillRect(startX + c * (cellW + 3), startY + r * (cellH + 4), cellW, cellH);
    }
  }
  ctx.globalAlpha = 1.0;

  // Live Throughput Bar Waveform (Spikes dramatically in Phase 3 5K RPS Burst)
  const barBaseY = 250;
  const barCount = 28;
  const barW = 13;
  for (let i = 0; i < barCount; i += 1) {
    const waveVal = Math.abs(Math.sin(i * 0.45 + pulseTick * 0.8));
    const surgeBoost = phaseIndex === 2 ? 0.92 : phaseIndex === 1 ? 0.66 : 0.44;
    const hBar = Math.max(8, Math.round((14 + waveVal * 34) * surgeBoost));
    ctx.fillStyle =
      phaseIndex === 2
        ? i % 2 === 0
          ? '#ff5a1f'
          : '#fbbf24'
        : phaseIndex === 3
        ? '#22c55e'
        : '#38bdf8';
    ctx.fillRect(24 + i * (barW + 3.5), barBaseY - hBar, barW, hBar);
  }

  // Bottom Status Rail
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('EX-CON CUNG · 700+ STORES · 10,989 CI GREEN · ZERO WEBGL LEAKS', 24, 272);

  texture.needsUpdate = true;
}

export function createLivingCommandBridgeActors(
  isSwiftShader: boolean
): LivingCommandBridgeHandle {
  const root = new THREE.Group();
  root.name = 'living-command-bridge';

  const seg = isSwiftShader ? 10 : 18;
  const ringSeg = isSwiftShader ? 32 : 64;
  const ownedGeoms: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeoms.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  // =========================================================================
  // SHARED ARCHITECT & BRIDGE MATERIALS (0 MeshPhysicalMaterial, 0 PointLight)
  // =========================================================================
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd89b72,
      emissive: 0x24130a,
      emissiveIntensity: 0.08,
      roughness: 0.64,
      metalness: 0.02,
    })
  );

  const cheekMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd47d68,
      emissive: 0x2e100c,
      emissiveIntensity: 0.08,
      roughness: 0.68,
      metalness: 0.0,
    })
  );

  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151319,
      roughness: 0.56,
      metalness: 0.14,
    })
  );

  const scleraMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xeeeeee,
      emissiveIntensity: 0.32,
      roughness: 0.18,
      metalness: 0.0,
    })
  );

  const irisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22140c,
      roughness: 0.22,
      metalness: 0.1,
    })
  );

  const pupilMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x050508,
    })
  );

  const catchlightMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    })
  );

  const smileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9e3f34,
      emissive: 0x2c0e0b,
      emissiveIntensity: 0.14,
      roughness: 0.44,
      metalness: 0.0,
    })
  );

  const jacketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x181e2c,
      roughness: 0.54,
      metalness: 0.2,
    })
  );

  const trousersMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111520,
      roughness: 0.62,
      metalness: 0.12,
    })
  );

  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f2ec,
      emissive: 0x2d2b26,
      emissiveIntensity: 0.16,
      roughness: 0.46,
      metalness: 0.04,
    })
  );

  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd95f18,
      emissiveIntensity: 0.72,
      roughness: 0.2,
      metalness: 0.88,
    })
  );

  const vermilionAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      emissive: 0xff4d00,
      emissiveIntensity: 0.82,
      roughness: 0.22,
      metalness: 0.65,
    })
  );

  const obsidianMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151b28,
      roughness: 0.26,
      metalness: 0.86,
    })
  );

  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d1018,
      roughness: 0.34,
      metalness: 0.38,
    })
  );

  // =========================================================================
  // 1. SCULPTED 3D PRINCIPAL SOLUTION ARCHITECT (TRUONG VAN TINH DIGITAL TWIN)
  // Positioned solidly on the circular mid-plinth (left foreground golden third)
  // =========================================================================
  const architectAnchor = new THREE.Group();
  architectAnchor.position.set(-1.98, -1.33, 1.24);
  architectAnchor.rotation.y = 0.42;
  root.add(architectAnchor);

  // Grounded circular obsidian-amber command podium pad under Architect boots
  const podiumPad = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.46, 0.54, 0.055, seg + 10)),
    obsidianMetalMat
  );
  podiumPad.position.set(0, 0.0275, 0);
  podiumPad.receiveShadow = true;
  architectAnchor.add(podiumPad);

  const podiumRim = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.47, 0.012, 8, ringSeg)),
    goldTrimMat
  );
  podiumRim.rotation.x = Math.PI / 2;
  podiumRim.position.set(0, 0.056, 0);
  architectAnchor.add(podiumRim);

  const architectBody = new THREE.Group();
  architectBody.position.set(0, 0.055, 0);
  architectAnchor.add(architectBody);

  // Polished tailored dress shoes / boots + articulated legs
  const bootGeom = trackGeom(new THREE.BoxGeometry(0.115, 0.085, 0.21));
  const calfGeom = trackGeom(new THREE.CylinderGeometry(0.058, 0.052, 0.36, seg));
  const thighGeom = trackGeom(new THREE.CylinderGeometry(0.074, 0.062, 0.35, seg));

  for (const side of [-1, 1] as const) {
    const lx = side * 0.105;
    const boot = new THREE.Mesh(bootGeom, bootMat);
    boot.position.set(lx, 0.042, 0.032);
    boot.castShadow = true;
    architectBody.add(boot);

    const calf = new THREE.Mesh(calfGeom, trousersMat);
    calf.position.set(lx, 0.25, 0);
    calf.castShadow = true;
    architectBody.add(calf);

    const thigh = new THREE.Mesh(thighGeom, trousersMat);
    thigh.position.set(lx, 0.57, 0);
    thigh.castShadow = true;
    architectBody.add(thigh);
  }

  // Pelvis & belt with 18K rose-gold buckle
  const pelvis = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.175, 0.168, 0.12, seg)),
    trousersMat
  );
  pelvis.scale.set(1.06, 1, 0.72);
  pelvis.position.set(0, 0.77, 0);
  architectBody.add(pelvis);

  const beltBuckle = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.068, 0.036, 0.025)),
    goldTrimMat
  );
  beltBuckle.position.set(0, 0.805, 0.128);
  architectBody.add(beltBuckle);

  // Upper Torso Pivot (gentle breathing + conducting sway)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.83, 0);
  architectBody.add(torsoPivot);

  // Tailored Matte-Obsidian Architect Jacket
  const jacketTorso = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.205, 0.17, 0.44, seg)),
    jacketMat
  );
  jacketTorso.scale.set(1.12, 1, 0.72);
  jacketTorso.position.set(0, 0.22, 0);
  jacketTorso.castShadow = true;
  torsoPivot.add(jacketTorso);

  // Lower jacket coat-tails flaring subtly over hips
  const jacketHem = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.178, 0.195, 0.14, seg)),
    jacketMat
  );
  jacketHem.scale.set(1.1, 1, 0.75);
  jacketHem.position.set(0, -0.02, -0.01);
  torsoPivot.add(jacketHem);

  // Crisp bright ivory dress shirt front V-panel
  const shirtFront = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.135, 0.34, 0.045)),
    shirtMat
  );
  shirtFront.position.set(0, 0.24, 0.128);
  torsoPivot.add(shirtFront);

  // Structured Left & Right Lapels with Vermilion-Gold Architect Edge Trim
  const lapelGeom = trackGeom(new THREE.BoxGeometry(0.064, 0.30, 0.034));
  const lapelPipingGeom = trackGeom(new THREE.BoxGeometry(0.012, 0.29, 0.038));
  for (const side of [-1, 1] as const) {
    const lapel = new THREE.Mesh(lapelGeom, jacketMat);
    lapel.position.set(side * 0.088, 0.26, 0.144);
    lapel.rotation.z = side * 0.17;
    torsoPivot.add(lapel);

    const piping = new THREE.Mesh(lapelPipingGeom, goldTrimMat);
    piping.position.set(side * 0.058, 0.26, 0.147);
    piping.rotation.z = side * 0.17;
    torsoPivot.add(piping);
  }

  // Signature Vermilion-Gold Architect Lapel Pin on left lapel (+X side)
  const lapelPin = new THREE.Mesh(
    trackGeom(new THREE.OctahedronGeometry(0.021, 0)),
    vermilionAccentMat
  );
  lapelPin.position.set(0.102, 0.31, 0.168);
  torsoPivot.add(lapelPin);

  // Crisp Shirt Collar Framing the Neck
  const collarRing = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.086, 0.098, 0.055, seg)),
    shirtMat
  );
  collarRing.position.set(0, 0.445, 0.006);
  torsoPivot.add(collarRing);

  // Neck
  const neck = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.058, 0.066, 0.11, seg)),
    skinMat
  );
  neck.position.set(0, 0.495, 0.008);
  torsoPivot.add(neck);

  // =========================================================================
  // SCULPTED EXPRESSIVE 3D HEAD (HAIR STRICTLY BACK-TILTED — ZERO FACE COVER!)
  // =========================================================================
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.645, 0.018);
  torsoPivot.add(headPivot);

  // Luminous sculpted head cranium & jaw
  const headMesh = new THREE.Mesh(
    trackGeom(new THREE.SphereGeometry(0.156, seg + 6, seg + 4)),
    skinMat
  );
  headMesh.scale.set(0.95, 1.07, 0.96);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Sculpted ears
  const earGeom = trackGeom(new THREE.SphereGeometry(0.032, 8, 8));
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeom, skinMat);
    ear.scale.set(0.55, 1.15, 0.72);
    ear.position.set(side * 0.146, -0.006, -0.012);
    headPivot.add(ear);
  }

  // HAIR STRICTLY BACK-TILTED (thetaLength <= 0.45 * PI, rotation.x = -0.46, z = -0.052)
  // Frames top crown & temples cleanly while leaving 100% of forehead, eyebrows, eyes, nose & smile open!
  const hairCap = new THREE.Mesh(
    trackGeom(
      new THREE.SphereGeometry(0.166, seg + 4, seg + 2, 0, Math.PI * 2, 0, Math.PI * 0.45)
    ),
    hairMat
  );
  hairCap.position.set(0, 0.042, -0.052);
  hairCap.rotation.x = -0.46;
  headPivot.add(hairCap);

  // Back-of-head executive volume strictly behind face plane
  const hairBack = new THREE.Mesh(
    trackGeom(new THREE.SphereGeometry(0.158, seg + 2, seg)),
    hairMat
  );
  hairBack.scale.set(1.01, 0.96, 0.72);
  hairBack.position.set(0, 0.018, -0.066);
  headPivot.add(hairBack);

  // Sculpted side-swept executive crown wave resting high above forehead hairline
  const hairCrownCrest = new THREE.Mesh(
    trackGeom(new THREE.SphereGeometry(0.098, seg, 10)),
    hairMat
  );
  hairCrownCrest.scale.set(1.32, 0.54, 0.94);
  hairCrownCrest.position.set(0.014, 0.146, -0.012);
  hairCrownCrest.rotation.set(-0.36, 0.0, -0.12);
  headPivot.add(hairCrownCrest);

  // Clean sculpted temple hair fades framing left/right sides (strictly behind eyebrows)
  const templeHairGeom = trackGeom(new THREE.BoxGeometry(0.026, 0.095, 0.068));
  for (const side of [-1, 1] as const) {
    const temple = new THREE.Mesh(templeHairGeom, hairMat);
    temple.position.set(side * 0.142, 0.052, -0.022);
    temple.rotation.z = side * 0.1;
    headPivot.add(temple);
  }

  // 3D EXPRESSIVE EYES (Sclera + Dark Iris + Pupil + Crisp White Catchlight + Blinking Eyelids)
  const scleraGeom = trackGeom(new THREE.SphereGeometry(0.025, 12, 10));
  const irisGeom = trackGeom(new THREE.SphereGeometry(0.0145, 10, 8));
  const pupilGeom = trackGeom(new THREE.SphereGeometry(0.0082, 8, 8));
  const catchlightGeom = trackGeom(new THREE.SphereGeometry(0.0048, 8, 8));
  const eyelidGeom = trackGeom(new THREE.BoxGeometry(0.052, 0.038, 0.018));
  const browGeom = trackGeom(new THREE.BoxGeometry(0.05, 0.011, 0.012));
  const cheekGeom = trackGeom(new THREE.SphereGeometry(0.026, 8, 8));

  const eyelidMeshes: THREE.Mesh[] = [];
  const browMeshes: THREE.Mesh[] = [];

  for (const side of [-1, 1] as const) {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.052, 0.018, 0.135);
    eyeSocket.rotation.y = side * 0.12;
    headPivot.add(eyeSocket);

    const sclera = new THREE.Mesh(scleraGeom, scleraMat);
    sclera.scale.set(1.06, 0.88, 0.64);
    eyeSocket.add(sclera);

    const iris = new THREE.Mesh(irisGeom, irisMat);
    iris.scale.set(1.0, 1.0, 0.55);
    iris.position.set(0, 0, 0.012);
    eyeSocket.add(iris);

    const pupil = new THREE.Mesh(pupilGeom, pupilMat);
    pupil.scale.set(1.0, 1.0, 0.5);
    pupil.position.set(0, 0, 0.016);
    eyeSocket.add(pupil);

    const catchlight = new THREE.Mesh(catchlightGeom, catchlightMat);
    catchlight.position.set(0.0052, 0.0052, 0.0205);
    eyeSocket.add(catchlight);

    // Smooth upper eyelid for natural periodic blinking
    const lid = new THREE.Mesh(eyelidGeom, skinMat);
    lid.position.set(0, 0.024, 0.013);
    lid.scale.set(1, 0.08, 1);
    eyeSocket.add(lid);
    eyelidMeshes.push(lid);

    // Arched expressive eyebrow
    const brow = new THREE.Mesh(browGeom, hairMat);
    brow.position.set(side * 0.054, 0.058, 0.138);
    brow.rotation.z = side * -0.1;
    brow.rotation.y = side * 0.12;
    headPivot.add(brow);
    browMeshes.push(brow);

    // Subtle warm cheek blush
    const cheek = new THREE.Mesh(cheekGeom, cheekMat);
    cheek.scale.set(1.2, 0.72, 0.45);
    cheek.position.set(side * 0.078, -0.022, 0.122);
    headPivot.add(cheek);
  }

  // Sculpted warm nose
  const nose = new THREE.Mesh(
    trackGeom(new THREE.ConeGeometry(0.016, 0.044, 10)),
    skinMat
  );
  nose.rotation.x = 0.22;
  nose.position.set(0, -0.012, 0.15);
  headPivot.add(nose);

  // Warm Confident Smiling Mouth (upward-curving arc + crisp white smile accent)
  const smileArc = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.035, 0.009, 8, 16, Math.PI * 0.78)),
    smileMat
  );
  smileArc.position.set(0, -0.041, 0.137);
  smileArc.rotation.z = Math.PI + Math.PI * 0.11;
  headPivot.add(smileArc);

  const smileGlint = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.036, 0.01, 0.009)),
    scleraMat
  );
  smileGlint.position.set(0, -0.063, 0.138);
  headPivot.add(smileGlint);

  // =========================================================================
  // ARTICULATED ARMS (SHOULDER + ELBOW + CUFF + SCULPTED HANDS)
  // =========================================================================
  const shoulderCapGeom = trackGeom(new THREE.SphereGeometry(0.072, seg, 10));
  const upperArmGeom = trackGeom(new THREE.CylinderGeometry(0.056, 0.048, 0.28, seg));
  const elbowCapGeom = trackGeom(new THREE.SphereGeometry(0.048, 10, 8));
  const forearmGeom = trackGeom(new THREE.CylinderGeometry(0.046, 0.038, 0.25, seg));
  const cuffGeom = trackGeom(new THREE.CylinderGeometry(0.04, 0.039, 0.032, seg));
  const palmGeom = trackGeom(new THREE.BoxGeometry(0.058, 0.078, 0.034));
  const thumbGeom = trackGeom(new THREE.BoxGeometry(0.022, 0.042, 0.022));

  const buildArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.245, 0.39, 0.0);
    torsoPivot.add(shoulderPivot);

    const shoulderCap = new THREE.Mesh(shoulderCapGeom, jacketMat);
    shoulderPivot.add(shoulderCap);

    const upperArm = new THREE.Mesh(upperArmGeom, jacketMat);
    upperArm.position.set(0, -0.14, 0);
    upperArm.castShadow = true;
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.28, 0);
    shoulderPivot.add(elbowPivot);

    const elbowCap = new THREE.Mesh(elbowCapGeom, jacketMat);
    elbowPivot.add(elbowCap);

    const forearm = new THREE.Mesh(forearmGeom, jacketMat);
    forearm.position.set(0, -0.125, 0);
    forearm.castShadow = true;
    elbowPivot.add(forearm);

    const cuff = new THREE.Mesh(cuffGeom, shirtMat);
    cuff.position.set(0, -0.252, 0);
    elbowPivot.add(cuff);

    const hand = new THREE.Mesh(palmGeom, skinMat);
    hand.position.set(0, -0.305, 0.008);
    elbowPivot.add(hand);

    const thumb = new THREE.Mesh(thumbGeom, skinMat);
    thumb.position.set(-side * 0.036, -0.295, 0.018);
    thumb.rotation.z = side * 0.42;
    elbowPivot.add(thumb);

    return { shoulderPivot, elbowPivot };
  };

  // Note: side = +1 is Architect's LEFT arm (closer to center monolith & helm)
  //       side = -1 is Architect's RIGHT arm (outer conducting arm)
  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // =========================================================================
  // 2. ILLUMINATED OBSIDIAN-AMBER HOLOGRAPHIC 68-APP COMMAND HELM CONSOLE
  // =========================================================================
  const helmGroup = new THREE.Group();
  helmGroup.position.set(-1.56, -1.33, 1.72);
  helmGroup.rotation.y = 0.28;
  root.add(helmGroup);

  const helmBase = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.24, 0.32, 0.075, seg + 6)),
    obsidianMetalMat
  );
  helmBase.position.set(0, 0.0375, 0);
  helmBase.receiveShadow = true;
  helmGroup.add(helmBase);

  const helmBaseRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.27, 0.011, 8, ringSeg)),
    vermilionAccentMat
  );
  helmBaseRing.rotation.x = Math.PI / 2;
  helmBaseRing.position.set(0, 0.075, 0);
  helmGroup.add(helmBaseRing);

  const helmPillar = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.14, 0.72, 0.16)),
    obsidianMetalMat
  );
  helmPillar.position.set(0, 0.41, -0.02);
  helmPillar.rotation.x = 0.12;
  helmPillar.castShadow = true;
  helmGroup.add(helmPillar);

  const helmPillarStrip = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.028, 0.64, 0.02)),
    vermilionAccentMat
  );
  helmPillarStrip.position.set(0, 0.41, 0.068);
  helmPillarStrip.rotation.x = 0.12;
  helmGroup.add(helmPillarStrip);

  // Angled Console Housing + Procedural 68-App Fleet CanvasTexture Display
  const consoleDeck = new THREE.Group();
  consoleDeck.position.set(0, 0.78, 0.04);
  consoleDeck.rotation.x = -0.54;
  helmGroup.add(consoleDeck);

  const consoleHousing = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.92, 0.54, 0.048)),
    obsidianMetalMat
  );
  consoleHousing.castShadow = true;
  consoleDeck.add(consoleHousing);

  const consoleTrim = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.945, 0.562, 0.024)),
    goldTrimMat
  );
  consoleTrim.position.set(0, 0, -0.008);
  consoleDeck.add(consoleTrim);

  const consoleTexBundle = createConsoleCanvasTexture();
  paintCommandConsole(consoleTexBundle.ctx, consoleTexBundle.texture, 0, 0, false);

  const consoleScreenMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: consoleTexBundle.texture,
    })
  );
  const consoleScreen = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(0.86, 0.484)),
    consoleScreenMat
  );
  consoleScreen.position.set(0, 0, 0.026);
  consoleDeck.add(consoleScreen);

  // Subtle hovering holographic telemetry emitter bar above console
  const holoEmitterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  const holoArc = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.32, 0.007, 6, 36, Math.PI)),
    holoEmitterMat
  );
  holoArc.position.set(0, 0.30, 0.06);
  consoleDeck.add(holoArc);

  // =========================================================================
  // 3. SIX ORBITING LUMINOUS DOMAIN CONSTELLATION SATELLITES
  // =========================================================================
  const satellitesGroup = new THREE.Group();
  root.add(satellitesGroup);

  const satGimbalGeom = trackGeom(new THREE.TorusGeometry(0.22, 0.015, 6, isSwiftShader ? 20 : 32));
  const satHitGeom = trackGeom(new THREE.SphereGeometry(0.27, 10, 8));
  const satelliteRigs: SatelliteRig[] = [];
  const satelliteHitTargets: THREE.Mesh[] = [];

  for (const spec of DOMAIN_SATELLITE_SPECS) {
    const group = new THREE.Group();
    const baseColor = new THREE.Color(spec.colorHex);

    let coreGeom: THREE.BufferGeometry;
    if (spec.shape === 'octahedron') {
      coreGeom = trackGeom(new THREE.OctahedronGeometry(0.145, 0));
    } else if (spec.shape === 'dual-prism') {
      coreGeom = trackGeom(new THREE.BoxGeometry(0.185, 0.185, 0.185));
    } else if (spec.shape === 'delta-gyro') {
      coreGeom = trackGeom(new THREE.ConeGeometry(0.138, 0.25, 4));
    } else if (spec.shape === 'icosa-vault') {
      coreGeom = trackGeom(new THREE.IcosahedronGeometry(0.138, 0));
    } else if (spec.shape === 'triaxial-atom') {
      coreGeom = trackGeom(new THREE.SphereGeometry(0.12, 12, 10));
    } else {
      coreGeom = trackGeom(new THREE.CylinderGeometry(0.125, 0.125, 0.18, 6));
    }

    const coreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 0.78,
        roughness: 0.22,
        metalness: 0.72,
      })
    );
    const coreMesh = new THREE.Mesh(coreGeom, coreMat);
    group.add(coreMesh);

    const gimbalRing = new THREE.Mesh(satGimbalGeom, goldTrimMat);
    gimbalRing.rotation.x = Math.PI * 0.35;
    group.add(gimbalRing);

    // Subtle glowing aura sphere that doubles as clean raycast hitbox
    const auraMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
      })
    );
    const hitSphere = new THREE.Mesh(satHitGeom, auraMat);
    const payload: SatelliteHitPayload = {
      satelliteId: spec.id,
      labelEn: spec.labelEn,
      labelVi: spec.labelVi,
      metric: spec.metric,
      workId: spec.workId,
      systemsCount: spec.systemsCount,
      colorHex: spec.colorHex,
    };
    hitSphere.userData = { satellite: payload };
    group.add(hitSphere);
    satelliteHitTargets.push(hitSphere);

    satellitesGroup.add(group);
    satelliteRigs.push({
      spec,
      group,
      coreMesh,
      gimbalRing,
      hitSphere,
      auraMat,
      coreMat,
      baseColor,
      worldPos: new THREE.Vector3(),
    });
  }

  // =========================================================================
  // 4. LIVE TELEMETRY BEAMS + 24 INSTANCED PULSING DATA SHUTTLES (0 ALLOC/FRAME)
  // =========================================================================
  const totalBeamSegments = DOMAIN_SATELLITE_SPECS.length * 2 + 1; // 6 radial + 6 mesh ring + 1 helm uplink
  const beamPositions = new Float32Array(totalBeamSegments * 2 * 3);
  const beamGeom = trackGeom(new THREE.BufferGeometry());
  const beamPosAttr = new THREE.BufferAttribute(beamPositions, 3);
  beamGeom.setAttribute('position', beamPosAttr);

  const beamMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  const telemetryBeams = new THREE.LineSegments(beamGeom, beamMat);
  root.add(telemetryBeams);

  // 24 Luminous Data Shuttles streaming into the central monolith (1 draw call!)
  const shuttlesPerSat = 4;
  const shuttleCount = DOMAIN_SATELLITE_SPECS.length * shuttlesPerSat;
  const shuttleGeom = trackGeom(new THREE.OctahedronGeometry(0.044, 0));
  const shuttleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
    })
  );
  const shuttleInstanced = new THREE.InstancedMesh(shuttleGeom, shuttleMat, shuttleCount);
  const tmpColor = new THREE.Color();
  const emeraldColor = new THREE.Color('#22c55e');
  const surgeColor = new THREE.Color('#ff6a2b');
  const goldColor = new THREE.Color('#fbbf24');
  const cyanColor = new THREE.Color('#38bdf8');
  for (let i = 0; i < shuttleCount; i += 1) {
    const satIdx = Math.floor(i / shuttlesPerSat);
    tmpColor.set(DOMAIN_SATELLITE_SPECS[satIdx].colorHex);
    shuttleInstanced.setColorAt(i, tmpColor);
  }
  if (shuttleInstanced.instanceColor) shuttleInstanced.instanceColor.needsUpdate = true;
  root.add(shuttleInstanced);

  // =========================================================================
  // 5. PHASE 3: DRAMATIC 5K RPS SURGE SHIELD (Geodesic Dome + Twin Load Rings)
  // =========================================================================
  const surgeShieldGroup = new THREE.Group();
  surgeShieldGroup.position.set(0, 0.22, 0.30);
  surgeShieldGroup.visible = false;
  root.add(surgeShieldGroup);

  const surgeDomeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      wireframe: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );
  const surgeDome = new THREE.Mesh(
    trackGeom(new THREE.IcosahedronGeometry(1.9, 1)),
    surgeDomeMat
  );
  surgeDome.scale.set(1.16, 0.78, 0.88);
  surgeShieldGroup.add(surgeDome);

  const surgeRingAMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff4d00,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );
  const surgeRingA = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(2.14, 0.022, 8, ringSeg)),
    surgeRingAMat
  );
  surgeRingA.rotation.x = Math.PI * 0.42;
  surgeShieldGroup.add(surgeRingA);

  const surgeRingBMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );
  const surgeRingB = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(2.26, 0.015, 8, ringSeg)),
    surgeRingBMat
  );
  surgeRingB.rotation.set(Math.PI * 0.56, 0.28, 0);
  surgeShieldGroup.add(surgeRingB);

  // =========================================================================
  // 6. PHASE 4: 68/68 LIVE VERIFIED CROWN HALO (Emerald-Gold Zenith Crown)
  // =========================================================================
  const verifiedCrownGroup = new THREE.Group();
  verifiedCrownGroup.position.set(0, 1.44, 0.34);
  verifiedCrownGroup.visible = false;
  root.add(verifiedCrownGroup);

  const crownEmeraldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.92,
      roughness: 0.2,
      metalness: 0.78,
      transparent: true,
      opacity: 0.0,
    })
  );

  const crownGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.84,
      roughness: 0.18,
      metalness: 0.9,
      transparent: true,
      opacity: 0.0,
    })
  );

  const crownOuterRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(1.44, 0.02, 8, ringSeg)),
    crownEmeraldMat
  );
  crownOuterRing.rotation.x = Math.PI / 2;
  verifiedCrownGroup.add(crownOuterRing);

  const crownInnerRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(1.16, 0.015, 8, ringSeg)),
    crownGoldMat
  );
  crownInnerRing.rotation.x = Math.PI / 2;
  crownInnerRing.position.y = 0.06;
  verifiedCrownGroup.add(crownInnerRing);

  const crownPipGeom = trackGeom(new THREE.OctahedronGeometry(0.052, 0));
  const crownPipCount = 12;
  for (let i = 0; i < crownPipCount; i += 1) {
    const a = (i / crownPipCount) * Math.PI * 2;
    const pip = new THREE.Mesh(crownPipGeom, i % 2 === 0 ? crownEmeraldMat : crownGoldMat);
    pip.position.set(Math.cos(a) * 1.3, 0.05, Math.sin(a) * 1.3);
    verifiedCrownGroup.add(pip);
  }

  // Pre-allocated scratch variables for ZERO per-frame allocations!
  const monolithCorePos = new THREE.Vector3(0, 0.26, 0.34);
  const helmUplinkPos = new THREE.Vector3(-1.56, -0.52, 1.74);
  const shuttleDummy = new THREE.Object3D();
  const tmpPos = new THREE.Vector3();

  let orbitPhaseAccum = 0;
  let shuttlePhaseAccum = 0;
  let lastPaintedPhase: number = -1;
  let lastPaintedPaper: boolean = false;
  let consolePulseTimer = 0;
  let consolePulseTick = 0;
  let lastBeamMode = -1;

  const update = (
    director: BridgeDirectorState,
    elapsedSec: number,
    dt: number,
    isPaper: boolean,
    isReducedMotion: boolean,
    hoveredSatelliteId: string | null
  ) => {
    const phase = BRIDGE_ACTIVITY_PHASES[director.phaseIndex];
    const motionDt = isReducedMotion ? 0 : dt;

    orbitPhaseAccum += motionDt * phase.orbitSpeed;
    shuttlePhaseAccum += motionDt * phase.shuttleSpeed;

    // -----------------------------------------------------------------------
    // A. Architect Digital Twin Breathing, Blinking, Head Gaze & Arm Conduct
    // -----------------------------------------------------------------------
    const breath = isReducedMotion ? 0 : Math.sin(elapsedSec * 2.15) * 0.012;
    torsoPivot.position.y = 0.83 + breath;
    torsoPivot.rotation.z = isReducedMotion ? 0 : Math.sin(elapsedSec * 0.95) * 0.025;

    // Warm attentive head turns (looks between console, satellites, and viewer)
    if (isReducedMotion) {
      headPivot.rotation.set(-0.04, 0.08, 0);
    } else if (director.phaseIndex === 0) {
      headPivot.rotation.y = 0.06 + Math.sin(elapsedSec * 0.72) * 0.14;
      headPivot.rotation.x = -0.05 + Math.sin(elapsedSec * 1.25) * 0.04;
      headPivot.rotation.z = Math.sin(elapsedSec * 0.55) * 0.03;
    } else if (director.phaseIndex === 1) {
      headPivot.rotation.y = 0.18 + Math.sin(elapsedSec * 0.95) * 0.2;
      headPivot.rotation.x = -0.10 + Math.cos(elapsedSec * 0.8) * 0.05;
      headPivot.rotation.z = 0.03 * Math.sin(elapsedSec * 0.9);
    } else if (director.phaseIndex === 2) {
      headPivot.rotation.y = 0.14 + Math.sin(elapsedSec * 1.75) * 0.15;
      headPivot.rotation.x = -0.08 + Math.sin(elapsedSec * 2.2) * 0.04;
      headPivot.rotation.z = 0;
    } else {
      headPivot.rotation.y = 0.04 + Math.sin(elapsedSec * 0.65) * 0.1;
      headPivot.rotation.x = -0.06 + Math.sin(elapsedSec * 1.1) * 0.035;
      headPivot.rotation.z = 0.02 * Math.cos(elapsedSec * 0.7);
    }

    // Natural Periodic Eye Blinking (~3.6s cycle, crisp 0.13s blink)
    const blinkCycle = elapsedSec % 3.6;
    const isBlinking = !isReducedMotion && blinkCycle > 3.45;
    const blinkAmount = isBlinking ? Math.sin(((blinkCycle - 3.45) / 0.15) * Math.PI) : 0;
    const lidScaleY = 0.08 + blinkAmount * 1.18;
    for (let i = 0; i < eyelidMeshes.length; i += 1) {
      eyelidMeshes[i].scale.y = lidScaleY;
      eyelidMeshes[i].position.y = 0.022 - blinkAmount * 0.018;
      browMeshes[i].position.y = 0.056 + (director.phaseIndex === 3 ? 0.005 : 0);
    }

    // Articulated Arm Choreography across all 4 phases (natural forward-bent elbows, zero stiff T-pose!)
    const g = director.gestureBlend;
    const waveA = isReducedMotion ? 0 : Math.sin(elapsedSec * (1.8 + g * 1.4));
    const waveB = isReducedMotion ? 0 : Math.cos(elapsedSec * (1.4 + g * 1.2));

    if (director.phaseIndex === 0) {
      // Phase 01: Operating the 68-App Command Helm with poised typing & welcoming presentation
      leftArm.shoulderPivot.rotation.set(-0.68 + waveA * 0.06, 0.12, 0.10);
      leftArm.elbowPivot.rotation.set(-0.88 + waveB * 0.09, 0, -0.10);

      rightArm.shoulderPivot.rotation.set(-0.56 - waveB * 0.07, -0.10, -0.12);
      rightArm.elbowPivot.rotation.set(-0.92 + waveA * 0.10, 0, 0.12);
    } else if (director.phaseIndex === 1) {
      // Phase 02: Left hand holds helm, right arm sweeps forward-upward conducting the 68-App Mesh
      leftArm.shoulderPivot.rotation.set(-0.70 + waveA * 0.05, 0.12, 0.09);
      leftArm.elbowPivot.rotation.set(-0.86, 0, -0.10);

      rightArm.shoulderPivot.rotation.set(-0.96 + waveB * 0.16, -0.16, -0.22 + waveA * 0.08);
      rightArm.elbowPivot.rotation.set(-0.94 + waveA * 0.14, 0, 0.14);
    } else if (director.phaseIndex === 2) {
      // Phase 03: Confident forward holographic command orchestration of 5K RPS Surge Shield
      leftArm.shoulderPivot.rotation.set(-0.94 + waveA * 0.14, 0.16, 0.16 + waveB * 0.06);
      leftArm.elbowPivot.rotation.set(-0.98 + waveB * 0.16, 0, -0.14);

      rightArm.shoulderPivot.rotation.set(-1.02 - waveA * 0.14, -0.16, -0.18 - waveB * 0.06);
      rightArm.elbowPivot.rotation.set(-0.96 - waveB * 0.16, 0, 0.14);
    } else {
      // Phase 04: Warm open executive keynote presentation under 68/68 Verified Crown Halo
      leftArm.shoulderPivot.rotation.set(-0.74 + waveA * 0.06, 0.22, 0.22);
      leftArm.elbowPivot.rotation.set(-0.78 + waveB * 0.07, 0, -0.16);

      rightArm.shoulderPivot.rotation.set(-0.76 - waveB * 0.06, -0.22, -0.22);
      rightArm.elbowPivot.rotation.set(-0.78 - waveA * 0.07, 0, 0.16);
    }

    // -----------------------------------------------------------------------
    // B. Procedural Command Console Screen Throttled Repaint (~1.5 Hz)
    // -----------------------------------------------------------------------
    consolePulseTimer += dt;
    const phaseOrThemeChanged =
      director.phaseIndex !== lastPaintedPhase || isPaper !== lastPaintedPaper;
    if (phaseOrThemeChanged || (!isReducedMotion && consolePulseTimer >= 0.68)) {
      consolePulseTimer = 0;
      consolePulseTick += 1;
      lastPaintedPhase = director.phaseIndex;
      lastPaintedPaper = isPaper;
      paintCommandConsole(
        consoleTexBundle.ctx,
        consoleTexBundle.texture,
        director.phaseIndex,
        consolePulseTick,
        isPaper
      );
    }

    holoArc.rotation.z = isReducedMotion ? 0 : Math.sin(elapsedSec * 1.4) * 0.16;
    holoEmitterMat.color.set(phase.accentHex);

    // -----------------------------------------------------------------------
    // C. 6 Orbiting Domain Satellites + Live Telemetry Beams + 24 Data Shuttles
    // -----------------------------------------------------------------------
    const expansion = 1 + director.meshBlend * 0.14 - director.surgeBlend * 0.08;
    const crownAlign = director.crownBlend;

    for (let i = 0; i < satelliteRigs.length; i += 1) {
      const rig = satelliteRigs[i];
      const sp = rig.spec;
      const ceremonialAngle = (i / satelliteRigs.length) * Math.PI * 2 + orbitPhaseAccum * 0.55;
      const normalAngle = sp.phaseOffset + orbitPhaseAccum;
      const angle = normalAngle + (ceremonialAngle - normalAngle) * crownAlign * 0.35;

      const rx = sp.orbitRadiusX * expansion;
      const rz = sp.orbitRadiusZ * expansion;
      const x = Math.cos(angle) * rx;
      const z = Math.sin(angle) * rz - 0.14;
      const baseY =
        sp.orbitY +
        Math.sin(angle * 2 + sp.phaseOffset) * 0.18 +
        (crownAlign * (1.02 - sp.orbitY)) * 0.42;

      rig.worldPos.set(x, baseY, z);
      rig.group.position.copy(rig.worldPos);

      // Gentle gimbal & core self-rotation
      rig.coreMesh.rotation.y = elapsedSec * (0.9 + i * 0.12);
      rig.coreMesh.rotation.x = sp.tiltRad + elapsedSec * 0.45;
      rig.gimbalRing.rotation.z = -elapsedSec * (1.2 + director.surgeBlend * 1.8);

      const isHovered = hoveredSatelliteId === sp.id;
      const targetScale = isHovered ? 1.32 : 1.0 + director.meshBlend * 0.12;
      rig.group.scale.setScalar(targetScale);
      rig.auraMat.opacity = isHovered ? 0.34 : 0.12 + director.meshBlend * 0.08;
      rig.coreMat.emissiveIntensity = isHovered ? 1.4 : 0.78 + director.surgeBlend * 0.45;

      // Beam Segment i: satellite -> monolith core
      const rOff = i * 6;
      beamPositions[rOff] = rig.worldPos.x;
      beamPositions[rOff + 1] = rig.worldPos.y;
      beamPositions[rOff + 2] = rig.worldPos.z;
      beamPositions[rOff + 3] = monolithCorePos.x;
      beamPositions[rOff + 4] = monolithCorePos.y;
      beamPositions[rOff + 5] = monolithCorePos.z;
    }

    // Mesh Ring Beam Segments (6..11): satellite[i] -> satellite[(i+1)%6]
    const showRingLinks = director.meshBlend > 0.12 || director.crownBlend > 0.12;
    for (let i = 0; i < satelliteRigs.length; i += 1) {
      const mOff = (satelliteRigs.length + i) * 6;
      const a = satelliteRigs[i].worldPos;
      const b = satelliteRigs[(i + 1) % satelliteRigs.length].worldPos;
      if (showRingLinks) {
        beamPositions[mOff] = a.x;
        beamPositions[mOff + 1] = a.y;
        beamPositions[mOff + 2] = a.z;
        beamPositions[mOff + 3] = b.x;
        beamPositions[mOff + 4] = b.y;
        beamPositions[mOff + 5] = b.z;
      } else {
        // Collapse cleanly into center point when not in mesh/verified mode
        beamPositions[mOff] = monolithCorePos.x;
        beamPositions[mOff + 1] = monolithCorePos.y;
        beamPositions[mOff + 2] = monolithCorePos.z;
        beamPositions[mOff + 3] = monolithCorePos.x;
        beamPositions[mOff + 4] = monolithCorePos.y;
        beamPositions[mOff + 5] = monolithCorePos.z;
      }
    }

    // Final Beam Segment (12): Command Helm -> Monolith Core Uplink
    const hOff = satelliteRigs.length * 2 * 6;
    beamPositions[hOff] = helmUplinkPos.x;
    beamPositions[hOff + 1] = helmUplinkPos.y;
    beamPositions[hOff + 2] = helmUplinkPos.z;
    beamPositions[hOff + 3] = monolithCorePos.x;
    beamPositions[hOff + 4] = monolithCorePos.y;
    beamPositions[hOff + 5] = monolithCorePos.z;
    beamPosAttr.needsUpdate = true;

    beamMat.opacity = Math.min(
      0.82,
      (isPaper ? 0.34 : 0.42) * phase.beamIntensity
    );
    if (lastBeamMode !== director.phaseIndex) {
      lastBeamMode = director.phaseIndex;
      beamMat.color.set(phase.accentHex);
    }

    // Update 24 Instanced Data Shuttles streaking into central monolith (0 allocations!)
    let colorDirty = false;
    for (let s = 0; s < satelliteRigs.length; s += 1) {
      const satPos = satelliteRigs[s].worldPos;
      for (let k = 0; k < shuttlesPerSat; k += 1) {
        const idx = s * shuttlesPerSat + k;
        const t = (shuttlePhaseAccum + s * 0.17 + k / shuttlesPerSat) % 1;
        tmpPos.lerpVectors(satPos, monolithCorePos, t);
        // Gentle upward parabolic arc so shuttles look sculptural
        tmpPos.y += Math.sin(t * Math.PI) * 0.16;
        const pulseScale = 0.72 + Math.sin(t * Math.PI) * (0.65 + director.surgeBlend * 0.45);
        shuttleDummy.position.copy(tmpPos);
        shuttleDummy.rotation.set(elapsedSec * 2.5, elapsedSec * 3.1, 0);
        shuttleDummy.scale.setScalar(pulseScale);
        shuttleDummy.updateMatrix();
        shuttleInstanced.setMatrixAt(idx, shuttleDummy.matrix);

        if (director.phaseIndex === 3) {
          tmpColor.copy(k % 2 === 0 ? emeraldColor : goldColor);
          shuttleInstanced.setColorAt(idx, tmpColor);
          colorDirty = true;
        } else if (director.phaseIndex === 2) {
          tmpColor.copy(k % 2 === 0 ? surgeColor : cyanColor);
          shuttleInstanced.setColorAt(idx, tmpColor);
          colorDirty = true;
        } else if (phaseOrThemeChanged) {
          shuttleInstanced.setColorAt(idx, satelliteRigs[s].baseColor);
          colorDirty = true;
        }
      }
    }
    shuttleInstanced.instanceMatrix.needsUpdate = true;
    if (colorDirty && shuttleInstanced.instanceColor) {
      shuttleInstanced.instanceColor.needsUpdate = true;
    }

    // -----------------------------------------------------------------------
    // D. Phase 3: Dramatic 5K RPS Surge Shield
    // -----------------------------------------------------------------------
    const sb = director.surgeBlend;
    if (sb > 0.015) {
      surgeShieldGroup.visible = true;
      const shieldScale = 0.74 + sb * 0.26;
      surgeShieldGroup.scale.setScalar(shieldScale);
      surgeDome.rotation.y = elapsedSec * 0.42;
      surgeDome.rotation.z = Math.sin(elapsedSec * 1.1) * 0.08;
      surgeDomeMat.opacity = sb * (isPaper ? 0.34 : 0.42) * (0.88 + 0.12 * Math.sin(elapsedSec * 7.5));

      surgeRingA.rotation.z = elapsedSec * 1.85;
      surgeRingAMat.opacity = sb * 0.85;

      surgeRingB.rotation.z = -elapsedSec * 1.42;
      surgeRingBMat.opacity = sb * 0.72;
    } else {
      surgeShieldGroup.visible = false;
    }

    // -----------------------------------------------------------------------
    // E. Phase 4: 68/68 Live Verified Crown Halo
    // -----------------------------------------------------------------------
    const cb = director.crownBlend;
    if (cb > 0.015) {
      verifiedCrownGroup.visible = true;
      verifiedCrownGroup.position.y = 1.24 + cb * 0.24 + Math.sin(elapsedSec * 1.8) * 0.02;
      verifiedCrownGroup.scale.setScalar(0.72 + cb * 0.28);
      verifiedCrownGroup.rotation.y = elapsedSec * 0.48;
      crownEmeraldMat.opacity = cb * 0.94;
      crownGoldMat.opacity = cb * 0.92;
    } else {
      verifiedCrownGroup.visible = false;
    }
  };

  const dispose = () => {
    consoleTexBundle.texture.dispose();
    for (const g of ownedGeoms) {
      g.dispose();
    }
    for (const m of ownedMats) {
      m.dispose();
    }
    ownedGeoms.length = 0;
    ownedMats.length = 0;
  };

  return {
    root,
    satelliteHitTargets,
    update,
    dispose,
  };
}
