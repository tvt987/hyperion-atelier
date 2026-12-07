import * as THREE from "three";
import type { DisposableRegistry } from "./proceduralPbrFoundry";
import {
  ROBOT_RAIL_Z,
  SUPERPOD_PHASE_CONFIGS,
  SUPERPOD_RACK_XS,
  type SuperPodActivityPhase,
  type SuperPodActorKinematics,
} from "../engine/superpodActivityDirector";

export interface LivingSuperPodWorld {
  readonly root: THREE.Group;
  update: (kinematics: Readonly<SuperPodActorKinematics>, isServiceBay: boolean) => void;
  dispose: () => void;
}

const RAIL_TOP_Y = 0.14;
const SHUTTLE_COUNT = 16;
const REROUTE_PULSE_COUNT = 6;
const RACK_HEIGHT = 5.35;
const RACK_WIDTH = 2.38;
const CDU_XS: readonly [number, number] = [-8.05, 8.05];
const CDU_SIGHT_RINGS_PER_PIPE = 4;
const TOTAL_CDU_SIGHT_RINGS = CDU_XS.length * 2 * CDU_SIGHT_RINGS_PER_PIPE;
const RACK_MANIFOLD_PULSES_PER_PIPE = 4;
const TOTAL_RACK_MANIFOLD_PULSES = SUPERPOD_RACK_XS.length * 2 * RACK_MANIFOLD_PULSES_PER_PIPE;

function drawTelemetryConsoleCanvas(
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
  ctx.font = "700 19px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText(cfg.telemetryTitle, 14, 31);

  ctx.fillStyle = cfg.telemetryAccentHex;
  ctx.fillRect(w - 126, 11, 112, 25);
  ctx.fillStyle = "#060911";
  ctx.font = "800 13px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText(cfg.telemetryBadge, w - 114, 28);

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
  ctx.fillText("NVL72 THERMAL / CDU FLOW", 18, 72);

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

  // Right: Robotics Actuator & NVLink 5 Optical Bus Waveform
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 12px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText("GANTRY + IR THERMOGRAPHY", 244, 72);

  ctx.strokeStyle = cfg.telemetryAccentHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= 246; x += 6) {
    const freq = phase === "ring_allreduce" ? 0.11 : phase === "hot_spare_swap" ? 0.085 : 0.055;
    const amp = phase === "ring_allreduce" ? 30 : phase === "goodput_lock" ? 18 : 22;
    const y = 132 + Math.sin(x * freq) * amp * Math.cos(x * 0.018);
    if (x === 0) ctx.moveTo(244 + x, y);
    else ctx.lineTo(244 + x, y);
  }
  ctx.stroke();

  // Secondary emerald coolant flow curve
  ctx.strokeStyle = "#10b981";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= 246; x += 8) {
    const y = 136 + Math.cos(x * 0.05 + 0.8) * 14;
    if (x === 0) ctx.moveTo(244 + x, y);
    else ctx.lineTo(244 + x, y);
  }
  ctx.stroke();

  // Metric card at bottom
  ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
  ctx.fillRect(16, 220, w - 32, 84);
  ctx.strokeStyle = cfg.telemetryAccentHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 220, w - 32, 84);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 18px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText(cfg.telemetryMetricA, 28, 254);

  ctx.fillStyle = "#67e8f9";
  ctx.font = "600 15px 'JetBrains Mono', Consolas, monospace";
  ctx.fillText(cfg.telemetryMetricB, 28, 286);
}

