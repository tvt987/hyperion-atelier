import * as THREE from "three";
import type { DisposableRegistry } from "./proceduralPbrFoundry";
import {
  SUPERPOD_PHASE_CONFIGS,
  SUPERPOD_RACK_XS,
  WALKWAY_CENTER_Z,
  type SuperPodActivityPhase,
  type SuperPodActorKinematics,
} from "../engine/superpodActivityDirector";

export interface LivingSuperPodWorld {
  readonly root: THREE.Group;
  update: (kinematics: Readonly<SuperPodActorKinematics>, isServiceBay: boolean) => void;
  dispose: () => void;
}

const WALKWAY_TOP_Y = 0.095;
const SHUTTLE_COUNT = 16;
const REROUTE_PULSE_COUNT = 6;
const RACK_HEIGHT = 5.35;
const RACK_WIDTH = 2.38;

function drawTelemetryCartCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  phase: SuperPodActivityPhase
): void {
  const cfg = SUPERPOD_PHASE_CONFIGS[phase];

  // Obsidian display backdrop
  ctx.fillStyle = "#080d18";
  ctx.fillRect(0, 0, w, h);

  // Subtle diagnostic grid
  ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
  ctx.lineWidth = 1;
  for (let gx = 24; gx < w; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 52);
    ctx.lineTo(gx, h - 24);
    ctx.stroke();
  }
  for (let gy = 64; gy < h - 20; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(16, gy);
    ctx.lineTo(w - 16, gy);
    ctx.stroke();
  }

  // Header strip
  ctx.fillStyle = "#111a2c";
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = cfg.telemetryAccentHex;
  ctx.fillRect(0, 0, w, 4);

  // Phase title & badge
  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 20px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText(cfg.telemetryTitle, 16, 31);

  ctx.fillStyle = cfg.telemetryAccentHex;
  ctx.fillRect(w - 122, 11, 108, 25);
  ctx.fillStyle = "#060911";
  ctx.font = "800 13px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText(cfg.telemetryBadge, w - 110, 28);

  // Left: 4-Rack NVL72 Thermal & Load Bar Chart
  const rackTemps =
    phase === "hot_spare_swap"
      ? [46, 48, 89, 54]
      : phase === "ring_allreduce"
        ? [58, 61, 60, 57]
        : phase === "goodput_lock"
          ? [49, 50, 44, 52]
          : [44, 46, 48, 45];

  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 12px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText("NVL72 RACK THERMAL (C)", 18, 72);

  for (let r = 0; r < 4; r++) {
    const temp = rackTemps[r];
    const barX = 22 + r * 52;
    const barMaxH = 104;
    const barH = Math.round(((temp - 20) / 80) * barMaxH);
    const barY = 186 - barH;

    ctx.fillStyle = "#172033";
    ctx.fillRect(barX, 82, 34, barMaxH);

    if (phase === "hot_spare_swap" && r === 2) {
      ctx.fillStyle = "#f43f5e";
    } else if ((phase === "hot_spare_swap" || phase === "goodput_lock") && r === 3) {
      ctx.fillStyle = "#10b981";
    } else {
      ctx.fillStyle = phase === "ring_allreduce" ? "#06b6d4" : "#f59e0b";
    }
    ctx.fillRect(barX, barY, 34, barH);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 12px 'JetBrains Mono', Consolas, monospace";
    ctx.fillText(`R${r}`, barX + 9, 204);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 11px 'JetBrains Mono', Consolas, monospace";
    ctx.fillText(`${temp}C`, barX + 5, barY - 5);
  }

  // Right: AllReduce Optical Bus Waveform & Phase Readouts
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 12px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText("ALLREDUCE / NVLINK 5 WAVE", 244, 72);

  ctx.strokeStyle = cfg.telemetryAccentHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= 246; x += 6) {
    const freq = phase === "ring_allreduce" ? 0.11 : phase === "hot_spare_swap" ? 0.08 : 0.055;
    const amp = phase === "ring_allreduce" ? 30 : phase === "goodput_lock" ? 18 : 22;
    const y = 132 + Math.sin(x * freq) * amp * Math.cos(x * 0.018);
    if (x === 0) ctx.moveTo(244 + x, y);
    else ctx.lineTo(244 + x, y);
  }
  ctx.stroke();

  // Secondary emerald reference curve
  ctx.strokeStyle = "#10b981";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= 246; x += 8) {
    const y = 136 + Math.cos(x * 0.05 + 0.8) * 14;
    if (x === 0) ctx.moveTo(244 + x, y);
    else ctx.lineTo(244 + x, y);
  }
  ctx.stroke();

  // Metric cards at bottom
  ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
  ctx.fillRect(16, 220, w - 32, 84);
  ctx.strokeStyle = cfg.telemetryAccentHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 220, w - 32, 84);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 19px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText(cfg.telemetryMetricA, 28, 254);

  ctx.fillStyle = "#67e8f9";
  ctx.font = "600 16px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText(cfg.telemetryMetricB, 28, 286);
}

function createGoodputBannerTexture(registry: DisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = "rgba(6, 28, 26, 0.86)";
    ctx.fillRect(10, 14, 492, 100);
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 14, 492, 100);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 22, 476, 84);

    ctx.fillStyle = "#6ee7b7";
    ctx.font = "800 34px 'JetBrains Mono', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText("99.4% GOODPUT LOCK", 256, 65);

    ctx.fillStyle = "#fde68a";
    ctx.font = "700 17px 'JetBrains Mono', Consolas, monospace";
    ctx.fillText("NVL72 ALLREDUCE CONVERGED | ASYNC CKPT", 256, 94);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return registry.track(tex);
}

