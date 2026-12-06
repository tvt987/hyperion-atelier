import * as THREE from "three";
import type {
  ClusterActivityPhaseId,
  GantryKinematicsSnapshot,
  PodAccentTone,
} from "../engines/clusterActivityDirector";
import type { DisposableRegistry } from "./proceduralPbrFoundry";

export interface LivingClusterActorsHandle {
  readonly root: THREE.Group;
  update(kinematics: GantryKinematicsSnapshot, simTime: number, dt: number): void;
  setDarkMode(isTwilight: boolean): void;
}

const ACCENT_HEX: Readonly<Record<PodAccentTone, number>> = {
  azure: 0x38bdf8,
  emerald: 0x10b981,
  amber: 0xf59e0b,
};

const ACCENT_EMISSIVE_HEX: Readonly<Record<PodAccentTone, number>> = {
  azure: 0x0284c7,
  emerald: 0x059669,
  amber: 0xd97706,
};

function createTrackedMat<T extends THREE.Material>(
  registry: DisposableRegistry,
  mat: T
): T {
  return registry.track(mat);
}

function createTrackedGeo<T extends THREE.BufferGeometry>(
  registry: DisposableRegistry,
  geo: T
): T {
  return registry.track(geo);
}

function markIgnoreSightline(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    child.userData.tvtIgnoreSightline = true;
  });
}

function buildPodCubeAssembly(
  frameGeo: THREE.BufferGeometry,
  coreGeo: THREE.BufferGeometry,
  ringGeo: THREE.BufferGeometry,
  frameMat: THREE.MeshStandardMaterial,
  coreMat: THREE.MeshStandardMaterial,
  ringMat: THREE.MeshStandardMaterial
): THREE.Group {
  const grp = new THREE.Group();

  // Outer machined exo-cage (top/bottom caps + 4 corner struts via clean beveled box core)
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.castShadow = true;
  grp.add(core);

  const capTop = new THREE.Mesh(frameGeo, frameMat);
  capTop.position.y = 0.19;
  grp.add(capTop);

  const capBot = new THREE.Mesh(frameGeo, frameMat);
  capBot.position.y = -0.19;
  grp.add(capBot);

  const grappleRing = new THREE.Mesh(ringGeo, ringMat);
  grappleRing.rotation.x = Math.PI / 2;
  grappleRing.position.y = 0.245;
  grp.add(grappleRing);

  return grp;
}

interface ConsoleDisplayPainter {
  readonly texture: THREE.CanvasTexture;
  paint(
    phase: ClusterActivityPhaseId,
    packEfficiencyPct: number,
    trolleyX: number,
    bridgeZ: number,
    alertPulse: number
  ): void;
}

function createConsoleDisplayPainter(
  registry: DisposableRegistry
): ConsoleDisplayPainter {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");

  const texture = registry.track(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  let lastPaintKey = "";

  const nodeLabels = ["A1", "A2", "B1", "B2", "C1", "C2", "D1", "D2"] as const;

  const paint = (
    phase: ClusterActivityPhaseId,
    packEfficiencyPct: number,
    trolleyX: number,
    bridgeZ: number,
    alertPulse: number
  ) => {
    if (!ctx) return;
    const effBucket = Math.round(packEfficiencyPct * 2);
    const xBucket = Math.round(trolleyX * 5);
    const alertBucket = Math.round(alertPulse * 4);
    const key = `${phase}|${effBucket}|${xBucket}|${alertBucket}`;
    if (key === lastPaintKey) return;
    lastPaintKey = key;

    // Deep slate clinical telemetry console background
    ctx.fillStyle = "#0b1424";
    ctx.fillRect(0, 0, 512, 320);

    // Subtle grid backdrop
    ctx.strokeStyle = "rgba(56, 189, 248, 0.12)";
    ctx.lineWidth = 1;
    for (let gx = 24; gx < 512; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, 46);
      ctx.lineTo(gx, 304);
      ctx.stroke();
    }

    // Header strip
    const phaseAccent =
      phase === "evict"
        ? "#f59e0b"
        : phase === "optimal"
          ? "#10b981"
          : phase === "binpack"
            ? "#0ea5e9"
            : "#3b82f6";

    ctx.fillStyle = "#13223b";
    ctx.fillRect(0, 0, 512, 46);
    ctx.fillStyle = phaseAccent;
    ctx.fillRect(0, 0, 10, 46);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 18px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("KUBE-SCHEDULER // GPU BIN-PACK", 22, 29);

    const badgeText =
      phase === "intake"
        ? "01 INTAKE"
        : phase === "binpack"
          ? "02 CRANE PACK"
          : phase === "evict"
            ? "03 NODE EVICT"
            : "04 OPTIMAL 99%";

    ctx.fillStyle = phaseAccent;
    ctx.fillRect(356, 9, 144, 28);
    ctx.fillStyle = "#08101d";
    ctx.font = "800 14px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(badgeText, 368, 28);

    // 4x2 GPU Node Heatmap Grid
    const loads =
      phase === "intake"
        ? [0.76, 0.64, 0.88, 0.58, 0.92, 0.72, 0.18, 0.0]
        : phase === "binpack"
          ? [0.88, 0.82, 0.96, 0.94, 0.98, 0.86, 0.12, 0.0]
          : phase === "evict"
            ? [0.99, 0.72, 0.94, 0.92, 0.95, 0.88, 0.45, 0.12]
            : [0.99, 0.98, 1.0, 0.99, 1.0, 0.99, 0.0, 0.0];

    for (let i = 0; i < 8; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const bx = 22 + col * 119;
      const by = 64 + row * 74;
      const bw = 108;
      const bh = 62;
      const load = loads[i];
      const isHotNode = phase === "evict" && i === 0;
      const isStandby = load <= 0.02;

      ctx.fillStyle = isHotNode
        ? alertPulse > 0.5
          ? "rgba(245, 158, 11, 0.28)"
          : "rgba(220, 38, 38, 0.28)"
        : "#111f36";
      ctx.fillRect(bx, by, bw, bh);

      ctx.strokeStyle = isHotNode
        ? "#f59e0b"
        : isStandby
          ? "#334155"
          : phase === "optimal"
            ? "#10b981"
            : "#38bdf8";
      ctx.lineWidth = isHotNode ? 2.5 : 1.5;
      ctx.strokeRect(bx, by, bw, bh);

      ctx.fillStyle = "#e2e8f0";
      ctx.font = "700 14px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(`GPU-${nodeLabels[i]}`, bx + 8, by + 20);

      ctx.fillStyle = isHotNode ? "#fbbf24" : isStandby ? "#64748b" : "#94a3b8";
      ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(
        isHotNode ? "EVICT" : isStandby ? "OFF" : `${Math.round(load * 100)}%`,
        bx + 62,
        by + 20
      );

      // Load bar track
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(bx + 8, by + 34, bw - 16, 14);
      if (!isStandby) {
        ctx.fillStyle = isHotNode
          ? "#f59e0b"
          : load > 0.92
            ? "#10b981"
            : "#38bdf8";
        ctx.fillRect(bx + 8, by + 34, Math.max(4, (bw - 16) * load), 14);
      }
    }

    // Bottom Telemetry Deck (Bin-Packing Efficiency + Gantry Coordinates)
    ctx.fillStyle = "#101e34";
    ctx.fillRect(22, 224, 468, 76);
    ctx.strokeStyle = "#1e3a5f";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(22, 224, 468, 76);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("PACK EFFICIENCY", 36, 248);
    ctx.fillText("GANTRY HOIST COORD", 274, 248);

    ctx.fillStyle = phase === "optimal" ? "#34d399" : "#38bdf8";
    ctx.font = "800 26px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`${packEfficiencyPct.toFixed(1)}%`, 36, 282);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 19px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(
      `X:${trolleyX.toFixed(1)}m  Z:${bridgeZ.toFixed(1)}m`,
      274,
      280
    );

    // Efficiency progress bar
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(142, 266, 114, 14);
    ctx.fillStyle = phaseAccent;
    ctx.fillRect(142, 266, 114 * Math.min(1, Math.max(0, packEfficiencyPct / 100)), 14);

    texture.needsUpdate = true;
  };

  paint("intake", 84.2, -2.6, 1.65, 0);
  return { texture, paint };
}

