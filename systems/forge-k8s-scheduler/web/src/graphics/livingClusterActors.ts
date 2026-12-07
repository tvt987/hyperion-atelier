import * as THREE from "three";
import type {
  AgvOperationMode,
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
    secondaryTrolleyX: number,
    agvX: number,
    agvLiftHeight: number,
    agvMode: AgvOperationMode,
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
    secondaryTrolleyX: number,
    agvX: number,
    agvLiftHeight: number,
    agvMode: AgvOperationMode,
    alertPulse: number
  ) => {
    if (!ctx) return;
    const effBucket = Math.round(packEfficiencyPct * 2);
    const xBucket = Math.round(trolleyX * 4);
    const bBucket = Math.round(secondaryTrolleyX * 4);
    const agvBucket = Math.round(agvX * 4);
    const liftBucket = Math.round(agvLiftHeight * 10);
    const alertBucket = Math.round(alertPulse * 4);
    const key = `${phase}|${effBucket}|${xBucket}|${bBucket}|${agvBucket}|${liftBucket}|${agvMode}|${alertBucket}`;
    if (key === lastPaintKey) return;
    lastPaintKey = key;

    // Deep slate clinical telemetry console background
    ctx.fillStyle = "#0b1424";
    ctx.fillRect(0, 0, 512, 320);

    // Subtle telemetry grid backdrop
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
      const by = 62 + row * 72;
      const bw = 108;
      const bh = 60;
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
      ctx.fillRect(bx + 8, by + 34, bw - 16, 13);
      if (!isStandby) {
        ctx.fillStyle = isHotNode
          ? "#f59e0b"
          : load > 0.92
            ? "#10b981"
            : "#38bdf8";
        ctx.fillRect(bx + 8, by + 34, Math.max(4, (bw - 16) * load), 13);
      }
    }

    // Bottom Telemetry Deck (Pack Efficiency + Dual Cranes + Autonomous AGV-01 Sled Shuttle)
    ctx.fillStyle = "#101e34";
    ctx.fillRect(22, 214, 468, 88);
    ctx.strokeStyle = "#1e3a5f";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(22, 214, 468, 88);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("PACK EFFICIENCY", 34, 236);
    ctx.fillText("AGV-01 SLED SHUTTLE", 190, 236);
    ctx.fillText("DUAL GANTRY X", 364, 236);

    ctx.fillStyle = phase === "optimal" ? "#34d399" : "#38bdf8";
    ctx.font = "800 26px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`${packEfficiencyPct.toFixed(1)}%`, 34, 271);

    // Efficiency progress bar
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(34, 281, 132, 10);
    ctx.fillStyle = phaseAccent;
    ctx.fillRect(34, 281, 132 * Math.min(1, Math.max(0, packEfficiencyPct / 100)), 10);

    const agvModeLabel =
      agvMode === "rack-handoff"
        ? "FORK HANDOFF"
        : agvMode === "evict-intercept"
          ? "EVICT ASSIST"
          : agvMode === "standby-charge"
            ? "DOCK STANDBY"
            : "AISLE STAGE";
    ctx.fillStyle = phase === "evict" ? "#fbbf24" : "#34d399";
    ctx.font = "800 15px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(agvModeLabel, 190, 260);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 14px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`X:${agvX.toFixed(1)}m  H:+${agvLiftHeight.toFixed(2)}m`, 190, 284);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 15px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`A: ${trolleyX >= 0 ? "+" : ""}${trolleyX.toFixed(1)}m`, 364, 260);
    ctx.fillStyle = "#7dd3fc";
    ctx.fillText(`B: ${secondaryTrolleyX >= 0 ? "+" : ""}${secondaryTrolleyX.toFixed(1)}m`, 364, 284);

    texture.needsUpdate = true;
  };

  paint("intake", 84.2, -2.6, 1.36, 4.88, 0.28, "dock-stage", 0);
  return { texture, paint };
}

/**
 * Wave 21C Context-Authentic Non-Human Interactive Datacenter Robotics for Forge K8s Scheduler:
 * 1. Autonomous AGV GPU-Sled Shuttle Cart & Articulated Rack-Loader Fork:
 *    Brushed-steel & cobalt-blue floor shuttle patrolling the main aisle beside the Kube-Scheduler
 *    kiosk, with 4 spinning omnidirectional wheel pods, kinematic X-scissor lift table, extending
 *    dual-tine rack-loader fork with optical bay alignment lasers, rotating 360° LiDAR turret,
 *    and active 4-socket GPU pod sled payload.
 * 2. Illuminated Kube-Scheduler & GPU Bin-Packing Control-Plane Kiosk (512x320 dirty-checked HUD).
 * 3. Pod Intake Staging Dock with 3 luminous GPU workload cubes + sweeping cyan laser bar.
 * 4. Dual Overhead Gantry Pod-Cranes (Alpha FSDP/B200 Heavy Hoist + Beta MIG/Sled Precision Hoist)
 *    with articulated pneumatic grapples & glowing magnetic lock cones.
 * 5. Overhead Optical Thermal-Scan Rail with gliding dual-optics carriage & translucent scan curtain.
 * 6. Live Node-Eviction Amber Warning Beacon + Rescue Arc & Emerald Cluster Balance Crown Seal.
 *
 * Strictly directional + hemisphere + emissive shading, matte/metallic standard PBR only,
 * zero per-frame heap allocations, 100% DisposableRegistry cleanup.
 */
