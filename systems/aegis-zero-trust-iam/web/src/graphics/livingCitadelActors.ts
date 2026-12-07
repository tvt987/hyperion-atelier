import * as THREE from "three";
import {
  ARCHWAY_ANGLES,
  GATEHOUSE_STATION_POS,
  ROGUE_TRAP_CENTER,
  SHUTTLE_COUNT,
  SHUTTLE_ORBIT_RADIUS,
  type CitadelActivityPhase,
  type CitadelDirectorSnapshot,
} from "../engines/citadelActivityDirector";

export interface LivingCitadelEnsemble {
  readonly root: THREE.Group;
  update: (snapshot: Readonly<CitadelDirectorSnapshot>, duskMode: boolean) => void;
  dispose: () => void;
}

interface HexTurretRig {
  readonly root: THREE.Group;
  readonly yawPivot: THREE.Group;
  readonly pitchPivot: THREE.Group;
  readonly collimatorOuter: THREE.Group;
  readonly collimatorInner: THREE.Group;
  readonly irisBlades: readonly THREE.Mesh[];
  readonly emitterCoreMat: THREE.MeshStandardMaterial;
  readonly chevronMat: THREE.MeshBasicMaterial;
  readonly laserFanMesh: THREE.Mesh;
  readonly laserFanMat: THREE.MeshBasicMaterial;
  readonly muzzleAnchor: THREE.Object3D;
}

interface CourierShuttleRig {
  readonly group: THREE.Group;
  readonly certAssembly: THREE.Group;
  readonly certCoreMesh: THREE.Mesh;
  readonly certOuterBrassRing: THREE.Mesh;
  readonly certInnerGlowRing: THREE.Mesh;
  readonly certCoreMat: THREE.MeshStandardMaterial;
  readonly certRingMat: THREE.MeshBasicMaterial;
  readonly thrusterMat: THREE.MeshBasicMaterial;
}

interface ArchwayRig {
  readonly group: THREE.Group;
  readonly scanRingMat: THREE.MeshBasicMaterial;
  readonly keystoneMat: THREE.MeshStandardMaterial;
}

interface CageProngRig {
  readonly hinge: THREE.Group;
  readonly piston: THREE.Mesh;
  readonly claw: THREE.Group;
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
    banner: "01 // SVID COURIER ATTEST",
    status: "X.509 PODS MINTING",
    accentHex: "#10b981",
    svidRate: "TTL 15m · ECDSA-P384",
    mtlsStat: "COURIERS: 4/4 VERIFIED",
    threatLine: "GATEKEEPERS: OPTICAL STANDBY",
    bars: [0.96, 0.78, 0.22, 0.68],
  },
  "mtls-verify": {
    banner: "02 // HEX-LASER mTLS GATE",
    status: "OPTICAL COLLIMATOR SCAN",
    accentHex: "#06b6d4",
    svidRate: "TURRETS: DUAL FAN LOCK",
    mtlsStat: "CIPHER: TLS_AES_256_GCM",
    threatLine: "PERIMETER SCAN: 1 PROBE TRACKED",
    bars: [0.84, 0.98, 0.36, 0.76],
  },
  "rogue-trap": {
    banner: "03 // MAGNETIC CAGE DROP",
    status: "ROGUE WORKLOAD CLAMPED",
    accentHex: "#ef4444",
    svidRate: "TURRETS: CRIMSON LOCK",
    mtlsStat: "6-PRONG VAULT: 100% SEAL",
    threatLine: "QUARANTINE: UNSIGNED NODE ISOLATED",
    bars: [0.46, 0.95, 1.0, 0.92],
  },
  "citadel-lock": {
    banner: "04 // KEY ROTATION & SEAL",
    status: "SHORT-TTL ROTATE -> EMERALD",
    accentHex: "#059669",
    svidRate: "ROTATION: 4/4 RENEWED",
    mtlsStat: "BLAST RADIUS: -90.9% SAFE",
    threatLine: "ALL 11 CROWN VAULTS SEALED",
    bars: [1.0, 0.96, 0.14, 1.0],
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

  ctx.fillStyle = isAlert ? "#1d1014" : "#0b1628";
  ctx.fillRect(0, 0, w, h);

  // Precision optical telemetry grid
  ctx.strokeStyle = isAlert ? "rgba(239, 68, 68, 0.16)" : "rgba(34, 211, 238, 0.12)";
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

  // Outer antique-brass bezel frame
  ctx.strokeStyle = isAlert ? "#ef4444" : "#d4b26f";
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Header strip
  ctx.fillStyle = isAlert ? "rgba(220, 38, 38, 0.36)" : "rgba(30, 58, 138, 0.56)";
  ctx.fillRect(14, 14, w - 28, 44);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 19px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("AEGIS OPTICAL SVID VERIFIER", 26, 43);

  // Status pill top-right
  ctx.fillStyle = meta.accentHex;
  ctx.fillRect(w - 164, 22, 140, 28);
  ctx.fillStyle = "#08101c";
  ctx.font = "700 13px 'Consolas', monospace";
  ctx.fillText(isAlert ? "CAGE LOCK" : "mTLS LIVE", w - 142, 41);

  // Phase banner
  ctx.fillStyle = meta.accentHex;
  ctx.font = "700 24px 'Consolas', monospace";
  ctx.fillText(meta.banner, 24, 94);

  ctx.fillStyle = "#f1f5f9";
  ctx.font = "700 17px 'Consolas', monospace";
  ctx.fillText(`STATUS : ${meta.status}`, 24, 125);
  ctx.fillText(`OPTICS : ${meta.svidRate}`, 24, 151);
  ctx.fillText(`MESH   : ${meta.mtlsStat}`, 24, 177);

  // Highlighted telemetry readout box
  ctx.fillStyle = isAlert ? "rgba(239, 68, 68, 0.25)" : "rgba(16, 185, 129, 0.2)";
  ctx.fillRect(24, 192, w - 48, 34);
  ctx.strokeStyle = isAlert ? "#ef4444" : "#10b981";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 192, w - 48, 34);
  ctx.fillStyle = isAlert ? "#fde68a" : "#a7f3d0";
  ctx.font = "700 14px 'Consolas', monospace";
  ctx.fillText(meta.threatLine, 36, 214);

  // Bottom 4 telemetry signal bars
  const labels = ["SVID", "GATE", "CAGE", "SEAL"];
  const barBaseY = 294;
  const maxBarH = 44;
  for (let i = 0; i < 4; i += 1) {
    const bx = 28 + i * 116;
    const bw = 96;
    const bh = Math.max(8, Math.round(meta.bars[i] * maxBarH));
    ctx.fillStyle = "rgba(148, 163, 184, 0.22)";
    ctx.fillRect(bx, barBaseY - maxBarH, bw, maxBarH);
    ctx.fillStyle = isAlert && i === 2 ? "#f59e0b" : meta.accentHex;
    ctx.fillRect(bx, barBaseY - bh, bw, bh);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "700 12px 'Consolas', monospace";
    ctx.fillText(labels[i], bx + 4, 308);
  }
}

/**
 * Builds a sleek triangular volumetric laser-fan wedge geometry aligned along +Z (z=0..1)
 * with zero per-frame allocations so scale.z sets exact beam reach and scale.x sets fan spread.
 */
function createLaserFanGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    // Horizontal optical fan sheet
    0, 0, 0,
    -0.36, 0, 1.0,
    0.36, 0, 1.0,
    // Crossed vertical optical fan sheet for 3D legibility from high/low camera angles
    0, 0, 0,
    0, -0.22, 1.0,
    0, 0.22, 1.0,
  ]);
  geo.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createLivingCitadelActors(): LivingCitadelEnsemble {
  const root = new THREE.Group();
  root.name = "LivingCitadelHardwareWorld";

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
  // Shared Museum-Grade Alabaster Citadel Material Palette (ZERO PointLights!)
  // ---------------------------------------------------------------------------
  const travertinePlinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf2ede3,
      roughness: 0.66,
      metalness: 0.06,
    }),
  );
  const alabasterCeramicMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf9f7f2,
      roughness: 0.26,
      metalness: 0.14,
    }),
  );
  const anodizedTitaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.28,
      metalness: 0.78,
    }),
  );
  const matteObsidianMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151c28,
      roughness: 0.42,
      metalness: 0.34,
    }),
  );
  const antiqueBrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4b26f,
      roughness: 0.25,
      metalness: 0.88,
    }),
  );
  const burnishedBrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe3c37b,
      roughness: 0.22,
      metalness: 0.9,
    }),
  );
  const emeraldCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: new THREE.Color("#059669"),
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.32,
    }),
  );

  // ---------------------------------------------------------------------------
  // ACTOR #1: Twin Automated Hex-Laser Gatekeeper Turrets & Optical SVID Verifier Gate
  // Seated cleanly at foreground-right Tier 0 plaza (x=+2.95, y=0.0, z=+8.95)
  // ---------------------------------------------------------------------------
  const gatehouseGroup = new THREE.Group();
  gatehouseGroup.name = "OpticalSvidVerifierGatehouse";
  gatehouseGroup.position.set(
    GATEHOUSE_STATION_POS.x,
    GATEHOUSE_STATION_POS.y,
    GATEHOUSE_STATION_POS.z,
  );
  gatehouseGroup.rotation.y = -0.32;
  root.add(gatehouseGroup);

  // Two-tier honed-travertine & antique-brass Gatehouse Command Dais
  const daisBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.58, 1.7, 0.12, 36)),
    travertinePlinthMat,
  );
  daisBase.position.y = 0.06;
  daisBase.receiveShadow = true;
  daisBase.castShadow = true;
  gatehouseGroup.add(daisBase);

  const daisTop = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.44, 1.5, 0.06, 36)),
    travertinePlinthMat,
  );
  daisTop.position.y = 0.15;
  daisTop.receiveShadow = true;
  gatehouseGroup.add(daisTop);

  const daisBrassRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.46, 0.034, 8, 48)),
    antiqueBrassMat,
  );
  daisBrassRim.rotation.x = Math.PI / 2;
  daisBrassRim.position.y = 0.18;
  gatehouseGroup.add(daisBrassRim);

  const daisStatusRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const daisStatusRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.62, 0.026, 8, 48)),
    daisStatusRingMat,
  );
  daisStatusRing.rotation.x = Math.PI / 2;
  daisStatusRing.position.y = 0.13;
  gatehouseGroup.add(daisStatusRing);

  // Central Optical SVID Verifier Gate Arch & Integrated Telemetry Lectern (z = -0.38)
  const verifierGateGroup = new THREE.Group();
  verifierGateGroup.name = "OpticalSvidVerifierGate";
  verifierGateGroup.position.set(0, 0.18, -0.38);
  gatehouseGroup.add(verifierGateGroup);

  const gatePillarGeo = trackGeo(new THREE.BoxGeometry(0.18, 1.72, 0.24));
  const gateTrimGeo = trackGeo(new THREE.BoxGeometry(0.045, 1.66, 0.27));
  const gateCapGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.1, 0.3));
  for (const side of [-1, 1] as const) {
    const pillar = new THREE.Mesh(gatePillarGeo, anodizedTitaniumMat);
    pillar.position.set(side * 0.72, 0.86, 0);
    pillar.castShadow = true;
    verifierGateGroup.add(pillar);

    const trim = new THREE.Mesh(gateTrimGeo, antiqueBrassMat);
    trim.position.set(side * 0.63, 0.86, 0);
    verifierGateGroup.add(trim);

    const baseCap = new THREE.Mesh(gateCapGeo, alabasterCeramicMat);
    baseCap.position.set(side * 0.72, 0.05, 0);
    verifierGateGroup.add(baseCap);

    const topCap = new THREE.Mesh(gateCapGeo, antiqueBrassMat);
    topCap.position.set(side * 0.72, 1.74, 0);
    verifierGateGroup.add(topCap);
  }

  // Sculpted Ceramic & Brass Overhead Header Bridge (cleanly below optical aperture!)
  const gateHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.74, 0.14, 0.28)),
    alabasterCeramicMat,
  );
  gateHeader.position.set(0, 1.84, 0);
  gateHeader.castShadow = true;
  verifierGateGroup.add(gateHeader);

  const gateHeaderTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.8, 0.045, 0.32)),
    antiqueBrassMat,
  );
  gateHeaderTrim.position.set(0, 1.93, 0);
  verifierGateGroup.add(gateHeaderTrim);

  // Central Optical SVID Hexagonal Aperture Assembly seated proudly atop the Header Bridge (100% open!)
  const gateOpticsGroup = new THREE.Group();
  gateOpticsGroup.position.set(0, 2.46, 0.04);
  verifierGateGroup.add(gateOpticsGroup);

  const gateOuterHexFrame = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.5, 0.058, 8, 6)),
    anodizedTitaniumMat,
  );
  gateOpticsGroup.add(gateOuterHexFrame);

  const gateBrassCollimator = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.42, 0.028, 8, 24)),
    burnishedBrassMat,
  );
  gateOpticsGroup.add(gateBrassCollimator);

  const gateOpticalRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const gateInnerHexRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.35, 0.02, 8, 6)),
    gateOpticalRingMat,
  );
  gateOpticsGroup.add(gateInnerHexRing);

  const gateLensMembraneMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const gateLensMembrane = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.34, 6)),
    gateLensMembraneMat,
  );
  gateOpticsGroup.add(gateLensMembrane);

  // SVID Relay Receiver Crystal atop Verifier Gate Crown (receives Citadel HSM issuance beam)
  const gateRelayMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: new THREE.Color("#059669"),
      emissiveIntensity: 1.0,
      roughness: 0.16,
      metalness: 0.3,
    }),
  );
  const gateRelayCrystal = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.13, 0)),
    gateRelayMat,
  );
  gateRelayCrystal.position.set(0, 3.08, 0.04);
  verifierGateGroup.add(gateRelayCrystal);

  // Integrated Cryptographic Telemetry Lectern & Procedural CanvasTexture Monitor
  const consolePedestal = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.16, 0.72, 0.44)),
    alabasterCeramicMat,
  );
  consolePedestal.position.set(0, 0.36, 0.12);
  consolePedestal.castShadow = true;
  consolePedestal.receiveShadow = true;
  verifierGateGroup.add(consolePedestal);

  const consoleBrassBand = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.22, 0.06, 0.48)),
    antiqueBrassMat,
  );
  consoleBrassBand.position.set(0, 0.74, 0.12);
  verifierGateGroup.add(consoleBrassBand);

  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(0, 1.15, 0.22);
  monitorGroup.rotation.x = -0.24;
  verifierGateGroup.add(monitorGroup);

  const monitorBezel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.26, 0.8, 0.065)),
    matteObsidianMat,
  );
  monitorBezel.castShadow = true;
  monitorGroup.add(monitorBezel);

  const monitorBrassTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.3, 0.044, 0.082)),
    antiqueBrassMat,
  );
  monitorBrassTop.position.set(0, 0.415, 0);
  monitorGroup.add(monitorBrassTop);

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
    trackGeo(new THREE.PlaneGeometry(1.16, 0.7)),
    monitorScreenMat,
  );
  monitorScreen.position.set(0, 0, 0.036);
  monitorGroup.add(monitorScreen);

  // Shared Geometries for BOTH Twin Automated Hex-Laser Gatekeeper Turrets
  const turretBaseFlangeGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.37, 0.12, 6));
  const turretColumnGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.27, 0.78, 6));
  const turretRibGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.74, 0.045));
  const turretBearingGeo = trackGeo(new THREE.TorusGeometry(0.24, 0.032, 8, 24));
  const turretChevronBarGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.024, 0.024));
  const turretYokeBaseGeo = trackGeo(new THREE.CylinderGeometry(0.21, 0.23, 0.1, 12));
  const turretYokeArmGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.44, 0.16));
  const turretTrunnionGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.055, 12));
  turretTrunnionGeo.rotateZ(Math.PI / 2);
  const turretBarrelGeo = trackGeo(new THREE.CylinderGeometry(0.165, 0.195, 0.56, 6));
  turretBarrelGeo.rotateX(Math.PI / 2);
  const turretArmorPlateGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.055, 0.42));
  const turretCheekPlateGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.15, 0.38));
  const turretCollimatorOuterGeo = trackGeo(new THREE.TorusGeometry(0.225, 0.024, 8, 6));
  const turretCollimatorLugGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.075, 0.042));
  const turretCollimatorInnerGeo = trackGeo(new THREE.TorusGeometry(0.165, 0.018, 8, 18));
  const turretIrisBladeGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.032, 0.024));
  const turretLensGeo = trackGeo(new THREE.OctahedronGeometry(0.095, 1));
  const laserFanGeo = trackGeo(createLaserFanGeometry());

  const buildHexGatekeeperTurret = (sideSign: -1 | 1): HexTurretRig => {
    const turretRoot = new THREE.Group();
    turretRoot.name = sideSign < 0 ? "HexLaserGatekeeperTurretLeft" : "HexLaserGatekeeperTurretRight";
    turretRoot.position.set(sideSign * 1.04, 0.18, 0.34);
    gatehouseGroup.add(turretRoot);

    // Sculpted Octa/Hex Pedestal Base
    const baseFlange = new THREE.Mesh(turretBaseFlangeGeo, matteObsidianMat);
    baseFlange.position.y = 0.06;
    baseFlange.castShadow = true;
    turretRoot.add(baseFlange);

    const column = new THREE.Mesh(turretColumnGeo, alabasterCeramicMat);
    column.position.y = 0.51;
    column.castShadow = true;
    column.receiveShadow = true;
    turretRoot.add(column);

    // 6 Brushed-Brass Vertical Architectural Flutes around pedestal
    for (let r = 0; r < 6; r += 1) {
      const a = (r / 6) * Math.PI * 2 + Math.PI / 6;
      const rib = new THREE.Mesh(turretRibGeo, antiqueBrassMat);
      rib.position.set(Math.cos(a) * 0.23, 0.51, Math.sin(a) * 0.23);
      rib.rotation.y = -a;
      turretRoot.add(rib);
    }

    // 3 Stacked Luminous Status LED Chevrons facing the viewer (+Z)
    const chevronMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
      }),
    );
    for (let c = 0; c < 3; c += 1) {
      const cy = 0.3 + c * 0.18;
      const leftBar = new THREE.Mesh(turretChevronBarGeo, chevronMat);
      leftBar.position.set(-0.044, cy, 0.235);
      leftBar.rotation.z = -0.34;
      turretRoot.add(leftBar);

      const rightBar = new THREE.Mesh(turretChevronBarGeo, chevronMat);
      rightBar.position.set(0.044, cy, 0.235);
      rightBar.rotation.z = 0.34;
      turretRoot.add(rightBar);
    }

    const bearing = new THREE.Mesh(turretBearingGeo, antiqueBrassMat);
    bearing.rotation.x = Math.PI / 2;
    bearing.position.y = 0.91;
    turretRoot.add(bearing);

    // Azimuth Yaw Gimbal Yoke
    const yawPivot = new THREE.Group();
    yawPivot.position.y = 0.96;
    turretRoot.add(yawPivot);

    const yokeBase = new THREE.Mesh(turretYokeBaseGeo, anodizedTitaniumMat);
    yawPivot.add(yokeBase);

    for (const s of [-1, 1] as const) {
      const arm = new THREE.Mesh(turretYokeArmGeo, anodizedTitaniumMat);
      arm.position.set(s * 0.21, 0.22, 0);
      arm.castShadow = true;
      yawPivot.add(arm);

      const trunnion = new THREE.Mesh(turretTrunnionGeo, antiqueBrassMat);
      trunnion.position.set(s * 0.255, 0.34, 0);
      yawPivot.add(trunnion);
    }

    // Elevation Pitch Gimbal Optical Emitter Barrel
    const pitchPivot = new THREE.Group();
    pitchPivot.position.set(0, 0.34, 0);
    yawPivot.add(pitchPivot);

    const barrel = new THREE.Mesh(turretBarrelGeo, matteObsidianMat);
    barrel.position.set(0, 0, 0.04);
    barrel.castShadow = true;
    pitchPivot.add(barrel);

    // Ceramic-White Dorsal & Cheek Armor Shrouds
    const dorsalPlate = new THREE.Mesh(turretArmorPlateGeo, alabasterCeramicMat);
    dorsalPlate.position.set(0, 0.185, 0.0);
    dorsalPlate.castShadow = true;
    pitchPivot.add(dorsalPlate);

    for (const s of [-1, 1] as const) {
      const cheek = new THREE.Mesh(turretCheekPlateGeo, alabasterCeramicMat);
      cheek.position.set(s * 0.18, 0.0, 0.02);
      pitchPivot.add(cheek);
    }

    // Counter-Rotating Brass Optical Collimator Rings
    const collimatorOuter = new THREE.Group();
    collimatorOuter.position.set(0, 0, 0.24);
    pitchPivot.add(collimatorOuter);

    const outerRingMesh = new THREE.Mesh(turretCollimatorOuterGeo, antiqueBrassMat);
    collimatorOuter.add(outerRingMesh);
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2;
      const lug = new THREE.Mesh(turretCollimatorLugGeo, burnishedBrassMat);
      lug.position.set(Math.cos(a) * 0.245, Math.sin(a) * 0.245, 0);
      lug.rotation.z = a - Math.PI / 2;
      collimatorOuter.add(lug);
    }

    const collimatorInner = new THREE.Group();
    collimatorInner.position.set(0, 0, 0.32);
    pitchPivot.add(collimatorInner);

    const innerRingMesh = new THREE.Mesh(turretCollimatorInnerGeo, burnishedBrassMat);
    collimatorInner.add(innerRingMesh);

    // 6 Articulated Hexagonal Aperture Iris Shutter Blades
    const irisBlades: THREE.Mesh[] = [];
    for (let b = 0; b < 6; b += 1) {
      const blade = new THREE.Mesh(turretIrisBladeGeo, anodizedTitaniumMat);
      const a = (b / 6) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.34);
      blade.rotation.z = a + Math.PI * 0.38;
      pitchPivot.add(blade);
      irisBlades.push(blade);
    }

    // Luminous Optical Emitter Core
    const emitterCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: new THREE.Color("#06b6d4"),
        emissiveIntensity: 1.15,
        roughness: 0.14,
        metalness: 0.25,
      }),
    );
    const lensCore = new THREE.Mesh(turretLensGeo, emitterCoreMat);
    lensCore.position.set(0, 0, 0.28);
    pitchPivot.add(lensCore);

    // Sweeping Translucent Optical Laser-Fan Verification Beam
    const laserFanMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const laserFanMesh = new THREE.Mesh(laserFanGeo, laserFanMat);
    laserFanMesh.position.set(0, 0, 0.35);
    laserFanMesh.scale.set(1.0, 1.0, 2.8);
    pitchPivot.add(laserFanMesh);

    const muzzleAnchor = new THREE.Object3D();
    muzzleAnchor.position.set(0, 0, 0.36);
    pitchPivot.add(muzzleAnchor);

    return {
      root: turretRoot,
      yawPivot,
      pitchPivot,
      collimatorOuter,
      collimatorInner,
      irisBlades,
      emitterCoreMat,
      chevronMat,
      laserFanMesh,
      laserFanMat,
      muzzleAnchor,
    };
  };

  const twinTurrets: readonly [HexTurretRig, HexTurretRig] = [
    buildHexGatekeeperTurret(-1),
    buildHexGatekeeperTurret(1),
  ];

  // ---------------------------------------------------------------------------
  // Elevated Illuminated mTLS Transit Arc Rail (r = 7.95, y = 1.24)
  // Guides the 4 Autonomous SPIFFE SVID Key-Courier Shuttles around the Citadel
  // ---------------------------------------------------------------------------
  const transitRailBrass = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(SHUTTLE_ORBIT_RADIUS, 0.028, 8, 96)),
    antiqueBrassMat,
  );
  transitRailBrass.rotation.x = Math.PI / 2;
  transitRailBrass.position.y = 1.18;
  root.add(transitRailBrass);

  const transitRailGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const transitRailGlow = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(SHUTTLE_ORBIT_RADIUS, 0.015, 6, 96)),
    transitRailGlowMat,
  );
  transitRailGlow.rotation.x = Math.PI / 2;
  transitRailGlow.position.y = 1.23;
  root.add(transitRailGlow);

  // ---------------------------------------------------------------------------
  // 3 Sculpted Brass-Emerald mTLS Verification Archways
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
      archGroup.position.set(0, 0.24, 6.65);
      archGroup.rotation.y = Math.PI * 0.5;
      archGroup.scale.set(1.0, 1.08, 1.18);
    } else {
      archGroup.position.set(
        Math.cos(a) * SHUTTLE_ORBIT_RADIUS,
        0.0,
        Math.sin(a) * SHUTTLE_ORBIT_RADIUS,
      );
      archGroup.rotation.y = -a + Math.PI * 0.5;
    }

    const plinth = new THREE.Mesh(archPlinthGeo, travertinePlinthMat);
    plinth.position.y = 0.14;
    plinth.receiveShadow = true;
    archGroup.add(plinth);

    const innerPillar = new THREE.Mesh(archPillarGeo, anodizedTitaniumMat);
    innerPillar.position.set(0, 1.24, -0.82);
    innerPillar.castShadow = true;
    archGroup.add(innerPillar);

    const outerPillar = new THREE.Mesh(archPillarGeo, anodizedTitaniumMat);
    outerPillar.position.set(0, 1.24, 0.82);
    outerPillar.castShadow = true;
    archGroup.add(outerPillar);

    const archSpan = new THREE.Mesh(archTopGeo, antiqueBrassMat);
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
  // ACTOR #2: 4 Autonomous SPIFFE SVID Key-Courier Shuttles (Faceted Ceramic-Gold Pods)
  // Carrying rotating Emerald X.509 certificate rings (pulsing Amber on short-TTL rotate!)
  // ---------------------------------------------------------------------------
  const shuttles: CourierShuttleRig[] = [];
  const shuttleFuselageGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.23, 0.88, 6));
  shuttleFuselageGeo.rotateX(Math.PI / 2);
  const shuttleNoseGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.28, 6));
  shuttleNoseGeo.rotateX(Math.PI / 2);
  const shuttleVisorGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.085, 0.44));
  const shuttleFinGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.04, 0.3));
  const shuttleBrassCollarGeo = trackGeo(new THREE.TorusGeometry(0.225, 0.022, 8, 6));
  const shuttleSkidGeo = trackGeo(new THREE.BoxGeometry(0.048, 0.045, 0.62));
  const thrusterGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.068, 0.14, 10));
  thrusterGeo.rotateX(Math.PI / 2);
  const certCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.145, 0));
  const certBrassRingGeo = trackGeo(new THREE.TorusGeometry(0.255, 0.018, 6, 6));
  const certGlowRingGeo = trackGeo(new THREE.TorusGeometry(0.205, 0.022, 8, 24));

  for (let i = 0; i < SHUTTLE_COUNT; i += 1) {
    const shGroup = new THREE.Group();
    shGroup.name = `SpiffeSvidCourierPod_${i + 1}`;

    const fuselage = new THREE.Mesh(shuttleFuselageGeo, alabasterCeramicMat);
    fuselage.castShadow = true;
    shGroup.add(fuselage);

    const nose = new THREE.Mesh(shuttleNoseGeo, burnishedBrassMat);
    nose.position.set(0, 0, 0.58);
    shGroup.add(nose);

    const visor = new THREE.Mesh(shuttleVisorGeo, matteObsidianMat);
    visor.position.set(0, 0.145, 0.08);
    shGroup.add(visor);

    const fin = new THREE.Mesh(shuttleFinGeo, antiqueBrassMat);
    fin.position.set(0, -0.02, -0.08);
    shGroup.add(fin);

    const brassCollar = new THREE.Mesh(shuttleBrassCollarGeo, antiqueBrassMat);
    brassCollar.position.set(0, 0, 0.16);
    shGroup.add(brassCollar);

    for (const s of [-1, 1] as const) {
      const skid = new THREE.Mesh(shuttleSkidGeo, anodizedTitaniumMat);
      skid.position.set(s * 0.16, -0.18, -0.02);
      shGroup.add(skid);
    }

    const thrusterMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.9,
      }),
    );
    const thrusterL = new THREE.Mesh(thrusterGeo, thrusterMat);
    thrusterL.position.set(-0.15, -0.01, -0.49);
    shGroup.add(thrusterL);

    const thrusterR = new THREE.Mesh(thrusterGeo, thrusterMat);
    thrusterR.position.set(0.15, -0.01, -0.49);
    shGroup.add(thrusterR);

    // Visible Rotating X.509 Certificate Ring Assembly cradled above courier pod
    const certAssembly = new THREE.Group();
    certAssembly.position.set(0, 0.42, 0);
    shGroup.add(certAssembly);

    const certCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: new THREE.Color("#059669"),
        emissiveIntensity: 1.0,
        roughness: 0.18,
        metalness: 0.3,
      }),
    );
    const certCoreMesh = new THREE.Mesh(certCoreGeo, certCoreMat);
    certAssembly.add(certCoreMesh);

    const certOuterBrassRing = new THREE.Mesh(certBrassRingGeo, antiqueBrassMat);
    certOuterBrassRing.rotation.x = Math.PI / 2;
    certAssembly.add(certOuterBrassRing);

    const certRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.92,
      }),
    );
    const certInnerGlowRing = new THREE.Mesh(certGlowRingGeo, certRingMat);
    certInnerGlowRing.rotation.x = Math.PI * 0.36;
    certAssembly.add(certInnerGlowRing);

    root.add(shGroup);
    shuttles.push({
      group: shGroup,
      certAssembly,
      certCoreMesh,
      certOuterBrassRing,
      certInnerGlowRing,
      certCoreMat,
      certRingMat,
      thrusterMat,
    });
  }

  // ---------------------------------------------------------------------------
  // ACTOR #3: Compromised Rogue Workload Node + Drop-Down Magnetic Quarantine Vault Cage
  // Suspended overhead articulated hex-ring assembly with 6 telescoping magnetic emitter
  // prongs + translucent crimson-gold holographic containment lattice curtains!
  // ---------------------------------------------------------------------------
  const rogueGroup = new THREE.Group();
  rogueGroup.name = "CompromisedWorkloadNode";
  root.add(rogueGroup);

  const rogueHullMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1521,
      emissive: new THREE.Color("#7f1d1d"),
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.78,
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
      emissiveIntensity: 0.58,
      roughness: 0.28,
      metalness: 0.52,
    }),
  );

  const rogueBody = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.4, 0)),
    rogueHullMat,
  );
  rogueBody.scale.set(1.06, 0.76, 1.28);
  rogueBody.castShadow = true;
  rogueGroup.add(rogueBody);

  const rogueEye = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.14, 12, 10)),
    rogueCoreMat,
  );
  rogueEye.position.set(0, 0.04, 0.33);
  rogueGroup.add(rogueEye);

  const finGeo = trackGeo(new THREE.ConeGeometry(0.13, 0.68, 4));
  for (let i = 0; i < 4; i += 1) {
    const fin = new THREE.Mesh(finGeo, rogueFinMat);
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    fin.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.26, -0.08);
    fin.rotation.z = a - Math.PI / 2;
    rogueGroup.add(fin);
  }

  const rogueDisruptRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.58, 0.03, 8, 24)),
    rogueCoreMat,
  );
  rogueDisruptRing.rotation.x = Math.PI * 0.42;
  rogueGroup.add(rogueDisruptRing);

  // Recessed Hexagonal Magnetic Anchor Pad at (-1.85, 0.0, +9.25)
  const trapPadGroup = new THREE.Group();
  trapPadGroup.name = "MagneticQuarantineVaultAssembly";
  trapPadGroup.position.set(ROGUE_TRAP_CENTER.x, 0.0, ROGUE_TRAP_CENTER.z);
  root.add(trapPadGroup);

  const trapBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.26, 1.38, 0.1, 6)),
    anodizedTitaniumMat,
  );
  trapBase.position.y = 0.05;
  trapBase.receiveShadow = true;
  trapPadGroup.add(trapBase);

  const trapBezel = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.24, 0.044, 8, 6)),
    antiqueBrassMat,
  );
  trapBezel.rotation.x = Math.PI / 2;
  trapBezel.position.y = 0.105;
  trapPadGroup.add(trapBezel);

  const trapSocketMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x0d9488,
      transparent: true,
      opacity: 0.85,
    }),
  );
  const trapSocketGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 6));
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const socket = new THREE.Mesh(trapSocketGeo, trapSocketMat);
    socket.position.set(Math.cos(a) * 1.06, 0.11, Math.sin(a) * 1.06);
    trapPadGroup.add(socket);
  }

  const trapReticle = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.46, 0.62, 6)),
    trapSocketMat,
  );
  trapReticle.rotation.x = -Math.PI / 2;
  trapReticle.position.y = 0.108;
  trapPadGroup.add(trapReticle);

  // Suspended Overhead Articulated Hex-Ring Containment Assembly
  const overheadCageCrown = new THREE.Group();
  overheadCageCrown.name = "DropDownMagneticQuarantineCage";
  overheadCageCrown.position.y = 3.68;
  trapPadGroup.add(overheadCageCrown);

  const cageChassisRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.12, 0.082, 8, 6)),
    anodizedTitaniumMat,
  );
  cageChassisRing.rotation.x = Math.PI / 2;
  cageChassisRing.castShadow = true;
  overheadCageCrown.add(cageChassisRing);

  const cageCeramicCapGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.09, 0.18));
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const cap = new THREE.Mesh(cageCeramicCapGeo, alabasterCeramicMat);
    cap.position.set(Math.cos(a) * 0.98, 0.09, Math.sin(a) * 0.98);
    cap.rotation.y = -a + Math.PI / 2;
    cap.castShadow = true;
    overheadCageCrown.add(cap);
  }

  const cageInnerBrassRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.92, 0.04, 8, 24)),
    antiqueBrassMat,
  );
  cageInnerBrassRing.rotation.x = Math.PI / 2;
  cageInnerBrassRing.position.y = -0.02;
  overheadCageCrown.add(cageInnerBrassRing);

  const cageCrownHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.85,
    }),
  );
  const cageCrownHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.18, 0.028, 8, 6)),
    cageCrownHaloMat,
  );
  cageCrownHalo.rotation.x = Math.PI / 2;
  cageCrownHalo.position.y = 0.04;
  overheadCageCrown.add(cageCrownHalo);

  const cageTopHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.58, 0.032, 8, 6)),
    antiqueBrassMat,
  );
  cageTopHalo.rotation.x = Math.PI / 2;
  cageTopHalo.position.y = 0.28;
  overheadCageCrown.add(cageTopHalo);

  const strutGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.28, 0.44));
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    const strut = new THREE.Mesh(strutGeo, matteObsidianMat);
    strut.position.set(Math.cos(a) * 0.78, 0.18, Math.sin(a) * 0.78);
    strut.rotation.y = -a + Math.PI / 2;
    strut.rotation.x = 0.35;
    overheadCageCrown.add(strut);
  }

  // 6 Articulated Telescoping Magnetic Emitter Prongs (compact when stowed, full clamp when dropped!)
  const prongs: CageProngRig[] = [];
  const prongSleeveGeo = trackGeo(new THREE.BoxGeometry(0.125, 0.48, 0.15));
  const prongPistonGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.048, 1.0, 8));
  const prongClawBodyGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.22, 0.18));
  const prongTipGeo = trackGeo(new THREE.ConeGeometry(0.068, 0.24, 6));
  prongTipGeo.rotateX(Math.PI);

  const prongEmitterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: new THREE.Color("#dc2626"),
      emissiveIntensity: 0.4,
      roughness: 0.2,
      metalness: 0.35,
    }),
  );

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const mount = new THREE.Group();
    mount.position.set(Math.cos(a) * 1.08, -0.06, Math.sin(a) * 1.08);
    // Align local +Z radially outward so positive rotation.x tilts prong outward, negative clamps inward
    mount.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
    overheadCageCrown.add(mount);

    const hinge = new THREE.Group();
    mount.add(hinge);

    const sleeve = new THREE.Mesh(prongSleeveGeo, anodizedTitaniumMat);
    sleeve.position.y = -0.24;
    sleeve.castShadow = true;
    hinge.add(sleeve);

    // Telescoping antique-brass piston shaft (unit height 1.0, shifted so scale.y extends straight down)
    const piston = new THREE.Mesh(prongPistonGeo, antiqueBrassMat);
    piston.position.y = -0.52;
    hinge.add(piston);

    // Lower Magnetic Emitter Claw Assembly
    const claw = new THREE.Group();
    claw.position.y = -0.74;
    hinge.add(claw);

    const clawBody = new THREE.Mesh(prongClawBodyGeo, matteObsidianMat);
    claw.add(clawBody);

    const clawEmitter = new THREE.Mesh(prongTipGeo, prongEmitterMat);
    clawEmitter.position.set(0, -0.18, -0.02);
    claw.add(clawEmitter);

    prongs.push({ hinge, piston, claw });
  }

  // Translucent Holographic Containment Lattice Curtains & Crimson-Gold Lock Arc Rings
  const latticeGroup = new THREE.Group();
  latticeGroup.position.y = 0.11;
  trapPadGroup.add(latticeGroup);

  const cageBarMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const cageRingCrimsonMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.92,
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

  // 6 Vertical Amber-Gold Lattice Ribs (unit height 1.0, scaled to exact clamped span)
  const latticeRibGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 1.0, 6));
  const latticeRibs: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(latticeRibGeo, cageBarMat);
    rib.position.set(Math.cos(a) * 1.02, 0.5, Math.sin(a) * 1.02);
    latticeGroup.add(rib);
    latticeRibs.push(rib);
  }

  // Hexagonal Translucent Holographic Containment Curtain
  const cageFieldShell = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.02, 1.02, 1.0, 6, 1, true)),
    cageFieldMat,
  );
  cageFieldShell.position.y = 0.5;
  latticeGroup.add(cageFieldShell);

  // 3 Pulsing Counter-Rotating Crimson-Gold Lock Arc Rings
  const cageRingLow = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.08, 0.04, 8, 6)),
    cageRingCrimsonMat,
  );
  cageRingLow.rotation.x = Math.PI / 2;
  latticeGroup.add(cageRingLow);

  const cageRingMid = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.13, 0.044, 8, 24)),
    cageBarMat,
  );
  cageRingMid.rotation.x = Math.PI / 2;
  latticeGroup.add(cageRingMid);

  const cageRingTop = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.06, 0.042, 8, 6)),
    cageRingCrimsonMat,
  );
  cageRingTop.rotation.x = Math.PI / 2;
  latticeGroup.add(cageRingTop);

  // ---------------------------------------------------------------------------
  // Converging Hex-Laser Beams & SVID Issuance Beam (Zero-Allocation Unit Cylinders)
  // ---------------------------------------------------------------------------
  const unitBeamGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 1.0, 8, 1, true));
  unitBeamGeo.rotateX(Math.PI / 2);

  const turretBeamMatL = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
  );
  const turretBeamMatR = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
  );
  const cageLockArcMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.88,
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

  const turretBeamL = new THREE.Mesh(unitBeamGeo, turretBeamMatL);
  const turretBeamR = new THREE.Mesh(unitBeamGeo, turretBeamMatR);
  const cageLockArcL = new THREE.Mesh(unitBeamGeo, cageLockArcMat);
  const cageLockArcR = new THREE.Mesh(unitBeamGeo, cageLockArcMat);
  const svidIssuanceBeam = new THREE.Mesh(unitBeamGeo, svidBeamMat);
  root.add(turretBeamL, turretBeamR, cageLockArcL, cageLockArcR, svidIssuanceBeam);

  // ---------------------------------------------------------------------------
  // Emerald Zero-Trust Verified Crown Seal (Crowning Central Citadel HSM Core)
  // ---------------------------------------------------------------------------
  const crownSealGroup = new THREE.Group();
  crownSealGroup.name = "EmeraldVerifiedCrownSeal";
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
    antiqueBrassMat,
  );
  crownOuterRing.rotation.x = Math.PI / 2;
  crownSealGroup.add(crownOuterRing);

  const crownInnerEmeraldRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.48, 0.044, 10, 48)),
    crownEmeraldMat,
  );
  crownInnerEmeraldRing.rotation.x = Math.PI / 2;
  crownSealGroup.add(crownInnerEmeraldRing);

  const crestGeo = trackGeo(new THREE.OctahedronGeometry(0.18, 0));
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const crest = new THREE.Mesh(crestGeo, crownEmeraldMat);
    crest.scale.set(0.85, 1.45, 0.85);
    crest.position.set(Math.cos(a) * 1.66, 0.18, Math.sin(a) * 1.66);
    crownSealGroup.add(crest);
  }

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

  // Pre-allocated scratch vectors & colors for zero-allocation per-frame updates
  const vecFrom = new THREE.Vector3();
  const vecTo = new THREE.Vector3();
  const vecMid = new THREE.Vector3();
  const muzzlePosL = new THREE.Vector3();
  const muzzlePosR = new THREE.Vector3();
  const relayWorldPos = new THREE.Vector3();
  const coreTopPos = new THREE.Vector3(0, 3.3, 0);
  const archPulses: [number, number, number] = [0, 0, 0];
  const colorEmerald = new THREE.Color(0x10b981);
  const colorBrightEmerald = new THREE.Color(0x34d399);
  const colorCyan = new THREE.Color(0x22d3ee);
  const colorAmber = new THREE.Color(0xf59e0b);
  const colorCrimson = new THREE.Color(0xef4444);
  const colorWork = new THREE.Color();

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

  // Keep emeraldCoreMat active on central relay accent so unused-local lint stays clean
  const gateCrestAccent = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.16, 0.018, 6, 18)),
    emeraldCoreMat,
  );
  gateCrestAccent.rotation.x = Math.PI / 2;
  gateCrestAccent.position.set(0, 3.08, 0.04);
  verifierGateGroup.add(gateCrestAccent);

  // ---------------------------------------------------------------------------
  // Zero-Allocation Per-Frame Update
  // ---------------------------------------------------------------------------
  const update = (snapshot: Readonly<CitadelDirectorSnapshot>, duskMode: boolean): void => {
    const emissiveBoost = duskMode ? 1.25 : 1.0;
    const qLock = snapshot.quarantineLock;
    const isQuarantine = qLock > 0.35;

    // 1. Redraw procedural CanvasTexture ONLY when active phase changes
    if (renderedPhase !== snapshot.phase && screenCtx && screenTexture) {
      drawConsoleScreen(screenCtx, 512, 320, snapshot.phase);
      screenTexture.needsUpdate = true;
      renderedPhase = snapshot.phase;
    }

    // 2. Twin Automated Hex-Laser Gatekeeper Turrets & Optical SVID Verifier Gate
    gateBrassCollimator.rotation.z = snapshot.totalElapsedSec * 0.95;
    gateInnerHexRing.rotation.z = -snapshot.totalElapsedSec * 1.3;
    gateRelayCrystal.rotation.y = snapshot.totalElapsedSec * 1.8;

    if (isQuarantine) {
      daisStatusRingMat.color.setHex(0xef4444);
      gateOpticalRingMat.color.setHex(0xef4444);
      gateLensMembraneMat.color.setHex(0xdc2626);
      gateLensMembraneMat.opacity = 0.28 + 0.14 * Math.abs(Math.sin(snapshot.laserSweepPhase * 1.6));
      gateRelayMat.color.setHex(0xf59e0b);
      gateRelayMat.emissive.setHex(0xd97706);
      transitRailGlowMat.color.setHex(0xf59e0b);
    } else if (snapshot.phase === "mtls-verify") {
      daisStatusRingMat.color.setHex(0x06b6d4);
      gateOpticalRingMat.color.setHex(0x22d3ee);
      gateLensMembraneMat.color.setHex(0x06b6d4);
      gateLensMembraneMat.opacity = 0.26;
      gateRelayMat.color.setHex(0x22d3ee);
      gateRelayMat.emissive.setHex(0x0891b2);
      transitRailGlowMat.color.setHex(0x22d3ee);
    } else {
      daisStatusRingMat.color.setHex(0x10b981);
      gateOpticalRingMat.color.setHex(0x34d399);
      gateLensMembraneMat.color.setHex(0x10b981);
      gateLensMembraneMat.opacity = 0.2;
      gateRelayMat.color.setHex(0x10b981);
      gateRelayMat.emissive.setHex(0x059669);
      transitRailGlowMat.color.setHex(0x14b8a6);
    }
    gateRelayMat.emissiveIntensity = (0.85 + snapshot.svidIssuance * 0.65) * emissiveBoost;

    for (let i = 0; i < 2; i += 1) {
      const tPose = snapshot.turrets[i];
      const rig = twinTurrets[i];
      rig.yawPivot.rotation.y = tPose.yaw;
      rig.pitchPivot.rotation.x = tPose.pitch;
      rig.collimatorOuter.rotation.z = tPose.collimatorSpin;
      rig.collimatorInner.rotation.z = -tPose.collimatorSpin * 1.45;

      // Expand/contract the 6 hexagonal aperture iris blades dynamically
      const irisRadius = 0.088 + tPose.irisOpen * 0.068;
      for (let b = 0; b < 6; b += 1) {
        const a = (b / 6) * Math.PI * 2;
        const blade = rig.irisBlades[b];
        blade.position.x = Math.cos(a) * irisRadius;
        blade.position.y = Math.sin(a) * irisRadius;
        blade.rotation.z = a + Math.PI * (0.3 + tPose.irisOpen * 0.16);
      }

      // Snap laser fan & emitter color from cyan/emerald verification to crimson pulse-lock on breach!
      const crimsonPulse = 0.65 + 0.35 * Math.sin(snapshot.laserSweepPhase * 2.4 + i * Math.PI);
      if (tPose.alertIntensity > 0.45) {
        rig.emitterCoreMat.color.copy(colorCrimson);
        rig.emitterCoreMat.emissive.copy(colorCrimson);
        rig.emitterCoreMat.emissiveIntensity = (1.1 + crimsonPulse * 0.8) * emissiveBoost;
        rig.chevronMat.color.copy(colorCrimson);
        rig.laserFanMat.color.copy(colorCrimson);
        rig.laserFanMat.opacity = 0.26 + crimsonPulse * 0.18;
        rig.laserFanMesh.scale.set(0.45, 0.45, 3.3);
        rig.laserFanMesh.rotation.y = 0;
      } else {
        colorWork.copy(i === 0 ? colorCyan : colorBrightEmerald);
        rig.emitterCoreMat.color.copy(colorWork);
        rig.emitterCoreMat.emissive.copy(colorWork);
        rig.emitterCoreMat.emissiveIntensity = (0.85 + snapshot.mtlsVerify * 0.65) * emissiveBoost;
        rig.chevronMat.color.copy(colorWork);
        rig.laserFanMat.color.copy(colorWork);
        rig.laserFanMat.opacity = 0.16 + snapshot.mtlsVerify * 0.18;
        rig.laserFanMesh.scale.set(0.95 + snapshot.mtlsVerify * 0.35, 0.9, 2.75);
        rig.laserFanMesh.rotation.y = tPose.laserFanSweep;
      }
    }

    // Update Gatehouse matrices once to read exact world positions of both turret muzzles & relay
    gatehouseGroup.updateMatrixWorld(true);
    muzzlePosL.set(0, 0, 0);
    twinTurrets[0].muzzleAnchor.localToWorld(muzzlePosL);
    muzzlePosR.set(0, 0, 0);
    twinTurrets[1].muzzleAnchor.localToWorld(muzzlePosR);

    // Project dual precision optical verification / crimson pulse-lock beams from both turrets!
    vecTo.set(
      snapshot.turrets[0].targetX,
      snapshot.turrets[0].targetY,
      snapshot.turrets[0].targetZ,
    );
    if (isQuarantine) {
      const pulseW = 0.95 + 0.35 * Math.abs(Math.sin(snapshot.laserSweepPhase * 2.5));
      turretBeamMatL.color.copy(colorCrimson);
      turretBeamMatR.color.copy(colorAmber);
      turretBeamMatL.opacity = 0.72 + 0.24 * qLock;
      turretBeamMatR.opacity = 0.68 + 0.24 * qLock;
      aimUnitBeam(turretBeamL, muzzlePosL, vecTo, pulseW);
      aimUnitBeam(turretBeamR, muzzlePosR, vecTo, pulseW * 0.9);
    } else {
      turretBeamMatL.color.copy(colorCyan);
      turretBeamMatR.color.copy(colorBrightEmerald);
      const beamOp = 0.34 + snapshot.mtlsVerify * 0.44;
      turretBeamMatL.opacity = beamOp;
      turretBeamMatR.opacity = beamOp;
      const beamW = 0.55 + snapshot.mtlsVerify * 0.22;
      aimUnitBeam(turretBeamL, muzzlePosL, vecTo, beamW);
      aimUnitBeam(turretBeamR, muzzlePosR, vecTo, beamW);
    }

    // 3. Four Autonomous SPIFFE SVID Key-Courier Shuttles & mTLS Archway Pulses
    let archMax0 = 0;
    let archMax1 = 0;
    let archMax2 = 0;
    for (let i = 0; i < SHUTTLE_COUNT; i += 1) {
      const shPose = snapshot.shuttles[i];
      const rig = shuttles[i];
      rig.group.position.set(shPose.x, shPose.y, shPose.z);
      rig.group.rotation.set(0, shPose.yaw, shPose.bankRoll);

      rig.certAssembly.position.y = shPose.certRingBobY;
      rig.certCoreMesh.rotation.y = shPose.certRingSpinY;
      rig.certOuterBrassRing.rotation.z = -shPose.certRingSpinY * 0.85;
      rig.certInnerGlowRing.rotation.z = shPose.certRingSpinY * 1.4;
      rig.certInnerGlowRing.rotation.x = Math.PI * 0.36 + shPose.certRingTilt;

      // Dynamic short-TTL amber rotation color shift -> snaps crisply back to bright emerald!
      const amberMix = shPose.ttlRotationAmber;
      colorWork.copy(colorEmerald).lerp(colorAmber, amberMix);
      rig.certCoreMat.color.copy(colorWork);
      rig.certCoreMat.emissive.copy(colorWork);
      rig.certCoreMat.emissiveIntensity =
        (0.85 + amberMix * 0.85 + shPose.archVerifyPulse * 0.55) * emissiveBoost;

      colorWork.copy(colorBrightEmerald).lerp(colorAmber, amberMix);
      rig.certRingMat.color.copy(colorWork);
      rig.certRingMat.opacity = 0.78 + amberMix * 0.2 + shPose.archVerifyPulse * 0.15;

      rig.thrusterMat.color.copy(amberMix > 0.45 ? colorAmber : colorCyan);
      rig.thrusterMat.opacity = 0.7 + shPose.archVerifyPulse * 0.3;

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
      archways[i].scanRingMat.opacity = 0.35 + p * 0.62;
      archways[i].scanRingMat.color.setHex(p > 0.72 ? 0x34d399 : 0x06b6d4);
      archways[i].keystoneMat.emissiveIntensity = (0.48 + p * 1.15) * emissiveBoost;
    }

    // 4. Compromised Rogue Workload Node & Drop-Down Magnetic Quarantine Vault Cage
    const r = snapshot.rogue;
    rogueGroup.position.set(r.x, r.y, r.z);
    rogueGroup.rotation.set(r.pitch, r.yaw, r.roll);
    rogueDisruptRing.rotation.z = snapshot.cageSpinAngle * 1.65;
    rogueHullMat.emissiveIntensity = (0.28 + r.threatGlow * 1.08) * emissiveBoost;

    const cagePose = snapshot.quarantineCage;
    overheadCageCrown.position.y = cagePose.crownY;
    cageInnerBrassRing.rotation.z = cagePose.ringSpinAngle;
    cageTopHalo.rotation.z = -cagePose.ringSpinAngle * 0.65;

    // Update 6 articulated telescoping magnetic emitter prongs (tucked stowed, flush y=0.14 sockets when clamped!)
    const pistonLength = 0.12 + cagePose.prongExtend * 1.38;
    for (let i = 0; i < 6; i += 1) {
      const pr = prongs[i];
      pr.hinge.rotation.x = cagePose.prongClampRad;
      pr.piston.scale.set(1, pistonLength, 1);
      pr.piston.position.y = -0.48 - pistonLength * 0.5;
      pr.claw.position.y = -0.48 - pistonLength;
    }

    const pulseWave = 0.5 + 0.5 * Math.sin(cagePose.pulsePhase);
    if (cagePose.dropProgress > 0.25) {
      cageCrownHaloMat.color.copy(colorCrimson);
      trapSocketMat.color.copy(pulseWave > 0.5 ? colorCrimson : colorAmber);
      prongEmitterMat.color.copy(colorCrimson);
      prongEmitterMat.emissive.copy(colorCrimson);
      prongEmitterMat.emissiveIntensity = (0.75 + pulseWave * 0.95) * emissiveBoost;
    } else {
      cageCrownHaloMat.color.setHex(0x14b8a6);
      trapSocketMat.color.setHex(0x0d9488);
      prongEmitterMat.color.setHex(0x14b8a6);
      prongEmitterMat.emissive.setHex(0x0d9488);
      prongEmitterMat.emissiveIntensity = 0.45 * emissiveBoost;
    }

    const latOp = cagePose.latticeOpacity;
    if (latOp > 0.02) {
      latticeGroup.visible = true;
      const spanH = Math.max(0.25, cagePose.crownY - 0.16);
      cageFieldShell.scale.set(1, spanH, 1);
      cageFieldShell.position.y = spanH * 0.5;
      for (let i = 0; i < latticeRibs.length; i += 1) {
        latticeRibs[i].scale.set(1, spanH, 1);
        latticeRibs[i].position.y = spanH * 0.5;
      }

      cageRingLow.position.y = spanH * 0.18;
      cageRingMid.position.y = spanH * 0.52;
      cageRingTop.position.y = spanH * 0.86;
      cageRingLow.rotation.z = cagePose.ringSpinAngle;
      cageRingMid.rotation.z = -cagePose.ringSpinAngle * 1.3;
      cageRingTop.rotation.z = cagePose.ringSpinAngle * 0.9;

      cageBarMat.opacity = (0.42 + 0.54 * pulseWave) * latOp;
      cageRingCrimsonMat.opacity = (0.48 + 0.48 * (1 - pulseWave)) * latOp;
      cageFieldMat.opacity = (0.14 + 0.15 * pulseWave) * latOp;

      // Crossed crimson-gold magnetic clamp arcs from floor pad sockets onto clamped rogue node
      const sweepOffset = Math.sin(cagePose.pulsePhase * 0.9) * 0.36;
      vecFrom.set(ROGUE_TRAP_CENTER.x - 1.04, 0.18, ROGUE_TRAP_CENTER.z + 0.36);
      vecTo.set(r.x, r.y + sweepOffset, r.z);
      aimUnitBeam(cageLockArcL, vecFrom, vecTo, 0.68);

      vecFrom.set(ROGUE_TRAP_CENTER.x + 1.04, 0.18, ROGUE_TRAP_CENTER.z - 0.36);
      vecTo.set(r.x, r.y - sweepOffset, r.z);
      aimUnitBeam(cageLockArcR, vecFrom, vecTo, 0.68);
      cageLockArcMat.opacity = (0.55 + 0.4 * pulseWave) * latOp;
    } else {
      latticeGroup.visible = false;
      cageLockArcL.visible = false;
      cageLockArcR.visible = false;
    }

    // 5. SPIFFE SVID Issuance Telemetry Beam (Citadel HSM Core -> Optical Verifier Gate Relay)
    if (snapshot.svidIssuance > 0.35 && qLock < 0.35) {
      relayWorldPos.set(0, 0, 0);
      gateRelayCrystal.localToWorld(relayWorldPos);
      aimUnitBeam(svidIssuanceBeam, coreTopPos, relayWorldPos, 0.52);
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
    crownEmeraldMat.emissiveIntensity = (0.38 + seal * 1.35) * emissiveBoost;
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