export function createLivingSuperPodWorld(registry: DisposableRegistry): LivingSuperPodWorld {
  const root = new THREE.Group();
  root.name = "LivingSuperPodWorld";

  // Pre-allocated scratch transforms (strictly ZERO per-frame allocations)
  const scratchMat = new THREE.Matrix4();
  const scratchPos = new THREE.Vector3();
  const scratchScale = new THREE.Vector3(1, 1, 1);
  const scratchQuat = new THREE.Quaternion();
  const scratchEuler = new THREE.Euler();
  const scratchCol = new THREE.Color();

  // -------------------------------------------------------------------------
  // Shared Sculpted Materials (ZERO PointLights; crisp PBR + subtle emissive)
  // -------------------------------------------------------------------------
  const titaniumMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xb8c7da,
      roughness: 0.28,
      metalness: 0.84,
    })
  );
  const darkGraphiteJacketMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x243044,
      emissive: 0x0f172a,
      emissiveIntensity: 0.22,
      roughness: 0.46,
      metalness: 0.22,
    })
  );
  const trousersMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2736,
      emissive: 0x0b101a,
      emissiveIntensity: 0.16,
      roughness: 0.62,
      metalness: 0.1,
    })
  );
  const ivoryShirtMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xf8f4ec,
      emissive: 0x3a342a,
      emissiveIntensity: 0.22,
      roughness: 0.52,
      metalness: 0.04,
    })
  );
  const skinMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xf4c7a3,
      emissive: 0x4c2b18,
      emissiveIntensity: 0.24,
      roughness: 0.5,
      metalness: 0.02,
    })
  );
  const cheekBlushMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xee9f88,
      emissive: 0x421d14,
      emissiveIntensity: 0.18,
      roughness: 0.6,
      metalness: 0.0,
    })
  );
  const hairMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1e28,
      roughness: 0.56,
      metalness: 0.14,
    })
  );
  const scleraMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x64748b,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.0,
    })
  );
  const irisMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.12,
      metalness: 0.1,
    })
  );
  const pupilMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x04070d })
  );
  const catchlightMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  );
  const lipSmileMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xd06b5c,
      emissive: 0x3b1510,
      emissiveIntensity: 0.2,
      roughness: 0.4,
      metalness: 0.04,
    })
  );
  const sapphireFrameMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.85,
    })
  );
  const sapphireLensMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  const copperGoldMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x92400e,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.9,
    })
  );
  const emeraldCoreMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.5,
    })
  );
  const cyanPipingMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  const copperGlowMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false })
  );
  const emeraldGlowMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x34d399, toneMapped: false })
  );
  const obsidianMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x182234,
      roughness: 0.36,
      metalness: 0.78,
    })
  );
  const rubberMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.82,
      metalness: 0.08,
    })
  );

  // -------------------------------------------------------------------------
  // 1. Illuminated NVL72 Hot-Aisle Inspection Walkway (z = 3.88, clear of doors)
  // -------------------------------------------------------------------------
  const walkwayGroup = new THREE.Group();
  walkwayGroup.position.set(0, 0, WALKWAY_CENTER_Z);

  const walkwayDeck = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(13.6, 0.07, 1.32)),
    obsidianMat
  );
  walkwayDeck.position.y = 0.06;
  walkwayDeck.receiveShadow = true;
  walkwayGroup.add(walkwayDeck);

  // Brushed titanium beveled curb rails along front & back edges
  const curbGeo = registry.track(new THREE.BoxGeometry(13.68, 0.04, 0.09));
  for (const cz of [-0.66, 0.66]) {
    const curb = new THREE.Mesh(curbGeo, titaniumMat);
    curb.position.set(0, 0.09, cz);
    walkwayGroup.add(curb);
  }

  // Luminous copper-cyan LED inspection aisle guide strips
  const walkwayGuideMatFront = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  const walkwayGuideMatRear = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, toneMapped: false })
  );
  const guideStripGeo = registry.track(new THREE.BoxGeometry(13.2, 0.018, 0.04));
  const frontStrip = new THREE.Mesh(guideStripGeo, walkwayGuideMatFront);
  frontStrip.position.set(0, 0.105, 0.58);
  walkwayGroup.add(frontStrip);
  const rearStrip = new THREE.Mesh(guideStripGeo, walkwayGuideMatRear);
  rearStrip.position.set(0, 0.105, -0.58);
  walkwayGroup.add(rearStrip);

  // 4 Low-profile walkway safety bollards at outer ends
  const bollardGeo = registry.track(new THREE.CylinderGeometry(0.055, 0.068, 0.56, 12));
  const bollardCapGeo = registry.track(new THREE.CylinderGeometry(0.058, 0.058, 0.06, 12));
  for (const bx of [-6.45, 6.45]) {
    for (const bz of [-0.56, 0.56]) {
      const post = new THREE.Mesh(bollardGeo, titaniumMat);
      post.position.set(bx, 0.34, bz);
      post.castShadow = true;
      walkwayGroup.add(post);
      const cap = new THREE.Mesh(bollardCapGeo, bz > 0 ? cyanPipingMat : copperGlowMat);
      cap.position.set(bx, 0.63, bz);
      walkwayGroup.add(cap);
    }
  }
  root.add(walkwayGroup);

  // -------------------------------------------------------------------------
  // 2. Sculpted 3D AI Infrastructure SuperPOD Architect (2.34 units tall)
  // -------------------------------------------------------------------------
  const architectRoot = new THREE.Group();
  architectRoot.name = "SuperPodArchitect";
  architectRoot.position.set(-0.65, WALKWAY_TOP_Y, WALKWAY_CENTER_Z);
  architectRoot.scale.setScalar(1.07);

  const thighGeo = registry.track(new THREE.CapsuleGeometry(0.084, 0.32, 8, 12));
  const calfGeo = registry.track(new THREE.CapsuleGeometry(0.07, 0.34, 8, 12));
  const shoeMainGeo = registry.track(new THREE.BoxGeometry(0.14, 0.095, 0.26));
  const shoeToeGeo = registry.track(new THREE.SphereGeometry(0.068, 10, 8));
  const shoeHeelGeo = registry.track(new THREE.BoxGeometry(0.145, 0.04, 0.06));

  const buildLeg = (sideSign: 1 | -1) => {
    const hip = new THREE.Group();
    hip.position.set(sideSign * 0.115, 1.04, 0);

    const thigh = new THREE.Mesh(thighGeo, trousersMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.46;
    const calf = new THREE.Mesh(calfGeo, trousersMat);
    calf.position.y = -0.24;
    calf.castShadow = true;
    knee.add(calf);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.53, 0.04);
    const shoeMain = new THREE.Mesh(shoeMainGeo, rubberMat);
    shoeMain.castShadow = true;
    shoeGroup.add(shoeMain);
    const toe = new THREE.Mesh(shoeToeGeo, rubberMat);
    toe.scale.set(1.0, 0.68, 1.0);
    toe.position.set(0, -0.008, 0.115);
    shoeGroup.add(toe);
    const heelAccent = new THREE.Mesh(shoeHeelGeo, copperGoldMat);
    heelAccent.position.set(0, -0.02, -0.105);
    shoeGroup.add(heelAccent);
    knee.add(shoeGroup);

    hip.add(knee);
    return { hip, knee };
  };

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);
  architectRoot.add(leftLeg.hip, rightLeg.hip);

  // Tailored Torso Group (pelvis + ivory shirt + dark-graphite ESD jacket + emblem)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.04, 0);

  const pelvis = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.19, 0.17, 0.16, 16)),
    trousersMat
  );
  pelvis.position.y = 0.04;
  pelvis.castShadow = true;
  torsoGroup.add(pelvis);

  // ESD Grounding Belt & Titanium Buckle
  const belt = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.198, 0.198, 0.048, 16)),
    rubberMat
  );
  belt.position.y = 0.11;
  torsoGroup.add(belt);
  const buckle = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.085, 0.055, 0.04)),
    titaniumMat
  );
  buckle.position.set(0, 0.11, 0.19);
  torsoGroup.add(buckle);
  const esdDot = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.022, 0.022, 0.015)),
    emeraldGlowMat
  );
  esdDot.position.set(0, 0.11, 0.212);
  torsoGroup.add(esdDot);

  // Crisp Ivory Dress Shirt Inner Chest (clearly visible in V-opening!)
  const ivoryChest = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.215, 0.182, 0.56, 18)),
    ivoryShirtMat
  );
  ivoryChest.scale.set(1.04, 1.0, 0.78);
  ivoryChest.position.y = 0.42;
  ivoryChest.castShadow = true;
  torsoGroup.add(ivoryChest);

  // Ivory shirt collar wings
  const shirtCollar = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.105, 0.118, 0.075, 16)),
    ivoryShirtMat
  );
  shirtCollar.position.y = 0.71;
  torsoGroup.add(shirtCollar);

  // Dark-Graphite Anti-Static Datacenter Jacket (back shell + tailored left/right front panels)
  const jacketBack = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.232, 0.205, 0.6, 18, 1, false, Math.PI * 0.24, Math.PI * 1.52)),
    darkGraphiteJacketMat
  );
  jacketBack.scale.set(1.06, 1.0, 0.84);
  jacketBack.position.y = 0.41;
  jacketBack.rotation.y = Math.PI;
  jacketBack.castShadow = true;
  torsoGroup.add(jacketBack);

  // Tailored Front Jacket Panels flanking the open crisp ivory V-shirt
  const frontPanelGeo = registry.track(new THREE.BoxGeometry(0.165, 0.56, 0.095));
  const lapelGeo = registry.track(new THREE.BoxGeometry(0.068, 0.26, 0.045));
  const seamPipingGeo = registry.track(new THREE.BoxGeometry(0.014, 0.52, 0.018));

  for (const side of [-1, 1] as const) {
    const panel = new THREE.Mesh(frontPanelGeo, darkGraphiteJacketMat);
    panel.position.set(side * 0.135, 0.405, 0.132);
    panel.rotation.y = side * -0.22;
    panel.castShadow = true;
    torsoGroup.add(panel);

    const lapel = new THREE.Mesh(lapelGeo, darkGraphiteJacketMat);
    lapel.position.set(side * 0.09, 0.56, 0.172);
    lapel.rotation.z = side * -0.24;
    lapel.rotation.y = side * -0.18;
    torsoGroup.add(lapel);

    const piping = new THREE.Mesh(seamPipingGeo, cyanPipingMat);
    piping.position.set(side * 0.215, 0.41, 0.142);
    torsoGroup.add(piping);
  }

  // Structured Jacket Shoulders & Back Collar
  const shoulderCapGeo = registry.track(new THREE.SphereGeometry(0.105, 14, 12));
  for (const side of [-1, 1] as const) {
    const sc = new THREE.Mesh(shoulderCapGeo, darkGraphiteJacketMat);
    sc.scale.set(1.05, 0.82, 0.96);
    sc.position.set(side * 0.235, 0.64, 0);
    sc.castShadow = true;
    torsoGroup.add(sc);
  }
  const jacketCollar = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.118, 0.028, 10, 18, Math.PI * 1.28)),
    darkGraphiteJacketMat
  );
  jacketCollar.rotation.x = Math.PI / 2;
  jacketCollar.rotation.z = Math.PI * 0.86;
  jacketCollar.position.set(0, 0.715, -0.015);
  torsoGroup.add(jacketCollar);

  // Emerald-Gold GPU Cluster Emblem on Left Chest (+X side)
  const emblemGroup = new THREE.Group();
  emblemGroup.position.set(0.132, 0.52, 0.194);
  emblemGroup.rotation.y = -0.18;
  const emblemFrame = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.044, 0.044, 0.018, 8)),
    copperGoldMat
  );
  emblemFrame.rotation.x = Math.PI / 2;
  emblemGroup.add(emblemFrame);
  const emblemCore = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.042, 0.042, 0.022)),
    emeraldCoreMat
  );
  emblemCore.rotation.z = Math.PI / 4;
  emblemGroup.add(emblemCore);
  torsoGroup.add(emblemGroup);

  // Subtle Datacenter Security Badge on Right Chest (-X side)
  const idBadge = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.064, 0.088, 0.014)),
    titaniumMat
  );
  idBadge.position.set(-0.13, 0.37, 0.19);
  idBadge.rotation.y = 0.18;
  torsoGroup.add(idBadge);
  const idBadgeStripe = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.056, 0.018, 0.016)),
    cyanPipingMat
  );
  idBadgeStripe.position.set(-0.13, 0.398, 0.192);
  idBadgeStripe.rotation.y = 0.18;
  torsoGroup.add(idBadgeStripe);

  // Articulated Left (+X, cart-side) & Right (-X, gesture-side) Arms
  const upperArmGeo = registry.track(new THREE.CapsuleGeometry(0.064, 0.24, 8, 12));
  const forearmGeo = registry.track(new THREE.CapsuleGeometry(0.054, 0.22, 8, 12));
  const cuffGeo = registry.track(new THREE.CylinderGeometry(0.056, 0.052, 0.036, 12));
  const handGeo = registry.track(new THREE.BoxGeometry(0.068, 0.095, 0.046));
  const thumbGeo = registry.track(new THREE.CapsuleGeometry(0.016, 0.036, 6, 8));

  const buildArm = (sideSign: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideSign * 0.265, 0.62, 0.01);

    const upper = new THREE.Mesh(upperArmGeo, darkGraphiteJacketMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.31;
    const fore = new THREE.Mesh(forearmGeo, darkGraphiteJacketMat);
    fore.position.y = -0.14;
    fore.castShadow = true;
    elbow.add(fore);

    const cuff = new THREE.Mesh(cuffGeo, ivoryShirtMat);
    cuff.position.y = -0.27;
    elbow.add(cuff);

    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.33;
    hand.castShadow = true;
    elbow.add(hand);

    const thumb = new THREE.Mesh(thumbGeo, skinMat);
    thumb.position.set(-sideSign * 0.036, -0.315, 0.022);
    thumb.rotation.z = sideSign * 0.45;
    elbow.add(thumb);

    shoulder.add(elbow);
    return { shoulder, elbow };
  };

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);
  torsoGroup.add(leftArm.shoulder, rightArm.shoulder);

  // -------------------------------------------------------------------------
  // Sculpted Expressive Human Head (+Z front face, strictly back-tilted hair!)
  // -------------------------------------------------------------------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.76, 0.01);

  const neck = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.066, 0.076, 0.14, 14)),
    skinMat
  );
  neck.position.y = 0.05;
  headGroup.add(neck);

  const faceOrigin = new THREE.Group();
  faceOrigin.position.set(0, 0.22, 0.01);
  headGroup.add(faceOrigin);

  const cranium = new THREE.Mesh(
    registry.track(new THREE.SphereGeometry(0.176, 24, 18)),
    skinMat
  );
  cranium.scale.set(0.94, 1.07, 0.97);
  cranium.castShadow = true;
  faceOrigin.add(cranium);

  // Sculpted Ears
  const earGeo = registry.track(new THREE.SphereGeometry(0.038, 10, 8));
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.54, 1.08, 0.78);
    ear.position.set(side * 0.162, -0.008, -0.015);
    faceOrigin.add(ear);
  }

  // HAIR CRAFT: Strictly back-tilted (thetaLength = PI * 0.46 <= PI * 0.5, rotation.x = -0.60, z = -0.048)
  // Leaves 100% of forehead, eyebrows, eyes, sapphire glasses, nose, and smile completely open & bright!
  const hairCrownGeo = registry.track(
    new THREE.SphereGeometry(0.186, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.46)
  );
  const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
  hairCrown.scale.set(0.97, 1.02, 1.02);
  hairCrown.position.set(0, 0.032, -0.048);
  hairCrown.rotation.x = -0.6;
  hairCrown.castShadow = true;
  faceOrigin.add(hairCrown);

  // Occipital back hair volume (strictly behind the cranium)
  const hairBack = new THREE.Mesh(
    registry.track(new THREE.SphereGeometry(0.166, 16, 12)),
    hairMat
  );
  hairBack.scale.set(0.96, 0.98, 0.84);
  hairBack.position.set(0, -0.016, -0.07);
  faceOrigin.add(hairBack);

  // Sleek top executive swept hair ridge (high above forehead, tilted back)
  const hairCrest = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.095, 0.032, 10, 16, Math.PI)),
    hairMat
  );
  hairCrest.position.set(0, 0.155, -0.005);
  hairCrest.rotation.x = -0.58;
  faceOrigin.add(hairCrest);

  // 3D Expressive Eyes (white sclera + dark iris + pupil + bright white catchlight!)
  const scleraGeo = registry.track(new THREE.SphereGeometry(0.028, 14, 12));
  const irisGeo = registry.track(new THREE.SphereGeometry(0.017, 12, 10));
  const pupilGeo = registry.track(new THREE.SphereGeometry(0.0095, 10, 8));
  const catchGeo = registry.track(new THREE.SphereGeometry(0.006, 8, 8));
  const browGeo = registry.track(new THREE.CapsuleGeometry(0.0085, 0.042, 6, 8));

  const eyeGroups: THREE.Group[] = [];
  for (const side of [-1, 1] as const) {
    const eyeG = new THREE.Group();
    eyeG.position.set(side * 0.06, 0.024, 0.15);

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(1.05, 0.95, 0.82);
    eyeG.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(0, 0, 0.016);
    eyeG.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(0, 0, 0.023);
    eyeG.add(pupil);

    const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
    catchlight.position.set(0.007, 0.008, 0.027);
    eyeG.add(catchlight);

    faceOrigin.add(eyeG);
    eyeGroups.push(eyeG);

    // Friendly Arched Eyebrow
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(side * 0.06, 0.068, 0.156);
    brow.rotation.z = Math.PI / 2 - side * 0.14;
    faceOrigin.add(brow);

    // Warm natural cheek highlight
    const cheek = new THREE.Mesh(
      registry.track(new THREE.SphereGeometry(0.028, 10, 8)),
      cheekBlushMat
    );
    cheek.scale.set(1.1, 0.72, 0.35);
    cheek.position.set(side * 0.088, -0.026, 0.14);
    faceOrigin.add(cheek);
  }

  // Sculpted Nose
  const noseBridge = new THREE.Mesh(
    registry.track(new THREE.ConeGeometry(0.019, 0.056, 10)),
    skinMat
  );
  noseBridge.position.set(0, -0.008, 0.172);
  noseBridge.rotation.x = 0.26;
  faceOrigin.add(noseBridge);
  const noseTip = new THREE.Mesh(
    registry.track(new THREE.SphereGeometry(0.017, 10, 8)),
    skinMat
  );
  noseTip.position.set(0, -0.02, 0.178);
  faceOrigin.add(noseTip);

  // Expressive Smiling Mouth (upward U-curve + subtle bright smile tooth highlight)
  const smileArc = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.042, 0.009, 8, 16, Math.PI * 0.74)),
    lipSmileMat
  );
  smileArc.position.set(0, -0.048, 0.159);
  smileArc.rotation.z = Math.PI + Math.PI * 0.13;
  faceOrigin.add(smileArc);

  const smileTeeth = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.036, 0.0085, 0.009)),
    scleraMat
  );
  smileTeeth.position.set(0, -0.072, 0.155);
  faceOrigin.add(smileTeeth);

  // Sapphire ESD Glasses (crystal-clear sapphire lenses sitting cleanly in front of eyes!)
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.024, 0.192);
  const rimGeo = registry.track(new THREE.TorusGeometry(0.042, 0.0052, 8, 20));
  const lensGeo = registry.track(new THREE.CircleGeometry(0.039, 16));
  const templeGeo = registry.track(new THREE.BoxGeometry(0.007, 0.008, 0.185));

  for (const side of [-1, 1] as const) {
    const rim = new THREE.Mesh(rimGeo, sapphireFrameMat);
    rim.scale.set(1.12, 0.84, 1.0);
    rim.position.set(side * 0.062, 0, 0);
    glassesGroup.add(rim);

    const lens = new THREE.Mesh(lensGeo, sapphireLensMat);
    lens.scale.set(1.1, 0.82, 1.0);
    lens.position.set(side * 0.062, 0, 0.001);
    glassesGroup.add(lens);

    const temple = new THREE.Mesh(templeGeo, sapphireFrameMat);
    temple.position.set(side * 0.114, 0.003, -0.092);
    temple.rotation.y = side * -0.24;
    glassesGroup.add(temple);
  }
  const bridge = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.032, 0.0075, 0.008)),
    sapphireFrameMat
  );
  bridge.position.set(0, 0.004, 0.001);
  glassesGroup.add(bridge);
  faceOrigin.add(glassesGroup);

  torsoGroup.add(headGroup);
  architectRoot.add(torsoGroup);
  root.add(architectRoot);

  // -------------------------------------------------------------------------
  // 3. Rolling Diagnostic NVLink Telemetry Cart (Procedural CanvasTexture)
  // -------------------------------------------------------------------------
  const cartRoot = new THREE.Group();
  cartRoot.name = "DiagnosticTelemetryCart";
  cartRoot.position.set(0.29, WALKWAY_TOP_Y, WALKWAY_CENTER_Z + 0.08);
  cartRoot.scale.setScalar(1.05);

  const wheelMeshes: THREE.Group[] = [];
  const wheelTireGeo = registry.track(new THREE.CylinderGeometry(0.072, 0.072, 0.046, 16));
  wheelTireGeo.rotateX(Math.PI / 2);
  const wheelHubGeo = registry.track(new THREE.CylinderGeometry(0.036, 0.036, 0.052, 12));
  wheelHubGeo.rotateX(Math.PI / 2);
  const wheelSpokeGeo = registry.track(new THREE.BoxGeometry(0.062, 0.012, 0.056));

  for (const wx of [-0.34, 0.34]) {
    for (const wz of [-0.22, 0.22]) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.072, wz);
      wg.add(new THREE.Mesh(wheelTireGeo, rubberMat));
      wg.add(new THREE.Mesh(wheelHubGeo, copperGoldMat));
      wg.add(new THREE.Mesh(wheelSpokeGeo, titaniumMat));
      cartRoot.add(wg);
      wheelMeshes.push(wg);
    }
  }

  // Cart base deck, mid shelf, and corner uprights
  const cartDeckGeo = registry.track(new THREE.BoxGeometry(0.84, 0.055, 0.56));
  const cartBase = new THREE.Mesh(cartDeckGeo, obsidianMat);
  cartBase.position.y = 0.16;
  cartBase.castShadow = true;
  cartRoot.add(cartBase);

  const cartMidShelf = new THREE.Mesh(cartDeckGeo, obsidianMat);
  cartMidShelf.position.y = 0.68;
  cartMidShelf.castShadow = true;
  cartRoot.add(cartMidShelf);

  const cartTopDesk = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.88, 0.06, 0.6)),
    titaniumMat
  );
  cartTopDesk.position.y = 1.12;
  cartTopDesk.castShadow = true;
  cartRoot.add(cartTopDesk);

  const postGeo = registry.track(new THREE.CylinderGeometry(0.024, 0.024, 0.96, 10));
  for (const px of [-0.38, 0.38]) {
    for (const pz of [-0.24, 0.24]) {
      const post = new THREE.Mesh(postGeo, titaniumMat);
      post.position.set(px, 0.64, pz);
      post.castShadow = true;
      cartRoot.add(post);
    }
  }

  // Ergonomic copper push handle on Architect side (-X)
  const handleBar = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 10)),
    copperGoldMat
  );
  handleBar.rotation.x = Math.PI / 2;
  handleBar.position.set(-0.5, 1.18, 0);
  cartRoot.add(handleBar);

  // Mid-shelf Optical BERT Diagnostic Unit + Status LEDs
  const bertBox = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.66, 0.26, 0.42)),
    darkGraphiteJacketMat
  );
  bertBox.position.set(0, 0.84, 0);
  cartRoot.add(bertBox);
  const ledPipGeo = registry.track(new THREE.BoxGeometry(0.04, 0.024, 0.02));
  for (let i = 0; i < 6; i++) {
    const pip = new THREE.Mesh(
      ledPipGeo,
      i % 3 === 0 ? emeraldGlowMat : i % 3 === 1 ? cyanPipingMat : copperGlowMat
    );
    pip.position.set(-0.2 + i * 0.08, 0.88, 0.215);
    cartRoot.add(pip);
  }

  // Angled Illuminated Telemetry Display Monitor w/ Procedural CanvasTexture
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 512;
  screenCanvas.height = 320;
  const screenCtx = screenCanvas.getContext("2d");
  if (screenCtx) {
    drawTelemetryCartCanvas(screenCtx, 512, 320, "tensor_train");
  }
  const screenTexture = registry.track(new THREE.CanvasTexture(screenCanvas));
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  screenTexture.needsUpdate = true;

  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(0.02, 1.44, -0.02);
  monitorGroup.rotation.x = -0.26;

  const monitorStand = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.14, 0.26, 0.08)),
    titaniumMat
  );
  monitorStand.position.set(0, -0.2, -0.04);
  monitorGroup.add(monitorStand);

  const monitorBezel = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.92, 0.58, 0.045)),
    obsidianMat
  );
  monitorBezel.castShadow = true;
  monitorGroup.add(monitorBezel);

  const monitorTrim = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.94, 0.024, 0.052)),
    copperGoldMat
  );
  monitorTrim.position.y = 0.29;
  monitorGroup.add(monitorTrim);

  const screenMat = registry.track(
    new THREE.MeshBasicMaterial({
      map: screenTexture,
      toneMapped: false,
    })
  );
  const monitorScreen = new THREE.Mesh(
    registry.track(new THREE.PlaneGeometry(0.84, 0.51)),
    screenMat
  );
  monitorScreen.position.z = 0.026;
  monitorGroup.add(monitorScreen);
  cartRoot.add(monitorGroup);
  root.add(cartRoot);

  // -------------------------------------------------------------------------
  // 4. Overhead Copper-Cyan Optical Bus Bars & 16 Luminous Gradient Shuttles
  // -------------------------------------------------------------------------
  const busGroup = new THREE.Group();
  const busBarY = 5.96;

  const copperRailMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.85,
    })
  );
  const cyanRailMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.0,
      roughness: 0.2,
      metalness: 0.7,
    })
  );

  const busRailGeo = registry.track(new THREE.CylinderGeometry(0.045, 0.045, 12.2, 12));
  busRailGeo.rotateZ(Math.PI / 2);
  const copperBusRail = new THREE.Mesh(busRailGeo, copperRailMat);
  copperBusRail.position.set(0, busBarY, 0.78);
  busGroup.add(copperBusRail);

  const cyanBusRail = new THREE.Mesh(busRailGeo, cyanRailMat);
  cyanBusRail.position.set(0, busBarY + 0.16, 1.02);
  busGroup.add(cyanBusRail);

  // Structural riser drops into all 4 NVL72 Rack Crowns
  const riserGeo = registry.track(new THREE.CylinderGeometry(0.036, 0.036, 0.62, 10));
  for (let r = 0; r < SUPERPOD_RACK_XS.length; r++) {
    const rx = SUPERPOD_RACK_XS[r];
    const riserL = new THREE.Mesh(riserGeo, titaniumMat);
    riserL.position.set(rx - 0.55, 5.75, 0.78);
    busGroup.add(riserL);
    const riserR = new THREE.Mesh(riserGeo, titaniumMat);
    riserR.position.set(rx + 0.55, 5.75, 0.96);
    busGroup.add(riserR);
  }

  // Elevated Emerald Hot-Spare Bypass Rail (Rack 2 -> Hot-Spare Rack 3)
  const spareBypassCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(SUPERPOD_RACK_XS[2], busBarY + 0.12, 1.02),
    new THREE.Vector3((SUPERPOD_RACK_XS[2] + SUPERPOD_RACK_XS[3]) * 0.5, 6.62, 1.44),
    new THREE.Vector3(SUPERPOD_RACK_XS[3], busBarY + 0.12, 1.02)
  );
  const spareBypassMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const spareBypassRail = new THREE.Mesh(
    registry.track(new THREE.TubeGeometry(spareBypassCurve, 32, 0.072, 10, false)),
    spareBypassMat
  );
  busGroup.add(spareBypassRail);

  // 16 Instanced Luminous Optical Gradient Shuttles gliding on overhead bus bars
  const shuttleGeo = registry.track(new THREE.CapsuleGeometry(0.095, 0.42, 8, 12));
  shuttleGeo.rotateZ(Math.PI / 2);
  const shuttleMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  );
  const shuttleInstanced = new THREE.InstancedMesh(shuttleGeo, shuttleMat, SHUTTLE_COUNT);
  busGroup.add(shuttleInstanced);
  root.add(busGroup);

  // -------------------------------------------------------------------------
  // 5. Autonomous Thermal-Imaging & Hot-Spare Failover Drone
  // -------------------------------------------------------------------------
  const droneRoot = new THREE.Group();
  droneRoot.name = "ThermalFailoverDrone";
  droneRoot.rotation.order = "YXZ";

  const droneHull = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.52, 0.14, 0.4)),
    obsidianMat
  );
  droneHull.castShadow = true;
  droneRoot.add(droneHull);

  const droneSpine = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.24, 0.055, 0.44)),
    copperGoldMat
  );
  droneSpine.position.y = 0.085;
  droneRoot.add(droneSpine);

  const droneStatusBarMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  const droneStatusBar = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.38, 0.036, 0.04)),
    droneStatusBarMat
  );
  droneStatusBar.position.set(0, 0.02, 0.21);
  droneRoot.add(droneStatusBar);

  // 4 Shrouded Ducted Rotors
  const rotorArmGeo = registry.track(new THREE.BoxGeometry(0.34, 0.034, 0.048));
  const shroudGeo = registry.track(new THREE.TorusGeometry(0.14, 0.022, 8, 18));
  shroudGeo.rotateX(Math.PI / 2);
  const rotorDiscGeo = registry.track(new THREE.CylinderGeometry(0.115, 0.115, 0.012, 14));
  const rotorBladeGeo = registry.track(new THREE.BoxGeometry(0.21, 0.009, 0.026));
  const rotorGlowMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const droneRotors: THREE.Group[] = [];
  const armAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  for (let i = 0; i < 4; i++) {
    const a = armAngles[i];
    const arm = new THREE.Mesh(rotorArmGeo, titaniumMat);
    arm.position.set(Math.cos(a) * 0.26, 0.02, Math.sin(a) * 0.26);
    arm.rotation.y = -a;
    droneRoot.add(arm);

    const rx = Math.cos(a) * 0.42;
    const rz = Math.sin(a) * 0.42;
    const shroud = new THREE.Mesh(shroudGeo, titaniumMat);
    shroud.position.set(rx, 0.04, rz);
    droneRoot.add(shroud);

    const disc = new THREE.Mesh(rotorDiscGeo, rotorGlowMat);
    disc.position.set(rx, 0.042, rz);
    droneRoot.add(disc);

    const bladePivot = new THREE.Group();
    bladePivot.position.set(rx, 0.048, rz);
    bladePivot.add(new THREE.Mesh(rotorBladeGeo, copperGoldMat));
    droneRoot.add(bladePivot);
    droneRotors.push(bladePivot);
  }

  // Underslung Thermal-IR Camera Gimbal Pod
  const gimbalPod = new THREE.Mesh(
    registry.track(new THREE.SphereGeometry(0.105, 14, 12)),
    obsidianMat
  );
  gimbalPod.position.set(0, -0.12, 0.08);
  droneRoot.add(gimbalPod);
  const gimbalLens = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.056, 0.056, 0.04, 14)),
    cyanPipingMat
  );
  gimbalLens.rotation.x = Math.PI / 2;
  gimbalLens.position.set(0, -0.12, 0.17);
  droneRoot.add(gimbalLens);

  // Volumetric Cyan Diagnostic Thermal-Imaging Scan Cone (projects along drone +Z!)
  const scanBeamMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const scanConeGeo = registry.track(new THREE.ConeGeometry(0.88, 2.25, 24, 1, true));
  // Align cone apex at origin (0, 0, 0) opening outward toward +Z
  scanConeGeo.translate(0, -1.125, 0);
  scanConeGeo.rotateX(-Math.PI / 2);
  const scanCone = new THREE.Mesh(scanConeGeo, scanBeamMat);
  scanCone.position.set(0, -0.12, 0.17);
  droneRoot.add(scanCone);

  // Sweeping laser line inside scan cone
  const scanBarMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const scanLaserBar = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(1.55, 0.055, 0.045)),
    scanBarMat
  );
  scanLaserBar.position.set(0, -0.12, 1.95);
  droneRoot.add(scanLaserBar);
  root.add(droneRoot);

  // -------------------------------------------------------------------------
  // 6. Degraded Rack 2 Thermal Alarm + Emerald Hot-Spare Reroute & Rack 3 Glow
  // -------------------------------------------------------------------------
  const rack2AlarmGroup = new THREE.Group();
  rack2AlarmGroup.position.set(SUPERPOD_RACK_XS[2], 0, 0);

  const alarmBeaconMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
    })
  );
  const alarmCrownBar = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(RACK_WIDTH + 0.14, 0.16, 0.14)),
    alarmBeaconMat
  );
  alarmCrownBar.position.set(0, RACK_HEIGHT + 0.36, 0.88);
  rack2AlarmGroup.add(alarmCrownBar);

  // Vertical amber/crimson thermal alarm strips flanking Rack 2 front face
  const alarmPillarMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const alarmPillarGeo = registry.track(new THREE.BoxGeometry(0.085, RACK_HEIGHT - 0.25, 0.085));
  for (const ax of [-RACK_WIDTH * 0.51, RACK_WIDTH * 0.51]) {
    const ap = new THREE.Mesh(alarmPillarGeo, alarmPillarMat);
    ap.position.set(ax, RACK_HEIGHT * 0.5 + 0.15, 0.94);
    rack2AlarmGroup.add(ap);
  }
  root.add(rack2AlarmGroup);

  // Glowing Emerald Hot-Spare Rack 3 Activation Pillars & Crown
  const rack3SpareGroup = new THREE.Group();
  rack3SpareGroup.position.set(SUPERPOD_RACK_XS[3], 0, 0);

  const sparePillarMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  for (const sx of [-RACK_WIDTH * 0.51, RACK_WIDTH * 0.51]) {
    const sp = new THREE.Mesh(alarmPillarGeo, sparePillarMat);
    sp.position.set(sx, RACK_HEIGHT * 0.5 + 0.15, 0.94);
    rack3SpareGroup.add(sp);
  }
  const spareCrownBar = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(RACK_WIDTH + 0.16, 0.16, 0.16)),
    sparePillarMat
  );
  spareCrownBar.position.set(0, RACK_HEIGHT + 0.36, 0.88);
  rack3SpareGroup.add(spareCrownBar);
  const spareBaseBar = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(RACK_WIDTH + 0.22, 0.14, 0.16)),
    sparePillarMat
  );
  spareBaseBar.position.set(0, 0.22, 0.94);
  rack3SpareGroup.add(spareBaseBar);
  root.add(rack3SpareGroup);

  // Live Mid-Rack Emerald Gradient Reroute Stream (Rack 2 -> Hot-Spare Rack 3)
  const midRerouteCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(SUPERPOD_RACK_XS[2] + 0.3, 3.25, 1.12),
    new THREE.Vector3((SUPERPOD_RACK_XS[2] + SUPERPOD_RACK_XS[3]) * 0.5, 4.35, 1.95),
    new THREE.Vector3(SUPERPOD_RACK_XS[3] - 0.25, 3.25, 1.12)
  );
  const midRerouteMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const midRerouteMesh = new THREE.Mesh(
    registry.track(new THREE.TubeGeometry(midRerouteCurve, 32, 0.095, 10, false)),
    midRerouteMat
  );
  root.add(midRerouteMesh);

  const reroutePulseGeo = registry.track(new THREE.OctahedronGeometry(0.165, 1));
  const reroutePulseMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const reroutePulses = new THREE.InstancedMesh(
    reroutePulseGeo,
    reroutePulseMat,
    REROUTE_PULSE_COUNT
  );
  root.add(reroutePulses);

  // -------------------------------------------------------------------------
  // 7. Emerald 99.4% Goodput Lock Halo (Phase 4 SuperPOD Crown)
  // -------------------------------------------------------------------------
  const haloGroup = new THREE.Group();
  haloGroup.name = "GoodputLockHalo";
  haloGroup.position.set(0, 6.76, 0.25);
  haloGroup.visible = false;

  const haloOuterMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const haloInnerMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const haloOuterRing = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(4.85, 0.085, 12, 64)),
    haloOuterMat
  );
  haloOuterRing.rotation.x = Math.PI * 0.45;
  haloGroup.add(haloOuterRing);

  const haloInnerRing = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(4.25, 0.055, 10, 56)),
    haloInnerMat
  );
  haloInnerRing.rotation.x = Math.PI * 0.45;
  haloGroup.add(haloInnerRing);

  // 8 Rotating Lock-Chevron Nodes around the Halo Ring
  const lockNodesPivot = new THREE.Group();
  lockNodesPivot.rotation.x = Math.PI * 0.45;
  const lockNodeGeo = registry.track(new THREE.OctahedronGeometry(0.18, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const node = new THREE.Mesh(lockNodeGeo, i % 2 === 0 ? haloOuterMat : haloInnerMat);
    node.position.set(Math.cos(a) * 4.55, Math.sin(a) * 4.55, 0);
    lockNodesPivot.add(node);
  }
  haloGroup.add(lockNodesPivot);

  // 4 Vertical Soft Emerald Convergence Light Columns onto the 4 NVL72 Racks
  const convergenceColMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const convColGeo = registry.track(new THREE.CylinderGeometry(0.22, 0.42, 1.85, 16, 1, true));
  for (const rx of SUPERPOD_RACK_XS) {
    const colMesh = new THREE.Mesh(convColGeo, convergenceColMat);
    colMesh.position.set(rx, -0.82, -0.12);
    haloGroup.add(colMesh);
  }

  // Front-facing Holographic Procedural Banner: "99.4% GOODPUT LOCK"
  const bannerTex = createGoodputBannerTexture(registry);
  const bannerMat = registry.track(
    new THREE.MeshBasicMaterial({
      map: bannerTex,
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
      depthWrite: false,
    })
  );
  const bannerPlane = new THREE.Mesh(
    registry.track(new THREE.PlaneGeometry(4.4, 1.1)),
    bannerMat
  );
  bannerPlane.position.set(0, -0.18, 1.35);
  bannerPlane.rotation.y = 0.24;
  haloGroup.add(bannerPlane);

  root.add(haloGroup);

  // Track last rendered canvas phase to redraw telemetry ONLY when phase changes
  let lastCanvasPhase: SuperPodActivityPhase = "tensor_train";

  return {
    root,
    update(kin: Readonly<SuperPodActorKinematics>, isServiceBay: boolean) {
      // Redraw Telemetry Cart CanvasTexture ONLY when phase switches (0 per-frame allocations)
      if (kin.phase !== lastCanvasPhase) {
        lastCanvasPhase = kin.phase;
        if (screenCtx) {
          drawTelemetryCartCanvas(screenCtx, 512, 320, kin.phase);
          screenTexture.needsUpdate = true;
        }
      }

      // 1. Update Sculpted 3D SuperPOD Architect transforms & expressive animations
      const strideAmp = Math.min(0.42, kin.architectWalkSpeed * 0.46);
      const strideSin = Math.sin(kin.architectWalkCycle);
      const bobY = Math.abs(strideSin) * strideAmp * 0.08 + kin.architectBreath * 0.014;

      architectRoot.position.set(kin.architectX, WALKWAY_TOP_Y + bobY, kin.architectZ);
      architectRoot.rotation.y = kin.architectFacingY;

      // Leg gait articulation
      leftLeg.hip.rotation.x = strideSin * strideAmp;
      leftLeg.knee.rotation.x = Math.max(0, -strideSin) * strideAmp * 0.65;
      rightLeg.hip.rotation.x = -strideSin * strideAmp;
      rightLeg.knee.rotation.x = Math.max(0, strideSin) * strideAmp * 0.65;

      // Subtle breathing chest lift
      torsoGroup.scale.set(
        1 + kin.architectBreath * 0.012,
        1 + kin.architectBreath * 0.01,
        1 + kin.architectBreath * 0.015
      );

      // Head glance & natural eye blink
      headGroup.rotation.y = kin.architectHeadYaw;
      headGroup.rotation.x = kin.architectHeadPitch;
      const eyeScaleY = Math.max(0.1, 1.0 - kin.architectBlink * 0.9);
      eyeGroups[0].scale.y = eyeScaleY;
      eyeGroups[1].scale.y = eyeScaleY;

      // Articulated arm gestures (Left operates cart, Right gestures toward racks/overhead)
      rightArm.shoulder.rotation.x = kin.architectRightArmPitch;
      rightArm.shoulder.rotation.z = kin.architectRightArmRoll;
      rightArm.elbow.rotation.x = kin.architectRightElbowPitch;

      leftArm.shoulder.rotation.x = kin.architectLeftArmPitch;
      leftArm.shoulder.rotation.z = kin.architectLeftArmRoll;
      leftArm.elbow.rotation.x = kin.architectLeftElbowPitch;

      // 2. Update Rolling Diagnostic NVLink Telemetry Cart & spinning wheels
      cartRoot.position.set(kin.cartX, WALKWAY_TOP_Y, kin.cartZ);
      cartRoot.rotation.y = kin.cartYaw;
      for (let w = 0; w < wheelMeshes.length; w++) {
        wheelMeshes[w].rotation.z = -kin.cartWheelSpin;
      }

      // Walkway front LED guide responds subtly to phase accent
      if (kin.phase === "hot_spare_swap") {
        walkwayGuideMatFront.color.setHex(0x34d399);
        walkwayGuideMatRear.color.setHex(0xf43f5e);
      } else if (kin.phase === "goodput_lock") {
        walkwayGuideMatFront.color.setHex(0x10b981);
        walkwayGuideMatRear.color.setHex(0xfbbf24);
      } else if (kin.phase === "ring_allreduce") {
        walkwayGuideMatFront.color.setHex(0x22d3ee);
        walkwayGuideMatRear.color.setHex(0x38bdf8);
      } else {
        walkwayGuideMatFront.color.setHex(0x38bdf8);
        walkwayGuideMatRear.color.setHex(0xf59e0b);
      }

      // 3. Update Overhead Copper-Cyan Bus Bars & 16 Luminous Gradient Shuttles
      const isFailover = kin.hotSpareRerouteIntensity > 0.25 && kin.phase === "hot_spare_swap";
      const isGoodput = kin.phase === "goodput_lock";
      const isAllReduce = kin.phase === "ring_allreduce";

      copperRailMat.emissiveIntensity = isAllReduce ? 1.55 : isGoodput ? 1.15 : 0.92;
      cyanRailMat.emissiveIntensity = isAllReduce ? 1.75 : isFailover ? 1.35 : 1.05;
      cyanRailMat.emissive.setHex(isGoodput ? 0x10b981 : 0x06b6d4);

      spareBypassRail.visible = kin.hotSpareRerouteIntensity > 0.05;
      spareBypassMat.opacity = kin.hotSpareRerouteIntensity * (isServiceBay ? 0.65 : 0.92);

      for (let i = 0; i < SHUTTLE_COUNT; i++) {
        const uRaw = (kin.shuttlePhase + i / SHUTTLE_COUNT) % 1;
        const lane = i % 2;

        // During Phase 3 Hot-Spare Swap, last 6 shuttles jump onto the elevated emerald Hot-Spare bypass rail!
        if (isFailover && i >= SHUTTLE_COUNT - 6) {
          const uBypass = (kin.shuttlePhase * 1.45 + (i - (SHUTTLE_COUNT - 6)) / 6) % 1;
          spareBypassCurve.getPoint(uBypass, scratchPos);
          scratchScale.set(1.25, 1.25, 1.25);
          scratchEuler.set(0, 0, Math.cos(uBypass * Math.PI) * 0.42);
          scratchQuat.setFromEuler(scratchEuler);
          scratchCol.setHex(0x34d399);
        } else {
          const dir = lane === 0 ? 1 : -1;
          const u = dir > 0 ? uRaw : 1 - uRaw;
          const sx = -5.65 + u * 11.3;
          const sy = lane === 0 ? busBarY : busBarY + 0.16;
          const sz = lane === 0 ? 0.78 : 1.02;
          scratchPos.set(sx, sy, sz);
          const stretch = isAllReduce ? 1.45 : 1.05;
          scratchScale.set(stretch, 1.0, 1.0);
          scratchQuat.identity();

          if (isGoodput) {
            scratchCol.setHex(lane === 0 ? 0x34d399 : 0xfcd34d);
          } else if (isAllReduce) {
            scratchCol.setHex(lane === 0 ? 0x22d3ee : 0xfbbf24);
          } else if (isFailover && sx > 0.6 && sx < 2.7) {
            scratchCol.setHex(0xfb7185);
          } else {
            scratchCol.setHex(lane === 0 ? 0xf59e0b : 0x38bdf8);
          }
        }

        scratchMat.compose(scratchPos, scratchQuat, scratchScale);
        shuttleInstanced.setMatrixAt(i, scratchMat);
        shuttleInstanced.setColorAt(i, scratchCol);
      }
      shuttleInstanced.instanceMatrix.needsUpdate = true;
      if (shuttleInstanced.instanceColor) shuttleInstanced.instanceColor.needsUpdate = true;

      // 4. Update Autonomous Thermal-Imaging & Failover Drone
      droneRoot.position.set(kin.droneX, kin.droneY, kin.droneZ);
      droneRoot.rotation.set(kin.dronePitch, kin.droneYaw, kin.droneRoll);

      for (let i = 0; i < droneRotors.length; i++) {
        droneRotors[i].rotation.y = (i % 2 === 0 ? 1 : -1) * kin.droneRotorAngle;
      }

      if (kin.phase === "goodput_lock") {
        droneStatusBarMat.color.setHex(0x34d399);
        rotorGlowMat.color.setHex(0x34d399);
      } else if (kin.phase === "hot_spare_swap") {
        droneStatusBarMat.color.setHex(0x22d3ee);
        rotorGlowMat.color.setHex(0x22d3ee);
      } else {
        droneStatusBarMat.color.setHex(0x38bdf8);
        rotorGlowMat.color.setHex(0x38bdf8);
      }

      const scanAlpha = kin.droneScanIntensity;
      scanCone.visible = scanAlpha > 0.04;
      scanLaserBar.visible = scanAlpha > 0.08;
      scanBeamMat.opacity = scanAlpha * (isServiceBay ? 0.28 : 0.34);
      scanBarMat.opacity = scanAlpha * 0.9;
      scanLaserBar.position.y = -0.12 + kin.droneScanSweep * 0.65;

      // 5. Update Rack 2 Thermal Alarm + Live Emerald Reroute + Glowing Hot-Spare Rack 3
      const alarmAlpha = kin.rackAlarmIntensity * kin.rackAlarmPulse;
      rack2AlarmGroup.visible = kin.rackAlarmIntensity > 0.03;
      alarmBeaconMat.opacity = Math.min(1, alarmAlpha);
      alarmPillarMat.opacity = Math.min(0.95, alarmAlpha * 0.85);
      alarmBeaconMat.color.setHex(kin.rackAlarmPulse > 0.72 ? 0xf43f5e : 0xf59e0b);

      const spareAlpha = kin.hotSpareRerouteIntensity;
      rack3SpareGroup.visible = spareAlpha > 0.03;
      sparePillarMat.opacity = spareAlpha * (0.68 + 0.24 * Math.sin(kin.totalTimeSec * 4.5));

      const rerouteVisible = isFailover && spareAlpha > 0.05;
      midRerouteMesh.visible = rerouteVisible;
      reroutePulses.visible = rerouteVisible;
      midRerouteMat.opacity = rerouteVisible ? spareAlpha * 0.86 : 0;
      reroutePulseMat.opacity = rerouteVisible ? spareAlpha * 0.96 : 0;

      if (rerouteVisible) {
        for (let i = 0; i < REROUTE_PULSE_COUNT; i++) {
          const u = (kin.totalTimeSec * 1.15 + i / REROUTE_PULSE_COUNT) % 1;
          midRerouteCurve.getPoint(u, scratchPos);
          scratchScale.set(1.1, 1.1, 1.1);
          scratchQuat.identity();
          scratchMat.compose(scratchPos, scratchQuat, scratchScale);
          reroutePulses.setMatrixAt(i, scratchMat);
        }
        reroutePulses.instanceMatrix.needsUpdate = true;
      }

      // 6. Update Emerald 99.4% Goodput Lock Halo (Phase 4 Crown)
      const haloScale = kin.goodputHaloScale;
      haloGroup.visible = haloScale > 0.04;
      if (haloGroup.visible) {
        const s = 0.55 + 0.45 * haloScale;
        haloGroup.scale.set(s, s, s);
        haloOuterRing.rotation.z = kin.goodputHaloRotation;
        haloInnerRing.rotation.z = -kin.goodputHaloRotation * 1.35;
        lockNodesPivot.rotation.z = kin.goodputHaloRotation * 0.85;

        haloOuterMat.opacity = haloScale * (isServiceBay ? 0.78 : 0.92);
        haloInnerMat.opacity = haloScale * (isServiceBay ? 0.65 : 0.82);
        convergenceColMat.opacity = haloScale * (isServiceBay ? 0.16 : 0.24);
        bannerMat.opacity = Math.max(0, (haloScale - 0.35) / 0.65);
      }
    },
    dispose() {
      // Geometries, materials, and procedural CanvasTextures are all registered in DisposableRegistry
      root.clear();
    },
  };
}
