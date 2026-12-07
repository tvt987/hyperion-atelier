import * as THREE from 'three';
import {
  CBF_HAZARD_CENTER,
  CBF_HAZARD_RADIUS_M,
  CBF_SAFETY_MARGIN_M,
  GCS_LAUNCH_LOCAL_OFFSET,
  GCS_PAD_WORLD_XZ,
  SAR_TARGET_WORLD_XZ,
  UGV_PATROL_RADIUS_M,
  type HeroNavLedMode,
  type PadBeaconMode,
  type SwarmActivityFrame,
  type SwarmActivityPhaseId,
} from '../engines/swarmActivityDirector';
import { createVolumetricFieldMaterial, updateVolumetricFieldUniforms } from './glslShaderLibrary';
import type { DisposableRegistry } from './proceduralPbrFoundry';
import type { TacticalPropMaterials } from './stratosGeometry';
import { createWindShearLidarMaterial, sampleAlpineCanyonHeight } from './stratosShaders';

export interface LivingActorsExternalTargets {
  readonly jammerWorldPos: readonly [number, number, number];
  readonly jammerEnabled: boolean;
  readonly swarmCentroidWorldPos: readonly [number, number, number];
}

export interface LivingSwarmActorsRig {
  readonly rootGroup: THREE.Group;
  readonly gcsPadGroup: THREE.Group;
  readonly hivePodGroup: THREE.Group;
  readonly antiJamRadarGroup: THREE.Group;
  readonly relayRoverGroup: THREE.Group;
  readonly gcsDeckWorldY: number;
  readonly sarTargetGroundY: number;
  readonly gcsWorldAnchor: readonly [number, number, number];
  readonly getRadarFeedWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  readonly getRoverOpticsWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  readonly update: (
    frame: Readonly<SwarmActivityFrame>,
    dt: number,
    motionScale: number,
    externalTargets?: LivingActorsExternalTargets,
  ) => void;
}

interface RadarConsoleRig {
  readonly group: THREE.Group;
  readonly canvas: HTMLCanvasElement | null;
  readonly ctx: CanvasRenderingContext2D | null;
  readonly texture: THREE.CanvasTexture | null;
  readonly draw: (frame: Readonly<SwarmActivityFrame>) => void;
}

interface SwarmHivePodRig {
  readonly group: THREE.Group;
  readonly leftClamDoorPivot: THREE.Group;
  readonly rightClamDoorPivot: THREE.Group;
  readonly leftPistons: readonly THREE.Mesh[];
  readonly rightPistons: readonly THREE.Mesh[];
  readonly liftTrays: readonly THREE.Group[];
  readonly standbyRotors: readonly THREE.Group[];
  readonly hiveBeaconMat: THREE.MeshStandardMaterial;
  readonly bayCurtainMat: THREE.MeshBasicMaterial;
  readonly radarConsole: RadarConsoleRig;
}

interface AntiJamRadarRig {
  readonly group: THREE.Group;
  readonly azimuthGroup: THREE.Group;
  readonly elevationGroup: THREE.Group;
  readonly feedOrigin: THREE.Object3D;
  readonly beamConeMesh: THREE.Mesh;
  readonly beamConeMat: THREE.MeshBasicMaterial;
  readonly pulseRings: readonly THREE.Mesh[];
  readonly statusLedMat: THREE.MeshStandardMaterial;
  readonly baseRingMat: THREE.MeshBasicMaterial;
}

interface AlpineRelayRoverRig {
  readonly group: THREE.Group;
  readonly roadWheels: readonly THREE.Mesh[];
  readonly mastPivot: THREE.Group;
  readonly turretHeadGroup: THREE.Group;
  readonly lidarPuckMesh: THREE.Mesh;
  readonly opticsOrigin: THREE.Object3D;
  readonly laserBeamMesh: THREE.Mesh;
  readonly laserBeamMat: THREE.MeshBasicMaterial;
  readonly statusStripMat: THREE.MeshStandardMaterial;
}

interface HeroSarDroneRig {
  readonly group: THREE.Group;
  readonly rotors: readonly THREE.Group[];
  readonly navLedMat: THREE.MeshStandardMaterial;
  readonly lidarConeMesh: THREE.Mesh;
  readonly lidarConeMat: THREE.ShaderMaterial;
}

const COLOR_EMERALD_HEX = 0x34d399;
const COLOR_CYAN_HEX = 0x38bdf8;
const COLOR_AMBER_HEX = 0xfbbf24;
const COLOR_CRIMSON_HEX = 0xf43f5e;
const COLOR_RTB_HEX = 0x10b981;

const HIVE_LOCAL_POS: readonly [number, number, number] = [1.45, 0.22, -0.45];
const HIVE_LOCAL_YAW = 0.24;
const RADAR_TOWER_LOCAL_POS: readonly [number, number, number] = [3.85, 0.22, -3.25];

/**
 * Computes the grounded elevation for the SE Alpine ridge Autonomous Swarm Hive Overlook
 * so that every corner of the structural concrete deck sits solidly anchored into terrain.
 */
export function computeGcsPadDeckY(): number {
  const [cx, cz] = GCS_PAD_WORLD_XZ;
  let maxGround = sampleAlpineCanyonHeight(cx, cz);
  const sampleOffsets: ReadonlyArray<readonly [number, number]> = [
    [-6.2, -5.6],
    [6.2, -5.6],
    [-6.2, 5.6],
    [6.2, 5.6],
    [0, -6.2],
    [6.2, 0],
  ];
  for (let i = 0; i < sampleOffsets.length; i++) {
    const h = sampleAlpineCanyonHeight(cx + sampleOffsets[i][0], cz + sampleOffsets[i][1]);
    if (h > maxGround) maxGround = h;
  }
  return maxGround + 0.55;
}

/**
 * Builds the ruggedized procedural CanvasTexture Boids/CBF Radar & Hive Bay Diagnostic Display
 * integrated directly onto the front armored avionics bulkhead of the Autonomous Swarm Hive Pod.
 */
function createIntegratedHiveConsoleRig(
  reg: DisposableRegistry,
  mats: TacticalPropMaterials,
): RadarConsoleRig {
  const group = new THREE.Group();
  group.name = 'hive-boids-cbf-radar-display';

  const hasDocument = typeof document !== 'undefined';
  const canvas = hasDocument ? document.createElement('canvas') : null;
  let ctx: CanvasRenderingContext2D | null = null;
  let texture: THREE.CanvasTexture | null = null;

  if (canvas) {
    canvas.width = 512;
    canvas.height = 384;
    ctx = canvas.getContext('2d');
    texture = reg.track(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
  }

  // Armored bezel housing + titanium sun-hood bolted flush onto Hive front face
  const bezelGeo = reg.track(new THREE.BoxGeometry(2.22, 1.38, 0.16));
  const bezel = new THREE.Mesh(bezelGeo, mats.obsidianMetal);
  bezel.castShadow = true;
  group.add(bezel);

  const hoodTopGeo = reg.track(new THREE.BoxGeometry(2.28, 0.06, 0.34));
  const hoodTop = new THREE.Mesh(hoodTopGeo, mats.brushedTitanium);
  hoodTop.position.set(0, 0.71, 0.1);
  group.add(hoodTop);

  const stripGeo = reg.track(new THREE.BoxGeometry(0.055, 1.18, 0.06));
  for (const sx of [-1.07, 1.07]) {
    const strip = new THREE.Mesh(stripGeo, mats.cyanEmissive);
    strip.position.set(sx, 0, 0.09);
    group.add(strip);
  }

  const screenGeo = reg.track(new THREE.PlaneGeometry(2.02, 1.22));
  const screenMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: texture ?? undefined,
    }),
  );
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, 0, 0.092);
  group.add(screenMesh);

  const phaseTitleMap: Record<SwarmActivityPhaseId, string> = {
    swarm_launch: '01 HIVE LAUNCH',
    lidar_sar_sweep: '02 LIDAR + UGV',
    cbf_evade: '03 ANTI-JAM CBF',
    target_rtb: '04 TARGET & RTB',
  };

  const phaseAccentMap: Record<SwarmActivityPhaseId, string> = {
    swarm_launch: '#34d399',
    lidar_sar_sweep: '#38bdf8',
    cbf_evade: '#f43f5e',
    target_rtb: '#10b981',
  };

  const draw = (frame: Readonly<SwarmActivityFrame>): void => {
    if (!ctx || !canvas || !texture) return;

    const w = canvas.width;
    const h = canvas.height;
    const accent = phaseAccentMap[frame.phase];

    ctx.fillStyle = '#07120d';
    ctx.fillRect(0, 0, w, h);

    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.14)';
    ctx.lineWidth = 1;
    for (let gx = 24; gx < w; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, 46);
      ctx.lineTo(gx, h - 14);
      ctx.stroke();
    }
    for (let gy = 56; gy < h; gy += 32) {
      ctx.beginPath();
      ctx.moveTo(14, gy);
      ctx.lineTo(w - 14, gy);
      ctx.stroke();
    }

    // Header banner
    ctx.fillStyle = '#0e2119';
    ctx.fillRect(10, 10, w - 20, 34);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, w - 20, 34);

    ctx.fillStyle = '#edf3ee';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('STRATOS // HIVE-AESA C2', 20, 32);

    ctx.fillStyle = accent;
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(phaseTitleMap[frame.phase], w - 18, 32);
    ctx.textAlign = 'left';

    // Circular radar scope on left side
    const cx = 162;
    const cy = 216;
    const maxR = 130;

    ctx.fillStyle = 'rgba(10, 28, 22, 0.92)';
    ctx.beginPath();
    ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
    ctx.fill();

    for (let rIdx = 1; rIdx <= 3; rIdx++) {
      ctx.strokeStyle = rIdx === 3 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(52, 211, 153, 0.34)';
      ctx.lineWidth = rIdx === 3 ? 2 : 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, (maxR * rIdx) / 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - maxR, cy);
    ctx.lineTo(cx + maxR, cy);
    ctx.moveTo(cx, cy - maxR);
    ctx.lineTo(cx, cy + maxR);
    ctx.stroke();

    // Rotating phosphor sweep wedge
    const sweep = frame.radarSweepAngleRad;
    ctx.fillStyle =
      frame.phase === 'cbf_evade' ? 'rgba(244, 63, 94, 0.24)' : 'rgba(52, 211, 153, 0.22)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR, sweep - 0.55, sweep);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * maxR, cy + Math.sin(sweep) * maxR);
    ctx.stroke();

    // CBF Hazard Exclusion Ring on scope when active
    if (frame.cbfHazard.intensity > 0.08) {
      const hR = 38 + frame.cbfHazard.ringPulse * 6;
      ctx.fillStyle = `rgba(244, 63, 94, ${0.28 * frame.cbfHazard.intensity})`;
      ctx.beginPath();
      ctx.arc(cx, cy, hR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, hR + 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Target Lock marker in Phase 4
    if (frame.sarTarget.lockStrength > 0.25) {
      const tx = cx - 42;
      const ty = cy + 28;
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(tx, ty, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#34d399';
      ctx.fillRect(tx - 4, ty - 4, 8, 8);
    }

    // Plot the 3 Hero SAR Drones + velocity vectors
    for (let i = 0; i < 3; i++) {
      const d = frame.heroDrones[i];
      const rx = cx + Math.max(-106, Math.min(106, (d.position[0] - 42) * 2.1));
      const ry = cy + Math.max(-106, Math.min(106, (d.position[2] - 42) * 2.1));

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - Math.sin(d.yawRad) * 18, ry - Math.cos(d.yawRad) * 18);
      ctx.stroke();

      ctx.fillStyle =
        frame.phase === 'cbf_evade'
          ? '#fbbf24'
          : frame.phase === 'lidar_sar_sweep'
            ? '#38bdf8'
            : '#34d399';
      ctx.beginPath();
      ctx.arc(rx, ry, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Right Autonomous Hardware Telemetry Column
    const colX = 314;
    const colW = 186;
    ctx.fillStyle = 'rgba(13, 27, 21, 0.92)';
    ctx.fillRect(colX, 58, colW, 312);
    ctx.strokeStyle = 'rgba(154, 178, 162, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(colX, 58, colW, 312);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`BAY: ${frame.hivePod.bayMode}`, colX + 10, 80);

    ctx.fillStyle = '#edf3ee';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`HATCH: ${Math.round((frame.hivePod.doorOpenRad * 180) / Math.PI)} DEG`, colX + 10, 104);
    ctx.fillText(`CLEAR: ${frame.cbfMinClearanceM.toFixed(1)} m`, colX + 10, 126);

    ctx.fillStyle = frame.cbfHazard.active ? '#f43f5e' : '#34d399';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(
      frame.cbfHazard.active ? 'AESA: NULL-STEER' : 'AESA: UWB LOCKED',
      colX + 10,
      150,
    );

    ctx.fillStyle = '#38bdf8';
    ctx.fillText(
      `UGV: ${Math.abs(frame.relayRover.speedMs).toFixed(1)} m/s SYNC`,
      colX + 10,
      172,
    );

    // 3 Hero SAR Drone altitude bars
    for (let i = 0; i < 3; i++) {
      const d = frame.heroDrones[i];
      const by = 204 + i * 44;
      ctx.fillStyle = '#b4c5ba';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`${d.id}  ALT ${d.position[1].toFixed(0)}m`, colX + 10, by);

      ctx.fillStyle = '#182820';
      ctx.fillRect(colX + 10, by + 7, colW - 20, 11);
      const fillRatio = Math.max(0.15, Math.min(1, d.position[1] / 46));
      ctx.fillStyle = accent;
      ctx.fillRect(colX + 10, by + 7, (colW - 20) * fillRatio, 11);
    }

    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('4-BAY HIVE + BFT OK', colX + 10, 356);

    texture.needsUpdate = true;
  };

  return { group, canvas, ctx, texture, draw };
}

