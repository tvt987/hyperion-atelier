import * as THREE from "three";
import {
  ARCHWAY_ANGLES,
  GATEHOUSE_STATION_POS,
  ROGUE_TRAP_CENTER,
  SHUTTLE_ORBIT_RADIUS,
  type CitadelActivityPhase,
  type CitadelDirectorSnapshot,
} from "../engines/citadelActivityDirector";

export interface LivingCitadelEnsemble {
  readonly root: THREE.Group;
  update: (snapshot: Readonly<CitadelDirectorSnapshot>, duskMode: boolean) => void;
  dispose: () => void;
}

interface ArchitectRig {
  readonly group: THREE.Group;
  readonly torsoPivot: THREE.Group;
  readonly headPivot: THREE.Group;
  readonly leftEyelid: THREE.Mesh;
  readonly rightEyelid: THREE.Mesh;
  readonly leftBrow: THREE.Mesh;
  readonly rightBrow: THREE.Mesh;
  readonly leftShoulder: THREE.Group;
  readonly leftElbow: THREE.Group;
  readonly rightShoulder: THREE.Group;
  readonly rightElbow: THREE.Group;
  readonly chestBadgeMat: THREE.MeshStandardMaterial;
}

interface ShuttleRig {
  readonly group: THREE.Group;
  readonly tokenMesh: THREE.Mesh;
  readonly tokenRing: THREE.Mesh;
  readonly thrusterMat: THREE.MeshBasicMaterial;
}

interface ArchwayRig {
  readonly group: THREE.Group;
  readonly scanRingMat: THREE.MeshBasicMaterial;
  readonly keystoneMat: THREE.MeshStandardMaterial;
}

const PHASE_MONITOR_META: Readonly<
  Record<
    CitadelActivityPhase,
    {
      banner: string;
      status: string;
      accentHex: string;
      svidRate: string;
      mtlsStat: string;
      threatLine: string;
      bars: readonly [number, number, number, number];
    }
  >
> = {
  "svid-issue": {
    banner: "01 // SPIFFE SVID ISSUANCE",
    status: "X.509 MINTING ACTIVE",
    accentHex: "#10b981",
    svidRate: "TTL 15m · ECDSA-P384",
    mtlsStat: "ATTESTATION: 27/27 OK",
    threatLine: "PERIMETER: CLEAR · 0 ROGUE",
    bars: [0.94, 0.72, 0.88, 0.64],
  },
  "mtls-verify": {
    banner: "02 // MUTUAL TLS 1.3 VERIFY",
    status: "EAST-WEST HANDSHAKE OK",
    accentHex: "#14b8a6",
    svidRate: "ARCHWAYS: 3/3 VERIFYING",
    mtlsStat: "CIPHER: TLS_AES_256_GCM",
    threatLine: "PERIMETER SCAN: 1 PROBE DETECTED",
    bars: [0.84, 0.96, 0.91, 0.78],
  },
  "rogue-trap": {
    banner: "03 // ZERO-TRUST QUARANTINE",
    status: "ROGUE IMPOSTOR TRAPPED",
    accentHex: "#f59e0b",
    svidRate: "POLICY LOCKDOWN ENGAGED",
    mtlsStat: "CONTAINMENT CAGE: 100%",
    threatLine: "INTERCEPT: UNSIGNED PROBE ISOLATED",
    bars: [0.42, 0.98, 0.95, 1.0],
  },
  "citadel-lock": {
    banner: "04 // CITADEL CROWN LOCKED",
    status: "ZERO-TRUST VERIFIED",
    accentHex: "#059669",
    svidRate: "CROWN SEAL: QUORUM SIGNED",
    mtlsStat: "BLAST RADIUS: -90.9% SAFE",
    threatLine: "ALL 11 CROWN VAULTS PROTECTED",
    bars: [1.0, 0.96, 1.0, 0.98],
  },
};

function drawConsoleScreen(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  phase: CitadelActivityPhase,
): void {
  const meta = PHASE_MONITOR_META[phase];
  const isAlert = phase === "rogue-trap";

  ctx.fillStyle = isAlert ? "#1c1215" : "#0c182c";
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural telemetry grid
  ctx.strokeStyle = isAlert ? "rgba(245, 158, 11, 0.14)" : "rgba(45, 212, 191, 0.12)";
  ctx.lineWidth = 1;
  for (let x = 24; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 24; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Outer brass-accent border frame
  ctx.strokeStyle = isAlert ? "#f59e0b" : "#d4b26f";
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Header strip
  ctx.fillStyle = isAlert ? "rgba(220, 38, 38, 0.34)" : "rgba(30, 58, 138, 0.55)";
  ctx.fillRect(14, 14, w - 28, 44);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 20px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("AEGIS SPIFFE GATEHOUSE", 26, 43);

  // Status pill top-right
  ctx.fillStyle = meta.accentHex;
  ctx.fillRect(w - 178, 22, 154, 28);
  ctx.fillStyle = "#08101c";
  ctx.font = "700 13px 'Consolas', monospace";
  ctx.fillText(isAlert ? "LOCKDOWN" : "ZERO-TRUST", w - 160, 41);

  // Phase banner
  ctx.fillStyle = meta.accentHex;
  ctx.font = "700 25px 'Consolas', monospace";
  ctx.fillText(meta.banner, 24, 94);

  ctx.fillStyle = "#f1f5f9";
  ctx.font = "700 18px 'Consolas', monospace";
  ctx.fillText(`STATUS : ${meta.status}`, 24, 125);
  ctx.fillText(`CRYPTO : ${meta.svidRate}`, 24, 151);
  ctx.fillText(`MESH   : ${meta.mtlsStat}`, 24, 177);

  // Highlighted threat / compliance box
  ctx.fillStyle = isAlert ? "rgba(239, 68, 68, 0.25)" : "rgba(16, 185, 129, 0.2)";
  ctx.fillRect(24, 192, w - 48, 34);
  ctx.strokeStyle = isAlert ? "#ef4444" : "#10b981";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 192, w - 48, 34);
  ctx.fillStyle = isAlert ? "#fde68a" : "#a7f3d0";
  ctx.font = "700 15px 'Consolas', monospace";
  ctx.fillText(meta.threatLine, 36, 214);

  // Bottom 4 telemetry signal bars
  const labels = ["SVID", "mTLS", "ReBAC", "LOCK"];
  const barBaseY = 294;
  const maxBarH = 44;
  for (let i = 0; i < 4; i += 1) {
    const bx = 28 + i * 116;
    const bw = 96;
    const bh = Math.max(8, Math.round(meta.bars[i] * maxBarH));
    ctx.fillStyle = "rgba(148, 163, 184, 0.22)";
    ctx.fillRect(bx, barBaseY - maxBarH, bw, maxBarH);
    ctx.fillStyle = isAlert && i >= 2 ? "#f97316" : meta.accentHex;
    ctx.fillRect(bx, barBaseY - bh, bw, bh);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "700 12px 'Consolas', monospace";
    ctx.fillText(labels[i], bx + 4, 308);
  }
}