export function createLivingClusterActors(
  registry: DisposableRegistry
): LivingClusterActorsHandle {
  const root = new THREE.Group();
  root.name = "LivingClusterWorldRoot";

  // Shared Industrial Datacenter Materials
  const brushedAlumMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0xe6edf5,
      roughness: 0.30,
      metalness: 0.62,
    })
  );
  const cobaltArmorMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.34,
      metalness: 0.44,
    })
  );
  const cobaltDarkMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      roughness: 0.38,
      metalness: 0.56,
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
  const rubberTreadMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.84,
      metalness: 0.08,
    })
  );
  const copperAccentMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.32,
      metalness: 0.78,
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
  // 1. AUTONOMOUS AGV GPU-SLED SHUTTLE CART & ARTICULATED RACK-LOADER FORK
  // =========================================================================

  // Inlaid Flush Optical Guidance Rail along Main Aisle (z = 2.06) + Branch Spur + Right Docking Pad
  const trackChannelGeo = createTrackedGeo(registry, new THREE.BoxGeometry(7.7, 0.012, 0.24));
  const trackChannel = new THREE.Mesh(trackChannelGeo, darkMetalMat);
  trackChannel.position.set(0.85, 0.022, 2.06);
  root.add(trackChannel);

  const trackOpticalGeo = createTrackedGeo(registry, new THREE.BoxGeometry(7.55, 0.015, 0.042));
  const trackOptical = new THREE.Mesh(trackOpticalGeo, cyanStripMat);
  trackOptical.position.set(0.85, 0.024, 2.06);
  root.add(trackOptical);

  const spurChannelGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.72, 0.012, 0.22));
  const spurChannel = new THREE.Mesh(spurChannelGeo, darkMetalMat);
  spurChannel.position.set(4.62, 0.022, 2.27);
  spurChannel.rotation.y = -0.78;
  root.add(spurChannel);

  const spurOpticalGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.68, 0.015, 0.038));
  const spurOptical = new THREE.Mesh(spurOpticalGeo, cyanStripMat);
  spurOptical.position.set(4.62, 0.024, 2.27);
  spurOptical.rotation.y = -0.78;
  root.add(spurOptical);

  // Docking Charging Pad beside Kube-Scheduler Kiosk (x = 4.88, z = 2.48)
  const agvDockPad = new THREE.Group();
  agvDockPad.position.set(4.88, 0.0, 2.48);
  root.add(agvDockPad);

  const dockPadBaseGeo = createTrackedGeo(
    registry,
    new THREE.CylinderGeometry(0.68, 0.72, 0.026, 8)
  );
  const dockPadBase = new THREE.Mesh(dockPadBaseGeo, brushedAlumMat);
  dockPadBase.position.y = 0.022;
  dockPadBase.receiveShadow = true;
  agvDockPad.add(dockPadBase);

  const dockPadRingGeo = createTrackedGeo(registry, new THREE.TorusGeometry(0.66, 0.015, 8, 28));
  const dockPadRing = new THREE.Mesh(dockPadRingGeo, phaseLedMat);
  dockPadRing.rotation.x = Math.PI / 2;
  dockPadRing.position.y = 0.036;
  agvDockPad.add(dockPadRing);

  // Moving AGV Shuttle Root Group
  const agvRoot = new THREE.Group();
  agvRoot.name = "AutonomousAgvSledShuttle";
  agvRoot.position.set(4.88, 0.0, 2.48);
  agvRoot.rotation.y = -0.32;
  root.add(agvRoot);

  // Dynamic Contact Shadow & Projected Floor Safety Halo traveling with AGV
  const agvShadowGeo = createTrackedGeo(registry, new THREE.PlaneGeometry(1.58, 1.18));
  const agvShadow = new THREE.Mesh(agvShadowGeo, contactShadowMat);
  agvShadow.rotation.x = -Math.PI / 2;
  agvShadow.position.y = 0.018;
  agvRoot.add(agvShadow);

  const agvSafetyHaloMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  const agvSafetyHaloGeo = createTrackedGeo(registry, new THREE.RingGeometry(0.68, 0.74, 28));
  const agvSafetyHalo = new THREE.Mesh(agvSafetyHaloGeo, agvSafetyHaloMat);
  agvSafetyHalo.rotation.x = -Math.PI / 2;
  agvSafetyHalo.position.y = 0.028;
  agvRoot.add(agvSafetyHalo);

  // 4 Articulated Omnidirectional Mecanum Wheel Assemblies (grounded cleanly on y = 0)
  const wheelTireGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.13, 0.13, 0.095, 16));
  const wheelRimGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.082, 0.082, 0.102, 12));
  const wheelHubGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.036, 0.036, 0.112, 8));
  const wheelStrutGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.06, 0.14, 0.11));

  const agvWheels: THREE.Group[] = [];
  const wheelOffsets: ReadonlyArray<readonly [number, number]> = [
    [-0.48, -0.35],
    [0.48, -0.35],
    [-0.48, 0.35],
    [0.48, 0.35],
  ];
  for (const [wx, wz] of wheelOffsets) {
    const wheelPivot = new THREE.Group();
    wheelPivot.position.set(wx, 0.13, wz);

    const tire = new THREE.Mesh(wheelTireGeo, rubberTreadMat);
    tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;
    wheelPivot.add(tire);

    const rim = new THREE.Mesh(wheelRimGeo, brushedAlumMat);
    rim.rotation.x = Math.PI / 2;
    wheelPivot.add(rim);

    const hub = new THREE.Mesh(wheelHubGeo, cobaltArmorMat);
    hub.rotation.x = Math.PI / 2;
    wheelPivot.add(hub);

    agvRoot.add(wheelPivot);
    agvWheels.push(wheelPivot);

    // Suspension knuckle connecting wheel axle to chassis skirt
    const strut = new THREE.Mesh(wheelStrutGeo, gunmetalMat);
    strut.position.set(wx, 0.21, wz * 0.84);
    agvRoot.add(strut);
  }

  // Lower Obsidian Drive Skirt + Front/Rear Cobalt-Cyan Safety Bumper Light Strips
  const chassisSkirtGeo = createTrackedGeo(registry, new THREE.BoxGeometry(1.26, 0.15, 0.84));
  const chassisSkirt = new THREE.Mesh(chassisSkirtGeo, darkMetalMat);
  chassisSkirt.position.set(0, 0.24, 0);
  chassisSkirt.castShadow = true;
  chassisSkirt.receiveShadow = true;
  agvRoot.add(chassisSkirt);

  const bumperLightGeo = createTrackedGeo(registry, new THREE.BoxGeometry(1.12, 0.036, 0.03));
  const frontBumperLed = new THREE.Mesh(bumperLightGeo, phaseLedMat);
  frontBumperLed.position.set(0, 0.23, -0.43);
  agvRoot.add(frontBumperLed);

  const rearBumperLed = new THREE.Mesh(bumperLightGeo, phaseLedMat);
  rearBumperLed.position.set(0, 0.23, 0.43);
  agvRoot.add(rearBumperLed);

  // Upper Brushed-Steel Chassis Deck + Cobalt-Blue Side Fairings
  const chassisUpperGeo = createTrackedGeo(registry, new THREE.BoxGeometry(1.18, 0.12, 0.78));
  const chassisUpper = new THREE.Mesh(chassisUpperGeo, brushedAlumMat);
  chassisUpper.position.set(0, 0.36, 0);
  chassisUpper.castShadow = true;
  chassisUpper.receiveShadow = true;
  agvRoot.add(chassisUpper);

  const sideArmorGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.11, 0.18, 0.72));
  const leftArmor = new THREE.Mesh(sideArmorGeo, cobaltArmorMat);
  leftArmor.position.set(-0.62, 0.31, 0);
  leftArmor.castShadow = true;
  agvRoot.add(leftArmor);

  const rightArmor = new THREE.Mesh(sideArmorGeo, cobaltArmorMat);
  rightArmor.position.set(0.62, 0.31, 0);
  rightArmor.castShadow = true;
  agvRoot.add(rightArmor);

  const sideLedGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.025, 0.032, 0.56));
  const leftSideLed = new THREE.Mesh(sideLedGeo, cyanStripMat);
  leftSideLed.position.set(-0.68, 0.33, 0);
  agvRoot.add(leftSideLed);

  const rightSideLed = new THREE.Mesh(sideLedGeo, cyanStripMat);
  rightSideLed.position.set(0.68, 0.33, 0);
  agvRoot.add(rightSideLed);

  // Right-Flank Muscular AMR Sensor Pylon & 360° Solid-State LiDAR Turret Crown
  // Positioned cleanly on +X flank (x = +0.47) so the central scissor-lift & rack-loader fork stay 100% unobstructed!
  const mastGroup = new THREE.Group();
  mastGroup.position.set(0.47, 0.42, 0.06);
  agvRoot.add(mastGroup);

  const mastBaseHousingGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.24, 0.26, 0.42));
  const mastBaseHousing = new THREE.Mesh(mastBaseHousingGeo, cobaltDarkMat);
  mastBaseHousing.position.set(0.01, 0.13, 0);
  mastBaseHousing.castShadow = true;
  mastGroup.add(mastBaseHousing);

  const mastPylonGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.16, 0.66, 0.30));
  const mastPylon = new THREE.Mesh(mastPylonGeo, darkMetalMat);
  mastPylon.position.set(0.01, 0.56, 0);
  mastPylon.castShadow = true;
  mastGroup.add(mastPylon);

  const mastShroudGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.18, 0.54, 0.18));
  const mastShroud = new THREE.Mesh(mastShroudGeo, brushedAlumMat);
  mastShroud.position.set(0.03, 0.56, 0);
  mastGroup.add(mastShroud);

  const mastLedStripGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.032, 0.58, 0.065));
  const mastLedStrip = new THREE.Mesh(mastLedStripGeo, phaseLedMat);
  mastLedStrip.position.set(-0.082, 0.56, 0);
  mastGroup.add(mastLedStrip);

  const mastCollarGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.22, 0.075, 0.34));
  const mastCollar = new THREE.Mesh(mastCollarGeo, cobaltArmorMat);
  mastCollar.position.set(0.01, 0.90, 0);
  mastGroup.add(mastCollar);

  // 360° Solid-State LiDAR Crown + Rotating Optical Scanner Head (sleek height y ≈ 1.48 world)
  const lidarBaseGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.15, 0.17, 0.09, 14));
  const lidarBase = new THREE.Mesh(lidarBaseGeo, darkMetalMat);
  lidarBase.position.set(0.01, 0.98, 0);
  mastGroup.add(lidarBase);

  const lidarRotor = new THREE.Group();
  lidarRotor.position.set(0.01, 1.07, 0);
  mastGroup.add(lidarRotor);

  const lidarDrumGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.125, 0.125, 0.10, 16));
  const lidarDrum = new THREE.Mesh(lidarDrumGeo, gunmetalMat);
  lidarRotor.add(lidarDrum);

  const lidarOpticGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.26, 0.048, 0.068));
  const lidarOptic = new THREE.Mesh(lidarOpticGeo, phaseLedMat);
  lidarRotor.add(lidarOptic);

  const lidarHaloGeo = createTrackedGeo(registry, new THREE.TorusGeometry(0.16, 0.018, 8, 24));
  const lidarHalo = new THREE.Mesh(lidarHaloGeo, phaseLedMat);
  lidarHalo.rotation.x = Math.PI / 2;
  lidarHalo.position.set(0.01, 1.14, 0);
  mastGroup.add(lidarHalo);

  // High-Contrast Kinematic X-Scissor Lift Linkage + Telescoping Hydraulic Ram (between y=0.40 & lift deck)
  const SCISSOR_ARM_LEN = 0.96;
  const scissorArmGeo = createTrackedGeo(registry, new THREE.BoxGeometry(SCISSOR_ARM_LEN, 0.056, 0.052));
  const scissorPivotGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.044, 0.044, 0.085, 12));
  const scissorArms: Array<{ mesh: THREE.Mesh; sign: 1 | -1 }> = [];
  const scissorPivots: THREE.Mesh[] = [];
  for (const sz of [-0.22, 0.22]) {
    for (const sign of [-1, 1] as const) {
      const arm = new THREE.Mesh(scissorArmGeo, gunmetalMat);
      arm.position.set(-0.10, 0.58, sz);
      arm.castShadow = true;
      agvRoot.add(arm);
      scissorArms.push({ mesh: arm, sign });
    }
    const pivotBoss = new THREE.Mesh(scissorPivotGeo, cobaltArmorMat);
    pivotBoss.rotation.x = Math.PI / 2;
    pivotBoss.position.set(-0.10, 0.58, sz);
    agvRoot.add(pivotBoss);
    scissorPivots.push(pivotBoss);
  }

  // Central Hydraulic Lift Piston (scales cleanly with spanY so lift force reads unmistakably!)
  const ramSleeveGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.062, 0.068, 0.28, 12));
  const ramSleeve = new THREE.Mesh(ramSleeveGeo, cobaltDarkMat);
  ramSleeve.position.set(-0.10, 0.54, 0);
  agvRoot.add(ramSleeve);

  const ramRodGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.036, 0.036, 1.0, 10));
  const ramRod = new THREE.Mesh(ramRodGeo, brushedAlumMat);
  ramRod.position.set(-0.10, 0.72, 0);
  agvRoot.add(ramRod);

  // Motorized Lift Table Group (slides smoothly vertically along Y)
  const liftTableGroup = new THREE.Group();
  liftTableGroup.position.set(-0.10, 0.72, 0.0);
  agvRoot.add(liftTableGroup);

  const liftDeckGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.90, 0.082, 0.74));
  const liftDeck = new THREE.Mesh(liftDeckGeo, darkMetalMat);
  liftDeck.castShadow = true;
  liftTableGroup.add(liftDeck);

  const liftDeckCapGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.84, 0.026, 0.68));
  const liftDeckCap = new THREE.Mesh(liftDeckCapGeo, brushedAlumMat);
  liftDeckCap.position.y = 0.052;
  liftTableGroup.add(liftDeckCap);

  const liftRailGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.062, 0.062, 0.72));
  for (const lx of [-0.42, 0.42]) {
    const rail = new THREE.Mesh(liftRailGeo, cobaltArmorMat);
    rail.position.set(lx, 0.062, 0);
    liftTableGroup.add(rail);
  }

  // Articulated Telescopic Rack-Loader Fork Group (slides cleanly forward along -Z toward racks!)
  const forkGroup = new THREE.Group();
  forkGroup.position.set(0, 0.085, 0);
  liftTableGroup.add(forkGroup);

  const forkBridgeGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.80, 0.062, 0.16));
  const forkBridge = new THREE.Mesh(forkBridgeGeo, cobaltArmorMat);
  forkBridge.position.set(0, 0.025, 0.25);
  forkGroup.add(forkBridge);

  const forkTineGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.095, 0.044, 1.04));
  const forkTipGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.10, 0.048, 0.09));
  const forkClampGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.045, 0.12, 0.36));
  const forkLaserMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  const forkLaserGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.022, 0.022, 0.78));
  const forkLasers: THREE.Mesh[] = [];

  for (const fx of [-0.28, 0.28]) {
    const tine = new THREE.Mesh(forkTineGeo, brushedAlumMat);
    tine.position.set(fx, 0.018, -0.24);
    tine.castShadow = true;
    forkGroup.add(tine);

    const tineTip = new THREE.Mesh(forkTipGeo, phaseLedMat);
    tineTip.position.set(fx, 0.018, -0.78);
    forkGroup.add(tineTip);

    const sideClamp = new THREE.Mesh(forkClampGeo, cobaltArmorMat);
    sideClamp.position.set(fx + (fx < 0 ? -0.09 : 0.09), 0.075, -0.14);
    forkGroup.add(sideClamp);

    const laser = new THREE.Mesh(forkLaserGeo, forkLaserMat);
    laser.position.set(fx, 0.018, -1.20);
    forkGroup.add(laser);
    forkLasers.push(laser);
  }

  // Active Carried 4-Socket GPU Pod Sled Tray riding on the Rack-Loader Fork
  const agvSledGroup = new THREE.Group();
  agvSledGroup.position.set(0, 0.06, -0.16);
  forkGroup.add(agvSledGroup);

  const agvTrayGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.68, 0.065, 0.56));
  const agvTray = new THREE.Mesh(agvTrayGeo, brushedAlumMat);
  agvTray.castShadow = true;
  agvSledGroup.add(agvTray);

  const agvPcbGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.60, 0.022, 0.46));
  const agvPcb = new THREE.Mesh(agvPcbGeo, copperAccentMat);
  agvPcb.position.y = 0.042;
  agvSledGroup.add(agvPcb);

  const agvPodBlockMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.05,
      roughness: 0.2,
      metalness: 0.28,
    })
  );
  const agvPodBlockGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.22, 0.22, 0.18));
  for (const gx of [-0.15, 0.15]) {
    for (const gz of [-0.12, 0.12]) {
      const blk = new THREE.Mesh(agvPodBlockGeo, agvPodBlockMat);
      blk.position.set(gx, 0.16, gz);
      blk.castShadow = true;
      agvSledGroup.add(blk);
    }
  }

  // =========================================================================
  // 2. ILLUMINATED KUBE-SCHEDULER & GPU BIN-PACKING CONTROL-PLANE KIOSK
  // =========================================================================
  const consoleRoot = new THREE.Group();
  consoleRoot.position.set(3.16, 0.0, 2.94);
  consoleRoot.rotation.y = -0.14;
  root.add(consoleRoot);

  const consoleShadowGeo = createTrackedGeo(registry, new THREE.PlaneGeometry(1.42, 0.96));
  const consoleShadow = new THREE.Mesh(consoleShadowGeo, contactShadowMat);
  consoleShadow.rotation.x = -Math.PI / 2;
  consoleShadow.position.y = 0.018;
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

  // Sloped console telemetry deck
  const deckGeo = createTrackedGeo(registry, new THREE.BoxGeometry(1.24, 0.09, 0.74));
  const deck = new THREE.Mesh(deckGeo, darkMetalMat);
  deck.position.set(0, 1.06, 0.04);
  deck.rotation.x = 0.18;
  deck.castShadow = true;
  consoleRoot.add(deck);

  const deckTrimGeo = createTrackedGeo(registry, new THREE.BoxGeometry(1.28, 0.032, 0.05));
  const deckTrim = new THREE.Mesh(deckTrimGeo, phaseLedMat);
  deckTrim.position.set(0, 1.0, 0.41);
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
  monitorGroup.rotation.x = -0.24;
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
  // 3. POD INTAKE STAGING DOCK (Front-Left Foreground, z = 2.64)
  // =========================================================================
  const intakeDock = new THREE.Group();
  intakeDock.position.set(-4.68, 0.0, 2.64);
  root.add(intakeDock);

  const dockShadowGeo = createTrackedGeo(registry, new THREE.PlaneGeometry(2.38, 1.42));
  const dockShadow = new THREE.Mesh(dockShadowGeo, contactShadowMat);
  dockShadow.rotation.x = -Math.PI / 2;
  dockShadow.position.y = 0.018;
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
  // 4. DUAL OVERHEAD GANTRY POD-CRANES & OPTICAL THERMAL-SCAN RAIL
  // =========================================================================
  const gantryRoot = new THREE.Group();
  root.add(gantryRoot);

  // 4 Architectural Stanchion Columns outside outer plinths (x = ±5.96) + Dual Side Rails
  const stanchionGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.14, 5.56, 0.16));
  const footPlateGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.32, 0.05, 0.32));
  const collarGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.20, 0.14, 0.22));
  const railBeamGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.16, 0.18, 4.78));

  for (const sx of [-5.96, 5.96]) {
    for (const sz of [-1.52, 1.72]) {
      const col = new THREE.Mesh(stanchionGeo, brushedAlumMat);
      col.position.set(sx, 2.78, sz);
      col.castShadow = true;
      gantryRoot.add(col);

      const foot = new THREE.Mesh(footPlateGeo, brushedAlumMat);
      foot.position.set(sx, 0.025, sz);
      gantryRoot.add(foot);

      const collar = new THREE.Mesh(collarGeo, cobaltArmorMat);
      collar.position.set(sx, 4.66, sz);
      gantryRoot.add(collar);
    }

    const sideRail = new THREE.Mesh(railBeamGeo, gunmetalMat);
    sideRail.position.set(sx, 5.56, 0.62);
    gantryRoot.add(sideRail);
  }

  // --- 4A. PRIMARY OVERHEAD GANTRY POD-CRANE ALPHA (Upper Dual-Girder Bridge, y = 5.60) ---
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
    const truck = new THREE.Mesh(endTruckGeo, cobaltDarkMat);
    truck.position.set(ex, 0.02, 0);
    bridgeGroup.add(truck);
  }

  // Crane Alpha Magnetic Hoist Carriage (moves smoothly along X inside bridgeGroup)
  const trolleyGroup = new THREE.Group();
  trolleyGroup.position.set(-2.6, -0.34, 0);
  bridgeGroup.add(trolleyGroup);

  const droneBodyGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.46, 0.52, 0.24, 8));
  const droneBody = new THREE.Mesh(droneBodyGeo, darkMetalMat);
  droneBody.castShadow = true;
  trolleyGroup.add(droneBody);

  const droneCapGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.38, 0.42, 0.09, 8));
  const droneCap = new THREE.Mesh(droneCapGeo, cobaltArmorMat);
  droneCap.position.y = 0.15;
  trolleyGroup.add(droneCap);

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

  // Telescoping Carbon-Fiber Hoist Mast (Alpha)
  const mastGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.052, 0.044, 1.0, 10));
  const hoistMast = new THREE.Mesh(mastGeo, gunmetalMat);
  hoistMast.position.y = -0.62;
  trolleyGroup.add(hoistMast);

  // Lower Magnetic Spreader Head + 4 Articulated Pneumatic Gripper Claws (Alpha)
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

  // Carried Luminous Kubernetes Pod Cube (Crane Alpha)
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

  // --- 4B. SECONDARY OVERHEAD GANTRY POD-CRANE BETA (Lower Precision Bridge, y = 5.34) ---
  const bridgeBetaGroup = new THREE.Group();
  bridgeBetaGroup.position.set(0, 5.34, 1.25);
  gantryRoot.add(bridgeBetaGroup);

  const betaGirderGeo = createTrackedGeo(registry, new THREE.BoxGeometry(11.88, 0.12, 0.15));
  const betaGirder = new THREE.Mesh(betaGirderGeo, cobaltDarkMat);
  bridgeBetaGroup.add(betaGirder);

  const betaGirderLedGeo = createTrackedGeo(registry, new THREE.BoxGeometry(11.4, 0.026, 0.025));
  const betaGirderLed = new THREE.Mesh(betaGirderLedGeo, cyanStripMat);
  betaGirderLed.position.set(0, -0.02, 0.085);
  bridgeBetaGroup.add(betaGirderLed);

  const trolleyBetaGroup = new THREE.Group();
  trolleyBetaGroup.position.set(1.36, -0.26, 0);
  bridgeBetaGroup.add(trolleyBetaGroup);

  const betaCarriageGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.34, 0.39, 0.20, 8));
  const betaCarriage = new THREE.Mesh(betaCarriageGeo, brushedAlumMat);
  betaCarriage.castShadow = true;
  trolleyBetaGroup.add(betaCarriage);

  const betaCapGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.28, 0.32, 0.075, 8));
  const betaCap = new THREE.Mesh(betaCapGeo, cobaltArmorMat);
  betaCap.position.y = 0.12;
  trolleyBetaGroup.add(betaCap);

  const betaHaloGeo = createTrackedGeo(registry, new THREE.TorusGeometry(0.36, 0.02, 6, 18));
  const betaHalo = new THREE.Mesh(betaHaloGeo, thrusterGlowMat);
  betaHalo.rotation.x = Math.PI / 2;
  betaHalo.position.y = -0.06;
  trolleyBetaGroup.add(betaHalo);

  const betaHoistMast = new THREE.Mesh(mastGeo, brushedAlumMat);
  betaHoistMast.scale.set(0.82, 1.0, 0.82);
  betaHoistMast.position.y = -0.58;
  trolleyBetaGroup.add(betaHoistMast);

  const betaGripperHead = new THREE.Group();
  betaGripperHead.position.y = -1.25;
  trolleyBetaGroup.add(betaGripperHead);

  const betaSpreaderGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.46, 0.095, 0.46));
  const betaSpreader = new THREE.Mesh(betaSpreaderGeo, darkMetalMat);
  betaGripperHead.add(betaSpreader);

  const betaClaws: Array<{ pivot: THREE.Group; dir: 1 | -1 }> = [];
  for (const dir of [-1, 1] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(dir * 0.20, -0.04, 0);
    const blade = new THREE.Mesh(clawGeo, cobaltArmorMat);
    blade.scale.set(0.85, 0.82, 0.9);
    blade.position.y = -0.14;
    pivot.add(blade);
    betaGripperHead.add(pivot);
    betaClaws.push({ pivot, dir });
  }

  const betaBeamMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const betaMagneticBeam = new THREE.Mesh(beamConeGeo, betaBeamMat);
  betaMagneticBeam.scale.set(0.82, 1.0, 0.82);
  betaMagneticBeam.position.y = -0.48;
  betaGripperHead.add(betaMagneticBeam);

  // Secondary Carried MIG/B200 Pod Cartridge (Crane Beta)
  const secondaryPodCoreMat = createTrackedMat(
    registry,
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 1.12,
      roughness: 0.18,
      metalness: 0.24,
    })
  );
  const secondaryPodGroup = buildPodCubeAssembly(
    podFrameGeo,
    podCoreGeo,
    podRingGeo,
    cobaltDarkMat,
    secondaryPodCoreMat,
    brushedAlumMat
  );
  secondaryPodGroup.scale.setScalar(0.86);
  secondaryPodGroup.visible = false;
  root.add(secondaryPodGroup);

  // --- 4C. OVERHEAD OPTICAL THERMAL-SCAN RAIL (y = 4.66, z = 0.72) ---
  const thermalRailGroup = new THREE.Group();
  thermalRailGroup.position.set(0, 4.66, 0.72);
  gantryRoot.add(thermalRailGroup);

  const thermalRailBarGeo = createTrackedGeo(registry, new THREE.BoxGeometry(11.72, 0.065, 0.085));
  const thermalRailBar = new THREE.Mesh(thermalRailBarGeo, darkMetalMat);
  thermalRailGroup.add(thermalRailBar);

  const thermalRailStripGeo = createTrackedGeo(registry, new THREE.BoxGeometry(11.6, 0.02, 0.02));
  const thermalRailStrip = new THREE.Mesh(thermalRailStripGeo, cyanStripMat);
  thermalRailStrip.position.set(0, -0.02, 0.048);
  thermalRailGroup.add(thermalRailStrip);

  const thermalCarriage = new THREE.Group();
  thermalCarriage.position.set(0, -0.04, 0.04);
  thermalRailGroup.add(thermalCarriage);

  const thermalPodGeo = createTrackedGeo(registry, new THREE.BoxGeometry(0.68, 0.14, 0.18));
  const thermalPod = new THREE.Mesh(thermalPodGeo, brushedAlumMat);
  thermalCarriage.add(thermalPod);

  const thermalLensGeo = createTrackedGeo(registry, new THREE.CylinderGeometry(0.038, 0.045, 0.06, 10));
  for (const lx of [-0.20, 0.20]) {
    const lens = new THREE.Mesh(thermalLensGeo, phaseLedMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(lx, -0.02, 0.09);
    thermalCarriage.add(lens);
  }

  const thermalFanMat = createTrackedMat(
    registry,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const thermalFanGeo = createTrackedGeo(registry, new THREE.PlaneGeometry(1.18, 2.55));
  const thermalScanFan = new THREE.Mesh(thermalFanGeo, thermalFanMat);
  thermalScanFan.position.set(0, -1.36, -0.22);
  thermalScanFan.rotation.x = 0.18;
  thermalCarriage.add(thermalScanFan);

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

  // Ensure living robotics never trigger false sightline occlusions on Rack-02 hero check
  markIgnoreSightline(root);

  // Pre-allocated scratch vectors/colors (ZERO per-frame heap allocations!)
  const scratchRescuePos = new THREE.Vector3();
  const evictAmberColor = new THREE.Color(0xf59e0b);
  const evictEmeraldColor = new THREE.Color(0x10b981);

  // Smoothed AGV actuator state
  let smoothAgvX = 4.88;
  let smoothAgvZ = 2.48;
  let smoothAgvYaw = -0.32;
  let smoothAgvLift = 0.26;
  let smoothAgvFork = 0.08;

  const update = (
    kinematics: GantryKinematicsSnapshot,
    simTime: number,
    dt: number
  ) => {
    const blend = 1 - Math.exp(-Math.min(0.05, Math.max(0.001, dt)) * 9.5);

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
    agvSafetyHaloMat.color.copy(phaseLedMat.color);
    thermalFanMat.color.copy(phaseLedMat.color);

    // 2. Primary Overhead Gantry Pod-Crane Alpha
    bridgeGroup.position.z = kinematics.bridgeZ;
    trolleyGroup.position.x = kinematics.trolleyX;

    const dropLen = Math.max(0.55, kinematics.hoistDrop);
    hoistMast.scale.y = dropLen;
    hoistMast.position.y = -dropLen * 0.5 - 0.08;
    gripperHead.position.y = -dropLen - 0.10;

    const clawAngle = 0.06 + kinematics.clawOpen * 0.42;
    for (const claw of claws) {
      if (claw.axis === "z") {
        claw.pivot.rotation.z = claw.dir * clawAngle;
      } else {
        claw.pivot.rotation.x = claw.dir * clawAngle;
      }
    }

    const beamActive = kinematics.beamIntensity > 0.05;
    magneticBeam.visible = beamActive;
    if (beamActive) {
      const beamLen = kinematics.carriedPodVisible ? 0.85 : 1.35;
      magneticBeam.scale.set(1.0, beamLen, 1.0);
      magneticBeam.position.y = -beamLen * 0.5 - 0.05;
      beamConeMat.opacity = 0.08 + kinematics.beamIntensity * 0.24;
      beamConeMat.color.copy(phaseLedMat.color);
    }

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

    // 3. Secondary Overhead Gantry Pod-Crane Beta
    bridgeBetaGroup.position.z = kinematics.secondaryBridgeZ;
    trolleyBetaGroup.position.x = kinematics.secondaryTrolleyX;

    const betaDropLen = Math.max(0.55, kinematics.secondaryHoistDrop);
    betaHoistMast.scale.y = betaDropLen;
    betaHoistMast.position.y = -betaDropLen * 0.5 - 0.06;
    betaGripperHead.position.y = -betaDropLen - 0.08;

    const betaClawAngle = 0.06 + kinematics.secondaryClawOpen * 0.38;
    for (const claw of betaClaws) {
      claw.pivot.rotation.z = claw.dir * betaClawAngle;
    }

    const betaBeamOn = kinematics.secondaryBeamIntensity > 0.05;
    betaMagneticBeam.visible = betaBeamOn;
    if (betaBeamOn) {
      const bLen = kinematics.secondaryPodVisible ? 0.78 : 1.25;
      betaMagneticBeam.scale.set(0.82, bLen, 0.82);
      betaMagneticBeam.position.y = -bLen * 0.5 - 0.04;
      betaBeamMat.opacity = 0.08 + kinematics.secondaryBeamIntensity * 0.22;
      betaBeamMat.color.setHex(ACCENT_HEX[kinematics.secondaryPodAccent]);
    }

    secondaryPodGroup.visible = kinematics.secondaryPodVisible;
    if (kinematics.secondaryPodVisible) {
      secondaryPodGroup.position.set(
        kinematics.secondaryPodPos[0],
        kinematics.secondaryPodPos[1],
        kinematics.secondaryPodPos[2]
      );
      secondaryPodGroup.rotation.y = -Math.sin(simTime * 1.4) * 0.12;
      secondaryPodCoreMat.color.setHex(ACCENT_HEX[kinematics.secondaryPodAccent]);
      secondaryPodCoreMat.emissive.setHex(ACCENT_EMISSIVE_HEX[kinematics.secondaryPodAccent]);
      secondaryPodCoreMat.emissiveIntensity = 1.02 + 0.22 * Math.cos(simTime * 4.6);
    }

    // 4. Overhead Optical Thermal-Scan Rail
    thermalCarriage.position.x = kinematics.thermalScanX;
    thermalFanMat.opacity =
      0.06 + kinematics.thermalScanIntensity * (0.12 + 0.04 * Math.sin(simTime * 4.8));

    // 5. Primary Non-Human Actor: Autonomous AGV GPU-Sled Shuttle Cart & Rack-Loader Fork
    smoothAgvX += (kinematics.agvX - smoothAgvX) * blend;
    smoothAgvZ += (kinematics.agvZ - smoothAgvZ) * blend;
    smoothAgvYaw += (kinematics.agvYaw - smoothAgvYaw) * blend;
    smoothAgvLift += (kinematics.agvLiftHeight - smoothAgvLift) * blend;
    smoothAgvFork += (kinematics.agvForkExtend - smoothAgvFork) * blend;

    agvRoot.position.set(smoothAgvX, 0.0, smoothAgvZ);
    agvRoot.rotation.y = smoothAgvYaw;

    // Wheel spin & LiDAR turret continuous 360° optical rotation
    const wheelAngle = kinematics.agvWheelSpin + simTime * 0.35;
    for (let i = 0; i < agvWheels.length; i++) {
      agvWheels[i].rotation.z = wheelAngle;
    }
    lidarRotor.rotation.y = simTime * 3.8;
    const haloPulse = 0.96 + 0.05 * Math.sin(simTime * 3.4);
    agvSafetyHalo.scale.set(haloPulse, haloPulse, 1);

    // Kinematic X-Scissor Lift Geometry + Hydraulic Piston: exact mechanical touch at bottom (0.40) & deck (0.40 + spanY)
    const spanY = Math.max(0.14, smoothAgvLift);
    const scissorTheta = Math.asin(Math.min(0.88, spanY / SCISSOR_ARM_LEN));
    const scissorMidY = 0.40 + spanY * 0.5;
    for (const arm of scissorArms) {
      arm.mesh.position.y = scissorMidY;
      arm.mesh.rotation.z = arm.sign * scissorTheta;
    }
    for (const boss of scissorPivots) {
      boss.position.y = scissorMidY;
    }
    ramRod.scale.y = spanY;
    ramRod.position.y = 0.40 + spanY * 0.5;
    liftTableGroup.position.y = 0.40 + spanY;

    // Articulated Rack-Loader Fork extension + Optical Alignment Laser Beams
    forkGroup.position.z = -smoothAgvFork;
    const lasersOn = smoothAgvFork > 0.16;
    const agvAccentHex = ACCENT_HEX[kinematics.agvSledAccent];
    const agvEmissiveHex = ACCENT_EMISSIVE_HEX[kinematics.agvSledAccent];
    forkLaserMat.color.setHex(agvAccentHex);
    forkLaserMat.opacity = lasersOn ? 0.45 + 0.25 * Math.sin(simTime * 6.0) : 0.0;
    for (const laser of forkLasers) {
      laser.visible = lasersOn;
    }

    agvSledGroup.visible = kinematics.agvSledVisible;
    if (kinematics.agvSledVisible) {
      agvPodBlockMat.color.setHex(agvAccentHex);
      agvPodBlockMat.emissive.setHex(agvEmissiveHex);
      agvPodBlockMat.emissiveIntensity = 0.95 + 0.25 * Math.sin(simTime * 4.2);
    }

    // 6. Pod Intake Staging Dock & Sweeping Scanner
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

    // 7. Node-Eviction Amber Warning Beacon & Rescue Arc (Phase 3)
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

    // 8. Emerald Cluster Balance Crown Seal (Phase 4)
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

    // 9. Refresh live Kube-Scheduler Kiosk CanvasTexture (dirty-checked, zero alloc)
    consolePainter.paint(
      kinematics.phase,
      kinematics.packEfficiencyPct,
      kinematics.trolleyX,
      kinematics.secondaryTrolleyX,
      smoothAgvX,
      smoothAgvLift,
      kinematics.agvMode,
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