/**
 * Primary Non-Human Actor Part A:
 * Builds the Autonomous Mobile Swarm-Carrier Hive Pod — a matte-olive/slate tactical
 * multi-bay automated UAV launcher with:
 * - 4 grounded hydraulic leveling outriggers + armored power-bus base skid
 * - Hollow recessed 4-bay automated drone launch cassette with glowing UWB induction rings
 * - 2 elevating scissor-lift launch platforms carrying warm-up standby quadcopters
 * - Twin articulated hydraulic clam-shell roof doors swinging wide open/shuttered per phase
 * - Integrated front live Boids/CBF Radar & Hive Bay telemetry display
 */
function buildSwarmCarrierHivePodRig(
  reg: DisposableRegistry,
  mats: TacticalPropMaterials,
): SwarmHivePodRig {
  const group = new THREE.Group();
  group.name = 'autonomous-swarm-hive-pod';

  const oliveArmorMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x4b5e4d,
      emissive: new THREE.Color(0x0f1a12),
      emissiveIntensity: 0.26,
      roughness: 0.58,
      metalness: 0.3,
    }),
  );
  const slateHullMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x242f2d,
      emissive: new THREE.Color(0x08100f),
      emissiveIntensity: 0.22,
      roughness: 0.52,
      metalness: 0.46,
    }),
  );
  const interiorDeckMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x151e1b,
      roughness: 0.62,
      metalness: 0.36,
    }),
  );
  const hiveBeaconMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: COLOR_EMERALD_HEX,
      emissive: new THREE.Color(COLOR_EMERALD_HEX),
      emissiveIntensity: 1.55,
      roughness: 0.22,
    }),
  );
  const bayCurtainMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_CYAN_HEX,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  // Soft contact grounding shadow disc
  const shadowDisc = new THREE.Mesh(reg.track(new THREE.CircleGeometry(2.85, 22)), mats.shadowDiscMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  // 4 Heavy Hydraulic Leveling Outriggers & Footplates flush on ridge deck (zero floating gap)
  const footGeo = reg.track(new THREE.CylinderGeometry(0.32, 0.38, 0.12, 8));
  const strutGeo = reg.track(new THREE.BoxGeometry(0.22, 0.56, 0.22));
  const corners: ReadonlyArray<readonly [number, number]> = [
    [-1.96, -1.24],
    [1.96, -1.24],
    [-1.96, 1.24],
    [1.96, 1.24],
  ];
  for (let c = 0; c < corners.length; c++) {
    const [cx, cz] = corners[c];
    const foot = new THREE.Mesh(footGeo, slateHullMat);
    foot.position.set(cx, 0.06, cz);
    foot.receiveShadow = true;
    group.add(foot);

    const strut = new THREE.Mesh(strutGeo, mats.brushedTitanium);
    strut.position.set(cx * 0.9, 0.34, cz * 0.9);
    strut.rotation.z = cx > 0 ? 0.36 : -0.36;
    strut.rotation.x = cz > 0 ? -0.26 : 0.26;
    strut.castShadow = true;
    group.add(strut);
  }

  // Lower Armored Battery & Power-Bus Skid Base
  const skidGeo = reg.track(new THREE.BoxGeometry(3.68, 0.38, 2.52));
  const skid = new THREE.Mesh(skidGeo, slateHullMat);
  skid.position.set(0, 0.32, 0);
  skid.castShadow = true;
  skid.receiveShadow = true;
  group.add(skid);

  // Safety amber lower fender chevron stripes
  const skirtStripeGeo = reg.track(new THREE.BoxGeometry(3.72, 0.06, 0.08));
  for (const sz of [-1.25, 1.25]) {
    const stripe = new THREE.Mesh(skirtStripeGeo, mats.amberEmissive);
    stripe.position.set(0, 0.24, sz);
    group.add(stripe);
  }

  // Recessed Armored Multi-Bay Hull Walls (open-top hangar chamber so interior bays shine!)
  const longWallGeo = reg.track(new THREE.BoxGeometry(3.64, 1.22, 0.22));
  for (const wz of [-1.18, 1.18]) {
    const wall = new THREE.Mesh(longWallGeo, oliveArmorMat);
    wall.position.set(0, 1.12, wz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  }

  const sideWallGeo = reg.track(new THREE.BoxGeometry(0.22, 1.22, 2.18));
  for (const wx of [-1.72, 1.72]) {
    const wall = new THREE.Mesh(sideWallGeo, oliveArmorMat);
    wall.position.set(wx, 1.12, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  }

  // Brushed-titanium vertical armor corner gussets & thermal cooling louvers
  const pillarGeo = reg.track(new THREE.BoxGeometry(0.26, 1.32, 0.26));
  for (const px of [-1.78, 1.78]) {
    for (const pz of [-1.24, 1.24]) {
      const pillar = new THREE.Mesh(pillarGeo, mats.brushedTitanium);
      pillar.position.set(px, 1.12, pz);
      pillar.castShadow = true;
      group.add(pillar);
    }
  }

  const louverGeo = reg.track(new THREE.BoxGeometry(0.08, 0.1, 1.48));
  for (const sx of [-1.85, 1.85]) {
    for (let l = 0; l < 3; l++) {
      const louver = new THREE.Mesh(louverGeo, slateHullMat);
      louver.position.set(sx, 0.78 + l * 0.24, 0);
      louver.rotation.z = sx > 0 ? -0.32 : 0.32;
      group.add(louver);
    }
  }

  // Glowing UWB synchronization light-bars along left & right shoulder rails
  const uwbRailGeo = reg.track(new THREE.BoxGeometry(0.08, 0.1, 2.26));
  for (const sx of [-1.86, 1.86]) {
    const rail = new THREE.Mesh(uwbRailGeo, hiveBeaconMat);
    rail.position.set(sx, 1.56, 0);
    group.add(rail);
  }

  // Interior 4-Bay Honeycomb Drone Launch Cassette Deck
  const bayFloorGeo = reg.track(new THREE.BoxGeometry(3.26, 0.14, 2.16));
  const bayFloor = new THREE.Mesh(bayFloorGeo, interiorDeckMat);
  bayFloor.position.set(0, 0.62, 0);
  group.add(bayFloor);

  // Internal titanium bay dividers forming 2x2 launch cells
  const divX = new THREE.Mesh(reg.track(new THREE.BoxGeometry(3.22, 0.68, 0.08)), mats.brushedTitanium);
  divX.position.set(0, 1.0, 0);
  group.add(divX);
  const divZ = new THREE.Mesh(reg.track(new THREE.BoxGeometry(0.08, 0.68, 2.12)), mats.brushedTitanium);
  divZ.position.set(0, 1.0, 0);
  group.add(divZ);

  // 4 Recessed Circular UWB Induction-Charging Launch Cells + Alignment Curtains
  const bayCenters: ReadonlyArray<readonly [number, number]> = [
    [-0.82, 0.54],
    [0.82, 0.54],
    [-0.82, -0.54],
    [0.82, -0.54],
  ];
  const cellRingGeo = reg.track(new THREE.TorusGeometry(0.42, 0.045, 8, 20));
  cellRingGeo.rotateX(Math.PI / 2);
  const curtainGeo = reg.track(new THREE.CylinderGeometry(0.42, 0.48, 1.15, 16, 1, true));

  for (let b = 0; b < bayCenters.length; b++) {
    const [bx, bz] = bayCenters[b];
    const ring = new THREE.Mesh(cellRingGeo, hiveBeaconMat);
    ring.position.set(bx, 0.72, bz);
    group.add(ring);

    if (b === 1 || b === 2) {
      const curtain = new THREE.Mesh(curtainGeo, bayCurtainMat);
      curtain.position.set(bx, 1.32, bz);
      group.add(curtain);
    }
  }

  // 2 Elevating Scissor-Lift Drone Launch Trays carrying Standby Mini-Quadcopters (Bays 0 & 3)
  const liftTrays: THREE.Group[] = [];
  const standbyRotors: THREE.Group[] = [];
  const trayPlateGeo = reg.track(new THREE.CylinderGeometry(0.46, 0.5, 0.08, 12));
  const scissorRodGeo = reg.track(new THREE.BoxGeometry(0.06, 0.95, 0.06));
  const miniBodyGeo = reg.track(new THREE.CylinderGeometry(0.18, 0.22, 0.14, 6));
  const miniArmGeo = reg.track(new THREE.BoxGeometry(0.68, 0.04, 0.05));
  const miniBladeGeo = reg.track(new THREE.BoxGeometry(0.32, 0.018, 0.045));
  const miniDiscGeo = reg.track(new THREE.CircleGeometry(0.16, 12));
  miniDiscGeo.rotateX(-Math.PI / 2);
  const miniBlurMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const trayIndices = [0, 3];
  for (let ti = 0; ti < trayIndices.length; ti++) {
    const [bx, bz] = bayCenters[trayIndices[ti]];
    const trayGroup = new THREE.Group();
    trayGroup.position.set(bx, 0.95, bz);

    const plate = new THREE.Mesh(trayPlateGeo, mats.brushedTitanium);
    trayGroup.add(plate);

    // Scissor-lift vertical stabilizer struts descending into bay floor
    for (const sx of [-0.22, 0.22]) {
      const rod = new THREE.Mesh(scissorRodGeo, slateHullMat);
      rod.position.set(sx, -0.46, 0);
      rod.rotation.z = sx > 0 ? 0.18 : -0.18;
      trayGroup.add(rod);
    }

    // Sculpted Standby Mini-Quadcopter perched on elevator platen
    const miniUav = new THREE.Group();
    miniUav.position.set(0, 0.14, 0);

    const mBody = new THREE.Mesh(miniBodyGeo, slateHullMat);
    miniUav.add(mBody);

    const mCap = new THREE.Mesh(reg.track(new THREE.BoxGeometry(0.18, 0.06, 0.28)), mats.amberEmissive);
    mCap.position.set(0, 0.09, 0);
    miniUav.add(mCap);

    const armA = new THREE.Mesh(miniArmGeo, mats.obsidianMetal);
    armA.rotation.y = Math.PI * 0.25;
    miniUav.add(armA);
    const armB = new THREE.Mesh(miniArmGeo, mats.obsidianMetal);
    armB.rotation.y = -Math.PI * 0.25;
    miniUav.add(armB);

    const rotorOffsets: ReadonlyArray<readonly [number, number]> = [
      [-0.24, -0.24],
      [0.24, -0.24],
      [-0.24, 0.24],
      [0.24, 0.24],
    ];
    for (let r = 0; r < 4; r++) {
      const rg = new THREE.Group();
      rg.position.set(rotorOffsets[r][0], 0.06, rotorOffsets[r][1]);
      rg.add(new THREE.Mesh(miniBladeGeo, mats.brushedTitanium));
      const disc = new THREE.Mesh(miniDiscGeo, miniBlurMat);
      disc.position.y = 0.01;
      rg.add(disc);
      miniUav.add(rg);
      standbyRotors.push(rg);
    }

    trayGroup.add(miniUav);
    group.add(trayGroup);
    liftTrays.push(trayGroup);
  }

  // Twin Articulated Clam-Shell Roof Doors (Hinged along X = -1.82 and X = +1.82, Y = 1.72)
  const buildClamDoor = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.82, 1.73, 0);

    const leafCenterX = -side * 0.91;
    const leafGeo = reg.track(new THREE.BoxGeometry(1.82, 0.14, 2.54));
    const leaf = new THREE.Mesh(leafGeo, oliveArmorMat);
    leaf.position.set(leafCenterX, 0.06, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    pivot.add(leaf);

    // Beveled outer titanium stiffening ribs across roof door exterior
    const ribGeo = reg.track(new THREE.BoxGeometry(1.68, 0.08, 0.14));
    for (const rz of [-0.95, 0, 0.95]) {
      const rib = new THREE.Mesh(ribGeo, mats.brushedTitanium);
      rib.position.set(leafCenterX, 0.16, rz);
      pivot.add(rib);
    }

    // High-vis amber tactical chevron bar along inner seam edge
    const seamEdge = new THREE.Mesh(
      reg.track(new THREE.BoxGeometry(0.12, 0.16, 2.48)),
      mats.amberEmissive,
    );
    seamEdge.position.set(-side * 1.76, 0.07, 0);
    pivot.add(seamEdge);

    // Luminous UWB bay work-light strip mounted on underside of clam-shell lid
    const underStrip = new THREE.Mesh(
      reg.track(new THREE.BoxGeometry(0.16, 0.05, 2.12)),
      hiveBeaconMat,
    );
    underStrip.position.set(-side * 0.96, -0.02, 0);
    pivot.add(underStrip);

    return pivot;
  };

  const leftClamDoorPivot = buildClamDoor(-1);
  const rightClamDoorPivot = buildClamDoor(1);
  group.add(leftClamDoorPivot);
  group.add(rightClamDoorPivot);

  // Twin Brushed-Titanium Hydraulic Actuator Pistons per Clam-Shell Door
  const pistonGeo = reg.track(new THREE.CylinderGeometry(0.055, 0.07, 1.15, 8));
  pistonGeo.translate(0, 0.56, 0);
  const leftPistons: THREE.Mesh[] = [];
  const rightPistons: THREE.Mesh[] = [];

  for (const pz of [-1.04, 1.04]) {
    const lp = new THREE.Mesh(pistonGeo, mats.brushedTitanium);
    lp.position.set(-1.58, 1.05, pz);
    group.add(lp);
    leftPistons.push(lp);

    const rp = new THREE.Mesh(pistonGeo, mats.brushedTitanium);
    rp.position.set(1.58, 1.05, pz);
    group.add(rp);
    rightPistons.push(rp);
  }

  // Integrated Ruggedized Front Boids-CBF Radar & Hive Bay Telemetry Display
  const radarConsole = createIntegratedHiveConsoleRig(reg, mats);
  radarConsole.group.position.set(0, 1.14, 1.38);
  radarConsole.group.rotation.x = -0.22;
  group.add(radarConsole.group);

  return {
    group,
    leftClamDoorPivot,
    rightClamDoorPivot,
    leftPistons,
    rightPistons,
    liftTrays,
    standbyRotors,
    hiveBeaconMat,
    bayCurtainMat,
    radarConsole,
  };
}

/**
 * Primary Non-Human Actor Part B:
 * Builds the Rotating Phased-Array Anti-Jam UWB Radar Dish mounted on a braced
 * titanium lattice tower on the Alpine ridge pad, locked dynamically onto the
 * 32-UAV swarm and orange RF Jammer Dome.
 */
function buildAntiJamPhasedArrayRadarRig(
  reg: DisposableRegistry,
  mats: TacticalPropMaterials,
): AntiJamRadarRig {
  const group = new THREE.Group();
  group.name = 'anti-jam-phased-array-radar';

  const oliveArmorMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x45584a,
      emissive: new THREE.Color(0x0c1710),
      emissiveIntensity: 0.25,
      roughness: 0.56,
      metalness: 0.34,
    }),
  );
  const slateTrimMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x1f2a29,
      roughness: 0.48,
      metalness: 0.55,
    }),
  );
  const statusLedMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: COLOR_CYAN_HEX,
      emissive: new THREE.Color(COLOR_CYAN_HEX),
      emissiveIntensity: 1.65,
      roughness: 0.2,
    }),
  );
  const baseRingMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_CYAN_HEX,
      side: THREE.DoubleSide,
    }),
  );
  const beamConeMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_CYAN_HEX,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  // Grounded Octagonal Pedestal Plinth + Glowing UWB Sync Collar
  const plinth = new THREE.Mesh(
    reg.track(new THREE.CylinderGeometry(1.16, 1.38, 0.56, 8)),
    slateTrimMat,
  );
  plinth.position.y = 0.28;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const baseRingGeo = reg.track(new THREE.TorusGeometry(1.25, 0.06, 8, 24));
  baseRingGeo.rotateX(Math.PI / 2);
  const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
  baseRing.position.y = 0.56;
  group.add(baseRing);

  // 4-Strut Braced Titanium Lattice Radar Mast (height 3.1m above plinth)
  const legGeo = reg.track(new THREE.CylinderGeometry(0.085, 0.125, 3.18, 8));
  const legCorners: ReadonlyArray<readonly [number, number]> = [
    [-0.68, -0.68],
    [0.68, -0.68],
    [-0.68, 0.68],
    [0.68, 0.68],
  ];
  for (let i = 0; i < legCorners.length; i++) {
    const [lx, lz] = legCorners[i];
    const leg = new THREE.Mesh(legGeo, mats.brushedTitanium);
    leg.position.set(lx * 0.84, 2.08, lz * 0.84);
    leg.rotation.z = lx > 0 ? 0.09 : -0.09;
    leg.rotation.x = lz > 0 ? -0.09 : 0.09;
    leg.castShadow = true;
    group.add(leg);
  }

  // Central RF Waveguide Conduit Core + Horizontal Lattice Collar Braces
  const coreMast = new THREE.Mesh(
    reg.track(new THREE.CylinderGeometry(0.24, 0.3, 3.15, 10)),
    oliveArmorMat,
  );
  coreMast.position.y = 2.08;
  coreMast.castShadow = true;
  group.add(coreMast);

  const braceGeo = reg.track(new THREE.TorusGeometry(0.76, 0.055, 6, 4));
  braceGeo.rotateX(Math.PI / 2);
  braceGeo.rotateY(Math.PI / 4);
  for (const by of [1.45, 2.65]) {
    const brace = new THREE.Mesh(braceGeo, mats.brushedTitanium);
    brace.position.y = by;
    group.add(brace);
  }

  // Rotating Azimuth Slewing Turret (y = 3.66)
  const azimuthGroup = new THREE.Group();
  azimuthGroup.position.set(0, 3.66, 0);
  group.add(azimuthGroup);

  const slewRing = new THREE.Mesh(
    reg.track(new THREE.CylinderGeometry(0.84, 0.92, 0.34, 14)),
    slateTrimMat,
  );
  azimuthGroup.add(slewRing);

  const yokeBase = new THREE.Mesh(
    reg.track(new THREE.BoxGeometry(1.72, 0.42, 0.92)),
    oliveArmorMat,
  );
  yokeBase.position.set(0, 0.34, 0.08);
  yokeBase.castShadow = true;
  azimuthGroup.add(yokeBase);

  const trunnionGeo = reg.track(new THREE.BoxGeometry(0.24, 0.82, 0.46));
  for (const tx of [-0.88, 0.88]) {
    const trunnion = new THREE.Mesh(trunnionGeo, mats.brushedTitanium);
    trunnion.position.set(tx, 0.72, 0.08);
    azimuthGroup.add(trunnion);
  }

  // Pitch-Articulated AESA Phased-Array Anti-Jam Dish (Forward Face = -Z)
  const elevationGroup = new THREE.Group();
  elevationGroup.position.set(0, 0.98, 0.08);
  azimuthGroup.add(elevationGroup);

  // Armored rear transceiver housing & liquid cooling heat-sinks
  const backHousing = new THREE.Mesh(
    reg.track(new THREE.BoxGeometry(2.96, 1.92, 0.42)),
    oliveArmorMat,
  );
  backHousing.position.set(0, 0, 0.14);
  backHousing.castShadow = true;
  elevationGroup.add(backHousing);

  const finGeo = reg.track(new THREE.BoxGeometry(0.08, 1.48, 0.32));
  for (let f = -3; f <= 3; f++) {
    const fin = new THREE.Mesh(finGeo, mats.brushedTitanium);
    fin.position.set(f * 0.34, 0, 0.44);
    elevationGroup.add(fin);
  }
  // Rear transceiver status telemetry bars + brushed-titanium outer frame (crisp rear 3/4 silhouette)
  const rearBarGeo = reg.track(new THREE.BoxGeometry(2.58, 0.09, 0.08));
  for (const ry of [-0.82, 0.82]) {
    const rearBar = new THREE.Mesh(rearBarGeo, statusLedMat);
    rearBar.position.set(0, ry, 0.42);
    elevationGroup.add(rearBar);
  }

  // Beveled Titanium RF Shield Baffles framing the AESA Aperture
  const horizBaffleGeo = reg.track(new THREE.BoxGeometry(3.16, 0.16, 0.32));
  for (const by of [-0.98, 0.98]) {
    const baffle = new THREE.Mesh(horizBaffleGeo, mats.brushedTitanium);
    baffle.position.set(0, by, -0.06);
    baffle.rotation.x = by > 0 ? 0.35 : -0.35;
    elevationGroup.add(baffle);
  }
  const vertBaffleGeo = reg.track(new THREE.BoxGeometry(0.16, 2.02, 0.32));
  for (const bx of [-1.52, 1.52]) {
    const baffle = new THREE.Mesh(vertBaffleGeo, mats.brushedTitanium);
    baffle.position.set(bx, 0, -0.06);
    baffle.rotation.y = bx > 0 ? -0.35 : 0.35;
    elevationGroup.add(baffle);
  }

  // Glowing Emerald-Copper PCB Phased-Array Active Aperture Face (-Z)
  const aesaFace = new THREE.Mesh(
    reg.track(new THREE.BoxGeometry(2.82, 1.74, 0.12)),
    mats.pcbEmitter,
  );
  aesaFace.position.set(0, 0, -0.1);
  elevationGroup.add(aesaFace);

  // 3x2 Waveguide Sub-Array Dipole Dividers + Phase-Shifter LED Bars
  const vDivGeo = reg.track(new THREE.BoxGeometry(0.07, 1.72, 0.08));
  for (const vx of [-0.47, 0.47]) {
    const vd = new THREE.Mesh(vDivGeo, mats.brushedTitanium);
    vd.position.set(vx, 0, -0.17);
    elevationGroup.add(vd);
  }
  const hDiv = new THREE.Mesh(
    reg.track(new THREE.BoxGeometry(2.8, 0.07, 0.08)),
    mats.brushedTitanium,
  );
  hDiv.position.set(0, 0, -0.17);
  elevationGroup.add(hDiv);

  const phaseRailGeo = reg.track(new THREE.BoxGeometry(2.68, 0.09, 0.09));
  for (const py of [-0.8, 0.8]) {
    const rail = new THREE.Mesh(phaseRailGeo, statusLedMat);
    rail.position.set(0, py, -0.18);
    elevationGroup.add(rail);
  }

  // Twin Outrigger Cylindrical UWB Null-Steering Interferometry Horns
  const hornArmGeo = reg.track(new THREE.BoxGeometry(0.46, 0.12, 0.14));
  const hornBodyGeo = reg.track(new THREE.CylinderGeometry(0.15, 0.19, 0.72, 10));
  hornBodyGeo.rotateX(Math.PI / 2);
  const hornTipGeo = reg.track(new THREE.SphereGeometry(0.14, 10, 8));

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(hornArmGeo, mats.brushedTitanium);
    arm.position.set(side * 1.72, 0.15, -0.02);
    elevationGroup.add(arm);

    const horn = new THREE.Mesh(hornBodyGeo, slateTrimMat);
    horn.position.set(side * 1.92, 0.15, -0.26);
    elevationGroup.add(horn);

    const tip = new THREE.Mesh(hornTipGeo, statusLedMat);
    tip.position.set(side * 1.92, 0.15, -0.62);
    elevationGroup.add(tip);
  }

  // Central Feed-Horn Emitter & World-Space Telemetry Anchor
  const feedOrigin = new THREE.Object3D();
  feedOrigin.position.set(0, 0, -0.45);
  elevationGroup.add(feedOrigin);

  const centerBeacon = new THREE.Mesh(reg.track(new THREE.OctahedronGeometry(0.24, 1)), statusLedMat);
  centerBeacon.position.set(0, 1.24, 0.06);
  elevationGroup.add(centerBeacon);

  // Live Translucent Volumetric Anti-Jam Tracking Beam Cone projecting along -Z
  const beamLen = 14.5;
  const beamConeGeo = reg.track(new THREE.ConeGeometry(3.4, beamLen, 18, 1, true));
  beamConeGeo.rotateX(Math.PI / 2);
  beamConeGeo.translate(0, 0, -beamLen * 0.5 - 0.35);
  const beamConeMesh = new THREE.Mesh(beamConeGeo, beamConeMat);
  beamConeMesh.frustumCulled = false;
  elevationGroup.add(beamConeMesh);

  // 2 Concentric Traveling Anti-Jam Pulse Rings along the beam axis
  const pulseRings: THREE.Mesh[] = [];
  for (let k = 0; k < 2; k++) {
    const prGeo = reg.track(new THREE.TorusGeometry(0.95 + k * 0.65, 0.055, 8, 22));
    const prMesh = new THREE.Mesh(prGeo, beamConeMat);
    prMesh.position.set(0, 0, -2.5 - k * 4.5);
    elevationGroup.add(prMesh);
    pulseRings.push(prMesh);
  }

  return {
    group,
    azimuthGroup,
    elevationGroup,
    feedOrigin,
    beamConeMesh,
    beamConeMat,
    pulseRings,
    statusLedMat,
    baseRingMat,
  };
}