export function createLivingCitadelActors(): LivingCitadelEnsemble {
  const root = new THREE.Group();
  root.name = "LivingCitadelWorld";

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // ---------------------------------------------------------------------------
  // Shared Architectural Palette Materials (ZERO PointLights — Emissive + PBR!)
  // ---------------------------------------------------------------------------
  const travertinePlinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf2ede3,
      roughness: 0.68,
      metalness: 0.06,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4b26f,
      roughness: 0.28,
      metalness: 0.86,
    }),
  );
  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.32,
      metalness: 0.72,
    }),
  );
  const alabasterHullMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8f6f1,
      roughness: 0.34,
      metalness: 0.18,
    }),
  );
  const navyCoatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b346b,
      roughness: 0.56,
      metalness: 0.12,
    }),
  );
  const trouserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x243146,
      roughness: 0.65,
      metalness: 0.08,
    }),
  );
  const shoeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x171c26,
      roughness: 0.36,
      metalness: 0.22,
    }),
  );
  const crispShirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.52,
      metalness: 0.04,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf6c9aa,
      emissive: new THREE.Color("#452718"),
      emissiveIntensity: 0.16,
      roughness: 0.6,
      metalness: 0.02,
    }),
  );
  const noseSkinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xecb996,
      emissive: new THREE.Color("#3c2013"),
      emissiveIntensity: 0.14,
      roughness: 0.62,
      metalness: 0.02,
    }),
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c2231,
      roughness: 0.44,
      metalness: 0.1,
    }),
  );
  const scleraMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color("#dbe7f5"),
      emissiveIntensity: 0.22,
      roughness: 0.2,
      metalness: 0.02,
    }),
  );
  const irisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a3154,
      roughness: 0.25,
      metalness: 0.1,
    }),
  );
  const pupilMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x060a12 }));
  const catchlightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const smileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2685e,
      emissive: new THREE.Color("#521f1a"),
      emissiveIntensity: 0.14,
      roughness: 0.52,
    }),
  );
  const cheekBlushMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe8998d,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    }),
  );
  const visorLensMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const emeraldCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: new THREE.Color("#059669"),
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.3,
    }),
  );
  const emeraldGlowBasicMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.85,
    }),
  );

  // ---------------------------------------------------------------------------
  // 1. SPIFFE / SVID Identity Gatehouse Station + Sculpted Chief Security Architect
  // Positioned at foreground-right Tier 0 plaza (x=+3.35, y=0.0, z=+9.15)
  // Angled 3/4 toward the hero camera so face & console are 100% open & bright!
  // ---------------------------------------------------------------------------
  const gatehouseGroup = new THREE.Group();
  gatehouseGroup.position.set(
    GATEHOUSE_STATION_POS.x,
    GATEHOUSE_STATION_POS.y,
    GATEHOUSE_STATION_POS.z,
  );
  gatehouseGroup.rotation.y = -0.32;
  root.add(gatehouseGroup);

  // Two-tier honed-travertine & brushed-brass Gatehouse Command Dais
  const daisBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.56, 1.66, 0.12, 36)),
    travertinePlinthMat,
  );
  daisBase.position.y = 0.06;
  daisBase.receiveShadow = true;
  daisBase.castShadow = true;
  gatehouseGroup.add(daisBase);

  const daisTop = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.38, 1.44, 0.06, 36)),
    travertinePlinthMat,
  );
  daisTop.position.y = 0.15;
  daisTop.receiveShadow = true;
  gatehouseGroup.add(daisTop);

  const daisBrassRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.42, 0.032, 8, 48)),
    brassMat,
  );
  daisBrassRim.rotation.x = Math.PI / 2;
  daisBrassRim.position.y = 0.18;
  gatehouseGroup.add(daisBrassRim);

  const daisStatusRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.85,
    }),
  );
  const daisStatusRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.58, 0.024, 8, 48)),
    daisStatusRingMat,
  );
  daisStatusRing.rotation.x = Math.PI / 2;
  daisStatusRing.position.y = 0.13;
  gatehouseGroup.add(daisStatusRing);

  // Build Sculpted Chief Zero-Trust Security Architect (standing at local x=-0.38, z=+0.22)
  const buildArchitect = (): ArchitectRig => {
    const group = new THREE.Group();
    group.position.set(-0.38, 0.18, 0.22);
    group.scale.setScalar(1.52);

    // Boots & Tailored Trousers (planted cleanly at local y=0)
    const shoeGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.08, 0.22));
    const leftShoe = new THREE.Mesh(shoeGeo, shoeMat);
    leftShoe.position.set(-0.1, 0.04, 0.03);
    leftShoe.castShadow = true;
    group.add(leftShoe);

    const rightShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rightShoe.position.set(0.1, 0.04, 0.03);
    rightShoe.castShadow = true;
    group.add(rightShoe);

    const legGeo = trackGeo(new THREE.CylinderGeometry(0.082, 0.064, 0.72, 14));
    const leftLeg = new THREE.Mesh(legGeo, trouserMat);
    leftLeg.position.set(-0.1, 0.44, 0);
    leftLeg.castShadow = true;
    group.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, trouserMat);
    rightLeg.position.set(0.1, 0.44, 0);
    rightLeg.castShadow = true;
    group.add(rightLeg);

    // Articulated Upper Body Pivot (breathes & twists subtly)
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 0.8, 0);
    group.add(torsoPivot);

    // Tailored Security Coat Skirt / Waist + Brushed-Brass Belt
    const coatLower = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.23, 0.28, 16)),
      navyCoatMat,
    );
    coatLower.position.y = -0.02;
    coatLower.castShadow = true;
    torsoPivot.add(coatLower);

    const belt = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.185, 0.185, 0.05, 16)),
      shoeMat,
    );
    belt.position.y = 0.08;
    torsoPivot.add(belt);

    const buckle = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.07, 0.055, 0.03)),
      brassMat,
    );
    buckle.position.set(0, 0.08, 0.18);
    torsoPivot.add(buckle);

    // Structured Coat Chest (athletic tailored silhouette)
    const chest = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.225, 0.175, 0.48, 18)),
      navyCoatMat,
    );
    chest.scale.set(1.06, 1, 0.78);
    chest.position.y = 0.34;
    chest.castShadow = true;
    torsoPivot.add(chest);

    // Crisp Alabaster Shirt V-Insert & Emerald-Gold Security Tie
    const shirtFront = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.13, 0.28, 0.05)),
      crispShirtMat,
    );
    shirtFront.position.set(0, 0.44, 0.145);
    torsoPivot.add(shirtFront);

    const tieMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.038, 0.24, 0.025)),
      emeraldCoreMat,
    );
    tieMesh.position.set(0, 0.41, 0.172);
    torsoPivot.add(tieMesh);

    // Brushed-Gold Coat Lapel Piping (left & right)
    const lapelGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.26, 0.032));
    const leftLapel = new THREE.Mesh(lapelGeo, brassMat);
    leftLapel.position.set(-0.08, 0.43, 0.16);
    leftLapel.rotation.z = -0.18;
    torsoPivot.add(leftLapel);

    const rightLapel = new THREE.Mesh(lapelGeo, brassMat);
    rightLapel.position.set(0.08, 0.43, 0.16);
    rightLapel.rotation.z = 0.18;
    torsoPivot.add(rightLapel);

    // Shoulder Epaulettes in Brushed Brass
    const epauletteGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.025, 0.055));
    const leftEp = new THREE.Mesh(epauletteGeo, brassMat);
    leftEp.position.set(-0.2, 0.585, 0);
    torsoPivot.add(leftEp);
    const rightEp = new THREE.Mesh(epauletteGeo, brassMat);
    rightEp.position.set(0.2, 0.585, 0);
    torsoPivot.add(rightEp);

    // Glowing SPIFFE Chest Clearance Badge
    const chestBadgeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: new THREE.Color("#10b981"),
        emissiveIntensity: 1.0,
        roughness: 0.2,
      }),
    );
    const chestBadge = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.068, 0.044, 0.018)),
      chestBadgeMat,
    );
    chestBadge.position.set(0.115, 0.42, 0.172);
    torsoPivot.add(chestBadge);

    // Neck & Crisp Collar
    const collar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.095, 0.115, 0.065, 16)),
      crispShirtMat,
    );
    collar.position.y = 0.59;
    torsoPivot.add(collar);

    const neck = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.076, 0.11, 14)),
      skinMat,
    );
    neck.position.y = 0.65;
    torsoPivot.add(neck);

    // -----------------------------------------------------------------------
    // EXPRESSIVE 3D HEAD (100% Open Bright Front Face + Swept-Back Hair!)
    // -----------------------------------------------------------------------
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.79, 0.01);
    torsoPivot.add(headPivot);

    const cranium = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.176, 22, 18)),
      skinMat,
    );
    cranium.scale.set(0.95, 1.06, 0.96);
    cranium.castShadow = true;
    headPivot.add(cranium);

    // HAIR CAP STRICTLY TILTED BACKWARD (thetaLength=0.46*PI <= 0.5*PI, rotation.x=-0.58, z=-0.042)
    // Forehead, eyebrows, eyes, nose, and smiling mouth remain 100% open & bright!
    const crownHair = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.188, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.46)),
      hairMat,
    );
    crownHair.position.set(0, 0.052, -0.042);
    crownHair.rotation.x = -0.58;
    crownHair.castShadow = true;
    headPivot.add(crownHair);

    // Subtle sculpted swept top-hair volume cleanly above the open forehead
    const topWaveHair = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.135, 16, 10)),
      hairMat,
    );
    topWaveHair.scale.set(0.95, 0.42, 0.68);
    topWaveHair.position.set(0, 0.168, -0.022);
    headPivot.add(topWaveHair);

    // Rear hair silhouette strictly behind the cranium (z < -0.04)
    const rearHair = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.158, 16, 12)),
      hairMat,
    );
    rearHair.scale.set(0.96, 1.0, 0.72);
    rearHair.position.set(0, -0.005, -0.092);
    headPivot.add(rearHair);

    // Sculpted side-temple hair accents strictly behind the eye plane
    const sideHairGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.11, 0.095));
    const leftSideHair = new THREE.Mesh(sideHairGeo, hairMat);
    leftSideHair.position.set(-0.152, 0.045, -0.048);
    headPivot.add(leftSideHair);
    const rightSideHair = new THREE.Mesh(sideHairGeo, hairMat);
    rightSideHair.position.set(0.152, 0.045, -0.048);
    headPivot.add(rightSideHair);

    // Ears + Tactile Emerald Security Comms Earpiece
    const earGeo = trackGeo(new THREE.SphereGeometry(0.032, 10, 8));
    const leftEar = new THREE.Mesh(earGeo, noseSkinMat);
    leftEar.scale.set(0.65, 1.15, 0.85);
    leftEar.position.set(-0.166, 0.005, -0.006);
    headPivot.add(leftEar);

    const rightEar = new THREE.Mesh(earGeo, noseSkinMat);
    rightEar.scale.set(0.65, 1.15, 0.85);
    rightEar.position.set(0.166, 0.005, -0.006);
    headPivot.add(rightEar);

    const commsEarpiece = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.015, 8, 8)),
      emeraldGlowBasicMat,
    );
    commsEarpiece.position.set(0.178, 0.002, 0.01);
    headPivot.add(commsEarpiece);

    // Distinct 3D Eyes: White Sclera + Deep Navy Iris + Pupil + Pure White Catchlight + Eyelid
    const scleraGeo = trackGeo(new THREE.SphereGeometry(0.027, 14, 10));
    const irisGeo = trackGeo(new THREE.SphereGeometry(0.016, 12, 10));
    const pupilGeo = trackGeo(new THREE.SphereGeometry(0.009, 10, 8));
    const catchGeo = trackGeo(new THREE.SphereGeometry(0.0055, 8, 6));
    const eyelidGeo = trackGeo(
      new THREE.SphereGeometry(0.03, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    );

    const buildEye = (sideSign: -1 | 1): THREE.Mesh => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(sideSign * 0.056, 0.024, 0.146);
      headPivot.add(eyeGroup);

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.06, 0.96, 0.78);
      eyeGroup.add(sclera);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.set(0, 0, 0.013);
      iris.scale.set(1, 1, 0.65);
      eyeGroup.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(0, 0, 0.02);
      pupil.scale.set(1, 1, 0.55);
      eyeGroup.add(pupil);

      const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
      catchlight.position.set(0.0065, 0.007, 0.024);
      eyeGroup.add(catchlight);

      const eyelid = new THREE.Mesh(eyelidGeo, skinMat);
      eyelid.rotation.x = -Math.PI * 0.48; // Open wide by default
      eyeGroup.add(eyelid);
      return eyelid;
    };

    const leftEyelid = buildEye(-1);
    const rightEyelid = buildEye(1);

    // Arched Eyebrows (Torus arc bowing upward: rotation.z = +0.14*PI)
    const browGeo = trackGeo(new THREE.TorusGeometry(0.034, 0.0068, 6, 12, Math.PI * 0.72));
    const leftBrow = new THREE.Mesh(browGeo, hairMat);
    leftBrow.position.set(-0.056, 0.048, 0.156);
    leftBrow.rotation.z = Math.PI * 0.14;
    headPivot.add(leftBrow);

    const rightBrow = new THREE.Mesh(browGeo, hairMat);
    rightBrow.position.set(0.056, 0.048, 0.156);
    rightBrow.rotation.z = Math.PI * 0.14;
    headPivot.add(rightBrow);

    // Sculpted Nose
    const nose = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.022, 0.056, 10)),
      noseSkinMat,
    );
    nose.position.set(0, -0.012, 0.168);
    nose.rotation.x = Math.PI * 0.14;
    headPivot.add(nose);

    // Warm Confident Smiling Mouth (Torus arc bowing downward -> corners curve UP!)
    const smile = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.036, 0.0076, 8, 16, Math.PI * 0.72)),
      smileMat,
    );
    smile.position.set(0, -0.048, 0.156);
    smile.rotation.z = Math.PI + Math.PI * 0.14;
    headPivot.add(smile);

    // Subtle Warm Rosy Cheek Highlights
    const cheekGeo = trackGeo(new THREE.CircleGeometry(0.024, 12));
    const leftCheek = new THREE.Mesh(cheekGeo, cheekBlushMat);
    leftCheek.position.set(-0.088, -0.026, 0.136);
    leftCheek.rotation.y = -0.35;
    headPivot.add(leftCheek);

    const rightCheek = new THREE.Mesh(cheekGeo, cheekBlushMat);
    rightCheek.position.set(0.088, -0.026, 0.136);
    rightCheek.rotation.y = 0.35;
    headPivot.add(rightCheek);

    // Sleek Brushed-Gold Security Architect Glasses / AR Visor Frames
    const frameGeo = trackGeo(new THREE.TorusGeometry(0.039, 0.0045, 8, 20));
    const lensGeo = trackGeo(new THREE.CircleGeometry(0.036, 18));

    const leftFrame = new THREE.Mesh(frameGeo, brassMat);
    leftFrame.scale.set(1.16, 0.84, 1);
    leftFrame.position.set(-0.057, 0.024, 0.174);
    headPivot.add(leftFrame);

    const rightFrame = new THREE.Mesh(frameGeo, brassMat);
    rightFrame.scale.set(1.16, 0.84, 1);
    rightFrame.position.set(0.057, 0.024, 0.174);
    headPivot.add(rightFrame);

    const leftLens = new THREE.Mesh(lensGeo, visorLensMat);
    leftLens.scale.set(1.14, 0.82, 1);
    leftLens.position.set(-0.057, 0.024, 0.172);
    headPivot.add(leftLens);

    const rightLens = new THREE.Mesh(lensGeo, visorLensMat);
    rightLens.scale.set(1.14, 0.82, 1);
    rightLens.position.set(0.057, 0.024, 0.172);
    headPivot.add(rightLens);

    const bridge = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.032, 0.006, 0.006)),
      brassMat,
    );
    bridge.position.set(0, 0.028, 0.175);
    headPivot.add(bridge);

    const templeGeo = trackGeo(new THREE.BoxGeometry(0.006, 0.007, 0.17));
    const leftTemple = new THREE.Mesh(templeGeo, brassMat);
    leftTemple.position.set(-0.112, 0.026, 0.088);
    leftTemple.rotation.y = -0.26;
    headPivot.add(leftTemple);

    const rightTemple = new THREE.Mesh(templeGeo, brassMat);
    rightTemple.position.set(0.112, 0.026, 0.088);
    rightTemple.rotation.y = 0.26;
    headPivot.add(rightTemple);

    // Articulated Arms (Shoulders + Upper Arms + Elbows + Forearms + Brass Cuffs + Hands)
    const upperArmGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.048, 0.29, 12));
    const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.046, 0.038, 0.26, 12));
    const jointGeo = trackGeo(new THREE.SphereGeometry(0.056, 10, 8));
    const cuffGeo = trackGeo(new THREE.TorusGeometry(0.042, 0.009, 6, 12));
    const handGeo = trackGeo(new THREE.SphereGeometry(0.046, 10, 8));

    const buildArm = (sideSign: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group } => {
      const shoulder = new THREE.Group();
      shoulder.position.set(sideSign * 0.26, 0.52, 0);
      torsoPivot.add(shoulder);

      const cap = new THREE.Mesh(jointGeo, navyCoatMat);
      shoulder.add(cap);

      const upperArm = new THREE.Mesh(upperArmGeo, navyCoatMat);
      upperArm.position.y = -0.145;
      upperArm.castShadow = true;
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.y = -0.29;
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(forearmGeo, navyCoatMat);
      forearm.position.y = -0.13;
      forearm.castShadow = true;
      elbow.add(forearm);

      const cuff = new THREE.Mesh(cuffGeo, brassMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.245;
      elbow.add(cuff);

      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.scale.set(0.9, 1.1, 0.72);
      hand.position.y = -0.285;
      elbow.add(hand);

      return { shoulder, elbow };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    return {
      group,
      torsoPivot,
      headPivot,
      leftEyelid,
      rightEyelid,
      leftBrow,
      rightBrow,
      leftShoulder: leftArm.shoulder,
      leftElbow: leftArm.elbow,
      rightShoulder: rightArm.shoulder,
      rightElbow: rightArm.elbow,
      chestBadgeMat,
    };
  };

  const architectRig = buildArchitect();
  gatehouseGroup.add(architectRig.group);

  // ---------------------------------------------------------------------------
  // Illuminated SPIFFE / SVID Identity Gatehouse Console (Right of Architect)
  // ---------------------------------------------------------------------------
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(0.62, 0.18, -0.02);
  consoleGroup.rotation.y = 0.16;
  gatehouseGroup.add(consoleGroup);

  const pedestalBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 1.02, 0.56)),
    alabasterHullMat,
  );
  pedestalBody.position.y = 0.51;
  pedestalBody.castShadow = true;
  pedestalBody.receiveShadow = true;
  consoleGroup.add(pedestalBody);

  const pedestalTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.98, 0.08, 0.62)),
    brassMat,
  );
  pedestalTrim.position.y = 1.03;
  consoleGroup.add(pedestalTrim);

  const deskPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: new THREE.Color("#0d9488"),
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.5,
    }),
  );
  const deskDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.84, 0.04, 0.48)),
    deskPanelMat,
  );
  deskDeck.position.set(0, 1.08, 0.04);
  deskDeck.rotation.x = 0.22;
  consoleGroup.add(deskDeck);

  // Tactile Illuminated Policy Lockdown Trigger Key
  const lockdownKeyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: new THREE.Color("#10b981"),
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  );
  const lockdownKey = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.075, 0.085, 0.05, 16)),
    lockdownKeyMat,
  );
  lockdownKey.position.set(-0.24, 1.13, 0.08);
  consoleGroup.add(lockdownKey);

  // Raised Audit Monitor Stanchion + Procedural CanvasTexture Live SVID Display
  const monitorStanchion = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.05, 0.065, 0.66, 12)),
    titaniumMat,
  );
  monitorStanchion.position.set(0.06, 1.38, -0.14);
  consoleGroup.add(monitorStanchion);

  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(0.06, 1.84, -0.1);
  monitorGroup.rotation.x = -0.24;
  consoleGroup.add(monitorGroup);

  const monitorBezel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.36, 0.88, 0.065)),
    titaniumMat,
  );
  monitorBezel.castShadow = true;
  monitorGroup.add(monitorBezel);

  const monitorBrassTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.4, 0.048, 0.082)),
    brassMat,
  );
  monitorBrassTop.position.set(0, 0.455, 0);
  monitorGroup.add(monitorBrassTop);

  // Procedural CanvasTexture (redrawn ONLY when active phase changes!)
  let screenCanvas: HTMLCanvasElement | null = null;
  let screenCtx: CanvasRenderingContext2D | null = null;
  let screenTexture: THREE.CanvasTexture | null = null;
  let renderedPhase: CitadelActivityPhase | null = null;

  if (typeof document !== "undefined") {
    screenCanvas = document.createElement("canvas");
    screenCanvas.width = 512;
    screenCanvas.height = 320;
    screenCtx = screenCanvas.getContext("2d");
    if (screenCtx) {
      drawConsoleScreen(screenCtx, 512, 320, "svid-issue");
      renderedPhase = "svid-issue";
    }
    screenTexture = new THREE.CanvasTexture(screenCanvas);
    screenTexture.colorSpace = THREE.SRGBColorSpace;
    screenTexture.minFilter = THREE.LinearFilter;
    screenTexture.magFilter = THREE.LinearFilter;
    textures.push(screenTexture);
  }

  const monitorScreenMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: screenTexture,
    }),
  );
  const monitorScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.26, 0.78)),
    monitorScreenMat,
  );
  monitorScreen.position.set(0, 0, 0.036);
  monitorGroup.add(monitorScreen);

  // Compact Policy Lockdown Laser Emitter Turret mounted on front-left of console
  const turretMount = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 14)),
    brassMat,
  );
  turretMount.position.set(-0.42, 1.15, -0.16);
  consoleGroup.add(turretMount);

  const turretEmitterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: new THREE.Color("#10b981"),
      emissiveIntensity: 0.9,
      roughness: 0.18,
    }),
  );
  const turretHead = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.105, 14, 10)),
    turretEmitterMat,
  );
  turretHead.position.set(-0.42, 1.28, -0.16);
  consoleGroup.add(turretHead);

  // ---------------------------------------------------------------------------
  // 2. Three Sculpted Brass-Emerald mTLS Verification Archways along r = 7.95
  // ---------------------------------------------------------------------------
  const archways: ArchwayRig[] = [];
  const archPlinthGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.28, 1.85));
  const archPillarGeo = trackGeo(new THREE.BoxGeometry(0.24, 2.02, 0.26));
  const archTopGeo = trackGeo(new THREE.TorusGeometry(0.82, 0.105, 10, 28, Math.PI));
  const archScanGeo = trackGeo(new THREE.TorusGeometry(0.71, 0.036, 8, 28, Math.PI));
  const archKeystoneGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 0));

  for (let i = 0; i < ARCHWAY_ANGLES.length; i += 1) {
    const a = ARCHWAY_ANGLES[i];
    const isFrontHero = i === 0;
    const archGroup = new THREE.Group();
    if (isFrontHero) {
      // Grand wide-open Zero-Trust Triumphal Entry Archway on Tier 1 (z=+6.65)
      // framing the central Citadel Core Dome straight toward the viewer & 1.3u clear of the shuttle lane!
      archGroup.position.set(0, 0.24, 6.65);
      archGroup.rotation.y = Math.PI * 0.5;
      archGroup.scale.set(1.0, 1.08, 1.18);
    } else {
      archGroup.position.set(
        Math.cos(a) * SHUTTLE_ORBIT_RADIUS,
        0.0,
        Math.sin(a) * SHUTTLE_ORBIT_RADIUS,
      );
      // Align portal opening along the shuttle orbital tangent so shuttles fly cleanly through!
      archGroup.rotation.y = -a + Math.PI * 0.5;
    }

    const plinth = new THREE.Mesh(archPlinthGeo, travertinePlinthMat);
    plinth.position.y = 0.14;
    plinth.receiveShadow = true;
    archGroup.add(plinth);

    const innerPillar = new THREE.Mesh(archPillarGeo, titaniumMat);
    innerPillar.position.set(0, 1.24, -0.82);
    innerPillar.castShadow = true;
    archGroup.add(innerPillar);

    const outerPillar = new THREE.Mesh(archPillarGeo, titaniumMat);
    outerPillar.position.set(0, 1.24, 0.82);
    outerPillar.castShadow = true;
    archGroup.add(outerPillar);

    const archSpan = new THREE.Mesh(archTopGeo, brassMat);
    archSpan.rotation.y = Math.PI / 2;
    archSpan.position.set(0, 2.18, 0);
    archSpan.castShadow = true;
    archGroup.add(archSpan);

    const scanRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.72,
      }),
    );
    const scanRing = new THREE.Mesh(archScanGeo, scanRingMat);
    scanRing.rotation.y = Math.PI / 2;
    scanRing.position.set(0, 2.18, 0);
    archGroup.add(scanRing);

    const keystoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: new THREE.Color("#059669"),
        emissiveIntensity: 0.85,
        roughness: 0.2,
      }),
    );
    const keystone = new THREE.Mesh(archKeystoneGeo, keystoneMat);
    keystone.position.set(0, 3.04, 0);
    archGroup.add(keystone);

    root.add(archGroup);
    archways.push({ group: archGroup, scanRingMat, keystoneMat });
  }

  // ---------------------------------------------------------------------------
  // 3. Three Verified Workload Identity Shuttles carrying Glowing Emerald SVIDs
  // ---------------------------------------------------------------------------
  const shuttles: ShuttleRig[] = [];
  const shuttleBodyGeo = trackGeo(new THREE.CapsuleGeometry(0.2, 0.76, 6, 14));
  shuttleBodyGeo.rotateX(Math.PI / 2);
  const shuttleStripeGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.1, 0.68));
  const shuttleWingGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.045, 0.34));
  const shuttleBrassBandGeo = trackGeo(new THREE.TorusGeometry(0.215, 0.022, 8, 18));
  const thrusterGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.075, 0.14, 10));
  thrusterGeo.rotateX(Math.PI / 2);
  const tokenGeo = trackGeo(new THREE.OctahedronGeometry(0.155, 0));
  const tokenRingGeo = trackGeo(new THREE.TorusGeometry(0.21, 0.018, 6, 20));

  for (let i = 0; i < 3; i += 1) {
    const shGroup = new THREE.Group();

    const hull = new THREE.Mesh(shuttleBodyGeo, alabasterHullMat);
    hull.castShadow = true;
    shGroup.add(hull);

    const canopy = new THREE.Mesh(shuttleStripeGeo, navyCoatMat);
    canopy.position.set(0, 0.14, 0.04);
    shGroup.add(canopy);

    const wing = new THREE.Mesh(shuttleWingGeo, brassMat);
    wing.position.set(0, -0.02, -0.06);
    shGroup.add(wing);

    const band = new THREE.Mesh(shuttleBrassBandGeo, brassMat);
    band.position.set(0, 0, 0.14);
    shGroup.add(band);

    const thrusterMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x14b8a6,
        transparent: true,
        opacity: 0.9,
      }),
    );
    const thrusterL = new THREE.Mesh(thrusterGeo, thrusterMat);
    thrusterL.position.set(-0.15, -0.02, -0.5);
    shGroup.add(thrusterL);

    const thrusterR = new THREE.Mesh(thrusterGeo, thrusterMat);
    thrusterR.position.set(0.15, -0.02, -0.5);
    shGroup.add(thrusterR);

    // Levitating Glowing Emerald SPIFFE SVID Token cradled above each shuttle
    const tokenMesh = new THREE.Mesh(tokenGeo, emeraldCoreMat);
    tokenMesh.position.set(0, 0.38, 0);
    shGroup.add(tokenMesh);

    const tokenRing = new THREE.Mesh(tokenRingGeo, brassMat);
    tokenRing.rotation.x = Math.PI / 2;
    tokenRing.position.set(0, 0.38, 0);
    shGroup.add(tokenRing);

    root.add(shGroup);
    shuttles.push({ group: shGroup, tokenMesh, tokenRing, thrusterMat });
  }

  // ---------------------------------------------------------------------------
  // 4. Rogue Compromised Impostor Probe + Amber/Crimson Quarantine Containment Cage
  // ---------------------------------------------------------------------------
  const rogueGroup = new THREE.Group();
  root.add(rogueGroup);

  const rogueHullMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f1924,
      emissive: new THREE.Color("#7f1d1d"),
      emissiveIntensity: 0.4,
      roughness: 0.28,
      metalness: 0.76,
    }),
  );
  const rogueCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
    }),
  );
  const rogueFinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: new THREE.Color("#dc2626"),
      emissiveIntensity: 0.55,
      roughness: 0.3,
      metalness: 0.5,
    }),
  );

  const rogueBody = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.42, 0)),
    rogueHullMat,
  );
  rogueBody.scale.set(1.08, 0.74, 1.32);
  rogueBody.castShadow = true;
  rogueGroup.add(rogueBody);

  const rogueEye = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.15, 12, 10)),
    rogueCoreMat,
  );
  rogueEye.position.set(0, 0.04, 0.34);
  rogueGroup.add(rogueEye);

  const finGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.72, 4));
  for (let i = 0; i < 4; i += 1) {
    const fin = new THREE.Mesh(finGeo, rogueFinMat);
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    fin.position.set(Math.cos(a) * 0.44, Math.sin(a) * 0.28, -0.08);
    fin.rotation.z = a - Math.PI / 2;
    rogueGroup.add(fin);
  }

  const rogueDisruptRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.62, 0.032, 8, 28)),
    rogueCoreMat,
  );
  rogueDisruptRing.rotation.x = Math.PI * 0.42;
  rogueGroup.add(rogueDisruptRing);

  // Recessed Quarantine Trap Pad at (-1.65, 0.0, +9.72)
  const trapPadGroup = new THREE.Group();
  trapPadGroup.position.set(ROGUE_TRAP_CENTER.x, 0.0, ROGUE_TRAP_CENTER.z);
  root.add(trapPadGroup);

  const trapBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.22, 1.32, 0.09, 8)),
    titaniumMat,
  );
  trapBase.position.y = 0.045;
  trapBase.receiveShadow = true;
  trapPadGroup.add(trapBase);

  const trapBezel = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.18, 0.042, 8, 8)),
    brassMat,
  );
  trapBezel.rotation.x = Math.PI / 2;
  trapBezel.position.y = 0.095;
  trapPadGroup.add(trapBezel);

  // Rising Blazing Amber / Crimson Zero-Trust Quarantine Containment Cage
  const cageGroup = new THREE.Group();
  cageGroup.position.y = 0.09;
  trapPadGroup.add(cageGroup);

  const cageBarMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const cageRingCrimsonMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const cageFieldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const cageBarGeo = trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 2.6, 8));
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const bar = new THREE.Mesh(cageBarGeo, cageBarMat);
    bar.position.set(Math.cos(a) * 1.06, 1.3, Math.sin(a) * 1.06);
    cageGroup.add(bar);
  }

  const cageFieldShell = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.06, 1.06, 2.52, 8, 1, true)),
    cageFieldMat,
  );
  cageFieldShell.position.y = 1.28;
  cageGroup.add(cageFieldShell);

  const cageRingLow = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.09, 0.044, 8, 24)),
    cageRingCrimsonMat,
  );
  cageRingLow.rotation.x = Math.PI / 2;
  cageRingLow.position.y = 0.45;
  cageGroup.add(cageRingLow);

  const cageRingMid = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.13, 0.048, 8, 24)),
    cageBarMat,
  );
  cageRingMid.rotation.x = Math.PI / 2;
  cageRingMid.position.y = 1.42;
  cageGroup.add(cageRingMid);

  const cageRingTop = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.06, 0.048, 8, 24)),
    cageRingCrimsonMat,
  );
  cageRingTop.rotation.x = Math.PI / 2;
  cageRingTop.position.y = 2.54;
  cageGroup.add(cageRingTop);

  // ---------------------------------------------------------------------------
  // 5. Converging Laser Sweep Beams & SVID Issuance Beam (Zero-Allocation Unit Cylinders)
  // ---------------------------------------------------------------------------
  const unitBeamGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 1.0, 8, 1, true));
  unitBeamGeo.rotateX(Math.PI / 2); // Align along +Z so lookAt aims the beam cleanly!

  const primaryLaserMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  const sweepLaserMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  const svidBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );

  const primaryLaser = new THREE.Mesh(unitBeamGeo, primaryLaserMat);
  const sweepLaserL = new THREE.Mesh(unitBeamGeo, sweepLaserMat);
  const sweepLaserR = new THREE.Mesh(unitBeamGeo, sweepLaserMat);
  const svidIssuanceBeam = new THREE.Mesh(unitBeamGeo, svidBeamMat);
  root.add(primaryLaser, sweepLaserL, sweepLaserR, svidIssuanceBeam);

  // ---------------------------------------------------------------------------
  // 6. Emerald Zero-Trust Verified Crown Seal (Illuminating Citadel Core)
  // ---------------------------------------------------------------------------
  const crownSealGroup = new THREE.Group();
  crownSealGroup.position.set(0, 3.35, 0);
  root.add(crownSealGroup);

  const crownEmeraldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: new THREE.Color("#059669"),
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.35,
    }),
  );
  const crownHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const crownOuterRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.66, 0.056, 10, 48)),
    brassMat,
  );
  crownOuterRing.rotation.x = Math.PI / 2;
  crownSealGroup.add(crownOuterRing);

  const crownInnerEmeraldRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.48, 0.044, 10, 48)),
    crownEmeraldMat,
  );
  crownInnerEmeraldRing.rotation.x = Math.PI / 2;
  crownSealGroup.add(crownInnerEmeraldRing);

  // 6 Sculpted Faceted Emerald Attestation Crests around the Crown Seal
  const crestGeo = trackGeo(new THREE.OctahedronGeometry(0.18, 0));
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const crest = new THREE.Mesh(crestGeo, crownEmeraldMat);
    crest.scale.set(0.85, 1.45, 0.85);
    crest.position.set(Math.cos(a) * 1.66, 0.18, Math.sin(a) * 1.66);
    crownSealGroup.add(crest);
  }

  // Luminous Overhead Verified Crown Seal Halo Ring & Vertical Emerald Curtain
  const crownUpperHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.18, 0.04, 8, 42)),
    crownHaloMat,
  );
  crownUpperHalo.rotation.x = Math.PI / 2;
  crownUpperHalo.position.y = 0.82;
  crownSealGroup.add(crownUpperHalo);

  const crownCurtain = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.22, 1.56, 1.15, 32, 1, true)),
    crownHaloMat,
  );
  crownCurtain.position.y = 0.42;
  crownSealGroup.add(crownCurtain);

  // Pre-allocated scratch vectors & pulse buffer for zero-allocation per-frame updates
  const vecFrom = new THREE.Vector3();
  const vecTo = new THREE.Vector3();
  const vecMid = new THREE.Vector3();
  const turretWorldPos = new THREE.Vector3();
  const coreTopPos = new THREE.Vector3(0, 3.3, 0);
  const archPulses: [number, number, number] = [0, 0, 0];

  const aimUnitBeam = (
    beam: THREE.Mesh,
    from: THREE.Vector3,
    to: THREE.Vector3,
    radiusScale: number,
  ): void => {
    const dist = from.distanceTo(to);
    if (dist < 0.01) {
      beam.visible = false;
      return;
    }
    beam.visible = true;
    vecMid.copy(from).add(to).multiplyScalar(0.5);
    beam.position.copy(vecMid);
    beam.lookAt(to);
    beam.scale.set(radiusScale, radiusScale, dist);
  };

  // ---------------------------------------------------------------------------
  // Zero-Allocation Per-Frame Update
  // ---------------------------------------------------------------------------
  const update = (snapshot: Readonly<CitadelDirectorSnapshot>, duskMode: boolean): void => {
    // 1. Update procedural CanvasTexture ONLY when active phase changes
    if (renderedPhase !== snapshot.phase && screenCtx && screenTexture) {
      drawConsoleScreen(screenCtx, 512, 320, snapshot.phase);
      screenTexture.needsUpdate = true;
      renderedPhase = snapshot.phase;
    }

    // 2. Chief Security Architect breathing, blink, head tracking & arm gestures
    const a = snapshot.architect;
    architectRig.torsoPivot.position.y = 0.8 + a.breathOffsetY;
    architectRig.torsoPivot.rotation.y = a.torsoTwistY;
    architectRig.headPivot.rotation.y = a.headYaw;
    architectRig.headPivot.rotation.x = a.headPitch;

    // Smooth natural eyelid blink (-0.48*PI open -> +0.02*PI closed)
    const lidRot = -Math.PI * 0.48 + a.blinkAmount * Math.PI * 0.5;
    architectRig.leftEyelid.rotation.x = lidRot;
    architectRig.rightEyelid.rotation.x = lidRot;

    const browY = 0.048 + a.eyebrowRaise * 0.014;
    architectRig.leftBrow.position.y = browY;
    architectRig.rightBrow.position.y = browY;

    architectRig.leftShoulder.rotation.x = a.leftShoulderX;
    architectRig.leftShoulder.rotation.z = a.leftShoulderZ;
    architectRig.leftElbow.rotation.x = a.leftElbowX;
    architectRig.rightShoulder.rotation.x = a.rightShoulderX;
    architectRig.rightShoulder.rotation.z = a.rightShoulderZ;
    architectRig.rightElbow.rotation.x = a.rightElbowX;

    // Gatehouse alert vs verified emissive hues
    const isQuarantine = snapshot.quarantineLock > 0.35;
    const emissiveBoost = duskMode ? 1.25 : 1.0;

    if (isQuarantine) {
      daisStatusRingMat.color.setHex(0xf59e0b);
      deskPanelMat.emissive.setHex(0xd97706);
      lockdownKeyMat.color.setHex(0xef4444);
      lockdownKeyMat.emissive.setHex(0xef4444);
      turretEmitterMat.color.setHex(0xf59e0b);
      turretEmitterMat.emissive.setHex(0xf59e0b);
      architectRig.chestBadgeMat.color.setHex(0xfbbf24);
      architectRig.chestBadgeMat.emissive.setHex(0xd97706);
    } else {
      daisStatusRingMat.color.setHex(0x10b981);
      deskPanelMat.emissive.setHex(0x0d9488);
      lockdownKeyMat.color.setHex(0x10b981);
      lockdownKeyMat.emissive.setHex(0x059669);
      turretEmitterMat.color.setHex(0x10b981);
      turretEmitterMat.emissive.setHex(0x059669);
      architectRig.chestBadgeMat.color.setHex(0x34d399);
      architectRig.chestBadgeMat.emissive.setHex(0x10b981);
    }
    turretEmitterMat.emissiveIntensity = (0.75 + snapshot.quarantineLock * 0.9) * emissiveBoost;
    deskPanelMat.emissiveIntensity = (0.42 + snapshot.svidIssuance * 0.35) * emissiveBoost;

    // 3. Verified Workload Identity Shuttles & mTLS Verification Archway Pulses
    let archMax0 = 0;
    let archMax1 = 0;
    let archMax2 = 0;
    for (let i = 0; i < 3; i += 1) {
      const shPose = snapshot.shuttles[i];
      const rig = shuttles[i];
      rig.group.position.set(shPose.x, shPose.y, shPose.z);
      rig.group.rotation.set(0, shPose.yaw, shPose.bankRoll);
      rig.tokenMesh.position.y = shPose.tokenBobY;
      rig.tokenMesh.rotation.y = shPose.tokenSpinY;
      rig.tokenRing.position.y = shPose.tokenBobY;
      rig.tokenRing.rotation.z = -shPose.tokenSpinY * 0.8;
      rig.thrusterMat.opacity = 0.65 + shPose.archVerifyPulse * 0.35;

      // Track closest shuttle proximity to each archway
      for (let aIdx = 0; aIdx < 3; aIdx += 1) {
        const diff = Math.abs(
          Math.atan2(
            Math.sin(shPose.angle - ARCHWAY_ANGLES[aIdx]),
            Math.cos(shPose.angle - ARCHWAY_ANGLES[aIdx]),
          ),
        );
        const proximity = diff < 0.36 ? 1 - diff / 0.36 : 0;
        if (aIdx === 0 && proximity > archMax0) archMax0 = proximity;
        else if (aIdx === 1 && proximity > archMax1) archMax1 = proximity;
        else if (aIdx === 2 && proximity > archMax2) archMax2 = proximity;
      }
    }

    archPulses[0] = archMax0;
    archPulses[1] = archMax1;
    archPulses[2] = archMax2;
    for (let i = 0; i < archways.length; i += 1) {
      const p = Math.min(1, snapshot.mtlsVerify * 0.55 + archPulses[i] * 0.75);
      archways[i].scanRingMat.opacity = 0.32 + p * 0.65;
      archways[i].scanRingMat.color.setHex(p > 0.72 ? 0x34d399 : 0x0d9488);
      archways[i].keystoneMat.emissiveIntensity = (0.45 + p * 1.15) * emissiveBoost;
    }

    // 4. Rogue Compromised Impostor Probe & Blazing Quarantine Containment Cage
    const r = snapshot.rogue;
    rogueGroup.position.set(r.x, r.y, r.z);
    rogueGroup.rotation.set(r.pitch, r.yaw, r.roll);
    rogueDisruptRing.rotation.z = snapshot.cageSpinAngle * 1.6;
    rogueHullMat.emissiveIntensity = (0.25 + r.threatGlow * 1.05) * emissiveBoost;

    const qLock = snapshot.quarantineLock;
    if (qLock > 0.02) {
      cageGroup.visible = true;
      cageGroup.scale.set(1, Math.max(0.02, qLock), 1);
      cageRingLow.rotation.z = snapshot.cageSpinAngle;
      cageRingMid.rotation.z = -snapshot.cageSpinAngle * 1.25;
      cageRingTop.rotation.z = snapshot.cageSpinAngle * 0.85;
      cageBarMat.opacity = 0.4 + qLock * 0.56;
      cageRingCrimsonMat.opacity = 0.45 + qLock * 0.5;
      cageFieldMat.opacity = (0.12 + 0.14 * Math.abs(Math.sin(snapshot.laserSweepPhase))) * qLock;

      // Compute exact world position of Gatehouse Turret without allocations
      gatehouseGroup.updateMatrixWorld(false);
      turretWorldPos.set(0, 0, 0);
      turretHead.localToWorld(turretWorldPos);

      vecTo.set(r.x, r.y, r.z);
      aimUnitBeam(primaryLaser, turretWorldPos, vecTo, 0.85 + 0.35 * qLock);
      primaryLaserMat.opacity = 0.5 + 0.45 * qLock;

      // Dual sweeping containment lasers scanning vertically from trap pad rims
      const sweepY = r.y + Math.sin(snapshot.laserSweepPhase * 1.8) * 0.42;
      vecFrom.set(ROGUE_TRAP_CENTER.x - 1.08, 0.18, ROGUE_TRAP_CENTER.z + 0.38);
      vecTo.set(r.x, sweepY, r.z);
      aimUnitBeam(sweepLaserL, vecFrom, vecTo, 0.65);

      vecFrom.set(ROGUE_TRAP_CENTER.x + 1.08, 0.18, ROGUE_TRAP_CENTER.z - 0.38);
      vecTo.set(r.x, r.y - Math.sin(snapshot.laserSweepPhase * 1.8) * 0.42, r.z);
      aimUnitBeam(sweepLaserR, vecFrom, vecTo, 0.65);
    } else {
      cageGroup.visible = false;
      primaryLaser.visible = false;
      sweepLaserL.visible = false;
      sweepLaserR.visible = false;
    }

    // 5. SPIFFE SVID Issuance Telemetry Beam (Core -> Gatehouse Console during Phase 1 / 4)
    if (snapshot.svidIssuance > 0.35 && qLock < 0.35) {
      gatehouseGroup.updateMatrixWorld(false);
      turretWorldPos.set(0, 0, 0);
      turretHead.localToWorld(turretWorldPos);
      aimUnitBeam(svidIssuanceBeam, coreTopPos, turretWorldPos, 0.55);
      svidBeamMat.opacity = Math.min(0.68, (snapshot.svidIssuance - 0.25) * 0.82);
    } else {
      svidIssuanceBeam.visible = false;
    }

    // 6. Emerald Zero-Trust Verified Crown Seal around Citadel HSM Core
    const seal = snapshot.crownSeal;
    crownSealGroup.position.y = snapshot.crownHoverY;
    crownSealGroup.rotation.y = snapshot.crownSpinAngle;
    const sealScale = 0.92 + seal * 0.14;
    crownSealGroup.scale.set(sealScale, sealScale, sealScale);
    crownEmeraldMat.emissiveIntensity = (0.35 + seal * 1.35) * emissiveBoost;
    crownHaloMat.opacity = 0.08 + seal * 0.46;
    crownCurtain.visible = seal > 0.22;
  };

  const dispose = (): void => {
    for (const tex of textures) {
      tex.dispose();
    }
    for (const mat of materials) {
      mat.dispose();
    }
    for (const geo of geometries) {
      geo.dispose();
    }
  };

  return { root, update, dispose };
}