function createCduPressureDialTexture(registry: DisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, 128, 128);

    // Outer subtle ring
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.stroke();

    // Colored flow pressure arc: cyan -> emerald -> amber -> crimson
    const drawArc = (startDeg: number, endDeg: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(64, 64, 45, (startDeg * Math.PI) / 180, (endDeg * Math.PI) / 180);
      ctx.stroke();
    };
    drawArc(140, 215, "#06b6d4");
    drawArc(215, 295, "#10b981");
    drawArc(295, 350, "#f59e0b");
    drawArc(350, 400, "#f43f5e");

    // Precision tick marks
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2;
    for (let i = 0; i <= 10; i++) {
      const ang = ((140 + i * 26) * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(ang) * 35, 64 + Math.sin(ang) * 35);
      ctx.lineTo(64 + Math.cos(ang) * 48, 64 + Math.sin(ang) * 48);
      ctx.stroke();
    }

    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 13px 'JetBrains Mono', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText("CDU LPM", 64, 96);
    ctx.fillStyle = "#67e8f9";
    ctx.font = "700 11px 'JetBrains Mono', Consolas, monospace";
    ctx.fillText("24.5C", 64, 111);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return registry.track(tex);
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
  root.name = "LivingSuperPodRoboticsWorld";

  // Pre-allocated scratch transforms (strictly ZERO per-frame allocations)
  const scratchMat = new THREE.Matrix4();
  const scratchPos = new THREE.Vector3();
  const scratchScale = new THREE.Vector3(1, 1, 1);
  const scratchQuat = new THREE.Quaternion();
  const scratchEuler = new THREE.Euler();
  const scratchCol = new THREE.Color();

  // -------------------------------------------------------------------------
  // Shared Industrial Cryo-Copper & Obsidian PBR Materials (ZERO PointLights!)
  // -------------------------------------------------------------------------
  const titaniumMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xc2d0e2,
      roughness: 0.24,
      metalness: 0.88,
    })
  );
  const chromePistonMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xe6eef8,
      roughness: 0.14,
      metalness: 0.94,
    })
  );
  const obsidianMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x1a2438,
      roughness: 0.34,
      metalness: 0.78,
    })
  );
  const slateArmorMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x2a3750,
      emissive: 0x0f172a,
      emissiveIntensity: 0.18,
      roughness: 0.36,
      metalness: 0.68,
    })
  );
  const copperGoldMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x92400e,
      emissiveIntensity: 0.38,
      roughness: 0.22,
      metalness: 0.92,
    })
  );
  const darkBronzeMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xb45309,
      emissive: 0x5c2704,
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.88,
    })
  );
  const rubberMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x101725,
      roughness: 0.78,
      metalness: 0.14,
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
  const hotCrimsonGlowMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, toneMapped: false })
  );
  const emeraldCoreMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.45,
      roughness: 0.2,
      metalness: 0.55,
    })
  );
  const hotThermalCoreMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.55,
      roughness: 0.24,
      metalness: 0.5,
    })
  );

  // -------------------------------------------------------------------------
  // 1. Precision Cryo-Copper & Obsidian Floor-Rail Gantry Service Track
  //    (z = ROBOT_RAIL_Z = 3.88, cleanly clear of swinging NVL72 rack doors!)
  // -------------------------------------------------------------------------
  const railTrackGroup = new THREE.Group();
  railTrackGroup.name = "RoboticsFloorRailTrack";
  railTrackGroup.position.set(0, 0, ROBOT_RAIL_Z);

  const trackBed = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(14.0, 0.08, 1.38)),
    obsidianMat
  );
  trackBed.position.y = 0.04;
  trackBed.receiveShadow = true;
  railTrackGroup.add(trackBed);

  // Beveled brushed-titanium outer safety curbs
  const curbGeo = registry.track(new THREE.BoxGeometry(14.08, 0.045, 0.09));
  for (const cz of [-0.66, 0.66]) {
    const curb = new THREE.Mesh(curbGeo, titaniumMat);
    curb.position.set(0, 0.09, cz);
    railTrackGroup.add(curb);
  }

  // 24 Instanced Structural Cross-Ties anchoring the twin linear gantry rails
  const tieCount = 24;
  const tieGeo = registry.track(new THREE.BoxGeometry(0.11, 0.028, 1.06));
  const railTies = new THREE.InstancedMesh(tieGeo, slateArmorMat, tieCount);
  for (let i = 0; i < tieCount; i++) {
    const tx = -6.44 + (i / (tieCount - 1)) * 12.88;
    scratchMat.makeTranslation(tx, 0.092, 0);
    railTies.setMatrixAt(i, scratchMat);
  }
  railTies.instanceMatrix.needsUpdate = true;
  railTrackGroup.add(railTies);

  // Twin Machined Steel Linear Guide Rails (z = +/- 0.40, top exactly at RAIL_TOP_Y = 0.14)
  const guideRailBaseGeo = registry.track(new THREE.BoxGeometry(13.6, 0.042, 0.068));
  const guideRailCapGeo = registry.track(new THREE.BoxGeometry(13.6, 0.016, 0.046));
  for (const rz of [-0.4, 0.4]) {
    const baseRail = new THREE.Mesh(guideRailBaseGeo, titaniumMat);
    baseRail.position.set(0, 0.112, rz);
    railTrackGroup.add(baseRail);
    const wearStrip = new THREE.Mesh(guideRailCapGeo, chromePistonMat);
    wearStrip.position.set(0, 0.135, rz);
    railTrackGroup.add(wearStrip);
  }

  // Central Cryo-Copper Inductive Power & Fiber Bus Channel
  const powerChannel = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(13.4, 0.032, 0.18)),
    copperGoldMat
  );
  powerChannel.position.set(0, 0.096, 0);
  railTrackGroup.add(powerChannel);

  // Phase-reactive luminous optical alignment strips along rail flanks
  const railGuideMatFront = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  const railGuideMatRear = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, toneMapped: false })
  );
  const guideStripGeo = registry.track(new THREE.BoxGeometry(13.3, 0.018, 0.038));
  const frontStrip = new THREE.Mesh(guideStripGeo, railGuideMatFront);
  frontStrip.position.set(0, 0.105, 0.56);
  railTrackGroup.add(frontStrip);
  const rearStrip = new THREE.Mesh(guideStripGeo, railGuideMatRear);
  rearStrip.position.set(0, 0.105, -0.56);
  railTrackGroup.add(rearStrip);

  // 4 Hydraulic Laser-Gate Rail End-Stop Buffers at outer track ends
  const endStopBodyGeo = registry.track(new THREE.BoxGeometry(0.18, 0.34, 0.24));
  const endStopCapGeo = registry.track(new THREE.BoxGeometry(0.08, 0.08, 0.2));
  for (const bx of [-6.72, 6.72]) {
    for (const bz of [-0.4, 0.4]) {
      const stopBody = new THREE.Mesh(endStopBodyGeo, titaniumMat);
      stopBody.position.set(bx, 0.24, bz);
      stopBody.castShadow = true;
      railTrackGroup.add(stopBody);
      const stopCap = new THREE.Mesh(endStopCapGeo, bz > 0 ? cyanPipingMat : copperGlowMat);
      stopCap.position.set(bx, 0.43, bz);
      railTrackGroup.add(stopCap);
    }
  }
  root.add(railTrackGroup);

  // -------------------------------------------------------------------------
  // 2. Primary Non-Human Actor: Rail-Mounted Autonomous Hot-Spare GPU
  //    Blade-Swapper Robot (Cryo-Copper & Obsidian Hydraulic Gantry Cart)
  // -------------------------------------------------------------------------
  const robotRoot = new THREE.Group();
  robotRoot.name = "AutonomousBladeSwapperRobot";
  robotRoot.position.set(-0.78, RAIL_TOP_Y, ROBOT_RAIL_Z);

  // 2A. Heavy Low-Slung Rail Bogie Base (rides directly on twin linear steel rails)
  const robotWheels: THREE.Group[] = [];
  const bogieWheelGeo = registry.track(new THREE.CylinderGeometry(0.095, 0.095, 0.056, 18));
  bogieWheelGeo.rotateX(Math.PI / 2);
  const bogieFlangeGeo = registry.track(new THREE.CylinderGeometry(0.112, 0.112, 0.016, 18));
  bogieFlangeGeo.rotateX(Math.PI / 2);
  const bogieHubGeo = registry.track(new THREE.CylinderGeometry(0.048, 0.048, 0.072, 12));
  bogieHubGeo.rotateX(Math.PI / 2);
  const bogieSpokeGeo = registry.track(new THREE.BoxGeometry(0.14, 0.018, 0.076));

  for (const wx of [-0.46, 0.46]) {
    for (const wz of [-0.4, 0.4]) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.095, wz);
      wg.add(new THREE.Mesh(bogieWheelGeo, rubberMat));
      const flange = new THREE.Mesh(bogieFlangeGeo, titaniumMat);
      flange.position.z = wz > 0 ? -0.028 : 0.028;
      wg.add(flange);
      wg.add(new THREE.Mesh(bogieHubGeo, copperGoldMat));
      wg.add(new THREE.Mesh(bogieSpokeGeo, chromePistonMat));
      robotRoot.add(wg);
      robotWheels.push(wg);
    }
  }

  // Pneumatic Rail-Lock Anchor Clamps (illuminate emerald/amber when docked at RACK-02!)
  const railClampLedMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  const railClampGeo = registry.track(new THREE.BoxGeometry(0.16, 0.11, 0.12));
  const railClampLedGeo = registry.track(new THREE.BoxGeometry(0.12, 0.028, 0.132));
  for (const cx of [-0.62, 0.62]) {
    for (const cz of [-0.4, 0.4]) {
      const clamp = new THREE.Mesh(railClampGeo, darkBronzeMat);
      clamp.position.set(cx, 0.095, cz);
      robotRoot.add(clamp);
      const clampLed = new THREE.Mesh(railClampLedGeo, railClampLedMat);
      clampLed.position.set(cx, 0.125, cz);
      robotRoot.add(clampLed);
    }
  }

  // Sculpted Armored Obsidian Chassis Deck + Cryo-Copper Bumper Shields
  const chassisDeck = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(1.32, 0.22, 0.94)),
    obsidianMat
  );
  chassisDeck.position.y = 0.24;
  chassisDeck.castShadow = true;
  chassisDeck.receiveShadow = true;
  robotRoot.add(chassisDeck);

  const chassisTopPlate = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(1.24, 0.045, 0.88)),
    titaniumMat
  );
  chassisTopPlate.position.y = 0.365;
  robotRoot.add(chassisTopPlate);

  // Front & rear beveled cryo-copper safety bumper plates + cyan optical LiDAR safety bars
  const bumperGeo = registry.track(new THREE.BoxGeometry(1.36, 0.09, 0.07));
  const safetyBarGeo = registry.track(new THREE.BoxGeometry(1.06, 0.028, 0.032));
  for (const bz of [-0.49, 0.49]) {
    const bumper = new THREE.Mesh(bumperGeo, copperGoldMat);
    bumper.position.set(0, 0.21, bz);
    robotRoot.add(bumper);
    const lidarStrip = new THREE.Mesh(safetyBarGeo, cyanPipingMat);
    lidarStrip.position.set(0, 0.275, bz + (bz > 0 ? 0.028 : -0.028));
    robotRoot.add(lidarStrip);
  }

  // Twin Side-Mounted Cryo-Copper Hydraulic Accumulator Pressure Canisters
  const accumGeo = registry.track(new THREE.CylinderGeometry(0.072, 0.072, 0.66, 14));
  accumGeo.rotateX(Math.PI / 2);
  const accumRingGeo = registry.track(new THREE.CylinderGeometry(0.082, 0.082, 0.045, 14));
  accumRingGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.68, 0.68]) {
    const canister = new THREE.Mesh(accumGeo, copperGoldMat);
    canister.position.set(sx, 0.26, 0);
    canister.castShadow = true;
    robotRoot.add(canister);
    for (const rz of [-0.2, 0.2]) {
      const band = new THREE.Mesh(accumRingGeo, titaniumMat);
      band.position.set(sx, 0.26, rz);
      robotRoot.add(band);
    }
  }

  // Heavy Circular Cryo-Copper & Brushed-Titanium Slewing Ring Turntable Bearing
  const slewOuter = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.49, 0.52, 0.085, 24)),
    copperGoldMat
  );
  slewOuter.position.y = 0.425;
  robotRoot.add(slewOuter);

  // 2B. Rotating Upper Gantry Mast & Hydraulic Blade-Extraction Turret
  //     (Local +Z = extraction fork direction -> yaw=0.46 showcases 3/4 to camera;
  //      yaw=Math.PI points squarely along world -Z straight into RACK-02!)
  const turretGroup = new THREE.Group();
  turretGroup.name = "BladeSwapperTurret";
  turretGroup.position.set(0, 0.47, 0);
  robotRoot.add(turretGroup);

  const turretDeck = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(1.06, 0.09, 0.88)),
    slateArmorMat
  );
  turretDeck.position.y = 0.045;
  turretDeck.castShadow = true;
  turretGroup.add(turretDeck);

  // Rear Counterweight Hydraulic Powerpack Cabinet (local z = -0.32)
  const powerpack = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.88, 0.66, 0.34)),
    obsidianMat
  );
  powerpack.position.set(0, 0.4, -0.28);
  powerpack.castShadow = true;
  turretGroup.add(powerpack);

  const packFinGeo = registry.track(new THREE.BoxGeometry(0.76, 0.026, 0.05));
  for (let f = 0; f < 5; f++) {
    const fin = new THREE.Mesh(packFinGeo, copperGoldMat);
    fin.position.set(0, 0.22 + f * 0.09, -0.45);
    turretGroup.add(fin);
  }

  // Outer Fixed Twin Brushed-Titanium Gantry Mast Columns (local y = 0.08..1.84)
  const outerColGeo = registry.track(new THREE.CylinderGeometry(0.056, 0.062, 1.76, 14));
  const outerWebGeo = registry.track(new THREE.BoxGeometry(0.072, 1.72, 0.16));
  for (const mx of [-0.43, 0.43]) {
    const col = new THREE.Mesh(outerColGeo, titaniumMat);
    col.position.set(mx, 0.96, -0.06);
    col.castShadow = true;
    turretGroup.add(col);

    const web = new THREE.Mesh(outerWebGeo, slateArmorMat);
    web.position.set(mx * 1.09, 0.94, -0.08);
    turretGroup.add(web);
  }

  // Central Rotating Precision Ball-Screw Elevator Rod
  const leadScrewGroup = new THREE.Group();
  leadScrewGroup.position.set(0, 0.96, -0.09);
  const screwShaft = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.032, 0.032, 1.76, 12)),
    chromePistonMat
  );
  leadScrewGroup.add(screwShaft);
  const screwFlute = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.074, 1.7, 0.014)),
    copperGoldMat
  );
  leadScrewGroup.add(screwFlute);
  turretGroup.add(leadScrewGroup);

  // Inner Telescopic Hydraulic Mast Stage (extends smoothly UPWARD during RACK-02 swap!)
  const telescopicStage = new THREE.Group();
  telescopicStage.name = "TelescopicGantryStage";
  turretGroup.add(telescopicStage);

  const innerColGeo = registry.track(new THREE.CylinderGeometry(0.038, 0.038, 1.66, 12));
  for (const mx of [-0.34, 0.34]) {
    const innerCol = new THREE.Mesh(innerColGeo, chromePistonMat);
    innerCol.position.set(mx, 0.94, -0.06);
    innerCol.castShadow = true;
    telescopicStage.add(innerCol);
  }

  // Gantry Crown Bridge + 360 Optical LiDAR Navigation Turret + Dual Industrial Beacons
  const crownBridge = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(1.06, 0.13, 0.32)),
    obsidianMat
  );
  crownBridge.position.set(0, 1.82, -0.05);
  crownBridge.castShadow = true;
  telescopicStage.add(crownBridge);

  const crownCopperTrim = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(1.08, 0.036, 0.34)),
    copperGoldMat
  );
  crownCopperTrim.position.set(0, 1.89, -0.05);
  telescopicStage.add(crownCopperTrim);

  // Rotating 360 Optical LiDAR Navigation Dome atop Crown Bridge
  const lidarTurret = new THREE.Group();
  lidarTurret.position.set(0, 1.98, -0.05);
  const lidarBody = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.115, 0.128, 0.15, 16)),
    obsidianMat
  );
  lidarTurret.add(lidarBody);
  const lidarCap = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.118, 0.118, 0.028, 16)),
    copperGoldMat
  );
  lidarCap.position.y = 0.085;
  lidarTurret.add(lidarCap);
  const lidarWindow = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.24, 0.045, 0.06)),
    cyanPipingMat
  );
  lidarWindow.position.set(0, 0.01, 0.095);
  lidarTurret.add(lidarWindow);
  telescopicStage.add(lidarTurret);

  // Dual Corner Industrial Status Strobe Beacons
  const robotBeaconMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, toneMapped: false })
  );
  const beaconGeo = registry.track(new THREE.CylinderGeometry(0.044, 0.052, 0.11, 12));
  for (const bx of [-0.44, 0.44]) {
    const beacon = new THREE.Mesh(beaconGeo, robotBeaconMat);
    beacon.position.set(bx, 1.96, -0.05);
    telescopicStage.add(beacon);
  }

  // 2C. Hydraulic Blade-Extraction Lift Carriage (rides up & down to match RACK-02 B11!)
  const carriageGroup = new THREE.Group();
  carriageGroup.name = "HydraulicExtractionCarriage";
  carriageGroup.position.set(0, 0.72, 0.04);
  turretGroup.add(carriageGroup);

  // Main elevator saddle + 4 bronze linear bearing bushings gripping the titanium columns
  const saddleBody = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(1.08, 0.34, 0.4)),
    slateArmorMat
  );
  saddleBody.castShadow = true;
  carriageGroup.add(saddleBody);

  const bushingGeo = registry.track(new THREE.CylinderGeometry(0.082, 0.082, 0.38, 14));
  const innerBushingGeo = registry.track(new THREE.CylinderGeometry(0.056, 0.056, 0.36, 12));
  for (const bx of [-0.43, 0.43]) {
    const bushing = new THREE.Mesh(bushingGeo, copperGoldMat);
    bushing.position.set(bx, 0, -0.1);
    carriageGroup.add(bushing);
  }
  for (const ibx of [-0.34, 0.34]) {
    const innerBushing = new THREE.Mesh(innerBushingGeo, titaniumMat);
    innerBushing.position.set(ibx, 0, -0.1);
    carriageGroup.add(innerBushing);
  }

  // Carriage Front Status Telemetry Lightbar (phase-reactive!)
  const carriageStatusMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  const carriageStatusBar = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.74, 0.044, 0.036)),
    carriageStatusMat
  );
  carriageStatusBar.position.set(0, 0.125, 0.21);
  carriageGroup.add(carriageStatusBar);

  // Twin Hydraulic Cylinder Barrels flanking the carriage (local x = +/- 0.47)
  const hydBarrelGeo = registry.track(new THREE.CylinderGeometry(0.056, 0.056, 0.62, 14));
  hydBarrelGeo.rotateX(Math.PI / 2);
  const hydManifoldGeo = registry.track(new THREE.BoxGeometry(0.14, 0.14, 0.18));
  for (const hx of [-0.48, 0.48]) {
    const barrel = new THREE.Mesh(hydBarrelGeo, obsidianMat);
    barrel.position.set(hx, 0.02, 0.3);
    barrel.castShadow = true;
    carriageGroup.add(barrel);

    const manifold = new THREE.Mesh(hydManifoldGeo, copperGoldMat);
    manifold.position.set(hx, 0.02, 0.08);
    carriageGroup.add(manifold);
  }

  // Telescoping Twin Precision Hydraulic Extraction Forks (`forkReachGroup`)
  const forkReachGroup = new THREE.Group();
  forkReachGroup.name = "HydraulicExtractionForks";
  carriageGroup.add(forkReachGroup);

  const pistonRodGeo = registry.track(new THREE.CylinderGeometry(0.032, 0.032, 1.38, 12));
  pistonRodGeo.rotateX(Math.PI / 2);
  const forkBeamGeo = registry.track(new THREE.BoxGeometry(0.075, 0.055, 1.18));
  const forkTipGeo = registry.track(new THREE.BoxGeometry(0.088, 0.07, 0.14));
  const clampJawGeo = registry.track(new THREE.BoxGeometry(0.09, 0.09, 0.18));

  const leftClampJaw = new THREE.Group();
  const rightClampJaw = new THREE.Group();

  // Optical Slot-Alignment Laser Sight Beams projecting from twin fork tips
  const forkLaserMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.45,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const forkLaserGeo = registry.track(new THREE.CylinderGeometry(0.011, 0.011, 0.68, 8));
  forkLaserGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1] as const) {
    const fx = side * 0.48;
    // Gleaming brushed-chrome telescoping hydraulic piston rod
    const piston = new THREE.Mesh(pistonRodGeo, chromePistonMat);
    piston.position.set(fx, 0.02, 0.42);
    forkReachGroup.add(piston);

    // Precision machined extraction fork rail arm
    const forkArm = new THREE.Mesh(forkBeamGeo, titaniumMat);
    forkArm.position.set(side * 0.52, -0.02, 0.82);
    forkArm.castShadow = true;
    forkReachGroup.add(forkArm);

    // Cryo-copper knuckle & beveled fork tip
    const forkTip = new THREE.Mesh(forkTipGeo, copperGoldMat);
    forkTip.position.set(side * 0.52, -0.02, 1.38);
    forkReachGroup.add(forkTip);

    // Articulated Servo Clamp Jaw
    const jawPivot = side === -1 ? leftClampJaw : rightClampJaw;
    jawPivot.position.set(side * 0.52, 0.02, 1.24);
    const jawMesh = new THREE.Mesh(clampJawGeo, copperGoldMat);
    jawMesh.position.set(-side * 0.05, 0, 0.06);
    jawPivot.add(jawMesh);
    const jawPad = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.03, 0.06, 0.16)),
      cyanPipingMat
    );
    jawPad.position.set(-side * 0.095, 0, 0.06);
    jawPivot.add(jawPad);
    forkReachGroup.add(jawPivot);

    // Forward cyan slot-alignment laser beam
    const laser = new THREE.Mesh(forkLaserGeo, forkLaserMat);
    laser.position.set(side * 0.52, -0.02, 1.76);
    forkReachGroup.add(laser);
  }

  // Structural cryo-copper tie-bridge linking both extraction forks
  const forkBridge = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(1.12, 0.065, 0.11)),
    copperGoldMat
  );
  forkBridge.position.set(0, -0.04, 0.44);
  forkReachGroup.add(forkBridge);

  // Helper to build a sculpted mini NVL72 Blackwell GPU Compute Blade (Cold Spare or Hot 89C Blade)
  const buildSculptedGpuBlade = (isHotThrottle: boolean) => {
    const g = new THREE.Group();
    const tray = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.94, 0.095, 0.84)),
      obsidianMat
    );
    tray.castShadow = true;
    g.add(tray);

    // Dual fluted cryo-copper Blackwell GPU cold-plates
    const dieGeo = registry.track(new THREE.BoxGeometry(0.26, 0.042, 0.28));
    const hbmGeo = registry.track(new THREE.BoxGeometry(0.065, 0.036, 0.1));
    const accentCoreMat = isHotThrottle ? hotThermalCoreMat : emeraldCoreMat;
    for (const dx of [-0.22, 0.22]) {
      const die = new THREE.Mesh(dieGeo, isHotThrottle ? hotThermalCoreMat : copperGoldMat);
      die.position.set(dx, 0.062, 0.02);
      g.add(die);

      for (const hx of [-0.16, 0.16]) {
        for (const hz of [-0.09, 0.09]) {
          const hbm = new THREE.Mesh(hbmGeo, accentCoreMat);
          hbm.position.set(dx + hx, 0.06, 0.02 + hz);
          g.add(hbm);
        }
      }
    }

    // Glowing front telemetry LED bezel strip + blind-mate NVLink 5 gold bar
    const frontLed = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.84, 0.034, 0.034)),
      isHotThrottle ? hotCrimsonGlowMat : emeraldGlowMat
    );
    frontLed.position.set(0, 0.01, 0.425);
    g.add(frontLed);

    const nvlinkEdge = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.76, 0.04, 0.045)),
      copperGoldMat
    );
    nvlinkEdge.position.set(0, 0.01, -0.415);
    g.add(nvlinkEdge);

    // Glowing side heat-pipe edge strips
    const sidePipeGeo = registry.track(new THREE.BoxGeometry(0.028, 0.036, 0.78));
    for (const sx of [-0.475, 0.475]) {
      const pipe = new THREE.Mesh(sidePipeGeo, isHotThrottle ? copperGlowMat : cyanPipingMat);
      pipe.position.set(sx, 0.02, 0);
      g.add(pipe);
    }
    return g;
  };

  // Lower Chilled Cold-Spare Cassette Bay (Always visibly armed with glowing emerald-cyan spare!)
  const coldCassetteTray = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(1.04, 0.036, 0.88)),
    darkBronzeMat
  );
  coldCassetteTray.position.set(0, -0.22, 0.5);
  carriageGroup.add(coldCassetteTray);

  const coldSpareBladeGroup = buildSculptedGpuBlade(false);
  coldSpareBladeGroup.name = "ColdSpareGpuBlade";
  coldSpareBladeGroup.position.set(0, -0.15, 0.52);
  carriageGroup.add(coldSpareBladeGroup);

  // Upper Extracted Throttled 89C GPU Blade (slides smoothly out of RACK-02 during Phase 3!)
  const hotExtractedBladeGroup = buildSculptedGpuBlade(true);
  hotExtractedBladeGroup.name = "ExtractedHot89CBlade";
  hotExtractedBladeGroup.position.set(0, 0.05, 1.95);
  hotExtractedBladeGroup.visible = false;
  carriageGroup.add(hotExtractedBladeGroup);

  root.add(robotRoot);

  // -------------------------------------------------------------------------
  // 3. Coupled Rail-Mounted Diagnostic NVLink Telemetry Console Pod
  //    (Procedural 512x320 CanvasTexture, NO human push-handle!)
  // -------------------------------------------------------------------------
  const consoleRoot = new THREE.Group();
  consoleRoot.name = "DiagnosticTelemetryConsole";
  consoleRoot.position.set(0.5, RAIL_TOP_Y, ROBOT_RAIL_Z + 0.04);
  consoleRoot.scale.setScalar(1.04);

  const consoleWheels: THREE.Group[] = [];
  const cWheelTireGeo = registry.track(new THREE.CylinderGeometry(0.072, 0.072, 0.046, 16));
  cWheelTireGeo.rotateX(Math.PI / 2);
  const cWheelHubGeo = registry.track(new THREE.CylinderGeometry(0.036, 0.036, 0.054, 12));
  cWheelHubGeo.rotateX(Math.PI / 2);
  const cWheelSpokeGeo = registry.track(new THREE.BoxGeometry(0.062, 0.012, 0.058));

  for (const wx of [-0.34, 0.34]) {
    for (const wz of [-0.24, 0.24]) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.072, wz);
      wg.add(new THREE.Mesh(cWheelTireGeo, rubberMat));
      wg.add(new THREE.Mesh(cWheelHubGeo, copperGoldMat));
      wg.add(new THREE.Mesh(cWheelSpokeGeo, titaniumMat));
      consoleRoot.add(wg);
      consoleWheels.push(wg);
    }
  }

  const deckGeo = registry.track(new THREE.BoxGeometry(0.84, 0.055, 0.56));
  const consoleBase = new THREE.Mesh(deckGeo, obsidianMat);
  consoleBase.position.y = 0.16;
  consoleBase.castShadow = true;
  consoleRoot.add(consoleBase);

  const consoleMidShelf = new THREE.Mesh(deckGeo, obsidianMat);
  consoleMidShelf.position.y = 0.66;
  consoleMidShelf.castShadow = true;
  consoleRoot.add(consoleMidShelf);

  const consoleTopDesk = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.88, 0.06, 0.6)),
    titaniumMat
  );
  consoleTopDesk.position.y = 1.08;
  consoleTopDesk.castShadow = true;
  consoleRoot.add(consoleTopDesk);

  const postGeo = registry.track(new THREE.CylinderGeometry(0.024, 0.024, 0.92, 10));
  for (const px of [-0.38, 0.38]) {
    for (const pz of [-0.24, 0.24]) {
      const post = new THREE.Mesh(postGeo, titaniumMat);
      post.position.set(px, 0.62, pz);
      post.castShadow = true;
      consoleRoot.add(post);
    }
  }

  // Copper-clad Data & Power Umbilical Docking Coupler Arm (links toward Blade-Swapper Robot!)
  const couplerArm = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.024, 0.024, 0.38, 10)),
    copperGoldMat
  );
  couplerArm.rotation.z = Math.PI / 2;
  couplerArm.position.set(-0.56, 0.32, 0);
  consoleRoot.add(couplerArm);
  const couplerCollar = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.042, 0.042, 0.06, 12)),
    cyanPipingMat
  );
  couplerCollar.rotation.z = Math.PI / 2;
  couplerCollar.position.set(-0.74, 0.32, 0);
  consoleRoot.add(couplerCollar);

  // Mid-shelf Optical BERT & Robotics Bus Diagnostic Unit + Status LEDs
  const bertBox = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.66, 0.26, 0.42)),
    slateArmorMat
  );
  bertBox.position.set(0, 0.82, 0);
  consoleRoot.add(bertBox);
  const ledPipGeo = registry.track(new THREE.BoxGeometry(0.04, 0.024, 0.02));
  for (let i = 0; i < 6; i++) {
    const pip = new THREE.Mesh(
      ledPipGeo,
      i % 3 === 0 ? emeraldGlowMat : i % 3 === 1 ? cyanPipingMat : copperGlowMat
    );
    pip.position.set(-0.2 + i * 0.08, 0.86, 0.215);
    consoleRoot.add(pip);
  }

  // Angled Illuminated Telemetry Display Monitor w/ Procedural CanvasTexture
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 512;
  screenCanvas.height = 320;
  const screenCtx = screenCanvas.getContext("2d");
  if (screenCtx) {
    drawTelemetryConsoleCanvas(screenCtx, 512, 320, "tensor_train");
  }
  const screenTexture = registry.track(new THREE.CanvasTexture(screenCanvas));
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  screenTexture.needsUpdate = true;

  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(0.02, 1.42, -0.02);
  monitorGroup.rotation.x = -0.22;

  const monitorStand = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.14, 0.28, 0.08)),
    titaniumMat
  );
  monitorStand.position.set(0, -0.2, -0.04);
  monitorGroup.add(monitorStand);

  const monitorBezel = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.96, 0.6, 0.048)),
    obsidianMat
  );
  monitorBezel.castShadow = true;
  monitorGroup.add(monitorBezel);

  const monitorTrim = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.98, 0.026, 0.056)),
    copperGoldMat
  );
  monitorTrim.position.y = 0.305;
  monitorGroup.add(monitorTrim);

  const screenMat = registry.track(
    new THREE.MeshBasicMaterial({
      map: screenTexture,
      toneMapped: false,
    })
  );
  const monitorScreen = new THREE.Mesh(
    registry.track(new THREE.PlaneGeometry(0.88, 0.53)),
    screenMat
  );
  monitorScreen.position.z = 0.028;
  monitorGroup.add(monitorScreen);
  consoleRoot.add(monitorGroup);
  root.add(consoleRoot);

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
  // 5. Secondary Actor A: Upgraded Autonomous Thermal-IR Inspection Quadcopter
  //    (Active Amber/Cyan IR Laser-Thermography Cone sweeping RACK-00..03!)
  // -------------------------------------------------------------------------
  const droneRoot = new THREE.Group();
  droneRoot.name = "ThermalIRQuadcopterDrone";
  droneRoot.rotation.order = "YXZ";
  droneRoot.scale.setScalar(1.22);

  // Octagonal carbon-obsidian core fuselage + titanium upper frame + copper dorsal heatsink spine
  const droneHull = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.32, 0.27, 0.14, 8)),
    obsidianMat
  );
  droneHull.castShadow = true;
  droneRoot.add(droneHull);

  const droneTrimRing = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.305, 0.022, 8, 16)),
    titaniumMat
  );
  droneTrimRing.rotation.x = Math.PI / 2;
  droneTrimRing.position.y = 0.02;
  droneRoot.add(droneTrimRing);

  const droneSpine = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.24, 0.065, 0.52)),
    copperGoldMat
  );
  droneSpine.position.y = 0.088;
  droneRoot.add(droneSpine);

  const droneLidarCap = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.085, 0.1, 0.085, 14)),
    slateArmorMat
  );
  droneLidarCap.position.set(0, 0.15, -0.02);
  droneRoot.add(droneLidarCap);

  const droneStatusBarMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  const droneStatusBar = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.36, 0.036, 0.044)),
    droneStatusBarMat
  );
  droneStatusBar.position.set(0, 0.025, 0.28);
  droneRoot.add(droneStatusBar);

  // Rear glowing amber navigation strobe bar (visible from camera behind drone!)
  const droneTailBar = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.32, 0.038, 0.044)),
    copperGlowMat
  );
  droneTailBar.position.set(0, 0.03, -0.28);
  droneRoot.add(droneTailBar);

  // 4 Shrouded Ducted Rotors w/ Luminous Ring Accents
  const rotorArmGeo = registry.track(new THREE.BoxGeometry(0.38, 0.036, 0.052));
  const shroudGeo = registry.track(new THREE.TorusGeometry(0.155, 0.024, 8, 20));
  shroudGeo.rotateX(Math.PI / 2);
  const rotorDiscGeo = registry.track(new THREE.CylinderGeometry(0.132, 0.132, 0.012, 16));
  const rotorBladeGeo = registry.track(new THREE.BoxGeometry(0.24, 0.01, 0.028));
  const rotorGlowMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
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
    arm.position.set(Math.cos(a) * 0.29, 0.02, Math.sin(a) * 0.29);
    arm.rotation.y = -a;
    droneRoot.add(arm);

    const rx = Math.cos(a) * 0.46;
    const rz = Math.sin(a) * 0.46;
    const shroud = new THREE.Mesh(shroudGeo, titaniumMat);
    shroud.position.set(rx, 0.042, rz);
    droneRoot.add(shroud);

    const disc = new THREE.Mesh(rotorDiscGeo, rotorGlowMat);
    disc.position.set(rx, 0.044, rz);
    droneRoot.add(disc);

    const bladePivot = new THREE.Group();
    bladePivot.position.set(rx, 0.052, rz);
    bladePivot.add(new THREE.Mesh(rotorBladeGeo, copperGoldMat));
    droneRoot.add(bladePivot);
    droneRotors.push(bladePivot);
  }

  // Underslung Dual-Aperture Stabilized FLIR Thermal-IR & Laser-Thermography Gimbal Turret
  const gimbalPod = new THREE.Mesh(
    registry.track(new THREE.SphereGeometry(0.115, 16, 12)),
    obsidianMat
  );
  gimbalPod.position.set(0, -0.13, 0.08);
  droneRoot.add(gimbalPod);

  // Germanium Amber-Gold FLIR Optic + Cyan Laser Rangefinder Aperture
  const flirLens = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.048, 0.048, 0.045, 14)),
    copperGlowMat
  );
  flirLens.rotation.x = Math.PI / 2;
  flirLens.position.set(-0.042, -0.13, 0.175);
  droneRoot.add(flirLens);

  const laserLens = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.036, 0.036, 0.045, 14)),
    cyanPipingMat
  );
  laserLens.rotation.x = Math.PI / 2;
  laserLens.position.set(0.048, -0.13, 0.175);
  droneRoot.add(laserLens);

  // Outer Volumetric Cyan/Amber IR Laser-Thermography Cone (projects along drone +Z onto racks!)
  const scanOuterConeMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const scanOuterGeo = registry.track(new THREE.ConeGeometry(0.92, 2.35, 24, 1, true));
  scanOuterGeo.translate(0, -1.175, 0);
  scanOuterGeo.rotateX(-Math.PI / 2);
  const scanOuterCone = new THREE.Mesh(scanOuterGeo, scanOuterConeMat);
  scanOuterCone.position.set(0, -0.13, 0.18);
  droneRoot.add(scanOuterCone);

  // Inner Amber-Gold Core IR Thermography Beam Cone (dual-band layered thermography aesthetic!)
  const scanInnerConeMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const scanInnerGeo = registry.track(new THREE.ConeGeometry(0.42, 2.32, 20, 1, true));
  scanInnerGeo.translate(0, -1.16, 0);
  scanInnerGeo.rotateX(-Math.PI / 2);
  const scanInnerCone = new THREE.Mesh(scanInnerGeo, scanInnerConeMat);
  scanInnerCone.position.set(0, -0.13, 0.18);
  droneRoot.add(scanInnerCone);

  // Sweeping Horizontal IR Laser-Thermography Scan Bar + Projected Target Reticle Ring
  const scanBarMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const scanLaserBar = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(1.55, 0.052, 0.04)),
    scanBarMat
  );
  scanLaserBar.position.set(0, -0.13, 1.98);
  droneRoot.add(scanLaserBar);

  const scanReticleMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.62,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const scanReticleRing = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.48, 0.022, 8, 24)),
    scanReticleMat
  );
  scanReticleRing.position.set(0, -0.13, 2.02);
  droneRoot.add(scanReticleRing);
  root.add(droneRoot);

  // -------------------------------------------------------------------------
  // 6. Secondary Actor B: Animated CDU Liquid-Cooling Manifold Flow Gauges
  //    (Mounted cleanly on both CDUs x = +/- 8.05 + 4-Rack vertical manifolds!)
  // -------------------------------------------------------------------------
  const cduGaugesGroup = new THREE.Group();
  cduGaugesGroup.name = "CduLiquidCoolingFlowGauges";

  const dialTexture = createCduPressureDialTexture(registry);
  const dialFaceMat = registry.track(
    new THREE.MeshBasicMaterial({ map: dialTexture, toneMapped: false })
  );
  const sightGlassMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.22,
      toneMapped: false,
      depthWrite: false,
    })
  );
  const supplyCoreBarMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    })
  );
  const returnCoreBarMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    })
  );

  const sightGlassGeo = registry.track(new THREE.CylinderGeometry(0.115, 0.115, 1.48, 16));
  const sightFlangeGeo = registry.track(new THREE.CylinderGeometry(0.145, 0.145, 0.075, 16));
  const sightCoreGeo = registry.track(new THREE.CylinderGeometry(0.055, 0.055, 1.38, 12));
  const dialBezelGeo = registry.track(new THREE.TorusGeometry(0.24, 0.032, 10, 24));
  const dialFaceGeo = registry.track(new THREE.CircleGeometry(0.22, 24));
  const needleGeo = registry.track(new THREE.BoxGeometry(0.024, 0.17, 0.018));
  const impellerHousingGeo = registry.track(new THREE.TorusGeometry(0.12, 0.024, 8, 18));
  const impellerBladeGeo = registry.track(new THREE.BoxGeometry(0.19, 0.032, 0.02));

  const cduDialNeedles: THREE.Group[] = [];
  const cduImpellers: THREE.Group[] = [];
  const cduSupplyCores: THREE.Mesh[] = [];
  const cduReturnCores: THREE.Mesh[] = [];

  // Pre-store world coordinates of each CDU sight-glass column for 1-draw-call instanced flow rings
  const cduColumnCoords: Array<{ x: number; yBase: number; z: number; isSupply: boolean }> = [];

  CDU_XS.forEach((cx, idx) => {
    const gaugePanel = new THREE.Group();
    gaugePanel.position.set(cx, 0, 0.98);
    // Subtle inward toe-in clear of CDU bronze fins (y = 0.68..2.37) so gauges read vividly from SUPERPOD overview
    gaugePanel.rotation.y = idx === 0 ? 0.14 : -0.14;

    // Backing manifold header mounting plate perched cleanly above heat-exchanger fins
    const plate = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(1.22, 2.22, 0.06)),
      obsidianMat
    );
    plate.position.set(0, 3.52, -0.02);
    gaugePanel.add(plate);

    // Titanium mounting standoff struts anchoring gauge panel to CDU frame
    const standoffGeo = registry.track(new THREE.BoxGeometry(0.08, 0.08, 0.24));
    for (const sx of [-0.48, 0.48]) {
      for (const sy of [2.62, 4.42]) {
        const strut = new THREE.Mesh(standoffGeo, titaniumMat);
        strut.position.set(sx, sy, -0.14);
        gaugePanel.add(strut);
      }
    }

    // Left Chilled Supply (-0.36) & Right Warm Return (+0.36) Illuminated Sight-Glass Flow Columns
    for (const colIdx of [0, 1]) {
      const isSupply = colIdx === 0;
      const lx = isSupply ? -0.36 : 0.36;

      const glass = new THREE.Mesh(sightGlassGeo, sightGlassMat);
      glass.position.set(lx, 3.84, 0.09);
      gaugePanel.add(glass);

      const core = new THREE.Mesh(sightCoreGeo, isSupply ? supplyCoreBarMat : returnCoreBarMat);
      core.position.set(lx, 3.84, 0.09);
      gaugePanel.add(core);
      if (isSupply) cduSupplyCores.push(core);
      else cduReturnCores.push(core);

      for (const fy of [3.1, 4.58]) {
        const flange = new THREE.Mesh(sightFlangeGeo, copperGoldMat);
        flange.position.set(lx, fy, 0.09);
        gaugePanel.add(flange);
      }

      // Compute exact world anchor for instanced rising/falling coolant flow rings
      const rotY = gaugePanel.rotation.y;
      const wx = cx + lx * Math.cos(rotY) + 0.09 * Math.sin(rotY);
      const wz = 0.98 - lx * Math.sin(rotY) + 0.09 * Math.cos(rotY);
      cduColumnCoords.push({ x: wx, yBase: 3.16, z: wz, isSupply });

      // Rotary Flow-Impeller Turbine Window beneath each sight column
      const impRim = new THREE.Mesh(impellerHousingGeo, copperGoldMat);
      impRim.position.set(lx, 2.72, 0.08);
      gaugePanel.add(impRim);

      const impPivot = new THREE.Group();
      impPivot.position.set(lx, 2.72, 0.095);
      const bladeA = new THREE.Mesh(impellerBladeGeo, isSupply ? cyanPipingMat : copperGlowMat);
      const bladeB = new THREE.Mesh(impellerBladeGeo, isSupply ? cyanPipingMat : copperGlowMat);
      bladeB.rotation.z = Math.PI / 2;
      impPivot.add(bladeA, bladeB);
      gaugePanel.add(impPivot);
      cduImpellers.push(impPivot);
    }

    // Center Analog Pressure & LPM Flow Dial Gauge (clearly readable!)
    const dialBezel = new THREE.Mesh(dialBezelGeo, copperGoldMat);
    dialBezel.position.set(0, 2.72, 0.09);
    gaugePanel.add(dialBezel);

    const dialFace = new THREE.Mesh(dialFaceGeo, dialFaceMat);
    dialFace.position.set(0, 2.72, 0.085);
    gaugePanel.add(dialFace);

    const needlePivot = new THREE.Group();
    needlePivot.position.set(0, 2.72, 0.115);
    const needleMesh = new THREE.Mesh(needleGeo, hotCrimsonGlowMat);
    needleMesh.position.y = 0.06;
    needlePivot.add(needleMesh);
    const needlePin = new THREE.Mesh(
      registry.track(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 10)),
      titaniumMat
    );
    needlePin.rotation.x = Math.PI / 2;
    needlePivot.add(needlePin);
    gaugePanel.add(needlePivot);
    cduDialNeedles.push(needlePivot);

    cduGaugesGroup.add(gaugePanel);
  });

  // 16 Instanced Animated Coolant Flow Rings streaming inside CDU sight-glass columns
  const sightRingGeo = registry.track(new THREE.TorusGeometry(0.092, 0.02, 8, 16));
  sightRingGeo.rotateX(Math.PI / 2);
  const sightRingMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  );
  const cduSightRings = new THREE.InstancedMesh(sightRingGeo, sightRingMat, TOTAL_CDU_SIGHT_RINGS);
  cduGaugesGroup.add(cduSightRings);

  // 32 Instanced Luminous Coolant Flow Collar Pulses streaming along all 4 Racks' vertical manifolds
  const manifoldPulseGeo = registry.track(new THREE.CylinderGeometry(0.098, 0.098, 0.18, 12));
  const manifoldPulseMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  );
  const rackManifoldPulses = new THREE.InstancedMesh(
    manifoldPulseGeo,
    manifoldPulseMat,
    TOTAL_RACK_MANIFOLD_PULSES
  );
  cduGaugesGroup.add(rackManifoldPulses);
  root.add(cduGaugesGroup);

  // -------------------------------------------------------------------------
  // 7. Degraded Rack 2 Thermal Alarm + Emerald Hot-Spare Reroute & Rack 3 Glow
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
  // 8. Emerald 99.4% Goodput Lock Halo (Phase 4 SuperPOD Crown)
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
      // Redraw Telemetry Console CanvasTexture ONLY when phase switches (0 per-frame allocations)
      if (kin.phase !== lastCanvasPhase) {
        lastCanvasPhase = kin.phase;
        if (screenCtx) {
          drawTelemetryConsoleCanvas(screenCtx, 512, 320, kin.phase);
          screenTexture.needsUpdate = true;
        }
      }

      const isFailover = kin.hotSpareRerouteIntensity > 0.25 && kin.phase === "hot_spare_swap";
      const isGoodput = kin.phase === "goodput_lock";
      const isAllReduce = kin.phase === "ring_allreduce";

      // ---------------------------------------------------------------------
      // 1. Update Rail-Mounted Autonomous Hot-Spare GPU Blade-Swapper Robot
      // ---------------------------------------------------------------------
      robotRoot.position.set(kin.robotX, RAIL_TOP_Y, kin.robotZ);
      for (let w = 0; w < robotWheels.length; w++) {
        robotWheels[w].rotation.z = -kin.robotWheelSpin;
      }

      // Rail-lock anchor clamp LEDs shift bright emerald/amber when locked at RACK-02
      if (kin.robotRailClampLocked > 0.45) {
        railClampLedMat.color.setHex(kin.robotBeaconPulse > 0.55 ? 0xf59e0b : 0x34d399);
      } else {
        railClampLedMat.color.setHex(isGoodput ? 0x10b981 : 0x38bdf8);
      }

      // Slewing turntable, telescopic hydraulic mast, ball-screw & lift carriage
      turretGroup.rotation.y = kin.robotTurretYaw;
      telescopicStage.position.y = kin.robotMastExtend * 1.18;
      leadScrewGroup.rotation.y = kin.robotLeadScrewAngle;
      lidarTurret.rotation.y = kin.robotLidarAngle;

      // Keep carriage cleanly centered along mast height (world y = RAIL_TOP_Y + 0.47 + carriage.y)
      const localElevY = Math.max(0.55, Math.min(2.75, kin.robotElevatorY - (RAIL_TOP_Y + 0.47)));
      carriageGroup.position.y = localElevY;

      // Twin precision hydraulic extraction forks & servo clamps
      const forkTravelZ = kin.robotForkExtend * 1.12;
      forkReachGroup.position.z = forkTravelZ;
      leftClampJaw.rotation.y = kin.robotForkClamp * 0.22;
      rightClampJaw.rotation.y = -kin.robotForkClamp * 0.22;
      forkLaserMat.opacity =
        kin.phase === "hot_spare_swap"
          ? 0.78
          : isAllReduce
            ? 0.52
            : 0.3;

      // Industrial beacon & carriage status strip colors
      if (kin.phase === "hot_spare_swap") {
        robotBeaconMat.color.setHex(kin.robotBeaconPulse > 0.52 ? 0xf43f5e : 0xfbbf24);
        carriageStatusMat.color.setHex(
          kin.robotSwapStage === "inserting_cold" ? 0x34d399 : 0xf43f5e
        );
      } else if (isGoodput) {
        robotBeaconMat.color.setHex(0x34d399);
        carriageStatusMat.color.setHex(0x34d399);
      } else if (isAllReduce) {
        robotBeaconMat.color.setHex(0x22d3ee);
        carriageStatusMat.color.setHex(0x22d3ee);
      } else {
        robotBeaconMat.color.setHex(0xf59e0b);
        carriageStatusMat.color.setHex(0x38bdf8);
      }

      // Dual-Deck GPU Blade Swap Choreography:
      // - Upper Extracted 89C Throttled Blade slides OUT of RACK-02 (z=2.12 -> z=0.64) once docked
      // - Lower Fresh Emerald-Cyan Cold-Spare slides INTO RACK-02 (z=0.52 -> z=2.16)
      const showHotExtracted = kin.robotHotBladePull > 0.08;
      hotExtractedBladeGroup.visible = showHotExtracted;
      if (showHotExtracted) {
        const hotLocalZ = 2.14 - kin.robotHotBladePull * 1.48;
        hotExtractedBladeGroup.position.set(0, 0.055, hotLocalZ);
        hotThermalCoreMat.emissiveIntensity = 1.2 + 0.55 * kin.rackAlarmPulse;
      }

      const coldLocalZ = 0.52 + kin.robotColdSpareInsert * 1.64;
      coldSpareBladeGroup.position.set(0, -0.15, coldLocalZ);
      emeraldCoreMat.emissiveIntensity =
        1.15 + (kin.robotColdSpareInsert > 0.1 || isGoodput ? 0.65 : 0.25);

      // ---------------------------------------------------------------------
      // 2. Update Coupled Rail-Mounted Diagnostic NVLink Telemetry Console
      // ---------------------------------------------------------------------
      consoleRoot.position.set(kin.consoleX, RAIL_TOP_Y, kin.consoleZ);
      consoleRoot.rotation.y = kin.consoleYaw;
      for (let w = 0; w < consoleWheels.length; w++) {
        consoleWheels[w].rotation.z = -kin.consoleWheelSpin;
      }

      // Floor-rail optical alignment LED strips respond to active phase
      if (kin.phase === "hot_spare_swap") {
        railGuideMatFront.color.setHex(0x34d399);
        railGuideMatRear.color.setHex(0xf43f5e);
      } else if (isGoodput) {
        railGuideMatFront.color.setHex(0x10b981);
        railGuideMatRear.color.setHex(0xfbbf24);
      } else if (isAllReduce) {
        railGuideMatFront.color.setHex(0x22d3ee);
        railGuideMatRear.color.setHex(0x38bdf8);
      } else {
        railGuideMatFront.color.setHex(0x38bdf8);
        railGuideMatRear.color.setHex(0xf59e0b);
      }

      // ---------------------------------------------------------------------
      // 3. Update Overhead Copper-Cyan Bus Bars & 16 Luminous Gradient Shuttles
      // ---------------------------------------------------------------------
      copperRailMat.emissiveIntensity = isAllReduce ? 1.55 : isGoodput ? 1.15 : 0.92;
      cyanRailMat.emissiveIntensity = isAllReduce ? 1.75 : isFailover ? 1.35 : 1.05;
      cyanRailMat.emissive.setHex(isGoodput ? 0x10b981 : 0x06b6d4);

      spareBypassRail.visible = kin.hotSpareRerouteIntensity > 0.05;
      spareBypassMat.opacity = kin.hotSpareRerouteIntensity * (isServiceBay ? 0.65 : 0.92);

      for (let i = 0; i < SHUTTLE_COUNT; i++) {
        const uRaw = (kin.shuttlePhase + i / SHUTTLE_COUNT) % 1;
        const lane = i % 2;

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

      // ---------------------------------------------------------------------
      // 4. Update Autonomous Thermal-IR Inspection Quadcopter Drone & IR Cone
      // ---------------------------------------------------------------------
      droneRoot.position.set(kin.droneX, kin.droneY, kin.droneZ);
      droneRoot.rotation.set(kin.dronePitch, kin.droneYaw, kin.droneRoll);

      for (let i = 0; i < droneRotors.length; i++) {
        droneRotors[i].rotation.y = (i % 2 === 0 ? 1 : -1) * kin.droneRotorAngle;
      }

      // Active amber/cyan IR laser-thermography cone colors & sweep
      const scanAlpha = kin.droneScanIntensity;
      scanOuterCone.visible = scanAlpha > 0.04;
      scanInnerCone.visible = scanAlpha > 0.04;
      scanLaserBar.visible = scanAlpha > 0.06;
      scanReticleRing.visible = scanAlpha > 0.06;

      if (kin.phase === "hot_spare_swap") {
        droneStatusBarMat.color.setHex(0xf59e0b);
        rotorGlowMat.color.setHex(0xf59e0b);
        scanOuterConeMat.color.setHex(0xf97316);
        scanInnerConeMat.color.setHex(0x22d3ee);
        scanBarMat.color.setHex(0xf43f5e);
        scanReticleMat.color.setHex(0xfbbf24);
      } else if (isGoodput) {
        droneStatusBarMat.color.setHex(0x34d399);
        rotorGlowMat.color.setHex(0x34d399);
        scanOuterConeMat.color.setHex(0x10b981);
        scanInnerConeMat.color.setHex(0x38bdf8);
        scanBarMat.color.setHex(0x6ee7b7);
        scanReticleMat.color.setHex(0x34d399);
      } else {
        droneStatusBarMat.color.setHex(0x38bdf8);
        rotorGlowMat.color.setHex(0x38bdf8);
        scanOuterConeMat.color.setHex(0x22d3ee);
        scanInnerConeMat.color.setHex(0xf59e0b);
        scanBarMat.color.setHex(0xfbbf24);
        scanReticleMat.color.setHex(0x38bdf8);
      }

      scanOuterConeMat.opacity = scanAlpha * (isServiceBay ? 0.24 : 0.32);
      scanInnerConeMat.opacity = scanAlpha * (isServiceBay ? 0.22 : 0.3);
      scanBarMat.opacity = scanAlpha * 0.92;
      scanReticleMat.opacity = scanAlpha * 0.72;
      scanLaserBar.position.y = -0.13 + kin.droneScanSweep * 0.62;
      scanReticleRing.position.y = -0.13 + kin.droneScanSweep * 0.42;
      scanReticleRing.rotation.z = kin.totalTimeSec * 1.4;

      // ---------------------------------------------------------------------
      // 5. Update Animated CDU Liquid-Cooling Manifold Flow Gauges
      // ---------------------------------------------------------------------
      for (let i = 0; i < cduDialNeedles.length; i++) {
        cduDialNeedles[i].rotation.z = -kin.cduPressureNeedleAngle;
      }
      for (let i = 0; i < cduImpellers.length; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        cduImpellers[i].rotation.z = dir * kin.cduImpellerAngle;
      }

      // Dynamic sight-glass fluid column pulse matching coolant pump rate
      const supplyPulseScale = 0.78 + 0.22 * kin.cduFlowRateNorm;
      for (let i = 0; i < cduSupplyCores.length; i++) {
        cduSupplyCores[i].scale.y = supplyPulseScale;
        cduReturnCores[i].scale.y = 0.72 + 0.28 * kin.cduFlowRateNorm;
      }
      supplyCoreBarMat.color.setHex(isGoodput ? 0x10b981 : 0x22d3ee);
      returnCoreBarMat.color.setHex(kin.phase === "hot_spare_swap" ? 0xf43f5e : 0xf59e0b);

      // Update 16 instanced rising/falling coolant flow rings inside CDU sight columns
      let ringIdx = 0;
      for (let c = 0; c < cduColumnCoords.length; c++) {
        const col = cduColumnCoords[c];
        for (let k = 0; k < CDU_SIGHT_RINGS_PER_PIPE; k++) {
          const uRaw = (kin.cduFlowPhase + k / CDU_SIGHT_RINGS_PER_PIPE + c * 0.17) % 1;
          const u = col.isSupply ? uRaw : 1 - uRaw;
          scratchPos.set(col.x, col.yBase + u * 1.38, col.z);
          scratchQuat.identity();
          scratchScale.set(1, 1, 1);
          scratchMat.compose(scratchPos, scratchQuat, scratchScale);
          cduSightRings.setMatrixAt(ringIdx, scratchMat);
          if (col.isSupply) {
            scratchCol.setHex(isGoodput ? 0x34d399 : 0x38bdf8);
          } else {
            scratchCol.setHex(kin.phase === "hot_spare_swap" ? 0xfb7185 : 0xfbbf24);
          }
          cduSightRings.setColorAt(ringIdx, scratchCol);
          ringIdx++;
        }
      }
      cduSightRings.instanceMatrix.needsUpdate = true;
      if (cduSightRings.instanceColor) cduSightRings.instanceColor.needsUpdate = true;

      // Update 32 instanced glowing coolant flow pulses along all 4 racks' vertical supply/return manifolds
      let mIdx = 0;
      for (let r = 0; r < SUPERPOD_RACK_XS.length; r++) {
        const rx = SUPERPOD_RACK_XS[r];
        for (let pipeSide = 0; pipeSide < 2; pipeSide++) {
          const isSupply = pipeSide === 0;
          const px = isSupply ? rx - RACK_WIDTH * 0.55 : rx + RACK_WIDTH * 0.55;
          for (let k = 0; k < RACK_MANIFOLD_PULSES_PER_PIPE; k++) {
            const uRaw = (kin.cduFlowPhase * 0.9 + k / RACK_MANIFOLD_PULSES_PER_PIPE + r * 0.21) % 1;
            const u = isSupply ? uRaw : 1 - uRaw;
            const py = 0.45 + u * (RACK_HEIGHT - 0.55);
            scratchPos.set(px, py, 0.36);
            scratchQuat.identity();
            scratchScale.set(1.0, 1.0, 1.0);
            scratchMat.compose(scratchPos, scratchQuat, scratchScale);
            rackManifoldPulses.setMatrixAt(mIdx, scratchMat);

            if (isSupply) {
              scratchCol.setHex(
                isGoodput || (kin.phase === "hot_spare_swap" && r === 3) ? 0x34d399 : 0x22d3ee
              );
            } else {
              scratchCol.setHex(
                kin.phase === "hot_spare_swap" && r === 2 ? 0xf43f5e : 0xf59e0b
              );
            }
            rackManifoldPulses.setColorAt(mIdx, scratchCol);
            mIdx++;
          }
        }
      }
      rackManifoldPulses.instanceMatrix.needsUpdate = true;
      if (rackManifoldPulses.instanceColor) rackManifoldPulses.instanceColor.needsUpdate = true;

      // ---------------------------------------------------------------------
      // 6. Update Rack 2 Thermal Alarm + Live Emerald Reroute + Glowing Rack 3
      // ---------------------------------------------------------------------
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

      // ---------------------------------------------------------------------
      // 7. Update Emerald 99.4% Goodput Lock Halo (Phase 4 Crown)
      // ---------------------------------------------------------------------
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
      // All geometries, materials, and procedural CanvasTextures are registered in DisposableRegistry
      root.clear();
    },
  };
}