/**
 * Secondary Non-Human Actor:
 * Builds the Autonomous Tracked Alpine Relay Rover (UGV) patrolling the ridge perimeter
 * with heavy rubber caterpillar tracks, spinning titanium road wheels, twin LED headlamps,
 * spinning 360-deg rooftop LiDAR puck, and an articulating laser target-designator mast!
 */
function buildAlpineRelayRoverRig(
  reg: DisposableRegistry,
  mats: TacticalPropMaterials,
): AlpineRelayRoverRig {
  const group = new THREE.Group();
  group.name = 'autonomous-alpine-relay-rover';

  const ugvArmorMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x425648,
      emissive: new THREE.Color(0x0d1810),
      emissiveIntensity: 0.28,
      roughness: 0.58,
      metalness: 0.3,
    }),
  );
  const ugvDarkMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x1d2524,
      roughness: 0.56,
      metalness: 0.44,
    }),
  );
  const statusStripMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: COLOR_CYAN_HEX,
      emissive: new THREE.Color(COLOR_CYAN_HEX),
      emissiveIntensity: 1.6,
      roughness: 0.22,
    }),
  );
  const laserBeamMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_EMERALD_HEX,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  // Soft grounding shadow disc
  const shadowDisc = new THREE.Mesh(reg.track(new THREE.CircleGeometry(1.48, 18)), mats.shadowDiscMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  // Twin Armored Continuous Caterpillar Track Pods (Left & Right at X = +-0.64)
  const trackCoreGeo = reg.track(new THREE.BoxGeometry(0.36, 0.52, 1.92));
  const trackEndGeo = reg.track(new THREE.CylinderGeometry(0.26, 0.26, 0.36, 12));
  trackEndGeo.rotateZ(Math.PI / 2);
  const wheelGeo = reg.track(new THREE.CylinderGeometry(0.18, 0.18, 0.41, 10));
  wheelGeo.rotateZ(Math.PI / 2);
  const mudguardGeo = reg.track(new THREE.BoxGeometry(0.44, 0.1, 2.26));

  const roadWheels: THREE.Mesh[] = [];
  const wheelZPositions = [-0.88, -0.32, 0.32, 0.88];

  for (const side of [-1, 1]) {
    const tx = side * 0.64;

    const core = new THREE.Mesh(trackCoreGeo, mats.tireRubber);
    core.position.set(tx, 0.28, 0);
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    // Front & rear rounded track sprocket rollers
    for (const ez of [-0.96, 0.96]) {
      const roller = new THREE.Mesh(trackEndGeo, mats.tireRubber);
      roller.position.set(tx, 0.28, ez);
      group.add(roller);
    }

    // 4 visible spinning brushed-titanium road wheels per track pod
    for (let w = 0; w < wheelZPositions.length; w++) {
      const wheel = new THREE.Mesh(wheelGeo, mats.brushedTitanium);
      wheel.position.set(tx, 0.25, wheelZPositions[w]);
      group.add(wheel);
      roadWheels.push(wheel);
    }

    // Sloped olive-slate armored top track mudguards
    const fender = new THREE.Mesh(mudguardGeo, ugvArmorMat);
    fender.position.set(tx, 0.62, 0);
    fender.castShadow = true;
    group.add(fender);
  }

  // Faceted Angular Matte-Olive UGV Chassis (Forward = +Z)
  const lowerHull = new THREE.Mesh(reg.track(new THREE.BoxGeometry(0.96, 0.44, 1.98)), ugvDarkMat);
  lowerHull.position.set(0, 0.56, 0);
  lowerHull.castShadow = true;
  group.add(lowerHull);

  const upperDeck = new THREE.Mesh(reg.track(new THREE.BoxGeometry(1.06, 0.34, 1.66)), ugvArmorMat);
  upperDeck.position.set(0, 0.88, -0.06);
  upperDeck.castShadow = true;
  group.add(upperDeck);

  // Sloped front glacis armor plate + stereo optical visor + twin amber LED headlamps
  const glacis = new THREE.Mesh(reg.track(new THREE.BoxGeometry(1.02, 0.26, 0.48)), ugvArmorMat);
  glacis.position.set(0, 0.82, 0.92);
  glacis.rotation.x = 0.42;
  group.add(glacis);

  const visor = new THREE.Mesh(reg.track(new THREE.BoxGeometry(0.68, 0.12, 0.08)), mats.darkGlass);
  visor.position.set(0, 0.86, 1.12);
  group.add(visor);

  const lampGeo = reg.track(new THREE.BoxGeometry(0.18, 0.1, 0.08));
  for (const lx of [-0.36, 0.36]) {
    const lamp = new THREE.Mesh(lampGeo, mats.amberEmissive);
    lamp.position.set(lx, 0.72, 1.08);
    group.add(lamp);
  }

  // Glowing side telemetry status strips
  const sideStripGeo = reg.track(new THREE.BoxGeometry(0.06, 0.08, 1.24));
  for (const sx of [-0.55, 0.55]) {
    const strip = new THREE.Mesh(sideStripGeo, statusStripMat);
    strip.position.set(sx, 0.9, -0.06);
    group.add(strip);
  }

  // Twin rear UWB telemetry whip antennas
  const whipGeo = reg.track(new THREE.CylinderGeometry(0.018, 0.026, 1.05, 6));
  const whipTipGeo = reg.track(new THREE.SphereGeometry(0.05, 8, 8));
  for (const wx of [-0.38, 0.38]) {
    const whip = new THREE.Mesh(whipGeo, mats.brushedTitanium);
    whip.position.set(wx, 1.48, -0.78);
    whip.rotation.x = -0.14;
    group.add(whip);

    const tip = new THREE.Mesh(whipTipGeo, statusStripMat);
    tip.position.set(wx, 1.98, -0.85);
    group.add(tip);
  }

  // Articulating Laser Target-Designator & 360-deg LiDAR Mast
  const turretCollar = new THREE.Mesh(
    reg.track(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 12)),
    ugvDarkMat,
  );
  turretCollar.position.set(0, 1.1, 0.05);
  group.add(turretCollar);

  const mastPivot = new THREE.Group();
  mastPivot.position.set(0, 1.16, 0.05);
  group.add(mastPivot);

  // Twin telescoping brushed-titanium mast struts
  const mastStrutGeo = reg.track(new THREE.CylinderGeometry(0.048, 0.062, 1.18, 8));
  for (const mx of [-0.11, 0.11]) {
    const mStrut = new THREE.Mesh(mastStrutGeo, mats.brushedTitanium);
    mStrut.position.set(mx, 0.58, 0);
    mStrut.castShadow = true;
    mastPivot.add(mStrut);
  }

  // Stabilized Multi-Axis Laser Target-Designator Optics Pod at Mast Top
  const turretHeadGroup = new THREE.Group();
  turretHeadGroup.position.set(0, 1.24, 0);
  mastPivot.add(turretHeadGroup);

  const podBody = new THREE.Mesh(reg.track(new THREE.BoxGeometry(0.56, 0.36, 0.62)), ugvArmorMat);
  podBody.castShadow = true;
  turretHeadGroup.add(podBody);

  // EO/IR thermal lens & glowing laser designator emitter barrel (+Z forward of turret head)
  const lensMesh = new THREE.Mesh(
    reg.track(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 12)),
    mats.darkGlass,
  );
  lensMesh.rotation.x = Math.PI / 2;
  lensMesh.position.set(-0.13, 0, 0.34);
  turretHeadGroup.add(lensMesh);

  const laserEmitter = new THREE.Mesh(
    reg.track(new THREE.CylinderGeometry(0.08, 0.1, 0.18, 10)),
    statusStripMat,
  );
  laserEmitter.rotation.x = Math.PI / 2;
  laserEmitter.position.set(0.14, 0, 0.36);
  turretHeadGroup.add(laserEmitter);

  // Continuously Spinning 360-deg Rooftop Puck LiDAR Cylinder
  const lidarPuckMesh = new THREE.Mesh(
    reg.track(new THREE.CylinderGeometry(0.16, 0.18, 0.18, 12)),
    mats.brushedTitanium,
  );
  lidarPuckMesh.position.set(0, 0.28, 0);
  const puckBand = new THREE.Mesh(
    reg.track(new THREE.BoxGeometry(0.36, 0.06, 0.08)),
    statusStripMat,
  );
  lidarPuckMesh.add(puckBand);
  turretHeadGroup.add(lidarPuckMesh);

  const opticsOrigin = new THREE.Object3D();
  opticsOrigin.position.set(0.14, 0, 0.44);
  turretHeadGroup.add(opticsOrigin);

  // Live Synchronized Laser Target-Designator Beam (unit length along +Y, oriented in world space!)
  const laserBeamGeo = reg.track(new THREE.CylinderGeometry(0.025, 0.11, 1.0, 8, 1, true));
  laserBeamGeo.translate(0, 0.5, 0);
  const laserBeamMesh = new THREE.Mesh(laserBeamGeo, laserBeamMat);
  laserBeamMesh.frustumCulled = false;

  return {
    group,
    roadWheels,
    mastPivot,
    turretHeadGroup,
    lidarPuckMesh,
    opticsOrigin,
    laserBeamMesh,
    laserBeamMat,
    statusStripMat,
  };
}