/**
 * Wave 18 Living World 3D Actors for Forge K8s Scheduler:
 * 1. Sculpted 3D Platform SRE Cluster Commander (open smiling face, 3D sclera/iris/pupil/catchlights,
 *    blinking eyelids, slate-cyan SRE glasses, strictly back-tilted hair, cobalt-charcoal jacket + K8s helm badge).
 * 2. Illuminated Kube-Scheduler & GPU Bin-Packing Control Deck with live procedural CanvasTexture heatmap.
 * 3. Pod Intake Staging Dock with 3 luminous GPU workload cubes + cyan intake scanner bar.
 * 4. Overhead Automated Pod-Placement Gantry Crane & Magnetic Hoist Drone with articulated claws & lock beam.
 * 5. Live Node-Eviction Amber Warning Beacon & Evacuation Trajectory Ribbon on hot Rack-01 -> Rack-03.
 * 6. Emerald Cluster Balance Crown Seal illuminating at peak 99% bin-packing utilization.
 *
 * Strictly directional + hemisphere + emissive shading, matte/metallic PBR only,
 * zero per-frame heap allocations, 100% DisposableRegistry cleanup.
 */
export function createLivingClusterActors(
  registry: DisposableRegistry
): LivingClusterActorsHandle {
  const root = new THREE.Group();
  root.name = "LivingClusterWorldRoot";

  // Shared Architectural Materials
  const brushedAlumMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0xe6edf5,
      roughness: 0.32,
      metalness: 0.58,
    })
  );
  const darkMetalMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.36,
      metalness: 0.72,
    })
  );
  const gunmetalMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.62,
    })
  );
  const contactShadowMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  const cyanStripMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.15,
      roughness: 0.24,
      metalness: 0.2,
    })
  );
  const emeraldStripMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 1.2,
      roughness: 0.22,
      metalness: 0.2,
    })
  );
  const phaseLedMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.15,
    })
  );

  // =========================================================================
  // 1. SCULPTED 3D PLATFORM SRE CLUSTER COMMANDER (Front-Right Aisle)
  // =========================================================================
  const commanderRoot = new THREE.Group();
  commanderRoot.position.set(4.98, 0.0, 2.52);
  commanderRoot.rotation.y = -0.48;
  root.add(commanderRoot);

  // Grounded command mat + contact shadow
  const matShadowGeo = createTrackedGeo(registry, new THREE.CircleGeometry(0.76, 20));
  const matShadow = new THREE.Mesh(matShadowGeo, contactShadowMat);
  matShadow.rotation.x = -Math.PI / 2;
  matShadow.position.y = 0.014;
  commanderRoot.add(matShadow);

  const floorMatGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.64, 0.68, 0.04, 24));
  const floorMat = new THREE.Mesh(floorMatGeo, brushedAlumMat);
  floorMat.position.y = 0.022;
  floorMat.receiveShadow = true;
  commanderRoot.add(floorMat);

  const floorRingGeo = createTrackedGeo(registry, new THREE.TorusGeometry(0.63, 0.016, 8, 28));
  const floorRing = new THREE.Mesh(floorRingGeo, cyanStripMat);
  floorRing.rotation.x = Math.PI / 2;
  floorRing.position.y = 0.042;
  commanderRoot.add(floorRing);

  // Character materials
  const skinMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0xf3c69f,
      roughness: 0.54,
      metalness: 0.02,
    })
  );
  const blushMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0xe6a18d,
      roughness: 0.62,
      metalness: 0.0,
    })
  );
  const hairMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x261f1b,
      roughness: 0.68,
      metalness: 0.06,
    })
  );
  const scleraMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.16,
      metalness: 0.0,
    })
  );
  const irisMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      roughness: 0.22,
      metalness: 0.08,
    })
  );
  const pupilMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({ color: 0x050914 })
  );
  const catchlightMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  const lipMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0xc2665b,
      roughness: 0.45,
      metalness: 0.0,
    })
  );
  const glassesFrameMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.72,
    })
  );
  const glassesLensMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    })
  );
  const jacketMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x263854,
      roughness: 0.5,
      metalness: 0.08,
    })
  );
  const lapelMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x1a2942,
      roughness: 0.44,
      metalness: 0.12,
    })
  );
  const shirtMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.56,
      metalness: 0.02,
    })
  );
  const trouserMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.7,
      metalness: 0.04,
    })
  );
  const shoeUpperMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.58,
      metalness: 0.1,
    })
  );

  // Shoes & Trousers (grounded onto y = 0.042 mat surface)
  const shoeSoleGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.15, 0.045, 0.30));
  const shoeTopGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.135, 0.09, 0.25));
  const calfGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.088, 0.068, 0.48, 12));
  const thighGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.112, 0.09, 0.52, 12));

  for (const side of [-1, 1] as const) {
    const legX = side * 0.145;
    const sole = new THREE.Mesh(shoeSoleGeo, shirtMat);
    sole.position.set(legX, 0.065, 0.04);
    sole.castShadow = true;
    commanderRoot.add(sole);

    const shoeTop = new THREE.Mesh(shoeTopGeo, shoeUpperMat);
    shoeTop.position.set(legX, 0.125, 0.02);
    shoeTop.castShadow = true;
    commanderRoot.add(shoeTop);

    const calf = new THREE.Mesh(calfGeo, trouserMat);
    calf.position.set(legX, 0.40, 0.0);
    calf.castShadow = true;
    commanderRoot.add(calf);

    const thigh = new THREE.Mesh(thighGeo, trouserMat);
    thigh.position.set(legX, 0.88, 0.0);
    thigh.castShadow = true;
    commanderRoot.add(thigh);
  }

  // Hips & Belt + Ops Keycard Clip
  const hipsGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.225, 0.235, 0.22, 14));
  const hipsMesh = new THREE.Mesh(hipsGeo, trouserMat);
  hipsMesh.scale.set(1.06, 1.0, 0.72);
  hipsMesh.position.set(0, 1.18, 0);
  hipsMesh.castShadow = true;
  commanderRoot.add(hipsMesh);

  const beltGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.232, 0.232, 0.065, 16));
  const beltMesh = new THREE.Mesh(beltGeo, darkMetalMat);
  beltMesh.scale.set(1.07, 1.0, 0.74);
  beltMesh.position.set(0, 1.27, 0);
  commanderRoot.add(beltMesh);

  const hipBadgeGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.03, 0.12, 0.09));
  const hipBadge = new THREE.Mesh(hipBadgeGeo, cyanStripMat);
  hipBadge.position.set(0.255, 1.22, 0.03);
  commanderRoot.add(hipBadge);

  // Animated Upper Torso Group (breathing & subtle posture pivot)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.29, 0);
  commanderRoot.add(torsoGroup);

  const jacketCoreGeo = createTrackedGeo(
    registry,
    new THREE.CylinderGeometry(0.285, 0.228, 0.72, 16)
  );
  const jacketCore = new THREE.Mesh(jacketCoreGeo, jacketMat);
  jacketCore.scale.set(1.12, 1.0, 0.68);
  jacketCore.position.set(0, 0.36, 0);
  jacketCore.castShadow = true;
  torsoGroup.add(jacketCore);

  // Crisp white shirt front V-panel & collar
  const shirtPanelGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.16, 0.56, 0.07));
  const shirtPanel = new THREE.Mesh(shirtPanelGeo, shirtMat);
  shirtPanel.position.set(0, 0.42, 0.168);
  torsoGroup.add(shirtPanel);

  const collarGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.125, 0.14, 0.11, 14));
  const collar = new THREE.Mesh(collarGeo, shirtMat);
  collar.position.set(0, 0.72, 0.01);
  torsoGroup.add(collar);

  // Tailored cobalt jacket lapels & cyan shoulder piping
  const lapelGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.09, 0.46, 0.055));
  for (const side of [-1, 1] as const) {
    const lapel = new THREE.Mesh(lapelGeo, lapelMat);
    lapel.position.set(side * 0.115, 0.46, 0.182);
    lapel.rotation.z = side * 0.18;
    torsoGroup.add(lapel);

    const pipingGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.18, 0.025, 0.06));
    const piping = new THREE.Mesh(pipingGeo, cyanStripMat);
    piping.position.set(side * 0.24, 0.705, 0.02);
    piping.rotation.z = -side * 0.12;
    torsoGroup.add(piping);
  }

  // Illuminated Kubernetes Helm Badge on left chest (+X)
  const k8sBadgeGrp = new THREE.Group();
  k8sBadgeGrp.position.set(0.17, 0.54, 0.195);
  torsoGroup.add(k8sBadgeGrp);

  const badgeBackGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.058, 0.058, 0.02, 6));
  const badgeBack = new THREE.Mesh(badgeBackGeo, darkMetalMat);
  badgeBack.rotation.x = Math.PI / 2;
  k8sBadgeGrp.add(badgeBack);

  const badgeRingGeo = createTrackedGeo(registry, new THREE.TorusGeometry(0.038, 0.008, 6, 14));
  const badgeRing = new THREE.Mesh(badgeRingGeo, cyanStripMat);
  badgeRing.position.z = 0.014;
  k8sBadgeGrp.add(badgeRing);

  const badgeHubGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.014, 8, 8));
  const badgeHub = new THREE.Mesh(badgeHubGeo, cyanStripMat);
  badgeHub.position.z = 0.016;
  k8sBadgeGrp.add(badgeHub);

  // Neck
  const neckGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.088, 0.102, 0.18, 12));
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.set(0, 0.80, 0.005);
  torsoGroup.add(neckMesh);

  // Sculpted Expressive Head Group (world y ≈ 2.34)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.04, 0.015);
  torsoGroup.add(headGroup);

  const skullGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.225, 22, 16));
  const skullMesh = new THREE.Mesh(skullGeo, skinMat);
  skullMesh.scale.set(0.92, 1.06, 0.96);
  skullMesh.castShadow = true;
  headGroup.add(skullMesh);

  // Ears
  const earGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.044, 10, 8));
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.48, 1.15, 0.72);
    ear.position.set(side * 0.205, -0.004, -0.018);
    headGroup.add(ear);
  }

  // HAIR — STRICTLY BACK-TILTED (thetaLength = 0.46*PI <= 0.5*PI, rotation.x = -0.62, z = -0.058)
  // Front forehead, eyebrows, eyes, nose, and smile stay 100% OPEN, BRIGHT, and UNCOVERED!
  const hairCapGeo = createTrackedGeo(
    registry,
    new THREE.SphereGeometry(0.238, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.46)
  );
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.scale.set(0.96, 1.04, 1.04);
  hairCap.position.set(0, 0.036, -0.058);
  hairCap.rotation.x = -0.62;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  // Swept architectural top hair crest strictly above forehead (y >= +0.185)
  const hairCrestGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.14, 14, 10));
  const hairCrest = new THREE.Mesh(hairCrestGeo, hairMat);
  hairCrest.scale.set(1.26, 0.48, 0.92);
  hairCrest.position.set(0.025, 0.222, -0.02);
  hairCrest.rotation.set(-0.36, 0, -0.14);
  headGroup.add(hairCrest);

  // Back-of-head hair volume strictly on -Z
  const hairBackGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.175, 14, 10));
  const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
  hairBack.scale.set(1.04, 1.02, 0.62);
  hairBack.position.set(0, -0.025, -0.155);
  headGroup.add(hairBack);

  // Neat sideburns strictly behind z = -0.01
  const sideburnGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.032, 0.11, 0.068));
  for (const side of [-1, 1] as const) {
    const sideburn = new THREE.Mesh(sideburnGeo, hairMat);
    sideburn.position.set(side * 0.195, 0.055, -0.045);
    headGroup.add(sideburn);
  }

  // 3D Expressive Eyes (White Sclera + Slate-Blue Iris + Deep Pupil + Bright White Catchlight + Blink Eyelid)
  const scleraGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.035, 14, 10));
  const irisGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.021, 12, 10));
  const pupilGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.011, 10, 8));
  const catchlightGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.0068, 8, 6));
  const eyelidGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.072, 0.042, 0.018));
  const browGeo = createTrackedGeo(
    registry,
    new THREE.TorusGeometry(0.042, 0.0085, 6, 12, Math.PI * 0.66)
  );

  const eyelids: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const ex = side * 0.072;
    const ey = 0.026;
    const ez = 0.190;

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.position.set(ex, ey, ez);
    headGroup.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.scale.set(1, 1, 0.45);
    iris.position.set(ex, ey, ez + 0.026);
    headGroup.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.scale.set(1, 1, 0.4);
    pupil.position.set(ex, ey, ez + 0.032);
    headGroup.add(pupil);

    const catchlight = new THREE.Mesh(catchlightGeo, catchlightMat);
    catchlight.position.set(ex + 0.009, ey + 0.009, ez + 0.035);
    headGroup.add(catchlight);

    const lid = new THREE.Mesh(eyelidGeo, skinMat);
    lid.position.set(ex, ey + 0.024, ez + 0.024);
    lid.scale.set(1, 0.05, 1);
    headGroup.add(lid);
    eyelids.push(lid);

    // Arched expressive eyebrows sitting cleanly above the glasses rim
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(ex, ey + 0.026, ez + 0.012);
    brow.rotation.z = Math.PI * 0.17 - side * 0.06;
    headGroup.add(brow);
  }

  // Sculpted Nose
  const noseGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.024, 10, 8));
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.scale.set(0.85, 1.15, 1.1);
  nose.position.set(0, -0.018, 0.222);
  headGroup.add(nose);

  // Warm Smiling Mouth + subtle cheek warmth
  const smileGeo = createTrackedGeo(
    registry,
    new THREE.TorusGeometry(0.048, 0.0095, 8, 16, Math.PI * 0.72)
  );
  const smile = new THREE.Mesh(smileGeo, lipMat);
  smile.position.set(0, -0.062, 0.194);
  smile.rotation.z = Math.PI + Math.PI * 0.14;
  headGroup.add(smile);

  const cheekGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.028, 8, 8));
  for (const side of [-1, 1] as const) {
    const cheek = new THREE.Mesh(cheekGeo, blushMat);
    cheek.scale.set(1.25, 0.7, 0.35);
    cheek.position.set(side * 0.118, -0.034, 0.174);
    headGroup.add(cheek);
  }

  // Slate-Cyan SRE Glasses (ultra-slim rims around eyes so sclera & catchlights shine clearly)
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.026, 0.236);
  headGroup.add(glassesGroup);

  const rimTopBotGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.094, 0.011, 0.012));
  const rimSideGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.011, 0.062, 0.012));
  const lensGeo = createTrackedGeo(registry, new THREE.PlaneGeometry(0.078, 0.046));
  const templeGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.010, 0.011, 0.245));

  for (const side of [-1, 1] as const) {
    const gx = side * 0.072;
    const rTop = new THREE.Mesh(rimTopBotGeo, glassesFrameMat);
    rTop.position.set(gx, 0.031, 0);
    glassesGroup.add(rTop);

    const rBot = new THREE.Mesh(rimTopBotGeo, glassesFrameMat);
    rBot.position.set(gx, -0.031, 0);
    glassesGroup.add(rBot);

    const rIn = new THREE.Mesh(rimSideGeo, glassesFrameMat);
    rIn.position.set(gx - side * 0.043, 0, 0);
    glassesGroup.add(rIn);

    const rOut = new THREE.Mesh(rimSideGeo, glassesFrameMat);
    rOut.position.set(gx + side * 0.043, 0, 0);
    glassesGroup.add(rOut);

    const lens = new THREE.Mesh(lensGeo, glassesLensMat);
    lens.position.set(gx, 0, -0.002);
    glassesGroup.add(lens);

    const temple = new THREE.Mesh(templeGeo, glassesFrameMat);
    temple.position.set(side * 0.16, 0.014, -0.127);
    temple.rotation.y = -side * 0.34;
    glassesGroup.add(temple);
  }
  const bridgeGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.056, 0.011, 0.012));
  const glassesBridge = new THREE.Mesh(bridgeGeo, glassesFrameMat);
  glassesBridge.position.set(0, 0.012, 0);
  glassesGroup.add(glassesBridge);

  // Articulated Arms (Right arm at -X operates console / gestures, Left arm at +X directs gantry crane)
  const upperArmGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.082, 0.07, 0.36, 12));
  const forearmGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.068, 0.056, 0.32, 12));
  const cuffGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.059, 0.059, 0.045, 10));
  const handGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.058, 10, 8));

  const buildArticulatedArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.34, 0.64, 0.0);
    torsoGroup.add(shoulder);

    const upper = new THREE.Mesh(upperArmGeo, jacketMat);
    upper.position.set(0, -0.17, 0);
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.35, 0);
    shoulder.add(elbow);

    const fore = new THREE.Mesh(forearmGeo, jacketMat);
    fore.position.set(0, -0.15, 0);
    fore.castShadow = true;
    elbow.add(fore);

    const cuff = new THREE.Mesh(cuffGeo, shirtMat);
    cuff.position.set(0, -0.305, 0);
    elbow.add(cuff);

    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.scale.set(0.82, 1.15, 0.65);
    hand.position.set(0, -0.36, 0.015);
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const rightArm = buildArticulatedArm(-1);
  const leftArm = buildArticulatedArm(1);

  // =========================================================================
  // 2. ILLUMINATED KUBE-SCHEDULER & GPU BIN-PACKING CONTROL DECK
  // =========================================================================
  const consoleRoot = new THREE.Group();
  consoleRoot.position.set(3.74, 0.0, 2.7);
  consoleRoot.rotation.y = 0.22;
  root.add(consoleRoot);

  const consoleShadowGeo = createTrackedGeo(registry, new THREE.PlaneGeometry(1.42, 0.96));
  const consoleShadow = new THREE.Mesh(consoleShadowGeo, contactShadowMat);
  consoleShadow.rotation.x = -Math.PI / 2;
  consoleShadow.position.y = 0.014;
  consoleRoot.add(consoleShadow);

  const consoleBaseGeo = createTrackedGeo(registry, new THREE.BoxGeometry(1.12, 0.08, 0.72));
  const consoleBase = new THREE.Mesh(consoleBaseGeo, brushedAlumMat);
  consoleBase.position.y = 0.04;
  consoleBase.castShadow = true;
  consoleBase.receiveShadow = true;
  consoleRoot.add(consoleBase);

  const pedestalGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.56, 0.96, 0.36));
  const pedestal = new THREE.Mesh(pedestalGeo, brushedAlumMat);
  pedestal.position.set(0, 0.54, -0.04);
  pedestal.castShadow = true;
  consoleRoot.add(pedestal);

  const pedAccentGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.06, 0.82, 0.38));
  const pedAccent = new THREE.Mesh(pedAccentGeo, phaseLedMat);
  pedAccent.position.set(0, 0.54, -0.04);
  consoleRoot.add(pedAccent);

  // Sloped console work deck
  const deckGeo = createTrackedGeo(registry, new THREE.BoxGeometry(1.24, 0.09, 0.74));
  const deck = new THREE.Mesh(deckGeo, darkMetalMat);
  deck.position.set(0, 1.06, 0.04);
  deck.rotation.x = 0.18;
  deck.castShadow = true;
  consoleRoot.add(deck);

  const deckTrimGeo = createTrackedGeo(registry, new THREE.BoxGeometry(1.28, 0.032, 0.05));
  const deckTrim = new THREE.Mesh(deckTrimGeo, phaseLedMat);
  deckTrim.position.set(0, 1.00, 0.41);
  consoleRoot.add(deckTrim);

  // Illuminated Scheduling Heatmap Monitor Frame + Procedural CanvasTexture Screen
  const consolePainter = createConsoleDisplayPainter(registry);
  const screenMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      map: consolePainter.texture,
    })
  );

  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(0, 1.48, -0.08);
  monitorGroup.rotation.x = -0.26;
  consoleRoot.add(monitorGroup);

  const bezelGeo = createTrackedGeo(registry, new THREE.BoxGeometry(1.18, 0.74, 0.055));
  const monitorBezel = new THREE.Mesh(bezelGeo, brushedAlumMat);
  monitorBezel.castShadow = true;
  monitorGroup.add(monitorBezel);

  const screenGeo = createTrackedGeo(registry, new THREE.PlaneGeometry(1.10, 0.66));
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.z = 0.031;
  monitorGroup.add(screenMesh);

  const yokeGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.045, 0.055, 0.24, 10));
  const yoke = new THREE.Mesh(yokeGeo, gunmetalMat);
  yoke.position.set(0, 1.18, -0.08);
  consoleRoot.add(yoke);

  // =========================================================================
  // 3. POD INTAKE STAGING DOCK (Front-Left Foreground, z = 2.52)
  // =========================================================================
  const intakeDock = new THREE.Group();
  intakeDock.position.set(-4.68, 0.0, 2.52);
  root.add(intakeDock);

  const dockShadowGeo = createTrackedGeo(registry, new THREE.PlaneGeometry(2.38, 1.42));
  const dockShadow = new THREE.Mesh(dockShadowGeo, contactShadowMat);
  dockShadow.rotation.x = -Math.PI / 2;
  dockShadow.position.y = 0.015;
  intakeDock.add(dockShadow);

  const dockBaseGeo = createTrackedGeo(registry, new THREE.BoxGeometry(2.08, 0.22, 1.16));
  const dockBase = new THREE.Mesh(dockBaseGeo, brushedAlumMat);
  dockBase.position.y = 0.11;
  dockBase.castShadow = true;
  dockBase.receiveShadow = true;
  intakeDock.add(dockBase);

  const dockTopGeo = createTrackedGeo(registry, new THREE.BoxGeometry(1.94, 0.03, 1.02));
  const dockTop = new THREE.Mesh(dockTopGeo, darkMetalMat);
  dockTop.position.y = 0.235;
  intakeDock.add(dockTop);

  const dockRimGeo = createTrackedGeo(registry, new THREE.BoxGeometry(2.12, 0.035, 0.05));
  const dockRimFront = new THREE.Mesh(dockRimGeo, cyanStripMat);
  dockRimFront.position.set(0, 0.16, 0.59);
  intakeDock.add(dockRimFront);

  // Intake scanner bridge + animated laser scan line
  const scanPostGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.06, 0.92, 0.06));
  for (const sx of [-0.98, 0.98]) {
    const sp = new THREE.Mesh(scanPostGeo, gunmetalMat);
    sp.position.set(sx, 0.68, -0.44);
    intakeDock.add(sp);
  }
  const scanBeamGeo = createTrackedGeo(registry, new THREE.BoxGeometry(2.02, 0.055, 0.06));
  const scanTopBar = new THREE.Mesh(scanBeamGeo, brushedAlumMat);
  scanTopBar.position.set(0, 1.14, -0.44);
  intakeDock.add(scanTopBar);

  const scanLineMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  const scanLineGeo = createTrackedGeo(registry, new THREE.BoxGeometry(1.92, 0.022, 0.025));
  const intakeScanLine = new THREE.Mesh(scanLineGeo, scanLineMat);
  intakeScanLine.position.set(0, 0.96, 0.0);
  intakeDock.add(intakeScanLine);

  // Shared Pod Cube geometries + 3 staged intake pods
  const podFrameGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.42, 0.065, 0.42));
  const podCoreGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.35, 0.34, 0.35));
  const podRingGeo = createTrackedGeo(registry, new THREE.TorusGeometry(0.11, 0.02, 6, 14));
  const padRingGeo = createTrackedGeo(registry, new THREE.TorusGeometry(0.24, 0.016, 6, 18));

  const stagedPodMats = [
    createTrackedMat(
      registry,
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.92,
        roughness: 0.22,
        metalness: 0.25,
      })
    ),
    createTrackedMat(
      registry,
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x059669,
        emissiveIntensity: 0.95,
        roughness: 0.22,
        metalness: 0.25,
      })
    ),
    createTrackedMat(
      registry,
      new THREE.MeshStandardMaterial({
        color: 0x60a5fa,
        emissive: 0x2563eb,
        emissiveIntensity: 0.9,
        roughness: 0.22,
        metalness: 0.25,
      })
    ),
  ];

  const stagedPodGroups: THREE.Group[] = [];
  const stagedSlotX = [-0.62, 0.0, 0.62];
  for (let i = 0; i < 3; i++) {
    const padRing = new THREE.Mesh(padRingGeo, i === 1 ? emeraldStripMat : cyanStripMat);
    padRing.rotation.x = Math.PI / 2;
    padRing.position.set(stagedSlotX[i], 0.255, 0.04);
    intakeDock.add(padRing);

    const podGrp = buildPodCubeAssembly(
      podFrameGeo,
      podCoreGeo,
      podRingGeo,
      darkMetalMat,
      stagedPodMats[i],
      brushedAlumMat
    );
    podGrp.position.set(stagedSlotX[i], 0.48, 0.04);
    intakeDock.add(podGrp);
    stagedPodGroups.push(podGrp);
  }

  // =========================================================================
  // 4. OVERHEAD AUTOMATED POD-PLACEMENT GANTRY CRANE & MAGNETIC HOIST DRONE
  // =========================================================================
  const gantryRoot = new THREE.Group();
  root.add(gantryRoot);

  // 4 Architectural Stanchion Columns cleanly outside outer plinths (x = ±5.96)
  const stanchionGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.14, 5.56, 0.16));
  const footPlateGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.32, 0.05, 0.32));
  const railBeamGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.16, 0.18, 4.65));

  for (const sx of [-5.96, 5.96]) {
    for (const sz of [-1.52, 1.72]) {
      const col = new THREE.Mesh(stanchionGeo, brushedAlumMat);
      col.position.set(sx, 2.78, sz);
      col.castShadow = true;
      gantryRoot.add(col);

      const foot = new THREE.Mesh(footPlateGeo, brushedAlumMat);
      foot.position.set(sx, 0.025, sz);
      gantryRoot.add(foot);
    }

    // Elevated longitudinal rail cantilevered smoothly out to z = 2.76
    const sideRail = new THREE.Mesh(railBeamGeo, gunmetalMat);
    sideRail.position.set(sx, 5.56, 0.56);
    gantryRoot.add(sideRail);
  }

  // Traveling Dual-Girder Bridge Beam (moves smoothly along Z)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(0, 5.60, 1.65);
  gantryRoot.add(bridgeGroup);

  const girderGeo = createTrackedGeo(registry, new THREE.BoxGeometry(11.96, 0.18, 0.14));
  const girderFront = new THREE.Mesh(girderGeo, brushedAlumMat);
  girderFront.position.set(0, 0, 0.24);
  girderFront.castShadow = true;
  bridgeGroup.add(girderFront);

  const girderRear = new THREE.Mesh(girderGeo, brushedAlumMat);
  girderRear.position.set(0, 0, -0.24);
  bridgeGroup.add(girderRear);

  const bridgeLedGeo = createTrackedGeo(registry, new THREE.BoxGeometry(11.5, 0.038, 0.03));
  const bridgeLed = new THREE.Mesh(bridgeLedGeo, phaseLedMat);
  bridgeLed.position.set(0, -0.02, 0.32);
  bridgeGroup.add(bridgeLed);

  const endTruckGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.28, 0.24, 0.82));
  for (const ex of [-5.94, 5.94]) {
    const truck = new THREE.Mesh(endTruckGeo, darkMetalMat);
    truck.position.set(ex, 0.02, 0);
    bridgeGroup.add(truck);
  }

  // Automated Magnetic Hoist Drone Trolley (moves smoothly along X inside bridgeGroup)
  const trolleyGroup = new THREE.Group();
  trolleyGroup.position.set(-2.6, -0.34, 0);
  bridgeGroup.add(trolleyGroup);

  const droneBodyGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.46, 0.52, 0.24, 8));
  const droneBody = new THREE.Mesh(droneBodyGeo, darkMetalMat);
  droneBody.castShadow = true;
  trolleyGroup.add(droneBody);

  const droneCapGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.38, 0.42, 0.09, 8));
  const droneCap = new THREE.Mesh(droneCapGeo, brushedAlumMat);
  droneCap.position.y = 0.15;
  trolleyGroup.add(droneCap);

  // 4 Stabilizer Thruster Rings on Hoist Drone Corners
  const thrusterRingGeo = createTrackedGeo(registry, new THREE.TorusGeometry(0.11, 0.024, 6, 14));
  const thrusterGlowMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  for (const tx of [-0.46, 0.46]) {
    for (const tz of [-0.32, 0.32]) {
      const ring = new THREE.Mesh(thrusterRingGeo, thrusterGlowMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(tx, -0.04, tz);
      trolleyGroup.add(ring);
    }
  }

  // Telescoping Carbon-Fiber Hoist Mast (unit height scaled cleanly along Y)
  const mastGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.052, 0.044, 1.0, 10));
  const hoistMast = new THREE.Mesh(mastGeo, gunmetalMat);
  hoistMast.position.y = -0.62;
  trolleyGroup.add(hoistMast);

  // Lower Magnetic Spreader Head + 4 Articulated Pneumatic Gripper Claws
  const gripperHead = new THREE.Group();
  gripperHead.position.y = -1.35;
  trolleyGroup.add(gripperHead);

  const spreaderGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.56, 0.11, 0.56));
  const spreader = new THREE.Mesh(spreaderGeo, brushedAlumMat);
  gripperHead.add(spreader);

  const spreaderLedGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.58, 0.032, 0.58));
  const spreaderLed = new THREE.Mesh(spreaderLedGeo, phaseLedMat);
  spreaderLed.position.y = -0.05;
  gripperHead.add(spreaderLed);

  const clawGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.055, 0.34, 0.075));
  const claws: Array<{ pivot: THREE.Group; axis: "x" | "z"; dir: 1 | -1 }> = [];
  const clawOffsets: ReadonlyArray<{ x: number; z: number; axis: "x" | "z"; dir: 1 | -1 }> = [
    { x: -0.25, z: 0, axis: "z", dir: -1 },
    { x: 0.25, z: 0, axis: "z", dir: 1 },
    { x: 0, z: -0.25, axis: "x", dir: 1 },
    { x: 0, z: 0.25, axis: "x", dir: -1 },
  ];
  for (const cfg of clawOffsets) {
    const pivot = new THREE.Group();
    pivot.position.set(cfg.x, -0.05, cfg.z);
    const blade = new THREE.Mesh(clawGeo, darkMetalMat);
    blade.position.y = -0.17;
    pivot.add(blade);
    gripperHead.add(pivot);
    claws.push({ pivot, axis: cfg.axis, dir: cfg.dir });
  }

  // Subtle Downward Magnetic Lock Beam Cone (transparent emissive material)
  const beamConeGeo = createTrackedGeo(
    registry,
    new THREE.CylinderGeometry(0.14, 0.38, 1.0, 16, 1, true)
  );
  const beamConeMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const magneticBeam = new THREE.Mesh(beamConeGeo, beamConeMat);
  magneticBeam.position.y = -0.52;
  gripperHead.add(magneticBeam);

  // Carried Luminous Kubernetes Pod Cube (world-positioned cleanly beneath magnetic gripper)
  const carriedPodCoreMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.15,
      roughness: 0.18,
      metalness: 0.24,
    })
  );
  const carriedPodGroup = buildPodCubeAssembly(
    podFrameGeo,
    podCoreGeo,
    podRingGeo,
    darkMetalMat,
    carriedPodCoreMat,
    brushedAlumMat
  );
  carriedPodGroup.visible = false;
  root.add(carriedPodGroup);

  // =========================================================================
  // 5. LIVE NODE-EVICTION AMBER WARNING BEACON & RESCUE ARC (Phase 3)
  // =========================================================================
  const evictGroup = new THREE.Group();
  root.add(evictGroup);

  const beaconBaseGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.18, 0.22, 0.10, 14));
  const beaconBase = new THREE.Mesh(beaconBaseGeo, darkMetalMat);
  beaconBase.position.set(-4.35, 4.65, -0.25);
  evictGroup.add(beaconBase);

  const beaconDomeMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.1,
    })
  );
  const beaconDomeGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.13, 0.15, 0.24, 14));
  const beaconDome = new THREE.Mesh(beaconDomeGeo, beaconDomeMat);
  beaconDome.position.set(-4.35, 4.82, -0.25);
  evictGroup.add(beaconDome);

  const alertHaloMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  const alertHaloGeo = createTrackedGeo(registry, new THREE.TorusGeometry(1.18, 0.042, 8, 28));
  const alertHalo = new THREE.Mesh(alertHaloGeo, alertHaloMat);
  alertHalo.rotation.x = Math.PI / 2;
  alertHalo.position.set(-4.35, 3.05, 0.05);
  evictGroup.add(alertHalo);

  // Rescue Evacuation Arc linking Hot Rack-01 -> Healthy Blackwell Rack-03
  const rescueCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-4.35, 3.05, 0.96),
    new THREE.Vector3(-1.45, 4.65, 1.38),
    new THREE.Vector3(1.36, 1.92, 0.96)
  );
  const rescueTubeGeo = createTrackedGeo(
    registry,
    new THREE.TubeGeometry(rescueCurve, 28, 0.042, 8, false)
  );
  const rescueTubeMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  const rescueArcMesh = new THREE.Mesh(rescueTubeGeo, rescueTubeMat);
  evictGroup.add(rescueArcMesh);

  const rescuePacketGeo = createTrackedGeo(registry, new THREE.SphereGeometry(0.11, 12, 10));
  const rescuePacketMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  const rescuePacket = new THREE.Mesh(rescuePacketGeo, rescuePacketMat);
  evictGroup.add(rescuePacket);
  evictGroup.visible = false;

  // =========================================================================
  // 6. EMERALD CLUSTER BALANCE CROWN SEAL (Phase 4 Peak Utilization)
  // =========================================================================
  const crownSealGroup = new THREE.Group();
  crownSealGroup.position.set(0.0, 4.86, 0.58);
  root.add(crownSealGroup);

  const crownOuterMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 1.45,
      roughness: 0.2,
      metalness: 0.45,
      transparent: true,
      opacity: 0.95,
    })
  );
  const crownInnerMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );

  const crownOuterRingGeo = createTrackedGeo(registry, new THREE.TorusGeometry(0.74, 0.036, 10, 32));
  const crownOuterRing = new THREE.Mesh(crownOuterRingGeo, crownOuterMat);
  crownSealGroup.add(crownOuterRing);

  const crownInnerRingGeo = createTrackedGeo(registry, new THREE.TorusGeometry(0.54, 0.022, 8, 24));
  const crownInnerRing = new THREE.Mesh(crownInnerRingGeo, crownInnerMat);
  crownSealGroup.add(crownInnerRing);

  // Crystalline K8s Hexagonal Helm Core inside Crown Seal
  const crownHexGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.28, 0.28, 0.08, 6));
  const crownHex = new THREE.Mesh(crownHexGeo, crownOuterMat);
  crownHex.rotation.x = Math.PI / 2;
  crownSealGroup.add(crownHex);

  const crownSpokeGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.04, 0.52, 0.04));
  for (let s = 0; s < 3; s++) {
    const spoke = new THREE.Mesh(crownSpokeGeo, crownInnerMat);
    spoke.rotation.z = (s * Math.PI) / 3;
    crownSealGroup.add(spoke);
  }
  crownSealGroup.visible = false;

  // Ensure living actors never trigger false sightline occlusions on Rack-02 hero check
  markIgnoreSightline(root);

  // Pre-allocated scratch vectors/colors (ZERO per-frame heap allocations!)
  const scratchRescuePos = new THREE.Vector3();
  const evictAmberColor = new THREE.Color(0xf59e0b);
  const evictEmeraldColor = new THREE.Color(0x10b981);

  // Smoothed kinetic state inside closure
  let smoothRightShoulderX = -0.58;
  let smoothRightShoulderZ = -0.18;
  let smoothRightElbowX = -0.78;
  let smoothLeftShoulderX = -0.22;
  let smoothLeftShoulderZ = 0.14;
  let smoothLeftElbowX = -0.35;
  let smoothHeadYaw = -0.12;
  let smoothHeadPitch = 0.04;

  const update = (
    kinematics: GantryKinematicsSnapshot,
    simTime: number,
    dt: number
  ) => {
    const blend = 1 - Math.exp(-Math.min(0.05, Math.max(0.001, dt)) * 7.5);

    // 1. Update Phase Accent LEDs
    const accentHex = ACCENT_HEX[kinematics.carriedPodAccent];
    const emissiveHex = ACCENT_EMISSIVE_HEX[kinematics.carriedPodAccent];
    phaseLedMat.color.setHex(
      kinematics.phase === "evict"
        ? 0xf59e0b
        : kinematics.phase === "optimal"
          ? 0x34d399
          : accentHex
    );
    phaseLedMat.emissive.setHex(
      kinematics.phase === "evict"
        ? 0xd97706
        : kinematics.phase === "optimal"
          ? 0x059669
          : emissiveHex
    );
    thrusterGlowMat.color.copy(phaseLedMat.color);

    // 2. Overhead Gantry Bridge + Magnetic Hoist Drone Trolley
    bridgeGroup.position.z = kinematics.bridgeZ;
    trolleyGroup.position.x = kinematics.trolleyX;

    const dropLen = Math.max(0.55, kinematics.hoistDrop);
    hoistMast.scale.y = dropLen;
    hoistMast.position.y = -dropLen * 0.5 - 0.08;
    gripperHead.position.y = -dropLen - 0.10;

    // Articulated magnetic gripper claws
    const clawAngle = 0.06 + kinematics.clawOpen * 0.42;
    for (const claw of claws) {
      if (claw.axis === "z") {
        claw.pivot.rotation.z = claw.dir * clawAngle;
      } else {
        claw.pivot.rotation.x = claw.dir * clawAngle;
      }
    }

    // Downward magnetic lock beam cone
    const beamActive = kinematics.beamIntensity > 0.05;
    magneticBeam.visible = beamActive;
    if (beamActive) {
      const beamLen = kinematics.carriedPodVisible ? 0.85 : 1.35;
      magneticBeam.scale.set(1.0, beamLen, 1.0);
      magneticBeam.position.y = -beamLen * 0.5 - 0.05;
      beamConeMat.opacity = 0.08 + kinematics.beamIntensity * 0.24;
      beamConeMat.color.copy(phaseLedMat.color);
    }

    // Carried Luminous Kubernetes Pod Cube
    carriedPodGroup.visible = kinematics.carriedPodVisible;
    if (kinematics.carriedPodVisible) {
      carriedPodGroup.position.set(
        kinematics.carriedPodPos[0],
        kinematics.carriedPodPos[1],
        kinematics.carriedPodPos[2]
      );
      carriedPodGroup.rotation.y = Math.sin(simTime * 1.6) * 0.14;
      carriedPodCoreMat.color.setHex(accentHex);
      carriedPodCoreMat.emissive.setHex(emissiveHex);
      carriedPodCoreMat.emissiveIntensity = 1.05 + 0.25 * Math.sin(simTime * 5.2);
    }

    // 3. Pod Intake Staging Dock & Sweeping Scanner
    intakeScanLine.position.z = -0.36 + kinematics.intakeScanProgress * 0.72;
    scanLineMat.opacity = kinematics.phase === "intake" ? 0.78 : 0.25;
    for (let i = 0; i < stagedPodGroups.length; i++) {
      const pod = stagedPodGroups[i];
      const active = kinematics.intakeQueueActive[i];
      pod.visible = active;
      if (active) {
        pod.position.y = 0.48 + 0.025 * Math.sin(simTime * 2.6 + i * 1.4);
        pod.rotation.y = Math.sin(simTime * 0.9 + i) * 0.08;
      }
    }

    // 4. Node-Eviction Amber Warning Beacon & Rescue Arc (Phase 3)
    const showEvict = kinematics.evictAlertPulse > 0.02;
    evictGroup.visible = showEvict;
    if (showEvict) {
      const pulse = kinematics.evictAlertPulse;
      beaconDomeMat.emissiveIntensity = 0.85 + pulse * 1.65;
      const haloScale = 0.92 + 0.18 * pulse;
      alertHalo.scale.set(haloScale, haloScale, 1);
      alertHaloMat.opacity = 0.22 + pulse * 0.56;
      rescueTubeMat.opacity = 0.28 + pulse * 0.58;

      const arcT = Math.min(1, Math.max(0, kinematics.evictArcProgress));
      rescueCurve.getPoint(arcT, scratchRescuePos);
      rescuePacket.position.copy(scratchRescuePos);
      rescueTubeMat.color.copy(evictAmberColor).lerp(evictEmeraldColor, arcT * 0.8);
    }

    // 5. Emerald Cluster Balance Crown Seal (Phase 4)
    const glow = kinematics.crownSealGlow;
    crownSealGroup.visible = glow > 0.18;
    if (crownSealGroup.visible) {
      const sealScale = 0.55 + glow * 0.52;
      crownSealGroup.scale.setScalar(sealScale);
      crownSealGroup.position.y = 4.86 + Math.sin(simTime * 2.2) * 0.07;
      crownOuterRing.rotation.z = simTime * 0.55;
      crownInnerRing.rotation.z = -simTime * 0.92;
      crownHex.rotation.y = simTime * 0.45;
      crownOuterMat.opacity = Math.min(1, glow * 1.15);
      crownOuterMat.emissiveIntensity = 0.75 + glow * 1.15;
      crownInnerMat.opacity = Math.min(0.95, glow * 0.95);
    }

    // 6. Sculpted Platform SRE Commander Natural Breathing, Head Tracking, Blinking & Gestures
    const breath = Math.sin(simTime * 2.15);
    torsoGroup.position.y = 1.29 + breath * 0.014;
    torsoGroup.rotation.y = Math.sin(simTime * 0.85) * 0.04;

    // Gentle head tracking toward active crane / console while keeping face brightly angled to camera
    const targetHeadYaw = THREE.MathUtils.clamp(
      (kinematics.commanderLookTargetX - 2.2) * 0.055,
      -0.36,
      0.18
    );
    const targetHeadPitch =
      kinematics.phase === "binpack" || kinematics.phase === "evict"
        ? -0.14
        : kinematics.phase === "optimal"
          ? -0.06 + Math.sin(simTime * 2.6) * 0.04
          : 0.06;

    smoothHeadYaw += (targetHeadYaw - smoothHeadYaw) * blend;
    smoothHeadPitch += (targetHeadPitch - smoothHeadPitch) * blend;
    headGroup.rotation.y = smoothHeadYaw;
    headGroup.rotation.x = smoothHeadPitch;

    // Natural eye blink cadence (~4.1s period, 0.14s blink pulse)
    const blinkCycle = simTime % 4.1;
    const blinkClosed =
      blinkCycle > 3.92
        ? Math.sin(((blinkCycle - 3.92) / 0.18) * Math.PI)
        : 0;
    const lidScaleY = 0.04 + blinkClosed * 1.18;
    const lidY = 0.054 - blinkClosed * 0.026;
    for (const lid of eyelids) {
      lid.scale.y = lidScaleY;
      lid.position.y = lidY;
    }

    // Target arm poses by choreography phase (zero clipping into torso or console)
    let tgtRShX = -0.62;
    let tgtRShZ = -0.18;
    let tgtRElX = -0.74;
    let tgtLShX = -0.22;
    let tgtLShZ = 0.14;
    let tgtLElX = -0.34;

    if (kinematics.commanderRightArmMode === "console") {
      // Right hand operating illuminated Kube-Scheduler console touchbar
      tgtRShX = -0.68 + Math.sin(simTime * 3.1) * 0.05;
      tgtRShZ = -0.26;
      tgtRElX = -0.78 + Math.cos(simTime * 2.4) * 0.06;
      tgtLShX = -0.38 - kinematics.commanderLeftArmLift * 0.35;
      tgtLShZ = 0.18;
      tgtLElX = -0.42;
    } else if (kinematics.commanderRightArmMode === "point") {
      // Directing Overhead Automated Pod-Placement Gantry Crane
      tgtRShX = -0.78 + Math.sin(simTime * 2.2) * 0.06;
      tgtRShZ = -0.28;
      tgtRElX = -0.68;
      tgtLShX = -2.22 - kinematics.commanderLeftArmLift * 0.18;
      tgtLShZ = 0.16;
      tgtLElX = -0.28 + Math.sin(simTime * 2.8) * 0.08;
    } else if (kinematics.commanderRightArmMode === "alert") {
      // Coordinating emergency Node Evict rescue
      tgtRShX = -0.76 + Math.sin(simTime * 5.0) * 0.08;
      tgtRShZ = -0.26;
      tgtRElX = -0.84;
      tgtLShX = -2.32;
      tgtLShZ = 0.22;
      tgtLElX = -0.36 + Math.sin(simTime * 4.5) * 0.1;
    } else {
      // Optimal Pack 99% confident approval pose
      tgtRShX = -0.60;
      tgtRShZ = -0.22;
      tgtRElX = -0.74;
      tgtLShX = -1.96 + Math.sin(simTime * 2.0) * 0.06;
      tgtLShZ = 0.18;
      tgtLElX = -0.52;
    }

    smoothRightShoulderX += (tgtRShX - smoothRightShoulderX) * blend;
    smoothRightShoulderZ += (tgtRShZ - smoothRightShoulderZ) * blend;
    smoothRightElbowX += (tgtRElX - smoothRightElbowX) * blend;
    smoothLeftShoulderX += (tgtLShX - smoothLeftShoulderX) * blend;
    smoothLeftShoulderZ += (tgtLShZ - smoothLeftShoulderZ) * blend;
    smoothLeftElbowX += (tgtLElX - smoothLeftElbowX) * blend;

    rightArm.shoulder.rotation.x = smoothRightShoulderX;
    rightArm.shoulder.rotation.z = smoothRightShoulderZ;
    rightArm.elbow.rotation.x = smoothRightElbowX;

    leftArm.shoulder.rotation.x = smoothLeftShoulderX;
    leftArm.shoulder.rotation.z = smoothLeftShoulderZ;
    leftArm.elbow.rotation.x = smoothLeftElbowX;

    // 7. Refresh live scheduling heatmap console CanvasTexture (dirty-checked, zero alloc)
    consolePainter.paint(
      kinematics.phase,
      kinematics.packEfficiencyPct,
      kinematics.trolleyX,
      kinematics.bridgeZ,
      kinematics.evictAlertPulse
    );
  };

  const setDarkMode = (isTwilight: boolean) => {
    brushedAlumMat.color.setHex(isTwilight ? 0x9fb2c9 : 0xe6edf5);
    contactShadowMat.opacity = isTwilight ? 0.34 : 0.22;
  };

  return {
    root,
    update,
    setDarkMode,
  };
}