/**
 * Builds one Hero Sculpted Quadcopter SAR Drone with:
 * - Faceted carbon/titanium avionics airframe + SAR rescue amber/emerald trim
 * - 4 carbon tubular rotor arms + protective circular shrouds + machined motors
 * - 4 independently spinning counter-rotating propeller groups
 * - 4 dynamic cyan/amber LED navigation pods
 * - Underslung EO/IR + LiDAR gimbal + downward volumetric LiDAR searchlight cone
 */
function buildHeroSarQuadcopter(
  reg: DisposableRegistry,
  mats: TacticalPropMaterials,
  index: number,
): HeroSarDroneRig {
  const group = new THREE.Group();
  group.name = `hero-sar-quadcopter-0${index + 1}`;

  const navLedMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: COLOR_EMERALD_HEX,
      emissive: new THREE.Color(COLOR_EMERALD_HEX),
      emissiveIntensity: 1.85,
      roughness: 0.2,
    }),
  );

  const hullGeo = reg.track(new THREE.CylinderGeometry(0.62, 0.78, 0.44, 6));
  const hull = new THREE.Mesh(hullGeo, mats.obsidianMetal);
  hull.castShadow = true;
  group.add(hull);

  const dorsalGeo = reg.track(new THREE.BoxGeometry(0.54, 0.18, 1.12));
  const dorsal = new THREE.Mesh(dorsalGeo, mats.amberEmissive);
  dorsal.position.set(0, 0.28, 0);
  group.add(dorsal);

  const uwbDomeGeo = reg.track(new THREE.SphereGeometry(0.24, 12, 8));
  const uwbDome = new THREE.Mesh(uwbDomeGeo, mats.brushedTitanium);
  uwbDome.position.set(0, 0.36, -0.14);
  group.add(uwbDome);

  const gimbalGeo = reg.track(new THREE.SphereGeometry(0.26, 12, 10));
  const gimbal = new THREE.Mesh(gimbalGeo, mats.darkGlass);
  gimbal.position.set(0, -0.34, -0.25);
  group.add(gimbal);

  const skidGeo = reg.track(new THREE.CylinderGeometry(0.045, 0.045, 1.55, 6));
  skidGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.56, 0.56]) {
    const skid = new THREE.Mesh(skidGeo, mats.brushedTitanium);
    skid.position.set(sx, -0.54, 0);
    group.add(skid);
  }

  const armGeo = reg.track(new THREE.CylinderGeometry(0.065, 0.085, 1.55, 8));
  armGeo.rotateZ(Math.PI / 2);
  const motorGeo = reg.track(new THREE.CylinderGeometry(0.16, 0.19, 0.24, 10));
  const shroudGeo = reg.track(new THREE.TorusGeometry(0.62, 0.045, 8, 18));
  shroudGeo.rotateX(Math.PI / 2);
  const ledPodGeo = reg.track(new THREE.SphereGeometry(0.14, 10, 8));
  const bladeGeo = reg.track(new THREE.BoxGeometry(1.12, 0.03, 0.12));
  const discGeo = reg.track(new THREE.CircleGeometry(0.56, 14));
  discGeo.rotateX(-Math.PI / 2);
  const blurDiscMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const armAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  const rotors: THREE.Group[] = [];

  for (let r = 0; r < 4; r++) {
    const ang = armAngles[r];
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const tipDist = 1.38;

    const arm = new THREE.Mesh(armGeo, mats.obsidianMetal);
    arm.position.set(cosA * 0.72, 0.04, sinA * 0.72);
    arm.rotation.y = -ang;
    group.add(arm);

    const motor = new THREE.Mesh(motorGeo, mats.brushedTitanium);
    motor.position.set(cosA * tipDist, 0.14, sinA * tipDist);
    group.add(motor);

    const shroud = new THREE.Mesh(shroudGeo, mats.obsidianMetal);
    shroud.position.set(cosA * tipDist, 0.24, sinA * tipDist);
    group.add(shroud);

    const ledPod = new THREE.Mesh(ledPodGeo, navLedMat);
    ledPod.position.set(cosA * (tipDist + 0.12), -0.05, sinA * (tipDist + 0.12));
    group.add(ledPod);

    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(cosA * tipDist, 0.28, sinA * tipDist);

    const blade1 = new THREE.Mesh(bladeGeo, mats.brushedTitanium);
    rotorGroup.add(blade1);
    const blade2 = new THREE.Mesh(bladeGeo, mats.brushedTitanium);
    blade2.rotation.y = Math.PI / 2;
    rotorGroup.add(blade2);

    const blurDisc = new THREE.Mesh(discGeo, blurDiscMat);
    blurDisc.position.y = 0.015;
    rotorGroup.add(blurDisc);

    group.add(rotorGroup);
    rotors.push(rotorGroup);
  }

  const lidarConeGeo = reg.track(new THREE.ConeGeometry(4.2, 16.5, 20, 1, true));
  lidarConeGeo.translate(0, -8.25, 0);
  const lidarConeMat = reg.track(
    createWindShearLidarMaterial('lidar-cone', '#22d3ee', '#34d399', 0.84),
  );
  lidarConeMat.side = THREE.DoubleSide;
  const lidarConeMesh = new THREE.Mesh(lidarConeGeo, lidarConeMat);
  lidarConeMesh.position.set(0, -0.45, -0.2);
  lidarConeMesh.frustumCulled = false;

  const scanRingGeo = reg.track(new THREE.TorusGeometry(2.6, 0.08, 8, 28));
  scanRingGeo.rotateX(Math.PI / 2);
  const scanRingMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_CYAN_HEX,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  const scanRingMesh = new THREE.Mesh(scanRingGeo, scanRingMat);
  scanRingMesh.position.set(0, -10.2, 0);
  lidarConeMesh.add(scanRingMesh);
  group.add(lidarConeMesh);

  return { group, rotors, navLedMat, lidarConeMesh, lidarConeMat };
}

/**
 * Builds the complete Wave 21B Context-Authentic Non-Human Interactive Actors Ensemble:
 * 1. Illuminated Autonomous Alpine Ridge Pad grounded cleanly on SE ridge overlook
 * 2. Primary Actor A: Autonomous Mobile Swarm-Carrier Hive Pod (articulated clam-shell roof doors,
 *    4-bay drone launch cassette, elevating scissor-lift standby drones & integrated Boids-CBF Radar screen)
 * 3. Primary Actor B: Continuously Rotating Phased-Array Anti-Jam UWB Radar Dish locked onto the
 *    32-UAV swarm and orange RF Jammer Dome
 * 4. Secondary Actor: Autonomous Tracked Alpine Relay Rover (UGV) patrolling the outer ridge perimeter
 *    with an articulating laser target-designator mast synchronizing live LiDAR SAR sweeps
 * 5. 3 Hero Sculpted Quadcopter SAR Drones, CBF Intrusion Ring & Emerald Survivor Beacon / RTB Crown
 */
export function buildLivingSwarmActorsRig(
  reg: DisposableRegistry,
  mats: TacticalPropMaterials,
): LivingSwarmActorsRig {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'living-swarm-world-root';

  const gcsDeckWorldY = computeGcsPadDeckY();
  const sarTargetGroundY = Math.max(
    1.2,
    sampleAlpineCanyonHeight(SAR_TARGET_WORLD_XZ[0], SAR_TARGET_WORLD_XZ[1]),
  );

  // -------------------------------------------------------------------------
  // 1. Autonomous Alpine Ridge Launch & UGV Patrol Deck Overlook
  // -------------------------------------------------------------------------
  const gcsPadGroup = new THREE.Group();
  gcsPadGroup.name = 'autonomous-swarm-hive-ridge-pad';
  gcsPadGroup.position.set(GCS_PAD_WORLD_XZ[0], gcsDeckWorldY, GCS_PAD_WORLD_XZ[1]);
  rootGroup.add(gcsPadGroup);

  const gcsFoundationMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x3a4a54,
      emissive: new THREE.Color(0x0c1820),
      emissiveIntensity: 0.35,
      roughness: 0.78,
      metalness: 0.22,
    }),
  );
  const gcsDeckMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x1d2925,
      emissive: new THREE.Color(0x0a1612),
      emissiveIntensity: 0.3,
      roughness: 0.56,
      metalness: 0.42,
    }),
  );
  const gcsPadApronMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x121c19,
      roughness: 0.65,
      metalness: 0.25,
    }),
  );

  const foundationGeo = reg.track(new THREE.CylinderGeometry(7.35, 8.95, 13.5, 8));
  const foundation = new THREE.Mesh(foundationGeo, gcsFoundationMat);
  foundation.position.set(0, -6.75, 0);
  foundation.receiveShadow = true;
  foundation.castShadow = true;
  gcsPadGroup.add(foundation);

  const deckGeo = reg.track(new THREE.CylinderGeometry(7.15, 7.42, 0.28, 8));
  const deck = new THREE.Mesh(deckGeo, gcsDeckMat);
  deck.position.set(0, 0.08, 0);
  deck.receiveShadow = true;
  gcsPadGroup.add(deck);

  const padBeaconMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_EMERALD_HEX,
      side: THREE.DoubleSide,
    }),
  );

  const deckTrimGeo = reg.track(new THREE.TorusGeometry(7.2, 0.09, 8, 8));
  deckTrimGeo.rotateX(Math.PI / 2);
  deckTrimGeo.rotateY(Math.PI / 8);
  const deckTrim = new THREE.Mesh(deckTrimGeo, padBeaconMat);
  deckTrim.position.set(0, 0.22, 0);
  gcsPadGroup.add(deckTrim);

  // Subtle UGV Autonomous Perimeter Patrol Lane Arc on deck apron (R = UGV_PATROL_RADIUS_M)
  const patrolTrackMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_CYAN_HEX,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const patrolTrackGeo = reg.track(
    new THREE.RingGeometry(UGV_PATROL_RADIUS_M - 0.14, UGV_PATROL_RADIUS_M + 0.14, 28, 1, -0.05, 1.72),
  );
  patrolTrackGeo.rotateX(Math.PI / 2);
  const patrolTrackArc = new THREE.Mesh(patrolTrackGeo, patrolTrackMat);
  patrolTrackArc.position.set(0, 0.245, 0);
  gcsPadGroup.add(patrolTrackArc);

  const bollardGeo = reg.track(new THREE.CylinderGeometry(0.1, 0.14, 0.68, 8));
  const bollardCapGeo = reg.track(new THREE.SphereGeometry(0.12, 8, 8));
  for (let b = 0; b < 6; b++) {
    const ang = (b * Math.PI * 2) / 6 + 0.35;
    const bx = Math.cos(ang) * 6.52;
    const bz = Math.sin(ang) * 6.52;
    const bollard = new THREE.Mesh(bollardGeo, mats.brushedTitanium);
    bollard.position.set(bx, 0.54, bz);
    gcsPadGroup.add(bollard);

    const cap = new THREE.Mesh(bollardCapGeo, padBeaconMat);
    cap.position.set(bx, 0.92, bz);
    gcsPadGroup.add(cap);
  }

  // Autonomous UAV Launch / RTB Pad Glowing Beacon Ring (left-front of deck)
  const [lxOff, lzOff] = GCS_LAUNCH_LOCAL_OFFSET;
  const launchPadPlateGeo = reg.track(new THREE.CylinderGeometry(2.38, 2.52, 0.14, 24));
  const launchPadPlate = new THREE.Mesh(launchPadPlateGeo, gcsPadApronMat);
  launchPadPlate.position.set(lxOff, 0.22, lzOff);
  launchPadPlate.receiveShadow = true;
  gcsPadGroup.add(launchPadPlate);

  const outerRingGeo = reg.track(new THREE.RingGeometry(1.9, 2.28, 32));
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerBeaconRing = new THREE.Mesh(outerRingGeo, padBeaconMat);
  outerBeaconRing.position.set(lxOff, 0.31, lzOff);
  gcsPadGroup.add(outerBeaconRing);

  const innerRingGeo = reg.track(new THREE.RingGeometry(0.95, 1.15, 24));
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerBeaconRing = new THREE.Mesh(innerRingGeo, padBeaconMat);
  innerBeaconRing.position.set(lxOff, 0.31, lzOff);
  gcsPadGroup.add(innerBeaconRing);

  const hBarLongGeo = reg.track(new THREE.BoxGeometry(0.22, 0.04, 1.48));
  const hBarCrossGeo = reg.track(new THREE.BoxGeometry(1.02, 0.04, 0.22));
  for (const hx of [-0.46, 0.46]) {
    const bar = new THREE.Mesh(hBarLongGeo, mats.amberEmissive);
    bar.position.set(lxOff + hx, 0.31, lzOff);
    gcsPadGroup.add(bar);
  }
  const hCross = new THREE.Mesh(hBarCrossGeo, mats.amberEmissive);
  hCross.position.set(lxOff, 0.31, lzOff);
  gcsPadGroup.add(hCross);

  // Rising Emerald Safe RTB Crown over the Launch Apron (Phase 4)
  const padRtbCrownGroup = new THREE.Group();
  padRtbCrownGroup.position.set(lxOff, 0.45, lzOff);
  const rtbCrownMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_EMERALD_HEX,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const padRtbRings: THREE.Mesh[] = [];
  for (let k = 0; k < 3; k++) {
    const rGeo = reg.track(new THREE.TorusGeometry(2.35 - k * 0.28, 0.08, 8, 28));
    rGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(rGeo, rtbCrownMat);
    ring.position.y = 0.8 + k * 1.45;
    padRtbCrownGroup.add(ring);
    padRtbRings.push(ring);
  }
  gcsPadGroup.add(padRtbCrownGroup);

  // -------------------------------------------------------------------------
  // 2. Primary Non-Human Actors: Autonomous Swarm-Carrier Hive Pod &
  //    Rotating Phased-Array Anti-Jam UWB Radar Dish
  // -------------------------------------------------------------------------
  const hivePodRig = buildSwarmCarrierHivePodRig(reg, mats);
  hivePodRig.group.position.set(HIVE_LOCAL_POS[0], HIVE_LOCAL_POS[1], HIVE_LOCAL_POS[2]);
  hivePodRig.group.rotation.y = HIVE_LOCAL_YAW;
  gcsPadGroup.add(hivePodRig.group);

  const antiJamRadarRig = buildAntiJamPhasedArrayRadarRig(reg, mats);
  antiJamRadarRig.group.position.set(
    RADAR_TOWER_LOCAL_POS[0],
    RADAR_TOWER_LOCAL_POS[1],
    RADAR_TOWER_LOCAL_POS[2],
  );
  gcsPadGroup.add(antiJamRadarRig.group);

  // -------------------------------------------------------------------------
  // 3. Secondary Non-Human Actor: Autonomous Tracked Alpine Relay Rover (UGV)
  // -------------------------------------------------------------------------
  const relayRoverRig = buildAlpineRelayRoverRig(reg, mats);
  relayRoverRig.group.position.set(
    Math.cos(0.54) * UGV_PATROL_RADIUS_M,
    0.22,
    Math.sin(0.54) * UGV_PATROL_RADIUS_M,
  );
  gcsPadGroup.add(relayRoverRig.group);
  // Laser target-designator beam lives in rootGroup (world space) so it points cleanly to airborne SAR UAVs
  rootGroup.add(relayRoverRig.laserBeamMesh);

  // -------------------------------------------------------------------------
  // 4. Three Hero Sculpted Quadcopter SAR Drones
  // -------------------------------------------------------------------------
  const heroDroneRigs: [HeroSarDroneRig, HeroSarDroneRig, HeroSarDroneRig] = [
    buildHeroSarQuadcopter(reg, mats, 0),
    buildHeroSarQuadcopter(reg, mats, 1),
    buildHeroSarQuadcopter(reg, mats, 2),
  ];
  for (let i = 0; i < 3; i++) {
    rootGroup.add(heroDroneRigs[i].group);
  }

  // -------------------------------------------------------------------------
  // 5. Autonomous No-Fly / RF-Jamming Intrusion Ring (Phase 3: CBF Evade)
  // -------------------------------------------------------------------------
  const cbfHazardGroup = new THREE.Group();
  cbfHazardGroup.name = 'cbf-hazard-intrusion-ring';
  cbfHazardGroup.position.set(CBF_HAZARD_CENTER[0], CBF_HAZARD_CENTER[1], CBF_HAZARD_CENTER[2]);
  rootGroup.add(cbfHazardGroup);

  const cbfDomeGeo = reg.track(new THREE.SphereGeometry(CBF_HAZARD_RADIUS_M, 28, 20));
  const cbfDomeMat = reg.track(
    createVolumetricFieldMaterial({
      mode: 'fresnel-barrier',
      primaryColorHex: '#ff1e4d',
      accentColorHex: '#fbbf24',
      opacity: 0.78,
      additive: false,
    }),
  );
  const cbfDomeMesh = new THREE.Mesh(cbfDomeGeo, cbfDomeMat);
  cbfHazardGroup.add(cbfDomeMesh);

  const cbfRingCrimsonMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_CRIMSON_HEX,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }),
  );
  const cbfRingAmberMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_AMBER_HEX,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  const cbfSafeEnvelopeMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_CYAN_HEX,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );

  const cbfRingA = new THREE.Mesh(
    reg.track(new THREE.TorusGeometry(CBF_HAZARD_RADIUS_M + 0.35, 0.28, 10, 44)),
    cbfRingCrimsonMat,
  );
  cbfRingA.rotation.x = Math.PI / 2;
  cbfHazardGroup.add(cbfRingA);

  const cbfRingB = new THREE.Mesh(
    reg.track(new THREE.TorusGeometry(CBF_HAZARD_RADIUS_M + 0.6, 0.2, 10, 44)),
    cbfRingAmberMat,
  );
  cbfRingB.rotation.x = Math.PI * 0.34;
  cbfHazardGroup.add(cbfRingB);

  const cbfRingC = new THREE.Mesh(
    reg.track(new THREE.TorusGeometry(CBF_HAZARD_RADIUS_M + 0.6, 0.2, 10, 44)),
    cbfRingAmberMat,
  );
  cbfRingC.rotation.x = -Math.PI * 0.34;
  cbfHazardGroup.add(cbfRingC);

  const cbfSafeRing = new THREE.Mesh(
    reg.track(
      new THREE.TorusGeometry(CBF_HAZARD_RADIUS_M + CBF_SAFETY_MARGIN_M, 0.22, 8, 48),
    ),
    cbfSafeEnvelopeMat,
  );
  cbfSafeRing.rotation.x = Math.PI / 2;
  cbfHazardGroup.add(cbfSafeRing);

  const cbfGroundY = Math.max(1.0, sampleAlpineCanyonHeight(CBF_HAZARD_CENTER[0], CBF_HAZARD_CENTER[2]));
  const cbfGroundRing = new THREE.Mesh(
    reg.track(new THREE.RingGeometry(CBF_HAZARD_RADIUS_M - 0.8, CBF_HAZARD_RADIUS_M + 0.8, 36)),
    cbfRingCrimsonMat,
  );
  cbfGroundRing.rotation.x = -Math.PI / 2;
  cbfGroundRing.position.set(0, cbfGroundY - CBF_HAZARD_CENTER[1] + 0.45, 0);
  cbfHazardGroup.add(cbfGroundRing);

  // -------------------------------------------------------------------------
  // 6. Emerald SAR Survivor Beacon & Safe RTB Lock Crown (Phase 4)
  // -------------------------------------------------------------------------
  const sarTargetGroup = new THREE.Group();
  sarTargetGroup.name = 'sar-target-survivor-beacon';
  sarTargetGroup.position.set(SAR_TARGET_WORLD_XZ[0], sarTargetGroundY, SAR_TARGET_WORLD_XZ[1]);
  rootGroup.add(sarTargetGroup);

  const podBaseGeo = reg.track(new THREE.CylinderGeometry(1.4, 1.8, 0.7, 8));
  const podBase = new THREE.Mesh(podBaseGeo, mats.obsidianMetal);
  podBase.position.y = 0.25;
  sarTargetGroup.add(podBase);

  const beaconCoreGeo = reg.track(new THREE.OctahedronGeometry(0.72, 1));
  const beaconCoreMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: COLOR_AMBER_HEX,
      emissive: new THREE.Color(COLOR_AMBER_HEX),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  const beaconCore = new THREE.Mesh(beaconCoreGeo, beaconCoreMat);
  beaconCore.position.y = 1.25;
  sarTargetGroup.add(beaconCore);

  const lockBeamMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_EMERALD_HEX,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const lockBeamGeo = reg.track(new THREE.CylinderGeometry(0.45, 1.65, 19.0, 16, 1, true));
  const lockBeam = new THREE.Mesh(lockBeamGeo, lockBeamMat);
  lockBeam.position.y = 9.8;
  sarTargetGroup.add(lockBeam);

  const targetCrownGroup = new THREE.Group();
  targetCrownGroup.position.y = 4.6;
  const targetCrownMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_EMERALD_HEX,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const targetCrownRings: THREE.Mesh[] = [];
  for (let k = 0; k < 3; k++) {
    const tGeo = reg.track(new THREE.TorusGeometry(3.2 - k * 0.65, 0.12, 8, 28));
    tGeo.rotateX(Math.PI / 2);
    const tMesh = new THREE.Mesh(tGeo, targetCrownMat);
    tMesh.position.y = k * 1.5;
    targetCrownGroup.add(tMesh);
    targetCrownRings.push(tMesh);
  }
  sarTargetGroup.add(targetCrownGroup);

  // Pre-allocated animation & world-tracking scratch state (ZERO per-frame object allocations!)
  let lastConsoleDrawSec = -10;
  let lastDrawnPhase: SwarmActivityPhaseId | null = null;
  let standbyRotorAngle = 0;
  let roverWheelAngle = 0;
  const rotorAngles: [number, number, number] = [0, 1.1, 2.2];

  const scratchRadarWorld = new THREE.Vector3();
  const scratchTrackTarget = new THREE.Vector3();
  const scratchRoverOrigin = new THREE.Vector3();
  const scratchLaserTarget = new THREE.Vector3();
  const scratchLaserDir = new THREE.Vector3();
  const scratchUpAxis = new THREE.Vector3(0, 1, 0);
  const scratchLaserQuat = new THREE.Quaternion();

  const getPadBeaconHex = (mode: PadBeaconMode): number => {
    if (mode === 'cyan_sweep') return COLOR_CYAN_HEX;
    if (mode === 'amber_alert') return COLOR_AMBER_HEX;
    if (mode === 'emerald_rtb') return COLOR_RTB_HEX;
    return COLOR_EMERALD_HEX;
  };

  const getHeroLedHex = (mode: HeroNavLedMode): number => {
    if (mode === 'sar_cyan') return COLOR_CYAN_HEX;
    if (mode === 'cbf_amber_alert') return COLOR_AMBER_HEX;
    if (mode === 'rtb_emerald_lock') return COLOR_RTB_HEX;
    return COLOR_EMERALD_HEX;
  };

  const getRadarFeedWorldPos = (out: THREE.Vector3): THREE.Vector3 => {
    antiJamRadarRig.feedOrigin.getWorldPosition(out);
    return out;
  };

  const getRoverOpticsWorldPos = (out: THREE.Vector3): THREE.Vector3 => {
    relayRoverRig.opticsOrigin.getWorldPosition(out);
    return out;
  };

  const update = (
    frame: Readonly<SwarmActivityFrame>,
    dt: number,
    motionScale: number,
    externalTargets?: LivingActorsExternalTargets,
  ): void => {
    const t = frame.elapsedSec;
    const padHex = getPadBeaconHex(frame.padBeaconMode);

    // 1. Update Autonomous Mobile Swarm-Carrier Hive Pod (Clam-Shell Doors, Launch Trays & UWB Beacons)
    const hive = frame.hivePod;
    hivePodRig.leftClamDoorPivot.rotation.z = hive.doorOpenRad;
    hivePodRig.rightClamDoorPivot.rotation.z = -hive.doorOpenRad;

    // Articulated hydraulic pistons track clam-shell door opening angle smoothly
    const pistonTilt = 0.25 + (1.35 - hive.doorOpenRad) * 0.45;
    const pistonStretch = 0.72 + (hive.doorOpenRad / 1.35) * 0.42;
    for (let p = 0; p < hivePodRig.leftPistons.length; p++) {
      hivePodRig.leftPistons[p].rotation.z = pistonTilt;
      hivePodRig.leftPistons[p].scale.y = pistonStretch;
      hivePodRig.rightPistons[p].rotation.z = -pistonTilt;
      hivePodRig.rightPistons[p].scale.y = pistonStretch;
    }

    // Scissor-lift launch trays elevate standby mini-UAVs cleanly above the open multi-bay rim
    const liftY = 1.04 + hive.bayLiftRatio * 0.78;
    hivePodRig.liftTrays[0].position.y = liftY;
    hivePodRig.liftTrays[1].position.y = 0.96 + (1.0 - hive.bayLiftRatio * 0.45) * 0.62;

    standbyRotorAngle += dt * hive.standbyRotorSpeedRadS * motionScale;
    for (let r = 0; r < hivePodRig.standbyRotors.length; r++) {
      const dir = r % 2 === 0 ? 1 : -1;
      hivePodRig.standbyRotors[r].rotation.y = dir * standbyRotorAngle + r * 0.6;
    }

    hivePodRig.hiveBeaconMat.color.setHex(padHex);
    hivePodRig.hiveBeaconMat.emissive.setHex(padHex);
    hivePodRig.hiveBeaconMat.emissiveIntensity = 1.05 + hive.uwbSyncPulse * 0.75;
    hivePodRig.bayCurtainMat.color.setHex(padHex);
    hivePodRig.bayCurtainMat.opacity = Math.max(0, (hive.doorOpenRad - 0.42) * 0.28);

    // 2. Update Rotating Phased-Array Anti-Jam UWB Radar Dish (Live Swarm + EW Jammer Tracking!)
    const radar = frame.antiJamRadar;
    scratchRadarWorld.set(
      GCS_PAD_WORLD_XZ[0] + RADAR_TOWER_LOCAL_POS[0],
      gcsDeckWorldY + RADAR_TOWER_LOCAL_POS[1] + 4.64,
      GCS_PAD_WORLD_XZ[1] + RADAR_TOWER_LOCAL_POS[2],
    );

    const swarmCx = externalTargets ? externalTargets.swarmCentroidWorldPos[0] : 8.0;
    const swarmCy = externalTargets ? externalTargets.swarmCentroidWorldPos[1] : 38.0;
    const swarmCz = externalTargets ? externalTargets.swarmCentroidWorldPos[2] : 0.0;

    const jamActive = externalTargets ? externalTargets.jammerEnabled : true;
    const jamTx =
      frame.phase === 'cbf_evade'
        ? CBF_HAZARD_CENTER[0]
        : externalTargets && jamActive
          ? externalTargets.jammerWorldPos[0]
          : 12.0;
    const jamTy =
      frame.phase === 'cbf_evade'
        ? CBF_HAZARD_CENTER[1]
        : externalTargets && jamActive
          ? externalTargets.jammerWorldPos[1]
          : 34.0;
    const jamTz =
      frame.phase === 'cbf_evade'
        ? CBF_HAZARD_CENTER[2]
        : externalTargets && jamActive
          ? externalTargets.jammerWorldPos[2]
          : 4.0;

    const blendJ = radar.jammerLockBlend;
    scratchTrackTarget.set(
      swarmCx + (jamTx - swarmCx) * blendJ,
      swarmCy + (jamTy - swarmCy) * blendJ,
      swarmCz + (jamTz - swarmCz) * blendJ,
    );

    const rdx = scratchTrackTarget.x - scratchRadarWorld.x;
    const rdy = scratchTrackTarget.y - scratchRadarWorld.y;
    const rdz = scratchTrackTarget.z - scratchRadarWorld.z;
    // Phased-array front face points along local -Z, so yaw = atan2(-dx, -dz) aims directly at target
    const targetAzimuth = Math.atan2(-rdx, -rdz) + radar.azimuthOffsetRad;
    const horizDist = Math.max(4.0, Math.hypot(rdx, rdz));
    const targetPitch = Math.max(-0.28, Math.min(0.45, Math.atan2(rdy, horizDist) + radar.elevationRad * 0.35));

    antiJamRadarRig.azimuthGroup.rotation.y = targetAzimuth;
    antiJamRadarRig.elevationGroup.rotation.x = targetPitch;

    const radarTintHex =
      frame.phase === 'cbf_evade'
        ? COLOR_AMBER_HEX
        : frame.phase === 'lidar_sar_sweep'
          ? COLOR_CYAN_HEX
          : COLOR_EMERALD_HEX;
    antiJamRadarRig.statusLedMat.color.setHex(radarTintHex);
    antiJamRadarRig.statusLedMat.emissive.setHex(radarTintHex);
    antiJamRadarRig.statusLedMat.emissiveIntensity = 1.15 + radar.pulse * 0.9;
    antiJamRadarRig.baseRingMat.color.setHex(radarTintHex);
    antiJamRadarRig.beamConeMat.color.setHex(radarTintHex);
    antiJamRadarRig.beamConeMat.opacity = 0.14 + radar.beamOpacity * 0.16;

    for (let k = 0; k < antiJamRadarRig.pulseRings.length; k++) {
      const travel = ((t * 0.95 + k * 0.5) % 1.0);
      antiJamRadarRig.pulseRings[k].position.z = -1.2 - travel * 12.2;
      const s = 0.55 + travel * 1.45;
      antiJamRadarRig.pulseRings[k].scale.set(s, s, 1.0);
    }

    // 3. Update Secondary Actor: Autonomous Tracked Alpine Relay Rover (UGV)
    const rover = frame.relayRover;
    relayRoverRig.group.position.set(rover.localXZ[0], 0.22, rover.localXZ[1]);
    relayRoverRig.group.rotation.y = rover.headingYawRad;

    // Spin all 8 titanium road wheels proportionally to rover perimeter speed
    roverWheelAngle += dt * rover.speedMs * 4.8 * motionScale;
    for (let w = 0; w < relayRoverRig.roadWheels.length; w++) {
      relayRoverRig.roadWheels[w].rotation.x = roverWheelAngle;
    }

    // Articulate mast pitch & 360-deg LiDAR puck rotation
    relayRoverRig.mastPivot.rotation.x = -0.18 + (rover.mastElevationRad - 0.75) * 0.38;
    relayRoverRig.lidarPuckMesh.rotation.y = rover.lidarSpinRad;

    // Aim UGV Laser Target-Designator turret & live laser beam toward airborne SAR-01 / Target Beacon
    const leadDronePos = frame.heroDrones[0].position;
    if (frame.phase === 'target_rtb') {
      scratchLaserTarget.set(
        SAR_TARGET_WORLD_XZ[0],
        sarTargetGroundY + 2.4,
        SAR_TARGET_WORLD_XZ[1],
      );
    } else if (frame.phase === 'cbf_evade') {
      scratchLaserTarget.set(
        CBF_HAZARD_CENTER[0],
        CBF_HAZARD_CENTER[1],
        CBF_HAZARD_CENTER[2],
      );
    } else {
      scratchLaserTarget.set(leadDronePos[0], leadDronePos[1] - 0.5, leadDronePos[2]);
    }

    // Compute turret yaw in rover-local frame so optics pod tracks the live target cleanly
    const roverWorldX = GCS_PAD_WORLD_XZ[0] + rover.localXZ[0];
    const roverWorldZ = GCS_PAD_WORLD_XZ[1] + rover.localXZ[1];
    const worldAimYaw = Math.atan2(
      scratchLaserTarget.x - roverWorldX,
      scratchLaserTarget.z - roverWorldZ,
    );
    relayRoverRig.turretHeadGroup.rotation.y = worldAimYaw - rover.headingYawRad;

    // Orient translucent laser target-designator beam from UGV optics pod toward live SAR target
    gcsPadGroup.updateMatrixWorld(true);
    relayRoverRig.opticsOrigin.getWorldPosition(scratchRoverOrigin);
    scratchLaserDir.subVectors(scratchLaserTarget, scratchRoverOrigin);
    const fullDist = scratchLaserDir.length();
    const beamDist = Math.min(34.0, Math.max(3.5, fullDist));
    if (fullDist > 1e-4) {
      scratchLaserDir.divideScalar(fullDist);
      scratchLaserQuat.setFromUnitVectors(scratchUpAxis, scratchLaserDir);
      relayRoverRig.laserBeamMesh.position.copy(scratchRoverOrigin);
      relayRoverRig.laserBeamMesh.quaternion.copy(scratchLaserQuat);
      relayRoverRig.laserBeamMesh.scale.set(1.0, beamDist, 1.0);
    }

    const roverLaserHex =
      frame.phase === 'cbf_evade'
        ? COLOR_AMBER_HEX
        : frame.phase === 'lidar_sar_sweep'
          ? COLOR_CYAN_HEX
          : COLOR_EMERALD_HEX;
    relayRoverRig.laserBeamMat.color.setHex(roverLaserHex);
    relayRoverRig.laserBeamMat.opacity = 0.28 + rover.laserIntensity * 0.34;
    relayRoverRig.statusStripMat.color.setHex(roverLaserHex);
    relayRoverRig.statusStripMat.emissive.setHex(roverLaserHex);

    // 4. Update Ridge Launch Pad Glowing Beacon Ring & Phase 4 Safe RTB Crown
    padBeaconMat.color.setHex(padHex);
    patrolTrackMat.color.setHex(roverLaserHex);

    const rtbStr = frame.sarTarget.rtbCrownStrength;
    padRtbCrownGroup.visible = rtbStr > 0.02;
    if (padRtbCrownGroup.visible) {
      rtbCrownMat.opacity = rtbStr * 0.78;
      for (let k = 0; k < padRtbRings.length; k++) {
        const phaseLift = ((t * 0.65 + k * 0.33) % 1.0) * 4.4;
        padRtbRings[k].position.y = 0.45 + phaseLift;
        padRtbRings[k].rotation.z = t * (k % 2 === 0 ? 1.2 : -1.2) * motionScale;
      }
    }

    // 5. Update 3 Hero Sculpted Quadcopter SAR Drones
    for (let i = 0; i < 3; i++) {
      const kd = frame.heroDrones[i];
      const rig = heroDroneRigs[i];
      rig.group.position.set(kd.position[0], kd.position[1], kd.position[2]);
      rig.group.rotation.order = 'YXZ';
      rig.group.rotation.set(kd.pitchRad, kd.yawRad, kd.rollRad);

      rotorAngles[i] += dt * kd.rotorSpeedRadS * motionScale;
      for (let r = 0; r < 4; r++) {
        const dir = r % 2 === 0 ? 1 : -1;
        rig.rotors[r].rotation.y = dir * rotorAngles[i] + r * 0.7;
      }

      const ledHex = getHeroLedHex(kd.navLedMode);
      rig.navLedMat.color.setHex(ledHex);
      rig.navLedMat.emissive.setHex(ledHex);
      rig.navLedMat.emissiveIntensity =
        kd.navLedMode === 'cbf_amber_alert' ? 1.6 + 0.8 * Math.sin(t * 9.0 + i) : 1.75;

      rig.lidarConeMesh.visible = kd.lidarConeOpacity > 0.04;
      rig.lidarConeMesh.scale.set(kd.lidarConeScale, 1.0, kd.lidarConeScale);
      rig.lidarConeMat.uniforms.uTime.value = t;
      rig.lidarConeMat.uniforms.uOpacity.value = kd.lidarConeOpacity;
    }

    // 6. Update Autonomous CBF No-Fly / RF-Jamming Intrusion Ring (Phase 3)
    const hInt = frame.cbfHazard.intensity;
    cbfHazardGroup.visible = hInt > 0.02;
    if (cbfHazardGroup.visible) {
      const scalePulse = (0.72 + 0.28 * hInt) * (1.0 + 0.03 * Math.sin(t * 4.5));
      cbfDomeMesh.scale.setScalar(scalePulse);
      updateVolumetricFieldUniforms(cbfDomeMat, t, {
        pulseOrigin: [CBF_HAZARD_CENTER[0], CBF_HAZARD_CENTER[1], CBF_HAZARD_CENTER[2]],
        pulseRadius: (t * 6.5) % (CBF_HAZARD_RADIUS_M * 1.35),
      });
      cbfRingCrimsonMat.opacity = hInt * (0.74 + 0.22 * frame.cbfHazard.ringPulse);
      cbfRingAmberMat.opacity = hInt * 0.82;
      cbfSafeEnvelopeMat.opacity = hInt * 0.56;

      cbfRingA.rotation.z = t * 0.75 * motionScale;
      cbfRingB.rotation.y = t * 1.15 * motionScale;
      cbfRingC.rotation.y = -t * 0.95 * motionScale;
      cbfSafeRing.rotation.z = -t * 0.55 * motionScale;
    }

    // 7. Update Emerald SAR Survivor Beacon & Target Lock Crown (Phase 4)
    const lockStr = frame.sarTarget.lockStrength;
    beaconCore.rotation.y = t * 1.8 * motionScale;
    const targetHex = frame.sarTarget.locked ? COLOR_EMERALD_HEX : COLOR_AMBER_HEX;
    beaconCoreMat.color.setHex(targetHex);
    beaconCoreMat.emissive.setHex(targetHex);
    beaconCoreMat.emissiveIntensity = 1.2 + lockStr * 0.9;

    lockBeam.visible = lockStr > 0.14;
    lockBeamMat.opacity = lockStr * 0.26;

    targetCrownGroup.visible = lockStr > 0.18;
    if (targetCrownGroup.visible) {
      targetCrownMat.opacity = lockStr * 0.86;
      for (let k = 0; k < targetCrownRings.length; k++) {
        targetCrownRings[k].rotation.z = t * (k % 2 === 0 ? 1.45 : -1.15) * motionScale;
        targetCrownRings[k].position.y = k * 1.45 + Math.sin(t * 2.6 + k) * 0.35;
      }
    }

    // 8. Throttled procedural CanvasTexture redraw for Integrated Hive-AESA Radar Screen
    if (lastDrawnPhase !== frame.phase || t - lastConsoleDrawSec >= 0.16) {
      lastDrawnPhase = frame.phase;
      lastConsoleDrawSec = t;
      hivePodRig.radarConsole.draw(frame);
    }
  };

  return {
    rootGroup,
    gcsPadGroup,
    hivePodGroup: hivePodRig.group,
    antiJamRadarGroup: antiJamRadarRig.group,
    relayRoverGroup: relayRoverRig.group,
    gcsDeckWorldY,
    sarTargetGroundY,
    gcsWorldAnchor: [GCS_PAD_WORLD_XZ[0], gcsDeckWorldY + 3.4, GCS_PAD_WORLD_XZ[1]],
    getRadarFeedWorldPos,
    getRoverOpticsWorldPos,
    update,
  };
}
